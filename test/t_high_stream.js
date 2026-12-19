'use strict';
// The high tiers' streaming (zones_high.js): their work (the landmarks' pieces, the Tower Foot, the joint placing of
// the high zones and the zones themselves) is the region's queue's from the start of the run, a slice at a time.
//   slices:  no slice of it takes over 20 ms (one in fifty may: the collector's pauses, contention), none over 250 ms;
//   early:   it is done within 60 s of the run at 5 ms a frame (well before a runner reaches the Gauge);
//   ahead:   a body run at full speed through the fourth tier, every zone's way in and way out and across between
//            them, given 5 ms a frame and the route ahead: no tile within 12 m ahead of it is ever unbuilt, and
//            no slice of a tile's work runs over 20 ms (one in fifty may), and none at all over 250 ms.
// usage: node test/t_high_stream.js [seeds]
require('./harness');
const runUp = require('./run_up');
for (const f of ['noise', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'wfc', 'growth', 'cave', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', 'zones_sea', 'zones_mid', 'zones_town', 'zones_cave', 'zones_mine', 'zones_hill', 'zones_high', 'tower', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region']) { try { require('../src/' + f + '.js'); } catch (e) { if (!/Cannot find module/.test(e.message)) throw e; } }
const PA = globalThis.PA;
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : [1013];
let fails = 0;
const fail = (m) => { console.log('FAIL: ' + m); fails++; };
const now = () => performance.now();
const frame = () => new Promise(setImmediate);
(async () => {
for (const seed of SEEDS) {
  const R = new PA.Region(seed, 'haar'), T = R.T, slices = [];
  const job = R.zones && R.zones.jobs.find((j) => j.key === 'high');
  if (!job) { fail(seed + ': no high job in the region\'s queue'); continue; }
  const start = job.start;
  job.start = () => { const it = start(); return { next: () => { const a = now(), s = it.next(); slices.push(now() - a); return s; } }; };
  R.begin(false, true);
  while (!R.settled) { R.update(R.spawn.x, R.spawn.z, 60); R.settle(); R.log.length = 0; await frame(); }
  // (the run: standing about the start, 5 ms a frame, until the high work is done)
  let f = 0;
  for (; f < 60 * 120 && !R.zones.done.has('high') && R.zones.busy(); f++) { R.update(R.spawn.x, R.spawn.z, 5); R.log.length = 0; await frame(); }
  const H = T.high, secs = f / 60;
  if (!H || H.zones.size < H.nodes.length) fail(seed + ': the high work not done in ' + secs.toFixed(0) + ' s of play');
  else if (secs > 60) fail(seed + ': the high work took ' + secs.toFixed(0) + ' s of play');
  const worst = slices.slice().sort((a, b) => b - a), over = slices.filter((d) => d > 20).length;
  if (worst[Math.floor(slices.length / 50)] > 20) fail(seed + ': ' + over + ' of ' + slices.length + ' high slices over 20 ms, the worst ' + worst[0].toFixed(1));
  if (worst[0] > 250) fail(seed + ': a high slice of ' + worst[0].toFixed(0) + ' ms (none may pass 250)');
  // (then through the fourth tier, every zone way in to way out, at full speed: TIERS=sea,0,1,2,3,4,5,6 for the whole island)
  const ORD = process.env.TIERS ? process.env.TIERS.split(',').map((t) => (t === 'sea' ? t : +t)) : [4], zs = Object.values(T.graph.nodes).filter((n) => n.kind === 'zone' && n.in && n.out && ORD.includes(n.tier)).sort((a, b) => ORD.indexOf(a.tier) - ORD.indexOf(b.tier));
  const pts = zs.flatMap((n) => [[n.in.x, n.in.z], [n.out.x, n.out.z]]), { miss, ts } = await runUp(R, pts);
  const tw = ts.slice().sort((a, b) => b - a), tover = ts.filter((d) => d > 20).length;
  console.log('seed ' + seed + ': the high work done ' + secs.toFixed(1) + ' s into the run, ' + slices.length + ' slices, the worst ' + worst.slice(0, 3).map((d) => d.toFixed(1)).join(', ') + ' ms (' + over + ' over 20); the run up ' + zs.length + ' zones: ' + miss + ' frames short of a tile within 12 m, ' + ts.length + ' tile slices, the worst ' + tw.slice(0, 3).map((d) => d.toFixed(1)).join(', ') + ' ms (' + tover + ' over 20)');
  if (miss) fail(seed + ': running up the island, ' + miss + ' frames met an unbuilt tile within 12 m');
  if (tw[Math.floor(ts.length / 50)] > 20) fail(seed + ': ' + tover + ' of ' + ts.length + ' tile slices over 20 ms, the worst ' + tw[0].toFixed(1));
  if (tw[0] > 250) fail(seed + ': a tile slice of ' + tw[0].toFixed(0) + ' ms (none may pass 250)');
}
console.log(fails ? fails + ' FAILED' : 'all ok');
process.exit(fails ? 1 : 0);
})();
