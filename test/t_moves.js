'use strict';
// What the ground between the risers asks of a body walking across it. Lines are walked across the benches of the
// mountain, and every edge met is sorted by what it takes to get up it: a step (walked up), a vault (a jump onto it),
// a catch (a jump to hang from its lip, or a kick off the face below it), a climb (hands), and every dip it crosses
// by what it takes to get over: a hop, a leap (a running jump), or a climb down and out. Counted per 100 m walked on
// each tier, so a tier whose benches are flat ground and nothing else shows up as one.
// usage: node test/t_moves.js [seeds]
const path = require('path');
for (const f of ['core', 'noise', 'world', 'places', 'ruins', 'terrain']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, TU = PA.TUNE || { stepH: 0.52, vaultTop: 1.25, catchTop: 2.1 };
const N = +process.argv[2] || 3, VERBOSE = !!process.env.VERBOSE;
const ZONES = ['cistern', 'galleries', 'aviary', 'foundry', 'choir', 'glass', 'crown'];
const KINDS = ['step', 'vault', 'catch', 'tall', 'hop', 'leap', 'pit'];
const level = {};
const tot = {}, dist = {};
const q = (h) => Math.floor(h / 0.25 + 1e-6) * 0.25;
for (let s = 1; s <= N; s++) {
  const T = new PA.Terrain(s * 6007), S = T.summit, st = T.start;
  const L = Math.hypot(S.x - st.x, S.z - st.z), ux = (S.x - st.x) / L, uz = (S.z - st.z) / L;
  let rng = s * 977;
  const rnd = () => ((rng = (rng * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 900; k++) {
    const a = rnd() * L, b = (rnd() * 2 - 1) * 60, x0 = st.x + ux * a - uz * b, z0 = st.z + uz * a + ux * b;
    const o = T.heightG(x0, z0);
    if (o[5] < 4) continue; // only where the band ends in a riser: a bench
    const zone = T.placeAt(x0, o[0], z0);
    const ang = rnd() * Math.PI * 2, dx = Math.cos(ang), dz = Math.sin(ang);
    // walk 12 m each way along the line, stopping at a riser either way (a drop or rise of over 4 m in a cell)
    const hs = [];
    for (let i = -48; i <= 48; i++) hs.push(q(T.heightG(x0 + dx * i * 0.25, z0 + dz * i * 0.25)[0]));
    let lo = 48, hi = 48;
    while (lo > 0 && Math.abs(hs[lo - 1] - hs[lo]) < 3.5) lo--;
    while (hi < hs.length - 1 && Math.abs(hs[hi + 1] - hs[hi]) < 3.5) hi++;
    const c = (tot[zone] = tot[zone] || {});
    dist[zone] = (dist[zone] || 0) + (hi - lo) * 0.25;
    // how much of it is level footing: a cell no higher or lower than the next
    for (let i = lo; i < hi; i++) if (hs[i + 1] === hs[i]) level[zone] = (level[zone] || 0) + 0.25;
    // edges (met from either way along the line): a run of cells each standing at least half a metre over the last
    // (steeper than a body can walk up), and the whole height of the run
    for (const dir of [1, -1]) {
      for (let i = dir > 0 ? lo : hi; dir > 0 ? i < hi : i > lo; i += dir) {
        if (hs[i + dir] - hs[i] < 0.5) continue;
        if (hs[i] - hs[i - dir] >= 0.5 && i - dir >= lo && i - dir <= hi) continue; // not the foot of the run
        let j = i;
        while (j + dir >= lo && j + dir <= hi && hs[j + dir] - hs[j] >= 0.5) j += dir;
        const r = hs[j] - hs[i];
        const kind = r <= TU.stepH ? 'step' : r <= TU.vaultTop ? 'vault' : r <= TU.catchTop ? 'catch' : 'tall';
        c[kind] = (c[kind] || 0) + 0.5;
      }
    }
    // dips: a stretch lower than both its ends by more than a step
    for (let i = lo; i < hi; i++) {
      if (!(hs[i + 1] < hs[i] - 0.6)) continue;
      let j = i + 1;
      while (j < hi && hs[j] < hs[i] - 0.6) j++;
      if (j >= hi || hs[j] < hs[i] - 0.6) continue;
      const w = (j - i - 1) * 0.25 + 0.25, d = hs[i] - Math.min(...hs.slice(i + 1, j));
      const kind = w <= 1.6 ? 'hop' : w <= 3.6 ? 'leap' : 'pit';
      if (d > 0.6) c[kind] = (c[kind] || 0) + 1;
    }
  }
}
const TIER = [['cistern'], ['galleries', 'aviary'], ['foundry', 'choir'], ['glass'], ['crown']];
console.log('edges met per 100 m walked across benches,', N, 'seeds:');
for (const tier of TIER) {
  const d = tier.reduce((a, z) => a + (dist[z] || 0), 0);
  const row = KINDS.map((k) => k + ' ' + ((100 * tier.reduce((a, z) => a + ((tot[z] || {})[k] || 0), 0)) / Math.max(d, 1)).toFixed(1).padStart(5));
  const lv = tier.reduce((a, z) => a + (level[z] || 0), 0) / Math.max(d, 1);
  console.log(tier.join('/').padEnd(18), row.join('  '), '  level ' + (100 * lv).toFixed(0).padStart(3) + '%', '  (' + d.toFixed(0) + ' m)');
}
if (VERBOSE) for (const z of ZONES) console.log(z, JSON.stringify(tot[z]));
// every tier: mostly level footing, and something to vault or jump to the lip of every ten metres or so
let fails = 0;
for (const tier of TIER) {
  const d = Math.max(1, tier.reduce((a, z) => a + (dist[z] || 0), 0)), n = (k) => tier.reduce((a, z) => a + ((tot[z] || {})[k] || 0), 0);
  const moves = (100 * (n('vault') + n('catch'))) / d, lv = tier.reduce((a, z) => a + (level[z] || 0), 0) / d;
  if (moves < 10) { console.log('FAIL', tier.join('/'), 'has', moves.toFixed(1), 'vaults and catches per 100 m'); fails++; }
  if (lv < 0.6) { console.log('FAIL', tier.join('/'), 'is level for only', (100 * lv).toFixed(0) + '%'); fails++; }
}
console.log('fails', fails);
if (fails) process.exit(1);
