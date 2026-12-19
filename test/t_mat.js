'use strict';
// Material cells: built of plate, iron or brick, a thing has every hold it would have built of stone, to the centimetre;
// a built slab is held but never stood on; a reserved cell is left as it was; the tile draws each cell's material; and a
// tile thick with pieces costs little more than one with none, as the town costs no more than it did.
// usage: node test/t_mat.js
const path = require('path');
const { run } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, Draft = PA.Ruins.Draft, STONE = PA.Ruins.STONE;
let fails = 0;
const fail = (m) => { console.log('FAIL: ' + m); fails++; };
const grow = (T, tx, tz) => { const g = T.tile(tx, tz); let r; while (!(r = g.next()).done); return r.value; };
const ms = (f) => { const t0 = process.hrtime.bigint(); f(); return Number(process.hrtime.bigint() - t0) / 1e6; };

// a spot out at sea, clear of the harbour
const T = new PA.TerrainD(1013), out = Math.atan2(T.start.z - T.summit.z, T.start.x - T.summit.x);
const X = Math.round((T.start.x + Math.cos(out) * 60) / 16) * 16 + 4, Z = Math.round((T.start.z + Math.sin(out) * 60) / 16) * 16 + 4;
const TX = Math.floor(X / 16), TZ = Math.floor(Z / 16);
const base = T.ruinsIn.bind(T);
if (base(X - 20, Z - 20, X + 30, Z + 30).length) fail('the test spot is not clear of the harbour');
let extra = [];
T.ruinsIn = (x0, z0, x1, z1) => base(x0, z0, x1, z1).concat(extra.filter((R) => R.box.x1 > x0 && R.box.x0 < x1 && R.box.z1 > z0 && R.box.z0 < z1));

// a pier of one stuff, with a stepped wall on it, sills, a ledge under a roof, a slab of steps and a pillar
function build(v, slab, mask) {
  const D = new Draft(T, 1, X, Z);
  if (mask) D.reserve(mask);
  D.put(X, X + 8, -16, 1, Z, Z + 8, v);
  D.put(X + 1, X + 7, 1, 4.5, Z + 6, Z + 7.5, v);
  for (let i = 0; i < 3; i++) D.put(X + 1.5 + i * 2, X + 2.5 + i * 2, 2 + i * 0.5, 2.75 + i * 0.5, Z + 6, Z + 6.5, PA.Ruins.AIR);
  D.put(X + 1, X + 3, 1, 1.5 + 0.5, Z + 4.5, Z + 6, v);
  D.put(X + 0.5, X + 7.5, 4.5, 4.75, Z + 5, Z + 8, v);
  for (let s = 0; s < 6; s++) D.put(X + 4 + s * 0.5, X + 8, 1, 1.5 + s * 0.5, Z + 1, Z + 4, v, false, slab ? (slab === true ? [-1, 0] : slab) : null);
  D.put(X + 1, X + 2, 1, 6, Z + 1, Z + 2, v);
  return D.finish();
}
function world(v, slab) {
  extra = [build(v, slab)];
  const W = new PA.World(), tile = grow(T, TX, TZ);
  for (const s of tile.boxes) W.add(s.x0, s.y0, s.z0, s.x1, s.y1, s.z1, { kind: 'wall', wild: true, noLedge: s.noLedge, slab: s.slab });
  W.addLedges(W.boxes);
  return { W, tile };
}
const key = (b) => [b.x0, b.x1, b.y0, b.y1, b.z0, b.z1, b.noLedge ? 1 : 0].map((n) => (+n).toFixed(3)).join(' ');
const lkey = (L) => [L.y, L.e, L.lo, L.hi].map((n) => n.toFixed(2)).join(' ') + ' ' + L.nx + ',' + L.nz + ' ' + L.cls;
const set = (a) => new Set(a);

// ---- holds as stone gives them
const S = world(STONE + 3), sb = set(S.tile.boxes.map(key)), sl = set(S.W.ledges.map(lkey));
const inPier = (L) => L.box.x0 >= X - 1 && L.box.x1 <= X + 9 && L.box.z0 >= Z - 1 && L.box.z1 <= Z + 9;
console.log('stone: boxes', sb.size, 'ledges', sl.size, 'on the pier', S.W.ledges.filter(inPier).length);
if (S.W.ledges.filter(inPier).length < 20) fail('the stone pier has hardly any holds');
for (const m of ['plate', 'iron', 'brick', 'glass', 'lime', 'turf']) {
  const v = PA.cell(m, 5), M = world(v), mb = set(M.tile.boxes.map(key)), ml = set(M.W.ledges.map(lkey));
  const lost = [...sl].filter((k) => !ml.has(k)), more = [...ml].filter((k) => !sl.has(k)), boxDiff = [...sb].filter((k) => !mb.has(k)).length + [...mb].filter((k) => !sb.has(k)).length;
  if (PA.cellMat(v) !== PA.MAT[m] || (v - 12) % 8 !== 5) fail(m + ': the cell does not keep its material and tone');
  if (boxDiff || lost.length || more.length) fail(m + ': not the holds stone gives (' + boxDiff + ' boxes, ' + lost.length + ' ledges lost, ' + more.length + ' more)');
  const mats = new Set(M.tile.mesh.mat);
  if (!mats.has(v)) fail(m + ': the tile does not draw its material');
  console.log(m.padEnd(6), 'cell', v, 'boxes', mb.size, 'ledges', ml.size, 'drawn', mats.has(v));
}

// ---- a built slab: its steps are held, never stood on
{
  const P = world(PA.cell('plate', 0), true), N = world(PA.cell('plate', 0), false);
  const steps = P.W.boxes.filter((b) => b.slab), stepsN = N.W.boxes.filter((b) => b.slab);
  if (steps.length < 6 || stepsN.length) fail('the slab steps are not flagged (' + steps.length + ', ' + stepsN.length + ' unflagged)');
  if (steps.some((b) => b.slab[0] !== -1 || b.slab[1] !== 0)) fail('a slab step slides the wrong way');
  const held = (W) => W.ledges.filter((L) => L.box.slab || (L.box.x0 >= X + 4 && L.box.z0 >= Z + 1 && L.box.z1 <= Z + 4)).length;
  if (held(P.W) !== held(N.W) || !held(P.W)) fail('slab steps do not give the holds plain steps do (' + held(P.W) + ' vs ' + held(N.W) + ')');
  let slid = 0, stood = 0;
  for (let s = 1; s < 5; s++) {
    const x = X + 4 + s * 0.5 + 0.25, z = Z + 2.5, y = 1.5 + s * 0.5;
    for (const [W, what] of [[P.W, 'slab'], [N.W, 'plain']]) {
      const pl = new PA.Player(W);
      pl.reset({ x, y: y + 0.02, z, yaw: 0 });
      const res = run(pl, 1.5, (t, w) => { w.mz = 0; w.mx = 0; });
      const still = pl.onGround && Math.abs(pl.pos.y - y) < 0.05 && Math.hypot(pl.pos.x - x, pl.pos.z - z) < 0.3;
      if (what === 'slab') { if (still) fail('a body stood on built slab step ' + s); else if (res.events.some((e) => e.type === 'slip') && pl.pos.x < x - 0.3) slid++; }
      else if (still) stood++; else fail('a body did not stand on plain step ' + s);
    }
  }
  console.log('slab steps', steps.length, 'slid off', slid, 'of 4; stood on plain steps', stood, 'of 4');
  if (slid !== 4) fail('a body set on a built slab did not slide off it, down and out (' + slid + ' of 4)');
}

// ---- trim: a built slab that gives no hold either, neither stood on, jumped from nor caught
{
  const P = world(PA.cell('plate', 0), [-1, 0, 1]), steps = P.W.boxes.filter((b) => b.slab);
  if (steps.length < 6 || steps.some((b) => !b.noLedge)) fail('the trim steps are not flagged slab and no-hold (' + steps.length + ')');
  if (P.W.ledges.some((L) => L.box.slab)) fail('a trim step gives a hold');
  let off = 0;
  for (let s = 1; s < 5; s++) {
    const x = X + 4 + s * 0.5 + 0.25, z = Z + 2.5, y = 1.5 + s * 0.5, pl = new PA.Player(P.W);
    pl.reset({ x, y: y + 0.02, z, yaw: 0 });
    let top = -1e9;
    run(pl, 1.5, (t, w, p) => { w.jump = t > 0.02 && t < 0.3; if (t < 0.3) top = Math.max(top, p.pos.y); });
    if (top < y + 0.3 && pl.pos.x < x - 0.3) off++;
  }
  const hangs = (sl) => {
    const D = new Draft(T, 2, X, Z);
    D.put(X, X + 8, -16, 1, Z, Z + 8, STONE); D.put(X + 4, X + 4.5, 1, 3.25, Z + 2, Z + 6, STONE, false, sl);
    extra = [D.finish()];
    const W = new PA.World();
    for (const b of grow(T, TX, TZ).boxes) W.add(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, { kind: 'wall', wild: true, noLedge: b.noLedge, slab: b.slab });
    W.addLedges(W.boxes);
    const pl = new PA.Player(W);
    let hung = false;
    pl.reset({ x: X + 3.3, y: 1.02, z: Z + 4, yaw: -Math.PI / 2 });
    run(pl, 1.5, (t, w, p) => { w.yaw = -Math.PI / 2; w.pitch = 0.4; w.mz = t < 0.5 ? 1 : 0; w.jump = t > 0.1 && t < 0.3; w.grab = [true, true]; if (p.mode === 'hang' || p.mode === 'mantle') hung = true; });
    return hung;
  };
  const plain = hangs([-1, 0]), trim = hangs([-1, 0, 1]);
  console.log('trim steps', steps.length, 'slid off without a jump', off, 'of 4; a wall caught: slab', plain, 'trim', trim);
  if (off !== 4) fail('a body on trim stood, or jumped from it (' + off + ' of 4 slid off)');
  if (!plain || trim) fail('a trim wall was caught, or a slab one was not (the driver proves nothing)');
}

// ---- the reservation mask: nothing put or decayed touches a reserved cell
{
  const keep = (i, k, j) => i * 0.5 >= X + 2 && i * 0.5 < X + 3 && j * 0.5 >= Z + 2 && j * 0.5 < Z + 3 && k * 0.25 >= 1;
  const A = build(STONE), B = build(STONE, false, keep), C = build(STONE, false, { has: keep });
  const at = (R, x, y, z) => { const b = R.bb, i = Math.round(x / 0.5 - 0.5), j = Math.round(z / 0.5 - 0.5), k = Math.round(y / 0.25 - 0.5); return R.occ[((k - b.k0) * (b.j1 - b.j0 + 1) + j - b.j0) * (b.i1 - b.i0 + 1) + i - b.i0]; };
  if (!at(A, X + 1.25, 3, Z + 1.25)) fail('the pillar is not there unmasked');
  if (at(B, X + 2.25, 0.5, Z + 2.25) !== STONE || !at(B, X + 1.25, 3, Z + 1.25)) fail('the mask took what it does not reserve');
  const D = new Draft(T, 1, X, Z);
  D.put(X, X + 4, 0, 3, Z, Z + 4, STONE);
  D.reserve(keep);
  D.put(X, X + 4, 1, 3, Z, Z + 4, 0);
  D.fall = () => true;
  const R = D.finish();
  if (!at(R, X + 2.25, 2, Z + 2.25) || at(R, X + 1.25, 2, Z + 1.25) || at(R, X + 2.25, 0.5, Z + 2.25)) fail('a reserved cell was cleared or decayed, or one outside it was kept');
  if (JSON.stringify([...B.occ]) !== JSON.stringify([...C.occ])) fail('a mask given as a set does not reserve as one given as a function');
}

// ---- tile cost: the town as before, and a tile thick with pieces about as cheap as one with none
{
  extra = [];
  const H = T.harbour, cnt = new Map();
  for (const R of H.pieces) { if (!R.box) continue; const k = Math.floor((R.box.x0 + R.box.x1) / 32) + ',' + Math.floor((R.box.z0 + R.box.z1) / 32); cnt.set(k, (cnt.get(k) || 0) + 1); }
  const [tx, tz] = [...cnt].sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
  grow(T, tx, tz);
  const town = Math.min(...[0, 1, 2].map(() => ms(() => grow(T, tx, tz))));
  const bare = Math.min(...[0, 1, 2].map(() => ms(() => grow(T, TX, TZ))));
  const r = new PA.RNG(3);
  for (let n = 0; n < 600; n++) {
    const D = new Draft(T, n, X, Z), x = X - 20 + r.int(0, 100) * 0.5, z = Z - 20 + r.int(0, 100) * 0.5, y = r.int(-8, 8) * 0.25;
    D.put(x, x + r.int(1, 6) * 0.5, y - 4, y + r.int(1, 16) * 0.25, z, z + r.int(1, 6) * 0.5, PA.cell(r.int(0, 2), r.int(0, 7)));
    extra.push(D.finish());
  }
  const dense = Math.min(...[0, 1].map(() => ms(() => grow(T, TX, TZ))));
  console.log('town tile', town.toFixed(0), 'ms; bare sea tile', bare.toFixed(0), 'ms; with 600 pieces round it', dense.toFixed(0), 'ms');
  if (town > 400) fail('the town tile takes ' + town.toFixed(0) + ' ms');
  if (dense > bare * 2.5 + 100) fail('a tile thick with pieces costs ' + dense.toFixed(0) + ' ms against ' + bare.toFixed(0));
}
console.log('fails', fails);
process.exit(fails ? 1 : 0);
