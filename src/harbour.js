// harbour.js — the Haar's way in from the sea: the shoals and the town. Pure.
//
// The climb starts on the head of a pier out at sea. Between it and the shore lie the shoals: rotten jetties on posts,
// rocks standing out of the water a jump apart, a sea stack to catch the lip of, a breakwater with walls across it to
// vault, and two gaps too wide to jump where a broken jetty runs along a sea wall, to be crossed running along the
// wall. All of it is in a line straight in from the pier, with the water under every gap.
// On the shore stands a fishing town, Saltgrave, against the first cliff. The cliff is too tall and sheer to climb
// from the street; the way up is over the houses: catch a roof's edge, climb a wall by its window sills, leap from roof
// to roof, until a tower stands against the cliff with its top at the lip and a path from it onto the hill. Or walk
// round the shore a long way, to where scree has fallen against the cliff in a ramp.
//
// Everything is drawn as ruins are (ruins.js): boxes of cells, cut stone, the island's own rock or air, with wood (decks,
// posts) as boxes of their own. Each piece is handed to the site it stands in.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp } = PA;
  const Ruins = PA.Ruins, Draft = Ruins.Draft, ROCK = Ruins.ROCK, AIR = Ruins.AIR, STONE = Ruins.STONE;
  const XZ = 0.5, YL = 0.25, SITE = 24, LADDER = 0.7;
  const snap = (v) => Math.round(v / XZ) * XZ, qz = (v) => Math.floor(v / YL + 1e-6) * YL, qu = (v) => Math.ceil(v / YL - 1e-6) * YL;
  // what each move asks: how far apart, and how much higher the next top is
  const MOVE = {
    hop: { gap: [1.5, 2.5], rise: [-0.5, 0.5] },
    drop: { gap: [1.5, 2.5], rise: [-1.25, -0.5] },
    catch: { gap: [0.5, 0.75], rise: [1.5, 1.75] },
    climb: { gap: [0, 0], rise: [2.5, 3.5] },
  };

  // the ground of the way in: s in from the quay's face (along a, a line of the grid), t across it
  class Frame {
    constructor(T, x, z, a) { this.T = T; this.x = x; this.z = z; this.a = a; this.b = [-a[1], a[0]]; this.memo = new Map(); }
    at(s, t) { return [this.x + this.a[0] * s + this.b[0] * t, this.z + this.a[1] * s + this.b[1] * t]; }
    s(x, z) { return (x - this.x) * this.a[0] + (z - this.z) * this.a[1]; }
    t(x, z) { return (x - this.x) * this.b[0] + (z - this.z) * this.b[1]; }
    // the ground (under any boulder) at (s, t)
    g(s, t) {
      const k = Math.round(s * 4) * 65536 + Math.round(t * 4);
      let h = this.memo.get(k);
      if (h === undefined) {
        const [x, z] = this.at(s, t), T = this.T, was = T._inBlk;
        T._inBlk = true; h = T.height(x, z); T._inBlk = was;
        this.memo.set(k, h);
      }
      return h;
    }
    span(s0, s1, t0, t1) {
      let lo = 1e9, hi = -1e9;
      for (let s = s0 + XZ / 2; s < s1; s += XZ) for (let t = t0 + XZ / 2; t < t1; t += XZ) { const h = this.g(s, t); if (h < lo) lo = h; if (h > hi) hi = h; }
      return [lo, hi];
    }
    rect(s0, s1, t0, t1) {
      const [x0, z0] = this.at(s0, t0), [x1, z1] = this.at(s1, t1);
      return { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) };
    }
  }

  // one piece being drawn on a frame
  class Piece {
    constructor(H, kind, s, t, seed) {
      const [x, z] = H.F.at(s, t);
      this.H = H; this.F = H.F; this.D = new Draft(H.T, seed, snap(x), snap(z)); this.D.kind = kind; this.r = this.D.r;
    }
    put(s0, s1, t0, t1, y0, y1, v) {
      if (s1 <= s0 || t1 <= t0 || y1 <= y0) return;
      const b = this.F.rect(s0, s1, t0, t1);
      this.D.put(b.x0, b.x1, y0, y1, b.z0, b.z1, v, false);
    }
    stone(s0, s1, t0, t1, y0, y1) { this.put(s0, s1, t0, t1, y0, y1, STONE + this.D.tone); }
    rock(s0, s1, t0, t1, y0, y1) { this.put(s0, s1, t0, t1, y0, y1, ROCK); }
    air(s0, s1, t0, t1, y0, y1) { this.put(s0, s1, t0, t1, y0, y1, AIR); }
    // wood: a box of its own, not cells
    wood(s0, s1, t0, t1, y0, y1, kind) {
      const b = this.F.rect(s0, s1, t0, t1);
      this.D.extras.push({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, y0, y1, kind: kind || 'beam', thin: false });
    }
    // an iron ladder out of the sea up a face: on the face at a = s or t (axis), the sea toward dir, across at c; rungs
    // a stride apart down from the lip into the water, held off the face on two rails
    ladder(axis, a, dir, c, top) {
      const o0 = a + dir * 0.02, o1 = a + dir * 0.12, A = Math.min(o0, o1), B = Math.max(o0, o1);
      const bar = (c0, c1, y0, y1) => { const b = axis === 's' ? this.F.rect(A, B, c0, c1) : this.F.rect(c0, c1, A, B); this.D.bar(b.x0, b.x1, y0, y1, b.z0, b.z1, 'rung'); };
      let y = top - LADDER;
      for (; y >= -0.45; y -= LADDER) bar(c - 0.25, c + 0.25, y - 0.06, y);
      for (const k of [-1, 1]) bar(k < 0 ? c - 0.3 : c + 0.25, k < 0 ? c - 0.25 : c + 0.3, y - 0.5, top - 0.6);
    }
    lamp(s, t, y, h) {
      const [x, z] = this.F.at(s, t);
      this.D.props.push({ type: 'bits', x, y, z, settle: false, parts: [{ k: 'pole', a: [0, 0, 0], b: [0, h, 0], r: 0.05, m: 'wood' }, { k: 'pole', a: [0, h - 0.05, 0], b: [0.35 * this.F.b[0], h - 0.05, 0.35 * this.F.b[1]], r: 0.03, m: 'wood' }] });
      this.D.props.push({ type: 'lamp', x: x + 0.35 * this.F.b[0], y: y + h - 0.45, z: z + 0.35 * this.F.b[1], chain: 0.3, s: 2.4 });
    }
    finish(info) { const R = this.D.finish(); if (R) { R.harbour = info || { kind: this.D.kind }; this.H.pieces.push(R); } return R; }
  }

  class Harbour {
    constructor(T) {
      this.T = T;
      const sh = T.shore;
      this.F = new Frame(T, sh.x, sh.z, sh.a);
      this.r = new PA.RNG(PA.hashInt(T.seed, 0x4a7b));
      this.pieces = []; this.areas = []; this.path = []; this.ramps = [];
      this.seq = 0;
      this.shoals();
      this.town();
      this.scree();
      if (PA.KitIron && PA.KitIron.showing) PA.KitIron.show(this);
      this.bySite = new Map();
      for (const R of this.pieces) {
        const b = R.box, key = Math.floor((b.x0 + b.x1) / 2 / SITE) + ',' + Math.floor((b.z0 + b.z1) / 2 / SITE);
        if (!this.bySite.has(key)) this.bySite.set(key, []);
        this.bySite.get(key).push(R);
      }
    }
    piece(kind, s, t) { return new Piece(this, kind, s, t, PA.hashInt(this.T.seed, 0x51a7 + this.seq++)); }
    at(si, sj) { return this.bySite.get(si + ',' + sj) || []; }
    area(s0, s1, t0, t1, F) { this.areas.push((F || this.F).rect(s0, s1, t0, t1)); }
    covers(x, z, m) { for (const a of this.areas) if (x > a.x0 - m && x < a.x1 + m && z > a.z0 - m && z < a.z1 + m) return true; return false; }
    overlaps(b, m) { for (const a of this.areas) if (b.x0 < a.x1 + m && a.x0 < b.x1 + m && b.z0 < a.z1 + m && a.z0 < b.z1 + m) return true; return false; }
    // out on the water, off the shore the town stands on
    offshore(x, z) { const s = this.F.s(x, z), t = this.F.t(x, z); return s < -1.5 && Math.abs(t) < 60; }

    // ------------------------------------------------------------ the shoals
    // A line of tops from the pier head in to the quay, each a move from the last: { kind, s0, s1, t0, t1, top }.
    shoals() {
      const r = this.r, F = this.F, path = this.path, floor = (s0, s1, t0, t1) => Math.min(-1, F.span(s0, s1, t0, t1)[0] - 1);
      let s = -118, t = 0, top = 2.5;
      const add = (kind, len, w, y, more) => { const e = Object.assign({ kind, s0: s, s1: s + len, t0: snap(t - w / 2), t1: snap(t - w / 2) + w, top: y }, more); path.push(e); s += len; top = y; return e; };
      const gap = (g) => { s += g; };
      // the pier head, a lamp at its end, and the jetty in from it
      const head = add('deck', 5, 5, 2.5);
      this.start = Object.assign({ y: 2.5 }, (() => { const [x, z] = F.at(head.s0 + 1.5, 0); return { x, z }; })());
      add('deck', snap(r.range(9, 13)), 2, 2.5);
      // a run of rocks, a jump apart
      for (let i = 0, n = r.int(3, 4); i < n; i++) {
        const m = i === 0 ? 'hop' : r.pick(['hop', 'hop', 'drop']), mv = MOVE[m];
        gap(snap(r.range(mv.gap[0], mv.gap[1])));
        t = snap(clamp(t + r.range(-1.5, 1.5), -6, 6));
        add('rock', snap(r.range(2.5, 3.5)), snap(r.range(2.5, 3.5)), qz(clamp(top + r.range(mv.rise[0], mv.rise[1]), 2, 4)));
      }
      // a broken jetty along a sea wall: too far to jump, so run along the wall
      gap(snap(r.range(1.5, 2)));
      this.wallrun(add, gap, () => top, (v) => { t = v; }, () => t, 'stone');
      // a sea stack whose lip is to be caught, and a rock down from it
      gap(snap(r.range(2, 2.5)));
      add('rock', 3, 3, qz(top));
      gap(0.5);
      add('stack', 3, 3, qz(top + r.range(1.5, 1.75)));
      gap(snap(r.range(1.5, 2)));
      add('rock', 3, 3.5, qz(top - r.range(0.75, 1.25)));
      // the breakwater: walls across it to vault
      gap(snap(r.range(1.5, 2)));
      const bw = add('breakwater', snap(r.range(13, 16)), 3, qz(top), { walls: [] });
      for (let w = bw.s0 + 3.5; w < bw.s1 - 2.5; w += snap(r.range(3.5, 4.5))) bw.walls.push({ s: snap(w), h: r.pick([0.75, 1, 1]) });
      // a second wall to run along, and the last jetty to the quay
      gap(snap(r.range(1.5, 2)));
      this.wallrun(add, gap, () => top, (v) => { t = v; }, () => t, 'rock');
      gap(snap(r.range(1.5, 2)));
      if (s < -12) add('deck', -4 - s, 2.5, 2.25);
      else s = -4;
      path.push({ kind: 'quay', s0: -4, s1: 2, t0: -14, t1: 14, top: 2.25 });
      // (if the line in came out too long, everything slides out to sea)
      this.area(-130, 0, -18, 18);

      // a way out of the sea a few strokes from anywhere along the line: ladders up the sides of everything on it
      for (const e of path) this.ladders(e);
      // build them
      for (const e of path) {
        const P = this.piece(e.kind, (e.s0 + e.s1) / 2, (e.t0 + e.t1) / 2), fl = floor(e.s0 - 2, e.s1 + 2, e.t0 - 2, e.t1 + 2);
        if (e.kind === 'deck') this.deck(P, e, fl);
        else if (e.kind === 'rock' || e.kind === 'stack') this.stack(P, e, fl, e.kind === 'stack');
        else if (e.kind === 'breakwater') {
          P.stone(e.s0, e.s1, e.t0, e.t1, fl, e.top);
          for (const w of e.walls) P.stone(w.s, w.s + 0.5, e.t0, e.t1, e.top, e.top + w.h);
          P.lamp(e.s0 + 1, e.t0 + 0.25, e.top, 2.4);
        } else if (e.kind === 'quay') {
          P.stone(e.s0, e.s1, e.t0, e.t1, fl, e.top);
          for (const tt of [e.t0 + 1, e.t1 - 1.5]) P.lamp(e.s0 + 0.5, tt, e.top, 2.6);
          // bollards
          for (let tt = e.t0 + 2; tt < e.t1 - 1; tt += 4) if (Math.abs(tt) > 2) P.stone(e.s0 + 0.5, e.s0 + 1, tt, tt + 0.5, e.top, e.top + 0.5);
        } else if (e.kind === 'run') this.runway(P, e, fl);
        for (const L of e.ladders) P.ladder(L.axis, L.a, L.dir, L.c, e.top);
        P.finish({ kind: e.kind, path: e });
      }
      // a lighthouse on a rock off to one side, its lamp lit
      const side = r.sign(), ls = -100 + r.range(-6, 6), lt = side * snap(r.range(16, 22)), P = this.piece('lighthouse', ls, lt);
      const lf = floor(ls - 5, ls + 5, lt - 5, lt + 5);
      this.stack(P, { s0: ls - 3, s1: ls + 3, t0: lt - 3, t1: lt + 3, top: 2 }, lf, false);
      for (let y = 2; y < 15; y += 0.25) {
        const w = 2 - (y - 2) * 0.04;
        P.stone(snap(ls - w), snap(ls + w), snap(lt - w), snap(lt + w), y, y + 0.25);
      }
      P.air(ls - 1, ls + 1, lt - 1, lt + 1, 14, 15);
      const [lx, lz] = this.F.at(ls, lt);
      P.D.props.push({ type: 'beacon', x: lx, y: 14.5, z: lz, s: 1.3, h: 20 });
      P.finish();
      this.area(ls - 5, ls + 5, lt - 5, lt + 5);
    }

    // where the ladders out of the sea go up a top on the line: both sides (not a sea wall's), a few metres apart and
    // clear of the walls across the breakwater; and up the quay's face either side of the jetty
    ladders(e) {
      const out = [], mid = (e.s0 + e.s1) / 2;
      if (e.kind === 'quay') {
        const dk = this.path[this.path.length - 2];
        for (const t of [-10, -6, -2.75, 2.75, 6, 10]) if (!(dk && dk.kind === 'deck' && dk.s1 > e.s0 - 0.5 && t > dk.t0 - 1 && t < dk.t1 + 1)) out.push({ axis: 's', a: e.s0, dir: -1, c: t });
      } else {
        const len = e.s1 - e.s0, n = len < 4.5 ? 1 : Math.ceil((len - 1.5) / 5) + 1, at = [];
        for (let i = 0; i < n; i++) at.push(n === 1 ? mid : snap(e.s0 + 0.75 + ((len - 1.5) * i) / (n - 1)));
        for (let c of at) {
          for (const w of e.walls || []) if (c > w.s - 0.6 && c < w.s + 1.1) c = c < w.s + 0.25 ? w.s - 0.75 : w.s + 1.25;
          c = clamp(c, e.s0 + 0.5, e.s1 - 0.5);
          for (const dir of [-1, 1]) if (!(e.kind === 'run' && dir === e.side)) out.push({ axis: 't', a: dir < 0 ? e.t0 : e.t1, dir, c });
        }
      }
      // (only where there is sea to swim in at its foot)
      e.ladders = out.filter((L) => (L.axis === 's' ? this.F.g(L.a + L.dir, L.c) : this.F.g(L.c, L.a + L.dir)) < -0.5);
    }

    // A gap too wide to jump, with a wall along one side of it to run along: the top before it level beside the wall for
    // four and a half metres, the wall from four metres before the gap to three past it, and the top after it level
    // with the one before.
    wallrun(add, gap, top, setT, getT, mat) {
      const r = this.r, side = r.sign(), w = snap(r.range(4.5, 5)), y = qz(top()), t = snap(clamp(getT() + r.range(-1, 1), -5, 5));
      setT(t);
      // the wall's inner face at tw: the tops run up to it, a body runs a hand's width off it
      const width = 2.5, tw = t + side * (width / 2);
      const a = add('run', 6, width, y, { side, tw, wall: true, mat });
      gap(w);
      const b = add('run', snap(r.range(5.5, 7)), width, y, { side, tw, landing: true, mat });
      a.gap = w; a.next = b; b.prev = a;
      a.wallS0 = a.s1 - 4; a.wallS1 = b.s0 + 3; a.wallTop = y + r.pick([2.5, 2.75, 3]);
    }
    runway(P, e, fl) {
      // a deck of wood on posts; the wall beside it, of stone or of the rock
      this.deck(P, e, fl, e.wall ? 'broken' : e.landing ? 'start' : '');
      if (e.wall) {
        const out = e.side, t0 = out > 0 ? e.tw : e.tw - 1, t1 = out > 0 ? e.tw + 1 : e.tw;
        // (the far side and the ends ragged; the face run along straight)
        for (let s = e.wallS0; s < e.wallS1 - 1e-6; s += XZ) {
          const end = Math.min(s - e.wallS0, e.wallS1 - s - XZ), lo = Math.min(-1, this.F.g(s, (t0 + t1) / 2) - 1);
          const h = e.wallTop - (end < 1 ? (1 - end) * 0.75 : 0) + (P.r.chance(0.3) ? 0.25 : 0);
          const thick = 1 + 0.5 * (P.r.next() < 0.4 ? 1 : 0);
          const a = out > 0 ? t0 : t1 - thick, b = out > 0 ? t0 + thick : t1;
          if (e.mat === 'rock') P.rock(s, s + XZ, a, b, lo, qz(h)); else P.stone(s, s + XZ, a, b, lo, qz(h));
        }
      }
    }
    // a deck of planks on posts down to the sea floor (how: 'broken' leaves posts standing on past its end)
    deck(P, e, fl, how) {
      const y = e.top;
      for (let s = e.s0; s < e.s1 - 1e-6; s += 1) P.wood(s, Math.min(s + 1, e.s1), e.t0, e.t1, y - 0.2, y);
      // two stringers under the planks, posts under them every two metres
      for (const tt of [e.t0 + 0.15, e.t1 - 0.4]) P.wood(e.s0, e.s1, tt, tt + 0.25, y - 0.45, y - 0.2);
      for (let s = e.s0 + 0.2; s < e.s1; s += 2) for (const tt of [e.t0 + 0.15, e.t1 - 0.4]) P.wood(s, s + 0.25, tt, tt + 0.25, fl + 0.5, y - 0.45, 'post');
      if (how === 'broken') for (let s = e.s1 + 1.2; s < e.s1 + 3; s += 1.7) P.wood(s, s + 0.25, e.t0 + 0.15, e.t0 + 0.4, fl + 0.5, y - 1.3 - P.r.range(0, 0.8), 'post');
      if (e.kind === 'deck' && e.s1 - e.s0 >= 5 && P.r.chance(0.7)) P.lamp(e.s1 - 0.6, e.t0 + 0.2, y, 2.4);
    }
    // a rock standing out of the sea, its top flat for landing on, its sides flaring out into the water below
    stack(P, e, fl, sheer) {
      const W = P.r, wob = new Map(), k = (i, j) => { const key = i * 977 + j; if (!wob.has(key)) wob.set(key, W.next()); return wob.get(key); };
      for (let s = e.s0 - 2; s < e.s1 + 2 - 1e-6; s += XZ) for (let t = e.t0 - 2; t < e.t1 + 2 - 1e-6; t += XZ) {
        const sc = s + XZ / 2, tc = t + XZ / 2, d = Math.max(e.s0 - sc, sc - e.s1, e.t0 - tc, tc - e.t1, 0);
        let h = e.top;
        if (d > 0) h = e.top - (sheer ? 2.5 : 1) - d * 2.2 + 1.2 * k(Math.floor(sc * 2), Math.floor(tc * 2));
        // (nothing of it in front of a ladder, under the water a swimmer floats in)
        if (d > 0 && e.ladders && e.ladders.some((L) => Math.abs(sc - L.c) < 0.75 && (L.dir < 0 ? tc < e.t0 : tc > e.t1))) h = Math.min(h, -2);
        if (h > fl + 0.5) P.rock(s, s + XZ, t, t + XZ, fl, qz(h));
      }
    }

    // ------------------------------------------------------------ the town
    town() {
      const F = this.F, r = this.r, T = this.T;
      // where the cliff stands at t: its foot (s) and its lip (the top of the bench behind it)
      const cliff = (t) => {
        let s = 4;
        for (; s < 140; s += XZ) if (F.g(s + XZ, t) - F.g(s, t) > 3) break;
        let lip = -1e9;
        for (let d = 1; d <= 4; d += 0.5) lip = Math.max(lip, F.g(s + d, t));
        return { s: s + XZ, foot: F.g(s, t), lip };
      };
      // the tower: against the cliff, its top level with the lip, with a way from it onto the hill
      const tc = snap(r.range(-5, 5)), C = cliff(tc);
      let sF = C.s;
      for (const dt of [-2, -1, 1, 2]) sF = Math.min(sF, cliff(tc + dt).s);
      const lip = qz(Math.max(C.lip, ...[-1.5, 1.5].map((d) => cliff(tc + d).lip)));
      const tower = { s0: sF - 4, s1: sF + 0.5, t0: tc - 2, t1: tc + 2, top: lip };
      this.cliffAt = cliff; this.lip = lip; this.sF = sF;
      // the way up from the quay: houses in a line, each a move from the last, the last a climb from the tower's foot
      const quay = this.path[this.path.length - 1], plan = this.plan(quay, tower);
      const houses = plan || this.fallback(quay, tower);
      for (const h of houses) this.house(h, true);
      // the tower and the path off it
      const P = this.piece('tower', (tower.s0 + tower.s1) / 2, tc), tlo = F.span(tower.s0, tower.s1, tower.t0, tower.t1)[0] - 1;
      P.stone(tower.s0, tower.s1, tower.t0, tower.t1, tlo, lip);
      this.windows(P, tower, 's0', houses.length ? houses[houses.length - 1].top : tlo + 1, lip);
      P.stone(tower.s0, sF + 4.5, tc - 1.5, tc + 1.5, lip - 1.5, lip);
      P.air(tower.s0, sF + 4.5, tc - 1.5, tc + 1.5, lip, lip + 3.5);
      P.lamp(tower.s0 + 0.3, tower.t1 - 0.3, lip, 2.2);
      P.finish({ kind: 'tower', path: tower });
      this.tower = tower; this.houses = houses;
      // and the rest of the town round them: lanes of houses up the slope, gabled, smoking
      this.fill(houses, tower);
      this.area(-4, sF + 5, -34, 34);
    }

    // Lays out the houses between the quay and the tower: a list of { s0, s1, t0, t1, top, move } (move: how the house is
    // reached from the one before), or null if none of the tries fits. The rises add up to the tower's height, and the
    // lengths to the room there is; every roof stands at least two and a half metres over its ground.
    plan(quay, tower) {
      const F = this.F, r = new PA.RNG(PA.hashInt(this.T.seed, 0x70e));
      const L = tower.s0 - quay.s1, rise = tower.top - quay.top;
      for (let tries = 0; tries < 400; tries++) {
        const n = r.int(3, 9), moves = [];
        for (let i = 0; i < n; i++) moves.push(i === 0 ? r.pick(['climb', 'catch']) : r.pick(['climb', 'catch', 'catch', 'hop']));
        // the last into the tower is a climb
        const rises = moves.map((m) => r.range(MOVE[m].rise[0], MOVE[m].rise[1]));
        const need = rise - r.range(MOVE.climb.rise[0], MOVE.climb.rise[1]);
        let sum = rises.reduce((a, b) => a + b, 0);
        // spread what is over or short across the moves, as far as each allows
        for (let pass = 0; pass < 3 && Math.abs(sum - need) > 0.01; pass++) for (let i = 0; i < n && Math.abs(sum - need) > 0.01; i++) {
          const R = MOVE[moves[i]].rise, want = rises[i] + (need - sum) / (n - i), v = clamp(want, R[0], R[1]);
          sum += v - rises[i]; rises[i] = v;
        }
        if (Math.abs(sum - need) > 0.3) continue;
        const gaps = moves.map((m) => snap(r.range(MOVE[m].gap[0], MOVE[m].gap[1])));
        const room = L - gaps.reduce((a, b) => a + b, 0);
        if (room < n * 3.5 || room > n * 7) continue;
        // depths: what room is left, shared out unevenly
        const wts = moves.map(() => r.range(0.7, 1.3)), ws = wts.reduce((a, b) => a + b, 0);
        let s = quay.s1, y = quay.top, t = snap(tower.t0 + 2 + r.range(-3, 3)), ok = true;
        const out = [];
        for (let i = 0; i < n && ok; i++) {
          s += gaps[i];
          const d = i === n - 1 ? tower.s0 - s : snap((room * wts[i]) / ws), w = snap(r.range(4, 5.5));
          if (d < 3.5) { ok = false; break; }
          y = qz(y + rises[i]);
          // (the last house lines up with the tower; the rest wander a little)
          t = i === n - 1 ? (tower.t0 + tower.t1) / 2 : snap(clamp(t + r.range(-1.5, 1.5), -8, 8));
          const h = { s0: s, s1: s + d, t0: snap(t - w / 2), t1: snap(t - w / 2) + w, top: y, move: moves[i] };
          const [, hi] = F.span(h.s0, h.s1, h.t0, h.t1);
          if (y < hi + 2.5) ok = false;
          out.push(h); s += d;
        }
        if (!ok) continue;
        const last = out[out.length - 1];
        if (tower.top - last.top < 2.25 || tower.top - last.top > 3.75) continue;
        return out;
      }
      return null;
    }
    // where no plan fits: a stair of houses, each a climb above the last
    fallback(quay, tower) {
      const out = [], n = Math.max(1, Math.round((tower.top - quay.top) / 3) - 1), L = tower.s0 - quay.s1, d = snap(L / n);
      let s = quay.s1;
      for (let i = 0; i < n; i++) {
        const s1 = i === n - 1 ? tower.s0 : s + d;
        // (no room for a house: the tower stands at the quay)
        if (s1 - s <= XZ) break;
        out.push({ s0: s, s1, t0: tower.t0, t1: tower.t1, top: qz(quay.top + ((tower.top - quay.top) * (i + 1)) / (n + 1)), move: 'climb' });
        s = s1;
      }
      return out;
    }

    // a house: cut stone from under the ground to its roof, windows on every face; on the way up (main), a flat roof
    // clear for landing, and on the face climbed to it, its windows set for climbing
    house(h, main) {
      const F = this.F, P = this.piece(main ? 'house' : 'cottage', (h.s0 + h.s1) / 2, (h.t0 + h.t1) / 2);
      const [lo, hi] = F.span(h.s0, h.s1, h.t0, h.t1), base = lo - 1.5, r = P.r;
      P.stone(h.s0, h.s1, h.t0, h.t1, base, h.top);
      // the face that the house before stands against, or the street
      const prev = h.prevTop !== undefined ? h.prevTop : hi;
      if (main && h.move === 'climb') this.windows(P, h, 's0', prev, h.top);
      else for (const f of ['s0', 's1', 't0', 't1']) if (r.chance(0.6)) this.windows(P, h, f, hi + 0.5, h.top, true);
      if (!main) {
        // a gable over it, in steps, along its longer side
        const alongS = h.s1 - h.s0 > h.t1 - h.t0;
        for (let j = 0, y = h.top; ; j++, y += YL) {
          const a = j * XZ;
          const s0 = alongS ? h.s0 : h.s0 + a, s1 = alongS ? h.s1 : h.s1 - a, t0 = alongS ? h.t0 + a : h.t0, t1 = alongS ? h.t1 - a : h.t1;
          if (s1 - s0 < 1 || t1 - t0 < 1) break;
          P.stone(s0, s1, t0, t1, y, y + YL);
        }
        // a chimney, smoking, and a door on the side to the street
        const cs = snap(h.s0 + 0.5 + r.range(0, Math.max(0, h.s1 - h.s0 - 1.5))), ct = r.chance(0.5) ? h.t0 + 0.5 : h.t1 - 1;
        P.stone(cs, cs + 0.5, ct, ct + 0.5, h.top, h.top + 2.25);
        if (r.chance(0.6)) { const [x, z] = F.at(cs + 0.25, ct + 0.25); P.D.props.push({ type: 'smoke', x, y: h.top + 2.25, z, h: 10, w: 0.3 }); }
        const dt = snap((h.t0 + h.t1) / 2 - 0.5), gs = F.g(h.s0 - 0.25, dt + 0.5);
        if (gs > lo - 0.1 && gs < hi + 0.6) { P.air(h.s0, h.s0 + 0.5, dt, dt + 1, qu(gs), qu(gs) + 2); P.wood(h.s0 + 0.35, h.s0 + 0.5, dt, dt + 1, qu(gs), qu(gs) + 2, 'door'); }
      } else {
        // a lamp on the corner of the roof away from the way on
        if (r.chance(0.5)) P.lamp(h.s0 + 0.3, r.chance(0.5) ? h.t0 + 0.3 : h.t1 - 0.3, h.top, 1.8);
      }
      return P.finish({ kind: P.D.kind, path: main ? h : null });
    }
    // windows down one face (f: which side of the box) between y0 and y1: recesses a cell deep and three layers tall,
    // their sills holds. (climb: sills a metre apart, the first a metre up, for climbing; otherwise scattered)
    windows(P, h, f, y0, y1, loose) {
      const alongS = f === 't0' || f === 't1', a0 = alongS ? h.s0 : h.t0, a1 = alongS ? h.s1 : h.t1, r = P.r;
      const plane = h[f], d0 = f === 's0' || f === 't0' ? plane : plane - XZ, d1 = d0 + XZ;
      const sp = loose ? r.range(1.5, 2.2) : 1;
      for (let a = a0 + 0.5; a < a1 - 1; a += loose ? snap(r.range(1.5, 2.5)) : snap(r.range(1, 1.5))) {
        for (let y = qz(y0 + (loose ? 0.75 : r.range(0.75, 1.25))); y < y1 - 0.9; y = qz(y + sp + (loose ? 0 : r.range(-0.25, 0.25)))) {
          const w = r.chance(0.3) ? 1 : 0.5;
          if (a + w > a1 - 0.5) continue;
          if (alongS) P.air(a, a + w, d0, d1, y, y + 0.75); else P.air(d0, d1, a, a + w, y, y + 0.75);
        }
      }
    }
    // the rest of the town: rows of cottages up the slope either side of the way up, lanes between them
    fill(houses, tower) {
      const F = this.F, r = new PA.RNG(PA.hashInt(this.T.seed, 0xf111)), taken = houses.map((h) => ({ s0: h.s0 - 1.5, s1: h.s1 + 1.5, t0: h.t0 - 1.5, t1: h.t1 + 1.5 }));
      taken.push({ s0: tower.s0 - 1.5, s1: tower.s1 + 6, t0: tower.t0 - 2, t1: tower.t1 + 2 });
      // (the line of the way up, from the quay to the tower, is kept open)
      const lo = Math.min(...houses.map((h) => h.t0), tower.t0) - 2, hi = Math.max(...houses.map((h) => h.t1), tower.t1) + 2;
      taken.push({ s0: -4, s1: this.sF + 6, t0: lo, t1: hi });
      const clash = (q) => taken.some((o) => q.s0 < o.s1 && o.s0 < q.s1 && q.t0 < o.t1 && o.t0 < q.t1);
      let lamps = 0;
      for (let s = 3.5; s < this.sF - 4; s += snap(r.range(8, 10))) {
        for (const dir of [-1, 1]) {
          let t = dir > 0 ? hi + snap(r.range(0, 1.5)) : lo - snap(r.range(0, 1.5));
          for (let n = 0; n < 4; n++) {
            const w = snap(r.range(4, 6)), d = snap(r.range(4, 6)), t0 = dir > 0 ? t : t - w;
            const q = { s0: snap(s + r.range(-0.5, 0.5)), s1: 0, t0, t1: t0 + w };
            q.s1 = q.s0 + d;
            t = dir > 0 ? q.t1 + snap(r.range(1.5, 3)) : q.t0 - snap(r.range(1.5, 3));
            if (Math.abs(q.t0) > 32 || Math.abs(q.t1) > 32) break;
            const C = this.cliffAt((q.t0 + q.t1) / 2);
            if (q.s1 > C.s - 1 || clash(q)) continue;
            const [, gh] = F.span(q.s0, q.s1, q.t0, q.t1);
            if (gh < 0.5) continue;
            q.top = qz(gh + r.range(2.75, 4.5));
            this.house(q, false);
            taken.push({ s0: q.s0 - 0.5, s1: q.s1 + 0.5, t0: q.t0 - 0.5, t1: q.t1 + 0.5 });
            if (lamps < 10 && r.chance(0.35)) {
              lamps++;
              const P = this.piece('lamp', q.s0 - 0.75, (q.t0 + q.t1) / 2);
              P.lamp(q.s0 - 0.75, q.t0 + 0.5, F.g(q.s0 - 0.75, q.t0 + 0.5), 2.6);
              P.finish();
            }
          }
        }
      }
    }

    // ------------------------------------------------------------ the long way round
    // Far round the shore either side of the town, scree has fallen against the first cliff in a ramp: a long walk
    // there, and an easy one up.
    scree() {
      const T = this.T, S = T.summit, a = this.F.a, first = T.zoneBand[0] + 1, g = new Float64Array(T._g.length);
      for (const dir of [[a[1], -a[0]], [-a[1], a[0]]]) {
        // the shore that way, and in from it, the foot of the cliff
        let d = 40;
        while (d < 700 && T.height(S.x + dir[0] * d, S.z + dir[1] * d) > 1.0) d += 1;
        if (d >= 700) continue;
        const qx = snap(S.x + dir[0] * d), qz_ = snap(S.z + dir[1] * d), F = new Frame(T, qx, qz_, [-dir[0], -dir[1]]);
        let room = 0;
        while (room < 120) { T.heightG(F.at(room, 0)[0], F.at(room, 0)[1], g); if (g[4] >= first - 0.01) break; room += 1; }
        if (room >= 120 || room < 6) continue;
        const foot = (t) => { let s = Math.max(0, room - 12); for (; s < room + 12; s += XZ) if (F.g(s + XZ, t) - F.g(s, t) > 3) break; return s + XZ; };
        const P = new Piece(Object.assign(Object.create(this), { F }), 'scree', room - 2, 0, PA.hashInt(T.seed, 0x5c3e + dir[0] * 3 + dir[1]));
        const f0 = foot(0), y0 = F.g(f0 - 1, 0);
        let lip = -1e9;
        for (let dd = 1; dd <= 4; dd += 0.5) lip = Math.max(lip, F.g(foot(0) + dd, 0));
        const len = snap(Math.max(8, (lip - y0) / 0.5)), side = this.r.sign();
        // up along the cliff's foot, a metre in every two; at the top, a landing out onto the hill
        for (let i = 0; i * XZ < len; i++) {
          const t = side * i * XZ, ft = foot(t), y = qz(y0 + i * XZ * 0.5 + YL), ta = Math.min(t, t + side * XZ), tb = ta + XZ;
          const lo = Math.min(F.g(ft - 3, t), y) - 1.5, bank = 1 + P.r.range(0, 1.25);
          P.rock(ft - 3 - bank, ft + 0.5, ta, tb, lo, y - 0.75);
          P.rock(ft - 3, ft + 0.5, ta, tb, lo, y);
          P.air(ft - 3, ft + 0.5, ta, tb, y, y + 2.5);
        }
        const te = side * len, fe = foot(te), ye = qz(y0 + len * 0.5 + YL);
        P.rock(fe - 3, fe + 4, Math.min(te, te + side * 3), Math.max(te, te + side * 3), ye - 3, ye);
        P.air(fe - 3, fe + 4, Math.min(te, te + side * 3), Math.max(te, te + side * 3), ye, ye + 3);
        const R = P.finish({ kind: 'scree' });
        if (R) this.ramps.push({ x: (R.box.x0 + R.box.x1) / 2, z: (R.box.z0 + R.box.z1) / 2, top: ye, F, foot: f0, len, side });
        this.area(f0 - 6, f0 + 5, Math.min(0, te) - 3, Math.max(0, te) + 3, F);
      }
    }
  }

  // what the ruins of a site are, where there is a town and shoals: those first, and nothing else on them
  const grow = Ruins.prototype.grow;
  Ruins.prototype.grow = function (si, sj) {
    const H = this.T.harbour;
    if (!H) return grow.call(this, si, sj);
    const own = H.at(si, sj), rest = grow.call(this, si, sj).filter((R) => !H.overlaps(R.box, 2));
    return own.concat(rest);
  };

  PA.Harbour = Harbour;
})(typeof globalThis !== 'undefined' ? globalThis : this);
