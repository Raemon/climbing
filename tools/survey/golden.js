// golden.js — a fingerprint of a world for a seed: where its summit, start and waymarks are, and the rock of a few
// tiles along its way up. To check that a change to the machinery leaves a world as it was.
//   node tools/survey/golden.js <world> <seed> [tiles]
'use strict';
const crypto = require('crypto'), G = require('./gen');
function fingerprint(world, seed, n) {
  const PA = G.load(), T = G.make(world, seed), tiles = new G.Tiles(T), h = crypto.createHash('sha1'), rt = T.route(), S = PA.Terrain.TILE;
  h.update(JSON.stringify([T.summit, T.start, T.marks.map((m) => [m.x, m.y, m.z, m.kind])]));
  const seen = new Set();
  for (let k = 0; k < (n || 10); k++) {
    const f = (k + 0.5) / (n || 10) * (rt.length - 1), i = Math.min(rt.length - 2, Math.floor(f)), u = f - i;
    const x = rt[i][0] + (rt[i + 1][0] - rt[i][0]) * u, z = rt[i][1] + (rt[i + 1][1] - rt[i][1]) * u, key = Math.floor(x / S) + ',' + Math.floor(z / S);
    if (seen.has(key)) continue;
    seen.add(key);
    const t = tiles.get(Math.floor(x / S), Math.floor(z / S));
    h.update(Buffer.from(t.mesh.pos.buffer, t.mesh.pos.byteOffset, t.mesh.pos.byteLength));
    h.update(JSON.stringify(t.boxes.length)); h.update(JSON.stringify(t.boxes.slice(0, 200)));
    h.update(Buffer.from(t.mesh.paint ? t.mesh.paint : new Uint8Array(0)));
  }
  return h.digest('hex').slice(0, 16) + ' tiles ' + seen.size;
}
// A wider fingerprint, for the tests: ten tiles along the way, five on the far side of the summit from them, and for
// the Fells the tiles of eight crossings; every box, extra and hint of each, and the count of what stands on it.
function wide(world, seed) {
  const PA = G.load(), T = G.make(world, seed), S = PA.Terrain.TILE, rt = T.route(), want = new Map(), n = 10;
  const add = (x, z, why) => { const k = Math.floor(x / S) + ',' + Math.floor(z / S); if (!want.has(k)) want.set(k, why); };
  for (let k = 0; k < n; k++) {
    const f = (k + 0.5) / n * (rt.length - 1), i = Math.min(rt.length - 2, Math.floor(f)), u = f - i;
    const x = rt[i][0] + (rt[i + 1][0] - rt[i][0]) * u, z = rt[i][1] + (rt[i + 1][1] - rt[i][1]) * u;
    add(x, z, 'way');
    if (k % 2 === 1) add(2 * T.summit.x - x, 2 * T.summit.z - z, 'far');
  }
  if (world === 'fells' || world === 'fells_before') for (const C of T.crossingsIn(T.summit.x - 700, T.summit.z - 700, T.summit.x + 700, T.summit.z + 700).slice(0, 8)) add(C.x, C.z, 'crossing');
  const sha = () => crypto.createHash('sha1'), H = { way: sha(), far: sha(), crossing: sha() }, cnt = { way: 0, far: 0, crossing: 0 };
  const parts = [sha().update(JSON.stringify([T.summit, T.start, T.marks.map((m) => [m.x, m.y, m.z, m.kind])])).digest('hex').slice(0, 10)];
  for (const [k, why] of want) {
    const [tx, tz] = k.split(',').map(Number), it = T.tile(tx, tz);
    let s; while (!(s = it.next()).done);
    const t = s.value, h = H[why]; cnt[why]++;
    h.update(Buffer.from(t.mesh.pos.buffer, t.mesh.pos.byteOffset, t.mesh.pos.byteLength));
    if (t.mesh.paint) h.update(Buffer.from(t.mesh.paint.buffer, t.mesh.paint.byteOffset, t.mesh.paint.byteLength));
    h.update(JSON.stringify(t.boxes)); h.update(JSON.stringify(t.extras || [])); h.update(JSON.stringify(t.hints || [])); h.update(JSON.stringify((t.props || []).length));
  }
  for (const k in H) parts.push(cnt[k] + ':' + H[k].digest('hex').slice(0, 10));
  return parts.join(' ');
}
if (require.main === module) {
  const a = process.argv.slice(2).filter((x) => x !== '--wide');
  console.log(a[0], a[1], process.argv.includes('--wide') ? wide(a[0], +a[1]) : fingerprint(a[0], +a[1], +a[2] || 10));
}
module.exports = { fingerprint, wide };
