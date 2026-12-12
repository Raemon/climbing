// the landmark layer: the quay fork's options through the mist, all three at once and each alone; measured contrast
// against the model's
// usage: SEED=1013 node test/probe.js test/p_land.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 1013;
  await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5); }, seed);
  const fork = await page.evaluate(() => {
    const T = PA.game.region.T, f = T.forks[0], opts = f.opts.map((id) => T.landmarks.find((L) => L.id === id));
    PA.debug.go(f.x, f.z); PA.debug.settle();
    return { eye: { x: f.x, y: f.y, z: f.z }, opts: opts.map((L) => ({ id: L.id, cls: L.cls, x: L.x, y: L.y, z: L.z, top: L.top })) };
  });
  const view = async (name, L, fov) => {
    await page.evaluate(([f, L, fov]) => {
      const e = f.eye, ty = L ? (L.y + L.top) / 2 : e.y + 14, c = L || { x: f.opts.reduce((s, o) => s + o.x, 0) / f.opts.length, z: f.opts.reduce((s, o) => s + o.z, 0) / f.opts.length };
      PA.debug.step(30); PA.debug.settle();
      // (the view is from the climber's eye: the climber and their hands are not drawn, or they are seen from inside)
      for (const g of [PA.game.R.body.root, PA.game.R.hands.root]) g.traverse((o) => { if (o.isMesh) o.visible = false; });
      PA.debug.view(e.x, e.y, e.z, c.x, ty, c.z, fov);
    }, [fork, L, fov]);
    await shot('land_' + name);
  };
  console.log(seed, JSON.stringify(fork));
  await view('fork', null, 62);
  for (const L of fork.opts) await view(L.cls, L, 30);
};
