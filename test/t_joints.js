// The climber's joints, over every frame of standing, walking, running, jumping, falling, landing and rolling,
// climbing a wall of edges, topping out and running a wall: no hip, knee, shoulder or elbow drawn past what a body's
// does (src/joints.js), no bone of another length, no limb that jumps from one place to another between two frames.
// REPORT=1 prints the worst of each situation.
'use strict';
const { Rig, wallWorld, PA, THREE } = require('./rig');
// (on Ember's build: t_leg.js and t_arm.js go over the plain one)
for (const f of ['climberPaint', 'ledge', 'climberHead', 'emberHead', 'emberKit', 'climbers']) require('../src/' + f + '.js');
PA.Body.FORM = PA.Climbers.forms.ember;
const D = PA.BODY, deg = (r) => (r * 180) / Math.PI;
let fails = 0;
const by = {};
const V = () => new THREE.Vector3();
const K = V(), A = V(), H = V();
function look(rig, tag) {
  const B = rig.body, t = by[tag] || (by[tag] = { n: 0, leg: 0, legBad: 0, arm: 0, armBad: 0, bone: 0, held: 0, heldBad: 0, jerk: 0 });
  t.n++;
  B.legs.forEach((g, i) => {
    H.copy(g.hip); K.copy(g.knee); A.copy(g.pos);
    const Q = B.pelvis0 || B.pelvis.quaternion;
    t.bone = Math.max(t.bone, Math.abs(H.distanceTo(K) - D.thigh), Math.abs(K.distanceTo(A) - D.shin));
    const o = PA.Joints.legFit(H, K, A, Q, g.s, D.thigh, D.shin, true);
    t.leg = Math.max(t.leg, deg(o.over)); if (deg(o.over) > 1) t.legBad++;
    // (how far a knee moves against the pelvis in a frame)
    const k = g.knee.clone().sub(g.hip).applyQuaternion(Q.clone().invert());
    if (g.k_ && rig.time - g.t_ < 0.02) t.jerk = Math.max(t.jerk, k.distanceTo(g.k_));
    g.k_ = k; g.t_ = rig.time;
  });
  rig.hands.hands.forEach((h, i) => {
    H.copy(rig.hands.S[i]); K.copy(h.E); A.copy(h.pos);
    const o = PA.Joints.armFit(H, K, A, B.chest0 || B.chest.quaternion, h.side, 0.31, 0.29, true), held = rig.pl.hands[i].state === 'grip', d = deg(o.over);
    if (held) { t.held = Math.max(t.held, d); if (d > 1) t.heldBad++; } else { t.arm = Math.max(t.arm, d); if (d > 1) t.armBad++; }
  });
}
const go = (rig, tag, s, ctrl) => rig.run(s, ctrl, () => look(rig, tag));
const flat = () => { const w = new PA.World(); w.add(-60, -1, -60, 60, 0, 60, { kind: 'ground' }); w.add(-3, 0, 6, 3, 5.5, 20, { kind: 'wall' }); w.killY = -30; w.buildLedges(); return w; };
for (const first of [false, true]) {
  const v = first ? 'eye ' : '';
  const rig = new Rig(flat(), { x: 10, y: 0.02, z: 20, yaw: 0 }, { first });
  go(rig, v + 'stand', 1.5);
  go(rig, v + 'walk', 2, (t, w) => { w.mz = 1; });
  go(rig, v + 'walk aside, back', 2, (t, w) => { w.mz = t > 1 ? -1 : 0; w.mx = t < 1.4 ? 1 : 0; });
  go(rig, v + 'run', 2.5, (t, w) => { w.mz = 1; w.mx = 0; w.run = true; });
  go(rig, v + 'run and turn', 2.5, (t, w) => { w.yaw = 2 * Math.sin(3 * t); });
  go(rig, v + 'jump', 2.4, (t, w) => { w.jump = t % 0.8 < 0.2; });
  go(rig, v + 'slide, crouch', 2, (t, w) => { w.jump = false; w.crouch = t > 0.3; w.run = t < 1; });
  // off a high ledge: the fall, the landing with a roll and without
  for (const roll of [true, false]) {
    const r = new Rig(flat(), { x: 0, y: 5.52, z: 11, yaw: 0 }, { first });
    go(r, v + (roll ? 'fall, roll' : 'fall, land'), 3.2, (t, w, pl) => { w.mz = 1; w.run = true; w.crouch = roll && !pl.onGround && pl.vel.y < -11.5; });
    if (r.pl.mode === 'dead') { console.log('FAIL the fall killed'); fails++; }
  }
}
// up a wall of edges, the way t_arm.js climbs it: each hand in turn to the next hold up on its own side
for (const seed of [0, 1, 2]) for (const first of [false, true]) {
  const holds = [];
  for (let r = 0; r < 12; r++) for (let c = -3; c <= 3; c++) holds.push({ x: c * 0.45 + ((r + seed) % 2) * 0.2 + 0.09 * Math.sin(r * 7 + c * 3 + seed), y: 0.5 + r * 0.42, w: 0.26, d: [0.12, 0.06, 0.028][(r * (1 + seed) + c + 9) % 3] });
  const rig = new Rig(wallWorld(holds, { top: 5.4 }), { x: 0, y: 0.05, z: 0.5, yaw: 0 }, { first }), pl = rig.pl, tag = (first ? 'eye ' : '') + 'climb';
  const take = (k, q) => {
    go(rig, tag, 0.25, () => { rig.lookAt(q.x, q.y + 0.02, 0.1); });
    const g = pl.findGrip(pl.hands[k], true, true);
    if (!g || Math.abs(g.y - q.y) > 0.01 || Math.abs(g.x - q.x) > 0.14) return false;
    go(rig, tag, 0.7, (t, w) => { rig.lookAt(q.x, q.y + 0.02, 0.1); w.grab[k] = t < 0.05; });
    return pl.hands[k].state !== 'free';
  };
  const near = (k, x, y, o) => holds.filter((q) => !o || ((q.x - o.x) * pl.hands[k].side > 0.08 && Math.abs(q.y - o.y) < 0.6)).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).slice(0, 4);
  let top = 0;
  for (let n = 0; n < 16; n++) {
    const k = n % 2, h = pl.hands[k], o = pl.hands[1 - k];
    pl.stamina = 1;
    if (pl.mode !== 'hang') { for (const j of [0, 1]) for (const q of near(j, pl.eye.x + (j ? 0.25 : -0.25), pl.eye.y + 0.45)) if (take(j, q)) break; continue; }
    if (o.state === 'grip' && h.state === 'grip') go(rig, tag, 0.1, (t, w) => { w.grab[k] = t < 0.05; });
    if (o.hold) for (const q of near(k, o.hold.x + h.side * (0.3 + 0.1 * Math.sin(n * 2 + seed)), o.hold.y + 0.4, o.hold)) if (take(k, q)) break;
    go(rig, tag, 0.7, (t, w) => { w.mz = 1; w.mx = n % 5 === 0 ? 0.5 : 0; });
    go(rig, tag, 0.3, (t, w) => { w.mz = n % 4 ? 0 : -1; w.mx = 0; });
    rig.want.mz = rig.want.mx = 0;
    top = Math.max(top, pl.pos.y);
  }
  if (top < 1.2) { console.log('FAIL climb', seed, first, 'got no higher than', top.toFixed(2)); fails++; }
  // and let go of everything
  go(rig, (first ? 'eye ' : '') + 'let go', 0.5, (t, w) => { w.crouch = t < 0.1; });
}
// hanging from a roof's lip with nothing for the feet, over the top of it, and along a wall
for (const first of [false, true]) {
  const v = first ? 'eye ' : '';
  const rig = new Rig(wallWorld([], { top: 2.1 }), { x: 0, y: 0.05, z: 0.5, yaw: 0 }, { first });
  for (const k of [0, 1]) go(rig, v + 'top out', 0.7, (t, w) => { rig.lookAt(k ? 0.2 : -0.2, 2.1, 0); w.grab[k] = t > 0.2 && t < 0.25; });
  go(rig, v + 'top out', 4, (t, w) => { w.yaw = 0; w.pitch = 0.2; w.mz = 1; });
  const w2 = new PA.World(); w2.add(-60, -1, -60, 60, 0, 60); w2.add(-20, 0, -6, 20, 4, 0, { kind: 'wall' }); w2.killY = -30; w2.buildLedges();
  const r2 = new Rig(w2, { x: -9, y: 0.02, z: 0.9, yaw: -Math.PI / 2 + 0.25 }, { first });
  let j = -1;
  go(r2, v + 'wall-run', 3.4, (t, w, p) => { w.run = true; w.mz = 1; if (j < 0 && p.pos.x > -4.5) j = t; w.jump = j >= 0 && t - j < 0.15; });
  const r3 = new Rig(wallWorld([], { top: 1.95 }), { x: 0, y: 0.02, z: 6, yaw: 0 }, { first });
  j = -1;
  go(r3, v + 'catch', 3.2, (t, w, p) => { w.run = true; w.mz = 1; if (j < 0 && p.pos.z < 1.25) j = t; w.jump = j >= 0 && t - j < 0.18; });
}
// a tap of Ctrl as the feet come down running is a roll over the shoulder off any jump: once right over, the lowest of the body on the
// ground, and up on the feet again still running; held down it is a slide, as it was
for (const tap of [true, false]) {
  const rig = new Rig(flat(), { x: 10, y: 0.02, z: 40, yaw: 0 }, { first: false }), B = rig.body;
  let over = 0, under = 9, rolled = false, slid = false, end = 0;
  rig.run(3, (t, w) => { w.mz = 1; w.run = true; w.jump = t > 1.2 && t < 1.4; w.crouch = tap ? t > 1.75 && t < 1.8 : t > 1.75 && t < 2.2; }, (m, t) => {
    slid = slid || rig.pl.sliding;
    if (B.rollU < 1) { rolled = true; const up = V().set(0, 1, 0).applyQuaternion(B.chest.quaternion).y; if (up < -0.6) over++; for (const o of [B.head, B.chest, B.pelvis]) under = Math.min(under, o.position.y); }
    end = V().set(0, 1, 0).applyQuaternion(B.chest.quaternion).y;
  });
  const ok = tap ? rolled && over >= 5 && under > 0.05 && under < 0.3 && end > 0.9 && rig.pl.vel.length === undefined && Math.hypot(rig.pl.vel.x, rig.pl.vel.z) > 5 : !rolled && slid;
  if (!ok) { console.log('FAIL ' + (tap ? 'a tapped Ctrl should roll' : 'a held Ctrl should slide'), { rolled, over, under, end, slid }); fails++; }
}
// a hold low across the body, further than the arm goes: the hand comes off it, the other holds on
{
  const holds = [{ x: -0.2, y: 2.3, w: 0.24, d: 0.12 }, { x: 0.25, y: 0.6, w: 0.18, d: 0.07 }, { x: -0.3, y: 0.75, w: 0.18, d: 0.07 }];
  const rig = new Rig(wallWorld(holds), { x: 0, y: 2.2 - PA.TUNE.hangEye, z: 0.43, yaw: 0 }, { first: false }), pl = rig.pl;
  pl.enterHang(); pl.hn.x = 0; pl.hn.z = 1;
  const L = pl.world.ledges.find((l) => l.nz === 1 && Math.abs(l.y - 2.3) < 0.01), h = pl.hands;
  h[0].hold = pl.makeHold(L, -0.2); h[0].state = 'grip'; h[0].seq++;
  rig.run(0.5);
  h[1].hold = Object.assign(pl.makeHold(L, -0.2), { x: -0.85, y: 1.55 }); h[1].state = 'grip'; h[1].seq++;
  rig.run(1.2);
  const slip = rig.events.filter((e) => e.type === 'slip');
  if (h[1].state === 'grip' || h[0].state !== 'grip' || pl.mode !== 'hang' || !slip.length) { console.log('FAIL a hold no arm goes to was kept', h[1].state, h[0].state, pl.mode, rig.hands.hands[1].strain, slip); fails++; }
}
const f = (x, n = 0) => x.toFixed(n).padStart(6);
if (process.env.REPORT) console.log('situation'.padEnd(24) + 'frames  leg°  bad%  arm°  bad%  held° bad%  knee step');
for (const k of Object.keys(by)) {
  const t = by[k];
  if (process.env.REPORT) console.log(k.padEnd(24) + f(t.n) + f(t.leg) + f((50 * t.legBad) / t.n) + f(t.arm) + f((50 * t.armBad) / t.n) + f(t.held) + f((50 * t.heldBad) / t.n) + f(t.jerk, 2));
  // (an empty hand pushed back out of the rock may be a moment a little past; one that holds may be, till it lets go: a
  // hold that asks for more is lost in a quarter of a second, player.js armStrain)
  const bad = [t.leg > 2 && 'a leg ' + t.leg.toFixed(0) + '° past a joint', (t.arm > 15 || t.armBad > 0.02 * t.n) && 'an arm ' + t.arm.toFixed(0) + '° past a joint', t.jerk > 0.56 && 'a knee went ' + t.jerk.toFixed(2) + ' m in a frame', (t.held > 25 || t.heldBad > 0.08 * t.n) && 'an arm that holds ' + t.held.toFixed(0) + '° past a joint', t.bone > 0.004 && 'a leg bone ' + t.bone.toFixed(3) + ' m out'].filter(Boolean);
  if (bad.length) { console.log('FAIL ' + k + ': ' + bad.join(', ')); fails++; }
}
console.log(fails ? fails + ' FAILED' : 'every joint within what a body does');
process.exitCode = fails ? 1 : 0;
