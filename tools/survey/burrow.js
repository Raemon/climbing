// burrow.js — a body driven through every crawl of the fastest way with the game's physics: stood at the crawl's
// start facing along it, crouch held and W held; does it come out at the far end?
//   node tools/survey/burrow.js <world> <seed>
'use strict';
const D = require('./drive'), G = require('./gen'), Route = require('./route');
function crawls(world, seed) {
  const { PA, H, T, R } = D.setup(world, seed), res = Route.analyse(T, new G.Tiles(T), {});
  const legs = res.legs.filter((L) => L.kind === 'crawl' && L.metres >= 1.5), rows = [];
  let through = 0;
  for (const L of legs) {
    // (the way's points are the middles of half-metre columns; a crawl a metre wide has its middle line a quarter to
    // one side or the other: both are tried)
    let ok = false, left = 0, line = null;
    for (const q of [0.25, -0.25]) {
      let [x0, y0, z0] = L.from, [x1, y1, z1] = L.to;
      const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      if (alongX) z0 = z1 = L.from[2] + q; else x0 = x1 = L.from[0] + q;
      const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz) || 1, yaw = Math.atan2(-dx / len, -dz / len);
      R.update(x0, z0, Infinity, 24);
      const pl = new PA.Player(R.world);
      pl.reset({ x: x0, y: y0 + 0.05, z: z0, yaw });
      pl.setCrouch(true, 0);
      H.run(pl, 1.5 + len / 1.0, (t, wn, b) => {
        wn.yaw = yaw; wn.pitch = 0; wn.mx = 0; wn.mz = 1; wn.run = false; wn.jump = false; wn.crouch = true;
        if (Math.hypot(b.pos.x - x1, b.pos.z - z1) < 0.6 || b.mode === 'dead') return 'stop';
      });
      left = Math.hypot(pl.pos.x - x1, pl.pos.z - z1);
      if (left < 0.8 && Math.abs(pl.pos.y - y1) < 0.6) { ok = true; line = [x0, z0, dx / len, dz / len, x1, z1]; break; }
    }
    if (ok) through++;
    rows.push({ from: L.from, metres: L.metres, seconds: L.seconds, through: ok, left: +left.toFixed(1), line });
  }
  const zone = res.legs.filter((L) => ['crawl', 'climb', 'catch', 'jump', 'kick'].includes(L.kind));
  return { world, seed, reached: res.reached, seconds: res.seconds, by: res.byKind, crawls: legs.length, through, rows };
}
if (require.main === module) { const [world, seed] = process.argv.slice(2), r = crawls(world, +seed || 1); console.log(JSON.stringify({ seed: r.seed, reached: r.reached, seconds: r.seconds, by: r.by, crawls: r.crawls, through: r.through })); for (const o of r.rows.filter((q) => !q.through).slice(0, 6)) console.log(' not through', JSON.stringify(o)); console.log(' first lines', JSON.stringify(r.rows.slice(0, 3).map((q) => q.line))); }
module.exports = { crawls };
