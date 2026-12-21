// bake.js — the start the page opens on the first time it is ever opened, made at build time (build.js): for one seed
// of an island, the rock round its start as the workers would grow it, the far ground, what the planner would bring,
// and what the terrain's laying out found, as one file (snap.js encode). The page shows it at once (game.js boot), as it
// does what it has kept itself from another day.
// usage: node tools/bake.js <world> <seed> [metres of tiles]   (prints sizes; the world is one of worlds.js)
'use strict';
const path = require('path'), fs = require('fs');
function load(order) {
  for (const f of order.concat(['snap'])) require(path.join(__dirname, '..', 'src', f + '.js'));
  return globalThis.PA;
}
// what a terrain's laying out found, to be handed back to the page's (region.js known, terrain.js Terrain.KNOWN): the
// waymarks, and the ways over the fissures worked out while it was laid out. Taken straight after it is made, before
// anything else is asked of it. (test/t_known.js holds a terrain made with it to one made without.)
function knownOf(T) {
  const known = { marks: JSON.parse(JSON.stringify(T.marks)), crossings: T._xr ? JSON.parse(JSON.stringify([...T._xr])) : null };
  if (T.benches) known.benches = T.benches;
  return known;
}
// order: the generator's sources, as build.js lists them (up to the region)
function bake(order, world, seed, reach) {
  const PA = load(order), TILE = PA.Terrain.TILE, W = PA.Worlds.get(world) || PA.Worlds.get(PA.Worlds.default), era = W.eras && PA.eraOf ? PA.eraOf(seed) : null;
  const T = W.make(seed, era || undefined), sp = T.start, S = T.summit;
  // what the laying out found, for the page to be handed back (region.js known, terrain.js Terrain.KNOWN): the waymarks,
  // and the ways over the fissures worked out while it was laid out, taken now, before anything else is asked of it
  const known = knownOf(T);
  const dist = (tx, tz) => Math.hypot(Math.max(tx * TILE - sp.x, 0, sp.x - (tx + 1) * TILE), Math.max(tz * TILE - sp.z, 0, sp.z - (tz + 1) * TILE));
  const tiles = [], r = Math.ceil(reach / TILE) + 1, cx = Math.floor(sp.x / TILE), cz = Math.floor(sp.z / TILE);
  for (let tx = cx - r; tx <= cx + r; tx++) for (let tz = cz - r; tz <= cz + r; tz++) {
    const d = dist(tx, tz);
    if (d > reach) continue;
    const it = T.tile(tx, tz);
    let s; while (!(s = it.next()).done);
    const t = s.value;
    PA.Stream.finish(t);
    t.d = d; tiles.push(t);
  }
  tiles.sort((a, b) => a.d - b.d);
  // the far ground round the start: region.js ring
  const G = PA.Region.RING, half = T.farHalf || 480, n = G.size / G.step + 3, rings = [];
  const rd = (i, j) => Math.hypot(Math.max(i * G.size - sp.x, 0, sp.x - (i + 1) * G.size), Math.max(j * G.size - sp.z, 0, sp.z - (j + 1) * G.size));
  const ci = Math.floor(sp.x / G.size), cj = Math.floor(sp.z / G.size), rr = Math.ceil(G.far / G.size) + 1;
  for (let i = ci - rr; i <= ci + rr; i++) for (let j = cj - rr; j <= cj + rr; j++) {
    if (rd(i, j) >= G.far || (i + 1) * G.size < S.x - half || i * G.size > S.x + half || (j + 1) * G.size < S.z - half || j * G.size > S.z + half) continue;
    const x0 = i * G.size - G.step, z0 = j * G.size - G.step, h = new Float32Array(n * n);
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) h[b * n + a] = T.height(x0 + a * G.step, z0 + b * G.step);
    rings.push({ key: 'far' + i + ',' + j, i, j, x0, z0, n, step: G.step, size: G.size, h });
  }
  const snap = { kind: 'open', baked: true, seed, world: W.id, tiles, rings, plan: T.plan && W.plans ? T.plan() : null, tape: null, known, far16: PA.Region.far16(T), whole: true };
  // (as JSON it must come back as it went: no number that JSON has no word for)
  const bad = [];
  JSON.stringify(snap, function (k, v) { if (typeof v === 'number' && !Number.isFinite(v)) bad.push(k + '=' + v); if (v === undefined && Array.isArray(this)) bad.push(k + '=undefined in an array'); return ArrayBuffer.isView(v) ? 0 : v; });
  if (bad.length) throw new Error('the baked start has what JSON cannot keep: ' + bad.slice(0, 8).join(', '));
  return PA.Snap.encode(snap);
}
module.exports = { bake, load, knownOf };
if (require.main === module) {
  const order = eval(/const order = (\[[^\]]*\]);/.exec(fs.readFileSync(path.join(__dirname, '..', 'build.js'), 'utf8').replace('...zs', "'zones_cave','zones_high','zones_hill','zones_mid','zones_mine','zones_sea','zones_town'"))[1]);
  const t0 = Date.now(), out = bake(order.slice(0, order.indexOf('hands')), process.argv[2] || 'fells', +process.argv[3] || 1013, +process.argv[4] || 30);
  const zlib = require('zlib');
  console.log((process.argv[2] || 'fells'), 'bytes', out.length, 'gzip', zlib.gzipSync(out).length, 'brotli', zlib.brotliCompressSync(out, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }).length, 'ms', Date.now() - t0);
}
