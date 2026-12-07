// the climber on a wall: walk to a riser, take two holds, let one go, and look about with the free hand
// usage: node test/probe.js test/p_hang.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 7;
  await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5); }, seed);
  const step = (n) => page.evaluate((n) => PA.debug.sim(n), n);
  const key = (k, d) => page.evaluate(([k, d]) => PA.debug.key(k, d), [k, d]);
  const info = () => page.evaluate(() => PA.debug.info());
  // a camera out from the wall, beside and behind the climber
  const out = (ang, dist, up, fov) => page.evaluate(([ang, dist, up, fov]) => {
    const p = PA.game.player, y = p.bodyYaw + ang, c = p.eye.y - 0.5;
    PA.debug.view(p.pos.x - Math.sin(y) * dist, c + up, p.pos.z - Math.cos(y) * dist, p.pos.x, c, p.pos.z, fov || 45);
  }, [ang, dist, up, fov]);
  // an edge a little above head height that the sim takes with both hands (found without the browser: test/spot.js)
  const spot = require('./spot').findHangSpot(seed);
  console.log('spot', JSON.stringify(spot));
  let ok = false;
  if (spot) {
    await page.evaluate((sp) => { PA.debug.go(sp.x, sp.z, sp.yaw); PA.debug.settle(); PA.debug.look(sp.yaw, sp.pitch); PA.debug.sim(30); }, spot);
    await key('hl', true); await step(2); await key('hl', false); await step(60);
    await page.evaluate((sp) => PA.debug.look(sp.yaw - 0.25, sp.pitch), spot); await step(10);
    await key('hr', true); await step(2); await key('hr', false); await step(80);
    const I = await info();
    console.log(I.mode, I.hands.join(','));
    ok = I.mode === 'hang' && I.hands.every((h) => h === 'grip');
  }
  if (!ok) { console.log('no wall taken'); return; }
  await out(Math.PI * 0.8, 2.6, 0.3); await shot('hang_two_back');
  await out(Math.PI * 0.55, 2.4, 0.2); await shot('hang_two_side');
  await shot('hang_two_first'); // (view re-rendered: this is the same as above; the eye's own view next)
  await step(2); await shot('hang_two_eye');
  // free the right hand: click it
  await key('hr', true); await step(2); await key('hr', false); await step(50);
  console.log('freed', JSON.stringify(await info()));
  await shot('hang_free_eye');
  await out(Math.PI * 0.8, 2.6, 0.3); await shot('hang_free_back');
  await out(Math.PI * 0.4, 2.2, 0.1); await shot('hang_free_side');
  // look up and right: the free hand follows
  await page.evaluate(() => { const g = PA.game; PA.debug.look(g.yaw - 0.35, g.pitch + 0.3); }); await step(40);
  await shot('hang_aim_eye');
  await out(Math.PI * 0.8, 2.6, 0.3); await shot('hang_aim_back');
  // from behind, in play
  await page.evaluate(() => { PA.debug.third(true); }); await step(40);
  await shot('hang_third');
};
