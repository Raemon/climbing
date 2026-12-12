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
    glass: { m: 'glass', tone: 0, fb: 3 }, stone: { m: 'stone', tone: 0, fb: 0 }, lime: { m: 'lime', tone: 1, fb: 4 }, slate: { m: 'iron', tone: 4, fb: 7 },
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
    c(s0, s1, t0, t1, y0, y1, m, slab) { this.grid(s0, s1, t0, t1, y0, y1); s0 = sn(s0); s1 = sn(s1); t0 = sn(t0); t1 = sn(t1); y0 = qy(y0); y1 = qy(y1); if (s1 > s0 && t1 > t0 && y1 > y0) this.boxes.push(Object.assign({ k: 'c', s0, s1, t0, t1, y0, y1, m: m || 'plate' }, slab ? { slab } : {})); }
    a(s0, s1, t0, t1, y0, y1) { this.grid(s0, s1, t0, t1, y0, y1); s0 = sn(s0); s1 = sn(s1); t0 = sn(t0); t1 = sn(t1); y0 = qy(y0); y1 = qy(y1); if (s1 > s0 && t1 > t0 && y1 > y0) this.boxes.push({ k: 'a', s0, s1, t0, t1, y0, y1 }); }
    t(s0, s1, t0, t1, y0, y1, kind) { this.boxes.push({ k: 't', s0: Math.min(s0, s1), s1: Math.max(s0, s1), t0: Math.min(t0, t1), t1: Math.max(t0, t1), y0, y1, kind: kind || 'rung' }); }
    x(s0, s1, t0, t1, y0, y1, kind, sides) { this.boxes.push({ k: 'x', s0: Math.min(s0, s1), s1: Math.max(s0, s1), t0: Math.min(t0, t1), t1: Math.max(t0, t1), y0, y1, kind: kind || 'beam', sides }); }
    // to be seen only: p, q as [s, y, t]
    pole(p, q, r, m) { this.parts.push({ k: 'pole', p, q, r: r || 0.04, m: m || 'iron' }); }
    pbox(s0, s1, t0, t1, y0, y1, m) { this.parts.push({ k: 'box', s0, s1, t0, t1, y0, y1, m: m || 'iron' }); }
    lamp(s, y, t, light) { this.lamps.push({ s, y, t, light: light || 'arc' }); }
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
      const pitch = o.pitch || PITCH, d0 = o.inset ? -0.1 : 0.02, d1 = o.inset ? 0 : 0.12, A = e + n * d0, B = e + n * d1;
      const put = (a0, a1, y, h) => (axis === 's' ? this.t(A, B, a0, a1, y - h, y) : this.t(a0, a1, A, B, y - h, y));
      let y = y1 - pitch, n0 = 0;
      for (; y >= y0 - 1e-6; y -= pitch) { put(c0, c1, y, 0.06); n0++; }
      if (!o.bare) for (const sd of [c0 - 0.05, c1]) this.pole(axis === 's' ? [(A + B) / 2, y + pitch - 0.3, sd + 0.025] : [sd + 0.025, y + pitch - 0.3, (A + B) / 2], axis === 's' ? [(A + B) / 2, y1 - 0.3, sd + 0.025] : [sd + 0.025, y1 - 0.3, (A + B) / 2], 0.025);
      return this.role('ladder', { axis, e, n, lo: c0, hi: c1, y0: y + pitch - 0.06, y1: y1 - pitch, top: y1, pitch, rungs: n0, verbs: ['F'], exit: !!o.exit });
    }
    // monkey rungs along a run (axis s: the run along s, at t = c), each rung w wide across it
    bars(axis, c, lo, hi, y, o) {
      o = o || {};
      const pitch = o.pitch || PITCH, w = o.w || 0.5, out = [];
      for (let a = lo; a <= hi + 1e-6; a += pitch) {
        if (axis === 's') this.t(a - 0.04, a + 0.04, c - w / 2, c + w / 2, y - 0.06, y); else this.t(c - w / 2, c + w / 2, a - 0.04, a + 0.04, y - 0.06, y);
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
    const hb = Math.min(2.5, (o.deck - keel) * 0.45);
    const half = (sc, y, dk) => {
      const xb = (sc - (s0 + L - bow)) / Math.max(0.5, bow - (o.rake || 0) * (dk - y)), xs = (s0 + stern - sc) / Math.max(0.5, stern - (o.rakeA || 0) * (dk - y));
      const fb = xb > 0 ? Math.max(0, 1 - Math.pow(xb, o.bowP || 2)) : 1, fs = xs > 0 ? Math.sqrt(Math.max(0, 1 - xs * xs)) : 1;
      const g = y >= keel + hb ? 1 : 0.3 + 0.7 * Math.sqrt(Math.max(0, 1 - Math.pow((keel + hb - y) / hb, 2)));
      return fl(hw * fb * fs * g);
    };
    const rim = [];
    for (let s = s0; s < s0 + L - 1e-6; s += XZ) {
      const sc = s + XZ / 2, dk = deckAt(sc);
      let run = null;
      const flush = () => { if (run) b.c(s, s + XZ, -run.w, run.w, run.y0, run.y1, run.m); run = null; };
      for (let y = keel; y < dk - 1e-6; y += YL) {
        const w = half(sc, y + YL / 2, dk), m = o.boot && y < o.boot[1] - 1e-6 ? o.boot[0] : o.m;
        if (w < XZ) { flush(); continue; }
        if (run && run.w === w && run.m === m) run.y1 = y + YL;
        else { flush(); run = { w, m, y0: y, y1: y + YL }; }
      }
      flush();
      const w = half(sc, dk - YL / 2, dk);
      rim.push({ s, w, y: dk });
      if (o.bulwark && w >= 1) b.c(s, s + XZ, -w, -w + XZ, dk, dk + o.bulwark, o.bulm || o.m), b.c(s, s + XZ, w - XZ, w, dk, dk + o.bulwark, o.bulm || o.m);
    }
    return { deckAt, half: (sc, y) => half(sc, y, deckAt(sc)), rim, top: Math.max(...rim.map((q) => q.y)) };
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
    const m = o.m || 'pale', y1 = qy(y0 + h);
    b.c(s0, s1, t0, t1, y0, y1, m);
    if (o.windows !== false) {
      const wy = y0 + 1.25;
      glaze(b, 's', s1, 1, t0 + 0.5, t1 - 0.5, wy, Math.min(wy + 0.75, y1 - 0.5), { h: 0.75, ds: 1 });
      glaze(b, 't', t0, -1, s0 + 0.5, s1 - 1, wy, Math.min(wy + 0.5, y1 - 0.5), { ds: 1.5 });
      glaze(b, 't', t1, 1, s0 + 0.5, s1 - 1, wy, Math.min(wy + 0.5, y1 - 0.5), { ds: 1.5 });
      if (o.door !== false) b.c(s0 + 0.5, s0 + 1.5, t1 - XZ, t1, y0, y0 + 2, 'black');
    }
    const tp = b.top(s0, s1, t0, t1, y1, { rest: s1 - s0 >= 3.9 && t1 - t0 >= 3.9, verbs: ['H', 'LJ', 'rest'] });
    const base = o.base === undefined ? y0 : o.base;
    for (const [axis, e, n, lo, hi] of [['s', s1, 1, t0, t1], ['s', s0, -1, t0, t1], ['t', t0, -1, s0, s1], ['t', t1, 1, s0, s1]]) if (!(o.skip || []).includes(axis + n)) b.lip(axis, e, n, lo, hi, y1, base);
    return tp;
  }
  // a funnel: an oval of cells, its top a perch, a dark band at the head
  function funnel(b, sc, tc, y0, h, len, wd, m) {
    const y1 = qy(y0 + h), hs = fl(len / 2), ht = fl(wd / 2);
    for (let s = -hs; s < hs - 1e-6; s += XZ) {
      const u = (s + XZ / 2) / hs, w = Math.max(XZ, fl(ht * Math.sqrt(Math.max(0, 1 - u * u)) + 0.25));
      b.c(sc + s, sc + s + XZ, tc - w, tc + w, y0, y1 - 0.75, m || 'oxblood');
      b.c(sc + s, sc + s + XZ, tc - w, tc + w, y1 - 0.75, y1, 'black');
    }
    b.top(sc - hs, sc + hs, tc - ht - 0.5, tc + ht + 0.5, y1, { verbs: ['perch'] });
    if (len >= 3) for (const k of [-1, 1]) b.wall('t', tc + k * ht, k, sc - hs * 0.5, sc + hs * 0.5, y0, y1, { verbs: ['WR'] });
    return y1;
  }
  // a mast: a column of cells up from a deck, its head out of reach, with a crosstree and stays to be seen
  function mast(b, s, t, y0, h, stays) {
    b.x(s + 0.05, s + 0.45, t + 0.05, t + 0.45, y0, y0 + h, 'post', 0);
    const top = y0 + h, cs = s + 0.25, ct = t + 0.25;
    b.pole([cs, top - 1.5, ct - 1.25], [cs, top - 1.5, ct + 1.25], 0.05, 'iron');
    for (const [ps, pt, py] of stays || []) b.pole([cs, top - 0.2, ct], [ps, py, pt], 0.02, 'rope');
    return top;
  }
  // welded rungs up a hull's side out of the sea (exits), every 8 m or less along it
  function sideRungs(b, rim, s0, s1, every, over) {
    const out = [], n = Math.max(1, Math.ceil((s1 - s0) / every));
    for (let i = 0; i < n; i++) {
      const sc = sn(s0 + ((s1 - s0) * (i + 0.5)) / n), q = rim.find((p) => Math.abs(p.s + 0.25 - sc) < 0.3) || rim[Math.floor(rim.length / 2)];
      for (const n2 of [-1, 1]) out.push(b.ladder('t', n2 * q.w, n2, sc - 0.25, sc + 0.25, -0.45, q.y + (over || 0), { exit: true }));
    }
    return out;
  }

  // ------------------------------------------------------------ the catalogue
  const K = {};

  // a lighter: a dumb barge, flat-decked, raked at both ends; a top to hop to (a rest if it is broad enough)
  K.lighter = (b) => {
    const r = b.r, P = b.P, L = P.L || sn(r.range(6, 10)), W = P.W || r.pick([3, 4]), deck = qy(P.deck !== undefined ? P.deck : r.range(1.5, 3)), hw = W / 2;
    b.wet();
    const H = hull(b, { L, hw, deck: deck - YL, keel: -1.25, bow: 0.75, stern: 0.75, rake: 0.8, rakeA: 0.8, m: r.pick(['plate', 'black']), boot: ['oxide', 0.5] });
    // a rubbing band round the deck edge, the deck's own top layer standing out over the side
    for (const q of H.rim) { b.c(q.s, q.s + XZ, -q.w, q.w, deck - YL, deck, 'oxide'); b.c(q.s, q.s + XZ, -q.w - XZ, -q.w, deck - YL, deck, 'black'); b.c(q.s, q.s + XZ, q.w, q.w + XZ, deck - YL, deck, 'black'); }
    for (const s of [0.5, L - 1]) for (const t of [-hw + 0.5, hw - 1]) b.c(s, s + XZ, t, t + XZ, deck, deck + 0.5, 'black');
    // a hold amidships, its coaming a kerb high, boarded over
    if (W >= 4) { b.c(1.5, L - 1.5, -hw + 0.5, hw - 0.5, deck, deck + 0.5, 'oxide'); b.c(2, L - 2, -hw + 1, hw - 1, deck + 0.25, deck + 0.5, 'deck'); }
    b.top(0, L, -hw - XZ, hw + XZ, deck, { y1: deck + 0.5, rest: L >= 4 && W >= 4, verbs: L >= 4 && W >= 4 ? ['H', 'LJ', 'rest'] : ['H', 'LJ'] });
    for (const q of [[0, -1], [L, 1]]) b.lip('s', q[0], q[1], -hw, hw, deck, null, { verbs: ['C'] });
    const n = Math.max(1, Math.ceil(L / 8));
    for (let i = 0; i < n; i++) { const sc = sn((L * (i + 0.5)) / n); for (const k of [-1, 1]) b.ladder('t', k * (hw + XZ), k, sc - 0.25, sc + 0.25, -0.45, deck, { exit: true }); }
    // a mooring rope off the bow to be seen
    b.pole([L - 0.75, deck + 0.4, hw - 0.75], [L + 2.5, 0, hw + 1.5], 0.03, 'rope');
  };

  // a coaster: a little steamer, well deck between a forecastle and a deckhouse aft, hatch coamings to vault, a derrick
  // swung out over the side to monkey along, a tall thin funnel
  K.coaster = (b) => {
    const r = b.r, P = b.P, L = P.L || sn(r.range(14, 24)), W = P.W || r.pick([5, 6, 7]), deck = qy(P.deck !== undefined ? P.deck : r.range(3, 5)), hw = W / 2;
    b.wet();
    const H = hull(b, { L, hw, deck, keel: -2.25, bow: L * 0.22, stern: L * 0.1, rake: 0.8, rakeA: 0.6, sheer: 0.5, sheerA: 0.25, m: P.m || r.pick(['black', 'plate']), boot: ['oxblood', 0.75], bulwark: 0.5 });
    // the forecastle: the bow raised a catch above the well deck
    const fc = qy(r.range(1.75, 2.25)), fcS = sn(L * r.range(0.8, 0.84));
    for (const q of H.rim) if (q.s >= fcS && q.w >= XZ) b.c(q.s, q.s + XZ, -q.w, q.w, q.y, q.y + fc, P.m || 'black');
    const fcY = H.deckAt(fcS + 0.25) + fc;
    b.top(fcS, L, -hw, hw, fcY, { y1: H.top + fc });
    b.lip('s', fcS, -1, -hw + 0.5, hw - 0.5, fcY, H.deckAt(fcS - 0.25));
    // the deck from the stern to the forecastle
    b.top(0, fcS, -hw, hw, H.deckAt(L * 0.5), { y1: Math.max(...H.rim.filter((q) => q.s < fcS).map((q) => q.y)) + 0.5, rest: W >= 4, verbs: ['H', 'LJ', 'rest'] });
    // the deckhouse aft, the wheelhouse on it set back from its front, the funnel behind
    const dh = qy(P.house || r.range(2.5, 3.75)), dh0 = sn(L * 0.1), dh1 = sn(dh0 + r.range(4, 5.5)), dY = H.deckAt(dh1 + 0.25);
    house(b, dh0, dh1, -hw + 1, hw - 1, dY, dh, { m: 'pale', base: dY });
    const whY = qy(dY + dh), wh = qy(r.range(2, 2.25));
    house(b, dh1 - 2, dh1 - 0.5, -1, 1, whY, wh, { m: 'pale', door: false });
    funnel(b, dh0 + 1, 0, whY, qy(r.range(4.5, 5.5)), 1, 1, P.fm || r.pick(['oxblood', 'black', 'yellow']));
    // hatches in the well deck: coamings to vault
    const well0 = dh1 + 1, well1 = fcS - 1, nh = well1 - well0 > 10 ? 2 : 1, hc = qy(r.range(0.75, 1.25));
    let mastS = null;
    for (let i = 0; i < nh; i++) {
      const a = sn(well0 + ((well1 - well0) * i) / nh + 1), z = sn(well0 + ((well1 - well0) * (i + 1)) / nh);
      if (z - a < 2) continue;
      const y = H.deckAt((a + z) / 2);
      b.c(a, z, -hw + 1.5, hw - 1.5, y, y + hc, 'oxide');
      b.c(a + 0.5, z - 0.5, -hw + 1.5, hw - 1.5, y + hc - YL, y + hc, 'deck');
      b.top(a, z, -hw + 1.5, hw - 1.5, y + hc, { verbs: ['H', 'LJ', 'V'] });
      for (const [e, n] of [[a, -1], [z, 1]]) b.lip('s', e, n, -hw + 1.5, hw - 1.5, y + hc, y);
      b.lip('t', -hw + 1.5, -1, a, z, y + hc, y); b.lip('t', hw - 1.5, 1, a, z, y + hc, y);
      if (mastS === null) mastS = a - 1;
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
      b.t(a - 0.04, a + 0.04, -0.15, 0.15, yy - 0.06, yy);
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
    b.ladder('s', 0, -1, -hs + 0.5, -hs + 1, 1.25, gy, { inset: true });
    b.ladder('s', Lg, 1, hs - 1, hs - 0.5, 1.25, gy, { inset: true });
    const ty = qy(r.range(Math.max(4.5, H * 0.45), Math.min(H - 2.5, H * 0.6)));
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
    b.ladder('t', -1, -1, -0.5, 0.5, base + 0.25, H, { inset: true });
    for (let y = base + 5.5; y < H - 2; y += 5.5) {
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
    const H = hull(b, { L, hw, deck, keel: -3, bow: L / 3, bowP: 1.4, stern: L * 0.12, rake: 0.45, rakeA: 0.6, sheer: 1.25, sheerA: 0.75, m: 'black', boot: ['oxblood', 1], bulwark: 0.5 });
    // primer patches on her plating, a line of portholes
    for (let i = 0, n = r.int(2, 4); i < n; i++) {
      const s = sn(r.range(L * 0.2, L * 0.7)), y = qy(r.range(1.5, deck - 2)), side = r.sign(), len = sn(r.range(1.5, 3)), hh = qy(r.range(1, 2));
      for (let a = s; a < s + len; a += XZ) { const w = H.half(a + 0.25, y + 0.1); b.c(a, a + XZ, side < 0 ? -w : w - XZ, side < 0 ? -w + XZ : w, y, y + hh, 'oxide'); }
    }
    for (let s = sn(L * 0.2); s < L * 0.75; s += 2) { const y = qy(deck - 1.5), w = H.half(s + 0.25, y + 0.1); b.c(s, s + XZ, -w, -w + XZ, y, y + 0.5, 'glass'); b.c(s, s + XZ, w - XZ, w, y, y + 0.5, 'glass'); }
    // the forecastle
    const fcS = sn(L * 0.86), fc = qy(r.range(2, 2.5));
    for (const q of H.rim) if (q.s >= fcS && q.w >= XZ) b.c(q.s, q.s + XZ, -q.w, q.w, q.y, q.y + fc, 'black');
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
    funnel(b, sn((fa + fz) / 2), 0, ys[1], qy(r.range(3, 4)), flen, 2.5, 'oxblood');
    // a mast at each end of the superstructure, its derricks over the hatches; hatches down the decks fore and aft,
    // their coamings to vault
    for (const [ms, h, dir] of [[m1 + 0.5, 10, 1], [m0 - 1.5, 9, -1]]) {
      const my = H.deckAt(ms + 0.25), top = mast(b, ms, 0, my, h, [[dir > 0 ? L : 0.5, 0.25, H.top + 1], [ms, -hw + 0.5, my + 0.5], [ms, hw - 0.5, my + 0.5]]);
      for (const k of [-1, 1]) b.pole([ms + 0.25, my + 1, 0.25], [ms + dir * 5, my + 3.5, 0.25 + k * 0.6], 0.06, 'yellow');
      b.lamp(ms + 0.25, top + 0.2, 0.25, 'riding');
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
    sideRungs(b, H.rim, 2, fcS, 8, 0.5);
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
      // capstans on the wing top, a rail along its outer edge
      for (let s = 3; s < L - 2; s += 10) b.c(s, s + 1, fl((t0 + t1) / 2 - 0.5), fl((t0 + t1) / 2 - 0.5) + 1, wy, wy + 0.5, 'iron');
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
      const n = Math.ceil(L / 8);
      for (let i = 0; i < n; i++) {
        const sc = sn((L * (i + 0.5)) / n);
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
    for (let s = steps * tread + 3; s < L - 2; s += 3) { b.c(s, s + 1, -0.5, 0.5, floor, floor + 1, 'oxide'); b.top(s, s + 1, -0.5, 0.5, floor + 1, { verbs: ['V'] }); }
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
      if (Math.min(H.half(s + 0.25, kb + 0.1), H.half(s + 0.75, kb + 0.1)) >= XZ) b.c(s, s + 1, -0.5, 0.5, 0, kb, 'stone');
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
  };

  // staging: a scaffold against a face (t = 0, standing out to -t), lifts of boards a catch apart, a hole in each for a
  // ladder up from the one below, alternating ends
  K.staging = (b) => {
    const r = b.r, P = b.P, bays = P.bays || r.int(3, 6), bw = 2, n = P.lifts || r.int(2, 4), lh = qy(P.lh || r.range(2, 2.6)), L = bays * bw, d = 1.5;
    for (let i = 0; i <= bays; i++) for (const t of [-0.1, -d]) b.x(i * bw - 0.05, i * bw + 0.05, t - 0.05, t + 0.05, 0, n * lh + 1, 'post', 0);
    for (let k = 1; k <= n; k++) {
      const y = k * lh, hole = k % 2 ? bays - 1 : 0;
      for (let i = 0; i < bays; i++) if (i !== hole || k === n + 1) b.x(i * bw + 0.02, (i + 1) * bw - 0.02, -d, -0.1, y - 0.08, y, 'beam');
      const hs = hole * bw;
      if (hole === 0) b.top(bw, L, -d, -0.1, y, { verbs: ['H', 'C'] }); else b.top(0, L - bw, -d, -0.1, y, { verbs: ['H', 'C'] });
      b.ladder('s', hole === 0 ? hs + 0.6 : hs + bw - 0.6, hole === 0 ? 1 : -1, -d + 0.3, -d + 0.8, y - lh + 0.1, y + 0.9, { bare: true });
      for (const t of [-0.1, -d]) b.pole([0, y + 0.9, t], [L, y + 0.9, t], 0.025, 'iron');
      for (let i = 0; i < bays; i++) b.pole([i * bw, y - lh, -d - 0.06], [(i + 1) * bw, y, -d - 0.06], 0.02, 'iron');
    }
  };

  // a half-hull in the breakers' yard: a fin of plating, frames on one side (ribs: -1, 0, 1), its top torn ragged
  K.halfhull = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(8, 16)), th = P.th || 1, h = qy(P.h || r.range(4, 12)), ribs = P.ribs !== undefined ? P.ribs : r.pick([-1, 1]), base = P.base !== undefined ? P.base : -1.5;
    if (base < 0) b.wet();
    const t0 = -th / 2, t1 = th / 2;
    let lo = 1e9;
    const tops = [];
    for (let s = 0; s < L - 1e-6; s += XZ) {
      const u = (s + 0.25) / L, end = Math.min(u, 1 - u), y = qy(h - (end < 0.15 ? (0.15 - end) * h * 2.5 : 0) - (r.chance(0.3) ? 0.25 : 0) - (Math.sin(s * 1.7 + b.seed) > 0.6 ? 0.5 : 0));
      b.c(s, s + XZ, t0, t1, base, y, (Math.floor(s / 2) + Math.floor(y)) % 4 ? 'rust' : 'black');
      lo = Math.min(lo, y); tops.push(y);
      if (ribs && Math.round(s * 2) % 3 === 0) b.c(s, s + XZ, ribs < 0 ? t0 - XZ : t1, ribs < 0 ? t0 : t1 + XZ, base, y, 'rust');
    }
    b.top(0, L, t0 - (ribs < 0 ? XZ : 0), t1 + (ribs > 0 ? XZ : 0), lo, { y1: h, verbs: ['ridge'] });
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

  // a toppled crane: its lattice boom lying from its wrecked cab to a heap of plate, a ridge to walk, battens under it
  K.toppled = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(12, 24)), y0 = qy(P.y0 || r.range(3, 6)), y1 = qy(P.y1 !== undefined ? P.y1 : y0 + r.range(0, 3)), w = P.w || 1;
    const t0 = -w / 2, t1 = w / 2;
    // the cab at the low end, the heap at the high end
    b.c(-3, 0.5, -1.5, 1.5, 0, y0 - 0.5, 'yellow');
    glaze(b, 's', -3, -1, -1, 1, y0 - 2, y0 - 1.25, { w: 1, h: 0.75 });
    b.top(-3, 0.5, -1.5, 1.5, y0 - 0.5, { verbs: ['H', 'rest'] });
    b.c(L - 0.5, L + 3, -1.5, 1.5, 0, y1 - 0.5, 'rust');
    b.top(L - 0.5, L + 3, -1.5, 1.5, y1 - 0.5, { verbs: ['H'] });
    for (let s = 0; s < L - 1e-6; s += XZ) { const y = qy(y0 + ((y1 - y0) * (s + 0.25)) / L); b.c(s, s + XZ, t0, t1, y - 0.5, y, 'yellow'); }
    b.top(-3, L + 3, t0, t1, y0, { y1, verbs: ['ridge', 'LJ'] });
    for (const [lo, hi] of [[-3, 0.5], [L - 0.5, L + 3]]) for (const e of [-1.5, 1.5]) b.lip('t', e, Math.sign(e), lo, hi, lo < 0 ? y0 - 0.5 : y1 - 0.5, 0);
    // the bottom chords hung a metre under, battens across them a stride apart
    const by = (s) => qy(y0 + ((y1 - y0) * s) / L) - 1.25;
    const R = b.role('bar', { axis: 's', c: 0, lo: 1, hi: 1, y: by(1), y1: by(L - 1), pitch: PITCH, w, verbs: ['Ba'] });
    for (let s = 1; s <= L - 1; s += PITCH) { const y = by(s) + 0.06; b.t(s - 0.04, s + 0.04, t0, t1, y - 0.06, y); R.hi = s; }
    for (const t of [t0, t1]) b.pole([0.5, by(0.5) + 0.03, t], [L - 0.5, by(L - 0.5) + 0.03, t], 0.04, 'yellow');
    for (let s = 0.5; s < L - 1; s += 1.5) for (const t of [t0 - 0.02, t1 + 0.02]) b.pole([s, by(s), t], [s + 1.5, by(s + 1.5) + 0.75, t], 0.03, 'iron');
    // what is left of its tower, lying
    for (const k of [-0.6, 0.6]) b.pole([-3, 0.3, k - 2], [-12, 0.3, k - 6], 0.15, 'yellow');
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
    // the fire escape on the +t face: landings at each floor, ladders between them beside the landings' ends
    const f0 = 3, f1 = sn(Math.min(L - 3, f0 + 3.5));
    for (let k = 1; k <= n; k++) {
      const y = k * sh;
      if (k < n) { b.c(f0, f1, hw, hw + 1, y - YL, y, 'iron'); b.top(f0, f1, hw, hw + 1, y, { rest: false, verbs: ['rest', 'F'] }); }
      const at = k % 2 ? f1 + 0.25 : f0 - 0.75, y0 = (k - 1) * sh + (k === 1 ? 0.5 : 0.1);
      b.ladder('t', hw, 1, at, at + 0.5, y0, y + (k === n ? 0.5 : 0));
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

  // a slipway: a ramp of stone into the sea, groundways on it, a way out of the water up it
  K.slipway = (b) => {
    const r = b.r, P = b.P, L = sn(P.L || r.range(20, 40)), W = W1(P.W || r.range(8, 12)), top = qy(P.top || 2.5), hw = W / 2, toe = -1.5;
    for (let s = 0; s < L - 1e-6; s += XZ) { const y = qy(toe + ((top - toe) * (s + 0.25)) / L); b.c(s, s + XZ, -hw, hw, -2, y, 'stone'); }
    b.top(0, L, -hw, hw, toe, { y1: top, verbs: ['walk', 'exit'] });
    b.role('exit', { kind: 'slipway', s0: 0, s1: L, t0: -hw, t1: hw, y: 0 });
    for (const t of [-2, 1.5]) for (let s = 0; s < L - 1e-6; s += 2) { const y = qy(toe + ((top - toe) * (s + 1)) / L); b.pbox(s, s + 2, t, t + 0.5, y, y + 0.12, 'wood'); }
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

  // ------------------------------------------------------------ building, and putting it in the world
  const RANGES = {
    lighter: { L: [6, 10], W: [3, 4], deck: [1.5, 3] }, coaster: { L: [14, 24], W: [5, 7], deck: [3, 5] }, hulk: { L: [16, 24], ridge: [3.5, 5] },
    pontoon: { L: [4, 12], W: [3, 6], top: [0.5, 0.75] }, buoy: { top: [0.75, 1.25] }, ship: { L: [24, 30], deck: [5, 7] }, floatdock: { L: [30, 50], W: [14, 20], wh: [9, 12] },
    graving: { L: [30, 50], W: [10, 14], D: [8, 9] }, caisson: { W: [12, 14] }, keelhull: { L: [18, 30], deck: [6, 9], kb: [1, 1.25] }, gantry: { span: [8, 20], H: [8, 16] },
    hammerhead: { H: [9, 24], J: [12, 30] }, halfhull: { L: [8, 16], h: [4, 12] }, toppled: { L: [12, 24], y0: [3, 6] }, shed: { L: [8, 12], gap: [1, 1.25] },
    wagon: { L: [6, 8], top: [1, 1.25] }, warehouse: { L: [10, 120], D: [8, 14], eave: [6, 10] }, tenement: { L: [10, 14], D: [6, 8], storeys: [3, 5] }, cabin: { L: [3, 6], W: [3, 5], h: [2.5, 3.75] },
  };
  // sea objects first, then the yards' and the town's
  const ORDER = ['lighter', 'coaster', 'hulk', 'pontoon', 'buoy', 'chain', 'containers', 'gantry', 'hammerhead', 'ship', 'floatdock', 'graving', 'caisson', 'keelhull', 'staging',
    'halfhull', 'fins', 'toppled', 'shed', 'wagon', 'warehouse', 'tenement', 'cabin', 'mast', 'fender', 'bollard', 'gangway', 'slipway', 'plates', 'crates', 'piles'];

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
      else if (q.k === 'smoke') { const c = v(q.p); extra.push({ type: 'smoke', x: F.x + c[0], y: F.y + c[1], z: F.z + c[2], h: 12, w: 0.6 }); }
    }
    const props = parts.length ? [{ type: 'bits', x: F.x, y: F.y, z: F.z, settle: false, parts }] : [];
    for (const L of o.lamps) { const [x, z] = F.at(L.s, L.t); props.push({ type: 'lamp', x, y: F.y + L.y, z, chain: 0.1, s: L.light === 'riding' ? 1.2 : 2.2, light: L.light }); }
    return props.concat(extra);
  }

  // a slab's way out of its object, turned through the frame into the world
  const slabOf = (n, F) => [F.a[0] * n[0] + F.b[0] * n[1], F.a[1] * n[0] + F.b[1] * n[1]];

  // into Drafts (ruins.js): one per 24 m site its boxes' centres fall in, so no piece reaches far from its site
  function drafts(o, T, F, seed, floor) { const it = draftsG(o, T, F, seed, floor); for (;;) { const r = it.next(); if (r.done) return r.value; } }
  // the same, a slice at a time (each draft finished in a slice of its own)
  function* draftsG(o, T, F, seed, floor) {
    const out = new Map(), D = (x, z) => {
      const key = Math.floor(x / SITE) + ',' + Math.floor(z / SITE);
      if (!out.has(key)) { const d = new PA.Ruins.Draft(T, PA.hashInt(seed, out.size), x, z); d.kind = 'iron-' + o.kind; out.set(key, d); }
      return out.get(key);
    };
    for (const q of o.boxes) {
      const R = F.rect(q.s0, q.s1, q.t0, q.t1), y0 = F.y + q.y0, y1 = F.y + q.y1, d = D((R.x0 + R.x1) / 2, (R.z0 + R.z1) / 2);
      if (q.k === 'c') d.put(R.x0, R.x1, y0, y1, R.z0, R.z1, cellOf(q.m), false, q.slab ? slabOf(q.slab, F) : undefined);
      else if (q.k === 'a') d.put(R.x0, R.x1, y0, y1, R.z0, R.z1, PA.Ruins.AIR, false);
      else d.extras.push({ x0: R.x0, x1: R.x1, z0: R.z0, z1: R.z1, y0, y1, kind: q.kind, thin: q.k === 't', sides: q.sides });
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
    // the air a cell box cuts only reaches cells drawn in the same draft: cut what was drawn in the others too
    for (const q of o.boxes) if (q.k === 'a') { const R = F.rect(q.s0, q.s1, q.t0, q.t1); for (const d of out.values()) d.put(R.x0, R.x1, F.y + q.y0, F.y + q.y1, R.z0, R.z1, PA.Ruins.AIR, false); }
    const fin = [];
    for (const d of out.values()) { yield; const R = d.finish(); if (R) fin.push(R); }
    return fin;
  }

  // into a World of its own, as the tiles would give it: each column of cells as runs, the rest as they are; with its
  // ledges. (For tests and zcheck: no terrain.)
  function world(o, F, W) {
    F = F || frame(0, 0, 0);
    W = W || new PA.World();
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
      { t: -side * 40, y: 2, kinds: ['bollard', 'gangway', 'plates', 'crates', 'warehouse', 'tenement'] },
    ];
    const placed = [];
    for (const row of rows) {
      let s = -150;
      row.kinds.forEach((kind, i) => {
        const P = kind === 'warehouse' ? { L: 30 } : kind === 'containers' ? { bays: 2, rows: 3, len: 6 } : kind === 'chain' ? { ends: true } : kind === 'floatdock' ? { ship: true } : {};
        const o = build(kind, PA.hashInt(seed, i * 31 + row.t), P);
        const bb = o.bbox, t = row.t - (bb.t0 + bb.t1) / 2, s0 = s - bb.s1, sunk = kind === 'graving' ? bb.y1 - 0.5 : 0;
        const Fo = frame(...F.at(s0, t), row.y - sunk, F.a);
        if (row.y > 0) {
          const P2 = new PA.Ruins.Draft(T, PA.hashInt(seed, 0x9a + i), ...Fo.at((bb.s0 + bb.s1) / 2, (bb.t0 + bb.t1) / 2).map(sn));
          const R = Fo.rect(bb.s0 - 2, bb.s1 + 2, bb.t0 - 2, bb.t1 + 2);
          P2.put(R.x0, R.x1, -16, row.y, R.z0, R.z1, cellOf('stone'), false);
          const fin = P2.finish(); if (fin) { fin.harbour = { kind: 'standing' }; H.pieces.push(fin); }
        }
        for (const R of drafts(o, T, Fo, PA.hashInt(seed, 0x77 + i))) { R.harbour = { kind: 'iron-' + kind, obj: o }; H.pieces.push(R); }
        const [x, z] = Fo.at((bb.s0 + bb.s1) / 2, (bb.t0 + bb.t1) / 2);
        placed.push({ kind, x, z, y: row.y, F: Fo, obj: o });
        H.area(s - (bb.s1 - bb.s0) - 2, s + 2, row.t - (bb.t1 - bb.t0) / 2 - 3, row.t + (bb.t1 - bb.t0) / 2 + 3);
        s -= bb.s1 - bb.s0 + 10;
      });
    }
    H.kit = placed;
  }

  const KitIron = { build, frame, drafts, draftsG, world, instance, show, cellOf, MAT, BAND, PITCH, lipVerbs, ORDER, RANGES, kinds: K, showing: !!(root.location && /[?&]kit\b/.test(root.location.search || '')) };
  PA.KitIron = KitIron;
})(typeof globalThis !== 'undefined' ? globalThis : this);
