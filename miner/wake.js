#!/usr/bin/env node
// ZARONT SENTINELS — wake CLI. The only claim path (no web mint).
//
//   node miner/wake.js list [--rank Archon] [--limit 20]
//   node miner/wake.js show <tokenId>                 print trial 1
//   node miner/wake.js quiz <tokenId>
//        INTERACTIVE: shows trial 1, asks for your answer, checks it
//        (wrong = try again, correct answer never shown), unseals and
//        shows the next trial, asks again... After all trials: saves the
//        answers and offers the commit flow (commit -> wait 60 blocks
//        -> reveal). Type "quit" at any answer prompt to exit; progress
//        is saved and quiz resumes where you left off. Note: answers must
//        include the time-lock component, computed by you. Manual typed
//        answers per trial only — the miner never computes answers.
//   node miner/wake.js status <tokenId>               onchain state
//   node miner/wake.js commit <tokenId> [--send]      preview; --send + type "yes" to broadcast
//   node miner/wake.js reveal <tokenId> [--send]      after 60 blocks
//
// Env: PRIVATE_KEY (required only for --send; never hardcode, never send via Telegram),
//      RPC_URL (default https://ethereum-rpc.publicnode.com), CONTRACT_ADDRESS,
//      CORPUS_PATH (a corpus JSON, a corpus/full/manifest.json, or the corpus/full
//      directory; default: corpus/full/manifest.json when present, else the sample),
//      SEEDING_PATH (answer-hash list the Merkle proof is built from; default:
//      corpus/full-seeding.json, or corpus/sample-seeding.json with the sample corpus).
// Reveal carries a Merkle proof built locally from the public seeding file;
// the contract checks it against the one root sealed at deploy. Building a
// proof needs no answer: it is public data, the typed answers stay manual.
// Chain must be Ethereum mainnet (1) unless ALLOW_NON_ETH=1 (Sepolia rehearsal / local testing only).
const fs = require("fs"), path = require("path"), readline = require("readline"), zlib = require("zlib"), crypto = require("crypto");
const { ethers } = require("ethers");
const { unsealTrial, finalAnswerHex, answerHash, commitmentFor } = require("../corpus/sealing.js");
const { GENESIS_SET } = require("../lib/genesis.js");
const { buildTree, verifyProof, loadSeedingFile } = require("../lib/merkle.js");

const ABI = [
  "function commit(bytes32 commitment)",
  "function mint(uint256 tokenId, bytes answerBytes, bytes32 salt, bytes32[] proof)",
  "function merkleRoot() view returns (bytes32)",
  "function corpusHash() view returns (bytes32)",
  "function commitBlockOf(bytes32) view returns (uint256)",
  "function isAwake(uint256) view returns (bool)",
  "function ownerOf(uint256) view returns (address)",
  "function awakenedCount() view returns (uint256)",
  "function mintOpen() view returns (bool)",
];
const defaultManifest = path.join(__dirname, "..", "corpus", "full", "manifest.json");
const corpusPath = process.env.CORPUS_PATH
  || (fs.existsSync(defaultManifest) ? defaultManifest
      : path.join(__dirname, "..", "corpus", "sample-corpus.json"));
const sessionDir = path.join(process.cwd(), ".zaront-sessions"); // legacy location, still read
const answersDir = path.join(__dirname, ".answers"); // miner/.answers/<id>.json (gitignored)

function readJsonMaybeGz(p) {
  const raw = fs.readFileSync(p);
  return JSON.parse(p.endsWith(".gz") ? zlib.gunzipSync(raw).toString("utf8") : raw.toString("utf8"));
}
// Returns { manifest, dir } when corpusPath points at a chunk manifest
// (the manifest file itself or its directory), else null for a plain corpus.
function loadManifest() {
  let p = corpusPath;
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, "manifest.json");
  if (path.basename(p) !== "manifest.json") return null;
  if (!fs.existsSync(p)) { console.error("corpus manifest not found:", p); process.exit(1); }
  return { manifest: JSON.parse(fs.readFileSync(p, "utf8")), dir: path.dirname(p) };
}
function loadChunk(m, chunk) {
  const p = path.join(m.dir, chunk.file);
  if (!fs.existsSync(p)) { console.error("corpus chunk not found:", p); process.exit(1); }
  if (chunk.sha256) {
    const digest = crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
    if (digest !== chunk.sha256) { console.error(`corpus chunk hash mismatch: ${chunk.file} — re-download it`); process.exit(1); }
  }
  return readJsonMaybeGz(p);
}
function loadCorpus() {
  const m = loadManifest();
  if (m) {
    const tokens = m.manifest.chunks.flatMap(c => loadChunk(m, c).tokens);
    return { ...m.manifest, tokens };
  }
  if (!fs.existsSync(corpusPath)) { console.error("corpus not found:", corpusPath); process.exit(1); }
  return readJsonMaybeGz(corpusPath);
}
function checkId(id) {
  if (!Number.isInteger(id) || id < 1 || id > 6666) {
    console.error(`unknown token id: ${id} — sentinels are #1-6666 (6,333 trial tokens; 333 genesis)`);
    process.exit(1);
  }
  if (GENESIS_SET.has(id)) {
    console.error(`#${id} is a genesis sentinel (one of the 333 random reserve IDs in corpus/genesis-ids.json) — it has no trials and cannot be woken. Pick a trial token (any ID not on that list).`);
    process.exit(1);
  }
}
function entry(id) {
  checkId(id);
  const m = loadManifest();
  let e;
  if (m) {
    const chunk = m.manifest.chunks.find(c => id >= c.startId && id <= c.endId);
    if (chunk) e = loadChunk(m, chunk).tokens.find(t => t.tokenId === id);
  } else {
    e = loadCorpus().tokens.find(t => t.tokenId === id);
  }
  if (!e) { console.error(`token #${id} is not in this corpus. Sample/testnet corpus only has 89 trial ids; mainnet corpus has all 6,333 trial ids. Unset CORPUS_PATH for mainnet, or pick a sample id for testnet.`); process.exit(1); }
  return e;
}
// Merkle proof for a token, from the public seeding file. The tree is
// built once and cached; construction is documented in lib/merkle.js.
let merkleCache = null;
function merkleTree() {
  if (merkleCache) return merkleCache;
  const seedingPath = process.env.SEEDING_PATH
    || path.join(__dirname, "..", "corpus",
        corpusPath.includes("sample") ? "sample-seeding.json" : "full-seeding.json");
  if (!fs.existsSync(seedingPath)) {
    console.error("seeding file not found:", seedingPath,
      "— the reveal proof is built from it; set SEEDING_PATH or re-download the corpus");
    process.exit(1);
  }
  const seeding = loadSeedingFile(seedingPath);
  const tree = buildTree(seeding.entries);
  merkleCache = { ...tree, corpusHash: seeding.corpusHash, seedingPath,
    hashOf: new Map(seeding.entries.map(e => [e.tokenId, e.answerHash])) };
  return merkleCache;
}
function proofFor(id) {
  const tree = merkleTree();
  const answerHashForId = tree.hashOf.get(id);
  if (!answerHashForId) {
    console.error(`token #${id} has no leaf in ${tree.seedingPath} — wrong seeding file for this corpus?`);
    process.exit(1);
  }
  const proof = tree.proofFor(id);
  if (!verifyProof(id, answerHashForId, proof, tree.root)) {
    console.error("local Merkle proof failed self-check — seeding file is corrupt, re-download it");
    process.exit(1);
  }
  return { proof, root: tree.root, corpusHash: tree.corpusHash };
}
function sessionPath(id) { return path.join(sessionDir, `${id}.json`); }
function answersPath(id) { return path.join(answersDir, `${id}.json`); }
// Saved answers (+salt) live in miner/.answers/<id>.json; the legacy
// ./.zaront-sessions/<id>.json is still written/read for compatibility.
function saveSession(id, answers, partial = false) {
  const prev = readSession(id);
  const session = {
    tokenId: id, answers, partial,
    salt: (prev && prev.salt) || ethers.hexlify(ethers.randomBytes(32)),
    solvedAt: new Date().toISOString(),
  };
  fs.mkdirSync(answersDir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(answersPath(id), JSON.stringify(session, null, 2), { mode: 0o600 });
  fs.mkdirSync(sessionDir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(sessionPath(id), JSON.stringify(session, null, 2), { mode: 0o600 });
  return session;
}
function readSession(id) {
  for (const p of [answersPath(id), sessionPath(id)]) {
    if (fs.existsSync(p)) {
      try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { /* fall through */ }
    }
  }
  return null;
}
function loadSession(id) {
  const session = readSession(id);
  if (!session || !Array.isArray(session.answers) || !session.answers.length) {
    console.error(`no saved answers for #${id} — run: node miner/wake.js quiz ${id}`);
    process.exit(1);
  }
  if (!session.salt) { // answers saved without a salt: mint one and persist it
    session.salt = ethers.hexlify(ethers.randomBytes(32));
    fs.mkdirSync(answersDir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(answersPath(id), JSON.stringify(session, null, 2), { mode: 0o600 });
  }
  return session;
}
async function contract(withSigner) {
  const rpc = process.env.RPC_URL || "https://ethereum-rpc.publicnode.com";
  const address = process.env.CONTRACT_ADDRESS;
  if (!address) { console.error("CONTRACT_ADDRESS env not set (contract not deployed yet?)"); process.exit(1); }
  const provider = new ethers.JsonRpcProvider(rpc);
  const net = await provider.getNetwork();
  if (Number(net.chainId) !== 1 && process.env.ALLOW_NON_ETH !== "1" && process.env.ALLOW_NON_BSC !== "1") {
    console.error(`refusing: RPC chainId is ${net.chainId}, expected Ethereum mainnet 1. Set ALLOW_NON_ETH=1 only for the Sepolia rehearsal or local tests.`);
    process.exit(1);
  }
  if (!withSigner) return { provider, contract: new ethers.Contract(address, ABI, provider), address, chainId: Number(net.chainId) };
  if (!process.env.PRIVATE_KEY) { console.error("PRIVATE_KEY env not set. Supply it via environment/secure entry only — never in chat or Telegram."); process.exit(1); }
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  return { provider, wallet, contract: new ethers.Contract(address, ABI, wallet), address, chainId: Number(net.chainId) };
}
// One shared line-reader for every prompt (quiz answers, yes/no, typed
// "yes"). A fresh readline per question loses buffered piped input, so:
// TTY -> one readline interface reused; piped stdin -> read all lines up
// front and serve them from a queue. ask() resolves null on EOF.
let asker = null;
function getAsker() {
  if (asker) return asker;
  if (process.stdin.isTTY) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    asker = {
      ask: (q) => new Promise(res => {
        let done = false;
        const onClose = () => { if (!done) { done = true; res(null); } };
        rl.once("close", onClose);
        rl.question(q, a => { done = true; rl.removeListener("close", onClose); res(a); });
      }),
      close: () => rl.close(),
    };
  } else {
    let queue = null;
    asker = {
      ask: async (q) => {
        if (!queue) {
          const chunks = [];
          for await (const c of process.stdin) chunks.push(c);
          queue = Buffer.concat(chunks).toString("utf8").split(/\r?\n/);
          if (queue.length && queue[queue.length - 1] === "") queue.pop();
        }
        process.stdout.write(q);
        if (!queue.length) return null;
        const line = queue.shift();
        process.stdout.write("\n"); // no echo: piped answers stay out of logs
        return line;
      },
      close: () => {},
    };
  }
  return asker;
}
async function confirm(question) {
  const a = await getAsker().ask(question);
  return a !== null && a.trim().toLowerCase() === "yes";
}
function closeAsker() { if (asker) { asker.close(); asker = null; } }

// Commit/reveal with preview; --send requires typed "yes". Returns the
// confirmed block number when a tx was sent, else null.
async function commitReveal(cmd, id, send) {
  const e = entry(id), session = loadSession(id);
  if (session.partial || session.answers.length !== e.trials) {
    console.error(`saved answers for #${id} are incomplete (${session.answers.length}/${e.trials}) — finish first: node miner/wake.js quiz ${id}`);
    process.exit(1);
  }
  if (!send && !process.env.CONTRACT_ADDRESS) {
    console.log(`\n--- ${cmd.toUpperCase()} PREVIEW (dry run, contract not deployed yet) ---`);
    console.log(`contract : <placeholder — set CONTRACT_ADDRESS at launch>`);
    console.log(`chain    : 1 (Ethereum mainnet)`);
    console.log(`function : ${cmd === "commit" ? "commit(bytes32)" : "mint(uint256,bytes,bytes32,bytes32[])"}`);
    console.log(`token    : #${id}`);
    if (cmd === "reveal") {
      const { proof, root } = proofFor(id);
      console.log(`proof    : ${proof.length} Merkle nodes, local root ${root}`);
    }
    console.log(`value    : 0 ETH (free wake, gas only)`);
    console.log("\nDry run only. At launch: CONTRACT_ADDRESS=0x... node miner/wake.js " + cmd + " " + id + " --send");
    return null;
  }
  const { provider, wallet, contract: c, address, chainId } = await contract(send);
  const waker = send ? await wallet.getAddress() : (process.env.WAKER_ADDRESS || "<your wallet>");
  const commitment = commitmentFor(send ? waker : ethers.ZeroAddress, id, session.answers, session.salt);
  console.log(`\n--- ${cmd.toUpperCase()} PREVIEW ---`);
  console.log(`contract : ${address}`);
  console.log(`chain    : ${chainId} (${chainId === 1 ? "Ethereum mainnet" : chainId === 11155111 ? "Sepolia testnet" : "non-mainnet"})`);
  console.log(`function : ${cmd === "commit" ? "commit(bytes32)" : "mint(uint256,bytes,bytes32,bytes32[])"}`);
  console.log(`token    : #${id}`);
  let revealProof = null;
  if (cmd === "reveal") {
    const built = proofFor(id);
    revealProof = built.proof;
    console.log(`proof    : ${built.proof.length} Merkle nodes, local root ${built.root}`);
    // The sealed root must be the tree this proof came from; a mismatch
    // means wrong contract or wrong corpus, and reveal would revert.
    let onchainRoot, onchainCorpus;
    try {
      [onchainRoot, onchainCorpus] = await Promise.all([c.merkleRoot(), c.corpusHash()]);
    } catch {
      console.error("refusing: contract has no merkleRoot() — this is not a Merkle-root Zaront contract (old rehearsal contract?)");
      process.exit(1);
    }
    if (onchainRoot.toLowerCase() !== built.root.toLowerCase()) {
      console.error(`refusing: contract merkleRoot ${onchainRoot} does not match local corpus root ${built.root} — wrong CONTRACT_ADDRESS or corpus/seeding file`);
      process.exit(1);
    }
    if (built.corpusHash && onchainCorpus.toLowerCase() !== built.corpusHash.toLowerCase()) {
      console.error(`refusing: contract corpusHash ${onchainCorpus} does not match seeding file corpusHash ${built.corpusHash}`);
      process.exit(1);
    }
    console.log(`root     : matches sealed onchain root`);
  }
  console.log(`value    : 0 ETH (free wake, gas only)`);
  console.log(`wallet   : ${waker}`);
  if (!send) { console.log("\nDry run. Add --send to broadcast (you will be asked to confirm)."); return null; }
  if (cmd === "reveal") {
    const committedAt = Number(await c.commitBlockOf(commitment));
    const now = await provider.getBlockNumber();
    if (!committedAt) { console.error("no commitment found for this wallet/token/salt — commit first"); process.exit(1); }
    if (now < committedAt + 60) { console.error(`wait: committed at block ${committedAt}, reveal opens at ${committedAt + 60}, now ${now}`); process.exit(1); }
    console.log(`commit block ${committedAt}, current ${now} — wait satisfied`);
  }
  if (!(await confirm(`\nSend this ${cmd} transaction? Type "yes" to confirm: `))) { console.log("aborted"); return null; }
  const tx = cmd === "commit"
    ? await c.commit(commitment)
    : await c.mint(id, ethers.toUtf8Bytes(finalAnswerHex(id, session.answers)), session.salt, revealProof);
  console.log("tx:", tx.hash);
  const receipt = await tx.wait();
  console.log("confirmed in block", receipt.blockNumber, cmd === "commit" ? `— reveal after block ${receipt.blockNumber + 60}` : `— sentinel #${id} is awake`);
  return receipt.blockNumber;
}

async function waitBlocks(targetBlock) {
  const { provider } = await contract(false);
  for (;;) {
    const now = await provider.getBlockNumber();
    if (now >= targetBlock) { console.log(`block ${now} — 60-block wait satisfied`); return; }
    process.stdout.write(`\r  waiting: block ${now}, reveal opens at ${targetBlock} (${targetBlock - now} to go)   `);
    await new Promise(r => setTimeout(r, 2000));
  }
}

// Interactive quiz: show trial -> ask answer -> check -> unseal next.
// Intermediate answers are checked by unsealing the next trial with them;
// the last answer is checked against the sealed answer hash. The correct
// answer is never printed on a wrong try.
async function quiz(id) {
  const e = entry(id);
  const ask = getAsker().ask;
  let answers = [];
  const saved = readSession(id);
  if (saved && Array.isArray(saved.answers) && saved.answers.length === e.trials
      && answerHash(id, saved.answers) === e.answerHash) {
    console.log(`#${id} ${e.rank} — answers already saved and verified against the answer hash.`);
    answers = saved.answers;
  } else {
    if (saved && Array.isArray(saved.answers) && saved.answers.length > 0
        && saved.answers.length < e.trials) {
      // Resume only if the saved prefix really unseals the chain.
      let ok = true;
      for (let t = 1; t <= saved.answers.length && t < e.trials; t++) {
        try { unsealTrial(id, t, saved.answers[t - 1], e.sealedTrials[t - 1]); }
        catch { ok = false; break; }
      }
      if (ok) {
        answers = saved.answers.slice();
        console.log(`Resuming #${id} — ${answers.length}/${e.trials} trial(s) already correct.`);
      }
    }
    console.log(`#${id} ${e.rank} — ${e.trials} trial(s). Answer each trial to unseal the next. Type "quit" to stop (progress is saved).`);
    let trial = e.trial1;
    for (let t = 0; t < answers.length; t++) trial = unsealTrial(id, t + 1, answers[t], e.sealedTrials[t]);
    for (let t = answers.length; t < e.trials; t++) {
      console.log(`\n--- Trial ${t + 1}/${e.trials} (${trial.kind}, difficulty ${trial.difficulty}${trial.theme ? ", theme " + trial.theme : ""}${trial.format ? ", format " + trial.format : ""}) ---\n`);
      console.log(trial.prompt);
      if (trial.data && trial.data.timelock) {
        console.log(`\nNote: this answer must include the time-lock component (the "-<32 hex>" suffix from the work component above). Quiz expects it already computed by you — manual entry only.`);
      }
      for (;;) {
        const raw = await ask(`\nAnswer ${t + 1}/${e.trials}: `);
        if (raw === null || raw.trim().toLowerCase() === "quit") {
          saveSession(id, answers, true);
          console.log(`\nProgress saved (${answers.length}/${e.trials} correct): ${answersPath(id)}`);
          console.log(`Resume anytime: node miner/wake.js quiz ${id}`);
          return;
        }
        const answer = raw.trim();
        if (!answer) { console.log("empty answer — try again (or type \"quit\")"); continue; }
        if (t + 1 < e.trials) {
          let next;
          try { next = unsealTrial(id, t + 1, answer, e.sealedTrials[t]); }
          catch { console.log("wrong, try again"); continue; }
          if (!next || typeof next.prompt !== "string" || typeof next.kind !== "string") {
            console.log("wrong, try again"); continue;
          }
          answers.push(answer);
          saveSession(id, answers, true);
          console.log("correct");
          trial = next;
          break;
        }
        // Last trial: only the sealed answer hash can judge it.
        if (answerHash(id, [...answers, answer]) !== e.answerHash) {
          console.log("wrong, try again"); continue;
        }
        answers.push(answer);
        console.log("correct");
        break;
      }
    }
    saveSession(id, answers);
    console.log(`\nAll ${e.trials} trial(s) correct. #${id} answers (verified against the sealed answer hash):`);
    answers.forEach((a, i) => console.log(`  answer ${i + 1}: ${a}`));
    console.log(`Saved: ${answersPath(id)} — commit/reveal pick these up automatically.`);
  }
  // Commit offer.
  if (!(await confirm(`\nCommit now? (yes/no): `))) {
    console.log(`When ready:\n  CONTRACT_ADDRESS=0x... node miner/wake.js commit ${id} --send\n  # wait 60 blocks\n  CONTRACT_ADDRESS=0x... node miner/wake.js reveal ${id} --send`);
    return;
  }
  if (!process.env.PRIVATE_KEY || !process.env.CONTRACT_ADDRESS) {
    console.log("PRIVATE_KEY and/or CONTRACT_ADDRESS env not set — set them (key via environment only, never in chat), then:");
    console.log(`  CONTRACT_ADDRESS=0x... node miner/wake.js commit ${id} --send`);
    console.log(`  # wait 60 blocks`);
    console.log(`  CONTRACT_ADDRESS=0x... node miner/wake.js reveal ${id} --send`);
    return;
  }
  const commitBlock = await commitReveal("commit", id, true);
  if (commitBlock === null) return;
  if (!(await confirm(`\nWait 60 blocks here, then reveal? (yes/no): `))) {
    console.log(`Reveal after block ${commitBlock + 60}:\n  CONTRACT_ADDRESS=0x... node miner/wake.js reveal ${id} --send`);
    return;
  }
  await waitBlocks(commitBlock + 60);
  await commitReveal("reveal", id, true);
}

async function main() {
  const [cmd, arg, ...rest0] = process.argv.slice(2);
  const rest = cmd === "list" ? [arg, ...rest0].filter(Boolean) : rest0;
  const flag = (name) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined; };
  const has = (name) => rest.includes(name);

  if (cmd === "list") {
    const corpus = loadCorpus();
    const rank = flag("--rank"), limit = Number(flag("--limit") || 20);
    const rows = corpus.tokens.filter(t => !rank || t.rank.toLowerCase() === rank.toLowerCase()).slice(0, limit);
    for (const t of rows) console.log(`#${t.tokenId}\t${t.rank}\t${t.trials} trial(s)\t${t.trial1.kind}`);
    console.log(`(${corpus.tokens.length} tokens in corpus)`);
  } else if (cmd === "show") {
    const e = entry(Number(arg));
    console.log(`#${e.tokenId} ${e.rank} — ${e.trials} trial(s). Trial 1 (${e.trial1.kind}):\n`);
    console.log(e.trial1.prompt);
    if (e.trials > 1) console.log(`\nTrials 2..${e.trials} are sealed. Answer trial 1, then unseal the next with its answer (wake.js quiz checks each answer and unseals the next).`);
  } else if (cmd === "status") {
    const id = Number(arg);
    const { contract: c } = await contract(false);
    console.log(`#${id} awake:`, await c.isAwake(id));
    if (await c.isAwake(id)) console.log("owner:", await c.ownerOf(id));
    console.log("total awakened:", (await c.awakenedCount()).toString(), "mintOpen:", await c.mintOpen());
    console.log("merkleRoot:", await c.merkleRoot(), "corpusHash:", await c.corpusHash());
  } else if (cmd === "quiz") {
    await quiz(Number(arg));
  } else if (cmd === "commit" || cmd === "reveal") {
    await commitReveal(cmd, Number(arg), has("--send"));
  } else {
    console.log("usage: wake.js list|show <id>|quiz <id>|status <id>|commit <id> [--send]|reveal <id> [--send]");
  }
}
if (require.main === module) {
  main().then(closeAsker).catch(e => { closeAsker(); console.error(e.shortMessage || e.message); process.exit(1); });
}
module.exports = {};
