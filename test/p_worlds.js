// The worlds in the real page, with its workers: the title offers only the finished ones; the address starts a run of
// any world and seed, and part of the way up; the worlds page lists them all, and what is called finished there the
// title then offers. (Software rendering: slow.)
'use strict';
const path = require('path');
const { open, ROOT } = require('./browser');
const url = (f) => 'file://' + path.join(ROOT, f);
(async () => {
  let fails = 0;
  const ok = (c, what) => { console.log((c ? 'ok   ' : 'FAIL ') + what); if (!c) fails++; };
  const { browser, page, shot } = await open();
  const game = () => page.waitForFunction(() => window.PA && window.PA.game, null, { timeout: 60000 });
  const offered = () => page.evaluate(() => [...document.querySelectorAll('#worlds button')].map((b) => b.dataset.world));
  const settled = () => page.waitForFunction(() => window.PA.game.region.settled, null, { timeout: 180000 });
  ok((await offered()).join() === 'fells', 'the title offers only the Fells: ' + (await offered()));
  ok(await page.evaluate(() => document.getElementById('all-worlds').getAttribute('href') === 'worlds.html' && window.PA.game.run.world === 'fells'), 'a link to all the worlds, and the Fells behind the title');
  if (process.env.SHOTS) await shot('worlds_title');

  await page.goto(url('index.html') + '?world=haar&seed=3'); await game();
  ok(await page.evaluate(() => { const g = window.PA.game; return g.run.world === 'haar' && g.run.seed === 3 && g.region.kind === 'haar' && g.set.world === 'fells'; }), '?world=haar&seed=3 starts the Haar on seed 3, the chosen world still the Fells');
  await settled();
  ok(await page.evaluate(() => { const g = window.PA.game; return !!(g.region.pool && g.region.pool.live) && !!g.region.tower; }), 'grown by its workers, with its tower');

  await page.goto(url('index.html') + '?world=fells&seed=2&at=0.5'); await game(); await settled();
  await page.evaluate(() => { window.PA.debug.begin(); window.PA.debug.step(30); });
  const at = await page.evaluate(() => {
    const g = window.PA.game, T = g.region.T, rt = T.route(), p = g.player.pos, st = T.start;
    let len = 0, to = 0, near = 1e9;
    for (let i = 0; i + 1 < rt.length; i++) {
      const [ax, az] = rt[i], [bx, bz] = rt[i + 1], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / (L * L || 1))), d = Math.hypot(p.x - ax - dx * t, p.z - az - dz * t);
      if (d < near) { near = d; to = len + t * L; }
      len += L;
    }
    return { frac: to / len, off: near, fromStart: Math.hypot(p.x - st.x, p.z - st.z), y: p.y, ground: g.region.groundAt(p.x, p.z), mode: g.player.mode, state: g.state, seed: g.run.seed };
  });
  ok(Math.abs(at.frac - 0.5) < 0.03 && at.fromStart > 20 && Math.abs(at.y - at.ground) < 1.5 && at.mode !== 'dead' && at.seed === 2, '&at=0.5 stands the climber half way along the way up, on the ground: ' + JSON.stringify(at));
  if (process.env.SHOTS) await shot('worlds_at');
  ok(await page.evaluate(() => { window.PA.game.keep(); return window.localStorage.getItem('onsight/run') === null; }), 'a run asked for by the address is not kept');

  await page.goto(url('worlds.html'));
  const cards = await page.evaluate(() => [...document.querySelectorAll('.world')].map((c) => c.id + ':' + c.querySelector('.tag').textContent));
  const ids = await page.evaluate(() => window.PA ? [] : [...document.querySelectorAll('.orow[id]')].map((r) => r.id.slice(2)));
  ok(cards[0] === 'w-fells:finished' && cards[cards.length - 1] === 'w-haar:retired' && cards.length === ids.length && cards.length >= 2, 'the worlds page lists them all, the Fells first and the Haar last: ' + cards);
  ok(await page.evaluate(() => [...document.querySelectorAll('.orow[id]')].every((r) => { const a = r.querySelector('.nm a'), p = r.querySelector('a.play'); return document.querySelector(a.getAttribute('href')) && /^index\.html\?world=\w+&seed=\d+$/.test(p.getAttribute('href')) && r.querySelectorAll('button[data-set]').length === 2; })), 'each has a row in the overview: a link to its card, Play, and the switch');
  ok(await page.evaluate(() => [...document.querySelectorAll('#w-haar a[data-at]')].map((a) => a.getAttribute('href')).join() === 'index.html?world=haar&seed=1&at=0.25,index.html?world=haar&seed=1&at=0.5,index.html?world=haar&seed=1&at=0.75'), 'and links to start a quarter, half and three quarters of the way up');
  ok(await page.evaluate(() => [...document.querySelectorAll('#w-haar a.pill')].map((a) => a.getAttribute('href')).slice(0, 3).join() === 'index.html?world=haar&seed=1,index.html?world=haar&seed=2,index.html?world=haar&seed=3'), 'with links to play seeds 1, 2 and 3');
  if (process.env.SHOTS) await page.screenshot({ path: path.join(ROOT, 'test', 'out', 'worlds_page.png'), fullPage: true });
  await page.click('#o-haar button[data-set="finished"]');
  await page.click('#w-haar button[data-rate="4"]');
  const kept = await page.evaluate(() => JSON.parse(window.localStorage.getItem('onsight/worlds')));
  ok(kept.haar && kept.haar.status === 'finished' && kept.haar.rating === 4 && kept.haar.t, 'finished and 4 are kept: ' + JSON.stringify(kept));
  ok(await page.evaluate(() => { const j = JSON.parse(document.getElementById('json').value); return j.worlds.some((w) => w.id === 'haar' && w.status === 'finished' && w.was === 'retired') && decodeURIComponent(document.getElementById('issue').href).includes('"rating": 4'); }), 'and are in what is copied, and in the issue');

  await page.goto(url('index.html')); await game();
  ok((await offered()).sort().join() === 'fells,haar', 'the title now offers the Haar too: ' + (await offered()));
  await page.click('#worlds button[data-world="haar"]');
  ok(await page.evaluate(() => window.PA.game.run.world === 'haar' && window.PA.game.set.world === 'haar'), 'and choosing it starts it');
  if (process.env.SHOTS) await shot('worlds_title2');
  await browser.close();
  console.log(fails ? fails + ' failed' : 'worlds in the page: ok');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
