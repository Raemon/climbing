'use strict';
// Pulling over the top. On the mountain as it grew: find edges whose top a real body could get its feet onto (worked
// out from the boxes alone), hang from each, hold W, and count how often the body goes up onto the top. Then, on a
// plain wall, edges with no top to speak of: W climbs on up the face instead. The mountain is the saved tiles of seed
// 977 (test/fixtures); more seeds grow the island as it is now.
const path = require('path');
const { PA, run } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const T = PA.TUNE;
const fixtures = require('./fixtures/make');
const N = +process.argv[2] || 1, PER = 40, VERBOSE = !!process.env.VERBOSE;
let fails = 0;
const fail = (...a) => { fails++; console.log('  FAIL', ...a); };

const solidAt = (bs, x, y, z) => bs.some((b) => !b.thin && x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 && z > b.z0 && z < b.z1);
const clear = (bs, x0, y0, z0, x1, y1, z1) => !bs.some((b) => !b.thin && b.x1 > x0 && b.x0 < x1 && b.y1 > y0 && b.y0 < y1 && b.z1 > z0 && b.z0 < z1);

// Is there a top behind (or a little above) this point of the edge that feet could go on? Some place for a crouched
// body, at most 0.3 m above the edge and 0.36 m to either side, with under it a patch of rock at least 0.2 m deep and
// 0.2 m across within a few cm of one height, and nothing between it and the edge.
function footRoom(W, L, t) {
  const nx = L.nx, nz = L.nz, tx = -nz, tz = nx, ex = L.alongZ ? L.e : t, ez = L.alongZ ? t : L.e;
  const bs = W.query(Math.min(ex, ex - nx) - 1.2, L.y - 0.4, Math.min(ez, ez - nz) - 1.2, Math.max(ex, ex - nx) + 1.2, L.y + 1.6, Math.max(ez, ez - nz) + 1.2, []).slice();
  const hw = T.halfW - 0.01;
  const tops = [L.y];
  for (const b of bs) if (!b.thin && b.y1 > L.y + 0.01 && b.y1 <= L.y + 0.3) tops.push(b.y1);
  for (const y of tops) for (let d = -0.05; d <= 0.75; d += 0.05) for (let u = -0.36; u <= 0.361; u += 0.06) {
    const x = ex - nx * d + tx * u, z = ez - nz * d + tz * u;
    if (!clear(bs, x - hw, y + 0.03, z - hw, x + hw, y + T.crouchH, z + hw)) continue;
    // a 0.2 x 0.2 patch of top within the footprint
    let ok = false;
    for (let a = -0.07; a <= 0.071 && !ok; a += 0.07) for (let c = -0.07; c <= 0.071 && !ok; c += 0.07) {
      let all = true;
      for (let i = -1; i <= 1 && all; i++) for (let j = -1; j <= 1 && all; j++) {
        const px = x - nx * (a + i * 0.1) + tx * (c + j * 0.1), pz = z - nz * (a + i * 0.1) + tz * (c + j * 0.1);
        if (!solidAt(bs, px, y - 0.02, pz) || solidAt(bs, px, y + 0.03, pz)) all = false;
      }
      ok = all;
    }
    if (!ok) continue;
    // nothing between: the body could pass over the edge to it at that height
    const fx = ex + nx * 0.05, fz = ez + nz * 0.05;
    if (!clear(bs, Math.min(fx, x) - 0.2, Math.max(y, L.y) + 0.06, Math.min(fz, z) - 0.2, Math.max(fx, x) + 0.2, Math.max(y, L.y) + 0.7, Math.max(fz, z) + 0.2)) continue;
    return { x, y, z };
  }
  return null;
}

// hang a body from the edge at t with both hands, settle, then hold W. What happens?
function tryEdge(W, L, t, opts) {
  opts = opts || {};
  const pl = new PA.Player(W);
  pl.gripMode = 'toggle';
  const ex = L.alongZ ? L.e : t, ez = L.alongZ ? t : L.e, yaw = Math.atan2(L.nx, L.nz);
  const bx = ex + L.nx * T.standoff, bz = ez + L.nz * T.standoff, by = L.y - 0.1 - T.hangEye;
  if (!pl.fits(bx, by, bz, T.hangH)) return null;
  pl.reset({ x: bx, y: by, z: bz, yaw });
  pl.eye.x = bx; pl.eye.y = by + T.hangEye; pl.eye.z = bz;
  pl.mode = 'loco'; pl.enterHang();
  const tx = -L.nz, tz = L.nx; // (the body's left along the edge, facing it)
  for (const h of pl.hands) {
    const a = clamp(t - h.side * T.shoulderW * (L.alongZ ? tz : tx), L.lo + 0.02, L.hi - 0.02);
    h.hold = pl.makeHold(L, a); h.state = 'grip'; h.gripT = 0; h.armed = false;
  }
  pl.hn.x = L.nx; pl.hn.z = L.nz;
  run(pl, 0.3, (tt, w) => { w.yaw = yaw; w.pitch = 0.3; w.mz = 0; });
  if (pl.mode !== 'hang') return null;
  const y0 = pl.pos.y;
  let mantled = false, inWall = false, top = -1e9, headIn = false;
  // (long enough to come up onto the elbows first, where the top is deep enough for them)
  const r = run(pl, opts.time || 4.5, (tt, w, p) => {
    w.yaw = yaw; w.pitch = opts.pitch === undefined ? 0.3 : opts.pitch; w.mz = 1;
    if (p.mode === 'mantle') {
      mantled = true;
      // (on the way, the head keeps out of the rock)
      const e = p.eye, r = 0.08;
      if (W.blocked(e.x - r, e.y - r, e.z - r, e.x + r, e.y + r, e.z + r)) headIn = true;
    }
    if (mantled && p.mode === 'loco') return 'stop';
  });
  for (const e of r.events) if (e.type === 'mantle') mantled = true;
  let where = '';
  if (mantled) {
    top = pl.pos.y; inWall = !pl.fits(pl.pos.x, pl.pos.y, pl.pos.z, pl.height - 0.01);
    if (inWall) {
      const w = T.halfW - 0.005, p = pl.pos, b = W.blocked(p.x - w, p.y + 0.005, p.z - w, p.x + w, p.y + pl.height - 0.01, p.z + w);
      where = 'body ' + [p.x, p.y, p.z].map((v) => v.toFixed(2)).join(',') + ' h ' + pl.height + ' in box ' + [b.x0, b.y0, b.z0, b.x1, b.y1, b.z1].map((v) => v.toFixed(2)).join(',') + ' ' + b.kind;
    }
  }
  return { mantled, onTop: mantled && pl.onGround && top > L.y - 0.08, inWall, headIn, where, rise: pl.pos.y - y0, mode: pl.mode, pl };
}
const clamp = PA.clamp;

// --- the mountain
let want = 0, got = 0, bad = 0, noRoom = 0, noRoomMantled = 0, headIn = 0;
for (let s = 1; s <= (process.env.BUILT ? 0 : N); s++) {
  const R = s === 1 ? fixtures.region('mantle') : new PA.Region(s * 977, 'haar'), Tr = R.T, S = Tr.summit, st = Tr.start;
  const seen = new Set();
  let wantS = 0, gotS = 0, nr = 0;
  for (let f = 0.1; f <= 0.9001; f += 0.2) {
    if (wantS >= PER && nr >= 25) break;
    const cx = st.x + (S.x - st.x) * f, cz = st.z + (S.z - st.z) * f;
    R.update(cx, cz, Infinity);
    const W = R.world, Ls = W.ledgesNear(cx, cz, 24, [], -1e4, 1e4);
    let k = 0;
    for (const L of Ls) {
      if (seen.has(L) || L.box.thin || L.len < 0.4) continue;
      seen.add(L);
      if (wantS >= PER && nr >= 25) break;
      if ((k++ % 7) !== 0) continue; // (a sample)
      const t = (L.lo + L.hi) / 2;
      const room = footRoom(W, L, t);
      if (!room && nr >= 25) continue;
      const r = tryEdge(W, L, t);
      if (!r) continue;
      if (!room) {
        // (no top: whatever W does there, it must not put the body into the rock)
        nr++; noRoom++;
        if (r.mantled) { noRoomMantled++; if (VERBOSE) console.log('  mantled with no top found', L.e.toFixed(2), L.y.toFixed(2), L.nx, L.nz, 'to', r.pl.pos.x.toFixed(2), r.pl.pos.y.toFixed(2), r.pl.pos.z.toFixed(2)); }
        if (r.inWall) { bad++; fail('a mantle put the body into the rock at', L.e.toFixed(2), L.y.toFixed(2), r.where); }
        continue;
      }
      if (wantS >= PER) continue;
      wantS++;
      if (r.onTop) gotS++;
      if (r.inWall) { bad++; fail('a mantle put the body into the rock at', L.e.toFixed(2), L.y.toFixed(2), r.where); }
      if (r.headIn) { headIn++; if (VERBOSE) console.log('  the head went through rock on the way over', L.e.toFixed(2), L.y.toFixed(2)); }
      if (VERBOSE && !r.onTop) console.log('  missed', L.alongZ ? 'x=' + L.e.toFixed(2) + ' z=' + t.toFixed(2) : 'x=' + t.toFixed(2) + ' z=' + L.e.toFixed(2), 'y', L.y.toFixed(2), 'n', L.nx, L.nz, 'room at', room.x.toFixed(2), room.y.toFixed(2), room.z.toFixed(2), '->', r.mode, r.mantled ? 'mantled' : '', 'rise', r.rise.toFixed(2));
    }
  }
  console.log('seed', s, 'edges with a top', wantS, 'pulled over', gotS, '| edges with no top', nr);
  want += wantS; got += gotS;
}
const rate = got / Math.max(1, want);
console.log('mountain: pulled over', got, '/', want, '(' + (rate * 100).toFixed(0) + '%) of edges with room on top; mantled on', noRoomMantled, '/', noRoom, 'edges with none; the head went through rock on', headIn);
if (headIn) fail('the head went through rock on the way over', headIn, 'edges');
if (want && rate < 0.85) fail('too few edges with a top can be pulled over', (rate * 100).toFixed(0) + '%');

// --- built cases on a wall facing +z at z = 0, top at y = 3 unless said
function built(add) {
  const w = new PA.World();
  w.add(-10, -1, 0, 10, 0, 10);
  add(w);
  w.killY = -30; w.buildLedges();
  return w;
}
function edgeAt(W, x, y) {
  const L = W.ledges.find((l) => l.nz === 1 && !l.alongZ && Math.abs(l.y - y) < 1e-6 && x > l.lo && x < l.hi && Math.abs(l.e) < 1e-6);
  return L;
}
const cases = [
  // name, builder, edge height, should it mantle?
  ['flat top', (w) => w.add(-10, 0, -6, 10, 3, 0), 3, true],
  ['top steps up 5 cm behind the edge', (w) => { w.add(-10, 0, -6, 10, 3, 0); w.add(-10, 3, -6, 10, 3.05, -0.12); }, 3, true],
  ['top steps down 4 cm behind the edge', (w) => { w.add(-10, 0, -0.15, 10, 3, 0); w.add(-10, 0, -6, 10, 2.96, -0.15); }, 3, true],
  ['top 0.25 m deep, then a wall', (w) => { w.add(-10, 0, -6, 10, 3, 0); w.add(-10, 3, -6, 10, 8, -0.25); }, 3, true],
  ['top under a roof 1.15 m up', (w) => { w.add(-10, 0, -6, 10, 3, 0); w.add(-10, 4.15, -6, 10, 5, -0.05); }, 3, true],
  ['voxel slope: 0.25 m steps 0.5 m deep', (w) => { w.add(-10, 0, -6, 10, 3, 0); for (let i = 1; i < 8; i++) w.add(-10, 3, -6, 10, 3 + 0.25 * i, -0.5 * i); }, 3, true],
  ['a narrow lip, a top 0.25 m higher just behind', (w) => { w.add(-10, 0, -6, 10, 3, 0); w.add(-10, 3, -6, 10, 3.25, -0.1); }, 3, true],
  ['a wall behind, a gap in it a quarter metre to the side', (w) => { w.add(-10, 0, -6, 10, 3, 0); w.add(-10, 3, -6, -0.1, 8, -0.1); w.add(0.6, 3, -6, 10, 8, -0.1); }, 3, true],
  ['edge with a wall 8 cm behind it', (w) => { w.add(-10, 0, -6, 10, 3, 0); w.add(-10, 3, -6, 10, 9, -0.08); }, 3, false],
  ['a thin wall just behind the edge, floor beyond it', (w) => { w.add(-10, 0, -6, 10, 3, 0); w.add(-10, 3, -0.15, 10, 6, -0.05); }, 3, false],
  ['stepped face: 0.1 m shelves every 0.25 m', (w) => { for (let i = 0; i < 30; i++) w.add(-10, 0, -6, 10, 3 + 0.25 * i, -0.1 * i); }, 3, false],
  ['a hold on a tall face', (w) => { w.add(-10, 0, -6, 10, 9, 0); w.add(-1, 2.92, 0, 1, 3, 0.12, { thin: true, kind: 'hold' }); }, 3, false],
  // a shelf a foot deep on a tall face: looked at, it is stepped onto; looking on up the face, W climbs on up instead
  ['a shelf 0.3 m deep on a tall face, looked at', (w) => { w.add(-10, 0, -6, 10, 3, 0); w.add(-10, 3, -6, 10, 9, -0.3); }, 3, true, 0.1],
  ['a shelf 0.3 m deep on a tall face, looking up it', (w) => { w.add(-10, 0, -6, 10, 3, 0); w.add(-10, 3, -6, 10, 9, -0.3); }, 3, false, 0.9],
  ['an open top, looking up past it', (w) => w.add(-10, 0, -6, 10, 3, 0), 3, true, 0.9],
];
for (const [name, add, y, should, pitch] of cases) {
  const W = built(add);
  let L = edgeAt(W, 0, y);
  if (!L) L = W.ledges.find((l) => l.nz === 1 && Math.abs(l.y - y) < 1e-6 && 0 > l.lo && 0 < l.hi);
  if (!L) { fail(name, ': no edge'); continue; }
  const r = tryEdge(W, L, 0, { pitch });
  if (!r) { fail(name, ': could not hang there'); continue; }
  const ok = should ? r.onTop && !r.inWall : !r.mantled && r.rise > 0.05;
  console.log(ok ? '  ok  ' : '  FAIL', name, '->', r.mantled ? 'mantled' : 'no mantle', r.onTop ? 'onto the top' : '', 'rise', r.rise.toFixed(2), r.mode);
  if (!ok) fails++;
}

console.log('fails', fails);
process.exit(fails ? 1 : 0);
