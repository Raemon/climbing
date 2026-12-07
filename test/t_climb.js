'use strict';
const { PA, DT, run, smooth, aimAt } = require('./harness');
const T = PA.TUNE;
const f = (x) => (+x).toFixed(2);
const ev = (r) => r.events.map((e) => e.type).filter((t) => t !== 'step' && t !== 'reach').join(',');

// wall facing +z at z=0 (player stands at z>0 looking toward -z, yaw 0)
function wallWorld(ledges, opts) {
  opts = opts || {};
  const w = new PA.World();
  w.add(-20, -1, 0, 20, 0, 20); // floor
  w.add(-20, 0, -6, 20, opts.top || 6, 0, { kind: 'wall' }); // wall, face at z=0
  for (const L of ledges) w.add(L.x - L.w / 2, L.y - 0.08, 0, L.x + L.w / 2, L.y, L.d, { thin: true, kind: 'hold' });
  w.killY = -30; w.buildLedges();
  return w;
}

// scripted climber: for each step {hand, x, y, z}: release that hand, aim, press, wait for grip
function climb(pl, steps, opts) {
  opts = opts || {};
  let i = 0, phase = 0, tPhase = 0, failed = null, done = false;
  const r = run(pl, opts.time || 30, (t, want, p) => {
    if (opts.pre) opts.pre(t, want, p);
    if (done) { if (opts.after) return opts.after(t, want, p); return 'stop'; }
    const s = steps[i];
    const k = s.hand < 0 ? 0 : 1;
    tPhase += DT;
    aimAt(p, want, s.x, s.y, s.z);
    if (phase === 0) { want.grab[k] = false; if (tPhase > (opts.aimTime || 0.12)) { phase = 1; tPhase = 0; } }
    else if (phase === 1) {
      want.grab[k] = true;
      if (p.hands[k].state === 'grip' && Math.hypot(p.hands[k].hold.x - s.x, p.hands[k].hold.y - s.y) < 0.35) { i++; phase = 0; tPhase = 0; if (i >= steps.length) done = true; }
      else if (tPhase > 1.5) { failed = 'step ' + i + ' hand ' + s.hand + ' state ' + p.hands[k].state + ' mode ' + p.mode; return 'stop'; }
    }
    if (p.mode === 'dead') { failed = 'dead'; return 'stop'; }
  }, opts);
  r.failed = failed; r.steps = i;
  return r;
}

// H1: ladder of jugs
{
  const ys = [2.0, 2.6, 3.2, 3.8, 4.4, 5.0, 5.6];
  const led = ys.map((y, i) => ({ x: (i % 2) * 0.3 - 0.15, y, w: 1.2, d: 0.12 }));
  const w = wallWorld(led, { top: 6.2 });
  const pl = new PA.Player(w); pl.reset({ x: 0, y: 0.05, z: 0.45, yaw: 0 });
  run(pl, 0.3);
  const steps = ys.map((y, i) => ({ hand: i % 2 ? 1 : -1, x: i % 2 ? 0.2 : -0.2, y, z: 0.12 }));
  steps.push({ hand: 1, x: 0.25, y: 6.2, z: 0 });
  let t0 = pl.time;
  const r = climb(pl, steps, {
    after: (t, want, p) => { want.pitch = 0.3; want.yaw = 0; want.mz = 1; if (p.mode === 'loco' && p.onGround && p.pos.y > 6) return 'stop'; },
  });
  console.log('H1 ladder:', r.failed || 'ok', 'steps', r.steps, 'time', f(pl.time - t0), 'y', f(pl.pos.y), 'stamina', f(pl.stamina), '|', smooth(r.log, r.events));
  console.log('   ', ev(r));
}

// H1b: same ladder on fingertip edges, slower aiming
for (const d of [0.12, 0.06, 0.028]) {
  const ys = [2.0, 2.6, 3.2, 3.8, 4.4, 5.0, 5.6, 6.2, 6.8, 7.4, 8.0, 8.6, 9.2];
  const led = ys.map((y, i) => ({ x: 0, y, w: 1.2, d }));
  const w = wallWorld(led, { top: 9.8 });
  const pl = new PA.Player(w); pl.reset({ x: 0, y: 0.05, z: 0.45, yaw: 0 });
  run(pl, 0.3);
  const steps = ys.map((y, i) => ({ hand: i % 2 ? 1 : -1, x: i % 2 ? 0.2 : -0.2, y, z: d }));
  const r = climb(pl, steps, { aimTime: 0.3 });
  console.log('H1b depth', d, r.failed || 'ok', 'steps', r.steps, '/', steps.length, 'stamina left', f(pl.stamina), 'feet', pl.feet);
}

// H2: hang times to exhaustion (overhanging lip: nothing below for the feet)
{
  for (const d of [0.12, 0.06, 0.028]) for (const hands of [2, 1]) for (const feet of ['none', 'smear', 'ledge']) {
    const w = new PA.World();
    w.add(-5, -1, 0, 5, 0, 10);
    w.add(-5, 5, -4, 5, 9, 0); // block overhead, its lower lip at y=5... we hang from a strip on its face
    if (feet !== 'none') w.add(-5, 0, -4, 5, 5, 0);
    w.add(-1, 4.0 - 0.08, 0, 1, 4.0, d, { thin: true });
    if (feet === 'ledge') w.add(-1, 2.7 - 0.08, 0, 1, 2.7, 0.12, { thin: true });
    w.killY = -30; w.buildLedges();
    const pl = new PA.Player(w); pl.reset({ x: 0, y: 2.2, z: 0.45, yaw: 0 });
    pl.vel.y = 3;
    let tGrip = null, tFall = null;
    const r = run(pl, 80, (t, want, p) => {
      aimAt(p, want, 0, 4.0, 0);
      want.grab[0] = true; want.grab[1] = hands === 2;
      if (p.mode === 'hang' && tGrip === null) tGrip = p.time;
      if (tGrip !== null && p.mode !== 'hang') { tFall = p.time; return 'stop'; }
    });
    console.log('H2 depth', d, 'hands', hands, 'feet', feet + '/' + pl.feet, 'hang time', tGrip === null ? 'never gripped' : tFall === null ? '>80s (resting, stamina ' + f(pl.stamina) + ')' : f(tFall - tGrip) + 's');
  }
}

// H3: shuffle along a long ledge with D
{
  const w = wallWorld([{ x: 3, y: 2.0, w: 8, d: 0.12 }], { top: 9 });
  const pl = new PA.Player(w); pl.reset({ x: 0, y: 0.05, z: 0.45, yaw: 0 });
  run(pl, 0.3);
  let x0 = null;
  const r = run(pl, 8, (t, want, p) => {
    want.pitch = 0.5; want.grab[0] = want.grab[1] = true;
    if (t > 0.6) { want.mx = 1; if (x0 === null) x0 = p.pos.x; }
    if (t > 0.6 && t < 1.2) want.mz = 1; else want.mz = 0;
  });
  console.log('H3 shuffle: moved', f(pl.pos.x - x0), 'm in 7.4s, mode', pl.mode, 'stamina', f(pl.stamina), 'hands', pl.hands.map((h) => h.state + '@' + (h.hold ? f(h.hold.x) : '-')).join(' '), '|', smooth(r.log, r.events));
}

// H4: throw (dyno) straight up from a jug to a ledge far above
for (const gap of [1.2, 1.6, 2.0, 2.4, 2.8]) {
  const w = wallWorld([{ x: 0, y: 2.0, w: 1.2, d: 0.12 }, { x: 0, y: 2.0 + gap, w: 1.6, d: 0.12 }], { top: 12 });
  const pl = new PA.Player(w); pl.reset({ x: 0, y: 0.05, z: 0.45, yaw: 0 });
  run(pl, 0.3);
  let launched = false, caught = false, peak = 0;
  const r = run(pl, 5, (t, want, p) => {
    want.grab[0] = want.grab[1] = true;
    aimAt(p, want, 0, 2.0 + (t < 0.5 ? 0 : gap), 0.05);
    if (t > 0.5 && t < 0.5 + 0.55) want.jump = true; else want.jump = false;
    peak = Math.max(peak, p.eye.y);
    if (t > 1.3 && p.mode === 'hang' && p.hands[0].state === 'grip' && p.hands[0].hold.y > 2.5) { caught = true; if (t > 2.5) return 'stop'; }
    if (t > 1.3 && p.onGround) return 'stop';
  });
  console.log('H4 dyno gap', gap, caught ? 'caught' : 'missed', 'peak eye', f(peak), 'stamina', f(pl.stamina), '|', smooth(r.log, r.events), '|', ev(r));
}

// H4b: sideways throw along the wall
for (const gap of [1.6, 2.2, 2.8, 3.4]) {
  const w = new PA.World();
  w.add(-20, 0, -6, 20, 14, 0);
  w.add(-0.6, 6 - 0.08, 0, 0.6, 6, 0.12, { thin: true });
  w.add(gap - 0.6, 6 - 0.08, 0, gap + 0.6, 6, 0.12, { thin: true });
  w.killY = -30; w.buildLedges();
  const pl = new PA.Player(w); pl.reset({ x: 0, y: 4.2, z: 0.45, yaw: 0 }); pl.vel.y = 2;
  let caught = false;
  const r = run(pl, 5, (t, want, p) => {
    want.grab[0] = want.grab[1] = true;
    if (t < 0.6) aimAt(p, want, 0, 6, 0); else aimAt(p, want, gap, 6.0, 0.05);
    want.jump = t > 0.8 && t < 1.3;
    if (t > 1.5 && p.mode === 'hang' && p.hands[1].state === 'grip' && p.hands[1].hold.x > gap - 0.7) { caught = true; if (t > 2.6) return 'stop'; }
    if (p.pos.y < 0) return 'stop';
  });
  console.log('H4b lateral dyno gap', gap, caught ? 'caught' : 'missed', '|', smooth(r.log, r.events), '|', ev(r));
}

// H5: running jump to a far ledge, catch, pull over
for (const gap of [3.5, 4.5, 5.2, 5.8]) {
  const w = new PA.World();
  w.add(-3, -1, 0, 3, 0, 12);
  w.add(-3, -6, -gap - 8, 3, 0.4, -gap);
  w.killY = -30; w.buildLedges();
  const pl = new PA.Player(w); pl.reset({ x: 0, y: 0.05, z: 10, yaw: 0 });
  const r = run(pl, 6, (t, want, p) => {
    want.mz = 1; want.run = true; want.jump = p.onGround && p.pos.z < 0.3 && p.pos.z > -1;
    want.grab[0] = want.grab[1] = p.pos.z < 0;
    if (p.onGround && p.pos.z < -gap - 1) return 'stop';
    if (p.pos.y < -8) return 'stop';
  });
  console.log('H5 leap gap', gap, pl.pos.y > 0 ? 'made it' : 'fell', 'stamina', f(pl.stamina), '|', smooth(r.log, r.events), '|', ev(r));
}

// H6: crouch at a lip, take the edge, lower over it; then climb back up
{
  const w = new PA.World();
  w.add(-3, -6, 0, 3, 0, 12);
  w.add(-3, -7, -12, 3, -6, 12);
  w.killY = -30; w.buildLedges();
  const pl = new PA.Player(w); pl.reset({ x: 0, y: 0.05, z: 1.2, yaw: 0 });
  let low = 9;
  const r = run(pl, 6, (t, want, p) => {
    want.pitch = -0.6;
    want.mz = t < 0.5 ? 1 : 0; want.crouch = t > 0.3 && t < 1.2;
    want.grab[0] = want.grab[1] = t > 1.0 && p.mode !== 'mantle';
    if (t > 3.2) { want.yaw = Math.PI; want.pitch = 0.4; want.mz = t > 3.6 ? 1 : 0; }
    low = Math.min(low, p.eye.y);
    if (t > 3.7 && p.onGround) return 'stop';
  });
  console.log('H6 lower over lip: lowest eye', f(low), 'end mode', pl.mode, 'y', f(pl.pos.y), 'z', f(pl.pos.z), '|', smooth(r.log, r.events), '|', ev(r));
}
// H6b: step backward off an edge with hands held: catch the lip on the way down
for (const sp of [0.25, 0.5, 1]) {
  const w = new PA.World();
  w.add(-3, -6, 0, 3, 0, 12);
  w.add(-3, -7, -12, 3, -6, 12);
  w.killY = -30; w.buildLedges();
  const pl = new PA.Player(w); pl.reset({ x: 0, y: 0.05, z: 0.6, yaw: Math.PI });
  const r = run(pl, 3, (t, want, p) => { want.yaw = Math.PI; want.mz = p.onGround ? -sp : 0; want.grab[0] = want.grab[1] = !p.onGround; want.pitch = -0.3; });
  console.log('H6b back off edge, input', sp, ': mode', pl.mode, 'eye y', f(pl.eye.y), '|', smooth(r.log, r.events), '|', ev(r));
}

// H7: jump + grab a ledge 2.9 m up from standing, then mantle
{
  const w = new PA.World();
  w.add(-5, -1, 0, 5, 0, 10);
  w.add(-5, 0, -6, 5, 2.9, 0);
  w.killY = -30; w.buildLedges();
  const pl = new PA.Player(w); pl.reset({ x: 0, y: 0.05, z: 0.5, yaw: 0 });
  const r = run(pl, 4, (t, want, p) => {
    want.pitch = 0.9; want.jump = t > 0.3 && t < 0.6; want.grab[0] = want.grab[1] = t > 0.3 && p.mode !== 'mantle'; want.mz = t > 0.3 ? 1 : 0;
    if (p.onGround && p.pos.y > 2.5 && t > 1) return 'stop';
  });
  console.log('H7 jump-grab-mantle: y', f(pl.pos.y), 'mode', pl.mode, '|', smooth(r.log, r.events), '|', ev(r));
}
