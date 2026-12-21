// causeway.js — the Causeway's columns measured near the way up: how big each cluster's top is, how wide the clefts
// between them, and how deep they lie from the start of the stretch to its end.
//   node tools/survey/causeway.js <world> <seed> [--png out.png]
// Within R metres of the way, every H metres: which cluster a point is of (FellLand.columnOver), or a cleft. For each
// cluster wholly seen: its area and the widest disc inside its top. For the clefts, by how far up the stretch (0 at the
// cliff out of the shore, 1 at the cliff above): the floor's depth under the lowest and highest top beside it.
'use strict';
const G = require('./gen');
const args = process.argv.slice(2), world = args[0] || 'fells', seed = +(args[1] || 1013);
const pngAt = args.indexOf('--png') >= 0 ? args[args.indexOf('--png') + 1] : null;
const PA = G.load(), T = G.make(world, seed);
const R = 40, H = 0.5;
// (the fields are laid once the island has its start: growing one tile does it)
new G.Tiles(T).get(Math.floor(T.start.x / PA.Terrain.TILE), Math.floor(T.start.z / PA.Terrain.TILE));
const rt = T.route();
const o = new Float64Array(T._g.length);
// the points of the way in the Causeway's field
const pts = [];
for (let i = 0; i + 1 < rt.length; i++) {
  const [ax, az] = rt[i], [bx, bz] = rt[i + 1], L = Math.hypot(bx - ax, bz - az);
  for (let s = 0; s < L; s += 2) { const x = ax + ((bx - ax) * s) / L, z = az + ((bz - az) * s) / L; T.heightG(x, z, o); if (T._fk === 'pillars') pts.push([x, z]); }
}
if (!pts.length) { console.log('the way does not cross the Causeway'); process.exit(0); }
let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
for (const [x, z] of pts) { x0 = Math.min(x0, x - R); x1 = Math.max(x1, x + R); z0 = Math.min(z0, z - R); z1 = Math.max(z1, z + R); }
const NX = Math.ceil((x1 - x0) / H), NZ = Math.ceil((z1 - z0) / H);
const id = new Float64Array(NX * NZ).fill(NaN), top = new Float64Array(NX * NZ).fill(NaN), tt = new Float64Array(NX * NZ).fill(NaN);
const FL = T.fellLand;
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
  const x = x0 + (i + 0.5) * H, z = z0 + (j + 0.5) * H;
  let near = false;
  for (const [px, pz] of pts) if ((px - x) ** 2 + (pz - z) ** 2 < R * R) { near = true; break; }
  if (!near) continue;
  T.heightG(x, z, o);
  if (T._fk !== 'pillars') continue;
  const k = j * NX + i, d = T.benchAt(x, z, o);
  top[k] = o[0]; tt[k] = d[0] / Math.max(1e-3, d[0] + d[1]);
  const P = T.mesaOver(x, z) || FL.columnOver(x, z);
  id[k] = P ? (P.strip ? -1 : P === T.mesaOver(x, z) ? -100 - T.mesas.indexOf(P) : P.id) : -2;
}
// clusters: area, widest disc (by a chamfer distance to anything not of the cluster)
const dist = new Float64Array(NX * NZ);
for (let k = 0; k < NX * NZ; k++) dist[k] = id[k] >= 0 || id[k] < -2 ? 1e9 : 0;
const same = (a, b) => id[a] === id[b];
for (let pass = 0; pass < 2; pass++) {
  const ord = pass ? -1 : 1;
  for (let jj = 0; jj < NZ; jj++) for (let ii = 0; ii < NX; ii++) {
    const j = pass ? NZ - 1 - jj : jj, i = pass ? NX - 1 - ii : ii, k = j * NX + i;
    if (!dist[k]) continue;
    for (const [di, dj, c] of [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.414], [1, -1, 1.414]]) {
      const a = i + di * ord, b = j + dj * ord;
      if (a < 0 || b < 0 || a >= NX || b >= NZ) { dist[k] = Math.min(dist[k], 0.5); continue; }
      const q = b * NX + a;
      dist[k] = Math.min(dist[k], same(k, q) ? dist[q] + c : 0.5 * c);
    }
  }
}
const C = new Map();
for (let k = 0; k < NX * NZ; k++) {
  if (!(id[k] >= 0 || id[k] < -2)) continue;
  let c = C.get(id[k]);
  if (!c) C.set(id[k], (c = { n: 0, r: 0, t: 0 }));
  c.n++; c.r = Math.max(c.r, dist[k] * H); c.t += tt[k];
}
const cl = [...C.values()].filter((c) => c.n * H * H > 1);
const q = (a, p) => a[Math.min(a.length - 1, Math.floor(p * a.length))];
const areas = cl.map((c) => c.n * H * H).sort((a, b) => a - b), wide = cl.map((c) => 2 * c.r).sort((a, b) => a - b);
console.log(world + ':' + seed + ' clusters ' + cl.length + '  top area m2 p10/50/90 ' + [0.1, 0.5, 0.9].map((p) => q(areas, p).toFixed(0)).join('/') + '  widest disc m p10/50/90 ' + [0.1, 0.5, 0.9].map((p) => q(wide, p).toFixed(1)).join('/') + '  under 1 m ' + wide.filter((w) => w < 1).length + ', under 2 m ' + wide.filter((w) => w < 2).length);
// clefts: width across (a cleft run's length along x and z, the shorter) and depth, by t
const bins = [];
for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) {
  const k = j * NX + i;
  if (id[k] !== -2) continue;
  let hi = -Infinity, lo = Infinity;
  for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) { const q2 = (j + b) * NX + i + a; if (q2 >= 0 && q2 < NX * NZ && id[q2] !== -2 && top[q2] === top[q2]) { hi = Math.max(hi, top[q2]); lo = Math.min(lo, top[q2]); } }
  if (hi === -Infinity) continue;
  const B = Math.min(9, Math.floor(tt[k] * 10));
  (bins[B] = bins[B] || []).push([lo - top[k], hi - top[k]]);
}
// gap widths: along each row and column, runs of cleft between two clusters
const gaps = [];
for (const dir of [[1, 0], [0, 1]]) {
  const n1 = dir[0] ? NZ : NX, n2 = dir[0] ? NX : NZ;
  for (let a = 0; a < n1; a++) {
    let run = 0, prev = null;
    for (let b = 0; b < n2; b++) {
      const k = dir[0] ? a * NX + b : b * NX + a;
      if (id[k] === -2) run++;
      else { if (run && prev !== null && (id[k] >= 0 || id[k] < -2) && prev !== id[k]) gaps.push([run * H, tt[k]]); run = 0; prev = id[k] >= 0 || id[k] < -2 ? id[k] : null; }
    }
  }
}
const gw = gaps.map((g) => g[0]).sort((a, b) => a - b);
console.log('  gaps (cut along x and z; a slant crossing is wider) m p10/50/90/99 ' + [0.1, 0.5, 0.9, 0.99].map((p) => q(gw, p).toFixed(1)).join('/') + '  over 2.5 m ' + (100 * gw.filter((w) => w > 2.5).length / gw.length).toFixed(0) + '%');
console.log('  clefts by how far up the stretch: floor under the lowest / highest top beside it (median), and share over 3.15 (no catch) / over 4.0 (no kick)');
for (let b = 0; b < 10; b++) {
  const v = bins[b];
  if (!v || v.length < 20) continue;
  const lo = v.map((d) => d[0]).sort((a, c) => a - c), hi = v.map((d) => d[1]).sort((a, c) => a - c);
  console.log('   ' + (b / 10).toFixed(1) + '-' + ((b + 1) / 10).toFixed(1) + '  ' + q(lo, 0.5).toFixed(1) + ' / ' + q(hi, 0.5).toFixed(1) + '  max fall ' + hi[hi.length - 1].toFixed(1) + '  ' + (100 * lo.filter((d) => d > 3.15).length / lo.length).toFixed(0) + '% / ' + (100 * lo.filter((d) => d > 4).length / lo.length).toFixed(0) + '%  (' + v.length + ')');
}
if (pngAt) {
  const { Image, encode } = require('./png');
  const S = 4, img = new Image(NX * S, NZ * S);
  let ymin = Infinity, ymax = -Infinity;
  for (let k = 0; k < NX * NZ; k++) if (top[k] === top[k]) { ymin = Math.min(ymin, top[k]); ymax = Math.max(ymax, top[k]); }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = j * NX + i;
    const set = (c) => img.rect(i * S, j * S, i * S + S, j * S + S, c);
    if (top[k] !== top[k]) { set([40, 40, 50]); continue; }
    const v = (top[k] - ymin) / (ymax - ymin + 1e-9);
    if (id[k] === -2) set( [20 + 60 * v, 30, 90 + 80 * v]);
    else if (id[k] === -1) set( [200, 190 * v + 40, 80]);
    else { const h = Math.abs(Math.floor(id[k])) % 7; set([60 + 150 * v + 6 * h, 80 + 150 * v, 50 + 120 * v + 6 * h]); }
  }
  require('fs').writeFileSync(pngAt, encode(img.w, img.h, img.rgb));
  console.log('  ' + pngAt);
}
