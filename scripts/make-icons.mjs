// Draws the app icon (a khata page: rule lines, red margin, one highlighter stripe) as PNGs.
// Run: node scripts/make-icons.mjs  → public/icon-192.png, public/icon-512.png, public/icon-maskable-512.png
import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const INK = hex("#1D2B4F");
const PAPER = hex("#F4F7F6");
const RULE = hex("#C9D8E2");
const MARGIN = hex("#C2362F");
const MARKER = hex("#FFE45C");

function draw(size, safe) {
  // `safe` = fraction of the canvas the artwork may use (maskable icons get cropped to a circle).
  const px = Buffer.alloc(size * size * 3);
  const set = (x, y, c) => {
    const i = (y * size + x) * 3;
    px[i] = c[0];
    px[i + 1] = c[1];
    px[i + 2] = c[2];
  };
  const inset = Math.round((size * (1 - safe)) / 2);
  const s = size - inset * 2; // artwork square
  const at = (f) => inset + Math.round(f * s);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let c = INK;
      // the page
      const px0 = at(0.16),
        px1 = at(0.84),
        py0 = at(0.12),
        py1 = at(0.88);
      if (x >= px0 && x < px1 && y >= py0 && y < py1) {
        c = PAPER;
        const line = Math.max(2, Math.round(s * 0.018));
        for (const f of [0.3, 0.44, 0.58, 0.72]) if (y >= at(f) && y < at(f) + line) c = RULE;
        // highlighter on the middle line's amount
        if (y >= at(0.505) && y < at(0.575) && x >= at(0.46) && x < at(0.76)) c = MARKER;
        // red margin
        if (x >= at(0.3) && x < at(0.3) + Math.max(2, Math.round(s * 0.022))) c = MARGIN;
      }
      set(x, y, c);
    }
  return png(size, px);
}

function png(size, rgb) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    rgb.copy(raw, y * (size * 3 + 1) + 1, y * size * 3, (y + 1) * size * 3);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

mkdirSync("public", { recursive: true });
writeFileSync("public/icon-192.png", draw(192, 1));
writeFileSync("public/icon-512.png", draw(512, 1));
writeFileSync("public/icon-maskable-512.png", draw(512, 0.8));
console.log("wrote public/icon-192.png, icon-512.png, icon-maskable-512.png");
