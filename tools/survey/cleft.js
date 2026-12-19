// cleft.js — bodies driven over the pits of a cleft with the game's physics: running on with W held, a jump at the
// edge, and (the wrong move) a jump with W let go.
//   node tools/survey/cleft.js <world> <seed> [how many pits]
'use strict';
const D = require('./drive');
function pits(world, seed, n) {
  const { PA, H, T, R, TU } = D.setup(world, seed), P = T.cleftPits().slice(0, n || 99), tally = {}, rows = [];
  for (const p of P) {
    R.update(p.from[0], p.from[1], Infinity, 24);
    const yaw = Math.atan2(-p.dir[0], -p.dir[1]), row = { at: p.from.map((v) => Math.round(v)), len: p.len, deep: p.deep };
    for (const [name, off, jump, hold, how] of [['run on', 0, false, true], ['run on by the left wall', -0.3, false, true], ['jump at the edge', 0, true, true], ['jump 1 m early', 0, 1, true], ['stop at the lip, then run and jump', 0, true, true, 'stop'], ['W held, no Shift', 0, false, true, 'walk'], ['jump, W let go', 0, true, false]]) {
      const B = p.line || p.from, pl = new PA.Player(R.world), x0 = B[0] - p.dir[0] * 5 + (p.line ? 0 : p.dir[1] * off), z0 = B[1] - p.dir[1] * 5 - (p.line ? 0 : p.dir[0] * off);
      pl.reset({ x: x0, y: R.groundAt(x0, z0) + 0.05, z: z0, yaw });
      if (how !== 'walk') { pl.vel.x = p.dir[0] * TU.runSpeed; pl.vel.z = p.dir[1] * TU.runSpeed; pl.momentum = 1; }
      let t0 = -1, halt = -1; const ev = [];
      const along = (b) => (b.pos.x - p.from[0]) * p.dir[0] + (b.pos.z - p.from[1]) * p.dir[1];
      const res = H.run(pl, 8, (t, wn, b) => {
        const q = along(b);
        if (t0 < 0 && jump && q > -0.3 - (jump === 1 ? 1 : 0)) t0 = t;
        wn.yaw = yaw; wn.pitch = 0; wn.mx = 0; wn.run = how !== 'walk'; wn.mz = hold || t0 < 0 ? 1 : 0; wn.jump = t0 >= 0 && t - t0 < 0.15;
        // (stop: come to a stand 1.5 m short of the lip, wait half a second, then run and jump at the lip)
        if (how === 'stop') { if (halt < 0 && q > -1.5) halt = t; if (halt >= 0 && t - halt < 0.9) { wn.mz = 0; wn.jump = false; t0 = -1; } }
        if (b.mode === 'dead' || (b.onGround && q > p.len + 0.5) || b.pos.y < p.y - 2) return 'stop';
      });
      for (const e of res.events) if (e.type !== 'step') ev.push(e.type);
      const over = along(pl) > p.len && pl.pos.y > p.y - 1.5 && pl.mode !== 'dead';
      row[name] = (over ? 'over' : pl.mode === 'dead' ? 'DEAD' : 'FELL') + ' ' + [...new Set(ev)].join(',');
      if (pl.mode === 'dead') tally.deaths = (tally.deaths || 0) + 1;
      const c = tally[name] || (tally[name] = [0, 0]); c[over ? 0 : 1]++;
    }
    rows.push(row);
  }
  return { world, seed, pits: T.cleftPits().length, tally, rows };
}
if (require.main === module) { const [world, seed, n] = process.argv.slice(2); const r = pits(world, +seed || 1, +n || 0); console.log(JSON.stringify(r.tally)); for (const o of r.rows.slice(0, 6)) console.log(JSON.stringify(o)); console.log(r.pits + ' pits'); }
module.exports = { pits };
