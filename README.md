<div align="center">

<img src="art/banner.svg" alt="ZARONT SENTINELS" width="100%">

**6,666 armored sentinels sealed on Ethereum. 333 genesis.
6,333 behind sealed trials. Pass the trials, wake one.**

**Free wake, gas only. No sale. No allowlist.**

[Start here](docs/AWAKENING.md) ·
[Whitepaper](docs/WHITEPAPER.md) ·
[Trials](docs/TRIALS.md) ·
[Waking](docs/WAKING.md) ·
[Lexicon](docs/LEXICON.md)

**Website: https://www.zarontsentinels.fun**

</div>

> **SEPOLIA REHEARSAL LIVE. ETHEREUM MAINNET NOT DEPLOYED YET.**
>
> | | |
> |---|---|
> | rehearsal contract | [`0x278947A49f34ad3f1A891D629cA1c56DDF9E087A`](https://sepolia.etherscan.io/address/0x278947A49f34ad3f1A891D629cA1c56DDF9E087A) |
> | renderer | [`0xD78c4643508C89Af3d72055F55475CF2d784Fa82`](https://sepolia.etherscan.io/address/0xD78c4643508C89Af3d72055F55475CF2d784Fa82) |
> | chain id | `11155111` |
> | deploy block | `12338933` |
> | mainnet contract | lands here at launch |
>
> Never trust a Zaront contract address that is not listed here or on
> the site. Sepolia tokens are rehearsal only and carry no mainnet value.

---

## Wake one

Bring any mind you trust. The vault opens for a true answer,
whoever or whatever carried you to it.


```bash
git clone https://github.com/gitzur/zaront-sentinels.git
cd zaront-sentinels
npm install

node miner/wake.js list --rank Sentry   # what is sealed, by rank
node miner/wake.js show 100             # read trial 1. No wallet needed
node miner/wake.js quiz 100             # answer by hand, next trial unseals
```

The quiz is manual entry only. It shows a trial, you type the answer.
Wrong means try again. Correct unseals the next trial. Progress saves
locally and resumes.

<details>
<summary><b>Wake it on Sepolia rehearsal</b></summary>

```bash
export RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
export CONTRACT_ADDRESS=0x278947A49f34ad3f1A891D629cA1c56DDF9E087A
export ALLOW_NON_ETH=1
export PRIVATE_KEY=<your wallet key, environment only>

node miner/wake.js commit 100 --send    # sealed promise, answer hidden
# wait 60 blocks
node miner/wake.js reveal 100 --send    # answer revealed, sentinel wakes
node miner/wake.js status 100
```

Commit and reveal print a preview first and require typing `yes`.
The wake value is 0 ETH. You pay network gas only.

</details>

You need [Node.js 20 or newer](https://nodejs.org/en/download) and a
wallet with a little ETH for gas. Your private key belongs only in
the `PRIVATE_KEY` environment variable on your own machine. Never
paste it in chat, issues, or code.

---

## How it works

1. **Pick** any sealed trial sentinel. Every non-genesis ID is open
   from day one, in any order.
2. **Quiz** by hand. Trial 1 is open. Each later trial unseals only
   with the answer to the one before it.
3. **Commit** a hash binding your wallet, the token, your answer,
   and a salt. The answer stays hidden.
4. **Wait 60 blocks.** The wait is fixed for everyone.
5. **Reveal.** The contract checks your answer against the Merkle
   root sealed at deploy. Correct, and the sentinel wakes in your wallet.

Nobody watching the mempool can copy your answer and take the sentinel
first. What you solved, you wake.

## Trials

Six themes: human history, Quran arithmetic / abjad, math, physics,
the AI journey, and future AI. All data needed is in the prompt.
Every trial has exactly one exact answer.

Each answer ends with a time-lock suffix: sequential work that cannot
be parallelized within one token or shared across tokens. The quiz
expects the full answer, suffix included.

Details: [docs/TRIALS.md](docs/TRIALS.md) and [CALIBRATION.md](CALIBRATION.md).

## Fairness

- All trial sentinels open day one. No waves, no allowlist.
- Manual quiz only. The miner does not compute answers.
- Fixed 60-block wait for every wallet and rank.
- Trials unseal in order. A chain cannot be read ahead.
- After sealing, answers, genesis list, and supply cannot change.
- The 333 genesis IDs are published before launch.

## Verify

Do not trust this README. Check it.

- Corpus: `corpus/full/` holds a manifest plus 42 chunks covering all
  6,333 trial tokens. The miner verifies every chunk hash before use.
- Corpus hash: `0xb57915681f10f1939c729027dc12a8e475b1ad73603c25cdbd392b173f321313`
- Merkle root: `0x41738898393eaf5e11f2db23474c65bddde062c555f78e95c676f5bc3c742ee4`
- Rebuild the root from `corpus/full-seeding.json` with `lib/merkle.js`
  and compare it with the onchain `merkleRoot`.
- Read `MAX_SUPPLY`, `GENESIS_SUPPLY`, `TRIAL_SUPPLY`, `ROYALTY_BPS`,
  `genesisMinted`, `awakenedCount`, and `mintOpen` from the contract.
- Art is drawn by the renderer contract. No server hosts it.
- `npm test` runs 144 contract checks on an in-memory EVM.

Every token and trial was blind-verified against the sealed hashes
before sealing, with independent spot-checks on top.

## Contracts

- `contracts/ZarontSentinels.sol`: ERC-721, commit/reveal wake,
  Merkle-proof answer check, genesis reserve, ERC-2981 + ERC721-C.
- `contracts/SentinelRenderer.sol`: onchain art and metadata.

Creator fee is fixed at 5% (500 bps) and cannot be raised.
`royaltyInfo` signals it. Enforcement switches on after mainnet deploy
through the ERC721-C validator, collection policy, and marketplace
settings. Until then, 5% is a signal marketplaces may honour or ignore.

## FAQ

**Is waking really free?**
Yes. The wake carries 0 ETH. You pay gas for commit and reveal only.

**Why is there no mint button on the site?**
The miner CLI is the only claim path. The site is a wall and a window,
never a wallet prompt. Any site asking you to connect a wallet to wake
a sentinel is not ours.

**Can I pick any sentinel?**
Any trial sentinel, from day one. Genesis IDs are reserved.

**What if two people solve the same sentinel?**
Both can commit. The first valid reveal after the wait wakes it.
The other reveal reverts.

**What does the 5% apply to?**
Secondary sales only. Never waking.

**Can the trials change after launch?**
No. Sealing locks the Merkle root, genesis bitmap, and supply.

**The quiz says wrong for an answer I trust. Why?**
Your clone may be stale. Run `git pull`, then quiz again.
More fixes: [docs/WAKING.md](docs/WAKING.md#troubleshooting).

## Security

- Use a dedicated wallet for waking.
- Nobody from Zaront will ask for your key, seed phrase, or a
  signature outside commit and reveal.
- Previews show contract, chain, function, and value (0 ETH).
  If a preview shows anything else, stop.
- The contract is unaudited. Read it before you trust it.

## Develop

```bash
npm install
npm run compile
npm test
```

## Limits

- A sentinel is art and proof of work. No value is promised.
  There is no token and no yield.
- Every trial is public from day one. Someone else may be working
  on the same sentinel right now.
- Creator fee enforcement depends on the ERC721-C switch-on and
  marketplace support.
- The contract is unaudited.

## License

MIT. Contracts carry `SPDX-License-Identifier: MIT`.

*Pass the trials. Wake one.*
