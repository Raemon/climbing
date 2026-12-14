'use strict';
// Drivers: a body put through one move, the way a player does it, and the next-weaker move tried at the same spot.
// A move is a record in a frame on a grid axis (s along the way, t across it, the take-off edge at s = 0):
//   { verb, o: [x, z], d: [dx, dz], y0 take-off top, y1 landing top, s1 landing's near edge (or the face), s2 its
//     far edge, run (run-up behind the edge), wall: { t, top } (its face, across), holds: [[x, y, z]...], exit }
// pos[verb](W, mv) does the move; neg[verb](W, mv) does the weaker one (a move is needed only where that fails).
// Each returns { ok, pl, res, why }.
// node test/drive.js   checks the drivers on built frames: every verb's move done, and its weaker move failing
const { PA, run, aimAt } = require('./harness');
const TU = PA.TUNE;

function frame(mv) {
  const [ox, oz] = mv.o, [dx, dz] = mv.d, nx = -dz, nz = dx;
  return { at: (s, t) => [ox + dx * s + nx * (t || 0), oz + dz * s + nz * (t || 0)], s: (x, z) => (x - ox) * dx + (z - oz) * dz, t: (x, z) => (x - ox) * nx + (z - oz) * nz, yaw: Math.atan2(-dx, -dz), dx, dz, nx, nz };
}
// a body standing at (s, t) on top y, facing along the way, moving at speed
function body(W, F, s, t, y, speed) {
  const pl = new PA.Player(W), [x, z] = F.at(s, t);
  pl.reset({ x, y: y + 0.02, z, yaw: F.yaw });
  if (speed) { pl.vel.x = F.dx * speed; pl.vel.z = F.dz * speed; pl.momentum = speed >= TU.runSpeed ? 1 : 0; }
  return pl;
}
// standing on the landing (or on top of the face), alive
const landed = (pl, F, mv) => {
  const s = F.s(pl.pos.x, pl.pos.z);
  return pl.mode !== 'dead' && pl.onGround && Math.abs(pl.pos.y - mv.y1) < 0.3 && s > mv.s1 + 0.05 && (mv.s2 === undefined || s < mv.s2 + 0.3);
};
const over = (pl, F, mv) => landed(pl, F, mv) || pl.mode === 'dead' || pl.mode === 'swim' || pl.pos.y < Math.min(mv.y0, mv.y1) - 2.5;
const out = (pl, res, ok, why) => ({ ok: !!ok, pl, res, why: ok ? '' : why || pl.mode + ' at ' + [pl.pos.x, pl.pos.y, pl.pos.z].map((v) => v.toFixed(2)).join(',') });

// a jump at the edge: from `back` metres behind it, at a stand, a walk, a jog (Shift from a short run-up) or a full run
function jump(W, mv, back, how, opts) {
  opts = opts || {};
  const F = frame(mv), t = opts.t || 0, speed = how === 'run' ? TU.runSpeed : 0;
  const pl = body(W, F, -back, t, mv.y0, speed);
  if (opts.noWall) pl.wrCool = 1e9;
  let jumped = false;
  const res = run(pl, opts.secs || 4, (time, w, b) => {
    const s = F.s(b.pos.x, b.pos.z);
    w.yaw = F.yaw; w.pitch = opts.pitch || 0; w.mz = 1; w.mx = 0; w.run = how === 'run' || how === 'jog'; w.grab = [false, false];
    // (at the edge: the last moment the feet are on it, or just after, while a jump still counts)
    w.jump = !jumped && time > 0.1 && (opts.at === undefined ? s > -0.6 && (!b.onGround || s > 0.2) : s > -opts.at);
    if (w.jump) jumped = true;
    if (opts.grab && jumped) w.grab = [true, true];
    // (beside a wall, W let go once in the air so as not to run along it, and held again at the landing's lip)
    if (opts.release && jumped && !b.onGround && s < mv.s1 - 0.6) w.mz = 0;
    if (opts.ctrl) opts.ctrl(time, w, b, s);
    if (jumped && b.time > 0.3 && over(b, F, mv)) return 'stop';
  });
  return out(pl, res, landed(pl, F, mv));
}
// up a face at s1: walk (or run) at it from `back`, jump `at` from it, W held, hands out (grab) or not
function up(W, mv, back, at, how, grab) {
  const F = frame(mv), pl = body(W, F, mv.s1 - back, 0, mv.y0, how === 'run' ? TU.runSpeed : 0);
  let jt = -1, deep = false;
  const res = run(pl, 6, (time, w, b) => {
    const s = F.s(b.pos.x, b.pos.z);
    w.yaw = F.yaw; w.pitch = grab ? 0.5 : 0; w.mz = 1; w.mx = 0; w.run = how === 'run'; w.jump = false; w.grab = [false, false];
    if (at !== null && jt < 0 && s > mv.s1 - at) jt = time;
    if (jt >= 0 && time - jt < 0.15) w.jump = true;
    if (grab && jt >= 0 && time - jt > 0.12) w.grab = [true, true];
    if (b.mode === 'mantle' && b.mt && b.mt.deep) deep = true;
    if (b.time > 0.3 && over(b, F, mv)) return 'stop';
  });
  return Object.assign(out(pl, res, landed(pl, F, mv)), { deep });
}

const pos = {}, neg = {};
// (the furthest jump there is: a full run, the edge, no wall-run)
const leap = (W, mv) => jump(W, mv, Math.min(4.5, mv.run || 4.5), 'run', { noWall: true });
// S stand: a standing jump from the lip
pos.S = (W, mv) => jump(W, mv, 0.32, 'stand', { at: 0.4 });
// H hop: a jog from a metre back, a jump at the edge (about 4.2 m/s)
pos.H = (W, mv) => jump(W, mv, Math.min(1, mv.run || 1), 'jog', { release: !!mv.wall });
neg.H = pos.S;
// LJ long jump: a full run, a jump at the edge
pos.LJ = (W, mv) => jump(W, mv, Math.min(4.5, mv.run || 4.5), 'run', { release: !!mv.wall });
neg.LJ = pos.H;
// walk: up a step or off an edge, no jump
pos.walk = (W, mv) => up(W, mv, 1.5, null, 'walk', false);
// V vault: walk at the wall, jump short of it, W held; over without a pull-up
pos.V = (W, mv) => { const r = up(W, mv, 2, 0.7, 'walk', false); return r.deep ? Object.assign(r, { ok: false, why: 'pulled up' }) : r; };
neg.V = pos.walk;
// C catch: walk at the face, jump just short of it, hands out
pos.C = (W, mv) => up(W, mv, 1.6, 0.75, 'walk', true);
neg.C = pos.V;
// K kick: run at the face, jump, kick off it, hands out
pos.K = (W, mv) => up(W, mv, Math.min(mv.run || 4, 4), 1.3, 'run', true);
neg.K = pos.C;
// WR wall-run: a full run along the wall, a jump at the edge onto it, W held to the far side
pos.WR = (W, mv) => jump(W, mv, Math.min(4.5, mv.run || 4.5), 'run', { secs: 5 });
// (the same run and jump, the wall left alone)
neg.WR = leap;

// hold points: the ledge under (x, y, z), facing (nx, nz)
const ledgeAt = (W, x, y, z, nx, nz) => W.ledgesNear(x, z, 0.4, [], y - 0.03, y + 0.03).find((L) => Math.abs(L.y - y) < 0.03 && (nx === undefined || (L.nx === nx && L.nz === nz)) && (L.alongZ ? Math.abs(L.e - x) < 0.2 && z >= L.lo - 0.02 && z <= L.hi + 0.02 : Math.abs(L.e - z) < 0.2 && x >= L.lo - 0.02 && x <= L.hi + 0.02));
// a body hung from both hands on the ledge at (x, y, z), settled
function hang(W, x, y, z, nx, nz) {
  const L = ledgeAt(W, x, y, z, nx, nz);
  if (!L) return null;
  const pl = new PA.Player(W), t = L.alongZ ? z : x, yaw = Math.atan2(L.nx, L.nz);
  pl.gripMode = 'toggle';
  const bx = (L.alongZ ? L.e : x) + L.nx * TU.standoff, bz = (L.alongZ ? z : L.e) + L.nz * TU.standoff, by = L.y - 0.1 - TU.hangEye;
  pl.reset({ x: bx, y: by, z: bz, yaw });
  pl.eye.x = bx; pl.eye.y = by + TU.hangEye; pl.eye.z = bz;
  pl.mode = 'loco'; pl.enterHang();
  const tx = -L.nz, tz = L.nx;
  for (const h of pl.hands) { h.hold = pl.makeHold(L, PA.clamp(t - h.side * TU.shoulderW * (L.alongZ ? tz : tx), L.lo + 0.02, L.hi - 0.02)); h.state = 'grip'; h.gripT = 0; h.armed = false; }
  pl.hn.x = L.nx; pl.hn.z = L.nz;
  run(pl, 0.3, (tt, w) => { w.yaw = yaw; w.pitch = 0.3; });
  return pl.mode === 'hang' ? pl : null;
}
const grips = (pl) => pl.hands.filter((h) => h.state === 'grip').map((h) => h.hold);
// hand over hand up the holds (from the bottom) and over the top at y1: the lower hand to the next hold above the
// higher one (on its own side), pulling up first while that is out of reach; W over the top. (A click frees a hand
// that holds; a second, looking at a hold, sends it there.)
function climb(W, mv, pl, secs) {
  const hs = mv.holds, top = mv.y1, F = frame(mv);
  let target = null, k = 0, t0 = 0;
  const res = run(pl, secs || 30, (t, w, b) => {
    w.mz = 0; w.mx = 0; w.grab = [false, false]; w.jump = false;
    if (b.mode === 'dead' || b.mode === 'swim' || (b.mode === 'loco' && b.onGround && b.pos.y > top - 0.1)) return 'stop';
    if (b.mode !== 'hang') return;
    const g = grips(b);
    if (!g.length) return 'stop';
    const hi = Math.max(...g.map((o) => o.y)), lo = Math.min(...g.map((o) => o.y));
    if (lo >= top - 0.01 || (g.length === 2 && hi >= top - 0.01 && target === null)) { w.mz = 1; w.yaw = F.yaw; w.pitch = -0.3; return; }
    if (target === null) {
      k = b.hands[0].state !== 'grip' ? 0 : b.hands[1].state !== 'grip' ? 1 : b.hands[0].hold.y <= b.hands[1].hold.y ? 0 : 1;
      const side = b.hands[k].side, other = b.hands[1 - k].state === 'grip' ? b.hands[1 - k].hold.y : hi;
      const up = hs.filter((q) => q[1] > other + 0.05 && q[1] < other + 0.83);
      const lip = F.at(mv.s1 - 0.01, 0.2 * side), pick = up.filter((q) => (F.t(q[0], q[2]) - F.t(b.pos.x, b.pos.z)) * side >= -0.05).concat(up)[0] || (top > other + 0.05 && top < other + 0.83 ? [lip[0], top, lip[1]] : null);
      // (pulling up: looking up the face, not along it)
      if (!pick || b.eye.y < Math.min(pick[1] - 1.2, lo + 0.75)) { w.mz = 1; w.yaw = F.yaw; w.pitch = 0.6; return; }
      target = pick; t0 = t;
    }
    aimAt(b, w, target[0], target[1] + 0.02, target[2]);
    const h = b.hands[k], dt = t - t0;
    if (h.state === 'grip' && Math.abs(h.hold.y - target[1]) < 0.03) { target = null; return; }
    if (h.state === 'grip' && dt < 0.05) w.grab[k] = true;
    else if (h.state === 'free' && !h.armed && dt > 0.1) { w.grab[k] = true; t0 = t - 0.1; }
    if (dt > 1.2) target = null;
  });
  return res;
}
// from standing at the foot of a face (s1 the face), take the lowest pair of holds with both hands
function getOn(W, mv) {
  const F = frame(mv), first = mv.holds.slice(0, 2);
  const pl = body(W, F, (mv.face === undefined ? mv.s1 : mv.face) - 0.34, 0, mv.y0, 0);
  pl.gripMode = 'toggle';
  run(pl, 1.4, (t, w, b) => {
    const k = t < 0.6 ? 0 : 1, q = first[k] || first[0];
    aimAt(b, w, q[0], q[1] + 0.02, q[2]); w.grab = [k === 0 && t > 0.2 && t < 0.25, k === 1 && t > 0.9 && t < 0.95];
  });
  return pl;
}
// F face, Sb slab: hand over hand up the holds and over the top
pos.F = (W, mv) => { const pl = getOn(W, mv), F = frame(mv); if (pl.mode !== 'hang') return out(pl, null, false, 'could not get on'); const res = climb(W, mv, pl); return out(pl, res, landed(pl, F, mv)); };
neg.F = pos.K;
pos.Sb = pos.F;
// (up the slab on foot, as far as a run and a kick go)
neg.Sb = pos.K;
// Ba bar: hang from the bar's side at the edge, face it and shuffle, let go over the landing
pos.Ba = (W, mv) => {
  const F = frame(mv), q = mv.holds[0], pl = hang(W, ...q);
  if (!pl) return out(new PA.Player(W), null, false, 'no bar to hang from');
  let gone = false;
  const res = run(pl, 30, (t, w, b) => {
    const s = F.s(b.pos.x, b.pos.z);
    w.yaw = Math.atan2(q[3], q[4]); w.pitch = 0.2; w.mz = 0; w.mx = F.dx * q[4] - F.dz * q[3]; w.grab = [false, false];
    if (b.mode === 'hang' && s > mv.s1 + 0.6 && !gone) { gone = true; for (const h of b.hands) b.releaseHand(h); }
    if (b.time > 0.5 && over(b, F, mv)) return 'stop';
  });
  return out(pl, res, landed(pl, F, mv));
};
neg.Ba = leap;
// Dy dyno: hanging from both hands on the first hold, look at the second, coil, throw, hands out
pos.Dy = (W, mv) => {
  const [a, b] = mv.holds, pl = hang(W, ...a);
  if (!pl) return out(new PA.Player(W), null, false, 'no hold to hang from');
  const res = run(pl, 3, (t, w, p) => {
    aimAt(p, w, b[0], b[1] + 0.05, b[2]);
    w.jump = t > 0.2 && t < 0.2 + TU.dynoCharge; w.grab = [t > 0.2 + TU.dynoCharge, t > 0.2 + TU.dynoCharge];
    if (t > 1 && (p.mode !== 'loco' || p.onGround) && p.mode !== 'mantle') return 'stop';
  });
  return out(pl, res, grips(pl).some((o) => Math.abs(o.y - b[1]) < 0.05 && Math.hypot(o.x - b[0], o.z - b[2]) < 0.6), 'did not catch it');
};
// (hand over hand, as far as the arms reach without a throw)
neg.Dy = (W, mv) => {
  const [a, b] = mv.holds, pl = hang(W, ...a);
  if (!pl) return out(new PA.Player(W), null, false, 'no hold to hang from');
  let rel = 0;
  const res = run(pl, 4, (t, w, p) => {
    aimAt(p, w, b[0], b[1] + 0.02, b[2]);
    const g = grips(p), k = p.hands[0].state === 'grip' && p.hands[1].state === 'grip' ? (Math.hypot(p.hands[0].hold.x - b[0], p.hands[0].hold.z - b[2]) > Math.hypot(p.hands[1].hold.x - b[0], p.hands[1].hold.z - b[2]) ? 0 : 1) : 0;
    w.mz = b[1] > a[1] + 0.3 ? 1 : 0; w.mx = 0; w.grab = [false, false];
    if (t - rel > 0.6) { rel = t; w.grab[k] = true; }
    if (!g.length) return 'stop';
  });
  return out(pl, res, grips(pl).some((o) => Math.abs(o.y - b[1]) < 0.05 && Math.hypot(o.x - b[0], o.z - b[2]) < 0.6), 'did not reach it');
};
// Lo lowering: crouched to the edge, hands on it, let go onto the ledge below
pos.Lo = (W, mv) => {
  const F = frame(mv), pl = body(W, F, -1, 0, mv.y0, 0);
  pl.gripMode = 'toggle';
  let hung = -1;
  const res = run(pl, 5, (t, w, b) => {
    w.yaw = F.yaw; w.pitch = -0.6; w.crouch = b.mode === 'loco' && hung < 0; w.mz = t < 0.9 ? 1 : 0; w.mx = 0; w.grab = [false, false];
    if (t > 0.9 && t < 1.0) w.grab = [t < 0.95, t > 0.95];
    if (b.mode === 'hang' && hung < 0) hung = t;
    if (hung >= 0 && t > hung + 0.6 && b.mode === 'hang') { for (const h of b.hands) b.releaseHand(h); }
    if (hung >= 0 && b.mode === 'loco' && over(b, F, mv)) return 'stop';
  });
  return out(pl, res, landed(pl, F, mv));
};
// (walked off, never jumping)
neg.Lo = (W, mv) => jump(W, mv, 1.5, 'walk', { at: -9 });
// Ro roll: walk off the edge, crouch just before the ground; down without a stun
const drop = (W, mv, roll) => {
  const F = frame(mv), pl = body(W, F, -1, 0, mv.y0, 0);
  const res = run(pl, 5, (t, w, b) => {
    w.yaw = F.yaw; w.pitch = 0; w.mz = 1; w.mx = 0; w.run = false;
    w.crouch = roll && !b.onGround && b.vel.y < 0 && b.pos.y - mv.y1 < -b.vel.y * 0.2;
    if (b.mode === 'dead' || (b.onGround && b.pos.y < mv.y0 - 0.6)) return 'stop';
  });
  const hard = res.events.some((e) => e.type === 'land' && e.hard);
  return out(pl, res, landed(pl, F, mv) && !hard, hard ? 'stunned' : '');
};
pos.Ro = (W, mv) => drop(W, mv, true);
neg.Ro = (W, mv) => drop(W, mv, false);
// Cr crawl: crouched through, walking
const through = (W, mv, low) => {
  const F = frame(mv), pl = body(W, F, -1.5, 0, mv.y0, 0);
  const res = run(pl, Math.max(6, (mv.s1 + 3) / 1.2), (t, w, b) => { w.yaw = F.yaw; w.pitch = 0; w.mz = 1; w.crouch = low; if (F.s(b.pos.x, b.pos.z) > mv.s1 + 0.4) return 'stop'; });
  return out(pl, res, landed(pl, F, mv));
};
pos.Cr = (W, mv) => through(W, mv, true);
neg.Cr = (W, mv) => through(W, mv, false);
// Sw swim: off the edge into the sea, across to the ladder (exit: holds up its face), up it and over the top
pos.Sw = (W, mv) => {
  const F = frame(mv), pl = body(W, F, -1, 0, mv.y0, 0), q = mv.holds[0];
  pl.gripMode = 'toggle';
  let res = run(pl, 20, (t, w, b) => {
    w.yaw = F.yaw; w.pitch = 0; w.mz = 1; w.grab = [false, false];
    if (b.mode === 'swim' || (b.mode === 'loco' && b.pos.y < 0)) {
      aimAt(b, w, q[0], q[1], q[2]);
      const d = Math.hypot(b.eye.x - q[0], b.eye.z - q[2]), g = d < 0.9 && t % 0.4 < 0.3;
      w.mz = d > 0.5 ? 1 : 0; w.grab = [g, g];
    }
    if (b.mode === 'hang' || b.mode === 'dead') return 'stop';
  });
  if (pl.mode === 'hang') res = climb(W, mv, pl, 20);
  return out(pl, res, landed(pl, F, mv));
};
neg.Sw = leap;
// WJ wall-jump: run along the wall, onto it at the edge, then off it across to the ledge, hands out
pos.WJ = (W, mv) => {
  const F = frame(mv), side = Math.sign(mv.wall.t), tj = mv.wj || 0.4;
  let wr = -1;
  return jump(W, mv, Math.min(4.5, mv.run || 4.5), 'run', {
    secs: 5,
    ctrl(time, w, b) {
      if (b.mode === 'wallrun' && wr < 0) wr = time;
      if (wr < 0) return;
      const k = time - wr;
      if (k > tj - 0.15) w.yaw = Math.atan2(-(F.dx * 0.6 - F.nx * side), -(F.dz * 0.6 - F.nz * side));
      if (k > tj && k < tj + 0.1) w.jump = true;
      if (k > tj + 0.15) { w.grab = [true, true]; w.pitch = 0.2; }
    },
  });
};
// (along the wall and off its end, no jump off it)
neg.WJ = pos.WR;

module.exports = { pos, neg, frame, body, landed, jump, up, hang, climb, ledgeAt };

// ------------------------------------------------------------------ self-check
// Built frames (a line along +x from the origin, the sea at 0 under everything): each verb's move at a middling size
// is done by its driver and not by the weaker one, and a size past the verb's reach is not done by its driver either.
if (require.main === module) {
  let fails = 0;
  const t0 = Date.now();
  // a world of boxes [x0, y0, z0, x1, y1, z1] (thin: hands only), with the take-off top behind the edge
  const world = (y0, boxes, thin) => {
    const W = new PA.World();
    W.add(-8, -3, -1.5, 0, y0, 1.5);
    for (const a of boxes) W.add(...a);
    for (const a of thin || []) W.add(...a, { thin: true, kind: 'rung' });
    W.water = { y: 0 }; W.killY = -8; W.buildLedges();
    return W;
  };
  const top = (s0, s1, t0, t1, y) => [s0, -3, t0, s1, y, t1];
  const mv = (verb, o) => Object.assign({ verb, o: [0, 0], d: [1, 0], y0: 2, run: 8 }, o);
  // a face at x = 0 from y0 to y1, holds (thin) in two columns every 0.7 from y0 + 2
  const face = (y1, cls) => { const d = [0.028, 0.06, 0.12][cls], th = [], hs = []; for (let y = 4; y < y1 - 0.05; y += 0.7) for (const z of [-0.4, 0.4]) { th.push([-d, y - 0.08, z - 0.15, 0, y, z + 0.15]); hs.push([-0.01, y, z]); } return { th, hs }; };
  const CASES = [
    ['H', (g) => [world(2, [top(g, g + 4, -1, 1, 2)]), mv('H', { y1: 2, s1: g, s2: g + 4 })], 2.2, 3.1],
    ['LJ', (g) => [world(2, [top(g, g + 4, -1, 1, 2)]), mv('LJ', { y1: 2, s1: g, s2: g + 4 })], 3.3, 4.2],
    ['V', (h) => [world(2, [top(0, 4, -1.5, 1.5, 2 + h)]), mv('V', { y1: 2 + h, s1: 0, s2: 4 })], 1.0, 1.45],
    ['C', (h) => [world(2, [top(0, 4, -1.5, 1.5, 2 + h)]), mv('C', { y1: 2 + h, s1: 0, s2: 4 })], 2.4, 3.4],
    ['K', (h) => [world(2, [top(0, 4, -1.5, 1.5, 2 + h)]), mv('K', { y1: 2 + h, s1: 0, s2: 4 })], 3.6, 4.3],
    ['WR', (g) => [world(2, [top(g, g + 5, -1, 1, 2), [-4, -3, 0.7, g + 3, 6.5, 1.7]]), mv('WR', { y1: 2, s1: g, s2: g + 5, wall: { t: 0.7, top: 6.5 } })], 6.5, 12],
    ['WJ', (a) => [world(2, [[-4, -3, 0.6, 10, 6.5, 1.6], top(5, 10, 0.6 - a - 1.5, 0.6 - a, 3.6)]), mv('WJ', { y1: 3.6, s1: 5, s2: 10, wall: { t: 0.6, top: 6.5 } })], 3.8, 4.8],
    ['F', (h) => { const f = face(2 + h, 1); return [world(2, [top(0, 3, -1.5, 1.5, 2 + h)], f.th), mv('F', { y1: 2 + h, s1: 0, s2: 3, holds: f.hs })]; }, 6, null],
    ['Sb', (h) => {
      const W = world(2, []), hs = [], n = Math.round(h / 0.5);
      for (let k = 0; k < n; k++) { const x = k * 0.15, y = 2 + (k + 1) * 0.5; W.add(x, -3, -1.5, k === n - 1 ? x + 3 : x + 0.15, y, 1.5, { slab: k < n - 1 ? [-1, 0] : undefined }); if (k < n - 1 && y > 3.3) for (const z of [-0.4, 0.4]) hs.push([x + 0.14, y, z]); }
      W.buildLedges();
      return [W, mv('Sb', { y1: 2 + h, s1: (n - 1) * 0.15, s2: (n - 1) * 0.15 + 3, face: 0, holds: hs })];
    }, 6, null],
    ['Ba', (l) => [world(2, [top(l, l + 4, -1, 1, 2)], [[-1, 3.92, -0.03, l + 1.5, 4, 0.03]]), mv('Ba', { y1: 2, s1: l, s2: l + 4, holds: [[-0.6, 4, -0.03, 0, -1]] })], 6, null],
    ['Dy', (dv) => { const a = 4.7; return [world(2, [top(0, 3, -2, 2, a + dv)], [[-0.12, a - 0.08, -0.6, 0, a, 0.6]]), mv('Dy', { y1: a + dv, s1: 0, s2: 3, holds: [[-0.01, a, 0, -1, 0], [-0.01, a + dv, 0]] })]; }, 1.5, 2.1],
    ['Lo', (deep) => [world(6, [top(0, deep, -1.5, 1.5, 4.25)]), mv('Lo', { y0: 6, y1: 4.25, s1: 0, s2: deep })], 0.75, null],
    ['Ro', (h) => [world(h + 1, [top(0, 5, -2.5, 2.5, 1)]), mv('Ro', { y0: h + 1, y1: 1, s1: 0, s2: 5 })], 12, 15],
    ['Cr', (c) => [world(2, [top(0, 5, -1.5, 1.5, 2), [0, 2 + c, -1.5, 2, 7, 1.5], [0, 2, -2.5, 2, 7, -0.75], [0, 2, 0.75, 2, 7, 2.5]]), mv('Cr', { y1: 2, s1: 2, s2: 5 })], 1.1, null],
    ['Sw', (g) => { const th = [], hs = []; for (let y = 2 - 0.7; y >= -0.3; y -= 0.7) { th.unshift([g - 0.07, y - 0.05, -0.3, g, y, 0.3]); hs.unshift([g - 0.03, y, 0]); } return [world(2, [top(g, g + 4, -1.5, 1.5, 2)], th), mv('Sw', { y1: 2, s1: g, s2: g + 4, holds: hs })]; }, 6.5, null],
  ];
  for (const [v, make, mid, far] of CASES) {
    const [W, m] = make(mid), a = pos[v](W, m), b = neg[v](make(mid)[0], m);
    const c = far === null ? null : pos[v](...make(far));
    const ok = a.ok && !b.ok && !(c && c.ok);
    if (!ok) fails++;
    console.log((ok ? 'ok   ' : 'FAIL ') + v.padEnd(3) + ' at ' + mid + ': ' + (a.ok ? 'done' : 'not done (' + a.why + ')') + ', the weaker move ' + (b.ok ? 'does it too' : 'fails') + (c ? ', at ' + far + ' ' + (c.ok ? 'done too' : 'not done') : ''));
  }
  console.log(fails ? fails + ' FAILED' : 'all drivers agree', '|', ((Date.now() - t0) / 1000).toFixed(1), 's');
  process.exit(fails ? 1 : 0);
}
