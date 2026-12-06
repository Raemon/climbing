// gate -> next place, death screen, restart, summit win
const inject = require('./gbot');
module.exports = async (page, shot) => {
  await page.evaluate(() => { PA.debug.run(4242); PA.debug.step(5); });
  await inject(page);
  const info = await page.evaluate(() => PA.game.level.route.map((L, i) => i + ':' + L.type + ':' + L.road).join(' '));
  console.log(info);
  // 1. through the normal-route door of the Sump
  const gi = await page.evaluate(() => PA.game.level.route.findIndex((L) => L.type === 'gate' && L.road === 'low'));
  let r = await page.evaluate((gi) => window.__link(gi), gi);
  console.log('gate link', JSON.stringify(r));
  // walk on through the door itself
  r = await page.evaluate(() => { const g = PA.game, G = g.level.gates.find((q) => q.road === 'low'), p = g.player; g.yaw = Math.atan2(-(G.x - p.pos.x), -(G.z - p.pos.z)); g.pitch = 0; g.held.f = true; let n = 0; while (g.state === 'play' && n++ < 600) { g.acc = 0; g.advance(1 / 120); } g.held.f = false; return { state: g.state, n, d: Math.hypot(G.x - p.pos.x, G.z - p.pos.z).toFixed(2) }; });
  console.log('walked to the door', JSON.stringify(r));
  await page.evaluate(() => { PA.debug.step(12); window.__render(true); PA.debug.step(1); window.__render(false); });
  await shot('flow_fade');
  r = await page.evaluate(() => { for (let i = 0; i < 400 && PA.game.state !== 'play'; i++) PA.debug.step(1); PA.debug.step(40); window.__render(true); PA.debug.step(1); window.__render(false); return { ...PA.debug.info(), path: PA.game.run.path }; });
  console.log('after gate', JSON.stringify(r));
  await page.waitForTimeout(900);
  await shot('flow_arrive');
  // 2. the map after two places
  await page.evaluate(() => PA.game.map(true)); await page.waitForTimeout(500); await shot('flow_map'); await page.evaluate(() => PA.game.map(false));
  // 3. fall off: death screen
  await page.evaluate(() => { const g = PA.game, p = g.player; PA.debug.tp(p.pos.x + 40, p.pos.y + 3, p.pos.z + 40); });
  r = await page.evaluate(() => { for (let i = 0; i < 1500 && PA.game.state !== 'over'; i++) PA.debug.step(1); window.__render(true); PA.debug.step(1); window.__render(false); return { state: PA.game.state, cause: PA.game.deathCause, score: document.getElementById('over-score').textContent }; });
  console.log('death', JSON.stringify(r));
  await page.waitForTimeout(1600);
  await shot('flow_death');
  // 4. go again (a click in the first 0.6 s is ignored)
  await page.click('#s-over', { position: { x: 200, y: 200 } });
  r = await page.evaluate(() => { const s = PA.game.state; PA.debug.step(90); return s; });
  console.log('early click ignored:', r === 'over');
  await page.click('#s-over', { position: { x: 200, y: 200 } });
  await page.waitForTimeout(300);
  r = await page.evaluate(() => { PA.game.manual = true; PA.debug.step(30); return { ...PA.debug.info(), attempts: PA.game.meta.attempts }; });
  console.log('again', JSON.stringify(r));
  // 5. the top
  await page.evaluate(() => { PA.game.free = true; if (PA.game.state !== 'play') { PA.game.wantPlay = true; PA.game.play(); } PA.debug.place('summit'); PA.debug.step(5); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.__render(true); PA.debug.step(1); window.__render(false); });
  await shot('flow_summit');
  const n = await page.evaluate(() => PA.game.level.route.length);
  for (let i = 0; i < n; i++) { r = await page.evaluate((i) => window.__link(i), i); console.log('summit link', i, JSON.stringify(r)); if (r.state !== 'play') break; }
  r = await page.evaluate(() => { const g = PA.game, p = g.player, G = g.level.gates.find((q) => q.lamp); return { state: g.state, pos: [p.pos.x, p.pos.y, p.pos.z].map((v) => +v.toFixed(1)), lamp: G && [G.x, G.y, G.z, G.hw, G.h].map((v) => +v.toFixed(1)) }; });
  console.log('at top', JSON.stringify(r));
  if (r.state === 'play' && r.lamp) { await page.evaluate((l) => { PA.debug.tp(l[0], l[1] + 0.05, l[2]); PA.debug.step(3); }, r.lamp); }
  await page.evaluate(() => { PA.debug.step(40); window.__render(true); PA.debug.step(1); window.__render(false); });
  await shot('flow_win_fade');
  r = await page.evaluate(() => { for (let i = 0; i < 1500 && PA.game.state !== 'over'; i++) PA.debug.step(1); window.__render(true); PA.debug.step(1); window.__render(false); return { state: PA.game.state, score: document.getElementById('over-score').textContent, won: document.getElementById('over-score').className }; });
  console.log('win', JSON.stringify(r));
  await page.waitForTimeout(1600);
  await shot('flow_win');
};
