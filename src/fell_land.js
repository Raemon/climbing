// fell_land.js — the Fells' land: on each stretch's benches, the ground its own rock makes. TerrainC lays it over the
// bench (T.fellLand): the Causeway's basalt columns (columnOver, in its field) and, once the fields are ready, the land of
// every other stretch (lay). What it raises or cuts is laid exactly (out[LAID] 1), so a body reads its tops and gaps as
// any other. Pure.
// (Scratch: several methods return an array of their own (pastRisers, acrossStrike, near, jointsAt) that the next
// call overwrites: read it before calling again. What `cached` keeps is safe to hold.)
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep, hash01, cellKey } = PA;
  const Terrain = PA.Terrain, TC = PA.TerrainC, LAID = Terrain.LAID, UDIR = Terrain.UDIR, BARE = Terrain.BARE, YL = Terrain.YL;
  const qy = (v) => Math.floor(v / YL) * YL;

  // the land of each stretch (the Terraces and the Vents have their fields instead)
  const LAND = { cistern: 'skerries', aviary: 'tors', choir: 'clints', glass: 'slabs', crown: 'blocks' };
  // the room it leaves at a riser: past the lip of the one below, and before the foot of the one above
  const FL = 3.5, FF = 3.25;
  // Pieces at most one to a cell of a grid S apart, each grid with its own salt. A site's piece stands in the middle of
  // its cell on its own land, made by make(cx, cz, g, u); a loose block anywhere asked, made by make(i, j, u).
  const SITE = { tor: { S: 22, land: 'tors', make: 'makeTor', salt: 0x7a1 }, shake: { S: 26, land: 'clints', make: 'makeShake', salt: 0x7c3 }, ice: { S: 16, land: 'slabs', make: 'makeIce', salt: 0x7d4 }, castle: { S: 38, land: 'blocks', make: 'makeCastle', salt: 0x7f6 } };
  const LOOSE = { clit: { S: 3.2, make: 'makeClit', salt: 0x7b2 }, block: { S: 2.3, make: 'makeBlock', salt: 0x7e5 } };
  // (and the salts of what is not on such a grid)
  const SALT = { col: 0x9111, bed: 0x5e7, strip: 0xc1a, cluster: 0x31, cleft: 0x9e };
  const GRID = Object.assign({ col: { salt: SALT.col } }, SITE, LOOSE);
  // slate beds stood on end, one to every RIB metres across the strike
  const RIB = 3.6;
  // limestone joints: master joints JU apart; a grike's half width when shut, a foot wide, or two
  const JU = 3, GRIKE = [0, 0.3, 0.62], CLINT_STEP = [-0.25, 0, 0, 0, 0, 0.25];
  // the Causeway's columns: cells of a jittered hex grid CC apart; clefts CGAP wide between clusters; columns within
  // CSTRIP of the strips left whole at the risers are of the strips; a cluster's step and a column's own (CO, CSTEP)
  const CC = 3, CGAP = [1.25, 1.85], CSTRIP = 2.5, CO = [-0.75, -0.5, -0.25, 0, 0, 0.25, 0.5, 0.75], CSTEP = [-0.25, 0, 0, 0.25];

  class FellLand {
    constructor(T) {
      this.T = T; this.seed = T.seed; this.N = T.N; this.M = T.M;
      const r = new PA.RNG(PA.hashInt(T.seed, 0xf0a));
      this.strike = r.range(0, Math.PI); this.joint = r.range(0, Math.PI);
      this.kept = {}; this.nearby = {}; this.pair = [0, 0]; this.strikeAt = [0, 0]; this.cand = []; this.dist = []; this.joints = {};
      // (scratch ground: one for whoever asks plain(), one for fit()'s look round a piece, one for each piece being made)
      const G = () => new Float64Array(T._g.length);
      this.g = G(); this.gFit = G(); this.gSite = G(); this.gCol = G();
      this.onSite = {};
      for (const name in SITE) {
        const P = SITE[name];
        this.onSite[name] = (i, j, u) => {
          const cx = (i + 0.3 + 0.4 * u(1)) * P.S, cz = (j + 0.3 + 0.4 * u(2)) * P.S, g = this.plain(cx, cz, this.gSite);
          return this.kindAt(cx, cz, g) === P.land ? this[P.make](cx, cz, g, u) : null;
        };
      }
    }

    // ------------------------------------------------------------ laying it
    lay(x, z, o) {
      const kind = this.kindAt(x, z, o);
      if (!kind) return o;
      const h = o[0];
      o[BARE] = -1;
      const y = this[kind](x, z, o, this.room(x, z, o) * this.sparse(x, z, o[0]));
      if (y === h) { o[BARE] = 0; return o; }
      // (what stands up out of the ground is bare rock, what is sunk into it is not, unless the land said)
      if (o[BARE] < 0) o[BARE] = y > h + 0.2 ? 1 : 0;
      o[0] = y; o[1] = o[2] = 0; o[LAID] = 1;
      return o;
    }
    // which land (x, z) has (o: heightG there), or undefined
    kindAt(x, z, o) { return (this.T.W.land || LAND)[this.T.stretchOf(x, o[0], z, o[4])]; }
    // the ground at (x, z) without the land or the fields (but with the boulders, whoever is asking)
    plain(x, z, out) {
      const T = this.T, was = T._inBlk;
      T._inBlk = false;
      const o = Terrain.prototype.heightG.call(T, x, z, out || this.g);
      T._inBlk = was;
      return o;
    }

    // ------------------------------------------------------------ the room it leaves
    // how far (x, z) (o: heightG there) is past the room left at the risers: [above the lip, below the foot]. Measured
    // by the band, as a body would walk it only roughly, but near enough for room. (Scratch; Infinity off the risers.)
    pastRisers(o) {
      const r = this.pair;
      if (o[5] <= 2.5) { r[0] = r[1] = Infinity; return r; }
      const f = o[4] - Math.floor(o[4]), gu = Math.max(o[6], 1e-3);
      // (W.landRoom [past a lip, before a foot]: a world of narrow benches may leave less)
      const LR = this.T.W.landRoom;
      r[0] = f / gu - (LR ? LR[0] : FL); r[1] = (1 - f) / gu - (LR ? LR[1] : FF);
      return r;
    }
    // how far (x, z) is past the room kept round the start, the summit and the waymarks
    pastMarks(x, z) {
      let d = Infinity;
      for (const P of this.T.pads) d = Math.min(d, Math.hypot(x - P.x, z - P.z) - P.r - 4);
      for (const M of this.T.marks) d = Math.min(d, Math.hypot(x - M.x, z - M.z) - 8);
      return d;
    }
    // (W.hillsLand [lo, hi]: the land only in patches, a hundred metres or so across, where a broad noise is over lo,
    // and whole where it is over hi; between, open ground. 1 everywhere without it)
    // (HL[2]: only below that share of the summit's height, eased off over the next twentieth)
    sparse(x, z, h) {
      const HL = this.T.W.hillsLand;
      if (!HL) return 1;
      const N = this.N;
      const up = HL[2] === undefined ? 1 : 1 - smoothstep(HL[2], HL[2] + 0.05, h / this.T.top);
      if (up <= 0) return 1;
      return lerp(1, smoothstep(HL[0], HL[1], N.n2(x / 70 - 3.9, z / 70 + 6.1) + 0.35 * N.n2(x / 23 + 1.3, z / 23 - 8.2)), up);
    }
    // how much of the land may stand at (x, z), 0..1: none in the room kept, eased in past it
    room(x, z, o) {
      const r = this.pastRisers(o);
      return smoothstep(0, 2, r[0]) * smoothstep(0, 2, r[1]) * smoothstep(0, 5, this.pastMarks(x, z));
    }
    // A piece's radius r, cut to the room it has at (x, z) (g: heightG there): by the risers at its middle and round
    // its edge (a riser can fade out under its middle and not its edge), the start, the summit, the waymarks, and on
    // the tors' and the clints' side the line where the fields begin.
    fit(x, z, g, r) {
      let p = this.pastRisers(g), room = Math.min(p[0], p[1]);
      for (let k = 0; k < 8; k++) {
        p = this.pastRisers(this.plain(x + r * Math.cos((k * Math.PI) / 4), z + r * Math.sin((k * Math.PI) / 4), this.gFit));
        room = Math.min(room, p[0] + r, p[1] + r);
      }
      const kind = this.kindAt(x, z, g), side = kind === 'tors' || kind === 'clints' ? -this.T.fieldSide(x, z) - 1 : Infinity;
      return Math.max(0, Math.min(r, room - 1.5, this.pastMarks(x, z) - 4, side));
    }

    // ------------------------------------------------------------ pieces
    // a patchy amount, 0..1, of something whose patches are about sc metres across (lo, hi: where it starts and is whole)
    patch(x, z, sc, ox, lo, hi) {
      const N = this.N, v = smoothstep(lo, hi, N.n2(x / sc + ox, z / sc - ox * 0.7) + 0.4 * N.n2(x / (sc * 0.31) - ox * 1.3, z / (sc * 0.31) + ox));
      // (W.landFull: a world whose land does not come and go, but is everywhere at least this much)
      return this.T.W.landFull ? Math.max(v, this.T.W.landFull) : v;
    }
    // what make(i, j, u) makes of the cell (i, j) of the grid name (u(n): the cell's n-th draw), kept
    cached(name, i, j, make) {
      const M = this.kept[name] || (this.kept[name] = new Map()), key = cellKey(i, j);
      let v = M.get(key);
      if (v === undefined) {
        // (let go of when there are very many: what make makes depends on the seed and the ground alone)
        if (M.size > 200000) M.clear();
        const h = PA.hashInt(PA.hashInt(i + 3571, j - 7919), this.seed + GRID[name].salt);
        M.set(key, (v = make.call(this, i, j, (n) => hash01(h, n)) || null));
      }
      return v;
    }
    // the piece of the cell (i, j) of the grid name, or null
    piece(name, i, j) { return this.cached(name, i, j, LOOSE[name] ? this[LOOSE[name].make] : this.onSite[name]); }
    // the pieces of the grid name in the cells round (x, z) (scratch)
    near(name, x, z) {
      const S = (SITE[name] || LOOSE[name]).S, i0 = Math.floor(x / S), j0 = Math.floor(z / S), out = this.nearby[name] || (this.nearby[name] = []);
      out.length = 0;
      for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) { const P = this.piece(name, i, j); if (P) out.push(P); }
      return out;
    }

    // A loose piece: a rounded box (superellipse of power p) ax by az across (half widths), turned (c, s), its top flat.
    // The top of it at (x, z), shrunk by sz, rounded over at its edge where it is round; -Infinity off it.
    pieceTop(B, x, z, sz) {
      const dx = x - B.x, dz = z - B.z, e = Math.pow(Math.abs(dx * B.c + dz * B.s) / (B.ax * sz), B.p) + Math.pow(Math.abs(-dx * B.s + dz * B.c) / (B.az * sz), B.p);
      return e > 1 ? -Infinity : e > 0.55 && B.p < 4 ? B.top - 0.25 : B.top;
    }
    block(x, z, ax, az, th, p, top, k) { return { x, z, ax, az, c: Math.cos(th), s: Math.sin(th), p, top, k }; }
    // the highest of the loose blocks name at (x, z) that are there as dens (0..1) asks, or the ground h
    loose(name, x, z, h, dens) {
      let y = h;
      for (const B of this.near(name, x, z)) if (B.k <= dens) y = Math.max(y, this.pieceTop(B, x, z, 1));
      return y;
    }

    // A stack of blocks (a tor, a castle): layers, each a rounded box (power o.p) a little smaller than the one under it
    // and set a little askew on it, joints splitting the upper layers. Null where there is no room for it.
    stack(cx, cz, g, u, o) {
      // (a layer's worn outline and its set askew reach a quarter past its half width)
      const ax = this.fit(cx, cz, g, 1.25 * o.R) / 1.25;
      if (ax < o.min) return null;
      const L = [];
      for (let i = 0, a = u(8) * Math.PI; i < o.layers; i++) {
        const k = 1 - o.shrink * i - 0.08 * u(20 + i), off = i ? ax * 0.25 : 0;
        a += (u(30 + i) - 0.5) * 0.5;
        L.push({ ax: ax * k, ay: ax * o.aspect * k * (0.85 + 0.25 * u(40 + i)), h: o.hl[0] + (o.hl[1] - o.hl[0]) * u(50 + i), ox: (u(60 + i) - 0.5) * off, oz: (u(70 + i) - 0.5) * off, c: Math.cos(a), s: Math.sin(a), ph: u(110 + i) * 6.28 });
      }
      const J = [];
      for (let j = 0; j < o.joints; j++) J.push({ at: (u(80 + j) - 0.5) * 1.1, w: u(90 + j) < 0.3 ? 0.45 : 0.24 });
      return { x: cx, z: cz, ax, base: qy(g[0]) - 0.25, L, J, jl: u(99) < 0.3 ? 0 : 1, p: o.p, wb: o.p < 4 ? 0.13 : 0.05, R: ax * 1.6 };
    }
    // the top of whatever of the stack F stands over (x, z), or -Infinity
    stackTop(F, x, z) {
      const dx = x - F.x, dz = z - F.z;
      if (dx * dx + dz * dz > F.R * F.R) return -Infinity;
      let top = -Infinity, y = F.base, edge = false;
      for (let i = 0; i < F.L.length; i++) {
        const Ly = F.L[i], lx = dx - Ly.ox, lz = dz - Ly.oz, u = lx * Ly.c + lz * Ly.s, v = -lx * Ly.s + lz * Ly.c;
        y += Ly.h;
        const an = Math.atan2(v, u), wob = 1 + F.wb * (0.6 * Math.sin(3 * an + Ly.ph) + 0.4 * Math.sin(5 * an + 1.7 * Ly.ph));
        const rr = Math.pow(Math.pow(Math.abs(u) / Ly.ax, F.p) + Math.pow(Math.abs(v) / Ly.ay, F.p), 1 / F.p) / wob;
        if (rr > 1 || (i >= F.jl && F.J.some((J) => Math.abs(u - J.at * Ly.ax) < J.w))) break;
        top = y; edge = rr > 0.8;
      }
      // (a rounded stack's top is rounded over at its edge)
      return edge && F.wb > 0.08 ? top - 0.25 : top;
    }

    // ------------------------------------------------------------ the Skerries
    // Beds of slate stood nearly on end: ribs a metre or two wide and up to a metre and a half high along the strike,
    // in lengths with breaks between, gentle on the dip side and sheer on the other; open sand in patches.
    skerries(x, z, o, room) {
      const h = o[0];
      if (h < 1.6) return h;
      const I = room * this.patch(x, z, 80, 4.7, -0.35, 0.3) * smoothstep(1.6, 3.4, h);
      if (I < 0.2) return h;
      const sk = this.acrossStrike(x, z), k = Math.floor(sk[0] / RIB), q = sk[0] - k * RIB, bed = PA.hashInt(k + 911, this.seed ^ SALT.bed);
      const w = 0.8 + 1.6 * hash01(bed, 1), off = hash01(bed, 2) * (RIB - w);
      if (q < off || q > off + w) return h;
      const H = I * this.ribHeight(bed, sk[1]) * (0.55 + (0.45 * (q - off)) / w);
      return H < 0.3 ? h : Math.max(h, qy(h + H + 0.125));
    }
    // where (x, z) is across the strike (warped a little) and along it (scratch)
    acrossStrike(x, z) {
      const th = this.strike + 0.7 * this.N.n2(x / 170 - 2.1, z / 170 + 3.9), c = Math.cos(th), s = Math.sin(th), r = this.strikeAt;
      r[0] = x * c + z * s + 4 * this.M.n2(x / 50 + 1.1, z / 50 - 7.7); r[1] = -x * s + z * c;
      return r;
    }
    // how high the bed (its hash) stands at t along it: lengths of four to thirteen metres, each its own height, and
    // nothing in the breaks between
    ribHeight(bed, t) {
      const L = 4 + 9 * hash01(bed, 3), tt = t + hash01(bed, 4) * 50, m = Math.floor(tt / L), len = PA.hashInt(bed, m + 77);
      if (tt - m * L < 0.9 + 1.6 * hash01(len, 1)) return 0;
      return (0.35 + 1.25 * Math.pow(hash01(len, 2), 1.3)) * (0.6 + 0.7 * hash01(bed, 5));
    }

    // ------------------------------------------------------------ the Tors
    // Gritstone stacks, a catch a ledge, with the blocks fallen from them round about and more strewn over the moor.
    tors(x, z, o, room) {
      let y = o[0], clit = 0.14 * this.patch(x, z, 60, 1.7, -0.2, 0.6);
      for (const F of this.near('tor', x, z)) {
        y = Math.max(y, this.stackTop(F, x, z));
        clit = Math.max(clit, F.cl * (1 - smoothstep(F.ax * 0.8, F.Rc, Math.hypot(x - F.x, z - F.z))));
      }
      return room > 0 ? Math.max(y, this.loose('clit', x, z, o[0], clit * room)) : y;
    }
    makeTor(cx, cz, g, u) {
      if (Math.hypot(g[1], g[2]) > 0.5) return null;
      const I = this.patch(cx, cz, 110, 2.3, -0.4, 0.4);
      if (u(3) > 0.35 + 0.6 * I) return null;
      // (now and then a great one, four blocks high: the moor's landmark)
      const great = u(4) < 0.1, R = great ? 7.5 : 2.4 + 3.6 * (0.4 + 0.6 * I) * Math.pow(u(5), 0.7);
      const F = this.stack(cx, cz, g, u, { R, min: 2.2, layers: great ? 4 : 2 + Math.floor(u(6) * 2.99), aspect: 0.5 + 0.4 * u(7), p: 2.1, hl: [1.0, 1.8], shrink: 0.17, joints: u(9) < 0.6 ? 1 : 2 });
      if (F) { F.Rc = F.ax * (2 + 1.2 * u(10)); F.cl = 0.45 + 0.4 * u(11); }
      return F;
    }
    makeClit(i, j, u) {
      const S = LOOSE.clit.S, ax = 0.85 + 0.75 * u(3), x = (i + 0.5 + 0.5 * (u(1) - 0.5)) * S, z = (j + 0.5 + 0.5 * (u(2) - 0.5)) * S;
      return this.block(x, z, ax, ax * (0.6 + 0.4 * u(5)), u(4) * Math.PI, 2.4, qy(this.plain(x, z)[0] + 0.4 + Math.pow(u(6), 1.4)), u(7));
    }

    // ------------------------------------------------------------ the Clints
    // A limestone pavement on level ground: clints between grikes, and shakeholes in the turf.
    clints(x, z, o, room) {
      const sh = this.shakeholeAt(x, z, o[0]);
      if (sh === sh) { o[BARE] = 0; return sh; }
      const slope = Math.hypot(o[1], o[2]), I = room * this.pavement(x, z) * smoothstep(0.48, 0.24, slope);
      if (I < 0.3) return o[0];
      const J = this.jointsAt(x, z), dep = (0.75 + hash01(J.cell, 3)) * smoothstep(0.3, 0.6, I);
      if (dep >= 0.25 && J.grike) { o[BARE] = 0; return qy(o[0] - dep); }
      o[BARE] = smoothstep(0.35, 0.6, I);
      return this.clintTop(J, o[0], slope);
    }
    pavement(x, z) { return this.patch(x, z, 70, 8.1, -0.3, 0.25); }
    // the floor of the shakehole (x, z) is in (h: the ground there), or NaN
    shakeholeAt(x, z, h) {
      for (const F of this.near('shake', x, z)) {
        const r = Math.hypot(x - F.x, z - F.z) / F.R;
        if (r < 1) return F.pot ? (r < 0.8 ? F.floor : h) : qy(h - F.dep * (1 - r * r));
      }
      return NaN;
    }
    // A funnel in the turf, walkable in and out; now and then a pot, steep-sided and two metres down, a catch out.
    makeShake(cx, cz, g, u) {
      if (u(3) > 0.15 + 0.45 * this.pavement(cx, cz)) return null;
      const pot = u(4) < 0.15, R = this.fit(cx, cz, g, pot ? 1.8 + 0.5 * u(5) : 2.5 + 3.5 * u(5));
      if (R < (pot ? 1.6 : 2.2)) return null;
      return pot ? { x: cx, z: cz, R, pot, floor: qy(g[0]) - 2 } : { x: cx, z: cz, R, dep: R * (0.25 + 0.15 * u(6)) };
    }
    // Which clint (x, z) is on, and whether it is in a grike instead (scratch). The master joints run one way, JU apart;
    // cross joints cut each strip between them at spacings of their own; each joint, in lengths of six metres, is shut,
    // a foot wide or two (more often shut where the pavement is big).
    jointsAt(x, z) {
      const th = this.joint + 0.25 * this.N.n2(x / 220 + 3.1, z / 220 - 0.7), c = Math.cos(th), sn = Math.sin(th), U = x * c + z * sn, V = -x * sn + z * c;
      let k = Math.floor(U / JU);
      if (U < this.masterJoint(k)) k--;
      else if (U >= this.masterJoint(k + 1)) k++;
      const L0 = this.masterJoint(k), L1 = this.masterJoint(k + 1), big = this.patch(x, z, 90, -6.2, -0.5, 0.5), strip = PA.hashInt(k + 17, this.seed ^ SALT.strip);
      const Sv = 1.6 + 3.4 * hash01(strip, 1), ov = hash01(strip, 2) * Sv, m = Math.floor((V - ov) / Sv), rv = V - ov - m * Sv, seg = Math.floor(V / 6);
      const J = this.joints, cell = (J.cell = PA.hashInt(strip, m));
      J.grike = U - L0 < this.grike(PA.hashInt(k * 31 + 7, seg + this.seed), 1, big) || L1 - U < this.grike(PA.hashInt((k + 1) * 31 + 7, seg + this.seed), 1, big) ||
        rv < this.grike(cell, 2, big) || Sv - rv < this.grike(PA.hashInt(strip, m + 1), 2, big);
      const mu = (L0 + L1) / 2, mv = ov + (m + 0.5) * Sv;
      J.mx = mu * c - mv * sn; J.mz = mu * sn + mv * c;
      return J;
    }
    masterJoint(k) { return k * JU + (hash01(PA.hashInt(k + 5003, this.seed), 1) - 0.5) * 0.9; }
    // a joint's half width as a grike (its hash hk's n-th draw: shut, a foot wide or two), by how big the pavement is
    grike(hk, n, big) { const q = hash01(hk, n); return GRIKE[q < 0.12 + 0.4 * big ? 0 : q > 0.93 - 0.1 * (1 - big) ? 2 : 1]; }
    // a clint's top: level, at the ground at its middle, a step up or down from its neighbours now and then; on the
    // slope, as the ground lies
    clintTop(J, h, slope) {
      const lev = smoothstep(0.36, 0.16, slope), step = CLINT_STEP[Math.floor(hash01(J.cell, 4) * CLINT_STEP.length)];
      return qy(lerp(h, this.plain(J.mx, J.mz)[0], lev) + step * lev + 0.125);
    }

    // ------------------------------------------------------------ the Slabs
    // What the ice left: whalebacks, lone boulders and mounds.
    slabs(x, z, o, room) {
      let y = o[0], rock = 1;
      for (const F of this.near('ice', x, z)) {
        const v = F.kind === 'erratic' ? this.pieceTop(F, x, z, 1) : F.kind === 'mound' ? this.moundTop(F, x, z, o[0], room) : this.whalebackTop(F, x, z, o[0], room);
        if (v > y) { y = v; rock = F.kind === 'mound' ? 0 : F.kind === 'whaleback' ? 0.85 : 1; }
      }
      o[BARE] = rock;
      return y;
    }
    // a whaleback: p along the way the ice went (-1 at the end it came from, 1 where it left), q across; smooth up to
    // its crest, then flat, then plucked away to a ledge, then sheer
    whalebackTop(F, x, z, h, room) {
      const dx = x - F.x, dz = z - F.z, p = (dx * F.c + dz * F.s) / F.hl, q = (-dx * F.s + dz * F.c) / F.hw;
      if (p <= -1 || p >= 1 || Math.abs(q) >= 1) return -Infinity;
      const along = p < F.crest ? 1 - ((F.crest - p) / (1 + F.crest)) ** 2 : p < 1 - F.pluck ? 1 : F.ledge;
      return this.rise(h, F.H * along * Math.pow(1 - q * q, 0.6) * room);
    }
    // a mound of what the ice pushed: earth and stones, grassed over
    moundTop(F, x, z, h, room) {
      const r2 = ((x - F.x) ** 2 + (z - F.z) ** 2) / (F.R * F.R);
      return r2 >= 1 ? -Infinity : this.rise(h, F.H * (1 - r2) * (1 - r2) * room);
    }
    // the ground h raised by d, to the nearest step; nothing (-Infinity) where that is less than a step
    rise(h, d) { return d < YL ? -Infinity : qy(h + d + 0.125); }
    makeIce(cx, cz, g, u) {
      if (u(3) > 0.4 + 0.55 * this.patch(cx, cz, 85, -3.6, -0.45, 0.35)) return null;
      // (which of the three there are most of comes and goes over the slabs)
      const pick = u(4) + 0.25 * this.N.n2(cx / 140 + 7.7, cz / 140 - 2.2);
      if (pick > 0.5) {
        // (drawn out down the mountain, the way the ice went)
        const hl = this.fit(cx, cz, g, 4 + 4.5 * u(5));
        if (hl >= 3.5) return { kind: 'whaleback', x: cx, z: cz, c: -g[UDIR], s: -g[UDIR + 1], hl, hw: hl * (0.5 + 0.35 * u(6)), H: 1.4 + 1.9 * u(7), crest: 0.45 + 0.25 * u(8), pluck: 0.12 + 0.12 * u(9), ledge: 0.45 + 0.15 * u(10) };
      }
      if (pick > 0.2) {
        // (a catch to get onto; now and then one taller than that)
        const great = u(11) < 0.1, ax = this.fit(cx, cz, g, great ? 2.4 : 1.1 + u(12));
        return ax < 1 ? null : Object.assign(this.block(cx, cz, ax, ax * (0.7 + 0.3 * u(14)), u(13) * Math.PI, 3, qy(g[0] + (great ? 3.8 : 1.8 + 1.5 * u(15))), 0), { kind: 'erratic' });
      }
      const R = this.fit(cx, cz, g, 3 + 4 * u(16));
      return R < 2.5 ? null : { kind: 'mound', x: cx, z: cz, R, H: 0.7 + 1.3 * u(17) };
    }

    // ------------------------------------------------------------ the Blockfield
    // Frost-broken blocks packed edge to edge, the gaps between them sunk; smaller and fewer on steep ground (scree);
    // and castles, square-cut stacks the frost has left standing.
    blocks(x, z, o, room) {
      let y = o[0];
      for (const F of this.near('castle', x, z)) y = Math.max(y, this.stackTop(F, x, z));
      const I = room * this.patch(x, z, 65, -5.5, -0.4, 0.25);
      if (I < 0.15) return y;
      const steep = smoothstep(0.3, 0.6, Math.hypot(o[1], o[2])), sz = 1 - 0.4 * steep, dens = (0.3 + 0.6 * I) * (1 - 0.5 * steep);
      let best = -Infinity;
      for (const B of this.near('block', x, z)) if (B.k <= dens) best = Math.max(best, this.pieceTop(B, x, z, sz) - (1 - sz) * 0.5);
      if (best > -Infinity) return Math.max(y, best);
      if (I <= 0.35 || y > o[0]) return y;
      o[BARE] = 0.3;
      return qy(o[0] - 0.25 - 0.5 * smoothstep(0.35, 0.8, I));
    }
    // a block: squat, each its own height (a step, a vault, now and then a catch), bigger where the field is old
    makeBlock(i, j, u) {
      const S = LOOSE.block.S, x = (i + 0.5 + 0.35 * (u(1) - 0.5)) * S, z = (j + 0.5 + 0.35 * (u(2) - 0.5)) * S, big = 0.6 + 0.5 * this.patch(x, z, 50, 3.3, -0.5, 0.5);
      const ax = (0.8 + 0.4 * u(4)) * big, az = (0.8 + 0.4 * u(5)) * big, rise = Math.min(0.25 + 1.2 * Math.pow(u(6), 1.6), 0.4 + 0.9 * Math.min(ax, az));
      return this.block(x, z, ax, az, u(3) * Math.PI, 12, qy(this.plain(x, z)[0] + rise), u(7));
    }
    makeCastle(cx, cz, g, u) {
      if (u(3) > 0.55 || Math.hypot(g[1], g[2]) > 0.55) return null;
      return this.stack(cx, cz, g, u, { R: 1.8 + 1.6 * u(4), min: 1.6, layers: 2 + Math.floor(u(5) * 2.99), aspect: 0.6 + 0.35 * u(6), p: 7, hl: [1.2, 1.9], shrink: 0.13, joints: 1 + Math.floor(u(9) * 1.99) });
    }

    // ------------------------------------------------------------ the Causeway's columns
    // The column (x, z) is on ({ top, bare }; { strip: true } where the bench is left as it lies; a waymark's mesa where
    // it is of the mesa's cluster), or null in a cleft: the nearest column, cleft from any neighbour of another cluster
    // within half the cleft's width of the joint between them.
    columnOver(x, z) {
      const P = this.columnRaw(x, z);
      // (W.causeway: no slot narrower than a hop: a cleft point with rock on both sides of it within FILL is rock, the
      // nearest column's)
      if (P || !this.T.W.causeway) return P;
      for (const F of [0.25, 0.4, 0.6]) for (const [a, b] of [[F, 0], [0, F], [F * 0.7, F * 0.7], [F * 0.7, -F * 0.7]]) {
        const A = this.columnRaw(x + a, z + b), B = A && this.columnRaw(x - a, z - b);
        if (B) return A.strip ? B : A;
      }
      return null;
    }
    columnRaw(x, z) {
      const row = CC * 0.866, j0 = Math.round(z / row), C = this.cand, D = this.dist;
      let n = 0, A = null, dA = Infinity;
      for (let j = j0 - 2; j <= j0 + 2; j++) {
        const i0 = Math.round(x / CC - (j & 1) * 0.5);
        for (let i = i0 - 2; i <= i0 + 2; i++) {
          const P = this.cached('col', i, j, this.makeCol), d2 = (x - P.x) ** 2 + (z - P.z) ** 2;
          C[n] = P; D[n++] = d2;
          if (d2 < dA) { dA = d2; A = P; }
        }
      }
      const a = this.clusterOf(A);
      for (let k = 0; k < n; k++) if (C[k] !== A && this.clusterOf(C[k]) !== a && (D[k] - dA) / (2 * Math.hypot(C[k].x - A.x, C[k].z - A.z)) < this.cleftWidth(A, C[k]) / 2) return null;
      return a === A.id ? A : this.T.mesas[-2 - a];
    }
    // (a column by a waymark's mesa is of the mesa: worked out here, not kept with the column, since the mesas are
    // laid after the columns are first looked at)
    clusterOf(P) {
      const ms = this.T.mesas;
      if (ms && !P.strip) for (let k = 0; k < ms.length; k++) if (Math.hypot(P.x - ms[k].x, P.z - ms[k].z) < TC.MESA_REACH + 1.2) return -2 - k;
      return P.id;
    }
    cleftWidth(A, B) {
      const h = PA.hashInt(PA.hashInt(Math.min(A.key, B.key), Math.max(A.key, B.key)), this.seed ^ SALT.cleft), K = this.T.W.causeway;
      // (W.causeway: between two big clusters now and then a gap a running jump clears and a stand does not; a hop elsewhere.
      // The width is the cluster pair's, not the column pair's, so one cleft keeps its width along its length)
      if (K) {
        // (and only where the two tops are within K.level of each other, so a full run lands it or catches the lip)
        const a = Math.min(A.id, B.id), b = Math.max(A.id, B.id), hc = PA.hashInt(PA.hashInt(a | 0, b | 0), this.seed ^ SALT.cleft);
        // (K.wideNear: near the way up, between big clusters, more of them, so the way meets a running jump)
        // ([metres, share, big, level]: and there clusters a little smaller and less level count)
        // (and past the shallow start: there the clefts are shallow anyway, and small clusters cut all round leave an open floor)
        const mx = (A.cx + B.cx) / 2, mz = (A.cz + B.cz) / 2;
        const N = K.wideNear && this.T.fieldsReady && this.T.offRoute(mx, mz) < K.wideNear[0] && this.T.bench(mx, mz)[0] >= TC.PLIP + CSTRIP + K.shallow[0] ? K.wideNear : null;
        const big = N ? N[2] : K.big, G = A.cS >= big && B.cS >= big && hash01(hc, 2) < (N ? N[1] : K.wideP) && (N ? Math.abs(this.causewayOff(A) - this.causewayOff(B)) <= N[3] : Math.abs(this.causewayTop(A) - this.causewayTop(B)) <= K.level) ? K.wide : K.hop;
        // (colJitter: and wider or narrower column by column along it, a hop's never under its least; a running gap's only wider)
        const j = K.colJitter ? K.colJitter * (2 * hash01(h, 3) - 1) : 0;
        return G === K.wide ? G[0] + (G[1] - G[0]) * hash01(hc, 1) + Math.abs(j) : Math.max(G[0], G[0] + (G[1] - G[0]) * hash01(hc, 1) + j);
      }
      const G = this.T.W.colGap || CGAP;
      return G[0] + (G[1] - G[0]) * hash01(h, 1);
    }
    // the column of hexagon (i, j): where it stands (truer where the causeway is regular), its cluster and its top
    makeCol(i, j, u) {
      const bx = (i + (j & 1) * 0.5) * CC, bz = j * CC * 0.866, skew = (0.1 + 0.32 * this.patch(bx, bz, 55, 6.6, -0.4, 0.4)) * CC;
      const x = bx + skew * (2 * u(1) - 1), z = bz + skew * (2 * u(2) - 1), T = this.T, g = T.bed(x, z, this.gCol);
      const P = { x, z, key: cellKey(i, j), id: -1, strip: true, top: 0, bare: 1 };
      if (g[5] < 4 || T.fieldAt(x, z, g[4]) !== 'pillars') return P;
      const d = T.benchAt(x, z, g);
      if (d[0] < TC.PLIP + CSTRIP || d[1] < TC.PFOOT + CSTRIP) return P;
      P.strip = false;
      const K = T.W.causeway;
      if (K) { this.colIJ = [i, j]; this.causewayCluster(x, z, u, P); }
      else P.id = this.cluster(x, z, u, P.key);
      // (on steep ground, where the hill already sets each a metre or two over the last, they differ less)
      // (W.causeway: the tops within K.off of the bench, so that the clefts' depth is what sets a wall's height)
      const s = clamp(1 - 2 * Math.hypot(g[1], g[2]), 0.15, 1) * (K ? K.off : 1), off = 0.6 * this.N.n2(x / 24 + 1.9, z / 24 - 4.4) + CO[Math.floor(hash01(P.id, 1) * CO.length)] + CSTEP[Math.floor(u(4) * 4)];
      P.top = qy(g[0] + s * off) - (u(5) < 0.07 && !K ? 1.5 : 0);
      // (W.causeway colStep: each column a step of its own over or under its cluster's, so a top is broken columns and
      // not a floor)
      if (K && K.colStep) P.top += K.colStep[Math.floor(u(7) * K.colStep.length)];
      P.bare = u(6) < 0.6 ? 1 : 0.15;
      return P;
    }
    // which cluster a column at (x, z) is of: the nearest point of a coarse grid (coarser where the causeway is big),
    // unless it stands alone (more often where the causeway is broken up)
    cluster(x, z, u, key) {
      if (u(3) < 0.1 + 0.5 * this.patch(x, z, 45, 9.4, -0.6, 0.6)) return PA.hashInt(key, this.seed ^ SALT.col);
      const S = this.patch(x, z, 70, -2.9, -0.5, 0.5) > 0.5 ? 13 : 7.5, si = Math.floor(x / S), sj = Math.floor(z / S);
      let best = Infinity, id = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const hh = PA.hashInt(PA.hashInt(si + a + 811, sj + b - 409), this.seed + SALT.cluster + S);
        const d = ((si + a + 0.2 + 0.6 * hash01(hh, 1)) * S - x) ** 2 + ((sj + b + 0.2 + 0.6 * hash01(hh, 2)) * S - z) ** 2;
        if (d < best) { best = d; id = hh; }
      }
      return id;
    }

    // W.causeway: which cluster a column at (x, z) is of: the nearest of points scattered over the field, about K.S
    // metres apart (the spacing itself wandering over the field, so the tops are of many sizes); unless, now and then,
    // it stands alone. P gets its id and cS, the spacing where its cluster's point is (how big the cluster is, near enough).
    causewayCluster(x, z, u, P) {
      const K = this.T.W.causeway;
      if (u(3) < K.lone) { P.id = PA.hashInt(P.key, this.seed ^ SALT.col); P.cS = 0; P.cx = x; P.cz = z; return; }
      let N = this.causewayPoint(x, z);
      // (a column whose neighbours are nearly all of one other cluster is of that one: else it is cut away on every side,
      // a shaft a hand wide in the middle of a top)
      const [i, j] = this.colIJ, o = j & 1, nb = [[i - 1, j], [i + 1, j], [i - 1 + o, j - 1], [i + o, j - 1], [i - 1 + o, j + 1], [i + o, j + 1]];
      const n = new Map();
      for (const [a, b] of nb) { const q = this.colXZ(a, b), M = this.causewayPoint(q[0], q[1]), c = n.get(M.id); if (c) c.n++; else n.set(M.id, { n: 1, M }); }
      for (const c of n.values()) if (c.M.id !== N.id && c.n >= 4) N = c.M;
      P.id = N.id; P.cS = N.cS; P.cx = N.cx; P.cz = N.cz;
    }
    // where the column of hexagon (i, j) stands (as makeCol puts it)
    colXZ(i, j) {
      const h = PA.hashInt(PA.hashInt(i + 3571, j - 7919), this.seed + GRID.col.salt), bx = (i + (j & 1) * 0.5) * CC, bz = j * CC * 0.866, skew = (0.1 + 0.32 * this.patch(bx, bz, 55, 6.6, -0.4, 0.4)) * CC;
      return [bx + skew * (2 * hash01(h, 1) - 1), bz + skew * (2 * hash01(h, 2) - 1)];
    }
    // the nearest of the points scattered over the field about K.S apart: { id, cS: the spacing there, cx, cz }
    causewayPoint(x, z) {
      const C = 4, i0 = Math.floor(x / C), j0 = Math.floor(z / C), out = { id: 0, cS: 0, cx: x, cz: z };
      let best = Infinity;
      for (let r = 0; r <= 6 && best > (r - 1) * (r - 1) * C * C; r++) {
        for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
          if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
          const hh = PA.hashInt(PA.hashInt(i0 + a + 811, j0 + b - 409), this.seed + SALT.cluster), px = (i0 + a + hash01(hh, 1)) * C, pz = (j0 + b + hash01(hh, 2)) * C;
          const S = this.causewaySpacing(px, pz);
          if (hash01(hh, 3) > (C * C) / (S * S)) continue;
          const d = (px - x) ** 2 + (pz - z) ** 2;
          if (d < best) { best = d; out.id = hh; out.cS = S; out.cx = px; out.cz = pz; }
        }
      }
      return out;
    }
    // about how high the tops of the cluster of the column P stand (where its point is), kept by the cluster
    causewayTop(P) {
      const M = this.kept.cwTop || (this.kept.cwTop = new Map());
      let v = M.get(P.id);
      if (v === undefined) M.set(P.id, (v = this.T.bed(P.cx, P.cz, this.gCol)[0] + this.causewayOff(P)));
      return v;
    }
    // how far the tops of the cluster of the column P stand over or under the bench, about (where its point is): two
    // clusters whose offsets agree meet about level across the cleft between them, on a slope or not
    causewayOff(P) { return this.T.W.causeway.off * (0.6 * this.N.n2(P.cx / 24 + 1.9, P.cz / 24 - 4.4) + CO[Math.floor(hash01(P.id, 1) * CO.length)]); }
    // how far apart the causeway's clusters are about (x, z)
    causewaySpacing(x, z) { const S = this.T.W.causeway.S; return S[0] + (S[1] - S[0]) * this.patch(x, z, 60, 5.3, -0.5, 0.5); }

    // (what was kept from ground asked for at points of its own, while the island was being laid out, is let go)
    forget() { this.kept = {}; }
  }

  PA.FellLand = FellLand;
})(typeof globalThis !== 'undefined' ? globalThis : this);
