// Sepolia rehearsal config (2026-12-14) · mainnet values replace these at launch.
// NOTE: this still points at the first Sepolia rehearsal contract, which
// used the old hash-seeding design. When the Merkle-root rehearsal is
// deployed (preview + owner yes first), replace contractAddress,
// rendererAddress, deployBlock, and set merkleRoot to the sealed root
// 0x41738898393eaf5e11f2db23474c65bddde062c555f78e95c676f5bc3c742ee4.
// contractAddress stays empty until deploy; the wall then shows the honest
// pre-launch state (0 awake / 6,666 sealed), never sample numbers.
// Sepolia rehearsal values replace these only for a rehearsal deploy.
window.ZARONT_CONFIG = {
  contractAddress: "0x278947A49f34ad3f1A891D629cA1c56DDF9E087A",
  rendererAddress: "0xD78c4643508C89Af3d72055F55475CF2d784Fa82",
  rpcUrl: "https://ethereum-sepolia-rpc.publicnode.com",
  chainId: 11155111,
  deployBlock: 12338933,
  corpusHash: "0xb57915681f10f1939c729027dc12a8e475b1ad73603c25cdbd392b173f321313",
  merkleRoot: "0x41738898393eaf5e11f2db23474c65bddde062c555f78e95c676f5bc3c742ee4", // set when the Merkle-root contract is deployed and sealed
  corpusMode: "full",
  corpusUrl: "https://github.com/gitzur/zaront-sentinels/tree/main/corpus",
  minerUrl: "https://github.com/gitzur/zaront-sentinels/tree/main/miner",
  xUrl: "", // X link added later
  openseaUrl: "", // set at mainnet deploy; empty shows "OpenSea · at launch"
  githubUrl: "https://github.com/gitzur/zaront-sentinels",
};
