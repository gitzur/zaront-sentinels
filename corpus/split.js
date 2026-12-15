#!/usr/bin/env node
// Split corpus/full-corpus.json into uncompressed JSON chunks for GitHub
// distribution.
//
//   node corpus/split.js [--chunk-size 500] [--max-bytes 2621440] [--gzip]
//
// Writes corpus/full/manifest.json + corpus/full/chunk-<start>-<end>.json
// Chunks are plain UTF-8 JSON (not gzipped) so they can be pushed through
// text-only snapshot tooling (UTF-8 only; in practice pushes above ~4 MB
// fail with HTTP 413, so the cap is 2.5 MiB). Tokens are grouped in
// --chunk-size blocks that chunks never cross; a block that fits in
// --max-bytes stays one chunk, an oversized block is subdivided within
// itself. Token size grows sharply with rank (the last 1,000 tokens alone
// are ~25 MB uncompressed), so only the heavy tail subdivides — early
// chunk boundaries (and file hashes) stay stable across cap changes.
// --gzip restores the legacy .json.gz output (miner reads both).
//
// The manifest carries the corpusHash (the onchain integrity anchor) plus a
// SHA-256 of every chunk file, so any downloader can verify chunks before
// trusting them. The miner loads the manifest directly:
//   CORPUS_PATH=corpus/full/manifest.json node miner/wake.js ...
// (and defaults to it when present). The monolithic full-corpus.json stays
// local/gitignored; chunks are what gets published.
const fs = require("fs"), path = require("path"), zlib = require("zlib"), crypto = require("crypto");
const { sha256hex } = require("./sealing.js");
const { TRIAL_IDS } = require("../lib/genesis.js");

const args = process.argv.slice(2);
const flagVal = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? Number(args[i + 1]) : dflt; };
const chunkSize = flagVal("--chunk-size", 500);
const maxBytes = flagVal("--max-bytes", 2.5 * 1024 * 1024);
const gzip = args.includes("--gzip");
if (!(chunkSize >= 1)) { console.error("--chunk-size must be >= 1"); process.exit(1); }
if (!(maxBytes >= 1024)) { console.error("--max-bytes must be >= 1024"); process.exit(1); }

const srcPath = path.join(__dirname, "full-corpus.json");
if (!fs.existsSync(srcPath)) { console.error("missing", srcPath, "— run full generation first"); process.exit(1); }
const corpus = JSON.parse(fs.readFileSync(srcPath, "utf8"));
const tokens = corpus.tokens;
if (!Array.isArray(tokens) || tokens.length === 0) { console.error("full-corpus.json has no tokens"); process.exit(1); }

// Integrity: recompute corpusHash exactly as generate.js defines it.
const recomputed = "0x" + sha256hex(JSON.stringify(tokens.map(e => [e.tokenId, e.answerHash])));
if (recomputed !== corpus.corpusHash) {
  console.error(`corpusHash mismatch: file ${corpus.corpusHash} vs recomputed ${recomputed}`);
  process.exit(1);
}
for (let i = 0; i < tokens.length; i++) {
  if (tokens[i].tokenId !== TRIAL_IDS[i]) { console.error(`token id gap at index ${i}: ${tokens[i].tokenId}`); process.exit(1); }
}

const header = {
  collection: corpus.collection, chainId: corpus.chainId, generated: corpus.generated,
  corpusHash: corpus.corpusHash, timelockModulus: corpus.timelockModulus,
  corpusVersion: corpus.corpusVersion,
};
// Byte budget: serialized header + startId/endId/tokens wrapper, estimated
// generously; exact size is checked after serialization below.
const overhead = Buffer.byteLength(JSON.stringify({ ...header, startId: 6666, endId: 6666, tokens: [] })) + 64;
const tokenBytes = tokens.map(t => Buffer.byteLength(JSON.stringify(t)) + 1); // + comma

const outDir = path.join(__dirname, "full");
fs.mkdirSync(outDir, { recursive: true });
// Remove stale chunks from a previous split so the manifest is the only truth.
for (const f of fs.readdirSync(outDir)) if (/^chunk-.*\.json(\.gz)?$/.test(f)) fs.unlinkSync(path.join(outDir, f));

const chunks = [];
let i = 0;
while (i < tokens.length) {
  // Never cross a chunkSize-token block boundary: oversized blocks
  // subdivide internally, fitting blocks stay byte-identical.
  const blockEnd = Math.min(tokens.length, (Math.floor(i / chunkSize) + 1) * chunkSize);
  let j = i, size = overhead;
  while (j < blockEnd && size + tokenBytes[j] <= maxBytes) {
    size += tokenBytes[j]; j++;
  }
  if (j === i) { console.error(`single token ${tokens[i].tokenId} exceeds --max-bytes`); process.exit(1); }
  const slice = tokens.slice(i, j);
  const startId = slice[0].tokenId, endId = slice[slice.length - 1].tokenId;
  const body = JSON.stringify({ ...header, startId, endId, tokens: slice });
  const plain = Buffer.from(body, "utf8");
  if (!gzip && plain.length > maxBytes) {
    console.error(`chunk ${startId}-${endId} serialized to ${plain.length} > --max-bytes ${maxBytes}`);
    process.exit(1);
  }
  const out = gzip ? zlib.gzipSync(plain, { level: 9, mtime: 0 }) : plain;
  const file = `chunk-${startId}-${endId}.json${gzip ? ".gz" : ""}`;
  fs.writeFileSync(path.join(outDir, file), out);
  chunks.push({
    file, startId, endId, count: slice.length,
    sha256: crypto.createHash("sha256").update(out).digest("hex"),
    bytes: out.length, uncompressedBytes: plain.length,
  });
  console.log(`${file}: ${slice.length} tokens, ${(out.length / 1048576).toFixed(2)} MiB${gzip ? " gz" : ""}`);
  i = j;
}

const manifest = {
  ...header,
  format: gzip ? "gzip-json-chunks" : "json-chunks",
  totalTokens: tokens.length, firstTokenId: tokens[0].tokenId,
  lastTokenId: tokens[tokens.length - 1].tokenId, chunks,
};
fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));
const total = chunks.reduce((a, c) => a + c.bytes, 0);
console.log(`manifest: corpus/full/manifest.json — ${tokens.length} tokens, ${chunks.length} chunks, ${(total / 1048576).toFixed(2)} MiB total${gzip ? " gz" : ""}`);
console.log(`corpusHash ${corpus.corpusHash}`);
