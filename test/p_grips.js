// the hands on their holds as the body moves about under them: hanging low on straight arms, pulled up and locked off,
// shifted far to either side, and with one hand let go. Photographed from behind and from each side, to see whether
// the wrists, elbows and hands sit as a climber's would.
// usage: node test/probe.js test/p_grips.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 7;
  await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5); }, seed);
  const step = (n) => page.evaluate((n) => PA.debug.sim(n), n);
  const key = (k, d) => page.evaluate(([k, d]) => PA.debug.key(k, d), [k, d]);
  const info = () => page.evaluate(() => PA.debug.info());
  const out = (ang, dist, up, fov) => page.evaluate(([ang, dist, up, fov]) => {
    const p = PA.game.player, y = p.bodyYaw + ang, c = p.eye.y - 0.35;
    PA.debug.view(p.pos.x - Math.sin(y) * dist, c + up, p.pos.z - Math.cos(y) * dist, p.pos.x, c, p.pos.z, fov || 45);
  }, [ang, dist, up, fov]);
  const spot = require('./spot').findHangSpot(seed);
  if (!spot) { console.log('no spot'); return; }
  await page.evaluate((sp) => { PA.debug.go(sp.x, sp.z, sp.yaw); PA.debug.settle(); PA.debug.look(sp.yaw, sp.pitch); PA.debug.sim(30); }, spot);
  // standing at the wall, looking at an edge: the hands should stay down
  await out(Math.PI * 0.75, 2.4, 0.2); await shot('g_stand_look');
  await key('hl', true); await step(2); await key('hl', false); await step(60);
  await page.evaluate((sp) => PA.debug.look(sp.yaw - 0.25, sp.pitch), spot); await step(10);
  await key('hr', true); await step(2); await key('hr', false); await step(80);
  const I = await info();
  console.log(I.mode, I.hands.join(','));
  if (I.mode !== 'hang') return;
  const pose = async (name, keys, n) => {
    for (const k of keys) await key(k, true);
    await step(n); for (const k of keys) await key(k, false); await step(30);
    await out(Math.PI, 2.4, 0.3); await shot(name + '_back');
    await out(Math.PI * 0.6, 2.2, 0.1); await shot(name + '_left');
    await out(-Math.PI * 0.6, 2.2, 0.1); await shot(name + '_right');
  };
  await pose('g_hang', [], 1);
  await pose('g_low', ['b'], 60);
  // pulling up: a few frames through a heave, from the side
  await key('f', true);
  for (let n = 0; n < 6; n++) { await step(9); await out(Math.PI * 0.55, 2.2, 0.1); await shot('g_heave' + n); }
  await key('f', false);
  await pose('g_high', ['f'], 120);
  // held still up there: onto the elbows if the top is deep enough
  await step(60); console.log('elbows', await page.evaluate(() => PA.game.player.hands.map((h) => h.elbow)));
  await out(Math.PI * 0.6, 2.0, 0.4); await shot('g_elbow_left'); await out(Math.PI, 2.2, 0.6); await shot('g_elbow_back');
  await pose('g_mid', ['b'], 40);
  await pose('g_left', ['l'], 70);
  await pose('g_right', ['r'], 140);
  await key('hr', true); await step(2); await key('hr', false); await step(60);
  await pose('g_one', [], 1);
};
