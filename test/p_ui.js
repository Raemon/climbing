// what is left on screen: title, a prompt in play, the map, pause
module.exports = async (page, shot) => {
  await page.evaluate(() => { PA.game.manual = true; PA.debug.step(3); });
  await shot('title');
  await page.evaluate(() => { PA.debug.run(4242); PA.debug.step(20); });
  await page.waitForTimeout(900);
  await page.evaluate(() => PA.debug.step(2));
  await shot('play0');
  await page.evaluate(() => { PA.game.unhint(); PA.game.hint('throw', 20); PA.debug.step(2); });
  await page.waitForTimeout(700);
  await shot('play_hint');
  await page.evaluate(() => { const g = PA.game; g.meta.seen = { cistern: 1, galleries: 1, aviary: 1, foundry: 1 }; g.meta.hidden = { cistern: 1 }; g.run.path = ['cistern', 'galleries', 'foundry']; g.map(true); });
  await page.waitForTimeout(400);
  await shot('map');
  await page.evaluate(() => { PA.game.map(false); PA.game.pause(); });
  await page.waitForTimeout(1100);
  await shot('pause');
  const txt = await page.evaluate(() => { const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && +cs.opacity > 0.01; }; const out = {}; for (const id of ['s-title', 's-pause', 's-over', 'hud', 'map']) out[id] = document.getElementById(id).innerText.replace(/\s+/g, ' ').trim(); return out; });
  console.log(JSON.stringify(txt, null, 1));
};
