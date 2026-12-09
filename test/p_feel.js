// the body's effort in the eye (feel.js): find a hillside near the start, walk up it and back down, and print what
// the eye does (its heave and sway with each footfall, the posture the grade gives, the breath); photograph the body
// from the side going up and going down, and from behind. Then hang on a wall, let go with one hand and print the swing.
// usage: node test/probe.js test/p_feel.js   (SEED=7)
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 7;
  await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(10); }, seed);
  // a slope: the ground rising 0.25 to 0.6 m a metre for five metres, with no step over a voxel's height in it
  const hill = await page.evaluate(() => {
    const g = PA.game, R = g.region, sp = R.spawn;
    let best = null;
    for (let r = 2; r < 60 && !best; r += 3) for (let a = 0; a < 24 && !best; a++) {
      const th = (a / 24) * Math.PI * 2, x = sp.x + Math.cos(th) * r, z = sp.z + Math.sin(th) * r;
      R.update(x, z, Infinity);
      for (let d = 0; d < 16; d++) {
        const ph = (d / 16) * Math.PI * 2, dx = Math.sin(ph), dz = Math.cos(ph);
        let ok = true, y0 = R.groundAt(x, z), prev = y0;
        for (let s = 0.5; s <= 5; s += 0.5) { const y = R.groundAt(x + dx * s, z + dz * s); if (!(y - prev > -0.05 && y - prev < 0.4)) { ok = false; break; } prev = y; }
        const gr = (prev - y0) / 5;
        if (ok && gr > 0.25 && gr < 0.6) { best = { x, z, yaw: Math.atan2(-dx, -dz), grade: gr }; break; }
      }
    }
    return best;
  });
  console.log('hill', JSON.stringify(hill));
  if (!hill) return;
  const rec = (n, label) => page.evaluate(([n, label]) => {
    const g = PA.game, B = g.R.body, F = g.feel, rows = [];
    let lo = 9, hi = -9, sw = 0, falls = 0, ph0 = B.phase;
    for (let i = 0; i < n; i++) {
      PA.debug.step(1);
      const o = F.out; lo = Math.min(lo, o.y); hi = Math.max(hi, o.y); sw = Math.max(sw, Math.hypot(o.x, o.z));
      if (B.phase < ph0 - 0.4 || (ph0 < 0.5 && B.phase >= 0.5)) falls++; ph0 = B.phase;
      if (i % 6 === 0) rows.push(`${(o.y * 100).toFixed(1).padStart(5)}`);
    }
    return `${label.padEnd(10)} grade ${B.grade.toFixed(2)} up ${B.up_.toFixed(2)} down ${B.dn_.toFixed(2)} wind ${F.wind.toFixed(2)}  eye y ${(lo * 100).toFixed(1)}..${(hi * 100).toFixed(1)} cm, sway ${(sw * 100).toFixed(1)} cm, ${falls} footfalls | y cm every 6 frames: ${rows.join(' ')}`;
  }, [n, label]);
  const side = (ang) => page.evaluate((ang) => {
    const p = PA.game.player, y = p.bodyYaw + ang, c = p.pos.y + 0.85;
    PA.debug.view(p.pos.x - Math.sin(y) * 3.2, c + 0.6, p.pos.z - Math.cos(y) * 3.2, p.pos.x, c, p.pos.z, 45);
  }, ang);
  for (const view of ['third', 'first']) {
    await page.evaluate(([h, third]) => { PA.debug.third(third); PA.debug.go(h.x, h.z, h.yaw); PA.debug.settle(); PA.debug.look(h.yaw, third ? -0.1 : -0.2); PA.debug.step(40); }, [hill, view === 'third']);
    console.log(view, await rec(60, 'standing'));
    await page.evaluate(() => PA.debug.key('f', true));
    console.log(view, await rec(40, 'uphill'));
    if (view === 'third') { await side(Math.PI / 2); await shot('feel_up_side'); await page.evaluate(() => PA.debug.step(9)); await side(Math.PI / 2); await shot('feel_up_side2'); }
    console.log(view, await rec(40, 'uphill'));
    if (view === 'third') await shot('feel_up_behind');
    await page.evaluate(() => PA.debug.key('f', false));
    console.log(view, await rec(90, 'stopped'));
    await page.evaluate((h) => PA.debug.look(h.yaw + Math.PI, -0.2), hill);
    await page.evaluate(() => PA.debug.key('f', true));
    console.log(view, await rec(30, 'downhill'));
    if (view === 'third') { await side(Math.PI / 2); await shot('feel_down_side'); }
    console.log(view, await rec(30, 'downhill'));
    await page.evaluate(() => { PA.debug.key('f', false); PA.debug.key('run', true); PA.debug.key('f', true); });
    console.log(view, await rec(45, 'run down'));
    await page.evaluate(() => { PA.debug.key('f', false); PA.debug.key('run', false); });
  }
  // on a wall: one hand off, and the swing that follows
  const spot = require('./spot').findHangSpot(seed);
  if (!spot) return;
  await page.evaluate((sp) => { PA.debug.third(false); PA.debug.go(sp.x, sp.z, sp.yaw); PA.debug.settle(); PA.debug.look(sp.yaw, sp.pitch); PA.debug.step(30); }, spot);
  const click = async (k) => { await page.evaluate((k) => { PA.debug.key(k, true); PA.debug.step(2); PA.debug.key(k, false); }, k); };
  await click('hl'); await page.evaluate(() => PA.debug.step(60));
  await page.evaluate((sp) => PA.debug.look(sp.yaw - 0.25, sp.pitch), spot); await page.evaluate(() => PA.debug.step(10));
  await click('hr'); await page.evaluate(() => PA.debug.step(80));
  const hang = (n) => page.evaluate((n) => {
    const F = PA.game.feel, rows = [];
    for (let i = 0; i < n; i++) { PA.debug.step(1); if (i % 5 === 0) rows.push((F.out.roll * 57.3).toFixed(1)); }
    return `${PA.game.player.mode} hands ${PA.game.player.hands.map((h) => h.state).join(',')} feet ${PA.game.player.feet}: roll deg every 5 frames ${rows.join(' ')}`;
  }, n);
  console.log('two hands', await hang(30));
  await click('hr');
  console.log('let go R', await hang(90));
  await page.evaluate(() => { PA.game.player.stamina = 0.12; });
  console.log('pumped  ', await hang(60));
};
