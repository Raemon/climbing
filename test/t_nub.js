'use strict';
// Nubs on the rock as it grew: a body dropped down the face slides past one, a body standing under one can take it
// with a click, and a body hanging from one can go on up from it.
const path = require('path');
const { PA, run, aimAt } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'terrain', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const T = PA.TUNE;
let fails = 0;
const fail = (...a) => { fails++; console.log('  FAIL', ...a); };

// the mountain around the start and on the way up from it
const R = new PA.Region(1013), W = R.world, st = R.T.start, sm = R.T.summit;
R.begin(true);
R.update(st.x + (sm.x - st.x) * 0.2, st.z + (sm.z - st.z) * 0.2, Infinity);

// nubs over open ground: where a body can stand against the face under one, its top 1.3 to 2.2 m up
const spots = [];
for (const b of W.boxes) {
  if (b.dead || b.kind !== 'nub' || !b.ledges || !b.ledges.length) continue;
  const back = 15 & ~b.sides, nx = back & 1 ? -1 : back & 2 ? 1 : 0, nz = back & 4 ? -1 : back & 8 ? 1 : 0;
  const face = nx > 0 ? b.x0 : nx < 0 ? b.x1 : nz > 0 ? b.z0 : b.z1;
  const t = nx ? (b.z0 + b.z1) / 2 : (b.x0 + b.x1) / 2;
  // the body touching the face, square under the nub (which it overlaps, since a nub is thinner than a body)
  const off = T.halfW + 0.01, x = nx ? face + nx * off : t, z = nx ? t : face + nz * off;
  const g = R.groundAt(x, z);
  if (g < 1 || b.y1 - g < 1.3 || b.y1 - g > 2.2) continue;
  if (W.blocked(x - T.halfW, g + 0.02, z - T.halfW, x + T.halfW, b.y1 + 0.3 + T.standH, z + T.halfW)) continue;
  spots.push({ b, nx, nz, x, z, g, t });
}
console.log('nubs', W.boxes.filter((b) => !b.dead && b.kind === 'nub').length, 'with open ground under them', spots.length);
if (spots.length < 12) fail('too few nubs over open ground', spots.length);
const use = spots.filter((_, i) => i % Math.max(1, Math.floor(spots.length / 24)) === 0).slice(0, 24);

let slid = 0, sideTook = 0, took = 0, went = 0, best = 0, onNubs = 0;
for (const S of use) {
  const { b, nx, nz } = S, yaw = Math.atan2(nx, nz), hold = { x: nx ? (nx > 0 ? b.x1 : b.x0) : S.t, y: b.y1, z: nz ? (nz > 0 ? b.z1 : b.z0) : S.t };

  // (a) let go of nothing, from just over the nub: the body slides past it to the ground
  {
    const pl = new PA.Player(W);
    pl.reset({ x: S.x, y: b.y1 + 0.3, z: S.z, yaw });
    let low = 1e9;
    run(pl, 1.2, (t, w, p) => { w.yaw = yaw; if (p.onGround) low = Math.min(low, p.pos.y); });
    if (low < b.y0 - 0.05 && Math.abs(pl.pos.y - S.g) < 0.6) slid++;
    else fail('a body came to rest on a nub', b.x0.toFixed(2), b.y1.toFixed(2), b.z0.toFixed(2), 'at', pl.pos.y.toFixed(2), pl.mode);
  }

  // (a2) stand under it and click at one side of it: the hand takes it, and the body still faces the face (it cannot
  // turn to hang square off the side, with the face it stands from right there)
  {
    const L = b.ledges.find((l) => l.nx * nx + l.nz * nz === 0);
    if (L) {
      const m = (L.lo + L.hi) / 2, pl = new PA.Player(W);
      pl.gripMode = 'toggle';
      pl.reset({ x: S.x + nx * 0.05, y: S.g + 0.02, z: S.z + nz * 0.05, yaw });
      run(pl, 0.3, (t, w) => { w.yaw = yaw; });
      run(pl, 0.8, (t, w, p) => { aimAt(p, w, L.alongZ ? L.e : m, L.y, L.alongZ ? m : L.e); w.grab[0] = t < 0.06; });
      const h = pl.hands[0];
      if (h.state === 'grip' && h.hold.L.box === b) {
        sideTook++;
        // (unless the nub stands at an outside corner of the face, where its side has room for a chest: an arete)
        const arete = pl.roomBelow(L.alongZ ? L.e : m, L.y, L.alongZ ? m : L.e, L.nx, L.nz);
        if (!arete && Math.abs(PA.angDiff(pl.bodyYaw, yaw)) > 0.5) fail('a body turned side on to the face to hang off the side of a nub', h.hold.nx, h.hold.nz, nx, nz, b.x0.toFixed(2), b.y1.toFixed(2), b.z0.toFixed(2));
      }
    }
  }

  // (b) stand under it and click at it
  const pl = new PA.Player(W);
  pl.gripMode = 'toggle';
  pl.reset({ x: S.x + nx * 0.05, y: S.g + 0.02, z: S.z + nz * 0.05, yaw });
  run(pl, 0.3, (t, w) => { w.yaw = yaw; });
  run(pl, 0.8, (t, w, p) => { aimAt(p, w, hold.x, hold.y, hold.z); w.grab[0] = t < 0.06; });
  const h0 = pl.hands[0];
  if (h0.state !== 'grip' || h0.hold.L.box !== b) continue;
  took++;

  // (c) and on up: the free or lower hand to the highest edge it can reach above the other, a few times over
  const start = pl.pos.y, Ls = [];
  let moves = 0, wait = 0, target = null, top = 0;
  const pick = (p, h, above) => {
    W.ledgesNear(p.pos.x, p.pos.z, 2.0, Ls, above, p.eye.y + 1.9);
    const keep = { x: p.look.x, y: p.look.y, z: p.look.z };
    let by = above, out = null;
    for (const L of Ls) {
      if (L.y <= by) continue;
      const t = PA.clamp(L.alongZ ? p.pos.z : p.pos.x, L.lo + 0.03, L.hi - 0.03), x = L.alongZ ? L.e : t, z = L.alongZ ? t : L.e;
      const dx = x - p.eye.x, dy = L.y - p.eye.y, dz = z - p.eye.z, dl = Math.hypot(dx, dy, dz);
      if (dl > 2.2) continue;
      p.look.x = dx / dl; p.look.y = dy / dl; p.look.z = dz / dl;
      const g = p.findGrip(h, true, true);
      if (g && Math.abs(g.y - L.y) < 0.05) { by = g.y; out = { x: g.x, y: g.y, z: g.z, nub: g.L.box.kind === 'nub' }; }
    }
    p.look.x = keep.x; p.look.y = keep.y; p.look.z = keep.z;
    return out;
  };
  run(pl, 8, (t, w, p) => {
    if (p.mode === 'dead') return 'stop';
    w.grab[0] = w.grab[1] = false;
    w.mz = p.mode === 'hang' ? 1 : 0;
    if (target) aimAt(p, w, target.x, target.y, target.z);
    if ((wait -= 1 / 120) > 0) return;
    const H = p.hands;
    if (H[0].state === 'reach' || H[1].state === 'reach') return;
    if (target && H[target.i].state === 'grip' && Math.abs(H[target.i].hold.y - target.y) < 0.05) { moves++; if (target.nub) onNubs++; top = Math.max(top, target.y - b.y1); }
    if (moves >= 4) return 'stop';
    const g0 = H[0].state === 'grip', g1 = H[1].state === 'grip';
    if (!g0 && !g1) return 'stop';
    const i = !g0 ? 0 : !g1 ? 1 : H[0].hold.y <= H[1].hold.y ? 0 : 1, o = H[1 - i];
    // (a free hand may match or go a little below the other; a hand that moves goes up)
    const above = H[i].state === 'grip' ? Math.max(o.hold.y, H[i].hold.y) + 0.1 : o.hold.y - 0.35;
    target = pick(p, H[i], above);
    if (!target) return 'stop';
    target.i = i;
    aimAt(p, w, target.x, target.y, target.z);
    w.grab[i] = true; wait = 0.5;
  });
  if (moves >= 3 && top > 0.5) went++;
  best = Math.max(best, top);
  if (process.env.VERBOSE) console.log('nub at', b.x0.toFixed(1), b.y1.toFixed(2), b.z0.toFixed(1), 'moves', moves, 'up', top.toFixed(2), 'body', (pl.pos.y - start).toFixed(2), pl.mode);
}
console.log('tried', use.length, '| slid past', slid, '| taken from the ground', took, '(from one side', sideTook + ')', '| went on up from', went, '(highest', best.toFixed(2), 'm, moves onto other nubs', onNubs + ')');
if (took < use.length * 0.6) fail('a body standing under a nub could not take it', took, '/', use.length);
if (went < 3) fail('too few nubs lead on up the face', went);
console.log('fails', fails);
process.exit(fails ? 1 : 0);
