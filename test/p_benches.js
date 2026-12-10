// the benches of each stretch as a body walking across them sees them: from head height, a little way back, looking
// across the bench along the foot of the riser above, and from over it, to see what there is to vault, catch and hop
// usage: SEED=7 node test/probe.js test/p_benches.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 7, tag = process.env.TAG || '';
  await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5); }, seed);
  const spots = await page.evaluate(() => {
    const T = PA.game.region.T, S = T.summit, st = T.start, out = {};
    for (let i = 0; i < 8000; i++) {
      const f = 0.03 + (i * 0.618) % 0.9, x = st.x + (S.x - st.x) * f + Math.sin(i * 7.1) * 45, z = st.z + (S.z - st.z) * f + Math.cos(i * 5.3) * 45;
      const o = T.heightG(x, z), fr = o[4] - Math.floor(o[4]), above = (1 - fr) / o[6], below = fr / o[6], zone = T.placeAt(x, o[0], z);
      if (out[zone] || o[5] < 5 || above < 5 || below < 3 || T.crevasseAt(x, z).hw > 0 || T.nearPad(x, z, 6)) continue;
      const gl = Math.hypot(o[1], o[2]) || 1;
      out[zone] = { x, z, fx: o[1] / gl, fz: o[2] / gl, y: o[0] };
    }
    return out;
  });
  for (const [zone, p] of Object.entries(spots)) {
    await page.evaluate((p) => {
      PA.debug.go(p.x, p.z); PA.debug.settle(); PA.debug.step(2);
      // standing on the bench, turned to look across it (along the riser), the eye at a body's height
      const g = PA.game.region.groundAt(p.x, p.z);
      PA.debug.view(p.x - p.fz * 6 - p.fx * 1, g + 1.65, p.z + p.fx * 6 - p.fz * 1, p.x + p.fz * 10 + p.fx * 1.5, g + 0.6, p.z - p.fx * 10 + p.fz * 1.5, 70);
    }, p);
    console.log(zone, JSON.stringify(p));
    await shot('bench_' + zone + tag);
    await page.evaluate((p) => { PA.debug.view(p.x - p.fx * 10 - p.fz * 4, p.y + 9, p.z - p.fz * 10 + p.fx * 4, p.x + p.fx * 3, p.y, p.z + p.fz * 3, 65); }, p);
    await shot('bench_' + zone + '_over' + tag);
  }
};
