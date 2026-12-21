// photo_way.js — the REAL game photographed at points along the way up, one page load for all: the body stood at
// each point looking on along the way (and, with --side, a second shot a quarter turn to the left), for the ground a
// body walks over between the cliffs. test/out/survey/<world>-<seed>-way-<metres>[-side].png
//   node tools/survey/photo_way.js <world> <seed> <metres along the way> [<metres> ...] [--side] [--pitch p]
// Run `node build.js` first.
'use strict';
const path = require('path');
const S0 = require('../survey'), { open, ROOT } = require('../../test/browser');
const a = process.argv.slice(2).filter((s) => !s.startsWith('--')), side = process.argv.includes('--side');
const pi = process.argv.indexOf('--pitch'), pitch = pi > 0 ? +process.argv[pi + 1] : -0.18;
const S = S0.open(a[0], +a[1] || 1), rt = S.T.route();
const at = a.slice(2).filter((s, i, A) => !(pi > 0 && s === process.argv[pi + 1])).map(Number);
// the point `m` metres along the way, and the way's heading there
function along(m) {
  for (let i = 0; i + 1 < rt.length; i++) {
    const [ax, az] = rt[i], [bx, bz] = rt[i + 1], L = Math.hypot(bx - ax, bz - az);
    if (m <= L || i + 2 === rt.length) { const t = Math.min(m, L) / L; return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, yaw: Math.atan2(-(bx - ax) / L, -(bz - az) / L) }; }
    m -= L;
  }
}
(async () => {
  const { browser, page } = await open({ w: 960, h: 540 });
  await page.goto('file://' + path.join(ROOT, 'index.html') + '?world=' + a[0] + '&seed=' + S.seed);
  await page.waitForFunction(() => window.PA && window.PA.game, null, { timeout: 60000 });
  await page.waitForFunction(() => window.PA.game.region.settled, null, { timeout: 240000 });
  await page.evaluate(() => window.PA.debug.begin());
  for (const m of at) {
    const P = along(m), y = S0.standY(S, P.x, P.z);
    for (const turn of side ? [0, Math.PI / 2] : [0]) {
      const got = await page.evaluate(([p, yaw, pitch]) => { const D = window.PA.debug, g = window.PA.game; g.region.update(p[0], p[2], Infinity); g.drain(true); D.tp(p[0], p[1] + 0.05, p[2]); g.yaw = yaw; g.pitch = pitch; D.step(30); D.settle(); D.step(4); g.unhint(); const q = g.player.pos; return [q.x, q.y, q.z].map((v) => +v.toFixed(1)); }, [[P.x, y, P.z], P.yaw + turn, pitch]);
      const file = path.join(ROOT, 'test', 'out', 'survey', a[0] + '-' + S.seed + '-way-' + m + (turn ? '-side' : '') + '.png');
      await page.screenshot({ path: file, timeout: 120000 });
      console.log(file, 'body at', got.join(', '));
    }
  }
  await browser.close();
})().catch((e) => { console.error(String(e).slice(0, 500)); process.exit(1); });
