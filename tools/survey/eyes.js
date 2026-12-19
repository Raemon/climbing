// eyes.js — what the eye sees coming up to a place, and nothing else: numbered frames 10, 6.5, 3.5 and 0.8 m before
// it and one looking down from it, for readers who have not been told what the place is for.
//   node tools/survey/eyes.js <world> <seed> <x> <z> <dx> <dz> [name]     (x, z: where the move begins; dx, dz: the way the body is going)
//   node tools/survey/eyes.js <world> <seed> pit [n]                      (the n-th pit of a cleft)
// The question put to each of three fresh readers, who are given the picture and nothing else:
//   You are playing a first-person climbing and running game for the first time. Your body can: walk and run; jump
//   (a running jump clears about 4 m of gap); catch a ledge up to about 3 m above your feet and pull over it; kick off
//   a wall to reach a ledge about 4 m up; climb rock by the hands where there are holds; run along a wall for a second
//   or two (7 to 11 m) if you are in the air beside it at a run; crouch and crawl. A fall of 9.5 m or more kills you.
//   The picture shows numbered frames, in order, of what you see as you go forward. Answer: SEE (two sentences), DO
//   (keys and timing, in order), SECOND (what you would try if that failed), SURE (0 to 10).
// What they say they would DO is then done by a driven body (drive_way.js, cleft.js): it must get over.
'use strict';
const S0 = require('../survey'), R = require('./raster'), { Image } = require('./png');
const a = process.argv.slice(2), S = S0.open(a[0], +a[1] || 1);
let x, z, dx, dz, name;
if (a[2] === 'pit') { const p = S.T.cleftPits()[+a[3] || 0]; x = p.from[0]; z = p.from[1]; dx = p.dir[0]; dz = p.dir[1]; name = 'pit' + (+a[3] || 0); } else { x = +a[2]; z = +a[3]; dx = +a[4]; dz = +a[5]; name = a[6] || Math.round(x) + '_' + Math.round(z); }
const l = Math.hypot(dx, dz) || 1, yaw = Math.atan2(-dx / l, -dz / l), tiles = S.tiles.rect(x - 40, z - 40, x + 40, z + 40), sc = S0.sceneOf(S, tiles);
const PAPER = [244, 241, 234], INK = [34, 32, 30], eyes = new Image(1500, 760, PAPER);
[10, 6.5, 3.5, 0.8, 0.8].forEach((m, k) => {
  const ex = x - (dx / l) * m, ez = z - (dz / l) * m;
  const big = R.image(R.draw(sc, new R.Camera({ w: 496, h: 376, eye: [ex, S0.standY(S, ex, ez) + 1.65, ez], yaw, pitch: k === 4 ? -0.6 : -0.14, fov: 74 })));
  eyes.paste(big, (k % 3) * 500, Math.floor(k / 3) * 380); eyes.text((k % 3) * 500 + 6, Math.floor(k / 3) * 380 + 6, String(k + 1), INK, 3, PAPER);
});
console.log(S0.save(eyes, a[0] + '-' + S.seed + '-eyes-' + name));
