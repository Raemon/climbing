// terrain_c.js — the Fells: a third island, grown the way the mountain is, but lower and broader, and more of it
// rolling hill. Pure.
// The massif is the mountain's (a warped, lobed cone with a shoulder, cut into bands of strata), but its flanks are
// gentle and long, with hills rolling over them, and about half its bands end in no riser at all: a stretch of turf
// to walk up rather than a bench under a cliff. The risers that are left are as tall as the mountain's, and between
// them the ground asks for more than walking: what is built on the Fells (courses, in ruins.js) is laid out to be
// leapt, run along, vaulted, crawled through and jumped up, and there is more of it than on the mountain.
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

  // how often a band is only hillside, by how far up the island it starts (a share of the summit's height): about
  // half of them low down, fewer near the top, where the cliffs close in
  const hillShare = (t) => lerp(0.55, 0.35, smoothstep(0.5, 0.85, t));

  class TerrainC extends Terrain {
    // A broad cone, gentle at its foot and steepening toward the top, with the mountain's lobes and shoulder, the
    // ridges turned well down, and hills rolling over it: big and soft low down, smaller up high.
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
      const e = smoothstep(0.0, 0.1, 1 - t) * (1 - smoothstep(0.55, 0.85, body));
      if (e > 0) h += e * (5.5 * N.n2(x / 105 + 1.3, z / 105 - 7.9) + 2.2 * N.n2(x / 44 + 7.1, z / 44 - 3.3) + 0.5 * N.n2(x / 19 - 2.2, z / 19 + 9.4));
      return h + 2 * N.fbm2(x / 55 + 2.2, z / 55 - 6.1, 2) * (0.35 + body) - 9 * smoothstep(0.88, 1.2, t) + 1.5;
    }

    // The bands, bottom up. A hill band ends in no riser: the whole of it is hillside. The rest end in a riser of five
    // to seven metres, as tall as the mountain's (too tall to get up without hands, or something built to get up by).
    bands() {
      const rb = new PA.RNG(PA.hashInt(this.seed, 31));
      let at = -7.6, run = 0;
      for (let i = 0; i < 80; i++) {
        // (never more than two of a kind in a row)
        const t = (at + 4) / this.top, r1 = rb.range(0, 1), r2 = rb.range(0, 1), r3 = rb.range(0, 1);
        const hill = run >= 2 ? false : run <= -2 ? true : r3 < hillShare(t);
        run = hill ? Math.max(0, run) + 1 : Math.min(0, run) - 1;
        let bh, bt;
        if (i === 0) { bh = 7.6; bt = 0.1; }
        else if (hill) { bh = lerp(6, 10, r1); bt = 1; }
        else { bh = lerp(8, 11, r1); bt = 1 - lerp(5.2, 6.6, r2) / bh; }
        this.B0[i] = at; this.BH[i] = bh; this.BT[i] = bt;
        at += bh;
      }
    }
  }
  TerrainC.prototype.erode = 1.4;
  // (a waymark may stand on a rolling hill, not only on a bench)
  TerrainC.prototype.markDrop = -1;
  // (the island reaches further from its summit than the mountain does: the far mesh has to as well)
  TerrainC.prototype.farHalf = 600;
  TerrainC.prototype.shapeV = SHAPE_V;
  // what is built on the Fells: courses, more of them, and one of each on the shore
  TerrainC.prototype.courses = true;
  Object.assign(TerrainC, { XZ: Terrain.XZ, YL: Terrain.YL, TILE: Terrain.TILE, TN: Terrain.TN, BOTTOM: Terrain.BOTTOM, TIERS: Terrain.TIERS });

  PA.TerrainC = TerrainC;
})(typeof globalThis !== 'undefined' ? globalThis : this);
