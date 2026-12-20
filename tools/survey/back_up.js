// back_up.js — a body dropped on the floor of the pit of each crossing near the way, steering to the step against the
// near wall with W held and jumping: the seconds until it stands again on the ground the run began on.
//   node tools/survey/back_up.js <world> <seed> [how many]
'use strict';
const { setup } = require('./drive');
const [world, seed, n] = process.argv.slice(2);
const { PA, H, T, R } = setup(world, +seed || 1), S = T.summit, W = T.wayOver(), X = T.crossingsIn(S.x - 1200, S.z - 1200, S.x + 1200, S.z + 1200);
const off = (C) => Math.min(...W.map((P) => Math.hypot(C.x - P.x, C.z - P.z)), 1e9), out = { world, seed: +seed, tried: 0, back: 0, seconds: [], failed: [] };
for (const C of [...X].sort((a, b) => off(a) - off(b)).slice(0, +n || 8)) {
  if (C.rim - C.floor <= 4) continue;
  R.update(C.x, C.z, Infinity, 24);
  const wx = (q, p) => (C.ax ? p * C.sg : q * C.sa), wz = (q, p) => (C.ax ? q * C.sa : p * C.sg), al = C.ax ? [0, C.sa] : [C.sa, 0];
  const p = C.pA + (C.single ? 3.75 : 3.5 + 2.25), q0 = C.qN + 4, yaw = Math.atan2(al[0], al[1]), pl = new PA.Player(R.world);
  pl.reset({ x: wx(q0, p), y: R.groundAt(wx(q0, p), wz(q0, p)) + 0.05, z: wz(q0, p), yaw });
  let done = -1;
  H.run(pl, 14, (t, wn, b) => {
    const q = (C.ax ? b.pos.z : b.pos.x) * C.sa;
    wn.yaw = yaw; wn.pitch = 0; wn.mz = 1; wn.mx = 0; wn.run = true; wn.jump = b.onGround && Math.floor(t * 4) % 2 === 0;
    if (b.onGround && q < C.qN - 0.3 && b.pos.y > C.rim - 0.6) { done = t; return 'stop'; }
  });
  out.tried++;
  if (done >= 0) { out.back++; out.seconds.push(+done.toFixed(1)); } else out.failed.push({ at: [C.x, C.z], single: C.single, y: +(pl.pos.y - C.floor).toFixed(1), mode: pl.mode });
}
console.log(JSON.stringify(out));
