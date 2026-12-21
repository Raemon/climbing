// hills.js — how smooth the ground is that a body walks over between the cliffs: a body sprinting along the way up,
// stood afresh every SPACE metres and run on for RUN metres (or till a cliff, a fissure or a field stops it), with the
// game's physics; and the ground itself in a corridor either side of the way, column by column.
//   node tools/survey/hills.js <world> <seed> [--json]
// Per stretch: stepsUp/10m (a tick on the ground where the feet rose 0.2 m or more: a column stepped up),
// stepsDown/10m, jolt (the camera's vertical acceleration as the game draws it, eye + stepOff: RMS in m/s², and how
// many ticks in 10 m it is over 25 m/s²), air (share of the time off the ground without a jump), speed (mean over the
// run speed); and of the ground: step (share of neighbouring half-metre columns 0.5 to 2 m apart, the rises a
// stride takes with a jolt), bump (share 0.25 m apart), rough (RMS of the second difference along x and z, in m).
'use strict';
const path = require('path'), G = require('./gen');
const SPACE = 6, RUN = 14, CORR = 30;
// (--walk: without Shift, at a walk)
const WALK = process.argv.includes('--walk');
// (--old-camera: the jolt of the view as drawn before the camera had its own step spring, eye + stepOff)
const CAMY = !process.argv.includes('--old-camera');
// (--legs n: only the first n legs of the way, the shore first: seconds, not minutes)
const LEGS = process.argv.includes('--legs') ? +process.argv[process.argv.indexOf('--legs') + 1] : Infinity;
function setup(world, seed) {
  const PA = G.load();
  if (process.env.TUNE) Object.assign(PA.TUNE, JSON.parse(process.env.TUNE));
  require(path.join(G.ROOT, 'src', 'region.js'));
  const H = require(path.join(G.ROOT, 'test', 'harness.js')), T = G.make(world, seed), R = new PA.Region(seed, 'fells', { T });
  // (no growing of the whole way ahead on every update: only what is round the body)
  R.settled = true; R.ahead = [];
  return { PA, H, T, R, TU: PA.TUNE };
}
function measure(world, seed, staticOnly) {
  const { PA, H, T, R, TU } = setup(world, seed), rt = T.route(), by = {};
  const S = (id) => by[id] || (by[id] = { m: 0, up: 0, down: 0, j2: 0, jn: 0, n: 0, air: 0, spd: 0, pairs: 0, step: 0, bump: 0, r2: 0, rn: 0 });
  const stretch = (x, y, z) => T.placeAt(x, y, z);
  // the body
  for (let i = 0; !staticOnly && i + 1 < rt.length && i < LEGS; i++) {
    const [ax, az] = rt[i], [bx, bz] = rt[i + 1], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, yaw = Math.atan2(-dx, -dz);
    for (let s = 2; s < L - 2; s += SPACE) {
      const x0 = ax + dx * s, z0 = az + dz * s;
      R.update(x0, z0, Infinity, 24);
      const pl = new PA.Player(R.world);
      pl.reset({ x: x0, y: R.groundAt(x0, z0) + 0.05, z: z0, yaw });
      const V0 = WALK ? TU.walkSpeed : TU.runSpeed; pl.vel.x = dx * V0; pl.vel.z = dz * V0; pl.momentum = WALK ? 0 : 1;
      let lastY = null, prevG = true, gone = 0, t0 = 0, air = 0, ticks = 0, spd = 0, stuck = 0;
      const ups = [], downs = [];
      const res = H.run(pl, RUN / (WALK ? TU.walkSpeed : TU.runSpeed) + 1.5, (t, wn, b) => {
        wn.yaw = yaw; wn.pitch = 0; wn.mz = 1; wn.mx = 0; wn.run = !WALK; wn.jump = false; wn.crouch = false;
        if (b.mode !== 'loco') return 'stop';
        gone = (b.pos.x - x0) * dx + (b.pos.z - z0) * dz;
        if (gone > RUN) return 'stop';
        if (lastY !== null && b.onGround && prevG) { const d = b.pos.y - lastY; if (d >= 0.2) ups.push(gone); else if (d <= -0.2) downs.push(gone); }
        if (lastY !== null && lastY - b.pos.y > 1.5 && !b.onGround) return 'stop'; // (off an edge)
        const hs = Math.hypot(b.vel.x, b.vel.z);
        if (t > 0.5 && hs < 1) { if (++stuck > 30) return 'stop'; } else stuck = 0;
        if (!b.onGround) air++;
        ticks++; spd += hs;
        lastY = b.pos.y; prevG = b.onGround;
      });
      if (gone < 3) continue;
      // the camera: the log's y is eye + stepOff, as game.js draws it
      const lg = res.log, k = stepTicks(lg);
      let j2 = 0, jn = 0, n = 0;
      for (let q = 2; q < lg.length - k; q++) {
        if (!lg[q].g || !lg[q - 1].g || !lg[q + 1].g) continue;
        const Y = CAMY ? 'cy' : 'y', a = (lg[q + 1][Y] - 2 * lg[q][Y] + lg[q - 1][Y]) / (1 / 120) ** 2;
        j2 += a * a; n++; if (Math.abs(a) > 25) jn++;
      }
      const id = stretch(x0, R.groundAt(x0, z0), z0), o = S(id);
      // (the part a body went before something stopped it: count only that)
      o.m += gone; o.up += ups.length; o.down += downs.length; o.j2 += j2; o.n += n; o.jn += jn; o.air += air; o.spd += spd; o.ticks = (o.ticks || 0) + ticks;
    }
  }
  // the ground in a corridor: every half-metre column within CORR of the way (the tops a body stands on)
  const seen = new Set();
  for (let i = 0; i + 1 < rt.length && i < LEGS; i++) {
    const [ax, az] = rt[i], [bx, bz] = rt[i + 1], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
    for (let s = 0; s < L; s += 2) {
      R.update(ax + dx * s, az + dz * s, Infinity, 24);
      for (let w = -CORR; w <= CORR; w += 2) {
        const x = Math.round((ax + dx * s - dz * w) * 2) / 2 + 0.25, z = Math.round((az + dz * s + dx * w) * 2) / 2 + 0.25, key = x + ',' + z;
        if (seen.has(key)) continue; seen.add(key);
        const h = R.groundAt(x, z), hx = R.groundAt(x + 0.5, z), hz = R.groundAt(x, z + 0.5), hX = R.groundAt(x - 0.5, z), hZ = R.groundAt(x, z - 0.5);
        const o = S(stretch(x, h, z));
        // (the grade over two metres, where no cliff is between)
        const g2 = Math.hypot(R.groundAt(x + 1, z) - R.groundAt(x - 1, z), R.groundAt(x, z + 1) - R.groundAt(x, z - 1)) / 2;
        if (g2 < 1.2) { o.gn = (o.gn || 0) + 1; if (g2 > 0.25) o.g25 = (o.g25 || 0) + 1; if (g2 > 0.5) o.g50 = (o.g50 || 0) + 1; }
        for (const d of [hx - h, hz - h]) { const a = Math.abs(d); if (a > 2) continue; o.pairs++; if (a >= 0.5) o.step++; else if (a >= 0.25) o.bump++; }
        for (const c of [hx + hX - 2 * h, hz + hZ - 2 * h]) if (Math.abs(c) < 2) { o.r2 += c * c; o.rn++; }
      }
    }
  }
  const out = {};
  let tot = S('__all');
  for (const id in by) {
    if (id === '__all') continue;
    const o = by[id];
    for (const k in o) tot[k] = (tot[k] || 0) + o[k];
  }
  for (const id in by) {
    const o = by[id];
    out[id] = { m: Math.round(o.m), stepsUp10: +((10 * o.up) / (o.m || 1)).toFixed(2), stepsDown10: +((10 * o.down) / (o.m || 1)).toFixed(2), joltRMS: +Math.sqrt(o.j2 / (o.n || 1)).toFixed(1), jolts10: +((10 * o.jn) / (o.m || 1)).toFixed(2), air: +(o.air / (o.ticks || 1)).toFixed(3), speed: +(o.spd / (o.ticks || 1) / (WALK ? TU.walkSpeed : TU.runSpeed)).toFixed(2), step: +(o.step / (o.pairs || 1)).toFixed(3), bump: +(o.bump / (o.pairs || 1)).toFixed(3), rough: +Math.sqrt(o.r2 / (o.rn || 1)).toFixed(3), steep25: +((o.g25 || 0) / (o.gn || 1)).toFixed(3), steep50: +((o.g50 || 0) / (o.gn || 1)).toFixed(3) };
  }
  return out;
}
// (stepOff eases over some ticks; skip none at the end)
function stepTicks() { return 1; }
module.exports = { measure };
if (require.main === module) {
  const [world, seed] = process.argv.slice(2), t0 = Date.now(), m = measure(world, +seed, process.argv.includes('--static'));
  if (process.argv.includes('--json')) console.log(JSON.stringify(m));
  else {
    console.log(world, seed, ((Date.now() - t0) / 1000).toFixed(1) + ' s');
    console.log('stretch'.padEnd(14) + ['m', 'up/10m', 'down/10m', 'joltRMS', 'jolts/10m', 'air', 'speed', 'step', 'bump', 'rough', '>25%', '>50%'].map((s) => s.padStart(9)).join(''));
    for (const id of Object.keys(m).sort((a, b) => (a === '__all') - (b === '__all'))) { const o = m[id]; console.log(id.padEnd(14) + [o.m, o.stepsUp10, o.stepsDown10, o.joltRMS, o.jolts10, o.air, o.speed, o.step, o.bump, o.rough, o.steep25, o.steep50].map((v) => String(v).padStart(9)).join('')); }
  }
}
