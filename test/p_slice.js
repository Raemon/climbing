// the Iron sea's slice: along the Long Line, from the Guard's deck at each option's landmark, and inside Crane Basin
// and the Graving Docks; then a fly-through of each option from its way in to Fish Quay
// usage: SEED=1013 node test/probe.js test/p_slice.js    FLY=1 for the fly-through shots
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 1013;
  await page.evaluate(([seed, era]) => { PA.debug.run(seed, undefined, era); PA.debug.settle(); PA.debug.step(5); }, [seed, process.env.ERA]);
  const at = async (name, fn, arg) => {
    const info = await page.evaluate(fn, arg);
    await page.evaluate(() => { PA.debug.settle(); PA.debug.step(20); PA.debug.settle(); PA.debug.step(3); });
    console.log(name, JSON.stringify(info));
    await shot('slice_' + seed + '_' + name);
  };
  // stand at (x, z) on the highest top there, looking at (tx, ty, tz)
  await page.evaluate(() => {
    window.standLook = (x, z, tx, ty, tz) => {
      const y = PA.debug.go(x, z), yaw = Math.atan2(-(tx - x), -(tz - z)), d = Math.hypot(tx - x, tz - z);
      PA.debug.look(yaw, Math.atan2(ty - y - 1.6, d));
      return { y: +y.toFixed(2) };
    };
    window.sea = () => PA.game.region.T.harbour.sea;
    window.port = (res, k) => { const p = k === 'in' ? res.inst.ports.in : res.inst.ports.outs[0]; return p; };
  });
  // from a free camera at c looking at t, the ground under t streamed in first
  const view = async (name, fn, arg) => {
    const v = await page.evaluate(fn, arg);
    await page.evaluate((v) => { PA.debug.go(...(v.g || [v.t[0], v.t[2]])); PA.debug.settle(); PA.debug.step(20); PA.debug.settle(); PA.debug.step(3); PA.debug.view(...v.c, ...v.t, v.fov || 50); }, v);
    console.log(name, JSON.stringify(v));
    await shot('slice_' + seed + '_' + name);
  };
  // the Long Line: from the pier head, from the middle of the first leg, and its last leg at the Guard
  await at('line_pier', () => { const S = sea(), a = PA.game.region.T.harbour.start, b = port(S.legs[0], 'out'); return standLook(a.x, a.z, b[0], 3, b[2]); });
  await at('line_mid', () => { const S = sea(), L = S.legs[Math.min(1, S.legs.length - 1)], a = port(L, 'in'), b = port(L, 'out'); return standLook(a[0], a[2], b[0], 3, b[2]); });
  await at('line_cruxleg', () => { const S = sea(), L = S.legs.find((l) => l.inst.crux.length) || S.legs[0], c = L.inst.crux[0], p = L.inst.ports.in; return standLook(p[0], p[2], c.to[0], c.to[1], c.to[2]); });
  await at('guard_approach', () => { const S = sea(), G = S.zones.guard, a = port(G, 'in'), b = port(G, 'out'); return standLook(a[0] - 3 * (b[0] - a[0]) / Math.hypot(b[0] - a[0], b[2] - a[2]), a[2] - 3 * (b[2] - a[2]) / Math.hypot(b[0] - a[0], b[2] - a[2]), b[0], b[1] + 2, b[2]); });
  // from the Guard's deck: each option's landmark
  for (const k of [0, 1, 2]) await at('guard_to_' + k, (k) => { const S = sea(), D = S.deck, A = S.anchors[k], b = A.obj.bbox, [x, z] = A.F.at((b.s0 + b.s1) / 2, (b.t0 + b.t1) / 2); return Object.assign(standLook(D.c[0], D.c[1], x, b.y1 * 0.6, z), { place: A.place }); }, k);
  await at('guard_both', () => { const S = sea(), D = S.deck, F = S.F, [x, z] = F.at(PA.SeaZones.AT.quay, 0); return standLook(D.c[0], D.c[1], x, 6, z); });
  // inside each option: from its rest (the split's meeting) at the crux, and from the crux's take-off down the line
  const nOpt = await page.evaluate(() => sea().options.length);
  for (let k = 0; k < nOpt; k++) {
    await at('opt' + k + '_climb', (k) => { const S = sea(), z = S.zones[S.options[k].place], c = z.inst.crux[0], m = z.route.parts.find((p) => p.role === 'meet') || z.route.parts[3], [x, zz] = m.m.F.at(-1, 0); return Object.assign(standLook(x, zz, c.from[0], c.from[1], c.from[2]), { place: S.options[k].place, sig: z.der.sig }); }, k);
    await at('opt' + k + '_crux', (k) => { const S = sea(), z = S.zones[S.options[k].place], c = z.inst.crux[0], dx = c.to[0] - c.from[0], dz = c.to[2] - c.from[2], l = Math.hypot(dx, dz) || 1; return standLook(c.from[0] - dx / l * 1.5, c.from[2] - dz / l * 1.5, c.to[0] + dx / l * 4, c.to[1] - 4, c.to[2] + dz / l * 4); }, k);
    await at('opt' + k + '_quay', (k) => { const S = sea(), z = S.zones[S.options[k].place], o = z.inst.ports.outs[0], c = z.inst.crux[0]; return standLook(o[0], o[2], c.from[0], c.from[1], c.from[2]); }, k);
  }
  // Fish Quay: from the lamp along the apron each way, the market along its back
  for (const k of [-1, 1]) await at('quay_market' + (k > 0 ? 'R' : 'L'), (k) => { const S = sea(), F = S.F, [x, z] = F.at(PA.SeaZones.AT.quay + 2, 0), [tx, tz] = F.at(PA.SeaZones.AT.quay + 4, 30 * k); return standLook(x, z, tx, 3, tz); }, k);
  // (last: a free camera leaves the player's view as it is not)
  // the Long Line's hulls from the water beside them
  for (const k of [0, 1]) await view('line_side' + k, (k) => { const S = sea(), L = S.legs[Math.min(k, S.legs.length - 1)], a = port(L, 'in'), b = port(L, 'out'), mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2; const sd = (PA.game.region.T.harbour.berth || { side: -1 }).side * -1; return { c: [mx + S.F.b[0] * 22 * sd, 4, mz + S.F.b[1] * 22 * sd], t: [mx, 1.5, mz] }; }, k);
  for (let k = 0; k < nOpt; k++) await view('opt' + k + '_side', (k) => { const S = sea(), z = S.zones[S.options[k].place], c = z.inst.crux[0], o = z.inst.ports.in, mx = (o[0] + c.from[0]) / 2, mz = (o[2] + c.from[2]) / 2; const sd = S.options[k].side, bx = S.F.b[0] * sd, bz = S.F.b[1] * sd; return { c: [mx + bx * 40 - S.F.a[0] * 12, 16, mz + bz * 40 - S.F.a[1] * 12], t: [mx, 5, mz], g: S.deck.c, fov: 60 }; }, k);
  if (process.env.FLY) {
    for (let k = 0; k < nOpt; k++) {
      const n = await page.evaluate((k) => { const S = sea(); return S.zones[S.options[k].place].route.parts.filter((p) => p.kind === 'move').length; }, k);
      for (let i = 0; i < n; i += 2) await at('fly' + k + '_' + String(i).padStart(2, '0'), ([k, i]) => { const S = sea(), z = S.zones[S.options[k].place], ms = z.route.parts.filter((p) => p.kind === 'move'), p = ms[i], [x, zz] = p.F.at(-1.5, 0), L = p.m.landing, [tx, tz] = p.F.at(L.s1 + 2, 0); return Object.assign(standLook(x, zz, tx, L.y + 0.5, tz), { v: p.v }); }, [k, i]);
    }
  }
};
module.exports.air = true;
