// probe.js — along a world's way, every 20 m: how high, which stretch, which field, whether the far side
//   node tools/survey/probe.js <world> <seed>
'use strict';
const G = require('./gen');
const [world, seed] = process.argv.slice(2);
G.load();
const T = G.make(world, +seed), rt = T.route();
let along = 0;
for (let i = 0; i + 1 < rt.length; i++) {
  const [ax, az] = rt[i], [bx, bz] = rt[i + 1], L = Math.hypot(bx - ax, bz - az);
  for (let d = 0; d < L; d += 20) {
    const x = ax + ((bx - ax) * d) / L, z = az + ((bz - az) * d) / L, y = T.height(x, z);
    console.log(String(Math.round(along + d)).padStart(4), 'm  y', y.toFixed(0).padStart(4), ' tier', T.tierOf(T.bandAt(x, z)), (T.stretchAt(x, y, z) + '        ').slice(0, 10), 'field', T.fieldHere(x, z) || '-', T.farSide(x, z) ? 'FAR' : '');
  }
  along += L;
}
