'use strict';
// The Fells: an island on the Mountain's footprint but lower and smoother, cut into the same bands and stretches, every band ending in a
// riser and every stretch in a cliff, with the benches between rolling (steeply here and there), and laid all over
// with courses (courses.js): places made of the land itself that walking and climbing alone will not get a body
// across or up. Checks the land (the same from a seed every time, a summit, a start to stand on, waymarks, a riser at
// the top of every band, a cliff at the top of every stretch that the way up climbs, and no other way from one
// stretch to the next; steep hills as well as gentle ones; nothing built) and that courses lie along the way up, one
// or more to each hundred metres of it, and several kinds of them beside it. Then drives a body through the courses
// near the way up:
//   channel: a run along the wall carries a body over the slot (jumping at the edge, early, or not at all), and a
//            jump alone, a body's length off the wall, does not;
//   gallery: each pillar is a jump from the one before (or, where they are too far apart, a run along the wall);
//   terraces: each terrace is a jump from the one before, and the top a jump from the last;
//   hurdles: a run down the lane, jumping each wall and sliding under each lintel, gets to the end;
//   culvert: each hole lets a crouching body through, and not a standing one;
//   adit: a body crawls in at the door and walks up the stairs inside onto the bench above;
//   blocks: each block is a catch (or a kick) above the last, too high to vault.
// usage: node test/t_fells.js [seeds]    VERBOSE=1 for every run
const path = require('path');
const { run } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'courses', 'terrain', 'terrain_c', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, TU = PA.TUNE;
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : [1013, 2026];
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

const clock = { land: 0, runs: 0 };
for (const seed of SEEDS) {
  let t0 = Date.now();
  const R = new PA.Region(seed, 'fells'), T = R.T, Ru = T.ruins;
  // ------------------------------------------------------------ the land
  const again = new PA.TerrainC(seed);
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
    const h = T.height(x, z), place = T.placeAt(x, h, z), tier = TIER[place];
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

  // ------------------------------------------------------------ the courses along the way up
  const rt = T.route(), onWay = new Set(), byWay = new Set(), all = new Set();
  let len = 0;
  for (let i = 0; i + 1 < rt.length; i++) {
    const [ax, az] = rt[i], [bx, bz] = rt[i + 1], L = Math.hypot(bx - ax, bz - az);
    len += L;
    for (let d = 0; d <= L; d += 2) {
      const x = ax + ((bx - ax) * d) / L, z = az + ((bz - az) * d) / L;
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
  console.log('seed', seed, 'summit', T.summit.y.toFixed(0), 'risers', risers, 'cliffs', cliffs, 'steep', (100 * steep).toFixed(0) + '%', 'way up', len.toFixed(0), 'm: courses on it', onWay.size, JSON.stringify(kinds), '| within 16 m', byWay.size, JSON.stringify(beside), '| within 40 m', all.size, JSON.stringify(near));
  if ((onWay.size / len) * 100 < 1) fail(seed + ': too few courses on the way up');
  if (Object.keys(beside).length < 3) fail(seed + ': too few kinds of course beside the way up');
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
  // ------------------------------------------------------------ through them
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
if (kindsTried.size < 5) fail('only ' + [...kindsTried].join(', ') + ' were tried');
if (fails) process.exit(1);
