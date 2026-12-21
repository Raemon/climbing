// holds_look.js — how plainly a cliff's holds stand out of its face, in the real game, in each style.
// For each cliff of the fastest way (crag.js --json's `at`), the face before it is photographed square on from 1, 2.5,
// 5, 10 and 15 m, and hanging on it (0.7 m off, looking 35 degrees up), in every style asked for; the game's own ledges
// near it are projected into each frame (those hidden behind other rock left out):
//   test/out/holds/<TAG>/<world>-<seed>-c<i>-<view>-<style>.png    the frame as a player sees it
//   test/out/holds/<TAG>/<world>-<seed>-c<i>-<view>-<style>.json   where the holds are in it (a, b: the lip's ends on screen)
// The lip step of a place on screen is the most, over 1..4 px either way, of |mean luminance just above - just below|
// along a short line across the screen. Per frame:
//   ratio  the median over small holds (class 0 or 1) of their lip's step over the sd of luminance in a ring of face
//          round each (out to 40 px, away from every ledge): how far a hold's edge rises out of the face's own noise
//   fake   the share of face (every 3rd px of those rings) whose own 13 px lip step is at least the median small hold's:
//          how much of the face looks as much like a lip as a real hold does. Lower is better.
// Style is the outer loop (each switch can recompile the stone shader). Serve the repository over http so the baked
// start loads (BASE=http://localhost:8123/, e.g. `python3 -m http.server 8123`): from file:// the page grows the world
// itself, 80-100 s.
//   node tools/survey/holds_look.js <world> <seed> <crag.json> [cliffs=0,1,2] [styles=ink,reforged,ghostlightFine]
// Env: TAG=<dir> (default now); PAGE=<index.html path> or BASE=<url of the repository root>.
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
const [world, seed, cragFile, cl, st] = process.argv.slice(2);
const crag = JSON.parse(fs.readFileSync(cragFile, 'utf8').split('\n').filter((l) => l[0] === '{')[0]);
const which = (cl || '0,1,2').split(',').map(Number), styles = (st || 'ink,reforged,ghostlightFine').split(',');
const VIEWS = ['hang', 1, 2.5, 5, 10, 15];
const OUT = path.join(ROOT, 'test', 'out', 'holds', process.env.TAG || 'now');
fs.mkdirSync(OUT, { recursive: true });
const url = (process.env.BASE ? process.env.BASE.replace(/\/?$/, '/') + 'index.html' : 'file://' + (process.env.PAGE || path.join(ROOT, 'index.html'))) + '?world=' + world + '&seed=' + seed;

// in the page: the lip step at points, holds' ratios and the face's share of fake lips (png: the frame)
async function measure(page, png, ledges) {
  return page.evaluate(async ([b64, ledges]) => {
    const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const x2 = cv.getContext('2d'); x2.drawImage(img, 0, 0);
    const px = x2.getImageData(0, 0, cv.width, cv.height).data, Wd = cv.width, Hd = cv.height;
    const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    const LUM = new Float32Array(Wd * Hd);
    for (let i = 0; i < Wd * Hd; i++) LUM[i] = 0.2126 * lin(px[i * 4]) + 0.7152 * lin(px[i * 4 + 1]) + 0.0722 * lin(px[i * 4 + 2]);
    const Lum = (x, y) => { x = Math.round(x); y = Math.round(y); return x < 0 || y < 0 || x >= Wd || y >= Hd ? NaN : LUM[y * Wd + x]; };
    // the step across a line from a to b
    const step = (a, b) => {
      let best = 0;
      for (let o = 1; o <= 4; o++) {
        let up = 0, dn = 0, n = 0;
        for (let k = 0.15; k <= 0.851; k += 0.05) { const x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, u = Lum(x, y - o), v = Lum(x, y + o); if (u === u && v === v) { up += u; dn += v; n++; } }
        if (n) best = Math.max(best, Math.abs(up - dn) / n);
      }
      return best;
    };
    const near = new Uint8Array(Wd * Hd);
    for (const l of ledges) {
      const n = Math.max(2, Math.ceil(Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1])));
      for (let k = 0; k <= n; k++) { const x = l.a[0] + (l.b[0] - l.a[0]) * k / n, y = l.a[1] + (l.b[1] - l.a[1]) * k / n; for (let dy = -10; dy <= 10; dy++) for (let dx = -10; dx <= 10; dx++) { const X = Math.round(x + dx), Y = Math.round(y + dy); if (X >= 0 && Y >= 0 && X < Wd && Y < Hd) near[Y * Wd + X] = 1; } }
    }
    const holds = [], face = new Uint8Array(Wd * Hd);
    for (const l of ledges) {
      const len = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
      if (len < 6 || l.a[1] < 4 || l.a[1] > Hd - 4) continue;
      const mx = (l.a[0] + l.b[0]) / 2, my = (l.a[1] + l.b[1]) / 2, R = 40 + len / 2;
      let s = 0, s2 = 0, n = 0;
      for (let y = Math.max(0, Math.round(my - R)); y <= Math.min(Hd - 1, my + R); y++) for (let x = Math.max(0, Math.round(mx - R)); x <= Math.min(Wd - 1, mx + R); x++) {
        if (near[y * Wd + x]) continue; face[y * Wd + x] = 1; if ((x & 1) || (y & 1)) continue; const v = LUM[y * Wd + x]; s += v; s2 += v * v; n++;
      }
      if (n < 40) continue;
      const mean = s / n, sd = Math.sqrt(Math.max(0, s2 / n - mean * mean)), st = step(l.a, l.b);
      holds.push({ step: st, sd, r: st / Math.max(sd, 1e-4), cls: l.cls });
    }
    const small = holds.filter((h) => h.cls < 2), ref = (small.length >= 3 ? small : holds).map((h) => h.step).sort((a, b) => a - b);
    const med = (a) => (a.length ? a[Math.floor(a.length / 2)] : NaN);
    const stepRef = med(ref);
    let nf = 0, nk = 0;
    if (stepRef === stepRef) for (let y = 4; y < Hd - 4; y += 3) for (let x = 7; x < Wd - 7; x += 3) {
      if (!face[y * Wd + x]) continue;
      nf++; if (step([x - 6, y], [x + 6, y]) >= stepRef) nk++;
    }
    return { ratio: med(small.map((h) => h.r).sort((a, b) => a - b)), ratioAll: med(holds.map((h) => h.r).sort((a, b) => a - b)), small: small.length, holds: holds.length, stepRef, fake: nf ? nk / nf : NaN };
  }, [png.toString('base64'), ledges]);
}

(async () => {
  const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(0) + 's';
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
  await page.route('**/*', (route) => { const u = route.request().url(); if (u.includes('three.min.js')) return route.fulfill({ path: path.join(ROOT, 'vendor', 'three.min.js'), contentType: 'application/javascript' }); if (u.startsWith('file:') || u.startsWith(process.env.BASE || '\u0000')) return route.continue(); return route.abort(); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|Fetch API/.test(m.text())) console.log('[page error]', m.text().slice(0, 600)); });
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.PA && window.PA.game && window.PA.game.region.settled, null, { timeout: 400000, polling: 1000 });
  await page.evaluate(() => { window.PA.debug.begin(); const h = document.getElementById('hint'); if (h) h.style.display = 'none'; });
  console.log(T(), 'open');
  // the faces: from 2 m up over each climb's foot, the nearest rock of the four ways along the grid
  const faces = [];
  for (const ci of which) {
    const c = crag.cliffs[ci];
    if (!c) continue;
    const face = await page.evaluate(([at]) => {
      const D = PA.debug, g = PA.game, W = g.region.world;
      // (off the half-metre grid a little: a ray along a block's own boundary meets nothing)
      at = [at[0] + 0.13, at[1], at[2] + 0.11];
      D.go(at[0], at[2]); D.settle();
      const y = at[1] + 2.0;
      let best = null;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const t = W.raycast(at[0], y, at[2], dx * 4, 0, dz * 4);
        if (t <= 1 && (!best || t < best.t)) best = { t, dx, dz };
      }
      return best ? { x: at[0] + best.dx * best.t * 4, z: at[2] + best.dz * best.t * 4, nx: -best.dx, nz: -best.dz, y } : null;
    }, [c.at]);
    if (face) faces.push({ ci, face }); else console.log('cliff', ci, 'no face');
  }
  const rows = [];
  for (const style of styles) {
    for (const { ci, face } of faces) {
      for (const v of VIEWS) {
        const r = await page.evaluate(([f, v, style]) => {
          const D = PA.debug, g = PA.game, R = g.R, W = g.region.world;
          if (R.style !== style) R.setStyle(style);
          const hang = v === 'hang', d = hang ? 0.7 : v;
          const cx = f.x + f.nx * d, cz = f.z + f.nz * d, cy = f.y + (d > 7 ? 1.0 : 0);
          g.fade = 0; g.fadeTo = 0;
          // (the rock round the camera grown first: another cliff's visit may have let it go)
          D.go(f.x + f.nx * Math.max(d, 1.5), f.z + f.nz * Math.max(d, 1.5)); D.step(2); D.settle();
          if (g.unhint) g.unhint();
          // (hanging: looking 35 degrees up the face)
          if (hang) D.view(cx, cy, cz, f.x, cy + 0.7 * Math.tan(35 * Math.PI / 180), f.z, 74);
          else D.view(cx, cy, cz, f.x, f.y, f.z, 74);
          const cam = R.camera, V = new THREE.Vector3(), out = [];
          for (const l of W.ledgesNear(f.x, f.z, d + 6, [], f.y - 6, f.y + 6)) {
            const lx = l.alongZ ? l.e : (l.lo + l.hi) / 2, lz = l.alongZ ? (l.lo + l.hi) / 2 : l.e;
            if ((cx - lx) * l.nx + (cz - lz) * l.nz <= 0.05) continue; // seen from the front only
            const ends = [l.lo, l.hi].map((t) => { V.set(l.alongZ ? l.e : t, l.y, l.alongZ ? t : l.e).project(cam); return [(V.x + 1) * 480, (1 - V.y) * 270, V.z]; });
            if (ends.some((p) => p[2] > 1 || p[2] < -1)) continue;
            if (ends.every((p) => p[0] < 0 || p[0] > 960 || p[1] < 0 || p[1] > 540)) continue;
            // seen: the middle of its lip, a hair out from the face and up, not hidden behind other rock
            const mx = lx + l.nx * 0.02, my = l.y + 0.01, mz = lz + l.nz * 0.02;
            if (W.raycast(cx, cy, cz, (mx - cx) * 0.98, (my - cy) * 0.98, (mz - cz) * 0.98) <= 1) continue;
            out.push({ a: ends[0].slice(0, 2).map(Math.round), b: ends[1].slice(0, 2).map(Math.round), cls: l.cls, kind: l.box.kind || 'rock', len: +l.len.toFixed(2), y: +l.y.toFixed(2), dist: +Math.hypot(cx - lx, cy - l.y, cz - lz).toFixed(1) });
          }
          return { cam: [cx, cy, cz].map((q) => +q.toFixed(2)), ledges: out };
        }, [face, v, style]);
        const base = path.join(OUT, world + '-' + seed + '-c' + ci + '-' + (v === 'hang' ? 'hang' : v + 'm') + '-' + style);
        const png = await page.screenshot({ path: base + '.png', timeout: 120000 });
        fs.writeFileSync(base + '.json', JSON.stringify({ cam: r.cam, face, ledges: r.ledges }));
        const m = await measure(page, png, r.ledges);
        rows.push(Object.assign({ cliff: ci, view: v, style }, m));
        console.log(T(), path.basename(base), 'holds', m.holds, 'small', m.small, 'ratio', (+m.ratio).toFixed(2), 'fake', (100 * m.fake).toFixed(1) + '%');
      }
    }
  }
  fs.writeFileSync(path.join(OUT, world + '-' + seed + '-numbers.json'), JSON.stringify(rows, null, 1));
  const mean = (a) => { a = a.filter((q) => q === q); return a.length ? a.reduce((p, q) => p + q, 0) / a.length : NaN; };
  for (const style of styles) {
    const by = VIEWS.map((v) => { const r = rows.filter((q) => q.style === style && q.view === v); return v + ' ' + mean(r.map((q) => q.ratio)).toFixed(2) + '/' + (100 * mean(r.map((q) => q.fake))).toFixed(0) + '%'; });
    console.log('ratio/fake', style + ':', by.join('  '));
  }
  setTimeout(() => process.exit(0), 3000); await browser.close().catch(() => {}); process.exit(0);
})().catch((e) => { console.error(String(e).slice(0, 800)); process.exit(1); });
