// the tower on the summit: from the hill below it, from its foot, and from on it at several heights, looking up and
// out; and from a camera standing off it at each height
// usage: SEED=1013 [ONLY=lid,f5] node test/probe.js test/p_tower.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 1013;
  await page.evaluate(([seed, era]) => { PA.debug.run(seed, undefined, era); PA.debug.settle(); PA.debug.step(5); }, [seed, process.env.ERA]);
  const at = async (name, fn, arg) => {
    if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) return;
    const info = await page.evaluate(fn, arg);
    await page.evaluate(() => { PA.debug.settle(); PA.debug.step(20); PA.debug.settle(); PA.debug.step(3); PA.game.fade = 0; PA.game.fadeTo = 0; });
    await page.evaluate((v) => { const g = PA.game, p = v || [g.player.pos.x, g.player.pos.y + 1.6, g.player.pos.z]; g.R.setLook(g.region.placeAt(p[0], p[1], p[2]), g.lookOpts(), true); }, info && info.view);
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
    g.yaw = o.out ? out : out + Math.PI + (o.turn || 0); g.pitch = o.pitch || 0;
    const v = o.cam ? [TW.x + o.cam[0], Y + o.cam[1], TW.z + o.cam[2], TW.x, Y + o.cam[3], TW.z, o.cam[4] || 40] : null;
    return { h: +(y - Y).toFixed(1), base: +Y.toFixed(1), view: v };
  };
  // the hill below: above the cloud, looking up at the summit
  await at('hill', () => { const T = PA.game.region.T, S = T.summit, o = T.shore; let best = null; for (let k = 0.3; k < 0.95; k += 0.01) { const x = o.x + (S.x - o.x) * k, z = o.z + (S.z - o.z) * k, h = T.height(x, z); if (h > T.cloud.hi + 12) { best = [x, z]; break; } } const y = PA.debug.go(best[0], best[1], Math.atan2(-(S.x - best[0]), -(S.z - best[1]))); PA.debug.look(PA.game.yaw, 0.35); return { y, d: Math.hypot(S.x - best[0], S.z - best[1]) }; });
  // from the hill at two heights, a camera looking at the summit: just over the cloud, and nearly at the summit
  for (const [name, f] of [['lid', 0], ['near', 1]]) await at(name, (f) => { const g = PA.game, R = g.region, T = R.T, S = T.summit, TW = R.tower.tower, o = T.shore; let best = null; for (let k = 0.3; k < 0.99; k += 0.005) { const x = o.x + (S.x - o.x) * k, z = o.z + (S.z - o.z) * k, h = T.height(x, z); if (f ? h > S.y - 14 : h > T.cloud.hi + 3) { best = [x, z, h]; break; } } const y = PA.debug.go(best[0], best[1]); const d = Math.hypot(S.x - best[0], S.z - best[1]), ux = (best[0] - S.x) / d, uz = (best[1] - S.z) / d, back = f ? 60 : 0; return { y, d, view: [best[0] + ux * back, y + (f ? 30 : 14), best[1] + uz * back, TW.x, TW.y + 100, TW.z, 75] }; }, f);
  // at the foot, looking up
  await at('foot', () => { const R = PA.game.region, TW = R.tower.tower, f = TW.foot, x = TW.x + (f.x - TW.x) * 2.6, z = TW.z + (f.z - TW.z) * 2.6; const y = PA.debug.go(x, z, Math.atan2(-(TW.x - x), -(TW.z - z))); PA.debug.look(PA.game.yaw, 0.55); return { y }; });
  for (const [name, o] of [['f1', { h: 12, turn: 1.25, pitch: 0.25 }], ['f2', { h: 40, turn: 1.0, pitch: 0.35 }], ['f4', { h: 92, turn: 0.6, pitch: 0.4 }], ['f5', { h: 130, turn: 0.4, pitch: 0.45 }], ['f6', { h: 185, turn: -0.4, pitch: 0.35 }], ['pier', { h: 218, turn: 0.3, pitch: -0.05 }]]) await at(name, stand, o);
  // from a camera standing off the tower, with the climber at each height (so what is streamed, and what shows from afar)
  // the Last Pier's head and its lantern, from off its end and a little under it
  await at('pier_head', () => { const g = PA.game, R = g.region, TW = R.tower.tower, H = TW.head, x = (H.x0 + H.x1) / 2, z = (H.z0 + H.z1) / 2; R.update(x, z, Infinity); PA.debug.tp(x, H.y1 + 0.02, z); R.tower.update(x, H.y1, z, Infinity); g.drain(true); const dx = x - TW.x, dz = z - TW.z, l = Math.hypot(dx, dz) || 1; return { view: [x + (dx / l) * 16 + (dz / l) * 6, H.y1 - 3, z + (dz / l) * 16 - (dx / l) * 6, x, H.y1 + 1, z, 60] }; });
  // the Bell, from off it at its own height, the tower behind it
  await at('bell', () => { const g = PA.game, R = g.region, TW = R.tower.tower, b = TW.bell; if (!b) return null; R.update(b.x, b.z, Infinity); R.tower.update(b.x, b.y, b.z, Infinity); g.drain(true); PA.debug.tp(TW.foot ? TW.foot.x : b.x, b.y + 40, TW.foot ? TW.foot.z : b.z); R.tower.update(b.x, b.y, b.z, Infinity); g.drain(true); const dx = b.x - TW.x, dz = b.z - TW.z, l = Math.hypot(dx, dz) || 1, d = 6 + b.m * 3; return { at: [b.x, b.y, b.z].map((v) => +v.toFixed(1)), m: b.m, view: [b.x + (dx / l) * d, b.y + b.m * 0.8, b.z + (dz / l) * d, b.x, b.y + b.m * 0.6, b.z, 50] }; });
  for (const [name, o] of [['side_low', { h: 20, cam: [45, 10, 40, 40, 60] }], ['side_mid', { h: 110, cam: [45, 100, 40, 115, 60] }], ['side_high', { h: 200, cam: [45, 185, 40, 200, 60] }]]) await at(name, stand, o);
};
module.exports.air = true;
