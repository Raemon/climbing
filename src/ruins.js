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
  const AIR = 2, LINE = 3, STONE = 4;

  // one ruin as it is being drawn: boxes of cells, in order, later ones over earlier ones
  class Draft {
    constructor(T, seed, x, z) {
      this.T = T; this.r = new PA.RNG(seed); this.seed = seed; this.x = x; this.z = z;
      this.ops = []; this.extras = []; this.props = []; this.hints = []; this.kind = '';
      this.tone = this.r.int(0, 7);
      this.fall = null; // decay: (x, y, z, top) => true where the stone has come down
    }
    // a box of cells, in metres (snapped to the grid); v: what to put there; ruin: whether decay takes it
    put(x0, x1, y0, y1, z0, z1, v, ruin) {
      if (x1 < x0) [x0, x1] = [x1, x0];
      if (z1 < z0) [z0, z1] = [z1, z0];
      this.ops.push({ x0, x1, y0, y1, z0, z1, v: v === undefined ? STONE + this.tone : v, ruin: ruin !== false });
    }
    stone(x0, x1, y0, y1, z0, z1, ruin) { this.put(x0, x1, y0, y1, z0, z1, STONE + this.tone, ruin); }
    clear(x0, x1, y0, y1, z0, z1) { this.put(x0, x1, y0, y1, z0, z1, 0, false); }
    open(x0, x1, y0, y1, z0, z1) { this.put(x0, x1, y0, y1, z0, z1, AIR, false); }
    bar(x0, x1, y0, y1, z0, z1, kind) { this.extras.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0, y1, z0: Math.min(z0, z1), z1: Math.max(z0, z1), kind: kind || 'bar', thin: true }); }
    hint(x, y, z, id, r) { this.hints.push({ x, y: y + 1, z, r: r || 3, id }); }

    // the ruin as cells
    finish() {
      if (!this.ops.length && !this.extras.length) return null;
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
        for (const o of this.ops) {
          const c = o.c;
          if (!c) continue;
          for (let k = c[4]; k <= c[5]; k++) for (let j = c[2]; j <= c[3]; j++) for (let i = c[0]; i <= c[1]; i++) {
            if (o.v >= STONE && o.ruin && this.fall && this.fall((i + 0.5) * XZ, (k + 0.5) * YL, (j + 0.5) * XZ, o.y1)) continue;
            occ[((k - k0) * nj + (j - j0)) * ni + (i - i0)] = o.v;
          }
        }
        out.bb = { i0, i1, j0, j1, k0, k1 }; out.occ = occ;
      }
      // how far it reaches, in metres (things standing on their own too)
      let x0 = i0 * XZ, x1 = (i1 + 1) * XZ, z0 = j0 * XZ, z1 = (j1 + 1) * XZ;
      for (const e of this.extras) { x0 = Math.min(x0, e.x0); x1 = Math.max(x1, e.x1); z0 = Math.min(z0, e.z0); z1 = Math.max(z1, e.z1); }
      out.box = { x0, x1, z0, z1 };
      return out;
    }
  }

  const snap = (v) => Math.round(v / XZ) * XZ;
  const snapY = (v) => Math.round(v / YL) * YL;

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
      return out;
    }

    site(si, sj) {
      const key = si + ',' + sj;
      let s = this.sites.get(key);
      if (!s) { s = this.grow(si, sj); this.sites.set(key, s); }
      return s;
    }

    // what the ground at (x, z) is like, for choosing what to build there
    ground(x, z) {
      const T = this.T, o = T.heightG(x, z), f = o[4] - Math.floor(o[4]), gu = Math.max(1e-3, o[6]), gl = Math.hypot(o[1], o[2]) || 1;
      return { h: o[0], drop: o[5], gu, above: (1 - f) / gu, below: f / gu, nx: o[1] / gl, nz: o[2] / gl, crev: T.crevasseAt(x, z) };
    }

    grow(si, sj) {
      const T = this.T, seed = PA.hashInt(this.seed, si * 7919 + sj * 104729), r = new PA.RNG(seed), out = [];
      if (!r.chance(0.95)) return out;
      // a crevasse running through the site is the first thing to build over
      let cv = null;
      for (let i = 0; i < 60 && !cv; i++) {
        const x = (si + r.range(0.1, 0.9)) * SITE, z = (sj + r.range(0.1, 0.9)) * SITE, C = T.crevasseAt(x, z);
        if (C.inside && C.depth > 8 && C.hw > 0.9) cv = [x, z];
      }
      const first = cv && r.chance(0.8) ? 'cross' : r.chance(0.72) ? 'bench' : 'riser';
      for (let tries = 0; tries < 12 && !out.length; tries++) {
        // if what was wanted will not fit anywhere here, settle for something else
        const want = tries < 6 ? first : first === 'bench' ? 'riser' : 'bench';
        let x = cv && want === 'cross' ? cv[0] : (si + r.range(0.15, 0.85)) * SITE, z = cv && want === 'cross' ? cv[1] : (sj + r.range(0.15, 0.85)) * SITE;
        let g = this.ground(x, z);
        if (g.h < 2.5 || g.drop < 3) continue;
        // move to where the kind of thing wanted would stand: the middle of the bench, or the foot of the riser
        if (want === 'bench') { const m = (g.above - g.below) / 2; x += g.nx * m; z += g.nz * m; }
        else if (want === 'riser') { const m = g.above - r.range(1.2, 2.0); x += g.nx * m; z += g.nz * m; }
        x = snap(x); z = snap(z);
        if (T.nearPad(x, z, 12)) continue;
        g = this.ground(x, z);
        const D = new Draft(T, PA.hashInt(seed, tries + 1), x, z);
        let ok = false;
        if (want === 'cross') ok = g.crev.hw > 0 && this.crossing(D, g);
        else if (g.crev.hw > 0) ok = false;
        else if (want === 'riser') ok = g.drop > 5 && g.above > 0.7 && g.above < 2.4 && this[r.pick(['cave', 'cave', 'cave', 'tree', 'tree', 'facing', 'facing', 'scaffold', 'scaffold', 'scaffold'])](D, g);
        else ok = this.building(D, g);
        if (!ok) continue;
        const R = D.finish();
        if (R) out.push(R);
      }
      // high up, where the benches are narrow and little else fits, a second thing against a riser
      const top = T.summit ? (T.height((si + 0.5) * SITE, (sj + 0.5) * SITE) / T.summit.y - 0.66) / 0.1 : 0;
      for (let tries = 0; tries < 12 && out.length < (top > 1.5 ? 3 : 2) && r.chance(Math.min(1, top)); tries++) {
        let x = (si + r.range(0.15, 0.85)) * SITE, z = (sj + r.range(0.15, 0.85)) * SITE, g = this.ground(x, z);
        if (g.h < 2.5 || g.drop < 5) continue;
        const m = g.above - r.range(1.2, 2.0);
        x = snap(x + g.nx * m); z = snap(z + g.nz * m);
        if (T.nearPad(x, z, 12)) continue;
        g = this.ground(x, z);
        if (g.crev.hw > 0 || g.above < 0.7 || g.above > 2.4) continue;
        const D = new Draft(T, PA.hashInt(seed, tries + 101), x, z);
        if (!this[r.pick(['scaffold', 'scaffold', 'facing', 'facing', 'cave', 'cave', 'tree'])](D, g)) continue;
        const R = D.finish();
        if (R && !out.some((o) => o.box.x0 < R.box.x1 + 2 && R.box.x0 < o.box.x1 + 2 && o.box.z0 < R.box.z1 + 2 && R.box.z0 < o.box.z1 + 2)) out.push(R);
      }
      return out;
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
        const p = at(depth + 0.82, sx - 0.6), q = at(depth + 0.9, sx + 0.6);
        D.bar(p[0], q[0], y - 0.07, y, p[1], q[1], 'rung');
        y += r.range(0.7, 0.95);
      }
      const m = at(-1.5, 0); D.hint(m[0], yf, m[1], 'crouch', 2.5);
      return true;
    }

    // an old tree at the foot of a riser, taller than it: climb the branches and step across at the top
    tree(D, g) {
      const T = this.T, r = D.r;
      if (g.above < 1.1 || g.above > 2.2) return false;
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
        const p = c.P(-S + th + 0.6, S - th - 0.12), q = c.P(S - th - 0.6, S - th - 0.18);
        D.bar(p[0], q[0], y - 0.07, y, p[1], q[1], 'rung');
        y += r.range(0.75, 0.95);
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

  Ruins.STONE = STONE; Ruins.AIR = AIR; Ruins.LINE = LINE;
  PA.Ruins = Ruins;
})(typeof globalThis !== 'undefined' ? globalThis : this);
