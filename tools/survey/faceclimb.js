// faceclimb.js — each cliff kept by cliffs.js climbed by test/drive.js's climber (the game's input: look, click, W),
// offered every hold of the face within a metre either side of its line, the highest in reach first, the lower hand
// sent up each time: does a body get up, with how much stamina left, and where does it stop.
//   node tools/survey/faceclimb.js <world> <seed> [cliff]
'use strict';
const path = require('path'), fs = require('fs');
const G = require('./gen'), C = require('./cliffs');
G.load();
const D = require('../../test/drive'), { run, aimAt } = require('../../test/harness');
const [world, seed, one] = process.argv.slice(2);
const list = JSON.parse(fs.readFileSync(path.join(G.ROOT, 'test', 'out', 'survey', 'cliffs-' + world + '-' + seed + '.json'), 'utf8'));
const T = G.make(world, +seed), tiles = new G.Tiles(T);
// hand over hand, at a person's pace: the lower hand to the highest hold in reach above the other (on its own side if
// there is one), pulling up for at most PULL seconds first where none is in reach of the eye, then reaching anyway;
// a hand move no sooner than PACE after the last; over the top at the lip. (test/drive.js climb waits on the pull for
// the eye to come up 1.2 m under the hold, which the lift's cap can stop it doing: it hangs there till it is spent.)
let why = '', rests = [];
const PULL = 0.6, PACE = +process.env.PACE || 0.9;
function climb(W, mv, pl, hs, nx, nz) {
  const top = mv.y1, F = D.frame(mv);
  let lifted = false, target = null, k = 0, t0 = 0, pulled = 0, last = -9, least = 1; why = ''; rests = [];
  run(pl, 150, (t, w, b) => {
    w.mz = 0; w.mx = 0; w.grab = [false, false]; w.jump = false;
    if (b.mode === 'hang') least = Math.min(least, b.stamina);
    // (where it got its strength back: as a share of the cliff's height, how it stood, the least it had before)
    if (b.mode === 'hang' && b.drain > 0.01) { const r = Math.round((Math.min(...b.hands.filter((h) => h.state === 'grip').map((h) => h.hold.y), 1e9) - mv.y0) / (top - mv.y0) * 20) / 20; if (!rests.length || rests[rests.length - 1].r !== r) rests.push({ r, how: b.feet === 'ground' ? 'stood' : 'hands', before: Math.round(b.stamina * 100) / 100 }); }
    if (b.mode === 'dead' || b.mode === 'swim' || (b.mode === 'loco' && b.onGround && b.pos.y > top - 0.3)) return 'stop';
    if (b.mode !== 'hang') return;
    const g = b.hands.filter((h) => h.state === 'grip').map((h) => h.hold);
    if (!g.length) return 'stop';
    const hi = Math.max(...g.map((o) => o.y)), lo = Math.min(...g.map((o) => o.y));
    if (lo >= top - 0.3 || (g.length === 2 && hi >= top - 0.3 && target === null)) { w.mz = 1; w.yaw = F.yaw; w.pitch = -0.3; return; }
    if (target === null) {
      if (t - last < PACE) { w.yaw = F.yaw; w.pitch = 0.4; return; }
      k = b.hands[0].state !== 'grip' ? 0 : b.hands[1].state !== 'grip' ? 1 : b.hands[0].hold.y <= b.hands[1].hold.y ? 0 : 1;
      const side = b.hands[k].side, oh = b.hands[1 - k].state === 'grip' ? b.hands[1 - k].hold : null, other = oh ? oh.y : hi;
      const free = b.hands[k].state !== 'grip', up = hs.filter((q) => q[1] > other + (free ? -0.6 : 0.05) && q[1] < other + 0.86 && !(oh && Math.abs(q[1] - oh.y) < 0.01 && Math.hypot(q[0] - oh.x, q[2] - oh.z) < 0.25));
      const bt = F.t(b.pos.x, b.pos.z), own = up.filter((q) => (F.t(q[0], q[2]) - bt) * side >= -0.05 && Math.abs(F.t(q[0], q[2]) - bt) < 0.95);
      const lip = F.at(mv.s1 - 0.01, 0.2 * side);
      let pick = (own.length ? own : up.filter((q) => Math.abs(F.t(q[0], q[2]) - bt) < 0.95))[0] || null;
      // (none above in reach: a step across, toward the nearest hold above that is out of reach, at the height of the other hand)
      if (!pick) { const far = hs.filter((q) => q[1] > other + 0.05 && q[1] < other + 1.3).sort((a, b) => Math.abs(F.t(a[0], a[2]) - bt) - Math.abs(F.t(b[0], b[2]) - bt))[0]; if (far) { const dir = Math.sign(F.t(far[0], far[2]) - bt); const side = hs.filter((q) => q[1] > other - 0.35 && q[1] <= other + 0.05 && (F.t(q[0], q[2]) - bt) * dir > 0.25 && (F.t(q[0], q[2]) - bt) * dir < 0.95 && !(oh && Math.abs(q[1] - oh.y) < 0.01 && Math.hypot(q[0] - oh.x, q[2] - oh.z) < 0.2)).sort((a, b) => b[1] - a[1]); if (side.length && b.hands[k].side * dir > 0) pick = side[0]; } }
      if (!pick && top > other + 0.05 && top < other + 0.86) pick = [lip[0], top, lip[1]];
      if (!pick) { w.mz = 1; w.yaw = F.yaw; w.pitch = 0.6; pulled += 1 / 120; if (pulled > 3) { const nx2 = hs.filter((q) => q[1] > other + 0.05).map((q) => [q[1] - other, Math.abs(F.t(q[0], q[2]) - bt)]).sort((a, b) => a[0] - b[0])[0]; why = 'no hold in reach: next ' + (nx2 ? nx2[0].toFixed(2) + ' up, ' + nx2[1].toFixed(2) + ' across' : 'none') + ', lip ' + (top - other).toFixed(2); return 'stop'; } return; }
      if (b.eye.y < pick[1] - 1.2 && pulled < PULL) { w.mz = 1; w.yaw = F.yaw; w.pitch = 0.6; pulled += 1 / 120; return; }
      target = pick; t0 = t; pulled = 0; lifted = false;
    }
    aimAt(b, w, target[0], target[1] + 0.02, target[2]);
    // (pulling up only while the eye is far under the hold)
    const low = b.eye.y < target[1] - 1.1;
    w.mz = low ? 1 : 0;
    const h = b.hands[k];
    if (h.state === 'grip' && Math.abs(h.hold.y - target[1]) < 0.03) { target = null; last = t; return; }
    // (a body lifts only with both hands on: pull up first, a second at most, then let the hand go)
    if (h.state === 'grip' && low && (b.lift || 0) < 0.55 && t - t0 < 1) return;
    if (h.state === 'grip' && !lifted) { lifted = true; t0 = t; }
    const dt = t - t0;
    if (h.state === 'grip' && dt < 0.05) w.grab[k] = true;
    else if (h.state === 'free' && !h.armed && dt > 0.1 && (Math.floor(dt / 0.25) % 2 === 0)) w.grab[k] = true;
    if (dt > 1.6) { hs = hs.filter((q) => q !== target); target = null; }
  });
  return least;
}
list.forEach((c, ci) => {
  if (one !== undefined && ci !== +one) return;
  const W = C.local(T, tiles, c.face.x, c.face.z, 14);
  // (the face looks back down the way: from the hold the way first takes toward the foot; a face on the slant is a
  // stair of short faces along the grid, so holds on either of its two are taken)
  let fnx = c.foot.x - c.face.x, fnz = c.foot.z - c.face.z, fl = Math.hypot(fnx, fnz);
  if (fl < 0.05) { fnx = c.face.n[0]; fnz = c.face.n[1]; fl = 1; }
  fnx /= fl; fnz /= fl;
  const all = W.ledgesNear(c.face.x, c.face.z, 4, [], c.foot.y + 0.3, c.top + 0.1).filter((L) => L.hi - L.lo >= 0.06 && L.nx * fnx + L.nz * fnz > 0.3);
  const ptOf = (L) => [L.alongZ ? L.e : (L.lo + L.hi) / 2, L.alongZ ? (L.lo + L.hi) / 2 : L.e];
  const es = all.filter((L) => L.y > c.foot.y + 2 && L.y < c.top - 1).map((L) => { const p = ptOf(L); return p[0] * fnx + p[1] * fnz; }).sort((a, b) => a - b);
  if (!es.length) { console.log('  #' + ci + ' no face'); return; }
  const e0 = es[es.length >> 1], tx = -fnz, tz = fnx, t0 = c.foot.x * tx + c.foot.z * tz, nx = fnx, nz = fnz;
  const holds = [];
  for (const L of all) {
    for (let t = L.lo + 0.05; t <= L.hi - 0.05 + 1e-6; t += 0.25) { const x = L.alongZ ? L.e : t, z = L.alongZ ? t : L.e; if (Math.abs(x * fnx + z * fnz - e0) < 1.2 && Math.abs(x * tx + z * tz - t0) < 1.0) holds.push([x, L.y, z]); }
  }
  holds.sort((a, b) => b[1] - a[1]);
  // the frame of the move: from 2 m out from the face, toward it
  const sF = 2, ox = c.foot.x + fnx * (sF - (c.foot.x - c.face.x) * fnx - (c.foot.z - c.face.z) * fnz), oz = c.foot.z + fnz * (sF - (c.foot.x - c.face.x) * fnx - (c.foot.z - c.face.z) * fnz);
  const mv = { o: [ox, oz], d: [-nx, -nz], y0: c.foot.y, y1: c.top, s1: sF - 0.25, face: sF - 0.05, holds: holds.slice().sort((a, b) => a[1] - b[1]) };
  // getting on: the two lowest holds in reach from the ground (jump for them if none)
  const F = D.frame(mv), pl = D.body(W, F, mv.face - 0.34, 0, mv.y0, 0);
  pl.gripMode = 'toggle';
  const low = holds.filter((q) => q[1] - c.foot.y < 2.3).sort((a, b) => b[1] - a[1]), q0 = low[0] || mv.holds[0], high = !low.length;
  let jumped = -1;
  // (each hold in reach from the foot in turn, highest first, a second and a half each; then the same, jumping for it)
  const tries = low.slice(0, 6), per = 1.5;
  run(pl, Math.max(2.5, tries.length * per * 2), (t, w, b) => {
    const i = Math.floor(t / per), jump = high || i >= tries.length, q = tries.length ? tries[i % tries.length] : q0, tt = t % per;
    aimAt(b, w, q[0], q[1] + 0.02, q[2]); w.grab = [false, false]; w.jump = false; w.mz = tt < 0.6 && !jump ? 1 : 0;
    if (b.mode === 'hang' && b.hands[0].state === 'grip' && b.hands[1].state === 'grip') return 'stop';
    if (jump) { if (tt > 0.2 && tt < 0.5) w.jump = true; if (tt > 0.3) { const k = Math.floor(tt / 0.12) % 2; w.grab = [b.hands[0].state !== 'grip' && k === 0, b.hands[1].state !== 'grip' && k === 1]; } return; }
    { const k = Math.floor(tt / 0.3) % 2, on = tt % 0.3 < 0.05 && tt > 0.6; w.grab = [on && k === 0 && b.hands[0].state !== 'grip', on && k === 1 && b.hands[1].state !== 'grip']; return; }
    if (b.mode === 'hang' && b.hands[0].state === 'grip' && b.hands[1].state === 'grip') return 'stop';
    if (high) { if (t > 0.2 && jumped < 0) jumped = t; if (jumped >= 0 && t - jumped < 0.3) w.jump = true; if (jumped >= 0 && t - jumped > 0.1) { const k = Math.floor((t - jumped) / 0.12) % 2; w.grab = [b.hands[0].state !== 'grip' && k === 0, b.hands[1].state !== 'grip' && k === 1]; } }
    else { const k = Math.floor(t / 0.3) % 2, on = t % 0.3 < 0.05 && t > 0.2; w.grab = [on && k === 0 && b.hands[0].state !== 'grip', on && k === 1 && b.hands[1].state !== 'grip']; }
  });
  let least = 1;
  if (pl.mode === 'hang') {
    // (D.climb takes the first hold in its list that is in reach: give it the highest first)
    least = climb(W, mv, pl, holds, nx, nz);
  }
  const hi = Math.max(pl.pos.y, ...pl.hands.filter((h) => h.state === 'grip').map((h) => h.hold.y)) - c.foot.y;
  const ok = pl.onGround && pl.mode === 'loco' && pl.pos.y > c.top - 0.3;
  console.log('  #' + ci + ' foot ' + c.foot.y.toFixed(1) + ' high ' + (c.top - c.foot.y).toFixed(1) + ' holds ' + holds.length + ' lowest ' + (low.length ? (low[low.length - 1][1] - c.foot.y).toFixed(2) : 'none<2.3') + ': ' + (ok ? 'UP' : pl.mode + ' at ' + hi.toFixed(2)) + ' least ' + least.toFixed(2) + ' end ' + pl.stamina.toFixed(2) + ' in ' + pl.time.toFixed(0) + ' s  rests ' + (rests.filter((q) => q.r > 0.05 && q.r < 0.98).map((q) => q.r + q.how[0]).join(',') || '-') + '  ' + c.stretch + (ok ? '' : '  ' + why));
});
