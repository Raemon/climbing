// pitread.js — the approach to a pit of a cleft through the eye, five numbered frames and nothing else: for a reader
// who has not been told what the place is for.
//   node tools/survey/pitread.js <world> <seed> [which pit, 0]
'use strict';
const fs = require('fs'), path = require('path');
const Survey = require('../survey'), { Image } = require('./png');
const [world, seed, n = 0] = process.argv.slice(2);
const S = Survey.open(world, +seed), p = S.T.cleftPits()[+n], yaw = Math.atan2(-p.dir[0], -p.dir[1]);
const out = new Image(1500, 760, [244, 242, 236]), W = 1500;
[12, 8, 5, 2.5, 0.6].forEach((back, k) => {
  // (the eye keeps to the middle of the floor it stands on: the slot's middle near the pit)
  const x = p.from[0] - p.dir[0] * back - Math.abs(p.dir[1]) * 0.25, z = p.from[1] - p.dir[1] * back - Math.abs(p.dir[0]) * 0.25, im = Survey.look(S, x, z, 24, yaw);
  const ox = (k % 3) * 500, oy = Math.floor(k / 3) * 380;
  for (let y = 0; y < 376; y++) out.rgb.set(im.rgb.subarray(((634 + y) * W + 500) * 3, ((634 + y) * W + 1000) * 3), ((oy + y) * W + ox) * 3);
  out.text(ox + 6, oy + 6, String(k + 1), [30, 30, 30], 3, [244, 242, 236]);
});
const file = path.join(__dirname, '../../test/out/survey', world + '-' + seed + '-pit' + n + '-eyes.png');
fs.writeFileSync(file, out.png());
console.log(file, JSON.stringify({ len: p.len, deep: p.deep, y: p.y, from: p.from }));
