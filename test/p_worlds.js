// The worlds in the real page, with its workers: the title labels draft runs; the address starts a run of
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
  const settled = () => page.waitForFunction(() => window.PA.game.region.settled, null, { timeout: 180000 });
  ok(await page.evaluate(() => document.getElementById('worlds').textContent === 'The Fells'), 'the Fells are selected');
  await page.click('#next-player');
  // (the climber on the title is made once the title has been drawn)
  await page.waitForFunction(() => PA.game.selection, null, { timeout: 60000 });
  ok(await page.evaluate(() => PA.game.set.climber === 'rook' && PA.game.selection.portrait.models.id === 'rook'), 'live climber selection');
  await page.click('#next-world');
  ok(await page.evaluate(() => PA.game.asked && document.getElementById('world-label').textContent.includes('draft')), 'draft preview labelled');
  await page.click('#prev-world');
  ok(await page.evaluate(() => document.getElementById('all-worlds').getAttribute('href') === 'worlds.html' && window.PA.game.run.world === 'fells'), 'a link to all the worlds, and the Fells behind the title');
  if (process.env.SHOTS) await shot('worlds_title');

  // (a run kept from another day, as the page would have left it)
  const KEPT = await page.evaluate(() => { const r = JSON.stringify({ seed: 5, world: 'fells', gen: window.PA.Worlds.get('fells').gen, n: 1, path: [], t: 0, alt: 0, yaw: 0, pitch: 0, player: { pos: { x: 0, y: 0, z: 0 } } }); window.localStorage.setItem('onsight/run', r); return r; });
  await page.goto(url('index.html') + '?world=haar&seed=3'); await game();
  ok(await page.evaluate(() => { const g = window.PA.game; return g.run.world === 'haar' && g.run.seed === 3 && g.region.kind === 'haar' && g.set.world === 'fells'; }), '?world=haar&seed=3 starts the Haar on seed 3, the chosen world still the Fells');
  await settled();
  ok(await page.evaluate(() => { const g = window.PA.game; return !!(g.region.pool && g.region.pool.live) && !!g.region.tower; }), 'grown by its workers, with its tower');

  ok(await page.evaluate(() => document.getElementById('runs').hidden && document.getElementById('world-label').textContent.includes('retired')), 'no kept run is offered there, and the retired world is marked');
  await page.click('#next-world');
  ok(await page.evaluate((kept) => { const g = window.PA.game; return g.run.world === 'fells' && !g.asked && !document.getElementById('runs').hidden && window.localStorage.getItem('onsight/run') === kept && document.getElementById('worlds').textContent === 'The Fells'; }, KEPT), 'choosing the Fells there leaves the address\'s run, and offers the kept run again');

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
  ok(await page.evaluate((kept) => { window.PA.game.keep(); return window.localStorage.getItem('onsight/run') === kept; }, KEPT), 'a run asked for by the address is not kept, and the kept run is as it was');

  await page.goto(url('worlds.html'));
  const cards = await page.evaluate(() => [...document.querySelectorAll('.world')].map((c) => c.id + ':' + c.querySelector('.tag').textContent));
  const ids = await page.evaluate(() => window.PA ? [] : [...document.querySelectorAll('.orow[id]')].map((r) => r.id.slice(2)));
  ok(cards[0] === 'w-fells:finished' && cards[cards.length - 1] === 'w-haar:retired' && cards.length === ids.length && cards.length >= 2, 'the worlds page lists them all, the Fells first and the Haar last: ' + cards);
  ok(await page.evaluate(() => [...document.querySelectorAll('.orow[id]')].every((r) => { const a = r.querySelector('.nm a'), p = r.querySelector('a.play'); return document.querySelector(a.getAttribute('href')) && /^index\.html\?world=\w+&seed=\d+$/.test(p.getAttribute('href')) && r.querySelectorAll('button[data-set]').length === 2; })), 'each has a row in the overview: a link to its card, Play, and the switch');
  ok(await page.evaluate(() => [...document.querySelectorAll('#w-haar a[data-at]')].map((a) => a.getAttribute('href')).join() === 'index.html?world=haar&seed=1&at=0.25,index.html?world=haar&seed=1&at=0.5,index.html?world=haar&seed=1&at=0.75'), 'and links to start a quarter, half and three quarters of the way up');
  ok(await page.evaluate(() => [...document.querySelectorAll('#w-haar a.pill')].map((a) => a.getAttribute('href')).slice(0, 3).join() === 'index.html?world=haar&seed=1,index.html?world=haar&seed=2,index.html?world=haar&seed=3'), 'with links to play seeds 1, 2 and 3');
  if (process.env.SHOTS) await page.screenshot({ path: path.join(ROOT, 'test', 'out', 'worlds_page.png'), fullPage: true });
  await page.click('#o-haar button[data-set="finished"]');
  await page.click('#o-haar button[data-set="finished"]');
  ok(await page.evaluate(() => document.querySelector('#o-haar .tag').textContent === 'retired' && window.localStorage.getItem('onsight/worlds') === '{}'), 'the lit button pressed again puts a world back as its record has it');
  await page.click('#o-haar button[data-set="finished"]');
  // (a world that is gone, once called finished and chosen: the game must come to the usual one; and no kept run)
  await page.evaluate(() => { const v = JSON.parse(window.localStorage.getItem('onsight/worlds')); v.gone = { status: 'finished' }; window.localStorage.setItem('onsight/worlds', JSON.stringify(v)); window.localStorage.setItem('onsight/1', JSON.stringify({ set: { world: 'gone' } })); window.localStorage.removeItem('onsight/run'); });
  await page.goto(url('worlds.html'));
  await page.click('#w-haar button[data-rate="4"]');
  const kept = await page.evaluate(() => JSON.parse(window.localStorage.getItem('onsight/worlds')));
  ok(kept.haar && kept.haar.status === 'finished' && kept.haar.rating === 4 && kept.haar.t, 'finished and 4 are kept: ' + JSON.stringify(kept));
  ok(await page.evaluate(() => { const j = JSON.parse(document.getElementById('json').value); return j.worlds.some((w) => w.id === 'haar' && w.status === 'finished' && w.was === 'retired') && decodeURIComponent(document.getElementById('issue').href).includes('"rating":4'); }), 'and are in what is copied, and in the issue');

  await page.goto(url('index.html')); await game();
  ok(await page.evaluate(() => window.PA.game.set.world === 'fells' && window.PA.game.run.world === 'fells'), 'a chosen world that is gone comes to the Fells');
  await page.click('#next-world');
  ok(await page.evaluate(() => document.getElementById('world-label').textContent === 'World'), 'the promoted Haar is a finished world');
  ok(await page.evaluate(() => window.PA.game.run.world === 'haar' && window.PA.game.set.world === 'haar'), 'and choosing it starts it');
  if (process.env.SHOTS) await shot('worlds_title2');
  await browser.close();
  console.log(fails ? fails + ' failed' : 'worlds in the page: ok');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
