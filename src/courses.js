// The Fells' courses: places in the hills and benches and at the foot of the risers that walking and climbing alone
// will not get a body across or up, made of the land itself. Flat-topped stacks of rock standing in a hollow, a jump
// apart; a slot too wide to jump with a fin of rock standing out of it to run along; low ribs of rock and overhangs
// across a gully, to vault and to slide under; a long dyke of rock with nothing through it but holes to crawl; and at a
// riser, shelves to leap up, a stair of boulders to catch, or a low cave into the rock with a way up inside to the
// bench above. (None in the Terraces or the Vents, whose pillars and fissures (TerrainC) are course enough.)
//
// Each is drawn as a ruin (ruins.js): boxes of cells, all of them the hill's own rock, so the tiles cut them out of the
// mountain like everything else on it. What a move is made on (a lip, a gap, the face of a fin) is laid exactly; the
// rest is worn ragged (Lay.wob), so none of it looks built. Each is laid on its own ground: s up the hill (along a, one
// way of the grid), t across it.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp } = PA;
  const Ruins = PA.Ruins, Draft = Ruins.Draft, ROCK = Ruins.ROCK, AIR = Ruins.AIR;
  const XZ = 0.5, YL = 0.25, SITE = 24;
  // (why a course would not go where it was tried, counted when PA.courseWhy is an object: for tuning)
  const no = (k) => { if (PA.courseWhy) PA.courseWhy[k] = (PA.courseWhy[k] || 0) + 1; return null; };
  const snap = (v) => Math.round(v / XZ) * XZ, qz = (v) => Math.floor(v / YL + 1e-6) * YL, qu = (v) => Math.ceil(v / YL - 1e-6) * YL;

  // what is laid where, stretch by stretch: anywhere on the open hill or a bench, and against the foot of a riser
  const OPEN = {
    cistern: { gallery: 2, channel: 2, hurdles: 2, culvert: 1 },
    galleries: { gallery: 4, channel: 1, hurdles: 1, culvert: 1 },
    aviary: { gallery: 1, channel: 4, hurdles: 1, culvert: 1 },
    foundry: { gallery: 1, channel: 1, hurdles: 3, culvert: 2 },
    choir: { gallery: 2, channel: 2, hurdles: 2, culvert: 1 },
    glass: { gallery: 2, channel: 3, hurdles: 1, culvert: 1 },
    crown: { gallery: 2, channel: 2, hurdles: 2, culvert: 1 },
  };
  const FOOT = {
    cistern: { terraces: 2, adit: 1, blocks: 1 },
    galleries: { terraces: 3, adit: 1, blocks: 1 },
    aviary: { terraces: 2, adit: 1, blocks: 2 },
    foundry: { terraces: 1, adit: 3, blocks: 2 },
    choir: { terraces: 2, adit: 2, blocks: 1 },
    glass: { terraces: 2, adit: 2, blocks: 2 },
    crown: { terraces: 2, adit: 1, blocks: 3 },
  };
  // (on the Fells, by place, what each stretch's rock makes: geos and sea caves on the shore, boulder stairs among the
  // tors, caves in the limestone, steps the ice cut on the slabs, blocks on the blockfield)
  const FELL_OPEN = {
    f_skerries: { channel: 3, hurdles: 3, gallery: 2, culvert: 2 },
    f_tors: { gallery: 3, hurdles: 2, channel: 2, culvert: 1 },
    f_clints: { channel: 3, culvert: 3, gallery: 2, hurdles: 1 },
    f_slabs: { gallery: 2, channel: 3, hurdles: 2, culvert: 1 },
    f_blocks: { gallery: 3, hurdles: 2, channel: 2, culvert: 1 },
  };
  const FELL_FOOT = {
    f_skerries: { terraces: 2, blocks: 2, adit: 2 },
    f_tors: { blocks: 4, terraces: 1, adit: 1 },
    f_clints: { adit: 4, terraces: 2, blocks: 1 },
    f_slabs: { terraces: 3, blocks: 2, adit: 1 },
    f_blocks: { blocks: 4, terraces: 2, adit: 1 },
  };
  // (how far a course may reach past its own site: no further than halfway into the next, so that only those next to
  // each other can run into each other)
  const SPILL = 12;

  // a course's own ground: s along a (a unit step of the grid), t across it, from (x, z)
  class Lay {
    constructor(T, D, x, z, a, memo) { this.T = T; this.D = D; this.x = x; this.z = z; this.a = a; this.b = [-a[1], a[0]]; this.memo = memo || new Map(); }
    at(s, t) { return [this.x + this.a[0] * s + this.b[0] * t, this.z + this.a[1] * s + this.b[1] * t]; }
    // the ground as it lies under any boulder strewn on it (a course is cut through those), kept for all the courses
    // being laid round about, as many lay over the same ground
    g(s, t) {
      const [x, z] = this.at(s, t), k = (Math.round(x * 4) + 8192) * 16384 + Math.round(z * 4) + 8192;
      let h = this.memo.get(k);
      if (h === undefined) {
        h = this.T.bed(x, z)[0];
        if (this.memo.size > 400000) this.memo.clear();
        this.memo.set(k, h);
      }
      return h;
    }
    // the same ground, from further along
    from(s) { const [x, z] = this.at(s, 0); return new Lay(this.T, this.D, x, z, this.a, this.memo); }
    // the lowest and the highest of the ground over a rectangle
    span(s0, s1, t0, t1) {
      let lo = 1e9, hi = -1e9;
      for (let s = s0 + XZ / 2; s < s1; s += XZ) for (let t = t0 + XZ / 2; t < t1; t += XZ) { const h = this.g(s, t); if (h < lo) lo = h; if (h > hi) hi = h; }
      return [lo, hi];
    }
    box(s0, s1, t0, t1, y0, y1, v) {
      if (y1 <= y0 || s1 <= s0 || t1 <= t0) return;
      const [x0, z0] = this.at(s0, t0), [x1, z1] = this.at(s1, t1);
      this.D.put(x0, x1, y0, y1, z0, z1, v, false);
    }
    // the hill's own rock: nothing on the Fells is dressed or built
    rock(s0, s1, t0, t1, y0, y1) { if (t1 < t0) [t0, t1] = [t1, t0]; this.box(s0, s1, t0, t1, y0, y1, ROCK); }
    // Smooth wobbles, from lo to hi, along a line (wob: u) or over the ground (wob2: u, w): a value every k metres,
    // eased between. They are drawn from the course's own second stream, so how ragged it is changes nothing else
    // about it. They make what is not used ragged, as weathered rock is: the far side of a wall, the ends of a dyke,
    // the floor of a slot, the edges of a cut; never a lip, a gap or a face that a move is made on.
    wob(lo, hi, k) {
      const R = this.rough(), v = new Map(), kn = (i) => { let q = v.get(i); if (q === undefined) v.set(i, (q = R.f())); return q; };
      return (u) => { const i = Math.floor(u / k), f = u / k - i, e = f * f * (3 - 2 * f); return lo + (hi - lo) * (kn(i) + (kn(i + 1) - kn(i)) * e); };
    }
    wob2(lo, hi, k) {
      const R = this.rough(), v = new Map(), kn = (i, j) => { const key = i * 8191 + j; let q = v.get(key); if (q === undefined) v.set(key, (q = R.f())); return q; };
      return (u, w) => {
        const i = Math.floor(u / k), j = Math.floor(w / k), f = u / k - i, g = w / k - j, e = f * f * (3 - 2 * f), h = g * g * (3 - 2 * g);
        const a = kn(i, j) + (kn(i + 1, j) - kn(i, j)) * e, b = kn(i, j + 1) + (kn(i + 1, j + 1) - kn(i, j + 1)) * e;
        return lo + (hi - lo) * (a + (b - a) * h);
      };
    }
    rough() { return this.D.rough || (this.D.rough = new PA.RNG(PA.hashInt(this.D.seed, 0x0e0))); }
    // rubble over a floor at y across a rectangle: lumps of rock up to hi high, where keep(s, t) allows
    rubble(s0, s1, t0, t1, y, hi, keep) {
      const n = this.wob2(-hi, hi, 1.5);
      for (let s = s0; s < s1 - 1e-6; s += XZ) for (let t = t0; t < t1 - 1e-6; t += XZ) {
        const d = qz(n(s, t));
        const yy = typeof y === 'function' ? y(s + XZ / 2) : y;
        if (d > 0 && (!keep || keep(s + XZ / 2, t + XZ / 2))) this.rock(s, s + XZ, t, t + XZ, yy - 1, yy + d);
      }
    }
    // rock filled up to h; the air above h cleared; both
    raise(s0, s1, t0, t1, h) { this.box(s0, s1, t0, t1, Math.min(this.span(s0, s1, t0, t1)[0], h) - 2, h, ROCK); }
    cut(s0, s1, t0, t1, h) { this.box(s0, s1, t0, t1, h, Math.max(this.span(s0, s1, t0, t1)[1], this.landHi(s0, s1, t0, t1), h) + 5, AIR); }
    // the highest the land of a stretch (fell_land.js) stands over a rectangle, where there is one: a cut clears it too
    landHi(s0, s1, t0, t1) {
      let hi = -1e9;
      if (this.T.fellLand) for (let s = s0 + XZ / 2; s < s1; s += XZ) for (let t = t0 + XZ / 2; t < t1; t += XZ) { const [x, z] = this.at(s, t); hi = Math.max(hi, this.T.height(x, z)); }
      return hi;
    }
    level(s0, s1, t0, t1, h) { this.raise(s0, s1, t0, t1, h); this.cut(s0, s1, t0, t1, h); }
    // whether a riser (or anything as sheer) runs through a rectangle: a step of more than two metres between any two
    // points of it a cell apart
    // (looked for a metre apart: a riser is a step in the ground, not a slope, so none slips between)
    sheer(s0, s1, t0, t1) {
      for (let t = t0 + XZ / 2; t < t1; t += 2) {
        let hp = this.g(s0 + XZ / 2, t);
        for (let s = s0 + 1.5 * XZ; s < s1; s += 1) { const h = this.g(s, t); if (Math.abs(h - hp) > 2) return true; hp = h; }
      }
      for (let s = s0 + XZ / 2; s < s1; s += 2) {
        let hp = this.g(s, t0 + XZ / 2);
        for (let t = t0 + 1.5 * XZ; t < t1; t += 1) { const h = this.g(s, t); if (Math.abs(h - hp) > 2) return true; hp = h; }
      }
      return false;
    }
    // strip by strip along s: f(s0, s1, middle)
    each(s0, s1, f) { for (let s = s0; s < s1 - 1e-6; s += XZ) f(s, s + XZ, s + XZ / 2); }
    hint(s, t, y, id, r) { const [x, z] = this.at(s, t); this.D.hint(x, y, z, id, r); }
  }

  Object.assign(Ruins.prototype, {
    // the course on a site, if it has one, worked out from the site alone (and kept)
    courseAt(si, sj) {
      const key = si + ',' + sj, C = this.courses || (this.courses = new Map());
      if (!C.has(key)) C.set(key, this.course(si, sj, PA.hashInt(this.seed, si * 7919 + sj * 104729)));
      return C.get(key);
    },
    // (the same, a slice at a time: what warm() works out)
    *courseWarm(si, sj) {
      const key = si + ',' + sj, C = this.courses || (this.courses = new Map());
      if (!C.has(key)) { const K = yield* this.courseG(si, sj, PA.hashInt(this.seed, si * 7919 + sj * 104729)); if (!C.has(key)) C.set(key, K); }
      return C.get(key);
    },

    // whether the course C can go on its site, with what is built there already (out). (Where it was laid it was
    // already kept clear of everything that could be in its way: see course.)
    // (and none comes near the tor on a summit that has one: W.summitTor)
    courseFits(si, sj, C, out) { return !this.crowds(out, C, 1) && !(this.T.torKeepsOff && this.T.torKeepsOff(C.box)); },

    // what a course must keep clear of: the waymarks round about, every broken ledge on its site or one next to it, and
    // the courses of the sites next to it that are laid before it. The sites are laid in four turns, by whether each
    // is odd or even along x and along z, so that working out a course never needs more than three turns' worth.
    inWay(si, sj, R) {
      for (const m of this.T.marks || []) if (Math.abs(m.x - (si + 0.5) * SITE) < 80 && Math.abs(m.z - (sj + 0.5) * SITE) < 80 && this.crowds([this.markBox(m)], R, 3)) return 'mark';
      const turn = (i, j) => (i & 1) + 2 * (j & 1), mine = turn(si, sj);
      const B = R.box;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        // (a ledge keeps to within a few metres of its own site: only those whose sites it comes near are looked for)
        const x0 = (si + a) * SITE - 10, z0 = (sj + b) * SITE - 10;
        const L = B.x1 > x0 && B.x0 < x0 + SITE + 20 && B.z1 > z0 && B.z0 < z0 + SITE + 20 ? this.ledgeAt(si + a, sj + b) : null;
        if (L && this.crowds([L], R, 2)) return 'ledge';
        if (turn(si + a, sj + b) >= mine) continue;
        const C = this.courseAt(si + a, sj + b);
        // (W.tunnelRun.turn: a burrow there may stand wall to wall with a neighbour's course)
        if (C && this.crowds([C], R, R.kind === 'burrow' && this.T.W && this.T.W.tunnelRun && this.T.W.tunnelRun.turn ? 0 : 2)) return 'course';
      }
      return null;
    },

    // how far a waymark's ruin reaches
    markBox(m) {
      if (!m.reach) {
        const D = new Draft(this.T, 1, m.x, m.z);
        this.waymark(D, m);
        const R = D.finish();
        m.reach = R || { box: { x0: m.x - 6, x1: m.x + 6, z0: m.z - 6, z1: m.z + 6 } };
      }
      return m.reach;
    },

    // a course worked out a piece at a time (see Ruins.warm): first the courses it must keep clear of and the ledges
    // round it, then itself
    *warmCourse(si, sj) {
      if (this.has('courses', si, sj)) return;
      const turn = (i, j) => (i & 1) + 2 * (j & 1), mine = turn(si, sj);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if (turn(si + a, sj + b) < mine) yield* this.warmCourse(si + a, sj + b);
        if (!this.has('ledges', si + a, sj + b)) { yield* this.ledgeWarm(si + a, sj + b); yield; }
      }
      yield* this.courseWarm(si, sj);
      yield;
    },

    // whether a ruin R would stand in a course on this site or one round it
    coursed(si, sj, R) {
      if (!this.T.courses) return false;
      // (a course keeps to within SPILL of its own site: only those whose sites R comes near are looked for)
      const B = R.box, m = 1.5 + SPILL;
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
        const i = si + a, j = sj + b;
        if (B.x1 + m <= i * SITE || B.x0 - m >= (i + 1) * SITE || B.z1 + m <= j * SITE || B.z0 - m >= (j + 1) * SITE) continue;
        const C = this.courseAt(i, j);
        if (C && this.crowds([C], R, 1.5)) return true;
      }
      return false;
    },

    // how far (x, z) is from the way the marks set out
    offRoute(x, z) { return this.T.route ? this.T.offRoute(x, z) : 1e9; },

    // where the way the marks set out passes nearest the middle of a site, if it passes through it
    routeIn(si, sj) {
      const rt = this.T.route ? this.T.route() : [], cx = (si + 0.5) * SITE, cz = (sj + 0.5) * SITE;
      let best = null, bd = 1e9;
      for (let i = 0; i + 1 < rt.length; i++) {
        const [ax, az] = rt[i], [bx, bz] = rt[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        const t = clamp(((cx - ax) * dx + (cz - az) * dz) / L2, 0, 1), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(px - cx, pz - cz);
        if (Math.floor(px / SITE) === si && Math.floor(pz / SITE) === sj && d < bd) { bd = d; best = [px, pz]; }
      }
      return best;
    },

    // which way is up the bedding at (x, z): a unit step (ux, uz), the way of the grid nearest it (a) and how near
    upAt(x, z) {
      const T = this.T, e = 1.5, U = (px, pz) => T.heightG(px, pz)[4];
      const gx = U(x + e, z) - U(x - e, z), gz = U(x, z + e) - U(x, z - e), l = Math.hypot(gx, gz);
      if (l < 1e-6) return null;
      const ux = gx / l, uz = gz / l, a = Math.abs(ux) > Math.abs(uz) ? [Math.sign(ux), 0] : [0, Math.sign(uz)];
      return { ux, uz, a, cos: Math.max(Math.abs(ux), Math.abs(uz)) };
    },

    // where risers run through a site: points on the line of each foot, every few metres, with the way up there
    risersIn(si, sj) {
      const T = this.T, S = 3, n = SITE / S + 1, U = [], out = [];
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = T.heightG(si * SITE + i * S, sj * SITE + j * S); U.push([o[4], o[5]]); }
      const cross = (i0, j0, i1, j1) => {
        const A = U[j0 * n + i0], B = U[j1 * n + i1], na = Math.floor(A[0]), nb = Math.floor(B[0]);
        if (na === nb) return;
        // (the riser at the top of the lower band, if it is one)
        const lo = Math.min(na, nb), dropLo = na < nb ? A[1] : B[1];
        if (dropLo < 4.5) return;
        let ax = si * SITE + i0 * S, az = sj * SITE + j0 * S, bx = si * SITE + i1 * S, bz = sj * SITE + j1 * S;
        for (let k = 0; k < 7; k++) {
          const mx = (ax + bx) / 2, mz = (az + bz) / 2, m = T.heightG(mx, mz)[4] >= lo + 1;
          if (m === (na > lo)) { ax = mx; az = mz; } else { bx = mx; bz = mz; }
        }
        out.push({ x: (ax + bx) / 2, z: (az + bz) / 2 });
      };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (i + 1 < n) cross(i, j, i + 1, j); if (j + 1 < n) cross(i, j, i, j + 1); }
      return out;
    },

    // a place on the site for something on open ground: in the middle of its band (clear of the riser at its foot,
    // and of the one at its top if it has one), as near as can be to (x, z)
    openAt(x, z) {
      const o = this.T.heightG(x, z), f = o[4] - Math.floor(o[4]), u = this.upAt(x, z);
      if (!u) return null;
      const e = 1.5, gl = Math.hypot(this.T.heightG(x + u.ux * e, z + u.uz * e)[4] - this.T.heightG(x - u.ux * e, z - u.uz * e)[4]) / (2 * e);
      let m = clamp((0.5 - f) / Math.max(gl, 1e-3), -12, 12);
      // (where a crevasse runs down the middle of the bench, the middle of the half beside it nearer (x, z))
      const cv = this.T.crevasseAt(x + u.ux * m, z + u.uz * m);
      if (cv.hw > 0) m += (f < 0.5 ? -1 : 1) * clamp((cv.hw + 0.5 / Math.max(gl, 1e-3)) / 2, 0, 14);
      const p = this.upAt(x + u.ux * m, z + u.uz * m);
      return p && { x: x + u.ux * m, z: z + u.uz * m, a: p.a, cos: p.cos };
    },

    // whether (x, z) is in a crevasse, or within m of its edge
    inCrevasse(x, z, m) {
      const C = this.T.crevasseAt(x, z);
      return C.hw > 0 && Math.abs(C.off) < C.hw + m;
    },

    course(si, sj, seed) { const it = this.courseG(si, sj, seed); for (;;) { const s = it.next(); if (s.done) return s.value; } },
    *courseG(si, sj, seed) {
      const T = this.T, r = new PA.RNG(PA.hashInt(seed, 0xc0de)), cx = (si + 0.5) * SITE, cz = (sj + 0.5) * SITE;
      const cy = T.height(cx, cz), place = T.stretchAt(cx, cy, cz), own = T.placeAt(cx, cy, cz);
      // (W.summitTor: the Summit is a stretch with ground of its own round the tor, and only the tor is kept clear: courseFits)
      if (place === 'summit' && !(T.W && T.W.summitTor)) return null;
      // (W.courseTierOff: one yes or no to a stretch by how many cliffs lie below it: no course on a site whose middle is in it)
      if (T.W && T.W.courseTierOff && T.tierOf && T.W.courseTierOff[T.tierOf(T.heightG(cx, cz)[4])]) return no('tier');
      // (nor in the Fells' fields: the Terraces' columns and the Vents' fissures are course enough)
      // (W.tunnelOnly: true, or one yes or no to a stretch by how many cliffs lie below it: there, at a riser's foot, nothing but burrows)
      // (a site that reaches into such a stretch counts: the cliff at the stretch's foot is in the sites below it)
      const tun = T.W && T.W.tunnelOnly, tunnel = tun === true || !!(tun && T.tierOf && [0, 1, 2, 3, 4, 5, 6, 7, 8].some((q) => tun[T.tierOf(T.heightG(cx + ((q % 3) - 1) * SITE * 0.5, cz + (Math.floor(q / 3) - 1) * SITE * 0.5)[4])]));
      if (!tunnel && T.fieldAt && T.fieldAt(cx, cz, T.heightG(cx, cz)[4])) return no('field');
      // (a site the way up passes through always tries for one)
      const on = this.routeIn(si, sj);
      if (!on && !r.chance(this.offRoute(cx, cz) < 36 ? 0.9 : 0.6)) return no('chance');
      // what is wanted here is chosen first: against a riser if the site is on a bench under one, half the time; if
      // it will not fit anywhere on the site, something on the open ground instead
      const tried = new Set(), r2 = new PA.RNG(PA.hashInt(seed, 0xc0e1)), pick = (foot, again) => {
        const [fell, plain] = foot ? [FELL_FOOT, FOOT] : [FELL_OPEN, OPEN];
        const all = foot && tunnel ? [['burrow', 1]] : Object.entries(fell[own] || plain[place] || plain.cistern), left = all.filter(([k]) => !tried.has(k));
        const k = (again ? r2 : r).weighted(left.length ? left : all);
        tried.add(k);
        return k;
      };
      // (W.courseFootOff: one yes or no to a stretch: there no course is laid at a riser's foot, so its risers are got up by the hands or not at all)
      const cfo = T.W && T.W.courseFootOff, noFoot = !!(cfo && T.tierOf && cfo[T.tierOf(T.heightG(cx, cz)[4])]);
      let foot = T.heightG(cx, cz)[5] > 4.5 && (r.chance(0.5) || tunnel) && !noFoot, kind = pick(foot);
      const memo = this.lie || (this.lie = new Map()), feet = foot ? this.risersIn(si, sj) : [];
      if (foot && !feet.length) { foot = false; kind = pick(false); }
      // (first where the way the marks set out passes, then anywhere on the site)
      if (on) feet.sort((p, q) => Math.hypot(p.x - on[0], p.z - on[1]) - Math.hypot(q.x - on[0], q.z - on[1]));
      // (a few tries at a riser, then the full count on the open ground, where a kind that will not lie here after a
      // few tries gives way to another)
      // (W.tunnelRun.turn: a burrow with a run-out is long, and is often refused for crowding its neighbours or its site:
      // there more tries at the riser, the two forms by turns, and the plain burrow only after twelve of them)
      const TT = !!(tunnel && T.W.tunnelRun && T.W.tunnelRun.turn);
      const NF = foot ? (TT ? 14 : on ? 8 : 5) : 0, N = NF + (on ? 24 : 10), turn = on ? 8 : 5;
      let tq = Date.now();
      for (let tries = 0; tries < N; tries++) {
        if (Date.now() - tq > 8) { yield; tq = Date.now(); }
        if (tries === NF && foot) { foot = false; kind = pick(false); }
        else if (!foot && tries > NF && (tries - NF) % turn === 0) kind = pick(false, true);
        const near = on && (foot ? tries < NF : tries - NF < 16);
        let up;
        if (foot) {
          const c = near ? feet[Math.min(feet.length - 1, r.int(0, 2))] : r.pick(feet), u = this.upAt(c.x, c.z);
          up = u && { x: c.x, z: c.z, a: u.a, cos: u.cos };
        } else if (near) up = this.openAt(on[0] + r.range(-5, 5), on[1] + r.range(-5, 5));
        else up = this.openAt((si + r.range(0.2, 0.8)) * SITE, (sj + r.range(0.2, 0.8)) * SITE);
        if (!up || up.cos < 0.72) { no(foot ? 'foot:skew' : 'open:skew'); continue; }
        const px = snap(up.x), pz = snap(up.z);
        if (T.height(px, pz) < 3) { no('low'); continue; }
        if (this.inCrevasse(px, pz, 3)) { no('crevasse'); continue; }
        if (px < si * SITE - 6 || px > (si + 1) * SITE + 6 || pz < sj * SITE - 6 || pz > (sj + 1) * SITE + 6) { no('off'); continue; }
        const D = new Draft(T, PA.hashInt(seed, 0xc0df + tries), px, pz), L = new Lay(T, D, px, pz, up.a, memo);
        D.kind = kind;
        // (every other try the plain form of a kind that has a longer one: so that where the longer will not lie, the plain one does)
        L.plain = TT ? tries >= 12 && !T.W.tunnelRun.only : tries % 2 === 1; L.turnFirst = TT && tries % 2 === 1;
        const info = this['c_' + kind](L, D.r);
        if (!info) continue;
        const R = D.finish();
        if (!R) { no('empty'); continue; }
        const b = R.box;
        if (b.x0 < si * SITE - SPILL || b.x1 > (si + 1) * SITE + SPILL || b.z0 < sj * SITE - SPILL || b.z1 > (sj + 1) * SITE + SPILL) { no(kind + ':spill'); continue; }
        // clear of the shore where the climb starts, the summit, the waymarks, ledges and courses round about, and of
        // any crevasse
        const away = (p, m) => p.x > b.x0 - m && p.x < b.x1 + m && p.z > b.z0 - m && p.z < b.z1 + m;
        if (T.pads.some((p) => away(p, p.r + 4))) { no('pad'); continue; }
        const why = this.inWay(si, sj, R);
        if (why) { no(why); continue; }
        let split = false;
        for (let qx = b.x0; qx <= b.x1 + 1.9 && !split; qx += 2) for (let qz_ = b.z0; qz_ <= b.z1 + 1.9 && !split; qz_ += 2) split = this.inCrevasse(Math.min(qx, b.x1), Math.min(qz_, b.z1), 1);
        if (split) { no('crevasse'); continue; }
        // (nor over the pillars or fissures the land has laid, but for a way over a fissure)
        if (T.fields && this.overField(b)) { no(kind + ':field'); continue; }
        R.course = Object.assign({ kind, x: px, z: pz, a: up.a }, info);
        return R;
      }
      return null;
    },

    // whether any of a box is over ground a field has laid exactly (a column or a cleft, or a fissure); a stretch's
    // land is cut through like the hill
    overField(b) {
      const T = this.T, LAID = PA.Terrain.LAID;
      for (let x = b.x0; x <= b.x1 + 0.9; x += 1) for (let z = b.z0; z <= b.z1 + 0.9; z += 1) {
        const px = Math.min(x, b.x1), pz = Math.min(z, b.z1);
        if (T.fieldHere && T.fieldHere(px, pz) && T.heightG(px, pz)[LAID] === 1) return true;
      }
      return false;
    },

    // ------------------------------------------------------------ on the open hill
    // A slot across the way, too wide to jump, with a fin of rock standing out of it along the way to run on: the way to it
    // cut level into the hill for the length of the wall before it (stairs down to that from further back), and the
    // far side as high as the near for as far as the wall goes, then stairs up to meet the hill. Stairs out of the
    // slot at the end away from the wall; on a wide one, a second wall five metres in.
    c_channel(L0, r) {
      const half = snap(r.range(5, 7)), ext = snap(r.range(3, 4.5)), w = snap(r.range(5, 6)), side = r.sign();
      const L = L0.from(-3), rim = qz(L.g(-0.5, 0));
      // the way to it level with its near edge for 4.5 m, then stairs down to the hill (or through a hump, cut down
      // to it), as far back as it takes to meet the hill; the far side a quarter higher for three metres, then stairs
      // up until they meet the hill
      let back = 4.5, fwd = 3;
      for (; back < 12; back += XZ) { const [lo, hi] = L.span(-back - XZ, -back, -half, half), d = back - 4.5; if (lo >= rim - d - 0.25 && hi <= rim + 0.5 * d + 0.25) break; }
      for (; fwd < 14; fwd += XZ) { const [, hi] = L.span(w + fwd, w + fwd + XZ, -half, half); if (hi <= rim + 0.25 + 0.75 * (fwd - 3) + 0.25) break; }
      if (back >= 12) return no('channel:back');
      if (L.sheer(-back, w + fwd, -half - ext, half + ext)) return no('channel:sheer');
      if (fwd >= 14) return no('channel:far');
      // (nor where the hill falls away past the far side: a run along the wall carries a body past it)
      if (L.span(w + fwd, w + fwd + 5, -half, half)[0] < rim - 1) return no('channel:drop');
      if (L.span(0, w, -half - ext, half + ext)[0] < rim - 2.5) return no('channel:slot');
      // (nowhere it would fill with the sea)
      if (rim < 5.5) return no('channel:sea');
      const floor = qz(rim - r.range(3.8, 4.2)), rl = rim - floor + 0.5, tEnd = -side * (half + ext);
      const walls = [];
      for (let k = 0; k < (half >= 6.5 ? 2 : 1); k++) walls.push(side * (half - 1.25 - 5 * k));
      // (the stairs worn narrower here and there, their sides ragged: a way worn through the hill, not a flight)
      const bl = L.wob(0, 3, 2.5), br = L.wob(0, 3, 2.5), sl = (m, d) => (d > 0 ? snap(bl(m)) : 0), sr = (m, d) => (d > 0 ? snap(br(m)) : 0);
      L.each(-back, 0, (a, b, m) => { const d = Math.max(0, -m - 4.5), t0 = -half + sl(m, d), t1 = half - sr(m, d); L.cut(a, b, t0, t1, qz(rim + 0.5 * d)); L.raise(a, b, t0, t1, qu(rim - d)); });
      // (and the stairs on, on the Fells, filled where the land has sunk the ground under them)
      L.each(w, w + fwd, (a, b, m) => { const d = Math.max(0, m - w - 3), y = qz(rim + 0.25 + 0.75 * d); L.cut(a, b, -half + sl(m, d), half - sr(m, d), y); if (d === 0) L.raise(a, b, -half, half, rim + 0.25); else if (L.T.ownRock) L.raise(a, b, -half + sl(m, d), half - sr(m, d), y); });
      // the slot: about four metres down, a way up out of it at the end away from the walls. Away from where a body
      // runs along a wall and leaps, its edges are worn back unevenly; rubble lies on its floor.
      // The way out is a path worn up a bank of broken rock that closes the slot's end.
      const used = (t) => walls.some((tw) => Math.abs(t - tw) < 3), e0 = L.wob(0, 1.25, 2), e1 = L.wob(0, 1.25, 2);
      const pc = L.wob(1.5, w - 1.5, 3), pw = L.wob(0.75, 1.25, 2), bank = L.wob2(0.5, 1.75, 1.5);
      for (let t = -half - ext; t < half + ext; t += XZ) {
        const m = t + XZ / 2, a = used(m) ? 0 : snap(e0(m)), b = used(m) ? 0 : snap(e1(m));
        const top = Math.min(rim + 0.5, qz(floor + Math.max(0, rl - Math.abs(m - tEnd))));
        L.level(-a, w + b, t, t + XZ, top);
        if (top > floor) L.each(-a, w + b, (s0, s1, ms) => { if (Math.abs(ms - pc(m)) > pw(m)) L.rock(s0, s1, t, t + XZ, floor - 1, qz(Math.min(rim + 1, top + bank(ms, m)))); });
      }
      L.rubble(0, w, -half - ext, half + ext, floor, 0.9, (_, t) => Math.abs(t - tEnd) > rl + 1.5);
      // the walls: fins of rock standing up out of the slot, the face toward its middle sheer and straight to run
      // along, the far side and the top weathered, each end sinking into the ground
      const R = L.rough();
      for (const tw of walls) {
        const inner = tw - side * 0.25, thick = L.wob(0, 0.75, 1.5), tp = L.wob(-0.25, 1, 2), e = snap(R.range(1.5, 3)), BT = this.T.W && this.T.W.bluntTops ? 0.5 : 0; // (bluntTops: a wall's top a metre across)
        L.each(-4, w + 3, (a, b, m) => L.rock(a, b, inner, tw + side * (0.25 + BT + snap(thick(m))), floor - 1, qz(rim + 2.5 + tp(m))));
        L.each(-4 - e, -4, (a, b, m) => L.rock(a, b, inner, tw + side * (0.25 + BT), floor - 1, qz(rim + 0.5 + (2 * (m + 4 + e)) / e)));
        L.each(w + 3, w + 3 + e, (a, b, m) => L.rock(a, b, inner, tw + side * (0.25 + BT), floor - 1, qz(rim + 2.5 - (2 * (m - w - 3)) / e)));
      }
      L.hint(-5, walls[0] - side * 1.3, rim, 'wallrun');
      return { ox: L.x, oz: L.z, s0: 0, w, rim, floor, half, ext, side, walls, top: rim + 2.5, back, fwd };
    },

    // A hollow running up the hill, flat-topped stacks of rock standing in it a jump apart, their tops climbing more
    // slowly than the hill; where two stand too far apart for a jump, a fin of rock between them to run along. A way
    // down into it at the bottom, and up out of it from the last stack.
    c_gallery(L0, r) {
      const L = L0.from(-12), half = snap(r.range(4.5, 6)), DP = 4.25;
      const P0 = qz(L.g(0, 0)), gp = clamp(((L.g(24, 0) - P0) / 24) * 0.35, 0.03, 0.1);
      const topAt = (s) => qz(P0 + gp * s), floorAt = (s) => topAt(s) - DP;
      if (floorAt(0) < 1.5) return no('gallery:sea');
      const Lc = r.range(12, 17), pil = [], walls = [];
      let t = snap(r.range(-half + 3, half - 3)), wid = snap(r.range(2.5, 3.5)), len = snap(r.range(2.5, 3.5)), s = 0, wideLast = true;
      pil.push({ s0: 0, s1: len, t0: snap(t - wid / 2), t1: snap(t - wid / 2) + wid });
      while (s + len < Lc) {
        const prev = pil[pil.length - 1], wide = !wideLast && r.chance(0.35);
        // (the stack a wall starts beside is long enough that a body jumping onto it lands before the wall begins, and
        // is not carried off along it)
        if (wide) prev.s1 = Math.max(prev.s1, prev.s0 + 3.5);
        // (a jump is at most two and a half metres: the stacks climb, and a run taken off a stride early still lands)
        const gap = wide ? snap(r.range(4.5, 5.5)) : snap(r.range(1.5, 2.7));
        // (a run along a wall carries a body well past its end: the pillar after one is a long one)
        const nw = snap(r.range(2.5, 3.5)), nl = wide ? snap(r.range(4.5, 5.5)) : snap(r.range(2.5, 3.5));
        const lim = (prev.t1 - prev.t0 + nw) / 2 - 1.25;
        const nt = snap(clamp(t + r.range(-lim, lim), -half + 1.5 + nw / 2, half - 1.5 - nw / 2));
        const q = { s0: prev.s1 + gap, s1: prev.s1 + gap + nl, t0: snap(nt - nw / 2), t1: snap(nt - nw / 2) + nw };
        if (wide) {
          // the wall goes along whichever side of the pillar before has room for it, and the next stands flush with
          // the same side, so a run along the pillar's edge is a run along the wall and lands on the next
          const up = prev.t1 <= half - 1;
          if (up) { q.t1 = prev.t1; q.t0 = Math.max(-half + 0.5, q.t1 - nw); } else { q.t0 = prev.t0; q.t1 = Math.min(half - 0.5, q.t0 + nw); }
          walls.push({ s0: prev.s1 - 1.5, s1: q.s0 + 1, t0: up ? prev.t1 : prev.t0 - 0.5, out: up ? 1 : -1, h: qz(topAt((prev.s1 + q.s0) / 2) + 2.25) });
        }
        pil.push(q);
        wideLast = wide; t = (q.t0 + q.t1) / 2; s = q.s0; len = nl; wid = q.t1 - q.t0;
      }
      // the way up out of it from the last stack; on a narrow bench or a steep one, fewer stacks (three at the least)
      const outOf = (q) => {
        const Pl = topAt((q.s0 + q.s1) / 2), lm = (q.t0 + q.t1) / 2;
        let out = 4;
        for (let k = 0; k < 3; k++) out = Math.max(4, Math.ceil(L.g(q.s1 + out, lm) - Pl) + 1.5);
        return snap(q.s1 + out);
      };
      let Lf = outOf(pil[pil.length - 1]);
      while (pil.length > 3 && (Lf > 34 || L.sheer(-1, Lf + 1, -half - 1, half + 1))) {
        pil.pop();
        const q = pil[pil.length - 1];
        for (let i = walls.length - 1; i >= 0; i--) if (walls[i].s1 > q.s1) walls.splice(i, 1);
        Lf = outOf(q);
      }
      const last = pil[pil.length - 1], Pl = topAt((last.s0 + last.s1) / 2);
      if (Lf > 34) return no('gallery:long');
      if (L.sheer(-1, Lf + 1, -half - 1, half + 1)) return no('gallery:sheer');
      // sunk deep all along, and walled to either side
      for (let u = 0; u <= Lf; u += 1) for (const tt of [-half, 0, half]) if (L.g(u, tt) < floorAt(u) + 2) return no('gallery:shallow');
      // (its sides worn back unevenly, rubble on its floor)
      const eL = L.wob(0, 1.5, 2.5), eR = L.wob(0, 1.5, 2.5);
      L.each(0, Lf, (a, b, m) => L.level(a, b, -half - snap(eL(m)), half + snap(eR(m)), floorAt(m)));
      // a way down into it at the bottom end, on the side away from the first pillar
      const first = pil[0], sideT = first.t0 + first.t1 > 0 ? -half : half - 2;
      L.rubble(0, Lf, -half, half, floorAt, 0.75, (ss, tt) => !(ss < DP + 3 && tt > sideT - 0.5 && tt < sideT + 2.5));
      L.each(0, DP + 2, (a, b, m) => L.raise(a, b, sideT, sideT + 2, Math.min(qz(L.span(a, b, sideT, sideT + 2)[0]), qz(Math.max(floorAt(m), P0 + 0.25 - m * 0.9)))));
      // the pillars: stacks of rock, flat on top, broader at the foot here and there; the ones off the line worn at
      // the corners too
      const R = L.rough();
      const stack = (q, top, worn) => {
        L.box(q.s0, q.s1, q.t0, q.t1, floorAt(q.s0) - 1, top, ROCK);
        for (const [a0, a1, b0, b1] of [[-1, 0, 0, 0], [0, 1, 0, 0], [0, 0, -1, 0], [0, 0, 0, 1]]) {
          if (!R.chance(0.6)) continue;
          const f = snap(R.range(0.5, 1));
          L.rock(q.s0 + a0 * f, q.s1 + a1 * f, q.t0 + b0 * f, q.t1 + b1 * f, floorAt(q.s0) - 1, qz(top - R.range(2.25, 3.25)));
        }
        if (worn) for (const [cs, ct] of [[q.s0, q.t0], [q.s1 - XZ, q.t0], [q.s0, q.t1 - XZ], [q.s1 - XZ, q.t1 - XZ]]) if (R.chance(0.5)) L.box(cs, cs + XZ, ct, ct + XZ, top - 0.5, top + 1, AIR);
      };
      for (const q of pil) stack(q, topAt((q.s0 + q.s1) / 2), false);
      // and stairs up from the last pillar to the hill
      L.each(last.s1, Lf, (a, b, m) => L.raise(a, b, last.t0, last.t1, Math.min(qz(L.span(a, b, last.t0, last.t1)[0]), qz(Pl + (m - last.s1) + 0.5))));
      // a few more pillars about the floor, off the line
      const line = pil.length;
      for (let k = 0, tries = 0; k < 3 && tries < 20; tries++) {
        const w = snap(r.range(2, 3)), l = snap(r.range(2, 3)), s0 = snap(r.range(DP + 3, Lf - 8)), t0 = snap(r.range(-half + 0.5, half - 0.5 - w));
        if (pil.some((q) => s0 < q.s1 + 1.5 && s0 + l > q.s0 - 1.5 && t0 < q.t1 + 1.5 && t0 + w > q.t0 - 1.5)) continue;
        if (walls.some((q) => s0 < q.s1 + 1 && s0 + l > q.s0 - 1 && t0 < q.t0 + 1.5 && t0 + w > q.t0 - 1)) continue;
        pil.push({ s0, s1: s0 + l, t0, t1: t0 + w });
        stack(pil[pil.length - 1], qz(topAt(s0 + l / 2) + r.range(-0.5, 0.75)), true);
        k++;
      }
      // a wall: a fin of rock, the face along the pillars sheer and straight to run along, the far side and the top
      // weathered
      for (const q of walls) {
        const inner = q.out > 0 ? q.t0 : q.t0 + 0.5, thick = L.wob(0, 0.75, 1.5), tp = L.wob(0, 0.75, 2);
        L.each(q.s0, q.s1, (a, b, m) => L.rock(a, b, inner, inner + q.out * (0.5 + (this.T.W && this.T.W.bluntTops ? 0.5 : 0) + snap(thick(m))), floorAt(q.s0) - 1, qz(q.h + tp(m))));
      }
      L.hint(-1.5, (first.t0 + first.t1) / 2, P0, 'leap');
      const [ox, oz] = L.at(0, 0);
      return { ox, oz, half, P0, gp, depth: DP, Lf, pillars: pil.slice(0, line), walls };
    },

    // Low ribs of rock across a gully and overhangs over it, one after another, to be vaulted and slid under at a run.
    // The gully's floor is worn level from side to side.
    c_hurdles(L0, r) {
      const L = L0.from(-12), n = r.int(4, 5), half = snap(r.range(3.5, 5));
      const lane = (s) => { let g = 1e9; for (let t = -half - 0.25; t <= half + 0.25; t += XZ) g = Math.min(g, L.g(s + 0.25, t)); return qz(g); };
      const row = [];
      let end = 2;
      for (let i = 0; i < n; i++) {
        const wall = i % 3 !== 2;
        const it = wall ? { wall, s: end, d: r.chance(0.5) ? (this.T.W && this.T.W.bluntTops ? 1 : 0.5) : 1, dh: qz(r.range(0.8, 1.1)) } : { wall, s: end, d: snap(r.range(1.5, 3)), lift: r.range(1.2, 1.4) };
        row.push(it);
        end += it.d + snap(r.range(3.5, 4.5));
      }
      if (end > 30) return no('hurdles:long');
      // (on a narrow bench, fewer: three at the least)
      while (row.length > 3 && L.sheer(-1, end + 1, -half - 1, half + 1)) end = row.pop().s;
      if (L.sheer(-1, end + 1, -half - 1, half + 1)) return no('hurdles:sheer');
      const steps = [];
      // (and never rising by more than a quarter at a time, so a body runs up it without a stumble)
      for (let s = 0; s < end; s += XZ) steps.push(steps.length ? Math.min(lane(s), steps[steps.length - 1] + 0.25) : lane(s));
      const laneAt = (s) => steps[clamp(Math.floor(s / XZ + 1e-6), 0, steps.length - 1)];
      if (Math.min(...steps) < 1.5) return no('hurdles:sea');
      // (nor up a hill so steep that it is a stair rather than a run)
      if ((steps[steps.length - 1] - steps[0]) / end > 0.35) return no('hurdles:steep');
      // (not across a hollow or a hump the lane would have to be cut or built far out of)
      const [lo, hi] = L.span(0, end, -half - 0.5, half + 0.5);
      if (hi - Math.min(...steps) > 4 + (end * 0.45)) return no('hurdles:hump');
      // (the gully's sides worn back unevenly)
      const eL = L.wob(0, 1.25, 2.5), eR = L.wob(0, 1.25, 2.5), wl = (m) => -half - 0.5 - snap(eL(m)), wr = (m) => half + 0.5 + snap(eR(m));
      // (on the Fells levelled, not only cut: where the land of a stretch has sunk the ground under the lane, it is filled)
      L.each(0, end, (a, b, m) => (L.T.ownRock ? L.level : L.cut).call(L, a, b, wl(m), wr(m), laneAt(a)));
      let slabbed = false;
      for (const it of row) {
        if (it.wall) {
          // a rib of rock across the gully, the hurdle's height in the middle, where a body runs, rougher to either side
          const tp = L.wob(-0.25, 0.75, 1.5);
          L.each(it.s, it.s + it.d, (a, b, m) => {
            for (let t = wl(m); t < wr(m) - 1e-6; t += XZ) { const c = t + XZ / 2; L.rock(a, b, t, t + XZ, laneAt(a) - 1, laneAt(a) + it.dh + (Math.abs(c) < 1.5 ? 0 : qz(tp(c)))); }
          });
          continue;
        }
        // (at least the lift over the lane wherever a body is under it, even partly: the lane a body's width before and
        // after included; never as high as a body standing)
        let g = -1e9;
        for (let a = it.s - XZ; a <= it.s + it.d + XZ; a += XZ) g = Math.max(g, laneAt(a));
        // an overhang of rock across the gully: flat beneath, where a body slides under it, rough on top, and grown into
        // the banks either side
        const y0 = qu(g + it.lift), y1 = y0 + 0.5, tk = L.wob(0.5, 1.5, 1.5);
        L.each(it.s, it.s + it.d, (a, b, m) => {
          for (let t = wl(m); t < wr(m) - 1e-6; t += XZ) L.rock(a, b, t, t + XZ, y0, qz(y0 + tk(t + XZ / 2)));
          L.rock(a, b, wl(m), -half, laneAt(a) - 1, y1); L.rock(a, b, half, wr(m), laneAt(a) - 1, y1);
        });
        it.y0 = y0;
        if (!slabbed) { L.hint(it.s - 3, 0, laneAt(it.s - 3), 'crouch'); slabbed = true; }
      }
      L.hint(0.5, 0, laneAt(0), 'leap');
      const [ox, oz] = L.at(0, 0);
      return { ox, oz, half, end, row, lane: steps };
    },

    // A long dyke of rock across the hill, too tall to get over, with nothing through it but two or three holes a body
    // can only crawl through; the ground either side of each worn level with its floor.
    c_culvert(L, r) {
      const half = snap(r.range(9, 12)), th = snap(r.range(1.5, 2)), H = r.range(4.0, 4.5);
      // (not where the hill falls so steeply across its length that it would stand twice as tall at one end)
      const [lo, hi] = L.span(0, th, -half, half);
      if (hi - lo > 6) return no('culvert:steep');
      if (lo < 1.5) return no('culvert:sea');
      if (L.sheer(-3, th + 3, -half, half)) return no('culvert:sheer');
      const n = half > 10.5 ? 3 : 2, holes = [];
      for (let k = 0; k < n; k++) {
        const wd = r.chance(0.5) ? 1 : 1.5, t0 = snap(-half + ((k + 0.5) * 2 * half) / n + r.range(-1.5, 1.5) - wd / 2);
        holes.push({ t0, t1: t0 + wd });
      }
      // the dyke: a rib of rock, its top uneven, thicker here and there (not at the holes), sinking toward its ends
      const tp = L.wob(-0.5, 0.75, 2), e0 = L.wob(0, 0.75, 2), e1 = L.wob(0, 0.75, 2);
      for (let t = -half; t < half; t += 1) {
        const [a, b] = L.span(0, th, t, t + 1), m = t + 0.5, f = clamp((half - Math.abs(m)) / 2, 0, 1), ease = f * f * (3 - 2 * f);
        const plain = holes.some((q) => t + 1 > q.t0 - 1 && t < q.t1 + 1);
        L.rock(plain ? 0 : -snap(e0(m)), plain ? th : th + snap(e1(m)), t, t + 1, a - 2, qz(b + 1.25 + (H - 1.25 + tp(m)) * ease));
      }
      for (const q of holes) {
        const { t0, t1 } = q, y = qz((L.g(-1, (t0 + t1) / 2) + L.g(th + 1, (t0 + t1) / 2)) / 2);
        L.level(-2, 0, t0 - 0.5, t1 + 0.5, y);
        L.level(th, th + 2, t0 - 0.5, t1 + 0.5, y);
        L.rock(0, th, t0, t1, y - 1, y);
        L.box(0, th, t0, t1, y, y + 1.25, AIR);
        // (the mouths worn a little wider and taller)
        L.box(0, 0.5, t0 - 0.5, t1 + 0.5, y, y + 1.5, AIR);
        L.box(th - 0.5, th, t0 - 0.5, t1 + 0.5, y, y + 1.5, AIR);
        L.hint(-3, (t0 + t1) / 2, y, 'crouch', 2.5);
        q.y = y;
      }
      return { ox: L.x, oz: L.z, half, th, holes };
    },

    // ------------------------------------------------------------ at the foot of a riser
    // The riser a course is laid against, across [-half, half]: the plane of its face (s, from the course's origin;
    // where it stands furthest back, so that what stands out further is cut back to it), the bench at its foot and its
    // top; null if it is no plain riser there.
    faceOf(L, half, tall) {
      // (none in a stretch whose cliffs are to be climbed by the hands: W.crag.bare)
      const W = this.T.W;
      if (W && W.crag && W.crag.bare && W.crag.bare[this.T.tierOf(this.T.bandAt(L.x, L.z))]) return no('face:bare');
      let back = -1e9, front = 1e9;
      const foot = [];
      for (let t = -half; t <= half; t += XZ) {
        let at = NaN, hp = L.g(-4, t);
        for (let s = -3.5; s <= 4; s += XZ) { const h = L.g(s, t); if (h - hp > 2.5) { at = s; break; } hp = h; }
        if (at !== at) return no('face:none');
        foot.push(at);
        back = Math.max(back, at); front = Math.min(front, at);
      }
      if (back - front > 3.5) return no('face:skew');
      const sF = snap(back);
      // (the bench: in front of the face where it stands, the top: behind the plane)
      let hb = -1e9, hlo = 1e9, top = 1e9, tmax = -1e9;
      for (let i = 0, t = -half; t <= half; t += XZ, i++) {
        for (let s = foot[i] - 4; s < foot[i] - 0.5; s += XZ) { const h = L.g(s, t); hb = Math.max(hb, h); hlo = Math.min(hlo, h); }
        for (let s = sF + 0.5; s <= sF + 3; s += XZ) { const h = L.g(s, t); top = Math.min(top, h); tmax = Math.max(tmax, h); }
      }
      hb = qu(hb);
      const wt = qz(top);
      if (wt - hb < 4.5 || wt - hb > (tall || 8)) return no('face:height'); if (hb - hlo > 2) return no('face:foot'); if (tmax - top > 3) return no('face:top');
      return { sF, hb, wt };
    },

    // Shelves of rock up the riser, flat-topped and each a little higher than the last, standing in a pit worn into
    // the bench at its foot: a jump from one to the next, and from the last onto the top.
    c_terraces(L, r) {
      const half = snap(r.range(2, 2.5)), F = this.faceOf(L, half + 1);
      if (!F) return null;
      const { sF, hb, wt } = F, H = wt - hb, n = Math.ceil(H / 1.0 - 1e-6) - 1, pit = 2;
      if (hb - pit < 1.5) return no('terraces:sea');
      const terr = [];
      let s = sF;
      for (let k = n; k >= 1; k--) {
        const gap = snap(r.range(1.5, 2)), dep = snap(r.range(1.5, 2));
        s -= gap;
        terr.unshift({ s0: s - dep, s1: s, top: qz(hb + (k * H) / (n + 1)) });
        s -= dep;
      }
      const sPit = s - snap(r.range(1.5, 2)), sRun = sPit - 5;
      if (sF - sRun > 32) return no('terraces:long');
      // (the bench in front level, not cut into the hill nor built far out of it)
      if (L.span(sRun, sPit, -half - 1, half + 1)[0] < hb - 2.5 || L.sheer(sRun, sF - 4, -half - 1, half + 1)) return no('terraces:bench');
      L.level(sRun, sPit, -half - 1, half + 1, hb);
      L.level(sPit, sF, -half, half, hb - pit);
      L.level(sPit, sF, -half - 1, -half, hb); L.level(sPit, sF, half, half + 1, hb);
      L.box(sF, sF + 2, -half - 1, half + 1, hb - pit - 1, wt, ROCK);
      L.cut(sF, sF + 3, -half - 1, half + 1, wt);
      // shelves of rock: their lips straight, where a body leaps from and lands, a little wider than the pit and ragged
      // to either side, broader at the foot down in the pit; rubble between them
      const R = L.rough();
      L.rubble(sPit, sF, -half, half, hb - pit, 0.6);
      for (const q of terr) {
        L.rock(q.s0 - 0.5, q.s1 + 0.5, -half, half, hb - pit - 1, qz(hb - pit + R.range(0.5, 1.25)));
        L.rock(q.s0, q.s1, -half - snap(R.range(0, 0.5)), half + snap(R.range(0, 0.5)), hb - pit - 1, q.top);
      }
      L.hint(sRun + 1, 0, hb, 'leap');
      return { ox: L.x, oz: L.z, sF, hb, wt, half, pit, sPit, sRun, terraces: terr };
    },

    // A stair of boulders up the riser, each a lip to catch above the last, or now and then one too high to catch from
    // the ground, to kick up to.
    c_blocks(L, r) {
      const half = snap(r.range(1.5, 2.5)), F = this.faceOf(L, half + 1);
      if (!F) return null;
      const { sF, hb, wt } = F, H = wt - hb;
      // Every rise between a metre and a half (too high to vault) and two metres (a catch), on the quarter-metre: the
      // riser's own lip a catch above the last block, the height from the bench to that split as evenly as the
      // quarters allow. Now and then one rise is a kick instead, if the rest still splits so.
      const split = (h) => {
        const n = Math.ceil(h / 2.0 - 1e-6), o = [];
        if (h / n < 1.5 - 1e-6) return null;
        for (let k = 1; k <= n; k++) o.push(qz((k * h) / n + 1e-6) - qz(((k - 1) * h) / n + 1e-6));
        return o;
      };
      const I = qz(wt - 1.75) - hb;
      let kick = H > 5.5 && r.chance(0.4) ? qz(r.range(2.4, 2.8)) : 0, rises = kick ? split(I - kick) : null;
      if (rises) rises.splice(r.int(0, rises.length), 0, kick);
      else { kick = 0; rises = split(I); }
      if (!rises) return no('blocks:share');
      // the blocks, from the riser back
      const blocks = [];
      let y = hb;
      const tops = rises.map((d) => (y += d));
      let s = sF;
      for (let k = tops.length - 1; k >= 0; k--) {
        const dep = snap(r.range(2, 3));
        blocks.unshift({ s0: s - dep, s1: s, top: tops[k] });
        s -= dep;
      }
      const sRun = s - 4;
      if (L.span(sRun, s, -half - 1, half + 1)[0] < hb - 2.5 || L.sheer(sRun, sF - 4, -half - 1, half + 1)) return no('blocks:bench');
      L.level(sRun, sF, -half - 1, half + 1, hb);
      L.box(sF, sF + 2, -half - 1, half + 1, hb - 1, wt, ROCK);
      L.cut(sF, sF + 3, -half - 1, half + 1, wt);
      // (boulders, ragged to either side)
      const R = L.rough();
      for (const q of blocks) L.rock(q.s0, q.s1, -half - snap(R.range(0, 0.75)), half + snap(R.range(0, 0.75)), hb - 1, q.top);
      L.hint(blocks[0].s0 - 1.5, 0, hb, blocks[0].top - hb > 2.2 ? 'kick' : 'catch', 2.5);
      return { ox: L.x, oz: L.z, sF, hb, wt, half, blocks };
    },

    // A low cave in the foot of the riser, a crawl in, then a way up inside the rock, coming out into the open on the
    // bench above.
    c_adit(L, r) {
      const F = this.faceOf(L, 2.5);
      if (!F) return null;
      const { sF, hb, wt } = F, crawl = snap(r.range(2.5, 3.5));
      if (L.span(sF - 4, sF, -2.5, 2.5)[0] < hb - 2.5) return no('adit:bench');
      L.box(sF, sF + 2, -2.5, 2.5, hb - 1, wt, ROCK);
      L.level(sF - 4, sF, -2.5, 2.5, hb);
      L.box(sF, sF + crawl, -0.5, 0.5, hb, hb + 1.25, AIR);
      // (its mouth worn a little wider and taller)
      L.box(sF, sF + 0.5, -1, 1, hb, hb + 1.5, AIR);
      // (room to stand up again before the stairs begin)
      L.box(sF + crawl, sF + crawl + 1.5, -1, 1, hb - 1, hb, ROCK);
      L.box(sF + crawl, sF + crawl + 1.5, -1, 1, hb, hb + 2.75, AIR);
      let s = sF + crawl + 1.5, y = hb, steps = 0;
      for (; steps < 60; steps++, s += XZ) {
        y += 0.5;
        const [glo, ghi] = L.span(s, s + XZ, -1, 1);
        L.box(s, s + XZ, -1, 1, hb - 1, y, ROCK);
        // (headroom over each step for a body standing a step higher, its back still over this one)
        L.box(s, s + XZ, -1, 1, y, Math.max(y + 2.75, ghi + 1), AIR);
        // (out when the ground for a step or two ahead is no higher than this step)
        if (y >= L.span(s, s + 1.5, -1, 1)[1] - 0.25 && glo >= y - 1) break;
        if (y > wt + 5) return no('adit:deep');
      }
      if (steps >= 60) return null;
      L.level(s + XZ, s + 1.5, -1, 1, y);
      L.hint(sF - 2.5, 0, hb, 'crouch', 2.5);
      return { ox: L.x, oz: L.z, sF, hb, wt, crawl, out: s + XZ };
    },

    // A burrow (W.tunnelOnly): a way up through the riser that is crawled and climbed by turns. A low cave in its foot,
    // a crawl in; a pot where a body can stand, with a ledge a catch above; on the ledge the passage goes on, low
    // again, to the next pot; and so up, each crawl roofed by the hill, until the last pot opens to the sky and its
    // ledge is the bench above.
    c_burrow(L, r) {
      const F = this.faceOf(L, 2.5, 13);
      if (!F) return null;
      // (it goes up in switchbacks inside one block of the hill: a crawl in to a pot at the back, a ledge a catch up,
      // a crawl back over the first to a pot at the front, and so on; the last pot is open to the sky)
      const { sF, hb, wt } = F, k = Math.max(2, Math.ceil((wt - hb) / 2.4)), rise = (wt - hb) / k, c = snap(r.range(2.5, 3.5));
      // (a ledge is caught from a stand in a pot: 2.65 m at the most, when the levels have been laid to the quarter metre)
      if (rise > 2.4 || rise < 1.5) return no('burrow:rise');
      if (L.span(sF - 4, sF, -2.5, 2.5)[0] < hb - 2.5) return no('burrow:bench');
      const b0 = sF + 0.5, b1 = sF + 2, a0 = b1 + c, a1 = a0 + 1.5;
      if (L.span(sF + 0.5, a1 + 1, -1.5, 1.5)[1] > wt + 4) return no('burrow:deep');
      L.box(sF, a1 + 0.5, -2, 2, hb - 1, wt, ROCK);
      L.level(sF - 4, sF, -2.5, 2.5, hb);
      const open = Math.max(L.span(sF, a1 + 0.5, -1.5, 1.5)[1], wt) + 1.5;
      // (the last pot is always the one at the back: where the levels are even in number, the first is the one at the front, just inside the mouth)
      const rough = L.rough(), mouth = Math.floor(rough.f() * 3), ys = [];
      for (let n = 0; n < k; n++) ys.push(qz(hb + n * rise));
      // (W.tunnelChimney: so often, where there are three levels or more, one is left out and the pot below it is a
      // chimney: a shaft a metre wide and two levels high, climbed by the hands between its walls)
      const chim = this.T.W && this.T.W.tunnelChimney && k >= 3 && rough.f() < this.T.W.tunnelChimney ? 1 + Math.floor(rough.f() * (k - 1)) : -1;
      if (chim > 0) ys.splice(chim, 1);
      const M = ys.length, flip = M % 2 === 0;
      // (W.tunnelRun: the last level does not end in a pot: it walks up out of the rock by a few steps onto the bench
      // between two fins of rock a body's width apart, runs six metres to a pit seven long, and beyond the pit the
      // floor stands 2.5 m higher: crawl, run on along the wall, catch the lip. Only where the bench above is deep and
      // level enough for it; where it is not, the burrow is the plain one.)
      const TR = (this.T.W && this.T.W.tunnelRun) || {}, stairs = Math.ceil((wt - ys[M - 1]) / 0.5) * 0.5, st0 = a0 + 1.5, r0 = st0 + stairs, q0 = r0 + (TR.run || 6), q1 = q0 + (TR.pit || 7), e1 = q1 + (TR.land || 3);
      const straight0 = !!(this.T.W && this.T.W.tunnelRun) && !L.plain && Math.abs(L.span(a0, e1 + 1, -2, 2)[1] - wt) < 3.5 && L.span(a0, e1 + 1, -2, 2)[0] > wt - 2 && !L.sheer(a0, e1 + 1, -2, 2);
      // (W.tunnelRun.turn: where the bench is too shallow for that, the run-out turns at the head of the steps and runs
      // along the bench, the riser's own way: to the side that keeps nearer the middle of its site, if the ground there
      // is level enough, or else to the other)
      const u0 = 0.75 + (TR.run || 6), u1 = u0 + (TR.pit || 7), uE = u1 + (TR.land || 3), tt = (d, a, b) => (d > 0 ? [a, b] : [-b, -a]);
      let turn = 0;
      if (TR.turn && !L.plain) {
        const mid = (v) => (Math.floor(v / SITE) + 0.5) * SITE, far = (d) => { const [x, z] = L.at(a0 - 0.75, d * uE * 0.6), [ox, oz] = L.at(sF, 0); return Math.hypot(x - mid(ox), z - mid(oz)); };
        const ds = far(1) < far(-1) ? [1, -1] : [-1, 1];
        for (const d of L.turnFirst ? ds.reverse() : ds) {
          const [t0, t1] = tt(d, -2, uE + 1), [lo, hi] = L.span(a0 - 2.5, a1 + 1, t0, t1);
          if (hi - wt < 3.5 && lo > wt - 2 && !L.sheer(a0 - 2.5, a1 + 1, t0, t1)) { turn = d; break; }
        }
      }
      const straight = straight0 && !TR.turn, runout = straight || !!turn;
      // (W.tunnelRun.only: no plain burrow: where no run-out lies, none is laid, so every burrow of the stretch has one)
      if (TR.only && !runout) return no('burrow:norun');
      for (let n = 0; n < M; n++) {
        const y = ys[n], yn = n === M - 1 ? wt : ys[n + 1], far = (n % 2 === 0) !== flip, last = n === M - 1, tall = yn - y > 3;
        // the crawl at this level (the first from the face itself, its mouth worn a little wider and taller)
        const c0 = n ? b1 : sF, c1 = n || far ? a0 : b0;
        L.box(c0, c1, -0.5, 0.5, y, y + 1.25, AIR);
        // (worn unevenly: here a little higher, there an alcove low on one side or the other; never high enough to stand in)
        for (let q = c0; q < c1 - 1e-6; q += 0.5) {
          const w = rough.f();
          if (w < 0.3 && yn - y > 2.1) L.box(q, q + 0.5, -0.5, 0.5, y + 1.25, y + 1.5, AIR);
          else if (w < 0.55) L.box(q, q + 0.5, -1, -0.5, y, y + 0.5 + 0.25 * Math.floor(rough.f() * 3), AIR);
          else if (w < 0.8) L.box(q, q + 0.5, 0.5, 1, y, y + 0.5 + 0.25 * Math.floor(rough.f() * 3), AIR);
        }
        if (last && straight) break;
        // the pot at its end: room to stand, the ledge of the next crawl a catch up
        const p0 = far ? a0 : b0, p1 = far ? a1 : b1;
        L.box(p0, p1, -1, 1, y - 0.5, y, ROCK);
        if (tall) { L.box(p0, p1, -1, 1, y, y + 2, AIR); L.box(p0, p1, -0.5, 0.5, y + 2, last ? open : yn + 1.5, AIR); }
        else L.box(p0, p1, -1, 1, y, last ? open : yn + 1.5, AIR);
        // (not square: one back corner left as rock, and the side away from it hollowed further, lower down)
        const side = rough.f() < 0.5 ? 1 : -1, back = far ? p1 - 0.5 : p0;
        L.box(back, back + 0.5, side > 0 ? 0.5 : -1, side > 0 ? 1 : -0.5, y, tall ? y + 2 : last ? open : yn + 1.5, ROCK);
        L.box(p0, p1, side > 0 ? -1.5 : 1, side > 0 ? -1 : 1.5, y, y + 1 + 0.25 * Math.floor(rough.f() * 4), AIR);
        // (the last ledge is the bench above, laid level where the next crawl would have been)
        if (last) L.cut(b1, a1 + 1, -1, 1, wt);
      }
      if (turn) {
        // (turned: out of the last pot onto its ledge, and from the ledge at once along the bench between two fins: the
        // pot and the ledge walled round, so the way on is the lane: a few metres to run, the pit, the lip beyond)
        const T2 = (a, b) => tt(turn, a, b), s0 = a0 - 1.5, s1 = a0;
        L.level(s0, s1, ...T2(1, u1), wt);
        L.rock(s0 - 1, s0, ...T2(-1.75, uE), wt - 1, wt + 4.5); L.rock(s1, s1 + 1, ...T2(1, uE), wt - 1, wt + 4.5);
        L.rock(a0, a1 + 1, ...T2(1, 1.75), wt - 1, wt + 4.5); L.rock(a1, a1 + 1, -1.75, 1.75, wt - 1, wt + 4.5); L.rock(s0, a1, ...T2(-1.75, -1), wt - 1, wt + 4.5);
        L.box(s0, s1, ...T2(-1, uE), wt, wt + 6, AIR); L.box(a0, a1, -1, 1, wt, wt + 6, AIR);
        L.box(s0, s1, ...T2(u0, u1), wt - 5.5, wt - 4.5, ROCK); L.box(s0, s1, ...T2(u0, u1), wt - 4.5, wt, AIR);
        L.box(s0, s1, ...T2(u0, u0 + 2), wt - 4.5, wt - 2.5, ROCK);
        L.box(s0, s1, ...T2(u1, uE), wt - 1, wt + 2.5, ROCK);
        L.hint(a0 - 0.75, turn * 1.5, wt, 'wallrun', 3);
      }
      if (straight) {
        const yl = ys[M - 1];
        // room to stand up again, then steps up out of the rock
        L.box(a0, st0, -0.75, 0.75, yl - 1, yl, ROCK); L.box(a0, st0, -0.75, 0.75, yl, yl + 2.75, AIR);
        for (let j = 0, q = st0; q < r0 - 1e-6; j++, q += 0.5) { const y = Math.min(wt, yl + 0.5 * (j + 1)); L.box(q, q + 0.5, -0.75, 0.75, yl - 1, y, ROCK); L.box(q, q + 0.5, -0.75, 0.75, y, Math.max(y + 2.75, L.span(q, q + 0.5, -1, 1)[1] + 1), AIR); }
        // the bench levelled for the run, the two fins, the pit between them with a step out at its near end, the lip beyond
        {
        L.level(r0, q1, -2, 2, wt);
        // (with W.tunnelRun.turn the fins begin at the head of the steps, so there is no stepping out beside them)
        const f0 = TR.turn ? r0 : r0 + 1;
        L.rock(f0, e1, -1.75, -0.75, wt - 1, wt + 4.5); L.rock(f0, e1, 0.75, 1.75, wt - 1, wt + 4.5);
        L.box(r0, e1, -0.75, 0.75, wt, wt + 6, AIR);
        L.box(q0, q1, -0.75, 0.75, wt - 5.5, wt - 4.5, ROCK); L.box(q0, q1, -0.75, 0.75, wt - 4.5, wt, AIR);
        L.box(q0, q0 + 2, -0.75, 0.75, wt - 4.5, wt - 2.5, ROCK);
        L.box(q1, e1, -0.75, 0.75, wt - 1, wt + 2.5, ROCK);
        L.hint(r0 + 2, 0, wt, 'wallrun', 3);
        }
      }
      // the mouth, one of three: a low arch worn wide at the floor; a hole beside one great boulder that lies against the face; a
      // gap between two boulders of unlike size
      if (mouth === 0) { L.box(sF, sF + 0.5, -1.5, 1.5, hb, hb + 0.5, AIR); L.box(sF, sF + 0.5, -1, 1, hb + 0.5, hb + 1, AIR); L.box(sF, sF + 1, -0.5, 0.5, hb + 1.25, hb + 1.5, AIR); }
      else if (mouth === 1) { L.rock(sF - 2, sF, 0.5, 2.5, hb, hb + 2.5); L.rock(sF - 2.5, sF - 2, 1, 2, hb, hb + 1.5); L.rock(sF - 1, sF, -1.5, -0.5, hb, hb + 0.75); }
      else { L.rock(sF - 1.5, sF, -2.5, -0.5, hb, hb + 2.25); L.rock(sF - 2, sF - 1.5, -2, -1, hb, hb + 1.25); L.rock(sF - 1, sF, 0.5, 2, hb, hb + 1.5); L.rock(sF - 1, sF - 0.5, 2, 2.5, hb, hb + 0.75); }
      L.hint(sF - 2.5, 0, hb, 'crouch', 2.5);
      return { ox: L.x, oz: L.z, sF, hb, wt, k: M, rise, ys, chimney: chim > 0, runout, straight, turn, u0, u1, uE, r0, q0, q1, e1, flip, mouth, b0, b1, a0, a1, out: straight ? e1 : a1 + 1 };
    },
  });

  Ruins.Lay = Lay;
})(typeof globalThis !== 'undefined' ? globalThis : this);
