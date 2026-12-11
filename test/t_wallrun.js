'use strict';
// Wall runs on the Tablelands: every wall standing beside a slot too wide to jump must carry a body across it that
// runs along it (a little way off its face or right against it) and jumps at the edge, however the jump is pressed:
// at the edge, two metres early, a step late, held, twice, or not at all (running off the edge beside the wall). The
// same run a body's length away from the wall, with only a jump, must not land on the far side (it may catch the far
// lip and pull over, on the narrower slots).
// usage: node test/t_wallrun.js [seeds]    VERBOSE=1 for every run
const path = require('path');
const { run } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'terrain', 'terrain_b', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA;
const N = +process.argv[2] || 2, VERBOSE = !!process.env.VERBOSE;
// when the jump is pressed: [metres before (-) or past (+) the edge, how long it is held]
const PRESS = { edge: [[-0.3, 0.15]], early: [[-2, 0.15]], late: [[0.5, 0.15]], held: [[-0.3, 0.6]], twice: [[-0.3, 0.08], [0.3, 0.08]], none: [] };
let tried = 0, crossed = 0, alone = 0, aloneTried = 0;
const missed = {};

for (let n = 1; n <= N; n++) {
  const R = new PA.Region(n * 1013, 'tablelands'), T = R.T;
  // the shore's slot with its wall, and the walls of the first fins up the island
  const pieces = [T.pieces.find((p) => p.kind === 'wallrun'), ...T.pieces.filter((p) => p.kind === 'fins').slice(0, 1)];
  for (const P of pieces) {
    const F = P.F, fx = F.ax === 0 ? F.fs : 0, fz = F.ax === 0 ? 0 : F.fs, yaw = Math.atan2(-fx, -fz);
    const walls = P.ops.filter((o) => o.k === 'raise' && o.mat !== 0 && Math.min(o.x1 - o.x0, o.z1 - o.z0) === 0.5);
    for (const o of walls) {
      // the wall stands from four metres before its slot to three past it
      const sA = F.s(o.x0, o.z0), sB = F.s(o.x1, o.z1), tw = F.t((o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2);
      const s0 = Math.min(sA, sB) + 4, sFar = Math.max(sA, sB) - 3;
      R.update(F.x(s0, tw), F.z(s0, tw), Infinity);
      const go = (off, press) => {
        const t = tw + off, x = F.x(s0 - 4.5, t), z = F.z(s0 - 4.5, t), rim = R.groundAt(F.x(s0 - 0.5, t), F.z(s0 - 0.5, t));
        // (only along a line with a level run-up a body wide, and the slot under it)
        for (let a = s0 - 4.5; a <= s0 - 0.5; a += 0.5) for (const b of [-0.3, 0, 0.3]) if (Math.abs(R.groundAt(F.x(a, t + b), F.z(a, t + b)) - rim) > 0.01) return null;
        if (R.groundAt(F.x((s0 + sFar) / 2, t), F.z((s0 + sFar) / 2, t)) > rim - 2.5) return null;
        const pl = new PA.Player(R.world);
        pl.reset({ x, y: rim + 0.05, z, yaw });
        pl.vel.x = fx * PA.TUNE.runSpeed; pl.vel.z = fz * PA.TUNE.runSpeed; pl.momentum = 1;
        const at = press.map(() => -1);
        let caught = false;
        const res = run(pl, 4, (tt, w, p) => {
          const s = F.s(p.pos.x, p.pos.z);
          if (p.mode === 'mantle' || p.mode === 'hang') caught = true;
          w.yaw = yaw; w.pitch = 0; w.mz = 1; w.mx = 0; w.run = true; w.jump = false;
          press.forEach(([d, hold], i) => { if (at[i] < 0 && s > s0 + d) at[i] = tt; if (at[i] >= 0 && tt - at[i] < hold) w.jump = true; });
          if ((p.onGround && s > sFar) || p.pos.y < rim - 2.5 || p.mode === 'dead') return 'stop';
        });
        const s = F.s(pl.pos.x, pl.pos.z), over = s > sFar && pl.pos.y > rim - 2;
        if (VERBOSE) console.log('seed', n, P.kind, 'slot', (sFar - s0).toFixed(1), 'off', off.toFixed(2), over ? 'crossed' : 'fell', caught ? '(caught the far lip)' : '', res.events.map((e) => e.type).filter((e) => e !== 'step').join(','));
        return over && !(press.alone && caught);
      };
      for (const side of [-1, 1]) {
        for (const [name, press] of Object.entries(PRESS)) {
          for (const off of [0.3, 0.55, 0.85]) {
            const over = go(side * (0.25 + off), press);
            if (over === null) continue;
            tried++;
            if (over) crossed++; else missed[name] = (missed[name] || 0) + 1;
          }
        }
        const over = go(side * (0.25 + 1.4), Object.assign([...PRESS.edge], { alone: true }));
        if (over !== null) { aloneTried++; if (over) alone++; }
      }
    }
  }
}
console.log('runs along a wall', tried, 'crossed', crossed, Object.keys(missed).length ? 'missed: ' + JSON.stringify(missed) : '', '| a body\'s length off it', aloneTried, 'crossed', alone);
let fails = 0;
if (tried < 50 || crossed < tried) { console.log('FAIL: not every run along a wall got across'); fails++; }
if (alone > 0) { console.log('FAIL: a jump got across without the wall'); fails++; }
if (fails) process.exit(1);
