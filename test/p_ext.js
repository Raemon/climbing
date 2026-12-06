// outside views of the hands on a hold, to check the grip itself
const path = require('path');
module.exports = async (page) => {
  const out = path.join(__dirname, 'out');
  await page.evaluate(() => {
    const d = PA.debug, g = PA.game;
    d.run(4242); d.step(5);
    const w = g.level.route.find((r) => r.type === 'wall'), F = [[0, 1], [1, 0], [0, -1], [-1, 0]][w.dir];
    window.__aim = (x, y, z) => { const e = g.player.eye, dx = x - e.x, dy = y - e.y, dz = z - e.z; d.look(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))); };
    const g0 = w.grips[0]; window.__g = w.grips; window.__F = F;
    d.tp(g0.x - F[0] * 0.45, w.from.y + 0.02, g0.z - F[1] * 0.45); window.__aim(g0.x, g0.y, g0.z); d.step(30);
    d.key('hl', true); d.key('hr', true); d.step(40);
    // outside camera: off the wall, a little above, looking at a point
    window.__ext = (px, py, pz, back, up, side, fov) => { const n = g.player.hn; d.view(px + n.x * back + n.z * side, py + up, pz + n.z * back - n.x * side, px, py, pz, fov || 34); };
  });
  const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') });
  const mid = () => page.evaluate(() => { const h = PA.game.player.hands; return [(h[0].hold.x + h[1].hold.x) / 2, h[0].hold.y, (h[0].hold.z + h[1].hold.z) / 2]; });
  let m = await mid();
  await page.evaluate((m) => window.__ext(m[0], m[1], m[2], 0.55, 0.25, 0, 34), m); await shot('ext_two_front');
  await page.evaluate((m) => window.__ext(m[0], m[1] - 0.05, m[2], 0.3, 0.02, 0.6, 30), m); await shot('ext_two_side');
  // one hand off, looking at the next hold: the idle hand
  await page.evaluate(() => { PA.debug.key('hr', false); PA.debug.step(30); const q = window.__g[1]; window.__aim(q.x, q.y, q.z); PA.debug.step(40); });
  await page.evaluate((m) => window.__ext(m[0] + 0.1, m[1] + 0.25, m[2], 1.1, 0.3, 0.5, 40), m); await shot('ext_idle');
  // shifted sideways on both hands: the wrists turn
  await page.evaluate(() => { PA.debug.key('hr', true); PA.debug.step(30); PA.debug.key('f', true); PA.debug.step(60); PA.debug.key('f', false); PA.debug.step(20); });
  const h = await page.evaluate(() => PA.game.player.hands.map((q) => q.hold && [q.hold.x, q.hold.y, q.hold.z]));
  await page.evaluate((h) => window.__ext(h[1][0], h[1][1], h[1][2], 0.4, 0.18, 0.1, 30), h); await shot('ext_high');
  await page.evaluate((h) => window.__ext(h[0][0], h[0][1], h[0][2], 0.4, 0.18, -0.1, 30), h); await shot('ext_low');
};
