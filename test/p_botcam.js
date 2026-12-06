// Play generated links with the scripted climber THROUGH the real game loop (keys -> Game.tick -> camera),
// and measure the rendered camera path for discontinuities.
const fs = require('fs'), path = require('path');
let src = fs.readFileSync(path.join(__dirname, 'bot.js'), 'utf8');
src = src.slice(src.indexOf('const DIRS'), src.indexOf('module.exports')).replace('class Fail extends Error {}', '');
const PLACE = process.env.PLACE || 'cistern', SEED = +process.env.SEED || 4242, SHOTS = (process.env.SHOTS || '').split(',').filter(Boolean);
module.exports = async (page, shot) => {
  await page.evaluate(({ src, PLACE, SEED }) => {
    const T = PA.TUNE, DT = 1 / 120, clamp = PA.clamp;
    class Fail extends Error {}
    const mod = new Function('PA', 'T', 'DT', 'clamp', 'Fail', src + '\nreturn { Bot, CTL };')(PA, T, DT, clamp, Fail);
    const D = PA.debug, g = PA.game;
    D.run(SEED); D.step(5); if (PLACE !== 'cistern') D.place(PLACE);
    const cam = g.R.camera, realFrame = g.R.frame.bind(g.R);
    let render = false; g.R.frame = (s) => { if (render) realFrame(s); };
    class GBot extends mod.Bot {
      constructor() { super(g.level, { aimTime: 0.3 }); this.pl = g.player; this.prev = {}; this.rec = null; }
      place(x, y, z, yaw) { const p = this.pl; p.reset({ x, y: y + 0.02, z, yaw }); g.yaw = yaw; g.pitch = 0; g.camPY = g.camY = p.eye.y; const w = this.want; w.mx = w.mz = 0; w.jump = w.crouch = false; w.grab[0] = w.grab[1] = false; w.yaw = yaw; w.pitch = 0; this.t = 0; this.minStam = 1; this.fresh = 30; }
      tick() {
        const w = this.want, h = g.held, la = g.latch, set = (k, v) => { if (v && !this.prev[k]) la[k] = true; h[k] = v; this.prev[k] = v; };
        set('f', w.mz > 0); set('b', w.mz < 0); set('r', w.mx > 0); set('l', w.mx < 0); set('jump', !!w.jump); set('crouch', !!w.crouch); set('hl', !!w.grab[0]); set('hr', !!w.grab[1]);
        g.yaw = w.yaw; g.pitch = w.pitch;
        g.acc = 0; g.advance(DT);
        this.t += DT;
        if (this.pl.mode === 'dead') throw new Fail('dead:' + this.pl.deathCause);
        const R = this.rec;
        if (R) {
          const x = cam.position.x, y = cam.position.y, z = cam.position.z;
          if (this.fresh > 0) { this.fresh--; R.v = null; }
          else {
            const vx = (x - R.x) / DT, vy = (y - R.y) / DT, vz = (z - R.z) / DT;
            if (R.v) {
              const a = Math.hypot(vx - R.v[0], vy - R.v[1], vz - R.v[2]) / DT;
              if (a > R.maxA) { R.maxA = a; R.at = this.t.toFixed(2) + ' ' + R.mode + '>' + this.pl.mode; }
              if (a > 500) R.spikes.push(this.t.toFixed(2) + ' ' + R.mode + '>' + this.pl.mode + ' a=' + a.toFixed(0) + ' dv=' + (a * DT).toFixed(2));
              R.sumA += a; R.n++;
            }
            R.maxV = Math.max(R.maxV, Math.hypot(vx, vy, vz));
            R.maxStep = Math.max(R.maxStep, Math.hypot(x - R.x, y - R.y, z - R.z));
            R.rollRate = Math.max(R.rollRate, Math.abs(cam.rotation.z - R.roll) / DT * 57.3);
            R.v = [vx, vy, vz];
          }
          R.x = x; R.y = y; R.z = z; R.roll = cam.rotation.z; R.mode = this.pl.mode;
        }
      }
    }
    window.__bot = { GBot, CTL: mod.CTL, Fail, setRender: (v) => { render = v; } };
  }, { src, PLACE, SEED });
  const n = await page.evaluate(() => PA.game.level.route.length);
  const rows = [];
  for (let i = 0; i < n; i++) {
    const r = await page.evaluate((i) => {
      const { GBot, CTL, Fail } = window.__bot, g = PA.game, L = g.level.route[i];
      const b = new GBot();
      b.rec = { maxA: 0, at: '', spikes: [], sumA: 0, n: 0, maxV: 0, maxStep: 0, rollRate: 0, x: 0, y: 0, z: 0, roll: 0, v: null, mode: '' };
      let ok = true, why = '';
      try { const it = CTL[L.type](b, L); for (;;) { const q = it.next(); if (q.done) break; b.tick(); if (b.t > 60) throw new Fail('timeout'); } for (let k = 0; k < 30; k++) b.tick(); ok = b.on(L.S, 0.05); }
      catch (e) { if (!(e instanceof Fail)) throw e; ok = false; why = e.message; }
      const R = b.rec;
      return { i, type: L.type, road: L.road, ok, why, t: +b.t.toFixed(1), maxV: +R.maxV.toFixed(1), maxA: +R.maxA.toFixed(0), at: R.at, avgA: +(R.sumA / Math.max(1, R.n)).toFixed(1), spikes: R.spikes.slice(0, 6), nSpikes: R.spikes.length, rollRate: +R.rollRate.toFixed(0), state: g.state };
    }, i);
    rows.push(r);
    console.log(String(r.i).padStart(2), r.type.padEnd(9), r.road.padEnd(6), r.ok ? 'ok  ' : 'FAIL', 't', String(r.t).padStart(5), 'maxV', String(r.maxV).padStart(5), 'maxA', String(r.maxA).padStart(5), '@' + r.at.padEnd(22), 'avgA', String(r.avgA).padStart(5), 'roll°/s', String(r.rollRate).padStart(4), 'spikes', r.nSpikes, r.why, r.spikes.join(' | '));
    if (r.state !== 'play') { console.log('game state became', r.state); await page.evaluate(({ PLACE, SEED }) => { PA.debug.run(SEED); PA.debug.step(5); if (PLACE !== 'cistern') PA.debug.place(PLACE); }, { PLACE, SEED }); }
  }
};
