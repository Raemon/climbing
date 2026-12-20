// A climber made as an asset (tools/assets/: a MakeHuman body dressed and rigged in Blender, exported as glTF),
// driven by the game's own rig. The rig (body.js, hands.js) stays the truth of where every joint is; each frame the
// model's skeleton is turned to lie along it: each bone's direction from the rig's joints, its twist from a reference
// both sides can name (where a knee points, where an elbow points, a palm's normal, the character's front), and the
// trunk, neck and head from the rig's own frames. No pose is stored in the asset.
(function (root) {
  'use strict';
  const PA = root.PA;
  let T;
  const SIDES = [
    ['l', 0],
    ['r', 1],
  ]; // the model's side letter, the rig's index (index 0 is s < 0, the character's left)

  class ClimberModel {
    constructor(gltf) {
      T = root.THREE;
      this.group = new T.Group();
      // the asset faces +Z; the rig faces -Z
      this.holder = new T.Group();
      this.holder.rotation.y = Math.PI;
      this.holder.add(gltf.scene);
      this.group.add(this.holder);
      this.bones = {};
      gltf.scene.traverse((o) => {
        if (o.isBone) this.bones[o.name] = o;
        if (o.isMesh) {
          o.castShadow = o.receiveShadow = true;
          o.frustumCulled = false;
        }
      });
      this.group.updateMatrixWorld(true);
      // the bind: each bone's world rotation and place, facing -Z at the origin
      this.bind = {};
      for (const n in this.bones) {
        const b = this.bones[n];
        this.bind[n] = { q: b.getWorldQuaternion(new T.Quaternion()), p: b.getWorldPosition(new T.Vector3()) };
      }
      const P = (n) => this.bind[n].p;
      // where the pelvis bone stands over the hips' midpoint, in the pelvis's frame
      this.pelvisLift = P('pelvis').clone().sub(P('thigh_l').clone().add(P('thigh_r')).multiplyScalar(0.5));
      this.front = new T.Vector3(0, 0, -1);
      this.order = [];
      const visit = (b) => {
        if (b.isBone) this.order.push(b.name);
        for (const c of b.children) visit(c);
      };
      visit(this.bones.Root || this.bones.pelvis);
      this.v = [0, 1, 2, 3, 4, 5].map(() => new T.Vector3());
      this.m = [new T.Matrix4(), new T.Matrix4()];
      this.q = [new T.Quaternion(), new T.Quaternion(), new T.Quaternion()];
      this.want = {};
      for (const n of this.order) this.want[n] = new T.Quaternion();
      // the rest of each bone's bind basis, (direction, reference) as the drive will name them
      this.basisBind = {};
    }
    // a rotation taking (dir, ref) at bind to (dir, ref) now, applied to the bone's bind rotation
    aim(name, dirNow, refNow, dirBind, refBind) {
      const want = this.want[name];
      if (!want) return;
      const A = this.m[0],
        B = this.m[1];
      basis(A, dirNow, refNow, this.v[4], this.v[5]);
      basis(B, dirBind, refBind, this.v[4], this.v[5]);
      B.transpose(); // (orthonormal)
      A.multiply(B);
      want.setFromRotationMatrix(A).multiply(this.bind[name].q);
    }
    // a bone turned with a frame of the rig whose identity is the bind (upright, facing -Z)
    turnWith(name, q) {
      if (this.want[name]) this.want[name].copy(q).multiply(this.bind[name].q);
    }
    // as its parent turned from the bind (nothing of its own)
    follow(name) {
      const b = this.bones[name],
        p = b && b.parent && this.want[b.parent.name];
      if (!b || !p) return;
      this.want[name].copy(p).multiply(this.q[0].copy(this.bind[b.parent.name].q).invert()).multiply(this.bind[name].q);
    }
    drive(B, H) {
      const W = (o, out) => o.getWorldPosition(out),
        bp = (n) => this.bind[n].p,
        v = (x, y, z) => new T.Vector3(x, y, z);
      B.root.updateMatrixWorld(true);
      H.root.updateMatrixWorld(true);
      // the trunk, neck and head with the rig's own frames; the spine between pelvis and chest
      const qp = B.pelvis.getWorldQuaternion(new T.Quaternion()),
        qc = B.chest.getWorldQuaternion(new T.Quaternion()),
        qh = B.head.getWorldQuaternion(new T.Quaternion());
      this.turnWith('Root', new T.Quaternion());
      this.turnWith('pelvis', qp);
      this.turnWith('spine_01', qp.clone().slerp(qc, 0.35));
      this.turnWith('spine_02', qp.clone().slerp(qc, 0.7));
      this.turnWith('spine_03', qc);
      this.turnWith('neck_01', qc.clone().slerp(qh, 0.5));
      this.turnWith('head', qh);
      const fwdP = this.front.clone().applyQuaternion(qp);
      for (const [s, i] of SIDES) {
        // legs: along hip-knee-ankle, the knee's way as the reference (the pelvis's front when the leg is straight)
        const g = B.legs[i],
          hip = g.hip,
          knee = g.knee,
          ankle = g.pos;
        const kneeWay = knee.clone().sub(hip.clone().add(ankle).multiplyScalar(0.5));
        const kw = kneeWay.lengthSq() > 4e-4 ? kneeWay.normalize().lerp(fwdP, 0.25).normalize() : fwdP.clone();
        this.aim('thigh_' + s, knee.clone().sub(hip).normalize(), kw, bp('calf_' + s).clone().sub(bp('thigh_' + s)).normalize(), this.front);
        this.aim('calf_' + s, ankle.clone().sub(knee).normalize(), kw, bp('foot_' + s).clone().sub(bp('calf_' + s)).normalize(), this.front);
        // the foot along the boot, up from its sole
        g.foot.updateMatrixWorld(true);
        const toe = g.foot.localToWorld(v(0, -0.06, -PA.Body.toeReach)).sub(ankle).normalize();
        const up = v(0, 1, 0).transformDirection(g.foot.matrixWorld);
        this.aim('foot_' + s, toe, up, bp('ball_' + s).clone().sub(bp('foot_' + s)).normalize(), v(0, 1, 0));
        this.follow('ball_' + s);
        // arms: shoulder-elbow-wrist, the elbow's way as the reference (behind, when straight)
        const h = H.hands[i],
          S = W(h.upper, v()),
          E = W(h.fore, v()),
          Wr = W(h.hand, v());
        this.follow('clavicle_' + s);
        const elbowWay = E.clone().sub(S.clone().add(Wr).multiplyScalar(0.5));
        const back = this.front.clone().negate().applyQuaternion(qc);
        const ew = elbowWay.lengthSq() > 4e-4 ? elbowWay.normalize().lerp(back, 0.2).normalize() : back;
        this.aim('upperarm_' + s, E.clone().sub(S).normalize(), ew, bp('lowerarm_' + s).clone().sub(bp('upperarm_' + s)).normalize(), this.front.clone().negate());
        // the hand: from the wrist to the middle knuckle, the palm's normal as the reference (both sides name it alike)
        const base = (f) => W(h.fingers[f][0], v());
        const dirH = base(1).sub(Wr).normalize(),
          across = base(0).sub(base(3)),
          palm = across.clone().cross(dirH).normalize();
        const bDir = bp('middle_01_' + s).clone().sub(bp('hand_' + s)).normalize(),
          bPalm = bp('index_01_' + s).clone().sub(bp('pinky_01_' + s)).cross(bDir).normalize();
        // the forearm turns with the palm (pronation), round its own line
        this.aim('lowerarm_' + s, Wr.clone().sub(E).normalize(), palm, bp('hand_' + s).clone().sub(bp('lowerarm_' + s)).normalize(), bPalm);
        this.aim('hand_' + s, dirH, palm, bDir, bPalm);
        // fingers, joint by joint, with the palm's normal as each one's reference
        const names = ['index', 'middle', 'ring', 'pinky'];
        for (let f = 0; f < 4; f++) {
          const j = h.fingers[f];
          for (let k = 0; k < 3; k++) {
            const a = W(j[k], v()),
              b = k < 2 ? W(j[k + 1], v()) : j[2].localToWorld(v(0, 0, -0.02));
            const n0 = `${names[f]}_0${k + 1}_${s}`,
              n1 = k < 2 ? `${names[f]}_0${k + 2}_${s}` : null;
            const bd = n1 ? bp(n1).clone().sub(bp(n0)) : bp(n0).clone().sub(bp(`${names[f]}_0${k}_${s}`));
            this.aim(n0, b.sub(a).normalize(), palm, bd.normalize(), bPalm);
          }
        }
        const t = h.thumb;
        for (let k = 0; k < 3; k++) {
          const a = W(t[k], v()),
            b = k < 2 ? W(t[k + 1], v()) : t[2].localToWorld(v(0, 0, -0.02));
          const n0 = `thumb_0${k + 1}_${s}`,
            n1 = k < 2 ? `thumb_0${k + 2}_${s}` : null;
          const bd = n1 ? bp(n1).clone().sub(bp(n0)) : bp(n0).clone().sub(bp(`thumb_0${k}_${s}`));
          this.aim(n0, b.sub(a).normalize(), palm, bd.normalize(), bPalm);
        }
      }
      // world rotations into each bone's own, parents first; the pelvis set over the hips' midpoint
      const parentQ = this.q[1];
      this.group.updateMatrixWorld(true);
      for (const n of this.order) {
        const b = this.bones[n];
        b.parent.getWorldQuaternion(parentQ);
        b.quaternion.copy(parentQ.invert().multiply(this.want[n]));
        b.updateMatrixWorld(true);
      }
      const hips = B.legs[0].hip.clone().add(B.legs[1].hip).multiplyScalar(0.5);
      if (this.offset) hips.add(this.offset); // (stood apart from the rig, to be seen beside it)
      const pel = this.bones.pelvis,
        at = hips.add(this.pelvisLift.clone().applyQuaternion(qp));
      pel.position.copy(pel.parent.worldToLocal(at));
      this.group.updateMatrixWorld(true);
    }
  }
  // a rotation matrix whose Y is dir and whose Z is ref made square to it
  function basis(M, dir, ref, x, z) {
    z.copy(ref).addScaledVector(dir, -ref.dot(dir));
    if (z.lengthSq() < 1e-8) z.set(dir.y, dir.z, dir.x).addScaledVector(dir, -dir.dot(z.set(dir.y, dir.z, dir.x)));
    z.normalize();
    x.crossVectors(dir, z);
    M.makeBasis(x, dir, z);
    return M;
  }
  PA.ClimberModel = ClimberModel;
})(globalThis);
