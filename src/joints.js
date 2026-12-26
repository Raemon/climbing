// joints.js — what the climber's hips, knees, shoulders and elbows will do, and nothing else will be drawn. Every pose,
// however it is come by, goes through legFit and armFit last: a limb asked to go where a body's does not is brought to
// the nearest place it does go, and how far that was from what was asked is given back, so that whoever asked can give
// the reach up (a foot comes off its place and hangs, a hand lets the hold go) rather than have it drawn broken.
//
// A limb is worked out in the frame of what it hangs from (the pelvis, the chest), its own side out along +x, up +y,
// back +z. The upper bone has a direction, held inside a region; about it the lower bone turns only so far (the hip's
// and the shoulder's rotation); and the hinge folds one way, only so far.
(function (root) {
  'use strict';
  const PA = root.PA || (root.PA = {});
  const D2R = Math.PI / 180;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  // degrees. A thigh: forward (flex) and behind (back), out and across; the shin's turn about it, in and out (out, as a
  // climber's frogged leg, the further the more the thigh is raised); the knee's fold.
  const LEG = { flex: 128, back: 24, out: 42, outUp: 72, across: 24, turnIn: 38, turnOut: 52, turnOutUp: 74, fold: 142 };
  // An upper arm: behind the back it goes back so far when it hangs, less raised level, less again overhead; across the
  // chest so far; the forearm's turn about it to either side of its middle; the elbow's fold.
  const ARM = { back: [0.8, 0.36, 0.24], across: [0.34, 0.68, 0.42], turn: 98, fold: 146 };

  const q = { x: 0, y: 0, z: 0, w: 1 }; // the parent's turn, undone
  // v (world) into the parent's frame, mirrored for the left
  function into(o, vx, vy, vz, s) {
    const x = -q.x, y = -q.y, z = -q.z, w = q.w;
    const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
    o[0] = (vx + w * tx + (y * tz - z * ty)) * s; o[1] = vy + w * ty + (z * tx - x * tz); o[2] = vz + w * tz + (x * ty - y * tx);
  }
  // and back out to the world, onto `at`
  function outOf(P, at, v, l, s) {
    const x = q.x, y = q.y, z = q.z, w = q.w, vx = v[0] * s, vy = v[1], vz = v[2];
    const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
    P.set(at.x + l * (vx + w * tx + (y * tz - z * ty)), at.y + l * (vy + w * ty + (z * tx - x * tz)), at.z + l * (vz + w * tz + (x * ty - y * tx)));
  }
  const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (o, a, b) => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; o[0] = x; o[1] = y; o[2] = z; return o; };
  const t = [0, 0, 0], u = [0, 0, 0], b0 = [0, 0, 0], e = [0, 0, 0], b = [0, 0, 0];
  const out = { off: 0, over: 0, flex: 0, side: 0, turn: 0, fold: 0 };

  // the lower bone laid from the upper one's direction t, the turn (from b0 toward e) and the fold
  function lay(turn, fold) {
    const c = Math.cos(turn), s = Math.sin(turn), cf = Math.cos(fold), sf = Math.sin(fold);
    for (let i = 0; i < 3; i++) u[i] = t[i] * cf + (b0[i] * c + e[i] * s) * sf;
  }
  // turn and fold of the lower bone u as it is
  function read() {
    const c = clamp(dot(t, u), -1, 1), x = dot(u, b0), y = dot(u, e);
    out.fold = Math.acos(c); out.turn = Math.hypot(x, y) < 1e-4 ? 0 : Math.atan2(y, x);
  }
  // (a limb almost straight has no turn worth the name)
  const straight = (fold) => clamp((fold - 0.05) / 0.25, 0, 1);

  // The leg from hip H by knee K to ankle A, on the pelvis turned by Q (a quaternion), s: +1 right, -1 left. K and A
  // are moved to what a leg does. Returns out: off (how far the ankle was moved, metres), over (how far past its limits
  // it had been asked, radians), and the angles it has.
  function legFit(H, K, A, Q, s, thigh, shin, keep) {
    q.x = Q.x; q.y = Q.y; q.z = Q.z; q.w = Q.w;
    into(t, K.x - H.x, K.y - H.y, K.z - H.z, s); into(u, A.x - K.x, A.y - K.y, A.z - K.z, s); norm(t); norm(u);
    let over = 0;
    let side = Math.asin(clamp(t[0], -1, 1)), flex = Math.atan2(-t[2], -t[1]);
    if (flex < -Math.PI * 0.6) flex += 2 * Math.PI; // (up behind the head is a thigh raised too far, not one drawn back)
    const cs = Math.cos(side), f1 = clamp(flex, -LEG.back * D2R, LEG.flex * D2R), up = clamp(f1 / (70 * D2R), 0, 1);
    const s1 = clamp(side, -LEG.across * D2R, (LEG.out + (LEG.outUp - LEG.out) * up) * D2R);
    over += Math.abs(f1 - flex) * cs + Math.abs(s1 - side);
    const cf = Math.cos(f1), sf = Math.sin(f1), c1 = Math.cos(s1);
    // (the lower bone goes with the upper as that is brought in)
    const moved = f1 !== flex || s1 !== side;
    b0[0] = 0;
    if (moved) { const c0 = Math.cos(flex), s0 = Math.sin(flex); b0[1] = -s0; b0[2] = c0; cross(e, t, b0); read(); }
    t[0] = Math.sin(s1); t[1] = -c1 * cf; t[2] = -c1 * sf;
    b0[1] = -sf; b0[2] = cf; cross(e, t, b0); norm(e);
    if (!moved) read();
    // e points in toward the other leg for a thigh that hangs: a shin turned toward it is the hip turned out
    const inward = e[0] < 0 ? 1 : -1, tw = out.turn * inward, k = straight(out.fold);
    const most = (LEG.turnOut + (LEG.turnOutUp - LEG.turnOut) * Math.max(up, clamp(s1 / (50 * D2R), 0, 1))) * D2R;
    const tw1 = clamp(tw, -LEG.turnIn * D2R, most), fo = clamp(out.fold, 0, LEG.fold * D2R);
    over += Math.abs(tw1 - tw) * k + Math.abs(fo - out.fold);
    out.flex = f1; out.side = s1; out.over = over;
    if (over < 1e-4) { out.off = 0; return out; }
    out.turn = tw1 * inward; out.fold = fo; lay(out.turn, fo);
    if (keep) return out;
    const ax = A.x, ay = A.y, az = A.z;
    outOf(K, H, t, thigh, s); outOf(A, K, u, shin, s);
    out.off = Math.hypot(A.x - ax, A.y - ay, A.z - az);
    return out;
  }

  // The arm from shoulder S by elbow E to wrist W on the chest turned by Q, as legFit. The upper arm's middle, and the
  // way the forearm folds from it, is an arm held a little out before the chest with the hand up and in.
  const A0 = norm([0.42, -0.42, -0.8]), F0 = norm([-0.55, 0.62, -0.62]);
  { const d = dot(F0, A0); for (let i = 0; i < 3; i++) F0[i] -= d * A0[i]; norm(F0); }
  function armBack(y) { const L = ARM.back; return y < -0.55 ? L[0] : y < 0 ? L[0] + (L[1] - L[0]) * ((y + 0.55) / 0.55) : L[1] + (L[2] - L[1]) * y; }
  function armAcross(y) { const L = ARM.across; return y < 0 ? L[1] + (L[0] - L[1]) * Math.min(1, -y) : L[1] + (L[2] - L[1]) * y; }
  function armFrame() {
    // F0 carried by the least turn that takes A0 to t
    const c = dot(A0, t), k = 1 / Math.max(1 + c, 0.05);
    cross(e, A0, t);
    const d = dot(e, F0), x = e[1] * F0[2] - e[2] * F0[1], y = e[2] * F0[0] - e[0] * F0[2], z = e[0] * F0[1] - e[1] * F0[0];
    b0[0] = F0[0] * c + x + e[0] * d * k; b0[1] = F0[1] * c + y + e[1] * d * k; b0[2] = F0[2] * c + z + e[2] * d * k;
    norm(b0); cross(e, t, b0); norm(e);
  }
  function armFit(S, E, W, Q, s, upper, fore, keep) {
    q.x = Q.x; q.y = Q.y; q.z = Q.z; q.w = Q.w;
    into(t, E.x - S.x, E.y - S.y, E.z - S.z, s); into(u, W.x - E.x, W.y - E.y, W.z - E.z, s); norm(t); norm(u);
    let over = 0;
    armFrame(); read();
    b[0] = t[0]; b[1] = t[1]; b[2] = t[2];
    for (let i = 0; i < 3; i++) {
      const zm = armBack(t[1]), xm = -armAcross(t[1]) * (t[2] > 0 ? Math.max(0.3, 1 - 2.5 * t[2]) : 1);
      if (t[2] <= zm && t[0] >= xm) break;
      if (t[2] > zm) t[2] = zm;
      if (t[0] < xm) t[0] = xm;
      norm(t);
    }
    const d = Math.acos(clamp(dot(t, b), -1, 1));
    if (d > 1e-5) { over += d; armFrame(); }
    const lim = ARM.turn * D2R, tu = clamp(out.turn, -lim, lim), fo = clamp(out.fold, 0, ARM.fold * D2R);
    over += Math.abs(tu - out.turn) * straight(out.fold) + Math.abs(fo - out.fold);
    out.over = over; out.off = 0;
    if (over < 1e-4) return out;
    out.turn = tu; out.fold = fo;
    if (keep) return out;
    lay(tu, fo);
    const wx = W.x, wy = W.y, wz = W.z;
    outOf(E, S, t, upper, s); outOf(W, E, u, fore, s);
    out.off = Math.hypot(W.x - wx, W.y - wy, W.z - wz);
    return out;
  }
  PA.Joints = { LEG, ARM, legFit, armFit };
})(typeof globalThis !== 'undefined' ? globalThis : this);
