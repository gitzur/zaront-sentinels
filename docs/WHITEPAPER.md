# ZARONT SENTINELS

*A short paper. Nothing to buy.*

## I. The Sealed Vault

There are 6,666 sentinels. Armored robot faces, drawn onchain, standing in
nine ranks on Ethereum. Three hundred thirty-three are held in reserve —
random token numbers drawn from the Sentry-to-Marshal range, published
before launch. The other six thousand three hundred thirty-three are
sealed behind trials.

No sentinel is for sale. A sentinel wakes when someone solves its trials
and proves the answer onchain. The wake costs nothing but gas.

## II. What You Need

A wallet. A little ETH for gas. Your own head.
Nothing to buy, nothing to stake, no list to join.

## III. The Nine Ranks

Sentry, Watcher, Guard, Warden, Keeper, Captain, Marshal, Praetor, Archon.

Two thousand two hundred fifty Sentries stand at the bottom of the wall.
Nine Archons stand at the top. The higher the rank, the fewer there are,
and the more trials guard them. Rank is fixed by token number and cannot
move. No Praetor or Archon is in the genesis reserve.

## IV. The Trials

The quiz themes cycle through the human history timeline, Quran
arithmetic/abjad — factual, and treated with respect — math, physics, the
AI journey, and a future-AI defined model. Each sentinel carries between
one and four trials. The first is open to read. Each later trial is sealed,
and opens only with the answer to the one before it. All data needed is
given in the prompt.

Answer formats vary by trial: number-groups, a single word, or a long
hyphenated one-liner — then the time-lock suffix.

Trial level starts at 3 and rises by rank and within each chain.
Sequential work rises with rank. Every trial has exactly one exact answer, stated plainly enough
that a correct answer always lands on it.

## V. The Waking

Pick any sealed sentinel. Work its trials. Then commit: a sealed promise
that binds your wallet, the sentinel, and your answer, without showing any
of it. Wait sixty blocks. Reveal.

The wait and the binding exist for one reason — so nobody can watch your
answer arrive and take the sentinel first. What you solved, you wake.

The wait is a fixed sixty blocks for everyone. A random wait was
considered and set aside: when two people race the same sentinel, the
shorter wait would win, and that is not a fair race.

## VI. The Open Vault

Every trial sentinel is open from the first day. No phases, no allowlist,
no early door. The corpus of trials is public. Anyone may read it, anyone
may work, in any order, until the wall is lit.

## VII. What Zaront Can and Cannot Do

Zaront keeps the genesis reserve of 333 and receives 5% creator
earnings on secondary sales, enforced on marketplaces that honour the
transfer validator. That is the whole of it.

Once the corpus is sealed onchain, Zaront cannot change an answer, cannot
add a sentinel, cannot wake one without solving, and cannot close the
vault. The contract has no such hands.

## VIII. Verify Everything

The contract is public. The corpus hash and one Merkle root over
every answer hash are written onchain before the first
wake, so the trials cannot be swapped afterward. The art is drawn by the
contract itself; no server holds the faces. The trials are public, the
answers are hashed, and every wake can be checked by anyone.

## IX. Vault Features (Planned)

The features below are planned, not live. None of them changes who can
wake a sentinel, what a wake costs, or the trials themselves. They are
decoration and record-keeping around the wall.

- **Sentinel names.** Each sentinel gets a generated name drawn from its
  rank and traits, shown in its metadata and on the site wall.
- **First-wake crown.** The first wallet to wake a sentinel of each rank
  earns a permanent badge recorded with that sentinel.
- **Wake bell.** When a sentinel wakes, the site wall marks the moment
  live — a bell and a burst of light on the newly lit face.
- **Eclipse flicker.** At a fixed block interval, one sealed face on the
  wall flickers awake for a moment, then thinks better of it. Theatre
  only; it grants nothing.
- **Wall graffiti.** An owner may set the glow colour of their woken
  sentinel on the site wall, turning the vault into a living mosaic.
- **Genesis blessing.** Genesis holders may periodically bless one sealed
  trial sentinel, marking it on the wall. A blessing is a social signal
  only — it gives no advantage in waking.
- **666 club.** Sentinels whose numbers carry the 666 pattern wear a
  special trait chip, for collectors who hunt numbers.

## X. Questions, Answered Plainly

**Is waking free?** Yes. The wake carries 0 ETH; only network gas is
paid, for commit and for reveal.

**Will sentinels appear on marketplaces?** On Ethereum mainnet,
marketplaces index the collection after deploy
and the first mint. Testnet rehearsals do not appear, which is normal.

**Why no mint button on the site?** The miner is the only claim path.
The wall is for looking; the quiz is for waking. A page asking you to
connect a wallet to wake a sentinel is not ours.

**What if two people solve the same sentinel?** Both may commit. The
first valid reveal after the fixed sixty-block wait wakes it. The
fixed wait keeps the race fair.

**Must a particular model or program be used?** No. Answers are exact
text, checked by hash. Work however you choose; the miner takes typed
answers only.

**What does 5% apply to?** Secondary sales, as creator earnings —
never to waking. Enforcement follows the transfer-validator switch-on
after mainnet deploy; before that it is a signal.

## XI. When Something Fails

- An answer the quiz rejects on an old clone is usually an old corpus:
  update the clone and quiz again. Old answers are invalid.
- A reveal that reverts with "wrong answer" usually means the miner
  was pointed at a different deployment than the corpus in hand. Check
  the contract address against the README status table, commit again,
  wait sixty blocks, reveal.
- A reveal that reverts because the sentinel is awake means another
  waker revealed first. The wall is large; pick another face.
- A refused ID is genesis or out of range. Genesis numbers are
  published and marked on the wall.
- A key belongs in the environment of your own machine and nowhere
  else. Nobody will ask for it. A preview showing value above zero is
  a reason to stop.

## XII. Glossary

- **Sentinel** — one of the 6,666 faces; an ERC-721 token.
- **Sealed** — not yet woken; also, of the corpus, locked onchain.
- **Awake** — woken and minted.
- **Trial** — one puzzle step; one to four per sentinel, in order.
- **Commit** — a hash binding wallet, token, answer, and salt.
- **Reveal** — the answer posted after sixty blocks, waking the face.
- **Genesis** — the 333 reserved sentinels, published before launch.
- **Corpus** — the public trials: a manifest and 42 chunks.
- **Time-lock** — sequential squaring inside every answer.
- **Oath** — the line each sentinel carries.
- **Vault Wall** — the site: faces and counters, no wallet.

## XIII. The Record

Ethereum mainnet (chain 1) is the launch chain; Sepolia (11155111)
is the rehearsal chain. Neither contract is deployed yet. Corpus hash
`0xb57915681f10f1939c729027dc12a8e475b1ad73603c25cdbd392b173f321313`.
The wall stands at zarontsentinels.fun. Contract addresses join this
record at deploy; trust no address that is not written here or in the
README.

## XIV. No Promise

A sentinel is art, and proof of the work that woke it. Nothing more is
promised. The planned features above are decoration, not a roadmap of
returns; there is no token and no yield.
There are 6,666 faces in the dark, and a way to light them.

*Pass the trials. Wake one.*
