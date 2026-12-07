// the climber on a wall: walk to a riser, take two holds, let one go, and look about with the free hand
// usage: node test/probe.js test/p_hang.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 7;
  await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5); }, seed);
  const step = (n) => page.evaluate((n) => PA.debug.sim(n), n);
  const key = (k, d) => page.evaluate(([k, d]) => PA.debug.key(k, d), [k, d]);
  const info = () => page.evaluate(() => PA.debug.info());
  // a camera out from the wall, beside and behind the climber
  const out = (ang, dist, up, fov) => page.evaluate(([ang, dist, up, fov]) => {
    const p = PA.game.player, y = p.bodyYaw + ang, c = p.eye.y - 0.5;
    PA.debug.view(p.pos.x - Math.sin(y) * dist, c + up, p.pos.z - Math.cos(y) * dist, p.pos.x, c, p.pos.z, fov || 45);
  }, [ang, dist, up, fov]);
  // find an edge a little above head height with flat ground in front of it, stand there facing it, and take it
  let ok = false;
  for (let tries = 0; tries < 6 && !ok; tries++) {
    const spot = await page.evaluate((tries) => {
      const g = PA.game, R = g.region, W = R.world, T = R.T, st = T.start, out = [];
      for (let i = tries * 50; i < 2000; i++) {
        const x = st.x + Math.sin(i * 7.1) * (5 + i * 0.06), z = st.z + Math.cos(i * 5.3) * (5 + i * 0.06);
        R.update(x, z, Infinity);
        const gy = R.groundAt(x, z);
        if (gy < -100) continue;
        for (const L of W.ledgesNear(x, z, 3, out, gy + 1.85, gy + 2.15)) {
          if (L.len < 1.2 || L.cls < 1) continue;
          const t = (L.lo + L.hi) / 2, px = L.alongZ ? L.e : t, pz = L.alongZ ? t : L.e;
          const sx = px + L.nx * 0.42, sz = pz + L.nz * 0.42, sy = R.groundAt(sx, sz);
          if (Math.abs(sy + 1.62 + 0.4 - L.y) > 0.15) continue;
          // room to stand: the ground around is level
          if (Math.abs(R.groundAt(sx + L.nx * 0.5, sz + L.nz * 0.5) - sy) > 0.05) continue;
          const yaw = Math.atan2(L.nx, L.nz);
          PA.debug.go(sx, sz, yaw); PA.debug.settle();
          const e = g.player.eye, dx = px - e.x, dz = pz - e.z;
          PA.debug.look(yaw, Math.atan2(L.y - e.y, Math.hypot(dx, dz)));
          PA.debug.sim(20);
          return { x: sx, z: sz, y: sy, ly: L.y, i };
        }
      }
      return null;
    }, tries);
    if (!spot) break;
    await key('hl', true); await step(2); await key('hl', false); await step(40);
    await page.evaluate(() => { const g = PA.game; PA.debug.look(g.yaw - 0.25, g.pitch); }); await step(10);
    await key('hr', true); await step(2); await key('hr', false); await step(60);
    const I = await info();
    console.log('try', tries, JSON.stringify(spot), I.mode, I.hands.join(','));
    ok = I.mode === 'hang' && I.hands.every((h) => h === 'grip');
  }
  if (!ok) { console.log('no wall taken'); return; }
  await out(Math.PI * 0.8, 2.6, 0.3); await shot('hang_two_back');
  await out(Math.PI * 0.55, 2.4, 0.2); await shot('hang_two_side');
  await shot('hang_two_first'); // (view re-rendered: this is the same as above; the eye's own view next)
  await step(2); await shot('hang_two_eye');
  // free the right hand: click it
  await key('hr', true); await step(2); await key('hr', false); await step(50);
  console.log('freed', JSON.stringify(await info()));
  await shot('hang_free_eye');
  await out(Math.PI * 0.8, 2.6, 0.3); await shot('hang_free_back');
  await out(Math.PI * 0.4, 2.2, 0.1); await shot('hang_free_side');
  // look up and right: the free hand follows
  await page.evaluate(() => { const g = PA.game; PA.debug.look(g.yaw - 0.35, g.pitch + 0.3); }); await step(40);
  await shot('hang_aim_eye');
  await out(Math.PI * 0.8, 2.6, 0.3); await shot('hang_aim_back');
  // from behind, in play
  await page.evaluate(() => { PA.debug.third(true); }); await step(40);
  await shot('hang_third');
};
