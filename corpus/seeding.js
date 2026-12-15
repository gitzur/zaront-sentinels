#!/usr/bin/env node
// Answer-hash list builder. The list feeds the Merkle tree in
// lib/merkle.js: one root over all 6,333 hashes is sealed onchain,
// and each wake carries a proof. No hash is seeded into storage.
//
// Sample-corpus token ids are SPARSE (10 trial tokens per rank, genesis
// IDs excluded), so packing sample entries sequentially would put every
// hash at the wrong id. This builder always places each real hash at its
// real token id, and batches carry explicit id lists (genesis IDs are
// scattered through 1..6621, so contiguous ranges would hit them).
//
//   node corpus/seeding.js --sample   rebuild corpus/sample-seeding.json
//                                     from the existing sample-corpus.json
//                                     (no corpus/answers regeneration)
//
// With rehearsalFill, every one of the 6,333 trial ids is covered: real
// hashes at real ids, deterministic dummy hashes elsewhere (no known
// answer, can never wake). Genesis IDs never appear. Such a file is
// marked rehearsalOnly and scripts/deploy.js refuses it on mainnet.
const fs = require("fs"), path = require("path");
const { ethers } = require("ethers");

const { GENESIS_SET, TRIAL_IDS, MAX_SUPPLY } = require("../lib/genesis.js");

function dummyHash(id) {
  return ethers.keccak256(ethers.toUtf8Bytes(`zaront-rehearsal-dummy-${id}`));
}

// entries: [{ tokenId, answerHash }]. Returns { batches, realIds, dummyCount }
// with batches of <= batchSize contiguous ids.
function buildSeeding(entries, { batchSize = 250, rehearsalFill = false } = {}) {
  const byId = new Map();
  for (const e of entries) {
    const id = Number(e.tokenId);
    if (!(id >= 1 && id <= MAX_SUPPLY)) throw new Error(`seeding id out of range: ${id}`);
    if (GENESIS_SET.has(id)) throw new Error(`seeding id ${id} is a genesis id (no trials)`);
    if (!/^0x[0-9a-fA-F]{64}$/.test(e.answerHash || "") || /^0x0+$/.test(e.answerHash))
      throw new Error(`seeding hash invalid at id ${id}`);
    if (byId.has(id)) throw new Error(`duplicate seeding id ${id}`);
    byId.set(id, e.answerHash);
  }
  const realIds = [...byId.keys()].sort((a, b) => a - b);
  const ids = rehearsalFill ? TRIAL_IDS : realIds;
  const batches = [];
  for (let i = 0; i < ids.length; i += batchSize) {
    const slice = ids.slice(i, i + batchSize);
    batches.push({ ids: slice, hashes: slice.map(id => byId.get(id) || dummyHash(id)) });
  }
  return { batches, realIds, dummyCount: ids.length - realIds.length };
}

function seedingFile(corpusHash, entries, opts = {}) {
  const { batches, realIds, dummyCount } = buildSeeding(entries, opts);
  return {
    corpusHash,
    rehearsalOnly: dummyCount > 0,
    realCount: realIds.length,
    dummyCount,
    realIds,
    batches,
  };
}

if (require.main === module) {
  if (!process.argv.includes("--sample")) {
    console.error("usage: node corpus/seeding.js --sample   (rebuild sample-seeding.json from sample-corpus.json)");
    process.exit(1);
  }
  const corpusPath = path.join(__dirname, "sample-corpus.json");
  const corpus = JSON.parse(fs.readFileSync(corpusPath, "utf8"));
  const out = seedingFile(corpus.corpusHash, corpus.tokens, { batchSize: 250, rehearsalFill: true });
  const outPath = path.join(__dirname, "sample-seeding.json");
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log(`wrote corpus/sample-seeding.json: ${out.batches.length} batches covering all 6,333 trial ids, ` +
    `${out.realCount} real hashes at real ids, ${out.dummyCount} dummy, corpusHash ${out.corpusHash}`);
}

module.exports = { buildSeeding, seedingFile, dummyHash, MAX_SUPPLY };
