// Genesis reserve: 333 random token IDs drawn from 1..6621
// (Sentry..Marshal; Praetor and Archon excluded). Published list:
// corpus/genesis-ids.json — the onchain bitmap must match it exactly.
const fs = require("fs"), path = require("path");
const doc = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "corpus", "genesis-ids.json"), "utf8"));
const GENESIS_IDS = doc.genesisIds;
const GENESIS_SET = new Set(GENESIS_IDS);
const GENESIS_ELIGIBLE_MAX = 6621;
const MAX_SUPPLY = 6666, GENESIS_SUPPLY = 333;
const TRIAL_IDS = [];
for (let id = 1; id <= MAX_SUPPLY; id++) if (!GENESIS_SET.has(id)) TRIAL_IDS.push(id);
function isGenesis(id) { return GENESIS_SET.has(id); }
module.exports = { GENESIS_IDS, GENESIS_SET, GENESIS_ELIGIBLE_MAX, MAX_SUPPLY, GENESIS_SUPPLY, TRIAL_IDS, isGenesis, genesisDoc: doc };
