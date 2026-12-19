'use strict';
// The voxel mountain: same seed, same rock; a summit well above the shore; a start you can stand on; holds of every
// class growing out of the rock by themselves; tiles that meet flush. The Region is the saved tiles of seed 1013
// (test/fixtures); more seeds grow the island as it is now.
const path = require('path');
for (const f of ['core', 'noise', 'world', 'player', 'places', 'ruins', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA;
const fixtures = require('./fixtures/make');
const N = +process.argv[2] || 1;
let fails = 0;
const fail = (...a) => { fails++; console.log('  FAIL', ...a); };
const grow = (T, tx, tz) => { const it = T.tile(tx, tz); let r; while (!(r = it.next()).done); return r.value; };

for (let s = 1; s <= N; s++) {
  const seed = s * 1013;
  let t0 = Date.now();
  const T = new PA.Terrain(seed), S = T.summit, st = T.start;
  const tInit = Date.now() - t0;
  if (S.y - st.y < 120) fail('seed', s, 'summit only', (S.y - st.y).toFixed(0), 'm above the start');
  if (T.placeAt(st.x, st.y, st.z) !== 'cistern') fail('seed', s, 'start is not in the gorge');
  if (T.placeAt(S.x, S.y + 1, S.z) !== 'summit') fail('seed', s, 'summit is not the summit');

  // the same tile twice is the same rock
  const tx = Math.floor((st.x + S.x) / 2 / 16), tz = Math.floor((st.z + S.z) / 2 / 16);
  t0 = Date.now();
  const a = grow(T, tx, tz);
  const tTile = Date.now() - t0;
  const b = grow(new PA.Terrain(seed), tx, tz);
  if (a.boxes.length !== b.boxes.length || a.mesh.pos.length !== b.mesh.pos.length || a.boxes.some((x, i) => x.y1 !== b.boxes[i].y1 || x.x0 !== b.boxes[i].x0)) fail('seed', s, 'not deterministic');

  // neighbouring tiles agree where they meet: a column on either side of the seam sees the same rock
  const c = grow(T, tx + 1, tz);
  const colTop = (t, x, z) => { let y = -1e9; for (const q of t.boxes) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) y = Math.max(y, q.y1); return y; };
  let seamDiff = 0;
  for (let k = 0; k < 32; k++) {
    const z = tz * 16 + 0.25 + k * 0.5, xe = (tx + 1) * 16;
    seamDiff = Math.max(seamDiff, Math.abs(colTop(a, xe - 0.25, z) - colTop(c, xe + 0.25, z)));
  }
  // (risers and crevasses make big steps anywhere: the seam may not be worse than the steepest step inside a tile)
  let inner = 0;
  for (let k = 0; k < 32; k++) for (let i = 1; i < 32; i++) {
    const z = tz * 16 + 0.25 + k * 0.5, x = tx * 16 + i * 0.5;
    for (const t of [a, c]) { const x2 = t === c ? x + 16 : x; inner = Math.max(inner, Math.abs(colTop(t, x2 - 0.25, z) - colTop(t, x2 + 0.25, z))); }
  }
  if (seamDiff > Math.max(12, inner + 0.5)) fail('seed', s, 'seam step of', seamDiff, 'm, steepest inside', inner);

  // stand at the start; holds of every kind somewhere on the way up
  const R = s === 1 ? fixtures.region('gen') : new PA.Region(seed, 'haar');
  const here = R.begin(true);
  const pl = new PA.Player(R.world);
  pl.reset(here.spawn);
  const inp = { mx: 0, mz: 0, jump: false, jumpPressed: false, crouch: false, crouchPressed: false, grab: [false, false], grabPressed: [false, false], yaw: here.spawn.yaw, pitch: 0 };
  for (let i = 0; i < 240; i++) pl.tick(1 / 120, inp);
  if (!pl.onGround || pl.mode === 'dead' || Math.abs(pl.pos.y - here.spawn.y) > 0.6) fail('seed', s, 'cannot stand at the start', pl.mode, pl.pos.y.toFixed(2), here.spawn.y.toFixed(2));
  // (the start is out at sea: the holds are counted on the hills between the shore and the summit)
  { const T2 = R.T, S2 = T2.summit, o = T2.shore || T2.start; for (const f of [0.35, 0.55]) R.update(o.x + (S2.x - o.x) * f, o.z + (S2.z - o.z) * f, Infinity, 24); }
  const cls = [0, 0, 0];
  for (const L of R.world.ledges) cls[L.cls]++;
  if (cls.some((n) => n < 50)) fail('seed', s, 'too few holds of some class', cls);
  // nubs stand out of the faces: every one a hold, none deep enough to stand on, and none in a body's way
  const nubs = R.world.boxes.filter((b) => !b.dead && b.kind === 'nub');
  const nubCls = [0, 0, 0];
  for (const b of nubs) for (const L of b.ledges || []) nubCls[L.cls]++;
  // (fewer on the Haar, where so many risers are slab and its steps are the holds)
  if (nubs.length < 30 || nubCls.some((n) => n < 15)) fail('seed', s, 'too few nubs', nubs.length, nubCls);
  if (nubs.some((b) => !b.thin || Math.min(b.x1 - b.x0, b.z1 - b.z0) > 0.12)) fail('seed', s, 'a nub could be stood on');
  console.log('seed', s, 'summit', S.y.toFixed(0), 'start', st.y.toFixed(1), '| init ms', tInit, 'tile ms', tTile, 'boxes', a.boxes.length, 'tris', a.mesh.shade.length / 3,
    '| loaded', R.tiles.size, 'tiles, holds tips/half/full', cls.join('/'), 'nubs', nubs.length, 'seam', seamDiff.toFixed(2));
}
console.log('fails', fails);
if (fails) process.exit(1);
