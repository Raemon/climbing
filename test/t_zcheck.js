'use strict';
// The zone verifier (src/zcheck.js), on frames built from the move templates (src/prims.js):
//   graph:     where a body stands (a patch: a step is a walk, a slab is not a floor, a low roof is a crawl), what it
//              holds and where it swims;
//   Z1-Z11:    each check passing on a frame built to pass it, and failing on one built to break it;
//   mutation:  what a careless dresser might do, each caught: a cube planted beside a ladder of holds (a way round the
//              climb), a box flush against a lip (the hold gone), a bar built solid (walked along), a box of the way
//              decayed (the way broken);
//   shoals:    today's harbour shoals, pier head to quay, connected by the inner moves alone (no swimming).
// usage: node test/t_zcheck.js [seeds]   VERBOSE=1 for every report
const path = require('path');
const { PA } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'courses', 'harbour', 'terrain', 'terrain_c', 'terrain_d', 'prims', 'zcheck']) require(path.join(__dirname, '..', 'src', f + '.js'));
const P = PA.Prims, Z = PA.ZCheck;
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : [1013, 2026];
const VERBOSE = !!process.env.VERBOSE;
let fails = 0;
const t0 = Date.now();
const check = (name, ok, got) => { if (!ok) fails++; if (!ok || VERBOSE) console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || got === undefined ? '' : '  got ' + JSON.stringify(got))); };
const F = P.frame([0, 0], [1, 0]);
const line = (steps, opts) => P.chain(F, steps.map(([verb, p]) => ({ verb, p })), opts);
// a report's failures from one check
const zf = (r, z) => r.failures.filter((f) => f.startsWith(z + ' '));
const run = (inst, only) => Z.check(inst, { only });
const box = (a, role) => ({ a, kind: 'solid', role: role || 'top' });

// ------------------------------------------------------------ the graph
{
  const inst = { boxes: [box([-4, -3, -2, 0, 2, 2]), box([0, -3, -2, 4, 2.5, 2]), box([4, -3, -2, 6, 2, 2], 'slab'), box([6, -3, -2, 10, 2, 2]), box([7.5, 3.1, -2, 10, 6, 2])], water: 0, ports: { in: [-2, 2, 0], outs: [[8, 2, 0]] } };
  inst.boxes[2].slab = [1, 0];
  const G = new Z.Graph(Z.world(inst), inst), at = (x, y) => G.patches[G.at([x, y, 0])];
  check('a step up of half a metre is one patch with the top below it', at(-2, 2) === at(2, 2.5));
  check('a slab is no floor', !G.cells.some((c) => c.x > 4 && c.x < 6));
  check('under a roof 1.1 m up, a crouched patch, and a crawl into it', at(9, 2) && at(9, 2).low && G.edges.some((e) => e.kind === 'crawl' && e.b === at(9, 2).id), at(9, 2) && [at(9, 2).low, at(9, 2).cells.length]);
  check('holds along every lip', G.holds.length > 20 && G.holds.every((h) => h.L), G.holds.length);
  const W = Z.world({ boxes: [box([-4, -3, -2, 0, 2, 2]), box([0, -3, -2, 1, 7, 2])], water: 0 });
  const G2 = new Z.Graph(W, { boxes: [box([-4, -3, -2, 0, 2, 2]), box([0, -3, -2, 1, 7, 2])] });
  check('a body stands against a wall (off the middle of the last column)', G2.cells.some((c) => c.x > -0.3 && c.x < 0 && c.y === 2));
}

// ------------------------------------------------------------ Z1 connected, Z2 forced, Z3 no crux bypass
{
  const base = () => line([['H', { gap: 2.2, rise: 0, len: 5 }], ['LJ', { gap: 3.3, rise: 0, len: 6 }], ['C', { h: 2.4, len: 5 }], ['WR', { gap: 7, side: 1, off: 0.7, len: 6 }]], { y: 3 });
  const a = base();
  a.tags = ['H', 'LJ', 'C', 'WR'];
  const r = run(a, ['Z1', 'Z2']);
  check('Z1 Z2: a line of H, LJ, C and WR goes through, each forced', r.ok && r.tags.length === 4, r.failures);
  const b = line([['H', { gap: 2.2, rise: 0 }], ['LJ', { gap: 5.5, rise: 0 }]], { y: 3 });
  check('Z1: a gap of 5.5 m with nothing to run along does not go', zf(run(b, ['Z1']), 'Z1').length === 1);
  const c = base();
  c.tags = ['K'];
  check('Z2: a K that is not there is not forced', zf(run(c, ['Z2']), 'Z2').length === 1);
  // a crux, and a way round it: a top beside the gap, a hop from the take-off and a hop to the landing
  const d = line([['LJ', { gap: 3.3, rise: 0, len: 6 }]], { y: 3 });
  d.crux = [P.crux(d, 1)];
  check('Z3: a long jump crux with no way round it', run(d, ['Z3']).ok, run(d, ['Z3']).failures);
  d.boxes.push(box([0.5, -3, 2.6, 2.8, 3, 4]));
  check('Z3: a top beside the gap is a way round the crux', zf(run(d, ['Z3']), 'Z3').length === 1);
}

// ------------------------------------------------------------ Z4 lethality
{
  // no sea: a gap over nothing kills; the crux is the only lethal edge, its misses all lethal, seen and committed to
  const mk = (steps) => { const i = line(steps, { y: 3, len: 6 }); i.water = null; return i; };
  const a = mk([['H', { gap: 1.6, rise: 0, len: 6 }], ['LJ', { gap: 3.3, rise: 0, len: 6 }]]);
  a.crux = [P.crux(a, 2)]; a.lethal = 2;
  const ra = run(a, ['Z4']);
  check('Z4: two lethal gaps where one is the crux: the other is a lethal edge that is not the crux', zf(ra, 'Z4').some((f) => /not the crux/.test(f)), ra.failures);
  const b = mk([['LJ', { gap: 3.3, rise: 0, len: 6 }]]);
  b.crux = [P.crux(b, 1)]; b.lethal = 1;
  const rb = run(b, ['Z4']);
  check('Z4: one lethal crux, all its misses lethal, its fall in sight, a patch to commit from', rb.ok && rb.lethal.length >= 1, rb.failures);
  b.lethal = 2;
  check('Z4: the count of lethal edges on a way through is checked', zf(run(b, ['Z4']), 'Z4').some((f) => /lethal edges on a way/.test(f)));
  // a floor 3 m under half the gap: some misses caught, some not
  const c = mk([['LJ', { gap: 3.3, rise: 0, len: 6 }]]);
  c.crux = [P.crux(c, 1)]; c.lethal = 1;
  c.boxes.push(box([1.4, -3, -3, 3.3, 0, 3]));
  check('Z4: a lethal edge with a floor under part of it is not all lethal', zf(run(c, ['Z4']), 'Z4').some((f) => /not all lethal/.test(f)), run(c, ['Z4']).failures);
  // a narrow take-off: nowhere to stand and commit
  const d = { boxes: [box([-6, -3, -2, -1, 3, 2]), box([-1, -3, -0.5, 0, 3, 0.5]), box([3.3, -3, -1, 9, 3, 1])], water: null, ports: { in: [-3, 3, 0], outs: [[6, 3, 0]] }, lethal: 1 };
  d.crux = [{ verb: 'LJ', from: [-0.5, 3, 0], to: [5, 3, 0], holds: [] }];
  check('Z4: no 2 x 2 patch to commit from before the crux', zf(run(d, ['Z4']), 'Z4').some((f) => /commit/.test(f)), run(d, ['Z4']).failures);
}

// ------------------------------------------------------------ Z5 catches and soft-locks
{
  // a gap with a floor 3 m under it, and a stair back up to the take-off: a caught miss
  const a = line([['LJ', { gap: 3.3, rise: 0, len: 6 }]], { y: 3 });
  a.water = null;
  a.boxes.push(box([0, -3, -3, 3.3, 0, 3]), box([-2, -3, 2, -1.5, 0.5, 3]), box([-1.5, -3, 2, -1, 1, 3]), box([-1, -3, 2, -0.5, 1.5, 3]), box([-0.5, -3, 2, 0, 2, 3]), box([0, -3, 2, 0.5, 2.5, 3]));
  check('Z5: a miss caught on a floor with a stair back to the take-off', run(a, ['Z5']).ok, run(a, ['Z5']).failures);
  // the same floor walled in: a pit with no way out
  const b = line([['LJ', { gap: 3.3, rise: 0, len: 6 }]], { y: 3 });
  b.water = null;
  b.boxes.push(box([0, -3, -3, 3.3, -1.5, 3]));
  check('Z5: a pit with no way out of it is a soft-lock', zf(run(b, ['Z5']), 'Z5').length >= 1, run(b, ['Z5']).failures);
}

// ------------------------------------------------------------ Z6 rests and pace
{
  const a = line([['H', { gap: 2, rise: 0, len: 4 }], ['H', { gap: 2, rise: 0, len: 6, w: 5 }], ['H', { gap: 2, rise: 0, len: 4 }]], { y: 3, len: 3, w: 2 });
  a.spec = { time: [5, 40] };
  check('Z6: a 4 x 4 rest a third to two thirds of the way, and the time in its band', run(a, ['Z6']).ok, [run(a, ['Z6']).failures, run(a, ['Z6']).time]);
  const b = line([['H', { gap: 2, rise: 0, len: 4 }], ['H', { gap: 2, rise: 0, len: 3 }], ['H', { gap: 2, rise: 0, len: 4 }]], { y: 3, len: 3, w: 2 });
  b.spec = { time: [60, 90] };
  const rb = run(b, ['Z6']);
  check('Z6: no rest, and too quick for its band', zf(rb, 'Z6').length === 2, rb.failures);
}

// ------------------------------------------------------------ Z7 water
{
  // a hop over the sea with a ladder out a few strokes ahead, and with none
  // (a ladder up the side of a top beside the gap, facing it)
  const ahead = (s) => { const i = line([['H', { gap: 2.4, rise: 0, len: 5 }]], { y: 3 }), x = P.T.exitLadder({ top: 3 }, P.frame(F.at(s, 2.5), [0, -1]), { y: 3 }); i.boxes.push(...x.boxes); i.exits = x.exits.map((e) => Object.assign({ mark: 'fender' }, e)); return i; };
  const a = ahead(1.2);
  check('Z7: a hop over the sea with a ladder out in front, close', run(a, ['Z7']).ok, run(a, ['Z7']).failures);
  const b = line([['H', { gap: 2.4, rise: 0, len: 5 }]], { y: 3 });
  check('Z7: no way out of the sea under a hop', zf(run(b, ['Z7']), 'Z7').some((f) => /no way out/.test(f)), run(b, ['Z7']).failures);
  const c = ahead(1.2);
  c.exits[0].mark = null;
  check('Z7: an exit with nothing to see it by', zf(run(c, ['Z7']), 'Z7').some((f) => /nothing to see/.test(f)));
  const d = line([['H', { gap: 2.4, rise: -1.5, len: 5 }]], { y: 1.75 });
  check('Z7: a floor of the way under the sea', zf(run(d, ['Z7']), 'Z7').some((f) => /under the sea/.test(f)), run(d, ['Z7']).failures);
  const f = line([['H', { gap: 2.4, rise: 0, len: 5 }]], { y: 6 });
  f.boxes.push(box([0, -3, -3, 2.4, -1.5, 3]), ...P.T.exitLadder({ top: 6 }, P.frame(F.at(1.2, 2.5), [0, -1]), { y: 6 }).boxes);
  check('Z7: shallow water under a fall of over 3.6 m', zf(run(f, ['Z7']), 'Z7').some((x) => /shallow/.test(x)), run(f, ['Z7']).failures);
}

// ------------------------------------------------------------ Z8 readability, Z9 teach
{
  const a = line([['LJ', { gap: 3.3, rise: 0, len: 6 }]], { y: 3 });
  a.crux = [P.crux(a, 1)];
  check('Z8: the crux seen from the way in', run(a, ['Z8']).ok, run(a, ['Z8']).failures);
  a.boxes.push(box([-2.5, 3, -2, -2, 6, 2]), box([-2.5, 3, -2.5, 0, 6, -2]), box([-2.5, 3, 2, 0, 6, 2.5]));
  check('Z8: a crux behind a wall from the way in is not seen', zf(run(a, ['Z8']), 'Z8').some((f) => /cannot be seen/.test(f)), run(a, ['Z8']).failures);
  const b = line([['H', { gap: 2, rise: 0, len: 5 }]], { y: 3 });
  b.boxes.push(box([2, -3, 5.3, 6, 3, 7]));
  check('Z8: a gap just past a long jump reads as a move and is not one', zf(run(b, ['Z8']), 'Z8').some((f) => /looks like a move/.test(f)), run(b, ['Z8']).failures);
  const c = line([['WR', { gap: 7, side: 1, off: 0.7, len: 6 }]], { y: 3 });
  c.crux = [P.crux(c, 1)];
  check('Z9: a wall-run crux with no wall-run before it is not taught', zf(run(c, ['Z9']), 'Z9').length === 1, run(c, ['Z9']).failures);
  const d = line([['WR', { gap: 5.2, side: -1, off: 0.7, len: 7 }], ['WR', { gap: 7, side: 1, off: 0.7, len: 6 }]], { y: 3 });
  d.crux = [P.crux(d, 2)];
  check('Z9: a wall-run taught before the crux', run(d, ['Z9']).ok, run(d, ['Z9']).failures);
}

// ------------------------------------------------------------ Z10 budgets, Z11 landmark
{
  const a = line([['H', { gap: 2, rise: 0 }]], { y: 3 });
  check('Z10: within budget', run(a, ['Z10']).ok);
  for (let k = 0; k < 9001; k++) a.boxes.push(box([20 + (k % 100), -3, 20 + Math.floor(k / 100), 20.5 + (k % 100), -2.5, 20.5 + Math.floor(k / 100)]));
  check('Z10: over 9000 boxes', zf(Z.check(a, { only: ['Z10'] }), 'Z10').length === 1);
  const b = line([['H', { gap: 2, rise: 0 }]], { y: 3 });
  b.anchor = { boxes: [[1, 0, 4, 3, 9, 6]], solids: [[1, 0, 4, 3, 9.4, 6]] };
  check('Z11: the anchor where its solids are', run(b, ['Z11']).ok, run(b, ['Z11']).failures);
  b.anchor = { boxes: [[1, 0, 4, 3, 9, 6]], solids: [[1, 0, 4, 3, 12, 6]] };
  check('Z11: an anchor a metre short of its solids', zf(run(b, ['Z11']), 'Z11').length >= 1);
  b.anchor = { boxes: [[14, 0, 4, 18, 9, 6]], solids: [[14, 0, 4, 18, 9, 6]] };
  check('Z11: a solid across a tile seam', zf(run(b, ['Z11']), 'Z11').some((f) => /seam/.test(f)));
}

// ------------------------------------------------------------ mutation: a careless dresser
{
  // a face climb of 4.6 m (more than a kick reaches) on a ladder of holds; a cube planted 1.2 m beside the ladder,
  // against the face: stood on, the top is a catch away
  const a = line([['F', { h: 4.6, cls: 2, len: 4 }]], { y: 3 });
  a.tags = ['F'];
  check('mutation: the face climb as built is forced', run(a, ['Z1', 'Z2']).ok, run(a, ['Z1', 'Z2']).failures);
  const cube = line([['F', { h: 4.6, cls: 2, len: 4 }]], { y: 3 });
  cube.tags = ['F'];
  cube.boxes.push(box([-0.5, 3, 1.35, 0, 4.5, 1.85], 'prop'));
  check('mutation: a cube beside the ladder of holds is a way round the climb', zf(run(cube, ['Z2']), 'Z2').length === 1, run(cube, ['Z2']).failures);
  // a box flush on the face over the lip: the lip is no hold, and there is no way over the top
  const flush = line([['F', { h: 4.6, cls: 2, len: 4 }]], { y: 3 });
  flush.boxes.push(box([-0.25, 7.6, -1.5, 0, 9, 1.5], 'prop'));
  check('mutation: a box flush against the lip takes the hold away', zf(run(flush, ['Z1']), 'Z1').length === 1, run(flush, ['Z1']).failures);
  // a bar built as a solid beam: walked along
  const bar = line([['Ba', { len: 6 }]], { y: 3 });
  bar.tags = ['Ba'];
  check('mutation: the bar as built is forced', run(bar, ['Z1', 'Z2']).ok, run(bar, ['Z1', 'Z2']).failures);
  for (const b of bar.boxes) if (b.kind === 'thin') b.kind = 'solid';
  check('mutation: a bar built solid is walked along, not hung from', zf(run(bar, ['Z2']), 'Z2').length === 1, run(bar, ['Z2']).failures);
  // decay inside a site: a bite out of the landing of a long jump, and it is out of reach
  const decay = line([['LJ', { gap: 3.2, rise: 0, len: 6 }]], { y: 3 });
  const L = decay.boxes.find((b) => b.role === 'landing');
  L.a = [L.a[0] + 1.0, L.a[1], L.a[2], L.a[3], L.a[4], L.a[5]];
  check('mutation: decay of the landing breaks the way', zf(run(decay, ['Z1']), 'Z1').length === 1);
}

// ------------------------------------------------------------ the shoals
// today's harbour: its pieces as boxes (cells of stone and rock, wood and rungs as they are), the pier head to the quay
function shoals(seed) {
  const T = new PA.TerrainD(seed), H = T.harbour, Fh = H.F, boxes = [], extras = [];
  for (const R of H.pieces.filter((R) => ['deck', 'rock', 'run', 'stack', 'breakwater', 'quay'].includes(R.harbour.kind))) {
    extras.push(...R.extras);
    const b = R.bb;
    if (!b) continue;
    const ni = b.i1 - b.i0 + 1, nj = b.j1 - b.j0 + 1;
    for (let jj = 0; jj < nj; jj++) for (let ii = 0; ii < ni; ii++) {
      let k0 = null;
      for (let k = b.k0; k <= b.k1 + 1; k++) {
        const v = k <= b.k1 ? R.occ[((k - b.k0) * nj + jj) * ni + ii] : 0, solid = v === 1 || v >= 4;
        if (solid && k0 === null) k0 = k;
        if (!solid && k0 !== null) { boxes.push(box([(b.i0 + ii) * 0.5, k0 * 0.25, (b.j0 + jj) * 0.5, (b.i0 + ii + 1) * 0.5, k * 0.25, (b.j0 + jj + 1) * 0.5], 'stone')); k0 = null; }
      }
    }
  }
  const at = (e) => { const [x, z] = Fh.at((e.s0 + e.s1) / 2, (e.t0 + e.t1) / 2); return [x, e.top, z]; };
  return { inst: { boxes, extras, water: 0, ports: { in: at(H.path[0]), outs: [at(H.path[H.path.length - 1])] } }, H, at };
}
for (const seed of SEEDS) {
  const t1 = Date.now(), { inst, H, at } = shoals(seed), r = Z.check(inst, { only: ['Z1'] }), G = r.G;
  const dry = G.reach([G.at(inst.ports.in)], false, ['Sw']), steps = H.path.map((e) => G.at(at(e)));
  check(seed + ': zcheck connects the shoals, pier head to quay (' + r.stats.patches + ' patches, ' + r.stats.edges + ' edges, ' + r.stats.ms + ' ms)', r.ok, r.failures);
  check(seed + ': and without swimming, by way of every top of the line', steps.every((p) => p >= 0 && dry[p]), H.path.map((e, k) => e.kind + (dry[steps[k]] ? '' : '!')).join(' '));
  if (VERBOSE) console.log('  ', seed, ((Date.now() - t1) / 1000).toFixed(1), 's');
}

console.log(fails ? fails + ' FAILED' : 'all ok', '|', ((Date.now() - t0) / 1000).toFixed(1), 's');
process.exit(fails ? 1 : 0);
