module.exports = async (page, shot) => {
  await page.evaluate(() => { PA.debug.run(4242); PA.debug.step(5); const g = PA.game; g.meta.seen = { cistern: 1, galleries: 1, aviary: 1, foundry: 1 }; g.run.path = ['cistern', 'galleries', 'foundry']; const rf = g.R.frame.bind(g.R); let on = false; g.R.frame = (s) => { if (on) rf(s); }; window.__r = (v) => { on = v; };
    const p = g.player; PA.debug.tp(p.pos.x + 40, p.pos.y + 3, p.pos.z + 40); for (let i = 0; i < 1500 && g.state !== 'over'; i++) PA.debug.step(1); on = true; PA.debug.step(1); on = false; });
  await page.waitForTimeout(1500);
  await shot('death_720');
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.waitForTimeout(600);
  await page.evaluate(() => { window.__r(true); PA.game.resize(); PA.debug.step(1); window.__r(false); });
  await page.waitForTimeout(400);
  await shot('death_600');
  const vis = await page.evaluate(() => { const b = document.getElementById('b-again').getBoundingClientRect(); return { top: b.top, bottom: b.bottom, vh: innerHeight }; });
  console.log('button', JSON.stringify(vis));
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(300);
  console.log('after R', JSON.stringify(await page.evaluate(() => ({ state: PA.game.state, place: PA.game.level.place.id, attempts: PA.game.meta.attempts }))));
};
