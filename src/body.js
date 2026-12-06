// body.js — the skeleton under the eye: trunk, fixed-length limbs, planted feet. Pure.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep, angDiff, keepWithin, spring3, gap, noise1 } = PA;
  const T = PA.TUNE;

  // the eye and shoulders are where the simulation has them; the rest is fitted to those
  const B = (PA.BODY = {
    eyeFwd: 0.085, neck: T.shoulderDrop - 0.03, collar: 0.03, shoulderW: T.shoulderW,
    upper: 0.36, fore: 0.32, hipW: 0.09, thigh: 0.45, shin: 0.41, ankle: 0.07, ball: 0.13,
  });
  B.arm = B.upper + B.fore; B.leg = B.thigh + B.shin;
  B.shrug = T.freeReach - B.arm; // a shoulder goes after its hand as far as the simulation reaches
  B.spine = T.eyeStand - B.neck - B.leg - B.ankle + 0.015; // standing, knees just off straight, puts the eye where the simulation has it
  const ARM_REACH = B.arm - 0.004, LEG_REACH = B.leg - 0.004, ORIGIN = { x: 0, y: 0, z: 0 };
  const FASTER_THAN_ANY_FALL = 80; // m/s: an eye that moves faster was put somewhere new

  const v3 = (x, y, z) => ({ x: x || 0, y: y || 0, z: z || 0 });
  const put = (o, x, y, z) => { o.x = x; o.y = y; o.z = z; return o; };

  // two-bone IK: the joint between a and c, bent toward the pole p. c must be in reach
  function bend(a, c, la, lb, px, py, pz, out) {
    let dx = c.x - a.x, dy = c.y - a.y, dz = c.z - a.z;
    const d = Math.max(Math.hypot(dx, dy, dz), 1e-5);
    dx /= d; dy /= d; dz /= d;
    const a0 = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - a0 * a0));
    const k = px * dx + py * dy + pz * dz;
    px -= dx * k; py -= dy * k; pz -= dz * k;
    let l = Math.hypot(px, py, pz);
    if (l < 1e-4) { const q = Math.hypot(dx, dy); px = q ? dy / q : 1; py = q ? -dx / q : 0; pz = 0; l = 1; } // pole along the limb: any perpendicular
    return put(out, a.x + dx * a0 + (px / l) * h, a.y + dy * a0 + (py / l) * h, a.z + dz * a0 + (pz / l) * h);
  }

  // a foot is its ball: planted (on), stepping from → to (u < 1), else sprung toward to
  // paced: the gait drives u, starting from u0; otherwise the clock does, over dur
  // held: stepped under to stand; the gait leaves it alone until the next footfall
  // lost: planted, but the leg can no longer reach it, so it must step
  const newFoot = (side) => ({
    side, x: 0, y: 0, z: 0, vel: v3(), on: false, kind: '', held: false, lost: false,
    u: 1, u0: 0, dur: 0.2, lift: 0.08, paced: false, from: v3(), to: v3(),
    toes: v3(0, 0, -1), up: v3(0, 1, 0), heel: 0, // as it lies: its heading, the surface under it, heel raised
    toesTo: v3(0, 0, -1), upTo: v3(0, 1, 0), heelTo: 0, // as it is turning to lie
  });

  const stepping = (f) => f.u < 1;
  const isFree = (f) => !f.on && !stepping(f);
  const hasFooting = (f) => stepping(f) || (f.on && !f.lost);
  const standsAt = (f) => (stepping(f) ? f.to : f);

  const stanceOf = (pl) => (pl.mode === 'mantle' && pl.mt ? 'mantle' : pl.mode === 'hang' ? 'hang' : pl.mode === 'wallrun' && pl.wr ? 'wallrun' : pl.onGround && pl.mode === 'loco' ? 'ground' : 'air');

  // a box as a wall facing (nx, nz) sees it: its depth c0 (wall side) … c1 (lip nearest the body), its width l0 … l1
  function alongWall(b, nx, nz, out) {
    const alongX = Math.abs(nx) > 0.5, a = alongX ? b.z0 * -nx : b.x0 * nz, e = alongX ? b.z1 * -nx : b.x1 * nz;
    out.c0 = alongX ? (nx > 0 ? b.x0 : -b.x1) : nz > 0 ? b.z0 : -b.z1; out.c1 = alongX ? (nx > 0 ? b.x1 : -b.x0) : nz > 0 ? b.z1 : -b.z0;
    out.l0 = Math.min(a, e); out.l1 = Math.max(a, e);
    return out;
  }

  // hip to the ankle of a foot at p on a wall facing (nx, nz)
  const legSpan = (H, p, nx, nz) => Math.hypot(H.x - p.x - nx * 0.1, H.y - p.y - B.ankle, H.z - p.z - nz * 0.1);

  class Body {
    constructor() {
      const two = () => [v3(), v3()];
      this.neck = v3(); this.pelvis = v3(); this.head = v3();
      this.shoulder = two(); this.elbow = two(); this.hip = two(); this.knee = two(); this.ankle = two();
      this.toe = two(); this.sole = two(); // each foot as drawn: its heading and the way its sole faces
      this.F = v3(0, 0, -1); this.R = v3(1, 0, 0); this.U = v3(0, 1, 0); // the chest: ahead, to its right, up the spine
      this.headYaw = 0; this.headPitch = 0;

      this.shoulderRest = two(); // a shoulder before it shrugs
      this.lean = v3(); // how far the trunk has gone toward holds out of reach
      this.trunkJoints = [this.neck, this.pelvis, this.head, ...this.shoulder, ...this.shoulderRest];
      this.hipsSprung = v3(); this.hipsVel = v3(); this.spine = B.spine;
      this.eyeStep = v3(); this.eyeKick = v3(); this.eyeVel = v3(); this.eyeLast = v3(); // the eye since last frame
      this.player = null; this.snap = true; // snap: a new player, or the eye jumped, so nothing carries over
      this.frame = 0;

      this.feet = [newFoot(-1), newFoot(1)];
      this.stance = 'air'; this.faceX = 0; this.faceZ = -1; this.speed = 0; this.rise = 0; this.fall = 0; // rise, fall: how a jump is going, 0…1
      this.stepN = 0; this.stridePhase = 0; this.gait = 0; this.strideLen = 1; this.runK = 0; this.crouch = 0; this.groundY = -1e9; this.mantle = null;
      this.duty = 0.3; this.travel = 0.5; // duty: share of a foot's cycle on the ground. travel: how far it passes under the hips
      this.kneeFwd = 1; this.kneeOut = 0.12; this.kneeUp = 0.1; // where the knees are asked to point
      this.kneeNow = { fwd: 1, out: 0.12, up: 0.1 }; // and where they have turned to

      this._tops = []; this._under = []; this._spot = v3(); this._try = v3(); this._rest = v3(); this._span = {}; this._hips = { x: 0, z: 0, len: 0, floor: 0 };
    }

    // one frame. hands: { update(dt, s, body), hands }: it reads the trunk's motion, then the limbs need its wrists
    solve(dt, s, hands) {
      this.placeTrunk(dt, s);
      hands.update(dt, s, this);
      this.settleLimbs(dt, s, hands.hands);
    }

    // ---------------------------------------------------------------- the trunk
    // s: the frame's { player, eye, yaw, pitch, time }
    placeTrunk(dt, s) {
      this.frame++;
      this.feelEyeMove(s.player, s.eye, dt);
      this.readStance(s.player, s.eye);
      this.readGait(s.player, dt);
      this.hangNeckFromEye(s);
      this.swingHipsUnderNeck(s.player, dt);
      this.squareChest();
    }

    feelEyeMove(pl, E, dt) {
      const step = this.eyeStep, kick = put(this.eyeKick, 0, 0, 0), vel = this.eyeVel, last = this.eyeLast;
      put(step, E.x - last.x, E.y - last.y, E.z - last.z); put(last, E.x, E.y, E.z);
      this.snap = pl !== this.player || Math.hypot(step.x, step.y, step.z) > Math.max(1, FASTER_THAN_ANY_FALL * dt);
      this.player = pl;
      if (this.snap) { put(step, 0, 0, 0); put(vel, 0, 0, 0); return; }
      if (dt <= 1e-5) return;
      const ex = step.x / dt, ey = step.y / dt, ez = step.z / dt;
      put(kick, ex - vel.x, ey - vel.y, ez - vel.z); put(vel, ex, ey, ez);
      keepWithin(ORIGIN, kick, 0, 9);
    }

    readStance(pl, E) {
      const grounded = (this.stance = stanceOf(pl)) === 'ground';
      this.speed = Math.hypot(pl.vel.x, pl.vel.z);
      this.faceX = -Math.sin(pl.bodyYaw); this.faceZ = -Math.cos(pl.bodyYaw);
      this.rise = clamp(pl.vel.y / 7, 0, 1); this.fall = smoothstep(-2, -11, pl.vel.y);
      this.crouch = grounded ? clamp((T.eyeStand - (E.y - pl.pos.y)) / (T.eyeStand - T.eyeCrouch), 0, 1) : 0;
      this.groundY = grounded ? pl.pos.y : -1e9;
    }

    readGait(pl, dt) {
      if (pl.steps !== this.stepN) this.releaseHeldFeet(pl.steps);
      if (pl.mt !== this.mantle) this.forgetLastLip(pl.mt);
      this.strideLen = pl.strideLen();
      this.stridePhase = clamp(pl.stride / this.strideLen, 0, 1);
      this.gait = this.stepN + this.stridePhase; // arms and the eye's bob keep time with this

      const running = this.stance === 'ground' && !pl.sliding && !pl.crouched ? clamp(this.speed / T.sprintSpeed, 0, 1) : 0;
      this.runK += (running - this.runK) * (1 - Math.exp(-10 * dt));
      this.travel = pl.crouched ? 0.46 : lerp(0.5, 0.82, this.runK);
      this.duty = this.stance === 'wallrun' ? 0.3 : clamp(this.travel / (2 * this.strideLen), 0.18, 0.62);
    }

    releaseHeldFeet(footfalls) { this.stepN = footfalls; this.feet[0].held = this.feet[1].held = false; }

    forgetLastLip(mantle) { this.mantle = mantle; for (const f of this.feet) if (f.kind === 'lip') f.kind = ''; }

    // the eye is fixed, so to look down the head tips about it and the neck goes back
    hangNeckFromEye(s) {
      const E = s.eye, yaw = s.player.bodyYaw, hy = (this.headYaw = yaw + clamp(angDiff(yaw, s.yaw), -1.25, 1.25));
      const back = B.eyeFwd + 0.1 * smoothstep(0.2, 1.3, -s.pitch);
      // in a run the trunk rides low, so the legs can reach ahead and behind, and bounces
      const ride = -(0.05 + 0.028 * Math.cos(2 * Math.PI * (this.stridePhase - this.duty))) * this.runK;
      this.headPitch = s.pitch * 0.7;
      put(this.head, E.x + Math.sin(hy) * 0.075, E.y + 0.035 + ride, E.z + Math.cos(hy) * 0.075);
      put(this.neck, E.x + Math.sin(hy) * back, E.y - B.neck + ride, E.z + Math.cos(hy) * back);
    }

    // where the hips sit out from under the neck, the spine's length there, and the floor they stay above
    hipsOffset(pl) {
      const o = this._hips, Fx = this.faceX, Fz = this.faceZ, st = this.stance;
      o.x = -Fx * 0.03; o.z = -Fz * 0.03; o.len = B.spine; o.floor = -1e9;
      if (st === 'mantle') { const m = pl.mt, k = 0.2 * Math.sin(Math.PI * clamp(m.t / m.dur, 0, 1)); o.x = m.nx * k; o.z = m.nz * k; }
      else if (st === 'hang') { const k = pl.feet === 'none' ? 0 : 0.07; o.x = pl.hn.x * k; o.z = pl.hn.z * k; }
      else if (st === 'wallrun') { o.x = -pl.wr.nx * 0.06; o.z = -pl.wr.nz * 0.06; }
      else if (st === 'ground') {
        // crouched, the hips go back, and further to walk, which lifts them enough for the legs to work; in a slide they lead
        const back = pl.sliding ? -0.12 : (0.24 + 0.16 * clamp(this.speed / 1.5, 0, 1)) * this.crouch;
        o.x = -Fx * back - pl.vel.x * 0.012; o.z = -Fz * back - pl.vel.z * 0.012;
        o.len -= 0.05 * this.crouch; o.floor = this.groundY + 0.22;
      }
      return o;
    }

    // a spine's length from the neck; with no room under it, the hips go out along the ground instead
    hipsAtRest(pl) {
      const N = this.neck, o = this.hipsOffset(pl), len = (this.spine = o.len);
      let ox = o.x, oz = o.z, drop = Math.sqrt(Math.max(1e-4, len * len - ox * ox - oz * oz));
      if (N.y - drop < o.floor) {
        drop = clamp(N.y - o.floor, 0.02, len);
        const h = Math.sqrt(len * len - drop * drop), l = Math.hypot(ox, oz);
        if (l > 1e-4) { ox *= h / l; oz *= h / l; } else { ox = -this.faceX * h; oz = -this.faceZ * h; }
      }
      return put(this._rest, N.x + ox, N.y - drop, N.z + oz);
    }

    // what is not planted rides with the eye, by a share of its step, and feels its changes of speed
    rideWithEye(p, vel, share, feel) {
      const step = this.eyeStep, kick = this.eyeKick;
      p.x += step.x * share; p.y += step.y * share; p.z += step.z * share;
      vel.x -= kick.x * feel; vel.y -= kick.y * feel; vel.z -= kick.z * feel;
    }

    swingHipsUnderNeck(pl, dt) {
      const P = this.hipsSprung, vel = this.hipsVel, rest = this.hipsAtRest(pl);
      if (this.snap) { put(P, rest.x, rest.y, rest.z); put(vel, 0, 0, 0); }
      else { this.rideWithEye(P, vel, 1, 0.5); spring3(P, vel, rest.x, rest.y, rest.z, 15, 0.75, dt); }
      this.keepSpineLength();
    }

    keepSpineLength() {
      const N = this.neck, P = this.hipsSprung;
      const dx = P.x - N.x, dy = Math.min(P.y - N.y, -0.02), dz = P.z - N.z, k = this.spine / Math.hypot(dx, dy, dz); // hips stay below the neck
      put(P, N.x + dx * k, N.y + dy * k, N.z + dz * k);
    }

    // the chest's axes from the spine and the way the body faces, and the shoulders at rest on it
    squareChest() {
      const N = this.neck, P = this.hipsSprung, len = this.spine, Fx = this.faceX, Fz = this.faceZ, R = this.R;
      const U = put(this.U, (N.x - P.x) / len, (N.y - P.y) / len, (N.z - P.z) / len), k = -Fz * U.x + Fx * U.z;
      put(R, -Fz - U.x * k, -U.y * k, Fx - U.z * k);
      const l = Math.hypot(R.x, R.y, R.z);
      put(R, R.x / l, R.y / l, R.z / l);
      put(this.F, U.y * R.z - U.z * R.y, U.z * R.x - U.x * R.z, U.x * R.y - U.y * R.x);
      for (let i = 0; i < 2; i++) {
        const w = (i ? 1 : -1) * B.shoulderW;
        put(this.shoulderRest[i], N.x + R.x * w - U.x * B.collar, N.y + R.y * w - U.y * B.collar, N.z + R.z * w - U.z * B.collar);
      }
      put(this.pelvis, P.x, P.y, P.z);
    }

    // ---------------------------------------------------------------- arms, then legs
    // arms: each hand's { pos, vel, pinned }. A pinned wrist stays put and the body comes to it; a free one is pulled back in reach
    settleLimbs(dt, s, arms) {
      for (let i = 0; i < 2; i++) this.shrugToward(i, arms[i].pos);
      this.leanToPinned(arms, dt);
      for (let i = 0; i < 2; i++) { this.keepArmLength(i, arms[i]); this.bendElbow(i, arms[i].pos); }
      this.planFeet(s);
      this.turnKnees(dt);
      for (let i = 0; i < 2; i++) this.solveLeg(dt, i);
    }

    overhead(i, w) { return smoothstep(-0.12, 0.4, w.y - this.shoulderRest[i].y); }

    // a shoulder lifts with its hand, then goes after it as far as a shoulder can
    shrugToward(i, w) {
      const S = this.shoulder[i], r = this.shoulderRest[i], U = this.U, F = this.F, e = 0.07 * this.overhead(i, w);
      put(S, r.x + (U.x + F.x * 0.5) * e, r.y + (U.y + F.y * 0.5) * e, r.z + (U.z + F.z * 0.5) * e);
      const d = gap(S, w);
      if (d <= ARM_REACH) return;
      const k = Math.min(d - ARM_REACH, B.shrug - e) / d;
      S.x += (w.x - S.x) * k; S.y += (w.y - S.y) * k; S.z += (w.z - S.z) * k;
    }

    // a gripped hold still out of reach: the trunk leans to it, and eases back afterwards
    leanToPinned(arms, dt) {
      const g = this.lean, keep = this.snap ? 0 : Math.exp(-14 * dt);
      g.x *= keep; g.y *= keep; g.z *= keep;
      for (let it = 0; it < 4; it++) for (let i = 0; i < 2; i++) {
        if (!arms[i].pinned) continue;
        const S = this.shoulder[i], w = arms[i].pos, ex = w.x - S.x - g.x, ey = w.y - S.y - g.y, ez = w.z - S.z - g.z, d = Math.hypot(ex, ey, ez);
        if (d > ARM_REACH) { const k = 1 - ARM_REACH / d; g.x += ex * k; g.y += ey * k; g.z += ez * k; }
      }
      keepWithin(ORIGIN, g, 0, 0.2);
      for (const p of this.trunkJoints) { p.x += g.x; p.y += g.y; p.z += g.z; }
    }

    // both holds out of span: the shoulder leaves the chest rather than stretch the arm
    keepArmLength(i, arm) {
      const S = this.shoulder[i], w = arm.pos, vel = arm.vel;
      if (arm.pinned) { keepWithin(w, S, 0.12, ARM_REACH); return; }
      if (!keepWithin(S, w, 0.12, ARM_REACH)) return;
      // a free hand pulled back stops flying outward
      const dx = w.x - S.x, dy = w.y - S.y, dz = w.z - S.z, d = Math.hypot(dx, dy, dz), out = (vel.x * dx + vel.y * dy + vel.z * dz) / d;
      if (out > 0) { vel.x -= (dx / d) * out; vel.y -= (dy / d) * out; vel.z -= (dz / d) * out; }
    }

    // a low hand's elbow points back; overhead, it comes out to the side
    bendElbow(i, w) {
      const R = this.R, F = this.F, over = this.overhead(i, w), out = (i ? 1 : -1) * lerp(0.25, 1.05, over), back = lerp(0.9, 0.25, over);
      bend(this.shoulder[i], w, B.upper, B.fore, R.x * out - F.x * back, lerp(-0.3, -0.55, over), R.z * out - F.z * back, this.elbow[i]);
    }

    // ---------------------------------------------------------------- feet
    planFeet(s) {
      const P = this.pelvis, R = this.R, st = this.stance;
      for (let i = 0; i < 2; i++) { const w = (i ? 1 : -1) * B.hipW; put(this.hip[i], P.x + R.x * w, P.y + R.y * w, P.z + R.z * w); }
      this.kneeFwd = 1; this.kneeOut = 0.12; this.kneeUp = 0.1;
      if (this.snap) this.resetFeet();
      if (st !== 'ground' && st !== 'wallrun') for (const f of this.feet) this.leaveGait(f);
      if (st === 'mantle') this.feetMantle(s);
      else if (st === 'hang') this.feetHang(s);
      else if (st === 'wallrun') this.feetWall(s);
      else if (st === 'ground') this.feetGround(s);
      else this.feetAir(s);
      // a stance that left a foot planted out of the leg's reach: it comes off rather than be drawn where it is not
      for (const f of this.feet) if (f.on && f.lost) this.free(f, f.x, f.y, f.z);
    }

    // nothing carries over: each foot starts under its hip, pointing ahead
    resetFeet() {
      for (let i = 0; i < 2; i++) {
        const f = this.feet[i], H = this.hip[i];
        put(f, H.x, H.y - 0.8, H.z); put(f.vel, 0, 0, 0); put(f.to, f.x, f.y, f.z);
        f.on = false; f.u = 1; f.kind = ''; f.held = false;
        this.pointFootFlat(f, this.faceX, this.faceZ, 0);
      }
    }

    step(f, p, dur, lift) {
      put(f.from, f.x, f.y, f.z); put(f.to, p.x, p.y, p.z);
      f.u = 0; f.u0 = 0; f.dur = dur; f.lift = lift; f.on = false; f.paced = false;
    }

    free(f, x, y, z) {
      if (stepping(f)) f.u = 1;
      f.on = false; f.paced = false; f.held = false; f.kind = ''; put(f.to, x, y, z);
    }

    plant(f) { f.on = true; put(f.vel, 0, 0, 0); }

    leaveGait(f) {
      f.held = false;
      if (!f.paced) return;
      f.paced = false; if (stepping(f)) f.u = 1;
    }

    // toes along h, on a surface facing m, heel raised
    pointFoot(f, hx, hy, hz, mx, my, mz, heel) {
      const l = Math.hypot(hx, hy, hz);
      put(f.toesTo, hx / l, hy / l, hz / l); put(f.upTo, mx, my, mz); f.heelTo = heel;
    }

    pointFootFlat(f, hx, hz, heel) { this.pointFoot(f, hx, 0, hz, 0, 1, 0, heel); }

    pointToesOut(f, heel) {
      const k = f.side * 0.12;
      this.pointFootFlat(f, this.faceX - this.faceZ * k, this.faceZ + this.faceX * k, heel);
    }

    // which part of the two-step cycle foot i is at: the one that came down last is at its start
    footPhase(i) { return (i === (this.stepN & 1) ? 0 : 0.5) + this.stridePhase / 2; }

    // a gait foot: planted while ph < duty, then swung to p. True while swinging
    pace(f, ph, p, lift) {
      const swinging = ph >= this.duty && !f.held;
      if (swinging) this.swingInTime(f, (ph - this.duty) / (1 - this.duty), p, lift);
      else this.comeDown(f);
      return swinging;
    }

    comeDown(f) {
      if (!stepping(f)) f.on = true;
      else if (f.paced) f.dur = 0.08; // called down in mid-swing: it comes down fast, not at once
      f.paced = false;
    }

    // up: how far through its swing the gait has it. A swing begun late starts from there
    swingInTime(f, up, p, lift) {
      if (!stepping(f) || !f.paced) { this.step(f, p, 1, lift); f.u0 = Math.min(up, 0.9); } // a step in flight is taken over from where it is
      f.paced = true; put(f.to, p.x, p.y, p.z);
      f.u = Math.max(f.u, (up - f.u0) / (1 - f.u0));
    }

    // where a foot aimed at (x, z) can stand: there, or nearer the body, or back on what the player stands on
    footing(pl, E, x, z, out) {
      const gy = pl.pos.y;
      for (let i = 0; i < 3; i++) {
        const k = i / 2, px = x + (E.x - x) * k, pz = z + (E.z - z) * k, t = pl.world.raycast(px, gy + 0.5, pz, 0, -0.9, 0);
        if (t > 0 && t <= 1) return put(out, px, gy + 0.5 - 0.9 * t, pz);
      }
      for (const b of pl.world.query(E.x - 0.3, gy - 0.05, E.z - 0.3, E.x + 0.3, gy + 0.02, E.z + 0.3, this._under)) {
        if (!b.thin && Math.abs(b.y1 - gy) < 0.03) return put(out, clamp(x, b.x0 + 0.04, b.x1 - 0.04), gy, clamp(z, b.z0 + 0.04, b.z1 - 0.04));
      }
      return put(out, x, gy, z);
    }

    feetGround(s) {
      const pl = s.player, E = s.eye, moving = this.speed > 0.6;
      if (pl.sliding) { this.feetSlide(pl, E); return; }
      this.kneeUp = lerp(0.1, 0.9, this.crouch); // crouched, the knees come up rather than go through the floor
      for (let i = 0; i < 2; i++) {
        const f = this.feet[i], ph = this.footPhase(i);
        if (isFree(f) && (!moving || ph < this.duty)) this.plant(this.footing(pl, E, f.x, f.z, f));
        if (moving) this.walkFoot(f, ph, pl, E); else this.standFoot(f, this.feet[1 - i], pl, E);
        f.kind = 'top';
      }
    }

    // down on one hip: the right leg out ahead, the left folded under
    feetSlide(pl, E) {
      const Fx = this.faceX, Fz = this.faceZ, Rx = -Fz, Rz = Fx;
      for (const f of this.feet) {
        const right = f.side > 0, a = right ? 0.78 : 0.4;
        this.free(f, E.x + Fx * a + Rx * f.side * 0.09, pl.pos.y + (right ? 0.05 : 0.02), E.z + Fz * a + Rz * f.side * 0.09);
        this.pointFootFlat(f, Fx, Fz, right ? -0.5 : 0.2);
      }
      this.kneeUp = 0.9; this.kneeOut = 0.3;
    }

    walkFoot(f, ph, pl, E) {
      const v = pl.vel, sp = this.speed, run = this.runK, ux = v.x / sp, uz = v.z / sp, Rx = -this.faceZ, Rz = this.faceX;
      const landIn = (2 * (1 - ph) * this.strideLen) / sp, halfStance = lerp(0.1, 0.055, run), t = this._spot;
      const sx = E.x + ux * this.travel * 0.42 + Rx * f.side * halfStance, sz = E.z + uz * this.travel * 0.42 + Rz * f.side * halfStance;
      const leftBehind = !stepping(f) && (E.x - f.x) * ux + (E.z - f.z) * uz > this.travel * 0.5, back = 2 * this.strideLen * ph;
      if (f.lost || leftBehind) f.held = false; // the body has set off: it does not wait for its turn
      if (f.lost && ph < this.duty) this.step(f, this.footing(pl, E, sx - ux * back, sz - uz * back, t), 0.12, 0.05); // to where the gait would have it by now
      this.footing(pl, E, sx + v.x * landIn, sz + v.z * landIn, t);
      const swinging = this.pace(f, ph, t, 0.09 + 0.2 * run);
      if (swinging) this.pointToesOut(f, lerp(0.95, -0.25, smoothstep(0.3, 0.9, f.u)) * (0.35 + 0.65 * run));
      else f.heelTo = 0.55 * smoothstep(0.5, 1, ph / this.duty); // it rolls onto its toes as the hips pass over
    }

    standFoot(f, other, pl, E) {
      const Fx = this.faceX, Fz = this.faceZ, t = this.footing(pl, E, E.x - Fz * f.side * 0.1, E.z + Fx * f.side * 0.1, this._spot);
      const far = Math.hypot(f.x - t.x, f.z - t.z), astray = far > 0.12 || f.toes.x * Fx + f.toes.z * Fz < 0.75;
      f.heelTo = 0;
      if (stepping(f)) this.endStrideAt(f, t);
      else if (f.lost || (other.on && astray)) this.stepUnderHip(f, t, far > 0.45 ? 0.12 : 0.2); // one at a time if the leg can wait
    }

    // caught mid-stride as the body stops: the swing ends under the hip, on the clock
    endStrideAt(f, t) { f.paced = false; f.dur = Math.min(f.dur, 0.2); put(f.to, t.x, t.y, t.z); f.held = true; }

    stepUnderHip(f, t, dur) { this.step(f, t, dur, 0.06); f.held = true; this.pointToesOut(f, 0); }

    // airborne: one knee drives the jump; in a fall both feet reach for the ground
    feetAir(s) {
      const pl = s.player, rise = this.rise, fall = this.fall, t = s.time;
      const Fx = this.faceX, Fz = this.faceZ, Rx = -Fz, Rz = Fx, lastDown = this.stepN & 1;
      for (let i = 0; i < 2; i++) {
        const f = this.feet[i], H = this.hip[i], drive = i !== lastDown;
        const fw = 0.05 + rise * (drive ? 0.3 : -0.22) + noise1(t * 3.1 + f.side * 4) * 0.1 * fall;
        const dn = 0.8 - rise * (drive ? 0.3 : 0.02) + 0.04 * fall + noise1(t * 2.6 + f.side * 7 + 2) * 0.05 * fall;
        const sd = f.side * (0.02 + 0.07 * fall);
        // never below where the simulation has the feet
        this.free(f, H.x + Fx * fw + Rx * sd, Math.max(H.y - dn, pl.pos.y), H.z + Fz * fw + Rz * sd);
        this.pointFootFlat(f, Fx, Fz, 0.3 + 0.5 * rise * (drive ? 0.3 : 1) - 0.45 * fall);
      }
    }

    dangle(f, H, nx, nz) {
      this.free(f, H.x - nx * 0.03 + nz * f.side * 0.02, H.y - 0.8, H.z - nz * 0.03 - nx * f.side * 0.02);
      this.pointFootFlat(f, -nx, -nz, 0.6);
    }

    // toes on the wall in front of a leg, where a bent knee would put them. Fills this._spot
    findSmear(pl, H, nx, nz, lat) {
      const y = H.y - 0.64 + clamp(pl.vel.y * 0.1, -0.12, 0.14), hd = H.x * nx + H.z * nz + 0.02;
      const ox = nx * hd + nz * lat, oz = nz * hd - nx * lat;
      const t = pl.world.raycast(ox, y, oz, -nx * 0.8, 0, -nz * 0.8);
      if (t > 1) return false;
      const d = 0.8 * t - 0.012;
      put(this._spot, ox - nx * d, y, oz - nz * d);
      return Math.hypot(d - 0.1, 0.64) < B.leg - 0.04;
    }

    // the best of the tops the simulation counts as footholds: nearest where the foot wants to be. Fills this._spot
    findFoothold(other, H, tops, nx, nz, lat, side) {
      const p = this._try, taken = standsAt(other);
      let best = 1e9;
      for (const b of tops) {
        const aside = this.toesOnTop(b, H, nx, nz, lat, side, p), score = aside * 1.3 + Math.abs(H.y - 0.66 - p.y);
        if (score >= best || !this.legCanStandAt(H, p, nx, nz)) continue;
        if (other.kind && gap(p, taken) < 0.14) continue;
        best = score; put(this._spot, p.x, p.y, p.z);
      }
      return best < 1e9;
    }

    // toes on the lip, or under the hip when the top runs back that far. Returns how far along the wall that is from lat
    toesOnTop(b, H, nx, nz, lat, side, out) {
      const rx = nz, rz = -nx, hd = H.x * nx + H.z * nz, hl = H.x * rx + H.z * rz, { c0, c1, l0, l1 } = alongWall(b, nx, nz, this._span);
      const cd = clamp(hd - 0.1, Math.min(c0 + 0.02, (c0 + c1) / 2), c1 - Math.min(0.045, (c1 - c0) / 2));
      const m = Math.min(0.04, (l1 - l0) / 2), down = H.y - b.y1 - B.ankle, fwd = hd - cd - 0.1;
      let cl = clamp(lat, l0 + m, l1 - m);
      // a top close under the hip: the foot goes out to its side, far enough for the leg to fold
      const room = 0.34 * 0.34 - down * down - fwd * fwd;
      if (room > (cl - hl) * (cl - hl)) cl = clamp(hl + side * Math.sqrt(room), l0 + m, l1 - m);
      put(out, nx * cd + rx * cl, b.y1, nz * cd + rz * cl);
      return Math.abs(cl - lat);
    }

    // within reach on tiptoe, and far enough under the hip for the leg to fold
    legCanStandAt(H, p, nx, nz) {
      const d = legSpan(H, p, nx, nz), down = H.y - p.y - B.ankle, level = Math.sqrt(Math.max(0, d * d - down * down));
      return Math.hypot(level, down - 0.07) <= B.leg - 0.03 && d >= 0.3 && p.y <= H.y - 0.15;
    }

    feetHang(s) {
      const pl = s.player, E = s.eye, nx = pl.hn.x, nz = pl.hn.z, tops = this._tops;
      tops.length = 0;
      if (pl.feet === 'ledge' || pl.feet === 'ground') pl.footTops(nx, nz, E.x, E.y, E.z, tops);
      this.kneeFwd = 0.45; this.kneeOut = 0.9; this.kneeUp = 0.25; // knees out to the sides, off the wall
      for (let i = 0; i < 2; i++) {
        const f = this.feet[i], lat = E.x * nz - E.z * nx + f.side * 0.13;
        if (pl.feet === 'none') this.dangle(f, this.hip[i], nx, nz);
        else this.keepOrFindFooting(i, pl, tops, nx, nz, lat);
      }
    }

    // a foot keeps its footing while that serves, then looks for the next: a foothold, else a smear, else it dangles
    keepOrFindFooting(i, pl, tops, nx, nz, lat) {
      const f = this.feet[i], o = this.feet[1 - i], H = this.hip[i], serves = this.footingServes(f, H, tops, nx, nz, lat);
      // smearing beside a foothold: take it once the other foot is down. Each foot looks every 16th frame, in turn
      const better = serves && f.kind === 'smear' && tops.length > 0 && !stepping(o) && (this.frame + i * 8) % 16 === 0 && this.findFoothold(o, H, tops, nx, nz, lat, f.side);
      if (serves && !better) return;
      if (!better && hasFooting(f) && stepping(o)) return; // one foot at a time
      if (better || (tops.length > 0 && this.findFoothold(o, H, tops, nx, nz, lat, f.side))) this.stepOnto(f, 'top', nx, nz);
      else if (this.findSmear(pl, H, nx, nz, lat)) this.stepOnto(f, 'smear', nx, nz);
      else this.dangle(f, H, nx, nz);
    }

    footingServes(f, H, tops, nx, nz, lat) {
      const p = standsAt(f), d = legSpan(H, p, nx, nz), stillThere = f.kind === 'smear' || (f.kind === 'top' && tops.length > 0);
      return hasFooting(f) && stillThere && d > 0.28 && p.y < H.y - 0.12 && Math.abs(p.x * nz - p.z * nx - lat) < 0.4;
    }

    // to this._spot, toes turned out: flat on a top, or up the wall on a smear
    stepOnto(f, kind, nx, nz) {
      const t = this._spot, rx = nz, rz = -nx, k = f.side * 0.42, ck = Math.cos(k), sk = Math.sin(k);
      this.step(f, t, 0.17, 0.07); f.kind = kind;
      if (kind === 'top') this.pointFootFlat(f, -nx * ck + rx * sk, -nz * ck + rz * sk, -0.1);
      else this.pointFoot(f, rx * sk, ck, rz * sk, nx, 0, nz, 0.8);
    }

    // mantling: toes smear under the edge; the right foot goes for the lip, then the left
    feetMantle(s) {
      const pl = s.player, m = pl.mt, nx = m.nx, nz = m.nz, rx = nz, rz = -nx, P = this.pelvis;
      this.kneeFwd = 0.6; this.kneeOut = 0.7; this.kneeUp = 0.4;
      for (let i = 0; i < 2; i++) {
        const f = this.feet[i], H = this.hip[i], hipsClearLip = P.y > m.py + (f.side > 0 ? 0.06 : 0.3);
        if (f.kind === 'lip' || hipsClearLip) this.footToLip(f, H, m);
        else this.smearUnderEdge(f, H, pl, nx, nz, P.x * rx + P.z * rz + f.side * 0.13);
      }
    }

    smearUnderEdge(f, H, pl, nx, nz, lat) {
      if (f.kind === 'smear' && hasFooting(f) && legSpan(H, standsAt(f), nx, nz) > 0.3) return;
      if (!this.findSmear(pl, H, nx, nz, lat)) { this.dangle(f, H, nx, nz); return; }
      this.step(f, this._spot, 0.14, 0.06); f.kind = 'smear';
      this.pointFoot(f, 0, 1, 0, nx, 0, nz, 0.8);
    }

    // it lands where the body is headed, else just inside the edge; while the leg reaches neither, it waits over the lip
    footToLip(f, H, m) {
      const nx = m.nx, nz = m.nz, rx = nz, rz = -nx, t = this._spot, reach = LEG_REACH - 0.02, fromLip = f.kind === 'lip';
      if (fromLip && hasFooting(f)) return;
      put(t, m.ex + rx * f.side * 0.1, m.py, m.ez + rz * f.side * 0.1);
      if (legSpan(H, t, nx, nz) > reach) put(t, m.px - nx * 0.1 + rx * f.side * 0.15, m.py, m.pz - nz * 0.1 + rz * f.side * 0.15);
      if (legSpan(H, t, nx, nz) > reach) this.free(f, t.x, t.y + 0.05, t.z);
      else this.step(f, t, fromLip ? 0.1 : 0.2, fromLip ? 0.04 : 0.13);
      f.kind = 'lip';
      this.pointFootFlat(f, -nx, -nz, 0);
    }

    // running along a wall: the same gait as on the ground, laid on the wall beside the body
    feetWall(s) {
      const pl = s.player, w = pl.wr, v = pl.vel, E = s.eye, along = Math.max(1, v.x * w.ax + v.z * w.az), hl = Math.hypot(1, 0.3);
      this.kneeFwd = 0.8; this.kneeOut = -0.5 * w.side; this.kneeUp = 0.5;
      for (let i = 0; i < 2; i++) {
        const f = this.feet[i], ph = this.footPhase(i), landIn = (2 * (1 - ph) * this.strideLen) / along, t = this._spot;
        const y = pl.pos.y + 0.34 + v.y * landIn * 0.5 + (i ? 0.06 : -0.06), wx = w.plane + w.nx * 0.012, wz = w.plane + w.nz * 0.012;
        const onWall = (x, z, ahead) => put(t, w.nx !== 0 ? wx : x + w.ax * ahead, y, w.nz !== 0 ? wz : z + w.az * ahead);
        if (isFree(f) && i === (this.stepN & 1)) { onWall(f.x, f.z, 0); f.x = t.x; f.z = t.z; this.plant(f); }
        if (f.lost && ph < this.duty) this.step(f, onWall(E.x, E.z, 0.24 - 2 * this.strideLen * ph), 0.1, 0.05); // to where the gait would have it by now
        onWall(E.x, E.z, along * landIn + 0.24);
        if (this.pace(f, ph, t, 0.14) || f.kind !== 'wall') this.pointFoot(f, w.ax / hl, 0.3 / hl, w.az / hl, w.nx, 0, w.nz, 0.15);
        f.kind = 'wall';
      }
    }

    // ---------------------------------------------------------------- legs
    solveLeg(dt, i) {
      const f = this.feet[i], H = this.hip[i], A = this.ankle[i];
      this.moveFoot(f, dt);
      this.turnFoot(f, dt);
      this.raiseHeelToReach(i);
      f.lost = keepWithin(H, A, 0.2, LEG_REACH) && f.on; // too far or too near: drawn off where it stood, for the frame until it steps
      this.bendKnee(i);
    }

    moveFoot(f, dt) {
      if (this.snap) this.arriveAtOnce(f);
      else if (stepping(f)) this.swingThroughStep(f, dt);
      else if (!f.on) this.trailUnderHip(f, dt);
    }

    arriveAtOnce(f) {
      if (!f.on) put(f, f.to.x, f.to.y, f.to.z);
      if (stepping(f)) { f.u = 1; f.on = true; }
      put(f.toes, f.toesTo.x, f.toesTo.y, f.toesTo.z); put(f.up, f.upTo.x, f.upTo.y, f.upTo.z); f.heel = f.heelTo;
    }

    swingThroughStep(f, dt) {
      if (!f.paced) f.u = Math.min(1, f.u + dt / f.dur);
      const e = smoothstep(0, 1, f.u), arc = Math.sin(Math.PI * Math.pow(f.u, 0.8)) * f.lift, a = f.from, b = f.to, m = f.upTo;
      put(f, lerp(a.x, b.x, e) + m.x * arc, lerp(a.y, b.y, e) + m.y * arc, lerp(a.z, b.z, e) + m.z * arc);
      if (!stepping(f)) this.plant(f);
    }

    trailUnderHip(f, dt) {
      this.rideWithEye(f, f.vel, 1, 0.35);
      spring3(f, f.vel, f.to.x, f.to.y, f.to.z, 14, 0.6, dt);
      if (f.y < this.groundY) { f.y = this.groundY; f.vel.y = Math.max(f.vel.y, 0); }
    }

    // it turns to how it was last told to lie
    turnFoot(f, dt) {
      const k = 1 - Math.exp(-16 * dt), n = f.up, d = f.toes, m = f.upTo, h = f.toesTo;
      f.heel += (f.heelTo - f.heel) * (1 - Math.exp(-18 * dt));
      if (k <= 0) return;
      n.x += (m.x - n.x) * k; n.y += (m.y - n.y) * k; n.z += (m.z - n.z) * k;
      let l = Math.hypot(n.x, n.y, n.z) || 1;
      n.x /= l; n.y /= l; n.z /= l;
      d.x += (h.x - d.x) * k; d.y += (h.y - d.y) * k; d.z += (h.z - d.z) * k;
      const q = d.x * n.x + d.y * n.y + d.z * n.z;
      d.x -= n.x * q; d.y -= n.y * q; d.z -= n.z * q;
      l = Math.hypot(d.x, d.y, d.z);
      if (l < 1e-4) put(d, h.x, h.y, h.z); else { d.x /= l; d.y /= l; d.z /= l; }
    }

    // a foot as drawn with its heel raised by b: its heading, the way its sole faces, and its ankle
    layFoot(i, b) {
      const f = this.feet[i], d = f.toes, m = f.up, t = this.toe[i], n = this.sole[i], cb = Math.cos(b), sb = Math.sin(b);
      put(t, d.x * cb - m.x * sb, d.y * cb - m.y * sb, d.z * cb - m.z * sb);
      put(n, m.x * cb + d.x * sb, m.y * cb + d.y * sb, m.z * cb + d.z * sb);
      put(this.ankle[i], f.x - t.x * B.ball + n.x * B.ankle, f.y - t.y * B.ball + n.y * B.ankle, f.z - t.z * B.ball + n.z * B.ankle);
    }

    // a planted foot turns about its toes, heel rising, as far as brings the ankle within the leg's reach
    raiseHeelToReach(i) {
      const f = this.feet[i], tooFar = (heel) => { this.layFoot(i, heel); return gap(this.hip[i], this.ankle[i]) > LEG_REACH; };
      let lo = f.heel, hi = lo;
      while (tooFar(hi) && f.on && hi < f.heel + 1.2) { lo = hi; hi += 0.2; }
      if (hi === lo || tooFar(hi)) return; // flat will do, or no raise will
      for (let n = 0; n < 4; n++) { const mid = (lo + hi) / 2; if (tooFar(mid)) lo = mid; else hi = mid; }
      this.layFoot(i, hi);
    }

    // knees turn to where they are asked to point, so a change of stance does not snap them
    turnKnees(dt) {
      const n = this.kneeNow, k = this.snap ? 1 : 1 - Math.exp(-14 * dt);
      n.fwd += (this.kneeFwd - n.fwd) * k; n.out += (this.kneeOut - n.out) * k; n.up += (this.kneeUp - n.up) * k;
    }

    // a knee that would point through the floor swings out to its side instead, as far as clears it
    bendKnee(i) {
      const f = this.feet[i], n = this.kneeNow, Fx = this.faceX, Fz = this.faceZ, floor = this.groundY + 0.05;
      const sx = -Fz * f.side, sz = Fx * f.side, px = Fx * n.fwd + sx * n.out + f.toes.x * 0.3, pz = Fz * n.fwd + sz * n.out + f.toes.z * 0.3;
      const kneeY = (out) => bend(this.hip[i], this.ankle[i], B.thigh, B.shin, lerp(px, sx, out), lerp(n.up, 0, out), lerp(pz, sz, out), this.knee[i]).y;
      if (kneeY(0) >= floor) return;
      let lo = 0, hi = 1;
      for (let k = 0; k < 8; k++) { const mid = (lo + hi) / 2; if (kneeY(mid) < floor) lo = mid; else hi = mid; }
      kneeY(hi);
    }
  }

  PA.Body = Body;
})(typeof globalThis !== 'undefined' ? globalThis : this);
