// Generates docs/icons/icon-192.png and icon-512.png with zero dependencies
// (raw RGBA raster -> zlib deflate -> PNG chunks). Run: node tools/gen-icons.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'icons');
const BG = [0xf5, 0xf2, 0xea, 255], TILE = [0xe3, 0xdd, 0xcc, 255], ACC = [0xc2, 0x41, 0x0c, 255];
const PATH = new Set([0, 4, 8]); // diagonal "traced" word

function makeIcon(size) {
  const px = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i++) { px[i * 4] = BG[0]; px[i * 4 + 1] = BG[1]; px[i * 4 + 2] = BG[2]; px[i * 4 + 3] = 255; }
  const set = (x, y, c) => { const i = (y * size + x) * 4; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255; };
  const area = size * 0.6, start = (size - area) / 2, gap = area * 0.08, cell = (area - gap * 2) / 3, rad = cell * 0.22;
  for (let n = 0; n < 9; n++) {
    const x0 = start + (n % 3) * (cell + gap), y0 = start + Math.floor(n / 3) * (cell + gap);
    for (let y = Math.floor(y0); y < y0 + cell; y++) for (let x = Math.floor(x0); x < x0 + cell; x++) {
      const dx = Math.max(x0 + rad - x, 0, x - (x0 + cell - rad)), dy = Math.max(y0 + rad - y, 0, y - (y0 + cell - rad));
      if (Math.hypot(dx, dy) <= rad) set(x, y, PATH.has(n) ? ACC : TILE);
    }
  }
  return px;
}
// --- PNG encoding ---------------------------------------------------------
function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function encodePng(size, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  // raw scanlines, each prefixed by filter byte 0
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

for (const size of [192, 512]) {
  const png = encodePng(size, makeIcon(size));
  const file = join(outDir, `icon-${size}.png`);
  writeFileSync(file, png);
  console.log('wrote', file, png.length, 'bytes');
}
