// filmstrip of the scripted climber doing one link: env LINK, T0, T1 (seconds), EVERY (ticks of 1/120 s), PLACE, SEED, NAME,
// VIEW (fp: from the eye, ots: over the shoulder, or side / back / front: a camera standing off the body)
const fs = require('fs'), path = require('path');
let src = fs.readFileSync(path.join(__dirname, 'bot.js'), 'utf8');
src = src.slice(src.indexOf('const DIRS'), src.indexOf('module.exports')).replace('class Fail extends Error {}', '');
const E = process.env, PLACE = E.PLACE || 'cistern', SEED = +E.SEED || 4242, LINK = +E.LINK || 0, T0 = +E.T0 || 0, T1 = +E.T1 || 1, EVERY = +E.EVERY || 6, NAME = E.NAME || 'bot', VIEW = E.VIEW || 'fp';
module.exports = async (page) => {
  const out = path.join(__dirname, 'out', 'anim');
  const info = await page.evaluate(({ src, PLACE, SEED, LINK, VIEW }) => {
    const T = PA.TUNE, DT = 1 / 120, clamp = PA.clamp;
    class Fail extends Error {}
    const mod = new Function('PA', 'T', 'DT', 'clamp', 'Fail', src + '\nreturn { Bot, CTL };')(PA, T, DT, clamp, Fail);
    const D = PA.debug, g = PA.game;
    D.run(SEED); D.step(5); if (PLACE !== 'cistern') D.place(PLACE);
    if (VIEW === 'ots') { g.set.view = 'ots'; g.viewK = 1; }
    const off = { side: [0.3, 3.2], back: [3.2, 0.5], front: [-3.2, 0.6] }[VIEW]; // behind the body, and to its right
    const R = g.R, frame = R.frame.bind(R); let render = false;
    R.frame = (s) => { if (render) frame(s); else { g.lastS = s; R.climber(s); } };
    class GBot extends mod.Bot {
      constructor() { super(g.level, { aimTime: 0.3 }); this.pl = g.player; this.prev = {}; }
      place(x, y, z, yaw) { const p = this.pl; p.reset({ x, y: y + 0.02, z, yaw }); g.yaw = yaw; g.pitch = 0; g.camPY = g.camY = p.eye.y; const w = this.want; w.mx = w.mz = 0; w.jump = w.crouch = false; w.grab[0] = w.grab[1] = false; w.yaw = yaw; w.pitch = 0; this.t = 0; }
      tick() {
        const w = this.want, h = g.held, la = g.latch, set = (k, v) => { if (v && !this.prev[k]) la[k] = true; h[k] = v; this.prev[k] = v; };
        set('f', w.mz > 0); set('b', w.mz < 0); set('r', w.mx > 0); set('l', w.mx < 0); set('jump', !!w.jump); set('crouch', !!w.crouch); set('hl', !!w.grab[0]); set('hr', !!w.grab[1]);
        g.boom.r = g.boom.u = g.boom.b = 0; // the scripted climber aims from the eye in either view
        g.yaw = w.yaw; g.pitch = w.pitch; g.acc = 0; g.advance(DT); this.t += DT;
      }
    }
    const L = g.level.route[LINK], b = new GBot(), it = mod.CTL[L.type](b, L);
    let done = false;
    // advance n ticks; the last one is drawn when cap is set
    window.__adv = (n, cap) => {
      for (let i = 0; i < n && !done; i++) { render = cap && i === n - 1; try { const q = it.next(); if (q.done) { done = true; break; } b.tick(); } catch (e) { done = true; return 'ERR ' + e.message; } }
      const p = g.player;
      if (cap && off) { const e = g.eye, fx = -Math.sin(p.bodyYaw), fz = -Math.cos(p.bodyYaw); render = true; D.view(e.x - fx * off[0] - fz * off[1], e.y - 0.2, e.z - fz * off[0] + fx * off[1], e.x, e.y - 0.65, e.z, 42); }
      render = false;
      return { t: +b.t.toFixed(2), mode: p.mode + (p.onGround ? ' G' : '') + (p.sliding ? ' slide' : ''), done };
    };
    return { type: L.type, links: g.level.route.map((r, i) => i + ':' + r.type).join(' ') };
  }, { src, PLACE, SEED, LINK, VIEW });
  console.log(JSON.stringify(info));
  let st = await page.evaluate((n) => window.__adv(n, false), Math.round(T0 * 120));
  const modes = [];
  for (let k = 0, t = T0; t < T1 && !(st && st.done); t += EVERY / 120, k++) {
    st = await page.evaluate((n) => window.__adv(n, true), EVERY);
    if (typeof st === 'string') { console.log(st); break; }
    modes.push(st.mode);
    await page.screenshot({ path: path.join(out, NAME + '_' + String(k).padStart(2, '0') + '.png') });
  }
  console.log(modes.join(' | '));
};
