# Corpus — trials, sealing, difficulty, time-lock work

**Corpus v3 (2026-12-13) supersedes earlier corpora. Old answers are
invalid. Supply 6,666; genesis 333 random IDs from 1–6621 (no
Praetor/Archon); 6,333 trial tokens. Corpus hash: `0xb57915681f10f1939c729027dc12a8e475b1ad73603c25cdbd392b173f321313`.
Ethereum mainnet is live: contract `0x58Aa6Cf7Ea6FB6def0B3a3929Dd4bE4EA1489FE8` (chain 1, deploy block 26634921).**

## Files

- `genesis-ids.json` — published list of the 333 random genesis IDs (CSPRNG draw from 1–6621) with rank distribution; the onchain bitmap must match it.
- `sealing.js` — sealed-trial packaging, final answer, answer hash, commitment.
- `sample-corpus.json` — public sample (89 tokens, up to 10 per rank).
- `sample-answers.private.json` — **SECRET** sample answers + time-lock
  trapdoor `timelockPhi` (gitignored).
- `seeding.js` — answer-hash list builder (real hashes at real ids;
  sample dummy-fill). `node corpus/seeding.js --sample` rebuilds the
  sample list from `sample-corpus.json` without regenerating answers.
- `sample-seeding.json` — rehearsal answer-hash list: batches of
  explicit trial IDs covering all 6,333 trial tokens, 89 real hashes
  at their sparse real ids (`realIds`) + 6,244 dummy hashes, marked
  `rehearsalOnly` (deploy refuses on mainnet). Genesis IDs never
  appear. The Merkle root sealed onchain is built over this list
  (sample) or `full-seeding.json` (launch); see `../lib/merkle.js`.
- `split.js` — splits `full-corpus.json` into uncompressed JSON chunks +
  manifest (`--gzip` for the legacy gzipped output).
- `full/manifest.json` + `full/chunk-<start>-<end>.json` — published full
  corpus distribution (42 plain-text chunks, each ≤2.5 MiB, SHA-256 per chunk in the
  manifest; miner loads the manifest directly, default when present, and
  verifies each chunk's SHA-256 on load; `.json.gz` chunks still load).
- `full-seeding.json` — full answer-hash list (explicit ID lists).
  Its Merkle root, sealed onchain at deploy, is
  `0x41738898393eaf5e11f2db23474c65bddde062c555f78e95c676f5bc3c742ee4`.
- `full-seed.private.json` / `full-answers.private.json` — **SECRET**
  (gitignored, 600): corpus seed, answers, time-lock trapdoor.

## Quiz themes, answer formats, trial levels (v3)

Quiz themes cycle through, in order:

1. Human history timeline
2. Quran arithmetic/abjad (factual, respectful)
3. Math
4. Physics
5. AI journey
6. Future-AI defined model

All data needed to work a trial is given in the prompt, and every trial
has exactly one exact answer. Difficulty comes from reasoning and
sequential compute, never ambiguity.

Answer formats vary by trial: number-groups, a single word, or a long
hyphenated one-liner — then the time-lock suffix (below).

Trial level starts at 3 and rises by rank and within each token's chain.
`data` in the corpus contains only public givens — never the secret — at
every level. Generation redraws unless exactly one exact answer
exists.

The puzzle layer is reasoning and tooling; the sequential-work component
is below.

## Time-lock work component (every trial)

Every trial also carries sequential work that cannot be parallelized per
token or shared across tokens:

```
x = a                       (a unique per trial, public)
repeat t times: x = x^2 mod N    (N = 2048-bit RSA modulus, public)
component = first 32 hex chars of SHA256(decimal string of final x)
final answer = puzzle answer + "-" + component
```

The corpus creator knows `phi(N)` (trapdoor, stored only in the private answers
file) and computes the component by exponent reduction. Anyone without
the factorization of N must do all `t` squarings in sequence — parallel
hardware does not split a single token, it only lets work proceed on more
tokens at once. Factoring a 2048-bit modulus is assumed infeasible; if
`phi(N)` or the corpus seed leaks, the work component is void for every
trial (treat both like private keys).

The amount of sequential work rises with rank. Trial level starts at 3
and rises by rank and within each chain, on top of this work.

| Rank | Trials per token | Trial supply | Trials total |
|---|---:|---:|---:|
| Sentry | 1 | 2,139 | 2,139 |
| Watcher | 1 | 1,573 | 1,573 |
| Guard | 2 | 1,134 | 2,268 |
| Warden | 2 | 705 | 1,410 |
| Keeper | 3 | 430 | 1,290 |
| Captain | 3 | 217 | 651 |
| Marshal | 3 | 90 | 270 |
| Praetor | 4 | 36 | 144 |
| Archon | 4 | 9 | 36 |
| **Total** | | **6,333** | **9,781** |

Trial supply excludes genesis IDs (Sentry 111, Watcher 77, Guard 66,
Warden 45, Keeper 20, Captain 8, Marshal 6, Praetor 0, Archon 0).

Warden trial tokens in IDs 5667–5850 carry added sequential work, so
trial tokens in the last 1,000 IDs (5667–6666; 955 trial tokens) carry
the higher sequential-work floor.

All trial tokens open day one; there are no unlock waves or contract
pacing.

## Sealing

Trial 1 is public. Trial *i* > 1 is AES-256-CBC encrypted with
key = SHA256(previous answer), IV = first 16 bytes of
SHA256(`<tokenId>|iv|<i>`) where **i is the 0-based trial index** (trial 2
uses i=1, trial 3 uses i=2, trial 4 uses i=3).
Final answer bytes = UTF-8 of SHA256 hex of `<tokenId>|<ans1>|<ans2>|...`.
Onchain answer hash = `keccak256(abi.encode(tokenId, answerBytes))`.
Commitment = `keccak256(abi.encode(waker, tokenId, answerBytes, salt))`.

## Answer spaces (brute-force floor)

Answer formats vary by trial — number-groups, a single word, or a long
hyphenated one-liner — each followed by the 128-bit time-lock component.
Guessing a full answer or brute-forcing the onchain hash is infeasible;
solving plus the sequential work is the only practical path.

## Checking the corpus

- Every chunk's SHA-256 is listed in `full/manifest.json`; the miner
  verifies each chunk before use.
- `corpusHash` (manifest + seeding file) and the Merkle root over
  all 6,333 answer hashes are sealed onchain at deploy, after
  exactly 333 genesis bitmap bits are set. Anyone can rebuild the
  root and any token's proof from `full-seeding.json`.
- Genesis IDs are published in `genesis-ids.json`; trial tokens are
  every other ID. Genesis IDs carry no trials.

**Status: corpus v3 generated and split — hash `0xb57915681f10f1939c729027dc12a8e475b1ad73603c25cdbd392b173f321313`,
42 chunks, 89.04 MiB total. Verification: all 6,333 tokens / 9,781 trials checked blind in private verification, plus an independent 45-token spot-check across all ranks (5 per rank).
Chunks are plain UTF-8 JSON, not gzipped, because the GitHub push path is
a text-only snapshot; each chunk holds at most 500 tokens and at most
2.5 MiB, and the miner defaults to the manifest and verifies chunk
hashes on load. Earlier corpora, chunks, and seeding must not be used
for launch.**
