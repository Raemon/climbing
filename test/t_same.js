// The finished world and the retired one are as they were: the Fells' and the Haar's rock, fingerprinted widely
// (tools/survey/golden.js wide: tiles along the way, on the far side, at crossings; every box, extra and hint), must be
// what it was before any draft was laid over the machinery. And every world in the registry makes a terrain, with a
// start, a summit and a way between them, on seeds 1 to 3.
// A change meant to alter the Fells or the Haar changes these on purpose: `node tools/survey/golden.js <world> <seed> --wide`.
'use strict';
const path = require('path');
const { wide } = require(path.join(__dirname, '..', 'tools', 'survey', 'golden.js')), G = require(path.join(__dirname, '..', 'tools', 'survey', 'gen.js'));
const WAS = {
  'fells_before 1013': '4b365eafc4 10:3d01a82a69 5:8d76aa19f7 8:dec37d4f0f',
  'fells_before 7': '5df08dd34e 10:d010ab12fd 5:8bd832bed3 8:9e45e2bffe',
  'haar 2026': 'b81c24c77b 10:28ecdde085 5:413ed4f156 0:da39a3ee5e',
};
let fails = 0;
for (const k in WAS) {
  const [world, seed] = k.split(' '), now = wide(world, +seed);
  if (now !== WAS[k]) { fails++; console.log('FAIL ' + k + ' is no longer as it was: ' + now + ' (was ' + WAS[k] + ')'); } else console.log('ok   ' + k + ' as it was');
}
const PA = G.load(), fin = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.z);
// (every world: a start, a goal and a way between them, with height to gain, or to lose in a world that goes down)
for (const w of PA.Worlds.list) for (const seed of [1, 2, 3]) {
  try {
    const T = G.make(w.id, seed);
    if (!(fin(T.start) && fin(T.summit) && Number.isFinite(T.summit.y) && T.route().length >= 2 && Number.isFinite(T.start.y) && Math.abs(T.summit.y - T.start.y) > 20)) { fails++; console.log('FAIL ' + w.id + ' ' + seed + ': no start, goal or way, or no height between them'); }
  } catch (e) { fails++; console.log('FAIL ' + w.id + ' ' + seed + ': ' + String((e && e.message) || e).slice(0, 200)); }
}
console.log(fails ? fails + ' failed' : 'the Fells and the Haar as they were; ' + PA.Worlds.list.length + ' worlds make their terrain on three seeds');
process.exit(fails ? 1 : 0);
