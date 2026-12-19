'use strict';
// The seams up the island, cheaply: for each seed (in its own era) the plan, the town's and the first tier's zones and
// their ways made, but no tile grown. Each hand-off from a town place's way out to the first tier's way in it leads to,
// and from each first-tier way out to the Fold's yard:
//   meets:   within 3 m (the yard's edge for the Fold), no more than 3 m apart in height, and the way out stands;
//   or ways: a chain of one or two built ways from the way out to the way in (or the yard), each tread a half metre at
//            most from the one before, ending at the height it was laid for, its treads standing (all but one in forty);
//   stands:  a top within 0.75 m, and two metres clear over it, of the cells the town's and the first tier's pieces lay
//            over the hill (the hill taken as its heights);
// and from the plan: each fourth-tier way in under the Gauge's yard a stair's height below it, and each sixth-tier way
// out within 3 m of the tower's foot in height.
// Default: three seeds, one in each era; FULL=1: ten.
// usage: node test/t_seams.js [seeds]   FULL=1
require('./harness');
for (const f of ['noise', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'wfc', 'growth', 'cave', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', 'zones_sea', 'zones_mid', 'zones_town', 'zones_cave', 'zones_mine', 'zones_hill', 'zones_high', 'tower', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts']) require('../src/' + f + '.js');
const PA = globalThis.PA, XZ = 0.5, YL = 0.25, SITE = 24;
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : process.env.FULL ? [2107666102, 1450175261, 1971249454, 218135269, 646398856, 562088394, 1001553405, 930131314, 659503094, 729032993] : [2107666102, 1971249454, 659503094];
let fails = 0;
const check = (name, ok, got) => { if (!ok) fails++; if (!ok || process.env.VERBOSE) console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || got === undefined ? '' : '  got ' + JSON.stringify(got))); };
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]), r2 = (p) => p.map((v) => +v.toFixed(2));
for (const seed of SEEDS) {
  const t0 = Date.now(), T = new PA.TerrainD(seed), G = T.graph, H = T.harbour, town = H.zones.get('town'), hill = H.zones.get('hill'), f = T.fold;
  // the cells the pieces lay, the last that sets one winning, over the hill's heights
  const by = new Map();
  for (const R of town.pieces.concat(hill.pieces)) if (R.bb) for (let i = Math.floor(R.box.x0 / SITE); i <= Math.floor(R.box.x1 / SITE); i++) for (let k = Math.floor(R.box.z0 / SITE); k <= Math.floor(R.box.z1 / SITE); k++) { const key = i + ',' + k; if (!by.has(key)) by.set(key, []); by.get(key).push(R); }
  const solid = (x, k, z) => {
    const i = Math.floor(x / XZ), j = Math.floor(z / XZ);
    let v = 0;
    for (const R of by.get(Math.floor(x / SITE) + ',' + Math.floor(z / SITE)) || []) { const b = R.bb; if (i < b.i0 || i > b.i1 || j < b.j0 || j > b.j1 || k < b.k0 || k > b.k1) continue; const o = R.occ[((k - b.k0) * (b.j1 - b.j0 + 1) + j - b.j0) * (b.i1 - b.i0 + 1) + i - b.i0]; if (o) v = o; }
    return v >= 4 || v === 1 ? true : v === 2 ? false : (k + 0.5) * YL < T.height((i + 0.5) * XZ, (j + 0.5) * XZ);
  };
  // (over every cell a column 2 cm wide at p touches, as the world is queried there)
  const stands = (p) => {
    const cols = [];
    for (const x of new Set([p[0] - 0.01, p[0] + 0.01].map((v) => (Math.floor(v / XZ) + 0.5) * XZ))) for (const z of new Set([p[2] - 0.01, p[2] + 0.01].map((v) => (Math.floor(v / XZ) + 0.5) * XZ))) cols.push([x, z]);
    let top = -Infinity;
    for (const [x, z] of cols) for (let k = Math.floor((p[1] + 0.75) / YL) - 1; k * YL >= p[1] - 1; k--) if (solid(x, k, z)) { top = Math.max(top, k + 1); break; }
    return top > -Infinity && cols.every(([x, z]) => { for (let u = top; u < top + 8; u++) if (solid(x, u, z)) return false; return true; });
  };
  // the ends: each place's way in and out (its walk off the top where it has one), the Fold's yard
  const P3 = (p) => [p[0], p[1], p[2]], end = (q) => ({ in: P3(q.inst.ports.in), out: q.walkOff ? [q.walkOff.x, q.walkOff.y, q.walkOff.z] : P3(q.inst.ports.outs[0]) });
  const ends = new Map([...town.res, ...hill.res].map((q) => [q.place.id, end(q)]));
  const inYard = (p, m) => !!f && Math.abs(p[0] - f.x) <= 11 + m && Math.abs(p[2] - f.z) <= 11 + m;
  const hand = (a, b) => {
    const A = ends.get(a).out, B = b === 'fold' ? null : ends.get(b).in, to = (q) => (B ? flat(q.to, B) < 3 && Math.abs(q.to[1] - B[1]) < 1 : inYard(q.to, 1) && Math.abs(q.to[1] - f.y) < 1);
    if (B ? flat(A, B) <= 3 && Math.abs(A[1] - B[1]) <= 3 : inYard(A, 3) && Math.abs(A[1] - f.y) <= 3) return { how: 'meet', ok: stands(A), bad: stands(A) ? [] : [r2(A)] };
    let w = null;
    // (one way, or one to another's start, or one ending on another's tread and on along that one)
    const onto = (q) => { for (const u of hill.ways) { if (u === q || !to(u)) continue; const k = u.pts.findIndex((t) => flat(t, q.to) <= 2 && Math.abs(t[1] - q.to[1]) <= 0.5); if (k >= 0) return Object.assign({}, u, { pts: u.pts.slice(k) }); } return null; };
    for (const q of hill.ways.filter((q) => flat(q.from, A) < 1.5)) { if (to(q)) { w = [q]; break; } const r = hill.ways.find((u) => flat(u.from, q.to) < 1.5 && to(u)) || onto(q); if (r) { w = [q, r]; break; } }
    if (!w) return { how: 'no way from ' + r2(A) + ' to ' + (B ? r2(B) : 'the Fold'), ok: false, bad: [] };
    const bad = [], steep = [];
    for (const q of w) q.pts.forEach((t, k) => { if (!stands(t)) bad.push(r2(t)); if (k && Math.abs(t[1] - q.pts[k - 1][1]) > 0.5) steep.push(r2(t)); });
    const short = w.filter((q) => Math.abs(q.end - q.to[1]) >= 0.01).map((q) => +(q.end - q.to[1]).toFixed(2));
    return { how: 'a way of ' + w.reduce((c, q) => c + q.pts.length / 2, 0) + ' m in ' + w.length + (bad.length ? ', ' + bad.length + ' treads unstood' : '') + (steep.length ? ', ' + steep.length + ' steps too steep' : '') + (short.length ? ', ends ' + short : ''), ok: bad.length <= Math.floor(w.reduce((c, q) => c + q.pts.length, 0) / 40) && !steep.length && !short.length && stands(A), bad: (stands(A) ? [] : ['out ' + r2(A)]).concat(bad.slice(0, 3), steep.slice(0, 2)) };
  };
  const legs = G.edges.filter((e) => ends.has(e.a) && (ends.has(e.b) || e.b === 'fold') && (e.b === 'fold' || (G.nodes[e.a].tier === 0 && G.nodes[e.b].tier === 1)));
  for (const e of legs) { const h = hand(e.a, e.b); check(seed + ' ' + T.era + ': ' + e.a + ' > ' + e.b + ', ' + h.how, h.ok, h.bad.length ? h.bad : undefined); }
  check(seed + ': every town way out and first-tier way out handed on (' + legs.length + ')', legs.length >= hill.res.length + 1);
  // from the plan: the Gauge's yard over the fourth tier's ways in under it, the tower's foot by the sixth tier's ways out
  const ga = G.nodes.gauge.at, deep = G.nodes.gauge.next.map((id) => G.nodes[id].in).filter((p) => Math.hypot(p.x - ga.x, p.z - ga.z) < 12).map((p) => +(ga.y - p.y).toFixed(2));
  check(seed + ': the Gauge a stair over the fourth tier\'s ways in under its yard (' + deep + ')', deep.every((d) => d >= 0 && d <= 3));
  const ft = T.towerAt || T.summit, tops = Object.values(G.nodes).filter((n) => n.next && n.next.includes('foot') && n.in).map((n) => n.in.y + Math.min(32, Math.max(22, Math.round((n.out.y - n.in.y) * 4) / 4)));
  check(seed + ': the tower\'s foot (' + ft.y.toFixed(1) + ') within 3 m of the top tier\'s ways out (' + tops + ')', tops.length > 0 && tops.every((y) => Math.abs(y - ft.y) <= 3));
  if (process.env.VERBOSE) console.log('  ' + seed + ': ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
}
console.log(fails ? fails + ' FAILED' : 'all ok');
process.exit(fails ? 1 : 0);
