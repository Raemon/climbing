// t_known.js — a terrain handed back what its laying out found (the bake's known: tools/bake.js knownOf, region.js,
// terrain.js Terrain.KNOWN), as the page makes it on a first visit, answers height for height as one made without it,
// as the workers make theirs (stream.js: PA.Worlds.make(world, seed, era)). Asked round every waymark (within 32 m,
// every metre), along the whole way (every half metre), and in the tiles at the start and the marks; the page's asked
// in the opposite order to the workers'. (The height only, of what heightG answers: the rest of its answer at a point
// depends on the order points are asked in, between two terrains made alike as much: CONTROL=1 makes both without.)
'use strict';
const path = require('path'), assert = require('node:assert/strict'), crypto = require('crypto'), fs = require('fs');
const order = eval(/const order = (\[[^\]]*\]);/.exec(fs.readFileSync(path.join(__dirname, '..', 'build.js'), 'utf8').replace('...zs', "'zones_cave','zones_high','zones_hill','zones_mid','zones_mine','zones_sea','zones_town'"))[1]);
const { load, knownOf } = require('../tools/bake.js');
const PA = load(order.slice(0, order.indexOf('hands')));

const cases = [];
for (const w of PA.Worlds.list) if (w.bake) cases.push([w.id, w.bake[0]]);
// (and the Fells on two more seeds)
cases.push(['fells', 1], ['fells', 2]);
let fails = 0;
for (const [world, seed] of cases) {
  const W = PA.Worlds.get(world), era = W.eras && PA.eraOf ? PA.eraOf(seed) : undefined;
  const made = W.make(seed, era), known = knownOf(made);
  // the workers' terrain, and the page's
  const A = PA.Worlds.make(world, seed, era);
  PA.Terrain.KNOWN = process.env.CONTROL ? null : JSON.parse(JSON.stringify(known));
  const B = W.make(seed, era, process.env.CONTROL ? undefined : { lazy: true, known });
  PA.Terrain.KNOWN = null;
  assert.equal(JSON.stringify(A.marks), JSON.stringify(B.marks), world + ' ' + seed + ': the marks');
  const pts = [];
  for (const m of A.marks) for (let dz = -32; dz <= 32; dz++) for (let dx = -32; dx <= 32; dx++) if (dx * dx + dz * dz <= 32 * 32) pts.push([m.x + dx, m.z + dz]);
  const rt = A.route();
  for (let i = 0; i + 1 < rt.length; i++) {
    const [ax, az] = rt[i], [bx, bz] = rt[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
    for (let k = 0; k <= n; k++) pts.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  // (a fresh array each time: the ground does not write every slot at every point, and what is left over is the last
  // point's, asked in a different order of the two)
  const N = A._g.length;
  const va = pts.map(([x, z]) => [Array.from(A.heightG(x, z, new Float64Array(N))), A.height(x, z)]);
  const vb = pts.slice().reverse().map(([x, z]) => [Array.from(B.heightG(x, z, new Float64Array(N))), B.height(x, z)]).reverse();
  let bad = 0, worst = 0, at = null;
  for (let i = 0; i < pts.length; i++) {
    const d = Math.abs(va[i][1] - vb[i][1]);
    if (d > 0 || !Object.is(va[i][0][0], vb[i][0][0])) { bad++; if (d >= worst) { worst = d; at = pts[i]; } }
  }
  // the tiles at the start and at each mark, grown whole
  const tiles = (T) => {
    const h = crypto.createHash('sha1'), TL = PA.Terrain.TILE;
    for (const [x, z] of [[T.start.x, T.start.z], ...T.marks.map((m) => [m.x, m.z])]) {
      const it = T.tile(Math.floor(x / TL), Math.floor(z / TL)); let s; while (!(s = it.next()).done); const t = s.value; PA.Stream.finish(t);
      h.update(JSON.stringify(t, (k, v) => (ArrayBuffer.isView(v) ? Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64') : v)));
    }
    return h.digest('hex');
  };
  const same = tiles(B) === tiles(A);
  console.log(world + ' ' + seed + ': ' + pts.length + ' points, ' + bad + ' differ' + (bad ? ' (worst ' + worst.toFixed(3) + ' m at ' + at.map((v) => v.toFixed(1)).join(', ') + ')' : '') + '; tiles ' + (same ? 'the same' : 'DIFFER'));
  if (bad || !same) fails++;
}
assert.equal(fails, 0, 'a terrain handed back what was found must be the one that found it');
console.log('known: ok');
