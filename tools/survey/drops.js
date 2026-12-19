// drops.js — a body driven off every long drop of the fastest way with the game's physics, twice: once rolling (Ctrl
// pressed a fifth of a second before the feet touch) and once not. What a roll saves: over hardV a landing stuns,
// over deathV it kills, and a roll survives up to deathVRoll (src/player.js TUNE).
//   node tools/survey/drops.js <world> <seed> [least height, 3.6]
'use strict';
const path = require('path'), G = require('./gen'), Route = require('./route');
const [world, seed = 1, least = 3.6] = process.argv.slice(2);
if (!world) { console.log('usage: node tools/survey/drops.js <world> <seed> [least height]'); process.exit(2); }
const PA = G.load();
require(path.join(G.ROOT, 'src', 'region.js'));
const H = require(path.join(G.ROOT, 'test', 'harness.js')), T = G.make(world, +seed), R = new PA.Region(+seed, 'fells', { T }), TU = PA.TUNE;
const res = Route.analyse(T, new G.Tiles(T), {}), out = { world, seed: +seed, reached: res.reached, seconds: Math.round(res.seconds), hardV: TU.hardV, deathV: TU.deathV, deathVRoll: TU.deathVRoll, drops: [] };
for (const L of res.legs) {
  const fall = L.from[1] - L.to[1];
  if ((L.kind !== 'drop' && L.kind !== 'jump') || fall < +least) continue;
  let dx = L.to[0] - L.from[0], dz = L.to[2] - L.from[2];
  const l = Math.hypot(dx, dz);
  if (l < 0.2) continue;
  dx /= l; dz /= l;
  R.update(L.from[0], L.from[2], Infinity, 24);
  const one = { at: L.from, second: Math.round(L.at), share: +(L.at / res.seconds).toFixed(2), kind: L.kind, fall: +fall.toFixed(2), stretch: L.stretch };
  for (const roll of [true, false]) {
    const x0 = L.from[0] - dx * 2, z0 = L.from[2] - dz * 2, pl = new PA.Player(R.world), yaw = Math.atan2(-dx, -dz);
    pl.reset({ x: x0, y: R.groundAt(x0, z0) + 0.05, z: z0, yaw });
    pl.vel.x = dx * TU.runSpeed; pl.vel.z = dz * TU.runSpeed; pl.momentum = 1;
    let fell = 0, top = pl.pos.y, v = 0, rolled = false, falling = false;
    const run = H.run(pl, 6, (t, wn, b) => {
      wn.yaw = yaw; wn.pitch = 0; wn.mz = 1; wn.mx = 0; wn.run = true; wn.jump = false; wn.crouch = false;
      fell = Math.max(fell, top - b.pos.y);
      if (roll && !b.onGround && b.vel.y < -4) { const g = R.groundAt(b.pos.x, b.pos.z), eta = (b.pos.y - g) / -b.vel.y; if (eta < 0.2 && eta > 0.02) wn.crouch = true; }
      // (stop at the first landing: fast down, then not falling)
      if (b.vel.y < -8) falling = true;
      if (b.mode === 'dead' || (falling && b.vel.y > -0.5) || (b.onGround && fell > +least - 0.6)) return 'stop';
    });
    for (const e of run.events) { if (e.type === 'land' && e.v > v) { v = e.v; rolled = !!e.roll; } if (e.type === 'die' && e.v) v = Math.max(v, e.v); }
    one[roll ? 'rolling' : 'plain'] = { dead: pl.mode === 'dead', v: +v.toFixed(1), rolled, fell: +fell.toFixed(2), stunned: pl.mode !== 'dead' && v > TU.hardV && !rolled };
  }
  out.drops.push(one);
}
const n = out.drops.length, c = (f) => out.drops.filter(f).length;
out.sum = { drops: n, rollSaves: c((d) => !d.rolling.dead && !d.rolling.stunned && (d.plain.dead || d.plain.stunned)), plainStuns: c((d) => d.plain.stunned), plainDies: c((d) => d.plain.dead), rollingDies: c((d) => d.rolling.dead), first: out.drops[0] && { second: out.drops[0].second, fall: out.drops[0].fall, plain: out.drops[0].plain.dead ? 'dies' : out.drops[0].plain.stunned ? 'stunned' : 'fine' } };
if (process.argv.includes('--all')) console.log(JSON.stringify(out, null, 1));
else { for (const d of out.drops) console.log(String(d.second).padStart(4), 's', d.kind.padEnd(5), 'falls', String(d.fall).padStart(5), d.stretch.padEnd(11), 'rolling:', d.rolling.dead ? 'DIES' : d.rolling.stunned ? 'stunned' : 'fine', '(v ' + d.rolling.v + (d.rolling.rolled ? ', rolled' : '') + ')', ' plain:', d.plain.dead ? 'DIES' : d.plain.stunned ? 'stunned' : 'fine', '(v ' + d.plain.v + ')'); console.log(JSON.stringify(out.sum)); }
