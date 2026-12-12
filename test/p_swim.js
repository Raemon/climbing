// the Haar's sea: in the water off the pier, the cold coming on (cold_0, cold_6, cold_10: seconds in), then the run
// kept, the page loaded again, and Continue: the climber where it was
// usage: SEED=1013 node test/probe.js test/p_swim.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 1013;
  await page.evaluate((seed) => {
    PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5);
    const H = PA.game.region.T.harbour, F = H.F, e = H.path[1], [x, z] = F.at(e.s1 - 2, e.t1 + 3);
    PA.debug.go(x, z, Math.atan2(F.a[0], F.a[1]) + 0.9); PA.debug.tp(x, -1.45, z); PA.debug.look(PA.game.yaw, 0.12);
  }, seed);
  for (const [n, secs] of [[0, 0.5], [6, 5.5], [10, 4]]) {
    await page.evaluate((secs) => { PA.debug.sim(Math.round(secs * 60)); PA.debug.settle(); PA.debug.step(2); }, secs);
    console.log('cold_' + n, JSON.stringify(await page.evaluate(() => { const i = PA.debug.info(); return { mode: i.mode, y: i.pos[1].toFixed(2), cold: i.cold.toFixed(2), state: i.state }; })));
    await shot('cold_' + n);
  }
  // kept, and taken up again after the page is loaded afresh
  const kept = await page.evaluate(() => { PA.debug.sim(30); PA.game.manual = false; const k = PA.debug.keep(); return k && { pos: k.player.pos, mode: k.player.mode, cold: k.player.cold, t: k.t }; });
  console.log('kept', JSON.stringify(kept));
  await page.reload();
  await page.waitForFunction(() => window.PA && window.PA.game, null, { timeout: 60000 });
  const title = await page.evaluate(() => ({ state: PA.game.state, runs: !document.getElementById('runs').hidden }));
  console.log('title', JSON.stringify(title));
  await page.waitForFunction(() => PA.game.region.settled, null, { timeout: 60000 });
  await shot('continue_title');
  await page.evaluate(() => { PA.game.manual = true; PA.game.free = true; document.getElementById('b-continue').click(); PA.debug.step(2); });
  const back = await page.evaluate(() => { const p = PA.game.player; return { state: PA.game.state, pos: p.pos, mode: p.mode, cold: p.cold, t: PA.game.run.t, runs: !document.getElementById('runs').hidden }; });
  console.log('continued', JSON.stringify(back));
  const d = Math.hypot(back.pos.x - kept.pos.x, back.pos.y - kept.pos.y, back.pos.z - kept.pos.z);
  if (!title.runs || d > 0.05 || back.mode !== kept.mode) { console.log('FAIL: not taken up where it was left (' + d.toFixed(3) + ' m)'); process.exitCode = 1; } else console.log('ok: taken up again ' + d.toFixed(3) + ' m from where it was kept');
};
