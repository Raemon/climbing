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
  // still from behind, square to the wall and looking up it: the camera rises over the head to show what is above
  const yaw0 = await page.evaluate(() => PA.game.player.bodyYaw);
  for (const [k, p] of [['level', 0], ['up1', 0.45], ['up2', 0.9]]) {
    await page.evaluate(([y, p]) => PA.debug.look(y, p), [yaw0, p]); await page.evaluate(() => PA.debug.step(40));
    await shot('hang_third_' + k);
  }
  // the free hand swept about over the rock as you look around: how deep does any of it go in?
  let deep = 0;
  for (let c = 0; c < 8; c++) {
    deep = Math.max(deep, await page.evaluate(([y0, c]) => {
      const g = PA.game, w = g.region.world, pts = [[0, 0.004, 0.012], [0, -0.004, -0.055], [0, -0.004, -0.11]];
      let worst = 0;
      for (let t = c * 30; t < c * 30 + 30; t++) {
        PA.debug.look(y0 + Math.sin(t * 0.05) * 1.1, 0.1 + Math.cos(t * 0.037) * 0.7); PA.debug.step(1);
        g.R.hands.hands.forEach((H, i) => {
          if (g.player.hands[i].state === 'grip') return;
          for (const p of pts) {
            const v = new THREE.Vector3(p[0], p[1], p[2]).applyQuaternion(H.quat).add(H.pos);
            for (const b of w.query(v.x - 1e-3, v.y - 1e-3, v.z - 1e-3, v.x + 1e-3, v.y + 1e-3, v.z + 1e-3, [])) worst = Math.max(worst, Math.min(v.x - b.x0, b.x1 - v.x, v.y - b.y0, b.y1 - v.y, v.z - b.z0, b.z1 - v.z));
          }
        });
      }
      return worst;
    }, [yaw0, c]));
  }
  console.log('free hand swept about: deepest point in rock', deep.toFixed(3));
  // through the eye again, looking down past the body at the feet on the wall
  await page.evaluate((y) => { PA.debug.third(false); PA.debug.look(y, -1.2); PA.debug.step(40); }, yaw0);
  await shot('hang_first_down');
};
