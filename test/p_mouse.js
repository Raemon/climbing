// real mouse events (not the debug hooks): start from the title with a click, then take a hold with each button
module.exports = async (page) => {
  const st = () => page.evaluate(() => { const g = PA.game, p = g.player; return { state: g.state, locked: g.locked, free: g.free, manual: !!g.manual, mode: p.mode, ground: p.onGround, hands: p.hands.map((h) => h.state + (h.armed ? '+' : '')), held: Object.keys(g.held).filter((k) => g.held[k]).join(','), yaw: +g.yaw.toFixed(2), el: document.pointerLockElement ? document.pointerLockElement.tagName : null, active: document.activeElement && document.activeElement.tagName }; });
  console.log('boot', JSON.stringify(await st()));
  await page.mouse.click(640, 360);
  await page.waitForTimeout(2500);
  console.log('after title click', JSON.stringify(await st()));
  if (process.env.FAKELOCK) {
    await page.evaluate(() => { const g = PA.game; Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => g.canvas }); g.free = false; document.dispatchEvent(new Event('pointerlockchange')); });
    console.log('faked lock', JSON.stringify(await st()));
  }
  await page.evaluate(() => {
    const g = PA.game, d = PA.debug, w = g.level.route.find((r) => r.type === 'wall'), F = [[0, 1], [1, 0], [0, -1], [-1, 0]][w.dir], g0 = w.grips[0];
    d.tp(g0.x - F[0] * 0.45, w.from.y + 0.02, g0.z - F[1] * 0.45);
    const e = g.player.eye, dx = g0.x - e.x, dy = g0.y - e.y, dz = g0.z - e.z; d.look(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
    window.__g0 = g0;
  });
  await page.waitForTimeout(1500);
  console.log('at wall', JSON.stringify(await st()));
  const aim = () => page.evaluate(() => { const g = PA.game, d = PA.debug, g0 = window.__g0, e = g.player.eye, dx = g0.x - e.x, dy = g0.y - e.y, dz = g0.z - e.z; d.look(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))); });
  // a quick click keeps the hold; a second click, looking away, lets go
  await aim(); await page.mouse.down(); await page.waitForTimeout(60); await page.mouse.up();
  await page.waitForTimeout(2000);
  console.log('quick click', JSON.stringify(await st()));
  await page.evaluate(() => PA.debug.look(PA.game.yaw, -1.2));
  await page.waitForTimeout(600);
  await page.mouse.down(); await page.waitForTimeout(60); await page.mouse.up();
  await page.waitForTimeout(2000);
  console.log('second click', JSON.stringify(await st()));
  for (const button of ['left', 'right']) {
    await page.evaluate(() => { const g = PA.game, d = PA.debug, g0 = window.__g0, e = g.player.eye, dx = g0.x - e.x, dy = g0.y - e.y, dz = g0.z - e.z; d.look(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))); });
    await page.mouse.down({ button });
    await page.waitForTimeout(2500);
    console.log(button + ' down', JSON.stringify(await st()));
    await page.mouse.up({ button });
    await page.waitForTimeout(1200);
    console.log(button + ' up', JSON.stringify(await st()));
  }
  await page.mouse.move(700, 360, { steps: 4 });
  await page.waitForTimeout(600);
  console.log('after move', JSON.stringify(await st()));
};
