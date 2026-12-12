// the tower on the summit: from the hill below it, from its foot, and from on it at several heights, looking up and
// out; and from a camera standing off it at each height
// usage: SEED=1013 node test/probe.js test/p_tower.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 1013;
  await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5); }, seed);
  const at = async (name, fn, arg) => {
    const info = await page.evaluate(fn, arg);
    await page.evaluate(() => { PA.debug.settle(); PA.debug.step(20); PA.debug.settle(); PA.debug.step(3); });
    if (info && info.view) await page.evaluate((v) => PA.debug.view(...v), info.view);
    console.log(name, JSON.stringify(info));
    await shot('tower_' + name);
  };
  // stand on the tower's way at height h above its foot (the nearest platform), facing yaw, looking up by pitch
  const stand = (o) => {
    const g = PA.game, R = g.region, TW = R.tower.tower, Y = TW.y;
    let best = null;
    for (const n of TW.nodes) { const b = n.box; if (b.role === 'route' && b.x1 - b.x0 > 1.4 && b.z1 - b.z0 > 1.4 && (!best || Math.abs(b.y1 - Y - o.h) < Math.abs(best.y1 - Y - o.h))) best = b; }
    const x = (best.x0 + best.x1) / 2, z = (best.z0 + best.z1) / 2, y = best.y1;
    R.update(x, z, Infinity); R.tower.update(x, y, z, Infinity); g.drain(true);
    PA.debug.tp(x, y + 0.02, z);
    const out = Math.atan2(-(x - TW.x), -(z - TW.z));
    g.yaw = o.out ? out + Math.PI : out + (o.turn || 0); g.pitch = o.pitch || 0;
    const v = o.cam ? [TW.x + o.cam[0], Y + o.cam[1], TW.z + o.cam[2], TW.x, Y + o.cam[3], TW.z, o.cam[4] || 40] : null;
    return { h: +(y - Y).toFixed(1), base: +Y.toFixed(1), view: v };
  };
  // the hill below: above the cloud, looking up at the summit
  await at('hill', () => { const T = PA.game.region.T, S = T.summit, o = T.shore; let best = null; for (let k = 0.3; k < 0.95; k += 0.01) { const x = o.x + (S.x - o.x) * k, z = o.z + (S.z - o.z) * k, h = T.height(x, z); if (h > T.cloud.hi + 12) { best = [x, z]; break; } } const y = PA.debug.go(best[0], best[1], Math.atan2(-(S.x - best[0]), -(S.z - best[1]))); PA.debug.look(PA.game.yaw, 0.35); return { y, d: Math.hypot(S.x - best[0], S.z - best[1]) }; });
  // at the foot, looking up
  await at('foot', () => { const R = PA.game.region, TW = R.tower.tower, f = TW.foot, x = TW.x + (f.x - TW.x) * 2.6, z = TW.z + (f.z - TW.z) * 2.6; const y = PA.debug.go(x, z, Math.atan2(-(TW.x - x), -(TW.z - z))); PA.debug.look(PA.game.yaw, 0.55); return { y }; });
  for (const [name, o] of [['f1', { h: 12, turn: -0.6, pitch: 0.2 }], ['f3', { h: 66, turn: 0.5, pitch: 0.5 }], ['f5', { h: 130, turn: 0.4, pitch: 0.45 }], ['f6', { h: 185, turn: -0.4, pitch: 0.35 }], ['pier', { h: 218, out: true, pitch: -0.2 }]]) await at(name, stand, o);
  // from a camera standing off the tower, with the climber at each height (so what is streamed, and what shows from afar)
  for (const [name, o] of [['side_low', { h: 20, cam: [120, 40, 90, 70, 50] }], ['side_mid', { h: 110, cam: [110, 120, 80, 120, 55] }], ['side_high', { h: 200, cam: [100, 200, 90, 150, 60] }]]) await at(name, stand, o);
};
module.exports.air = true;
