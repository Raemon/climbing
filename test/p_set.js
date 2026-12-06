// pause panel: switches and sliders change the settings they stand for
module.exports = async (page, shot) => {
  await page.evaluate(() => { PA.game.manual = true; PA.debug.run(4242); PA.debug.step(20); PA.game.pause(); });
  await page.waitForTimeout(1100);
  const before = await page.evaluate(() => ({ ...PA.game.set }));
  for (const id of ['o-grip', 'o-invert', 'o-calm', 'o-marks']) await page.click('#' + id);
  await page.click('label[for=o-invert]');           // label click flips it back
  await page.evaluate(() => { const q = document.getElementById('o-quality'); q.value = 1; q.dispatchEvent(new Event('input', { bubbles: true })); });
  const after = await page.evaluate(() => ({ set: { ...PA.game.set }, aria: ['o-grip', 'o-invert', 'o-calm', 'o-marks'].map((i) => document.getElementById(i).getAttribute('aria-checked')), grip: PA.game.player.gripMode, saved: JSON.parse(localStorage.getItem(Object.keys(localStorage)[0]) || '{}').set }));
  console.log('before', JSON.stringify(before));
  console.log('after ', JSON.stringify(after));
  await page.waitForTimeout(400);
  await shot('pause2');
  // win screen
  await page.evaluate(() => { PA.game.run.t = 754; PA.game.meta.seen = { cistern: 1, galleries: 1, foundry: 1, vault: 1, summit: 1 }; PA.game.run.path = ['cistern', 'galleries', 'foundry', 'vault', 'summit']; PA.game.showOver(true); });
  await page.waitForTimeout(1200);
  await shot('win2');
};
