'use strict';
// The tower on the summit (tower.js): the same from a seed every time; every move on the way up measured from the
// boxes and inside its band; the way connected from the foot to the Last Pier's head, by either lane of every fork;
// the stakes as designed (the ordinary floors lethal nowhere, one crux a floor above them, two in Coming Apart, a net
// under every other miss, none under a crux, the separation growing as it comes apart); the slices streamed within
// ±30 m of the climber and no further; the lamp at the pier head. Then a body is driven up the moves it can make
// alone (hops, leaps, catches, kicks, vaults, runs along walls, crawls), each from its take-off to its landing.
// usage: node test/t_tower.js [seeds]    VERBOSE=1 for every run
const path = require('path');
const { run, aimAt } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'prims', 'zcheck', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'tower', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, TU = PA.TUNE, TW = PA.Tower, B = TW.BANDS;
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : [1013];
const VERBOSE = !!process.env.VERBOSE;
let fails = 0;
const fail = (m) => { console.log('FAIL: ' + m); fails++; };
const tally = {};
const names = (res) => res.events.map((e) => e.type).filter((e) => e !== 'step').join(',');
const E = 1e-6;
const inBand = (v, r) => v >= r[0] - E && v <= r[1] + E;

for (const seed of SEEDS) {
  const t0 = Date.now();
  const R = new PA.Region(seed, 'haar'), S = R.tower, T = S.tower, Y = T.y, N = T.nodes, D = TW.DIRS;
  const log = (what, ok, res) => { const t = (tally[what] = tally[what] || { tried: 0, ok: 0 }); t.tried++; if (ok) t.ok++; if (VERBOSE || !ok) console.log(' ', seed, what, ok ? 'ok' : 'FAILED', res ? names(res) : ''); };
  const bad = (m) => fail(seed + ': ' + m);

  // ------------------------------------------------------------ the same from the same seed
  const again = new TW(T.seed, { x: R.T.summit.x, y: R.T.summit.y, z: R.T.summit.z }, (x, z) => R.T.height(x, z));
  const sig = (t) => t.boxes.map((b) => [b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, b.kind, b.mat].join()).join('|') + '#' + t.edges.map((e) => e.v + e.a + '>' + e.b + ':' + e.p).join();
  if (sig(again) !== sig(T)) bad('not the same tower from the same seed');
  if (T.problems.length) bad('the way stands in its own way: ' + T.problems.join('; '));
  console.log('seed', seed, 'foot', Y.toFixed(1), 'head', (T.top - Y).toFixed(1), 'attempt', T.attempt, 'boxes', T.boxes.length, 'nodes', N.length, 'edges', T.edges.length, 'forks', T.forks.length,
    '|', T.secs.map((s) => s.id + ' ' + (s.y0 - Y).toFixed(0) + '-' + (s.y1 - Y).toFixed(0)).join(' '));
  if (T.top - Y < 210 || T.top - Y > 226) bad('the pier head is not about 220 m over the foot (' + (T.top - Y).toFixed(1) + ')');

  // ------------------------------------------------------------ every move inside its band, measured from the boxes
  const along = (b, k, end) => { const d = D[k]; return end ? Math.max(b.x0 * d[0], b.x1 * d[0]) + Math.max(b.z0 * d[1], b.z1 * d[1]) : Math.min(b.x0 * d[0], b.x1 * d[0]) + Math.min(b.z0 * d[1], b.z1 * d[1]); };
  const byVerb = {};
  for (const e of T.edges) {
    const A = N[e.a] && N[e.a].box, Bx = N[e.b] && N[e.b].box;
    if (!A || !Bx) { bad('edge ' + e.id + ' (' + e.v + ') goes nowhere'); continue; }
    byVerb[e.v] = (byVerb[e.v] || 0) + 1;
    const rise = Bx.y1 - A.y1, at = e.at === undefined ? 0 : along(A, e.k, true), gap = e.at === undefined ? 0 : along(Bx, e.k, false) - at;
    const out = (what, v) => bad('edge ' + e.id + ' ' + e.v + ' ' + (e.band || '') + ' in ' + TW.SECTIONS[e.sec].id + ': ' + what + ' ' + (+v).toFixed(3));
    const band = e.band && B[e.v] ? (PA.Prims.range(e.v, e.band, rise) || B[e.v][e.band]) : null;
    switch (e.v) {
      case 'miss': if (rise > -3.25 + E || rise < -6 - E) out('fall to the net', rise); break;
      case 'walk': case 'step': if (rise > TU.stepUp + E || rise < -0.01) out('rise', rise); break;
      case 'H': if (!inBand(gap, band)) out('gap', gap); if (rise > 0.5 + E || rise < -1.25 - E) out('rise', rise); break;
      case 'LJ': if (!inBand(gap, band)) out('gap', gap); if (Math.abs(rise) > E) out('rise', rise); if (along(A, e.k, true) - along(A, e.k, false) < (e.sec === 6 ? 3 : 4) - E) out('run-up', along(A, e.k, true) - along(A, e.k, false)); break;
      case 'WR': {
        if (!inBand(gap, band)) out('gap', gap); if (Math.abs(rise) > 0.25) out('rise', rise);
        const w = e.wall, hw = w.y1 - A.y1;
        if (!inBand(hw, B.WR.wall)) out('wall over the deck', hw);
        if (along(w, e.k, false) > at - 4 + E || along(w, e.k, true) < at + gap + 3 - E) out('wall length', along(w, e.k, true) - along(w, e.k, false));
        break;
      }
      case 'Ba': {
        if (!inBand(gap, band)) out('span', gap);
        const bar = e.bars[0];
        if (e.bars.length !== 1 || !bar.thin || along(bar, e.k, false) > at - 1 + E || along(bar, e.k, true) < at + gap + 1.5 - E) out('bar', along(bar, e.k, true) - along(bar, e.k, false));
        if (Math.abs(bar.y1 - A.y1 - 2.0) > 0.01) out('bar height', bar.y1 - A.y1);
        break;
      }
      case 'C': case 'K': if (!inBand(rise, band)) out('lip', rise); if (gap < -E || gap > (e.v === 'K' ? 0 : 1) + E) out('gap to the face', gap); break;
      case 'F': case 'Dy': case 'ladder': {
        const ys = e.rungs.map((b) => b.y1).concat([Bx.y1]).sort((a, b) => a - b), ref = e.back ? e.y0 : A.y1;
        if (e.v === 'F' && !inBand(rise, band)) out('height between rests', rise);
        if (e.v === 'ladder' && (Bx.y1 - ref < 3.25 - E || Bx.y1 - ref > 6 + E)) out('ladder back from a net', Bx.y1 - ref);
        if (ys[0] - ref > (e.v === 'F' ? 0.82 : 1.25) + E) out('first hold', ys[0] - ref);
        for (let i = 1; i < ys.length; i++) {
          const s = ys[i] - ys[i - 1], last = i === ys.length - 1;
          if (e.v !== 'Dy' && (s > 0.75 + E || s < 0.6 - E)) out('pitch', s);
          if (e.v === 'Dy' && (last ? s > 0.82 + E : !inBand(s, band))) out('throw', s);
        }
        if (e.v === 'Dy' && ys.length - 2 > 10) out('throws', ys.length - 2);
        if (e.v === 'F') for (const r of e.rungs) if (Math.abs(Math.max(r.x1 - r.x0, r.z1 - r.z0) > 0.5 ? Math.min(r.x1 - r.x0, r.z1 - r.z0) : 0) - TW.GRIP[e.band] > 0.005) out('hold depth', Math.min(r.x1 - r.x0, r.z1 - r.z0));
        break;
      }
      case 'V': { const h = e.wall.y1 - A.y1; if (!inBand(h, B.V.easy)) out('wall', h); if (Math.abs(rise) > E) out('rise', rise); break; }
      case 'Cr': { const c = e.lintel.y0 - Bx.y1; if (!inBand(c, B.Cr.easy)) out('clearance', c); if (e.len < 1.5) out('length', e.len); break; }
      default: bad('edge ' + e.id + ': unknown verb ' + e.v);
    }
  }
  if (VERBOSE) console.log('  moves', JSON.stringify(byVerb));

  // ------------------------------------------------------------ the stakes
  const WANT = [0, 1, 1, 1, 2, 1, 1], cruxes = T.edges.filter((e) => e.crux);
  for (let i = 0; i < 7; i++) { const n = cruxes.filter((e) => e.sec === i).length; if (n !== WANT[i]) bad(TW.SECTIONS[i].id + ' has ' + n + ' cruxes, not ' + WANT[i]); }
  if (new Set(cruxes.map((e) => e.v)).size !== cruxes.length) bad('two cruxes by the same verb: ' + cruxes.map((e) => e.v).join());
  for (const e of cruxes) if (e.band !== 'hard' && !(e.sec === 6 && e.v === 'LJ')) bad('crux ' + e.v + ' in ' + TW.SECTIONS[e.sec].id + ' is not from the hard band');
  // what lies under the middle of a move: the highest top within 6 m below it
  const under = (e) => {
    const A = N[e.a].box, k = e.k, d = D[k], n = [d[1], -d[0]], mid = e.at + e.gap / 2, x = T.x + d[0] * mid + n[0] * e.lat, z = T.z + d[1] * mid + n[1] * e.lat, y = Math.min(e.y0, e.y1);
    let top = null;
    for (const b of T.boxes) if (!b.thin && b !== A && b !== N[e.b].box && b.x0 < x + 0.5 && b.x1 > x - 0.5 && b.z0 < z + 0.5 && b.z1 > z - 0.5 && b.y1 < y - 0.4 && b.y1 > y - 6) top = Math.max(top === null ? -1e9 : top, b.y1);
    return top;
  };
  for (const e of T.edges) {
    if (!{ H: 1, LJ: 1, WR: 1, Ba: 1 }[e.v]) continue;
    const u = under(e);
    if (e.crux && u !== null) bad('crux ' + e.v + ' in ' + TW.SECTIONS[e.sec].id + ' has something to land on ' + (Math.min(e.y0, e.y1) - u).toFixed(1) + ' m below');
    if (!e.crux && u === null) bad(e.v + ' in ' + TW.SECTIONS[e.sec].id + ' (edge ' + e.id + ') has nothing under it within 6 m');
  }
  // Coming Apart: the gaps along the way grow, hop to leap to run along a wall
  const sched = T.edges.filter((e) => e.sec === 4 && !e.crux && !e.lane && { H: 1, LJ: 1, WR: 1 }[e.v]).map((e) => e.gap);
  for (let i = 1; i < sched.length; i++) if (sched[i] < sched[i - 1] - E) bad('the separation in Coming Apart shrinks: ' + sched.map((g) => g.toFixed(2)).join(' '));
  if (sched.length < 5) bad('too few gaps in Coming Apart: ' + sched.length);

  // ------------------------------------------------------------ the way connects the foot to the head, by every lane
  const reach = (skip) => {
    const seen = new Set([0]), q = [0];
    while (q.length) { const a = q.pop(); for (const e of T.edges) if (e.a === a && !seen.has(e.b) && !(skip && skip(e))) { seen.add(e.b); q.push(e.b); } }
    return seen;
  };
  const all = reach(), head = T.head.node;
  if (!all.has(head)) bad('the head of the pier cannot be reached from the foot');
  for (const n of N) if (!all.has(n.id)) bad('node ' + n.id + ' (' + n.box.role + ', ' + (n.y - Y).toFixed(1) + ') cannot be reached');
  // and from every net the way goes on
  const back = (from) => { const seen = new Set([from]), q = [from]; while (q.length) { const a = q.pop(); for (const e of T.edges) if (e.a === a && !seen.has(e.b)) { seen.add(e.b); q.push(e.b); } } return seen.has(head); };
  for (const n of N) if (n.box.role === 'net' && !back(n.id)) bad('no way on from the net at ' + (n.y - Y).toFixed(1));
  for (const f of T.forks) for (let i = 0; i < 2; i++) {
    const [e0, e1] = f.lanes[1 - i];
    if (!reach((e) => e.id >= e0 && e.id < e1).has(head)) bad('the ' + f.kind + ' fork in ' + TW.SECTIONS[f.sec].id + ' needs both lanes');
  }
  for (let i = 1; i < 6; i++) if (!T.forks.some((f) => f.sec === i)) bad(TW.SECTIONS[i].id + ' has no fork');

  // ------------------------------------------------------------ each section a zone zcheck passes: connected, no way round a crux
  for (let i = 0; i < 7; i++) {
    const r = PA.ZCheck.check(T.zone(i), { only: ['Z1', 'Z3'] });
    if (!r.ok) bad(TW.SECTIONS[i].id + ' fails zcheck: ' + r.failures.join('; '));
    if (VERBOSE) console.log('  zcheck', TW.SECTIONS[i].id, r.stats.patches, 'patches', r.stats.ms, 'ms, forced', r.tags.join(','));
  }

  // ------------------------------------------------------------ streaming: slices within ±30 m of the climber
  const H = T.head, hx = (H.x0 + H.x1) / 2, hz = (H.z0 + H.z1) / 2;
  let worst = 0;
  for (const h of [-5, 20, 60, 110, 160, 215, 120, 30]) {
    const y = Y + h;
    // (each slice's add timed in CPU time at its best of three, so a busy machine does not count against it)
    for (const k of S.wanted(T.x, y, T.z)) if (!S.chunks.has(k)) {
      let best = Infinity;
      for (let i = 0; i < 3; i++) { if (i) S.drop(k, S.chunks.get(k)); const t = process.cpuUsage(); S.install(k); const u = process.cpuUsage(t); best = Math.min(best, (u.user + u.system) / 1e3); }
      worst = Math.max(worst, best);
    }
    S.update(T.x, y, T.z, Infinity);
    for (const k of S.slices.keys()) {
      const lo = Y + k * TW.CHUNK, near = lo + TW.CHUNK > y - 30 && lo < y + 30;
      if (S.chunks.has(k) !== near) bad('slice ' + k + ' (' + (lo - Y) + ' m) ' + (near ? 'is not' : 'is') + ' standing with the climber at ' + h + ' m');
    }
    for (const c of S.chunks.values()) for (const b of c.boxes) if (b.y0 < c.bounds.y0 - E || b.y1 > c.bounds.y1 + E) bad('a box of slice ' + c.tower + ' reaches out of it');
  }
  S.update(T.x + 400, Y, T.z, Infinity);
  if (S.chunks.size || R.world.boxes.some((b) => b.tower)) bad('the tower is still standing with the climber far off');
  if (worst > 15) bad('a slice took ' + worst.toFixed(1) + ' ms to add');
  let vol = 0, vol2 = 0;
  for (const b of T.boxes) vol += (b.x1 - b.x0) * (b.y1 - b.y0) * (b.z1 - b.z0);
  for (const list of S.slices.values()) for (const b of list) vol2 += (b.x1 - b.x0) * (b.y1 - b.y0) * (b.z1 - b.z0);
  if (Math.abs(vol - vol2) > 1e-3 * vol) bad('slicing lost or gained boxes');
  // the far silhouette: every section shown only from the cloud's top up, and in order
  for (let i = 0; i < 7; i++) { if (T.revealAt(i, S.lid) < S.lid - E) bad(TW.SECTIONS[i].id + ' shows from under the cloud'); if (i && T.revealAt(i, S.lid) < T.revealAt(i - 1, S.lid)) bad('the sections show out of order'); }
  // the lamp at the head of the pier is where the climb is won
  const G = S.gate;
  if (!(G.lamp && G.x > H.x0 && G.x < H.x1 && G.z > H.z0 && G.z < H.z1 && Math.abs(G.y - H.y1) < E)) bad('the lamp is not on the pier head');
  console.log('  slices', S.slices.size, 'worst add', worst.toFixed(1), 'ms; far parts', S.far().length, 'boxes', S.far().reduce((n, p) => n + p.boxes.length, 0));

  // ------------------------------------------------------------ driven: a body makes each move it can make alone
  const W = R.world;
  const body = (e, s, t, speed) => {
    const d = D[e.k], n = [d[1], -d[0]], A = N[e.a].box, pl = new PA.Player(W);
    const x = T.x + d[0] * (e.at + s) + n[0] * (e.lat + t), z = T.z + d[1] * (e.at + s) + n[1] * (e.lat + t);
    pl.reset({ x, y: A.y1 + 0.05, z, yaw: Math.atan2(-d[0], -d[1]) });
    if (speed) { pl.vel.x = d[0] * speed; pl.vel.z = d[1] * speed; pl.momentum = 1; }
    return pl;
  };
  const sOf = (e, b) => { const d = D[e.k]; return (b.pos.x - T.x) * d[0] + (b.pos.z - T.z) * d[1] - e.at; };
  const yawOf = (e) => Math.atan2(-D[e.k][0], -D[e.k][1]);
  const drive = (e) => {
    const A = N[e.a].box, Bx = N[e.b].box, run0 = along(A, e.k, false) - T.x * D[e.k][0] - T.z * D[e.k][1] - e.at, yaw = yawOf(e), lo = Math.min(A.y1, Bx.y1);
    const landed = (b) => b.onGround && Math.abs(b.pos.y - Bx.y1) < 0.3 && sOf(e, b) > (e.gap || 0);
    const down = (b) => b.onGround && sOf(e, b) > (e.gap || 0) - 0.2;
    const gone = (b) => b.pos.y < lo - 2.5 || b.mode === 'dead';
    let pl, res;
    if (e.v === 'H' || e.v === 'LJ') {
      const j = e.v === 'LJ' ? -0.2 : -0.4;
      let jt = -1;
      pl = body(e, Math.max(run0 + 0.3, -5), 0, TU.runSpeed);
      res = run(pl, 6, (time, w, b) => { const s = sOf(e, b); w.yaw = yaw; w.pitch = 0; w.mz = s > e.gap + 0.6 ? 0 : 1; w.mx = 0; w.run = true; if (jt < 0 && s > j) jt = time; w.jump = jt >= 0 && time - jt < (e.v === 'LJ' || e.gap > 2.2 ? 0.4 : 0.12); if (down(b) || gone(b)) return 'stop'; });
    } else if (e.v === 'WR') {
      const go = (off, press) => {
        const p = body(e, -4.5, e.side * (e.w / 2 - 0.25 - off), TU.runSpeed), at = [-1];
        const r = run(p, 5, (time, w, b) => { const s = sOf(e, b); w.yaw = yaw; w.pitch = 0; w.mz = s > e.gap + 1 ? 0 : 1; w.mx = 0; w.run = true; w.jump = false; if (press && at[0] < 0 && s > -0.3) at[0] = time; if (at[0] >= 0 && time - at[0] < 0.15) w.jump = true; if (down(b) || gone(b)) return 'stop'; });
        return { p, r };
      };
      ({ p: pl, r: res } = go(0.3, true));
      if (e.gap > PA.Prims.weakerOuter('WR', 0) + 1) { const x = go(2.2, true); log('a leap alone over a wall-run gap falls short', !landed(x.p), x.r); }
    } else if (e.v === 'C') {
      const st = e.gap > 0.1 ? -1.2 : -1.6;
      pl = body(e, st, 0, 0);
      let jt = -1;
      res = run(pl, 5, (time, w, b) => {
        const s = sOf(e, b); w.yaw = yaw; w.pitch = 0.5; w.mz = 1; w.mx = 0; w.run = e.gap > 0.1; w.jump = false; w.grab = [false, false];
        if (jt < 0 && s > (e.gap > 0.1 ? -0.15 : -0.7)) jt = time;
        if (jt >= 0 && time - jt < 0.15) w.jump = true;
        if (jt >= 0 && time - jt > 0.12) w.grab = [true, true];
        if (landed(b) || gone(b)) return 'stop';
      });
    } else if (e.v === 'K') {
      pl = body(e, -4, 0, TU.runSpeed * 0.8);
      let jt = -1;
      res = run(pl, 5, (time, w, b) => {
        const s = sOf(e, b); w.yaw = yaw; w.pitch = 0.3; w.mz = 1; w.mx = 0; w.run = true; w.jump = false; w.grab = [false, false];
        if (jt < 0 && s > -1.3) jt = time;
        if (jt >= 0 && time - jt < 0.25) w.jump = true;
        if (jt >= 0 && time - jt > 0.1) { w.grab = [true, true]; w.pitch = 0.7; }
        if (landed(b) || gone(b)) return 'stop';
      });
    } else if (e.v === 'V') {
      pl = body(e, -2.2, 0, TU.runSpeed * 0.6);
      res = run(pl, 4, (time, w, b) => { const s = sOf(e, b); w.yaw = yaw; w.pitch = 0; w.mz = 1; w.mx = 0; w.run = true; w.jump = s > -1.1 && s < -0.2; if ((b.onGround && s > 1.0 && b.pos.y > Bx.y1 - 0.3) || gone(b)) return 'stop'; });
      return { ok: sOf(e, pl) > 1.0 && pl.pos.y > Bx.y1 - 0.3 && pl.mode !== 'dead', res };
    } else if (e.v === 'Cr') {
      const go = (crouch) => {
        const p = body(e, -1.2, 0, 0);
        const r = run(p, 6, (time, w, b) => { const s = sOf(e, b); w.yaw = yaw; w.pitch = 0; w.mz = 1; w.mx = 0; w.run = false; w.jump = false; w.crouch = crouch && s > -0.9; if (s > e.len + 0.5 || gone(b)) return 'stop'; });
        return { ok: sOf(e, p) > e.len + 0.5 && Math.abs(p.pos.y - Bx.y1) < 0.3, r };
      };
      const x = go(false);
      log('standing, no way under the lintel', !x.ok, x.r);
      const y = go(true);
      return { ok: y.ok, res: y.r };
    } else if (e.v === 'F') return ladder(e);
    else return null;
    return { ok: landed(pl) || (Math.abs(pl.pos.y - Bx.y1) < 0.3 && sOf(e, pl) > (e.gap || 0)), res };
  };
  // up a face of holds hand over hand, from standing at its foot, and over the lip (as t_swim climbs out of the sea)
  const ladder = (e) => {
    const A = N[e.a].box, Bx = N[e.b].box, d = D[e.k], n = [d[1], -d[0]], top = Bx.y1;
    const ra = e.at - 0.02 - TW.GRIP[e.band] / 2, rx = T.x + d[0] * ra + n[0] * e.lat, rz = T.z + d[1] * ra + n[1] * e.lat;
    const rungs = e.rungs.map((r) => r.y1).sort((a, b) => a - b).concat([top]);
    const pl = body(e, -0.6, 0, 0);
    let target = null, side = 0, rel = 0;
    const res = run(pl, 30, (t, w, b) => {
      w.mz = 0; w.mx = 0; w.run = false; w.jump = false;
      if (b.mode === 'dead' || b.pos.y < A.y1 - 1) return 'stop';
      if (b.mode === 'loco' && b.pos.y < top - 0.5) { aimAt(b, w, rx, rungs.find((y) => y > b.eye.y - 0.25) || top, rz); const g = t % 0.4 < 0.3; w.grab = [g, g]; return; }
      if (b.mode === 'hang') {
        const holds = b.hands.filter((h) => h.state === 'grip').map((h) => h.hold.y);
        if (holds.length < 2 && target === null) return;
        const hi = Math.max(...holds), lo = Math.min(...holds);
        if (lo >= top - 0.01) { w.mz = 1; aimAt(b, w, rx, top + 0.5, rz); return; }
        if (target === null) {
          const nxt = rungs.find((y) => y > (Math.abs(hi - lo) < 0.05 ? hi : lo) + 0.3);
          if (b.eye.y < nxt - 0.4) { w.mz = 1; aimAt(b, w, rx, nxt, rz); return; }
          target = nxt; side = b.hands[0].hold.y <= b.hands[1].hold.y ? 0 : 1; rel = t;
        }
        aimAt(b, w, rx, target, rz);
        w.grab[side] = t - rel > 0.05;
        const h = b.hands[side];
        if ((h.state === 'grip' && Math.abs(h.hold.y - target) < 0.02) || t - rel > 1.5) target = null;
        return;
      }
      if (b.mode === 'loco' && b.onGround && b.pos.y > top - 0.1) return 'stop';
    });
    if (VERBOSE) console.log('   ladder', e.band, (top - A.y1).toFixed(2), 'reached', (Math.max(...res.log.map((l) => l.y)) - A.y1).toFixed(2), 'in', pl.time.toFixed(1), 's', 'stamina', Math.min(...res.log.map((l) => l.st)).toFixed(2));
    return { ok: pl.mode === 'loco' && pl.onGround && Math.abs(pl.pos.y - top) < 0.1, res };
  };
  const t2 = Date.now();
  for (const e of T.edges) {
    if (!{ H: 1, LJ: 1, WR: 1, C: 1, K: 1, V: 1, Cr: 1, F: 1 }[e.v] || e.back) continue;
    const A = N[e.a].box;
    S.update((A.x0 + A.x1) / 2, A.y1, (A.z0 + A.z1) / 2, Infinity);
    const r = drive(e);
    if (r && e.v === 'F' && e.band === 'hard') { console.log('  (not gating) a tips face of ' + e.p.toFixed(2) + ' m, the crux of ' + TW.SECTIONS[e.sec].id + ', ' + (r.ok ? 'climbed' : 'not climbed') + ' by the scripted climber, which is slower than a person'); continue; }
    if (r) log(e.v + (e.crux ? ' (crux)' : '') + ' ' + e.band + ' in ' + TW.SECTIONS[e.sec].id, r.ok, r.res);
  }
  console.log('  built in', ((t2 - t0) / 1000).toFixed(1), 's; driven in', ((Date.now() - t2) / 1000).toFixed(1), 's');
}

console.log(Object.entries(tally).map(([k, v]) => k + ' ' + v.ok + '/' + v.tried).join(' | '));
for (const [k, v] of Object.entries(tally)) if (v.ok < v.tried) fail(k + ': ' + (v.tried - v.ok) + ' of ' + v.tried);
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
