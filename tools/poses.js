// poses.js — the climber's poses and motions on the wall, drawn to look at. A page of its own (three.js, the sim, the
// body, the arms and the kits; no world is grown, so it opens in seconds) is run in headless Chromium, and each
// situation in tools/poses_stage.js (hanging, a heave, a wide reach, a traverse, a move up, a mantle, stepping onto the
// wall, a caught jump, a wall-run) is drawn from round the body: a row of views of a moment, or a strip of frames of a
// motion. Pictures go to test/out/poses/<shot>_<climber>.png. Look at them.
//   node tools/poses.js                      every situation, every climber
//   node tools/poses.js hang heave           only these situations
//   CLIMBERS=classic node tools/poses.js     only these climbers (comma-separated)
//   OUT=before node tools/poses.js           into test/out/poses/before/
// About 5 s to open the page, then a second or two a situation for each climber.
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'test', 'out', 'poses', process.env.OUT || '');
fs.mkdirSync(OUT, { recursive: true });
const src = (f) => fs.readFileSync(path.join(ROOT, 'src', f + '.js'), 'utf8');
const mods = ['core', 'world', 'player', 'joints', 'hands', 'body', 'climberPaint', 'ledge', 'climberHead', 'emberHead', 'emberKit', 'climbers', 'feel'];
const js = mods.map(src).join('\n;\n') + '\n;\n' + fs.readFileSync(path.join(__dirname, 'poses_stage.js'), 'utf8');
const page_ = path.join(OUT, '.stage.html');
fs.writeFileSync(page_, '<!doctype html><html><body style="margin:0"><script src="' + path.join(ROOT, 'vendor', 'three.min.js') + '"></script><script>' + js.replace(/<\/script/g, '<\\/script') + '</script></body></html>');

(async () => {
  const t0 = Date.now();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')));
  page.on('console', (m) => { const t = m.text(); if (/deprecated|GPU stall/.test(t)) return; if (m.type() === 'error' || m.type() === 'warning' || m.type() === 'log') console.log((m.type() === 'log' ? '  ' : '[page ' + m.type() + '] ') + t.slice(0, 400)); });
  await page.goto('file://' + page_);
  await page.waitForFunction(() => window.POSES, null, { timeout: 30000 });
  const all = await page.evaluate(() => window.POSES.names);
  const want = process.argv.slice(2).length ? process.argv.slice(2) : all;
  const climbers = (process.env.CLIMBERS || 'classic,ember,rook').split(',');
  console.log('page open in', ((Date.now() - t0) / 1000).toFixed(1), 's');
  // FILM=1: the named motions (walk, jog, all) as film, to <name>_<climber>.mp4
  if (process.env.FILM) {
    for (const n of process.argv.slice(2)) for (const c of climbers) {
      const dir = path.join(OUT, '.film'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
      const fr = await page.evaluate(([n, c]) => window.POSES.film(n, c), [n, c]);
      fr.forEach((u, i) => fs.writeFileSync(path.join(dir, String(i).padStart(4, '0') + '.jpg'), Buffer.from(u.split(',')[1], 'base64')));
      require('child_process').execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', path.join(dir, '%04d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', path.join(OUT, n + '_' + c + '.mp4')]);
      console.log(path.join(OUT, n + '_' + c + '.mp4'), fr.length, 'frames');
    }
    await browser.close(); return;
  }
  for (const n of want) for (const c of climbers) {
    const t1 = Date.now();
    let shots;
    try { shots = await page.evaluate(([n, c]) => window.POSES.run(n, c), [n, c]); } catch (e) { console.log(n, c, 'FAILED', String(e).split('\n')[0]); continue; }
    for (const s of shots) fs.writeFileSync(path.join(OUT, s.name + '.png'), Buffer.from(s.url.split(',')[1], 'base64'));
    console.log(n, c, shots.map((s) => s.name).join(' '), ((Date.now() - t1) / 1000).toFixed(1) + 's');
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
