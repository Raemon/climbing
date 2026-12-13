// the same places in one era: the Long Line, the Guard, Fish Quay, the town, a mid place, a high place, the tower,
// some landmarks up the island and the opening from the spawn
// usage: SEED=1013 ERA=R node test/probe.js test/p_era.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 1013, era = process.env.ERA || 'I';
  await page.evaluate(([seed, era]) => { PA.debug.run(seed, undefined, era); PA.debug.settle(); PA.debug.step(5); }, [seed, era]);
  const V = await page.evaluate(() => {
    const Q = PA.game.region.zones; while (Q.busy()) Q.step(1e9);
    const T = PA.game.region.T, H = T.harbour, F = H.F, S = H.sea.finish(), P = (s, t, y) => { const [x, z] = F.at(s, t); return [x, y, z]; }, v = {};
    const dk = S.deck, q = H.zones.get('town'), w = q.res[0], mid = H.zones.get('mid'), M = mid && ([...mid.zones.values()].find((z) => z.kind === 'chute' || z.kind === 'gardens') || [...mid.zones.values()][0]), hi = T.high && [...T.high.zones.values()][0], tw = PA.game.region.tower;
    v.line = [P(-150, 7, 7), P(-110, 0, 3)];
    v.guard = [[dk.c[0] - F.a[0] * 2, dk.y + 1.7, dk.c[1] - F.a[1] * 2], P(-10, 0, 8)];
    v.quay = [P(-14, 6, 6), P(20, 0, 12)];
    v.town = [[w.inst.ports.in[0] - F.a[0] * 8 + F.b[0] * 8, w.inst.ports.in[1] + 9, w.inst.ports.in[2] - F.a[1] * 8 + F.b[1] * 8], w.inst.ports.outs[0]];
    if (M) { const a = M.in.p, b = M.out.p; v.mid = [[a[0] - (b[0] - a[0]) * 0.3 + 6, Math.max(a[1], b[1]) + 9, a[2] - (b[2] - a[2]) * 0.3 + 6], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]]; }
    if (hi) { const a = hi.inst.ports.in, b = hi.inst.ports.outs[0]; v.high = [[a[0] - (b[0] - a[0]) * 0.3 + 6, Math.max(a[1], b[1]) + 8, a[2] - (b[2] - a[2]) * 0.3 + 6], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]]; }
    const st = T.start;
    for (const L of T.landmarks.filter((q) => ['mine', 'quarry', 'ridge', 'sledge', 'rooftops'].includes(q.zone))) { const dx = st.x - L.x, dz = st.z - L.z, d = Math.hypot(dx, dz) || 1, h = L.top - L.y; v['land_' + L.zone] = [[L.x + (dx / d) * (h + 14), L.y + h * 0.6 + 4, L.z + (dz / d) * (h + 14)], [L.x, L.y + h * 0.45, L.z]]; }
    v.opening = [[st.x, (st.y || 2.5) + 1.7, st.z], P(-150, 0, 4)];
    if (tw) { const f = tw.foot, t = tw.tower; v.tower = [[f.x + 26, f.y + 8, f.z + 26], [f.x, f.y + 22, f.z]]; v.towerfoot = [[t.x + 17, t.y + 2.5, t.z + 13], [t.x, t.y + 12, t.z]]; }
    return v;
  });
  for (const [name, [e, t]] of Object.entries(V).filter(([n]) => !process.env.VIEWS || process.env.VIEWS.split(',').includes(n))) {
    await page.evaluate(([e, t]) => {
      PA.debug.go(t[0], t[2]); PA.debug.settle(); PA.debug.step(20); PA.debug.settle();
      const g = PA.game; g.fade = 0; g.fadeTo = 0; if (g.region.tower) g.region.tower.update(e[0], e[1], e[2], 1e9);
      for (const o of [g.R.body.root, g.R.hands.root]) o.traverse((m) => { if (m.isMesh) m.visible = false; });
      PA.debug.view(e[0], e[1], e[2], t[0], t[1], t[2], 60);
    }, [e, t]);
    await shot('era_' + seed + '_' + name);
  }
};
