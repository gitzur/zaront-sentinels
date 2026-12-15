// ZARONT SENTINELS — Merkle tree over the 6,333 trial answer hashes.
//
// One root is sealed onchain instead of 6,333 storage slots. Anyone can
// rebuild the root and every proof from the public corpus seeding file
// (corpus/full-seeding.json, or corpus/sample-seeding.json for the
// rehearsal sample). The construction is fixed and documented here:
//
//   leaf(tokenId)  = keccak256(0x00 || uint256(tokenId) || answerHash)
//                    where answerHash = keccak256(abi.encode(tokenId,
//                    answerBytes)) is the hash published in the seeding
//                    file, and || is packed concatenation (1 + 32 + 32
//                    bytes). The 0x00 prefix domain-separates leaves.
//   node(a, b)     = keccak256(0x01 || lo || hi) where (lo, hi) is the
//                    pair (a, b) sorted ascending as bytes32 values.
//                    Sorted pairs mean a proof needs no left/right flags.
//   leaves         = one per trial token, ordered by tokenId ascending
//                    (genesis IDs have no leaf). 6,333 leaves.
//   odd level      = the last node of a level with an odd count is
//                    promoted to the next level unchanged (never
//                    duplicated, never hashed with itself).
//   proof(tokenId) = sibling nodes from leaf level up to just below the
//                    root, in bottom-up order. At most 13 nodes for
//                    6,333 leaves. Verification folds the leaf with each
//                    proof node via node() and compares to the root.
//
// The contract implements exactly this fold in mint(); this module is
// the single JS implementation shared by miner, deploy script, tests.
const fs = require("fs");
const { ethers } = require("ethers");

function leafHash(tokenId, answerHash) {
  return ethers.keccak256(
    ethers.solidityPacked(["uint8", "uint256", "bytes32"], [0, tokenId, answerHash]));
}
function nodeHash(a, b) {
  const [lo, hi] = BigInt(a) < BigInt(b) ? [a, b] : [b, a];
  return ethers.keccak256(
    ethers.solidityPacked(["uint8", "bytes32", "bytes32"], [1, lo, hi]));
}

// entries: [{ tokenId, answerHash }] in any order; sorted by tokenId here.
// Returns { root, leafCount, proofFor(tokenId) }.
function buildTree(entries) {
  const sorted = [...entries].sort((x, y) => x.tokenId - y.tokenId);
  if (!sorted.length) throw new Error("merkle: no leaves");
  for (let i = 1; i < sorted.length; i++)
    if (sorted[i].tokenId === sorted[i - 1].tokenId)
      throw new Error(`merkle: duplicate tokenId ${sorted[i].tokenId}`);
  const indexOf = new Map(sorted.map((e, i) => [e.tokenId, i]));
  const levels = [sorted.map(e => leafHash(e.tokenId, e.answerHash))];
  while (levels[levels.length - 1].length > 1) {
    const cur = levels[levels.length - 1], next = [];
    for (let i = 0; i + 1 < cur.length; i += 2) next.push(nodeHash(cur[i], cur[i + 1]));
    if (cur.length % 2 === 1) next.push(cur[cur.length - 1]); // odd node promoted
    levels.push(next);
  }
  const root = levels[levels.length - 1][0];
  function proofFor(tokenId) {
    let idx = indexOf.get(tokenId);
    if (idx === undefined) throw new Error(`merkle: token #${tokenId} has no leaf (genesis or unknown id)`);
    const proof = [];
    for (let l = 0; l < levels.length - 1; l++) {
      const level = levels[l];
      const sibling = idx % 2 === 1 ? idx - 1 : idx + 1;
      if (sibling < level.length) proof.push(level[sibling]);
      // else: this node was the odd one out and promoted; no sibling here
      idx = Math.floor(idx / 2);
    }
    return proof;
  }
  return { root, leafCount: sorted.length, proofFor };
}

function verifyProof(tokenId, answerHash, proof, root) {
  let node = leafHash(tokenId, answerHash);
  for (const sibling of proof) node = nodeHash(node, sibling);
  return node.toLowerCase() === String(root).toLowerCase();
}

// Load a corpus seeding file (batches of explicit id/hash lists) into
// tree entries. Returns { corpusHash, entries, realIds, dummyCount,
// rehearsalOnly }.
function loadSeedingFile(seedingPath) {
  const s = JSON.parse(fs.readFileSync(seedingPath, "utf8"));
  const entries = [];
  for (const b of s.batches || [])
    b.ids.forEach((id, i) => entries.push({ tokenId: Number(id), answerHash: b.hashes[i] }));
  return {
    corpusHash: s.corpusHash,
    entries,
    realIds: Array.isArray(s.realIds) ? new Set(s.realIds.map(Number)) : null,
    dummyCount: Number(s.dummyCount || 0),
    rehearsalOnly: Boolean(s.rehearsalOnly),
  };
}

module.exports = { leafHash, nodeHash, buildTree, verifyProof, loadSeedingFile };
