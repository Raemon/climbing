'use strict';
// Every kind of ladder, its tallest, climbed from its foot (from the sea with the cold on, where it is a way out of it): on
// full holds, over the top, with stamina to spare; and a climber nearly spent gets its breath back on the rungs.
// usage: node test/t_ladders.js [seeds]    VERBOSE=1 for each climb
const path = require('path');
const { run, aimAt } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'kit_iron', 'zones', 'zones_sea']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, K = PA.KitIron, P = PA.Prims;
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : [1013, 7, 11];
const VERBOSE = !!process.env.VERBOSE, SPARE = 0.3, COLD = 7;
let fails = 0;
const check = (ok, m) => { if (!ok) { console.log('FAIL: ' + m); fails++; } else if (VERBOSE) console.log('  ok', m); };

function climb(W, rx, rz, nx, nz, ys, top, o) {
  const rungs = ys.concat([top]), sea = o.sea, pl = new PA.Player(W);
  const sx = rx + nx * (sea ? 3 : 0.7), sz = rz + nz * (sea ? 3 : 0.7);
  pl.reset({ x: sx, y: sea ? 0.5 : o.ground + 0.02, z: sz, yaw: Math.atan2(-(rx - sx), -(rz - sz)) });
  if (o.stamina !== undefined) pl.stamina = o.stamina;
  let target = null, side = 0, rel = 0, min = 1, half = 0, resting = false, atTop = null;
  run(pl, 150, (t, w, b) => {
    w.mz = 0; w.mx = 0;
    if (b.mode === 'dead') return 'stop';
    for (const h of b.hands) if (h.state === 'grip' && h.hold.cls < 2) half++;
    if (b.mode === 'swim' && t < (o.cold || 0)) return;
    if (b.mode === 'swim' || (b.mode === 'loco' && b.pos.y < top - 0.5)) {
      aimAt(b, w, rx, rungs.find((y) => y > b.eye.y - 0.25), rz);
      const d = Math.hypot(b.eye.x - rx, b.eye.z - rz), g = d < 0.9 && t % 0.4 < 0.3;
      if (d > 0.5) w.mz = 1;
      w.grab = [g, g];
      return;
    }
    if (b.mode === 'hang') {
      min = Math.min(min, b.stamina);
      const holds = b.hands.filter((h) => h.state === 'grip').map((h) => h.hold.y);
      if (holds.length < 2 && target === null) { if (!holds.length) return; side = b.hands[0].state === 'grip' ? 1 : 0; w.mz = 1; aimAt(b, w, rx, holds[0], rz); w.grab[side] = t % 0.4 > 0.1; return; }
      const hi = Math.max(...holds), lo = Math.min(...holds);
      if (atTop === null && hi >= ys[ys.length - 1] - 0.01) atTop = b.stamina;
      if (o.rest && target === null) { if (b.stamina < o.rest) resting = true; if (resting && b.stamina < 0.6) return; resting = false; }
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
  return { up: pl.mode === 'loco' && pl.onGround && pl.pos.y > top - 0.15, min, atTop, half, mode: pl.mode, y: pl.pos.y, t: pl.time };
}
const say = (r) => (r.up ? 'up' : r.mode + ' at ' + r.y.toFixed(1)) + ', at the top rung ' + (r.atTop === null ? '-' : r.atTop.toFixed(2)) + ', least ' + r.min.toFixed(2) + ', ' + r.t.toFixed(0) + ' s';
const seaW = (W) => { W.water = { y: 0 }; W.killY = -8; return W; };

// ------------------------------------------------------------ the Iron kit: the tallest ladder of each object
const tallest = {};
for (const seed of SEEDS) for (const kind of Object.keys(K.kinds)) {
  const o = K.build(kind, seed);
  for (const q of o.roles) if (q.type === 'ladder' && q.y0 < 2.5 && (!tallest[kind] || q.top - q.y0 > tallest[kind].q.top - tallest[kind].q.y0)) tallest[kind] = { o, q };
}
for (const [kind, { o, q }] of Object.entries(tallest)) {
  const W = new PA.World(), B = o.bbox;
  if (o.sea) seaW(W); else W.add(B.s0 - 6, -1, B.t0 - 6, B.s1 + 6, 0, B.t1 + 6);
  K.world(o, undefined, W);
  const c = (q.lo + q.hi) / 2, [px, pz] = q.axis === 's' ? [q.e, c] : [c, q.e], [nx, nz] = q.axis === 's' ? [q.n, 0] : [0, q.n];
  const g = W.query(px - 0.2, q.y0 - 0.1, pz - 0.2, px + 0.2, q.y0 + 0.1, pz + 0.2, []).find((b) => b.thin), rx = (g.x0 + g.x1) / 2, rz = (g.z0 + g.z1) / 2;
  const ys = [];
  for (let y = q.y1; y >= q.y0 - 1e-6; y -= q.pitch) ys.unshift(y);
  if (q.top - ys[ys.length - 1] < 0.05) ys.pop();
  const sea = q.exit && o.sea, gq = W.query(rx + nx * 0.7 - 0.01, -5, rz + nz * 0.7 - 0.01, rx + nx * 0.7 + 0.01, ys[0], rz + nz * 0.7 + 0.01, []).filter((b) => !b.thin);
  const r = climb(W, rx, rz, nx, nz, ys, q.top, { sea, cold: sea ? COLD : 0, ground: Math.max(0, ...gq.map((b) => b.y1)) });
  if (VERBOSE) console.log('  ' + kind, (q.top - ys[0]).toFixed(1) + ' m', sea ? 'from the sea' : 'from its foot', say(r), r.half ? r.half + ' frames on a half hold' : '');
  check(r.up && r.min > SPARE && !r.half, kind + ': up its tallest ladder (' + (q.top - ys[0]).toFixed(1) + ' m' + (sea ? ', from the sea, cold' : '') + ') on full holds, with stamina to spare (' + say(r) + ')');
}

// ------------------------------------------------------------ the way out of the sea, as the grammar builds it
const ladderOf = (m) => {
  const W = seaW(new PA.World());
  for (const b of m.boxes) W.add(...b.a, b.kind === 'thin' ? { thin: true, kind: 'rung' } : {});
  W.buildLedges();
  return W;
};
{
  const top = 12, m = P.T.exitLadder({ band: 'easy', top, water: 0 }, P.frame([0, 0], [1, 0]), { y: top, base: -3 });
  const ys = m.boxes.filter((b) => b.kind === 'thin').map((b) => b.a[4]).sort((a, b) => a - b);
  const r = climb(ladderOf(m), -(P.RUNG[0] + P.RUNG[1]) / 2, 0, -1, 0, ys, top, { sea: true, cold: COLD });
  check(r.up && r.min > SPARE && !r.half, 'out of the sea up a ' + top + ' m exit ladder, the cold on, on full holds with stamina to spare (' + say(r) + ')');
}
// ------------------------------------------------------------ a catch's ladder as the zones build it (rungs on the 0.25 grid)
{
  const top = 6.25, W = new PA.World(), ys = [];
  W.add(-3, -1, -3, 0, top, 3); W.add(0, -1, -3, 4, 0, 3);
  for (let y = top - P.PITCH; y >= 0.5 - 1e-6; y -= P.PITCH) { const q = Math.round(y * 4) / 4; ys.unshift(q); W.add(P.RUNG[0], q - 0.05, -0.3, P.RUNG[1], q, 0.3, { thin: true, kind: 'rung' }); }
  W.buildLedges();
  const rx = (P.RUNG[0] + P.RUNG[1]) / 2, r = climb(W, rx, 0, 1, 0, ys, top, { ground: 0 });
  check(r.up && r.min > SPARE && !r.half, 'up a catch\'s ladder of ' + top + ' m on full holds with stamina to spare (' + say(r) + ')');
  // nearly spent at its foot: it stops on the rungs, gets its breath back and goes on
  const t = climb(W, rx, 0, 1, 0, ys, top, { ground: 0, stamina: 0.2, rest: 0.15 });
  check(t.up && t.min > 0.05, 'a climber nearly spent rests on the rungs and gets to the top (' + say(t) + ')');
}
// ------------------------------------------------------------ the Container Quay's stacks: nothing drawn over their rungs, the tallest climbed
{
  const FR = { a: [1, 0], b: [0, 1], at: (s, t) => [s, t], s: (x) => x, t: (x, z) => z };
  const S = new PA.SeaZones.Sea(FR, SEEDS[0], { era: 'I', options: [{ place: 'container', side: 0 }, { place: 'spit', side: -1 }, { place: 'graving', side: 1 }] }).finish();
  for (const z of S.all()) {
    const rungs = z.inst.boxes.filter((b) => b.kind === 'thin' && b.role === 'rung').map((b) => b.a), hid = [];
    for (const p of z.props || []) for (const q of p.parts || []) if (q.k === 'box') {
      const a = [p.x + q.a[0], p.y + q.a[1], p.z + q.a[2], p.x + q.b[0], p.y + q.b[1], p.z + q.b[2]];
      for (const r of rungs) if ([0, 1, 2].every((i) => a[i] < r[i + 3] + 0.08 && a[i + 3] > r[i] - 0.08)) hid.push(r);
    }
    check(!hid.length, z.spec.id + ': nothing drawn over a rung of its ladders' + (hid.length ? ' (' + hid.length + ', the first at ' + hid[0].map((v) => v.toFixed(2)) + ')' : ''));
  }
  const z = S.zones.container, W = PA.Zones.world(z), f = z.inst.exits.filter((x) => x.kind === 'ladder').map((x) => x.face).sort((a, b) => b.top - a.top)[0];
  W.water = { y: 0 }; W.killY = -8;
  const mine = z.inst.boxes.filter((b) => b.kind === 'thin' && Math.abs((b.a[0] + b.a[3]) / 2 - f.x - f.nx * 0.07) < 0.05 && Math.abs((b.a[2] + b.a[5]) / 2 - f.z - f.nz * 0.07) < 0.05 && b.a[4] < f.top);
  const ys = [...new Set(mine.map((b) => b.a[4]))].sort((a, b) => a - b), r = climb(W, f.x + f.nx * 0.07, f.z + f.nz * 0.07, f.nx, f.nz, ys, f.top, { sea: true, cold: COLD });
  check(ys.length > 8 && r.up && r.min > SPARE && !r.half, 'the Container Quay: up its tallest stack (' + f.top + ' m) from the sea, cold, on full holds with stamina to spare (' + say(r) + ')');
}
console.log(Object.keys(tallest).length + ' Iron ladders, the sea\'s and a catch\'s | ' + (fails ? fails + ' FAIL' : 'all ok'));
process.exit(fails ? 1 : 0);
