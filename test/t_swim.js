'use strict';
// The Haar's sea: a body that falls in swims, cold builds in the water and kills at twelve seconds, ebbs out of it,
// and there is a ladder out a few strokes from anywhere along the Long Line. Checks, on the Haar:
//   float:   dropped into the sea, a body floats with its head at the surface, and lives;
//   cold:    it dies of the cold twelve seconds after it went in, not before;
//   ebb:     out of the water the cold ebbs a little at a time, so in and out again soon after still kills;
//   falls:   a fall into the sea from under fourteen metres is a swim, from over it, death;
//   ladders: from the water off every zone of the sea, a body swims to a fender ladder, climbs it and gets on top;
//   lunge:   Space in the water reaches for a hold just out of reach, and does nothing with none there;
//   keep:    a climber put away (snapshot) and taken up again on the rock grown afresh goes on exactly as it was.
// And the Fells: no sea to swim, the water still the abyss.
// usage: node test/t_swim.js [seeds]    VERBOSE=1 for every run
const path = require('path');
const { run, aimAt } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', 'zones_sea', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, TU = PA.TUNE;
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : [1013];
const VERBOSE = !!process.env.VERBOSE;
let fails = 0;
const fail = (m) => { console.log('FAIL: ' + m); fails++; };
const check = (ok, m, got) => { if (!ok) fail(m + (got ? ' ' + JSON.stringify(got) : '')); else if (VERBOSE) console.log('  ok', m); };

// the sea's fender ladders in the shore frame, as climbOut takes them: { e: { top, kind }, L: { axis, a, dir, c } },
// from the exits put in front of each move's landing (the sea toward its take-off) and take-off (the sea ahead)
function seaLadders(H) {
  const F = H.F, out = [], S = H.sea.finish();
  for (const res of S.all()) for (const x of res.inst.exits) {
    const f = x.face;
    if (!f) continue;
    const along = Math.abs(f.nx * F.a[0] + f.nz * F.a[1]) > 0.5, ax = along ? F.a : F.b, dir = Math.sign(f.nx * ax[0] + f.nz * ax[1]);
    out.push({ e: { top: f.top, kind: res.spec.place }, L: along ? { axis: 's', a: F.s(f.x, f.z), dir, c: F.t(f.x, f.z) } : { axis: 't', a: F.t(f.x, f.z), dir, c: F.s(f.x, f.z) } });
  }
  return out;
}
const lat = (F, L, off) => (L.axis === 's' ? F.at(L.a + L.dir * off, L.c) : F.at(L.c, L.a + L.dir * off));

// a body dropped from y at (x, z), left to itself (or driven by ctrl)
const drop = (W, x, z, y, secs, ctrl) => {
  const pl = new PA.Player(W);
  pl.reset({ x, y, z, yaw: 0 });
  let inAt = -1;
  const res = run(pl, secs, (t, w, b) => { if (inAt < 0 && b.mode === 'swim') inAt = b.time; return ctrl ? ctrl(t, w, b) : undefined; });
  return { pl, res, inAt };
};

// swim from out at sea to a ladder, take the lowest rung in reach, climb hand over hand and pull over onto the top
function climbOut(W, F, e, L, out, wait) {
  const [x, z] = L.axis === 's' ? F.at(L.a + L.dir * out, L.c) : F.at(L.c, L.a + L.dir * out);
  const [rx, rz] = L.axis === 's' ? F.at(L.a + L.dir * 0.07, L.c) : F.at(L.c, L.a + L.dir * 0.07);
  const rungs = [];
  for (let y = e.top - 0.7; y >= -0.45; y -= 0.7) rungs.unshift(y);
  rungs.push(e.top);
  const pl = new PA.Player(W);
  pl.reset({ x, y: 0.5, z, yaw: Math.atan2(-(rx - x), -(rz - z)) });
  let target = null, side = 0, rel = 0, colder = 0, hung = -1, least = 1;
  const res = run(pl, Math.max(40, 12 + 5 * e.top + (wait || 0)), (t, w, b) => {
    w.mz = 0; w.mx = 0;
    if (b.mode === 'dead') return 'stop';
    if (b.mode === 'hang' && hung < 0) hung = b.cold;
    if (b.mode === 'hang' && hung >= 0 && b.cold > hung + 1e-9) colder++;
    if (b.mode === 'hang') { hung = b.cold; least = Math.min(least, b.stamina); }
    if (b.mode === 'swim' && t < (wait || 0)) return;
    if (b.mode === 'swim' || (b.mode === 'loco' && b.pos.y < 0)) {
      aimAt(b, w, rx, rungs.find((y) => y > b.eye.y - 0.25), rz);
      const d = Math.hypot(b.eye.x - rx, b.eye.z - rz), g = d < 0.9 && t % 0.4 < 0.3;
      if (d > 0.5) w.mz = 1;
      w.grab = [g, g];
      return;
    }
    if (b.mode === 'hang') {
      const holds = b.hands.filter((h) => h.state === 'grip').map((h) => h.hold.y);
      if (holds.length < 2 && target === null) return;
      const hi = Math.max(...holds), lo = Math.min(...holds);
      if (lo >= e.top - 0.01) { w.mz = 1; aimAt(b, w, rx, e.top + 0.5, rz); return; }
      if (target === null) {
        const nxt = rungs.find((y) => y > (Math.abs(hi - lo) < 0.05 ? hi : lo) + 0.3);
        if (b.eye.y < nxt - 0.4) { w.mz = 1; aimAt(b, w, rx, nxt, rz); return; }
        target = nxt; side = b.hands[0].hold.y <= b.hands[1].hold.y ? 0 : 1; rel = t;
      }
      aimAt(b, w, rx, target, rz);
      w.grab[side] = t - rel > 0.05;
      const h = b.hands[side];
      if ((h.state === 'grip' && Math.abs(h.hold.y - target) < 0.02) || t - rel > 1.5) target = null;
      return;
    }
    if (b.mode === 'loco' && b.onGround && b.pos.y > e.top - 0.1) return 'stop';
  });
  return { pl, res, ok: pl.mode === 'loco' && pl.onGround && Math.abs(pl.pos.y - e.top) < 0.1, colder, least };
}

for (const seed of SEEDS) {
  const t0 = Date.now();
  const R = new PA.Region(seed, 'haar'), T = R.T, H = T.harbour, F = H.F, W = R.world;
  check(W.water && W.water.y === R.waterY, seed + ': the Haar has a sea to swim in');
  check(W.killY < R.waterY + TU.floatFeet - 1, seed + ': the float (' + (R.waterY + TU.floatFeet) + ') is well above the abyss (' + W.killY + ')');
  // open water off the pier head, away from everything
  const [x, z] = F.at(H.path[0].s0 + 2, 12);
  R.update(x, z, Infinity, 20);
  check(T.height(x, z) < -3, seed + ': open water off the pier');

  // ------------------------------------------------------------ float, and the cold
  {
    const { pl, res, inAt } = drop(W, x, z, 3, 16);
    const lg = res.log.filter((l) => l.t > inAt + 1.5 && l.t < inAt + 11);
    check(inAt > 0, seed + ': a body falling in swims');
    check(lg.every((l) => l.mode === 'swim' && Math.abs(l.y - R.waterY) < 0.4), seed + ': it floats with its head at the surface (eye ' + Math.min(...lg.map((l) => l.y)).toFixed(2) + '..' + Math.max(...lg.map((l) => l.y)).toFixed(2) + ')');
    const die = res.events.find((e) => e.type === 'die');
    check(die && die.cause === 'cold' && Math.abs(die.t - inAt - TU.coldTime) < 0.1, seed + ': it dies of the cold ' + TU.coldTime + ' s after going in (' + (die ? die.cause + ' at ' + (die.t - inAt).toFixed(2) : 'not at all') + ')');
    check(res.events.some((e) => e.type === 'splash'), seed + ': going in splashes');
    if (VERBOSE) console.log('  went in at', inAt.toFixed(2), 'died', die && die.t.toFixed(2), pl.deathCause);
  }
  // swimming: about a swimmer's pace, and no jumping out
  {
    let x0 = null;
    const { pl, res } = drop(W, x, z, -1.45, 5, (t, w, b) => { w.mz = 1; w.jump = t > 2 && t % 0.5 < 0.1; if (t > 1 && x0 === null) x0 = [b.pos.x, b.pos.z, b.time]; });
    const sp = Math.hypot(pl.pos.x - x0[0], pl.pos.z - x0[1]) / (pl.time - x0[2]);
    check(Math.abs(sp - TU.swimSpeed) < 0.15, seed + ': swims at ' + sp.toFixed(2) + ' m/s');
    check(res.log.every((l) => l.y < R.waterY + 0.4) && !res.events.some((e) => e.type === 'lunge'), seed + ': Space with no hold in reach does not lift it out');
  }
  // the cold ebbs out of the water, a little at a time
  {
    const { pl } = drop(W, x, z, -1.45, 6);
    const c0 = pl.cold;
    pl.mode = 'hang'; pl.pos.y = 0.5;
    const hang = [];
    run(pl, 3, (t, w, b) => { b.mode = 'loco'; b.onGround = true; b.pos.y = 0.5; b.vel.y = 0; hang.push(b.cold); });
    check(c0 > 0.45 && hang[hang.length - 1] < c0 - 0.3 && hang[hang.length - 1] > 0.05, seed + ': out of the water the cold ebbs, not at once (' + c0.toFixed(2) + ' -> ' + hang[hang.length - 1].toFixed(2) + ' after 3 s)');
    // and in and out again: eight seconds in, two out, eight in
    const pl2 = new PA.Player(W);
    pl2.reset({ x, y: -1.45, z, yaw: 0 });
    run(pl2, 8);
    pl2.pos.y = 0.5; pl2.mode = 'loco';
    run(pl2, 2, (t, w, b) => { b.onGround = true; b.pos.y = 0.5; b.vel.y = 0; });
    pl2.pos.y = -1.45; pl2.mode = 'swim';
    run(pl2, 8);
    check(pl2.mode === 'dead' && pl2.deathCause === 'cold', seed + ': in and out and in again soon after still kills (' + pl2.mode + ')');
  }
  // falls into the sea
  for (const [h, dies] of [[6, false], [13, false], [15.5, true]]) {
    const { pl, res } = drop(W, x, z, R.waterY + h, 2.5);
    const die = res.events.find((e) => e.type === 'die');
    check(!!die === dies && (!die || die.cause === 'fall'), seed + ': a fall into the sea from ' + h + ' m ' + (dies ? 'kills' : 'is a swim') + ' (' + pl.mode + ')');
  }

  // ------------------------------------------------------------ the ladders
  const kinds = {}, tries = {}, lads = seaLadders(H);
  for (const { e, L } of lads) {
    if (kinds[e.kind] || e.top > 5 || (tries[e.kind] || 0) >= 3) continue;
    const [lx, lz] = lat(F, L, 0);
    R.update(lx, lz, Infinity, 20);
    // (a ladder with open water in front of it, three strokes out)
    const [ox, oz] = lat(F, L, 3), [mx, mz] = lat(F, L, 1.5);
    if (W.blocked(ox - 0.4, -1.5, oz - 0.4, ox + 0.4, 0.4, oz + 0.4) || W.blocked(mx - 0.4, -1.5, mz - 0.4, mx + 0.4, 0.4, mz + 0.4)) continue;
    const r = climbOut(W, F, e, L, 3);
    if (process.env.DBG && !r.ok) { const ms = []; for (const l of r.res.log) if (!ms.length || ms[ms.length - 1][0] !== l.mode) ms.push([l.mode, l.t.toFixed(1), l.y.toFixed(2)]); console.log(JSON.stringify(L), e.top, JSON.stringify(ms)); }
    tries[e.kind] = (tries[e.kind] || 0) + 1;
    if (!r.ok && tries[e.kind] < 3) continue;
    kinds[e.kind] = 1;
    check(r.ok, seed + ': out of the sea up a ladder onto ' + e.kind + ' (' + r.pl.mode + ' at ' + r.pl.pos.y.toFixed(2) + ', top ' + e.top + ', ' + r.pl.time.toFixed(1) + ' s)');
    check(!r.colder, seed + ': hanging on the ladder out of the water the cold does not build');
    if (VERBOSE) console.log('  ', e.kind, 'climbed out in', r.pl.time.toFixed(1), 's, cold', r.pl.cold.toFixed(2));
  }
  for (const k of ['line', 'guard', ...H.sea.options.map((o) => o.place)]) check(kinds[k], seed + ': a ladder out onto the ' + k);
  // the tallest of them, treading water seven seconds first: out on top with stamina to spare
  for (const { e, L } of [...lads].sort((a, b) => b.e.top - a.e.top)) {
    const [lx, lz] = lat(F, L, 0), [ox, oz] = lat(F, L, 3), [mx, mz] = lat(F, L, 1.5);
    R.update(lx, lz, Infinity, 20);
    if (W.blocked(ox - 0.4, -1.5, oz - 0.4, ox + 0.4, 0.4, oz + 0.4) || W.blocked(mx - 0.4, -1.5, mz - 0.4, mx + 0.4, 0.4, mz + 0.4)) continue;
    const r = climbOut(W, F, e, L, 3, 7);
    check(r.ok && r.least > 0.3, seed + ': out of the sea up the tallest ladder (' + e.top + ' m onto ' + e.kind + '), the cold on, with stamina to spare (' + r.pl.mode + ' at ' + r.pl.pos.y.toFixed(2) + ', least ' + r.least.toFixed(2) + ', ' + r.pl.time.toFixed(1) + ' s)');
    break;
  }
  // a ladder within a few strokes of anywhere beside the Long Line's tops
  let worst = 0, worstAt = null;
  for (const res of H.sea.legs) for (const p of res.route.parts) {
    if (p.kind === 'exit') continue;
    const L = p.m.landing, Fp = p.F || p.m.F;
    for (let s = L.s0 - 1; s <= L.s1 + 1; s += 0.5) for (const t of [-(L.w || 2) / 2 - 1, (L.w || 2) / 2 + 1]) {
      const [px, pz] = Fp.at(s, (L.t || 0) + t);
      if (W.blocked(px - 0.28, -1.45, pz - 0.28, px + 0.28, 0.3, pz + 0.28)) continue;
      let best = 1e9;
      for (const { L: Q } of lads) { const [qx, qz] = lat(F, Q, 0.5); best = Math.min(best, Math.hypot(qx - px, qz - pz)); }
      if (best > worst) { worst = best; worstAt = [p.id, p.role || p.v, F.s(px, pz).toFixed(1), F.t(px, pz).toFixed(1)]; }
    }
  }
  check(worst < 6.5, seed + ': a ladder within ' + worst.toFixed(1) + ' m of the water anywhere beside the line', worstAt);

  // ------------------------------------------------------------ put away and taken up again
  {
    const { e, L } = lads[0];
    const [rx, rz] = lat(F, L, 0.07), [px, pz] = lat(F, L, 0.5);
    R.update(px, pz, Infinity, 20);
    const pl = new PA.Player(W);
    pl.reset({ x: px, y: -1.45, z: pz, yaw: 0 });
    run(pl, 2.5, (t, w, b) => { aimAt(b, w, rx, e.top - 0.7 * Math.floor((e.top - 0.05) / 0.7), rz); w.grab = [t > 0.6, t > 0.6]; w.mz = t > 1.2 ? 1 : 0; });
    const snap = JSON.parse(JSON.stringify(pl.snapshot()));
    const R2 = new PA.Region(seed, 'haar');
    R2.update(pl.pos.x, pl.pos.z, Infinity, 5);
    const p2 = new PA.Player(R2.world);
    p2.reset({ x: 0, y: 0, z: 0 });
    p2.restore(snap);
    if (VERBOSE) console.log(pl.mode, p2.mode, pl.hands.map((h) => h.state + (h.hold ? h.hold.y : '')), p2.hands.map((h) => h.state + (h.hold ? h.hold.y : '')));
    check(pl.mode === 'hang' && p2.mode === 'hang' && p2.hands.every((h, i) => h.state === pl.hands[i].state && h.hold && Math.abs(h.hold.y - pl.hands[i].hold.y) < 1e-9), seed + ': taken up again, still hanging from the same rungs');
    const go = (t, w) => { w.mz = 1; w.grab = [true, true]; w.yaw = pl._want.yaw; w.pitch = pl._want.pitch; };
    run(pl, 1, go); run(p2, 1, go);
    check(Math.hypot(pl.eye.x - p2.eye.x, pl.eye.y - p2.eye.y, pl.eye.z - p2.eye.z) < 1e-6 && pl.cold === p2.cold && pl.stamina === p2.stamina, seed + ': and goes on exactly as it would have');
  }
  console.log('seed', seed, 'ladders', lads.length, 'worst', worst.toFixed(1), 'm |', ((Date.now() - t0) / 1000).toFixed(1), 's');
}

// ------------------------------------------------------------ a lunge for a hold just out of reach
{
  const W = new PA.World();
  W.water = { y: 0 }; W.killY = -8;
  W.add(-2, -6, -1, 2, 1.05, 0);
  W.buildLedges();
  const go = (jump) => {
    const pl = new PA.Player(W);
    pl.reset({ x: 0, y: -1.45, z: 0.3, yaw: 0 });
    pl.mode = 'swim';
    run(pl, 2, (t, w, b) => { aimAt(b, w, 0, 1.05, -0.5); w.grab = [true, true]; w.jump = jump && t > 0.5 && t < 0.6; });
    return pl;
  };
  const a = go(false), b = go(true);
  check(a.mode === 'swim', 'a hold 1.05 over the sea is out of reach from the water (' + a.mode + ')');
  check(b.mode === 'hang', 'a lunge (Space) catches it (' + b.mode + ')');
}

// ------------------------------------------------------------ the Fells: no swimming
{
  const R = new PA.Region(1013, 'fells');
  check(!R.world.water && Math.abs(R.world.killY - (R.waterY - 1.3)) < 1e-9, 'the Fells have no sea to swim, and the water is still the abyss');
  const W = new PA.World();
  W.killY = -1.3;
  W.add(-5, -20, -5, 5, -10, 5);
  const pl = new PA.Player(W);
  pl.reset({ x: 0, y: 2, z: 0, yaw: 0 });
  run(pl, 2);
  check(pl.mode === 'dead' && pl.deathCause === 'abyss', 'without a sea, falling into the water is still death');
}

if (fails) { console.log(fails + ' failed'); process.exit(1); }
console.log('all ok');
