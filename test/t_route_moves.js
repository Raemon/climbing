'use strict';
// The survey of the way up (tools/survey/route.js) says which moves a body can make; this drives a body (test/drive.js,
// src/player.js) over the moves on the ways it finds, and counts how many the body really makes. The fastest way, and
// the ways with wall runs, jumps and other moves taken away, so that every kind of move is tried. It reports and does
// not fail: where the body and the survey disagree, the survey is wrong (or the driver is too simple; it says which
// move, so it can be looked at). ONLY=kind,kind  BANS='a,b;c'  R=metres  TRACE=1 (wall runs, step by step)
// usage: node test/t_route_moves.js [world] [seed]    VERBOSE=1 for every move
const G = require('../tools/survey/gen'), RT = require('../tools/survey/route');
G.load();
const D = require('./drive'), { PA, run, aimAt } = require('./harness');
const world = process.argv[2] || 'fells', seed = +process.argv[3] || 1013, VERBOSE = !!process.env.VERBOSE;
const T = G.make(world, seed), tiles = new G.Tiles(T);
const tally = {}, fails = [];
const count = (k, ok, what) => { const t = (tally[k] = tally[k] || { tried: 0, ok: 0 }); t.tried++; if (ok) t.ok++; else fails.push(k + ': ' + what); if (VERBOSE) console.log(' ', ok ? 'ok  ' : 'FAIL', k, what); };
const seen = new Set();

function tryWay(ban) {
  const res = RT.analyse(T, tiles, { ban, r: +process.env.R || undefined, reach: +process.env.REACH || undefined }), g = res.graph, { X, Y, Z, E, NS, world: W } = g;
  console.log('way without', ban.join(',') || 'nothing', ':', res.reached ? 'reached' : 'not reached', res.seconds, 's');
  const es = g.pathEdges;
  for (let q = 0; q < es.length; q++) {
    const e = es[q], a = E.from[e], b = E.to[e], kind = RT.KINDS[E.kind[e]];
    if (kind === 'walk' || kind === 'step' || kind === 'crawl') continue;
    const key = kind + ':' + a + ':' + b;
    if (process.env.ONLY && !process.env.ONLY.split(',').includes(kind)) continue;
    if (kind !== 'climb') { if (seen.has(key)) continue; seen.add(key); }
    const dx = X[b] - X[a], dz = Z[b] - Z[a], L = Math.hypot(dx, dz) || 1, d = [dx / L, dz / L];
    const at = [X[a], Y[a], Z[a]].map((v) => v.toFixed(2)).join(',') + ' -> ' + [X[b], Y[b], Z[b]].map((v) => v.toFixed(2)).join(',');
    const catches = !!(E.mask[e] & (1 << RT.KINDS.indexOf('catch')));
    if (kind === 'jump') {
      const r = g.runUp(a, d[0], d[1]), mv = { o: [X[a] + d[0] * 0.25, Z[a] + d[1] * 0.25], d, y0: Y[a], y1: Y[b], s1: L - 0.55, s2: L + 1.5, run: r };
      let o = null, how = '';
      for (const [name, back, speed, shift] of [['from rest', Math.max(r, 0.3), 0, true], ['a walk', Math.max(Math.min(r, 1), 0.3), 0, false], ['a jog', Math.min(Math.max(r, 0.3), 1.2), 0, true], ['full speed carried in', Math.max(r, 0.3), PA.TUNE.runSpeed, true]]) {
        o = leap(g, a, b, d, L, back, speed, shift, catches); how = name;
        if (o.ok) break;
      }
      count(catches ? 'jump to a lip' : how === 'full speed carried in' && o.ok ? 'jump (only with speed carried in)' : 'jump', o.ok && how !== 'full speed carried in', at + ' run-up ' + r + ' gap ' + (L - 0.5).toFixed(2) + ': ' + (o.ok ? how + ', take-off at ' + o.v.toFixed(1) + ' m/s' : o.why));
    } else if (kind === 'vault' || kind === 'catch' || kind === 'kick') {
      const mv = { o: [X[a], Z[a]], d, y0: Y[a], y1: Y[b], s1: 0.25, run: g.runUp(a, d[0], d[1]) };
      let o = kind === 'vault' ? D.up(W, mv, 1.1, 0.7, 'walk', false) : kind === 'catch' ? D.pos.C(W, mv) : D.pos.K(W, mv);
      if (!o.ok && kind === 'vault') o = D.up(W, mv, 2, 0.7, 'walk', true);
      if (!o.ok && kind === 'kick') for (const at of [1.0, 1.6, 2.0, 2.4]) { o = D.up(W, mv, Math.min(mv.run, 4), at, 'run', true); if (o.ok) break; }
      if (!o.ok && o.res) o.why += ' (' + o.res.events.map((q) => q.type).filter((q) => q !== 'step').join(',') + ')';
      count(kind, o.ok, at + ' ' + o.why);
    } else if (kind === 'drop') {
      if (a >= NS) continue;
      const mv = { o: [X[a] + d[0] * 0.25, Z[a] + d[1] * 0.25], d, y0: Y[a], y1: Y[b], s1: -0.3 };
      const o = D.jump(W, mv, 0.6, 'walk', { at: -9, ctrl: (time, w, p) => { if (p.pos.y < Y[a] - 0.6) w.mz = 0; } });
      count('drop', o.ok, at + ' ' + o.why);
    } else if (kind === 'wallrun') {
      const u = Math.abs(dx) >= Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)], runs = E.aux[e];
      const along = dx * u[0] + dz * u[1], mv = { o: [X[a] + u[0] * 0.25, Z[a] + u[1] * 0.25], d: u, y0: Y[a], y1: Y[b], s1: along - 0.8, run: g.runUp(a, u[0], u[1]) };
      let o = null, how = '';
      if (runs === 1) { o = D.pos.WR(W, mv); how = 'one wall'; } else {
        // (which side the first wall is on: the frame's t axis is (-dz, dx))
        const c = g.cellAt(X[a], Z[a]), i = c % g.nx, j = (c / g.nx) | 0;
        for (const side of [1, -1]) {
          const sx = -u[1] * side, sz = u[0] * side;
          if (!(g.wallAt(i + 2 * u[0] + sx, j + 2 * u[1] + sz, Y[a]) || g.wallAt(i + 2 * u[0] + 2 * sx, j + 2 * u[1] + 2 * sz, Y[a]) || g.wallAt(i + 3 * u[0] + sx, j + 3 * u[1] + sz, Y[a]))) continue;
          for (const past of [1.5, 2.2, 2.6, 3, 3.5, 4, 4.3, 4.6, 5, 5.5]) { for (const th of [0.6, 0.85, 1.1]) { o = wallLeap(g, a, b, u, [sx, sz], past, th); how = 'walls ' + runs + ', a jump off ' + past + ' m past the edge, turned ' + th; if (o.ok) break; } if (o.ok) break; }
          if (o && o.ok) break;
        }
        if (!o) o = { ok: false, why: 'no wall found beside the take-off' };
      }
      count(runs === 1 ? 'wallrun' : 'wallrun and a jump off', o.ok, at + ' ' + how + ' ' + o.why);
      if (o.ok && runs > 1) { const n = D.jump(W, mv, Math.min(4.5, mv.run || 4.5), 'run', { noWall: true }); count('the same gap by a jump alone (must fail)', !n.ok && !(n.pl.onGround && n.pl.pos.y > Y[a] - 1.5 && (n.pl.pos.x - X[a]) * u[0] + (n.pl.pos.z - Z[a]) * u[1] > along - 4), at); }
    } else if (kind === 'climb') {
      // the whole climb: from the ground, by its holds, over the top
      let q2 = q;
      while (q2 + 1 < es.length && RT.KINDS[E.kind[es[q2 + 1]]] === 'climb') q2++;
      const nodes = [E.from[es[q]]];
      for (let k = q; k <= q2; k++) nodes.push(E.to[es[k]]);
      q = q2;
      const foot = nodes[0], top = nodes[nodes.length - 1], hangs = nodes.filter((n) => n >= NS);
      const ck = 'climb:' + foot + ':' + top;
      if (seen.has(ck)) continue; seen.add(ck);
      if (foot >= NS || top >= NS || !hangs.length || Y[top] < Y[foot]) { if (VERBOSE) console.log('  (a climb down or a part of one: not driven)', at); continue; }
      const h0 = hangs[0] - NS, dn = g.DN[g.HKEY[h0] & 3], face = [-dn[0], -dn[1]];
      const holds = hangs.map((n) => [g.HPX[n - NS], g.HY[n - NS], g.HPZ[n - NS]]);
      const mv = { o: [X[foot], Z[foot]], d: face, y0: Y[foot], y1: Y[top], s1: 0.25, face: 0.25, holds };
      const o = climbFrom(W, mv), rise = (Y[top] - Y[foot]).toFixed(2);
      count('climb', o.ok, [X[foot], Y[foot], Z[foot]].join(',') + ' up ' + rise + ' m by ' + holds.length + ' holds: ' + (o.ok ? o.secs.toFixed(1) + ' s (the survey says ' + es.slice(q - (nodes.length - 2), q + 1).reduce((s, e2) => s + E.cost[e2], 0).toFixed(1) + ')' : o.why));
    }
  }
  return res;
}

// a jump from a to b: from `back` metres behind the edge on whatever ground is there, W held (Shift too, or not), a
// jump at the edge, braking in the air once over the landing
function leap(g, a, b, d, L, back, speed, shift, grab) {
  const { X, Y, Z, world: W } = g, pl = new PA.Player(W), yaw = Math.atan2(-d[0], -d[1]);
  const sx = X[a] - d[0] * back, sz = Z[a] - d[1] * back, c = g.cellAt(sx, sz), f = c < 0 ? -1e9 : g.floorY(c, Y[a] + 1.2), gy = f < Y[a] - 1.5 ? Y[a] : f;
  pl.reset({ x: sx, y: gy + 0.02, z: sz, yaw });
  if (speed) { pl.vel.x = d[0] * speed; pl.vel.z = d[1] * speed; pl.momentum = 1; }
  let jt = -1, v = 0;
  const on = (p) => p.onGround && Math.abs(p.pos.y - Y[b]) < 0.3 && Math.hypot(p.pos.x - X[b], p.pos.z - Z[b]) < 0.95;
  run(pl, 6, (t, w, p) => {
    const s = (p.pos.x - X[a]) * d[0] + (p.pos.z - Z[a]) * d[1];
    w.yaw = yaw; w.pitch = grab ? 0.3 : 0; w.mz = 1; w.mx = 0; w.run = shift; w.jump = false; w.grab = [false, false];
    if (jt < 0 && (s > 0.38 || (!p.onGround && s > -0.4 && t > 0.1))) { jt = t; v = Math.hypot(p.vel.x, p.vel.z); }
    if (jt >= 0 && t - jt < 0.4) w.jump = true;
    if (jt >= 0 && grab && t - jt > 0.12) w.grab = [true, true];
    if (jt >= 0 && !grab && !p.onGround && s > L - 0.15) w.mz = -1;
    if (jt >= 0 && p.onGround && t - jt > 0.2) w.mz = 0;
    if (jt >= 0 && t - jt > 0.3 && (on(p) || p.mode === 'dead' || p.pos.y < Math.min(Y[a], Y[b]) - 2.5 || (p.onGround && p.mode === 'loco' && t - jt > 1.2))) return 'stop';
  });
  return { ok: on(pl) && pl.mode !== 'dead', v, why: pl.mode + ' at ' + [pl.pos.x, pl.pos.y, pl.pos.z].map((q) => q.toFixed(2)).join(',') };
}

// a run along a wall beside the take-off, a jump at the edge onto it, a jump off it `past` metres on, turned th toward
// the other side until a second wall is run along (as test/t_fells.js crosses the Vents), W held to the landing
function wallLeap(g, a, b, u, side, past, th) {
  const { X, Y, Z, world: W } = g, pl = new PA.Player(W), back = Math.min(4.5, Math.max(1, g.runUp(a, u[0], u[1])));
  const yawOf = (t) => Math.atan2(-(u[0] * Math.cos(t) - side[0] * Math.sin(t)), -(u[1] * Math.cos(t) - side[1] * Math.sin(t)));
  pl.reset({ x: X[a] - u[0] * back, y: Y[a] + 0.02, z: Z[a] - u[1] * back, yaw: yawOf(0) });
  pl.vel.x = u[0] * PA.TUNE.runSpeed; pl.vel.z = u[1] * PA.TUNE.runSpeed; pl.momentum = 1;
  let a0 = -1, a1 = -1, runs = 0, turned = false, was = false;
  // (over: standing on the far side, within 4 m of where the survey lands and no lower than a stride under it)
  const far = (X[b] - X[a]) * u[0] + (Z[b] - Z[a]) * u[1];
  const on = (p) => p.onGround && p.pos.y > Math.min(Y[a], Y[b]) - 0.6 && (p.pos.x - X[a]) * u[0] + (p.pos.z - Z[a]) * u[1] > far - 4 && Math.hypot(p.pos.x - X[b], p.pos.z - Z[b]) < 5;
  const res = run(pl, 6, (t, w, p) => {
    const s = (p.pos.x - X[a]) * u[0] + (p.pos.z - Z[a]) * u[1];
    if (p.mode === 'wallrun' && !was) runs++;
    was = p.mode === 'wallrun';
    if (s > past && runs < 2) turned = true;
    if (runs >= 2) turned = false;
    w.yaw = yawOf(turned ? th : 0); w.pitch = 0; w.mz = 1; w.mx = 0; w.run = true; w.jump = false;
    if (a0 < 0 && s > 0.2) a0 = t;
    if (a0 >= 0 && t - a0 < 0.15) w.jump = true;
    if (a1 < 0 && s > past && runs >= 1) a1 = t;
    if (a1 >= 0 && t - a1 < 0.12) w.jump = true;
    if (a0 >= 0 && t - a0 > 0.3 && (p.onGround || p.mode === 'dead' || p.pos.y < Y[a] - 4)) return 'stop';
  });
  if (process.env.TRACE) console.log('     past', past, 'th', th, res.events.filter((e) => e.type !== 'step').map((e) => e.type + '@' + e.t.toFixed(2)).join(' '), 'ends', pl.mode, [pl.pos.x, pl.pos.y, pl.pos.z].map((q) => q.toFixed(1)).join(','), res.log.filter((q, i) => i % 12 === 0).map((q) => q.x.toFixed(1) + '/' + q.z.toFixed(1) + '/' + (q.y - 1.62).toFixed(1) + q.mode[0]).join(' '));
  return { ok: on(pl) && pl.mode !== 'dead', why: pl.mode + ' at ' + [pl.pos.x, pl.pos.y, pl.pos.z].map((q) => q.toFixed(2)).join(',') + ' after ' + runs + ' wall runs, landing ' + Math.hypot(pl.pos.x - X[b], pl.pos.z - Z[b]).toFixed(1) + ' m from the survey\'s (' + res.events.map((e) => e.type).filter((e) => e !== 'step').join(',') + ')' };
}

// from standing at the foot: both hands to the first hold (a jump for it where it is out of reach), then hand over hand
function climbFrom(W, mv) {
  const F = D.frame(mv), q = mv.holds[0], high = q[1] - mv.y0 > 2.2;
  const pl = D.body(W, F, mv.face - 0.34, 0, mv.y0, 0);
  pl.gripMode = 'toggle';
  let jumped = -1;
  run(pl, 2.5, (t, w, b) => {
    aimAt(b, w, q[0], q[1] + 0.02, q[2]); w.grab = [false, false]; w.jump = false; w.mz = 0;
    if (b.mode === 'hang' && b.hands[0].state === 'grip' && b.hands[1].state === 'grip') return 'stop';
    if (high) {
      if (t > 0.2 && jumped < 0) jumped = t;
      if (jumped >= 0 && t - jumped < 0.3) w.jump = true;
      if (jumped >= 0 && t - jumped > 0.1) { const k = Math.floor((t - jumped) / 0.12) % 2; w.grab = [b.hands[0].state !== 'grip' && k === 0, b.hands[1].state !== 'grip' && k === 1]; }
    } else { const k = Math.floor(t / 0.3) % 2, on = t % 0.3 < 0.05 && t > 0.2; w.grab = [on && k === 0 && b.hands[0].state !== 'grip', on && k === 1 && b.hands[1].state !== 'grip']; }
  });
  if (pl.mode !== 'hang') return { ok: false, why: 'could not get on (first hold ' + (q[1] - mv.y0).toFixed(2) + ' m up): ' + pl.mode };
  const t0 = pl.time, res = D.climb(W, mv, pl, 90);
  const ok = D.landed(pl, F, mv);
  const hi = Math.max(pl.pos.y, ...pl.hands.filter((h) => h.state === 'grip').map((h) => h.hold.y));
  return { ok, secs: pl.time - t0, why: ok ? '' : pl.mode + ' at height ' + (hi - mv.y0).toFixed(2) + ' of ' + (mv.y1 - mv.y0).toFixed(2) + ' after ' + (pl.time - t0).toFixed(0) + ' s, stamina ' + pl.stamina.toFixed(2) };
}

const t0 = Date.now();
for (const ban of (process.env.BANS ? process.env.BANS.split(';').map((q) => q.split(',').filter(Boolean)) : [[], ['wallrun'], ['jump'], ['wallrun', 'kick'], ['catch', 'vault']])) tryWay(ban);
console.log(Object.entries(tally).map(([k, v]) => k + ' ' + v.ok + '/' + v.tried).join(' | '));
for (const f of fails) console.log('  FAILED', f);
console.log('time', ((Date.now() - t0) / 1000).toFixed(0), 's');
