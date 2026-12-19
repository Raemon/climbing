// naive.js — the player who has learnt one trick. Bodies with the game's own physics (src/player.js) that know only
// this: hold forward and run, steering along the fastest way's line a few metres ahead; press jump when stopped by
// something or on coming to an edge. Two kinds, eight of each with small differences in timing:
//   A  runs and jumps only: whatever the game does by itself for a body that runs and jumps at a wall (catch, pull
//      over, kick, a run along a wall), and no climbing by the hands;
//   B  the same, with its hands out in the air, and once they are on rock it keeps holding forward, looking up, and
//      sends the lower hand up again and again (so it climbs what can be climbed straight up).
// For each: how far along the way and how high it gets before it is dead or has got no further for 10 s, how long
// that took, and what stopped it (the kind of the fastest way's move at that place, and the stretch).
// A world that A gets far up asks little; where B gets through and A does not, it asks for climbing; where neither
// does, it asks for something read.
//   node tools/survey/naive.js <world> <seed>
'use strict';
const path = require('path');
const G = require('./gen'), Route = require('./route');
const DT = 1 / 120, STUCK = 10, CAP = 420;
const WALKING = { walk: 1, step: 1 };

// one body: kind 'A' or 'B', v: its timing (ahead: metres looked ahead along the line; edge: how far off an edge it
// jumps; stall: how long stopped before it jumps; hold: how long it holds the jump)
function body(PA, res, kind, v) {
  const g = res.graph, pts = res.pts, W = g.world, pl = new PA.Player(W), n = pts.length;
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  pl.reset({ x: pts[0].x, y: pts[0].y + 0.05, z: pts[0].z, yaw: yawTo(pts[1].x - pts[0].x, pts[1].z - pts[0].z) });
  if (kind === 'B') pl.gripMode = 'toggle';
  const inp = { mx: 0, mz: 0, run: false, jump: false, jumpPressed: false, crouch: false, crouchPressed: false, grab: [false, false], grabPressed: [false, false], yaw: pl.yaw, pitch: 0 };
  let k = 0, best = 0, bestT = 0, bestY = pts[0].y, t = 0, yaw = pl.yaw, slow = 0, jumpT = -9, lastJump = -9, hangT = 0;
  const press = [false, false];
  while (t < CAP) {
    // where on the line the body is: the nearest point a little way on from where it was, at about its own height
    let bk = k, bd = 1e9;
    for (let q = k; q < Math.min(n, k + 80); q++) { const d = Math.hypot(pts[q].x - pl.pos.x, pts[q].z - pl.pos.z) + 2 * Math.abs(pts[q].y - pl.pos.y); if (d < bd) { bd = d; bk = q; } }
    if (bd < 4) k = bk;
    if (pts[k].m > best + 0.25) { best = pts[k].m; bestT = t; }
    if (pl.pos.y > bestY && pl.onGround) bestY = pl.pos.y;
    if (pl.mode === 'dead' || t - bestT > STUCK || k >= n - 2) break;
    // steer at the line a few metres ahead
    let a = k;
    while (a + 1 < n && pts[a].m - pts[k].m < v.ahead) a++;
    const dx = pts[a].x - pl.pos.x, dz = pts[a].z - pl.pos.z;
    if (Math.hypot(dx, dz) > 0.6) yaw = yawTo(dx, dz);
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    // jump: stopped by something, or at an edge (the ground a stride ahead more than a step down)
    const sp = Math.hypot(pl.vel.x, pl.vel.z);
    slow = pl.onGround && sp < 1.2 ? slow + DT : 0;
    let edge = false;
    if (pl.onGround) { const c = g.cellAt(pl.pos.x + fx * v.edge, pl.pos.z + fz * v.edge); edge = c >= 0 && g.floorY(c, pl.pos.y + 0.3) < pl.pos.y - 0.6; }
    if (pl.onGround && t - lastJump > 0.5 && (slow > v.stall || edge)) { jumpT = t; lastJump = t; slow = 0; }
    const jump = t - jumpT < v.hold;
    press[0] = press[1] = false;
    let pitch = 0;
    if (kind === 'B') {
      if (pl.mode === 'hang') {
        // hands on rock: forward held, looking up the face; the lower hand let go and sent up again, over and over
        hangT += DT; pitch = 0.75;
        yaw = Math.atan2(pl.hn.x, pl.hn.z);
        const lo = pl.hands[0].state !== 'grip' ? 0 : pl.hands[1].state !== 'grip' ? 1 : pl.hands[0].hold.y <= pl.hands[1].hold.y ? 0 : 1, ph = hangT % v.beat;
        if (ph < 0.05 || (ph > v.beat * 0.35 && ph < v.beat * 0.35 + 0.05) || (ph > v.beat * 0.6 && ph < v.beat * 0.6 + 0.05 && pl.hands[lo].state === 'free')) press[lo] = true;
      } else {
        hangT = 0;
        // in the air: hands out, now one, now the other
        if (!pl.onGround && pl.mode === 'loco') { pitch = 0.4; const q = Math.floor(t / 0.1) % 2; press[q] = t % 0.1 < 0.05; }
      }
    }
    inp.mx = 0; inp.mz = 1; inp.run = true; inp.yaw = yaw; inp.pitch = pitch;
    inp.jumpPressed = jump && !inp.jump; inp.jump = jump;
    for (let h = 0; h < 2; h++) { inp.grabPressed[h] = press[h] && !inp.grab[h]; inp.grab[h] = press[h]; }
    pl.tick(DT, inp);
    pl.events.length = 0;
    t += DT;
  }
  // what stopped it: the fastest way's next move that is not walking, from where it got to
  let q = k;
  while (q < n - 1 && WALKING[pts[q].kind] && pts[q].m - pts[k].m < 6) q++;
  const total = pts[n - 1].m || 1, top = res.summit[1], done = k >= n - 2;
  return { kind, along: best / total, high: Math.max(bestY, pts[k].y) / top, seconds: Math.round(done ? t : bestT), end: done ? 'summit' : pl.mode === 'dead' ? 'dead' : t >= CAP ? 'out of time' : 'stuck', by: done ? null : (pts[q].kind || 'walk'), stretch: res.legs.length ? stretchAt(res, pts[k].s) : '', at: [pts[k].x, pts[k].y, pts[k].z].map((x) => Math.round(x * 10) / 10) };
}
const stretchAt = (res, s) => { let st = res.legs[0].stretch; for (const L of res.legs) if (L.at <= s + 1e-6) st = L.stretch; return st; };

// eight of each kind over the fastest way of a result of route.js; for each kind the best, the median, and what stops most
function naive(res, opts) {
  const PA = G.load(), out = { bodies: [] }, N = (opts && opts.n) || 8;
  if (!res.pts || res.pts.length < 3) return null;
  for (const kind of ['A', 'B']) {
    const bs = [];
    for (let i = 0; i < N; i++) bs.push(body(PA, res, kind, { ahead: 3 + (i % 4) * 0.7, edge: 0.35 + ((i * 3) % 8) * 0.07, stall: 0.12 + ((i * 5) % 8) * 0.04, hold: 0.25 + (i % 3) * 0.1, beat: 0.9 + (i % 4) * 0.15 }));
    out.bodies.push(...bs);
    const s = bs.slice().sort((p, q) => p.along - q.along), med = s[Math.floor((N - 1) / 2)], top = s[N - 1], tally = {};
    for (const b of bs) { const key = b.end === 'summit' ? 'summit' : b.end + ' at a ' + b.by + ' in ' + b.stretch; tally[key] = (tally[key] || 0) + 1; }
    const r2 = (x) => Math.round(x * 100) / 100;
    out[kind] = { best: r2(top.along), bestHigh: r2(top.high), bestSeconds: top.seconds, median: r2(med.along), medianHigh: r2(med.high), medianSeconds: med.seconds, stoppedBy: med.end === 'summit' ? 'summit' : med.by, stretch: med.stretch, end: med.end, dead: bs.filter((b) => b.end === 'dead').length, stops: Object.entries(tally).sort((p, q) => q[1] - p[1]).map(([k2, c]) => c + ' ' + k2) };
  }
  return out;
}
const line = (nv) => (nv ? ['A', 'B'].map((k) => k + ' ' + Math.round(nv[k].median * 100) + '% (best ' + Math.round(nv[k].best * 100) + '%) ' + (nv[k].stoppedBy === 'summit' ? 'summit' : nv[k].end + ' at ' + nv[k].stoppedBy + ', ' + nv[k].stretch)).join(' | ') : 'no way to follow');

module.exports = { naive, line, body };
if (require.main === module) {
  const [world, seed] = process.argv.slice(2), t0 = Date.now();
  G.load();
  const T = G.make(world, +seed), res = Route.analyse(T, new G.Tiles(T), {}), t1 = Date.now(), nv = naive(res);
  console.log(world, seed, 'the fastest way:', res.reached ? 'reaches the summit' : 'does not reach the summit', res.seconds, 's,', res.metres, 'm');
  for (const k of ['A', 'B']) {
    const o = nv[k];
    console.log(' ', k, k === 'A' ? '(runs and jumps)' : '(and climbs straight up)', 'median', Math.round(o.median * 100) + '% of the way,', Math.round(o.medianHigh * 100) + '% of the height, in', o.medianSeconds, 's; best', Math.round(o.best * 100) + '% /', Math.round(o.bestHigh * 100) + '% in', o.bestSeconds, 's;', o.dead, 'of 8 dead');
    for (const s of o.stops) console.log('      ', s);
  }
  console.log('  time: the way', ((t1 - t0) / 1000).toFixed(0), 's, the bodies', ((Date.now() - t1) / 1000).toFixed(0), 's');
}
