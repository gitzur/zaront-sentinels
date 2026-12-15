# LEXICON — the vault in plain language

Every project word, defined once. New here?
[AWAKENING.md](AWAKENING.md) is the front door.

- **Sentinel** — one of the 6,666 armored robot faces. Each is an
  ERC-721 token on Ethereum, with its face drawn onchain.
- **Rank** — the tier a sentinel belongs to, fixed by its token
  number and never moving: Sentry, Watcher, Guard, Warden, Keeper,
  Captain, Marshal, Praetor, Archon. Higher rank means fewer
  sentinels and more trials guarding each one. Archon is the top:
  9 sentinels, IDs 6658–6666.
- **Genesis** — the 333 reserved sentinels. Their IDs were drawn
  at random from 1–6621 (no Praetor, no Archon), published in
  `../corpus/genesis-ids.json` before launch, marked on the site, and
  refused by the miner. They are not wakeable through trials.
- **Sealed** — two uses. A *sealed sentinel* has not been woken
  yet; its trials still guard it. A *sealed corpus* is locked
  onchain: the Merkle root over the answer hashes, the genesis
  list, and supply can no longer
  change, for anyone.
- **Awake** — woken and minted to a wallet. An awake sentinel is
  owned, transferable, and shows on marketplaces like any ERC-721.
- **Trial** — one puzzle step guarding a sentinel. 1–4 per
  sentinel depending on rank, opened in order: trial 2 unseals
  only with the answer to trial 1. See [TRIALS.md](TRIALS.md).
- **Quiz** — the miner's manual question-and-answer flow:
  `node miner/wake.js quiz 100` shows a trial, you type the
  answer, wrong means try again, correct unseals the next.
- **Commit** — the first claiming transaction. It posts a hash
  binding your wallet, the token, your answer, and a salt, without
  revealing the answer, so nobody can copy it from the mempool.
- **Reveal** — the second claiming transaction, after the
  60-block wait. It posts the answer; the contract checks the
  sealed hash and wakes the sentinel into your wallet. See
  [WAKING.md](WAKING.md).
- **60-block wait** — the fixed gap between commit and reveal,
  the same for every wallet and rank. It is what keeps a race for
  the same sentinel fair.
- **Corpus** — the public set of all trials: a manifest plus 42
  JSON chunks in `../corpus/`, covering all 6,333 trial tokens and
  9,781 trials. Each chunk's SHA-256 is in the manifest, and the
  corpus hash is sealed onchain.
- **Time-lock** — the work component at the end of every trial
  answer: repeated squaring of a given number modulo a given
  modulus, hashed. Sequential work that cannot be parallelized
  within one token or shared across tokens.
- **Miner** — `miner/wake.js`, the command-line tool in this repo
  and the only claim path. It lists, shows, quizzes, commits, and
  reveals. It signs locally and previews before sending.
- **Vault** — the whole collection as a place: 6,666 sentinels
  sealed behind trials until someone wakes them.
- **Vault Wall** — the site, https://www.zarontsentinels.fun:
  every face, live counters from contract reads, trial drawer, no
  wallet prompt and no web mint.
- **Oath** — the line each sentinel carries in its onchain
  metadata.
- **Wake** — to pass a sentinel's trials and claim it through
  commit and reveal. Free, gas only. Also the verb for what the
  sentinel does: it wakes.

Back to [AWAKENING.md](AWAKENING.md) or the
[README](../README.md).
