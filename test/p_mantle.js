// the view through a pull over the top (W from a hang onto a ledge with a top), through the eye and from behind. The
// body moves a long way, so what is measured is what the camera does on its own: with no mouse input, how far the view
// turns from one frame to the next (and how suddenly that rate changes), and how far the point under the crosshair
// moves at the start and at the end, less what the body's own moving accounts for (the line of sight from where the
// camera would be had it kept its place on the body, to the plane square to the first line of sight).
// usage: node test/probe.js test/p_mantle.js   (exits 1 on a jerk in the view or a jump of the aim point)
module.exports = async (page) => {
  const seed = +process.env.SEED || 7, VERBOSE = !!process.env.VERBOSE;
  await page.evaluate(() => { PA.game.R.r.render = () => {}; });
  const spot = require('./spot').findHangSpot(seed);
  if (!spot) { console.log('no spot'); process.exitCode = 1; return; }
  let bad = 0;
  for (const view of ['first', 'third']) {
    const r = await page.evaluate(([sp, seed, third]) => {
      const g = PA.game, D = PA.debug, c = g.R.camera, w = g.region.world;
      const click = (k) => { D.key(k, true); D.step(2); D.key(k, false); };
      D.third(false); D.run(seed); D.settle(); D.step(5);
      D.go(sp.x, sp.z, sp.yaw); D.settle(); D.look(sp.yaw, sp.pitch); D.sim(30);
      click('hl'); D.step(60); D.look(sp.yaw - 0.25, sp.pitch); D.step(10); click('hr'); D.step(80);
      if (g.player.mode !== 'hang') return { err: 'no wall taken: ' + g.player.mode };
      D.third(third); D.step(60);
      // the crosshair on the edge, to the right of the body (through the eye, which hangs below the edge, a little
      // down past it: looking up the face above, W would climb on rather than pull over)
      const s = Math.sin(sp.yaw), co = Math.cos(sp.yaw), T = { x: sp.x - s * 0.42 + co * 0.2, y: sp.ly + 0.02, z: sp.z - co * 0.42 - s * 0.2 };
      if (!third) D.look(sp.yaw - 0.1, -0.15);
      else for (let k = 0; k < 8; k++) {
        const p = c.position, dx = T.x - p.x, dy = T.y - p.y, dz = T.z - p.z;
        D.look(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))); D.step(30);
      }
      D.step(60);
      const dir = new THREE.Vector3(), f = [];
      const hit = (o, d) => { const L = 40, t = w.raycast(o.x, o.y, o.z, d.x * L, d.y * L, d.z * L); return t <= 1 ? o.clone().addScaledVector(d, L * t) : null; };
      for (let i = 0; i < 200; i++) {
        D.key('f', i >= 5 && i < 140);
        D.step(1);
        c.getWorldDirection(dir);
        f.push({ mode: g.player.mode, cam: c.position.clone(), eye: g.eye.clone(), dir: dir.clone(), yaw: g.yaw, pitch: g.pitch, hit: hit(c.position, dir) });
      }
      D.key('f', false);
      const ang = (a, b) => Math.acos(Math.min(1, a.dot(b)));
      // the view's turn each frame, and the change in that from one frame to the next
      const rate = f.map((q, i) => (i ? ang(q.dir, f[i - 1].dir) : 0));
      const s0 = f.findIndex((q) => q.mode === 'mantle'), s1 = f.findIndex((q, i) => i > s0 && q.mode !== 'mantle');
      if (s0 < 0 || s1 < 0) return { err: 'no mantle: ' + f.map((q) => q.mode[0]).join('') };
      // how far the camera alone moves the aim point over the frames from i0 to i1 (from frame i0 - 1)
      const share = (i0, i1) => {
        const r = f[i0 - 1], e0 = r.eye, f0 = r.dir, a0 = r.hit || r.cam.clone().addScaledVector(f0, 6);
        let m = 0;
        for (let i = i0; i <= i1 && i < f.length; i++) {
          const q = f[i], o = q.cam.clone().sub(q.eye).add(e0), den = q.dir.dot(f0);
          m = Math.max(m, den > 0.1 ? o.addScaledVector(q.dir, a0.clone().sub(o).dot(f0) / den).distanceTo(a0) : 9);
        }
        return m;
      };
      // and from one frame to the next
      const step = (i) => share(i, i);
      let jerk = 0, maxRate = 0, maxStep = 0, stepAt = -1;
      for (let i = 2; i < f.length; i++) { jerk = Math.max(jerk, Math.abs(rate[i] - rate[i - 1])); maxRate = Math.max(maxRate, rate[i]); }
      for (let i = s0 - 3; i < Math.min(f.length, s1 + 40); i++) { const v = step(i); if (v > maxStep) { maxStep = v; stepAt = i; } }
      // how suddenly the camera itself changes speed (m/frame/frame), over the whole of it
      let acc = 0;
      for (let i = 2; i < f.length; i++) acc = Math.max(acc, f[i].cam.clone().sub(f[i - 1].cam).sub(f[i - 1].cam).add(f[i - 2].cam).length());
      const deg = 180 / Math.PI;
      return {
        s0, s1, maxRate: maxRate * deg, jerk: jerk * deg, maxStep, stepAt: stepAt - s0,
        start: share(s0 - 1, s0 + 20), end: share(s1 - 1, s1 + 40), turn: ang(f[0].dir, f[f.length - 1].dir) * deg,
        rise: f[f.length - 1].eye.y - f[0].eye.y, acc,
        log: f.map((q, i) => [i - s0, q.mode, (rate[i] * deg).toFixed(3), (step(Math.max(1, i)) * 100).toFixed(2), q.yaw.toFixed(4), q.pitch.toFixed(4), q.cam.clone().sub(q.eye).toArray().map((v) => v.toFixed(3)).join(','), q.eye.y.toFixed(3)].join(' ')),
      };
    }, [spot, seed, view === 'third']);
    if (r.err) { console.log(view, r.err); bad++; continue; }
    if (VERBOSE) console.log(r.log.join('\n'));
    // (a turn the eye can follow: under 0.3 degrees a frame, changing by under 0.05 degrees a frame on a frame)
    const ok = r.maxRate < 0.3 && r.jerk < 0.05 && r.start < 0.03 && r.end < 0.03 && r.maxStep < 0.01;
    if (!ok) bad++;
    console.log(`${view.padEnd(5)} up ${r.rise.toFixed(2)} m in ${r.s1 - r.s0} frames; view turned ${r.turn.toFixed(2)} deg, at most ${r.maxRate.toFixed(3)} deg/frame, rate changing ${r.jerk.toFixed(3)} deg/frame/frame; aim point moved by the camera at the start ${(r.start * 100).toFixed(1)} cm, at the end ${(r.end * 100).toFixed(1)} cm, in one frame at most ${(r.maxStep * 100).toFixed(2)} cm (frame ${r.stepAt}); camera's speed changes at most ${(r.acc * 100).toFixed(2)} cm/frame/frame  ${ok ? 'ok' : 'FAIL'}`);
  }
  if (bad) { console.log(bad, 'failed'); process.exitCode = 1; }
};
