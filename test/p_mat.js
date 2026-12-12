// material cells: a pier out at sea built of each, with a slab, glass, a beam, a chain and an ashlar block
// usage: node test/probe.js test/p_mat.js
module.exports = async (page, shot) => {
  await page.evaluate(() => { PA.debug.run(1013); PA.debug.settle(); PA.debug.step(5); });
  const info = await page.evaluate(() => {
    const T = PA.game.region.T, D0 = PA.Ruins.Draft, c = PA.cell, out = Math.atan2(T.start.z - T.summit.z, T.start.x - T.summit.x);
    const X = Math.round((T.start.x + Math.cos(out) * 160) / 16) * 16 + 4, Z = Math.round((T.start.z + Math.sin(out) * 160) / 16) * 16 + 4;
    const D = new D0(T, 1, X, Z);
    D.put(X, X + 14, -16, 1.5, Z, Z + 8, c('plate', 0));
    D.put(X, X + 14, 1.25, 1.5, Z, Z + 8, c('plate', 4));
    D.put(X, X + 14, -0.5, 0.5, Z, Z + 8, c('plate', 1));
    D.put(X + 1, X + 6, 1.5, 6, Z + 6, Z + 7, c('brick', 0));
    D.put(X + 1, X + 6, 5.5, 6, Z + 6, Z + 7, c('brick', 3));
    D.put(X + 1, X + 6, 3, 3.25, Z + 6, Z + 7, c('brick', 5));
    D.put(X + 2, X + 3, 3.5, 4.75, Z + 6, Z + 6.5, c('glass', 0));
    D.put(X + 4, X + 5, 3.5, 4.75, Z + 6, Z + 6.5, c('glass', 2));
    D.put(X + 6.5, X + 8, 1.5, 8, Z + 6, Z + 7.5, c('plate', 2));
    D.put(X + 8.5, X + 13, 1.5, 4, Z + 5.5, Z + 7.5, c('lime', 0));
    D.put(X + 8.5, X + 13, 4, 4.5, Z + 5.5, Z + 7.5, c('turf', 1));
    D.put(X + 9, X + 10, 1.5, 7, Z + 1, Z + 2, c('iron', 0));
    D.put(X + 12, X + 13, 1.5, 7, Z + 1, Z + 2, c('iron', 3));
    for (let s = 0; s < 5; s++) D.put(X + 1 + s * 0.5, X + 4, 1.5, 1.75 + s * 0.5, Z + 1, Z + 3.5, c('plate', 3), false, [-1, 0]);
    D.extras.push({ x0: X + 9, x1: X + 13, y0: 7, y1: 7.5, z0: Z + 1, z1: Z + 2, kind: 'beam', mat: c('plate', 2) });
    D.extras.push({ x0: X + 11.45, x1: X + 11.55, y0: 4.5, y1: 7, z0: Z + 1.45, z1: Z + 1.55, kind: 'chain', thin: true });
    D.extras.push({ x0: X + 5, x1: X + 6, y0: 1.5, y1: 2.25, z0: Z + 1, z1: Z + 2, kind: 'ashlar' });
    const R = D.finish(), base = T.ruinsIn.bind(T);
    T.ruinsIn = (x0, z0, x1, z1) => base(x0, z0, x1, z1).concat(R.box.x1 > x0 && R.box.x0 < x1 && R.box.z1 > z0 && R.box.z0 < z1 ? [R] : []);
    const y = PA.debug.go(X + 7, Z + 4);
    return { X, Z, y };
  });
  await page.evaluate(() => { PA.debug.settle(); PA.debug.step(20); PA.debug.settle(); PA.debug.step(3); });
  console.log('mat', JSON.stringify(info), JSON.stringify(await page.evaluate(() => PA.debug.info())));
  for (const [name, p, t, fov] of [['mat', [-2, 6, -7], [7, 3, 5], 55], ['mat_near', [8.5, 3.2, 1.5], [4, 3.6, 6.5], 55]]) {
    await page.evaluate(([X, Z, p, t, fov]) => PA.debug.view(X + p[0], p[1], Z + p[2], X + t[0], t[1], Z + t[2], fov), [info.X, info.Z, p, t, fov]);
    await shot(name);
  }
};
module.exports.air = true;
