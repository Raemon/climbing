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
      this.sea();
      this.town();
      if (PA.KitIron && PA.KitIron.showing) PA.KitIron.show(this);
      this.bySite = new Map();
      for (const R of this.pieces) {
        const b = R.box, key = Math.floor((b.x0 + b.x1) / 2 / SITE) + ',' + Math.floor((b.z0 + b.z1) / 2 / SITE);
        if (!this.bySite.has(key)) this.bySite.set(key, []);
        this.bySite.get(key).push(R);
      }
    }
    piece(kind, s, t) { return new Piece(this, kind, s, t, PA.hashInt(this.T.seed, 0x51a7 + this.seq++)); }
    at(si, sj) { const own = this.bySite.get(si + ',' + sj) || []; return this.zones ? own.concat(this.zones.at(si, sj)) : own; }
    area(s0, s1, t0, t1, F) { this.areas.push((F || this.F).rect(s0, s1, t0, t1)); }
    covers(x, z, m) { for (const a of this.areas) if (x > a.x0 - m && x < a.x1 + m && z > a.z0 - m && z < a.z1 + m) return true; return false; }
    overlaps(b, m) { for (const a of this.areas) if (b.x0 < a.x1 + m && a.x0 < b.x1 + m && b.z0 < a.z1 + m && a.z0 < b.z1 + m) return true; return false; }
    // out on the water, off the shore the town stands on
    offshore(x, z) { const s = this.F.s(x, z), t = this.F.t(x, z); return s < -1.5 && Math.abs(t) < 80; }

    // ------------------------------------------------------------ the sea
    // The sea's zones (zones_sea.js) laid on the frame out from the quay: made a slice at a time as the tiles near
    // them are wanted (warm), the Guard at once (its deck is where the sea's fork is seen from). Pier Head is the first
    // leg's way in; Fish Quay the apron along the quay's face, under its tended lamp.
    sea() {
      const F = this.F, T = this.T, S = PA.SeaZones, AT = S ? S.AT : { pier: -118, guard: -60, quay: -4, quayTop: 2.25 }, path = this.path;
      this.era = T.era || T.eraOverride || (PA.eraOf ? PA.eraOf(T.seed) : 'I');
      this.sea = S ? new S.Sea(F, T.seed, { era: this.era, plan: () => T.graph, bow: () => (this.berth ? -this.berth.side : 1) }) : null;
      const [sx, sz] = F.at(AT.pier + 2.5, 0);
      this.start = { x: sx, z: sz, y: 2.5 };
      path.push({ kind: 'pier', s0: AT.pier, s1: AT.pier + 5, t0: -2.5, t1: 2.5, top: 2.5 });
      // (without the sea's zones, a pontoon to stand on; in Iron, a pier on piles behind the head, a ship at her berth)
      if (!this.sea) { const P = this.piece('pier', AT.pier + 2.5, 0); P.stone(AT.pier, AT.pier + 5, -2.5, 2.5, -2, 2.5); P.finish(); }
      // the pier head's lamp, the tended lamp of every era
      const L = this.piece('pierlamp', AT.pier + 0.75, 2);
      L.lamp(AT.pier + 0.75, 2.1, 2.5, 2.6);
      L.finish();
      // Fish Quay: stone from the sea floor, rails and wagons on it, bollards along its edge, the Anvil, the lamp
      const q = { kind: 'quay', s0: AT.quay, s1: 2, t0: -46, t1: 46, top: AT.quayTop };
      for (let t0 = q.t0; t0 < q.t1; t0 += 23) {
        const P = this.piece('quay', (q.s0 + q.s1) / 2, t0 + 11.5), fl = Math.min(-4.5, F.span(q.s0 - 1, q.s1, t0, t0 + 23)[0] - 1);
        P.stone(q.s0, q.s1, t0, t0 + 23, fl, q.top);
        for (let t = t0 + 2; t < t0 + 23; t += 6) P.stone(q.s0 + 0.5, q.s0 + 1, t, t + 0.5, q.top, q.top + 0.5);
        P.finish({ kind: 'quay', path: q });
      }
      path.push(q);
      const Q = this.piece('quaylamp', q.s0 + 2, 0);
      Q.lamp(q.s0 + 2, -0.4, q.top, 3.2);
      // the Anvil: a flat rock under the crane rail (its two rails along the quay either side of it, flush)
      Q.rock(q.s0 + 3.5, q.s0 + 5.5, 4, 6.5, q.top - 1, q.top + 0.5);
      if (this.era !== 'S') for (const rs of [q.s0 + 3.1, q.s0 + 5.9]) { const [ax, az] = F.at(rs, -1), [bx, bz] = F.at(rs, 11); Q.D.props.push({ type: 'bits', x: ax, y: q.top, z: az, settle: false, parts: [{ k: 'pole', a: [0, 0.04, 0], b: [bx - ax, 0.04, bz - az], r: 0.06, m: 'iron' }] }); }
      Q.finish({ kind: 'fishquay' });
      // (without the sea's zones, wagons on the quay's rails; with them, the fish market: market())
      if (!S && PA.KitIron) {
        const K = PA.KitIron;
        for (const [k, t] of [[0, -16], [1, 13], [2, 26]]) {
          const o = K.build('wagon', PA.hashInt(T.seed, 0x3a9 + k), { type: k === 1 ? 'open' : 'flat' }), [x, z] = F.at(q.s0 + 4, t);
          for (const R of K.drafts(o, T, K.frame(x, z, q.top, [F.b[0], F.b[1]]), PA.hashInt(T.seed, 0x3b0 + k))) { R.harbour = { kind: 'wagon' }; this.pieces.push(R); }
        }
      }
      // a lighthouse on a rock off to one side of the line, its electric lantern lit
      const r = this.r, side = r.sign(), ls = AT.guard - 30 + r.range(-6, 6), lt = side * snap(r.range(17, 22)), P = this.piece('lighthouse', ls, lt);
      const lf = Math.min(-1, F.span(ls - 5, ls + 5, lt - 5, lt + 5)[0] - 1);
      this.stack(P, { s0: ls - 3, s1: ls + 3, t0: lt - 3, t1: lt + 3, top: 2 }, lf, false);
      for (let y = 2; y < 15; y += 0.25) { const w = 2 - (y - 2) * 0.04; P.stone(snap(ls - w), snap(ls + w), snap(lt - w), snap(lt + w), y, y + 0.25); }
      P.air(ls - 1, ls + 1, lt - 1, lt + 1, 14, 15);
      const [hx, hz] = F.at(ls, lt);
      if (this.era !== 'R') P.D.props.push({ type: 'beacon', x: hx, y: 14.5, z: hz, s: 1.3, h: 20 });
      P.finish({ kind: 'lighthouse' });
      this.lighthouse = { x: hx, z: hz, y: 2, s: ls, t: lt };
      if (this.sea && (this.era === 'I' || this.era === 'R' || this.era === 'S') && PA.KitIron) this.ironPier(AT, -side);
      this.area(AT.pier - 50, q.s0, -80, 80);
      this.area(q.s0, q.s1, q.t0, q.t1);
    }
    // the Iron pier: a concrete deck on a steel frame and piles running back from the head, bollards and fenders along
    // her edges, a crane's rails down her middle; a cargo ship at her berth alongside, her bow at the head
    ironPier(AT, side) {
      const F = this.F, T = this.T, K = PA.KitIron, s0 = AT.pier - 12, s1 = AT.pier, y = 2.5, P = this.piece('ironpier', (s0 + s1) / 2, 0), sail = this.era === 'S', c = sail ? (n) => K.cellOf({ pale: 'deck', rust: 'iron' }[n] || n) : K.cellOf, a0 = s1 - 5, w = 14;
      const deck = (sa, sb, ta, tb) => {
        const fl = Math.min(-4.5, F.span(sa, sb, ta, tb)[0] - 1);
        P.put(sa, sb, ta, tb, y - 0.5, y, c('pale')); P.put(sa, sb, ta, tb, y - 1, y - 0.5, c('black'));
        for (let s = sa; s < sb; s += 3) for (const t of [ta, tb - 0.5]) P.put(s, s + 0.5, t, t + 0.5, fl, y - 1, c('rust'));
        for (let t = ta; t < tb; t += 3) for (const s of [sa, sb - 0.5]) P.put(s, s + 0.5, t, t + 0.5, fl, y - 1, c('rust'));
      };
      deck(s0, s1, -2.5, 2.5);
      deck(a0, s1, side > 0 ? 2.5 : -w, side > 0 ? w : -2.5);
      for (let s = s0 + 1; s < s1 - 0.5; s += 5) for (const t of [-2.5, 2]) P.put(s, s + 0.5, t, t + 0.5, y, y + 0.5, c('black'));
      for (let t = 4; t < w - 0.5; t += 4) P.put(a0, a0 + 0.5, side * t - 0.25, side * t + 0.25, y, y + 0.5, c('black'));
      const V = (ds, dy, dt) => [F.a[0] * ds + F.b[0] * dt, dy, F.a[1] * ds + F.b[1] * dt], [ax, az] = F.at(s0, 0), parts = [];
      if (!sail) for (const t of [-1, 1]) parts.push({ k: 'pole', a: V(0, 0.04, t), b: V(s1 + 5 - s0, 0.04, t), r: 0.06, m: 'iron' });
      if (!sail) for (const s of [a0 + 1.5, s1 - 1.5]) parts.push({ k: 'pole', a: V(s - s0, 0.04, side * 2.5), b: V(s - s0, 0.04, side * w), r: 0.06, m: 'iron' });
      for (let ds = 0.5; ds < 5; ds += 2) parts.push({ k: 'pole', a: V(a0 - s0 + ds, -0.75, side * (w + 0.15)), b: V(a0 - s0 + ds, -2.7, side * (w + 0.15)), r: 0.18, m: 'black' });
      P.D.props.push({ type: 'bits', x: ax, y, z: az, settle: false, parts });
      P.finish({ kind: 'pier' });
      const o = (PA.kitOf ? PA.kitOf(this.era) : PA.KitIron).build('ship', PA.hashInt(T.seed, 0xbe47), { L: 44 }), [ox, oz] = F.at(a0 + 1, side * (w + 0.5 + o.bbox.t1));
      this.berth = { obj: o, F: K.frame(ox, oz, 0, [F.a[0], F.a[1]]), side };
      // (the run starts back along the pier, the fleet ahead and the ship at her berth in view)
      const [sx, sz] = F.at(s1 - 6, 0);
      this.start = { x: sx, z: sz, y };
    }
    // the sea's zones made (a slice at a time) and their pieces handed to the sites they stand in, once any rectangle
    // near them is wanted
    *warm(x0, z0, x1, z1) {
      if (!this.sea || this.seaBuilt || !this.overlaps({ x0, z0, x1, z1 }, 0)) return;
      while (!this.sea.step(4)) yield;
      if (this.seaBuilt || this.seaBuilding) { while (!this.seaBuilt) yield; return; }
      this.seaBuilding = true;
      const T = this.T, K = PA.KitIron, add = (R, kind) => { R.harbour = { kind }; this.pieces.push(R); this.index(R); };
      const made = [];
      for (const res of this.sea.all()) for (const R of yield* PA.Zones.emitG(res, T, true)) made.push([R, 'zone']);
      // (each zone's reservation grid let go once it is built: nothing reads it after, and it is most of what the sea holds)
      for (const res of this.sea.all()) res.grid = null;
      for (const A of this.sea.anchors) { yield; for (const R of yield* K.draftsG(A.obj, T, A.F, PA.hashInt(T.seed, PA.hashStr(A.place)))) made.push([R, 'anchor-' + A.kind]); }
      if (this.sea.ship) { yield; for (const R of yield* K.draftsG(this.sea.ship.obj, T, this.sea.ship.F, PA.hashInt(T.seed, 0x5419))) made.push([R, 'ship']); }
      if (this.berth && !(this.sea.ship && Math.sign(this.sea.ship.at.t) === this.berth.side)) { yield; for (const R of yield* K.draftsG(this.berth.obj, T, this.berth.F, PA.hashInt(T.seed, 0xbe48))) made.push([R, 'berth']); }
      if (this.era === 'I' || this.era === 'R' || this.era === 'S') for (const R of yield* this.market()) made.push([R, 'market']);
      // the sea floor dredged to four metres and more under everything in the sea's zones
      const F = this.F, cut = new Map();
      let nb = 0;
      for (const res of this.sea.all()) for (const b of res.inst.boxes) {
        if (!(++nb & 63)) yield;
        for (let x = Math.floor(b.a[0] / 2) * 2 - 6; x <= b.a[3] + 6; x += 2) for (let z = Math.floor(b.a[2] / 2) * 2 - 6; z <= b.a[5] + 6; z += 2) {
          const key = x + ',' + z;
          if (cut.has(key) || F.s(x + 1, z + 1) > PA.SeaZones.AT.quay - 0.5) continue;
          cut.set(key, true);
        }
      }
      const sites = new Map();
      for (const key of cut.keys()) {
        if (!(++nb & 63)) yield;
        const [x, z] = key.split(',').map(Number), g = T.height(x + 1, z + 1);
        if (g < -4.75) continue;
        const sk = Math.floor(x / SITE) + ',' + Math.floor(z / SITE);
        if (!sites.has(sk)) { const D = new Draft(T, PA.hashInt(T.seed, 0xd7e + sites.size), x, z); D.kind = 'dredge'; sites.set(sk, D); }
        sites.get(sk).put(x, x + 2, -4.75, qu(Math.max(g, 0) + 0.5), z, z + 2, AIR, false);
      }
      for (const D of sites.values()) { yield; const R = D.finish(); if (R) made.push([R, 'dredge']); }
      // (and where the sea floor lies deeper than a zone's footing, its stone carried down to the floor: built stone
      // that hangs in the water joins no ground, and the tiles take it away)
      let nf = 0;
      for (const res of this.sea.all()) for (const b of res.inst.boxes) {
        const a = b.a;
        if (b.kind === 'thin' || a[1] > -3.5) continue;
        if (!(++nb & 15)) yield;
        let g = Infinity;
        for (let x = a[0] + 0.25; x < a[3]; x += 2) for (let z = a[2] + 0.25; z < a[5]; z += 2) g = Math.min(g, T.height(x, z));
        for (const [x, z] of [[a[3] - 0.25, a[2] + 0.25], [a[0] + 0.25, a[5] - 0.25], [a[3] - 0.25, a[5] - 0.25]]) g = Math.min(g, T.height(x, z));
        if (!(g < a[1] - 0.25)) continue;
        const D = new Draft(T, PA.hashInt(T.seed, 0xf007 + nf++), snap((a[0] + a[3]) / 2), snap((a[2] + a[5]) / 2));
        D.kind = 'footing';
        D.stone(a[0], a[3], Math.max(-15.5, qu(g - 0.5)), a[1] + 0.25, a[2], a[5], false);
        const R = D.finish();
        if (R) made.push([R, 'footing']);
      }
      // (and the room over every way in and out of the sea's zones, kept clear of the rock)
      for (const res of this.sea.all()) for (const q of [res.inst.ports.in, ...res.inst.ports.outs]) {
        const D = new Draft(T, PA.hashInt(T.seed, 0x4a1 + nf++), snap(q[0]), snap(q[2]));
        D.kind = 'headroom';
        D.put(snap(q[0]) - 1.5, snap(q[0]) + 1.5, qu(q[1]), qu(q[1]) + 2.5, snap(q[2]) - 1.5, snap(q[2]) + 1.5, AIR, false);
        const R = D.finish();
        if (R) made.push([R, 'headroom']);
      }
      // (the dredging first: what stands in the sea stands over it)
      for (const [R, kind] of made.filter((m) => m[1] === 'dredge').concat(made.filter((m) => m[1] !== 'dredge'))) add(R, kind);
      this.seaBuilt = true;
    }
    // Fish Quay, the hub the sea's ways on come in to, as a working fish market: along the back of its apron stalls under
    // striped awnings with the catch in boxes on their counters, the weigh-house, nets hung to dry between poles; along
    // the quay's edge the catch landed, in stacks of fish boxes, barrels and handcarts; a walk along between them. Every
    // way in (the width of its pad and more), the lamp, the way up into the town, the rail wagons and a landmark on the
    // quay kept clear, the apron's full depth.
    *market() {
      const F = this.F, K = (PA.kitOf ? PA.kitOf(this.era) : PA.KitIron), T = this.T, AT = PA.SeaZones.AT, r = new PA.RNG(PA.hashInt(T.seed, 0xf15)), out = [], y = AT.quayTop, ruin = this.era === 'R';
      const busy = this.sea.all().filter((z) => z.spec.gen === 'yard').map((z) => [F.t(z.inst.ports.outs[0][0], z.inst.ports.outs[0][2]), 5]);
      busy.push([0, 3.5], [5, 7]);
      if (this.houses && this.houses.length) { const h = this.houses.reduce((p, q) => (q.s0 < p.s0 ? q : p)); busy.push([(h.t0 + h.t1) / 2, (h.t1 - h.t0) / 2 + 2]); }
      // (and round the feet of a landmark standing on the quay: its solids at the apron's height)
      for (const A of this.sea.anchors) for (const q of A.solids) {
        const a = q.a, ss = [F.s(a[0], a[2]), F.s(a[3], a[5])], ts = [F.t(a[0], a[2]), F.t(a[3], a[5])];
        if (a[1] < y + 2.5 && a[4] > y && Math.max(...ss) > AT.quay - 0.5) busy.push([(ts[0] + ts[1]) / 2, Math.abs(ts[1] - ts[0]) / 2 + 1.5]);
      }
      const free = (t0, t1) => !busy.some(([c, h]) => t1 > c - h && t0 < c + h);
      // (a bits prop at (s, t) on the apron, its parts given along s, up, along t)
      const V = (ds, dy, dt) => [F.a[0] * ds + F.b[0] * dt, dy, F.a[1] * ds + F.b[1] * dt];
      const bits = (P, s, t, parts) => { const [x, z] = F.at(s, t); P.D.props.push({ type: 'bits', x, y, z, settle: false, parts: parts.map((q) => Object.assign({}, q, q.a ? { a: V(...q.a), b: V(...q.b) } : {}, q.c ? { c: V(...q.c), u: V(...q.u), v: V(...q.v) } : {})) }); };
      const pole = (a, b, rad, m) => ({ k: 'pole', a, b, r: rad, m });
      const back = AT.quay + 8, front = AT.quay;
      // (in Ruin, a crane come down off the quay's edge, its cab on the apron and its jib out across the water to the
      // scrap it fell on, well clear of every way in)
      if (ruin) for (const t of [-34, 34, -26, 26, -18, 18]) if (free(t - 7, t + 7)) {
        const o = K.build('toppled', PA.hashInt(T.seed, 0xf1a), { L: 12, y0: 3, y1: 2.5, kink: 1 }), [x, z] = F.at(front + 3, t);
        o.sea = true;
        for (const R of yield* K.draftsG(o, T, K.frame(x, z, y, [-F.a[0], -F.a[1]]), PA.hashInt(T.seed, 0xf1b))) out.push(R);
        busy.push([t, 3.5]);
        break;
      }
      let weigh = false, n = 0;
      const row = function* (H, sBack, deep, kinds) {
        for (let t = -44; t < 44; ) {
          const w = r.pick([4, 5, 6]);
          if (!free(t - 0.5, t + w + 0.5)) { t += 1; continue; }
          const tc = t + w / 2, P = new Piece(H, 'market', sBack - deep / 2, tc, PA.hashInt(T.seed, 0xf16 + n++)), kind = !weigh && deep >= 3 && w >= 5 ? 'weigh' : r.pick(kinds);
          const s0 = sBack - deep, s1 = sBack;
          if (kind === 'weigh') {
            weigh = true;
            const o = K.build('cabin', PA.hashInt(T.seed, 0xf18), { L: 4, W: 3, h: 2.75, m: 'pale' }), bb = o.bbox, [x, z] = F.at(s1 - 0.25 + bb.t0, tc - (bb.s0 + bb.s1) / 2);
            for (const R of yield* K.draftsG(o, T, K.frame(x, z, y, [F.b[0], F.b[1]]), PA.hashInt(T.seed, 0xf19))) { R.harbour = { kind: 'weigh-house' }; out.push(R); }
            bits(P, s1 - 3.6, tc + 1.4, [pole([0, 0, 0], [0, 2.4, 0], 0.05, 'iron'), pole([0, 2.3, 0], [-0.6, 2.3, 0], 0.04, 'iron'), pole([-0.6, 2.3, 0], [-0.6, 1.5, 0], 0.01, 'rope'), { k: 'box', a: [-0.9, 1.3, -0.3], b: [-0.3, 1.5, 0.3], m: 'iron' }]);
          } else if (kind === 'stall') {
            // the counter and the catch on it, under an awning on four posts, sloping toward the walk
            P.wood(s1 - 1.75, s1 - 0.75, tc - w / 2 + 0.5, tc + w / 2 - 0.5, y, y + 0.9, 'beam');
            for (let u = tc - w / 2 + 0.75; u < tc + w / 2 - 0.9; u += 0.75) P.wood(s1 - 1.65, s1 - 0.85, u, u + 0.6, y + 0.9, y + 1.1, 'beam');
            const hw = w / 2 - 0.25;
            bits(P, s1 - 1.25, tc, [pole([-1, 0, -hw], [-1, 2.3, -hw], 0.05, 'wood'), pole([-1, 0, hw], [-1, 2.3, hw], 0.05, 'wood'), pole([1, 0, -hw], [1, 2.8, -hw], 0.05, 'wood'), pole([1, 0, hw], [1, 2.8, hw], 0.05, 'wood'),
              { k: 'sheet', c: ruin ? [0.8, 2.4, 0] : [0, 2.55, 0], u: [0, 0, 1], v: ruin ? [-0.45, -0.89, 0] : [-0.97, -0.24, 0], hu: hw + 0.15, hv: ruin ? 0.45 : 1.15, t: 0.03, m: ruin ? 'cloth2' : 'cloth' }, ...Array.from({ length: ruin ? 0 : Math.floor(w) }, (_, k) => ({ k: 'box', a: [-0.4, 1.1, -hw + 0.3 + k * 0.9], b: [0.3, 1.16, -hw + 0.8 + k * 0.9], m: 'bone' }))]);
          } else if (kind === 'nets') {
            // (hung high, clear over a head: what hangs at a body's height must be something a body stops at)
            const hw = w / 2 - 0.3;
            bits(P, s1 - deep / 2, tc, [pole([0, 0, -hw], [0, 3.3, -hw], 0.06, 'wood'), pole([0, 0, hw], [0, 3.3, hw], 0.06, 'wood'), pole([0, 3.2, -hw], [0, 3.2, hw], 0.02, 'rope'),
              { k: 'sheet', c: [0, 2.75, -hw / 2], u: [0, 0, 1], v: [0.08, -1, 0], hu: hw / 2 - 0.1, hv: 0.45, t: 0.02, m: 'rope' }, { k: 'sheet', c: [0, 2.8, hw / 2], u: [0, 0, 1], v: [-0.06, -1, 0], hu: hw / 2 - 0.1, hv: 0.4, t: 0.02, m: 'rope' }]);
          } else if (kind === 'barrels') {
            for (let u = tc - w / 2 + 0.5, k = 0; u < tc + w / 2 - 1; u += 1, k++) { const sb = s0 + 0.5 + (k % 2) * 1.0; P.wood(sb, sb + 0.75, u, u + 0.75, y, y + 1, 'beam'); bits(P, sb + 0.375, u + 0.375, [pole([0, 0.25, 0], [0, 0.29, 0], 0.4, 'iron'), pole([0, 0.75, 0], [0, 0.79, 0], 0.4, 'iron')]); }
          } else if (kind === 'cart') {
            P.wood(s0 + 0.75, s0 + 2.25, tc - 1, tc + 1, y + 0.45, y + 0.95, 'beam');
            bits(P, s0 + 1.5, tc, [{ k: 'sheet', c: [0, 0.45, -1.1], u: [1, 0, 0], v: [0, 1, 0], hu: 0.45, hv: 0.45, t: 0.08, m: 'wood' }, { k: 'sheet', c: [0, 0.45, 1.1], u: [1, 0, 0], v: [0, 1, 0], hu: 0.45, hv: 0.45, t: 0.08, m: 'wood' }, pole([-0.6, 0.9, 0.9], [-0.6, 0.5, 2.3], 0.04, 'wood'), pole([0.6, 0.9, 0.9], [0.6, 0.5, 2.3], 0.04, 'wood')]);
          } else {
            // the catch landed: fish boxes in stacks of one to three
            for (let u = tc - w / 2 + 0.5; u < tc + w / 2 - 0.9; u += 1) for (let sb = s0 + 0.5; sb < s1 - 0.9; sb += 1) { const h = 0.35 * r.int(1, 3); P.wood(sb, sb + 0.8, u, u + 0.8, y, y + h, 'beam'); }
          }
          if (ruin) { const [x, z] = F.at(s0 + r.range(0.5, deep - 0.5), tc + r.range(-w / 2, w / 2)); K.weeds((p) => P.D.props.push(p), x, y, z, 1.2, PA.hashInt(T.seed, 0xf1c + n)); }
          const R = P.D.finish();
          if (R) { R.harbour = { kind: 'market' }; out.push(R); }
          t += w + r.pick([1, 1.5, 2]);
          yield;
        }
      };
      yield* row(this, back - 0.25, 3, ['stall', 'stall', 'nets', 'stall', 'barrels']);
      yield* row(this, front + 3.25, 2, ['boxes', 'boxes', 'barrels', 'cart']);
      return out;
    }
    // the tops of the sea's routes ahead of (x, z) and the way between them, nearest first, up to 80 m on (once the sea is made)
    ahead(x, z) {
      if (!this.seaBuilt) return [];
      if (!this.tops) {
        this.tops = [];
        for (const res of this.sea.all()) {
          const last = {};
          for (const p of res.route.parts) if (p.kind !== 'exit') {
            const L = p.m.landing, Fp = p.F || p.m.F, b = Fp.at((L.s0 + L.s1) / 2, L.t || 0), a = last[p.lane || 0], n = a ? Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4) : 0;
            for (let k = 1; k <= n; k++) this.tops.push([a[0] + ((b[0] - a[0]) * k) / (n + 1), a[1] + ((b[1] - a[1]) * k) / (n + 1)]);
            this.tops.push((last[p.lane || 0] = b));
          }
        }
      }
      const s = this.F.s(x, z);
      return this.tops.filter((q) => { const d = this.F.s(...q) - s; return d > -2 && d < 80 && Math.hypot(q[0] - x, q[1] - z) < 60; }).sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z));
    }
    index(R) {
      const b = R.box, key = Math.floor((b.x0 + b.x1) / 2 / SITE) + ',' + Math.floor((b.z0 + b.z1) / 2 / SITE);
      if (!this.bySite.has(key)) this.bySite.set(key, []);
      this.bySite.get(key).push(R);
    }
    // the sea's landmarks and its fork, as the far layer takes them: the lighthouse beside the line, and from the
    // Guard's deck, the object each way on is announced by
    lands() {
      if (!this.sea || !PA.Land) return { anchors: [], forks: [] };
      const D = this.sea.deckAt(), [ex, ez] = D.c, lh = this.lighthouse;
      const out = [{ id: 'anchor.line', zone: 'line', cls: 'tall-thin', x: lh.x, z: lh.z, y: 2, h: 13, axis: Math.abs(this.F.a[0]) > 0.5 ? 'z' : 'x', forks: [], glow: this.era === 'S' ? 'oil' : 'arc', seed: PA.hashInt(this.T.seed, 0x11) }];
      const fork = { id: 'guard', x: ex, y: D.y + 1.62, z: ez, opts: [] };
      for (const A of this.sea.anchors) {
        const b = A.obj.bbox, [x, z] = A.F.at((b.s0 + b.s1) / 2, (b.t0 + b.t1) / 2);
        out.push({ id: 'anchor.' + A.place, zone: A.place, cls: A.cls, x, z, y: 0, h: b.y1, solids: A.solids, glows: A.obj.lamps.map((l) => { const [gx, gz] = A.F.at(l.s, l.t); return { x: gx, y: l.y, z: gz, light: l.light, s: l.light === 'riding' ? 1.2 : 2.2 }; }), forks: ['guard'], seed: PA.hashInt(this.T.seed, PA.hashStr(A.place)) });
        fork.opts.push('anchor.' + A.place);
      }
      return { anchors: out, forks: [fork] };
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
    // Where the Town Step and the Town Cliff stand across the town (zones_town.js builds on them): at each t, the foot
    // of each (s) and the ground there and at its lip.
    town() {
      const F = this.F, T = this.T, step = T.townStep || { lip: 16 };
      // (every rise of more than 3 m going in; the cliff the one whose lip is nearest the town's, the step the tallest
      // before it)
      const lip0 = T.lips ? T.lips[0] : 34;
      const risers = (t) => {
        const out = [];
        for (let s = 2; s < 220 && out.length < 12; s += XZ) {
          if (F.g(s + XZ, t) - F.g(s, t) <= 1.5) continue;
          let u = s + XZ;
          while (u < s + 6 && F.g(u + XZ, t) - F.g(u, t) > 0.6) u += XZ;
          let lip = -1e9;
          for (let e = 0.5; e <= 2; e += 0.5) lip = Math.max(lip, F.g(u + e, t));
          if (lip - F.g(s, t) > 3) out.push({ s: s + XZ, foot: F.g(s, t), top: u + XZ, lip });
          s = u;
        }
        return out;
      };
      const memo = new Map(), at = (t) => { const k = Math.round(t * 2); if (!memo.has(k)) memo.set(k, risers(t)); return memo.get(k); };
      const cliff = (t) => { const R = at(t).filter((q) => q.lip - q.foot >= 6); return R.length ? R.reduce((a, q) => (Math.abs(q.lip - lip0 + 3) < Math.abs(a.lip - lip0 + 3) ? q : a)) : { s: 120, foot: 20, lip: lip0, top: 121 }; };
      const stepAt = (t) => { const c = cliff(t), R = at(t).filter((q) => q.s < c.s); return R.length ? R.reduce((a, q) => (q.lip - q.foot > a.lip - a.foot ? q : a)) : null; };
      this.cliffAt = cliff; this.stepAt = stepAt;
      let sF = 1e9;
      for (let t = -5; t <= 5; t += 1) sF = Math.min(sF, cliff(t).s);
      this.sF = sF; this.lip = qz(cliff(0).lip); this.step = step;
      this.zones = PA.ZonesTown && PA.ZonesTown.attach ? PA.ZonesTown.attach(this) : null;
    }
  }

  // what the ruins of a site are, where there is a town and shoals: those first, and nothing else on them
  const grow = Ruins.prototype.grow, ready = Ruins.prototype.ready;
  Ruins.prototype.ready = function* (si, sj) { if (ready) yield* ready.call(this, si, sj); const H = this.T.harbour; if (H && H.zones) yield* H.zones.ready(si, sj); };
  Ruins.prototype.grow = function (si, sj) {
    const H = this.T.harbour;
    if (!H) return grow.call(this, si, sj);
    const own = H.at(si, sj), rest = grow.call(this, si, sj).filter((R) => R.high || (!H.overlaps(R.box, 2) && (R.zone || !(H.zones && H.zones.covers(R.box)))));
    return rest.concat(own);
  };

  // (over the sea and the town, where zones are laid, there is no broken ledge and no course to look for)
  const atSea = (T, si, sj) => { const H = T.harbour, x = (si + 0.5) * SITE, z = (sj + 0.5) * SITE; return !!(H && H.sea && H.F.s(x, z) < (H.sF || 60) + SITE && Math.abs(H.F.t(x, z)) < 170); };
  for (const m of ['ledge', 'course']) {
    const f = Ruins.prototype[m];
    if (f) Ruins.prototype[m] = function (si, sj, seed) { return atSea(this.T, si, sj) ? null : f.call(this, si, sj, seed); };
  }
  for (const m of ['ledgeG', 'courseG']) {
    const f = Ruins.prototype[m];
    if (f) Ruins.prototype[m] = function* (si, sj, seed) { return atSea(this.T, si, sj) ? null : yield* f.call(this, si, sj, seed); };
  }
  // (nor the courses round a site at sea to keep clear of)
  const wc = Ruins.prototype.warmCourse;
  if (wc) Ruins.prototype.warmCourse = function* (si, sj) { if (atSea(this.T, si, sj)) { this.courseAt(si, sj); return; } yield* wc.call(this, si, sj); };
  PA.Harbour = Harbour;
})(typeof globalThis !== 'undefined' ? globalThis : this);
