// figure.js — the doll drawn on the skeleton: head, trunk, legs, and the hands' arms.
(function (root) {
  'use strict';
  const PA = root.PA;
  const B = PA.BODY;
  const HEAD_CLEAR = 0.42; // a camera nearer the head than this looks out of it
  let THREE, _m, _x, _z, _q;

  class Figure {
    constructor(scene, hands) {
      THREE = root.THREE;
      _m = new THREE.Matrix4(); _x = new THREE.Vector3(); _z = new THREE.Vector3(); _q = new THREE.Quaternion();
      const { porcelain, gold, cloth } = hands.mats, { taperCapsule, pillow } = PA.shape;
      this.hands = hands;
      this.root = new THREE.Group(); scene.add(this.root); this.root.add(hands.root);
      const part = () => { const g = new THREE.Group(); this.root.add(g); return g; };
      const add = (g, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
      const ball = (r, sx, sy, sz) => { const g = new THREE.SphereGeometry(r, 20, 14); if (sx) g.scale(sx, sy, sz); return g; };

      // trunk, in the sleeves' cloth. Every part is built +Y up the spine, -Z ahead
      this.chest = part();
      { const g = pillow(0.168, 0.17, 0.108, 24), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const t = (0.17 - p.getY(i)) / 0.34; p.setX(i, p.getX(i) * (1 - 0.26 * t * t)); p.setZ(i, p.getZ(i) * (1 - 0.12 * t)); }
        add(this.chest, g, cloth, 0, -0.15, 0.005); }
      this.collar = add(this.chest, new THREE.TorusGeometry(0.052, 0.014, 8, 20).rotateX(Math.PI / 2), cloth, 0, 0.02, 0.0);
      this.belly = part(); add(this.belly, ball(0.118, 1.08, 1, 0.84), cloth);
      this.hips = part(); add(this.hips, pillow(0.158, 0.1, 0.105, 20), cloth, 0, 0.01, 0.005);
      this.caps = [0, 1].map(() => { const g = part(); add(g, ball(0.06), cloth); return g; });

      // legs match the arms: cloth to below the knee, porcelain shin, gold ankle, jointed foot
      this.thigh = []; this.shin = []; this.foot = [];
      for (let i = 0; i < 2; i++) {
        const th = part(); add(th, taperCapsule(0.078, 0.057, B.thigh, 0.1), cloth); this.thigh.push(th);
        const sh = part(); add(sh, ball(0.06), cloth);
        add(sh, taperCapsule(0.048, 0.031, B.shin, 0.1), porcelain);
        { const pts = [[0.0, 0.058], [0.07, 0.057], [0.13, 0.053], [0.158, 0.053], [0.17, 0.056], [0.175, 0.055], [0.172, 0.05]].map(([z, r]) => new THREE.Vector2(r, z));
          add(sh, new THREE.LatheGeometry(pts, 18).rotateX(-Math.PI / 2), cloth); }
        for (const z of [B.shin - 0.035, B.shin - 0.05]) add(sh, new THREE.TorusGeometry(0.033 + (B.shin - z) * 0.03, 0.0026, 6, 22), gold, 0, 0, -z);
        this.shin.push(sh);
        const ft = part(); add(ft, ball(0.031), gold);
        { const g = pillow(0.043, 0.031, 0.088, 16), p = g.attributes.position;
          for (let k = 0; k < p.count; k++) { const t = (0.088 - p.getZ(k)) / 0.176; p.setX(k, p.getX(k) * (0.82 + 0.22 * t)); if (p.getY(k) > 0) p.setY(k, p.getY(k) * (1.25 - 0.75 * t)); }
          add(ft, g, porcelain, 0, -B.ankle + 0.031, -0.045); }
        add(ft, ball(0.02, 1.7, 0.8, 0.9), gold, 0, -B.ankle + 0.022, -B.ball);
        add(ft, pillow(0.042, 0.017, 0.036, 12), porcelain, 0, -B.ankle + 0.017, -B.ball - 0.034);
        this.foot.push(ft);
      }

      // neck and head: a bare porcelain egg, drawn only when seen from outside
      this.neck = part(); add(this.neck, taperCapsule(0.043, 0.037, 0.13, 0.1), porcelain); add(this.neck, ball(0.047), gold);
      this.head = part();
      { const g = new THREE.SphereGeometry(1, 30, 22), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i), low = Math.max(0, -y);
          // narrower at the jaw, the chin drawn forward and the crown back
          p.setXYZ(i, x * 0.08 * (1 - 0.3 * low * low), y * 0.112, (z * (1 - 0.16 * low) - 0.1 * low * low + 0.06 * Math.max(0, y)) * 0.097);
        }
        g.computeVertexNormals();
        add(this.head, g, porcelain); }
      // seen from inside, the head is only something for the sun to cast
      this.headShadow = part();
      add(this.headShadow, ball(0.1, 0.82, 1.1, 0.98), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, fog: false }));
      for (const H of hands.hands) for (const g of [H.fore, H.upper]) g.traverse((o) => { o.castShadow = true; });
      // what it comes apart into
      this.parts = [this.chest, this.belly, this.hips, this.head, this.neck, ...this.caps, ...this.foot].map((g) => ({ g, long: false }));
      for (const H of hands.hands) this.parts.push({ g: H.hand, long: false }, { g: H.fore, long: true }, { g: H.upper, long: true });
      for (const g of [...this.thigh, ...this.shin]) this.parts.push({ g, long: true });
      for (const b of this.parts) { b.v = new THREE.Vector3(); b.w = new THREE.Vector3(); b.floor = 0; }
      this.broken = false;
    }

    // lay a part from a to b (its geometry runs along -Z)
    lay(g, a, b) { g.position.copy(a); g.lookAt(b.x, b.y, b.z); g.rotateY(Math.PI); }

    showHead(on) { this.head.visible = this.neck.visible = this.collar.visible = on; this.headShadow.visible = !on; }

    // b: the solved Body. eye: where it is seen from
    update(b, visible, eye) {
      this.root.visible = visible; this.broken = false;
      if (!visible) return;
      this.showHead(eye.distanceToSquared(b.head) > HEAD_CLEAR * HEAD_CLEAR);
      const N = b.neck, P = b.pelvis;
      _m.makeBasis(_x.copy(b.R), b.U, _z.copy(b.F).negate());
      this.chest.position.copy(N); this.chest.quaternion.setFromRotationMatrix(_m);
      this.hips.position.copy(P); this.hips.quaternion.copy(this.chest.quaternion);
      this.belly.position.copy(P).lerp(N, 0.36); this.belly.quaternion.copy(this.chest.quaternion);
      for (let i = 0; i < 2; i++) {
        const H = this.hands.hands[i], t = b.toe[i], n = b.sole[i], f = this.foot[i];
        H.hand.position.copy(H.pos); H.hand.quaternion.copy(H.quat);
        this.caps[i].position.copy(b.shoulder[i]);
        this.lay(H.upper, b.shoulder[i], b.elbow[i]); this.lay(H.fore, b.elbow[i], H.pos);
        this.lay(this.thigh[i], b.hip[i], b.knee[i]); this.lay(this.shin[i], b.knee[i], b.ankle[i]);
        _m.makeBasis(_x.set(t.y * n.z - t.z * n.y, t.z * n.x - t.x * n.z, t.x * n.y - t.y * n.x), n, _z.copy(t).negate());
        f.position.copy(b.ankle[i]); f.quaternion.setFromRotationMatrix(_m);
      }
      this.head.position.copy(b.head); this.head.rotation.set(b.headPitch, b.headYaw, 0, 'YXZ');
      this.headShadow.position.copy(b.head);
      _x.copy(b.head); _x.y -= 0.075;
      this.lay(this.neck, N, _x);
    }

    // a fatal fall: each part flies from its last pose and settles on whatever is under it
    shatter(dt, world, visible) {
      this.root.visible = visible;
      if (!this.broken) this.scatter(world);
      for (const b of this.parts) this.settle(b, dt);
    }

    scatter(world) {
      this.broken = true; this.showHead(true);
      for (const b of this.parts) {
        const a = Math.random() * 6.283, sp = 0.3 + 1.5 * Math.random(), p = b.g.position, t = world.raycast(p.x, p.y + 0.3, p.z, 0, -200, 0);
        b.floor = t <= 1 ? p.y + 0.3 - 200 * t : -1e9;
        b.v.set(Math.cos(a) * sp, 0.4 + 2.2 * Math.random(), Math.sin(a) * sp);
        b.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(14);
      }
    }

    settle(b, dt) {
      const g = b.g, p = g.position, rest = b.floor + 0.045;
      b.v.y -= 22 * dt; p.addScaledVector(b.v, dt);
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
