'use strict';
// Wherever a hand fits on a top edge (room for the fingers over it, and for the hand in front of the face below it),
// there is a hold to take. On the saved tiles of seed 1013 (test/fixtures).
const path = require('path');
const { PA } = require('./harness');
const fixtures = require('./fixtures/make');
for (const f of ['noise', 'places', 'ruins', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
let fails = 0;
for (const [seed, frac] of [[1013, 0.2]]) {
  const R = fixtures.region('room'), W = R.world, st = R.T.start, sm = R.T.summit;
  R.begin(true);
  R.update(st.x + (sm.x - st.x) * frac, st.z + (sm.z - st.z) * frac, Infinity);
  const tmp = [], out = [];
  const any = (x0, y0, z0, x1, y1, z1, self) => { for (const o of W.query(x0, y0, z0, x1, y1, z1, tmp)) if (o !== self && !o.dead && o.solid) return true; return false; };
  const box = (alongZ, e, n0, n1, t0, t1, y0, y1) => (alongZ ? [Math.min(e + n0, e + n1), y0, t0, Math.max(e + n0, e + n1), y1, t1] : [t0, y0, Math.min(e + n0, e + n1), t1, y1, Math.max(e + n0, e + n1)]);
  let edges = 0, miss = 0;
  for (const b of W.boxes) {
    if (b.dead || !b.solid) continue;
    const y = b.y1;
    for (let s = 0; s < 4; s++) {
      const nx = s === 0 ? 1 : s === 1 ? -1 : 0, nz = s === 2 ? 1 : s === 3 ? -1 : 0, alongZ = nx !== 0;
      const e = alongZ ? (nx > 0 ? b.x1 : b.x0) : (nz > 0 ? b.z1 : b.z0), lo = alongZ ? b.z0 : b.x0, hi = alongZ ? b.z1 : b.x1;
      for (let t = lo + 0.03; t < hi - 0.03; t += 0.06) {
        if (any(...box(alongZ, e, -0.02, -0.001, t - 0.02, t + 0.02, y + 0.004, y + 0.05))) continue;
        if (any(...box(alongZ, e, 0.002, 0.10, t - 0.02, t + 0.02, y - 0.06, y + 0.12))) continue;
        edges++;
        const px = alongZ ? e : t, pz = alongZ ? t : e;
        let ok = false;
        for (const L of W.ledgesNear(px, pz, 0.3, out, y - 0.01, y + 0.01)) if (Math.abs(L.y - y) < 0.01 && L.nx === nx && L.nz === nz && Math.abs(L.e - e) < 0.01 && t >= L.lo - 0.03 && t <= L.hi + 0.03) ok = true;
        if (!ok) miss++;
      }
    }
  }
  console.log('seed', seed, 'edges with room for a hand', edges, 'without a hold', miss);
  if (miss > edges * 0.001) { fails++; console.log('  FAIL too many edges a hand fits on cannot be held'); }
}
console.log('fails', fails);
process.exit(fails ? 1 : 0);
