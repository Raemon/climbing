// burrow_run.js — a body driven up through whole burrows with the game's physics, crawls and climbs both: in at the
// mouth crouched with W held; in each pot it stands, turns to the ledge and jumps with W held until it is up; then
// crouches and crawls on. Does it come out on the bench above?
//   node tools/survey/burrow_run.js <world> <seed> [how many]
'use strict';
const D = require('./drive');
function run(world, seed, n) {
  const { PA, H, T, R } = D.setup(world, seed), Ru = T.ruins, rt = T.route(), seen = new Set(), list = [];
  for (let i = 0; i + 1 < rt.length; i++) { const [ax, az] = rt[i], [bx, bz] = rt[i + 1], L = Math.hypot(bx - ax, bz - az); for (let d = 0; d <= L; d += 20) for (const q of Ru.inRect(ax + ((bx - ax) * d) / L - 40, az + ((bz - az) * d) / L - 40, ax + ((bx - ax) * d) / L + 40, az + ((bz - az) * d) / L + 40)) if (q.course && q.course.kind === 'burrow' && !seen.has(q.course)) { seen.add(q.course); list.push(q); } }
  list.sort((p, q) => Ru.offRoute(p.course.x, p.course.z) - Ru.offRoute(q.course.x, q.course.z));
  const rows = [];
  for (const q of list.slice(0, n || 12)) {
    const C = q.course, a = C.a, b = [-a[1], a[0]], B = q.box, S = (x, z) => (x - C.ox) * a[0] + (z - C.oz) * a[1];
    R.update((B.x0 + B.x1) / 2, (B.z0 + B.z1) / 2, Infinity, Math.hypot(B.x1 - B.x0, B.z1 - B.z0) / 2 + 6);
    const yawF = Math.atan2(-a[0], -a[1]), yawB = Math.atan2(a[0], a[1]), s0 = C.sF - 2.5, pl = new PA.Player(R.world);
    pl.reset({ x: C.ox + a[0] * s0, y: C.hb + 0.05, z: C.oz + a[1] * s0, yaw: yawF });
    let top = C.hb, jt = 0;
    const res = H.run(pl, 14 * C.k + 6, (t, wn, p) => {
      const s = S(p.pos.x, p.pos.z), lvl = p.pos.y > C.wt - 0.35 ? C.k : Math.max(0, C.ys.filter((v) => v <= p.pos.y + 0.35).length - 1), fwd = (lvl % 2 === 0) !== !!C.flip, entering = lvl === 0 && C.flip;
      top = Math.max(top, p.pos.y);
      if (p.mode === 'dead' || (lvl >= C.k && p.onGround)) return 'stop';
      const inPot = entering ? s > C.b0 + 0.3 : fwd ? s > C.a0 + 0.35 : s < C.b1 - 0.35;
      wn.pitch = 0; wn.mx = 0; wn.mz = 1; wn.run = false;
      if (inPot) { wn.yaw = fwd ? yawB : yawF; wn.crouch = false; wn.jump = p.onGround && t - jt > 0.5; if (wn.jump) jt = t; }
      else { wn.yaw = entering || fwd ? yawF : yawB; wn.crouch = true; wn.jump = false; }
    });
    const out = pl.pos.y > C.wt - 0.4 && pl.mode !== 'dead';
    rows.push({ chimney: !!C.chimney, at: [Math.round(C.x), Math.round(C.z)], off: Math.round(Ru.offRoute(C.x, C.z)), high: +(C.wt - C.hb).toFixed(1), levels: C.k, out, reached: +(top - C.hb).toFixed(1), ev: [...new Set(res.events.map((e) => e.type).filter((e) => e !== 'step'))].join(',') });
  }
  const plain = rows.filter((r) => !r.chimney); return { world, seed, burrows: list.length, tried: plain.length, out: plain.filter((r) => r.out).length, chimneys: rows.length - plain.length, rows };
}
if (require.main === module) { const [world, seed, n] = process.argv.slice(2), r = run(world, +seed || 1, +n || 0); console.log(JSON.stringify({ seed: r.seed, burrows: r.burrows, tried: r.tried, out: r.out, chimneysNotDriven: r.chimneys })); for (const o of r.rows.slice(0, 8)) console.log(' ', JSON.stringify(o)); }
module.exports = { run };
