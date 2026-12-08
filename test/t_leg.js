// The legs, measured as a body: standing at a wall, climbing it on edges and on bare rock, going across and down,
// hanging under a roof, and on the mountain itself. No bone may change length, no knee fold tighter nor ankle bend
// further than one does. On the wall a foot that is on a place stays on it, and is not in the rock; the feet step
// one at a time (but for the moment of a hard pull), off the rock and back on rather than along it, go up with the
// body, and are still when the body is; and with nothing for them the legs hang.
// VERBOSE=1 prints every frame that fails.
'use strict';
const { Rig, wallWorld, PA } = require('./rig');
let fails = 0;
const VERBOSE = !!process.env.VERBOSE;
const LIM = { bone: 0.004, fold: 0.235, up: 33, dn: 58, off: 0.03, offFrames: 12, deep: 0.03, deepFrames: 6 };
const BONE = 0.38;

class Tally {
  constructor(rock) {
    this.rock = rock !== false; // (on the mountain the rock may be anywhere the legs are: only the body's own limits count)
    this.n = 0; this.bone = 0; this.fold = 9; this.up = 0; this.dn = 0; this.off = 0; this.deep = 0; this.bad = 0;
    this.steps = 0; this.both = 0; this.on = 0; this.hung = 0; this.hang = 0;
    this.offRun = [0, 0]; this.deepRun = [0, 0]; this.was = [false, false]; this.slide = 0; this.toe = [null, null];
    this.high = 9; this.apart = 0; this.apartLong = 0;
  }
  add(rig, legs, t, tag) {
    const hang = rig.pl.mode === 'hang';
    let stepping = 0;
    legs.forEach((m, i) => {
      this.n++;
      this.bone = Math.max(this.bone, Math.abs(m.th - BONE), Math.abs(m.sh - BONE)); this.fold = Math.min(this.fold, m.fold);
      this.up = Math.max(this.up, -m.ankle); this.dn = Math.max(this.dn, m.ankle);
      let bad = Math.abs(m.th - BONE) > LIM.bone || Math.abs(m.sh - BONE) > LIM.bone || m.fold < LIM.fold || -m.ankle > LIM.up || m.ankle > LIM.dn;
      if (hang && this.rock) {
        // (a foot may be a moment coming onto its place, or brush the rock in a step; what it may not do is stay so)
        this.offRun[i] = m.off > LIM.off ? this.offRun[i] + 1 : 0; this.deepRun[i] = m.deep > LIM.deep ? this.deepRun[i] + 1 : 0;
        this.off = Math.max(this.off, m.off); this.deep = Math.max(this.deep, m.deep);
        if (this.offRun[i] > LIM.offFrames || this.deepRun[i] > LIM.deepFrames) bad = true;
      }
      // (a stepping toe that goes along the face of the wall, z = 0, within a finger of the rock is dragged over it)
      const p = this.toe[i];
      if (hang && this.rock && m.stepping && m.near && m.at !== 'ground' && p) this.slide += Math.hypot(m.toe.x - p.x, m.toe.y - p.y);
      this.toe[i] = m.toe;
      if (hang) {
        if (m.stepping) stepping++;
        if (m.stepping && !this.was[i]) this.steps++;
        if (m.on) this.on++; else if (!m.at) this.hung++;
      }
      this.was[i] = hang && m.stepping;
      if (bad) { this.bad++; if (VERBOSE) console.log('   bad', tag || '', rig.pl.mode, i ? 'R' : 'L', 't', t.toFixed(2), 'bone', (m.th - BONE).toFixed(3), (m.sh - BONE).toFixed(3), 'fold', m.fold.toFixed(2), 'ankle', m.ankle.toFixed(0), 'off', m.off.toFixed(3), 'deep', m.deep.toFixed(3), JSON.stringify(m.parts), m.at, m.stepping ? 'stepping' : ''); }
    });
    if (hang) { this.hang++; if (stepping > 1) this.both++; }
    // (a foot on the rock is under its hip, not folded up beside it; and where the sim has the feet on a ledge the body
    // has a foot on one, or on its way to one, but for a moment)
    if (hang) for (const g of rig.body.legs) if (g.at && g.at.kind !== 'ground' && g.step <= 0) this.high = Math.min(this.high, g.hip.y - g.pos.y);
    // (a foot the body has on the ground counts where that ground is the top the sim stands on)
    const onTop = (a) => rig.pl.footBoxes.some((b) => Math.abs(a.y - b.y1) < 0.02 && a.x > b.x0 - 0.05 && a.x < b.x1 + 0.05 && a.z > b.z0 - 0.05 && a.z < b.z1 + 0.05);
    this.apart = hang && rig.pl.feet === 'ledge' && !rig.body.legs.some((g) => g.at && (g.at.kind === 'edge' || (g.at.kind === 'ground' && onTop(g.at)))) ? this.apart + 1 : 0;
    if (this.apart > 24) this.apartLong++;
  }
  report(title) {
    const f = (x, n) => x.toFixed(n === undefined ? 0 : n);
    console.log(title + ': ' + this.n + ' leg-frames; bone ' + f(this.bone, 3) + ', fold ' + f(this.fold, 2) + ', ankle up ' + f(this.up) + ' down ' + f(this.dn)
      + (this.rock ? ', off ' + f(this.off, 3) + ', deep ' + f(this.deep, 3) + ', dragged ' + f(this.slide, 2) + ' m' : '') + ', highest foot ' + (this.high < 9 ? f(this.high, 2) + ' m under its hip' : '-') + ', off a ledge the sim stands on ' + this.apartLong + ' frames; steps ' + this.steps + ', both at once ' + this.both + '; bad ' + this.bad);
    // (a foot is lifted off the rock before it goes anywhere, and comes in onto its place: it is not dragged up the face)
    if (this.rock && this.slide > 0.002 * this.steps + 0.01) { console.log('FAIL: stepping feet were dragged ' + f(this.slide, 2) + ' m over the rock in ' + this.steps + ' steps'); fails++; }
    // (both feet off the rock at once: only for the moment the body is hauled up faster than one foot can follow)
    if (this.both > 0.02 * this.hang) { console.log('FAIL: both feet stepped at once in ' + this.both + ' of ' + this.hang + ' frames'); fails++; }
    if (this.high < 0.1) { console.log('FAIL: a foot on the rock rode up to ' + f(this.high, 2) + ' m under its hip'); fails++; }
    if (this.apartLong > 0.01 * this.hang) { console.log('FAIL: no foot was on the ledge the sim stands on for ' + this.apartLong + ' frames past the first 0.4 s'); fails++; }
    return this.bad;
  }
}

function watch(rig, T, seconds, ctrl, tag) {
  let t0 = 0;
  rig.run(seconds, ctrl, (ms, t) => { T.add(rig, rig.legs(), t, tag); t0 = t; });
}
const need = (ok, what) => { if (!ok) { console.log('FAIL: ' + what); fails++; } };

// up a wall by its holds: look at one, click, and when both hands are on, climb
function ascend(rig, T, holds, moves, each) {
  const pl = rig.pl, hold = (h) => (h.state !== 'free' && h.hold ? h.hold : null);
  const take = (k, q) => {
    watch(rig, T, 0.25, () => { rig.lookAt(q.x, q.y + 0.02, 0.1); });
    const g = pl.findGrip(pl.hands[k], true, true);
    if (!g || Math.abs(g.y - q.y) > 0.01 || Math.abs(g.x - q.x) > 0.14) return false;
    watch(rig, T, 0.6, (t, want) => { rig.lookAt(q.x, q.y + 0.02, 0.1); want.grab[k] = t < 0.05; });
    return pl.hands[k].state !== 'free';
  };
  const next = (k, wx, wy, o) => holds.filter((q) => !o || ((q.x - o.x) * pl.hands[k].side > 0.1 && q.y <= o.y + 0.55 && q.y >= o.y - 0.45))
    .sort((a, b) => Math.hypot(a.x - wx, (a.y - wy) * 1.5) - Math.hypot(b.x - wx, (b.y - wy) * 1.5)).slice(0, 5);
  for (let step = 0; step < moves; step++) {
    const k = step % 2, h = pl.hands[k], o = pl.hands[1 - k];
    pl.stamina = 1; // (this is about how the legs move, not how long the arms last)
    if (pl.mode !== 'hang') {
      watch(rig, T, 0.5, (t, want) => { want.mz = 0; want.mx = 0; });
      for (let j = 0; j < 2; j++) for (const q of next(j, pl.eye.x + (j ? 0.25 : -0.25), pl.eye.y + 0.4, hold(pl.hands[1 - j]))) if (take(j, q)) break;
      continue;
    }
    watch(rig, T, 0.6, () => (o.state === 'grip' ? 'stop' : undefined));
    if (o.state !== 'grip') continue;
    const from = hold(h);
    if (from) watch(rig, T, 0.1, (t, want) => { want.grab[k] = t < 0.05; });
    const oh = hold(o);
    if (!oh) continue;
    // pull up on the other hand first, as a climber does before reaching high
    const up = next(k, oh.x + h.side * 0.34, Math.max(oh.y, from ? from.y : 0) + 0.3, oh);
    if (up.length && up[0].y > oh.y + 0.2) watch(rig, T, 0.45, (t, want) => { want.mz = 1; rig.lookAt(up[0].x, up[0].y + 0.02, 0.1); });
    rig.want.mz = 0;
    for (const q of up) if (take(k, q)) break;
    each(step);
  }
}

// a wall of edges (feet find them) or a wall with a few big holds and bare rock between (feet smear)
function wall(first, bare) {
  const holds = [];
  if (bare) for (let r = 0; r < 9; r++) for (let c = -1; c <= 1; c++) holds.push({ x: c * 0.5 + (r % 2) * 0.25, y: 1.9 + r * 0.5, w: 0.3, d: 0.1 });
  else for (let r = 0; r < 9; r++) for (let c = -3; c <= 3; c++) holds.push({ x: c * 0.45 + (r % 2) * 0.2, y: 1.7 + r * 0.42, w: 0.26, d: [0.12, 0.06, 0.028][(r + c + 9) % 3] });
  const rig = new Rig(wallWorld(holds, { top: 7.0 }), { x: 0, y: 0.05, z: 0.5, yaw: 0 }, { first }), pl = rig.pl, B = rig.body;
  const T = new Tally(), name = (bare ? 'bare wall' : 'wall of edges') + ', ' + (first ? 'through the eye' : 'from behind');
  watch(rig, T, 1, () => {});
  let top = 0, still = 0, onEdge = 0, rests = 0, low = 1e9, moves = 0;
  ascend(rig, T, holds, 14, (step) => {
    moves++;
    // as high as the arms let the body go; across; down a little; and then stay
    watch(rig, T, 0.9, (t, want) => { want.mz = 1; want.mx = 0; });
    watch(rig, T, 0.5, (t, want) => { want.mz = 0; want.mx = step % 4 < 2 ? 0.6 : -0.6; });
    watch(rig, T, 0.25, (t, want) => { want.mz = -1; want.mx = 0; });
    rig.want.mz = 0; rig.want.mx = 0;
    // (on bare rock the body sags on its arms, and the feet go down with it; on edges it stays, and so must they)
    watch(rig, T, 1.2, () => {});
    const s0 = T.steps;
    watch(rig, T, 0.8, () => {});
    if (pl.mode === 'hang' && (pl.feet === 'ledge' || pl.feet === 'ground')) { rests++; still += T.steps - s0; for (const g of B.legs) if (g.at && g.at.kind === 'edge') onEdge++; }
    if (pl.mode === 'hang') for (const g of B.legs) if (g.at && g.step <= 0) low = Math.min(low, g.hip.y - g.pos.y);
    top = Math.max(top, pl.pos.y);
  });
  const bad = T.report(name + ': climbed to ' + top.toFixed(2) + ' m');
  need(top > 2.2, name + ': the climb got no higher than ' + top.toFixed(2));
  need(T.steps >= 12, name + ': the feet took only ' + T.steps + ' steps on the way up');
  // (each move is up, across and down again: two or three steps for each of those, not a shuffle)
  need(T.steps <= 11 * moves + 8, name + ': the feet took ' + T.steps + ' steps in ' + moves + ' moves: they do not stay where they are put');
  need(T.on > T.hang * 1.5, name + ': the feet were on the rock for only ' + T.on + ' of ' + T.hang * 2 + ' leg-frames');
  need(low > 0.2, name + ': a foot was left ' + low.toFixed(2) + ' m under its hip (it should have stepped down)');
  if (!bare) {
    need(still === 0, name + ': the feet took ' + still + ' steps while the body was still');
    need(onEdge >= rests, name + ': with edges all about, the feet were on them only ' + onEdge + ' times in ' + rests + ' rests');
  }
  return bad;
}

// a rail on the lip of a roof, with nothing under it: the legs hang, and swing when the body goes along
function roof() {
  const w = new PA.World();
  w.add(-20, -6, -6, 20, -5, 20);
  w.add(-20, -5, 0.75, 20, 0, 20); // (a shelf to stand on and reach the rail from; under the rail, a pit)
  w.add(-20, 1.4, -6, 20, 6, 0, { kind: 'wall' });
  w.add(-3, 1.62, 0, 3, 1.7, 0.12, { thin: true, kind: 'hold' });
  w.killY = -30; w.buildLedges();
  const rig = new Rig(w, { x: 0, y: 0.05, z: 0.95, yaw: 0 }, { first: false }), pl = rig.pl, B = rig.body, T = new Tally();
  watch(rig, T, 0.6, () => {});
  for (const k of [0, 1]) watch(rig, T, 0.9, (t, want) => { rig.lookAt(k ? 0.18 : -0.18, 1.72, 0.12); want.grab[k] = t > 0.3 && t < 0.35; });
  need(pl.mode === 'hang', 'the roof: the rail was not taken (' + pl.mode + ')');
  if (pl.mode === 'hang') {
    watch(rig, T, 1.6, () => {});
    need(pl.feet === 'none', 'the roof: the sim found footing under it (' + pl.feet + ')');
    need(B.legs.every((g) => !g.at), 'the roof: a foot is on something (' + B.legs.map((g) => (g.at ? g.at.kind : '-')).join(', ') + ')');
    const hung = B.legs.map((g) => g.hip.y - g.pos.y);
    need(hung.every((d) => d > 0.55), 'the roof: the legs do not hang down (' + hung.map((d) => d.toFixed(2)).join(', ') + ' under the hips)');
    // along the rail: the feet trail behind the hips, then swing back under
    let lag = 0;
    watch(rig, T, 0.5, (t, want) => { want.mx = 1; });
    for (const g of B.legs) lag = Math.max(lag, g.hip.x - g.pos.x);
    rig.want.mx = 0;
    watch(rig, T, 1.5, () => {});
    need(lag > 0.04, 'the roof: the legs did not swing behind the body as it went along (' + lag.toFixed(3) + ' m)');
  }
  return T.report('a rail on the lip of a roof');
}

// on the mountain: the legs' own limits hold whatever the rock is doing
function mountain(seed) {
  const { findHangSpot } = require('./spot');
  const hg = findHangSpot(seed);
  if (!hg) { console.log('FAIL: no wall found on seed', seed); fails++; return 0; }
  const T = new Tally(false);
  const R = new PA.Region(seed); R.update(hg.x, hg.z, Infinity);
  const rig = new Rig(R.world, { x: hg.x, y: hg.y + 0.02, z: hg.z, yaw: hg.yaw }, { first: false }), pl = rig.pl;
  watch(rig, T, 1, (t, want) => { want.mz = 0; });
  const lx = hg.x - Math.sin(hg.yaw) * 0.42, lz = hg.z - Math.cos(hg.yaw) * 0.42, rx = Math.cos(hg.yaw), rz = -Math.sin(hg.yaw);
  for (const k of [0, 1]) watch(rig, T, 1.0, (t, want) => { rig.lookAt(lx + (k ? 1 : -1) * rx * 0.12, hg.ly, lz + (k ? 1 : -1) * rz * 0.12); want.grab[k] = t >= 0.2 && t < 0.25; });
  need(pl.mode === 'hang', 'the mountain: the wall on seed ' + seed + ' was not taken');
  for (const [sec, mz, mx] of [[0.9, 1, 0], [0.8, 0, 0], [0.75, 0, 1], [0.7, 0, 0], [0.45, -1, 0], [0.9, 0, 0], [0.9, 0, -1], [0.6, 0, 0], [0.9, 1, 0], [0.8, 0, 0], [1.2, -1, 0], [1, 0, 0]]) {
    pl.stamina = 1;
    watch(rig, T, sec, (t, want) => { want.mz = mz; want.mx = mx; });
  }
  // and off it, to the ground, and a walk
  watch(rig, T, 0.2, (t, want) => { want.mz = 0; want.mx = 0; want.grab[0] = want.grab[1] = t < 0.05; });
  watch(rig, T, 1.5, (t, want) => { want.mz = -1; });
  return T.report('the mountain (seed ' + seed + ')');
}

let bad = 0;
bad += wall(true, false);
bad += wall(false, false);
bad += wall(false, true);
bad += roof();
bad += mountain(7);
bad += mountain(3);
if (bad) { console.log('FAIL: ' + bad + ' leg-frames outside what a body does'); fails++; }
console.log(fails ? 'FAILED' : 'ok');
process.exit(fails ? 1 : 0);
