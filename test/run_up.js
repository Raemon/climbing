'use strict';
// A body run at full speed along pts ([x, z]) through a region as the game streams it, given 5 ms a frame and the
// sixty metres of route ahead, the event loop let run between frames as the game's is (so the collector's marking
// goes on between them, not all at once inside one): { miss: frames that met an unbuilt tile within 12 m ahead, ts: each tile slice's ms }
const PA = globalThis.PA, now = () => performance.now();
module.exports = async function runUp(R, pts) {
  const T = R.T, TL = PA.Terrain.TILE, ts = [], tile = T.tile;
  T.tile = function* (tx, tz) { const it = tile.call(T, tx, tz); for (;;) { const a = now(), r = it.next(); ts.push(now() - a); if (r.done) return r.value; yield; } };
  let miss = 0, i = 0, x = pts[0][0], z = pts[0][1];
  // (arrived at the first: its ground stands, as the way there would have left it)
  while (R.pending(x, z, 16)) { R.update(x, z, 60); R.log.length = 0; }
  const v = PA.TUNE.runSpeed, dt = 1 / 60;
  for (let g = 0; i < pts.length - 1 && g < 120000; g++) {
    const [nx, nz] = pts[i + 1], d = Math.hypot(nx - x, nz - z);
    if (d < v * dt) { x = nx; z = nz; i++; continue; }
    x += ((nx - x) / d) * v * dt; z += ((nz - z) / d) * v * dt;
    const ahead = [];
    for (let k = i, px = x, pz = z, s = 0; s < 60 && k < pts.length - 1; s += 4) { const [qx, qz] = pts[k + 1], dd = Math.hypot(qx - px, qz - pz); ahead.push([px, pz]); if (dd < 4) { px = qx; pz = qz; k++; } else { px += ((qx - px) / dd) * 4; pz += ((qz - pz) / dd) * 4; } }
    R.lookAhead(ahead);
    R.update(x, z, R.budget(x, z, 5));
    await new Promise(setImmediate);
    R.log.length = 0;
    for (const [ax, az] of ahead) { if (Math.hypot(ax - x, az - z) > 12) break; if (!R.tiles.has(Math.floor(ax / TL) + ',' + Math.floor(az / TL))) { miss++; break; } }
  }
  T.tile = tile;
  return { miss, ts };
};
