// the Iron kit laid out in rows on the Haar's sea (kit_iron.js show): each object from a quarter off its bow and above
// usage: SEED=1013 ONLY=ship,coaster node test/probe.js test/p_kit.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 1013, only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  // (every shot in the light of the start: a body set down on a tall object's top would be in a higher stretch's mist)
  await page.evaluate((seed) => { PA.KitIron.showing = true; PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5); PA.kitLook = PA.game.chunk.place; }, seed);
  const kit = await page.evaluate(() => PA.game.region.T.harbour.kit.map((k) => ({ kind: k.kind, x: k.x, z: k.z, y: k.y, a: k.F.a, bb: k.obj.bbox })));
  let n = 0;
  for (const k of kit) {
    if (only && !only.includes(k.kind)) continue;
    // (a fresh run every few shots: a long one fogs over)
    if (n++ && n % 8 === 1) await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5); }, seed);
    await page.evaluate((k) => {
      const bb = k.bb, size = Math.max(bb.s1 - bb.s0, bb.t1 - bb.t0, bb.y1 - Math.max(0, bb.y0)), d = size * 0.8 + 6, b = [-k.a[1], k.a[0]];
      const cy = k.y + Math.max(1, (Math.max(0, bb.y0) + bb.y1) / 2);
      PA.debug.go(k.x, k.z); PA.debug.settle(); PA.game.R.setLook(PA.kitLook, PA.game.lookOpts(), true); PA.debug.step(2); PA.debug.settle();
      // the graving dock from over its mouth, down the length of its pit
      if (k.kind === 'graving') {
        const m = (bb.s1 - (bb.s0 + bb.s1) / 2) + 14;
        PA.debug.view(k.x + k.a[0] * m - b[0] * 6, k.y + bb.y1 + 16, k.z + k.a[1] * m - b[1] * 6, k.x - k.a[0] * 6, k.y + 2, k.z - k.a[1] * 6, 55);
        return;
      }
      const ex = k.x + (k.a[0] * 0.75 - b[0] * 0.9) * d, ez = k.z + (k.a[1] * 0.75 - b[1] * 0.9) * d;
      const up = ['floatdock', 'keelhull', 'containers', 'slipway'].includes(k.kind) ? 0.6 : 0.35;
      PA.debug.view(ex, cy + d * up, ez, k.x, cy, k.z, 50);
    }, k);
    console.log(k.kind, JSON.stringify(k.bb));
    await shot('kit_' + k.kind);
  }
};
module.exports.air = true;
