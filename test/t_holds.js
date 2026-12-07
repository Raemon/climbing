'use strict';
// Nobody placed the holds: can a body climb the rock as it grew? Finds steep faces on the way up, stands at the
// foot of each, and lets a plain greedy climber go: each turn, the free hand takes the highest edge it can reach.
const path = require('path');
const { run, aimAt } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'terrain', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA;
const N = +process.argv[2] || 2, VERBOSE = !!process.env.VERBOSE, TRACE = !!process.env.TRACE;
let tried = 0, gained = 0, topped = 0, fails = 0;

// faces: a spot on a bench a couple of metres short of the riser above it
function faces(R, x0, z0, x1, z1, n) {
  const out = [], T = R.T;
  for (let i = 0; i < 2000 && out.length < n; i++) {
    const f = (i * 0.618) % 1, x = x0 + (x1 - x0) * f + Math.sin(i * 7.1) * 30, z = z0 + (z1 - z0) * f + Math.cos(i * 5.3) * 30;
    const o = T.heightG(x, z), fr = o[4] - Math.floor(o[4]), dAbove = (1 - fr) / o[6];
    if (o[5] < 5 || dAbove < 1.2 || dAbove > 2.5 || T.crevasseAt(x, z).hw > 0) continue;
    const s = Math.hypot(o[1], o[2]) || 1;
    out.push({ x, z, dx: o[1] / s, dz: o[2] / s });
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
    pl.gripMode = 'toggle';
    let best = pl.pos.y, wait = 0, target = null, mover = 0;
    // the highest edge hand h could move to, asking the body itself (looking at each edge in turn)
    const pick = (p, h, above) => {
      W.ledgesNear(p.pos.x, p.pos.z, 2.0, Ls, Math.max(above, p.eye.y - 1.2), p.eye.y + 1.9);
      const keep = { x: p.look.x, y: p.look.y, z: p.look.z };
      let by = above, out = null;
      for (const L of Ls) {
        if (L.y <= by) continue;
        const t = PA.clamp(L.alongZ ? p.pos.z : p.pos.x, L.lo + 0.05, L.hi - 0.05), x = L.alongZ ? L.e : t, z = L.alongZ ? t : L.e;
        const dx = x - p.eye.x, dy = L.y - p.eye.y, dz = z - p.eye.z, dl = Math.hypot(dx, dy, dz);
        if (dl > 2.2) continue;
        p.look.x = dx / dl; p.look.y = dy / dl; p.look.z = dz / dl;
        const g = p.findGrip(h, true, true);
        if (g && Math.abs(g.y - L.y) < 0.05) { by = g.y; out = { x: g.x, y: g.y, z: g.z }; }
      }
      p.look.x = keep.x; p.look.y = keep.y; p.look.z = keep.z;
      return out;
    };
    run(pl, 40, (t, w, p) => {
      if (p.mode === 'dead') return 'stop';
      best = Math.max(best, p.pos.y);
      w.grab[0] = w.grab[1] = false; w.jump = false;
      w.mz = p.mode === 'hang' ? 1 : 0.3;
      if (target) aimAt(p, w, target.x, target.y, target.z);
      if ((wait -= 1 / 120) > 0) return;
      const H = p.hands, g0 = H[0].state === 'grip', g1 = H[1].state === 'grip';
      if (H[0].state === 'reach' || H[1].state === 'reach') return;
      // move the lower hand (or a free one) to the highest edge above the other hand that it can reach
      let i;
      if (!g0 && !g1) i = 0; else if (!g0) i = 0; else if (!g1) i = 1; else i = H[0].hold.y <= H[1].hold.y ? 0 : 1;
      const o = H[1 - i], floor = o.state === 'grip' ? o.hold.y + 0.15 : -1e9;
      target = pick(p, H[i], H[i].state === 'grip' ? Math.max(floor, H[i].hold.y + 0.15) : floor);
      if (!target && H[i].state === 'grip' && o.state !== 'grip') return; // hold on
      if (!target) { if (p.onGround) { w.mz = 1; } wait = 0.3; return; }
      aimAt(p, w, target.x, target.y, target.z);
      if (H[i].state === 'free' && H[i].armed) { wait = 0.2; return; }
      w.grab[i] = true; mover = i; wait = 0.45;
      if (TRACE) console.log(t.toFixed(1), p.mode, p.feet, 'y', (p.pos.y - start).toFixed(2), 'hand', i, 'to', (target.y - start).toFixed(2), 'st', p.stamina.toFixed(2));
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
