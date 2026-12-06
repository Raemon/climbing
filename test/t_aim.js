// The crosshair from over the shoulder: the camera is beside the eye, and the edge under the crosshair is still the one a hand goes to.
'use strict';
const { PA, run } = require('./harness');
let fails = 0;
const check = (name, ok, extra) => { console.log((ok ? 'ok  ' : 'FAIL') + ' ' + name + (extra ? '  ' + extra : '')); if (!ok) fails++; };

// a wall facing +z with two holds side by side, half a metre apart, both within a standing reach
const w = new PA.World();
w.add(-20, -1, 0, 20, 0, 20);
w.add(-20, 0, -6, 20, 6, 0, { kind: 'wall' });
for (const x of [-0.25, 0.25]) w.add(x - 0.15, 1.82, 0, x + 0.15, 1.9, 0.12, { thin: true, kind: 'hold' });
w.killY = -30; w.buildLedges();
const pl = new PA.Player(w); pl.reset({ x: 0, y: 0.05, z: 0.45, yaw: 0 });
run(pl, 0.3);

// look from the eye straight at the left hold
const e = pl.eye, dx = -0.25 - e.x, dy = 1.9 - e.y, dz = 0.12 - e.z;
const look = (aim) => {
  const inp = pl._inp; inp.yaw = Math.atan2(-dx, -dz); inp.pitch = Math.atan2(dy, Math.hypot(dx, dz)); inp.aim = aim;
  pl.tick(1 / 120, inp); pl.events.length = 0;
  return pl.findGrip(pl.hands[1], true, true);
};
const none = look(undefined), zero = look({ x: 0, y: 0, z: 0 });
check('from the eye, it is the hold looked at', none && Math.abs(none.x + 0.25) < 0.12, none && none.x.toFixed(2));
check('a camera in the eye changes nothing', zero && zero.x === none.x && zero.y === none.y && zero.z === none.z);
// the same look from half a metre to the right, and from there and well back: the crosshair is on the right hold
for (const back of [0, 2.4]) {
  const l = pl.look, c = look({ x: 0.5 - l.x * back, y: -l.y * back, z: -l.z * back });
  check('from beside the eye' + (back ? ' and ' + back + ' m back' : '') + ', it is the hold under the crosshair', c && Math.abs(c.x - 0.25) < 0.12, c && c.x.toFixed(2));
}
console.log('fails ' + fails);
process.exit(fails ? 1 : 0);
