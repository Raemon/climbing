// photo_at.js — the real game photographed from exact points, inside the rock too: each point is x,y,z,dx,dz and
// optionally c for crouched.   node tools/survey/photo_at.js <world> <seed> <name> x,y,z,dx,dz[,c] ...
// Run `node build.js` first. Writes test/out/survey/<world>-<seed>-at-<name>-<n>.png.
'use strict';
const path = require('path');
const { open, ROOT } = require('../../test/browser');
const [world, seed, name, ...P] = process.argv.slice(2);
const pts = P.map((s) => { const q = s.split(','); return { p: q.slice(0, 3).map(Number), yaw: Math.atan2(-q[3], -q[4]), crouch: q[5] === 'c' }; });
(async () => {
  const { browser, page } = await open({ w: 960, h: 540 });
  await page.goto('file://' + path.join(ROOT, 'index.html') + '?world=' + world + '&seed=' + seed);
  await page.waitForFunction(() => window.PA && window.PA.game, null, { timeout: 60000 });
  await page.waitForFunction(() => window.PA.game.region.settled, null, { timeout: 240000 });
  await page.evaluate(() => window.PA.debug.begin());
  for (let i = 0; i < pts.length; i++) {
    const at = await page.evaluate(([o]) => {
      const D = window.PA.debug, g = window.PA.game; g.region.update(o.p[0], o.p[2], Infinity); g.drain(true); D.tp(o.p[0], o.p[1] + 0.05, o.p[2]); g.yaw = o.yaw; g.pitch = -0.05;
      const pl = g.player || g.pl || g.body; let how = 'stand';
      if (o.crouch && pl && pl.setCrouch) { pl.setCrouch(true, 0); how = 'crouch'; }
      D.step(o.crouch ? 24 : 30); if (!o.crouch) { D.settle(); D.step(4); } g.unhint && g.unhint();
      return [how, pl ? [pl.pos.x, pl.pos.y, pl.pos.z].map((v) => Math.round(v * 10) / 10).join(',') : '?'];
    }, [pts[i]]);
    const file = path.join(ROOT, 'test', 'out', 'survey', world + '-' + seed + '-at-' + name + '-' + i + '.png');
    await page.screenshot({ path: file, timeout: 120000 });
    console.log(file, at.join(' '));
  }
  await browser.close();
})().catch((e) => { console.error(String(e).slice(0, 500)); process.exit(1); });
