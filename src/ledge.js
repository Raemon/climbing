// ledge.js — the title's ledge (selection.js outcrop): the rock the climber stands on, a signed distance of slabs and
// pebbles meshed by surface nets, its stone's colours, and the grass along its lips, as plain arrays. Kept apart from
// three.js and the page, so that a worker can make it (from the page's generator text, as the tiles are made: game.js
// portrait) while the title is drawn; and made the same, to the bit, wherever it is made.
(function (root) {
  'use strict';
  const PA = root.PA;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const STEP = 0.21;

  // Surface nets over f in a box at a step: a vertex in every cell the surface crosses, pulled onto the surface, and a
  // quad across every grid edge it crosses. Far from the surface a coarse sample stands in for the fine ones.
  function polygonize(f, lo, hi, step) {
    const n = [0, 1, 2].map((a) => Math.ceil((hi[a] - lo[a]) / step) + 1);
    const [nx, ny, nz] = n,
      C = 4,
      cs = step * C;
    const cn = n.map((m) => Math.ceil((m - 1) / C) + 1);
    const coarse = new Float32Array(cn[0] * cn[1] * cn[2]);
    for (let k = 0; k < cn[2]; k++)
      for (let j = 0; j < cn[1]; j++)
        for (let i = 0; i < cn[0]; i++) coarse[i + cn[0] * (j + cn[1] * k)] = f(lo[0] + i * cs, lo[1] + j * cs, lo[2] + k * cs);
    const val = new Float32Array(nx * ny * nz),
      band = cs * 1.8;
    for (let k = 0; k < nz; k++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const c = coarse[Math.round(i / C) + cn[0] * (Math.round(j / C) + cn[1] * Math.round(k / C))];
          val[i + nx * (j + ny * k)] = Math.abs(c) > band ? c : f(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step);
        }
    const at = (i, j, k) => val[i + nx * (j + ny * k)];
    const cell = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
    const ci = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
    const P = [];
    const corners = [
      [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
    ];
    const edges = [
      [0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    const v = new Float32Array(8);
    for (let k = 0; k < nz - 1; k++)
      for (let j = 0; j < ny - 1; j++)
        for (let i = 0; i < nx - 1; i++) {
          let neg = 0;
          for (let c = 0; c < 8; c++) {
            v[c] = at(i + corners[c][0], j + corners[c][1], k + corners[c][2]);
            if (v[c] < 0) neg++;
          }
          if (neg === 0 || neg === 8) continue;
          let sx = 0,
            sy = 0,
            sz = 0,
            m = 0;
          for (const [a, b] of edges) {
            if (v[a] < 0 === v[b] < 0) continue;
            const t = v[a] / (v[a] - v[b]);
            sx += corners[a][0] + t * (corners[b][0] - corners[a][0]);
            sy += corners[a][1] + t * (corners[b][1] - corners[a][1]);
            sz += corners[a][2] + t * (corners[b][2] - corners[a][2]);
            m++;
          }
          cell[ci(i, j, k)] = P.length / 3;
          P.push(lo[0] + (i + sx / m) * step, lo[1] + (j + sy / m) * step, lo[2] + (k + sz / m) * step);
        }
    // onto the surface: a Newton step along the gradient (forward differences: four samples a vertex)
    const e = step * 0.25;
    for (let q = 0; q < P.length; q += 3) {
      const x = P[q],
        y = P[q + 1],
        z = P[q + 2],
        d = f(x, y, z);
      const gx = (f(x + e, y, z) - d) / e,
        gy = (f(x, y + e, z) - d) / e,
        gz = (f(x, y, z + e) - d) / e;
      const gl = gx * gx + gy * gy + gz * gz;
      if (gl < 1e-9) continue;
      const k = clamp(d / gl, -step / Math.sqrt(gl), step / Math.sqrt(gl));
      P[q] -= k * gx;
      P[q + 1] -= k * gy;
      P[q + 2] -= k * gz;
    }
    const I = [];
    const quad = (a, b, c, d, flip) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      if (flip) I.push(a, c, b, a, d, c);
      else I.push(a, b, c, a, c, d);
    };
    for (let k = 1; k < nz - 1; k++)
      for (let j = 1; j < ny - 1; j++)
        for (let i = 1; i < nx - 1; i++) {
          const v0 = at(i, j, k);
          if (i < nx - 1 && v0 < 0 !== at(i + 1, j, k) < 0) quad(cell[ci(i, j - 1, k - 1)], cell[ci(i, j, k - 1)], cell[ci(i, j, k)], cell[ci(i, j - 1, k)], v0 >= 0);
          if (j < ny - 1 && v0 < 0 !== at(i, j + 1, k) < 0) quad(cell[ci(i - 1, j, k - 1)], cell[ci(i - 1, j, k)], cell[ci(i, j, k)], cell[ci(i, j, k - 1)], v0 >= 0);
          if (k < nz - 1 && v0 < 0 !== at(i, j, k + 1) < 0) quad(cell[ci(i - 1, j - 1, k)], cell[ci(i, j - 1, k)], cell[ci(i, j, k)], cell[ci(i - 1, j, k)], v0 >= 0);
        }
    return { P, I };
  }


  const vnoise = (x, y, z) => {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      zi = Math.floor(z);
    const fx = x - xi,
      fy = y - yi,
      fz = z - zi;
    const u = fx * fx * (3 - 2 * fx),
      v = fy * fy * (3 - 2 * fy),
      w = fz * fz * (3 - 2 * fz);
    const H = PA.hashInt,
      a = H(xi, yi),
      b = H(xi + 1, yi),
      c = H(xi, yi + 1),
      d = H(xi + 1, yi + 1),
      z1 = zi + 1;
    const h = (q, k) => (H(q, k) & 0xffff) / 65535;
    const l = (p, q, t) => p + (q - p) * t;
    return l(l(l(h(a, zi), h(b, zi), u), l(h(c, zi), h(d, zi), u), v), l(l(h(a, z1), h(b, z1), u), l(h(c, z1), h(d, z1), u), v), w) * 2 - 1;
  };
  const fbm = (x, y, z) => 0.55 * vnoise(x, y, z) + 0.28 * vnoise(x * 2.1 + 5, y * 2.1, z * 2.1) + 0.17 * vnoise(x * 4.3, y * 4.3 + 9, z * 4.3);

  // (three.js's colour, as far as the ledge asks of it: a hex or an sRGB triple taken into linear light, scaled, mixed;
  // the same sums in the same order, so a worker without three.js makes the same colours: three's own Color is used
  // where three is there)
  const toLinear = (c) => (c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4));
  class Color {
    constructor(hex) { this.r = 1; this.g = 1; this.b = 1; if (hex !== undefined) this.set(hex); }
    set(hex) { hex = Math.floor(hex); this.r = toLinear(((hex >> 16) & 255) / 255); this.g = toLinear(((hex >> 8) & 255) / 255); this.b = toLinear((hex & 255) / 255); return this; }
    setRGB(r, g, b) { this.r = toLinear(r); this.g = toLinear(g); this.b = toLinear(b); return this; }
    multiplyScalar(s) { this.r *= s; this.g *= s; this.b *= s; return this; }
    lerp(c, a) { this.r += (c.r - this.r) * a; this.g += (c.g - this.g) * a; this.b += (c.b - this.b) * a; return this; }
  }

  // The ledge (or, step, the block one climber stands a boot on): { pos, col, index } of the rock, and of the grass
  // { gp, gc, gi } (not on the step). Color: three's own, or the one above.
  function rock(step, Color) {
    const rng = new PA.RNG(241),
      rnd = (a, b) => rng.range(a, b);
    // [x, z, top, half-width, half-depth, colour, grass]
    const slabs = step
      ? [[-0.217, -0.31, STEP, 0.227, 0.295, 0x877766, false]]
      : [
          [0, 0, 0, 0.86, 0.61, 0x817566, false], [0.96, -0.16, -0.07, 0.56, 0.48, 0x5e5a53, true], [0.77, 0.39, -0.025, 0.59, 0.34, 0x817263, true],
          [-0.55, 0.17, -0.17, 0.47, 0.56, 0x726356, true], [-0.92, -0.07, -0.39, 0.58, 0.66, 0x58504a, true], [2, 0, -0.14, 1.38, 0.76, 0x686257, true],
        ];
    const stones = [];
    if (!step)
      for (let i = 0; i < 26; i++) {
        const x = rnd(-0.64, 0.64),
          z = rnd(-0.3, 0.31),
          r = rnd(0.012, 0.05);
        if (Math.abs(x) > 0.34 || Math.abs(z) > 0.24) stones.push([x, r * 0.35, z, r * rnd(0.9, 1.4), r * 0.55, r]);
      }
    // (each pebble with its shortest and longest radius, for the bound below, in one array)
    const S = Float64Array.from(stones.flatMap((st) => [...st, Math.min(st[3], st[4], st[5]), Math.max(st[3], st[4], st[5])]));
    const depth = step ? 0.3 : 1.7;
    // (a slab or pebble whose least possible distance here, its noise at its bounds, fbm being within [-1, 1], is no
    // nearer than one already found cannot be the nearest, and is not worked out: the field is the same to the bit,
    // and the ledge is made in a fraction of the time)
    const slab = (x, y, z, cx, cz, top, w, dd) => {
      const ax = (x - cx) / w,
        az = (z - cz) / dd;
      // an outline broken by the rock's own grain, wider toward the bottom, and the beds it splits along
      const r = Math.hypot(ax, az),
        m = Math.min(w, dd);
      const ragged = 0.07 * fbm(x * 3 + cx, y * 2, z * 3) + 0.02 * fbm(x * 11, y * 11, z * 11);
      const beds = 0.02 * Math.max(0, Math.sin((y - top) * 30 + 3 * fbm(x * 2, y, z * 2))) ** 3;
      // joints: the rock split straight down along a couple of directions
      const joint = 0.03 * Math.max(0, 1 - Math.abs(Math.sin((x * 0.8 + z * 0.6) * 9 + 2 * fbm(x, 0, z))) * 14);
      const side = (r - 1) * m - ragged + beds + joint - 0.04 * PA.clamp((top - y) / 0.6, 0, 1);
      const flat = r < 0.6 ? 0 : (r - 0.6) / 0.4;
      const lid = y - top - 0.008 * flat * fbm(x * 6, 0, z * 6) + 0.012 * Math.max(0, r - 0.92) * 10;
      const below = top - depth - y;
      const k = 0.014;
      let s = Math.max(side, lid, below);
      const h = Math.max(k - Math.abs(side - lid), 0) / k;
      s += h * h * k * 0.25;
      return s;
    };
    const slabLeast = (x, y, z, cx, cz, top, w, dd) => {
      const r = Math.hypot((x - cx) / w, (z - cz) / dd),
        flat = r < 0.6 ? 0 : (r - 0.6) / 0.4;
      return Math.max((r - 1) * Math.min(w, dd) - 0.09 - 0.04 * PA.clamp((top - y) / 0.6, 0, 1), y - top - 0.008 * flat + 0.012 * Math.max(0, r - 0.92) * 10, top - depth - y) - 1e-9;
    };
    const least = new Float64Array(slabs.length);
    const sdf = (x, y, z) => {
      let first = 0;
      for (let i = 0; i < slabs.length; i++) {
        const [cx, cz, top, w, dd] = slabs[i];
        least[i] = slabLeast(x, y, z, cx, cz, top, w, dd);
        if (least[i] < least[first]) first = i;
      }
      let d = Infinity;
      for (let n = -1; n < slabs.length; n++) {
        const i = n < 0 ? first : n;
        if (n === first || least[i] >= d) continue;
        const [cx, cz, top, w, dd] = slabs[i];
        d = Math.min(d, slab(x, y, z, cx, cz, top, w, dd));
      }
      for (let j = 0; j < S.length; j += 8) {
        const cx = S[j],
          cy = S[j + 1],
          cz = S[j + 2],
          rx = S[j + 3],
          ry = S[j + 4],
          rz = S[j + 5],
          lo = S[j + 6],
          hi = S[j + 7];
        // (k0 is at least the distance over the longest radius; for k0 past 1, the field at least (k0 - 1) times the
        // shortest)
        const far = (Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy) + (z - cz) * (z - cz)) * (1 - 1e-9)) / hi;
        if (far > 1 && (far - 1) * lo - 0.004 - 1e-9 >= d) continue;
        const qx = (x - cx) / rx,
          qy = (y - cy) / ry,
          qz = (z - cz) / rz,
          k0 = Math.hypot(qx, qy, qz),
          k1 = Math.hypot(qx / rx, qy / ry, qz / rz),
          e = (k0 * (k0 - 1)) / k1;
        if (e - 0.004 - 1e-9 >= d) continue;
        d = Math.min(d, e + 0.004 * fbm(x * 60, y * 60, z * 60));
      }
      return d;
    };
    const lo = step ? [-0.48, STEP - 0.34, -0.64] : [-1.62, -2.15, -0.75],
      hi = step ? [0.04, STEP + 0.05, 0.02] : [3.45, 0.08, 0.8];
    const { P: mm, I } = polygonize((x, y, z) => sdf(x / 1000, y / 1000, z / 1000) * 1000, lo.map((v) => v * 1000), hi.map((v) => v * 1000), step ? 12 : 26);
    const pos = new Float32Array(mm.length),
      col = new Float32Array(mm.length),
      c = new Color();
    for (let i = 0; i < mm.length; i += 3) {
      const x = (pos[i] = mm[i] / 1000),
        y = (pos[i + 1] = mm[i + 1] / 1000),
        z = (pos[i + 2] = mm[i + 2] / 1000);
      // the nearest slab's stone, bleached on top, darker down its sides and in its beds, lichen on the tops
      let best = slabs[0],
        bd = Infinity;
      for (const sl of slabs) {
        const dd = Math.hypot((x - sl[0]) / sl[3], (z - sl[1]) / sl[4]) + Math.max(0, y - sl[2]) * 3;
        if (dd < bd) {
          bd = dd;
          best = sl;
        }
      }
      c.set(best[5]);
      const below = PA.clamp((best[2] - y) / 0.9, 0, 1),
        bed = 0.5 + 0.5 * Math.sin((y - best[2]) * 34 + 3 * fbm(x * 2, y, z * 2));
      c.multiplyScalar((1.06 - 0.45 * below) * (0.9 + 0.12 * bed) * (0.92 + 0.16 * fbm(x * 5, y * 5, z * 5)));
      const lichen = Math.max(0, fbm(x * 7 + 3, y * 7, z * 7) - 0.25) * 2.2 * PA.clamp(1 - Math.abs(y - best[2]) / 0.06, 0, 1);
      c.lerp(new Color(0x9a9a7a), 0.45 * Math.min(1, lichen));
      col[i] = c.r;
      col[i + 1] = c.g;
      col[i + 2] = c.b;
    }
    const out = { pos, col, index: Uint32Array.from(I) };
    if (!step) {
      const gp = [],
        gc = [],
        gi = [];
      const blade = (x, y, z, hgt, lean, turn, tone) => {
        const base = gp.length / 3,
          seg = 5,
          w = 0.0035 * (0.7 + 0.6 * tone);
        const dirx = Math.cos(turn),
          dirz = Math.sin(turn);
        for (let j = 0; j <= seg; j++) {
          const t = j / seg,
            bend = lean * t * t,
            px = x + dirx * bend * hgt,
            pz = z + dirz * bend * hgt,
            py = y + hgt * t * (1 - 0.35 * lean * t),
            ww = w * (1 - 0.92 * t);
          gp.push(px - dirz * ww, py, pz + dirx * ww, px + dirz * ww, py, pz - dirx * ww);
          c.setRGB(0.31 + 0.25 * tone + 0.25 * t, 0.27 + 0.2 * tone + 0.2 * t, 0.13 + 0.07 * tone + 0.12 * t, 'srgb').multiplyScalar(0.55 + 0.45 * t);
          gc.push(c.r, c.g, c.b, c.r, c.g, c.b);
          if (j) gi.push(base + 2 * j - 2, base + 2 * j - 1, base + 2 * j, base + 2 * j - 1, base + 2 * j + 1, base + 2 * j);
        }
      };
      for (const [cx, cz, top, w, dd, , grass] of slabs) {
        if (!grass) continue;
        for (let k = 0; k < 14; k++) {
          const a = rnd(0, Math.PI * 2),
            rr = rnd(0.72, 0.95),
            x = cx + w * rr * Math.cos(a),
            z = cz + dd * rr * Math.sin(a);
          if (z > 0.3 || (Math.abs(x) < 0.55 && Math.abs(z) < 0.45)) continue;
          const n = Math.round(rnd(30, 60)),
            hgt = rnd(0.12, 0.3);
          for (let m = 0; m < n; m++)
            blade(x + rnd(-0.04, 0.04), top - 0.01, z + rnd(-0.03, 0.03), hgt * rnd(0.55, 1.1), rnd(0.15, 0.85), rnd(-1.1, 0.4), rng.f());
        }
      }
      out.gp = Float32Array.from(gp); out.gc = Float32Array.from(gc); out.gi = Uint32Array.from(gi);
    }
    return out;
  }

  // (code: the text of what makes it, to name what is kept of it by: selection.js keep)
  const code = () => [rock, polygonize, vnoise, fbm, toLinear, Color, PA.hashInt, PA.RNG, PA.clamp].map(String).join('|') + STEP;
  PA.Ledge = { STEP, polygonize, vnoise, fbm, Color, code, rock: (step, C) => rock(step, C || (root.THREE && root.THREE.Color) || Color) };
})(typeof globalThis !== 'undefined' ? globalThis : this);
