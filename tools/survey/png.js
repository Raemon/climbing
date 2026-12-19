// png.js — an image as RGB bytes, written as a PNG; a small bitmap font for labels. No dependencies.
'use strict';
const zlib = require('zlib');

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0); out.write(type, 4, 'ascii'); data.copy(out, 8);
  out.writeUInt32BE(zlib.crc32(out.subarray(4, 8 + data.length)) >>> 0, 8 + data.length);
  return out;
}
// rgb: Uint8Array of w * h * 3
function encode(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1); }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}

class Image {
  constructor(w, h, fill) {
    this.w = w; this.h = h; this.rgb = new Uint8Array(w * h * 3);
    if (fill) for (let i = 0; i < w * h; i++) { this.rgb[i * 3] = fill[0]; this.rgb[i * 3 + 1] = fill[1]; this.rgb[i * 3 + 2] = fill[2]; }
  }
  set(x, y, c, a) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3, k = a === undefined ? 1 : a, d = this.rgb;
    d[i] = d[i] * (1 - k) + c[0] * k; d[i + 1] = d[i + 1] * (1 - k) + c[1] * k; d[i + 2] = d[i + 2] * (1 - k) + c[2] * k;
  }
  rect(x0, y0, x1, y1, c, a) { for (let y = Math.max(0, y0 | 0); y < Math.min(this.h, y1); y++) for (let x = Math.max(0, x0 | 0); x < Math.min(this.w, x1); x++) this.set(x, y, c, a); }
  // a line t pixels thick
  line(x0, y0, x1, y1, c, t, a) {
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) || 1, r = ((t || 1) - 1) / 2;
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
      for (let b = Math.round(y - r); b <= Math.round(y + r); b++) for (let q = Math.round(x - r); q <= Math.round(x + r); q++) this.set(q, b, c, a);
    }
  }
  disc(cx, cy, r, c, a) { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) this.set(x, y, c, a); }
  // text in the 5x7 font, s times as big; on a backing of bg where given
  text(x, y, str, c, s, bg) {
    s = s || 1; str = String(str).toUpperCase();
    if (bg) this.rect(x - s, y - s, x + str.length * 6 * s, y + 8 * s, bg, 0.8);
    for (let k = 0; k < str.length; k++) {
      const g = FONT[str[k]] || FONT['?'];
      for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) if (g[r] & (16 >> q)) this.rect(x + (k * 6 + q) * s, y + r * s, x + (k * 6 + q + 1) * s, y + (r + 1) * s, c);
    }
    return x + str.length * 6 * s;
  }
  // another image put in at (x, y)
  paste(im, x, y) {
    for (let b = 0; b < im.h; b++) {
      if (y + b < 0 || y + b >= this.h) continue;
      const w = Math.min(im.w, this.w - x);
      if (w > 0) this.rgb.set(im.rgb.subarray(b * im.w * 3, (b * im.w + w) * 3), ((y + b) * this.w + x) * 3);
    }
  }
  png() { return encode(this.w, this.h, this.rgb); }
  // as bytes another process can take back in without reading a PNG: width, height, then the pixels
  raw() { const b = Buffer.alloc(8 + this.rgb.length); b.writeUInt32LE(this.w, 0); b.writeUInt32LE(this.h, 4); Buffer.from(this.rgb.buffer, this.rgb.byteOffset, this.rgb.length).copy(b, 8); return b; }
  static fromRaw(b) { const im = new Image(b.readUInt32LE(0), b.readUInt32LE(4)); im.rgb.set(b.subarray(8)); return im; }
}

// 5 x 7, a row to a number (bit 16 is the left column)
const F = (s) => s.split(' ').map((r) => parseInt(r, 2));
const FONT = {
  ' ': F('0 0 0 0 0 0 0'), '?': F('01110 10001 00001 00110 00100 00000 00100'),
  0: F('01110 10001 10011 10101 11001 10001 01110'), 1: F('00100 01100 00100 00100 00100 00100 01110'), 2: F('01110 10001 00001 00110 01000 10000 11111'),
  3: F('11110 00001 00001 01110 00001 00001 11110'), 4: F('00010 00110 01010 10010 11111 00010 00010'), 5: F('11111 10000 11110 00001 00001 10001 01110'),
  6: F('00110 01000 10000 11110 10001 10001 01110'), 7: F('11111 00001 00010 00100 01000 01000 01000'), 8: F('01110 10001 10001 01110 10001 10001 01110'),
  9: F('01110 10001 10001 01111 00001 00010 01100'),
  A: F('01110 10001 10001 11111 10001 10001 10001'), B: F('11110 10001 10001 11110 10001 10001 11110'), C: F('01110 10001 10000 10000 10000 10001 01110'),
  D: F('11110 10001 10001 10001 10001 10001 11110'), E: F('11111 10000 10000 11110 10000 10000 11111'), F: F('11111 10000 10000 11110 10000 10000 10000'),
  G: F('01110 10001 10000 10111 10001 10001 01111'), H: F('10001 10001 10001 11111 10001 10001 10001'), I: F('01110 00100 00100 00100 00100 00100 01110'),
  J: F('00111 00010 00010 00010 00010 10010 01100'), K: F('10001 10010 10100 11000 10100 10010 10001'), L: F('10000 10000 10000 10000 10000 10000 11111'),
  M: F('10001 11011 10101 10101 10001 10001 10001'), N: F('10001 11001 10101 10011 10001 10001 10001'), O: F('01110 10001 10001 10001 10001 10001 01110'),
  P: F('11110 10001 10001 11110 10000 10000 10000'), Q: F('01110 10001 10001 10001 10101 10010 01101'), R: F('11110 10001 10001 11110 10100 10010 10001'),
  S: F('01111 10000 10000 01110 00001 00001 11110'), T: F('11111 00100 00100 00100 00100 00100 00100'), U: F('10001 10001 10001 10001 10001 10001 01110'),
  V: F('10001 10001 10001 10001 10001 01010 00100'), W: F('10001 10001 10001 10101 10101 11011 10001'), X: F('10001 10001 01010 00100 01010 10001 10001'),
  Y: F('10001 10001 01010 00100 00100 00100 00100'), Z: F('11111 00001 00010 00100 01000 10000 11111'),
  '.': F('0 0 0 0 0 01100 01100'), ',': F('0 0 0 0 01100 00100 01000'), ':': F('0 01100 01100 0 01100 01100 0'), '-': F('0 0 0 11111 0 0 0'),
  '+': F('0 00100 00100 11111 00100 00100 0'), '/': F('00001 00001 00010 00100 01000 10000 10000'), '%': F('11001 11010 00010 00100 01000 01011 10011'),
  '(': F('00010 00100 01000 01000 01000 00100 00010'), ')': F('01000 00100 00010 00010 00010 00100 01000'), '=': F('0 0 11111 0 11111 0 0'),
  '#': F('01010 01010 11111 01010 11111 01010 01010'), '<': F('00010 00100 01000 10000 01000 00100 00010'), '>': F('01000 00100 00010 00001 00010 00100 01000'),
  "'": F('00100 00100 01000 0 0 0 0'), '!': F('00100 00100 00100 00100 00100 00000 00100'), '_': F('0 0 0 0 0 0 11111'), '*': F('0 10101 01110 11111 01110 10101 0'),
  '~': F('0 0 01000 10101 00010 0 0'), '|': F('00100 00100 00100 00100 00100 00100 00100'),
};

module.exports = { Image, encode };
