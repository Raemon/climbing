// the climber seen from outside: standing, walking, running, crouched, from behind in play, and looking down at itself
// usage: node test/probe.js test/p_body.js   (ONLY=stand,walk… to take some)
module.exports = async (page, shot) => {
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null, want = (n) => !only || only.includes(n);
  const seed = +process.env.SEED || 7;
  await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(30); }, seed);
  // a flat spot to stand on
  await page.evaluate(() => {
    const T = PA.game.region.T, st = T.start;
    for (let i = 0; i < 4000; i++) {
      const x = st.x + Math.sin(i * 7.1) * (6 + i * 0.05), z = st.z + Math.cos(i * 5.3) * (6 + i * 0.05);
      const o = T.heightG(x, z);
      if (Math.hypot(o[1], o[2]) > 0.08 || T.crevasseAt(x, z).hw > 0) continue;
      PA.debug.go(x, z, 0.6); PA.debug.settle(); PA.debug.look(0.6, -0.05); PA.debug.step(40);
      return;
    }
  });
  // a camera off to the side of the climber, at chest height
  const side = (ang, dist, up, fov) => page.evaluate(([ang, dist, up, fov]) => {
    const p = PA.game.player, y = p.bodyYaw + ang, c = p.pos.y + 0.95;
    PA.debug.view(p.pos.x - Math.sin(y) * dist, c + up, p.pos.z - Math.cos(y) * dist, p.pos.x, c, p.pos.z, fov || 40);
  }, [ang, dist, up, fov]);
  const step = (n) => page.evaluate((n) => PA.debug.step(n), n);
  const key = (k, d) => page.evaluate(([k, d]) => PA.debug.key(k, d), [k, d]);

  if (process.env.DUMP) console.log(await page.evaluate(() => { const B = PA.game.R.body, p = PA.game.player; const r = (v) => [v.x, v.y, v.z].map((n) => +n.toFixed(3)); return JSON.stringify({ pos: r(p.pos), eye: r(p.eye), N: r(B.N), P: r(B.P), drop: B.drop, legs: B.legs.map((g) => ({ hip: r(g.hip), knee: r(g.knee), ankle: r(g.pos), tgt: r(g.tgt), gy: g.gy })) }); }));
  if (want('stand')) {
    await side(Math.PI * 0.2, 3.2, 0.1); await shot('body_stand_front');
    await side(Math.PI * 0.5, 3.2, 0.1); await shot('body_stand_side');
    await side(Math.PI, 3.2, 0.3); await shot('body_stand_back');
  }
  if (want('walk')) {
    await key('f', true); await step(50);
    await side(Math.PI * 0.5, 3.4, 0.1); await shot('body_walk_side');
    await step(7); await side(Math.PI * 0.25, 3.4, 0.1); await shot('body_walk_front');
    await key('f', false); await step(40);
  }
  if (want('run')) {
    await key('f', true); await key('run', true); await step(70);
    await side(Math.PI * 0.5, 3.6, 0.1); await shot('body_run_side');
    await step(5); await side(Math.PI * 0.3, 3.6, 0.1); await shot('body_run_front');
    await key('f', false); await key('run', false); await step(60);
  }
  if (want('crouch')) {
    await key('crouch', true); await step(40);
    await side(Math.PI * 0.4, 3, 0); await shot('body_crouch');
    await key('crouch', false); await step(40);
  }
  if (want('third')) {
    await page.evaluate(() => { PA.debug.third(true); PA.debug.look(PA.game.player.bodyYaw, -0.15); PA.debug.step(20); });
    await shot('body_third');
    await key('f', true); await key('run', true); await step(40);
    await shot('body_third_run');
    await key('f', false); await key('run', false); await step(40);
    await page.evaluate(() => { PA.debug.third(false); PA.debug.step(3); });
  }
  if (want('scramble')) {
    // steep ground (a hillside band, not a riser): face up it and walk
    const got = await page.evaluate(() => {
      const T = PA.game.region.T, st = T.start;
      for (let i = 0; i < 6000; i++) {
        const x = st.x + Math.sin(i * 7.1) * (5 + i * 0.03), z = st.z + Math.cos(i * 5.3) * (5 + i * 0.03);
        const o = T.heightG(x, z), gl = Math.hypot(o[1], o[2]);
        if (gl < 0.75 || gl > 1.2 || o[5] > 3 || T.crevasseAt(x, z).hw > 0) continue;
        const yaw = Math.atan2(-o[1] / gl, -o[2] / gl);
        PA.debug.go(x, z, yaw); PA.debug.settle(); PA.debug.look(yaw, 0.1); PA.debug.sim(10);
        return { x, z, gl };
      }
      return null;
    });
    console.log('scramble at', JSON.stringify(got));
    await key('f', true);
    for (let k = 0; k < 4; k++) {
      await page.evaluate(() => PA.debug.sim(25));
      console.log('scramble', await page.evaluate(() => PA.game.R.body.scramble.toFixed(2)));
      await side(Math.PI * 0.45, 3.0, 0.2); await shot('body_scramble_' + k);
    }
    await key('f', false);
  }
  if (want('down')) {
    await page.evaluate(() => { PA.debug.look(PA.game.player.bodyYaw, -1.25); PA.debug.step(20); });
    await shot('body_first_down');
    await page.evaluate(() => { PA.debug.look(PA.game.player.bodyYaw, -0.75); PA.debug.step(20); });
    await shot('body_first_low');
    await page.evaluate(() => { PA.debug.look(PA.game.player.bodyYaw, 0); PA.debug.step(20); });
    await shot('body_first_ahead');
  }
};
