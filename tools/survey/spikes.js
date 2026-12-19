// spikes.js — pointed tops: every place a body can stand whose top is under a metre across in some direction and
// falls away on both sides of it by a metre or more, and that is not against a wall (the thin shelf at a ledge's edge
// beside the wall to run along is meant). The owner: "there should not be any places where a ridge is very pointy and
// less than one meter wide." Counted within 30 m of the fastest way, and (--island) over the island by a sample of
// its tiles; the worst listed with where, the stretch and the cause; --look draws the worst three.
//   node tools/survey/spikes.js <world> <seed> [--island] [--look] [--json]
// On the half-metre grid of columns a top under a metre across is one column wide: so a spike here is a column's top
// with the ground a metre or more lower in both columns beside it, along x or along z.
'use strict';
const path = require('path'), { spawnSync } = require('child_process');
const G = require('./gen'), Route = require('./route');
const CELL = 0.5, FALL = 1.0;

// the spikes of a grid of columns (route.js buildGrid): [{x, y, z, axis, drop (the lesser fall of the two sides)}]
function spikesOf(g) {
  const { I0, J0, nx, nz, have, solStart, sy1, cellStart, ny, nh } = g, out = [];
  const floorY = (c, y) => { let f = -1e9; for (let s = solStart[c], e = solStart[c + 1]; s < e; s++) { if (sy1[s] <= y + 0.01) f = sy1[s]; else break; } return f; };
  for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const c = j * nx + i;
    if (!have[c] || !have[c - 1] || !have[c + 1] || !have[c - nx] || !have[c + nx]) continue;
    for (let n = cellStart[c]; n < cellStart[c + 1]; n++) {
      const y = ny[n];
      if (nh[n] < 1) continue;
      const f = [floorY(c - 1, y + 0.3), floorY(c + 1, y + 0.3), floorY(c - nx, y + 0.3), floorY(c + nx, y + 0.3)];
      if (f.some((q) => q < -1e8)) continue; // (a column the grid has no rock in: not known)
      // (rock standing over it on any side: against a wall, not a spike)
      if (f.some((q) => q > y + 0.3) || [c - 1, c + 1, c - nx, c + nx].some((q) => { for (let s = solStart[q]; s < solStart[q + 1]; s++) if (sy1[s] > y + 0.5 && g.sy0[s] < y + 1.5) return true; return false; })) continue;
      const dx = Math.min(y - f[0], y - f[1]), dz = Math.min(y - f[2], y - f[3]);
      if (dx < FALL && dz < FALL) continue;
      out.push({ x: (I0 + i + 0.5) * CELL, y, z: (J0 + j + 0.5) * CELL, axis: dx >= FALL && dz >= FALL ? 'point' : dx >= FALL ? 'ridge along z' : 'ridge along x', drop: Math.min(20, Math.max(dx >= FALL ? dx : 0, dz >= FALL ? dz : 0)), deep: Math.min(30, Math.max(y - Math.min(...f), 0)), i: I0 + i, j: J0 + j });
    }
  }
  return out;
}
// spikes that touch are one thing: [{n, x, y, z, drop, shape}]
function features(sp) {
  const at = new Map(), seen = new Set(), out = [];
  for (const s of sp) { const k = s.i + ',' + s.j; (at.get(k) || at.set(k, []).get(k)).push(s); }
  for (const s of sp) {
    if (seen.has(s)) continue;
    const q = [s], grp = [];
    seen.add(s);
    while (q.length) {
      const a = q.pop(); grp.push(a);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) for (const b of at.get((a.i + di) + ',' + (a.j + dj)) || []) if (!seen.has(b) && Math.abs(b.y - a.y) <= 0.5) { seen.add(b); q.push(b); }
    }
    const w = grp.reduce((p, c) => (c.drop > p.drop ? c : p), grp[0]);
    out.push({ n: grp.length, x: w.x, y: w.y, z: w.z, drop: w.drop, deep: w.deep, shape: grp.length <= 2 ? 'a point' : 'a ridge ' + (grp.length * CELL).toFixed(1) + ' m long', len: grp.length * CELL, cells: grp });
  }
  return out;
}
// what made it
function cause(T, f) {
  try {
    const C = T.ruins && T.ruins.inRect ? T.ruins.inRect(f.x - 1, f.z - 1, f.x + 1, f.z + 1).find((q) => q.course) : null;
    if (C) return "a course's " + C.course.kind;
    const o = T.heightG(f.x, f.z), fk = T._fk;
    if (fk === 'pillars') return 'a column';
    if (fk === 'vents') return f.len > 1.5 ? "a fin or a fissure's rib" : "a fissure's edge";
    const land = T.fellLand && T.fellLand.kindAt ? T.fellLand.kindAt(f.x, f.z, o) : null;
    if (f.deep >= 4) return "a cliff's lip" + (land ? ' (' + land + ')' : '');
    if (land && T.fellLand.plain && Math.abs(o[0] - T.fellLand.plain(f.x, f.z)[0]) > 0.01) return 'the land: ' + land;
    return 'the roll of the ground' + (land ? ' (' + land + ')' : '');
  } catch (e) { return 'unknown'; }
}

function survey(world, seed, opts) {
  opts = opts || {};
  const T = G.make(world, seed), tiles = new G.Tiles(T), res = Route.analyse(T, tiles, {}), pts = res.pts || [];
  // (the rock only: a tree's trunk is not a pointed top)
  const g = Route.buildGrid(tiles.along(T.route(), 30).map((t) => Object.assign({}, t, { extras: [] }))), all = features(spikesOf(g));
  const off = (f) => { let d = 1e9; for (let k = 0; k < pts.length; k += 2) { const q = Math.hypot(pts[k].x - f.x, pts[k].z - f.z); if (q < d) d = q; } return d; };
  const near = all.filter((f) => (f.off = off(f)) <= 30);
  for (const f of near) { f.cause = cause(T, f); f.stretch = T.placeAt(f.x, f.y, f.z); }
  const tally = (list) => { const t = {}; for (const f of list) { const k = f.cause; (t[k] = t[k] || { things: 0, cells: 0 }); t[k].things++; t[k].cells += f.n; } return Object.entries(t).sort((a, b) => b[1].cells - a[1].cells).map(([k, v]) => ({ cause: k, things: v.things, cells: v.cells })); };
  const worst = near.slice().sort((a, b) => (a.off <= 5 ? 0 : 1) - (b.off <= 5 ? 0 : 1) || b.drop * b.n - a.drop * a.n).slice(0, opts.worst || 10);
  const out = { world, seed, reached: res.reached, nearWay: { things: near.length, cells: near.reduce((s, f) => s + f.n, 0), onLine: near.filter((f) => f.off <= 3).length, causes: tally(near) }, worst: worst.map((f) => ({ at: [f.x, f.y, f.z], shape: f.shape, falls: f.drop, off: Math.round(f.off * 10) / 10, stretch: f.stretch, cause: f.cause })), island: null };
  if (opts.island) {
    // a sample: every fifth tile each way over the island above the shore, counted and scaled
    const S = tiles.TILE, R = opts.reach || 420, list = [], STEP = 5;
    for (let tz = Math.floor((T.summit.z - R) / S); tz <= (T.summit.z + R) / S; tz += STEP) for (let tx = Math.floor((T.summit.x - R) / S); tx <= (T.summit.x + R) / S; tx += STEP) if (T.height((tx + 0.5) * S, (tz + 0.5) * S) > 3) list.push([tx, tz]);
    let things = 0, cells = 0;
    const fs = [];
    for (const [tx, tz] of list) {
      // (a tile and half of each neighbour would be truer; a tile alone, its rim left out, undercounts a little)
      const f = features(spikesOf(Route.buildGrid([Object.assign({}, tiles.get(tx, tz), { extras: [] })])));
      things += f.length; cells += f.reduce((s, q) => s + q.n, 0);
      for (const q of f) { q.cause = cause(T, q); fs.push(q); }
    }
    out.island = { tilesSampled: list.length, of: list.length * STEP * STEP, things: things * STEP * STEP, cells: cells * STEP * STEP, causes: tally(fs).map((c) => ({ cause: c.cause, things: c.things * STEP * STEP, cells: c.cells * STEP * STEP })) };
  }
  return out;
}

module.exports = { spikesOf, features, cause, survey };
if (require.main === module) {
  const a = process.argv.slice(2), flag = (n) => { const i = a.indexOf('--' + n); if (i < 0) return false; a.splice(i, 1); return true; };
  const island = flag('island'), look = flag('look'), json = flag('json'), t0 = Date.now();
  G.load();
  const o = survey(a[0], +a[1] || 1, { island });
  if (json) console.log('@@spikes ' + JSON.stringify(o));
  else {
    console.log(o.world + ':' + o.seed, o.reached ? '' : '(SUMMIT NOT REACHED)', 'pointed tops within 30 m of the fastest way:', o.nearWay.things, 'things,', o.nearWay.cells, 'columns;', o.nearWay.onLine, 'within 3 m of the line');
    for (const c of o.nearWay.causes) console.log('   ', String(c.cells).padStart(5), 'columns in', String(c.things).padStart(4), 'things:', c.cause);
    if (o.island) { console.log('  over the island (from', o.island.tilesSampled, 'tiles of about', o.island.of + '):', o.island.things, 'things,', o.island.cells, 'columns'); for (const c of o.island.causes) console.log('   ', String(c.cells).padStart(6), 'columns in', String(c.things).padStart(5), 'things:', c.cause); }
    console.log('  the worst:');
    for (const w of o.worst) console.log('   ', w.at.join(', ').padEnd(24), w.shape.padEnd(20), 'falls ' + w.falls + ' m both sides', (w.off + ' m off the way').padEnd(18), w.stretch.padEnd(12), w.cause);
    console.log('  ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  }
  if (look) for (const w of o.worst.slice(0, 3)) { const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'survey.js'), 'look', o.world, String(o.seed), String(w.at[0]), String(w.at[2]), '8'], { encoding: 'utf8' }); console.log('  look:', (r.stdout || '').trim().split('\n').pop()); }
}
