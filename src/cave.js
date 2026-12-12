// cave.js — cave networks (M-E): a 3D tunnel graph from an entry port to an exit port, and the volume it carves from the rock. Pure.
(function (root) {
  'use strict';
  const PA = root.PA;
  const XZ = 0.5, YL = 0.25, ROCK = 0, AIR = 1, CRAWL = 2, WATER = 3, SHAFT = 4, COVER = 1.0, PORT = 4;
  const snap = (y) => Math.round(y / YL) * YL;

  // q: {entry: {x, y, z, up | dir: [dx, dz]}, exit: {...}, surface(x, z), junctions: [lo, hi]}; dir points into the rock
  function network(q, seed) {
    const r = new PA.RNG(seed), N = new PA.Noise(PA.hashInt(seed, 0xe11)), surf = q.surface;
    const nodes = [], edges = [];
    const node = (x, y, z, o) => { nodes.push(Object.assign({ id: nodes.length, x, y: snap(y), z, room: null, kind: 'bend' }, o)); return nodes.length - 1; };
    const inner = (p) => p.up ? [p.x + r.range(-1, 1), p.y - r.range(6, 8), p.z + r.range(-1, 1)] : [p.x + p.dir[0] * 4, p.y, p.z + p.dir[1] * 4];
    const e0 = node(q.entry.x, q.entry.y, q.entry.z, { kind: 'port' }), x0 = node(q.exit.x, q.exit.y, q.exit.z, { kind: 'port' });
    const [ex, ey, ez] = inner(q.entry), [xx, xy, xz] = inner(q.exit);
    let ux = xx - ex, uz = xz - ez;
    const Lh = Math.hypot(ux, uz) || 1;
    ux /= Lh; uz /= Lh;
    const vx = -uz, vz = ux, k = Math.max(3, Math.min(7, Math.round(Lh / 10) + r.int(-1, 1))), spine = [node(ex, ey, ez, { kind: 'bend' })];
    for (let i = 1; i <= k; i++) {
      const u = Lh * (i + r.range(-0.25, 0.25)) / (k + 1), lat = N.n2(i * 0.7, 3.1) * Math.min(10, Lh * 0.2);
      spine.push(node(ex + ux * u + vx * lat, 0, ez + uz * u + vz * lat, { kind: 'bend' }));
    }
    spine.push(node(xx, xy, xz, { kind: 'bend' }));
    const lat2 = (x, z) => (x - ex) * vx + (z - ez) * vz, lat = (id) => lat2(nodes[id].x, nodes[id].z);
    const hl = (a, b) => Math.hypot(nodes[b].x - nodes[a].x, nodes[b].z - nodes[a].z);
    // junctions: 2 = one loop, 3 = two chained loops, 4 = two loops apart; the crux edge lies outside every loop
    const [jlo, jhi] = q.junctions || [2, 4], J = r.int(jlo, Math.min(jhi, k >= 4 ? 4 : 3));
    const nE = spine.length - 1, crux = r.chance(0.5) ? r.int(0, 1) : r.int(nE - 2, nE - 1), loops = [];
    const free = []; for (let i = 1; i < spine.length - 1; i++) if (i !== crux && i !== crux + 1) free.push(i);
    const sides = [free.filter((i) => i < crux), free.filter((i) => i > crux + 1)], opts = { 2: [], 3: [], 4: [] }, pairs = [];
    for (const S of sides) for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length && S[j] - S[i] <= 3; j++) pairs.push([S[i], S[j]]);
    for (const P of pairs) { opts[2].push([P]); for (const Q of pairs) { if (Q[0] === P[1]) opts[3].push([P, Q]); if (Q[0] > P[1]) opts[4].push([P, Q]); } }
    let J2 = J;
    while (J2 > 2 && !opts[J2].length) J2--;
    if (!opts[J2].length) return null;
    loops.push(...r.pick(opts[J2]));
    for (const L of loops) for (let i = L[0]; i < L[1]; i++) if (i === crux) return null;
    // edge types along the spine, then the rises solved to meet the exit
    const W = { walk: 3, crawl: 0.8, climb: 1.2, drop: 0.5, swim: 0.8, span: 0.6 };
    let swims = 0;
    const draw = (L, avoid) => { const it = Object.keys(W).filter((t) => t !== avoid && (t !== 'swim' || (!swims && L >= 11)) && (t !== 'span' || L >= 10) && (t !== 'crawl' || L >= 5) && ((t !== 'climb' && t !== 'drop') || L >= 5)).map((t) => [t, W[t]]); const t = it.length ? r.weighted(it) : 'walk'; if (t === 'swim') swims++; return t; };
    const range = (t, L, cx) => t === 'walk' ? [-Math.min(4, 0.3 * L), Math.min(4, 0.3 * L)] : t === 'crawl' ? [-Math.min(1, 0.1 * L), Math.min(1, 0.1 * L)] : t === 'climb' ? (cx ? [10, 12] : [4, 8]) : t === 'drop' ? [-7, -4] : [0, 0];
    const capAt = (x, z) => surf(x, z) - COVER - 0.5 - 3.4;
    // rises inside each edge's range summing to R, then moved between edges until every node is under its cap
    const solve = (types, lens, R, cxIdx, y0, caps) => {
      const flip = (lo2, hi2, to) => {
        const c = types.map((t, i) => i).filter((i) => i >= lo2 && i <= hi2 && i !== cxIdx && types[i] !== to && (types[i] === 'walk' || types[i] === 'crawl' || types[i] === 'span' || types[i] === 'swim') && lens[i] >= 5);
        if (!c.length) return false;
        const i = c[r.int(0, c.length - 1)];
        if (types[i] === 'swim') swims--;
        types[i] = to;
        return true;
      };
      for (let g = 0; g < 16; g++) {
        const rg = types.map((t, i) => range(t, lens[i], i === cxIdx));
        const lo = rg.reduce((s, v) => s + v[0], 0), hi = rg.reduce((s, v) => s + v[1], 0);
        if (R < lo - 1e-9 || R > hi + 1e-9) { if (!flip(0, types.length - 1, R > hi ? 'climb' : 'drop')) return null; continue; }
        const f = hi > lo ? (R - lo) / (hi - lo) : 0, d = rg.map((v) => v[0] + (v[1] - v[0]) * f);
        for (let s = 0; s < 30; s++) { const i = r.int(0, d.length - 1), j = r.int(0, d.length - 1), m = r.range(0, 1.5); if (i === j) continue; const m2 = Math.min(m, rg[i][1] - d[i], d[j] - rg[j][0]); if (m2 > 0) { d[i] += m2; d[j] -= m2; } }
        let stuck = null;
        for (let g2 = 0; g2 < 60 && !stuck; g2++) {
          let y = y0, i = -1;
          for (let j = 0; j < caps.length; j++) { y += d[j]; if (y > caps[j] + 1e-6) { i = j; break; } }
          if (i < 0) return d;
          const ex = y - caps[i], js = [], ks = [];
          for (let j = 0; j <= i; j++) if (d[j] > rg[j][0] + 1e-6) js.push(j);
          for (let j = i + 1; j < d.length; j++) if (d[j] < rg[j][1] - 1e-6) ks.push(j);
          if (!js.length) stuck = [0, i, 'drop'];
          else if (!ks.length) stuck = [i + 1, d.length - 1, 'climb'];
          else { const j = js[r.int(0, js.length - 1)], k2 = ks[r.int(0, ks.length - 1)], m = Math.min(ex + 0.25, d[j] - rg[j][0], rg[k2][1] - d[k2]); d[j] -= m; d[k2] += m; }
        }
        if (!stuck || !flip(...stuck)) return null;
      }
      return null;
    };
    const sLens = []; for (let i = 0; i < nE; i++) sLens.push(hl(spine[i], spine[i + 1]));
    const sTypes = sLens.map((L, i) => i === crux ? (L >= 10 && r.chance(0.6) ? 'span' : 'climb') : draw(L));
    const sD = solve(sTypes, sLens, nodes[spine[nE]].y - nodes[spine[0]].y, crux, nodes[spine[0]].y, spine.slice(1, nE).map((id) => capAt(nodes[id].x, nodes[id].z)));
    if (!sD) return null;
    for (let i = 1; i < nE; i++) nodes[spine[i]].y = snap(nodes[spine[i - 1]].y + sD[i - 1]);
    const addEdge = (a, b, type, o) => { edges.push(Object.assign({ id: edges.length, a, b, type, route: false, crux: false, branch: 'spine' }, o)); return edges.length - 1; };
    addEdge(e0, spine[0], q.entry.up ? 'climb' : 'walk', { route: true, port: true });
    for (let i = 0; i < nE; i++) addEdge(spine[i], spine[i + 1], sTypes[i], { route: true, crux: i === crux });
    addEdge(spine[nE], x0, q.exit.up ? 'climb' : 'walk', { route: true, port: true });
    // the other way round each loop: 1–2 waypoints off to one side, a dominant verb the spine's stretch hasn't got
    const junctions = new Set(), alt = [], built = [];
    let lastSide = 1;
    loops.forEach((L, li) => {
      const a = spine[L[0]], b = spine[L[1]], dom = sTypes.slice(L[0], L[1]).sort((p, q2) => (p === 'walk') - (q2 === 'walk'))[0];
      const side = li ? -lastSide : r.sign(), n = hl(a, b) > 16 || r.chance(0.6) ? 2 : 1, way = [];
      lastSide = side;
      for (let j = 1; j <= n; j++) {
        const t = n === 1 ? 0.5 : j === 1 ? 0.1 : 0.9, mx = nodes[a].x + (nodes[b].x - nodes[a].x) * t, mz = nodes[a].z + (nodes[b].z - nodes[a].z) * t;
        let far = -1e9;
        for (let i = L[0]; i <= L[1]; i++) far = Math.max(far, side * lat(spine[i]));
        const off = side * (far + r.range(8, 12)) - lat2(mx, mz);
        way.push([mx + vx * off, mz + vz * off]);
      }
      const P = [[nodes[a].x, nodes[a].z], ...way, [nodes[b].x, nodes[b].z]], lens = [], types = [];
      for (let j = 0; j < P.length - 1; j++) { lens.push(Math.hypot(P[j + 1][0] - P[j][0], P[j + 1][1] - P[j][1])); types.push(draw(lens[j], dom)); }
      if (!types.some((t) => t !== 'walk')) types[r.int(0, types.length - 1)] = lens.every((l) => l < 7) ? 'crawl' : r.pick(['crawl', 'climb']);
      const d = solve(types, lens, nodes[b].y - nodes[a].y, -1, nodes[a].y, way.map(([x, z]) => capAt(x, z)));
      if (!d) return;
      const pts = [a, ...way.map(([x, z]) => node(x, 0, z, { kind: 'bend', branch: 'alt' + li })), b];
      for (let j = 1; j < pts.length - 1; j++) nodes[pts[j]].y = snap(nodes[pts[j - 1]].y + d[j - 1]);
      for (let j = 0; j < pts.length - 1; j++) alt.push(addEdge(pts[j], pts[j + 1], types[j], { branch: 'alt' + li }));
      junctions.add(a); junctions.add(b); built.push(L);
    });
    if (junctions.size < 2) return null;
    // a dead-end gallery off a junction or a spine chamber, away from the loops' side, with something to see at its end
    // it leaves its junction the way with the most room: furthest from every other node along its length
    const from = r.pick([...junctions]), gl = r.range(8, 16);
    let gx = 0, gz = 0, best = -1;
    for (let c = 0; c < 16; c++) {
      const ang = c / 16 * Math.PI * 2 + r.range(-0.1, 0.1), tx = nodes[from].x + Math.cos(ang) * gl, tz = nodes[from].z + Math.sin(ang) * gl;
      let near = 1e9;
      for (const nd of nodes) if (nd.id !== from) for (let t = 0.35; t <= 1; t += 0.325) near = Math.min(near, Math.hypot(nodes[from].x + (tx - nodes[from].x) * t - nd.x, nodes[from].z + (tz - nodes[from].z) * t - nd.z));
      for (const e of edges) if (e.a !== from && e.b !== from) for (let t = 0.35; t <= 1; t += 0.325) for (let u = 0.25; u < 1; u += 0.25) near = Math.min(near, Math.hypot(nodes[from].x + (tx - nodes[from].x) * t - (nodes[e.a].x + (nodes[e.b].x - nodes[e.a].x) * u), nodes[from].z + (tz - nodes[from].z) * t - (nodes[e.a].z + (nodes[e.b].z - nodes[e.a].z) * u)));
      if (near > best) { best = near; gx = tx; gz = tz; }
    }
    const gal = node(gx, nodes[from].y + snap(r.range(-0.3, 0.3) * gl * 0.3), gz, { kind: 'gallery', sight: r.pick(['fossil', 'lake', 'wreck', 'crystal', 'old-works', 'bones']) });
    addEdge(from, gal, r.chance(0.35) ? 'crawl' : 'walk', { branch: 'gallery' });
    // rooms: junctions and the gallery end always, other spine nodes sometimes
    for (const nd of nodes) {
      if (nd.kind === 'port') continue;
      const j = junctions.has(nd.id);
      if (j) nd.kind = 'junction';
      if (j || nd.kind === 'gallery' || r.chance(0.4)) { const R = j ? r.range(2.5, 6) : nd.kind === 'gallery' || nd.branch ? r.range(2, 3.5) : r.range(2, 4.5); nd.room = { rx: R * r.range(0.8, 1.2), rz: R * r.range(0.8, 1.2), hmin: r.range(2.6, 3.2), hmax: 0 }; nd.room.hmax = nd.room.hmin + r.range(0.8, Math.min(4, R)); if (nd.kind === 'bend') nd.kind = 'chamber'; }
    }
    for (const nd of nodes) {
      if (nd.kind === 'port') continue;
      const room = surf(nd.x, nd.z) - nd.y - COVER - 0.5;
      if (room < 3.4) return null;
      if (nd.room) { nd.room.hmax = Math.min(nd.room.hmax, room - 0.6); if (nd.room.hmin > nd.room.hmax) nd.room.hmin = nd.room.hmax; }
    }
    for (const e of edges) shape(e, nodes, r, N);
    // light: lamps along the true route; daylight down the last room before the exit and sometimes down a branch
    const lamps = [], shafts = [];
    for (const e of edges) {
      if (!e.route) continue;
      let next = r.range(2, 5);
      for (let i = 0, run = 0; i < e.s.length; i++) {
        const s = e.s[i];
        run += XZ;
        if (run < next || s.h < 2) continue;
        run = 0; next = r.range(6, 9);
        const side = (i & 1) ? 1 : -1;
        lamps.push({ x: s.x + s.nx * side * (s.r - 0.25), y: s.f + 2.0, z: s.z + s.nz * side * (s.r - 0.25), edge: e.id });
      }
      if (e.crux) for (const id of [e.a, e.b]) lamps.push({ x: nodes[id].x, y: nodes[id].y + 2.2, z: nodes[id].z, edge: e.id, crux: true });
    }
    const roomsOnRoute = spine.filter((id) => nodes[id].room);
    const last = roomsOnRoute.length ? roomsOnRoute[roomsOnRoute.length - 1] : spine[nE];
    const shaftAt = (id, branch) => { const nd = nodes[id], top = surf(nd.x, nd.z); if (top - nd.y < 4) return; shafts.push({ x: nd.x, z: nd.z, y0: nd.y + (nd.room ? nd.room.hmin : 2.4) - 0.5, y1: top + 0.5, r: r.range(0.75, 1.1), node: id, branch }); };
    shaftAt(last, 'spine');
    const altRooms = nodes.filter((nd) => nd.branch && nd.branch.startsWith('alt') && nd.room);
    if (altRooms.length && r.chance(0.5)) shaftAt(r.pick(altRooms).id, altRooms[0].branch);
    const light = {};
    for (const j of junctions) {
      light[j] = edges.filter((e) => e.a === j || e.b === j).map((e) => ({ edge: e.id, light: e.route ? 'lamp' : e.branch === 'gallery' ? 'dark' : shafts.some((s) => s.branch === e.branch) ? 'daylight' : 'dark' }));
    }
    return { nodes, edges, spine, loops: built, junctions: [...junctions], crux: edges.find((e) => e.crux).id, lamps, shafts, light, entry: e0, exit: x0, surface: surf, port: [q.entry, q.exit] };
  }

  // the samples of an edge: a bent path from a to b every XZ, each with its floor f, half-width r, height h and what it carves
  function shape(e, nodes, r, N) {
    const A = nodes[e.a], B = nodes[e.b], L = Math.hypot(B.x - A.x, B.z - A.z), n = Math.max(2, Math.ceil(L / XZ)), dx = (B.x - A.x) / (L || 1), dz = (B.z - A.z) / (L || 1);
    const amp = Math.min(3, L * 0.12), ph = r.range(0, 50), wide = e.type === 'crawl' ? r.range(0.5, 0.75) : r.range(0.6, 1.5), tall = e.type === 'crawl' ? r.range(1.0, 1.25) : r.range(2.4, 3.2);
    const s = [], ra = A.room ? Math.min(A.room.rx, A.room.rz) : 1, rb = B.room ? Math.min(B.room.rx, B.room.rz) : 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n, off = amp * N.n2(ph + t * L * 0.08, 0.5) * Math.sin(Math.PI * t);
      s.push({ x: A.x + (B.x - A.x) * t - dz * off, z: A.z + (B.z - A.z) * t + dx * off, f: A.y, r: wide, h: tall, v: AIR, nx: -dz, nz: dx });
    }
    const at = (d) => Math.max(1, Math.min(n - 1, Math.round(d / XZ)));
    e.cols = []; e.pools = [];
    if (e.type === 'walk' || e.type === 'crawl') {
      for (let i = 0; i <= n; i++) s[i].f = snap(A.y + (B.y - A.y) * i / n);
      if (e.type === 'crawl') {
        const i0 = at(ra + 0.5), i1 = at(L - rb - 0.5);
        if ((i1 - i0) * XZ < 2) e.type = 'walk';
        if (e.type === 'crawl') for (let i = 0; i <= n; i++) if (i < i0 || i > i1) { s[i].h = 2.4; s[i].r = 0.75; } else s[i].v = CRAWL;
        e.crawl = e.type === 'crawl' ? (i1 - i0) * XZ : 0;
        if (e.type === 'walk') for (const p of s) { p.h = Math.max(p.h, 2.4); p.r = Math.max(p.r, 0.6); }
      }
    } else if (e.type === 'climb' || e.type === 'drop') {
      const up = B.y > A.y, ip = up ? at(L - rb - 1.2) : at(ra + 1.2), lo = Math.min(A.y, B.y), hi = Math.max(A.y, B.y), sr = r.range(0.9, 1.3);
      for (let i = 0; i <= n; i++) s[i].f = (i < ip) ? A.y : (i > ip ? B.y : lo);
      const pool = e.type === 'drop' && !e.crux ? 2.0 : 0;
      e.cols.push({ x: s[ip].x, z: s[ip].z, r: sr, y0: lo - pool, y1: hi + tall, v: AIR });
      if (pool) e.pools.push({ x: s[ip].x, z: s[ip].z, r: sr, y0: lo - pool, y1: lo - 0.5 });
      e.shaft = { x: s[ip].x, z: s[ip].z, r: sr, y0: lo, y1: hi, up };
    } else {
      // swim and span: level, with a flooded trough or a chasm in the middle
      const len = e.type === 'swim' ? r.range(5, 6.5) : e.crux ? r.range(4, 6) : r.range(3, 4.5), mid = (ra + L - rb) / 2, i0 = at(mid - len / 2), i1 = at(mid + len / 2);
      const depth = e.type === 'swim' ? 2.0 : e.crux ? r.range(12, 16) : 4.0, water = e.type === 'swim' ? A.y - 0.5 : e.crux ? null : A.y - 2.0;
      for (let i = 0; i <= n; i++) s[i].f = A.y;
      for (let i = i0; i <= i1; i++) { e.cols.push({ x: s[i].x, z: s[i].z, r: s[i].r, y0: A.y - depth, y1: A.y, v: AIR }); if (water != null) e.pools.push({ x: s[i].x, z: s[i].z, r: s[i].r, y0: A.y - depth, y1: water }); }
      e.gap = { from: [s[i0 - 1].x, A.y, s[i0 - 1].z], to: [s[i1 + 1].x, A.y, s[i1 + 1].z], len: (i1 - i0 + 2) * XZ, depth, water: water != null };
    }
    e.s = s;
    e.len = L;
  }

  // the carve volume over the network's box: 0 rock (leave), 1 air, 2 crawl air, 3 water, 4 daylight shaft
  function carve(net, o) {
    const skip = o && o.skip != null ? o.skip : -1, N = new PA.Noise(0x5eed ^ net.nodes.length);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    const grow = (x, y, z, m) => { x0 = Math.min(x0, x - m); x1 = Math.max(x1, x + m); z0 = Math.min(z0, z - m); z1 = Math.max(z1, z + m); y0 = Math.min(y0, y - 1); y1 = Math.max(y1, y + 1); };
    for (const nd of net.nodes) { const R = nd.room ? Math.max(nd.room.rx, nd.room.rz) * 1.4 : 2; grow(nd.x, nd.y - 1, nd.z, R); grow(nd.x, nd.y + (nd.room ? nd.room.hmax + 1 : 4), nd.z, R); }
    for (const e of net.edges) { for (const s of e.s) { grow(s.x, s.f, s.z, s.r + 1); grow(s.x, s.f + s.h, s.z, 1); } for (const c of e.cols) { grow(c.x, c.y0, c.z, c.r + 1); grow(c.x, c.y1, c.z, c.r + 1); } }
    for (const sh of net.shafts) { grow(sh.x, sh.y0, sh.z, sh.r + 1); grow(sh.x, sh.y1, sh.z, sh.r + 1); }
    x0 = Math.floor(x0 / XZ) * XZ; z0 = Math.floor(z0 / XZ) * XZ; y0 = Math.floor(y0 / YL) * YL;
    const nx = Math.ceil((x1 - x0) / XZ), ny = Math.ceil((y1 - y0) / YL), nz = Math.ceil((z1 - z0) / XZ), d = new Uint8Array(nx * ny * nz);
    const idx = (i, j, k) => (k * nx + i) * ny + j;
    const column = (x, z, rr, ya, yb, v) => {
      const ia = Math.max(0, Math.floor((x - rr - x0) / XZ)), ib = Math.min(nx - 1, Math.ceil((x + rr - x0) / XZ)), ka = Math.max(0, Math.floor((z - rr - z0) / XZ)), kb = Math.min(nz - 1, Math.ceil((z + rr - z0) / XZ));
      const ja = Math.max(0, Math.round((ya - y0) / YL)), jb = Math.min(ny, Math.round((yb - y0) / YL));
      for (let k = ka; k <= kb; k++) for (let i = ia; i <= ib; i++) {
        const cx = x0 + (i + 0.5) * XZ, cz = z0 + (k + 0.5) * XZ;
        if ((cx - x) ** 2 + (cz - z) ** 2 > rr * rr) continue;
        const b = (k * nx + i) * ny;
        for (let j = ja; j < jb; j++) { const c = d[b + j]; if (v === AIR ? c !== WATER : v === WATER ? c !== ROCK : c === ROCK) d[b + j] = v; }
      }
    };
    for (const nd of net.nodes) {
      if (!nd.room) continue;
      const R = nd.room, ia = Math.max(0, Math.floor((nd.x - R.rx * 1.4 - x0) / XZ)), ib = Math.min(nx - 1, Math.ceil((nd.x + R.rx * 1.4 - x0) / XZ)), ka = Math.max(0, Math.floor((nd.z - R.rz * 1.4 - z0) / XZ)), kb = Math.min(nz - 1, Math.ceil((nd.z + R.rz * 1.4 - z0) / XZ));
      for (let k = ka; k <= kb; k++) for (let i = ia; i <= ib; i++) {
        const cx = x0 + (i + 0.5) * XZ, cz = z0 + (k + 0.5) * XZ, q2 = ((cx - nd.x) / R.rx) ** 2 + ((cz - nd.z) / R.rz) ** 2, lim = 1 + 0.4 * N.n2(cx * 0.35 + nd.id * 7.1, cz * 0.35);
        if (q2 > lim) continue;
        const top = nd.y + R.hmin + (R.hmax - R.hmin) * Math.sqrt(Math.max(0, 1 - q2 / Math.max(lim, 0.2))) + 0.6 * Math.max(0, N.n2(cx * 0.5, cz * 0.5 + nd.id * 3.3));
        const b = (k * nx + i) * ny, ja = Math.max(0, Math.round((nd.y - y0) / YL)), jb = Math.min(ny, Math.round((top - y0) / YL));
        for (let j = ja; j < jb; j++) if (d[b + j] !== WATER) d[b + j] = AIR;
      }
    }
    for (const e of net.edges) {
      if (e.id === skip) continue;
      for (const s of e.s) column(s.x, s.z, s.r, s.f, s.f + s.h, s.v);
      for (const c of e.cols) column(c.x, c.z, c.r, c.y0, c.y1, c.v);
    }
    for (const e of net.edges) if (e.id !== skip) for (const p of e.pools) column(p.x, p.z, p.r, p.y0, p.y1, WATER);
    for (const sh of net.shafts) column(sh.x, sh.z, sh.r, sh.y0, sh.y1, SHAFT);
    return { x0, y0, z0, nx, ny, nz, data: d, at: (x, y, z) => { const i = Math.floor((x - x0) / XZ), j = Math.floor((y - y0) / YL), k = Math.floor((z - z0) / XZ); return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? ROCK : d[idx(i, j, k)]; } };
  }

  // the checks: ceilings, breakthroughs, the true route and the crux carved and connected, branches apart from each other
  function check(net, vol) { const it = checkG(net, vol); for (;;) { const r = it.next(); if (r.done) return r.value; } }
  // (the same, a row of columns at a time)
  function* checkG(net, vol) {
    const { x0, y0, z0, nx, ny, nz, data: d } = vol, out = { ceiling: 0, breach: 0, connected: false, bypass: false, apart: true };
    const nearPort = (x, z) => net.port.some((p) => Math.hypot(x - p.x, z - p.z) < PORT + 1);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const b = (k * nx + i) * ny, cx = x0 + (i + 0.5) * XZ, cz = z0 + (k + 0.5) * XZ, top = net.surface(cx, cz), port = nearPort(cx, cz);
      for (let j = 0; j < ny; j++) {
        const v = d[b + j];
        if (v === ROCK) continue;
        if (v !== SHAFT && !port && y0 + (j + 1) * YL > top - COVER) out.breach++;
        if ((j === 0 || d[b + j - 1] === ROCK) && v !== WATER) {
          let t = j, crawl = false;
          while (t < ny && d[b + t] !== ROCK) { if (d[b + t] === CRAWL) crawl = true; t++; }
          if (!crawl && (t - j) * YL < 2.2 - 1e-6 && !(t === ny)) out.ceiling++;
        }
      }
      if (i === nx - 1) yield;
    }
    const flood = (D) => {
      const seen = new Uint8Array(nx * ny * nz), cell = (p) => [Math.floor((p.x - x0) / XZ), Math.floor((p.y + 0.6 - y0) / YL), Math.floor((p.z - z0) / XZ)];
      const [si, sj, sk] = cell(net.port[0]), [ti, tj, tk] = cell(net.port[1]);
      const st = [(sk * nx + si) * ny + sj];
      if (!D[st[0]]) return false;
      seen[st[0]] = 1;
      const goal = (tk * nx + ti) * ny + tj;
      while (st.length) {
        const c = st.pop();
        if (c === goal) return true;
        const j = c % ny, ik = (c - j) / ny, i = ik % nx, k = (ik - i) / nx;
        const nb = [j + 1 < ny ? c + 1 : -1, j > 0 ? c - 1 : -1, i + 1 < nx ? c + ny : -1, i > 0 ? c - ny : -1, k + 1 < nz ? c + nx * ny : -1, k > 0 ? c - nx * ny : -1];
        for (const o of nb) if (o >= 0 && !seen[o] && D[o]) { seen[o] = 1; st.push(o); }
      }
      return false;
    };
    out.connected = flood(d);
    yield;
    const cut = carve(net, { skip: net.crux });
    out.bypass = cut.x0 === x0 && cut.nx === nx && cut.ny === ny && cut.nz === nz ? flood(cut.data) : true;
    // separate branches: no two edges that share no node come within their widths + 1.5 m of rock, unless one passes ≥1.5 m over the other
    const E = net.edges, ext = E.map((e) => e.s.map((p) => { let lo = p.f, hi = p.f + p.h; for (const c of e.cols) if (Math.hypot(c.x - p.x, c.z - p.z) < c.r + p.r + 1) { lo = Math.min(lo, c.y0); hi = Math.max(hi, c.y1); } return [lo, hi]; }));
    for (let a = 0; a < E.length && out.apart; a++) for (let b = a + 1; b < E.length && out.apart; b++) {
      const A = E[a], B = E[b], shared = [A.a, A.b].filter((n) => n === B.a || n === B.b).map((n) => net.nodes[n]);
      if (shared.length > 1) continue;
      const near = (p) => shared.some((n) => Math.hypot(p.x - n.x, p.z - n.z) < (n.room ? Math.max(n.room.rx, n.room.rz) * 1.2 : 0) + 5);
      for (let i = 0; i < A.s.length && out.apart; i += 2) for (let j = 0; j < B.s.length; j += 2) {
        const p = A.s[i], s = B.s[j];
        if (Math.hypot(p.x - s.x, p.z - s.z) > p.r + s.r + 1.5 || near(p) || near(s)) continue;
        const [pa, pb] = ext[a][i], [sa, sb] = ext[b][j];
        if (pa < sb + 1.5 && sa < pb + 1.5) { out.apart = false; out.clash = [A.id, B.id]; break; }
      }
    }
    yield;
    for (const nd of net.nodes) for (const m of net.nodes) {
      if (m.id <= nd.id || !nd.room || !m.room || (nd.kind === 'gallery' ? 'g' : nd.branch || 's') === (m.kind === 'gallery' ? 'g' : m.branch || 's')) continue;
      if (Math.hypot(nd.x - m.x, nd.z - m.z) < Math.max(nd.room.rx, nd.room.rz) * 1.2 + Math.max(m.room.rx, m.room.rz) * 1.2 + 1 && Math.abs(nd.y - m.y) < 5 && !E.some((e) => (e.a === nd.id && e.b === m.id) || (e.b === nd.id && e.a === m.id))) out.apart = false;
    }
    out.ok = !out.ceiling && !out.breach && out.connected && !out.bypass && out.apart;
    return out;
  }

  // network + carve + check, re-rolled on a sub-seed until it holds (≤ tries)
  function make(q, seed) {
    const t0 = Date.now(), tries = q.tries || 16;
    let last = null;
    for (let a = 0; a < tries; a++) {
      const J = 2 + PA.hashInt(seed, 0xca7d) % 3, net = network(a < 16 ? Object.assign({}, q, { junctions: [J, J] }) : q, PA.hashInt(seed, 0xca7e + a));
      if (!net) continue;
      const vol = carve(net), rep = check(net, vol);
      last = { net, vol, report: Object.assign(rep, { attempts: a + 1, ms: Date.now() - t0 }) };
      if (rep.ok) return last;
    }
    return last || { net: null, vol: null, report: { ok: false, attempts: tries, ms: Date.now() - t0 } };
  }

  PA.Cave = { network, carve, check, checkG, make, ROCK, AIR, CRAWL, WATER, SHAFT, XZ, YL };
})(typeof globalThis !== 'undefined' ? globalThis : this);
