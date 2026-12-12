'use strict';
// Saltgrave is laid out on every seed, in a moment: the houses on the way up from the quay have room on the ground (no
// house of no depth, whose ground reads as -1e9 and whose windows were then cut a billion layers down, hanging the page
// until it ran out of memory), every face's windows lie between its ground and its roof, and the town is drawn in well
// under a second or two. Seeds that hung before, then a sweep.
// usage: node test/t_town.js [seeds]
const path = require('path');
require('./harness');
for (const f of ['noise', 'places', 'ruins', 'courses', 'harbour']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA;
// a face cut over more than this many metres is a runaway, not a house: stop it rather than hang
const Hp = PA.Harbour.prototype, windows = Hp.windows;
Hp.windows = function (P, h, f, y0, y1) {
  if (!(y0 > -50) || !(y1 < 400) || !(y1 - y0 < 200)) throw new Error('windows cut from ' + y0 + ' to ' + y1 + ' on ' + JSON.stringify(h));
  return windows.apply(this, arguments);
};
for (const f of ['terrain', 'terrain_c', 'terrain_d']) require(path.join(__dirname, '..', 'src', f + '.js'));

const HUNG = [11, 600147317, 827141305, 411708336, 550546516, 1930958585, 572549209, 97047750];
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : HUNG.concat(Array.from({ length: 40 }, (_, i) => 5000 + i * 7919));
let fails = 0;
const fail = (m) => { console.log('FAIL: ' + m); fails++; };
for (const seed of SEEDS) {
  const t0 = Date.now();
  let T;
  try { T = new PA.TerrainD(seed); } catch (e) { fail(seed + ': ' + e.message.slice(0, 300)); continue; }
  const ms = Date.now() - t0, H = T.harbour, quay = H.path[H.path.length - 1];
  if (ms > 5000) fail(seed + ': the land took ' + ms + ' ms to lay out');
  let s = quay.s1;
  for (const h of H.houses) {
    if (!(h.s1 - h.s0 >= 1.5) || !(h.t1 - h.t0 >= 1.5)) fail(seed + ': a house with no room: ' + JSON.stringify(h));
    if (h.s0 < s - 1e-6) fail(seed + ': a house overlaps the one before: ' + JSON.stringify(h));
    s = h.s1;
  }
  if (H.houses.length && H.houses[H.houses.length - 1].s1 > H.tower.s0 + 1e-6) fail(seed + ': the last house runs into the tower');
  console.log('seed', seed, ms + 'ms', 'houses', H.houses.length, H.houses.map((h) => (h.s1 - h.s0).toFixed(1)).join(','));
}
console.log(fails ? fails + ' failures' : 'ok');
process.exit(fails ? 1 : 0);
