'use strict';
// The Haar's streaming along the Long Line: a region begun as the game begins it (nothing built), the start's ground
// grown at 60 ms a frame (the sea's zones made first, a slice at a time); then a body run along the Long Line's tops at
// full speed, the region given its 5 ms a frame (8 out over the sea) and the route ahead, as the game gives them:
//   ready:   the sea and the start within 5 s;
//   ahead:   no tile within 12 m ahead of the body is ever unbuilt;
//   slices:  no slice of a tile's work (the sea's generation inside it) takes over 20 ms (alone, one or two do: the
//            collector's pauses; beside the rest of the tests, contention adds more, so up to one in fifty may).
// usage: node test/t_haar_stream.js [seeds]
const path = require('path');
require('./harness');
for (const f of ['noise', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', 'zones_sea', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, TU = PA.TUNE;
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : [1013, 7];
let fails = 0;
const fail = (m) => { console.log('FAIL: ' + m); fails++; };
const frame = () => new Promise(setImmediate);
(async () => {
for (const seed of SEEDS) {
// ------------------------------------------------------------ streaming along the Long Line (the first seed)
// A region begun as the game begins it (nothing built), the start's ground grown at 60 ms a frame; then a body run
// along the Long Line's tops at full speed, the region given its 5 ms a frame (8 in a zone) and the route ahead:
// no tile within 12 m ahead of it is ever unbuilt, and no slice of a tile's (or the sea's) generation runs over 20 ms.
{
  const now = () => performance.now(), wall = now, Rs = new PA.Region(seed, 'haar'), Ts = Rs.T, Hs = Ts.harbour, TL = PA.Terrain.TILE, slices = [], tile = Ts.tile.bind(Ts);
  Ts.tile = function* (tx, tz) { const it = tile(tx, tz); for (;;) { const a = now(), r = it.next(); slices.push(now() - a); if (r.done) return r.value; yield; } };
  const ta = wall();
  Rs.begin(false, true);
  while (!Rs.settled) { Rs.update(Rs.spawn.x, Rs.spawn.z, 60); Rs.settle(); await frame(); }
  const pre = (wall() - ta) / 1000, npre = slices.length;
  const pts = [];
  for (const z of [...Hs.sea.legs, Hs.sea.zones.guard]) for (const p of z.route.parts) if (p.kind !== 'exit' && p.lane === 0) { const L = p.m.landing, Fp = p.F || p.m.F; pts.push(Fp.at((L.s0 + L.s1) / 2, L.t || 0)); }
  pts.sort((a, b) => Hs.F.s(...a) - Hs.F.s(...b));
  let i = 0, x = pts[0][0], z = pts[0][1], miss = 0;
  Rs.zoneAt = (px, pz) => Hs.offshore(px, pz);
  const v = TU.runSpeed, dt = 1 / 60;
  for (let f = 0; i < pts.length - 1 && f < 20000; f++) {
    const [nx, nz] = pts[i + 1], d = Math.hypot(nx - x, nz - z);
    if (d < v * dt) { x = nx; z = nz; i++; continue; }
    x += ((nx - x) / d) * v * dt; z += ((nz - z) / d) * v * dt;
    const ahead = [];
    for (let k = i, px = x, pz = z, s = 0; s < 60 && k < pts.length - 1; s += 4) { const [qx, qz] = pts[k + 1], dd = Math.hypot(qx - px, qz - pz); ahead.push([px, pz]); if (dd < 4) { px = qx; pz = qz; k++; } else { px += ((qx - px) / dd) * 4; pz += ((qz - pz) / dd) * 4; } }
    Rs.lookAhead(ahead);
    Rs.update(x, z, Rs.budget(x, z, 5));
    await frame();
    for (const [ax, az] of ahead) { if (Math.hypot(ax - x, az - z) > 12) break; if (!Rs.tiles.has(Math.floor(ax / TL) + ',' + Math.floor(az / TL))) { miss++; break; } }
  }
  const worst = slices.slice().sort((a, b) => b - a), over = slices.filter((d) => d > 20).length;
  console.log('seed ' + seed + ' streaming: pre-spawn ' + pre.toFixed(2) + ' s (' + npre + ' slices); the run: ' + miss + ' frames short of a tile within 12 m ahead; ' + slices.length + ' slices, the worst ' + worst.slice(0, 3).map((d) => d.toFixed(1)).join(', ') + ' ms, ' + over + ' over 20');
  if (pre > 5) fail(seed + ': the sea and the start took ' + pre.toFixed(1) + ' s before the climb could start');
  if (miss) fail(seed + ': running the Long Line, ' + miss + ' frames met an unbuilt tile within 12 m');
  if (worst[Math.floor(slices.length / 50)] > 20) fail(seed + ': ' + over + ' slices over 20 ms, the worst ' + worst[0].toFixed(1));
  if (worst[0] > 250) fail(seed + ': a slice of ' + worst[0].toFixed(0) + ' ms (none may pass 250)');
}

}
console.log(fails ? fails + ' FAILED' : 'all ok');
process.exit(fails ? 1 : 0);
})();
