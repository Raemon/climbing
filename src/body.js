// body.js — the body under the eye: its proportions, where the hips and feet go, shoulders, and limbs that keep their length. Pure.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;
  const T = PA.TUNE;

  // A figure 1.75 m tall, built around the eye, shoulders and reach the simulation already climbs with.
  const B = (PA.BODY = {
    eyeFwd: 0.085, neck: T.shoulderDrop - 0.03, collar: 0.03, shoulderW: T.shoulderW, shrug: 0.14,
    upper: 0.36, fore: 0.32, hipW: 0.09, thigh: 0.45, shin: 0.41, ankle: 0.07, ball: 0.13,
  });
  B.arm = B.upper + B.fore; B.leg = B.thigh + B.shin;
  B.spine = T.eyeStand - B.neck - B.leg - B.ankle; // standing straight puts the eye where the simulation has it

  const v3 = (x, y, z) => ({ x: x || 0, y: y || 0, z: z || 0 });
  const put = (o, x, y, z) => { o.x = x; o.y = y; o.z = z; return o; };
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

  // the joint between two bones running a → c, bent toward (px, py, pz). c must be within their reach.
  function bend(a, c, la, lb, px, py, pz, out) {
    let dx = c.x - a.x, dy = c.y - a.y, dz = c.z - a.z;
    const d = Math.max(Math.hypot(dx, dy, dz), 1e-5);
    dx /= d; dy /= d; dz /= d;
    const a0 = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - a0 * a0));
    const k = px * dx + py * dy + pz * dz;
    px -= dx * k; py -= dy * k; pz -= dz * k;
    let l = Math.hypot(px, py, pz);
    if (l < 1e-4) { px = dy; py = -dx; pz = 0; l = Math.hypot(px, py) || 1; if (l === 1) px = 1; } // the pole lies along the limb
    return put(out, a.x + dx * a0 + (px / l) * h, a.y + dy * a0 + (py / l) * h, a.z + dz * a0 + (pz / l) * h);
  }

  // bring c onto the shell around a, between lo and hi away. Returns true if it had to move.
  function within(a, c, lo, hi) {
    const dx = c.x - a.x, dy = c.y - a.y, dz = c.z - a.z, d = Math.hypot(dx, dy, dz);
    if (d >= lo && d <= hi) return false;
    if (d < 1e-6) { c.y = a.y - lo; return true; }
    const k = (d < lo ? lo : hi) / d;
    put(c, a.x + dx * k, a.y + dy * k, a.z + dz * k);
    return true;
  }

  function springTo(p, v, x, y, z, omega, zeta, dt) {
    const f = 1 + 2 * dt * zeta * omega, hoo = dt * omega * omega, hhoo = dt * hoo, di = 1 / (f + hhoo);
    const nx = (f * p.x + dt * v.x + hhoo * x) * di, ny = (f * p.y + dt * v.y + hhoo * y) * di, nz = (f * p.z + dt * v.z + hhoo * z) * di;
    v.x = (v.x + hoo * (x - p.x)) * di; v.y = (v.y + hoo * (y - p.y)) * di; v.z = (v.z + hoo * (z - p.z)) * di;
    p.x = nx; p.y = ny; p.z = nz;
  }

  // A foot is known by the ball it stands on. It is planted (fixed in the world), mid-step (from → to), or free
  // (in the air, following the hips). Its heading and the surface under it say how the rest of the foot lies.
  const newFoot = (s) => ({
    s, x: 0, y: 0, z: 0, v: v3(), on: false, kind: '', held: false, wrap: -1,
    u: 1, u0: 0, dur: 0.2, lift: 0.08, paced: false, fx: 0, fy: 0, fz: 0, tx: 0, ty: 0, tz: 0,
    dx: 0, dy: 0, dz: -1, nx: 0, ny: 1, nz: 0, pitch: 0, // as it lies now: toes, sole, heel raised
    hx: 0, hy: 0, hz: -1, mx: 0, my: 1, mz: 0, pt: 0, // as it is turning to lie
  });

  class Body {
    constructor() {
      const two = () => [v3(), v3()];
      // joints, in the world: the base of the neck, the middle of the hips and of the head; each shoulder (and where it
      // rests on the chest), elbow, hip, knee and ankle. give: how far the whole body has moved toward hands it could not reach.
      this.neck = v3(); this.pelvis = v3(); this.head = v3(); this.give = v3();
      this.sh = two(); this.rest = two(); this.el = two(); this.hip = two(); this.knee = two(); this.ank = two();
      this.toe = two(); this.sole = two(); // each foot's heading and the way its sole faces, heel-lift included
      this.F = v3(0, 0, -1); this.R = v3(1, 0, 0); this.U = v3(0, 1, 0); // the chest: ahead, to its right, up the spine
      this.feet = [newFoot(-1), newFoot(1)];
      this.hc = v3(); this.hv = v3(); // the hips before the body gives to its hands, and how they are moving
      this.dE = v3(); this.dV = v3(); this.vE = v3(); this.eLast = v3(); // the eye since last frame: how far it moved, how its velocity changed
      this.live = false; this.snap = true; // snap: the eye jumped (or this is the first frame), so nothing carries over
      this.headYaw = 0; this.headPitch = 0;
      // the gait: footfalls counted, how far through this stride (0…1) and its length, the share of a foot's cycle spent
      // on the ground, how far it passes under the hips there, and how much of a run this is (0…1)
      this.stepN = 0; this.strideLast = 0; this.s = 0; this.sl = 1; this.duty = 0.3; this.travel = 0.5; this.runK = 0;
      this.fx = 0; this.fz = -1; this.sp = 0; this.frame = 0; // the way the body faces on the ground, its ground speed, frames solved
      this.kf = 1; this.ko = 0.1; this.ku = 0.1; // where the knees point: ahead, out to the sides, up
      this.given = [this.neck, this.pelvis, this.head, this.sh[0], this.sh[1], this.rest[0], this.rest[1]]; // what give moves
      this._q = []; this._tops = []; this._t = v3(); this._hit = {};
    }

    // ---------------------------------------------------------------- the trunk
    // c: { player, eye, yaw, pitch, bodyYaw, time }. Leaves the neck, hips and resting shoulders where the eye puts them.
    begin(dt, c) {
      const pl = c.player, E = c.eye, dE = this.dE, dV = put(this.dV, 0, 0, 0), v = pl.vel, mode = pl.mode;
      this.frame++;
      // how the eye moved: what is not planted rides with it, and feels its changes of speed
      put(dE, E.x - this.eLast.x, E.y - this.eLast.y, E.z - this.eLast.z); put(this.eLast, E.x, E.y, E.z);
      this.snap = !this.live || dE.x * dE.x + dE.y * dE.y + dE.z * dE.z > 1; this.live = true;
      if (this.snap) { put(dE, 0, 0, 0); put(this.vE, 0, 0, 0); }
      else if (dt > 1e-5) {
        const ex = dE.x / dt, ey = dE.y / dt, ez = dE.z / dt;
        put(dV, ex - this.vE.x, ey - this.vE.y, ez - this.vE.z); put(this.vE, ex, ey, ez);
        const l = Math.hypot(dV.x, dV.y, dV.z); if (l > 9) put(dV, dV.x * 9 / l, dV.y * 9 / l, dV.z * 9 / l);
      }
      const Fx = (this.fx = -Math.sin(c.bodyYaw)), Fz = (this.fz = -Math.cos(c.bodyYaw));
      const grounded = pl.onGround && mode === 'loco', sp = (this.sp = Math.hypot(v.x, v.z));

      // the stride the simulation counts footsteps by: each time it wraps, a foot has come down
      if (pl.stride < this.strideLast - 1e-6 && (grounded || mode === 'wallrun')) this.stepN++;
      this.strideLast = pl.stride;
      const sl = (this.sl = mode === 'wallrun' ? 1.05 : pl.crouched ? 0.55 : 0.85 + sp * 0.13), s = (this.s = clamp(pl.stride / sl, 0, 1));
      const running = grounded && !pl.sliding && !pl.crouched ? clamp(sp / T.sprintSpeed, 0, 1) : 0;
      this.runK += (running - this.runK) * (1 - Math.exp(-10 * dt));
      this.travel = pl.crouched ? 0.46 : lerp(0.5, 0.82, this.runK); // how far a planted foot passes under the hips
      const duty = (this.duty = mode === 'wallrun' ? 0.3 : clamp(this.travel / (2 * sl), 0.18, 0.62));
      // legs only reach the ground ahead and behind from lower hips: in a run the body rides below the eye and bounces
      const ride = -(0.05 + 0.028 * Math.cos(2 * Math.PI * (s - duty))) * this.runK;

      // the head turns as far as a neck lets it toward where the eye looks, and tips forward to look down: the eye
      // stays where it is, so the neck goes back from under it
      const hy = (this.headYaw = c.bodyYaw + clamp(PA.angDiff(c.bodyYaw, c.yaw), -1.25, 1.25)), ef = B.eyeFwd + 0.1 * smoothstep(0.2, 1.3, -c.pitch);
      this.headPitch = c.pitch * 0.7;
      put(this.head, E.x + Math.sin(hy) * 0.075, E.y + 0.035 + ride, E.z + Math.cos(hy) * 0.075);
      const N = put(this.neck, E.x + Math.sin(hy) * ef, E.y - B.neck + ride, E.z + Math.cos(hy) * ef);

      // where the hips sit out from under the neck
      let ox = -Fx * 0.03, oz = -Fz * 0.03, len = B.spine, floor = -1e9;
      if (mode === 'mantle' && pl.mt) { const m = pl.mt, k = 0.2 * Math.sin(Math.PI * clamp(m.t / m.dur, 0, 1)); ox = m.nx * k; oz = m.nz * k; }
      else if (mode === 'hang') { const k = pl.feet === 'none' ? 0 : 0.07; ox = pl.hn.x * k; oz = pl.hn.z * k; }
      else if (mode === 'wallrun' && pl.wr) { ox = -pl.wr.nx * 0.06; oz = -pl.wr.nz * 0.06; }
      else if (grounded) {
        // the lower the eye, the further the hips go back; in a slide they lead
        const k = clamp((T.eyeStand - (E.y - pl.pos.y)) / (T.eyeStand - T.eyeCrouch), 0, 1.5);
        const back = pl.sliding ? -0.12 : 0.24 * Math.min(k, 1);
        ox = -Fx * back - v.x * 0.012; oz = -Fz * back - v.z * 0.012;
        len -= 0.05 * Math.min(k, 1); floor = pl.pos.y + 0.22;
      }
      let drop = Math.sqrt(Math.max(1e-4, len * len - ox * ox - oz * oz));
      if (N.y - drop < floor) {
        // no room under the neck: they go out along the ground instead
        drop = clamp(N.y - floor, 0.02, len);
        const h = Math.sqrt(len * len - drop * drop), o = Math.hypot(ox, oz);
        if (o > 1e-4) { ox *= h / o; oz *= h / o; } else { ox = -Fx * h; oz = -Fz * h; }
      }
      const P = this.hc, pv = this.hv;
      if (this.snap) { put(P, N.x + ox, N.y - drop, N.z + oz); put(pv, 0, 0, 0); }
      else {
        P.x += dE.x; P.y += dE.y; P.z += dE.z; pv.x -= dV.x * 0.5; pv.y -= dV.y * 0.5; pv.z -= dV.z * 0.5;
        springTo(P, pv, N.x + ox, N.y - drop, N.z + oz, 15, 0.75, dt);
      }
      // the spine keeps its length, and the hips stay below the neck
      { const dx = P.x - N.x, dy = Math.min(P.y - N.y, -0.02), dz = P.z - N.z, k = len / Math.hypot(dx, dy, dz); put(P, N.x + dx * k, N.y + dy * k, N.z + dz * k); }

      const U = put(this.U, (N.x - P.x) / len, (N.y - P.y) / len, (N.z - P.z) / len), R = this.R;
      { const k = -Fz * U.x + Fx * U.z; put(R, -Fz - U.x * k, -U.y * k, Fx - U.z * k); const l = Math.hypot(R.x, R.y, R.z); put(R, R.x / l, R.y / l, R.z / l); }
      put(this.F, U.y * R.z - U.z * R.y, U.z * R.x - U.x * R.z, U.x * R.y - U.y * R.x);
      for (let i = 0; i < 2; i++) { const w = (i ? 1 : -1) * B.shoulderW; put(this.rest[i], N.x + R.x * w - U.x * B.collar, N.y + R.y * w - U.y * B.collar, N.z + R.z * w - U.z * B.collar); }

      put(this.pelvis, P.x, P.y, P.z);
    }

    // ---------------------------------------------------------------- arms, then legs
    // W: the two wrists. pinned[i]: that hand is fixed in the world, and the body must come to it. A free hand that
    // is further than its arm is brought back within reach (and V[i], its velocity, stops carrying it away).
    finish(dt, c, W, pinned, V) {
      const reach = B.arm - 0.004, U = this.U, F = this.F, R = this.R, g = this.give;
      // a shoulder lifts as its hand goes up, then goes after the hand as far as a shoulder can
      for (let i = 0; i < 2; i++) {
        const S = this.sh[i], r = this.rest[i], w = W[i];
        const e = 0.07 * smoothstep(-0.12, 0.4, w.y - r.y);
        put(S, r.x + (U.x + F.x * 0.5) * e, r.y + (U.y + F.y * 0.5) * e, r.z + (U.z + F.z * 0.5) * e);
        const d = gap(S, w);
        if (d > reach) { const k = Math.min(d - reach, B.shrug - e) / d; S.x += (w.x - S.x) * k; S.y += (w.y - S.y) * k; S.z += (w.z - S.z) * k; }
      }
      // a hand on a hold that is still too far: the body gives toward it, and the eye catches up
      const keep = this.snap ? 0 : Math.exp(-14 * dt);
      g.x *= keep; g.y *= keep; g.z *= keep;
      for (let it = 0; it < 4; it++) for (let i = 0; i < 2; i++) {
        if (!pinned[i]) continue;
        const S = this.sh[i], w = W[i], ex = w.x - S.x - g.x, ey = w.y - S.y - g.y, ez = w.z - S.z - g.z, d = Math.hypot(ex, ey, ez);
        if (d > reach) { const k = 1 - reach / d; g.x += ex * k; g.y += ey * k; g.z += ez * k; }
      }
      for (const p of this.given) { p.x += g.x; p.y += g.y; p.z += g.z; }

      for (let i = 0; i < 2; i++) {
        const S = this.sh[i], w = W[i], s = i ? 1 : -1;
        // two holds further apart than the arms span cannot both be kept: the shoulder goes rather than the bone
        if (pinned[i]) within(w, S, 0.12, reach);
        else if (within(S, w, 0.12, reach) && V) {
          const dx = w.x - S.x, dy = w.y - S.y, dz = w.z - S.z, d = Math.hypot(dx, dy, dz), vo = (V[i].x * dx + V[i].y * dy + V[i].z * dz) / d;
          if (vo > 0) { V[i].x -= (dx / d) * vo; V[i].y -= (dy / d) * vo; V[i].z -= (dz / d) * vo; }
        }
        // the elbow of a low hand points back; it comes out to the side as the hand goes overhead
        const over = smoothstep(-0.12, 0.4, w.y - this.rest[i].y), out = s * lerp(0.25, 1.05, over), back = lerp(0.9, 0.25, over);
        bend(S, w, B.upper, B.fore, R.x * out - F.x * back, lerp(-0.3, -0.55, over), R.z * out - F.z * back, this.el[i]);
      }
      this.legs(dt, c);
      this.snap = false;
    }

    legs(dt, c) {
      const pl = c.player, P = this.pelvis, R = this.R, mode = pl.mode;
      for (let i = 0; i < 2; i++) { const w = (i ? 1 : -1) * B.hipW; put(this.hip[i], P.x + R.x * w, P.y + R.y * w, P.z + R.z * w); }
      this.kf = 1; this.ko = 0.12; this.ku = 0.1;
      if (this.snap) for (let i = 0; i < 2; i++) {
        // nothing carries over: each foot starts under its hip, pointing ahead
        const f = this.feet[i], H = this.hip[i];
        put(f, H.x, H.y - 0.8, H.z); put(f.v, 0, 0, 0); f.on = false; f.u = 1; f.kind = ''; f.held = false;
        f.tx = f.x; f.ty = f.y; f.tz = f.z; this.lie(f, this.fx, 0, this.fz, 0, 1, 0, 0);
      }
      if (mode === 'mantle' && pl.mt) this.feetMantle(c);
      else if (mode === 'hang') this.feetHang(c);
      else if (mode === 'wallrun' && pl.wr) this.feetWall(c);
      else if (pl.onGround && mode === 'loco') this.feetGround(c);
      else this.feetAir(c);
      for (let i = 0; i < 2; i++) this.leg(dt, i);
    }

    // ---------------------------------------------------------------- feet
    step(f, x, y, z, dur, lift) {
      f.fx = f.x; f.fy = f.y; f.fz = f.z; f.tx = x; f.ty = y; f.tz = z;
      f.u = 0; f.u0 = 0; f.dur = dur; f.lift = lift; f.on = false; f.paced = false;
    }
    // how a foot should come to lie: toes toward h, sole on a surface facing m, heel raised by pt
    lie(f, hx, hy, hz, mx, my, mz, pt) { const l = Math.hypot(hx, hy, hz); f.hx = hx / l; f.hy = hy / l; f.hz = hz / l; f.mx = mx; f.my = my; f.mz = mz; f.pt = pt; }
    free(f, x, y, z) { if (f.u < 1) f.u = 1; f.on = false; f.paced = false; f.kind = ''; f.tx = x; f.ty = y; f.tz = z; }

    // one foot of a gait: down while its phase is under duty, then through the air to where it will next come down
    pace(f, ph, duty, x, y, z, lift) {
      if (ph < duty || f.held) {
        if (f.u < 1) { f.u = 1; f.x = f.tx; f.y = f.ty; f.z = f.tz; }
        f.on = true; f.paced = false;
        return false;
      }
      const up = (ph - duty) / (1 - duty);
      if (f.on || f.u >= 1) { this.step(f, x, y, z, 1, lift); f.u0 = Math.min(up, 0.9); }
      f.paced = true; f.tx = x; f.ty = y; f.tz = z;
      f.u = Math.max(f.u, (up - f.u0) / (1 - f.u0));
      return true;
    }

    // the top of whatever is under a point near the feet (y if there is nothing)
    floorAt(w, x, z, y) {
      const t = w.raycast(x, y + 0.5, z, 0, -1.1, 0, this._hit);
      return t <= 1 ? y + 0.5 - 1.1 * t : y;
    }

    feetGround(c) {
      const pl = c.player, E = c.eye, w = pl.world, v = pl.vel, sp = this.sp, s = this.s, gy = pl.pos.y;
      const Fx = this.fx, Fz = this.fz, Rx = -Fz, Rz = Fx, run = this.runK;
      if (pl.sliding) {
        // down on one hip: the right leg out ahead, the left folded under
        for (const f of this.feet) {
          const a = f.s > 0 ? 0.78 : 0.4;
          this.free(f, E.x + Fx * a + Rx * f.s * 0.09, gy + (f.s > 0 ? 0.05 : 0.02), E.z + Fz * a + Rz * f.s * 0.09);
          this.lie(f, Fx, 0, Fz, 0, 1, 0, f.s > 0 ? -0.5 : 0.2);
        }
        this.ku = 0.9; this.ko = 0.3;
        return;
      }
      const A = this.stepN & 1, moving = sp > 0.6, ux = moving ? v.x / sp : Fx, uz = moving ? v.z / sp : Fz;
      for (let i = 0; i < 2; i++) {
        const f = this.feet[i], o = this.feet[1 - i], isA = i === A;
        if (f.wrap !== this.stepN) { f.wrap = this.stepN; f.held = false; }
        const ph = isA ? s / 2 : 0.5 + s / 2;
        if (!f.on && f.u >= 1 && (!moving || ph < this.duty)) { f.y = this.floorAt(w, f.x, f.z, gy); f.on = true; put(f.v, 0, 0, 0); } // coming down out of the air
        // toes a little out from the way the body faces
        const hx = Fx + Rx * f.s * 0.12, hz = Fz + Rz * f.s * 0.12;
        if (moving) {
          const tS = ((isA ? 2 - s : 1 - s) * this.sl) / sp, wd = lerp(0.1, 0.055, run);
          const x = E.x + v.x * tS + ux * this.travel * 0.42 + Rx * f.s * wd, z = E.z + v.z * tS + uz * this.travel * 0.42 + Rz * f.s * wd;
          if (this.pace(f, ph, this.duty, x, this.floorAt(w, x, z, gy), z, 0.09 + 0.2 * run)) {
            this.lie(f, hx, 0, hz, 0, 1, 0, lerp(0.95, -0.25, smoothstep(0.3, 0.9, f.u)) * (0.35 + 0.65 * run));
          } else f.pt = 0.55 * smoothstep(0.5, 1, ph / this.duty); // it rolls onto its toes as the hips pass over
        } else {
          const x = E.x + Rx * f.s * 0.1, z = E.z + Rz * f.s * 0.1, far = Math.hypot(f.x - x, f.z - z);
          f.pt = 0;
          if (f.u < 1) { f.paced = false; f.dur = Math.min(f.dur, 0.2); f.tx = x; f.tz = z; f.ty = this.floorAt(w, x, z, gy); f.held = true; }
          else if (o.on && (far > 0.2 || f.dx * Fx + f.dz * Fz < 0.75)) {
            // standing still on a foot that has been left behind, or turned away from: bring it under
            this.step(f, x, this.floorAt(w, x, z, gy), z, far > 0.45 ? 0.12 : 0.2, 0.06); f.held = true;
            this.lie(f, hx, 0, hz, 0, 1, 0, 0);
          }
        }
        f.kind = 'top';
      }
    }

    // in the air the legs ride with the hips: one knee drives a jump, both reach down for the ground in a fall
    feetAir(c) {
      const pl = c.player, vy = pl.vel.y, rise = clamp(vy / 7, 0, 1), fall = smoothstep(-2, -11, vy), t = c.time;
      const Fx = this.fx, Fz = this.fz, Rx = -Fz, Rz = Fx, push = this.stepN & 1;
      for (let i = 0; i < 2; i++) {
        const f = this.feet[i], H = this.hip[i], drive = i !== push;
        const fw = 0.05 + rise * (drive ? 0.3 : -0.22) + PA.noise1(t * 3.1 + f.s * 4) * 0.1 * fall;
        const dn = 0.8 - rise * (drive ? 0.3 : 0.02) + 0.04 * fall + PA.noise1(t * 2.6 + f.s * 7 + 2) * 0.05 * fall;
        const sd = f.s * (0.02 + 0.07 * fall);
        // never below where the simulation has the feet
        this.free(f, H.x + Fx * fw + Rx * sd, Math.max(H.y - dn, pl.pos.y), H.z + Fz * fw + Rz * sd);
        this.lie(f, Fx, 0, Fz, 0, 1, 0, 0.3 + 0.5 * rise * (drive ? 0.3 : 1) - 0.45 * fall);
      }
    }

    // a foot off everything hangs under its hip
    dangle(f, H, nx, nz) {
      this.free(f, H.x - nx * 0.03 + nz * f.s * 0.02, H.y - 0.8, H.z - nz * 0.03 - nx * f.s * 0.02);
      this.lie(f, -nx, 0, -nz, 0, 1, 0, 0.6);
    }

    // toes on the wall in front of a leg, where a bent knee would put them. Fills this._t.
    smear(pl, f, H, nx, nz, lat) {
      const y = H.y - 0.64 + clamp(pl.vel.y * 0.1, -0.12, 0.14), hd = H.x * nx + H.z * nz + 0.02;
      const ox = nx * hd + nz * lat, oz = nz * hd - nx * lat;
      const t = pl.world.raycast(ox, y, oz, -nx * 0.8, 0, -nz * 0.8, this._hit);
      if (t > 1) return false;
      const d = 0.8 * t - 0.012;
      put(this._t, ox - nx * d, y, oz - nz * d);
      return Math.hypot(d - 0.1, 0.64) < B.leg - 0.04;
    }

    // the best of the tops the simulation counts as footholds, for this foot. Fills this._t.
    foothold(f, o, H, tops, nx, nz, lat) {
      const rx = nz, rz = -nx, alongX = Math.abs(nx) > 0.5, hd = H.x * nx + H.z * nz;
      let best = 1e9;
      for (const b of tops) {
        // its depth, from the wall side to the lip nearest the body, and its width along the wall
        const c0 = alongX ? (nx > 0 ? b.x0 : -b.x1) : nz > 0 ? b.z0 : -b.z1, c1 = alongX ? (nx > 0 ? b.x1 : -b.x0) : nz > 0 ? b.z1 : -b.z0;
        const a = alongX ? b.z0 * rz : b.x0 * rx, e = alongX ? b.z1 * rz : b.x1 * rx, l0 = Math.min(a, e), l1 = Math.max(a, e);
        // toes on the lip, or under the hip when the top runs back that far
        const cd = clamp(hd - 0.1, Math.min(c0 + 0.02, (c0 + c1) / 2), c1 - Math.min(0.045, (c1 - c0) / 2));
        const m = Math.min(0.04, (l1 - l0) / 2), cl = clamp(lat, l0 + m, l1 - m);
        const x = nx * cd + rx * cl, z = nz * cd + rz * cl, y = b.y1;
        const d = Math.hypot(H.x - x - nx * 0.1, H.y - y - B.ankle, H.z - z - nz * 0.1);
        if (d > B.leg - 0.05 || d < 0.32 || y > H.y - 0.15) continue;
        if (o.kind && Math.hypot(x - (o.u < 1 ? o.tx : o.x), y - (o.u < 1 ? o.ty : o.y), z - (o.u < 1 ? o.tz : o.z)) < 0.14) continue;
        const sc = Math.abs(cl - lat) * 1.3 + Math.abs(H.y - 0.66 - y);
        if (sc < best) { best = sc; put(this._t, x, y, z); }
      }
      return best < 1e9;
    }

    // on the wall: each foot keeps what it stands on while that is within the leg's reach, then looks for the next
    feetHang(c) {
      const pl = c.player, E = c.eye, nx = pl.hn.x, nz = pl.hn.z, rx = nz, rz = -nx, kind = pl.feet, tops = this._tops;
      tops.length = 0;
      if (kind === 'ledge' || kind === 'ground') {
        const Z = T.feetZone, yLo = E.y - Z.lo, yHi = E.y - Z.hi;
        const x0 = E.x + Math.min(nx * Z.a0, nx * Z.a1) - Math.abs(nz) * Z.lat, x1 = E.x + Math.max(nx * Z.a0, nx * Z.a1) + Math.abs(nz) * Z.lat;
        const z0 = E.z + Math.min(nz * Z.a0, nz * Z.a1) - Math.abs(nx) * Z.lat, z1 = E.z + Math.max(nz * Z.a0, nz * Z.a1) + Math.abs(nx) * Z.lat;
        for (const b of pl.world.query(x0, yLo - 0.01, z0, x1, yHi, z1, this._q)) if (b.y1 >= yLo && b.y1 <= yHi) tops.push(b);
      }
      this.kf = 0.45; this.ko = 0.9; this.ku = 0.25; // knees out to the sides, off the wall
      for (let i = 0; i < 2; i++) {
        const f = this.feet[i], o = this.feet[1 - i], H = this.hip[i], lat = E.x * rx + E.z * rz + f.s * 0.13;
        if (f.paced) { f.paced = false; if (f.u < 1) f.u = 1; }
        if (kind === 'none') { this.dangle(f, H, nx, nz); continue; }
        // does what it stands on still serve?
        const px = f.u < 1 ? f.tx : f.x, py = f.u < 1 ? f.ty : f.y, pz = f.u < 1 ? f.tz : f.z;
        const d = Math.hypot(H.x - px - nx * 0.1, H.y - py - B.ankle, H.z - pz - nz * 0.1);
        let ok = (f.on || f.u < 1) && (f.kind === 'smear' || (f.kind === 'top' && tops.length > 0)) && d < B.leg - 0.02 && d > 0.3 && py < H.y - 0.12 && Math.abs(px * rx + pz * rz - lat) < 0.34;
        // toes on the bare wall with a foothold to be had: take it, when the other foot is not busy
        const better = ok && f.kind === 'smear' && tops.length > 0 && o.u >= 1 && (this.frame + i * 8) % 16 === 0 && this.foothold(f, o, H, tops, nx, nz, lat);
        if (ok && !better) continue;
        if (!better && f.on && o.u < 1 && d < B.leg + 0.12) continue; // one foot at a time
        const top = better || (tops.length > 0 && this.foothold(f, o, H, tops, nx, nz, lat));
        if (top || this.smear(pl, f, H, nx, nz, lat)) {
          const t = this._t, k = f.s * 0.42;
          this.step(f, t.x, t.y, t.z, 0.17, 0.07);
          f.kind = top ? 'top' : 'smear';
          if (top) this.lie(f, -nx * Math.cos(k) + rx * Math.sin(k), 0, -nz * Math.cos(k) + rz * Math.sin(k), 0, 1, 0, -0.1);
          else this.lie(f, rx * Math.sin(k), Math.cos(k), rz * Math.sin(k), nx, 0, nz, 0.8);
        } else this.dangle(f, H, nx, nz);
      }
    }

    // going over an edge: toes on the wall under it, then the right knee comes up onto the lip, then the left
    feetMantle(c) {
      const pl = c.player, m = pl.mt, nx = m.nx, nz = m.nz, rx = nz, rz = -nx, P = this.pelvis;
      this.kf = 0.6; this.ko = 0.7; this.ku = 0.4;
      for (let i = 0; i < 2; i++) {
        const f = this.feet[i], H = this.hip[i];
        if (f.paced) { f.paced = false; if (f.u < 1) f.u = 1; }
        if (f.kind === 'lip') continue;
        if (P.y > m.py + (f.s > 0 ? 0.06 : 0.3)) {
          // where it will stand: the spot the body is headed for if the leg reaches, else just inside the edge
          let x = m.ex + rx * f.s * 0.1, z = m.ez + rz * f.s * 0.1;
          if (Math.hypot(H.x - x, H.y - m.py - B.ankle, H.z - z) > B.leg - 0.06) { x = m.px - nx * 0.1 + rx * f.s * 0.15; z = m.pz - nz * 0.1 + rz * f.s * 0.15; }
          this.step(f, x, m.py, z, 0.2, 0.13); f.kind = 'lip';
          this.lie(f, -nx, 0, -nz, 0, 1, 0, 0);
          continue;
        }
        const px = f.u < 1 ? f.tx : f.x, py = f.u < 1 ? f.ty : f.y, pz = f.u < 1 ? f.tz : f.z;
        const d = Math.hypot(H.x - px - nx * 0.1, H.y - py - B.ankle, H.z - pz - nz * 0.1);
        if ((f.on || f.u < 1) && f.kind === 'smear' && d < B.leg - 0.02 && d > 0.3) continue;
        const lat = P.x * rx + P.z * rz + f.s * 0.13;
        if (this.smear(pl, f, H, nx, nz, lat)) { const t = this._t; this.step(f, t.x, t.y, t.z, 0.14, 0.06); f.kind = 'smear'; this.lie(f, 0, 1, 0, nx, 0, nz, 0.8); }
        else this.dangle(f, H, nx, nz);
      }
    }

    // running along a wall: the same gait as on the ground, laid on the wall beside the body
    feetWall(c) {
      const pl = c.player, w = pl.wr, v = pl.vel, E = c.eye, s = this.s, A = this.stepN & 1, sa = Math.max(1, v.x * w.ax + v.z * w.az);
      const hl = Math.hypot(1, 0.3);
      this.kf = 0.8; this.ko = -0.5 * w.side; this.ku = 0.5;
      for (let i = 0; i < 2; i++) {
        const f = this.feet[i], isA = i === A, ph = isA ? s / 2 : 0.5 + s / 2, tS = ((isA ? 2 - s : 1 - s) * this.sl) / sa, a = sa * tS + 0.24;
        if (f.wrap !== this.stepN) { f.wrap = this.stepN; f.held = false; }
        const x = w.nx !== 0 ? w.plane + w.nx * 0.012 : E.x + w.ax * a, z = w.nz !== 0 ? w.plane + w.nz * 0.012 : E.z + w.az * a;
        const y = pl.pos.y + 0.34 + v.y * tS * 0.5 + (i ? 0.06 : -0.06);
        if (!f.on && f.u >= 1 && isA) { f.x = w.nx !== 0 ? x : f.x; f.z = w.nz !== 0 ? z : f.z; f.on = true; put(f.v, 0, 0, 0); }
        if (this.pace(f, ph, this.duty, x, y, z, 0.14) || f.kind !== 'wall') this.lie(f, w.ax / hl, 0.3 / hl, w.az / hl, w.nx, 0, w.nz, 0.15);
        f.kind = 'wall';
      }
    }

    // carry one foot through its step, then lay the leg from hip to ankle
    leg(dt, i) {
      const f = this.feet[i], H = this.hip[i], dE = this.dE, dV = this.dV;
      if (this.snap) {
        if (f.u < 1 || !f.on) put(f, f.tx, f.ty, f.tz);
        if (f.u < 1) { f.u = 1; f.on = true; }
        f.dx = f.hx; f.dy = f.hy; f.dz = f.hz; f.nx = f.mx; f.ny = f.my; f.nz = f.mz; f.pitch = f.pt;
      } else if (f.u < 1) {
        if (!f.paced) f.u = Math.min(1, f.u + dt / f.dur);
        const e = f.u * f.u * (3 - 2 * f.u), arc = Math.sin(Math.PI * Math.pow(f.u, 0.8)) * f.lift;
        put(f, lerp(f.fx, f.tx, e) + f.mx * arc, lerp(f.fy, f.ty, e) + f.my * arc, lerp(f.fz, f.tz, e) + f.mz * arc);
        if (f.u >= 1) { f.on = true; put(f.v, 0, 0, 0); }
      } else if (!f.on) {
        f.x += dE.x; f.y += dE.y; f.z += dE.z; f.v.x -= dV.x * 0.35; f.v.y -= dV.y * 0.35; f.v.z -= dV.z * 0.35;
        springTo(f, f.v, f.tx, f.ty, f.tz, 14, 0.6, dt);
      }
      // it turns to how it was last told to lie
      const k = 1 - Math.exp(-16 * dt);
      f.pitch += (f.pt - f.pitch) * (1 - Math.exp(-18 * dt));
      if (k > 0) {
        f.nx += (f.mx - f.nx) * k; f.ny += (f.my - f.ny) * k; f.nz += (f.mz - f.nz) * k;
        let l = Math.hypot(f.nx, f.ny, f.nz) || 1; f.nx /= l; f.ny /= l; f.nz /= l;
        f.dx += (f.hx - f.dx) * k; f.dy += (f.hy - f.dy) * k; f.dz += (f.hz - f.dz) * k;
        const q = f.dx * f.nx + f.dy * f.ny + f.dz * f.nz; f.dx -= f.nx * q; f.dy -= f.ny * q; f.dz -= f.nz * q;
        l = Math.hypot(f.dx, f.dy, f.dz);
        if (l < 1e-4) { f.dx = f.hx; f.dy = f.hy; f.dz = f.hz; } else { f.dx /= l; f.dy /= l; f.dz /= l; }
      }
      // the foot turns about its toes, heel rising, until the ankle is within the leg's reach
      const t = this.toe[i], n = this.sole[i], A = this.ank[i], max = B.leg - 0.004;
      for (let b = f.pitch, n6 = 0; ; b += 0.2, n6++) {
        const cb = Math.cos(b), sb = Math.sin(b);
        put(t, f.dx * cb - f.nx * sb, f.dy * cb - f.ny * sb, f.dz * cb - f.nz * sb);
        put(n, f.nx * cb + f.dx * sb, f.ny * cb + f.dy * sb, f.nz * cb + f.dz * sb);
        put(A, f.x - t.x * B.ball + n.x * B.ankle, f.y - t.y * B.ball + n.y * B.ankle, f.z - t.z * B.ball + n.z * B.ankle);
        if (!f.on || n6 === 6 || gap(H, A) <= max) break;
      }
      within(H, A, 0.24, max); // past that the foot comes away from where it stood
      const Fx = this.fx, Fz = this.fz, o = f.s * this.ko;
      bend(H, A, B.thigh, B.shin, Fx * this.kf - Fz * o + f.dx * 0.3, this.ku, Fz * this.kf + Fx * o + f.dz * 0.3, this.knee[i]);
    }
  }

  PA.Body = Body;
})(typeof globalThis !== 'undefined' ? globalThis : this);
