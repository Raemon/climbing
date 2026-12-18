// The page opened for the first time ever, served over http as it is deployed (nothing kept on the machine: the start
// baked at build time is fetched and shown), then opened again: a timeline of each. Drawing is left out, so the times
// are the page's script, the network and the workers.
// usage: node test/p_first.js
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, q.url === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); r.end(d); } }); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const url = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(() => {
    window.TL = [];
    const t = setInterval(() => { if (window.PA && PA.game) { clearInterval(t); TL.push([Math.round(performance.now()), 'game there']); const g = PA.game; g.draw = function () { g.R.pump(5); }; const u = setInterval(() => { if (g.region.settled) { clearInterval(u); TL.push([Math.round(performance.now()), 'start stood on: seed ' + g.run.seed + ', ' + g.region.tiles.size + ' tiles, tape ' + !!g.region.tape]); } }, 2); } }, 2);
  });
  for (const label of ['first ever', 'again']) {
    await page.goto(url);
    await page.waitForFunction(() => window.PA && PA.game && PA.game.region.settled, null, { timeout: 120000 });
    await new Promise((r) => setTimeout(r, 12000));
    const o = await page.evaluate(() => { const g = PA.game, r = g.region, nav = performance.getEntriesByType('navigation')[0]; return { tl: TL, scriptsDone: Math.round(nav.domContentLoadedEventEnd), tiles: r.tiles.size, workers: r.pool.ws.filter((w) => w.ready).length, failed: r.pool.failed.size, kept: r.keepAs === null }; });
    console.log(label + ': page read ' + o.scriptsDone + ' ms | ' + o.tl.map((e) => e[0] + ' ' + e[1]).join(' | ') + ' | after 12 s: ' + o.tiles + ' tiles, ' + o.workers + ' workers, ' + o.failed + ' failed, kept ' + o.kept);
  }
  console.log('errors', JSON.stringify(errs));
  await browser.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
