// kit_iron.js — the Iron era's objects: ships, cranes, docks, stacks and sheds, each drawn from its own ranges, each
// saying which of its faces are there to be moved on (tops, lips, walls, ladders, bars, galleries, crawls) so that a
// zone can claim them for its route. Pure.
//
// An object is built in a frame of its own: s along it, t across it, y up from the water (or the ground it stands on).
// It is boxes: cells of the mountain's grid (0.5 x 0.5 x 0.25) in a material, thin boxes (rungs, bars: hands and feet
// only), and solid boxes of their own (boards, posts), with what is only to be seen (rigging, bracing, wheels) as props.
// Every top edge with air in front of it is a hold, so whatever is not a role is drawn without one: hulls narrow
// downward, glazing is flush, caps overhang, and anything else reachable is declared.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp } = PA;
  const XZ = 0.5, YL = 0.25, PITCH = PA.Prims ? PA.Prims.PITCH : 0.7, SITE = 24;
  const W1 = (v) => Math.round(v), sn = (v) => Math.round(v / XZ) * XZ, fl = (v) => Math.floor(v / XZ + 1e-6) * XZ, qy = (v) => Math.round(v / YL) * YL;

  // what each verb's lip, rung, wall or gap asks (prims.js: easy to hard), with the pitches of rungs and bars
  const PB = PA.Prims ? PA.Prims.BANDS : null, span = (v, d) => (PB && PB[v] ? [PB[v].easy[0], PB[v].hard[1]] : d);
  const BAND = {
    V: span('V', [0.75, 1.25]), C: span('C', [1.75, 2.9]), K: span('K', [3.4, 3.75]), Cr: span('Cr', [1.0, 1.25]), Lo: [0.5, 1.0],
    F: [0.6, 0.75], Ba: [0.6, 0.9], WR: PB ? PB.WR.wall : [4.5, 5.0], WJ: PB ? [PB.WJ.easy[0], PB.WJ.hard[1]] : [3.5, 4.0], WJh: PB ? PB.WJ.at - 0.5 : 4.5,
  };
  const lipVerbs = (h) => ['V', 'C', 'K'].filter((v) => h >= BAND[v][0] - 1e-6 && h <= BAND[v][1] + 1e-6);

  // materials: what the era calls them -> the engine's material and tone; fb, the stone tone standing in for it until
  // the engine has material cells
  const MAT = {
    plate: { m: 'plate', tone: 0, fb: 3 }, black: { m: 'plate', tone: 5, fb: 3 }, oxide: { m: 'plate', tone: 1, fb: 5 },
    yellow: { m: 'plate', tone: 2, fb: 1 }, oxblood: { m: 'plate', tone: 3, fb: 5 }, deck: { m: 'plate', tone: 4, fb: 6 },
    rust: { m: 'iron', tone: 3, fb: 7 }, pale: { m: 'lime', tone: 0, fb: 4 },
    box1: { m: 'plate', tone: 6, fb: 2 }, box2: { m: 'plate', tone: 7, fb: 5 }, box3: { m: 'plate', tone: 1, fb: 3 }, box4: { m: 'plate', tone: 3, fb: 6 },
    iron: { m: 'iron', tone: 0, fb: 3 }, brick: { m: 'brick', tone: 0, fb: 5 }, soot: { m: 'brick', tone: 3, fb: 7 },
    glass: { m: 'glass', tone: 0, fb: 3 }, stone: { m: 'stone', tone: 0, fb: 0 }, lime: { m: 'lime', tone: 1, fb: 4 }, slate: { m: 'iron', tone: 4, fb: 7 }, moss: { m: 'turf', tone: 4, fb: 1 },
  };
  const cellOf = (name) => {
    const M = MAT[name] || MAT.plate;
    if (PA.cell && PA.MAT && PA.MAT[M.m] !== undefined) return PA.cell(PA.MAT[M.m], M.tone);
    return (PA.Ruins ? PA.Ruins.STONE : 4) + M.fb;
  };

  // ------------------------------------------------------------ one object as it is drawn
  class Obj {
    constructor(kind, seed, P, want) {
      this.kind = kind; this.seed = seed >>> 0; this.r = new PA.RNG(seed); this.P = Object.assign({}, P); this.want = want || [];
      this.boxes = []; this.roles = []; this.parts = []; this.lamps = []; this.sea = false;
    }
    has(v) { return this.want.includes(v); }
    // cells (snapped to the grid), air (cut out of cells drawn before), thin boxes, solid boxes of their own
    grid(...v) { for (let i = 0; i < v.length; i++) if (Math.abs(v[i] - (i < 4 ? sn(v[i]) : qy(v[i]))) > 1e-6) { this.offgrid = (this.offgrid || 0) + 1; return; } }
    // (slab: [ns, nt], tops to be held, never stood on, sliding that way)
    c(s0, s1, t0, t1, y0, y1, m, slab) { this.grid(s0, s1, t0, t1, y0, y1); s0 = sn(s0); s1 = sn(s1); t0 = sn(t0); t1 = sn(t1); y0 = qy(y0); y1 = qy(y1); if (s1 > s0 && t1 > t0 && y1 > y0) this.boxes.push(Object.assign({ k: 'c', s0, s1, t0, t1, y0, y1, m: m || 'plate' }, slab ? { slab } : {}, this.tag ? { tag: this.tag } : {})); }
    a(s0, s1, t0, t1, y0, y1) { this.grid(s0, s1, t0, t1, y0, y1); s0 = sn(s0); s1 = sn(s1); t0 = sn(t0); t1 = sn(t1); y0 = qy(y0); y1 = qy(y1); if (s1 > s0 && t1 > t0 && y1 > y0) this.boxes.push({ k: 'a', s0, s1, t0, t1, y0, y1 }); }
    t(s0, s1, t0, t1, y0, y1, kind) { this.boxes.push({ k: 't', s0: Math.min(s0, s1), s1: Math.max(s0, s1), t0: Math.min(t0, t1), t1: Math.max(t0, t1), y0, y1, kind: kind || 'rung' }); }
    x(s0, s1, t0, t1, y0, y1, kind, sides, m) { this.boxes.push(Object.assign({ k: 'x', s0: Math.min(s0, s1), s1: Math.max(s0, s1), t0: Math.min(t0, t1), t1: Math.max(t0, t1), y0, y1, kind: kind || 'beam', sides }, m ? { m } : {}, this.tag ? { tag: this.tag } : {})); }
    // to be seen only: p, q as [s, y, t]
    pole(p, q, r, m) { this.parts.push(Object.assign({ k: 'pole', p, q, r: r || 0.04, m: m || 'iron' }, this.tag ? { tag: this.tag } : {})); }
    pbox(s0, s1, t0, t1, y0, y1, m) { this.parts.push({ k: 'box', s0, s1, t0, t1, y0, y1, m: m || 'iron' }); }
    lamp(s, y, t, light) { this.lamps.push(Object.assign({ s, y, t, light: light || 'arc' }, this.tag ? { tag: this.tag } : {})); }
    // the roles
    role(type, o) { const R = Object.assign({ type }, o); this.roles.push(R); return R; }
    top(s0, s1, t0, t1, y, o) { return this.role('top', Object.assign({ s0, s1, t0, t1, y, y1: y, verbs: ['H', 'LJ'] }, o)); }
    lip(axis, e, n, lo, hi, y, base, o) { return this.role('lip', Object.assign({ axis, e, n, lo, hi, y, base, verbs: base === null ? ['C', 'K'] : lipVerbs(y - base) }, o)); }
    wall(axis, e, n, lo, hi, y0, y1, o) {
      const R = this.role('wall', Object.assign({ axis, e, n, lo, hi, y0, y1, verbs: ['WR'] }, o));
      R.verbs = R.verbs.filter((v) => (v === 'WR' ? y1 - y0 >= BAND.WR[0] - 1e-6 : v === 'WJ' ? y1 - y0 >= BAND.WJh - 1e-6 : true));
      return R;
    }
    // a ladder up a face (axis: the face's plane is s = e or t = e; n: the way out of it), rungs from c0 to c1 across
    ladder(axis, e, n, c0, c1, y0, y1, o) {
      o = o || {};
      if (o.exit) y0 = Math.min(y0, -1);
      const pitch = o.pitch || PITCH, at = (y) => (o.inset && !(y > o.shut) ? [e - n * 0.1, e] : [e + n * 0.02, e + n * 0.12]), A = at(y0)[0], B = at(y0)[1];
      const put = (a0, a1, y, h) => { const [p, q] = at(y); return axis === 's' ? this.t(p, q, a0, a1, y - h, y) : this.t(a0, a1, p, q, y - h, y); };
      let y = y1 - pitch, n0 = 0;
      for (; y >= y0 - 1e-6; y -= pitch) { put(c0, c1, y, 0.06); n0++; }
      if (!o.bare) for (const sd of [c0 - 0.05, c1]) this.pole(axis === 's' ? [(A + B) / 2, y + pitch - 0.3, sd + 0.025] : [sd + 0.025, y + pitch - 0.3, (A + B) / 2], axis === 's' ? [(A + B) / 2, y1 - 0.3, sd + 0.025] : [sd + 0.025, y1 - 0.3, (A + B) / 2], 0.025);
      return this.role('ladder', Object.assign({ axis, e, n, lo: c0, hi: c1, y0: y + pitch - 0.06, y1: y1 - pitch, top: y1, pitch, rungs: n0, verbs: ['F'], exit: !!o.exit }, o.top !== undefined ? { top: o.top } : {}));
    }
    // monkey rungs along a run (axis s: the run along s, at t = c), each rung w wide across it, deep enough to close
    // the whole hand on (as a ladder's)
    bars(axis, c, lo, hi, y, o) {
      o = o || {};
      const pitch = o.pitch || PITCH, w = o.w || 0.5, out = [];
      for (let a = lo; a <= hi + 1e-6; a += pitch) {
        if (axis === 's') this.t(a - 0.05, a + 0.05, c - w / 2, c + w / 2, y - 0.06, y); else this.t(c - w / 2, c + w / 2, a - 0.05, a + 0.05, y - 0.06, y);
        out.push(a);
      }
      return this.role('bar', { axis, c, lo, hi: out[out.length - 1], y, pitch, w, verbs: o.verbs || ['Ba'] });
    }
    // wet: it stands in the sea
    wet() { this.sea = true; return this; }
    done() {
      const tags = new Set();
      for (const R of this.roles) for (const v of R.verbs || []) tags.add(v);
      this.provides = [...tags].sort();
      this.missing = this.want.filter((v) => !tags.has(v));
      let s0 = 1e9, s1 = -1e9, t0 = 1e9, t1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const b of this.boxes) if (b.k !== 'a') { s0 = Math.min(s0, b.s0); s1 = Math.max(s1, b.s1); t0 = Math.min(t0, b.t0); t1 = Math.max(t1, b.t1); y0 = Math.min(y0, b.y0); y1 = Math.max(y1, b.y1); }
      this.bbox = { s0, s1, t0, t1, y0, y1 };
      delete this.r;
      return this;
    }
  }

  // ------------------------------------------------------------ shared shapes
  // A hull: for each 0.5 m column along s, layers up from the keel, each no wider than the one above it (so nothing on
  // its sides is a top), pointed at the bow, rounded at the stern, the deck rising forward and aft.
  // o: s0, L, hw (half beam), deck, keel, bow, stern (lengths of the run in), rake (bow, m per m down), rakeA (stern),
  // sheer, sheerA (rise of the deck at the ends), m, boot ([material, up to y]), bulwark (height), inv (upside down)
  function hull(b, o) {
    const s0 = o.s0 || 0, L = o.L, hw = o.hw, keel = o.keel, bow = o.bow || L * 0.2, stern = o.stern || L * 0.12;
    const deckAt = (s) => {
      const u = (s - s0) / L;
      return qy(o.deck + (o.sheer || 0) * Math.pow(Math.max(0, (u - 0.6) / 0.4), 2) + (o.sheerA || 0) * Math.pow(Math.max(0, (0.25 - u) / 0.25), 2));
    };
    const hb = Math.min(2.5, (o.deck - keel) * 0.45), gang = (s) => o.gang && s + XZ > o.gang[0] && s < o.gang[1];
    const exact = (sc, y, dk) => {
      const xb = (sc - (s0 + L - bow)) / Math.max(0.5, bow - (o.rake || 0) * (dk - y)), xs = (s0 + stern - sc) / Math.max(0.5, stern - (o.rakeA || 0) * (dk - y));
      const fb = xb > 0 ? Math.max(0, 1 - Math.pow(xb, o.bowP || 2)) : 1, fs = xs > 0 ? Math.sqrt(Math.max(0, 1 - xs * xs)) : 1;
      const g = y >= keel + hb ? 1 : 0.3 + 0.7 * Math.sqrt(Math.max(0, 1 - Math.pow((keel + hb - y) / hb, 2)));
      return xb >= 1 ? 0 : hw * fb * fs * g;
    };
    const half = (sc, y, dk) => fl(exact(sc, y, dk));
    const rim = [];
    for (let s = s0; s < s0 + L - 1e-6; s += XZ) {
      const sc = s + XZ / 2, dk = deckAt(sc);
      if (o.cut !== undefined && s >= o.cut - 1e-6) { rim.push({ s, w: exact(sc, dk - YL / 2, dk), y: dk }); continue; }
      let run = null;
      const flush = () => { if (run) { b.tag = 'hull'; b.c(s, s + XZ, -run.w, run.w, run.y0, run.y1, run.m); b.tag = null; } run = null; };
      for (let y = keel; y < dk - 1e-6; y += YL) {
        const w = half(sc, y + YL / 2, dk), m = o.boot && y < o.boot[1] - 1e-6 ? o.boot[0] : o.m;
        if (w < XZ) { flush(); continue; }
        if (run && run.w === w && run.m === m) run.y1 = y + YL;
        else { flush(); run = { w, m, y0: y, y1: y + YL }; }
      }
      flush();
      const w = half(sc, dk - YL / 2, dk);
      rim.push({ s, w, y: dk });
      if (o.bulwark && w >= 1 && !gang(s)) { b.tag = 'bulwark'; b.c(s, s + XZ, -w, -w + XZ, dk, dk + o.bulwark, o.bulm || o.m); b.c(s, s + XZ, w - XZ, w, dk, dk + o.bulwark, o.bulm || o.m); b.tag = null; }
    }
    return { deckAt, half: (sc, y) => half(sc, y, deckAt(sc)), exact: (sc, y) => exact(sc, y, deckAt(sc)), bilge: keel + hb, rim, top: Math.max(...rim.map((q) => q.y)) };
  }

  // portholes or windows flush in a face (glazing as cells of glass where the plating was: nothing to hold)
  function glaze(b, axis, e, n, lo, hi, y0, y1, o) {
    o = o || {};
    const w = o.w || 0.5, h = o.h || 0.5, ds = o.ds || 1.5, dy = o.dy || 3, m = o.m || 'glass', cut = n > 0 ? [e - XZ, e] : [e, e + XZ];
    for (let y = y0; y + h <= y1 + 1e-6; y += dy) for (let a = lo; a + w <= hi + 1e-6; a += ds) {
      if (axis === 's') b.c(cut[0], cut[1], a, a + w, y, y + h, m); else b.c(a, a + w, cut[0], cut[1], y, y + h, m);
    }
  }
  // a box of a deckhouse or cabin: its roof a top and its faces lips from the deck it stands on
  function house(b, s0, s1, t0, t1, y0, h, o) {
    o = o || {};
    const m = o.m || 'pale', y1 = qy(y0 + h), tg = b.tag;
    b.tag = o.tag || 'house';
    b.c(s0, s1, t0, t1, y0, y1, m);
    if (o.windows !== false) {
      const wy = y0 + 1.25;
      glaze(b, 's', s1, 1, t0 + 0.5, t1 - 0.5, wy, Math.min(wy + 0.75, y1 - 0.5), { h: 0.75, ds: 1 });
      glaze(b, 't', t0, -1, s0 + 0.5, s1 - 1, wy, Math.min(wy + 0.5, y1 - 0.5), { ds: 1.5 });
      glaze(b, 't', t1, 1, s0 + 0.5, s1 - 1, wy, Math.min(wy + 0.5, y1 - 0.5), { ds: 1.5 });
      if (o.door !== false) b.c(s0 + 0.5, s0 + 1.5, t1 - XZ, t1, y0, y0 + 2, 'black');
    }
    b.tag = tg;
    const tp = b.top(s0, s1, t0, t1, y1, { rest: s1 - s0 >= 3.9 && t1 - t0 >= 3.9, verbs: ['H', 'LJ', 'rest'] });
    const base = o.base === undefined ? y0 : o.base;
    for (const [axis, e, n, lo, hi] of [['s', s1, 1, t0, t1], ['s', s0, -1, t0, t1], ['t', t0, -1, s0, s1], ['t', t1, 1, s0, s1]]) if (!(o.skip || []).includes(axis + n)) b.lip(axis, e, n, lo, hi, y1, base);
    return tp;
  }
  // stanchions and a rail along the deck's edges (outside a gangway), and the stem at the bow: to be seen
  function rails(b, H, G, dy, stem) {
    const st = H.rim.filter((q, i) => i % 3 === 1 && q.w >= 1 && (!G || q.s + XZ <= G[0] - 0.5 || q.s >= G[1] + 0.5)), y = (q) => q.y + (dy || 0);
    for (const q of st) for (const k of [-1, 1]) b.pole([q.s + 0.25, y(q), k * (q.w - 0.1)], [q.s + 0.25, y(q) + 1, k * (q.w - 0.1)], 0.03, 'iron');
    for (let i = 1; i < st.length; i++) if (st[i].s - st[i - 1].s < 1.6) for (const k of [-1, 1]) b.pole([st[i - 1].s + 0.25, y(st[i - 1]) + 1, k * (st[i - 1].w - 0.1)], [st[i].s + 0.25, y(st[i]) + 1, k * (st[i].w - 0.1)], 0.025, 'iron');
    if (stem) { const q = H.rim[H.rim.length - 1], top = y(q) + 0.5; b.pole([q.s + 0.4, top, 0], [q.s + 0.4 - top * stem, 0, 0], 0.12, 'black'); }
  }
  // a funnel: an oval of cells, its top a perch, a dark band at the head
  function funnel(b, sc, tc, y0, h, len, wd, m) {
    const y1 = qy(y0 + h), hs = fl(len / 2), ht = fl(wd / 2), tg = b.tag;
    b.tag = 'funnel';
    for (let s = -hs; s < hs - 1e-6; s += XZ) {
      const u = (s + XZ / 2) / hs, w = Math.max(XZ, fl(ht * Math.sqrt(Math.max(0, 1 - u * u)) + 0.25));
      b.c(sc + s, sc + s + XZ, tc - w, tc + w, y0, y1 - 0.75, m || 'oxblood');
      b.c(sc + s, sc + s + XZ, tc - w, tc + w, y1 - 0.75, y1, 'black');
    }
    b.tag = tg;
    b.top(sc - hs, sc + hs, tc - ht - 0.5, tc + ht + 0.5, y1, { verbs: ['perch'] });
    if (len >= 3) for (const k of [-1, 1]) b.wall('t', tc + k * ht, k, sc - hs * 0.5, sc + hs * 0.5, y0, y1, { verbs: ['WR'] });
    return y1;
  }
  // a mast: a column of cells up from a deck, its head out of reach, with a crosstree and stays to be seen
  function mast(b, s, t, y0, h, stays) {
    const tg = b.tag;
    b.tag = 'mast';
    b.x(s + 0.05, s + 0.45, t + 0.05, t + 0.45, y0, y0 + h, 'post', 0);
    const top = y0 + h, cs = s + 0.25, ct = t + 0.25;
    b.pole([cs, top - 1.5, ct - 1.25], [cs, top - 1.5, ct + 1.25], 0.05, 'iron');
    for (const [ps, pt, py] of stays || []) b.pole([cs, top - 0.2, ct], [ps, py, pt], 0.02, 'rope');
    b.tag = tg;
    return top;
  }
  // welded rungs up a hull's side out of the sea (exits), every 8 m or less along it
  // (or at the stations b.P.rungs asks for, up to the deck)
  function sideRungs(b, rim, s0, s1, every, over) {
    const out = [], n = Math.max(1, Math.ceil((s1 - s0) / every)), at = b.P.rungs || Array.from({ length: n }, (_, i) => sn(s0 + ((s1 - s0) * (i + 0.5)) / n) + XZ / 2);
    for (const sc of at) {
      const q = rim.find((p) => Math.abs(p.s + XZ / 2 - sc) < 0.01) || rim[Math.floor(rim.length / 2)];
      for (const n2 of [-1, 1]) out.push(b.ladder('t', n2 * q.w, n2, sc - 0.25, sc + 0.25, -0.45, q.y + (b.P.rungs ? 0 : typeof over === 'function' ? over(q) : over || 0), { exit: true }));
    }
    return out;
  }
  // a round body about (sc, tc): each 0.5 m column across it in runs as wide as rf(y) at its height, in mf(y)
  function round(b, sc, tc, rf, y0, y1, mf) {
    const M = typeof mf === 'function' ? mf : () => mf, F = typeof rf === 'function' ? rf : () => rf;
    let R = 0;
    for (let y = y0; y < y1 - 1e-6; y += YL) R = Math.max(R, F(y + YL / 2));
    for (let s = -Math.ceil(R / XZ) * XZ; s < R - 1e-6; s += XZ) {
      const u = s + XZ / 2;
      let run = null;
      const flush = () => { if (run) b.c(sc + s, sc + s + XZ, tc - run.w, tc + run.w, run.y0, run.y1, run.m); run = null; };
      for (let y = y0; y < y1 - 1e-6; y += YL) {
        const rr = F(y + YL / 2), w = fl(Math.sqrt(Math.max(0, rr * rr - u * u)) + 0.25), m = M(y + YL / 2);
        if (w < XZ) { flush(); continue; }
        if (run && run.w === w && run.m === m) run.y1 = y + YL; else { flush(); run = { w, m, y0: y, y1: y + YL }; }
      }
      flush();
    }
  }
  // a wheel standing in the s-y plane, t0..t1 thick, its centre at (sc, cy): a rim th deep, or solid (th 0)
  function wheel(b, sc, cy, R, th, t0, t1, m) {
    for (let s = -Math.ceil(R / XZ) * XZ; s < R - 1e-6; s += XZ) {
      const u = Math.abs(s + XZ / 2), yo = Math.sqrt(Math.max(0, R * R - u * u)), ri = R - th, yi = th && u < ri ? Math.sqrt(ri * ri - u * u) : 0;
      if (yo < 0.2) continue;
      if (yi > 0) { b.c(sc + s, sc + s + XZ, t0, t1, qy(cy - yo), qy(cy - yi), m); b.c(sc + s, sc + s + XZ, t0, t1, qy(cy + yi), qy(cy + yo), m); }
      else b.c(sc + s, sc + s + XZ, t0, t1, qy(cy - yo), qy(cy + yo), m);
    }
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; b.pole([sc, cy, (t0 + t1) / 2], [sc + Math.cos(a) * (R - th), cy + Math.sin(a) * (R - th), (t0 + t1) / 2], 0.06, 'iron'); }
  }
  // a pyramid (or along s a ridge, ws > wt) in layers stepping in 0.5 every rise; returns its top
  function spire(b, sc, tc, ws, wt, y0, rise, m) {
    let y = y0;
    for (; ws >= XZ - 1e-6 && wt >= XZ - 1e-6; ws -= XZ, wt -= XZ) { b.c(sc - ws, sc + ws, tc - wt, tc + wt, y, qy(y + rise), m); y = qy(y + rise); }
    return y;
  }
  // a pitched roof along s over s0..s1, from half-width w at y0, stepping in 0.5 every rise
  function roof(b, s0, s1, tc, w, y0, rise, m) {
    let y = y0;
    for (; w >= XZ - 1e-6; w -= XZ) { b.c(s0, s1, tc - w, tc + w, y, qy(y + rise), m); y = qy(y + rise); }
    return y;
  }
  // a member rising or falling along s, t0..t1 across, its top at yAt(s), h deep: held in thin slices (solid, unseen) and
  // drawn as one straight beam over them (m: a prop's material)
  function slant(b, s0, s1, t0, t1, yAt, h, m) {
    for (let s = s0; s < s1 - 1e-6; s += 0.25) { const z = Math.min(s1, s + 0.25), a = yAt(s), c = yAt(z); b.x(s, z, t0, t1, Math.min(a, c) - h, Math.max(a, c), 'trim', 0); }
    const a = [s0, yAt(s0) - h / 2, (t0 + t1) / 2], z = [s1, yAt(s1) - h / 2, (t0 + t1) / 2], d = [z[0] - a[0], z[1] - a[1], 0], l = Math.hypot(d[0], d[1]) || 1;
    b.parts.push({ k: 'obox', p: [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2, a[2]], u: [d[0] / l, d[1] / l, 0], v: [0, 0, 1], hu: l / 2 + 0.05, hv: (t1 - t0) / 2, th: h * Math.abs(d[0] / l), m: m || 'iron' });
  }
  // a lattice leg's diagonal bracing in the panels of a face, to be seen
  function brace(b, axis, e, lo, hi, ys, r) {
    for (let i = 1; i < ys.length; i++) {
      const [a, z] = i % 2 ? [lo, hi] : [hi, lo];
      if (axis === 's') b.pole([e, ys[i - 1], a], [e, ys[i], z], r || 0.04, 'iron'); else b.pole([a, ys[i - 1], e], [z, ys[i], e], r || 0.04, 'iron');
    }
  }
  // girts round a square of legs (half-widths ws, wt) at each height: bands of cells along the faces
  function girts(b, ws, wt, ys, m, th) {
    for (const y of ys) {
      const y1 = qy(y + (th || XZ));
      b.c(-ws, ws, -wt, -wt + XZ, y, y1, m); b.c(-ws, ws, wt - XZ, wt, y, y1, m);
      b.c(-ws, -ws + XZ, -wt, wt, y, y1, m); b.c(ws - XZ, ws, -wt, wt, y, y1, m);
    }
  }

  // ------------------------------------------------------------ the catalogue
  const K = {};

  // a lighter: a dumb barge, flat-decked, raked at both ends; a top to hop to (a rest if it is broad enough)
  K.lighter = (b) => {
    const r = b.r, P = b.P, L = P.L || sn(r.range(6, 10)), W = P.W || r.pick([3, 4]), deck = qy(P.deck !== undefined ? P.deck : r.range(1.5, 3)), hw = W / 2;
    b.wet();
    const H = hull(b, { L, hw, deck: deck - YL, keel: -1.25, bow: P.round ? 1.5 : 0.75, stern: P.round ? 1.25 : 0.75, rake: 0.8, rakeA: 0.8, m: r.pick(['plate', 'black']), boot: ['oxide', 0.5] }), G = P.gang, clear = (a, z) => !G || z <= G[0] || a >= G[1];
    // a rubbing band round the deck edge, the deck's own top layer standing out over the side
    b.tag = 'hull';
    for (const q of H.rim) { b.c(q.s, q.s + XZ, -q.w, q.w, deck - YL, deck, 'oxide'); b.c(q.s, q.s + XZ, -q.w - XZ, -q.w, deck - YL, deck, 'black'); b.c(q.s, q.s + XZ, q.w, q.w + XZ, deck - YL, deck, 'black'); }
    b.tag = null;
    if (P.rails) rails(b, H, G, YL);
    for (const s of [0.5, L - 1]) if (clear(s, s + XZ)) for (const t of [-hw + 0.5, hw - 1]) b.c(s, s + XZ, t, t + XZ, deck, deck + 0.5, 'black');
    // a hold amidships, its coaming a kerb high, boarded over
    // (or, with a gangway across her, in the longer part beside it: a coaming to the knee and a tarpaulin over it)
    const hold = G ? [[1.5, G[0] - 1], [G[1] + 1, L - 1.5]].sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0].map(sn) : null;
    if (hold && hold[1] - hold[0] >= 2.5) { b.c(hold[0], hold[1], -hw + 1, hw - 1, deck, deck + 0.75, 'oxide'); b.c(hold[0] + 0.5, hold[1] - 0.5, -hw + 1.5, hw - 1.5, deck + 0.75, deck + 1, 'pale'); }
    else if (W >= 4 && clear(1.5, L - 1.5)) { b.c(1.5, L - 1.5, -hw + 0.5, hw - 0.5, deck, deck + 0.5, 'oxide'); b.c(2, L - 2, -hw + 1, hw - 1, deck + 0.25, deck + 0.5, 'deck'); }
    b.top(0, L, -hw - XZ, hw + XZ, deck, { y1: deck + 0.5, rest: L >= 4 && W >= 4, verbs: L >= 4 && W >= 4 ? ['H', 'LJ', 'rest'] : ['H', 'LJ'] });
    for (const q of [[0, -1], [L, 1]]) b.lip('s', q[0], q[1], -hw, hw, deck, null, { verbs: ['C'] });
    const n = Math.max(1, Math.ceil(L / 8));
    for (const sc of P.rungs || Array.from({ length: n }, (_, i) => sn((L * (i + 0.5)) / n))) for (const k of [-1, 1]) b.ladder('t', k * (hw + XZ), k, sc - 0.25, sc + 0.25, -0.45, deck, { exit: true });
    // a mooring rope off the bow to be seen
    b.pole([L - 0.75, deck + 0.4, hw - 0.75], [L + 2.5, 0, hw + 1.5], 0.03, 'rope');
  };

  // a tug: short and deep, her deckhouse and wheelhouse forward of amidships (or wherever a gangway across her leaves
  // room), a fat funnel, a towing hook aft, tyres hung down her sides
  K.tug = (b) => {
    const r = b.r, P = b.P, L = P.L || sn(r.range(9, 13)), W = P.W || r.pick([4, 5]), deck = qy(P.deck !== undefined ? P.deck : r.range(1.5, 2.75)), hw = W / 2, G = P.gang, clear = (a, z) => !G || z <= G[0] || a >= G[1];
    b.wet();
    const H = hull(b, { L, hw, deck, keel: -2, bow: L * 0.3, stern: L * 0.15, rake: 0.7, rakeA: 0.5, sheer: P.sheer || 0.75, sheerA: 0.25, m: P.m || 'black', boot: ['oxblood', 0.75], bulwark: 0.5, gang: G });
    b.top(0, L, -hw, hw, H.deckAt(L * 0.5), { y1: H.top + 0.5, rest: W >= 4, verbs: ['H', 'LJ', 'rest'] });
    if (P.rails) rails(b, H, G, 0, 0.5);
    const hl = sn(clamp(L * 0.3, 3, 4.5)), at = [sn(L * 0.4), G ? sn(G[1] + 1) : 0, G ? sn(G[0] - 1 - hl) : 0].find((a) => a >= sn(L * (G ? 0.05 : 0.15)) && a + hl <= sn(L * (G ? 0.8 : 0.72)) && clear(a - 1, a + hl + 1));
    if (at !== undefined && hw >= 2) {
      const dY = H.deckAt(at + hl / 2), h = qy(P.house || r.range(2.25, 2.5));
      house(b, at, at + hl, -hw + 1, hw - 1, dY, h, { m: 'pale', base: dY });
      const whY = qy(dY + h);
      house(b, at + hl - 2, at + hl - 0.5, -1, 1, whY, 2, { m: 'pale', door: false, tag: 'wheel' });
      if (hl - 2 >= 1.5) funnel(b, sn(at + (hl - 2) / 2), 0, whY, qy(r.range(1.75, 2.25)), Math.min(2, hl - 2), 1.5, P.fm || r.pick(['oxblood', 'black', 'yellow']));
      mast(b, at + hl - 1.5, 0, whY + 2, 3, [[L, 0.25, H.top], [0.5, 0.25, H.top]]);
      b.tag = 'mast'; b.lamp(at + hl - 1.25, whY + 5.2, 0.25, 'riding'); b.tag = null;
    }
    // the towing hook on its arch aft, tyres down her sides
    const ty = H.deckAt(L * 0.12);
    b.pole([L * 0.12, ty, -hw + 0.4], [L * 0.12, ty + 1.6, 0], 0.07, 'iron'); b.pole([L * 0.12, ty, hw - 0.4], [L * 0.12, ty + 1.6, 0], 0.07, 'iron'); b.pole([L * 0.12, ty + 1.6, 0], [L * 0.12 + 0.3, ty + 1.1, 0], 0.05, 'iron');
    for (let s = 1.5; s < L - 2; s += 2) if (clear(s - 0.5, s + 0.5)) for (const k of [-1, 1]) b.pole([s, ty - 0.2, k * (hw + 0.15)], [s, ty - 0.75, k * (hw + 0.15)], 0.22, 'black');
    sideRungs(b, H.rim, sn(L * 0.2), sn(L * 0.75), 8, 0.5);
  };

  // a coaster: a little steamer, well deck between a forecastle and a deckhouse aft, hatch coamings to vault, a derrick
  // swung out over the side to monkey along, a tall thin funnel
  K.coaster = (b) => {
    const r = b.r, P = b.P, L = P.L || sn(r.range(14, 24)), W = P.W || r.pick([5, 6, 7]), deck = qy(P.deck !== undefined ? P.deck : r.range(3, 5)), hw = W / 2;
    b.wet();
    const G = P.gang, clear = (a, z) => !G || z <= G[0] || a >= G[1];
    const H = hull(b, { L, hw, deck, keel: -2.25, bow: L * 0.22, stern: L * 0.1, rake: 0.8, rakeA: 0.6, sheer: 0.5, sheerA: 0.25, m: P.m || r.pick(['black', 'plate']), boot: ['oxblood', 0.75], bulwark: 0.5, gang: G });
    // the forecastle: the bow raised a catch above the well deck
    const fc = qy(P.fc !== undefined ? P.fc : r.range(1.75, 2.25)), fcS = sn(L * r.range(0.8, 0.84));
    for (const q of H.rim) if (q.s >= fcS && q.w >= XZ) b.c(q.s, q.s + XZ, -q.w, q.w, q.y, q.y + fc, P.m || 'black');
    const fcY = H.deckAt(fcS + 0.25) + fc;
    b.top(fcS, L, -hw, hw, fcY, { y1: H.top + fc });
    b.lip('s', fcS, -1, -hw + 0.5, hw - 0.5, fcY, H.deckAt(fcS - 0.25));
    // the deck from the stern to the forecastle
    b.top(0, fcS, -hw, hw, H.deckAt(L * 0.5), { y1: Math.max(...H.rim.filter((q) => q.s < fcS).map((q) => q.y)) + 0.5, rest: W >= 4, verbs: ['H', 'LJ', 'rest'] });
    // the deckhouse aft, the wheelhouse on it set back from its front, the funnel behind
    const dh = qy(P.house || r.range(2.5, 3.75)), dh0 = sn(L * 0.1), dh1 = sn(dh0 + r.range(4, 5.5)), dY = H.deckAt(dh1 + 0.25);
    if (P.rails) rails(b, H, G, 0, 0.6);
    house(b, dh0, dh1, -hw + 1, hw - 1, dY, dh, { m: 'pale', base: dY });
    const whY = qy(dY + dh), wh = qy(r.range(2, 2.25));
    house(b, dh1 - 2, dh1 - 0.5, -1, 1, whY, wh, { m: 'pale', door: false, tag: 'wheel' });
    funnel(b, dh0 + 1, 0, whY, qy(r.range(4.5, 5.5)), 1, 1, P.fm || r.pick(['oxblood', 'black', 'yellow']));
    // hatches in the well deck: coamings to vault
    const well0 = dh1 + 1, well1 = fcS - 1, nh = well1 - well0 > 10 ? 2 : 1, hc = qy(r.range(0.75, 1.25));
    let mastS = null;
    for (let i = 0; i < nh; i++) {
      const a = sn(well0 + ((well1 - well0) * i) / nh + 1), z = sn(well0 + ((well1 - well0) * (i + 1)) / nh);
      if (z - a < 2) continue;
      if (mastS === null && clear(a - 1.5, a)) mastS = a - 1;
      if (!clear(a, z) || P.hatches === false) continue;
      const y = H.deckAt((a + z) / 2);
      b.c(a, z, -hw + 1.5, hw - 1.5, y, y + hc, 'oxide');
      b.c(a + 0.5, z - 0.5, -hw + 1.5, hw - 1.5, y + hc - YL, y + hc, 'deck');
      b.top(a, z, -hw + 1.5, hw - 1.5, y + hc, { verbs: ['H', 'LJ', 'V'] });
      for (const [e, n] of [[a, -1], [z, 1]]) b.lip('s', e, n, -hw + 1.5, hw - 1.5, y + hc, y);
      b.lip('t', -hw + 1.5, -1, a, z, y + hc, y); b.lip('t', hw - 1.5, 1, a, z, y + hc, y);
    }
    // the foremast before the hatch, its derrick swung out over one side: rungs to monkey along
    if (mastS !== null) {
      const my = H.deckAt(mastS), top = mast(b, mastS, 0, my, 9, [[L + 0.5, 0.25, fcY], [mastS - 6, -hw + 0.5, my + 0.5], [mastS - 6, hw - 0.5, my + 0.5]]);
      if (P.derrick !== false && (b.has('Ba') || r.chance(0.7))) {
        const side = r.sign(), len = sn(P.boom || r.range(4, 8)), y = qy(my + 2.25), c = mastS + 0.25, tip = side > 0 ? 0.5 + len : -len;
        const R = b.bars('t', c, side > 0 ? 1 : tip, side > 0 ? tip : -0.5, y, { w: 0.5 });
        R.over = 'water';
        for (const k of [-0.3, 0.3]) b.pole([c + k, y + 0.05, side > 0 ? 0.5 : 0], [c + k, y + 0.05, tip], 0.04, 'yellow');
        b.pole([c, top - 0.5, 0.25], [c, y + 0.1, tip], 0.02, 'rope');
        b.pole([c, y, tip], [c, y - 2.2, tip], 0.015, 'rope');
        b.pbox(c - 0.2, c + 0.2, tip - 0.2, tip + 0.2, y - 2.6, y - 2.2, 'iron');
      }
    }
    sideRungs(b, H.rim, dh1, fcS, 8, 0.5);
  };

  // a careened hulk: a hull turned over, its keel a narrow ridge along the top, its sides a slab down to the water
  K.hulk = (b) => {
    const r = b.r, P = b.P, L = P.L || sn(r.range(16, 24)), R = qy(P.ridge || r.range(3.5, 5)), hw = P.hw || r.pick([3, 3.5]), kw = P.kw || 0.5;
    b.wet();
    const fin = (u) => (u < 0.15 ? Math.sqrt(u / 0.15) : u > 0.82 ? Math.max(0, 1 - Math.pow((u - 0.82) / 0.18, 2)) : 1);
    let s0k = 1e9, s1k = -1e9;
    for (let s = 0; s < L - 1e-6; s += XZ) {
      const u = (s + 0.25) / L, f = fin(u);
      for (let y = -1.5; y < R - 1e-6; y += YL) {
        const yy = y + YL / 2, g = yy < 0.5 ? 1 : Math.sqrt(Math.max(0, 1 - Math.pow((yy - 0.5) / (R - 0.5), 2.2)));
        const w = Math.max(kw, fl(hw * g * f + 0.25));
        if (f * hw < kw) continue;
        const m = yy < 0.75 ? 'rust' : (Math.floor(s / 3) + Math.floor(y)) % 5 === 0 ? 'oxide' : 'black', fl0 = y >= 0 && w > kw;
        b.c(s, s + XZ, -w, -kw, y, y + YL, m, fl0 ? [0, -1] : null); b.c(s, s + XZ, kw, w, y, y + YL, m, fl0 ? [0, 1] : null); b.c(s, s + XZ, -kw, kw, y, y + YL, m);
      }
      if (f * hw >= kw) { s0k = Math.min(s0k, s); s1k = Math.max(s1k, s + XZ); }
    }
    b.top(s0k, s1k, -kw, kw, R, { verbs: ['ridge', 'P'] });
    b.role('slab', { s0: 0, s1: L, t0: -hw - 0.5, t1: -kw, y0: 0, y1: R - YL, n: [0, -1], verbs: ['Sb'] });
    b.role('slab', { s0: 0, s1: L, t0: kw, t1: hw + 0.5, y0: 0, y1: R - YL, n: [0, 1], verbs: ['Sb'] });
    // the rudder and a blade of the screw, standing up at the stern, out of reach
    b.pole([0.6, R - 0.4, 0], [-0.6, R + 1.3, 0], 0.12, 'rust');
    b.pole([1.2, R - 0.2, 0], [1.2, R + 1.0, 0.8], 0.15, 'rust');
  };

  // a steel pontoon: a box low in the water, a fender round it, bollards on it; a rest, and a haul-out from the sea
  K.pontoon = (b) => {
    const r = b.r, P = b.P, L = P.L || sn(r.range(4, 12)), W = P.W || W1(r.range(3, 6)), top = qy(P.top !== undefined ? P.top : r.pick([0.5, 0.75])), hw = W / 2;
    b.wet();
    b.c(0, L, -hw, hw, -1.25, top - YL, r.pick(['plate', 'oxide']));
    b.c(0, L, -hw, hw, top - YL, top, 'deck');
    b.c(-XZ, L + XZ, -hw - XZ, hw + XZ, top - YL, top, 'black');
    for (const [s, t] of [[0.5, -hw + 0.5], [L - 1, hw - 1], [L - 1, -hw + 0.5], [0.5, hw - 1]]) b.c(s, s + XZ, t, t + XZ, top, top + 0.5, 'black');
    b.top(-XZ, L + XZ, -hw - XZ, hw + XZ, top, { y1: top + 0.5, rest: L >= 4 && W >= 4, verbs: ['H', 'LJ', 'rest', 'haulout'] });
    if (top <= 0.75) b.role('exit', { kind: 'haulout', s0: -XZ, s1: L + XZ, t0: -hw - XZ, t1: hw + XZ, y: top });
  };

  // a mooring buoy: a squat iron can, a ring on its top
  K.buoy = (b) => {
    const r = b.r, P = b.P, top = qy(P.top !== undefined ? P.top : r.range(0.75, 1.25));
    b.wet();
    b.c(-0.5, 0.5, -1, 1, -1.5, top, 'oxide'); b.c(-1, 1, -0.5, 0.5, -1.5, top, 'oxide');
    b.c(-0.5, 0.5, -1, 1, top - 0.5, top - YL, 'black'); b.c(-1, 1, -0.5, 0.5, top - 0.5, top - YL, 'black');
    b.top(-1, 1, -1, 1, top, { verbs: ['H'] });
    b.pole([-0.25, top + 0.05, 0], [0.25, top + 0.05, 0], 0.05, 'iron'); b.pole([0, top, 0], [0, top + 0.25, 0], 0.05, 'iron');
    if (top <= 0.75) b.role('exit', { kind: 'haulout', s0: -1, s1: 1, t0: -1, t1: 1, y: top });
  };

  // a mooring chain between two hulls: links across the run a stride apart, to monkey along over the water
  K.chain = (b) => {
    const P = b.P, len = P.len || 6, y = P.y !== undefined ? P.y : 2.5, sag = P.sag !== undefined ? P.sag : 0.3;
    b.wet();
    let prev = null;
    const R = b.role('bar', { axis: 's', c: 0, lo: 0, hi: 0, y, pitch: PITCH, w: 0.3, verbs: ['Ba'], over: 'water', sag });
    for (let a = 0; a <= len + 1e-6; a += PITCH) {
      const u = a / len, yy = y - 4 * sag * u * (1 - u);
      b.t(a - 0.05, a + 0.05, -0.15, 0.15, yy - 0.06, yy);
      if (prev) b.pole([prev[0], prev[1] - 0.03, 0], [a, yy - 0.03, 0], 0.03, 'iron');
      prev = [a, yy]; R.hi = a;
    }
    if (P.ends) for (const s of [-1.5, sn(R.hi) + 0.5]) { b.c(s, s + 1, -0.5, 0.5, -1.5, qy(y + 0.5), 'black'); b.top(s, s + 1, -0.5, 0.5, qy(y + 0.5), { verbs: ['H'] }); }
  };

  // a container (6 or 12 m, 2.5 wide, 2.5 or 2.75 tall), its doors on one end, a flat rack 1 m
  function boxOf(b, s0, t0, y0, len, ht, m, rack, faces) {
    if (rack) {
      b.c(s0, s0 + len, t0, t0 + 2.5, y0, y0 + 0.5, 'black'); b.c(s0, s0 + len, t0, t0 + 2.5, y0 + 0.5, y0 + 1, m);
      return y0 + 1;
    }
    b.c(s0, s0 + len, t0, t0 + 2.5, y0, y0 + ht, m);
    // ribs, door bars, the end frame: lines on its faces
    for (let s = s0 + 0.75; s < s0 + len - 0.5; s += 0.75) for (const t of faces) b.pole([s, y0 + 0.2, t], [s, y0 + ht - 0.2, t], 0.012, 'iron');
    for (const t of [t0 + 0.45, t0 + 0.9, t0 + 1.6, t0 + 2.05]) b.pole([s0 + len + 0.03, y0 + 0.1, t], [s0 + len + 0.03, y0 + ht - 0.1, t], 0.02, 'iron');
    b.pbox(s0 + len - 0.02, s0 + len + 0.02, t0 + 1.24, t0 + 1.26, y0 + 0.05, y0 + ht - 0.05, 'iron');
    return y0 + ht;
  }
  // a stack of containers: bays along s, rows across t, each column its tiers; tops, the lips between tiers, the walls
  // of its sides
  K.containers = (b) => {
    const r = b.r, P = b.P, bays = P.bays || r.int(1, 3), rows = P.rows || r.int(1, 3), len = P.len || r.pick([6, 12, 12]);
    const tones = ['box1', 'box2', 'box3', 'box4'];
    const H = P.tiers || Array.from({ length: bays }, () => Array.from({ length: rows }, () => r.int(1, 3)));
    const hc = P.hc !== undefined ? P.hc : r.chance(0.5);
    const top = [];
    for (let i = 0; i < bays; i++) for (let j = 0; j < rows; j++) {
      let y = 0;
      const s0 = i * len, t0 = j * 2.5 - sn(rows * 1.25);
      const faces = [j === 0 ? t0 - 0.01 : null, j === rows - 1 ? t0 + 2.51 : null].filter((v) => v !== null);
      for (let k = 0; k < H[i][j]; k++) y = boxOf(b, s0, t0, y, len, k === H[i][j] - 1 && hc ? 2.75 : 2.5, P.m || tones[r.int(0, 3)], P.rack && k === 0, faces);
      top.push({ i, j, s0, s1: s0 + len, t0, t1: t0 + 2.5, y });
    }
    const at = (i, j) => top.find((q) => q.i === i && q.j === j);
    for (const q of top) {
      if (q.y <= 0) continue;
      b.top(q.s0, q.s1, q.t0, q.t1, q.y, { verbs: ['H', 'LJ'] });
      const nb = [['s', q.s1, 1, at(q.i + 1, q.j)], ['s', q.s0, -1, at(q.i - 1, q.j)], ['t', q.t1, 1, at(q.i, q.j + 1)], ['t', q.t0, -1, at(q.i, q.j - 1)]];
      for (const [axis, e, n, o] of nb) {
        const lo = axis === 's' ? q.t0 : q.s0, hi = axis === 's' ? q.t1 : q.s1;
        if (o && o.y >= q.y) continue;
        b.lip(axis, e, n, lo, hi, q.y, o ? o.y : 0);
      }
    }
    // the long sides of the stack, to run along
    const S = bays * len, T0 = -sn(rows * 1.25);
    for (const [j, e, n] of [[0, T0, -1], [rows - 1, T0 + rows * 2.5, 1]]) {
      const lo = Math.min(...top.filter((q) => q.j === j).map((q) => q.y));
      if (lo >= 2.5) b.wall('t', e, n, 0, S, 0, lo);
    }
  };

  // a portal gantry on rails: two portals of box legs with a girder across each, joined along the top and along the sill;
  // rungs up the legs, a girder to walk, a tie to monkey under, a trolley with its spreader hung below
  K.gantry = (b) => {
    const r = b.r, P = b.P, span = W1(P.span || r.range(8, 20)), H = qy(P.H || r.range(8, 16)), Lg = sn(P.Lg || r.range(7, 10)), hs = span / 2, m = 'yellow';
    const over = sn(P.over || r.range(4, 8)), back = sn(P.back || r.range(1.5, 3)), lw = 1.5, gy = qy(H + 1.5);
    const legS = [0, Lg - lw], legT = [-hs, hs - lw], g0 = -hs - back, g1 = hs + over;
    // rails on the quay under each line of legs, the sill beams on them with their bogies
    for (const t of legT) {
      for (const k of [0.35, 1.15]) b.pbox(-8, Lg + 8, t + k - 0.04, t + k + 0.04, 0, 0.14, 'iron');
      for (let s = -8; s < Lg + 8; s += 0.8) b.pbox(s, s + 0.25, t + 0.1, t + 1.4, -0.02, 0.06, 'wood');
      b.c(-0.5, Lg + 0.5, t, t + lw, 0, 1, 'black');
      for (const s of [0, 0.9, Lg - 1.4, Lg - 0.5]) b.parts.push({ k: 'wheel', p: [s + 0.25, 0.35, t + lw / 2 + (t < 0 ? -0.8 : 0.8)], r: 0.35, m: 'iron' });
      b.top(-0.5, Lg + 0.5, t, t + lw, 1, { verbs: ['V'] });
      b.lip('t', t, -1, -0.5, Lg + 0.5, 1, 0); b.lip('t', t + lw, 1, -0.5, Lg + 0.5, 1, 0);
    }
    // the legs: four chords each, braced, up to the girders
    for (const s of legS) for (const t of legT) {
      for (const ds of [0, 1]) for (const dt of [0, 1]) b.c(s + ds, s + ds + XZ, t + dt, t + dt + XZ, 1, H, m);
      for (let y = 1, k = 0; y < H - 0.5; y += 1.5, k++) {
        const top = Math.min(H, y + 1.5);
        for (const [fs, a, z] of [[s - 0.02, t, t + lw], [s + lw + 0.02, t, t + lw]]) b.pole(k % 2 ? [fs, y, a] : [fs, y, z], k % 2 ? [fs, top, z] : [fs, top, a], 0.03, 'iron');
        for (const [ft, a, z] of [[t - 0.02, s, s + lw], [t + lw + 0.02, s, s + lw]]) b.pole(k % 2 ? [a, y, ft] : [z, y, ft], k % 2 ? [z, top, ft] : [a, top, ft], 0.03, 'iron');
      }
    }
    // the girders across, trusses out over the water and back over the quay: bottom chords, posts, a deck
    for (const s of legS) {
      for (const ds of [0, 1]) b.c(s + ds, s + ds + XZ, g0, g1, H, H + XZ, m);
      for (let t = g0; t <= g1 - XZ + 1e-6; t += 2) for (const ds of [0, 1]) b.c(s + ds, s + ds + XZ, t, t + XZ, H + XZ, gy - YL, m);
      b.c(s, s + lw, g0, g1, gy - YL, gy, m);
      for (let t = g0; t < g1 - 2; t += 2) for (const fs of [s - 0.02, s + lw + 0.02]) b.pole([fs, H + 0.5, t + 0.5], [fs, gy - 0.25, t + 2], 0.03, 'iron');
      b.top(s, s + lw, g0, g1, gy, { verbs: ['LJ', 'top'] });
      b.role('rail', { axis: 't', c0: s, c1: s + lw, lo: g0, hi: g1, y: H + XZ, verbs: ['Ba'] });
      for (const [e, n] of [[g0, -1], [g1, 1]]) b.lip('t', e, n, s, s + lw, gy, null, { verbs: ['LJ'] });
    }
    // ties along each side at the top of the legs, and a deck between the girders out over the water with the cab hung under it
    for (const t of legT) { b.c(lw, Lg - lw, t, t + lw, H, gy, m); b.top(lw, Lg - lw, t, t + lw, gy, { verbs: ['H'] }); }
    b.c(lw, Lg - lw, hs, g1, gy - YL, gy, 'iron');
    b.top(0, Lg, hs, g1, gy, { verbs: ['H', 'LJ', 'rest'] });
    const ct = g1 - 3;
    b.c(sn(Lg / 2 - 1), sn(Lg / 2 + 1), ct, ct + 2, gy - 2.75, gy - YL, 'yellow');
    glaze(b, 't', ct + 2, 1, sn(Lg / 2 - 1) + 0.5, sn(Lg / 2 + 1) - 0.5, gy - 2.25, gy - 1, { w: 1, h: 1.25 });
    // the trolley riding the two girders, its spreader hung under it
    const tc = fl(P.tc !== undefined ? P.tc : r.range(hs, g1 - 2.5)), th = qy(r.range(1.75, 2.25));
    b.c(-0.5, Lg + 0.5, tc, tc + 2, gy, gy + th, m);
    b.top(-0.5, Lg + 0.5, tc, tc + 2, gy + th, { verbs: ['H', 'rest'] });
    for (const [e, n] of [[tc, -1], [tc + 2, 1]]) b.lip('t', e, n, 0, Lg, gy + th, gy);
    const sy = qy(r.range(2, H - 4));
    for (const k of [-1.5, 1.5]) b.pole([Lg / 2 + k, gy - 0.3, tc + 1], [Lg / 2 + k, sy + 0.4, tc + 1], 0.02, 'rope');
    b.pbox(Lg / 2 - 3, Lg / 2 + 3, tc + 0.2, tc + 1.8, sy, sy + 0.4, 'yellow');
    // rungs up the outer face of two legs, between their chords; a tie across each portal to monkey under
    // (P.ladders false: a landmark on a quay, nothing on it in reach from the ground)
    if (P.ladders !== false) { b.ladder('s', 0, -1, -hs + 0.5, -hs + 1, 1.25, gy, { inset: true, shut: H - 0.5 }); b.ladder('s', Lg, 1, hs - 1, hs - 0.5, 1.25, gy, { inset: true, shut: H - 0.5 }); }
    const ty = P.ladders === false ? qy(H - 2.5) : qy(r.range(Math.max(4.5, H * 0.45), Math.min(H - 2.5, H * 0.6)));
    b.bars('t', 0.75, -hs + 2, hs - 2, ty, { w: 0.8 });
    for (const k of [0.4, 1.1]) b.pole([k, ty + 0.03, -hs + lw], [k, ty + 0.03, hs - lw], 0.035, 'yellow');
  };

  // a hammerhead crane: a lattice tower with a ladder up it and an elbow platform every few metres, a platform at its
  // head, a jib (an open truss with a deck along its top and its bottom chords a rail to hang from), a counterweight,
  // a machinery house on the deck
  K.hammerhead = (b) => {
    const r = b.r, P = b.P, H = qy(P.H || r.range(9, 24)), J = sn(P.J || r.range(12, 30)), CJ = sn(Math.max(6, J * 0.35)), m = 'yellow', base = 1;
    b.c(-2, 2, -2, 2, 0, base, 'stone');
    b.top(-2, 2, -2, 2, base, { verbs: ['V', 'rest'] });
    for (const [ax, e, n] of [['s', 2, 1], ['s', -2, -1], ['t', 2, 1], ['t', -2, -1]]) b.lip(ax, e, n, -2, 2, base, 0);
    // the tower: four chords, bracing between them
    for (const s of [-1, 0.5]) for (const t of [-1, 0.5]) b.c(s, s + XZ, t, t + XZ, base, H, m);
    for (let y = base, k = 0; y < H - 1; y += 2, k++) for (const [ps, pt, qs, qt] of [[-1, -1.02, 1, -1.02], [1.02, -1, 1.02, 1], [1, 1.02, -1, 1.02], [-1.02, 1, -1.02, -1]]) {
      const top = Math.min(H, y + 2);
      b.pole(k % 2 ? [ps, y, pt] : [qs, y, qt], k % 2 ? [qs, top, qt] : [ps, top, pt], 0.035, 'iron');
    }
    // the ladder up the t = -1 face, between the chords; an elbow platform beside it every 5.5 m
    // (P.ladders false: a landmark on a quay, nothing on it in reach from the ground)
    if (P.ladders !== false) b.ladder('t', -1, -1, -0.5, 0.5, base + 0.25, H, { inset: true });
    for (let y = base + 5.5; P.ladders !== false && y < H - 2; y += 5.5) {
      const py = qy(y);
      b.c(1, 2.5, -2, -0.5, py - YL, py, 'iron');
      b.top(1, 2.5, -2, -0.5, py, { verbs: ['rest', 'elbow'] });
      b.pole([2.4, py - 0.2, -1.9], [1.05, py - 1.6, -0.6], 0.04, 'iron');
    }
    // the head: a platform, posts up to the jib, a ladder on up beside its root to the deck
    b.c(-1.5, 2.5, -1, 1.5, H - YL, H, 'iron');
    b.top(-1.5, 2.5, -1, 1.5, H, { verbs: ['rest'] });
    const j0 = qy(H + 1.75), jd = qy(j0 + 1.5), t0 = -0.5, t1 = 1.0;
    for (const s of [-1.5, 2]) for (const t of [t0, t1 - XZ]) b.c(s, s + XZ, t, t + XZ, H, j0, m);
    b.ladder('t', t0, -1, -0.75, -0.25, H + 0.25, jd);
    // the jib (+s) and counter-jib (-s): bottom chords (the trolley's rails), posts, a deck along the top
    b.c(-CJ, J, t0, t0 + XZ, j0, j0 + XZ, m); b.c(-CJ, J, t1 - XZ, t1, j0, j0 + XZ, m);
    b.c(-CJ, 3, t0, t1, j0, j0 + XZ, m);
    for (let s = -CJ; s <= J - XZ + 1e-6; s += 2) for (const t of [t0, t1 - XZ]) b.c(s, s + XZ, t, t + XZ, j0 + XZ, jd - YL, m);
    b.c(-CJ, J, t0, t1, jd - YL, jd, m);
    for (let s = -CJ; s < J - 2; s += 2) for (const t of [t0 - 0.02, t1 + 0.02]) b.pole([s + 0.5, j0 + 0.5, t], [s + 2, jd - 0.25, t], 0.03, 'iron');
    b.top(-CJ, J, t0, t1, jd, { verbs: ['top', 'LJ', 'jib'] });
    b.role('rail', { axis: 's', c0: t0, c1: t1, lo: -CJ, hi: J, y: j0 + XZ, verbs: ['Ba', 'Dy'], posts: 2 });
    b.lip('s', J, 1, t0, t1, jd, null, { verbs: ['LJ'] });
    // the counterweight on the tail, the machinery house on the counter-jib, the cab under the jib's root
    const cw = qy(r.range(1.75, 2.5));
    b.c(-CJ, -CJ + 2.5, -1, 1.5, jd, jd + cw, 'stone');
    b.top(-CJ, -CJ + 2.5, -1, 1.5, jd + cw, { verbs: ['H'] });
    b.lip('s', -CJ + 2.5, 1, -1, 1.5, jd + cw, jd);
    house(b, -CJ + 3, -CJ + 5.5, -1, 1.5, jd, 2.5, { m: 'yellow', base: jd, skip: ['s-1'] });
    b.c(1.5, 3, t0, t1, H, j0, m);
    glaze(b, 's', 3, 1, t0, t1, H + 0.5, H + 1.25, { w: 1.5, h: 0.75 });
    // the trolley out on the jib, its hook down
    const ts = sn(r.range(J * 0.4, J - 2)), hy = qy(r.range(2, H - 3));
    b.pbox(ts - 0.6, ts + 0.6, t0 - 0.1, t1 + 0.1, j0 - 0.6, j0 - 0.05, 'iron');
    for (const k of [-0.3, 0.3]) b.pole([ts + k, j0 - 0.6, 0.25], [ts + k, hy + 0.6, 0.25], 0.015, 'rope');
    b.pbox(ts - 0.35, ts + 0.35, 0, 0.5, hy, hy + 0.6, 'yellow'); b.pole([ts, hy, 0.25], [ts, hy - 0.5, 0.45], 0.05, 'iron');
    b.lamp(J - 0.5, jd + 0.3, 0.25, 'riding');
  };

  // the Ship fitting out: a raked stem and a cruiser stern, a forecastle, tiers of superstructure each a catch above the
  // last, a bridge with wings, a funnel to run along, masts and derricks, primer patches on her plating
  K.ship = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(40, 60)), hw = P.hw || clamp(W1(L / 7), 7, 9) / 2, deck = qy(P.deck || r.range(5, 7));
    b.wet();
    const fcS = sn(L * 0.86), fc = qy(r.range(2, 2.5)), sB = sn(L - L / 3);
    const H = hull(b, { L, hw, deck, keel: -3, bow: L / 3, bowP: 1.4, stern: L * 0.12, rake: 0.45, rakeA: 0.6, sheer: 1.25, sheerA: 0.75, m: 'black', boot: ['oxblood', 1], bulwark: 0.5, cut: sB });
    // her bow, forward of where she starts to fine, in thin slices (the stem a clean rake, her lines a smooth curve,
    // narrowing to the bilge), but for the forecastle's bulkhead, a column of cells (its front a lip)
    for (let s = sB, ds = 0.25; s < L - 1e-6; s += ds) {
      ds = s >= L - (H.top + 3) * 0.45 ? 0.125 : 0.25;
      const sc = s + ds / 2, dk = H.deckAt(sc), yb = Math.max(-3, dk - (L - sc) / 0.45), top = dk + (s >= fcS ? fc : 0), wd = H.exact(sc, dk - 0.05);
      if (wd < 0.05 || (s >= fcS - 1e-6 && s < fcS + XZ - 1e-6)) continue;
      const yl = Math.min(top, Math.max(yb, H.bilge)), wl = Math.min(wd, Math.max(0.05, H.exact(sc, yl - 0.05)));
      for (const [a, z, w] of [[yb, yl, wl], [yl, top, wd]]) {
        if (z - a < 0.05) continue;
        if (a < 1) b.x(s, s + ds, -w, w, a, Math.min(z, 1), 'plate', 0, 'oxblood');
        if (z > 1) b.x(s, s + ds, -w, w, Math.max(a, 1), z, 'plate', 0, 'black');
      }
    }
    {
      const dk = H.deckAt(fcS + 0.25), wd = H.half(fcS + 0.25, dk - 0.1), wl = Math.min(wd, H.half(fcS + 0.25, H.bilge - 0.1));
      b.c(fcS, fcS + XZ, -wl, wl, -3, H.bilge, 'black'); b.c(fcS, fcS + XZ, -wd, wd, H.bilge, dk + fc, 'black'); b.c(fcS, fcS + XZ, -wl, wl, -3, 1, 'oxblood');
    }
    b.pole([L - 0.05, H.deckAt(L) + fc, 0], [L - (H.deckAt(L) + 3) * 0.45 - 0.05, -3, 0], 0.16, 'iron');
    // primer patches on her plating, a line of portholes
    for (let i = 0, n = r.int(2, 4); i < n; i++) {
      const s = sn(r.range(L * 0.2, sB - 3)), y = qy(r.range(1.5, deck - 2)), side = r.sign(), len = sn(r.range(1.5, 3)), hh = qy(r.range(1, 2));
      for (let a = s; a < s + len; a += XZ) { const w = H.half(a + 0.25, y + 0.1); b.c(a, a + XZ, side < 0 ? -w : w - XZ, side < 0 ? -w + XZ : w, y, y + hh, 'oxide'); }
    }
    for (let s = sn(L * 0.2); s < sB - XZ; s += 2) { const y = qy(deck - 1.5), w = H.half(s + 0.25, y + 0.1); b.c(s, s + XZ, -w, -w + XZ, y, y + 0.5, 'glass'); b.c(s, s + XZ, w - XZ, w, y, y + 0.5, 'glass'); }
    // the forecastle
    const fcY = H.deckAt(fcS + 0.25) + fc;
    const fw = H.half(fcS + 0.25, fcY - 0.1);
    b.top(fcS, L, -fw, fw, fcY, { y1: H.top + fc });
    b.lip('s', fcS, -1, -hw + 0.5, hw - 0.5, fcY, H.deckAt(fcS - 0.25));
    // a poop aft, a vault above the main deck
    const pp = sn(L * 0.12), ph = qy(r.range(1, 1.25));
    for (const q of H.rim) if (q.s < pp && q.w >= XZ) b.c(q.s, q.s + XZ, -q.w, q.w, q.y, q.y + ph, 'black');
    b.top(0, pp, -hw, hw, H.deckAt(pp - 0.25) + ph, { y1: H.top + ph, verbs: ['H', 'V'] });
    b.lip('s', pp, 1, -hw + 0.5, hw - 0.5, H.deckAt(pp - 0.25) + ph, H.deckAt(pp + 0.25));
    // the main deck
    const sl = sn(clamp(L * 0.38, 9, 14)), m0 = sn(L * 0.49 - sl / 2), m1 = m0 + sl, dY = H.deckAt((m0 + m1) / 2);
    b.top(0, fcS, -hw, hw, dY, { y1: Math.max(...H.rim.filter((q) => q.s < fcS).map((q) => q.y)) + 0.5, verbs: ['H', 'LJ', 'land'] });
    // tiers of superstructure, each set in from the last, the bridge at the front of the top one
    const tiers = [[m0, m1, -hw + 1, hw - 1], [m0 + 1, m1 - 1, -hw + 1.5, hw - 1.5], [m1 - 4.5, m1 - 1.5, -hw + 1.5, hw - 1.5]];
    let y = dY;
    const ys = [];
    b.tag = 'house';
    tiers.forEach(([a, z, t0, t1], k) => {
      const base = y, h = 2.5;
      b.c(a, z, t0, t1, y, y + h, 'pale');
      glaze(b, 's', z, 1, t0 + 0.5, t1 - 0.5, y + 1.25, y + 1.75, { ds: k === 2 ? 1 : 1.5 });
      for (const [e, n] of [[t0, -1], [t1, 1]]) glaze(b, 't', e, n, a + 0.5, z - 0.5, y + 1.25, y + 1.75, { ds: 1.5 });
      y = qy(y + h); ys.push(y);
      b.top(a, z, t0, t1, y, { rest: z - a >= 4, verbs: ['H', 'LJ', 'rest'] });
      for (const [axis, e, n, lo, hi] of [['s', z, 1, t0, t1], ['s', a, -1, t0, t1], ['t', t0, -1, a, z], ['t', t1, 1, a, z]]) b.lip(axis, e, n, lo, hi, y, base);
    });
    // lifeboats in chocks either side of the second tier, davits over them
    for (const k of [-1, 1]) {
      const a = m0 + 1.5, t0 = k < 0 ? -hw + 1 : hw - 2;
      b.c(a, a + 4, t0, t0 + 1, ys[0], ys[0] + 0.25, 'iron'); b.c(a + 0.5, a + 3.5, t0, t0 + 1, ys[0] + 0.25, ys[0] + 0.75, 'pale');
      b.top(a, a + 4, t0, t0 + 1, ys[0], { y1: ys[0] + 0.75, verbs: ['kerb'] });
      for (const ds of [0.75, 3.25]) b.pole([a + ds, ys[0], t0 + 0.5 - k * 0.4], [a + ds, ys[0] + 2, t0 + 0.5 + k * 0.2], 0.05, 'iron');
    }
    // the bridge wings out to her sides, open underneath
    const bz = m1 - 1.5, by = ys[2];
    b.c(bz - 1.5, bz, -hw, -hw + 1.5, by - 0.5, by, 'pale'); b.c(bz - 1.5, bz, hw - 1.5, hw, by - 0.5, by, 'pale');
    b.top(bz - 1.5, bz, -hw, hw, by, { verbs: ['H', 'LJ'] });
    // the funnel aft of the bridge, the masts, derricks stowed
    const fa = m0 + 1.5, fz = m1 - 5, flen = Math.min(5, fz - fa);
    b.tag = null;
    funnel(b, sn((fa + fz) / 2), 0, ys[1], qy(r.range(3, 4)), flen, 2.5, 'oxblood');
    // a mast at each end of the superstructure, its derricks over the hatches; hatches down the decks fore and aft,
    // their coamings to vault
    for (const [ms, h, dir] of [[m1 + 0.5, 10, 1], [m0 - 1.5, 9, -1]]) {
      const my = H.deckAt(ms + 0.25), top = mast(b, ms, 0, my, h, [[dir > 0 ? L : 0.5, 0.25, H.top + 1], [ms, -hw + 0.5, my + 0.5], [ms, hw - 0.5, my + 0.5]]);
      b.tag = 'mast';
      for (const k of [-1, 1]) b.pole([ms + 0.25, my + 1, 0.25], [ms + dir * 5, my + 3.5, 0.25 + k * 0.6], 0.06, 'yellow');
      b.lamp(ms + 0.25, top + 0.2, 0.25, 'riding');
      b.tag = null;
    }
    const hatches = [];
    for (const [a0, z0] of [[m1 + 1.5, fcS - 1], [pp + 1, m0 - 2]]) {
      const n = Math.max(1, Math.round((z0 - a0) / 7));
      for (let i = 0; i < n; i++) { const a = sn(a0 + ((z0 - a0) * i) / n), z = sn(a0 + ((z0 - a0) * (i + 1)) / n - (i < n - 1 ? 1.5 : 0)); if (z - a >= 2) hatches.push([a, z]); }
    }
    const hb = fl(Math.min(hw - 2, 2.5));
    for (const [a, z] of hatches) {
      const hy = H.deckAt((a + z) / 2), hc = qy(r.range(0.75, 1.25));
      b.c(a, z, -hb, hb, hy, hy + hc, 'oxide');
      b.c(a + 0.5, z - 0.5, -hb, hb, hy + hc - YL, hy + hc, 'deck');
      b.top(a, z, -hb, hb, hy + hc, { verbs: ['H', 'LJ', 'V'] });
      for (const [axis, e, n, lo, hi] of [['s', z, 1, -hb, hb], ['s', a, -1, -hb, hb], ['t', -hb, -1, a, z], ['t', hb, 1, a, z]]) b.lip(axis, e, n, lo, hi, hy + hc, hy);
    }
    // her plating: a wall to run along each side under the superstructure
    for (const k of [-1, 1]) b.wall('t', k * hw, k, m0, Math.min(m1, fl(L * 0.62)), 0, dY, { over: 'water' });
    sideRungs(b, H.rim, 2, fcS, 8, (q) => (q.s < pp ? ph : 0.5));
  };

  // the floating dock: a pontoon deck between two wing walls, galleries let into their inner faces, rungs up them,
  // flood-light towers on their tops, keel blocks down the middle
  K.floatdock = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(30, 50)), W = W1(P.W || r.range(14, 20)), th = P.th || r.pick([1.5, 2, 2.5]), wh = qy(P.wh || r.range(9, 12)), dY = 1, hw = W / 2;
    b.wet();
    b.c(0, L, -hw, hw, -3, dY, 'oxide');
    b.c(0, L, -hw, hw, -3, -0.5, 'black');
    const wy = qy(dY + wh);
    for (const k of [-1, 1]) {
      const t0 = k < 0 ? -hw : hw - th, t1 = t0 + th;
      b.c(0, L, t0, t1, dY, wy, 'oxide');
      b.c(0, L, t0, t1, wy - 0.5, wy, 'black');
      b.top(0, L, t0, t1, wy, { y1: wy + 0.5, verbs: ['top', 'LJ', 'H'] });
      // capstans on the wing top clear of its ladders, a rail along its outer edge
      const n = Math.ceil(L / 8), lad = Array.from({ length: n }, (_, i) => sn((L * (i + 0.5)) / n));
      for (let s = 3; s < L - 2; s += 10) if (lad.every((sc) => s > sc + 1 || s + 1 < sc - 1)) b.c(s, s + 1, fl((t0 + t1) / 2 - 0.5), fl((t0 + t1) / 2 - 0.5) + 1, wy, wy + 0.5, 'iron');
      const te = k < 0 ? t0 + 0.1 : t1 - 0.1;
      b.pole([0.3, wy + 1, te], [L - 0.3, wy + 1, te], 0.025, 'iron');
      for (let s = 0.3; s < L; s += 2) b.pole([s, wy, te], [s, wy + 1, te], 0.02, 'iron');
      // the gallery on the inner face, a body's height under the lip
      const gd = P.gd || 1, gy = qy(wy - (P.gdrop || 2.75)), gh = 2, ei = k < 0 ? t1 : t0;
      if (P.gallery !== false) {
        b.a(2, L - 2, k < 0 ? t1 - gd : t0, k < 0 ? t1 : t0 + gd, gy, gy + gh);
        b.role('recess', { axis: 't', e: ei, n: -k, lo: 2, hi: L - 2, y: gy, depth: gd, h: gh, lip: wy, verbs: ['Lo'] });
        b.top(2, L - 2, k < 0 ? t1 - gd : t0, k < 0 ? t1 : t0 + gd, gy, { verbs: ['gallery'] });
        // its ceiling, lit
        for (let s = 6; s < L - 4; s += 8) b.lamp(s, gy + gh - 0.3, ei + k * 0.3, 'arc');
      }
      // rungs up both faces every 8 m or less: from the deck inside, from the sea outside
      for (const sc of lad) {
        b.ladder('t', ei, -k, sc - 0.25, sc + 0.25, dY + 0.25, wy);
        b.ladder('t', k < 0 ? t0 : t1, k, sc - 0.25, sc + 0.25, -0.45, wy, { exit: true });
      }
      // flood-light towers
      for (const s of [L * 0.25, L * 0.75]) {
        const ts = sn(s), tt = (t0 + t1) / 2, ty = wy + 9;
        for (const [ds, dt] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) b.pole([ts + ds * 1.6, wy, tt + dt * 1.6], [ts + ds * 0.5, ty, tt + dt * 0.5], 0.05, 'iron');
        for (let y = wy + 1.5; y < ty; y += 1.5) b.pole([ts - 0.6, y, tt], [ts + 0.6, y + 1.5, tt], 0.025, 'iron');
        b.pbox(ts - 0.6, ts + 0.6, tt - 0.6, tt + 0.6, ty, ty + 0.4, 'iron');
        b.lamp(ts, ty + 0.2, tt - k * 0.6, 'arc');
      }
    }
    // the deck between, open, with keel blocks down the middle
    const ti = hw - th;
    b.top(0, L, -ti, ti, dY, { rest: true, verbs: ['Ro', 'rest', 'land'] });
    for (const [e, n] of [[0, -1], [L, 1]]) b.lip('s', e, n, -ti, ti, dY, null, { verbs: ['C'] });
    // a hull docked on the blocks, on some seeds: narrowing down to them, a crawl between them under her keel
    const ship = P.ship !== undefined ? P.ship : r.chance(0.5), sh0 = 5, sh1 = sn(L - 5), shw = Math.min(3.5, fl(ti - 2)), kb = dY + 1;
    const H = ship && shw >= 2 ? hull(b, { s0: sh0, L: sh1 - sh0, hw: shw, deck: qy(kb + r.range(6, 8)), keel: kb, bow: (sh1 - sh0) * 0.3, stern: 2.5, rake: 0.6, rakeA: 0.4, sheer: 0.5, m: 'black', boot: ['oxblood', kb + 1.5] }) : null;
    const under = (s) => H && s >= sh0 && s + 1 <= sh1 && Math.min(H.half(s + 0.25, kb + 0.1), H.half(s + 0.75, kb + 0.1)) >= XZ;
    const clear = (s) => !H || s + 1 <= sh0 || s >= sh1 || under(s);
    let last = null;
    if (P.blocks !== false) for (let s = 3; s < L - 3; s += 3) {
      if (!clear(s)) continue;
      b.c(s, s + 1, -0.5, 0.5, dY, kb, 'stone');
      if (under(s)) { if (last !== null && s - last === 3) b.role('crawl', { s0: last + 1, s1: s, t0: -0.5, t1: 0.5, y: dY, h: kb - dY, verbs: ['Cr'] }); last = s; }
      else b.top(s, s + 1, -0.5, 0.5, kb, { verbs: ['V'] });
    }
    if (H) {
      b.top(sh0, sh1, -shw, shw, H.deckAt((sh0 + sh1) / 2), { y1: H.top, verbs: ['top', 'LJ', 'Ro'] });
      for (let s = sh0 + 3; s < sh1 - 3; s += 5) for (const k of [-1, 1]) { const y = kb + 2.5, w = H.half(s + 0.25, y); b.pole([s, dY, k * (w + 2.5)], [s, y, k * w], 0.1, 'wood'); }
    }
  };

  // a graving dock: a stone pit with stepped altars down its sides, its floor dry, a head of steps for the way out
  K.graving = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(30, 50)), W = W1(P.W || r.range(10, 14)), D = Math.min(8.75, qy(P.D || r.range(8, 8.85))), floor = 0.5, cope = qy(floor + D), hw = W / 2, rim = 3;
    // the steps as shallow as the room across allows, the last a catch under the coping, the floor at least 4 m wide
    const most = Math.floor((hw - 2) / XZ), first = P.rise || r.pick([0.5, 0.75, 1]);
    const rise = [0.5, 0.75, 1].filter((v) => v >= first).concat([1]).find((v) => Math.ceil((D - 2.9) / v) <= most) || 1;
    const steps = Math.ceil((D - 2.9) / rise), tread = Math.max(XZ, Math.min(P.tread || 1, Math.floor((hw - 2) / steps / XZ) * XZ));
    const f = hw - steps * tread, yi = (i) => qy(floor + i * rise), ys = yi(steps);
    b.a(0, L + 3, -hw, hw, floor, cope + 3);
    // the floor, the altars (a step in every rise up the sides and the head), sheer from the last to the coping
    b.c(-rim, L, -hw - rim, hw + rim, -1.5, floor, 'stone');
    for (let i = 1; i <= steps; i++) {
      const w = f + (i - 1) * tread, sh = (steps - i + 1) * tread;
      b.c(-rim, L, -hw - rim, -w, yi(i - 1), yi(i), 'stone'); b.c(-rim, L, w, hw + rim, yi(i - 1), yi(i), 'stone');
      b.c(-rim, sh, -hw - rim, hw + rim, yi(i - 1), yi(i), 'stone');
      for (const k of [-1, 1]) b.lip('t', k * w, -k, sh, L, yi(i), yi(i - 1));
    }
    b.c(-rim, L, -hw - rim, -hw, ys, cope, 'stone'); b.c(-rim, L, hw, hw + rim, ys, cope, 'stone'); b.c(-rim, 0, -hw - rim, hw + rim, ys, cope, 'stone');
    b.top(-rim, L, -hw - rim, hw + rim, floor, { y1: ys, verbs: ['stair', 'H'] });
    b.top(steps * tread, L, -f, f, floor, { rest: f >= 2, verbs: ['Ro', 'land', 'rest'] });
    for (const [t0, t1] of [[-hw - rim, -hw], [hw, hw + rim]]) b.top(-rim, L, t0, t1, cope, { y1: cope + 0.5, verbs: ['coping', 'H'] });
    b.top(-rim, 0, -hw - rim, hw + rim, cope, { y1: cope + 0.5, verbs: ['coping'] });
    for (const k of [-1, 1]) b.lip('t', k * hw, -k, 0, L, cope, ys);
    // bollards on the coping, keel blocks down the floor
    for (let s = 2; s < L - 1; s += 6) for (const k of [-1, 1]) b.c(s, s + XZ, k < 0 ? -hw - 1.5 : hw + 1, k < 0 ? -hw - 1 : hw + 1.5, cope, cope + 0.5, 'iron');
    // pale nosings on the altars and the coping's edge, so the steps read from the quay; a wet line down the floor
    for (let i = 1; i <= steps; i++) {
      const w = f + (i - 1) * tread, sh = (steps - i + 1) * tread, y = yi(i);
      b.c(sh, L, -w - XZ, -w, y - YL, y, 'lime'); b.c(sh, L, w, w + XZ, y - YL, y, 'lime'); b.c(sh - XZ, sh, -w, w, y - YL, y, 'lime');
    }
    b.c(-rim, L, -hw - 1, -hw, cope - XZ, cope, 'lime'); b.c(-rim, L, hw, hw + 1, cope - XZ, cope, 'lime'); b.c(-1, 0, -hw, hw, cope - XZ, cope, 'lime');
    b.c(steps * tread, L, -1, 1, floor - YL, floor, 'glass');
    for (let s = steps * tread + 3; s < L - 2; s += 3) { b.c(s, s + 1, -0.5, 0.5, floor, floor + 1, 'oxide'); b.top(s, s + 1, -0.5, 0.5, floor + 1, { verbs: ['V'] }); }
    // the caisson across its mouth: its walkway a top between the copings, overhanging the basin, rungs under it
    if (P.caisson !== false) {
      b.c(L, L + 2, -hw, hw, -1.5, cope - XZ, 'oxide'); b.c(L, L + 2, -hw, hw, -1.5, floor + 1, 'black');
      b.c(L, L + 3, -hw, hw, cope - XZ, cope, 'iron');
      b.top(L, L + 3, -hw, hw, cope, { verbs: ['top', 'walk'] });
      b.bars('t', L + 2.5, -hw + 0.5, hw - 0.5, qy(cope - 0.75), { w: 0.8 });
      glaze(b, 's', L, -1, -hw + 1, hw - 1, floor + 1.5, cope - 2, { m: 'rust', w: 0.5, h: 0.5, ds: 2, dy: 2 });
      for (const k of [-1, 1]) b.pole([L + 0.2, cope + 1, k * hw], [L + 2.8, cope + 1, k * hw], 0.03, 'iron');
      b.pole([L + 0.2, cope + 1, -hw], [L + 0.2, cope + 1, hw], 0.03, 'iron');
    }
  };

  // a caisson: the gate across a dock's mouth, a walkway on its top overhanging the dock, rungs under the overhang
  K.caisson = (b) => {
    const r = b.r, P = b.P, W = W1(P.W || r.range(12, 14)), cope = qy(P.cope || 9), hw = W / 2;
    b.wet();
    b.c(0, 2, -hw, hw, -1.5, cope - 0.5, 'oxide');
    b.c(0, 2, -hw, hw, -1.5, 0.5, 'black');
    b.c(0, 3, -hw, hw, cope - 0.5, cope, 'iron');
    b.top(0, 3, -hw, hw, cope, { verbs: ['top', 'walk'] });
    b.bars('t', 2.5, -hw + 0.5, hw - 0.5, qy(cope - 0.75), { w: 0.8 });
    for (const k of [-1, 1]) b.pole([2, cope - 0.5, k * (hw - 0.25)], [2.9, cope - 0.5, k * (hw - 0.25)], 0.04, 'iron');
    glaze(b, 's', 0, -1, -hw + 1, hw - 1, 1, cope - 2, { m: 'rust', w: 0.5, h: 0.5, ds: 2, dy: 2 });
  };

  // a hull on keel blocks in a dry dock: narrowing down to the blocks, crawl-high gaps between them, shores against her
  // sides and bare frames at her stern where the plating stops
  K.keelhull = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(18, 30)), hw = P.hw || r.pick([2.5, 3, 3.5, 4]), kb = qy(P.kb || r.pick([1, 1.25])), deck = qy(P.deck || r.range(6, 9));
    const bare = sn(r.range(2, 4));
    const H = hull(b, { s0: bare, L: L - bare, hw, deck, keel: kb, bow: L * 0.25, stern: 2, rake: 0.8, rakeA: 0.2, sheer: 0.5, m: r.pick(['oxide', 'black']), boot: ['oxblood', kb + 1.5] });
    // keel blocks, crawl gaps between them
    let s = bare + 1;
    const gaps = [];
    while (s < L - 3) {
      if (Math.min(H.half(s + 0.25, kb + 0.1), H.half(s + 0.75, kb + 0.1)) >= XZ) { b.c(s, s + 1, -0.5, 0.5, 0, kb, 'stone'); if (P.bogie) for (const k of [-1, 1]) b.parts.push({ k: 'wheel', p: [s + 0.5, 0.35, k * 0.75], r: 0.35, m: 'iron' }); }
      const g = sn(P.gap || r.range(1.5, 2.5));
      if (s + 1 + g < L - 3) gaps.push([s + 1, s + 1 + g]);
      s += 1 + g;
    }
    for (const [a, z] of gaps) {
      let kw = 1e9;
      for (let q = a; q < z; q += XZ) kw = Math.min(kw, H.half(q + 0.25, kb + 0.1));
      if (kw >= XZ) b.role('crawl', { s0: a, s1: z, t0: -kw, t1: kw, y: 0, h: kb, verbs: ['Cr'] });
    }
    b.top(bare, L, -hw, hw, deck, { y1: H.top, verbs: ['top', 'Ro', 'LJ'] });
    // bare frames aft: ribs in the hull's shape, to be seen
    for (let fs = 0.5; fs < bare; fs += 1) for (const k of [-1, 1]) {
      let prev = null;
      for (let y = kb; y <= deck; y += 1) { const w = Math.max(0.3, H.half(bare + 0.25, y)); const p = [fs, y, k * w]; if (prev) b.pole(prev, p, 0.06, 'oxide'); prev = p; }
      b.pole([fs, deck, -H.half(bare + 0.25, deck - 0.1)], [fs, deck, H.half(bare + 0.25, deck - 0.1)], 0.05, 'oxide');
    }
    // shores against her bilges
    for (let ss = bare + 2; ss < L - 3; ss += 4) for (const k of [-1, 1]) { const y = kb + 2.5, w = H.half(ss + 0.25, y); b.pole([ss, 0, k * (w + 3)], [ss, y, k * w], 0.1, 'wood'); }
    // on a launching cradle: poppets up under her bilges off the groundways; or on bogies, rails under her
    if (P.cradle) for (let ss = bare + 1; ss < L - 2; ss += 1.5) for (const k of [-1, 1]) { const y = kb + 1.75, w = H.half(ss + 0.25, y); b.pole([ss, 0.2, k * 1.75], [ss, y, k * w], 0.14, 'wood'); }
    if (P.cradle || P.bogie) for (const k of [-1.75, 1.75]) b.pbox(-2, L + 2, k - (P.bogie ? 0.04 : 0.3), k + (P.bogie ? 0.04 : 0.3), 0, P.bogie ? 0.14 : 0.25, P.bogie ? 'iron' : 'wood');
  };

  // staging: a scaffold against a face (t = 0, standing out to -t), lifts of boards a catch apart, a hole in each for a
  // ladder up from the one below, alternating ends, on the boards' edge, its top rung level with them
  K.staging = (b) => {
    const r = b.r, P = b.P, bays = P.bays || r.int(3, 6), bw = 2, n = P.lifts || r.int(2, 4), lh = qy(P.lh || r.range(2, 2.6)), L = bays * bw, d = 1.5;
    for (let i = 0; i <= bays; i++) for (const t of [-0.1, -d]) b.x(i * bw - 0.05, i * bw + 0.05, t - 0.05, t + 0.05, 0, n * lh + 1, 'post', 0);
    for (let k = 1; k <= n; k++) {
      const y = k * lh, hole = k % 2 ? bays - 1 : 0;
      for (let i = 0; i < bays; i++) if (i !== hole || k === n + 1) b.x(i * bw + 0.02, (i + 1) * bw - 0.02, -d, -0.1, y - 0.08, y, 'beam');
      const hs = hole * bw;
      if (hole === 0) b.top(bw, L, -d, -0.1, y, { verbs: ['H', 'C'] }); else b.top(0, L - bw, -d, -0.1, y, { verbs: ['H', 'C'] });
      b.ladder('s', hole === 0 ? hs + bw : hs, hole === 0 ? -1 : 1, -d + 0.3, -d + 0.8, y - lh + 0.1, y + PITCH, { bare: true, top: y });
      for (const t of [-0.1, -d]) b.pole([0, y + 0.9, t], [L, y + 0.9, t], 0.025, 'iron');
      for (let i = 0; i < bays; i++) b.pole([i * bw, y - lh, -d - 0.06], [(i + 1) * bw, y, -d - 0.06], 0.02, 'iron');
    }
  };

  // a half-hull in the breakers' yard: one side of a ship cut down her centreline and stood on end. Outboard, her plating:
  // black topsides over a red boot, rust run down from her seams and ports, her sheer rising to the bow, the stern end torn
  // away ragged. Inboard on the cut face (ribs: -1, 1; 0 for plating both sides) her frames in red primer, standing out
  // deeper up to the knees and the deck stringer, so the cut face narrows down to the bilge and has nothing to stand on
  K.halfhull = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(8, 16)), th = P.th || 1, h = qy(P.h || r.range(4, 12)), ribs = P.ribs !== undefined ? P.ribs : r.pick([-1, 1]), base = P.base !== undefined ? P.base : -1.5;
    if (base < 0) b.wet();
    const t0 = -th / 2, t1 = th / 2, bow = r.sign(), sheer = qy(r.range(0.75, 1.5)), boot = qy(Math.max(base + 0.75, r.range(0.5, 1))), port = qy(h - r.range(1.75, 2.5)), fy = qy(Math.max(base, 0) + (base < 0 ? 0 : 1.5));
    const outs = ribs < 0 ? [[t1 - XZ, t1]] : ribs > 0 ? [[t0, t0 + XZ]] : [[t0, t0 + XZ], [t1 - XZ, t1]], cut = ribs < 0 ? t0 : t1, k = ribs < 0 ? -1 : 1;
    const tops = [];
    for (let s = 0; s < L - 1e-6; s += XZ) {
      const v = bow > 0 ? (s + 0.25) / L : 1 - (s + 0.25) / L, end = 1 - v;
      const y = qy(h + sheer * Math.pow(Math.max(0, (v - 0.55) / 0.45), 2) - (end < 0.15 ? (0.15 - end) * h * 2.5 : 0) - (Math.sin(s * 1.7 + b.seed) > 0.75 ? 0.5 : 0) - (r.chance(0.25) ? 0.25 : 0));
      tops.push(y);
      b.c(s, s + XZ, t0, t1, base, y, 'black');
      const ip = Math.round(s * 2) % 4 === 1 && port < y - 0.75, streak = ip || r.chance(0.3), sy = ip ? port : qy(y - r.range(0.5, 2)), sl = qy(r.range(1.5, 4));
      for (const [a, z] of outs) {
        b.c(s, s + XZ, a, z, base, boot, 'oxide');
        if (streak && sy - sl > boot) b.c(s, s + XZ, a, z, sy - sl, sy, r.chance(0.7) ? 'rust' : 'oxide');
        if (ip) b.c(s, s + XZ, a, z, port, port + XZ, 'glass');
      }
      if (ribs) {
        const e = cut, f = (d) => (k < 0 ? [e - d, e] : [e, e + d]);
        b.c(s, s + XZ, ...(k < 0 ? [t0, t0 + XZ] : [t1 - XZ, t1]), fy, y, 'rust');
        b.c(s, s + XZ, ...f(XZ), y - XZ, y, 'oxide');
        if (Math.round(s * 2) % 2 === 0) { b.c(s, s + XZ, ...f(XZ), fy, y, 'oxide'); b.c(s, s + XZ, ...f(1), y - 1.25, y, 'oxide'); }
      }
    }
    const lo = Math.min(...tops);
    b.top(0, L, t0 - (ribs < 0 ? 1 : 0), t1 + (ribs > 0 ? 1 : 0), lo, { y1: Math.max(...tops), verbs: ['ridge'] });
    const mid = tops.slice(Math.floor(tops.length * 0.15), Math.ceil(tops.length * 0.85));
    for (const [e, n] of [[t1, 1], [t0, -1]]) if (n !== ribs) b.wall('t', e, n, sn(L * 0.15), sn(L * 0.85), Math.max(0, base), Math.min(...mid), { verbs: ['WR', 'WJ'] });
    if (base < 0) { const i = Math.floor(tops.length / 2); b.ladder('t', ribs > 0 ? t0 : t1, ribs > 0 ? -1 : 1, i * XZ, i * XZ + XZ, -0.45, tops[i], { exit: true }); }
  };
  // the breakers' fins: two to five half-hulls side by side, plating faces facing across gaps a wall-jump apart
  K.fins = (b) => {
    const r = b.r, P = b.P, n = P.n || r.int(2, 5), gap = sn(P.gap || r.range(3.5, 4)), th = 1;
    let t = 0;
    for (let i = 0; i < n; i++) {
      const sub = new Obj('halfhull', PA.hashInt(b.seed, i), { L: P.L || 12, h: P.h || qy(r.range(5, 9)), th, ribs: n === 1 ? 1 : i === 0 ? -1 : i === n - 1 ? 1 : 0, base: P.base });
      K.halfhull(sub);
      const ds = sn(r.range(-1, 1));
      for (const x of sub.boxes) b.boxes.push(Object.assign({}, x, { s0: x.s0 + ds, s1: x.s1 + ds, t0: x.t0 + t, t1: x.t1 + t }));
      for (const R of sub.roles) b.roles.push(shift(R, ds, t));
      for (const q of sub.parts) b.parts.push(q);
      if (sub.sea) b.wet();
      t += th + gap;
    }
    b.role('fins', { gap, n, verbs: ['WJ'] });
  };
  const shift = (R, ds, dt) => {
    const o = Object.assign({}, R);
    for (const k of ['s0', 's1']) if (o[k] !== undefined) o[k] += ds;
    for (const k of ['t0', 't1']) if (o[k] !== undefined) o[k] += dt;
    if (o.axis === 's') { if (o.e !== undefined) o.e += ds; if (o.lo !== undefined && o.type !== 'bar' && o.type !== 'rail') { o.lo += dt; o.hi += dt; } }
    if (o.axis === 't') { if (o.e !== undefined) o.e += dt; if (o.lo !== undefined) { o.lo += ds; o.hi += ds; } }
    if (o.type === 'bar' || o.type === 'rail') { if (o.axis === 's') { o.lo += ds; o.hi += ds; if (o.c !== undefined) o.c += dt; if (o.c0 !== undefined) { o.c0 += dt; o.c1 += dt; } } }
    return o;
  };

  // a toppled crane: its cab crushed on its side at the foot, the lattice boom lying from it broken-backed at a kink and
  // bent aside, its head over a heap of plate and on out past it, the hook down in the water; what is left of its tower
  // lying behind. A ridge to walk (both legs of the boom), battens under it to monkey along
  K.toppled = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(12, 24)), y0 = qy(P.y0 || r.range(3, 6)), y1 = qy(P.y1 !== undefined ? P.y1 : y0 + r.range(0, 3)), w = P.w || 1;
    const t0 = -w / 2, t1 = w / 2, K0 = sn(L * r.range(0.45, 0.6)), yK = qy(Math.max(2.75, Math.min(y0, y1) - r.range(1, 2))), dt = P.kink !== undefined ? P.kink : r.sign() * r.pick([1, 1.5]), tip = L + sn(r.range(3.5, 5));
    const yAt = (s) => qy(s < K0 ? y0 + ((yK - y0) * s) / K0 : yK + ((y1 - yK) * (s - K0)) / (L - K0)), tAt = (s) => (s < K0 ? 0 : s < K0 + 1.5 ? sn((dt * (s - K0 + XZ)) / 2) : dt);
    // the cab on its side: its roof now a wall (black), its side windows looking at the sky, one corner stove in
    b.c(-4, 0.5, -2, 2, 0, y0 - 0.5, 'yellow');
    b.c(-4, 0.5, -2, -1.5, 0, y0 - 0.5, 'black');
    for (const s of [-3.5, -2]) b.c(s, s + 1, -1, 0.5, y0 - 0.75, y0 - 0.5, 'glass');
    glaze(b, 's', -4, -1, -1, 1, 0.75, y0 - 1.5, { w: 0.5, h: 1.5, ds: 1 });
    b.a(-1.5, 0.5, -2, -0.5, y0 - 1.5, y0 - 0.5);
    b.top(-4, 0.5, -2, 2, y0 - 1.5, { y1: y0 - 0.5, verbs: ['H', 'rest'] });
    // the heap of scrap plate the head came down on, in two courses
    const hy = qy((y1 - 0.5) / 2);
    b.c(L - 1, L + 3.5, -2.5 + dt, 2.5 + dt, 0, hy, 'oxide'); b.c(L - 0.5, L + 3, -1.5 + dt, 1.5 + dt, hy, y1 - 0.5, 'rust');
    for (let y = 0.5; y < hy; y += 0.75) b.c(L - 1, L + 3.5, -2.5 + dt, 2.5 + dt, y, y + YL, 'black');
    b.top(L - 1, L + 3.5, -2.5 + dt, 2.5 + dt, hy, { y1: y1 - 0.5, verbs: ['H'] });
    for (const k of [-1, 1]) { b.lip('t', k * 2, k, -4, 0.5, y0 - 0.5, 0); b.lip('t', k * 1.5 + dt, k, L - 0.5, L + 3, y1 - 0.5, hy); b.lip('t', k * 2.5 + dt, k, L - 1, L + 3.5, hy, 0); }
    // the boom: its top chords a ridge, stepping up to the kink and down from it, jogged aside there
    for (let s = 0; s < tip - 1e-6; s += XZ) { const y = yAt(Math.min(s + 0.25, L)), t = tAt(s); b.c(s, s + XZ, t0 + t, t1 + t, y - 0.5, y, 'yellow'); }
    const seg = (a, z) => { let lo = 1e9, hi = -1e9, ta = 1e9, tz = -1e9; for (let s = a; s < z - 1e-6; s += XZ) { const y = yAt(Math.min(s + 0.25, L)); lo = Math.min(lo, y); hi = Math.max(hi, y); ta = Math.min(ta, tAt(s)); tz = Math.max(tz, tAt(s)); } b.top(a, z, t0 + ta, t1 + tz, lo, { y1: hi, verbs: ['ridge', 'LJ'] }); };
    seg(0, K0); seg(K0, K0 + 1.5); seg(K0 + 1.5, tip);
    // the bottom chords hung a metre under, battens across a stride apart, either leg
    const by = (s) => yAt(s) - 1.25;
    for (const [a, z, c] of [[1, K0 - 0.75, 0], [K0 + 2.25, L - 1, dt]]) {
      if (z - a < 1.5) continue;
      const R = b.role('bar', { axis: 's', c, lo: a, hi: a, y: by(a) + 0.06, y1: by(z) + 0.06, pitch: PITCH, w, verbs: ['Ba'] });
      for (let s = a; s <= z + 1e-6; s += PITCH) { const y = by(s) + 0.06; b.t(s - 0.05, s + 0.05, c + t0, c + t1, y - 0.06, y); R.hi = s; }
      R.y1 = by(R.hi) + 0.06;
      for (const t of [t0, t1]) b.pole([a - 0.5, by(a - 0.5) + 0.03, c + t], [z + 0.5, by(z + 0.5) + 0.03, c + t], 0.05, 'clay');
      for (let s = a - 0.5; s < z; s += 1.5) for (const t of [t0 - 0.02, t1 + 0.02]) { b.pole([s, by(s), c + t], [s + 0.75, yAt(s + 0.75) - 0.5, c + t], 0.04, 'clay'); b.pole([s + 0.75, yAt(s + 0.75) - 0.5, c + t], [s + 1.5, by(s + 1.5), c + t], 0.04, 'clay'); }
    }
    // the kink: its chords torn and buckled out
    for (const t of [t0 - 0.05, t1 + 0.05]) { b.pole([K0 - 1, by(K0 - 1), t], [K0 + 0.4, yK - 2.2, t * 2.5 + dt * 0.4], 0.07, 'clay'); b.pole([K0 + 2, by(K0 + 2), t + dt], [K0 + 0.6, yK - 2, t * 2.5 + dt * 0.6], 0.07, 'clay'); }
    // its head sheave, the fall down past the heap to the hook in the water
    b.parts.push({ k: 'wheel', p: [tip - 0.5, yAt(L) + 0.1, dt + t1 + 0.1], r: 0.6, m: 'iron' });
    b.pole([tip - 0.3, yAt(L) - 0.4, dt], [tip + 0.6, -0.2, dt + 0.3], 0.025, 'rope');
    b.pbox(tip + 0.3, tip + 0.9, dt, dt + 0.6, -0.7, -0.1, 'clay'); b.pole([tip + 0.6, -0.7, dt + 0.3], [tip + 0.9, -1.2, dt + 0.5], 0.06, 'iron');
    // what is left of its tower, lying behind the cab: four chords, lacing between
    const ta = -2.5, tb = ta - 2, s0 = -4.5, s1 = s0 - sn(r.range(7, 10));
    for (const [t, y] of [[ta, 0.3], [tb, 0.3], [ta, 2.3], [tb, 2.3]]) b.pole([s0, y, t], [s1, y, t - 1], 0.2, 'clay');
    for (let s = s0, k = 0; s > s1; s -= 1.5, k++) { const f = (s - s0) / (s1 - s0); b.pole([s, 0.3, ta - f], [s - 1.5, 2.3, ta - f], 0.08, 'clay'); b.pole([s, k % 2 ? 0.3 : 2.3, tb - f], [s - 1.5, k % 2 ? 2.3 : 0.3, tb - f], 0.08, 'clay'); b.pole([s, 2.3, ta - f], [s, 2.3, tb - f], 0.08, 'clay'); b.pole([s, 0.3, ta - f], [s, 0.3, tb - f], 0.08, 'clay'); }
    // the cab's apex frame and slewing ring, lying out from its side
    b.parts.push({ k: 'wheel', p: [-1.75, 1.6, 2.1], r: 1.4, m: 'iron' });
    for (const s of [-3.5, 0]) b.pole([s, 0.4, 2], [-1.75, 2.6, 4.5], 0.1, 'clay');
  };

  // a cutting shed: plate on a brick plinth, a low-pitched roof, shutters at both ends rolled down to a crawl under a hood
  K.shed = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(8, 12)), W = P.W || 6, eave = qy(P.eave || r.range(4, 5)), gap = qy(P.gap || r.pick([1, 1.25])), hw = W / 2;
    b.c(0, L, -hw, hw, 0, eave, 'plate');
    b.c(0, L, -hw, hw, 0, 1, 'brick');
    b.a(0.5, L - 0.5, -hw + 0.5, hw - 0.5, 0, eave);
    let ridge = eave;
    for (let i = 0; ; i++) { const t = hw - i * XZ * 2, y = qy(eave + i * YL); if (t < 0.5) break; b.c(0, L, -t, t, y - YL, y, 'slate'); ridge = y; }
    b.top(0, L, -hw, hw, eave, { y1: ridge, verbs: ['top', 'H'] });
    // the doors: an opening, a shutter down to a crawl, a hood over it outside
    const dw = 1.5;
    for (const [s, n] of [[0, -1], [L - 0.5, 1]]) {
      b.a(s, s + 0.5, -dw, dw, 0, 3);
      b.c(s, s + 0.5, -dw, dw, gap, 3, 'iron');
      b.c(n < 0 ? -1 : L, n < 0 ? 0 : L + 1, -dw, dw, gap, qy(gap + 0.5), 'iron');
      b.c(n < 0 ? -1 : L, n < 0 ? 0 : L + 1, -dw - 0.5, dw + 0.5, qy(gap + 0.5), 2.5, 'plate');
      b.role('crawl', { s0: n < 0 ? -1 : L - 0.5, s1: n < 0 ? 0.5 : L + 1, t0: -dw, t1: dw, y: 0, h: gap, verbs: ['Cr'] });
    }
    for (const [a, z, e, n] of [[-1, 0, -1, -1], [L, L + 1, L + 1, 1]]) { b.top(a, z, -dw - 0.5, dw + 0.5, 2.5, { verbs: ['C', 'H'] }); b.lip('s', e, n, -dw - 0.5, dw + 0.5, 2.5, 0); }
    for (let s = 1; s < L; s += 1) for (const t of [-hw - 0.02, hw + 0.02]) b.pole([s, 1, t], [s, eave - 0.1, t], 0.012, 'iron');
    b.pole([L / 2, ridge, 0], [L / 2, ridge + 1.2, 0], 0.15, 'iron');
    b.parts.push({ k: 'smoke', p: [L / 2, ridge + 1.2, 0] });
  };

  // a rail wagon on its bogies: flat (a deck to vault onto) or open (sides to vault, a floor down in it)
  K.wagon = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(6, 8)), top = qy(P.top || r.range(1, 1.25)), kind = P.type || r.pick(['flat', 'open']), m = P.m || r.pick(['oxide', 'plate', 'black']);
    const t0 = -1, t1 = 1.5, tc = 0.25;
    b.c(0.5, 1.5, -0.5, 1, 0, 0.5, 'iron'); b.c(L - 1.5, L - 0.5, -0.5, 1, 0, 0.5, 'iron');
    if (kind === 'flat') {
      b.c(0, L, t0, t1, 0.5, top, m);
      b.top(0, L, t0, t1, top, { verbs: ['V', 'H'] });
    } else {
      b.c(0, L, t0, t1, 0.5, 0.75, m);
      b.c(0, L, t0, t0 + 0.5, 0.75, top, m); b.c(0, L, t1 - 0.5, t1, 0.75, top, m); b.c(0, 0.5, t0, t1, 0.75, top, m); b.c(L - 0.5, L, t0, t1, 0.75, top, m);
      b.top(0, L, t0, t1, 0.75, { y1: top, verbs: ['V', 'H'] });
    }
    for (const [e, n] of [[t0, -1], [t1, 1]]) b.lip('t', e, n, 0, L, top, 0);
    for (const s of [0.6, 1.4, L - 1.4, L - 0.6]) for (const k of [-1, 1]) b.parts.push({ k: 'wheel', p: [s, 0.4, tc + k * 1.3], r: 0.4, m: 'iron' });
    for (const s of [-0.25, L + 0.25]) for (const k of [-0.8, 0.8]) b.pole([s < 0 ? 0 : L, 0.75, tc + k], [s, 0.75, tc + k], 0.1, 'iron');
    for (const k of [-0.75, 0.75]) b.pbox(-2, L + 2, tc + k - 0.04, tc + k + 0.04, 0, 0.14, 'iron');
  };

  // a brick warehouse or works: flush glazing, a parapet, a sawtooth roof (teeth to vault), a cathead over a hoist door,
  // a chimney well away from it
  K.warehouse = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(10, 60)), D = W1(P.D || r.range(8, 14)), eave = qy(P.eave || r.range(6, 10)), hw = D / 2;
    b.c(0, L, -hw, hw, 0, eave, 'brick');
    for (let y = 1.25; y + 1.5 < eave; y += 3) { glaze(b, 't', -hw, -1, 1, L - 1, y, y + 1.5, { w: 1, h: 1.5, ds: 2.5 }); glaze(b, 't', hw, 1, 1, L - 1, y, y + 1.5, { w: 1, h: 1.5, ds: 2.5 }); }
    for (let y = 1.25; y + 1.5 < eave; y += 3) glaze(b, 's', L, 1, -hw + 1.5, hw - 2, y, y + 1.5, { w: 1, h: 1.5, ds: 2.5 });
    b.c(sn(L / 2), sn(L / 2) + 3, -hw, -hw + 0.5, 0, 3.5, 'black');
    // the roof: teeth along s, each a slope up then a glazed drop
    const tooth = qy(P.tooth || r.range(0.75, 1.25)), bay = sn(P.bay || r.range(4, 8));
    let maxY = eave;
    for (let s = 0; s < L - 1e-6; s += XZ) {
      const u = ((s + 0.25) % bay) / bay, y = qy(eave + tooth * u);
      if (y > eave) b.c(s, s + XZ, -hw + 0.5, hw - 0.5, eave, y, ((s + 0.25) % bay) > bay - 0.5 ? 'glass' : 'slate');
      maxY = Math.max(maxY, y);
    }
    // a parapet round it, a kerb high
    b.c(0, L, -hw, -hw + 0.5, eave, eave + 0.5, 'soot'); b.c(0, L, hw - 0.5, hw, eave, eave + 0.5, 'soot');
    b.top(0, L, -hw, hw, eave, { y1: maxY + 0.5, verbs: ['top', 'H', 'LJ', 'V'] });
    for (let s = bay - 0.5; s < L; s += bay) b.lip('s', s + 0.5, 1, -hw + 0.5, hw - 0.5, qy(eave + tooth * (1 - 0.25 / bay)), eave, { verbs: ['V'] });
    for (const [e, n] of [[-hw, -1], [hw, 1]]) { b.lip('t', e, n, 0, L, eave + 0.5, null); b.wall('t', e, n, 0, L, 0, eave); }
    for (const [e, n] of [[0, -1], [L, 1]]) b.wall('s', e, n, -hw, hw, 0, eave, { verbs: ['WR', 'K'] });
    // a cathead over the hoist door on the gable, high and out of reach of anything but the roof
    b.pole([L, eave - 0.3, 0], [L + 1.5, eave - 0.3, 0], 0.12, 'wood');
    b.pole([L + 1.4, eave - 0.3, 0], [L + 1.4, eave - 3, 0], 0.015, 'rope');
    glaze(b, 's', L, 1, -1, 1, eave - 3, eave - 0.75, { m: 'black', w: 2, h: 2.25 });
    if (P.chimney !== false && r.chance(P.chimney ? 1 : 0.5)) {
      const cs = -6, ch = qy(r.range(eave + 8, eave + 14));
      b.c(cs - 1, cs + 1, -1, 1, 0, ch - 1, 'brick');
      b.c(cs - 1.5, cs + 1.5, -1.5, 1.5, ch - 1, ch, 'soot');
      b.parts.push({ k: 'smoke', p: [cs, ch, 0] });
    }
  };

  // a tenement: storeys of brick with flush glazing, an iron fire escape up one face (landings and ladders at
  // alternating ends), a parapet, chimney stacks on the roof
  K.tenement = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(10, 14)), D = W1(P.D || r.range(6, 8)), n = P.storeys || r.int(3, 5), sh = 3, hw = D / 2, roof = n * sh;
    b.c(0, L, -hw, hw, 0, roof, 'brick');
    for (let k = 0; k < n; k++) {
      const y = k * sh + 1;
      glaze(b, 't', -hw, -1, 1, L - 1, y, y + 1.5, { w: 1, h: 1.5, ds: 2 });
      glaze(b, 't', hw, 1, 1.5, L - 1, y, y + 1.5, { w: 1, h: 1.5, ds: 2 });
    }
    b.c(1, 2.5, -hw, -hw + 0.5, 0, 2.5, 'black');
    b.c(0, L, -hw, -hw + 0.5, roof, roof + 0.5, 'soot'); b.c(0, L, hw - 0.5, hw, roof, roof + 0.5, 'soot');
    b.c(0, 0.5, -hw, hw, roof, roof + 0.5, 'soot'); b.c(L - 0.5, L, -hw, hw, roof, roof + 0.5, 'soot');
    b.top(0, L, -hw, hw, roof, { y1: roof + 0.5, rest: true, verbs: ['top', 'rest', 'LJ'] });
    for (const [axis, e, nn, lo, hi] of [['s', 0, -1, -hw, hw], ['s', L, 1, -hw, hw], ['t', -hw, -1, 0, L]]) b.lip(axis, e, nn, lo, hi, roof + 0.5, null);
    // chimney stacks a catch over the roof
    const ch = qy(r.range(1.75, 2.25));
    for (const s of [1, L - 2]) { b.c(s, s + 1, -0.5, 0.5, roof, roof + ch, 'brick'); b.top(s, s + 1, -0.5, 0.5, roof + ch, { verbs: ['perch'] }); for (const [axis, e, nn, lo, hi] of [['s', s, -1, -0.5, 0.5], ['s', s + 1, 1, -0.5, 0.5], ['t', -0.5, -1, s, s + 1], ['t', 0.5, 1, s, s + 1]]) b.lip(axis, e, nn, lo, hi, roof + ch, roof); b.parts.push({ k: 'smoke', p: [s + 0.5, roof + ch, 0] }); }
    // the fire escape on the +t face: landings at each floor, each flight up the end of the landing it tops out on (the
    // last up the wall to the roof), its foot on the one below, which runs on past that end
    const f0 = 3, f1 = sn(Math.min(L - 3, f0 + 3.5)), end = (k) => (k % 2 ? f1 : f0);
    for (let k = 1; k <= n; k++) {
      const y = k * sh, E = end(k), y0 = (k - 1) * sh + (k === 1 ? 0.5 : 0.1);
      if (k < n) {
        const a = end(k + 1) === f0 ? f0 - 1 : f0, z = end(k + 1) === f1 ? f1 + 1 : f1;
        b.c(a, z, hw, hw + 1, y - YL, y, 'iron'); b.top(a, z, hw, hw + 1, y, { rest: false, verbs: ['rest', 'F'] });
        b.ladder('s', E, E === f1 ? 1 : -1, hw + 0.25, hw + 0.75, y0, y + PITCH, { bare: true, top: y });
      } else { const at = E === f1 ? f1 + 0.25 : f0 - 0.75; b.ladder('t', hw, 1, at, at + 0.5, y0, y + 0.5); }
    }
    b.wall('s', 0, -1, -hw, hw, 0, roof, { verbs: ['WR', 'K'] }); b.wall('s', L, 1, -hw, hw, 0, roof, { verbs: ['WR', 'K'] });
  };

  // a steel cabin or deckhouse standing on its own
  K.cabin = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(3, 6)), W = W1(P.W || r.range(3, 5)), h = qy(P.h || r.pick([2.5, 2.75, 3.5, 3.75]));
    house(b, 0, L, -W / 2, W / 2, 0, h, { m: P.m || r.pick(['pale', 'oxide', 'plate']), base: 0 });
    for (let s = 0.75; s < L; s += 2) b.pole([s, h, -W / 2 + 0.5], [s, h + 1.2, -W / 2 + 0.5], 0.12, 'iron');
  };

  // a lattice mast: four chords, a ladder up one face, cross-bars at each bay to hang from, platforms, a lamp on top
  K.mast = (b) => {
    const r = b.r, P = b.P, bay = qy(P.bay || r.range(2, 3)), nb = P.bays || r.int(4, 8), w = 2, H = nb * bay;
    b.c(-1.5, 1.5, -1.5, 1.5, 0, 0.5, 'stone');
    b.top(-1.5, 1.5, -1.5, 1.5, 0.5, { verbs: ['ground'] });
    for (const s of [-1, 0.5]) for (const t of [-1, 0.5]) b.c(s, s + XZ, t, t + XZ, 0.5, H, 'iron');
    b.ladder('t', -1, -1, -0.5, 0.5, 0.75, H, { inset: true });
    for (let k = 1; k < nb; k++) {
      const y = qy(0.5 + k * bay);
      b.t(1, 1.06, -0.5, 0.5, y - 0.06, y, 'bar');
      for (let i = 0; i < 2; i++) b.pole([1.02, y - bay, i ? -1 : 1], [1.02, y, i ? 1 : -1], 0.025, 'iron');
    }
    b.role('bar', { axis: 'y', s: 1.03, lo: 0.5 + bay, hi: 0.5 + (nb - 1) * bay, pitch: bay, verbs: bay <= 0.9 ? ['Ba'] : ['Dy'] });
    b.c(-1.5, 1.5, -1, 1.5, H - YL, H, 'iron');
    b.top(-1.5, 1.5, -1, 1.5, H, { rest: true, verbs: ['rest'] });
    b.lamp(0, H + 1.4, 0, 'arc');
    b.pole([0, H, 0], [0, H + 1.3, 0], 0.05, 'iron');
    // an anemometer's head: a post up off the platform, its cups spinning, a vane
    if (P.cups) {
      b.x(-0.2, 0.2, 0.3, 0.7, H, H + 2.75, 'post', 0);
      for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2, c = Math.cos(a) * 0.9, d = 0.5 + Math.sin(a) * 0.9; b.pole([0, H + 2.6, 0.5], [c, H + 2.6, d], 0.03, 'iron'); b.pbox(c - 0.15, c + 0.15, d - 0.15, d + 0.15, H + 2.45, H + 2.75, 'iron'); }
      b.pole([0, H + 2.75, 0.5], [0, H + 3.4, 0.5], 0.03, 'iron'); b.pole([-0.6, H + 3.3, 0.5], [0.6, H + 3.3, 0.5], 0.03, 'iron'); b.pbox(-0.7, -0.4, 0.45, 0.55, H + 3.15, H + 3.45, 'iron');
    }
    void w;
  };

  // a fender ladder up a face (t = 0, out to -t): rungs from under the water to the top, a pale fender beside it
  K.fender = (b) => {
    const P = b.P, top = qy(P.top || 3);
    b.wet();
    b.c(-1, 2, 0, 1.5, -1.5, top, 'stone');
    b.top(-1, 2, 0, 1.5, top, { verbs: ['ground'] });
    b.ladder('t', 0, -1, 0.25, 0.75, -0.45, top, { exit: true });
    b.pbox(-0.6, -0.2, -0.3, 0, -0.3, top - 0.3, 'bone');
  };

  // bollard: a kerb, or a post high enough to vault
  K.bollard = (b) => {
    const r = b.r, P = b.P, h = qy(P.h || r.pick([0.5, 0.75, 1])), m = P.m || 'iron';
    b.c(-0.5, 0.5, -0.5, 0.5, 0, h - YL, m); b.c(-0.5, 0.5, -0.5, 0.5, h - YL, h, m);
    b.top(-0.5, 0.5, -0.5, 0.5, h, { verbs: h >= 0.75 ? ['V'] : ['kerb'] });
    if (h >= 0.75) for (const [axis, e, n] of [['s', 0.5, 1], ['s', -0.5, -1], ['t', 0.5, 1], ['t', -0.5, -1]]) b.lip(axis, e, n, -0.5, 0.5, h, 0);
  };

  // a gangway: a narrow way of steps from one deck down or up to another, rails beside it to be seen
  K.gangway = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(4, 8)), dy = qy(P.dy !== undefined ? P.dy : r.range(-2, 2)), w = 1;
    for (let s = 0; s < L - 1e-6; s += XZ) { const y = qy(dy * (s + 0.25) / L); b.c(s, s + XZ, 0, w, y - YL, y, 'iron'); }
    b.top(0, L, 0, w, Math.min(0, dy), { y1: Math.max(0, dy), verbs: ['walk'] });
    for (const t of [0, w]) { b.pole([0, 1, t], [L, dy + 1, t], 0.03, 'iron'); for (let s = 0; s <= L; s += 1) b.pole([s, (dy * s) / L, t], [s, (dy * s) / L + 1, t], 0.02, 'iron'); }
  };

  // a slipway: a long ramp of stone out of the sea to a head at the quay, two tarred groundways up it, a hull on her
  // cradle of blocks and shores part way up (stern to the water), the winch house on the head, its wire down to her
  K.slipway = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(30, 44)), hw = W1(P.W || r.range(10, 14)) / 2, top = qy(P.top || r.range(3, 4)), toe = -1.5, hd = sn(P.head || r.range(6, 8));
    const yAt = (s) => qy(toe + ((top - toe) * (s + 0.25)) / L), gw = [[-2.5, -1.5], [1.5, 2.5]];
    for (let s = 0; s < L - 1e-6; s += XZ) {
      const y = yAt(s);
      b.c(s, s + XZ, -hw, hw, -2, y, 'stone');
      if (Math.round(s * 2) % 6 === 0) b.c(s, s + XZ, -hw, hw, y - YL, y, 'lime');
      for (const [a, z] of gw) b.c(s, s + XZ, a, z, y - YL, y, 'black');
    }
    b.c(L, L + hd, -hw, hw, -2, top, 'stone'); b.c(L, L + hd, -hw, hw, top - YL, top, 'lime');
    b.top(0, L + hd, -hw, hw, toe, { y1: top, verbs: ['walk', 'exit'] });
    b.role('exit', { kind: 'slipway', s0: 0, s1: L, t0: -hw, t1: hw, y: 0 });
    for (const [e, n] of [[-hw, -1], [hw, 1]]) b.lip('t', e, n, L, L + hd, top, null, { verbs: ['C'] });
    b.lip('s', L + hd, 1, -hw, hw, top, null, { verbs: ['C'] });
    // the hull on the ways, her keel level on blocks that stand taller down the slope, narrowing down to them
    if (P.hull !== false) {
      const hl = sn(Math.min(L * 0.55, r.range(14, 20))), h1 = sn(L - 2), h0 = h1 - hl, kb = qy(yAt(h1) + 0.75), hwh = r.pick([2.5, 3]), dk = qy(kb + r.range(4.5, 6));
      const H = hull(b, { s0: h0, L: hl, hw: hwh, deck: dk, keel: kb, bow: hl * 0.3, stern: 2, rake: 0.8, rakeA: 0.3, sheer: 0.5, m: P.m || r.pick(['black', 'oxide', 'plate']), boot: ['oxblood', kb + 1.25], bulwark: 0.5 });
      for (let s = h0 + 2; s < h1 - 2; s += 2.5) if (Math.min(H.half(s + 0.25, kb + 0.1), H.half(s + 0.75, kb + 0.1)) >= XZ) b.c(s, s + 1, -0.5, 0.5, -1, kb, 'oxide');
      b.top(h0, h1, -hwh, hwh, H.deckAt(h0 + hl / 2), { y1: H.top + 0.5, verbs: ['top', 'LJ'] });
      for (let s = h0 + 2; s < h1 - 2; s += 3) for (const k of [-1, 1]) { const y = kb + 1.75, w = H.half(s + 0.25, y); b.pole([s, yAt(s), k * (w + 2.5)], [s, y, k * w], 0.12, 'wood'); }
      for (let s = h0 + 1; s < h1 - 1; s += 1.5) for (const [a, z] of gw) b.pole([s, yAt(s) + 0.1, (a + z) / 2], [s, kb + 0.6, Math.sign(a) * 1.2], 0.1, 'wood');
      b.pole([h1 - 1, H.deckAt(h1) - 0.3, 0], [L + hd - 2, top + 1.2, 0], 0.03, 'rope');
    }
    // the winch house on the head, its drum to be seen through the door
    house(b, L + hd - 4.5, L + hd - 0.5, -hw + 1, -hw + 4, top, 2.75, { m: 'black', base: top, windows: false });
    b.c(L + hd - 4.5, L + hd - 4, -hw + 1.5, -hw + 3.5, top, top + 2, 'glass');
    b.wet();
  };

  // fillers: a stack of plate (a catch or a top), a stack of crates, a cluster of piles
  K.plates = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(3, 6)), W = sn(P.W || r.range(2, 3)), h = qy(P.h || r.range(1.75, 2.5));
    b.c(0, L, 0, W, 0, h - YL, 'plate'); b.c(0, L, 0, W, h - YL, h, 'rust');
    for (let y = 0.25; y < h - 0.2; y += 0.25) for (const t of [-0.01, W + 0.01]) b.pole([0.1, y, t], [L - 0.1, y, t], 0.008, 'iron');
    b.top(0, L, 0, W, h, { verbs: ['H', 'C'] });
    for (const [axis, e, n, lo, hi] of [['t', 0, -1, 0, L], ['t', W, 1, 0, L]]) b.lip(axis, e, n, lo, hi, h, 0);
    for (const [e, n] of [[0, -1], [L, 1]]) b.lip('s', e, n, 0, W, h, 0);
  };
  K.crates = (b) => {
    const r = b.r, P = b.P, n = P.n || r.int(2, 4);
    const hs = [];
    for (let i = 0; i < n; i++) {
      const h = qy(r.pick([1, 1.25, 2])), s = i * 1.5;
      b.c(s, s + 1.5, 0, 1.5, 0, h, 'oxide');
      b.top(s, s + 1.5, 0, 1.5, h, { verbs: ['H', 'V'] });
      hs.push([s, h]);
    }
    hs.forEach(([s, h], i) => {
      for (const [axis, e, nn, lo, hi] of [['t', 0, -1, s, s + 1.5], ['t', 1.5, 1, s, s + 1.5]]) b.lip(axis, e, nn, lo, hi, h, 0);
      for (const [e, nn, o] of [[s, -1, hs[i - 1]], [s + 1.5, 1, hs[i + 1]]]) if (!o || o[1] < h) b.lip('s', e, nn, 0, 1.5, h, o ? o[1] : 0);
    });
  };
  K.piles = (b) => {
    const r = b.r, P = b.P, top = qy(P.top || r.range(1.5, 3));
    b.wet();
    b.c(0, 1, 0, 1, -1.5, top, 'black');
    b.top(0, 1, 0, 1, top, { verbs: ['H'] });
    for (const [s, t] of [[-0.6, 0.2], [1.2, 0.4], [0.3, 1.3]]) b.pole([s, -1, t], [s + 0.1, top - r.range(0.4, 1.5), t], 0.14, 'wood');
  };

  // ------------------------------------------------------------ landmarks: the anchors the planner names, big and read from afar
  // a lighthouse: a round tower tapering from a straight foot, banded, a gallery round its head, the lamp room, a cap
  K.lighthouse = (b) => {
    const r = b.r, P = b.P, H = qy(P.H || r.range(12, 14)), R0 = P.R || r.pick([2.5, 3]), R1 = R0 - r.pick([0.75, 1]), band = P.band !== undefined ? P.band : r.chance(0.6), m2 = r.pick(['oxblood', 'black']);
    const rf = (y) => (y < 4.5 ? R0 : R0 - ((R0 - R1) * (y - 4.5)) / (H - 4.5));
    round(b, 0, 0, rf, 0, H, (y) => (y < 1.5 ? 'stone' : band && Math.floor((y - 1.5) / 3) % 2 ? m2 : 'pale'));
    b.c(-R0, -R0 + XZ, -0.5, 0.5, 0, 2.25, 'black');
    for (let y = 5.5, k = 0; y < H - 2; y += 3, k++) { const w = fl(rf(y) + 0.25), t = k % 2 ? -w : w - XZ; b.c(0, XZ, t, t + XZ, y, y + 0.75, 'glass'); }
    round(b, 0, 0, R1 + 0.75, H, H + 0.5, 'black');
    for (let k = 0; k < 12; k++) { const a = (k * Math.PI) / 6, c = Math.cos(a) * (R1 + 0.6), d = Math.sin(a) * (R1 + 0.6); b.pole([c, H + 0.5, d], [c, H + 1.5, d], 0.03, 'iron'); b.pole([c, H - 1.2, d * 0.7], [c * 0.8, H, d * 0.8], 0.06, 'iron'); }
    round(b, 0, 0, 1.5, H + 0.5, H + 2.5, 'glass');
    for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; b.pole([Math.cos(a) * 1.55, H + 0.5, Math.sin(a) * 1.55], [Math.cos(a) * 1.55, H + 2.5, Math.sin(a) * 1.55], 0.04, 'iron'); }
    round(b, 0, 0, (y) => 1.9 - (y - H - 2.5) * 0.95, H + 2.5, H + 4, 'black');
    b.pole([0, H + 4, 0], [0, H + 5.5, 0], 0.05, 'iron'); b.pole([0, H + 5.2, -0.6], [0, H + 5.2, 0.6], 0.03, 'iron');
    b.lamp(0, H + 1.5, 0, 'oil');
  };

  // a clock tower: a square brick shaft, quoins, string courses, a clock on each face, a belfry of louvres, a cornice
  // and a spire
  K.clocktower = (b) => {
    const r = b.r, P = b.P, w = P.w || r.pick([2.5, 3]), H = qy(P.H || r.range(17, 21)), sp = qy(P.spire || r.range(7, 9)), cy = H - 8, cr = w - 1;
    b.c(-w, w, -w, w, 0, H, 'brick');
    b.c(-w, w, -w, w, 0, 1.5, 'soot');
    for (let y = 1.5; y < H - 1; y += 1) for (const [s, t] of [[-w, -w], [w - XZ, -w], [-w, w - XZ], [w - XZ, w - XZ]]) b.c(s, s + XZ, t, t + XZ, y, y + 0.5, 'lime');
    for (const y of [qy(H * 0.3), H - 5.5]) b.c(-w - XZ, w + XZ, -w - XZ, w + XZ, y, y + 0.5, 'soot');
    b.c(-w, -w + XZ, -XZ, XZ, 0, 2.75, 'black');
    for (const [axis, e, n] of [['s', -w, -1], ['s', w, 1], ['t', -w, -1], ['t', w, 1]]) {
      const cut = n > 0 ? [e - XZ, e] : [e, e + XZ], out = n > 0 ? [e, e + XZ] : [e - XZ, e];
      const put = (a0, a1, y0, y1, m, o) => (axis === 's' ? b.c((o || cut)[0], (o || cut)[1], a0, a1, y0, y1, m) : b.c(a0, a1, (o || cut)[0], (o || cut)[1], y0, y1, m));
      put(-0.5, 0.5, qy(H * 0.3) + 1.5, qy(H * 0.3) + 3.5, 'glass');
      for (const a of [-1.5, 0.5]) put(a, a + 1, H - 4.5, H - 1.25, 'black');
      // the clock: a pale dial standing out of the face, its hands
      for (let a = -cr; a < cr - 1e-6; a += XZ) { const u = a + 0.25, hh = Math.sqrt(Math.max(0, cr * cr - u * u)) + 0.15; put(a, a + XZ, qy(cy - hh), qy(cy + hh), 'pale', out); }
      const f = e + n * 0.55, at = (a, y) => (axis === 's' ? [f, y, a] : [a, y, f]);
      b.pole(at(0, cy), at(0, cy + cr * 0.8), 0.06, 'iron'); b.pole(at(0, cy), at(cr * 0.55, cy - cr * 0.3), 0.07, 'iron');
    }
    b.c(-w - XZ, w + XZ, -w - XZ, w + XZ, H, H + 0.5, 'soot');
    const st = Math.round(w / XZ), top = spire(b, 0, 0, w, w, H + 0.5, Math.max(YL, qy(sp / st)), 'slate');
    b.pole([0, top, 0], [0, top + 2, 0], 0.06, 'iron'); b.pole([-0.6, top + 1.6, 0], [0.6, top + 1.6, 0], 0.03, 'iron');
    for (const [axis, e, n] of [['s', -w, -1], ['s', w, 1], ['t', -w, -1], ['t', w, 1]]) if (!(axis === 's' && n < 0)) b.wall(axis, e, n, -w, w, 0, qy(H * 0.3));
  };

  // a chapel's nave: stone walls between buttresses, lancets, a steep slated roof between coped gables, a chancel east
  // of it lower and narrower, a bellcote on the west gable
  K.nave = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(13, 17)), hw = P.hw || r.pick([4, 4.5]), eave = qy(P.eave || r.range(5.5, 6.5)), cl = sn(P.cl || r.range(4, 6)), ch = hw - 1.5, ce = qy(eave - 1), pitch = 0.75;
    b.c(0, L, -hw, hw, 0, eave, 'stone'); b.c(L, L + cl, -ch, ch, 0, ce, 'stone');
    const nb = Math.max(3, Math.round(L / 3.5));
    for (let i = 0; i <= nb; i++) {
      const s = sn((i * (L - XZ)) / nb);
      for (const k of [-1, 1]) b.c(s, s + XZ, k < 0 ? -hw - XZ : hw, k < 0 ? -hw : hw + XZ, 0, eave - 1, 'stone');
      if (i < nb) { const m = sn((((i + 0.5) * (L - XZ)) / nb)); for (const k of [-1, 1]) { const t = k < 0 ? -hw : hw - XZ; b.c(m - 0.5, m + 0.5, t, t + XZ, 1.5, 4, 'glass'); b.c(m, m + XZ, t, t + XZ, 4, 4.5, 'glass'); } }
    }
    const ridge = roof(b, XZ, L - XZ, 0, hw + XZ, eave, pitch, 'slate');
    for (const s of [0, L - XZ]) roof(b, s, s + XZ, 0, hw, eave, pitch, 'lime');
    roof(b, L, L + cl + XZ, 0, ch + XZ, ce, pitch, 'slate');
    b.c(0, XZ, -1, 1, 0, 2.5, 'black'); b.c(0, XZ, -0.5, 0.5, 2.5, 3, 'black');
    for (let a = -1; a < 1; a += XZ) { const u = a + 0.25, hh = Math.sqrt(1 - u * u); b.c(0, XZ, a, a + XZ, qy(eave + 1.5 - hh), qy(eave + 1.5 + hh), 'glass'); }
    b.c(L + cl - XZ, L + cl, -0.5, 0.5, 1.5, 4, 'glass');
    // the bellcote: a little gable of its own on the west gable's apex, open, its bell, a cross
    const by = qy(ridge - 1.5);
    b.c(0, 1, -1, 1, by, by + 3.5, 'lime'); b.a(0, 1, -0.5, 0.5, by + 1.5, by + 3);
    b.pbox(0.3, 0.7, -0.3, 0.3, by + 2.1, by + 2.8, 'iron');
    const bt = roof(b, -0.5, 1.5, 0, 1.5, by + 3.5, 0.5, 'slate');
    b.pole([0.5, bt, 0], [0.5, bt + 1.5, 0], 0.06, 'iron'); b.pole([0.5, bt + 1.1, -0.4], [0.5, bt + 1.1, 0.4], 0.05, 'iron');
  };

  // a pithead headframe: four legs up to the sheave deck, girts and bracing between, raking back-legs down to the
  // winding house (or footings of their own), the sheave wheels on its head, big and open; the winding house behind
  K.headframe = (b) => {
    const r = b.r, P = b.P, H = qy(P.H || r.range(17, 20)), R = P.R || r.pick([2.5, 3]), house = P.house !== undefined ? P.house : r.chance(0.5), m = P.m || r.pick(['black', 'oxide']);
    const B = sn(P.B || H * r.range(0.45, 0.55)), ws = 1.5, wt = 2;
    for (const s of [-ws, ws - 1]) for (const t of [-wt, wt - 1]) b.c(s, s + 1, t, t + 1, 0, H, m);
    const gy = []; for (let y = 5; y < H - 1; y += 4) gy.push(y);
    girts(b, ws, wt, gy, m);
    for (const [axis, e, lo, hi] of [['s', -ws - 0.02, -wt, wt], ['s', ws + 0.02, -wt, wt], ['t', -wt - 0.02, -ws, ws], ['t', wt + 0.02, -ws, ws]]) brace(b, axis, e, lo, hi, [0, ...gy, H], 0.05);
    b.c(-ws - 1, ws + 1, -wt - XZ, wt + XZ, H, H + 0.5, 'iron');
    // the sheaves: two wheels side by side on bearings, their ropes down the shaft and back to the drum
    const cy = H + 0.5 + R, wheels = P.wheels || r.pick([1, 2]), tw = wheels === 2 ? [[-1.5, -1], [1, 1.5]] : [[-0.5, 0.5]];
    for (const [t0, t1] of tw) wheel(b, 0, cy, R, XZ, t0, t1, 'black');
    for (const t of [-wt, wt - XZ]) b.c(-XZ, XZ, t, t + XZ, H + 0.5, qy(cy + 0.5), 'iron');
    b.pole([0, cy, -wt], [0, cy, wt], 0.12, 'iron');
    for (const [t0, t1] of tw) { const tc = (t0 + t1) / 2; b.pole([R, cy, tc], [R, 0, tc], 0.03, 'rope'); b.pole([0, cy + R, tc], [-B - 2, (house ? 5 : 3), tc * 0.5], 0.03, 'rope'); }
    b.pbox(R - 0.7, R + 0.7, -0.7, 0.7, 1, 3, 'iron');
    // the back-legs, raking from the head down behind it
    const foot = house ? qy(P.eave || 6) + 1 : 5;
    for (const t of [-wt, wt - XZ]) slant(b, -B, -ws, t, t + XZ, (s) => foot + ((H - foot) * (s + B)) / (B - ws), 0.6);
    if (!house) for (const t of [-wt - XZ, wt - XZ]) b.c(-B - XZ, -B + XZ, t, t + 1, 0, foot, 'stone');
    else {
      const e = qy(P.eave || 6), h0 = -B - sn(r.range(6, 8)), h1 = -B + 2, hw = 3.5;
      b.c(h0, h1, -hw, hw, 0, e, 'brick');
      for (let s = h0 + 1; s < h1 - 1; s += 2) for (const t of [-hw, hw - XZ]) b.c(s, s + 1, t, t + XZ, 1.5, 4, 'glass');
      b.c(h1 - XZ, h1, -1, 1, 0, 3, 'black');
      const rd = roof(b, h0 - XZ, h1 + XZ, 0, hw + XZ, e, XZ, 'slate');
      b.c(h0 + 1, h0 + 2, -0.5, 0.5, e, rd + 4, 'brick'); b.c(h0 + 0.5, h0 + 2.5, -1, 1, rd + 3.5, rd + 4, 'soot');
      b.parts.push({ k: 'smoke', p: [h0 + 1.5, rd + 4, 0] });
      for (const t of [-hw, hw]) b.wall('t', t, Math.sign(t), h0, h1, 0, e);
    }
    b.lamp(0, H + 0.8, wt + 0.3, 'arc');
  };

  // a tunnel mouth: a stone face with a round arch through it, a ring of voussoirs and a keystone, a coping over, wing
  // walls either side, the cable's rails running in
  K.portal = (b) => {
    const r = b.r, P = b.P, hw = sn(P.W || r.range(9, 11)) / 2, H = qy(P.H || r.range(8, 9.5)), D = sn(P.D || r.range(3, 5)), ow = P.ow || r.pick([2.5, 3]), sp = qy(P.spring || r.range(2.5, 3.5)), wing = sn(P.wing || r.range(2.5, 3.5));
    const S = sn(hw);
    for (let s = -S; s < S - 1e-6; s += XZ) {
      const u = Math.abs(s + XZ / 2), lo = u < ow ? qy(sp + Math.sqrt(ow * ow - u * u)) : 0, ring = u < ow + 1 ? qy(sp + Math.sqrt(Math.max(0, (ow + 1) * (ow + 1) - u * u))) : 0;
      b.c(s, s + XZ, 0, D, lo, H - XZ, 'stone');
      if (ring) b.c(s, s + XZ, 0, XZ, Math.max(lo, u >= ow ? sp : lo), ring + (u < 0.5 ? 0.5 : 0), 'lime');
      if (u >= ow && u < ow + 1) b.c(s, s + XZ, 0, XZ, 0, sp, 'lime');
    }
    b.c(-S - XZ, S + XZ, -XZ, D, H - XZ, H, 'soot');
    b.c(-1, 1, 0, XZ, H - 2, H - 1.25, 'pale');
    for (const k of [-1, 1]) { const a = k < 0 ? -S - wing : S, z = k < 0 ? -S : S + wing; b.c(a, z, 0, 1, 0, 4.75, 'stone'); b.c(a, z, -0.5, 1, 4.75, 5, 'soot'); }
    for (const k of [-0.75, 0.75]) b.pbox(k - 0.04, k + 0.04, -6, D + 2, 0, 0.14, 'iron');
    for (let t = -6; t < D + 2; t += 2.5) b.pole([0, 0.2, t], [0, 0.2, t + 0.3], 0.12, 'iron');
    b.pole([0, 0.3, -8], [0, 0.3, D + 2], 0.02, 'rope');
    for (const k of [-1, 1]) b.wall('t', 0, -1, k < 0 ? -S : ow + 1, k < 0 ? -ow - 1 : S, 0, H - 1);
  };

  // a spoil-tip gantry: a square trestle of four legs braced, a hopper on its head narrowing down to its spout, a deck,
  // and the tip road running off it on a girder with a tub on its end
  K.tipgantry = (b) => {
    const r = b.r, P = b.P, H = qy(P.H || r.range(9, 11)), ws = P.ws || r.pick([3, 3.5]), wt = P.wt || r.pick([2.5, 3]), run = sn(P.run || r.range(4, 6)), m = 'black';
    for (const s of [-ws, ws - 1]) for (const t of [-wt, wt - 1]) b.c(s, s + 1, t, t + 1, 0, H, m);
    const gy = [5, qy((5 + H) / 2)];
    girts(b, ws, wt, gy, 'iron');
    for (const [axis, e, lo, hi] of [['s', -ws - 0.02, -wt, wt], ['s', ws + 0.02, -wt, wt], ['t', -wt - 0.02, -ws, ws], ['t', wt + 0.02, -ws, ws]]) brace(b, axis, e, lo, hi, [0, ...gy, H], 0.06);
    b.c(-ws - XZ, ws + XZ, -wt - XZ, wt + XZ, H, H + XZ, 'iron');
    // the hopper, wider every course up, hollow
    let w = 1.5, y = H + XZ;
    for (; w <= Math.min(ws, wt) + 0.5 + 1e-6; w += XZ, y = qy(y + 0.75)) { b.c(-w, w, -w, w, y, qy(y + 0.75), 'oxide'); if (w > 1.5) b.a(-w + 1, w - 1, -w + 1, w - 1, y, qy(y + 0.75)); }
    w -= XZ;
    b.c(-w, w, -w, -w + XZ, y - 0.5, y, 'black'); b.c(-w, w, w - XZ, w, y - 0.5, y, 'black');
    b.c(-XZ, XZ, -XZ, XZ, H - 2, H, 'oxide');
    // the tip road off the deck, on a girder, a raking strut under it, the tub at its end
    const e = ws + XZ + run;
    b.c(ws + XZ, e, -1, 1, H, H + XZ, 'iron');
    for (const k of [-0.6, 0.6]) b.pbox(-ws, e, k - 0.04, k + 0.04, H + XZ, H + 0.64, 'iron');
    for (const k of [-0.9, 0.9]) b.pole([ws, H - 4, k], [e - 0.5, H, k], 0.08, 'iron');
    b.c(e - 2.5, e - XZ, -1, 1, H + XZ, H + 1.75, 'rust');
    b.pole([e, H, 0], [e + 4, 0, 0], 0.05, 'rope');
  };

  // a steam derrick crane: its cab and boiler on the ground, a mast with stays, a lattice jib luffed up off the mast foot,
  // the fall down to the hook
  K.steamcrane = (b) => {
    const r = b.r, P = b.P, J = P.J || r.range(13, 16), ang = P.ang || r.range(0.75, 0.95), M = qy(P.M || r.range(5, 7));
    b.c(-3, 1.5, -1.5, 1.5, 0, 4.5, P.m || r.pick(['black', 'oxide', 'plate']));
    b.c(-3.5, 2, -2, 2, 4.5, 4.75, 'slate');
    glaze(b, 't', -1.5, -1, -2.5, 1, 1.5, 2.5, { w: 1, h: 1, ds: 1.5 }); glaze(b, 't', 1.5, 1, -2.5, 1, 1.5, 2.5, { w: 1, h: 1, ds: 1.5 });
    b.c(-3, -2.5, -1.5, -0.5, 0.5, 2.5, 'black');
    b.c(-2.5, -2, -0.5, 0, 4.75, 7.75, 'black'); b.parts.push({ k: 'smoke', p: [-2.25, 7.75, -0.25] });
    // the mast, its two stays back to the ground
    const my = qy(4.75 + M);
    b.c(0.5, 1, -0.5, 0, 4.75, my, 'iron');
    for (const k of [-1, 1]) b.pole([0.75, my - 0.2, -0.25], [-7, 0, k * 5], 0.12, 'iron');
    // the jib: two chords, lacing between, rising off the foot
    const c = Math.cos(ang), sn_ = Math.sin(ang), s0 = 1.5, y0 = 5, s1 = sn(s0 + J * c);
    const yAt = (s) => y0 + (s - s0) * (sn_ / c);
    for (const t of [-0.5, 0.25]) { slant(b, s0, s1, t, t + 0.25, yAt, 0.35); slant(b, s0 + 0.5, s1, t, t + 0.25, (s) => yAt(s) + 1.1, 0.3); }
    for (let s = s0 + 0.5, k = 0; s < s1 - 1; s += 1, k++) for (const t of [-0.4, 0.4]) b.pole(k % 2 ? [s, yAt(s) - 0.2, t] : [s, yAt(s) + 0.95, t], k % 2 ? [s + 1, yAt(s + 1) + 0.95, t] : [s + 1, yAt(s + 1) - 0.2, t], 0.035, 'iron');
    const ty = qy(yAt(s1));
    b.pbox(s1 - XZ, s1 + XZ, -XZ, XZ, ty - 0.5, ty + 0.25, 'iron');
    b.pole([0.75, my, -0.25], [s1, ty + 0.2, 0], 0.025, 'rope');
    const hy = qy(r.range(2, 4));
    b.pole([s1 + 0.3, ty - 0.4, 0], [s1 + 0.3, hy + 0.5, 0], 0.02, 'rope');
    b.pbox(s1, s1 + 0.6, -0.3, 0.3, hy, hy + 0.5, 'iron'); b.pole([s1 + 0.3, hy, 0], [s1 + 0.3, hy - 0.5, 0.25], 0.05, 'iron');
  };

  // a lattice pylon: four legs leaning in from a broad foot, girts and bracing, two cross-arms with their strings, a peak
  K.pylon = (b) => {
    const r = b.r, P = b.P, H = qy(P.H || r.range(21, 24)), w0 = P.w || r.pick([2.5, 3]), arm = sn(P.arm || r.range(3, 4)), m = 'iron';
    const half = (y) => (y < 4.5 ? w0 : Math.max(XZ, fl(w0 - ((w0 - 0.75) * (y - 4.5)) / (H - 4.5) + 0.25)));
    const legs = (y0, y1, h) => { for (const s of [-h, h - 1]) for (const t of [-h, h - 1]) b.c(s, s + 1, t, t + 1, y0, y1, m); };
    let y0 = 0, h = half(0);
    for (let y = 0; y < H - 1e-6; y += YL) { const hh = half(y + YL / 2); if (hh !== h) { legs(y0, y, h); y0 = y; h = hh; } }
    legs(y0, H, h);
    const gy = []; for (let y = 5; y < H - 1; y += 3.5) gy.push(qy(y));
    for (const y of gy) girts(b, half(y + 0.1), half(y + 0.1), [y], m, YL);
    for (let i = 1; i < gy.length; i++) { const a = half(gy[i - 1]), z = half(gy[i]); for (const k of [-1, 1]) { b.pole([k * a, gy[i - 1], -a], [k * z, gy[i], z], 0.035, 'iron'); b.pole([-a, gy[i - 1], k * a], [z, gy[i], k * z], 0.035, 'iron'); } }
    for (const k of [-1, 1]) b.pole([k * w0, 0, -w0], [k * half(5), 5, w0], 0.04, 'iron');
    for (const [ya, aw] of [[qy(H - 7), arm + 1], [qy(H - 3), arm]]) {
      const hh = half(ya);
      b.c(-XZ, XZ, -aw - hh, aw + hh, ya, ya + XZ, m);
      for (const k of [-1, 1]) {
        b.pole([0, ya + XZ, k * (aw + hh)], [0, ya + 2, k * hh], 0.04, 'iron');
        b.pole([0, ya, k * (aw + hh - 0.25)], [0, ya - 1.5, k * (aw + hh - 0.25)], 0.08, 'bone');
        for (const d of [-1, 1]) b.pole([0, ya - 1.5, k * (aw + hh - 0.25)], [d * 10, ya - 2.6, k * (aw + hh - 0.25)], 0.015, 'iron');
      }
    }
    b.c(-1, 1, -1, 1, H - XZ, H, m); b.c(-XZ, XZ, -XZ, XZ, H, H + 2.5, m); b.c(-XZ, 0, -XZ, 0, H + 2.5, H + 3.5, m);
  };

  // a water tower: a round tank on four legs, girts and bracing between, a riser up the middle, a conical lid
  K.watertower = (b) => {
    const r = b.r, P = b.P, H = qy(P.H || r.range(13, 15)), R = P.R || r.pick([3, 3.5]), th = qy(P.th || r.range(5, 6)), lw = fl((R - 0.5) / 1.414) + XZ, m = P.m || r.pick(['oxide', 'plate', 'rust']);
    for (const s of [-lw, lw - XZ]) for (const t of [-lw, lw - XZ]) b.c(s, s + XZ, t, t + XZ, 0, H, 'iron');
    const gy = [5, qy((5 + H) / 2)];
    girts(b, lw, lw, gy, 'iron', YL);
    for (const [axis, e, lo, hi] of [['s', -lw, -lw, lw], ['s', lw, -lw, lw], ['t', -lw, -lw, lw], ['t', lw, -lw, lw]]) brace(b, axis, e, lo, hi, [0, ...gy, H], 0.035);
    b.c(-XZ, XZ, -XZ, XZ, 0, H, 'black');
    round(b, 0, 0, R, H, H + th, (y) => (y < H + 0.5 || y > H + th - 0.5 ? 'black' : Math.floor((y - H) / 1.5) % 2 ? m : 'plate'));
    round(b, 0, 0, (y) => R + 0.25 - (y - H - th) * 2, H + th, H + th + 1.25, 'black');
    b.pole([0, H + th + 1.25, 0], [0, H + th + 2.2, 0], 0.08, 'iron');
    b.pole([lw + 0.2, 0, -lw + 0.1], [R + 0.1, H + th, -0.2], 0.03, 'iron'); b.pole([lw + 0.2, 0, -lw + 0.6], [R + 0.1, H + th, 0.3], 0.03, 'iron');
  };

  // a mill chimney: a square base, a round shaft tapering, banded, sooted toward its head, an oversailing cap
  K.chimney = (b) => {
    const r = b.r, P = b.P, H = qy(P.H || r.range(29, 33)), w = P.w || r.pick([2, 2.5]), R0 = w, R1 = w - 0.75, by = 5.5;
    b.c(-w - XZ, w + XZ, -w - XZ, w + XZ, 0, by, 'brick'); b.c(-w - XZ, w + XZ, -w - XZ, w + XZ, 0, 1, 'soot');
    b.c(-w - XZ, -w, -XZ, XZ, 0, 2.25, 'black');
    b.c(-w - 1, w + 1, -w - 1, w + 1, by - XZ, by, 'soot');
    const rf = (y) => R0 - ((R0 - R1) * (y - by)) / (H - 2 - by);
    round(b, 0, 0, rf, by, H - 2, (y) => (Math.floor((y - by) / 6) % 2 && (y - by) % 6 < 0.75 ? 'soot' : y > H - 8 ? 'soot' : 'brick'));
    round(b, 0, 0, R1 + 0.5, H - 2, H - 1, 'soot'); round(b, 0, 0, R1 + 0.75, H - 1, H, 'black');
    b.a(-XZ, XZ, -XZ, XZ, H - 1.5, H);
    b.parts.push({ k: 'smoke', p: [0, H, 0] });
    for (const [axis, e, n] of [['s', w + XZ, 1], ['t', -w - XZ, -1], ['t', w + XZ, 1]]) b.wall(axis, e, n, -w - XZ, w + XZ, 0, by - XZ);
  };

  // a flume: a long timber trough on trestle bents, falling bay by bay, water in it
  K.flume = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(26, 30)), y = qy(P.y || r.range(8, 9.5)), bay = sn(P.bay || r.range(3.5, 4.5)), fall = P.fall !== undefined ? P.fall : 0.25, nb = Math.ceil(L / bay);
    for (let i = 0; i < nb; i++) {
      const s0 = i * bay, s1 = Math.min(L, s0 + bay), ys = qy(y - fall * i);
      b.c(s0, s1, -1.5, 1.5, ys - XZ, ys, 'oxide');
      b.c(s0, s1, -1.5, -1, ys, ys + 1.25, 'oxide'); b.c(s0, s1, 1, 1.5, ys, ys + 1.25, 'oxide');
      b.c(s0, s1, -1, 1, ys, ys + 0.75, 'glass');
      for (let s = s0 + 0.5; s < s1; s += 1) for (const t of [-1.52, 1.52]) b.pole([s, ys - 0.4, t], [s, ys + 1.25, t], 0.05, 'wood');
      // the bent under the bay's head: two legs, a cap, a girt, braces
      const yb = ys - XZ;
      for (const k of [-1, 1]) b.c(s0, s0 + XZ, k < 0 ? -2 : 1.5, k < 0 ? -1.5 : 2, 0, yb - XZ, 'black');
      b.c(s0, s0 + XZ, -2.5, 2.5, yb - XZ, yb, 'black');
      b.c(s0, s0 + XZ, -2, 2, 5, 5.5, 'black');
      for (const k of [-1, 1]) { b.pole([s0 + 0.25, 0, k * 3.2], [s0 + 0.25, 5, k * 1.8], 0.08, 'wood'); b.pole([s0 + 0.25, 5.5, k * 1.8], [s0 + 0.25, yb - 0.5, -k * 1.4], 0.06, 'wood'); }
      if (i) b.pole([s0 - bay + 0.25, 5.5, -1.75], [s0 + 0.25, yb - 0.5, -1.75], 0.05, 'wood');
    }
    b.pole([L, qy(y - fall * (nb - 1)) + 0.3, 0], [L + 1.5, 0, 0], 0.25, 'bone');
  };

  // a tramway trestle: a deck of stringers on battered bents, rails along it, a tub on them
  K.trestle = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(26, 30)), y = qy(P.y || r.range(7.5, 8.5)), bay = sn(P.bay || r.range(3.5, 4.5)), m = P.m || r.pick(['black', 'iron']), yk = 4.75;
    b.c(0, L, -1.5, 1.5, y - 0.75, y, m);
    for (let s = 0.25; s < L; s += 0.6) b.pbox(s, s + 0.2, -1.2, 1.2, y, y + 0.12, 'wood');
    for (const k of [-0.7, 0.7]) b.pbox(0, L, k - 0.04, k + 0.04, y + 0.12, y + 0.26, 'iron');
    for (let s = 0; s <= L - XZ + 1e-6; s += bay) {
      const a = sn(s);
      for (const k of [-1, 1]) { b.c(a, a + XZ, k < 0 ? -3 : 2.5, k < 0 ? -2.5 : 3, 0, yk, m); b.c(a, a + XZ, k < 0 ? -2.5 : 2, k < 0 ? -2 : 2.5, yk - XZ, y - 0.75, m); }
      b.c(a, a + XZ, -3, 3, yk, yk + XZ, m); b.c(a, a + XZ, -2.5, 2.5, y - 1.25, y - 0.75, m);
      for (const k of [-1, 1]) { b.pole([a + 0.25, 0.2, k * 2.75], [a + 0.25, yk, -k * 2.4], 0.06, 'iron'); b.pole([a + 0.25, yk + 0.5, k * 2.25], [a + 0.25, y - 0.75, -k * 1.5], 0.06, 'iron'); }
      if (s + bay < L) for (const k of [-2.75, 2.75]) b.pole([a + 0.25, 0.3, k], [a + bay + 0.25, yk, k], 0.04, 'iron');
    }
    const ts = sn(L * r.range(0.3, 0.7));
    b.c(ts, ts + 2, -1, 1, y, y + 1.25, 'rust');
    b.pole([0, y + 0.2, 0], [-6, 0, 0], 0.03, 'rope');
  };

  // a crusher house: a tall plated box on a sooted plinth, a lower wing, a lantern on its roof, the feed gallery rising
  // to it on a trestle, a bin on its head
  K.crusher = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(10, 12)), hw = W1(P.D || r.range(9, 11)) / 2, H = qy(P.H || r.range(11, 13)), m = P.m || r.pick(['plate', 'oxide']), wy = qy(H * 0.6), g = sn(P.g || r.range(6, 8));
    b.c(0, L, -hw, hw, 0, H, m); b.c(0, L, -hw, hw, 0, 1.5, 'soot');
    for (let y = 3; y + 1.5 < H; y += 3.5) { glaze(b, 't', -hw, -1, 1, L - 1, y, y + 1.5, { w: 1.5, h: 1.5, ds: 2.5 }); glaze(b, 't', hw, 1, 1, L - 1, y, y + 1.5, { w: 1.5, h: 1.5, ds: 2.5 }); }
    for (let s = 0.5; s < L; s += 0.75) for (const t of [-hw - 0.02, hw + 0.02]) b.pole([s, 1.5, t], [s, H - 0.1, t], 0.012, 'iron');
    b.c(-5, 0, -hw + 1, hw - 1, 0, wy, m); b.c(-5, 0, -hw + 1, hw - 1, 0, 1.5, 'soot');
    glaze(b, 's', -5, -1, -hw + 2, hw - 2, 2, 4, { w: 1, h: 2, ds: 2 });
    b.c(1, L - 1, -1.5, 1.5, H, H + 1.5, m); glaze(b, 't', -1.5, -1, 1.5, L - 1.5, H + 0.5, H + 1.25, { w: 1, h: 0.75, ds: 1.5 });
    b.c(0.5, L - 0.5, -2, 2, H + 1.5, H + 1.75, 'slate');
    // the feed gallery: a box rising off its trestle to the bin on the house's head
    const g0 = L, yA = 5.5, yB = H - 1;
    slant(b, g0, g0 + g, -1, 1, (s) => yB + 1.75 - ((yB - yA) * (s - g0)) / g, 1.75, 'dark');
    b.c(g0 + g - 1, g0 + g, -XZ, XZ, 0, yA, 'black');
    b.c(L - 3.5, L - 0.5, -2, 2, H + 1.75, H + 4.25, 'rust');
    for (const [axis, e, n] of [['t', -hw, -1], ['t', hw, 1]]) b.wall(axis, e, n, 0, L, 0, H);
  };

  // a winding drum house: a brick engine house with a pitched roof, and beside it the great cable drum on its bearings,
  // flanged, the rope wound on it running off down the incline
  K.windinghouse = (b) => {
    const r = b.r, P = b.P, R = P.R || r.pick([3.5, 4]), e = qy(P.eave || r.range(5, 6)), hw = 3.5, hl = sn(P.hl || r.range(6, 8)), cy = qy(Math.max(5, R + 1.5)), sc = 1 + R + 0.5, m = P.m || r.pick(['oxide', 'black']);
    b.c(-hl, 0, -hw, hw, 0, e, 'brick'); b.c(-hl, 0, -hw, hw, 0, 1, 'soot');
    for (let s = -hl + 1; s < -1; s += 2) for (const t of [-hw, hw - XZ]) b.c(s, s + 1, t, t + XZ, 1.5, 4.25, 'glass');
    roof(b, -hl - XZ, XZ, 0, hw + XZ, e, XZ, 'slate');
    b.c(-hl + 1, -hl + 2, -0.5, 0.5, e, e + 6, 'brick'); b.c(-hl + 0.5, -hl + 2.5, -1, 1, e + 5.5, e + 6, 'soot');
    b.parts.push({ k: 'smoke', p: [-hl + 1.5, e + 6, 0] });
    wheel(b, sc, cy, R, 0, -1.5, 1.5, m);
    for (const k of [-1, 1]) wheel(b, sc, cy, R + XZ, 0, k < 0 ? -2 : 1.5, k < 0 ? -1.5 : 2, 'black');
    b.c(sc - XZ, sc + XZ, -2.5, 2.5, cy - XZ, cy + XZ, 'iron');
    for (const k of [-1, 1]) { b.c(sc - XZ, sc + XZ, k < 0 ? -2.5 : 2, k < 0 ? -2 : 2.5, 0, cy + XZ, 'iron'); b.pole([sc - 2, 0, k * 2.75], [sc, cy, k * 2.75], 0.12, 'iron'); b.pole([sc + 2, 0, k * 2.75], [sc, cy, k * 2.75], 0.12, 'iron'); }
    b.pole([sc, cy, -3.2], [sc, cy, 3.2], 0.15, 'iron');
    for (let k = 0; k < 6; k++) b.pole([sc - R - 0.02, cy - R + 0.6 * k + 0.5, -1.45], [sc - R - 0.02, cy - R + 0.6 * k + 0.7, 1.45], 0.04, 'rope');
    b.pole([sc, cy + R, 0], [sc + 14, 0, 0], 0.04, 'rope');
    for (const t of [-hw, hw]) b.wall('t', t, Math.sign(t), -hl, 0, 0, e);
  };

  // an incline's brake tower: four legs up, girts and bracing, the brake house on its head with the sheave out of its
  // side, a pointed roof
  K.braketower = (b) => {
    const r = b.r, P = b.P, H = qy(P.H || r.range(15, 18)), w = 2.5, hh = qy(P.hh || r.range(5, 6)), m = P.m || r.pick(['oxide', 'black', 'plate']);
    for (const s of [-w, w - 1]) for (const t of [-w, w - 1]) b.c(s, s + 1, t, t + 1, 0, H, 'black');
    const gy = []; for (let y = 5; y < H - 1; y += 4) gy.push(y);
    girts(b, w, w, gy, 'black');
    for (const [axis, e, lo, hi] of [['s', -w - 0.02, -w, w], ['s', w + 0.02, -w, w], ['t', -w - 0.02, -w, w], ['t', w + 0.02, -w, w]]) brace(b, axis, e, lo, hi, [0, ...gy, H], 0.05);
    b.c(-w - XZ, w + XZ, -w - XZ, w + XZ, H, H + hh, m);
    b.c(-w - XZ, w + XZ, -w - XZ, w + XZ, H, H + XZ, 'black');
    for (const [axis, e, n] of [['s', -w - XZ, -1], ['s', w + XZ, 1], ['t', -w - XZ, -1], ['t', w + XZ, 1]]) glaze(b, axis, e, n, -w + 0.5, w - 0.5, H + hh - 2.25, H + hh - 1.25, { w: 1, h: 1, ds: 1.5 });
    const top = spire(b, 0, 0, w + 1, w + 1, H + hh, 0.75, 'slate');
    b.pole([0, top, 0], [0, top + 2, 0], 0.06, 'iron');
    wheel(b, 0, qy(H + hh / 2), 2, XZ, w + XZ, w + 1, 'black');
    b.pole([0, H + hh / 2, w + 0.75], [-30, 0, w + 0.75], 0.04, 'rope');
  };

  // ------------------------------------------------------------ building, and putting it in the world
  const RANGES = {
    lighter: { L: [6, 10], W: [3, 4], deck: [1.5, 3] }, tug: { L: [9, 13], W: [4, 5], deck: [1.5, 2.75] }, coaster: { L: [14, 24], W: [5, 7], deck: [3, 5] }, hulk: { L: [16, 24], ridge: [3.5, 5] },
    pontoon: { L: [4, 12], W: [3, 6], top: [0.5, 0.75] }, buoy: { top: [0.75, 1.25] }, ship: { L: [24, 30], deck: [5, 7] }, floatdock: { L: [30, 50], W: [14, 20], wh: [9, 12] },
    graving: { L: [30, 50], W: [10, 14], D: [8, 9] }, caisson: { W: [12, 14] }, keelhull: { L: [18, 30], deck: [6, 9], kb: [1, 1.25] }, gantry: { span: [8, 20], H: [8, 16] },
    hammerhead: { H: [9, 24], J: [12, 30] }, halfhull: { L: [8, 16], h: [4, 12] }, toppled: { L: [12, 24], y0: [3, 6] }, shed: { L: [8, 12], gap: [1, 1.25] },
    wagon: { L: [6, 8], top: [1, 1.25] }, warehouse: { L: [10, 120], D: [8, 14], eave: [6, 10] }, tenement: { L: [10, 14], D: [6, 8], storeys: [3, 5] }, cabin: { L: [3, 6], W: [3, 5], h: [2.5, 3.75] },
    lighthouse: { H: [12, 14], R: [2.5, 3] }, clocktower: { H: [17, 21], spire: [7, 9] }, nave: { L: [13, 17], eave: [5.5, 6.5], cl: [4, 6] }, headframe: { H: [17, 20], R: [2.5, 3] },
    portal: { W: [9, 11], H: [8, 9.5], D: [3, 5] }, tipgantry: { H: [9, 11], run: [4, 6] }, steamcrane: { J: [13, 16], M: [5, 7] }, pylon: { H: [21, 24], arm: [3, 4] },
    watertower: { H: [13, 15], R: [3, 3.5], th: [5, 6] }, chimney: { H: [29, 33], w: [2, 2.5] }, flume: { L: [26, 30], y: [8, 9.5] }, trestle: { L: [26, 30], y: [7.5, 8.5] },
    crusher: { L: [10, 12], D: [9, 11], H: [11, 13] }, windinghouse: { R: [3.5, 4], eave: [5, 6] }, braketower: { H: [15, 18], hh: [5, 6] },
  };
  // sea objects first, then the yards' and the town's
  const ORDER = ['lighter', 'tug', 'coaster', 'hulk', 'pontoon', 'buoy', 'chain', 'containers', 'gantry', 'hammerhead', 'ship', 'floatdock', 'graving', 'caisson', 'keelhull', 'staging',
    'halfhull', 'fins', 'toppled', 'shed', 'wagon', 'warehouse', 'tenement', 'cabin', 'mast', 'fender', 'bollard', 'gangway', 'slipway', 'plates', 'crates', 'piles',
    'lighthouse', 'clocktower', 'nave', 'headframe', 'portal', 'tipgantry', 'steamcrane', 'pylon', 'watertower', 'chimney', 'flume', 'trestle', 'crusher', 'windinghouse', 'braketower'];

  // kind, seed, size parameters (any left out are drawn from its ranges), the verbs a zone wants of it
  function build(kind, seed, P, want) {
    if (!K[kind]) throw new Error('kit_iron: no object ' + kind);
    const b = new Obj(kind, seed, P, want);
    K[kind](b);
    return b.done();
  }

  // a frame on the grid: an origin (x, z, y) and an axis a (a line of the grid) for s; t runs across
  function frame(x, z, y, a) {
    a = a || [1, 0];
    const bv = [-a[1], a[0]], X = Math.round(x / XZ) * XZ, Z = Math.round(z / XZ) * XZ, Y = qy(y || 0);
    return {
      x: X, z: Z, y: Y, a, b: bv,
      at: (s, t) => [X + a[0] * s + bv[0] * t, Z + a[1] * s + bv[1] * t],
      rect(s0, s1, t0, t1) { const p = this.at(s0, t0), q = this.at(s1, t1); return { x0: Math.min(p[0], q[0]), x1: Math.max(p[0], q[0]), z0: Math.min(p[1], q[1]), z1: Math.max(p[1], q[1]) }; },
    };
  }

  // the object's props, as the renderer's bits (placed from the frame's origin)
  function bits(o, F) {
    const v = (p) => { const [x, z] = F.at(p[0], p[2]); return [x - F.x, p[1], z - F.z]; };
    const parts = [], extra = [];
    for (const q of o.parts) {
      if (q.k === 'pole') parts.push({ k: 'pole', a: v(q.p), b: v(q.q), r: q.r, m: q.m });
      else if (q.k === 'box') { const R = F.rect(q.s0, q.s1, q.t0, q.t1); parts.push({ k: 'box', a: [R.x0 - F.x, q.y0, R.z0 - F.z], b: [R.x1 - F.x, q.y1, R.z1 - F.z], m: q.m }); }
      else if (q.k === 'wheel') { const c = v(q.p); parts.push({ k: 'sheet', c, u: [F.a[0], 0, F.a[1]], v: [0, 1, 0], hu: q.r, hv: q.r, t: 0.08, m: q.m, upright: true }); }
      else if (q.k === 'obox') { const d = (w) => [F.a[0] * w[0] + F.b[0] * w[2], w[1], F.a[1] * w[0] + F.b[1] * w[2]]; parts.push({ k: 'sheet', c: v(q.p), u: d(q.u), v: d(q.v), hu: q.hu, hv: q.hv, t: q.th, m: q.m }); }
      else if (q.k === 'smoke') { const c = v(q.p); extra.push({ type: 'smoke', x: F.x + c[0], y: F.y + c[1], z: F.z + c[2], h: 12, w: 0.6 }); }
    }
    const props = parts.length ? [{ type: 'bits', x: F.x, y: F.y, z: F.z, settle: false, parts }] : [];
    for (const L of o.lamps) { const [x, z] = F.at(L.s, L.t); props.push({ type: 'lamp', x, y: F.y + L.y, z, chain: 0.1, s: L.light === 'riding' ? 1.2 : 2.2, light: L.light }); }
    return props.concat(extra);
  }

  // a slab's way out of its object, turned through the frame into the world
  const slabOf = (n, F) => [F.a[0] * n[0] + F.b[0] * n[1], F.a[1] * n[0] + F.b[1] * n[1]].concat(n.length > 2 ? [n[2]] : []);

  // into Drafts (ruins.js): one per 24 m site its boxes' centres fall in, so no piece reaches far from its site
  function drafts(o, T, F, seed, floor) { const it = draftsG(o, T, F, seed, floor); for (;;) { const r = it.next(); if (r.done) return r.value; } }
  // the same, a slice at a time (each draft finished in a slice of its own)
  function* draftsG(o, T, F, seed, floor) {
    const out = new Map(), pre = new Map(), D = (x, z, M) => {
      M = M || out;
      const key = Math.floor(x / SITE) + ',' + Math.floor(z / SITE);
      if (!M.has(key)) { const d = new PA.Ruins.Draft(T, PA.hashInt(seed, out.size + pre.size * 7919 + (M === pre ? 0x5a : 0)), x, z); d.kind = 'iron-' + o.kind; M.set(key, d); }
      return M.get(key);
    };
    for (const q of o.boxes) {
      const R = F.rect(q.s0, q.s1, q.t0, q.t1), y0 = F.y + q.y0, y1 = F.y + q.y1;
      // air cuts what was drawn before it, in every draft, and what lies under the object (in drafts of air laid first)
      if (q.k === 'a') {
        for (const d of out.values()) d.put(R.x0, R.x1, y0, y1, R.z0, R.z1, PA.Ruins.AIR, false);
        for (let x = Math.floor(R.x0 / SITE) * SITE; x < R.x1; x += SITE) for (let z = Math.floor(R.z0 / SITE) * SITE; z < R.z1; z += SITE) {
          const a0 = Math.max(x, R.x0), a1 = Math.min(x + SITE, R.x1), c0 = Math.max(z, R.z0), c1 = Math.min(z + SITE, R.z1);
          D((a0 + a1) / 2, (c0 + c1) / 2, pre).put(a0, a1, y0, y1, c0, c1, PA.Ruins.AIR, false);
        }
        continue;
      }
      const d = D((R.x0 + R.x1) / 2, (R.z0 + R.z1) / 2);
      if (q.k === 'c') d.put(R.x0, R.x1, y0, y1, R.z0, R.z1, cellOf(q.m), false, q.slab ? slabOf(q.slab, F) : undefined);
      else d.extras.push(Object.assign({ x0: R.x0, x1: R.x1, z0: R.z0, z1: R.z1, y0, y1, kind: q.kind, thin: q.k === 't', sides: q.sides }, q.m ? { mat: cellOf(q.m) } : {}));
    }
    const first = D(F.x, F.z);
    first.props.push(...bits(o, F));
    // what stands in the sea stands on piles down to its floor (rock left hanging in the water is not kept)
    if (o.sea) {
      const ground = floor || ((x, z) => T.height(x, z)), low = new Map();
      for (const q of o.boxes) if (q.k === 'c' && q.y0 < 0.5) {
        const key = Math.floor(q.s0 / 4) + ',' + Math.floor(q.t0 / 4), p = low.get(key);
        if (!p || q.y0 < p.y0) low.set(key, q);
      }
      for (const q of low.values()) {
        const R = F.rect(q.s0, q.s0 + XZ, q.t0, q.t0 + XZ), g = ground((R.x0 + R.x1) / 2, (R.z0 + R.z1) / 2);
        if (g < F.y + q.y0) D((R.x0 + R.x1) / 2, (R.z0 + R.z1) / 2).put(R.x0, R.x1, qy(g - 1), F.y + q.y0, R.z0, R.z1, cellOf('black'), false);
      }
    }
    const fin = [];
    for (const d of [...pre.values(), ...out.values()]) { yield; const R = d.finish(); if (R) fin.push(R); }
    return fin;
  }

  // into a World of its own, as the tiles would give it: each column of cells as runs, the rest as they are; with its
  // ledges. (For tests and zcheck: no terrain.)
  // its cells as columns, through a frame: 'i,j' -> Map(k -> { m, slab })
  function columns(o, F) {
    const cells = new Map(), ci = (v) => Math.round(v / XZ), ck = (v) => Math.round(v / YL);
    for (const q of o.boxes) {
      if (q.k !== 'c' && q.k !== 'a') continue;
      const R = F.rect(q.s0, q.s1, q.t0, q.t1);
      for (let i = ci(R.x0); i < ci(R.x1); i++) for (let j = ci(R.z0); j < ci(R.z1); j++) {
        const key = i + ',' + j;
        let col = cells.get(key);
        if (!col) cells.set(key, (col = new Map()));
        for (let k = ck(F.y + q.y0); k < ck(F.y + q.y1); k++) if (q.k === 'c') col.set(k, { m: q.m, slab: q.slab ? slabOf(q.slab, F) : undefined }); else col.delete(k);
      }
    }
    return cells;
  }
  function world(o, F, W) {
    F = F || frame(0, 0, 0);
    W = W || new PA.World();
    const cells = columns(o, F);
    const boxes = [];
    for (const [key, col] of cells) {
      const [i, j] = key.split(',').map(Number), ks = [...col.keys()].sort((a, c) => a - c);
      for (let n = 0; n < ks.length;) {
        let e = n;
        while (e + 1 < ks.length && ks[e + 1] === ks[e] + 1) e++;
        const top = col.get(ks[e]);
        boxes.push(W.add(i * XZ, ks[n] * YL, j * XZ, (i + 1) * XZ, (ks[e] + 1) * YL, (j + 1) * XZ, { kind: 'wall', mat: top.m, slab: top.slab }));
        n = e + 1;
      }
    }
    for (const q of o.boxes) {
      if (q.k !== 't' && q.k !== 'x') continue;
      const R = F.rect(q.s0, q.s1, q.t0, q.t1);
      boxes.push(W.add(R.x0, F.y + q.y0, R.z0, R.x1, F.y + q.y1, R.z1, { kind: q.kind, thin: q.k === 't', sides: q.sides, extra: true }));
    }
    W.addLedges(boxes);
    return { W, boxes };
  }

  // as zcheck takes an instance: the boxes of world(), role-tagged, and the sea where it stands in one
  function instance(o, F) {
    const { boxes } = world(o, F);
    return { boxes: boxes.map((b) => Object.assign({ a: [b.x0, b.y0, b.z0, b.x1, b.y1, b.z1], kind: b.thin ? 'thin' : 'solid', role: b.thin ? (b.kind === 'bar' ? 'bar' : 'rung') : 'wall' }, b.slab ? { slab: b.slab } : {})), extras: [], water: o.sea ? 0 : null };
  }

  // ------------------------------------------------------------ the far landmark: its silhouette, and the planner's anchors
  // Its mass as at most 48 boxes, each 0.5 m or more every way, [s0, y0, t0, s1, y1, t1, tone] in its own frame: every box
  // it is built of (cells as the tiles stand them, bars, boards) inside one of them, and each filled out to its faces by
  // what is built in it, both to within 0.5 m (§6.2, Z11). Finest grid that gives few enough boxes, tones kept if it can.
  const TONE = { brick: 'brick', stone: 'brick', lime: 'brick', pale: 'brick', soot: 'soot', black: 'soot', glass: 'soot', iron: 'iron', rust: 'iron', slate: 'iron' };
  const TONES = ['iron', 'brick', 'plate', 'soot'], toneOf = (m) => TONES.indexOf(TONE[m] || 'plate');
  const GRIDS = [[1, 1, 1], [1, 1, 0], [1.5, 1, 0], [2, 1.5, 0], [2, 2, 0], [3, 2, 0], [3, 3, 0], [4, 4, 0], [6, 6, 0], [8, 8, 0], [12, 12, 0], [1e4, 1e4, 0]];
  function silhouette(o, most) {
    most = most || 48;
    const real = [], bits = [];
    for (const [key, col] of columns(o, frame(0, 0, 0))) {
      const [i, j] = key.split(',').map(Number), ks = [...col.keys()].sort((a, c) => a - c), s0 = i * XZ, t0 = j * XZ;
      for (let n = 0; n < ks.length;) {
        let e = n;
        while (e + 1 < ks.length && ks[e + 1] === ks[e] + 1) e++;
        real.push([s0, ks[n] * YL, t0, s0 + XZ, (ks[e] + 1) * YL, t0 + XZ]);
        for (let a = n; a <= e;) { let z = a; const m = col.get(ks[a]).m; while (z + 1 <= e && col.get(ks[z + 1]).m === m) z++; bits.push([s0, ks[a] * YL, t0, s0 + XZ, (ks[z] + 1) * YL, t0 + XZ, toneOf(m)]); a = z + 1; }
        n = e + 1;
      }
    }
    for (const q of o.boxes) if (q.k === 't' || q.k === 'x') { const a = [q.s0, q.y0, q.t0, q.s1, q.y1, q.t1]; real.push(a); bits.push([...a, q.m ? toneOf(q.m) : 0]); }
    if (!real.length) return { solids: [], bbox: null };
    const lo = [0, 1, 2].map((k) => Math.min(...real.map((a) => a[k]))), hi = [0, 1, 2].map((k) => Math.max(...real.map((a) => a[k + 3])));
    const inside = (a, s) => a[0] >= s[0] - 1e-6 && a[1] >= s[1] - 1e-6 && a[2] >= s[2] - 1e-6 && a[3] <= s[3] + 1e-6 && a[4] <= s[4] + 1e-6 && a[5] <= s[5] + 1e-6;
    const vol = (a) => (a[3] - a[0]) * (a[4] - a[1]) * (a[5] - a[2]), over = (a, s) => Math.max(0, Math.min(a[3], s[3]) - Math.max(a[0], s[0])) * Math.max(0, Math.min(a[4], s[4]) - Math.max(a[1], s[1])) * Math.max(0, Math.min(a[5], s[5]) - Math.max(a[2], s[2]));
    for (const [g, gy, keep] of GRIDS) {
      const G = [g, gy, g], n = [0, 1, 2].map((k) => Math.max(1, Math.ceil((hi[k] - lo[k]) / G[k] - 1e-6))), N = n[0] * n[1] * n[2];
      if (N > 4e6) continue;
      const acc = new Float32Array(N * 4), id = (a, c, e) => (e * n[1] + c) * n[0] + a;
      for (const p of bits) {
        const r0 = [0, 1, 2].map((k) => clamp(Math.floor((p[k] - lo[k]) / G[k] + 1e-6), 0, n[k] - 1)), r1 = [0, 1, 2].map((k) => clamp(Math.ceil((p[k + 3] - lo[k]) / G[k] - 1e-6) - 1, r0[k], n[k] - 1));
        for (let e = r0[2]; e <= r1[2]; e++) for (let c = r0[1]; c <= r1[1]; c++) for (let a = r0[0]; a <= r1[0]; a++) {
          const v = Math.max(1e-4, over(p, [lo[0] + a * g, lo[1] + c * gy, lo[2] + e * g, lo[0] + (a + 1) * g, lo[1] + (c + 1) * gy, lo[2] + (e + 1) * g]));
          acc[id(a, c, e) * 4 + p[6]] += v;
        }
      }
      const tone = new Int8Array(N).fill(-1);
      for (let q = 0; q < N; q++) { let best = -1, bv = 0; for (let k = 0; k < 4; k++) if (acc[q * 4 + k] > bv) { bv = acc[q * 4 + k]; best = k; } tone[q] = best; }
      // greedy: up first, then along, then across
      const used = new Uint8Array(N), boxes = [];
      const ok = (a, c, e, tn) => tone[id(a, c, e)] >= 0 && !used[id(a, c, e)] && (!keep || tone[id(a, c, e)] === tn);
      scan: for (let e = 0; e < n[2]; e++) for (let a = 0; a < n[0]; a++) for (let c = 0; c < n[1]; c++) {
        if (!ok(a, c, e, tone[id(a, c, e)])) continue;
        const tn = tone[id(a, c, e)];
        let c1 = c, a1 = a, e1 = e;
        while (c1 + 1 < n[1] && ok(a, c1 + 1, e, tn)) c1++;
        const row = (aa, ee) => { for (let cc = c; cc <= c1; cc++) if (!ok(aa, cc, ee, tn)) return false; return true; };
        while (a1 + 1 < n[0] && row(a1 + 1, e)) a1++;
        const sheet = (ee) => { for (let aa = a; aa <= a1; aa++) if (!row(aa, ee)) return false; return true; };
        while (e1 + 1 < n[2] && sheet(e1 + 1)) e1++;
        const w = new Float64Array(4);
        for (let ee = e; ee <= e1; ee++) for (let aa = a; aa <= a1; aa++) for (let cc = c; cc <= c1; cc++) { used[id(aa, cc, ee)] = 1; for (let k = 0; k < 4; k++) w[k] += acc[id(aa, cc, ee) * 4 + k]; }
        boxes.push({ a: [lo[0] + a * g, lo[1] + c * gy, lo[2] + e * g, lo[0] + (a1 + 1) * g, lo[1] + (c1 + 1) * gy, lo[2] + (e1 + 1) * g], w });
        if (boxes.length > most) break scan;
      }
      if (boxes.length > most) continue;
      // each shrunk to what is built in it, then grown over any box it cuts that no other holds whole
      let S = boxes.map((B) => {
        const U = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
        for (const a of real) if (over(a, B.a) > 0) for (let k = 0; k < 3; k++) { U[k] = Math.min(U[k], Math.max(a[k], B.a[k])); U[k + 3] = Math.max(U[k + 3], Math.min(a[k + 3], B.a[k + 3])); }
        return { a: U, w: B.w };
      }).filter((B) => B.a[3] > B.a[0]);
      for (const a of real) {
        if (S.some((B) => inside(a, B.a))) continue;
        let best = null, bv = 1e18;
        for (const B of S) { const U = [0, 1, 2].map((k) => Math.max(B.a[k + 3], a[k + 3]) - Math.min(B.a[k], a[k])), v = U[0] * U[1] * U[2] - vol(B.a); if (v < bv) { bv = v; best = B; } }
        for (let k = 0; k < 3; k++) { best.a[k] = Math.min(best.a[k], a[k]); best.a[k + 3] = Math.max(best.a[k + 3], a[k + 3]); }
      }
      S = S.filter((B, i) => !S.some((C, j) => j !== i && inside(B.a, C.a) && (!inside(C.a, B.a) || j < i)));
      const solids = S.map((B) => {
        const a = B.a.slice();
        for (let k = 0; k < 3; k++) if (a[k + 3] - a[k] < 0.5) { const m = (a[k] + a[k + 3]) / 2; a[k] = m - 0.25; a[k + 3] = m + 0.25; }
        let t = 0; for (let k = 1; k < 4; k++) if (B.w[k] > B.w[t]) t = k;
        return [...a.map((v) => Math.round(v * 1000) / 1000), TONES[t]];
      });
      const bb = { s0: Math.min(...solids.map((q) => q[0])), y0: Math.min(...solids.map((q) => q[1])), t0: Math.min(...solids.map((q) => q[2])), s1: Math.max(...solids.map((q) => q[3])), y1: Math.max(...solids.map((q) => q[4])), t1: Math.max(...solids.map((q) => q[5])) };
      return { solids, bbox: bb, grid: [g, gy] };
    }
    return { solids: [], bbox: null };
  }

  // the planner's anchor kinds (haar_graph.js POOL anchor.kinds.I) as kit objects: the kind, its parameters, and fit: the
  // parameters that scale it toward the planner's size [w, h, d] ({ param: [size index, the extent it sets: s, y or t] })
  const ANCHOR = {
    lighthouse: { kind: 'lighthouse', P: { H: 13 }, fit: { H: [1, 'y'] } },
    'container-gantry': { kind: 'gantry', P: { span: 18, H: 18, Lg: 9, over: 8, back: 3 }, fit: { H: [1, 'y'] } },
    hammerhead: { kind: 'hammerhead', P: { H: 30, J: 22 }, fit: { H: [1, 'y'], J: [0, 's'] } },
    'floating-dock': { kind: 'floatdock', P: { L: 40, W: 16, wh: 11 }, fit: { L: [0, 's'], wh: [1, 'y'] } },
    'half-hulls': { kind: 'fins', P: { n: 3, h: 14, L: 16 }, fit: { h: [1, 'y'] } },
    clocktower: { kind: 'clocktower', P: { H: 19, spire: 8 }, fit: { H: [1, 'y'] } },
    'iron-headframe': { kind: 'headframe', P: { H: 19, house: true, wheels: 2 }, fit: { H: [1, 'y'] } },
    nave: { kind: 'nave', P: { L: 15, eave: 6 }, fit: { L: [0, 's'] } },
    'cable-tunnel': { kind: 'portal', P: { W: 10, H: 8.5, D: 4 }, fit: { W: [0, 's'], H: [1, 'y'] } },
    'tip-gantry': { kind: 'tipgantry', P: { H: 10 }, fit: { H: [1, 'y'] } },
    'steam-crane': { kind: 'steamcrane', P: { J: 15, M: 6 }, fit: { J: [0, 's'] } },
    pylon: { kind: 'pylon', P: { H: 22 }, fit: { H: [1, 'y'] } },
    'bogie-hull': { kind: 'keelhull', P: { L: 24, hw: 3.5, deck: 8, kb: 1.25 }, fit: { L: [0, 's'] } },
    'water-tower': { kind: 'watertower', P: { H: 14 }, fit: { H: [1, 'y'] } },
    headgear: { kind: 'headframe', P: { H: 19, house: false, wheels: 1 }, fit: { H: [1, 'y'] } },
    incline: { kind: 'braketower', P: { H: 18 }, fit: { H: [1, 'y'] } },
    'mill-chimney': { kind: 'chimney', P: { H: 32 }, fit: { H: [1, 'y'] } },
    flume: { kind: 'flume', P: { L: 28, y: 9 }, fit: { L: [0, 's'] } },
    lattice: { kind: 'mast', P: { bays: 13, bay: 2.75 }, fit: { bays: [1, 'y'] } },
    crusher: { kind: 'crusher', P: { L: 11, D: 10, H: 12 }, fit: { H: [1, 'y'] } },
    'pier-scaffold': { kind: 'staging', P: { bays: 15, lifts: 4, lh: 2.5 }, fit: { bays: [0, 's'] } },
    drum: { kind: 'windinghouse', P: { R: 4 } },
    anemometer: { kind: 'mast', P: { bays: 6, bay: 2.75, cups: true }, fit: { bays: [1, 'y'] } },
    'chute-gantry': { kind: 'gantry', P: { span: 14, H: 14, Lg: 6, over: 4, back: 2 }, fit: { H: [1, 'y'] } },
    'tramway-trestle': { kind: 'trestle', P: { L: 28, y: 8 }, fit: { L: [0, 's'] } },
    cradles: { kind: 'keelhull', P: { L: 24, hw: 4, deck: 7, kb: 1.25, cradle: true }, fit: { L: [0, 's'] } },
  };
  const COUNT = new Set(['bays', 'lifts', 'n']);
  // the anchor the planner names (plannerKind), built from seed, scaled toward size [w, h, d] if given: { kind, P, obj, sil }
  function anchor(plannerKind, seed, size, post) {
    const A = ANCHOR[plannerKind];
    if (!A) throw new Error('kit_iron: no anchor ' + plannerKind);
    let P = Object.assign({}, A.P), o = build(A.kind, seed, P);
    if (size && A.fit) {
      const ext = { s: o.bbox.s1 - o.bbox.s0, y: o.bbox.y1 - Math.max(0, o.bbox.y0), t: o.bbox.t1 - o.bbox.t0 };
      for (const k in A.fit) {
        const [i, ax] = A.fit[k], f = clamp(size[i] / Math.max(1, ext[ax]), 0.75, 1.35);
        P[k] = COUNT.has(k) ? Math.max(1, Math.round(A.P[k] * f)) : Math.round(A.P[k] * f * 4) / 4;
      }
      o = build(A.kind, seed, P);
    }
    if (post) o = post(o);
    return { kind: A.kind, P, obj: o, sil: silhouette(o) };
  }

  // the showcase (?kit, or PA.KitIron.showing = true before the run): a row of every object out on the Haar's sea
  // beside the shoals, the yards' and the town's on a hard standing of their own
  function show(H) {
    const F = H.F, T = H.T, seed = PA.hashInt(T.seed, 0x1c0);
    const lt = H.pieces.find((R) => R.harbour && R.harbour.kind === 'lighthouse');
    const side = lt ? -Math.sign(F.t((lt.box.x0 + lt.box.x1) / 2, (lt.box.z0 + lt.box.z1) / 2)) || 1 : 1;
    const rows = [
      { t: side * 34, y: 0, kinds: ['lighter', 'coaster', 'hulk', 'pontoon', 'buoy', 'chain', 'ship', 'fins', 'piles', 'fender', 'slipway'] },
      { t: side * 74, y: 0, kinds: ['floatdock', 'caisson', 'containers', 'hammerhead'] },
      { t: side * 116, y: 2, kinds: ['gantry', 'graving', 'keelhull', 'staging', 'halfhull', 'toppled', 'shed', 'wagon', 'cabin', 'mast'] },
      { t: -side * 40, y: 2, kinds: ['bollard', 'gangway', 'plates', 'crates', 'warehouse', 'tenement', 'lighthouse', 'clocktower', 'nave', 'headframe', 'portal', 'tipgantry', 'steamcrane'] },
      { t: -side * 85, y: 2, kinds: ['pylon', 'watertower', 'chimney', 'flume', 'trestle', 'crusher', 'windinghouse', 'braketower'] },
    ];
    const placed = [];
    for (const row of rows) {
      let s = -150;
      row.kinds.forEach((kind, i) => {
        const P = kind === 'warehouse' ? { L: 30 } : kind === 'containers' ? { bays: 2, rows: 3, len: 6 } : kind === 'chain' ? { ends: true } : kind === 'floatdock' ? { ship: true } : {};
        const o = build(kind, PA.hashInt(seed, i * 31 + row.t), P);
        // the graving dock stands with its floor just over the sea, inset in a quay up to its coping, its mouth on the sea
        const bb = o.bbox, t = row.t - (bb.t0 + bb.t1) / 2, s0 = s - bb.s1, dock = kind === 'graving', y = dock ? 0 : row.y;
        const Fo = frame(...F.at(s0, t), y, F.a);
        if (row.y > 0) {
          const P2 = new PA.Ruins.Draft(T, PA.hashInt(seed, 0x9a + i), ...Fo.at((bb.s0 + bb.s1) / 2, (bb.t0 + bb.t1) / 2).map(sn));
          const R = dock ? Fo.rect(bb.s0 - 8, bb.s1 - 3, bb.t0 - 8, bb.t1 + 8) : Fo.rect(bb.s0 - 2, bb.s1 + 2, bb.t0 - 2, bb.t1 + 2);
          P2.put(R.x0, R.x1, -16, dock ? bb.y1 - 0.5 : row.y, R.z0, R.z1, cellOf('stone'), false);
          for (const q of o.boxes) if (q.k === 'a') { const A = Fo.rect(q.s0, q.s1, q.t0, q.t1); P2.put(A.x0, A.x1, y + q.y0, y + q.y1, A.z0, A.z1, PA.Ruins.AIR, false); }
          const fin = P2.finish(); if (fin) { fin.harbour = { kind: 'standing' }; H.pieces.push(fin); }
        }
        for (const R of drafts(o, T, Fo, PA.hashInt(seed, 0x77 + i))) { R.harbour = { kind: 'iron-' + kind, obj: o }; H.pieces.push(R); }
        const [x, z] = Fo.at((bb.s0 + bb.s1) / 2, (bb.t0 + bb.t1) / 2);
        placed.push({ kind, x, z, y, F: Fo, obj: o });
        H.area(s - (bb.s1 - bb.s0) - 2, s + 2, row.t - (bb.t1 - bb.t0) / 2 - 3, row.t + (bb.t1 - bb.t0) / 2 + 3);
        s -= bb.s1 - bb.s0 + 10;
      });
    }
    H.kit = placed;
  }

  const KitIron = { build, frame, bits, drafts, draftsG, world, instance, silhouette, anchor, ANCHOR, show, cellOf, MAT, BAND, PITCH, lipVerbs, ORDER, RANGES, kinds: K, shapes: { hull, glaze, house, round, wheel, spire, roof, slant, brace, girts }, showing: !!(root.location && /[?&]kit\b/.test(root.location.search || '')) };
  PA.KitIron = KitIron;
})(typeof globalThis !== 'undefined' ? globalThis : this);
