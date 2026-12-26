// player.js — character controller: run, jump, crouch/slide/roll, wallrun, two-handed climbing, stamina. Pure.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep, angDiff } = PA;
  // where a body may end up behind an edge it pulls over: how far back, and how far to either side
  const SPOT_D = [0.34, 0.24, 0.44, 0.14, 0.56, 0.04, -0.04], SPOT_U = [0, 0.12, -0.12, 0.24, -0.24, 0.36, -0.36];

  const T = (PA.TUNE = {
    halfW: 0.28, standH: 1.75, crouchH: 1.0, eyeStand: 1.62, eyeCrouch: 0.88,
    hangH: 1.13, hangEye: 1.0,
    gravity: 22, jumpV: 7.2, jumpCut: 2.0,
    // walking is the default; Shift runs, and a run builds to full speed over momentumTime
    walkSpeed: 2.8, runSpeed: 6.2, crouchSpeed: 1.4, momentumTime: 0.7, jogFrac: 0.4,
    groundAccel: 34, groundDecel: 46, airAccel: 12.5,
    coyote: 0.11, jumpBuffer: 0.13, stepH: 0.52, stepDown: 0.54, camStepW: 10,
    // a jump vaults onto a top this high over the feet, and catches a lip as high as catchTop; anything over vaultTop, or
    // over tallTop above the ground it jumped from (taller than the climber, kicked up to or not), is a slow pull-up
    vaultTop: 1.25, catchTop: 2.1, tallTop: 1.6,
    vaultSpeed: 3.65, vaultCarry: 0.94, catchCarry: 0.74, impactGrace: 0.105,
    hardV: 12.5, deathV: 20.5, deathVRoll: 24.5, rollWindow: 0.32, rollTap: 0.24,
    armStrain: 0.16, // (radians past what a shoulder and an elbow do, together, at which a hand loses a hold)
    slideMin: 4.4, slideDecel: 3.2,
    // wallrun
    // a run along a wall starts from a run of at least wrMinSpeed, with the wall up to wrReach off the body's side; a
    // jump pressed within wrGrace of its start is taken for the jump onto the wall
    wrMax: 1.6, wrSpeed: 7.6, wrGrav: 5.0, wrHold: 0.9, wrMinSpeed: 3.6, wrReach: 0.85, wrGrace: 0.25,
    kickV: 5.6, kickMax: 6.4,
    // arms
    faceClear: 0.15, // a hand that holds at face height is at least this far out to its own side of the head
    armLen: 0.74, shoulderW: 0.19, shoulderDrop: 0.2, standoff: 0.31, hangTopMax: 0.38, snap: 0.5,
    liftMax: 0.72, // how far the eye can be pulled up over the holds: a lock-off, the hands down at the lower chest
    pressMax: 0.8, // how far the eye can be over a lower hand, its arm nearly straight, pressing down
    liftCost: 0.07, // stamina per second held at the top of a lift (less lower down), on top of the hang
    freeReach: 0.82, groundReach: 0.9,
    tapTime: 0.2, // a press shorter than this is a click: the hand keeps what it took
    feelTime: 0.5, // a hand sent out while hanging with nothing aimed at pats the wall this long, then comes back
    // Hands do not cross. No hand is ever put past the other along the face (body-right for the right hand) by
    // anything but the player, and the player gets it only by asking twice: a press for a hold looked right at and
    // well past the other hand takes nothing, and a second press for the same hold soon after means it.
    noCross: 0, // how far one hand may go past the other along the wall
    handGap: 0.28, // how far apart along a rail two hands go, rather than side by side
    crossAim: 0.12, crossSnap: 0.1, // how far past, and how close to the crosshair, a hold must be to be asked for
    crossAgain: 1.2, // how soon the second press must come
    climbUp: 0.5, climbDown: 1.2, climbLat: 0.85, sag: 0.55,
    heaveDur: 0.85, heaveGather: 0.3, // one pull up: how long, and the share of it spent gathering before the pull
    hangOmega: 13, hangZeta: 1.0,
    dynoMin: 5.6, dynoMax: 9.2, dynoCharge: 0.5,
    catchFail: 17,
    // stamina per second, two hands sharing, feet dangling
    // (so, both hands, feet off: two-finger tips 0.128 > tips 0.085 > two-finger half 0.072 > half 0.048 > two-finger
    // full 0.039 > full 0.026 > an elbow over the top, which hardly tires at all)
    strain: [0.085, 0.048, 0.026], twoFinger: 1.5, oneHand: 2.1, elbow: 0.006,
    bar: 0.018, // a bar, the hand closed round it: easier than any edge
    // an elbow comes down onto a top at least this deep, once the body has been up this high over it (eye over the
    // lip, m) and held still a moment
    elbowRoom: 0.26, elbowLo: 0.3, elbowHi: 0.62, elbowWait: 0.35,
    feetFactor: { ground: 0, ledge: 0.3, smear: 0.75, none: 1.0 },
    feetCls: [0.58, 0.42, 0.3],
    regenGround: 0.34, regenRest: 0.035, regenRestTips: 0.012,
    // the sea (where there is one to swim in): the feet float this far under the surface, the head just out of it; a
    // body falling in swims once its feet are swimEnter under. Out of the sea only to a hold in reach (a lunge for one
    // just over it) or up onto a top no higher than a vault from the float. Cold builds over coldTime in the water,
    // shows from coldFx of it, and ebbs at coldWarm a second out of it
    swimSpeed: 1.6, swimAccel: 4, floatFeet: -1.45, swimEnter: -1.0, wadeSpeed: 0.55, lunge: 3.4, lungeUp: 0.35,
    coldTime: 12, coldFx: 0.25, coldWarm: 0.12,
    waterFall: 14, // a fall into the sea from this high over it or more kills; anything less is a swim
  });

  // Distance travelled in a phase with known entry and exit velocities.
  // Match both tangents. A very short shelf needs a shorter acceleration
  // window, otherwise a cubic with a steep exit would first move backwards.
  function travel(u, d, a, b) {
    if (d <= 1e-6) return 0;
    if (a + b > 3 * d) {
      const n = (a + b) / d;
      return (a * (1 - Math.pow(1 - u, n)) + b * Math.pow(u, n)) / n;
    }
    return u * (a + u * (3 * d - 2 * a - b + u * (a + b - 2 * d)));
  }

  // One clock for the split second in which the foot crosses, the pelvis
  // turns, the second arm releases and the eye comes back over the hips.
  PA.overLip = (m) => clamp((m.t / m.dur - (m.deep ? 0.46 : 0)) / (m.deep ? 0.54 : 1), 0, 1);

  const CLS_NAME = ['tips', 'half', 'full'];
  // what of a climber is kept between visits besides its plain values: these, as they are; and nothing of these
  const VECS = ['pos', 'vel', 'eye', 'prevEye', 'look', 'fh', 'rt', 'hq', 'hn', 'stepS', 'stats', 'mt', 'wr'], SKIP = { world: 1, events: 1, ignore: 1, aim: 1, footBoxes: 1, hands: 1, mWant: 1 };

  function newHand(side) {
    return {
      side, armed: false, block: false, latched: false, drop: false, pressT: -9, state: 'free', hold: null, rt: 0, rdur: 0.15, cool: 0, gripT: 0,
      fx: 0, fy: 0, fz: 0, // reach start (world)
      elbow: 0, elbowT: 0, // 1 while the forearm lies on the top with the elbow at the lip; how long it has been ready to
      seq: 0, // increments on each new grip (render uses it to retrigger finger stagger)
      pre: null, // the hold this hand would take if asked now (idle hands drift toward it)
    };
  }

  class Player {
    constructor(world) {
      this.world = world;
      this.gripMode = 'hold';
      this.events = [];
      this.pos = { x: 0, y: 0, z: 0 };
      this.vel = { x: 0, y: 0, z: 0 };
      this.eye = { x: 0, y: 0, z: 0 };
      this.prevEye = { x: 0, y: 0, z: 0 };
      this.look = { x: 0, y: 0, z: -1 };
      this.fh = { x: 0, z: -1 };
      this.rt = { x: 1, z: 0 };
      this.hq = { x: 0, y: 0, z: 0 };
      this.hn = { x: 0, z: 1 };
      this.hands = [newHand(-1), newHand(1)];
      // where the aiming ray starts: the eye, or (on) a camera behind the climber
      this.aim = { x: 0, y: 0, z: 0, on: false };
      this._l = [];
      this._hit = { box: null };
      this.ignore = [];
      this.reset({ x: 0, y: 0, z: 0, yaw: 0 });
    }

    reset(sp) {
      this.pos.x = sp.x; this.pos.y = sp.y; this.pos.z = sp.z;
      this.vel.x = this.vel.y = this.vel.z = 0;
      this.yaw = sp.yaw || 0; this.pitch = 0; this.bodyYaw = this.yaw;
      this.height = T.standH; this.eyeOff = T.eyeStand; this.eyeOffT = T.eyeStand; this.eyeV = 0;
      this.mode = 'loco'; this.onGround = false; this.crouched = false; this.sliding = false; this.slideT = 0;
      this.coyote = 0; this.jumpBuf = 0; this.jumping = false; this.airTime = 0; this.momentum = 0; this.stun = 0;
      this.lastCrouchPress = -9; this.rollT = 0; this.kickAvail = true; this.lastWall = null; this.wrCool = 0; this.wr = null;
      this.stamina = 1; this.exhausted = false; this.feet = 'none'; this.feetCls = 2; this.feetTick = 0; this.footBoxes = []; this.hangGrounded = false;
      this.charging = false; this.charge = 0; this.wHold = 0; this.latSign = 1; this.mt = null; this.vaultCool = 0;
      this.baseY = sp.y; this.lead = 1; this.impactAt = -1; this.hangAt = -1;
      this.time = 0; this.stepOff = 0; this.stepS = { x: 0, v: 0 }; this.camS = { x: 0, v: 0 }; this.camStep = 0; this.stepKick = 0; this.stride = 0; this.deadT = 0; this.deathCause = null;
      this.fallPeak = sp.y; this.exert = 0; this.moveUp = 0; this.lift = 0; this.heavePh = 0; this.heave = 0; this.elbowAt = -9;
      this.stats = { grips: 0, climbed: 0, maxY: sp.y };
      this.cold = 0; this.chill = 0;
      for (const h of this.hands) { h.armed = false; h.block = false; h.latched = false; h.drop = false; h.state = 'free'; h.hold = null; h.cool = 0; h.pre = null; }
      this.ignore.length = 0;
      this.events.length = 0;
      this.syncEye();
      this.prevEye.x = this.eye.x; this.prevEye.y = this.eye.y; this.prevEye.z = this.eye.z;
    }

    // the climber as plain data, to be put back with restore: what the hands hold is kept as where it is, and found
    // again there (the rock is grown again from the seed)
    snapshot() {
      const o = { hands: [] }, plain = (v) => v === null || typeof v !== 'object';
      for (const k in this) if (k[0] !== '_' && !SKIP[k] && (plain(this[k]) || VECS.includes(k))) o[k] = plain(this[k]) ? this[k] : JSON.parse(JSON.stringify(this[k]));
      for (const h of this.hands) {
        const c = {};
        for (const k in h) if (plain(h[k])) c[k] = h[k];
        c.hold = h.hold && { x: h.hold.x, y: h.hold.y, z: h.hold.z, nx: h.hold.nx, nz: h.hold.nz };
        o.hands.push(c);
      }
      return o;
    }
    restore(o) {
      for (const k in o) {
        if (k === 'hands') continue;
        if (VECS.includes(k) && this[k] && o[k]) Object.assign(this[k], o[k]); else this[k] = o[k];
      }
      this.events.length = 0; this.ignore.length = 0; this.mWant = null;
      o.hands.forEach((c, i) => {
        const h = this.hands[i];
        Object.assign(h, c);
        h.hold = c.hold && this.holdAt(c.hold);
        if (h.rd === null) h.rd = Infinity;
        if (!h.hold) { h.state = 'free'; h.armed = h.latched = false; }
      });
      // Upgrade an older save before its first rendered frame.
      const m = this.mt;
      if (m && !m.kind) {
        const d = Math.hypot(m.ex - m.sx, m.ez - m.sz);
        Object.assign(m, { kind: m.deep ? 'catch' : 'press', lead: 1, dist: d || 0.001,
          approach: 0, load: 0.4, through: 0, speed: 0, speedOut: 2.25, vy: 0, go: 1, plant: 0.8, brace: true, both: true });
        m.left = this.mantleHand(m, this.hands[0]); m.right = this.mantleHand(m, this.hands[1]);
      }
    }
    // the hold on a ledge at a point, facing (nx, nz)
    holdAt(q) {
      for (const L of this.world.ledgesNear(q.x, q.z, 0.3, this._l, q.y - 0.005, q.y + 0.005)) {
        const t = L.alongZ ? q.z : q.x;
        if (L.nx === q.nx && L.nz === q.nz && Math.abs(L.y - q.y) < 0.005 && Math.abs((L.alongZ ? q.x : q.z) - L.e) < 0.005 && t > L.lo - 0.005 && t < L.hi + 0.005) return this.makeHold(L, clamp(t, L.lo, L.hi));
      }
      return null;
    }

    emit(type, data) { const e = data || {}; e.type = type; this.events.push(e); }

    syncEye() { this.eye.x = this.pos.x; this.eye.y = this.pos.y + this.eyeOff; this.eye.z = this.pos.z; }

    fits(x, y, z, h) {
      const w = T.halfW - 0.005;
      return !this.world.blocked(x - w, y + 0.005, z - w, x + w, y + h, z + w);
    }
    canStand() { return this.fits(this.pos.x, this.pos.y, this.pos.z, T.standH); }

    shoulder(h, out, ex, ey, ez) {
      const cy = Math.cos(this.bodyYaw), sy = Math.sin(this.bodyYaw);
      if (ex === undefined) { ex = this.eye.x; ey = this.eye.y; ez = this.eye.z; }
      out.x = ex + cy * h.side * T.shoulderW;
      out.y = ey - T.shoulderDrop;
      out.z = ez - sy * h.side * T.shoulderW;
      return out;
    }

    // ------------------------------------------------------------------ tick
    tick(dt, inp) {
      this.time += dt; this.tickN = (this.tickN | 0) + 1;
      this.prevEye.x = this.eye.x; this.prevEye.y = this.eye.y; this.prevEye.z = this.eye.z;
      this.yaw = inp.yaw; this.pitch = inp.pitch;
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      this.look.x = -sy * cp; this.look.y = sp; this.look.z = -cy * cp;
      this.fh.x = -sy; this.fh.z = -cy; this.rt.x = cy; this.rt.z = -sy;
      if (this.wrCool > 0) this.wrCool -= dt;
      if (this.vaultCool > 0) this.vaultCool -= dt;
      if (this.stun > 0) this.stun -= dt;
      if (this.rollT > 0) this.rollT -= dt;
      if (inp.crouchPressed) this.lastCrouchPress = this.time;
      if ((inp.crouchPressed || inp.letGo) && this.mode === 'hang' && this.gripMode === 'toggle') for (const h of this.hands) if (h.state !== 'free') { h.armed = false; h.cool = Math.max(h.cool, 0.2); if (h.state === 'grip') this.releaseHand(h); else { h.state = 'free'; h.hold = null; } }
      if (inp.jumpPressed) this.jumpBuf = T.jumpBuffer; else if (this.jumpBuf > 0) this.jumpBuf -= dt;

      if (this.mode === 'dead') { this.tickDead(dt); return; }
      this.updateArming(inp);
      if (this.mode === 'hang') this.tickHang(dt, inp);
      else if (this.mode === 'mantle') this.tickMantle(dt, inp);
      else if (this.mode === 'wallrun') this.tickWallrun(dt, inp);
      else if (this.mode === 'swim') this.tickSwim(dt, inp);
      else this.tickLoco(dt, inp);
      if (this.mode === 'dead') return;

      // eye height smoothing (crouch) and body yaw
      if (this.eyeOff !== this.eyeOffT || this.eyeV !== 0) {
        const es = this._es || (this._es = { x: 0, v: 0 });
        es.x = this.eyeOff; es.v = this.eyeV;
        PA.spring(es, this.eyeOffT, 15, 1, dt);
        this.eyeOff = es.x; this.eyeV = es.v;
        if (Math.abs(this.eyeOffT - this.eyeOff) < 1e-4 && Math.abs(this.eyeV) < 1e-3) { this.eyeOff = this.eyeOffT; this.eyeV = 0; }
      }
      if (this.mode !== 'mantle') this.syncEye();
      const byT = this.mode === 'hang' ? Math.atan2(this.hn.x, this.hn.z) : this.mode === 'mantle' ?
        this.yaw + angDiff(this.yaw, Math.atan2(this.hn.x, this.hn.z)) * (1 - smoothstep(0.58, 1, this.mt.t / this.mt.dur)) : this.yaw;
      this.bodyYaw += angDiff(this.bodyYaw, byT) * (1 - Math.exp(-(this.mode === 'hang' ? 9 : 30) * dt));

      if (this.mode !== 'mantle') this.updateHands(dt, inp);
      this.updateStamina(dt, inp);
      if (this.stepS.x !== 0 || this.stepS.v !== 0) { PA.spring(this.stepS, 0, 24, 1, dt); if (Math.abs(this.stepS.x) < 1e-5 && Math.abs(this.stepS.v) < 1e-4) this.stepS.x = this.stepS.v = 0; }
      this.stepOff = this.stepS.x;
      // The camera's own step: each step up or down a column moves it by the whole step, as stepS, but it eases back on
      // a softer spring, so a run over stepped ground does not jolt the view (the owner, 21 Dec: the hills "bumpy in a
      // way that feels annoying to play"). Only game.js draws by it; the body and the scramble keep stepS.
      this.camS.x += this.stepKick; this.stepKick = 0;
      if (this.camS.x !== 0 || this.camS.v !== 0) { PA.spring(this.camS, 0, T.camStepW, 1, dt); if (Math.abs(this.camS.x) < 1e-5 && Math.abs(this.camS.v) < 1e-4) this.camS.x = this.camS.v = 0; }
      this.camStep = this.camS.x;
      if (this.pos.y > this.stats.maxY) this.stats.maxY = this.pos.y;
      const w = this.world.water;
      if (w) {
        if ((this.mode === 'loco' || this.mode === 'wallrun') && !this.onGround && this.pos.y < w.y + T.swimEnter) { this.enterSwim(); if (this.mode === 'dead') return; }
        // (cold only in the water: hanging from a rung out of it, it ebbs)
        const wet = this.mode === 'swim' || (this.mode === 'loco' && this.pos.y < w.y + T.swimEnter);
        this.cold = clamp(this.cold + (wet ? dt / T.coldTime : -dt * T.coldWarm), 0, 1);
        this.chill = smoothstep(T.coldFx, 1, this.cold);
        if (this.cold >= 1) { this.die('cold'); return; }
      }
      if (this.pos.y < this.world.killY) this.die('abyss');
    }

    updateArming(inp) {
      for (let i = 0; i < 2; i++) {
        const h = this.hands[i];
        if (this.gripMode === 'hold') {
          const down = inp.grab[i];
          if (inp.grabPressed[i]) {
            h.block = false; h.pressT = this.time; h.drop = false;
            this.confirmCross(h);
            if (h.latched) {
              // pressing again on a hand that a click left holding: move it to the hold being looked at, or let go when the button comes up
              h.latched = false;
              const c = h.state === 'grip' ? this.findGrip(h, false, true, false, true) : null;
              if (c) this.startReach(h, c); else h.drop = true;
            }
          }
          if (!down) {
            h.block = false;
            // a quick click that found a hold keeps it; only a press that was held lets go when it ends
            if (h.state !== 'free' && !h.drop && this.time - h.pressT < T.tapTime) h.latched = true;
            h.drop = false;
            if (h.state === 'free') h.latched = false;
          }
          h.armed = (down && !h.block) || h.latched;
          if (!h.armed && h.state !== 'free') this.releaseHand(h);
        } else if (inp.grabPressed[i]) {
          if (h.state !== 'free') {
            // a click acts on its own hand alone, never on the other
            const o = this.hands[1 - i];
            // a click never lets go of the last hand holding on unless the body is over the ground: Ctrl or Esc does
            if (this.mode === 'hang' && h.state === 'grip' && o.state !== 'grip' && !this.overGround()) { this.emit('lastHand', { hand: h.side }); continue; }
            // a click frees a hand that holds (or is going for) something; putting it somewhere takes another click
            const had = h.state === 'grip';
            h.armed = false; h.cool = Math.max(h.cool, 0.06);
            if (had) this.releaseHand(h); else { h.state = 'free'; h.hold = null; }
            if (had) this.emit('freed', { hand: h.side });
          } else if (h.armed && !(h.crossWant && this.time - h.crossWant.t < T.crossAgain)) h.armed = false;
          else { h.armed = true; h.pressT = this.time; this.confirmCross(h); }
        }
      }
    }

    // hanging, whether letting go would leave the body standing: resting on something, or the ground the feet are on
    // right under it. (this.feet === 'ground' alone is any top within reach of the feet, and on stepped rock the body
    // is often beside that top, not over it: a click let go of the last hand there and dropped the climber.)
    overGround() {
      if (this.hangGrounded) return true;
      if (this.feet !== 'ground') return false;
      // (a top right under the middle of the body, as low as probeFeet looks: not a wall the body is pressed into)
      const p = this.pos, lo = p.y + T.hangEye - 1.8;
      for (const b of this.world.query(p.x - 0.01, lo, p.z - 0.01, p.x + 0.01, p.y, p.z + 0.01, this._gq || (this._gq = [])))
        if (!b.thin && b.y1 >= lo && b.y1 <= p.y && p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1) return true;
      return false;
    }

    // a press soon after one that was refused a hold across the other hand asks for that hold after all
    confirmCross(h) {
      const w = h.crossWant;
      h.crossOK = w && this.time - w.t < T.crossAgain ? w : null;
      h.crossWant = null;
    }

    // how far hand h's grip at (x, z), on an edge facing (nx, nz), would be past the other hand's hold o along the face
    // (> 0: across it). The face is the one between the two: a hold on the side of a nub or round an arete faces off
    // across the wall, and along it the hands may be far apart across the wall itself
    pastOther(h, x, z, o, nx, nz) {
      let fx = o.nx + nx, fz = o.nz + nz;
      const l = Math.hypot(fx, fz);
      if (l < 0.3) { fx = o.nx; fz = o.nz; } else { fx /= l; fz /= l; }
      return -h.side * ((x - o.x) * fz - (z - o.z) * fx);
    }

    // ------------------------------------------------------------ collision
    // (where the body's box overlaps rock by a little at the height of its body, move it the least way along x or z, up to
    // 6 cm, that frees it; where nothing so small frees it, leave it be)
    unstick() {
      const w = this.world, p = this.pos, hw = T.halfW, y0 = p.y + 0.05, y1 = p.y + this.height;
      const stuck = (x, z) => w.blocked(x - hw, y0, z - hw, x + hw, y1, z + hw);
      if (!stuck(p.x, p.z)) return false;
      for (let d = 0.01; d <= 0.06 + 1e-9; d += 0.01) {
        for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (!stuck(p.x + ax * d, p.z + az * d)) { p.x += ax * d; p.z += az * d; return true; }
        }
      }
      return false;
    }
    moveCollide(dx, dy, dz, allowStep, res) {
      const w = this.world, p = this.pos, hw = T.halfW, hit = this._hit;
      res.hx = res.hz = false; res.hy = 0; res.wx = res.wz = 0; res.box = null;
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.2));
      const sx = dx / n, sy = dy / n, sz = dz / n;
      for (let i = 0; i < n; i++) {
        if (sy !== 0) {
          const m = w.clip(p.x - hw, p.y, p.z - hw, p.x + hw, p.y + this.height, p.z + hw, 1, sy, hit);
          if (m !== sy) res.hy = sy > 0 ? 1 : -1;
          p.y += m;
        }
        let bx = false, bz = false, mx = 0, mz = 0;
        const xFirst = Math.abs(sx) >= Math.abs(sz);
        for (let k = 0; k < 2; k++) {
          if ((k === 0) === xFirst) {
            if (sx !== 0) {
              hit.box = null;
              mx = w.clip(p.x - hw, p.y, p.z - hw, p.x + hw, p.y + this.height, p.z + hw, 0, sx, hit);
              if (mx !== sx) { bx = true; res.wx = sx > 0 ? -1 : 1; res.box = hit.box; }
              p.x += mx;
            }
          } else if (sz !== 0) {
            hit.box = null;
            mz = w.clip(p.x - hw, p.y, p.z - hw, p.x + hw, p.y + this.height, p.z + hw, 2, sz, hit);
            if (mz !== sz) { bz = true; res.wz = sz > 0 ? -1 : 1; res.box = hit.box; }
            p.z += mz;
          }
        }
        if ((bx || bz) && allowStep) {
          // try stepping up
          const ox = p.x, oy = p.y, oz = p.z;
          const up = w.clip(p.x - hw, p.y, p.z - hw, p.x + hw, p.y + this.height, p.z + hw, 1, T.stepH, null);
          if (up > 0.02) {
            p.y += up;
            const rx = sx - mx, rz = sz - mz;
            const ax = rx !== 0 ? w.clip(p.x - hw, p.y, p.z - hw, p.x + hw, p.y + this.height, p.z + hw, 0, rx, null) : 0;
            p.x += ax;
            const az = rz !== 0 ? w.clip(p.x - hw, p.y, p.z - hw, p.x + hw, p.y + this.height, p.z + hw, 2, rz, null) : 0;
            p.z += az;
            if (Math.abs(ax) + Math.abs(az) > 1e-4) {
              const dn = w.clip(p.x - hw, p.y, p.z - hw, p.x + hw, p.y + this.height, p.z + hw, 1, -up - 0.001, null);
              p.y += dn;
              const rise = p.y - oy;
              if (rise > 0.005) {
                this.stepS.x -= rise; this.stepKick -= rise;
                if (ax === rx) bx = false;
                if (az === rz) bz = false;
              } else if (rise < -0.005) { p.x = ox; p.y = oy; p.z = oz; }
            } else { p.x = ox; p.y = oy; p.z = oz; }
          }
        }
        if (bx) res.hx = true;
        if (bz) res.hz = true;
      }
    }

    // which way out of the hill a body is pushed when all it stands on is the steps of a slab (null: it stands)
    slabUnder() {
      // (by how much of the feet each top bears: a sliver of ordinary rock beside a slab step is no footing)
      const p = this.pos, hw = T.halfW - 0.005;
      let n = null, as = 0, an = 0;
      for (const b of this.world.query(p.x - hw, p.y - 0.03, p.z - hw, p.x + hw, p.y + 0.01, p.z + hw, this._sq || (this._sq = []))) {
        if (b.thin || Math.abs(b.y1 - p.y) > 0.02) continue;
        const a = Math.max(0, Math.min(b.x1, p.x + hw) - Math.max(b.x0, p.x - hw)) * Math.max(0, Math.min(b.z1, p.z + hw) - Math.max(b.z0, p.z - hw));
        if (!b.slab) { an += a; continue; }
        if (a > as) n = b.slab;
        as += a;
      }
      return n && an < 0.05 ? n : null;
    }

    probeDown(maxD) {
      const p = this.pos, hw = T.halfW;
      const m = this.world.clip(p.x - hw, p.y, p.z - hw, p.x + hw, p.y + this.height, p.z + hw, 1, -maxD, this._hit);
      return m === -maxD ? -1 : -m;
    }

    setCrouch(on, speed) {
      if (on) {
        this.crouched = true; this.height = T.crouchH; this.eyeOffT = T.eyeCrouch;
        if (this.onGround && speed > T.slideMin && this.stun <= 0) { this.sliding = true; this.slideT = 0; this.emit('slideStart'); }
      } else {
        this.crouched = false; this.height = T.standH; this.eyeOffT = T.eyeStand;
        if (this.sliding) { this.sliding = false; this.emit('slideEnd'); }
      }
    }

    // --------------------------------------------------------- ground + air
    tickLoco(dt, inp) {
      const p = this.pos, v = this.vel, res = this._res || (this._res = {});
      let wx = this.fh.x * inp.mz + this.rt.x * inp.mx, wz = this.fh.z * inp.mz + this.rt.z * inp.mx;
      const wl = Math.hypot(wx, wz);
      if (wl > 1) { wx /= wl; wz /= wl; }
      const sp = Math.hypot(v.x, v.z);

      if (inp.crouch) { if (!this.crouched) this.setCrouch(true, sp); }
      else if (this.crouched && this.canStand()) {
        // (Ctrl tapped at a run, or as the feet come down running, is a roll over the shoulder; held, it is a slide)
        const tap = this.sliding && this.onGround && this.time - this.lastCrouchPress < T.rollTap;
        this.setCrouch(false);
        if (tap) this.roll();
      }

      if (this.onGround) {
        this.coyote = T.coyote; this.kickAvail = true; this.lastWall = null; this.airTime = 0; this.fallPeak = p.y; this.baseY = p.y;
        if (this.sliding) {
          this.slideT += dt;
          const ns = Math.max(0, sp - (T.slideDecel + (this.slideT > 0.75 ? 7 : 0)) * dt);
          if (sp > 1e-3) {
            let dx = v.x / sp + wx * 1.4 * dt, dz = v.z / sp + wz * 1.4 * dt;
            const l = Math.hypot(dx, dz);
            v.x = (dx / l) * ns; v.z = (dz / l) * ns;
          }
          if (ns < 2.6) { this.sliding = false; this.emit('slideEnd'); }
        } else {
          // Shift runs: straight ahead it builds to full speed, any other way it is a jog
          const running = inp.run && !this.crouched && this.stun <= 0 && wl > 0.01;
          if (running && inp.mz > 0.3 && sp > T.walkSpeed * 0.8) this.momentum = Math.min(1, this.momentum + dt / T.momentumTime);
          else this.momentum = Math.max(0, this.momentum - dt * 2.5);
          const k = Math.max(smoothstep(0, 1, this.momentum), running ? T.jogFrac : 0);
          let maxS = this.crouched ? T.crouchSpeed : T.walkSpeed + (T.runSpeed - T.walkSpeed) * k;
          if (this.stun > 0) maxS *= 0.45;
          if (this.world.water && p.y < this.world.water.y - 0.6) maxS = Math.min(maxS, T.walkSpeed * T.wadeSpeed);
          const tx = wx * maxS, tz = wz * maxS;
          const dx = tx - v.x, dz = tz - v.z, dl = Math.hypot(dx, dz);
          const acc = (wl > 0.01 ? T.groundAccel : T.groundDecel) * dt;
          if (dl <= acc) { v.x = tx; v.z = tz; } else { v.x += (dx / dl) * acc; v.z += (dz / dl) * acc; }
        }
      } else {
        this.coyote -= dt; this.airTime += dt;
        if (p.y > this.fallPeak) this.fallPeak = p.y;
        if (wl > 0.01) {
          const maxA = Math.max(sp, T.walkSpeed);
          let nvx = v.x + wx * T.airAccel * dt, nvz = v.z + wz * T.airAccel * dt;
          const ns = Math.hypot(nvx, nvz);
          if (ns > maxA) { nvx *= maxA / ns; nvz *= maxA / ns; }
          v.x = nvx; v.z = nvz;
        }
      }

      // jump
      if (this.jumpBuf > 0 && this.coyote > 0) {
        if (!(this.crouched && !this.sliding && !this.canStand())) {
          v.y = T.jumpV; this.onGround = false; this.coyote = 0; this.jumpBuf = 0; this.jumping = true; this.airTime = 0;
          if (this.sliding) { this.sliding = false; this.emit('slideEnd'); }
          this.emit('jump');
        }
      }
      if (!this.onGround) {
        let g = T.gravity;
        if (this.jumping && v.y > 0 && !inp.jump) g *= T.jumpCut;
        if (v.y <= 0) this.jumping = false;
        v.y -= g * dt;
        if (v.y < -55) v.y = -55;
      } else v.y = 0;

      const preVx = v.x, preVy = v.y, preVz = v.z;
      let dx = v.x * dt, dz = v.z * dt;
      if (this.onGround && this.crouched && !this.sliding) {
        // edge guard: never creep off a ledge while crouched
        const hw = T.halfW, w = this.world;
        if (dx !== 0 && !w.blocked(p.x + dx - hw, p.y - 0.6, p.z - hw, p.x + dx + hw, p.y - 0.01, p.z + hw)) { dx = 0; v.x = 0; }
        if (dz !== 0 && !w.blocked(p.x + dx - hw, p.y - 0.6, p.z + dz - hw, p.x + dx + hw, p.y - 0.01, p.z + dz + hw)) { dz = 0; v.z = 0; }
      }
      this.moveCollide(dx, v.y * dt, dz, this.onGround, res);
      // A jump pressed a few frames after hitting a wall should still use
      // the approach. Save the incoming vector before collision clips it.
      if ((res.hx || res.hz) && inp.mz > 0 && Math.hypot(preVx, preVz) > 1) {
        this.impactAt = this.time; this.impactX = preVx; this.impactZ = preVz;
      }
      if (res.hx) v.x = 0;
      if (res.hz) v.z = 0;
      if (res.hy > 0 && v.y > 0) v.y = 0;

      if (this.onGround) {
        const d = this.probeDown(T.stepDown);
        if (d < 0) this.onGround = false;
        else if (d > 1e-4) { p.y -= d; this.stepS.x += d; this.stepKick += d; }
        // footsteps
        const moved = Math.hypot(v.x, v.z) * dt;
        if (!this.sliding) {
          this.stride += moved;
          const sl = this.crouched ? 0.55 : 0.85 + Math.hypot(v.x, v.z) * 0.13;
          if (this.stride > sl) { this.stride -= sl; this.lead *= -1; this.emit('step', { speed: Math.hypot(v.x, v.z) }); }
        }
      } else if (res.hy < 0) {
        this.land(-preVy);
        if (this.mode === 'dead') return;
      }
      // the steps of a slab are for the hands: a body on them and on nothing else slides off, out from the hill
      if (this.onGround) {
        const n = this.slabUnder();
        if (n) {
          this.onGround = false; this.coyote = 0; this.jumpBuf = 0;
          v.x = v.x * 0.3 + n[0] * 2.4; v.z = v.z * 0.3 + n[1] * 2.4; v.y = Math.min(v.y, -0.5);
          if (this.time - (this.slabT || -9) > 0.8) this.emit('slip', { slab: true });
          this.slabT = this.time;
        }
      }

      if (!this.onGround) {
        // kick-up: one extra step up a wall struck head-on
        if ((res.hx || res.hz) && this.kickAvail && inp.mz > 0 && v.y > -4.5 && !this.crouched) {
          const nx = res.hx ? res.wx : 0, nz = res.hx ? 0 : res.wz;
          const vin = -(preVx * nx + preVz * nz);
          const psp = Math.hypot(preVx, preVz);
          if (vin > 2.8 && vin / Math.max(psp, 0.01) > 0.72 && -(this.fh.x * nx + this.fh.z * nz) > 0.55) {
            const hw = T.halfW;
            const cx = p.x - nx * (hw + 0.1), cz = p.z - nz * (hw + 0.1);
            if (this.world.blocked(cx - 0.1, p.y + 1.95, cz - 0.1, cx + 0.1, p.y + 2.3, cz + 0.1)) {
              v.y = Math.min(T.kickMax, Math.max(v.y, 0) * 0.4 + T.kickV);
              this.kickAvail = false; this.jumping = false;
              this.emit('kick', { nx, nz });
            }
          }
        }
        if (inp.mz > 0 && v.y > -7 && this.vaultCool <= 0 && !this.crouched) {
          const m = this.findVault(wx, wz, inp);
          if (m) { this.startMantle(m, true); return; }
        }
        if (this.tryWallrun(inp)) return;
      }
    }

    land(impact) {
      const v = this.vel;
      this.onGround = true; v.y = 0; this.jumping = false;
      const rolled = this.time - this.lastCrouchPress < T.rollWindow;
      if (impact > (rolled ? T.deathVRoll : T.deathV)) { this.die('fall', impact); return; }
      if (impact > T.hardV) {
        if (rolled) { this.rollT = 0.5; this.emit('land', { v: impact, roll: true }); }
        else {
          const k = (impact - T.hardV) / (T.deathV - T.hardV);
          v.x *= 0.25; v.z *= 0.25; this.stun = 0.35 + 0.45 * k; this.momentum = 0;
          this.stamina = Math.max(0, this.stamina - (0.1 + 0.3 * k));
          this.emit('land', { v: impact, hard: true, k });
        }
      } else if (rolled && !this.crouched && impact > 3 && Math.hypot(v.x, v.z) > 2.5) {
        // (off any jump: Ctrl tapped and let go before the ground is a roll over the shoulder; still held, it is a slide)
        this.emit('land', { v: impact }); this.roll();
      } else if (!(impact < 5 && this.time - (this.slabT || -9) < 0.3)) this.emit('land', { v: impact }); // (not every step slid down a slab)
      if (this.crouched && !this.sliding && Math.hypot(v.x, v.z) > T.slideMin) { this.sliding = true; this.slideT = 0; this.emit('slideStart'); }
      this.stride = 0;
    }

    roll() { this.rollT = 0.5; this.emit('roll'); }

    die(cause, impact) {
      if (this.mode === 'dead') return;
      for (const h of this.hands) { h.state = 'free'; h.armed = false; h.latched = false; h.pre = null; }
      this.mode = 'dead'; this.deadT = 0; this.deathCause = cause;
      if (cause === 'fall') { this.vel.x = this.vel.y = this.vel.z = 0; }
      this.emit('die', { cause, impact: impact || 0 });
    }

    tickDead(dt) {
      this.deadT += dt;
      if (this.deathCause === 'abyss') { this.pos.y += this.vel.y * dt; this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; }
      else if (this.deathCause === 'cold') this.pos.y -= 0.4 * dt;
      else this.eyeOff += (0.22 - this.eyeOff) * (1 - Math.exp(-9 * dt));
      this.syncEye();
    }

    // ----------------------------------------------------------------- swim
    enterSwim() {
      const v = this.vel, impact = -v.y;
      if (this.mode === 'wallrun') { this.wr = null; this.emit('wallrunEnd'); }
      if (this.crouched) this.setCrouch(false);
      this.mode = 'swim'; this.onGround = false; this.jumping = false; this.momentum = 0; this.airTime = 0; this.jumpBuf = 0;
      if (impact >= Math.sqrt(2 * T.gravity * (T.waterFall - T.swimEnter))) { this.die('fall', impact); return; }
      if (impact > T.hardV) this.stun = 0.6;
      v.x *= 0.4; v.z *= 0.4; v.y = Math.max(v.y * 0.25, -4);
      this.emit('splash', { v: impact });
    }

    // Afloat: across the water at a swimmer's pace (slower as the cold takes hold), held at the float by the sea, up
    // onto anything low enough from there, or onto a hold. No jumping out: Space lunges only for a hold just out of reach
    tickSwim(dt, inp) {
      const p = this.pos, v = this.vel, w = this.world.water, res = this._res || (this._res = {});
      let wx = this.fh.x * inp.mz + this.rt.x * inp.mx, wz = this.fh.z * inp.mz + this.rt.z * inp.mx;
      const wl = Math.hypot(wx, wz);
      if (wl > 1) { wx /= wl; wz /= wl; }
      const sp = T.swimSpeed * (1 - 0.4 * this.chill) * (this.stun > 0 ? 0.5 : 1);
      const dx = wx * sp - v.x, dz = wz * sp - v.z, dl = Math.hypot(dx, dz), acc = T.swimAccel * dt;
      if (dl <= acc) { v.x = wx * sp; v.z = wz * sp; } else { v.x += (dx / dl) * acc; v.z += (dz / dl) * acc; }
      if (this.jumpBuf > 0) {
        this.jumpBuf = 0;
        let any = false;
        this.eye.y += T.lungeUp;
        for (const h of this.hands) {
          if (h.state !== 'free' || h.cool > 0) continue;
          const c = this.findGrip(h, true);
          if (c) { this.startReach(h, c); h.armed = true; if (this.gripMode === 'hold') h.latched = true; any = true; }
        }
        this.eye.y -= T.lungeUp;
        if (any) { v.y = T.lunge; this.emit('lunge'); }
      }
      const fy = w.y + T.floatFeet + 0.04 * Math.sin(this.time * 2.1);
      v.y += (16 * (fy - p.y) - 5.6 * v.y) * dt;
      this.moveCollide(v.x * dt, v.y * dt, v.z * dt, true, res);
      if (res.hx) v.x = 0;
      if (res.hz) v.z = 0;
      this.airTime = 0; this.fallPeak = p.y; this.baseY = p.y;
      // (the feet find the bottom: wading)
      if (res.hy < 0) { v.y = 0; this.mode = 'loco'; this.onGround = true; return; }
      if (res.hy > 0 && v.y > 0) v.y = 0;
      this.stride += Math.hypot(v.x, v.z) * dt;
      if (this.stride > 1.1) { this.stride = 0; this.emit('stroke', { speed: Math.hypot(v.x, v.z) }); }
      if (inp.mz > 0 && this.vaultCool <= 0) {
        const m = this.findVault(wx, wz);
        if (m) this.startMantle(m, false);
      }
    }

    // -------------------------------------------------------------- wallrun
    // The face of a wall beside the body, toward (dx, dz), within reach of its side, between heights y0 and y1 over the
    // feet: where its nearest plane is (NaN: none there)
    wallFace(dx, dz, reach, y0, y1) {
      const p = this.pos, hw = T.halfW, q = this._wq || (this._wq = []);
      const x0 = dx > 0 ? p.x + hw : dx < 0 ? p.x - hw - reach : p.x - hw * 0.6;
      const x1 = dx > 0 ? p.x + hw + reach : dx < 0 ? p.x - hw : p.x + hw * 0.6;
      const z0 = dz > 0 ? p.z + hw : dz < 0 ? p.z - hw - reach : p.z - hw * 0.6;
      const z1 = dz > 0 ? p.z + hw + reach : dz < 0 ? p.z - hw : p.z + hw * 0.6;
      let best = NaN;
      for (const b of this.world.query(x0, p.y + y0, z0, x1, p.y + y1, z1, q)) {
        if (b.thin) continue;
        const e = dx > 0 ? b.x0 : dx < 0 ? b.x1 : dz > 0 ? b.z0 : b.z1;
        if (best !== best || (dx + dz > 0 ? e < best : e > best)) best = e;
      }
      return best;
    }
    // A wall beside the body: standing at the knee and at the hip, within reach of its side. Its plane (the nearer of
    // the two), and whether it still reaches the hip (a body risen over its top comes back down beside it). null: none.
    probeWall(dx, dz, reach) {
      const lo = this.wallFace(dx, dz, reach, 0.3, 0.45);
      if (lo !== lo) return null;
      const hi = this.wallFace(dx, dz, reach, 0.85, 1.0), hip = hi === hi && Math.abs(hi - lo) < 0.35;
      return { plane: !hip ? lo : dx + dz > 0 ? Math.min(lo, hi) : Math.max(lo, hi), hip };
    }
    // how high the wall whose face is at plane stands, over the feet (from the hip up to 4 m)
    wallHeight(dx, dz, plane) {
      const p = this.pos, w = this.world, ax = dx !== 0, D = 0.5;
      const a0 = ax ? (dx > 0 ? plane : plane - D) : p.x - 0.2, a1 = ax ? (dx > 0 ? plane + D : plane) : p.x + 0.2;
      const c0 = ax ? p.z - 0.2 : dz > 0 ? plane : plane - D, c1 = ax ? p.z + 0.2 : dz > 0 ? plane + D : plane;
      let y = 0.85;
      while (y < 4 && w.blocked(a0, p.y + y, c0, a1, p.y + y + 0.2, c1)) y += 0.2;
      return y;
    }

    // A wall run starts in the air, running (W held) along a wall that stands beside the body at least as high as the
    // body is tall, whether the body jumped or dropped off something. The wall may be a long stride off: the body is
    // drawn in to it.
    tryWallrun(inp) {
      const v = this.vel, sp = Math.hypot(v.x, v.z);
      if (this.wrCool > 0 || inp.mz <= 0 || this.crouched || v.y < -11 || sp < T.wrMinSpeed || this.airTime < 0.06) return false;
      const vx = v.x / sp, vz = v.z / sp;
      let best = null, bestS = 0;
      for (let s = 0; s < 4; s++) {
        const nx = s === 0 ? 1 : s === 1 ? -1 : 0, nz = s === 2 ? 1 : s === 3 ? -1 : 0;
        const into = -(vx * nx + vz * nz);
        if (into < -0.25 || into > 0.8) continue;
        const pr = this.probeWall(-nx, -nz, T.wrReach);
        if (!pr || !pr.hip) continue;
        const k = s * 100000 + Math.round(pr.plane * 10);
        if (this.lastWall === k) continue;
        let ax = vx - (vx * nx + vz * nz) * nx, az = vz - (vx * nx + vz * nz) * nz;
        const al = Math.hypot(ax, az);
        if (al < 1e-3) continue;
        ax /= al; az /= al;
        const as = sp * al;
        if (as < T.wrMinSpeed * 0.85) continue;
        if (this.fh.x * ax + this.fh.z * az < 0.3) continue;
        // (a wall no taller than a body, over the ground it left, is something to vault, not to run along)
        const top = this.pos.y + this.wallHeight(-nx, -nz, pr.plane), from = this.baseY === undefined ? this.pos.y : Math.min(this.pos.y, this.baseY);
        if (top - from < 1.9) continue;
        if (as > bestS) { bestS = as; best = { nx, nz, ax, az, key: k, plane: pr.plane }; }
      }
      if (!best) return false;
      const side = -(this.rt.x * best.nx + this.rt.z * best.nz) > 0 ? 1 : -1;
      this.wr = { nx: best.nx, nz: best.nz, ax: best.ax, az: best.az, t: 0, key: best.key, side, release: 0, plane: best.plane, lifted: this.jumping };
      this.mode = 'wallrun';
      const sa = Math.max(bestS, 6.6);
      v.x = best.ax * sa; v.z = best.az * sa;
      // (a body that only ran off something is kicked up the wall nearly as well as one that jumped)
      v.y = clamp(v.y * 0.4 + 1.3, v.y > -4 ? 2.6 : 1.0, 3.0);
      this.jumping = false;
      this.emit('wallrunStart', { side });
      return true;
    }

    tickWallrun(dt, inp) {
      const w = this.wr, v = this.vel, p = this.pos, res = this._res || (this._res = {});
      w.t += dt;
      let sa = v.x * w.ax + v.z * w.az;
      if (this.jumpBuf > 0 && (w.t < (w.lifted ? 0.12 : T.wrGrace))) {
        // pressed just as the run began (a jump at the gap a step late, having already run off the edge): it is the
        // jump onto the wall, not one off it
        this.jumpBuf = 0;
        if (!w.lifted) { w.lifted = true; v.y = Math.max(v.y, 3.0); }
      } else if (this.jumpBuf > 0) {
        // wall jump: leave along the run, pushed off the wall, biased toward the look direction
        let dx = w.ax * 0.55 + this.fh.x * 0.45 + w.nx * 0.5, dz = w.az * 0.55 + this.fh.z * 0.45 + w.nz * 0.5;
        let l = Math.hypot(dx, dz); dx /= l; dz /= l;
        const dn = dx * w.nx + dz * w.nz;
        if (dn < 0.35) { dx += w.nx * (0.35 - dn); dz += w.nz * (0.35 - dn); l = Math.hypot(dx, dz); dx /= l; dz /= l; }
        const s = Math.max(sa, 6.4);
        v.x = dx * s; v.z = dz * s; v.y = 6.6;
        this.mode = 'loco'; this.jumping = true; this.jumpBuf = 0; this.lastWall = w.key; this.wrCool = 0.18; this.airTime = 0.1;
        this.emit('wallJump', { side: w.side });
        this.tickLoco(dt, inp); // keep moving on the tick that changes mode: a skipped step reads as a hitch
        return;
      }
      // (the body is drawn in from as far off as the run began, and then kept against the face)
      const gap0 = Math.max(0, w.nx !== 0 ? (p.x - w.plane) * w.nx - T.halfW : (p.z - w.plane) * w.nz - T.halfW);
      const pr = this.probeWall(-w.nx, -w.nz, Math.max(0.55, gap0 + 0.2));
      let end = !pr || w.t > T.wrMax || inp.crouchPressed;
      if (inp.mz <= 0) { w.release += dt; if (w.release > 0.12) end = true; } else w.release = 0;
      if (end) {
        this.mode = 'loco'; this.wrCool = 0.25; this.lastWall = w.key; this.airTime = 0.1;
        this.emit('wallrunEnd');
        this.tickLoco(dt, inp);
        return;
      }
      w.plane = pr.plane;
      sa += (T.wrSpeed - sa) * Math.min(1, 3 * dt);
      v.y -= (w.t < T.wrHold ? T.wrGrav : T.wrGrav + (w.t - T.wrHold) * 26) * dt;
      // (risen with the hips over the wall's top: back down beside it)
      if (!pr.hip && v.y > -0.8) v.y = -0.8;
      // hold against the wall
      const gap = Math.max(0, w.nx !== 0 ? (p.x - pr.plane) * w.nx - T.halfW : (p.z - pr.plane) * w.nz - T.halfW);
      const vn = clamp(-gap * 12, -4.5, 3);
      v.x = w.ax * sa + w.nx * vn; v.z = w.az * sa + w.nz * vn;
      this.moveCollide(v.x * dt, v.y * dt, v.z * dt, false, res);
      const blockedAlong = (res.hx && w.ax !== 0) || (res.hz && w.az !== 0);
      if (res.hy > 0 && v.y > 0) v.y = 0;
      this.stride += sa * dt;
      if (this.stride > 1.05) { this.stride = 0; this.emit('step', { speed: sa, wall: true }); }
      if (res.hy < 0) { this.mode = 'loco'; this.emit('wallrunEnd'); this.land(-v.y); return; }
      if (blockedAlong) { this.mode = 'loco'; this.wrCool = 0.3; this.lastWall = w.key; this.emit('wallrunEnd'); }
    }

    // ------------------------------------------------------- mantle / vault
    // Somewhere behind an edge to get onto: room for a crouched body, and under it a patch of top a foot deep and a foot
    // across, all within a few cm of one height. Straight back from the edge first, then a little to either side, then
    // further back; the edge's own height first, then a step up to `up` higher. And a way to it over the edge, from just
    // in front of it level with `from` (or the edge). Only `back` or more behind the edge, if given. Room to stand up
    // in comes before room only to crouch.
    standSpot(px, py, pz, nx, nz, up, from, back) {
      up = up || 0;
      const tx = -nz, tz = nx, hw = T.halfW, bs = this._sb || (this._sb = []);
      const lat = from ? clamp((from.x - px) * tx + (from.z - pz) * tz, -0.4, 0.4) : 0;
      const ax = px - nx * 0.75, az = pz - nz * 0.75, ox = px + nx * 0.12 + tx * lat, oz = pz + nz * 0.12 + tz * lat;
      bs.length = 0;
      for (const b of this.world.query(Math.min(px, ax, ox) - 0.75, py - 0.12, Math.min(pz, az, oz) - 0.75, Math.max(px, ax, ox) + 0.75, py + up + T.standH + 0.05, Math.max(pz, az, oz) + 0.75, this._q2 || (this._q2 = []))) if (!b.thin) bs.push(b);
      const hit = (x0, y0, z0, x1, y1, z1) => { for (const b of bs) if (b.x1 > x0 && b.x0 < x1 && b.y1 > y0 && b.y0 < y1 && b.z1 > z0 && b.z0 < z1) return true; return false; };
      const fit = (x, y, z, h, w) => !hit(x - w, y + 0.005, z - w, x + w, y + h, z + w);
      // rock to put a foot on at this point: a top a few cm under y at most
      const under = (x, y, z) => { for (const b of bs) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 >= y - 0.06 && b.y1 <= y + 0.025) return true; return false; };
      const ys = this._sy || (this._sy = []);
      ys.length = 0; ys.push(py);
      for (const b of bs) if (b.y1 > py + 0.01 && b.y1 <= py + up && !ys.includes(b.y1)) ys.push(b.y1);
      ys.sort((a, c) => a - c);
      const sup = this._sup || (this._sup = []);
      let low = null;
      for (const y of ys) for (const d of SPOT_D) for (const u of SPOT_U) {
        if (back !== undefined && d < back) continue;
        const x = px - nx * d + tx * u, z = pz - nz * d + tz * u, sy = y + 0.02;
        if (!fit(x, sy, z, T.crouchH, hw)) continue;
        // a 0.2 x 0.2 patch of top inside the footprint (any 3 x 3 of a 6 x 5 grid at 0.1)
        for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) sup[i * 5 + j] = under(x - nx * (i - 2.5) * 0.1 + tx * (j - 2) * 0.1, y, z - nz * (i - 2.5) * 0.1 + tz * (j - 2) * 0.1);
        let ok = false;
        for (let i = 0; i < 4 && !ok; i++) for (let j = 0; j < 3 && !ok; j++) {
          let all = true;
          for (let a = 0; a < 3 && all; a++) for (let c = 0; c < 3 && all; c++) all = sup[(i + a) * 5 + j + c];
          ok = all;
        }
        if (!ok) continue;
        // the way there: up in front of the edge, then over it (the middle of the body: it can twist past a corner)
        const wy = Math.max(sy, py + 0.02);
        let way = true;
        for (let k = 0; k <= 4 && way; k++) way = fit(lerp(ox, x, k / 4), wy, lerp(oz, z, k / 4), T.crouchH * 0.8, 0.1);
        if (!way) continue;
        // (somewhere to stand up rather than crouch, if there is one)
        if (fit(x, sy, z, T.standH, hw)) return { x, y: sy, z, stand: true };
        if (!low) low = { x, y: sy, z, stand: false };
      }
      return low;
    }

    // a top in front of a jump: low enough to vault onto, or up to a lip the hands can catch above the head, to hang
    // from it a moment and pull up onto the elbows, then press up and step over (deep)
    findVault(wx, wz, inp) {
      const impact = inp && this.time - this.impactAt < T.impactGrace;
      const vx = impact ? this.impactX : this.vel.x, vz = impact ? this.impactZ : this.vel.z;
      const p = this.pos, Ls = this.world.ledgesNear(p.x, p.z, 1.3, this._l, p.y + (inp ? 0 : 0.35), p.y + T.catchTop + 0.05);
      let best = null, bestY = -1e9;
      for (const L of Ls) {
        if (L.cls < 2) continue;
        const h = L.y - p.y;
        if (h <= 0 || h > T.catchTop || L.y > this.eye.y + 0.6) continue;
        if (this.fh.x * L.nx + this.fh.z * L.nz > -0.5) continue;
        if (wx * L.nx + wz * L.nz > -0.35) continue;
        const dn = L.alongZ ? (p.x - L.e) * L.nx : (p.z - L.e) * L.nz;
        if (dn < 0.05 || dn > 0.72) continue;
        const into = -(vx * L.nx + vz * L.nz), rise = L.y - this.baseY;
        // Catch a foot clipping the last few cm. Leave a clean jump alone,
        // including a jump cut short by letting go of Space.
        if (h < 0.4) {
          if (!inp || rise <= T.stepH || into < 1 || rise > T.tallTop) continue;
          const t = Math.max(0, dn - T.halfW) / into;
          const g = T.gravity * (inp.jump ? 1 : T.jumpCut);
          if (this.vel.y * t - 0.5 * g * t * t >= h) continue;
        }
        const along = L.alongZ ? p.z : p.x;
        if (along < L.lo - 0.1 || along > L.hi + 0.1) continue;
        const drift = into > 1 ? clamp((L.alongZ ? vz : vx) * dn / into, -0.32, 0.32) : 0;
        const t = clamp(along + drift, L.lo + 0.05, L.hi - 0.05);
        const px = L.alongZ ? L.e : t, pz = L.alongZ ? t : L.e;
        const s = this.standSpot(px, L.y, pz, L.nx, L.nz, 0.1, p, 0.1);
        if (!s) continue;
        if (L.y > bestY) {
          const run = inp && into > T.vaultSpeed * 0.7 && Math.hypot(vx, vz) >= T.vaultSpeed && s.stand;
          const high = h > T.vaultTop && !(run && this.vel.y > 2 && h <= T.tallTop);
          bestY = L.y;
          best = { px, py: L.y, pz, nx: L.nx, nz: L.nz, spot: s, vx, vz, run, deep: high || rise > T.tallTop };
        }
      }
      return best;
    }

    findMantleFromHang() {
      // a top to get onto: behind a gripped edge (a step up included), or behind another edge the hands could get over
      // from here, facing the same way and no more than a forearm above them
      let best = null, lo = 1e9, hi = -1e9;
      const e = this.eye, cand = this._mc || (this._mc = []);
      cand.length = 0;
      for (const h of this.hands) if (h.state === 'grip') { cand.push(h.hold.L); lo = Math.min(lo, h.hold.y); hi = Math.max(hi, h.hold.y); }
      const held = cand.length;
      if (!held) return null;
      for (const L of this.world.ledgesNear(e.x, e.z, 0.9, this._l, lo - 0.08, hi + 0.35)) {
        if (cand.includes(L) || L.box.thin || L.y < lo - 0.08 || L.y > hi + 0.35 || L.y > e.y + 0.6) continue;
        if (L.nx * this.hn.x + L.nz * this.hn.z < 0.7) continue;
        cand.push(L);
      }
      for (let i = 0; i < cand.length; i++) {
        const L = cand[i];
        const along = clamp(L.alongZ ? e.z : e.x, L.lo + 0.02, L.hi - 0.02);
        const px = L.alongZ ? L.e : along, pz = L.alongZ ? along : L.e;
        if (i >= held) {
          // (not held: the edge must be in front of the body and within an arm of the shoulders)
          const dn = (e.x - px) * L.nx + (e.z - pz) * L.nz;
          if (dn < -0.05 || Math.hypot(px - e.x, L.y - (e.y - T.shoulderDrop), pz - e.z) > T.armLen + 0.25) continue;
        }
        if (best && L.y <= best.py) continue;
        const s = this.standSpot(px, L.y, pz, L.nx, L.nz, 0.3, this.pos);
        if (!s) continue;
        // (a shelf with the face going on up above it, while you look up that face: W is climbing on, not stepping onto it)
        if (this.faceAbove(s, L.nx, L.nz) && this.lookingAbove(s.y + 0.3)) continue;
        // (and the body can get there: up from where it hangs, then across in front of the edge)
        if (!this.wayOver(e, px + L.nx * 0.12, L.y + 0.02, pz + L.nz * 0.12, s.y + (s.stand ? T.eyeStand : T.eyeCrouch))) continue;
        best = { px, py: L.y, pz, nx: L.nx, nz: L.nz, spot: s };
      }
      return best;
    }

    // whether the rock rises on above a spot to stand on: somewhere within a stride further in, from a little over knee
    // height to over the head
    faceAbove(s, nx, nz) {
      const tx = -nz, tz = nx, w = this.world, x0 = s.x - nx * T.halfW, z0 = s.z - nz * T.halfW, x1 = s.x - nx * (T.halfW + 0.5), z1 = s.z - nz * (T.halfW + 0.5);
      return !!w.blocked(Math.min(x0, x1) - Math.abs(tx) * 0.2, s.y + 0.6, Math.min(z0, z1) - Math.abs(tz) * 0.2, Math.max(x0, x1) + Math.abs(tx) * 0.2, s.y + 1.9, Math.max(z0, z1) + Math.abs(tz) * 0.2);
    }

    // whether the line of sight meets the rock (or, with none within 3 m, the sky) above height y
    lookingAbove(y) {
      const o = this.aim.on ? this.aim : this.eye, l = this.look, t = this.world.raycast(o.x, o.y, o.z, l.x * 3, l.y * 3, l.z * 3);
      return t <= 1 ? o.y + l.y * 3 * t > y : l.y > 0.5;
    }

    // room for a body's middle to rise from the eye to the height it ends at (eyeTo), then go across to (x, z) over the lip at y
    wayOver(e, x, y, z, eyeTo) {
      const w = this.world, r = 0.1, top = Math.max(Math.max(e.y, y) + 0.8, eyeTo + 0.1);
      if (w.blocked(e.x - r, e.y, e.z - r, e.x + r, top, e.z + r)) return false;
      for (let k = 1; k <= 4; k++) {
        const cx = lerp(e.x, x, k / 4), cz = lerp(e.z, z, k / 4);
        if (w.blocked(cx - r, y, cz - r, cx + r, Math.max(y + 0.8, top), cz + r)) return false;
      }
      return true;
    }

    // Resolve the palms once, independently of the landing spot. Two
    // adjoining blocks may have different tops and different front planes.
    // Retain plain points (no references into the streamed world or save).
    mantleHand(m, h) {
      if (h.state === 'grip' && Math.abs(h.hold.y - m.py) <= 0.36) {
        const { x, y, z, nx, nz, cls, two } = h.hold;
        return { x, y, z, nx, nz, cls, two, held: true };
      }
      const { px, py, pz, nx, nz } = m, tx = nz, tz = -nx;
      const wide = m.kind === 'vault' ? 0.26 : 0.21;
      const x = px + tx * wide * h.side, z = pz + tz * wide * h.side;
      let best = null, cost = Infinity;
      for (const L of this.world.ledgesNear(x, z, 0.36, this._l, py - 0.36, py + 0.36)) {
        if (L.nx !== nx || L.nz !== nz || L.box.thin || L.cls !== 2 || L.len < 0.1 || Math.abs(L.y - py) > 0.36) continue;
        const t = clamp(L.alongZ ? z : x, L.lo + 0.05, L.hi - 0.05);
        const ax = L.alongZ ? L.e : t, az = L.alongZ ? t : L.e;
        const lat = ((ax - px) * tx + (az - pz) * tz) * h.side;
        const depth = Math.abs((ax - px) * nx + (az - pz) * nz);
        if (lat < 0.075 || lat > 0.43 || depth > 0.23) continue;
        const score = Math.abs(lat - wide) + 0.55 * depth + 0.18 * Math.abs(L.y - py);
        if (score < cost) { best = { x: ax, y: L.y, z: az, nx, nz }; cost = score; }
      }
      return best;
    }

    startMantle(m, auto) {
      this.syncEye();
      const e = this.eye, v = this.vel, s = m.spot;
      const ey = s.y + (s.stand ? T.eyeStand : T.eyeCrouch);
      const raise = Math.max(0, ey - e.y), deep = !!m.deep, fast = !!m.run && !deep;
      const kind = deep ? 'catch' : fast ? 'vault' : auto ? 'step' : 'press';
      const vx = m.vx ?? v.x, vz = m.vz ?? v.z, lat = vx * m.nz - vz * m.nx;
      const carry = this.mode === 'hang' && this.hangSpeed ? this.hangSpeed * (1 - smoothstep(0.2, 1, this.time - this.hangAt)) : 0;
      const speed = auto ? Math.hypot(vx, vz) : carry;
      const lead = Math.abs(lat) > 0.65 ? Math.sign(lat) : this.lead;
      const drive = smoothstep(0, T.runSpeed, speed);
      const tired = 1 - smoothstep(0.04, 0.28, this.stamina);
      const speedOut = Math.min(s.stand ? T.runSpeed : T.crouchSpeed, Math.max(auto ? 1.5 : 2.25, speed * (deep ? T.catchCarry : T.vaultCarry))) * (1 - 0.22 * tired);
      const effort = (deep ? 0.89 + 0.24 * raise - 0.24 * drive :
        fast ? 0.23 + 0.14 * raise : auto ? 0.34 + 0.19 * raise - 0.06 * drive : 0.39 + 0.22 * raise) * (1 + 0.28 * tired);

      // Spend a longer stride on a broad top only if there is continuous
      // support and room for a standing body. A rail still gets the short step.
      let ex = s.x, ez = s.z;
      if (auto && s.stand) {
        const side = clamp(lat / Math.max(1, speed), -0.65, 0.65);
        for (let d = 0.08; d <= drive * (deep ? 0.41 : 0.57); d += 0.08) {
          const x = s.x + d * (m.nz * side - m.nx), z = s.z - d * (m.nx * side + m.nz);
          if (!this.fits(x, s.y, z, T.standH) || !this.world.blocked(x - 0.015, s.y - 0.06, z - 0.015, x + 0.015, s.y, z + 0.015)) break;
          ex = x; ez = z;
        }
      }
      const dist = Math.hypot(ex - e.x, ez - e.z) || 0.001;
      const dn = (e.x - m.px) * m.nx + (e.z - m.pz) * m.nz;
      const load = deep ? 0.57 : fast ? 0.34 : 0.38;
      const approach = clamp(dn - (fast ? 0.18 : 0.28), 0, dist * 0.6);
      const dur = Math.max(effort, (dist - approach) / ((1 - load) * Math.max(T.walkSpeed, speed)));
      const through = Math.min((fast ? 0.52 : deep ? 0.04 : 0.3) * speed, approach / (dur * load), (dist - approach) / (dur * (1 - load)));
      this.mt = {
        t: 0, dur, sx: e.x, sy: e.y, sz: e.z, ex, ey, ez, stand: s.stand, auto, deep, kind,
        px: m.px, py: m.py, pz: m.pz, nx: m.nx, nz: m.nz,
        lead, dist, approach, load, through, speed, speedOut, vy: v.y, go: 1,
        stopRoom: Math.abs((ex - e.x) * m.nz - (ez - e.z) * m.nx) < 0.01 ? Math.hypot(ex - s.x, ez - s.z) : 0,
        // A high arrival can clear in stride. Only reach down when there
        // is actually something within arm's reach to push against.
        brace: !auto || deep || e.y - m.py < 0.91,
        plant: deep ? 0.84 : fast ? 0.74 : 0.71,
      };
      this.impactAt = -1;
      const mt = this.mt;
      mt.left = this.mantleHand(mt, this.hands[0]);
      mt.right = this.mantleHand(mt, this.hands[1]);
      const split = mt.left && mt.right && Math.abs(mt.left.y - mt.right.y) > 0.005;
      if (split) {
        mt.brace ||= e.y - Math.max(mt.left.y, mt.right.y) < 0.91;
        mt.bank = clamp((mt.right.y - mt.left.y) / 0.46, -0.5, 0.5);
        mt.lead = mt.bank > 0 ? -1 : 1; // push off the higher palm
      } else if (mt.left && !mt.right) mt.lead = 1;
      else if (mt.right && !mt.left) mt.lead = -1;
      mt.both = !!(mt.left && mt.right && (split || !fast));
      mt.brace = !!(mt.brace && (mt.left || mt.right));
      for (const h of this.hands) {
        if (h.state !== 'free') { h.state = 'free'; h.hold = null; }
        h.block = true; h.armed = false; h.latched = false; h.pre = null;
      }
      if (this.mode === 'hang') this.charging = false;
      this.mode = 'mantle'; this.onGround = false; this.sliding = false; this.crouched = false;
      this.stamina = Math.max(0.01, this.stamina - (auto ? 0.008 : 0.03));
      this.exert = this.time;
      this.hn.x = m.nx; this.hn.z = m.nz;
      this.emit('mantle', { auto, kind, brace: mt.brace, both: mt.both, hand: -mt.lead, x: m.px, y: m.py, z: m.pz, nx: m.nx, nz: m.nz });
    }

    tickMantle(dt, inp) {
      const m = this.mt, e = this.eye, p = this.pos, v = this.vel;
      m.t += dt;
      const s = Math.min(1, m.t / m.dur);
      const pushing = inp.mz > 0 && this.fh.x * m.nx + this.fh.z * m.nz < -0.05;
      m.go = clamp(m.go + dt * (pushing ? 7 : -10), 0, 1);
      const first = m.dur * m.load;
      let d;
      if (m.t < first) d = travel(m.t / first, m.approach, m.speed * first, m.through * first);
      else {
        // A change of input only alters the remaining path. Re-evaluating
        // the whole curve with a new exit speed would jump ahead on release.
        if (!m.path || m.path.pushing !== pushing) {
          const start = Math.max(first, m.t - dt), left = m.dur - start;
          const at = m.path ? Math.hypot(e.x - m.sx, e.z - m.sz) : m.approach;
          const speed = m.path ? Math.hypot(v.x, v.z) : m.through;
          if (m.stopRoom && !m.planted) {
            // Brake and resume only on the extra supported distance we
            // reserved. Leave the foot plant where it was planned.
            const cut = pushing ? -Math.min(m.braked || 0, left * m.speedOut / 3)
              : Math.min(m.stopRoom - (m.braked || 0), left * m.speedOut / 3, (m.dist - at) * 0.45);
            m.ex = lerp(m.ex, m.sx, cut / m.dist); m.ez = lerp(m.ez, m.sz, cut / m.dist);
            m.dist -= cut; m.braked = (m.braked || 0) + cut;
          }
          m.path = { start, at, speed, pushing };
        }
        const { start, at, speed } = m.path, left = m.dur - start;
        d = at + travel(Math.min(1, (m.t - start) / left), m.dist - at, speed * left, pushing ? m.speedOut * left : 0);
      }
      const nx = lerp(m.sx, m.ex, d / m.dist), nz = lerp(m.sz, m.ez, d / m.dist);
      let ny;
      if (m.deep) {
        // Absorb the catch once, then draw the chest to the lip and push
        // through. A high arrival doesn't drop back down to a low hang.
        const caught = m.sy + clamp(m.vy * 0.032, -0.11, 0.13) - 0.045;
        const elbow = Math.min(m.ey, Math.max(caught + 0.07, m.py + 0.43));
        ny = s < 0.13 ? lerp(m.sy, caught, PA.easeOutCubic(s / 0.13)) :
          s < 0.54 ? lerp(caught, elbow, smoothstep(0.13, 0.54, s)) : lerp(elbow, m.ey, smoothstep(0.54, 1, s));
      } else {
        const t = s * (1 - s) * (1 - s);
        ny = lerp(m.sy, m.ey, smoothstep(0, 1, s)) + t * clamp(m.vy * m.dur, -0.65, Math.max(0, 2 * (m.ey - m.sy)));
      }
      if (m.brace && !m.deep && m.stand) {
        // Fold from the hips to put weight on the palm, then unfold once
        // the knee is through. Keep the eye moving up even on a late jump.
        const top = m.bank ? Math.min(m.left.y, m.right.y) + 0.82 : m.py + 0.85;
        const low = lerp(m.sy, top, PA.easeOutCubic(Math.min(1, s / 0.36)));
        ny = lerp(Math.min(ny, low), m.ey, smoothstep(0.31, 0.98, s));
      }
      if (!m.planted && s >= m.plant) {
        m.planted = true;
        this.emit('mantlePlant', { side: m.lead, kind: m.kind });
      }
      v.x = (nx - e.x) / dt; v.y = (ny - e.y) / dt; v.z = (nz - e.z) / dt;
      e.x = nx; e.y = ny; e.z = nz;
      p.x = nx; p.z = nz; p.y = ny - this.eyeOff;
      if (s >= 1) {
        this.mode = 'loco'; this.onGround = true; this.mt = null;
        this.crouched = !m.stand; this.height = m.stand ? T.standH : T.crouchH;
        this.eyeOff = this.eyeOffT = m.stand ? T.eyeStand : T.eyeCrouch; this.eyeV = 0;
        p.x = m.ex; p.z = m.ez; p.y = m.ey - this.eyeOff;
        v.y = 0;
        // (a body set down a hair inside a wall beside it, as after a run along that wall ends in a catch, is moved out
        // of it the least way that frees it: else every step after is blocked and it stands there for good)
        this.unstick();
        const exit = pushing ? m.speedOut * m.go : 0;
        v.x = (m.ex - m.sx) / m.dist * exit; v.z = (m.ez - m.sz) / m.dist * exit;
        const left = m.t - m.dur, res = this._res || (this._res = {});
        this.moveCollide(v.x * left, 0, v.z * left, true, res);
        if (res.hx) v.x = 0;
        if (res.hz) v.z = 0;
        this.momentum = exit > T.walkSpeed && inp.run ? Math.min(this.momentum, m.deep ? 0.68 : 0.9) : 0;
        this.vaultCool = 0.08; this.stride = 0; this.lead = -m.lead;
        this.jumping = false; this.airTime = 0; this.fallPeak = this.baseY = p.y;
        this.syncEye();
        this.emit('mantleEnd', { kind: m.kind });
      }
    }

    // ------------------------------------------------------------------ hang
    enterHang() {
      if (this.mode === 'hang') return;
      const e = this.eye;
      this.hangAt = this.time; this.hangSpeed = Math.hypot(this.vel.x, this.vel.z);
      this.heavePh = this.heave = this.moveUp = this.stallT = 0;
      this.mode = 'hang'; this.onGround = false; this.sliding = false; this.crouched = false; this.jumping = false;
      this.height = T.hangH; this.eyeOff = this.eyeOffT = T.hangEye; this.eyeV = 0;
      this.pos.x = e.x; this.pos.z = e.z; this.pos.y = e.y - T.hangEye;
      if (!this.fits(e.x, this.pos.y, e.z, T.hangH)) {
        for (let k = 1; k <= 4; k++) if (this.fits(e.x, this.pos.y + k * 0.05, e.z, T.hangH)) { this.pos.y += k * 0.05; this.stepS.x -= k * 0.05; this.stepKick -= k * 0.05; break; }
      }
      this.syncEye();
      this.hq.x = e.x; this.hq.y = e.y; this.hq.z = e.z;
      this.charging = false; this.charge = 0; this.wHold = 0; this.kickAvail = true; this.lastWall = null; this.wrCool = 0;
      this.feetTick = 0; this.wr = null;
    }

    exitHang() {
      const e = this.eye, p = this.pos;
      this.mode = 'loco'; this.charging = false; this.hangGrounded = false;
      if (this.fits(e.x, e.y - T.eyeStand, e.z, T.standH)) {
        this.height = T.standH; this.eyeOff = this.eyeOffT = T.eyeStand; this.eyeV = 0; this.crouched = false;
      } else {
        this.height = T.crouchH; this.eyeOff = this.eyeOffT = T.eyeCrouch; this.eyeV = 0; this.crouched = true;
      }
      p.y = e.y - this.eyeOff;
      // letting go just above a floor can leave the feet a hair inside it (fits() allows 5 mm), and a body
      // that starts inside a floor falls through it: stand on it instead
      const w = T.halfW - 0.005;
      if (this.world.blocked(p.x - w, p.y - 0.002, p.z - w, p.x + w, p.y + 0.006, p.z + w)) p.y += 0.008;
      this.airTime = 0.2; this.coyote = 0; this.fallPeak = p.y;
    }

    tickHang(dt, inp) {
      const hs = this.hands, q = this.hq, v = this.vel, p = this.pos, e = this.eye, res = this._res || (this._res = {});
      let ng = 0, nx = 0, nz = 0;
      for (const h of hs) if (h.state === 'grip') { ng++; nx += h.hold.nx; nz += h.hold.nz; }
      if (ng === 0) { this.exitHang(); this.tickLoco(dt, inp); return; }
      const nl = Math.hypot(nx, nz);
      if (nl > 0.1) { this.hn.x = nx / nl; this.hn.z = nz / nl; }
      nx = this.hn.x; nz = this.hn.z;
      const rx = nz, rz = -nx; // body-right while facing the wall

      // Only the lateral keys can start a transfer. Looking down a rail, or
      // pulling up while turning the camera, must never replace a hand.
      const crd = this.rt.x * rx + this.rt.z * rz;
      if (Math.abs(crd) > 0.25) this.latSign = crd > 0 ? 1 : -1;
      const lookAlong = this.fh.x * rx + this.fh.z * rz;
      const a = smoothstep(0.62, 0.93, Math.abs(lookAlong));
      // Allow a lean along the face to reach a distant hold, but stay
      // suspended from the same two points until A/D or a new grip.
      const mu = inp.mx ? inp.mx * this.latSign : inp.mz * a * lookAlong * 0.35, mv = inp.mz * (1 - a);

      // throw (dyno): hold to coil, release to launch
      if (this.jumpBuf > 0 && !this.charging) { this.charging = true; this.charge = 0; this.jumpBuf = 0; this.emit('coil'); }
      if (this.charging) {
        if (inp.jump) this.charge = Math.min(1, this.charge + dt / T.dynoCharge);
        else { this.launch(); this.tickLoco(dt, inp); return; }
      }

      // mantle when W is held on a ledge whose top can be stood on
      if (mv > 0.5 && !this.charging) this.wHold += dt; else this.wHold = 0;
      // (going over a top deep enough for the forearms, the body comes up onto its elbows first: the top found when the
      // pull began is the one it goes over onto from there, however high over the lip the body has come by then)
      if (this.wHold === 0 || mu !== 0) this.mWant = null;
      if (this.wHold > 0.07 && this.fh.x * nx + this.fh.z * nz < -0.35) {
        const m = this.findMantleFromHang() || this.mWant;
        if (m) { this.elbowWant = this.time; this.mWant = m; }
        if (m && this.overElbows(m)) { this.mWant = null; this.startMantle(m, false); return; }
      }

      const feetOK = this.feet === 'ledge' || this.feet === 'ground';
      const tired = this.stamina < 0.15 ? 0.6 : 1;
      q.x += rx * mu * T.climbLat * dt; q.z += rz * mu * T.climbLat * dt;
      // pulling up comes a heave at a time: a short gather (the body sinks a touch onto straight arms), then a hard
      // pull that carries it up. The heaves come slower and carry less the higher the body already is and the more
      // tired it gets, so going up is always slower and harder than going across.
      if (mv > 0) {
        const lk = this.lift || 0, dur = T.heaveDur * (1 + 0.5 * lk) / tired;
        this.heavePh += dt / dur;
        const u = this.heavePh % 1, push = u < T.heaveGather ? -0.25 * Math.sin(Math.PI * u / T.heaveGather) : 2.1 * Math.pow(Math.sin(Math.PI * (u - T.heaveGather) / (1 - T.heaveGather)), 2);
        q.y += mv * T.climbUp * tired * (1 - 0.35 * lk) * push * dt;
        this.heave = u < T.heaveGather ? 0 : Math.sin(Math.PI * (u - T.heaveGather) / (1 - T.heaveGather));
      } else {
        this.heavePh = 0; this.heave = 0;
        if (mv < 0) q.y += mv * T.climbDown * dt;
        else if (!feetOK && !this.elbows()) q.y -= T.sag * dt;
      }
      this.moveUp = mv > 0 ? 1 : 0;
      this.stallT = mv > 0 && v.y < 0.06 ? (this.stallT || 0) + dt : 0; // (pulling and getting nowhere)
      // how far up into a lift the body is pulled, from a bent-arm hang (0) to a full lock-off (1), over the hands
      // that hold (a lower hand pressing down works as hard as a higher one locked off)
      let lift = 0;
      for (const h of hs) if (h.state === 'grip') lift += clamp((e.y - h.hold.y - T.hangTopMax * 0.5) / (T.liftMax - T.hangTopMax * 0.5), 0, 1) / ng;
      this.lift = lift;

      this.updateElbows(dt, e, mv, mu);
      if (inp.mx && mu !== 0) this.autoShuffle(mu, rx, rz);

      // pulling up on one hand, the hand is not in front of the face as it passes it: the body goes over to the other
      // side of it, and it ends up by its own shoulder, the way a climber locks off beside a hold rather than under it.
      // (Only while pulling up, so letting go or taking hold never moves the view.)
      let push = 0;
      for (const h of hs) {
        if (h.state !== 'grip' || mv <= 0 || ng !== 1) continue;
        const o = h.hold, dy = o.y - q.y, k = smoothstep(-0.55, -0.35, dy) * (1 - smoothstep(0.2, 0.37, dy));
        const gap = h.side * ((o.x - q.x) * rx + (o.z - q.z) * rz); // (how far out to its own side of the head the hand is)
        if (k > 0 && gap < T.faceClear) push -= h.side * (T.faceClear - gap) * k;
      }
      if (push !== 0) { const d = clamp(push, -1.3 * dt, 1.3 * dt); q.x += rx * d; q.z += rz * d; }

      // feasible region: arm reach of every committed hand, pressed off the wall
      // (up to a lock-off on the highest hand, so long as a lower one is not pressed down further than an arm can press)
      let pl = -1e9, ymax = -1e9, ylo = 1e9, nc = 0;
      for (const h of hs) {
        if (h.state === 'free') continue;
        nc++;
        const o = h.hold;
        pl = Math.max(pl, o.x * nx + o.z * nz);
        ymax = Math.max(ymax, o.y + T.liftMax); ylo = Math.min(ylo, o.y + (h.elbow ? T.elbowHi : T.pressMax));
      }
      ymax = Math.min(ymax, ylo);
      const L = T.armLen, so = T.standoff * (this.elbows() ? 0.55 : 1); // (on its elbows the chest is up against the lip)
      for (let it = 0; it < 4; it++) {
        const dn = q.x * nx + q.z * nz - (pl + so);
        q.x -= nx * dn; q.z -= nz * dn;
        for (const h of hs) {
          if (h.state === 'free') continue;
          const o = h.hold;
          const cx = o.x - h.side * T.shoulderW * rx, cy = o.y + T.shoulderDrop, cz = o.z - h.side * T.shoulderW * rz;
          const dx = q.x - cx, dy = q.y - cy, dz = q.z - cz, d = Math.hypot(dx, dy, dz);
          if (d > L) { const k = L / d; q.x = cx + dx * k; q.y = cy + dy * k; q.z = cz + dz * k; }
        }
        if (q.y > ymax) q.y = ymax;
      }

      // critically damped pull toward the target
      const om = T.hangOmega, c2 = 2 * om * T.hangZeta;
      const coil = this.charging ? 0.2 * PA.easeOutCubic(this.charge) : 0;
      v.x += (om * om * (q.x - e.x) - c2 * v.x) * dt;
      v.y += (om * om * (q.y - coil - e.y) - c2 * v.y) * dt;
      v.z += (om * om * (q.z - e.z) - c2 * v.z) * dt;
      this.moveCollide(v.x * dt, v.y * dt, v.z * dt, false, res);
      if (res.hx) v.x = 0;
      if (res.hz) v.z = 0;
      if (res.hy !== 0) v.y = 0;
      this.hangGrounded = res.hy < 0;
      // no wind-up when geometry holds the body back
      const ex = p.x, ey = p.y + T.hangEye, ez = p.z;
      const dx = q.x - ex, dy = q.y - ey, dz = q.z - ez, d = Math.hypot(dx, dy, dz);
      if (d > 0.4) { const k = 0.4 / d; q.x = ex + dx * k; q.y = ey + dy * k; q.z = ez + dz * k; }

      if (--this.feetTick <= 0) { this.feetTick = 3; this.probeFeet(nx, nz, ex, ey, ez); }
    }

    autoShuffle(mu, rx, rz) {
      const hs = this.hands;
      if (hs[0].state !== 'grip' || hs[1].state !== 'grip') return;
      const dir = mu > 0 ? 1 : -1;
      const lead = dir > 0 ? hs[1] : hs[0], trail = dir > 0 ? hs[0] : hs[1];
      const q = this.hq;
      const sh = (h) => q.x * rx + q.z * rz + h.side * T.shoulderW; // shoulder lateral coordinate at the target
      const u = (o) => o.x * rx + o.z * rz;
      const move = (mover, other) => {
        const o = mover.hold;
        let step = 0.36;
        if (mover === trail) step = Math.min(0.36, Math.max(0.1, (u(other.hold) - u(o)) * dir - 0.25));
        const c = this.gripNear(mover, o.x + rx * dir * step, o.y, o.z + rz * dir * step, 0.3, other);
        if (c && (u(c) - u(o)) * dir > 0.05) { this.startReach(mover, c, 0.13); return true; }
        return false;
      };
      const leadDue = (u(lead.hold) - sh(lead)) * dir < 0.06;
      if (leadDue && move(lead, trail)) return;
      // at the end of a rail the leading hand has nowhere to go: gather the trailing hand up beside it
      const lag = (sh(trail) - u(trail.hold)) * dir;
      if (lag > 0.4 || (leadDue && lag > 0.2)) move(trail, lead);
    }

    probeFeet(nx, nz, ex, ey, ez) {
      const w = this.world;
      let feet = 'none', cls = 2;
      // (what the feet are on, for the body to put them there: the tops of the holds and ledges in reach)
      const fb = this.footBoxes; fb.length = 0;
      if (this.hangGrounded) feet = 'ground';
      else {
        // footholds: any top surface in the zone the feet can reach
        const a0 = -0.62, a1 = 0.16, lat = 0.36;
        const x0 = ex + Math.min(nx * a0, nx * a1) - Math.abs(nz) * lat, x1 = ex + Math.max(nx * a0, nx * a1) + Math.abs(nz) * lat;
        const z0 = ez + Math.min(nz * a0, nz * a1) - Math.abs(nx) * lat, z1 = ez + Math.max(nz * a0, nz * a1) + Math.abs(nx) * lat;
        const yLo = ey - 1.74, yHi = ey - 0.92;
        const bs = w.query(x0, yLo - 0.01, z0, x1, yHi, z1, this._fq || (this._fq = []));
        let bestC = -1, stand = false;
        const ladder = this.hands.every((h) => h.state === 'grip' && h.hold.L && h.hold.L.box.thin && h.hold.cls === 2 && !h.hold.two);
        for (const b of bs) {
          if (b.y1 < yLo || b.y1 > yHi) continue;
          const dep = b.thin ? (Math.abs(nx) > 0.5 ? b.x1 - b.x0 : b.z1 - b.z0) : 0, c = !b.thin ? 2 : dep < 0.036 ? 0 : dep < 0.092 ? 1 : 2;
          // (a hold is one only where a foot goes: not so high the knee is in the chest, nor lower than a leg reaches on its
          // toes; but with both hands on a ladder's rungs, the feet are on the rungs under them)
          if (b.thin && (b.y1 > ey - 1.0 || b.y1 < ey - 1.6)) { if (ladder) bestC = Math.max(bestC, c); continue; }
          fb.push(b);
          if (!b.thin && b.y1 < ey - 1.45) stand = true;
          if (c > bestC) bestC = c;
        }
        if (bestC >= 0) { feet = stand ? 'ground' : 'ledge'; cls = bestC; }
        else {
          const s0 = -T.standoff - 0.5, s1 = -T.standoff + 0.02;
          const sx0 = ex + Math.min(nx * s0, nx * s1) - Math.abs(nz) * 0.2, sx1 = ex + Math.max(nx * s0, nx * s1) + Math.abs(nz) * 0.2;
          const sz0 = ez + Math.min(nz * s0, nz * s1) - Math.abs(nx) * 0.2, sz1 = ez + Math.max(nz * s0, nz * s1) + Math.abs(nx) * 0.2;
          if (w.blocked(sx0, ey - 1.6, sz0, sx1, ey - 1.1, sz1)) feet = 'smear';
        }
      }
      if (feet !== this.feet) { this.feet = feet; this.emit('feet', { feet }); }
      this.feetCls = cls;
    }

    launch() {
      const ch = this.charge, n = this.hn, l = this.look, v = this.vel;
      this.charging = false;
      const away = l.x * n.x + l.z * n.z;
      let dx, dy, dz;
      if (away > 0.2) { dx = l.x; dy = l.y + 0.5; dz = l.z; }
      else {
        let px = l.x - n.x * away, py = l.y, pz = l.z - n.z * away;
        const pl = Math.hypot(px, py, pz);
        if (pl < 0.2) { px = 0; py = 1; pz = 0; } else { px /= pl; py /= pl; pz /= pl; }
        dx = px + n.x * 0.05; dy = py + 0.3; dz = pz + n.z * 0.05;
      }
      const dl = Math.hypot(dx, dy, dz);
      const sp = (T.dynoMin + (T.dynoMax - T.dynoMin) * ch) * (this.stamina < 0.12 ? 0.8 : 1);
      v.x = (dx / dl) * sp; v.y = (dy / dl) * sp; v.z = (dz / dl) * sp;
      for (const h of this.hands) {
        if (h.state !== 'free') {
          this.ignore.push({ x: h.hold.x, y: h.hold.y, z: h.hold.z, until: this.time + 0.45 });
          h.state = 'free'; h.hold = null; h.cool = 0.1;
        }
      }
      this.stamina = Math.max(0, this.stamina - (0.04 + 0.08 * ch));
      this.exert = this.time;
      this.exitHang();
      this.emit('dyno', { charge: ch });
    }

    // ----------------------------------------------------------------- hands
    releaseHand(h) {
      if (h.state === 'grip') this.emit('release', { hand: h.side });
      h.state = 'free'; h.hold = null;
    }

    // the point at a along edge L (a is a coordinate along its axis, like L.lo and L.hi)
    edgeX(L, a) { return L.alongZ ? L.e : a; }
    edgeZ(L, a) { return L.alongZ ? a : L.e; }
    makeHold(L, t) {
      return { L, t, x: this.edgeX(L, t), y: L.y, z: this.edgeZ(L, t), nx: L.nx, nz: L.nz, cls: L.cls, two: L.len < 0.09 };
    }

    // which way along edge L is hand h's own side (the right hand's is the body's right): +1 up the edge's axis, -1 down
    ownWay(h, L) { return h.side * (L.alongZ ? -L.nx : L.nz) > 0 ? 1 : -1; }

    feasibleWith(h, x, y, z, nx, nz, other) {
      // can the body sit somewhere that lets both arms reach?
      const o = other.hold;
      const rx = nz, rz = -nx;
      const c1x = x - h.side * T.shoulderW * rx, c1z = z - h.side * T.shoulderW * rz;
      const orx = o.nz, orz = -o.nx;
      const c2x = o.x - other.side * T.shoulderW * orx, c2z = o.z - other.side * T.shoulderW * orz;
      const R = Math.sqrt(T.armLen * T.armLen - T.standoff * T.standoff) - 0.03;
      if (Math.hypot(c1x - c2x, y - o.y, c1z - c2z) > 2 * R) return false;
      const hi = Math.max(y, o.y), lo = Math.min(y, o.y);
      if (hi + T.shoulderDrop - R > lo + T.hangTopMax) return false;
      return true;
    }

    // room under an edge, out from it, for the forearm and chest of a body hanging from it
    roomBelow(x, y, z, nx, nz) {
      const ax = x + nx * 0.08, az = z + nz * 0.08, bx = x + nx * 0.3, bz = z + nz * 0.3, lx = nx ? 0 : 0.15, lz = nx ? 0.15 : 0;
      return !this.world.blocked(Math.min(ax, bx) - lx, y - 0.35, Math.min(az, bz) - lz, Math.max(ax, bx) + lx, y - 0.08, Math.max(az, bz) + lz);
    }

    // a spot on the list of holds just thrown from, for a moment not to be taken again (the list is pruned each tick)
    ignored(x, y, z) {
      for (const g of this.ignore) if (g.until >= this.time && Math.hypot(x - g.x, y - g.y, z - g.z) < (g.r || 0.5)) return true;
      return false;
    }

    // whether hand h, its shoulder at S, may take edge L at (x, z): the body on the near side of it and not on top of
    // it, room for a chest in front of it if the body would have to turn to it (squareK: how square to the body the
    // edge faces), not the hold the hand already has when looking for a move (preview), and not one just thrown from
    gripSpotOK(h, L, x, z, S, squareK, preview) {
      const side = (S.x - x) * L.nx + (S.z - z) * L.nz;
      if (side < -0.3 || (side < 0.02 && S.y > L.y + 0.1)) return false;
      // (the body hangs square to what it holds: an edge it would have to turn to, the side of a nub, the wall of a
      // slot or round an arete, needs room for a chest in front of it, and the face the body is on beside a nub has none)
      if (squareK < 0.35 && !this.roomBelow(x, L.y, z, L.nx, L.nz)) return false;
      if (preview && h.hold && Math.hypot(x - h.hold.x, L.y - h.hold.y, z - h.hold.z) < 0.2) return false;
      return !this.ignored(x, L.y, z);
    }

    // best grip for a hand. aim: weight toward the crosshair. preview: evaluate as if the hand were free.
    // ask: the player is sending this hand (only then can it go across the other, and only as noCross says)
    findGrip(h, quiet, preview, nearest, ask) {
      if (this.exhausted) return null;
      if (this.crouched && this.onGround && this.mode === 'loco') return this.findLowering(h);
      const other = this.hands[h.side < 0 ? 1 : 0];
      const og = other.state !== 'free' && other.hold ? other : null;
      const e = this.eye, l = this.look, ao = this.aim.on ? this.aim : e;
      const S = this.shoulder(h, this._s || (this._s = {}));
      const air = this.mode === 'loco' || this.mode === 'wallrun';
      const grounded = this.onGround && this.mode !== 'hang';
      const maxAng = air && !this.onGround ? 3.2 : 0.6;
      const reach = grounded ? T.groundReach : T.freeReach + (air ? Math.min(0.12, Math.hypot(this.vel.x, this.vel.y, this.vel.z) * 0.012) : 0);
      const cx = og ? og.hold.x : S.x, cz = og ? og.hold.z : S.z;
      const Ls = this.world.ledgesNear(cx, cz, og ? 1.9 : 1.1, this._l, e.y - 2.25, e.y + 1.95);
      // What is meant is what is looked at. On the ground and on the wall an edge is measured from the spot on the rock
      // under the crosshair: how far it is from that spot if it lies behind that surface, and how far off the line of
      // sight it looks if it is on this side of it. So a nearer edge under the crosshair is never passed over for one
      // further back that happens to line up, and nothing far from where you look is taken. (In the air a hand takes
      // whatever is in reach, the nearest to the line of sight.)
      const byAngle = air && !this.onGround;
      let tQ = 1e9, qx = 0, qy = 0, qz = 0, tRef = 0;
      if (!byAngle) {
        const t = this.world.raycast(ao.x, ao.y, ao.z, l.x * 6, l.y * 6, l.z * 6);
        if (t <= 1) { tQ = t * 6; qx = ao.x + l.x * tQ; qy = ao.y + l.y * tQ; qz = ao.z + l.z * tQ; }
        tRef = Math.min(tQ, Math.hypot(ao.x - S.x, ao.y - S.y, ao.z - S.z) + 0.75);
      }
      const off = (x, y, z) => {
        const vx = x - ao.x, vy = y - ao.y, vz = z - ao.z, al = vx * l.x + vy * l.y + vz * l.z;
        if (al > tQ + 0.15) return Math.hypot(x - qx, y - qy, z - qz);
        if (al < 0.05) return 9;
        return Math.sqrt(Math.max(0, vx * vx + vy * vy + vz * vz - al * al)) * Math.max(1, tRef / Math.max(al, 0.25));
      };
      let best = null, bestScore = 1e9, bestAng = 9, want = null, wantAng = T.crossSnap;
      for (const L of Ls) {
        if (L.y > e.y + 1.9 || L.y < e.y - 2.2) continue;
        // closest point on the ledge to the look ray
        const m = L.len < 0.2 ? L.len / 2 : 0.05;
        const lo = L.lo + m, hi = L.hi - m;
        const dd = L.alongZ ? l.z : l.x; // ledge direction dotted with look
        const wx = ao.x - (L.alongZ ? L.e : lo), wy = ao.y - L.y, wz = ao.z - (L.alongZ ? lo : L.e);
        const b = dd, d = L.alongZ ? wz : wx, ee = l.x * wx + l.y * wy + l.z * wz;
        const den = 1 - b * b;
        let t = den > 1e-5 ? clamp((d - b * ee) / den, 0, hi - lo) : clamp(d, 0, hi - lo);
        // prefer the point straight ahead of the shoulder when the look ray is nearly parallel or misses
        let px = this.edgeX(L, lo + t), pz = this.edgeZ(L, lo + t);
        const rawX = px, rawZ = pz; // where the eye is pointing on this edge, before the hand's limits move it
        let tGo = null; // where along it the hand goes, if not there
        // clamp into reach (or two-hand feasibility)
        const sAlong = (L.alongZ ? S.z : S.x) - lo;
        if (og) {
          if (!this.feasibleWith(h, px, L.y, pz, L.nx, L.nz, og)) {
            // slide toward the other hand until feasible
            const oAlong = clamp((L.alongZ ? og.hold.z : og.hold.x) - lo, 0, hi - lo);
            let ok = false;
            for (let k = 1; k <= 6; k++) {
              const tt = lerp(t, oAlong, k / 6);
              const qx = this.edgeX(L, lo + tt), qz = this.edgeZ(L, lo + tt);
              if (this.feasibleWith(h, qx, L.y, qz, L.nx, L.nz, og)) { t = tt; px = qx; pz = qz; ok = true; break; }
            }
            if (!ok) continue;
          }
        } else {
          const perp2 = (L.alongZ ? (S.x - L.e) * (S.x - L.e) : (S.z - L.e) * (S.z - L.e)) + (S.y - L.y) * (S.y - L.y);
          if (perp2 > reach * reach) continue;
          const half = Math.sqrt(reach * reach - perp2);
          const t0 = Math.max(0, sAlong - half), t1 = Math.min(hi - lo, sAlong + half);
          if (t0 > t1) continue;
          t = clamp(t, t0, t1);
          px = this.edgeX(L, lo + t); pz = this.edgeZ(L, lo + t);
          // (with the other hand free, a hand goes to its own side of the spot looked at on a rail, leaving room beside
          // it for the other: the right hand no nearer the rail's low end than g, the left no nearer its high end; it is
          // still the spot looked at that is measured from the crosshair)
          const g = T.handGap, sg = this.ownWay(h, L);
          if (hi - lo >= g) tGo = clamp(clamp(t + (sg * g) / 2, sg > 0 ? g : 0, sg > 0 ? hi - lo : hi - lo - g), t0, t1);
        }
        if (grounded && L.y < e.y - 0.32) continue;
        const squareK = this.mode === 'hang' ? this.hn.x * L.nx + this.hn.z * L.nz : -(this.fh.x * L.nx + this.fh.z * L.nz);
        // keep hands apart
        let crossing = false, refused = false;
        if (og) {
          const o = og.hold;
          const sep = Math.hypot(px - o.x, L.y - o.y, pz - o.z);
          // (on a rail the hand goes a shoulder's width along from the other, not right beside it)
          if (sep < 0.16 && L.len < 0.3) continue;
          if (sep < T.handGap - 0.04 && L.len >= 0.3) { // (short of handGap, so a hand already handGap off stays put)
            const oa = (L.alongZ ? o.z : o.x) - lo;
            const t2 = clamp(oa + this.ownWay(h, L) * T.handGap, 0, hi - lo);
            if (Math.abs(t2 - oa) < 0.15) continue; // no room that side (the end of a rail): never across it instead
            t = t2; px = this.edgeX(L, lo + t); pz = this.edgeZ(L, lo + t);
          }
          // and never across each other: the left hand goes left of the right one (see noCross)
          const across = this.pastOther(h, px, pz, o, L.nx, L.nz);
          if (across > T.noCross) {
            if (!ask || nearest || across < T.crossAim) continue;
            const ok = h.crossOK;
            crossing = true;
            refused = !ok || Math.hypot(px - ok.x, L.y - ok.y, pz - ok.z) > 0.1; // (noted below, if looked right at)
          }
        }
        if (!this.gripSpotOK(h, L, px, pz, S, squareK, preview)) continue;
        // (the spot beside it must do as well as the spot looked at, or the hand goes to that one after all)
        if (tGo !== null && !this.gripSpotOK(h, L, this.edgeX(L, lo + tGo), this.edgeZ(L, lo + tGo), S, squareK, preview)) tGo = null;
        const moved = Math.abs(px - rawX) + Math.abs(pz - rawZ);
        let ang;
        if (byAngle) {
          const vx = px - ao.x, vy = L.y - ao.y, vz = pz - ao.z, vl = Math.hypot(vx, vy, vz) || 1e-6;
          ang = Math.acos(clamp((vx * l.x + vy * l.y + vz * l.z) / vl, -1, 1));
          if (moved > 0.01) {
            // looking at a part of the edge the hand cannot reach still means "that edge"
            const ux = rawX - ao.x, uz = rawZ - ao.z, ul = Math.hypot(ux, vy, uz) || 1e-6;
            ang = Math.min(ang, Math.acos(clamp((ux * l.x + vy * l.y + uz * l.z) / ul, -1, 1)) + 0.12 * moved);
          }
          if (ang > maxAng && !nearest) continue;
        } else {
          ang = off(px, L.y, pz);
          // (looking at a part of the edge the hand cannot reach still means that edge, but less so the further the
          // hand would have to go along it from where you look)
          if (moved > 0.01) ang = Math.min(ang, off(rawX, L.y, rawZ) + 0.5 * moved);
          if (ang > T.snap && !nearest) continue;
        }
        if (crossing && (byAngle || moved > 0.03 || ang >= T.crossSnap)) continue; // (only ever the very spot looked at)
        if (refused) {
          if (ang < wantAng) { wantAng = ang; want = this.makeHold(L, lo + t); want.t = this.time; }
          continue;
        }
        // (nearest: whatever the hand can get to soonest, wherever the eye is)
        const score = (nearest ? 0 : ang) + (nearest ? 1 : 0.12) * Math.hypot(px - S.x, L.y - S.y, pz - S.z) - L.cls * 0.01;
        if (score < bestScore) { bestScore = score; best = this.makeHold(L, lo + (tGo === null ? t : tGo)); bestAng = ang; }
      }
      // (looked right at, a hold across the other hand is what the press was for: it is refused, not swapped for another
      // further from the crosshair)
      if (want && (!best || bestAng > wantAng + 0.1) && this.time - h.pressT < 0.05) {
        // (where the press was aimed, not where the eye goes after; and once a press, the game says it heard it)
        if (!h.crossWant || h.crossWant.t < h.pressT) this.emit('crossAsk', { hand: h.side, x: want.x, y: want.y, z: want.z });
        h.crossWant = want;
        return null;
      }
      return best;
    }

    // crouched at the lip of the surface you stand on: reach down and take the edge, to lower yourself over it
    findLowering(h) {
      const p = this.pos, Ls = this.world.ledgesNear(p.x, p.z, 1.2, this._l, p.y - 0.2, p.y + 0.15);
      let best = null, bestScore = 1e9;
      for (const L of Ls) {
        if (L.cls < 2 || L.y < p.y - 0.15 || L.y > p.y + 0.1) continue;
        const dn = L.alongZ ? (p.x - L.e) * L.nx : (p.z - L.e) * L.nz; // negative: on top, behind the edge
        if (dn > 0.3 || dn < -0.85) continue;
        const lat = (L.alongZ ? p.z : p.x) + 0.2 * this.ownWay(h, L);
        if (lat < L.lo - 0.05 || lat > L.hi + 0.05) continue;
        const t = clamp(lat, L.lo + 0.05, L.hi - 0.05);
        const px = L.alongZ ? L.e : t, pz = L.alongZ ? t : L.e;
        const hx = (L.alongZ ? L.e : p.x) + L.nx * T.standoff, hz = (L.alongZ ? p.z : L.e) + L.nz * T.standoff;
        if (!this.fits(hx, L.y - 0.62, hz, T.hangH)) continue; // room to hang below
        const score = -(this.fh.x * L.nx + this.fh.z * L.nz) + Math.abs(dn) * 0.6;
        if (score < bestScore) { bestScore = score; best = this.makeHold(L, t); }
      }
      return best;
    }

    // nearest grip to a point (for automatic shuffling along a ledge)
    gripNear(h, x, y, z, r, other) {
      const Ls = this.world.ledgesNear(x, z, r + 0.5, this._l, y - 0.25, y + 0.25);
      let best = null, bd = r;
      for (const L of Ls) {
        if (Math.abs(L.y - y) > 0.22) continue;
        if (L.nx * this.hn.x + L.nz * this.hn.z < 0.5) continue;
        const m = L.len < 0.2 ? L.len / 2 : 0.05;
        const t = clamp(L.alongZ ? z : x, L.lo + m, L.hi - m);
        const px = L.alongZ ? L.e : t, pz = L.alongZ ? t : L.e;
        const d = Math.hypot(px - x, L.y - y, pz - z);
        if (d >= bd) continue;
        if (other && other.hold) {
          if (Math.hypot(px - other.hold.x, L.y - other.hold.y, pz - other.hold.z) < 0.16) continue;
          if (this.pastOther(h, px, pz, other.hold, L.nx, L.nz) > T.noCross) continue;
          if (!this.feasibleWith(h, px, L.y, pz, L.nx, L.nz, other)) continue;
        }
        bd = d; best = this.makeHold(L, t);
      }
      return best;
    }

    startReach(h, c, dur) {
      const S = this.shoulder(h, this._s || (this._s = {}));
      if (h.state === 'grip' && h.hold) { h.fx = h.hold.x; h.fy = h.hold.y; h.fz = h.hold.z; this.emit('release', { hand: h.side, quiet: true }); }
      else { h.fx = S.x + this.look.x * 0.3; h.fy = S.y + this.look.y * 0.3; h.fz = S.z + this.look.z * 0.3; }
      const dist = Math.hypot(c.x - h.fx, c.y - h.fy, c.z - h.fz);
      const air = this.mode !== 'hang' && !this.onGround;
      h.rdur = dur || (air ? clamp(dist / 7, 0.06, 0.16) : clamp(dist / 3, 0.16, 0.34));
      h.rt = 0; h.rd = Infinity; h.state = 'reach'; h.hold = c; h.crossOK = null;
      this.emit('reach', { hand: h.side });
    }

    updateHands(dt, inp) {
      const S = this._s || (this._s = {});
      for (let i = this.ignore.length - 1; i >= 0; i--) if (this.ignore[i].until < this.time) this.ignore.splice(i, 1);
      for (const h of this.hands) {
        if (h.cool > 0) h.cool -= dt;
        if (h.state !== 'free') h.pre = null;
        if (h.state === 'grip') {
          h.gripT += dt;
          // A hold the arm cannot be on (across the body and low, or behind it: hands.js says how far past the shoulder
          // and the elbow it would be, h.strain, where a body is drawn): the hand comes off it, and the arm drops. Only
          // with the other hand holding on
          h.strainT = h.strain > T.armStrain && this.mode === 'hang' && this.hands[h.side > 0 ? 0 : 1].state === 'grip' ? (h.strainT || 0) + dt : 0;
          if (h.strainT > 0.22) {
            const o = h.hold;
            this.ignore.push({ x: o.x, y: o.y, z: o.z, r: 0.15, until: this.time + 0.8 });
            this.releaseHand(h); h.armed = false; h.latched = false; h.cool = 0.25; h.strain = h.strainT = 0; h.missT = this.time;
            this.emit('slip', { hand: h.side, reach: true });
            continue;
          }
          this.shoulder(h, S);
          if (Math.hypot(S.x - h.hold.x, S.y - h.hold.y, S.z - h.hold.z) > T.armLen + 0.55) { this.releaseHand(h); h.cool = 0.25; this.emit('slip', { hand: h.side }); }
          continue;
        }
        if (h.state === 'reach') {
          h.rt += dt;
          if (h.rt >= h.rdur) {
            this.shoulder(h, S);
            const o = h.hold;
            const d = Math.hypot(S.x - o.x, S.y - o.y, S.z - o.z);
            if (d <= T.armLen + 0.3 && !this.exhausted) this.grip(h);
            else if (this.mode === 'hang' && !this.exhausted && h.rt < h.rdur + 0.4 && d < h.rd - 1e-4) h.rd = d; // the body is still coming up to it
            else {
              // the body could not get close enough: try something else before that again, rather than flail at it
              if (!this.exhausted) this.ignore.push({ x: o.x, y: o.y, z: o.z, r: 0.15, until: this.time + 0.6 });
              h.state = 'free'; h.hold = null; h.cool = 0.05;
            }
          }
          continue;
        }
        if (h.armed && h.cool <= 0 && !this.exhausted && this.mode !== 'mantle') {
          // on the ground a grab needs a fresh press, so a held button never snags passing ledges
          h.pre = null;
          if (this.onGround && this.mode === 'loco' && this.time - h.pressT > 0.35) continue;
          let c = this.findGrip(h, false, false, false, true);
          // hanging and looking out from the wall (as after lowering over an edge), there is no rock in view to aim at:
          // the hand takes the nearest hold instead
          if (!c && this.mode === 'hang' && this.fh.x * this.hn.x + this.fh.z * this.hn.z > 0.2) c = this.findGrip(h, false, false, true);
          if (c) this.startReach(h, c);
          // (refused a hold across the other hand: this press is spent, and the next one takes it)
          else if (h.crossWant && h.crossWant.t >= h.pressT) { if (this.gripMode === 'toggle') h.armed = false; else h.block = true; }
          else if (this.gripMode === 'toggle' && this.mode === 'hang' && this.time - h.pressT > T.feelTime) h.armed = false;
        } else if (((this.tickN + (h.side > 0 ? 2 : 0)) & 3) === 0) {
          // an idle hand: note what it would take, a few times a second, so it can be shown reaching for it
          h.pre = h.armed || h.cool > 0 || this.exhausted || this.stun > 0 ? null : this.findGrip(h);
        }
      }
    }

    grip(h) {
      const v = this.vel, sp = Math.hypot(v.x, v.y, v.z);
      if (this.mode !== 'hang' && sp > T.catchFail) {
        h.state = 'free'; h.hold = null; h.cool = 0.35;
        this.stamina = Math.max(0, this.stamina - 0.15);
        this.emit('slip', { hand: h.side, hard: true });
        return;
      }
      h.state = 'grip'; h.gripT = 0; h.seq++;
      const o = h.hold;
      if (this.mode !== 'hang') {
        const cost = this.onGround ? 0 : 0.0013 * sp * sp;
        this.stamina = Math.max(0.02, this.stamina - cost);
        if (cost > 0.02) this.exert = this.time;
        this.enterHang();
        this.hn.x = o.nx; this.hn.z = o.nz;
      }
      this.stats.grips++;
      this.emit('grab', { hand: h.side, cls: o.cls, two: o.two, x: o.x, y: o.y, z: o.z, nx: o.nx, nz: o.nz, speed: sp });
    }

    // --------------------------------------------------------------- stamina
    elbows() { let n = 0; for (const h of this.hands) if (h.state === 'grip' && h.elbow) n++; return n; }

    // A hold with a deep enough top behind it (a ledge, not an edge) takes a forearm: up high over it and held still,
    // the elbow comes down on the lip and the forearm lies along the top. It rests the arm almost entirely. Moving
    // off (down, or across) takes the elbow off again; pulling on up from it is a press.
    elbowRoom(o) {
      if (o.elbowRoom === undefined) {
        const w = this.world, nx = o.nx, nz = o.nz, R = T.elbowRoom;
        o.elbowRoom = o.cls === 2 && w.raycast(o.x - nx * 0.01, o.y + 0.05, o.z - nz * 0.01, -nx * R, 0, -nz * R) > 1 &&
          w.raycast(o.x - nx * R * 0.8, o.y + 0.04, o.z - nz * R * 0.8, 0, -0.08, 0) <= 1;
      }
      return o.elbowRoom;
    }
    updateElbows(dt, e, mv, mu) {
      for (const h of this.hands) {
        if (h.state !== 'grip') { h.elbow = 0; h.elbowT = 0; continue; }
        const o = h.hold, up = e.y - o.y;
        // (only stopped there, or pulling over the top: climbing on up past a shelf, the elbows stay off it)
        const over = this.time - (this.elbowWant || -9) < 0.2;
        const ready = up > T.elbowLo && up < T.elbowHi && mu === 0 && !this.charging && (mv <= 0 || over) && this.elbowRoom(o);
        if (h.elbow) { if (mv < 0 || mu !== 0 || (mv > 0 && this.wHold > 0.15 && !over) || up < T.elbowLo - 0.08 || up > T.elbowHi + 0.1) { h.elbow = 0; h.elbowT = 0; this.emit('elbowOff', { hand: h.side }); } }
        else if (ready) { h.elbowT += dt; if (h.elbowT > T.elbowWait) { h.elbow = 1; this.elbowAt = this.time; this.emit('elbow', { hand: h.side }); } }
        else h.elbowT = 0;
      }
    }

    // onto a top deep enough for the forearms, the body comes up onto its elbows first, and presses on over from there
    overElbows(m) {
      let deep = false;
      for (const h of this.hands) if (h.state === 'grip' && Math.abs(h.hold.y - m.py) < 0.06 && this.elbowRoom(h.hold)) deep = true;
      if (!deep || (this.elbows() > 0 && this.time - this.elbowAt > 0.16) || this.stallT > 0.6) return true;
      // (where the lip juts out over the head the body cannot rise up to its elbows first: it goes round the lip and over)
      const e = this.eye, need = m.py + T.elbowLo + 0.12 - e.y;
      if (need <= 0) return false;
      for (const dz of [-1, 1]) {
        const ox = e.x + this.hn.z * dz * 0.15, oz = e.z - this.hn.x * dz * 0.15;
        if (this.world.raycast(ox, e.y, oz, 0, need + 0.12, 0) <= 1) return true;
      }
      return this.world.raycast(e.x, e.y, e.z, 0, need + 0.12, 0) <= 1;
    }

    gripLoad() {
      // returns drain per second from the hands alone (before feet)
      let s = 0, n = 0;
      for (const h of this.hands) if (h.state === 'grip') { s += h.elbow ? T.elbow : h.hold.L && h.hold.L.box.thin && h.hold.L.box.kind === 'bar' ? T.bar : T.strain[h.hold.cls] * (h.hold.two ? T.twoFinger : 1); n++; }
      return n === 2 ? s / 2 : n === 1 ? s * T.oneHand : 0;
    }

    updateStamina(dt) {
      let d = 0;
      if (this.mode === 'hang') {
        const feet = this.feet;
        let ff = T.feetFactor[feet];
        if (feet === 'ledge') ff = T.feetCls[this.feetCls];
        d -= this.gripLoad() * ff;
        // pulling up costs more the higher it goes, and staying up there costs too; feet on something take much of it
        const legs = feet === 'none' ? 1 : feet === 'smear' ? 0.65 : feet === 'ground' ? 0.15 : 0.3, lift = this.lift || 0;
        if (this.moveUp) d -= (0.06 + 0.1 * lift + 0.08 * (this.heave || 0)) * legs;
        d -= T.liftCost * lift * lift * legs * (this.gripLoad() > 0 ? 1 : 0) * (this.elbows() ? 0.15 : 1);
        if (this.charging) d -= 0.05;
        if (feet === 'ground') d += T.regenGround;
        else if (feet === 'ledge') {
          let n = 0, minC = 2;
          for (const h of this.hands) if (h.state === 'grip') { n++; minC = Math.min(minC, h.hold.two ? 0 : h.hold.cls); }
          if (n === 2) d += minC >= 1 ? T.regenRest : T.regenRestTips;
        }
      } else if (this.mode === 'wallrun') d -= 0.03;
      else if (this.onGround && this.time - this.exert > 0.35) d += T.regenGround;
      this.drain = d;
      // how fast the body is tiring, 0 (resting, or a big hold with both hands) to 1 (on one hand on two-finger tips):
      // smoothed over a second or so, for the shake, the breath and the fingers to show
      this.tire = (this.tire || 0) + (smoothstep(0.03, 0.22, -d) - (this.tire || 0)) * (1 - Math.exp(-2.5 * dt));
      this.stamina = clamp(this.stamina + d * dt, 0, 1);
      if (this.stamina <= 0 && !this.exhausted) {
        this.exhausted = true;
        let any = false;
        for (const h of this.hands) if (h.state !== 'free') { any = true; h.state = 'free'; h.hold = null; h.cool = 0.3; }
        if (any) this.emit('exhaust');
      } else if (this.exhausted && this.stamina > 0.14) this.exhausted = false;
    }
  }

  PA.Player = Player;
  PA.CLS_NAME = CLS_NAME;
})(typeof globalThis !== 'undefined' ? globalThis : this);
