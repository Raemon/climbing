// tower.js — the tower on the summit, where the climb ends. Its first floors are an ordinary brick-and-iron signal
// tower (an iron stair round the outside, a gallery, lamp rooms); above them it comes apart, course by course, into
// pieces of iron drifting further and further from one another, up to a pier that ends in the air and the lamp kept at
// its head (the Last Pier). The way up is laid by a grammar of moves, each drawn from its band; boxes, not voxels,
// streamed in 24 m slices of height (TowerStreamer). Pure.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { lerp, clamp } = PA;
  const CHUNK = 24, PITCH = 0.7, HEAD = 3.4;
  const BANDS = PA.Prims.BANDS;
  // hold depth by class: full, half, tips
  const GRIP = { easy: 0.1, mid: 0.06, hard: 0.03 };
  const SECTIONS = [
    { id: 'F1', name: 'Ordinary', lo: 0, hi: 26, fill: 'stair', w: 2.5 },
    { id: 'F2', name: 'Again', lo: 26, hi: 52, fill: 'stair', w: 2.5 },
    { id: 'F3', name: 'Scale', lo: 52, hi: 80, fill: 'F', w: 2.5 },
    { id: 'F4', name: 'Loosening', lo: 80, hi: 105, fill: 'C', w: 2.5 },
    { id: 'F5', name: 'Coming Apart', lo: 105, hi: 160, fill: 'drift', w: 2.5 },
    { id: 'F6', name: 'Drift', lo: 160, hi: 205, fill: 'F', w: 3 },
    { id: 'F7', name: 'The Last Pier', lo: 205, hi: 218, fill: 'F', w: 2.5 },
  ];
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const GAP = { H: 1, LJ: 1, WR: 1, Ba: 1 };
  const q = (v, s) => Math.round(v / s) * s;
  const qy = (v) => q(v, 0.25);
  const hit = (a, b) => a.x1 > b.x0 && a.x0 < b.x1 && a.y1 > b.y0 && a.y0 < b.y1 && a.z1 > b.z0 && a.z0 < b.z1;

  class Tower {
    // at: the summit (x, z, and the height of the ground there); ground(x, z): the hill, for the steps up to the foot
    constructor(seed, at, ground, era) {
      this.era = era || 'I'; this.seed = seed >>> 0; this.x = at.x; this.z = at.z; this.y = qy(at.y); this.ground = ground || (() => this.y - 20);
      for (this.attempt = 0; this.attempt < 24; this.attempt++) { this.grow(); if (!this.problems.length) break; }
    }

    // a draw from a band (for a jump, as prims.js scales it to the rise and clears it of the weaker verb)
    band(v, b, rise) {
      const B = PA.Prims.range(v, b, rise || 0) || BANDS[v][b], lo = Math.ceil(B[0] / 0.05 - 1e-9) * 0.05, hi = Math.floor(B[1] / 0.05 + 1e-9) * 0.05;
      return hi >= lo ? q(this.r.range(lo, hi), 0.05) : B[0];
    }
    at(a, l, k) { const d = DIRS[k === undefined ? this.c.k : k]; return [this.x + d[0] * a + d[1] * l, this.z + d[1] * a - d[0] * l]; }
    rect(a0, a1, l0, l1, k) {
      const [xa, za] = this.at(a0, l0, k), [xb, zb] = this.at(a1, l1, k);
      return { x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: Math.min(za, zb), z1: Math.max(za, zb) };
    }
    // a box in the frame of the way as it now runs (a along it, l out from the axis)
    box(a0, a1, l0, l1, y0, y1, kind, mat, role, more) {
      const R = this.rect(a0, a1, l0, l1);
      const b = Object.assign({ x0: R.x0, x1: R.x1, z0: R.z0, z1: R.z1, y0, y1, kind, mat, role: role || 'route', sec: this.sec.i, thin: kind === 'rung' || kind === 'bar' }, more);
      this.boxes.push(b);
      return b;
    }
    wbox(x0, x1, y0, y1, z0, z1, kind, mat, role, more) {
      const b = Object.assign({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0, y1, kind, mat, role, sec: this.sec.i, thin: kind === 'rung' || kind === 'bar' }, more);
      this.boxes.push(b);
      return b;
    }
    node(b, lane) { const n = { id: this.nodes.length, box: b, y: b.y1, sec: b.sec, lane: lane || 0 }; b.node = n.id; this.nodes.push(n); return n.id; }
    edge(v, band, p, more) {
      const c = this.c, e = Object.assign({ id: this.edges.length, v, band, p, a: c.node, b: -1, sec: this.sec.i, k: c.k, lat: c.lat, lane: c.lane || 0, crux: false }, more);
      this.edges.push(e); c.pend.push(e);
      return e;
    }

    // ------------------------------------------------------------------ the open platform under the cursor
    open(a0, len) { const c = this.c; c.a0 = a0; c.a1 = a0 + len; }
    need(len) { const c = this.c; c.a1 = Math.max(c.a1, c.a0 + len); }
    close() {
      const c = this.c, S = this.sec, th = c.th || (S.i < 4 ? 0.5 : q(this.r.range(0.75, 1.75), 0.25));
      const mat = c.mat || (c.foot !== undefined && S.i < 2 ? 'brick' : this.mat()), kind = mat === 'brick' ? 'ashlar' : 'plate';
      const b = this.box(c.a0, c.a1, c.lat - c.w / 2, c.lat + c.w / 2, Math.min(c.y - th, c.foot === undefined ? 1e9 : c.foot), c.y, kind, mat);
      b.a0 = c.a0; b.a1 = c.a1; b.k = c.k; b.lat = c.lat; b.w = c.w;
      const id = this.node(b, c.lane);
      for (const e of c.pend) e.b = id;
      c.pend = []; c.node = id; c.foot = undefined; c.th = 0; c.mat = null;
      return b;
    }
    mat() {
      const i = this.sec.i, r = this.r;
      if (i < 2) return 'iron';
      if (i === 2) return r.chance(0.6) ? 'iron' : 'plate';
      if (i === 3) return r.chance(0.5) ? 'brick' : 'plate';
      return r.pick(['plate', 'plate', 'oxide', 'yellow', 'iron', i === 5 ? 'bronze' : 'plate']);
    }
    room() { const c = this.c; return c.rad2 + c.w / 2 - c.a1; }
    // round the corner, onto the next side at radius rad2
    turn() {
      const c = this.c, lat = c.lat;
      c.a1 = Math.max(c.a1, c.rad2 + c.w / 2);
      this.close();
      c.k = (c.k + 1) & 3; c.lat = c.rad2; c.rad = c.rad2;
      this.open(-lat - c.w / 2, c.w);
      this.edge('walk', null, 0);
      this.sides++;
      this.clear();
    }
    fit(len) { if (this.room() < len) this.turn(); }

    // ------------------------------------------------------------------ the moves (§1.3), each from its band
    gap(v, band, g, rise, runup, land, more) {
      const c = this.c;
      this.need(runup);
      this.close();
      const a = c.a1;
      const e = this.edge(v, band, g, Object.assign({ at: a, gap: g, y0: c.y, y1: c.y + rise, w: c.w }, more));
      this.open(a + g, land); c.y += rise;
      return e;
    }
    H(band, rise) {
      rise = rise === undefined ? qy(this.r.range(-0.5, 0.5)) : rise;
      const g = this.band('H', band, rise);
      this.fit(3 + g + 2);
      return this.gap('H', band, g, rise, 3, 2);
    }
    LJ(band) { const g = this.band('LJ', band); this.fit(4.5 + g + 3); return this.gap('LJ', band, g, 0, 4.5, 3); }
    WR(band, side, g) {
      g = g || this.band('WR', band);
      this.fit(6 + g + 5);
      const c = this.c, s = side || (this.sec.i < 3 ? -1 : 1), hw = q(this.r.range(BANDS.WR.wall[0], BANDS.WR.wall[1]), 0.25);
      const e = this.gap('WR', band, g, 0, 6, 5, { side: s, hw });
      const a = e.at, l = s > 0 ? c.lat + c.w / 2 : c.lat - c.w / 2;
      e.wall = this.box(a - 4, a + g + 3, l, l + s * 0.5, e.y0 - 2.5, e.y0 + hw, this.sec.i < 2 ? 'ashlar' : 'plate', this.sec.i < 2 ? 'brick' : 'plate', 'wall', { sides: 0, slab: [DIRS[c.k][1] * s, -DIRS[c.k][0] * s] });
      return e;
    }
    // a bar along the way over the gap, two metres over the take-off, from behind its edge to past the landing's
    Ba(band, L) {
      L = L || q(this.band('Ba', band), 0.25);
      this.fit(2 + L + 2.5);
      const c = this.c, y = c.y;
      const e = this.gap('Ba', band, L, 0, 2, 2.5);
      e.bars = [this.box(e.at - 1, e.at + L + 1.5, c.lat - 0.03, c.lat + 0.03, y + 1.92, y + 2.0, 'bar', 'iron', 'hold')];
      return e;
    }
    // a lip to catch (C) or a wall to kick up (K): a block whose face is the end of the platform
    climb(v, band, rise, gap) {
      const c = this.c;
      this.fit(4 + gap + 3);
      this.need(v === 'K' ? 4 : 2.5);
      this.close();
      const e = this.edge(v, band, rise, { at: c.a1, gap, y0: c.y, y1: c.y + rise, w: c.w });
      this.open(c.a1 + gap, 2.5); c.foot = c.y - 0.5; c.y += rise; c.th = 0.5;
      return e;
    }
    C(band, gap) { return this.climb('C', band, this.band('C', band), gap || 0); }
    K(band) { return this.climb('K', band, this.band('K', band), 0); }
    // a face of holds up to a lip: F at PITCH, Dy a throw apart
    face(v, band, rise, sp, first) {
      const c = this.c, d = GRIP[v === 'Dy' ? 'easy' : band];
      const e = this.climb(v, band, rise, 0), y0 = e.y0;
      e.p = v === 'Dy' ? sp : rise; e.rungs = [];
      for (let h = first; h < rise - 0.3; h += sp) {
        e.rungs.push(this.box(e.at - 0.02 - d, e.at - 0.02, c.lat - 0.3, c.lat + 0.3, y0 + h - 0.06, y0 + h, 'rung', 'iron', 'hold'));
      }
      for (const s of [-1, 1]) this.box(e.at - 0.13, e.at - 0.02, c.lat + s * 0.35 - 0.03, c.lat + s * 0.35 + 0.03, y0 + first - 0.4, y0 + rise - 0.1, 'bar', 'iron', 'trim');
      return e;
    }
    F(band, rise) {
      rise = rise || (band === 'hard' ? 8 : qy(this.band('F', band)));
      const n = Math.ceil(rise / 0.75 - 1e-9) - 1, sp = rise / (n + 1);
      return this.face('F', band, rise, sp, sp);
    }
    Dy(band, n) {
      const g = this.band('Dy', band); n = n || this.r.int(2, 4);
      const rise = Math.floor((1.0 + n * g + 0.75) / 0.25) * 0.25;
      return this.face('Dy', band, rise, g, 1.0);
    }
    V() {
      const c = this.c, h = this.band('V', 'easy');
      this.fit(2 + 0.5 + 2.5);
      this.need(2);
      this.close();
      const e = this.edge('V', 'easy', h, { at: c.a1, y0: c.y, y1: c.y, w: c.w });
      e.wall = this.box(c.a1, c.a1 + 0.5, c.lat - c.w / 2, c.lat + c.w / 2, c.y - 0.5, c.y + h, this.sec.i < 2 ? 'ashlar' : 'plate', this.sec.i < 2 ? 'brick' : 'iron', 'wall');
      this.open(c.a1 + 0.5, 2.5);
      return e;
    }
    Cr() {
      const c = this.c, clr = q(this.r.range(1.0, 1.25), 0.05), L = q(this.r.range(1.5, 2.5), 0.25);
      this.fit(1.5 + L + 2);
      this.need(1.5);
      this.close();
      const e = this.edge('Cr', 'easy', clr, { at: c.a1, y0: c.y, y1: c.y, w: c.w, len: L });
      e.lintel = this.box(c.a1, c.a1 + L, c.lat - c.w / 2 - 0.25, c.lat + c.w / 2 + 0.25, c.y + clr, c.y + 4.5, this.sec.i < 3 ? 'ashlar' : 'plate', this.sec.i < 3 ? 'brick' : 'iron', 'lintel', { sides: 0, slab: [DIRS[c.k][1], -DIRS[c.k][0]] });
      this.open(c.a1, L + 2);
      return e;
    }
    // up a flight of steps (rise a multiple of half a metre), round corners on landings
    stair(rise) {
      const c = this.c;
      let n = Math.round(rise / 0.5);
      const tread = 0.8;
      while (n > 0) {
        if (this.room() < tread + c.w + 0.5) { this.need(1); this.turn(); this.need(1.5); continue; }
        this.need(1);
        this.close();
        c.th = 0.3;
        while (n > 0 && this.room() >= tread + c.w + 0.5) {
          this.edge('step', null, 0.5);
          this.open(c.a1, tread); c.y += 0.5; c.th = 0.3; n--;
          if (n > 0 && this.room() >= tread + c.w + 0.5) this.close();
        }
        c.a1 = c.a0 + Math.max(c.a1 - c.a0, 1.5);
      }
    }
    // up to height y by whatever the section climbs by
    climbTo(y) {
      const c = this.c, f = this.sec.fill;
      for (let guard = 0; guard < 40; guard++) {
        const rem = qy(y - c.y);
        if (rem < 0.5) return;
        if (f === 'stair' || rem < 1.75) this.stair(rem);
        else if (f === 'F' && rem >= BANDS.F.easy[0]) this.F('easy', Math.min(rem, BANDS.F.easy[1]));
        else if (f === 'drift' && rem < 6 && this.r.chance(0.5)) this.stair(Math.min(rem, 3));
        else this.climb('C', 'easy', clamp(rem, 1.75, 2.25), 0);
      }
    }
    // a way past here that is never under the way already laid: climb until it clears by HEAD
    clear() {
      if (this.clearing) return;
      this.clearing = true;
      const c = this.c, end = c.rad2 + c.w / 2, R = this.rect(c.a0, end + 6, c.lat - c.w / 2 - 3, c.lat + c.w / 2 + 3);
      let top = -1e9;
      for (const b of this.boxes) if (b.role === 'route' && b.node !== c.node && b.node !== 0 && b.y1 < c.y + HEAD + 4 && b.x1 > R.x0 && b.x0 < R.x1 && b.z1 > R.z0 && b.z0 < R.z1 && b.y1 > top) top = b.y1;
      if (top > -1e8 && c.y < top + HEAD + 2) this.climbTo(top + HEAD + 2.25);
      this.clearing = false;
    }

    // ------------------------------------------------------------------ forks: two lanes, each by its own verb, to one landing
    fork(kind) {
      const c = this.c, r = this.r, w = c.w;
      const plans = {
        climb: () => { const h = this.band('K', 'mid'), h1 = q(h / 2, 0.05); return [[() => this.climb('K', 'mid', h, 0)], [() => this.climb('C', 'easy', h1, 0), () => this.climb('C', 'easy', h - h1, 0)]]; },
        gap: () => { const g = q(r.range(6, 7), 0.25); return [[() => this.WR('mid', -1, g)], [() => this.Ba('mid', g)]]; },
        hop: () => [[() => this.LJ('easy')], [() => this.H('easy', 0), () => this.H('easy', 0)]],
      };
      const lanes = plans[kind]();
      this.fit(26);
      this.need(2);
      const A = this.close(), a = c.a1, y = c.y, lat2 = this.sec.i < 2 ? c.lat - w - 3.25 : c.lat + w + 3.25, l0 = Math.min(c.lat, lat2) + w / 2, l1 = Math.max(c.lat, lat2) - w / 2;
      // the platform both lanes leave from reaches across to the second
      const br = this.box(a - 2, a, l0, l1, A.y0, y, A.kind, A.mat);
      const A2 = this.node(br);
      this.edges.push({ id: this.edges.length, v: 'walk', p: 0, a: A.node, b: A2, sec: this.sec.i, k: c.k, lane: 2 });
      const res = [];
      for (let i = 0; i < 2; i++) {
        const L = (this.c = Object.assign({}, c, { lat: i ? lat2 : c.lat, lane: i + 1, pend: [], node: i ? A2 : A.node, rad2: 1e9 }));
        const i0 = this.boxes.length, e0 = this.edges.length;
        this.open(a, 0.5);
        this.edge('walk', null, 0);
        for (const t of lanes[i]) t();
        res.push({ L, i0, e0, i1: this.boxes.length, e1: this.edges.length });
      }
      this.c = c;
      const end = Math.max(...res.map((x) => x.L.a0)), d = DIRS[c.k];
      // the shorter lane's first platform runs on, and all after it moves along to meet the landing
      for (const x of res) {
        const dl = end - x.L.a0;
        if (dl <= 1e-6) continue;
        let first = true;
        for (let j = x.i0; j < x.i1; j++) {
          const b = this.boxes[j];
          if (first && b.node !== undefined) { first = false; b.a1 += dl; Object.assign(b, this.rect(b.a0, b.a1, b.lat - b.w / 2, b.lat + b.w / 2, b.k)); continue; }
          b.x0 += d[0] * dl; b.x1 += d[0] * dl; b.z0 += d[1] * dl; b.z1 += d[1] * dl;
          if (b.a0 !== undefined) { b.a0 += dl; b.a1 += dl; }
        }
        for (let j = x.e0; j < x.e1; j++) if (this.edges[j].at !== undefined) this.edges[j].at += dl;
      }
      // the landing, across both lanes
      c.pend = res.flatMap((x) => x.L.pend);
      c.y = res[0].L.y;
      const feet = res.map((x) => x.L.foot).filter((v) => v !== undefined);
      c.foot = feet.length ? Math.min(...feet) : undefined;
      this.open(end, 3);
      const M = this.close();
      const ext = this.box(M.a0, M.a1, Math.min(c.lat, lat2) + w / 2 - (lat2 < c.lat ? w : 0), Math.max(c.lat, lat2) - w / 2 + (lat2 > c.lat ? w : 0), M.y0, M.y1, M.kind, M.mat);
      ext.node = M.node;
      this.forks.push({ sec: this.sec.i, kind, a: A.node, m: M.node, lanes: res.map((x) => [x.e0, x.e1]) });
      this.open(M.a1, 1); this.edge('walk', null, 0);
    }

    // ------------------------------------------------------------------ the sections, as grammars of moves
    plan(i) {
      const r = this.r, crux = (t) => Object.assign(t, { crux: true });
      const H = (b) => ({ v: 'H', b }), LJ = (b) => ({ v: 'LJ', b }), C = (b) => ({ v: 'C', b }), K = (b) => ({ v: 'K', b }), F = (b) => ({ v: 'F', b }), WR = (b) => ({ v: 'WR', b });
      const Ba = (b) => ({ v: 'Ba', b }), Dy = (b) => ({ v: 'Dy', b }), V = () => ({ v: 'V' }), Cr = () => ({ v: 'Cr' }), fork = (k) => ({ fork: k });
      const shuffle = (a) => { for (let k = a.length - 1; k > 0; k--) { const j = r.int(0, k); [a[k], a[j]] = [a[j], a[k]]; } return a; };
      switch (i) {
        case 0: return [V(), H('easy'), C('easy'), Object.assign(WR('easy'), { at: 12 / 26 }), Ba('mid'), Cr(), V()];
        case 1: return [F('easy'), K('easy'), fork('climb'), H('mid'), crux(Ba('hard')), C('mid')];
        case 2: return [Ba('easy'), Dy('easy'), fork('hop'), C('mid'), crux(H('hard')), F('mid')];
        case 3: return [H('easy'), C('easy'), H('mid'), Ba('mid'), Cr(), fork('gap'), crux(WR('hard'))];
        // the separation schedule: hops grow to leaps, then runs along walls; rises grow from steps to catches and kicks
        case 4: return [H('easy'), H('mid'), C('easy'), LJ('easy'), crux(C('hard')), fork('climb'), LJ('mid'), K('easy'), WR('easy'), Dy('easy'), crux(Dy('hard')), WR('mid')];
        case 5: return [...shuffle([H('mid'), LJ('mid'), V(), C('mid'), K('mid'), WR('mid'), F('mid'), Ba('mid'), Cr()]), fork(r.pick(['gap', 'hop'])), crux(F('hard'))];
        default: return [];
      }
    }
    token(t) {
      const c = this.c;
      if (t.fork) return this.fork(t.fork);
      let e;
      switch (t.v) {
        case 'H': e = this.H(t.b, t.crux || this.sec.i === 4 ? 0 : undefined); break;
        case 'LJ': e = this.LJ(t.b); break;
        case 'C': e = t.crux ? this.C(t.b, 0.75) : this.C(t.b); break;
        case 'K': e = this.K(t.b); break;
        case 'F': e = this.F(t.b); break;
        case 'WR': e = this.WR(t.b, t.crux && this.sec.i === 3 ? 1 : 0); break;
        case 'Ba': e = this.Ba(t.b); break;
        case 'Dy': e = this.Dy(t.b, t.crux ? this.r.int(3, 4) : undefined); break;
        case 'V': e = this.V(); break;
        case 'Cr': e = this.Cr(); break;
      }
      if (t.crux) { e.crux = true; if (e.wall && this.sec.i === 3) e.wall.mat = 'strake'; }
      return e;
    }

    // the pier: posts ending in air, a long jump from each to the next, and the head with the lamp
    pier() {
      const c = this.c, r = this.r, n = 5, y = c.y;
      for (let k = 0; k < n; k++) {
        const g = this.band('LJ', 'easy');
        c.mat = 'plate'; c.th = 0.5;
        const e = this.gap('LJ', 'easy', g, 0, 4.5, k === n - 1 ? 5 : q(r.range(4.5, 5), 0.25));
        if (k === n - 1) e.crux = true;
      }
      c.mat = 'plate'; c.th = 0.75;
      const w = c.w; c.w = 5; c.lat += 0; c.a1 = c.a0 + 5;
      const head = this.close();
      c.w = w;
      this.head = head;
      return y;
    }

    grow() {
      this.r = new PA.RNG(PA.hashInt(this.seed, 0x70e3 + this.attempt));
      const r = this.r;
      this.boxes = []; this.nodes = []; this.edges = []; this.forks = []; this.problems = []; this.sides = 0;
      this.b1 = q(r.range(6.5, 7.5), 0.25);
      const w0 = SECTIONS[0].w, rad0 = this.b1 + w0 / 2, k0 = (this.k0 = r.int(0, 3));
      this.sec = Object.assign({ i: 0 }, SECTIONS[0]);
      // the foot: a plinth round the tower, with steps down to the hill on every side
      const P = rad0 + w0 / 2 + 1.5;
      const foot = this.wbox(this.x - P, this.x + P, this.y - 18, this.y, this.z - P, this.z + P, 'ashlar', 'soot', 'route');
      this.node(foot);
      for (let k = 0; k < 4; k++) {
        const d = DIRS[k];
        for (let s = 0, y = this.y; s < 30; s++) {
          const a = P + s * 0.75, [x, z] = [this.x + d[0] * (a + 0.375), this.z + d[1] * (a + 0.375)];
          if (this.ground(x, z) > y - 0.5) break;
          y -= 0.5;
          const R = this.rect(a, a + 0.75, -2, 2, k);
          this.wbox(R.x0, R.x1, y - 12, y, R.z0, R.z1, 'ashlar', 'stone', 'steps');
        }
      }
      this.c = { k: k0, rad: rad0, rad2: rad0, lat: rad0, w: w0, y: this.y + 0.25, a0: 0, a1: 0, pend: [], node: 0, lane: 0 };
      this.open(-rad0 + 1, 2);
      this.foot = (() => { const [x, z] = this.at(-rad0 + 0.5, rad0 + w0 / 2 + 0.75); return { x, y: this.y, z }; })();
      this.edge('walk', null, 0.25);
      this.secs = [];
      // how far out the way runs, section by section: against the tower, round its lattice, then out on a loose helix
      const helix = q(r.range(9, 12), 0.5), bS = this.b1 + 2.5;
      const RAD = [rad0, rad0, bS + 1 + w0 / 2, bS + 1 + w0 / 2, helix + w0 / 2, helix + 2 + SECTIONS[5].w / 2, helix + 2 + SECTIONS[5].w / 2];
      for (let i = 0; i < SECTIONS.length; i++) {
        const S = (this.sec = Object.assign({ i }, SECTIONS[i])), c = this.c, y0 = c.y;
        c.rad2 = RAD[i]; c.w = S.w;
        const toks = this.plan(i), lo = this.y + S.lo, hi = this.y + S.hi, n = toks.length;
        if (i === 6) {
          this.climbTo(hi);
          this.pier();
        } else {
          for (let j = 0; j < n; j++) {
            const t = toks[j], f = t.at !== undefined ? t.at : j / n;
            this.climbTo(lerp(lo, hi, f));
            this.clear();
            this.token(t);
          }
          this.climbTo(hi);
        }
        this.secs.push({ i, id: S.id, name: S.name, y0, y1: this.c.y, lo, hi });
      }
      this.top = this.head.y1;
      this.gate = { lamp: true, tower: true, x: (this.head.x0 + this.head.x1) / 2, z: (this.head.z0 + this.head.z1) / 2, y: this.top, hw: 2.6, h: 4 };
      this.nets();
      for (const e of this.edges) {
        if (!GAP[e.v]) continue;
        const keep = DIRS[e.k][0] ? 3 : 12;
        for (const id of [e.a, e.b]) { const b = this.nodes[id].box; b.sides = (b.sides === undefined ? 15 : b.sides) & keep; }
      }
      this.dress();
      if (this.era === 'R') this.fall();
      if (this.era === 'S') this.loose();
      this.check();
      if (!this.problems.length) this.verify();
    }

    // ------------------------------------------------------------------ catches: a net under every miss but the crux's
    nets() {
      const r = this.r, cruxB = this.edges.filter((e) => e.crux).map((e) => ({ a: e.a, b: e.b }));
      for (const e of this.edges.slice()) {
        if (!GAP[e.v] || e.crux || e.b < 0) continue;
        const A = this.nodes[e.a].box, B = this.nodes[e.b].box;
        this.sec = Object.assign({ i: e.sec }, SECTIONS[e.sec]); this.c = { k: e.k };
        const mid = e.at + e.gap / 2, l = e.lat, y = Math.min(e.y0, e.y1);
        const R = this.rect(e.at - 2.5, e.at + e.gap + 2.5, l - 3.5, l + 3.5);
        // (and out of reach from below of anything that comes before a crux this one comes after: its ladder would be a
        // way round the crux)
        let top = -1e9, reach = -1e9;
        const past = (n) => cruxB.some((c) => n < c.a && e.a >= c.b);
        for (const b of this.boxes) if ((b.role === 'route' || b.role === 'net') && b.node !== undefined && b !== A && b !== B && b.y1 < y - 0.5 && b.y1 > y - 14 && b.x1 > R.x0 && b.x0 < R.x1 && b.z1 > R.z0 && b.z0 < R.z1) {
          if (b.x1 > R.x0 + 1.5 && b.x0 < R.x1 - 1.5 && b.z1 > R.z0 + 1.5 && b.z0 < R.z1 - 1.5) top = Math.max(top, b.y1);
          if (past(b.node)) reach = Math.max(reach, b.y1);
        }
        if (this.caught(e)) continue;
        // (as deep as it fits, 3.25 to 5.5 m under the take-off: clear of the way below, out of reach of it if it can be, and with room
        // over it to stand)
        const wn = e.sec < 2 ? e.w || 2.5 : Math.max(e.w || 2.5, 3), NR = this.rect(e.at - 0.75, e.at + Math.max(e.gap, 2.25) + 0.75, l - wn / 2, l + wn / 2);
        const free = (ny) => ny >= top + HEAD + 0.6 && !this.boxes.some((b) => b.node !== undefined && b !== A && b !== B && hit(b, Object.assign({ y0: ny - 0.5, y1: ny + 2 }, NR)));
        let ny = null;
        for (const want of [reach + BANDS.K.outer + 0.6, -1e9]) {
          for (let v = Math.floor((A.y1 - r.range(4.75, 5.5)) / 0.25) * 0.25; v <= A.y1 - 3.25 && ny === null; v += 0.25) if (v >= A.y1 - 6 && v >= want && free(v)) ny = v;
          if (ny !== null) break;
        }
        if (ny === null) continue;
        const net = this.box(e.at - 0.75, e.at + Math.max(e.gap, 2.25) + 0.75, l - wn / 2, l + wn / 2, ny - 0.5, ny, 'plate', e.sec < 4 ? 'iron' : 'oxide', 'net');
        const id = this.node(net);
        net.near = [e.a, e.b];
        // and an iron ladder back up the end of the platform the miss was from
        if (A.y0 > ny) this.box(e.at - 0.3, e.at, l - 0.15, l + 0.15, ny, A.y0, 'post', 'iron', 'net');
        const rise = A.y1 - ny, nr = Math.ceil(rise / 0.75 - 1e-9) - 1, sp = rise / (nr + 1), rungs = [];
        for (let k = 1; k <= nr; k++) rungs.push(this.box(e.at, e.at + 0.1, l - 0.3, l + 0.3, ny + k * sp - 0.06, ny + k * sp, 'rung', 'iron', 'hold'));
        this.edges.push({ id: this.edges.length, v: 'ladder', p: rise, a: id, b: e.a, sec: e.sec, k: e.k, lat: l, back: true, rungs, at: e.at, y0: ny, y1: A.y1 });
        this.edges.push({ id: this.edges.length, v: 'miss', p: ny - A.y1, a: e.a, b: id, sec: e.sec, k: e.k, lat: l });
        e.net = id;
      }
    }

    // in Ruin: the ordinary tower's shaft come down column by column, its top broken off; the iron rusted, the rest
    // drifting apart as ever (what the way is laid among only: it holds nothing and sheds a body)
    fall() {
      const salt = PA.hashInt(this.seed, 0x2a7), P = [0.75, 0.92, 1.5, 0], top = this.secs[1].y1;
      this.boxes = this.boxes.filter((b) => {
        if (b.role !== 'body' || b.sec > 1 || b.thin) return true;
        const c = PA.KitRuin.cutAt((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, this.y, top, P, salt);
        if (c === null || b.y1 <= c) return true;
        if (b.y0 >= c - 0.25) return false;
        b.y1 = c;
        return true;
      });
      // (and below, its face gone to holes: the windows empty, courses fallen out, soot up it; a balcony hanging off it, ivy)
      const X = this.x, Z = this.z, Y = this.y, out = (b) => Math.max(Math.abs(b.x0 - X), Math.abs(b.x1 - X), Math.abs(b.z0 - Z), Math.abs(b.z1 - Z));
      const ash = this.boxes.filter((b) => b.role === 'body' && b.sec < 2 && b.kind === 'ashlar'), SB = Math.max(...ash.map(out)), edge = ash.filter((b) => out(b) > SB - 0.05);
      const r = new PA.RNG(salt), cut = (b, y0, y1) => { const i = this.boxes.indexOf(b); if (i < 0) return; const lo = Object.assign({}, b, { y1: y0 }), hi = Object.assign({}, b, { y0: y1 }); this.boxes.splice(i, 1, ...[lo, hi].filter((q) => q.y1 - q.y0 >= 0.25)); };
      for (const w of this.boxes.filter((b) => b.role === 'body' && b.sec < 2 && b.kind === 'plate' && b.mat === 'plate' && b.y1 - b.y0 > 2)) {
        this.boxes.splice(this.boxes.indexOf(w), 1);
        for (const b of edge.filter((q) => q.x0 < w.x1 && q.x1 > w.x0 && q.z0 < w.z1 && q.z1 > w.z0 && q.y0 < w.y1 && q.y1 > w.y0)) cut(b, Math.max(b.y0, w.y0), Math.min(b.y1, w.y1));
      }
      for (const b of edge) {
        if (!this.boxes.includes(b)) continue;
        if (r.next() < 0.3) b.mat = 'soot';
        if (r.next() < 0.18 && b.y1 - b.y0 > 1.5) { const y = qy(r.range(b.y0 + 0.5, b.y1 - 1)); cut(b, y, y + 0.5); }
      }
      const props = [], k = r.int(0, 3), d = DIRS[k], n = [-d[1], d[0]], hy = Y + qy(r.range(9, 14)), fx = X + d[0] * (SB + 0.05), fz = Z + d[1] * (SB + 0.05);
      props.push({ type: 'bits', x: fx, y: hy, z: fz, settle: false, decorHigh: true, parts: [{ k: 'sheet', c: [d[0] * 0.9, -0.9, d[1] * 0.9], u: [n[0], 0, n[1]], v: [d[0] * 0.55, -0.83, d[1] * 0.55], hu: 1.6, hv: 1.1, t: 0.15, m: 'dark' }, ...[-1.4, -0.5, 0.6].map((u) => ({ k: 'pole', a: [n[0] * u + d[0] * 1.6, -1.6, n[1] * u + d[1] * 1.6], b: [n[0] * u + d[0] * 2.1, -0.7, n[1] * u + d[1] * 2.1], r: 0.03, m: 'iron' })), { k: 'pole', a: [n[0] * 1.6, 0, n[1] * 1.6], b: [n[0] * 1.4 + d[0] * 1.2, -2.2, n[1] * 1.4 + d[1] * 1.2], r: 0.06, m: 'iron' }] });
      for (let j = 0; j < 7; j++) { const e = DIRS[(k + j) % 4], m = [-e[1], e[0]], o = r.range(-SB + 0.5, SB - 0.5); PA.KitRuin.ivy((p) => props.push(p), X + e[0] * (SB + 0.04) + m[0] * o, Y + qy(r.range(3, 16)), Z + e[1] * (SB + 0.04) + m[1] * o, e, r.range(2.5, 6), r.int(0, 1e6)); }
      for (let j = 0; j < 6; j++) { const e = DIRS[j % 4], m = [-e[1], e[0]], o = r.range(-SB, SB); PA.KitRuin.weeds((p) => props.push(p), X + e[0] * (SB + 0.6) + m[0] * o, Y, Z + e[1] * (SB + 0.6) + m[1] * o, 1.4, r.int(0, 1e6)); }
      this.props = (this.props || []).concat(props);
    }

    // in Sail: the yards that drift up the tower with their canvas loosed to dry, hanging under them (to be seen only)
    loose() {
      const ys = this.boxes.filter((b) => b.role === 'body' && b.mat === 'yellow' && b.kind === 'beam' && Math.max(b.x1 - b.x0, b.z1 - b.z0) > 3), B = this.bell;
      const props = ys.filter((b) => !ys.some((q) => q !== b && q.x0 === b.x0 && q.z0 === b.z0 && q.x1 === b.x1 && q.y0 < b.y0) && !(B && Math.hypot((b.x0 + b.x1) / 2 - B.x, (b.z0 + b.z1) / 2 - B.z) < 1 && Math.abs(b.y0 - B.y) < B.m * 2)).map((b) => {
        const ax = b.x1 - b.x0 > b.z1 - b.z0, L = (ax ? b.x1 - b.x0 : b.z1 - b.z0) / 2, h = Math.min(2.4, L * 0.55);
        return { type: 'bits', x: (b.x0 + b.x1) / 2, y: b.y0, z: (b.z0 + b.z1) / 2, settle: false, decorHigh: true, parts: [{ k: 'sheet', c: [0, -h / 2 - 0.05, 0], u: ax ? [1, 0, 0] : [0, 0, 1], v: [0, 1, 0], hu: L * 0.85, hv: h / 2, t: 0.04, m: 'canvas' }] };
      });
      this.props = (this.props || []).concat(props);
    }

    // ------------------------------------------------------------------ what the way is laid on and among
    dress() {
      const r = this.r, X = this.x, Z = this.z, Y = this.y;
      // how near the axis the way comes at each height: the tower stands inside that
      const lane = (y0, y1) => { let m = 1e9; for (const b of this.boxes) if (b.role === 'route' && b.lat !== undefined && b.y1 > y0 - 4 && b.y1 < y1 + 4) m = Math.min(m, b.lat - b.w / 2); return m; };
      const keep = this.keeps(-0.05);
      const put = (x0, x1, y0, y1, z0, z1, kind, mat, sec) => {
        const b = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0, y1, z0: Math.min(z0, z1), z1: Math.max(z0, z1), kind, mat, role: 'body', sec, thin: kind === 'bar' };
        // (what the way is laid among is no way: nothing on it to hold, and its tops shed a body, out from the axis)
        b.sides = 0;
        if (!b.thin) { const dx = (b.x0 + b.x1) / 2 - X, dz = (b.z0 + b.z1) / 2 - Z; b.slab = Math.abs(dx) >= Math.abs(dz) ? [dx < 0 ? -1 : 1, 0] : [0, dz < 0 ? -1 : 1]; }
        if (!b.thin) for (const k of keep) if (hit(b, k)) return null;
        this.boxes.push(b);
        return b;
      };
      const sq = (h, y0, y1, kind, mat, sec, ox, oz) => put(X + (ox || 0) - h, X + (ox || 0) + h, y0, y1, Z + (oz || 0) - h, Z + (oz || 0) + h, kind, mat, sec);
      const S = this.secs;
      // F1–F2: a straight brick shaft out to the stair's outer edge, built in columns that stop wherever the way needs
      // air, so the way runs in bays cut into it: iron string courses, tall windows, lamp-room glass and a door outside
      const y1 = S[0].y1 - 4, y2 = S[1].y1, y3 = S[2].y1, y4 = S[3].y1;
      {
        const SB = this.b1 + SECTIONS[0].w, n = Math.ceil(SB), s = (2 * SB) / n, out = [];
        for (const k of keep) out.push(k);
        for (const b of this.boxes) {
          if (b.role === 'route' && b.node === 0) continue;
          if (b.node !== undefined || b.role === 'wall' || b.role === 'lintel' || b.role === 'net') out.push(b);
          else if (b.thin && b.role === 'hold') out.push({ x0: b.x0 - 0.5, x1: b.x1 + 0.5, z0: b.z0 - 0.5, z1: b.z1 + 0.5, y0: b.y0 - 0.5, y1: b.y1 + 0.5 });
        }
        // (and the air a miss falls through to its net)
        for (const e of this.edges) if (e.net !== undefined) { const N = this.nodes[e.net].box; out.push({ x0: N.x0, x1: N.x1, z0: N.z0, z1: N.z1, y0: N.y1, y1: Math.min(e.y0, e.y1) }); }
        // (and under a crux, open air all the way down: a slot through the masonry, the stakes in view)
        for (const e of this.edges) if (e.crux && GAP[e.v] && e.sec < 2) { this.c = { k: e.k }; out.push(Object.assign(this.rect(e.at - 0.5, e.at + e.gap + 0.5, e.lat - e.w / 2, e.lat + e.w / 2), { y0: Y - 20, y1: e.y0 })); }
        const glass = [[y1, y1 + 2.5]];
        for (let yy = y1 + 4 + 6.5; yy < y2 - 2; yy += 6.5) glass.push([yy - 2, yy - 0.5]);
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          const x0 = X - SB + i * s, z0 = Z - SB + j * s, cell = { x0, x1: x0 + s, z0, z1: z0 + s };
          const iv = out.filter((b) => b.x1 > cell.x0 + 0.01 && b.x0 < cell.x1 - 0.01 && b.z1 > cell.z0 + 0.01 && b.z0 < cell.z1 - 0.01 && b.y1 > Y && b.y0 < y2).map((b) => [b.y0, b.y1]).sort((p, q) => p[0] - q[0]);
          const edge = i === 0 || j === 0 || i === n - 1 || j === n - 1;
          let y = Y;
          const run = (ya, yb) => {
            if (yb - ya < 0.5) return;
            // (the lamp rooms' glass, on the outside)
            let at = ya;
            for (const [g0, g1] of edge ? glass : []) if (g1 > at && g0 < yb) { if (g0 > at) put(x0, x0 + s, at, g0, z0, z0 + s, 'ashlar', 'brick', at < y1 ? 0 : 1); put(x0, x0 + s, Math.max(g0, at), Math.min(g1, yb), z0, z0 + s, 'plate', 'glass', g0 < y1 + 1 ? 0 : 1); at = Math.min(g1, yb); }
            if (yb - at > 0.25) put(x0, x0 + s, at, yb, z0, z0 + s, 'ashlar', 'brick', at < y1 ? 0 : 1);
            if (!edge) return;
            // outside: string courses, and a tall window in every other column
            const fx = i === 0 ? -1 : i === n - 1 ? 1 : 0, fz = fx ? 0 : j === 0 ? -1 : 1, face = (d, y0b, y1b, mat) => put(fx < 0 ? x0 - d : fx > 0 ? x0 + s - 0.01 : x0, fx < 0 ? x0 + 0.01 : fx > 0 ? x0 + s + d : x0 + s, y0b, y1b, fz < 0 ? z0 - d : fz > 0 ? z0 + s - 0.01 : z0, fz < 0 ? z0 + 0.01 : fz > 0 ? z0 + s + d : z0 + s, 'plate', mat, y0b < y1 ? 0 : 1);
            for (let yy = Y + 6; yy < yb; yy += 6) if (yy >= ya && yy + 0.3 <= yb) face(0.12, yy, yy + 0.3, 'iron');
            if ((i + j) & 1) for (let yy = Y + 1.5; yy + 2.5 < yb; yy += 6) if (yy >= ya && !glass.some(([g0, g1]) => g1 > yy && g0 < yy + 2.5)) face(0.04, yy, yy + 2.5, 'plate');
          };
          for (const [a0, a1] of iv) { if (a0 > y) run(y, Math.min(a0, y2)); y = Math.max(y, a1); }
          if (y < y2) run(y, y2);
        }
        // the door at the foot, with an iron hood over it
        this.c = { k: this.k0 }; this.sec = { i: 0 };
        const D = this.rect(-0.9, 0.9, SB - 0.01, SB + 0.04), H = this.rect(-1.2, 1.2, SB - 0.01, SB + 0.35);
        put(D.x0, D.x1, Y, Y + 2.6, D.z0, D.z1, 'plate', 'plate', 0);
        put(H.x0, H.x1, Y + 2.6, Y + 2.85, H.z0, H.z1, 'plate', 'iron', 0);
        this.b2 = this.b1 - 2.5;
      }
      // F3: an iron lattice, each stage a metre further out than the one below
      {
        const lim = lane(y2, y3) - 0.1, n = Math.max(2, Math.round((y3 - y2) / 7)), h7 = (y3 - y2) / n;
        // (the brick goes on inside, but a course of it is missing, and the sky shows through; the top stage stands a
        // little off the rest)
        const bc = Math.max(2.5, this.b2 - 1), gy = y2 + (y3 - y2) * 0.55;
        sq(bc, y2, gy, 'ashlar', 'brick', 2);
        sq(bc, gy + 1.5, y3, 'ashlar', 'brick', 2);
        for (let s = 0, y = y2, b = this.b2 + 0.5; s < n; s++, y += h7, b += 1) {
          const sk = s === n - 1 ? 0.35 : 0, Xs = X + sk, h = Math.min(b, lim) - sk, t = 0.35;
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(Xs + sx * h - t, Xs + sx * h + t, y, y + h7, Z + sz * h - t, Z + sz * h + t, 'post', 'iron', 2);
          for (const s2 of [-1, 1]) for (const yy of [y + h7 / 2 - 0.2, y + h7 - 0.4]) {
            put(Xs - h, Xs + h, yy, yy + 0.4, Z + s2 * h - t, Z + s2 * h + t, 'beam', 'iron', 2);
            put(Xs + s2 * h - t, Xs + s2 * h + t, yy, yy + 0.4, Z - h, Z + h, 'beam', 'iron', 2);
          }
          for (const s2 of [-1, 1]) { put(Xs - 0.25, Xs + 0.25, y, y + h7, Z + s2 * h - t, Z + s2 * h + t, 'post', 'oxide', 2); put(Xs + s2 * h - t, Xs + s2 * h + t, y, y + h7, Z - 0.25, Z + 0.25, 'post', 'oxide', 2); }
        }
      }
      // F4: the courses come apart, the gaps between them growing, and the Ship stood on end in its cradle
      {
        const lim = lane(y3, y4) - 0.1;
        let y = y3, gap = 0.25, j = 0.1;
        while (y < y4 - 1) {
          const h = Math.min(lim, this.b2 + 1.5 + r.range(-0.5, 0.5)), ox = r.range(-j, j), oz = r.range(-j, j), t = q(r.range(1, 1.75), 0.25);
          sq(h, y, y + t, 'ashlar', r.chance(0.2) ? 'soot' : 'brick', 3, ox, oz);
          y += t + gap; gap = Math.min(1.0, gap + 0.12); j = Math.min(0.9, j + 0.1);
        }
        const e = this.edges.find((x) => x.sec === 3 && x.v === 'WR' && x.crux);
        if (e) {
          this.c = { k: e.k }; this.sec = { i: 3 };
          const s = e.side, l0 = e.lat + s * (e.w / 2 + 0.5);
          const R = this.rect(e.at - 5, e.at + e.gap + 4, l0 + s * 1.5, l0 + s * 5.5);
          put(R.x0, R.x1, e.y0 - 9, e.y0 + 22, R.z0, R.z1, 'plate', 'plate', 3);
          const R2 = this.rect(e.at - 4.5, e.at + e.gap + 3.5, l0 + s * 0.5, l0 + s * 1.5);
          put(R2.x0, R2.x1, e.y0 + e.hw + 0.5, e.y0 + 20, R2.z0, R2.z1, 'plate', 'plate', 3);
          for (const a of [e.at - 5.5, e.at + e.gap + 4.5]) { const R3 = this.rect(a - 0.4, a + 0.4, l0, l0 + s * 6.5); put(R3.x0, R3.x1, e.y0 - 10, e.y0 + 6, R3.z0, R3.z1, 'beam', 'yellow', 3); }
          // (and she reads as a ship: the boot-top red at her stern, a strake down each side, a row of ports, her bow
          // stepping in over the top, the screw under her)
          const sh = (a0, a1, b0, b1, ya, yb, mat) => { const Q = this.rect(a0, a1, l0 + s * b0, l0 + s * b1); return put(Q.x0, Q.x1, ya, yb, Q.z0, Q.z1, 'plate', mat, 3); }, A0 = e.at - 5, A1 = e.at + e.gap + 4, mid = (A0 + A1) / 2;
          sh(A0 - 0.1, A1 + 0.1, 5.5, 5.62, e.y0 - 9, e.y0 - 5, 'oxide');
          for (const a of [A0 - 0.12, A1]) sh(a, a + 0.12, 1.5, 5.5, e.y0 - 9, e.y0 + 22, 'strake');
          for (let yy = e.y0 - 3; yy < e.y0 + 19; yy += 3) for (const da of [-3.5, 0, 3.5]) sh(mid + da - 0.35, mid + da + 0.35, 5.5, 5.6, yy, yy + 0.7, 'glass');
          sh(A0 + 1, A1 - 1, 2, 5, e.y0 + 22, e.y0 + 24.5, 'plate');
          sh(mid - 1.5, mid + 1.5, 2.75, 4.25, e.y0 + 24.5, e.y0 + 27, 'plate');
          sh(mid - 0.4, mid + 0.4, 3.1, 3.9, e.y0 - 11, e.y0 - 9, 'bronze');
          sh(mid - 2.2, mid + 2.2, 3.3, 3.7, e.y0 - 10.4, e.y0 - 9.6, 'bronze');
          sh(mid - 0.2, mid + 0.2, 3.3, 3.7, e.y0 - 12.6, e.y0 - 7.4, 'bronze');
        }
      }
      // F5–F6: what the tower came apart into, drifting, few and large and each what it was: a crane's lattice jib
      // with its hook, a sheaf of riveted plates, a section of a hull (keel, boot-top, strake), brick torn from the
      // courses; and the Bell, once, hung in its yoke. Bigger and further apart higher up
      const PIECES = {
        jib: (x, y, z, m, sec, r) => {
          const along = r.chance(0.5), L = m * 1.8, u = (a, b, y0, y1, w0, w1, mat, kind) => (along ? put(x + a, x + b, y + y0, y + y1, z + w0, z + w1, kind || 'beam', mat, sec) : put(x + w0, x + w1, y + y0, y + y1, z + a, z + b, kind || 'beam', mat, sec));
          let ok = u(-L, L, 0, 0.35, -0.3, 0.3, 'yellow') && u(-L, L, 1.4, 1.75, -0.3, 0.3, 'yellow');
          if (!ok) return null;
          for (let a = -L + 0.2; a < L; a += 1.4) u(a, a + 0.2, 0.35, 1.4, -0.2, 0.2, 'yellow', 'post');
          u(L - 0.1, L + 0.1, -2.6, 0, -0.06, 0.06, 'iron', 'post'); u(L - 0.4, L + 0.4, -3.2, -2.6, -0.3, 0.3, 'soot');
          return ok;
        },
        plates: (x, y, z, m, sec, r) => {
          let ok = null;
          for (let k = 0; k < 3; k++) { const dx = k * m * 0.25, dy = k * 0.3, b = put(x - m + dx, x + m * 0.6 + dx, y + dy, y + dy + 0.25, z - m * 0.7, z + m * 0.7, 'plate', k === 1 ? 'oxide' : 'plate', sec); if (b) { ok = b; put(x + m * 0.6 + dx - 0.2, x + m * 0.6 + dx, y + dy + 0.25, y + dy + 0.3, z - m * 0.7, z + m * 0.7, 'plate', 'strake', sec); } }
          return ok;
        },
        hull: (x, y, z, m, sec, r) => {
          const w = m, h = m * 0.8, L = m * 0.9;
          if (!put(x - w * 0.25, x + w * 0.25, y, y + 0.4, z - L, z + L, 'plate', 'plate', sec)) return null;
          for (const s of [-1, 1]) { put(x + s * w - (s > 0 ? 0.3 : 0), x + s * w + (s < 0 ? 0.3 : 0), y + 0.4, y + h, z - L, z + L, 'plate', 'plate', sec); put(x + s * w - 0.05, x + s * w + 0.05, y + 0.4, y + h * 0.35, z - L, z + L, 'plate', 'oxide', sec); put(x + s * w - 0.1, x + s * w + 0.1, y + h - 0.35, y + h - 0.1, z - L, z + L, 'plate', 'strake', sec); }
          for (const s of [-1, 1]) put(x + s * w * 0.6 - 0.2, x + s * w * 0.6 + 0.2, y + 0.2, y + 0.6, z - L, z + L, 'plate', 'plate', sec);
          return true;
        },
        brick: (x, y, z, m, sec, r) => put(x - m * 0.5, x + m * 0.5, y - m * 0.3, y + m * 0.3, z - m * 0.4, z + m * 0.4, 'ashlar', r.pick(['brick', 'soot']), sec),
        bell: (x, y, z, m, sec) => {
          const rows = [[0, 0.18, 0.62], [0.18, 0.45, 0.55], [0.45, 0.95, 0.42], [0.95, 1.2, 0.34], [1.2, 1.32, 0.2]];
          if (!put(x - m * 0.62, x + m * 0.62, y, y + m * 0.18, z - m * 0.62, z + m * 0.62, 'plate', 'bronze', sec)) return null;
          for (const [a, b, w] of rows.slice(1)) put(x - m * w, x + m * w, y + m * a, y + m * b, z - m * w, z + m * w, 'plate', 'bronze', sec);
          put(x - m * 0.9, x + m * 0.9, y + m * 1.32, y + m * 1.32 + 0.5, z - 0.3, z + 0.3, 'beam', 'yellow', sec);
          for (const s of [-1, 1]) put(x + s * m * 0.9 - 0.15, x + s * m * 0.9 + 0.15, y + m * 1.32 - 1.5, y + m * 1.32 + 0.5, z - 0.15, z + 0.15, 'post', 'iron', sec);
          put(x - 0.12, x + 0.12, y - m * 0.15, y + m * 0.4, z - 0.12, z + 0.12, 'post', 'iron', sec); put(x - 0.3, x + 0.3, y - m * 0.3, y - m * 0.15, z - 0.3, z + 0.3, 'plate', 'iron', sec);
          this.bell = { x, y, z, m };
          return true;
        },
      };
      const drift = (sec, n, size, spread, kinds) => {
        const s = S[sec];
        for (let k = 0; k < n * 6 && n > 0; k++) {
          const y = r.range(s.y0, s.y1), a = r.range(0, Math.PI * 2), R = r.chance(0.35) ? r.range(2, this.helixIn(y) - 1) : r.range(this.helixOut(y) + 2, this.helixOut(y) + spread);
          const x = X + Math.cos(a) * R, z = Z + Math.sin(a) * R, kind = kinds[k % kinds.length], m = size * r.range(0.8, 1.25);
          if (PIECES[kind](x, y, z, m, sec, r) && --n <= 0) break;
        }
      };
      this.helixIn = (y) => lane(y - 2, y + 2) < 1e8 ? lane(y - 2, y + 2) : 8;
      this.helixOut = (y) => { let m = 0; for (const b of this.boxes) if (b.role === 'route' && b.lat !== undefined && Math.abs(b.y1 - y) < 6) m = Math.max(m, b.lat + b.w / 2); return m || 12; };
      drift(3, 4, 1.5, 6, ['brick', 'plates']);
      drift(4, 10, 2.6, 10, ['jib', 'plates', 'hull', 'brick']);
      drift(4, 1, 3.2, 8, ['bell']);
      drift(5, 7, 4, 14, ['hull', 'jib', 'plates']);
      drift(6, 3, 3, 10, ['jib', 'plates']);
      // under the floating pieces of the way: what they were part of, hanging below them
      for (const b of this.boxes.slice()) {
        if (b.role !== 'route' || b.sec < 4 || b.node === undefined || b === this.head) continue;
        const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, hx = (b.x1 - b.x0) / 2, hz = (b.z1 - b.z0) / 2;
        // (the Last Pier: dark piles down into nothing under every deck, braced across, the deck's edges lit gold)
        if (b.sec === 6) {
          const d = r.range(9, 16);
          for (const s of [-1, 1]) put(cx + s * hx * 0.6 - 0.25, cx + s * hx * 0.6 + 0.25, b.y0 - d, b.y0, cz - 0.25, cz + 0.25, 'post', 'plate', 6);
          put(cx - hx * 0.6, cx + hx * 0.6, b.y0 - d * 0.45, b.y0 - d * 0.45 + 0.3, cz - 0.15, cz + 0.15, 'beam', 'plate', 6);
          put(b.x0 - 0.06, b.x1 + 0.06, b.y1 - 0.2, b.y1, b.z0 - 0.06, b.z1 + 0.06, 'plate', 'lit', 6);
          continue;
        }
        const d = r.range(0.75, 2.5);
        put(cx - hx * r.range(0.3, 0.8), cx + hx * r.range(0.3, 0.8), b.y0 - d, b.y0, cz - hz * r.range(0.3, 0.8), cz + hz * r.range(0.3, 0.8), 'plate', r.pick(['iron', 'oxide', 'plate']), b.sec);
      }
      // railings on the stair and gallery (hands only)
      for (const b of this.boxes.slice()) {
        if (b.role !== 'route' || b.sec > 2 || b.k === undefined || b.a1 - b.a0 < 1.4) continue;
        this.c = { k: b.k }; this.sec = { i: b.sec };
        const l = b.lat + b.w / 2 - 0.05;
        for (let a = b.a0 + 0.2; a < b.a1 - 0.1; a += 1.2) { const R = this.rect(a - 0.03, a + 0.03, l - 0.03, l + 0.03); put(R.x0, R.x1, b.y1, b.y1 + 1.05, R.z0, R.z1, 'bar', 'iron', b.sec); }
        const R = this.rect(b.a0 + 0.1, b.a1 - 0.1, l - 0.03, l + 0.03);
        put(R.x0, R.x1, b.y1 + 1.0, b.y1 + 1.06, R.z0, R.z1, 'bar', 'iron', b.sec);
      }
      // the tended lamp on the pier head, on its post
      const H = this.head, hx = (H.x0 + H.x1) / 2, hz = (H.z0 + H.z1) / 2;
      this.wbox(hx - 0.1, hx + 0.1, H.y1, H.y1 + 2.4, hz - 0.1, hz + 0.1, 'post', 'iron', 'body');
      // (its lantern: a glass house on the post, a cap of iron over it)
      this.wbox(hx - 0.35, hx + 0.35, H.y1 + 2.05, H.y1 + 2.75, hz - 0.35, hz + 0.35, 'plate', 'glass', 'body');
      this.wbox(hx - 0.45, hx + 0.45, H.y1 + 2.75, H.y1 + 2.95, hz - 0.45, hz + 0.45, 'plate', 'iron', 'body');
      this.props = [{ type: 'beacon', x: hx, y: H.y1 + 2.4, z: hz, s: 0.8, h: 60, settle: false }, { type: 'lamp', x: hx, y: H.y1 + 2.4, z: hz, s: 3.2, light: 'tended', decorHigh: true, settle: false }];
    }

    // whether a miss off a move lands on the way below, within 6 m
    caught(e) {
      this.c = { k: e.k };
      const R = this.rect(e.at, e.at + e.gap, e.lat - 0.5, e.lat + 0.5), y = Math.min(e.y0, e.y1);
      return this.boxes.some((b) => b.node !== undefined && b.node !== e.a && b.node !== e.b && b.y1 < y - 0.4 && b.y1 > y - 6 && b.x1 > R.x0 && b.x0 < R.x1 && b.z1 > R.z0 && b.z0 < R.z1);
    }

    // where nothing but the way may stand: headroom over every platform, and the air every move crosses
    keeps(pad) {
      const out = [], p = pad === undefined ? 0.2 : pad;
      for (const n of this.nodes) {
        const b = n.box;
        if (n.id === 0) continue;
        out.push({ x0: b.x0 + p, x1: b.x1 - p, z0: b.z0 + p, z1: b.z1 - p, y0: b.y1 + 0.02, y1: b.y1 + (b.role === 'net' ? 2 : HEAD), n: n.id });
      }
      for (const e of this.edges) {
        if (e.at === undefined || e.back) continue;
        this.c = { k: e.k };
        const l0 = e.lat - (e.w || 2.5) / 2 + p, l1 = e.lat + (e.w || 2.5) / 2 - p, lo = Math.min(e.y0, e.y1) - (GAP[e.v] ? 1.5 : 0) + 0.02;
        out.push(Object.assign(this.rect(e.at - (GAP[e.v] ? 0.5 : 2), e.at, l0, l1), { y0: e.y0 + 0.02, y1: Math.max(e.y0, e.y1) + HEAD, e: e.id }));
        out.push(Object.assign(this.rect(e.at, e.at + (e.gap || 0) + 0.5, l0, l1), { y0: lo, y1: Math.max(e.y0, e.y1) + HEAD, e: e.id }));
      }
      return out;
    }

    // the way stands clear of itself: nothing of the way within a body's headroom over any platform but what the move
    // there is made on, and nothing in the air a move crosses
    check() {
      const keep = this.keeps(), P = this.problems, N = this.nodes;
      for (const e of this.edges) if (GAP[e.v] && !e.crux && !e.net && !this.caught(e)) P.push('nothing under edge ' + e.id);
      for (const k of keep) {
        for (const b of this.boxes) {
          if (b.thin || b.node === undefined || !hit(b, k)) continue;
          if (k.n !== undefined && (b.node === k.n || (N[k.n].box.near && N[k.n].box.near.includes(b.node)))) continue;
          if (k.e !== undefined) { const e = this.edges[k.e]; if (b.node === e.a || b.node === e.b) continue; }
          // (a landing block rises in front of the platform it is caught from)
          if (k.n !== undefined && this.edges.some((e) => e.a === k.n && b.node === e.b)) continue;
          P.push((k.n !== undefined ? 'node ' + k.n : 'edge ' + k.e) + ' blocked by ' + b.role + ' at ' + b.y0.toFixed(1));
          break;
        }
        if (P.length > 8) break;
      }
      if (!this.head) P.push('no pier');
    }

    // a section as a zone for zcheck: its boxes (with what holds and what sheds a body), its way in and out, its cruxes
    zone(i) {
      const S = this.secs[i], es = this.edges.filter((e) => e.sec === i && !e.back && e.v !== 'miss' && e.a !== 0), top = (b) => [(b.x0 + b.x1) / 2, b.y1, (b.z0 + b.z1) / 2];
      const first = this.nodes[es[0].a].box, last = this.nodes[es[es.length - 1].b].box, lo = Math.min(first.y1, S.y0) - 8, hi = Math.max(last.y1, S.y1) + 6;
      const extras = this.boxes.filter((b) => b.y1 > lo && b.y0 < hi && b.role !== 'steps').map((b) => ({ x0: b.x0, y0: Math.max(b.y0, lo), z0: b.z0, x1: b.x1, y1: Math.min(b.y1, hi), z1: b.z1, kind: b.thin ? 'bar' : 'wall', thin: b.thin, sides: b.sides, slab: b.slab }));
      const crux = this.edges.filter((e) => e.sec === i && e.crux).map((e) => {
        const B = this.nodes[e.b].box, holds = (e.bars || e.rungs || []).map((h) => [h.x0, h.y0, h.z0, h.x1, h.y1, h.z1]);
        if (e.rungs) holds.push([B.x0, B.y1 - 0.3, B.z0, B.x1, B.y1 + 0.1, B.z1]);
        return { verb: e.v, from: top(this.nodes[e.a].box), to: top(B), holds };
      });
      return { boxes: [], extras, water: null, ports: { in: top(first), outs: [top(last)] }, crux, tags: [...new Set(es.filter((e) => !e.lane && e.band).map((e) => e.v))] };
    }
    // each section connected from its way in to its way out, and no way round any of its cruxes (zcheck Z1, Z3)
    verify() {
      if (!PA.ZCheck) return;
      for (let i = 0; i < this.secs.length; i++) for (const f of PA.ZCheck.check(this.zone(i), { only: ['Z1', 'Z3'] }).failures) this.problems.push(this.secs[i].id + ' ' + f);
    }

    // ------------------------------------------------------------------ streaming: boxes in 24 m slices of height
    chunkOf(y) { return Math.floor((y - this.y) / CHUNK); }
    // the boxes cut at the seams between slices, each slice's own
    slices() {
      if (this._slices) return this._slices;
      const out = new Map();
      for (const b of this.boxes) {
        const k0 = this.chunkOf(b.y0 + 1e-6), k1 = this.chunkOf(b.y1 - 1e-6);
        for (let k = k0; k <= k1; k++) {
          const y0 = Math.max(b.y0, this.y + k * CHUNK), y1 = Math.min(b.y1, this.y + (k + 1) * CHUNK);
          if (y1 - y0 < 1e-4) continue;
          if (!out.has(k)) out.set(k, []);
          out.get(k).push(y0 === b.y0 && y1 === b.y1 ? b : Object.assign({}, b, { y0, y1 }));
        }
      }
      return (this._slices = out);
    }
    get bounds() {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const b of this.boxes) { x0 = Math.min(x0, b.x0); x1 = Math.max(x1, b.x1); z0 = Math.min(z0, b.z0); z1 = Math.max(z1, b.z1); }
      return { x0, x1, z0, z1, y0: this.y - 18, y1: this.top + 6 };
    }
    // a section's height above which it shows clear from afar (from the cloud's top up, below that in haze): the ordinary
    // floors from the break-through, the floating ones as the climber comes up to them
    revealAt(i, lid) {
      const Y = this.y;
      return i < 4 ? lid : [Y - 30, Y + 26, Y + 80][i - 4];
    }
  }

  // the tower as it is streamed: the slices within ±30 m of the climber's height stand in the world
  class TowerStreamer {
    constructor(region) {
      const T = region.T;
      this.R = region;
      this.tower = Tower.of(T);
      this.gate = this.tower.gate; this.foot = this.tower.foot;
      this.lid = T.cloud ? T.cloud.hi : -1e9;
      this.slices = this.tower.slices();
      this.chunks = new Map();
      this.lo = 1e9; this.hi = -1e9;
      this.place = ((T.era === 'R' || T.era === 'S') && PA.PLACES['h_' + T.era + '_tower']) || PA.PLACES.h_tower || PA.PLACES[T.summitPlace || 'summit'];
    }
    wanted(x, y, z) {
      const B = this.tower.bounds, out = [];
      if (x < B.x0 - 40 || x > B.x1 + 40 || z < B.z0 - 40 || z > B.z1 + 40) return out;
      for (const k of this.slices.keys()) { const lo = this.tower.y + k * CHUNK, hi = lo + CHUNK; if (hi > y - 30 && lo < y + 30) out.push(k); }
      return out.sort((a, b) => Math.abs(this.tower.y + (a + 0.5) * CHUNK - y) - Math.abs(this.tower.y + (b + 0.5) * CHUNK - y));
    }
    pending(x, y, z) { return this.wanted(x, y, z).some((k) => !this.chunks.has(k)); }
    // keep the slices around (x, y, z) standing: drop what is out of reach, add one slice at a time for up to ms
    update(x, y, z, ms) {
      const now = () => (root.performance ? root.performance.now() : Date.now()), t0 = now(), want = this.wanted(x, y, z);
      for (const [k, c] of [...this.chunks]) if (!want.includes(k)) this.drop(k, c);
      let done = true;
      for (const k of want) {
        if (this.chunks.has(k)) continue;
        if (now() - t0 > ms) { done = false; break; }
        this.install(k);
      }
      // (the band of heights standing as boxes, for the far tower to leave out)
      const ks = [...this.chunks.keys()];
      this.lo = ks.length ? this.tower.y + Math.min(...ks) * CHUNK : 1e9;
      this.hi = ks.length ? this.tower.y + (Math.max(...ks) + 1) * CHUNK : -1e9;
      return done;
    }
    // whether (x, y, z) is on the tower: over its foot, within its reach
    contains(x, y, z) { const B = this.tower.bounds; return y > this.tower.y - 1 && x > B.x0 && x < B.x1 && z > B.z0 && z < B.z1; }
    install(k) {
      const W = this.R.world, T = this.tower, lo = T.y + k * CHUNK, B = T.bounds;
      const c = {
        key: 'tower' + k, tower: k, place: this.place, seed: PA.hashInt(this.R.seed, 0x7077 + k), world: W, alive: true, dirty: false,
        boxes: [], props: [], pieces: [], lanterns: [], hints: [], gates: [], lamp: null,
        bounds: { x0: B.x0, x1: B.x1, z0: B.z0, z1: B.z1, y0: lo, y1: lo + CHUNK }, origin: { x: T.x, y: lo, z: T.z },
      };
      for (const s of this.slices.get(k)) {
        const b = W.add(s.x0, s.y0, s.z0, s.x1, s.y1, s.z1, { kind: s.kind, mat: s.mat, thin: s.thin, tower: true, role: s.role, sides: s.sides, slab: s.slab });
        b.chunk = c; c.boxes.push(b);
      }
      for (const p of T.props) if (p.y >= lo && p.y < lo + CHUNK) c.props.push(p);
      W.addLedges(c.boxes);
      W.reledge(this.seam(c).filter((b) => b.chunk !== c));
      this.chunks.set(k, c);
      this.R.chunks.push(c); this.R.log.push({ raised: c });
    }
    // boxes either side of a slice's floor and ceiling, whose ledges change as it comes and goes
    seam(c) {
      const W = this.R.world, B = c.bounds, out = [];
      for (const y of [B.y0, B.y1]) for (const b of W.query(B.x0, y - 0.3, B.z0, B.x1, y + 0.3, B.z1, [])) out.push(b);
      return out;
    }
    drop(k, c) {
      const W = this.R.world;
      c.alive = false;
      W.removeBoxes(c.boxes);
      W.reledge(this.seam(c));
      W.compact();
      this.chunks.delete(k);
      this.R.chunks = this.R.chunks.filter((x) => x !== c);
      this.R.log.push({ dropped: c });
    }
    // what is drawn far off, by section: big boxes only; and how hazed each section is until it shows clear
    far() {
      const out = [];
      for (let sec = 0; sec < SECTIONS.length; sec++) out.push({ sec, haze: [0, 0, 0, 0, 0.45, 0.6, 0.35][sec], boxes: this.tower.boxes.filter((b) => b.sec === sec && !b.thin && b.role !== 'steps' && Math.min(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0) >= 0.2) });
      return out;
    }
    // whether a far section shows to an eye at height y, and clear (else in haze): nothing from under the cloud
    shown(sec, y) { return y >= this.lid ? (y >= this.tower.revealAt(sec, this.lid) ? 'clear' : 'haze') : null; }
  }

  // the Iron colours of what the tower is made of (§10)
  Tower.COLORS = { brick: 0x9b5b46, soot: 0x4a3a33, plate: 0x2d2e31, oxide: 0x7d4535, yellow: 0xb39a55, iron: 0x3b3936, bronze: 0x6f917a, strake: 0x6e3330, glass: 0xe4e8f2, stone: 0x7c7a74, lit: 0xf0c868 };
  Tower.COLORS_R = Object.assign({}, Tower.COLORS, { brick: 0x8e6452, soot: 0x4e4a40, plate: 0x5a3b2c, oxide: 0x8a4a2e, yellow: 0x9a7a4a, iron: 0x4a3a30, bronze: 0x5f8a74, glass: 0x2a3034, stone: 0x86827a });
  Tower.COLORS_S = Object.assign({}, Tower.COLORS, { brick: 0xcfc6b2, soot: 0x8a8476, plate: 0x4e4236, oxide: 0x8a4a32, yellow: 0xb0925e, iron: 0x4a3e32, bronze: 0xa07a3c, strake: 0x6e3a30, glass: 0xffd890, stone: 0xa49e90 });
  Tower.colors = (era) => (era === 'R' ? Tower.COLORS_R : era === 'S' ? Tower.COLORS_S : Tower.COLORS);
  Tower.BANDS = BANDS; Tower.SECTIONS = SECTIONS; Tower.CHUNK = CHUNK; Tower.GRIP = GRIP; Tower.PITCH = PITCH; Tower.DIRS = DIRS;
  // the tower of a terrain, grown once (the high zones' foot and the streamer share it)
  Tower.of = (T) => T._tower || (T._tower = new Tower(PA.hashInt(T.seed, 0x7077), T.towerAt || T.summit, (x, z) => T.height(x, z), T.era));
  PA.Tower = Tower;
  PA.TowerStreamer = TowerStreamer;
})(typeof globalThis !== 'undefined' ? globalThis : this);
