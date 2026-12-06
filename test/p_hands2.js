module.exports = async (page, shot) => {
  const grips = await page.evaluate(() => {
    PA.debug.run(4242); PA.debug.step(5);
    const L = PA.game.level; const w = L.route.find((r) => r.type === 'wall');
    return { y: w.from.y, grips: w.grips };
  });
  const g0 = grips.grips[0];
  await page.evaluate(({ g0, y }) => {
    const d = PA.debug;
    d.tp(g0.x, y + 0.02, g0.z - 0.45); d.look(Math.PI, 0.55); d.step(30);
    d.key('hl', true); d.key('hr', true); d.step(40);
  }, { g0, y: grips.y });
  const views = async (name) => {
    for (const i of [1]) {
      const h = await page.evaluate((i) => PA.debug.hand(i), i);
      // from behind-right and above; from the side; from below
      await page.evaluate(({ h }) => PA.debug.view(h[0] + 0.22, h[1] + 0.2, h[2] - 0.32, h[0], h[1] + 0.02, h[2] + 0.05, 34), { h });
      await shot(name + '_a');
      await page.evaluate(({ h }) => PA.debug.view(h[0] + 0.4, h[1] + 0.03, h[2] + 0.02, h[0], h[1] + 0.02, h[2] + 0.05, 30), { h });
      await shot(name + '_side');
    }
  };
  await views('hv_full');
  // free hand poses: release, stand on the ground
  await page.evaluate(({ g0, y }) => { const d = PA.debug; d.key('hl', false); d.key('hr', false); d.step(10); d.tp(0, 0.02, 0); d.look(Math.PI, 0); d.step(60); }, { g0, y: grips.y });
  let h = await page.evaluate(() => PA.debug.hand(1));
  await page.evaluate(({ h }) => PA.debug.view(h[0] + 0.25, h[1] + 0.25, h[2] + 0.45, h[0], h[1], h[2], 34), { h });
  await shot('hv_idle');
  await page.evaluate(() => { const d = PA.debug; d.key('hr', true); d.step(40); });
  h = await page.evaluate(() => PA.debug.hand(1));
  await page.evaluate(({ h }) => PA.debug.view(h[0] + 0.3, h[1] + 0.1, h[2] + 0.45, h[0], h[1], h[2], 34), { h });
  await shot('hv_ready');
};
