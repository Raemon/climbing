// terrain_c.js — the Fells: a third island, grown the way the mountain is, but lower and broader, and more of it
// rolling hill. Pure.
// The massif is the mountain's (a warped, lobed cone with a shoulder, cut into bands of strata, each ending in a riser
// as tall as the mountain's), but its flanks are gentle and long, so its benches are wide, and the ground rolls over
// them (roll): gently for the most part, steeply here and there. Between the risers the ground asks for more than
// walking: what is built on the Fells (courses, in courses.js) is laid out to be leapt, run along, vaulted, crawled
// through and jumped up, and there is more of it than on the mountain.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;
  const Terrain = PA.Terrain;
  const PEAK = 100, RAD = 460;

  // the stretches' cliffs are the mountain's, leaning out less, and the ground between them is smoother
  const SHAPES = {};
  for (const k in Terrain.SHAPES) {
    const o = Object.assign({}, Terrain.SHAPES[k]);
    o.lean *= 0.7; o.bump *= 0.6; o.gully *= 0.6; o.blk *= 0.8;
    SHAPES[k] = o;
  }
  const SHAPE_V = {};
  for (const k in SHAPES) SHAPE_V[k] = Terrain.shapeVector(SHAPES[k]);

  class TerrainC extends Terrain {
    // A broad cone, gentle at its foot and steepening toward the top, with the mountain's lobes and shoulder, the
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

    // The bands, bottom up, each ending in a riser of five to seven metres, as tall as the mountain's (too tall to get
    // up without hands, or something built to get up by). Most are short, so their benches are fifty or sixty metres
    // across; now and then a taller one, whose bench climbs further before its riser.
    bands() {
      const rb = new PA.RNG(PA.hashInt(this.seed, 31));
      let at = -7.6;
      for (let i = 0; i < 80; i++) {
        const r1 = rb.range(0, 1), r2 = rb.range(0, 1), tall = rb.chance(0.25);
        let bh, bt;
        if (i === 0) { bh = 7.6; bt = 0.1; }
        else { bh = tall ? lerp(12, 16, r1) : lerp(8, 11.5, r1); bt = 1 - lerp(5.2, 6.6, r2) / bh; }
        this.B0[i] = at; this.BH[i] = bh; this.BT[i] = bt;
        at += bh;
      }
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
  // (the island reaches further from its summit than the mountain does: the far mesh has to as well)
  TerrainC.prototype.farHalf = 600;
  TerrainC.prototype.shapeV = SHAPE_V;
  // what is built on the Fells: courses, more of them, and one of each on the shore
  TerrainC.prototype.courses = true;
  Object.assign(TerrainC, { XZ: Terrain.XZ, YL: Terrain.YL, TILE: Terrain.TILE, TN: Terrain.TN, BOTTOM: Terrain.BOTTOM, TIERS: Terrain.TIERS });

  PA.TerrainC = TerrainC;
})(typeof globalThis !== 'undefined' ? globalThis : this);
