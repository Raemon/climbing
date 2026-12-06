// Over the shoulder, the edge under the crosshair is still the one a hand goes to.
'use strict';
const { PA, DT, run, aimAt, check, done } = require('./harness');

// a wall facing +z with two holds side by side, half a metre apart, both within a standing reach
const w = new PA.World();
w.add(-20, -1, 0, 20, 0, 20);
w.add(-20, 0, -6, 20, 6, 0, { kind: 'wall' });
for (const x of [-0.25, 0.25]) w.add(x - 0.15, 1.82, 0, x + 0.15, 1.9, 0.12, { thin: true, kind: 'hold' });
w.killY = -30; w.buildLedges();
const pl = new PA.Player(w); pl.reset({ x: -0.25, y: 0.05, z: 0.45, yaw: 0 }); // squarely in front of the left one
run(pl, 0.3);

// the eye looks straight at the left hold; the camera is camR to its right and camB behind it, turned in by camToe
const pick = (camR, camB, camToe) => {
  run(pl, DT, (t, want, p) => { aimAt(p, want, -0.25, 1.9, 0.12); want.camR = camR; want.camB = camB; want.camToe = camToe; });
  return pl.findGrip(pl.hands[1], true, true);
};
const eye = pick(0, 0);
check('from the eye, it is the hold looked at', eye && Math.abs(eye.x + 0.25) < 0.12, eye && eye.x.toFixed(2));
for (const back of [0, 3]) {
  const c = pick(0.5, back);
  check('from beside the eye' + (back ? ' and ' + back + ' m back' : '') + ', it is the hold under the crosshair', c && Math.abs(c.x - 0.25) < 0.12, c && c.x.toFixed(2));
}
const far = Math.hypot(pl.eye.x + 0.25, pl.eye.y - 1.9, pl.eye.z - 0.12), met = pick(0.5, 3, 1 / far);
check('turned in to meet the eye\'s line at the hold, the crosshair is on the hold looked at', met && Math.abs(met.x + 0.25) < 0.12, met && met.x.toFixed(2));
// the camera's place turns with the look: face the other way and the same offset is on the other side
run(pl, DT, (t, want) => { want.yaw = Math.PI; want.pitch = 0; want.camR = 0.5; want.camB = 0; });
check('the camera turns with the look', Math.abs(pl.cam.x + 0.5) < 1e-9 && Math.abs(pl.cam.z) < 1e-9, pl.cam.x.toFixed(2) + ', ' + pl.cam.z.toFixed(2));
done();
