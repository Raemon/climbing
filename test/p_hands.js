module.exports = async (page, shot) => {
  const grips = await page.evaluate(() => {
    PA.debug.run(4242); PA.debug.step(5);
    const L = PA.game.chunk; const w = L.route.find((r) => r.type === 'wall');
    return { from: w.from, grips: w.grips, dir: w.dir };
  });
  console.log(JSON.stringify(grips.grips.slice(0, 4)), grips.dir, JSON.stringify([grips.from.x0, grips.from.x1, grips.from.z0, grips.from.z1, grips.from.y]));
  const g0 = grips.grips[0];
  const F = [[0, 1], [1, 0], [0, -1], [-1, 0]][grips.dir]; // guess: dir -> forward
  const res = await page.evaluate(({ g0, F, y }) => {
    const d = PA.debug;
    const px = g0.x - F[0] * 0.45, pz = g0.z - F[1] * 0.45;
    d.tp(px, y + 0.02, pz);
    d.look(Math.atan2(-F[0], -F[1]), 0.55);
    d.step(30);
    const a = d.info();
    d.key('hl', true); d.key('hr', true); d.step(8);
    return [a, d.info()];
  }, { g0, F, y: grips.from.y });
  console.log(JSON.stringify(res));
  await shot('hand_reach');
  await page.evaluate(() => PA.debug.step(30));
  await shot('hand_grip2');
  console.log(JSON.stringify(await page.evaluate(() => PA.debug.info())));
  await page.evaluate(() => { PA.debug.look(PA.game.yaw, 0.1); PA.debug.step(20); });
  await shot('hand_grip2_level');
  await page.evaluate(() => { PA.debug.key('hl', false); PA.debug.step(40); });
  await shot('hand_grip1');
  await page.evaluate(() => { PA.debug.look(PA.game.yaw + 0.5, -0.5); PA.debug.step(30); });
  await shot('hand_grip1_lookdown');
};
