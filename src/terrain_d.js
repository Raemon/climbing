// terrain_d.js — the Haar: the Fells' island, out of the sea. Pure.
// The climb begins out on the water, on a pier among rocks, and crosses the shoals to a fishing town built against
// the first cliff (harbour.js). Over everything lies a sea mist, up to a layer of cloud at the top of the third
// stretch's cliff; above it the air is clear and the mist is a sea of cloud below.
// The risers are the Fells', but many are steep hills rather than sheer cliffs: their faces lean back as they rise,
// stepping in a few hand-widths at a time, so every step leaves a thin ledge to hold and none deep enough to stand on
// (slab). Some are slab all the way up, some slab below and sheer above, or sheer below and slab above; along each
// riser the one gives way to the other, so cliff and hill come and go.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;
  const Terrain = PA.Terrain, TerrainC = PA.TerrainC, YL = Terrain.YL;
  // the stretch each of the Fells' stretches is here, and the eight the rock is painted by (see Rock.placeMountain)
  const NAME = { cistern: 'harbour', galleries: 'h_hollows', aviary: 'h_hollows', foundry: 'h_shrouds', choir: 'h_shrouds', glass: 'h_crest', crown: 'h_heights', summit: 'h_summit' };

  class TerrainD extends TerrainC {
    constructor(seed) {
      super(seed);
      // the cloud: from a few metres under the top of the third stretch's cliff to a little over it
      const top = this.B0[this.zoneBand[2] + 1];
      this.cloud = { lo: top - 8, hi: top + 1.5, y: top - 3 };
      this.landmarks = this.lands();
    }

    // the far landmarks: each anchor the planner chose, made into its silhouette (until there is a planner, the three
    // options up the island from the quay)
    lands() {
      if (!PA.Land) return [];
      const P = this.anchors ? { anchors: this.anchors, forks: this.forks || [] } : PA.Land.provisional(this, PA.PLACES.harbour.look);
      this.forks = P.forks;
      return P.anchors.map((A) => PA.Land.make(A, this.era));
    }
    // the landmarks stand in for the waymarks (the Fells' search still runs, for the ground it shapes)
    findMarks(r) { super.findMarks(r); return (this.marks = []); }

    // The Fells' bands, with the town's cliff first: tall, sheer, and no riser below it, so the shore runs up to its
    // foot in one long slope for the town. Above it more stretches have a riser between their cliffs, and every band
    // gets a share of slab (SLAB): the cliffs between stretches little, the risers between them most.
    bands() {
      const rb = new PA.RNG(PA.hashInt(this.seed, 31)), edges = Terrain.TIERS.slice(1).map((t) => t[0] * this.top);
      this.zoneBand = []; this.SLAB = new Float64Array(80);
      let at = -7.6, k = 0, R = lerp(12, 13, rb.range(0, 1)), more = false;
      for (let i = 0; i < 80; i++) {
        const r1 = rb.range(0, 1), r2 = rb.range(0, 1), tall = rb.chance(0.25), sl = rb.range(0, 1);
        let bh, bt, slab = lerp(0.55, 0.95, sl);
        if (i === 0) { bh = 7.6; bt = 0.1; }
        else {
          bh = tall ? lerp(13, 17, r1) : lerp(9.5, 13, r1);
          let rise = lerp(6, 8.5, r2);
          if (k < edges.length && (!more || at + bh > edges[k] - R / 2 - 3.5)) {
            bh = edges[k] + R / 2 - at; rise = R;
            slab = k === 0 ? 0 : lerp(0.15, 0.4, sl);
            this.zoneBand.push(i); k++; R = lerp(9.5, 12, rb.range(0, 1)); more = rb.chance(0.75);
          }
          bt = 1 - rise / bh;
        }
        this.B0[i] = at; this.BH[i] = bh; this.BT[i] = bt; this.SLAB[i] = slab;
        at += bh;
      }
    }

    placeAt(x, y, z) {
      const p = super.placeAt(x, y, z);
      if (p === 'cistern' && this.harbour && this.harbour.offshore(x, z)) return 'shoals';
      return NAME[p] || p;
    }
    // the Fells' stretch at (x, z), for what is laid out there
    stretchAt(x, y, z) { return super.placeAt(x, y, z); }

    // The climb starts out at sea, on the head of a pier, looking in at the island. The way in runs along a line of
    // the grid, so what is built on it lies square: of the four, the one whose shore leaves the most room for the town
    // between the water and the first cliff.
    findStart(r) {
      const S = this.summit, g = new Float64Array(this._g.length), first = this.zoneBand[0] + 1, opts = [];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let d = 40;
        while (d < 700 && this.height(S.x + dx * d, S.z + dz * d) > 1.0) d += 1;
        if (d >= 700) continue;
        // the shore, and how far in from it the first cliff stands
        const qx = Math.round((S.x + dx * d) / 0.5) * 0.5, qz = Math.round((S.z + dz * d) / 0.5) * 0.5;
        let room = 0;
        while (room < 120) { this.heightG(qx - dx * room, qz - dz * room, g); if (g[4] >= first - 0.01) break; room += 1; }
        // and that the way out to sea is open water
        let deep = 0;
        for (let s = 12; s <= 110; s += 4) if (this.height(qx + dx * s, qz + dz * s) < -2) deep++;
        opts.push({ dx, dz, qx, qz, room, deep, w: r.range(0, 1) });
      }
      const ok = opts.filter((o) => o.room > 26 && o.room < 90 && o.deep > 18);
      const o = (ok.length ? ok : opts).sort((p, q) => (ok.length ? q.w - p.w : Math.abs(p.room - 45) - Math.abs(q.room - 45)))[0];
      this.shore = { x: o.qx, z: o.qz, a: [-o.dx, -o.dz], room: o.room };
      this.harbour = PA.Harbour ? new PA.Harbour(this) : null;
      const st = this.harbour ? this.harbour.start : { x: o.qx + o.dx * 110, z: o.qz + o.dz * 110, y: 2.5 };
      this.start = { x: st.x, z: st.z, y: st.y, a: Math.atan2(o.dz, o.dx) };
    }

    // the town and the shoals keep everything else off them, as the flattened ground at the start would
    nearPad(x, z, more) { return super.nearPad(x, z, more) || (!!this.harbour && this.harbour.covers(x, z, more || 0)); }

    // Slab: how the riser nearest (x, z) leans back as it rises. o is heightG's output there. Writes into out at i:
    // [w: 0 sheer .. 1 slab, k: metres stepped in for each metre up, hs: height of each step, r0, r1: the part of the
    // riser (0 its foot, 1 its top) that is slab, total: how far in the top of the slab stands, key: the steps' draw]
    slab(x, z, o, out, i) {
      const U = o[4], n0 = Math.floor(U), f = U - n0, gu = Math.max(1e-3, o[6]);
      // (the riser nearer: the one at the top of this band, or the one at the top of the band below)
      const n = (1 - f) / gu < f / gu ? n0 : n0 - 1, dr = (1 - this.BT[n]) * this.BH[n];
      out[i] = 0; out[i + 5] = 0;
      if (n < 1 || o[5] < 3.2 || this.nearPad(x, z, 3)) return;
      const N = this.M, base = this.SLAB[n];
      // along each riser, slab and cliff come and go over twenty or thirty metres
      const v = 0.5 + 0.5 * N.n2(x / 34 + 13.1 + n * 3.7, z / 34 - 6.3), w = smoothstep(0.45, 0.62, v * 0.75 + base * 0.6 - 0.18);
      // (and where it fades out it stops short: a step stood back less than that would be a step the body could tell
      // from cliff only by standing on it)
      if (w < 0.3) return;
      // which part of it: all, the lower part, or the upper
      const q = N.n2(x / 51 - 2.2 + n, z / 51 + 7.7);
      const r0 = q > 0.28 ? 0.4 : 0, r1 = q < -0.28 ? 0.6 : 1;
      // how steep (a step in of a fifth to two fifths of its height) and how tall its steps
      const k = lerp(0.22, 0.42, 0.5 + 0.5 * N.n2(x / 23 + 4.4, z / 23 - 1.9));
      const hs = YL * clamp(Math.round(lerp(2, 5, 0.5 + 0.5 * N.n2(x / 17 - 8.1, z / 17 + 3.3))), 2, 5);
      const gx = -o[2], gz = o[1], gl = Math.hypot(gx, gz) || 1, along = (x * gx + z * gz) / gl;
      out[i] = w; out[i + 1] = k; out[i + 2] = hs; out[i + 3] = r0; out[i + 4] = r1;
      out[i + 6] = PA.hashInt(n * 977 + 5, Math.floor(along / 4.5));
      out[i + 5] = w * this.slabBack(out, i, dr, dr);
    }
    // how far in the face stands at y metres over the foot of a riser dr tall (out at i: as slab wrote it, w aside)
    slabBack(out, i, y, dr) {
      const k = out[i + 1], hs = out[i + 2], yS = Math.ceil((out[i + 3] * dr) / YL - 1e-6) * YL, yE = out[i + 4] * dr;
      const yy = Math.min(y, yE) - yS;
      if (yy < hs) return 0;
      const n = Math.floor(yy / hs + 1e-6), key = out[i + 6];
      let s = 0;
      // each step in is less than a block (half a metre), and a little more or less than the last
      for (let j = 1; j <= n; j++) s += Math.min(0.42, k * hs * (0.65 + 0.7 * ((PA.hashInt(j, key) & 255) / 255)));
      return s;
    }
  }
  // the risers have nubs and insets where they are sheer; where they are slab the steps are the holds
  TerrainD.prototype.slabs = true;
  // (and the sea round it is cold, but can be swum)
  TerrainD.prototype.swim = true;
  TerrainD.prototype.summitPlace = 'h_summit';
  // (the waymarks are lit: towers with fires and gates hung with lamps, to be seen through the mist)
  TerrainD.prototype.markKinds = ['tower', 'stele', 'tower', 'arch', 'tree'];
  TerrainD.prototype.palette = ['harbour', 'h_hollows', 'h_hollows', 'h_shrouds', 'h_shrouds', 'h_crest', 'h_heights', 'h_summit'];
  Object.assign(TerrainD, { XZ: Terrain.XZ, YL: Terrain.YL, TILE: Terrain.TILE, TN: Terrain.TN, BOTTOM: Terrain.BOTTOM, TIERS: Terrain.TIERS });
  PA.TerrainD = TerrainD;
})(typeof globalThis !== 'undefined' ? globalThis : this);
