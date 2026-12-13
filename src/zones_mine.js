// zones_mine.js — the Mine (design v4 §8.6a, M-E): from the headgear down the cage shaft on its guide rails, along the
// ore galleries, through the flooded stope, up the raise's ladderway and out of an adit high on the next riser. The
// network and its carving are PA.Cave's; this lays the Iron works on it (a ladderway up every climb, guide rails down the
// shaft, a rail over every span, timber sets, ore wagons and lamps in the galleries, the headgear over the shaft) and builds it as an
// instance zcheck can walk: the rock round the tunnels as boxes, the works as extras. Pure.
(function (root) {
  'use strict';
  const PA = root.PA, P = PA.Prims, C = PA.Cave;
  const XZ = 0.5, YL = 0.25, PITCH = P.PITCH, SHELL = 3, TRIES = 64;
  const sn = (v) => Math.round(v / XZ) * XZ, sy = (v) => Math.round(v / YL) * YL;

  // A mine between an entry (the shaft's head, on the surface) and an exit (the adit's mouth on a riser, dir into the
  // rock), under surface(x, z). The network re-rolled until it holds and, where it can, has its flooded stope on the
  // way through (of the first three that hold). Returns { net, vol, report, works, inst, z1, wet, seed, tries }.
  function plan(q, seed) { return drain(planG(q, seed)); }
  const drain = (it) => { for (;;) { const r = it.next(); if (r.done) return r.value; } };
  function* planG(q, seed) {
    let best = null, found = 0;
    for (let a = 0; a < TRIES; a++) {
      const sd = PA.hashInt(seed, 0x313e + a), J = 2 + PA.hashInt(sd, 0xca7d) % 3, net = C.network(Object.assign({}, q, { junctions: [2, J] }), PA.hashInt(sd, 0xca7e));
      if (!net) { yield; continue; }
      // (every tunnel a body fits along on the half-metre grid, round its bends too; a crawl a crouching one fits)
      for (const e of net.edges) for (const p of e.s) { p.r = Math.max(p.r, 0.9); if (p.v === C.CRAWL) p.h = Math.max(p.h, 1.5); }
      const vol = C.carve(net);
      yield;
      const rep = yield* C.checkG(net, vol);
      if (!rep.ok) continue;
      const M = { net, vol, report: rep, seed: sd, tries: a + 1, wet: net.edges.some((e) => e.route && e.type === 'swim') };
      M.works = works(net, new PA.RNG(PA.hashInt(sd, 0x30a)), vol);
      yield;
      M.inst = instance(M, q);
      yield;
      M.z1 = yield* PA.ZCheck.checkG(M.inst, { only: ['Z1'] });
      if (!M.z1.ok) continue;
      if (!best || (M.wet && !best.wet)) best = M;
      if (M.wet || ++found >= 3) break;
    }
    return best;
  }

  // the Iron works on the network's edges
  function works(net, r, vol) {
    const W = { rungs: [], rails: [], bars: [], wagons: [], lamps: [], pools: [], beams: [], posts: [], head: 2 }, open = (x, y, z) => !vol || vol.at(x, y, z) !== C.ROCK;
    const rung = (x, y, z, ax, k) => W.rungs.push(ax ? [x - 0.3, y - 0.05, Math.min(z, z - 0.1 * k), x + 0.3, y, Math.max(z, z - 0.1 * k)] : [Math.min(x, x - 0.1 * k), y - 0.05, z - 0.3, Math.max(x, x - 0.1 * k), y, z + 0.3]);
    for (const e of net.edges) {
      // (a ladderway up the wall of each shaft: rungs at PITCH from a reach off its floor to its lip; the entry shaft's
      // also has the cage's two guide rails, bars to hold all the way down)
      const sh = e.shaft || (e.port && e.type === 'climb' ? { x: net.nodes[e.a].x, z: net.nodes[e.a].z, r: 1, y0: Math.min(net.nodes[e.a].y, net.nodes[e.b].y), y1: Math.max(net.nodes[e.a].y, net.nodes[e.b].y) } : null);
      if (sh) {
        // (on the wall under the lip of the way on at its top: toward the upper end of the edge)
        const top = net.nodes[net.nodes[e.a].y > net.nodes[e.b].y ? e.a : e.b], dx = top.x - sh.x, dz = top.z - sh.z, ang = e.port ? r.range(0, Math.PI * 2) : Math.atan2(dz, dx);
        const ax = Math.abs(Math.cos(ang)) < Math.abs(Math.sin(ang)), k = ax ? Math.sign(Math.sin(ang)) || 1 : Math.sign(Math.cos(ang)) || 1;
        const x = sn(sh.x + (ax ? 0 : k * (sh.r - 0.1))), z = sn(sh.z + (ax ? k * (sh.r - 0.1) : 0));
        // (from a reach off the bottom of the shaft or of the sump under it, to a reach over its lip: a ladder to go down
        // as well as up)
        const foot = Math.min(sh.y0, ...(e.pools || []).map((p) => p.y0));
        let ytop = foot;
        for (let y = foot + 1.5; y <= sh.y1 + 1.45; y += PITCH) { rung(x, sy(y), z, ax, k); ytop = sy(y); }
        // (the ladderway's stiles either side of its rungs, timber)
        for (const s of [-1, 1]) W.beams.push(ax ? [x + s * 0.33 - 0.04, foot + 0.5, z - 0.1 * k - 0.02, x + s * 0.33 + 0.04, ytop + 0.6, z + 0.02] : [x - 0.1 * k - 0.02, foot + 0.5, z + s * 0.33 - 0.04, x + 0.02, ytop + 0.6, z + s * 0.33 + 0.04]);
        if (e.port) {
          for (const s of [-1, 1]) W.rails.push([sh.x + (ax ? s * 0.6 : -k * 0.6) - 0.03, sh.y0 + 0.5, sh.z + (ax ? -k * 0.6 : s * 0.6) - 0.03, sh.x + (ax ? s * 0.6 : -k * 0.6) + 0.03, sh.y1 + 2, sh.z + (ax ? -k * 0.6 : s * 0.6) + 0.03]);
          // (the cage's guides held to the far wall by buntons every three metres)
          for (let y = sh.y0 + 2.5; y < sh.y1; y += 3) W.beams.push(ax ? [sh.x - 0.66, y, sh.z - k * 0.66 - 0.05, sh.x + 0.66, y + 0.12, sh.z - k * 0.66 + 0.05] : [sh.x - k * 0.66 - 0.05, y, sh.z - 0.66, sh.x - k * 0.66 + 0.05, y + 0.12, sh.z + 0.66]);
        }
      }
      // (a rail over every span, two metres over its floor, from lip to lip and a metre past)
      if (e.gap && !e.gap.water) {
        const [a, b] = [e.gap.from, e.gap.to], y = a[1] + 2.0, ax = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]);
        W.bars.push(ax ? [Math.min(a[0], b[0]) - 1, y - 0.08, (a[2] + b[2]) / 2 - 0.03, Math.max(a[0], b[0]) + 1, y, (a[2] + b[2]) / 2 + 0.03] : [(a[0] + b[0]) / 2 - 0.03, y - 0.08, Math.min(a[2], b[2]) - 1, (a[0] + b[0]) / 2 + 0.03, y, Math.max(a[2], b[2]) + 1]);
      }
      for (const p of e.pools || []) W.pools.push(p);
      // (timber sets along the galleries every 2.5 m: two legs to the wall and a cap across over 2.2 m, where the way
      // runs square to the grid and the rock holds them)
      if (e.type === 'walk') for (let i = 2, last = -9; i < e.s.length - 2; i++) {
        const s = e.s[i], d = Math.hypot(s.x - e.s[0].x, s.z - e.s[0].z);
        if (d - last < 2.5 || s.v !== C.AIR || s.h < 2.6) continue;
        const sq = Math.max(Math.abs(s.nx), Math.abs(s.nz)) > 0.92, ax = Math.abs(s.nx) > Math.abs(s.nz), w = s.r - 0.15, y = sy(s.f + 2.25), a = [s.x - s.nx * w, s.z - s.nz * w], b = [s.x + s.nx * w, s.z + s.nz * w];
        if (![a, b].every((p) => open(p[0], s.f + 0.3, p[1]) && open(p[0], y + 0.2, p[1])) || !open(s.x, y + 0.3, s.z)) continue;
        last = d;
        if (sq) W.beams.push(ax ? [Math.min(a[0], b[0]), y, s.z - 0.08, Math.max(a[0], b[0]), y + 0.15, s.z + 0.08] : [s.x - 0.08, y, Math.min(a[1], b[1]), s.x + 0.08, y + 0.15, Math.max(a[1], b[1])]);
        for (const p of [a, b]) W.posts.push([p[0], s.f, p[1], y + 0.15, sq ? null : [b[0] - p[0], b[1] - p[1]]]);
      }
      // (an ore wagon in the galleries now and then, against the wall, where the way is wide)
      if (e.type === 'walk' && e.s.length > 16 && r.next() < 0.6) {
        const s = e.s[Math.floor(e.s.length / 2)];
        if (s.r >= 1.2) W.wagons.push([s.x + s.nx * (s.r - 0.9) - 0.6, s.f, s.z + s.nz * (s.r - 0.9) - 0.6, s.x + s.nx * (s.r - 0.9) + 0.6, s.f + 1.25, s.z + s.nz * (s.r - 0.9) + 0.6]);
      }
    }
    for (const L of net.lamps) W.lamps.push({ type: 'lamp', x: L.x, y: L.y, z: L.z, s: L.crux ? 1.8 : 1.1, light: 'arc', chain: 0.1 });
    return W;
  }

  // The mine as an instance: the rock within SHELL cells of any carved cell, by column, clipped to the open cells' span
  // there and a metre past it, as boxes (runs up each column, equal runs merged along x); the works as thin boxes and
  // wagons; the in-port at the foot of the cage shaft, the out-port in the adit's mouth.
  function instance(M, q) {
    const V = M.vol, { x0, y0, z0, nx, ny, nz, data: d } = V, boxes = [], R = C.ROCK;
    const lo = new Int32Array(nx * nz).fill(1 << 30), hi = new Int32Array(nx * nz).fill(-1);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const b = (k * nx + i) * ny; for (let j = 0; j < ny; j++) if (d[b + j] !== R) { lo[k * nx + i] = Math.min(lo[k * nx + i], j); hi[k * nx + i] = Math.max(hi[k * nx + i], j); } }
    const runs = new Map();
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      let a = 1 << 30, b = -1;
      for (let dk = -SHELL; dk <= SHELL; dk++) for (let di = -SHELL; di <= SHELL; di++) { const I = i + di, K = k + dk; if (I >= 0 && K >= 0 && I < nx && K < nz) { a = Math.min(a, lo[K * nx + I]); b = Math.max(b, hi[K * nx + I]); } }
      if (b < 0) continue;
      a = Math.max(0, a - 4); b = Math.min(ny - 1, b + 4);
      const col = (k * nx + i) * ny;
      for (let j = a; j <= b;) {
        if (d[col + j] !== R) { j++; continue; }
        let e = j;
        while (e + 1 <= b && d[col + e + 1] === R) e++;
        const key = k + ',' + j + ',' + e;
        if (!runs.has(key)) runs.set(key, []);
        runs.get(key).push(i);
        j = e + 1;
      }
    }
    for (const [key, is] of runs) {
      const [k, j0, j1] = key.split(',').map(Number);
      is.sort((p, q) => p - q);
      for (let n = 0; n < is.length;) { let e = n; while (e + 1 < is.length && is[e + 1] === is[e] + 1) e++; boxes.push({ a: [x0 + is[n] * XZ, y0 + j0 * YL, z0 + k * XZ, x0 + (is[e] + 1) * XZ, y0 + (j1 + 1) * YL, z0 + (k + 1) * XZ], kind: 'solid', role: 'rock' }); n = e + 1; }
    }
    const W = M.works;
    for (const a of W.rungs) boxes.push({ a, kind: 'thin', role: 'rung' });
    for (const a of W.rails.concat(W.bars)) boxes.push({ a, kind: 'thin', role: 'bar' });
    for (const a of W.beams) boxes.push({ a, kind: 'thin', role: 'beam' });
    for (const a of W.wagons) boxes.push({ a, kind: 'solid', role: 'wagon' });
    // (the ground outside: round the shaft's head, and before the adit's mouth)
    const net = M.net, en = net.nodes[net.entry], ex = net.nodes[net.exit], dir = net.port[1].dir, sh = M.works.head;
    for (const [u0, u1, v0, v1] of [[-6, -sh, -6, 6], [sh, 6, -6, 6], [-sh, sh, -6, -sh], [-sh, sh, sh, 6]]) boxes.push({ a: [sn(en.x + u0), en.y - 1, sn(en.z + v0), sn(en.x + u1), en.y, sn(en.z + v1)], kind: 'solid', role: 'ground' });
    const ax = Math.abs(dir[0]) > Math.abs(dir[1]), ox = sn(ex.x - dir[0] * 0.25), oz = sn(ex.z - dir[1] * 0.25);
    boxes.push({ a: ax ? [dir[0] > 0 ? ox - 6 : ox, ex.y - 1, oz - 3, dir[0] > 0 ? ox : ox + 6, ex.y, oz + 3] : [ox - 3, ex.y - 1, dir[1] > 0 ? oz - 6 : oz, ox + 3, ex.y, dir[1] > 0 ? oz : oz + 6], kind: 'solid', role: 'ground' });
    return { boxes, extras: [], water: null, moves: [], crux: [], lethal: undefined, tags: [], ports: { in: [en.x + 3.5, en.y, en.z], outs: [[ex.x - dir[0] * 3, ex.y, ex.z - dir[1] * 3]] }, exits: [], spec: null };
  }

  // the whole Mine: planned, built and checked (the cave's own checks, and zcheck's connection on the boxes)
  function make(q, seed) { return drain(makeG(q, seed)); }
  function* makeG(q, seed) {
    const t0 = Date.now(), M = yield* planG(q, seed);
    if (!M) return { ok: false, ms: Date.now() - t0 };
    const route = M.net.edges.filter((e) => e.route), climbs = route.filter((e) => e.type === 'climb' || e.type === 'drop');
    return { ok: true, net: M.net, vol: M.vol, works: M.works, cave: M.report, inst: M.inst, report: M.z1, wet: M.wet, seed: M.seed, tries: M.tries, sig: route.map((e) => e.type + (e.crux ? '*' : '')).join(' '), climbs: climbs.length, crux: route.find((e) => e.crux), ms: Date.now() - t0 };
  }

  // into Drafts: the carving (air through the rock, as the Fells' adits carve), the works as extras, the lamps and a
  // smoke over the shaft as props, the headgear over the shaft's head
  function emit(res, T, head) { return drain(emitG(res, T, head)); }
  function* emitG(res, T, head) {
    const sites = new Map(), SITE = 24, V = res.vol, D = (x, z) => {
      const key = Math.floor(x / SITE) + ',' + Math.floor(z / SITE);
      if (!sites.has(key)) { const d = new PA.Ruins.Draft(T, PA.hashInt(res.seed, PA.hashStr('mine' + key)), sn(x), sn(z)); d.kind = 'zone-mine'; sites.set(key, d); }
      return sites.get(key);
    };
    const { x0, y0, z0, nx, ny, nz, data: d } = V;
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      if (!i && k % 4 === 3) yield;
      const b = (k * nx + i) * ny;
      for (let j = 0; j < ny;) {
        if (d[b + j] === C.ROCK) { j++; continue; }
        let e = j;
        while (e + 1 < ny && d[b + e + 1] !== C.ROCK) e++;
        const x = x0 + i * XZ, z = z0 + k * XZ;
        D(x, z).open(x, x + XZ, y0 + j * YL, y0 + (e + 1) * YL, z, z + XZ);
        j = e + 1;
      }
    }
    const W = res.works, kit = PA.KitIron;
    for (const a of W.rungs) D(a[0], a[2]).extras.push({ x0: a[0], y0: a[1], z0: a[2], x1: a[3], y1: a[4], z1: a[5], kind: 'rung', thin: true });
    for (const a of W.rails.concat(W.bars)) D(a[0], a[2]).extras.push({ x0: a[0], y0: a[1], z0: a[2], x1: a[3], y1: a[4], z1: a[5], kind: 'bar', thin: true });
    for (const a of W.beams) D(a[0], a[2]).extras.push({ x0: a[0], y0: a[1], z0: a[2], x1: a[3], y1: a[4], z1: a[5], kind: 'beam', thin: true });
    const ruin = T.era === 'R';
    for (const p of W.posts) if (ruin && PA.hashInt(Math.round(p[0] * 2), Math.round(p[2] * 2)) % 3 === 0) {
      // (in Ruin, a set come down: its post lying across the floor on the rock that fell with it)
      const h = p[3] - p[1], a = (PA.hashInt(Math.round(p[2] * 2), 0x2a7) % 628) / 100, dx = Math.cos(a) * h * 0.8, dz = Math.sin(a) * h * 0.8;
      D(p[0], p[2]).props.push({ type: 'bits', x: p[0], y: p[1], z: p[2], settle: false, parts: [{ k: 'pole', a: [0, 0.1, 0], b: [dx, 0.35, dz], r: 0.11, m: 'wood' }, { k: 'rock', a: [dx * 0.4 - 0.5, 0, dz * 0.4 - 0.5], b: [dx * 0.4 + 0.5, 0.45, dz * 0.4 + 0.5], m: 'stone' }, { k: 'rock', a: [-0.35, 0, -0.35], b: [0.35, 0.3, 0.35], m: 'stone' }] });
    } else D(p[0], p[2]).props.push({ type: 'bits', x: p[0], y: p[1], z: p[2], settle: false, parts: [{ k: 'pole', a: [0, 0, 0], b: [0, p[3] - p[1], 0], r: 0.11, m: 'wood' }].concat(p[4] ? [{ k: 'pole', a: [0, p[3] - p[1] - 0.08, 0], b: [p[4][0], p[3] - p[1] - 0.08, p[4][1]], r: 0.08, m: 'wood' }] : []) });
    for (const a of W.wagons) D(a[0], a[2]).put(a[0], a[3], a[1], a[4], a[2], a[5], kit ? kit.cellOf('rust') : undefined, false);
    for (const L of W.lamps) D(L.x, L.z).props.push(ruin ? Object.assign({}, L, { light: 'tended', s: L.s * 0.8 }) : T.era === 'S' ? Object.assign({}, L, { light: 'oil' }) : L);
    if (head && T.era === 'S') {
      // (in Sail, a horse whim: a timber frame over the shaft and its pulley, the whim where the winding house is to be,
      // its drum under a slated cone and the sweep the horse walks round)
      const h = Math.round(Math.min(head.h || 14, 12) * 4) / 4, at = (u, y, v) => [head.x + u, head.y + y, head.z + v], c = (n) => (kit ? kit.cellOf(n) : undefined), Dh = D(head.x, head.z), put = (u0, y0, v0, u1, y1, v1, m) => { const a = at(u0, y0, v0), b = at(u1, y1, v1); Dh.put(a[0], b[0], a[1], b[1], a[2], b[2], c(m), false); };
      for (const [u0, u1] of [[-3, -2.5], [2.5, 3]]) for (const [v0, v1] of [[-1.25, -0.75], [0.75, 1.25]]) put(u0, 0, v0, u1, h, v1, 'iron');
      put(-3, h, -1.25, 3, h + 0.5, 1.25, 'iron'); put(-3, Math.round(h * 1.8) / 4, -0.25, 3, Math.round(h * 1.8) / 4 + 0.5, 0.25, 'iron');
      const ring = [], R = 1.4, cy = h + 0.5 + R;
      for (let k = 0; k < 12; k++) { const a0 = (k / 12) * 6.283, a1 = ((k + 1) / 12) * 6.283; ring.push({ k: 'pole', a: [Math.cos(a0) * R, cy + Math.sin(a0) * R, 0], b: [Math.cos(a1) * R, cy + Math.sin(a1) * R, 0], r: 0.08, m: 'wood' }); }
      ring.push({ k: 'pole', a: [-0.4, h + 0.5, 0], b: [0, cy, 0], r: 0.06, m: 'wood' }, { k: 'pole', a: [0.4, h + 0.5, 0], b: [0, cy, 0], r: 0.06, m: 'wood' }, { k: 'pole', a: [R, cy, 0], b: [R, 0.5, 0], r: 0.03, m: 'rope' }, { k: 'pole', a: [0, cy + R, 0], b: [0, 2, 7.5], r: 0.03, m: 'rope' });
      for (const [u0, u1] of [[-3.5, -3], [3, 3.5]]) for (const [v0, v1] of [[5.5, 6], [9, 9.5]]) put(u0, 0, v0, u1, 3.5, v1, 'iron');
      put(-1, 0, 6.5, 1, 2.5, 8.5, 'yellow');
      for (let k = 0; k < 5; k++) put(-4 + k * 0.5, 3.5 + k * 0.5, 5 + k * 0.5, 4 - k * 0.5, 4 + k * 0.5, 10 - k * 0.5, 'slate');
      ring.push({ k: 'pole', a: [0, 1.2, 7.5], b: [5.5, 1.2, 9], r: 0.09, m: 'wood' }, { k: 'pole', a: [0, 1.2, 7.5], b: [-5.5, 1.2, 6], r: 0.09, m: 'wood' });
      Dh.props.push({ type: 'bits', x: head.x, y: head.y, z: head.z, settle: false, parts: ring }, { type: 'lamp', x: head.x, y: head.y + 3, z: head.z - 1.2, s: 1.6, light: 'tended' });
    } else if (head) {
      // the headgear: two yellow legs astride the shaft, the sheave deck, the back stay, the winding house behind
      const h = head.h || 14, at = (u, y, v) => [head.x + u, head.y + y, head.z + v], c = (n) => (kit ? kit.cellOf(ruin && n === 'yellow' ? 'rust' : n) : undefined), Dh = D(head.x, head.z);
      for (const [u0, u1] of [[-3.5, -2.5], [2.5, 3.5]]) for (const [v0, v1] of [[-1.5, -0.5], [0.5, 1.5]]) { const a = at(u0, 0, v0), b = at(u1, h, v1); Dh.put(a[0], b[0], a[1], b[1], a[2], b[2], c('yellow'), false); }
      for (const y of [h * 0.33, h * 0.66]) { const a = at(-3.5, y, -1.5), b = at(3.5, y + 0.5, 1.5); Dh.put(a[0], b[0], a[1], b[1], a[2], b[2], c('yellow'), false); }
      // (the sheave wheel over the deck: a ring of iron)
      // (in Ruin the sheave wheel has come off, and lies at the headgear's foot)
      if (ruin) PA.KitRuin.wheel((p) => Dh.props.push(p), head.x + 4.5, head.y, head.z - 3, 2.4, res.seed);
      for (const [u0, u1, y0, y1] of ruin ? [] : [[-2.5, -2, h + 0.75, h + 5.75], [2, 2.5, h + 0.75, h + 5.75], [-2.5, 2.5, h + 5.25, h + 5.75], [-0.25, 0.25, h + 0.75, h + 5.25]]) { const a = at(u0, y0, -0.25), b = at(u1, y1, 0.25); Dh.put(a[0], b[0], a[1], b[1], a[2], b[2], c('black'), false); }
      { const a = at(-3, h, -1), b = at(3, h + 0.75, 1); Dh.put(a[0], b[0], a[1], b[1], a[2], b[2], c('yellow'), false); }
      { const a = at(-0.5, 0, 3), b = at(0.5, h * 0.6, 3.5); Dh.put(a[0], b[0], a[1], b[1], a[2], b[2], c('yellow'), false); }
      { const a = at(-4, 0, 5), b = at(4, 6, 10); Dh.put(a[0], b[0], a[1], b[1], a[2], b[2], c('brick'), false); }
      Dh.props.push(...(ruin ? [] : [{ type: 'smoke', x: head.x + 3, y: head.y + 8, z: head.z + 8, h: 24, w: 0.7 }]), { type: 'lamp', x: head.x, y: head.y + 3, z: head.z - 1.2, s: 1.6, light: 'tended' });
    }
    return [...sites.values()].map((s) => { const R = s.finish(); if (R) R.zone = { id: 'mine', era: T.era || 'I' }; return R; }).filter(Boolean);
  }

  // The Mine where the planner put it: the shaft's head at its zone's way in, the adit on the first riser ahead along the
  // grid axis nearest its way out (the face found where the ground stands 8 m over the head, the mouth half way up it).
  // { res, pieces, head, exit } or null where no mine holds there.
  function place(T, node, seed) { return drain(placeG(T, node, seed)); }
  function* placeG(T, node, seed) {
    const n = node, dx = n.out.x - n.in.x, dz = n.out.z - n.in.z, d = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)];
    const x0 = sn(n.in.x), z0 = sn(n.in.z), y0 = sy(T.height(x0, z0));
    let face = null;
    for (let s = 30; s < 90 && !face; s += 1) if (T.height(x0 + d[0] * s, z0 + d[1] * s) > y0 + 8) face = s;
    if (!face) return null;
    let mouth = face;
    while (mouth > 20 && T.height(x0 + d[0] * mouth, z0 + d[1] * mouth) > y0 + 4) mouth -= 0.5;
    const ex = { x: sn(x0 + d[0] * mouth), z: sn(z0 + d[1] * mouth) };
    ex.y = sy(T.height(ex.x, ex.z) + 0.25);
    const q = { entry: { x: x0, y: y0, z: z0, up: true }, exit: { x: ex.x, y: ex.y, z: ex.z, dir: d }, surface: (x, z) => T.height(x, z) };
    const res = yield* makeG(q, seed === undefined ? T.seed : seed);
    if (!res.ok) return null;
    return { res, pieces: yield* emitG(res, T, { x: x0, y: y0, z: z0, h: 14 }), head: q.entry, exit: q.exit, d };
  }

  PA.ZonesMine = { plan, planG, works, instance, make, emit, place, placeG };
})(typeof globalThis !== 'undefined' ? globalThis : this);
