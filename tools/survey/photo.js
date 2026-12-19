// photo.js — the REAL game photographed coming up to a place: the page opened in a headless browser, the body stood
// 9, 5 and 1.5 m before the place looking the way it is going, one screenshot each (test/out/survey/<world>-<seed>-photo-<name>-0..2.png).
// About three minutes a place (the page takes two to open). For readers who are told nothing (the question is in
// eyes.js) and for the lead's own eye: the survey's frames are flat grey; this is what the owner will see.
//   node tools/survey/photo.js <world> <seed> <x> <z> <dx> <dz> [name]   (x, z: where the move begins; dx, dz: the way the body is going)
//   node tools/survey/photo.js <world> <seed> pit [n]                    (the n-th pit of a cleft)
// Run `node build.js` first: it photographs index.html as built. The page's frame loop does not run between
// screenshots, so a key hint the game would show a player there does NOT come up in these pictures.
'use strict';
const path = require('path');
const S0 = require('../survey'), { open, ROOT } = require('../../test/browser');
const a = process.argv.slice(2), S = S0.open(a[0], +a[1] || 1);
let x, z, dx, dz, name;
if (a[2] === 'pit') { const p = S.T.cleftPits()[+a[3] || 0]; x = p.from[0]; z = p.from[1]; dx = p.dir[0]; dz = p.dir[1]; name = 'pit' + (+a[3] || 0); } else { x = +a[2]; z = +a[3]; dx = +a[4]; dz = +a[5]; name = a[6] || Math.round(x) + '_' + Math.round(z); }
const l = Math.hypot(dx, dz) || 1, yaw = Math.atan2(-dx / l, -dz / l);
const pts = [9, 5, 1.5].map((m) => { const px = x - (dx / l) * m, pz = z - (dz / l) * m; return [px, S0.standY(S, px, pz), pz]; });
(async () => {
  const { browser, page } = await open({ w: 960, h: 540 });
  await page.goto('file://' + path.join(ROOT, 'index.html') + '?world=' + a[0] + '&seed=' + S.seed);
  await page.waitForFunction(() => window.PA && window.PA.game, null, { timeout: 60000 });
  await page.waitForFunction(() => window.PA.game.region.settled, null, { timeout: 240000 });
  await page.evaluate(() => window.PA.debug.begin());
  for (let i = 0; i < pts.length; i++) {
    const at = await page.evaluate(([p, yaw]) => { const D = window.PA.debug, g = window.PA.game; g.region.update(p[0], p[2], Infinity); g.drain(true); D.tp(p[0], p[1] + 0.05, p[2]); g.yaw = yaw; g.pitch = -0.12; D.step(30); D.settle(); D.step(4); g.unhint(); const q = g.player.pos; return [q.x, q.y, q.z].map((v) => +v.toFixed(1)); }, [pts[i], yaw]);
    const file = path.join(ROOT, 'test', 'out', 'survey', a[0] + '-' + S.seed + '-photo-' + name + '-' + i + '.png');
    await page.screenshot({ path: file, timeout: 120000 });
    console.log(file, 'body at', at.join(', '));
  }
  await browser.close();
})().catch((e) => { console.error(String(e).slice(0, 500)); process.exit(1); });
