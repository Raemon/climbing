// the camera through changes of mode, from behind: taking the wall from the ground, pulling over the top, and dropping
// off. With no mouse input, over the second or so after each, how far the point under the crosshair moves because the
// camera itself moved (less what the body's own moving accounts for).
// usage: node test/probe.js test/p_modes.js   (exits 1 if the camera's share is more than LIM metres, default 0.1)
module.exports = async (page) => {
  const seed = +process.env.SEED || 7, LIM = +process.env.LIM || 0.1;
  await page.evaluate(() => { PA.game.R.r.render = () => {}; });
  const step = (n) => page.evaluate((n) => PA.debug.step(n), n);
  const key = (k, d) => page.evaluate(([k, d]) => PA.debug.key(k, d), [k, d]);
  const info = () => page.evaluate(() => PA.debug.info());
  const click = async (k) => { await key(k, true); await step(2); await key(k, false); };
  const spot = require('./spot').findHangSpot(seed);
  if (!spot) { console.log('no spot'); process.exitCode = 1; return; }
  // over n frames: how far the point under the crosshair moves all told (the line of sight to the rock), and how far the
  // camera alone moves it: the line of sight from the camera, put back by however far the eye has moved, to the plane
  // square to the first line of sight through the point it first met
  const watch = (n, during) => page.evaluate(([n, during]) => {
    const g = PA.game, w = g.region.world, c = g.R.camera;
    const pt = (o) => { const f = g.fwd, L = 40, t = w.raycast(o.x, o.y, o.z, f.x * L, f.y * L, f.z * L); return t <= 1 ? o.clone().addScaledVector(f, L * t) : null; };
    const e0 = g.eye.clone(), f0 = g.fwd.clone(), a0 = pt(c.position.clone()) || c.position.clone().addScaledVector(f0, 6);
    const path = [], da = [];
    let cam = 0;
    for (let i = 0; i < n; i++) {
      if (during) PA.debug.key(during, true);
      PA.debug.step(1);
      const o = c.position.clone().sub(g.eye).add(e0), f = g.fwd, den = f.dot(f0);
      const b = den > 0.1 ? o.clone().addScaledVector(f, a0.clone().sub(o).dot(f0) / den) : null;
      const db = b ? b.distanceTo(a0) : 9;
      const a = pt(c.position.clone());
      da.push(a ? a.distanceTo(a0) : 0);
      cam = Math.max(cam, db);
      if (i % 10 === 9) path.push(db);
    }
    // (a line of sight grazing an edge jumps for a frame or two from the rock in front to the rock behind)
    let all = 0; for (let i = 2; i < da.length; i++) all = Math.max(all, Math.min(da[i], da[i - 1], da[i - 2]));
    if (during) PA.debug.key(during, false);
    return { cam, all, mode: g.player.mode, path };
  }, [n, during]);
  let bad = 0;
  const report = (what, r) => {
    const ok = r.cam < LIM;
    if (!ok) bad++;
    console.log(`${what.padEnd(22)} -> ${r.mode.padEnd(6)} aim point moved ${(r.all * 100).toFixed(1).padStart(6)} cm, by the camera ${(r.cam * 100).toFixed(1).padStart(6)} cm ${ok ? 'ok' : 'FAIL'}  [${r.path.map((v) => (v * 100).toFixed(0)).join(' ')}]`);
  };
  // put the crosshair (from the camera) on the edge, u along it to the body's right
  const aim = (u) => page.evaluate(([sp, u]) => {
    const g = PA.game, s = Math.sin(sp.yaw), c = Math.cos(sp.yaw), x = sp.x - s * 0.42 + c * u, z = sp.z - c * 0.42 - s * u;
    for (let k = 0; k < 5; k++) {
      const p = g.R.camera.position, dx = x - p.x, dy = sp.ly + 0.02 - p.y, dz = z - p.z;
      PA.debug.look(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))); PA.debug.step(20);
    }
  }, [spot, u]);
  const onWall = async () => {
    await page.evaluate((sp) => { PA.debug.go(sp.x, sp.z, sp.yaw); PA.debug.settle(); PA.debug.look(sp.yaw, sp.pitch); PA.debug.sim(60); }, spot);
    await aim(-0.12); await click('hl');
  };
  await page.evaluate((seed) => { PA.debug.third(true); PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5); }, seed);
  await onWall(); report('grab from the ground', await watch(90));
  await aim(0.2); await click('hr'); report('second hand', await watch(90));
  // the wheel still takes the camera back, and in again (and what is under the crosshair stays there)
  const wheel = (dy) => page.evaluate((dy) => PA.game.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, bubbles: true, cancelable: true })), dy);
  const d0 = await page.evaluate(() => PA.game.cam3.d);
  await wheel(100); await wheel(100); report('wheel: back two', await watch(60));
  const d1 = await page.evaluate(() => PA.game.cam3.d);
  await wheel(-100); await wheel(-100); report('wheel: in two', await watch(60));
  const d2 = await page.evaluate(() => PA.game.cam3.d);
  console.log(`boom ${d0.toFixed(2)} m, wheeled back ${d1.toFixed(2)} m, and in again ${d2.toFixed(2)} m ${d1 > d0 + 0.3 && Math.abs(d2 - d0) < 0.1 ? 'ok' : 'FAIL'}`);
  if (!(d1 > d0 + 0.3 && Math.abs(d2 - d0) < 0.1)) bad++;
  report('W: up / over the top', await watch(120, 'f'));
  if ((await info()).mode === 'loco') report('on the top', await watch(60));
  await onWall(); await step(60);
  await aim(0.2); await click('hr'); await step(90);
  if ((await info()).mode === 'hang') { await click('crouch'); report('let go: off the wall', await watch(90)); }
  else console.log('could not get back on the wall', (await info()).mode);
  if (bad) { console.log(bad, 'failed'); process.exitCode = 1; }
};
