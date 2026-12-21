// holds_score.js — readers' marks of handholds on frames from holds_look.js, scored against the game's own ledges.
//   node tools/survey/holds_score.js <marks.json> <map.txt> <dir of holds_look's .json> [world-seed, e.g. fells-7]
// marks.json: {"frame1": [[x, y], ...]}; map.txt: lines "frame1 c1-2.5m" naming which holds_look frame each was (or "frame1 <file>.json", that frame's own).
// A hold is found if a mark lies within 20 px of its lip; a mark is a false hold if it lies more than 25 px from every
// ledge in frame. Holds counted are those seen whose lip is 4 px long or more on screen; small: class 0 or 1.
'use strict';
const fs = require('fs'), path = require('path');
const [mf, mapf, dir, prefix] = process.argv.slice(2), marks = JSON.parse(fs.readFileSync(mf, 'utf8'));
const map = Object.fromEntries(fs.readFileSync(mapf, 'utf8').trim().split('\n').map((l) => l.split(' ')));
const dseg = (p, a, b) => { const vx = b[0] - a[0], vy = b[1] - a[1], l2 = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l2)); return Math.hypot(p[0] - a[0] - vx * t, p[1] - a[1] - vy * t); };
let T = { small: 0, smallHit: 0, all: 0, allHit: 0, marks: 0, falseM: 0 };
for (const [fr, name] of Object.entries(map)) {
  // (a name ending .json is the frame's own file, relative to dir)
  const js = name.endsWith('.json') ? name : fs.readdirSync(dir).find((f) => (!prefix || f.startsWith(prefix + '-')) && f.endsWith('-' + name + '-reforged.json'));
  const L = JSON.parse(fs.readFileSync(path.join(dir, js), 'utf8')).ledges.filter((l) => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) >= 4 && [l.a, l.b].some((p) => p[0] >= 0 && p[0] < 960 && p[1] >= 0 && p[1] < 540));
  const M = marks[fr] || [];
  let s = 0, sh = 0, a = 0, ah = 0, f = 0;
  for (const l of L) { const hit = M.some((m) => dseg(m, l.a, l.b) <= 20); a++; ah += hit; if (l.cls < 2) { s++; sh += hit; } }
  for (const m of M) if (!L.some((l) => dseg(m, l.a, l.b) <= 25)) f++;
  console.log(fr, name, 'small holds found', sh + '/' + s, 'all', ah + '/' + a, 'marks', M.length, 'false', f);
  T.small += s; T.smallHit += sh; T.all += a; T.allHit += ah; T.marks += M.length; T.falseM += f;
}
console.log('total: small holds found', T.smallHit + '/' + T.small, (100 * T.smallHit / T.small).toFixed(0) + '%', 'all', T.allHit + '/' + T.all, 'marks', T.marks, 'false', T.falseM, (100 * T.falseM / Math.max(1, T.marks)).toFixed(0) + '%');
