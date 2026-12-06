// drive the real game loop (input -> sim -> camera) and measure the camera path for discontinuities
module.exports = async (page, shot) => {
  const res = await page.evaluate(() => {
    const D = PA.debug, g = PA.game;
    D.run(4242); D.step(30);
    const cam = g.R.camera, out = {};
    const rec = (name, frames, fn) => {
      let px = cam.position.x, py = cam.position.y, pz = cam.position.z, pvx = 0, pvy = 0, pvz = 0, first = true;
      let maxV = 0, maxA = 0, maxAat = '', maxRoll = 0, n = 0, sumA = 0; const modes = {};
      let pr = cam.rotation.z, maxRollRate = 0, pf = cam.fov, maxFovRate = 0;
      const dt = 1 / 60;
      for (let i = 0; i < frames; i++) {
        fn(i);
        D.step(1, dt);
        const x = cam.position.x, y = cam.position.y, z = cam.position.z;
        const vx = (x - px) / dt, vy = (y - py) / dt, vz = (z - pz) / dt;
        if (!first) {
          const a = Math.hypot(vx - pvx, vy - pvy, vz - pvz) / dt;
          if (a > maxA) { maxA = a; maxAat = i + ':' + g.player.mode; }
          sumA += a; n++;
        }
        maxV = Math.max(maxV, Math.hypot(vx, vy, vz));
        maxRollRate = Math.max(maxRollRate, Math.abs(cam.rotation.z - pr) / dt); pr = cam.rotation.z;
        maxFovRate = Math.max(maxFovRate, Math.abs(cam.fov - pf) / dt); pf = cam.fov;
        maxRoll = Math.max(maxRoll, Math.abs(cam.rotation.z));
        modes[g.player.mode] = (modes[g.player.mode] || 0) + 1;
        px = x; py = y; pz = z; pvx = vx; pvy = vy; pvz = vz; first = false;
      }
      out[name] = { maxV: +maxV.toFixed(2), maxA: +maxA.toFixed(0), at: maxAat, avgA: +(sumA / n).toFixed(1), maxRollDeg: +(maxRoll * 57.3).toFixed(1), rollRate: +(maxRollRate * 57.3).toFixed(0), fovRate: +maxFovRate.toFixed(0), modes, info: D.info() };
    };
    const L = g.level, r0 = L.route[0], F = PA.genFrame(r0.from, r0.dir);
    const yaw0 = Math.atan2(-F.f[0], -F.f[1]);
    const keys = ['f', 'b', 'l', 'r', 'jump', 'crouch', 'hl', 'hr'];
    const clear = () => keys.forEach((k) => D.key(k, false));
    const home = () => { clear(); D.tp(F.wx(-F.hd * 2 + 0.6, 0), r0.from.y + 0.02, F.wz(-F.hd * 2 + 0.6, 0)); D.look(yaw0, 0); D.step(20); };
    // 1. run, stop, strafe, reverse
    home();
    rec('run-stop-strafe', 150, (i) => { clear(); if (i < 40) D.key('f', true); else if (i < 60) {} else if (i < 85) D.key('l', true); else if (i < 110) D.key('r', true); else if (i < 130) D.key('b', true); });
    // 2. jump on the spot and while running back and forth
    home();
    rec('jumps', 150, (i) => { clear(); if (i < 30) D.key('f', true); if (i === 20 || i === 70 || i === 110) D.key('jump', true); if (i > 60 && i < 100) D.key('b', true); });
    // 3. crouch and slide
    home();
    rec('crouch-slide', 150, (i) => { clear(); if (i < 50) D.key('f', true); if (i > 28 && i < 70) D.key('crouch', true); if (i > 90 && i < 120) D.key('crouch', true); });
    // 4. mouse sweep while moving
    home();
    rec('look-sweep', 120, (i) => { clear(); D.key('f', i < 30); D.look(yaw0 + Math.sin(i * 0.12) * 0.8, Math.sin(i * 0.07) * 0.5); });
    out.frame = { hd: F.hd, hw: F.hw, type: r0.type };
    return out;
  });
  console.log(JSON.stringify(res, null, 1));
};
