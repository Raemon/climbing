// hold-to-grip: a held button holds, a quick click keeps what it took, a second click moves the hand or lets go
'use strict';
const { PA, DT, run, aimAt } = require('./harness');
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got ' + JSON.stringify(got))); if (!ok) fails++; };

function setup(ys) {
  const w = new PA.World();
  w.add(-20, -1, 0, 20, 0, 20);
  w.add(-20, 0, -6, 20, 12, 0, { kind: 'wall' });
  for (const y of ys) w.add(-0.6, y - 0.08, 0, 0.6, y, 0.12, { thin: true, kind: 'hold' });
  w.killY = -30; w.buildLedges();
  const pl = new PA.Player(w); pl.reset({ x: 0, y: 0.05, z: 0.45, yaw: 0 });
  run(pl, 0.3);
  return pl;
}
// press hand k for `down` seconds while looking at height y, then watch for `after` seconds with the button up
function press(pl, k, y, down, after) {
  run(pl, down + after, (t, want, p) => { aimAt(p, want, k ? 0.2 : -0.2, y, 0.12); want.grab[k] = t < down; });
  return pl.hands[k];
}
const st = (pl) => pl.hands.map((h) => h.state + (h.hold ? '@' + h.hold.y.toFixed(1) : ''));

for (const ms of [8, 40, 90, 150]) {
  const pl = setup([2.0]), h = press(pl, 0, 2.0, ms / 1000, 0.6);
  check('a ' + ms + ' ms click takes the hold and keeps it', h.state === 'grip' && pl.mode === 'hang', st(pl));
}
{
  const pl = setup([2.0]);
  run(pl, 0.6, (t, want, p) => { aimAt(p, want, -0.2, 2.0, 0.12); want.grab[0] = true; });
  check('a held button holds', pl.hands[0].state === 'grip', st(pl));
  run(pl, 0.3, (t, want, p) => { want.grab[0] = false; });
  check('letting the button up lets go', pl.hands[0].state === 'free', st(pl));
}
{
  const pl = setup([2.0]);
  press(pl, 0, 2.0, 0.09, 0.5);
  run(pl, 0.4, (t, want, p) => { want.pitch = -0.9; }); // look away from every hold
  const h = press(pl, 0, -3, 0.09, 0.3);
  check('a second click with nothing else aimed at lets go', h.state === 'free' && !h.latched, st(pl));
}
{
  const pl = setup([2.0]);
  press(pl, 0, 2.0, 0.09, 0.5);
  run(pl, 0.2, (t, want, p) => { want.pitch = -0.9; want.grab[0] = t > 0.05; });
  check('pressing and holding a clicked-on hand keeps it while held', pl.hands[0].state === 'grip', st(pl));
  run(pl, 0.5, (t, want, p) => { want.grab[0] = t < 0.3; });
  check('and lets go when that press ends', pl.hands[0].state === 'free', st(pl));
}
{
  const pl = setup([2.0, 2.6]);
  press(pl, 0, 2.0, 0.09, 0.5); press(pl, 1, 2.0, 0.09, 0.5);
  check('two clicks, two hands on', pl.hands[0].state === 'grip' && pl.hands[1].state === 'grip', st(pl));
  const h = press(pl, 0, 2.6, 0.09, 0.6);
  check('a click at a higher hold moves that hand up', h.state === 'grip' && h.hold && Math.abs(h.hold.y - 2.6) < 0.05, st(pl));
  check('the other hand stays where it was', pl.hands[1].state === 'grip' && Math.abs(pl.hands[1].hold.y - 2.0) < 0.05, st(pl));
}
{
  const pl = setup([2.0]);
  const h = press(pl, 0, -3, 0.09, 0.3);
  check('a click at nothing leaves the hand free and unarmed', h.state === 'free' && !h.armed && !h.latched, st(pl));
}
console.log('fails', fails);
process.exit(fails ? 1 : 0);
