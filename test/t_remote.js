'use strict';
// The zones made off the page's thread (zones.js pack, as the planner and the tile workers of stream.js use it): every zone job run to its end on one terrain, its work
// packed, cloned as a message to the page would be, and installed on another terrain of the same seed; tiles grown on
// that one (in the town, on the hill, in the mid tiers and at a high place) are the same as on a terrain that made its
// zones itself. A tile's warming waits ('wait') while a live remote has not delivered, and goes on once it has. And in a
// hurry (tiles grown from zones begun here, the worker's work arriving after): the same tiles again.
// usage: node test/t_remote.js [seeds]
const path = require('path');
require('./harness');
for (const f of ['noise', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'wfc', 'growth', 'cave', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', 'zones_sea', 'zones_town', 'zones_cave', 'zones_hill', 'zones_mid', 'zones_mine', 'zones_high', 'tower', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, TILE = PA.Terrain.TILE;
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : [1013];
let fails = 0;
const check = (name, ok, got) => { if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || got === undefined ? '' : '  got ' + JSON.stringify(got))); };
const tileOf = (T, tx, tz) => { const it = T.tile(tx, tz); for (;;) { const r = it.next(); if (r.done) return r.value; if (r.value === 'wait') return 'wait'; } };
const sig = (t) => { const s = JSON.stringify([t.boxes, t.extras, t.props, t.hints], (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : typeof v === 'function' ? undefined : v)); return s.length + ':' + PA.hashStr(s); };
for (const seed of SEEDS) {
  const era = PA.eraOf(seed), A = new PA.TerrainD(seed, era), B = new PA.TerrainD(seed, era), C = new PA.TerrainD(seed, era), D = new PA.TerrainD(seed, era), E = new PA.TerrainD(seed, era);
  // where to look: the town's lip, the hill's, a mid place's and the nearest high place's ways in
  const G = A.graph, town = A.harbour.zones.get('town'), o = town.res[0].inst.ports.outs[0];
  const pts = [[o[0], o[2]]];
  for (const n of Object.values(G.nodes)) if (n.in && n.place && (n.tier === 1 || n.tier === 2 || n.tier >= 4) && !pts.some((p) => p.t === n.tier)) { const p = [n.in.x, n.in.z]; p.t = n.tier; pts.push(p); }
  const tiles = pts.map(([x, z]) => [Math.floor(x / TILE), Math.floor(z / TILE)]);
  // B: a live remote that has sent nothing: the tiles wait
  B.remote = { waits: true };
  check(seed + ': a tile in the town waits for the worker', tileOf(B, tiles[0][0], tiles[0][1]) === 'wait');
  // C does the work and packs it; B takes it in, part by part, as messages
  let parts = 0, bytes = 0;
  const got = new Map(), late = [];
  // (D, in a hurry: the town's tile and the high place's grown from its own work before anything arrives)
  const first = [tiles[0], tiles[tiles.length - 1]].map(([tx, tz]) => sig(tileOf(D, tx, tz)));
  for (const m0 of PA.Zones.pack(C)) {
    if (m0.tick) continue;
    parts++; bytes += m0.items.reduce((s, x) => s + (((x.R || x).occ || []).length || 0), 0);
    late.push(structuredClone(m0));
    const m = structuredClone(m0);
    const g = got.get(m.key) || { items: [] }; got.set(m.key, g); g.items.push(...m.items);
    if (m.last) B.zoneJobs.find((j) => j.key === m.key).install({ items: g.items, meta: m.meta });
  }
  B.remote.waits = false;
  check(seed + ': every job packed (' + [...got.keys()] + '; ' + parts + ' parts, ' + (bytes / 1e6).toFixed(0) + ' MB)', got.size === A.zoneJobs.filter((j) => j.pack).length && got.size >= 3);
  for (const [tx, tz] of tiles) {
    const a = tileOf(A, tx, tz), b = tileOf(B, tx, tz);
    check(seed + ': tile ' + tx + ',' + tz + ' the same from installed zones (' + a.boxes.length + ' boxes)', b !== 'wait' && sig(a) === sig(b));
  }
  const gotD = new Map();
  for (const m of late) { const g = gotD.get(m.key) || { items: [] }; gotD.set(m.key, g); g.items.push(...m.items); if (m.last) D.zoneJobs.find((j) => j.key === m.key).install({ items: g.items, meta: m.meta }); }
  check(seed + ': in a hurry, the tiles grown before the worker delivered are the same', first[0] === sig(tileOf(A, tiles[0][0], tiles[0][1])) && first[1] === sig(tileOf(A, tiles[tiles.length - 1][0], tiles[tiles.length - 1][1])));
  check(seed + ': in a hurry, the tiles grown after it delivered are the same', tiles.slice(1, -1).every(([tx, tz]) => sig(tileOf(D, tx, tz)) === sig(tileOf(A, tx, tz))));
  // E: the worker let go after the town, the hill and the high places came: the mid tiers made here build on all three
  const gotE = new Map();
  for (const m of late) { if (m.key === 'mid') continue; const g = gotE.get(m.key) || { items: [] }; gotE.set(m.key, g); g.items.push(...m.items); if (m.last) E.zoneJobs.find((j) => j.key === m.key).install({ items: g.items, meta: m.meta }); }
  const mt = tiles[pts.findIndex((p) => p.t === 2)];
  let same = false, err = null;
  try { same = sig(tileOf(E, mt[0], mt[1])) === sig(tileOf(A, mt[0], mt[1])); } catch (e) { err = String(e.stack || e).slice(0, 300); }
  check(seed + ': the mid tiers made here on a town, hill and high places from the worker: the same tile', same, err);
  check(seed + ': the town whole for whoever reads its routes', !!E.harbour.zones.get('town').res && E.harbour.zones.bySite.size === B.harbour.zones.bySite.size);
  check(seed + ': nothing of the zones was made on the page', !B.harbour.zones.jobs.some((j) => j.it) && !!B.high.remote);
}
console.log(fails ? fails + ' FAILED' : 'all ok');
process.exit(fails ? 1 : 0);
