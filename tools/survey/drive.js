// drive.js — a body driven over what a world lays in the way, with the game's own physics and no page: does the move
// a place is made for get a body over it, and does the wrong move fail?
//   node tools/survey/drive.js crossings <world> <seed> [how many]
'use strict';
const path = require('path'), G = require('./gen');
function setup(world, seed) {
  const PA = G.load();
  for (const f of ['region']) require(path.join(G.ROOT, 'src', f + '.js'));
  const H = require(path.join(G.ROOT, 'test', 'harness.js')), T = G.make(world, seed), R = new PA.Region(seed, 'fells', { T });
  return { PA, H, T, R, TU: PA.TUNE };
}
// the crossings nearest the way up: a run along the wall (and for two walls, a leap to the second), and a jump alone
function crossings(world, seed, n) {
  const { PA, H, T, R, TU } = setup(world, seed), W = T.wayOver(), S = T.summit, X = T.crossingsIn(S.x - 700, S.z - 700, S.x + 700, S.z + 700);
  const offWay = (C) => Math.min(...W.map((P) => Math.hypot(C.x - P.x, C.z - P.z)), 1e9), out = { world, seed, fissuresOnWay: W.length, crossings: X.length, tried: [] };
  for (const C of [...X].sort((a, b) => offWay(a) - offWay(b)).slice(0, n || 4)) {
    R.update(C.x, C.z, Infinity, 24);
    const wx = (q, p) => (C.ax ? p * C.sg : q * C.sa), wz = (q, p) => (C.ax ? q * C.sa : p * C.sg);
    const al = C.ax ? [0, C.sa] : [C.sa, 0], ac = C.ax ? [C.sg, 0] : [0, C.sg];
    const yawOf = (th) => Math.atan2(-(al[0] * Math.cos(th) + ac[0] * Math.sin(th)), -(al[1] * Math.cos(th) + ac[1] * Math.sin(th)));
    const Gd = (q, p) => R.groundAt(wx(q + 0.01, p + 0.01), wz(q + 0.01, p + 0.01));
    // run up along the line p; press: jump at the edge or not; j1, th: a second jump at j1 turned th toward the other wall
    const go = (p, press, j1, th) => {
      let qr = null;
      for (let q = C.qN - 4; q < C.qN + 5; q += 0.25) if (Gd(q - 0.25, p) - Gd(q + 0.25, p) > 3) { qr = q; break; }
      if (qr === null) return null;
      let back = 0.5;
      while (back < 5 && Gd(qr - back - 0.5, p) > C.rim - 2.5) back += 0.5;
      const q0 = qr - back, pl = new PA.Player(R.world);
      pl.reset({ x: wx(q0, p), y: Gd(q0, p) + 0.05, z: wz(q0, p), yaw: yawOf(0) });
      pl.vel.x = al[0] * TU.runSpeed; pl.vel.z = al[1] * TU.runSpeed; pl.momentum = 1;
      let a0 = -1, a1 = -1, runs = 0, turned = false, low = 1e9;
      const res = H.run(pl, 5, (t, wn, b) => {
        const q = (C.ax ? b.pos.z : b.pos.x) * C.sa;
        for (const e of b.events) if (e.type === 'wallrunStart') runs++;
        if (j1 !== null && q > j1 && runs < 2) turned = true;
        if (runs >= 2) turned = false;
        wn.yaw = yawOf(turned ? th : 0); wn.pitch = 0; wn.mz = 1; wn.mx = 0; wn.run = true; wn.jump = false;
        if (a0 < 0 && q > qr - 0.3) a0 = t;
        if (press && a0 >= 0 && t - a0 < 0.15) wn.jump = true;
        if (j1 !== null) { if (a1 < 0 && q > j1) a1 = t; if (a1 >= 0 && t - a1 < 0.12) wn.jump = true; }
        if (q > qr && q < C.qF) low = Math.min(low, b.pos.y - C.rim);
        if ((b.onGround && q > C.qF + 0.5) || b.pos.y < C.rim - 3.5 || b.mode === 'dead') return 'stop';
      });
      const q = (C.ax ? pl.pos.z : pl.pos.x) * C.sa;
      return { over: q > C.qF && pl.pos.y > C.rim - 2.5, low: +low.toFixed(2), ev: res.events.map((e) => e.type).filter((e) => e !== 'step').join(',') };
    };
    const one = { at: [C.x, C.z], way: !!C.way, off: Math.round(offWay(C)), gap: +(C.qF - C.qN).toFixed(1), rim: C.rim, land: C.land, floor: C.floor, runs: {} };
    // (each crossing by its own kind: a world may have one wall on one tier and two on another)
    if (C.single) {
      one.runs['run on, hugging the wall'] = go(C.pA + 0.45, false, null, 0);
      one.runs['run on, a stride out'] = go(C.pA + 1.0, false, null, 0);
      one.runs['run and jump at the edge, by the wall'] = go(C.pA + 0.45, true, null, 0);
      one.runs['jump alone, away from the wall'] = go(C.pA + 2.9, true, null, 0);
    } else {
      one.runs['run, leap to the second wall'] = go(C.pA + 0.55, true, C.qN + 3, 0.7);
      one.runs['run along the first alone'] = go(C.pA + 0.55, true, null, 0);
      one.runs['jump alone'] = go(C.pA + 2.9, true, null, 0);
    }
    out.tried.push(one);
  }
  return out;
}
if (require.main === module) {
  const [cmd, world, seed, n] = process.argv.slice(2);
  if (cmd === 'crossings') { const r = crossings(world, +seed || 1, +n || 4); console.log(JSON.stringify(r, null, 1).replace(/\n\s+("(over|low|ev)")/g, ' $1').replace(/\{\n\s+"over"/g, '{ "over"')); }
}
module.exports = { setup, crossings };
