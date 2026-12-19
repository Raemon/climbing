'use strict';
// A tile grown before a zone job is done, over a site the job then gives pieces to (one its reach did not claim), is
// grown again with them once the job is done and the climber is clear of it (zones_town.js Lazy.finish, region.js).
// usage: node test/t_lazy_stale.js
require('./harness');
for (const f of ['noise', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'wfc', 'growth', 'cave', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', 'zones_sea', 'zones_mid', 'zones_town', 'zones_cave', 'zones_mine', 'zones_hill', 'zones_high', 'tower', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region']) require('../src/' + f + '.js');
let fails = 0;
const check = (name, ok, got) => { if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || got === undefined ? '' : '  got ' + JSON.stringify(got))); };
const R = new PA.Region(1013, 'haar'), T = R.T, job = T.harbour.zones.jobs.find((j) => j.key === 'mid');
R.begin(false, true);
while (!R.settled) { R.update(R.spawn.x, R.spawn.z, 60); R.settle(); R.log.length = 0; }
check('the mid tiers not yet made when the run is settled', !job.done);
// (something the mid tiers build on this seed, found on a terrain of its own: a thin thing of theirs, a rung or a bar,
// standing clear of the rock, and the column (X, Z) through it)
const T2 = new PA.TerrainD(1013), j2 = T2.harbour.zones.jobs.find((j) => j.key === 'mid');
{ const it = T2.harbour.zones.iter(j2); while (!it.next().done); }
const E = j2.value.pieces.flatMap((P) => P.extras || []).find((e) => e.thin) || j2.value.pieces.flatMap((P) => P.extras || [])[0];
const X = (E.x0 + E.x1) / 2, Z = (E.z0 + E.z1) / 2, at = () => R.world.query(X - 0.1, E.y0 - 0.05, Z - 0.1, X + 0.1, E.y1 + 0.05, Z + 0.1, []).filter((b) => b.extra).length;
const hit = job.hit; job.hit = () => false;
R.update(X, Z, Infinity, 4); R.log.length = 0;
job.hit = hit;
check('the tile grown without the mid tiers', !job.done && !at(), at());
while (R.zones.busy()) { R.update(R.spawn.x, R.spawn.z, 50); R.log.length = 0; }
R.update(X, Z, Infinity, 4); R.log.length = 0;
check('grown again with them once they are made', job.done && at() > 0, at());
console.log(fails ? fails + ' FAILED' : 'all ok');
process.exit(fails ? 1 : 0);
