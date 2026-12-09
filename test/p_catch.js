// a jump at a lip taller than the climber: it should catch it and pull up slowly (hang, onto the elbows, press over),
// not hop onto it. Finds such a lip near the start, runs and jumps at it, and photographs the pull-up from the side.
// usage: node test/probe.js test/p_catch.js   (SEED=7)
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 7;
  await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(10); }, seed);
  const spot = await page.evaluate(() => {
    const g = PA.game, R = g.region, sp = R.spawn, w = R.world;
    for (let r = 2; r < 70; r += 2) for (let a = 0; a < 32; a++) {
      const th = (a / 32) * Math.PI * 2, x = sp.x + Math.cos(th) * r, z = sp.z + Math.sin(th) * r;
      R.update(x, z, Infinity);
      const gy = R.groundAt(x, z);
      for (const L of w.ledgesNear(x, z, 1.6, [], gy + 1.2, gy + 2.4)) {
        if (L.cls < 2 || L.hi - L.lo < 0.45) continue;
        const t = (L.lo + L.hi) / 2, px = L.alongZ ? L.e : t, pz = L.alongZ ? t : L.e;
        // a run-up straight out from the face, level with where we stand
        const sx = px + L.nx * 1.4, sz = pz + L.nz * 1.4, sy = R.groundAt(sx, sz), fy = R.groundAt(px + L.nx * 0.45, pz + L.nz * 0.45);
        if (!(Math.abs(fy - sy) < 0.3 && L.y - sy > 1.6 && L.y - sy < 2.05)) continue;
        // (nothing in the way of the run-up)
        if (w.raycast(sx, sy + 0.6, sz, px - sx + L.nx * 0.3, 0, pz - sz + L.nz * 0.3) < 1) continue;
        return { x: sx, z: sz, yaw: Math.atan2(L.nx, L.nz), h: L.y - sy, px, pz };
      }
    }
    return null;
  });
  console.log('lip', JSON.stringify(spot));
  if (!spot) return;
  await page.evaluate((s) => { PA.debug.third(true); PA.debug.go(s.x, s.z, s.yaw); PA.debug.settle(); PA.debug.look(s.yaw, 0.1); PA.debug.step(30); PA.debug.key('f', true); PA.debug.step(10); PA.debug.key('jump', true); PA.debug.step(3); PA.debug.key('jump', false); }, spot);
  const side = () => page.evaluate(() => {
    const p = PA.game.player, y = p.bodyYaw + Math.PI * 0.55, c = p.eye.y - 0.6;
    PA.debug.view(p.eye.x - Math.sin(y) * 3.4, c + 0.5, p.eye.z - Math.cos(y) * 3.4, p.eye.x, c, p.eye.z, 45);
  });
  let seen = false, k = 0;
  for (let i = 0; i < 160; i++) {
    const m = await page.evaluate(() => { PA.debug.step(1); const p = PA.game.player; return p.mt ? { u: p.mt.t / p.mt.dur, deep: p.mt.deep, dur: p.mt.dur } : { mode: p.mode }; });
    if (m.u !== undefined && !seen) { seen = true; console.log('caught: deep', m.deep, 'dur', m.dur.toFixed(2)); }
    if (m.u !== undefined && i % 7 === 0) { await side(); await shot('catch_' + k++); }
    if (seen && m.u === undefined) break;
  }
  if (!seen) console.log('no catch', await page.evaluate(() => JSON.stringify(PA.debug.info())));
  await page.evaluate(() => PA.debug.key('f', false));
};
