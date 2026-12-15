// ZARONT SENTINELS · Vault Wall + hero.
// Performance contract: 9 band canvases, cached sprites (24 sealed variants
// per rank, per-token awake cache), 6,666 drawImage calls per full redraw,
// rAF-throttled hover/wave/hero, everything pauses offscreen and under
// prefers-reduced-motion. Live state via config.js (unchanged interface):
// contractAddress set -> Ethereum RPC Transfer logs; empty -> honest
// pre-launch state (0 awake / 6,666 sealed), never sample numbers.
(function () {
  "use strict";
  var cfg = window.ZARONT_CONFIG || {};
  var REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var RANKS = [
    { name: "Sentry",  count: 2250, trials: 1,   roman: "I" },
    { name: "Watcher", count: 1650, trials: 1,   roman: "II" },
    { name: "Guard",   count: 1200, trials: 2,  roman: "III" },
    { name: "Warden",  count: 750, trials: 2,  roman: "IV" },
    { name: "Keeper",  count: 450,  trials: 3,  roman: "V" },
    { name: "Captain", count: 225,  trials: 3,  roman: "VI" },
    { name: "Marshal", count: 96,  trials: 3,  roman: "VII" },
    { name: "Praetor", count: 36,   trials: 4, roman: "VIII" },
    { name: "Archon",  count: 9,   trials: 4, roman: "IX" },
  ];
  var acc = 0;
  RANKS.forEach(function (r) { r.minId = acc + 1; acc += r.count; r.maxId = acc; });
  function rankOf(id) { for (var i = 0; i < 9; i++) if (id <= RANKS[i].maxId) return i; return 8; }

  var awake = new Set(), owners = {}, live = !!cfg.contractAddress;
  var liveCounters = null; // {awake, archonsLeft} from eth_call when live
  var GENESIS = new Set(window.ZARONT_GENESIS_IDS || []); // 333 random ids, corpus/genesis-ids.json
  var selected = null, filterRank = "", filterStatus = "";

  // ---------- sprites ----------
  function sprite(id, sealed) {
    var c = document.createElement("canvas"); c.width = c.height = 32;
    var ctx = c.getContext("2d");
    SentinelArt.rects(id).forEach(function (a) { ctx.fillStyle = a[4]; ctx.fillRect(a[0], a[1], a[2], a[3]); });
    if (sealed) {
      ctx.fillStyle = "rgba(3,4,7,0.66)"; ctx.fillRect(0, 0, 32, 32);
      // one faint visor slit survives the dark · sealed, not dead
      var t = SentinelArt.traits(id);
      ctx.fillStyle = "rgba(245,197,66,0.20)";
      ctx.fillRect(11, 12, 4, 1); ctx.fillRect(17, 12, 4, 1);
      if (t.rankIndex >= 7) { ctx.fillStyle = "rgba(245,197,66,0.30)"; ctx.fillRect(15, 12, 2, 2); }
    }
    return c;
  }
  var VARIANTS = 24;
  var sealedSprites = RANKS.map(function (r) {
    var out = [];
    for (var v = 0; v < VARIANTS; v++) {
      var id = r.minId + Math.floor((v / VARIANTS) * r.count);
      out.push(sprite(id, true));
    }
    return out;
  });
  var awakeCache = {};
  function awakeSprite(id) { return awakeCache[id] || (awakeCache[id] = sprite(id, false)); }
  function paneSprite(id, ri) {
    return awake.has(id) ? awakeSprite(id) : sealedSprites[ri][id % VARIANTS];
  }

  // ---------- vault wall ----------
  var bandsEl = document.getElementById("bands");
  var bandState = [];
  var waveStart = 0, waveDone = REDUCED;
  // Cathedral scale: higher rank = larger faces.
  function paneFor(ri, width) {
    var base = [17, 17, 19, 21, 25, 30, 38, 52, 84][ri];
    if (width < 560) base = Math.round(base * 0.68);
    return Math.max(11, base);
  }
  function buildBands() {
    bandsEl.innerHTML = ""; bandState = [];
    for (var ri = 8; ri >= 0; ri--) {
      (function (ri) {
        var r = RANKS[ri];
        var wrap = document.createElement("div");
        wrap.className = "band" + (ri === 8 ? " archon-band" : ri === 7 ? " praetor-band" : "");
        wrap.id = "band-" + r.name;
        var left = 0;
        for (var id = r.minId; id <= r.maxId; id++) if (!awake.has(id)) left++;
        wrap.innerHTML =
          '<div class="band-head"><span class="bname"><small>' + r.roman + '</small>' +
          r.name.toUpperCase() + '</span>' +
          '<span class="bmeta">' + r.count.toLocaleString() + " SENTINELS · " + r.trials +
          (r.trials > 1 ? " TRIALS EACH" : " TRIAL EACH") + "</span>" +
          '<span class="bmeta left">' + left.toLocaleString() + " SEALED</span></div>";
        var canvas = document.createElement("canvas");
        canvas.setAttribute("aria-label", r.name + " band · select a sentinel");
        var bs = { ri: ri, canvas: canvas, hover: -1 };
        canvas.addEventListener("click", function (ev) { onPaneClick(bs, ev); });
        canvas.addEventListener("mousemove", function (ev) { onHover(bs, ev); });
        canvas.addEventListener("mouseleave", function () {
          if (bs.hover !== -1) { bs.hover = -1; requestDraw(bs); }
        });
        wrap.appendChild(canvas);
        bandsEl.appendChild(wrap);
        bandState.push(bs);
      })(ri);
    }
    drawAll();
    watchWall();
  }
  function geometry(bs) {
    var r = RANKS[bs.ri], canvas = bs.canvas;
    var width = canvas.parentElement.clientWidth || 960;
    if (bs.ri === 8) width -= Math.min(68, width * 0.06); // archon padding
    var pane = paneFor(bs.ri, width);
    var cols = Math.min(r.count, Math.max(6, Math.floor(width / pane)));
    // Archons: one row of nine on desktop, two rows on mobile.
    if (bs.ri === 8) cols = width < 560 ? 5 : 9;
    var rows = Math.ceil(r.count / cols);
    // center short bands
    var usedW = cols * pane;
    bs.cols = cols; bs.pane = pane; bs.rows = rows;
    bs.offX = Math.max(0, Math.floor((width - usedW) / 2));
    canvas.width = width; canvas.height = rows * pane;
    canvas.style.height = "auto";
  }
  function drawBand(bs, waveT) {
    var r = RANKS[bs.ri], canvas = bs.canvas;
    if (!bs.cols) geometry(bs);
    var ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    var maxDiag = bs.cols + bs.rows;
    for (var i = 0; i < r.count; i++) {
      var id = r.minId + i;
      var col = i % bs.cols, row = Math.floor(i / bs.cols);
      var x = bs.offX + col * bs.pane, y = row * bs.pane;
      var isAwake = awake.has(id);
      var dim = (filterRank && filterRank !== r.name) ||
        (filterStatus === "awake" && !isAwake) || (filterStatus === "sealed" && isAwake);
      var alpha = dim ? 0.10 : 1;
      if (waveT != null) {
        // light sweeps diagonally across the wall, pane by pane
        var d = (col + row * 2) / maxDiag;
        var local = (waveT - d * 0.75) / 0.25;
        if (local <= 0) alpha *= 0.06;
        else if (local < 1) alpha *= 0.06 + 0.94 * local;
      }
      ctx.globalAlpha = alpha;
      ctx.drawImage(paneSprite(id, bs.ri), x, y, bs.pane - 1, bs.pane - 1);
      if (GENESIS.has(id) && !dim) {
        // genesis reserve: gold corner mark, visible in the wall
        ctx.globalAlpha = 0.95; ctx.fillStyle = "#f5c542";
        var dot = Math.max(2, Math.round(bs.pane * 0.22));
        ctx.fillRect(x + bs.pane - dot - 1, y + 1, dot, dot);
      }
      if (isAwake && !dim) {
        // awake panes breathe gold at the edges
        ctx.globalAlpha = 0.20;
        ctx.strokeStyle = "#f5c542"; ctx.lineWidth = 1;
        ctx.strokeRect(x + .5, y + .5, bs.pane - 2, bs.pane - 2);
      }
      if (id === selected) {
        ctx.globalAlpha = 1; ctx.strokeStyle = "#ffe9a8"; ctx.lineWidth = 2;
        ctx.shadowColor = "rgba(245,197,66,.9)"; ctx.shadowBlur = 12;
        ctx.strokeRect(x + 1, y + 1, bs.pane - 3, bs.pane - 3);
        ctx.shadowBlur = 0;
      }
    }
    ctx.globalAlpha = 1;
    // hover magnification: the pane rises out of the wall, lit
    if (bs.hover >= 0 && bs.hover < r.count) {
      var hid = r.minId + bs.hover;
      var hx = bs.offX + (bs.hover % bs.cols) * bs.pane;
      var hy = Math.floor(bs.hover / bs.cols) * bs.pane;
      var big = Math.max(bs.pane * 3.2, 72);
      var bx = Math.min(Math.max(hx + bs.pane / 2 - big / 2, 2), canvas.width - big - 2);
      var by = hy - big - 8; if (by < 2) by = hy + bs.pane + 8;
      ctx.save();
      ctx.shadowColor = "rgba(245,197,66,.85)"; ctx.shadowBlur = 34;
      ctx.fillStyle = "#050608"; ctx.fillRect(bx, by, big, big);
      ctx.drawImage(awakeSprite(hid), bx, by, big, big);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#f5c542"; ctx.lineWidth = 1.5;
      ctx.strokeRect(bx + .5, by + .5, big - 1, big - 1);
      ctx.fillStyle = "rgba(5,6,8,.88)";
      ctx.fillRect(bx, by + big - 22, big, 22);
      ctx.fillStyle = "#f5c542"; ctx.font = "11px " + "ui-monospace,Menlo,monospace";
      ctx.textAlign = "center";
      ctx.fillText("#" + hid + " · " + r.name.toUpperCase() + (awake.has(hid) ? " · AWAKE" : " · SEALED"),
        bx + big / 2, by + big - 8);
      ctx.restore();
    }
  }
  var drawQueued = {};
  function requestDraw(bs) {
    if (drawQueued[bs.ri]) return;
    drawQueued[bs.ri] = true;
    requestAnimationFrame(function () { drawQueued[bs.ri] = false; drawBand(bs); });
  }
  function drawAll() { bandState.forEach(function (bs) { bs.cols = 0; drawBand(bs); }); }

  function paneIndexAt(bs, ev) {
    var rect = bs.canvas.getBoundingClientRect();
    var x = (ev.clientX - rect.left) * (bs.canvas.width / rect.width) - bs.offX;
    var y = (ev.clientY - rect.top) * (bs.canvas.height / rect.height);
    var col = Math.floor(x / bs.pane), row = Math.floor(y / bs.pane);
    if (col < 0 || col >= bs.cols || row < 0) return -1;
    var idx = row * bs.cols + col;
    return idx < RANKS[bs.ri].count ? idx : -1;
  }
  function onPaneClick(bs, ev) {
    var idx = paneIndexAt(bs, ev);
    if (idx >= 0) select(RANKS[bs.ri].minId + idx, false);
  }
  function onHover(bs, ev) {
    var idx = paneIndexAt(bs, ev);
    if (idx !== bs.hover) { bs.hover = idx; requestDraw(bs); }
  }
  // wave of light when the wall first scrolls into view
  function watchWall() {
    if (waveDone || !("IntersectionObserver" in window)) { waveDone = true; return; }
    var io = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      io.disconnect();
      waveStart = performance.now();
      (function step(now) {
        var t = Math.min(1, (now - waveStart) / 1900);
        bandState.forEach(function (bs) { drawBand(bs, t); });
        if (t < 1) requestAnimationFrame(step);
        else { waveDone = true; drawAll(); }
      })(waveStart);
    }, { threshold: 0.04 });
    io.observe(bandsEl);
  }

  // ---------- trial quiz (lazy corpus fetch, only when a pane opens) ----------
  // config corpusMode "sample" (or no contract): sample corpus from GitHub raw.
  // corpusMode "full" (rehearsal full corpus / mainnet): manifest + chunk.
  // Nothing corpus-sized loads upfront; fetched sample/chunks cached in memory.
  function corpusRawBase() {
    var m = /github\.com\/([^/]+)\/([^/#]+)/.exec(cfg.githubUrl || cfg.corpusUrl || "");
    return m ? "https://raw.githubusercontent.com/" + m[1] + "/" + m[2] + "/main/corpus/"
             : "https://raw.githubusercontent.com/gitzur/zaront-sentinels/main/corpus/";
  }
  var trialCache = { sample: null, manifest: null, chunks: {} };
  function fetchJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }
  function tokenIn(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].tokenId === id) return list[i];
    return null;
  }
  function loadTrialToken(id) {
    var base = corpusRawBase();
    var rehearsal = cfg.corpusMode === "sample";
    if (rehearsal) {
      if (!trialCache.sample) trialCache.sample = fetchJson(base + "sample-corpus.json");
      return trialCache.sample.then(function (c) { return tokenIn(c.tokens || [], id); });
    }
    if (!trialCache.manifest) trialCache.manifest = fetchJson(base + "full/manifest.json");
    return trialCache.manifest.then(function (man) {
      var chunk = null;
      (man.chunks || []).forEach(function (c) {
        if (id >= c.startId && id <= c.endId) chunk = c;
      });
      if (!chunk) return null;
      if (!trialCache.chunks[chunk.file])
        trialCache.chunks[chunk.file] = fetchJson(base + "full/" + chunk.file);
      return trialCache.chunks[chunk.file].then(function (c) {
        return tokenIn(c.tokens || [], id);
      });
    });
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function copyText(text, btn) {
    function done() { btn.textContent = "COPIED"; setTimeout(function () { btn.textContent = btn.dataset.label; }, 1600); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { btn.textContent = "COPY FAILED"; }
      document.body.removeChild(ta);
    }
  }

  // Trial prompt -> clean section cards (never a raw text wall).
  function trialCards(tok, t, prompt) {
    function section(start, ends) {
      var i = prompt.indexOf(start);
      if (i === -1) return "";
      var j = prompt.length;
      ends.forEach(function (e) {
        var k = prompt.indexOf(e, i + start.length);
        if (k !== -1 && k < j) j = k;
      });
      return prompt.slice(i + start.length, j).trim();
    }
    var fmt = section("Answer format:", ["ANSWER ASSEMBLY", "Work component:"]);
    var theme = section("THEME", ["CORE TRIAL"]);
    var core = section("CORE TRIAL", ["Answer format:", "ANSWER ASSEMBLY", "Work component:"]);
    var assembly = section("ANSWER ASSEMBLY:", ["Work component:"]);
    if (assembly) assembly = assembly.charAt(0).toUpperCase() + assembly.slice(1);
    var work = section("Work component:", []);
    if (!core && !theme) { // unknown shape: honest raw fallback
      return '<pre class="t-prompt">' + esc(prompt) + "</pre>" + copyBtn();
    }
    // Strip the "(rule, difficulty N):" style prefix from the core body.
    core = core.replace(/^\([^)]*\):\s*/, "");
    var themeTitle = "THEME", themeBody = theme;
    var dash = theme.indexOf("·");
    if (dash !== -1 && dash < 60) {
      var dot = theme.indexOf(".", dash);
      if (dot !== -1 && dot < 90) {
        themeTitle = "THEME · " + theme.slice(dash + 1, dot).trim().toUpperCase();
        themeBody = theme.slice(dot + 1).trim();
      }
    }
    var repeat = /Repeat ([0-9,]+) times/.exec(work);
    var chips = '<div class="t-chips">' +
      '<span class="t-chip"><b>' + tok.trials + "</b> " + (tok.trials > 1 ? "TRIALS" : "TRIAL") + "</span>" +
      '<span class="t-chip">KIND · ' + esc((t.kind || "").toUpperCase()) + "</span>" +
      '<span class="t-chip t-chip-open">TRIAL 1 OPEN</span>' +
      (tok.trials > 1 ? '<span class="t-chip t-chip-sealed">' + (tok.trials === 2 ? "TRIAL 2 SEALED" : "TRIALS 2–" + tok.trials + " SEALED") + "</span>" : "") +
      "</div>";
    function card(label, body, cls) {
      if (!body) return "";
      return '<section class="t-card ' + (cls || "") + '"><h4>' + esc(label) +
        "</h4><p>" + esc(body) + "</p></section>";
    }
    var workCard = "";
    if (work) {
      workCard = '<section class="t-card t-card-work"><h4>TIME-LOCK WORK</h4>' +
        '<p class="t-work-line"><b>' + (repeat ? Number(repeat[1].replace(/,/g, "")).toLocaleString() : "·") +
        "</b> sequential squarings · part of the answer · included when you copy the trial text</p>" +
        '<details class="t-raw"><summary>RAW PARAMETERS</summary>' +
        '<pre class="t-prompt">' + esc(work) + "</pre></details></section>";
    }
    return chips +
      card(themeTitle, themeBody) +
      card("CORE TRIAL", core) +
      (fmt ? '<section class="t-card t-card-format"><h4>ANSWER FORMAT</h4><p class="t-mono">' + esc(fmt) + "</p></section>" : "") +
      card("ANSWER ASSEMBLY", assembly, "t-card-quiet") +
      workCard +
      copyBtn() +
      (tok.trials > 1
        ? '<p class="t-note">Answer trial 1 in the quiz to unseal the next.</p>'
        : "");
    function copyBtn() {
      return '<button type="button" class="t-copy t-copy-prompt" data-label="COPY TRIAL TEXT">COPY TRIAL TEXT</button>';
    }
  }

  function renderTrial(id, r) {
    var box = document.getElementById("detailTrial");
    if (!box) return;
    var quizCmd = "node miner/wake.js quiz " + id;
    function commands() {
      return '<div class="t-cmds">' +
        '<div class="t-cmd"><code>$ ' + quizCmd + '</code>' +
        '<button type="button" class="t-copy" data-label="COPY" data-copy="' + quizCmd + '">COPY</button></div>' +
        '</div>';
    }
    function wire() {
      box.querySelectorAll(".t-copy").forEach(function (b) {
        b.addEventListener("click", function () { copyText(b.dataset.copy, b); });
      });
      var pc = box.querySelector(".t-copy-prompt");
      if (pc) pc.addEventListener("click", function () { copyText(pc.dataset.prompt, pc); });
    }
    var head = '<div class="t-head">' + (r.trials > 1 ? "ITS TRIALS" : "ITS TRIAL") + "</div>";
    if (GENESIS.has(id)) { box.innerHTML = ""; return; }
    box.innerHTML = head +
      '<p class="t-note t-loading">Loading trial 1…</p>' + commands();
    wire();
    loadTrialToken(id).then(function (tok) {
      if (selected !== id) return; // drawer moved on
      if (!tok || !tok.trial1) {
        box.innerHTML = head +
          '<p class="t-note">The trial for this sentinel could not be loaded from the corpus.</p>' + commands();
        wire(); return;
      }
      var t = tok.trial1, prompt = t.prompt || "";
      box.innerHTML = head + trialCards(tok, t, prompt) + commands();
      var pc = box.querySelector(".t-copy-prompt");
      if (pc) pc.dataset.prompt = prompt;
      wire();
    }).catch(function (e) {
      if (selected !== id) return;
      console.error("trial fetch failed", e);
      box.innerHTML = head +
        '<p class="t-note">Trial could not be loaded · check your connection, or read it in the corpus.</p>' +
        commands();
      wire();
    });
  }

  // ---------- trait rarity (counts across all 6,666) ----------
  // SentinelArt.traits mirrors contracts/SentinelRenderer.sol exactly
  // (same hash32, same rank/armor/visor/core/crest/trials/oath tables),
  // so these counts match the onchain attributes. Computed once, cached.
  var GAZES = ["Slits", "Optics", "Angular", "Triple"];
  function gazeOf(t) { return GAZES[t.rankIndex === 8 ? 3 : (t.hash >>> 12) % 4]; }
  var traitCounts = null;
  function rarityCounts() {
    if (traitCounts) return traitCounts;
    traitCounts = {};
    ["rank", "armor", "visor", "core", "crest", "gaze", "trials", "oath"].forEach(function (k) {
      traitCounts[k] = {};
    });
    for (var id = 1; id <= 6666; id++) {
      var t = SentinelArt.traits(id);
      var vals = { rank: t.rank, armor: t.armor, visor: t.visor, core: t.core,
                   crest: t.crest, gaze: gazeOf(t), trials: t.trials, oath: t.oath };
      for (var k in vals) traitCounts[k][vals[k]] = (traitCounts[k][vals[k]] || 0) + 1;
    }
    return traitCounts;
  }
  function chip(label, value, count) {
    return '<span class="chip"><b>' + label + ":</b> " + esc(String(value).toUpperCase()) +
      ' <i>· ' + count.toLocaleString() + " OF 6,666</i></span>";
  }

  // ---------- detail drawer ----------
  var detailEl = document.getElementById("detail");
  var scrimEl = document.getElementById("detailScrim");
  function select(id, scroll) {
    selected = id;
    var ri = rankOf(id), r = RANKS[ri], t = SentinelArt.traits(id);
    var isAwake = awake.has(id), genesis = GENESIS.has(id);
    var counts = rarityCounts();
    // big art, left column · canvas, pixel-crisp
    var artEl = document.getElementById("detailArt");
    artEl.innerHTML = "";
    var cv = document.createElement("canvas");
    cv.width = cv.height = 512;
    cv.setAttribute("role", "img");
    cv.setAttribute("aria-label", "Zaront Sentinel No. " + id + ", " + r.name);
    var ctx = cv.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(awakeSprite(id), 0, 0, 512, 512);
    if (!isAwake && !genesis) {
      // sealed sentinels stand in shadow, visor slit lit
      ctx.fillStyle = "rgba(3,4,7,0.42)"; ctx.fillRect(0, 0, 512, 512);
      ctx.fillStyle = "rgba(245,197,66,0.55)";
      ctx.fillRect(11 * 16, 12 * 16, 4 * 16, 16); ctx.fillRect(17 * 16, 12 * 16, 4 * 16, 16);
    }
    artEl.appendChild(cv);
    document.getElementById("detailPlate").textContent =
      genesis ? "SEALED AT GENESIS" : (isAwake ? "AWAKE" : "SEALED IN THE VAULT");
    var status = genesis
      ? "Sealed at genesis. This sentinel never faced a trial."
      : isAwake
        ? "Awake · held by " + (owners[id] || "its solver") + "."
        : "Sealed · pass the trials to wake it.";
    document.getElementById("detailBody").innerHTML =
      '<div class="d-id">No. ' + id.toLocaleString() + "</div>" +
      '<div class="d-rank">' + r.name.toUpperCase() + " · RANK " + r.roman +
        " · " + r.trials + (r.trials > 1 ? " TRIALS" : " TRIAL") + "</div>" +
      '<p class="oath">“' + t.oath + '”' +
        '<span class="oath-count">oath · ' + counts.oath[t.oath].toLocaleString() +
        " of 6,666</span></p>" +
      '<div class="chips">' +
        chip("RANK", t.rank, counts.rank[t.rank]) +
        chip("ARMOR", t.armor, counts.armor[t.armor]) +
        chip("VISOR", t.visor, counts.visor[t.visor]) +
        chip("CORE", t.core, counts.core[t.core]) +
        chip("CREST", t.crest, counts.crest[t.crest]) +
        chip("GAZE", gazeOf(t), counts.gaze[gazeOf(t)]) +
        chip("TRIALS", t.trials, counts.trials[t.trials]) +
      "</div>" +
      '<p class="d-status"><span class="dot' + (isAwake ? " on" : "") + '"></span>' +
        esc(status) + "</p>" +
      '<div id="detailTrial" class="detail-trial"></div>' +
      (genesis ? ""
        : '<a class="d-link" href="' + (cfg.corpusUrl || "#") + "#" + id +
          '">ITS TRIAL IN THE CORPUS →</a>');
    renderTrial(id, r);
    detailEl.classList.remove("hidden");
    scrimEl.classList.remove("hidden");
    document.body.classList.add("modal-open");
    if (scroll) document.getElementById("band-" + r.name)
      .scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "center" });
    bandState.forEach(requestDraw);
  }
  function closeDetail() {
    detailEl.classList.add("hidden");
    scrimEl.classList.add("hidden");
    document.body.classList.remove("modal-open");
    selected = null;
    bandState.forEach(requestDraw);
  }
  document.getElementById("detailClose").addEventListener("click", closeDetail);
  scrimEl.addEventListener("click", closeDetail);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeDetail(); });

  // ---------- controls ----------
  var rankSel = document.getElementById("filterRank");
  RANKS.slice().reverse().forEach(function (r) {
    var o = document.createElement("option"); o.value = o.textContent = r.name; rankSel.appendChild(o);
  });
  rankSel.addEventListener("change", function () {
    filterRank = rankSel.value;
    bandState.forEach(function (bs) {
      bs.canvas.parentElement.style.display =
        (!filterRank || filterRank === RANKS[bs.ri].name) ? "" : "none";
    });
    drawAll();
  });
  document.getElementById("filterStatus").addEventListener("change", function (e) {
    filterStatus = e.target.value; drawAll();
  });
  function runSearch() {
    var input = document.getElementById("searchId");
    var err = document.getElementById("searchError");
    var id = Number(input.value);
    if (id >= 1 && id <= 6666) { err.textContent = ""; select(id, true); }
    else err.textContent = "Enter a number from 1 to 6,666.";
  }
  document.getElementById("searchGo").addEventListener("click", runSearch);
  document.getElementById("searchId").addEventListener("keydown", function (e) {
    if (e.key === "Enter") runSearch();
  });
  var resizeTimer;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer); resizeTimer = setTimeout(drawAll, 160);
  });

  // ---------- rank ladder + verify ----------
  document.getElementById("rankTable").innerHTML = RANKS.slice().reverse().map(function (r) {
    var face = sprite(r.maxId, false).toDataURL();
    var barW = Math.max(2, Math.round(100 * Math.log10(r.count + 1) / Math.log10(2251)));
    return '<div class="rank-row' + (r.name === "Archon" ? " archon" : "") + '">' +
      '<img src="' + face + '" alt="' + r.name + ' sentinel face">' +
      '<span class="rname">' + r.name.toUpperCase() + "<small>RANK " + r.roman + " · #" +
        r.minId + "–#" + r.maxId + "</small></span>" +
      '<span class="rnum">' + r.count.toLocaleString() + "</span>" +
      '<span class="rmut">' + r.trials + (r.trials > 1 ? " TRIALS" : " TRIAL") + "</span>" +
      '<span class="rbar" title="Population, log scale"><i style="width:' + barW + '%"></i></span></div>';
  }).join("");
  function shortHash(h) { return h && h.length > 18 ? h.slice(0, 10) + "…" + h.slice(-6) : (h || "·"); }
  // ---------- counters (count-up, then settle) ----------
  function countUp(el, target, dur) {
    if (REDUCED || !dur) { el.textContent = target.toLocaleString(); return; }
    var t0 = performance.now();
    (function step(now) {
      var t = Math.min(1, (now - t0) / dur);
      var eased = 1 - Math.pow(1 - t, 4);
      el.textContent = Math.round(target * eased).toLocaleString();
      if (t < 1) requestAnimationFrame(step);
    })(t0);
  }
  function setCounters() {
    var archonsLeft = 0;
    for (var id = 6658; id <= 6666; id++) if (!awake.has(id)) archonsLeft++;
    var awakeCount = live ? (liveCounters ? liveCounters.awake : 0) : awake.size;
    if (live && liveCounters && liveCounters.archonsLeft != null) archonsLeft = liveCounters.archonsLeft;
    countUp(document.getElementById("cAwake"), awakeCount, 0);
    var awakenedTrial = live && liveCounters ? (liveCounters.awakened || 0) : 0;
    countUp(document.getElementById("cSealed"), 6333 - awakenedTrial, 0);
    countUp(document.getElementById("cArchons"), archonsLeft, 0);
    requestAnimationFrame(function () {
      document.getElementById("progressFill").style.width =
        (100 * awakeCount / 6666).toFixed(2) + "%";
    });
  }

  // ---------- oath ticker ----------
  var OATHS = [
    "6,666 seals. One voice woke me.",
    "No key was given. The answer was the key.", "I do not sleep. I wait.",
    "Gold is earned in the dark, or not at all.", "Every sentinel wakes exactly once.",
    "Silence first. Then the visor lights.", "The wall remembers every wake."
  ];
  var facts = "<b>6,666</b> SEALED &nbsp;·&nbsp; <b>9</b> RANKS &nbsp;·&nbsp; <b>9</b> ARCHONS &nbsp;·&nbsp; " +
    "<b>6,333</b> BEHIND TRIALS &nbsp;·&nbsp; FREE WAKE · GAS ONLY &nbsp;·&nbsp; ALL OPEN DAY ONE &nbsp;·&nbsp; ";
  var ticker = facts + OATHS.map(function (o) { return "<i>“" + o + "”</i>"; }).join(" &nbsp;·&nbsp; ") +
    " &nbsp;·&nbsp; ";
  document.getElementById("marqueeTrack").innerHTML =
    "<span>" + ticker + "</span><span>" + ticker + "</span>";

  // ---------- scroll reveals ----------
  if ("IntersectionObserver" in window && !REDUCED) {
    var rio = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); rio.unobserve(e.target); } });
    }, { threshold: 0.06 });
    document.querySelectorAll(".reveal").forEach(function (el) { rio.observe(el); });
  } else {
    document.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("in"); });
  }

  // ---------- cursor glow (desktop only) ----------
  if (!REDUCED && window.matchMedia("(pointer:fine)").matches) {
    var glow = document.createElement("div"); glow.id = "cursorGlow";
    document.body.appendChild(glow);
    var gx = -600, gy = -600, gQueued = false;
    document.addEventListener("mousemove", function (e) {
      gx = e.clientX; gy = e.clientY;
      if (!gQueued) {
        gQueued = true;
        requestAnimationFrame(function () {
          glow.style.left = gx + "px"; glow.style.top = gy + "px"; gQueued = false;
        });
      }
    });
  }

  // ---------- hero: animated Archon + ember field ----------
  var heroIds = [6666, 6640, 6570, 6375, 5925, 5250];
  var heroIdx = 0;
  var heroCanvas = document.getElementById("heroFace");
  var heroCtx = heroCanvas.getContext("2d");
  var bgCanvas = document.getElementById("heroBg");
  var bgCtx = bgCanvas.getContext("2d");
  // Living wall: full-bleed grid of sentinel faces behind the title.
  // Static layer pre-rendered once (cached sprites); per frame we only
  // blit it plus a diagonal wave of light and the odd wake-flicker.
  var wallCells = [], wallStatic = null, wallCell = 64, flicker = null, flickerAt = 0;
  function buildHeroWall() {
    var hero = bgCanvas.parentElement;
    bgCanvas.width = hero.clientWidth; bgCanvas.height = hero.clientHeight;
    wallCell = bgCanvas.width < 640 ? 44 : Math.max(54, Math.min(78, bgCanvas.width / 19));
    var cols = Math.ceil(bgCanvas.width / wallCell) + 1;
    var rows = Math.ceil(bgCanvas.height / wallCell) + 1;
    wallCells = [];
    wallStatic = document.createElement("canvas");
    wallStatic.width = bgCanvas.width; wallStatic.height = bgCanvas.height;
    var wctx = wallStatic.getContext("2d");
    wctx.imageSmoothingEnabled = false;
    wctx.fillStyle = "#050608"; wctx.fillRect(0, 0, wallStatic.width, wallStatic.height);
    for (var row = 0; row < rows; row++) for (var col = 0; col < cols; col++) {
      // deterministic representative id spread across all 6,333 trial tokens
      var h = ((col * 374761393 + row * 668265263) ^ ((col + row * 31) * 2246822519)) >>> 0;
      var id = 1 + (h % 6666); if (GENESIS.has(id)) id = 6666;
      var ri = rankOf(id), isAwake = awake.has(id);
      var cell = { col: col, row: row, id: id, ri: ri, awake: isAwake,
                   x: col * wallCell, y: row * wallCell };
      wallCells.push(cell);
      wctx.globalAlpha = isAwake ? 0.95 : 0.52;
      wctx.drawImage(paneSprite(id, ri), cell.x, cell.y, wallCell - 1, wallCell - 1);
      if (isAwake) {
        wctx.globalAlpha = 0.35; wctx.strokeStyle = "#f5c542"; wctx.lineWidth = 1;
        wctx.strokeRect(cell.x + .5, cell.y + .5, wallCell - 2, wallCell - 2);
      }
    }
    wctx.globalAlpha = 1;
  }
  function sizeBg() { buildHeroWall(); }
  function drawBg(now) {
    if (!wallStatic) buildHeroWall();
    bgCtx.imageSmoothingEnabled = false;
    bgCtx.drawImage(wallStatic, 0, 0);
    if (REDUCED) return;
    // diagonal wave of light sweeping the wall
    var cols = Math.ceil(bgCanvas.width / wallCell) + 1;
    var rows = Math.ceil(bgCanvas.height / wallCell) + 1;
    var phase = (now % 8192) / 8192;              // 0..1
    var front = phase * (cols + rows + 8) - 4;    // wavefront diagonal
    for (var i = 0; i < wallCells.length; i++) {
      var c = wallCells[i];
      var d = Math.abs((c.col + c.row) - front);
      if (d < 2.2) {
        var a = (1 - d / 2.2) * 0.85;
        bgCtx.globalAlpha = a;
        bgCtx.drawImage(awakeSprite(c.id), c.x, c.y, wallCell - 1, wallCell - 1);
        bgCtx.globalAlpha = a * 0.5;
        bgCtx.strokeStyle = "#f5c542"; bgCtx.lineWidth = 1;
        bgCtx.strokeRect(c.x + .5, c.y + .5, wallCell - 2, wallCell - 2);
      }
    }
    bgCtx.globalAlpha = 1;
    // one sealed face flickers awake now and then · then thinks better of it
    if (now - flickerAt > 2600 && wallCells.length) {
      flickerAt = now;
      flicker = wallCells[Math.floor(Math.random() * wallCells.length)];
    }
    if (flicker) {
      var ft = (now - flickerAt) / 900;
      if (ft < 1) {
        bgCtx.globalAlpha = Math.sin(ft * Math.PI) * 0.9;
        bgCtx.drawImage(awakeSprite(flicker.id), flicker.x, flicker.y, wallCell - 1, wallCell - 1);
        bgCtx.globalAlpha = 1;
      }
    }
  }
  function drawHero(now) {
    var id = heroIds[heroIdx];
    var S = heroCanvas.width, cell = S / 32;
    heroCtx.clearRect(0, 0, S, S);
    heroCtx.imageSmoothingEnabled = false;
    // glitch: rare 90ms horizontal slice displacement + flicker
    var glitch = !REDUCED && (now % 5200) < 90;
    SentinelArt.rects(id).forEach(function (a) {
      var dx = 0;
      if (glitch && a[1] >= 10 && a[1] <= 16) dx = (a[1] % 2 ? 3 : -3) * cell * .4;
      heroCtx.fillStyle = a[4];
      heroCtx.fillRect(a[0] * cell + dx, a[1] * cell, a[2] * cell + .5, a[3] * cell + .5);
    });
    if (glitch) {
      heroCtx.globalAlpha = .16; heroCtx.fillStyle = "#f5c542";
      heroCtx.fillRect(0, 11 * cell, S, cell * 1.4);
      heroCtx.globalAlpha = 1;
    }
    // visor + core glow pulse
    var pulse = REDUCED ? .55 : .5 + .5 * Math.sin(now / 620);
    function glowSpot(cx, cy, rad, alpha) {
      var g = heroCtx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, "rgba(255,233,168," + alpha + ")");
      g.addColorStop(.4, "rgba(245,197,66," + alpha * .45 + ")");
      g.addColorStop(1, "rgba(245,197,66,0)");
      heroCtx.fillStyle = g;
      heroCtx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }
    glowSpot(13 * cell, 12.6 * cell, cell * 5.2, .34 + .3 * pulse);
    glowSpot(19 * cell, 12.6 * cell, cell * 5.2, .34 + .3 * pulse);
    glowSpot(16 * cell, 27 * cell, cell * 4.4, .26 + .26 * Math.sin(now / 620 + 1.4));
    // scanline sweep
    if (!REDUCED) {
      var sy = ((now / 26) % (S + 140)) - 70;
      var sg = heroCtx.createLinearGradient(0, sy - 46, 0, sy + 46);
      sg.addColorStop(0, "rgba(245,197,66,0)");
      sg.addColorStop(.5, "rgba(245,197,66,.13)");
      sg.addColorStop(1, "rgba(245,197,66,0)");
      heroCtx.fillStyle = sg; heroCtx.fillRect(0, sy - 46, S, 92);
      heroCtx.fillStyle = "rgba(255,233,168,.35)"; heroCtx.fillRect(0, sy, S, 1.5);
    }
  }
  var heroVisible = true, lastFrame = 0;
  function heroLoop(now) {
    if (heroVisible && now - lastFrame > 33) { // ~30fps cap
      lastFrame = now;
      drawBg(now); drawHero(now);
    }
    if (!REDUCED) requestAnimationFrame(heroLoop);
  }
  sizeBg();
  window.addEventListener("resize", function () { sizeBg(); if (REDUCED) { drawBg(0); drawHero(0); } });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (en) { heroVisible = en[0].isIntersecting; })
      .observe(heroCanvas);
  }
  heroCanvas.style.cursor = "pointer";
  heroCanvas.title = "Select · another rank stands watch";
  heroCanvas.addEventListener("click", function () {
    heroIdx = (heroIdx + 1) % heroIds.length;
    var hid = heroIds[heroIdx], hr = RANKS[rankOf(hid)];
    document.getElementById("heroStageLabel").textContent =
      hr.name.toUpperCase() + " · #" + hid + " · " + hr.trials +
      (hr.trials > 1 ? " TRIALS" : " TRIAL");
    if (REDUCED) drawHero(0);
  });
  if (REDUCED) { drawBg(0); drawHero(0); }
  else requestAnimationFrame(heroLoop);

  // ---------- data: pre-launch (no contract) or live Ethereum RPC ----------
  function preLaunchData() {
    // No contract deployed yet: nothing is awake, everything is sealed.
    // Never invent awake sentinels here.
    var badge = document.getElementById("sampleBadge");
    if (badge) badge.textContent = "ETHEREUM · NOT DEPLOYED YET";
  }
  function rpc(method, params) {
    return fetch(cfg.rpcUrl, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: method, params: params }),
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j.error) throw new Error(j.error.message);
      return j.result;
    });
  }
  function ethCall(data) {
    return rpc("eth_call", [{ to: cfg.contractAddress, data: data }, "latest"]);
  }
  function callUint(selector) {
    return ethCall(selector).then(function (hex) { return parseInt(hex, 16); });
  }
  function liveData() {
    var badge = document.getElementById("sampleBadge");
    if (cfg.chainId === 1) badge.textContent = "ETHEREUM MAINNET · LIVE CONTRACT";
    else if (cfg.chainId === 11155111) badge.textContent = "SEPOLIA REHEARSAL · LIVE CONTRACT";
    else badge.style.display = "none";
    var TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
    // Counters come from eth_call (totalMinted = genesisMinted + awakenedCount),
    // never from sample data. Logs (chunked <=5000 blocks) fill owners/awake set.
    var countersP = Promise.all([
      callUint("0xa2309ff8"), // totalMinted()
      callUint("0x153de143"), // genesisMinted()
      callUint("0xf0a133e3"), // awakenedCount()
    ]).then(function (v) {
      liveCounters = { awake: v[0], genesisMinted: v[1], awakened: v[2], archonsLeft: null };
    });
    var logsP = rpc("eth_blockNumber", []).then(function (hex) {
      var latest = parseInt(hex, 16);
      var from = cfg.deployBlock || latest;
      var ranges = [];
      for (var b = from; b <= latest; b += 5000) ranges.push([b, Math.min(b + 4999, latest)]);
      var chain = Promise.resolve();
      ranges.forEach(function (r) {
        chain = chain.then(function () {
          return rpc("eth_getLogs", [{
            address: cfg.contractAddress, topics: [TRANSFER],
            fromBlock: "0x" + r[0].toString(16), toBlock: "0x" + r[1].toString(16),
          }]).then(function (logs) {
            logs.forEach(function (log) {
              var to = "0x" + log.topics[2].slice(26);
              var id = parseInt(log.topics[3], 16);
              if (/^0x0+$/.test(to)) { awake.delete(id); delete owners[id]; }
              else { awake.add(id); owners[id] = to.slice(0, 6) + "…" + to.slice(-4); }
            });
          });
        });
      });
      return chain;
    }).catch(function (e) {
      // Owners may be incomplete; counters still come from eth_call above.
      console.error("chunked log read failed", e);
      // Archons-left via isAwake(uint256) eth_calls as a fallback.
      var left = 0, chain = Promise.resolve();
      for (var id = 6658; id <= 6666; id++) (function (id) {
        chain = chain.then(function () {
          var data = "0xa7c614bd" + id.toString(16).padStart(64, "0");
          return ethCall(data).then(function (hex) { if (parseInt(hex, 16) === 0) left++; });
        });
      })(id);
      return chain.then(function () {
        if (liveCounters) liveCounters.archonsLeft = left;
      }).catch(function () { /* leave archonsLeft from awake set */ });
    });
    return Promise.all([countersP, logsP]).then(function () {
      if (liveCounters && liveCounters.archonsLeft == null) {
        var left = 0;
        for (var id = 6658; id <= 6666; id++) if (!awake.has(id)) left++;
        liveCounters.archonsLeft = left;
      }
    });
  }

  (live ? liveData() : Promise.resolve(preLaunchData()))
    .catch(function (e) {
      // Live contract configured: never show fake sample awake numbers.
      console.error("live data failed; showing 0 counters, no sample fallback", e);
      if (!live) preLaunchData();
    })
    .then(function () { setCounters(); buildBands(); buildHeroWall(); if (REDUCED) drawBg(0); });
})();
