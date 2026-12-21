// route.js — can a body get from the start to the summit, and what does the fastest way ask of it move by move.
// A graph over the places a body can stand (each top with headroom, per half-metre column) and hang (each hold on a
// face), within a corridor either side of the planned way up; its edges are moves, each with a kind, a cost in
// seconds, and how far a miss falls. The shortest way by time, what it is made of, what it costs with each kind of
// move taken away, where a wrong move is tempting, and the deadliest moves on it. One life: no edge is a fatal fall.
// How far to trust it (test/t_route_moves.js drives a body over the moves of the ways it finds, the Fells 1013):
// jumps, vaults, kicks, drops and a run along one wall and off it to a second hold up when driven, though a body
// lands a wall run some metres short of where the survey puts it; climbing is from reading src/player.js (a hold up
// to 0.82 m over the last is close, to 1.3 m far, further a throw, taken only where there is no way without) and the
// borrowed hand-over-hand driver gets up few of the climbs, so a climb's seconds and whether it goes are the least
// sure thing here. Stamina is not counted.
// The result also has: bait (all of it; onLine: within 2 m of the way), baitCount, baitWorst; kills (the moves whose miss
// kills), cautious (the way of one who takes no such move where there is another), decisions (where to stand and
// look before each spell of a move that is not walking).
//   node tools/survey/route.js <world> <seed> [out.png] [--r metres either side of the way: 30] [--ban kind,kind] [--json]
'use strict';
const fs = require('fs');
const G = require('./gen');
const { Image } = require('./png');

const CELL = 0.5, MINW = 0.12;
const HAND = 0.82; // (how far a hand goes over the other: player.js feasibleWith, hi + shoulderDrop - R > lo + hangTopMax)
const THROW = 1 << 15; // (a throw from hold to hold: only where there is no way without one)
const KINDS = ['walk', 'step', 'drop', 'vault', 'catch', 'kick', 'jump', 'climb', 'wallrun', 'crawl'];
const K = Object.fromEntries(KINDS.map((k, i) => [k, i]));
const COLOUR = { walk: [150, 170, 120], step: [200, 190, 110], drop: [110, 150, 210], vault: [240, 160, 60], catch: [230, 100, 50], kick: [190, 40, 40], jump: [250, 220, 40], climb: [130, 90, 170], wallrun: [30, 170, 170], crawl: [120, 90, 60] };
// the body (src/player.js PA.TUNE; the envelopes checked against a driven body by test/t_route_moves.js)
const P = {
  stand: 1.75, crouch: 1.0, run: 6.2, walkV: 2.8, crawlV: 1.4, g: 22, jumpV: 7.2,
  stepUp: 0.52, stepDown: 0.54, vaultTop: 1.25, catchTop: 3.15, kickTop: 4.0, lipOver: 2.1,
  stun: 3.6, kill: 9.5, range: 0.92, // (the share of a ballistic jump's reach counted on)
};
// seconds in the air of a jump that lands dy over where it left
const airTime = (dy) => (P.jumpV + Math.sqrt(Math.max(0, P.jumpV * P.jumpV - 2 * P.g * dy))) / P.g;
// the speed a run of r metres straight up to a jump gives
const runSpeed = (r) => Math.min(P.run, P.walkV + (P.run - P.walkV) * Math.min(1, r / 3.5));
const fallTime = (h) => Math.sqrt((2 * Math.max(0, h)) / P.g);

class Edges {
  constructor() { this.n = 0; this.cap = 1 << 16; this.from = new Int32Array(this.cap); this.to = new Int32Array(this.cap); this.cost = new Float32Array(this.cap); this.kind = new Uint8Array(this.cap); this.mask = new Uint16Array(this.cap); this.fall = new Float32Array(this.cap); this.aux = new Float32Array(this.cap); }
  add(a, b, cost, kind, fall, mask, aux) {
    if (this.n === this.cap) {
      this.cap *= 2;
      for (const k of ['from', 'to', 'cost', 'kind', 'mask', 'fall', 'aux']) { const o = this[k], q = new o.constructor(this.cap); q.set(o); this[k] = q; }
    }
    const i = this.n++;
    this.from[i] = a; this.to[i] = b; this.cost[i] = cost; this.kind[i] = kind; this.mask[i] = (mask || 0) | (1 << kind); this.fall[i] = fall || 0; this.aux[i] = aux || 0;
  }
}

// ---------------------------------------------------------------------------------------------------- the ground
// Every column's rock as spans of height, and the places to stand: each top with room over it for a crouched body.
function buildGrid(list) {
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const t of list) { x0 = Math.min(x0, t.x0); z0 = Math.min(z0, t.z0); x1 = Math.max(x1, t.x1); z1 = Math.max(z1, t.z1); }
  const I0 = Math.round(x0 / CELL), J0 = Math.round(z0 / CELL), nx = Math.round((x1 - x0) / CELL), nz = Math.round((z1 - z0) / CELL);
  const raw = new Array(nx * nz), have = new Uint8Array(nx * nz);
  const put = (b, solid) => {
    if (!solid) return;
    let ia = Math.ceil((b.x0 + MINW) / CELL - 1 - 1e-6) - I0, ib = Math.floor((b.x1 - MINW) / CELL + 1e-6) - I0;
    let ja = Math.ceil((b.z0 + MINW) / CELL - 1 - 1e-6) - J0, jb = Math.floor((b.z1 - MINW) / CELL + 1e-6) - J0;
    if (ia > ib) { if (b.x1 - b.x0 < 0.05) return; ia = ib = Math.floor((b.x0 + b.x1) / 2 / CELL) - I0; }
    if (ja > jb) { if (b.z1 - b.z0 < 0.05) return; ja = jb = Math.floor((b.z0 + b.z1) / 2 / CELL) - J0; }
    const f = (b.noLedge ? 1 : 0) | (b.slab ? 2 : 0);
    for (let j = Math.max(0, ja); j <= Math.min(nz - 1, jb); j++) for (let i = Math.max(0, ia); i <= Math.min(nx - 1, ib); i++) (raw[j * nx + i] || (raw[j * nx + i] = [])).push(b.y0, b.y1, f);
  };
  for (const t of list) {
    const ia = Math.round(t.x0 / CELL) - I0, ja = Math.round(t.z0 / CELL) - J0, n = Math.round((t.x1 - t.x0) / CELL);
    for (let j = 0; j < n; j++) have.fill(1, (ja + j) * nx + ia, (ja + j) * nx + ia + n);
    for (const b of t.boxes) put(b, true);
    for (const e of t.extras || []) put(e, !e.thin);
  }
  // spans, merged, bottom up; a node on each top with a metre or more of air over it
  const solStart = new Int32Array(nx * nz + 1), cellStart = new Int32Array(nx * nz + 1);
  const sy0 = [], sy1 = [], sf = [], ny = [], nh = [], nf = [], nc = [];
  const idx = [];
  for (let c = 0; c < nx * nz; c++) {
    solStart[c] = sy0.length; cellStart[c] = ny.length;
    const r = raw[c];
    if (!r) continue;
    const m = r.length / 3;
    idx.length = 0;
    for (let k = 0; k < m; k++) idx.push(k);
    idx.sort((a, b) => r[a * 3] - r[b * 3]);
    let a = r[idx[0] * 3], b = r[idx[0] * 3 + 1], f = r[idx[0] * 3 + 2];
    const s0 = sy0.length;
    for (let q = 1; q <= m; q++) {
      const k = idx[q];
      if (q < m && r[k * 3] <= b + 0.02) { if (r[k * 3 + 1] > b + 1e-4) { b = r[k * 3 + 1]; f = r[k * 3 + 2]; } else if (Math.abs(r[k * 3 + 1] - b) <= 1e-4) f &= r[k * 3 + 2]; continue; }
      sy0.push(a); sy1.push(b); sf.push(f);
      if (q < m) { a = r[k * 3]; b = r[k * 3 + 1]; f = r[k * 3 + 2]; }
    }
    for (let s = s0; s < sy0.length; s++) {
      const head = s + 1 < sy0.length ? sy0[s + 1] - sy1[s] : 99;
      if (head >= P.crouch - 0.01 && !(sf[s] & 2)) { ny.push(sy1[s]); nh.push(head); nf.push(sf[s]); nc.push(c); }
    }
  }
  solStart[nx * nz] = sy0.length; cellStart[nx * nz] = ny.length;
  return { I0, J0, nx, nz, have, solStart, sy0: Float32Array.from(sy0), sy1: Float32Array.from(sy1), cellStart, nStand: ny.length, ny, nh, nf, nc };
}

// ---------------------------------------------------------------------------------------------------- the graph
function analyse(T, tiles, opts) {
  opts = opts || {};
  const clock = {}, tick = (name, t0) => { clock[name] = (clock[name] || 0) + (Date.now() - t0) / 1000; };
  const R = opts.r || 30, rt = T.route(); // (40 m either side is 200 tiles, a minute of growing on its own)
  let t0 = Date.now();
  const grown = tiles.ms, list = tiles.along(rt, R);
  clock.tiles = (tiles.ms - grown) / 1000;
  t0 = Date.now();
  const g = buildGrid(list), { I0, J0, nx, nz, have, solStart, sy0, sy1, cellStart } = g;
  // nodes: the places to stand first, then (later stages) the places to hang
  const X = [], Y = g.ny.slice(), Z = [], HEAD = g.nh, FLAG = g.nf, CELLOF = g.nc;
  for (let n = 0; n < g.nStand; n++) { const c = CELLOF[n]; X.push((I0 + (c % nx) + 0.5) * CELL); Z.push((J0 + ((c / nx) | 0) + 0.5) * CELL); }
  tick('grid', t0);

  const cellAt = (x, z) => { const i = Math.floor(x / CELL) - I0, j = Math.floor(z / CELL) - J0; return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i; };
  // nothing solid in a column between two heights
  const free = (c, a, b) => { for (let s = solStart[c], e = solStart[c + 1]; s < e; s++) { if (sy0[s] >= b - 0.01) return true; if (sy1[s] > a + 0.01) return false; } return true; };
  // the top of the rock under a height in a column (-1e9: none)
  const floorY = (c, y) => { let f = -1e9; for (let s = solStart[c], e = solStart[c + 1]; s < e; s++) { if (sy1[s] <= y + 0.01) f = sy1[s]; else break; } return f; };
  // the place to stand in a column with its top between two heights (the highest; -1: none)
  const nodeIn = (c, lo, hi) => { for (let n = cellStart[c + 1] - 1; n >= cellStart[c]; n--) { const y = Y[n]; if (y <= hi + 0.01) return y >= lo - 0.01 ? n : -1; } return -1; };
  const E = new Edges();
  const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const NS = g.nStand, rim = new Uint8Array(NS);
  // how far the ground falls away behind a body that faces (di, dj): what a missed move up costs
  const behind = (n, di, dj) => { const c = CELLOF[n], i = (c % nx) - di, j = ((c / nx) | 0) - dj; if (i < 0 || j < 0 || i >= nx || j >= nz || !have[j * nx + i]) return 0; const f = floorY(j * nx + i, Y[n] + 0.5); return f < -1e8 ? 0 : Math.max(0, Y[n] - f); };

  // ---- walking, stepping, crawling; dropping; vaulting and catching a lip (to the next column)
  t0 = Date.now();
  const walkTo = (a, c2) => {
    const ya = Y[a], b = nodeIn(c2, ya - P.stepDown, ya + P.stepUp);
    if (b < 0) return -1;
    const top = Math.max(ya, Y[b]);
    if (!free(c2, top, top + P.crouch) || !free(CELLOF[a], ya, top + P.crouch)) return -1;
    return b;
  };
  for (let a = 0; a < NS; a++) {
    const c = CELLOF[a], i = c % nx, j = (c / nx) | 0, ya = Y[a];
    let walked = 0;
    for (let d = 0; d < 8; d++) {
      const di = D8[d][0], dj = D8[d][1], i2 = i + di, j2 = j + dj;
      if (i2 < 0 || j2 < 0 || i2 >= nx || j2 >= nz) continue;
      const c2 = j2 * nx + i2;
      if (!have[c2]) continue;
      const b = walkTo(a, c2);
      if (b >= 0) {
        if (d >= 4 && (walkTo(a, j * nx + i2) < 0 || walkTo(a, j2 * nx + i) < 0)) continue;
        walked++;
        const yb = Y[b], top = Math.max(ya, yb), len = Math.hypot(di, dj) * CELL;
        const low = !free(c2, top, top + P.stand) || !free(c, ya, top + P.stand);
        if (low) E.add(a, b, len / P.crawlV, K.crawl, 0);
        else if (Math.abs(yb - ya) > 0.3) E.add(a, b, len / P.run + 0.06, K.step, 0);
        else E.add(a, b, len / P.run, K.walk, 0);
        continue;
      }
      if (d >= 4) continue;
      // down: off the edge onto whatever is under it
      if (free(c2, ya, ya + P.stand)) {
        const f = floorY(c2, ya), h = ya - f;
        if (h > P.stepDown && h < P.kill - 0.5) {
          const b2 = nodeIn(c2, f, f);
          if (b2 >= 0) { const v = Math.sqrt(2 * P.g * h); E.add(a, b2, fallTime(h) + 0.15 + (h > P.stun ? 0.35 + 0.45 * ((v - 12.5) / 8) : 0), K.drop, h); }
        }
      }
      // up: a jump onto a low top, or to a lip caught and pulled over
      for (let n = cellStart[c2 + 1] - 1; n >= cellStart[c2]; n--) {
        const dy = Y[n] - ya;
        if (dy <= P.stepUp) break;
        if (dy > P.catchTop) continue;
        if ((FLAG[n] & 1) && dy > 1.0) continue;
        if (!free(c, ya, Y[n] + P.crouch) || HEAD[a] < P.stand) continue;
        if (dy <= P.vaultTop) E.add(a, n, 0.45 + 0.2 * dy, K.vault, behind(a, di, dj));
        else E.add(a, n, 0.9 + 0.45 * dy, K.catch, behind(a, di, dj));
      }
    }
    if (walked < 8) rim[a] = 1;
  }
  tick('walk', t0);

  // ---- running jumps over a gap, to land on a top or to catch a lip
  t0 = Date.now();
  const OFF = [];
  for (let dj = -12; dj <= 12; dj++) for (let di = -12; di <= 12; di++) { const d = Math.hypot(di, dj) * CELL; if (d >= 1 && d <= 6.01) OFF.push([di, dj, d]); }
  // metres of level running straight up to a take-off
  const runUp = (a, ux, uz) => {
    let y = Y[a], r = 0;
    for (let k = 1; k <= 8; k++) {
      const c = cellAt(X[a] - ux * k * CELL, Z[a] - uz * k * CELL);
      if (c < 0) break;
      const n = nodeIn(c, y - 0.3, y + 0.3);
      if (n < 0 || HEAD[n] < P.stand) break;
      y = Y[n]; r = k * CELL;
    }
    return r;
  };
  for (let a = 0; a < NS; a++) {
    if (!rim[a] || HEAD[a] < P.stand) continue;
    const c = CELLOF[a], i = c % nx, j = (c / nx) | 0, ya = Y[a], xa = X[a], za = Z[a];
    for (let o = 0; o < OFF.length; o++) {
      const di = OFF[o][0], dj = OFF[o][1], D = OFF[o][2], i2 = i + di, j2 = j + dj;
      if (i2 < 0 || j2 < 0 || i2 >= nx || j2 >= nz) continue;
      const c2 = j2 * nx + i2;
      for (let b = cellStart[c2 + 1] - 1; b >= cellStart[c2]; b--) {
        const dy = Y[b] - ya;
        if (dy > P.catchTop) continue;
        if (dy < -P.stun) break;
        if (!rim[b]) continue;
        // to land on it, or (higher) to catch its lip: the time in the air and the reach it needs
        const land = dy <= 0.9, need = land ? D - CELL : D - 0.9;
        if (!land && (FLAG[b] & 1)) continue;
        const tt = land ? airTime(dy) : Math.min(0.645, airTime(dy - P.lipOver));
        if (!land && (dy - P.lipOver > 1.15 || (Math.abs(di) > 1 && Math.abs(dj) > 1 && Math.min(Math.abs(di), Math.abs(dj)) * 1.75 > Math.max(Math.abs(di), Math.abs(dj))))) continue;
        if (need > P.range * P.run * tt) continue;
        const ux = di / (D / CELL), uz = dj / (D / CELL);
        const v = runSpeed(runUp(a, ux, uz));
        if (need > P.range * v * tt) continue;
        // the arc: clear of the rock all the way, and over a gap (not ground that could be walked)
        const steps = Math.ceil(D / 0.25);
        let ok = true, gap = false, low = ya;
        for (let s = 1; s < steps && ok; s++) {
          const u = s / steps, cc = cellAt(xa + ux * D * u, za + uz * D * u);
          if (cc === c || cc === c2) continue;
          if (cc < 0 || !have[cc]) { ok = false; break; }
          const t = u * tt, y = ya + P.jumpV * t - 0.5 * P.g * t * t;
          if (!free(cc, y + 0.05, y + P.stand - 0.1)) { ok = false; break; }
          const f = floorY(cc, y + 0.05);
          if (f < low) low = f;
          if (f < ya + dy * u - 0.75) gap = true;
        }
        if (!ok || !gap) continue;
        if (!free(c2, Y[b], Y[b] + P.crouch) || !free(c, ya, ya + P.stand + 0.6)) continue;
        if (land) E.add(a, b, tt + 0.1, K.jump, Math.min(99, ya - low), 0, D);
        else E.add(a, b, tt + 0.9 + 0.45 * Math.max(0.5, dy - 1), K.jump, Math.min(99, ya - low), 1 << K.catch, D);
      }
    }
  }
  tick('jump', t0);

  // ---- a run at a wall and a kick off it, to a lip too high to catch from a jump alone
  t0 = Date.now();
  for (let a = 0; a < NS; a++) {
    if (HEAD[a] < P.stand) continue;
    const c = CELLOF[a], i = c % nx, j = (c / nx) | 0, ya = Y[a];
    for (let d = 0; d < 4; d++) {
      const di = D8[d][0], dj = D8[d][1], i2 = i + di, j2 = j + dj;
      if (i2 < 0 || j2 < 0 || i2 >= nx || j2 >= nz) continue;
      const c2 = j2 * nx + i2;
      for (let n = cellStart[c2 + 1] - 1; n >= cellStart[c2]; n--) {
        const dy = Y[n] - ya;
        if (dy <= P.catchTop) break;
        if (dy > P.kickTop || (FLAG[n] & 1)) continue;
        // (a wall to kick: rock in front from the knee to over the head)
        if (free(c2, ya + 0.3, ya + 2.3) || !free(c, ya, Y[n] + P.crouch) || runUp(a, di, dj) < 1.5) continue;
        E.add(a, n, 1.3 + 0.45 * dy, K.kick, behind(a, di, dj), 1 << K.catch);
      }
    }
  }
  tick('kick', t0);

  // ---- running along a wall: off an edge beside a wall whose face lies along the grid, along it for up to 1.6 s,
  // and (a jump off it) across to a second wall and along that; landing on the first ground the body meets
  t0 = Date.now();
  const inGrid = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && have[j * nx + i];
  // rock beside the body at the knee and the hip, feet at y
  const wallAt = (i, j, y) => inGrid(i, j) && !free(j * nx + i, y + 0.3, y + 0.45) && !free(j * nx + i, y + 0.85, y + 1.0);
  // ... and standing 1.9 m over the ground the body left
  const tallAt = (i, j, y, from) => { if (!wallAt(i, j, y)) return false; for (let q = y + 1.0; q < from + 1.9; q += 0.2) if (free(j * nx + i, q, q + 0.2)) return false; return true; };
  const WV = 7.2, best = new Map();
  const give = (a, b, t, fall, aux, mask) => { const o = best.get(b); if (!o || o[0] > t) best.set(b, [t, fall, aux, mask]); };
  // what the body meets in a column with its feet at y: 1 it lands (node), 2 it catches a lip (node), 3 it is stopped, 0 nothing
  const meet = (c, y, out) => {
    const f = floorY(c, y + 0.3);
    // (ground at the feet is landed on; ground a hand's breadth or more over them is a lip to be caught)
    if (f >= y - 0.05) { out.n = nodeIn(c, f, f); return out.n < 0 ? 3 : f <= y + 0.1 ? 1 : (FLAG[out.n] & 1) ? 3 : 2; }
    if (free(c, y + 0.05, y + 1.7)) return 0;
    for (let n = cellStart[c]; n < cellStart[c + 1]; n++) if (Y[n] > y + 0.3 && Y[n] <= y + 2.0) { out.n = n; return (FLAG[n] & 1) || !free(c, Y[n], Y[n] + P.crouch) ? 3 : 2; }
    return 3;
  };
  const met = { n: -1 };
  // a run along the wall on side (sx, sz) of the lane through column (i, j), going (ux, uz); then falling on
  const runAlong = (a, i, j, ux, uz, sx, sz, y, vy, t, low, depth, runs) => {
    const ya = Y[a], dt = CELL / WV;
    let tr = 0, onWall = true;
    for (let k = 0; k < 70; k++) {
      i += ux; j += uz; t += dt; tr += dt;
      if (!inGrid(i, j)) return;
      if (onWall) {
        vy -= (tr < 0.9 ? 5 : 5 + 26 * (tr - 0.9)) * dt;
        if (tr > 1.6) onWall = false;
        else if (!wallAt(i + sx, j + sz, y)) {
          // (a wall a stride off: the body is drawn in against it, and runs the lane beside it from there on, where
          // anything standing out of the face stops it)
          if (inGrid(i + sx, j + sz) && free(j * nx + i + sz * nx + sx, y, y + 1.7) && wallAt(i + 2 * sx, j + 2 * sz, y)) { i += sx; j += sz; } else onWall = false;
        }
      }
      else vy -= P.g * dt;
      y += vy * dt;
      if (y < ya - 9 || vy < -19) return;
      const c = j * nx + i, m = meet(c, y, met);
      if (m === 3) return;
      const f = floorY(c, y + 0.3);
      if (f < low) low = f;
      if (m) { give(a, met.n, t + (m === 2 ? 0.9 + 0.45 * (Y[met.n] - y) : 0.1) + (vy < -12.5 ? 0.6 : 0), ya - low, runs, m === 2 ? 1 << K.catch : 0); return; }
      // a jump off the wall, looking along it or across to the other side
      if (onWall && depth > 0 && tr >= 0.3) for (const [ca, sa] of [[0.894, 0.447], [0.73, 0.685]]) leap(a, (I0 + i + 0.5) * CELL, (J0 + j + 0.5) * CELL, ux * ca - sx * sa, uz * ca - sz * sa, ux, uz, -sx, -sz, y, t, low, runs);
    }
  };
  // through the air off a wall, going (dx, dz): to land, or to take up a run along another wall on side (sx, sz)
  const leap = (a, x, z, dx, dz, ux, uz, sx, sz, y, t, low, runs) => {
    const ya = Y[a], dt = 0.25 / 7.0;
    let vy = 6.6, c0 = cellAt(x, z);
    for (let k = 0; k < 60; k++) {
      x += dx * 0.25; z += dz * 0.25; t += dt; vy -= P.g * dt; y += vy * dt;
      const c = cellAt(x, z);
      if (c < 0 || !have[c] || y < ya - 9 || vy < -19) return;
      if (c === c0) continue;
      c0 = c;
      const m = meet(c, y, met);
      if (m === 3) return;
      const f = floorY(c, y + 0.3);
      if (f < low) low = f;
      if (m) { give(a, met.n, t + (m === 2 ? 0.9 + 0.45 * (Y[met.n] - y) : 0.1) + (vy < -12.5 ? 0.6 : 0), ya - low, runs + 0.5, m === 2 ? 1 << K.catch : 0); return; }
      const i = c % nx, j = (c / nx) | 0, from = Math.min(y, ya);
      if (k * dt >= 0.18 && vy > -11 && (tallAt(i + sx, j + sz, y, from) || (free(c + sz * nx + sx, y, y + 1.7) && tallAt(i + 2 * sx, j + 2 * sz, y, from)))) {
        runAlong(a, i, j, ux, uz, sx, sz, y, Math.min(3, Math.max(vy > -4 ? 2.6 : 1, vy * 0.4 + 1.3)), t, low, 0, runs + 1);
        return;
      }
    }
  };
  for (let a = 0; a < NS; a++) {
    if (!rim[a] || HEAD[a] < P.stand) continue;
    const c = CELLOF[a], i = c % nx, j = (c / nx) | 0, ya = Y[a];
    best.clear();
    for (let d = 0; d < 4; d++) {
      const ux = D8[d][0], uz = D8[d][1];
      if (!inGrid(i + ux, j + uz) || floorY(c + uz * nx + ux, ya + 0.3) > ya - P.stepDown || !free(c + uz * nx + ux, ya, ya + 1.7)) continue;
      for (const sg of [1, -1]) {
        const sx = -uz * sg, sz = ux * sg;
        // the wall: beside the first or second stride into the air, a stride off at most
        if (!(tallAt(i + ux + sx, j + uz + sz, ya, ya) || tallAt(i + 2 * ux + sx, j + 2 * uz + sz, ya, ya) || (inGrid(i + ux + sx, j + uz + sz) && free(c + (uz + sz) * nx + ux + sx, ya, ya + 1.7) && (tallAt(i + ux + 2 * sx, j + uz + 2 * sz, ya, ya) || tallAt(i + 2 * ux + 2 * sx, j + 2 * uz + 2 * sz, ya, ya))))) continue;
        if (runUp(a, ux, uz) < 1.0) continue;
        runAlong(a, i, j, ux, uz, sx, sz, ya, 3.0, 0, ya, 1, 1);
      }
    }
    for (const [b, o] of best) if (b !== a) E.add(a, b, o[0], K.wallrun, Math.min(99, o[1]), o[3], o[2]);
  }
  tick('wallrun', t0);

  // ---- climbing by holds: every top edge with air in front of it is a hold (src/world.js works them out); a place to
  // hang is a hold with a body's room in the column in front of it and nothing to stand on within reach under it
  t0 = Date.now();
  const PA = G.load(), Wd = new PA.World();
  for (const t of list) {
    for (const s of t.boxes) Wd.add(s.x0, s.y0, s.z0, s.x1, s.y1, s.z1, { noLedge: s.noLedge, slab: s.slab });
    for (const e of t.extras || []) Wd.add(e.x0, e.y0, e.z0, e.x1, e.y1, e.z1, { kind: e.kind, thin: !!e.thin, sides: e.sides });
  }
  Wd.buildLedges();
  tick('holds', t0);
  t0 = Date.now();
  const HY = [], HCLS = [], HTOP = [], HKEY = [], HPX = [], HPZ = [], hangAt = new Map(); // (hang node n is node NS + n)
  const DN = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const bx of Wd.boxes) {
    if (!bx.ledges) continue;
    for (const L of bx.ledges) {
      const d = L.nx > 0 ? 0 : L.nx < 0 ? 1 : L.nz > 0 ? 2 : 3;
      for (let k = Math.floor(L.lo / CELL); k <= Math.floor((L.hi - 1e-6) / CELL); k++) {
        const ta = Math.max(L.lo, k * CELL), tb = Math.min(L.hi, (k + 1) * CELL);
        if (tb - ta < 0.05) continue;
        const t = (ta + tb) / 2, ax = L.alongZ ? L.e + L.nx * 0.25 : t, az = L.alongZ ? t : L.e + L.nz * 0.25;
        const ac = cellAt(ax, az);
        if (ac < 0 || !have[ac]) continue;
        const f = floorY(ac, L.y - 0.3);
        if (L.y - f < 1.25 || !free(ac, Math.max(f, L.y - 1.3), L.y + 0.1)) continue;
        const key = ac * 4 + d;
        let arr = hangAt.get(key);
        if (!arr) hangAt.set(key, (arr = []));
        let top = -1;
        if (!bx.thin) { const tc = cellAt(L.alongZ ? L.e - L.nx * 0.25 : t, L.alongZ ? t : L.e - L.nz * 0.25); if (tc >= 0) top = nodeIn(tc, L.y - 0.05, L.y + 0.3); }
        const same = arr.find((h) => Math.abs(HY[h] - L.y) < 0.1);
        if (same !== undefined) { if (L.cls > HCLS[same]) HCLS[same] = L.cls; if (HTOP[same] < 0) HTOP[same] = top; continue; }
        arr.push(HY.length);
        HY.push(L.y); HCLS.push(L.cls); HTOP.push(top); HKEY.push(key); HPX.push(L.alongZ ? L.e : t); HPZ.push(L.alongZ ? t : L.e);
        X.push((I0 + (ac % nx) + 0.5) * CELL); Y.push(L.y - 1.4); Z.push((J0 + ((ac / nx) | 0) + 0.5) * CELL);
      }
    }
  }
  const GRADE = ['holds close', 'holds far', 'blank foot', 'a throw'];
  for (let h = 0; h < HY.length; h++) {
    const key = HKEY[h], ac = (key / 4) | 0, d = key & 3, y = HY[h], n = NS + h, i = ac % nx, j = (ac / nx) | 0;
    const f = floorY(ac, y - 0.3), up = Math.max(0, y - 1.4 - f), slow = HCLS[h] === 0 ? 0.5 : HCLS[h] === 1 ? 0.2 : 0;
    // from the ground under it (a jump for it where the foot of the face is blank), and back down to it
    const s = nodeIn(ac, y - 3.3, y - 1.25);
    if (s >= 0 && Math.abs(Y[s] - f) < 0.01 && HEAD[s] >= P.stand) {
      const blank = y - Y[s] > 2.3;
      E.add(s, n, (blank ? 1.0 : 0.7) + slow, K.climb, behind(s, -DN[d][0], -DN[d][1]), 0, blank ? 2 : 0);
      E.add(n, s, 0.5 + fallTime(up), K.climb, up);
    } else if (f > -1e8 && up > 0.6 && up < P.kill - 0.5) {
      // (or let go and fall to whatever is under it)
      const s2 = nodeIn(ac, f, f);
      if (s2 >= 0) E.add(n, s2, 0.4 + fallTime(up) + (up > P.stun ? 0.6 : 0), K.drop, up);
    }
    // over the top onto the rock the hold is the edge of, and back down off it onto the hold
    if (HTOP[h] >= 0) { E.add(n, HTOP[h], 1.3, K.climb, up); E.add(HTOP[h], n, 1.5 + slow, K.climb, up + 1.4); }
    // hand over hand: to the holds over, under and beside it on the same face
    const tx = -DN[d][1], tz = DN[d][0];
    for (let lat = -1; lat <= 1; lat++) for (let nor = -1; nor <= 1; nor++) {
      const i2 = i + tx * lat + DN[d][0] * nor, j2 = j + tz * lat + DN[d][1] * nor;
      if (i2 < 0 || j2 < 0 || i2 >= nx || j2 >= nz) continue;
      const arr = hangAt.get((j2 * nx + i2) * 4 + d);
      if (!arr) continue;
      for (const h2 of arr) {
        if (h2 === h) continue;
        const dy = HY[h2] - y, side = (lat !== 0 || nor !== 0 ? 0.6 : 0), slow2 = HCLS[h2] === 0 ? 0.5 : HCLS[h2] === 1 ? 0.2 : 0;
        // (a hand goes no more than HAND over the other, however high the body pulls up: the game's feasibleWith; a hold
        // higher than that over the last is a throw, found by climber.js to be what the driven body needs there)
        if (dy > (opts.reach || (opts.noThrow ? HAND : 2.4)) || dy < -1.3) continue;
        if (dy > 1.3 && (lat !== 0 || nor !== 0)) continue;
        if (dy >= 0) {
          const grade = dy <= HAND ? (nor <= 0 ? 0 : 1) : 3;
          E.add(n, NS + h2, (grade === 3 ? 8 : dy / 0.4 + 0.3 + grade * 0.6) + side + slow2, K.climb, up, grade === 3 ? THROW : 0, grade);
        } else E.add(n, NS + h2, -dy / 1.2 + 0.3 + side + slow2, K.climb, up, 0, 0);
      }
    }
  }
  tick('climb', t0);

  // ---------------------------------------------------------------------------------------------- the way
  t0 = Date.now();
  const N = Y.length, M = E.n;
  const adj = new Int32Array(N + 1);
  for (let e = 0; e < M; e++) adj[E.from[e] + 1]++;
  for (let n = 0; n < N; n++) adj[n + 1] += adj[n];
  const order = new Int32Array(M), fillAt = adj.slice(0, N);
  for (let e = 0; e < M; e++) order[fillAt[E.from[e]]++] = e;
  const nearest = (P0, r) => {
    let best = -1, bd = 1e9;
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const c = cellAt(P0.x + di * CELL, P0.z + dj * CELL);
      if (c < 0) continue;
      for (let n = cellStart[c]; n < cellStart[c + 1]; n++) { const d = Math.hypot(di * CELL, dj * CELL) + Math.abs(Y[n] - P0.y) * 2; if (d < bd && HEAD[n] >= P.stand) { bd = d; best = n; } }
    }
    return best;
  };
  // (opts.from {x, y, z}: the way from there instead of from the start, as for a body that has fallen into a cleft)
  const start = nearest(opts.from || T.start, 6), sm = T.summit;
  const goals = [];
  for (let dj = -6; dj <= 6; dj++) for (let di = -6; di <= 6; di++) {
    const c = cellAt(sm.x + di * CELL, sm.z + dj * CELL);
    if (c >= 0 && Math.hypot(di, dj) <= 6) for (let n = cellStart[c]; n < cellStart[c + 1]; n++) if (Y[n] >= sm.y - 1.5) goals.push(n);
  }
  let ZNAMES = null, ZONE = null; // (the stretch each place is in, worked out when the zones are judged)
  const isGoal = new Uint8Array(N);
  for (const n of goals) isGoal[n] = 1;
  // shortest by time, without the kinds of move in `ban` (a mask); the goal reached first, the times, and the way back
  const search = (ban, dear, zb) => {
    const dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
    const hk = [], hv = [];
    const push = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
    const pop = () => {
      const v = hv[0], k = hk.pop(), w = hv.pop(), n = hk.length;
      if (n) { let i = 0; for (;;) { let q = 2 * i + 1; if (q >= n) break; if (q + 1 < n && hk[q + 1] < hk[q]) q++; if (hk[q] >= k) break; hk[i] = hk[q]; hv[i] = hv[q]; i = q; } hk[i] = k; hv[i] = w; }
      return v;
    };
    let goal = -1;
    if (start >= 0) { dist[start] = 0; push(0, start); }
    while (hk.length) {
      const d = hk[0], n = pop();
      if (d > dist[n]) continue;
      if (isGoal[n]) { goal = n; break; }
      for (let q = adj[n]; q < adj[n + 1]; q++) {
        const e = order[q];
        if (E.mask[e] & ban) continue;
        if (zb && (E.mask[e] & zb.mask) && ZONE[n] === zb.zone) continue;
        const d2 = d + E.cost[e] + (dear && E.fall[e] >= P.kill ? dear : 0), m = E.to[e];
        if (d2 < dist[m]) { dist[m] = d2; prev[m] = e; push(d2, m); }
      }
    }
    return { goal, dist, prev };
  };
  const banned = opts.ban ? opts.ban.reduce((m, k) => m | (1 << K[k]), 0) : 0;
  let S = search(banned | THROW), throws = false;
  if (S.goal < 0 && !opts.noThrow) { const S2 = search(banned); if (S2.goal >= 0) { S = S2; throws = true; } }
  // how far along the planned way a point is (metres from the start along it), and how far off it
  const cum = [0];
  for (let k = 0; k + 1 < rt.length; k++) cum.push(cum[k] + Math.hypot(rt[k + 1][0] - rt[k][0], rt[k + 1][1] - rt[k][1]));
  const along = (x, z) => {
    let best = 0, bd = 1e9;
    for (let k = 0; k + 1 < rt.length; k++) {
      const ax = rt[k][0], az = rt[k][1], dx = rt[k + 1][0] - ax, dz = rt[k + 1][1] - az, L2 = dx * dx + dz * dz;
      const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)), d = Math.hypot(x - ax - dx * u, z - az - dz * u);
      if (d < bd) { bd = d; best = cum[k] + Math.sqrt(L2) * u; }
    }
    return [best, bd];
  };
  let end = S.goal;
  if (end < 0) { let far = -1; for (let n = 0; n < N; n++) if (S.dist[n] < Infinity) { const s = along(X[n], Z[n])[0] + Y[n] * 0.01; if (s > far) { far = s; end = n; } } }
  const pathEdges = [];
  for (let n = end; n >= 0 && S.prev[n] >= 0; n = E.from[S.prev[n]]) pathEdges.push(S.prev[n]);
  pathEdges.reverse();
  tick('search', t0);

  // ---------------------------------------------------------------------------------------------- the result
  const round = (v, p) => Math.round(v * (p || 100)) / (p || 100);
  const legs = [], byKind = {};
  let seconds = 0, metres = 0;
  const pts = [];
  for (const e of pathEdges) {
    const a = E.from[e], b = E.to[e], kind = KINDS[E.kind[e]], len = Math.hypot(X[b] - X[a], Y[b] - Y[a], Z[b] - Z[a]);
    byKind[kind] = (byKind[kind] || 0) + E.cost[e];
    let L = legs[legs.length - 1];
    if (!L || L.kind !== kind) {
      L = { kind, seconds: 0, metres: 0, from: [round(X[a]), round(Y[a]), round(Z[a])], to: null, rise: 0, stretch: T.placeAt(X[a], Y[a], Z[a]), fall: 0, at: round(seconds), m: metres, moves: 0 };
      legs.push(L);
    }
    if (kind === 'wallrun') L.runs = Math.max(L.runs || 0, E.aux[e]);
    L.seconds += E.cost[e]; L.metres += len; L.to = [round(X[b]), round(Y[b]), round(Z[b])]; L.rise = round(L.to[1] - L.from[1]); L.fall = Math.max(L.fall, round(E.fall[e])); L.moves++;
    if (kind === 'climb') L.hard = GRADE[Math.max(GRADE.indexOf(L.hard), E.aux[e])];
    pts.push({ x: X[a], y: Y[a], z: Z[a], kind, m: metres, s: seconds, fall: E.fall[e], e });
    seconds += E.cost[e]; metres += len;
  }
  if (end >= 0) pts.push({ x: X[end], y: Y[end], z: Z[end], kind: null, m: metres, s: seconds, fall: 0 });
  for (const L of legs) { L.seconds = round(L.seconds); L.metres = round(L.metres); }
  for (const k in byKind) byKind[k] = round(byKind[k]);
  const longest = legs.reduce((q, L) => (!q || L.seconds > q.seconds ? L : q), null);
  const edgeCount = {};
  for (let e = 0; e < M; e++) edgeCount[KINDS[E.kind[e]]] = (edgeCount[KINDS[E.kind[e]]] || 0) + 1;
  const result = {
    reached: S.goal >= 0, throws, seconds: round(seconds), metres: round(metres),
    start: start >= 0 ? [round(X[start]), round(Y[start]), round(Z[start])] : null,
    end: end >= 0 ? { at: [round(X[end]), round(Y[end]), round(Z[end])], stretch: T.placeAt(X[end], Y[end], Z[end]), along: round(along(X[end], Z[end])[0]), of: round(cum[cum.length - 1]) } : null,
    summit: [round(sm.x), round(sm.y), round(sm.z)],
    byKind, longestSame: longest && { kind: longest.kind, seconds: longest.seconds, stretch: longest.stretch, at: longest.at },
    legs, without: {}, bait: [], baitCount: { all: 0, onLine: 0, near: 0, kills: 0 }, baitWorst: [], deadliest: [],
    corridor: R, nodes: N, edges: edgeCount, clock,
  };
  // decision points: for each spell of a move that is not walking, where the body stands about 3 m before it begins
  // (on the ground it comes from, no further back than the end of the spell before), which way it then goes (toward
  // where the spell begins, or along the spell where it stands at its foot), and the kind: for a view through the eye
  result.decisions = [];
  {
    const idle = (k) => k === 'walk' || k === 'step';
    for (let i = 0; i < pts.length - 1; i++) {
      if (idle(pts[i].kind) || (i > 0 && pts[i - 1].kind === pts[i].kind)) continue;
      let j = i, k = i;
      while (j > 0 && idle(pts[j - 1].kind) && pts[i].m - pts[j].m < 3) j--;
      while (k + 1 < pts.length - 1 && pts[k + 1].kind === pts[i].kind) k++;
      const st = pts[j], b = pts[i], en = pts[k + 1];
      let dx = b.x - st.x, dz = b.z - st.z;
      // (standing at its foot: the way the move itself goes; a climb straight up goes into the face)
      if (Math.hypot(dx, dz) < 0.75) { dx = en.x - b.x; dz = en.z - b.z; }
      if (Math.hypot(dx, dz) < 0.3 && b.e !== undefined && E.to[b.e] >= NS) { const d = DN[HKEY[E.to[b.e] - NS] & 3]; dx = -d[0]; dz = -d[1]; }
      const l = Math.hypot(dx, dz) || 1;
      // (and the way the move itself goes, begins to ends: moveYaw; for a climb straight up, the same as yaw)
      let mx = en.x - b.x, mz = en.z - b.z;
      if (Math.hypot(mx, mz) < 0.75) { mx = dx; mz = dz; }
      result.decisions.push({ moveYaw: round(Math.atan2(-mx, -mz), 1000), kind: b.kind, stand: [round(st.x), round(st.y), round(st.z)], eye: [round(st.x), round(st.y + 1.62), round(st.z)], toward: [round(dx / l), round(dz / l)], yaw: round(Math.atan2(-dx, -dz), 1000), back: round(b.m - st.m), begins: [round(b.x), round(b.y), round(b.z)], ends: [round(en.x), round(en.y), round(en.z)], seconds: round(b.s), lasts: round(en.s - b.s), stretch: T.placeAt(b.x, b.y, b.z), fall: round(Math.max(...pts.slice(i, k + 1).map((q) => q.fall))) });
    }
  }
  // the moves of a way whose miss kills (a fall of 9.5 m or more), each spell of them once: what, where, how far in
  const killsOn = (edges) => {
    const out = [];
    let sec = 0, tot = 0, on = false;
    for (const e of edges) tot += E.cost[e];
    for (const e of edges) {
      const a = E.from[e], k = E.fall[e] >= P.kill;
      if (k && !on) out.push({ kind: KINDS[E.kind[e]], at: [round(X[a]), round(Y[a]), round(Z[a])], stretch: T.placeAt(X[a], Y[a], Z[a]), fall: round(E.fall[e]), seconds: round(sec), share: round(sec / (tot || 1)) });
      else if (k) out[out.length - 1].fall = Math.max(out[out.length - 1].fall, round(E.fall[e]));
      on = k; sec += E.cost[e];
    }
    return out;
  };
  result.kills = killsOn(pathEdges);
  result.firstKill = result.kills[0] || null;
  // the cautious way: a first-timer with one life takes no move whose miss kills where there is a way without it
  // (each such move counted as costing 1000 s more); its true seconds and mix, and the killing moves even it must make
  t0 = Date.now();
  if (S.goal >= 0) {
    const C = search(banned | (throws ? 0 : THROW), 1000), ce = [];
    for (let n = C.goal; n >= 0 && C.prev[n] >= 0; n = E.from[C.prev[n]]) ce.push(C.prev[n]);
    ce.reverse();
    const by = {};
    let sec = 0, met = 0;
    for (const e of ce) { const a = E.from[e], b = E.to[e], k = KINDS[E.kind[e]]; by[k] = (by[k] || 0) + E.cost[e]; sec += E.cost[e]; met += Math.hypot(X[b] - X[a], Y[b] - Y[a], Z[b] - Z[a]); }
    for (const k in by) by[k] = round(by[k]);
    const kills = killsOn(ce);
    result.cautious = { seconds: round(sec), metres: round(met), byKind: by, slower: round(sec - seconds), kills, deadly: kills.length, firstKill: kills[0] || null, line: ce.filter((e, i) => i % 4 === 0).map((e) => [round(X[E.from[e]]), round(Y[E.from[e]]), round(Z[E.from[e]])]) };
  }
  tick('cautious', t0);
  // the deadliest moves on the way: where a miss falls far enough to stun (3.6 m) or to kill (9.5 m)
  for (const L of legs) if (L.fall >= P.stun) result.deadliest.push({ kind: L.kind, at: L.from, stretch: L.stretch, fall: L.fall, kills: L.fall >= P.kill, m: round(L.m), y: L.from[1], seconds: L.at });
  result.deadliest.sort((p, q) => q.fall - p.fall);
  result.deadliest.length = Math.min(result.deadliest.length, 10);
  result.deadly = result.deadliest;

  // bait: beside the way, an edge with a hole in front of it and ground beyond, the way going on over there, too far
  // to jump but near enough to tempt (0.8 to BAIT times a running jump's 3.9 m), where the true way is something else
  t0 = Date.now();
  if (pts.length > 1) {
    const JUMP = 3.9, BAIT = opts.bait || 2.5, nearPt = new Int32Array(nx * nz).fill(-1), q = [];
    for (let k = 0; k < pts.length; k++) { const c = cellAt(pts[k].x, pts[k].z); if (c >= 0 && nearPt[c] < 0) { nearPt[c] = k; q.push(c); } }
    const ring = new Int32Array(nx * nz);
    for (let h = 0; h < q.length; h++) {
      const c = q[h], i = c % nx, j = (c / nx) | 0;
      if (ring[c] >= 16) continue;
      for (const [di, dj] of D8) { const i2 = i + di, j2 = j + dj; if (i2 < 0 || j2 < 0 || i2 >= nx || j2 >= nz) continue; const c2 = j2 * nx + i2; if (nearPt[c2] < 0) { nearPt[c2] = nearPt[c]; ring[c2] = ring[c] + 1; q.push(c2); } }
    }
    const found = new Map();
    for (const c of q) {
      if (ring[c] > 10) continue;
      const i = c % nx, j = (c / nx) | 0;
      for (let a = cellStart[c]; a < cellStart[c + 1]; a++) {
        if (!rim[a] || HEAD[a] < P.stand || S.dist[a] === Infinity) continue;
        const ya = Y[a], ka = nearPt[c];
        if (Math.abs(ya - pts[ka].y) > 3) continue;
        for (let d = 0; d < 4; d++) {
          const ux = D8[d][0], uz = D8[d][1];
          if (!inGrid(i + ux, j + uz)) continue;
          let depth = ya - floorY(c + uz * nx + ux, ya + 0.3);
          if (depth < 2) continue;
          let b = -1, k = 2;
          for (; k <= Math.ceil((BAIT * JUMP) / CELL) + 1; k++) {
            if (!inGrid(i + ux * k, j + uz * k)) break;
            const ck = (j + uz * k) * nx + i + ux * k, n = nodeIn(ck, ya - 1.5, ya + 1.0);
            if (n >= 0 && HEAD[n] >= P.stand) { b = n; break; }
            if (!free(ck, ya + 1.0, ya + 1.7)) break;
            depth = Math.max(depth, ya - floorY(ck, ya + 0.3));
          }
          if (b < 0) continue;
          const w = (k - 1) * CELL, kb = nearPt[CELLOF[b]];
          if (w < 0.8 * JUMP || w > BAIT * JUMP || kb < 0 || kb <= ka || S.dist[b] === Infinity) continue;
          // (not bait if a jump from here does get over)
          let over = false;
          for (let e2 = adj[a]; e2 < adj[a + 1] && !over; e2++) { const e = order[e2]; if ((E.kind[e] === K.jump) && Math.hypot(X[E.to[e]] - X[b], Z[E.to[e]] - Z[b]) <= 1.5) over = true; }
          if (over) continue;
          const kinds = {};
          for (let k2 = ka; k2 < kb; k2++) if (pts[k2].kind !== 'walk' && pts[k2].kind !== 'step') kinds[pts[k2].kind] = 1;
          const off = Math.hypot(X[a] - pts[ka].x, Z[a] - pts[ka].z), key = d + ':' + Math.round((ux ? Z[a] : X[a]) / 20) + ':' + Math.round((ux ? X[a] : Z[a]) / 3);
          const o = found.get(key);
          if (o) { o.edge += CELL; if (off >= o.off) continue; }
          found.set(key, { at: [round(X[a]), round(ya), round(Z[a])], toward: [ux, uz], gap: w, ratio: round(w / JUMP), depth: round(depth), kills: depth >= P.kill, off: round(off), stretch: T.placeAt(X[a], ya, Z[a]), trueWay: Object.keys(kinds).length ? Object.keys(kinds) : ['walk round'], m: round(pts[ka].m), y: pts[ka].y, edge: (o ? o.edge : CELL) });
        }
      }
    }
    // all of it, in the order met; each on the way's own line (within 2 m of it) or only near it; the worst few first
    // in baitWorst: on the line before near it, a fall that kills before one that does not, then the deeper
    result.bait = [...found.values()].sort((p, q) => p.m - q.m);
    for (const b of result.bait) b.onLine = b.off <= 2;
    const worse = (p, q) => q.onLine - p.onLine || q.kills - p.kills || q.depth - p.depth;
    result.baitCount = { all: result.bait.length, onLine: result.bait.filter((b) => b.onLine).length, near: result.bait.filter((b) => !b.onLine).length, kills: result.bait.filter((b) => b.kills).length };
    result.baitWorst = result.bait.slice().sort(worse).slice(0, opts.baits || 6);
  }
  tick('bait', t0);

  // what the way costs with each kind of move taken away (Infinity: the world forces that move)
  t0 = Date.now();
  if (S.goal >= 0) for (const k of KINDS) {
    if (!edgeCount[k]) continue;
    const q = search((1 << K[k]) | (throws ? 0 : THROW));
    result.without[k] = q.goal >= 0 ? round(q.dist[q.goal]) : Infinity;
  }
  result.forced = Object.keys(result.without).filter((k) => result.without[k] === Infinity);
  tick('without', t0);

  // ---------------------------------------------------------------------------------------------- zone by zone
  // The owner's rule: the first zones each force one move, the zones above force moves in combination. For each
  // stretch the way passes through and each kind of move it uses there (a catch, a kick and a vault are one kind,
  // spring; walking, stepping and dropping are not kinds): what the way costs without that kind in that stretch
  // only. And combinations: spells of two or more kinds with no walking between (or one move that is two: a jump to
  // a lip, a wall run to a lip), and what the way costs if, in that stretch, every move must be walked away from
  // before a move of another kind.
  t0 = Date.now();
  result.zones = []; result.zonesLine = '';
  if (S.goal >= 0) {
    const names = (ZNAMES = []), zid = new Map();
    ZONE = new Int16Array(N);
    const zoneOf = (x, y, z) => { const nm = T.placeAt(x, y, z); let q = zid.get(nm); if (q === undefined) { q = names.length; names.push(nm); zid.set(nm, q); } return q; };
    for (let n = 0; n < NS; n++) ZONE[n] = zoneOf(X[n], Y[n], Z[n]);
    // (a climb is of the stretch at the foot of its face, where the body leaves the ground: the generator names a
    // cliff's own strip of ground, and the air in front of its holds, as the stretch ABOVE it. So a place to hang is
    // filed by the ground two and a half metres out from its face, and the ground within that of its foot with it.)
    const footDone = new Set();
    for (let h = 0; h < HY.length; h++) {
      const n = NS + h, d = DN[HKEY[h] & 3], ac = cellAt(X[n], Z[n]), f = floorY(ac, HY[h] - 0.3), ox = X[n] + d[0] * 2.5, oz = Z[n] + d[1] * 2.5, oc = cellAt(ox, oz);
      const of = oc >= 0 ? floorY(oc, (f > -1e8 ? f : Y[n]) + 1.5) : -1e9, zq = zoneOf(ox, of > -1e8 ? of : f > -1e8 ? f : Y[n], oz);
      ZONE[n] = zq;
      if (f < -1e8 || footDone.has(HKEY[h])) continue;
      footDone.add(HKEY[h]);
      const ci = ac % nx, cj = (ac / nx) | 0;
      for (let k = 0; k <= 5; k++) for (let lat = -2; lat <= 2; lat++) {
        const i2 = ci + d[0] * k - d[1] * lat, j2 = cj + d[1] * k + d[0] * lat;
        if (i2 < 0 || j2 < 0 || i2 >= nx || j2 >= nz) continue;
        const c2 = j2 * nx + i2;
        for (let m = cellStart[c2]; m < cellStart[c2 + 1]; m++) if (Math.abs(Y[m] - f) <= 1) ZONE[m] = zq;
      }
    }
    const CLS = ['', 'jump', 'climb', 'wallrun', 'crawl', 'spring'], SPRING = (1 << K.catch) | (1 << K.kick) | (1 << K.vault);
    const CM = [0, 1 << K.jump, 1 << K.climb, 1 << K.wallrun, 1 << K.crawl, SPRING];
    // the kinds an edge is, as bits of CLS
    const clsOf = (e) => { const m = E.mask[e]; let c = 0; for (let q = 1; q < 6; q++) if (m & CM[q]) c |= 1 << q; return c; };
    const one = (c) => { for (let q = 1; q < 6; q++) if (c === 1 << q) return q; return 0; };
    const base = banned | (throws ? 0 : THROW);
    // the way with no combination in a zone: a state is a place and the kind of the move that brought the body there
    const noCombo = (zone) => {
      const dist = new Float64Array(N * 6).fill(Infinity), hk = [], hv = [];
      const push = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
      const pop = () => { const v = hv[0], k = hk.pop(), w = hv.pop(), n = hk.length; if (n) { let i = 0; for (;;) { let q = 2 * i + 1; if (q >= n) break; if (q + 1 < n && hk[q + 1] < hk[q]) q++; if (hk[q] >= k) break; hk[i] = hk[q]; hv[i] = hv[q]; i = q; } hk[i] = k; hv[i] = w; } return v; };
      dist[start * 6] = 0; push(0, start * 6);
      while (hk.length) {
        const d = hk[0], st = pop();
        if (d > dist[st]) continue;
        const n = (st / 6) | 0, last = st - n * 6;
        if (isGoal[n]) return d;
        const inZ = ZONE[n] === zone;
        for (let q = adj[n]; q < adj[n + 1]; q++) {
          const e = order[q];
          if (E.mask[e] & base) continue;
          const c = clsOf(e), o = one(c);
          if (inZ && c && (!o || (last && last !== o))) continue;
          const st2 = E.to[e] * 6 + (c ? o || last : 0), d2 = d + E.cost[e];
          if (d2 < dist[st2]) { dist[st2] = d2; push(d2, st2); }
        }
      }
      return Infinity;
    };
    // the way's zones in order, the seconds of each kind in each, and its spells
    const zs = [];
    let cur = null, spell = null;
    for (const e of pathEdges) {
      const a = E.from[e], z = ZONE[a], c = clsOf(e);
      if (!cur || cur.z !== z) { if (cur && zs.length && zs.some((q) => q.z === z)) { cur = zs.find((q) => q.z === z); } else { cur = { z, stretch: names[z], seconds: 0, kinds: {}, combos: {} }; zs.push(cur); } }
      cur.seconds += E.cost[e];
      for (let q = 1; q < 6; q++) if (c & (1 << q)) cur.kinds[CLS[q]] = (cur.kinds[CLS[q]] || 0) + E.cost[e] / (one(c) ? 1 : 2);
      if (!c) { if (E.kind[e] !== K.drop) spell = null; continue; }
      if (!spell) spell = { zone: cur, seq: [] };
      for (let q = 1; q < 6; q++) if ((c & (1 << q)) && spell.seq[spell.seq.length - 1] !== CLS[q]) { spell.seq.push(CLS[q]); if (spell.seq.length > 1) { const key = spell.seq.join('+'); if (spell.seq.length > 2) delete spell.zone.combos[spell.seq.slice(0, -1).join('+')]; spell.zone.combos[key] = (spell.zone.combos[key] || 0) + 1; } }
    }
    for (const zn of zs) {
      const o = { stretch: zn.stretch, seconds: round(zn.seconds), kinds: {}, forced: [], combos: zn.combos, comboAvoid: null, comboForced: false };
      for (const k of Object.keys(zn.kinds).sort((p, q) => zn.kinds[q] - zn.kinds[p])) {
        const q = search(base, 0, { zone: zn.z, mask: CM[CLS.indexOf(k)] }), w = q.goal >= 0 ? round(q.dist[q.goal] - seconds) : Infinity;
        o.kinds[k] = { seconds: round(zn.kinds[k]), avoid: w };
        if (w === Infinity) o.forced.push(k);
      }
      if (Object.keys(zn.combos).length) { const d = noCombo(zn.z); o.comboAvoid = d === Infinity ? Infinity : round(d - seconds); o.comboForced = d === Infinity; }
      result.zones.push(o);
    }
    // THROUGH a zone: a way that goes in from a zone lower on the way (or the start) and out into a zone further up the way, never
    // leaving the zone between (to go round by another zone is allowed by the owner's rule, and is not "through").
    // A kind is forced through a zone if no such way does without it; a pair (a triple) is forced if none does without
    // joining two (three) kinds of move with under a second of walking between.
    const zorder = new Int16Array(names.length).fill(-1);
    zs.forEach((zn, q) => { zorder[zn.z] = q; });
    // (where a zone is come into: the places in it that an edge leads to from a zone lower on the way, from somewhere
    // that can be got to without setting foot in the zone itself)
    const entries = zs.map((zn, q) => {
      const out = [], seen = new Set(), R0 = search(base, 0, { zone: zn.z, mask: 0xffff });
      if (start >= 0 && ZONE[start] === zn.z) { out.push(start); seen.add(start); }
      for (let e = 0; e < M; e++) { const u = E.from[e], v = E.to[e]; if (ZONE[v] === zn.z && ZONE[u] !== zn.z && R0.dist[u] < Infinity && zorder[ZONE[u]] >= 0 && zorder[ZONE[u]] < q && !(E.mask[e] & base) && !seen.has(v)) { seen.add(v); out.push(v); } }
      return out;
    });
    const SN = 11, fseen = new Uint8Array(N), cmark = new Uint8Array(N * SN), dloc = new Float32Array(N), dstamp = new Int32Array(N);
    let stampN = 0;
    // is there a way through zone q without the kinds of banC (bits of CLS), joining at most maxChain kinds?
    // Two moves are joined unless the SHORTEST walk from where the first lands to where the second begins is a second
    // or more: a body may not break a chain by pacing about, only where the ground between really is that long. So
    // from each landing the ground within a second's walk is searched by itself (what begins there is joined on), and
    // only what lies a second or more off is ground where a chain begins afresh.
    const through = (q, banC, maxChain) => {
      const z = zs[q].z, last1 = q === zs.length - 1, ft = [], FQ = [], CQ = [], ct = [];
      const fresh = (n) => { if (!fseen[n]) { fseen[n] = 1; ft.push(n); FQ.push(n); } };
      // the state after a move e made in state (last kind, kinds joined so far), or -1 if it may not be made
      const move = (e, c, last, len) => {
        if (c & banC) return -1;
        let lo = 0, hi = 0;
        for (let w = 1; w < 6; w++) if (c & (1 << w)) { if (!lo) lo = w; hi = w; }
        const len2 = (!last ? 1 : lo === last ? len : len + 1) + (lo === hi ? 0 : 1);
        return len2 > maxChain ? -1 : 1 + (hi - 1) * 2 + Math.min(2, len2) - 1;
      };
      // a move lands on `to` in state st: out of the zone and further up is through; else a landing to search from
      const land = (to, st) => { if (ZONE[to] !== z) return zorder[ZONE[to]] > q; const key = to * SN + st; if (!cmark[key]) { cmark[key] = 1; ct.push(key); CQ.push(to, st); } return false; };
      for (const n of entries[q]) fresh(n);
      let ok = false;
      while (!ok && (FQ.length || CQ.length)) {
        if (CQ.length) {
          const st = CQ.pop(), L = CQ.pop(), last = ((st - 1) >> 1) + 1, len = ((st - 1) & 1) + 1;
          // (the ground within a second's walk of the landing, nearest first: a small heap of [distance, place])
          const st0 = ++stampN, hk = [0], hv = [L];
          dstamp[L] = st0; dloc[L] = 0;
          while (hk.length && !ok) {
            const dn = hk[0], n = hv[0], lk = hk.pop(), lv = hv.pop(), hn = hk.length;
            if (hn) { let i = 0; for (;;) { let c2 = 2 * i + 1; if (c2 >= hn) break; if (c2 + 1 < hn && hk[c2 + 1] < hk[c2]) c2++; if (hk[c2] >= lk) break; hk[i] = hk[c2]; hv[i] = hv[c2]; i = c2; } hk[i] = lk; hv[i] = lv; }
            if (dn > dloc[n]) continue;
            if (last1 && isGoal[n]) { ok = true; break; }
            if (dn >= 1) { fresh(n); continue; }
            for (let p2 = adj[n]; p2 < adj[n + 1]; p2++) {
              const e = order[p2];
              if (E.mask[e] & base) continue;
              const c = clsOf(e), to = E.to[e];
              if (!c) {
                if (ZONE[to] !== z) { if (zorder[ZONE[to]] > q) { ok = true; break; } continue; }
                const nd = dn + (E.kind[e] === K.drop ? 0 : E.cost[e]);
                if (dstamp[to] !== st0 || nd < dloc[to]) {
                  dstamp[to] = st0; dloc[to] = nd;
                  let i = hk.length; hk.push(nd); hv.push(to);
                  while (i > 0) { const pa = (i - 1) >> 1; if (hk[pa] <= nd) break; hk[i] = hk[pa]; hv[i] = hv[pa]; i = pa; }
                  hk[i] = nd; hv[i] = to;
                }
              } else { const s2 = move(e, c, last, len); if (s2 >= 0 && land(to, s2)) { ok = true; break; } }
            }
          }
        } else {
          const n = FQ.pop();
          if (last1 && isGoal[n]) { ok = true; break; }
          for (let p2 = adj[n]; p2 < adj[n + 1]; p2++) {
            const e = order[p2];
            if (E.mask[e] & base) continue;
            const c = clsOf(e), to = E.to[e];
            if (!c) { if (ZONE[to] !== z) { if (zorder[ZONE[to]] > q) { ok = true; break; } } else fresh(to); } else { const s2 = move(e, c, 0, 0); if (s2 >= 0 && land(to, s2)) { ok = true; break; } }
          }
        }
      }
      for (const n of ft) fseen[n] = 0;
      for (const k of ct) cmark[k] = 0;
      return ok;
    };
    // the pairs and triples the fastest way itself makes, by zone
    {
      let chain = [], walked = 9, zq = -1;
      const close = () => { if (chain.length >= 2 && zq >= 0) { const o = result.zones[zq]; (chain.length >= 3 ? o.triples : o.pairs).push(chain.join('+')); } chain = []; };
      for (const o of result.zones) { o.pairs = []; o.triples = []; }
      for (const e of pathEdges) {
        const c = clsOf(e);
        if (!c) { if (E.kind[e] !== K.drop) { walked += E.cost[e]; if (walked >= 1) close(); } continue; }
        if (!chain.length) zq = zorder[ZONE[E.from[e]]];
        for (let w = 1; w < 6; w++) if ((c & (1 << w)) && chain[chain.length - 1] !== CLS[w]) chain.push(CLS[w]);
        walked = 0;
      }
      close();
    }
    result.zones.forEach((o, q) => {
      o.crossed = through(q, 0, 99);
      o.through = []; o.pairForced = false; o.tripleForced = false;
      if (!o.crossed) return;
      // (and where there is no way to the summit at all without a kind in this zone, it is required here, whatever a
      // way that slips out by the strip of ground at a cliff's foot seems to say)
      for (let w = 1; w < 6; w++) if (!through(q, 1 << w, 99) || (o.kinds[CLS[w]] && o.kinds[CLS[w]].avoid === Infinity)) o.through.push(CLS[w]);
      o.pairForced = !through(q, 0, 1);
      o.tripleForced = o.pairForced && !through(q, 0, 2);
    });
    // a line: zone kind! (no way through the zone without it) kind~12s (costs that to do without in the zone, the
    // way free to go round) 2! (a pair of moves forced) 3! (a triple) [2x3 3x1: the pairs and triples the way makes]
    result.zonesLine = result.zones.map((o) => {
      const ks = Object.keys(o.kinds), f = o.through.map((k) => k + '!'), dear = ks.filter((k) => !o.through.includes(k) && (o.kinds[k].avoid === Infinity || o.kinds[k].avoid >= 10)).map((k) => k + '~' + (o.kinds[k].avoid === Infinity ? 'far' : Math.round(o.kinds[k].avoid) + 's'));
      return o.stretch + ' ' + (!o.crossed ? '(not gone through)' : [...f, ...dear].join(' ') || '-') + (o.tripleForced ? ' 3!' : o.pairForced ? ' 2!' : '') + (o.pairs.length || o.triples.length ? ' [' + (o.pairs.length ? '2x' + o.pairs.length : '') + (o.triples.length ? (o.pairs.length ? ' ' : '') + '3x' + o.triples.length : '') + ']' : '');
    }).join(' | ');
    // whole-way: the kinds with no way to the summit without them at all
    result.forcedWorld = [];
    for (let w = 1; w < 6; w++) { const q = search(base | CM[w]); if (q.goal < 0) result.forcedWorld.push(CLS[w]); }
    // the rule's count: of the first three zones, how many force a move through them (and are those all different);
    // of the zones above, how many force a pair, and a triple
    const first = result.zones.slice(0, 3), above = result.zones.slice(3), lead = first.map((o) => o.through[0]).filter(Boolean);
    result.zoneRule = { firstForcing: lead.length, firstOf: first.length, firstMoves: first.map((o) => o.through.join('/') || '-'), allDifferent: new Set(lead).size === lead.length && lead.length === first.length, oneEach: first.filter((o) => o.through.length === 1).length, aboveCombo: above.filter((o) => o.pairForced).length, aboveTriple: above.filter((o) => o.tripleForced).length, aboveOf: above.length, forcedWorld: result.forcedWorld, pairs: result.zones.reduce((t, o) => t + o.pairs.length, 0), triples: result.zones.reduce((t, o) => t + o.triples.length, 0) };
  }
  tick('zones', t0);
  Object.defineProperty(result, 'pts', { value: pts, enumerable: false });
  Object.defineProperty(result, 'graph', { value: { ZONE, ZNAMES, world: Wd, NS, HY, HPX, HPZ, HKEY, DN, wallAt, tallAt, rim, I0, J0, nx, FLAG, CELLOF, HEAD, runUp, pathEdges, X, Y, Z, E, adj, order, search, along, cellAt, free, floorY, nodeIn, g, start, goals }, enumerable: false });
  return result;
}

// ---------------------------------------------------------------------------------------------------- the picture
// The way's height against its length, a strip under it coloured by the kind of move, the stretches named along the
// top, bait (B) and deadly moves (!) marked.
function draw(result, title) {
  const W = 1500, H = 600, L = 60, Rm = 20, top = 70, bot = H - 170, pts = result.pts;
  const im = new Image(W, H, [248, 246, 240]);
  const ink = [40, 40, 40], grey = [150, 150, 150];
  im.text(10, 8, title, ink, 2);
  if (pts.length < 2) { im.text(10, 40, 'NO WAY FOUND', [200, 30, 30], 2); return im; }
  const total = pts[pts.length - 1].m || 1, secs = pts[pts.length - 1].s || 1;
  let y0 = 1e9, y1 = -1e9;
  for (const p of pts) { y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  y1 = Math.max(y1, result.summit[1]); y0 = Math.floor(y0 / 10) * 10; y1 = Math.ceil(y1 / 10) * 10 || 10;
  const px = (m) => L + ((W - L - Rm) * m) / total, py = (y) => bot - ((bot - top) * (y - y0)) / (y1 - y0);
  for (let y = y0; y <= y1; y += 10) { im.line(L, py(y), W - Rm, py(y), [225, 222, 214]); im.text(8, py(y) - 3, y + ' M', grey); }
  for (let m = 0; m <= total; m += 50) { im.line(px(m), bot, px(m), bot + 4, grey); im.text(px(m) - 8, bot + 34, m, grey); }
  // stretches along the top
  let last = null, n = 0;
  for (const leg of result.legs) {
    if (leg.stretch === last) continue;
    last = leg.stretch;
    const p = pts.find((q) => q.s >= leg.at - 1e-6) || pts[0], x = px(p.m);
    im.line(x, top - 30, x, bot, [200, 196, 186]);
    im.text(x + 3, top - 30 + (n++ % 3) * 10, leg.stretch, [90, 70, 50]);
  }
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], c = COLOUR[a.kind];
    im.rect(px(a.m), bot + 8, Math.max(px(a.m) + 1, px(b.m)), bot + 28, c);
    im.line(px(a.m), py(a.y), px(b.m), py(b.y), c, 3);
    im.rect(L + ((W - L - Rm) * a.s) / secs, bot + 48, Math.max(L + ((W - L - Rm) * a.s) / secs + 1, L + ((W - L - Rm) * b.s) / secs), bot + 68, c);
  }
  im.text(4, bot + 14, 'BY METRE', grey); im.text(4, bot + 54, 'BY SECOND', grey);
  for (const d of result.deadliest || []) { const x = px(d.m), y = py(d.y); im.text(x - 2, y - 14, '!', [200, 20, 20], 2); }
  for (const b of result.bait || []) { if (b.m === undefined) continue; const x = px(b.m), y = py(b.y); if (b.onLine) im.text(x - 4, y + 6, 'B', [20, 60, 200], 2); else im.text(x - 2, y + 8, 'B', [130, 150, 210], 1); }
  // legend
  let x = L;
  for (const k of KINDS) { im.rect(x, H - 78, x + 14, H - 64, COLOUR[k]); x = im.text(x + 18, H - 75, k + ' ' + (result.byKind[k] || 0) + 'S', ink) + 16; }
  im.text(L, H - 52, (result.reached ? 'SUMMIT REACHED' : 'NOT REACHED: STOPS IN ' + (result.end ? result.end.stretch + ' AT ' + result.end.along + ' OF ' + result.end.of + ' M' : '?')) + '   ' + result.seconds + ' S   ' + result.metres + ' M   ! DEADLY MISS   B BAIT ON THE LINE (' + ((result.baitCount || {}).onLine || 0) + '), SMALL B NEAR IT (' + ((result.baitCount || {}).near || 0) + ')', result.reached ? ink : [200, 30, 30]);
  const forced = Object.entries(result.without || {}).map(([k, v]) => k + (v === Infinity ? ' FORCED' : ' +' + Math.round(v - result.seconds) + 'S')).join('  ');
  if (forced) im.text(L, H - 36, 'WITHOUT: ' + forced, ink);
  if (result.longestSame) im.text(L, H - 20, 'LONGEST WITHOUT A CHANGE: ' + result.longestSame.seconds + ' S OF ' + result.longestSame.kind + ' IN ' + result.longestSame.stretch, ink);
  return im;
}

const toJSON = (result) => JSON.stringify(result, (k, v) => (v === Infinity ? 'Infinity' : v), 1);

module.exports = { analyse, draw, toJSON, buildGrid, KINDS, COLOUR, P };

if (require.main === module) {
  const args = process.argv.slice(2), flag = (n) => { const i = args.indexOf('--' + n); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, 2); return v; };
  const r = flag('r'), ban = flag('ban'), json = args.includes('--json');
  if (json) args.splice(args.indexOf('--json'), 1);
  const [world, seed, out] = args;
  if (!world || !seed) { console.log('usage: node tools/survey/route.js <world> <seed> [out.png] [--r metres] [--json]'); process.exit(2); }
  const t0 = Date.now();
  G.load();
  const T = G.make(world, +seed), tiles = new G.Tiles(T);
  const made = (Date.now() - t0) / 1000;
  const res = analyse(T, tiles, { r: r ? +r : undefined, noThrow: !!process.env.NOTHROW, reach: +process.env.REACH || undefined, ban: ban ? ban.split(',') : null });
  res.clock.make = Math.round(made * 100) / 100;
  if (out) {
    const t1 = Date.now();
    fs.writeFileSync(out, draw(res, world + ' ' + seed + ': the fastest way up').png());
    res.clock.picture = (Date.now() - t1) / 1000;
    fs.writeFileSync(out.replace(/\.png$/, '') + '.json', toJSON(res));
  }
  res.clock.total = (Date.now() - t0) / 1000;
  if (json) console.log(toJSON(res));
  else {
    console.log(world, seed, res.reached ? 'SUMMIT REACHED' + (res.throws ? ' (only with a throw from hold to hold)' : '') : 'not reached: stops in ' + (res.end ? res.end.stretch + ', ' + res.end.along + ' of ' + res.end.of + ' m along the way, at height ' + res.end.at[1] + ' (summit ' + res.summit[1] + ')' : 'nowhere'));
    console.log(' ', res.seconds, 's,', res.metres, 'm; seconds by kind', JSON.stringify(res.byKind));
    if (res.longestSame) console.log('  longest without a change of kind:', res.longestSame.seconds, 's of', res.longestSame.kind, 'in', res.longestSame.stretch);
    if (Object.keys(res.without).length) console.log('  without:', Object.entries(res.without).map(([k, v]) => k + ' ' + (v === Infinity ? 'no way (forced)' : v + ' s')).join(', '));
    for (const L of res.legs) if (L.kind !== 'walk' && L.kind !== 'step') console.log('   ', String(L.at).padStart(7), 's', L.kind.padEnd(8), (L.seconds + ' s').padStart(8), ('rise ' + L.rise).padStart(12), ('miss falls ' + L.fall).padStart(18), ' ', L.stretch, L.from.join(','), L.hard || '', L.runs ? 'walls ' + L.runs : '');
    console.log('  bait:', res.baitCount.all, 'in all,', res.baitCount.onLine, 'on the line (within 2 m),', res.baitCount.near, 'near it;', res.baitCount.kills, 'over a fall that kills; the worst:');
    for (const b of res.baitWorst) console.log('   ', b.onLine ? 'ON LINE' : 'near   ', JSON.stringify(b));
    for (const d of res.deadliest) console.log('  deadly:', JSON.stringify(d));
    if (res.zonesLine) console.log('  zones:', res.zonesLine);
    if (res.zoneRule) console.log('  the rule: of the first', res.zoneRule.firstOf, 'zones', res.zoneRule.firstForcing, 'force a move (' + res.zoneRule.firstMoves.join(', ') + ')', res.zoneRule.allDifferent ? 'all different' : 'not all different', '; of the', res.zoneRule.aboveOf, 'above,', res.zoneRule.aboveCombo, 'force a pair,', res.zoneRule.aboveTriple, 'a triple; the way makes', res.zoneRule.pairs, 'pairs and', res.zoneRule.triples, 'triples; no way to the summit at all without:', res.zoneRule.forcedWorld.join(', ') || 'nothing');
    console.log('  moves whose miss kills, on the fastest way:', res.kills.length, res.firstKill ? '(the first ' + Math.round(res.firstKill.share * 100) + '% in: a ' + res.firstKill.kind + ' in ' + res.firstKill.stretch + ' at ' + res.firstKill.at.join(',') + ')' : '');
    if (res.cautious) console.log('  the cautious way:', res.cautious.seconds, 's (' + res.cautious.slower + ' s slower),', JSON.stringify(res.cautious.byKind), '; moves whose miss kills that it must still make:', res.cautious.deadly, res.cautious.firstKill ? '(the first ' + Math.round(res.cautious.firstKill.share * 100) + '% in: a ' + res.cautious.firstKill.kind + ' in ' + res.cautious.firstKill.stretch + ' at ' + res.cautious.firstKill.at.join(',') + ', falls ' + res.cautious.firstKill.fall + ')' : '');
    console.log('  corridor', res.corridor, 'm; nodes', res.nodes, 'edges', JSON.stringify(res.edges));
    console.log('  time:', Object.entries(res.clock).map(([k, v]) => k + ' ' + (+v).toFixed(1) + ' s').join(', '));
  }
}
