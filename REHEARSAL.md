# ZARONT SENTINELS — Sepolia rehearsal, then Ethereum mainnet

## Status (2026-12-14)

Ethereum mainnet (chain **1**) is the launch chain. Sepolia
(chain **11155111**) is the rehearsal chain. **Neither contract is
deployed yet** — this file is the plan, and every deploy still needs
a preview and Ifti's explicit yes before anything is sent.

The previous testnet rehearsal on the old chain was retired on
2026-12-14 when the launch chain changed to Ethereum. Its addresses
are removed from this repo on purpose: they are not Zaront launch
addresses and nothing should be sent to them.

Current spec: supply 6,666, genesis 333 random IDs from 1–6621
(no Praetor/Archon, bitmap set before seal), 6,333 trial tokens,
9,781 trials, royalty 5% (500 bps, ERC-2981 + ERC721-C
enforced-ready), free wake (0 ETH, gas only), fixed 60-block
commit wait (~12 minutes on Ethereum), manual-quiz CLI miner only,
no web claim.

Corpus hash:
`0xb57915681f10f1939c729027dc12a8e475b1ad73603c25cdbd392b173f321313`
(42 chunks + manifest in `corpus/full/`, chainId 1 in the manifest;
the hash is over token IDs and answer hashes, so the chain change
did not change the corpus).

Merkle root over the 6,333 answer hashes (construction in
`lib/merkle.js`, rebuild from `corpus/full-seeding.json`):
`0x41738898393eaf5e11f2db23474c65bddde062c555f78e95c676f5bc3c742ee4`
One root is sealed onchain; wakes carry a proof. The first Sepolia
rehearsal (2026-12-14) used the old design that seeded every hash
into storage and measured ~720M gas for the sequence. That contract
is superseded; the rehearsal below redeploys the Merkle design.

Royalty validator: the canonical CreatorTokenTransferValidator
`0x721C008fdff27BF06E7E123956E2Fe03B63342e3` has code on both
Ethereum mainnet and Sepolia (verified 2026-12-14). Enforcement
still switches on only after mainnet deploy: set the validator,
configure the collection policy, enable enforced earnings in
marketplace settings. Until then 5% is a signal.

## Gas estimate (labelled estimate)

Full launch sequence, dry-run verified offline 2026-12-14:
9 transactions (2 deploys, 2 genesis-bitmap batches, 1 seal of the
Merkle root, 4 genesis-mint batches of 100+100+100+33), every step
value 0 ETH, estimated **78,788,000 gas** with headroom. The
estimator uses Sepolia rehearsal actuals, not local-EVM figures:
that chain's gas schedule measured ~4-7x local (renderer deploy
15,746,711 gas there), so treat local numbers as unusable for
funding. Most of the sequence is the two deploys and the 333
genesis mints; the root seal itself is one small transaction.

| Gas price cap | Deploy cost ceiling |
|---|---|
| 0.05 gwei | ~0.0039 ETH |
| 0.1 gwei | ~0.0079 ETH |
| 1 gwei | ~0.079 ETH |
| 5 gwei | ~0.394 ETH |

Re-check live gas at deploy time and fund the deployer with
headroom above the live figure. `GAS_PRICE_GWEI` in
`scripts/deploy.js` is the EIP-1559 maxFeePerGas cap;
`GAS_PRIORITY_GWEI` defaults to 0.001 gwei. The script refuses to
start if the deployer balance cannot finish at the cap.

A wake is two transactions (commit + reveal, roughly 130k gas
combined from rehearsal measurements). At 0.05 gwei that is
negligible; at 20 gwei it is roughly 0.0026 ETH. The wake itself
always carries 0 ETH.

## Sepolia rehearsal plan

Goal: run the exact launch flow on Sepolia (free test ETH) before
mainnet. The rehearsal wallet is a fresh testnet-only wallet —
never a mainnet wallet, never a key in chat/Telegram.

1. **Wallet + test ETH.** Fresh wallet, key in environment only.
   Get Sepolia ETH from a faucet (check the live page; amounts and
   rules change). The full sequence is ~79M gas estimated; at
   Sepolia gas prices that is a small fraction of 1 test ETH.
2. **Dry-run preview (nothing sent):**

   ```bash
   node scripts/deploy.js --chain 11155111 \
     --seeding corpus/full-seeding.json --genesis-count 333
   ```

   Full corpus at mainnet parity: the preview prints the Merkle
   root computed from `corpus/full-seeding.json` (no dummy hashes,
   no sample corpus). Show the preview (contract, chain, function,
   value 0 ETH per step) and get an explicit yes.
3. **Deploy + seal + genesis (Sepolia):** same command plus `--send`
   and `PRIVATE_KEY`, `ROYALTY_RECEIVER`, `GENESIS_TO` in the
   environment. Typed confirmation required by the script.
4. **Verify onchain:** MAX_SUPPLY 6666, GENESIS_SUPPLY 333,
   TRIAL_SUPPLY 6333, ROYALTY_BPS 500, mintOpen true, merkleRoot
   matches the root above, corpusHash matches, genesisMinted 333,
   awakenedCount 0, royaltyInfo 5%.
5. **Wake end-to-end via the miner:** quiz a Sentry by hand,
   commit, wait 60 blocks, reveal, check owner + onchain art.
   Also test failure paths: reveal before 60 blocks reverts,
   wrong answer reverts, wrong Merkle proof reverts, waking the
   same ID twice reverts, genesis IDs are refused by the miner.
6. **Point the site at Sepolia** (`site/config.js`: rehearsal
   contract, Sepolia RPC, chainId 11155111, deploy block) and
   check counters read real contract state — awake 333 /
   sealed 6,333 / Archons left 9 before any wake, and the badge
   says Sepolia rehearsal. Counters must never fall back to
   sample numbers.
7. Any fail = fix, recompile, fresh rehearsal deploy. Sepolia is
   disposable. Do not carry a failed rehearsal into mainnet.

Miner environment for the rehearsal:

```bash
export RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
export CONTRACT_ADDRESS=<Sepolia rehearsal address>
export ALLOW_NON_ETH=1        # Sepolia only; drop on mainnet
export PRIVATE_KEY=<your wallet key>   # environment only, never in chat
node miner/wake.js quiz <tokenId>
node miner/wake.js commit <tokenId> --send
# wait 60 blocks (~12 minutes)
node miner/wake.js reveal <tokenId> --send
```

## Mainnet differences

1. **Corpus:** the same full corpus and hash as the rehearsal.
   Re-run the mainnet dry-run preview with
   `corpus/full-seeding.json` before deploy.
2. **Deploy:** `node scripts/deploy.js --chain 1
   --i-understand-mainnet --seeding corpus/full-seeding.json
   --genesis-count 333 --send`, with a deployer funded with real
   ETH (headroom above the live gas figure), `ROYALTY_RECEIVER`
   and `GENESIS_TO` set, preview shown, explicit yes, typed
   `DEPLOY MAINNET` confirmation in the script.
3. **After deploy:** verify the contracts on Etherscan, set the
   ERC721-C transfer validator + collection policy, enable
   enforced creator earnings in marketplace settings, then flip
   `site/config.js` and the README status table to the mainnet
   contract and deploy block. OpenSea indexes Ethereum
   collections automatically after deploy and the first mint;
   it starts unverified, which is normal.
4. **Miner/site:** Ethereum mainnet RPC defaults, no
   `ALLOW_NON_ETH`.
