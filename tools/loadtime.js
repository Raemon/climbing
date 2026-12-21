// loadtime.js — how long the page takes to open, as a player's browser would open it, timed inside the page.
// usage: node tools/loadtime.js [folder holding index.html] [reloads]
//   (build first: `NOBAKE=1 node build.js` for a first visit with nothing baked, `node build.js` for one with the bake)
// Prints, for the first visit and each reload, in ms from the start of navigation: DOMContentLoaded, when the game is
// made (PA.game set), when its first frame is done, and how long the first frames each took.
// Headless Chromium draws with SwiftShader, on the CPU: a shader is compiled to machine code at its first draw, so a
// program's first frame costs far more here than on a GPU, and every frame is slow. Script time (to "game") is what
// every machine pays; the frames after it are mostly SwiftShader's.
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
// (served over http as the site is: a page opened from file:// cannot fetch its baked start)
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.bin': 'application/octet-stream', '.json': 'application/json', '.png': 'image/png' };
function serve(dir) {
  const srv = http.createServer((q, r) => {
    const f = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
  });
  return new Promise((res) => srv.listen(0, '127.0.0.1', () => res(srv)));
}
(async () => {
  const dir = path.resolve(process.argv[2] || path.join(__dirname, '..')), reloads = +(process.argv[3] || 0);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    const M = (window.__t = { frames: [] });
    let pa;
    Object.defineProperty(window, 'PA', { configurable: true, get() { return pa; }, set(v) { pa = v; let g; Object.defineProperty(v, 'game', { configurable: true, get() { return g; }, set(x) { g = x; M.game = performance.now() | 0; } }); } });
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => raf((ts) => { const t = performance.now(); try { cb(ts); } finally { if (M.frames.length < 12) M.frames.push([t | 0, (performance.now() - t) | 0]); } });
    document.addEventListener('DOMContentLoaded', () => { M.dcl = performance.now() | 0; });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  const srv = await serve(dir), base = 'http://127.0.0.1:' + srv.address().port + '/';
  await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  const url = base + 'index.html';
  for (let k = 0; k <= reloads; k++) {
    if (k === 0) await page.goto(url); else await page.reload();
    await page.waitForFunction(() => window.__t.frames.length >= 6, null, { timeout: 300000, polling: 250 });
    const M = await page.evaluate(() => Object.assign({ opened: PA.game.openSeed !== undefined, region: !!(PA.game.region && PA.game.region.eager) }, window.__t));
    const f = M.frames.filter(([t]) => t >= M.game - 5);
    console.log((k ? 'reload' : 'first ') + '  DOMContentLoaded ' + M.dcl + '  game ' + M.game + '  first frame done ' + (f[0] ? f[0][0] + f[0][1] : '?') + '  frames ' + f.slice(0, 6).map((x) => x[1]).join(',') + (M.region ? '  (opened on a kept or baked island)' : '  (island grown afresh)'));
    // (the island the page opened on is kept for the next visit once its start stands: give it the time)
    if (k < reloads) await page.waitForTimeout(12000);
  }
  await browser.close();
  srv.close();
})();
