// The second and third tiers, the lid and the Gauge in the game: each place built where the planner put it (zones_mid.js
// place, the Mine by zones_mine.js), stood on at its way in looking along it, and seen from a camera over its cutting;
// the cloud lid from under it and from over it on a lid line; inside the Mine.
// usage: SEED=1013 [ONLY=gardens,mine] node test/probe.js test/p_mid.js   (shots in test/out/mid_*.png)
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 1013, only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5); }, seed);
  const built = await page.evaluate(() => {
    const T = PA.game.region.T, G = T.graph, out = {};
    for (const n of Object.values(G.nodes)) {
      if (!n.place || !['gardens', 'incline', 'woods', 'chute', 'lid', 'mine'].includes(n.place)) continue;
      let P = null;
      if (n.place === 'mine') { for (let k = 0; k < 12 && !P; k++) P = PA.ZonesMine.place(T, n, T.seed + k); if (P) { PA.ZonesMid.inject(T, P.pieces); out[n.id] = { kind: 'mine', seed: P.res.seed, head: P.head, exit: P.exit, d: P.d, sig: P.res.sig, nodes: P.res.net.nodes.filter((q) => q.room).map((q) => [q.x, q.y, q.z]) }; continue; } }
      P = PA.ZonesMid.place(T, n.place === 'mine' ? 'rifts' : n.place, { node: n.id });
      if (!P) continue;
      PA.ZonesMid.inject(T, P.pieces);
      const inPad = P.res.route.parts.find((p) => p.role === 'in').m.boxes[0].a, b = P.res.inst.boxes;
      let X0 = 1e9, Z0 = 1e9, X1 = -1e9, Z1 = -1e9, Y1 = -1e9;
      for (const q of b) { X0 = Math.min(X0, q.a[0]); Z0 = Math.min(Z0, q.a[2]); X1 = Math.max(X1, q.a[3]); Z1 = Math.max(Z1, q.a[5]); Y1 = Math.max(Y1, q.a[4]); }
      const tops = P.res.route.parts.filter((p) => p.kind === 'move' || p.kind === 'pad'), mid = tops[Math.floor(tops.length / 2)].m.boxes[0].a, side = (p) => { const a = p.bay || p.m.boxes[0].a, F = p.F || p.m.F, c = [(a[0] + a[3]) / 2, (a[2] + a[5]) / 2], w = Math.min(a[3] - a[0], a[5] - a[2]) / 2 + 2.5; let fy = -1e9; for (const q of b) if (q.role === 'floor' && Math.abs(c[0] + F.n[0] * w - (q.a[0] + q.a[3]) / 2) < 1 && Math.abs(c[1] + F.n[1] * w - (q.a[2] + q.a[5]) / 2) < 3) fy = Math.max(fy, q.a[4]); return fy > -1e8 && { eye: [c[0] + F.n[0] * w - F.d[0] * 3, fy + 1.6, c[1] + F.n[1] * w - F.d[1] * 3], at: [c[0], fy + 2.5, c[1]] }; };
      const fl = tops.filter((p) => p.bay).concat(tops).map(side).find(Boolean);
      out[n.id] = { kind: n.place === 'mine' ? 'rifts' : n.place, in: [(inPad[0] + inPad[3]) / 2, inPad[4], (inPad[2] + inPad[5]) / 2], d: P.at.d, box: [X0, Z0, X1, Z1, Y1], mid: [(mid[0] + mid[3]) / 2, mid[4], (mid[2] + mid[5]) / 2], floor: fl, ok: P.res.report.ok, canonical: P.res.canonical, sig: P.res.der && P.res.der.sig, crux: P.res.inst.crux.map((c) => c.verb), bays: tops.filter((p) => p.bay).length };
    }
    const g = PA.ZonesMid.placeGauge(T);
    PA.ZonesMid.inject(T, g.pieces);
    out.gauge = { kind: 'gauge', at: [g.at.o[0], g.at.y, g.at.o[1]], ok: g.res.report.ok };
    return out;
  });
  console.log(JSON.stringify(built));
  const at = async (name, fn, arg) => {
    if (only && !only.some((o) => name.startsWith(o))) return;
    const info = await page.evaluate(fn, arg);
    await page.evaluate(() => { PA.debug.settle(); PA.debug.step(20); PA.debug.settle(); PA.debug.step(3); });
    if (info && info.view) await page.evaluate((v) => PA.debug.view(...v), info.view);
    console.log(name, JSON.stringify(info));
    await shot('mid_' + name);
  };
  // stand at (x, y, z) facing along d, the tiles round about built first
  const stand = (o) => {
    const g = PA.game, R = g.region;
    R.update(o.x, o.z, Infinity); g.drain(true);
    PA.debug.tp(o.x, o.y + 0.02, o.z);
    g.yaw = Math.atan2(-o.d[0], -o.d[1]) + (o.turn || 0); g.pitch = o.pitch || 0;
    return { at: [o.x, o.y, o.z], view: o.view || null };
  };
  for (const [id, z] of Object.entries(built)) {
    if (z.kind === 'gauge') {
      await at('gauge', stand, { x: z.at[0] - 4, y: z.at[1], z: z.at[2] - 4, d: [1, 1], pitch: 0.2, view: [z.at[0] - 18, z.at[1] + 7, z.at[2] - 14, z.at[0], z.at[1] + 4, z.at[2], 55] });
      continue;
    }
    if (z.kind === 'mine') {
      const h = z.head;
      await at(id + '_head', stand, { x: h.x - z.d[0] * 10, y: h.y + 0.5, z: h.z - z.d[1] * 10, d: z.d, pitch: 0.15 });
      const nd = z.nodes[Math.floor(z.nodes.length / 2)] || [h.x, h.y - 8, h.z];
      await at(id + '_inside', stand, { x: nd[0], y: nd[1], z: nd[2], d: z.d, pitch: 0.05 });
      const nd2 = z.nodes[z.nodes.length - 1] || nd;
      await at(id + '_inside2', stand, { x: nd2[0], y: nd2[1], z: nd2[2], d: z.d, turn: Math.PI, pitch: 0.1 });
      await at(id + '_adit', stand, { x: z.exit.x - z.d[0] * 6, y: z.exit.y + 0.2, z: z.exit.z - z.d[1] * 6, d: [-z.d[0], -z.d[1]], pitch: -0.05 });
      continue;
    }
    const [x, y, zz] = z.in, B = z.box, cx = (B[0] + B[2]) / 2, cz = (B[1] + B[3]) / 2, side = z.d[0] ? [0, 1] : [1, 0], W = Math.max(B[2] - B[0], B[3] - B[1]);
    await at(id + '_in', stand, { x: x - z.d[0] * 1.5, y, z: zz - z.d[1] * 1.5, d: z.d, pitch: -0.08 });
    const ex = z.mid[0] + side[0] * 22 - z.d[0] * 26, ez = z.mid[2] + side[1] * 22 - z.d[1] * 26, ey = await page.evaluate(([x, z, y]) => Math.max(y, PA.game.region.T.height(x, z) + 10), [ex, ez, z.mid[1] + 18]);
    await at(id + '_over', stand, { x, y, z: zz, d: z.d, view: [ex, ey, ez, z.mid[0] + z.d[0] * 8, z.mid[1] - 2, z.mid[2] + z.d[1] * 8, 60] });
    if (z.floor) await at(id + '_floor', stand, { x: z.floor.eye[0], y: z.floor.eye[1] - 1.6, z: z.floor.eye[2], d: z.d, view: [...z.floor.eye, ...z.floor.at, 85] });
    if (z.kind === 'lid') {
      // the cloud lid: from the cutting under it looking up, and from the out pad over it looking back down
      await at(id + '_under', stand, { x, y, z: zz, d: z.d, pitch: 0.55 });
      await at(id + '_above', stand, { x: B[0] + (B[2] - B[0]) * (z.d[0] > 0 ? 0.95 : z.d[0] < 0 ? 0.05 : 0.5), y: B[4] + 0.1, z: B[1] + (B[3] - B[1]) * (z.d[1] > 0 ? 0.95 : z.d[1] < 0 ? 0.05 : 0.5), d: [-z.d[0], -z.d[1]], pitch: -0.35, view: [cx, B[4] + 30, cz, cx - z.d[0] * 40, B[4] - 25, cz - z.d[1] * 40, 70] });
    }
  }
};
