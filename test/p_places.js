// one establishing shot per place: from the spawn, looking along the first link
const ids = (process.env.PLACES || 'cistern,galleries').split(',');
module.exports = async (page, shot) => {
  await page.evaluate(() => { PA.debug.run(4242); PA.debug.step(10); });
  for (const id of ids) {
    await page.evaluate((id) => {
      PA.debug.place(id); PA.debug.settle();
      const g = PA.game, L = g.chunk, r0 = L.route[0], F = PA.genFrame(r0.from, r0.dir);
      const yaw = Math.atan2(-F.f[0], -F.f[1]);
      PA.debug.look(yaw + 0.35, 0.12);
      PA.debug.step(30);
      document.getElementById('hud').classList.remove('carded');
    }, id);
    await page.waitForTimeout(200);
    await page.evaluate(() => PA.debug.step(2));
    await shot('place_' + id);
  }
};
