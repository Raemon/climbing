// core.js — math, rng, springs. Pure (runs in Node and the browser).
(function (root) {
  'use strict';
  const PA = root.PA = root.PA || {};

  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
  const angDiff = (a, b) => {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  };
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashInt(a, b) {
    let h = (a | 0) ^ 0x9e3779b9;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = (h + (b | 0)) | 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return (h ^ (h >>> 16)) >>> 0;
  }
  // the n-th draw of the hash h, 0..1
  const hash01 = (h, n) => (hashInt(h, n) >>> 0) / 4294967296;
  // one number for the cell (i, j) of a grid, to key a Map by
  const cellKey = (i, j) => (i + 32768) * 65536 + (j + 32768);
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  class RNG {
    constructor(seed) { this.seed = seed >>> 0; this.f = mulberry32(this.seed); }
    next() { return this.f(); }
    range(a, b) { return a + (b - a) * this.f(); }
    int(a, b) { return Math.floor(a + (b - a + 1) * this.f()); }
    chance(p) { return this.f() < p; }
    sign() { return this.f() < 0.5 ? -1 : 1; }
    pick(arr) { return arr[Math.floor(this.f() * arr.length)]; }
    // items: [[value, weight], ...]
    weighted(items) {
      let sum = 0;
      for (const it of items) sum += Math.max(0, it[1]);
      let r = this.f() * sum;
      for (const it of items) { r -= Math.max(0, it[1]); if (r <= 0) return it[0]; }
      return items[items.length - 1][0];
    }
    fork(label) { return new RNG(hashInt(this.seed, typeof label === 'string' ? hashStr(label) : label)); }
  }

  // Unconditionally stable implicit spring. s = {x, v}
  function spring(s, target, omega, zeta, dt) {
    const f = 1 + 2 * dt * zeta * omega;
    const oo = omega * omega, hoo = dt * oo, hhoo = dt * hoo;
    const detInv = 1 / (f + hhoo);
    const x = (f * s.x + dt * s.v + hhoo * target) * detInv;
    const v = (s.v + hoo * (target - s.x)) * detInv;
    s.x = x; s.v = v;
    return x;
  }

  // cheap smooth 1D noise for wobble (deterministic)
  function noise1(x) {
    const i = Math.floor(x), f = x - i;
    const a = (hashInt(i, 7) & 0xffff) / 65535, b = (hashInt(i + 1, 7) & 0xffff) / 65535;
    const u = f * f * (3 - 2 * f);
    return (a + (b - a) * u) * 2 - 1;
  }

  Object.assign(PA, { clamp, lerp, smoothstep, damp, angDiff, easeOutCubic, easeInOut, RNG, hashInt, hash01, cellKey, hashStr, spring, noise1 });
})(typeof globalThis !== 'undefined' ? globalThis : this);
