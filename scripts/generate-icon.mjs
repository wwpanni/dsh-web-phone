import fs from 'node:fs';
import zlib from 'node:zlib';

const SIZE = 1024;
const CORNER = 224;
const OUTPUT = new URL('../assets/icon.png', import.meta.url);

const pixels = Buffer.alloc(SIZE * SIZE * 4);

function put(x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
  const i = (y * SIZE + x) * 4;
  if (a === 255) {
    pixels[i] = r;
    pixels[i + 1] = g;
    pixels[i + 2] = b;
    pixels[i + 3] = 255;
    return;
  }
  const na = a / 255;
  pixels[i] = Math.round(pixels[i] * (1 - na) + r * na);
  pixels[i + 1] = Math.round(pixels[i + 1] * (1 - na) + g * na);
  pixels[i + 2] = Math.round(pixels[i + 2] * (1 - na) + b * na);
  pixels[i + 3] = Math.max(pixels[i + 3], a);
}

function insideRoundedRect(x, y, left, top, width, height, radius) {
  const cx = left + width / 2;
  const cy = top + height / 2;
  const dx = Math.max(Math.abs(x - cx) - (width / 2 - radius), 0);
  const dy = Math.max(Math.abs(y - cy) - (height / 2 - radius), 0);
  return dx * dx + dy * dy <= radius * radius;
}

function fillRoundedRect(left, top, width, height, radius, r, g, b, a = 255) {
  for (let y = Math.floor(top); y < Math.ceil(top + height); y += 1) {
    for (let x = Math.floor(left); x < Math.ceil(left + width); x += 1) {
      if (insideRoundedRect(x, y, left, top, width, height, radius)) {
        put(x, y, r, g, b, a);
      }
    }
  }
}

const FONT = {
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
};

function drawGlyph(char, left, top, scale) {
  const rows = FONT[char];
  for (let gy = 0; gy < rows.length; gy += 1) {
    for (let gx = 0; gx < rows[gy].length; gx += 1) {
      if (rows[gy][gx] !== '1') continue;
      fillRoundedRect(left + gx * scale, top + gy * scale, scale, scale, scale * 0.18, 255, 255, 255);
    }
  }
}

// Background: indigo-to-blue gradient with a soft highlight.
for (let y = 0; y < SIZE; y += 1) {
  const t = y / (SIZE - 1);
  for (let x = 0; x < SIZE; x += 1) {
    const distance = Math.hypot(x - 330, y - 250) / 760;
    const glow = Math.max(0, 1 - distance) * 36;
    const r = Math.round(79 + (30 - 79) * t + glow);
    const g = Math.round(70 + (58 - 70) * t + glow);
    const b = Math.round(229 + (138 - 229) * t + glow);
    const a = insideRoundedRect(x, y, 0, 0, SIZE, SIZE, CORNER) ? 255 : 0;
    put(x, y, r, g, b, a);
  }
}

// Large DSH wordmark.
const scale = 22;
const gap = 20;
const glyphWidth = 5 * scale;
const textWidth = glyphWidth * 3 + gap * 2;
let x = (SIZE - textWidth) / 2;
for (const char of ['D', 'S', 'H']) {
  drawGlyph(char, x, 412, scale);
  x += glyphWidth + gap;
}

// Browser address-bar hint, echoing the WebView purpose of the app.
fillRoundedRect(325, 620, 374, 26, 13, 255, 255, 255, 235);
for (let i = 0; i < 3; i += 1) {
  const cx = 350 + i * 26;
  for (let y = 626; y <= 640; y += 1) {
    for (let px = cx - 6; px <= cx + 6; px += 1) {
      if (Math.hypot(px - cx, y - 633) <= 6) put(px, y, 79, 70, 229);
    }
  }
}

// --- Minimal PNG encoder (RGBA, filter 0) ---
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

const stride = SIZE * 4;
const raw = Buffer.alloc((stride + 1) * SIZE);
for (let y = 0; y < SIZE; y += 1) {
  raw[y * (stride + 1)] = 0;
  pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

fs.mkdirSync(new URL('../assets/', import.meta.url), { recursive: true });
fs.writeFileSync(
  OUTPUT,
  Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]),
);
console.log(`Wrote ${OUTPUT.pathname}`);
