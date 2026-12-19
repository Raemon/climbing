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
function body(PA, res, kind, v, from, to) {
  const g = res.graph, pts = res.pts, W = g.world, pl = new PA.Player(W), n = pts.length;
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  // (from, to: only a part of the way, from one point of it until another is passed)
  const k0 = from || 0, kEnd = to === undefined ? n - 2 : to, stuck = to === undefined ? STUCK : 6;
  pl.reset({ x: pts[k0].x, y: pts[k0].y + 0.05, z: pts[k0].z, yaw: yawTo(pts[k0 + 1].x - pts[k0].x, pts[k0 + 1].z - pts[k0].z) });
  if (kind === 'B') pl.gripMode = 'toggle';
  const inp = { mx: 0, mz: 0, run: false, jump: false, jumpPressed: false, crouch: false, crouchPressed: false, grab: [false, false], grabPressed: [false, false], yaw: pl.yaw, pitch: 0 };
  let k = k0, best = pts[k0].m, bestT = 0, bestY = pts[k0].y, t = 0, yaw = pl.yaw, slow = 0, jumpT = -9, lastJump = -9, hangT = 0;
  const press = [false, false];
  while (t < CAP) {
    // where on the line the body is: the nearest point a little way on from where it was, at about its own height
    let bk = k, bd = 1e9;
    for (let q = k; q < Math.min(n, k + 80); q++) { const d = Math.hypot(pts[q].x - pl.pos.x, pts[q].z - pl.pos.z) + 2 * Math.abs(pts[q].y - pl.pos.y); if (d < bd) { bd = d; bk = q; } }
    if (bd < 4) k = bk;
    if (pts[k].m > best + 0.25) { best = pts[k].m; bestT = t; }
    if (pl.pos.y > bestY && pl.onGround) bestY = pl.pos.y;
    if (pl.mode === 'dead' || t - bestT > stuck || k >= kEnd) break;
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
  const total = pts[n - 1].m || 1, top = res.summit[1], done = k >= kEnd;
  return { kind, done, along: best / total, high: Math.max(bestY, pts[k].y) / top, seconds: Math.round(done ? t : bestT), end: done ? 'summit' : pl.mode === 'dead' ? 'dead' : t >= CAP ? 'out of time' : 'stuck', by: done ? null : (pts[q].kind || 'walk'), stretch: res.legs.length ? stretchAt(res, pts[k].s) : '', at: [pts[k].x, pts[k].y, pts[k].z].map((x) => Math.round(x * 10) / 10) };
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
// Spell by spell: the way cut at each run of moves that are not walking (named by the kind most of its seconds are),
// a fresh body of each kind stood on the walking ground before it (3 m back at most) and let go until it is on the
// walking ground after it. Three of each kind; a spell is passed by a kind if any of the three gets through.
// A passes: it asks nothing but running and jumping. Only B: it asks for climbing. Neither: something read.
function spells(res) {
  const PA = G.load(), pts = res.pts, n = pts.length, out = { n: 0, A: 0, B: 0, onlyB: 0, neither: 0, byKind: {}, list: [] };
  if (!pts || n < 3) return null;
  const vs = [0, 3, 6].map((i) => ({ ahead: 3 + (i % 4) * 0.7, edge: 0.35 + ((i * 3) % 8) * 0.07, stall: 0.12 + ((i * 5) % 8) * 0.04, hold: 0.25 + (i % 3) * 0.1, beat: 0.9 + (i % 4) * 0.15 }));
  for (let i = 0; i < n - 1; i++) {
    if (WALKING[pts[i].kind]) continue;
    let e = i;
    const secs = {};
    while (e < n - 1 && !WALKING[pts[e].kind]) { secs[pts[e].kind] = (secs[pts[e].kind] || 0) + (pts[e + 1].s - pts[e].s); e++; }
    let j = i;
    while (j > 0 && WALKING[pts[j - 1].kind] && pts[i].m - pts[j].m < 3) j--;
    // (until it stands a little way on along the walking ground after the spell)
    let to = e;
    while (to < n - 2 && WALKING[pts[to].kind] && pts[to].m - pts[e].m < 1) to++;
    const kind = Object.keys(secs).sort((a, b) => secs[b] - secs[a])[0], kinds = Object.keys(secs);
    const pass = { A: 0, B: 0 };
    for (const k of ['A', 'B']) { for (const v of vs) if (body(PA, res, k, v, j, to).done) pass[k]++; if (k === 'A' && pass.A === vs.length) { pass.B = pass.A; break; } }
    const who = pass.A ? 'A' : pass.B ? 'onlyB' : 'neither', bk = (out.byKind[kind] = out.byKind[kind] || { n: 0, A: 0, onlyB: 0, neither: 0 });
    out.n++; bk.n++; bk[who]++; out[who === 'A' ? 'A' : who]++; if (pass.A || pass.B) out.B++;
    out.list.push({ kind, kinds, at: [pts[i].x, pts[i].y, pts[i].z].map((x) => Math.round(x * 10) / 10), share: Math.round((pts[i].m / (pts[n - 1].m || 1)) * 100) / 100, seconds: Math.round((pts[e].s - pts[i].s) * 10) / 10, A: pass.A, B: pass.B, who, stretch: stretchAt(res, pts[i].s) });
    i = e - 1;
  }
  return out;
}
const spellLine = (sp) => (sp ? sp.n + ' spells: A passes ' + sp.A + ', only B ' + sp.onlyB + ', neither ' + sp.neither + ' (' + Object.entries(sp.byKind).filter(([, b]) => b.neither).map(([k, b]) => k + ' ' + b.neither + '/' + b.n).join(', ') + ')' : '');
const line = (nv) => (nv ? ['A', 'B'].map((k) => k + ' ' + Math.round(nv[k].median * 100) + '% (best ' + Math.round(nv[k].best * 100) + '%) ' + (nv[k].stoppedBy === 'summit' ? 'summit' : nv[k].end + ' at ' + nv[k].stoppedBy + ', ' + nv[k].stretch)).join(' | ') : 'no way to follow');

module.exports = { naive, line, body, spells, spellLine };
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
  const t2 = Date.now(), sp = spells(res);
  console.log('  spell by spell (a fresh body before each):', spellLine(sp));
  for (const k in sp.byKind) console.log('      ', k.padEnd(8), sp.byKind[k].n, 'spells: A passes', sp.byKind[k].A, '| only B', sp.byKind[k].onlyB, '| neither', sp.byKind[k].neither);
  if (process.env.VERBOSE) for (const q of sp.list) console.log('        ', q.who.padEnd(8), q.kind.padEnd(8), q.kinds.join('+').padEnd(20), q.seconds + ' s', q.stretch, q.at.join(','), 'A ' + q.A + '/3 B ' + q.B + '/3');
  console.log('  time: the way', ((t1 - t0) / 1000).toFixed(0), 's, the bodies', ((t2 - t1) / 1000).toFixed(0), 's, spell by spell', ((Date.now() - t2) / 1000).toFixed(0), 's');
}
