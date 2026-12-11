// terrain_c.js — the Fells: a third island, grown the way the mountain is and on the same footprint, but lower, and
// smoother in every stretch. Pure.
// The massif is the mountain's (a warped, lobed cone with a shoulder, cut into bands of strata, each ending in a riser
// as tall as the mountain's), but its flanks are gentler, so its benches are wider, and the ground rolls over them
// (roll): gently for the most part, steeply here and there. What makes the mountain's stretches jagged is turned down:
// the benches rise as ramps, not stairs of terraces; no fields of columns or jointed blocks; fewer gullies, boulders
// and crevasses; risers leaning out less, with plainer faces. Between the risers the ground asks for more than
// walking: what is built on the Fells (courses, in courses.js) is laid out to be leapt, run along, vaulted, crawled
// through and jumped up, and there is more of it than on the mountain.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;
  const Terrain = PA.Terrain;
  const PEAK = 115, RAD = 380;

  // the stretches' cliffs are the mountain's, with smoother ground: wider level tops, the benches ramps (no terraces,
  // columns or jointed blocks), and fewer gullies, bumps, crevasses and boulders. The risers themselves are no kinder:
  // every one leans out, most of them further than the mountain's.
  const SHAPES = {};
  for (const k in Terrain.SHAPES) {
    const o = Object.assign({}, Terrain.SHAPES[k]);
    o.lean = Math.max(0.6, o.lean * 1.25); o.rough *= 0.8; o.cap *= 1.3; o.fine *= 0.4; o.gully *= 0.35; o.step = 0; o.cols = 0; o.joint = 0;
    o.flute *= 0.5; o.bump *= 0.4; o.crev *= 0.6; o.blk *= 0.35;
    SHAPES[k] = o;
  }
  const SHAPE_V = {};
  for (const k in SHAPES) SHAPE_V[k] = Terrain.shapeVector(SHAPES[k]);

  class TerrainC extends Terrain {
    // The mountain's cone, lower, so gentler: steepening toward the top, with the mountain's lobes and shoulder, the
    // ridges turned well down, and broad swells over it.
    base(x, z) {
      const N = this.N;
      const wx = 60 * N.n2(x / 320 + 11.3, z / 320 - 4.1) + 10 * N.n2(x / 90 - 3.3, z / 90 + 1.7);
      const wz = 60 * N.n2(x / 320 - 7.7, z / 320 + 21.9) + 10 * N.n2(x / 90 + 8.8, z / 90 - 6.6);
      const X = x + wx, Z = z + wz, r = Math.sqrt(X * X + Z * Z) + 1e-6;
      const lobe = 1 + 0.24 * N.n2((X / r) * 1.4 + 5.5, (Z / r) * 1.4 - 2.5) + 0.1 * N.n2((X / r) * 3.1 - 9.2, (Z / r) * 3.1 + 4.4);
      const t = r / (RAD * lobe);
      const ridge = N.ridged2(X / 150 + 3.1, Z / 150 + 8.4, 3);
      const body = Math.pow(Math.max(0, 1 - t), 1.15);
      const sx = X - this.sh[0], sz = Z - this.sh[1], sh = 0.3 * Math.exp(-(sx * sx + sz * sz) / (2 * 70 * 70));
      let h = PEAK * (body + sh * Math.min(1, body * 3)) * (0.92 + 0.16 * ridge);
      // the hills: none on the beach nor on the summit's dome
      // (these bend the bands' lines, so the risers wander; the rolling of the benches themselves is roll's)
      const e = smoothstep(0.0, 0.1, 1 - t) * (1 - smoothstep(0.55, 0.85, body));
      if (e > 0) h += e * (3.5 * N.n2(x / 105 + 1.3, z / 105 - 7.9) + 1.2 * N.n2(x / 44 + 7.1, z / 44 - 3.3));
      return h + 2 * N.fbm2(x / 55 + 2.2, z / 55 - 6.1, 2) * (0.35 + body) - 9 * smoothstep(0.88, 1.2, t) + 1.5;
    }

    // The bands, bottom up, each ending in a riser of six to eight metres, taller than the mountain's (too tall to get
    // up without hands, or something built to get up by); now and then a taller band, whose bench climbs further
    // before its riser. And where one stretch gives way to the next (TIERS), a cliff of nine and a half to twelve metres
    // stands across the edge, its bench below at least a few metres deep: every stretch is left by climbing one, and
    // none of the courses at a riser's foot is laid against one (see faceOf). Half the stretches have one more riser
    // below that, with a bench between; the others are one long bench under their cliff. (zoneBand: the bands whose
    // risers are those cliffs.)
    bands() {
      const rb = new PA.RNG(PA.hashInt(this.seed, 31)), edges = Terrain.TIERS.slice(1).map((t) => t[0] * this.top);
      this.zoneBand = [];
      let at = -7.6, k = 0, R = lerp(9.5, 12, rb.range(0, 1)), more = rb.chance(0.5);
      for (let i = 0; i < 80; i++) {
        const r1 = rb.range(0, 1), r2 = rb.range(0, 1), tall = rb.chance(0.25);
        let bh, bt;
        if (i === 0) { bh = 7.6; bt = 0.1; }
        else {
          bh = tall ? lerp(13, 17, r1) : lerp(9.5, 13, r1);
          let rise = lerp(6, 8, r2);
          if (k < edges.length && (!more || at + bh > edges[k] - R / 2 - 3.5)) {
            bh = edges[k] + R / 2 - at; rise = R;
            this.zoneBand.push(i); k++; R = lerp(9.5, 12, rb.range(0, 1)); more = rb.chance(0.5);
          }
          bt = 1 - rise / bh;
        }
        this.B0[i] = at; this.BH[i] = bh; this.BT[i] = bt;
        at += bh;
      }
    }

    // Which stretch (x, z) is in: by the cliffs at their edges (bands), not by the height, so a stretch begins at the
    // top of its cliff wherever the ground rolls.
    placeAt(x, y, z) {
      const S = this.summit;
      if (!this.zoneBand || !S) return super.placeAt(x, y, z);
      if (y > S.y - 10 && Math.hypot(x - S.x, z - S.z) < 40) return 'summit';
      const U = this.heightG(x, z, this._pg || (this._pg = new Float64Array(this._g.length)))[4];
      let k = 0;
      for (let i = 0; i < this.zoneBand.length; i++) if (U >= this.zoneBand[i] + 1) k = i + 1;
      const tier = Terrain.TIERS[Math.min(k, Terrain.TIERS.length - 1)];
      if (tier.length < 3) return tier[1];
      const a = Math.atan2(z - S.z, x - S.x) - this.start.a;
      return Math.sin(a) > 0.25 ? tier[2] : tier[1];
    }

    // The climb starts on the beach, below the first cliff: where a bench comes down to the sea under it, the
    // mountain's way (the first ground three metres up) would set the start on the cliff's top. Nor is there a riser
    // within a few steps of it, which the flattened ground at the start would smooth into a ramp.
    findStart(r) {
      const S = this.summit, first = this.zoneBand[0] + 1, g = new Float64Array(this._g.length);
      const at = (x, z) => this.heightG(x, z, g);
      for (let tries = 0; tries < 40; tries++) {
        const a = r.range(0, Math.PI * 2), dx = Math.cos(a), dz = Math.sin(a);
        let d = 40;
        while (d < 600 && this.height(S.x + dx * d, S.z + dz * d) > 1.2) d += 2;
        if (d >= 600) continue;
        while (d > 40 && this.height(S.x + dx * d, S.z + dz * d) < 1.8) d -= 0.5;
        const x = S.x + dx * (d - 1.5), z = S.z + dz * (d - 1.5);
        const y = at(x, z)[0], U = g[4], sl = Math.hypot(g[1], g[2]);
        if (U >= first || (sl > 0.8 && tries < 36)) continue;
        let near = false;
        for (let k = 0; k < 16 && !near; k++) for (const rr of [3, 6]) {
          const h = at(x + rr * Math.cos((k * Math.PI) / 8), z + rr * Math.sin((k * Math.PI) / 8))[0];
          if (Math.floor(g[4]) !== Math.floor(U) || h - y > 3) near = true;
        }
        if (near && tries < 36) continue;
        this.start = { x, z, y, a };
        this.pads.push({ x, z, y: Math.max(2.2, y), r: 4 });
        return;
      }
      super.findStart(r);
    }

    // The rolling of the ground over the bands at (x, z), where the ground there would be h: [height, d/dx, d/dz]. It is
    // smooth and the same on both sides of a riser (see Terrain.heightG), so a riser rises and falls along its length
    // with the hills it crosses and keeps its height. Low swells everywhere a few metres high; and in patches, a
    // quarter or so of the island, steep round hills, up to half as steep as they are wide. None on the shore, nor on
    // the summit's dome.
    roll(x, z, h) {
      const N = this.N, o = this._rl || (this._rl = [0, 0, 0]);
      const w = smoothstep(4, 12, h) * (1 - smoothstep(0.72, 0.92, h / this.top));
      o[0] = o[1] = o[2] = 0;
      if (w <= 0) return o;
      let v = 0, gx = 0, gz = 0;
      const add = (a, L, ox, oz) => { const d = N.n2d(x / L + ox, z / L + oz); v += a * d[0]; gx += (a * d[1]) / L; gz += (a * d[2]) / L; };
      add(4.2, 72, 3.7, -1.9); add(1.5, 30, -6.2, 5.3);
      const p = N.n2d(x / 240 + 4.4, z / 240 - 8.8), pv = p[0], px = p[1] / 240, pz = p[2] / 240, P0 = 0.05, PW = 0.35;
      const S = smoothstep(P0, P0 + PW, pv);
      if (S > 0) {
        const v0 = v, gx0 = gx, gz0 = gz;
        v = 0; gx = 0; gz = 0;
        add(10.5, 42, -2.6, 7.4); add(2.2, 18, 9.1, -4.8);
        const q = (pv - P0) / PW, dS = q < 1 ? (6 * q * (1 - q)) / PW : 0;
        gx = gx0 + S * gx + dS * px * v; gz = gz0 + S * gz + dS * pz * v; v = v0 + S * v;
      }
      o[0] = w * v; o[1] = w * gx; o[2] = w * gz;
      return o;
    }
  }
  TerrainC.prototype.erode = 1.4;
  // holds further apart than on the mountain over more of every face, so more throws, and more risers whose foot is
  // blank
  TerrainC.prototype.sparseCut = 0.02;
  TerrainC.prototype.blankCut = 0.2;
  TerrainC.prototype.shapeV = SHAPE_V;
  // what is built on the Fells: courses, more of them, and one of each on the shore
  TerrainC.prototype.courses = true;
  // and nothing else built: no halls, towers, huts, bridges or scaffolds, only the land (see Ruins.grow). The waymarks
  // are great trees.
  TerrainC.prototype.wild = true;
  TerrainC.prototype.markKinds = ['tree'];
  Object.assign(TerrainC, { XZ: Terrain.XZ, YL: Terrain.YL, TILE: Terrain.TILE, TN: Terrain.TN, BOTTOM: Terrain.BOTTOM, TIERS: Terrain.TIERS });

  PA.TerrainC = TerrainC;
})(typeof globalThis !== 'undefined' ? globalThis : this);
