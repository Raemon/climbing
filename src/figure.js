// figure.js — the doll drawn on the skeleton: head, trunk, legs, and the hands' arms.
(function (root) {
  'use strict';
  const PA = root.PA;
  const B = PA.BODY;
  const HEAD_CLEAR = 0.42; // a camera nearer the head than this looks out of it
  let THREE, _m, _x, _z, _q;

  const PART_R = 0.045; // how high a broken part's middle rests above the floor
  const inWall = (world, x, y, z) => world.blocked(x - PART_R, y, z - PART_R, x + PART_R, y + 2 * PART_R, z + PART_R);

  const mesh = PA.shape.mesher(true);
  const ball = (r, sx, sy, sz) => { const g = new THREE.SphereGeometry(r, 20, 14); if (sx) g.scale(sx, sy, sz); return g; };
  // moves every vertex of g: to(x, y, z) returns where it goes
  const reshape = (g, to) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...to(p.getX(i), p.getY(i), p.getZ(i))); return g; };

  class Figure {
    constructor(scene, hands) {
      THREE = root.THREE;
      _m = new THREE.Matrix4(); _x = new THREE.Vector3(); _z = new THREE.Vector3(); _q = new THREE.Quaternion();
      this.hands = hands; this.mats = hands.mats;
      this.root = new THREE.Group(); scene.add(this.root); this.root.add(hands.root);
      this.buildTrunk();
      this.thigh = []; this.shin = []; this.foot = [];
      for (let i = 0; i < 2; i++) this.buildLeg();
      this.buildHead();
      this.parts = this.breakable().map(([g, long]) => ({ g, long, v: new THREE.Vector3(), w: new THREE.Vector3(), floor: 0 }));
      this.broken = false;
    }

    part() { const g = new THREE.Group(); this.root.add(g); return g; }

    // in the sleeves' cloth. Every part is built +Y up the spine, -Z ahead
    buildTrunk() {
      const { cloth } = this.mats, { pillow } = PA.shape;
      const narrowToWaist = (x, y, z) => { const t = (0.17 - y) / 0.34; return [x * (1 - 0.26 * t * t), y, z * (1 - 0.12 * t)]; };
      this.chest = this.part(); mesh(this.chest, reshape(pillow(0.168, 0.17, 0.108, 24), narrowToWaist), cloth, 0, -0.15, 0.005);
      this.collar = mesh(this.chest, new THREE.TorusGeometry(0.052, 0.014, 8, 20).rotateX(Math.PI / 2), cloth, 0, 0.02, 0.0);
      this.belly = this.part(); mesh(this.belly, ball(0.118, 1.08, 1, 0.84), cloth);
      this.hips = this.part(); mesh(this.hips, pillow(0.158, 0.1, 0.105, 20), cloth, 0, 0.01, 0.005);
      this.caps = [0, 1].map(() => { const g = this.part(); mesh(g, ball(0.06), cloth); return g; });
    }

    // legs match the arms: cloth to below the knee, porcelain shin, gold ankle, jointed foot
    buildLeg() {
      const { porcelain, gold, cloth } = this.mats, { taperCapsule } = PA.shape;
      const th = this.part(); mesh(th, taperCapsule(0.078, 0.057, B.thigh, 0.1), cloth); this.thigh.push(th);
      const sh = this.part(); mesh(sh, ball(0.06), cloth); mesh(sh, taperCapsule(0.048, 0.031, B.shin, 0.1), porcelain); this.shin.push(sh);
      const cuff = [[0.0, 0.058], [0.07, 0.057], [0.13, 0.053], [0.158, 0.053], [0.17, 0.056], [0.175, 0.055], [0.172, 0.05]].map(([z, r]) => new THREE.Vector2(r, z));
      mesh(sh, new THREE.LatheGeometry(cuff, 18).rotateX(-Math.PI / 2), cloth);
      for (const z of [B.shin - 0.035, B.shin - 0.05]) mesh(sh, new THREE.TorusGeometry(0.033 + (B.shin - z) * 0.03, 0.0026, 6, 22), gold, 0, 0, -z);
      this.foot.push(this.buildFoot());
    }

    buildFoot() {
      const { porcelain, gold } = this.mats, { pillow } = PA.shape, ft = this.part();
      const widenToToes = (x, y, z) => { const t = (0.088 - z) / 0.176; return [x * (0.82 + 0.22 * t), y > 0 ? y * (1.25 - 0.75 * t) : y, z]; };
      mesh(ft, ball(0.031), gold);
      mesh(ft, reshape(pillow(0.043, 0.031, 0.088, 16), widenToToes), porcelain, 0, -B.ankle + 0.031, -0.045);
      mesh(ft, ball(0.02, 1.7, 0.8, 0.9), gold, 0, -B.ankle + 0.022, -B.ball);
      mesh(ft, pillow(0.042, 0.017, 0.036, 12), porcelain, 0, -B.ankle + 0.017, -B.ball - 0.034);
      return ft;
    }

    // a bare porcelain egg, drawn only when seen from outside; from inside it is only something for the sun to cast
    buildHead() {
      const { porcelain, gold } = this.mats, { taperCapsule } = PA.shape;
      // narrower at the jaw, the chin drawn forward and the crown back
      const egg = (x, y, z) => { const low = Math.max(0, -y); return [x * 0.08 * (1 - 0.3 * low * low), y * 0.112, (z * (1 - 0.16 * low) - 0.1 * low * low + 0.06 * Math.max(0, y)) * 0.097]; };
      const skull = reshape(new THREE.SphereGeometry(1, 30, 22), egg); skull.computeVertexNormals();
      this.neck = this.part(); mesh(this.neck, taperCapsule(0.043, 0.037, 0.13, 0.1), porcelain); mesh(this.neck, ball(0.047), gold);
      this.head = this.part(); mesh(this.head, skull, porcelain);
      this.headShadow = this.part();
      mesh(this.headShadow, ball(0.1, 0.82, 1.1, 0.98), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, fog: false }));
    }

    // what it comes apart into: [part, whether it is long enough to lie down along itself]
    breakable() {
      const short = [this.chest, this.belly, this.hips, this.head, this.neck, ...this.caps, ...this.foot, ...this.hands.hands.map((H) => H.hand)];
      const long = [...this.hands.hands.flatMap((H) => [H.fore, H.upper]), ...this.thigh, ...this.shin];
      return [...short.map((g) => [g, false]), ...long.map((g) => [g, true])];
    }

    // lay a part from a to b (its geometry runs along -Z)
    lay(g, a, b) { g.position.copy(a); g.lookAt(b.x, b.y, b.z); g.rotateY(Math.PI); }

    showHead(on) { this.head.visible = this.neck.visible = this.collar.visible = on; this.headShadow.visible = !on; }

    update(body, visible, seenFrom) {
      this.root.visible = visible; this.broken = false;
      if (!visible) return;
      this.showHead(seenFrom.distanceToSquared(body.head) > HEAD_CLEAR * HEAD_CLEAR);
      this.poseTrunk(body);
      for (let i = 0; i < 2; i++) { this.poseArm(body, i); this.poseLeg(body, i); }
      this.poseHead(body);
    }

    poseTrunk(b) {
      const N = b.neck, P = b.pelvis;
      _m.makeBasis(b.R, b.U, _z.copy(b.F).negate());
      this.chest.position.copy(N); this.chest.quaternion.setFromRotationMatrix(_m);
      this.hips.position.copy(P); this.hips.quaternion.copy(this.chest.quaternion);
      this.belly.position.copy(P).lerp(N, 0.36); this.belly.quaternion.copy(this.chest.quaternion);
    }

    poseArm(b, i) {
      const H = this.hands.hands[i];
      H.hand.position.copy(H.pos); H.hand.quaternion.copy(H.quat);
      this.caps[i].position.copy(b.shoulder[i]);
      this.lay(H.upper, b.shoulder[i], b.elbow[i]); this.lay(H.fore, b.elbow[i], H.pos);
    }

    poseLeg(b, i) {
      const t = b.toe[i], n = b.sole[i], f = this.foot[i];
      this.lay(this.thigh[i], b.hip[i], b.knee[i]); this.lay(this.shin[i], b.knee[i], b.ankle[i]);
      _m.makeBasis(_x.crossVectors(t, n), n, _z.copy(t).negate());
      f.position.copy(b.ankle[i]); f.quaternion.setFromRotationMatrix(_m);
    }

    poseHead(b) {
      this.head.position.copy(b.head); this.head.rotation.set(b.headPitch, b.headYaw, 0, 'YXZ');
      this.headShadow.position.copy(b.head);
      _x.copy(b.head); _x.y -= 0.075;
      this.lay(this.neck, b.neck, _x);
    }

    // a fatal fall: each part flies from its last pose and settles on whatever is under it
    shatter(dt, world, visible) {
      this.root.visible = visible;
      if (!this.broken) this.scatter(world);
      for (const b of this.parts) this.settle(b, dt, world);
    }

    scatter(world) {
      this.broken = true; this.showHead(true);
      for (const b of this.parts) {
        const a = Math.random() * 6.283, sp = 0.3 + 1.5 * Math.random(), p = b.g.position;
        // a hand that was in the wall starts from outside it
        for (let i = 0; i < 8 && inWall(world, p.x, p.y, p.z); i++) p.lerp(this.chest.position, 0.25);
        b.floor = p.y - PART_R;
        b.v.set(Math.cos(a) * sp, 0.4 + 2.2 * Math.random(), Math.sin(a) * sp);
        b.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(14);
      }
    }

    // a wall turns a part back, and past an edge its floor is the one below
    fly(b, dt, world) {
      const p = b.g.position, x = p.x + b.v.x * dt, z = p.z + b.v.z * dt;
      if (inWall(world, x, p.y, z)) { b.v.x *= -0.3; b.v.z *= -0.3; } else { p.x = x; p.z = z; }
      b.v.y -= 22 * dt; p.y += b.v.y * dt;
      const t = world.raycast(p.x, p.y + 0.3, p.z, 0, -200, 0);
      if (t > 0) b.floor = t <= 1 ? p.y + 0.3 - 200 * t : -1e9; // 0: from inside something, which says nothing
    }

    settle(b, dt, world) {
      const g = b.g, p = g.position;
      this.fly(b, dt, world);
      const rest = b.floor + PART_R;
      if (p.y < rest) {
        p.y = rest; if (b.v.y < 0) b.v.y *= -0.32;
        const k = Math.exp(-9 * dt); b.v.x *= k; b.v.z *= k; b.w.multiplyScalar(k);
        // the long ones lie down along themselves
        if (b.long) { _z.set(0, 0, -1).applyQuaternion(g.quaternion); b.w.x += -_z.z * _z.y * 60 * dt; b.w.z += _z.x * _z.y * 60 * dt; }
      }
      const wl = b.w.length();
      if (wl > 1e-4) g.quaternion.premultiply(_q.setFromAxisAngle(_x.copy(b.w).multiplyScalar(1 / wl), wl * dt));
    }
  }

  PA.Figure = Figure;
})(typeof globalThis !== 'undefined' ? globalThis : this);
