'use strict';
// The Iron kit (kit_iron.js): every object, over a few seeds. Each is the same from the same seed. Each role it
// declares is there: a top has ground under it and room over it, a lip is a hold where it says and as high over its
// base as its verbs ask, a wall is flat and clear in front, a ladder's rungs are a stride apart all the way up, bars
// are a stride apart along their run, a gallery has a floor and headroom, a crawl its clearance. And nothing else on
// it can be held or stood on within reach of anywhere a body could be (its tops, ladders, bars, the water or the
// ground round it): every hold and every top the world finds in it is a role it declared. Its silhouette holds what it
// is built of, and every anchor the planner names is one of them.
// usage: node test/t_kit.js [seeds]    VERBOSE=1 for each object, ONLY=ship,fins for those alone
const path = require('path');
for (const f of ['core', 'noise', 'world', 'player', 'places', 'ruins', 'prims', 'zcheck', 'kit_iron']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, K = PA.KitIron, B = K.BAND;
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : [1013, 2026, 7, 11, 99];
const VERBOSE = !!process.env.VERBOSE;
let fails = 0;
const fail = (m) => { console.log('FAIL: ' + m); fails++; };
const inB = (v, band, tol) => v >= band[0] - (tol || 1e-6) && v <= band[1] + (tol || 1e-6);

// every ledge in a world, once
const ledgesOf = (W) => { const s = new Set(); for (const a of W.lgrid.values()) for (const L of a) s.add(L); return [...s]; };
const solidAt = (W, x0, y0, z0, x1, y1, z1) => W.query(x0, y0, z0, x1, y1, z1, []).filter((b) => !b.thin);
// distance in the plane from (x, z) to a rectangle
const rd = (x, z, s0, s1, t0, t1) => Math.hypot(Math.max(s0 - x, 0, x - s1), Math.max(t0 - z, 0, z - t1));
// the box a role reaches over (s = x, t = z: the frame is the identity)
function reach(R) {
  const pad = 0.35;
  switch (R.type) {
    case 'ladder': { const a = R.axis === 's'; const d = [R.e, R.e + R.n * 0.15].sort((p, q) => p - q); return { s0: a ? d[0] - pad : R.lo - pad, s1: a ? d[1] + pad : R.hi + pad, t0: a ? R.lo - pad : d[0] - pad, t1: a ? R.hi + pad : d[1] + pad, y0: R.y0 - 0.3, y1: R.top + 0.1 }; }
    case 'bar': if (R.axis === 'y') return { s0: R.s - pad, s1: R.s + pad, t0: -1.5, t1: 1.5, y0: R.lo - 0.3, y1: R.hi + 0.1 };
      return R.axis === 's' ? { s0: R.lo - pad, s1: R.hi + pad, t0: R.c - R.w / 2 - pad, t1: R.c + R.w / 2 + pad, y0: Math.min(R.y, R.y1 !== undefined ? R.y1 : R.y) - 1.4, y1: Math.max(R.y, R.y1 !== undefined ? R.y1 : R.y) + 0.1 }
        : { s0: R.c - R.w / 2 - pad, s1: R.c + R.w / 2 + pad, t0: R.lo - pad, t1: R.hi + pad, y0: R.y - 1.4, y1: R.y + 0.1 };
    case 'rail': return R.axis === 't' ? { s0: R.c0 - pad, s1: R.c1 + pad, t0: R.lo - pad, t1: R.hi + pad, y0: R.y - 0.1, y1: R.y + 0.1 } : { s0: R.lo - pad, s1: R.hi + pad, t0: R.c0 - pad, t1: R.c1 + pad, y0: R.y - 0.1, y1: R.y + 0.1 };
    case 'recess': { const d = [R.e, R.e - R.n * R.depth].sort((p, q) => p - q); return R.axis === 't' ? { s0: R.lo - pad, s1: R.hi + pad, t0: d[0] - pad, t1: d[1] + pad, y0: R.y - 0.1, y1: R.y + R.h + 0.1 } : { s0: d[0] - pad, s1: d[1] + pad, t0: R.lo - pad, t1: R.hi + pad, y0: R.y - 0.1, y1: R.y + R.h + 0.1 }; }
    case 'slab': return { s0: R.s0, s1: R.s1, t0: R.t0, t1: R.t1, y0: R.y0 - 0.01, y1: R.y1 + 0.3 };
    case 'crawl': return { s0: R.s0 - pad, s1: R.s1 + pad, t0: R.t0 - pad, t1: R.t1 + pad, y0: R.y - 0.1, y1: R.y + R.h + 0.1 };
    default: return null;
  }
}
const inBox = (Q, x, y, z) => Q && x >= Q.s0 && x <= Q.s1 && z >= Q.t0 && z <= Q.t1 && y >= Q.y0 && y <= Q.y1;

function check(kind, seed, P, want) {
  const tag = kind + '@' + seed;
  const o = K.build(kind, seed, P, want), o2 = K.build(kind, seed, P, want);
  if (JSON.stringify(o) !== JSON.stringify(o2)) fail(tag + ': not the same from the same seed');
  if (o.offgrid) fail(tag + ': ' + o.offgrid + ' cell boxes off the grid');
  if (o.missing.length) fail(tag + ': asked for ' + o.missing.join(',') + ' and does not give it');
  const { W } = K.world(o);
  const R = o.roles, tops = R.filter((q) => q.type === 'top'), hands = R.filter((q) => ['ladder', 'bar', 'rail', 'recess'].includes(q.type));
  const bad = [];
  // ---- each role is where it says, and inside its band
  for (const q of R) {
    const where = tag + ' ' + q.type + (q.verbs ? '[' + q.verbs.join(',') + ']' : '');
    if (q.type === 'top') {
      let n = 0, ok = 0, room = 0;
      for (let s = q.s0 + 0.25; s < q.s1; s += 0.5) for (let t = q.t0 + 0.25; t < q.t1; t += 0.5) {
        if (solidAt(W, s - 0.01, q.y1 + 0.6, t - 0.01, s + 0.01, q.y1 + 0.62, t + 0.01).length) continue;
        n++;
        const under = solidAt(W, s - 0.01, q.y - 0.02, t - 0.01, s + 0.01, q.y1 + 0.53, t + 0.01).filter((b) => b.y1 >= q.y - 0.01 && b.y1 <= q.y1 + 0.53);
        if (!under.length) continue;
        ok++;
        const y = Math.max(...under.map((b) => b.y1));
        if (!solidAt(W, s - 0.2, y + 0.01, t - 0.2, s + 0.2, y + 1.0, t + 0.2).length) room++;
      }
      if (ok < n * 0.3) bad.push(where + ' has ground under ' + ok + '/' + n + ' of it');
      if (!room) bad.push(where + ' has no room over it');
    } else if (q.type === 'lip') {
      const h = q.base === null ? null : q.y - q.base;
      for (const v of q.verbs) if (h !== null && B[v] && !inB(h, B[v])) bad.push(where + ' is ' + h.toFixed(2) + ' over its base, outside ' + v);
      const alongZ = q.axis === 's';
      let len = 0;
      for (const L of ledgesOf(W)) if (L.alongZ === alongZ && Math.abs(L.e - q.e) < 0.02 && Math.abs(L.y - q.y) < 0.02 && (alongZ ? L.nx : L.nz) === q.n) len += Math.max(0, Math.min(L.hi, q.hi) - Math.max(L.lo, q.lo));
      if (len < Math.min(0.5, (q.hi - q.lo) * 0.5)) bad.push(where + ' at ' + q.axis + '=' + q.e + ' y=' + q.y + ' is no hold (' + len.toFixed(2) + ' m)');
    } else if (q.type === 'wall') {
      if (q.verbs.includes('WR') && q.y1 - q.y0 < B.WR[0] - 1e-6) bad.push(where + ' is only ' + (q.y1 - q.y0).toFixed(2) + ' tall to run along');
      let n = 0, solid = 0;
      for (let a = q.lo + 0.25; a < q.hi; a += 0.5) for (let y = q.y0 + 0.125; y < q.y1; y += 0.25) {
        n++;
        const x = q.axis === 's' ? q.e - q.n * 0.05 : a, z = q.axis === 's' ? a : q.e - q.n * 0.05;
        if (solidAt(W, x - 0.01, y - 0.01, z - 0.01, x + 0.01, y + 0.01, z + 0.01).length) solid++;
      }
      if (solid < n * 0.97) bad.push(where + ' is solid over ' + solid + '/' + n);
      const f = [q.e + q.n * 0.02, q.e + q.n * 0.85].sort((p, c) => p - c);
      const front = q.axis === 's' ? solidAt(W, f[0], q.y0 + 0.1, q.lo, f[1], q.y1, q.hi) : solidAt(W, q.lo, q.y0 + 0.1, f[0], q.hi, q.y1, f[1]);
      if (front.length) bad.push(where + ' has ' + front.length + ' boxes in front of it');
    } else if (q.type === 'ladder') {
      if (!inB(q.pitch, B.F)) bad.push(where + ' pitch ' + q.pitch);
      const Q = reach(q), ys = W.query(Q.s0, Q.y0, Q.t0, Q.s1, Q.y1, Q.t1, []).filter((b) => b.thin).map((b) => b.y1).sort((a, c) => a - c);
      const u = [...new Set(ys.map((y) => y.toFixed(3)))].map(Number);
      if (!u.length) { bad.push(where + ' has no rungs'); continue; }
      for (let i = 1; i < u.length; i++) if (u[i] - u[i - 1] > 0.82) bad.push(where + ' rungs ' + (u[i] - u[i - 1]).toFixed(2) + ' apart');
      if (q.top - u[u.length - 1] > 0.82) bad.push(where + ' top rung ' + (q.top - u[u.length - 1]).toFixed(2) + ' under its lip');
      if (q.exit && u[0] > -0.3) bad.push(where + ' (an exit) starts above the water at ' + u[0]);
    } else if (q.type === 'bar') {
      if (!inB(q.pitch, q.verbs.includes('Ba') ? B.Ba : [0.6, 3])) bad.push(where + ' pitch ' + q.pitch);
      const Q = reach(q), th = W.query(Q.s0, Q.y0, Q.t0, Q.s1, Q.y1, Q.t1, []).filter((b) => b.thin);
      const want = q.axis === 'y' ? Math.round((q.hi - q.lo) / q.pitch) + 1 : Math.round((q.hi - q.lo) / q.pitch) + 1;
      if (th.length < want) bad.push(where + ' has ' + th.length + ' of ' + want + ' bars');
      if (q.axis !== 'y') {
        const st = th.map((b) => (q.axis === 's' ? (b.x0 + b.x1) / 2 : (b.z0 + b.z1) / 2)).sort((a, c) => a - c);
        for (let i = 1; i < st.length; i++) if (st[i] - st[i - 1] > B.Ba[1] + 0.01) bad.push(where + ' bars ' + (st[i] - st[i - 1]).toFixed(2) + ' apart');
      }
    } else if (q.type === 'rail') {
      const n = ledgesOf(W).filter((L) => Math.abs(L.y - q.y) < 0.02 && inBox(reach(q), L.alongZ ? L.e : (L.lo + L.hi) / 2, L.y, L.alongZ ? (L.lo + L.hi) / 2 : L.e)).length;
      if (n < 4) bad.push(where + ' has ' + n + ' holds');
    } else if (q.type === 'recess') {
      if (!inB(q.depth, B.Lo)) bad.push(where + ' depth ' + q.depth);
      const d = [q.e, q.e - q.n * q.depth].sort((a, c) => a - c);
      const air = solidAt(W, q.lo + 0.5, q.y + 0.02, d[0] + 0.02, q.hi - 0.5, q.y + q.h - 0.02, d[1] - 0.02);
      if (air.length) bad.push(where + ' is not clear over its floor');
      const fl = solidAt(W, q.lo + 0.5, q.y - 0.1, d[0] + 0.1, q.hi - 0.5, q.y - 0.01, d[1] - 0.1);
      if (!fl.length) bad.push(where + ' has no floor');
    } else if (q.type === 'crawl') {
      if (!inB(q.h, B.Cr)) bad.push(where + ' clearance ' + q.h);
      if (solidAt(W, q.s0 + 0.02, q.y + 0.02, q.t0 + 0.02, q.s1 - 0.02, q.y + q.h - 0.02, q.t1 - 0.02).length) bad.push(where + ' is not clear');
      let n = 0, cov = 0;
      for (let s = q.s0 + 0.25; s < q.s1; s += 0.5) for (let t = q.t0 + 0.25; t < q.t1; t += 0.5) { n++; if (solidAt(W, s - 0.01, q.y + q.h + 0.01, t - 0.01, s + 0.01, q.y + q.h + 0.2, t + 0.01).length) cov++; }
      if (cov < n * 0.5) bad.push(where + ' is roofed over ' + cov + '/' + n);
    } else if (q.type === 'fins') {
      if (!inB(q.gap, B.WJ)) bad.push(where + ' fins ' + q.gap + ' apart');
    } else if (q.type === 'exit') {
      if (q.kind === 'haulout' && q.y > 0.76) bad.push(where + ' haul-out at ' + q.y);
    }
  }
  // ---- what a body could reach: its tops, the hand roles, and the water or the ground round it
  const reachable = (x, y, z) => {
    if (o.sea && y >= -0.6 && y <= 1.2) return 'from the water';
    if (!o.sea && y <= 4.3) return 'from the ground';
    for (const T of tops) { const d = rd(x, z, T.s0, T.s1, T.t0, T.t1), dy = y - T.y; if (d <= 4.5 && dy <= 4.3 && dy >= -2.6) return 'from the top at ' + T.y; }
    for (const q of hands) { const Q = reach(q); if (Q && rd(x, z, Q.s0, Q.s1, Q.t0, Q.t1) <= 1.5 && y >= Q.y0 - 2.3 && y <= Q.y1 + 2.3) return 'from the ' + q.type; }
    return null;
  };
  const declared = (x, y, z, lip) => {
    if (o.sea && y < -0.6) return true;
    for (const T of tops) if (y >= T.y - 0.01 && y <= T.y1 + 0.53 && x >= T.s0 - 0.3 && x <= T.s1 + 0.3 && z >= T.t0 - 0.3 && z <= T.t1 + 0.3) return true;
    for (const q of R) {
      if (q.type === 'lip' && lip && Math.abs(lip.y - q.y) < 0.02 && lip.alongZ === (q.axis === 's') && Math.abs(lip.e - q.e) < 0.02) return true;
      if (inBox(reach(q), x, y, z)) return true;
    }
    return false;
  };
  let undeclared = 0;
  for (const L of ledgesOf(W)) {
    for (const u of [0.1, 0.5, 0.9]) {
      const a = L.lo + (L.hi - L.lo) * u, x = L.alongZ ? L.e : a, z = L.alongZ ? a : L.e;
      if (declared(x, L.y, z, L)) continue;
      const why = reachable(x, L.y, z);
      if (why) { if (undeclared++ < 4) bad.push(tag + ': a hold nobody declared at (' + x.toFixed(2) + ', ' + L.y.toFixed(2) + ', ' + z.toFixed(2) + ') ' + (L.alongZ ? 'x' : 'z') + '-face n=' + (L.nx || L.nz) + ', reachable ' + why); break; }
    }
  }
  // standable patches: 2 x 2 cells at one height with crouching room over them, or a board of its own
  const colTop = new Map();
  for (const b of W.boxes) if (!b.thin && !b.extra) { const k = Math.round(b.x0 * 2) + ',' + Math.round(b.z0 * 2); if (!colTop.has(k)) colTop.set(k, []); colTop.get(k).push(b.y1); }
  const has = (i, j, y) => (colTop.get(i + ',' + j) || []).some((v) => Math.abs(v - y) < 0.01);
  let stand = 0;
  const pads = [];
  for (const [k, ys] of colTop) { const [i, j] = k.split(',').map(Number); for (const y of ys) if (has(i + 1, j, y) && has(i, j + 1, y) && has(i + 1, j + 1, y)) pads.push([(i + 1) / 2, y, (j + 1) / 2]); }
  for (const b of W.boxes) if (b.extra && !b.thin && b.x1 - b.x0 >= 0.56 && b.z1 - b.z0 >= 0.56) pads.push([(b.x0 + b.x1) / 2, b.y1, (b.z0 + b.z1) / 2]);
  for (const [x, y, z] of pads) {
    if (solidAt(W, x - 0.45, y + 0.01, z - 0.45, x + 0.45, y + 1.0, z + 0.45).length) continue;
    if (declared(x, y, z)) continue;
    const why = reachable(x, y, z);
    if (why && stand++ < 4) bad.push(tag + ': a top nobody declared at (' + x.toFixed(2) + ', ' + y.toFixed(2) + ', ' + z.toFixed(2) + '), reachable ' + why);
  }
  const G = new PA.ZCheck.Graph(PA.ZCheck.world(K.instance(o)), K.instance(o));
  for (const T of tops) {
    if (T.s1 - T.s0 < 1 || T.t1 - T.t0 < 1 || (o.sea && T.y < 0.8)) continue;
    const on = G.patches.some((p) => p.cells.some((c) => c.y >= T.y - 0.01 && c.y <= T.y1 + 0.53 && G.cx(c.i) > T.s0 && G.cx(c.i) < T.s1 && G.cz(c.j) > T.t0 && G.cz(c.j) < T.t1));
    if (!on) bad.push(tag + ' top[' + T.verbs.join(',') + '] at ' + T.y + ' is no patch to zcheck');
  }
  for (const m of bad) fail(m);
  if (VERBOSE) console.log(' ', tag.padEnd(18), 'boxes', String(o.boxes.length).padStart(4), 'roles', String(R.length).padStart(3), 'holds', String(W.nLedges).padStart(5), 'gives', o.provides.join(' '));
  return o;
}

const t0 = Date.now();
const counts = {};
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
for (const kind of K.ORDER) {
  if (ONLY && !ONLY.includes(kind)) continue;
  const seen = new Set();
  for (const seed of SEEDS) { const o = check(kind, seed, {}); seen.add(JSON.stringify(o.boxes).length + ':' + o.boxes.length); counts[kind] = o; }
  if (seen.size < 2 && !['chain', 'fender'].includes(kind)) fail(kind + ': the same over ' + SEEDS.length + ' seeds');
}
// asked for a verb it may or may not give of itself, it gives it
check('coaster', 5, {}, ['Ba']);
check('chain', 3, { ends: true });
// the Ship at both ends of its lengths: every role in band (check), as wide as a seventh of her length, her sides
// tall enough to run along, a way out of the water up each side every 8 m or less
for (const L of [24, 40, 60]) for (const seed of [1, 2, 3]) {
  const o = check('ship', seed, { L }), tag = 'ship L=' + L + '@' + seed, beam = o.bbox.t1 - o.bbox.t0 - 0.25;
  if (L >= 40 && !inB(beam, [6.5, 9])) fail(tag + ': beam ' + beam);
  if (!o.roles.some((q) => q.type === 'wall' && q.verbs.includes('WR'))) fail(tag + ': no side to run along');
  for (const n of [-1, 1]) {
    const at = o.roles.filter((q) => q.type === 'ladder' && q.exit && q.n === n).map((q) => (q.lo + q.hi) / 2).sort((a, b) => a - b);
    for (let i = 1; i < at.length; i++) if (at[i] - at[i - 1] > 8.01) fail(tag + ': exit ladders ' + (at[i] - at[i - 1]) + ' m apart');
    if (at.length < Math.floor(L / 10)) fail(tag + ': only ' + at.length + ' exits on a side');
  }
}
check('lighter', 4, { W: 4 });
check('coaster', 6, { derrick: true }, ['Ba', 'V', 'C']);
// sizes and heights inside §8.1's ranges
const len = (o) => o.bbox.s1 - o.bbox.s0;
for (const seed of SEEDS) {
  for (const [kind, lo, hi] of [['lighter', 6, 10], ['coaster', 14, 24], ['hulk', 16, 24], ['pontoon', 5, 13], ['ship', 24, 60], ['floatdock', 30, 50], ['halfhull', 8, 16]]) {
    const o = K.build(kind, seed);
    if (len(o) < lo - 1.01 || len(o) > hi + 0.01) fail(kind + '@' + seed + ': ' + len(o) + ' m long, outside ' + lo + '-' + hi);
  }
  const L = K.build('lighter', seed), dk = L.roles.find((q) => q.type === 'top').y;
  if (!inB(dk, [1.5, 3])) fail('lighter@' + seed + ': deck at ' + dk);
  const S = K.build('ship', seed), br = Math.max(...S.roles.filter((q) => q.type === 'top' && !q.verbs.includes('perch')).map((q) => q.y));
  if (!inB(br, [12, 16.5])) fail('ship@' + seed + ': bridge top at ' + br);
  const F = K.build('floatdock', seed), g = F.roles.find((q) => q.type === 'recess');
  const wing = Math.max(...F.roles.filter((q) => q.type === 'top' && q.verbs.includes('top')).map((q) => q.y)) - 1;
  if (!g || !inB(wing, [9, 12])) fail('floatdock@' + seed + ': wings ' + wing);
  const C = K.build('hammerhead', seed), jib = C.roles.find((q) => q.verbs && q.verbs.includes('jib'));
  if (!inB(jib.s1, [12, 30])) fail('hammerhead@' + seed + ': jib ' + jib.s1);
}
// a body set down on a careened hulk's flank slides off it, out the way the flank faces; on its keel ridge it stands
{
  const { run } = require('./harness');
  for (const [seed, F] of [[1013, K.frame(0, 0, 0)], [7, K.frame(20, -10, 0, [0, -1])]]) {
    const o = K.build('hulk', seed), { W, boxes } = K.world(o, F), ridge = o.roles.find((q) => q.type === 'top');
    const mid = (o.bbox.s0 + o.bbox.s1) / 2, [rx, rz] = F.at(mid, 0);
    const flank = boxes.filter((b) => b.slab && Math.abs(b.y1 - ridge.y / 2) < 0.6).sort((p, q) => Math.hypot((p.x0 + p.x1) / 2 - rx, (p.z0 + p.z1) / 2 - rz) - Math.hypot((q.x0 + q.x1) / 2 - rx, (q.z0 + q.z1) / 2 - rz))[0];
    if (!flank) { fail('hulk@' + seed + ': no slab on its flank'); continue; }
    const drop = (x, y, z) => { const pl = new PA.Player(W); pl.reset({ x, y: y + 0.02, z, yaw: 0 }); run(pl, 2.5, () => {}); return pl.pos; };
    const x = (flank.x0 + flank.x1) / 2, z = (flank.z0 + flank.z1) / 2, p = drop(x, flank.y1, z), out = (p.x - x) * flank.slab[0] + (p.z - z) * flank.slab[1];
    if (!(p.y < flank.y1 - 1 && out > 0.5)) fail('hulk@' + seed + ': a body on its flank at ' + flank.y1 + ' stays (now ' + p.y.toFixed(2) + ', ' + out.toFixed(2) + ' out)');
    const q = drop(rx, ridge.y, rz);
    if (Math.abs(q.y - ridge.y) > 0.1) fail('hulk@' + seed + ': a body on its ridge does not stand (' + q.y.toFixed(2) + ')');
  }
}
// its silhouette (§6.2, Z11): at most 48 boxes, each 0.5 m or more every way, in a tone the landmark layer draws; every
// box it is built of inside one of them to within 0.5 m, and each of them filled out to its faces by what is built in it
const TONES = ['iron', 'brick', 'plate', 'soot'];
function silCheck(o, tag) {
  const S = K.silhouette(o), sol = S.solids, real = K.world(o).boxes.map((b) => [b.x0, b.y0, b.z0, b.x1, b.y1, b.z1]);
  if (!sol.length || sol.length > 48) fail(tag + ': silhouette of ' + sol.length + ' boxes');
  for (const q of sol) {
    if ([0, 1, 2].some((k) => q[k + 3] - q[k] < 0.5 - 1e-6)) { fail(tag + ': a silhouette box under 0.5 m ' + q.join(',')); break; }
    if (!TONES.includes(q[6])) { fail(tag + ': silhouette tone ' + q[6]); break; }
  }
  const near = (a, q) => [0, 1, 2].every((k) => a[k] >= q[k] - 0.5 && a[k + 3] <= q[k + 3] + 0.5);
  const lost = real.filter((a) => !sol.some((q) => near(a, q)));
  if (lost.length) fail(tag + ': ' + lost.length + ' of what it is built of outside its silhouette, e.g. ' + lost[0].join(','));
  for (const q of sol) {
    const U = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (const a of real) if ([0, 1, 2].every((k) => a[k] < q[k + 3] && a[k + 3] > q[k])) for (let k = 0; k < 3; k++) { U[k] = Math.min(U[k], Math.max(a[k], q[k])); U[k + 3] = Math.max(U[k + 3], Math.min(a[k + 3], q[k + 3])); }
    if (U.some((v, k) => Math.abs(v - q[k]) > 0.5)) { fail(tag + ': a silhouette box not filled by what is built in it ' + q.join(',')); break; }
  }
  if (JSON.stringify(S) !== JSON.stringify(K.silhouette(o))) fail(tag + ': silhouette not the same twice');
  return S;
}
for (const kind of K.ORDER) for (const seed of SEEDS.slice(0, 2)) if (!ONLY || ONLY.includes(kind)) silCheck(K.build(kind, seed), kind + '@' + seed);
// the planner's anchors: every one it names is a kit object (era I), its roles kept, near the size it asks, its silhouette sound
{
  require(path.join(__dirname, '..', 'src', 'haar_graph.js'));
  const POOL = PA.HaarGraph.POOL;
  for (const id in POOL) {
    const an = POOL[id].anchor;
    if (!an) continue;
    const k = an.kinds.I;
    if (!K.ANCHOR[k]) { fail('no kit object for the anchor ' + k + ' (' + id + ')'); continue; }
    for (const seed of [1013, 7]) {
      const A = K.anchor(k, seed, an.size), A2 = K.anchor(k, seed, an.size), tag = 'anchor ' + k + '@' + seed;
      if (JSON.stringify(A.sil) !== JSON.stringify(A2.sil) || JSON.stringify(A.P) !== JSON.stringify(A2.P)) fail(tag + ': not the same from the same seed');
      check(A.kind, seed, A.P);
      silCheck(A.obj, tag);
      const h = A.obj.bbox.y1 - Math.max(0, A.obj.bbox.y0);
      if (h < an.size[1] * 0.6 || h > an.size[1] * 1.5) fail(tag + ': ' + h.toFixed(1) + ' m tall for ' + an.size[1]);
      if (VERBOSE && seed === 1013) console.log(' ', k.padEnd(17), A.kind.padEnd(12), 'tall', h.toFixed(1).padStart(5), 'for', String(an.size[1]).padStart(3), ' silhouette', A.sil.solids.length);
    }
  }
}
// placed through a frame turned on the grid, the same cells land where the frame says
const o = K.build('lighter', 3), F = K.frame(10, -20, 0, [0, -1]), a = K.world(o).W, b = K.world(o, F).W;
if (a.nLedges !== b.nLedges) fail('a turned frame changes the holds (' + a.nLedges + ' vs ' + b.nLedges + ')');
console.log(K.ORDER.length + ' objects x ' + SEEDS.length + ' seeds in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
console.log(fails ? fails + ' FAILED' : 'all ok');
process.exit(fails ? 1 : 0);
