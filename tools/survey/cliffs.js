// cliffs.js — every cliff on the fastest way climbed by a body that AIMS its hands, with the game's physics and stamina:
// the lower hand sent to a hold in reach above the other (looked at, clicked, as a player does), pulling up first
// where none is in reach, over the top at the lip. Two bodies: `straight` never stops; `rests` stops wherever the game
// gives its strength back (feet on rock, or both hands on good holds with the feet on a hold) until it is fresh.
// For each cliff: its foot and height, how each body ends (up, spent, dead, stuck), the least stamina it had, how long
// it took, how many throws it made, and where the resting body rested, as shares of the cliff's height.
// (crag.js's driven body only holds forward and clicks on a beat; its stops prove little. This one is still a robot:
// it does not traverse, and a stop at a face with holds out to the side is a fault of it, not proof of a blank face.)
//   node tools/survey/cliffs.js <world> <seed> [--json]
'use strict';
const G = require('./gen'), Route = require('./route');
const DT = 1 / 120;

function aimAt(pl, w, x, y, z) {
  const dx = x - pl.eye.x, dy = y - pl.eye.y, dz = z - pl.eye.z;
  w.yaw = Math.atan2(-dx, -dz); w.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}

// the holds in reach of a hanging body, on its face: [x, y, z, cls, along]
function holdsNear(W, pl, y0, y1, nx, nz, buf) {
  const out = [], tx = -nz, tz = nx, bt = pl.pos.x * tx + pl.pos.z * tz;
  for (const L of W.ledgesNear(pl.pos.x, pl.pos.z, 1.3, buf, y0, y1)) {
    if (L.y < y0 || L.y > y1 || L.nx * nx + L.nz * nz < 0.7) continue;
    // (the point of the ledge nearest the body, along it)
    const lt = L.alongZ ? pl.pos.z : pl.pos.x, t = Math.max(L.lo + 0.04, Math.min(L.hi - 0.04, lt));
    if (L.hi - L.lo < 0.06) continue;
    const x = L.alongZ ? L.e : t, z = L.alongZ ? t : L.e;
    const off = Math.hypot(x - pl.pos.x, z - pl.pos.z);
    if (off > 1.3) continue;
    out.push({ x, y: L.y, z, cls: L.cls - (L.len < 0.09 ? 0.5 : 0), along: x * tx + z * tz - bt });
  }
  return out;
}

function drive(PA, W, foot, face, top, rest) {
  const pl = new PA.Player(W), [nx, nz] = face.n, yaw = Math.atan2(nx, nz);
  pl.reset({ x: face.x + nx * 0.5, y: foot.y + 0.05, z: face.z + nz * 0.5, yaw });
  pl.gripMode = 'toggle';
  const inp = { mx: 0, mz: 0, run: false, jump: false, jumpPressed: false, crouch: false, crouchPressed: false, grab: [false, false], grabPressed: [false, false], yaw, pitch: 0 };
  const w = { mx: 0, mz: 0, jump: false, grab: [false, false], yaw, pitch: 0.5 };
  const buf = [], height = top - foot.y, rests = [];
  let t = 0, target = null, k = 0, t0 = 0, least = 1, throws = 0, resting = false, restAt = -1, noneT = 0, stuckT = 0, bestY = foot.y, bestT = 0, onT = 0, jumped = 0, end = 'stuck';
  while (t < 300) {
    w.mx = 0; w.mz = 0; w.jump = false; w.grab[0] = w.grab[1] = false;
    if (pl.mode === 'dead') { end = 'dead'; break; }
    if (pl.mode === 'loco' && pl.onGround && pl.pos.y > top - 0.3) { end = 'up'; break; }
    if (pl.pos.y > bestY + 0.2) { bestY = pl.pos.y; bestT = t; }
    if (t - bestT > (resting ? 60 : 12)) { end = pl.exhausted ? 'spent' : 'stuck'; break; }
    if (pl.mode === 'hang') least = Math.min(least, pl.stamina);
    if (pl.exhausted && pl.mode !== 'hang' && pl.onGround && pl.pos.y < foot.y + 1) { end = 'spent'; break; }
    if (pl.mode !== 'hang') {
      // getting on: look at the best hold in reach from the ground and click both hands at it; if none, jump for one
      target = null; resting = false;
      if (pl.onGround) {
        onT += DT;
        const hs = holdsNear(W, pl, pl.pos.y + 1.0, pl.pos.y + 2.25, nx, nz, buf).sort((a, b) => b.y - a.y);
        const q = hs[0];
        if (q) { aimAt(pl, w, q.x, q.y + 0.02, q.z); const ph = onT % 0.8; w.grab[0] = ph > 0.2 && ph < 0.25; w.grab[1] = ph > 0.5 && ph < 0.55; }
        else { w.mz = 1; w.pitch = 0.6; w.yaw = yaw; if (onT > 1 && t - jumped > 1.2) { w.jump = true; jumped = t; } }
        if (onT > 1.5 && t - jumped > 1.2 && q) { w.jump = true; jumped = t; }
      } else { w.pitch = 0.5; w.grab[0] = w.grab[1] = (Math.floor(t / 0.1) % 2) === 0; }
    } else {
      onT = 0;
      const H = pl.hands, g = H.filter((h) => h.state === 'grip').map((h) => h.hold);
      if (g.length) {
        const hi = Math.max(...g.map((o) => o.y)), lo = Math.min(...g.map((o) => o.y));
        if (hi >= top - 0.3 && (lo >= top - 0.3 || g.length === 2)) { w.mz = 1; w.yaw = yaw; w.pitch = -0.3; target = null; }
        else {
          // rest where the body gets its strength back
          if (rest && g.length === 2 && target === null) {
            if (!resting && pl.drain > 0.004 && pl.stamina < 0.8) { resting = true; restAt = (lo - foot.y) / height; }
            if (resting && (pl.stamina > 0.97 || pl.drain <= 0)) { resting = false; rests.push(Math.round(restAt * 100) / 100 + (pl.feet === 'ground' ? 'g' : '')); }
            if (resting) { w.yaw = yaw; w.pitch = 0.3; pl._inpYaw = 0; }
          }
          if (!resting) {
            if (target === null) {
              k = H[0].state !== 'grip' ? 0 : H[1].state !== 'grip' ? 1 : H[0].hold.y <= H[1].hold.y ? 0 : 1;
              const side = H[k].side, two = H[1 - k].state === 'grip', other = two ? H[1 - k].hold.y : hi;
              // (a free hand goes up beside the other, or above it; a hand that holds goes above the other)
              let up = holdsNear(W, pl, other + (two && H[k].state === 'grip' ? 0.05 : -0.5), other + 0.85, nx, nz, buf).filter((q) => Math.abs(q.along) < 0.8 && !(H[1 - k].hold && Math.abs(q.y - H[1 - k].hold.y) < 0.01 && Math.hypot(q.x - H[1 - k].hold.x, q.z - H[1 - k].hold.z) < 0.15));
              // (the lip, if in reach)
              if (top > other + 0.05 && top < other + 0.85) up.push({ x: face.x + (pl.pos.x - face.x) * Math.abs(nz) - nx * 0.05, y: top, z: face.z + (pl.pos.z - face.z) * Math.abs(nx) - nz * 0.05, cls: 2, along: 0, lip: true });
              up = up.map((q) => ({ q, s: q.y + 0.1 * q.cls - 0.5 * Math.abs(q.along - side * 0.15) })).sort((a, b) => b.s - a.s);
              const pick = up.length ? up[0].q : null;
              if (!pick || pl.eye.y < Math.min(pick.y - 1.2, lo + 0.75)) {
                // pull up and look up the face; after a while of nothing, throw for what is above
                w.mz = 1; w.yaw = yaw; w.pitch = 0.6; noneT += DT;
                if (!pick && noneT > 1.5) {
                  const far = holdsNear(W, pl, other + 0.85, other + 1.6, nx, nz, buf).filter((q) => Math.abs(q.along) < 0.9).sort((a, b) => a.y - b.y)[0];
                  if (far) { aimAt(pl, w, far.x, far.y, far.z); w.jump = (noneT % 1.2) > 1.0 && (noneT % 1.2) < 1.05; if (w.jump && !inp.jump) throws++; }
                }
              } else { target = pick; t0 = t; noneT = 0; }
            }
            if (target) {
              aimAt(pl, w, target.x, target.y + 0.02, target.z);
              const h = H[k], dt = t - t0;
              if (h.state === 'grip' && Math.abs(h.hold.y - target.y) < 0.03) target = null;
              else if (h.state === 'grip' && dt < 0.05) w.grab[k] = true;
              else if (h.state === 'free' && !h.armed && dt > 0.1) { w.grab[k] = true; t0 = t - 0.1; }
              if (target && dt > 1.2) target = null;
            }
          }
        }
      }
    }
    inp.mx = w.mx; inp.mz = w.mz; inp.run = false; inp.yaw = w.yaw; inp.pitch = w.pitch;
    inp.jumpPressed = w.jump && !inp.jump; inp.jump = w.jump;
    for (let h = 0; h < 2; h++) { inp.grabPressed[h] = w.grab[h] && !inp.grab[h]; inp.grab[h] = w.grab[h]; }
    pl.tick(DT, inp);
    if (process.env.TRACE && Math.round(t / DT) % 30 === 0) console.log(t.toFixed(2), pl.mode, pl.feet, [pl.pos.x, pl.pos.y - foot.y, pl.pos.z].map((v) => v.toFixed(2)).join(','), 'st', pl.stamina.toFixed(2), 'dr', (pl.drain || 0).toFixed(3), pl.hands.map((h) => h.state + (h.hold ? '@' + (h.hold.y - foot.y).toFixed(2) + 'c' + h.hold.cls : '')).join(' '), target ? 'T' + (target.y - foot.y).toFixed(2) : '', resting ? 'REST' : '');
    for (const e of pl.events) if (e.type === 'dyno') throws++;
    pl.events.length = 0; t += DT;
  }
  return { end, least: Math.round(least * 100) / 100, seconds: Math.round(t), throws, rests, high: Math.round((bestY - foot.y) / height * 100) / 100 };
}

// the cliffs of the fastest way (as crag.js finds them): foot, top, the face's first hold and which way it looks
function cliffList(world, seed) {
  const T = G.make(world, seed), tiles = new G.Tiles(T), res = Route.analyse(T, tiles, {}), g = res.graph;
  const { NS, HY, HPX, HPZ, X, Y, Z, E, pathEdges } = g, W = g.world, CL = 7, buf = [], out = [];
  for (let i = 0; i < pathEdges.length; i++) {
    if (E.kind[pathEdges[i]] !== CL) continue;
    let j = i;
    // (a climb broken by a stance, a few seconds on the feet within a couple of metres, is one cliff)
    for (;;) {
      while (j + 1 < pathEdges.length && E.kind[pathEdges[j + 1]] === CL) j++;
      let q = j + 1, secs = 0;
      while (q < pathEdges.length && E.kind[pathEdges[q]] !== CL && secs < 4) secs += E.cost[pathEdges[q++]];
      if (q < pathEdges.length && E.kind[pathEdges[q]] === CL && secs < 4 && Math.hypot(X[E.from[pathEdges[q]]] - X[E.to[pathEdges[j]]], Z[E.from[pathEdges[q]]] - Z[E.to[pathEdges[j]]]) < 2.5) j = q; else break;
    }
    const a = E.from[pathEdges[i]], b = E.to[pathEdges[j]], height = Y[b] - Y[a];
    if (height >= 3.2) {
      // (the face: the first hold of the line, and the ledge's outward normal)
      let face = null;
      for (let q = i; q <= j && !face; q++) {
        const m = E.to[pathEdges[q]];
        if (m < NS) continue;
        const h = m - NS;
        for (const L of W.ledgesNear(HPX[h], HPZ[h], 0.05, buf, HY[h] - 0.02, HY[h] + 0.02)) if (Math.abs(L.y - HY[h]) < 0.02) { face = { x: HPX[h], z: HPZ[h], n: [L.nx, L.nz] }; break; }
      }
      if (face) out.push({ foot: { x: X[a], y: Y[a], z: Z[a] }, top: Y[b], height, face, stretch: T.placeAt(X[a], Y[a], Z[a]) });
    }
    i = j;
  }
  return { T, W, res, list: out };
}

// the holds of the ground round (x, z) alone, as route.js makes them: a world of a few tiles
function local(T, tiles, x, z, r) {
  const PA = G.load(), Wd = new PA.World();
  for (const t of tiles.rect(x - r, z - r, x + r, z + r)) {
    for (const s of t.boxes) Wd.add(s.x0, s.y0, s.z0, s.x1, s.y1, s.z1, { noLedge: s.noLedge, slab: s.slab });
    for (const e of t.extras || []) Wd.add(e.x0, e.y0, e.z0, e.x1, e.y1, e.z1, { kind: e.kind, thin: !!e.thin, sides: e.sides });
  }
  Wd.buildLedges();
  return Wd;
}
// (the list of cliffs of a seed's fastest way is kept in test/out/survey/cliffs-<world>-<seed>.json: with --cached the
// way is not worked out again, and each cliff is climbed on its own few tiles, grown afresh: seconds, not minutes.
// The cliffs move little when the rock of their faces changes; the way itself may not, so check without it at the end)
const path = require('path'), fs = require('fs');
function cliffs(world, seed, cached) {
  const PA = G.load(), file = path.join(G.ROOT, 'test', 'out', 'survey', 'cliffs-' + world + '-' + seed + '.json');
  let list, reached = true, W = null;
  if (cached && fs.existsSync(file)) list = JSON.parse(fs.readFileSync(file, 'utf8'));
  else {
    const C = cliffList(world, seed);
    list = C.list; reached = C.res.reached; W = C.W;
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(list));
  }
  let T = null, tiles = null;
  return {
    world, seed, reached,
    cliffs: list.filter((c, i) => process.env.ONE === undefined || i === +process.env.ONE).map((c) => {
      let Wc = W;
      if (!Wc) { if (!T) { T = G.make(world, seed); tiles = new G.Tiles(T); } Wc = local(T, tiles, c.face.x, c.face.z, 14); }
      return { foot: Math.round(c.foot.y * 10) / 10, height: Math.round(c.height * 10) / 10, at: [Math.round(c.face.x), Math.round(c.face.z)], n: c.face.n, stretch: c.stretch, straight: drive(PA, Wc, c.foot, c.face, c.top, false), rests: drive(PA, Wc, c.foot, c.face, c.top, true) };
    }),
  };
}

if (require.main === module) {
  const args = process.argv.slice(2), json = args.includes('--json'), [world, seed] = args.filter((a) => a[0] !== '-');
  if (!world || !seed) { console.log('usage: node tools/survey/cliffs.js <world> <seed> [--json]'); process.exit(2); }
  const R = cliffs(world, +seed, args.includes('--cached'));
  if (json) console.log(JSON.stringify(R));
  else {
    console.log(world + ':' + seed, R.reached ? '' : 'SUMMIT NOT REACHED');
    const f = (b) => (b.end + (b.end === 'up' ? '' : '@' + b.high) + ' least ' + b.least + ' ' + b.seconds + 's' + (b.throws ? ' throws ' + b.throws : '') + (b.rests.length ? ' rests ' + b.rests.join(',') : '')).padEnd(44);
    for (const c of R.cliffs) console.log('  foot ' + String(c.foot).padStart(6) + ' m  high ' + String(c.height).padStart(5) + '  at ' + c.at.join(',').padEnd(10) + ' straight: ' + f(c.straight) + ' resting: ' + f(c.rests) + c.stretch);
    console.log('  up: straight ' + R.cliffs.filter((c) => c.straight.end === 'up').length + '/' + R.cliffs.length + ', resting ' + R.cliffs.filter((c) => c.rests.end === 'up').length + '/' + R.cliffs.length);
  }
}
module.exports = { cliffs, cliffList, drive, local };
