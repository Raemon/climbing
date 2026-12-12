'use strict';
// The Haar: the Fells cut deeper and wetter, with a way in from the sea (harbour.js) and hills that step back a hand's
// width at a time (terrain_d.js). Checks the land (the same from a seed every time; a start on a pier out at sea; a
// summit above the cloud; a town under the first cliff with a tower to its lip; scree round the shore), then drives a
// body along the shoals, from the pier head to the quay, move by move:
//   hop/drop: a run and a jump at the edge lands on the next top;
//   run:      a run along the sea wall carries a body over the gap, and a jump alone, off the wall, falls in the sea;
//   catch:    a jump at the foot of the stack, hands reaching, catches its lip and pulls up;
//   walls:    a run along the breakwater vaults every wall across it.
// Then the town: each roof is a move from the one before (the windows on a face to be climbed a metre apart), and the
// tower's top meets the lip. And the steep hills: the slab steps are there, and no body can stand on one.
// usage: node test/t_haar.js [seeds]    VERBOSE=1 for every run
const path = require('path');
const { run } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'eras', 'haar_graph', 'courses', 'harbour', 'terrain', 'terrain_c', 'terrain_d', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, TU = PA.TUNE;
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : [1013, 2026];
const VERBOSE = !!process.env.VERBOSE;
let fails = 0;
const fail = (m) => { console.log('FAIL: ' + m); fails++; };
const tally = {};
const names = (res) => res.events.map((e) => e.type).filter((e) => e !== 'step').join(',');

// (a shore with no room for the town: the stair of houses that stands in must still be houses, and the island built)
{
  const t0 = Date.now(), T = new PA.TerrainD(11);
  if (Date.now() - t0 > 5000 || T.harbour.houses.some((h) => h.s1 <= h.s0)) fail('11: the town with no room was not built (' + (Date.now() - t0) + ' ms)');
}

for (const seed of SEEDS) {
  const t0 = Date.now();
  const R = new PA.Region(seed, 'haar'), T = R.T, H = T.harbour, F = H.F;
  const log = (what, ok, res) => { const t = (tally[what] = tally[what] || { tried: 0, ok: 0 }); t.tried++; if (ok) t.ok++; if (VERBOSE || !ok) console.log(' ', seed, what, ok ? 'ok' : 'FAILED', res ? names(res) : ''); };
  // ------------------------------------------------------------ the land
  const again = new PA.TerrainD(seed);
  for (const [x, z] of [[0, 0], [T.start.x, T.start.z], [T.shore.x, T.shore.z]]) if (again.height(x, z) !== T.height(x, z)) fail(seed + ': not the same land from the same seed');
  if (again.start.x !== T.start.x || again.harbour.pieces.length !== H.pieces.length) fail(seed + ': not the same harbour from the same seed');
  if (T.summit.y < 195 || T.summit.y > 205) fail(seed + ': the summit (' + T.summit.y.toFixed(1) + ') is not at about 200');
  if (T.summit.y < T.cloud.hi + 20) fail(seed + ': the summit (' + T.summit.y.toFixed(0) + ') is not well above the cloud (' + T.cloud.hi.toFixed(0) + ')');
  if (T.lips.length !== 7) fail(seed + ': ' + T.lips.length + ' stretch cliffs, not 7');
  T.lips.slice(1).forEach((l, i) => { const R0 = (1 - T.BT[T.zoneBand[i + 1]]) * T.BH[T.zoneBand[i + 1]]; if (Math.abs(l - PA.TerrainD.LIPS[i]) > 0.01 || R0 < 9.5 || R0 > 12) fail(seed + ': stretch cliff ' + (i + 1) + ' is ' + R0.toFixed(1) + ' m to a lip at ' + l.toFixed(1)); });
  if (Math.abs(T.cloud.lo - 104) > 0.5 || Math.abs(T.cloud.hi - 117.5) > 0.5) fail(seed + ': the cloud lid is at ' + T.cloud.lo.toFixed(0) + '-' + T.cloud.hi.toFixed(0) + ', not 104-116');
  if (T.benches.length !== 6 || T.benches.some((row) => PA.TerrainD.SECTORS.some((s) => !(row[s].d > 0 && row[s].w > 0)))) fail(seed + ': a tier with no bench in a sector');
  if (T.placeAt(T.benches[3].C.x, T.benches[3].C.y + 1, T.benches[3].C.z) !== 'h_crest') fail(seed + ': the tier over the lid is not clear air');
  if (T.height(T.start.x, T.start.z) > -1) fail(seed + ': the start is not out at sea');
  if (T.placeAt(T.start.x, T.start.y, T.start.z) !== 'shoals') fail(seed + ': the start is not in the shoals');
  if (T.placeAt(T.summit.x, T.summit.y + 1, T.summit.z) !== 'h_summit') fail(seed + ': the summit is not the summit');
  if (!H.ramps.length) fail(seed + ': no scree round the shore');
  R.update(T.start.x, T.start.z, Infinity);
  const sy = R.groundAt(T.start.x, T.start.z);
  if (Math.abs(sy - T.start.y) > 0.05) fail(seed + ': the pier head is not under the start (' + sy + ')');
  console.log('seed', seed, 'summit', T.summit.y.toFixed(0), 'cloud', T.cloud.lo.toFixed(0) + '-' + T.cloud.hi.toFixed(0), 'shoals', H.path.map((e) => e.kind).join(','), '| town', H.houses.map((h) => h.move).join(','), 'tower', H.tower.top, '| scree', H.ramps.length);

  // ------------------------------------------------------------ the shoals
  const P = H.path;
  const body = (s, t, y, speed) => {
    const pl = new PA.Player(R.world), [x, z] = F.at(s, t);
    pl.reset({ x, y: y + 0.05, z, yaw: Math.atan2(-F.a[0], -F.a[1]) });
    if (speed) { pl.vel.x = F.a[0] * speed; pl.vel.z = F.a[1] * speed; pl.momentum = 1; }
    return pl;
  };
  const near = (s0, s1) => { const [x0, z0] = F.at(s0, 0), [x1, z1] = F.at(s1, 0); R.update((x0 + x1) / 2, (z0 + z1) / 2, Infinity, Math.abs(s1 - s0) / 2 + 12); };
  const yaw = Math.atan2(-F.a[0], -F.a[1]);
  for (let k = 0; k + 1 < P.length; k++) {
    const p = P[k], q = P[k + 1];
    near(p.s0, q.s1);
    const t = (Math.max(p.t0, q.t0) + Math.min(p.t1, q.t1)) / 2;
    if (p.kind === 'run' && p.wall) {
      // along the wall, and out from it
      const go = (off, press) => {
        const tt = p.tw - p.side * (0.25 + off), pl = body(p.s1 - 4.5, tt, p.top, TU.runSpeed), at = [-1];
        const res = run(pl, 4, (time, w, b) => {
          const s = F.s(b.pos.x, b.pos.z);
          w.yaw = yaw; w.pitch = 0; w.mz = 1; w.mx = 0; w.run = true; w.jump = false;
          if (press && at[0] < 0 && s > p.s1 - 0.3) at[0] = time;
          if (at[0] >= 0 && time - at[0] < 0.15) w.jump = true;
          if ((b.onGround && s > q.s0 + 0.5) || b.pos.y < p.top - 2.5 || b.mode === 'dead') return 'stop';
        });
        return { ok: F.s(pl.pos.x, pl.pos.z) > q.s0 && pl.pos.y > p.top - 0.5, res };
      };
      for (const [off, press, nm] of [[0.3, true, 'jump at the edge'], [0.5, true, 'jump at the edge, further off'], [0.3, false, 'no jump']]) { const r = go(off, press); log('along the sea wall (' + nm + ')', r.ok, r.res); }
      const r = go(1.6, true);
      log('a jump alone over the wall-run gap falls short', !r.ok, r.res);
      continue;
    }
    if (q.kind === 'stack') {
      const pl = body(q.s0 - 1.6, t, p.top, 0);
      let jt = -1;
      const res = run(pl, 5, (time, w, b) => {
        const s = F.s(b.pos.x, b.pos.z);
        w.yaw = yaw; w.pitch = 0.5; w.mz = 1; w.mx = 0; w.run = false; w.jump = false; w.grab = [false, false];
        if (jt < 0 && s > q.s0 - 0.75) jt = time;
        if (jt >= 0 && time - jt < 0.15) w.jump = true;
        if (jt >= 0 && time - jt > 0.12) w.grab = [true, true];
        if (b.onGround && b.pos.y > q.top - 0.1 && s > q.s0 + 0.3) return 'stop';
      });
      log('a catch up the sea stack', pl.pos.y > q.top - 0.1 && q.top - p.top > TU.vaultTop, res);
      continue;
    }
    // a run and a jump from the edge (or none, where they meet), and over any walls on the way
    const walls = p.walls || [];
    const pl = body(Math.max(p.s0 + 0.3, p.s1 - (walls.length ? p.s1 - p.s0 - 0.3 : 5)), t, p.top, TU.runSpeed * 0.8);
    const res = run(pl, 8, (time, w, b) => {
      const s = F.s(b.pos.x, b.pos.z);
      w.yaw = yaw; w.pitch = 0; w.mz = 1; w.mx = 0; w.run = true;
      w.jump = (q.s0 - p.s1 > 0.1 && s > p.s1 - 0.4 && s < p.s1 + 0.3) || walls.some((wl) => s > wl.s - 1.1 && s < wl.s - 0.2);
      if ((b.onGround && s > q.s0 + 0.6 && Math.abs(b.pos.y - q.top) < 0.3) || b.pos.y < Math.min(p.top, q.top) - 2 || b.mode === 'dead') return 'stop';
    });
    const s = F.s(pl.pos.x, pl.pos.z), on = s > q.s0 && Math.abs(pl.pos.y - q.top) < 0.3;
    log(p.kind + (walls.length ? ' (over its walls)' : '') + ' to ' + q.kind + ' (' + (q.s0 - p.s1).toFixed(1) + ' m, ' + (q.top - p.top >= 0 ? '+' : '') + (q.top - p.top).toFixed(2) + ')', on, res);
  }

  // ------------------------------------------------------------ the town
  const steps = [P[P.length - 1], ...H.houses, H.tower];
  for (let k = 0; k + 1 < steps.length; k++) {
    const p = steps[k], q = steps[k + 1], rise = q.top - p.top, gap = q.s0 - p.s1, m = q.move || 'climb';
    const ok = m === 'climb' ? rise >= 2.25 && rise <= 3.75 && gap < 0.1 : m === 'catch' ? rise >= 1.25 && rise <= 2 && gap >= 0.5 && gap <= 0.8 : Math.abs(rise) <= 0.6 && gap >= 1.5 && gap <= 2.6;
    if (!ok) fail(seed + ': town step ' + k + ' (' + m + ') is not a ' + m + ': ' + gap.toFixed(2) + ' m, ' + rise.toFixed(2) + ' up');
  }
  if (Math.abs(H.tower.top - H.lip) > 0.3) fail(seed + ': the tower does not meet the lip');
  // a catch onto a roof, driven
  for (let k = 0; k + 1 < steps.length; k++) {
    const p = steps[k], q = steps[k + 1];
    if (q.move !== 'catch') continue;
    near(p.s0, q.s1);
    const t = (Math.max(p.t0, q.t0) + Math.min(p.t1, q.t1)) / 2, pl = body(q.s0 - 1.6, t, p.top, 0);
    let jt = -1;
    const res = run(pl, 5, (time, w, b) => {
      const s = F.s(b.pos.x, b.pos.z);
      w.yaw = yaw; w.pitch = 0.5; w.mz = 1; w.mx = 0; w.run = false; w.jump = false; w.grab = [false, false];
      if (jt < 0 && s > q.s0 - 0.75) jt = time;
      if (jt >= 0 && time - jt < 0.15) w.jump = true;
      if (jt >= 0 && time - jt > 0.12) w.grab = [true, true];
      if (b.onGround && b.pos.y > q.top - 0.1 && s > q.s0 + 0.3) return 'stop';
    });
    log('a catch onto a roof', pl.pos.y > q.top - 0.1, res);
  }

  // ------------------------------------------------------------ the steep hills
  // tiles across the hills between the shore and the summit: slab steps, and a body set on one slides off it
  let slabs = 0, stood = 0, tried = 0;
  const SW = new Float64Array(7);
  // (below the cloud: the hills the slab was made for; the tiers above it are the zones')
  for (let f = 0.1, n = 0; f <= 0.9 && n < 7; f += 0.05) {
    const x = T.shore.x + (T.summit.x - T.shore.x) * f, z = T.shore.z + (T.summit.z - T.shore.z) * f;
    if (T.height(x, z) < 20 || T.height(x, z) > T.cloud.lo) continue;
    R.update(x, z, Infinity, 20); n++; f += 0.05;
  }
  for (const b of R.world.boxes) {
    if (!b.slab) continue;
    slabs++;
    if (tried >= 40 || b.x1 - b.x0 < 0.3 || b.z1 - b.z0 < 0.3 || (slabs % 5)) continue;
    // (a step well up the face: at its foot and its lip the steps run into the ground, which is ground)
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    // (a step of the slab itself: tops near it in the riser's face are flagged too, out to where the slab fades)
    // (and in the riser's face, a step or more up from the bench at its foot, as the tile has it)
    const o = T.heightG(cx, cz), f = o[4] - Math.floor(o[4]), gu = Math.max(1e-3, o[6]), base = o[3] - o[5] * f - ((1 - f) / gu < f / gu ? 0 : o[5]);
    T.slab(cx, cz, o, SW, 0);
    if (SW[0] < 0.3 || !(SW[5] > 0) || b.y1 < base + 0.75 || b.y1 > base + o[5] - 0.6) continue;
    T._inBlk = true;
    let top = -1e9, foot = 1e9;
    for (let dx = -2; dx <= 2; dx += 0.5) for (let dz = -2; dz <= 2; dz += 0.5) { const h = T.height(cx + dx, cz + dz); top = Math.max(top, h); foot = Math.min(foot, h); }
    T._inBlk = false;
    if (b.y1 > top - 1.2 || b.y1 < foot + 1.2) continue;
    tried++;
    const pl = new PA.Player(R.world);
    pl.reset({ x: cx, y: b.y1 + 0.02, z: cz, yaw: 0 });
    run(pl, 1.5, (time, w) => { w.mz = 0; w.mx = 0; });
    if (pl.onGround && Math.abs(pl.pos.y - b.y1) < 0.05 && Math.hypot(pl.pos.x - cx, pl.pos.z - cz) < 0.4) stood++;
  }
  console.log('  slab steps', slabs, 'tried', tried, 'stood on', stood, '|', ((Date.now() - t0) / 1000).toFixed(1), 's');
  if (slabs < 50) fail(seed + ': hardly any slab steps (' + slabs + ')');
  if (stood) fail(seed + ': a body stood on ' + stood + ' of ' + tried + ' slab steps');
}

console.log(Object.entries(tally).map(([k, v]) => k + ' ' + v.ok + '/' + v.tried).join(' | '));
for (const [k, v] of Object.entries(tally)) if (v.ok < v.tried) fail(k + ': ' + (v.tried - v.ok) + ' of ' + v.tried);
if (fails) process.exit(1);
