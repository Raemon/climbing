// the mountain from the shore and from a few heights on the way to the summit, looking up and looking back
// usage: SEED=7 node test/probe.js test/p_world.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 7;
  await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(30); PA.debug.settle(); PA.debug.step(5); }, seed);
  console.log('start', JSON.stringify(await page.evaluate(() => PA.debug.info())));
  await shot('world_start');
  await page.evaluate(() => { PA.debug.look(PA.game.yaw, 0.35); PA.debug.step(3); });
  await shot('world_start_up');
  for (const f of [0.35, 0.6, 0.85]) {
    const info = await page.evaluate((f) => {
      const R = PA.game.region, S = R.T.summit, st = R.T.start, x = st.x + (S.x - st.x) * f, z = st.z + (S.z - st.z) * f;
      const y = PA.debug.go(x, z, R.spawn.yaw); PA.debug.settle(); PA.debug.step(20); PA.debug.settle(); PA.debug.step(3);
      return { y, place: PA.debug.info().place };
    }, f);
    console.log(f, JSON.stringify(info));
    await shot('world_' + f);
    await page.evaluate(() => { PA.debug.look(PA.game.yaw + Math.PI, -0.1); PA.debug.step(3); });
    await shot('world_' + f + '_back');
  }
};
// and from the air: the far mountain and the tiles grown around the climber
module.exports.air = true;
