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

// the game's own mode: a click frees a hand that holds; another click puts it where you look
function setupT(holds) {
  const w = new PA.World();
  w.add(-20, -1, 0, 20, 0, 20);
  w.add(-20, 0, -6, 20, 12, 0, { kind: 'wall' });
  for (const o of holds) w.add(o.x - o.w / 2, o.y - 0.08, 0, o.x + o.w / 2, o.y, 0.12, { thin: true, kind: 'hold' });
  w.killY = -30; w.buildLedges();
  const pl = new PA.Player(w); pl.gripMode = 'toggle'; pl.reset({ x: 0, y: 0.05, z: 0.45, yaw: 0 });
  run(pl, 0.3);
  return pl;
}
const click = (pl, k, x, y, after) => run(pl, 0.05 + after, (t, want, p) => { aimAt(p, want, x, y, 0.12); want.grab[k] = t < 0.05; });
{
  const pl = setupT([{ x: -0.25, y: 2.0, w: 0.3 }, { x: 0.25, y: 2.0, w: 0.3 }, { x: -0.3, y: 2.6, w: 0.3 }]);
  click(pl, 0, -0.25, 2.0, 0.5); click(pl, 1, 0.25, 2.0, 0.5);
  check('toggle: two clicks, two hands on', pl.hands[0].state === 'grip' && pl.hands[1].state === 'grip', st(pl));
  const r = click(pl, 0, -0.3, 2.6, 0.5);
  check('toggle: clicking a holding hand while looking at another hold frees it instead of moving it', pl.hands[0].state === 'free' && !pl.hands[0].armed, st(pl));
  check('toggle: and says so', r.events.some((e) => e.type === 'freed' && e.hand === -1), r.events.map((e) => e.type));
  check('toggle: the other hand keeps holding', pl.hands[1].state === 'grip' && pl.mode === 'hang', st(pl));
  click(pl, 0, -0.3, 2.6, 0.6);
  check('toggle: a second click puts the free hand on the hold looked at', pl.hands[0].state === 'grip' && Math.abs(pl.hands[0].hold.y - 2.6) < 0.05, st(pl));
}
{
  // the misclick catch is off for now (PA.TUNE.misCatch); off the ground, a click never lets go of the last hand
  const pl = setupT([{ x: -0.25, y: 2.0, w: 0.3 }, { x: 0.3, y: 2.1, w: 0.3 }, { x: -0.25, y: 2.6, w: 0.3 }, { x: 0.3, y: 2.7, w: 0.3 }]);
  click(pl, 0, -0.25, 2.0, 0.5); click(pl, 1, 0.3, 2.1, 0.5);
  click(pl, 0, -0.25, 2.6, 0.3); click(pl, 0, -0.25, 2.6, 0.6); click(pl, 1, 0.3, 2.7, 0.3); click(pl, 1, 0.3, 2.7, 0.6);
  click(pl, 1, 0.3, 2.7, 0.3);
  run(pl, 0.4, (t, want) => { want.pitch = -1.0; });
  const was = pl.hands[0].state === 'grip' && pl.hands[1].state === 'free' && pl.feet !== 'ground';
  click(pl, 0, 0, -2, 0.1);
  check('last hand: off the ground, a click on the only holding hand keeps it holding', was && pl.hands[0].state === 'grip' && pl.hands[1].state === 'free', st(pl));
  run(pl, 0.12, (t, want) => { want.grab[0] = t < 0.05; }); run(pl, 0.3, (t, want) => { want.grab[0] = t < 0.05; });
  check('last hand: and so does a quick double click', pl.hands[0].state === 'grip' && pl.mode === 'hang', st(pl));
}
{
  // lowered over a lip, the view still looks out from the wall: a click on the free hand takes the lip beside the other
  const w = new PA.World();
  w.add(-20, -12, 0, 20, -11, 20); w.add(-20, -11, -10, 20, 0, 0);
  w.killY = -30; w.buildLedges();
  const pl = new PA.Player(w); pl.gripMode = 'toggle'; pl.reset({ x: 0, y: 0.05, z: -0.4, yaw: Math.PI });
  const out = (want) => { want.yaw = Math.PI; want.pitch = -0.9; };
  run(pl, 0.3, (t, want) => { out(want); });
  run(pl, 0.3, (t, want) => { out(want); want.crouch = true; want.mz = t < 0.2 ? 1 : 0; });
  run(pl, 1.2, (t, want) => { out(want); want.crouch = t < 0.2; want.grab[0] = t < 0.04; });
  const one = pl.mode === 'hang' && pl.hands[0].state === 'grip' && pl.hands[1].state === 'free';
  run(pl, 0.8, (t, want) => { out(want); want.grab[1] = t < 0.04; });
  check('lowered, looking out: a click on the free hand takes the lip', one && pl.hands[1].state === 'grip' && Math.abs(pl.hands[1].hold.y) < 0.05, st(pl));
}
PA.TUNE.misCatch = true;
{
  // the wrong button: the right hand is free and the left holds; a click on the left catches the nearest hold with the right
  const pl = setupT([{ x: -0.25, y: 2.0, w: 0.3 }, { x: 0.3, y: 2.1, w: 0.3 }, { x: -0.25, y: 2.6, w: 0.3 }, { x: 0.3, y: 2.7, w: 0.3 }]);
  click(pl, 0, -0.25, 2.0, 0.5); click(pl, 1, 0.3, 2.1, 0.5);
  // (standing at the foot of the wall a click on the only holding hand just lets go)
  click(pl, 1, 0.3, 2.1, 0.3); click(pl, 0, 0, -2, 0.3);
  check('misclick: on the ground a click on the only holding hand lets go', pl.feet !== 'none' && pl.hands[0].state === 'free' && pl.hands[1].state === 'free', st(pl) + ' ' + pl.feet);
  click(pl, 0, -0.25, 2.0, 0.5); click(pl, 1, 0.3, 2.1, 0.5);
  click(pl, 0, -0.25, 2.6, 0.3); click(pl, 0, -0.25, 2.6, 0.6); click(pl, 1, 0.3, 2.7, 0.3); click(pl, 1, 0.3, 2.7, 0.6);
  click(pl, 1, 0.3, 2.7, 0.3);
  run(pl, 0.4, (t, want) => { want.pitch = -1.0; });
  check('misclick: (off the ground, the right hand let go, the left holds)', pl.hands[1].state === 'free' && pl.hands[0].state === 'grip' && pl.mode === 'hang' && pl.feet !== 'ground', st(pl) + ' ' + pl.feet);
  click(pl, 0, 0, -2, 0.6);
  check('misclick: a click on the only holding hand keeps it holding', pl.hands[0].state === 'grip', st(pl));
  check('misclick: and the free hand takes the nearest hold (here the one below, by the hanging shoulder)', pl.hands[1].state === 'grip' && Math.abs(pl.hands[1].hold.y - 2.1) < 0.05, st(pl));
  // a second click right after does not let go either: off the ground, no click lets go of the last hand
  click(pl, 1, 0.3, 2.7, 0.3); run(pl, 0.6);
  run(pl, 0.12, (t, want) => { want.grab[0] = t < 0.05; });
  run(pl, 0.12, (t, want) => { want.grab[0] = t < 0.05; });
  check('misclick: two quick clicks keep holding', pl.hands[0].state === 'grip', st(pl));
  click(pl, 0, -0.25, 2.6, 0.3);
  // with the free hand already on its way to a hold, a click on the holding one is let pass
  click(pl, 0, -0.25, 2.6, 0.6); click(pl, 1, 0.3, 2.7, 0.3);
  run(pl, 0.03, (t, want) => { aimAt(pl, want, 0.3, 2.7, 0.12); want.grab[1] = t < 0.02; });
  const reaching = pl.hands[1].state === 'reach';
  run(pl, 0.6, (t, want) => { want.grab[1] = false; want.grab[0] = t < 0.05; });
  check('misclick: a click while the free hand reaches keeps the holding hand on', reaching && pl.hands[0].state === 'grip' && pl.hands[1].state === 'grip', st(pl));
}
PA.TUNE.misCatch = false;
{
  // Ctrl on the wall lets go with both
  const pl = setupT([{ x: -0.25, y: 2.0, w: 0.3 }, { x: 0.25, y: 2.0, w: 0.3 }]);
  click(pl, 0, -0.25, 2.0, 0.5); click(pl, 1, 0.25, 2.0, 0.5);
  run(pl, 0.2, (t, want) => { want.crouch = t < 0.05; });
  check('drop: Ctrl lets go with both hands', pl.hands[0].state === 'free' && pl.hands[1].state === 'free' && pl.mode !== 'hang', st(pl));
}
{
  const pl = setupT([{ x: -0.25, y: 2.0, w: 0.3 }, { x: 0.25, y: 2.0, w: 0.3 }]);
  click(pl, 0, -0.25, 2.0, 0.5); click(pl, 1, 0.25, 2.0, 0.5);
  click(pl, 0, -0.25, 2.0, 0.3);
  run(pl, 0.3, (t, want, p) => { want.pitch = -1.2; });
  click(pl, 0, 0, -2, 0.9);
  check('toggle: a click while hanging at nothing pats the wall and comes back unarmed', pl.hands[0].state === 'free' && !pl.hands[0].armed && pl.mode === 'hang', st(pl));
}
{
  // left hand holds at x 0; a hold out to the left is no place for the right hand
  const pl = setupT([{ x: 0, y: 2.0, w: 0.2 }, { x: -0.55, y: 2.3, w: 0.2 }, { x: 0.45, y: 2.3, w: 0.2 }]);
  click(pl, 0, 0, 2.0, 0.6);
  click(pl, 1, -0.55, 2.3, 0.6);
  check('no crossing: the right hand will not reach across the left', pl.hands[1].state !== 'grip' || pl.hands[1].hold.x > -0.1, st(pl));
  click(pl, 1, 0.45, 2.3, 0.6);
  check('no crossing: it takes a hold on its own side', pl.hands[1].state === 'grip' && pl.hands[1].hold.x > 0.2, st(pl));
}
{
  // but asked twice, it does: a second click at the same hold soon after the first means it
  const pl = setupT([{ x: 0, y: 2.0, w: 0.2 }, { x: -0.55, y: 2.3, w: 0.2 }]);
  click(pl, 0, 0, 2.0, 0.6);
  const r1 = click(pl, 1, -0.55, 2.3, 0.3);
  check('crossing: one click across the other hand takes nothing', pl.hands[1].state === 'free', st(pl));
  check('crossing: but it is heard: once, for that hand', r1.events.filter((e) => e.type === 'crossAsk').length === 1 && r1.events.find((e) => e.type === 'crossAsk').hand === 1, r1.events.map((e) => e.type));
  click(pl, 1, -0.55, 2.3, 0.6);
  check('crossing: a second click at the same hold takes it', pl.hands[1].state === 'grip' && pl.hands[1].hold.x < -0.4, st(pl));
  click(pl, 1, -0.55, 2.3, 0.3); run(pl, 1.5);
  click(pl, 1, -0.55, 2.3, 0.3);
  check('crossing: (once let go, one click on its own takes nothing again)', pl.hands[1].state === 'free', st(pl));
  click(pl, 1, -0.55, 2.0, 0.3); click(pl, 1, -0.55, 2.3, 0.6);
  check('crossing: nor does a second click aimed somewhere else first', pl.hands[1].state === 'free', st(pl));
  // a quick double click (as for a misclick, within half a second) means it too
  run(pl, 1.5); click(pl, 1, -0.55, 2.3, 0.1); click(pl, 1, -0.55, 2.3, 0.6);
  check('crossing: a quick double click takes it', pl.hands[1].state === 'grip' && pl.hands[1].hold.x < -0.4, st(pl));
}
{
  // looked right at, a hold across the other hand is refused, not swapped for another one on its own side nearby
  const pl = setupT([{ x: 0, y: 2.0, w: 0.2 }, { x: -0.2, y: 2.25, w: 0.1 }, { x: 0.06, y: 2.25, w: 0.1 }]);
  click(pl, 0, 0, 2.0, 0.6);
  const r1 = click(pl, 1, -0.2, 2.25, 0.4);
  check('crossing: a hold looked right at across the other hand is refused, not swapped for one beside it', pl.hands[1].state === 'free' && r1.events.some((e) => e.type === 'crossAsk'), st(pl));
  click(pl, 1, -0.2, 2.25, 0.6);
  check('crossing: and a second click takes it', pl.hands[1].state === 'grip' && pl.hands[1].hold.x < -0.12, st(pl));
}
{
  // hold-to-grip: the same, a second press soon after the first takes the hold across
  const pl = setupT([{ x: 0, y: 2.0, w: 0.2 }, { x: -0.55, y: 2.3, w: 0.2 }]);
  pl.gripMode = 'hold';
  const pr = (k, x, y, down, after) => run(pl, down + after, (t, want, p) => { aimAt(p, want, x, y, 0.12); want.grab[k] = t < down; });
  pr(0, 0, 2.0, 0.05, 0.6);
  const r1 = pr(1, -0.55, 2.3, 0.3, 0.2);
  check('hold mode, crossing: one press takes nothing, and is heard', pl.hands[1].state === 'free' && r1.events.some((e) => e.type === 'crossAsk'), st(pl));
  pr(1, -0.55, 2.3, 0.05, 0.6);
  check('hold mode, crossing: a second press takes it', pl.hands[1].state === 'grip' && pl.hands[1].hold.x < -0.4, st(pl));
}
{
  // what is meant is what is looked at. A slab of rock stands in front of you, a ledge hidden behind it: looking at
  // the face of the slab below its lip means the lip, not the ledge behind that happens to lie along the line of sight
  const w = new PA.World();
  w.add(-20, -1, -20, 20, 0, 20);
  w.add(-0.8, 0, 0.9, 0.8, 1.9, 0.95);
  w.add(-0.8, 0, 0.2, 0.8, 1.8, 0.6);
  w.killY = -30; w.buildLedges();
  const pl = new PA.Player(w); pl.reset({ x: 0, y: 0.05, z: 1.3, yaw: 0 });
  run(pl, 0.3);
  const hidden = w.ledges.some((L) => Math.abs(L.y - 1.8) < 0.01 && Math.abs(L.e - 0.6) < 0.01 && L.nz > 0);
  const S = pl.shoulder(pl.hands[0], {});
  check('picking: (the ledge behind the slab is there, and in reach)', hidden && Math.hypot(S.y - 1.8, S.z - 0.6) < PA.TUNE.groundReach - 0.03, [w.ledges.length, S]);
  run(pl, 0.2, (t, want, p) => { aimAt(p, want, -0.1, 1.75, 0.95); });
  const g = pl.findGrip(pl.hands[0], true, true);
  check('picking: looking at the face of a slab below its lip means the lip, not a ledge hidden behind it', !!g && Math.abs(g.y - 1.9) < 0.01 && Math.abs(g.z - 0.95) < 0.01, g && [g.x, g.y, g.z]);
}
{
  // two edges, one above the other: the one nearer the crosshair, whichever it is; and nothing far from where you look
  const pl = setupT([{ x: 0, y: 1.75, w: 0.4 }, { x: 0, y: 2.1, w: 0.4 }]);
  const at = (y) => { run(pl, 0.1, (t, want, p) => { aimAt(p, want, -0.05, y, 0.06); }); return pl.findGrip(pl.hands[0], true, true); };
  let g = at(1.83);
  check('picking: just above the lower of two edges means the lower', !!g && Math.abs(g.y - 1.75) < 0.01, g && g.y);
  g = at(2.02);
  check('picking: just below the upper means the upper', !!g && Math.abs(g.y - 2.1) < 0.01, g && g.y);
  g = at(1.0);
  check('picking: looking at bare rock well away from any edge means nothing', !g, g && g.y);
}
{
  // both hands free at a rail: each is marked on its own side of the spot looked at, leaving the other room beside it
  // (and near an end of the rail, the room is left on the side there is some)
  const at = (pl, x) => { run(pl, 0.1, (t, want, p) => { aimAt(p, want, x, 2.0, 0.12); }); return pl.hands.map((h) => pl.findGrip(h, true, true)); };
  const pl = setup([2.0]);
  let [l, r] = at(pl, 0);
  check('both free at a rail: the left hand goes left of the spot looked at and the right right of it', !!l && !!r && l.x < -0.1 && r.x > 0.1 && r.x - l.x <= PA.TUNE.handGap + 0.01, [l && l.x, r && r.x]);
  [l, r] = at(pl, 0.5);
  check('near the right end, the left hand leaves the right room there', !!l && !!r && r.x - l.x >= PA.TUNE.handGap - 0.01 && r.x <= 0.56, [l && l.x, r && r.x]);
  run(pl, 0.9, (t, want, p) => { aimAt(p, want, 0.5, 2.0, 0.12); want.grab[0] = t >= 0.1 && t < 0.15; want.grab[1] = t >= 0.4 && t < 0.45; });
  const [hl, hr] = pl.hands;
  check('and clicking both there, both take it, a hand\'s gap apart', hl.state === 'grip' && hr.state === 'grip' && hr.hold.x - hl.hold.x >= PA.TUNE.handGap - 0.03, st(pl).concat([hl.hold && hl.hold.x, hr.hold && hr.hold.x]));
}
console.log('fails', fails);
process.exit(fails ? 1 : 0);
