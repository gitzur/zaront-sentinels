# AWAKENING — your first wake

New here? This page is the whole path, in order. No sale, no
allowlist, no mint button. You pick a sealed sentinel, pass its
trials by hand, and wake it into your wallet. The wake costs
0 ETH — you pay only network gas.

**Site:** https://www.zarontsentinels.fun — the Vault Wall: every
face, live counters, no wallet prompt. Waking happens only through
the miner in this repo. Any site asking you to connect a wallet to
wake a sentinel is not ours.

## What this is, in plain words

- **6,666** armored robot sentinels live on Ethereum as ERC-721
  tokens. Their faces are drawn onchain — no server hosts the art.
- **333** are genesis: reserved IDs, drawn at random, published in
  `../corpus/genesis-ids.json` and marked on the site. You cannot
  wake those.
- **6,333** sit behind sealed trials. Every one is open from day
  one, in any order. Pick any number you like.
- Higher rank means fewer sentinels and more trials guarding each
  one: Sentry (2,250, 1 trial) up to Archon (9, 4 trials). The
  headline numbers are in the [README](../README.md#numbers).

## What you need

1. **Git** — to clone this repo.
2. **[Node.js 20 or newer](https://nodejs.org/en/download)** — to run the miner.
3. **An Ethereum wallet** — a dedicated one is best. Keep serious funds
   elsewhere. Your private key goes in an environment variable on
   your own machine, nowhere else, ever. Nobody from Zaront will
   ask for it.
4. **A little ETH for gas** — commit and reveal are ordinary
   transactions. The wake itself carries 0 ETH.

No wallet is needed to look around or to take the quiz. The wallet
only enters at commit and reveal.

## Practice on testnet first

> **STATUS — SEPOLIA REHEARSAL LIVE, MAINNET NOT DEPLOYED YET**
>
> | | |
> |---|---|
> | Launch chain | Ethereum mainnet (chain 1), not deployed yet |
> | Rehearsal | Sepolia (chain 11155111), live |
> | Sepolia contract | `0x278947A49f34ad3f1A891D629cA1c56DDF9E087A` |
> | Sepolia renderer | `0xD78c4643508C89Af3d72055F55475CF2d784Fa82` |
> | Mainnet contract | Lands here and in the README at launch |
>
> The Sepolia contract is a rehearsal only. Its tokens have no mainnet
> value. Never trust a Zaront contract address that is not listed in
> the [README](../README.md) or on the site.

Testnet sentinels are rehearsal only. Waking one there proves your
setup works; it does not reserve anything on mainnet.

## Step by step: first wake

### 1. Clone and install

```bash
git clone https://github.com/gitzur/zaront-sentinels.git
cd zaront-sentinels
npm install
```

Already cloned before? Run `git pull` first. Corpus versions
supersede each other, and answers from an old clone are invalid.

### 2. Look around (no wallet needed)

```bash
node miner/wake.js list --rank Sentry   # what is sealed, by rank
node miner/wake.js show 100            # read trial 1 of #100
```

`show` prints the first trial. Later trials stay sealed until the
one before them is answered, so a chain cannot be read ahead.

### 3. Take the quiz

```bash
node miner/wake.js quiz 100
```

The quiz is manual entry only: the tool shows a trial, you type the
answer. Wrong means try again — the answer is never shown. Correct
unseals the next trial. Progress saves locally and resumes where
you left off, so you can stop and come back.

What the trials look like: [TRIALS.md](TRIALS.md).

### 4. Set your environment

Bash:

```bash
export RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
export CONTRACT_ADDRESS=<Sepolia rehearsal address from the README status table>
export ALLOW_NON_ETH=1                  # Sepolia only; drop on mainnet
export PRIVATE_KEY=<your wallet key>    # environment only, never in chat
```

PowerShell:

```powershell
$env:RPC_URL="https://ethereum-sepolia-rpc.publicnode.com"
$env:CONTRACT_ADDRESS="<Sepolia rehearsal address from the README status table>"
$env:ALLOW_NON_ETH="1"
$env:PRIVATE_KEY="<your wallet key>"
```

### 5. Commit, wait, reveal

```bash
node miner/wake.js commit 100 --send   # sealed promise, answer hidden
# wait 60 blocks — the tool tells you the reveal block
node miner/wake.js reveal 100 --send   # answer revealed, sentinel wakes
node miner/wake.js status 100
```

- **Commit** posts a hash binding your wallet, the token, your
  answer, and a salt. The answer itself stays hidden, so nobody
  watching the mempool can copy it.
- **Wait 60 blocks.** Fixed for everyone, every rank — that is
  what keeps a race for the same sentinel fair.
- **Reveal** posts the answer. The contract checks it against the
  Merkle root sealed at deploy, with a proof the miner builds from
the public answer-hash list. Correct, and the sentinel wakes into your
  wallet.

Both steps print a preview first — contract, chain, function,
value (0 ETH) — and still require typing `yes` with `--send`. If a
preview shows anything else, stop.

The full claiming rules, race rules, and fixes for common errors:
[WAKING.md](WAKING.md).

## Where to go next

| You want… | Go to |
|---|---|
| What the trials are like | [TRIALS.md](TRIALS.md) |
| Commit / reveal details and error fixes | [WAKING.md](WAKING.md) |
| A word explained | [LEXICON.md](LEXICON.md) |
| The whole idea, numbers, fairness | [README.md](../README.md) |
| The long-form paper | [docs/WHITEPAPER.md](WHITEPAPER.md) |
| To verify before you trust | [README — Verify](../README.md#verify) |

*Pass the trials. Wake one.*
