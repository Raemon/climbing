// zones_high.js — the high places (design v4 §8.6): Tiers 4–6 above the cloud, from the Gauge to the Tower Foot. Each
// zone stands in a yard cut into its bench: the way in runs low over the yard floor (a miss is a fall onto the floor and
// the stair back), then up through the place's built structure to a commit patch high over the void, the crux, and on
// up to the next bench. The structure (a lattice mast, a crusher on its piers, a scaffolded pier, a cable works on its
// crest, a tor field, a ballast stair, a tramway trestle, launching cradles) is what the line goes through. The Tower
// Foot is the hub at the top, joined to the tower's foot. Each place's landmark stands where the planner put its
// anchor, built in the world and drawn far off. Pure.
(function (root) {
  'use strict';
  const PA = root.PA, P = PA.Prims, Gr = PA.Grammar, Zs = PA.Zones;
  const FLOOR = -3.25, Y0 = 3, LOW = [2, 5], GAPS = ['H', 'LJ', 'WR', 'Ba', 'WJ'], SITE = 24, XZ = 0.5, YL = 0.25;
  const q4 = (v) => Math.round(v * 4) / 4, sn = (v) => Math.round(v / XZ) * XZ, sy = (v) => Math.round(v / YL) * YL;
  const E = (v, band) => ({ k: 'e', v, band: band || 'easy' });
  const cell = (m) => (PA.KitIron ? PA.KitIron.cellOf(m) : PA.Ruins.STONE);

  // ------------------------------------------------------------------ the places
  // w: the verbs of the way in; climb: the face up the structure; high: the crux's height over the way in; up: faces on
  // from the crux; turn: how often the way turns; skin and deck: the material of the route's columns and their tops;
  // frame: the structure; sil: the landmark
  const PLACES = {
    tree: { w: { Ba: 3, H: 2, LJ: 2, C: 2, Cr: 1, V: 1 }, climb: 'F', high: 14.5, up: ['F', 'C', 'K'], turn: 0.3, skin: 'iron', deck: 'deck', frame: 'lattice', sil: 'mast' },
    organ: { w: { H: 4, C: 3, LJ: 2, V: 2, Cr: 1, K: 1 }, climb: 'F', high: 14.5, up: ['K', 'C', 'F'], turn: 0.35, skin: 'lime', deck: 'stone', frame: 'pipes', sil: 'block' },
    piers: { w: { H: 3, C: 2, V: 2, Ba: 2, LJ: 2, WR: 1, Cr: 1 }, climb: 'F', high: 14.5, up: ['C', 'F', 'K'], turn: 0.15, skin: 'black', deck: 'deck', frame: 'scaffold', sil: 'deck' },
    ridge: { w: { H: 3, LJ: 2, V: 2, WJ: 1, Cr: 1, WR: 1 }, climb: 'F', high: 14.5, up: ['K', 'F', 'C'], turn: 0.2, skin: null, deck: null, frame: 'crest', sil: 'drum' },
    tors: { w: { H: 3, C: 3, K: 2, LJ: 2, Cr: 1 }, climb: 'F', high: 14.5, up: ['F', 'K', 'C'], turn: 0.4, skin: null, deck: null, frame: 'tors', sil: 'mast' },
    sledge: { w: { C: 3, K: 2, V: 2, H: 2, Ba: 1 }, climb: 'F', high: 14.5, up: ['C', 'K', 'C', 'F'], turn: 0.3, skin: 'soot', deck: 'rust', frame: 'stair', sil: 'jib' },
    slabs: { w: { H: 2, K: 2, Ba: 2, LJ: 2, C: 1 }, climb: 'F', high: 14.5, up: ['F', 'C', 'K'], turn: 0.2, skin: 'stone', deck: 'stone', frame: 'trestle', sil: 'line' },
    ways: { w: { H: 2, LJ: 2, K: 2, WR: 1, C: 1 }, climb: 'F', high: 14.5, up: ['K', 'F', 'C'], turn: 0.15, skin: 'oxide', deck: 'black', frame: 'cradles', sil: 'dock' },
  };

  // ------------------------------------------------------------------ the derivation
  const span = (ns) => ns.reduce((a, n) => { const D = Gr.domain(n.v, n.band); return D.length ? [a[0] + Math.min(...D.map((d) => d.dy)), a[1] + Math.max(...D.map((d) => d.dy))] : [Infinity, -Infinity]; }, [0, 0]);
  const sums = (ms) => ms.reduce((S, m) => { const o = new Set(); for (const a of S) for (const d of Gr.domain(m.v, m.band)) o.add(q4(a + d.dy)); return o; }, new Set([0]));
  const moves = (ns) => ns.filter((n) => n.k === 'e' || n.k === 'crux');
  // whether the way in can keep within the low band the whole way and end a climb's height under the commit patch
  function lowOk(ns, spec) {
    const ci = ns.findIndex((n) => n.k === 'climb'), [lo, hi] = spec.low;
    const F = new Set(['easy', 'mid', 'hard'].flatMap((b) => Gr.domain(spec.climb, b)).map((d) => q4(d.dy)));
    let S = new Set([q4(spec.y0)]);
    for (const n of ns.slice(0, ci)) {
      let D;
      if (n.k === 'e') D = Gr.domain(n.v, n.band).map((d) => d.dy);
      else if (n.k === 'split') { const ar = n.arms.map((a) => sums(moves(a))); D = [...ar[0]].filter((v) => v >= -1.5 && v <= 3 && ar.every((x) => x.has(v))); }
      else continue;
      const o = new Set();
      for (const a of S) for (const d of D) { const y = q4(a + d); if (y >= lo - 1e-6 && y <= hi + 1e-6) o.add(y); }
      if (!(S = o).size) return false;
    }
    return [...S].some((y) => y >= lo + 2.5 - 1e-6 && F.has(q4(spec.high - y)));
  }
  // The move grammar's draw, shaped for a high place: a signature verb taught on the way in (low, where its misses fall
  // to the floor), and after the crux faces enough to come out at the next bench. Drawn again until it fits.
  function derive(spec, r) {
    let d = null;
    for (let k = 0; k < 60; k++) {
      d = Gr.derive(spec, r);
      const ns = d.nodes, ri = ns.findIndex((n) => n.k === 'rest');
      for (let i = ns.length - 1; i > ri; i--) if (ns[i].teach && ['WR', 'WJ', 'Lo', 'Sw', 'Ro'].includes(ns[i].v)) { const [n] = ns.splice(i, 1); ns.splice(ri, 0, n); }
      // (off a wall-jump's or a bar's landing, a face with no holds: theirs keep the holds of the next off)
      const fix = (a) => a.forEach((n, i) => { if (n.k === 'crux' && ['WJ', 'Ba', 'WR'].includes(n.v) && a[i + 1] && a[i + 1].k === 'e' && ['F', 'Sb', 'Dy'].includes(a[i + 1].v)) a[i + 1] = E('K'); if (n.k === 'split') n.arms.forEach(fix); });
      fix(ns);
      if (!lowOk(ns, spec)) continue;
      const ci = ns.findIndex((n) => n.k === 'climb'), want = spec.rise + spec.y0 - spec.high;
      const xs = ns.slice(ci).filter((n) => n.k === 'split').map((n) => n.arms.map((a) => span(moves(a))));
      const sx = xs.reduce((a, s) => [a[0] + Math.max(...s.map((x) => x[0])), a[1] + Math.min(...s.map((x) => x[1]))], [0, 0]);
      for (let g = 0; g < 5 && span(moves(ns.slice(ci)))[1] + sx[1] < want; g++) ns.push(E(r.pick(spec.up), r.pick(['easy', 'mid'])));
      const s2 = span(moves(ns.slice(ci)));
      if (s2[0] + sx[0] > want || s2[1] + sx[1] < want) continue;
      d.sig = Gr.sig(ns); d.tokens = Gr.tokens(ns);
      d.crux = ns.flatMap((n) => (n.k === 'crux' ? [n.v] : n.k === 'split' ? n.arms.flat().filter((m) => m.k === 'crux').map((m) => m.v) : []));
      d.tries = k;
      return d;
    }
    return d;
  }

  // ------------------------------------------------------------------ the hanging crux
  // A face crux (F, Dy) made deadly: the commit ledge runs out along a fin of iron or rock, and the way goes out onto
  // the fin's face over the gap between it and the landing, then up it (F, on tips) or by a throw from out over the gap
  // (Dy). Every hand move out there is over the drop; the ones over the ledge are not. The commit ledge is widened to a
  // metre a side more than the landing, so there is a gap under the traverse.
  const DEPTH = 0.028;
  function hang(route, p) {
    const i = route.parts.indexOf(p), cm = route.parts.slice(0, i).reverse().find((q) => q.kind === 'pad' && q.role === 'commit' && q.lane === p.lane);
    if (!cm) return;
    const F = p.F, L = p.m.landing, y0 = p.m.y0, y1 = L.y, w = L.w || 3, base = p.m.base, len = L.s1;
    const pw = Math.max(cm.w, w + 2), e = pw / 2, cb = cm.m.boxes[0];
    cb.a = cm.m.F.box(-cm.len, 0, -e, e, cb.a[1], cb.a[4]); cm.w = pw; cm.m.landing.w = pw;
    const m = new P.Move(p.v, p.band, p.m.p, F, { y: y0, base });
    m.solid(0, len, -w / 2, w / 2, base, y1, 'landing');
    m.solid(-2.5, len, e, e + 1, base, y1, 'fin');
    if (len > 3.5) m.solid(3, len, w / 2, e, base, y1, 'landing');
    const hold = (s, y) => { m.thin(s - 0.15, s + 0.15, e - DEPTH, e, y - 0.08, y, 'hold'); if (s > 0.1) m.miss('drop', s, e - 0.31, y - P.HANG); };
    const yh = q4(y0 + 1.6), dv = p.v === 'Dy' ? q4(Math.min(1.75, Math.max(1.6, (p.m.p && p.m.p.dv) || 1.7))) : 0;
    for (let s = -1.4; s <= 1.41; s += 0.7) if (!(dv && s > 0.71)) hold(q4(s), yh);
    const up = dv ? [0.7] : [1.4, 2.1];
    for (const s of up) for (let y = yh + (dv || P.PITCH); y < y1 - 0.4; y += P.PITCH) hold(s, q4(y));
    // (the fin's top over the gap, a flush iron edge: the last hand move, and one of the crux's own)
    m.thin(0, 3, e - 0.03, e, y1 - 0.06, y1, 'hold');
    p.m = m.done(Object.assign({}, p.m.mv, { hang: { e, yh, dv } }), L, p.m.cur);
    p.hang = { e, w, yh, dv, len };
  }

  // ------------------------------------------------------------------ the yard
  // what catches the way in: the yard's floor, under everything, and the stair from it back up to the way in
  // At the foot of a face whose lip stands high over the floor, a shelf as wide as the face: whatever comes off its
  // holds or its lip lands on it, not past the top it rises from.
  function shelves(route) {
    const out = [];
    for (const p of route.parts) {
      if (p.kind !== 'move' || p.crux || !Gr.isFace(p.v) || p.m.landing.y - FLOOR < 9.5) continue;
      const lb = p.m.boxes.find((b) => b.role === 'landing' && b.kind !== 'thin');
      if (!lb) continue;
      const F = p.F, ts = [F.t(lb.a[0], lb.a[2]), F.t(lb.a[3], lb.a[5])];
      out.push({ a: F.box(-1, 0, Math.min(...ts), Math.max(...ts), p.m.base, p.m.y0), kind: 'solid', role: 'shelf' });
    }
    return out;
  }
  function catches(route) {
    // (a wall-jump's wall stands clear over its take-off: not a lip a kick's height and a little more over it)
    // (and the crux's ends short of where it leaps to: no top of it in a jump of the face on from its landing)
    for (const p of route.parts) if (p.kind === 'move' && p.v === 'WJ') for (const b of p.m.boxes) if (b.role === 'wall') {
      b.a[4] = Math.max(b.a[4], p.m.y0 + 5.5);
      if (!p.crux) continue;
      const at = p.m.landing.s0 - 1.5, ss = [p.F.s(b.a[0], b.a[2]), p.F.s(b.a[3], b.a[5])], ts = [p.F.t(b.a[0], b.a[2]), p.F.t(b.a[3], b.a[5])];
      b.a = p.F.box(Math.min(...ss), Math.min(Math.max(...ss), at + 1), Math.min(...ts), Math.max(...ts), b.a[1], b.a[4]);
    }
    for (const p of route.crux) if (p.v === 'F' || p.v === 'Dy' || p.v === 'Sb') hang(route, p);
    const out = [], m = new P.Move('catch', 'easy', {}, P.frame([0, 0], [1, 0]), { y: FLOOR, base: FLOOR - 1 });
    m.boxes.push(...shelves(route));
    const pin = route.parts.find((p) => p.kind === 'pad' && p.role === 'in'), F = pin.m.F, L = pin.m.landing;
    for (let k = 1, y = pin.m.y0 - 0.5; y > FLOOR + 1e-6; k++, y -= 0.5) m.boxes.push({ a: F.box(L.s0 - k * 0.75, L.s0 - (k - 1) * 0.75, -1, 1, FLOOR - 1, y), kind: 'solid', role: 'stair' });
    const B = bbox(route.parts.flatMap((p) => p.m.boxes).concat(m.boxes));
    m.boxes.push({ a: [Math.floor(B[0] - 6), FLOOR - 1, Math.floor(B[2] - 6), Math.ceil(B[3] + 6), FLOOR, Math.ceil(B[5] + 6)], kind: 'solid', role: 'floor' });
    out.push({ kind: 'catch', m: m.done({}, { s0: 0, s1: 0, y: FLOOR }, {}), lane: 0, id: 'yard' });
    return out;
  }
  const bbox = (bs) => bs.reduce((a, b) => [Math.min(a[0], b.a[0]), Math.min(a[1], b.a[1]), Math.min(a[2], b.a[2]), Math.max(a[3], b.a[3]), Math.max(a[4], b.a[4]), Math.max(a[5], b.a[5])], [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);

  // ------------------------------------------------------------------ the spec
  // a place's spec for a zone of the graph: its crux the verb the planner assigned, its tags weighted up, the rise of
  // its tier from its way in to its way out
  function spec(id, node) {
    const pl = PLACES[id], pool = PA.HaarGraph ? PA.HaarGraph.POOL[id] : null, inp = (node && node.inputs) || {};
    const crux = inp.crux && inp.crux.length ? inp.crux : pool ? pool.crux.options.slice(0, 1) : ['LJ'];
    const rise = node && node.in && node.out ? Math.min(32, Math.max(22, q4(node.out.y - node.in.y))) : 28;
    const w = Object.assign({}, pl.w);
    for (const v of inp.tags || []) if (!['F', 'Sb', 'Dy', 'Ro'].includes(v)) w[v] = (w[v] || 0) + 2;
    for (const v of crux) if (w[v] === undefined) w[v] = 0.01;
    const s = {
      id, tier: node ? node.tier : 4, place: id, catch: 'floor', climb: pl.climb, high: pl.high, y0: Y0, low: LOW, lowNo: ['F', 'Sb', 'Dy', 'Ro'], rise, up: pl.up,
      crux: { type: 'L', options: crux, count: 1 }, difficulty: inp.difficulty || 4, branches: { min: 0, max: 1 }, time: [30, 480],
      grammar: { weights: w, edges: [7, 11], turn: pl.turn }, catches, derive, kit: (era) => (era === 'G' ? null : kitFor(id)),
    };
    s.canonical = (inputs) => {
      const sig = Gr.SIGNATURE.includes(crux[0]), low = sig && GAPS.includes(crux[0]), hi = sig && !low ? [Object.assign(E(crux[0]), { teach: true })] : [];
      const after = [...hi, { k: 'crux', v: crux[0], band: 'hard' }, ...(['WJ', 'Ba', 'WR'].includes(crux[0]) ? [E('K')] : [])], want = s.rise + s.y0 - s.high;
      for (let g = 0; g < 8 && span(after)[1] < want; g++) { const n = [E('F', 'mid'), E('F'), E('K'), E('C'), E('V')].find((x) => span(after.concat([x]))[0] <= want); if (!n) break; after.push(n); }
      const T = low ? [Object.assign(E(crux[0]), { teach: true })] : [], R = { k: 'rest' }, tail = [{ k: 'climb' }, ...hi, { k: 'commit' }, ...after.slice(hi.length)];
      const ways = [[E('C'), R, ...T, E('H'), E('V')], [...T, R, E('H'), E('H')], [E('V'), R, ...T, E('H')], [...T, R, E('H'), E('V')], [E('C'), R, ...T, E('H'), E('H')], [E('V'), ...T, R, E('H'), E('H')], [...T, R, E('H')]];
      const ci = tail.findIndex((n) => n.k === 'crux');
      if (tail.length > ci + 2) tail.splice(ci + 2, 0, { k: 'rest' });
      return Zs.fixed(s, inputs, (ways.find((w2) => lowOk(w2.concat(tail), s)) || ways[0]).concat(tail));
    };
    return s;
  }
  const local = () => ({ o: [0, 0], d: [1, 0], y: Y0, base: FLOOR - 1, water: 0 });

  // ------------------------------------------------------------------ the Iron dress: the structure
  // The route's columns and tops painted in the place's materials, and the structure the line goes through, built
  // round the route through the mask (cells) and as bits (poles and plates, to be seen and not held).
  const kits = {};
  function kitFor(id) {
    if (kits[id]) return kits[id];
    const pl = PLACES[id];
    return (kits[id] = {
      objects: pl.skin ? { clad: { weight: 0.1, claims(lane, i) { const sl = lane[i]; return sl.top ? { n: 1, size: 0, build: () => ({ cells: [], thin: [], paint: [{ box: sl.top, v: cell(pl.skin), top: cell(pl.deck) }] }) } : null; } } } : {},
      dress: (ctx) => STRUCT[pl.frame](ctx, pl),
    });
  }
  // a bits prop at (x, y, z) to hang poles and plates on
  class Bits {
    constructor(x, y, z) { this.p = { type: 'bits', x, y, z, settle: false, parts: [], decorHigh: true }; }
    pole(a, b, r, m) { const p = this.p; this.p.parts.push({ k: 'pole', a: [a[0] - p.x, a[1] - p.y, a[2] - p.z], b: [b[0] - p.x, b[1] - p.y, b[2] - p.z], r: r || 0.06, m: m || 'iron' }); }
    box(a, m) { const p = this.p; this.p.parts.push({ k: 'box', a: [a[0] - p.x, a[1] - p.y, a[2] - p.z], b: [a[3] - p.x, a[4] - p.y, a[5] - p.z], m: m || 'iron' }); }
  }
  // the parts of the route by what they are
  const partsOf = (ctx) => {
    const ps = ctx.route.parts, top = (p) => p.m.boxes.find((b) => b.role === 'landing' || b.role === p.role) || p.m.boxes[0];
    const climb = ps.find((p) => p.climb), crux = ps.filter((p) => p.crux), tops = ps.filter((p) => (p.kind === 'move' || p.kind === 'pad') && top(p) && top(p).kind !== 'thin').map((p) => ({ p, a: top(p).a }));
    return { ps, climb, crux, tops, top, B: bbox(tops.map((t) => ({ a: t.a }))) };
  };
  // a chord from the floor up: a post to be seen, not held (the structure keeps clear of the way's moves)
  const column = (ctx, x, z, y0, y1, m) => { const b = new Bits(x + 0.25, y0, z + 0.25); b.pole([x + 0.25, y0, z + 0.25], [x + 0.25, y1, z + 0.25], 0.22, m === 'lime' || m === 'stone' ? 'stone' : m === 'oxide' || m === 'soot' ? 'dark' : 'iron'); ctx.prop(b.p); };
  // a lamp on a rest
  const lamps = (ctx, R, light) => { for (const t of R.tops) if (t.p.role === 'rest' || t.p.role === 'in') ctx.prop({ type: 'lamp', x: (t.a[0] + t.a[3]) / 2, y: t.a[4] + 3.4, z: (t.a[2] + t.a[5]) / 2, chain: 0.4, s: 1.4, light: light || 'arc', decorHigh: true }); };
  // the climb's face, and a frame of four chords round it from the floor to the top of the climb
  function tower(ctx, R, m, open) {
    const c = R.climb;
    if (!c) return null;
    const F = c.F, L = c.m.landing, y1 = L.y, bits = new Bits(F.at(0, 0)[0], FLOOR, F.at(0, 0)[1]);
    const ss = [-2.5, L.s1 + 0.5], ts = [-(L.w || 4) / 2 - 1, (L.w || 4) / 2 + 0.5];
    for (const s of ss) for (const t of ts) { const [x, z] = F.at(s, t); column(ctx, x, z, FLOOR, y1 + 3.5, m); }
    // bays: girders round at every 2.5 m, crossed by braces
    for (let y = FLOOR + 2.5; y < y1 + 3; y += 2.5) {
      const pts = [[ss[0], ts[0]], [ss[1], ts[0]], [ss[1], ts[1]], [ss[0], ts[1]]].map(([s, t]) => { const [x, z] = F.at(s, t); return [x + 0.25, y, z + 0.25]; });
      for (let i = 0; i < 4; i++) { const a = pts[i], b = pts[(i + 1) % 4]; bits.pole(a, b, 0.07); if (!open || i !== 0) bits.pole([a[0], y - 2.5, a[2]], b, 0.04); }
    }
    ctx.prop(bits.p);
    return { F, ss, ts, y1 };
  }

  const STRUCT = {
    // the signal mast: a lattice tower round the climb with a yardarm out over the void, a cabin at its foot
    lattice(ctx, pl) {
      const R = partsOf(ctx), T = tower(ctx, R, 'yellow');
      if (T) {
        const b = new Bits(T.F.at(0, 0)[0], T.y1, T.F.at(0, 0)[1]);
        const top = T.y1 + 12, [cx, cz] = T.F.at((T.ss[0] + T.ss[1]) / 2, (T.ts[0] + T.ts[1]) / 2);
        for (const [s, t] of [[T.ss[0], T.ts[0]], [T.ss[1], T.ts[0]], [T.ss[1], T.ts[1]], [T.ss[0], T.ts[1]]]) { const [x, z] = T.F.at(s, t); b.pole([x + 0.25, T.y1 + 3.5, z + 0.25], [cx, top, cz], 0.12, 'iron'); }
        for (let y = T.y1 + 5; y < top; y += 2.5) { const k = (y - T.y1 - 3.5) / (top - T.y1 - 3.5), r = 1 - k; b.pole([cx - 3 * r, y, cz], [cx + 3 * r, y, cz], 0.05); b.pole([cx, y, cz - 3 * r], [cx, y, cz + 3 * r], 0.05); }
        b.pole([cx - 7, top - 3, cz], [cx + 7, top - 3, cz], 0.1, 'iron');
        ctx.prop(b.p);
        ctx.prop({ type: 'lamp', x: cx, y: top + 0.3, z: cz, chain: 0.1, s: 2.4, light: 'arc', decorHigh: true });
      }
      lamps(ctx, R);
    },
    // the crusher: concrete pipes and piers in a field, conveyor arms over it on trestles
    pipes(ctx, pl) {
      const R = partsOf(ctx), T = tower(ctx, R, 'lime', true);
      for (const t of R.tops) if (t.p.kind === 'move' && t.a[4] < 8) {
        const b = new Bits((t.a[0] + t.a[3]) / 2, t.a[4], (t.a[2] + t.a[5]) / 2);
        b.pole([b.p.x, t.a[4], b.p.z], [b.p.x, t.a[4] + 6 + (t.a[0] % 3), b.p.z], 0.35, 'stone');
        ctx.prop(b.p);
      }
      if (T) {
        const b = new Bits(T.F.at(0, 0)[0], T.y1, T.F.at(0, 0)[1]);
        const [x0, z0] = T.F.at(T.ss[0], -10), [x1, z1] = T.F.at(T.ss[1] + 18, -10);
        b.pole([x0, T.y1 + 6, z0], [x1, T.y1 + 1, z1], 0.5, 'dark');
        for (let k = 0; k <= 4; k++) { const x = x0 + (x1 - x0) * k / 4, z = z0 + (z1 - z0) * k / 4, y = T.y1 + 6 - 5 * k / 4; b.pole([x, FLOOR, z], [x, y, z], 0.12, 'iron'); }
        ctx.prop(b.p);
      }
      lamps(ctx, R);
    },
    // the launch piers: the tops on piles, a scaffold stage under them, ladders and boards
    scaffold(ctx, pl) {
      const R = partsOf(ctx);
      tower(ctx, R, 'iron');
      for (const t of R.tops) {
        const b = new Bits((t.a[0] + t.a[3]) / 2, FLOOR, (t.a[2] + t.a[5]) / 2);
        for (const [x, z] of [[t.a[0] - 0.6, t.a[2] - 0.6], [t.a[3] + 0.6, t.a[2] - 0.6], [t.a[0] - 0.6, t.a[5] + 0.6], [t.a[3] + 0.6, t.a[5] + 0.6]]) b.pole([x, FLOOR, z], [x, t.a[4] - 0.3, z], 0.05, 'wood');
        for (let y = FLOOR + 2; y < t.a[4] - 0.5; y += 2) { b.pole([t.a[0] - 0.6, y, t.a[2] - 0.6], [t.a[3] + 0.6, y, t.a[2] - 0.6], 0.04, 'wood'); b.pole([t.a[0] - 0.6, y, t.a[5] + 0.6], [t.a[3] + 0.6, y, t.a[5] + 0.6], 0.04, 'wood'); }
        ctx.prop(b.p);
      }
      lamps(ctx, R, 'riding');
    },
    // the cable works: the way along a crest of rock, the drum frame on its saddle, cables down to the bench
    crest(ctx, pl) {
      const R = partsOf(ctx), T = tower(ctx, R, 'soot', true);
      if (T) {
        const [x, z] = T.F.at((T.ss[0] + T.ss[1]) / 2, T.ts[1] + 4), b = new Bits(x, T.y1, z);
        for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, c = Math.cos(a) * 3, s = Math.sin(a) * 3, a2 = ((k + 1) / 12) * Math.PI * 2; b.pole([x + c, T.y1 + 4 + s, z], [x + Math.cos(a2) * 3, T.y1 + 4 + Math.sin(a2) * 3, z], 0.15, 'iron'); }
        b.pole([x - 3.5, T.y1 + 4, z], [x + 3.5, T.y1 + 4, z], 0.2, 'iron');
        const [fx, fz] = T.F.at(-40, T.ts[1] + 4);
        b.pole([x, T.y1 + 6.5, z], [fx, FLOOR + 2, fz], 0.04, 'rope'); b.pole([x, T.y1 + 1.5, z], [fx, FLOOR + 1, fz], 0.04, 'rope');
        ctx.prop(b.p);
      }
      lamps(ctx, R, 'riding');
    },
    // the weather station: tors of stone, a hut, and a mast with its cups on the way out
    tors(ctx, pl) {
      const R = partsOf(ctx);
      for (const t of R.tops) if (t.p.kind === 'move' && t.a[4] < 6) { const b = new Bits((t.a[0] + t.a[3]) / 2, t.a[4], (t.a[2] + t.a[5]) / 2); b.p.parts.push({ k: 'rock', a: [-0.6, 0, -0.6], b: [0.6, 0.5, 0.6], m: 'stone' }); ctx.prop(b.p); }
      const last = R.tops[R.tops.length - 1];
      if (last) {
        const x = last.a[3] - 1, z = last.a[2] + 0.5, y = last.a[4], b = new Bits(x, y, z);
        b.pole([x, y, z], [x, y + 9, z], 0.08, 'iron');
        for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; b.pole([x, y + 9, z], [x + Math.cos(a) * 0.8, y + 9, z + Math.sin(a) * 0.8], 0.02, 'iron'); }
        ctx.prop(b.p);
      }
      lamps(ctx, R, 'riding');
    },
    // the ballast stair: brick steps, the rail chute down beside them on its gantry
    stair(ctx, pl) {
      const R = partsOf(ctx), T = tower(ctx, R, 'yellow', true);
      if (T) {
        const [x0, z0] = T.F.at(T.ss[0] - 30, T.ts[0] - 3), [x1, z1] = T.F.at(T.ss[1], T.ts[0] - 3), b = new Bits(x1, T.y1, z1);
        b.pole([x0, FLOOR + 1, z0], [x1, T.y1 + 4, z1], 0.4, 'dark');
        for (let k = 0; k <= 5; k++) { const x = x0 + (x1 - x0) * k / 5, z = z0 + (z1 - z0) * k / 5, y = FLOOR + 1 + (T.y1 + 3 - FLOOR) * k / 5; b.pole([x, FLOOR, z], [x, y, z], 0.1, 'iron'); }
        ctx.prop(b.p);
      }
      lamps(ctx, R);
    },
    // the survey tramway: the trestle the line runs along and under, slabs of cut stone
    trestle(ctx, pl) {
      const R = partsOf(ctx);
      for (const t of R.tops) if (t.p.kind === 'move' && t.a[4] > 6) {
        const b = new Bits((t.a[0] + t.a[3]) / 2, FLOOR, (t.a[2] + t.a[5]) / 2);
        for (const [x, z] of [[t.a[0] - 0.4, t.a[2] - 0.4], [t.a[3] + 0.4, t.a[5] + 0.4], [t.a[0] - 0.4, t.a[5] + 0.4], [t.a[3] + 0.4, t.a[2] - 0.4]]) b.pole([x, FLOOR, z], [x, t.a[4] - 0.2, z], 0.12, 'wood');
        b.pole([t.a[0] - 0.4, FLOOR + 1, t.a[2] - 0.4], [t.a[3] + 0.4, t.a[4] - 0.6, t.a[5] + 0.4], 0.06, 'wood');
        ctx.prop(b.p);
      }
      tower(ctx, R, 'stone', true);
      lamps(ctx, R, 'riding');
    },
    // the launching ways: cradles of plate along slab tracks, the beams across them
    cradles(ctx, pl) {
      const R = partsOf(ctx);
      tower(ctx, R, 'oxide', true);
      for (const t of R.tops) if (t.p.kind === 'move') {
        const b = new Bits((t.a[0] + t.a[3]) / 2, t.a[4], (t.a[2] + t.a[5]) / 2);
        b.pole([t.a[0], t.a[4] + 0.1, (t.a[2] + t.a[5]) / 2], [t.a[3], t.a[4] + 0.1, (t.a[2] + t.a[5]) / 2], 0.05, 'iron');
        ctx.prop(b.p);
      }
      lamps(ctx, R);
    },
  };

  // ------------------------------------------------------------------ making a zone
  // a zone of a place, in its own frame (the way in at the origin heading +x, the yard floor at FLOOR)
  function make(id, node, opts) {
    opts = opts || {};
    const s = spec(id, node), inputs = Object.assign(local(), opts.inputs || {});
    return Zs.make(s, inputs, { seed: opts.seed >>> 0, era: opts.era || 'I', canonical: opts.canonical, mutate: opts.mutate, dresser: opts.dresser, strict: opts.strict });
  }
  // a place of another tier that climbs a tier like these, stubbed by the canonical instance of a high place with its
  // crux (one a high place can make deadly, else a long jump)
  const DEADLY = ['H', 'LJ', 'WR', 'WJ', 'Ba', 'F', 'Dy'];
  function stub(node, opts) {
    const v = ((node.inputs && node.inputs.crux) || []).find((x) => DEADLY.includes(x)) || 'LJ', n = Object.assign({}, node, { inputs: Object.assign({}, node.inputs, { crux: [v] }) });
    return place(make('organ', n, Object.assign({ era: 'G', canonical: true }, opts)), node);
  }
  // into the world: turned to the grid axis nearest the way from in to out, and moved so its way in is the node's
  function place(res, node) {
    const a = Math.atan2(node.out.z - node.in.z, node.out.x - node.in.x), k = ((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4;
    const pin = res.inst.ports.in, dy = sy(node.in.y - pin[1]);
    const rot = (x, z) => (k === 0 ? [x, z] : k === 1 ? [-z, x] : k === 2 ? [-x, -z] : [z, -x]);
    const [px, pz] = rot(pin[0], pin[2]), dx = sn(node.in.x - px), dz = sn(node.in.z - pz);
    const pt = (x, y, z) => { const [u, w] = rot(x, z); return [u + dx, y + dy, w + dz]; };
    const box = (a) => { const p = pt(a[0], a[1], a[2]), q = pt(a[3], a[4], a[5]); return [Math.min(p[0], q[0]), p[1], Math.min(p[2], q[2]), Math.max(p[0], q[0]), q[1], Math.max(p[2], q[2])]; };
    const vec = (v) => { const [u, w] = rot(v[0], v[2]); return [u, v[1], w]; };
    const prop = (p) => { const [x, y, z] = pt(p.x, p.y, p.z), o = Object.assign({}, p, { x, y, z }); if (p.parts) o.parts = p.parts.map((q) => Object.assign({}, q, q.a ? { a: vec(q.a), b: vec(q.b) } : {})); if (o.parts) for (const q of o.parts) if (q.k === 'box' || q.k === 'rock') { const lo = [Math.min(q.a[0], q.b[0]), Math.min(q.a[1], q.b[1]), Math.min(q.a[2], q.b[2])], hi = [Math.max(q.a[0], q.b[0]), Math.max(q.a[1], q.b[1]), Math.max(q.a[2], q.b[2])]; q.a = lo; q.b = hi; } return o; };
    const inst = Object.assign({}, res.inst, { boxes: res.inst.boxes.map((b) => Object.assign({}, b, { a: b.kind === 'thin' ? box(b.a) : box(b.a) })), ports: { in: pt(...res.inst.ports.in), outs: res.inst.ports.outs.map((o) => pt(...o)) } });
    return Object.assign({}, res, { inst, props: res.props.map(prop), paint: res.paint.map((p) => Object.assign({}, p, { box: box(p.box) })), world: { k, dx, dy, dz, pt, box } });
  }

  // ------------------------------------------------------------------ landmarks
  // the landmark of each sil, in its own frame (u across the view, v along it, y up from its foot): [u0, y0, v0, u1,
  // y1, v1, material]; h its height
  const SHAPES = {
    mast: (h) => { const out = [[-2.5, 0, -2.5, 2.5, 1.5, 2.5, 'soot']]; for (let y = 1.5; y < h - 6; y += 6) { const w = 2.2 * (1 - (y / h) * 0.6); out.push([-w, y, -w, -w + 0.5, y + 6, -w + 0.5, 'iron'], [w - 0.5, y, -w, w, y + 6, -w + 0.5, 'iron'], [-w, y, w - 0.5, -w + 0.5, y + 6, w, 'iron'], [w - 0.5, y, w - 0.5, w, y + 6, w, 'iron'], [-w, y + 5.5, -w, w, y + 6, w, 'iron']); } out.push([-5, h - 6, -0.5, 5, h - 5.5, 0.5, 'iron'], [-0.5, h - 6, -0.5, 0.5, h, 0.5, 'iron']); return out; },
    block: (h) => [[-7, 0, -6, 7, h * 0.7, 6, 'brick'], [-5, h * 0.7, -5, 5, h, 5, 'brick'], [-1.5, h, -1.5, 0.5, h + 5, 0.5, 'soot'], [7, h * 0.5, -1, 13, h * 0.62, 1, 'iron'], [-13, h * 0.3, -1, -7, h * 0.42, 1, 'iron']],
    deck: (h) => { const out = [[-15, h - 1.5, -4, 15, h, 4, 'plate']]; for (let u = -14; u <= 14; u += 4) out.push([u - 0.4, 0, -3.5, u + 0.4, h - 1.5, -2.7, 'iron'], [u - 0.4, 0, 2.7, u + 0.4, h - 1.5, 3.5, 'iron']); out.push([-15, h * 0.45, -3.8, 15, h * 0.45 + 0.6, 3.8, 'iron'], [10, h, -2, 14, h + 3, 2, 'brick']); return out; },
    drum: (h) => { const out = [[-6, 0, -4, 6, h * 0.25, 4, 'soot']]; for (let k = 0; k < 7; k++) { const y = h * 0.25 + (h * 0.75 * k) / 7, c = Math.sin((Math.PI * (k + 0.5)) / 7), u = 2 + 3.5 * c; out.push([-u, y, -3, u, y + (h * 0.75) / 7, 3, 'iron']); } return out; },
    jib: (h) => [[-2, 0, -2, 2, 1.2, 2, 'soot'], [-0.8, 1.2, -0.8, 0.8, h, 0.8, 'iron'], [-6, h - 1.5, -0.8, 16, h, 0.8, 'iron'], [-6, h - 4, -1.2, -3.5, h - 1.5, 1.2, 'soot'], [14, h - 9, -0.3, 14.6, h - 1.5, 0.3, 'iron'], [12, 0, -0.5, 13, h * 0.5, 0.5, 'iron'], [-0.5, h, -0.5, 0.5, h + 3, 0.5, 'iron']],
    line: (h) => { const out = [[-15, h - 1.2, -1.5, 15, h, 1.5, 'iron']]; for (let u = -14; u <= 14; u += 5) out.push([u - 0.5, 0, -1.2, u + 0.5, h - 1.2, -0.4, 'iron'], [u - 0.5, 0, 0.4, u + 0.5, h - 1.2, 1.2, 'iron'], [u - 2.5, h * 0.5, -1.2, u + 2.5, h * 0.5 + 0.5, 1.2, 'iron']); return out; },
    dock: (h) => [[-11, 0, -5, 11, h * 0.3, 5, 'brick'], [-11, h * 0.3, -5, -6, h, 5, 'plate'], [6, h * 0.3, -5, 11, h, 5, 'plate'], [-6, h * 0.3, -1, 6, h * 0.45, 1, 'plate']],
  };
  const HEIGHT = { mast: 34, block: 18, deck: 11, drum: 20, jib: 18, line: 8, dock: 16 };
  // the landmark of an anchor: its solids (split on the tile seams), standing on the ground at the anchor, turned
  // across the view from the Gauge (or the island's middle), and its lamp
  function landmark(an, T, placed, opts) {
    const G = T.graph, eyes = (an.forks || []).map((id) => G.forks.find((f) => f.id === id)).filter(Boolean).map((f) => PA.HaarGraph.viewOf(G, f.node));
    // (the least it must be raised to be seen from every fork it stands for, apart from and unlike the other options
    // there, at its anchor or, where that will not do, further along or across its zone's line; else the best found)
    const n = G.nodes[an.zone], others = (placed || []).filter((M) => M.forks.some((f) => !/^side/.test(f) && (an.forks || []).includes(f)));
    const ang = (e, P) => Math.atan2(P.x - e.x, P.z - e.z), da = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    const score = (L) => {
      let k = 0, v = 1;
      for (const e of eyes) {
        v = Math.min(v, PA.Land.visible(T, e, L));
        for (const M of others) {
          if (da(ang(e, L), ang(e, M)) >= (32 * Math.PI) / 180) k++;
          const a = PA.Land.sil(L, e), b = PA.Land.sil(M, e);
          if (PA.Land.iou(a, b) < 0.5 && PA.Land.axes(a, b) >= 2) k++;
        }
      }
      return { ok: v >= 0.35 && k === eyes.length * others.length * 2, s: k * 100 + Math.min(v, 0.35) };
    };
    const spots = [[an.x, an.z]];
    if (n && n.in) { const dx = n.out.x - n.in.x, dz = n.out.z - n.in.z, l = Math.hypot(dx, dz) || 1; for (const f of [0.75, 0.5, 1]) for (const o of [0, 14, -14, 28, -28]) spots.push([sn(n.in.x + dx * f - (dz / l) * o), sn(n.in.z + dz * f + (dx / l) * o)]); }
    if (opts && opts.fits) return score(opts.fits).ok;
    let best = null;
    for (const ks of [[0, 8], [16], [28]]) for (const [x, z] of spots) for (const k of ks) {
      const L = build(Object.assign({}, an, { x, z }), T, k), sc = score(L);
      if (sc.ok) return Object.assign(L, { ok: true });
      if (!best || sc.s > best.s) best = { L, s: sc.s };
    }
    return best.L;
  }
  function build(an, T, lift) {
    const S = T.summit, g = T.height(an.x, an.z), y = sy(g - 1 + lift), h = HEIGHT[an.sil] || an.h, sh = SHAPES[an.sil] || SHAPES.mast;
    const d = Math.atan2(an.z - S.z, an.x - S.x), ax = Math.abs(Math.cos(d)) > Math.abs(Math.sin(d)) ? 'z' : 'x';
    const solids = [];
    for (const q of sh(h)) {
      const p = ax === 'z' ? [an.x + q[2], an.z + q[0]] : [an.x + q[0], an.z + q[2]], r = ax === 'z' ? [an.x + q[5], an.z + q[3]] : [an.x + q[3], an.z + q[5]];
      const a = [sn(Math.min(p[0], r[0])), sy(y + q[1]), sn(Math.min(p[1], r[1])), sn(Math.max(p[0], r[0])), sy(y + q[4]), sn(Math.max(p[1], r[1]))];
      if (a[3] - a[0] < 0.5) a[3] = a[0] + 0.5;
      if (a[5] - a[2] < 0.5) a[5] = a[2] + 0.5;
      for (const b of PA.Land.split(a)) solids.push({ a: b, m: q[6], tone: 0 });
    }
    // (raised to be seen: on legs of lattice from the ground)
    // (raised to be seen: what stands in the air on legs of lattice, what is solid on a plinth of brick)
    if (lift > 0) {
      const B = solids.filter((q) => q.a[1] <= y + 0.01).reduce((a, q) => [Math.min(a[0], q.a[0]), Math.min(a[1], q.a[2]), Math.max(a[2], q.a[3]), Math.max(a[3], q.a[5])], [1e9, 1e9, -1e9, -1e9]);
      if (['block', 'drum', 'dock'].includes(an.sil)) for (const b of PA.Land.split([B[0], sy(g - 1), B[1], B[2], y, B[3]])) solids.push({ a: b, m: 'brick', tone: 0 });
      else for (const [x, z] of [[B[0], B[1]], [B[2] - 1, B[1]], [B[0], B[3] - 1], [B[2] - 1, B[3] - 1]]) for (const b of PA.Land.split([sn(x), sy(g - 1), sn(z), sn(x) + 1, y, sn(z) + 1])) solids.push({ a: b, m: 'iron', tone: 0 });
    }
    const top = Math.max(...solids.map((s) => s.a[4]));
    return { id: an.id, lift, zone: an.zone, era: T.era || 'I', cls: an.sil, x: an.x, y, z: an.z, top, solids, glows: [{ x: an.x, y: top + 0.3, z: an.z, light: 'arc', s: 1.6 }], smoke: an.sil === 'block' ? [{ x: an.x, y: top + 0.5, z: an.z }] : [], forks: an.forks || [], high: true };
  }
  // the high tiers' landmarks for a terrain with a graph
  function landmarks(T) {
    const G = T.graph;
    if (!G || !PA.Land) return [];
    // (placed one by one, each clear of those before it; then any that is not clear of the rest placed again among them)
    const ans = G.anchors.filter((a) => typeof a.tier === 'number' && a.tier >= 4 && PLACES[a.place]), out = [];
    for (const an of ans) out.push(landmark(an, T, out));
    ans.forEach((an, i) => { const rest = out.filter((M, j) => j !== i); if (!out[i].ok && !landmark(an, T, rest, { fits: out[i] })) out[i] = landmark(an, T, rest); });
    return out;
  }
  // the forks among them, as Land.check takes them: the Gauge, each zone's way out with two ways on, each side-link
  function forks(T, lands) {
    const G = T.graph, out = [], by = new Map(lands.map((L) => [L.zone, L]));
    for (const f of G.forks) {
      const n = G.nodes[f.node], opts = f.options.filter((o) => by.has(o));
      if (!opts.length || !(n.tier >= 4 || f.node === 'gauge')) continue;
      if (!f.side && opts.length < 2) continue;
      const v = PA.HaarGraph.viewOf(G, f.node);
      out.push({ id: f.id, x: v.x, y: v.y, z: v.z, side: !!f.side, opts: opts.map((o) => by.get(o).id) });
    }
    return out;
  }

  // ------------------------------------------------------------------ the Tower Foot
  // the hub at the top: a paved apron round the tower's plinth, the summit fire, the tended lamp, and the walk from
  // each high zone's way out to it
  function foot(T, TW) {
    const S = TW || null, x = S ? S.x : T.summit.x, z = S ? S.z : T.summit.z, y = S ? S.y : T.summit.y;
    const D = new PA.Ruins.Draft(T, PA.hashInt(T.seed, 0xf007), sn(x), sn(z));
    D.kind = 'tower-foot';
    const R = 9 + (S ? S.b1 + 3 : 10);
    D.put(sn(x - R), sn(x + R), sy(y - 3), sy(y - 0.5), sn(z - R), sn(z + R), cell('stone'), false);
    D.put(sn(x - R), sn(x + R), sy(y - 0.5), sy(y + 5), sn(z - R), sn(z + R), PA.Ruins.AIR, false);
    const fx = x + R - 2, fz = z + R - 2;
    D.props.push({ type: 'beacon', x: fx, y: y - 0.5, z: fz, s: 1.2, h: 50 }, { type: 'lamp', x: x - R + 1.5, y: y + 2.4, z: z - R + 1.5, chain: 0.2, s: 2.2, light: 'tended' });
    const pc = D.finish();
    return { x, y, z, R, pieces: pc ? [pc] : [], fire: { x: fx, y: y - 0.5, z: fz } };
  }

  // ------------------------------------------------------------------ into the world
  // The high zones of a run: each made when a site it reaches is first wanted, its yard cut into the hill and its
  // pieces handed to the ruins; the landmarks built at their anchors; the Tower Foot at the top.
  class High {
    constructor(T) {
      this.T = T; this.G = T.graph; this.zones = new Map(); this.sites = new Map(); this.made = new Set();
      this.nodes = Object.values(this.G.nodes).filter((n) => n.place && PLACES[n.place] && n.tier >= 4);
      this.lands = (T.landmarks || []).filter((L) => L.high);
      for (const L of this.lands) this.add(this.landPiece(L));
      const TW = PA.Tower && T.summit ? this.tower() : null;
      this.foot = foot(T, TW);
      for (const R of this.foot.pieces) this.add(R);
    }
    tower() { if (!this._tw) this._tw = new PA.Tower(PA.hashInt(this.T.seed, 0x7077), { x: this.T.summit.x, y: this.T.summit.y, z: this.T.summit.z }, (x, z) => this.T.height(x, z)); return this._tw; }
    add(R) { const b = R.box, key = Math.floor((b.x0 + b.x1) / 2 / SITE) + ',' + Math.floor((b.z0 + b.z1) / 2 / SITE); if (!this.sites.has(key)) this.sites.set(key, []); this.sites.get(key).push(R); }
    landPiece(L) {
      const D = new PA.Ruins.Draft(this.T, PA.hashStr(L.id), sn(L.x), sn(L.z));
      D.kind = 'landmark';
      for (const s of L.solids) D.put(s.a[0], s.a[3], s.a[1] - (s.a[1] <= L.y + 1e-6 ? 12 : 0), s.a[4], s.a[2], s.a[5], cell(s.m === 'brick' ? 'brick' : s.m === 'soot' ? 'soot' : s.m === 'plate' ? 'plate' : 'yellow'), false);
      return D.finish();
    }
    // the zone of a node, made and placed (once)
    zone(n) {
      if (this.zones.has(n.id)) return this.zones.get(n.id);
      const res = place(make(n.place, n, { seed: PA.hashInt(this.T.seed, 0x41a0), era: this.T.era || 'I' }), n), Tt = this.T, pcs = [];
      const B = bbox(res.inst.boxes.filter((b) => b.role !== 'floor')), fl = res.world.pt(0, FLOOR, 0)[1], top = B[4];
      // the yard: the hill cut away over the zone down to its floor
      for (let x = Math.floor(B[0] / SITE) * SITE; x < B[3]; x += SITE) for (let z = Math.floor(B[2] / SITE) * SITE; z < B[5]; z += SITE) {
        const x0 = Math.max(x, sn(B[0] - 3)), x1 = Math.min(x + SITE, sn(B[3] + 3)), z0 = Math.max(z, sn(B[2] - 3)), z1 = Math.min(z + SITE, sn(B[5] + 3));
        if (x1 <= x0 || z1 <= z0) continue;
        const D = new PA.Ruins.Draft(Tt, PA.hashInt(Tt.seed, x * 31 + z), sn((x0 + x1) / 2), sn((z0 + z1) / 2));
        D.kind = 'yard-' + n.place;
        D.put(x0, x1, sy(fl), sy(top + 8), z0, z1, PA.Ruins.AIR, false);
        const R = D.finish();
        if (R) pcs.push(R);
      }
      for (const R of Zs.emit(res, Tt)) pcs.push(R);
      for (const R of pcs) { R.zone = { id: n.place, era: res.era }; this.add(R); }
      res.pieces = pcs.length;
      this.zones.set(n.id, res);
      return res;
    }
    // the ruins of a site: the high zones' pieces there (each zone made when first wanted near it)
    at(si, sj) {
      const x = (si + 0.5) * SITE, z = (sj + 0.5) * SITE;
      for (const n of this.nodes) if (!this.zones.has(n.id) && Math.hypot(n.in.x - x, n.in.z - z) < 150) this.zone(n);
      return this.sites.get(si + ',' + sj) || [];
    }
    covers(b) { for (const res of this.zones.values()) { const B = bbox(res.inst.boxes); if (b.x0 < B[3] + 3 && B[0] - 3 < b.x1 && b.z0 < B[5] + 3 && B[2] - 3 < b.z1) return true; } return false; }
  }
  // the ruins of a TerrainD with a graph get the high zones' pieces, and nothing else where they stand
  const grow = PA.Ruins.prototype.grow;
  PA.Ruins.prototype.grow = function (si, sj) {
    const T = this.T;
    if (!T.graph || !T.lips || ZonesHigh.off) return grow.call(this, si, sj);
    const H = T.high || (T.high = new High(T)), own = H.at(si, sj);
    return own.length ? own.concat(grow.call(this, si, sj).filter((R) => !H.covers(R.box))) : grow.call(this, si, sj);
  };

  const ZonesHigh = { PLACES, FLOOR, Y0, LOW, spec, derive, catches, make, place, stub, landmark, landmarks, forks, foot, High, SHAPES, HEIGHT, kitFor, STRUCT, off: false };
  PA.ZonesHigh = ZonesHigh;
})(typeof globalThis !== 'undefined' ? globalThis : this);
