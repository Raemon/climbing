// per-tick camera log for one link over a time window
const fs = require('fs'), path = require('path');
let src = fs.readFileSync(path.join(__dirname, 'bot.js'), 'utf8');
src = src.slice(src.indexOf('const DIRS'), src.indexOf('module.exports')).replace('class Fail extends Error {}', '');
const PLACE = process.env.PLACE || 'cistern', SEED = +process.env.SEED || 4242, LINK = +process.env.LINK || 0, T0 = +process.env.T0 || 0, T1 = +process.env.T1 || 1;
module.exports = async (page) => {
  const rows = await page.evaluate(({ src, PLACE, SEED, LINK, T0, T1 }) => {
    const T = PA.TUNE, DT = 1 / 120, clamp = PA.clamp;
    class Fail extends Error {}
    const mod = new Function('PA', 'T', 'DT', 'clamp', 'Fail', src + '\nreturn { Bot, CTL };')(PA, T, DT, clamp, Fail);
    const D = PA.debug, g = PA.game;
    D.run(SEED); D.step(5); if (PLACE !== 'cistern') D.place(PLACE);
    const cam = g.R.camera; g.R.frame = () => {};
    const rows = [];
    class GBot extends mod.Bot {
      constructor() { super(g.level, { aimTime: 0.3 }); this.pl = g.player; this.prev = {}; }
      place(x, y, z, yaw) { const p = this.pl; p.reset({ x, y: y + 0.02, z, yaw }); g.yaw = yaw; g.pitch = 0; g.camPY = g.camY = p.eye.y; const w = this.want; w.mx = w.mz = 0; w.jump = w.crouch = false; w.grab[0] = w.grab[1] = false; w.yaw = yaw; w.pitch = 0; this.t = 0; }
      tick() {
        const w = this.want, h = g.held, la = g.latch, set = (k, v) => { if (v && !this.prev[k]) la[k] = true; h[k] = v; this.prev[k] = v; };
        set('f', w.mz > 0); set('b', w.mz < 0); set('r', w.mx > 0); set('l', w.mx < 0); set('jump', !!w.jump); set('crouch', !!w.crouch); set('hl', !!w.grab[0]); set('hr', !!w.grab[1]);
        g.yaw = w.yaw; g.pitch = w.pitch; g.acc = 0; g.advance(DT); this.t += DT;
        const p = this.pl;
        if (this.t >= T0 && this.t <= T1) rows.push([this.t.toFixed(3), p.mode, p.onGround ? 'G' : '-', 'cam', cam.position.x.toFixed(3), cam.position.y.toFixed(3), cam.position.z.toFixed(3), 'eye', p.eye.x.toFixed(3), p.eye.y.toFixed(3), p.eye.z.toFixed(3), 'vel', p.vel.x.toFixed(2), p.vel.y.toFixed(2), p.vel.z.toFixed(2), 'eyeOff', p.eyeOff.toFixed(3), 'step', p.stepOff.toFixed(3), 'dip', g.fx.dip.x.toFixed(3)].join(' '));
      }
    }
    const L = g.level.route[LINK], b = new GBot();
    try { const it = mod.CTL[L.type](b, L); for (;;) { const q = it.next(); if (q.done) break; b.tick(); if (b.t > T1 + 0.1) break; } } catch (e) { rows.push('ERR ' + e.message); }
    return rows;
  }, { src, PLACE, SEED, LINK, T0, T1 });
  console.log(rows.join('\n'));
};
