'use strict';
// A click never lets go of the last hand holding on unless letting go leaves the body standing. On the Fells' stepped
// rock the feet often read 'ground' (a top within their reach) while the body hangs beside it, not over it: there a
// click on the only holding hand let go and dropped the climber metres (found 2026-12-20: 199 of 330 such spots on the
// opening seed's climbs). Each spot below dropped the body 1 to 3 m before. (The spots are on the Fells as they were,
// fells_before, whose rock stays as it was: the Fells themselves have since changed under (265, 50).)
const G = require('../tools/survey/gen');
const PA = G.load();
const D = require('./drive'), { run } = require('./harness');
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got ' + JSON.stringify(got))); if (!ok) fails++; };

const T = G.make('fells_before', 1013), tiles = new G.Tiles(T), W = new PA.World();
for (const t of tiles.rect(255, 40, 275, 60)) {
  for (const s of t.boxes) W.add(s.x0, s.y0, s.z0, s.x1, s.y1, s.z1, { noLedge: s.noLedge, slab: s.slab });
  for (const e of t.extras || []) W.add(e.x0, e.y0, e.z0, e.x1, e.y1, e.z1, { kind: e.kind, thin: !!e.thin, sides: e.sides });
}
W.buildLedges();
let tried = 0, dropped = 0;
const seen = new Set();
for (const L of W.ledgesNear(265, 50, 10, [], 10, 30)) {
  if (seen.has(L) || L.hi - L.lo < 0.5) continue;
  seen.add(L);
  const t = (L.lo + L.hi) / 2, x = L.alongZ ? L.e : t, z = L.alongZ ? t : L.e;
  const pl = D.hang(W, x, L.y, z, L.nx, L.nz);
  if (!pl) continue;
  run(pl, 0.5, (tt, w) => { w.grab = [tt < 0.03, false]; });
  if (!(pl.mode === 'hang' && pl.hands[1].state === 'grip' && pl.hands[0].state === 'free' && pl.feet === 'ground')) continue;
  tried++;
  const y0 = pl.pos.y;
  run(pl, 2, (tt, w) => { w.grab = [false, tt < 0.03]; });
  if (y0 - pl.pos.y > 1) { dropped++; console.log('  dropped', (y0 - pl.pos.y).toFixed(2), 'm, hanging at', [x, L.y, z].map((v) => v.toFixed(2)).join(', ')); }
}
check('feet on a top they reach: a click on the last hand never drops the body (' + tried + ' spots)', tried >= 10 && dropped === 0, { tried, dropped });
console.log('fails', fails);
process.exit(fails ? 1 : 0);
