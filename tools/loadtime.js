// tools/loadtime.js — how long a first visit takes to show the title, in headless Chromium with SwiftShader, over a
// localhost http server, in a fresh profile. node tools/loadtime.js [dir=.] [--profile out.cpuprofile] [--runs n]
// Prints, in ms from navigation: first paint, first contentful paint, the title's text painted, the game made
// (PA.game), its first frame drawn and the first frame with the climbers' rock in it; the bytes fetched before the
// first frame; and, with --profile, the main thread's script time before it (from a CPU profile).
// Also the shader programs built and first drawn before the first frame (SwiftShader compiles a program at its first
// draw: that is where its cost shows), and with --play: the title left until its view of the land is made (or 60 s),
// then Climb pressed, and the time to the first game frame shown (a frame is shown about when the next one starts).
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const { chromium } = require('playwright');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const dir = path.resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) || '.');
const runs = +opt('--runs', 1), prof = opt('--profile', null), GZ = !args.includes('--nogzip');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.bin': 'application/octet-stream', '.mp3': 'audio/mpeg', '.json': 'application/json', '.png': 'image/png' };
// (served as a real host would: gzipped where the client takes it, so the bytes counted are those on the wire)
const server = http.createServer((q, r) => {
  const f = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  let b = fs.readFileSync(f); const ext = path.extname(f), h = { 'Content-Type': types[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' };
  if (GZ && /gzip/.test(q.headers['accept-encoding'] || '') && /\.(html|js|json)$/.test(f)) { b = zlib.gzipSync(b, { level: 6 }); h['Content-Encoding'] = 'gzip'; }
  h['Content-Length'] = b.length; r.writeHead(200, h); r.end(b);
});
// (marks taken inside the page: the game's first frame, and the first with the outcrop's climbers drawn)
const INIT = `(() => {
  const m = (window.__lt = {}); const now = () => performance.now();
  const hook = (g) => {
    m.game = now();
    const R = g.R, f = R.frame.bind(R);
    R.frame = (s) => { const r = f(s); if (m.frame == null) { m.frame = now(); requestAnimationFrame(() => (m.framePaint = now())); }
      if (m.rock == null && g.selection) m.rock = now(); return r; };
  };
  // (the game caught as it is made: PA.game is set on the page's PA)
  let pa; Object.defineProperty(window, 'PA', { configurable: true, get: () => pa, set: (v) => { pa = v; let g;
    Object.defineProperty(v, 'game', { configurable: true, get: () => g, set: (x) => { g = x; if (x && m.game == null) hook(x); } }); } });
  // (every program built, and its first draw: time, fragment source size, a name)
  const P = WebGL2RenderingContext.prototype, src = new WeakMap(); let cur = null; m.progs = [];
  const ss = P.shaderSource; P.shaderSource = function (s, t) { src.set(s, t); return ss.call(this, s, t); };
  const as = P.attachShader; P.attachShader = function (p, s) { (p.__s || (p.__s = [])).push(src.get(s) || ''); if (p.__s.length === 2) { const f = p.__s[1], v = p.__s[0]; p.__i = m.progs.length; m.progs.push({ made: now(), fs: f.length, name: (f.match(/#define SHADER_NAME (\S+)/) || [])[1] || (/PA_STONE/.test(v) ? 'stone' + (/PA_LAND/.test(v) ? '-far' : '') : /vRockP/.test(f) ? 'portrait-rock' : /PHYSICAL/.test(f) ? 'physical' : /STANDARD/.test(f) ? 'standard' : 'other') }); } return as.call(this, p, s); };
  const up = P.useProgram; P.useProgram = function (p) { cur = p; return up.call(this, p); };
  for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[fn]; P[fn] = function (...a) { if (cur && cur.__i !== undefined && m.progs[cur.__i].drawn == null) m.progs[cur.__i].drawn = now(); return o.apply(this, a); }; }
  m.frames = []; const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => raf((t) => { m.frames.push(now()); cb(t); });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) m[e.name] = e.startTime; }).observe({ type: 'paint', buffered: true });
})();`;
(async () => {
  await new Promise((ok) => server.listen(0, ok));
  const url = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  for (let k = 0; k < runs; k++) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    // (nothing from other hosts: the fonts would come over the network the test does not have)
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    const bytes = []; const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    const reqs = {}; cdp.on('Network.responseReceived', (e) => (reqs[e.requestId] = e.response.url));
    cdp.on('Network.loadingFinished', (e) => bytes.push({ url: reqs[e.requestId], n: e.encodedDataLength, t: e.timestamp }));
    if (prof) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
    await page.addInitScript(INIT);
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    const nav0 = await cdp.send('Runtime.evaluate', { expression: '0' }).then(() => Date.now());
    await page.goto(url, { waitUntil: 'commit' });
    const m = await page.waitForFunction(() => window.__lt && window.__lt.framePaint != null && window.__lt, null, { timeout: 120000, polling: 50 }).then((h) => h.jsonValue());
    // (the title's text, painted: the first contentful paint is it, as the title is the page's first text)
    let rockT = null;
    try { rockT = await page.waitForFunction(() => window.__lt.rock, null, { timeout: +opt('--rockwait', 0) || 1, polling: 50 }).then((h) => h.jsonValue()); } catch (e) { /* no outcrop mark */ }
    // (and the page's own marks, performance.mark, where a build was made with them)
    const marks = await page.evaluate(() => performance.getEntriesByType('mark').map((e) => e.name + ' ' + Math.round(e.startTime)));
    if (marks.length) console.log('  marks: ' + marks.join(', '));
    const nav = await page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd, resp: n.responseEnd, origin: performance.timeOrigin }; });
    const fr = m.frame;
    const before = bytes.filter((b) => b.t * 1000 - 0 > 0);
    const r = (x) => (x == null ? '-' : Math.round(x));
    console.log(`run ${k + 1}: html done ${r(nav.resp)}  FP ${r(m['first-paint'])}  FCP ${r(m['first-contentful-paint'])}  DCL ${r(nav.dcl)}  PA.game ${r(m.game)}  first frame ${r(fr)} (painted ${r(m.framePaint)})  rock ${r(rockT)}  ms`);
    const pg = await page.evaluate(() => window.__lt.progs), upto = m.framePaint;
    const made = pg.filter((x) => x.made <= upto), drawn = pg.filter((x) => x.drawn != null && x.drawn <= upto);
    const kb = (l) => (l.reduce((a, x) => a + x.fs, 0) / 1024).toFixed(0);
    console.log(`  programs before the first frame shown: ${made.length} built (${kb(made)} KiB of fragment source), ${drawn.length} drawn (${kb(drawn)} KiB): ` + drawn.map((x) => x.name + ' ' + (x.fs / 1024).toFixed(0)).join(', '));
    if (args.includes('--play')) {
      await page.waitForFunction(() => { const v = PA.game.selection && PA.game.selection.view; return !v || v.ready || performance.now() > 60000; }, null, { timeout: 120000, polling: 250 });
      const P0 = await page.evaluate(() => { PA.game.free = true; const t = performance.now(), n = window.__lt.frames.length, k = window.__lt.progs.length; document.getElementById('b-start').click(); return { t, n, k }; });
      await page.waitForFunction((n) => window.__lt.frames.length >= n + 3, P0.n, { timeout: 120000, polling: 50 });
      const Q = await page.evaluate(() => ({ fr: window.__lt.frames, progs: window.__lt.progs, state: PA.game.state }));
      const fr = Q.fr.slice(P0.n), newP = Q.progs.slice(P0.k);
      console.log(`  play: Climb at ${r(P0.t)}; first game frame shown ${r(fr[1] - P0.t)} ms after (${Q.state}); ${newP.length} programs built at Climb (${kb(newP)} KiB)`);
    }
    const byUrl = {}; for (const b of before) byUrl[b.url] = (byUrl[b.url] || 0) + b.n;
    console.log('  fetched: ' + Object.entries(byUrl).map(([u, n]) => u.replace(/^.*\//, '') + ' ' + (n / 1024).toFixed(0) + ' KiB').join(', '));
    if (prof) {
      const { profile } = await cdp.send('Profiler.stop');
      fs.writeFileSync(prof, JSON.stringify(profile));
      // script time until the first frame: samples not idle/program/gc, before the frame
      const ids = {}; for (const n of profile.nodes) ids[n.id] = n;
      const t0 = profile.startTime; let t = t0, busy = 0, self = {};
      const cut = (nav.origin + fr) * 1000; // µs since epoch? profile times are monotonic µs; use offsets instead
      const startAt = profile.startTime, frameUs = fr * 1000; // profile starts just before navigation
      for (let i = 0; i < profile.samples.length; i++) {
        t += profile.timeDeltas[i]; if (t - startAt > frameUs + 50000) break;
        const n = ids[profile.samples[i]], nm = n.callFrame.functionName;
        if (nm === '(idle)' || nm === '(program)') continue;
        const dt = profile.timeDeltas[i + 1] || 0; busy += dt;
        const key = (nm || '(anon)') + ' ' + n.callFrame.url.replace(/^.*\//, '') + ':' + n.callFrame.lineNumber;
        self[key] = (self[key] || 0) + dt;
      }
      console.log('  script before the first frame (approx.): ' + (busy / 1000).toFixed(0) + ' ms; top self:');
      for (const [k2, v] of Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log('    ' + (v / 1000).toFixed(1).padStart(8) + ' ms  ' + k2);
    }
    if (errs.length) console.log('  page errors: ' + errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
