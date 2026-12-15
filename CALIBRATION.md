# Calibration — trial levels and counts

Corpus v3 (2026-12-13): 6,666 supply, 333 genesis IDs drawn at random
from 1–6621 (Sentry–Marshal; no Praetor/Archon, list in
`corpus/genesis-ids.json`), 6,333 trial tokens, 9,781 trials. Corpus
hash: `0xb57915681f10f1939c729027dc12a8e475b1ad73603c25cdbd392b173f321313`. Earlier corpora and their answers are superseded
and invalid.

## Trial structure

Quiz themes cycle through: human history timeline → Quran
arithmetic/abjad (factual, respectful) → math → physics → AI journey →
future-AI defined model. All data needed is given in the prompt, and every
trial has exactly one exact answer. Answer formats vary by trial:
number-groups, a single word, or a long hyphenated one-liner — then the
time-lock suffix.

Trial level starts at 3 and rises by rank and within each token's chain
(level = 3 + rank index + trial index, capped in generation). Low levels
give the parameters; higher levels withhold some parameters, so solving
uses search and inference. Generation counts solutions (cap 2) and
redraws unless exactly one answer exists. `data` in the corpus contains
only public givens.

Exact-math note from earlier calibration: inscription sums can exceed
2^53, so generation and verification use BigInt, cross-checked against
independently computed test vectors. Corpus verification (private
tooling, not published) checks every trial blind before launch; the
time-lock component there is trapdoor-assisted, with sequential cost
validated in private verification before launch.

## Sequential work

Every trial carries a repeated-squaring component (`x = a; repeat t:
x = x^2 mod N`, 2048-bit modulus, per-trial unique `a`). It cannot be
parallelized within one token or shared across tokens. The amount of
sequential work rises with rank, with added work for Warden trial tokens
in IDs 5667–5850 so trial tokens in the last 1,000 IDs (5667–6666; 955
trial tokens, the rest genesis) carry the higher sequential-work floor.

| Rank | IDs | Trials per token | Trial supply | Trials total |
|---|---|---:|---:|---:|
| Sentry | 1–2250 | 1 | 2,139 | 2,139 |
| Watcher | 2251–3900 | 1 | 1,573 | 1,573 |
| Guard | 3901–5100 | 2 | 1,134 | 2,268 |
| Warden | 5101–5850 | 2 | 705 | 1,410 |
| Keeper | 5851–6300 | 3 | 430 | 1,290 |
| Captain | 6301–6525 | 3 | 217 | 651 |
| Marshal | 6526–6621 | 3 | 90 | 270 |
| Praetor | 6622–6657 | 4 | 36 | 144 |
| Archon | 6658–6666 | 4 | 9 | 36 |
| **Total** | | | **6,333** | **9,781** |

Trial supply excludes genesis IDs (Sentry 111, Watcher 77, Guard 66,
Warden 45, Keeper 20, Captain 8, Marshal 6, Praetor 0, Archon 0).

All trial tokens open day one; there are no unlock waves or contract
pacing.

## Answer spaces

Answer formats vary by trial — number-groups, a single word, or a long
hyphenated one-liner — each followed by the 128-bit time-lock component.
Guessing a full answer or brute-forcing the onchain hash is infeasible;
working the trial plus the sequential work is the only practical path.
