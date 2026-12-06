// bot.js — a scripted climber that plays every link of generated levels in the headless sim.
// It answers two questions: can each generated link actually be done, and how much grip does it cost
// at a human pace? Usage: node test/bot.js [seeds=6] [aimTime=0.3] [place] [verbose]
'use strict';
const path = require('path');
for (const f of ['core', 'world', 'player', 'places', 'gen']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, T = PA.TUNE, DT = 1 / 120;
const { clamp } = PA;
const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];
const yawOf = (fx, fz) => Math.atan2(-fx, -fz);

class Fail extends Error {}

class Bot {
  constructor(level, opts) {
    this.level = level; this.W = level.world; this.opts = opts || {};
    this.pl = new PA.Player(this.W);
    this.inp = { mx: 0, mz: 0, jump: false, jumpPressed: false, crouch: false, crouchPressed: false, grab: [false, false], grabPressed: [false, false], yaw: 0, pitch: 0 };
    this.want = { mx: 0, mz: 0, jump: false, crouch: false, grab: [false, false], yaw: 0, pitch: 0 };
    this.aimTime = this.opts.aimTime === undefined ? 0.3 : this.opts.aimTime;
    this.events = []; this.minStam = 1; this.t = 0;
  }
  place(x, y, z, yaw) {
    const p = this.pl; p.reset({ x, y: y + 0.02, z, yaw });
    const w = this.want; w.mx = w.mz = 0; w.jump = w.crouch = false; w.grab[0] = w.grab[1] = false; w.yaw = yaw; w.pitch = 0;
    const i = this.inp; i.jump = i.crouch = false; i.grab[0] = i.grab[1] = false;
    this.fingers = [-1, -1];
    this.minStam = 1; this.events.length = 0; this.t = 0;
  }
  // the climber always means "hold": a button it gives up early stays down just past the length of a click
  finger(k) {
    const g = this.fingers || (this.fingers = [-1, -1]);
    if (this.want.grab[k]) { g[k] = g[k] < 0 ? 0 : g[k] + DT; return true; }
    if (g[k] >= 0 && g[k] < T.tapTime + 0.03) { g[k] += DT; return true; }
    g[k] = -1; return false;
  }
  tick() {
    const inp = this.inp, want = this.want, pl = this.pl;
    inp.mx = want.mx; inp.mz = want.mz; inp.yaw = want.yaw; inp.pitch = want.pitch;
    inp.jumpPressed = want.jump && !inp.jump; inp.jump = want.jump;
    inp.crouchPressed = want.crouch && !inp.crouch; inp.crouch = want.crouch;
    for (let k = 0; k < 2; k++) { const d = this.finger(k); inp.grabPressed[k] = d && !inp.grab[k]; inp.grab[k] = d; }
    pl.tick(DT, inp);
    for (const e of pl.events) this.events.push(e.type);
    pl.events.length = 0;
    this.t += DT;
    if (pl.mode === 'hang' || pl.mode === 'mantle') this.minStam = Math.min(this.minStam, pl.stamina);
    if (pl.mode === 'dead') throw new Fail('dead:' + pl.deathCause);
  }
  aim(x, y, z) { const e = this.pl.eye, dx = x - e.x, dy = y - e.y, dz = z - e.z; this.want.yaw = Math.atan2(-dx, -dz); this.want.pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.5, 1.5); }
  face(fx, fz, pitch) { this.want.yaw = yawOf(fx, fz); this.want.pitch = pitch || 0; }
  groundAhead(dx, dz, d) {
    const p = this.pl.pos, x = p.x + dx * d, z = p.z + dz * d;
    return this.W.blocked(x - 0.12, p.y - 0.75, z - 0.12, x + 0.12, p.y + 0.4, z + 0.12);
  }
  on(S, m) { const p = this.pl.pos; m = m || 0; return this.pl.mode === 'loco' && this.pl.onGround && p.x > S.x0 - m && p.x < S.x1 + m && p.z > S.z0 - m && p.z < S.z1 + m && Math.abs(p.y - S.y) < 0.3; }

  *wait(s) { for (let n = Math.round(s / DT); n > 0; n--) yield; }
  // open both hands and wait until they are actually off (a button pressed a moment ago stays down a little longer)
  *letGo() { const w = this.want; w.grab[0] = w.grab[1] = false; for (let n = 0; n < 120 && (this.pl.mode === 'hang' || this.inp.grab[0] || this.inp.grab[1]); n++) yield; yield* this.wait(0.1); }

  // run, jump and steer to a point. tgt: {x, z, y, tol?, S? (stance to arrive on), catch?, noJump?}
  *go(tgt, timeout) {
    const pl = this.pl, w = this.want, t0 = this.t;
    let jumpT = 0, hangT = 0;
    for (;;) {
      if (this.t - t0 > (timeout || 9)) throw new Fail('go timeout mode=' + pl.mode + ' y=' + pl.pos.y.toFixed(2) + ' want y=' + tgt.y.toFixed(2));
      const p = pl.pos, dx = tgt.x - p.x, dz = tgt.z - p.z, d = Math.hypot(dx, dz) || 1e-6, ux = dx / d, uz = dz / d;
      if (tgt.S ? this.on(tgt.S, -0.05) && (d < 1.4 || !tgt.deep) : (pl.onGround && pl.mode === 'loco' && d < (tgt.tol || 0.3) && Math.abs(p.y - tgt.y) < 0.5)) break;
      w.mx = 0; w.mz = 0; w.crouch = false;
      if (pl.mode === 'hang') {
        // caught an edge: top out
        hangT += DT; w.grab[0] = w.grab[1] = true; w.jump = false;
        const n = pl.hn; this.face(-n.x, -n.z, 0.25); w.mz = 1;
        if (hangT > 5) throw new Fail('stuck hanging');
      } else if (pl.mode === 'mantle') { w.mz = 1; }
      else if (pl.onGround) {
        hangT = 0;
        if (d > 0.05) this.face(ux, uz, 0);
        w.mz = 1; w.grab[0] = w.grab[1] = false;
        const sp = Math.hypot(pl.vel.x, pl.vel.z);
        const edge = !this.groundAhead(ux, uz, 0.3 + sp * 0.03);
        if (jumpT > 0) { jumpT -= DT; w.jump = true; }
        else if (edge && !tgt.noJump) {
          // walk off when the drop alone carries far enough, otherwise jump
          const dh = tgt.y - p.y, tf = Math.sqrt(Math.max(0, -2 * dh / T.gravity));
          const need = tgt.need !== undefined ? tgt.need : d - (tgt.half || 0.6);
          if (dh < -1.0 && sp * tf >= need) w.jump = false; else { w.jump = true; jumpT = 0.25; }
        } else w.jump = false;
      } else {
        // airborne: steer the landing point
        if (jumpT > 0) { jumpT -= DT; w.jump = true; } else w.jump = false;
        const v = pl.vel, hy = p.y - tgt.y;
        const disc = v.y * v.y + 2 * T.gravity * hy;
        const tl = disc > 0 ? (v.y + Math.sqrt(disc)) / T.gravity : 0;
        const ex = tgt.x - (p.x + v.x * tl), ez = tgt.z - (p.z + v.z * tl);
        const fx = -Math.sin(w.yaw), fz = -Math.cos(w.yaw), rx = Math.cos(w.yaw), rz = -Math.sin(w.yaw);
        const ef = ex * fx + ez * fz, er = ex * rx + ez * rz;
        w.mz = ef > 0.12 ? 1 : ef < -0.12 ? -1 : 0; w.mx = er > 0.12 ? 1 : er < -0.12 ? -1 : 0;
        // short? get the hands ready for the edge
        const short = ef > (tgt.half || 0.6) - 0.15 || hy < -0.05;
        w.grab[0] = w.grab[1] = !!(short && !tgt.noGrab && d < (tgt.half || 0.6) + 1.5 && tl < 0.45);
        if (w.grab[0]) this.aim(tgt.x - ux * (tgt.half || 0.6), tgt.y, tgt.z - uz * (tgt.half || 0.6));
        // long fall: roll
        const vImpact = Math.sqrt(Math.max(0, disc));
        if (vImpact > T.hardV - 1.5 && tl < 0.2) w.crouch = true;
      }
      yield;
    }
    w.mz = 0; w.mx = 0; w.jump = false; w.crouch = false; w.grab[0] = w.grab[1] = false;
  }

  // put hand k on the edge nearest (x, y, z)
  *grab(k, x, y, z, o) {
    const pl = this.pl, w = this.want, h = pl.hands[k];
    o = o || {};
    w.grab[k] = false;
    for (let n = Math.round((o.aim === undefined ? this.aimTime : o.aim) / DT); n > 0; n--) { this.aim(x, y, z); yield; }
    w.grab[k] = true;
    const t0 = this.t;
    for (;;) {
      this.aim(x, y, z);
      if (h.state === 'grip' && (Math.abs(h.hold.y - y) < 0.14 || (o.orHigher && h.hold.y > y && h.gripT < 0.6)) && Math.hypot(h.hold.x - x, h.hold.z - z) < (o.tol || 0.6)) return true;
      if (this.t - t0 > 1.2) {
        if (o.soft) return false;
        throw new Fail('grab failed hand ' + k + ' state ' + h.state + ' mode ' + pl.mode + ' eye ' + pl.eye.y.toFixed(2) + ' hold y ' + y.toFixed(2) + (h.hold ? ' got y ' + h.hold.y.toFixed(2) : ''));
      }
      // retry the press now and then (a reach can be refused while the body is still moving)
      if (h.state === 'free' && (this.t - t0) % 0.3 < DT) { w.grab[k] = false; yield; w.grab[k] = true; }
      yield;
    }
  }

  *topOut(S, fx, fz) {
    const pl = this.pl, w = this.want, t0 = this.t;
    for (;;) {
      if (pl.mode === 'loco' && pl.onGround && (!S || Math.abs(pl.pos.y - S.y) < 0.3)) break;
      if (this.t - t0 > 6) throw new Fail('top-out timeout mode=' + pl.mode + ' y=' + pl.pos.y.toFixed(2) + (S ? ' want ' + S.y.toFixed(2) : ''));
      if (pl.mode === 'loco' && !pl.onGround && this.t - t0 > 0.5 && pl.vel.y < -6) throw new Fail('fell off during top-out');
      this.face(fx, fz, 0.2); w.mz = 1;
      yield;
    }
    w.mz = 0;
  }

  // from the ground below a hold: take it with both hands (jumping if it is high)
  *firstGrip(g, fx, fz, both) {
    const pl = this.pl, w = this.want;
    const high = g.y - pl.pos.y > 2.18;
    this.aim(g.x, g.y, g.z);
    yield* this.wait(0.15);
    if (high) {
      w.jump = true; w.grab[0] = w.grab[1] = true;
      const t0 = this.t;
      while (pl.mode !== 'hang') { this.aim(g.x, g.y, g.z); yield; if (this.t - t0 > 0.2) w.jump = false; if (this.t - t0 > 1.4) throw new Fail('jump-grab failed'); }
      w.jump = false;
      yield* this.wait(0.12);
      for (let k = 0; k < 2; k++) w.grab[k] = pl.hands[k].state === 'grip';
    } else {
      yield* this.grab(0, g.x, g.y, g.z, { aim: 0.1 });
      if (both) yield* this.grab(1, g.x, g.y, g.z, { aim: 0.1, soft: true });
    }
  }
}

// ---------------------------------------------------------------------------- link controllers
function frameOf(L) { return PA.genFrame(L.from, L.dir); }
function inward(S, px, pz, depth) {
  // a point on stance S a little in from the edge nearest (px, pz)
  const cx = (S.x0 + S.x1) / 2, cz = (S.z0 + S.z1) / 2;
  const nx = clamp(px, S.x0, S.x1), nz = clamp(pz, S.z0, S.z1);
  const dx = cx - nx, dz = cz - nz, d = Math.hypot(dx, dz) || 1e-6, k = Math.min(depth, d);
  return { x: nx + (dx / d) * k, z: nz + (dz / d) * k, y: S.y, S, half: k };
}
function startFor(b, L, tx, tz, back) {
  // stand at the back of the departure stance, in line with the target
  const S = L.from, F = frameOf(L);
  const lat = clamp((tx - F.ox) * F.r[0] + (tz - F.oz) * F.r[1], -F.hw + 0.4, F.hw - 0.4);
  const u = -Math.min(F.hd * 2 - 0.4, back === undefined ? 5.5 : back);
  b.place(F.wx(u, lat), S.y, F.wz(u, lat), yawOf(F.f[0], F.f[1]));
}

const CTL = {
  *gap(b, L) {
    const F = frameOf(L), t = inward(L.S, F.ox, F.oz, 1.2);
    startFor(b, L, t.x, t.z, L.type === 'drop' || L.type === 'hdrop' ? 1.2 : undefined);
    yield* b.wait(0.2);
    if (L.type === 'hdrop') t.need = 0.2;
    yield* b.go(t);
  },
  *pillars(b, L) {
    const F = frameOf(L);
    startFor(b, L, L.pts[0].x, L.pts[0].z);
    yield* b.wait(0.2);
    for (const p of L.pts) yield* b.go({ x: p.x, z: p.z, y: p.y, tol: 0.3, half: 0.35 });
    const p = b.pl.pos; yield* b.go(inward(L.S, p.x, p.z, 1.0));
  },
  *stairs(b, L) {
    // up the middle of the flight, which can sit well to one side of the stance below
    const F = frameOf(L), v = L.v || 0, t = inward(L.S, F.wx(0, v), F.wz(0, v), 1.0);
    startFor(b, L, t.x, t.z, 1.5);
    yield* b.wait(0.2);
    yield* b.go(t, 14);
  },
  *wall(b, L) {
    const F = frameOf(L), f = F.f, g = L.grips, S0 = L.from;
    b.place(g[0].x - f[0] * 0.42, S0.y, g[0].z - f[1] * 0.42, yawOf(f[0], f[1]));
    yield* b.wait(0.25);
    const hs = b.pl.hands, w = b.want;
    const lastG = g[g.length - 1];
    const vTop = (lastG.x - F.ox) * F.r[0] + (lastG.z - F.oz) * F.r[1];
    const seq = g.concat([{ x: F.wx(0, vTop), y: F.y + L.H, z: F.wz(0, vTop), top: true }]);
    const idxOf = (h) => { if (h.state !== 'grip') return -1; let k = -1; for (let j = 0; j < seq.length; j++) if (h.hold.y > seq[j].y - 0.14) k = j; return k; };
    let grounded = true, i = 0, guard = 0;
    while (i < seq.length) {
      if (++guard > 60) throw new Fail('wall: no progress at hold ' + i);
      const gi = seq[i], pair = !!(gi.shelf || gi.top || (gi.w > 0.9 && !L.holdsOnly));
      if (grounded) {
        yield* b.firstGrip(gi, f[0], f[1], pair || gi.w > 0.6);
        grounded = false;
      } else if (gi.dyno) {
        // wind up and throw
        b.aim(gi.x, gi.y + 0.25, gi.z); yield* b.wait(Math.max(0.15, b.aimTime));
        w.jump = true; for (let n = 0; n < 72; n++) { b.aim(gi.x, gi.y + 0.25, gi.z); yield; }
        w.jump = false; w.grab[0] = w.grab[1] = true;
        const t0 = b.t;
        for (;;) { b.aim(gi.x, gi.y, gi.z); yield; if (b.pl.mode === 'hang' && hs.some((h) => h.state === 'grip' && h.hold.y > gi.y - 0.14)) break; if (b.t - t0 > 1.6) throw new Fail('dyno missed'); }
        yield* b.wait(0.15);
        for (let k = 0; k < 2; k++) w.grab[k] = hs[k].state === 'grip';
      } else {
        const k = hs[0].state !== 'grip' ? 0 : hs[1].state !== 'grip' ? 1 : hs[0].hold.y <= hs[1].hold.y ? 0 : 1;
        yield* b.grab(k, gi.x, gi.y, gi.z, { orHigher: true });
        if (pair) yield* b.grab(k ^ 1, gi.x, gi.y, gi.z, { soft: true, orHigher: true });
      }
      if (gi.shelf) { yield* b.topOut(null, f[0], f[1]); grounded = true; yield* b.wait(0.3); i++; continue; }
      i = Math.max(i + 1, Math.max(idxOf(hs[0]), idxOf(hs[1])) + 1);
    }
    yield* b.topOut(L.S, f[0], f[1]);
  },
  *kick(b, L) {
    const F = frameOf(L), f = F.f, w = b.want, pl = b.pl;
    const u0 = -Math.min(F.hd * 2 - 0.4, 6);
    b.place(F.wx(u0, 0), L.from.y, F.wz(u0, 0), yawOf(f[0], f[1]));
    yield* b.wait(0.2);
    const t0 = b.t; let jumped = false;
    for (;;) {
      if (b.on(L.S)) break;
      if (b.t - t0 > 8) throw new Fail('kick timeout mode=' + pl.mode + ' y=' + (pl.pos.y - L.from.y).toFixed(2) + ' H=' + L.H.toFixed(2));
      const dWall = -((pl.pos.x - F.ox) * f[0] + (pl.pos.z - F.oz) * f[1]);
      b.face(f[0], f[1], 0.45); w.mz = 1;
      if (pl.mode === 'loco' && pl.onGround && Math.abs(pl.pos.y - L.from.y) < 0.2) {
        const sp = Math.hypot(pl.vel.x, pl.vel.z);
        w.grab[0] = w.grab[1] = false;
        w.jump = dWall < 0.75 + sp * 0.11;
        if (dWall < 0.33 && sp < 0.5 && b.t - t0 > 1.5) w.jump = true;
      } else if (pl.mode === 'loco') { w.jump = pl.vel.y > 0; w.grab[0] = w.grab[1] = true; b.aim(pl.pos.x + f[0] * 0.4, F.y + L.H, pl.pos.z + f[1] * 0.4); }
      else if (pl.mode === 'hang') { w.jump = false; b.face(f[0], f[1], 0.2); }
      yield;
    }
  },
  *traverse(b, L) {
    const F = frameOf(L), f = F.f, r = F.r, w = b.want, pl = b.pl, side = L.side;
    // wall normal points back toward the stance centre line
    const nx = -side * r[0], nz = -side * r[1];
    const hy = F.y + L.hL;
    const px = (u) => F.wx(u, L.face - side * 0.4), pz = (u) => F.wz(u, L.face - side * 0.4);
    const hx = (u) => F.wx(u, L.face), hz = (u) => F.wz(u, L.face);
    b.place(px(-0.75), L.from.y, pz(-0.75), yawOf(-nx, -nz));
    yield* b.wait(0.25);
    yield* b.grab(0, hx(-0.75), hy, hz(-0.75), { aim: 0.1 });
    yield* b.grab(1, hx(-0.75), hy, hz(-0.75), { aim: 0.1, soft: true });
    // which key carries us along +u?
    const key = (Math.cos(w.yaw) * f[0] - Math.sin(w.yaw) * f[1]) > 0 ? 1 : -1;
    const lead = key > 0 ? 1 : 0;
    const t0 = b.t; let lastU = -9, stall = 0;
    for (;;) {
      const u = (pl.eye.x - F.ox) * f[0] + (pl.eye.z - F.oz) * f[1];
      if (u > L.G + 0.45) break;
      if (b.t - t0 > 40) throw new Fail('traverse timeout at u=' + u.toFixed(2) + ' of ' + L.G.toFixed(2) + ' stam ' + pl.stamina.toFixed(2));
      if (pl.mode !== 'hang') throw new Fail('came off the rail at u=' + u.toFixed(2) + ' of ' + L.G.toFixed(2) + ' stam ' + pl.stamina.toFixed(2));
      b.face(-nx, -nz, 0.15); w.mx = key; w.grab[0] = w.grab[1] = true;
      if (u > lastU + 0.004) { stall = 0; lastU = u; } else stall += DT;
      if (stall > 0.3) {
        // end of a segment: reach across with the leading hand, then bring the other
        const hu = (pl.hands[lead].hold ? (pl.hands[lead].hold.x - F.ox) * f[0] + (pl.hands[lead].hold.z - F.oz) * f[1] : u);
        w.mx = 0;
        let ok = false;
        for (const reach of [0.5, 0.75, 1.0, 0.35]) { if (yield* b.grab(lead, hx(hu + reach), hy, hz(hu + reach), { soft: true, tol: 0.45 })) { ok = true; break; } }
        if (!ok) throw new Fail('could not cross a break in the rail at u=' + u.toFixed(2));
        const nu = (pl.hands[lead].hold.x - F.ox) * f[0] + (pl.hands[lead].hold.z - F.oz) * f[1];
        yield* b.grab(lead ^ 1, hx(nu - 0.3), hy, hz(nu - 0.3), { soft: true, tol: 0.7 });
        stall = 0; lastU = -9;
      }
      yield;
    }
    w.mx = 0;
    yield* b.letGo();
    const t = inward(L.S, pl.pos.x, pl.pos.z, 0.8);
    yield* b.go(t, 6);
  },
  *wallrun(b, L) {
    const F = frameOf(L), f = F.f, r = F.r, w = b.want, pl = b.pl, side = L.side;
    const v = L.face - side * 0.5;
    const back = Math.min(F.hd * 2 - 0.4, 6);
    b.place(F.wx(-back, v), L.from.y, F.wz(-back, v), yawOf(f[0], f[1]));
    yield* b.wait(0.2);
    const t0 = b.t; let ran = false;
    const lean = yawOf(f[0] + side * r[0] * 0.13, f[1] + side * r[1] * 0.13);
    for (;;) {
      if (b.on(L.S)) break;
      if (b.t - t0 > 9) throw new Fail('wallrun timeout');
      const u = (pl.pos.x - F.ox) * f[0] + (pl.pos.z - F.oz) * f[1];
      w.yaw = lean; w.pitch = 0; w.mz = 1; w.mx = 0;
      if (u < -2.1 && pl.onGround) { // keep clear of the wall's end until alongside it
        const vv = (pl.pos.x - F.ox) * r[0] + (pl.pos.z - F.oz) * r[1], e = clamp((v - vv) * 0.6, -0.3, 0.3);
        w.yaw = yawOf(f[0] + r[0] * e, f[1] + r[1] * e);
      }
      if (pl.mode === 'loco' && pl.onGround) { w.jump = u > -0.3 && u < 0.5; w.grab[0] = w.grab[1] = false; }
      else if (pl.mode === 'wallrun') { ran = true; w.jump = false; if (u > L.G - 0.9 || pl.wr.t > T.wrMax - 0.12) { w.yaw = yawOf(f[0], f[1]); w.jump = true; } }
      else if (pl.mode === 'loco') {
        w.jump = pl.vel.y > 0 && !ran;
        if (ran) { // leaving the wall: steer for the landing, hands ready
          const t = inward(L.S, pl.pos.x, pl.pos.z, 0.9);
          const dx = t.x - pl.pos.x, dz = t.z - pl.pos.z; w.yaw = yawOf(dx, dz);
          w.grab[0] = w.grab[1] = pl.pos.y < L.S.y - 0.25;
        }
      } else if (pl.mode === 'hang') { const n = pl.hn; b.face(-n.x, -n.z, 0.2); w.jump = false; }
      yield;
    }
  },
  *beam(b, L) {
    const F = frameOf(L);
    b.place(F.wx(-Math.min(1.0, F.hd), L.vb), L.from.y, F.wz(-Math.min(1.0, F.hd), L.vb), yawOf(F.f[0], F.f[1]));
    yield* b.wait(0.2);
    const end = { x: F.wx(L.Lb + 0.9, L.vb), z: F.wz(L.Lb + 0.9, L.vb), y: L.S.y, S: L.S, half: 0.9 };
    yield* b.go(end, 14);
  },
  *monkey(b, L) {
    const F = frameOf(L), f = F.f, w = b.want, pl = b.pl;
    const by = F.y + L.yb, bx = (u) => F.wx(u, L.vb), bz = (u) => F.wz(u, L.vb);
    b.place(bx(-0.35), L.from.y, bz(-0.35), yawOf(f[0], f[1]));
    yield* b.wait(0.25);
    // jump for the bar
    w.pitch = 1.2; yield* b.wait(0.1);
    w.jump = true; w.grab[0] = w.grab[1] = true;
    let t0 = b.t;
    while (pl.mode !== 'hang') { b.aim(bx(-0.2), by, bz(-0.2)); yield; if (b.t - t0 > 0.2) w.jump = false; if (b.t - t0 > 1.5) throw new Fail('missed the bar'); }
    w.jump = false;
    t0 = b.t;
    for (;;) {
      const u = (pl.eye.x - F.ox) * f[0] + (pl.eye.z - F.oz) * f[1];
      if (u > L.G + 0.35) break;
      if (b.t - t0 > 40) throw new Fail('bar timeout at u=' + u.toFixed(2) + ' of ' + L.G.toFixed(2));
      if (pl.mode !== 'hang') throw new Fail('came off the bar at u=' + u.toFixed(2) + ' of ' + L.G.toFixed(2) + ' stam ' + pl.stamina.toFixed(2));
      b.face(f[0], f[1], 0.1); w.mz = 1; w.grab[0] = w.grab[1] = true;
      yield;
    }
    w.mz = 0;
    yield* b.letGo();
    // dropping off the end: keep the hands down, or a click on the way past takes the bar again
    yield* b.go(Object.assign(inward(L.S, pl.pos.x, pl.pos.z, 0.9), { noGrab: true }), 6);
  },
  *duct(b, L) {
    const F = frameOf(L), w = b.want, pl = b.pl;
    b.place(F.wx(-0.8, clamp(L.vo, -F.hw + 0.4, F.hw - 0.4)), L.from.y, F.wz(-0.8, clamp(L.vo, -F.hw + 0.4, F.hw - 0.4)), yawOf(F.f[0], F.f[1]));
    yield* b.wait(0.2);
    yield* b.go({ x: F.wx(1.0, L.vo), z: F.wz(1.0, L.vo), y: L.S.y, tol: 0.25 });
    const ex = F.wx(1.5 + L.Ld + 1.0, L.vo), ez = F.wz(1.5 + L.Ld + 1.0, L.vo), t0 = b.t;
    for (;;) {
      const d = Math.hypot(ex - pl.pos.x, ez - pl.pos.z);
      if (d < 0.3) break;
      if (b.t - t0 > 9) throw new Fail('stuck in the duct');
      b.face((ex - pl.pos.x) / d, (ez - pl.pos.z) / d, 0); w.mz = 1; w.crouch = d > 0.7;
      yield;
    }
    w.crouch = false; w.mz = 0; yield* b.wait(0.4);
    if (pl.crouched) throw new Fail('could not stand after the duct');
  },
};
CTL.drop = CTL.gap; CTL.hdrop = CTL.gap; CTL.catchgap = CTL.gap; CTL.gate = CTL.gap;
CTL.holds = CTL.wall; CTL.dyno = CTL.wall;

function runLink(level, L, opts) {
  const b = new Bot(level, opts);
  const ctl = CTL[L.type];
  if (!ctl) return { ok: false, why: 'no controller for ' + L.type };
  try {
    const it = ctl(b, L);
    for (;;) {
      const r = it.next();
      if (r.done) break;
      b.tick();
      if (b.t > 90) throw new Fail('link timeout');
    }
    // settle and confirm
    for (let i = 0; i < 30; i++) b.tick();
    const ok = b.on(L.S, 0.05);
    return { ok, why: ok ? '' : 'not on the destination (mode ' + b.pl.mode + ', y ' + b.pl.pos.y.toFixed(2) + ' vs ' + L.S.y.toFixed(2) + ')', t: b.t, minStam: b.minStam, events: b.events };
  } catch (e) {
    if (!(e instanceof Fail)) throw e;
    return { ok: false, why: e.message, t: b.t, minStam: b.minStam, events: b.events };
  }
}

module.exports = { Bot, runLink, CTL, PA };

if (require.main === module) {
  const seeds = +process.argv[2] || 6, aimTime = process.argv[3] !== undefined ? +process.argv[3] : 0.3, only = process.argv[4] && process.argv[4] !== 'all' ? process.argv[4] : null, verbose = !!process.argv[5];
  const byType = {}, fails = [], byRoad = {}, HANG = { holds: 1, wall: 1, dyno: 1, traverse: 1, monkey: 1 };
  let total = 0, okN = 0;
  for (const id in PA.PLACES) {
    if (only && id !== only) continue;
    for (let s = 1; s <= seeds; s++) {
      const level = PA.genLevel(id, s * 7717);
      for (let i = 0; i < level.route.length; i++) {
        const L = level.route[i];
        const r = runLink(level, L, { aimTime });
        const k = L.type;
        const a = byType[k] || (byType[k] = { n: 0, ok: 0, t: 0, stam: 0, minStam: 1 });
        a.n++; total++;
        if (r.ok) { a.ok++; okN++; a.t += r.t; a.stam += r.minStam; a.minStam = Math.min(a.minStam, r.minStam); }
        else { fails.push({ id, seed: s * 7717, i, type: k, road: L.road, D: L.D, why: r.why }); if (verbose) console.log('FAIL', id, s * 7717, i, k, L.road, 'D=' + (L.D || 0).toFixed(1), r.why); }
        if (HANG[k]) { const q = byRoad[id + ' ' + L.road] || (byRoad[id + ' ' + L.road] = { n: 0, ok: 0, stam: 0, min: 1, D: 0 }); q.n++; q.D += L.D; if (r.ok) { q.ok++; q.stam += r.minStam; q.min = Math.min(q.min, r.minStam); } }
      }
    }
  }
  console.log('links', total, 'ok', okN, '(' + ((100 * okN) / total).toFixed(1) + '%)  aimTime', aimTime);
  for (const k of Object.keys(byType).sort()) { const a = byType[k]; console.log(k.padEnd(9), String(a.ok).padStart(4) + '/' + String(a.n).padEnd(4), 'avg t', (a.t / Math.max(1, a.ok)).toFixed(1).padStart(5), ' avg min grip', (a.stam / Math.max(1, a.ok)).toFixed(2), ' worst', a.minStam.toFixed(2)); }
  for (const k of Object.keys(byRoad)) { const q = byRoad[k]; console.log(k.padEnd(18), String(q.ok).padStart(3) + '/' + String(q.n).padEnd(3), 'D', (q.D / q.n).toFixed(1).padStart(4), ' avg min grip', (q.stam / Math.max(1, q.ok)).toFixed(2), ' worst', q.min.toFixed(2)); }
  const why = {};
  for (const f of fails) { const k = f.type + ': ' + f.why.replace(/[-\d.]+/g, '#'); why[k] = (why[k] || 0) + 1; }
  for (const k of Object.keys(why).sort((a, b) => why[b] - why[a]).slice(0, 25)) console.log(String(why[k]).padStart(4), k);
}
