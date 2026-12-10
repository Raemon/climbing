// Up onto the elbows: hanging from the lip of a top deep enough for a forearm, W pulls up a heave at a time onto the
// elbows, where the arms rest; let go of W and the body stays there, tiring far slower than on the hands; W again
// presses on over the top. And the pull up is slower than going across and costs stamina.
'use strict';
const { Rig, wallWorld, PA } = require('./rig');
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got ' + JSON.stringify(got))); if (!ok) fails++; };
const T = PA.TUNE;

// the order of what tires the hands: each grip easier than the last
{
  const P = new PA.Player(wallWorld([], { top: 2 }));
  const load = (cls, two, n, elbow) => { P.hands.forEach((h, i) => { h.state = i < n ? 'grip' : 'free'; h.hold = i < n ? { cls, two } : null; h.elbow = elbow ? 1 : 0; }); return P.gripLoad(); };
  const order = [load(0, true, 2), load(0, false, 2), load(1, true, 2), load(1, false, 2), load(2, false, 2), load(2, false, 2, true)];
  check('grips tire in order: two-finger tips, tips, two-finger half, half, full, elbows', order.every((x, i) => i === 0 || x < order[i - 1]), order);
  check('one hand tires faster than two', load(2, false, 1) > load(2, false, 2), [load(2, false, 1), load(2, false, 2)]);
}

const lip = 2.3;
const rig = new Rig(wallWorld([], { top: lip }), { x: 0, y: 0.05, z: 0.5, yaw: 0 }, { first: true }), pl = rig.pl;
const grab = (k, x) => rig.run(0.5, (t, w) => { rig.lookAt(x, lip - 0.01, 0.02); w.grab[k] = t > 0.2 && t < 0.25; });
// jump to the lip, both hands
rig.run(0.3, (t, w) => { rig.lookAt(-0.2, lip, 0); w.jump = t < 0.1; w.grab[0] = t > 0.15 && t < 0.2; });
rig.run(0.4, () => {}); grab(1, 0.2);
check('hanging from the lip', pl.mode === 'hang' && pl.hands.every((h) => h.state === 'grip'), [pl.mode, pl.hands.map((h) => h.state)]);
rig.run(0.6, () => {});
// pull up: slower than across
const y0 = pl.eye.y, s0 = pl.stamina;
let elbowAt = -1, t0 = 0, ev = [];
rig.run(4, (t, w) => { w.mz = 1; if (elbowAt < 0 && pl.hands.some((h) => h.elbow)) elbowAt = t; if (elbowAt >= 0 && t > elbowAt + 0.05) w.mz = 0; });
check('W pulls up onto the elbows', pl.mode === 'hang' && pl.hands.every((h) => h.elbow), [pl.mode, pl.hands.map((h) => h.elbow), pl.eye.y - lip]);
const upRate = (pl.eye.y - y0) / Math.max(elbowAt, 0.1);
check('pulling up is slower than going across (' + upRate.toFixed(2) + ' m/s)', upRate < T.climbLat * 0.6, upRate);
check('and it costs stamina', pl.stamina < s0 - 0.02, [s0, pl.stamina]);
// rest there
const s1 = pl.stamina, y1 = pl.eye.y;
rig.run(3, (t, w) => { w.mz = 0; });
const restRate = (s1 - pl.stamina) / 3;
check('on the elbows it stays up and hardly tires (' + restRate.toFixed(4) + '/s)', pl.hands.every((h) => h.elbow) && Math.abs(pl.eye.y - y1) < 0.08 && restRate < T.strain[2] * 0.5, [restRate, pl.eye.y - y1]);
// W again: over the top
rig.run(3, (t, w) => { w.mz = 1; });
check('W from the elbows presses on over the top', pl.mode === 'loco' && pl.pos.y > lip - 0.05, [pl.mode, pl.pos.y]);
console.log('fails', fails);
process.exit(fails ? 1 : 0);
