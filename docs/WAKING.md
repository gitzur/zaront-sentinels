# WAKING — commit, wait, reveal

You passed the quiz and your answers are saved locally. Claiming is
three steps: **commit** a sealed promise, **wait 60 blocks**,
**reveal** the answer and wake the sentinel. The wake carries
0 ETH; you pay only gas for the two transactions.

First time here? [AWAKENING.md](AWAKENING.md) walks the whole
path. Still solving? [TRIALS.md](TRIALS.md).

> **STATUS — SEPOLIA REHEARSAL LIVE, MAINNET NOT DEPLOYED YET.**
> Sepolia contract: `0x278947A49f34ad3f1A891D629cA1c56DDF9E087A`.
> Mainnet (chain 1) values replace the rehearsal values at launch.
> Never trust a contract address from anywhere else.

## Environment setup

The miner reads four environment variables. Your private key
belongs in the environment on your own machine — nowhere else,
ever. Use a dedicated wallet for waking.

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

On mainnet the shape is the same: an Ethereum (chain 1) RPC, the
mainnet contract address from the README status table, and no
`ALLOW_NON_ETH`.

## The three steps

```bash
node miner/wake.js commit 100 --send   # sealed promise, answer hidden
# wait 60 blocks — the tool prints the reveal block
node miner/wake.js reveal 100 --send   # answer revealed, sentinel wakes
node miner/wake.js status 100
```

### 1. Commit

`commit(bytes32)` posts a hash binding your wallet, the token,
your answer, and a salt. The answer itself stays hidden. This is
the anti-copy lock: nobody watching the mempool can see your
answer and take the sentinel first.

### 2. Wait 60 blocks

The wait is **60 blocks (~12 minutes on Ethereum), fixed for everyone** — every wallet, every
rank. A random wait was considered and set aside: when two people
race the same sentinel, the shorter wait would win, and that is
not a fair race. The miner prints the block at which reveal opens
and counts down if you run reveal early.

### 3. Reveal

`mint(tokenId, answer, salt)` posts the answer. The contract
checks it, with the Merkle proof the miner builds from the public
answer-hash list, against the one root sealed at deploy. Correct,
and the sentinel wakes into your wallet as an ERC-721 with onchain
art and its oath line in the metadata.

Both transactions print a preview first — contract, chain,
function, value (0 ETH) — and still require typing `yes` with
`--send`. If a preview shows anything else, stop and check your
environment.

## Race rules

- Every trial sentinel is open from day one. Someone else may be
  working on the same one right now; the corpus is public.
- Two wallets can both commit to the same sentinel. The first
  valid reveal after the 60-block wait wakes it. The other reveal
  reverts because the token is already awake — that wallet spent
  gas only, and can pick another sentinel.
- A commit binds one wallet to one token and one answer. It cannot
  be transferred, edited, or reused for another token.
- Genesis IDs cannot be committed or revealed. The miner refuses
  them before anything is sent.
- Nothing changes after the corpus is sealed onchain: answers,
  genesis list, and supply are locked for everyone, including
  Zaront.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Quiz says "wrong" for an answer you trust | Stale clone / old corpus version | `git pull`, re-run `quiz 100` |
| Quiz refuses the ID | Genesis ID or out of range | Pick a non-genesis ID; check `../corpus/genesis-ids.json` |
| Reveal reverts "wrong answer or proof" | Wrong answer, or `CONTRACT_ADDRESS` points at an old or other deployment whose sealed root differs | Check the answer; set `CONTRACT_ADDRESS` to the address in the README status table, redo commit, wait 60, reveal |
| Reveal reverts, token already awake | Someone revealed first | Pick another sentinel; your commit cost gas only |
| Reveal too early | 60-block wait not finished | Wait for the reveal block the miner printed |
| Miner refuses chain | RPC chain is not 1 and `ALLOW_NON_ETH` unset | Mainnet: use an Ethereum RPC. Sepolia rehearsal: set `ALLOW_NON_ETH=1` |
| "PRIVATE_KEY env not set" | Key not in environment | Export it in your shell only — never paste it in chat, issues, or code |
| Chunk hash mismatch in miner | Corrupted or partial clone | Re-clone; the miner refuses unverified chunks on purpose |
| Site counters look stale | RPC read failed; the site shows last real state, never invented numbers | Refresh; counters come from contract reads, not a database |

## Security notes

- Use a dedicated wallet for waking. Keep serious funds elsewhere.
- Nobody from Zaront will ask for your private key, a seed phrase,
  or a signature outside commit and reveal.
- The site never asks you to connect a wallet. The miner CLI in
  this repo is the only claim path.
- The contract is unaudited. Read it before you trust it:
  `../contracts/ZarontSentinels.sol`.
- Only trust contract addresses listed in the
  [README](../README.md) and on zarontsentinels.fun.

Words explained: [LEXICON.md](LEXICON.md). The whole idea:
[README.md](../README.md).
