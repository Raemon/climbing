// Headless harness: loads the pure sim modules and drives the player with scripted input.
'use strict';
const path = require('path');
for (const f of ['core', 'world', 'player']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA;
const DT = 1 / 120;

function mkInput() {
  return { mx: 0, mz: 0, jump: false, jumpPressed: false, crouch: false, crouchPressed: false, grab: [false, false], grabPressed: [false, false], yaw: 0, pitch: 0 };
}

// run the sim. ctrl(t, want, player) mutates `want` (mx,mz,jump,crouch,grab[],yaw,pitch,camR,camU,camB,camToe); edges are derived.
function run(pl, seconds, ctrl, opts) {
  opts = opts || {};
  const inp = pl._inp || (pl._inp = mkInput());
  const want = pl._want || (pl._want = { mx: 0, mz: 0, jump: false, crouch: false, grab: [false, false], yaw: pl.yaw, pitch: pl.pitch });
  const log = [];
  const events = [];
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    const t = i * DT;
    if (ctrl && ctrl(t, want, pl) === 'stop') break;
    inp.mx = want.mx; inp.mz = want.mz; inp.yaw = want.yaw; inp.pitch = want.pitch;
    inp.camR = want.camR || 0; inp.camU = want.camU || 0; inp.camB = want.camB || 0; inp.camToe = want.camToe || 0;
    inp.jumpPressed = want.jump && !inp.jump; inp.jump = want.jump;
    inp.crouchPressed = want.crouch && !inp.crouch; inp.crouch = want.crouch;
    for (let k = 0; k < 2; k++) { inp.grabPressed[k] = want.grab[k] && !inp.grab[k]; inp.grab[k] = want.grab[k]; }
    pl.tick(DT, inp);
    for (const e of pl.events) { e.t = pl.time; events.push(e); if (opts.verbose) console.log(pl.time.toFixed(3), e.type, JSON.stringify(e)); }
    pl.events.length = 0;
    log.push({ t: pl.time, x: pl.eye.x, y: pl.eye.y + pl.stepOff, z: pl.eye.z, mode: pl.mode, st: pl.stamina, vy: pl.vel.y, g: pl.onGround });
  }
  return { log, events };
}

// smoothness of the camera path. Impulses that are meant to be felt (jump, land, kick, throw) are excluded;
// everything else (grabs, mantles, steps, mode changes) should stay under a modest acceleration.
const IMPULSE = { jump: 1, land: 1, kick: 1, dyno: 1, wallJump: 1, wallrunStart: 1, die: 1 };
function smooth(log, events) {
  const skip = new Set();
  for (const e of events || []) if (IMPULSE[e.type]) { const i = Math.round((e.t - log[0].t) / DT); for (let k = -2; k <= 3; k++) skip.add(i + k); }
  let maxV = 0, maxA = 0, atA = 0, modeA = '', n150 = 0;
  for (let i = 2; i < log.length; i++) {
    const a = log[i - 2], b = log[i - 1], c = log[i];
    const v1 = [(b.x - a.x) / DT, (b.y - a.y) / DT, (b.z - a.z) / DT], v2 = [(c.x - b.x) / DT, (c.y - b.y) / DT, (c.z - b.z) / DT];
    const sp = Math.hypot(...v2);
    if (sp > maxV) maxV = sp;
    if (skip.has(i)) continue;
    const acc = Math.hypot(v2[0] - v1[0], v2[1] - v1[1], v2[2] - v1[2]) / DT;
    if (acc > 300) n150++;
    if (acc > maxA) { maxA = acc; atA = c.t; modeA = b.mode + '>' + c.mode; }
  }
  return 'maxV ' + maxV.toFixed(2) + ' maxA ' + maxA.toFixed(0) + ' @' + atA.toFixed(3) + ' ' + modeA + ' spikes>300: ' + n150;
}

// aim the camera at a world point
function aimAt(pl, want, x, y, z) {
  const dx = x - pl.eye.x, dy = y - pl.eye.y, dz = z - pl.eye.z;
  want.yaw = Math.atan2(-dx, -dz);
  want.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}

// one line per check; done() ends the test, failing it if any check did
let fails = 0;
function check(name, ok, extra) { console.log((ok ? 'ok  ' : 'FAIL') + ' ' + name + (extra ? '  ' + extra : '')); if (!ok) fails++; }
function done() { console.log('fails ' + fails); process.exit(fails ? 1 : 0); }

module.exports = { PA, DT, run, smooth, aimAt, mkInput, check, done };
