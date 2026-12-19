// blind.js — frames for a cold read: what the eye sees some metres before a move of the fastest way, with nothing
// written on them that says what the move is. A fresh reader is shown a frame and asked what they would do.
//   node tools/survey/blind.js <world> <seed> [metres back, 6] [how many of each kind, 2]
// Writes test/out/survey/blind-<world>-<seed>-<n>.png (left, ahead, right) and blind-<world>-<seed>.json (the key:
// which move each frame comes before, and how high it goes).
const fs = require('fs'), path = require('path');
const Survey = require('../survey'), Route = require('./route'), { Image } = require('./png');
const [world, seed, back = 6, each = 2] = process.argv.slice(2);
if (!world || !seed) { console.log('usage: node tools/survey/blind.js <world> <seed> [metres back] [of each kind]'); process.exit(2); }
const S = Survey.open(world, +seed), res = Route.analyse(S.T, S.tiles, {});
const dir = path.join(__dirname, '../../test/out/survey'), key = [], seen = {};
// (a climb counts as a cliff only where it goes up five metres or more; spread the picks along the way)
const D = (res.decisions || []).map((d) => Object.assign({ rise: d.ends[1] - d.begins[1] }, d)).filter((d) => (d.kind === 'climb' ? d.rise >= 5 : d.kind === 'catch' || d.kind === 'kick'));
const picks = [];
for (const kind of ['catch', 'kick', 'climb']) { const L = D.filter((d) => d.kind === kind), n = Math.min(+each, L.length); for (let k = 0; k < n; k++) picks.push(L[Math.floor(((k + 0.5) * L.length) / n)]); }
picks.sort((a, b) => a.seconds - b.seconds);
picks.forEach((d, n) => {
  const x = d.begins[0] - d.toward[0] * +back, z = d.begins[2] - d.toward[1] * +back, im = Survey.look(S, x, z, 30, d.yaw);
  const out = new Image(1500, 376), W = 1500;
  for (let y = 0; y < 376; y++) out.rgb.set(im.rgb.subarray((634 + y) * W * 3, (635 + y) * W * 3), y * W * 3);
  const file = path.join(dir, 'blind-' + world + '-' + seed + '-' + (n + 1) + '.png');
  fs.writeFileSync(file, out.png());
  key.push({ n: n + 1, kind: d.kind, rise: Math.round(d.rise * 100) / 100, at: d.begins, seconds: d.seconds, file });
});
fs.writeFileSync(path.join(dir, 'blind-' + world + '-' + seed + '.json'), JSON.stringify(key, null, 1));
for (const k of key) console.log(k.n, k.kind, 'rise', k.rise, 'at', k.seconds, 's', k.file);
