// onto the elbows at a riser's lip: hang from it, pull up a heave at a time until the elbows are over, let go of W and
// rest there; photographed through the heave and on the elbows, from the side and from behind
// usage: node test/probe.js test/p_elbow.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 7;
  const spot = require('./spot').findElbowSpot(seed);
  if (!spot) { console.log('no spot'); return; }
  const r = await page.evaluate(([sp, seed]) => {
    const g = PA.game, D = PA.debug, click = (k) => { D.key(k, true); D.step(2); D.key(k, false); };
    D.run(seed); D.settle(); D.step(5);
    D.go(sp.x, sp.z, sp.yaw); D.settle(); D.look(sp.yaw, sp.pitch); D.sim(30);
    click('hl'); D.sim(60); D.look(sp.yaw - 0.25, sp.pitch); D.sim(10); click('hr'); D.sim(80);
    return { mode: g.player.mode, holds: g.player.hands.map((h) => h.hold && [h.hold.y, h.hold.cls, g.player.elbowRoom(h.hold)]), ly: sp.ly };
  }, [spot, seed]);
  console.log(JSON.stringify(r));
  if (r.mode !== 'hang') return;
  const out = (ang, dist, up) => page.evaluate(([ang, dist, up]) => {
    const p = PA.game.player, y = p.bodyYaw + ang, c = p.eye.y - 0.3;
    PA.debug.view(p.pos.x - Math.sin(y) * dist, c + up, p.pos.z - Math.cos(y) * dist, p.pos.x, c, p.pos.z, 45);
  }, [ang, dist, up]);
  // looking down a little so W pulls over rather than climbing on up the face
  await page.evaluate((sp) => { PA.debug.look(sp.yaw, -0.2); PA.debug.key('w', true); }, spot);
  for (let n = 0; n < 60; n++) {
    const s = await page.evaluate(() => { PA.debug.sim(6); const p = PA.game.player; return { mode: p.mode, el: p.hands.map((h) => h.elbow), up: p.eye.y, st: p.stamina, hv: p.heave }; });
    if (n % 3 === 0) { await out(Math.PI * 0.55, 2.0, 0.1); await shot('e_pull' + n); }
    if (s.el.some((x) => x) || s.mode !== 'hang') { console.log('at', n, JSON.stringify(s)); break; }
  }
  await page.evaluate(() => { PA.debug.key('w', false); PA.debug.sim(60); });
  console.log(JSON.stringify(await page.evaluate(() => { const p = PA.game.player; return { mode: p.mode, el: p.hands.map((h) => h.elbow), st: p.stamina }; })));
  await out(Math.PI * 0.55, 2.0, 0.2); await shot('e_rest_side');
  await out(Math.PI, 2.2, 0.5); await shot('e_rest_back');
  await out(Math.PI * 0.75, 1.6, 0.8); await shot('e_rest_above');
};
