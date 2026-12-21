// cw_gaps.js — a body driven over the Causeway's gaps near the way, with the game's physics: does a hop go from a
// stand, and does a wide gap ask for a run (a walk fails, Shift from 2 m back goes)?
//   node tools/survey/causeway.js fells <seed> --gaps g.json; node tools/survey/cw_gaps.js fells <seed> g.json [metres from the way: 12]
// Each pair's narrowest gap (causeway.js), both ways over it, past the shallow zone (18 m up the bench) and between tops
// within a metre of each other (a greater step is a climb or a drop, not a leap). hop (under 1.9 m): from 0.5 m back at a walk, no Shift.
// wide (2.4 m or more): a walk from 3 m back, and Shift from 2 m back. Landed: on the far top, standing, within 0.6 m
// under its edge's height (a catch and pull-up counts).
'use strict';
const path = require('path'), G = require('./gen');
const [world, seedS, file, nearS] = process.argv.slice(2), seed = +seedS, near = +(nearS || 12);
const PA = G.load();
require(path.join(G.ROOT, 'src', 'region.js'));
const D = require(path.join(G.ROOT, 'test', 'drive.js'));
const T = G.make(world, seed), R = new PA.Region(seed, 'fells', { T });
const pairs = JSON.parse(require('fs').readFileSync(file, 'utf8')).filter((p) => p.way <= near && p.at >= 18 && Math.abs(p.y1 - p.y0) <= 1 && (p.g < 1.9 || (p.g >= 2.4 && p.g <= +(process.env.CW_WIDE_MAX || 9))));
const tally = {};
const fails = [];
for (const p of pairs) {
  const kind = p.g < 1.9 ? 'hop' : 'wide';
  for (const back of [false, true]) {
    // (p.x, p.z: the edge of the near top; back: from the far top's edge the other way)
    const d = back ? [-p.d[0], -p.d[1]] : p.d, o = back ? [p.x + p.d[0] * (p.g + 0.1), p.z + p.d[1] * (p.g + 0.1)] : [p.x, p.z], y1 = back ? p.y0 : p.y1;
    R.update(o[0], o[1], Infinity, 24);
    const go = (backM, how) => {
      // (the body set on the highest ground of its run-up, or it starts inside the rock)
      let y0 = -Infinity;
      for (let t = 0.2; t <= backM + 0.6; t += 0.2) y0 = Math.max(y0, R.groundAt(o[0] - d[0] * t, o[1] - d[1] * t));
      const mv = { o, d, y0, y1, s1: p.g }, F = D.frame(mv);
      const r = D.jump(R.world, mv, backM, how, { secs: 4, grab: true, ctrl: (t, w, b, s) => { if (b.onGround && s > mv.s1 + 0.2) w.mz = 0; } });
      const s = F.s(r.pl.pos.x, r.pl.pos.z);
      // (over: standing on the far top, or hanging from its lip)
      return r.pl.mode !== 'dead' && ((r.pl.onGround && s > mv.s1 && r.pl.pos.y > y1 - 0.6) || (r.pl.mode === 'hang' && s > mv.s1 - 0.8));
    };
    // (a full run-up: Shift from as far back as the top goes, up to 5 m: until the ground behind falls or rises a metre)
    let room = 0;
    for (let t = 0.3; t <= 5.3; t += 0.25) { if (Math.abs(R.groundAt(o[0] - d[0] * t, o[1] - d[1] * t) - (back ? p.y1 : p.y0)) > 1) break; room = t - 0.3; }
    // (a wide gap is driven only from a take-off with 2 m of top behind it: from a sliver the body starts over the cleft)
    if (kind === 'wide' && room < 2) { const k = 'wide with under 2 m of run-up there (not driven)'; tally[k] = tally[k] || [0, 0]; tally[k][1]++; continue; }
    if (kind === 'hop' && room < 0.5) continue;
    const tests = kind === 'hop' ? [['walk 0.5', go(0.5, 'walk'), true]] : [['walk 3', go(Math.min(3, room), 'walk'), false], ['Shift 2', go(2, 'jog'), true], ['Shift full (' + room.toFixed(1) + ' m)', go(room, 'jog'), true]];
    for (const [name, got, want] of tests) {
      const key = kind + ' ' + name.replace(/ \(.*\)/, '') + (want ? ' goes' : ' fails');
      tally[key] = tally[key] || [0, 0];
      tally[key][1]++;
      if (got === want) tally[key][0]++;
      else if (fails.length < 12) fails.push(kind + ' ' + p.g.toFixed(1) + ' m dh ' + (y1 - (back ? p.y1 : p.y0)).toFixed(1) + ' (' + (back ? 'back' : 'on') + ') at ' + o.map((v) => v.toFixed(1)).join(',') + ' ' + name + (want ? ' failed' : ' went'));
    }
  }
}
console.log(world + ':' + seed + ' gaps within ' + near + ' m of the way: ' + Object.entries(tally).map(([k, v]) => k + ' ' + v[0] + '/' + v[1]).join(', '));
for (const f of fails) console.log('  ' + f);
