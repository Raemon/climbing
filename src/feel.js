// feel.js — what the body's effort does to the eye. Every footfall lands in the view: a short give at the heel, a
// lift over the planted foot and a sway onto it; up a slope each step is a heave and the head goes out over the hill,
// down one each step jolts and the knees stay bent. The climber breathes, and the harder the going the deeper and
// quicker: walking uphill, running, hanging pumped. On the wall the body swings on one arm when the other lets go,
// shakes when the grip runs low or an arm is locked off, and heaves up in pulls. Over a lip the head goes forward and
// down. Nothing here turns the look: it moves the eye a few centimetres and tips it about the line of sight, so the
// crosshair stays on what it was on. Seen from behind the body carries all of it and the camera only a little.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;
  const TAU = Math.PI * 2;

  // a pulse that rises from 0 at q = 0 to 1 at q = w and dies away: the give of a heel taking the weight
  const strike = (q, w) => { const x = q / w; return x * Math.exp(1 - x); };

  class Feel {
    constructor() {
      this.out = { x: 0, y: 0, z: 0, pitch: 0, roll: 0, fov: 0 };
      // the part of out that is the eye's alone: on the wall the holds keep the body still, and only the head heaves
      this.own = { x: 0, y: 0, z: 0 }; this.hk = 0;
      this.wind = 0; this.bph = 0; this.breath = 0; this.depth = 0;
      this.bd = { x: 0, v: 0 }; // the swing on one arm (radians of roll; + toward the body's right)
      this.sag = { x: 0, v: 0 }; // a drop of the eye as weight comes onto fewer holds, or a foot leaves
      this.nod = { x: 0, v: 0 }; // a tip of the head forward (-) or back
      this.pullPh = 0; this.pullK = 0; this.trem = 0; this.mant = 0; this.post = { y: 0, f: 0 };
      this.grips = -1; this.holdSide = 0; this.stepSide = 0; this.gaitK = 0;
    }

    reset() { this.grips = -1; this.bd.x = this.bd.v = this.sag.x = this.sag.v = this.nod.x = this.nod.v = 0; this.post.y = this.post.f = 0; }

    // the spring kicks of a moment: a hand letting go, a foot taking the weight
    kick(what, side, k) {
      if (what === 'release') { this.bd.v += side * 0.42 * k; this.sag.v -= 0.22 * k; }
      else if (what === 'catch') { this.sag.v -= 0.5 * k; this.nod.v -= 0.6 * k; }
      else if (what === 'land') { this.nod.v -= clamp(k * 0.22, 0, 2.2); }
      else if (what === 'foot') { this.sag.v -= 0.06; this.bd.v += side * 0.05; }
    }

    update(dt, pl, B, time, calm) {
      const o = this.out, mode = pl.mode, v = pl.vel, sp = Math.hypot(v.x, v.z);
      const grounded = pl.onGround && mode === 'loco' && !pl.sliding, hang = mode === 'hang';
      const by = pl.bodyYaw, fx = -Math.sin(by), fz = -Math.cos(by), rx = Math.cos(by), rz = -Math.sin(by);
      const up = B ? B.up_ : 0, dn = B ? B.dn_ : 0, run = B ? B.runK : clamp(sp / PA.TUNE.runSpeed, 0, 1);
      let x = 0, y = 0, z = 0, pitch = 0, roll = 0, fov = 0;

      // ---- how hard the body is working, and the breath that follows it
      let wt = 0;
      if (grounded) wt = clamp(Math.max(0, B ? B.grade : 0) * sp / 1.1, 0, 0.9) + 0.45 * run + (B ? 0.5 * B.scramble : 0);
      else if (hang) wt = Math.max(smoothstep(0.9, 0.2, pl.stamina), 0.5 * (pl.lift || 0), pl.moveUp ? 0.55 + 0.3 * (pl.heave || 0) : 0, 0.9 * (pl.tire || 0));
      else if (mode === 'mantle') wt = 0.8;
      else if (mode === 'wallrun') wt = 0.7;
      else if (mode === 'swim') wt = 0.45 + 0.5 * (pl.chill || 0);
      wt = clamp(wt, 0, 1);
      this.wind += (wt - this.wind) * (1 - Math.exp(-dt / (wt > this.wind ? 2.5 : 9)));
      if (mode === 'dead') this.wind *= Math.exp(-dt * 3);
      const W = this.wind;
      this.bph = (this.bph + dt * lerp(0.24, 0.85, W)) % 1;
      this.hk += ((hang ? 1 : 0) - this.hk) * (1 - Math.exp(-8 * dt));
      this.depth = lerp(0.2, 1, W);
      // in through the first part of a breath, out through the rest
      const bp = this.bph;
      this.breath = (bp < 0.38 ? smoothstep(0, 0.38, bp) : 1 - smoothstep(0.38, 1, bp)) * this.depth;
      y += (this.breath - 0.5 * this.depth) * 0.011;
      let oy = (this.breath - 0.5 * this.depth) * 0.011 * this.hk, ox = 0, oz = 0;
      pitch += (this.breath - 0.5 * this.depth) * 0.006;

      // ---- footfalls: the stride as the legs walk it (body.js), the left foot down at phase 0, the right at 0.5
      const walking = grounded && B ? smoothstep(0.15, 0.9, sp) : 0;
      this.gaitK += (walking - this.gaitK) * (1 - Math.exp(-10 * dt));
      const gk = this.gaitK;
      this.gaitY = 0;
      if (gk > 0.001 && B) {
        const ph = B.phase, q = (ph * 2) % 1;
        // the body is lowest as a heel takes the weight and highest over the planted foot; a run has the eye drop
        // further into each stride, uphill each step is a push up onto the next, downhill each one lands hard
        const amp = (0.008 + 0.02 * run + 0.018 * up + 0.006 * dn) * gk;
        const jolt = (0.004 + 0.012 * run + 0.026 * dn) * gk;
        const give = strike(q, lerp(0.09, 0.06, dn));
        const gy = -amp * Math.cos(TAU * (q - 0.18)) - jolt * give;
        y += gy; this.gaitY = gy * calm; // (body.js puts its own in its place, seen from outside)
        // over onto the planted foot, and back the other way
        const sway = (0.011 + 0.012 * up - 0.004 * run) * gk;
        const lat = -sway * Math.sin(TAU * ph);
        x += rx * lat; z += rz * lat;
        roll += -lat * 0.35;
        // the head nods with the landing, and uphill with each push off the back foot
        pitch -= jolt * give * 0.55 + up * 0.012 * gk * Math.pow(Math.sin(Math.PI * q), 2);
      }

      // ---- the slope: up it the head goes out over the hill and down a little; down it the knees stay bent
      const pyT = grounded ? -(0.05 * up + 0.07 * dn) : 0, pfT = grounded ? 0.08 * up - 0.02 * dn : 0;
      const kp = 1 - Math.exp(-5 * dt);
      this.post.y += (pyT - this.post.y) * kp; this.post.f += (pfT - this.post.f) * kp;
      y += this.post.y; x += fx * this.post.f; z += fz * this.post.f;
      // (and a run up a hill leans the view a touch narrower; a run down one opens it)
      fov += (-1.5 * up * run + 1.5 * dn * run) * gk;

      // ---- the wall
      let grips = 0, side = 0;
      for (const h of pl.hands) if (h.state === 'grip') { grips++; side += h.side; }
      if (hang) {
        if (this.grips === 2 && grips === 1) this.kick('release', side, pl.feet === 'none' ? 1 : 0.4);
        // on one arm the body hangs off to that side and turns about it; less with the feet on
        const feetK = pl.feet === 'none' ? 1 : pl.feet === 'smear' ? 0.45 : 0.25;
        const bdT = grips === 1 ? side * 0.06 * feetK : 0;
        PA.spring(this.bd, bdT, 4.2, grips === 1 ? 0.22 : 0.5, dt);
        // a foot leaving its place drops the weight onto the arms for a moment
        const ss = B ? B.stepSide : 0;
        if (ss !== 0 && this.stepSide === 0) this.kick('foot', -ss, 1);
        this.stepSide = ss;
        // pulling up: heaves, a pull at a time, the weight going from one side to the other
        const vy = Math.max(0, v.y), pk = smoothstep(0.12, 0.5, vy) * (pl.moveUp ? 1 : 0.4);
        this.pullK += (pk - this.pullK) * (1 - Math.exp(-6 * dt));
        this.pullPh += (vy * dt) / 0.3;
        const pp = this.pullPh % 1;
        y += -0.012 * this.pullK * Math.pow(Math.sin(Math.PI * pp), 2); oy += -0.012 * this.pullK * Math.pow(Math.sin(Math.PI * pp), 2);
        roll += 0.014 * this.pullK * Math.sin(Math.PI * (this.pullPh % 2));
        pitch += 0.008 * this.pullK * Math.sin(TAU * pp);
        // shaking: a grip running out, or an arm locked off high
        // (and the faster it is tiring, the more it shakes: two fingertips shake at once, a big hold not at all; a heave strains)
        const tT = Math.max(smoothstep(0.42, 0.04, pl.stamina), 0.55 * smoothstep(0.6, 1, pl.lift || 0), 0.75 * smoothstep(0.25, 1, pl.tire || 0), 0.4 * (pl.heave || 0) * (pl.lift || 0)) * (pl.feet === 'none' ? 1 : 0.75);
        this.trem += (tT - this.trem) * (1 - Math.exp(-4 * dt));
        // (the dyno's coil: the body sinks and gathers)
        if (pl.charging) { y -= 0.025 * PA.easeOutCubic(pl.charge); oy -= 0.025 * PA.easeOutCubic(pl.charge); fov -= 2 * pl.charge; }
      } else {
        PA.spring(this.bd, 0, 5, 0.6, dt);
        this.trem *= Math.exp(-5 * dt); this.pullK *= Math.exp(-6 * dt); this.stepSide = 0;
      }
      this.grips = hang ? grips : 0;
      roll += this.bd.x;
      if (this.trem > 0.002) {
        const t = this.trem, n1 = PA.noise1(time * 13 + 1.7), n2 = PA.noise1(time * 17.3 + 9.1), n3 = PA.noise1(time * 11.1 + 4.4);
        y += n1 * 0.0035 * t; x += rx * n2 * 0.0025 * t; z += rz * n2 * 0.0025 * t;
        oy += n1 * 0.0035 * t; ox += rx * n2 * 0.0025 * t; oz += rz * n2 * 0.0025 * t;
        roll += n3 * 0.006 * t; pitch += n2 * 0.0022 * t;
      }

      // ---- over a lip: the head goes forward over the top, down to it, and the shoulders rock as each arm presses
      if (mode === 'mantle' && pl.mt) {
        const m = pl.mt, u = PA.overLip(m), fast = m.kind === 'vault';
        const k = Math.sin(Math.PI * smoothstep(0, 0.95, u)), side = m.lead;
        const catchK = m.deep ? Math.sin(Math.PI * smoothstep(0, 0.46, m.t / m.dur)) : 0;
        this.mant = k;
        pitch -= 0.05 * k + 0.035 * catchK;
        roll += side * ((fast ? 0.052 : 0.027) * k - 0.016 * Math.sin(TAU * u) * k);
        fov += fast ? 0.85 * k : -1.1 * k - 1.4 * catchK;
        // Only the eye follows the load. Foot and hand anchors stay fixed.
        const lean = -side * (fast ? 0.042 : 0.02) * k;
        x += m.nz * lean; z -= m.nx * lean; ox += m.nz * lean; oz -= m.nx * lean;
      } else this.mant *= Math.exp(-8 * dt);

      PA.spring(this.sag, 0, 9, 0.45, dt); PA.spring(this.nod, 0, 10, 0.55, dt);
      y += this.sag.x * 0.06; oy += this.sag.x * 0.06; pitch += this.nod.x * 0.05;

      // calm: a quarter of it
      this.own.x = ox * calm; this.own.y = oy * calm; this.own.z = oz * calm;
      o.x = x * calm; o.y = y * calm; o.z = z * calm; o.pitch = pitch * calm; o.roll = roll * calm; o.fov = fov * calm;
      return o;
    }
  }

  PA.Feel = Feel;
})(typeof globalThis !== 'undefined' ? globalThis : this);
