// jumps.js — the jump a body will try at a one-wall crossing, driven with the game's physics: off the shelf's end
// with jump pressed early and late, aimed straight, toward the wall and away from it, with W held or let go.
//   node tools/survey/jumps.js <world> <seed> [how many crossings]
'use strict';
const D = require('./drive');
function jumps(world, seed, n) {
  const { PA, H, T, R, TU } = D.setup(world, seed), W = T.wayOver(), S = T.summit, X = T.crossingsIn(S.x - 700, S.z - 700, S.x + 700, S.z + 700).filter((C) => C.single);
  const offWay = (C) => Math.min(...W.map((P) => Math.hypot(C.x - P.x, C.z - P.z)), 1e9);
  const EARLY = [2, 1.5, 1, 0.5, 0], AIM = [-20, -10, 0, 10, 20], tab = {}, falls = [];
  let used = 0;
  for (const C of [...X].sort((a, b) => offWay(a) - offWay(b)).slice(0, n || 4)) {
    R.update(C.x, C.z, Infinity, 24);
    const wx = (q, p) => (C.ax ? p * C.sg : q * C.sa), wz = (q, p) => (C.ax ? q * C.sa : p * C.sg);
    const al = C.ax ? [0, C.sa] : [C.sa, 0], ac = C.ax ? [C.sg, 0] : [0, C.sg];
    const yawOf = (th) => Math.atan2(-(al[0] * Math.cos(th) + ac[0] * Math.sin(th)), -(al[1] * Math.cos(th) + ac[1] * Math.sin(th)));
    const Gd = (q, p) => R.groundAt(wx(q + 0.01, p + 0.01), wz(q + 0.01, p + 0.01));
    const p0 = C.pA + 0.6;
    let qr = null;
    for (let q = C.qN - 4; q < C.qN + 5; q += 0.25) if (Gd(q - 0.25, p0) - Gd(q + 0.25, p0) > 3) { qr = q; break; }
    if (qr === null) continue;
    used++;
    for (const hold of [true, false]) for (const e of EARLY) for (const a of AIM) {
      const q0 = qr - 4.5, pl = new PA.Player(R.world), th = (a * Math.PI) / 180;
      pl.reset({ x: wx(q0, p0), y: Gd(q0, p0) + 0.05, z: wz(q0, p0), yaw: yawOf(0) });
      pl.vel.x = al[0] * TU.runSpeed; pl.vel.z = al[1] * TU.runSpeed; pl.momentum = 1;
      let t0 = -1, low = 1e9, dead = false;
      H.run(pl, 6, (t, wn, b) => {
        const q = (C.ax ? b.pos.z : b.pos.x) * C.sa;
        if (t0 < 0 && q > qr - 0.3 - e) t0 = t;
        wn.yaw = yawOf(t0 >= 0 ? th : 0); wn.pitch = 0; wn.mx = 0; wn.run = true;
        wn.mz = hold || t0 < 0 ? 1 : 0;
        wn.jump = t0 >= 0 && t - t0 < 0.15;
        low = Math.min(low, b.pos.y);
        if (b.mode === 'dead') { dead = true; return 'stop'; }
        if ((b.onGround && q > C.qF + 0.5) || b.pos.y < C.rim - 3.5) return 'stop';
      });
      const q = (C.ax ? pl.pos.z : pl.pos.x) * C.sa, over = q > C.qF && pl.pos.y > C.rim - 2.5;
      const key = (hold ? 'W held' : 'W let go') + ' | ' + e + ' m early';
      const row = tab[key] || (tab[key] = {});
      row[a] = (row[a] || 0) + (over ? 1 : 0);
      if (!over) falls.push({ fall: +(Gd(qr - 1, p0) - C.floor).toFixed(1), dead });
    }
  }
  console.log(world + ':' + seed + ': ' + used + ' crossings; how many get over, by aim (degrees; minus is toward the wall)');
  console.log('                          ' + AIM.map((a) => String(a).padStart(5)).join(''));
  for (const k in tab) console.log(k.padEnd(26) + AIM.map((a) => String(tab[k][a] || 0).padStart(5)).join(''));
  console.log('of ' + falls.length + ' that fell: the deepest fall ' + Math.max(0, ...falls.map((f) => f.fall)) + ' m, killed ' + falls.filter((f) => f.dead).length);
}
if (require.main === module) { const [world, seed, n] = process.argv.slice(2); jumps(world, +seed || 1, +n || 4); }
