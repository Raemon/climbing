'use strict';
const { Bot, CTL, PA } = require('./bot');
const [id, seed, idx] = [process.argv[2], +process.argv[3], +process.argv[4]];
const level = PA.genLevel(id, seed), L = level.route[idx];
const F = PA.genFrame(L.from, L.dir);
console.log('link', L.type, 'D', L.D, JSON.stringify(Object.fromEntries(Object.entries(L).filter(([k, v]) => typeof v === 'number'))), 'from depth', (F.hd * 2).toFixed(2), 'width', (F.hw * 2).toFixed(2));
if (L.grips) console.log('grips', L.grips.map((g) => [(((g.x - F.ox) * F.r[0] + (g.z - F.oz) * F.r[1])).toFixed(2), (g.y - F.y).toFixed(2), g.cls, (g.w || 0).toFixed(2), g.shelf ? 'shelf' : g.dyno ? 'dyno' : ''].join('/')).join('  '));
const b = new Bot(level, { aimTime: +process.env.AIM || 0.3 });
const it = CTL[L.type](b, L);
let n = 0, lastMode = '';
try {
  for (;;) {
    const r = it.next(); if (r.done) break;
    b.tick(); n++;
    const p = b.pl, u = (p.pos.x - F.ox) * F.f[0] + (p.pos.z - F.oz) * F.f[1], v = (p.pos.x - F.ox) * F.r[0] + (p.pos.z - F.oz) * F.r[1];
    const ev = b.events.splice(0).filter((e) => e !== 'step' && e !== 'reach');
    if (p.mode !== lastMode || ev.length || n % (+process.argv[5] || 24) === 0) console.log(b.t.toFixed(2), p.mode.padEnd(7), p.onGround ? 'G' : ' ', 'u', u.toFixed(2), 'v', v.toFixed(2), 'y', (p.pos.y - F.y).toFixed(2), 'sp', Math.hypot(p.vel.x, p.vel.z).toFixed(1), 'vy', p.vel.y.toFixed(1), 'st', p.stamina.toFixed(2), 'hands', p.hands.map((h) => h.state[0] + (h.hold ? (h.hold.y - F.y).toFixed(2) : '')).join(','), ev.join(','));
    lastMode = p.mode;
  }
  console.log('done; on dest:', b.on(L.S, 0.05));
} catch (e) { console.log('FAIL', e.message); }
