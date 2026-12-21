// climber.js — every cliff on a world's fastest way climbed by a driven body the way a competent person climbs it: the
// game's own Player, its own input (look at a hold, click a hand, hold W), at a person's pace, choosing among the holds
// it can see, resting where the game gives stamina back, over the lip at the top.
//
//   node tools/survey/climber.js <world> <seed> [cliff] [--fresh] [--json] [--trace]
//   node tools/survey/climber.js all <world>:<seed> ...         (seeds side by side, one process each, on every core)
//
// For each cliff: UP or not; where it rested (fractions of the cliff's height, s = stood on a stance, h = hung on good
// holds with the feet on); its lowest stamina; hand moves made; seconds taken; and, if it failed, why in words.
//
// How it climbs (all through the input a player has: yaw/pitch, the two grab buttons, W):
//  - It sees the face: every hold (a ledge of the world, sampled every 0.25 m) within reach of the route's line up the
//    cliff. Before each move it plans a line from the hold its upper hand is on to the lip (Dijkstra over holds: a move
//    is the lower hand put on a hold up to 0.8 m over the other hand and within 1 m along: what the game lets two hands
//    hold, feasibleWith), the cost of a move a second plus more for small holds, a lot more when it is tired.
//  - It moves the LOWER hand, to the next hold of that line: first pulls up (W) until the eye is near enough to the hold
//    (or the pull stalls), then clicks the hand free, looks at the hold and clicks again; W held meanwhile so the body
//    does not sag. A hand that takes some other hold is taken as it is and the line planned again.
//  - Between moves it pauses (PACE) to look; if the game is giving stamina back there (pl.drain > 0: feet on a stance, or
//    both hands on good holds with feet on a hold, or elbows over a top) and it is below REST_BELOW, it waits until fresh.
//  - On a stance part way up (loco, on its feet) it gets its breath back, and gets on again from there.
//  - At the top, a hand on the lip and W held: over.
//  - Where the next hold is more than 0.8 m over the other hand it throws (Space held for as long as the height wants,
//    let go, hands clicked at the top of the flight): the game lets no hand go higher than that over the other however
//    high the body pulls up (player.js feasibleWith), so a step of 0.82 m or more is a throw or nothing.
//  - Before letting go of a hold it asks the game what the hand would take, looking at the target (findGrip, as the
//    game shows a player); a hold the game does not offer (out of sight round rock, round a fin) is given up on.
//  - Holds under a roof (no room in front of them for a body to hang and pull up) are not made for.
//  - Fallen to the foot alive, it gets on again, twice; a cliff it does not get up it tries twice more from the foot,
//    knowing which holds would not do ("try 3").
//
// What it stands in for, and what not (checked on fells_before, the Fells the owner climbed: 1013 and 7, 9 or 10 of 10
// up: the one it can miss is 7 #3, a 10 m slab that needs 3 to 5 throws):
//  - A careful, competent player who knows the game's rules: does the face go, how often must they throw, where can
//    they rest, how low does stamina get. Its UP is good evidence that a person can get up; its stamina is a person's
//    who moves at about a second a move and never wastes a pull.
//  - Its FAIL is weaker evidence. The reason it gives says where (height, what the next hold is). "no hold in reach"
//    with the next hold over 0.8 m up and none to throw for is the rock. "spent"/"stuck" may be the driver: it does
//    not traverse far, does not bridge, plans over holds within 2.5 m of the route's line only, and a throw it plans
//    can miss where a person's would not. Read --trace before taking a FAIL to the rock's account.
//  - It does not stand in for a new player who does not know about throwing, or who looks at the wrong hold.
'use strict';
const path = require('path'), fs = require('fs');
const G = require('./gen');
const PA = G.load();
const { run, aimAt } = require('../../test/harness');
const TU = PA.TUNE || {};

const PACE = +(process.env.PACE || 0.45);      // s looking between hand moves (with the reach itself, about 1 s a move)
const REST_BELOW = +(process.env.REST_BELOW || 0.7), REST_TO = 0.95;
const STEP = 0.8, ALONG = 1.0, THROW = +(process.env.THROW || 1.6); // (THROW: the highest throw it makes for, over the upper hand)                // the longest move up, and along the face
const GROUND = 2.3;                           // the highest hold a hand takes from standing

// ------------------------------------------------------------------ the cliffs of the fastest way (cached)
function cliffsOf(world, seed, fresh) {
  const file = path.join(G.ROOT, 'test', 'out', 'survey', 'climber-' + world + '-' + seed + '.json');
  if (!fresh && fs.existsSync(file)) { const C = JSON.parse(fs.readFileSync(file, 'utf8')); if (!C.cliffs.length || C.cliffs[0].v === 2) return C; }
  const Route = require('./route');
  const T = G.make(world, seed), tiles = new G.Tiles(T), res = Route.analyse(T, tiles, {}), g = res.graph;
  const { NS, HY, HPX, HPZ, X, Y, Z, E, pathEdges } = g, CL = 7, out = [];
  const pt = (n) => n >= NS ? [HPX[n - NS], HY[n - NS], HPZ[n - NS], 1] : [X[n], Y[n], Z[n], 0];
  for (let i = 0; i < pathEdges.length; i++) {
    if (E.kind[pathEdges[i]] !== CL) continue;
    let j = i;
    // (a climb broken by a stance, a few seconds on the feet within a couple of metres, is one cliff: as cliffs.js)
    for (;;) {
      while (j + 1 < pathEdges.length && E.kind[pathEdges[j + 1]] === CL) j++;
      let q = j + 1, secs = 0;
      while (q < pathEdges.length && E.kind[pathEdges[q]] !== CL && secs < 4) secs += E.cost[pathEdges[q++]];
      if (q < pathEdges.length && E.kind[pathEdges[q]] === CL && secs < 4 && Math.hypot(X[E.from[pathEdges[q]]] - X[E.to[pathEdges[j]]], Z[E.from[pathEdges[q]]] - Z[E.to[pathEdges[j]]]) < 2.5) j = q; else break;
    }
    const a = E.from[pathEdges[i]], b = E.to[pathEdges[j]], height = Y[b] - Y[a];
    if (height >= 3.2) {
      const line = [pt(a)];
      for (let q = i; q <= j; q++) line.push(pt(E.to[pathEdges[q]]));
      out.push({ foot: pt(a), top: pt(b), height, line: line.map((p) => p.map((v) => Math.round(v * 100) / 100)), v: 2, stretch: T.placeAt(X[a], Y[a], Z[a]) });
    }
    i = j;
  }
  const C = { world, seed, reached: res.reached, cliffs: out };
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(C));
  return C;
}

// the ground round (x, z) alone, a few tiles of it (as cliffs.js local)
function local(T, tiles, x, z, r) {
  const Wd = new PA.World();
  for (const t of tiles.rect(x - r, z - r, x + r, z + r)) {
    for (const s of t.boxes) Wd.add(s.x0, s.y0, s.z0, s.x1, s.y1, s.z1, { noLedge: s.noLedge, slab: s.slab });
    for (const e of t.extras || []) Wd.add(e.x0, e.y0, e.z0, e.x1, e.y1, e.z1, { kind: e.kind, thin: !!e.thin, sides: e.sides });
  }
  Wd.buildLedges();
  return Wd;
}

// ------------------------------------------------------------------ the holds it can see
// every ledge within 2.5 m (across) of the route's line up the cliff, from the foot to just over the top, sampled
// every 0.25 m: { x, y, z, nx, nz, cls, i }
function holdsOf(W, c) {
  const probe = new PA.Player(W);
  const seen = new Set(), hs = [], buf = [];
  const ys = c.line.map((p) => p[1]);
  for (let k = 0; k < c.line.length; k++) {
    const p = c.line[k];
    for (const L of W.ledgesNear(p[0], p[2], 2.5, buf, c.foot[1] + 0.3, c.top[1] + 0.1)) {
      if (seen.has(L) || L.hi - L.lo < 0.06) continue;
      seen.add(L);
      const n = Math.max(1, Math.round((L.hi - L.lo - 0.1) / 0.25));
      for (let s = 0; s <= n; s++) {
        const t = L.lo + 0.05 + (L.hi - L.lo - 0.1) * (n ? s / n : 0.5), x = L.alongZ ? L.e : t, z = L.alongZ ? t : L.e;
        // (only near the line: within 2.5 m across of a point of it not far below or above)
        let near = false;
        for (const q of c.line) if (Math.hypot(q[0] - x, q[2] - z) < 2.5 && L.y > q[1] - 3 && L.y < q[1] + 3) { near = true; break; }
        if (near) hs.push({ x, y: L.y, z, nx: L.nx, nz: L.nz, cls: L.cls - (L.len < 0.09 ? 0.5 : 0), L });
      }
    }
  }
  hs.forEach((h, i) => {
    h.i = i;
    // (a top a body can stand on, over the hold: a stance to mantle onto and get on again from)
    // (the game's own test: a spot to stand or crouch on behind the edge, from a body hanging in front of it)
    const from = { x: h.x + h.nx * 0.3, y: h.y - 1.6, z: h.z + h.nz * 0.3 };
    h.stand = !h.L.box.thin && !!probe.standSpot(h.x, h.y, h.z, h.nx, h.nz, 0.3, from);
    // (room for a body to hang from it and pull up on it: the column in front of it, from the hips to a little over the
    // hold, clear of rock; under a roof a body cannot come up to it)
    const ax = h.x + h.nx * 0.1, az = h.z + h.nz * 0.1, bx = h.x + h.nx * 0.5, bz = h.z + h.nz * 0.5, lx = h.nx ? 0 : 0.15, lz = h.nx ? 0.15 : 0;
    h.hang = !W.blocked(Math.min(ax, bx) - lx, h.y - 1.3, Math.min(az, bz) - lz, Math.max(ax, bx) + lx, h.y + 0.3, Math.max(az, bz) + lz);
  });
  void ys;
  return hs;
}

// a line up to the top, from two hands on holds (A on the hand of side sA, B on the other; B may be null): Dijkstra over
// (hold, side of the hand last put on it): from (i, s) the other hand (-s) goes to a hold j that two hands can hold
// with i (the game's own feasibleWith) and not past the hand on i (hands do not cross). Returns the first move,
// { side, hold }, or null. tired (0..1) weighs small holds; bad: holds tried and missed.
function plan(pl, hs, A, sA, B, G, tired, bad, starts) {
  const top = G.y, atG = (o) => o.y >= top - 0.12 && (o.stand || (o.y <= top + 0.35 && Math.hypot(o.x - G.x, o.z - G.z) < 1.0)) && !(o.overBad);
  const n = hs.length, N = 2 * n, d = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N), via = new Uint8Array(N);
  const near = (o) => { let best = -1, bd = 0.3; for (const h of hs) { const q = Math.hypot(h.x - o.x, h.y - o.y, h.z - o.z); if (q < bd) { bd = q; best = h.i; } } return best; };
  const si = (i, s) => 2 * i + (s > 0 ? 1 : 0);
  const a = near(A), b = B ? near(B) : -1;
  if (a >= 0) d[si(a, sA)] = 0;
  if (b >= 0) d[si(b, -sA)] = 0.3; // (the upper hand moving first: a little dearer)
  // (or, from the feet: any of several holds to get on by, each at its own cost)
  if (starts) for (const q of starts) if (!bad.has(q.h.i)) d[2 * q.h.i] = d[2 * q.h.i + 1] = q.c;
  const cost = (h) => 1 + (h.cls < 1 ? 0.5 + 2 * tired : h.cls < 2 ? 0.15 + 0.6 * tired : 0);
  const hand = [{ side: -1 }, { side: 1 }], oth = { side: 0, hold: null };
  let goal = -1;
  for (;;) {
    let u = -1, du = Infinity;
    for (let q = 0; q < N; q++) if (!done[q] && d[q] < du) { du = d[q]; u = q; }
    if (u < 0) break;
    done[u] = 1;
    const i = u >> 1, s = (u & 1) ? 1 : -1, o = hs[i];
    if (atG(o) && (prev[u] >= 0 || u !== si(a, sA))) { goal = u; break; }
    // (onto the top over it, if one can stand there, and on again from there with hands up to GROUND over the feet)
    if (o.stand) {
      for (let j = 0; j < n; j++) {
        const q = hs[j];
        if (bad.has(j) || q.y < o.y + 0.6 || q.y > o.y + 3.1 || Math.hypot(q.x - o.x, q.z - o.z) > 1.6) continue;
        // (up to GROUND from its feet a hand takes it; higher, up to what a standing jump catches, jumped for)
        const c3 = d[u] + (q.y > o.y + GROUND ? 5 : 3);
        for (const v of [2 * j, 2 * j + 1]) if (!done[v] && c3 < d[v]) { d[v] = c3; prev[v] = u; via[v] = 1; }
      }
    }
    oth.side = s; oth.hold = o;
    const h = hand[s > 0 ? 0 : 1]; // the other hand: side -s
    const rx = o.nz, rz = -o.nx;
    for (let j = 0; j < n; j++) {
      const v = 2 * j + (s > 0 ? 0 : 1);
      if (done[v] || bad.has(j) || j === i) continue;
      const q = hs[j], dy = q.y - o.y;
      if (q.hang === false && !atG(q)) continue;
      // (from the hands as they are, the moving hand's own hold is no move)
      if (prev[u] < 0 && d[u] <= 0.3 && ((u >> 1) === a ? B : A) && Math.hypot(q.x - ((u >> 1) === a ? B : A).x, q.y - ((u >> 1) === a ? B : A).y, q.z - ((u >> 1) === a ? B : A).z) < 0.2) continue;
      if (dy > THROW || dy < -0.5) continue;
      const along = (q.x - o.x) * rx + (q.z - o.z) * rz;
      if (along * -s < -0.02 || Math.abs(along) > ALONG) continue;
      if (q.nx * o.nx + q.nz * o.nz < -0.1) continue; // (the far side of a fin)
      if (Math.abs(dy) < 0.05 && Math.abs(along) < 0.15) continue;
      // (an edge the body would have to turn to needs room for a chest in front of it: the game's gripSpotOK)
      if (q.nx * o.nx + q.nz * o.nz < 0.35) { if (q.room === undefined) q.room = pl.roomBelow(q.x, q.y, q.z, q.nx, q.nz); if (!q.room) continue; }
      if (dy <= STEP && !pl.feasibleWith(h, q.x, q.y, q.z, q.nx, q.nz, oth)) continue;
      if (dy > STEP) {
        // (out of reach of a hand moved from the other: a throw for it, both hands off, caught in the air)
        if (dy > THROW || Math.hypot(q.x - o.x, q.z - o.z) > 0.6 || q.nx * o.nx + q.nz * o.nz < 0.9) continue;
        for (const v2 of [2 * j, 2 * j + 1]) { const c2 = d[u] + 6 + 4 * tired + (dy - STEP) * 2; if (!done[v2] && c2 < d[v2]) { d[v2] = c2; prev[v2] = u; via[v2] = 2; } }
        continue;
      }
      // (a move that does not gain height costs more)
      const w = cost(q) + (dy < 0.1 ? 0.8 : 0) + 0.3 * Math.abs(along);
      if (d[u] + w < d[v]) { d[v] = d[u] + w; prev[v] = u; via[v] = 0; }
    }
  }
  if (goal < 0) { if (process.env.PLANDBG) { let m = null; for (let q = 0; q < N; q++) if (done[q] && (!m || hs[q >> 1].y > m.y)) m = hs[q >> 1]; console.log('plan: no line; highest', m && [m.x, m.y, m.z, m.nx, m.nz, m.stand].map((v) => typeof v === 'number' ? +v.toFixed(2) : v).join(','), 'goal y', top); } return null; }
  const seq = [];
  for (let u = goal; u >= 0; u = prev[u]) seq.push(u);
  seq.reverse();
  const start = hs[seq[0] >> 1];
  if (seq.length < 2) return { side: 0, hold: null, steps: 0, start };
  const f = seq[1];
  if (via[f] === 1) return { mantle: hs[seq[0] >> 1], steps: seq.length - 1, start };
  if (via[f] === 2) return { throw: hs[f >> 1], steps: seq.length - 1, start };
  return { side: (f & 1) ? 1 : -1, hold: hs[f >> 1], steps: seq.length - 1, start };
}

// which tier of the mountain a cliff rises out of, by the stretch at its foot: the Fells' stretches, shore to summit
// (other worlds: the stretch's own name)
const TIER = { f_skerries: 1, f_causeway: 2, f_tors: 2, f_rift: 3, f_clints: 3, f_slabs: 4, f_blocks: 5, f_summit: 6 };
const tierOf = (stretch) => TIER[stretch] || stretch;

// ------------------------------------------------------------------ one cliff
function climbOne(W, c, opts) {
  opts = opts || {};
  const hs = holdsOf(W, c), foot = c.foot, top = c.top[1], H = top - foot[1];
  // which way the face looks: the most holds' normal
  const by = {};
  for (const h of hs) { const k = h.nx + ',' + h.nz; by[k] = (by[k] || 0) + 1; }
  const nk = Object.keys(by).sort((a, b) => by[b] - by[a])[0];
  const out = { foot: Math.round(foot[1] * 10) / 10, height: Math.round(H * 10) / 10, at: [Math.round(foot[0]), Math.round(foot[2])], stretch: c.stretch, holds: hs.length };
  if (!nk) return Object.assign(out, { up: false, why: 'no holds on the face', rests: [], least: 1, moves: 0, seconds: 0, high: 0 });
  const [fnx, fnz] = nk.split(',').map(Number);
  const pl = new PA.Player(W);
  const yaw0 = Math.atan2(fnx, fnz);
  pl.reset({ x: foot[0], y: foot[1] + 0.05, z: foot[2], yaw: yaw0 });
  pl.gripMode = 'toggle';
  const bad = new Set(opts.bad || []), rests = [];
  const overBad = new Set();
  let falls = 0, missed = 0, wasUp = false, relY = 0, pullY = 0, hangT = 0, drained = 0;
  const took = [];
  const shortT = {};
  let state = 'approach', geton = null, target = null, mantle = null, thrown = null, throws = 0, k = 0, tS = 0, moves = 0, least = 1, why = '', last = -9, resting = null, tries = 0;
  let highest = foot[1], highT = 0, prevHold = null, jumped = -9;
  const frac = (y) => Math.round(Math.max(0, Math.min(1, (y - foot[1]) / H)) * 100) / 100;
  const grips = () => pl.hands.filter((h) => h.state === 'grip');
  const tired = () => Math.max(0, Math.min(1, (0.8 - pl.stamina) / 0.6));
  // where it is making for: the next place the route stands, above where it is now (the top at last)
  const stands = c.line.filter((p) => p[3] === 0 && p[1] > foot[1] + 0.5);
  const goalOver = (y) => { const p = c.top; void y; return { x: p[0], y: p[1], z: p[2], wide: p === c.top || p[1] >= top - 0.05 }; };
  const canGo = (h, G) => plan(pl, hs, h, 1, null, G, tired(), bad) || plan(pl, hs, h, -1, null, G, tired(), bad);
  // (a hold a hand is on that is not among those seen: seen now)
  const known = (o) => {
    for (const q of hs) if (Math.abs(q.y - o.y) < 0.02 && Math.hypot(q.x - o.x, q.z - o.z) < 0.12) return;
    hs.push({ x: o.x, y: o.y, z: o.z, nx: o.nx, nz: o.nz, cls: o.cls - (o.two ? 0.5 : 0), i: hs.length, stand: false });
  };
  // (a hold given up on, with any other sampled at the same spot)
  const badAt = (o) => { for (const q of hs) if (Math.abs(q.y - o.y) < 0.03 && Math.hypot(q.x - o.x, q.z - o.z) < 0.4) bad.add(q.i); };
  const log = opts.trace ? (...a) => console.log(pl.time.toFixed(2).padStart(6), ...a) : () => {};
  const limit = opts.seconds || 240;
  run(pl, limit, (t, w, b) => {
    w.mz = 0; w.mx = 0; w.grab = [false, false]; w.jump = false; w.run = false;
    if (b.mode === 'dead') { why = why || 'fell to death at ' + frac(highest); return 'stop'; }
    if (b.mode === 'loco' && b.onGround && b.pos.y > top - 0.35) return 'stop';
    const y = b.mode === 'hang' ? Math.min(...grips().map((h) => h.hold.y), 1e9) : b.pos.y;
    if (b.pos.y > highest + 0.15) { highest = b.pos.y; highT = t; }
    if (resting) highT = t; // (resting is not being stuck)
    if (t - highT > 45) { why = why || 'stuck at ' + frac(highest) + ' (' + state + ')'; return 'stop'; }
    if (b.mode === 'hang') { hangT += 1 / 120; drained += Math.max(0, -b.drain) / 120; least = Math.min(least, b.stamina); if (b.pos.y > foot[1] + 0.8) wasUp = true; }

    // --- on its feet: at the foot, on a stance part way up, or fallen back to the foot
    if (b.mode !== 'hang') {
      target = null; mantle = null;
      if (!b.onGround) {
        // in the air (a throw, or a jump to get on): look at what it is going for, click the free hands at it
        if (thrown) { if (!thrown.flew) log('  launch eye', (b.eye.y - foot[1]).toFixed(2), 'v', b.vel.x.toFixed(1), b.vel.y.toFixed(1), b.vel.z.toFixed(1), 'ch', thrown.ch.toFixed(2)); thrown.flew = true; thrown.apex = Math.max(thrown.apex || -1e9, b.eye.y); }
        const q = thrown ? thrown.to : geton ? geton.pick : null;
        if (q) aimAt(b, w, q.x, q.y + 0.05, q.z); else w.pitch = 0.4;
        // (a throw: the hands go out at the top of it, not on the way past the holds under it)
        const late = !thrown || b.vel.y < 1.2 || b.eye.y > thrown.to.y - 0.35;
        for (let i = 0; i < 2; i++) if (late && b.hands[i].state === 'free' && !b.hands[i].armed && ((b.tickN + i * 3) % 6) === 0) w.grab[i] = true;
        return;
      }
      if (thrown) { log('missed a throw at', (thrown.to.y - foot[1]).toFixed(2)); missed++; badAt(thrown.to); thrown = null; }
      if (b.pos.y < foot[1] + 0.5 && wasUp) {
        wasUp = false;
        if (b.exhausted || b.stamina < 0.2) { why = why || 'spent at ' + frac(highest) + ', fell off'; return 'stop'; }
        // (came off, alive, back at the foot: a person tries again, twice)
        if (++falls <= 2 && !b.exhausted) { log('fell, again'); geton = null; state = 'approach'; thrown = null; mantle = null; target = null; resting = null; highT = t; return; }
        why = why || 'came off at ' + frac(highest) + (falls > 1 ? ', ' + falls + ' times' : '');
        return 'stop';
      }
      // rest on a stance
      if (b.stamina < REST_TO && b.pos.y > foot[1] + 1 && (resting || b.stamina < REST_BELOW)) {
        if (!resting) { resting = { y: b.pos.y, how: 's', t }; }
        w.yaw = yaw0; w.pitch = 0.4; return;
      }
      if (resting) { rests.push(frac(resting.y) + resting.how); resting = null; }
      // (the top no higher than a step or a vault over the feet: walk on to it, jumping)
      if (top - b.pos.y < 1.25 && b.pos.y > foot[1] + 1) {
        state = 'walk'; w.yaw = Math.atan2(-(c.top[0] - b.pos.x), -(c.top[2] - b.pos.z)); w.pitch = 0; w.mz = 1;
        if (top - b.pos.y > 0.45 && ((b.tickN % 60) === 0)) w.jump = true;
        return;
      }
            // the hold to get on by (chosen once, then kept a few seconds): the highest in reach from here that a line goes on
      // from; if none, the lowest above that does, jumped for
      if (!geton || t - geton.t > 4) {
        if (geton) { bad.add(geton.pick.i); log('could not get on at', (geton.pick.y - foot[1]).toFixed(2)); }
        const eyeY = b.pos.y, Gl = goalOver(eyeY + 0.4), R = b.eye.y + 0.65 - eyeY; // (the shoulder's reach from the ground)
        // (every hold it could take from here, standing or with a standing jump, the dearer the further and the higher)
        const starts = hs.filter((h) => h.y > eyeY + 0.6 && h.y < eyeY + 3.1 && !bad.has(h.i) && Math.hypot(h.x - b.pos.x, h.z - b.pos.z) < 3).map((h) => ({ h, c: (h.y - eyeY >= R ? 2.5 : 0) + 0.5 * Math.hypot(h.x - b.pos.x, h.z - b.pos.z) }));
        const p = starts.length ? plan(pl, hs, { x: 1e9, y: 1e9, z: 1e9 }, 1, null, Gl, tired(), bad, starts) : null;
        if (!p || !p.start) { why = why || 'no line up from the feet at ' + frac(eyeY) + ' (' + starts.length + ' holds in reach)'; return 'stop'; }
        const pick = p.start;
        geton = { pick, t, jump: pick.y - eyeY >= R };
        state = 'geton'; log('get on by', (pick.y - foot[1]).toFixed(2), geton.jump ? 'jumping' : '');
      }
      const pick = geton.pick, gt = t - geton.t;
      // walk to under it, 0.4 m out from it
      const sx = pick.x + pick.nx * 0.4, sz = pick.z + pick.nz * 0.4, dist = Math.hypot(sx - b.pos.x, sz - b.pos.z);
      aimAt(b, w, pick.x, pick.y + 0.02, pick.z);
      if (dist > 0.3 && gt < 2) { w.yaw = Math.atan2(-(sx - b.pos.x), -(sz - b.pos.z)); w.pitch = 0.3; w.mz = 1; return; }
      if (geton.jump && t - jumped > 1.5) { w.jump = true; jumped = t; return; }
      const ph = (t * 1000 | 0) % 500;
      if (opts.trace && (b.tickN % 30) === 0) log('  geton', dist.toFixed(2), [b.pos.x, b.pos.y - foot[1], b.pos.z].map((v) => v.toFixed(2)).join(','), 'pick', [pick.x, pick.y - foot[1], pick.z, pick.nx, pick.nz].map((v) => +v.toFixed(2)).join(','), b.hands.map((h) => h.state + (h.armed ? 'A' : '') + (h.pre ? '@' + (h.pre.y - foot[1]).toFixed(2) : '')).join(' '));
      // (a click arms a free hand; on the ground an armed hand takes only for a moment, so it is clicked off and on again)
      for (let i = 0; i < 2; i++) { const h = b.hands[i]; if (h.state === 'free' && (ph - i * 250 + 500) % 500 < 20 && (!h.armed || b.time - h.pressT > 0.3)) w.grab[i] = true; }
      return;
    }

    // --- hanging
    if (state === 'geton' || state === 'approach') { state = 'climb'; geton = null; log('on', frac(y)); }
    if (thrown && thrown.flew && b.mode === 'hang') { log('caught', (y - foot[1]).toFixed(2), 'apex', ((thrown.apex || 0) - foot[1]).toFixed(2)); if (y < thrown.to.y - 0.3) { const key = thrown.to.i; shortT[key] = (shortT[key] || 0) + 1; if (shortT[key] >= 2) badAt(thrown.to); } thrown = null; state = 'climb'; target = null; last = t; }
    const g = grips();
    if (!g.length) return;
    const hi = Math.max(...g.map((h) => h.hold.y)), Gh = goalOver(hi - 0.15);
    // over the top (or onto the stance it was making for)
    const upH = g.find((h) => h.hold.y === hi).hold;
    const upN = hs.find((q) => Math.abs(q.y - upH.y) < 0.03 && Math.hypot(q.x - upH.x, q.z - upH.z) < 0.15);
    const atTop = hi >= Gh.y - 0.12 && (upN ? upN.stand || (hi <= Gh.y + 0.35 && Math.hypot(upH.x - c.top[0], upH.z - c.top[2]) < 1.0) : hi <= Gh.y + 0.35);
    if (atTop && (g.length === 2 || target === null) && !overBad.has(Math.round(upH.x * 4) + ',' + Math.round(upH.z * 4) + ',' + Math.round(hi * 4))) {
      if (state !== 'over') { state = 'over'; tS = t; }
      aimAt(b, w, upH.x - upH.nx * 0.5, Gh.y + 0.4, upH.z - upH.nz * 0.5); w.pitch = -0.2; w.mz = 1; target = null;
      // (a top on the slant, a stair of short risers: over it to one side or the other, looking that way)
      const ot = t - tS; if (ot > 1.2) w.yaw += ot < 2.4 ? 0.7 : -0.7;
      // (it will not go over here: climb on from it as from any hold)
      if (t - tS > 3.6) { overBad.add(Math.round(upH.x * 4) + ',' + Math.round(upH.z * 4) + ',' + Math.round(hi * 4)); for (const q of hs) if (Math.abs(q.y - upH.y) < 0.03 && Math.hypot(q.x - upH.x, q.z - upH.z) < 0.4) q.overBad = true; state = 'climb'; log('will not go over at', (hi - foot[1]).toFixed(2)); }
      return;
    }
    if (thrown) {
      // coil (Space held) for as long as the height wants, looking at the hold, then let go and catch (the jump key up,
      // the body falls at twice the pull: player.js jumpCut)
      const q = thrown.to;
      aimAt(b, w, q.x, q.y + 0.25, q.z);
      if (!thrown.ch) { const rise = Math.max(0.2, q.y - 0.1 - b.eye.y), v = Math.sqrt(2 * 44 * rise); thrown.ch = Math.max(0.05, Math.min(1, (v - 5.6) / 3.6)) * 0.5 + 0.02; }
      if (t - thrown.t < thrown.ch) { w.jump = true; return; }
      return;
    }
    if (mantle) {
      // onto the stance over the hold: look over it and hold W (a few seconds at most)
      aimAt(b, w, mantle.x - mantle.nx * 0.6, mantle.y + 0.5, mantle.z - mantle.nz * 0.6); w.pitch = -0.2; w.mz = 1;
      // (the game will not put it over there: it is no stance after all)
      if (t - tS > 2.5) { for (const q of hs) if (Math.abs(q.y - mantle.y) < 0.03 && Math.hypot(q.x - mantle.x, q.z - mantle.z) < 0.6) q.stand = false; log('will not mantle at', (mantle.y - foot[1]).toFixed(2)); mantle = null; state = 'climb'; }
      return;
    }
    if (target === null) {
      // one hand on: get the other on beside it
      if (g.length === 1) {
        const o = g[0].hold;
        k = b.hands[0].state === 'grip' ? 1 : 0;
        const near = hs.filter((h) => Math.abs(h.y - o.y) < 0.5 && Math.hypot(h.x - o.x, h.z - o.z) < 0.8 && Math.hypot(h.x - o.x, h.z - o.z) > 0.15 && !bad.has(h.i)).sort((a, b2) => b2.cls - a.cls || b2.y - a.y);
        if (!near.length) { w.mz = 1; aimAt(b, w, o.x, o.y + 0.5, o.z); return; }
        target = near[0]; tS = t; tries = 0; state = 'reach'; prevHold = null;
        return;
      }
      // both on: look a moment; rest where the game gives it back
      if (t - last < PACE) { w.yaw = yaw0; w.pitch = 0.4; return; }
      if (resting) {
        // (fresh, or the rest gives nothing; on a slow hand rest, on once it has had a while and is fairly fresh)
        const rt = t - resting.t;
        if (b.stamina >= REST_TO || b.drain <= 0 || (rt > 8 && b.stamina >= 0.8) || rt > 25) { rests.push(frac(resting.y) + resting.how); resting = null; }
        else { w.yaw = yaw0; w.pitch = 0.4; return; }
      // (rest when it pays: a good rest once below REST_BELOW, a slow one only when low)
      } else if (b.drain > 0.005 && (b.stamina < 0.45 || (b.stamina < REST_BELOW && b.drain > 0.03))) {
        resting = { y, how: b.feet === 'ground' || b.elbows() ? 's' : 'h', t }; log('rest', frac(y), b.feet, b.stamina.toFixed(2));
        return;
      }
      // the next hold: on a line from the two hands to the top
      const H2 = b.hands, u = H2[0].hold.y >= H2[1].hold.y ? 0 : 1;
      for (const hh of H2) known(hh.hold);
      const p = plan(pl, hs, H2[u].hold, H2[u].side, H2[1 - u].hold, Gh, tired(), bad);
      if (p && p.throw) { thrown = { to: p.throw, t, ch: 0 }; state = 'throw'; throws++; log('throw', (p.throw.y - foot[1]).toFixed(2), 'from', (hi - foot[1]).toFixed(2)); return; }
      if (p && p.mantle) { mantle = p.mantle; state = 'mantle'; tS = t; log('mantle', (mantle.y - foot[1]).toFixed(2)); }
      if (p && p.hold) { k = p.side < 0 ? 0 : 1; target = p.hold; }
      if (mantle) return;
      if (!target && opts.trace) { for (const hh of H2) log('hand', hh.side, [hh.hold.x, hh.hold.y - foot[1], hh.hold.z, hh.hold.nx, hh.hold.nz].map((v) => +v.toFixed(2)).join(',')); for (const q of hs) if (q.y > hi - 0.3 && q.y < hi + 1 && Math.hypot(q.x - b.pos.x, q.z - b.pos.z) < 1.5) log('  near', [q.x, q.y - foot[1], q.z, q.nx, q.nz, q.cls].map((v) => +v.toFixed(2)).join(',')); }
      if (!target) {
        // (what is missing: the nearest hold over the upper hand, within a metre across)
        const nx2 = hs.filter((q) => q.y > hi + 0.05 && Math.hypot(q.x - upH.x, q.z - upH.z) < 1.0 && q.nx * upH.nx + q.nz * upH.nz > -0.1).sort((a2, b2) => a2.y - b2.y)[0];
        why = 'no hold in reach at ' + frac(hi) + ' (' + (hi - foot[1]).toFixed(1) + ' m up, ' + (Gh.y - hi).toFixed(1) + ' m under the top; next hold ' + (nx2 ? (nx2.y - hi).toFixed(2) + ' m higher, ' + Math.hypot(nx2.x - upH.x, nx2.z - upH.z).toFixed(1) + ' m across' + (nx2.hang === false ? ', under a roof' : '') : 'none within 1 m across') + ')';
        return 'stop';
      }
      state = 'pull'; tS = t; tries = 0; prevHold = H2[k].hold;
      log('move', k, 'from', (prevHold.y - foot[1]).toFixed(2), 'to', (target.y - foot[1]).toFixed(2), 'cls', target.cls, 'st', b.stamina.toFixed(2));
    }
    const h = b.hands[k];
    aimAt(b, w, target.x, target.y + 0.02, target.z);
    if (state === 'pull') {
      // pull up until the shoulder is in reach of the hold (or the pull stops getting anywhere)
      const need = target.y - 0.75;
      // (a pull comes a heave at a time, with a gather before each: stalled only when a whole heave gains nothing)
      if (t - tS < 0.02) pullY = b.eye.y;
      if ((b.eye.y < need && t - tS < 2.2 && !(t - tS > 1.2 && b.eye.y < pullY + 0.05)) || t - tS < 0.1) { w.mz = 1; return; }
      // (what the game shows the hand would take, looked at from here: if not that hold, another line)
      const pre = b.findGrip(h, true, true, false, true);
      if (!pre || (Math.hypot(pre.x - target.x, pre.y - target.y, pre.z - target.z) > 0.3 && !(pre.y >= target.y - 0.05 && Math.hypot(pre.x - target.x, pre.z - target.z) < 0.8))) {
        if (t - tS < 0.5) { w.mz = 1; return; }
        if (opts.trace) { const o = b.hands[1 - k].hold; log('   why: across', o ? b.pastOther(h, target.x, target.z, o, target.nx, target.nz).toFixed(2) : '-', 'pre(no ask)', (b.findGrip(h, true, true, false, false) || { y: NaN }).y - foot[1], 'nearest', (b.findGrip(h, true, true, true, false) || { y: NaN }).y - foot[1], 'feasible', o ? b.feasibleWith(h, target.x, target.y, target.z, target.nx, target.nz, b.hands[1 - k]) : '-', 'eye', (b.eye.y - foot[1]).toFixed(2), 'look', b.look.x.toFixed(2), b.look.y.toFixed(2), b.look.z.toFixed(2), 'tgt', [target.x, target.y - foot[1], target.z, target.nx, target.nz].map((v) => +v.toFixed(2)).join(','), 'other', o ? [o.x, o.y - foot[1], o.z].map((v) => +v.toFixed(2)).join(',') : '-', 'hand', h.state, h.hold ? (h.hold.y - foot[1]).toFixed(2) : ''); }
        badAt(target); log('not offered', (target.y - foot[1]).toFixed(2), pre ? 'but ' + (pre.y - foot[1]).toFixed(2) : 'nothing');
        target = null; state = 'climb'; return;
      }
      state = 'free'; tS = t;
    }
    // (W held only to keep the body from sagging on one hand: pulling against rock that will not let it up only tires)
    if (state === 'free' && h.state === 'grip') relY = b.eye.y;
    w.mz = b.eye.y < relY - 0.03 ? 1 : 0;
    if (state === 'free') {
      if (h.state === 'grip') { if (t - tS < 0.05) w.grab[k] = true; return; }
      state = 'reach'; tS = t; return;
    }
    if (state === 'reach') {
      if (opts.trace && (b.tickN % 15) === 0) log('  reach', k, h.state + (h.armed ? 'A' : ''), 'eye', (b.eye.y - foot[1]).toFixed(2), 'pos', b.pos.x.toFixed(2), b.pos.z.toFixed(2), 'tgt', [target.x, target.y - foot[1], target.z].map((v) => v.toFixed(2)).join(','), 'other', b.hands[1 - k].hold ? [b.hands[1 - k].hold.x, b.hands[1 - k].hold.y - foot[1], b.hands[1 - k].hold.z, b.hands[1 - k].hold.nx, b.hands[1 - k].hold.nz].map((v) => +v.toFixed(2)).join(',') : '-', 'feet', b.feet, 'st', b.stamina.toFixed(2));
      if (h.state === 'grip') {
        moves++; last = t; took.push(h.hold);
        // (it took some other hold, lower: the body could not get up to that one; a person tries something else)
        if (Math.hypot(h.hold.x - target.x, h.hold.y - target.y, h.hold.z - target.z) > 0.3) { log('took another', (h.hold.y - foot[1]).toFixed(2)); if ((h.hold.y < target.y - 0.2 || (prevHold && Math.hypot(h.hold.x - prevHold.x, h.hold.y - prevHold.y, h.hold.z - prevHold.z) < 0.15)) && target.i >= 0) badAt(target); }
        target = null; state = 'climb'; return;
      }
      if (h.state === 'reach') return;
      // free: click it at the hold
      const dt = t - tS;
      if (!h.armed && dt > 0.08 && ((dt * 1000 | 0) % 350) < 12) { w.grab[k] = true; tries++; }
      if (tries > 3 || dt > 2.5) {
        // cannot get it: mark it, and put the hand back where it was
        badAt(target); log('miss', (target.y - foot[1]).toFixed(2));
        if (prevHold) { target = { x: prevHold.x, y: prevHold.y, z: prevHold.z, i: -1 }; prevHold = null; tries = 0; tS = t; }
        else { target = null; state = 'climb'; }
      }
    }
  });
  if (resting) rests.push(frac(resting.y) + resting.how);
  const up = pl.mode === 'loco' && pl.onGround && pl.pos.y > top - 0.35;
  if (!up && !why) why = (pl.mode === 'hang' ? 'still hanging' : pl.mode) + ' at ' + frac(highest) + ' after ' + limit + ' s';
  // how much like a ladder: the steps up between the holds the hands took in turn (their spread over their mean: a
  // ladder's are all alike, near 0), the share of those holds that take a whole hand, and the drain a second on the wall
  const ups = [];
  for (let i = 1; i < took.length; i++) { const d = took[i].y - took[i - 1].y; if (d > 0.05) ups.push(d); }
  const mean = ups.reduce((a, v) => a + v, 0) / (ups.length || 1), sd = Math.sqrt(ups.reduce((a, v) => a + (v - mean) * (v - mean), 0) / (ups.length || 1));
  const ladder = { spread: ups.length > 2 ? Math.round(sd / mean * 100) / 100 : null, whole: took.length ? Math.round(took.filter((o) => o.cls >= 2 && !o.two).length / took.length * 100) / 100 : null, drain: hangT ? Math.round(drained / hangT * 1000) / 1000 : 0 };
  out.bad = bad; out.took = took.map((o) => ({ x: o.x, y: o.y, z: o.z, nx: o.nx, nz: o.nz, cls: o.cls }));
  return Object.assign(out, { ladder, tier: tierOf(c.stretch), up, why: up ? '' : why, rests: rests.filter((r) => parseFloat(r) > 0.02 && parseFloat(r) < 0.98), least: Math.round(least * 100) / 100, moves, throws, missed, falls, seconds: Math.round(pl.time), high: frac(highest) });
}

function climbAll(world, seed, opts) {
  opts = opts || {};
  const C = cliffsOf(world, seed, opts.fresh);
  const T = G.make(world, seed), tiles = new G.Tiles(T);
  const res = [];
  C.cliffs.forEach((c, i) => {
    if (opts.one !== undefined && i !== opts.one) return;
    const W = local(T, tiles, c.foot[0], c.foot[2], 16);
    // (a cliff not got up is tried again, twice, knowing which holds would not do: as a person would, from the foot)
    const t0 = Date.now();
    let r = climbOne(W, c, opts), tries = 1;
    let best = r;
    while (!r.up && tries < 3 && !opts.trace) { const r2 = climbOne(W, c, Object.assign({}, opts, { bad: r.bad })); tries++; r2.bad = new Set([...r.bad, ...r2.bad]); r = r2; if (r.up || r.high > best.high) best = r; }
    // (what is told is the best of the tries: up, or the highest it got)
    if (best !== r) { best.bad = r.bad; r = best; }
    delete r.bad; if (!opts.took) delete r.took; r.tries = tries;
    r.i = i; r.ms = Date.now() - t0;
    res.push(r);
  });
  return { world, seed, reached: C.reached, cliffs: res };
}

function show(R) {
  console.log(R.world + ':' + R.seed + (R.reached ? '' : '  (the way did not reach the summit)'));
  for (const c of R.cliffs) {
    console.log('  #' + String(c.i).padEnd(3) + 'T' + c.tier + ' foot ' + String(c.foot).padStart(6) + '  high ' + String(c.height).padStart(5) + '  holds ' + String(c.holds).padStart(4) + '  ' +
      (c.up ? 'UP  ' : 'FAIL') + '  least ' + c.least.toFixed(2) + '  moves ' + String(c.moves).padStart(3) + (c.throws ? ' throws ' + c.throws + (c.missed ? ' (' + c.missed + ' missed)' : '') : '') + (c.falls ? ' falls ' + c.falls : '') + (c.tries > 1 ? ' try ' + c.tries : '') + '  ' + String(c.seconds).padStart(3) + ' s' +
      '  rests ' + (c.rests.join(',') || '-').padEnd(16) + ' ladder ' + (c.ladder.spread === null ? '-' : c.ladder.spread.toFixed(2)) + '/' + (c.ladder.whole === null ? '-' : c.ladder.whole.toFixed(2)) + '/' + c.ladder.drain.toFixed(3) + ' ' + (c.up ? '' : c.why + '  ') + '[' + c.stretch + '] ' + (c.ms / 1000).toFixed(1) + 's');
  }
  const n = R.cliffs.length, u = R.cliffs.filter((c) => c.up).length;
  console.log('  up ' + u + '/' + n);
}

// by tier, over every world and seed given: cliffs, how many go, how many need a throw, throws in all, the most on one
// cliff; and the ladder measure (median step spread, share of whole-hand holds, drain a second)
function tiers(outs) {
  const by = {};
  for (const o of outs) for (const c of o.cliffs) (by[o.world + ' T' + c.tier] = by[o.world + ' T' + c.tier] || []).push(c);
  const med = (a) => { a = a.filter((v) => v !== null).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : null; };
  console.log('\nby tier (' + outs.map((o) => o.world + ':' + o.seed).join(' ') + ')');
  console.log('  tier            cliffs   up   need a throw   throws (most)   step spread   whole-hand   drain/s   least stamina');
  for (const k of Object.keys(by).sort()) {
    const a = by[k], f = (v, n) => String(v === null ? '-' : v).padStart(n);
    console.log('  ' + k.padEnd(16) + f(a.length, 6) + f(a.filter((c) => c.up).length, 5) + f(a.filter((c) => c.throws > 0).length, 15) + f(a.reduce((q, c) => q + c.throws, 0), 10) + ' (' + Math.max(...a.map((c) => c.throws)) + ')' +
      f(med(a.map((c) => c.ladder.spread)), 12) + f(med(a.map((c) => c.ladder.whole)), 13) + f(med(a.map((c) => c.ladder.drain)), 10) + f(med(a.map((c) => c.least)), 14));
  }
}

if (require.main === module) {
  const args = process.argv.slice(2), flags = new Set(args.filter((a) => a.startsWith('--'))), pos = args.filter((a) => !a.startsWith('--'));
  if (pos[0] === 'all') {
    const { spawn } = require('child_process');
    const jobs = pos.slice(1).map((s) => s.split(':'));
    let left = jobs.length;
    const outs = new Array(jobs.length);
    jobs.forEach(([wd, sd], i) => {
      const p = spawn(process.execPath, [__filename, wd, sd, '--json'].concat(flags.has('--fresh') ? ['--fresh'] : []), { stdio: ['ignore', 'pipe', 'inherit'] });
      let s = ''; p.stdout.on('data', (d) => { s += d; });
      p.on('close', () => { try { outs[i] = JSON.parse(s.trim().split('\n').pop()); } catch (e) { outs[i] = { world: wd, seed: sd, cliffs: [], err: s.slice(-400) }; } if (--left === 0) { for (const o of outs) { if (o.err) console.log(o.world + ':' + o.seed + ' ERROR ' + o.err); else show(o); } tiers(outs.filter((o) => !o.err)); } });
    });
  } else {
    const [world, seed, one] = pos;
    if (!world || !seed) { console.log('usage: node tools/survey/climber.js <world> <seed> [cliff] [--fresh] [--json] [--trace]'); process.exit(2); }
    const R = climbAll(world, +seed, { fresh: flags.has('--fresh'), trace: flags.has('--trace'), one: one === undefined ? undefined : +one });
    if (flags.has('--json')) console.log(JSON.stringify(R)); else show(R);
  }
}
module.exports = { cliffsOf, climbOne, climbAll, holdsOf, plan, local };
