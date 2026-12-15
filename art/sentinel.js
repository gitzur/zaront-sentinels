// ZARONT SENTINELS — deterministic 32x32 pixel sentinel renderer.
// UMD: works in Node (preview/contact sheet) and browser (site wall).
// The Solidity renderer in contracts/ZarontSentinels.sol mirrors this geometry.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SentinelArt = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var RANKS = ["Sentry","Watcher","Guard","Warden","Keeper","Captain","Marshal","Praetor","Archon"];
  var COUNTS = [2250,1650,1200,750,450,225,96,36,9];
  var TRIALS = [1,1,2,2,3,3,3,4,4];
  var MAXID = []; (function(){ var a=0; for (var i=0;i<9;i++){ a+=COUNTS[i]; MAXID.push(a);} })();
  function rankIndex(id){ for (var i=0;i<9;i++) if (id<=MAXID[i]) return i; return 8; }

  // Armor palettes per rank: [base, light, dark, trim, armorName]
  var ARMOR = [
    ["#4a4f57","#7d8590","#262a30","#9aa3ad","Iron"],
    ["#3d4654","#64748b","#1c222c","#94a3b8","Graphite"],
    ["#7c5a36","#b08a52","#3e2c18","#d9a45b","Bronze"],
    ["#6f6134","#a3904f","#38301a","#d4af37","Brass"],
    ["#8b93a1","#c7cedb","#454b57","#e5e7eb","Silver"],
    ["#6e3436","#a14a4d","#35181a","#e0b15c","Crimson Steel"],
    ["#4c3a6e","#7b63a8","#241a38","#d4af37","Royal Violet"],
    ["#a88f5f","#e6cf9a","#57482c","#fff2cc","White Gold"],
    ["#26272f","#4a4d59","#050507","#f5c542","Obsidian Gold"]
  ];
  var VISORS = [["#ffc94d","Gold"],["#ff9f1c","Amber"],["#67e8f9","Cyan"],["#f87171","Crimson"],["#c084fc","Violet"],["#f8fafc","White"]];
  var VISOR_DIM = ["#6e5216","#6e4210","#1e4a52","#5c2626","#46285e","#5a6068"];
  var CRESTS = ["Fin","Horns","Crown","Halo","Wings","Plates"];
  var OATHS = [
    "I stood in the dark so the vault would not.",
    "No key was given. The answer was the key.",
    "6,666 seals. One voice woke me.",
    "I do not sleep. I wait.",
    "The trial was the oath. The oath is kept.",
    "Gold is earned in the dark, or not at all.",
    "Zaront sealed me. A solver set me standing.",
    "I guard what the answer proved.",
    "Silence first. Then the visor lights.",
    "Every sentinel wakes exactly once.",
    "The wall remembers every wake.",
    "I was not bought. I was solved.",
    "Stand watch. Ask nothing. Yield less.",
    "The seal broke. The guard remained.",
    "What reasoning opens, loyalty keeps.",
    "First the trial. Then forever."
  ];

  function hash32(n){ var x = (n * 2654435761) >>> 0; x ^= x >>> 13; x = (x * 1274126177) >>> 0; x ^= x >>> 16; return x >>> 0; }

  function traits(tokenId){
    var ri = rankIndex(tokenId), h = hash32(tokenId);
    var visor = (ri === 8) ? 0 : (h % 6);
    var core = (ri >= 7) ? 0 : ((h >>> 3) % 6);
    var crest = (ri === 8) ? 3 : ((h >>> 6) % 6);
    return {
      rankIndex: ri, rank: RANKS[ri], armor: ARMOR[ri][4],
      visor: VISORS[visor][1], visorIdx: visor,
      core: VISORS[core][1], coreIdx: core,
      crest: CRESTS[crest], crestIdx: crest,
      trials: TRIALS[ri], oath: OATHS[(h >>> 9) % 16], hash: h
    };
  }

  // Build rect list [x,y,w,h,color] on a 32x32 grid. Symmetric around x=15.5.
  function rects(tokenId){
    var t = traits(tokenId), pal = ARMOR[t.rankIndex];
    var base = pal[0], light = pal[1], dark = pal[2], trim = pal[3];
    var glow = VISORS[t.visorIdx][0], glowDim = VISOR_DIM[t.visorIdx];
    var core = VISORS[t.coreIdx][0];
    var R = [];
    function r(x,y,w,h,c){ R.push([x,y,w,h,c]); }
    function span(y,x1,x2,c){ R.push([x1,y,x2-x1+1,1,c]); }
    function mir(x,y,w,h,c){ r(x,y,w,h,c); r(32-x-w,y,w,h,c); }

    // --- vault wall background ---
    r(0,0,32,32,"#0a0c10");
    for (var px=7; px<32; px+=8) r(px,0,1,32,"#11141b");
    r(0,10,32,1,"#11141b"); r(0,21,32,1,"#11141b");
    // halo arch ring behind head (dim trim)
    var cx=15.5, cy=14.5, rad=13.2;
    for (var y=0;y<32;y++) for (var x=0;x<32;x++){
      var d = Math.sqrt((x-cx)*(x-cx)+(y-cy)*(y-cy));
      if (Math.abs(d-rad) < 0.55) r(x,y,1,1,"#2b2413");
    }
    // wall rivets
    [[2,2],[29,2],[2,29],[29,29],[2,15],[29,15]].forEach(function(p){ r(p[0],p[1],1,1,"#3a3f4a"); });

    // --- crest (behind helmet) ---
    var ci = t.crestIdx;
    if (ci===0){ // Fin blade
      span(0,15,16,trim); span(1,14,17,trim); span(2,14,17,light); span(3,13,18,dark);
      r(15,1,2,2,glowDim);
    } else if (ci===1){ // Horns
      mir(4,1,2,2,trim); mir(5,3,2,2,light); mir(6,5,2,2,base); mir(7,7,1,3,dark);
    } else if (ci===2){ // Crown spikes
      [8,12,19,23].forEach(function(sx){ r(sx,2,1,3,trim); });
      r(15,1,2,4,trim); r(15,0,2,1,glow);
      span(4,8,23,dark);
    } else if (ci===3){ // Halo ring
      span(0,12,19,trim); span(1,10,11,trim); span(1,20,21,trim);
      span(2,10,11,light); span(2,20,21,light); span(3,12,19,"#8a6d1f");
      r(15,0,2,1,glow);
    } else if (ci===4){ // Side wings
      mir(1,5,3,1,light); mir(2,6,4,1,base); mir(2,7,4,1,base); mir(3,8,4,1,dark); mir(3,9,3,1,dark);
      mir(1,5,1,1,trim);
    } else { // Plates mohawk
      r(13,2,6,1,dark); r(14,1,4,1,light); r(15,0,2,1,trim);
      mir(11,3,2,1,base);
    }

    // --- shoulders / chest ---
    span(25,5,26,dark); span(26,4,27,base); span(27,3,28,base);
    r(2,28,28,4,base);
    mir(2,27,6,5,dark);               // pauldrons
    mir(2,27,6,1,trim);               // pauldron trim line
    mir(3,29,4,1,light);
    span(26,11,20,light); span(27,10,21,base); // chest plate
    r(10,28,12,4,dark);
    // core diamond
    r(15,26,2,1,core); span(27,14,17,core); r(15,28,2,1,core);
    r(15,27,1,1,"#ffffff");
    // rank pips
    var pips = t.rankIndex+1, startX = 16 - pips;
    for (var i=0;i<pips;i++) r(startX + i*2, 30, 1, 1, trim);
    r(13,23,6,2,"#101216"); // neck shadow

    // --- ear pods ---
    mir(5,12,2,5,dark); mir(5,12,2,1,trim); mir(5,14,1,1,core);

    // --- helmet shell (stepped dome + jaw) ---
    var head = [[3,12,19],[4,10,21],[5,9,22],[6,8,23],[7,7,24],[8,7,24],[9,7,24],[10,7,24],
                [11,7,24],[12,7,24],[13,7,24],[14,7,24],[15,7,24],[16,7,24],[17,7,24],
                [18,8,23],[19,9,22],[20,10,21],[21,12,19],[22,13,18]];
    head.forEach(function(row){ span(row[0],row[1],row[2],"#050607"); });
    head.forEach(function(row){ if (row[2]-row[1]>2) span(row[0],row[1]+1,row[2]-1,base); });
    // dome shading: light left, dark right, top highlight arc
    r(8,7,2,11,light); r(22,7,2,11,dark);
    span(4,12,17,light); span(5,10,13,light);
    span(6,20,22,dark);
    // helmet panel seams + rivets
    r(10,6,1,4,dark); r(21,6,1,4,dark);
    mir(8,8,1,1,trim); mir(8,17,1,1,trim);

    // --- face plate ---
    r(10,8,12,13, t.rankIndex===8 ? "#1e2028" : "#14171d");
    span(8,10,21,dark);
    // brow ridge
    r(9,9,14,2,light); r(9,10,14,1,base);
    r(15,9,2,2,trim); r(15,9,2,1,glow); // brow gem
    // visor band + eyes
    r(9,11,14,4,"#04050a");
    span(11,9,22,"#1d212b");
    var eye = (t.hash >>> 12) % 4;
    if (t.rankIndex===8) eye = 3;
    if (eye===0){ // slits
      mir(11,12,4,1,glow); mir(11,13,4,1,glowDim);
    } else if (eye===1){ // round optics
      mir(12,12,2,2,glow); mir(12,12,1,1,"#ffffff"); mir(11,13,1,1,glowDim); mir(14,13,1,1,glowDim);
    } else if (eye===2){ // angular
      mir(11,13,2,1,glow); mir(13,12,2,1,glow); mir(11,14,4,1,glowDim);
    } else { // triple / archon gaze
      mir(11,12,4,1,glow); mir(12,13,2,1,glow); r(15,12,2,2,glow); r(15,12,2,1,"#ffffff");
    }
    // nose guard (short, wide) + jaw plate
    r(14,14,4,2,light); r(15,14,2,3,trim);
    span(18,11,20,dark); span(18,12,19,base);
    // cheek guards + vents
    mir(8,15,3,5,base); mir(8,15,3,1,light);
    mir(9,17,2,1,"#0c0e12"); mir(9,18,2,1,"#0c0e12");
    // mouth grille
    r(12,19,8,2,"#04050a"); span(19,12,19,"#04050a");
    for (var gx=13; gx<20; gx+=2) r(gx,19,1,2,light);
    span(21,13,18,trim); // chin trim
    if (t.rankIndex>=7){ mir(7,9,1,8,trim); span(6,10,21,trim); mir(8,20,2,1,trim); }
    // deterministic scratches / wear
    var h = t.hash;
    for (var s=0;s<5;s++){
      var sx = 8 + ((h >>> (s*4)) % 16), sy = 6 + ((h >>> (s*4+2)) % 15);
      if (sy<11 || sy>14) r(sx,sy,1,1, (s%2? dark : light));
    }
    return R;
  }

  function svg(tokenId, size){
    var parts = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="'+(size||512)+'" height="'+(size||512)+'" shape-rendering="crispEdges">'];
    rects(tokenId).forEach(function(a){
      parts.push('<rect x="'+a[0]+'" y="'+a[1]+'" width="'+a[2]+'" height="'+a[3]+'" fill="'+a[4]+'"/>');
    });
    parts.push("</svg>");
    return parts.join("");
  }

  return { rects: rects, svg: svg, traits: traits, RANKS: RANKS };
});
