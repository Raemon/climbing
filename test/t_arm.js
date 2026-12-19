// The arms, measured as a body: through standing at a wall, taking holds, hanging, letting go, looking about with the
// free hand, moving it on, climbing, topping out, and climbing on the mountain itself, no bone may
// change length, no wrist or elbow may bend further than one does, no shoulder may leave the chest, a hand that holds
// must be on its hold, and no hand may be in the rock. And an empty hand only goes to the rock when clicked: looking at a
// hold marks it, but the hand stays at the side (standing) or low at rest (hanging) until the click. VERBOSE=1 prints every frame that fails.
'use strict';
const { Rig, wallWorld, PA, THREE } = require('./rig');
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || got === undefined ? '' : '  got ' + JSON.stringify(got))); if (!ok) fails++; };
const VERBOSE = !!process.env.VERBOSE;

// what a wrist, a forearm and a shoulder will do (degrees, metres)
const LIM = { ext: 75, flex: 75, uln: 38, rad: 24, sup: 95, pro: 90, bone: 0.004, girdle: 0.16, off: 0.03, offFrames: 12, deep: 0.02, elbowMin: 30 };
const UPPER = 0.31, FORE = 0.29;

class Tally {
  constructor() { this.by = {}; this.run = {}; }
  add(label, m) {
    const t = this.by[label] || (this.by[label] = { n: 0, ext: 0, flex: 0, uln: 0, rad: 0, sup: 0, pro: 0, bone: 0, girdle: 0, off: 0, deep: 0, elbowMin: 180, bad: 0 });
    t.n++;
    t.ext = Math.max(t.ext, m.ext); t.flex = Math.max(t.flex, -m.ext); t.uln = Math.max(t.uln, m.uln); t.rad = Math.max(t.rad, -m.uln);
    t.sup = Math.max(t.sup, m.sup); t.pro = Math.max(t.pro, -m.sup);
    t.bone = Math.max(t.bone, Math.abs(m.up - UPPER), Math.abs(m.fo - FORE));
    t.girdle = Math.max(t.girdle, m.girdle); t.off = Math.max(t.off, m.off); t.deep = Math.max(t.deep, m.deep);
    t.elbowMin = Math.min(t.elbowMin, m.elbow);
    // (a hand may be a moment coming onto a hold it has just taken, or be off one the body is still on its way to;
    // what it may not do is stay off it)
    const run = this.run[m.side] = m.off > LIM.off ? (this.run[m.side] || 0) + 1 : 0;
    const bad = m.ext > LIM.ext || -m.ext > LIM.flex || m.uln > LIM.uln || -m.uln > LIM.rad || m.sup > LIM.sup || -m.sup > LIM.pro ||
      Math.abs(m.up - UPPER) > LIM.bone || Math.abs(m.fo - FORE) > LIM.bone || m.girdle > LIM.girdle || run > LIM.offFrames || m.deep > LIM.deep || m.elbow < LIM.elbowMin;
    if (bad) t.bad++;
    return bad;
  }
  report(title) {
    console.log(title);
    const f = (x, n) => x.toFixed(n === undefined ? 0 : n).padStart(5);
    console.log('  state           frames   ext  flex   uln   rad   sup   pro  bone  grdl   off  deep elbow   bad');
    let bad = 0;
    for (const k of Object.keys(this.by).sort()) {
      const t = this.by[k];
      console.log('  ' + k.padEnd(15) + String(t.n).padStart(7) + ' ' + f(t.ext) + ' ' + f(t.flex) + ' ' + f(t.uln) + ' ' + f(t.rad) + ' ' + f(t.sup) + ' ' + f(t.pro) + ' ' + f(t.bone, 3) + ' ' + f(t.girdle, 2) + ' ' + f(t.off, 3) + ' ' + f(t.deep, 3) + ' ' + f(t.elbowMin) + ' ' + String(t.bad).padStart(5));
      bad += t.bad;
    }
    return bad;
  }
}

const label = (m) => (m.mode === 'hang' ? 'hang' : m.mode === 'loco' ? 'loco' : m.mode) + ':' + m.state;
function watch(rig, tally, seconds, ctrl, tag) {
  rig.run(seconds, ctrl, (ms, t) => {
    for (const m of ms) {
      const bad = tally.add((tag ? tag + ' ' : '') + label(m), m);
      if (bad && VERBOSE) console.log('   bad', tag || '', label(m), 'side', m.side, 't', t.toFixed(2), 'ext', m.ext.toFixed(0), 'uln', m.uln.toFixed(0), 'sup', m.sup.toFixed(0), 'bone', (m.up - UPPER).toFixed(3), (m.fo - FORE).toFixed(3), 'girdle', m.girdle.toFixed(2), 'off', m.off.toFixed(3), 'deep', m.deep.toFixed(3), 'elbow', m.elbow.toFixed(0), 'lean', rig.hands.hands[m.side > 0 ? 1 : 0].lean.toFixed(2), 'cls', rig.pl.hands[m.side > 0 ? 1 : 0].hold ? rig.pl.hands[m.side > 0 ? 1 : 0].hold.cls : '-');
    }
  });
}
// look at a spot, then click that hand's button
const click = (rig, tally, k, x, y, z, after, tag) => watch(rig, tally, 0.26 + after, (t, want) => { rig.lookAt(x, y, z); want.grab[k] = t >= 0.2 && t < 0.25; }, tag);

function wall(first) {
  // a wall of edges at many heights and offsets: jugs, half pads and fingertip edges
  const holds = [];
  for (let r = 0; r < 9; r++) for (let c = -3; c <= 3; c++) holds.push({ x: c * 0.45 + (r % 2) * 0.2, y: 1.7 + r * 0.42, w: 0.26, d: [0.12, 0.06, 0.028][(r + c + 9) % 3] });
  const w = wallWorld(holds, { top: 6.0 });
  const rig = new Rig(w, { x: 0, y: 0.05, z: 0.5, yaw: 0 }, { first });
  const T = new Tally();
  const at = (c, r) => [c * 0.45 + (r % 2) * 0.2, 1.7 + r * 0.42, 0.1];
  // standing before it, looking about: the hands come up toward what they could take
  watch(rig, T, 3, (t, want) => { want.yaw = Math.sin(t * 1.7) * 0.5; want.pitch = 0.3 + Math.sin(t * 1.1) * 0.4; }, 'stand');
  // both hands on, then one hand freed and swept about, placed, and so on up the wall
  const pl = rig.pl, hold = (h) => (h.state !== 'free' && h.hold ? h.hold : null);
  // look at a hold; if that hand could take it, click
  const take = (k, q) => {
    watch(rig, T, 0.25, () => { rig.lookAt(q.x, q.y + 0.02, 0.1); });
    const g = pl.findGrip(pl.hands[k], true, true);
    if (!g || Math.abs(g.y - q.y) > 0.01 || Math.abs(g.x - q.x) > 0.14) return false;
    watch(rig, T, 0.75, (t, want) => { rig.lookAt(q.x, q.y + 0.02, 0.1); want.grab[k] = t < 0.05; });
    return pl.hands[k].state !== 'free';
  };
  // the holds a hand might go to next, the likeliest first: near (wx, wy), on its own side of the other hand
  const next = (k, wx, wy, o) => holds.filter((q) => !o || ((q.x - o.x) * pl.hands[k].side > 0.1 && q.y <= o.y + 0.5 && q.y >= o.y - 0.45))
    .sort((a, b) => Math.hypot(a.x - wx, (a.y - wy) * 1.5) - Math.hypot(b.x - wx, (b.y - wy) * 1.5)).slice(0, 5);
  let top = 0;
  for (let step = 0; step < 14; step++) {
    const k = step % 2, h = pl.hands[k], o = pl.hands[1 - k];
    pl.stamina = 1; // (this is about how the arms move, not how long they last)
    if (pl.mode !== 'hang') {
      // on the ground (again): onto the lowest rows
      watch(rig, T, 0.5, (t, want) => { want.mz = 0; want.mx = 0; });
      for (let j = 0; j < 2; j++) for (const q of next(j, pl.eye.x + (j ? 0.25 : -0.25), pl.eye.y + 0.4, hold(pl.hands[1 - j]))) if (take(j, q)) break;
      continue;
    }
    // let go with it, once the other has hold
    watch(rig, T, 0.6, () => (o.state === 'grip' ? 'stop' : undefined));
    if (o.state !== 'grip') continue;
    const from = hold(h);
    if (from) watch(rig, T, 0.1, (t, want) => { want.grab[k] = t < 0.05; });
    // look about: the free hand follows the eye over the rock
    const y0 = rig.want.yaw;
    watch(rig, T, 1.8, (t, want) => { want.yaw = y0 + Math.sin(t * 2.9) * 0.9; want.pitch = 0.2 + Math.sin(t * 1.9 + 1) * 0.75; }, 'sweep');
    // and take the next one up, on its own side of the other
    const oh = hold(o);
    if (!oh) continue;
    for (const q of next(k, oh.x + h.side * 0.34, Math.max(oh.y, from ? from.y : 0) + 0.3, oh)) if (take(k, q)) break;
    // climb as high as the arms let the body go, lean out to a side, and hang back down a little
    watch(rig, T, 0.9, (t, want) => { want.mz = 1; want.mx = 0; });
    watch(rig, T, 0.4, (t, want) => { want.mz = 0; want.mx = step % 4 < 2 ? 0.6 : -0.6; });
    watch(rig, T, 0.25, (t, want) => { want.mz = -1; want.mx = 0; });
    rig.want.mz = 0; rig.want.mx = 0;
    top = Math.max(top, pl.pos.y);
    if (VERBOSE) console.log('  step', step, 'mode', pl.mode, 'feet', pl.pos.y.toFixed(2), pl.hands.map((q) => q.state + (q.hold ? '@' + q.hold.x.toFixed(2) + ',' + q.hold.y.toFixed(2) : '')).join(' '));
  }
  if (top < 2.2) { console.log('FAIL: the climb got no higher than', top.toFixed(2)); fails++; }
  const bad = T.report('wall, ' + (first ? 'through the eye' : 'from behind') + ': climbed to ' + top.toFixed(2) + ' m');
  return bad;
}

function topOut() {
  // a ledge to mantle onto, and a jump for an edge out of reach from the ground
  const w = new PA.World();
  w.add(-20, -1, 0, 20, 0, 20);
  w.add(-20, 0, -6, 20, 2.1, 0);
  w.add(-20, 0, -12, 20, 5.2, -4);
  w.add(-1, 2.75 - 0.08, -4, 1, 2.75 + 2.0, -3.88, { thin: true });
  w.killY = -30; w.buildLedges();
  const rig = new Rig(w, { x: 0, y: 0.05, z: 0.5, yaw: 0 }, { first: true });
  const T = new Tally();
  click(rig, T, 0, -0.2, 2.1, 0, 0.5); click(rig, T, 1, 0.2, 2.1, 0, 0.5);
  // (up onto the elbows first, then over)
  watch(rig, T, 5, (t, want) => { want.yaw = 0; want.pitch = 0.2; want.mz = 1; }, 'mantle');
  // walk on, run, jump, crouch
  watch(rig, T, 1.2, (t, want) => { want.mz = 1; want.run = t > 0.4; want.jump = t > 0.8 && t < 0.9; }, 'move');
  watch(rig, T, 0.8, (t, want) => { want.mz = 0; want.run = false; want.crouch = t < 0.5; }, 'move');
  rig.want.crouch = false;
  return T.report('top out and move: mode ' + rig.pl.mode + ' y ' + rig.pl.pos.y.toFixed(2));
}

// a running jump at a lip taller than the climber catches it: the fingers hooked over it while the body hangs, then
// up onto the forearms and over. The hands go over the corner of the lip, not through it.
function catchOver() {
  const w = new PA.World();
  w.add(-20, -1, -8, 20, 0, 20);
  w.add(-20, 0, -8, 20, 1.95, -3);
  w.killY = -30; w.buildLedges();
  const rig = new Rig(w, { x: 0, y: 0.05, z: 0.5, yaw: 0 }, { first: true });
  const T = new Tally();
  let deep = false;
  watch(rig, T, 3.2, (t, want) => { if (rig.pl.mt && rig.pl.mt.deep) deep = true; want.yaw = 0; want.pitch = 0.1; want.mz = deep && rig.pl.mode === 'loco' ? 0 : 1; want.run = !deep; want.jump = t > 0.62 && t < 0.72; if (process.env.VERBOSE && Math.round(t * 60) % 6 === 0) console.log(t.toFixed(2), rig.pl.mode, rig.pl.pos.y.toFixed(2), rig.pl.pos.z.toFixed(2)); }, 'catch');
  watch(rig, T, 0.5, (t, want) => { want.mz = 0; want.run = false; }, 'catch');
  if (!deep || rig.pl.pos.y < 1.9) { console.log('FAIL catch: the running jump did not catch the lip and pull over', deep, rig.pl.mode, rig.pl.pos.y.toFixed(2)); fails++; }
  return T.report('a running jump caught and pulled over: mode ' + rig.pl.mode + ' y ' + rig.pl.pos.y.toFixed(2));
}

// looking at a hold marks the one a click would give, but the hand stays down until the click sends it
function cursor() {
  const holds = [{ x: -0.25, y: 2.0, w: 0.26 }, { x: 0.25, y: 2.0, w: 0.26 }, { x: 0.3, y: 2.45, w: 0.26 }, { x: 0.8, y: 2.3, w: 0.26 }, { x: -0.3, y: 1.6, w: 0.26 }];
  const rig = new Rig(wallWorld(holds, { top: 6 }), { x: 0, y: 0.05, z: 0.5, yaw: 0 }, { first: true });
  const T = new Tally(), pl = rig.pl;
  const knuckles = (k) => { const H = rig.hands.hands[k]; return new THREE.Vector3(0, 0, -0.092).applyQuaternion(H.hand.quaternion).add(H.hand.position); };
  const down = (name, k, o) => {
    watch(rig, T, 0.7, () => { rig.lookAt(o.x, o.y + 0.03, 0.1); });
    const pre = pl.hands[k].pre, kn = knuckles(k), S = rig.body.sh[k], d = kn.distanceTo(new THREE.Vector3(o.x, o.y, 0));
    const ok = !!pre && Math.abs(pre.x - o.x) < 0.14 && Math.abs(pre.y - o.y) < 0.01 && d > 0.3 && kn.y < S.y - 0.2;
    console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got ' + JSON.stringify([pre && [pre.x, pre.y], d, kn.y - S.y])));
    if (!ok) fails++;
  };
  down('standing: an edge looked at is marked, and the left hand stays at the side', 0, holds[0]);
  down('standing: and another, still at the side', 0, holds[4]);
  click(rig, T, 0, -0.25, 2.03, 0.1, 0.6); click(rig, T, 1, 0.25, 2.03, 0.1, 0.6);
  watch(rig, T, 0.4, (t, want) => { rig.lookAt(0.25, 2.03, 0.1); want.grab[1] = t > 0.2 && t < 0.25; });
  // hanging, a hold looked at is the one a click would give, but the hand does not go up to it until then: it waits
  // low, or (to be seen, looking up) staged beside the head, out to its side and no higher than a little over it
  const waits = (name, k, o) => {
    watch(rig, T, 0.7, () => { rig.lookAt(o.x, o.y + 0.03, 0.1); });
    const pre = pl.hands[k].pre, H = rig.hands.hands[k], W = H.hand.position, hd = rig.body.head.position, d = Math.hypot(W.x - o.x, W.y - o.y);
    const ok = !!pre && Math.abs(pre.x - o.x) < 0.14 && Math.abs(pre.y - o.y) < 0.01 && d > 0.25 && W.y <= hd.y + PA.Hands.STAGE + 0.01;
    console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got ' + JSON.stringify([pre && [pre.x, pre.y], d, W.y - hd.y])));
    if (!ok) fails++;
  };
  waits('hanging: the freed right hand is set on the hold looked at, and waits short of it', 1, holds[2]);
  waits('hanging: and on the next one looked at', 1, holds[3]);
  click(rig, T, 1, 0.8, 2.33, 0.1, 0.6);
  const h = pl.hands[1], ok = h.state === 'grip' && Math.abs(h.hold.x - 0.8) < 0.14 && Math.abs(h.hold.y - 2.3) < 0.01;
  console.log((ok ? 'ok   ' : 'FAIL ') + 'hanging: a click puts it on that hold'); if (!ok) fails++;
  return T.report('the empty hand as the cursor');
}

// on the mountain itself (the saved tiles of seed 7 round a spot to hang from, test/fixtures): its blocks and lips, and
// a wall. (No scramble here: finding steep walkable ground with findScrambleSpot takes minutes; node test/probe.js
// test/p_scramble.js looks at that by eye.)
function mountain(seed) {
  const fixtures = require('./fixtures/make'), saved = fixtures.load('arm');
  const T = new Tally();
  const hg = seed === saved.seed ? saved.out.hang : require('./spot').findHangSpot(seed);
  if (!hg) { console.log('FAIL: no place found on seed', seed); fails++; return 0; }
  for (const first of [true, false]) {
    const R = seed === saved.seed ? fixtures.region('arm') : new PA.Region(seed, 'haar'); R.update(hg.x, hg.z, Infinity);
    const rig = new Rig(R.world, { x: hg.x, y: hg.y + 0.02, z: hg.z, yaw: hg.yaw }, { first }), pl = rig.pl;
    // look about at the rock, standing; then on with both hands
    watch(rig, T, 2.5, (t, want) => { want.yaw = hg.yaw + Math.sin(t * 1.9) * 0.8; want.pitch = hg.pitch * (0.5 + 0.5 * Math.sin(t * 1.3)); }, 'look');
    const lx = hg.x - Math.sin(hg.yaw) * 0.42, lz = hg.z - Math.cos(hg.yaw) * 0.42, rx = Math.cos(hg.yaw), rz = -Math.sin(hg.yaw);
    click(rig, T, 0, lx - rx * 0.12, hg.ly, lz - rz * 0.12, 0.7); click(rig, T, 1, lx + rx * 0.12, hg.ly, lz + rz * 0.12, 0.8);
    if (pl.mode !== 'hang') { console.log('FAIL: the wall on seed', seed, 'was not taken', first ? 'through the eye' : 'from behind'); fails++; continue; }
    // up, down and along; one hand off and all about the rock; back on; up
    watch(rig, T, 1.0, (t, want) => { want.mz = 1; });
    watch(rig, T, 0.8, (t, want) => { want.mz = -1; want.mx = 1; });
    watch(rig, T, 0.8, (t, want) => { want.mz = 0; want.mx = -1; });
    rig.want.mx = 0;
    for (const k of [1, 0]) {
      pl.stamina = 1;
      if (pl.mode !== 'hang' || pl.hands[1 - k].state !== 'grip') break;
      watch(rig, T, 0.1, (t, want) => { want.grab[k] = t < 0.05; });
      const y0 = rig.want.yaw;
      watch(rig, T, 3, (t, want) => { want.yaw = y0 + Math.sin(t * 2.3) * 1.2; want.pitch = 0.15 + Math.sin(t * 1.7 + 1) * 0.9; }, 'sweep');
      // (whatever it is over now, it takes)
      watch(rig, T, 0.8, (t, want) => { want.grab[k] = t < 0.05; });
      watch(rig, T, 0.8, (t, want) => { want.mz = 1; });
      rig.want.mz = 0;
    }
  }
  return T.report('the mountain (seed ' + seed + '): a wall');
}

// aiming at a hold is not yet going for it: hanging on the left hand, the right one waits by its resting spot, low and
// out to its own side, while the crosshair is on a hold beside the head, above it or in front of it (or, to be seen,
// is staged beside the head, out to its side and no more than STAGE over it). It is never within a head's radius of
// the head; only a click sends it up to the hold.
function aimWaiting(first) {
  const holds = [];
  for (let r = 0; r < 9; r++) for (let c = -3; c <= 3; c++) holds.push({ x: c * 0.45 + (r % 2) * 0.2, y: 1.7 + r * 0.42, w: 0.26, d: 0.12 });
  const rig = new Rig(wallWorld(holds, { top: 6 }), { x: 0, y: 0.05, z: 0.5, yaw: 0 }, { first: true }), pl = rig.pl, h = pl.hands[1], T = new Tally();
  const LIM_NEAR = 0.3, LIM_HIGH = PA.Hands.STAGE + 0.01, tag = first ? ', through the eye' : ', from behind';
  // the look that puts the crosshair on a spot of the wall (from behind, the camera stands back and to the right of the
  // eye and turns with the look, so this is searched for rather than aimed straight)
  const sight = (x, y, z) => {
    if (rig.first) return rig.lookAt(x, y, z);
    const e = rig.pl.eye, w = rig.want;
    let best = 9;
    for (let yaw = -1.2; yaw <= 1.2; yaw += 0.01) for (let p = -0.6; p <= 1.3; p += 0.01) {
      const cp = Math.cos(p), fx = -Math.sin(yaw) * cp, fy = Math.sin(p), fz = -Math.cos(yaw) * cp;
      const ax = e.x - 2 * fx + Math.cos(yaw) * 0.36, ay = e.y - 2 * fy + 0.3, az = e.z - 2 * fz - Math.sin(yaw) * 0.36, t = (z - az) / fz;
      const d = Math.hypot(ax + fx * t - x, ay + fy * t - y) + 0.01 * Math.abs(yaw);
      if (d < best) { best = d; w.yaw = yaw; w.pitch = p; }
    }
  };
  // onto two holds (through the eye, to be sure of which), the right let go, and then seen as asked
  click(rig, T, 0, -0.25, 2.14, 0.1, 0.6); click(rig, T, 1, 0.2, 2.14, 0.1, 0.6);
  watch(rig, T, 0.1, (t, want) => { want.grab[1] = t < 0.05; });
  rig.first = first;
  watch(rig, T, 0.6, (t, want) => { want.yaw = 0; want.pitch = 0.1; });
  if (pl.mode !== 'hang' || h.state !== 'free' || pl.hands[0].state !== 'grip') { console.log('FAIL aim while waiting: not hanging on the left hand', pl.mode, pl.hands.map((o) => o.state)); fails++; return 0; }
  const hd0 = rig.body.head.position.clone(), lx = pl.hands[0].hold.x;
  // the hold the right hand could take nearest a spot by the head (dx: to the right, dy: up)
  const near = (dx, dy) => holds.filter((o) => o.x > lx + 0.15).sort((a, b) => Math.hypot(a.x - hd0.x - dx, a.y - hd0.y - dy) - Math.hypot(b.x - hd0.x - dx, b.y - hd0.y - dy))[0];
  for (const [name, dx, dy] of [['beside', 0.3, 0], ['above', 0.1, 0.42], ['in front of', 0.05, 0]]) {
    const q = near(dx, dy);
    let close = 9, high = -9, aimed = 0, n = 0;
    rig.run(1.4, (t) => { if (Math.round(t * 60) % 15 === 0) sight(q.x, q.y + 0.02, q.z || 0.1); }, (ms) => {
      for (const m of ms) T.add('aim ' + label(m), m);
      if (h.state !== 'free' || pl.mode !== 'hang') return;
      if (++n < 20) return; // (a moment to come from wherever it was)
      if (h.pre && Math.abs(h.pre.x - q.x) < 0.14 && Math.abs(h.pre.y - q.y) < 0.01) aimed++;
      const W = ms[1].W, hd = rig.body.head.position;
      close = Math.min(close, W.distanceTo(hd)); high = Math.max(high, W.y - hd.y);
    });
    const ok = aimed > n * 0.6 && close >= LIM_NEAR && high <= LIM_HIGH;
    console.log((ok ? 'ok   ' : 'FAIL ') + 'free hand waiting, aimed at a hold ' + name + ' the head (' + (q.x - hd0.x).toFixed(2) + ' right, ' + (q.y - hd0.y).toFixed(2) + ' up)' + tag + ': nearest the head ' + close.toFixed(2) + ' m, highest ' + high.toFixed(2) + ' m from the head (aimed ' + aimed + ' of ' + n + ' frames)');
    if (!ok) fails++;
  }
  // and a click on the one above sends it up there
  const q = near(0.1, 0.42);
  sight(q.x, q.y + 0.02, 0.1);
  watch(rig, T, 0.9, (t, want) => { want.grab[1] = t >= 0.2 && t < 0.25; });
  const ok = h.state === 'grip' && Math.abs(h.hold.x - q.x) < 0.14 && Math.abs(h.hold.y - q.y) < 0.01;
  console.log((ok ? 'ok   ' : 'FAIL ') + 'free hand: a click on the hold above the head takes it' + tag + (ok ? '' : ' (' + h.state + ')'));
  if (!ok) fails++;
  return T.report('  (the arms meanwhile)');
}

// an empty hand on the wall is never by the head: hanging on one hand, pulling up, and moving across, it waits
// outside a hand's breadth round the head, and with nothing to go for it rests low, well below the head
function freeHand() {
  let bad = 0;
  const LIM_NEAR = 0.24, LIM_SIDE = 0.2, LIM_REST = -0.2;
  for (const rows of [9, 2]) for (const first of [false, true]) {
    const holds = [];
    for (let r = 0; r < rows; r++) for (let c = -3; c <= 3; c++) holds.push({ x: c * 0.45 + (r % 2) * 0.2, y: 1.7 + r * 0.42, w: 0.26, d: 0.12 });
    const rig = new Rig(wallWorld(holds, { top: 6 }), { x: 0, y: 0.05, z: 0.5, yaw: 0 }, { first }), pl = rig.pl, T = new Tally();
    click(rig, T, 0, -0.45, 2.14, 0.1, 0.6); click(rig, T, 1, 0.45, 2.14, 0.1, 0.6);
    watch(rig, T, 0.1, (t, want) => { want.grab[1] = t < 0.05; });
    if (pl.mode !== 'hang' || pl.hands[1].state !== 'free') { console.log('FAIL free hand: not hanging on one hand', pl.mode, pl.hands.map((h) => h.state)); fails++; continue; }
    let near = 9, high = -9, side = 9, n = 0, idle = 0;
    const each = (ms) => {
      for (const q of ms) T.add('rest ' + label(q), q);
      const m = ms[1], h = pl.hands[1], hd = rig.body.head.position;
      if (h.state !== 'free' || h.armed || pl.mode !== 'hang') { idle = 0; return; }
      n++; idle = h.pre ? 0 : idle + 1 / 60;
      near = Math.min(near, m.W.distanceTo(hd));
      // (beside the head or over it, as seen from behind: how far out to the side of it)
      const v = m.W.y - hd.y, u = Math.abs((m.W.x - hd.x) * Math.cos(pl.bodyYaw) - (m.W.z - hd.z) * Math.sin(pl.bodyYaw));
      if (v > -0.15 && v < 0.35) side = Math.min(side, u);
      if (idle > 0.6) high = Math.max(high, m.W.y - hd.y);
    };
    const pitch = rows > 2 ? 0.1 : 0.6; // (on the short wall, looking up at bare rock: nothing to go for)
    rig.run(1.5, (t, want) => { want.yaw = 0; want.pitch = pitch; }, each);
    rig.run(1.2, (t, want) => { want.mz = 1; }, each);
    rig.run(1.0, (t, want) => { want.mz = 0; want.mx = 1; }, each);
    rig.run(1.5, (t, want) => { want.mx = -1; }, each);
    rig.run(3.0, (t, want) => { want.mx = 0; want.yaw = Math.sin(t * 2.1) * 0.6; want.pitch = pitch + Math.sin(t * 1.3) * 0.3; }, each);
    const ok = n > 200 && near >= LIM_NEAR && side >= LIM_SIDE && high <= LIM_REST;
    console.log((ok ? 'ok   ' : 'FAIL ') + 'free hand ' + (rows > 2 ? 'among holds' : 'with nothing to go for') + (first ? ', through the eye' : ', from behind') + ': nearest the head ' + near.toFixed(2) + ' m, nearest beside or over it ' + (side < 9 ? side.toFixed(2) : '-') + ' m, highest at rest ' + (high > -9 ? high.toFixed(2) : '-') + ' m from the head (' + n + ' frames)');
    if (!ok) fails++;
    bad += T.report('  (the arms meanwhile)');
  }
  return bad;
}

// a hand that holds is not in front of the face either: hanging from one hand on a rail, the hand moved to just in
// front of the head, then pulling up past it, the body goes over to the other side of the hand, which comes by its own
// shoulder (as seen from behind: out to its side of the head) rather than in front of the face
function holdingHand() {
  let bad = 0;
  const LIM_FACE = 0.08, LIM_END = 0.12;
  for (const keep of [0, 1]) for (const first of [false, true]) {
    const rig = new Rig(wallWorld([{ x: 0, y: 2.14, w: 3, d: 0.12 }], { top: 6 }), { x: 0, y: 0.05, z: 0.5, yaw: 0 }, { first }), pl = rig.pl, T = new Tally();
    const k = keep, o = 1 - keep, s = pl.hands[k].side;
    click(rig, T, 0, -0.2, 2.14, 0.1, 0.6); click(rig, T, 1, 0.2, 2.14, 0.1, 0.6);
    watch(rig, T, 0.1, (t, want) => { want.grab[o] = t < 0.05; });
    // the holding hand over to just past the middle of the head, on the far side from its own
    watch(rig, T, 0.1, (t, want) => { want.grab[k] = t < 0.05; });
    click(rig, T, k, pl.eye.x - s * 0.05, 2.14, 0.1, 0.6);
    if (pl.mode !== 'hang' || pl.hands[k].state !== 'grip' || pl.hands[o].state !== 'free') { console.log('FAIL holding hand: not hanging on one hand', pl.mode, pl.hands.map((h) => h.state)); fails++; continue; }
    if (process.env.VERBOSE) console.log('   hold at', pl.hands[k].hold.x.toFixed(2), 'eye', pl.eye.x.toFixed(2), pl.eye.y.toFixed(2));
    let face = 9, end = 0, n = 0;
    rig.run(1.4, (t, want) => { want.mz = 1; want.yaw = 0; want.pitch = 0.1; }, (ms) => {
      for (const q of ms) T.add('hold ' + label(q), q);
      const m = ms[k], hd = rig.body.head.position, v = m.W.y - hd.y;
      const u = s * ((m.W.x - hd.x) * Math.cos(pl.bodyYaw) - (m.W.z - hd.z) * Math.sin(pl.bodyYaw));
      if (v > -0.15 && v < 0.2) { face = Math.min(face, u); n++; }
      end = u;
    });
    const ok = n > 5 && face >= LIM_FACE && end >= LIM_END;
    console.log((ok ? 'ok   ' : 'FAIL ') + 'holding ' + (k ? 'right' : 'left') + ' hand, pulling up' + (first ? ', through the eye' : ', from behind') + ': at face height out to its side of the head by ' + (face < 9 ? face.toFixed(2) : '-') + ' m at least (' + n + ' frames), at the top ' + end.toFixed(2) + ' m');
    if (!ok) fails++;
    bad += T.report('  (the arms meanwhile)');
  }
  return bad;
}

// a hand let go of out of sight comes to just inside the view, low on its own side, rather than resting unseen; and
// with nothing to take, a hand sent out is held ready before the chest rather than out at arm's length
function inSight() {
  const holds = [];
  for (let r = 0; r < 5; r++) for (let c = -3; c <= 3; c++) holds.push({ x: c * 0.45 + (r % 2) * 0.2, y: 1.7 + r * 0.42, w: 0.26, d: 0.12 });
  const T = new Tally();
  // whether hand k's knuckles are in the view
  const inView = (rig, k) => {
    const H = rig.hands.hands[k], v = new THREE.Vector3(0, 0, -0.09).applyQuaternion(H.hand.quaternion).add(H.hand.position).project(rig.cam);
    return Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1;
  };
  {
    const rig = new Rig(wallWorld(holds, { top: 6 }), { x: 0, y: 0.05, z: 0.5, yaw: 0 }, { first: true }), pl = rig.pl;
    click(rig, T, 0, -0.25, 2.14, 0.1, 0.6); click(rig, T, 1, 0.2, 2.14, 0.1, 0.6);
    // looking down and off to the left, the right hand is let go and left alone (where it would rest is out of sight)
    const look = () => rig.lookAt(-0.2, 1.5, 0.1);
    watch(rig, T, 0.5, look);
    watch(rig, T, 0.1, (t, want) => { look(); want.grab[1] = t < 0.05; });
    let seen = 0, n = 0;
    rig.run(1.2, look, (ms) => {
      for (const m of ms) T.add('sight ' + label(m), m);
      if (pl.hands[1].state !== 'free' || ++n <= 40) return;
      if (inView(rig, 1)) seen++;
    });
    // and kept there, as a hand is, while the view moves a little: it does not slide about with it
    const H = rig.hands.hands[1], S0 = rig.body.sh[1].clone(), off0 = H.tpos.clone().sub(S0);
    let drift = 0;
    rig.run(0.6, (t, want) => { look(); want.yaw += 0.06 * Math.sin(t * 9); want.pitch += 0.04 * Math.sin(t * 7); }, () => {
      drift = Math.max(drift, H.tpos.clone().sub(rig.body.sh[1]).distanceTo(off0));
    });
    check('and held still while the view moves about a little (' + drift.toFixed(3) + ' m)', drift < 0.03);
    check('a hand let go out of sight comes into view (' + seen + ' of ' + (n - 40) + ' frames)', pl.hands[1].state === 'free' && n > 60 && seen > (n - 40) * 0.9);
    // looking up the wall for the next hold, it is staged beside the head, out to its own side, where it is seen
    // (put back on and let go again, so it is not off to the chalk bag meanwhile)
    click(rig, T, 1, 0.2, 2.14, 0.1, 0.4);
    watch(rig, T, 0.1, (t, want) => { rig.lookAt(0.3, 2.55, 0.1); want.grab[1] = t < 0.05; });
    let up = 0, m = 0, low = 9, out = 9;
    rig.run(0.9, () => rig.lookAt(0.3, 2.55, 0.1), (ms) => {
      for (const q of ms) T.add('stage ' + label(q), q);
      if (++m <= 30 || (rig.hands.hands[1].chalk || 0) > 0.01) return;
      const W = rig.hands.hands[1].hand.position, hd = rig.body.head.position;
      if (inView(rig, 1)) up++;
      low = Math.min(low, hd.y + PA.Hands.STAGE + 0.01 - W.y); out = Math.min(out, (W.x - hd.x) * Math.cos(pl.bodyYaw) - (W.z - hd.z) * Math.sin(pl.bodyYaw));
    });
    check('looking up for the next hold, it is staged in view beside the head (' + up + ' of ' + (m - 30) + ' frames, out to its side ' + out.toFixed(2) + ' m)',
      m > 40 && up > (m - 30) * 0.8 && low >= 0 && out >= PA.Hands.HEAD_CLEAR - 0.02);
  }
  // standing, a hand sent out at the sky (nothing to take) is held ready before the chest
  const rig = new Rig(wallWorld([], { top: 0.01 }), { x: 0, y: 0.05, z: 3, yaw: 0 }, { first: true }), pl = rig.pl;
  let far = 0;
  watch(rig, T, 0.3, (t, want) => { want.pitch = 0.3; });
  watch(rig, T, 1.2, (t, want) => { want.grab[1] = t >= 0.1 && t < 0.15; }, 'ready');
  rig.run(0.6, () => {}, (ms) => {
    for (const m of ms) T.add('ready ' + label(m), m);
    const S = rig.body.sh[1], W = rig.hands.hands[1].hand.position;
    far = Math.max(far, Math.hypot(W.x - S.x, W.z - S.z));
  });
  check('a hand sent out at nothing is held ready, ' + far.toFixed(2) + ' m out from its shoulder', pl.hands[1].armed && far < 0.4);
  return T.report('a hand let go out of sight, and one held ready');
}

let bad = 0;
bad += inSight();
bad += holdingHand();
bad += freeHand();
bad += aimWaiting(false) + aimWaiting(true);
bad += cursor();
bad += mountain(7);
bad += wall(true);
bad += wall(false);
bad += topOut();
bad += catchOver();
console.log('frames outside what a body does:', bad);
if (bad) fails++;
console.log('fails', fails);
process.exit(fails ? 1 : 0);
