// crag.js — the cliffs on the fastest way, each as a climb for a body that tires: how high, how many places to rest on
// the line, the longest stretch between two of them, and whether the body's stamina lasts.
// On the hold graph of route.js. A hold is a rest if a whole hand goes on it (class 2, wider than two fingers): there
// a body with its feet on the rock gets its strength back (src/player.js updateStamina). Two bodies:
//   straight  takes the fastest line and never stops: the least stamina it has left on the way (under 0: it falls);
//   nonstop   takes whichever line leaves it most and never stops: what it has at the top, or that no line will do;
//   careful   takes whichever line leaves it most, and stops at every rest until it is fresh: what it has at the top,
//             or that no line gets it there.
// The drain is the game's: by the class of the holds in the hands, feet on a hold of the middle class, and the pull.
//   node tools/survey/crag.js <world> <seed> [--json]
'use strict';
const G = require('./gen'), Route = require('./route');
// (the drain a second: the hands' strain by class, feet on a middling hold, and the pull, less what two hands on get
// back: set against a driven body, which came up 12 m of the Fells in 25 s with half its stamina)
const STRAIN = [0.085, 0.048, 0.026], TWO = 1.5, FEET = +process.env.FEET || 0.42, PULL = 0.004, THROW = 0.25, REGEN = 0.027, STAND = 0.34;

// A body with the game's own physics sent up one cliff of the fastest way (as naive.js's B: forward held, looking up,
// the lower hand sent up again and again). careful: with both hands on whole-hand holds and its feet on the rock, or
// an elbow over a top, it stops until it is fresh. How it ends, the least stamina it had, how long it took.
const DT = 1 / 120;
function drive(PA, res, from, to, careful, beat) {
  const g = res.graph, pts = res.pts, pl = new PA.Player(g.world), n = pts.length, yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  pl.reset({ x: pts[from].x, y: pts[from].y + 0.05, z: pts[from].z, yaw: yawTo(pts[from + 1].x - pts[from].x, pts[from + 1].z - pts[from].z) });
  pl.gripMode = 'toggle';
  const inp = { mx: 0, mz: 0, run: false, jump: false, jumpPressed: false, crouch: false, crouchPressed: false, grab: [false, false], grabPressed: [false, false], yaw: pl.yaw, pitch: 0 };
  let k = from, best = pts[from].m, bestT = 0, t = 0, yaw = pl.yaw, slow = 0, jumpT = -9, lastJump = -9, hangT = 0, least = 1, rested = 0, exhausted = false;
  const press = [false, false];
  while (t < 240) {
    let bk = k, bd = 1e9;
    for (let q = k; q < Math.min(n, k + 80); q++) { const d = Math.hypot(pts[q].x - pl.pos.x, pts[q].z - pl.pos.z) + 2 * Math.abs(pts[q].y - pl.pos.y); if (d < bd) { bd = d; bk = q; } }
    if (bd < 4) k = bk;
    if (pts[k].m > best + 0.25) { best = pts[k].m; bestT = t; }
    if (pl.mode === 'hang') least = Math.min(least, pl.stamina);
    if (pl.exhausted) exhausted = true;
    if (pl.mode === 'dead' || t - bestT - rested > 8 || k >= to) break;
    let a = k;
    while (a + 1 < n && pts[a].m - pts[k].m < 3) a++;
    const dx = pts[a].x - pl.pos.x, dz = pts[a].z - pl.pos.z;
    if (Math.hypot(dx, dz) > 0.6) yaw = yawTo(dx, dz);
    slow = pl.onGround && Math.hypot(pl.vel.x, pl.vel.z) < 1.2 ? slow + DT : 0;
    if (pl.onGround && t - lastJump > 0.5 && slow > 0.2) { jumpT = t; lastJump = t; slow = 0; }
    const jump = t - jumpT < 0.3;
    press[0] = press[1] = false;
    let pitch = 0, rest = false;
    if (pl.mode === 'hang') {
      const H = pl.hands;
      rest = careful && pl.stamina < 0.9 && H[0].state === 'grip' && H[1].state === 'grip' && pl.drain > 0.005;
      hangT += DT; pitch = 0.75; yaw = Math.atan2(pl.hn.x, pl.hn.z);
      if (rest) rested += DT;
      else {
        const lo = H[0].state !== 'grip' ? 0 : H[1].state !== 'grip' ? 1 : H[0].hold.y <= H[1].hold.y ? 0 : 1, ph = hangT % beat;
        if (ph < 0.05 || (ph > beat * 0.35 && ph < beat * 0.35 + 0.05) || (ph > beat * 0.6 && ph < beat * 0.6 + 0.05 && H[lo].state === 'free')) press[lo] = true;
      }
    } else { hangT = 0; if (!pl.onGround && pl.mode === 'loco') { pitch = 0.4; const q = Math.floor(t / 0.1) % 2; press[q] = t % 0.1 < 0.05; } }
    inp.mx = 0; inp.mz = rest ? 0 : 1; inp.run = true; inp.yaw = yaw; inp.pitch = pitch;
    inp.jumpPressed = jump && !inp.jump; inp.jump = jump;
    for (let h = 0; h < 2; h++) { inp.grabPressed[h] = press[h] && !inp.grab[h]; inp.grab[h] = press[h]; }
    pl.tick(DT, inp); pl.events.length = 0; t += DT;
  }
  return { done: k >= to, end: k >= to ? 'up' : pl.mode === 'dead' ? 'dead' : exhausted ? 'spent' : 'stuck', least: Math.round(least * 100) / 100, seconds: Math.round(t), rested: Math.round(rested) };
}
// (three bodies of each kind, a little apart in timing: the best of them)
function driven(PA, res, from, to, careful) {
  let best = null;
  for (const beat of [0.9, 1.05, 1.2]) { const r = drive(PA, res, from, to, careful, beat); if (!best || (r.done && !best.done) || (r.done === best.done && r.least > best.least)) best = r; }
  return best;
}

function cliffs(world, seed) {
  const T = G.make(world, seed), tiles = new G.Tiles(T), res = Route.analyse(T, tiles, { reach: +process.env.REACH || undefined }), g = res.graph;
  const { NS, HY, HPX, HPZ, X, Y, Z, E, adj, order, pathEdges } = g, W = g.world, CL = 7, buf = [];
  // the class of the hold a hanging body's hands are on: 0 fingertips, 1 half the pads, 2 the whole hand (a rest);
  // half a class less for one only two fingers wide
  const cls = new Map();
  const classOf = (n) => {
    if (n < NS) return 2;
    let c = cls.get(n);
    if (c === undefined) {
      c = -1;
      const h = n - NS;
      for (const L of W.ledgesNear(HPX[h], HPZ[h], 0.05, buf, HY[h] - 0.02, HY[h] + 0.02)) {
        const e = L.alongZ ? HPX[h] : HPZ[h], t = L.alongZ ? HPZ[h] : HPX[h];
        if (Math.abs(L.y - HY[h]) < 0.02 && Math.abs(L.e - e) < 0.02 && t >= L.lo - 0.02 && t <= L.hi + 0.02) c = Math.max(c, L.len < 0.09 ? L.cls - 0.5 : L.cls);
      }
      if (c < 0) c = 0;
      cls.set(n, c);
    }
    return c;
  };
  const rest = (n) => n < NS || classOf(n) >= 2;
  // (a rest where the feet stand: rock a hand deep under the hold, a leg's length down: there the breath comes back as on the ground)
  const stood = new Map();
  const stands = (n) => {
    if (n < NS) return true;
    let v = stood.get(n);
    if (v === undefined) {
      v = false;
      const h = n - NS;
      for (const L of W.ledgesNear(HPX[h], HPZ[h], 0.4, buf, HY[h] - 1.9, HY[h] - 1.1)) if (!L.box.thin && L.cls === 2 && L.y >= HY[h] - 1.9 && L.y <= HY[h] - 1.1 && Math.hypot((L.alongZ ? L.e : (L.lo + L.hi) / 2) - HPX[h], (L.alongZ ? (L.lo + L.hi) / 2 : L.e) - HPZ[h]) < 0.7) v = true;
      stood.set(n, v);
    }
    return v;
  };
  // what an edge of the climb takes out of a body
  const drain = (e) => {
    const a = E.from[e], b = E.to[e];
    if (a < NS && b < NS) return 0;
    const c = Math.min(classOf(a), classOf(b)), s = STRAIN[Math.floor(Math.max(0, c))] * (c % 1 ? TWO : 1);
    return (s * FEET + (Y[b] > Y[a] ? PULL : 0)) * E.cost[e] + (E.cost[e] >= 8 ? THROW : 0);
  };
  const out = [];
  for (let i = 0; i < pathEdges.length; i++) {
    if (E.kind[pathEdges[i]] !== CL) continue;
    let j = i;
    while (j + 1 < pathEdges.length && E.kind[pathEdges[j + 1]] === CL) j++;
    const a = E.from[pathEdges[i]], b = E.to[pathEdges[j]], height = Y[b] - Y[a];
    if (height >= 3.2) {
      // the fastest line, never stopping
      let s = 1, least = 1, rests = 0, last = Y[a], longest = 0, secs = 0, tips = 0, holds = 0;
      for (let k = i; k <= j; k++) {
        const e = pathEdges[k], m = E.to[e];
        s -= drain(e); least = Math.min(least, s); secs += E.cost[e];
        if (m >= NS) { holds++; if (classOf(m) < 1) tips++; }
        if (rest(m)) { if (m >= NS) rests++; longest = Math.max(longest, (m >= NS ? HY[m - NS] : Y[m]) - last); last = m >= NS ? HY[m - NS] : Y[m]; }
      }
      // the line that leaves a body most: the most it can have on reaching each place; stopping at every rest until
      // it is fresh (careful), or never stopping (nonstop)
      const line = (stops) => {
        const best = new Map([[a, 1]]), wait = new Map([[a, 0]]), open = [a];
        while (open.length) {
          let q = 0;
          for (let k = 1; k < open.length; k++) if (best.get(open[k]) > best.get(open[q])) q = k;
          const n = open.splice(q, 1)[0], sn = best.get(n);
          if (n < NS && n !== a && Y[n] >= Y[b] - 0.6) return { s: sn, waited: wait.get(n) };
          const r = stops === 2 ? stands(n) : stops && rest(n), from = r ? 1 : sn, w = wait.get(n) + (r && n !== a ? (1 - sn) / (stands(n) ? STAND : REGEN) : 0);
          for (let p = adj[n]; p < adj[n + 1]; p++) {
            const e = order[p], m = E.to[e];
            if (E.kind[e] !== CL || Y[m] < Y[a] - 0.5 || Y[m] > Y[b] + 1.5 || Math.hypot(X[m] - X[a], Z[m] - Z[a]) > 12) continue;
            const sm = from - drain(e);
            if (sm <= 0.02 || sm <= (best.has(m) ? best.get(m) : -1)) continue;
            if (!best.has(m)) open.push(m);
            best.set(m, sm); wait.set(m, w);
          }
        }
        return null;
      };
      // (the careful body stops only where its feet stand, if such a line will do; else wherever a whole hand goes)
      const care = line(2) || line(true), non = line(false), top = care ? 1 : -1, topS = care ? care.s : -1, waited = care ? care.waited : 0;
      // the same cliff by a body with the game's physics: from the ground before it to the ground after
      let p0 = 0, p1 = res.pts.length - 1;
      for (let q = 0; q < res.pts.length; q++) { if (res.pts[q].e === pathEdges[i]) p0 = q; if (res.pts[q].e === pathEdges[j]) p1 = Math.min(res.pts.length - 1, q + 2); }
      while (p0 > 0 && res.pts[p0].m - res.pts[p0 - 1].m < 3 && res.pts[p0 - 1].kind === 'walk' && res.pts[i].m - res.pts[p0 - 1].m < 3) p0--;
      const PA = G.load(), dS = driven(PA, res, p0, p1, false), dC = driven(PA, res, p0, p1, true);
      out.push({ at: [Math.round(X[a]), Math.round(Y[a] * 10) / 10, Math.round(Z[a])], toward: [Math.round((X[b] - X[a]) * 10) / 10, Math.round((Z[b] - Z[a]) * 10) / 10], stretch: T.placeAt(X[a], Y[a], Z[a]), height: Math.round(height * 10) / 10, seconds: Math.round(secs), holds, tips, rests, longest: Math.round(longest * 10) / 10, straight: Math.round(least * 100) / 100, nonstop: non ? Math.round(non.s * 100) / 100 : null, careful: top < 0 ? null : Math.round(topS * 100) / 100, resting: Math.round(waited), bodyStraight: dS, bodyCareful: dC });
    }
    i = j;
  }
  return { world, seed, top: T.summit.y, reached: res.reached, cliffs: out };
}

if (require.main === module) {
  const args = process.argv.slice(2), json = args.includes('--json'), [world, seed] = args.filter((a) => a[0] !== '-');
  if (!world || !seed) { console.log('usage: node tools/survey/crag.js <world> <seed> [--json]'); process.exit(2); }
  const R = cliffs(world, +seed);
  if (json) console.log(JSON.stringify(R));
  else {
    console.log(world + ':' + seed, 'top', Math.round(R.top), R.reached ? '' : 'SUMMIT NOT REACHED');
    console.log('  foot at   high  secs  holds tips  rests  longest  straight  nonstop  careful (resting)  body: straight | careful            stretch');
    for (const c of R.cliffs) console.log('  ' + String(c.at[1]).padStart(6) + ' m ' + String(c.height).padStart(5) + ' ' + String(c.seconds).padStart(5) + ' ' + String(c.holds).padStart(6) + ' ' + String(c.tips).padStart(4) + ' ' + String(c.rests).padStart(6) + ' ' + (c.longest + ' m').padStart(8) + ' ' + (c.straight <= 0 ? 'FALLS' : String(c.straight)).padStart(9) + ' ' + (c.nonstop === null ? 'NO LINE' : String(c.nonstop)).padStart(8) + ' ' + (c.careful === null ? 'NO LINE' : c.careful + ' (' + c.resting + ' s)').padStart(14) + '   ' + [c.bodyStraight, c.bodyCareful].map((b) => (b.end + ' ' + b.least + ' ' + b.seconds + ' s' + (b.rested ? ' (' + b.rested + ' s rest)' : '')).padEnd(18)).join(' | ') + '  ' + c.stretch);
    const n = R.cliffs.length, f = R.cliffs.filter((c) => c.straight <= 0).length, x = R.cliffs.filter((c) => c.careful === null).length;
    console.log('  ' + n + ' cliffs: the straight body falls on ' + f + ', no line without a stop on ' + R.cliffs.filter((c) => c.nonstop === null).length + ', no line for the careful one on ' + x);
  }
}
module.exports = { cliffs };
