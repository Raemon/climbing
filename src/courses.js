// The Fells' courses: set pieces laid into the hills and benches and against the foot of the risers, each a place
// that walking and climbing alone will not get a body across or up. Flat-topped pillars standing in a sunken gallery,
// a jump apart; a slot too wide to jump with a wall standing out of it to run along; low walls and lintels across a
// lane, to vault and to slide under; a long dyke with nothing through it but holes to crawl; and at a riser, terraces
// to leap up, a stair of blocks to catch, or a low door into the rock with stairs inside to the bench above.
//
// Each is drawn as a ruin (ruins.js): boxes of cells, the hill's own rock where it is earthwork and dressed stone where
// it is built, so the tiles cut them out of the mountain like everything else built on it. Each is laid on its own
// ground: s up the hill (along a, one way of the grid), t across it.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp } = PA;
  const Ruins = PA.Ruins, Draft = Ruins.Draft, ROCK = Ruins.ROCK, AIR = Ruins.AIR, STONE = Ruins.STONE;
  const XZ = 0.5, YL = 0.25, SITE = 24;
  // (why a course would not go where it was tried, counted when PA.courseWhy is an object: for tuning)
  const no = (k) => { if (PA.courseWhy) PA.courseWhy[k] = (PA.courseWhy[k] || 0) + 1; return null; };
  const snap = (v) => Math.round(v / XZ) * XZ, qz = (v) => Math.floor(v / YL + 1e-6) * YL, qu = (v) => Math.ceil(v / YL - 1e-6) * YL;

  // what is laid where, stretch by stretch: anywhere on the open hill or a bench, and against the foot of a riser
  const OPEN = {
    cistern: { gallery: 2, channel: 2, hurdles: 2, culvert: 2 },
    galleries: { gallery: 4, channel: 1, hurdles: 1, culvert: 1 },
    aviary: { gallery: 1, channel: 4, hurdles: 1, culvert: 1 },
    foundry: { gallery: 1, channel: 1, hurdles: 3, culvert: 3 },
    choir: { gallery: 2, channel: 2, hurdles: 1, culvert: 2 },
    glass: { gallery: 1, channel: 3, hurdles: 1, culvert: 2 },
    crown: { gallery: 2, channel: 2, hurdles: 1, culvert: 1 },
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
        const T = this.T, was = T._inBlk;
        T._inBlk = true; h = T.height(x, z); T._inBlk = was;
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
    stone(s0, s1, t0, t1, y0, y1) { this.box(s0, s1, t0, t1, y0, y1, STONE + this.D.tone); }
    // rock filled up to h; the air above h cleared; both
    raise(s0, s1, t0, t1, h) { this.box(s0, s1, t0, t1, Math.min(this.span(s0, s1, t0, t1)[0], h) - 2, h, ROCK); }
    cut(s0, s1, t0, t1, h) { this.box(s0, s1, t0, t1, h, Math.max(this.span(s0, s1, t0, t1)[1], h) + 5, AIR); }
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

    // whether the course C can go on its site, with what is built there already (out). (Where it was laid it was
    // already kept clear of everything that could be in its way: see course.)
    courseFits(si, sj, C, out) { return !this.crowds(out, C, 1); },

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
        if (C && this.crowds([C], R, 2)) return 'course';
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
        if (!this.has('ledges', si + a, sj + b)) { this.ledgeAt(si + a, sj + b); yield; }
      }
      this.courseAt(si, sj);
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
    offRoute(x, z) {
      const rt = this.T.route ? this.T.route() : [];
      let near = 1e9;
      for (let i = 0; i + 1 < rt.length; i++) {
        const [ax, az] = rt[i], [bx, bz] = rt[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        const t = clamp(((x - ax) * dx + (z - az) * dz) / L2, 0, 1);
        near = Math.min(near, Math.hypot(x - ax - dx * t, z - az - dz * t));
      }
      return near;
    },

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

    course(si, sj, seed) {
      const T = this.T, r = new PA.RNG(PA.hashInt(seed, 0xc0de)), cx = (si + 0.5) * SITE, cz = (sj + 0.5) * SITE;
      const place = T.placeAt(cx, T.height(cx, cz), cz);
      if (place === 'summit') return null;
      // (a site the way up passes through always tries for one)
      const on = this.routeIn(si, sj);
      if (!on && !r.chance(this.offRoute(cx, cz) < 36 ? 0.9 : 0.6)) return no('chance');
      // what is wanted here is chosen first: against a riser if the site is on a bench under one, half the time; if
      // it will not fit anywhere on the site, something on the open ground instead
      const pick = (foot) => r.weighted(Object.entries((foot ? FOOT : OPEN)[place] || (foot ? FOOT : OPEN).cistern));
      let foot = T.heightG(cx, cz)[5] > 4.5 && r.chance(0.5), kind = pick(foot);
      const memo = this.lie || (this.lie = new Map()), feet = foot ? this.risersIn(si, sj) : [];
      if (foot && !feet.length) { foot = false; kind = pick(false); }
      // (first where the way the marks set out passes, then anywhere on the site)
      if (on) feet.sort((p, q) => Math.hypot(p.x - on[0], p.z - on[1]) - Math.hypot(q.x - on[0], q.z - on[1]));
      // (a few tries at a riser, then the full count on the open ground)
      const NF = foot ? (on ? 8 : 5) : 0, N = NF + (on ? 16 : 10);
      for (let tries = 0; tries < N; tries++) {
        if (tries === NF && foot) { foot = false; kind = pick(false); }
        const near = on && (foot ? tries < NF : tries - NF < 8);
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
        R.course = Object.assign({ kind, x: px, z: pz, a: up.a }, info);
        return R;
      }
      return null;
    },

    // ------------------------------------------------------------ on the open hill
    // A slot across the way, too wide to jump, with a wall standing out of it along the way to run on: the way to it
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
      if (L.span(0, w, -half - ext, half + ext)[0] < rim - 2.5) return no('channel:slot');
      // (nowhere it would fill with the sea)
      if (rim < 5.5) return no('channel:sea');
      const floor = qz(rim - r.range(3.8, 4.2)), rl = rim - floor + 0.5, tEnd = -side * (half + ext);
      L.each(-back, 0, (a, b, m) => { const d = Math.max(0, -m - 4.5); L.cut(a, b, -half, half, qz(rim + 0.5 * d)); L.raise(a, b, -half, half, qu(rim - d)); });
      L.each(w, w + fwd, (a, b, m) => { const d = Math.max(0, m - w - 3); L.cut(a, b, -half, half, qz(rim + 0.25 + 0.75 * d)); if (d === 0) L.raise(a, b, -half, half, rim + 0.25); });
      // the slot: about four metres down, stairs up out of it at the end away from the walls
      for (let t = -half - ext; t < half + ext; t += XZ) L.level(0, w, t, t + XZ, Math.min(rim + 0.5, qz(floor + Math.max(0, rl - Math.abs(t + XZ / 2 - tEnd)))));
      const walls = [];
      for (let k = 0; k < (half >= 6.5 ? 2 : 1); k++) walls.push(side * (half - 1.25 - 5 * k));
      for (const tw of walls) L.stone(-4, w + 3, tw - 0.25, tw + 0.25, floor - 1, rim + 2.5);
      L.hint(-5, walls[0] - side * 1.3, rim, 'wallrun');
      return { ox: L.x, oz: L.z, s0: 0, w, rim, floor, half, ext, side, walls, top: rim + 2.5, back, fwd };
    },

    // A sunken gallery running up the hill, flat-topped pillars standing in it a jump apart, their tops climbing more
    // slowly than the hill; where two stand too far apart for a jump, a wall between them to run along. Stairs down
    // into it at the bottom, and up out of it from the last pillar.
    c_gallery(L0, r) {
      const L = L0.from(-12), half = snap(r.range(4.5, 6)), DP = 4.25;
      const P0 = qz(L.g(0, 0)), gp = clamp(((L.g(24, 0) - P0) / 24) * 0.35, 0.03, 0.1);
      const topAt = (s) => qz(P0 + gp * s), floorAt = (s) => topAt(s) - DP;
      if (floorAt(0) < 1.5) return no('gallery:sea');
      if (L.sheer(-1, 30, -half - 1, half + 1)) return no('gallery:sheer');
      const Lc = r.range(12, 17), pil = [], walls = [];
      let t = snap(r.range(-half + 3, half - 3)), wid = snap(r.range(2.5, 3.5)), len = snap(r.range(2.5, 3.5)), s = 0, wideLast = true;
      pil.push({ s0: 0, s1: len, t0: snap(t - wid / 2), t1: snap(t - wid / 2) + wid });
      while (s + len < Lc) {
        const prev = pil[pil.length - 1], wide = !wideLast && r.chance(0.35);
        const gap = wide ? snap(r.range(4.5, 5.5)) : snap(r.range(1.5, 3));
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
          walls.push({ s0: prev.s1 - 1.5, s1: q.s0 + 1, t0: up ? prev.t1 : prev.t0 - 0.5, h: qz(topAt((prev.s1 + q.s0) / 2) + 2.25) });
        }
        pil.push(q);
        wideLast = wide; t = (q.t0 + q.t1) / 2; s = q.s0; len = nl; wid = q.t1 - q.t0;
      }
      const last = pil[pil.length - 1], Pl = topAt((last.s0 + last.s1) / 2), lm = (last.t0 + last.t1) / 2;
      let out = 4;
      for (let k = 0; k < 3; k++) out = Math.max(4, Math.ceil(L.g(last.s1 + out, lm) - Pl) + 1.5);
      const Lf = snap(last.s1 + out);
      if (Lf > 34) return no('gallery:long');
      // sunk deep all along, and walled to either side
      for (let u = 0; u <= Lf; u += 1) for (const tt of [-half, 0, half]) if (L.g(u, tt) < floorAt(u) + 2) return no('gallery:shallow');
      L.each(0, Lf, (a, b, m) => L.level(a, b, -half, half, floorAt(m)));
      // stairs down into it at the bottom end, on the side away from the first pillar
      const first = pil[0], sideT = first.t0 + first.t1 > 0 ? -half : half - 2;
      L.each(0, DP + 2, (a, b, m) => L.raise(a, b, sideT, sideT + 2, Math.min(qz(L.span(a, b, sideT, sideT + 2)[0]), qz(Math.max(floorAt(m), P0 + 0.25 - m * 0.9)))));
      for (const q of pil) L.box(q.s0, q.s1, q.t0, q.t1, floorAt(q.s0) - 1, topAt((q.s0 + q.s1) / 2), ROCK);
      // and stairs up from the last pillar to the hill
      L.each(last.s1, Lf, (a, b, m) => L.raise(a, b, last.t0, last.t1, Math.min(qz(L.span(a, b, last.t0, last.t1)[0]), qz(Pl + (m - last.s1) + 0.5))));
      // a few more pillars about the floor, off the line
      const line = pil.length;
      for (let k = 0, tries = 0; k < 3 && tries < 20; tries++) {
        const w = snap(r.range(2, 3)), l = snap(r.range(2, 3)), s0 = snap(r.range(DP + 3, Lf - 8)), t0 = snap(r.range(-half + 0.5, half - 0.5 - w));
        if (pil.some((q) => s0 < q.s1 + 1.5 && s0 + l > q.s0 - 1.5 && t0 < q.t1 + 1.5 && t0 + w > q.t0 - 1.5)) continue;
        if (walls.some((q) => s0 < q.s1 + 1 && s0 + l > q.s0 - 1 && t0 < q.t0 + 1.5 && t0 + w > q.t0 - 1)) continue;
        pil.push({ s0, s1: s0 + l, t0, t1: t0 + w });
        L.box(s0, s0 + l, t0, t0 + w, floorAt(s0) - 1, qz(topAt(s0 + l / 2) + r.range(-0.5, 0.75)), ROCK);
        k++;
      }
      for (const q of walls) L.stone(q.s0, q.s1, q.t0, q.t0 + 0.5, floorAt(q.s0) - 1, q.h);
      L.hint(-1.5, (first.t0 + first.t1) / 2, P0, 'leap');
      const [ox, oz] = L.at(0, 0);
      return { ox, oz, half, P0, gp, depth: DP, Lf, pillars: pil.slice(0, line), walls };
    },

    // Low walls across a lane and lintels over it, one after another, to be vaulted and slid under at a run. The lane
    // is worn level from side to side.
    c_hurdles(L0, r) {
      const L = L0.from(-12), n = r.int(4, 5), half = snap(r.range(3.5, 5));
      const lane = (s) => { let g = 1e9; for (let t = -half - 0.25; t <= half + 0.25; t += XZ) g = Math.min(g, L.g(s + 0.25, t)); return qz(g); };
      const row = [];
      let end = 2;
      for (let i = 0; i < n; i++) {
        const wall = i % 3 !== 2;
        const it = wall ? { wall, s: end, d: r.chance(0.5) ? 0.5 : 1, dh: qz(r.range(0.8, 1.1)) } : { wall, s: end, d: snap(r.range(1.5, 3)), lift: r.range(1.2, 1.4) };
        row.push(it);
        end += it.d + snap(r.range(3.5, 4.5));
      }
      if (end > 30) return no('hurdles:long');
      if (L.sheer(-1, end + 1, -half - 1, half + 1)) return no('hurdles:sheer');
      const steps = [];
      // (and never rising by more than a quarter at a time, so a body runs up it without a stumble)
      for (let s = 0; s < end; s += XZ) steps.push(steps.length ? Math.min(lane(s), steps[steps.length - 1] + 0.25) : lane(s));
      const laneAt = (s) => steps[clamp(Math.floor(s / XZ + 1e-6), 0, steps.length - 1)];
      // (not across a hollow or a hump the lane would have to be cut or built far out of)
      const [lo, hi] = L.span(0, end, -half - 0.5, half + 0.5);
      if (hi - Math.min(...steps) > 4 + (end * 0.45)) return no('hurdles:hump');
      L.each(0, end, (a, b) => L.cut(a, b, -half - 0.5, half + 0.5, laneAt(a)));
      let slabbed = false;
      for (const it of row) {
        if (it.wall) { L.each(it.s, it.s + it.d, (a, b) => L.stone(a, b, -half, half, laneAt(a) - 1, laneAt(a) + it.dh)); continue; }
        // (at least the lift over the lane wherever a body is under it, even partly: the lane a body's width before and
        // after included; never as high as a body standing)
        let g = -1e9;
        for (let a = it.s - XZ; a <= it.s + it.d + XZ; a += XZ) g = Math.max(g, laneAt(a));
        const y0 = qu(g + it.lift), y1 = y0 + 0.5;
        L.stone(it.s, it.s + it.d, -half - 0.5, half + 0.5, y0, y1);
        L.each(it.s, it.s + it.d, (a, b) => { L.stone(a, b, -half - 0.5, -half, laneAt(a) - 1, y1); L.stone(a, b, half, half + 0.5, laneAt(a) - 1, y1); });
        it.y0 = y0;
        if (!slabbed) { L.hint(it.s - 3, 0, laneAt(it.s - 3), 'crouch'); slabbed = true; }
      }
      L.hint(0.5, 0, laneAt(0), 'leap');
      const [ox, oz] = L.at(0, 0);
      return { ox, oz, half, end, row, lane: steps };
    },

    // A long dyke of dressed stone across the hill, too tall to get over, with nothing through it but two or three
    // holes a body can only crawl through; the ground either side of each worn level with its floor.
    c_culvert(L, r) {
      const half = snap(r.range(9, 12)), th = snap(r.range(1.5, 2)), H = r.range(4.0, 4.5);
      // (not where the hill falls so steeply across its length that it would stand twice as tall at one end)
      const [lo, hi] = L.span(0, th, -half, half);
      if (hi - lo > 6) return no('culvert:steep');
      if (L.sheer(-3, th + 3, -half, half)) return no('culvert:sheer');
      for (let t = -half; t < half; t += 1) { const [a, b] = L.span(0, th, t, t + 1); L.stone(0, th, t, t + 1, a - 2, qz(b + H)); }
      const n = half > 10.5 ? 3 : 2, holes = [];
      for (let k = 0; k < n; k++) {
        const wd = r.chance(0.5) ? 1 : 1.5, t0 = snap(-half + ((k + 0.5) * 2 * half) / n + r.range(-1.5, 1.5) - wd / 2);
        const y = qz((L.g(-1, t0 + wd / 2) + L.g(th + 1, t0 + wd / 2)) / 2);
        L.level(-2, 0, t0 - 0.5, t0 + wd + 0.5, y);
        L.level(th, th + 2, t0 - 0.5, t0 + wd + 0.5, y);
        L.stone(0, th, t0, t0 + wd, y - 1, y);
        L.box(0, th, t0, t0 + wd, y, y + 1.25, AIR);
        L.hint(-3, t0 + wd / 2, y, 'crouch', 2.5);
        holes.push({ t0, t1: t0 + wd, y });
      }
      return { ox: L.x, oz: L.z, half, th, holes };
    },

    // ------------------------------------------------------------ at the foot of a riser
    // The riser a course is laid against, across [-half, half]: the plane of its face (s, from the course's origin;
    // where it stands furthest back, so that what stands out further is cut back to it), the bench at its foot and its
    // top; null if it is no plain riser there.
    faceOf(L, half) {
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
      if (wt - hb < 4.5 || wt - hb > 8.5) return no('face:height'); if (hb - hlo > 2) return no('face:foot'); if (tmax - top > 3) return no('face:top');
      return { sF, hb, wt };
    },

    // Terraces up the riser, flat-topped and each a little higher than the last, standing in a pit dug into the bench
    // at its foot: a jump from one to the next, and from the last onto the top.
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
      for (const q of terr) L.box(q.s0, q.s1, -half, half, hb - pit - 1, q.top, ROCK);
      L.hint(sRun + 1, 0, hb, 'leap');
      return { ox: L.x, oz: L.z, sF, hb, wt, half, pit, sPit, sRun, terraces: terr };
    },

    // A stair of blocks up the riser, each a lip to catch above the last, or now and then one too high to catch from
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
      for (const q of blocks) L.box(q.s0, q.s1, -half, half, hb - 1, q.top, ROCK);
      L.hint(blocks[0].s0 - 1.5, 0, hb, blocks[0].top - hb > 2.2 ? 'kick' : 'catch', 2.5);
      return { ox: L.x, oz: L.z, sF, hb, wt, half, blocks };
    },

    // A low door in the foot of the riser, a crawl in, then stairs up inside the rock, coming out into the open on the
    // bench above.
    c_adit(L, r) {
      const F = this.faceOf(L, 2.5);
      if (!F) return null;
      const { sF, hb, wt } = F, crawl = snap(r.range(2.5, 3.5));
      if (L.span(sF - 4, sF, -2.5, 2.5)[0] < hb - 2.5) return no('adit:bench');
      L.box(sF, sF + 2, -2.5, 2.5, hb - 1, wt, ROCK);
      L.level(sF - 4, sF, -2.5, 2.5, hb);
      L.box(sF, sF + crawl, -0.5, 0.5, hb, hb + 1.25, AIR);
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
  });

  Ruins.Lay = Lay;
})(typeof globalThis !== 'undefined' ? globalThis : this);
