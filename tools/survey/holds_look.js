// holds_look.js — how plainly a cliff's holds stand out of its face, in the real game, in each style.
// For each cliff of the fastest way (crag.js --json's `at`), the face before it is photographed square on from
// 1, 2.5, 5 and 15 m in every style asked for, and the game's own ledges near it are projected into each frame:
//   test/out/holds/<world>-<seed>-c<i>-<d>m-<style>.png      the frame as a player sees it
//   test/out/holds/<world>-<seed>-c<i>-<d>m-<style>.json     where the holds are in it (x, y on screen, class, kind)
// and a line of numbers per frame: for the holds in frame (lip at least 6 px long), the luminance step across the lip
// (the most, over 1..4 px either side, of |mean above - mean below|), against the standard deviation of luminance over
// the flat face round them (every pixel of the face's box farther than 10 px from any ledge). `ratio` is step / sd:
// how far a hold's edge rises out of the face's own noise.
//   node tools/survey/holds_look.js <world> <seed> <crag.json> [cliffs=0,1,2] [styles=ink,reforged]
// Run `node build.js` first. The page takes about 80 s to open; each frame a few seconds.
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
const [world, seed, cragFile, cl, st] = process.argv.slice(2);
const crag = JSON.parse(fs.readFileSync(cragFile, 'utf8').split('\n').filter((l) => l[0] === '{')[0]);
const which = (cl || '0,1,2').split(',').map(Number), styles = (st || 'ink,reforged').split(','), DIST = [1, 2.5, 5, 15];
const OUT = path.join(ROOT, 'test', 'out', 'holds');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(0) + 's';
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
  await page.route('**/*', (route) => { const u = route.request().url(); if (u.includes('three.min.js')) return route.fulfill({ path: path.join(ROOT, 'vendor', 'three.min.js'), contentType: 'application/javascript' }); if (u.startsWith('file:')) return route.continue(); return route.abort(); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto('file://' + path.join(ROOT, 'index.html') + '?world=' + world + '&seed=' + seed, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.PA && window.PA.game, null, { timeout: 280000, polling: 2000 });
  await page.waitForFunction(() => window.PA.game.region.settled, null, { timeout: 240000, polling: 2000 });
  await page.evaluate(() => { window.PA.debug.begin(); const h = document.getElementById('hint'); if (h) h.style.display = 'none'; });
  console.log(T(), 'open');
  const rows = [];
  for (const ci of which) {
    const c = crag.cliffs[ci];
    if (!c) continue;
    // the face: the ledges near the cliff's foot, up to 4 m over it, facing most of them one way
    const face = await page.evaluate(([at, tw]) => {
      const D = PA.debug, g = PA.game, W = g.region.world;
      // the way up the cliff, snapped to the grid: the face is across it, a little ahead of the climb's foot
      const ax = Math.abs(tw[0]) >= Math.abs(tw[1]), nx = ax ? -Math.sign(tw[0]) : 0, nz = ax ? 0 : -Math.sign(tw[1]);
      D.go(at[0] + nx * 2, at[2] + nz * 2); D.settle();
      // the face's plane: the nearest ledges ahead, facing the climber
      const L = W.ledgesNear(at[0], at[2], 4, [], at[1] + 0.4, at[1] + 4.5).filter((l) => l.nx === nx && l.nz === nz);
      let x = at[0], z = at[2];
      if (L.length) { const es = L.map((l) => l.e).sort((a, b) => (a - b) * (nx || nz)); const e = es[es.length - 1 - Math.floor(es.length * 0.3)]; if (nx) x = e; else z = e; }
      return { x, z, nx, nz, y: at[1] + 2.0, n: L.length };
    }, [c.at, c.toward]);
    if (!face) { console.log('cliff', ci, 'no face'); continue; }
    for (const d of DIST) {
      for (const style of styles) {
        const r = await page.evaluate(([f, d, style]) => {
          const D = PA.debug, g = PA.game, R = g.R, W = g.region.world;
          if (R.style !== style) R.setStyle(style);
          const cx = f.x + f.nx * d, cz = f.z + f.nz * d, cy = f.y + (d > 10 ? 1.0 : 0);
          // the body out of the way, below the camera's view
          g.fade = 0; g.fadeTo = 0;
          D.tp(cx + f.nx * 0.6, g.region.groundAt(cx, cz) + 0.02, cz + f.nz * 0.6); D.step(2); D.settle();
          if (g.unhint) g.unhint(); D.view(cx, cy, cz, f.x, f.y, f.z, 74);
          const cam = R.camera, V = new THREE.Vector3(), out = [];
          for (const l of W.ledgesNear(f.x, f.z, d + 6, [], f.y - 6, f.y + 6)) {
            // seen from the front only
            const lx = l.alongZ ? l.e : (l.lo + l.hi) / 2, lz = l.alongZ ? (l.lo + l.hi) / 2 : l.e;
            if ((cx - lx) * l.nx + (cz - lz) * l.nz <= 0.05) continue;
            const ends = [l.lo, l.hi].map((t) => { V.set(l.alongZ ? l.e : t, l.y, l.alongZ ? t : l.e).project(cam); return [(V.x + 1) * 480, (1 - V.y) * 270, V.z]; });
            if (ends.some((p) => p[2] > 1 || p[2] < -1)) continue;
            if (ends.every((p) => p[0] < 0 || p[0] > 960 || p[1] < 0 || p[1] > 540)) continue;
            out.push({ a: ends[0].slice(0, 2).map(Math.round), b: ends[1].slice(0, 2).map(Math.round), cls: l.cls, kind: l.box.kind || 'rock', len: +l.len.toFixed(2), y: +l.y.toFixed(2), dist: +Math.hypot(cx - lx, cy - l.y, cz - lz).toFixed(1) });
          }
          return { cam: [cx, cy, cz].map((v) => +v.toFixed(2)), ledges: out };
        }, [face, d, style]);
        const base = path.join(OUT, world + '-' + seed + '-c' + ci + '-' + d + 'm-' + style);
        const png = await page.screenshot({ path: base + '.png', timeout: 120000 });
        // occlusion: a ledge counts only if nearly all its lip is the nearest thing there (read from the depth the game drew? no:
        // judged from the frame alone it cannot be; the ledges list keeps them all and the measure uses only lips on screen)
        const m = await page.evaluate(async ([b64, ledges]) => {
          const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
          const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
          const x2 = cv.getContext('2d'); x2.drawImage(img, 0, 0);
          const px = x2.getImageData(0, 0, cv.width, cv.height).data, Wd = cv.width, Hd = cv.height;
          const Lum = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= Wd || y >= Hd) return NaN; const i = (y * Wd + x) * 4, f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(px[i]) + 0.7152 * f(px[i + 1]) + 0.0722 * f(px[i + 2]); };
          // near any ledge: a mask
          const near = new Uint8Array(Wd * Hd);
          for (const l of ledges) {
            const n = Math.max(2, Math.ceil(Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1])));
            for (let k = 0; k <= n; k++) { const x = l.a[0] + (l.b[0] - l.a[0]) * k / n, y = l.a[1] + (l.b[1] - l.a[1]) * k / n; for (let dy = -10; dy <= 10; dy++) for (let dx = -10; dx <= 10; dx++) { const X = Math.round(x + dx), Y = Math.round(y + dy); if (X >= 0 && Y >= 0 && X < Wd && Y < Hd) near[Y * Wd + X] = 1; } }
          }
          const steps = [];
          for (const l of ledges) {
            const len = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
            if (len < 6 || l.a[1] < 4 || l.a[1] > Hd - 4) { l.step = null; continue; }
            let best = 0;
            for (let o = 1; o <= 4; o++) {
              let up = 0, dn = 0, n = 0;
              for (let k = 0.15; k <= 0.85; k += 0.05) { const x = l.a[0] + (l.b[0] - l.a[0]) * k, y = l.a[1] + (l.b[1] - l.a[1]) * k, u = Lum(x, y - o), v = Lum(x, y + o); if (u === u && v === v) { up += u; dn += v; n++; } }
              if (n) best = Math.max(best, Math.abs(up - dn) / n);
            }
            l.step = best; steps.push({ step: best, cls: l.cls });
          }
          // the flat face: the box round the ledges on screen (or the middle of the frame), away from any ledge
          let x0 = Wd, y0 = Hd, x1 = 0, y1 = 0;
          for (const l of ledges) for (const p of [l.a, l.b]) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
          x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(Wd - 1, x1); y1 = Math.min(Hd - 1, y1);
          let s = 0, s2 = 0, n = 0;
          for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) { if (near[y * Wd + x]) continue; const v = Lum(x, y); s += v; s2 += v * v; n++; }
          const mean = n ? s / n : 0, sd = n ? Math.sqrt(Math.max(0, s2 / n - mean * mean)) : 0;
          return { steps, sd, mean, nFace: n };
        }, [png.toString('base64'), r.ledges]);
        fs.writeFileSync(base + '.json', JSON.stringify({ cam: r.cam, face, ledges: r.ledges }, null, 0));
        const small = m.steps.filter((s) => s.cls < 2), all = m.steps, avg = (a) => (a.length ? a.reduce((p, q) => p + q.step, 0) / a.length : NaN);
        const row = { cliff: ci, d, style, ledges: r.ledges.length, measured: all.length, small: small.length, stepSmall: avg(small), stepAll: avg(all), sd: m.sd, ratioSmall: avg(small) / m.sd, ratioAll: avg(all) / m.sd };
        rows.push(row);
        console.log(T(), path.basename(base), 'ledges', r.ledges.length, 'measured', all.length, 'small', small.length, 'step(small)', row.stepSmall.toFixed(4), 'step(all)', row.stepAll.toFixed(4), 'face sd', m.sd.toFixed(4), 'ratio small', row.ratioSmall.toFixed(2), 'all', row.ratioAll.toFixed(2));
      }
    }
  }
  fs.writeFileSync(path.join(OUT, world + '-' + seed + '-numbers.json'), JSON.stringify(rows, null, 1));
  // per style: the mean ratio over every frame, by distance
  for (const style of styles) {
    const by = DIST.map((d) => { const r = rows.filter((q) => q.style === style && q.d === d && q.ratioSmall === q.ratioSmall); return d + 'm ' + (r.length ? (r.reduce((a, q) => a + q.ratioSmall, 0) / r.length).toFixed(2) : '-'); });
    console.log('ratio of small holds\' lip step to face sd,', style + ':', by.join('  '));
  }
  await browser.close();
})().catch((e) => { console.error(String(e).slice(0, 800)); process.exit(1); });
