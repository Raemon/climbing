// spawn.js — the REAL game opened on a world: where the body is put down, where the fire to reach is, and one
// screenshot of the first frame (test/out/survey/<world>-<seed>-spawn.png). About three minutes (the page takes two).
//   node tools/survey/spawn.js <world> <seed>      (run `node build.js` first)
'use strict';
const path = require('path');
const { open, ROOT } = require('../../test/browser');
const [world, seed = 1] = process.argv.slice(2);
(async () => {
  const { browser, page } = await open({ w: 960, h: 540 });
  await page.goto('file://' + path.join(ROOT, 'index.html') + '?world=' + world + '&seed=' + seed);
  await page.waitForFunction(() => window.PA && window.PA.game, null, { timeout: 60000 });
  await page.waitForFunction(() => window.PA.game.region.settled, null, { timeout: 240000 });
  await page.evaluate(() => window.PA.debug.begin());
  await page.waitForTimeout(1500);
  const out = await page.evaluate(() => {
    const g = window.PA.game, R = g.region, p = g.player.pos, G = R.here.gates[0];
    return { spawn: R.spawn, body: [p.x, p.y, p.z].map((v) => +v.toFixed(2)), ground: +R.groundAt(p.x, p.z).toFixed(2), fire: [G.x, G.y, G.z].map((v) => +v.toFixed(2)), top: R.T.top, state: g.state, wonAtFire: R.won({ x: G.x, y: G.y + 0.4, z: G.z }), wonHere: R.won(p) };
  });
  const file = path.join(ROOT, 'test', 'out', 'survey', world + '-' + seed + '-spawn.png');
  await page.screenshot({ path: file });
  console.log(JSON.stringify(Object.assign(out, { file })));
  await browser.close();
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 600)); process.exit(1); });
