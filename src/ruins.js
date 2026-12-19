// ruins.js — what people built on the mountain once, and what is left of it. Pure.
//
// The mountain is cut into sites (a few dozen metres across). Each site looks at the ground under it and builds what
// suits it: something across a crevasse (a wall to run along, a bar to swing on, a bridge with its middle fallen in),
// something in the foot of a riser (a crawl into the rock and a shaft with rungs up to the bench above, or a great
// tree to climb), or, out on a wide bench, a building: a hall, a tower, a rampart, a colonnade, a huddle of huts.
// Every one is drawn from ranges (sizes, openings, beams, a second building leaning on the first) and then ruined:
// a slope of collapse through one end, ragged tops, holes knocked through, rubble. So no two are alike.
//
// A ruin is a box of cells in the mountain's own grid. Each cell is 0 (leave the rock alone), 2 (keep open: carve the
// rock away), 3 (stone where there is rock: lining), or 4 + v (cut stone of tone v). Thin things (bars, rungs, branches)
// and trunks are boxes on their own.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp } = PA;
  const XZ = 0.5, YL = 0.25, SITE = 24;
  const ROCK = 1, AIR = 2, LINE = 3, STONE = 4;
  // Material cells (12 and up): mat in the high bits, one of eight tones in the low. Each material's tones, and the
  // shading kind (PA.Rock.K) it is drawn with; a palette may give other tones for the same slots.
  const MAT0 = 12, MAT = { plate: 0, iron: 1, brick: 2, glass: 3, lime: 4, turf: 5 };
  const MATS = [
    { id: 'plate', k: 7, tones: [0x2d2e31, 0x7d4535, 0xb39a55, 0x6e3330, 0x8c8a80, 0x262422, 0x4d5a62, 0x5c6450] }, // hull, red oxide, crane yellow, oxblood, pale deck, rust black, two container tones
    { id: 'iron', k: 8, tones: [0x3b3936, 0x2f2d2b, 0x4a4540, 0x5a4a3e, 0x34383a, 0x45403a, 0x2a2928, 0x504c46] },
    { id: 'brick', k: 9, tones: [0x9b5b46, 0x8a4f3e, 0xa66a50, 0x4a3a33, 0x7a4a3a, 0x6e3330, 0x93604c, 0x5e4038] }, // red, darker, paler, soot, burnt, oxblood
    { id: 'glass', k: 5, tones: [0x3e4a52, 0x2f3940, 0x56646a, 0x47505a, 0x384448, 0x5a6266, 0x2a3236, 0x4c585c] },
    { id: 'lime', k: 6, tones: [0xd8d2c2, 0xcfc8b4, 0xe0dccf, 0xc4bca6, 0xd2c9ae, 0xbdb7a8, 0xe4ddc8, 0xcac4b4] },
    { id: 'turf', k: 6, tones: [0x5f6e45, 0x6f7d52, 0x57653f, 0x687349, 0x4f5c3c, 0x76804f, 0x63704a, 0x5a6844] },
  ];
  const cell = (mat, tone) => MAT0 + (((typeof mat === 'string' ? MAT[mat] : mat) << 3) | ((tone || 0) & 7));
  // a cell's material (-1: not a material cell) and tone
  const cellMat = (v) => (v >= MAT0 ? (v - MAT0) >> 3 : -1);

  // one ruin as it is being drawn: boxes of cells, in order, later ones over earlier ones
  class Draft {
    constructor(T, seed, x, z) {
      this.T = T; this.r = new PA.RNG(seed); this.seed = seed; this.x = x; this.z = z;
      this.ops = []; this.extras = []; this.props = []; this.hints = []; this.kind = '';
      this.tone = this.r.int(0, 7);
      this.fall = null; // decay: (x, y, z, top) => true where the stone has come down
    }
    // a box of cells, in metres (snapped to the grid); v: what to put there; ruin: whether decay takes it
    // (v may be a material cell, PA.cell(mat, tone); slab: [nx, nz], its tops to be held, never stood on, sliding
    // that way; cells the mask reserves at the time are left as they were)
    put(x0, x1, y0, y1, z0, z1, v, ruin, slab) {
      if (x1 < x0) [x0, x1] = [x1, x0];
      if (z1 < z0) [z0, z1] = [z1, z0];
      this.ops.push({ x0, x1, y0, y1, z0, z1, v: v === undefined ? STONE + this.tone : v, ruin: ruin !== false, slab: slab || null, mask: this.mask || null });
    }
    // reserve(m): from now on, nothing put or decayed touches a cell where m(i, k, j) (or m.has(i, k, j)) is true
    reserve(m) { this.mask = !m ? null : typeof m === 'function' ? m : (i, k, j) => m.has(i, k, j); }
    stone(x0, x1, y0, y1, z0, z1, ruin) { this.put(x0, x1, y0, y1, z0, z1, STONE + this.tone, ruin); }
    clear(x0, x1, y0, y1, z0, z1) { this.put(x0, x1, y0, y1, z0, z1, 0, false); }
    open(x0, x1, y0, y1, z0, z1) { this.put(x0, x1, y0, y1, z0, z1, AIR, false); }
    bar(x0, x1, y0, y1, z0, z1, kind) { this.extras.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0, y1, z0: Math.min(z0, z1), z1: Math.max(z0, z1), kind: kind || 'bar', thin: true }); }
    hint(x, y, z, id, r) { this.hints.push({ x, y: y + 1, z, r: r || 3, id }); }

    // the ruin as cells
    finish() {
      if (!this.ops.length && !this.extras.length && !this.props.length) return null;
      let i0 = 1e9, i1 = -1e9, j0 = 1e9, j1 = -1e9, k0 = 1e9, k1 = -1e9;
      const cells = (o) => [Math.round(o.x0 / XZ), Math.round(o.x1 / XZ) - 1, Math.round(o.z0 / XZ), Math.round(o.z1 / XZ) - 1, Math.round(o.y0 / YL), Math.round(o.y1 / YL) - 1];
      for (const o of this.ops) {
        const c = (o.c = cells(o));
        if (c[1] < c[0] || c[3] < c[2] || c[5] < c[4]) { o.c = null; continue; }
        i0 = Math.min(i0, c[0]); i1 = Math.max(i1, c[1]); j0 = Math.min(j0, c[2]); j1 = Math.max(j1, c[3]); k0 = Math.min(k0, c[4]); k1 = Math.max(k1, c[5]);
      }
      const out = { kind: this.kind, x: this.x, z: this.z, extras: this.extras, props: this.props, hints: this.hints, bb: null, occ: null, box: null };
      if (i0 <= i1) {
        const ni = i1 - i0 + 1, nj = j1 - j0 + 1, nk = k1 - k0 + 1, occ = new Uint8Array(ni * nj * nk);
        const slabs = [], sl = this.ops.some((o) => o.slab) ? new Uint16Array(occ.length) : null;
        for (const o of this.ops) {
          const c = o.c;
          if (!c) continue;
          const m = o.mask, fall = o.v >= STONE && o.ruin && this.fall, s = o.slab ? (slabs.push(o.slab), slabs.length) : 0;
          if (!m && !fall) { for (let k = c[4]; k <= c[5]; k++) for (let j = c[2]; j <= c[3]; j++) { const q = ((k - k0) * nj + (j - j0)) * ni + (c[0] - i0); occ.fill(o.v, q, q + c[1] - c[0] + 1); if (sl) sl.fill(o.v ? s : 0, q, q + c[1] - c[0] + 1); } continue; }
          for (let k = c[4]; k <= c[5]; k++) for (let j = c[2]; j <= c[3]; j++) for (let i = c[0]; i <= c[1]; i++) {
            if (m && m(i, k, j)) continue;
            if (fall && !(this.mask && this.mask(i, k, j)) && this.fall((i + 0.5) * XZ, (k + 0.5) * YL, (j + 0.5) * XZ, o.y1)) continue;
            const q = ((k - k0) * nj + (j - j0)) * ni + (i - i0);
            occ[q] = o.v;
            if (sl) sl[q] = o.v ? s : 0;
          }
        }
        out.bb = { i0, i1, j0, j1, k0, k1 }; out.occ = occ;
        if (sl) { out.sl = sl; out.slabs = slabs; }
      }
      // how far it reaches, in metres (things standing on their own too)
      let x0 = i0 * XZ, x1 = (i1 + 1) * XZ, z0 = j0 * XZ, z1 = (j1 + 1) * XZ;
      for (const e of this.extras) { x0 = Math.min(x0, e.x0); x1 = Math.max(x1, e.x1); z0 = Math.min(z0, e.z0); z1 = Math.max(z1, e.z1); }
      for (const p of this.props) {
        const xs = p.parts ? p.parts.flatMap((q) => (q.k === 'sheet' ? [q.c[0]] : [q.a[0], q.b[0]])).map((v) => v + p.x) : [p.x === undefined ? p.ax : p.x];
        const zs = p.parts ? p.parts.flatMap((q) => (q.k === 'sheet' ? [q.c[2]] : [q.a[2], q.b[2]])).map((v) => v + p.z) : [p.z === undefined ? p.az : p.z];
        x0 = Math.min(x0, ...xs) ; x1 = Math.max(x1, ...xs); z0 = Math.min(z0, ...zs); z1 = Math.max(z1, ...zs);
      }
      out.box = { x0, x1, z0, z1 };
      return out;
    }
  }

  const snap = (v) => Math.round(v / XZ) * XZ;
  const snapY = (v) => Math.round(v / YL) * YL;

  // which scenes each stretch has, and how often
  const SCENES = {
    cistern: { camp: 3, ladder: 2, pack: 2, memorial: 1, quarry: 1 },
    galleries: { quarry: 3, garden: 2, camp: 2, shrine: 1, ladder: 1 },
    aviary: { bones: 2, shrine: 2, camp: 1, memorial: 1, pack: 1 },
    foundry: { bones: 3, quarry: 2, camp: 1, pack: 2 },
    choir: { shrine: 3, garden: 3, memorial: 1, camp: 1 },
    glass: { memorial: 3, camp: 2, pack: 2, ladder: 1, bones: 1 },
    crown: { memorial: 3, shrine: 2, camp: 1, pack: 2 },
    summit: { shrine: 1 },
  };
  // in a wild place (the Fells) nothing built, and no ladders: only what climbers leave behind them
  const WILD_SCENES = { camp: 2, pack: 2, bones: 1 };
  // how often a site has a broken ledge, stretch by stretch
  const LEDGES = { cistern: 0.5, galleries: 1, aviary: 0.7, foundry: 1, choir: 0.7, glass: 0.7, crown: 0.6, summit: 0 };
  // those that stand at the foot of a riser
  const RISER_SCENES = new Set(['memorial', 'shrine', 'ladder', 'pack']);

  // Small things that are only to be seen, not touched: wood, cloth, iron, bone, rope. Gathered into one prop,
  // { type: 'bits', x, y, z, parts }, its parts placed from (x, y, z) so the whole can be set down on the rock as it
  // turns out to be under (x, z). Points are given as [x, z] in the world and a height above y.
  class Bits {
    // settle: whether to set it down on the rock where it lies (false: it hangs from, or stands on, something built)
    constructor(D, x, y, z, settle) { this.D = D; this.x = x; this.y = y; this.z = z; this.parts = []; this.settle = settle !== false; }
    v(p, h) { return [p[0] - this.x, h, p[1] - this.z]; }
    pole(p, hp, q, hq, r, m) { this.parts.push({ k: 'pole', a: this.v(p, hp), b: this.v(q, hq), r, m }); }
    box(x0, z0, x1, z1, y0, y1, m) { this.parts.push({ k: 'box', a: [x0 - this.x, y0, z0 - this.z], b: [x1 - this.x, y1, z1 - this.z], m }); }
    rock(p, r, h, m) { this.parts.push({ k: 'rock', a: [p[0] - r - this.x, 0, p[1] - r - this.z], b: [p[0] + r - this.x, h, p[1] + r - this.z], m }); }
    // stones piled one on another, each smaller
    stack(p, n, r) { let y = 0; for (let i = 0; i < n; i++) { const s = r * (1 - i * 0.18), h = s * 1.1; this.parts.push({ k: 'rock', a: [p[0] - s - this.x, y, p[1] - s - this.z], b: [p[0] + s - this.x, y + h, p[1] + s - this.z], m: 'stone' }); y += h * 0.85; } }
    // a flat sheet (or a slab, given a thickness) centred over p at height h, lying along U and V (unit vectors; a
    // two-vector is taken as lying flat)
    sheet(p, h, U, V, hu, hv, m, upright, th) {
      const u3 = U.length === 2 ? [U[0], 0, U[1]] : U, v3 = V.length === 2 ? [V[0], 0, V[1]] : V;
      this.parts.push({ k: 'sheet', c: this.v(p, h), u: u3, v: v3, hu, hv, t: th || 0.01, m, upright: !!upright });
    }
    done() { if (this.parts.length) this.D.props.push({ type: 'bits', x: this.x, y: this.y, z: this.z, parts: this.parts, settle: this.settle }); this.parts = []; }
  }

  class Ruins {
    constructor(T) { this.T = T; this.seed = PA.hashInt(T.seed, 9001); this.sites = new Map(); }

    // every ruin reaching into the rectangle
    inRect(x0, z0, x1, z1) {
      const out = [], m = 26;
      for (let si = Math.floor((x0 - m) / SITE); si <= Math.floor((x1 + m) / SITE); si++) {
        for (let sj = Math.floor((z0 - m) / SITE); sj <= Math.floor((z1 + m) / SITE); sj++) {
          for (const R of this.site(si, sj)) { const b = R.box; if (b.x1 > x0 && b.x0 < x1 && b.z1 > z0 && b.z0 < z1) out.push(R); }
        }
      }
      // (in each site's order across them all: the high zones' pieces by their layer, the site's own, then the harbour's)
      const rank = (R) => (R.high ? R.layer || 0 : R.harbour || R.lazy ? 4 : 3);
      return out.sort((a, b) => rank(a) - rank(b));
    }

    // Works out, a little at a time (it yields after each piece), everything that ruinsIn will need for the
    // rectangle: the broken ledges round about, the courses (where there are any), each after those it must keep
    // clear of, then the sites themselves. Each is kept, so what was worked out here is not worked out again, and how
    // it comes out does not depend on the order it was worked out in.
    *warm(x0, z0, x1, z1) {
      const m = 26, si0 = Math.floor((x0 - m) / SITE), si1 = Math.floor((x1 + m) / SITE), sj0 = Math.floor((z0 - m) / SITE), sj1 = Math.floor((z1 + m) / SITE);
      // (first what the land lays out over the ground all of those look at: the Fells' crossings)
      if (this.T.warmCrossings) yield* this.T.warmCrossings(x0 - m - 7 * SITE, z0 - m - 7 * SITE, x1 + m + 7 * SITE, z1 + m + 7 * SITE);
      for (let si = si0 - 1; si <= si1 + 1; si++) for (let sj = sj0 - 1; sj <= sj1 + 1; sj++) if (!this.has('ledges', si, sj)) { yield* this.ledgeWarm(si, sj); yield; }
      if (this.T.courses) for (let si = si0 - 2; si <= si1 + 2; si++) for (let sj = sj0 - 2; sj <= sj1 + 2; sj++) yield* this.warmCourse(si, sj);
      for (let si = si0; si <= si1; si++) for (let sj = sj0; sj <= sj1; sj++) if (!this.has('sites', si, sj)) { if (this.ready) yield* this.ready(si, sj); this.site(si, sj); yield; }
    }
    has(what, si, sj) { return !!this[what] && this[what].has(si + ',' + sj); }

    site(si, sj) {
      const key = si + ',' + sj;
      let s = this.sites.get(key);
      if (!s) { s = this.grow(si, sj); this.sites.set(key, s); }
      return s;
    }

    // what the ground at (x, z) is like, for choosing what to build there
    // whether (x, z) is in one of the Fells' fields (TerrainC: the Terraces' pillars, the Vents' fissures), where
    // nothing is left lying about and no ledge has fallen away
    inField(x, z) { return !!(this.T.fieldHere && this.T.fieldHere(x, z)); }
    // (which way is uphill: on a top laid flat (TerrainC's), the way up the bench)
    ground(x, z) {
      const T = this.T, o = T.heightG(x, z), f = o[4] - Math.floor(o[4]), gu = Math.max(1e-3, o[6]), gl = Math.hypot(o[1], o[2]);
      const U = PA.Terrain.UDIR, flat = gl < 1e-9 && o[PA.Terrain.LAID] === 1;
      const nx = flat ? o[U] : o[1] / (gl || 1), nz = flat ? o[U + 1] : o[2] / (gl || 1);
      return { h: o[0], drop: o[5], gu, above: (1 - f) / gu, below: f / gu, nx, nz, crev: T.crevasseAt(x, z) };
    }

    grow(si, sj) {
      const T = this.T, seed = PA.hashInt(this.seed, si * 7919 + sj * 104729), r = new PA.RNG(seed), out = [];
      // a waymark on this site is built first, and nothing else is built close round it
      for (const m of T.marks || []) {
        if (Math.floor(m.x / SITE) !== si || Math.floor(m.z / SITE) !== sj) continue;
        const D = new Draft(T, PA.hashInt(seed, 0x77 + m.n), m.x, m.z);
        this.waymark(D, m);
        const R = D.finish();
        if (R) out.push(R);
      }
      // a broken ledge first, the mountain's own, and what was built goes round it; unless one on a neighbouring
      // site (one before it, by the order of the sites) has come so near that the two would run into each other
      const L = this.ledgeAt(si, sj);
      if (L && !this.crowds(out, L, 1.5) && ![[-1, -1], [-1, 0], [-1, 1], [0, -1]].some(([a, b]) => { const o = this.ledgeAt(si + a, sj + b); return o && this.crowds([o], L, 2); })) out.push(L);
      // then, where the land is laid out in courses (courses.js), this site's, if it has room
      if (T.courses) { const C = this.courseAt(si, sj); if (C && this.courseFits(si, sj, C, out)) out.push(C); }
      this.more(si, sj, seed, out);
      this.along(si, sj, seed, out);
      this.scene(si, sj, seed, out);
      return out;
    }

    // (where there are no courses, nothing stands in one: courses.js says otherwise for the Fells)
    coursed() { return false; }
    nearMark(x, z, d) { for (const m of this.T.marks || []) if (Math.hypot(x - m.x, z - m.z) < d) return true; return false; }
    // whether a ruin R comes within m metres of any in out
    crowds(out, R, m) { return out.some((o) => o.box.x0 < R.box.x1 + m && R.box.x0 < o.box.x1 + m && o.box.z0 < R.box.z1 + m && R.box.z0 < o.box.z1 + m); }

    // what used to be all that grew on a site: a building, or something across a crevasse or against a riser
    more(si, sj, seed, out) {
      const T = this.T, r = new PA.RNG(seed);
      if (!r.chance(0.95)) return;
      // a crevasse running through the site is the first thing to build over
      let cv = null;
      for (let i = 0; i < 60 && !cv; i++) {
        const x = (si + r.range(0.1, 0.9)) * SITE, z = (sj + r.range(0.1, 0.9)) * SITE, C = T.crevasseAt(x, z);
        if (C.inside && C.depth > 8 && C.hw > 0.9) cv = [x, z];
      }
      // (in a wild place (the Fells) nothing is built: only an old tree now and then at a riser's foot)
      const first = T.wild ? 'riser' : cv && r.chance(0.8) ? 'cross' : r.chance(0.72) ? 'bench' : 'riser';
      for (let tries = 0; tries < 12 && !out.some((o) => o.kind !== 'ledge' && !o.course); tries++) {
        // if what was wanted will not fit anywhere here, settle for something else
        const want = tries < 6 || T.wild ? first : first === 'bench' ? 'riser' : 'bench';
        let x = cv && want === 'cross' ? cv[0] : (si + r.range(0.15, 0.85)) * SITE, z = cv && want === 'cross' ? cv[1] : (sj + r.range(0.15, 0.85)) * SITE;
        let g = this.ground(x, z);
        if (g.h < 2.5 || g.drop < 3) continue;
        // move to where the kind of thing wanted would stand: the middle of the bench, or the foot of the riser
        if (want === 'bench') { const m = (g.above - g.below) / 2; x += g.nx * m; z += g.nz * m; }
        else if (want === 'riser') { const m = g.above - r.range(1.2, 2.0); x += g.nx * m; z += g.nz * m; }
        x = snap(x); z = snap(z);
        if (T.nearPad(x, z, 12) || this.nearMark(x, z, 16)) continue;
        g = this.ground(x, z);
        const D = new Draft(T, PA.hashInt(seed, tries + 1), x, z);
        let ok = false;
        if (want === 'cross') ok = g.crev.hw > 0 && this.crossing(D, g);
        else if (g.crev.hw > 0) ok = false;
        else if (want === 'riser') ok = g.drop > 5 && g.above > 0.7 && g.above < 2.4 && this[T.wild ? 'tree' : r.pick(['cave', 'cave', 'cave', 'tree', 'tree', 'facing', 'facing', 'scaffold', 'scaffold', 'scaffold'])](D, g);
        else ok = this.building(D, g);
        if (!ok) continue;
        const R = D.finish();
        if (R && !this.crowds(out, R, 1) && !this.coursed(si, sj, R)) out.push(R);
      }
      // high up, where the benches are narrow and little else fits, a second thing against a riser
      const top = T.summit ? (T.height((si + 0.5) * SITE, (sj + 0.5) * SITE) / T.summit.y - 0.66) / 0.1 : 0;
      for (let tries = 0; tries < 12 && out.length < (top > 1.5 ? 3 : 2) && r.chance(Math.min(1, top)); tries++) {
        let x = (si + r.range(0.15, 0.85)) * SITE, z = (sj + r.range(0.15, 0.85)) * SITE, g = this.ground(x, z);
        if (g.h < 2.5 || g.drop < 5) continue;
        const m = g.above - r.range(1.2, 2.0);
        x = snap(x + g.nx * m); z = snap(z + g.nz * m);
        if (T.nearPad(x, z, 12) || this.nearMark(x, z, 16)) continue;
        g = this.ground(x, z);
        if (g.crev.hw > 0 || g.above < 0.7 || g.above > 2.4) continue;
        const D = new Draft(T, PA.hashInt(seed, tries + 101), x, z);
        if (!this[T.wild ? 'tree' : r.pick(['scaffold', 'scaffold', 'facing', 'facing', 'cave', 'cave', 'tree'])](D, g)) continue;
        const R = D.finish();
        if (R && !this.crowds(out, R, 2) && !this.coursed(si, sj, R)) out.push(R);
      }
    }

    // the uphill direction snapped to an axis: [ax, az] and the one across it
    axes(g) {
      const along = Math.abs(g.nx) > Math.abs(g.nz) ? [Math.sign(g.nx), 0] : [0, Math.sign(g.nz)];
      return { a: along, b: [-along[1], along[0]], cos: Math.abs(g.nx * along[0] + g.nz * along[1]) };
    }

    // ------------------------------------------------------------ across a crevasse
    crossing(D, g) {
      const T = this.T, r = D.r, C = g.crev, { a, b, cos } = this.axes(g);
      if (cos < 0.75) return false;
      // the middle of the slot, and the rims either side along the crossing axis
      const cx = snap(D.x - g.nx * C.off), cz = snap(D.z - g.nz * C.off), half = C.hw / cos;
      const at = (t, s) => [cx + a[0] * t + b[0] * s, cz + a[1] * t + b[1] * s];
      const rimA = T.height(...at(-half - 0.6, 0)), rimB = T.height(...at(half + 0.6, 0)), floor = T.height(cx, cz);
      if (Math.abs(rimA - rimB) > 1.6 || Math.min(rimA, rimB) - floor < 6) return false;
      const rim = Math.max(rimA, rimB), wide = C.hw > 2.4;
      const box = (t0, t1, s0, s1, y0, y1, fn) => { const p = at(t0, s0), q = at(t1, s1); (fn || D.stone).call(D, p[0], q[0], y0, y1, p[1], q[1]); };
      const pick = wide ? r.pick(['wall', 'bars', 'bridge', 'bars', 'wall']) : r.pick(['bridge', 'bridge', 'bars']);
      D.fall = this.decay(D, cx, cz, rim, 0.5);
      if (pick === 'wall') {
        // a wall left standing across the gap: too tall to get onto without hands, long enough to run along
        D.kind = 'span wall';
        const L = snap(half + 2.5), top = snapY(rim + r.range(4.6, 5.4));
        D.fall = null;
        box(-L, L, 0, 0.5, floor - 1, top);
        const s = r.chance(0.5) ? 1.3 : -0.8;
        D.hint(...at(-L + 0.5, s).slice(0, 1), rim, at(-L + 0.5, s)[1], 'wallrun');
        D.hint(...at(L - 0.5, s).slice(0, 1), rim, at(L - 0.5, s)[1], 'wallrun');
      } else if (pick === 'bars') {
        // two stone posts on the rims, and a bar between them to swing across on
        D.kind = 'bar crossing';
        const L = snap(half + 1.0), ph = rim + 2.75, by = snapY(rim) + 2.15;
        D.fall = null;
        box(-L - 1, -L, -0.5, 0.5, rimA - 2, ph); box(L, L + 1, -0.5, 0.5, rimB - 2, ph);
        const p = at(-L, 0), q = at(L, 0);
        D.bar(p[0] - b[0] * 0.04 - a[0] * 0.02, q[0] + b[0] * 0.04 + a[0] * 0.02, by - 0.08, by, p[1] - b[1] * 0.04 - a[1] * 0.02, q[1] + b[1] * 0.04 + a[1] * 0.02);
        for (const t of [-L - 1.2, L + 1.2]) { const h = at(t, 0.9); D.hint(h[0], rim, h[1], 'bar'); }
      } else {
        // a bridge whose middle has fallen into the slot: the ends still stand on their piers
        D.kind = 'broken bridge';
        const L = snap(half + 1.5), gap = wide ? r.range(2.6, 3.8) : r.range(1.0, 2.0), w = r.pick([1.0, 1.5, 1.5, 2.0]), deck = snapY(rim);
        const e = Math.max(0.5, snap(half - gap / 2));
        for (const [t0, t1] of [[-L - 1, -e], [e, L + 1]]) {
          box(t0, t1, -w / 2, w / 2, deck - 0.5, deck);
          box(t0, t1, -w / 2 - 0.5, -w / 2, deck, deck + 0.5); box(t0, t1, w / 2, w / 2 + 0.5, deck, deck + 0.5);
          const tp = t0 < 0 ? t1 - 1 : t0; box(tp, tp + 1, -w / 2, w / 2, floor - 1, deck - 0.5);
        }
        // a few stones of the fallen middle on the floor of the slot
        for (let i = 0; i < 4; i++) { const t = r.range(-e, e), s = r.range(-1, 1); box(t, t + r.pick([0.5, 1]), s, s + 1, floor - 0.5, floor + r.pick([0.25, 0.5, 0.75]), D.stone); }
        const h = at(-L - 1.2, 0); D.hint(h[0], rim, h[1], 'leap');
        const h2 = at(L + 1.2, 0); D.hint(h2[0], rim, h2[1], 'leap');
      }
      // and down in the slot: the way out is a climb, or a long walk; going in is a drop to roll out of
      const d = at(-half - 0.8, 2.5); D.hint(d[0], rim, d[1], wide ? 'roll' : 'leap', 2.2);
      return true;
    }

    // ------------------------------------------------------------ at the foot of a riser
    // a crawl into the rock (lined with old stone), then a shaft with rungs up to the bench above
    cave(D, g) {
      const T = this.T, r = D.r, { a, b, cos } = this.axes(g);
      if (cos < 0.8) return false;
      D.kind = 'shaft';
      const yf = snapY(T.height(D.x, D.z)), top = yf + g.drop + 1.5, depth = snap(g.above + r.range(2.5, 4.5)), ch = r.pick([1.0, 1.25, 1.25]);
      const at = (t, s) => [D.x + a[0] * t + b[0] * s, D.z + a[1] * t + b[1] * s];
      const box = (t0, t1, s0, s1, y0, y1, v) => { const p = at(t0, s0), q = at(t1, s1); D.put(p[0], q[0], y0, y1, p[1], q[1], v, false); };
      // the stone lining the tunnel, then the tunnel itself
      box(-0.5, depth, -1.0, 1.0, yf - 0.5, yf + ch + 0.5, LINE);
      box(-0.5, depth, -0.5, 0.5, yf, yf + ch, AIR);
      // the shaft: three cells square, a little crooked
      const sx = r.pick([-0.5, 0, 0]);
      box(depth - 0.5, depth + 1.0, sx - 0.75 - 0.5, sx + 0.75 + 0.5, yf - 0.5, top, LINE);
      box(depth - 0.5 + 0.0, depth + 1.0 - 0.0, sx - 0.75, sx + 0.75, yf, top + 2, AIR);
      // rungs on the far wall, an arm's length apart
      let y = yf + r.range(0.9, 1.3);
      while (y < top - 1.0) {
        const p = at(depth + 0.78, sx - 0.6), q = at(depth + 0.88, sx + 0.6);
        D.bar(p[0], q[0], y - 0.07, y, p[1], q[1], 'rung');
        y += r.range(0.65, 0.75);
      }
      const m = at(-1.5, 0); D.hint(m[0], yf, m[1], 'crouch', 2.5);
      return true;
    }

    // an old tree at the foot of a riser, taller than it: climb the branches and step across at the top
    tree(D, g) {
      const T = this.T, r = D.r;
      if (g.above < 1.1 || g.above > 2.2) return false;
      // (none in a stretch whose cliffs are to be climbed by the hands: W.crag.bare)
      if (T.W && T.W.crag && T.W.crag.bare && T.W.crag.bare[T.tierOf(T.bandAt(D.x, D.z))]) return false;
      D.kind = 'climbing tree';
      const x = snap(D.x) + 0.25, z = snap(D.z) + 0.25, y0 = T.height(x, z), top = y0 + g.drop + r.range(0.6, 1.6), tw = r.pick([0.25, 0.3, 0.35]);
      D.extras.push({ x0: x - tw, x1: x + tw, y0: y0 - 1, y1: top, z0: z - tw, z1: z + tw, kind: 'trunk', thin: false });
      const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
      let y = y0 + r.range(1.4, 1.9), d = r.int(0, 3);
      while (y < top - 0.3) {
        const [dx, dz] = dirs[d], L = r.range(0.8, 1.5), th = r.range(0.07, 0.11);
        const ax = x + dx * tw, az = z + dz * tw, bx = x + dx * (tw + L), bz = z + dz * (tw + L);
        D.bar(dx ? ax : x - th, dx ? bx : x + th, y - th * 1.4, y, dz ? az : z - th, dz ? bz : z + th, 'branch');
        y += r.range(0.55, 0.9);
        d = (d + r.pick([1, 1, 2, 3])) & 3;
      }
      D.props.push({ type: 'tree', veg: 'broadleaf', x, y: top - 1.6, z, s: r.range(1.3, 1.8), crown: true });
      D.hint(x - g.nx * 1.2, y0, z - g.nz * 1.2, 'holds', 2.5);
      return true;
    }

    // a riser faced with dressed stone: straight and blank, with nothing to hold. Run along it.
    // Its top is the bench above, so it adds no step to stand on.
    facing(D, g) {
      const T = this.T, r = D.r, { a, b, cos } = this.axes(g);
      if (cos < 0.88) return false;
      D.kind = 'facing';
      const L = snap(r.range(4, 7.5)), t0 = snap(g.above - 0.25), y0 = T.height(D.x, D.z);
      const at = (t, s) => [D.x + a[0] * t + b[0] * s, D.z + a[1] * t + b[1] * s];
      for (let s = -L; s < L; s += XZ) {
        const up = at(g.above + 2.5, s + 0.25), top = snapY(T.height(up[0], up[1]));
        if (top < y0 + 4) continue;
        const p = at(t0, s), q = at(t0 + 2.0, s + XZ);
        D.put(p[0], q[0], y0 - 2.5, top, p[1], q[1], undefined, false);
      }
      const h1 = at(t0 - 1.0, -L - 0.5), h2 = at(t0 - 1.0, L + 0.5);
      D.hint(h1[0], y0, h1[1], 'wallrun'); D.hint(h2[0], y0, h2[1], 'wallrun');
      return true;
    }

    // what is left of a scaffold: timbers set across the face, one above another, too far apart to reach between
    scaffold(D, g) {
      const T = this.T, r = D.r, C = T.C, { a, b, cos } = this.axes(g);
      if (cos < 0.75) return false;
      D.kind = 'scaffold';
      // each beam stands off the face where it is at that height: further out up high, where the face leans out
      const lean = C.lean(D.x + g.nx * g.above, D.z + g.nz * g.above);
      const y0 = T.height(D.x, D.z), top = y0 + g.drop;
      const at = (tt, s) => [D.x + a[0] * tt + b[0] * s, D.z + a[1] * tt + b[1] * s];
      let y = y0 + 2.15, s0 = r.range(-1, 1), n = 0;
      while (y < top - 0.9) {
        const t = g.above - 0.55 - lean * Math.pow((y - y0) / g.drop, 1.6), L = r.range(1.2, 2.2), p = at(t - 0.045, s0 - L), q = at(t + 0.045, s0 + L);
        D.bar(p[0], q[0], y - 0.09, y, p[1], q[1], 'beam');
        y += r.range(1.6, 2.0); s0 += r.range(-1.2, 1.2); n++;
      }
      if (!n) return false;
      const h = at(g.above - 1.85, 0); D.hint(h[0], y0, h[1], 'bar');
      return true;
    }

    // ------------------------------------------------------------ out on a bench
    building(D, g) {
      const r = D.r;
      // how far each kind reaches up and down the bench (its length lies along the bench): the biggest that fits
      const DEPTH = { hall: 6.5, huts: 6, tower: 3.5, colonnade: 3.5, rampart: 2.5, arch: 1.5, stub: 1.5, hut: 2.5, wall: 1.5 };
      const room = Math.min(g.above - 2.5, g.below - 0.5), fits = Object.keys(DEPTH).filter((k) => DEPTH[k] <= room);
      if (!fits.length) return false;
      // some are built more often than others
      const WEIGHT = { hall: 3, huts: 1, tower: 1.5, colonnade: 2.5, rampart: 2, arch: 3, stub: 1, hut: 1, wall: 3.5 };
      let sum = 0;
      for (const k of fits) sum += WEIGHT[k];
      let pickW = r.range(0, sum), kind = fits[0];
      for (const k of fits) { pickW -= WEIGHT[k]; if (pickW <= 0) { kind = k; break; } }
      const depth = DEPTH[kind];
      // keep clear of the riser above (nothing here should make a step up it) and off the edge below
      if (g.above < depth + 2.5 || g.below < depth + 0.5) return false;
      const T = this.T, x = snap(D.x), z = snap(D.z), yf = snapY(T.height(x, z)), { a } = this.axes(g);
      // u runs along the bench, v up it; either way round
      const rot = a[0] !== 0, fl = r.chance(0.5) ? 1 : -1;
      const P = (u, v) => (rot ? [x + v * fl, z + u] : [x + u * fl, z + v]);
      const B = (u0, u1, y0, y1, v0, v1, fn, ...rest) => { const p = P(u0, v0), q = P(u1, v1); (fn || D.stone).call(D, p[0], q[0], y0, y1, p[1], q[1], ...rest); };
      const ctx = { D, r, x, z, yf, P, B, T };
      D.kind = kind;
      this[kind](ctx);
      // sometimes something else was built against it
      if (depth >= 3.5 && r.chance(0.35)) {
        const o = r.pick(['tower', 'colonnade']), du = r.pick([-1, 1]) * r.range(6, 9);
        const P2 = (u, v) => P(u + du, v + r.range(-0.5, 0.5));
        const sub = Object.assign({}, ctx, { P: P2, B: (u0, u1, y0, y1, v0, v1, fn, ...rest) => { const p = P2(u0, v0), q = P2(u1, v1); (fn || D.stone).call(D, p[0], q[0], y0, y1, p[1], q[1], ...rest); } });
        this[o](sub, true);
        D.kind += ' + ' + o;
      }
      D.fall = this.decay(D, x, z, yf, r.range(0.4, 1));
      // rubble round about
      for (let i = r.int(3, 9); i > 0; i--) {
        const u = r.range(-10, 10), v = r.range(-depth, depth), s = r.pick([0.5, 0.5, 1.0]), p = P(snap(u), snap(v)), gy = snapY(T.height(p[0], p[1]));
        D.stone(p[0], p[0] + s, gy - 0.5, gy + r.pick([0.25, 0.5, 0.5, 0.75]), p[1], p[1] + s, false);
      }
      return true;
    }

    // a roofless hall: long walls (one left blank, to run along), doors, a row of windows, beams across the top
    hall(c) {
      const { D, r, yf, B } = c, W = snap(r.range(3.5, 7.5)), L = snap(r.range(3, 5.5)), H = snapY(r.range(4.5, 6.5)), th = r.pick([0.5, 0.5, 1.0]);
      // floor, cleared inside
      B(-W, W, yf - 1, yf, -L, L); B(-W + th, W - th, yf, yf + H + 1, -L + th, L - th, D.open);
      // walls, down to below the ground
      B(-W, W, yf - 2.5, yf + H, -L, -L + th); B(-W, W, yf - 2.5, yf + H, L - th, L);
      B(-W, -W + th, yf - 2.5, yf + H, -L, L); B(W - th, W, yf - 2.5, yf + H, -L, L);
      // a door in an end wall, a low arch in the other (crawl through), windows in one long wall
      const dw = r.pick([1.0, 1.5]), dv = snap(r.range(-L + 1.5, L - 1.5 - dw));
      B(-W - 0.1, -W + th + 0.1, yf, yf + snapY(r.range(2.0, 2.75)), dv, dv + dw, D.clear);
      const av = snap(r.range(-L + 1.5, L - 2.5));
      B(W - th - 0.1, W + 0.1, yf, yf + 1.25, av, av + 1.0, D.clear);
      D.hint(...this.pt(c, W + 1.2, av + 0.5), 'crouch');
      const wy = yf + snapY(r.range(2.25, 3.0)), wh = r.pick([0.75, 1.0, 1.25]), ww = r.pick([0.5, 1.0]);
      for (let u = -W + 1.5 + r.range(0, 1); u < W - 1.5 - ww; u += snap(r.range(1.5, 3))) B(u, u + ww, wy, wy + wh, L - th - 0.1, L + 0.1, D.clear);
      // the blank wall: something to run along
      D.hint(...this.pt(c, -W - 0.8, -L - 0.9), 'wallrun');
      // beams across the top, some fallen
      const by = yf + H - 0.25;
      for (let u = -W + 1.25 + r.range(0, 0.75); u < W - 1; u += r.range(1.1, 2.2)) {
        if (r.chance(0.3)) continue;
        const p = c.P(u, -L + th), q = c.P(u + 0.1, L - th);
        D.bar(p[0], q[0], by - 0.12, by, p[1], q[1], 'beam');
      }
    }

    // a square tower with a low door, rungs inside, landings, crenels
    tower(c, small) {
      const { D, r, yf, B } = c, S = small ? snap(r.range(1.5, 2.0)) : snap(r.range(2.0, 3.0)), H = snapY(small ? r.range(6, 8) : r.range(8.5, 13)), th = 0.5;
      B(-S, S, yf - 2.5, yf + H, -S, S); B(-S + th, S - th, yf, yf + H + 1, -S + th, S - th, D.open);
      B(-S, S, yf - 1, yf, -S, S);
      // the way in: a hole to crawl through
      const dv = snap(r.range(-S + 0.5, S - 1.5));
      B(-S - 0.1, -S + th + 0.1, yf, yf + 1.25, dv, dv + 1.0, D.clear);
      D.hint(...this.pt(c, -S - 1.2, dv + 0.5), 'crouch');
      // windows high up, and crenels along the top
      for (let y = yf + 3.5; y < yf + H - 1.5; y += r.range(2.5, 3.5)) {
        const side = r.int(0, 3), w = snap(r.range(-S + 1, S - 1.5));
        if (side === 0) B(S - th - 0.1, S + 0.1, y, y + 1, w, w + 0.5, D.clear); else if (side === 1) B(w, w + 0.5, y, y + 1, S - th - 0.1, S + 0.1, D.clear); else if (side === 2) B(w, w + 0.5, y, y + 1, -S - 0.1, -S + th + 0.1, D.clear);
      }
      for (let u = -S; u < S; u += 1.0) { B(u, u + 0.5, yf + H - 0.5, yf + H, -S - 0.1, -S + th + 0.1, D.clear); B(u + 0.5, u + 1.0, yf + H - 0.5, yf + H, S - th - 0.1, S + 0.1, D.clear); }
      // rungs up the inside of one wall, and a landing or two to rest on
      let y = yf + r.range(1.0, 1.4);
      while (y < yf + H - 0.8) {
        const p = c.P(-S + th + 0.6, S - th - 0.12), q = c.P(S - th - 0.6, S - th - 0.22);
        D.bar(p[0], q[0], y - 0.07, y, p[1], q[1], 'rung');
        y += r.range(0.65, 0.75);
      }
      for (let ly = yf + r.range(3.5, 4.5); ly < yf + H - 2; ly += r.range(3, 4.5)) B(-S + th, 0, snapY(ly) - 0.25, snapY(ly), -S + th, 0);
    }

    // a curtain wall: too high to step onto, low enough to kick up and grab; culverts to crawl through
    rampart(c) {
      const { D, r, yf, B } = c, L = snap(r.range(7, 13)), th = r.pick([1.0, 1.5]), H = snapY(r.range(2.9, 3.4));
      B(-L, L, yf - 2.5, yf + H, -th / 2, th / 2);
      for (let u = -L + 2; u < L - 2; u += snap(r.range(5, 9))) {
        B(u, u + 1.0, yf, yf + 1.25, -th / 2 - 0.1, th / 2 + 0.1, D.clear);
        D.hint(...this.pt(c, u + 0.5, th / 2 + 1.2), 'crouch');
      }
      // merlons along one edge of the walk
      for (let u = -L; u < L; u += 1.0) B(u, u + 0.5, yf + H, yf + H + 0.75, th / 2 - 0.5, th / 2);
      // bastions at the ends
      for (const u of [-L, L]) { const s = snap(r.range(1.0, 1.75)); B(u - s, u + s, yf - 2.5, yf + H + snapY(r.range(1.5, 3)), -s, s); }
      D.hint(...this.pt(c, 0, -th / 2 - 1.2), 'kick');
    }

    // a row of pillars, lintels on some, bars between some to swing along
    colonnade(c, small) {
      const { D, r, yf, B } = c, n = small ? r.int(3, 4) : r.int(4, 7), sp = snap(r.range(2.5, 3.5)), pw = r.pick([0.5, 1.0]), H = snapY(r.range(3.75, 5.5));
      const u0 = -((n - 1) * sp) / 2, rows = r.chance(0.4) ? [-1.75, 1.75] : [0];
      for (const v of rows) {
        for (let i = 0; i < n; i++) {
          const u = snap(u0 + i * sp), hh = r.chance(0.2) ? snapY(H * r.range(0.3, 0.7)) : H;
          B(u, u + pw, yf - 2, yf + hh, v, v + pw);
          if (i < n - 1 && r.chance(0.6)) B(u, snap(u0 + (i + 1) * sp) + pw, yf + H, yf + H + 0.5, v, v + pw);
          // a bar to swing on between this pillar and the next
          if (i < n - 1 && r.chance(0.55)) {
            const by = yf + 2.15, p = c.P(u + pw, v + pw / 2 - 0.04), q = c.P(snap(u0 + (i + 1) * sp), v + pw / 2 + 0.04);
            D.bar(p[0], q[0], by - 0.08, by, p[1], q[1], 'bar');
            if (i === 0) D.hint(...this.pt(c, u + pw + 0.6, v + pw / 2 + 1.0), 'bar');
          }
        }
      }
      if (rows.length > 1) B(u0 - 0.5, -u0 + pw + 0.5, yf - 1, yf, -2.25, 2.25 + pw);
    }

    // small rooms side by side, low doors, bits of roof
    huts(c, small) {
      const { D, r, yf, B } = c, n = small ? r.int(1, 2) : r.int(2, 5), cell = snap(r.range(3, 4)), H = snapY(r.range(2.25, 3.0));
      const taken = new Set();
      let gu = 0, gv = 0;
      for (let i = 0; i < n; i++) {
        taken.add(gu + ',' + gv);
        const u0 = gu * cell - cell / 2, v0 = gv * cell - cell / 2, u1 = u0 + cell, v1 = v0 + cell;
        B(u0, u1, yf - 0.5, yf, v0, v1);
        B(u0, u1, yf - 2, yf + H, v0, v0 + 0.5); B(u0, u1, yf - 2, yf + H, v1 - 0.5, v1);
        B(u0, u0 + 0.5, yf - 2, yf + H, v0, v1); B(u1 - 0.5, u1, yf - 2, yf + H, v0, v1);
        B(u0 + 0.5, u1 - 0.5, yf, yf + H + 1, v0 + 0.5, v1 - 0.5, D.open);
        // a slab of roof over part of it
        if (r.chance(0.6)) { const a = snap(r.range(0, cell / 2)); B(u0, u0 + a + cell / 2, yf + H, yf + H + 0.25, v0, v1); }
        // a low door out, and doors through to the room before
        const side = r.int(0, 3), d = snap(r.range(0.5, cell - 1.5)), dh = r.chance(0.6) ? 1.25 : 2.0;
        if (side === 0) B(u0 - 0.1, u0 + 0.6, yf, yf + dh, v0 + d, v0 + d + 1, D.clear);
        else if (side === 1) B(u1 - 0.6, u1 + 0.1, yf, yf + dh, v0 + d, v0 + d + 1, D.clear);
        else if (side === 2) B(u0 + d, u0 + d + 1, yf, yf + dh, v0 - 0.1, v0 + 0.6, D.clear);
        else B(u0 + d, u0 + d + 1, yf, yf + dh, v1 - 0.6, v1 + 0.1, D.clear);
        if (dh < 1.5 && i === 0) D.hint(...this.pt(c, (u0 + u1) / 2, v0 - 1.2), 'crouch');
        if (i > 0) B(u0 - 0.6, u0 + 0.6, yf, yf + 2.0, v0 + 1, v0 + 2, D.clear);
        // the next room: alongside, one way or another
        for (let k = 0; k < 6; k++) { const s = r.int(0, 3), nu = gu + (s === 0 ? 1 : s === 1 ? -1 : 0), nv = gv + (s === 2 ? 1 : s === 3 ? -1 : 0); if (!taken.has(nu + ',' + nv)) { gu = nu; gv = nv; break; } }
      }
    }

    // a gateway standing on its own: two piers and a lintel
    arch(c) {
      const { D, r, yf, B } = c, w = snap(r.range(1.5, 3)), H = snapY(r.range(3, 4.5)), pw = r.pick([0.5, 1.0]);
      B(-w / 2 - pw, -w / 2, yf - 2, yf + H + 0.5, -0.5, 0.5); B(w / 2, w / 2 + pw, yf - 2, yf + H + 0.5, -0.5, 0.5);
      B(-w / 2, w / 2, yf + H, yf + H + 0.5, -0.5, 0.5);
      if (r.chance(0.75)) {
        const by = yf + 2.15, p = c.P(-w / 2, -0.04), q = c.P(w / 2, 0.04);
        D.bar(p[0], q[0], by - 0.08, by, p[1], q[1], 'bar');
        D.hint(...this.pt(c, 0, -1.2), 'bar');
      }
    }

    // a length of wall with a window in it, all that is left of something bigger
    stub(c) {
      const { D, r, yf, B } = c, L = snap(r.range(2, 5)), H = snapY(r.range(2.5, 5));
      B(-L, L, yf - 2, yf + H, -0.25, 0.25);
      if (H >= 2.75 && H <= 3.5) D.hint(...this.pt(c, 0, -1.4), 'kick');
      const u = snap(r.range(-L + 0.5, L - 1.5)), y = yf + snapY(r.range(1.0, H - 1.25));
      B(u, u + 1, y, Math.min(yf + H - 0.25, y + 1), -0.4, 0.4, D.clear);
      if (r.chance(0.5)) { const cu = snap(r.range(-L, L - 1)); B(cu, cu + 1, yf, yf + 1.25, -0.4, 0.4, D.clear); D.hint(...this.pt(c, cu + 0.5, -1.2), 'crouch'); }
    }

    // a long blank wall standing along the bench, too tall to get onto: run along it
    wall(c) {
      const { D, r, yf, B } = c, L = snap(r.range(4.5, 8)), H = snapY(r.range(4.0, 5.5));
      B(-L, L, yf - 2, yf + H, -0.25, 0.25);
      // a buttress or two on the far side
      for (let u = -L + 1.5; u < L - 1; u += snap(r.range(3, 6))) B(u, u + 0.5, yf - 2, yf + H - snapY(r.range(0.5, 2)), 0.25, 1.25);
      D.hint(...this.pt(c, -L - 0.8, -0.9), 'wallrun'); D.hint(...this.pt(c, L + 0.8, -0.9), 'wallrun');
    }

    // one small room, low door
    hut(c) { this.huts(c, true); }

    // ------------------------------------------------------------ waymarks
    // How a waymark is laid out, worked out from the mark alone so that the ruin built on its site, the lights the
    // renderer keeps burning on it and the shape it draws of it from far off all agree. a: the axis toward the riser
    // above, b: the one across it. solids: what to draw of it from far off ({ a: [x0, y0, z0, x1, y1, z1], m }),
    // signals: what burns or hangs on it, seen from anywhere (beacon, lamp, smoke, flags).
    plan(m) {
      if (m.plan) return m.plan;
      const T = this.T, g = this.ground(m.x, m.z), { a, b } = this.axes(g), r = new PA.RNG(PA.hashInt(T.seed, 0x3a7 + m.n * 31));
      const x = m.x, z = m.z, yf = snapY(T.height(x, z));
      const at = (t, s) => [x + a[0] * t + b[0] * s, z + a[1] * t + b[1] * s];
      const rect = (t0, t1, s0, s1, y0, y1, mm) => { const p = at(t0, s0), q = at(t1, s1); return { a: [Math.min(p[0], q[0]), y0, Math.min(p[1], q[1]), Math.max(p[0], q[0]), y1, Math.max(p[1], q[1])], m: mm || 'stone' }; };
      const P = { kind: m.kind, x, z, yf, a, b, at, rect, solids: [], signals: [] };
      if (m.kind === 'tower') {
        P.S = 2.5; P.H = snapY(r.range(15, 19));
        P.solids.push(rect(-P.S, P.S, -P.S, P.S, yf - 1, yf + P.H + 1));
        const f = at(-0.75, 0);
        P.signals.push({ type: 'beacon', x: f[0], y: yf + P.H, z: f[1], s: 1.2, h: 46 });
      } else if (m.kind === 'arch') {
        P.w = snap(r.range(2.5, 3.5)); P.pw = 1.5; P.H = snapY(r.range(10, 12.5));
        P.solids.push(rect(-0.75, 0.75, -P.w - P.pw, -P.w, yf - 1, yf + P.H), rect(-0.75, 0.75, P.w, P.w + P.pw, yf - 1, yf + P.H), rect(-1, 1, -P.w - P.pw - 0.5, P.w + P.pw + 0.5, yf + P.H, yf + P.H + 1.5));
        // lamps hung under the lintel, and flags from its ends down to the ground either side
        for (const sd of [-1, 1]) {
          const l = at(0, sd * P.w * 0.45);
          P.signals.push({ type: 'lamp', x: l[0], y: yf + P.H - 1.1, z: l[1], chain: 1.1, s: 2.6 });
          const e = at(0, sd * (P.w + P.pw + 0.5)), q = at(r.range(-2, 2), sd * (P.w + P.pw + r.range(5, 7)));
          P.signals.push({ type: 'flags', ax: e[0], ay: yf + P.H + 1.2, az: e[1], bx: q[0], by: yf + 0.4, bz: q[1], sag: 0.6, road: 'low', peg: true });
        }
        // and a fire kept before it, its smoke a sign from far off
        const fp = at(-2.5, 0);
        P.signals.push({ type: 'beacon', x: fp[0], y: snapY(T.height(fp[0], fp[1])), z: fp[1], s: 0.8, h: 34, settle: true });
        const u = at(0.3, -P.w), v = at(0.3, P.w);
        P.signals.push({ type: 'flags', ax: u[0], ay: yf + P.H - 0.3, az: u[1], bx: v[0], by: yf + P.H - 0.3, bz: v[1], sag: 1.2, road: 'low' });
      } else if (m.kind === 'tree') {
        P.H = r.range(13, 16); P.tw = 0.55;
        P.solids.push(rect(-P.tw, P.tw, -P.tw, P.tw, yf - 1, yf + P.H - 3, 'wood'), rect(-4.5, 4.5, -4.5, 4.5, yf + P.H - 5, yf + P.H + 1.5, 'leaf'));
        // someone is camped at its foot: their smoke shows from a long way off
        const c = at(-3, r.sign() * 1.5);
        P.camp = { x: c[0], z: c[1] };
        P.signals.push({ type: 'smoke', x: c[0], y: snapY(T.height(c[0], c[1])) + 0.4, z: c[1], h: 30, w: 0.5 });
      } else {
        P.S = 0.75; P.H = snapY(r.range(11, 14));
        P.solids.push(rect(-P.S, P.S, -P.S, P.S, yf - 1, yf + P.H), rect(-1, 1, -1, 1, yf + P.H, yf + P.H + 0.75));
        P.signals.push({ type: 'lamp', x, y: yf + P.H + 0.79, z, s: 3.2 });
        P.signals.push({ type: 'smoke', x, y: yf + P.H + 1.0, z, h: 26, w: 0.3 });
        // flags from the cap out to pegs all round
        for (let q = 0; q < 4; q++) {
          const ang = q * Math.PI / 2 + Math.PI / 4, ex = x + Math.cos(ang) * 0.9, ez = z + Math.sin(ang) * 0.9, d = r.range(6, 8);
          P.signals.push({ type: 'flags', ax: ex, ay: yf + P.H + 0.6, az: ez, bx: x + Math.cos(ang) * d, by: snapY(T.height(x + Math.cos(ang) * d, z + Math.sin(ang) * d)) + 0.4, bz: z + Math.sin(ang) * d, sag: 0.5, road: 'low', peg: true });
        }
      }
      return (m.plan = P);
    }

    // the waymark itself, in stone (and wood) on its site
    waymark(D, m) {
      const P = this.plan(m), r = D.r, { yf, at } = P;
      D.tone = m.tone; D.kind = 'waymark: ' + m.kind;
      const box = (t0, t1, s0, s1, y0, y1, v) => { const p = at(t0, s0), q = at(t1, s1); D.put(p[0], q[0], y0, y1, p[1], q[1], v, false); };
      const stone = (t0, t1, s0, s1, y0, y1, tone) => box(t0, t1, s0, s1, y0, y1, STONE + (((tone === undefined ? m.tone : tone) % 8) + 8) % 8);
      const bar = (t0, s0, t1, s1, y0, y1, kind) => { const p = at(t0, s0), q = at(t1, s1); D.bar(p[0], q[0], y0, y1, p[1], q[1], kind); };
      const bits = new Bits(D, P.x, yf, P.z, false);
      if (m.kind === 'tower') {
        // a watchtower, kept: a fire burns on its top. A crawl in at the foot, rungs up the inside, a hatch to the roof.
        const S = P.S, H = P.H, th = 0.5;
        stone(-S, S, -S, S, yf - 2.5, yf + H + 1);
        box(-S + th, S - th, -S + th, S - th, yf, yf + H + 2, AIR);
        stone(-S, S, -S, S, yf - 1, yf);
        box(-S - 0.1, -S + th + 0.1, -0.5, 0.5, yf, yf + 1.25, 0);
        D.hint(...at(-S - 1.2, 0).slice(0, 1), yf, at(-S - 1.2, 0)[1], 'crouch');
        // the roof, with a hatch over the rungs, and crenels round it
        stone(-S + th, S - th - 1, -S + th, S - th, yf + H - 0.25, yf + H);
        for (let u = -S; u < S; u += 1.0) {
          box(-S - 0.1, -S + th + 0.1, u, u + 0.5, yf + H + 0.5, yf + H + 1, 0); box(S - th - 0.1, S + 0.1, u + 0.5, u + 1.0, yf + H + 0.5, yf + H + 1, 0);
          box(u, u + 0.5, -S - 0.1, -S + th + 0.1, yf + H + 0.5, yf + H + 1, 0); box(u + 0.5, u + 1.0, S - th - 0.1, S + 0.1, yf + H + 0.5, yf + H + 1, 0);
        }
        // windows, a landing to rest on, and the rungs
        for (let y = yf + 3.5; y < yf + H - 2; y += r.range(3, 4)) { const sd = r.sign(), w = snap(r.range(-S + 1, S - 1.5)); box(w, w + 0.5, sd * S - 0.6, sd * S + 0.6, y, y + 1, 0); }
        for (let ly = yf + r.range(5, 6); ly < yf + H - 3; ly += r.range(5, 6)) stone(-S + th, 0, -S + th, 0, snapY(ly) - 0.25, snapY(ly));
        for (let y = yf + r.range(1.0, 1.3); y < yf + H + 0.6; y += r.range(0.65, 0.75)) bar(S - th - 0.12, -0.6, S - th - 0.22, 0.6, y - 0.07, y, 'rung');
        // the keeper's things by the door: firewood stacked, a water jar
        const wp = at(-S - 0.5, -S + 0.9), wood = new Bits(D, wp[0], yf, wp[1]);
        for (let i = 0; i < 6; i++) wood.pole(at(-S - 0.5, -S + 0.3 + (i % 3) * 0.12), 0.12 + Math.floor(i / 3) * 0.2, at(-S - 0.5, -S + 1.4 + (i % 3) * 0.12), 0.12 + Math.floor(i / 3) * 0.2, 0.06, 'wood');
        wood.done();
        const jp = at(-S - 0.6, S - 0.7), jar = new Bits(D, jp[0], yf, jp[1]);
        jar.box(...this.around(jp, 0.18), 0, 0.5, 'clay');
        jar.done();
      } else if (m.kind === 'arch') {
        // a gate standing alone where the old way passed: two piers and a lintel, hung with lamps and flags
        const w = P.w, pw = P.pw, H = P.H;
        for (const sd of [-1, 1]) {
          const s0 = sd < 0 ? -w - pw : w, s1 = sd < 0 ? -w : w + pw;
          stone(-0.75, 0.75, s0, s1, yf - 2.5, yf + H);
          // bands of a darker stone up each pier
          for (let y = yf + 2; y < yf + H - 1; y += 2.5) stone(-0.75, 0.75, s0, s1, y, y + 0.25, m.tone + 3);
        }
        stone(-1, 1, -w - pw - 0.5, w + pw + 0.5, yf + H, yf + H + 1.5);
        stone(-0.5, 0.5, -w, w, yf + H - 0.5, yf + H, m.tone + 3);
        for (const sg of P.signals) if (sg.type === 'lamp') bits.pole([sg.x, sg.z], sg.y + 0.3 - yf, [sg.x, sg.z], H - 0.5, 0.012, 'iron');
        // what pilgrims left at its foot: small stacks of stones
        for (let i = 0; i < 7; i++) { const p = at(r.range(-2.5, 2.5), r.range(-w + 0.4, w - 0.4)), o = new Bits(D, p[0], yf, p[1]); o.stack(p, r.int(2, 4), 0.14); o.done(); }
      } else if (m.kind === 'tree') {
        // an old tree, far taller than any other on the mountain; its branches go all the way up
        const tw = P.tw, top = yf + P.H, x = P.x, z = P.z;
        D.extras.push({ x0: x - tw, x1: x + tw, y0: yf - 1, y1: top - 2, z0: z - tw, z1: z + tw, kind: 'trunk', thin: false });
        const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
        let y = yf + r.range(1.6, 2.0), d = r.int(0, 3);
        while (y < top - 3) {
          const [dx, dz] = dirs[d], L = r.range(1.2, 2.2), th = r.range(0.08, 0.12);
          D.bar(dx ? x + dx * tw : x - th, dx ? x + dx * (tw + L) : x + th, y - th * 1.4, y, dz ? z + dz * tw : z - th, dz ? z + dz * (tw + L) : z + th, 'branch');
          y += r.range(0.6, 0.9);
          d = (d + r.pick([1, 1, 2, 3])) & 3;
        }
        D.props.push({ type: 'tree', veg: 'broadleaf', x, y: top - 7.2, z, s: 3.4, crown: true });
        // and someone camped at its foot, a while yet: a fire, their bedroll, a pack against the trunk
        const c = P.camp, cy = snapY(this.T.height(c.x, c.z));
        D.props.push({ type: 'camp', x: c.x, y: cy, z: c.z, settle: true });
        D.props.push({ type: 'traveler', pose: 'sit', x: c.x + P.b[0] * 0.9, y: cy, z: c.z + P.b[1] * 0.9, yaw: Math.atan2(-P.b[0], -P.b[1]), seed: PA.hashInt(D.seed, 5), greet: true, settle: true });
        const cb = new Bits(D, c.x, cy, c.z);
        cb.pole([c.x - P.b[0] * 1.0 + P.a[0] * 0.8, c.z - P.b[1] * 1.0 + P.a[1] * 0.8], 0.12, [c.x - P.b[0] * 1.0 - P.a[0] * 0.9, c.z - P.b[1] * 1.0 - P.a[1] * 0.9], 0.12, 0.13, 'cloth');
        cb.box(...this.around(at(-tw - 0.35, 0), 0.2), 0, 0.5, 'cloth2');
        cb.done();
      } else {
        // a standing stone, cut square and banded, raised to mark the way: a lamp burns in the cup on its top
        const S = P.S, H = P.H;
        stone(-S, S, -S, S, yf - 2.5, yf + H);
        for (let y = yf + 1.5; y < yf + H - 1; y += r.pick([1.5, 2, 2.5])) stone(-S, S, -S, S, y, y + 0.25, m.tone + 5);
        stone(-1, 1, -1, 1, yf + H, yf + H + 0.5); stone(-0.5, 0.5, -0.5, 0.5, yf + H + 0.5, yf + H + 0.75, m.tone + 5);
        // offerings round its foot
        for (let i = 0; i < 9; i++) {
          const ang = (i / 9) * Math.PI * 2 + r.range(-0.2, 0.2), d = r.range(2.2, 3.2), p = [P.x + Math.cos(ang) * d, P.z + Math.sin(ang) * d], o = new Bits(D, p[0], snapY(this.T.height(p[0], p[1])), p[1]);
          o.stack(p, r.int(2, 4), 0.13); o.done();
        }
      }
      // pegs for the flags
      for (const sg of P.signals) if (sg.type === 'flags' && sg.peg) { const o = new Bits(D, sg.bx, sg.by - 0.4, sg.bz); o.pole([sg.bx, sg.bz], -0.5, [sg.bx, sg.bz], 0.5, 0.04, 'wood'); o.done(); }
      bits.done();
    }
    // a square r either side of p: [x0, z0, x1, z1]
    around(p, r) { return [p[0] - r, p[1] - r, p[0] + r, p[1] + r]; }

    // ------------------------------------------------------------ broken ledges
    // Not built: the mountain's own. Where a bench runs along the foot of a riser, a stretch of it has fallen away into
    // a notch too wide to jump and deep enough to cost a climb out, and the riser above it has weathered to one smooth,
    // straight face. Running along the bench and onto that face carries a body across. The face is laid along whichever
    // way of the grid the riser runs nearer, with a level run-up and landing at either end.
    ledgeAt(si, sj) {
      const key = si + ',' + sj, C = this.ledges || (this.ledges = new Map());
      if (!C.has(key)) C.set(key, this.ledge(si, sj, PA.hashInt(this.seed, si * 7919 + sj * 104729)));
      return C.get(key);
    }
    // (the same, a slice at a time: what warm() works out)
    *ledgeWarm(si, sj) {
      const key = si + ',' + sj, C = this.ledges || (this.ledges = new Map());
      if (!C.has(key)) { const L = yield* this.ledgeG(si, sj, PA.hashInt(this.seed, si * 7919 + sj * 104729)); if (!C.has(key)) C.set(key, L); }
      return C.get(key);
    }
    ledge(si, sj, seed) { const it = this.ledgeG(si, sj, seed); for (;;) { const s = it.next(); if (s.done) return s.value; } }
    *ledgeG(si, sj, seed) {
      const T = this.T, r = new PA.RNG(PA.hashInt(seed, 0x1ed6e)), cx = (si + 0.5) * SITE, cz = (sj + 0.5) * SITE;
      const place = T.summit ? T.stretchAt(cx, T.height(cx, cz), cz) : 'cistern';
      // (W.ledgeP: a world's sheet may say how often, for every stretch alike)
      if (!r.chance((T.W && T.W.ledgeP) || LEDGES[place] || 0.4)) return null;
      let tq = Date.now();
      for (let tries = 0; tries < 40; tries++) {
        if (Date.now() - tq > 8) { yield; tq = Date.now(); }
        let x = (si + r.range(0.2, 0.8)) * SITE, z = (sj + r.range(0.2, 0.8)) * SITE;
        if (this.inField(x, z)) continue;
        let g = this.ground(x, z);
        if (g.h < 3 || g.drop < 5.5 || g.crev.hw > 0 || g.above > 12) continue;
        // to the foot of the riser above, and which way of the grid it runs nearer
        x += g.nx * g.above; z += g.nz * g.above;
        const alongX = Math.abs(g.nz) >= Math.abs(g.nx), dev = alongX ? Math.abs(g.nx / g.nz) : Math.abs(g.nz / g.nx);
        if (dev > 0.6) continue;
        // (nor on a riser with one of the Fells' fields at its foot or on its top)
        if (this.inField(x, z) || this.inField(x + g.nx * 1.5, z + g.nz * 1.5)) continue;
        // a: along the face; b: out of it, downhill. The face is the plane b = 0, at bw across the grid
        const sb = alongX ? -Math.sign(g.nz) : -Math.sign(g.nx), a0 = snap(alongX ? x : z);
        let bw = snap(alongX ? z : x);
        const at = (a, b) => (alongX ? [a, bw + sb * b] : [bw + sb * b, a]), H = (a, b) => { const [px, pz] = at(a, b); return T.height(px, pz); };
        const gap = snap(r.range(5, 6.1)), run = 3.5, half = snap(gap / 2 + run), g0 = a0 - gap / 2, g1 = a0 + gap / 2;
        // all along it, where the riser's foot is: the face is laid where the riser stands furthest back, and the
        // rock standing further out than that is cut back to it, so the face never stands proud of the cliff
        const foot = [];
        for (let a = -half; a <= half; a += 1) {
          let b = -8, hp = H(a0 + a, b), fb = NaN;
          for (b = -7.5; b <= 8; b += 0.5) { const h = H(a0 + a, b); if (hp - h > 3) { fb = b - 0.25; break; } hp = h; }
          if (fb !== fb) break;
          foot.push(fb);
        }
        if (foot.length < 2 * half + 1) continue;
        const back = Math.min(...foot), cut = Math.max(...foot) - back + 0.5;
        if (cut > 4) continue;
        bw += sb * snap(back - 0.24);
        // the bench in front (the run-up and landing are made level with its highest), the riser's top behind the
        // plane, and where the notch is, how far out the bench goes before it drops away
        let ok = true, hb = -1e9, top = 1e9, tmax = -1e9, reach = 0;
        for (let a = -half; a <= half && ok; a += 1) {
          const [cx_, cz_] = at(a0 + a, cut + 1), ht = H(a0 + a, -1.5);
          if (T.crevasseAt(cx_, cz_).hw > 0) ok = false;
          top = Math.min(top, ht); tmax = Math.max(tmax, ht);
          if (a0 + a < g0 - 0.5 || a0 + a > g1 + 0.5) { hb = Math.max(hb, H(a0 + a, cut + 0.75)); continue; }
          let b = cut + 1, hp = H(a0 + a, cut + 0.5);
          for (let h; b < cut + 13 && (h = H(a0 + a, b)) > hp - 2.5; b += 0.5) hp = h;
          if (b >= cut + 13) ok = false;
          reach = Math.max(reach, b);
        }
        if (!ok) continue;
        hb = snapY(hb);
        const wt = Math.floor(top / YL) * YL;
        // the bench in front is nowhere higher than the run-up, nor much lower
        for (let a = -half; a <= half && ok; a += 1) {
          const h = H(a0 + a, cut + 0.75), out = a0 + a < g0 || a0 + a > g1;
          if (h > hb + 1.6 || (out && h < hb - 3)) ok = false;
        }
        if (!ok || wt - hb < 5 || tmax - top > 2.5 || T.nearPad(x, z, 12) || this.nearMark(x, z, 16)) continue;
        const D = new Draft(T, PA.hashInt(seed, 0x1ed6f + tries), x, z);
        D.kind = 'ledge';
        const box = (a0_, a1_, b0, b1, y0, y1, v) => {
          const [x0, z0] = at(a0_, b0), [x1, z1] = at(a1_, b1);
          D.put(x0, x1, y0, y1, z0, z1, v, false);
        };
        const depth = 5.5, wide = Math.max(2, snap(cut + 0.25));
        // the face: solid rock behind the plane, from the floor of the notch to the top of the riser, and nothing in
        // front of it but air; the run-up and the landing level with the bench; then the notch
        box(a0 - half, a0 + half, -2, 0, hb - depth - 1, wt, ROCK);
        box(a0 - half, a0 + half, 0, wide, hb, tmax + 1, AIR);
        box(a0 - half, g0, 0, wide, hb - 3.5, hb, ROCK); box(g1, a0 + half, 0, wide, hb - 3.5, hb, ROCK);
        box(g0, g1, 0, reach + 1, hb - depth, hb + 0.25, AIR);
        const [h0x, h0z] = at(g0 - 2, 1), [h1x, h1z] = at(g1 + 2, 1);
        D.hint(h0x, hb, h0z, 'wallrun'); D.hint(h1x, hb, h1z, 'wallrun');
        const R = D.finish();
        if (R) {
          // where it lies, for whoever wants to cross it: the face along x (or z), the plane, which way is out of it,
          // the bench's height, the notch from g0 to g1 along the face and the run-up and landing either side
          R.ledge = { alongX, bw, sb, hb, g0, g1, a0: a0 - half, a1: a0 + half, top: wt };
          return R;
        }
      }
      return null;
    }

    // ------------------------------------------------------------ the way up
    // Cairns along the way the marks set out, one to a site the way passes through, each on a bench near the line, with
    // a pole and a strip of flags on it to be seen from a little way off: someone has been this way before.
    along(si, sj, seed, out) {
      const T = this.T, rt = T.route ? T.route() : null;
      if (!rt) return;
      const r = new PA.RNG(PA.hashInt(seed, 0xca1)), cx = (si + 0.5) * SITE, cz = (sj + 0.5) * SITE;
      let best = null;
      for (let i = 0; i + 1 < rt.length; i++) {
        const [ax, az] = rt[i], [bx, bz] = rt[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        const t = clamp(((cx - ax) * dx + (cz - az) * dz) / L2, 0, 1), px = ax + dx * t, pz = az + dz * t;
        if (Math.floor(px / SITE) === si && Math.floor(pz / SITE) === sj) best = [px, pz];
      }
      if (!best || !r.chance(0.9)) return;
      for (let tries = 0; tries < 14; tries++) {
        let x = best[0] + r.range(-8, 8), z = best[1] + r.range(-8, 8), g = this.ground(x, z);
        if (g.h < 2.5 || g.drop < 3 || g.crev.hw > 0 || g.above < 3.5 || g.below < 1.5) continue;
        x = snap(x); z = snap(z);
        if (T.nearPad(x, z, 6) || this.nearMark(x, z, 8)) continue;
        // (W.tbCairnsOff: no cairn on or within two metres of ground laid exactly: a dyke's shelf, its fissure, its landing)
        if (T.W && T.W.tbCairnsOff) {
          let laid = false;
          for (let a = -2; a <= 2 && !laid; a++) for (let b = -2; b <= 2 && !laid; b++) if (T.heightG(x + a, z + b)[PA.Terrain.LAID] === 1) laid = true;
          if (laid) continue;
        }
        const D = new Draft(T, PA.hashInt(seed, 0xca2 + tries), x, z);
        this.cairn(D, x, z, true);
        const R = D.finish();
        if (R && !this.crowds(out, R, 1.5) && !this.coursed(si, sj, R)) { out.push(R); return; }
      }
    }
    cairn(D, x, z, pole) {
      const r = D.r, y = snapY(this.T.height(x + 0.5, z + 0.5));
      D.kind = 'cairn';
      D.stone(x, x + 1, y - 1.5, y + 0.5, z, z + 1, false);
      const ox = r.pick([0, 0.5]), oz = r.pick([0, 0.5]);
      D.stone(x + ox, x + ox + 0.5, y + 0.5, y + 1.0, z + oz, z + oz + 0.5, false);
      if (!pole) return;
      const bits = new Bits(D, x + ox + 0.25, y + 1.0, z + oz + 0.25, false), px = x + ox + 0.25, pz = z + oz + 0.25;
      bits.pole([px, pz], 0, [px, pz], 1.7, 0.03, 'wood');
      bits.done();
      const a = r.range(0, Math.PI * 2), d = r.range(1.6, 2.4);
      D.props.push({ type: 'flags', ax: px, ay: y + 2.65, az: pz, bx: px + Math.cos(a) * d, by: y + 0.15, bz: pz + Math.sin(a) * d, sag: 0.12, road: 'low' });
    }

    // ------------------------------------------------------------ what people left
    // Small scenes, each a moment of someone else's climb: nothing in them to climb, but something to read. They come
    // more often near the way the marks set out, and each stretch of the mountain has its own.
    scene(si, sj, seed, out) {
      const T = this.T, r = new PA.RNG(PA.hashInt(seed, 0x5ce)), cx = (si + 0.5) * SITE, cz = (sj + 0.5) * SITE;
      const near = T.route ? T.offRoute(cx, cz) : 1e9;
      if (!r.chance(near < 30 ? 0.6 : 0.25)) return;
      const place = T.stretchAt(cx, T.height(cx, cz), cz), W = T.wild ? WILD_SCENES : SCENES[place] || SCENES.cistern;
      const kind = r.weighted(Object.entries(W)), foot = RISER_SCENES.has(kind);
      for (let tries = 0; tries < 10; tries++) {
        let x = (si + r.range(0.15, 0.85)) * SITE, z = (sj + r.range(0.15, 0.85)) * SITE, g = this.ground(x, z);
        if (g.h < 2.5 || g.drop < 3 || g.crev.hw > 0) continue;
        if (foot) { if (g.drop < 5) continue; const m = g.above - r.range(1.6, 2.2); x += g.nx * m; z += g.nz * m; }
        else { const m = (g.above - g.below) / 2; x += g.nx * m; z += g.nz * m; }
        x = snap(x); z = snap(z);
        if (T.nearPad(x, z, 8) || this.nearMark(x, z, 12) || this.inField(x, z)) continue;
        g = this.ground(x, z);
        if (g.crev.hw > 0 || (foot ? g.above < 1.2 || g.above > 2.6 : g.above < 4.5 || g.below < 2.5)) continue;
        const D = new Draft(T, PA.hashInt(seed, 0x5cf + tries), x, z);
        if (!this['s_' + kind](D, g)) continue;
        const R = D.finish();
        if (R && !this.crowds(out, R, 1.5) && !this.coursed(si, sj, R)) { out.push(R); return; }
      }
    }

    // a camp: a ring of stones round a fire, burning (whoever lit it is not far off) or long cold, and what they had
    s_camp(D, g) {
      const T = this.T, r = D.r, { a, b } = this.axes(g), x = D.x + 0.25, z = D.z + 0.25, y = snapY(T.height(x, z)), lit = r.chance(0.4);
      const at = (t, s) => [x + a[0] * t + b[0] * s, z + a[1] * t + b[1] * s], bits = new Bits(D, x, y, z);
      D.kind = lit ? 'camp' : 'cold camp';
      if (lit) {
        D.props.push({ type: 'camp', x, y, z, settle: true });
        if (r.chance(0.6)) { const p = at(0, 1.0); D.props.push({ type: 'traveler', pose: 'sit', x: p[0], y, z: p[1], yaw: Math.atan2(-b[0], -b[1]), seed: D.seed, greet: true, settle: true }); }
      } else {
        for (let k = 0; k < 7; k++) { const an = (k / 7) * Math.PI * 2, s = r.range(0.08, 0.13); bits.rock([x + Math.cos(an) * 0.42, z + Math.sin(an) * 0.42], s, s * 1.1, 'dark'); }
        bits.box(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 0, 0.03, 'ash');
        for (let i = 0; i < 3; i++) { const an = r.range(0, 6.3); bits.pole([x + Math.cos(an) * 0.05, z + Math.sin(an) * 0.05], 0.04, [x + Math.cos(an) * 0.3, z + Math.sin(an) * 0.3], 0.05, 0.035, 'char'); }
      }
      // a log to sit on, a bedroll, a pot (left upturned when they went), a shelter of two poles and a sheet
      bits.pole(at(-1.0, -0.8), 0.14, at(-1.0, 0.7), 0.14, 0.14, 'wood');
      bits.pole(at(0.9, -1.2), 0.12, at(1.1, 0.5), 0.12, 0.13, lit ? 'cloth' : 'cloth2');
      const pot = at(0.55, -0.6);
      bits.box(pot[0] - 0.12, pot[1] - 0.12, pot[0] + 0.12, pot[1] + 0.12, 0, 0.2, 'iron');
      if (r.chance(0.6)) {
        const s0 = at(1.6, -1.4), s1 = at(1.6, 0.8);
        bits.pole([s0[0], s0[1]], 0, [s0[0] - a[0] * 0.5, s0[1] - a[1] * 0.5], 1.3, 0.04, 'wood');
        bits.pole([s1[0], s1[1]], 0, [s1[0] - a[0] * 0.5, s1[1] - a[1] * 0.5], 1.3, 0.04, 'wood');
        bits.sheet(at(1.7, -0.3), 0.65, [a[0] * 0.68, -0.73, a[1] * 0.68], b, 0.88, 1.15, lit ? 'cloth' : 'cloth2');
      }
      bits.done();
      return true;
    }

    // where someone fell: a cairn raised at the foot of the face, a post with a strip of faded cloth, and from the
    // lip above, the rope still hanging, parted a few metres short of the ground
    s_memorial(D, g) {
      const T = this.T, r = D.r, { a, b, cos } = this.axes(g);
      if (cos < 0.75) return false;
      D.kind = 'memorial';
      const x = D.x, z = D.z, y0 = snapY(T.height(x, z)), at = (t, s) => [x + a[0] * t + b[0] * s, z + a[1] * t + b[1] * s];
      const up = at(g.above + 1.2, 0), top = T.height(up[0], up[1]);
      if (top - y0 < 4.5) return false;
      const c = at(-0.75, r.range(-1.5, 1.5));
      this.cairn(D, snap(c[0]), snap(c[1]), false);
      D.kind = 'memorial';
      const post = at(-0.6, r.chance(0.5) ? 1.2 : -1.2), bits = new Bits(D, post[0], y0, post[1]);
      bits.pole(post, -0.2, post, 1.6, 0.04, 'wood');
      bits.sheet([post[0] + b[0] * 0.18, post[1] + b[1] * 0.18], 1.3, b, [0, 1, 0], 0.18, 0.2, 'cloth2', true);
      // the rope: from a peg on the lip, out over it, and straight down the face
      bits.done();
      const lean = this.T.C.lean(up[0], up[1]), t = g.above - lean - 0.45, ry = top - y0, end = r.range(2.2, 3.5);
      const peg = at(g.above + 0.4, 0), lip = at(t, 0), rope = new Bits(D, x, y0, z, false);
      rope.box(peg[0] - 0.04, peg[1] - 0.04, peg[0] + 0.04, peg[1] + 0.04, ry - 0.1, ry + 0.12, 'iron');
      rope.pole(peg, ry + 0.06, lip, ry + 0.06, 0.018, 'rope');
      rope.pole(lip, ry + 0.06, lip, end, 0.018, 'rope');
      for (let i = 0; i < 3; i++) rope.pole(lip, end + 0.02, [lip[0] + r.range(-0.06, 0.06), lip[1] + r.range(-0.06, 0.06)], end - r.range(0.08, 0.18), 0.006, 'rope');
      rope.done();
      // and on the ground under it, the rest of the rope in a heap
      const h = at(g.above - 0.9, r.range(-0.4, 0.4)), heap = new Bits(D, h[0], y0, h[1]);
      heap.box(h[0] - 0.25, h[1] - 0.2, h[0] + 0.25, h[1] + 0.2, 0, 0.1, 'rope');
      heap.done();
      return true;
    }

    // a shrine: a niche cut into the foot of the face, lined in stone, with a figure of piled stones in it and little
    // lamps burning before it, and flags strung from the face out to a pole
    s_shrine(D, g) {
      const T = this.T, r = D.r, { a, b, cos } = this.axes(g);
      if (cos < 0.85 || g.drop < 5.5) return false;
      D.kind = 'shrine';
      const x = D.x, z = D.z, yf = snapY(T.height(x, z)), at = (t, s) => [x + a[0] * t + b[0] * s, z + a[1] * t + b[1] * s];
      const box = (t0, t1, s0, s1, y0, y1, v) => { const p = at(t0, s0), q = at(t1, s1); D.put(p[0], q[0], y0, y1, p[1], q[1], v, false); };
      const f = snap(g.above), d = 1.0;
      box(f - 0.5, f + d + 0.5, -1.0, 1.0, yf - 0.5, yf + 1.75, LINE);
      box(f - 0.5, f + d, -0.5, 0.5, yf, yf + 1.25, AIR);
      box(f - 0.5, f + d, -0.5, 0.5, yf - 0.5, yf, STONE + ((D.tone + 2) & 7));
      const bits = new Bits(D, x, yf, z, false), fig = at(f + d - 0.3, 0);
      bits.stack(fig, 4, 0.16);
      for (let i = 0; i < 3; i++) { const p = at(f + 0.1 + r.range(-0.1, 0.1), -0.3 + i * 0.3); D.props.push({ type: 'lamp', x: p[0], y: yf, z: p[1], s: 0.7, small: true }); }
      const pole = at(r.range(-3.5, -2.5), r.range(-1.5, 1.5)), face = at(f - 0.2, r.range(-1, 1)), pb = new Bits(D, pole[0], yf, pole[1]);
      pb.pole(pole, -0.2, pole, 2.4, 0.035, 'wood');
      pb.done();
      D.props.push({ type: 'flags', ax: face[0], ay: yf + 3.1, az: face[1], bx: pole[0], by: yf + 2.35, bz: pole[1], sag: 0.35, road: r.chance(0.5) ? 'low' : 'high' });
      bits.done();
      return true;
    }

    // a ladder somebody brought to this face: the foot of it still leans there, the rest lies broken where it fell
    s_ladder(D, g) {
      const T = this.T, r = D.r, { a, b, cos } = this.axes(g);
      if (cos < 0.8) return false;
      D.kind = 'broken ladder';
      const x = D.x, z = D.z, y0 = snapY(T.height(x, z)), at = (t, s) => [x + a[0] * t + b[0] * s, z + a[1] * t + b[1] * s];
      const bits = new Bits(D, x, y0, z), lean = T.C.lean(...at(g.above, 0)), hgt = r.range(2.2, 2.8), tt = g.above - 0.35 - lean * Math.pow(hgt / g.drop, 1.6), tb = tt - 0.9;
      for (const s of [-0.22, 0.22]) bits.pole(at(tb, s), 0, at(tt, s), hgt + (s > 0 ? 0 : -0.35), 0.035, 'wood');
      for (let k = 1; k * 0.3 < hgt - 0.4; k++) if (k % 4 !== 2) { const u = (k * 0.3) / hgt, t = tb + (tt - tb) * u; bits.pole(at(t, -0.22), k * 0.3, at(t, 0.22), k * 0.3, 0.02, 'wood'); }
      // the upper part, on the ground, its rails snapped at one end
      const s0 = r.range(-1.5, 1.5), base = at(g.above - 2.4, s0);
      for (const o of [-0.22, 0.22]) bits.pole(at(g.above - 2.4 + o, s0 - 1.6), 0.04, at(g.above - 2.4 + o, s0 + 1.4 + o), 0.04, 0.035, 'wood');
      for (let k = 0; k < 9; k++) if (k % 3 !== 1) bits.pole(at(g.above - 2.62, s0 - 1.4 + k * 0.3), 0.05, at(g.above - 2.18, s0 - 1.4 + k * 0.3), 0.05, 0.02, 'wood');
      void base;
      bits.done();
      return true;
    }

    // a pack, dropped at the foot of a face and never picked up again: its flap open, a flask, a coil of rope
    s_pack(D, g) {
      const T = this.T, r = D.r, { a, b } = this.axes(g);
      D.kind = 'lost pack';
      const x = D.x, z = D.z, y0 = snapY(T.height(x, z)), at = (t, s) => [x + a[0] * t + b[0] * s, z + a[1] * t + b[1] * s];
      const bits = new Bits(D, x, y0, z), p = at(g.above - 0.6, 0);
      bits.sheet([p[0], p[1]], 0.22, a, b, 0.17, 0.3, 'cloth2', false, 0.22);
      const f = at(g.above - 1.1, 0.5);
      bits.pole(f, 0.05, [f[0] + b[0] * 0.28, f[1] + b[1] * 0.28], 0.07, 0.05, 'iron');
      const c = at(g.above - 1.2, -0.6);
      bits.box(c[0] - 0.2, c[1] - 0.2, c[0] + 0.2, c[1] + 0.2, 0, 0.08, 'rope');
      if (r.chance(0.5)) { const h = at(g.above - 1.6, r.range(-1, 1)); bits.pole(h, 0.03, [h[0] + a[0] * 0.6, h[1] + a[1] * 0.6], 0.03, 0.02, 'wood'); bits.box(h[0] - 0.03, h[1] - 0.03, h[0] + 0.03, h[1] + 0.03, 0.0, 0.1, 'iron'); }
      bits.done();
      return true;
    }

    // a quarry: a block squared and set out on rollers for a sledge that never came back for it, wedges still in a
    // half-split stone, a mallet put down
    s_quarry(D, g) {
      const T = this.T, r = D.r, { a, b } = this.axes(g);
      D.kind = 'quarry';
      const x = D.x, z = D.z, yf = snapY(T.height(x, z)), at = (t, s) => [x + a[0] * t + b[0] * s, z + a[1] * t + b[1] * s];
      const box = (t0, t1, s0, s1, y0, y1) => { const p = at(t0, s0), q = at(t1, s1); D.put(p[0], q[0], y0, y1, p[1], q[1], STONE + D.tone, false); };
      box(-0.5, 0.5, -1.5, 0, yf - 1.5, yf + 1);
      box(-0.5, 0.5, 0.5, 1.5, yf - 1.5, yf + 0.75);
      if (r.chance(0.6)) box(-0.5, 0.5, 0.5, 1.0, yf + 0.75, yf + 1.25);
      const wedges = new Bits(D, x, yf, z, false);
      for (let i = 0; i < 4; i++) { const p = at(-0.3 + i * 0.2, -0.75); wedges.box(p[0] - 0.03, p[1] - 0.06, p[0] + 0.03, p[1] + 0.06, 1.0, 1.12, 'iron'); }
      wedges.done();
      const sl = at(-1.9, 0), bits = new Bits(D, sl[0], yf, sl[1]);
      // the sledge, with its rollers
      const s0 = at(-2.2, -1.2), s1 = at(-2.2, 1.2), s2 = at(-1.6, -1.2), s3 = at(-1.6, 1.2);
      bits.pole(s0, 0.08, s1, 0.08, 0.07, 'wood'); bits.pole(s2, 0.08, s3, 0.08, 0.07, 'wood');
      for (let i = 0; i < 3; i++) { const u = -0.9 + i * 0.9; bits.pole(at(-2.3, u), 0.18, at(-1.5, u), 0.18, 0.04, 'wood'); }
      for (let i = 0; i < 3; i++) { const u = r.range(-1.4, 1.4); bits.pole(at(1.2 + i * 0.5, u - 0.5), 0.07, at(1.2 + i * 0.5, u + 0.5), 0.07, 0.07, 'wood'); }
      const m = at(0.9, r.range(-1.2, 1.2));
      bits.pole(m, 0.06, [m[0] + a[0] * 0.6, m[1] + a[1] * 0.6], 0.06, 0.025, 'wood');
      bits.box(m[0] - 0.08, m[1] - 0.08, m[0] + 0.08, m[1] + 0.08, 0, 0.14, 'iron');
      bits.done();
      return true;
    }

    // the bones of something very large, long dead: a spine half sunk in the ground and ribs arching over it
    s_bones(D, g) {
      const T = this.T, r = D.r, { a, b } = this.axes(g);
      D.kind = 'bones';
      const x = D.x, z = D.z, y0 = snapY(T.height(x, z)), at = (t, s) => [x + a[0] * t + b[0] * s, z + a[1] * t + b[1] * s];
      const bits = new Bits(D, x, y0, z), L = r.range(3.5, 5), bend = r.range(-0.6, 0.6), ht = r.range(1.3, 1.8);
      const sp = (u) => [bend * (u / L) * (u / L), u];
      let prev = null;
      for (let u = -L; u <= L + 1e-3; u += 0.5) {
        const [t, s] = sp(u), p = at(t, s), hy = 0.15 + 0.25 * Math.cos((u / L) * 1.2);
        if (prev) bits.pole(prev.p, prev.y, p, hy, 0.09, 'bone');
        prev = { p, y: hy };
        // ribs: those in the middle the longest, some broken off
        const k = 1 - Math.abs(u / L);
        if (k > 0.15 && Math.abs(u) > 0.2) for (const sd of [-1, 1]) {
          if (r.chance(0.2)) continue;
          const w = 1.4 * k + 0.4, hh = ht * Math.sqrt(k), q1 = at(t + sd * w * 0.7, s), q2 = at(t + sd * w, s + 0.15);
          const broken = r.chance(0.25);
          bits.pole(p, hy, q1, hy + hh, 0.045, 'bone');
          if (!broken) bits.pole(q1, hy + hh, q2, -0.05, 0.04, 'bone');
        }
      }
      // the skull, at one end, on its side
      const sk = at(sp(L + 0.7)[0], L + 0.7);
      bits.rock(sk, 0.5, 0.45, 'bone');
      bits.rock([sk[0] + b[0] * 0.6, sk[1] + b[1] * 0.6], 0.3, 0.2, 'bone');
      bits.done();
      return true;
    }

    // a garden someone kept: a low wall round a patch of ground, a few trees grown in it, a seat, a jar for water
    s_garden(D, g) {
      const T = this.T, r = D.r, { a, b } = this.axes(g);
      D.kind = 'garden';
      const x = D.x, z = D.z, yf = snapY(T.height(x, z)), at = (t, s) => [x + a[0] * t + b[0] * s, z + a[1] * t + b[1] * s];
      const box = (t0, t1, s0, s1, y0, y1) => { const p = at(t0, s0), q = at(t1, s1); D.put(p[0], q[0], y0, y1, p[1], q[1], STONE + D.tone, true); };
      const W = snap(r.range(2, 3)), H = snap(r.range(1.5, 2)), gate = snap(r.range(-W + 0.5, W - 1.5));
      box(-H, -H + 0.5, -W, gate, yf - 1, yf + 0.5); box(-H, -H + 0.5, gate + 1, W, yf - 1, yf + 0.5);
      box(H - 0.5, H, -W, W, yf - 1, yf + 0.5);
      box(-H, H, -W, -W + 0.5, yf - 1, yf + 0.5); box(-H, H, W - 0.5, W, yf - 1, yf + 0.5);
      D.fall = this.decay(D, x, z, yf, 0.2);
      for (let i = r.int(2, 3); i > 0; i--) { const p = at(r.range(-H + 1, H - 1), r.range(-W + 1, W - 1)); D.props.push({ type: 'tree', veg: 'olive', x: p[0], y: yf, z: p[1], s: r.range(0.6, 0.9), settle: true }); }
      const bits = new Bits(D, x, yf, z), s0 = at(-H + 0.9, -0.6), s1 = at(-H + 0.9, 0.6);
      bits.pole(s0, 0.4, s1, 0.4, 0.09, 'wood');
      bits.box(s0[0] - 0.05, s0[1] - 0.05, s0[0] + 0.05, s0[1] + 0.05, 0, 0.36, 'wood'); bits.box(s1[0] - 0.05, s1[1] - 0.05, s1[0] + 0.05, s1[1] + 0.05, 0, 0.36, 'wood');
      const j = at(H - 1.0, W - 1.0);
      bits.box(j[0] - 0.16, j[1] - 0.16, j[0] + 0.16, j[1] + 0.16, 0, 0.42, 'clay');
      bits.done();
      return true;
    }

    pt(c, u, v) { const p = c.P(u, v); return [p[0], c.yf, p[1]]; }

    // how it fell: a slope of collapse through one side, tops worn ragged, a hole or two knocked through
    decay(D, cx, cz, yf, amount) {
      const r = D.r, N = this.T.M, a = r.range(0, Math.PI * 2), ca = Math.cos(a), sa = Math.sin(a);
      const slope = r.range(0.4, 1.3) * amount, start = r.range(-2, 5), rag = r.range(0.25, 1.75) * amount, sc = r.range(1.2, 3.5);
      const holes = [];
      for (let i = r.int(0, 3); i > 0; i--) holes.push({ x: cx + r.range(-8, 8), y: yf + r.range(1, 5), z: cz + r.range(-8, 8), rx: r.range(0.6, 1.8), ry: r.range(0.8, 2.2) });
      const ph = r.range(0, 100);
      return (x, y, z, top) => {
        const along = (x - cx) * ca + (z - cz) * sa - start;
        let cut = along > 0 ? along * slope : 0;
        cut += rag * (0.5 + 0.5 * N.n2(x / sc + ph, z / sc - ph));
        if (y > top - Math.floor(cut / YL) * YL) return true;
        for (const h of holes) {
          const dx = (x - h.x) / h.rx, dy = (y - h.y) / h.ry, dz = (z - h.z) / h.rx;
          if (dx * dx + dy * dy + dz * dz < 1) return true;
        }
        return false;
      };
    }
  }

  Ruins.STONE = STONE; Ruins.AIR = AIR; Ruins.LINE = LINE; Ruins.ROCK = ROCK; Ruins.Draft = Draft;
  Ruins.MAT0 = MAT0; PA.MAT = MAT; PA.MATS = MATS; PA.cell = cell; PA.cellMat = cellMat;
  PA.Ruins = Ruins;
})(typeof globalThis !== 'undefined' ? globalThis : this);
