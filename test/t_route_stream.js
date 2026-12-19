'use strict';
// The island end to end, as the game streams it: the zones' work (the mid tiers' job among it) done a slice at a time
// from the start of the run, then the graph's route followed, hub to hub, the shortest way through each segment.
//   mid:     its job's slices: no more than one in fifty over 20 ms; done within 120 s of play at 5 ms a frame;
//   built:   every zone on the route stands in the world at its way in and its way out;
//   seams:   each way out meets the next way in (within 3 m), or a way built between them whose treads stand (all
//            but one in forty sampled) and step half a metre at most, or (below the Fold and above the Gauge) a walk of 150 m no steeper than a
//            stair; the hubs the same, their yards taken as the way in or out;
//   won:     only at the tower's gate (not at any way out or hub);
//   ahead:   a body run at full speed along the route meets no unbuilt tile within 12 m.
// Default: seed 1013, from the Fold to the Gauge and on into the fourth tier. FULL=1: seeds 1013 and 7, Pier Head to
// the tower's gate.
// usage: node test/t_route_stream.js [seeds]   FULL=1
require('./harness');
const runUp = require('./run_up');
for (const f of ['noise', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'wfc', 'growth', 'cave', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', 'zones_sea', 'zones_mid', 'zones_town', 'zones_cave', 'zones_mine', 'zones_hill', 'zones_high', 'tower', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region']) require('../src/' + f + '.js');
const PA = globalThis.PA, HG = PA.HaarGraph, FULL = !!process.env.FULL;
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : FULL ? [1013, 7] : [1013];
const SEGS = FULL ? [0, 1, 2, 3] : [2, 3];
let fails = 0;
const check = (name, ok, got) => { if (!ok) fails++; if (!ok || process.env.VERBOSE) console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || got === undefined ? '' : '  got ' + JSON.stringify(got))); };
const now = () => performance.now(), flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]), P3 = (p) => [p[0], p[1], p[2]];
const frame = () => new Promise(setImmediate);
(async () => {
for (const seed of SEEDS) {
  const t0 = Date.now(), R = new PA.Region(seed, 'haar'), T = R.T, G = T.graph, H = T.harbour, slices = [];
  const job = R.zones.jobs.find((j) => j.key === 'mid');
  check(seed + ': the mid tiers are a job in the region\'s queue', !!job);
  if (!job) continue;
  const start = job.start;
  job.start = () => { const it = start(); return { next: () => { const a = now(), s = it.next(); slices.push(now() - a); return s; } }; };
  R.begin(false, true);
  while (!R.settled) { R.update(R.spawn.x, R.spawn.z, 60); R.settle(); R.log.length = 0; await frame(); }
  let f = 0;
  for (; f < 60 * 300 && R.zones.busy(); f++) { R.update(R.spawn.x, R.spawn.z, 5); R.log.length = 0; await frame(); }
  const M = T.mid, worst = slices.slice().sort((a, b) => b - a), over = slices.filter((d) => d > 20).length;
  check(seed + ': the mid tiers made ' + (f / 60).toFixed(0) + ' s into the run (' + slices.length + ' slices, ' + over + ' over 20 ms, the worst ' + worst[0].toFixed(0) + ')', !!M && f / 60 <= 120 && worst[Math.floor(slices.length / 50)] <= 20);
  if (!M) continue;
  // (every piece of it kept by a site that wants its job, so none is missed by a site grown before it was done)
  const S = 24, lazy = H.zones.jobs.find((j) => j.key === 'mid'), lost = M.pieces.filter((P) => { const i = Math.floor((P.box.x0 + P.box.x1) / 2 / S), k = Math.floor((P.box.z0 + P.box.z1) / 2 / S); return !lazy.hit(i * S - 2, k * S - 2, (i + 1) * S + 2, (k + 1) * S + 2); });
  check(seed + ': every piece of the mid tiers within its job\'s reach', !lost.length, lost.slice(0, 3).map((P) => P.box));
  // (no high room over a mid zone within 4.5 m of its tops: the mid zones' cuttings stop under the high rooms' floors)
  const under = [...M.zones].flatMap(([id, z]) => [...T.high.pick].filter(([, c]) => Math.min(z.room[3], c.room[3]) > Math.max(z.room[0], c.room[0]) && Math.min(z.room[5], c.room[5]) > Math.max(z.room[2], c.room[2]) && z.room[4] + 4.5 > c.room[1]).map(([h]) => id + ' under ' + h));
  check(seed + ': no high room over a mid zone', !under.length, under);
  // (each zone's way in and out, where it is built; the hubs' yards: [x, y, z], how far round them is in the yard)
  const ends = new Map(), put = (id, i, o) => ends.set(id, { in: P3(i), out: P3(o) });
  for (const z of H.sea.finish().all()) { const id = z.spec.id.split('.')[0], e = ends.get(id); put(id, e ? e.in : z.inst.ports.in, z.inst.ports.outs[0]); }
  for (const k of ['town', 'hill']) for (const q of H.zones.get(k).res) put(q.place.id, q.inst.ports.in, q.walkOff ? [q.walkOff.x, q.walkOff.y, q.walkOff.z] : q.inst.ports.outs[0]);
  const WAYS = M.ways.concat(H.zones.get('hill').ways || []);
  for (const [id, z] of M.zones) put(id, z.in.p, z.out.p);
  for (const [id, r] of T.high.zones) put(id, r.inst.ports.in, r.inst.ports.outs[0]);
  const g = M.gauge.res, fo = T.fold, ft = T.high.foot;
  // (the hubs: [middle, radius] for the round ones, [middle, 0, half width, half depth] for the yards)
  const hubs = { pier: [G.nodes.pier.at, 6], quay: [G.nodes.quay.at, 8], fold: [{ x: fo.x, y: fo.y, z: fo.z }, 0, 11, 11], gauge: [{ x: g.o[0], y: g.y, z: g.o[1] }, 0, g.W, g.D], foot: [ft, ft.R] };
  const off = (p, h) => (h.length > 2 ? Math.hypot(Math.max(0, Math.abs(p[0] - h[0].x) - h[2]), Math.max(0, Math.abs(p[2] - h[0].z) - h[3])) : Math.max(0, Math.hypot(p[0] - h[0].x, p[2] - h[0].z) - h[1]));
  const route = [], legs = [], apart = (pa, ha, pb, hb) => Math.max(0, ha ? off(pb, ha) - 1 : hb ? off(pa, hb) - 1 : flat(pa, pb));
  // (the ways from A, or hub a's yard, on to B or hub b's yard: one, or one to an exit and one on from there, or one onto
  // the tread of another and on along that one)
  const chain = (A, pa, ha, B, pb, hb) => {
    const from = (q) => (A ? flat(q.from, A) < 1.5 : off(q.from, ha) <= 1), to = (q) => (B ? flat(q.to, B) < 3 && Math.abs(q.to[1] - B[1]) < 1 : off(q.to, hb) <= 1);
    const onto = (q) => { for (const u of WAYS) { if (u === q || !to(u)) continue; const k = u.pts.findIndex((t) => flat(t, q.to) <= 2 && Math.abs(t[1] - q.to[1]) <= 0.5); if (k >= 0) return Object.assign({}, u, { pts: u.pts.slice(k) }); } return null; };
    for (const q of WAYS.filter(from)) { if (to(q)) return [q]; const r = WAYS.find((u) => flat(u.from, q.to) < 1.5 && to(u)) || onto(q); if (r) return [q, r]; }
    return null;
  };
  for (const s of SEGS) {
    const [h0, h1] = [['pier', 'quay'], ['quay', 'fold'], ['fold', 'gauge'], ['gauge', 'foot']][s], hop = (a, b) => (ends.has(a) ? ends.get(a).out : P3(Object.values(hubs[a][0]))), into = (b) => (ends.has(b) ? ends.get(b).in : P3(Object.values(hubs[b][0])));
    const paths = HG.segPaths(G, s).filter((p) => p.every((id) => ends.has(id) || G.nodes[id].kind !== 'zone')).map((p) => [h0, ...p, h1]);
    // (the shortest, a hand-off neither met nor built counting ten times its length)
    const joined = (a, b) => { const A = ends.has(a) ? ends.get(a).out : null, B = ends.has(b) ? ends.get(b).in : null, ha = hubs[a], hb = hubs[b], pa = hop(a), pb = into(b); return apart(pa, ha, pb, hb) <= 3 || !!chain(A, pa, ha, B, pb, hb); };
    const len = (p) => p.slice(1).reduce((c, b, i) => c + flat(hop(p[i]), into(b)) * (joined(p[i], b) ? 1 : 10), 0), best = paths.sort((a, b) => len(a) - len(b))[0];
    check(seed + ': a built way through segment ' + s, !!best, paths.length);
    if (!best) continue;
    for (const id of best) if (route[route.length - 1] !== id) route.push(id);
  }
  console.log('  ' + seed + ' route: ' + route.join(' > '));
  // built: each zone's way in and out stand in the world (a top within 0.75 m of it, and two metres clear over that)
  const stands = (p) => {
    R.update(p[0], p[2], Infinity, 12); R.log.length = 0;
    const bs = R.world.query(p[0] - 0.01, p[1] - 0.75, p[2] - 0.01, p[0] + 0.01, p[1] + 2.75, p[2] + 0.01, []).filter((b) => !b.thin), top = bs.filter((b) => b.y1 <= p[1] + 0.75).reduce((y, b) => Math.max(y, b.y1), -1e9);
    return top > -1e9 && !bs.some((b) => b.y1 > top + 0.05 && b.y0 < top + 2) ? top : null;
  };
  for (const id of route) {
    if (!ends.has(id)) continue;
    const e = ends.get(id), gi = stands(e.in), go = stands(e.out);
    check(seed + ': ' + id + ' stands at its way in (' + gi + ' for ' + e.in[1] + ') and out (' + go + ' for ' + e.out[1] + ')', gi !== null && go !== null);
  }
  // seams: from each way out (or hub) to the next way in (or hub)
  const midTier = (id) => M.zones.has(id) || id === 'fold' || id === 'gauge';
  for (let i = 0; i + 1 < route.length; i++) {
    const a = route[i], b = route[i + 1], A = ends.has(a) ? ends.get(a).out : null, B = ends.has(b) ? ends.get(b).in : null;
    const ha = hubs[a], hb = hubs[b], pa = A || P3([ha[0].x, ha[0].y, ha[0].z]), pb = B || P3([hb[0].x, hb[0].y, hb[0].z]), r = ha ? off(pb, ha) : hb ? off(pa, hb) : flat(pa, pb);
    const w = chain(A, pa, ha, B, pb, hb);
    let ok, how;
    if (apart(pa, ha, pb, hb) <= 3 && Math.abs(pa[1] - pb[1]) <= Math.max(3, flat(pa, pb))) { ok = true; how = 'meet'; }
    else if (w) {
      let bad = 0, steep = 0, n = 0;
      for (const q of w) for (let k = 0; k < q.pts.length; k++) { const t = q.pts[k]; if (k % 8 === 0) { n++; if (stands(t) === null) bad++; } if (k && Math.abs(t[1] - q.pts[k - 1][1]) > 0.5) steep++; }
      ok = !steep && bad <= Math.floor(n / 40) && w.every((q) => Math.abs(q.end - q.to[1]) < 0.01); how = 'a way of ' + w.reduce((c, q) => c + q.pts.length / 2, 0) + ' m in ' + w.length + ', ' + bad + ' of ' + n + ' treads unstood' + (steep ? ', ' + steep + ' steps too steep' : '');
    } else { const h = flat(pa, pb); ok = !midTier(a) && !midTier(b) && r <= 150 && Math.abs(pb[1] - pa[1]) <= h; how = 'a walk of ' + h.toFixed(0) + ' m, ' + (pb[1] - pa[1]).toFixed(0) + ' up'; }
    legs.push(a + '>' + b + ': ' + how);
    check(seed + ': ' + a + ' > ' + b + ', ' + how, ok);
  }
  if (process.env.VERBOSE) console.log('   ' + legs.join('\n   '));
  // won: only at the tower's gate
  const gate = R.tower.gate, on = (p) => ({ x: p[0], y: p[1] + 0.5, z: p[2] });
  check(seed + ': won at the tower\'s gate', R.won({ x: gate.x, y: gate.y + 0.5, z: gate.z }));
  const early = route.flatMap((id) => (ends.has(id) ? [ends.get(id).in, ends.get(id).out] : hubs[id] ? [P3([hubs[id][0].x, hubs[id][0].y, hubs[id][0].z])] : [])).filter((p) => R.won(on(p)));
  check(seed + ': won nowhere else on the route', !early.length, early);
  // ahead: run the route at full speed, the ways' treads and every way in and out
  const pts = [];
  for (let i = 0; i < route.length; i++) {
    const id = route[i], e = ends.get(id), h = hubs[id];
    if (e) pts.push([e.in[0], e.in[2]], [e.out[0], e.out[2]]);
    else pts.push([h[0].x, h[0].z]);
    const nx = route[i + 1], hn = nx && hubs[nx], w = nx && chain(e ? e.out : null, h && [h[0].x, 0, h[0].z], h, ends.has(nx) ? ends.get(nx).in : null, hn && [hn[0].x, 0, hn[0].z], hn);
    for (const q of w || []) for (let k = 0; k < q.pts.length; k += 8) pts.push([q.pts[k][0], q.pts[k][2]]);
  }
  const { miss, ts } = await runUp(R, pts), tw = ts.slice().sort((a, b) => b - a);
  check(seed + ': run up the route, ' + miss + ' frames short of a tile within 12 m (' + ts.length + ' tile slices, the worst ' + (tw[0] || 0).toFixed(0) + ' ms)', !miss);
  console.log('  ' + seed + ': ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
}
console.log(fails ? fails + ' FAILED' : 'all ok');
process.exit(fails ? 1 : 0);
})();
