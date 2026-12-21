// cleft_out.js — a body fallen into a cleft of the Causeway: how does it get out, and where? For points on cleft floors
// near the way, at fractions of the way up the stretch (0 at the cliff out of the shore, 1 at the cliff above), the
// fastest way on from there (route.js, opts.from) and the first move that takes it out of the clefts: what kind, where
// (how far up the stretch), and after how many seconds.
//   node tools/survey/cleft_out.js <world> <seed> <t> [t ...]      (one process per t is quickest: each is a whole route search)
'use strict';
const G = require('./gen'), Route = require('./route');
const args = process.argv.slice(2), world = args[0], seed = +args[1], ts = args.slice(2).map(Number);
const PA = G.load(), T = G.make(world, seed), tiles = new G.Tiles(T);
tiles.get(Math.floor(T.start.x / PA.Terrain.TILE), Math.floor(T.start.z / PA.Terrain.TILE));
const rt = T.route(), o = new Float64Array(T._g.length), tOf = (x, z) => { T.heightG(x, z, o); const d = T.benchAt(x, z, o); return d[0] / Math.max(1e-3, d[0] + d[1]); };
// the way's points in the field, with their t
const way = [];
for (let i = 0; i + 1 < rt.length; i++) {
  const [ax, az] = rt[i], [bx, bz] = rt[i + 1], L = Math.hypot(bx - ax, bz - az);
  for (let s = 0; s < L; s += 1) { const x = ax + ((bx - ax) * s) / L, z = az + ((bz - az) * s) / L; T.heightG(x, z, o); if (T._fk === 'pillars') way.push([x, z, tOf(x, z)]); }
}
for (const t of ts) {
  const W = way.reduce((a, b) => (Math.abs(b[2] - t) < Math.abs(a[2] - t) ? b : a));
  // the nearest cleft floor to that point of the way
  let F = null;
  for (let r = 0; r < 12 && !F; r += 0.5) for (let k = 0; k < 16 && !F; k++) {
    const x = W[0] + r * Math.cos((k * Math.PI) / 8), z = W[1] + r * Math.sin((k * Math.PI) / 8);
    T.heightG(x, z, o);
    if (T._fk === 'pillars' && !T.mesaOver(x, z) && !T.fellLand.columnOver(x, z)) F = { x, z, y: o[0] };
  }
  if (!F) { console.log('t ' + t + ': no cleft near the way'); continue; }
  const res = Route.analyse(T, tiles, { from: F });
  let s = 0, out = null;
  for (const L of res.legs) {
    if (L.kind !== 'walk' && L.kind !== 'step' && L.to[1] > F.y + 2) { out = L; break; }
    s += L.seconds;
  }
  const tf = tOf(F.x, F.z);
  if (!out) { console.log('t ' + tf.toFixed(2) + ' floor at ' + F.x.toFixed(0) + ',' + F.y.toFixed(1) + ',' + F.z.toFixed(0) + ': no way out found'); continue; }
  const walked = Math.hypot(out.from[0] - F.x, out.from[2] - F.z);
  console.log('t ' + tf.toFixed(2) + ' floor ' + F.x.toFixed(0) + ',' + F.y.toFixed(1) + ',' + F.z.toFixed(0) + ': out by ' + out.kind + ' up ' + (out.to[1] - out.from[1]).toFixed(1) + ' m at t ' + tOf(out.from[0], out.from[2]).toFixed(2) + ', ' + walked.toFixed(0) + ' m from where it fell, after ' + s.toFixed(0) + ' s' + (res.reached ? '' : ''));
}
