// ledges.js — how many broken ledges lie near the way up, and where.
//   node tools/survey/ledges.js <world> <seed> [metres either side]
'use strict';
const G = require('./gen');
const [world, seed, r] = process.argv.slice(2);
const T = G.make(world, +seed), rt = T.route(), R = +r || 30, SITE = 24, seen = new Set(), out = [];
for (let i = 0; i + 1 < rt.length; i++) {
  const [ax, az] = rt[i], [bx, bz] = rt[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 6);
  for (let k = 0; k <= n; k++) {
    const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
    for (let si = Math.floor((x - R) / SITE); si <= Math.floor((x + R) / SITE); si++) for (let sj = Math.floor((z - R) / SITE); sj <= Math.floor((z + R) / SITE); sj++) {
      if (seen.has(si + ',' + sj)) continue;
      seen.add(si + ',' + sj);
      const L = T.ruins.ledgeAt(si, sj);
      if (L) out.push(L);
    }
  }
}
console.log(world + ':' + seed, 'sites', seen.size, 'ledges', out.length);
for (const L of out) console.log(' ', L.ledge.alongX ? 'along x' : 'along z', 'at', Math.round(L.x), Math.round(L.z), 'bench', L.ledge.hb, 'gap', L.ledge.g1 - L.ledge.g0);
