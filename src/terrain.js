// terrain.js — the mountain, grown from noise rather than laid out in boxes. Pure.
//
// The shape is a heightfield in three layers:
//   1. a warped cone with ridged noise riding on it (the massif and its arêtes),
//   2. an erosion filter after Rune Skovbo Johansen's ("runevision"): per octave, stripes laid along the downhill
//      direction carve gullies, and each octave's crests and creases decide where the next, smaller gullies may run,
//      so drainage branches at every scale,
//   3. tilted strata that steepen into cliff bands where a slow noise says the rock is hard, and fade back into
//      slopes where it is soft. The soft places are the breaks in a band: the ways round or up.
// That heightfield is then read as a 3D density and cut into small voxels: half a metre across, a quarter metre
// tall. Before voxelising, the rock is pushed in and out along the slope by bedding planes (which step back at the top of
// each bed: edges), lumps, and vertical joints, and only where it is steep. Each voxel's open sides are trimmed back
// to where the surface crosses, so neighbouring layers differ by anything from a hair to a hand's depth.
// The holds are not placed. They are edges that happen to be there: jugs where a bed steps back, crimps where two
// layers nearly line up, nothing where they do.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;

  const XZ = 0.5, YL = 0.25, TILE = 16, TN = TILE / XZ, BOTTOM = -16;
  const PEAK = 235, RAD = 300, MAXD = 2.0, WIN = 6, PAD = WIN + 2;
  const TAU = Math.PI * 2;
  // working buffers, reused from tile to tile (one tile grows at a time)
  const SCR = {};
  const scratch = (k, n) => { let a = SCR[k]; if (!a || a.length < n) a = SCR[k] = new Float32Array(Math.ceil(n * 1.25)); return a.subarray(0, n); };
  const ease_out = (t) => { const v = 1 - clamp(t, 0, 1); return 1 - v * v; };
  const pow_inv = (t, p) => 1 - Math.pow(1 - clamp(t, 0, 1), p);

  // where on the mountain each stretch lies: by height (as a share of the summit's), and for two tiers, by flank
  const TIERS = [[0, 'cistern'], [0.13, 'galleries', 'aviary'], [0.33, 'foundry', 'choir'], [0.55, 'glass'], [0.76, 'crown']];

  class Terrain {
    constructor(seed) {
      this.seed = seed >>> 0;
      this.N = new PA.Noise(this.seed);
      this.M = new PA.Noise(PA.hashInt(this.seed, 77));
      const r = new PA.RNG(PA.hashInt(this.seed, 5));
      this.dip = [r.range(-0.08, 0.08), r.range(-0.08, 0.08)];
      const sa = r.range(0, Math.PI * 2);
      this.sh = [Math.cos(sa) * 130, Math.sin(sa) * 130];
      this.top = PEAK; this.pads = []; this._g = new Float64Array(3);
      this.findSummit();
      this.findStart(r);
    }

    // ------------------------------------------------------------ the heightfield
    base(x, z) {
      const N = this.N;
      const wx = 70 * N.n2(x / 320 + 11.3, z / 320 - 4.1) + 14 * N.n2(x / 90 - 3.3, z / 90 + 1.7);
      const wz = 70 * N.n2(x / 320 - 7.7, z / 320 + 21.9) + 14 * N.n2(x / 90 + 8.8, z / 90 - 6.6);
      const X = x + wx, Z = z + wz, r = Math.sqrt(X * X + Z * Z) + 1e-6;
      // lobes: the massif reaches further along some bearings than others
      const lobe = 1 + 0.28 * N.n2((X / r) * 1.4 + 5.5, (Z / r) * 1.4 - 2.5) + 0.12 * N.n2((X / r) * 3.1 - 9.2, (Z / r) * 3.1 + 4.4);
      const t = r / (RAD * lobe);
      const ridge = N.ridged2(X / 120 + 3.1, Z / 120 + 8.4, 4);
      const body = Math.pow(Math.max(0, 1 - t), 1.35);
      // a shoulder: a second, lower top somewhere on the flank
      const sx = X - this.sh[0], sz = Z - this.sh[1], sh = 0.4 * Math.exp(-(sx * sx + sz * sz) / (2 * 70 * 70));
      return PEAK * (body + sh * Math.min(1, body * 3)) * (0.68 + 0.5 * ridge) + 7 * N.fbm2(x / 55 + 2.2, z / 55 - 6.1, 3) * (0.35 + body) - 9 * smoothstep(0.88, 1.2, t) + 1.5;
    }

    // one octave of gullies: stripes across the downhill direction (dx, dz), blended from jittered cell pivots.
    // Returns [height in -1..1, d/dx, d/dz] (per cell unit) in this._o.
    gully(px, pz, dx, dz) {
      const ix = Math.floor(px), iz = Math.floor(pz), cut = Math.exp(-4.5);
      let c = 0, s = 0, w = 0;
      for (let i = -1; i <= 2; i++) for (let j = -1; j <= 2; j++) {
        const cx = ix + i, cz = iz + j, h = PA.hashInt(cx * 7919 + cz * 104729, this.seed);
        const ox = px - cx - (h & 1023) / 1023, oz = pz - cz - ((h >>> 10) & 1023) / 1023;
        const wt = Math.exp(-2 * (ox * ox + oz * oz)) - cut;
        if (wt <= 0) continue;
        const ph = (ox * dx + oz * dz) * TAU;
        c += Math.cos(ph) * wt; s += Math.sin(ph) * wt; w += wt;
      }
      const o = this._o || (this._o = new Float64Array(3));
      if (w <= 0) { o[0] = o[1] = o[2] = 0; return o; }
      c /= w; s /= w;
      const len = Math.hypot(c, s) + 1e-9, k = Math.min(1, len * 2) / len;
      c *= k; s *= k;
      o[0] = c; o[1] = -s * TAU * dx; o[2] = -s * TAU * dz;
      o.s = s;
      return o;
    }

    // height and slope: out = [h, dh/dx, dh/dz]
    heightG(x, z, out) {
      out = out || this._g;
      const e = 0.75;
      let h = this.base(x, z);
      let gx = (this.base(x + e, z) - this.base(x - e, z)) / (2 * e), gz = (this.base(x, z + e) - this.base(x, z - e)) / (2 * e);

      // erosion: gullies, finer and finer, each confined by the last
      const fadeT = clamp(h / this.top, 0, 1) * 2 - 1;
      let cell = 44, amp = 7.5, mask = ease_out(Math.hypot(gx, gz) * 1.4);
      for (let oct = 0; oct < 4; oct++) {
        const gl = Math.hypot(gx, gz);
        if (gl > 1e-5 && mask > 1e-3) {
          const o = this.gully(x / cell, z / cell, -gz / gl, gx / gl);
          h += amp * lerp(fadeT, o[0], mask);
          gx += amp * mask * o[1] / cell; gz += amp * mask * o[2] / cell;
          mask = pow_inv(mask, 1.5) * ease_out(Math.abs(o.s) * 1.6);
        } else h += amp * fadeT * (1 - mask);
        cell *= 0.5; amp *= 0.5;
      }

      // strata: benches and cliff bands where the rock is hard
      const sl = Math.hypot(gx, gz), alt = clamp(h / this.top, 0, 1);
      const hard = smoothstep(-0.3, 0.3, this.N.fbm2(x / 140 - 20.5, z / 140 + 9.2, 2));
      const kc = hard * smoothstep(3, 16, h) * smoothstep(0.1, 0.42, sl) * (0.6 + 0.4 * alt);
      if (kc > 0.01) {
        const bandH = 8.5 + 4.5 * this.N.n2(x / 190 + 40.1, z / 190 - 3.3), p = 1 + 8 * kc;
        const u = (h + this.dip[0] * x + this.dip[1] * z) / bandH, f = u - Math.floor(u);
        const fp = Math.pow(f, p), fac = p * Math.pow(f, p - 1) - 1;
        h += (fp - f) * bandH;
        gx += fac * (gx + this.dip[0]); gz += fac * (gz + this.dip[1]);
      }

      // the summit and the shore where the climb begins are flattened into something to stand on
      for (const P of this.pads) {
        const d = Math.hypot(x - P.x, z - P.z);
        if (d >= P.r) continue;
        const w = smoothstep(P.r, P.r * 0.4, d);
        h = lerp(h, P.y, w); gx *= 1 - w; gz *= 1 - w;
      }
      out[0] = h; out[1] = gx; out[2] = gz;
      return out;
    }
    height(x, z) { return this.heightG(x, z)[0]; }

    findSummit() {
      let best = -1e9, bx = 0, bz = 0;
      for (let x = -160; x <= 160; x += 6) for (let z = -160; z <= 160; z += 6) { const h = this.height(x, z); if (h > best) { best = h; bx = x; bz = z; } }
      const cx = bx, cz = bz;
      for (let x = cx - 6; x <= cx + 6; x += 1) for (let z = cz - 6; z <= cz + 6; z += 1) { const h = this.height(x, z); if (h > best) { best = h; bx = x; bz = z; } }
      this.summit = { x: bx, z: bz, y: best - 1.2 };
      this.top = best;
      this.pads.push({ x: bx, z: bz, y: best - 1.2, r: 9 });
    }

    // the climb starts on the shore, on a random side, looking up at the summit
    findStart(r) {
      const S = this.summit;
      for (let tries = 0; tries < 24; tries++) {
        const a = r.range(0, TAU), dx = Math.cos(a), dz = Math.sin(a);
        let d = 40;
        while (d < 600 && this.height(S.x + dx * d, S.z + dz * d) > 1.2) d += 2;
        if (d >= 600) continue;
        while (d > 40 && this.height(S.x + dx * d, S.z + dz * d) < 3) d -= 0.5;
        const x = S.x + dx * d, z = S.z + dz * d, g = this.heightG(x, z);
        if (Math.hypot(g[1], g[2]) > 0.8 && tries < 20) continue;
        this.start = { x, z, y: g[0], a };
        this.pads.push({ x, z, y: Math.max(2.2, g[0]), r: 4 });
        return;
      }
      this.start = { x: S.x + 200, z: S.z, y: 3, a: 0 };
    }

    // ------------------------------------------------------------ places
    placeAt(x, y, z) {
      const S = this.summit;
      if (y > S.y - 10 && Math.hypot(x - S.x, z - S.z) < 40) return 'summit';
      const f = y / this.top;
      let tier = TIERS[0];
      for (const t of TIERS) if (f >= t[0]) tier = t;
      if (tier.length < 3) return tier[1];
      const a = Math.atan2(z - S.z, x - S.x) - this.start.a;
      return Math.sin(a) > 0.25 ? tier[2] : tier[1];
    }

    // ------------------------------------------------------------ far terrain (heights only, coarse)
    farGrid(step, half) {
      const S = this.summit, n = Math.floor((2 * half) / step) + 1, x0 = S.x - half, z0 = S.z - half;
      const h = new Float32Array(n * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = this.height(x0 + i * step, z0 + j * step);
      return { x0, z0, step, n, h };
    }

    // ------------------------------------------------------------ one tile, as voxels
    // A generator: yields now and then so a tile can be grown over several frames. Its return value is the tile:
    // { tx, tz, x0, z0, boxes: [box specs], mesh: {pos, nrm, shade}, tops, props, y0, y1 }
    *tile(tx, tz) {
      const T = this, M = this.M;
      const X0 = tx * TILE, Z0 = tz * TILE;
      // heights on a grid of cell centres, with a margin wide enough for the 3D shaping to reach into
      const GN = TN + 2 * PAD, gx0 = X0 - PAD * XZ + XZ / 2, gz0 = Z0 - PAD * XZ + XZ / 2;
      const H = new Float32Array(GN * GN), GX = new Float32Array(GN * GN), GZ = new Float32Array(GN * GN);
      for (let j = 0; j < GN; j++) {
        for (let i = 0; i < GN; i++) H[j * GN + i] = this.height(gx0 + i * XZ, gz0 + j * XZ);
        if ((j & 7) === 7) yield;
      }
      for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
        const a = Math.max(0, i - 1), b = Math.min(GN - 1, i + 1), c = Math.max(0, j - 1), d = Math.min(GN - 1, j + 1);
        GX[j * GN + i] = (H[j * GN + b] - H[j * GN + a]) / ((b - a) * XZ);
        GZ[j * GN + i] = (H[d * GN + i] - H[c * GN + i]) / ((d - c) * XZ);
      }
      const bil = (A, x, z) => {
        let fx = (x - gx0) / XZ, fz = (z - gz0) / XZ;
        fx = clamp(fx, 0, GN - 1.001); fz = clamp(fz, 0, GN - 1.001);
        const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * GN + i;
        return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + GN] * (1 - u) + A[k + GN + 1] * u) * v;
      };

      // the rock as a density: positive inside
      const density = (x, y, z) => {
        const g0 = bil(GX, x, z), g1 = bil(GZ, x, z), s = Math.hypot(g0, g1);
        const nx = s > 1e-4 ? g0 / s : 0, nz = s > 1e-4 ? g1 / s : 0;
        const steep = smoothstep(0.55, 2.0, s);
        // bedding: each bed swells out of the face and steps back at its top
        const bed = y * 0.95 + 1.6 * M.n2(x / 23, z / 23) + 0.25 * M.n2(x / 4.1, z / 4.1);
        const f = bed - Math.floor(bed);
        const P = smoothstep(0, 0.3, f) - smoothstep(0.86, 1, f);
        const bedAmp = 0.42 * (0.65 + 0.35 * M.n2(x / 31 + 9.1, z / 31 - 2.7));
        const w = 0.8 * M.n3(x / 6.5, y / 4.5, z / 6.5) + 0.3 * M.n3(x / 2.2, y / 1.6, z / 2.2) + 0.12 * M.n3(x / 0.9, y / 0.8, z / 0.9);
        // joints: vertical cracks running across the face
        const jp = (x * -nz + z * nx) / 2.7 + 0.7 * M.n2(y / 6 + 3.3, (x + z) / 13);
        let j = Math.cos(jp * TAU);
        j = j > 0.86 ? ((j - 0.86) / 0.14) * ((j - 0.86) / 0.14) : 0;
        const disp = ((P - 0.5) * 2 * bedAmp + w) * (0.25 + 0.75 * steep) - 0.6 * j * steep;
        return bil(H, x + nx * disp, z + nz * disp) - y + 0.35 * w * (1 - steep);
      };

      // per column (the tile and a ring around it): the band of layers in which the surface can lie
      const CN = TN + 2, NC = CN * CN;
      const lo = new Float32Array(GN * GN), hi = new Float32Array(GN * GN), tmpLo = new Float32Array(GN * GN), tmpHi = new Float32Array(GN * GN);
      for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
        let a = 1e9, b = -1e9;
        for (let k = Math.max(0, i - WIN); k <= Math.min(GN - 1, i + WIN); k++) { const v = H[j * GN + k]; if (v < a) a = v; if (v > b) b = v; }
        tmpLo[j * GN + i] = a; tmpHi[j * GN + i] = b;
      }
      for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
        let a = 1e9, b = -1e9;
        for (let k = Math.max(0, j - WIN); k <= Math.min(GN - 1, j + WIN); k++) { const v = tmpLo[k * GN + i], w = tmpHi[k * GN + i]; if (v < a) a = v; if (w > b) b = w; }
        lo[j * GN + i] = a; hi[j * GN + i] = b;
      }
      const klo = new Int32Array(NC), khi = new Int32Array(NC);
      let kmin = 1e9, kmax = -1e9;
      for (let cj = -1; cj <= TN; cj++) for (let ci = -1; ci <= TN; ci++) {
        const g = (cj + PAD) * GN + (ci + PAD), c = (cj + 1) * CN + (ci + 1);
        klo[c] = Math.max(Math.floor(BOTTOM / YL), Math.floor((lo[g] - 0.7) / YL));
        khi[c] = Math.ceil((hi[g] + 0.7) / YL);
        if (klo[c] < kmin) kmin = klo[c];
        if (khi[c] > kmax) kmax = khi[c];
      }
      kmin -= 3; kmax += 3;
      const NL = kmax - kmin + 1, D = scratch('D', NC * NL).fill(NaN);
      const dv = (ci, k, cj) => {
        const c = (cj + 1) * CN + (ci + 1);
        if (k < klo[c] - 2) return 50;
        if (k > khi[c] + 2) return -50;
        const idx = c * NL + (k - kmin);
        let v = D[idx];
        if (v !== v) { v = D[idx] = density(X0 + (ci + 0.5) * XZ, (k + 0.5) * YL, Z0 + (cj + 0.5) * XZ); }
        return v;
      };
      const solid = (ci, k, cj) => dv(ci, k, cj) > 0;
      // a solid cell's footprint: its open sides trimmed back to where the surface crosses (cached per cell)
      const EC = scratch('E', NC * NL * 4).fill(NaN);
      const ext = (ci, k, cj, out) => {
        const ix = (((cj + 1) * CN + (ci + 1)) * NL + (k - kmin)) * 4;
        if (k >= kmin && k <= kmax && EC[ix] === EC[ix]) { out[0] = EC[ix]; out[1] = EC[ix + 1]; out[2] = EC[ix + 2]; out[3] = EC[ix + 3]; return out; }
        const d0 = dv(ci, k, cj), xc = X0 + (ci + 0.5) * XZ, zc = Z0 + (cj + 0.5) * XZ, h = XZ / 2;
        const off = (d1) => clamp((d0 / (d0 - d1)) * XZ, 0.06, h);
        let d;
        out[0] = (d = dv(ci - 1, k, cj)) > 0 ? xc - h : xc - off(d);
        out[1] = (d = dv(ci + 1, k, cj)) > 0 ? xc + h : xc + off(d);
        out[2] = (d = dv(ci, k, cj - 1)) > 0 ? zc - h : zc - off(d);
        out[3] = (d = dv(ci, k, cj + 1)) > 0 ? zc + h : zc + off(d);
        if (k >= kmin && k <= kmax && ci >= 0 && ci < TN && cj >= 0 && cj < TN) { EC[ix] = out[0]; EC[ix + 1] = out[1]; EC[ix + 2] = out[2]; EC[ix + 3] = out[3]; }
        return out;
      };
      yield;

      // ---- rock that hangs in the air is no rock: keep only what joins the ground (the ring round the tile is
      // trusted, since its rock may join the ground in the next tile)
      {
        const seen = new Uint8Array(NC * NL), Q = new Int32Array(NC * NL);
        let qh = 0, qt = 0;
        const push = (ci, k, cj) => {
          if (ci < -1 || ci > TN || cj < -1 || cj > TN || k < kmin || k > kmax) return;
          const c = (cj + 1) * CN + (ci + 1), idx = c * NL + (k - kmin);
          if (seen[idx] || !solid(ci, k, cj)) return;
          seen[idx] = 1; Q[qt++] = idx;
        };
        for (let cj = -1; cj <= TN; cj++) for (let ci = -1; ci <= TN; ci++) {
          const c = (cj + 1) * CN + (ci + 1), ring = ci < 0 || cj < 0 || ci >= TN || cj >= TN;
          push(ci, klo[c] - 1, cj);
          if (ring) for (let k = klo[c]; k <= khi[c]; k++) push(ci, k, cj);
        }
        while (qh < qt) {
          const idx = Q[qh++], c = Math.floor(idx / NL), k = idx - c * NL + kmin, ci = (c % CN) - 1, cj = Math.floor(c / CN) - 1;
          push(ci + 1, k, cj); push(ci - 1, k, cj); push(ci, k + 1, cj); push(ci, k - 1, cj); push(ci, k, cj + 1); push(ci, k, cj - 1);
        }
        for (let cj = 0; cj < TN; cj++) for (let ci = 0; ci < TN; ci++) {
          const c = (cj + 1) * CN + (ci + 1);
          for (let k = klo[c]; k <= khi[c] + 2; k++) { const idx = c * NL + (k - kmin); if (!seen[idx] && solid(ci, k, cj)) D[idx] = -1e-3; }
        }
      }
      yield;

      // ---- boxes: each column a stack of runs of cells that share a footprint
      const boxes = [], A = new Float64Array(4), B = new Float64Array(4);
      let y0 = 1e9, y1 = -1e9;
      for (let cj = 0; cj < TN; cj++) {
        for (let ci = 0; ci < TN; ci++) {
          const c = (cj + 1) * CN + (ci + 1), k0 = klo[c], k1 = khi[c];
          const xa = X0 + ci * XZ, za = Z0 + cj * XZ;
          let run = null;
          const flush = (kTop) => {
            if (!run) return;
            // the top of a run can only be held where something above it is open
            let open = true;
            if (solid(ci, kTop + 1, cj)) { ext(ci, kTop + 1, cj, B); open = B[0] > run.x0 + 1e-6 || B[1] < run.x1 - 1e-6 || B[2] > run.z0 + 1e-6 || B[3] < run.z1 - 1e-6; }
            // and only along a side with air in front of it
            const sides = (solid(ci + 1, kTop, cj) ? 0 : 1) | (solid(ci - 1, kTop, cj) ? 0 : 2) | (solid(ci, kTop, cj + 1) ? 0 : 4) | (solid(ci, kTop, cj - 1) ? 0 : 8);
            run.y1 = (kTop + 1) * YL; run.noLedge = !open || !sides; run.sides = sides;
            boxes.push(run); run = null;
          };
          // the rock goes down for ever; only the last few metres of it, which anything could reach, are kept
          const yb = Math.max(BOTTOM, k0 * YL);
          if (k0 * YL > BOTTOM) run = { x0: xa, x1: xa + XZ, z0: za, z1: za + XZ, y0: Math.max(BOTTOM, yb - 3), y1: yb };
          let last = k0 - 1;
          for (let k = k0; k <= k1; k++) {
            if (!solid(ci, k, cj)) { if (run) flush(k - 1); continue; }
            ext(ci, k, cj, A);
            if (run && run.x0 === A[0] && run.x1 === A[1] && run.z0 === A[2] && run.z1 === A[3] && last === k - 1) { last = k; continue; }
            if (run) flush(last);
            run = { x0: A[0], x1: A[1], z0: A[2], z1: A[3], y0: k * YL, y1: 0 };
            last = k;
          }
          if (run) flush(last);
          if (k0 * YL < y0) y0 = k0 * YL;
          if ((k1 + 1) * YL > y1) y1 = (k1 + 1) * YL;
        }
        if ((cj & 3) === 3) yield;
      }

      // ---- the surface: every open face, with corners darkened where rock closes in (ambient occlusion)
      let cap = 1 << 15, nv = 0, pos = new Float32Array(cap * 3), nrm = new Int8Array(cap * 3), shade = new Float32Array(cap);
      const tops = [];
      const grow = () => {
        cap *= 2;
        const p = new Float32Array(cap * 3), n = new Int8Array(cap * 3), sh = new Float32Array(cap);
        p.set(pos); n.set(nrm); sh.set(shade); pos = p; nrm = n; shade = sh;
      };
      const QV = new Float64Array(12), QS = new Float64Array(4), ORD = [[0, 1, 2, 0, 2, 3], [0, 2, 1, 0, 3, 2]];
      // one open face. ax: 0 = x (a: z, b: y), 1 = y (a: x, b: z), 2 = z (a: x, b: y); sg: which way it faces
      const quad = (ax, sg, plane, a0, a1, b0, b1, ci, k, cj, tint) => {
        if (a1 - a0 < 1e-4 || b1 - b0 < 1e-4) return;
        const cA = ax === 0 ? Z0 + (cj + 0.5) * XZ : X0 + (ci + 0.5) * XZ;
        const cB = ax === 1 ? Z0 + (cj + 0.5) * XZ : (k + 0.5) * YL;
        const oi = ci + (ax === 0 ? sg : 0), ok = k + (ax === 1 ? sg : 0), oj = cj + (ax === 2 ? sg : 0);
        for (let q = 0; q < 4; q++) {
          const a = q === 1 || q === 2 ? a1 : a0, b = q >= 2 ? b1 : b0;
          const sa = a > cA ? 1 : -1, sb = b > cB ? 1 : -1;
          // a steps along z for x faces, x otherwise; b steps along y, except on y faces where it is z
          const ai = ax === 0 ? 0 : sa, aj = ax === 0 ? sa : 0, bk = ax === 1 ? 0 : sb, bj = ax === 1 ? sb : 0;
          const s1 = solid(oi + ai, ok, oj + aj) ? 1 : 0, s2 = solid(oi, ok + bk, oj + bj) ? 1 : 0, s3 = solid(oi + ai, ok + bk, oj + aj + bj) ? 1 : 0;
          const ao = s1 && s2 ? 0 : 3 - s1 - s2 - s3;
          if (ax === 0) { QV[q * 3] = plane; QV[q * 3 + 1] = b; QV[q * 3 + 2] = a; }
          else if (ax === 1) { QV[q * 3] = a; QV[q * 3 + 1] = plane; QV[q * 3 + 2] = b; }
          else { QV[q * 3] = a; QV[q * 3 + 1] = b; QV[q * 3 + 2] = plane; }
          QS[q] = (0.42 + 0.58 * (ao / 3)) * tint;
        }
        // corners run a then b: a x b is -x for x faces (a = z, b = y), -y for y faces, +z for z faces
        const flip = ax === 2 ? sg < 0 : sg > 0;
        const ord = ORD[flip ? 1 : 0];
        if (nv + 6 > cap) grow();
        for (let t = 0; t < 6; t++) {
          const q = ord[t], i3 = nv * 3;
          pos[i3] = QV[q * 3]; pos[i3 + 1] = QV[q * 3 + 1]; pos[i3 + 2] = QV[q * 3 + 2];
          nrm[i3] = ax === 0 ? sg : 0; nrm[i3 + 1] = ax === 1 ? sg : 0; nrm[i3 + 2] = ax === 2 ? sg : 0;
          shade[nv++] = QS[q];
        }
      };
      const rectDiff = (e, a, emit) => {
        // e minus a, as up to four rectangles (x0, x1, z0, z1)
        if (a[0] >= e[1] || a[1] <= e[0] || a[2] >= e[3] || a[3] <= e[2]) { emit(e[0], e[1], e[2], e[3]); return; }
        if (a[0] > e[0]) emit(e[0], a[0], e[2], e[3]);
        if (a[1] < e[1]) emit(a[1], e[1], e[2], e[3]);
        const mx0 = Math.max(e[0], a[0]), mx1 = Math.min(e[1], a[1]);
        if (a[2] > e[2]) emit(mx0, mx1, e[2], a[2]);
        if (a[3] < e[3]) emit(mx0, mx1, a[3], e[3]);
      };
      const N2 = new Float64Array(4), EE = new Float64Array(4);
      for (let cj = 0; cj < TN; cj++) {
        for (let ci = 0; ci < TN; ci++) {
          const c = (cj + 1) * CN + (ci + 1);
          for (let k = klo[c] - 1; k <= khi[c]; k++) {
            if (!solid(ci, k, cj)) continue;
            ext(ci, k, cj, EE);
            const ya = k * YL, yb = ya + YL;
            const xc = X0 + (ci + 0.5) * XZ, zc = Z0 + (cj + 0.5) * XZ;
            // beds read as bands of slightly different stone
            const bed = Math.floor(yb * 0.95 + 1.6 * M.n2(xc / 23, zc / 23) + 0.25 * M.n2(xc / 4.1, zc / 4.1));
            const tint = 0.9 + 0.2 * ((PA.hashInt(bed, 911) & 255) / 255);
            // sides
            for (let s = 0; s < 4; s++) {
              const dx = s === 0 ? -1 : s === 1 ? 1 : 0, dz = s === 2 ? -1 : s === 3 ? 1 : 0;
              const ax = dx ? 0 : 2, sg = dx || dz, plane = EE[s];
              const lo0 = dx ? EE[2] : EE[0], hi0 = dx ? EE[3] : EE[1];
              if (!solid(ci + dx, k, cj + dz)) { quad(ax, sg, plane, lo0, hi0, ya, yb, ci, k, cj, tint); continue; }
              ext(ci + dx, k, cj + dz, N2);
              const nlo = dx ? N2[2] : N2[0], nhi = dx ? N2[3] : N2[1];
              if (nlo > lo0) quad(ax, sg, plane, lo0, Math.min(nlo, hi0), ya, yb, ci, k, cj, tint);
              if (nhi < hi0) quad(ax, sg, plane, Math.max(nhi, lo0), hi0, ya, yb, ci, k, cj, tint);
            }
            // top
            const emitTop = (x0, x1, z0, z1) => {
              quad(1, 1, yb, x0, x1, z0, z1, ci, k, cj, tint);
              tops.push((x0 + x1) / 2, yb, (z0 + z1) / 2, (x1 - x0) * (z1 - z0));
            };
            if (!solid(ci, k + 1, cj)) emitTop(EE[0], EE[1], EE[2], EE[3]);
            else rectDiff(EE, ext(ci, k + 1, cj, N2), emitTop);
            // underside
            if (ya > BOTTOM + 1e-6) {
              const emitBot = (x0, x1, z0, z1) => quad(1, -1, ya, x0, x1, z0, z1, ci, k, cj, tint * 0.9);
              if (!solid(ci, k - 1, cj)) emitBot(EE[0], EE[1], EE[2], EE[3]);
              else rectDiff(EE, ext(ci, k - 1, cj, N2), emitBot);
            }
          }
        }
        if ((cj & 3) === 3) yield;
      }

      // ---- what grows here: trees on gentle ground, never in the sea
      const props = [], r = new PA.RNG(PA.hashInt(this.seed ^ 0x7ee5, tx * 4099 + tz));
      for (let n = 0; n < 26; n++) {
        const ci = r.int(1, TN - 2), cj = r.int(1, TN - 2), c = (cj + 1) * CN + (ci + 1);
        const x = X0 + (ci + 0.5) * XZ, z = Z0 + (cj + 0.5) * XZ;
        const g = (cj + PAD) * GN + (ci + PAD);
        if (Math.hypot(GX[g], GZ[g]) > 0.55) continue;
        let k = khi[c];
        while (k >= klo[c] && !solid(ci, k, cj)) k--;
        const y = (k + 1) * YL;
        if (y < 1.5 || this.nearPad(x, z, 6)) continue;
        const P = PA.PLACES[this.placeAt(x, y, z)], L = P.look;
        if (!L.veg || L.veg === 'none') continue;
        const forest = smoothstep(-0.2, 0.5, this.N.fbm2(x / 70 + 3, z / 70 - 8, 2));
        if (!r.chance(L.vegN * (0.15 + 0.85 * forest))) continue;
        props.push({ type: 'tree', veg: L.veg, x, y, z, s: r.range(0.8, 1.5) });
      }

      return {
        tx, tz, x0: X0, z0: Z0, x1: X0 + TILE, z1: Z0 + TILE, y0, y1, boxes, props,
        mesh: { pos: pos.slice(0, nv * 3), nrm: nrm.slice(0, nv * 3), shade: shade.slice(0, nv) },
        tops: new Float32Array(tops),
      };
    }

    nearPad(x, z, more) { for (const P of this.pads) if (Math.hypot(x - P.x, z - P.z) < P.r + (more || 0)) return true; return false; }

    // the height a body standing at (x, z) would stand at: the top of the rock in that column
    standY(x, z) {
      const it = this.tile(Math.floor(x / TILE), Math.floor(z / TILE));
      let res; while (!(res = it.next()).done);
      const t = res.value;
      let best = -1e9;
      for (const b of t.boxes) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && b.y1 > best) best = b.y1;
      return best;
    }
  }

  Object.assign(Terrain, { XZ, YL, TILE, TN, BOTTOM });
  PA.Terrain = Terrain;
})(typeof globalThis !== 'undefined' ? globalThis : this);
