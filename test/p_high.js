// the high places (zones_high.js): each zone from the bench at its way in, and from a camera off to one side; the Gauge
// looking up at the three Tier 4 landmarks; the walk up to the Tower Foot with the tower over it
// usage: SEED=1013 [ONLY=tree,foot] node test/probe.js test/p_high.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 1013, only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  await page.evaluate(([seed, era]) => { PA.debug.run(seed, undefined, era); PA.debug.settle(); PA.debug.step(5); }, [seed, process.env.ERA]);
  const ids = await page.evaluate(() => { const T = PA.game.region.T, H = T.high || (T.high = new PA.ZonesHigh.High(T)); return H.nodes.map((n) => n.id); });
  const at = async (name, fn, arg) => {
    if (only && !only.includes(name) && !only.includes(name.split('_')[0])) return;
    const info = await page.evaluate(fn, arg);
    await page.evaluate(() => { PA.debug.settle(); PA.debug.step(20); PA.debug.settle(); PA.debug.step(3); PA.game.fade = 0; PA.game.fadeTo = 0; });
    // (in the light of where the eye is, at once)
    await page.evaluate((v) => { const g = PA.game, p = v || [g.player.pos.x, g.player.pos.y + 1.6, g.player.pos.z]; g.R.setLook(g.region.placeAt(p[0], p[1], p[2]), g.lookOpts(), true); }, info && info.view);
    if (info && info.view) await page.evaluate((v) => PA.debug.view(...v), info.view);
    console.log(name, JSON.stringify(info));
    await shot('high_' + name);
  };
  // stand at a zone's way in, looking along it; then a camera off its side, looking at its middle
  const zone = (o) => {
    const g = PA.game, T = g.region.T, H = T.high, n = T.graph.nodes[o.id], res = H.zone(n), I = res.inst;
    const xs = I.boxes.filter((b) => b.role !== 'floor').map((b) => b.a), B = xs.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3]), Math.max(a[4], b[4]), Math.max(a[5], b[5])], [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
    const cx = (B[0] + B[3]) / 2, cz = (B[2] + B[5]) / 2, cy = (B[1] + B[4]) / 2, p = I.ports.in;
    g.region.update(cx, cz, Infinity); g.drain(true);
    PA.debug.tp(p[0], p[1] + 0.02, p[2]);
    g.region.update(p[0], p[2], Infinity); g.drain(true);
    g.yaw = Math.atan2(-(cx - p[0]), -(cz - p[2])); g.pitch = o.pitch || 0.15;
    if (!o.side) return { id: o.id, place: n.place, crux: n.inputs.crux, sig: res.der.sig, canonical: res.canonical, ok: res.report.ok, in: p.map((v) => +v.toFixed(1)) };
    // (the side the fewest of the zone's own boxes stand between it and the middle on, then the lowest)
    const w = Math.max(B[3] - B[0], B[5] - B[2]), d = w * (o.near ? 0.45 : 0.75) + (o.near ? 8 : 20), mid = [cx, cy + 2, cz];
    const vs = [[cx + 6, cz + d], [cx + 6, cz - d], [cx + d, cz + 6], [cx - d, cz + 6]].map(([x, z]) => [x, Math.max(B[4] + (o.near ? 8 : 20), T.height(x, z) + 6), z]);
    // (and whatever else the world has standing in the way: sampled along the line, the near half most)
    const W = g.region.world, inWorld = (v) => { let n = 0; for (let k = 1; k <= 24; k++) { const t = k / 40, x = v[0] + (mid[0] - v[0]) * t, y = v[1] + (mid[1] - v[1]) * t, z = v[2] + (mid[2] - v[2]) * t; if (W.query(x - 0.1, y - 0.1, z - 0.1, x + 0.1, y + 0.1, z + 0.1, []).some((b) => !b.thin)) n++; } return n; };
    // (across the view, not only down its middle: lines to points either side of the middle, a third of the way out)
    const ground = (v) => { let n = 0; const L = Math.hypot(mid[0] - v[0], mid[2] - v[2]), ux = -(mid[2] - v[2]) / L, uz = (mid[0] - v[0]) / L; for (const f of [-0.35, -0.18, 0, 0.18, 0.35]) { const tx = mid[0] + ux * f * L, tz = mid[2] + uz * f * L; for (let k = 1; k <= 20; k++) { const t = k / 20, x = v[0] + (tx - v[0]) * t, z = v[2] + (tz - v[2]) * t, y = v[1] + (mid[1] - v[1]) * t; if (T.height(x, z) > y) n++; if (W.query(x - 0.2, y - 0.2, z - 0.2, x + 0.2, y + 0.2, z + 0.2, []).some((b) => !b.thin)) n++; } } return n; };
    const crowd = (v) => ground(v) * 10 + (W.query(v[0] - 6, v[1] - 6, v[2] - 6, v[0] + 6, v[1] + 6, v[2] + 6, []).some((b) => !b.thin) ? 100 : 0);
    const hid = (v) => crowd(v) + inWorld(v) * 4 + I.boxes.filter((b) => b.kind === 'solid' && b.role !== 'floor' && PA.ZonesHigh.segBox([v, mid], b.a) && !(v[0] >= b.a[0] && v[0] <= b.a[3] && v[2] >= b.a[2] && v[2] <= b.a[5])).length;
    const v = vs.map((q) => [q, hid(q)]).reduce((a, b) => (b[1] < a[1] || (b[1] === a[1] && b[0][1] < a[0][1]) ? b : a))[0];
    return { id: o.id, view: [...v, cx, cy + 2, cz, 55] };
  };
  for (const id of ids) {
    await at(id + '_in', zone, { id, pitch: 0.2 });
    await at(id + '_side', zone, { id, side: 1 });
    await at(id + '_near', zone, { id, side: 1, near: true });
    // (and at a Tier 4 crux's take-off, looking over it)
    await at(id + '_crux', (id) => { const g = PA.game, T = g.region.T, n = T.graph.nodes[id]; if (n.tier !== 4) return null; const res = T.high.zone(n), ps = res.route.parts, k = ps.findIndex((p) => p.crux); if (k < 1) return null; const top = (p) => res.inst.boxes.filter((b) => b.src === p.id && b.kind !== 'thin').sort((a, b) => b.a[4] - a.a[4])[0], A = top(ps[k - 1]), B = top(ps[k]); if (!A || !B) return null; const f = [(A.a[0] + A.a[3]) / 2, A.a[4], (A.a[2] + A.a[5]) / 2], t = [(B.a[0] + B.a[3]) / 2, B.a[4], (B.a[2] + B.a[5]) / 2]; g.region.update(f[0], f[2], Infinity); g.drain(true); PA.debug.tp(f[0], f[1] + 0.02, f[2]); g.yaw = Math.atan2(-(t[0] - f[0]), -(t[2] - f[2])); g.pitch = 0.45; return { id, from: f.map((v) => +v.toFixed(1)), to: t.map((v) => +v.toFixed(1)) }; }, id);
  }
  // the Gauge: the three options of Tier 4 above the cloud
  await at('gauge', () => { const g = PA.game, T = g.region.T, v = PA.HaarGraph.viewOf(T.graph, 'gauge'), H = T.high; const ls = H.lands.filter((L) => T.graph.nodes[L.zone].tier === 4); const mx = ls.reduce((a, L) => a + L.x, 0) / ls.length, mz = ls.reduce((a, L) => a + L.z, 0) / ls.length; PA.debug.go(v.x, v.z, Math.atan2(-(mx - v.x), -(mz - v.z))); g.pitch = 0.12; return { at: [v.x, v.y, v.z].map((x) => +x.toFixed(0)), lands: ls.map((L) => L.cls) }; });
  // a fork's lookout: stood on it, looking between its options
  await at('lookout', () => { const g = PA.game, T = g.region.T, H = T.high, f = PA.ZonesHigh.forks(T, H.lands).find((x) => !x.side && x.node !== 'gauge'), ls = H.lands.filter((L) => f.opts.includes(L.id)), mx = ls.reduce((a, L) => a + L.x, 0) / ls.length, mz = ls.reduce((a, L) => a + L.z, 0) / ls.length; g.region.update(f.x, f.z, Infinity); g.drain(true); PA.debug.tp(f.x, f.y - 1.62 + 0.02, f.z); g.yaw = Math.atan2(-(mx - f.x), -(mz - f.z)); g.pitch = 0.05; return { fork: f.id, opts: f.opts, at: [f.x, f.y, f.z].map((v) => +v.toFixed(1)) }; });
  // the Tower Foot: from the way out of a Tier 6 zone, and from a camera below it with the tower above
  await at('foot_walk', () => { const g = PA.game, T = g.region.T, H = T.high, n = H.nodes.find((x) => x.tier === 6), res = H.zone(n), p = res.inst.ports.outs[0], f = H.foot; g.region.update(p[0], p[2], Infinity); g.drain(true); PA.debug.tp(p[0], p[1] + 0.02, p[2]); g.yaw = Math.atan2(-(f.x - p[0]), -(f.z - p[2])); g.pitch = 0.35; if (g.region.tower) g.region.tower.update(p[0], p[1], p[2], Infinity); return { from: n.id, out: p.map((v) => +v.toFixed(1)), foot: [f.x, f.y, f.z].map((v) => +v.toFixed(1)) }; });
  await at('foot_view', () => { const g = PA.game, T = g.region.T, H = T.high, f = H.foot, TW = H.tower(), ft = TW.foot; PA.debug.go(f.x + (ft.x - f.x) * 2.2, f.z + (ft.z - f.z) * 2.2); if (g.region.tower) g.region.tower.update(f.x, f.y, f.z, Infinity); const dx = ft.x - f.x, dz = ft.z - f.z, l = Math.hypot(dx, dz) || 1; return { view: [f.x + (dx / l) * 45, f.y + 6, f.z + (dz / l) * 45, TW.x, f.y + 40, TW.z, 70] }; });
};
module.exports.air = true;
