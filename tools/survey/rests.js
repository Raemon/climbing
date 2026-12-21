// rests.js — the places to rest on each cliff of the fastest way, on or near the line climber.js climbs: stances (rock
// the feet stand on, the game's standSpot) and hand rests (a hold where a body hung by both hands, its feet finding a
// hold, gets stamina back: the game's own drain, measured by hanging the body there half a second). Counted by thirds
// of the cliff's height, with a flag: a rest within 0.1 of the height of 1/2 (a cliff under 7 m), or of both 1/3 and
// 2/3 (a taller one). And for each cliff under 5 m, how tall the riser it climbs is elsewhere along its length (the
// drop from 1 m behind its lip to 1.5 m out from its foot, every metre for 15 m either way, where it stays a drop).
//   node tools/survey/rests.js <world> <seed> [...seeds]     (uses climber.js's cached cliffs; seconds a cliff)
'use strict';
const G = require('./gen'), K = require('./climber');
const PA = G.load();
const { run } = require('../../test/harness');
const D = require('../../test/drive');

function restsOf(world, seed) {
  const C = K.cliffsOf(world, seed), T = G.make(world, seed), tiles = new G.Tiles(T), out = [];
  C.cliffs.forEach((c, i) => {
    const W = K.local(T, tiles, c.foot[0], c.foot[2], 22), H = c.top[1] - c.foot[1];
    const r = K.climbOne(W, c, { took: true });
    const line = (r.took || []).map((o) => [o.x, o.y, o.z]).concat(c.line);
    const hs = K.holdsOf(W, c).filter((h) => line.some((p) => Math.hypot(p[0] - h.x, p[2] - h.z) < 1.0 && Math.abs(p[1] - h.y) < 1.5));
    // one spot per 0.25 m of height and 0.5 m across, the best kind there
    const spots = new Map();
    for (const h of hs) {
      const f = (h.y - c.foot[1]) / H;
      if (f < 0.05 || f > 0.97) continue;
      const key = Math.round(h.y * 4) + ',' + Math.round(h.x * 2) + ',' + Math.round(h.z * 2);
      if (spots.has(key) && spots.get(key).kind === 's') continue;
      let kind = null;
      if (h.stand) kind = 's';
      else if (h.cls >= 1) {
        const pl = D.hang(W, h.x, h.y, h.z, h.nx, h.nz);
        if (pl) { let dr = 0; run(pl, 0.5, (t, w) => { w.yaw = Math.atan2(h.nx, h.nz); w.pitch = 0.3; dr = pl.drain; }); if (dr > 0) kind = 'h'; }
      }
      if (kind) spots.set(key, { f, kind });
    }
    const S = [...spots.values()];
    const third = [0, 0, 0], thirdS = [0, 0, 0];
    for (const s of S) { const k = Math.min(2, Math.floor(s.f * 3)); third[k]++; if (s.kind === 's') thirdS[k]++; }
    const near = (q) => S.some((s) => Math.abs(s.f - q) <= 0.1);
    const flag = H < 7 ? near(0.5) : near(1 / 3) && near(2 / 3);
    // the riser elsewhere: for a short cliff, the drop along its length
    let riser = null;
    if (H < 5) {
      const by = {};
      for (const h of K.holdsOf(W, c)) by[h.nx + ',' + h.nz] = (by[h.nx + ',' + h.nz] || 0) + 1;
      const [nx, nz] = Object.keys(by).sort((a, b) => by[b] - by[a])[0].split(',').map(Number), tx = -nz, tz = nx;
      const ground = (x, z) => { const t = W.raycast(x, c.top[1] + 30, z, 0, -60, 0); return t <= 1 ? c.top[1] + 30 - 60 * t : -1e9; };
      const fx = c.foot[0], fz = c.foot[2], drops = [];
      // (the lip: the top of the cliff, straight in from the foot)
      for (let s = -15; s <= 15; s++) {
        const bx = fx + tx * s, bz = fz + tz * s;
        // find the riser along the normal near this point: the biggest rise within 3 m in
        let best = 0;
        const lo = ground(bx + nx * 0.5, bz + nz * 0.5);
        for (let d = 0.5; d <= 4; d += 0.5) best = Math.max(best, ground(bx - nx * d, bz - nz * d) - lo);
        drops.push(Math.round(best * 10) / 10);
      }
      const sorted = drops.slice().sort((a, b) => a - b);
      riser = { here: Math.round(H * 10) / 10, median: sorted[sorted.length >> 1], max: sorted[sorted.length - 1], over5: drops.filter((v) => v >= 5).length + '/' + drops.length };
    }
    out.push({ seed, i, tier: r.tier, height: Math.round(H * 10) / 10, up: r.up, rested: r.rests, third, thirdS, flag, riser, at: [Math.round(c.foot[0]), Math.round(c.foot[2])] });
  });
  return out;
}

if (require.main === module) {
  const [world, ...seeds] = process.argv.slice(2);
  const all = [];
  console.log('seed  #  tier  height  up   rest spots by third, low/mid/high (of them stances)   flag  rested  | under 5 m: the riser here, median and most along 30 m, metres of it 5 m or more');
  for (const sd of seeds) {
    for (const r of restsOf(world, +sd)) {
      all.push(r);
      console.log(String(r.seed).padEnd(6) + String(r.i).padEnd(3) + ('T' + r.tier).padEnd(6) + String(r.height).padStart(6) + '  ' + (r.up ? 'UP  ' : 'FAIL') + '  ' +
        r.third.map((n, k) => n + '(' + r.thirdS[k] + 's)').join(' / ').padEnd(26) + '                       ' + (r.flag ? 'YES ' : 'no  ') + '  ' + (r.rested.join(',') || '-').padEnd(8) +
        (r.riser ? '| ' + r.riser.here + ' m here, ' + r.riser.median + ' median, ' + r.riser.max + ' most, ' + r.riser.over5 + ' m at 5+' : ''));
    }
  }
  const short = all.filter((r) => r.height < 5);
  console.log('\ncliffs ' + all.length + ', rest flag YES ' + all.filter((r) => r.flag).length + '; under 5 m: ' + short.length + ' (of which the riser reaches 5 m or more elsewhere within 15 m: ' + short.filter((r) => r.riser && r.riser.max >= 5).length + ')');
  for (const t of [...new Set(all.map((r) => r.tier))].sort()) {
    const a = all.filter((r) => r.tier === t);
    console.log('  T' + t + ': cliffs ' + a.length + ', flag YES ' + a.filter((r) => r.flag).length + ', spots per cliff low/mid/high ' + [0, 1, 2].map((k) => (a.reduce((q, r) => q + r.third[k], 0) / a.length).toFixed(1)).join('/'));
  }
}
module.exports = { restsOf };
