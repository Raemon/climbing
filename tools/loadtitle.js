// tools/loadtitle.js — how a first visit goes, in headless Chromium with SwiftShader, over a localhost http server
// (gzipped as a host serves it), in a fresh profile. Build first (node build.js).
//   node tools/loadtitle.js [dir=.] [--runs n] [--wait s=30] [--throttle] [--climb] [--profile out.cpuprofile]
// Prints, in ms from navigation: the HTML received; first contentful paint (the title's text); the poster painted
// (Element Timing on #poster); the game made (PA.game); its first frame; the live title taking over from the poster
// (performance mark onsight:live); clicks made at 0.5 s and 1 s and how long each took to be answered (from the event
// to the next frame after its handlers ran); the long tasks' total over the first --wait seconds; the bytes fetched.
// --throttle: 20 Mbit/s, 40 ms each way. --climb: a second run that presses Climb at 1 s and times the first frame of
// the climb. --profile: the main thread's script before the game's first frame, by function (CPU profile).
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const { chromium } = require('playwright');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const dir = path.resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && /^--(runs|wait|profile)$/.test(args[i - 1]))) || '.');
const runs = +opt('--runs', 1), wait = +opt('--wait', 30) * 1000, prof = opt('--profile', null), throttle = args.includes('--throttle'), climb = args.includes('--climb');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.bin': 'application/octet-stream', '.mp3': 'audio/mpeg', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const server = http.createServer((q, r) => {
  const f = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  let b = fs.readFileSync(f); const h = { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' };
  if (/gzip/.test(q.headers['accept-encoding'] || '') && /\.(html|js|json)$/.test(f)) { b = zlib.gzipSync(b, { level: 6 }); h['Content-Encoding'] = 'gzip'; }
  h['Content-Length'] = b.length; r.writeHead(200, h); r.end(b);
});
// (what the page notes of itself)
const INIT = `(() => {
  const m = (window.__lt = { clicks: [], long: [] }), now = () => performance.now();
  const hook = (g) => {
    m.game = now();
    const R = g.R, f = R.frame.bind(R);
    R.frame = (s) => { const r = f(s); if (m.frame == null) m.frame = now(); if (m.playFrame == null && g.state === 'play') m.playFrame = now(); return r; };
  };
  // (the game caught as it is made: PA.game is set on the page's PA)
  let pa; Object.defineProperty(window, 'PA', { configurable: true, get: () => pa, set: (v) => { pa = v; let g;
    Object.defineProperty(v, 'game', { configurable: true, get: () => g, set: (x) => { g = x; if (x && m.game == null) hook(x); } }); } });
  const ob = (type, fn, o) => { try { new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe(Object.assign({ type, buffered: true }, o)); } catch (e) {} };
  ob('paint', (e) => (m[e.name] = e.startTime));
  ob('element', (e) => { if (e.identifier === 'poster' && m.poster == null) m.poster = e.renderTime || e.loadTime; });
  ob('longtask', (e) => m.long.push([e.startTime, e.duration]));
  ob('mark', (e) => { if (e.name === 'onsight:live') m.live = e.startTime; });
  // (a click answered: from the event to the frame after its handlers have run)
  addEventListener('pointerdown', (e) => { const c = { at: e.timeStamp, ran: now() }; m.clicks.push(c); requestAnimationFrame(() => setTimeout(() => (c.shown = now()), 0)); }, true);
})();`;
const r0 = (x) => (x == null || !isFinite(x) ? '-' : Math.round(x));
async function visit(browser, o) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  if (throttle) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 20e6 / 8, uploadThroughput: 20e6 / 8 });
  const bytes = {}, urls = {};
  cdp.on('Network.responseReceived', (e) => (urls[e.requestId] = e.response.url.replace(/^.*\//, '')));
  cdp.on('Network.loadingFinished', (e) => { const u = urls[e.requestId] || '?'; bytes[u] = (bytes[u] || 0) + e.encodedDataLength; });
  if (o.prof) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  await page.addInitScript(INIT);
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  const t0 = Date.now();
  const at = (ms, fn) => new Promise((ok) => setTimeout(() => fn().then(ok, ok), Math.max(0, ms - (Date.now() - t0))));
  const nav = page.goto('http://127.0.0.1:' + server.address().port + '/index.html', { waitUntil: 'commit', timeout: 120000 });
  // (clicks on the title's open ground, away from its buttons; or on Climb)
  const press = (x, y) => () => cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }).then(() => cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }));
  const acts = o.climb ? [at(1000, async () => { const b = await page.evaluate(() => { const r = document.getElementById('b-start').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await press(b[0], b[1])(); })]
    : [at(500, press(640, 300)), at(1000, press(640, 300))];
  await nav; await Promise.all(acts);
  if (o.climb) await page.waitForFunction(() => window.__lt.playFrame != null, null, { timeout: 180000, polling: 100 });
  else await at(wait, async () => {});
  const m = await page.evaluate(() => Object.assign({}, window.__lt, { resp: performance.getEntriesByType('navigation')[0].responseEnd }));
  if (o.climb) console.log(`  Climb pressed at ${r0(m.clicks[0] && m.clicks[0].at)}: the climb's first frame at ${r0(m.playFrame)} (${r0(m.playFrame - (m.clicks[0] && m.clicks[0].at))} ms after)`);
  else {
    const L = m.long.filter(([s]) => s < wait), longT = L.reduce((a, [, d]) => a + d, 0);
    console.log(`  html ${r0(m.resp)}  FCP ${r0(m['first-contentful-paint'])}  poster ${r0(m.poster)}  PA.game ${r0(m.game)}  first frame ${r0(m.frame)}  live title ${r0(m.live)}  ms`);
    console.log('  clicks: ' + m.clicks.map((c) => `at ${r0(c.at)}: handled ${r0(c.ran - c.at)} ms later, shown ${r0(c.shown - c.at)} ms later`).join('; '));
    console.log(`  long tasks in the first ${wait / 1000} s: ${L.length}, ${r0(longT)} ms in all; the longest ${r0(Math.max(0, ...L.map(([, d]) => d)))} ms`);
  }
  console.log('  fetched: ' + Object.entries(bytes).map(([u, n]) => u + ' ' + (n / 1024).toFixed(0) + ' KiB').join(', '));
  if (o.prof) {
    const { profile } = await cdp.send('Profiler.stop');
    fs.writeFileSync(o.prof, JSON.stringify(profile));
    const ids = {}; for (const n of profile.nodes) ids[n.id] = n;
    let t = 0, busy = 0; const self = {};
    for (let i = 0; i < profile.samples.length; i++) {
      t += profile.timeDeltas[i]; if (t > m.frame * 1000) break;
      const n = ids[profile.samples[i]], nm = n.callFrame.functionName;
      if (nm === '(idle)' || nm === '(program)') continue;
      const dt = profile.timeDeltas[i + 1] || 0; busy += dt;
      const k = (nm || '(anon)') + ':' + n.callFrame.lineNumber; self[k] = (self[k] || 0) + dt;
    }
    console.log('  script before the first frame (about): ' + r0(busy / 1000) + ' ms; the most:');
    for (const [k, v] of Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log('    ' + (v / 1000).toFixed(1).padStart(8) + ' ms  ' + k);
  }
  if (errs.length) console.log('  page errors: ' + errs.slice(0, 3).join(' | '));
  await ctx.close();
}
(async () => {
  await new Promise((ok) => server.listen(0, ok));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  for (let k = 0; k < runs; k++) {
    console.log('run ' + (k + 1) + (throttle ? ' (20 Mbit/s, 40 ms)' : ''));
    await visit(browser, { prof: k === 0 ? prof : null });
    if (climb) await visit(browser, { climb: true });
  }
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
