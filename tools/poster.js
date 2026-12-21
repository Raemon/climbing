// tools/poster.js — the still the title shows at once on a first visit (src/poster.webp), taken of the real title: the
// page built with its bake (node build.js), opened fresh in headless Chromium, the climber on the ledge with the land
// behind once both are drawn, the menu taken off. build.js puts it beside the page; the page shows it till the live
// title is drawn (game.js poster). Make it again when the title's look changes (the climber, the ledge, the light, the
// Fells' start): node build.js && node tools/poster.js
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const dir = path.resolve(__dirname, '..'), out = path.join(dir, 'src', 'poster.webp');
const W = +(process.env.W || 1600), H = +(process.env.H || 900), Q = +(process.env.Q || 0.7);
const server = http.createServer((q, r) => {
  const f = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  r.end(fs.readFileSync(f));
});
(async () => {
  await new Promise((ok) => server.listen(0, ok));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  page.on('pageerror', (e) => console.error('page:', e.message));
  const t0 = Date.now();
  await page.goto('http://127.0.0.1:' + server.address().port + '/index.html?noposter');
  // (the live title drawn: the climber made, the land behind it drawn whole, nothing left to build)
  const st = () => page.evaluate(() => { const g = window.PA && PA.game, s = g && g.selection; return g ? { sel: !!s, ready: !!(s && s.view && s.view.ready), busy: !!g.R.busy, compiling: !!g.R.compiling, settled: g.region.settled, farJob: !!g.R.farJob, state: g.state } : null; });
  // (the far mountain, refined a few milliseconds a frame, finished here at once: frames are slow without a GPU)
  await page.waitForFunction(() => window.PA && PA.game && PA.game.R, null, { timeout: 120000, polling: 200 });
  await page.evaluate(() => { const R = PA.game.R; while (R.farJob) R.tickFar(1000); });
  for (let i = 0; ; i++) { const s = await st(); if (process.env.V) console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', JSON.stringify(s)); if (s && s.ready && !s.busy && !s.compiling) break; if (i > 120) throw new Error('the title was not drawn whole in time: ' + JSON.stringify(s)); await page.waitForTimeout(2000); }
  await page.waitForTimeout(1500);
  await page.evaluate(() => { for (const id of ['screens', 'hud', 'poster']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; } });
  await page.waitForTimeout(300);
  // (as WebP, encoded by the browser from the screenshot: about half a JPEG's size at the same look)
  const png = (await page.screenshot({ type: 'png' })).toString('base64');
  const webp = Buffer.from(await page.evaluate(async ([png, q]) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/webp', q));
    const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return btoa(s);
  }, [png, Q]), 'base64');
  fs.writeFileSync(out, webp);
  console.log(path.relative(dir, out), W + 'x' + H, (webp.length / 1024).toFixed(0) + ' KiB', 'in', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
