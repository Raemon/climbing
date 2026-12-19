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
if (require.main === module) console.log(process.argv[2], process.argv[3], fingerprint(process.argv[2], +process.argv[3], +process.argv[4] || 10));
module.exports = { fingerprint };
