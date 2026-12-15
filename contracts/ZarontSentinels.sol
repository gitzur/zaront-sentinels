// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ZARONT SENTINELS
/// @notice 6,666 armored robot sentinels sealed on Ethereum.
///         333 genesis sentinels are reserved for the Order: random token
///         IDs drawn from 1..6621 (Sentry..Marshal; no Praetor/Archon),
///         published in corpus/genesis-ids.json and stored here as a
///         bitmap locked at seal. The other 6,333 stand behind sealed
///         trials: solve them, commit, wait, reveal. Their answer hashes
///         are committed as one Merkle root sealed onchain (see
///         sealCorpus); a wake presents a Merkle proof, so no per-token
///         hash ever sits in contract storage.
///         Free wake — gas only. Art is drawn onchain in tokenURI.
contract ZarontSentinels {
    string public constant name = "ZARONT SENTINELS";
    string public constant symbol = "ZSENT";

    uint256 public constant MAX_SUPPLY = 6666;
    uint256 public constant GENESIS_SUPPLY = 333;      // random IDs, see bitmap below
    uint256 public constant GENESIS_ELIGIBLE_MAX = 6621; // Sentry..Marshal; Praetor/Archon excluded
    uint256 public constant TRIAL_SUPPLY = 6333;       // every non-genesis ID
    uint256 public constant COMMIT_MIN_BLOCKS = 60;
    uint256 public constant COMMIT_MAX_BLOCKS = 1_000_000;
    uint96 public constant ROYALTY_BPS = 500;          // 5% creator earnings, enforced via ERC721-C transfer validation (see below)

    bytes4 public constant CREATOR_TOKEN_INTERFACE_ID = 0xad0d7f6c; // ICreatorToken
    bytes4 public constant CREATOR_TOKEN_LEGACY_INTERFACE_ID = 0xa07d229a; // ICreatorTokenLegacy

    address public owner;
    address public royaltyReceiver;
    address private _transferValidator; // ERC721-C validator; zero = validation off (no-op)
    ISentinelRenderer public immutable renderer;
    bytes32 public corpusHash;
    bytes32 public merkleRoot; // root over the 6,333 trial answer hashes
    bool public mintOpen;
    uint256 public genesisSetCount; // bits set in the genesis bitmap
    uint256 public genesisMinted;
    uint256[27] private _genesisBitmap; // bit tokenId (1..6666)
    uint256 public awakenedCount; // trial sentinels woken

    mapping(uint256 => address) private _owners;
    mapping(address => uint256) private _balances;
    mapping(uint256 => address) private _tokenApprovals;
    mapping(address => mapping(address => bool)) private _operatorApprovals;

    mapping(bytes32 => uint256) public commitBlockOf;

    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner_, address indexed approved, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner_, address indexed operator, bool approved);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event CorpusSealed(bytes32 corpusHash, bytes32 merkleRoot);
    event Committed(bytes32 indexed commitment, uint256 blockNumber);
    event Awakened(uint256 indexed tokenId, address indexed waker);
    event GenesisMinted(address indexed to, uint256 count);
    event GenesisIdsSet(uint256 count, uint256 totalSet);
    event TransferValidatorUpdated(address oldValidator, address newValidator);

    modifier onlyOwner() { require(msg.sender == owner, "not owner"); _; }

    constructor(address royaltyReceiver_, address renderer_) {
        require(royaltyReceiver_ != address(0), "zero royalty receiver");
        require(renderer_ != address(0), "zero renderer");
        owner = msg.sender;
        royaltyReceiver = royaltyReceiver_;
        renderer = ISentinelRenderer(renderer_);
        emit OwnershipTransferred(address(0), msg.sender);
    }

    // ---------- ranks ----------
    // Sentry 2250 / Watcher 1650 / Guard 1200 / Warden 750 / Keeper 450 /
    // Captain 225 / Marshal 96 / Praetor 36 / Archon 9 (IDs 6658..6666)
    function rankOf(uint256 tokenId) public pure returns (uint8) {
        require(tokenId >= 1 && tokenId <= MAX_SUPPLY, "bad id");
        if (tokenId <= 2250) return 0;
        if (tokenId <= 3900) return 1;
        if (tokenId <= 5100) return 2;
        if (tokenId <= 5850) return 3;
        if (tokenId <= 6300) return 4;
        if (tokenId <= 6525) return 5;
        if (tokenId <= 6621) return 6;
        if (tokenId <= 6657) return 7;
        return 8;
    }

    function trialsOf(uint256 tokenId) public pure returns (uint8) {
        uint8 r = rankOf(tokenId);
        if (r <= 1) return 1;
        if (r <= 3) return 2;
        if (r <= 6) return 3;
        return 4;
    }

    function rankName(uint8 r) public pure returns (string memory) {
        string[9] memory n = ["Sentry","Watcher","Guard","Warden","Keeper","Captain","Marshal","Praetor","Archon"];
        return n[r];
    }

    // ---------- genesis bitmap (random reserve, locked at seal) ----------
    function isGenesis(uint256 tokenId) public view returns (bool) {
        if (tokenId == 0 || tokenId > MAX_SUPPLY) return false;
        return (_genesisBitmap[tokenId >> 8] >> (tokenId & 0xff)) & 1 == 1;
    }

    /// @notice Mark genesis IDs in the bitmap. Owner-only, before seal.
    ///         IDs must be eligible (1..6621 — never Praetor/Archon),
    ///         unique, and total exactly GENESIS_SUPPLY before sealing.
    function setGenesisIds(uint256[] calldata ids) external onlyOwner {
        require(!mintOpen, "already sealed");
        require(genesisSetCount + ids.length <= GENESIS_SUPPLY, "too many genesis");
        for (uint256 i = 0; i < ids.length; i++) {
            uint256 id = ids[i];
            require(id >= 1 && id <= GENESIS_ELIGIBLE_MAX, "genesis id ineligible");
            require(!isGenesis(id), "genesis id already set");
            _genesisBitmap[id >> 8] |= (uint256(1) << (id & 0xff));
        }
        genesisSetCount += ids.length;
        emit GenesisIdsSet(ids.length, genesisSetCount);
    }

    // ---------- setup: seal the corpus root ----------
    // Merkle construction (fixed; lib/merkle.js is the reference JS and
    // anyone can rebuild root + proofs from corpus/full-seeding.json):
    //   answerHash = keccak256(abi.encode(tokenId, answerBytes))
    //   leaf       = keccak256(0x00 || uint256(tokenId) || answerHash)
    //   node(a, b) = keccak256(0x01 || lo || hi), (lo, hi) = (a, b)
    //                sorted ascending, so proofs carry no side flags
    //   leaves     = one per trial token, tokenId ascending (6,333)
    //   odd level  = last node promoted unchanged, never duplicated
    //   proof      = sibling nodes bottom-up, at most 13 for 6,333 leaves

    /// @notice Fold a proof for (tokenId, answerBytes) and compare to the
    ///         sealed root. False before sealing (root is zero).
    function verifyAnswer(uint256 tokenId, bytes calldata answerBytes, bytes32[] calldata proof)
        public view returns (bool)
    {
        if (merkleRoot == bytes32(0)) return false;
        bytes32 answerHash = keccak256(abi.encode(tokenId, answerBytes));
        bytes32 node = keccak256(abi.encodePacked(uint8(0), tokenId, answerHash));
        for (uint256 i = 0; i < proof.length; i++) {
            bytes32 sibling = proof[i];
            (bytes32 lo, bytes32 hi) = node < sibling ? (node, sibling) : (sibling, node);
            node = keccak256(abi.encodePacked(uint8(1), lo, hi));
        }
        return node == merkleRoot;
    }

    /// @notice Locks the corpus hash and the Merkle root over all 6,333
    ///         trial answer hashes onchain, and opens the wake for every
    ///         trial sentinel at once. Exactly 333 genesis bits must be
    ///         set first; bitmap, corpus hash, and root lock permanently.
    ///         The root must be the tree over corpus/full-seeding.json
    ///         (sample root only on a rehearsal chain); verify it against
    ///         the published corpus before sealing, it cannot be changed.
    function sealCorpus(bytes32 corpusHash_, bytes32 merkleRoot_) external onlyOwner {
        require(!mintOpen, "already sealed");
        require(corpusHash_ != bytes32(0), "zero corpus hash");
        require(merkleRoot_ != bytes32(0), "zero merkle root");
        require(genesisSetCount == GENESIS_SUPPLY, "genesis incomplete");
        corpusHash = corpusHash_;
        merkleRoot = merkleRoot_;
        mintOpen = true;
        emit CorpusSealed(corpusHash_, merkleRoot_);
    }

    // ---------- genesis reserve ----------
    /// @notice Mint genesis sentinels by explicit bitmap ID, each once.
    function genesisMint(address to, uint256[] calldata ids) external onlyOwner {
        require(to != address(0), "zero address");
        require(genesisMinted + ids.length <= GENESIS_SUPPLY, "genesis exhausted");
        for (uint256 i = 0; i < ids.length; i++) {
            require(isGenesis(ids[i]), "not a genesis id");
            _mint(to, ids[i]); // reverts if already minted
        }
        genesisMinted += ids.length;
        emit GenesisMinted(to, ids.length);
    }

    // ---------- commit -> wait 60 blocks -> reveal ----------
    /// @notice commitment = keccak256(abi.encode(waker, tokenId, answerBytes, salt))
    /// @notice Helper so wakers can verify their commitment encoding.
    function commitmentFor(address waker, uint256 tokenId, bytes calldata answerBytes, bytes32 salt)
        external pure returns (bytes32)
    {
        return keccak256(abi.encode(waker, tokenId, answerBytes, salt));
    }

    function commit(bytes32 commitment) external {
        require(mintOpen, "not open");
        require(commitment != bytes32(0), "zero commitment");
        require(commitBlockOf[commitment] == 0, "already committed");
        commitBlockOf[commitment] = block.number;
        emit Committed(commitment, block.number);
    }

    /// @notice answerBytes = UTF-8 of the final answer hex string
    ///         (SHA-256 hex of "tokenId|answer1|answer2|...").
    ///         proof = Merkle siblings for this token, built from the
    ///         public corpus seeding file (see sealCorpus construction).
    function mint(uint256 tokenId, bytes calldata answerBytes, bytes32 salt, bytes32[] calldata proof) external {
        require(mintOpen, "not open");
        require(tokenId >= 1 && tokenId <= MAX_SUPPLY && !isGenesis(tokenId), "not a trial sentinel");
        require(_owners[tokenId] == address(0), "already awake");
        require(verifyAnswer(tokenId, answerBytes, proof), "wrong answer or proof");
        bytes32 commitment = keccak256(abi.encode(msg.sender, tokenId, answerBytes, salt));
        uint256 committedAt = commitBlockOf[commitment];
        require(committedAt != 0, "no commitment");
        require(block.number >= committedAt + COMMIT_MIN_BLOCKS, "wait 60 blocks");
        require(block.number <= committedAt + COMMIT_MAX_BLOCKS, "commitment expired");
        delete commitBlockOf[commitment];
        awakenedCount++;
        _mint(msg.sender, tokenId);
        emit Awakened(tokenId, msg.sender);
    }

    function totalMinted() external view returns (uint256) { return genesisMinted + awakenedCount; }
    function remainingTrial() external view returns (uint256) {
        return TRIAL_SUPPLY - awakenedCount;
    }
    function isAwake(uint256 tokenId) external view returns (bool) { return _owners[tokenId] != address(0); }

    // ---------- ERC-2981 ----------
    function royaltyInfo(uint256, uint256 salePrice) external view returns (address, uint256) {
        return (royaltyReceiver, (salePrice * ROYALTY_BPS) / 10_000);
    }

    // ---------- ERC721-C (Limit Break) transfer validation ----------
    // Minimal ICreatorToken surface, written fresh against the public
    // interface (limitbreakinc/creator-token-standards, MIT). No library
    // code imported. Enforcement model: when a validator is set, every
    // transferFrom/safeTransferFrom asks the validator to approve the
    // caller/operator; the validator's security policy can then refuse
    // marketplace operators that do not route sales through a
    // royalty-paying settlement path (e.g. Limit Break Payment Processor /
    // OpenSea Seaport hooks). Mints (genesis + wake) never validate.
    // Validator unset (address 0) = validation off, plain ERC-721.
    // Canonical CreatorTokenTransferValidator (same address on Ethereum
    // mainnet 1 and Sepolia 11155111, code verified 2026-12-14):
    //   0x721C008fdff27BF06E7E123956E2Fe03B63342e3
    // Setting it alone does not switch enforcement on: the collection's
    // security policy must also be configured on the validator and creator
    // earnings enforcement enabled in OpenSea collection settings.
    function getTransferValidator() external view returns (address) {
        return _transferValidator;
    }
    function setTransferValidator(address validator) external onlyOwner {
        emit TransferValidatorUpdated(_transferValidator, validator);
        _transferValidator = validator;
    }
    function getTransferValidationFunction() external pure returns (bytes4 functionSignature, bool isViewFunction) {
        return (ITransferValidator.validateTransfer.selector, true);
    }
    function _validateTransfer(address from, address to, uint256 tokenId) internal view {
        address v = _transferValidator;
        if (v == address(0) || msg.sender == v) return;
        ITransferValidator(v).validateTransfer(msg.sender, from, to, tokenId);
    }

    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "zero address");
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }

    // ---------- ERC-721 ----------
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == 0x01ffc9a7 || interfaceId == 0x80ac58cd
            || interfaceId == 0x5b5e139f || interfaceId == 0x2a55205a
            || interfaceId == CREATOR_TOKEN_INTERFACE_ID
            || interfaceId == CREATOR_TOKEN_LEGACY_INTERFACE_ID;
    }
    function balanceOf(address who) external view returns (uint256) {
        require(who != address(0), "zero address");
        return _balances[who];
    }
    function ownerOf(uint256 tokenId) public view returns (address) {
        address o = _owners[tokenId];
        require(o != address(0), "nonexistent token");
        return o;
    }
    function getApproved(uint256 tokenId) external view returns (address) {
        require(_owners[tokenId] != address(0), "nonexistent token");
        return _tokenApprovals[tokenId];
    }
    function isApprovedForAll(address who, address operator) public view returns (bool) {
        return _operatorApprovals[who][operator];
    }
    function approve(address to, uint256 tokenId) external {
        address o = ownerOf(tokenId);
        require(msg.sender == o || isApprovedForAll(o, msg.sender), "not authorized");
        _tokenApprovals[tokenId] = to;
        emit Approval(o, to, tokenId);
    }
    function setApprovalForAll(address operator, bool approved) external {
        _operatorApprovals[msg.sender][operator] = approved;
        emit ApprovalForAll(msg.sender, operator, approved);
    }
    function transferFrom(address from, address to, uint256 tokenId) public {
        require(_isAuthorized(from, msg.sender, tokenId), "not authorized");
        _validateTransfer(from, to, tokenId);
        require(to != address(0), "zero address");
        delete _tokenApprovals[tokenId];
        _balances[from]--;
        _balances[to]++;
        _owners[tokenId] = to;
        emit Transfer(from, to, tokenId);
    }
    function safeTransferFrom(address from, address to, uint256 tokenId) external {
        safeTransferFrom(from, to, tokenId, "");
    }
    function safeTransferFrom(address from, address to, uint256 tokenId, bytes memory data) public {
        transferFrom(from, to, tokenId);
        require(_checkReceiver(from, to, tokenId, data), "unsafe receiver");
    }
    function _isAuthorized(address from, address spender, uint256 tokenId) internal view returns (bool) {
        address o = ownerOf(tokenId);
        require(from == o, "wrong from");
        return spender == o || _tokenApprovals[tokenId] == spender || isApprovedForAll(o, spender);
    }
    function _checkReceiver(address from, address to, uint256 tokenId, bytes memory data) internal returns (bool) {
        if (to.code.length == 0) return true;
        try IERC721Receiver(to).onERC721Received(msg.sender, from, tokenId, data) returns (bytes4 r) {
            return r == IERC721Receiver.onERC721Received.selector;
        } catch { return false; }
    }
    function _mint(address to, uint256 tokenId) internal {
        require(_owners[tokenId] == address(0), "already minted");
        _balances[to]++;
        _owners[tokenId] = to;
        emit Transfer(address(0), to, tokenId);
    }

    // ---------- onchain art + metadata (delegated to renderer) ----------
    function tokenURI(uint256 tokenId) external view returns (string memory) {
        require(_owners[tokenId] != address(0), "nonexistent token");
        return renderer.tokenURI(tokenId);
    }
}

interface ISentinelRenderer {
    function tokenURI(uint256 tokenId) external view returns (string memory);
}

interface IERC721Receiver {
    function onERC721Received(address operator, address from, uint256 tokenId, bytes calldata data) external returns (bytes4);
}

interface ITransferValidator {
    function validateTransfer(address caller, address from, address to, uint256 tokenId) external view;
}
