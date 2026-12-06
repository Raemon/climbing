// puts the scripted climber inside the page, driving the real Game through its key state
const fs = require('fs'), path = require('path');
let src = fs.readFileSync(path.join(__dirname, 'bot.js'), 'utf8');
src = src.slice(src.indexOf('const DIRS'), src.indexOf('module.exports')).replace('class Fail extends Error {}', '');
module.exports = async function inject(page) {
  await page.evaluate((src) => {
    const T = PA.TUNE, DT = 1 / 120, clamp = PA.clamp;
    class Fail extends Error {}
    const mod = new Function('PA', 'T', 'DT', 'clamp', 'Fail', src + '\nreturn { Bot, CTL };')(PA, T, DT, clamp, Fail);
    const g = PA.game, realFrame = g.R.frame.bind(g.R);
    let render = false; g.R.frame = (s) => { if (render) realFrame(s); };
    class GBot extends mod.Bot {
      constructor() { super(g.chunk, { aimTime: 0.3 }); this.pl = g.player; this.prev = {}; }
      place(x, y, z, yaw) { const p = this.pl; p.reset({ x, y: y + 0.02, z, yaw }); g.yaw = yaw; g.pitch = 0; g.camPY = g.camY = p.eye.y; const w = this.want; w.mx = w.mz = 0; w.jump = w.crouch = false; w.grab[0] = w.grab[1] = false; w.yaw = yaw; w.pitch = 0; this.t = 0; }
      tick() {
        const w = this.want, h = g.held, la = g.latch, set = (k, v) => { if (v && !this.prev[k]) la[k] = true; h[k] = v; this.prev[k] = v; };
        set('f', w.mz > 0); set('b', w.mz < 0); set('r', w.mx > 0); set('l', w.mx < 0); set('jump', !!w.jump); set('crouch', !!w.crouch); set('hl', this.finger(0)); set('hr', this.finger(1));
        g.yaw = w.yaw; g.pitch = w.pitch; g.acc = 0; g.advance(DT); this.t += DT;
        if (this.pl.mode === 'dead') throw new Fail('dead:' + this.pl.deathCause);
      }
    }
    // play link i; stop early when `until(bot)` says so. Returns a short report.
    window.__link = (i, untilT) => {
      const L = g.chunk.route[i], b = new GBot();
      let why = '';
      try { const it = mod.CTL[L.type](b, L); for (;;) { const q = it.next(); if (q.done) break; b.tick(); if (g.state !== 'play') break; if (untilT && b.t >= untilT) break; if (b.t > 60) throw new Fail('timeout'); } }
      catch (e) { if (!(e instanceof Fail)) throw e; why = e.message; }
      for (const k in g.held) g.held[k] = false;
      return { type: L.type, road: L.road, t: +b.t.toFixed(2), why, state: g.state, mode: g.player.mode };
    };
    window.__render = (v) => { render = v; };
  }, src);
};
