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
  // the Haar's tiers (town, T1..T6) by the height they start at over SUMMIT, each with the Fells' stretch it is laid as;
  // every tier but the town's ends in a stretch cliff with its lip at the next tier's start (LIPS), the last at the summit
  const SUMMIT = 200, TIERS = [[0, 'cistern'], [0.17, 'galleries', 'aviary'], [0.31, 'foundry', 'choir'], [0.45, 'foundry', 'choir'], [0.59, 'glass'], [0.73, 'crown'], [0.87, 'crown']];
  // (GEN_VERSION: which version of the Haar's generator this is; TerrainC.GEN_VERSION is the Fells'. A change to
  // TerrainC that reaches the Haar too bumps both)
  const LIPS = [62, 90, 116, 146, 174, 200], GEN_VERSION = 18;
  const SECTORS = ['L', 'C', 'R'];
  // (how far across from the C sector's line the L and R sectors' run, in metres, per tier; the lift's knee and blend)
  const SPREAD = [0, 55, 55, 55, 70, 60, 50], HL = 18, HW = 10;

  class TerrainD extends TerrainC {
    // (opts.lazy: the landmarks left for adopt() to bring, worked out off the page's thread: stream.js)
    constructor(seed, era, opts) {
      TerrainD.ERA = era || null;
      super(seed);
      TerrainD.ERA = null;
      // the cloud: a lid twelve metres deep up to the lip of the stretch cliff nearest 0.58 of the top
      const lips = this.zoneBand.map((i) => this.B0[i + 1]), c = lips.reduce((b, l) => (Math.abs(l - 0.58 * this.top) < Math.abs(b - 0.58 * this.top) ? l : b));
      this.lips = lips; this.lid = c;
      this.cloud = { lo: c - 12, hi: c + 1.5, y: c - 5 };
      // (opts.known: what a terrain of this seed laid out before found, handed back so it is not found again)
      this.benches = (opts && opts.known && opts.known.benches) || this.findBenches();
      this.graph = PA.HaarGraph ? PA.HaarGraph.plan(seed, PA.HaarGraph.facts(this)) : null;
      this.lazy = !!(opts && opts.lazy);
      this.landmarks = this.lazy ? [] : this.lands();
      if (PA.ZonesMid && this.graph) PA.ZonesMid.attach(this);
    }

    // the landmarks and the tower as a worker's terrain of the same seed made them (plan(): what it hands over), or
    // with none to be had, made here after all
    plan() { const t = PA.Tower ? PA.Tower.of(this) : null; return { landmarks: this.landmarks, tower: t && { era: t.era, seed: t.seed, x: t.x, y: t.y, z: t.z, top: t.top, gate: t.gate, foot: t.foot, boxes: t.boxes, props: t.props } }; }
    adopt(plan) {
      if (!this.lazy) return;
      this.lazy = false;
      if (!plan) { this.landmarks = this.lands(); return; }
      this.landmarks = plan.landmarks;
      if (plan.tower && PA.Tower) this._tower = Object.assign(Object.create(PA.Tower.prototype), plan.tower);
    }
    // where the tower stands: on the summit, raised on its plinth to the top lip where the summit falls short of it
    get towerAt() { const S = this.summit; return { x: S.x, y: Math.max(S.y, this.lips[this.lips.length - 1]), z: S.z }; }
    // the run's era: rolled from the seed, or as asked
    get era() { return this._era || (this._era = TerrainD.ERA || (PA.eraOf ? PA.eraOf(this.seed) : 'I')); }

    // The Fells' massif, lifted above the town so its top stands about SUMMIT high: heights over HL are stretched by one
    // factor for the seed (blended in over HW), so the shore and the town's ground lie as they did.
    base(x, z) {
      const h = super.base(x, z);
      if (this._lift === undefined) {
        this._lift = 0;
        let P = -1e9;
        for (let x = -160; x <= 160; x += 6) for (let z = -160; z <= 160; z += 6) P = Math.max(P, super.base(x, z));
        this._lift = (SUMMIT + 3 - HL) / (P - HL) - 1;
      }
      const u = h - HL;
      return u <= 0 ? h : h + this._lift * (u < HW ? (u * u) / (2 * HW) : u - HW / 2);
    }

    // the far landmarks: each anchor the planner chose, made into its silhouette (until there is a planner, the three
    // options up the island from the quay)
    lands() {
      if (!PA.Land) return [];
      // (the town's and the first tier's from zones_town.js / zones_hill.js where they can be had, else the provisional)
      const P = this.anchors ? { anchors: this.anchors, forks: this.forks || [] } : (PA.ZonesTown && this.graph && PA.ZonesTown.lands(this)) || PA.Land.provisional(this, PA.PLACES.harbour.look);
      const sea = this.harbour && this.harbour.lands ? this.harbour.lands() : { anchors: [], forks: [] };
      // (and the second and third tiers' and the Gauge's, from the planner's anchors: zones_mid.js)
      this._landP = P.anchors;
      const mid = PA.ZonesMid && this.graph ? PA.ZonesMid.anchors(this) : { anchors: [], forks: [] };
      this.forks = sea.forks.concat(P.forks, mid.forks);
      this._lands = sea.anchors.concat(P.anchors, mid.anchors);
      const n = sea.anchors.length, h = (x, z) => this.height(x, z);
      return sea.anchors.concat(P.anchors, mid.anchors).map((A, i) => (i < n ? PA.Land.make(A, this.era) : PA.Land.seat(PA.Land.make(A, this.era), h))).concat(PA.ZonesHigh ? PA.ZonesHigh.landmarks(this).map((L) => PA.Land.seat(L, h)) : []).map((L) => PA.Land.budget(L, 48));
    }
    // the sea's zones, made a slice at a time before the tiles near them are grown
    *tile(tx, tz) {
      const TL = PA.Terrain.TILE, m = 60;
      if (this.harbour && this.harbour.warm) yield* this.harbour.warm(tx * TL - m, tz * TL - m, (tx + 1) * TL + m, (tz + 1) * TL + m);
      return yield* super.tile(tx, tz);
    }
    // the landmarks stand in for the waymarks (the Fells' search still runs, for the ground it shapes)
    findMarks(r) { super.findMarks(r); return (this.marks = []); }

    // The Fells' bands, with the town's cliff first: tall, sheer, and no riser below it, so the shore runs up to its
    // foot in one long slope for the town. Above it more stretches have a riser between their cliffs, and every band
    // gets a share of slab (SLAB): the cliffs between stretches little, the risers between them most.
    bands() {
      const rb = new PA.RNG(PA.hashInt(this.seed, 31));
      this.zoneBand = []; this.SLAB = new Float64Array(80);
      // (the town: the Town Step, a riser of 8.5 to 9.25 with its bench at 14 to 18, then the Town Cliff, 12 to 14,
      // its lip at 32 to 36)
      const step = rb.range(14, 18), stepR = rb.range(8.5, 9.25), townLip = rb.range(32, 36);
      let at = -7.6, k = 0, R = rb.range(12, 14), more = false;
      this.townStep = { lip: step, rise: stepR };
      for (let i = 0; i < 80; i++) {
        const r1 = rb.range(0, 1), r2 = rb.range(0, 1), tall = rb.chance(0.25), sl = rb.range(0, 1);
        let bh, bt, slab = lerp(0.55, 0.95, sl);
        const lip = k ? LIPS[k - 1] : townLip;
        if (i === 0) { bh = 7.6; bt = 0.1; }
        else if (i === 1) { bh = step; bt = 1 - stepR / bh; slab = 0; }
        // (over the summit's cliff, the dome: no riser)
        else if (k > LIPS.length) { bh = 60; bt = 1; slab = 0; }
        else {
          bh = tall ? lerp(13, 17, r1) : lerp(9.5, 13, r1);
          let rise = lerp(6, 8.5, r2);
          if (!more || at + bh > lip - R - 3.5) {
            bh = lip - at; rise = R;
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
      const p = this.stretchAt(x, y, z);
      const e = this.harbour && this.harbour.era, iron = e === 'I' || e === 'R' || e === 'S', h = 'h_' + e + '_';
      if (p === 'cistern' && this.harbour && this.harbour.offshore(x, z)) return iron ? h + 'shoals' : 'shoals';
      if (iron && p === 'cistern') return this.harbour.F && this.harbour.F.s(x, z) > 14 ? h + 'town' : h + 'harbour';
      return iron && NAME[p] === 'h_hollows' ? h + 'hollows' : NAME[p] || p;
    }
    // the Fells' stretch at (x, z), for what is laid out there: by the tier (TIERS) it is in (TerrainC.stretchAt, once
    // the start is known)
    stretchAt(x, y, z) { return this.start ? super.stretchAt(x, y, z) : Terrain.prototype.placeAt.call(this, x, y, z); }
    // which tier (x, z) is on: 0 the town, 1..6 T1..T6, 7 the summit's dome, by the stretch cliffs below it
    tierAt(x, z) { return this.tierOf(this.bandAt(x, z)); }

    // Benches per sector: for each tier above the town and each of the sectors L, C, R (bearings from the summit, C
    // toward the start, L and R SPREAD across at the C bench's middle), the ground of that tier along the sector's line
    // (the longest unbroken run in from its lip; the line moved up to 24 m across, 40 above the cloud, to where the bench
    // best holds a zone of 30 × 40, above the cloud 24 × 60): where it starts and ends going in, its middle, and how wide
    // the tier is across the line there.
    // benches[k - 1][sector] = {k, sector, a, r0, r1, x, z, y, d, w}.
    findBenches() {
      const S = this.summit, out = [];
      const span = (k, b) => {
        let best = null, r1 = -1;
        for (let r = 6; r < 563; r += 3) {
          const on = r < 560 && this.tierAt(S.x + Math.cos(b) * r, S.z + Math.sin(b) * r) === k;
          if (on && r1 < 0) r1 = r;
          if (!on && r1 >= 0) { if (!best || r - r1 > best.r0 - best.r1) best = { r1, r0: r - 3 }; r1 = -1; }
        }
        return best;
      };
      const across = (k, a, x, z) => {
        let w = 0;
        for (const sg of [-1, 1]) for (let d = 2; d <= 80; d += 2) {
          if (this.tierAt(x - Math.sin(a) * d * sg, z + Math.cos(a) * d * sg) !== k) break;
          w += 2;
        }
        return w;
      };
      for (let k = 1; k < TIERS.length; k++) {
        const row = {};
        let mid = 0;
        for (const j of [1, 0, 2]) {
          const a0 = this.start.a + (j - 1) * Math.min(1, SPREAD[k] / Math.max(30, mid)), at = Math.max(30, mid || 150);
          let best = null;
          for (const dd of k >= 4 ? [0, -8, 8, -16, 16, -24, 24, -32, 32, -40, 40] : [0, -8, 8, -16, 16, -24, 24]) {
            const a = a0 + dd / at, m = span(k, a);
            if (!m) continue;
            const rm = (m.r0 + m.r1) / 2, x = S.x + Math.cos(a) * rm, z = S.z + Math.sin(a) * rm, w = across(k, a, x, z), d = m.r0 - m.r1;
            const sc = Math.min(d, k >= 4 ? 24 : 30) + Math.min(w, k >= 4 ? 60 : 40) - Math.abs(dd) * 0.05;
            if (!best || sc > best.sc) best = { sc, a, r0: m.r1, r1: m.r0, rm, x, z, d, w };
          }
          if (!best) { const x = S.x + Math.cos(a0) * mid, z = S.z + Math.sin(a0) * mid; best = { a: a0, r0: mid, r1: mid, rm: mid, x, z, d: 0, w: 0 }; }
          if (j === 1) mid = best.rm;
          row[SECTORS[j]] = { k, sector: SECTORS[j], a: best.a, r0: best.r0, r1: best.r1, x: best.x, z: best.z, y: this.height(best.x, best.z), d: best.d, w: best.w };
        }
        out.push(row);
      }
      return out;
    }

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
        while (room < 200) { this.heightG(qx - dx * room, qz - dz * room, g); if (g[4] >= first - 0.01) break; room += 1; }
        // and that the way out to sea is open water
        let deep = 0;
        for (let s = 12; s <= 110; s += 4) if (this.height(qx + dx * s, qz + dz * s) < -2) deep++;
        opts.push({ dx, dz, qx, qz, room, deep, w: r.range(0, 1) });
      }
      const ok = opts.filter((o) => o.room >= 90 && o.room <= 150 && o.deep > 18);
      const o = (ok.length ? ok : opts).sort((p, q) => (ok.length ? q.w - p.w : Math.abs(p.room - 120) - Math.abs(q.room - 120)))[0];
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
  // (the Haar's start is out at sea, and its first cliff is climbed by the town's roofs: its risers stay as hard as the Fells' were)
  TerrainD.prototype.easyR = null;
  TerrainD.prototype.summitPlace = 'h_summit';
  // The Haar opts out of the Fells' own rock (TerrainC.ownRock): its stretches by its own names (NAME), its cliffs the
  // Fells' without each stretch's rock, its rock painted by height as the mountain's, and no land on its benches (it
  // never lays the fields: see findStart). t_haar checks these.
  TerrainD.prototype.ownRock = false;
  TerrainD.prototype.names = NAME;
  TerrainD.prototype.shapeV = TerrainC.PLAIN_SHAPE_V;
  TerrainD.prototype.paintAt = null;
  // (the waymarks are lit: towers with fires and gates hung with lamps, to be seen through the mist)
  TerrainD.prototype.markKinds = ['tower', 'stele', 'tower', 'arch', 'tree'];
  TerrainD.prototype.palette = ['harbour', 'h_hollows', 'h_hollows', 'h_shrouds', 'h_shrouds', 'h_shrouds', 'h_crest', 'h_summit'];
  // (the far mesh reaches over the island and the sea round it)
  TerrainD.prototype.farHalf = 620;
  Object.assign(TerrainD, { XZ: Terrain.XZ, YL: Terrain.YL, TILE: Terrain.TILE, TN: Terrain.TN, BOTTOM: Terrain.BOTTOM, TIERS, LIPS, SUMMIT, SECTORS, GEN_VERSION });
  PA.TerrainD = TerrainD;
  PA.GEN_VERSION = GEN_VERSION;
})(typeof globalThis !== 'undefined' ? globalThis : this);
