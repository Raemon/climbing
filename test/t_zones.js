'use strict';
// Every way of moving should be called for on the way up. Nothing guarantees a given stretch needs a given move, but
// across each zone of the mountain (by height) there should be, on average, at least one place that asks for each:
// the rock's own (pockets far apart: throw; seams: shuffle; a blank foot: catch or kick; crevasses to jump or drop
// into) and what was built (walls to run along, bars, low doors and culverts, rungs, trees).
// usage: node test/t_zones.js [seeds]
const path = require('path');
for (const f of ['core', 'noise', 'world', 'places', 'ruins', 'terrain']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA;
const N = +process.argv[2] || 3, VERBOSE = !!process.env.VERBOSE;
const NEED = ['holds', 'throw', 'shuffle', 'catch', 'leap', 'roll', 'wallrun', 'bar', 'crouch', 'kick'];
const ZONES = ['cistern', 'galleries', 'aviary', 'foundry', 'choir', 'glass', 'crown'];
const tot = {};
let fails = 0;

for (let s = 1; s <= N; s++) {
  const T = new PA.Terrain(s * 6007), S = T.summit, st = T.start, C = T.C;
  const count = {}, add = (zone, id, n) => { const z = count[zone] || (count[zone] = {}); z[id] = (z[id] || 0) + (n || 1); };
  // the corridor from the shore to the summit, sixty metres either side: where a climber would go looking
  const L = Math.hypot(S.x - st.x, S.z - st.z), ux = (S.x - st.x) / L, uz = (S.z - st.z) / L;
  const inCorridor = (x, z) => { const a = (x - st.x) * ux + (z - st.z) * uz, b = -(x - st.x) * uz + (z - st.z) * ux; return a > -20 && a < L + 20 && Math.abs(b) < 60; };
  // the rock: walk the corridor on a grid and look at each stretch of riser
  const seen = new Set();
  for (let a = 0; a < L; a += 4) for (let b = -60; b <= 60; b += 4) {
    const x = st.x + ux * a - uz * b, z = st.z + uz * a + ux * b, o = T.heightG(x, z);
    if (o[5] < 4) continue;
    const zone = T.placeAt(x, o[0], z), f = o[4] - Math.floor(o[4]), above = (1 - f) / o[6];
    // a stretch of riser, once per 12 m patch
    if (above < 3) {
      const key = zone + Math.floor(x / 12) + ',' + Math.floor(z / 12);
      if (!seen.has(key)) {
        seen.add(key);
        add(zone, 'holds');
        if (C.sparse(x, z)) add(zone, 'throw');
        if (C.blankFoot(x, z)) { add(zone, 'catch'); add(zone, 'kick'); }
        let seam = 0;
        for (let y = o[0]; y < o[0] + o[5]; y += 0.25) if (C.seam(x, y, z)) seam = 1;
        if (seam) add(zone, 'shuffle');
      }
    }
    const cv = T.crevasseAt(x, z);
    if (cv.inside && cv.depth > 8) {
      const key = 'c' + Math.floor(x / 16) + ',' + Math.floor(z / 16);
      if (!seen.has(key)) { seen.add(key); add(zone, 'roll'); if (cv.hw <= 2.4) add(zone, 'leap'); }
    }
  }
  // what was built: the moves each ruin teaches
  const site = 24;
  for (let si = Math.floor((Math.min(st.x, S.x) - 80) / site); si <= Math.floor((Math.max(st.x, S.x) + 80) / site); si++) {
    for (let sj = Math.floor((Math.min(st.z, S.z) - 80) / site); sj <= Math.floor((Math.max(st.z, S.z) + 80) / site); sj++) {
      for (const R of T.ruins.site(si, sj)) {
        if (!inCorridor(R.x, R.z)) continue;
        const zone = T.placeAt(R.x, T.height(R.x, R.z), R.z), ids = new Set(R.hints.map((h) => h.id));
        if (R.kind.includes('shaft') || R.kind.includes('tower')) ids.add('holds');
        for (const id of ids) add(zone, id);
        add(zone, 'ruins');
      }
    }
  }
  if (VERBOSE) for (const z of ZONES) console.log('seed', s, z.padEnd(10), JSON.stringify(count[z] || {}));
  for (const z of ZONES) for (const id of NEED.concat(['ruins'])) { const t = tot[z] || (tot[z] = {}); t[id] = (t[id] || 0) + ((count[z] || {})[id] || 0); }
}
// a zone is one tier of the mountain; galleries/aviary and foundry/choir are the two flanks of one tier
const TIER = [['cistern'], ['galleries', 'aviary'], ['foundry', 'choir'], ['glass'], ['crown']];
console.log('per tier, averaged over', N, 'seeds:');
for (const tier of TIER) {
  const row = {};
  for (const id of NEED.concat(['ruins'])) row[id] = tier.reduce((a, z) => a + (tot[z][id] || 0), 0) / N;
  const short = NEED.filter((id) => row[id] < 1 && !(tier[0] === 'cistern' && (id === 'roll' || id === 'leap')));
  console.log(tier.join('/').padEnd(18), NEED.concat(['ruins']).map((id) => id + ' ' + row[id].toFixed(1)).join('  '), short.length ? '  SHORT: ' + short.join(',') : '');
  if (short.length) fails++;
}
console.log('fails', fails);
if (fails) process.exit(1);
