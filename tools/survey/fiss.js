// fiss.js — a plan of the ground round a place as letters, a column to each metre: how deep under the place it lies
//   node tools/survey/fiss.js <world> <seed> <x> <z> [r]
'use strict';
const G = require('./gen');
const [world, seed, x, z, r] = process.argv.slice(2);
G.load();
const T = G.make(world, +seed), g = new Float64Array(T._g.length), R = +r || 20, y0 = T.heightG(+x, +z, g)[0];
for (let dz = -R; dz <= R; dz++) {
  let s = '';
  for (let dx = -R; dx <= R; dx++) { const h = T.heightG(+x + dx, +z + dz, g)[0] - y0; s += dx === 0 && dz === 0 ? '@' : h < -4 ? '#' : h < -1.5 ? '=' : h > 3 ? 'W' : h > 0.9 ? '+' : '.'; }
  console.log(s);
}
