// zones_hill.js — Tier 1 (design v4 §8.4): from the lip of the Town Cliff up the first stretch to the Fold. Three
// places: the Quarry (benches cut back into the riser, stone and a steam crane), the Overhang (iron rungs and plate
// under a cableway pylon) and the Haul Road (wagons and a hull on its bogie); each a zone fitted to its bench as the
// town's ways are, its crux at the foot of the stretch cliff. Then the Fold: the railhead on the lip, a turntable yard
// with an engine shed, where the run is (for now) won. Pure.
(function (root) {
  'use strict';
  const PA = root.PA, ZT = () => PA.ZonesTown, Zs = PA.Zones;
  const XZ = 0.5, YL = 0.25, W = 60;
  const sn = (v) => Math.round(v / XZ) * XZ, qy = (v) => Math.round(v / YL) * YL, qd = (v) => Math.floor(v / YL + 1e-6) * YL;
  const cell = (m, t) => PA.cell(m, t || 0), AIR = 2;
  const SX = { L: -1, C: 0, R: 1 };
  const VERBS = {
    quarry: { K: 4, C: 4, H: 2, F: 3, LJ: 1 },
    overhang: { F: 4, C: 3, K: 3, Ba: 1, H: 1 },
    haulroad: { K: 3, C: 3, V: 2, H: 2, F: 3 },
  };
  const LOOK = {
    quarry: { top: ['lime', 0], wall: ['lime', 1], catch: ['lime', 2], roof: ['lime', 0] },
    overhang: { top: ['plate', 4], wall: ['plate', 0], catch: ['iron', 0], roof: ['plate', 1] },
    haulroad: { top: ['plate', 4], wall: ['plate', 3], catch: ['iron', 3], roof: ['iron', 4] },
  };

  // a frame on a grid axis from (x, z) going d
  function frame(x, z, d) {
    const b = [-d[1], d[0]];
    return {
      x, z, a: d, b,
      at: (s, t) => [x + d[0] * s + b[0] * t, z + d[1] * s + b[1] * t],
      s: (px, pz) => (px - x) * d[0] + (pz - z) * d[1],
      t: (px, pz) => (px - x) * b[0] + (pz - z) * b[1],
      rect(s0, s1, t0, t1) { const p = this.at(s0, t0), q = this.at(s1, t1); return { x0: Math.min(p[0], q[0]), x1: Math.max(p[0], q[0]), z0: Math.min(p[1], q[1]), z1: Math.max(p[1], q[1]) }; },
    };
  }
  // the T1 places: { id, place, sector, crux, F (from its way in toward the summit), anchor }
  function places(T) {
    const G = T.graph, out = [];
    if (!G) return out;
    for (const id in G.nodes) {
      const n = G.nodes[id];
      if (n.tier !== 1 || !VERBS[n.place] || !n.in) continue;
      const ux = n.out.x - n.in.x, uz = n.out.z - n.in.z, d = Math.abs(ux) > Math.abs(uz) ? [Math.sign(ux), 0] : [0, Math.sign(uz)];
      out.push({ id, place: n.place, sector: n.sector, graphCrux: n.inputs.crux, crux: ZT().buildable(n.inputs.crux.length ? n.inputs.crux : ['LJ'], true), F: frame(sn(n.in.x), sn(n.in.z), d), out: n.out, anchor: G.anchors.find((a) => a.zone === id) });
    }
    return out.sort((a, b) => SX[a.sector] - SX[b.sector]);
  }
  // where the stretch cliff stands along a place's line, t across it: its foot (s) and lip
  function cliffOf(T, F, lip1) {
    const g = ZT().groundOf(T), memo = new Map();
    return (t) => {
      const k = Math.round(t * 2);
      if (memo.has(k)) return memo.get(k);
      let best = null;
      for (let s = 2; s < 140; s += 0.5) {
        const a = g(...F.at(s, t)), b = g(...F.at(s + 2, t));
        if (b - a > 4 && b > lip1 - 9) { let lip = -1e9; for (let e = 2.5; e <= 4; e += 0.5) lip = Math.max(lip, g(...F.at(s + e, t))); best = { s: sn(s + 0.5), lip: qd(lip) }; break; }
      }
      memo.set(k, best);
      return best;
    };
  }
  function site(T, p, taken) {
    const F = p.F, ground = ZT().groundOf(T), cliff = cliffOf(T, F, T.lips[1]);
    return {
      F, lane: 0, ground, base: T.lips[0] - 24, taken, minRise: 4, maxRise: 34, ladder: 10, sunk: 4, outSunk: 6, lift: 1.5, clear: -8,
      face: (t) => cliff(t),
      spread: 1, inside: (a) => { const s0 = Math.min(F.s(a[0], a[2]), F.s(a[3], a[5])), t0 = Math.min(F.t(a[0], a[2]), F.t(a[3], a[5])), t1 = Math.max(F.t(a[0], a[2]), F.t(a[3], a[5])), c = cliff((t0 + t1) / 2); return s0 > -6 && t0 > -W && t1 < W && !!c && Math.max(F.s(a[0], a[2]), F.s(a[3], a[5])) < c.s + 14; },
    };
  }

  // T1's landmarks, on the ground where the graph put them, across the view up from the town
  function lands(T) {
    const out = [], g = ZT().groundOf(T);
    for (const p of places(T)) {
      const an = p.anchor;
      if (!an) continue;
      const x = sn(an.x), z = sn(an.z);
      let y = -1e9;
      for (let dx = -3; dx <= 3; dx += 1.5) for (let dz = -3; dz <= 3; dz += 1.5) y = Math.max(y, g(x + dx, z + dz));
      out.push(Object.assign({}, an, { x, z, y: qy(y), top: qy(y) + an.h, face: [-p.F.a[0], -p.F.a[1]], seed: an.seed || PA.hashInt(T.seed, PA.hashStr(an.id)) }));
    }
    return { anchors: out };
  }

  // the Fold: a level yard on the lip, a turntable in its pit, an engine shed, a weather vane; and where the run ends
  function fold(T) {
    const G = T.graph, n = G && G.nodes.fold;
    if (!n || !n.at) return null;
    const g = ZT().groundOf(T), x = sn(n.at.x), z = sn(n.at.z);
    let y = -1e9;
    for (let dx = -8; dx <= 8; dx += 2) for (let dz = -8; dz <= 8; dz += 2) y = Math.max(y, g(x + dx, z + dz));
    y = qy(y);
    return { x, z, y };
  }
  function buildFold(B, T, f, r) {
    const { x, z, y } = f, g = ZT().groundOf(T);
    // the yard: stone setts on a fill, the hill over it cut back
    B.put([x - 11, y - 6, z - 11, x + 11, y, z + 11], cell('plate', 4));
    B.put([x - 11, y, z - 11, x + 11, y + 8, z + 11], AIR);
    if (B.sail) return sailFold(B, x, y, z, r, f);
    // the turntable: a pit a metre and a quarter deep, its deck turned in it
    B.put([x - 4, y - 1.25, z - 4, x + 4, y, z + 4], AIR);
    B.put([x - 3.5, y - 1.25, z - 0.75, x + 3.5, y - 0.75, z + 0.75], cell('iron', 0));
    B.put([x - 0.5, y - 1.25, z - 0.5, x + 0.5, y - 0.5, z + 0.5], cell('iron', 3));
    // the engine shed: brick, glazed, a dark doorway on the yard, a sawtooth roof (on f.shed's side of the yard, s out
    // to it and t across)
    const Q = shedFrame(f), R = !!B.ruin;
    if (R) B.fallen(Q(5, 11, y, y + 6, -9, 3));
    B.put(Q(5, 11, y, y + 6, -9, 3), cell('brick', 1), undefined, R);
    B.put(Q(5, 5.5, y, y + 4.5, -3, 0), cell('plate', 5), undefined, R);
    for (let t = -8; t + 1 < 3; t += 2) B.put(Q(10.5, 11, y + 2, y + 3.5, t, t + 1), cell('glass', 0), undefined, R);
    for (let t = -9; t < 3; t += 3) for (let k = 0; k < 4; k++) B.put(Q(5, 11, y + 6 + k * 0.25, y + 6.25 + k * 0.25, t + k * 0.5, t + 3), cell('iron', 4), undefined, R);
    // the weather vane: an iron mast and its arms
    B.put(Q(-9, -8.5, y, y + 9, 8, 8.5), cell('iron', 0));
    B.put(Q(-10, -7.5, y + 8.5, y + 8.75, 8, 8.5), cell('iron', 0));
    const v = Q.at(-8.75, 8.25);
    B.prop(Object.assign({ type: 'lamp', x: v[0], y: y + 9.5, z: v[1], s: 2.2 }, B.ruin ? { light: 'tended' } : {}));
    B.prop({ type: 'beacon', x, y: y + 0.5, z, s: 1.0, h: 12 });
    void g; void r;
  }

  // the Fold in Sail: a sheepfold of dry stone where the turntable will be, open on all four sides, sheep in it; a
  // shepherd's bothy of rubble under slate where the engine shed will stand; a flagstaff and its oil lamp
  // the Fold's frame: (s, t) on the side f.shed faces, as a box [x0, y0, z0, x1, y1, z1]
  function shedFrame(f) {
    const d = f.shed || [1, 0], b = [-d[1], d[0]], at = (s, t) => [f.x + d[0] * s + b[0] * t, f.z + d[1] * s + b[1] * t];
    const Q = (s0, s1, y0, y1, t0, t1) => { const p = at(s0, t0), q = at(s1, t1); return [Math.min(p[0], q[0]), y0, Math.min(p[1], q[1]), Math.max(p[0], q[0]), y1, Math.max(p[1], q[1])]; };
    Q.at = at;
    return Q;
  }
  function sailFold(B, x, y, z, r, f) {
    const dry = cell('brick', 3);
    for (const [a, b] of [[-4.5, -1], [1, 4.5]]) { B.put([x + a, y, z - 4.5, x + b, y + 0.75, z - 4], dry); B.put([x + a, y, z + 4, x + b, y + 0.75, z + 4.5], dry); B.put([x - 4.5, y, z + a, x - 4, y + 0.75, z + b], dry); B.put([x + 4, y, z + a, x + 4.5, y + 0.75, z + b], dry); }
    for (let k = 0; k < 7; k++) {
      const sx = x + r.range(-3.2, 3.2), sz = z + r.range(-3.2, 3.2), a = r.range(0, 6.283), c = Math.cos(a), s = Math.sin(a);
      B.prop({ type: 'bits', x: sx, y, z: sz, settle: false, parts: [{ k: 'rock', a: [-0.35, 0.3, -0.35], b: [0.35, 0.8, 0.35], m: 'bone' }, { k: 'rock', a: [c * 0.4 - 0.12, 0.55, s * 0.4 - 0.12], b: [c * 0.4 + 0.12, 0.85, s * 0.4 + 0.12], m: 'char' }, ...[[-0.2, -0.2], [0.2, 0.2], [-0.2, 0.2], [0.2, -0.2]].map(([u, v]) => ({ k: 'pole', a: [u, 0, v], b: [u, 0.35, v], r: 0.04, m: 'char' }))] });
    }
    const Q = shedFrame(f);
    B.put(Q(5, 11, y, y + 3.5, -9, 3), dry);
    B.put(Q(5, 5.5, y, y + 2.25, -3, -1.5), cell('iron', 6));
    for (let t = -7; t + 1 < 3; t += 4) B.put(Q(5, 5.5, y + 1.25, y + 2, t, t + 0.5), cell('glass', 0));
    for (let k = 0; k < 6; k++) B.put(Q(4.5 + k * 0.5, 11.5 - k * 0.5, y + 3.5 + k * 0.5, y + 4 + k * 0.5, -9.5, 3.5), cell('iron', 4));
    B.put(Q(9.5, 10.5, y + 3.5, y + 7.5, 1, 2), dry);
    const c = Q.at(10, 1.5), v = Q.at(-8.75, 8.25);
    B.prop({ type: 'smoke', x: c[0], y: y + 7.5, z: c[1], h: 9, w: 0.3 });
    B.put(Q(-9, -8.5, y, y + 9, 8, 8.5), cell('iron', 0));
    B.prop({ type: 'bits', x: v[0], y: y + 8.6, z: v[1], settle: false, parts: [{ k: 'sheet', c: [0.8, 0, 0], u: [1, 0, 0], v: [0, 1, 0], hu: 0.75, hv: 0.45, t: 0.02, m: 'cloth' }] });
    B.prop({ type: 'lamp', x: v[0], y: y + 9.5, z: v[1], s: 2.2, light: 'oil' });
    B.prop({ type: 'beacon', x, y: y + 0.5, z, s: 1.0, h: 12 });
  }

  // a way up a T1 place, dressed as what it is
  function dress(B, q, look, ground) {
    const boxes = q.inst.boxes.filter((b) => b.kind !== 'thin');
    for (const b of boxes) { const a = b.a; let gm = -1e9; for (const [u, v] of [[a[0], a[2]], [a[3], a[5]], [(a[0] + a[3]) / 2, (a[2] + a[5]) / 2]]) gm = Math.max(gm, ground(u, v)); if (gm > a[4] - 0.25) B.put([a[0] - 0.5, a[4], a[2] - 0.5, a[3] + 0.5, qy(gm + 1.5), a[5] + 0.5], AIR); }
    for (const m of q.inst.moves) for (const a of m.keepout || []) { let gm = -1e9; for (const [u, v] of [[a[0], a[2]], [a[3], a[5]], [(a[0] + a[3]) / 2, (a[2] + a[5]) / 2]]) gm = Math.max(gm, ground(u, v)); if (gm > a[1]) B.put([a[0], a[1], a[2], a[3], qy(Math.max(a[4], gm + 1)), a[5]], AIR); }
    for (const p of q.route.crux) {
      const L = p.m.landing, y = p.m.y0, a = p.F.box(-1, L.s1, -(L.w || 2) / 2 - 2.5, (L.w || 2) / 2 + 2.5, y - 10.5, y);
      let gm = -1e9; for (const [u, v] of [[a[0], a[2]], [a[3], a[5]], [(a[0] + a[3]) / 2, (a[2] + a[5]) / 2]]) gm = Math.max(gm, ground(u, v));
      if (gm > y - 10.25) B.put([a[0], qd(y - 10.5), a[2], a[3], qy(gm + 2), a[5]], AIR);
    }
    for (const b of boxes) {
      const a = b.a, c = b.role === 'catch', lo = Math.max(a[1], qd(Math.min(ground(a[0], a[2]), ground(a[3], a[5])) - 1.5));
      B.put([a[0], lo, a[2], a[3], a[4], a[5]], cell(...(c ? look.catch : look.wall)));
      B.put([a[0], a[4] - 0.25, a[2], a[3], a[4], a[5]], cell(...(c ? look.catch : look.top)));
    }
    for (const b of q.inst.boxes) if (b.kind === 'thin') B.thin(b.a, b.role === 'bar' ? 'bar' : 'rung');
    q.stair = ZT().stairOut(B, q, ground, q.place.F);
    for (const p of q.route.parts) if (p.role === 'rest' || p.role === 'in') Zs.bracket((o) => B.prop(o), p.m.boxes[0].a, ((p.F || p.m.F || {}).d || [1, 0]), { s: 1.5 });
  }

  // the ways on from each town way out to the first tier's ways in it leads to, and from each of those's walk-off to the
  // Fold's yard, where they do not meet: { ways, pieces }
  function* seams(H, T, res, f) {
    const M = PA.ZonesMid, G = T.graph, town = H.zones.get('town');
    if (!M || !M.join || !G || !town) return { ways: [], pieces: [] };
    const ax = (a, b) => (Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]) ? [Math.sign(b[0] - a[0]), 0] : [0, Math.sign(b[2] - a[2])]);
    const end = (q, out) => { const i = q.inst.ports.in, o = q.walkOff ? [q.walkOff.x, q.walkOff.y, q.walkOff.z] : q.inst.ports.outs[0], d = ax(i, q.inst.ports.outs[0]); return out ? { p: o.map((v, k) => (k === 1 ? qy(v) : sn(v))), d } : { p: i.map((v, k) => (k === 1 ? qy(v) : sn(v))), d: [-d[0], -d[1]] }; };
    const apart = (a, b) => Math.hypot(a.p[0] - b.p[0], a.p[2] - b.p[2]) > 3 || Math.abs(a.p[1] - b.p[1]) > 1, todo = [];
    for (const q of res) {
      const id = q.place.id, b = end(q, false);
      for (const t of town.res) if (G.edges.some((e) => e.a === t.place.id && e.b === id)) { const a = end(t, true); if (apart(a, b)) todo.push([a, b, id]); }
      if (f && G.edges.some((e) => e.a === id && e.b === 'fold')) { const a = end(q, true), y = M.roomy(a, M.foldEdges(f, a.p)); if (Math.hypot(a.p[0] - f.x, a.p[2] - f.z) > 13 || Math.abs(a.p[1] - f.y) > 1) todo.push([a, y, 'fold']); }
    }
    const keep = town.res.concat(res).flatMap((q) => M.prints(q.inst.boxes)).concat(f ? [[f.x - 11, f.z - 11, f.x + 11, f.z + 11]] : [], (T.landmarks || []).filter((L) => !L.high).flatMap((L) => ((L.plan || L).solids || []).map((q) => [q.a[0] - 1.5, q.a[2] - 1.5, q.a[3] + 1.5, q.a[5] + 1.5]))), W = new (ZT().Build)(T, PA.hashInt(T.seed, 0x713), 'hill');
    const ways = yield* M.join(T, W, todo, keep, undefined, town.res.concat(res).flatMap((q) => q.stairCells || []));
    return { ways, pieces: yield* W.piecesG({ id: 'hill' }) };
  }

  // attach: the T1 places and the Fold as jobs the harbour's tiles pull in (and the finish at the Fold)
  // what each place was at work on, left beside its way in, to be seen and walked past (props only, nothing to stand
  // on): the Quarry's dressed blocks by their sledge, the Haul Road's rails and a wagon on them, the Overhang's cable
  // drum with a bucket off its wire
  const STORY = {
    quarry: [['box', -1.2, 0, -0.6, 0, 0.8, 0.6, 'stone'], ['box', 0, 0, -0.6, 1.2, 0.8, 0.6, 'stone'], ['box', -0.6, 0.8, -0.6, 0.6, 1.6, 0.6, 'stone'], ['box', -1.6, 0, 1, 1.6, 0.15, 2, 'wood'], ['box', -1.4, 0.15, 1.2, 1.2, 0.7, 1.8, 'stone']],
    haulroad: [['box', -3, 0, -0.75, 3, 0.1, -0.65, 'iron'], ['box', -3, 0, 0.65, 3, 0.1, 0.75, 'iron'], ...[-2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4].map((u) => ['box', u - 0.12, -0.05, -1, u + 0.12, 0.05, 1, 'wood']), ['box', -1.3, 0.45, -0.7, 1.3, 1.4, 0.7, 'iron'], ...[-0.9, 0.9].map((u) => ['box', u - 0.3, 0.1, -0.8, u + 0.3, 0.6, 0.8, 'iron'])],
    overhang: [['box', -0.15, 0, -0.9, 0.15, 1.8, 0.9, 'wood'], ['box', 1.05, 0, -0.9, 1.35, 1.8, 0.9, 'wood'], ['box', 0.15, 0.4, -0.55, 1.05, 1.4, 0.55, 'rope'], ['box', 2.2, 0, -0.5, 3.2, 0.9, 0.5, 'iron']],
  };
  function story(B, q, ground) {
    const p = q.place, kit = STORY[p.place], F = p.F, ip = q.inst.ports.in;
    if (!kit) return null;
    const boxes = q.inst.boxes.filter((b) => b.kind !== 'thin').map((b) => b.a), V = (u, v) => [F.a[0] * u + F.b[0] * v, F.a[1] * u + F.b[1] * v];
    for (const side of [5, -5, 8, -8]) {
      const [x, z] = [ip[0] + F.b[0] * side, ip[2] + F.b[1] * side], y = ground(x, z);
      if (boxes.some((a) => x > a[0] - 4 && x < a[3] + 4 && z > a[2] - 4 && z < a[5] + 4 && a[4] > y - 1)) continue;
      const parts = kit.map(([k, u0, y0, v0, u1, y1, v1, m]) => { const A = V(u0, v0), C = V(u1, v1); return { k, a: [Math.min(A[0], C[0]), y0, Math.min(A[1], C[1])], b: [Math.max(A[0], C[0]), y1, Math.max(A[1], C[1])], m }; });
      B.prop({ type: 'bits', x, y, z, settle: false, parts });
      return { x, y, z, kind: p.place };
    }
    return null;
  }
  function attach(H, Z) {
    const T = H.T;
    const job = function* () {
      // (the town is read below: made first, a slice at a time, not all at once where it is first asked for)
      const tj = H.zones.jobs.find((j) => j.key === 'town');
      if (tj) yield* H.zones.iter(tj);
      const t0 = Date.now(), ps = places(T), LS = (T.landmarks || []).filter((L) => ps.some((p) => p.id === L.zone)), res = [], taken = LS.flatMap((L) => (L.plan || L).solids.map((q) => q.a));
      const B = new (ZT().Build)(T, PA.hashInt(T.seed, 0x711), 'hill'), r = new PA.RNG(PA.hashInt(T.seed, 0x712)), ground = ZT().groundOf(T);
      B.ruin = T.era === 'R';
      B.sail = T.era === 'S' && !!PA.KitSail;
      for (const p of ps) {
        const L = LS.find((q) => q.zone === p.id), st = site(T, p, taken.slice()), cv = p.crux[0];
        const spec = ZT().fitted({ id: p.place, tier: 1, crux: p.crux, difficulty: 3, gen: 'hill', tries: 320, grammar: { weights: Object.assign({ [cv]: 1 }, VERBS[p.place]), edges: [3, 6] }, site: st });
        const [ox, oz] = p.F.at(0, 0), inputs = { o: [ox, oz], d: p.F.a, y: T.lips[0] + 4, base: T.lips[0] - 24, anchor: L ? { boxes: (L.plan || L).solids.map((q) => q.a), solids: (L.plan || L).solids.map((q) => q.a) } : undefined };
        const q = yield* Zs.generate(spec, inputs, { seed: T.seed, era: 'G' });
        q.place = p; res.push(q);
        for (const b of q.inst.boxes) if (b.kind !== 'thin') taken.push(b.a);
      }
      // (the Fold first, its shed on a side of the yard clear of the ways out onto it and on from it; then each place
      // dressed, its stair out climbing onto the yard where it comes out in it)
      const f = T.fold, inYard = (x, z) => f && Math.abs(x - f.x) < 11 && Math.abs(z - f.z) < 11, g = (x, z) => (inYard(x, z) ? Math.max(f.y, ground(x, z)) : ground(x, z));
      if (f) {
        const ps = res.map((q) => [q.inst.ports.outs[0][0], q.inst.ports.outs[0][2]]).concat((T.graph.nodes.fold.next || []).map((id) => T.graph.nodes[id].in).filter(Boolean).map((p) => [p.x, p.z]));
        const clear = (d) => Math.min(1e9, ...ps.map(([x, z]) => Math.hypot(x - f.x - d[0] * 8, z - f.z - d[1] * 8)));
        f.shed = clear([1, 0]) >= 14 ? [1, 0] : [[1, 0], [-1, 0], [0, 1], [0, -1]].reduce((a, d) => (clear(d) > clear(a) ? d : a));
        buildFold(B, T, f, r);
      }
      B.avoid = (T.landmarks || []).filter((L) => !L.high).flatMap((L) => ((L.plan || L).solids || []).map((q) => q.a).concat(L.plinths || []));
      for (const q of res) { dress(B, q, LOOK[q.place.place], g); q.story = story(B, q, g); }
      // (a town place whose stair out comes out under a place's boxes: another stair out of it, round them)
      const town = H.zones.get('town'), boxes = res.flatMap((q) => q.inst.boxes.filter((b) => b.kind !== 'thin').map((b) => b.a));
      for (const q of (town && town.res) || []) {
        const w = q.walkOff;
        if (!w || !boxes.some((a) => w.x > a[0] - 1.5 && w.x < a[3] + 1.5 && w.z > a[2] - 1.5 && w.z < a[5] + 1.5 && a[4] > w.y + 0.5 && a[1] < w.y + 2.5)) continue;
        const was = B.avoid;
        B.avoid = was.concat(boxes.map((a) => [a[0] - 1.5, a[1], a[2] - 1.5, a[3] + 1.5, a[4], a[5] + 1.5]));
        ZT().stairOut(B, q, ground, H.F);
        B.avoid = was;
      }
      if (B.ruin) { B.keep(res); res.forEach((q, n) => PA.KitRuin.overgrow((p) => B.prop(p), q.route, PA.hashInt(T.seed, 0x714 + n))); }
      const kits = LS.flatMap((L) => ZT().dressLand(B, L)), ways = yield* seams(H, T, res, f);
      return { pieces: (yield* B.piecesG({ id: 'hill' })).concat(kits, ways.pieces), res, fold: f, ways: ways.ways, ms: Date.now() - t0 };
    };
    // (where the job reaches: round each place's line and the Fold; kept off by everything else)
    const boxes = places(T).map((p) => { const R = p.F.rect(-70, Math.hypot(p.out.x - p.F.x, p.out.z - p.F.z) + 18, -W - 8, W + 8); return R; });
    T.fold = fold(T);
    if (T.fold) boxes.push({ x0: T.fold.x - 14, x1: T.fold.x + 14, z0: T.fold.z - 14, z1: T.fold.z + 14 });
    if (!boxes.length) return Z;
    const rect = { x0: Math.min(...boxes.map((q) => q.x0)), x1: Math.max(...boxes.map((q) => q.x1)), z0: Math.min(...boxes.map((q) => q.z0)), z1: Math.max(...boxes.map((q) => q.z1)) };
    for (const q of boxes) H.areas.push(q);
    const j = Z.add('hill', rect, 2, job);
    j.hit = (x0, z0, x1, z1) => boxes.some((q) => q.x0 < x1 && x0 < q.x1 && q.z0 < z1 && z0 < q.z1);
    T.zoneJobs = (T.zoneJobs || []).concat([j]);
    return Z;
  }

  PA.ZonesHill = { VERBS, places, site, lands, fold, attach, frame };
})(typeof globalThis !== 'undefined' ? globalThis : this);
