// Finds, without a browser, a place on a seed's mountain to stand and climb from: an edge a little above head
// height, level ground in front of it, and a sim that actually takes it with both hands from there.
// node test/spot.js [seed]   or require('./spot')(seed)
'use strict';
const path = require('path');
const { run } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA;

function findHangSpot(seed, accept) {
  const R = new PA.Region(seed, 'haar'), T = R.T, st = T.start, out = [];
  for (let i = 0; i < 600; i++) {
    const x = st.x + Math.sin(i * 7.1) * (4 + i * 0.05), z = st.z + Math.cos(i * 5.3) * (4 + i * 0.05);
    try { R.update(x, z, Infinity); } catch (e) { continue; }
    const gy = R.groundAt(x, z);
    if (gy < -100) continue;
    for (const L of R.world.ledgesNear(x, z, 3, out, gy + 1.85, gy + 2.2)) {
      if (L.len < 0.3 || L.cls < 1) continue;
      const t = (L.lo + L.hi) / 2, px = L.alongZ ? L.e : t, pz = L.alongZ ? t : L.e;
      const sx = px + L.nx * 0.42, sz = pz + L.nz * 0.42, sy = R.groundAt(sx, sz);
      if (Math.abs(sy + 2.02 - L.y) > 0.15 || Math.abs(R.groundAt(sx + L.nx * 0.5, sz + L.nz * 0.5) - sy) > 0.05) continue;
      const yaw = Math.atan2(L.nx, L.nz);
      // try it: look at the edge and click each hand
      const pl = new PA.Player(R.world);
      pl.gripMode = 'toggle';
      pl.reset({ x: sx, y: sy + 0.02, z: sz, yaw });
      const pitch = Math.atan2(L.y - (sy + 1.62), 0.42);
      const res = run(pl, 2.5, (tt, w) => {
        w.yaw = yaw + (tt > 1 ? -0.25 : 0); w.pitch = pitch;
        w.grab[0] = tt > 0.1 && tt < 0.13; w.grab[1] = tt > 1.1 && tt < 1.13;
      });
      if (pl.mode === 'hang' && pl.hands.every((h) => h.state === 'grip') && (!accept || accept(pl, yaw))) return { x: sx, z: sz, y: sy, yaw, pitch, ly: L.y, events: res.events.length };
    }
  }
  return null;
}
// a place where walking straight uphill climbs steeply (but is still a walk, with no hands needed)
function findScrambleSpot(seed) {
  const R = new PA.Region(seed, 'haar'), T = R.T, st = T.start;
  for (let i = 0; i < 3000; i++) {
    const x = st.x + Math.sin(i * 7.1) * (4 + i * 0.03), z = st.z + Math.cos(i * 5.3) * (4 + i * 0.03);
    const o = T.heightG(x, z), gl = Math.hypot(o[1], o[2]);
    if (gl < 0.7 || gl > 1.6 || o[5] > 3 || T.crevasseAt(x, z).hw > 0) continue;
    try { R.update(x, z, Infinity); } catch (e) { continue; }
    const gy = R.groundAt(x, z);
    if (gy < R.waterY + 0.1) continue; // dry ground, not a lake's bed
    const yaw = Math.atan2(-o[1] / gl, -o[2] / gl), pl = new PA.Player(R.world);
    pl.reset({ x, y: gy + 0.02, z, yaw });
    run(pl, 2.2, (t, w) => { w.yaw = yaw; w.pitch = 0; w.mz = 1; });
    const d = Math.hypot(pl.pos.x - x, pl.pos.z - z), rise = pl.pos.y - gy;
    if (pl.mode === 'loco' && d > 2.5 && rise / d > 0.6) return { x, z, yaw, slope: rise / d, d };
  }
  return null;
}
// a lip the body can pull up onto its elbows from: W from the hang, looking a little down, and the elbows go over
function findElbowSpot(seed) {
  return findHangSpot(seed, (pl, yaw) => {
    let el = false;
    run(pl, 4, (tt, w) => { w.yaw = yaw; w.pitch = -0.2; w.mz = 1; if (pl.hands.some((h) => h.elbow)) el = true; });
    return el;
  });
}
module.exports = { findHangSpot, findScrambleSpot, findElbowSpot };
if (require.main === module) console.log(JSON.stringify(process.argv[3] === 'scramble' ? findScrambleSpot(+process.argv[2] || 7) : findHangSpot(+process.argv[2] || 7)));
