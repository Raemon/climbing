// the cliffs of each stretch from a little way off and above, to see how their tops differ, and a broken ledge
// usage: SEED=7 node test/probe.js test/p_shapes.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 7;
  await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5); }, seed);
  const spots = await page.evaluate(() => {
    const T = PA.game.region.T, S = T.summit, st = T.start, out = {};
    for (let i = 0; i < 6000; i++) {
      const f = 0.05 + (i * 0.618) % 0.9, x = st.x + (S.x - st.x) * f + Math.sin(i * 7.1) * 45, z = st.z + (S.z - st.z) * f + Math.cos(i * 5.3) * 45;
      const o = T.heightG(x, z), fr = o[4] - Math.floor(o[4]), above = (1 - fr) / o[6], zone = T.placeAt(x, o[0], z);
      if (out[zone] || o[5] < 6 || above < 6 || above > 9 || T.crevasseAt(x, z).hw > 0) continue;
      const gl = Math.hypot(o[1], o[2]) || 1;
      out[zone] = { x, z, fx: o[1] / gl, fz: o[2] / gl, y: o[0], top: o[0] + o[5] };
    }
    const sites = T.ruins, L = [];
    for (let si = Math.floor(Math.min(st.x, S.x) / 24) - 1; si <= Math.floor(Math.max(st.x, S.x) / 24) + 1 && L.length < 2; si++)
      for (let sj = Math.floor(Math.min(st.z, S.z) / 24) - 1; sj <= Math.floor(Math.max(st.z, S.z) / 24) + 1 && L.length < 2; sj++)
        for (const R of sites.site(si, sj)) if (R.kind === 'ledge') L.push(R.ledge);
    return { zones: out, ledges: L };
  });
  for (const [zone, p] of Object.entries(spots.zones)) {
    await page.evaluate((p) => {
      PA.debug.go(p.x, p.z); PA.debug.settle(); PA.debug.step(2);
      // from downhill and a little above, looking at the riser's top
      PA.debug.view(p.x - p.fx * 10 - p.fz * 6, p.top + 3, p.z - p.fz * 10 + p.fx * 6, p.x + p.fx * 8, p.top - 0.5, p.z + p.fz * 8, 65);
    }, p);
    console.log(zone, JSON.stringify(p));
    await shot('shape_' + zone);
    // and from high over the bench below it, looking down on it
    await page.evaluate((p) => { PA.debug.view(p.x - p.fx * 12, p.y + 16, p.z - p.fz * 12, p.x + p.fx * 2, p.y, p.z + p.fz * 2, 65); }, p);
    await shot('shape_' + zone + '_over');
  }
  let n = 0;
  for (const L of spots.ledges) {
    await page.evaluate((L) => {
      const at = (a, b) => (L.alongX ? [a, L.bw + L.sb * b] : [L.bw + L.sb * b, a]);
      const m = (L.g0 + L.g1) / 2, [cx, cz] = at(m, 0), [ex, ez] = at(m - 9, 9), [tx, tz] = at(m, 1);
      PA.debug.go(cx + (L.alongX ? 0 : L.sb * 3), cz + (L.alongX ? L.sb * 3 : 0)); PA.debug.settle(); PA.debug.step(2);
      PA.debug.view(ex, L.hb + 4, ez, tx, L.hb, tz, 60);
    }, L);
    console.log('ledge', JSON.stringify(L));
    await shot('shape_ledge' + n++);
  }
};
