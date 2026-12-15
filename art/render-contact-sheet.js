// Renders art/contact-sheet.png (9 ranks + variants) and sample SVGs. Pure Node, no deps.
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const art = require("./sentinel.js");

// ---- tiny PNG encoder ----
const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePNG(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (1 + w * 4) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0)),
  ]);
}
const hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16), 255];

// ---- 3x5 pixel font (A-Z 0-9 #) ----
const FONT = {
  A:"010101111101101",B:"110101110101110",C:"011100100100011",D:"110101101101110",E:"111100110100111",
  F:"111100110100100",G:"011100101101011",H:"101101111101101",I:"111010010010111",J:"001001001101010",
  K:"101101110101101",L:"100100100100111",M:"101111111101101",N:"101111111111101",O:"010101101101010",
  P:"110101110100100",Q:"010101101110011",R:"110101110101101",S:"011100010001110",T:"111010010010010",
  U:"101101101101111",V:"101101101101010",W:"101101111111101",X:"101101010101101",Y:"101101010010010",
  Z:"111001010100111","0":"111101101101111","1":"010110010010111","2":"110001010100111","3":"110001010001110",
  "4":"101101111001001","5":"111100110001110","6":"011100110101010","7":"111001010010010","8":"010101010101010",
  "9":"010101011001110","#":"101111101111101"," ":"000000000000000","-":"000000111000000","/":"001001010100100",
};

// ---- compose sheet: 6 cols x 3 rows ----
const SAMPLES = [
  1127, 3078, 4510, 5474, 6076, 6413,       // Sentry..Captain trial representatives
  6574, 6640, 6666,                          // Marshal, Praetor, Archon #6666
  900, 3150, 4575, 5550, 6150, 6525,        // variants
  6600, 6650, 6662,                          // high-rank variants
];
const SCALE = 10, CELL = 32 * SCALE, LABEL = 34, PAD = 14, COLS = 6, ROWS = 3;
const W = COLS * CELL + (COLS + 1) * PAD, H = ROWS * (CELL + LABEL) + (ROWS + 1) * PAD + 56;
const img = Buffer.alloc(W * H * 4);
function px(x, y, c) { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; img[i] = c[0]; img[i + 1] = c[1]; img[i + 2] = c[2]; img[i + 3] = 255; }
function fill(x, y, w, h, c) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px(i, j, c); }
function text(str, x, y, scale, c) {
  let cx = x;
  for (const ch of str.toUpperCase()) {
    const g = FONT[ch] || FONT[" "];
    for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++)
      if (g[j * 3 + i] === "1") fill(cx + i * scale, y + j * scale, scale, scale, c);
    cx += 4 * scale;
  }
  return cx - x;
}
fill(0, 0, W, H, hex("#07080b"));
const title = "ZARONT SENTINELS";
text(title, (W - title.length * 4 * 5) / 2, 14, 5, hex("#f5c542"));
const sub = "6666 SEALED - ETHEREUM - SOLVE TO WAKE";
text(sub, (W - sub.length * 4 * 2) / 2, 44, 2, hex("#8a8f9a"));

SAMPLES.forEach((id, idx) => {
  const col = idx % COLS, row = Math.floor(idx / COLS);
  const ox = PAD + col * (CELL + PAD), oy = 56 + PAD + row * (CELL + LABEL + PAD);
  fill(ox - 2, oy - 2, CELL + 4, CELL + 4, hex("#2b2413"));
  for (const [x, y, w, h, c] of art.rects(id)) fill(ox + x * SCALE, oy + y * SCALE, w * SCALE, h * SCALE, hex(c));
  const t = art.traits(id);
  const label = `${t.rank.toUpperCase()} #${id}`;
  text(label, ox + (CELL - label.length * 12) / 2, oy + CELL + 8, 3, hex("#e8e2d0"));
  const sub2 = `${t.armor.toUpperCase()} / ${t.crest.toUpperCase()}`;
  text(sub2, ox + (CELL - sub2.length * 8) / 2, oy + CELL + 26, 2, hex("#8a8f9a"));
});

const out = path.join(__dirname, "contact-sheet.png");
fs.writeFileSync(out, encodePNG(W, H, img));
for (const id of [1127, 6666]) fs.writeFileSync(path.join(__dirname, `sentinel-${id}.svg`), art.svg(id, 512));
console.log("wrote", out, W + "x" + H, "samples:", SAMPLES.join(","));
