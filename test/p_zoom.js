// the mouse wheel: rolled back it leaves the eyes for behind the climber, further each notch; forward, back in
module.exports = async (page, shot) => {
  await page.evaluate(() => { PA.debug.run(7); PA.debug.settle(); PA.debug.step(20); });
  const roll = async (dy, n) => { for (let i = 0; i < n; i++) await page.evaluate((dy) => PA.game.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, bubbles: true, cancelable: true })), dy); await page.evaluate(() => PA.debug.step(40)); };
  const st = () => page.evaluate(() => ({ view: PA.game.set.view, zoom: PA.game.set.zoom, d: PA.game.cam3.d }));
  console.log('start', JSON.stringify(await st())); await shot('zoom0');
  await roll(100, 1); console.log('out 1', JSON.stringify(await st())); await shot('zoom1');
  await roll(100, 6); console.log('out 7', JSON.stringify(await st())); await shot('zoom7');
  await roll(-100, 12); console.log('in 12', JSON.stringify(await st())); await shot('zoomin');
};
