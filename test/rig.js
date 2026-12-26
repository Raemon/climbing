// Headless rig: the sim plus the climber's body and arms (no renderer), stepped a frame at a time as the game does,
// with the anatomy of each arm measured after every frame.
'use strict';
const path = require('path');
const warn = console.warn; console.warn = () => {}; // (three's note about its own packaging)
const THREE = (globalThis.THREE = require(path.join(__dirname, '..', 'vendor', 'three.min.js')));
console.warn = warn;
const { PA, DT, mkInput } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region', 'joints', 'hands', 'body', 'feel']) require(path.join(__dirname, '..', 'src', f + '.js'));

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const deg = (r) => (r * 180) / Math.PI;

class Rig {
  constructor(world, spawn, opts) {
    opts = opts || {};
    this.pl = new PA.Player(world);
    this.pl.gripMode = opts.gripMode || 'toggle';
    this.pl.reset(spawn);
    this.scene = new THREE.Scene();
    this.U = { uGlow: { value: 1 } };
    this.hands = new PA.Hands(this.scene, this.U);
    this.body = new PA.Body(this.scene, this.U);
    this.inp = mkInput();
    this.want = { mx: 0, mz: 0, run: false, jump: false, crouch: false, grab: [false, false], yaw: spawn.yaw || 0, pitch: 0 };
    this.eye = V(); this.fwd = V(0, 0, -1); this.aim = V();
    // the camera the arms keep an empty hand in sight of: at the eye, or standing back behind it (as aim, below)
    this.cam = new THREE.PerspectiveCamera(74, 16 / 9, 0.05, 100); this.cam.rotation.order = 'YXZ';
    this.time = 0; this.first = opts.first !== false; this.events = []; this.feel = new PA.Feel();
  }

  // one drawn frame: two ticks of the sim, then the body and the arms
  frame() {
    const pl = this.pl, inp = this.inp, want = this.want;
    for (let k = 0; k < 2; k++) {
      inp.mx = want.mx; inp.mz = want.mz; inp.run = !!want.run; inp.yaw = want.yaw; inp.pitch = want.pitch;
      inp.jumpPressed = want.jump && !inp.jump; inp.jump = want.jump;
      inp.crouchPressed = want.crouch && !inp.crouch; inp.crouch = want.crouch;
      for (let i = 0; i < 2; i++) { inp.grabPressed[i] = want.grab[i] && !inp.grab[i]; inp.grab[i] = want.grab[i]; }
      const a = pl.aim;
      a.on = !this.first;
      if (a.on) { a.x = this.aim.x; a.y = this.aim.y; a.z = this.aim.z; }
      pl.tick(DT, inp);
      for (const e of pl.events) { e.t = pl.time; this.events.push(e); }
      pl.events.length = 0;
    }
    const dt = 1 / 60;
    this.time += dt;
    const yaw = want.yaw, pitch = want.pitch, cp = Math.cos(pitch);
    // the body's effort moves the eye as the game has it (feel.js)
    const F = this.feel.update(dt, pl, this.body, this.time, 1);
    this.eye.set(pl.eye.x + F.x, pl.eye.y + pl.stepOff + F.y, pl.eye.z + F.z);
    this.fwd.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
    // seen from behind: the camera stands off behind the eye (no rock to push it in, here)
    // (the camera behind carries only a fifth of the eye's feel, as in game.js)
    if (this.first) this.aim.copy(this.eye); else this.aim.set(this.eye.x - F.x * 0.8, this.eye.y - F.y * 0.8, this.eye.z - F.z * 0.8).addScaledVector(this.fwd, -2).add(V(Math.cos(yaw) * 0.36, 0.3, -Math.sin(yaw) * 0.36));
    if (this.cam) { this.cam.position.copy(this.aim); this.cam.rotation.set(pitch, yaw, 0); this.cam.updateMatrixWorld(); }
    const c = { player: pl, eye: this.eye, yaw, pitch, bodyYaw: pl.bodyYaw, alpha: 1, time: this.time, fwd: this.fwd, visible: true, first: this.first, hideHead: false, aim: this.aim, body: this.body, feel: this.feel, cam: this.cam };
    this.body.update(dt, c);
    this.hands.update(dt, c);
    return this.measure();
  }

  // run for a while. ctrl(t, want, pl) may return 'stop'; each(m, t) sees every frame's measurements
  run(seconds, ctrl, each) {
    const n = Math.round(seconds * 60);
    for (let i = 0; i < n; i++) {
      if (ctrl && ctrl(i / 60, this.want, this.pl) === 'stop') break;
      const m = this.frame();
      if (each) each(m, i / 60);
    }
  }

  lookAt(x, y, z) {
    const o = this.first ? this.pl.eye : this.aim, dx = x - o.x, dy = y - o.y, dz = z - o.z;
    this.want.yaw = Math.atan2(-dx, -dz); this.want.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }

  // what each leg is doing. th, sh: bone lengths; fold: hip to ankle; ankle: degrees the toes point away from the
  // shin's square (+) or are drawn up toward it (-); toe: the front of the sole, and near: whether it is within a
  // finger of the rock; deep: how far the knee, ankle, heel or toe is inside the rock; off: how far the front of the
  // sole of a foot that is on a place is from that place; at: what it is on
  legs() {
    const B = this.body, w = this.pl.world, out = [], bs = [];
    for (const g of B.legs) {
      const H = g.hip, K = g.knee, A = g.foot.position, Q = g.foot.quaternion;
      const T = V(0, 0, -1).applyQuaternion(Q), S = A.clone().sub(K).normalize();
      const pt = (x, y, z) => V(x, y, z).applyQuaternion(Q).add(A);
      w.query(A.x - 1, A.y - 1, A.z - 1, A.x + 1, A.y + 1.2, A.z + 1, bs);
      const solid = bs.filter((b) => !b.thin);
      const parts = { knee: PA.depthIn(bs, K.x, K.y, K.z, 0.05), ankle: PA.depthIn(solid, A.x, A.y, A.z, 0.045) };
      for (const [k, p] of [['toe', pt(0, -0.03, -0.15)], ['heel', pt(0, -0.03, 0.05)], ['shin', K.clone().lerp(A, 0.5)], ['thigh', K.clone().lerp(H, 0.5)]]) parts[k] = PA.depthIn(solid, p.x, p.y, p.z, 0.02);
      let deep = 0;
      for (const k in parts) { parts[k] = +parts[k].toFixed(3); deep = Math.max(deep, parts[k]); }
      const a = g.at, on = !!a && g.step <= 0;
      let off = 0;
      if (on && a.kind === 'ground') off = Math.hypot(A.x - a.x, A.y - a.y - PA.BODY.ankle - a.lift, A.z - a.z);
      else if (on) {
        // (the front of the sole; or, with the toes pointed down the face, anywhere up the front of the toe)
        const P = V(a.x - a.nx * (a.kind === 'edge' ? a.in : -0.004), a.y + (a.kind === 'edge' ? 0.004 : 0), a.z - a.nz * (a.kind === 'edge' ? a.in : -0.004));
        off = 9;
        for (let k = 0; k <= 4; k++) off = Math.min(off, pt(0, -0.08 + 0.075 * (k / 4), -0.15 - 0.012 * (k / 4)).distanceTo(P));
      }
      const toe = pt(0, -0.03, -0.15);
      out.push({ s: g.s, toe, near: PA.depthIn(solid, toe.x, toe.y, toe.z, 0.02) > 0, th: K.distanceTo(H), sh: A.distanceTo(K), fold: A.distanceTo(H), ankle: deg(Math.asin(Math.max(-1, Math.min(1, T.dot(S))))), deep, parts, off, at: a ? a.kind : null, on, stepping: g.step > 0, y: A.y });
    }
    return out;
  }

  // what each arm is doing, as a body would feel it. Angles in degrees.
  measure() {
    const out = [], pl = this.pl, w = pl.world;
    for (let i = 0; i < 2; i++) {
      const H = this.hands.hands[i], h = pl.hands[i], s = H.side;
      const S = H.upper.position, E = H.fore.position, W = H.hand.position, Q = H.hand.quaternion;
      const up = E.distanceTo(S), fo = W.distanceTo(E);
      const f = W.clone().sub(E).normalize(), u = E.clone().sub(S).normalize();
      const qi = Q.clone().invert(), fl = f.clone().applyQuaternion(qi);
      const ext = deg(Math.atan2(-fl.y, -fl.z)), uln = deg(Math.asin(Math.max(-1, Math.min(1, -s * fl.x))));
      const d = V(0, 0, -1).applyQuaternion(Q), bend = deg(Math.acos(Math.max(-1, Math.min(1, d.dot(f)))));
      // the turn of the forearm: the thumb side against the side the elbow folds to
      const elbow = deg(Math.acos(Math.max(-1, Math.min(1, -u.dot(f))))); // 180: straight
      let sup = 0;
      const c = S.clone().sub(E); c.addScaledVector(f, -c.dot(f));
      if (c.length() > 0.02) {
        c.normalize();
        const th = V(-s, 0, 0).applyQuaternion(Q).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(d, f));
        th.addScaledVector(f, -th.dot(f)).normalize();
        sup = deg(s * Math.atan2(c.clone().cross(th).dot(f), c.dot(th)));
      }
      // how far the shoulder has been drawn from where the chest puts it
      const sh = this.body.sh[i], girdle = S.distanceTo(sh);
      // a hand that holds: the gripping joint against the edge
      let off = 0;
      if (h.state === 'grip' && h.hold) {
        const o = h.hold, ref = o.cls === 2 ? 0 : o.cls === 1 ? 1 : 2, L = [0.044, 0.028, 0.022];
        let y = 0, z = -0.092, a = 0;
        for (let k = 0; k < ref; k++) { a += H.pose[4 + k]; y += -Math.sin(a) * L[k]; z += -Math.cos(a) * L[k]; }
        const p = V(0, y, z).applyQuaternion(Q).add(W);
        const tx = o.nz, tz = -o.nx, dx = p.x - o.x, dz = p.z - o.z, al = dx * tx + dz * tz;
        off = Math.hypot(dx - tx * al, p.y - o.y, dz - tz * al); // (along the edge does not count)
        // or it has rolled over the edge onto the top behind it: some part of the palm, from the heel to the knuckles,
        // bears on the edge or on the top
        for (const z of [-0.03, -0.05, -0.07, -0.092]) {
          const q = V(0, -0.008, z).applyQuaternion(Q).add(W), back = -((q.x - o.x) * o.nx + (q.z - o.z) * o.nz), up = q.y - o.y - 0.008;
          // (on the elbows the forearm lies along the top, so the palm is up to a forearm's length back from the lip)
          off = Math.min(off, back >= 0 ? Math.max(Math.abs(up), back - (h.elbow ? 0.36 : 0.1)) : Math.hypot(back, up));
        }
      }
      // rock: how deep the knuckles, the palm and the wrist are in it
      let deep = 0;
      for (const p of [[0, 0, -0.09], [0, 0, -0.045], [0, 0, 0]]) {
        const v = V(p[0], p[1], p[2]).applyQuaternion(Q).add(W);
        for (const b of w.query(v.x - 1e-3, v.y - 1e-3, v.z - 1e-3, v.x + 1e-3, v.y + 1e-3, v.z + 1e-3, [])) deep = Math.max(deep, Math.min(v.x - b.x0, b.x1 - v.x, v.y - b.y0, b.y1 - v.y, v.z - b.z0, b.z1 - v.z));
      }
      out.push({ side: s, state: h.state, mode: pl.mode, up, fo, ext, uln, bend, sup, elbow, girdle, off, deep, reach: W.distanceTo(S), W: W.clone(), S: S.clone(), E: E.clone() });
    }
    return out;
  }
}

// a wall facing +z at z = 0 with holds on it: [{x, y, w, d}], and a floor
function wallWorld(holds, opts) {
  opts = opts || {};
  const w = new PA.World();
  w.add(-20, -1, 0, 20, 0, 20);
  w.add(-20, 0, -6, 20, opts.top || 12, 0, { kind: 'wall' });
  for (const o of holds) w.add(o.x - o.w / 2, o.y - 0.08, 0, o.x + o.w / 2, o.y, o.d || 0.12, { thin: true, kind: 'hold' });
  w.killY = -30; w.buildLedges();
  return w;
}

module.exports = { Rig, wallWorld, PA, THREE, DT, deg };
