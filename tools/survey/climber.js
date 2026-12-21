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
    const cx = h.x - h.nx * 0.4, cz = h.z - h.nz * 0.4;
    h.stand = !W.blocked(cx - 0.24, h.y + 0.03, cz - 0.24, cx + 0.24, h.y + 1.75, cz + 0.24) && W.blocked(cx - 0.1, h.y - 0.12, cz - 0.1, cx + 0.1, h.y - 0.02, cz + 0.1);
  });
  void ys;
  return hs;
}

// a line up to the top, from two hands on holds (A on the hand of side sA, B on the other; B may be null): Dijkstra over
// (hold, side of the hand last put on it): from (i, s) the other hand (-s) goes to a hold j that two hands can hold
// with i (the game's own feasibleWith) and not past the hand on i (hands do not cross). Returns the first move,
// { side, hold }, or null. tired (0..1) weighs small holds; bad: holds tried and missed.
function plan(pl, hs, A, sA, B, G, tired, bad) {
  const top = G.y, atG = (o) => o.y >= top - 0.12 && (G.wide || Math.hypot(o.x - G.x, o.z - G.z) < 1.6);
  const n = hs.length, N = 2 * n, d = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N), via = new Uint8Array(N);
  const near = (o) => { let best = -1, bd = 0.3; for (const h of hs) { const q = Math.hypot(h.x - o.x, h.y - o.y, h.z - o.z); if (q < bd) { bd = q; best = h.i; } } return best; };
  const si = (i, s) => 2 * i + (s > 0 ? 1 : 0);
  const a = near(A), b = B ? near(B) : -1;
  if (a >= 0) d[si(a, sA)] = 0;
  if (b >= 0) d[si(b, -sA)] = 0.3; // (the upper hand moving first: a little dearer)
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
        if (bad.has(j) || q.y < o.y + 0.6 || q.y > o.y + GROUND || Math.hypot(q.x - o.x, q.z - o.z) > 1.6) continue;
        for (const v of [2 * j, 2 * j + 1]) if (!done[v] && d[u] + 3 < d[v]) { d[v] = d[u] + 3; prev[v] = u; via[v] = 1; }
      }
    }
    oth.side = s; oth.hold = o;
    const h = hand[s > 0 ? 0 : 1]; // the other hand: side -s
    const rx = o.nz, rz = -o.nx;
    for (let j = 0; j < n; j++) {
      const v = 2 * j + (s > 0 ? 0 : 1);
      if (done[v] || bad.has(j) || j === i) continue;
      const q = hs[j], dy = q.y - o.y;
      if (dy > THROW || dy < -0.5) continue;
      const along = (q.x - o.x) * rx + (q.z - o.z) * rz;
      if (along * -s < -0.02 || Math.abs(along) > ALONG + 0.3) continue;
      if (Math.abs(dy) < 0.05 && Math.abs(along) < 0.15) continue;
      if (q.nx * o.nx + q.nz * o.nz < -0.1) continue;
      if (dy <= STEP && !pl.feasibleWith(h, q.x, q.y, q.z, q.nx, q.nz, oth)) continue;
      if (dy > STEP) {
        // (out of reach of a hand moved from the other: a throw for it, both hands off, caught in the air)
        if (dy > THROW || Math.abs(along) > 0.6) continue;
        for (const v2 of [2 * j, 2 * j + 1]) { const c2 = d[u] + 4 + 4 * tired + (dy - STEP) * 2; if (!done[v2] && c2 < d[v2]) { d[v2] = c2; prev[v2] = u; via[v2] = 2; } }
        continue;
      }
      // (a move that does not gain height costs more)
      const w = cost(q) + (dy < 0.1 ? 0.8 : 0) + 0.3 * Math.abs(along);
      if (d[u] + w < d[v]) { d[v] = d[u] + w; prev[v] = u; via[v] = 0; }
    }
  }
  if (goal < 0) return null;
  const seq = [];
  for (let u = goal; u >= 0; u = prev[u]) seq.push(u);
  seq.reverse();
  if (seq.length < 2) return { side: 0, hold: null, steps: 0 };
  const f = seq[1];
  if (via[f] === 1) return { mantle: hs[seq[0] >> 1], steps: seq.length - 1 };
  if (via[f] === 2) return { throw: hs[f >> 1], steps: seq.length - 1 };
  return { side: (f & 1) ? 1 : -1, hold: hs[f >> 1], steps: seq.length - 1 };
}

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
  const bad = new Set(), rests = [];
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
  const log = opts.trace ? (...a) => console.log(pl.time.toFixed(2).padStart(6), ...a) : () => {};
  const limit = opts.seconds || 240;
  run(pl, limit, (t, w, b) => {
    w.mz = 0; w.mx = 0; w.grab = [false, false]; w.jump = false; w.run = false;
    if (b.mode === 'dead') { why = why || 'fell to death at ' + frac(highest); return 'stop'; }
    if (b.mode === 'loco' && b.onGround && b.pos.y > top - 0.35) return 'stop';
    const y = b.mode === 'hang' ? Math.min(...grips().map((h) => h.hold.y), 1e9) : b.pos.y;
    if (b.pos.y > highest + 0.15) { highest = b.pos.y; highT = t; }
    if (t - highT > 45) { why = why || 'stuck at ' + frac(highest) + ' (' + state + ')'; return 'stop'; }
    if (b.mode === 'hang') least = Math.min(least, b.stamina);

    // --- on its feet: at the foot, on a stance part way up, or fallen back to the foot
    if (b.mode !== 'hang') {
      target = null; mantle = null;
      if (!b.onGround) {
        // in the air (a throw, or a jump to get on): look at what it is going for, click the free hands at it
        if (thrown) thrown.flew = true;
        const q = thrown ? thrown.to : geton ? geton.pick : null;
        if (q) aimAt(b, w, q.x, q.y + 0.05, q.z); else w.pitch = 0.4;
        for (let i = 0; i < 2; i++) if (b.hands[i].state === 'free' && !b.hands[i].armed && ((b.tickN + i * 3) % 6) === 0) w.grab[i] = true;
        return;
      }
      if (thrown) { why = why || 'missed a throw at ' + frac(thrown.to.y); thrown = null; }
      if (b.pos.y < foot[1] + 0.5 && moves > 0 && state !== 'approach') {
        if (b.exhausted || b.stamina < 0.2) { why = why || 'spent at ' + frac(highest) + ', fell off'; return 'stop'; }
        why = why || 'came off at ' + frac(highest);
        return 'stop';
      }
      // rest on a stance
      if (b.stamina < REST_TO && b.pos.y > foot[1] + 1 && (resting || b.stamina < REST_BELOW)) {
        if (!resting) { resting = { y: b.pos.y, how: 's', t }; }
        w.yaw = yaw0; w.pitch = 0.4; return;
      }
      if (resting) { rests.push(frac(resting.y) + resting.how); resting = null; }
      // the hold to get on by (chosen once, then kept a few seconds): the highest in reach from here that a line goes on
      // from; if none, the lowest above that does, jumped for
      if (!geton || t - geton.t > 4) {
        if (geton) { bad.add(geton.pick.i); log('could not get on at', (geton.pick.y - foot[1]).toFixed(2)); }
        const eyeY = b.pos.y, Gl = goalOver(eyeY + 0.4), R = b.eye.y + 0.65 - eyeY; // (the shoulder's reach from the ground)
        const reach = hs.filter((h) => h.y > eyeY + 0.6 && h.y < eyeY + R && !bad.has(h.i) && Math.hypot(h.x - b.pos.x, h.z - b.pos.z) < 3).sort((a, b2) => b2.y - a.y);
        let pick = reach.slice(0, 40).find((h) => canGo(h, Gl));
        if (!pick) pick = hs.filter((h) => h.y >= eyeY + R && h.y < eyeY + 3.1 && !bad.has(h.i) && Math.hypot(h.x - b.pos.x, h.z - b.pos.z) < 2.5).sort((a, b2) => a.y - b2.y).slice(0, 40).find((h) => canGo(h, Gl));
        if (!pick) { why = why || 'no line up from the feet at ' + frac(eyeY) + ' (' + reach.length + ' holds in reach)'; return 'stop'; }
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
    if (thrown && thrown.flew && b.mode === 'hang') { log('caught', (y - foot[1]).toFixed(2)); thrown = null; state = 'climb'; target = null; last = t; }
    const g = grips();
    if (!g.length) return;
    const hi = Math.max(...g.map((h) => h.hold.y)), Gh = goalOver(hi - 0.15);
    // over the top (or onto the stance it was making for)
    if (hi >= Gh.y - 0.12 && (g.length === 2 || target === null)) {
      const up = g.find((h) => h.hold.y === hi).hold; aimAt(b, w, up.x - up.nx * 0.5, Gh.y + 0.4, up.z - up.nz * 0.5); w.pitch = -0.2; w.mz = 1; target = null; state = 'over';
      if (t - tS > 4 && state === 'over') { tS = t; }
      return;
    }
    if (thrown) {
      // coil (Space held) for as long as the height wants, looking at the hold, then let go and catch
      const q = thrown.to;
      aimAt(b, w, q.x, q.y + 0.25, q.z);
      if (!thrown.ch) { const rise = Math.max(0.2, q.y + 0.25 - b.eye.y), v = Math.sqrt(2 * 22 * rise); thrown.ch = Math.max(0.05, Math.min(1, (v - 5.6) / 3.6)) * 0.5 + 0.02; }
      if (t - thrown.t < thrown.ch) { w.jump = true; return; }
      return;
    }
    if (mantle) {
      // onto the stance over the hold: look over it and hold W (a few seconds at most)
      aimAt(b, w, mantle.x - mantle.nx * 0.6, mantle.y + 0.5, mantle.z - mantle.nz * 0.6); w.pitch = -0.2; w.mz = 1;
      if (t - tS > 4) { bad.add(mantle.i); mantle = null; state = 'climb'; }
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
        if (b.stamina >= REST_TO || b.drain <= 0 || t - resting.t > 60) { rests.push(frac(resting.y) + resting.how); resting = null; }
        else { w.yaw = yaw0; w.pitch = 0.4; return; }
      } else if (b.drain > 0.005 && b.stamina < REST_BELOW) {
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
      if (!target) { why = 'no hold in reach at ' + frac(hi) + ' (' + (hi - foot[1]).toFixed(1) + ' m up, making for ' + (Gh.y - hi).toFixed(2) + ' m over the upper hand)'; return 'stop'; }
      state = 'pull'; tS = t; tries = 0; prevHold = H2[k].hold;
      log('move', k, 'from', (prevHold.y - foot[1]).toFixed(2), 'to', (target.y - foot[1]).toFixed(2), 'cls', target.cls, 'st', b.stamina.toFixed(2));
    }
    const h = b.hands[k];
    aimAt(b, w, target.x, target.y + 0.02, target.z);
    if (state === 'pull') {
      // pull up until the shoulder is in reach of the hold (or the pull stops getting anywhere)
      const need = target.y - 0.75;
      if (b.eye.y < need && t - tS < 1.2 && !(b.stallT > 0.35)) { w.mz = 1; return; }
      state = 'free'; tS = t;
    }
    w.mz = 1; // (held, so the body does not sag on one hand)
    if (state === 'free') {
      if (h.state === 'grip') { if (t - tS < 0.05) w.grab[k] = true; return; }
      state = 'reach'; tS = t; return;
    }
    if (state === 'reach') {
      if (h.state === 'grip') {
        moves++; last = t;
        if (Math.hypot(h.hold.x - target.x, h.hold.y - target.y, h.hold.z - target.z) > 0.3) log('took another', (h.hold.y - foot[1]).toFixed(2));
        target = null; state = 'climb'; return;
      }
      if (h.state === 'reach') return;
      // free: click it at the hold
      const dt = t - tS;
      if (!h.armed && dt > 0.08 && ((dt * 1000 | 0) % 700) < 12) { w.grab[k] = true; tries++; }
      if (tries > 3) {
        // cannot get it: mark it, and put the hand back where it was
        bad.add(target.i); log('miss', (target.y - foot[1]).toFixed(2));
        if (prevHold) { target = { x: prevHold.x, y: prevHold.y, z: prevHold.z, i: -1 }; prevHold = null; tries = 0; tS = t; }
        else { target = null; state = 'climb'; }
      }
    }
  });
  if (resting) rests.push(frac(resting.y) + resting.how);
  const up = pl.mode === 'loco' && pl.onGround && pl.pos.y > top - 0.35;
  if (!up && !why) why = (pl.mode === 'hang' ? 'still hanging' : pl.mode) + ' at ' + frac(highest) + ' after ' + limit + ' s';
  return Object.assign(out, { up, why: up ? '' : why, rests: rests.filter((r) => parseFloat(r) > 0.02 && parseFloat(r) < 0.98), least: Math.round(least * 100) / 100, moves, throws, seconds: Math.round(pl.time), high: frac(highest) });
}

function climbAll(world, seed, opts) {
  opts = opts || {};
  const C = cliffsOf(world, seed, opts.fresh);
  const T = G.make(world, seed), tiles = new G.Tiles(T);
  const res = [];
  C.cliffs.forEach((c, i) => {
    if (opts.one !== undefined && i !== opts.one) return;
    const W = local(T, tiles, c.foot[0], c.foot[2], 16);
    const t0 = Date.now(), r = climbOne(W, c, opts);
    r.i = i; r.ms = Date.now() - t0;
    res.push(r);
  });
  return { world, seed, reached: C.reached, cliffs: res };
}

function show(R) {
  console.log(R.world + ':' + R.seed + (R.reached ? '' : '  (the way did not reach the summit)'));
  for (const c of R.cliffs) {
    console.log('  #' + String(c.i).padEnd(3) + 'foot ' + String(c.foot).padStart(6) + '  high ' + String(c.height).padStart(5) + '  holds ' + String(c.holds).padStart(4) + '  ' +
      (c.up ? 'UP  ' : 'FAIL') + '  least ' + c.least.toFixed(2) + '  moves ' + String(c.moves).padStart(3) + (c.throws ? ' throws ' + c.throws : '') + '  ' + String(c.seconds).padStart(3) + ' s' +
      '  rests ' + (c.rests.join(',') || '-').padEnd(16) + ' ' + (c.up ? '' : c.why + '  ') + '[' + c.stretch + '] ' + (c.ms / 1000).toFixed(1) + 's');
  }
  const n = R.cliffs.length, u = R.cliffs.filter((c) => c.up).length;
  console.log('  up ' + u + '/' + n);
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
      p.on('close', () => { try { outs[i] = JSON.parse(s.trim().split('\n').pop()); } catch (e) { outs[i] = { world: wd, seed: sd, cliffs: [], err: s.slice(-400) }; } if (--left === 0) for (const o of outs) { if (o.err) console.log(o.world + ':' + o.seed + ' ERROR ' + o.err); else show(o); } });
    });
  } else {
    const [world, seed, one] = pos;
    if (!world || !seed) { console.log('usage: node tools/survey/climber.js <world> <seed> [cliff] [--fresh] [--json] [--trace]'); process.exit(2); }
    const R = climbAll(world, +seed, { fresh: flags.has('--fresh'), trace: flags.has('--trace'), one: one === undefined ? undefined : +one });
    if (flags.has('--json')) console.log(JSON.stringify(R)); else show(R);
  }
}
module.exports = { cliffsOf, climbOne, climbAll, holdsOf, plan, local };
