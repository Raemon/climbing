// the Haar: the town from the quay, the tower's top, and the cloud from in it and from above
// usage: SEED=1013 node test/probe.js test/p_haar.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 1013;
  await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5); }, seed);
  const at = async (name, fn) => {
    const info = await page.evaluate(fn);
    await page.evaluate(() => { PA.debug.settle(); PA.debug.step(20); PA.debug.settle(); PA.debug.step(3); });
    console.log(name, JSON.stringify(info), JSON.stringify(await page.evaluate(() => PA.debug.info().place)));
    await shot('haar_' + name);
  };
  // on the quay, looking up the town
  await at('quay', () => { const H = PA.game.region.T.harbour, F = H.F, [x, z] = F.at(-2, 3); const y = PA.debug.go(x, z, Math.atan2(-F.a[0], -F.a[1])); PA.debug.look(PA.game.yaw, 0.25); return y; });
  // on the wall-run sea wall's jetty, looking along it
  await at('wallrun', () => { const H = PA.game.region.T.harbour, F = H.F, e = H.path.find((q) => q.wall); const [x, z] = F.at(e.s1 - 5, (e.t0 + e.t1) / 2); const y = PA.debug.go(x, z, Math.atan2(-F.a[0], -F.a[1])); PA.debug.look(PA.game.yaw, 0); return y; });
  // on the tower, looking back over the town to the sea
  await at('tower', () => { const H = PA.game.region.T.harbour, F = H.F, [x, z] = F.at(H.tower.s0 + 1, (H.tower.t0 + H.tower.t1) / 2); const y = PA.debug.go(x, z, Math.atan2(F.a[0], F.a[1])); PA.debug.look(PA.game.yaw, -0.15); return y; });
  // in the cloud and above it
  for (const [name, f] of [['cloud', 0.5], ['above', 0.72]]) {
    await at(name, (f) => { const T = PA.game.region.T, S = T.summit, o = T.shore; let best = null; for (let k = 0.3; k < 0.95; k += 0.01) { const x = o.x + (S.x - o.x) * k, z = o.z + (S.z - o.z) * k, h = T.height(x, z); if (f === 0.5 ? Math.abs(h - T.cloud.y) < 2.5 : h > T.cloud.hi + 8) { best = [x, z]; break; } } const y = PA.debug.go(best[0], best[1], Math.atan2(S.x - o.x, S.z - o.z)); PA.debug.look(PA.game.yaw, -0.12); return { y, cloud: T.cloud }; }, f);
  }
};
module.exports.air = true;
