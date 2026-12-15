#!/usr/bin/env node
// ZARONT SENTINELS — deploy + seal root + genesis mint.
//
//   node scripts/deploy.js                      DRY-RUN preview (default, offline, no writes)
//   node scripts/deploy.js --chain 11155111 --send   Sepolia rehearsal (typed confirmation)
//   node scripts/deploy.js --chain 1 --i-understand-mainnet --send
//                                               mainnet (extra flag + typed confirmation)
//
// Env (send only): PRIVATE_KEY (env/secure entry only — never hardcode, never
// chat/Telegram), RPC_URL, ROYALTY_RECEIVER, GENESIS_TO, GAS_PRICE_GWEI.
// Flags: --seeding <path> (default corpus/sample-seeding.json; the
//        answer-hash list the Merkle root is built from — construction
//        in lib/merkle.js), --genesis-ids <path> (default
//        corpus/genesis-ids.json: 333 random IDs from 1..6621, no
//        Praetor/Archon; set onchain as a bitmap before sealing),
//        --genesis-count <n> (default 10; use 333 on mainnet — mints the
//        first N published genesis IDs).
//        No hash-seeding transactions: sealCorpus stores one Merkle root
//        over all 6,333 answer hashes. corpus/sample-seeding.json is
//        dummy-filled (89 real + 6,244 dummy) and marked rehearsalOnly;
//        such a file is refused on chain 1. The seeding file must list
//        exactly the 6,333 trial IDs or this script refuses.
//
// Every step prints contract / chain / function / value before sending.
// Value is 0 ETH for every step (free wake, gas only).
const fs = require("fs"), path = require("path"), readline = require("readline");
const { ethers } = require("ethers");
const { buildTree, loadSeedingFile } = require("../lib/merkle.js");

const ROOT = path.join(__dirname, "..");
const CHAINS = {
  11155111: { name: "Sepolia testnet", rpc: "https://ethereum-sepolia-rpc.publicnode.com" },
  1: { name: "Ethereum mainnet", rpc: "https://ethereum-rpc.publicnode.com" },
};
// Gas constants: Sepolia rehearsal actuals 2026-12-14, plus headroom.
// That chain's gas schedule ran ~4-7x a local EVM (renderer deploy
// 15,746,711 gas on Sepolia vs ~2.2M local; genesis mint ~114k/mint
// there vs ~26k local), so local figures must never fund a preview.
// The old design seeded 6,333 hashes into storage (~720M gas measured
// on Sepolia); sealing one Merkle root removes those 26 transactions
// and leaves the ~72M-gas sequence below. Funding preflight refuses
// to start a sequence the wallet cannot finish at the fee cap.
const GAS = {
  rendererDeploy: 17_000_000, // Sepolia actual 15,746,711
  mainDeploy: 15_500_000,     // Sepolia actual 14,151,346 (similar bytecode)
  seal: 400_000,              // old one-slot seal measured 244,346; root adds a slot
  genesisBase: 100_000,
  genesisPerMint: 125_000,    // Sepolia actual ~114k/mint in batches of 100
  genesisSetBase: 100_000,    // per setGenesisIds tx
  genesisSetPerId: 11_000,    // Sepolia actual: 2,068,867/200 ids, 1,252,099/133
};

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const has = (n) => args.includes(n);

const chainId = Number(flag("--chain") || 11155111);
const send = has("--send");
const genesisCount = Number(flag("--genesis-count") || 10);
const seedingPath = flag("--seeding") || path.join(ROOT, "corpus", "sample-seeding.json");
const genesisPath = flag("--genesis-ids") || path.join(ROOT, "corpus", "genesis-ids.json");
// Ethereum eth_gasPrice read ~0.043 gwei on 2026-12-14; GAS_PRICE_GWEI is the
// EIP-1559 maxFeePerGas cap for estimates/sends — re-check live before sending.
const gasPriceGwei = Number(process.env.GAS_PRICE_GWEI || 0.05);

function die(msg) { console.error("REFUSING:", msg); process.exit(1); }
if (!CHAINS[chainId]) die(`--chain must be 11155111 (Sepolia) or 1 (Ethereum mainnet), got ${chainId}`);
if (has("--rehearsal-fill") || flag("--batch-size"))
  die("--rehearsal-fill/--batch-size are gone: the Merkle design seals one root, there are no seeding batches");
if (send && chainId === 1 && !has("--i-understand-mainnet")) die("mainnet send requires --i-understand-mainnet plus typed confirmation");
if (!(genesisCount >= 0 && genesisCount <= 333)) die("--genesis-count must be 0..333");

function loadArtifact(name) {
  const p = path.join(ROOT, "build", name + ".json");
  if (!fs.existsSync(p)) die(`missing ${p} — run: npm run compile`);
  return JSON.parse(fs.readFileSync(p, "utf8"));
}
let genesisIds = [], genesisSet = new Set();
function loadGenesis() {
  if (!fs.existsSync(genesisPath)) die(`genesis ids file not found: ${genesisPath}`);
  const doc = JSON.parse(fs.readFileSync(genesisPath, "utf8"));
  genesisIds = (doc.genesisIds || []).map(Number);
  if (genesisIds.length !== 333) die(`genesis ids: expected 333, got ${genesisIds.length}`);
  genesisSet = new Set(genesisIds);
  if (genesisSet.size !== 333) die("genesis ids: duplicates");
  for (const id of genesisIds)
    if (!(id >= 1 && id <= 6621)) die(`genesis id ${id} ineligible (must be 1..6621, no Praetor/Archon)`);
  return genesisIds;
}
function loadSeeding() {
  if (!fs.existsSync(seedingPath)) die(`seeding file not found: ${seedingPath}`);
  const s = loadSeedingFile(seedingPath);
  if (!/^0x[0-9a-fA-F]{64}$/.test(s.corpusHash || "")) die("seeding file: corpusHash missing/invalid");
  const byId = new Map();
  for (const e of s.entries) {
    if (!(e.tokenId >= 1 && e.tokenId <= 6666)) die(`seeding id out of range: ${e.tokenId}`);
    if (genesisSet.has(e.tokenId)) die(`seeding id ${e.tokenId} is a genesis id (no trials)`);
    if (!/^0x[0-9a-fA-F]{64}$/.test(e.answerHash || "") || /^0x0+$/.test(e.answerHash))
      die(`seeding hash invalid at id ${e.tokenId}`);
    if (byId.has(e.tokenId)) die(`duplicate seeding id ${e.tokenId}`);
    byId.set(e.tokenId, e.answerHash);
  }
  // The root must cover exactly the 6,333 trial IDs: every non-genesis
  // ID present once, nothing else. A missing leaf would seal that
  // sentinel forever, so anything short refuses here, before any send.
  if (byId.size !== 6333) die(`seeding file has ${byId.size} hashes, expected exactly 6333 trial ids`);
  for (let id = 1; id <= 6666; id++)
    if (!genesisSet.has(id) && !byId.has(id)) die(`seeding file missing trial id ${id}`);
  // Rehearsal seeding (sample corpus: 89 real hashes + dummy fill) must
  // never reach mainnet — dummy leaves would seal those sentinels.
  if ((s.rehearsalOnly || s.dummyCount > 0) && chainId !== 11155111)
    die("seeding file is rehearsal-only (contains dummy hashes); refusing on mainnet — use corpus/full-seeding.json");
  let realTotal = byId.size;
  if (s.realIds) {
    for (const id of s.realIds) if (!byId.has(id)) die(`seeding realId ${id} has no hash`);
    if (s.dummyCount !== byId.size - s.realIds.size) die("seeding dummyCount does not match entries/realIds");
    realTotal = s.realIds.size;
  }
  const tree = buildTree(s.entries);
  return { corpusHash: s.corpusHash, merkleRoot: tree.root, realTotal, dummyCount: s.dummyCount };
}

function eth(gas) { return (gas * gasPriceGwei / 1e9).toFixed(6); }
function confirm(question, expected) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(res => rl.question(question, a => { rl.close(); res(a.trim() === expected); }));
}

async function main() {
  const renderer = loadArtifact("SentinelRenderer");
  const mainArt = loadArtifact("ZarontSentinels");
  loadGenesis();
  const { corpusHash, merkleRoot, realTotal, dummyCount } = loadSeeding();
  const royalty = process.env.ROYALTY_RECEIVER || flag("--royalty") || "<ROYALTY_RECEIVER env>";
  const genesisTo = process.env.GENESIS_TO || flag("--genesis-to") || "<GENESIS_TO env>";

  const steps = [];
  steps.push({ label: "Deploy SentinelRenderer", contract: "(new contract)", fn: "constructor()", gas: GAS.rendererDeploy });
  steps.push({ label: "Deploy ZarontSentinels", contract: "(new contract)", fn: `constructor(royaltyReceiver=${royalty}, renderer=<step 1 address>)`, gas: GAS.mainDeploy });
  const genesisBatches = [];
  for (let i = 0; i < genesisIds.length; i += 200) genesisBatches.push(genesisIds.slice(i, i + 200));
  genesisBatches.forEach((g, i) => steps.push({
    label: `Set genesis bitmap ${i + 1}/${genesisBatches.length} (${g.length} random ids, ${genesisIds.length} total)`,
    contract: "<ZarontSentinels>", fn: `setGenesisIds(uint256[${g.length}])`, ids: g, kind: "genesisSet",
    gas: GAS.genesisSetBase + GAS.genesisSetPerId * g.length,
  }));
  steps.push({ label: "Seal corpus / open wake (one Merkle root, no hash seeding)",
    contract: "<ZarontSentinels>", fn: `sealCorpus(corpusHash=${corpusHash}, merkleRoot=${merkleRoot})`,
    kind: "seal", gas: GAS.seal });
  const mintIds = genesisIds.slice(0, genesisCount);
  for (let i = 0; i < mintIds.length; i += 100) {
    const g = mintIds.slice(i, i + 100);
    steps.push({
      label: `Genesis mint ${g.length} ids (${g[0]}..${g[g.length - 1]} of published list)`,
      contract: "<ZarontSentinels>",
      fn: `genesisMint(${genesisTo}, uint256[${g.length}])`, ids: g, kind: "genesisMint",
      gas: GAS.genesisBase + GAS.genesisPerMint * g.length,
    });
  }

  console.log(`\nZARONT SENTINELS deploy ${send ? "SEND" : "DRY-RUN PREVIEW (no transactions)"}`);
  console.log(`Chain: ${chainId} (${CHAINS[chainId].name})   RPC: ${process.env.RPC_URL || CHAINS[chainId].rpc}`);
  console.log(`Seeding: ${seedingPath} — ${realTotal} real hashes, ${dummyCount} dummy, 6333 leaves total`);
  console.log(`Merkle root: ${merkleRoot} (rebuild from the seeding file with lib/merkle.js)`);
  console.log(`Corpus hash: ${corpusHash}`);
  console.log(`Genesis: ${genesisIds.length} random ids from ${genesisPath} (1..6621, no Praetor/Archon), bitmap set before seal`);
  console.log(`Gas price assumption: ${gasPriceGwei} gwei (set GAS_PRICE_GWEI to change; estimate only)\n`);
  let totalGas = 0;
  steps.forEach((s, i) => {
    totalGas += s.gas;
    console.log(`${String(i + 1).padStart(2)}. ${s.label}`);
    console.log(`    contract: ${s.contract}  chain: ${chainId}  function: ${s.fn}  value: 0 ETH`);
    console.log(`    est. gas: ${s.gas.toLocaleString()}  (~${eth(s.gas)} ETH)`);
  });
  console.log(`\nTOTAL: ${steps.length} transactions, est. ${totalGas.toLocaleString()} gas, ~${eth(totalGas)} ETH at ${gasPriceGwei} gwei maxFee cap (estimate)`);

  if (!send) { console.log("\nDry-run only. Nothing sent. Re-run with --send after preview + explicit yes."); return; }

  // ---- send path ----
  if (!process.env.PRIVATE_KEY) die("PRIVATE_KEY env not set (env/secure entry only — never in chat or Telegram)");
  if (!ethers.isAddress(royalty)) die("ROYALTY_RECEIVER env/--royalty must be a valid address");
  if (genesisCount > 0 && !ethers.isAddress(genesisTo)) die("GENESIS_TO env/--genesis-to must be a valid address");

  const provider = new ethers.JsonRpcProvider(process.env.RPC_URL || CHAINS[chainId].rpc);
  const net = await provider.getNetwork();
  if (Number(net.chainId) !== chainId) die(`RPC chainId is ${net.chainId}, expected ${chainId}`);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  const balance = await provider.getBalance(wallet.address);
  console.log(`\nDeployer: ${wallet.address}  balance: ${ethers.formatEther(balance)} ETH`);
  console.log(`Estimated total cost: ~${eth(totalGas)} ETH at ${gasPriceGwei} gwei maxFee cap (estimate)`);
  // Funding preflight: never start a sequence the wallet cannot finish
  // at the fee cap — a mid-sequence stall wastes the gas already spent,
  // and this script is not resumable.
  const neededWei = BigInt(totalGas) * ethers.parseUnits(String(gasPriceGwei), "gwei");
  if (balance < neededWei)
    die(`insufficient funds: deployer has ${ethers.formatEther(balance)} ETH, ` +
        `sequence needs ~${ethers.formatEther(neededWei)} ETH at ${gasPriceGwei} gwei cap — ` +
        `fund the deployer or lower GAS_PRICE_GWEI, nothing sent`);

  const word = chainId === 1 ? "DEPLOY MAINNET" : "yes";
  if (!(await confirm(`Type "${word}" to broadcast ${steps.length} transactions on chain ${chainId}: `, word)))
    die("confirmation not given — nothing sent");

  // EIP-1559: GAS_PRICE_GWEI is the maxFeePerGas cap; priority fee defaults
  // to 0.001 gwei (override with GAS_PRIORITY_GWEI) and never exceeds the cap.
  const priorityGwei = Math.min(Number(process.env.GAS_PRIORITY_GWEI || 0.001), gasPriceGwei);
  const gasOpts = {
    maxFeePerGas: ethers.parseUnits(String(gasPriceGwei), "gwei"),
    maxPriorityFeePerGas: ethers.parseUnits(String(priorityGwei), "gwei"),
  };
  const rendererC = await new ethers.ContractFactory(renderer.abi, renderer.bytecode, wallet).deploy(gasOpts);
  await rendererC.waitForDeployment();
  const rendererAddr = await rendererC.getAddress();
  console.log("SentinelRenderer:", rendererAddr, "tx", rendererC.deploymentTransaction().hash);

  const mainC = await new ethers.ContractFactory(mainArt.abi, mainArt.bytecode, wallet)
    .deploy(royalty, rendererAddr, gasOpts);
  await mainC.waitForDeployment();
  const mainAddr = await mainC.getAddress();
  const deployBlock = (await mainC.deploymentTransaction().wait()).blockNumber;
  console.log("ZarontSentinels:", mainAddr, "tx", mainC.deploymentTransaction().hash, "block", deployBlock);

  for (const step of steps) {
    if (step.kind === "genesisSet") {
      const tx = await mainC.setGenesisIds(step.ids, gasOpts);
      const rc = await tx.wait();
      console.log(`genesis bitmap +${step.ids.length} gas ${rc.gasUsed} tx ${tx.hash}`);
    }
  }
  const sealTx = await mainC.sealCorpus(corpusHash, merkleRoot, gasOpts);
  const sealRc = await sealTx.wait();
  console.log("sealed, mintOpen:", await mainC.mintOpen(),
    "merkleRoot:", await mainC.merkleRoot(), "gas", sealRc.gasUsed, "tx", sealTx.hash);
  if ((await mainC.merkleRoot()).toLowerCase() !== merkleRoot.toLowerCase())
    die("sealed merkleRoot does not match computed root — stop, do not announce");
  for (const step of steps) {
    if (step.kind !== "genesisMint") continue;
    const gTx = await mainC.genesisMint(genesisTo, step.ids, gasOpts);
    await gTx.wait();
    console.log(`genesis x${step.ids.length} -> ${genesisTo} tx ${gTx.hash}`);
  }
  console.log("\nDONE. site/config.js values:");
  console.log(JSON.stringify({
    contractAddress: mainAddr, rendererAddress: rendererAddr,
    rpcUrl: process.env.RPC_URL || CHAINS[chainId].rpc, chainId,
    deployBlock, corpusHash, merkleRoot,
  }, null, 2));
}
main().catch(e => { console.error(e.shortMessage || e.message || e); process.exit(1); });
