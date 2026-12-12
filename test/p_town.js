// the town from Fish Quay (its ways announced by their landmarks), a way up over the roofs, inside the Sea Cave, and
// the first stretch's places from the lip; one view group per run (VIEW=quay|roofs|cave|hill)
// usage: SEED=1013 VIEW=quay node test/probe.js test/p_town.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 1013, view = process.env.VIEW || 'quay';
  await page.evaluate(([seed, era]) => { PA.debug.run(seed, undefined, era); }, [seed, process.env.ERA]);
  const info = await page.evaluate((view) => {
    const T = PA.game.region.T, H = T.harbour, F = H.F, town = H.zones.get('town'), [qx, qz] = F.at(0, 0);
    const o = { q: [qx, 2.25 + 1.62, qz], a: F.a, b: F.b, lands: T.landmarks.map((L) => ({ zone: L.zone, cls: L.cls, x: L.x, y: L.y, z: L.z, top: L.top })) };
    o.ways = town.res.map((q) => ({ place: q.place.place, inp: q.inst.ports.in, out: q.inst.ports.outs[0], cr: q.inst.crux[0] && q.inst.crux[0].from, to: q.inst.crux[0] && q.inst.crux[0].to }));
    if (town.cave) { const n = town.cave.net; o.cave = n.nodes.filter((d) => d.room).slice(0, 4).map((d) => [d.x, d.y, d.z]); o.mouth = town.cave.mouth[0]; }
    if (view === 'hill') { const hill = H.zones.get('hill'); o.hill = hill.res.map((q) => ({ place: q.place.place, inp: q.inst.ports.in, out: q.inst.ports.outs[0], a: q.place.F.a })); o.fold = T.fold; }
    return o;
  }, view);
  const at = async (name, eye, target, fov) => {
    await page.evaluate(([e, t, fov]) => { PA.debug.go(e[0], e[2]); PA.debug.step(20); PA.debug.settle(); PA.game.fade = 0; PA.game.fadeTo = 0; for (const g of [PA.game.R.body.root, PA.game.R.hands.root]) g.traverse((o) => { if (o.isMesh) o.visible = false; }); PA.debug.view(e[0], e[1], e[2], t[0], t[1], t[2], fov); }, [eye, target, fov]);
    await shot('town_' + name);
  };
  const q = info.q;
  if (view === 'quay') {
    const lands = info.lands.filter((L) => ['rooftops', 'ropewalk', 'chapel', 'seacave'].includes(L.zone));
    const town3 = lands.slice(0, 3), cx = town3.reduce((s, L) => s + L.x, 0) / town3.length, cz = town3.reduce((s, L) => s + L.z, 0) / town3.length;
    await at('quay', q, [cx, q[1] + 8, cz], 80);
    for (const L of town3) await at('quay_' + L.zone, q, [L.x, (L.y + L.top) / 2, L.z], 35);
  } else if (view === 'roofs') {
    for (const w of info.ways) {
      await at('way_' + w.place, [w.inp[0] - info.a[0] * 6 + info.b[0] * 5, w.inp[1] + 7, w.inp[2] - info.a[1] * 6 + info.b[1] * 5], [w.out[0], w.out[1] - 2, w.out[2]], 70);
      // (from the take-off's edge, as a body stands to jump: the landing and the floor under the gap)
      if (w.cr) { const dx = w.to[0] - w.cr[0], dz = w.to[2] - w.cr[2], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l; await at('crux_' + w.place, [w.cr[0] - ux * 0.4, w.cr[1] + 1.62, w.cr[2] - uz * 0.4], [w.cr[0] + ux * l * 0.6, w.cr[1] - 6, w.cr[2] + uz * l * 0.6], 75); }
    }
    const w = info.ways[0];
    await at('from_lip', [w.out[0] + info.a[0] * 2, w.out[1] + 1.8, w.out[2] + info.a[1] * 2], [q[0], q[1] - 4, q[2]], 80);
  } else if (view === 'cave' && info.cave) {
    await at('cave_mouth', [info.mouth[0] - info.a[0] * 8, 3.5, info.mouth[1] - info.a[1] * 8], [info.mouth[0], 1, info.mouth[1]], 70);
    info.cave.forEach(async () => {});
    for (let k = 0; k < Math.min(3, info.cave.length); k++) { const c = info.cave[k], n = info.cave[k + 1] || info.cave[k]; await at('cave_' + k, [c[0], c[1] + 1.6, c[2]], [n[0] + 2, n[1] + 1.2, n[2] + 2], 85); }
  } else if (view === 'story') {
    const sp = await page.evaluate(() => { const T = PA.game.region.T, H = T.harbour, F = H.F, t = H.zones.get('town'), g = t.graves, hill = H.zones.get('hill'), st = hill && hill.res.map((q) => q.story).find(Boolean); return { g: g && [...F.at(g.s + 3, g.t + 4.5), g.y], a: F.a, st: st && [st.x, st.y, st.z] }; });
    if (sp.g) await at('graves', [sp.g[0] - sp.a[0] * 9 + 4, sp.g[2] + 5, sp.g[1] - sp.a[1] * 9 + 4], [sp.g[0], sp.g[2], sp.g[1]], 60);
    if (sp.st) await at('hill_story', [sp.st[0] + 5, sp.st[1] + 3, sp.st[2] + 5], [sp.st[0], sp.st[1] + 0.5, sp.st[2]], 60);
  } else if (view === 'hill') {
    const w = info.ways[0];
    await at('t1_from_lip', [w.out[0], w.out[1] + 1.8, w.out[2]], [info.fold.x, info.fold.y + 5, info.fold.z], 75);
    for (const h of info.hill) await at('t1_' + h.place, [h.inp[0] - h.a[0] * 6, h.inp[1] + 5, h.inp[2] - h.a[1] * 6], [h.out[0], h.out[1], h.out[2]], 70);
    await at('fold', [info.fold.x - 14, info.fold.y + 6, info.fold.z - 14], [info.fold.x, info.fold.y, info.fold.z], 70);
  }
};
