// Drive real input through the controller and measure the drawn skeleton.
// A wrist may rotate under load. The point where the fingers meet rock may not.
'use strict';
const assert = require('node:assert/strict');
const { Rig, wallWorld, PA, THREE } = require('./rig');
const { run } = require('./harness');
const T = PA.TUNE;
const spawn = { x: 0, y: 0, z: 6 };
function contact(r, arms, i) {
  return new THREE.Vector3(0, 0, -0.092).applyQuaternion(r.hands.hands[i].hand.quaternion).add(arms[i].W);
}

for (const first of [true, false]) for (const bar of [true, false]) {
  const w = new PA.World();
  w.add(-10, -2, -4, 10, -1, 10);
  if (!bar) w.add(-10, -1, -4, 10, 7, 0);
  w.add(-4, 2.2, 0, 4, 2.3, 0.13, { thin: true, kind: bar ? 'bar' : 'hold' });
  w.buildLedges();
  const r = new Rig(w, { x: 0, y: 1.12, z: 0.44 }, { first }), p = r.pl;
  p.enterHang();
  const edge = w.ledges.find(l => l.nz === 1 && l.y === 2.3);
  for (const h of p.hands) {
    h.hold = p.makeHold(edge, h.side * 0.2);
    h.state = 'grip'; h.seq++;
  }
  r.run(0.45);
  const holds = p.hands.map(h => h.hold);
  const points = holds.map((_, i) => contact(r, r.measure(), i));
  r.run(5, (t, k) => {
    k.mz = t < 2.6 ? 1 : t < 3.5 ? -1 : 0;
    k.yaw = 1.5 * Math.sin(t * 3); k.pitch = Math.sin(2 * t);
  }, arms => {
    for (let i = 0; i < 2; i++) {
      assert.equal(p.hands[i].hold, holds[i], 'W/S or camera moved a grip');
      assert.ok(contact(r, arms, i).distanceTo(points[i]) < 0.001, 'finger slid on a planted grip');
    }
  });
  r.run(1.3, (t, k) => { k.mx = first ? 1 : -1; k.yaw = k.pitch = 0; });
  assert.ok(p.hands.some((h, i) => h.hold && h.hold !== holds[i]), 'deliberate traverse did not change grips');
}

// Check the exact tick of handoff, before ground acceleration hides any loss.
function approach(height, sprint, distance, stop = false) {
  const p = new PA.Player(wallWorld([], { top: height }));
  p.reset(spawn);
  let jump, mt, prev;
  const { events } = run(p, 4, (t, k) => {
    if (mt && !p.mt) return 'stop';
    if (p.mt) {
      mt = p.mt;
      if (prev != null) assert.ok(p.pos.z <= prev + 1e-6, 'recoil during mantle');
      prev = p.pos.z;
    }
    if (!jump && (distance ? p.pos.z < distance : p.impactAt > 0 && p.time - p.impactAt > 0.05)) jump = t;
    k.run = sprint; k.mz = stop && mt ? 0 : 1; k.jump = !!jump && t - jump < 0.18;
  });
  assert.ok(mt && p.onGround && p.pos.y >= height - 0.001);
  assert.deepEqual(events.map(e => e.type).filter(n => n.startsWith('mantle')), ['mantle', 'mantlePlant', 'mantleEnd']);
  const speed = sprint ? T.runSpeed : T.walkSpeed;
  assert.ok(Math.abs(-p.vel.z - (stop ? 0 : speed * (mt.deep ? T.catchCarry : T.vaultCarry))) < 0.01);
  return mt;
}
const vault = approach(1.2, true, 1.1), walk = approach(1.2, false, 1.1), high = approach(1.95, true, 1.2);
assert.equal(vault.kind, 'vault');
assert.equal(walk.kind, 'step');
assert.equal(high.kind, 'catch');
assert.ok(vault.dur < walk.dur && walk.dur < high.dur);
assert.equal(approach(1.2, true, 0).kind, 'vault'); // late press
approach(1.2, true, 2); // boot just clips the top
approach(1.2, true, 1.1, true);

// A player can check their speed, resume and queue the next jump before
// touching down. Save at the moment of braking, then finish the same run.
{
  const p = new PA.Player(wallWorld([], { top: 1.2 }));
  p.reset(spawn);
  let jump, saved, queued, last;
  const { events } = run(p, 2, (t, k) => {
    if (!jump && p.pos.z < 1.1) jump = t;
    k.run = true; k.mz = 1; k.jump = !!jump && t - jump < 0.18;
    const m = p.mt;
    if (!m) return;
    const u = m.t / m.dur;
    if (u > 0.44 && u < 0.67) k.mz = 0;
    if (last != null) assert.ok(Math.abs(p.vel.z - last) < 1, 'speed spike while braking');
    last = p.vel.z;
    if (!saved && u > 0.55) {
      saved = p.snapshot();
      p.restore(JSON.parse(JSON.stringify(saved)));
    }
    if (u > 0.84 && !queued) k.jump = queued = true;
  });
  assert.ok(saved && queued);
  assert.equal(events.filter(e => e.type === 'jump').length, 2, 'buffered jump was lost or repeated');
}

// Run at a seam from either axis. One lip is also slightly farther back.
// Check both mesh contacts simultaneously, including a left-handed vault.
for (const height of [1.2, 1.95]) for (const diff of [-0.15, 0.15, 0.27]) for (const side of [false, true]) {
  const w = new PA.World(), left = height - Math.max(diff, 0), right = height + Math.min(diff, 0);
  w.add(-10, -1, -10, 10, 0, 10);
  if (side) {
    w.add(-5, 0, 0, -0.04, left, 4);
    w.add(-5, 0, -4, 0, right, 0);
  } else {
    w.add(-4, 0, -5, 0, left, 0);
    w.add(0, 0, -5, 4, right, 0);
  }
  w.buildLedges();
  const r = new Rig(w, side ? { x: 6, y: 0, z: 0, yaw: Math.PI / 2 } : spawn, { first: side }), p = r.pl;
  let jump, n = 0, swung = false;
  r.run(3, (t, k) => {
    if (n && !p.mt) return 'stop';
    if (!jump && (side ? p.pos.x : p.pos.z) < 1.1) jump = t;
    k.run = true; k.mz = 1; k.jump = !!jump && t - jump < 0.18;
  }, arms => {
    const m = p.mt;
    if (!m) return;
    const g = r.body.legs[m.lead > 0 ? 1 : 0];
    if (g.pos.y > (m.lead < 0 ? left : right) + 0.15 && (side ? -g.pos.z : g.pos.x) * m.lead > 0.32) swung = true;
    if (m.t / m.dur < 0.25 || PA.overLip(m) > 0.38) return;
    n++;
    for (const [i, hold] of [m.left, m.right].entries()) {
      assert.equal(hold.y, i ? right : left);
      assert.ok((side ? -hold.z : hold.x) * (i ? 1 : -1) > 0);
      const target = new THREE.Vector3(hold.x + hold.nx * 0.005, hold.y + 0.018, hold.z + hold.nz * 0.005);
      assert.ok(contact(r, arms, i).distanceTo(target) < 0.005, 'missed a split lip');
    }
  });
  assert.ok(n >= 2 && p.onGround, 'both hands must plant before clearing the ledge');
  if (height < T.tallTop) assert.ok(swung, 'lead boot must swing clear of the corner');
}
console.log('Parkour checks passed');
