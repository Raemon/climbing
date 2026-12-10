// the Tablelands: the shore, the row of one of everything above it, and for each stretch the piece it leans on, seen
// from head height in front of it and from above
// usage: SEED=7 node test/probe.js test/p_tablelands.js   (ONLY=pillars,cliff to shoot just those)
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 7, only = (process.env.ONLY || '').split(',').filter(Boolean);
  await page.evaluate((seed) => { PA.debug.run(seed, 'tablelands'); PA.debug.settle(); PA.debug.step(30); PA.debug.settle(); PA.debug.step(5); }, seed);
  console.log('start', JSON.stringify(await page.evaluate(() => PA.debug.info())));
  if (!only.length) {
    await shot('tl_start');
    await page.evaluate(() => { PA.debug.look(PA.game.yaw, 0.3); PA.debug.step(3); });
    await shot('tl_start_up');
    // the shore's row from above and behind the landing
    await page.evaluate(() => {
      const T = PA.game.region.T, st = T.start, L = T.line, fx = L.ax === 0 ? L.fs : 0, fz = L.ax === 1 ? L.fs : 0;
      PA.debug.go(st.x + fx * 50, st.z + fz * 50); PA.debug.settle(); PA.debug.step(20); PA.debug.settle();
      PA.debug.view(st.x - fx * 30 + fz * 40, st.y + 45, st.z - fz * 30 + fx * 40, st.x + fx * 60, st.y + 6, st.z + fz * 60, 55);
    });
    await shot('tl_row_air');
  }
  // the pieces each stretch leans on: the one of each kind nearest the line up
  const kinds = only.length ? only : ['gap', 'wallrun', 'blocks', 'seracs', 'crag', 'pillars', 'fins', 'hurdles', 'table', 'cliff'];
  for (const kind of kinds) {
    const info = await page.evaluate((kind) => {
      const T = PA.game.region.T, st = T.start, S = T.summit;
      const L = Math.hypot(S.x - st.x, S.z - st.z), ux = (S.x - st.x) / L, uz = (S.z - st.z) / L;
      let best = null, bd = 1e9;
      for (const P of T.pieces) {
        if (P.kind !== kind) continue;
        const cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, side = Math.abs(-(cx - st.x) * uz + (cz - st.z) * ux);
        if (side < bd) { bd = side; best = P; }
      }
      if (!best) return null;
      const F = best.F, gx = F.x(-6, 0), gz = F.z(-6, 0), yaw = Math.atan2(-(F.x(1, 0) - F.x(0, 0)), -(F.z(1, 0) - F.z(0, 0)));
      PA.debug.go(gx, gz, yaw); PA.debug.settle(); PA.debug.step(20); PA.debug.settle(); PA.debug.look(yaw, 0.12); PA.debug.step(3);
      return { x: gx, z: gz, place: PA.debug.info().place, y: PA.debug.info().pos[1], box: [best.x0, best.z0, best.x1, best.z1] };
    }, kind);
    if (!info) { console.log(kind, 'none'); continue; }
    console.log(kind, JSON.stringify(info));
    await shot('tl_' + kind);
    await page.evaluate(() => {
      const T = PA.game.region.T, p = PA.game.player.pos, yaw = PA.game.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      PA.debug.view(p.x - fx * 14 - fz * 22, p.y + 26, p.z - fz * 14 + fx * 22, p.x + fx * 16, p.y + 2, p.z + fz * 16, 55);
    });
    await shot('tl_' + kind + '_air');
  }
};
