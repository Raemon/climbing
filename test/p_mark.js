// the mark of where a free hand would land: a white line along the edge, as wide as the hand
// usage: SEED=7 node test/probe.js test/p_mark.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 7;
  await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5); }, seed);
  const T = await page.evaluate(() => {
    const R = PA.game.region, W = R.world, p0 = PA.game.player.pos;
    const Ls = W.ledgesNear(p0.x, p0.z, 14, [], p0.y - 6, p0.y + 8).filter((L) => L.len > 0.4 && L.cls === 2);
    for (const L of Ls) {
      const hx = L.alongZ ? L.e : (L.lo + L.hi) / 2, hz = L.alongZ ? (L.lo + L.hi) / 2 : L.e;
      const x = hx + L.nx * 0.55, z = hz + L.nz * 0.55, g = R.groundAt(x, z);
      if (!(L.y - g > 1.4 && L.y - g < 1.9)) continue;
      PA.debug.tp(x, g + 0.02, z); PA.debug.look(Math.atan2(L.nx, L.nz), 0); PA.debug.step(20);
      const p = PA.game.player;
      if (!p.onGround || Math.hypot(p.pos.x - x, p.pos.z - z) > 0.1) continue;
      return { hx, hy: L.y, hz, len: L.len };
    }
  });
  console.log('hold', JSON.stringify(T));
  if (!T) return;
  await page.evaluate((T) => {
    const p = PA.game.player, e = p.eye;
    for (let k = 0; k < 4; k++) { const dx = T.hx - e.x, dz = T.hz - e.z; PA.debug.look(Math.atan2(-dx, -dz), Math.atan2(T.hy - e.y, Math.hypot(dx, dz))); PA.debug.step(10); }
  }, T);
  const m = await page.evaluate(() => PA.game.marks.map((c) => c && { x: c.x, y: c.y, z: c.z, two: c.two }));
  console.log('marks', JSON.stringify(m));
  await shot('mark');
};
