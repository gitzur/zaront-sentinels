// Shared rank ladder — mirrors ZarontSentinels.sol exactly.
// Token IDs 1..6666. Genesis reserve: 333 random IDs from 1..6621
// (Sentry..Marshal, no Praetor/Archon; see lib/genesis.js). Trial tokens:
// the remaining 6,333 IDs.
const RANKS = [
  { name: "Sentry",  count: 2250, trials: 1 },
  { name: "Watcher", count: 1650, trials: 1 },
  { name: "Guard",   count: 1200, trials: 2 },
  { name: "Warden",  count: 750, trials: 2 },
  { name: "Keeper",  count: 450,  trials: 3 },
  { name: "Captain", count: 225,  trials: 3 },
  { name: "Marshal", count: 96,  trials: 3 },
  { name: "Praetor", count: 36,   trials: 4 },
  { name: "Archon",  count: 9,   trials: 4 },
];
// Cumulative upper bound (inclusive tokenId) per rank.
let acc = 0;
for (const r of RANKS) { acc += r.count; r.maxId = acc; r.minId = acc - r.count + 1; }

function rankIndex(tokenId) {
  for (let i = 0; i < RANKS.length; i++) if (tokenId <= RANKS[i].maxId) return i;
  throw new Error("tokenId out of range: " + tokenId);
}
function rankOf(tokenId) { return RANKS[rankIndex(tokenId)]; }
function trialsOf(tokenId) { return rankOf(tokenId).trials; }

module.exports = { RANKS, rankIndex, rankOf, trialsOf, MAX_SUPPLY: 6666, GENESIS: 333, GENESIS_ELIGIBLE_MAX: 6621, TRIAL_SUPPLY: 6333 };
