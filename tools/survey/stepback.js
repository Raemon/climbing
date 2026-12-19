// stepback.js — a body that has fallen into a one-wall crossing's pit, driven back up to the run-up by the block the
// crossing lays against its near wall (W.crossSteps): seconds from standing on the floor to standing on the near side.
// Also counts the crossings standing within 45 m of the way.
//   node tools/survey/stepback.js <world> <seed> [how many crossings, 6]
'use strict';
const { setup } = require('./drive');
const [world, seed = 1, n = 6] = process.argv.slice(2);
const { PA, H, T, R, TU } = setup(world, +seed), S = T.summit;
const X = T.crossingsIn(S.x - 1200, S.z - 1200, S.x + 1200, S.z + 1200).filter((C) => C.single);
const nearWay = X.filter((C) => T.offRoute(C.x, C.z) <= 45);
const out = { world, seed: +seed, crossings: X.length, within45mOfTheWay: nearWay.length, onTheWay: X.filter((C) => C.way).length, tried: [] };
for (const C of nearWay.filter((C) => C.rim - C.floor > 2.5 && C.rim - C.floor < 9.3).sort((a, b) => T.offRoute(a.x, a.z) - T.offRoute(b.x, b.z)).slice(0, +n)) {
  R.update(C.x, C.z, Infinity, 24);
  const wx = (q, p) => (C.ax ? p * C.sg : q * C.sa), wz = (q, p) => (C.ax ? q * C.sa : p * C.sg), al = C.ax ? [0, C.sa] : [C.sa, 0];
  const yaw = Math.atan2(al[0], al[1]), p0 = C.pA + 3.5, q0 = C.qN + 6, Gd = (q, p) => R.groundAt(wx(q, p), wz(q, p));
  const pl = new PA.Player(R.world);
  pl.reset({ x: wx(q0, p0), y: Gd(q0, p0) + 0.05, z: wz(q0, p0), yaw });
  let done = -1, airT = -1;
  H.run(pl, 12, (t, wn, b) => {
    const q = (C.ax ? b.pos.z : b.pos.x) * C.sa;
    wn.yaw = yaw; wn.pitch = 0; wn.mz = 1; wn.mx = 0; wn.run = true;
    // (a jump whenever it stands within a metre and a half of rock in front that is over its feet)
    const ahead = Gd(q - 1.2, p0) - b.pos.y;
    wn.jump = b.onGround && ahead > 0.6 && Math.floor(t * 10) % 3 === 0;
    if (b.onGround && b.pos.y >= C.rim - 0.3 && q < C.qN - 0.2) { done = t; return 'stop'; }
    if (b.mode === 'dead') return 'stop';
  });
  out.tried.push({ at: [C.x, C.z], tier: C.tier, deep: +(C.rim - C.floor).toFixed(2), block: +(Gd(C.qN + 0.6, p0) - C.floor).toFixed(2), seconds: done < 0 ? null : +done.toFixed(1), endY: +(pl.pos.y - C.floor).toFixed(2), mode: pl.mode });
}
console.log(JSON.stringify(out));
