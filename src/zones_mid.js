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
    // (between two cruxes in a row, no rungs on the later half: the way from one to the next is along the line, never
    // a walk across the floor to the second, so the two stay a full stretch apart)
    if (spec.crux.count > 1 && route.crux.length > 1) {
      const [c1, c2] = route.crux, F = c1.F, s1 = F.s(...c1.F.at(c1.m.landing.s1, 0)), s2 = F.s(...c2.F.at(0, 0));
      for (const q of parts) { const b = q.m.boxes[0].a, sq = F.s((b[0] + b[3]) / 2, (b[2] + b[5]) / 2); if (sq > s1 + 0.4 * (s2 - s1) && sq < s2 + 1) sealed.add(q); }
    }
    // (a lethal crux over a gully: nothing under it, from its take-off to well past its landing; a punishing one over a
    // moat the gap's width across and 5.25 m under the floor, the way out of it up the take-off)
    const band = (p, s0, s1) => { const a = p.F.at(s0, 0), b = p.F.at(s1, 0); return p.F.d[0] ? { ax: 0, lo: Math.min(a[0], b[0]), hi: Math.max(a[0], b[0]), p } : { ax: 1, lo: Math.min(a[1], b[1]), hi: Math.max(a[1], b[1]), p }; };
    const gullies = lethal ? route.crux.map((p) => band(p, -0.01, p.m.landing.s1 + 6)) : [];
    // (past a punishing crux nothing has rungs: a miss there, or of it, is a walk back to the rungs before it)
    if (!lethal) for (const c of route.crux) for (const q of parts) if (q.lane === c.lane && parts.indexOf(q) > parts.indexOf(c)) sealed.add(q);
    // (a wall-jump's fins stand 5.25 m over its take-off, out of a kick's reach and of its lookalike's)
    for (const p of parts) if (p.v === 'WJ') for (const b of p.m.boxes) if (b.role === 'wall') b.a[4] = Math.max(b.a[4], sy(p.y0 + 7.25));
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
      const y = b.a[4] - D;
      for (let k = 0; k < nz; k++) {
        const z = Z0 + (k + 0.5) * CELL, dz = Math.max(0, b.a[2] - z, z - b.a[5]), dz2 = dz * dz, row = k * nx;
        for (let i = 0; i < nx; i++) { const x = X0 + (i + 0.5) * CELL, dx = Math.max(0, b.a[0] - x, x - b.a[3]), v = y + SLOPE * Math.sqrt(dx * dx + dz2); if (v < f[row + i]) f[row + i] = v; }
      }
    }
    // (a cell open where any of it is over a gully or a moat)
    const open = (x, z) => gullies.some((g) => { const v = g.ax ? z : x; return v + CELL / 2 > g.lo + 1e-6 && v - CELL / 2 < g.hi - 1e-6; });
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx;) {
      const q = k * nx + i, x = X0 + i * CELL, z = Z0 + k * CELL, y = Math.floor(f[q] / YL) * YL;
      if (!isFinite(f[q]) || open(x + CELL / 2, z + CELL / 2)) { i++; continue; }
      let e = i + 1;
      while (e < nx && Math.floor(f[k * nx + e] / YL) * YL === y && !open(X0 + (e + 0.5) * CELL, z + CELL / 2)) e++;
      m.boxes.push({ a: [x, y - 1, z, X0 + e * CELL, y, z + CELL], kind: 'solid', role: 'floor', noLedge: true, v: LOOK[spec.id] ? cel(LOOK[spec.id].floor) : undefined });
      i = e;
    }
    // (the floor under a box: the lowest cell under it)
    const under = (a) => { let lo = Infinity; for (let k = Math.max(0, Math.floor((a[2] - Z0) / CELL)); k <= Math.min(nz - 1, Math.floor((a[5] - Z0 - 1e-6) / CELL)); k++) for (let i = Math.max(0, Math.floor((a[0] - X0) / CELL)); i <= Math.min(nx - 1, Math.floor((a[3] - X0 - 1e-6) / CELL)); i++) lo = Math.min(lo, Math.floor(f[k * nx + i] / YL) * YL); return lo; };
    for (const { b } of tops) { const u = under(b.a); if (isFinite(u)) b.a[1] = Math.max(b.a[1], u - 1); }
    // (rungs up a face from the floor to a top, the way out of the cutting it is)
    const ladder = (Fr, y) => {
      const foot = Fr.box(-0.75, -0.25, -0.25, 0.25, 0, 0), fy = under(foot);
      if (!isFinite(fy) || y - fy < 2.75 || open(foot[0], foot[2]) || open(foot[3], foot[5])) return false;
      for (let h = y - PITCH; h >= fy + 0.6; h -= PITCH) m.boxes.push({ a: Fr.box(-P.RUNG[1], -P.RUNG[0], -0.3, 0.3, sy(h) - 0.05, sy(h)), kind: 'thin', role: 'rung' });
      m.exits.push({ kind: 'ladder', a: Fr.box(-0.5, 0, -0.5, 0.5, fy, y), mark: 'lamp' });
      return true;
    };
    for (const p of parts) {
      if (cx.has(p) || sealed.has(p)) continue;
      const L = p.m.landing, F = p.F || p.m.F;
      if (p.kind === 'move' && GAPS.includes(p.v)) ladder(P.frame(F.at(0, 0), [-F.d[0], -F.d[1]]), p.y0);
      if (L.s1 - L.s0 >= 2 && !p.teach && p.role !== 'flight') for (const k of [1, -1]) if (ladder(P.frame(F.at((L.s0 + L.s1) / 2, (L.t || 0) + k * (L.w || 2) / 2), [-k * F.n[0], -k * F.n[1]]), L.y)) break;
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
    return [{ kind: 'exit', m: m.done({}, { s0: 0, s1: 0, y: 0 }, {}), lane: 0, id: 'floor', gullies }];
  }

  // ------------------------------------------------------------------ the Iron era: what each place is made of
  // Every move's top in the place's own materials (a shed, a wagon, a log pile), the floor of the cutting in turf or
  // stone, and round the line the place's works, built through the mask (nothing in a move's volumes): the landmark
  // object, and what tells its story. Materials as kit_iron names them; turf and stone as cells of their own.
  const KI = () => PA.KitIron, cel = (n) => (n === 'turf' ? PA.cell('turf', 1) : n === 'moss' ? PA.cell('turf', 4) : n === 'stone' ? PA.Ruins.STONE + 1 : n === 'dark' ? PA.Ruins.STONE + 6 : KI().cellOf(n));
  const LOOK = {
    gardens: { floor: 'turf', H: ['brick', 'turf'], LJ: ['brick', 'turf'], V: ['lime', 'glass'], C: ['brick', 'slate'], K: ['stone', 'turf'], Cr: ['brick', 'turf'], pad: ['stone', 'turf'], crux: ['plate', 'oxide'] },
    rifts: { floor: 'dark', H: ['rust', 'black'], LJ: ['stone', 'stone'], V: ['rust', 'black'], C: ['stone', 'stone'], K: ['stone', 'stone'], WR: ['stone', 'stone'], WJ: ['stone', 'stone'], pad: ['stone', 'dark'], crux: ['stone', 'dark'] },
    incline: { floor: 'dark', H: ['stone', 'dark'], V: ['oxide', 'rust'], C: ['oxide', 'black'], K: ['brick', 'soot'], Ba: ['stone', 'stone'], Dy: ['brick', 'soot'], pad: ['stone', 'stone'], crux: ['iron', 'iron'] },
    woods: { floor: 'moss', H: ['rust', 'moss'], LJ: ['rust', 'moss'], V: ['rust', 'rust'], C: ['rust', 'moss'], Ba: ['rust', 'moss'], Dy: ['rust', 'moss'], Cr: ['stone', 'moss'], pad: ['stone', 'moss'], crux: ['rust', 'iron'] },
    chute: { floor: 'stone', H: ['rust', 'moss'], LJ: ['rust', 'rust'], V: ['iron', 'rust'], C: ['rust', 'rust'], K: ['rust', 'moss'], WR: ['stone', 'stone'], pad: ['stone', 'turf'], crux: ['plate', 'oxide'] },
    lid: { floor: 'dark', H: ['stone', 'stone'], LJ: ['stone', 'stone'], V: ['iron', 'black'], C: ['stone', 'stone'], pad: ['stone', 'stone'], crux: ['stone', 'stone'] },
  };
  // the dresser's view of a route: its bounds, the floor's height under a point, and where along the line a point is
  function site(route) {
    const fl = route.parts.find((p) => p.id === 'floor'), floors = fl ? fl.m.boxes.filter((b) => b.role === 'floor') : [], tops = route.parts.filter((p) => p.kind === 'move' || p.kind === 'pad');
    let X0 = 1e9, Z0 = 1e9, X1 = -1e9, Z1 = -1e9;
    for (const b of floors) { X0 = Math.min(X0, b.a[0]); Z0 = Math.min(Z0, b.a[2]); X1 = Math.max(X1, b.a[3]); Z1 = Math.max(Z1, b.a[5]); }
    const fy = (x, z) => { let y = -Infinity; for (const b of floors) if (x >= b.a[0] && x < b.a[3] && z >= b.a[2] && z < b.a[5]) y = Math.max(y, b.a[4]); return y; };
    const solid = (x, z, y, m) => tops.some((p) => p.m.boxes.some((b) => b.kind === 'solid' && x > b.a[0] - m && x < b.a[3] + m && z > b.a[2] - m && z < b.a[5] + m && b.a[4] > y));
    return { X0, Z0, X1, Z1, fy, solid, tops };
  }
  // a spot for the works beside the cutting, 7 m or more off its floor (out of every move's reach from it), at the
  // height of the floor nearest it; its own footings go down 6 m
  function spot(S, x, z, r) {
    const xs = S.Z1 - S.Z0 < S.X1 - S.X0, side = r.next() < 0.5 ? 1 : -1, off = r.range(7.5, 12);
    const px = sn(xs ? x : side > 0 ? S.X1 + off : S.X0 - off), pz = sn(xs ? (side > 0 ? S.Z1 + off : S.Z0 - off) : z);
    let best = -Infinity, bd = 1e9;
    for (let d = 0; d < 40 && !isFinite(best); d += 1) for (const [u, v] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const y = S.fy(xs ? px + u * d : (side > 0 ? S.X1 - 0.5 : S.X0 + 0.5), xs ? (side > 0 ? S.Z1 - 0.5 : S.Z0 + 0.5) : pz + v * d); if (isFinite(y) && d < bd) { best = y; bd = d; } }
    return isFinite(best) ? [px, best, pz] : null;
  }
  // the works: each a list of [x0, y0, z0, x1, y1, z1, material] from a spot, and props
  const WORKS = {
    // the water tower: four iron legs, braced, and a riveted tank on them
    tower(c, h) { const o = []; for (const [u, v] of [[-2, -2], [1.5, -2], [-2, 1.5], [1.5, 1.5]]) o.push([u, 0, v, u + 0.5, h, v + 0.5, 'iron']); for (const y of [h - 1.5]) o.push([-2, y, -2, 2, y + 0.25, -1.5, 'iron'], [-2, y, 1.5, 2, y + 0.25, 2, 'iron']); o.push([-2.5, h, -2.5, 2.5, h + 0.5, 2.5, 'black'], [-2.5, h + 0.5, -2.5, 2.5, h + 4, 2.5, 'oxide'], [-1, h + 4, -1, 1, h + 4.5, 1, 'black']); return o; },
    // a pit headgear: two lattice legs, the back stay, and the sheave deck on top
    headgear(c, h) { const o = [[-3, 0, -0.5, -2.5, h, 0, 'yellow'], [2.5, 0, -0.5, 3, h, 0, 'yellow'], [-3, h, -1, 3, h + 0.75, 1, 'yellow'], [-1, h + 0.75, -0.25, 1, h + 3, 0.25, 'black']]; o.push([-0.5, 0, 3, 0.5, h * 0.6, 3.5, 'yellow'], [-3.5, 0, -2.5, 3.5, 6, -1, 'brick']); return o; },
    // a winding house with its chimney
    winding(c, h) { return [[-4, 0, -3, 4, 6, 3, 'brick'], [-4.5, 6, -3.5, 4.5, 6.5, 3.5, 'slate'], [5, 0, -1, 7, h, 1, 'brick'], [4.75, h, -1.25, 7.25, h + 1, 1.25, 'soot']]; },
    // the sawmill: a shed with a sawtooth roof and the tall chimney over the trees
    mill(c, h) { const o = [[-5, 0, -3, 5, 6, 3, 'brick'], [6, 0, -1, 8, h, 1, 'brick'], [5.75, h, -1.25, 8.25, h + 1, 1.25, 'soot']]; for (let u = -5; u < 5; u += 2.5) o.push([u, 6, -3, u + 2.5, 6.5, 3, 'slate'], [u + 1.75, 6.5, -3, u + 2.5, 7.5, 3, 'glass']); return o; },
    // the gauge: a basalt column with notches and a painted staff
    // (its notches are dark bands in the stone and its staff is painted on, flush: nothing to climb it by)
    gauge(c, h) { const o = []; for (let y = 0; y < h; y += 0.5) o.push([-1, y, -1, 1, y + 0.5, 1, Math.round(y * 2) % 3 === 0 ? 'soot' : 'dark']); for (let y = 0; y < h; y += 0.5) o.push([1, y, -0.5, 1.5, y + 0.5, 0.5, Math.round(y * 2) % 2 ? 'pale' : 'oxblood']); return o; },
  };
  // ------------------------------------------------------------------ the route as the place's own works
  // Each top and face is a part of the thing it stands for: its boxes painted course by course (the route's boxes, the
  // cells' material only), body cells round it where the mask leaves room, and what is only to be seen as bits.
  const TONE = { timber: ['brick', 7], plank: ['brick', 3], gravel: ['lime', 5], pale: ['lime', 2], sand: ['lime', 3], buff: ['lime', 4], ash: ['iron', 6], shale: ['iron', 4], moss2: ['turf', 2] };
  const cel2 = (n) => (TONE[n] ? PA.cell(...TONE[n]) : /^s\d$/.test(n) ? PA.Ruins.STONE + +n[1] : cel(n));
  function skin(sl, c) {
    const g = new PA.RNG(c.seed), o = { cells: [], paint: [], props: [] }, E = new Map(), F = sl.F;
    const ent = (a) => { if (!E.has(a)) { const e = { box: a, v: cel2('stone'), parts: [] }; E.set(a, e); o.paint.push(e); } return E.get(a); };
    const lx = (a) => (a[3] - a[0] >= a[5] - a[2] ? 0 : 2), bits = { type: 'bits', x: sl.top[0], y: sl.top[1], z: sl.top[2], settle: false, parts: [], decorHigh: true };
    const S = {
      g, o, F, lx, boxes: sl.part.m.boxes.filter((b) => b.kind === 'solid'),
      fill: (a, m) => { ent(a).v = cel2(m); },
      // (a slice from h0 to h1 under the top, over the whole plan or along k from u0 to u1, across from w0 to w1)
      part: (a, h0, h1, m, k, u0, u1, w0, w1) => { const q = a.slice(); q[1] = a[4] - h1; q[4] = a[4] - h0; if (k !== undefined) { q[k] = u0; q[k + 3] = u1; if (w0 !== undefined) { q[2 - k] = w0; q[5 - k] = w1; } } ent(a).parts.push(q.concat([cel2(m)])); },
      ring: (a, h0, h1, w, m) => { for (const k of [0, 2]) for (const e of [0, 1]) S.part(a, h0, h1, m, k, e ? a[k + 3] - w : a[k], e ? a[k + 3] : a[k] + w); },
      ribs: (a, step, w, h0, h1, m, k, off) => { k = k === undefined ? lx(a) : k; for (let u = a[k] + (off === undefined ? step / 2 : off); u + w <= a[k + 3] + 1e-6; u += step) S.part(a, h0, h1, m, k, u, u + w); },
      // (beds of rock across the whole place, dipping along x)
      strata: (a, ms, t) => { for (let x = a[0]; x < a[3] - 1e-6; x += 1) { const x1 = Math.min(a[3], x + 1), dip = Math.round((x * 0.12) / YL) * YL; for (let y = Math.floor((a[1] + dip) / t) * t - dip; y < a[4]; y += t) { const m = ms[PA.hashInt(0x57a7, Math.round((y + dip) / t) + 4096) % ms.length]; ent(a).parts.push([x, y, a[2], x1, y + t, a[5], cel2(m)]); } } },
      // (a body standing on the cutting's floor, whole or not at all)
      ground: (q) => { let y = q[4]; while (y > q[1] && ![[q[0], q[2]], [q[3], q[2]], [q[0], q[5]], [q[3], q[5]]].some(([x, z]) => c.mask.route(x + (x > q[0] ? -0.1 : 0.1), y - 0.1, z + (z > q[2] ? -0.1 : 0.1)))) y -= YL; q[1] = y; return q; },
      cell: (q, m, whole, tr) => { if (whole && (S.ground(q), c.mask.box(q))) return false; o.cells.push(Object.assign({ a: q, v: cel2(m) }, tr ? { sl: tr } : {})); return true; },
      // (trim: a top that slides a body off it the way n and gives no hold)
      trim: (q, m, n, whole) => S.cell(q, m, whole, [n[0], n[1], 1]),
      // (piers along both sides of a top, standing out of it on the floor, their heads h under it, trimmed)
      piers: (step, h, m) => { for (let s = sl.L.s0 + step / 2; s < sl.L.s1 - 0.5; s += step) for (const e of [1, -1]) { const [x, z] = F.at(s, (sl.L.t || 0) + e * ((sl.w || 2) / 2 + 0.25)), n = [e * F.n[0], e * F.n[1]]; S.trim([sn(x - 0.25), sl.y - 30, sn(z - 0.25), sn(x - 0.25) + XZ, sy(sl.y - h), sn(z - 0.25) + XZ], m, n, true); } },
      pole: (p, q, r, m) => { bits.parts.push({ k: 'pole', a: [p[0] - bits.x, p[1] - bits.y, p[2] - bits.z], b: [q[0] - bits.x, q[1] - bits.y, q[2] - bits.z], r: r || 0.08, m: m || 'iron' }); },
      box: (q, m) => { bits.parts.push({ k: 'box', a: [q[0] - bits.x, q[1] - bits.y, q[2] - bits.z], b: [q[3] - bits.x, q[4] - bits.y, q[5] - bits.z], m: m || 'iron' }); },
      done: () => { if (bits.parts.length) o.props.push(bits); return o; },
    };
    return S;
  }
  const kindOf = (sl) => (sl.part.crux ? 'crux' : sl.part.kind === 'pad' ? sl.part.role : sl.v);
  // a wagon on its rails and sleepers, on the top h0 under a box's top: body, chassis with wheels, the track
  function wagon(S, a, m, k) {
    S.part(a, 0, 1.25, m); S.ring(a, 0, 0.25, 0.5, 'black'); S.ribs(a, 1, 0.25, 0.25, 1.25, 'rust', k);
    S.part(a, 1.25, 1.5, 'black'); for (const e of [0.5, a[k + 3] - a[k] - 1]) S.part(a, 1.25, 1.75, 'ash', k, a[k] + e, a[k] + e + 0.5);
    S.part(a, 1.75, 2, 'timber'); S.ribs(a, 0.75, 0.25, 1.75, 2, 'gravel', k, 0.5);
    const w = a[5 - k] - a[2 - k], c = a[2 - k] + w / 2;
    for (const t of [-0.75, 0.5]) S.part(a, 1.5, 1.75, 'iron', k, a[k], a[k + 3], c + t, c + t + 0.25);
  }
  const BODY = {
    // the Allotments: terraces walled in rubble with brick piers and a dressed coping, beds of turf, sheds, cold frames,
    // the water tower's tank on its brick tower, the reservoir's wall
    gardens(S, sl) {
      const v = kindOf(sl);
      for (const b of S.boxes) {
        const a = b.a, h = a[4] - a[1];
        if (b.role === 'wall') { S.fill(a, 'buff'); for (let y = 1; y < h; y += 1.5) S.part(a, y, y + 0.25, 'gravel'); S.part(a, 0, 0.5, 'pale'); S.part(a, h - 1.5, h, 'dark'); continue; }
        if (b.role === 'roof') { S.fill(a, 'brick'); S.part(a, 0, 0.25, 'pale'); S.ribs(a, 0.5, 0.25, 0.25, h, 'soot', S.lx(a), 0); continue; }
        if (a[4] - a[1] < 0.6) continue;
        S.fill(a, 'sand'); S.ribs(a, 3, 0.5, 0.25, h, 'soot', S.lx(a), 0.25); for (let y = 2.25; y < h - 1; y += 2.25) S.part(a, y, y + 0.25, 'buff');
        if (v === 'commit') {
          S.fill(a, 'brick'); for (let y = 3; y < h; y += 2.5) S.part(a, y, y + 0.25, 'pale');
          S.part(a, 0, 2.5, 'oxide'); for (const y of [0.75, 1.5]) S.part(a, y, y + 0.25, 'black'); S.ring(a, 0, 0.25, 0.5, 'black'); S.part(a, 2.5, 2.75, 'black');
        } else if (v === 'C' || v === 'K') {
          S.part(a, 0.25, 2.5, 'timber'); S.ribs(a, 1, 0.5, 0.25, 2.5, 'plank', S.lx(a), 0);
          S.ribs(a, 2.5, 1, 1.0, 1.75, 'glass', S.lx(a), 0.75); S.part(a, 0, 0.25, 'slate'); S.ring(a, 0, 0.25, 0.25, 'soot'); S.part(a, 2.5, 2.75, 'pale');
        } else if (v === 'V') { S.part(a, 0, 0.25, 'glass'); S.ring(a, 0, 0.25, 0.5, 'pale'); S.part(a, 0.25, 0.75, 'pale'); S.ribs(a, 1, 0.25, 0.25, 0.75, 'glass', S.lx(a), 0.5); }
        else if (['in', 'out', 'rest', 'meet', 'part', 'run', 'turn'].includes(v)) { S.part(a, 0, 0.25, 'gravel'); S.ring(a, 0, 0.25, 0.5, 'brick'); }
        else { S.part(a, 0, 0.25, 'turf'); S.ring(a, 0, 0.25, 0.5, 'pale'); S.part(a, 0.25, 0.5, 'gravel'); }
      }
      S.piers(2.5, 1, 'pale');
    },
    // the Rifts: fins and benches of bedded rock, the beds running on from one to the next; ore wagons
    rifts(S, sl) {
      const v = kindOf(sl), BEDS = ['sand', 'buff', 'shale', 'sand', 'ash', 'gravel', 'plank', 'buff', 'shale'];
      for (const b of S.boxes) {
        const a = b.a;
        S.strata(a, BEDS, 0.5); S.part(a, 0, 0.25, b.role === 'wall' ? 'shale' : S.g.next() < 0.5 ? 'moss' : 'gravel');
        if (v === 'H' && b === S.boxes[0]) wagon(S, a, 'rust', S.F.d[0] ? 0 : 2);
      }
      for (let s = sl.L.s0 + S.g.range(0.5, 1.5); s < sl.L.s1 - 0.5; s += S.g.range(1.5, 3)) for (const e of [1, -1]) {
        const t = (sl.L.t || 0) + e * (sl.w || 2) / 2, p = S.F.at(s, t), q = S.F.at(s + 0.5, t + e * sn(S.g.range(0.5, 1.2))), y = sy(sl.y - S.g.range(1.25, 3.5));
        const f = [Math.min(p[0], q[0]), y - 30, Math.min(p[1], q[1]), Math.max(p[0], q[0]), y, Math.max(p[1], q[1])].map((v, k) => (k === 1 || k === 4 ? v : sn(v))), n = [e * S.F.n[0], e * S.F.n[1]];
        if (S.ground(f.slice())[1] > y - 29 && S.trim(f, 'shale', n, true)) for (let h = y - 0.5; h > f[1]; h -= 0.5) { const c = f.slice(); c[1] = Math.max(f[1], h - 0.5); c[4] = h; S.trim(c, BEDS[(Math.round(h * 2) + 64) % BEDS.length], n); }
      }
    },
    // the Incline: wagons stood on the rails and sleepers up its masonry bed, iron piers under the trestle, and the
    // winding house at the rest with its chimney
    incline(S, sl) {
      const v = kindOf(sl), k = S.F.d[0] ? 0 : 2;
      for (const b of S.boxes) {
        const a = b.a, h = a[4] - a[1];
        S.fill(a, 'buff'); for (let y = 2.5; y < h; y += 1) S.part(a, y, y + 0.25, 'gravel'); S.ribs(a, 4, 0.5, 2.5, h, 'shale', k, 1);
        if (['V', 'C', 'H'].includes(v)) wagon(S, a, S.g.next() < 0.5 ? 'oxide' : 'rust', k);
        else if (v === 'crux' || v === 'Ba' || v === 'Dy' || v === 'commit') { S.fill(a, 'black'); S.ribs(a, 1, 0.25, 0, h, 'iron', k, 0.25); for (let y = 0.75; y < h; y += 2) S.part(a, y, y + 0.25, 'iron'); S.part(a, 0, 0.25, 'plate'); }
        else if (v === 'rest') {
          S.fill(a, 'brick'); S.part(a, 0, 0.25, 'slate'); S.ring(a, 0, 0.5, 0.5, 'soot'); S.part(a, 0.5, 0.75, 'pale');
          S.ribs(a, 2, 1, 1.5, 3, 'glass', k, 0.75); S.part(a, 3, 3.25, 'pale'); S.ribs(a, 2, 1, 3.75, 5.25, 'glass', k, 0.75);
          const q = [0, 0, 0, 0, 0, 0];
          q[k] = sn((a[k] + a[k + 3]) / 2) - 0.75; q[k + 3] = q[k] + 1.5; q[2 - k] = a[5 - k] + 1; q[5 - k] = q[2 - k] + 1.5; q[1] = a[1]; q[4] = sy(a[4] + S.g.range(11, 14));
          if (S.cell(q, 'brick', true)) { const p = q.slice(); p[1] = q[4] - 1; S.cell(p, 'soot'); S.o.props.push({ type: 'smoke', x: (q[0] + q[3]) / 2, y: q[4] + 0.5, z: (q[2] + q[5]) / 2, h: 20, w: 0.6 }); }
        } else { S.part(a, 0, 0.25, 'gravel'); S.ring(a, 0, 0.25, 0.5, 'shale'); }
      }
    },
    // the Sawmill woods: mossy outcrops, sawn logs stacked, stumps; the trunks the limbs grow from at each bar's ends;
    // the flume's trestle over the crux
    woods(S, sl) {
      const v = kindOf(sl), k = S.F.d[0] ? 0 : 2;
      for (const b of S.boxes) {
        const a = b.a, h = a[4] - a[1];
        S.strata(a, ['moss', 'shale', 'moss2', 'plank', 'ash'], 0.75); S.part(a, 0, 0.25, 'moss');
        if (v === 'C' || v === 'V') { for (let y = 0; y < Math.min(2, h); y += 0.5) S.part(a, y, y + 0.5, (y / 0.5) % 2 ? 'timber' : 'plank'); S.ribs(a, 0.5, 0.25, 0, 2, 'pale', 2 - S.lx(a), 0); S.part(a, 0, 0.25, 'timber'); }
        else if (v === 'crux' || v === 'commit' || v === 'Dy') { S.fill(a, 'black'); S.ribs(a, 1.5, 0.5, 0, h, 'timber', k, 0.25); S.part(a, 0, 0.5, 'timber'); }
        else if (v === 'H' || v === 'LJ') { S.part(a, 0, 1.5, 'timber'); S.ring(a, 0, 1.5, 0.25, 'plank'); S.part(a, 0, 0.25, 'pale'); S.ring(a, 0, 0.25, 0.5, 'plank'); }
      }
      const bar = sl.part.m.boxes.find((b) => b.role === 'bar');
      if (bar) {
        const ba = bar.a, y = ba[4], ends = [[ba[k], -1], [ba[k + 3], 1]];
        for (const [u, e] of ends) for (const [n, du] of [2, 2.5, 3, 3.5].flatMap((d) => [[d, 0.5], [-d, 0.5], [d, -1], [-d, -1]])) {
          const q = [0, 0, 0, 0, 0, 0], c = (ba[2 - k] + ba[5 - k]) / 2, t = sn(c + n);
          q[k] = sn(u + e * du) - 0.5; q[k + 3] = q[k] + 1; q[2 - k] = t - 0.5; q[5 - k] = t + 0.5; q[1] = sy(y - 14); q[4] = sy(y + 5);
          if (!S.cell(q, 'timber', true)) continue;
          const m = [(q[0] + q[3]) / 2, y + 1.5, (q[2] + q[5]) / 2], b0 = [0, 0, 0]; b0[k] = u; b0[1] = y; b0[2 - k] = c;
          S.pole([b0[0], b0[1], b0[2]], m, 0.07, 'wood');
          S.o.props.push({ type: 'tree', veg: 'pine', x: m[0], y: q[4] - 1, z: m[2], s: 1.2, crown: true, decorHigh: true });
          break;
        }
        if (sl.part.crux) { const p = [0, 0, 0], q = [0, 0, 0], c = (ba[2 - k] + ba[5 - k]) / 2; p[k] = ba[k]; q[k] = ba[k + 3]; p[1] = q[1] = y + 1.5; p[2 - k] = q[2 - k] = c; S.pole(p, q, 0.3, 'wood'); }
      }
    },
    // the Flume: troughs on trestles (plate, a rust rim, the trestle's legs under it), log piles, stumps, sledges; the
    // ore chute's oxide trough at the crux
    chute(S, sl) {
      const v = kindOf(sl), k = S.F.d[0] ? 0 : 2;
      for (const b of S.boxes) {
        const a = b.a, h = a[4] - a[1], kk = S.lx(a);
        if (b.role === 'wall') { S.fill(a, 'plate'); for (let y = 0.25; y < h; y += 1.25) S.part(a, y, y + 0.25, 'rust'); S.ribs(a, 1.5, 0.25, 0, h, 'black', kk, 0); S.part(a, 0, 0.5, 'rust'); continue; }
        S.strata(a, ['buff', 'shale', 'moss', 'sand'], 1);
        if (v === 'H' || v === 'LJ' || v === 'crux' || v === 'commit') {
          const m = v === 'crux' || v === 'commit' ? 'oxide' : 'plate';
          S.part(a, 0, 1.25, m); S.ring(a, 0, 0.5, 0.5, 'rust'); S.ribs(a, 1.5, 0.25, 0.5, 1.25, 'black', kk, 0.5);
          S.part(a, 1.25, h, 'ash'); S.ribs(a, 2, 0.5, 1.25, h, 'timber', kk, 0); S.ribs(a, 2, 0.5, 1.25, h, 'timber', 2 - kk, 0);
          for (const [u, w] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const x = u ? a[3] + 0.12 : a[0] - 0.12, z = w ? a[5] + 0.12 : a[2] - 0.12; S.pole([x, a[1] + 1, z], [x, a[4] - 1.5, z], 0.1, 'wood'); }
        } else if (v === 'C' || v === 'K') { for (let y = 0; y < Math.min(3, h); y += 0.5) S.part(a, y, y + 0.5, (y / 0.5) % 2 ? 'timber' : 'plank'); S.ribs(a, 0.5, 0.25, 0, 3, 'pale', 2 - kk, 0.25); }
        else if (v === 'V') { S.part(a, 0, 0.5, 'timber'); S.part(a, 0.5, 0.75, 'iron'); S.ribs(a, 1, 0.25, 0, 0.5, 'plank', kk, 0.5); }
        else { S.part(a, 0, 0.25, 'gravel'); S.ring(a, 0, 0.25, 0.5, 'shale'); }
      }
    },
    // the lid lines: dressed stone, coursed
    lid(S) { for (const b of S.boxes) { const a = b.a; S.fill(a, 's1'); for (let y = 0.75; y < a[4] - a[1]; y += 1) S.part(a, y, y + 0.25, 's3'); S.part(a, 0, 0.25, 's0'); } },
  };
  function kitI(id) {
    const objects = {
      body: {
        weight: 0.5,
        claims(lane, i) { const sl = lane[i]; return sl.top ? { n: 1, size: 0, build: (c) => { const S = skin(sl, c); BODY[id](S, sl); return S.done(); } } : null; },
      },
    };
    // the Sawmill's trees: grown by space colonisation from the floor beside a top, their limbs reaching for the line
    if (id === 'woods') objects.pine = {
      weight: 0.4,
      claims(lane, i, r) {
        const sl = lane[i];
        if (!sl.top || sl.part.crux || r.next() < 0.45) return null;
        return { n: 1, size: 0.5, build: (c) => {
          const g = new PA.RNG(c.seed), side = g.next() < 0.5 ? 1 : -1, F = sl.F, [x, z] = F.at((sl.L.s0 + sl.L.s1) / 2, (sl.L.t || 0) + side * ((sl.w || 2) / 2 + 2.25)), y0 = sl.top[1] + 0.5;
          const T = PA.Growth.colonize({ root: { x, y: y0, z }, route: [{ x: x - side * F.n[0] * 1.5, y: sl.y + 1.5, z: z - side * F.n[1] * 1.5, kind: 'rest' }], crown: { x, y: sl.y + 6, z, rx: 3, ry: 3.5, rz: 3 }, crownN: 40, iters: 120, step: 0.75, influence: 6 }, c.seed);
          const parts = [];
          for (const n of T.nodes) if (n.p >= 0) { const q = T.nodes[n.p]; parts.push({ k: 'pole', a: [q.x - x, q.y - y0, q.z - z], b: [n.x - x, n.y - y0, n.z - z], r: Math.max(0.05, Math.min(0.35, n.thick * 0.5)), m: 'wood' }); }
          const S = skin(sl, c); BODY.woods(S, sl); const o = S.done();
          o.props.push({ type: 'bits', x, y: y0, z, parts, settle: false, decorHigh: true }, { type: 'tree', veg: 'pine', x, y: sl.y + 4, z, s: 1.4, crown: true, decorHigh: true });
          return o;
        } };
      },
    };
    return {
      objects,
      dress(ctx) {
        const S = site(ctx.route), r = ctx.r, put = (o, at) => { for (const b of o) ctx.put([at[0] + b[0], at[1] + (b[1] === 0 ? -6 : b[1]), at[2] + b[2], at[0] + b[3], at[1] + b[4], at[2] + b[5]].map((v, k) => (k === 1 || k === 4 ? sy(v) : sn(v))), cel(b[6])); };
        for (const x of ctx.exits) PA.Zones.lampPost((o) => ctx.prop(o), x.a[0] + 0.25, x.a[4], x.a[2] + 0.25, { decorHigh: true });
        const work = (kind, f, h) => { const at = spot(S, S.X0 + (S.X1 - S.X0) * f, S.Z0 + (S.Z1 - S.Z0) * f, r); if (at) put((ctx.works || WORKS)[kind](ctx, h, at), at); if (at && ctx.works && ctx.ghost) ctx.ghost.push(...WORKS[kind](ctx, h).map((b) => ({ a: [at[0] + b[0], at[1] + (b[1] === 0 ? -6 : b[1]), at[2] + b[2], at[0] + b[3], at[1] + b[4], at[2] + b[5]].map((v, k) => (k === 1 || k === 4 ? sy(v) : sn(v))), kind: 'solid' }))); return at; };
        if (id === 'gardens') {
          work('tower', r.range(0.6, 0.85), sy(r.range(8, 11)));
          // (hedges and cold frames round the plots, low on the floor)
          for (let n = 0; n < 14; n++) { const at = spot(S, r.range(S.X0, S.X1), r.range(S.Z0, S.Z1), r); if (at) put(r.next() < 0.6 ? [[0, 0, 0, sn(r.range(2, 5)), 0.75, 0.5, 'turf']] : [[0, 0, 0, 1.5, 0.5, 1, 'lime'], [0, 0.5, 0, 1.5, 0.75, 1, 'glass']], at); }
        } else if (id === 'rifts') {
          const at = work('headgear', r.range(0.1, 0.3), sy(r.range(12, 15)));
          if (at) ctx.prop({ type: 'smoke', x: at[0], y: at[1] + 4, z: at[2] - 2, h: 18, w: 0.6 });
          // (ore wagons on rails along the floor)
          for (let n = 0; n < 6; n++) { const a2 = spot(S, r.range(S.X0, S.X1), r.range(S.Z0, S.Z1), r); if (a2) put([[0, 0, 0, 4, 0.25, 0.5, 'iron'], [0.5, 0.25, -0.5, 3.5, 1.25, 1, 'rust']], a2); }
        } else if (id === 'incline') {
          const at = work('winding', r.range(0.4, 0.6), sy(r.range(18, 24)));
          if (at) { ctx.prop({ type: 'smoke', x: at[0] + 6, y: at[1] + 24, z: at[2], h: 40, w: 0.9 }); ctx.prop({ type: 'lamp', x: at[0], y: at[1] + 4, z: at[2] - 3.4, s: 1.6, light: 'oil', decorHigh: true }); }
          // (the steel trestle's posts beside each crux, and the cable over it)
          for (const p of ctx.route.crux) for (const k of [0.2, 0.8]) { const L = p.m.landing, [x, z] = p.F.at(L.s0 * k, 0), y = p.y0 - 12; for (const s2 of [-2.5, 2]) put([[0, 0, 0, 0.5, 12 + 2.5, 0.5, 'iron']], [sn(x + p.F.n[0] * s2), y, sn(z + p.F.n[1] * s2)]); }
        } else if (id === 'woods') {
          work('mill', r.range(0.7, 0.9), sy(r.range(20, 26)));
          for (let n = 0; n < 18; n++) { const at = spot(S, r.range(S.X0, S.X1), r.range(S.Z0, S.Z1), r); if (at) ctx.prop({ type: 'tree', veg: 'pine', x: at[0], y: at[1], z: at[2], s: r.range(1.1, 1.7) }); }
        } else if (id === 'chute') {
          // the flume: a trough on trestles the length of the line, beside it
          const side = r.next() < 0.5 ? 1 : -1, xs = S.Z1 - S.Z0 < S.X1 - S.X0;
          for (let u = (xs ? S.X0 : S.Z0) + 2; u < (xs ? S.X1 : S.Z1) - 2; u += 4) {
            const x = xs ? u : (side > 0 ? S.X1 - 1.5 : S.X0 + 1), z = xs ? (side > 0 ? S.Z1 - 1.5 : S.Z0 + 1) : u, y = S.fy(x, z);
            if (!isFinite(y)) continue;
            put([[0, 0, 0, 0.5, 9, 0.5, 'iron'], xs ? [-2, 9, -0.5, 2, 9.5, 1, 'plate'] : [-0.5, 9, -2, 1, 9.5, 2, 'plate'], xs ? [-2, 9.5, -0.5, 2, 10.25, -0.25, 'rust'] : [-0.5, 9.5, -2, -0.25, 10.25, 2, 'rust']], [sn(x), sy(y), sn(z)]);
          }
          const rest = ctx.route.parts.find((p) => p.role === 'rest');
          if (rest) { const b = rest.m.boxes[0].a; ctx.prop({ type: 'camp', x: (b[0] + b[3]) / 2 + 1, y: b[4], z: (b[2] + b[5]) / 2, lit: true }); }
        } else if (id === 'lid') {
          // telegraph poles along the line, a wire between them
          for (const p of S.tops) { const b = p.m.boxes[0].a; ctx.prop({ type: 'bits', x: b[0], y: b[4], z: b[2], parts: [{ k: 'pole', a: [-0.3, 0, -0.3], b: [-0.3, 6, -0.3], r: 0.12, m: 'wood' }, { k: 'pole', a: [-0.9, 5.4, -0.3], b: [0.3, 5.4, -0.3], r: 0.05, m: 'wood' }], settle: false, decorHigh: true }); }
        }
      },
    };
  }

  // ------------------------------------------------------------------ places
  const E = (v, band) => ({ k: 'e', v, band: band || 'easy' });
  const X = (v) => ({ k: 'crux', v, band: 'hard' });
  function spec(id, o) {
    const s = Object.assign({ id, tier: 2, catch: 'cutting', tries: 16, branches: { min: 0, max: 1 }, difficulty: 3, time: [30, 300], rest: { min: [4, 4] } }, o);
    s.catches = function (route, r) { return floor(this, route, r); };
    if (LOOK[id]) s.kits = { I: kitI(id) };
    s._canon = o.canon;
    s.canonical = (inputs) => canonical(s, inputs, o.canon(...s.crux.options));
    s.canonicalG = (inputs) => canonicalG(s, inputs, o.canon(...s.crux.options));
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
    gardens: spec('gardens', { crux: { type: 'L', options: ['LJ', 'H', 'WR'], count: 1 }, grammar: { weights: { V: 4, H: 3, C: 3, Cr: 1.5, K: 1, LJ: 1 }, edges: [7, 10], split: 0.6, turn: 0.15 },
      canon: (v) => [E('V'), E('H'), E('C'), R, E('Cr'), E('H'), E('V'), E('H')].concat(XS(v), [E('H')]) }),
    // M6 the Rifts (the Mine's way over the top, and its canonical instance): fissures to wall-jump, gullies to run along,
    // benches to catch and kick, ore wagons to hop. Crux: a wall-run high over a gully, or a wall-jump up a fissure.
    rifts: spec('rifts', { tries: 32, crux: { type: 'L', options: ['WR', 'WJ'], count: 1 }, grammar: { weights: { H: 3, C: 3, K: 2, LJ: 2, V: 1 }, edges: [6, 9], split: 0.5, turn: 0.2 },
      canon: (v) => [E('H'), E('C'), E('LJ'), R, E('K'), E('H')].concat(XS(v, 'K'), [E('H')]) }),
    // M7 the Incline, up the fall line under the cable: wagons to vault and catch, the trestle's bars over the cutting;
    // two cruxes: hand over hand along the trestle over the first gully, then a throw across the bay that fell out of
    // the second, taught on a short pitch before it.
    incline: spec('incline', { tier: 2, crux: { type: 'L', options: ['Ba', 'Dy'], count: 2 }, dyno: [1], grammar: { weights: { V: 3, C: 3, H: 2, Ba: 1.5, K: 1 }, edges: [11, 14], split: 0.35, turn: 0 },
      zone: (c, NT) => {
        const n = c.budget, a = Math.max(2, Math.round(n * 0.2)), b = Math.max(5, Math.round(n * 0.5)), [v1, v2] = c.spec.crux.options, D = (v) => (v === 'Dy' ? 'Ba' : v);
        const teach = (v) => (SIGN.includes(v) ? [NT('Edge', { v, band: 'easy', teach: true })] : []), crux = (v) => [{ k: 'commit' }, { k: 'crux', v: D(v), band: 'hard' }, NT('Edge', { up: true, narrow: D(v) === 'Ba' })];
        c.low = true; c.no.push('Ba', 'LJ');
        return [NT('Seg', { n: a }), NT('Rest'), ...teach(v1), ...crux(v1), NT('Seg', { n: b }), NT('Rest'), NT('Seg', { n: Math.max(1, n - a - b - 2) }), ...teach(v2), ...crux(v2), NT('Seg', { n: 1 })];
      },
      canon: (v1, v2) => [E('V'), E('C'), E('H'), R].concat(SIGN.includes(v1) ? [T(v1)] : [], [CM, X(v1 === 'Dy' ? 'Ba' : v1 || 'Ba'), E('C'), E('V'), E('H'), E('C'), E('H'), R, E('V'), E('C'), E('H'), E('V')], SIGN.includes(v2 || 'Dy') ? [T(v2 || 'Dy')] : [], [CM, X((v2 || 'Dy') === 'Dy' ? 'Ba' : v2), E('C'), E('H')]) }),
    // M8 the Sawmill woods: limbs grown to the line (bars), crotches to rest in, root caves to crawl, sawpits; the line
    // splits through the canopy or along the log flume. Crux: hand over hand along the flume's trestle over the gully, or
    // a throw across the gap where its boards have gone.
    woods: spec('woods', { tier: 3, crux: { type: 'L', options: ['Ba', 'Dy'], count: 1 }, dynoIf: 'Dy', grammar: { weights: { Ba: 3, C: 2, H: 2, Cr: 1, LJ: 1, V: 1 }, edges: [6, 9], split: 0.55, turn: 0.2 },
      canon: (v) => [E('C'), E('Ba'), E('H'), R, E('Cr'), E('C'), E('H')].concat(v === 'Dy' ? [T('Dy'), CM, X('Ba'), E('C')] : XS('Ba')) }),
    // M9 the Flume: stumps to hop, log piles to catch and kick, sledges to vault, a fire to rest by, the flume on its
    // trestles beside the line. Crux: a wall-run along the flume's side over the gully, or a long jump across it.
    chute: spec('chute', { tier: 3, crux: { type: 'L', options: ['WR', 'LJ', 'H'], count: 1 }, grammar: { weights: { H: 4, C: 2, K: 2, V: 2, LJ: 1 }, edges: [7, 10], split: 0.3, turn: 0.1 },
      canon: (v) => [E('H'), E('H'), E('C'), R, E('V'), E('H'), E('K')].concat(XS(v), [E('H')]) }),
    // the lid lines: up through the cloud, blind; short hops and low steps, every miss caught three metres down, the
    // crux a hop over a moat whose way out is back up its take-off. Nothing kills (G7).
    lid: spec('lid', { tier: 3, time: [15, 240], crux: { type: 'P', options: ['H', 'LJ'], count: 1 }, branches: { min: 0, max: 0 }, grammar: { weights: { H: 4, C: 2, V: 2 }, edges: [5, 7], split: 0, turn: 0.25 },
      canon: (v) => [E('H'), E('C'), R, E('H'), E('V'), CM, X(v), E('C')] }),
  };
  // the canonical instance: the place's fixed derivation, embedded from fixed streams until one passes zcheck
  function canonical(sp, inputs, nodes) { const it = canonicalG(sp, inputs, nodes); for (;;) { const r = it.next(); if (r.done) return r.value; } }
  function* canonicalG(sp, inputs, nodes) {
    const opts = { o: inputs.o, d: inputs.d, y: inputs.y, water: 0, base: inputs.base !== undefined ? inputs.base : (inputs.y || 3) - 20 };
    let first = null;
    for (let k = 0; k < 48; k++) {
      const der = { nodes: JSON.parse(JSON.stringify(nodes)) }, r = new PA.RNG(0xc0ffee + k), grid = new P.Grid();
      der.sig = Gr.sig(der.nodes); der.tokens = Gr.tokens(der.nodes);
      const rt = Gr.embed(der, sp, r, grid, opts);
      if (!rt) continue;
      const route = Object.assign(Zs.parts(sp, rt, r, inputs), { grid, der });
      if (!first) first = route;
      yield 'canonical';
      if ((yield* PA.ZCheck.checkG(Zs.instance(sp, inputs, route))).ok) return route;
    }
    if (first) return first;
    throw new Error('zones_mid: no canonical instance for ' + sp.id);
  }
  // a place with its crux verbs as the graph assigned them
  function withCrux(sp, verbs) {
    if (!verbs || !verbs.length) return sp;
    const o = Object.create(sp);
    o.crux = Object.assign({}, sp.crux, { options: sp.crux.count > 1 && verbs.length < sp.crux.count ? sp.crux.options : verbs });
    if (sp.crux.count > 1) o.dyno = o.crux.options.map((v, i) => (v === 'Dy' ? i : -1)).filter((i) => i >= 0);
    // (a throw across a bay gone from a bar: derived as the bar, taught by a short pitch of throws before it)
    if (sp.dynoIf && verbs.includes(sp.dynoIf)) {
      o.dyno = [0]; o.crux.options = ['Ba'];
      o.zone = (c, NT) => { const n = c.budget, a = Math.max(1, Math.round(n * c.r.range(0.3, 0.45))), b = Math.max(1, Math.round(n * c.r.range(0.15, 0.3))); c.low = true; c.no.push('Ba'); return [NT('Seg', { n: a }), NT('Rest'), NT('Seg', { n: b }), NT('Edge', { v: 'Dy', band: 'easy', teach: true }), { k: 'commit' }, { k: 'crux', v: 'Ba', band: 'hard' }, NT('Edge', { up: true, narrow: true }), NT('Seg', { n: Math.max(1, n - a - b) })]; };
    } else if (sp.dynoIf) o.dyno = [];
    o.canonical = (inputs) => canonical(o, inputs, sp._canon(...(sp.crux.count > 1 ? o.crux.options : verbs)));
    o.canonicalG = (inputs) => canonicalG(o, inputs, sp._canon(...(sp.crux.count > 1 ? o.crux.options : verbs)));
    return o;
  }

  // ------------------------------------------------------------------ the Gauge (H3)
  // The hub at the top of the lid: a level yard round the basalt column with its notches and painted staff, the tended
  // lamp, and the ways on to the fourth tier's options at its edges. Nothing to fall from (a rest of 12 x 12 at least).
  function gauge(seed, opts) {
    opts = opts || {};
    const r = new PA.RNG(PA.hashInt(seed, 0x6a06e)), o = opts.o || [0, 0], y = opts.y || 0, W = sn(r.range(12, 16)) / 2, D = sn(r.range(12, 16)) / 2;
    const boxes = [{ a: [o[0] - W, y - 2, o[1] - D, o[0] + W, y, o[1] + D], kind: 'solid', role: 'rest' }];
    // (steps up to it from the cutting's floor on the side the lid line comes from, and down from it on the others)
    for (let k = 1; k <= 3; k++) boxes.push({ a: [o[0] - W - k * 0.5, y - 2, o[1] - 2, o[0] - W - (k - 1) * 0.5, y - k * 0.5, o[1] + 2], kind: 'solid', role: 'step' });
    boxes.push({ a: [o[0] - W - 6, y - 3, o[1] - D - 6, o[0] + W + 6, y - 2, o[1] + D + 6], kind: 'solid', role: 'ground', noLedge: true });
    const h = sy(r.range(7, 9)), col = WORKS.gauge(null, h).map((b) => [o[0] + b[0], y + b[1], o[1] + b[2], o[0] + b[3], y + b[4], o[1] + b[5], b[6]]);
    const outs = [[o[0] + W - 1, y, o[1] - D + 1], [o[0] + W - 1, y, o[1]], [o[0] + W - 1, y, o[1] + D - 1]];
    const inst = { boxes: boxes.concat(col.map((b) => ({ a: b.slice(0, 6), kind: 'solid', role: 'gauge', v: cel(b[6]) }))), extras: [], water: null, moves: [], crux: [], lethal: 0, tags: [], ports: { in: [o[0] - W - 4, y - 2, o[1]], outs }, exits: [], spec: { rest: { min: [6, 6] } } };
    const report = PA.ZCheck.check(inst, { only: ['Z1', 'Z4', 'Z5'] });
    const props = [{ type: 'lamp', x: o[0] - 2.5, y: y + 2.4, z: o[1] + 2.5, s: 1.6, light: 'tended' }, { type: 'bits', x: o[0] - 2.5, y, z: o[1] + 2.5, parts: [{ k: 'pole', a: [0, 0, 0], b: [0, 2.4, 0], r: 0.06, m: 'iron' }], settle: false }];
    const G = { id: 'gauge', inst, report, props, h, W, D, o, y };
    if (opts.era === 'R' && PA.KitRuin) { PA.KitRuin.crack(G); G.report = PA.ZCheck.check(inst, { only: ['Z1', 'Z4', 'Z5'] }); }
    return G;
  }

  // ------------------------------------------------------------------ far landmarks
  // Each of these tiers' anchors as the landmark layer draws it from a long way off (its own silhouette, not the kit
  // object's: the kit's water tower and headgear are too alike from the Fold) ([u0, y0, v0, u1, y1, v1, tone]: u
  // across the view, v along it, y up): the Allotments' water tower, the Mine's headgear, the Incline's chimney over its
  // trestle, the Sawmill's chimney over the trees, the Flume's trough on trestles, and the Gauge's column.
  const SHAPES = {
    tank: { shape: (r, h) => { const t = h * 0.62, o = []; for (const u of [-3, 2.4]) for (const v of [-3, 2.4]) o.push([u, 0, v, u + 0.6, t, v + 0.6, 'iron']); o.push([-3.4, t, -3.4, 3.4, t + 0.6, 3.4, 'soot'], [-3.4, t + 0.6, -3.4, 3.4, h, 3.4, 'plate'], [-1, h, -1, 1, h + 0.8, 1, 'soot']); return o; } },
    wheel: { shape: (r, h) => { const o = [[-7, 0, -0.8, -5.4, h * 0.5, 0.8, 'iron'], [5.4, 0, -0.8, 7, h * 0.5, 0.8, 'iron'], [-5.8, h * 0.5, -0.8, -3.8, h * 0.8, 0.8, 'iron'], [3.8, h * 0.5, -0.8, 5.8, h * 0.8, 0.8, 'iron'], [-4.6, h * 0.8, -1, 4.6, h * 0.86, 1, 'iron']]; const c = h * 0.86 + 2.6; o.push([-2.6, c - 2.6, -0.3, -2, c + 2.6, 0.3, 'soot'], [2, c - 2.6, -0.3, 2.6, c + 2.6, 0.3, 'soot'], [-2.6, c + 2, -0.3, 2.6, c + 2.6, 0.3, 'soot'], [-0.3, c - 2, -0.3, 0.3, c + 2, 0.3, 'soot'], [-6, 0, 3, 6, 6, 7, 'brick'], [-5.4, h * 0.25, -0.6, 5.4, h * 0.3, 0.6, 'iron']); return o; }, smoke: (h) => ({ y: 6.5, u: 4 }) },
    incline: { shape: (r, h) => [[-1.3, 0, -1.3, 1.3, h, 1.3, 'brick'], [-1.6, h - 1, -1.6, 1.6, h, 1.6, 'soot'], [-4, 0, -3, 4, 6, 3, 'brick'], [4, h * 0.16, -1, 30, h * 0.2, 1, 'iron'], [10, 0, -0.5, 10.6, h * 0.16, 0.5, 'iron'], [17, 0, -0.5, 17.6, h * 0.16, 0.5, 'iron'], [24, 0, -0.5, 24.6, h * 0.16, 0.5, 'iron']], smoke: (h) => ({ y: h + 0.5, u: 0 }), glow: (h) => ({ y: 3, u: 4.3, light: 'oil', s: 1.4 }) },
    mill: { shape: (r, h) => [[-1, 0, -1, 1, h, 1, 'brick'], [-1.3, h - 2.5, -1.3, 1.3, h - 1.8, 1.3, 'soot'], [-7, 0, -4, 0, 7, 4, 'brick'], [-7, 7, -4, -5, 8.5, 4, 'soot'], [-4.5, 7, -4, -2.5, 8.5, 4, 'soot']], smoke: (h) => ({ y: h + 0.5, u: 0 }) },
    flume: { shape: (r, h) => { const L = 16, o = [[-L, h - 1.4, -1, L, h, 1, 'plate'], [-L, h, -1, L, h + 0.5, -0.7, 'soot']]; for (let u = -L + 1; u < L; u += 5) o.push([u, 0, -0.4, u + 0.6, h - 1.4, 0.4, 'iron'], [u - 1.2, 0, -0.3, u - 0.8, h - 1.4, 0.3, 'iron']); return o; } },
    gauge: { shape: (r, h) => { const o = []; for (let y = 0; y < h; y += 1.5) o.push([-1.6 + ((y / 1.5) % 2) * 0.4, y, -1.6, 1.6 - ((y / 1.5) % 3 === 0 ? 0.6 : 0), y + 1.5, 1.6, 'soot']); o.push([1.6, 0, -0.35, 2.1, h + 1, 0.35, 'plate']); return o; }, glow: (h) => ({ y: 2.2, u: -2.6, light: 'tended', s: 1.2 }) },
  };
  PA.LandShapes = Object.assign(PA.LandShapes || {}, SHAPES);
  const SHAPE_OF = { 'water-tower': 'tank', headgear: 'wheel', incline: 'incline', 'mill-chimney': 'mill', flume: 'flume' };
  const HEIGHT = { tank: 22, wheel: 24, incline: 30, mill: 34, flume: 12, gauge: 9 };
  // The planner's anchors for these tiers made into landmark anchors (at the ground there, turned across the view from
  // the fork that offers them), and those forks as the landmark layer checks them: { anchors, forks }
  function anchors(T) {
    const G = T.graph, out = [], forks = [];
    if (!G) return { anchors: out, forks };
    for (const an of G.anchors) {
      const n = G.nodes[an.zone], cls = SHAPE_OF[an.kinds.I];
      if (!cls) continue;
      const fk = G.forks.find((f) => !f.side && f.options.includes(an.zone)), v = fk ? PA.HaarGraph.viewOf(G, fk.node) : n.in, dx = an.x - v.x, dz = an.z - v.z;
      out.push({ id: an.id, zone: an.zone, cls, x: sn(an.x), z: sn(an.z), y: T.height(an.x, an.z), h: HEIGHT[cls], axis: Math.abs(dx) > Math.abs(dz) ? 'z' : 'x', flip: PA.hashInt(T.seed, PA.hashStr(an.id)) % 2 === 1, forks: an.forks, seed: PA.hashInt(T.seed, PA.hashStr(an.id)) });
    }
    const g = G.nodes.gauge.at;
    out.push({ id: 'anchor.gauge', zone: 'gauge', cls: 'gauge', x: sn(g.x), z: sn(g.z), y: T.height(g.x, g.z), h: HEIGHT.gauge, axis: 'x', forks: [], seed: PA.hashInt(T.seed, 0x6a06) });
    for (const f of G.forks) {
      if (f.side) continue;
      const ids = f.options.map((b) => 'anchor.' + b).filter((id) => out.some((a) => a.id === id));
      if (ids.length < 2) continue;
      const v = PA.HaarGraph.viewOf(G, f.node), y = T.height(v.x, v.z);
      forks.push({ id: f.id, x: v.x, y: y + 1.62, z: v.z, opts: ids });
    }
    // (G4 repair: an option not seen from its fork, lost in the mist or the cloud, or with another landmark in line with
    // it, moved nearer the fork and to either side of its bearing, raised or lowered, until it is seen and stands apart;
    // each candidate judged on its own, against the landmarks as they stand)
    // (again while a repair for one fork has put a landmark in line with another's options, three times at most)
    if (PA.Land && PA.PLACES) for (let pass = 0, moved = true; pass < 3 && moved; pass++) { moved = false; for (const fk of forks) {
      const look = (PA.PLACES[T.placeAt(fk.x, fk.y, fk.z)] || PA.PLACES.harbour).look, F = PA.Land.fogOf(look, T.cloud), L = PA.Land;
      const bear = (p) => Math.atan2(p.x - fk.x, p.z - fk.z), ang = (a, b) => Math.abs(PA.angDiff(a, b)) * 180 / Math.PI;
      const good = (A) => {
        const M = L.seat(L.make(A), (x, z) => T.height(x, z)), top = { x: M.x, y: (M.y + M.top) / 2 + (M.top - M.y) * 0.25, z: M.z };
        if (Math.hypot(M.x - fk.x, M.z - fk.z) > 110 || L.visible(T, fk, M) < 0.3 || L.fogT(F, fk, top, true).trans < 0.25) return false;
        for (const B of out) if (B !== A && ang(bear(A), bear(B)) < (fk.opts.includes(B.id) ? 20 : 10)) return false;
        for (const B of T._landP || []) if (!fk.opts.includes(B.id) && Math.hypot(B.x - fk.x, B.z - fk.z) <= 110 && ang(bear(A), bear(B)) < 12) return false;
        return L.contrast(T, look, F, fk, M) >= 0.5;
      };
      for (const id of fk.opts) {
        const A = out.find((a) => a.id === id);
        if (good(A)) continue;
        const keep = [A.x, A.z, A.y, A.h], dx = A.x - fk.x, dz = A.z - fk.z, D = Math.hypot(dx, dz) || 1;
        let done = false;
        for (const k of [0.8, 0.6, 0.45, 1.1]) for (const t of [0, 10, -10, 20, -20, 32, -32]) for (const lift of [1, 0.65, 1.3]) {
          if (done) break;
          A.x = sn(fk.x + dx * k - (dz / D) * t); A.z = sn(fk.z + dz * k + (dx / D) * t); A.y = T.height(A.x, A.z); A.h = keep[3] * lift;
          done = good(A);
        }
        if (!done) [A.x, A.z, A.y, A.h] = keep;
        else moved = true;
      }
    } }
    return { anchors: out, forks };
  }

  // ------------------------------------------------------------------ on the island
  // A place built where the planner put it (its zone's way in, heading along the grid axis nearest its way out, at the
  // ground there), as pieces for the ruins' sites: first the cutting (air from its floor up to the sky, and down the
  // gullies), then the zone. The way in and out run on to the bench as causeways. { res, pieces, at, d }
  const SITE = 24;
  // (along the slope: the axis across the way to the summit the ground keeps nearest level for 40 m)
  function frameAlong(T, n) {
    const dx = n.in.x - T.summit.x, dz = n.in.z - T.summit.z, u = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)], h = T.height(n.in.x, n.in.z);
    const d = [[-u[1], u[0]], [u[1], -u[0]]].sort((a, b) => Math.abs(T.height(n.in.x + a[0] * 40, n.in.z + a[1] * 40) - h) - Math.abs(T.height(n.in.x + b[0] * 40, n.in.z + b[1] * 40) - h))[0];
    return { o: [sn(n.in.x), sn(n.in.z)], d, y: sy(h) };
  }
  // (along the axis nearest the way its path leaves, or from in to out)
  function frameOf(T, n) {
    const q = n.path ? n.path[Math.min(4, n.path.length - 1)] : [n.out.x, n.out.z], dx = q[0] - n.in.x, dz = q[1] - n.in.z, d = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)];
    return { o: [sn(n.in.x), sn(n.in.z)], d, y: sy(T.height(n.in.x, n.in.z)) };
  }
  // (Drafts one per 24 m site, each box cut on the sites' seams so no piece reaches out of its own)
  function drafts(T, seed) {
    const sites = new Map(), at = (x, z) => { const key = Math.floor(x / SITE) + ',' + Math.floor(z / SITE); if (!sites.has(key)) sites.set(key, new PA.Ruins.Draft(T, PA.hashInt(seed, PA.hashStr(key)), sn(x), sn(z))); return sites.get(key); };
    const seams = (a, b) => { const o = [a]; for (let v = Math.floor(a / SITE) * SITE + SITE; v < b - 1e-6; v += SITE) o.push(v); o.push(b); return o; };
    const box = (x0, x1, y0, y1, z0, z1, f) => { const xs = seams(x0, x1), zs = seams(z0, z1); for (let i = 0; i + 1 < xs.length; i++) for (let k = 0; k + 1 < zs.length; k++) f(at((xs[i] + xs[i + 1]) / 2, (zs[k] + zs[k + 1]) / 2), xs[i], xs[i + 1], zs[k], zs[k + 1]); };
    return { sites, at, box, done: () => [...sites.values()].map((d) => d.finish()).filter(Boolean) };
  }
  function cutting(T, res, seed) { const it = cuttingG(T, res, seed); for (;;) { const r = it.next(); if (r.done) return r.value; } }
  function* cuttingG(T, res, seed, lids) {
    const S = drafts(T, seed), b = res.inst.boxes, fl = b.filter((q) => q.role === 'floor');
    let top = Math.max(...b.map((q) => q.a[4])) + 40;
    const fp = res.route.parts.find((p) => p.id === 'floor');
    let lo = Infinity, X0 = 1e9, Z0 = 1e9, X1 = -1e9, Z1 = -1e9;
    for (const q of fl) { lo = Math.min(lo, q.a[4]); X0 = Math.min(X0, q.a[0]); Z0 = Math.min(Z0, q.a[2]); X1 = Math.max(X1, q.a[3]); Z1 = Math.max(Z1, q.a[5]); }
    // (up to the sky: over the ground wherever the cutting is deeper than its tops and forty metres)
    for (let x = X0; x <= X1; x += 4) for (let z = Z0; z <= Z1; z += 4) top = Math.max(top, sy(T.height(x, z) + 4));
    // (air from the floor, or from the gully's foot, up to the sky, round whatever the zone stands there: the air is laid
    // site by site, and would cut a top whose cells another site holds)
    const nx = Math.round((X1 - X0) / XZ), nz = Math.round((Z1 - Z0) / XZ), from = new Float64Array(nx * nz).fill(NaN), at = (x, z) => Math.floor((z - Z0) / XZ + 1e-6) * nx + Math.floor((x - X0) / XZ + 1e-6);
    const each = (a, f) => { for (let z = Math.max(Z0, a[2]); z < Math.min(Z1, a[5]) - 1e-6; z += XZ) for (let x = Math.max(X0, a[0]); x < Math.min(X1, a[3]) - 1e-6; x += XZ) f(at(x, z)); };
    for (const q of fl) each(q.a, (i) => { from[i] = isNaN(from[i]) ? q.a[4] : Math.min(from[i], q.a[4]); });
    for (const g of (fp && fp.gullies) || []) each(g.ax ? [X0, 0, g.lo, X1, 0, g.hi] : [g.lo, 0, Z0, g.hi, 0, Z1], (i) => { from[i] = lo - 16; });
    const solid = new Map();
    for (const q of b) if (q.kind !== 'thin' && q.role !== 'floor') each(q.a, (i) => { if (!isNaN(from[i])) { if (!solid.has(i)) solid.set(i, []); solid.get(i).push([q.a[1], q.a[4]]); } });
    const cap = new Float64Array(nx * nz).fill(top), lid = (r) => { let y = top; for (const q of lids || []) if (r[0] < q[3] && q[0] < r[3] && r[2] < q[5] && q[2] < r[5]) y = Math.min(y, sy(q[1] - 1.5)); return y; };
    for (const q of lids || []) each(q, (i) => { cap[i] = Math.min(cap[i], sy(q[1] - 1.5)); });
    const spans = (i) => { let y = from[i]; const out = []; for (const [a, c] of (solid.get(i) || []).sort((p, q) => p[0] - q[0])) { if (a > y + 1e-6) out.push([y, a]); y = Math.max(y, c); } if (cap[i] > y) out.push([y, cap[i]]); return out; };
    yield 'cutting';
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx;) {
      if (!i && k % 8 === 7) yield 'cutting';
      const q = k * nx + i;
      if (isNaN(from[q])) { i++; continue; }
      const sp = spans(q), key = JSON.stringify(sp);
      let e = i + 1;
      while (e < nx && !isNaN(from[k * nx + e]) && JSON.stringify(spans(k * nx + e)) === key) e++;
      for (const [y0, y1] of sp) S.box(X0 + i * XZ, X0 + e * XZ, y0, y1, Z0 + k * XZ, Z0 + (k + 1) * XZ, (D, x0, x1, z0, z1) => D.open(x0, x1, y0, y1, z0, z1));
      i = e;
    }
    // (the causeways: the way in and out run on six metres to the cutting's rim)
    for (const p of res.route.parts.filter((q) => q.role === 'in' || q.role === 'out')) {
      const a = p.m.boxes[0].a, F = p.m.F.d, k = p.role === 'in' ? -1 : 1, ext = F[0] ? (k * F[0] < 0 ? [a[0] - 6, a[0]] : [a[3], a[3] + 6]) : (k * F[1] < 0 ? [a[2] - 6, a[2]] : [a[5], a[5] + 6]);
      const r = F[0] ? [ext[0], ext[1], a[2], a[5]] : [a[0], a[3], ext[0], ext[1]];
      S.box(r[0], r[1], a[4] - 8, a[4], r[2], r[3], (D, x0, x1, z0, z1) => D.stone(x0, x1, a[4] - 8, a[4], z0, z1, false));
      const R = [Math.min(r[0], a[0]), 0, Math.min(r[2], a[2]), Math.max(r[1], a[3]), 0, Math.max(r[3], a[5])], t = lid(R);
      if (t > a[4]) S.box(R[0], R[3], a[4], t, R[2], R[5], (D, x0, x1, z0, z1) => D.open(x0, x1, a[4], t, z0, z1));
    }
    const out = [];
    for (const d of S.sites.values()) { yield 'cutting'; const R = d.finish(); if (R) out.push(R); }
    return out;
  }
  function place(T, id, opts) {
    opts = opts || {};
    const G = T.graph, n = opts.node ? G.nodes[opts.node] : Object.values(G.nodes).find((q) => q.place === id);
    if (!n) return null;
    const sp = withCrux(PLACES[id], n.inputs && n.inputs.crux), ground = (x, z) => T.height(x, z);
    const make = (path) => { const f = path ? frameOf(T, n) : frameAlong(T, n); return Zs.make(sp, { o: f.o, d: f.d, to: [n.out.x, n.out.z], y: f.y, base: f.y - 30, embed: { ground, top: path ? Math.max(...n.path.map((q) => T.height(q[0], q[1]))) : T.height(n.out.x, n.out.z), path: path && n.path, outPad: (tu, r) => (path && Gr.plan(tu.o, tu.d, tu.w, [n.out.x, n.out.z]) ? Gr.walk(tu, [n.out.x, n.out.z]) : [sn(r.range(4.5, 6)), 4.5]) } }, { seed: T.seed, era: opts.era || T.era || 'I' }); };
    // (along its planned path; where that falls back or cuts deeper than 8 m, along the slope too, the better of the two)
    const deep = (res) => Math.max(...res.route.parts.filter((p) => p.kind === 'move' || p.kind === 'pad').flatMap((p) => p.m.boxes.filter((b) => b.kind === 'solid' && b.role !== 'wall').map((b) => ground((b.a[0] + b.a[3]) / 2, (b.a[2] + b.a[5]) / 2) - b.a[4])));
    const score = (res) => { const o = res.inst.ports.outs[0], d = deep(res); return (res.canonical ? 1e4 : 0) + (d > 8 ? 1e3 : 0) + (Math.hypot(o[0] - n.out.x, o[2] - n.out.z) > 3 ? 100 : 0) + d; };
    let res = make(!!n.path);
    if (n.path && (res.canonical || deep(res) > 8)) { const b = make(false); if (score(b) < score(res)) res = b; }
    const pieces = cutting(T, res, PA.hashInt(T.seed, PA.hashStr(id))).concat(Zs.emit(res, T)).filter(Boolean);
    return { res, pieces, at: { o: res.inputs.o, d: res.inputs.d, y: res.inputs.y }, n };
  }
  function placeGauge(T, H) {
    const g = T.graph.nodes.gauge.at, y = sy(g.y);
    H = H || gauge(T.seed, { o: [sn(g.x), sn(g.z)], y, era: T.era });
    const S = drafts(T, PA.hashInt(T.seed, 0x6a));
    S.box(H.o[0] - H.W - 3, H.o[0] + H.W + 3, y, y + 12, H.o[1] - H.D - 3, H.o[1] + H.D + 3, (D, x0, x1, z0, z1) => D.open(x0, x1, y, y + 12, z0, z1));
    const pcs = S.done(), Z = drafts(T, PA.hashInt(T.seed, 0x6b));
    for (const b of H.inst.boxes) Z.box(b.a[0], b.a[3], 0, 0, b.a[2], b.a[5], (D, x0, x1, z0, z1) => D.put(x0, x1, b.a[1], b.a[4], z0, z1, b.v || PA.Ruins.STONE + 2, false));
    Z.at(H.o[0], H.o[1]).props.push(...H.props);
    return { res: H, pieces: pcs.concat(Z.done()), at: { o: H.o, y } };
  }
  // the pieces put into the ruins' sites they belong to, in place of whatever the sites held (carvings first)
  function inject(T, pieces) {
    const touched = new Set();
    for (const R of pieces) {
      const si = Math.floor(R.x / SITE), sj = Math.floor(R.z / SITE), key = si + ',' + sj;
      if (!touched.has(key)) { T.ruins.sites.set(key, []); touched.add(key); }
      T.ruins.sites.get(key).push(R);
    }
    // (and every other site the pieces reach into, emptied of its own ruins)
    for (const R of pieces) for (let si = Math.floor(R.box.x0 / SITE); si <= Math.floor(R.box.x1 / SITE); si++) for (let sj = Math.floor(R.box.z0 / SITE); sj <= Math.floor(R.box.z1 / SITE); sj++) { const key = si + ',' + sj; if (!touched.has(key)) { T.ruins.sites.set(key, []); touched.add(key); } }
  }

  // ------------------------------------------------------------------ in the run
  // T2, T3, the lid lines, the Mine, the Gauge and their landmarks: one job of the harbour's, sliced by the region's queue;
  // stepped ways join the Fold, the zones, the Gauge and the fourth tier.
  const AXES = [[1, 0], [-1, 0], [0, 1], [0, -1]], ZT = () => PA.ZonesTown;
  const mids = (G) => Object.values(G.nodes).filter((n) => n.kind === 'zone' && n.in && n.out && (n.tier === 2 || n.tier === 3) && (PLACES[n.place] || n.place === 'mine')).sort((a, b) => a.in.y - b.in.y);
  const pt = (p) => [p.x, p.y, p.z];
  const overlap = (a, b, m) => Math.max(0, Math.min(a[3], b[3]) + m - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[5], b[5]) + m - Math.max(a[2], b[2]));
  // the xz overlap of a and a high room r over it, where a's top comes within 4.5 m of r's floor
  const under = (a, r, m) => (a[4] + 4.5 <= r[1] ? 0 : overlap(a, r, m));
  function bbox(bs) { const B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const b of bs) for (let k = 0; k < 3; k++) { B[k] = Math.min(B[k], b.a[k]); B[k + 3] = Math.max(B[k + 3], b.a[k + 3]); } return B; }
  // a place's zone from its way in along d: its way in and out where the ways meet it ([x, y, z], the heading there)
  function* aimG(T, n, d, era, at, from, reach) {
    const o = at ? at.o : [sn(n.in.x), sn(n.in.z)], y = at && at.y !== undefined && at.y !== null ? at.y : sy(T.height(o[0], o[1])), to = at ? at.to : [n.out.x, n.out.z];
    const res = yield* Zs.generate(withCrux(PLACES[n.place], n.inputs && n.inputs.crux), { o, d, to, y, base: y - 30 }, { seed: T.seed, era, from: from && from.res, reach });
    const pad = (role, k) => { const a = res.route.parts.find((p) => p.role === role).m.boxes[0].a, c = [(a[0] + a[3]) / 2, (a[2] + a[5]) / 2]; return { p: [d[0] ? (k * d[0] > 0 ? a[3] : a[0]) : sn(c[0]), a[4], d[1] ? (k * d[1] > 0 ? a[5] : a[2]) : sn(c[1])], d: [k * d[0], k * d[1]] }; };
    const room = bbox(res.inst.boxes.filter((b) => b.role !== 'floor'));
    return { res, d, o, y, to, kind: n.place, in: pad('in', -1), out: pad('out', 1), room, plan: res.ghost && res.ghost.length ? { room: bbox(res.inst.boxes.filter((b) => b.role !== 'floor').concat(res.ghost)), boxes: res.inst.boxes.concat(res.ghost) } : null };
  }
  // the yard edge of a hub ([x, z] middle, half sizes, top y) facing p, the heading out of it
  function edge(c, hw, hd, y, p) { const dx = p[0] - c[0], dz = p[2] - c[1], ax = Math.abs(dx) / hw > Math.abs(dz) / hd, d = ax ? [Math.sign(dx), 0] : [0, Math.sign(dz)]; return { p: [sn(ax ? c[0] + d[0] * hw : c[0]), y, sn(ax ? c[1] : c[1] + d[1] * hd)], d }; }
  // the Fold's yard edge facing p (on the engine shed's side, past it)
  function foldEdge(f, p) { const e = edge([f.x, f.z], 11, 11, f.y, p), d = f.shed || [1, 0]; if (e.d[0] === d[0] && e.d[1] === d[1]) e.p = [sn(f.x + d[0] * 11 - d[1] * 7), f.y, sn(f.z + d[1] * 11 + d[0] * 7)]; return e; }
  // of the ends es, the first a way from a has the run to rise to (a tread a half metre, and landings), else the furthest
  const roomy = (a, es) => { const run = (e) => Math.abs(e.p[0] - a.p[0]) + Math.abs(e.p[2] - a.p[2]); return es.find((e) => run(e) >= 2 * Math.abs(e.p[1] - a.p[1]) + 6) || es.reduce((b, e) => (run(e) > run(b) ? e : b)); };
  const foldEdges = (f, p) => [foldEdge(f, p), ...AXES.map((d) => foldEdge(f, [f.x + d[0] * 99, 0, f.z + d[1] * 99]))];
  // the ways' line from a (out of it along a.d) to b (into it along -b.d): two metres straight out of each, and between
  // the shortest way on a two-metre grid, round every footprint in keep ([x0, z0, x1, z1]) where it can be, turning seldom
  const lineBuf = { D: new Float64Array(0), F: new Int32Array(0), d(n) { if (this.D.length < n) this.D = new Float64Array(n); return this.D; }, f(n) { if (this.F.length < n) this.F = new Int32Array(n); return this.F; } };
  function line(a, b, keep) {
    const run = sn(Math.max(2, Math.abs(b.p[1] - a.p[1]) - Math.abs(b.p[0] - a.p[0]) - Math.abs(b.p[2] - a.p[2]) + 6)), A1 = [a.p[0] + a.d[0] * run, a.p[2] + a.d[1] * run], B1 = [b.p[0] + b.d[0] * 2, b.p[2] + b.d[1] * 2], C = 2, M = 40;
    const X0 = Math.min(A1[0], B1[0]) - M, Z0 = Math.min(A1[1], B1[1]) - M, nx = Math.ceil((Math.max(A1[0], B1[0]) + M - X0) / C), nz = Math.ceil((Math.max(A1[1], B1[1]) + M - Z0) / C);
    const ks = keep.filter((r) => r[0] < X0 + nx * C && X0 < r[2] && r[1] < Z0 + nz * C && Z0 < r[3]), blocked = new Uint8Array(nx * nz);
    for (const r of ks) for (let k = Math.max(0, Math.floor((r[1] - Z0) / C)); k < Math.min(nz, Math.ceil((r[3] - Z0) / C)); k++) for (let i = Math.max(0, Math.floor((r[0] - X0) / C)); i < Math.min(nx, Math.ceil((r[2] - X0) / C)); i++) blocked[k * nx + i] = 1;
    const cl = (v, n) => Math.max(0, Math.min(n - 1, v)), si = cl(Math.round((A1[0] - X0) / C), nx), sk = cl(Math.round((A1[1] - Z0) / C), nz), ti = cl(Math.round((B1[0] - X0) / C), nx), tk = cl(Math.round((B1[1] - Z0) / C), nz);
    // (and clear straight out of each end, ten metres)
    for (const e of [a, b]) for (let s = 0; s <= Math.max(10, run + 2); s += 1) { const i = Math.round((e.p[0] + e.d[0] * s - X0) / C), k = Math.round((e.p[2] + e.d[1] * s - Z0) / C); if (i >= 0 && i < nx && k >= 0 && k < nz) blocked[k * nx + i] = 0; }
    // (states by cell, heading and cells run since the last turn (to two); a step costs a cell, a turn three)
    const D = [[1, 0], [-1, 0], [0, 1], [0, -1]], N = nx * nz * 12, dist = lineBuf.d(N).fill(Infinity, 0, N), from = lineBuf.f(N).fill(-1, 0, N), QK = [], QV = [];
    const swap = (a, b) => { const k = QK[a], v = QV[a]; QK[a] = QK[b]; QV[a] = QV[b]; QK[b] = k; QV[b] = v; };
    const push = (s, d) => { let i = QK.length; QK.push(d); QV.push(s); while (i) { const p = (i - 1) >> 1; if (QK[p] <= QK[i]) break; swap(p, i); i = p; } };
    const pop = () => { const top = QV[0], lk = QK.pop(), lv = QV.pop(); if (QK.length) { QK[0] = lk; QV[0] = lv; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < QK.length && QK[l] < QK[m]) m = l; if (r < QK.length && QK[r] < QK[m]) m = r; if (m === i) break; swap(m, i); i = m; } } return top; };
    // (never back the way it came, nor turn again within two cells of a turn: a turn about is two cells across, clear of a way's width)
    const back = (g, h) => D[g][0] === -D[h][0] && D[g][1] === -D[h][1];
    const ha = a.d ? D.findIndex((q) => q[0] === a.d[0] && q[1] === a.d[1]) : -1;
    for (let h = 0; h < 4; h++) if (!(ha >= 0 && back(h, ha))) { const s = ((sk * nx + si) * 4 + h) * 3 + (ha < 0 || h === ha ? 2 : 0); dist[s] = 0; push(s, 0); }
    let end = -1;
    while (QK.length) {
      const d = QK[0], s = pop();
      if (d > dist[s]) continue;
      const r = s % 3, h = ((s - r) / 3) & 3, c = ((s - r) / 3) >> 2, i = c % nx, k = (c - i) / nx;
      if (i === ti && k === tk) { end = s; break; }
      for (let g = 0; g < 4; g++) {
        if (back(g, h) || (g !== h && r < 2)) continue;
        const I = i + D[g][0], K = k + D[g][1];
        if (I < 0 || K < 0 || I >= nx || K >= nz) continue;
        const t = ((K * nx + I) * 4 + g) * 3 + (g === h ? Math.min(2, r + 1) : 0), v = d + 1 + (g === h ? 0 : 3) + blocked[K * nx + I] * 60;
        if (v < dist[t]) { dist[t] = v; from[t] = s; push(t, v); }
      }
    }
    const cells = [];
    let hit = 0;
    for (let s = end; s >= 0; s = from[s]) { const c = Math.floor(s / 12), i = c % nx; hit += blocked[c] * C; cells.push([sn(X0 + i * C), sn(Z0 + ((c - i) / nx) * C)]); }
    cells.reverse();
    cells[0] = [sn(A1[0]), sn(A1[1])]; cells[cells.length - 1] = [sn(B1[0]), sn(B1[1])];
    // (the cells as axis-aligned legs: a step off the grid at either end made square)
    const ps = [[a.p[0], a.p[2]]];
    const to = (q) => { const l = ps[ps.length - 1]; if (q[0] !== l[0] && q[1] !== l[1]) ps.push([q[0], l[1]]); if (q[0] !== ps[ps.length - 1][0] || q[1] !== ps[ps.length - 1][1]) ps.push(q); };
    for (const q of cells) to(q);
    to([b.p[0], b.p[2]]);
    const out = [ps[0]];
    for (let i = 1; i < ps.length; i++) { const o = out[out.length - 1], q = ps[i], n = ps[i + 1]; if (n && ((o[0] === q[0] && q[0] === n[0]) || (o[1] === q[1] && q[1] === n[1]))) continue; out.push(q); }
    let len = 0;
    for (let i = 0; i + 1 < out.length; i++) len += Math.abs(out[i + 1][0] - out[i][0]) + Math.abs(out[i + 1][1] - out[i][1]);
    return { ps: out, len, hit };
  }
  // the footprints a way keeps off: every box of a zone (its cutting's floor too), a metre and a half round
  const prints = (bs) => bs.filter((b) => b.kind !== 'thin').map((b) => [b.a[0] - 1.5, b.a[2] - 1.5, b.a[3] + 1.5, b.a[5] + 1.5]);
  // the way built along a line: treads three metres wide, half a metre each, stepping half a metre toward b's height
  // the treads along a line, half a metre each: their corners c and e, their middles, and whether a landing beside a
  // corner (level for a metre and a half each side of it, which the legs' treads meet on)
  function treads(ln) {
    const ps = ln.ps, out = [];
    for (let i = 0; i + 1 < ps.length; i++) {
      const [ax, az] = ps[i], [bx, bz] = ps[i + 1], L = Math.abs(bx - ax) + Math.abs(bz - az), ux = Math.sign(bx - ax), uz = Math.sign(bz - az);
      for (let s = 0; s < L - 1e-6; s += XZ) {
        const x = ax + ux * s, z = az + uz * s, c = [ux ? Math.min(x, x + ux * XZ) : x - 1.5, uz ? Math.min(z, z + uz * XZ) : z - 1.5], e = [ux ? c[0] + XZ : x + 1.5, uz ? c[1] + XZ : z + 1.5];
        out.push({ c, e, x: x + ux * XZ / 2, z: z + uz * XZ / 2, landing: (i && s < 1.5) || (i + 2 < ps.length && s > L - 2), start: !i || (i === 1 && s < 1.5) });
      }
    }
    return out;
  }
  // the way built along a line: treads three metres wide, stepping half a metre toward b's height
  // the heights of a way's treads (ts) from y0 to yb: each half a metre toward the next height marks asks ([tread, y]),
  // or b's; level on a landing and, where ways share a's end and there is room, out of it (so they part at its height), but not where what is left is only enough for the stair; on another way's tread a step
  // off (prior), where that leaves the treads to reach the height asked
  function heights(ts, y0, yb, prior, marks) {
    const N = ts.length, ms = [...(marks || [])].sort((p, q) => p[0] - q[0]), out = [];
    let y = y0, mi = 0;
    ts.forEach((t, n) => {
      while (mi < ms.length && ms[mi][0] < n) mi++;
      const [gn, gy] = mi < ms.length ? ms[mi] : [N - 1, yb], left = gn - n + 1;
      if (Math.abs(gy - y) > 1e-6 && (left <= Math.abs(gy - y) / 0.5 + 1 || !(t.landing || t.start))) y = sy(y + Math.sign(gy - y) * Math.min(0.5, Math.abs(gy - y)));
      const o = prior && !(mi < ms.length && ms[mi][0] === n) ? prior(t.c, t.e, n ? out[n - 1] : y0) : null;
      if (o !== null && o !== y && Math.abs(gy - o) / 0.5 + 2 <= left - 1) y = o;
      out.push(y);
    });
    return out;
  }
  function way(ops, a, b, ln, ground, prior, marks, shared) {
    const ts = treads(ln).map((t) => (shared ? t : Object.assign(t, { start: false }))), hs = heights(ts, a.p[1], b.p[1], prior, marks), run = [];
    let y = a.p[1];
    ts.forEach((t, n) => {
      const { c, e } = t;
      let g = -1e9;
      for (const [u, v] of [[c[0], c[1]], [e[0], e[1]], [(c[0] + e[0]) / 2, (c[1] + e[1]) / 2]]) g = Math.max(g, ground(u, v));
      y = hs[n];
      ops.air.push([c[0], y, c[1], e[0], sy(Math.max(g, y) + 2.5), e[1]]);
      // (over the ground by more than three metres, a deck a metre deep, which a way under it can pass)
      ops.fill.push([c[0], y - g > 3 ? y - 1 : sy(Math.min(g, y) - 2), c[1], e[0], y, e[1]]);
      run.push([t.x, y, t.z]);
    });
    return { from: a.p, to: b.p, pts: run, end: y, len: ln.len, through: ln.hit };
  }
  // Ways built into B between [a, b, at] ends ({ p: [x, y, z], d: the heading out of it }), each kept off keep's
  // footprints ([x0, z0, x1, z1]) and the ways before it but where they meet; every way's air before any way's treads,
  // so none cuts another's. Where one crosses another 3 m and more over it, it bridges it on a deck; where it cuts
  // under one of spare's treads ([x0, z0, x1, z1, y], ways built before), that tread is laid again over it; under a box
  // of lids (the high rooms and decks), its air stops short of that box's floor.
  function* join(T, B, todo, keep, height, spare, lids) {
    const ops = { air: [], fill: [] }, out = [], by = [];
    height = height || ((x, z) => T.height(x, z));
    // (the treads laid so far, and spare's, by 2 m cell: [x0, z0, x1, z1, y])
    const laid = new Map(), lay = (q) => { for (let i = Math.floor(q[0] / 2); i * 2 < q[2]; i++) for (let k = Math.floor(q[1] / 2); k * 2 < q[3]; k++) { const key = i * 65536 + k; if (!laid.has(key)) laid.set(key, []); laid.get(key).push(q); } };
    for (const s of spare || []) lay(s);
    const prior = (c, e, y) => { let o = null; for (let i = Math.floor(c[0] / 2); i * 2 < e[0]; i++) for (let k = Math.floor(c[1] / 2); k * 2 < e[1]; k++) for (const q of laid.get(i * 65536 + k) || []) if (q[0] < e[0] && c[0] < q[2] && q[1] < e[1] && c[1] < q[3] && Math.abs(q[4] - y) <= 0.5 && (o === null || Math.abs(q[4] - y) < Math.abs(o - y))) o = q[4]; return o; };
    // (the ways into one end, the steepest first; each after it ends on the first tread of one before it into that end
    // it can reach the height of, and goes on along it)
    const kb = (b) => b.p.map((v) => Math.round(v * 4)).join(), steep = ([a, b]) => Math.abs(b.p[1] - a.p[1]) / Math.max(1, Math.abs(b.p[0] - a.p[0]) + Math.abs(b.p[2] - a.p[2])), into = new Map();
    const slots = new Map();
    todo.forEach((t, i) => { const k = kb(t[1]); if (!slots.has(k)) slots.set(k, []); slots.get(k).push(i); });
    const order = todo.slice();
    for (const is of slots.values()) { const ts = is.map((i) => todo[i]).sort((p, q) => steep(q) - steep(p)); is.forEach((i, n) => { order[i] = ts[n]; }); }
    const onto = (a, b, ln) => {
      const prev = into.get(kb(b)) || [];
      if (!prev.length) return null;
      let n = 0;
      for (let i = 0; i + 1 < ln.ps.length; i++) {
        const [ax, az] = ln.ps[i], [bx, bz] = ln.ps[i + 1], L = Math.abs(bx - ax) + Math.abs(bz - az), ux = Math.sign(bx - ax), uz = Math.sign(bz - az);
        for (let s = 0; s < L - 1e-6; s += XZ, n++) {
          const x = ax + ux * (s + XZ / 2), z = az + uz * (s + XZ / 2), c = prev.flatMap((w) => w.cells).find((q) => x > q[0] && x < q[2] && z > q[1] && z < q[3]);
          if (!c || Math.abs(c[4] - a.p[1]) / 0.5 + 1 > n) continue;
          const p = [ax + ux * (s + XZ), az + uz * (s + XZ)];
          return { b: { p: [p[0], c[4], p[1]], d: b.d }, ln: { ps: ln.ps.slice(0, i + 1).concat([p]), len: (n + 1) * XZ, hit: ln.hit } };
        }
      }
      return null;
    };
    // (where a way would cross the treads before it neither at their height nor three metres off it: at a height that is,
    // where it can get there and on to its end)
    const ends = [], close = (q, p) => Math.max(q[0] - p[0], p[0] - q[2], q[1] - p[2], p[2] - q[3]) < 4, crossed = (c, e, a, b0) => { const ys = []; for (let i = Math.floor(c[0] / 2); i * 2 < e[0]; i++) for (let k = Math.floor(c[1] / 2); k * 2 < e[1]; k++) for (const q of laid.get(i * 65536 + k) || []) if (q[0] < e[0] && c[0] < q[2] && q[1] < e[1] && c[1] < q[3] && (q[5] === undefined ? !close(q, a.p) && !close(q, b0.p) : ends[q[5]][0] !== kb(a) && ends[q[5]][1] !== kb(b0))) ys.push(q[4]); return ys; };
    const fits = (y, ys) => ys.every((o) => Math.abs(y - o) < 0.01 || Math.abs(y - o) >= 3 - 1e-6);
    const marksOf = (a, b, ln, b0) => {
      const ts = treads(ln), N = ts.length, Y = ts.map((t) => crossed(t.c, t.e, a, b0)), marks = new Map(), gave = new Set();
      for (let it = 0; it < 24; it++) {
        const hs = heights(ts, a.p[1], b.p[1], prior, marks), n = hs.findIndex((y, k) => !gave.has(k) && !marks.has(k) && Y[k].length && !fits(y, Y[k]));
        if (n < 0) break;
        let n0 = -1, y0 = a.p[1];
        for (const [k, v] of marks) if (k < n && k > n0) { n0 = k; y0 = v; }
        const lo = Math.max(y0 - 0.5 * (n - n0), b.p[1] - 0.5 * (N - 1 - n)), hi = Math.min(y0 + 0.5 * (n - n0), b.p[1] + 0.5 * (N - 1 - n));
        const cs = Y[n].flatMap((o) => [o, Math.max(lo, o + 3), Math.min(hi, o - 3)]).map(sy).filter((v) => v >= lo - 1e-6 && v <= hi + 1e-6 && fits(v, Y[n]));
        if (!cs.length || [...marks.keys()].some((k) => k > n)) { gave.add(n); continue; }
        marks.set(n, cs.reduce((p, q) => (Math.abs(q - hs[n]) < Math.abs(p - hs[n]) ? q : p)));
      }
      return marks;
    };
    // (a line shorter than its rise: a switchback from a first, out along a's heading, legs ten metres long and four
    // apart, turned to the side that runs into least, then on to b)
    const inKeep = (x, z) => keep.some((r) => x > r[0] && x < r[2] && z > r[1] && z < r[3]);
    const zig = (a, b) => {
      const ln = line(a, b, keep), dy = Math.abs(b.p[1] - a.p[1]);
      if (ln.len >= dy + 1) return ln;
      const n = Math.ceil((dy + 6 - ln.len) / 12) + 1;
      let best = null;
      for (const u of a.d && (a.d[0] || a.d[1]) ? [a.d] : AXES) for (const k of [1, -1]) {
        const v = [-u[1] * k, u[0] * k], ps = [[a.p[0], a.p[2]]];
        let d = u, hit = 0;
        for (let i = 0; i < n; i++) {
          const q = ps[ps.length - 1];
          for (let m = 1; m <= 10; m++) if (inKeep(q[0] + d[0] * m, q[1] + d[1] * m)) hit++;
          ps.push([q[0] + d[0] * 10, q[1] + d[1] * 10]);
          if (i + 1 < n) { const r = ps[ps.length - 1]; ps.push([r[0] + v[0] * 4, r[1] + v[1] * 4]); d = [-d[0], -d[1]]; }
        }
        const e = ps[ps.length - 1], legs = ps.slice(0, -2).map((p, i) => { const q = ps[i + 1]; return [Math.min(p[0], q[0]) - 2, Math.min(p[1], q[1]) - 2, Math.max(p[0], q[0]) + 2, Math.max(p[1], q[1]) + 2]; }), l2 = line({ p: [e[0], a.p[1], e[1]], d }, b, keep.concat(legs)), l = { ps: ps.concat(l2.ps.slice(1)), len: n * 10 + (n - 1) * 4 + l2.len, hit: hit + l2.hit };
        if (l.len >= dy + 1 && (!best || l.hit < best.hit)) best = l;
      }
      return best || ln;
    };
    for (const [a, b0, at] of order) {
      const n0 = ops.air.length, ln0 = zig(a, b0), m = onto(a, b0, ln0), b = m ? m.b : b0, ln = m ? m.ln : ln0, w = way(ops, a, b, ln, height, prior, marksOf(a, b, ln, b0), order.filter((o) => kb(o[0]) === kb(a)).length > 1 && ln.len >= 2 * Math.abs(b.p[1] - a.p[1]) + 10);
      ends.push([kb(a), kb(b0)]);
      if (!into.has(kb(b0))) into.set(kb(b0), []);
      into.get(kb(b0)).push(w);
      for (let i = n0; i < ops.air.length; i++) { const q = ops.air[i]; lay([q[0], q[2], q[3], q[5], q[1], ends.length - 1]); }
      w.at = at; w.cells = ops.air.slice(n0).map((q) => [q[0], q[2], q[3], q[5], q[1]]); out.push(w);
      for (let i = n0; i < ops.air.length; i++) by.push(out.length);
      for (let i = 0; i + 1 < ln.ps.length; i++) { const [p, q] = [ln.ps[i], ln.ps[i + 1]]; if (Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) > 8) keep.push([Math.min(p[0], q[0]) - 2, Math.min(p[1], q[1]) - 2, Math.max(p[0], q[0]) + 2, Math.max(p[1], q[1]) + 2]); }
      yield 'way';
    }
    const idx = new Map(), keys = (q, f) => { for (let i = Math.floor(q[0] / 2); i * 2 < q[3]; i++) for (let k = Math.floor(q[2] / 2); k * 2 < q[5]; k++) f(i * 65536 + k); };
    ops.air.forEach((q, n) => keys(q, (key) => { if (!idx.has(key)) idx.set(key, []); idx.get(key).push(n); }));
    const near = (q, f) => { const seen = new Set(); keys(q, (key) => { for (const m of idx.get(key) || []) if (!seen.has(m)) { seen.add(m); const r = ops.air[m]; if (r[0] < q[3] && q[0] < r[3] && r[2] < q[5] && q[2] < r[5]) f(m); } }); };
    ops.air.forEach((q, n) => near(q, (m) => { if (by[m] !== by[n] && ops.air[m][1] <= q[1] - 3) ops.fill[n][1] = Math.max(ops.fill[n][1], Math.min(ops.air[m][1] + 2.5, q[1] - 1)); }));
    const again = [];
    for (const s of spare || []) { const q = [s[0], s[4], s[1], s[2], s[4], s[3]]; let cut = false; near(q, (m) => { const y = ops.air[m][1]; if (y >= s[4] + 3) ops.fill[m][1] = Math.max(ops.fill[m][1], Math.min(s[4] + 2.5, y - 1)); else if (y <= s[4] - 3) cut = true; }); if (cut) again.push(s); }
    for (const q of ops.air) for (const r of lids || []) if (r[1] > q[1] + 4 && r[0] < q[3] && q[0] < r[3] && r[2] < q[5] && q[2] < r[5]) q[4] = Math.max(q[1] + 2.5, Math.min(q[4], sy(r[1] - 1.5)));
    for (const q of ops.air) B.put(q, PA.Ruins.AIR);
    for (const q of ops.fill) B.put(q, PA.Ruins.STONE + 3);
    for (const s of again) { B.put([s[0], s[4] - 0.5, s[1], s[2], s[4], s[3]], PA.Ruins.STONE + 3); B.put([s[0], s[4], s[1], s[2], s[4] + 2.5, s[3]], PA.Ruins.AIR); }
    return out;
  }
  // the whole job: { pieces, zones (by node), gauge, ways, areas, ms }
  function* build(T) {
    const hm = new Map(), height = (x, z) => { const k = Math.round(x * 2) * 131072 + Math.round(z * 2); let v = hm.get(k); if (v === undefined) hm.set(k, (v = T.height(x, z))); return v; };
    const t0 = Date.now(), G = T.graph, ns = mids(G), ground = height, zones = new Map(), pieces = [], ways = [], H = T.harbour;
    const fo = T.fold || G.nodes.fold.at, ga = G.nodes.gauge.at, gy = sy(ga.y);
    yield 'gauge';
    const gh = gauge(T.seed, { o: [sn(ga.x), sn(ga.z)], y: gy, era: T.era }), hj = H && H.zones && H.zones.jobs.find((j) => j.key === 'hill'), hill = hj ? yield* H.zones.full(hj) : null;
    yield 'gauge';
    let cut = [];
    const gEdge0 = (p) => { const es = [edge(gh.o, gh.W, gh.D, gy, p), ...AXES.map((d) => edge(gh.o, gh.W, gh.D, gy, [gh.o[0] + d[0] * 99, gy, gh.o[1] + d[1] * 99]))], ok = es.filter((e) => !cut.some((r) => e.p[0] + e.d[0] * 3 > r[0] && e.p[0] + e.d[0] * 3 < r[2] && e.p[2] + e.d[1] * 3 > r[1] && e.p[2] + e.d[1] * 3 < r[3])); return ok.length ? roomy({ p }, ok) : es[0]; }, nf = (n) => (Math.hypot(n.in.x - fo.x, n.in.z - fo.z) < 14 ? fo : null), foldYard = [fo.x - 11, fo.z - 11, fo.x + 11, fo.z + 11], gaugeYard = [gh.o[0] - gh.W - 6, gh.o[1] - gh.D - 6, gh.o[0] + gh.W + 6, gh.o[1] + gh.D + 6];
    const SHORT = 40, keep = [foldYard, gaugeYard, ...(hill ? hill.res.flatMap((q) => prints(q.inst.boxes)) : [])], rooms = [], spans = [];
    // (the high tiers' rooms, as their own work chooses them, kept clear too)
    const HI = PA.ZonesHigh && !PA.ZonesHigh.off ? T.high || (T.high = new PA.ZonesHigh.High(T, true)) : null;
    while (HI && !HI.pick) { if (HI.it.next().done) break; yield 'high'; }
    // (and the first tier's ways, which the second's are laid over)
    const hw = ((hill && hill.ways) || []).flatMap((w) => w.pts.filter((q, i) => i % 4 === 0).map((q) => [q[0] - 2.5, q[2] - 2.5, q[0] + 2.5, q[2] + 2.5]));
    keep.push(...hw);
    const tall = HI && HI.pick ? [...HI.pick.values()].flatMap((c) => [c.room, ...(c.decks || [])]) : [], high = [].concat(hill ? hill.res.map((q) => bbox(q.inst.boxes)) : [], hw.map((r) => [r[0], 0, r[1], r[2], 0, r[3]]));
    cut = HI && HI.pick ? [...HI.pick.values()].map((c) => (c.decks || []).reduce((B, d) => [Math.min(B[0], d[0] - 3), Math.min(B[1], d[2] - 3), Math.max(B[2], d[3] + 3), Math.max(B[3], d[5] + 3)], [c.room[0], c.room[2], c.room[3], c.room[5]])) : [];
    keep.push(...cut, ...(T.landmarks || []).filter((L) => !L.high).flatMap((L) => ((L.plan || L).solids || []).map((q) => [q.a[0] - 1.5, q.a[2] - 1.5, q.a[3] + 1.5, q.a[5] + 1.5])));
    const clear = (x, z, d) => { for (let k = 0; k < 80 && cut.some((r) => x > r[0] && x < r[2] && z > r[1] && z < r[3]); k++) { x += d[0]; z += d[1]; } return [sn(x), sn(z)]; };
    const exit = (n) => { const d = Math.abs(n.out.x - n.in.x) > Math.abs(n.out.z - n.in.z) ? [-Math.sign(n.out.x - n.in.x), 0] : [0, -Math.sign(n.out.z - n.in.z)], [x, z] = clear(n.out.x, n.out.z, d); return { p: [x, sy(ground(x, z)), z], d }; };
    for (const n of ns) {
      if (n.place === 'mine') {
        // (its shaft at its way in, or back from the riser or to a side of it, where the riser leaves the Mine room)
        let P = null;
        const d = Math.abs(n.out.x - n.in.x) > Math.abs(n.out.z - n.in.z) ? [Math.sign(n.out.x - n.in.x), 0] : [0, Math.sign(n.out.z - n.in.z)];
        for (const [b, l] of [[0, 0], [-15, 0], [-30, 0], [0, 24], [0, -24], [-15, 24], [-15, -24], [-30, 24], [-30, -24], [-45, 0], [0, 48], [0, -48]]) {
          const m = Object.assign({}, n, { in: { x: n.in.x + d[0] * b - d[1] * l, y: n.in.y, z: n.in.z + d[1] * b + d[0] * l } }), far = [m.in.x + d[0] * 60, 0, m.in.z + d[1] * 60];
          if (hw.some((r) => overlap([Math.min(m.in.x, far[0]) - 15, 0, Math.min(m.in.z, far[2]) - 15, Math.max(m.in.x, far[0]) + 15, 0, Math.max(m.in.z, far[2]) + 15], [r[0], 0, r[1], r[2], 0, r[3]], 0) > 0)) continue;
          for (let k = 0; k < 4 && !P; k++) { P = yield* PA.ZonesMine.placeG(T, m, T.seed + k); if (P && (hw.some((r) => overlap(bbox(P.res.inst.boxes), [r[0], 0, r[1], r[2], 0, r[3]], 2) > 0) || tall.some((r) => under(bbox(P.res.inst.boxes), r, 0) > 0))) P = null; }
          if (P) break;
        }
        if (P) {
          const o = P.res.inst.ports.outs[0], room = bbox(P.res.inst.boxes);
          zones.set(n.id, { kind: 'mine', mine: P, d: P.d, in: { p: [sn(P.head.x - P.d[0] * 6.5), P.head.y, sn(P.head.z - P.d[1] * 6.5)], d: [-P.d[0], -P.d[1]] }, out: { p: [sn(o[0]), sy(o[1]), sn(o[2])], d: [-P.d[0], -P.d[1]] }, room });
          rooms.push(room); keep.push([room[0], room[2], room[3], room[5]]);
          pieces.push(...P.pieces);
          continue;
        }
      }
      // (at its way in, or out of the Fold's yard; along the heading least buried whose way out leaves least to climb to
      // its exit, the Gauge's yard for the lid lines, clear of the zones about it)
      const node = n.place === 'mine' ? Object.assign({}, n, { place: 'rifts' }) : n, ex = exit(n), lid = n.next.includes('gauge');
      const yards = [[foldYard[0], 0, foldYard[1], foldYard[2], 0, foldYard[3]], [gaugeYard[0], 0, gaugeYard[1], gaugeYard[2], 0, gaugeYard[3]]];
      const cands = [];
      for (const d of AXES) {
        const o = nf(n) ? [sn(fo.x + d[0] * 13), sn(fo.z + d[1] * 13)] : [sn(n.in.x), sn(n.in.z)], at = { o, to: [o[0] + n.out.x - n.in.x, o[1] + n.out.z - n.in.z] };
        const z = yield* aimG(T, node, d, 'G', at), ps = prints(z.res.inst.boxes);
        for (const k of [0, 16, -16, 32, -32, 48, -48, 64, -64, 80, -80, 96, -96]) {
          const f = [sn(d[1] * k), sn(-d[0] * k)], room = [z.room[0] + f[0], z.room[1], z.room[2] + f[1], z.room[3] + f[0], z.room[4], z.room[5] + f[1]], out = { p: [z.out.p[0] + f[0], z.out.p[1], z.out.p[2] + f[1]], d: z.out.d }, gx = lid ? gEdge0(out.p).p : ex.p;
          const ln = line(out, { p: gx, d: [0, 0] }, keep.concat(ps.map((q) => [q[0] + f[0], q[1] + f[1], q[2] + f[0], q[3] + f[1]])));
          const deep = [out.p, [(room[0] + room[3]) / 2, out.p[1], (room[2] + room[5]) / 2]].reduce((c, q) => c + Math.max(0, ground(q[0], q[2]) - q[1] - 8), 0);
          const cost = 4 * deep + 8 * Math.abs(ground(at.o[0] + f[0], at.o[1] + f[1]) - (nf(n) ? fo.y : n.in.y)) + Math.abs(k) + ln.len + 10 * ln.hit + 3 * Math.max(0, Math.abs(gx[1] - out.p[1]) - ln.len + 2) + rooms.reduce((c, r) => c + 200 * overlap(room, r, 3), 0) + yards.concat(high).reduce((c, r) => c + 20 * overlap(room, r, 3), 0) + tall.reduce((c, r) => c + 20 * under(room, r, 3) + 1e4 * under(room, r, 0), 0);
          cands.push({ cost, d, at: { o: [at.o[0] + f[0], at.o[1] + f[1]], to: [at.to[0] + f[0], at.to[1] + f[1]], y: z.y }, room });
          yield 'aim';
        }
        yield 'aim';
      }
      // (made in its era, whose dress can reach further than the draw: the next best where that meets a high room)
      cands.sort((a, b) => a.cost - b.cost);
      // (the cheapest whose dress meets no high room nor zone before it, its reach past the draw learnt from those tried; else the cheapest)
      let z = null, first = null, tries = 0;
      const bad = (q) => tall.some((r) => under(q, r, 0) > 0) || rooms.concat(spans).some((r) => overlap(q, r, 0) > 0), g = [0, 0, 0, 0, 0, 0], grown = (r) => r.map((v, i) => v + (i < 3 ? -g[i] : g[i]));
      for (const c of cands) {
        if (first && bad(grown(c.room))) continue;
        if (++tries > 16) break;
        const zi = T.era && T.era !== 'I' && !(PA.kitOf && PA.kitOf(T.era).plans) ? yield* aimG(T, node, c.d, 'I', c.at, null, true) : null; z = yield* aimG(T, node, c.d, T.era || 'I', c.at, zi); z.cost = c.cost; first = first || z;
        const reach = [(z.plan || z).room, z.room, bbox(z.res.inst.boxes)].concat(zi ? [zi.room] : []);
        for (const r of reach) for (let i = 0; i < 6; i++) g[i] = Math.max(g[i], i < 3 ? c.room[i] - r[i] : r[i] - c.room[i]);
        if (!reach.some(bad)) break;
        z = null;
      }
      z = z || first;
      zones.set(n.id, z);
      spans.push(bbox(z.res.inst.boxes));
      rooms.push((z.plan || z).room); keep.push(...prints((z.plan || z.res.inst).boxes));
      pieces.push(...(yield* cuttingG(T, z.res, PA.hashInt(T.seed, PA.hashStr(n.id)), tall)));
    }
    // the ways: each way out to its node's exit and on from there, from the Fold's yard and from the Gauge's to each way
    // in within a short walk, and from each lid line to the Gauge's yard
    const B = new (ZT().Build)(T, PA.hashInt(T.seed, 0x3a1d), 'mid'), gEdge = gEdge0, todo = [];
    const inOf = (id) => { if (zones.has(id)) return zones.get(id).in; const m = G.nodes[id], p = [sn(m.in.x), sy(m.in.y), sn(m.in.z)], ax = Math.abs(p[0] - ga.x) > Math.abs(p[2] - ga.z), dd = ax ? [-Math.sign(p[0] - ga.x), 0] : [0, -Math.sign(p[2] - ga.z)]; return { p: [p[0] + dd[0] * 2.5, p[1], p[2] + dd[1] * 2.5], d: dd }; };
    const hop = (a, id, from) => { const b = inOf(id), m = G.nodes[id]; if (Math.abs(a.p[0] - b.p[0]) + Math.abs(a.p[2] - b.p[2]) > 3 && (!from || Math.hypot(from.x - m.in.x, from.z - m.in.z) <= SHORT)) todo.push([a, b, id]); };
    for (const n of ns) {
      const z = zones.get(n.id), ex = exit(n);
      if (n.next.includes('gauge')) { todo.push([z.out, gEdge(z.out.p), 'gauge']); continue; }
      const lane = n.next.filter((b) => zones.has(b) && Math.hypot(G.nodes[b].in.x - n.out.x, G.nodes[b].in.z - n.out.z) <= SHORT);
      if (lane.length === 1 && n.next.filter((b) => zones.has(b)).length === 1) { todo.push([z.out, inOf(lane[0]), lane[0]]); continue; }
      if (Math.abs(z.out.p[0] - ex.p[0]) + Math.abs(z.out.p[2] - ex.p[2]) > 3) todo.push([z.out, ex, n.id]);
      // (straight from the zone's way out where a next zone's way in lies nearer it than the exit, and within two short walks)
      const far = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]);
      for (const b of n.next) if (zones.has(b)) { const bi = inOf(b); if (far(z.out.p, bi.p) < far(ex.p, bi.p) && far(z.out.p, bi.p) <= 2 * SHORT) todo.push([z.out, bi, b]); else hop({ p: ex.p, d: ex.d.map((v) => -v) }, b, n.out); }
    }
    const used = [], met = (e) => ((hill && hill.ways) || []).map((w) => w.to).concat(used).some((p) => Math.hypot(p[0] - e.p[0], p[2] - e.p[2]) < 8);
    const blocked = (e) => { let n = 0; for (let s = 1; s <= 10; s++) { const x = e.p[0] + e.d[0] * s, z = e.p[2] + e.d[1] * s; if (keep.slice(2).some((r) => x > r[0] && x < r[2] && z > r[1] && z < r[3])) n++; } return n; };
    const free = (e) => { if (met(e)) return false; for (let s = 1; s <= 10; s++) { const x = e.p[0] + e.d[0] * s, z = e.p[2] + e.d[1] * s; if (keep.slice(2).some((r) => x > r[0] && x < r[2] && z > r[1] && z < r[3])) return false; } return true; };
    const fEdge = (p) => { const es = foldEdges(fo, p); return es.find(free) || es.filter((e) => !met(e)).sort((a, b) => blocked(a) - blocked(b))[0] || es[0]; };
    for (const b of G.nodes.fold.next) if (zones.has(b)) { const e = fEdge(zones.get(b).in.p); used.push(e.p); hop(e, b); }
    const inYard = (m) => m.x > gaugeYard[0] && m.x < gaugeYard[2] && m.z > gaugeYard[1] && m.z < gaugeYard[3];
    for (const b of G.nodes.gauge.next) if (!inYard(G.nodes[b].in)) hop(gEdge(pt(G.nodes[b].in)), b);
    const W = new (ZT().Build)(T, PA.hashInt(T.seed, 0x3a1f), 'mid');
    ways.push(...(yield* join(T, W, todo, keep, height, ((hill && hill.ways) || []).flatMap((w) => w.cells || []).concat(hill ? hill.res.flatMap((q) => q.stairCells || []) : []), tall)));
    const LS = (T.landmarks || []).filter((L) => L.zone === 'gauge' || zones.has(L.zone)), kits = LS.flatMap((L) => ZT().dressLand(B, L));
    yield 'landmarks';
    pieces.push(...(yield* B.piecesG({ id: 'mid' })), ...kits);
    yield 'landmarks';
    for (const z of zones.values()) {
      if (z.kind === 'mine') continue;
      pieces.push(...(yield* Zs.emitG(z.res, T, true)).filter(Boolean));
      z.res.grid = null; z.res.greybox = null; z.res.greyReport = null;
    }
    const g = placeGauge(T, gh), O = new (ZT().Build)(T, PA.hashInt(T.seed, 0x3a1e), 'mid');
    // (open down to each fourth-tier way in its yard)
    for (const b of G.nodes.gauge.next) {
      const m = G.nodes[b].in, x = sn(m.x), z = sn(m.z), y = sy(m.y);
      if (!inYard(m)) continue;
      O.put([x - 3, y, z - 3, x + 3, gy + 3, z + 3], PA.Ruins.AIR);
      // (and steps down into it from the yard's middle side)
      const d = Math.abs(gh.o[0] - x) > Math.abs(gh.o[1] - z) ? [Math.sign(gh.o[0] - x), 0] : [0, Math.sign(gh.o[1] - z) || 1], pts = [];
      for (let k = 1; y + k * 0.5 < gy - 1e-6; k++) {
        const s0 = 2.5 + k * 0.5, a = [x + d[0] * s0, z + d[1] * s0], b = [x + d[0] * (s0 + 0.5), z + d[1] * (s0 + 0.5)], q = [d[0] ? Math.min(a[0], b[0]) : x - 1, 0, d[1] ? Math.min(a[1], b[1]) : z - 1, d[0] ? Math.max(a[0], b[0]) : x + 1, 0, d[1] ? Math.max(a[1], b[1]) : z + 1];
        O.put([q[0], y + k * 0.5, q[2], q[3], gy + 3, q[5]], PA.Ruins.AIR);
        O.put([q[0], y - 2, q[2], q[3], y + k * 0.5, q[5]], PA.Ruins.STONE + 3);
        pts.unshift([x + d[0] * (s0 + 0.25), y + k * 0.5, z + d[1] * (s0 + 0.25)]);
      }
      if (pts.length) ways.push({ from: [x + d[0] * (2.75 + pts.length * 0.5), gy, z + d[1] * (2.75 + pts.length * 0.5)], to: [x, y, z], pts: pts.concat([[x, y, z]]), end: y, len: pts.length / 2, through: 0, at: b });
    }
    pieces.push(...g.pieces, ...(yield* W.piecesG({ id: 'mid' })), ...(yield* O.piecesG({ id: 'mid' })));
    const areas = [...rooms.map((r) => ({ x0: r[0] - 3, x1: r[3] + 3, z0: r[2] - 3, z1: r[5] + 3 })), { x0: gaugeYard[0], x1: gaugeYard[2], z0: gaugeYard[1], z1: gaugeYard[3] }, ...ways.map((w) => { const xs = w.pts.map((q) => q[0]), zs = w.pts.map((q) => q[2]); return { x0: Math.min(...xs) - 2, x1: Math.max(...xs) + 2, z0: Math.min(...zs) - 2, z1: Math.max(...zs) + 2 }; })];
    return (T.mid = { pieces, zones, gauge: g, ways, areas, ms: Date.now() - t0 });
  }
  // the job, in the harbour's lazy jobs and the region's queue (after the high tiers'); reaching wherever its zones and
  // ways can, round each place's way in and out (a zone crowded off its own ground by the high rooms can stand well
  // off its node: seed 1013's woods, its way, 150 m)
  const REACH = 150;
  function attach(T) {
    const H = T.harbour, G = T.graph;
    if (ZonesMid.off || !H || !H.zones || !G || !G.nodes.gauge || H.zones.jobs.some((j) => j.key === 'mid')) return null;
    const ns = mids(G), ga = G.nodes.gauge.at;
    if (!ns.length) return null;
    const rs = ns.map((n) => ({ x0: Math.min(n.in.x, n.out.x) - REACH, x1: Math.max(n.in.x, n.out.x) + REACH, z0: Math.min(n.in.z, n.out.z) - REACH, z1: Math.max(n.in.z, n.out.z) + REACH })).concat([{ x0: ga.x - 60, x1: ga.x + 60, z0: ga.z - 60, z1: ga.z + 60 }]);
    const rect = { x0: Math.min(...rs.map((q) => q.x0)), x1: Math.max(...rs.map((q) => q.x1)), z0: Math.min(...rs.map((q) => q.z0)), z1: Math.max(...rs.map((q) => q.z1)) };
    const j = H.zones.add('mid', rect, 3, () => build(T));
    j.hit = (x0, z0, x1, z1) => rs.some((q) => q.x0 < x1 && x0 < q.x1 && q.z0 < z1 && z0 < q.z1);
    // (while the job is being done by the planner, stream.js, only ground this near its places is kept waiting for it:
    // further out a tile is grown without, and grown again if the job turns out to have put something there)
    const NEAR = REACH - 60;
    j.near = (x0, z0, x1, z1) => rs.some((q) => q.x0 + NEAR < x1 && x0 < q.x1 - NEAR && q.z0 + NEAR < z1 && z0 < q.z1 - NEAR);
    T.zoneJobs = (T.zoneJobs || []).concat([j]);
    return j;
  }

  const ZonesMid = { PLACES, floor, spec, withCrux, gauge, anchors, SHAPES, LOOK, place, placeGauge, inject, frameOf, build, attach, mids, join, edge, foldEdge, foldEdges, roomy, prints, off: false };
  PA.ZonesMid = ZonesMid;
})(typeof globalThis !== 'undefined' ? globalThis : this);
