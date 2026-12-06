'use strict';
// Nobody placed the holds: can a body climb the rock as it grew? Finds steep faces on the way up, stands at the
// foot of each, and lets a plain greedy climber go: each turn, the free hand takes the highest edge it can reach.
const path = require('path');
const { run, aimAt } = require('./harness');
for (const f of ['noise', 'places', 'terrain', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA;
const N = +process.argv[2] || 2, VERBOSE = !!process.env.VERBOSE;
let tried = 0, gained = 0, topped = 0, fails = 0;

// faces: a column whose ground is several metres below the ground a couple of metres further in
function faces(R, x0, z0, x1, z1, n) {
  const out = [], T = R.T;
  for (let i = 0; i < 400 && out.length < n; i++) {
    const f = (i * 0.618) % 1, x = x0 + (x1 - x0) * f + Math.sin(i * 7.1) * 12, z = z0 + (z1 - z0) * f + Math.cos(i * 5.3) * 12;
    const g = T.heightG(x, z), s = Math.hypot(g[1], g[2]);
    if (s < 2.2 || g[0] < 6) continue;
    const dx = g[1] / s, dz = g[2] / s;
    out.push({ x: x - dx * 3, z: z - dz * 3, dx, dz });
  }
  return out;
}

for (let s = 1; s <= N; s++) {
  const R = new PA.Region(s * 4241), T = R.T, S = T.summit, st = T.start;
  for (const F of faces(R, st.x, st.z, S.x, S.z, 6)) {
    R.update(F.x, F.z, Infinity);
    const W = R.world, y0 = R.groundAt(F.x, F.z);
    const pl = new PA.Player(W);
    // walk up to the rock first
    pl.reset({ x: F.x, y: y0 + 0.05, z: F.z, yaw: Math.atan2(-F.dx, -F.dz) });
    run(pl, 1.2, (t, w) => { w.mz = 1; w.yaw = Math.atan2(-F.dx, -F.dz); w.pitch = 0.5; });
    const start = pl.pos.y, Ls = [];
    let hand = 0, tHand = 0, target = null, best = pl.pos.y;
    run(pl, 40, (t, w, p) => {
      if (p.mode === 'dead') return 'stop';
      best = Math.max(best, p.pos.y);
      // feet on the ground or hanging: look for the highest edge the free hand could take
      const h = p.hands[hand];
      tHand += 1 / 120;
      if (!target || tHand > 1.2) {
        target = null; tHand = 0;
        W.ledgesNear(p.pos.x, p.pos.z, 1.1, Ls, p.eye.y - 0.6, p.eye.y + 1.0);
        let by = -1e9;
        for (const L of Ls) {
          const t = PA.clamp(L.alongZ ? p.pos.z : p.pos.x, L.lo + 0.05, L.hi - 0.05), x = L.alongZ ? L.e : t, z = L.alongZ ? t : L.e;
          if (Math.hypot(x - p.eye.x, L.y - p.eye.y, z - p.eye.z) > 1.15) continue;
          const o = p.hands[1 - hand];
          if (o.hold && Math.abs(L.y - o.hold.y) < 0.05 && Math.hypot(x - o.hold.x, z - o.hold.z) < 0.15) continue;
          if (L.y + L.cls * 0.05 > by) { by = L.y + L.cls * 0.05; target = { x, y: L.y, z }; }
        }
        w.grab[hand] = false;
        if (!target) { w.mz = 1; w.jump = !w.jump && p.onGround; return; }
      }
      w.jump = false; w.mz = p.mode === 'hang' ? 1 : 0.4;
      aimAt(p, w, target.x, target.y, target.z);
      w.grab[hand] = tHand > 0.1;
      if (h.state === 'grip' && h.hold && Math.abs(h.hold.y - target.y) < 0.3) { hand = 1 - hand; target = null; tHand = 0; }
      if (p.pos.y > start + 20) return 'stop';
    });
    tried++; gained += best - start;
    if (best - start > 6) topped++;
    if (VERBOSE) console.log('seed', s, 'face at', F.x.toFixed(0), F.z.toFixed(0), 'climbed', (best - start).toFixed(1), 'm', pl.mode, 'stamina', pl.stamina.toFixed(2));
  }
}
console.log('faces', tried, 'climbed on average', (gained / tried).toFixed(1), 'm, more than 6 m on', topped);
if (!topped) { fails++; console.log('FAIL: no face could be climbed'); }
console.log('fails', fails);
if (fails) process.exit(1);
