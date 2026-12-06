// noise.js — seeded gradient noise in two and three dimensions, the 2D kind with its derivatives. Pure.
(function (root) {
  'use strict';
  const PA = root.PA;

  const G2 = new Float64Array([1, 0, -1, 0, 0, 1, 0, -1, 0.7071, 0.7071, -0.7071, 0.7071, 0.7071, -0.7071, -0.7071, -0.7071]);
  const G3 = new Float64Array([1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1]);

  class Noise {
    constructor(seed) {
      const r = new PA.RNG(seed), p = new Uint8Array(256);
      for (let i = 0; i < 256; i++) p[i] = i;
      for (let i = 255; i > 0; i--) { const j = Math.floor(r.next() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
      this.p = new Uint8Array(512);
      for (let i = 0; i < 512; i++) this.p[i] = p[i & 255];
      this.d = new Float64Array(3);
    }

    // value in about [-1, 1]
    n2(x, y) {
      const P = this.p, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, X = ix & 255, Y = iy & 255;
      const a = (P[X + P[Y]] & 7) * 2, b = (P[X + 1 + P[Y]] & 7) * 2, c = (P[X + P[Y + 1]] & 7) * 2, d = (P[X + 1 + P[Y + 1]] & 7) * 2;
      const va = G2[a] * fx + G2[a + 1] * fy, vb = G2[b] * (fx - 1) + G2[b + 1] * fy;
      const vc = G2[c] * fx + G2[c + 1] * (fy - 1), vd = G2[d] * (fx - 1) + G2[d + 1] * (fy - 1);
      const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
      return (va + (vb - va) * u + (vc - va) * v + (va - vb - vc + vd) * u * v) * 1.4;
    }

    // value and its derivatives, written into this.d: [v, dv/dx, dv/dy]
    n2d(x, y) {
      const P = this.p, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, X = ix & 255, Y = iy & 255;
      const a = (P[X + P[Y]] & 7) * 2, b = (P[X + 1 + P[Y]] & 7) * 2, c = (P[X + P[Y + 1]] & 7) * 2, d = (P[X + 1 + P[Y + 1]] & 7) * 2;
      const gax = G2[a], gay = G2[a + 1], gbx = G2[b], gby = G2[b + 1], gcx = G2[c], gcy = G2[c + 1], gdx = G2[d], gdy = G2[d + 1];
      const va = gax * fx + gay * fy, vb = gbx * (fx - 1) + gby * fy, vc = gcx * fx + gcy * (fy - 1), vd = gdx * (fx - 1) + gdy * (fy - 1);
      const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
      const du = 30 * fx * fx * (fx - 1) * (fx - 1), dv = 30 * fy * fy * (fy - 1) * (fy - 1);
      const k = va - vb - vc + vd, o = this.d;
      o[0] = (va + (vb - va) * u + (vc - va) * v + k * u * v) * 1.4;
      o[1] = (gax + (gbx - gax) * u + (gcx - gax) * v + (gax - gbx - gcx + gdx) * u * v + du * (vb - va + k * v)) * 1.4;
      o[2] = (gay + (gby - gay) * u + (gcy - gay) * v + (gay - gby - gcy + gdy) * u * v + dv * (vc - va + k * u)) * 1.4;
      return o;
    }

    n3(x, y, z) {
      const P = this.p, ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
      const fx = x - ix, fy = y - iy, fz = z - iz, X = ix & 255, Y = iy & 255, Z = iz & 255;
      const A = P[X] + Y, AA = P[A] + Z, AB = P[A + 1] + Z, B = P[X + 1] + Y, BA = P[B] + Z, BB = P[B + 1] + Z;
      const g = (h, x, y, z) => { const i = (h % 12) * 3; return G3[i] * x + G3[i + 1] * y + G3[i + 2] * z; };
      const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
      const x1 = g(P[AA], fx, fy, fz), x2 = g(P[BA], fx - 1, fy, fz), x3 = g(P[AB], fx, fy - 1, fz), x4 = g(P[BB], fx - 1, fy - 1, fz);
      const x5 = g(P[AA + 1], fx, fy, fz - 1), x6 = g(P[BA + 1], fx - 1, fy, fz - 1), x7 = g(P[AB + 1], fx, fy - 1, fz - 1), x8 = g(P[BB + 1], fx - 1, fy - 1, fz - 1);
      const y1 = x1 + (x2 - x1) * u, y2 = x3 + (x4 - x3) * u, y3 = x5 + (x6 - x5) * u, y4 = x7 + (x8 - x7) * u;
      const z1 = y1 + (y2 - y1) * v, z2 = y3 + (y4 - y3) * v;
      return (z1 + (z2 - z1) * w) * 1.1;
    }

    fbm2(x, y, oct) {
      let s = 0, a = 1, t = 0;
      for (let i = 0; i < oct; i++) { s += a * this.n2(x, y); t += a; x = x * 2.03 + 17.3; y = y * 2.03 - 9.1; a *= 0.5; }
      return s / t;
    }

    // sharp crests, soft troughs: 0..1
    ridged2(x, y, oct) {
      let s = 0, a = 1, t = 0, w = 1;
      for (let i = 0; i < oct; i++) {
        let n = 1 - Math.abs(this.n2(x, y)); n *= n;
        s += a * n * w; t += a; w = Math.min(1, n * 1.6);
        x = x * 2.07 + 31.7; y = y * 2.07 + 5.3; a *= 0.5;
      }
      return s / t;
    }
  }

  PA.Noise = Noise;
})(typeof globalThis !== 'undefined' ? globalThis : this);
