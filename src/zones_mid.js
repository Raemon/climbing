// zones_mid.js — the second and third tiers, the lid and the Gauge (design v4 §8.5): the Allotments, the Rifts, the
// Incline, the Sawmill woods, the Flume, the lid lines over each lane, and the Gauge hub. Each a place spec for zones.js
// over pits: every move that can be missed has a pit under it, five to six metres down, with a ladder back up its
// take-off; the crux has none, and falls the full depth of the cutting. Each place brings its own Iron objects and dress.
// Pure.
(function (root) {
  'use strict';
  const PA = root.PA, P = PA.Prims, Gr = PA.Grammar, Zs = PA.Zones;
  const XZ = 0.5, YL = 0.25, PITCH = P.PITCH, DEEP = 14;
  const sn = (v) => Math.round(v / XZ) * XZ, sy = (v) => Math.round(v / YL) * YL;
  const GAPS = ['H', 'LJ', 'WR', 'WJ', 'Ba'];

  // ------------------------------------------------------------------ catches
  // The cutting's floor, a heightfield on a 1 m grid DEPTH under the route's tops: under each cell the lowest of every
  // top's depth less, plus SLOPE for each metre away from it, so the floor never steps more than a stair's rise between
  // cells and stands well out of a kick's reach of every top. A miss is a fall onto it and a climb back up rungs: on the
  // face each move takes off from, and halfway along the side of every other top. Across it under each crux, a gully:
  // nothing under the crux but the cutting's depth. The tops from a move that teaches to its crux have no rungs, so the
  // way to the crux is by the move that teaches it.
  const DEPTH = 6, SLOPE = 0.5, CELL = 1;
  function floor(spec, route, r) {
    const D = spec.depth || DEPTH, cx = new Set(route.crux), lethal = spec.crux.type === 'L', F0 = P.frame([0, 0], [1, 0]), m = new P.Move('floor', 'easy', {}, F0, { y: 0, base: -1 });
    const parts = route.parts.filter((p) => p.kind === 'move' || p.kind === 'pad'), tops = parts.flatMap((p) => p.m.boxes.filter((b) => b.kind === 'solid').map((b) => ({ b, p })));
    // (the parts from each move that teaches to its crux, on the main line)
    const sealed = new Set();
    for (const t of parts.filter((p) => p.teach)) for (let i = parts.indexOf(t) + 1; i < parts.length; i++) {
      const q = parts[i];
      if (q.lane !== t.lane) continue;
      sealed.add(q);
      if (q.role === 'commit' || q.role === 'part' || cx.has(q)) break;
    }
    for (const q of parts) if (q.role === 'commit') sealed.add(q);
    // (a lethal crux over a gully: nothing under it, from its take-off to well past its landing; a punishing one over a
    // moat the gap's width across and 5.25 m under the floor, the way out of it up the take-off)
    const band = (p, s0, s1) => { const a = p.F.at(s0, 0), b = p.F.at(s1, 0); return p.F.d[0] ? { ax: 0, lo: Math.min(a[0], b[0]), hi: Math.max(a[0], b[0]), p } : { ax: 1, lo: Math.min(a[1], b[1]), hi: Math.max(a[1], b[1]), p }; };
    const gullies = lethal ? route.crux.map((p) => band(p, -0.01, p.m.landing.s1 + 6)) : [];
    // (past a punishing crux nothing has rungs: a miss there, or of it, is a walk back to the rungs before it)
    if (!lethal) for (const c of route.crux) for (const q of parts) if (q.lane === c.lane && parts.indexOf(q) > parts.indexOf(c)) sealed.add(q);
    // (a wall-jump's fins stand 5.25 m over its take-off, out of a kick's reach and of its lookalike's)
    for (const p of parts) if (p.v === 'WJ') for (const b of p.m.boxes) if (b.role === 'wall') b.a[4] = Math.max(b.a[4], sy(p.y0 + 5.25));
    // (the Incline's second crux: the bar along the trestle with a bay gone from its middle, thrown across)
    for (const i of spec.dyno || []) {
      const p = route.crux[i], bar = p && p.m.boxes.find((b) => b.role === 'bar');
      if (!bar) continue;
      const F = p.F, len = p.m.landing.s0, g = sn(r.range(2.25, 2.5)), y0 = bar.a[1], y1 = bar.a[4], k = p.m.boxes.indexOf(bar);
      p.m.boxes.splice(k, 1, { a: F.box(-1, len / 2 - g / 2, -0.03, 0.03, y0, y1), kind: 'thin', role: 'bar' }, { a: F.box(len / 2 + g / 2, len + 1.5, -0.03, 0.03, y0, y1), kind: 'thin', role: 'bar' });
      p.v = 'Dy';
    }
    let X0 = 1e9, Z0 = 1e9, X1 = -1e9, Z1 = -1e9;
    for (const { b } of tops) { X0 = Math.min(X0, b.a[0]); Z0 = Math.min(Z0, b.a[2]); X1 = Math.max(X1, b.a[3]); Z1 = Math.max(Z1, b.a[5]); }
    X0 = Math.floor(X0 - 3); Z0 = Math.floor(Z0 - 3); X1 = Math.ceil(X1 + 3); Z1 = Math.ceil(Z1 + 3);
    const nx = (X1 - X0) / CELL, nz = (Z1 - Z0) / CELL, f = new Float64Array(nx * nz).fill(Infinity);
    for (const { b } of tops) {
      const y = b.a[4] - D, i0 = Math.max(0, Math.floor((b.a[0] - X0 - 12) / CELL)), i1 = Math.min(nx - 1, Math.ceil((b.a[3] - X0 + 12) / CELL)), k0 = Math.max(0, Math.floor((b.a[2] - Z0 - 12) / CELL)), k1 = Math.min(nz - 1, Math.ceil((b.a[5] - Z0 + 12) / CELL));
      for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
        const x = X0 + (i + 0.5) * CELL, z = Z0 + (k + 0.5) * CELL, d = Math.hypot(Math.max(0, b.a[0] - x, x - b.a[3]), Math.max(0, b.a[2] - z, z - b.a[5])), v = y + SLOPE * d;
        if (v < f[k * nx + i]) f[k * nx + i] = v;
      }
    }
    // (a cell open where any of it is over a gully or a moat)
    const open = (x, z) => gullies.some((g) => { const v = g.ax ? z : x; return v + CELL / 2 > g.lo + 1e-6 && v - CELL / 2 < g.hi - 1e-6; });
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx;) {
      const q = k * nx + i, x = X0 + i * CELL, z = Z0 + k * CELL, y = Math.floor(f[q] / YL) * YL;
      if (!isFinite(f[q]) || open(x + CELL / 2, z + CELL / 2)) { i++; continue; }
      let e = i + 1;
      while (e < nx && Math.floor(f[k * nx + e] / YL) * YL === y && !open(X0 + (e + 0.5) * CELL, z + CELL / 2)) e++;
      m.boxes.push({ a: [x, y - 1, z, X0 + e * CELL, y, z + CELL], kind: 'solid', role: 'floor', noLedge: true });
      i = e;
    }
    // (the floor under a box: the lowest cell under it)
    const under = (a) => { let lo = Infinity; for (let k = Math.max(0, Math.floor((a[2] - Z0) / CELL)); k <= Math.min(nz - 1, Math.floor((a[5] - Z0 - 1e-6) / CELL)); k++) for (let i = Math.max(0, Math.floor((a[0] - X0) / CELL)); i <= Math.min(nx - 1, Math.floor((a[3] - X0 - 1e-6) / CELL)); i++) lo = Math.min(lo, Math.floor(f[k * nx + i] / YL) * YL); return lo; };
    for (const { b } of tops) { const u = under(b.a); if (isFinite(u)) b.a[1] = Math.max(b.a[1], u - 1); }
    // (rungs up a face from the floor to a top, the way out of the cutting it is)
    const ladder = (Fr, y) => {
      const foot = Fr.box(-0.75, -0.25, -0.25, 0.25, 0, 0), fy = under(foot);
      if (!isFinite(fy) || y - fy < 2.75 || open(foot[0], foot[2]) || open(foot[3], foot[5])) return false;
      for (let h = y - PITCH; h >= fy + 0.6; h -= PITCH) m.boxes.push({ a: Fr.box(-0.07, 0, -0.3, 0.3, sy(h) - 0.05, sy(h)), kind: 'thin', role: 'rung' });
      m.exits.push({ kind: 'ladder', a: Fr.box(-0.5, 0, -0.5, 0.5, fy, y), mark: 'lamp' });
      return true;
    };
    for (const p of parts) {
      if (cx.has(p) || sealed.has(p)) continue;
      const L = p.m.landing, F = p.F || p.m.F;
      if (p.kind === 'move' && GAPS.includes(p.v)) ladder(P.frame(F.at(0, 0), [-F.d[0], -F.d[1]]), p.y0);
      if (L.s1 - L.s0 >= 2 && !p.teach) for (const k of [1, -1]) if (ladder(P.frame(F.at((L.s0 + L.s1) / 2, (L.t || 0) + k * (L.w || 2) / 2), [-k * F.n[0], -k * F.n[1]]), L.y)) break;
    }
    // (every stretch of floor with a way up off it: where one has none, rungs up the face of a top beside it)
    const own = new Int32Array(nx * nz).fill(-1), comp = new Int32Array(nx * nz).fill(-1), at = (x, z) => { const i = Math.floor((x - X0) / CELL), k = Math.floor((z - Z0) / CELL); return i >= 0 && k >= 0 && i < nx && k < nz ? k * nx + i : -1; };
    tops.forEach(({ b }, n) => { for (let k = Math.max(0, Math.ceil((b.a[2] - Z0) / CELL - 0.5)); k < nz && Z0 + (k + 0.5) * CELL < b.a[5]; k++) for (let i = Math.max(0, Math.ceil((b.a[0] - X0) / CELL - 0.5)); i < nx && X0 + (i + 0.5) * CELL < b.a[3]; i++) own[k * nx + i] = n; });
    const lv = (q) => Math.floor(f[q] / YL) * YL, free = (q) => own[q] < 0 && isFinite(f[q]) && !open(X0 + ((q % nx) + 0.5) * CELL, Z0 + (Math.floor(q / nx) + 0.5) * CELL);
    let nc = 0;
    for (let q0 = 0; q0 < nx * nz; q0++) {
      if (!free(q0) || comp[q0] >= 0) continue;
      const cells = [q0];
      comp[q0] = nc;
      for (let j = 0; j < cells.length; j++) { const q = cells[j], i = q % nx; for (const o of [i + 1 < nx ? q + 1 : -1, i > 0 ? q - 1 : -1, q + nx < nx * nz ? q + nx : -1, q - nx]) if (o >= 0 && free(o) && comp[o] < 0 && Math.abs(lv(o) - lv(q)) <= 0.5) { comp[o] = nc; cells.push(o); } }
      const up = m.exits.some((x) => { const q = at((x.a[0] + x.a[3]) / 2, (x.a[2] + x.a[5]) / 2); return cells.some((c) => Math.abs((c % nx) - (q % nx)) + Math.abs(Math.floor(c / nx) - Math.floor(q / nx)) <= 1); });
      if (!up) for (const q of cells) {
        const i = q % nx, k = Math.floor(q / nx);
        const hit = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([di, dk]) => { const o = (k + dk) * nx + i + di; const t = own[o] >= 0 && tops[own[o]]; return t && !cx.has(t.p) && !sealed.has(t.p) && !t.p.teach && t.b.role !== 'wall'; });
        if (!hit) continue;
        const t = tops[own[(k + hit[1]) * nx + i + hit[0]]], b = t.b, x = X0 + (i + 0.5) * CELL, z = Z0 + (k + 0.5) * CELL;
        const o = hit[0] ? [hit[0] > 0 ? b.a[0] : b.a[3], z] : [x, hit[1] > 0 ? b.a[2] : b.a[5]];
        if (ladder(P.frame([sn(o[0]), sn(o[1])].map((v, j) => (j === 0 ? (hit[0] ? o[0] : v) : (hit[1] ? o[1] : v))), hit), b.a[4])) break;
      }
      nc++;
    }
    return [{ kind: 'exit', m: m.done({}, { s0: 0, s1: 0, y: 0 }, {}), lane: 0, id: 'floor' }];
  }

  // ------------------------------------------------------------------ places
  const E = (v, band) => ({ k: 'e', v, band: band || 'easy' });
  const X = (v) => ({ k: 'crux', v, band: 'hard' });
  function spec(id, o) {
    const s = Object.assign({ id, tier: 2, catch: 'floor', branches: { min: 0, max: 1 }, difficulty: 3, time: [30, 300], rest: { min: [4, 4] } }, o);
    s.catches = (route, r) => floor(s, route, r);
    s._canon = o.canon;
    s.canonical = (inputs) => Zs.fixed(s, inputs, o.canon(s.crux.options[0]));
    return s;
  }
  const R = { k: 'rest' }, CM = { k: 'commit' }, T = (v) => ({ k: 'e', v, band: 'easy', teach: true });
  const SIGN = ['WR', 'WJ', 'Dy', 'Lo', 'Ro', 'Sb', 'Sw'];
  // a canonical instance's crux: its teach where the verb needs one, the commit patch, the crux, a face up after it
  const XS = (v, up) => (SIGN.includes(v) ? [T(v)] : []).concat([CM, X(v), E(up || 'C')]);
  const PLACES = {
    // M5 the Allotments: sheds and cold frames to vault and catch, plot walls with culverts, a retaining wall to kick;
    // the line splits through the plots or along the reservoir wall. Crux: a long jump off the water-tower's tank, or a
    // hop between the last two shed roofs, over the reservoir's spillway.
    gardens: spec('gardens', { crux: { type: 'L', options: ['LJ', 'H'], count: 1 }, grammar: { weights: { V: 4, H: 3, C: 3, Cr: 1.5, K: 1, LJ: 1 }, edges: [7, 10], split: 0.6, turn: 0.15 },
      canon: (v) => [E('V'), E('H'), E('C'), R, E('Cr'), E('H'), E('V'), E('H')].concat(XS(v), [E('H')]) }),
    // M6 the Rifts (the Mine's way over the top, and its canonical instance): fissures to wall-jump, gullies to run along,
    // benches to catch and kick, ore wagons to hop. Crux: a wall-run high over a gully, or a wall-jump up a fissure.
    rifts: spec('rifts', { crux: { type: 'L', options: ['WR', 'WJ'], count: 1 }, grammar: { weights: { H: 3, C: 3, K: 2, LJ: 2, V: 1 }, edges: [6, 9], split: 0.5, turn: 0.2 },
      canon: (v) => [E('H'), E('C'), E('LJ'), R, E('K'), E('H')].concat(XS(v, 'K'), [E('H')]) }),
    // M7 the Incline, up the fall line under the cable: wagons to vault and catch, the trestle's bars over the cutting;
    // two cruxes: hand over hand along the trestle over the first gully, then a throw across the bay that fell out of
    // the second, taught on a short pitch before it.
    incline: spec('incline', { tier: 2, crux: { type: 'L', options: ['Ba', 'Dy'], count: 2 }, dyno: [1], grammar: { weights: { V: 3, C: 3, H: 2, Ba: 1.5, K: 1 }, edges: [11, 14], split: 0.35, turn: 0 },
      zone: (c, NT) => { const n = c.budget, a = Math.max(2, Math.round(n * 0.25)), b = Math.max(3, Math.round(n * 0.45)); c.low = true; c.no.push('Ba'); return [NT('Seg', { n: a }), NT('Rest'), { k: 'commit' }, { k: 'crux', v: 'Ba', band: 'hard' }, NT('Edge', { up: true, narrow: true }), NT('Seg', { n: b }), NT('Rest'), NT('Seg', { n: Math.max(1, n - a - b - 2) }), NT('Edge', { v: 'Dy', band: 'easy', teach: true }), { k: 'commit' }, { k: 'crux', v: 'Ba', band: 'hard' }, NT('Edge', { up: true, narrow: true }), NT('Seg', { n: 1 })]; },
      canon: () => [E('V'), E('C'), E('H'), R, CM, X('Ba'), E('C'), E('V'), E('H'), R, E('C'), E('H'), T('Dy'), CM, X('Ba'), E('C'), E('H')] }),
    // M8 the Sawmill woods: limbs grown to the line (bars), crotches to rest in, root caves to crawl, sawpits; the line
    // splits through the canopy or along the log flume. Crux: hand over hand along the flume's trestle over the gully, or
    // a throw across the gap where its boards have gone.
    woods: spec('woods', { tier: 3, crux: { type: 'L', options: ['Ba', 'Dy'], count: 1 }, dynoIf: 'Dy', grammar: { weights: { Ba: 3, C: 2, H: 2, Cr: 1, LJ: 1, V: 1 }, edges: [6, 9], split: 0.55, turn: 0.2 },
      canon: (v) => [E('C'), E('Ba'), E('H'), R, E('Cr'), E('C'), E('H')].concat(v === 'Dy' ? [T('Dy'), CM, X('Ba'), E('C')] : XS('Ba')) }),
    // M9 the Flume: stumps to hop, log piles to catch and kick, sledges to vault, a fire to rest by, the flume on its
    // trestles beside the line. Crux: a wall-run along the flume's side over the gully, or a long jump across it.
    chute: spec('chute', { tier: 3, crux: { type: 'L', options: ['WR', 'LJ'], count: 1 }, grammar: { weights: { H: 4, C: 2, K: 2, V: 2, LJ: 1 }, edges: [7, 10], split: 0.3, turn: 0.1 },
      canon: (v) => [E('H'), E('H'), E('C'), R, E('V'), E('H'), E('K')].concat(XS(v), [E('H')]) }),
    // the lid lines: up through the cloud, blind; short hops and low steps, every miss caught three metres down, the
    // crux a hop over a moat whose way out is back up its take-off. Nothing kills (G7).
    lid: spec('lid', { tier: 3, crux: { type: 'P', options: ['H', 'LJ'], count: 1 }, branches: { min: 0, max: 0 }, grammar: { weights: { H: 4, C: 2, V: 2 }, edges: [5, 7], split: 0, turn: 0.25 },
      canon: (v) => [E('H'), E('C'), R, E('H'), E('V'), CM, X(v), E('C')] }),
  };
  // a place with its crux verbs as the graph assigned them
  function withCrux(sp, verbs) {
    if (!verbs || !verbs.length) return sp;
    const o = Object.create(sp);
    o.crux = Object.assign({}, sp.crux, { options: sp.crux.count > 1 ? sp.crux.options : verbs });
    if (sp.dynoIf) o.dyno = verbs.includes(sp.dynoIf) ? [0] : [];
    o.canonical = (inputs) => Zs.fixed(o, inputs, sp._canon(verbs[0]));
    return o;
  }

  PA.ZonesMid = { PLACES, floor, spec, withCrux };
})(typeof globalThis !== 'undefined' ? globalThis : this);
