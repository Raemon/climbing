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
  // (compact: the way in and the way up turned back on each other, and the faces past the crux off to a side)
  function fold(ns, side, ell, u) {
    const T = (s) => ({ k: 'turn', side: s }), ci = ns.findIndex((n) => n.k === 'climb'), xi = ns.findIndex((n) => n.k === 'crux');
    const out = [];
    let run = 0;
    ns.forEach((n, i) => {
      if (i === ci) out.push(...(u ? [T(side), E('H'), T(side)] : [T(side)]));
      if (ell && i === xi + 3 && n.k === 'e') out.push(T(-side));
      out.push(n);
      if (n.k === 'e') run++;
    });
    ns.splice(0, ns.length, ...out);
    return ns;
  }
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
      if (spec.compact) fold(ns, r.next() < 0.5 ? 1 : -1, r.next() < 0.5, spec.compact === 'U');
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
  // Under the tops the way only stands on (gap landings and pads), not a column from the floor but the place's frame:
  // the top a slab a metre and a half deep, and under it, inside what the column was, pilings, pipes, a truss's
  // posts, a narrowing stack, rails, trestle legs or cradles. A face's column, the commit patch, walls and fins stay.
  const UNDER = { lattice: 'truss', pipes: 'pipes', scaffold: 'pile', crest: 'stack', tors: 'stack', stair: 'rail', trestle: 'trestle', cradles: 'cradle' };
  const HOLLOW = ['H', 'LJ', 'WR', 'Ba', 'WJ'], PADS = ['rest', 'part', 'meet', 'even', 'run', 'turn', 'commit'];
  function frame(a, yb, style, push) {
    const w = a[3] - a[0], d = a[5] - a[2], xs = w >= d, L = xs ? w : d, B = (u0, u1, v0, v1) => push(xs ? [u0, a[1], v0, u1, yb, v1] : [v0, a[1], u0, v1, yb, u1]);
    const u0 = xs ? a[0] : a[2], u1 = xs ? a[3] : a[5], v0 = xs ? a[2] : a[0], v1 = xs ? a[5] : a[3];
    const along = (step, f) => { const n = Math.max(1, Math.round((L - 0.5) / step)); for (let k = 0; k <= n; k++) f(sn(u0 + ((L - 0.5) * k) / n)); };
    if (style === 'pile' || style === 'truss') along(style === 'pile' ? 4 : 99, (u) => { B(u, u + 0.5, v0, v0 + 0.5); B(u, u + 0.5, v1 - 0.5, v1); });
    else if (style === 'trestle') along(3, (u) => { B(u, u + 0.5, v0, v0 + 0.5); B(u, u + 0.5, v1 - 0.5, v1); });
    else if (style === 'pipes') for (let u = u0; u + 1 <= u1 + 1e-6; u += 1.5) B(u, u + 1, v0 + 0.5 > v1 - 0.5 ? v0 : v0 + 0.5, v0 + 0.5 > v1 - 0.5 ? v1 : v1 - 0.5);
    else if (style === 'rail') { B(u0, u1, v0, v0 + 0.5); B(u0, u1, v1 - 0.5, v1); }
    else if (style === 'cradle') { B(u0, u0 + 0.5, v0, v1); B(u1 - 0.5, u1, v0, v1); if (L > 5) B(sn((u0 + u1) / 2 - 0.25), sn((u0 + u1) / 2 - 0.25) + 0.5, v0, v1); }
    else if (style === 'stack') for (let t = yb, k = 1; t > a[1] + 1e-6; t -= 3, k++) { const e = Math.min(1 * k, (Math.min(w, d) - 1.5) / 2); push([sn(a[0] + e), Math.max(a[1], t - 3), sn(a[2] + e), sn(a[3] - e), t, sn(a[5] - e)]); }
    else return false;
    return true;
  }
  const FACE = ['V', 'C', 'K', 'F', 'Dy'];
  function under(route, style) {
    for (const p of route.parts) {
      const face = p.kind === 'move' && FACE.includes(p.v) && !p.crux;
      if (!(face || (p.kind === 'move' ? HOLLOW.includes(p.v) : p.kind === 'pad' && PADS.includes(p.role) && style !== 'cradle'))) continue;
      const i = p.m.boxes.findIndex((b) => b.kind === 'solid' && (b.role === 'landing' || b.role === p.role) && b.a[1] < FLOOR + 0.5);
      if (i < 0) continue;
      const a = p.m.boxes[i].a, y = a[4], yb = y - 1.5;
      if (Math.min(a[3] - a[0], a[5] - a[2]) < 2 || yb - FLOOR < 3) continue;
      const keep = [], of = p.kind === 'pad' ? p.role : 'move', push = (b) => keep.push({ a: b, kind: 'solid', role: 'leg', of, top: y });
      let rest = a;
      // (a face keeps a metre of wall behind its holds, the frame behind that)
      if (face) {
        const d = p.F.d, sk = d[0] > 0 ? [a[0], a[1], a[2], a[0] + 1, yb, a[5]] : d[0] < 0 ? [a[3] - 1, a[1], a[2], a[3], yb, a[5]] : d[1] > 0 ? [a[0], a[1], a[2], a[3], yb, a[2] + 1] : [a[0], a[1], a[5] - 1, a[3], yb, a[5]];
        rest = d[0] > 0 ? [a[0] + 1, a[1], a[2], a[3], y, a[5]] : d[0] < 0 ? [a[0], a[1], a[2], a[3] - 1, y, a[5]] : d[1] > 0 ? [a[0], a[1], a[2] + 1, a[3], y, a[5]] : [a[0], a[1], a[2], a[3], y, a[5] - 1];
        if (Math.min(rest[3] - rest[0], rest[5] - rest[2]) < 2) continue;
        // (only from a little under where it is climbed from: below that two posts carry it)
        const s0 = Math.max(a[1], sy(p.m.y0 - 1.5));
        if (s0 > a[1] + 8) {
          const zs = d[0] !== 0;
          for (const e of [0, 1]) keep.push({ a: zs ? [sk[0], a[1], e ? sk[5] - 0.5 : sk[2], sk[3], s0, e ? sk[5] : sk[2] + 0.5] : [e ? sk[3] - 0.5 : sk[0], a[1], sk[2], e ? sk[3] : sk[0] + 0.5, s0, sk[5]], kind: 'solid', role: 'leg', of, top: y });
          sk[1] = s0;
        }
        keep.push({ a: sk, kind: 'solid', role: 'skin', of, top: y });
      }
      // (rails behind a face's wall would close a pit with it: legs there)
      if (!frame(rest, yb, face && style === 'rail' ? 'trestle' : style, push)) continue;
      p.m.boxes[i] = { a: [a[0], yb, a[2], a[3], y, a[5]], kind: 'solid', role: p.m.boxes[i].role };
      p.m.boxes.push(...keep);
    }
  }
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
  function catches(route, id) {
    // (the deck on to the way out: a slab on pilings, not a wall from the floor)
    const lastMove = route.parts.reduce((k, q, i) => (q.kind === 'move' && q.lane === 0 ? i : k), -1);
    for (const p of route.parts) if (p.kind === 'pad' && (p.role === 'deck' || (route.parts.indexOf(p) > lastMove && p.lane === 0 && ['turn', 'out'].includes(p.role)))) {
      const b = p.m.boxes[0], a = b.a.slice(), y = a[4];
      b.a = [a[0], y - 1, a[2], a[3], y, a[5]];
      const xs = a[3] - a[0] > a[5] - a[2];
      for (let u = (xs ? a[0] : a[2]) + 0.5; u < (xs ? a[3] : a[5]) - 0.5; u += 6) for (const v of xs ? [a[2], a[5] - 0.5] : [a[0], a[3] - 0.5]) p.m.boxes.push({ a: xs ? [sn(u), FLOOR, v, sn(u) + 0.5, y - 1, v + 0.5] : [v, FLOOR, sn(u), v + 0.5, y - 1, sn(u) + 0.5], kind: 'solid', role: 'piling' });
    }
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
    // (a stair: treads half a metre deep on a post at either side every other step, not a wall of risers)
    for (let k = 1, y = pin.m.y0 - 0.5; y > FLOOR + 1e-6; k++, y -= 0.5) {
      const s0 = L.s0 - k * 0.75, s1 = L.s0 - (k - 1) * 0.75, yb = Math.max(FLOOR - 1, y - 0.5);
      m.boxes.push({ a: F.box(s0, s1, -1, 1, yb, y), kind: 'solid', role: 'stair' });
      if (yb > FLOOR && (k & 1)) for (const t of [-1, 0.5]) m.boxes.push({ a: F.box(s0 + 0.25, s1, t, t + 0.5, FLOOR - 1, yb), kind: 'solid', role: 'stair' });
    }
    const B = bbox(route.parts.flatMap((p) => p.m.boxes).concat(m.boxes));
    m.boxes.push({ a: [Math.floor(B[0] - 3), FLOOR - 1, Math.floor(B[2] - 3), Math.ceil(B[3] + 3), FLOOR, Math.ceil(B[5] + 3)], kind: 'solid', role: 'floor' });
    if (id) under(route, UNDER[PLACES[id].frame]);
    out.push({ kind: 'catch', m: m.done({}, { s0: 0, s1: 0, y: FLOOR }, {}), lane: 0, id: 'yard' });
    return out;
  }
  const bbox = (bs) => bs.reduce((a, b) => [Math.min(a[0], b.a[0]), Math.min(a[1], b.a[1]), Math.min(a[2], b.a[2]), Math.max(a[3], b.a[3]), Math.max(a[4], b.a[4]), Math.max(a[5], b.a[5])], [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);

  // ------------------------------------------------------------------ the spec
  // a place's spec for a zone of the graph: its crux the verb the planner assigned, its tags weighted up, the rise of
  // its tier from its way in to its way out
  function spec(id, node, compact) {
    const pl = PLACES[id], pool = PA.HaarGraph ? PA.HaarGraph.POOL[id] : null, inp = (node && node.inputs) || {};
    const crux = inp.crux && inp.crux.length ? inp.crux : pool ? pool.crux.options.slice(0, 1) : ['LJ'];
    const rise = node && node.in && node.out ? Math.min(32, Math.max(22, q4(node.out.y - node.in.y))) : 28;
    const w = Object.assign({}, pl.w);
    for (const v of inp.tags || []) if (!['F', 'Sb', 'Dy', 'Ro'].includes(v)) w[v] = (w[v] || 0) + 2;
    for (const v of crux) if (w[v] === undefined) w[v] = 0.01;
    const s = {
      id, tier: node ? node.tier : 4, place: id, catch: 'floor', climb: pl.climb, high: pl.high, y0: Y0, low: LOW, lowNo: ['F', 'Sb', 'Dy', 'Ro'], rise, up: pl.up,
      // (compact: turned back on itself where the way out is near the way in, else turned once)
      compact: compact ? (node && node.in && node.out && Math.hypot(node.out.x - node.in.x, node.out.z - node.in.z) > 50 ? 'L' : 'U') : false, crux: { type: 'L', options: crux, count: 1 }, difficulty: inp.difficulty || 4, branches: { min: 0, max: 1 }, time: [30, 480],
      grammar: { weights: w, edges: compact ? [3, 5] : [5, 8], turn: compact ? 0 : Math.max(0.3, pl.turn) }, catches: (route) => catches(route, id), derive, kit: (era) => (era === 'G' ? null : kitFor(id)),
    };
    s.canonical = (inputs) => {
      const sig = Gr.SIGNATURE.includes(crux[0]), low = sig && GAPS.includes(crux[0]), hi = sig && !low ? [Object.assign(E(crux[0]), { teach: true })] : [];
      const after = [...hi, { k: 'crux', v: crux[0], band: 'hard' }, ...(['WJ', 'Ba', 'WR'].includes(crux[0]) ? [E('K')] : [])], want = s.rise + s.y0 - s.high;
      for (let g = 0; g < 8 && span(after)[1] < want; g++) { const n = [E('F', 'mid'), E('F'), E('K'), E('C'), E('V')].find((x) => span(after.concat([x]))[0] <= want); if (!n) break; after.push(n); }
      const T = low ? [Object.assign(E(crux[0]), { teach: true })] : [], R = { k: 'rest' }, tail = [{ k: 'climb' }, ...hi, { k: 'commit' }, ...after.slice(hi.length)];
      const ways = [[E('C'), R, ...T, E('H'), E('V')], [...T, R, E('H'), E('H')], [E('V'), R, ...T, E('H')], [...T, R, E('H'), E('V')], [E('C'), R, ...T, E('H'), E('H')], [E('V'), ...T, R, E('H'), E('H')], [...T, R, E('H')]];
      const ci = tail.findIndex((n) => n.k === 'crux');
      if (tail.length > ci + 2) tail.splice(ci + 2, 0, { k: 'rest' });
      const ns = (ways.find((w2) => lowOk(w2.concat(tail), s)) || ways[0]).concat(tail);
      if (s.compact) for (const side of [1, -1]) try { return Zs.fixed(s, inputs, fold(ns.slice(), side, false, s.compact === 'U')); } catch (e) { /* unfolded */ }
      return Zs.fixed(s, inputs, ns);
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
  const lamps = (ctx, R, light) => { for (const t of R.tops) if (t.p.role === 'rest' || t.p.role === 'in') PA.Zones.bracket((o) => ctx.prop(o), t.a, ((t.p.F || t.p.m.F || {}).d || [1, 0]), { s: 1.4, light: light || 'arc', decorHigh: true }); };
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
  // the way on to a target (local [x, z]) from where the route's last move leaves it: straight on where the target is
  // within 2.5 m of that line, else a deck to abreast of it, a quarter turn and the out pad on to it
  const q2 = (v) => Math.round(v * 2) / 2;
  function plan(o, d, w, to, depth) {
    const F = P.frame(o, d), s = F.s(to[0], to[1]), t = F.t(to[0], to[1]), S = Math.max(4, Math.ceil(w));
    if (Math.abs(t) <= 2.5) { const L = q2(2 * s); if (L >= 4.5 && L <= 90) return { steps: [], L, err: Math.abs(t), pts: [o, F.at(L, 0)] }; }
    const p = q2(s - S / 2), deck = p >= 1 ? p : 0, L = q2(Math.max(4.5, 2 * (Math.abs(t) - S / 2)));
    if (p >= -1 && L <= 90 && Math.abs(t) > 2.5) {
      const c = F.at(deck + S / 2, 0), sg = t > 0 ? 1 : -1, end = [c[0] + F.n[0] * sg * (S / 2 + L / 2), c[1] + F.n[1] * sg * (S / 2 + L / 2)];
      return { steps: [...(deck ? [{ pad: deck }] : []), { turn: sg }], L, err: Math.hypot(end[0] - to[0], end[1] - to[1]), pts: [o, c, [c[0] + F.n[0] * sg * (S / 2 + L), c[1] + F.n[1] * sg * (S / 2 + L)]] };
    }
    // (behind or beside: a quarter turn first, and the way on from there)
    if (depth) return null;
    let best = null;
    for (const sg of [1, -1]) {
      const c = F.at(S / 2, 0), nd = [F.n[0] * sg, F.n[1] * sg], o2 = [c[0] + nd[0] * S / 2, c[1] + nd[1] * S / 2], q = plan(o2, nd, 4, to, 1);
      if (q && (!best || q.err < best.err)) best = Object.assign(q, { steps: [{ turn: sg }, ...q.steps], pts: [o, c, ...q.pts] });
    }
    return best;
  }
  function walk(tu, to) {
    const pl = plan(tu.o, tu.d, tu.w, to);
    if (!pl) return null;
    for (const st of pl.steps) if (st.pad ? !tu.pad(st.pad, 3, 'deck') : !tu.turn(st.turn)) return null;
    return [pl.L, 4];
  }
  // where the route stood before its out pad: [o, d, w]
  const pre = (route) => { const p = route.parts.find((q) => q.kind === 'pad' && q.role === 'out'), F = p.m.F, i = route.parts.indexOf(p), b = route.parts.slice(0, i).reverse().find((q) => q.lane === p.lane && q.m && q.m.landing); return [[F.o[0] - F.d[0] * p.len, F.o[1] - F.d[1] * p.len], F.d, b && b.m.landing.w ? b.m.landing.w : 4]; };
  // (the same, a slice at a time: for the region's queue)
  function* makeG(id, node, opts) {
    opts = opts || {};
    const s = spec(id, node, opts.compact), inputs = Object.assign(local(), opts.inputs || {});
    const o = { seed: opts.seed >>> 0, era: opts.era || 'I', canonical: opts.canonical, mutate: opts.mutate, dresser: opts.dresser, strict: opts.strict };
    if (opts.to) { try { return yield* Zs.generate(s, Object.assign({}, inputs, { embed: Object.assign({}, inputs.embed, { outPad: (tu) => walk(tu, opts.to) }) }), o); } catch (e) { /* unaimed */ } }
    return yield* Zs.generate(s, inputs, o);
  }
  function make(id, node, opts) {
    opts = opts || {};
    const s = spec(id, node, opts.compact), inputs = Object.assign(local(), opts.inputs || {});
    const o = { seed: opts.seed >>> 0, era: opts.era || 'I', canonical: opts.canonical, mutate: opts.mutate, dresser: opts.dresser, strict: opts.strict };
    // (on to a target where one is given; where no draw gets there, the place as it ends of itself)
    if (opts.to) try { return Zs.make(s, Object.assign({}, inputs, { embed: Object.assign({}, inputs.embed, { outPad: (tu) => walk(tu, opts.to) }) }), o); } catch (e) { /* unaimed */ }
    return Zs.make(s, inputs, o);
  }
  // a place of another tier that climbs a tier like these, stubbed by the canonical instance of a high place with its
  // crux (one a high place can make deadly, else a long jump)
  const DEADLY = ['H', 'LJ', 'WR', 'WJ', 'Ba', 'F', 'Dy'];
  function stub(node, opts) {
    const v = ((node.inputs && node.inputs.crux) || []).find((x) => DEADLY.includes(x)) || 'LJ', n = Object.assign({}, node, { inputs: Object.assign({}, node.inputs, { crux: [v] }) });
    return place(make('organ', n, Object.assign({ era: 'G', canonical: true }, opts)), node);
  }
  // into the world: turned to the grid axis nearest the way from in to out, and moved so its way in is the node's
  function place(res, node, turn, flip) {
    const a = Math.atan2(node.out.z - node.in.z, node.out.x - node.in.x), k = ((Math.round(a / (Math.PI / 2)) + (turn || 0)) % 4 + 4) % 4;
    const pin = res.inst.ports.in, dy = sy(node.in.y - pin[1]);
    const m = flip ? -1 : 1, rot = (x, z0) => { const z = z0 * m; return k === 0 ? [x, z] : k === 1 ? [-z, x] : k === 2 ? [-x, -z] : [z, -x]; };
    const [px, pz] = rot(pin[0], pin[2]), dx = sn(node.in.x - px), dz = sn(node.in.z - pz);
    const pt = (x, y, z) => { const [u, w] = rot(x, z); return [u + dx, y + dy, w + dz]; };
    const box = (a) => { const p = pt(a[0], a[1], a[2]), q = pt(a[3], a[4], a[5]); return [Math.min(p[0], q[0]), p[1], Math.min(p[2], q[2]), Math.max(p[0], q[0]), q[1], Math.max(p[2], q[2])]; };
    const vec = (v) => { const [u, w] = rot(v[0], v[2]); return [u, v[1], w]; };
    const prop = (p) => { const [x, y, z] = pt(p.x, p.y, p.z), o = Object.assign({}, p, { x, y, z }); if (p.parts) o.parts = p.parts.map((q) => Object.assign({}, q, q.a ? { a: vec(q.a), b: vec(q.b) } : {})); if (o.parts) for (const q of o.parts) if (q.k === 'box' || q.k === 'rock') { const lo = [Math.min(q.a[0], q.b[0]), Math.min(q.a[1], q.b[1]), Math.min(q.a[2], q.b[2])], hi = [Math.max(q.a[0], q.b[0]), Math.max(q.a[1], q.b[1]), Math.max(q.a[2], q.b[2])]; q.a = lo; q.b = hi; } return o; };
    const inst = Object.assign({}, res.inst, { boxes: res.inst.boxes.map((b) => Object.assign({}, b, { a: b.kind === 'thin' ? box(b.a) : box(b.a) })), ports: { in: pt(...res.inst.ports.in), outs: res.inst.ports.outs.map((o) => pt(...o)) } });
    return Object.assign({}, res, { inst, props: res.props.map(prop), paint: res.paint.map((p) => Object.assign({}, p, { box: box(p.box) })), world: { k, m, dx, dy, dz, pt, box, inv: (x, z) => { const u = x - dx, w = z - dz, [a, b] = k === 0 ? [u, w] : k === 1 ? [w, -u] : k === 2 ? [-u, -w] : [-w, u]; return [a, b * m]; } } });
  }

  // ------------------------------------------------------------------ landmarks
  // ------------------------------------------------------------------ landmarks
  // the landmark of an anchor: its kit object, where it is seen from its forks
  // the anchor's kit object (land.js) standing on the ground at (an.x, an.z), lift metres up on a plinth of brick
  function build(an, T, lift) {
    const g = sy(T.height(an.x, an.z) - 1), L = PA.Land.make(Object.assign({}, an, { y: g + lift }), T.era || 'I');
    if (lift > 0) {
      const B = L.solids.filter((q) => q.a[1] <= g + lift + 0.6).reduce((a, q) => [Math.min(a[0], q.a[0]), Math.min(a[1], q.a[2]), Math.max(a[2], q.a[3]), Math.max(a[3], q.a[5])], [1e9, 1e9, -1e9, -1e9]);
      L.plinth = [sn(B[0]), g - 6, sn(B[1]), sn(B[2]), g + lift, sn(B[3])];
      for (const b of PA.Land.split(L.plinth)) L.solids.push({ a: b, m: 'brick', tone: 0 });
    }
    return Object.assign(L, { lift, high: true, y: g, x: an.x, z: an.z });
  }
  // the high tiers' landmarks for a terrain with a graph
  // The high tiers' landmarks, placed together: each may stand anywhere on its zone's ground in sight of its forks,
  // raised on a plinth where the hill is in the way; each in turn takes the spot (and raise) that best keeps every
  // fork it stands at readable (each option seen, 30° and more from the others there, unlike them in shape), the
  // others where they last stood; three times round.
  function landmarks(T) {
    const G = T.graph;
    if (!G || !PA.Land) return [];
    const ans = G.anchors.filter((a) => typeof a.tier === 'number' && a.tier >= 4 && PLACES[a.place]);
    if (!ans.length) return [];
    const fk = new Map(G.forks.map((f) => [f.id, Object.assign({ eye: eyeOf(G, f.node) }, f)]));
    const lk = PA.PLACES && (PA.PLACES.h_crest || PA.PLACES.harbour), FG = PA.Land.fogOf(lk ? lk.look : {}, T.cloud);
    const ang = (e, P) => Math.atan2(P.x - e.x, P.z - e.z), da = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    const C = ans.map((an) => {
      const n = G.nodes[an.zone], out = [[an.x, an.z]];
      if (n && n.in) { const dx = n.out.x - n.in.x, dz = n.out.z - n.in.z, l = Math.hypot(dx, dz) || 1; for (const f of [0.25, 0.5, 0.75, 1, 1.15]) for (const o of [0, 12, -12, 24, -24, 36, -36, 48, -48]) out.push([sn(n.in.x + dx * f - (dz / l) * o), sn(n.in.z + dz * f + (dx / l) * o)]); }
      return out.flatMap(([x, z]) => [0, 10, 20, 30, 40].map((k) => ({ x, z, k })));
    });
    // (each built once where its anchor is and moved: the same object, stood on the ground of each spot)
    const base = ans.map((an) => build(an, T, 0)), H = (x, z) => sy(T.height(x, z) - 1);
    const cache = new Map(), Lof = (i, c) => {
      const key = i + ':' + c.x + ':' + c.z + ':' + c.k;
      if (cache.has(key)) return cache.get(key);
      const B = base[i], dx = sn(c.x - B.x), dz = sn(c.z - B.z), g = H(c.x, c.z), dy = g + c.k - B.y, mv = (a) => [a[0] + dx, a[1] + dy, a[2] + dz, a[3] + dx, a[4] + dy, a[5] + dz];
      const L = Object.assign({}, B, { x: B.x + dx, z: B.z + dz, y: g, top: B.top + dy, lift: c.k, solids: B.solids.flatMap((q) => PA.Land.split(mv(q.a)).map((a) => ({ a, m: q.m, tone: 0 }))), glows: B.glows.map((q) => Object.assign({}, q, { x: q.x + dx, y: q.y + dy, z: q.z + dz })) });
      if (B.kit) L.kit = Object.assign({}, B.kit, { frame: [B.kit.frame[0] + dx, B.kit.frame[1] + dz, B.kit.frame[2] + dy, B.kit.frame[3]] });
      if (c.k > 0) { const F = B.solids.reduce((a, q) => [Math.min(a[0], q.a[0] + dx), Math.min(a[1], q.a[2] + dz), Math.max(a[2], q.a[3] + dx), Math.max(a[3], q.a[5] + dz)], [1e9, 1e9, -1e9, -1e9]); L.plinth = [sn(F[0]), g - 6, sn(F[1]), sn(F[2]), g + c.k, sn(F[3])]; for (const a of PA.Land.split(L.plinth)) L.solids.push({ a, m: 'brick', tone: 0 }); }
      const S = PA.Land.seat(L, (x, z) => T.height(x, z));
      cache.set(key, S);
      return S;
    };
    // (seen: rays to some of the solids of its top half, as the contract's go to all of them)
    const vis = new Map(), exact = new Set(), seen = (i, c, e, id) => {
      const key = i + ':' + c.x + ':' + c.z + ':' + c.k + ':' + id;
      if (!vis.has(key)) { const L = Lof(i, c), mid = (L.y + L.top) / 2, up = L.solids.filter((q) => q.a[4] > mid), P2 = exact.has(i) ? L : { y: L.y, top: L.top, x: L.x, z: L.z, solids: up.filter((q, k) => k % Math.max(1, Math.floor(up.length / 6)) === 0) }; vis.set(key, PA.Land.fogT(FG, e, { x: L.x, y: mid + (L.top - L.y) * 0.25, z: L.z }, true).trans < 0.3 ? 0 : PA.Land.visible(T, e, P2)); }
      return vis.get(key);
    };
    const sils = new Map(), sil = (i, c, f) => { const key = i + ':' + c.x + ':' + c.z + ':' + c.k + ':' + f.id; if (!sils.has(key)) sils.set(key, PA.Land.sil(Lof(i, c), f.eye)); return sils.get(key); };
    const lanes = Object.values(G.nodes).filter((n) => n.place && PLACES[n.place] && n.tier >= 4 && n.in && n.out).map((n) => [Math.min(n.in.x, n.out.x) - 12, n.in.y - 6, Math.min(n.in.z, n.out.z) - 12, Math.max(n.in.x, n.out.x) + 12, n.out.y + 4, Math.max(n.in.z, n.out.z) + 12]);
    const pick = ans.map(() => 0);
    const score = (i, c, full) => {
      let s = 0;
      const L = Lof(i, c);
      for (const id of ans[i].forks || []) {
        const f = fk.get(id);
        if (!f) continue;
        s += seen(i, c, f.eye, id) >= 0.4 ? 10 : seen(i, c, f.eye, id);
        // (seen past the zones, not through them: from 8 m out, the line to it clear of every high zone's corridor)
        const L0 = Lof(i, c), p = [L0.x, (L0.y + L0.top) / 2, L0.z], d0 = Math.hypot(p[0] - f.eye.x, p[2] - f.eye.z) || 1, t0 = Math.min(0.5, 8 / d0), e0 = [f.eye.x + (p[0] - f.eye.x) * t0, f.eye.y + (p[1] - f.eye.y) * t0, f.eye.z + (p[2] - f.eye.z) * t0];
        if (lanes.some((q) => segBox([e0, p], q))) s -= 3;
        if (f.side) continue;
        for (let j = 0; j < ans.length; j++) {
          if (j === i || !(ans[j].forks || []).includes(id)) continue;
          const M = Lof(j, C[j][pick[j]]);
          if (da(ang(f.eye, L), ang(f.eye, M)) < (32 * Math.PI) / 180) continue;
          s += 4;
          if (!full) { s += 6; continue; }
          const a = sil(i, c, f), b = sil(j, C[j][pick[j]], f);
          if (PA.Land.iou(a, b) < 0.5 && PA.Land.axes(a, b) >= 2) s += 6;
        }
      }
      // (and not in line with an option at a fork of the tiers below that it is not one of)
      for (const f of T.forks || []) {
        if (f.opts.includes(L.id) || Math.hypot(L.x - f.x, L.z - f.z) > 110) continue;
        for (const id of f.opts) { const A = (T._lands || []).find((q) => q.id === id); if (A && da(ang(f, L), ang(f, A)) < (12 * Math.PI) / 180) s -= 30; }
      }
      return s - c.k * 0.01 - Math.hypot(c.x - ans[i].x, c.z - ans[i].z) * 0.001;
    };
    const search = (only) => { for (let round = 0, moved = true; round < 5 && moved; round++) {
      moved = false;
      for (let i = 0; i < ans.length; i++) {
        if (only && !only.has(i)) continue;
        // (the shapes drawn only for spots that could still win with them: the rest scored as if they were unlike)
        let best = pick[i], bs = score(i, C[i][best], true);
        const up = C[i].map((c, k) => [score(i, c, false), k]).sort((a, b) => b[0] - a[0]);
        for (const [hi, k] of up) { if (hi <= bs + 1e-9) break; const sc = score(i, C[i][k], true); if (sc > bs + 1e-9) { bs = sc; best = k; } }
        if (best !== pick[i]) moved = true;
        pick[i] = best;
      }
    } };
    search();
    // (and those the sample saw that the whole of them is not seen by, looked at whole and placed again)
    const off = new Set(ans.map((an, i) => i).filter((i) => (ans[i].forks || []).some((id) => fk.get(id) && PA.Land.visible(T, fk.get(id).eye, Lof(i, C[i][pick[i]])) < 0.3)));
    if (off.size) { for (const i of off) exact.add(i); for (const k of [...vis.keys()]) if (off.has(+k.split(':')[0])) vis.delete(k); search(off); }
    // (and the high tiers' work queued for the region, to be done a slice at a time from the start of the run)
    if (!ZonesHigh.off && T.lips) T.zoneJobs = (T.zoneJobs || []).concat([{ key: 'high', prio: 3, iter: () => { const h = T.high || (T.high = new High(T, true)); return h.remote ? (function* () {})() : h.it; }, pack: () => T.high.pack(), install: (v) => (T.high || (T.high = new High(T, true))).install(v) }]);
    return ans.map((an, i) => Lof(i, C[i][pick[i]]));
  }
  const LOOK = 6;
  const eyeOf = (G, id) => { const v = PA.HaarGraph.viewOf(G, id); return { x: v.x, y: v.y + LOOK, z: v.z }; };
  // the forks among them, as Land.check takes them: the Gauge, each zone's way out with two ways on, each side-link
  function forks(T, lands) {
    const G = T.graph, out = [], by = new Map(lands.map((L) => [L.zone, L]));
    for (const f of G.forks) {
      const n = G.nodes[f.node], opts = f.options.filter((o) => by.has(o));
      if (!opts.length || !(n.tier >= 4 || f.node === 'gauge')) continue;
      if (!f.side && opts.length < 2) continue;
      const v = eyeOf(G, f.node);
      out.push({ id: f.id, node: f.node, x: v.x, y: v.y, z: v.z, side: !!f.side, opts: opts.map((o) => by.get(o).id) });
    }
    return out;
  }

  // where a high fork is seen from: a stone lookout LOOK under the eye, with steps up from the way in to it and down
  // the far side to the way on
  function lookout(T, f) {
    const n = T.graph.nodes[f.node], g = f.y - LOOK - 1.62, top = sy(g + LOOK), a = n && n.in && n.out ? Math.atan2(n.out.z - n.in.z, n.out.x - n.in.x) : 0;
    const ax = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)), D = new PA.Ruins.Draft(T, PA.hashStr(f.id), sn(f.x), sn(f.z));
    D.kind = 'lookout';
    const box = (s0, s1, t0, t1, y1) => (ax ? D.put(sn(f.x + s0), sn(f.x + s1), sy(g - 2), y1, sn(f.z + t0), sn(f.z + t1), cell('stone'), false) : D.put(sn(f.x + t0), sn(f.x + t1), sy(g - 2), y1, sn(f.z + s0), sn(f.z + s1), cell('stone'), false));
    box(-2, 2, -2, 2, top);
    for (let k = 1; g + LOOK - k * 0.5 > g; k++) { const y = sy(g + LOOK - k * 0.5); box(2 + (k - 1) * 0.75, 2 + k * 0.75, -1, 1, y); box(-2 - k * 0.75, -2 - (k - 1) * 0.75, -1, 1, y); }
    return D.finish();
  }

  // ------------------------------------------------------------------ the Tower Foot
  // the hub at the top: a paved apron round the tower's plinth, the summit fire, the tended lamp, and the walk from
  // each high zone's way out to it
  function foot(T, TW) {
    const A = T.towerAt || T.summit, S = TW || null, x = S ? S.x : A.x, z = S ? S.z : A.z, y = S ? S.y : A.y;
    const D = new PA.Ruins.Draft(T, PA.hashInt(T.seed, 0xf007), sn(x), sn(z));
    D.kind = 'tower-foot';
    const R = 9 + (S ? S.b1 + 3 : 10);
    let lo = y - 3;
    if (y > T.summit.y + 0.5) for (let u = -R; u <= R; u += 4) for (let v = -R; v <= R; v += 4) lo = Math.min(lo, T.height(x + u, z + v) - 1);
    D.put(sn(x - R), sn(x + R), sy(lo), sy(y - 0.5), sn(z - R), sn(z + R), cell('stone'), false);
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
    // (lazy: the work left to the region's queue, a slice at a time; anything wanted before it is done, done then)
    constructor(T, lazy) {
      this.T = T; this.G = T.graph; this.zones = new Map(); this.sites = new Map(); this.made = new Set();
      this.nodes = Object.values(this.G.nodes).filter((n) => n.place && PLACES[n.place] && n.tier >= 4);
      this.lands = (T.landmarks || []).filter((L) => L.high);
      this.it = this.work();
      if (!lazy) this.run(() => this.prepped);
    }
    run(until) { while (!until()) if (this.it.next().done) break; }
    *work() {
      yield* this.prep();
      yield* this.solveG();
      for (const n of this.nodes) if (!this.zones.has(n.id)) yield* this.zoneG(n);
      this.finished = true;
    }
    *prep() {
      for (const L of this.lands) { for (const R of this.landPiece(L)) this.add(R); yield 'landmark'; }
      const TW = PA.Tower && this.T.summit ? this.tower() : null;
      yield 'tower';
      this.foot = foot(this.T, TW);
      const by = new Map(forks(this.T, this.lands).map((f) => [f.node, f]));
      for (const f of by.values()) { const R = lookout(this.T, f); if (R) this.add(R); }
      for (const R of this.foot.pieces) this.add(R);
      this.prepped = true;
      yield 'foot';
    }
    tower() { return PA.Tower.of(this.T); }
    // (by layer: the landmarks, lookouts and foot; the yards, which cut those; the zones, which no yard cuts; the room over
    // each zone's deck on to its way out, which the next zone's structure does not fill)
    add(R, layer) { if (this.remote) return; R.high = true; R.layer = layer || 0; const b = R.box, key = Math.floor((b.x0 + b.x1) / 2 / SITE) + ',' + Math.floor((b.z0 + b.z1) / 2 / SITE); if (!this.sites.has(key)) this.sites.set(key, [[], [], [], []]); this.sites.get(key)[layer || 0].push(R); }
    landPiece(L) {
      const out = [], D = new PA.Ruins.Draft(this.T, PA.hashStr(L.id), sn(L.x), sn(L.z));
      D.kind = 'landmark';
      if (L.plinth) D.put(L.plinth[0], L.plinth[3], L.plinth[1], L.plinth[4], L.plinth[2], L.plinth[5], cell('brick'), false);
      if (L.kit && PA.KitIron) out.push(...PA.KitIron.drafts((PA.kitOf ? PA.kitOf(L.era) : PA.KitIron).build(L.kit.kind, L.kit.seed, L.kit.P, undefined, 'mark'), this.T, PA.KitIron.frame(...L.kit.frame), L.kit.seed));
      else for (const q of L.solids) D.put(q.a[0], q.a[3], q.a[1], q.a[4], q.a[2], q.a[5], cell(q.m === 'brick' || q.m === 'soot' ? q.m : 'plate'), false);
      const R = D.finish();
      return R ? [R, ...out] : out;
    }
    // the zone of a node, made and placed (once)
    // every high zone drawn a few ways and turned each way it can go, and one of each chosen together: rooms clear of
    // each other's, ways out as near the nodes' as that leaves
    solve() { this.run(() => this.pick); return this.pick; }
    *solveG() {
      if (this.pick) return;
      const Tt = this.T, C = this.nodes.map(() => []), drawn = this.nodes.map(() => 0), self = this;
      const draw = function* (i) {
        const n = self.nodes[i], k = drawn[i]++, z0 = yield* makeG(n.place, n, { seed: PA.hashInt(Tt.seed, 0x41a0 + k), era: 'G', compact: true });
        const [o0, d0, w0] = pre(z0.route);
        for (const turn of [0, 1, -1, 2]) for (const flip of [false, true]) {
          const z = place(z0, n, turn, flip), o = z.inst.ports.outs[0], to = z.world.inv(n.out.x, n.out.z), pl = plan(o0, d0, w0, to), room = room0(z);
          const top = o[1], dk = pl ? pl.pts.slice(1).map((q, j) => { const A = z.world.pt(pl.pts[j][0], 0, pl.pts[j][1]), B = z.world.pt(q[0], 0, q[1]); return [Math.min(A[0], B[0]) - 2.5, top - 1, Math.min(A[2], B[2]) - 2.5, Math.max(A[0], B[0]) + 2.5, top + 3, Math.max(A[2], B[2]) + 2.5]; }) : [];
          C[i].push({ k, turn, flip, to: pl ? to : null, room, decks: dk, miss: pl ? pl.err : 50 + Math.hypot(o[0] - n.out.x, o[2] - n.out.z) });
        }
      };
      for (let i = 0; i < C.length; i++) { yield* draw(i); yield* draw(i); }
      const at = C.map((c) => c.reduce((m, z, k) => (z.miss < c[m].miss ? k : m), 0));
      // (a deck may meet the room of the zone it leads on to, at that one's way in)
      const joint = (i, j) => { const a = this.nodes[i].out, b = this.nodes[j].in; return Math.hypot(a.x - b.x, a.z - b.z) < 15; };
      const hit = (i, z, j, y) => meets(z.room, y.room) || (!joint(i, j) && z.decks.some((d) => meets(d, y.room))) || (!joint(j, i) && y.decks.some((d) => meets(d, z.room)));
      const cost = (i, z) => C.reduce((a, c, j) => a + (j !== i && hit(i, z, j, c[at[j]]) ? 1e5 : 0), z.miss);
      const clash = () => C.flatMap((c, i) => (C.some((d, j) => j !== i && hit(i, c[at[i]], j, d[at[j]])) ? [i] : []));
      const search = function* () { for (let more = 0; more < 5; more++) {
        for (let g = 0; g < 6; g++) {
          let moved = false;
          C.forEach((c, i) => { const k = c.reduce((m, z, k2) => (cost(i, z) < cost(i, c[m]) ? k2 : m), at[i]); if (k !== at[i]) { at[i] = k; moved = true; } });
          // (two still in each other's room: the best of their draws together)
          // (or one short of its way out, with each other: whether another's other draws make room for it)
          C.forEach((c, i) => C.forEach((d, j) => {
            if (j === i || (!hit(i, c[at[i]], j, d[at[j]]) && !(c[at[i]].miss > 3 && c.some((z) => z.miss <= 3 && hit(i, z, j, d[at[j]]))))) return;
            let b = [at[i], at[j]], bc = cost(i, c[at[i]]) + cost(j, d[at[j]]);
            for (let p = 0; p < c.length; p++) { at[i] = p; for (let q = 0; q < d.length; q++) { at[j] = q; const v = cost(i, c[p]) + cost(j, d[q]); if (v < bc) { bc = v; b = [p, q]; moved = true; } } }
            [at[i], at[j]] = b;
          }));
          if (!moved) break;
        }
        // (and those still in another's room drawn again)
        const bad = [...new Set([...clash(), ...C.flatMap((c, i) => (c[at[i]].miss > 3 && drawn[i] < 6 ? [i] : []))])];
        if (!bad.length) break;
        for (const i of bad) yield* draw(i);
      } };
      // (each choice made as it will be, aimed: one that does not get there, or keeps another room, given up)
      for (let v = 0; v < 4; v++) {
        yield* search();
        let all = true;
        for (let i = 0; i < C.length; i++) {
          const z = C[i][at[i]], n = this.nodes[i];
          if (z.made || !z.to) continue;
          const r = place(yield* makeG(n.place, n, { seed: PA.hashInt(Tt.seed, 0x41a0 + z.k), era: 'G', compact: true, to: z.to }), n, z.turn, z.flip), o = r.inst.ports.outs[0];
          z.made = true;
          if (Math.hypot(o[0] - n.out.x, o[2] - n.out.z) > 3) { z.miss = 1e4; all = false; } else { z.room = room0(r); z.decks = decks(r); }
        }
        if (all && !clash().length) break;
      }
      this.pick = new Map(this.nodes.map((n, i) => [n.id, C[i][at[i]]]));
    }
    zone(n) { this.run(() => this.zones.has(n.id)); return this.zones.get(n.id); }
    *zoneG(n) {
      if (this.zones.has(n.id)) return;
      const pk = this.pick.get(n.id), res = place(yield* makeG(n.place, n, { seed: PA.hashInt(this.T.seed, 0x41a0 + pk.k), era: this.T.era || 'I', compact: true, to: pk.to }), n, pk.turn, pk.flip), Tt = this.T, pcs = [];
      res.room = room0(res);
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
      for (const R of Zs.emit(res, Tt, true)) pcs.push(R);
      for (const R of pcs) { R.zone = { id: n.place, era: res.era }; this.add(R, R.kind === 'yard-' + n.place ? 1 : 2); }
      for (const d of res.inst.boxes.filter((b) => ['deck', 'out', 'turn'].includes(b.role)).map((b) => b.a).concat([res.inst.ports.in, ...res.inst.ports.outs].map((q) => [sn(q[0] - 1.5), q[1], sn(q[2] - 1.5), sn(q[0] + 1.5), q[1], sn(q[2] + 1.5)])).map((a) => [a[0], a[4] - 1, a[2], a[3], a[4] + 3, a[5]])) for (let x = Math.floor(d[0] / SITE) * SITE; x < d[3]; x += SITE) for (let z = Math.floor(d[2] / SITE) * SITE; z < d[5]; z += SITE) {
        const x0 = Math.max(x, d[0]), x1 = Math.min(x + SITE, d[3]), z0 = Math.max(z, d[2]), z1 = Math.min(z + SITE, d[5]);
        if (x1 <= x0 || z1 <= z0) continue;
        const D = new PA.Ruins.Draft(Tt, PA.hashInt(Tt.seed, x * 37 + z), sn((x0 + x1) / 2), sn((z0 + z1) / 2));
        D.kind = 'deck-' + n.place;
        D.put(x0, x1, sy(d[1] + 1), sy(d[1] + 3.5), z0, z1, PA.Ruins.AIR, false);
        const R = D.finish();
        if (R) { R.zone = { id: n.place, era: res.era }; this.add(R, 3); }
      }
      res.pieces = pcs.length;
      // (what only the making needed let go: the reservations and the greybox)
      res.grid = null; res.greybox = null; res.greyReport = null;
      this.zones.set(n.id, res);
    }
    // (a site far from every high zone, landmark and the summit has none of their pieces: nothing to wait for)
    far(si, sj) {
      const x = (si + 0.5) * SITE, z = (sj + 0.5) * SITE;
      if (!this.pts) this.pts = [...this.nodes.flatMap((n) => [n.in, n.out]), ...this.lands, ...(this.T.summit ? [this.T.summit] : [])];
      return this.pts.every((p) => Math.hypot(p.x - x, p.z - z) > 170);
    }
    // the zones a site waits for: those whose way in is within 150 m of it
    near(si, sj) { const x = (si + 0.5) * SITE, z = (sj + 0.5) * SITE; return this.nodes.filter((n) => Math.hypot(n.in.x - x, n.in.z - z) < 150); }
    // what at() needs for a site, a slice at a time (the prep and the solve together take seconds: done in one go they
    // freeze the page when the climber first comes within reach of the high places, just over the town)
    *ready(si, sj) {
      if (this.far(si, sj)) return;
      // (being done off the page's thread: waited for, 'wait' saying there is nothing to do here meanwhile)
      while (!this.remote && this.T.remote && this.T.remote.waits) yield 'wait';
      if (this.remote) return;
      while (!this.remote && !this.prepped && !this.it.next().done) yield;
      for (const n of this.near(si, sj)) while (!this.remote && !this.zones.has(n.id) && !this.it.next().done) yield;
    }
    // the ruins of a site: the high zones' pieces there (each zone made when first wanted near it)
    at(si, sj) {
      if (this.far(si, sj)) return [];
      if (this.remote) return [].concat(...(this.sites.get(si + ',' + sj) || []));
      this.run(() => this.prepped);
      for (const n of this.near(si, sj)) if (!this.zones.has(n.id)) this.zone(n);
      return [].concat(...(this.sites.get(si + ',' + sj) || []));
    }
    // what the page needs of the work once it is all done: each site's pieces by layer, and the zones' bounds
    pack() { return { items: [...this.sites].flatMap(([key, ls]) => ls.flatMap((l, layer) => l.map((R) => ({ key, layer, R })))), meta: { boxes: [...this.zones.values()].map((res) => bbox(res.inst.boxes)) } }; }
    // (the work as it was done off the page's thread: its pieces stand, and whatever of the work is still done here, for
    // those that read the routes it chose (the mid tiers), adds none)
    install(v) {
      if (this.finished || this.remote) return;
      this.remote = true; this.boxes = v.meta.boxes; this.sites = new Map();
      for (const { key, layer, R } of v.items) { R.high = true; R.layer = layer; if (!this.sites.has(key)) this.sites.set(key, [[], [], [], []]); this.sites.get(key)[layer].push(R); }
    }
    covers(b) { for (const B of this.boxes || [...this.zones.values()].map((res) => bbox(res.inst.boxes))) { if (b.x0 < B[3] + 3 && B[0] - 3 < b.x1 && b.z0 < B[5] + 3 && B[2] - 3 < b.z1) return true; } return false; }
  }
  // the room a placed zone keeps: its route and what is cut away round it, from its floor to over its top
  // (less the deck and out pad at the top: the joint to the way on, where the next zone's way in is)
  function room0(res) { const B0 = bbox(res.inst.boxes.filter((b) => b.role !== 'floor')), B = bbox(res.inst.boxes.filter((b) => b.role !== 'floor' && b.role !== 'piling' && !(['deck', 'out', 'turn'].includes(b.role) && b.a[4] > B0[4] - 0.01) && !((b.role === 'leg' || b.role === 'skin') && ['out', 'turn'].includes(b.of) && b.top > B0[4] - 0.01))), fl = res.world.pt(0, FLOOR, 0)[1]; return [B[0] - 3, fl, B[2] - 3, B[3] + 3, B[4] + 8, B[5] + 3]; }
  // the deck on to the way out, as it runs over the yards: its slabs and pads at the top, a metre under to three over
  const decks = (res) => { const B0 = bbox(res.inst.boxes.filter((b) => b.role !== 'floor')); return res.inst.boxes.filter((b) => ['deck', 'out', 'turn'].includes(b.role) && b.a[4] > B0[4] - 0.01).map((b) => [b.a[0], b.a[4] - 1, b.a[2], b.a[3], b.a[4] + 3, b.a[5]]); };
  // the lines a lookout's eye sees its fork's landmarks along (from 8 m out, past its own platform and the way in there)
  function sightsOf(T, lands) {
    const by = new Map(lands.map((L) => [L.id, L]));
    return forks(T, lands).flatMap((f) => f.opts.map((id) => by.get(id)).filter(Boolean).map((L) => { const p = [L.x, (L.y + L.top) / 2, L.z], e = [f.x, f.y, f.z], d = Math.hypot(p[0] - e[0], p[2] - e[2]) || 1, t = Math.min(0.5, 8 / d); return [e.map((v, k) => v + (p[k] - v) * t), p]; }));
  }
  // whether the segment [a, b] passes through box q
  function segBox([a, b], q) {
    let t0 = 0, t1 = 1;
    for (let k = 0; k < 3; k++) {
      const d = b[k] - a[k], lo = q[k], hi = q[k + 3];
      if (Math.abs(d) < 1e-9) { if (a[k] < lo || a[k] > hi) return false; continue; }
      let u = (lo - a[k]) / d, v = (hi - a[k]) / d;
      if (u > v) [u, v] = [v, u];
      t0 = Math.max(t0, u); t1 = Math.min(t1, v);
      if (t0 > t1) return false;
    }
    return true;
  }
  const meets = (a, b) => a[0] < b[3] && b[0] < a[3] && a[1] < b[4] && b[1] < a[4] && a[2] < b[5] && b[2] < a[5];
  // the ruins of a TerrainD with a graph get the high zones' pieces, and nothing else where they stand
  const grow = PA.Ruins.prototype.grow, ready = PA.Ruins.prototype.ready;
  PA.Ruins.prototype.ready = function* (si, sj) {
    if (ready) yield* ready.call(this, si, sj);
    const T = this.T;
    if (T.graph && T.lips && !ZonesHigh.off) yield* (T.high || (T.high = new High(T, true))).ready(si, sj);
  };
  PA.Ruins.prototype.grow = function (si, sj) {
    const T = this.T;
    if (!T.graph || !T.lips || ZonesHigh.off) return grow.call(this, si, sj);
    const H = T.high || (T.high = new High(T)), own = H.at(si, sj);
    return own.length ? own.concat(grow.call(this, si, sj).filter((R) => !H.covers(R.box))) : grow.call(this, si, sj);
  };

  const ZonesHigh = { LOOK, room: room0, decks, sightsOf, segBox, meets, PLACES, FLOOR, Y0, LOW, spec, derive, catches, make, place, stub, build, landmarks, forks, foot, High, kitFor, STRUCT, off: false };
  PA.ZonesHigh = ZonesHigh;
})(typeof globalThis !== 'undefined' ? globalThis : this);
