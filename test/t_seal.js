'use strict';
// The drawn rock has no holes in it: wherever a ray meets a tile's boxes, it meets the tile's surface there too.
const path = require('path');
const { PA } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'courses', 'terrain', 'terrain_c', 'fell_land']) require(path.join(__dirname, '..', 'src', f + '.js'));

function hitTri(o, d, P) {
  const e1x = P[3] - P[0], e1y = P[4] - P[1], e1z = P[5] - P[2], e2x = P[6] - P[0], e2y = P[7] - P[1], e2z = P[8] - P[2];
  const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-12) return -1;
  const iv = 1 / det, tx = o[0] - P[0], ty = o[1] - P[1], tz = o[2] - P[2];
  const u = (tx * px + ty * py + tz * pz) * iv;
  if (u < -1e-7 || u > 1 + 1e-7) return -1;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
  const v = (d[0] * qx + d[1] * qy + d[2] * qz) * iv;
  if (v < -1e-7 || u + v > 1 + 1e-7) return -1;
  return (e2x * qx + e2y * qy + e2z * qz) * iv;
}
function hitBox(o, d, b) {
  let t0 = 0, t1 = 1e9;
  const lo = [b.x0, b.y0, b.z0], hi = [b.x1, b.y1, b.z1];
  for (let i = 0; i < 3; i++) { const a = (lo[i] - o[i]) / d[i], c = (hi[i] - o[i]) / d[i]; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); }
  return t0 <= t1 ? t0 : -1;
}

let fails = 0;
// (the Fells, seed 7, at a channel cut into a riser's foot, where the faces beside the cut were left open; and the mountain)
const PLACES = [
  { T: () => new PA.TerrainC(7), x: 224, z: -136, rays: [[228, 27, -128, -0.357, -0.436, -0.826], [228, 27, -128, -0.656, -0.289, -0.697], [228, 27, -128, -0.522, -0.577, -0.629], [223.74, 19.98, -125.41, 0.17, -0.791, 0.588]] },
  { T: () => new PA.Terrain(7), x: 240, z: 152, rays: [] },
];
for (const P of PLACES) {
  const T = P.T(), TX = Math.floor(P.x / 16), TZ = Math.floor(P.z / 16), tiles = [];
  for (let tx = TX - 1; tx <= TX + 1; tx++) for (let tz = TZ - 1; tz <= TZ + 1; tz++) { const g = T.tile(tx, tz); let r; while (!(r = g.next()).done); tiles.push(r.value); }
  const tris = [], boxes = tiles.flatMap((t) => t.boxes);
  for (const t of tiles) for (let i = 0; i < t.mesh.pos.length; i += 9) tris.push(t.mesh.pos.subarray(i, i + 9));
  const rays = P.rays.map((r) => [r.slice(0, 3), r.slice(3)]), rng = new PA.RNG(5);
  for (let i = 0; i < 250; i++) {
    const x = TX * 16 + rng.range(0, 16), z = TZ * 16 + rng.range(0, 16);
    let gy = -1e9;
    for (const b of boxes) if (x >= b.x0 && x < b.x1 && z >= b.z0 && z < b.z1 && b.y1 > gy) gy = b.y1;
    const th = rng.range(0, 6.283), ph = rng.range(-1.2, 0.2);
    rays.push([[x, gy + rng.range(1, 8), z], [Math.cos(ph) * Math.cos(th), Math.sin(ph), Math.cos(ph) * Math.sin(th)]]);
  }
  let n = 0, open = 0;
  for (const [o, d] of rays) {
    if (boxes.some((b) => o[0] > b.x0 && o[0] < b.x1 && o[1] > b.y0 && o[1] < b.y1 && o[2] > b.z0 && o[2] < b.z1)) continue;
    let tb = 1e9, tm = 1e9;
    for (const b of boxes) { const h = hitBox(o, d, b); if (h >= 0 && h < tb) tb = h; }
    if (tb > 14) continue;
    for (const t of tris) { const h = hitTri(o, d, t); if (h > 0 && h < tm) tm = h; }
    n++;
    if (tm > tb + 0.3) { open++; console.log('  seen through at', o.map((v, k) => +(v + d[k] * tb).toFixed(2)).join(', ')); }
  }
  console.log('near', P.x, P.z, 'rays', n, 'seen through the rock', open);
  if (open) { fails++; console.log('  FAIL the rock has holes in it'); }
}
console.log('fails', fails);
process.exit(fails ? 1 : 0);
