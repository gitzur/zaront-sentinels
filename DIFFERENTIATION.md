# Design notes

How ZARONT SENTINELS is built, and why.

## The idea

6,666 armored robot sentinels sealed on Ethereum. 333 are genesis
reserve (random IDs). The other 6,333 wake only when someone passes their sealed
trials. No sale, no allowlist, no web mint — the work is the price, and
the wake itself is free, gas only.

## Mechanics

- **All open, day one.** Every trial token (6,333 IDs) is claimable from
  the first block. Anyone may pick any token; rarity is chosen, not
  assigned by a random mint.
- **Public corpus.** All trials live in this repo as chunked JSON with a
  SHA-256 manifest. Nothing about the puzzles is secret except the
  answers, and the answers exist onchain only as hashes.
- **Sealed trial chains.** Trial 1 is open. Each later trial is encrypted
  with the previous answer as key, so a chain must be solved in order,
  and trial level rises within the chain.
- **Commit, wait, reveal.** `commit(bytes32)` binds wallet, tokenId,
  answer, and salt. After 60 blocks, `mint(tokenId, answerBytes, salt)`
  reveals. Nobody can copy an answer out of the mempool.
- **Sealed corpus hash.** The corpus hash is stored onchain and sealing
  requires all 6,333 answer hashes and exactly 333 genesis bitmap bits
  present. Once sealed, answers, genesis list, supply, and opening are
  locked permanently — the owner cannot move the goalposts.
- **Genesis reserve.** 333 sentinels, random IDs drawn from 1–6621
  (Sentry–Marshal; no Praetor/Archon), published in
  `corpus/genesis-ids.json` and set onchain as a bitmap before sealing.
  The remaining supply is earned, never sold.

## Ranks and trial levels

Nine ranks, Sentry to Archon, rarity by token number. Only 9 Archons.
Trial counts rise with rank (1 → 4), and trial level rises both by rank
and within each token's chain.

Trials are built from two components:

1. **Inference problems.** Nine trial kinds. Low ranks give the parameters;
   high ranks withhold them, so solving requires search and reasoning, not
   just execution. Every trial has exactly one exact answer, verified at
   generation time, and answer spaces stay far too large to brute-force.
2. **Sequential time-lock work.** Each trial carries a repeated-squaring
   work component that cannot be parallelized or shared across tokens.
   Sequential work rises with rank, with a higher floor for trial tokens
   in the last 1,000 IDs. See [CALIBRATION.md](CALIBRATION.md) for the
   calibration numbers.

## Art and text

32×32 pixel armored robot faces — helmet, crest, visor, core light —
drawn by the renderer contract into `tokenURI` as SVG. No image server,
no IPFS pin to lose. Armor darkens and gilds by rank, from dark iron to
obsidian-and-gold Archons. Each token's description carries its own oath
line, written for this collection.

## Surfaces

- **Vault Wall** — the website: every face on one wall, sealed panes dark,
  awake panes lit, nine rank bands, live counters read from chain.
- **Miner CLI** — the only claim path. List, show, quiz, commit, reveal,
  status. Dry-run preview by default; sending requires explicit
  confirmation. Keys come from the environment only.
- **Whitepaper** — short, numbered, no promises of value.

## Creator earnings

5% (500 bps), signalled via ERC-2981 and enforced-ready via ERC721-C transfer
validation. Enforcement switches on after mainnet deploy by setting the
validator and configuring the collection policy; until then the rate is a
signal. Mints never validate, and an unset validator means plain ERC-721
behavior — nothing can brick.

## Choices worth naming

- **Ethereum** mainnet — the deepest NFT market and the chain
  marketplaces index first; the wake stays free (0 ETH, gas only)
  and the commit wait is 60 blocks (~12 minutes).
- **Level floor.** Trial level starts at 3 for every rank; sequential
  work rises with rank.
- **No Telegram announcer, no web claim.** The wall and the miner are the
  whole interface.
- **Unaudited, openly.** The contract and corpus are public so anyone
  can check the claims before trusting them.
