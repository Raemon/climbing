'use strict';
// The Tablelands: same seed, same island; a summit well above the shore; a start you can stand on; tiles that meet
// flush and grow quickly; holds of every class. And the moves: the shore asks for every one of them within a few
// hundred metres of the landing, and each stretch above it asks most of all for its own (counted from the boxes alone,
// by test/tl_census.js).
// usage: node test/t_tablelands.js [seeds]    VERBOSE=1 for every zone's counts
const { census, MOVES, ZONES, grow, PA } = require('./tl_census');
const N = +process.argv[2] || 2, VERBOSE = !!process.env.VERBOSE;
let fails = 0;
const fail = (...a) => { fails++; console.log('  FAIL', ...a); };

// what each stretch leans on (the shore leans on nothing: it asks for everything)
const LEAD = { galleries: ['gap'], aviary: ['wallrun'], foundry: ['vault', 'crouch'], choir: ['kick', 'catch'], glass: ['drop'], crown: ['climb', 'throw', 'shuffle'] };

for (let s = 1; s <= N; s++) {
  const seed = s * 1013;
  let t0 = Date.now();
  const T = new PA.TerrainB(seed), S = T.summit, st = T.start;
  const tInit = Date.now() - t0;
  if (S.y - st.y < 80) fail('seed', s, 'summit only', (S.y - st.y).toFixed(0), 'm above the start');
  if (T.placeAt(st.x, st.y, st.z) !== 'cistern') fail('seed', s, 'start is not on the shore');
  if (T.placeAt(S.x, S.y + 1, S.z) !== 'summit') fail('seed', s, 'summit is not the summit');
  if (Math.abs(T.height(S.x, S.z) - S.y) > 0.5) fail('seed', s, 'the summit stands off its ground');
  if (!T.nearPad(st.x, st.z, 0) || !T.nearPad(S.x, S.z, 0)) fail('seed', s, 'no pad at the start or the summit');
  for (const z of Object.keys(PA.PLACES)) if (z !== 'summit' && !ZONES.includes(z)) fail('unknown zone', z);

  // the same tile twice is the same rock, and a tile meets its neighbours flush
  const tx = Math.floor((st.x + (S.x - st.x) * 0.55) / 16), tz = Math.floor((st.z + (S.z - st.z) * 0.55) / 16);
  t0 = Date.now();
  const a = grow(T, tx, tz);
  const tTile = Date.now() - t0;
  const b = grow(new PA.TerrainB(seed), tx, tz);
  const same = (p, q) => p.length === q.length && p.every((v, i) => v === q[i]);
  if (a.boxes.length !== b.boxes.length || a.boxes.some((x, i) => ['x0', 'y0', 'z0', 'x1', 'y1', 'z1'].some((k) => x[k] !== b.boxes[i][k])) || !same(a.mesh.pos, b.mesh.pos) || !same(a.extras.map((e) => e.y1), b.extras.map((e) => e.y1))) fail('seed', s, 'not deterministic');
  // (the column itself is the lowest box there: a lintel above it is no part of the step)
  const colTop = (t, x, z) => { let y = -1e9, b = 1e9; for (const q of t.boxes) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && q.y0 < b) { b = q.y0; y = q.y1; } return y; };
  // the step from a column down to its neighbour, less what a lintel on the neighbour's side already covers
  const step = (t, x, z, ya, yb) => {
    let h = Math.max(0, ya - yb);
    for (const q of t.boxes) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && q.y0 > yb + 1e-6) h -= Math.max(0, Math.min(ya, q.y1) - Math.max(yb, q.y0));
    return h;
  };
  // how much of a tile's mesh stands on the plane where coordinate ax is e, facing n, between l0 and l1 along it and
  // no higher than ym (m²): the ends of lintels overhead are not the step
  const faceArea = (t, ax, e, n, l0, l1, ym) => {
    const P = t.mesh.pos, Nr = t.mesh.nrm;
    let area = 0;
    for (let v = 0; v < P.length; v += 9) {
      if (Nr[v + ax] !== n || Math.abs(P[v + ax] - e) > 1e-4) continue;
      const o = 2 - ax, m = (P[v + o] + P[v + 3 + o] + P[v + 6 + o]) / 3;
      if (m < l0 || m > l1 || Math.max(P[v + 1], P[v + 4], P[v + 7]) > ym + 1e-4) continue;
      const ux = P[v + 3] - P[v], uy = P[v + 4] - P[v + 1], uz = P[v + 5] - P[v + 2], wx = P[v + 6] - P[v], wy = P[v + 7] - P[v + 1], wz = P[v + 8] - P[v + 2];
      area += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2;
    }
    return area;
  };
  // across a seam, each tile's side faces fill exactly the step down to the other's column: no crack and no overlap
  let seam = 0;
  for (const [dx, dz] of [[1, 0], [0, 1]]) {
    const c = grow(T, tx + dx, tz + dz), ax = dx ? 0 : 2, e = (dx ? tx + 1 : tz + 1) * 16;
    for (let k = 0; k < 32; k++) {
      const along = (dx ? tz : tx) * 16 + k * 0.5, p = dx ? [e - 0.25, along + 0.25] : [along + 0.25, e - 0.25], q = dx ? [e + 0.25, along + 0.25] : [along + 0.25, e + 0.25];
      const ya = Math.max(colTop(a, p[0], p[1]), -3), yb = Math.max(colTop(c, q[0], q[1]), -3);
      const got = faceArea(a, ax, e, 1, along, along + 0.5, ya) / 0.5, back = faceArea(c, ax, e, -1, along, along + 0.5, yb) / 0.5;
      seam = Math.max(seam, Math.abs(got - step(c, q[0], q[1], ya, yb)), Math.abs(back - step(a, p[0], p[1], yb, ya)));
    }
  }
  if (seam > 0.01) fail('seed', s, 'tiles do not meet: a seam is off by', seam.toFixed(2), 'm');
  // the ground between neighbouring treads, off the pieces, is a walk: a quarter or half step, almost everywhere
  let steps = 0, big = 0;
  for (let f = 0.02; f < 0.97; f += 0.004) for (let w = -60; w <= 60; w += 6) {
    const L = Math.hypot(S.x - st.x, S.z - st.z), ux = (S.x - st.x) / L, uz = (S.z - st.z) / L;
    const x = Math.floor(st.x + (S.x - st.x) * f - uz * w), z = Math.floor(st.z + (S.z - st.z) * f + ux * w);
    const h = T.qground(x, z);
    for (const d of [T.qground(x + 1, z) - h, T.qground(x, z + 1) - h]) { steps++; if (Math.abs(d) > 0.5) big++; }
  }
  if (big > steps * 0.01) fail('seed', s, 'the hills step more than half a metre in', big, 'of', steps, 'places');

  // stand at the start; holds of every class around it
  const R = new PA.Region(seed, 'tablelands');
  const here = R.begin(true);
  const pl = new PA.Player(R.world);
  pl.reset(here.spawn);
  const inp = { mx: 0, mz: 0, jump: false, jumpPressed: false, crouch: false, crouchPressed: false, grab: [false, false], grabPressed: [false, false], yaw: here.spawn.yaw, pitch: 0 };
  for (let i = 0; i < 240; i++) pl.tick(1 / 120, inp);
  if (!pl.onGround || pl.mode === 'dead' || Math.abs(pl.pos.y - here.spawn.y) > 0.6) fail('seed', s, 'cannot stand at the start', pl.mode, pl.pos.y.toFixed(2), here.spawn.y.toFixed(2));
  R.update(st.x + (S.x - st.x) * 0.25, st.z + (S.z - st.z) * 0.25, Infinity);
  const cls = [0, 0, 0];
  for (const L of R.world.ledges) cls[L.cls]++;
  const nubs = R.world.boxes.filter((q) => !q.dead && q.kind === 'nub');
  if (cls.some((n) => n < 5)) fail('seed', s, 'too few holds of some class', cls);
  if (nubs.some((q) => !q.thin || Math.min(q.x1 - q.x0, q.z1 - q.z0) > 0.12)) fail('seed', s, 'a nub could be stood on');

  // the moves, stretch by stretch
  t0 = Date.now();
  const C = census(T);
  const tCensus = Date.now() - t0;
  const short = MOVES.filter((m) => C.nearCounts[m] < 1);
  if (short.length) fail('seed', s, 'the shore never asks for', short.join(', '));
  const totA = ZONES.reduce((n, z) => n + C.area[z], 0), tot = {};
  for (const m of MOVES) tot[m] = ZONES.reduce((n, z) => n + C.counts[z][m], 0);
  console.log('seed', s, 'summit', S.y.toFixed(1), 'start', st.y.toFixed(2), '| init ms', tInit, 'tile ms', tTile, 'boxes', a.boxes.length, 'tris', a.mesh.shade.length / 3,
    '| holds tips/half/full', cls.join('/'), 'nubs', nubs.length, '| census of', C.tiles, 'tiles in', tCensus, 'ms');
  console.log('  shore, within 300 m of the landing:', MOVES.map((m) => m + ' ' + C.nearCounts[m]).join('  '));
  // each stretch above the shore leans on its own moves: they stand out most there against what the island as a whole
  // would give a place that size. (Counted against that expectation plus a few, so that one crag where throws are
  // rare does not outweigh a stretch full of what it is for.)
  const K = 3;
  for (const z of ZONES) {
    const ratio = {};
    for (const m of MOVES) ratio[m] = C.area[z] ? C.counts[z][m] / ((tot[m] * C.area[z]) / totA + K) : 0;
    const rank = MOVES.slice().sort((p, q) => ratio[q] - ratio[p]), want = LEAD[z] || [];
    const lacking = want.filter((m) => rank.indexOf(m) >= want.length);
    if (lacking.length) fail('seed', s, z, 'is not led by', lacking.join(', '), '(led by', rank.slice(0, 3).join(', ') + ')');
    const row = MOVES.map((m) => m + ' ' + C.counts[z][m]).join('  ');
    if (VERBOSE || want.length) console.log('  ' + z.padEnd(10), row, '| led by', rank.slice(0, want.length || 3).map((m) => m + ' x' + ratio[m].toFixed(1)).join(', '));
  }
}
console.log('fails', fails);
if (fails) process.exit(1);
