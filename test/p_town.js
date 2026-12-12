// the town from Fish Quay: its three ways up announced by their landmarks, the town round them, and the rooftops from
// up a way; usage: SEED=1013 node test/probe.js test/p_town.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 1013;
  await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5); }, seed);
  const info = await page.evaluate(() => {
    const T = PA.game.region.T, H = T.harbour, F = H.F, town = H.zones.get('town'), [qx, qz] = F.at(0, 0);
    PA.debug.go(qx, qz); PA.debug.settle();
    const ways = town.res.map((q) => ({ place: q.place.place, crux: q.place.crux[0], inp: q.inst.ports.in, out: q.inst.ports.outs[0], cr: q.inst.crux[0] && q.inst.crux[0].from }));
    return { q: [qx, 2.25 + 1.62, qz], a: F.a, b: F.b, lands: T.landmarks.map((L) => ({ zone: L.zone, cls: L.cls, x: L.x, y: L.y, z: L.z, top: L.top })), ways };
  });
  console.log(JSON.stringify(info));
  const at = async (name, eye, target, fov) => {
    await page.evaluate(([e, t, fov]) => { PA.debug.go(e[0], e[2]); PA.debug.step(40); PA.debug.settle(); PA.debug.step(2); PA.debug.settle(); PA.debug.view(e[0], e[1], e[2], t[0], t[1], t[2], fov); }, [eye, target, fov]);
    await shot('town_' + name);
  };
  const q = info.q, ahead = [q[0] + info.a[0] * 100, q[1] + 10, q[2] + info.a[1] * 100];
  await at('quay', q, ahead, 75);
  for (const L of info.lands.filter((L) => L.cls !== 'tip')) await at('quay_' + L.zone, q, [L.x, (L.y + L.top) / 2, L.z], 40);
  for (const w of info.ways) {
    const e = [w.inp[0] - info.a[0] * 8, w.inp[1] + 6, w.inp[2] - info.a[1] * 8];
    await at('way_' + w.place, e, [w.out[0], w.out[1], w.out[2]], 70);
    if (w.cr) await at('crux_' + w.place, [w.cr[0] - info.a[0] * 4 + info.b[0] * 6, w.cr[1] + 3, w.cr[2] - info.a[1] * 4 + info.b[1] * 6], [w.out[0], w.out[1] - 4, w.out[2]], 70);
  }
  const top = info.ways[0].out;
  await at('from_lip', [top[0] + info.a[0] * 2, top[1] + 1.62, top[2] + info.a[1] * 2], [q[0], q[1] - 6, q[2]], 75);
};
