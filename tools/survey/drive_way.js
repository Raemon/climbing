// drive_way.js — a body driven, with the game's own physics, over EVERY one-wall crossing the fastest way goes over
// (route.js says where: its wall-run legs), five ways each: running on with W held and no jump; a jump at the
// shelf's end; a jump a metre and a half early; stopping at the lip and jumping from a stand; W held without Shift. One crossing a body cannot get over undoes a world.
//   node tools/survey/drive_way.js <world> <seed> [route.json]     (route.json: what route.js --json printed; made if not given)
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { setup } = require('./drive');
function driveWay(world, seed, file) {
  const route = JSON.parse(file ? fs.readFileSync(file, 'utf8') : execFileSync('node', [path.join(__dirname, 'route.js'), world, String(seed), path.join(require('os').tmpdir(), 'drive_way.png'), '--json'], { maxBuffer: 1 << 28 }));
  const { PA, H, T, R, TU } = setup(world, seed), S = T.summit, X = T.crossingsIn(S.x - 1200, S.z - 1200, S.x + 1200, S.z + 1200).filter((C) => C.single);
  // the crossing each wall-run leg is on: the nearest to the leg's middle, within a crossing's length of it
  const on = new Map();
  for (const l of route.legs) {
    if (l.kind !== 'wallrun') continue;
    const mx = (l.from[0] + l.to[0]) / 2, mz = (l.from[2] + l.to[2]) / 2;
    let best = null, bd = 14;
    for (const C of X) { const d = Math.hypot(C.x - mx, C.z - mz); if (d < bd) { bd = d; best = C; } }
    if (best) { if (!on.has(best)) on.set(best, l.at); } else on.set({ none: true, x: mx, z: mz }, l.at);
  }
  const out = { world, seed, wallruns: route.legs.filter((l) => l.kind === 'wallrun').length, crossings: 0, noCrossing: 0, ways: { 'run on': 0, 'jump at the end': 0, 'jump early': 0, 'stop at the lip, then jump from a stand': 0, 'W held without Shift': 0 }, jumpAwayFalls: 0, jumpAwayOver: [], failed: [] };
  for (const [C, at] of on) {
    if (C.none) { out.noCrossing++; continue; }
    out.crossings++;
    R.update(C.x, C.z, Infinity, 24);
    const wx = (q, p) => (C.ax ? p * C.sg : q * C.sa), wz = (q, p) => (C.ax ? q * C.sa : p * C.sg), al = C.ax ? [0, C.sa] : [C.sa, 0];
    const yaw = Math.atan2(-al[0], -al[1]), Gd = (q, p) => R.groundAt(wx(q + 0.01, p + 0.01), wz(q + 0.01, p + 0.01));
    // run up along the line p beside the wall; jump: null, or how far before the shelf's end the jump is pressed
    // mode 'stand': run to the lip, stop half a second, then run and jump from a stand; 'walk': W held without Shift all the way
    const ac = C.ax ? [C.sg, 0] : [0, C.sg], th = 0.4, yawAway = Math.atan2(-(al[0] * Math.cos(th) + ac[0] * Math.sin(th)), -(al[1] * Math.cos(th) + ac[1] * Math.sin(th)));
    const go = (p, jump, mode) => {
      let qr = null;
      for (let q = C.qN - 4; q < C.qN + 5; q += 0.25) if (Gd(q - 0.25, p) - Gd(q + 0.25, p) > 3) { qr = q; break; }
      if (qr === null) return { over: false, why: 'no edge found' };
      let back = 0.5;
      while (back < 5 && Gd(qr - back - 0.5, p) > C.rim - 2.5) back += 0.5;
      const q0 = qr - back, pl = new PA.Player(R.world);
      pl.reset({ x: wx(q0, p), y: Gd(q0, p) + 0.05, z: wz(q0, p), yaw });
      const v0 = mode === 'walk' ? TU.walkSpeed : TU.runSpeed;
      pl.vel.x = al[0] * v0; pl.vel.z = al[1] * v0; pl.momentum = mode === 'walk' ? 0 : 1;
      let a0 = -1, s0 = -1, low = 1e9;
      const res = H.run(pl, 7, (t, wn, b) => {
        const q = (C.ax ? b.pos.z : b.pos.x) * C.sa;
        // ('away': from a stride before the shelf's end the body turns away from the wall and jumps: a plain jump, no wall-run)
        wn.yaw = mode === 'away' && q > qr - 1.3 ? yawAway : yaw; wn.pitch = 0; wn.mz = 1; wn.mx = 0; wn.run = mode !== 'walk'; wn.jump = false;
        low = Math.min(low, b.pos.y);
        if (mode === 'stand') {
          if (s0 < 0 && q > qr - 0.7) s0 = t;
          if (s0 >= 0 && t - s0 < 0.5) { wn.mz = 0; return; }
          if (s0 >= 0 && a0 < 0) a0 = t;
        }
        if (jump !== null && a0 < 0 && q > qr - 0.3 - jump) a0 = t;
        if (a0 >= 0 && t - a0 < 0.15) wn.jump = true;
        if ((b.onGround && q > C.qF + 0.5) || b.pos.y < C.rim - 3.5 || b.mode === 'dead') return 'stop';
      });
      const q = (C.ax ? pl.pos.z : pl.pos.x) * C.sa;
      return { over: q > C.qF && pl.pos.y > C.rim - 2.5, fall: +(C.shelf - low).toFixed(1), ev: res.events.map((e) => e.type).filter((e) => e !== 'step').join(',') };
    };
    const runs = { 'run on': go(C.pA + 0.45, null), 'jump at the end': go(C.pA + 0.45, 0), 'jump early': go(C.pA + 0.45, 1.5), 'stop at the lip, then jump from a stand': go(C.pA + 0.45, null, 'stand'), 'W held without Shift': go(C.pA + 0.45, null, 'walk') }, away = go(C.pA + 0.45, 0, 'away');
    if (away && !away.over) out.jumpAwayFalls++; else out.jumpAwayOver.push({ at: [C.x, C.z], second: Math.round(at), ev: away && away.ev });
    for (const k in runs) { if (runs[k].over) out.ways[k]++; else out.failed.push({ way: k, at: [C.x, C.z], second: Math.round(at), gap: +(C.qF - C.qN).toFixed(1), rim: C.rim, land: C.land, floor: C.floor, fall: runs[k].fall, ev: runs[k].ev || runs[k].why }); }
  }
  return out;
}
if (require.main === module) { const [world, seed, file] = process.argv.slice(2); console.log(JSON.stringify(driveWay(world, +seed || 1, file))); }
module.exports = { driveWay };
