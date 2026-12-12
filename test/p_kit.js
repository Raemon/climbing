// the Iron kit laid out in rows on the Haar's sea (kit_iron.js show): each object from a quarter off its bow and above
// usage: SEED=1013 ONLY=ship,coaster node test/probe.js test/p_kit.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 1013, only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  await page.evaluate((seed) => { PA.KitIron.showing = true; PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5); }, seed);
  const kit = await page.evaluate(() => PA.game.region.T.harbour.kit.map((k) => ({ kind: k.kind, x: k.x, z: k.z, y: k.y, a: k.F.a, bb: k.obj.bbox })));
  for (const k of kit) {
    if (only && !only.includes(k.kind)) continue;
    await page.evaluate((k) => {
      const bb = k.bb, size = Math.max(bb.s1 - bb.s0, bb.t1 - bb.t0, bb.y1 - Math.max(0, bb.y0)), d = size * 0.95 + 6, b = [-k.a[1], k.a[0]];
      const cy = k.y + Math.max(1, (Math.max(0, bb.y0) + bb.y1) / 2);
      PA.debug.go(k.x, k.z); PA.debug.settle(); PA.debug.step(2); PA.debug.settle();
      const ex = k.x + (k.a[0] * 0.75 - b[0] * 0.9) * d, ez = k.z + (k.a[1] * 0.75 - b[1] * 0.9) * d;
      const up = ['graving', 'floatdock', 'keelhull', 'containers'].includes(k.kind) ? 0.75 : 0.35;
      PA.debug.view(ex, cy + d * up, ez, k.x, cy, k.z, 50);
    }, k);
    console.log(k.kind, JSON.stringify(k.bb));
    await shot('kit_' + k.kind);
  }
};
module.exports.air = true;
