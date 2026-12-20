'use strict';
// The Fells: an island on the Mountain's footprint but lower and smoother, cut into the same bands and stretches, every band ending in a
// riser and every stretch in a cliff, with the benches between rolling (steeply here and there), and laid all over
// with courses (courses.js): places made of the land itself that walking and climbing alone will not get a body
// across or up; but for the Terraces, a field of basalt columns, and the Vents, benches cut by fissures with fins
// standing in them to cross by (terrain_c.js); and each other stretch with a land of its own rock (fell_land.js).
// Checks the land (the same from a seed every time, a summit, a start to stand on,
// waymarks, a riser at the top of every band, a cliff at the top of every stretch that the way up climbs, and no other
// way from one stretch to the next; steep hills as well as gentle ones; nothing built); that across each bench of the
// Terraces and the Vents the way up crosses, a body walking, dropping, catching and kicking up walls gets nowhere
// within FC metres of the way (a body leaping from pillar to pillar does get across the Terraces), and every fissure
// the way goes over has a crossing within XNEAR metres; and that courses lie along the rest of the way up, one or more
// to each hundred metres of it, and several kinds of them beside it. Then drives a body over the crossings nearest
// the way (running along the first fin and leaping off it to the second gets over, and running along the first alone,
// or a jump alone, does not), and through the courses near the way up:
//   channel: a run along the wall carries a body over the slot (jumping at the edge, early, or not at all), and a
//            jump alone, a body's length off the wall, does not;
//   gallery: each pillar is a jump from the one before (or, where they are too far apart, a run along the wall);
//   terraces: each terrace is a jump from the one before, and the top a jump from the last;
//   hurdles: a run down the lane, jumping each wall and sliding under each lintel, gets to the end;
//   culvert: each hole lets a crouching body through, and not a standing one;
//   adit: a body crawls in at the door and walks up the stairs inside onto the bench above;
//   burrow: a crouching body gets in at the mouth;
//   blocks: each block is a catch (or a kick) above the last, too high to vault.
// usage: node test/t_fells.js [seeds]    VERBOSE=1 for every run
const path = require('path');
const { run } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, TU = PA.TUNE, LAID = PA.Terrain.LAID;
const FC = 20, XNEAR = 30;
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : [1013];
const VERBOSE = !!process.env.VERBOSE, PER = +process.env.PER || 1;
let fails = 0;
const fail = (m) => { console.log('FAIL: ' + m); fails++; };
const tally = {};
const count = (k, ok) => { const t = (tally[k] = tally[k] || { tried: 0, ok: 0 }); t.tried++; if (ok) t.ok++; };

// a course's own ground: s along a, t across it, from (ox, oz)
const frame = (C, o) => {
  const a = C.a, b = [-a[1], a[0]], ox = o ? o[0] : C.ox, oz = o ? o[1] : C.oz;
  return { x: (s, t) => ox + a[0] * s + b[0] * t, z: (s, t) => oz + a[1] * s + b[1] * t, s: (x, z) => (x - ox) * a[0] + (z - oz) * a[1], t: (x, z) => (x - ox) * b[0] + (z - oz) * b[1], yaw: Math.atan2(-a[0], -a[1]), a };
};
// a body at (s, t) on a course, facing along it, running (or not)
const body = (R, F, s, t, y, speed) => {
  const pl = new PA.Player(R.world);
  pl.reset({ x: F.x(s, t), y: y + 0.05, z: F.z(s, t), yaw: F.yaw });
  if (speed) { pl.vel.x = F.a[0] * speed; pl.vel.z = F.a[1] * speed; pl.momentum = 1; }
  return pl;
};
const names = (res) => res.events.map((e) => e.type).filter((e) => e !== 'step').join(',');

// Across a bench of the Terraces or the Vents along the stretch of the way on it: from where the way comes up onto it
// to the foot of the riser above, within 8 m of where the way climbs it, keeping within FC of the way, on a half-metre
// grid of the ground. walk: walking (half a metre up a cell, or a stride of up to a metre over a gap to ground no more
// than half a metre up or a metre down), dropping (four and a half down) and catching or kicking up a wall (2.8 m, to
// the next cell) gets there; leap: so does that and leaping (2.5 m across and a metre up, or 2 m
// across to catch a lip 2 m up), too.
function across(T, way, leaps) {
  const CELL = 0.5, E = way[way.length - 1], A = way[1], n = A.n;
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const P of way) { x0 = Math.min(x0, P.x - FC); z0 = Math.min(z0, P.z - FC); x1 = Math.max(x1, P.x + FC); z1 = Math.max(z1, P.z + FC); }
  const nx = Math.ceil((x1 - x0) / CELL), nz = Math.ceil((z1 - z0) / CELL), H = new Float32Array(nx * nz), IN = new Uint8Array(nx * nz), goal = new Uint8Array(nx * nz);
  for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) {
    const x = x0 + (a + 0.5) * CELL, z = z0 + (b + 0.5) * CELL;
    let d = 1e9;
    for (let k = 0; k < way.length; k += 2) d = Math.min(d, Math.hypot(way[k].x - x, way[k].z - z));
    if (d > FC) continue;
    const c = b * nx + a, g = T.heightG(x, z), f = g[4] - Math.floor(g[4]);
    IN[c] = 1; H[c] = Math.floor(g[0] / 0.25) * 0.25;
    if (Math.hypot(x - E.x, z - E.z) < 8 && Math.floor(g[4]) === n && g[LAID] !== 1 && (1 - f) / g[6] < 3) goal[c] = 1;
  }
  const R = Math.ceil(2.5 / CELL), ring = [];
  for (let db = -R; db <= R; db++) for (let da = -R; da <= R; da++) {
    const d = Math.hypot(da, db) * CELL;
    if ((da || db) && d <= 2.5) ring.push([da, db, Math.abs(da) + Math.abs(db) === 1 ? 2.8 : d <= 2.01 ? 2 : 1]);
  }
  const step = [[1, 0, 2.8], [-1, 0, 2.8], [0, 1, 2.8], [0, -1, 2.8]];
  for (let db = -2; db <= 2; db++) for (let da = -2; da <= 2; da++) if (Math.abs(da) + Math.abs(db) > 1 && Math.hypot(da, db) * CELL <= 1.01) step.push([da, db, 0.5, -1]);
  const bfs = (leap) => {
    const seen = new Uint8Array(nx * nz), s0 = Math.floor((A.z - z0) / CELL) * nx + Math.floor((A.x - x0) / CELL), Q = [s0];
    seen[s0] = 1;
    for (let h = 0; h < Q.length; h++) {
      const c = Q[h], a = c % nx, b = (c - a) / nx;
      if (goal[c]) return true;
      for (const [da, db, up, down = -4.6] of leap ? ring : step) {
        const a2 = a + da, b2 = b + db;
        if (a2 < 0 || b2 < 0 || a2 >= nx || b2 >= nz) continue;
        const c2 = b2 * nx + a2, dh = H[c2] - H[c];
        if (seen[c2] || !IN[c2] || dh < down || dh > up) continue;
        seen[c2] = 1; Q.push(c2);
      }
    }
    return false;
  };
  const walk = bfs(false);
  return { walk, leap: leaps ? walk || bfs(true) : null };
}

const clock = { land: 0, runs: 0 };
for (const seed of SEEDS) {
  let t0 = Date.now();
  const R = new PA.Region(seed, 'fells'), T = R.T, Ru = T.ruins;
  // ------------------------------------------------------------ the land
  const again = new T.constructor(seed); // (the Fells' own class: its options are no longer the machinery's defaults)
  for (const [x, z] of [[0, 0], [T.start.x, T.start.z], [T.start.x * 0.5, T.start.z * 0.5]]) if (again.height(x, z) !== T.height(x, z)) fail(seed + ': not the same land from the same seed');
  if (T.summit.y < 100 || T.summit.y > 150) fail(seed + ': summit ' + T.summit.y.toFixed(1));
  if ((T.marks || []).length < 4) fail(seed + ': ' + (T.marks || []).length + ' waymarks');
  R.update(T.start.x, T.start.z, Infinity);
  const sy = R.groundAt(T.start.x, T.start.z);
  if (!(sy > 0 && sy < 8)) fail(seed + ': nothing to stand on at the start (' + sy + ')');
  // every band up to the summit ends in a riser too tall to walk up, and where one stretch gives way to the next, a
  // cliff; the way up climbs every one of those, and nowhere else does it pass from one stretch to the next
  for (let i = 1; T.B0[i] < T.summit.y; i++) if ((1 - T.BT[i]) * T.BH[i] < 5) fail(seed + ': band ' + i + ' has no riser');
  if (T.zoneBand.length !== 4) fail(seed + ': ' + T.zoneBand.length + ' stretches end in a cliff');
  for (const i of T.zoneBand) if ((1 - T.BT[i]) * T.BH[i] < 8.5) fail(seed + ': the cliff atop band ' + i + ' is only ' + ((1 - T.BT[i]) * T.BH[i]).toFixed(1) + ' m');
  const TIER = { cistern: 0, galleries: 1, aviary: 1, foundry: 2, choir: 2, glass: 3, crown: 4 };
  T._inBlk = true;
  let risers = 0, cliffs = 0, prev = null, prevTier = 0, badEdge = 0;
  for (const [x, z] of T.route().flatMap(([ax, az], i, rt) => { const o = []; if (i + 1 < rt.length) { const [bx, bz] = rt[i + 1], L = Math.hypot(bx - ax, bz - az); for (let d = 0; d < L; d += 0.5) o.push([ax + ((bx - ax) * d) / L, az + ((bz - az) * d) / L]); } return o; })) {
    const h = T.height(x, z), place = T.stretchAt(x, h, z), tier = TIER[place];
    if (prev !== null && Math.abs(h - prev) > 4) risers++;
    if (prev !== null && h - prev > 8) cliffs++;
    if (prev !== null && tier !== undefined && tier !== prevTier && !(Math.abs(h - prev) > 8)) badEdge++;
    if (tier !== undefined) prevTier = tier;
    prev = h;
  }
  // and the land off the risers rolls: most of it gentle, but some of it steep (a third to two thirds)
  const sl = [0, 0, 0];
  for (let x = -480; x <= 480; x += 8) for (let z = -480; z <= 480; z += 8) {
    const h = T.height(x, z);
    if (h < 6) continue;
    const dx = T.height(x + 1, z) - h, dz = T.height(x, z + 1) - h;
    if (Math.abs(dx) > 2 || Math.abs(dz) > 2) continue;
    const g = Math.hypot(dx, dz);
    sl[g < 0.3 ? 0 : g < 0.65 ? 1 : 2]++;
  }
  T._inBlk = false;
  const steep = sl[1] / (sl[0] + sl[1] + sl[2]);
  if (cliffs < 4) fail(seed + ': the way up climbs only ' + cliffs + ' cliffs');
  if (risers < 5) fail(seed + ': only ' + risers + ' risers on the way up');
  if (badEdge) fail(seed + ': the way up passes from one stretch to the next ' + badEdge + ' times not at a cliff');
  if (steep < 0.08) fail(seed + ': hardly any steep hillside (' + (100 * steep).toFixed(0) + '%)');

  // ------------------------------------------------------------ the Terraces and the Vents
  // the way, a metre at a time, with its band and field; and the stretches of it on one bench in a field
  const rt = T.route(), way = [];
  for (let i = 0; i + 1 < rt.length; i++) {
    const [ax, az] = rt[i], [bx, bz] = rt[i + 1], L = Math.hypot(bx - ax, bz - az);
    for (let d = 0; d < L; d += 1) { const x = ax + ((bx - ax) * d) / L, z = az + ((bz - az) * d) / L, g = T.heightG(x, z); way.push({ x, z, n: Math.floor(g[4]), k: T._fk }); }
  }
  const benches = { pillars: 0, vents: 0 };
  for (let i = 0; i < way.length; i++) {
    let j = i; const c = { pillars: 0, vents: 0 };
    while (j + 1 < way.length && way[j + 1].n === way[i].n) { j++; if (way[j].k) c[way[j].k]++; }
    const i0 = i; i = j;
    const kind = c.pillars > (j - i0) * 0.3 ? 'pillars' : c.vents > (j - i0) * 0.3 ? 'vents' : null;
    if (!kind || j - i0 < 10) continue;
    benches[kind]++;
    const r = across(T, way.slice(i0, j + 1), kind === 'pillars');
    if (VERBOSE) console.log(' ', seed, kind, 'bench', way[i0].n, 'walking:', r.walk ? 'across' : 'stuck', kind === 'pillars' ? '| leaping: ' + (r.leap ? 'across' : 'stuck') : '');
    if (r.walk) fail(seed + ': a body walks across the ' + kind + ' of band ' + way[i0].n + ' without a leap');
    if (kind === 'pillars' && !r.leap) fail(seed + ': no leaping from pillar to pillar across band ' + way[i0].n);
  }
  if (!benches.pillars || !benches.vents) fail(seed + ': the way up crosses ' + benches.pillars + ' benches of pillars and ' + benches.vents + ' of the Vents');
  const W = T.wayOver(), X = T.crossingsIn(T.summit.x - 420, T.summit.z - 420, T.summit.x + 420, T.summit.z + 420);
  for (const P of W) {
    const d = Math.min(...X.map((C) => Math.hypot(C.x - P.x, C.z - P.z)));
    // (where a world's far walls are blank only near a crossing, W.dykeFarBlankNear, a fissure further than that from
    // every crossing is climbed out of on its far side, and needs none)
    if (!(d <= XNEAR) && !(T.W.dykeFarBlankNear && d > T.W.dykeFarBlankNear)) fail(seed + ': the way goes over a fissure at ' + P.x.toFixed(0) + ', ' + P.z.toFixed(0) + ' with no crossing within ' + d.toFixed(0) + ' m');
  }
  if (W.length < 2) fail(seed + ': the way goes over only ' + W.length + ' fissures');
  console.log('seed', seed, 'benches of pillars', benches.pillars, 'of the Vents', benches.vents, '| fissures the way goes over', W.length, '| crossings', X.length);

  // ------------------------------------------------------------ the land of the other stretches
  // On a grid over the island above the beach: each land covers a share of its stretch, is the same from the seed,
  // and stays out of the room it leaves at every riser.
  {
    // Where a world's fields go the whole way round their tiers (allRound), the tors, clints and slabs are
    // fissures and columns and no longer land of their own: only the shore's and the top's land is asked for.
    const WANT = T.W.allRound ? { skerries: 0.04, blocks: 0.1 } : { skerries: 0.04, tors: 0.04, clints: 0.08, slabs: 0.06, blocks: 0.1 }, seen = {}, close = {};
    let differ = 0;
    for (let x = -420; x <= 420; x += 3) for (let z = -420; z <= 420; z += 3) {
      const o = T.heightG(x, z);
      const kind = o[0] >= 3 && !T.fieldHere(x, z) && T.fellLand.kindAt(x, z, o);
      if (!kind) continue;
      const s = (seen[kind] = seen[kind] || { n: 0, laid: 0 }), moved = Math.abs(o[0] - T.fellLand.plain(x, z)[0]) > 0.01;
      s.n++;
      if (!moved) continue;
      s.laid++;
      if (s.laid % 97 === 1 && again.height(x, z) !== o[0]) differ++;
      if (Math.min(...T.fellLand.pastRisers(o)) < -0.3) close[kind] = (close[kind] || 0) + 1;
    }
    for (const k in WANT) if (!seen[k] || seen[k].laid / seen[k].n < WANT[k]) fail(seed + ': hardly any ' + k + ' (' + (seen[k] ? ((100 * seen[k].laid) / seen[k].n).toFixed(0) : 0) + '% of their stretch)');
    for (const k in close) fail(seed + ': the ' + k + ' come within the room left at a riser ' + close[k] + ' times');
    if (differ) fail(seed + ': the land of the stretches is not the same from the same seed');
    console.log('seed', seed, 'land', Object.entries(seen).map(([k, s]) => k + ' ' + ((100 * s.laid) / s.n).toFixed(0) + '%').join(', '));
  }

  // ------------------------------------------------------------ the courses along the rest of the way up
  const onWay = new Set(), byWay = new Set(), all = new Set();
  let len = 0;
  for (let i = 0; i + 1 < rt.length; i++) {
    const [ax, az] = rt[i], [bx, bz] = rt[i + 1], L = Math.hypot(bx - ax, bz - az);
    for (let d = 0; d <= L; d += 2) {
      const x = ax + ((bx - ax) * d) / L, z = az + ((bz - az) * d) / L;
      const o = T.heightG(x, z);
      if (!T.fieldAt(x, z, o[4]) && T.stretchAt(x, o[0], z) !== 'summit') len += Math.min(2, L - d);
      for (const C of Ru.inRect(x - 6, z - 6, x + 6, z + 6)) if (C.course) onWay.add(C);
      for (const C of Ru.inRect(x - 16, z - 16, x + 16, z + 16)) if (C.course) byWay.add(C);
      for (const C of Ru.inRect(x - 40, z - 40, x + 40, z + 40)) if (C.course) all.add(C);
    }
  }
  const kinds = {}, beside = {};
  for (const C of onWay) kinds[C.course.kind] = (kinds[C.course.kind] || 0) + 1;
  for (const C of byWay) beside[C.course.kind] = (beside[C.course.kind] || 0) + 1;
  const near = {};
  for (const C of all) near[C.course.kind] = (near[C.course.kind] || 0) + 1;
  console.log('seed', seed, 'summit', T.summit.y.toFixed(0), 'risers', risers, 'cliffs', cliffs, 'steep', (100 * steep).toFixed(0) + '%', 'way up outside the fields and the summit', len.toFixed(0), 'm: courses on it', onWay.size, JSON.stringify(kinds), '| within 16 m', byWay.size, JSON.stringify(beside), '| within 40 m', all.size, JSON.stringify(near));
  // (the way outside the fields is the shore and the steep ground of the Glass and the Crown, where fewer fit: those
  // within sixteen metres of it are counted)
  if ((byWay.size / len) * 100 < 1.5) fail(seed + ': too few courses beside the way up');
  // (two kinds at the least, since 20 Dec: the Fells' fields now ring the island, so less of the way lies outside them,
  // and the shore lays no course, the owner having objected to things that look built; the old Fells kept three)
  if (Object.keys(beside).length < 2) fail(seed + ': too few kinds of course beside the way up');
  // (and what else was built keeps out of them)
  for (const C of all) for (const O of Ru.inRect(C.box.x0, C.box.z0, C.box.x1, C.box.z1)) {
    if (O === C || O.kind === 'ledge' || (O.course && O !== C)) continue;
    const b = O.box, c = C.box;
    if (b.x0 < c.x1 && c.x0 < b.x1 && b.z0 < c.z1 && c.z0 < b.z1) { fail(seed + ': a ' + O.kind + ' stands in a ' + C.course.kind); break; }
  }
  // (and nothing is built: no halls, towers, bridges, scaffolds, shrines or ladders)
  for (const x of [...new Set(rt.flatMap(([x, z]) => Ru.inRect(x - 60, z - 60, x + 60, z + 60)))]) if (!x.course && /hall|tower|hut|colonnade|rampart|arch|stub|wall|span|bars|bridge|scaffold|facing|shaft|shrine|memorial|quarry|garden|ladder/.test(x.kind)) { fail(seed + ': a ' + x.kind + ' is built on the Fells'); break; }
  const cs = [...all];
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    const b = cs[i].box, c = cs[j].box;
    if (b.x0 < c.x1 && c.x0 < b.x1 && b.z0 < c.z1 && c.z0 < b.z1) fail(seed + ': two courses run into each other');
  }

  clock.land += Date.now() - t0; t0 = Date.now();
  // ------------------------------------------------------------ over the crossings nearest the way
  const offWay = (C) => Math.min(...W.map((P) => Math.hypot(C.x - P.x, C.z - P.z)));
  for (const C of [...X].sort((a, b) => offWay(a) - offWay(b)).slice(0, 2 * PER)) {
    R.update(C.x, C.z, Infinity, 24);
    const log = (what, ok, res) => { count('crossing ' + what, ok); if (VERBOSE || !ok) console.log(' ', seed, 'crossing at', C.x, C.z, what, ok ? 'ok' : 'FAILED', res ? names(res) : ''); };
    const wx = (q, p) => (C.ax ? p * C.sg : q * C.sa), wz = (q, p) => (C.ax ? q * C.sa : p * C.sg);
    const al = C.ax ? [0, C.sa] : [C.sa, 0], ac = C.ax ? [C.sg, 0] : [0, C.sg];
    const yawOf = (th) => Math.atan2(-(al[0] * Math.cos(th) + ac[0] * Math.sin(th)), -(al[1] * Math.cos(th) + ac[1] * Math.sin(th)));
    const G = (q, p) => R.groundAt(wx(q + 0.01, p + 0.01), wz(q + 0.01, p + 0.01));
    // a run up to the near side along the line p, a jump at its edge, and (with j1) another at j1, turning th toward
    // the second fin, until there is ground under the body past the far side
    const go = (p, j1, th) => {
      let qr = null;
      for (let q = C.qN - 4; q < C.qN + 5; q += 0.25) if (G(q - 0.25, p) - G(q + 0.25, p) > 3) { qr = q; break; }
      if (qr === null) return null;
      // (from five metres back, or from the bench's edge if that is nearer: at full speed all the same)
      let back = 0.5;
      while (back < 5 && G(qr - back - 0.5, p) > C.rim - 2.5) back += 0.5;
      const q0 = qr - back, pl = new PA.Player(R.world);
      pl.reset({ x: wx(q0, p), y: G(q0, p) + 0.05, z: wz(q0, p), yaw: yawOf(0) });
      pl.vel.x = al[0] * TU.runSpeed; pl.vel.z = al[1] * TU.runSpeed; pl.momentum = 1;
      let a0 = -1, a1 = -1, runs = 0, turned = false;
      const res = run(pl, 5, (t, wn, b) => {
        const q = (C.ax ? b.pos.z : b.pos.x) * C.sa;
        for (const e of b.events) if (e.type === 'wallrunStart') runs++;
        if (j1 !== null && q > j1 && runs < 2) turned = true;
        if (runs >= 2) turned = false;
        wn.yaw = yawOf(turned ? th : 0); wn.pitch = 0; wn.mz = 1; wn.mx = 0; wn.run = true; wn.jump = false;
        if (a0 < 0 && q > qr - 0.3) a0 = t;
        if (a0 >= 0 && t - a0 < 0.15) wn.jump = true;
        if (j1 !== null) { if (a1 < 0 && q > j1) a1 = t; if (a1 >= 0 && t - a1 < 0.12) wn.jump = true; }
        if ((b.onGround && q > C.qF + 0.5) || b.pos.y < C.rim - 3.5 || b.mode === 'dead') return 'stop';
      });
      const q = (C.ax ? pl.pos.z : pl.pos.x) * C.sa;
      return { over: q > C.qF && pl.pos.y > C.rim - 2.5, res };
    };
    // (a crossing of one wall, the Rift's first since the owner asked for a one-wall run before the two-wall crossing: a
    // run along the wall with a jump at the shelf's end gets over, and a jump alone away from the wall does not)
    if (C.single) {
      const r = go(C.pA + 0.45, null, 0); if (r) log('a run along the one wall', r.over, r.res);
      const j = go(C.pA + 2.9, null, 0); if (j) log('a jump alone', !j.over, j.res);
      continue;
    }
    for (const k of [0.5, 1, 1.8]) for (const th of [0.6, 0.85]) {
      const r = go(C.pA + 0.55, C.qN + 4 - k, th);
      if (r) log('a run along the first fin and a leap off it to the second', r.over, r.res);
    }
    for (const th of [0, 0.6]) { const r = go(C.pA + 0.55, null, th); if (r) log('a run along the first fin alone', !r.over, r.res); }
    for (const p of [C.pA + 1.75, C.pA + 2.9]) for (const th of [0, 0.6]) { const r = go(p, null, th); if (r) log('a jump alone', !r.over, r.res); }
  }
  // ------------------------------------------------------------ through the courses
  const byKind = {};
  for (const C of all) (byKind[C.course.kind] = byKind[C.course.kind] || []).push(C.course);
  for (const [kind, list] of Object.entries(byKind)) {
    list.sort((p, q) => Ru.offRoute(p.x, p.z) - Ru.offRoute(q.x, q.z));
    for (const C of list.slice(0, PER)) {
      const F = frame(C), B = Ru.inRect(C.x - 1, C.z - 1, C.x + 1, C.z + 1).find((q) => q.course === C).box;
      // (the ground under the whole of it, and a little round it)
      R.update((B.x0 + B.x1) / 2, (B.z0 + B.z1) / 2, Infinity, Math.hypot(B.x1 - B.x0, B.z1 - B.z0) / 2 + 3);
      const log = (what, ok, res) => { count(kind + ' ' + what, ok); if (VERBOSE || !ok) console.log(' ', seed, kind, 'at', C.x, C.z, what, ok ? 'ok' : 'FAILED', res ? names(res) : ''); };

      if (kind === 'channel') {
        const { w, rim } = C;
        for (const tw of C.walls) {
          const side = Math.sign(tw) || 1;
          const go = (t, press, alone) => {
            for (let a = -4.5; a <= -0.5; a += 0.5) for (const b of [-0.2, 0, 0.2]) if (Math.abs(R.groundAt(F.x(a, t + b), F.z(a, t + b)) - rim) > 0.01) return null;
            if (R.groundAt(F.x(w / 2, t), F.z(w / 2, t)) > rim - 2.5) return null;
            const pl = body(R, F, -4.5, t, rim, TU.runSpeed), at = press.map(() => -1);
            let caught = false;
            const res = run(pl, 4, (tt, wnt, p) => {
              const s = F.s(p.pos.x, p.pos.z);
              if (p.mode === 'mantle' || p.mode === 'hang') caught = true;
              wnt.yaw = F.yaw; wnt.pitch = 0; wnt.mz = 1; wnt.mx = 0; wnt.run = true; wnt.jump = false;
              press.forEach(([d, hold], i) => { if (at[i] < 0 && s > d) at[i] = tt; if (at[i] >= 0 && tt - at[i] < hold) wnt.jump = true; });
              if ((p.onGround && s > w) || p.pos.y < rim - 2.5 || p.mode === 'dead') return 'stop';
            });
            const over = F.s(pl.pos.x, pl.pos.z) > w && pl.pos.y > rim - 2;
            return { ok: over && !(alone && caught), res };
          };
          for (const off of [0.3, 0.55]) for (const [name, press] of [['edge', [[-0.3, 0.15]]], ['early', [[-2, 0.15]]], ['none', []]].slice(0, off < 0.5 ? 3 : 1)) {
            const r = go(tw - side * (0.25 + off), press);
            if (r) log('run along the wall (' + name + ')', r.ok, r.res);
          }
          const r = go(tw - side * (0.25 + 1.4), [[-0.3, 0.15]], true);
          if (r) log('a jump alone', !r.ok, r.res);
        }
      }

      if (kind === 'gallery') {
        const tops = C.pillars.map((q) => Math.floor((C.P0 + C.gp * ((q.s0 + q.s1) / 2)) / 0.25 + 1e-6) * 0.25);
        for (let k = 0; k + 1 < C.pillars.length; k++) {
          const p = C.pillars[k], q = C.pillars[k + 1], gap = q.s0 - p.s1, wall = C.walls.find((w) => w.s0 < p.s1 && w.s1 > q.s0);
          // along the middle of where the two overlap; or beside the wall
          let t = (Math.max(p.t0, q.t0) + Math.min(p.t1, q.t1)) / 2;
          if (wall) t = wall.t0 > t ? Math.min(p.t1, q.t1) - 0.3 : Math.max(p.t0, q.t0) + 0.3;
          const pl = body(R, F, p.s0 + 0.3, t, tops[k], TU.runSpeed * 0.8);
          const res = run(pl, 4, (tt, wnt, b) => {
            const s = F.s(b.pos.x, b.pos.z);
            wnt.yaw = F.yaw; wnt.pitch = 0; wnt.mz = 1; wnt.mx = 0; wnt.run = true; wnt.jump = s > p.s1 - 0.4 && s < p.s1 + 0.3;
            if ((b.onGround && s > q.s0 + 0.6) || b.pos.y < tops[k] - 2 || b.mode === 'dead') return 'stop';
          });
          const s = F.s(pl.pos.x, pl.pos.z), on = s > q.s0 && s < q.s1 + 0.5 && Math.abs(pl.pos.y - tops[k + 1]) < 0.3;
          log(wall ? 'pillar to pillar along a wall (' + gap + ' m)' : 'pillar to pillar (' + gap + ' m)', on, res);
        }
      }

      if (kind === 'terraces') {
        const steps = [{ s0: C.sRun + 0.5, s1: C.sPit, top: C.hb }, ...C.terraces, { s0: C.sF, s1: C.sF + 3, top: C.wt }];
        for (let k = 0; k + 1 < steps.length; k++) {
          const p = steps[k], q = steps[k + 1];
          const pl = body(R, F, Math.max(p.s0 + 0.3, p.s1 - 4), 0, p.top, TU.runSpeed * 0.8);
          const res = run(pl, 4, (tt, wnt, b) => {
            const s = F.s(b.pos.x, b.pos.z);
            wnt.yaw = F.yaw; wnt.pitch = 0; wnt.mz = 1; wnt.mx = 0; wnt.run = true; wnt.jump = s > p.s1 - 0.4 && s < p.s1 + 0.3;
            if ((b.onGround && s > q.s0 + 0.6) || b.pos.y < p.top - 1.5 || b.mode === 'dead') return 'stop';
          });
          const s = F.s(pl.pos.x, pl.pos.z), on = s > q.s0 && Math.abs(pl.pos.y - q.top) < 0.3;
          log(k + 1 < steps.length - 1 ? 'up a terrace (' + (q.top - p.top).toFixed(2) + ' m)' : 'onto the top', on, res);
        }
      }

      if (kind === 'hurdles') {
        const laneAt = (s) => C.lane[Math.max(0, Math.min(C.lane.length - 1, Math.floor(s / 0.5 + 1e-6)))];
        const pl = body(R, F, 0.5, 0, laneAt(0.5), TU.runSpeed * 0.8);
        let low = false;
        const res = run(pl, 16, (tt, wnt, b) => {
          const s = F.s(b.pos.x, b.pos.z);
          wnt.yaw = F.yaw; wnt.pitch = 0; wnt.mz = 1; wnt.mx = 0; wnt.run = true; wnt.jump = false; wnt.crouch = false;
          for (const it of C.row) {
            if (it.wall && s > it.s - 1.1 && s < it.s - 0.4) wnt.jump = true;
            if (!it.wall && s > it.s - 2.2 && s < it.s + it.d + 0.4) wnt.crouch = true;
          }
          if (b.pos.y < laneAt(s) - 1) low = true;
          if (s > C.end - 1 || b.mode === 'dead') return 'stop';
        });
        const s = F.s(pl.pos.x, pl.pos.z);
        log('down the lane', s > C.end - 1 && !low && pl.mode !== 'dead', res);
      }

      if (kind === 'culvert') {
        for (const h of C.holes) {
          const t = (h.t0 + h.t1) / 2;
          for (const crouch of [true, false]) {
            const pl = body(R, F, -1.5, t, h.y, 0);
            const res = run(pl, 8, (tt, wnt, b) => {
              wnt.yaw = F.yaw; wnt.pitch = 0; wnt.mz = 1; wnt.mx = 0; wnt.run = false; wnt.crouch = crouch; wnt.jump = false;
              if (F.s(b.pos.x, b.pos.z) > C.th + 1) return 'stop';
            });
            const through = F.s(pl.pos.x, pl.pos.z) > C.th + 1;
            log(crouch ? 'through a hole, crouching' : 'through a hole, standing', crouch ? through : !through, res);
          }
        }
      }

      // burrow: a crouching body gets in at the mouth (the whole of one, crawls and climbs, is driven by tools/survey/burrow_run.js)
      if (kind === 'burrow') {
        const pl = body(R, F, C.sF - 2.5, 0, C.hb, 0);
        const res = run(pl, 8, (tt, wnt, b) => {
          wnt.yaw = F.yaw; wnt.pitch = 0; wnt.mz = 1; wnt.mx = 0; wnt.run = false; wnt.jump = false; wnt.crouch = true;
          if (F.s(b.pos.x, b.pos.z) > C.sF + 0.8) return 'stop';
        });
        log('in at the mouth, crouching', F.s(pl.pos.x, pl.pos.z) > C.sF + 0.7 && Math.abs(pl.pos.y - C.hb) < 0.6, res);
      }

      if (kind === 'adit') {
        const pl = body(R, F, C.sF - 2.5, 0, C.hb, 0);
        const res = run(pl, 20, (tt, wnt, b) => {
          const s = F.s(b.pos.x, b.pos.z);
          wnt.yaw = F.yaw; wnt.pitch = 0; wnt.mz = 1; wnt.mx = 0; wnt.run = false; wnt.jump = false; wnt.crouch = s < C.sF + C.crawl + 0.4;
          if (s > C.out + 1 && b.onGround) return 'stop';
        });
        log('in at the door and up the stairs', F.s(pl.pos.x, pl.pos.z) > C.out && pl.pos.y > C.wt - 0.3, res);
      }

      if (kind === 'blocks') {
        // a jump at the foot of each block, both hands reaching, catches its lip (or kicks off its face up to it) and
        // pulls up onto it; and the last onto the top
        const steps = [{ top: C.hb }, ...C.blocks, { s0: C.sF, top: C.wt }];
        for (let k = 0; k + 1 < steps.length; k++) {
          const p = steps[k], q = steps[k + 1], rise = q.top - p.top;
          const pl = body(R, F, q.s0 - 1.6, 0, p.top, 0);
          let jt = -1;
          const res = run(pl, 5, (tt, wnt, b) => {
            const s = F.s(b.pos.x, b.pos.z);
            wnt.yaw = F.yaw; wnt.pitch = 0.5; wnt.mz = 1; wnt.mx = 0; wnt.run = false; wnt.jump = false; wnt.grab = [false, false];
            if (jt < 0 && s > q.s0 - 0.7) jt = tt;
            if (jt >= 0 && tt - jt < 0.15) wnt.jump = true;
            if (jt >= 0 && tt - jt > 0.12) wnt.grab = [true, true];
            if (b.onGround && b.pos.y > q.top - 0.1 && s > q.s0 + 0.3) return 'stop';
          });
          log((rise > 2.1 ? 'a kick' : 'a catch') + ' up a block (' + rise.toFixed(2) + ' m)', pl.pos.y > q.top - 0.1 && rise > TU.vaultTop, res);
        }
      }
    }
  }
  clock.runs += Date.now() - t0;
}

console.log('time: land and courses', (clock.land / 1000).toFixed(1), 's, the runs', (clock.runs / 1000).toFixed(1), 's');
console.log(Object.entries(tally).map(([k, v]) => k + ' ' + v.ok + '/' + v.tried).join(' | '));
for (const [k, v] of Object.entries(tally)) if (v.ok < v.tried) fail(k + ': ' + (v.tried - v.ok) + ' of ' + v.tried);
const kindsTried = new Set(Object.keys(tally).map((k) => k.split(' ')[0]));
// (three kinds, where it was five: the Fells' zones are now each built of one feature, so beside the way there are
// crossings, burrows and galleries and little else; hurdles and culverts are no longer near it on seed 1013)
if (kindsTried.size < 3) fail('only ' + [...kindsTried].join(', ') + ' were tried');
if (fails) process.exit(1);
