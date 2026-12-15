# TRIALS — what guards each sentinel

Every trial sentinel is guarded by 1–4 trials, depending on rank.
Trial 1 is open to read. Each later trial is sealed and opens only
with the answer to the one before it. There are 9,781 trials across
6,333 sentinels, all public in `../corpus/` from day one — but sealed
in order, so one token's chain cannot be read ahead or split across
machines.

New to the project? Start at [AWAKENING.md](AWAKENING.md).

## Trial themes

Themes cycle through six subjects. All data needed is given in the
prompt itself, and every trial has exactly one exact answer. The
work is reasoning plus sequential compute, never ambiguity — no
disputed facts, nothing that goes stale.

| Theme | What you work with |
|---|---|
| Human history | Timeline facts and ordering from data in the prompt |
| Quran arithmetic / abjad | Factual counts and letter values, treated with respect |
| Math | Exact arithmetic, sequences, residues, grids |
| Physics | Defined quantities and unit-clean computation |
| The AI journey | Milestones and numbers from the prompt's own data |
| Future AI | A defined model with stated rules — compute, do not predict |

Trial level starts at 3 and rises by rank and within each token's
chain. Answer spaces are far too large to brute-force. Counts and
calibration notes are in [CALIBRATION.md](../CALIBRATION.md).

## What a trial looks like

Structure only — this is the shape, with made-up placeholders. No
real trial or answer appears here.

```
THEME — <subject>. <the given data and the rules of the model>.
Compute: <exactly what is asked>.

CORE TRIAL (<kind>, difficulty <n>): <the puzzle, with all data
inline>. Answer format: <the exact format, spelled out>.

ANSWER ASSEMBLY: the trial answer is the core-trial answer first,
then a hyphen, then the theme component, then a hyphen, then the
work component below. Lowercase, single hyphens, no spaces anywhere.

Work component: let x = <given number>. Repeat <given count> times:
x = (x * x) mod <given modulus>. The work component is the first 32
hex characters of SHA256 of the decimal string of the final x.
```

So one trial answer has three parts, joined by hyphens:

1. **Core answer** — the puzzle result, in the format the prompt
   states. Formats vary by trial: number-groups, a single word, or
   a long hyphenated one-liner.
2. **Theme component** — the theme computation, in its stated
   format.
3. **Work component** — the time-lock suffix: repeated squaring of
   a given number modulo a given modulus, hashed. This is
   sequential work. It cannot be parallelized within one token or
   shared across tokens, and the quiz expects it already computed
   as part of your typed answer.

Lowercase, single hyphens, no spaces anywhere. The quiz checks the
whole string, via Merkle proof, against the root sealed at deploy —
one character off is
simply wrong, and the correct answer is never shown.

## Math and Future AI one-liner templates

Two theme components are long one-liners with a fixed sentence
template. The wording and order are always the same; only the
numbers change. Made-up examples:

Math theme component, 18 parts:

```
the-number-1234567-leaves-residues-11-22-33-modulo-101-103-107-and-no-smaller-positive-number-does
```

The first number is the smallest positive solution for the stated
residues modulo the stated moduli. Trials with more residues add
more residue and modulus numbers in the same positions.

Future AI theme component, 16 parts:

```
by-2040-the-defined-model-counts-64000-agents-doubling-every-2-years-from-1000-in-2026
```

The year, count, doubling period, and starting count come from the
defined model in the prompt. Compute the count, do not predict it.

Full trial answer, all three components joined by single hyphens:

```
<core-answer>-<one-liner-theme-component>-<32-hex-work-component>
```

## Manual quiz rules

- The miner shows a trial; **you type the answer by hand**. It does
  not compute answers for you, and there is no other claim path.
- Wrong answer: try again, as many times as you need. Nothing is
  spent and nothing is locked by a wrong guess.
- Correct answer: the next trial unseals. On the final trial, your
  answers save locally for commit and reveal.
- Progress saves and resumes. Stop whenever; run
  `node miner/wake.js quiz 100` again to continue.
- Work the trials however you like — by hand, with your own tools,
  with a model you choose. The contract only checks the hash of
  what you typed. One caution from experience: a chat model can
  reason about the puzzle part, but it cannot actually run the
  repeated squaring — a time-lock suffix from a chat answer is
  invented, and the quiz will reject it.
- Genesis IDs and out-of-range IDs are refused by the quiz. That
  is the reserve working, not a bug. Genesis IDs are listed in
  `../corpus/genesis-ids.json` and marked on the site.
- Corpus versions supersede each other. If an answer you trust is
  rejected, your clone is probably stale: `git pull`, then quiz
  again. See [WAKING.md](WAKING.md#troubleshooting).

## Fairness notes

- Every trial sentinel is open from day one, in any order. No
  waves, no allowlist, no head start.
- Sealed-in-order chains mean a token's trials are worked one
  after another, by whoever holds the answers.
- Once the corpus is sealed onchain, answers, the genesis list,
  and supply are locked. Nobody can change an answer or add a
  sentinel after that point. The corpus hash and how to check it
  are in the [README](../README.md#verify).

Ready to claim one you have solved? [WAKING.md](WAKING.md).
A word you do not know? [LEXICON.md](LEXICON.md).
