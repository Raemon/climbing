// the camera holds still when a hand grabs or lets go: on a wall, through the eye and from behind, release a hand and
// take a hold again with no mouse input, and measure over the next second how far the view turns and how far the
// point under the crosshair moves (all told, and less what the body's own moving accounts for: the camera's share)
// usage: node test/probe.js test/p_cam.js   (exits 1 if the view turns or the aim point drifts more than a few cm)
module.exports = async (page) => {
  const seed = +process.env.SEED || 7;
  const start = () => page.evaluate((seed) => { PA.debug.third(false); PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5); }, seed);
  // everything a frame does but the GPU draw (nothing here is photographed, and the software renderer is slow)
  await page.evaluate(() => { PA.game.R.r.render = () => {}; });
  const step = (n) => page.evaluate((n) => PA.debug.step(n), n);
  const key = (k, d) => page.evaluate(([k, d]) => PA.debug.key(k, d), [k, d]);
  const info = () => page.evaluate(() => PA.debug.info());
  const click = async (k) => { await key(k, true); await step(2); await key(k, false); };
  // put the crosshair on the hold a hand has (from the camera, from behind), so a click lets go of it and a second takes it again
  const aimAt = (i) => page.evaluate((i) => {
    const g = PA.game, o = g.player.hands[i].hold;
    // (from behind, the camera moves as the look tips: aim again until the line of sight meets the hold, on the face
    // just under its lip rather than grazing its top)
    for (let k = 0; k < 12; k++) {
      const c = g.set.view === 'third' ? g.R.camera.position : g.eye, dx = o.x + o.nx * 0.01 - c.x, dy = o.y - 0.03 - c.y, dz = o.z + o.nz * 0.01 - c.z, l = Math.hypot(dx, dy, dz);
      const f = g.fwd, along = dx * f.x + dy * f.y + dz * f.z;
      if (k >= 4 && Math.sqrt(Math.max(0, l * l - along * along)) < 0.01) break;
      PA.debug.look(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))); PA.debug.step(30);
    }
  }, i);
  const spot = require('./spot').findHangSpot(seed);
  if (!spot) { console.log('no spot'); process.exitCode = 1; return; }
  // over one second after an action: the largest turn of the view, and the largest move of the point under the crosshair
  const watch = () => page.evaluate(() => {
    const g = PA.game, w = g.region.world, c = g.R.camera, out = { yaw: 0, pitch: 0, drift: 0, cam: 0 };
    // the same, but from where the view would be had the body not moved: what the camera itself adds
    const pt = (sub) => {
      const f = g.fwd, o = (g.set.view === 'third' ? c.position : g.eye).clone(), L = 30;
      if (sub) o.sub(g.eye).add(e0);
      const t = w.raycast(o.x, o.y, o.z, f.x * L, f.y * L, f.z * L);
      return t <= 1 ? [o.x + f.x * L * t, o.y + f.y * L * t, o.z + f.z * L * t] : null;
    };
    const e0 = g.eye.clone(), y0 = g.yaw, p0 = g.pitch, a0 = pt(false);
    for (let i = 0; i < 60; i++) {
      PA.debug.step(1);
      out.yaw = Math.max(out.yaw, Math.abs(g.yaw - y0)); out.pitch = Math.max(out.pitch, Math.abs(g.pitch - p0));
      const a = pt(false), b = pt(true), d = (p) => (a0 && p ? Math.hypot(p[0] - a0[0], p[1] - a0[1], p[2] - a0[2]) : 0);
      out.drift = Math.max(out.drift, d(a)); out.cam = Math.max(out.cam, d(b));
    }
    out.hit = !!a0;
    return out;
  });
  let bad = 0;
  for (const view of ['first', 'third']) {
    await start();
    await page.evaluate((sp) => { PA.debug.go(sp.x, sp.z, sp.yaw); PA.debug.settle(); PA.debug.look(sp.yaw, sp.pitch); PA.debug.sim(30); }, spot);
    await click('hl'); await step(60);
    await page.evaluate((sp) => PA.debug.look(sp.yaw - 0.25, sp.pitch), spot); await step(10);
    await click('hr'); await step(80);
    const I = await info();
    if (!(I.mode === 'hang' && I.hands.every((h) => h === 'grip'))) { console.log(view, 'no wall taken', I.mode, I.hands.join(',')); bad++; continue; }
    await page.evaluate((third) => PA.debug.third(third), view === 'third'); await step(60);
    for (const [what, k] of [['release R', 'hr'], ['grab R', 'hr'], ['release L', 'hl'], ['grab L', 'hl']]) {
      if (what.startsWith('release')) await aimAt(k === 'hl' ? 0 : 1);
      await click(k);
      const r = await watch(), I2 = await info();
      const deg = (x) => ((x * 180) / Math.PI).toFixed(2);
      const ok = r.yaw < 1e-6 && r.pitch < 1e-6 && r.cam < 0.05;
      if (!ok) bad++;
      console.log(`${view.padEnd(5)} ${what.padEnd(9)} hands ${I2.hands.join(',').padEnd(10)} yaw ${deg(r.yaw).padStart(6)} deg  pitch ${deg(r.pitch).padStart(6)} deg  aim point moved ${(r.drift * 100).toFixed(1).padStart(6)} cm, by the camera ${(r.cam * 100).toFixed(1).padStart(6)} cm${r.hit ? '' : ' (no rock under crosshair)'}  ${ok ? 'ok' : 'FAIL'}`);
    }
  }
  if (bad) { console.log(bad, 'failed'); process.exitCode = 1; }
};
