// The page opened, the start kept, the page opened again (from what was kept), a little of the climb, the page left and
// opened once more (from where it was left): how long from the game being there to the start being stood on.
// usage: node test/probe.js test/p_open.js
module.exports = async (page) => {
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(() => { const t = setInterval(() => { if (window.PA && PA.game) { clearInterval(t); const g = PA.game; g.draw = function () { g.R.pump(5); }; window.T_GAME = performance.now(); } }, 2); });
  const state = () => page.evaluate(async () => { const g = PA.game, sleep = (ms) => new Promise((r) => setTimeout(r, ms)); while (!g.region.settled) await sleep(5); const r = g.region; return { msGameToSettled: Math.round(performance.now() - T_GAME), seed: g.run.seed, eager: !!r.eager, tape: !!r.tape, tiles: r.tiles.size, state: g.state, pos: [g.player.pos.x, g.player.pos.y, g.player.pos.z].map((v) => +v.toFixed(1)) }; });
  await page.reload(); await page.waitForFunction(() => window.PA && PA.game);
  console.log('first  ', JSON.stringify(await state()));
  for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 1000)); if (await page.evaluate(() => PA.game.region.keepAs === null)) break; }
  await new Promise((r) => setTimeout(r, 2500));
  await page.reload(); await page.waitForFunction(() => window.PA && PA.game);
  console.log('reopen ', JSON.stringify(await state()));
  // play: walk 40 m toward the summit, then leave
  await page.evaluate(async () => { const g = PA.game, r = g.region, sleep = (ms) => new Promise((q) => setTimeout(q, ms)); g.free = true; g.wantPlay = true; g.play(); const S = r.T.summit, sp = r.spawn, D = Math.hypot(S.x - sp.x, S.z - sp.z); for (let d = 0; d <= 40; d += 0.5) { const x = sp.x + (S.x - sp.x) * d / D, z = sp.z + (S.z - sp.z) * d / D; let y = r.groundAt(x, z); if (!(y > -5)) y = Math.max(0.5, r.T.height(x, z)); PA.debug.tp(x, y + 0.02, z); await sleep(30); } g.player.onGround = true; await sleep(3000); g.keepRock(); await sleep(3000); });
  console.log('left at', JSON.stringify(await page.evaluate(() => ({ pos: [PA.game.player.pos.x, PA.game.player.pos.y, PA.game.player.pos.z].map((v) => +v.toFixed(1)), saved: !!localStorage.getItem('onsight.run') || Object.keys(localStorage) }))));
  await page.reload(); await page.waitForFunction(() => window.PA && PA.game);
  console.log('resume ', JSON.stringify(await state()));
  await new Promise((r) => setTimeout(r, 5000));
  console.log('later  ', JSON.stringify(await page.evaluate(() => { const r = PA.game.region; return { tiles: r.tiles.size, solid: [...r.tiles.values()].filter((c) => c.solid).length, ready: r.pool.ws.filter((w) => w.ready).length, failed: r.pool.failed.size }; })), 'errors', JSON.stringify(errs));
};
