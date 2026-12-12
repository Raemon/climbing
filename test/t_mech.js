'use strict';
// The generative mechanisms (wfc.js, growth.js, cave.js), over many seeds: each is deterministic, keeps its constraints, runs inside its
// budget and comes out different seed to seed. Checks:
//   wfc:    town roofs over grown plans and pier fields with a pinned route: every pair of neighbouring tops joined by a move or blocked,
//           pins kept, a catch ≤6 m under every high route top, restarts ≤20 in 99% of instances;
//   growth: street agents (connected to the quay, ≤6 agents, stairs where it climbs), lots (every cell in one lot, sizes in class),
//           trees grown to their route attractors with bars every PITCH of rise, rifts carved around kept cells;
//   cave:   ports connected through the carve, 2–4 junctions, a loop, a dead-end gallery, the crux unbypassable, ceilings ≥2.2 m
//           except crawls, no breach of the surface but at ports and shafts, lamps only on the true route.
// usage: node test/t_mech.js [seeds]    MECH_SAMPLES=dir to draw examples (default /tmp/mech_samples)    VERBOSE=1
const path = require('path'), fs = require('fs'), zlib = require('zlib');
for (const f of ['core', 'noise', 'wfc', 'growth', 'cave']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, { WFC, Growth, Cave } = PA;
const N = process.argv[2] ? +process.argv[2] : 40;
const VERBOSE = !!process.env.VERBOSE, OUT = process.env.MECH_SAMPLES ? (process.env.MECH_SAMPLES === '1' ? '/tmp/mech_samples' : process.env.MECH_SAMPLES) : null;
let fails = 0;
const fail = (m) => { console.log('FAIL: ' + m); fails++; };
const check = (ok, m) => { if (!ok) fail(m); else if (VERBOSE) console.log('  ok', m); };
const hash = (a) => { let h = 2166136261; for (let i = 0; i < a.length; i++) { h ^= a[i] & 0xff; h = Math.imul(h, 16777619); h ^= (a[i] >> 8) & 0xff; h = Math.imul(h, 16777619); } return h >>> 0; };
const pct = (xs, p) => { const s = xs.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const mean = (xs) => xs.reduce((s, v) => s + v, 0) / xs.length;
if (OUT) fs.mkdirSync(OUT, { recursive: true });

function png(file, w, h, px) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; px.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  const T = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
  const crc = (b) => { let c = 0xffffffff; for (const v of b) c = T[(c ^ v) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const hd = Buffer.alloc(13); hd.writeUInt32BE(w, 0); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
const canvas = (w, h, bg) => { const px = Buffer.alloc(w * h * 3); for (let i = 0; i < w * h; i++) px.set(bg, i * 3); return { w, h, px, set(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < w && y < h) px.set(c, (y * w + x) * 3); } }; };

// ---------- growth: streets and lots ----------
const slope = (seed) => { const n = new PA.Noise(seed); return (x, z) => z * 0.22 + 2 * n.n2(x * 0.03, z * 0.03); };
const town = (seed, w = 36, d = 26) => { const ground = slope(seed), S = Growth.streets({ w, d, ground }, seed), L = Growth.lots(S, {}, seed); return { S, L, ground }; };
{
  const t0 = Date.now(), sigs = new Set(), kinds = {}, ms = [], agents = [];
  let lotsN = 0;
  for (let s = 1; s <= N; s++) {
    const t = Date.now(), { S, L, ground } = town(s);
    ms.push(Date.now() - t);
    const again = town(s);
    check(hash(S.grid) === hash(again.S.grid) && L.lots.length === again.L.lots.length, `streets ${s}: deterministic`);
    const { w, d, grid } = S, seen = new Uint8Array(w * d), st = [];
    for (let x = 0; x < w; x++) { seen[x] = 1; st.push(x); }
    while (st.length) { const c = st.pop(), x = c % w, z = (c / w) | 0; for (const [X, Z] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) { const o = Z * w + X; if (X >= 0 && Z >= 0 && X < w && Z < d && grid[o] && !seen[o]) { seen[o] = 1; st.push(o); } } }
    let cut = 0, lanes = 0;
    for (let c = 0; c < w * d; c++) if (grid[c]) { lanes++; if (!seen[c]) cut++; }
    check(!cut, `streets ${s}: every lane reaches the quay (${cut} cut off)`);
    check(S.agents.length <= 6 && S.agents.length >= 2, `streets ${s}: ${S.agents.length} agents in 2..6`);
    check(lanes >= w + 3 * 8, `streets ${s}: lanes inland (${lanes - w})`);
    check(S.segs.every((g) => g.stairs === Math.abs(ground(g.x1 * 2, g.z1 * 2) - ground(g.x0 * 2, g.z0 * 2)) > 0.5), `streets ${s}: stairs where a step rises > 0.5`);
    agents.push(S.agents.length);
    let orphan = 0, badSize = 0;
    for (let c = 0; c < w * d; c++) if (!grid[c] && L.owner[c] < 0) orphan++;
    for (const lot of L.lots) {
      kinds[lot.kind] = (kinds[lot.kind] || 0) + 1;
      if (Growth.LOTS[lot.kind]) { const sp = Growth.LOTS[lot.kind].map((v) => Math.max(1, Math.round(v / 2))), lo = Math.min(lot.w, lot.d), hi = Math.max(lot.w, lot.d); if (lo < sp[0] || lo > sp[1] || hi < sp[2] || hi > sp[3]) { if (lot.kind !== 'yard') badSize++; } }
      for (let j = lot.z; j < lot.z + lot.d; j++) for (let i = lot.x; i < lot.x + lot.w; i++) if (grid[j * w + i]) orphan++;
    }
    check(!orphan, `lots ${s}: every block cell in exactly one lot, no lot on a lane (${orphan})`);
    check(!badSize, `lots ${s}: ${badSize} lots outside their class sizes`);
    lotsN += L.lots.length;
    sigs.add(hash(grid));
  }
  check(sigs.size >= N * 0.95, `streets: ${sigs.size}/${N} distinct plans`);
  for (const k of ['cottage', 'tenement', 'warehouse', 'tower', 'yard']) check((kinds[k] || 0) >= N * 0.1, `lots: ${k} appears (${kinds[k] || 0})`);
  check(pct(ms, 0.99) <= 40, `streets+lots p99 ${pct(ms, 0.99)} ms ≤ 40`);
  console.log(`streets+lots: ${N} plans, ${sigs.size} distinct, agents ${Math.min(...agents)}–${Math.max(...agents)}, ${(lotsN / N).toFixed(0)} lots/plan`, JSON.stringify(kinds), `mean ${mean(ms).toFixed(1)} ms, ${Date.now() - t0} ms`);
}

// ---------- wfc ----------
// a tiny kit: 3 colours, no two neighbours alike along x, anything along z
{
  const K = WFC.compile({ n: 3, allow: (a, b, d) => d < 2 ? a !== b : true });
  for (let s = 1; s <= 20; s++) {
    const pin = new Map([[0, [1]], [7, [2]]]), R = WFC.solve(K, { w: 8, h: 6, pin }, s);
    check(R.ok && R.cells[0] === 1 && R.cells[7] === 2, `wfc toy ${s}: pins kept`);
    let bad = 0;
    for (let z = 0; z < 6; z++) for (let x = 0; x < 7; x++) if (R.cells[z * 8 + x] === R.cells[z * 8 + x + 1]) bad++;
    check(!bad, `wfc toy ${s}: adjacency kept`);
  }
  const R = WFC.solve(WFC.compile({ n: 2, allow: (a, b) => a !== b }), { w: 3, h: 1, pin: new Map([[0, [0]], [2, [1]]]) }, 1);
  check(!R.ok, 'wfc toy: an impossible pin pattern is reported, not solved');
}

// random kits (8 modules, 45% of pairs allowed) on 20 × 20 with pins: contradictions are found by backtracking and restarts, every answer holds
{
  const res = [], bts = [];
  let bad = 0, ok = 0, root = 0;
  for (let s = 1; s <= N; s++) {
    const r = new PA.RNG(s), n = 8, M = [];
    for (let a = 0; a < n; a++) { M.push([]); for (let b = 0; b < n; b++) M[a].push(b < a ? M[b][a] : r.chance(0.45)); }
    const K = WFC.compile({ n, allow: (a, b) => M[a][b], sym: true }), pin = new Map();
    for (let i = 0; i < 6; i++) pin.set(r.int(0, 399), [r.int(0, n - 1)]);
    const R = WFC.solve(K, { w: 20, h: 20, pin }, s);
    if (!R.ok) { if (R.root) root++; else res.push(99); continue; }
    ok++; res.push(R.restarts); bts.push(R.backtracks);
    check(hash(WFC.solve(K, { w: 20, h: 20, pin }, s).cells) === hash(R.cells), `wfc random ${s}: deterministic`);
    for (let c = 0; c < 400; c++) { if (c % 20 < 19 && !M[R.cells[c]][R.cells[c + 1]]) bad++; if (c + 20 < 400 && !M[R.cells[c]][R.cells[c + 20]]) bad++; }
    for (const [c, m] of pin) if (R.cells[c] !== m[0]) bad++;
  }
  check(!bad, `wfc random: ${bad} broken constraints`);
  check(pct(res, 0.99) <= 20, `wfc random: restarts p99 ${pct(res, 0.99)} ≤ 20`);
  console.log(`wfc random kits: ${ok} solved, ${root} proven impossible, restarts p99 ${pct(res, 0.99)} max ${Math.max(...res)}, backtracks mean ${mean(bts).toFixed(1)}`);
}

// labels: every inner band joins, the gaps between bands are forbidden
check(WFC.label(0.5) === 'walk' && WFC.label(1) === 'V' && WFC.label(-2.5) === 'C' && WFC.label(3.5) === 'K' && WFC.label(6) === 'blocked', 'labels: walk, V, C, K, blocked');
check(WFC.label(1.5) === null && WFC.label(3.0) === null && WFC.label(4.5) === null, 'labels: the lookalike zones are forbidden');

const roofRoute = (S, L, ground, r) => {
  const { w, d, grid } = S, lotH = new Map(), route = [], used = new Set();
  const free = []; for (let c = w; c < w * d; c++) if (!grid[c] && Growth.LOTS[L.lots[L.owner[c]].kind] && L.lots[L.owner[c]].kind !== 'yard') free.push(c);
  if (!free.length) return route;
  let c = free[r.int(0, free.length - 1)], h = null;
  for (let i = 0; i < 18; i++) {
    const lot = L.lots[L.owner[c]];
    if (!lotH.has(lot.id)) {
      const st = WFC.STOREYS[lot.kind], g = ground((c % w) * 2, ((c / w) | 0) * 2);
      const x = c % w, z = (c / w) | 0, near = [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]].map(([X, Z]) => Z * w + X).filter((o) => used.has(o)).map((o) => route.find((u) => u.c === o).h);
      const opts = h == null ? [Math.round((g + r.range(st[0], st[1])) * 4) / 4] : [0, 0.25, 0.5, 1, -1, 2, -2, 2.5, -2.5, 3.5, -3.5].map((v) => h + v).filter((v) => v >= g + 3 && near.every((u) => WFC.label(v - u) !== null));
      if (!opts.length) break;
      lotH.set(lot.id, opts[r.int(0, opts.length - 1)]);
    }
    h = lotH.get(lot.id);
    { const x = c % w, z = (c / w) | 0; if ([[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]].map(([X, Z]) => Z * w + X).some((o) => used.has(o) && WFC.label(route.find((u) => u.c === o).h - h) === null)) break; }
    route.push({ c, h }); used.add(c);
    const x = c % w, z = (c / w) | 0, nb = [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]].map(([X, Z]) => Z * w + X).filter((o) => o >= w && o < w * d && Math.abs((o % w) - x) <= 1 && !grid[o] && !used.has(o) && L.lots[L.owner[o]].kind !== 'yard' && L.lots[L.owner[o]].kind !== 'gap');
    if (!nb.length) break;
    c = nb[r.int(0, nb.length - 1)];
  }
  return route;
};
const roofProblem = (seed) => {
  const { S, L, ground } = town(seed), { w, d } = S, nc = w * d, kind = [], lot = new Int32Array(nc), gr = new Float64Array(nc);
  for (let c = 0; c < nc; c++) { const k = S.grid[c] ? 'lane' : L.lots[L.owner[c]].kind; kind.push(k === 'gap' ? 'lane' : k); lot[c] = S.grid[c] ? -1 : L.owner[c]; gr[c] = ground((c % w) * 2, ((c / w) | 0) * 2); }
  return { S, L, q: { w, h: d, ground: gr, kind, lot, route: roofRoute(S, L, ground, new PA.RNG(seed * 7 + 1)) } };
};
let roofSample = null;
{
  const t0 = Date.now(), restarts = [], ms = [], sigs = new Set(), types = {};
  let kit = null, unsolved = 0, labelled = 0;
  for (let s = 1; s <= N; s++) {
    const { q, S, L } = roofProblem(s);
    q.kit = kit;
    const t = Date.now(), R = WFC.roofs(q, s);
    ms.push(Date.now() - t); kit = R.kit;
    if (!R.ok) { unsolved++; restarts.push(99); if (VERBOSE) console.log('roofs', s, R.root ? 'root' : 'restarts'); continue; }
    restarts.push(R.restarts);
    if (s === 3) roofSample = { R, q, S, L };
    const R2 = WFC.roofs(Object.assign({}, q, { kit }), s);
    check(R2.ok && hash(R2.cells) === hash(R.cells), `roofs ${s}: deterministic`);
    const T = R.tops, ground = (t) => t.type === 'lane' || t.type === 'yard';
    let bad = 0, pinBad = 0, noCatch = 0;
    for (let c = 0; c < q.w * q.h; c++) {
      const x = c % q.w, z = (c / q.w) | 0;
      for (const o of [x + 1 < q.w ? c + 1 : -1, z + 1 < q.h ? c + q.w : -1]) {
        if (o < 0 || ground(T[c]) || ground(T[o])) continue;
        labelled++;
        if (WFC.label(T[o].h - T[c].h) === null) bad++;
      }
      types[T[c].type] = (types[T[c].type] || 0) + 1;
    }
    for (const t of q.route) {
      if (T[t.c].type !== 'flat' || Math.abs(T[t.c].h - t.h) > 0.13) pinBad++;
      if (t.h - q.ground[t.c] > 6) {
        const x = t.c % q.w, z = (t.c / q.w) | 0, nb = [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]].filter(([X, Z]) => X >= 0 && Z >= 0 && X < q.w && Z < q.h).map(([X, Z]) => T[Z * q.w + X]);
        if (!nb.some((u) => ground(u) ? u.h >= t.h - 8.5 : u.type !== 'pitched' && u.type !== 'skylight' && u.h >= t.h - 6 && u.h <= t.h)) noCatch++;
      }
    }
    check(!bad, `roofs ${s}: ${bad} neighbouring tops in a lookalike zone`);
    check(!pinBad, `roofs ${s}: route pins kept`);
    check(!noCatch, `roofs ${s}: a catch under every high route top, roof ≤6 m or lane ≤8.5 m (${noCatch} without)`);
    sigs.add(hash(R.cells));
  }
  check(unsolved <= N * 0.01, `roofs: ${unsolved} unsolved`);
  check(pct(restarts, 0.99) <= 20, `roofs: restarts p99 ${pct(restarts, 0.99)} ≤ 20`);
  check(pct(ms, 0.95) <= 450, `roofs: p95 ${pct(ms, 0.95)} ms ≤ 450`);
  check(sigs.size === N - unsolved, `roofs: ${sigs.size} distinct roofscapes`);
  console.log(`roofs: ${N} towns, restarts mean ${mean(restarts).toFixed(2)} p99 ${pct(restarts, 0.99)} max ${Math.max(...restarts)}, ${labelled} labelled pairs, ms mean ${mean(ms).toFixed(0)} p95 ${pct(ms, 0.95)}, ${Date.now() - t0} ms`, JSON.stringify(types));
}

// pier fields (M11-like): piers at 0…+4 m over 4 m channels; a route of labelled steps pinned through it
{
  const lv = []; for (let h = 0; h <= 4; h += 0.25) lv.push(h);
  const n = lv.length + 1, hOf = (m) => m === lv.length ? -4 : lv[m];
  const K = WFC.compile({ n, allow: (a, b) => a === lv.length || b === lv.length || WFC.label(hOf(b) - hOf(a)) !== null, weight: (m) => m === lv.length ? 0.6 : 1 });
  const restarts = [], ms = [], sigs = new Set();
  let unsolved = 0;
  for (let s = 1; s <= N; s++) {
    const r = new PA.RNG(s), w = 14, h = 20, pin = new Map();
    let x = r.int(2, w - 3), hh = 2;
    for (let z = 0; z < h; z++) {
      pin.set(z * w + x, [lv.indexOf(hh)]);
      if (r.chance(0.4)) { x = Math.max(0, Math.min(w - 1, x + r.sign())); }
      const st = [0, 0.25, 0.75, 1, -0.75, -1, 2, -2, 0.5], nh = hh + st[r.int(0, st.length - 1)];
      if (nh >= 0 && nh <= 4) hh = nh;
    }
    for (let i = 0; i < 12; i++) { const c = r.int(0, w * h - 1); if (!pin.has(c)) pin.set(c, [n - 1]); }
    const t = Date.now(), R = WFC.solve(K, { w, h, pin, pair: (a, b) => (a === b ? 3 : 1) }, s);
    ms.push(Date.now() - t);
    if (!R.ok) { unsolved++; restarts.push(99); continue; }
    restarts.push(R.restarts);
    let bad = 0;
    for (let c = 0; c < w * h; c++) { if (c % w + 1 < w && !K.kit.allow(R.cells[c], R.cells[c + 1], 0)) bad++; if (c + w < w * h && !K.kit.allow(R.cells[c], R.cells[c + w], 2)) bad++; }
    for (const [c, ms2] of pin) if (!ms2.includes(R.cells[c])) bad++;
    check(!bad, `piers ${s}: constraints kept`);
    sigs.add(hash(R.cells));
  }
  check(unsolved <= N * 0.01, `piers: ${unsolved} unsolved`);
  check(pct(restarts, 0.99) <= 20, `piers: restarts p99 ${pct(restarts, 0.99)} ≤ 20`);
  check(pct(ms, 0.95) <= 300, `piers: p95 ${pct(ms, 0.95)} ms ≤ 300`);
  console.log(`piers: ${N} fields, ${sigs.size} distinct, restarts mean ${mean(restarts).toFixed(2)} p99 ${pct(restarts, 0.99)} max ${Math.max(...restarts)}, ms mean ${mean(ms).toFixed(1)}`);
}

// ---------- growth: trees and rifts ----------
{
  const ms = [], sigs = new Set(), counts = [];
  for (let s = 1; s <= N; s++) {
    const r = new PA.RNG(s * 31), route = [];
    let y = 0;
    for (let i = 0, k = r.int(2, 4); i < k; i++) { y += r.range(3, 5); route.push({ x: r.range(-3, 3), y, z: r.range(-3, 3), kind: i % 2 ? 'rest' : 'bar' }); }
    const q = { root: { x: 0, y: 0, z: 0 }, route, crown: { x: r.range(-1, 1), y: y * 0.8, z: r.range(-1, 1), rx: r.range(3, 6), ry: r.range(2, 4), rz: r.range(3, 6) } };
    const t = Date.now(), T = Growth.colonize(q, s);
    ms.push(Date.now() - t);
    const T2 = Growth.colonize(q, s);
    check(T2.nodes.length === T.nodes.length && T2.bars.length === T.bars.length, `tree ${s}: deterministic`);
    let lost = 0, gapBad = 0;
    for (const a of T.route) {
      if (a.node < 0) { lost++; continue; }
      const n = T.nodes[a.node];
      if (Math.hypot(n.x - a.x, n.y - a.y, n.z - a.z) > 1.0001) lost++;
      const on = new Set(); for (let i = a.node; i >= 0; i = T.nodes[i].p) on.add(i);
      const ys = [0, ...T.bars.filter((b) => on.has(b.node)).map((b) => b.y)].sort((p, q2) => p - q2);
      for (let i = 1; i < ys.length; i++) if (ys[i] - ys[i - 1] > 0.75 + 1e-6) gapBad++;
      if (n.y - ys[ys.length - 1] > 0.75 + 1e-6) gapBad++;
    }
    check(!lost, `tree ${s}: every route attractor reached (${lost} not)`);
    check(!gapBad, `tree ${s}: bars every ≤0.75 m of rise to each attractor (${gapBad} gaps)`);
    check(T.rests.filter((x) => x.route).length === route.filter((a) => a.kind === 'rest').length, `tree ${s}: a rest at each rest attractor`);
    sigs.add(T.nodes.length + ':' + T.rests.length + ':' + T.nodes.filter((x) => x.kids.length > 1).length);
    counts.push(T.nodes.length);
    if (s === 2) treeSample = T;
  }
  check(pct(ms, 0.95) <= 180, `trees: p95 ${pct(ms, 0.95)} ms ≤ 180`);
  check(sigs.size >= N * 0.7, `trees: ${sigs.size}/${N} distinct shapes`);
  console.log(`trees: ${N}, nodes ${Math.min(...counts)}–${Math.max(...counts)}, ${sigs.size} distinct, ms mean ${mean(ms).toFixed(1)} p95 ${pct(ms, 0.95)}`);
}
var treeSample;
let riftSample = null;
{
  const ms = [], fr = [];
  let elong = 0;
  for (let s = 1; s <= N; s++) {
    const w = 80, h = 50, keep = new Map();
    for (let x = 5; x < 75; x++) { keep.set(25 * w + x, 0); keep.set(26 * w + x, 0); }
    keep.set(10 * w + 10, 1);
    const t = Date.now(), C = Growth.carveCA({ w, h, keep }, s);
    ms.push(Date.now() - t);
    check(hash(Growth.carveCA({ w, h, keep }, s).grid) === hash(C.grid), `rifts ${s}: deterministic`);
    let kb = 0; for (const [c, v] of keep) if (C.grid[c] !== v) kb++;
    check(!kb, `rifts ${s}: kept cells kept (${kb})`);
    const open = C.grid.reduce((a, v) => a + v, 0) / (w * h);
    fr.push(open);
    if (C.rifts.some((r) => r.cells > 40 && r.len > r.width * 4)) elong++;
    if (s === 1) riftSample = C;
  }
  check(elong >= N * 0.8, `rifts: long thin fissures in ${elong}/${N}`);
  check(pct(ms, 0.95) <= 30, `rifts: p95 ${pct(ms, 0.95)} ms ≤ 30`);
  console.log(`rifts: open ${(Math.min(...fr) * 100).toFixed(0)}–${(Math.max(...fr) * 100).toFixed(0)}%, elongated in ${elong}/${N}, ms mean ${mean(ms).toFixed(1)}`);
}

// ---------- caves ----------
const CONF = {
  sea: () => { const n = new PA.Noise(5); const s = (x, z) => x < 0 ? 0 : 24 + 2 * n.n2(x * 0.05, z * 0.05); return { entry: { x: 0, y: 2, z: 0, dir: [1, 0] }, exit: { x: 50, y: s(50, 8), z: 8, up: true }, surface: s }; },
  mine: () => { const n = new PA.Noise(6); const s = (x, z) => x < 45 ? 70 + n.n2(x * 0.05, z * 0.05) : 86; return { entry: { x: 4, y: s(4, 0), z: 0, up: true }, exit: { x: 45, y: 71, z: -6, dir: [1, 0] }, surface: s }; },
  ridge: () => { const n = new PA.Noise(7); const s = (x, z) => x < 0 || x > 70 ? 0 : 36 - 0.012 * (x - 35) ** 2 + 2 * n.n2(x * 0.06, z * 0.06); return { entry: { x: 0, y: 3, z: 0, dir: [1, 0] }, exit: { x: 70, y: 9, z: 10, dir: [-1, 0] }, surface: s }; },
};
const caveSamples = [];
{
  const t0 = Date.now(), ms = [], sigs = new Set(), J = {}, types = {}, att = [], rooms = [];
  let bad = 0, total = 0;
  for (const name of Object.keys(CONF)) {
    for (let s = 1; s <= N; s++) {
      total++;
      const q = CONF[name](), t = Date.now(), C = Cave.make(q, s);
      ms.push(Date.now() - t);
      const R = C.report, net = C.net;
      if (!R.ok) { bad++; if (VERBOSE) console.log('cave', name, s, JSON.stringify(R)); continue; }
      att.push(R.attempts);
      const C2 = Cave.make(CONF[name](), s);
      check(hash(C2.vol.data) === hash(C.vol.data) && C2.net.edges.length === net.edges.length, `cave ${name} ${s}: deterministic`);
      check(R.connected, `cave ${name} ${s}: entry and exit connected through the carve`);
      check(!R.bypass, `cave ${name} ${s}: no way round the crux`);
      check(!R.ceiling, `cave ${name} ${s}: ${R.ceiling} floors under a ceiling < 2.2 m outside crawls`);
      check(!R.breach, `cave ${name} ${s}: ${R.breach} cells breach the surface away from ports and shafts`);
      const deg = new Map(); for (const e of net.edges) { deg.set(e.a, (deg.get(e.a) || 0) + 1); deg.set(e.b, (deg.get(e.b) || 0) + 1); }
      check(net.junctions.length >= 2 && net.junctions.length <= 4 && net.junctions.every((j) => deg.get(j) >= 3), `cave ${name} ${s}: ${net.junctions.length} junctions in 2..4, each a branch point`);
      check(net.loops.length >= 1 && net.edges.length - net.nodes.length + 1 === net.loops.length, `cave ${name} ${s}: ${net.loops.length} loops (cycle rank ${net.edges.length - net.nodes.length + 1})`);
      const gal = net.nodes.filter((x) => x.kind === 'gallery');
      check(gal.length >= 1 && gal.every((g) => deg.get(g.id) === 1 && g.sight), `cave ${name} ${s}: a dead-end gallery with something to see`);
      check(net.edges[net.crux].route && net.loops.every((L) => !(net.spine.indexOf(net.edges[net.crux].a) >= L[0] && net.spine.indexOf(net.edges[net.crux].b) <= L[1])), `cave ${name} ${s}: the crux on the true route, outside every loop`);
      check(net.lamps.every((l) => net.edges[l.edge].route) && net.lamps.length >= 4, `cave ${name} ${s}: ${net.lamps.length} lamps, all on the true route`);
      check(net.shafts.length >= 1, `cave ${name} ${s}: a daylight shaft`);
      check(net.edges.every((e) => e.type !== 'crawl' || e.crawl >= 1.5), `cave ${name} ${s}: every crawl ≥1.5 m long`);
      const ce = net.edges[net.crux];
      check((ce.type === 'span' && ce.gap.depth >= 9.5 && !ce.gap.water) || (ce.type === 'climb' && ce.shaft.y1 - ce.shaft.y0 >= 9.5), `cave ${name} ${s}: the crux is lethal (${ce.type})`);
      for (const nd of net.nodes) if (nd.room) { const v = C.vol, c = (yy) => v.at(nd.x, yy, nd.z); let h = 0; while (c(nd.y + 0.125 + h) !== Cave.ROCK && h < 30) h += 0.25; if (h < 2.2 && c(nd.y + 0.125) !== Cave.WATER) fail(`cave ${name} ${s}: room ${nd.id} ceiling ${h}`); }
      for (const e of net.edges) types[e.type] = (types[e.type] || 0) + 1;
      J[net.junctions.length] = (J[net.junctions.length] || 0) + 1;
      rooms.push(net.nodes.filter((x) => x.room).length);
      sigs.add(name + net.spine.map((id) => net.junctions.includes(id) ? 'J' : net.nodes[id].room ? 'o' : '-').join('') + '|' + net.edges.map((e) => e.type[0] + e.type[1] + (e.crux ? '!' : '')).join(''));
      if (s <= 2) caveSamples.push({ name, s, C });
    }
  }
  check(bad <= total * 0.01, `caves: ${bad}/${total} failed after re-rolls`);
  check(pct(ms, 0.95) <= 100, `caves: p95 ${pct(ms, 0.95)} ms ≤ 100`);
  check(sigs.size >= (total - bad) * 0.9, `caves: ${sigs.size}/${total - bad} distinct networks`);
  for (const t of ['walk', 'crawl', 'climb', 'drop', 'swim', 'span']) check(types[t] > total * 0.1, `caves: ${t} edges appear (${types[t] || 0})`);
  console.log(`caves: ${total} (${bad} failed), ${sigs.size} distinct, junctions ${JSON.stringify(J)}, rooms ${Math.min(...rooms)}–${Math.max(...rooms)}, attempts mean ${mean(att).toFixed(2)} max ${Math.max(...att)}, ms mean ${mean(ms).toFixed(1)} p95 ${pct(ms, 0.95)} max ${Math.max(...ms)}, ${Date.now() - t0} ms`, JSON.stringify(types));
}

// ---------- samples ----------
if (OUT) {
  const LC = { cottage: [214, 170, 120], tenement: [170, 90, 70], warehouse: [120, 110, 100], tower: [90, 70, 120], yard: [140, 170, 110], gap: [80, 80, 80] };
  for (const s of [1, 2, 3, 4]) {
    const { S, L } = town(s, 48, 34), k = 8, c = canvas(S.w * k, S.d * k, [30, 30, 34]);
    for (let z = 0; z < S.d; z++) for (let x = 0; x < S.w; x++) {
      const i = z * S.w + x, lane = S.grid[i], lot = lane ? null : L.lots[L.owner[i]];
      const col = lane ? (lane === 2 ? [200, 200, 150] : [235, 235, 225]) : LC[lot.kind].map((v) => v * (0.8 + 0.2 * ((lot.id * 7) % 5) / 4));
      for (let j = 0; j < k; j++) for (let ii = 0; ii < k; ii++) { const edge = !lane && ((ii === 0 && (x === 0 || L.owner[i - 1] !== L.owner[i])) || (j === 0 && (z === 0 || L.owner[i - S.w] !== L.owner[i]))); c.set(x * k + ii, (S.d - 1 - z) * k + (k - 1 - j), edge ? [20, 20, 20] : col); }
    }
    png(path.join(OUT, `town_${s}.png`), c.w, c.h, c.px);
  }
  if (roofSample) {
    const { R, q } = roofSample, k = 10, c = canvas(q.w * k, q.h * k, [0, 0, 0]);
    let txt = '';
    for (let z = q.h - 1; z >= 0; z--) {
      for (let x = 0; x < q.w; x++) {
        const t = R.tops[z * q.w + x], rel = t.h - q.ground[z * q.w + x], route = q.route.some((u) => u.c === z * q.w + x), v = Math.min(255, 60 + rel * 11);
        const col = t.type === 'lane' ? [235, 235, 225] : t.type === 'yard' ? [140, 170, 110] : t.type === 'pitched' ? [v, v * 0.55, v * 0.45] : t.type === 'chimney' ? [255, 120, 0] : t.type === 'tank' ? [0, 160, 255] : t.type === 'skylight' ? [120, 255, 255] : t.type === 'parapet' ? [v * 0.8, v, v * 0.8] : [v, v, v];
        for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) c.set(x * k + i, (q.h - 1 - z) * k + j, route && (i < 2 || j < 2 || i > k - 3 || j > k - 3) ? [255, 0, 80] : col);
        txt += t.type === 'lane' ? '.' : t.type === 'yard' ? ',' : route ? '@' : t.type === 'pitched' ? '^' : t.type === 'chimney' ? '#' : t.type === 'tank' ? 'T' : t.type === 'skylight' ? 'o' : t.type === 'parapet' ? '=' : String.fromCharCode(97 + Math.max(0, Math.min(25, Math.round(rel))));
      }
      txt += '\n';
    }
    png(path.join(OUT, 'roofs_3.png'), c.w, c.h, c.px);
    fs.writeFileSync(path.join(OUT, 'roofs_3.txt'), txt);
  }
  if (treeSample) {
    const T = treeSample, k = 24, c = canvas(16 * k, 20 * k, [235, 240, 245]);
    const P = (x, y) => [(x + 8) * k, (19 - y) * k];
    for (const n of T.nodes) if (n.p >= 0) { const m = T.nodes[n.p], [ax, ay] = P(m.x, m.y), [bx, by] = P(n.x, n.y), st = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay))); for (let i = 0; i <= st; i++) { const t = i / st, w = Math.max(1, n.thick * k * 0.5); for (let dx = -w; dx <= w; dx++) c.set(ax + (bx - ax) * t + dx, ay + (by - ay) * t, [90, 60, 40]); } }
    for (const b of T.bars) { const [x, y] = P(b.x, b.y); for (let i = -10; i <= 10; i++) { c.set(x + i, y, [20, 20, 200]); c.set(x + i, y + 1, [20, 20, 200]); } }
    for (const s of T.rests) { const [x, y] = P(s.x, s.y); for (let i = -6; i <= 6; i++) for (let j = -2; j <= 2; j++) c.set(x + i, y + j, s.route ? [220, 0, 0] : [0, 160, 0]); }
    png(path.join(OUT, 'tree_2.png'), c.w, c.h, c.px);
  }
  if (riftSample) { const C = riftSample, k = 6, c = canvas(C.w * k, C.h * k, [0, 0, 0]); for (let z = 0; z < C.h; z++) for (let x = 0; x < C.w; x++) for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) c.set(x * k + i, z * k + j, C.grid[z * C.w + x] ? [20, 20, 30] : [160, 150, 130]); png(path.join(OUT, 'rifts_1.png'), c.w, c.h, c.px); }
  for (const { name, s, C } of caveSamples) {
    const v = C.vol, net = C.net, k = 6, W = v.nx, D = v.nz, H = v.ny, c = canvas(W * k, (D + Math.ceil(H / 2) + 2) * k, [25, 22, 20]);
    const col = (val, y) => { const t = Math.max(0.35, Math.min(1, (y - v.y0) / (H * 0.25))); return val === Cave.WATER ? [40, 90, 200] : val === Cave.CRAWL ? [210, 140, 40].map((u) => u * t) : val === Cave.SHAFT ? [250, 250, 210] : [190, 180, 160].map((u) => u * t); };
    for (let kk = 0; kk < D; kk++) for (let i = 0; i < W; i++) {
      let best = -1, bv = 0;
      for (let j = H - 1; j >= 0; j--) { const val = v.data[(kk * W + i) * H + j]; if (val) { const bottom = j === 0 || !v.data[(kk * W + i) * H + j - 1]; if (bottom || val === Cave.WATER || val === Cave.SHAFT) { best = j; bv = val; break; } } }
      if (best >= 0) for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) c.set(i * k + a, (D - 1 - kk) * k + b, col(bv, v.y0 + best * 0.25));
    }
    const off = (D + 2) * k;
    for (let i = 0; i < W; i++) for (let j = 0; j < H; j += 2) {
      let bv = 0; for (let kk = 0; kk < D && !bv; kk++) bv = v.data[(kk * W + i) * H + j] || v.data[(kk * W + i) * H + j + 1] || 0;
      if (bv) for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) c.set(i * k + a, off + (Math.ceil(H / 2) - 1 - (j >> 1)) * k + b, col(bv, v.y0 + j * 0.25));
    }
    const mark = (x, z, y, rgb, r) => { const i = (x - v.x0) / 0.5, kk = (z - v.z0) / 0.5, jj = (y - v.y0) / 0.5; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { c.set(i * k + a, (D - kk) * k + b, rgb); c.set(i * k + a, off + (Math.ceil(H / 2) - jj) * k + b, rgb); } };
    for (const l of net.lamps) mark(l.x, l.z, l.y, l.crux ? [255, 0, 0] : [255, 220, 0], 3);
    for (const nd of net.nodes) if (nd.kind === 'junction' || nd.kind === 'gallery') mark(nd.x, nd.z, nd.y, nd.kind === 'gallery' ? [200, 0, 255] : [0, 255, 120], 4);
    png(path.join(OUT, `cave_${name}_${s}.png`), c.w, c.h, c.px);
    fs.writeFileSync(path.join(OUT, `cave_${name}_${s}.txt`), net.edges.map((e) => `${e.id} ${e.a}->${e.b} ${e.type}${e.crux ? ' CRUX' : ''} ${e.branch} len ${e.len.toFixed(1)} dy ${(net.nodes[e.b].y - net.nodes[e.a].y).toFixed(2)}`).join('\n') + '\n' + JSON.stringify({ junctions: net.junctions, loops: net.loops, light: net.light, shafts: net.shafts.length, lamps: net.lamps.length, report: C.report }) + '\n');
  }
  console.log('samples in', OUT);
}

if (fails) { console.log(`${fails} failures`); process.exit(1); }
console.log('mech: all ok');
