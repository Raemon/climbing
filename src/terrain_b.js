// terrain_b.js — the Tablelands: a second kind of mountain, an island of turf hills rising to one summit. Pure.
// The ground rolls, and where it climbs it climbs in quarter and half steps, each one walked up. On it stand things
// that ask for more: crags and flat-topped tables whose faces need hands, sunken galleries of pillars to jump between,
// slots with a wall alongside to run across, runs of low walls and lintels to vault and slide through, stairs of tall
// blocks to kick and catch up, towers to drop from, and near the top real cliffs. Which of them a stretch has depends on
// how far up the island it lies, so each stretch of the climb leans on its own moves. The shore holds one of each, in a
// row, for whoever has just landed.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, smoothstep } = PA;

  const TILE = 16, CS = 0.5, NC = TILE / CS, STEP = 0.25;
  const TIERS = [[0, 'cistern'], [0.13, 'galleries', 'aviary'], [0.33, 'foundry', 'choir'], [0.55, 'glass'], [0.76, 'crown']];
  // the climb from the shore (0) to the rim of the summit (1), and the share of the summit's height reached there: the
  // shore is long and low, and the island steepens toward the top
  const KU = [0, 0.34, 0.52, 0.69, 0.85, 1], KF = [0, 0.13, 0.33, 0.55, 0.76, 1];
  const RS = 14, SHORE = 0.35, PAD = 3.5, CELL = 32;
  const qz = (y) => Math.round(y / STEP) * STEP;
  const sn = (v) => Math.round(v * 2) / 2;

  function shape(u) {
    for (let k = 1; k < KU.length; k++) if (u <= KU[k]) return KF[k - 1] + ((KF[k] - KF[k - 1]) * (u - KU[k - 1])) / (KU[k] - KU[k - 1]);
    return 1;
  }

  // what each stretch has standing on its hills, and how often (none: just hills)
  const KINDS = {
    cistern: [['crag', 2], ['hurdles', 1], ['pillars', 1], ['fins', 1], ['blocks', 1], ['seracs', 0.6], ['none', 2]],
    galleries: [['pillars', 6], ['crag', 1.2], ['hurdles', 0.5], ['none', 1.2]],
    aviary: [['fins', 6], ['crag', 1.2], ['none', 1.2]],
    foundry: [['hurdles', 6], ['crag', 0.6], ['none', 1.2]],
    choir: [['blocks', 6], ['crag', 0.3], ['none', 1.2]],
    glass: [['seracs', 7], ['crag', 0.5], ['none', 1]],
    crown: [['cliff', 6], ['none', 0.6]],
  };
  // how a face is held: lines of holds this far apart, holds this far apart up a line, how often a line leaves a gap
  // to be thrown across, how many seams per metre of face, and how deep the holds are (0.1 full, 0.06 half, 0.03 tips)
  const FACE = {
    plain: { sp: [1.3, 1.9], st: [0.5, 0.72], thr: 0, seam: 0, dep: [0.1, 0.1, 0.1, 0.06, 0.06, 0.03] },
    easy: { sp: [1.3, 1.9], st: [0.5, 0.72], thr: 0.015, seam: 0.08, dep: [0.1, 0.1, 0.1, 0.06, 0.06, 0.03] },
    hard: { sp: [1.2, 1.8], st: [0.55, 0.85], thr: 0.3, seam: 0.3, dep: [0.1, 0.06, 0.06, 0.03] },
  };

  // a set piece's own frame: s runs up the hill along one axis, t across it
  class Frame {
    constructor(T, ox, oz, ax, fs) { this.T = T; this.ox = ox; this.oz = oz; this.ax = ax; this.fs = fs; }
    x(s, t) { return this.ax === 0 ? this.ox + this.fs * s : this.ox + t; }
    z(s, t) { return this.ax === 0 ? this.oz + t : this.oz + this.fs * s; }
    s(x, z) { return (this.ax === 0 ? x - this.ox : z - this.oz) * this.fs; }
    t(x, z) { return this.ax === 0 ? z - this.oz : x - this.ox; }
    g(s, t) { return this.T.gf(this.x(s, t), this.z(s, t)); }
    // (the tread underfoot there, as it is laid)
    q(s, t) { return this.T.qground(Math.floor(this.x(s, t)), Math.floor(this.z(s, t))); }
    rect(s0, s1, t0, t1) {
      const xa = this.x(s0, t0), xb = this.x(s1, t1), za = this.z(s0, t0), zb = this.z(s1, t1);
      return { x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: Math.min(za, zb), z1: Math.max(za, zb) };
    }
  }

  // interval [a, b] with the intervals in cover (flat pairs) taken out
  function subtract(a, b, cover, out) {
    out.length = 0;
    out.push(a, b);
    for (let k = 0; k < cover.length; k += 2) {
      const c0 = cover[k], c1 = cover[k + 1];
      for (let i = out.length - 2; i >= 0; i -= 2) {
        const p = out[i], q = out[i + 1];
        if (c1 <= p || c0 >= q) continue;
        const keep = [];
        if (c0 > p) keep.push(p, c0);
        if (c1 < q) keep.push(c1, q);
        out.splice(i, 2, ...keep);
      }
    }
    return out;
  }

  class TerrainB {
    constructor(seed) {
      this.seed = seed >>> 0;
      const rng = new PA.RNG(PA.hashInt(this.seed, 0x7ab1e5));
      this.N = new PA.Noise(PA.hashInt(this.seed, 0x51));
      this.top = qz(rng.range(98, 110));
      // the shore lies square to one of the axes, so the way up runs along it
      this.a = rng.int(0, 3) * (Math.PI / 2) + rng.range(-0.1, 0.1);
      this.sx = sn(rng.range(-24, 24)); this.sz = sn(rng.range(-24, 24));
      this.summit = { x: this.sx, y: this.top, z: this.sz };
      this.marks = []; this.ruins = null;
      this.folds = []; this.pieces = []; this.fgrid = new Map(); this.pgrid = new Map();
      const r0 = this.coast(this.a) - 9;
      const x = Math.floor(this.sx + Math.cos(this.a) * r0) + 0.5, z = Math.floor(this.sz + Math.sin(this.a) * r0) + 0.5;
      this.start = { x, y: 0, z, a: Math.atan2(z - this.sz, x - this.sx) };
      this.start.y = qz(this.g0(x, z));
      this.plan(rng.fork('plan'));
    }

    // ---------------------------------------------------------------- the island's ground
    coast(th) { return 442 + 26 * Math.pow(Math.max(0, Math.cos(th - this.a)), 2) + 7 * this.N.n2(Math.cos(th) * 1.7 + 5.3, Math.sin(th) * 1.7 - 3.1); }

    // the hills alone, before anything stands on them
    g0(x, z) {
      const dx = x - this.sx, dz = z - this.sz, r = Math.hypot(dx, dz);
      if (r <= RS) return this.top;
      const Rc = this.coast(Math.atan2(dz, dx)), Lp = Rc - RS, u = (Rc - r) / Lp;
      if (u <= 0) return Math.max(-12, SHORE + u * Lp * 0.2);
      let h = SHORE + (this.top - SHORE) * shape(u);
      // the hills swell as far as the slope leaves room for: big and rolling on the long shore, gentle where it is steep
      const e = smoothstep(0.015, 0.09, u) * (1 - smoothstep(0.92, 0.985, u)) * this.swell(u, Lp);
      if (e > 0) { const N = this.N; h += e * (5 * N.n2(x / 110, z / 110) + 2 * N.n2(x / 46 + 7.1, z / 46 - 3.3) + 0.4 * N.n2(x / 19 - 2.2, z / 19 + 9.4)); }
      return h;
    }
    // how big the hills may be at u: what the climb's own slope leaves of half a metre a metre, over the steepest the
    // hills can lean (about 0.31), taken at the middle of each stretch of the climb and blended between
    swell(u, Lp) {
      const k = (i) => clamp((0.47 - ((this.top - SHORE) * (KF[i + 1] - KF[i])) / (KU[i + 1] - KU[i]) / Lp) / 0.31, 0, 1.25);
      for (let i = 0; i + 1 < KU.length - 1; i++) {
        const m0 = (KU[i] + KU[i + 1]) / 2, m1 = (KU[i + 1] + KU[i + 2]) / 2;
        if (u <= m0) return k(i);
        if (u <= m1) return k(i) + ((k(i + 1) - k(i)) * (u - m0)) / (m1 - m0);
      }
      return k(KU.length - 2);
    }
    // u: how far up the island a point lies (0 the shore, 1 the summit's rim)
    upness(x, z) {
      const dx = x - this.sx, dz = z - this.sz, r = Math.hypot(dx, dz), Rc = this.coast(Math.atan2(dz, dx));
      return (Rc - r) / (Rc - RS);
    }

    // a fold: the hill stepped up by a crag face, the ground before it sunk and behind it raised a little, so that far
    // off nothing has changed; at either end the face dies away into the slope
    warp(F, x, z) {
      const s = ((F.ax === 0 ? x : z) - F.c) * F.fs, at = Math.abs((F.ax === 0 ? z : x) - F.tc);
      if (s <= -F.W || s >= F.W || at >= F.hw + F.Lt) return 0;
      const tp = at <= F.hw ? 1 : 1 - smoothstep(F.hw, F.hw + F.Lt, at);
      return tp * F.H * ((s >= 0 ? 1 : 0) - smoothstep(-F.W, F.W, s));
    }
    gf(x, z) {
      let h = this.g0(x, z);
      const a = this.fgrid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL));
      if (a) for (const F of a) h += this.warp(F, x, z);
      return h;
    }
    // the tread (a metre square of ground, all at one height) at integer (tx, tz)
    qground(tx, tz) {
      const x = tx + 0.5, z = tz + 0.5, st = this.start;
      if (Math.hypot(x - st.x, z - st.z) < PAD) return st.y;
      return qz(this.gf(x, z));
    }

    // ground height anywhere, roughly as the tiles have it (for the far mountain)
    height(x, z) {
      let t = this.gf(x, z);
      const a = this.pgrid.get(Math.floor(x / TILE) + ',' + Math.floor(z / TILE));
      if (a) t = this.apply(a, x, z, t, null);
      return t;
    }

    placeAt(x, y, z) {
      const dx = x - this.sx, dz = z - this.sz;
      if (Math.hypot(dx, dz) < 40 && y > this.top - 10) return 'summit';
      const f = y / this.top, side = Math.sin(Math.atan2(dz, dx) - this.a) > 0.25 ? 2 : 1;
      let row = TIERS[0];
      for (const r of TIERS) if (f >= r[0]) row = r;
      return row[Math.min(side, row.length - 1)];
    }
    nearPad(x, z, more) {
      more = more || 0;
      return Math.hypot(x - this.start.x, z - this.start.z) < PAD + more || Math.hypot(x - this.sx, z - this.sz) < RS + more;
    }
    // there are no crevasses here
    crevasseAt() { return { hw: 0, depth: 0, inside: false }; }

    // ---------------------------------------------------------------- the plan of the island
    plan(rng) {
      const st = this.start, inX = Math.abs(Math.cos(this.a)) >= Math.abs(Math.sin(this.a));
      const ax = inX ? 0 : 1, fs = inX ? -Math.sign(Math.cos(this.a)) : -Math.sign(Math.sin(this.a));
      // the shore's row: one of everything, a short walk apart, straight up from where the boat lands
      const along = (d) => [Math.round(ax === 0 ? st.x + fs * d : st.x), Math.round(ax === 0 ? st.z : st.z + fs * d)];
      const row = [[16, 'hurdles'], [32, 'gap'], [46, 'wallrun'], [64, 'blocks'], [86, 'seracs'], [112, 'crag']];
      this.line = { ax, fs, x: st.x, z: st.z, len: 130 };
      const firsts = [];
      for (const [d, kind] of row) {
        const [ox, oz] = along(d);
        firsts.push({ kind, F: new Frame(this, ox, oz, ax, fs), rng: rng.fork(kind), primer: true });
      }
      // and in every stretch above the shore, one of what it is made of, on the way up: straight up from the landing,
      // or on the flanks a little way round
      const KEYS = [['galleries', 'pillars', 0], ['aviary', 'fins', 0.42], ['foundry', 'hurdles', 0], ['choir', 'blocks', 0.42], ['glass', 'seracs', 0], ['crown', 'cliff', 0], ['crown', 'cliff', 0.5], ['crown', 'cliff', -0.5]];
      for (const [zone, kind, turn0] of KEYS) {
        // (if the first place is taken, a little further up, or a little further round)
        const alts = [];
        for (const turn of [turn0, turn0 + 0.12, turn0 - 0.12, turn0 + 0.24, turn0 - 0.24, turn0 + 0.36]) {
          const th = this.a + turn, cx = Math.cos(th), cz = Math.sin(th);
          const kax = Math.abs(cx) >= Math.abs(cz) ? 0 : 1, kfs = kax === 0 ? -Math.sign(cx) : -Math.sign(cz);
          const at = (r) => { const x = this.sx + cx * r, z = this.sz + cz * r; return this.placeAt(x, this.g0(x, z), z); };
          for (let r = this.coast(th) - 20, n = 0; r > RS + 30 && n < 4; r -= 2) {
            if (at(r + 6) !== zone || at(r) !== zone || at(r - 24) !== zone) continue;
            const x = Math.round(this.sx + cx * r), z = Math.round(this.sz + cz * r);
            alts.push({ kind, zone, F: new Frame(this, x, z, kax, kfs), rng: rng.fork(zone + turn0 + alts.length), force: true });
            n++; r -= 10;
          }
        }
        if (alts.length) firsts.push(Object.assign(alts[0], { alts }));
      }
      // and everywhere else on the island, a lattice of places, each given something to stand there (or nothing)
      const spots = [];
      // (closer together high up, where the rings are short)
      for (let u = 0.1, du = 40 / 450; u < 0.95; u += du, du = (u > 0.6 ? 30 : 40) / 450) {
        const rr = RS + (1 - u) * 450, n = Math.max(3, Math.floor((2 * Math.PI * rr) / 44)), off = rng.next();
        for (let j = 0; j < n; j++) {
          const th = this.a + ((j + off + rng.range(-0.22, 0.22)) / n) * 2 * Math.PI, uu = u + rng.range(-0.22, 0.22) * du;
          const Rc = this.coast(th), r = Rc - uu * (Rc - RS);
          const cx = this.sx + Math.cos(th) * r, cz = this.sz + Math.sin(th) * r;
          const pick = rng.next();
          // (not over the shore's row, nor on the landing)
          const ls = (ax === 0 ? cx - st.x : cz - st.z) * fs, lt = Math.abs(ax === 0 ? cz - st.z : cx - st.x);
          if ((ls > -30 && ls < 160 && lt < 34) || Math.hypot(cx - st.x, cz - st.z) < 45) continue;
          const zone = this.placeAt(cx, this.g0(cx, cz), cz);
          let kind = 'none', acc = 0, tot = 0;
          for (const k of KINDS[zone]) tot += k[1];
          for (const k of KINDS[zone]) { acc += k[1] / tot; if (pick <= acc) { kind = k[0]; break; } }
          if (kind === 'none') continue;
          const cxs = Math.cos(th), szn = Math.sin(th), pax = Math.abs(cxs) >= Math.abs(szn) ? 0 : 1, pfs = pax === 0 ? -Math.sign(cxs) : -Math.sign(szn);
          // the piece begins a little below the place and runs up the hill from there
          const ox = Math.round(cx - (pax === 0 ? pfs * 14 : 0)), oz = Math.round(cz - (pax === 1 ? pfs * 14 : 0));
          spots.push({ kind, F: new Frame(this, ox, oz, pax, pfs), rng: rng.fork(spots.length + 77), zone });
        }
      }
      // folds first: everything else stands on the ground as they leave it
      const all = firsts.concat(spots), taken = [];
      const slope = (F) => (this.g0(F.x(8, 0), F.z(8, 0)) - this.g0(F.x(-8, 0), F.z(-8, 0))) / 16;
      for (const p of all) {
        if (p.kind !== 'crag' || (!p.primer && slope(p.F) > 0.22)) continue;
        p.fold = this.addFold(p, taken);
        p.done = true;
      }
      this.index();
      for (const p of all) {
        if (p.done) continue;
        if (p.kind === 'crag') p.kind = 'table';
        for (const q of p.alts || [p]) {
          const P = this.build(q);
          if (P && this.fits(P, taken, q.primer || q.force)) { this.pieces.push(P); taken.push(P); break; }
        }
      }
      for (const F of this.folds) this.pieces.push(F.piece);
      this.index();
    }

    // does a piece keep clear of everything already placed, the sea and the summit?
    fits(P, taken, force) {
      if (!force) {
        for (const [x, z] of [[P.x0, P.z0], [P.x1, P.z0], [P.x0, P.z1], [P.x1, P.z1]]) {
          if (this.upness(x, z) < 0.05 || Math.hypot(x - this.sx, z - this.sz) < RS + 10) return false;
        }
      }
      if (P.peak > this.top - 2) return false;
      const m = force ? 1 : 4;
      for (const Q of taken) if (P.x0 < Q.x1 + m && P.x1 > Q.x0 - m && P.z0 < Q.z1 + m && P.z1 > Q.z0 - m) return false;
      return true;
    }

    addFold(p, taken) {
      const F = p.F, rng = p.rng, primer = !!p.primer;
      const H = primer ? 6 : rng.range(5.75, 7), hw = primer ? 5 : sn(rng.range(4, 8)), Lt = 2.6 * H;
      const c = F.ax === 0 ? F.ox : F.oz, tc = F.ax === 0 ? F.oz : F.ox;
      const fold = { id: this.folds.length, ax: F.ax, fs: F.fs, c, tc, hw, Lt, H, W: 2.6 * H, plain: !primer && !['cistern', 'crown'].includes(p.zone) };
      // its face: what has to stay clear of everything else
      const P = this.newPiece('crag', F, rng);
      P.primer = primer;
      const r = F.rect(-3, 3, -(hw + Lt), hw + Lt);
      Object.assign(P, r);
      if (!primer) {
        const lo = this.g0(F.x(-1, 0), F.z(-1, 0)) - H / 2, hi = this.g0(F.x(1, 0), F.z(1, 0)) + H / 2;
        if (lo < 2.5 || hi > this.top - 3 || !this.fits(P, taken, false)) return null;
      }
      taken.push(P);
      fold.piece = P;
      this.folds.push(fold);
      return fold;
    }

    // which folds touch which cells, and which pieces which tiles
    index() {
      this.fgrid.clear(); this.pgrid.clear();
      const put = (g, x0, z0, x1, z1, c, o) => {
        for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) for (let j = Math.floor(z0 / c); j <= Math.floor(z1 / c); j++) {
          const k = i + ',' + j; let a = g.get(k);
          if (!a) g.set(k, (a = []));
          a.push(o);
        }
      };
      for (const F of this.folds) {
        const s0 = F.c - F.W, s1 = F.c + F.W, t0 = F.tc - F.hw - F.Lt, t1 = F.tc + F.hw + F.Lt;
        if (F.ax === 0) put(this.fgrid, s0, t0, s1, t1, CELL, F); else put(this.fgrid, t0, s0, t1, s1, CELL, F);
      }
      for (const P of this.pieces) put(this.pgrid, P.x0 - 1, P.z0 - 1, P.x1 + 1, P.z1 + 1, TILE, P);
    }

    // ---------------------------------------------------------------- set pieces
    newPiece(kind, F, rng) {
      return { kind, F, ops: [], nubs: [], hints: [], tone: rng.int(0, 7), x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9, peak: -1e9 };
    }
    op(P, k, r, o) {
      const e = Object.assign({ k, x0: r.x0, z0: r.z0, x1: r.x1, z1: r.z1, mat: 0, earth: 120 }, o);
      P.ops.push(e);
      P.x0 = Math.min(P.x0, e.x0); P.z0 = Math.min(P.z0, e.z0); P.x1 = Math.max(P.x1, e.x1); P.z1 = Math.max(P.z1, e.z1);
      if (typeof e.h === 'number') P.peak = Math.max(P.peak, e.h);
      if (e.y1 !== undefined) P.peak = Math.max(P.peak, e.y1);
      return e;
    }
    hint(P, id, s, t, r) {
      const F = P.F, x = F.x(s, t), z = F.z(s, t);
      P.hints.push({ x, y: qz(this.gf(x, z)) + 1, z, r: r || 3, id });
    }

    build(p) {
      const P = this.newPiece(p.kind, p.F, p.rng), rng = p.rng;
      switch (p.kind) {
        case 'hurdles': this.hurdles(P, rng, p.primer ? 2 : rng.int(8, 10)); break;
        case 'gap': { const half = 4.5; this.slot(P, rng, 2, 2.5, half, 0, 0); this.hint(P, 'leap', -1, 0); break; }
        case 'wallrun': { const half = 5; this.slot(P, rng, 3, 5.5, half, -1, 1, undefined, 3); break; }
        case 'fins': this.fins(P, rng); break;
        case 'pillars': this.pillars(P, rng); break;
        case 'blocks': {
          const catchH = () => rng.range(1.7, 2.05), kickH = () => rng.range(2.4, 3.0);
          this.blocks(P, rng, p.primer ? [1.9, 2.6] : [catchH(), kickH(), catchH(), kickH(), catchH(), kickH()], p.zone === 'choir');
          break;
        }
        case 'seracs': this.seracs(P, rng, p.primer ? 1 : rng.int(2, 3), p.primer ? 6 : 0); break;
        case 'table': {
          // (up among the shelves and the stairs, a crag is a plain one: holds all the way, no reach to throw for)
          const plain = !['cistern', 'crown'].includes(p.zone);
          this.table(P, rng, rng.range(5.75, 7.5), [10, 18], plain ? FACE.plain : FACE.easy, false);
          break;
        }
        case 'cliff': this.table(P, rng, rng.range(9, 13), [14, 24], FACE.hard, rng.chance(0.4)); break;
        default: return null;
      }
      return P.ops.length ? P : null;
    }

    // low walls across the way and lintels over it, one after another, to be vaulted and slid through at a run
    hurdles(P, rng, n) {
      const F = P.F, half = sn(n > 2 ? rng.range(4, 6) : rng.range(3, 4.5)), stone = 2 + P.tone;
      // the lane they stand in is worn level from side to side, so each stands as high at one end as the other
      const lane = (s) => { let g = 1e9; for (let b = -half - 0.25; b <= half + 0.25; b += 0.5) g = Math.min(g, F.q(s + 0.25, b)); return g; };
      // where each stands, laid out first: a wall (d deep) or a lintel (L long), and the run after it
      const row = [];
      let end = 2;
      for (let i = 0; i < n; i++) {
        const wall = n <= 2 ? i % 2 === 0 : i % 3 !== 2;
        const it = wall ? { wall, s: end, d: rng.chance(0.5) ? 0.5 : 1, dh: qz(rng.range(0.8, 1.1)) } : { wall, s: end, d: sn(rng.range(1.5, 3)), lift: rng.range(1.2, 1.4) };
        row.push(it);
        end += it.d + sn(rng.range(3.5, 4.5));
      }
      const steps = [];
      for (let s = 0; s < end - 2; s += 0.5) steps.push(lane(s));
      const laneAt = (s) => steps[clamp(Math.floor(s / 0.5), 0, steps.length - 1)];
      this.op(P, 'cut', F.rect(0, 0.5 * steps.length, -half - 0.5, half + 0.5), { h: (x, z) => laneAt(F.s(x, z)), mat: 0, earth: 120 });
      let slabbed = false;
      for (const it of row) {
        const s = it.s;
        if (it.wall) {
          this.op(P, 'lift', F.rect(s, s + it.d, -half, half), { dh: it.dh, mat: stone, earth: 0 });
        } else {
          const L = it.d;
          let g = -1e9;
          for (let a = s; a <= s + L; a += 0.5) g = Math.max(g, laneAt(a));
          const y0 = qz(g + it.lift), y1 = y0 + 0.5;
          this.op(P, 'span', F.rect(s, s + L, -half - 0.5, half + 0.5), { y0, y1, mat: stone, earth: 0 });
          this.op(P, 'raise', F.rect(s, s + L, -half - 0.5, -half), { h: y1, mat: stone, earth: 0 });
          this.op(P, 'raise', F.rect(s, s + L, half, half + 0.5), { h: y1, mat: stone, earth: 0 });
          if (!slabbed) { this.hint(P, 'crouch', s - 3, 0); slabbed = true; }
        }
      }
    }

    // a slot across the way, w wide and about four metres deep, with stairs out of it at one end. wall: -1 or 1, the side
    // the walls stand from, to run across it on; n of them, five metres apart, a long jump from one to the
    // next. cap: no higher than this at its near edge; lead: how far beyond it the way out is cut down to it; from: how
    // far back the way to it may be worked (not into a slot before it, nor onto the landing beyond that)
    slot(P, rng, s0, w, half, wall, n, cap, lead = 14, from = s0 - 10) {
      const F = P.F, stone = 2 + P.tone;
      let rim = cap === undefined ? 1e9 : cap;
      for (let b = -half; b <= half; b += 1) rim = Math.min(rim, qz(F.g(s0 - 0.5, b)), wall ? 1e9 : qz(F.g(s0 + w + 0.5, b)));
      // (beyond a slot with walls, how high the way out of it stands, s along)
      const after = (s) => rim + 0.25 + 0.5 * Math.max(0, s - s0 - w - 1.5);
      if (wall && rim < 3.25) {
        // (down by the sea, where there is no depth to cut, it is built up instead: stairs up to it, a step down after)
        rim = 3.25;
        this.op(P, 'raise', F.rect(s0 - 11, s0, -half, half), { h: (x, z) => rim - 0.5 * Math.max(0, s0 - 4.5 - F.s(x, z)), mat: 2 + P.tone, earth: 0 });
        this.op(P, 'raise', F.rect(s0 + w, s0 + w + Math.max(lead, 2), -half, half), { h: rim + 0.25, mat: 2 + P.tone, earth: 0 });
      }
      if (wall) {
        // the way to the walls is cut level into the hill for the length of the wall before the slot, and before that
        // comes down to it in quarter steps, so a body running at the slot stays on its feet until it jumps; the far
        // side of the slot is no higher than the near, then steps up again to meet the hill
        this.op(P, 'cut', F.rect(from, s0, -half, half), { h: (x, z) => rim + 0.25 * Math.max(0, s0 - 4.5 - F.s(x, z)), earth: 160 });
        // (and where the hill lies lower than that, it is built up to it, with stairs up)
        this.op(P, 'raise', F.rect(from, s0, -half, half), { h: (x, z) => rim - 0.5 * Math.max(0, s0 - 4.5 - F.s(x, z)), earth: 160 });
        this.op(P, 'cut', F.rect(s0 + w, s0 + w + lead, -half, half), { h: (x, z) => after(F.s(x, z)), earth: 160 });
        // the landing is no lower than the take-off either, for as far as the walls go, so the slot is a gap to cross
        // and not a jump down
        this.op(P, 'raise', F.rect(s0 + w, s0 + w + 3, -half, half), { h: rim + 0.25, earth: 160 });
      }
      const floor = Math.max(qz(rim - rng.range(3.8, 4.2)), 0.5), rl = rim - floor + 0.5, tEnd = (wall === 1 ? -1 : 1) * half;
      this.op(P, 'cut', F.rect(s0, s0 + w, -half, half), { h: (x, z) => floor + Math.max(0, rl - Math.abs(F.t(x, z) - tEnd)), earth: 160 });
      if (!wall) return after;
      const lines = [];
      for (let k = 0; k < n; k++) lines.push(wall * (half - 1.25 - 5 * k));
      for (const tw of lines) this.op(P, 'raise', F.rect(s0 - 4, s0 + w + 3, tw - 0.25, tw + 0.25), { h: rim + 2.5, mat: stone, earth: 0 });
      this.hint(P, 'wallrun', s0 - 5, lines[0] - wall * 1.3);
      return after;
    }

    // slots in a row, each too wide to jump, and across each a pair of walls standing out of it like fins: run along
    // either, or along one and across to the other
    fins(P, rng) {
      const half = sn(rng.range(6.5, 7.5)), side = rng.sign();
      let s = 2, after;
      const ws = [sn(rng.range(5, 6)), sn(rng.range(6, 7)), sn(rng.range(7, 8))];
      for (let k = 0; k < 3; k++) {
        // (each way in begins past the landing of the slot before it)
        after = this.slot(P, rng, s, ws[k], half, k % 2 ? -side : side, 2, after && qz(after(s - 0.5)), 14, k ? s - 6 : s - 10);
        s += ws[k] + sn(rng.range(9, 10));
      }
    }

    // a sunken gallery running up the hill: flat-topped pillars standing in it, a jump apart, their tops climbing more
    // slowly than the hill so its walls rise beside them; where two stand too far apart, a wall between them to run
    // along. Stairs climb out at either end.
    pillars(P, rng) {
      const F = P.F, half = sn(rng.range(5, 6.5)), D = 4.25, stone = 2 + P.tone;
      const P0 = qz(F.g(0, 0)), gp = clamp(((F.g(30, 0) - P0) / 30) * 0.35, 0.03, 0.1);
      const topAt = (s) => qz(P0 + gp * s), floorAt = (s) => Math.max(1.5, topAt(s) - D);
      const Lc = rng.range(26, 34), pil = [];
      let t = sn(rng.range(-half + 3, half - 3)), wid = sn(rng.range(2.5, 3.5)), len = sn(rng.range(2.5, 3.5)), s = 0, wideLast = true;
      pil.push({ s0: 0, s1: len, t0: sn(t - wid / 2), t1: sn(t - wid / 2) + wid });
      while (s + len < Lc) {
        const prev = pil[pil.length - 1], wide = !wideLast && rng.chance(0.35);
        const gap = wide ? sn(rng.range(4.5, 5.5)) : sn(rng.range(1.5, 3));
        const nw = sn(rng.range(2.5, 3.5)), nl = sn(rng.range(2.5, 3.5));
        const lim = (prev.t1 - prev.t0 + nw) / 2 - 1.25;
        let nt = clamp(t + rng.range(-lim, lim), -half + 1.5 + nw / 2, half - 1.5 - nw / 2);
        nt = sn(nt);
        const q = { s0: prev.s1 + gap, s1: prev.s1 + gap + nl, t0: sn(nt - nw / 2), t1: sn(nt - nw / 2) + nw };
        if (wide) {
          // the wall goes on whichever side has room for it
          const hi = Math.max(prev.t1, q.t1), lo = Math.min(prev.t0, q.t0), up = hi <= half - 1;
          const tw = up ? hi : lo - 0.5;
          this.op(P, 'raise', F.rect(prev.s1 - 1.5, q.s0 + 1.5, tw, tw + 0.5), { h: qz(topAt((prev.s1 + q.s0) / 2) + 2.25), mat: stone, earth: 0 });
        }
        pil.push(q);
        wideLast = wide; t = nt; s = q.s0; len = nl; wid = nw;
      }
      const last = pil[pil.length - 1], Pl = topAt((last.s0 + last.s1) / 2);
      let out = 4;
      for (let k = 0; k < 3; k++) out = Math.max(4, Math.ceil(F.g(last.s1 + out, (last.t0 + last.t1) / 2) - Pl) + 1.5);
      const Lf = last.s1 + out;
      this.op(P, 'cut', F.rect(0, Lf, -half, half), { h: (x, z) => floorAt(F.s(x, z)), earth: 150 });
      // stairs out of the floor at the bottom end, on the side away from the first pillar
      const first = pil[0], sideT = first.t0 + first.t1 > 0 ? -half : half - 2;
      this.op(P, 'raise', F.rect(0, D + 2, sideT, sideT + 2), { h: (x, z, g) => Math.min(g, Math.max(floorAt(F.s(x, z)), P0 + 0.25 - F.s(x, z) * 0.9)), earth: 90 });
      for (const q of pil) this.op(P, 'raise', F.rect(q.s0, q.s1, q.t0, q.t1), { h: topAt((q.s0 + q.s1) / 2), earth: 110 });
      // and stairs from the last pillar up to the hill
      this.op(P, 'raise', F.rect(last.s1, Lf, last.t0, last.t1), { h: (x, z, g) => Math.min(g, Pl + (F.s(x, z) - last.s1) + 0.5), earth: 90 });
      // a few more pillars about the floor, off the line
      for (let k = 0, tries = 0; k < 3 && tries < 20; tries++) {
        const w = sn(rng.range(2, 3)), l = sn(rng.range(2, 3)), s0 = sn(rng.range(5, Lf - 8)), t0 = sn(rng.range(-half + 0.5, half - 0.5 - w));
        if (pil.some((q) => s0 < q.s1 + 1.5 && s0 + l > q.s0 - 1.5 && t0 < q.t1 + 1.5 && t0 + w > q.t0 - 1.5)) continue;
        if (s0 < D + 3) continue;
        pil.push({ s0, s1: s0 + l, t0, t1: t0 + w });
        this.op(P, 'raise', F.rect(s0, s0 + l, t0, t0 + w), { h: qz(topAt(s0 + l / 2) + rng.range(-0.5, 0.75)), earth: 110 });
        k++;
      }
      this.hint(P, 'leap', -1.5, (first.t0 + first.t1) / 2);
    }

    // a stair of tall blocks up the hill: each a catch (up to two metres) or a kick and a catch above the last. Where
    // the stretch is made of them, a second stair stands beside the first, half a block out of step with it.
    blocks(P, rng, rises, two) {
      const F = P.F, half = sn(rng.range(2.5, 3.5));
      const stair = (t0, t1, s0, rs, hints) => {
        let s = s0, top = qz(F.g(s0, (t0 + t1) / 2));
        rs.forEach((rise, i) => {
          let len = sn(rng.range(3, 4.5));
          top = qz(top + rise);
          if (i === rs.length - 1) { let e = s + len; while (e < s + 14 && F.g(e, (t0 + t1) / 2) < top - 0.75) e += 1; len = e - s; }
          this.op(P, 'raise', F.rect(s, s + len, t0, t1), { h: top, earth: 110 });
          if (hints && i < 2) this.hint(P, rise > 2.2 ? 'kick' : 'catch', s - 1.5, (t0 + t1) / 2, 2.5);
          s += len;
        });
      };
      stair(-half, half, 0, rises, true);
      if (two) {
        const w = sn(rng.range(4, 6)), rs = rises.map((r, i) => rises[(i + 1) % rises.length]);
        stair(half, half + w, 2, rs, false);
      }
    }

    // towers standing in a sunken pit, each reached along a causeway from the rim: from its top, and from the causeway,
    // nothing but drops to the floor of the pit, which has stairs out of it at its upper end
    seracs(P, rng, n, drop) {
      const F = P.F;
      let s = 0;
      for (let k = 0; k < n; k++) {
        const half = sn(rng.range(2, 3.5)), Hd = rng.range(3.75, 4.75), Lt = sn(rng.range(3, 5)), wide = half + sn(rng.range(2.5, 4));
        const base = qz(F.g(s, 0));
        let Lc = sn(rng.range(5, 7)), peak = 0;
        for (let it = 0; it < 3; it++) { peak = qz(F.g(s + Lc + Lt / 2, 0) - Hd + (drop || rng.range(6, 10.5))); Lc = Math.max(Lc, Math.ceil((peak - base) / 0.9)); }
        const s1 = s + Lc, s2 = s1 + Lt, end = s2 + sn(rng.range(4, 6)) + Math.ceil(Hd) + 2, slope = (peak - base) / Lc, L0 = s;
        // the pit follows the hill down by Hd, and climbs back to it in stairs at its far end: the stairs keep to a line
        // of their own (rising 0.9 m a metre), between the pit's floor and the hill
        const ge = qz(F.g(end, 0));
        this.op(P, 'cut', F.rect(s + 1.5, end, -wide, wide), { h: (x, z, g) => Math.min(g, Math.max(g - Hd, ge + 0.25 - (end - F.s(x, z)) * 0.9)), earth: 150 });
        this.op(P, 'raise', F.rect(s, s1, -1, 1), { h: (x, z) => Math.min(peak, base + (F.s(x, z) - L0) * slope), earth: 80 });
        this.op(P, 'raise', F.rect(s1, s2, -half, half), { h: peak, earth: 80 });
        P.hints.push({ x: F.x(s2 - 1, 0), y: peak + 1, z: F.z(s2 - 1, 0), r: 2.5, id: 'roll' });
        s = end + sn(rng.range(3, 5));
      }
    }

    // a flat-topped table set into the hill, its front a face to be climbed and its back meeting the slope; on a cliff
    // a second, set back on the first
    table(P, rng, H, wide, face, tier) {
      const F = P.F, half = sn(rng.range(wide[0], wide[1]) / 2);
      const top = qz(F.g(0, 0) + H);
      let d = 6;
      while (d < 32 && F.g(d, 0) < top - 0.25) d += 1;
      this.op(P, 'raise', F.rect(0, d, -half, half), { h: top, earth: 150 });
      const box = { s0: 0, s1: d, t0: -half, t1: half, top };
      this.tableNubs(P, rng, box, face, null);
      if (tier) {
        const H2 = rng.range(6, 8.5), top2 = qz(top + H2), b = sn(rng.range(5, 7)), h2 = sn(half - rng.range(1, 3));
        let d2 = b + 6;
        while (d2 < b + 30 && F.g(d2, 0) < top2 - 0.25) d2 += 1;
        this.op(P, 'raise', F.rect(b, d2, -h2, h2), { h: top2, earth: 150 });
        this.tableNubs(P, rng, { s0: b, s1: d2, t0: -h2, t1: h2, top: top2 }, face, { s0: 0, s1: d, t0: -half, t1: half, top });
      }
      this.hint(P, 'holds', -1.5, 0);
    }
    // holds up the front and sides of a table (standing on the ground, or on the lower table under: 'on')
    tableNubs(P, rng, b, face, on) {
      const F = P.F, top = b.top;
      const lowAt = on ? (x, z) => { const s = F.s(x, z), t = F.t(x, z); return s >= on.s0 && s < on.s1 && t >= on.t0 && t < on.t1 ? on.top : this.qground(Math.floor(x), Math.floor(z)); } : null;
      // the front, across t at s = s0
      const fc = F.ax === 0 ? F.x(b.s0, 0) : F.z(b.s0, 0), fl = F.ax === 0 ? F.oz : F.ox;
      this.faceNubs(P, rng, F.ax, fc, -F.fs, fl + b.t0, fl + b.t1, () => top, face, lowAt);
      // the sides, along s at t = t0 and t = t1
      const oax = 1 - F.ax, l0 = F.ax === 0 ? F.x(b.s0, 0) : F.z(b.s0, 0), l1 = F.ax === 0 ? F.x(b.s1, 0) : F.z(b.s1, 0);
      for (const [tt, n] of [[b.t0, -1], [b.t1, 1]]) {
        const c = F.ax === 0 ? F.z(0, tt) : F.x(0, tt);
        this.faceNubs(P, rng, oax, c, n, Math.min(l0, l1), Math.max(l0, l1), () => top, face, lowAt);
      }
    }

    // Holds on a sheer face: the face is the plane where coordinate ax equals c, looking out toward n (+1 or -1), and
    // runs from l0 to l1 along the other axis; hiAt(l) is its top. Holds go up it in lines, now and then leaving a gap
    // to throw across, and here and there a seam runs along it to shuffle on.
    faceNubs(P, rng, ax, c, n, l0, l1, hiAt, o, lowAt) {
      const out = c + n * 0.25;
      const loAt = (l) => {
        const x = ax === 0 ? out : l, z = ax === 0 ? l : out;
        return lowAt ? lowAt(x, z) : this.qground(Math.floor(x), Math.floor(z));
      };
      const span = (a, b) => { let lo = -1e9, hi = 1e9; for (let l = a; l <= b + 1e-6; l += 0.25) { lo = Math.max(lo, loAt(l)); hi = Math.min(hi, hiAt(l)); } return [lo, hi]; };
      const mine = [];
      const add = (l, y, w, d, h) => {
        const a = n > 0 ? c : c - d, b = n > 0 ? c + d : c;
        const q = ax === 0 ? { x0: a, x1: b, z0: l - w / 2, z1: l + w / 2 } : { x0: l - w / 2, x1: l + w / 2, z0: a, z1: b };
        q.y0 = y - h; q.y1 = y; q.kind = 'nub'; q.thin = true; q.sides = ax === 0 ? (n > 0 ? 1 : 2) : (n > 0 ? 4 : 8); q.l = l; q.w = w;
        mine.push(q);
        return q;
      };
      let lines = 0, throws = 0;
      for (let l = l0 + rng.range(0.7, 1.2); l < l1 - 0.7; l += rng.range(o.sp[0], o.sp[1])) {
        const [lo, hi] = span(l - 0.4, l + 0.4);
        if (hi - lo < 2.4) continue;
        let y = lo + rng.range(0.85, 1.2);
        while (y < hi - 0.35) {
          add(l + rng.range(-0.18, 0.18), y, rng.range(0.22, 0.34), rng.pick(o.dep), 0.08);
          let st = rng.range(o.st[0], o.st[1]);
          if (y > lo + 1.4 && y + 1.9 < hi - 0.35 && (rng.chance(o.thr) || (o.mustThrow && !throws && lines >= 1))) { st = rng.range(1.35, 1.75); throws++; }
          y += st;
        }
        lines++;
      }
      const nS = Math.max(o.mustSeam ? 1 : 0, Math.round((l1 - l0) * o.seam * rng.range(0.6, 1.4)));
      for (let k = 0, tries = 0; k < nS && tries < 12; tries++) {
        const L = rng.range(1.6, 2.8), l = rng.range(l0 + 0.6, l1 - 0.6 - L);
        if (l < l0) break;
        const [lo, hi] = span(l, l + L);
        if (hi - lo < 3) continue;
        const y = qz(lo + rng.range(1.5, Math.min(hi - lo - 0.8, 3.5))) + 0.03;
        // the seam takes the place of the holds it runs through
        for (let i = mine.length - 1; i >= 0; i--) {
          const q = mine[i];
          if (Math.abs(q.y1 - y) < 0.35 && q.l + q.w / 2 > l - 0.2 && q.l - q.w / 2 < l + L + 0.2) mine.splice(i, 1);
        }
        add(l + L / 2, y, L, 0.06, 0.06).seam = true;
        k++;
      }
      for (const q of mine) { delete q.l; delete q.w; P.nubs.push(q); }
    }

    // the fold's face is held too, made once its ground is known
    foldNubs(F) {
      if (F.nubsDone) return;
      F.nubsDone = true;
      const P = F.piece, rng = new PA.RNG(PA.hashInt(this.seed, 0x4f1d + F.id * 131));
      const n = -F.fs, hiAt = (l) => (F.ax === 0 ? this.qground(Math.floor(F.c - n * 0.25), Math.floor(l)) : this.qground(Math.floor(l), Math.floor(F.c - n * 0.25)));
      const primer = !!P.primer;
      const o = primer ? Object.assign({}, FACE.easy, { mustThrow: true, mustSeam: true }) : F.plain ? FACE.plain : FACE.easy;
      this.faceNubs(P, rng, F.ax, F.c, n, F.tc - F.hw - F.Lt * 0.5, F.tc + F.hw + F.Lt * 0.5, hiAt, o, null);
      this.hint(P, 'holds', -1.5, 0);
      if (primer) {
        const th = this.findThrow(P.nubs), sm = P.nubs.find((q) => q.seam);
        if (th) P.hints.push({ x: th.x, y: th.y, z: th.z, r: 1.6, id: 'throw' });
        if (sm) P.hints.push({ x: (sm.x0 + sm.x1) / 2, y: sm.y1 - 0.4, z: (sm.z0 + sm.z1) / 2, r: 1.6, id: 'shuffle' });
      }
    }
    findThrow(nubs) {
      for (const a of nubs) for (const b of nubs) {
        if (b === a || b.y1 - a.y1 < 1.3 || b.y1 - a.y1 > 1.8) continue;
        if (Math.abs((a.x0 + a.x1) / 2 - (b.x0 + b.x1) / 2) + Math.abs((a.z0 + a.z1) / 2 - (b.z0 + b.z1) / 2) > 0.5) continue;
        return { x: (a.x0 + a.x1) / 2, y: a.y1 + 0.2, z: (a.z0 + a.z1) / 2 };
      }
      return null;
    }

    piecesIn(x0, z0, x1, z1) {
      const out = new Set();
      for (let i = Math.floor(x0 / TILE); i <= Math.floor(x1 / TILE); i++) for (let j = Math.floor(z0 / TILE); j <= Math.floor(z1 / TILE); j++) {
        const a = this.pgrid.get(i + ',' + j);
        if (a) for (const P of a) if (P.x0 < x1 && P.x1 > x0 && P.z0 < z1 && P.z1 > z0) out.add(P);
      }
      return [...out];
    }

    // what the pieces make of a column at (x, z) whose ground is g: its new top (spans, if asked for, into col)
    apply(pieces, x, z, g, col) {
      let t = g;
      for (const P of pieces) {
        if (x < P.x0 || x >= P.x1 || z < P.z0 || z >= P.z1) continue;
        for (const o of P.ops) {
          if (x < o.x0 || x >= o.x1 || z < o.z0 || z >= o.z1) continue;
          if (o.k === 'span') { if (col) (col.sp || (col.sp = [])).push(o.y0, o.y1, o.mat); continue; }
          if (o.k === 'lift') { t += o.dh; if (col) { col.m = o.mat; col.e = o.earth; } continue; }
          const h = typeof o.h === 'function' ? qz(o.h(x, z, g)) : o.h;
          if (o.k === 'raise' ? h > t : h < t) { t = h; if (col) { col.m = o.mat; col.e = o.earth; } }
        }
      }
      return t;
    }

    // ---------------------------------------------------------------- a tile
    *tile(tx, tz) {
      const x0 = tx * TILE, z0 = tz * TILE, M = NC + 2, TG = TILE + 2;
      // the treads under the tile and one round it
      const gt = new Float32Array(TG * TG);
      for (let j = 0; j < TG; j++) for (let i = 0; i < TG; i++) gt[j * TG + i] = this.qground(x0 - 1 + i, z0 - 1 + j);
      yield;
      const pcs = this.piecesIn(x0 - 0.5, z0 - 0.5, x0 + TILE + 0.5, z0 + TILE + 0.5);
      for (const P of pcs) if (P.kind === 'crag') { const F = this.folds.find((f) => f.piece === P); if (F) this.foldNubs(F); }
      // the columns, half a metre square, with a border of one round the tile
      const top = new Float32Array(M * M), mat = new Uint8Array(M * M), earth = new Uint8Array(M * M), spans = new Array(M * M).fill(null);
      const col = { m: 0, e: 0, sp: null };
      for (let j = 0; j < M; j++) {
        for (let i = 0; i < M; i++) {
          const x = x0 + (i - 1) * CS + CS / 2, z = z0 + (j - 1) * CS + CS / 2;
          const g = gt[(Math.floor(z) - z0 + 1) * TG + (Math.floor(x) - x0 + 1)];
          col.m = 0; col.e = g < 0 ? 30 : g < 1.1 ? 110 : 235; col.sp = null;
          let t = this.apply(pcs, x, z, g, col);
          let sp = null;
          if (col.sp) {
            const list = [];
            for (let k = 0; k < col.sp.length; k += 3) list.push([col.sp[k], col.sp[k + 1], col.sp[k + 2]]);
            list.sort((a, b) => a[0] - b[0]);
            for (const s of list) {
              if (s[0] <= t + 0.01) { if (s[1] > t) { t = s[1]; col.m = s[2]; col.e = 0; } continue; }
              if (sp && s[0] <= sp[sp.length - 2] + 0.01) { sp[sp.length - 2] = Math.max(sp[sp.length - 2], s[1]); continue; }
              (sp || (sp = [])).push(s[0], s[1], s[2]);
            }
          }
          const k = j * M + i;
          top[k] = t; mat[k] = col.m; earth[k] = col.e; spans[k] = sp;
        }
        if ((j & 7) === 7) yield;
      }
      const at = (i, j) => (j + 1) * M + (i + 1);
      const DEEP = -3;
      // the stone: columns alike (same top, same stone, same spans) gathered into boxes
      const boxes = [], used = new Uint8Array(NC * NC);
      const bottom = (i, j) => { const k = at(i, j); return Math.min(top[k], top[at(i - 1, j)], top[at(i + 1, j)], top[at(i, j - 1)], top[at(i, j + 1)]) - 0.5; };
      const same = (a, b) => {
        if (top[a] !== top[b] || mat[a] !== mat[b]) return false;
        const p = spans[a], q = spans[b];
        if (!p || !q) return p === q;
        if (p.length !== q.length) return false;
        for (let k = 0; k < p.length; k++) if (p[k] !== q[k]) return false;
        return true;
      };
      let y0 = Infinity, y1 = -Infinity;
      for (let j = 0; j < NC; j++) for (let i = 0; i < NC; i++) {
        const c = at(i, j);
        if (used[j * NC + i] || top[c] < DEEP) continue;
        let w = 1;
        while (i + w < NC && !used[j * NC + i + w] && same(c, at(i + w, j))) w++;
        let h = 1;
        grow: while (j + h < NC) {
          for (let k = 0; k < w; k++) if (used[(j + h) * NC + i + k] || !same(c, at(i + k, j + h))) break grow;
          h++;
        }
        let yb = Infinity;
        for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) { used[(j + b) * NC + i + a] = 1; yb = Math.min(yb, bottom(i + a, j + b)); }
        const bx0 = x0 + i * CS, bz0 = z0 + j * CS, bx1 = bx0 + w * CS, bz1 = bz0 + h * CS;
        boxes.push({ x0: bx0, y0: yb, z0: bz0, x1: bx1, y1: top[c], z1: bz1 });
        y0 = Math.min(y0, yb); y1 = Math.max(y1, top[c]);
        const sp = spans[c];
        if (sp) for (let k = 0; k < sp.length; k += 3) { boxes.push({ x0: bx0, y0: sp[k], z0: bz0, x1: bx1, y1: sp[k + 1], z1: bz1 }); y1 = Math.max(y1, sp[k + 1]); }
      }
      // what stands out of the faces: holds for the hands alone
      const extras = [], hints = [];
      for (const P of pcs) {
        for (const q of P.nubs) {
          const cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2;
          if (cx < x0 || cx >= x0 + TILE || cz < z0 || cz >= z0 + TILE) continue;
          extras.push({ kind: 'nub', x0: q.x0, y0: q.y0, z0: q.z0, x1: q.x1, y1: q.y1, z1: q.z1, thin: true, sides: q.sides });
        }
        for (const h of P.hints) if (h.x >= x0 && h.x < x0 + TILE && h.z >= z0 && h.z < z0 + TILE) hints.push(h);
      }
      yield;
      // the mesh: every face of the columns that air can see, and the holds
      const pos = [], nrm = [], shd = [], mt = [], ea = [], tops = [];
      const quad = (v, nx, ny, nz, s, m, e) => {
        for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(v[k * 3], v[k * 3 + 1], v[k * 3 + 2]); nrm.push(nx, ny, nz); shd.push(s[k]); mt.push(m); ea.push(e); }
      };
      const ao = (s1, s2, cn) => (s1 && s2 ? 0.55 : 1 - 0.15 * (s1 + s2 + cn));
      const tmp = [], tmp2 = [], cover = [];
      const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const side = (d, xa, xb, za, zb, ya, yb, s, m, e) => {
        const [dx, dz] = DIRS[d];
        if (dx > 0) quad([xb, ya, za, xb, yb, za, xb, yb, zb, xb, ya, zb], 1, 0, 0, s, m, e);
        else if (dx < 0) quad([xa, ya, za, xa, ya, zb, xa, yb, zb, xa, yb, za], -1, 0, 0, s, m, e);
        else if (dz > 0) quad([xa, ya, zb, xb, ya, zb, xb, yb, zb, xa, yb, zb], 0, 0, 1, s, m, e);
        else quad([xa, ya, za, xa, yb, za, xb, yb, za, xb, ya, za], 0, 0, -1, s, m, e);
      };
      // shades of a side face's corners, in the order side() lays them: which two are at its foot
      const footFirst = [[1, 0, 0, 1], [1, 1, 0, 0], [1, 1, 0, 0], [1, 0, 0, 1]];
      const sideShade = (d, lo, hi) => footFirst[d].map((f) => (f ? lo : hi));
      for (let j = 0; j < NC; j++) {
        for (let i = 0; i < NC; i++) {
          const c = at(i, j), t = top[c];
          if (t < DEEP) continue;
          const xa = x0 + i * CS, xb = xa + CS, za = z0 + j * CS, zb = za + CS, m = mat[c], e = earth[c];
          const hi = (ii, jj) => (top[at(ii, jj)] > t + 0.05 ? 1 : 0);
          const n0 = hi(i - 1, j), n1 = hi(i + 1, j), n2 = hi(i, j - 1), n3 = hi(i, j + 1);
          const s4 = [ao(n0, n2, hi(i - 1, j - 1)), ao(n0, n3, hi(i - 1, j + 1)), ao(n1, n3, hi(i + 1, j + 1)), ao(n1, n2, hi(i + 1, j - 1))];
          quad([xa, t, za, xa, t, zb, xb, t, zb, xb, t, za], 0, 1, 0, s4, m, e);
          if (t > 0.4) tops.push(xa + CS / 2, t, za + CS / 2, e / 255);
          const sp = spans[c];
          for (let d = 0; d < 4; d++) {
            const o = at(i + DIRS[d][0], j + DIRS[d][1]), nt = Math.max(top[o], DEEP), nsp = spans[o];
            cover.length = 0;
            if (nsp) for (let k = 0; k < nsp.length; k += 3) cover.push(nsp[k], nsp[k + 1]);
            if (t > nt) {
              const iv = subtract(nt, t, cover, tmp);
              for (let k = 0; k < iv.length; k += 2) {
                const ya = iv[k], yb = iv[k + 1], tall = yb - ya;
                const lo = ya <= nt + 1e-6 ? (tall > 2 ? 0.8 : 0.7) : 0.85;
                side(d, xa, xb, za, zb, ya, yb, sideShade(d, lo, 1), m, tall <= 0.51 ? e : 0);
              }
            }
            if (sp) {
              cover.push(-1e9, top[o]);
              for (let k = 0; k < sp.length; k += 3) {
                const iv = subtract(sp[k], sp[k + 1], cover, tmp2);
                for (let q = 0; q < iv.length; q += 2) side(d, xa, xb, za, zb, iv[q], iv[q + 1], sideShade(d, 0.8, 0.95), sp[k + 2], 0);
              }
            }
          }
          if (sp) for (let k = 0; k < sp.length; k += 3) {
            const ya = sp[k], yb = sp[k + 1], m2 = sp[k + 2];
            quad([xa, yb, za, xa, yb, zb, xb, yb, zb, xb, yb, za], 0, 1, 0, [1, 1, 1, 1], m2, 40);
            quad([xa, ya, za, xb, ya, za, xb, ya, zb, xa, ya, zb], 0, -1, 0, [0.5, 0.5, 0.5, 0.5], m2, 0);
            tops.push(xa + CS / 2, yb, za + CS / 2, 0.15);
          }
        }
        if ((j & 7) === 7) yield;
      }
      for (const q of extras) {
        const S = [0.92, 0.92, 0.92, 0.92];
        quad([q.x0, q.y1, q.z0, q.x0, q.y1, q.z1, q.x1, q.y1, q.z1, q.x1, q.y1, q.z0], 0, 1, 0, S, 0, 0);
        quad([q.x0, q.y0, q.z0, q.x1, q.y0, q.z0, q.x1, q.y0, q.z1, q.x0, q.y0, q.z1], 0, -1, 0, [0.6, 0.6, 0.6, 0.6], 0, 0);
        for (let d = 0; d < 4; d++) side(d, q.x0, q.x1, q.z0, q.z1, q.y0, q.y1, S, 0, 0);
        y1 = Math.max(y1, q.y1);
      }
      if (!boxes.length) { y0 = 0; y1 = 0; }
      return {
        tx, tz, x0, x1: x0 + TILE, z0, z1: z0 + TILE, y0, y1,
        boxes, extras, props: [], hints, ruins: [],
        mesh: { pos: new Float32Array(pos), nrm: new Int8Array(nrm), shade: new Float32Array(shd), mat: new Uint8Array(mt), earth: new Uint8Array(ea) },
        tops: new Float32Array(tops),
      };
    }
  }
  TerrainB.TILE = TILE;
  TerrainB.TIERS = TIERS;
  TerrainB.FACE = FACE;

  PA.TerrainB = TerrainB;
})(typeof globalThis !== 'undefined' ? globalThis : this);
