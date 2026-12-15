#!/usr/bin/env node
// Local EVM test (ganache in-memory): deploy, seal Merkle root, genesis,
// commit -> wait 60 -> reveal with proof, wrong answer/proof, double
// wake, royalty, tokenURI.
const fs = require("fs"), path = require("path");
const ganache = require("ganache");
const { ethers } = require("ethers");
const { finalAnswerHex, commitmentFor } = require("../corpus/sealing.js");
const { GENESIS_IDS, GENESIS_SET, TRIAL_IDS } = require("../lib/genesis.js");
const { buildTree, verifyProof } = require("../lib/merkle.js");

const load = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "build", n + ".json"), "utf8"));
let passed = 0;
function ok(cond, label) { if (!cond) throw new Error("FAIL: " + label); console.log("  ok -", label); passed++; }
async function expectRevert(promise, label) {
  try { const tx = await promise; if (tx && tx.wait) await tx.wait(); } catch (e) { console.log("  ok - reverts:", label); passed++; return; }
  throw new Error("FAIL (expected revert): " + label);
}

(async () => {
  const gp = ganache.provider({ logging: { quiet: true }, miner: { blockGasLimit: 500_000_000 } });
  const provider = new ethers.BrowserProvider(gp);
  provider.pollingInterval = 100;
  const mine = async (n) => {
    const target = Number(await gp.request({ method: "eth_blockNumber", params: [] })) + n;
    await gp.request({ method: "evm_mine", params: [{ blocks: n }] });
    // ethers caches the block number; wait until it observes the new head,
    // otherwise estimateGas runs against a pre-commit block.
    while ((await provider.getBlockNumber()) < target) await new Promise(r => setTimeout(r, 100));
  };
  const owner = await provider.getSigner(0);
  const waker = await provider.getSigner(1);
  const other = await provider.getSigner(2);
  console.log("owner", await owner.getAddress(), "waker", await waker.getAddress(), "other", await other.getAddress());

  const renderer = await new ethers.ContractFactory(load("SentinelRenderer").abi, load("SentinelRenderer").bytecode, owner).deploy();
  await renderer.waitForDeployment();
  const main = await new ethers.ContractFactory(load("ZarontSentinels").abi, load("ZarontSentinels").bytecode, owner)
    .deploy(await owner.getAddress(), await renderer.getAddress());
  await main.waitForDeployment();
  console.log("deployed renderer + main on in-memory EVM");

  ok((await main.MAX_SUPPLY()) === 6666n, "MAX_SUPPLY = 6666");
  ok((await main.GENESIS_SUPPLY()) === 333n, "GENESIS_SUPPLY = 333");
  ok((await main.GENESIS_ELIGIBLE_MAX()) === 6621n, "GENESIS_ELIGIBLE_MAX = 6621");
  ok((await main.TRIAL_SUPPLY()) === 6333n, "TRIAL_SUPPLY = 6333");
  ok(GENESIS_IDS.length === 333 && Math.max(...GENESIS_IDS) <= 6621, "published genesis list: 333 ids, none Praetor/Archon");
  const bounds = [[1,0],[333,0],[334,0],[2250,0],[2251,1],[3900,1],[3901,2],[5100,2],[5101,3],[5850,3],[5851,4],[6300,4],[6301,5],[6525,5],[6526,6],[6621,6],[6622,7],[6657,7],[6658,8],[6666,8]];
  for (const [id, r] of bounds) ok(Number(await main.rankOf(id)) === r, `rankOf(${id}) = ${r}`);
  for (const [id, r] of bounds) ok(Number(await renderer.rankOf(id)) === r, `renderer rankOf(${id}) = ${r}`);
  await expectRevert(main.rankOf(6667), "rankOf beyond supply");

  // Genesis bitmap: ineligible / duplicate / non-owner rejected, then set all 333.
  const sample = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "corpus", "sample-corpus.json"), "utf8"));
  const realHash = {}; for (const t of sample.tokens) realHash[t.tokenId] = t.answerHash;
  const priv = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "corpus", "sample-answers.private.json"), "utf8")).answers;
  await expectRevert(main.setGenesisIds([6622]), "genesis Praetor id rejected");
  await expectRevert(main.setGenesisIds([6666]), "genesis Archon id rejected");
  await expectRevert(main.connect(waker).setGenesisIds([GENESIS_IDS[0]]), "setGenesisIds onlyOwner");
  await expectRevert(main.sealCorpus(sample.corpusHash, ethers.ZeroHash), "seal zero merkle root rejected");
  for (let i = 0; i < GENESIS_IDS.length; i += 200)
    await (await main.setGenesisIds(GENESIS_IDS.slice(i, i + 200))).wait();
  ok((await main.genesisSetCount()) === 333n, "genesis bitmap count = 333");
  ok(await main.isGenesis(GENESIS_IDS[0]), "isGenesis(first published id)");
  ok(!(await main.isGenesis(6666)) && !(await main.isGenesis(6622)), "no Praetor/Archon genesis");
  await expectRevert(main.setGenesisIds([GENESIS_IDS[0]]), "genesis duplicate / over-count rejected");

  // Merkle root over all 6,333 trial answer hashes (real sample hashes,
  // dummy elsewhere). No hash ever enters contract storage.
  const entries = TRIAL_IDS.map(id => ({
    tokenId: id,
    answerHash: realHash[id] || ethers.keccak256(ethers.toUtf8Bytes("dummy-" + id)),
  }));
  const tree = buildTree(entries);
  ok(tree.leafCount === 6333, "merkle tree has 6,333 leaves");
  ok((await main.merkleRoot()) === ethers.ZeroHash, "merkleRoot zero before seal");
  ok(!(await main.verifyAnswer(1, ethers.toUtf8Bytes("x"), tree.proofFor(1))),
    "verifyAnswer false before seal");
  await expectRevert(main.connect(waker).sealCorpus(sample.corpusHash, tree.root), "sealCorpus onlyOwner");
  const sealRc = await (await main.sealCorpus(sample.corpusHash, tree.root)).wait();
  console.log("  gas: sealCorpus", sealRc.gasUsed.toString());
  ok(await main.mintOpen(), "corpus sealed, wake open for all trial sentinels");
  ok((await main.merkleRoot()) === tree.root, "sealed merkleRoot matches local tree");
  ok((await main.corpusHash()) === sample.corpusHash, "sealed corpusHash matches");
  await expectRevert(main.setGenesisIds([1]), "genesis bitmap locked after seal");
  await expectRevert(main.sealCorpus(sample.corpusHash, tree.root), "second seal rejected");

  // Proof verification onchain for one real token per rank.
  const rankSamples = [1, 2251, 3901, 5101, 5851, 6301, 6526, 6622, 6666];
  for (const id of rankSamples) {
    const bytes = ethers.toUtf8Bytes(finalAnswerHex(id, priv[String(id)]));
    const proof = tree.proofFor(id);
    ok(proof.length <= 13, `#${id} proof length ${proof.length} <= 13`);
    ok(verifyProof(id, realHash[id], proof, tree.root), `#${id} proof verifies in JS`);
    ok(await main.verifyAnswer(id, bytes, proof), `#${id} proof verifies onchain`);
    ok(!(await main.verifyAnswer(id, ethers.toUtf8Bytes("wrong"), proof)),
      `#${id} wrong answer fails onchain verify`);
    const badProof = proof.slice();
    badProof[0] = ethers.keccak256(ethers.toUtf8Bytes("tampered-sibling"));
    ok(!(await main.verifyAnswer(id, bytes, badProof)), `#${id} tampered proof fails onchain verify`);
  }
  // Another token's proof must not verify for this token.
  const bytes1 = ethers.toUtf8Bytes(finalAnswerHex(1, priv["1"]));
  ok(!(await main.verifyAnswer(1, bytes1, tree.proofFor(2251))),
    "proof from another token rejected");
  ok(!(await main.verifyAnswer(1, bytes1, [])), "empty proof rejected");

  // Genesis reserve: only bitmap ids, each once.
  const g0 = GENESIS_IDS[0];
  await expectRevert(main.genesisMint(await owner.getAddress(), [TRIAL_IDS[0]]), "genesisMint non-genesis id rejected");
  await (await main.genesisMint(await owner.getAddress(), GENESIS_IDS.slice(0, 3))).wait();
  ok((await main.ownerOf(g0)) === await owner.getAddress(), `genesis #${g0} minted to owner`);
  ok((await main.genesisMinted()) === 3n, "genesisMinted = 3");
  await expectRevert(main.genesisMint(await owner.getAddress(), [g0]), "genesis double mint rejected");
  await expectRevert(main.connect(waker).mint(g0, ethers.toUtf8Bytes("x"), ethers.hexlify(ethers.randomBytes(32)), []),
    "trial mint rejects genesis id");

  // tokenURI: decode JSON + SVG
  const uri = await main.tokenURI(g0);
  const json = JSON.parse(Buffer.from(uri.split(",")[1], "base64").toString());
  const svg = Buffer.from(json.image.split(",")[1], "base64").toString();
  ok(json.name === `Zaront Sentinel #${g0}`, "tokenURI name");
  ok(svg.startsWith("<svg") && svg.includes("<rect"), "tokenURI carries onchain SVG art");
  ok(json.attributes.some(a => a.trait_type === "Rank" && a.value === "Sentry"), "tokenURI rank trait");
  ok(json.description.length > 20, "tokenURI oath line in description");

  // Commit -> wait -> reveal for first sample Sentry trial token
  const sentryId = sample.tokens[0].tokenId;
  const answersS = priv[String(sentryId)];
  const salt = ethers.hexlify(ethers.randomBytes(32));
  const commitment = commitmentFor(await waker.getAddress(), sentryId, answersS, salt);
  const answerBytes = ethers.toUtf8Bytes(finalAnswerHex(sentryId, answersS));
  const proofS = tree.proofFor(sentryId);
  await expectRevert(main.connect(waker).mint(sentryId, answerBytes, salt, proofS), "mint before commit");
  await (await main.connect(waker).commit(commitment)).wait();
  ok((await main.commitBlockOf(commitment)) > 0n, "commitment recorded onchain");
  await expectRevert(main.connect(waker).mint(sentryId, answerBytes, salt, proofS), "mint before 60-block wait (early reveal)");
  await mine(61);
  await expectRevert(main.connect(waker).mint(sentryId, ethers.toUtf8Bytes("wrong-answer"), salt, proofS), "wrong answer");
  const badProofS = proofS.slice();
  badProofS[badProofS.length - 1] = ethers.keccak256(ethers.toUtf8Bytes("tampered-top"));
  await expectRevert(main.connect(waker).mint(sentryId, answerBytes, salt, badProofS), "wrong proof");
  await expectRevert(main.connect(waker).mint(sentryId, answerBytes, salt, tree.proofFor(6666)),
    "another token's proof at reveal");
  await expectRevert(main.connect(other).mint(sentryId, answerBytes, salt, proofS), "commitment bound to waker wallet");
  const mintRc = await (await main.connect(waker).mint(sentryId, answerBytes, salt, proofS)).wait();
  console.log("  gas: reveal mint with proof", mintRc.gasUsed.toString());
  ok((await main.ownerOf(sentryId)) === await waker.getAddress(), `#${sentryId} woken after 60-block wait`);
  ok((await main.awakenedCount()) === 1n, "awakenedCount = 1");
  await expectRevert(main.connect(waker).mint(sentryId, answerBytes, salt, proofS), "double wake");

  // Archon #6666: 4 sealed trials, answers from sample private file
  const answers6666 = priv["6666"];
  ok(answers6666.length === 4, "Archon has 4 trials");
  const salt2 = ethers.hexlify(ethers.randomBytes(32));
  await (await main.connect(other).commit(commitmentFor(await other.getAddress(), 6666, answers6666, salt2))).wait();
  await mine(61);
  await (await main.connect(other).mint(6666, ethers.toUtf8Bytes(finalAnswerHex(6666, answers6666)), salt2, tree.proofFor(6666))).wait();
  const uri6666 = JSON.parse(Buffer.from((await main.tokenURI(6666)).split(",")[1], "base64").toString());
  ok(uri6666.attributes.some(a => a.trait_type === "Rank" && a.value === "Archon"), "#6666 is Archon");
  ok(uri6666.attributes.some(a => a.trait_type === "Trials" && a.value === 4), "#6666 trials trait = 4");


  // Royalty 5% (ERC-2981 signal; enforcement via ERC721-C validator)
  const [receiver, amount] = await main.royaltyInfo(sentryId, ethers.parseEther("1"));
  ok(receiver === await owner.getAddress() && amount === ethers.parseEther("0.05"), "ERC-2981 royalty exactly 5%");
  ok((await main.ROYALTY_BPS()) === 500n, "ROYALTY_BPS = 500");
  ok(await main.supportsInterface("0x80ac58cd"), "supports ERC-721");
  ok(await main.supportsInterface("0x2a55205a"), "supports ERC-2981");
  ok(await main.supportsInterface("0xad0d7f6c"), "supports ICreatorToken (ERC721-C)");
  ok(await main.supportsInterface("0xa07d229a"), "supports ICreatorTokenLegacy");
  const [vsig, vview] = await main.getTransferValidationFunction();
  ok(vsig === "0xcaee23ea" && vview === true, "validation function = validateTransfer(address,address,address,uint256) view");
  ok((await main.getTransferValidator()) === ethers.ZeroAddress, "validator unset by default (validation off)");
  await expectRevert(main.connect(waker).setTransferValidator(await other.getAddress()), "setTransferValidator onlyOwner");

  // Transfer
  await (await main.connect(waker).transferFrom(await waker.getAddress(), await other.getAddress(), sentryId)).wait();
  ok((await main.ownerOf(sentryId)) === await other.getAddress(), "transfer works with validator unset");
  // Genesis mint still works after royalty/validator changes
  await (await main.genesisMint(await owner.getAddress(), [GENESIS_IDS[3]])).wait();
  ok((await main.ownerOf(GENESIS_IDS[3])) === await owner.getAddress(), "genesis mint unaffected");

  // Estimator calibration: genesis mint batch of 100 in one tx.
  const batch = GENESIS_IDS.slice(4, 104);
  const gRc = await (await main.genesisMint(await owner.getAddress(), batch)).wait();
  console.log("  gas: genesisMint x100", gRc.gasUsed.toString(),
    "per mint", (Number(gRc.gasUsed) / 100).toFixed(0));
  ok((await main.genesisMinted()) === 104n, "genesisMinted = 104 after batch");

  console.log(`\nALL ${passed} CONTRACT CHECKS PASSED`);
})().catch(e => { console.error(e); process.exit(1); });
