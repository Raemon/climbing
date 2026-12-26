// hands.js — the climber's two hands and arms: geometry, poses, and where each hand wants to be. The arm is a body's:
// bones of fixed length, an elbow that folds one way, a wrist that turns and bends only so far.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;
  let THREE;

  // ---- poses: index, middle, ring, little: [knuckle, middle joint, tip joint, spread]; thumb: [abduct, oppose, mcp, ip]
  const P = (i, m, r, p, t) => i.concat(m, r, p, t);
  const POSES = {
    relaxed: P([0.3, 0.45, 0.25, 0.03], [0.38, 0.5, 0.28, 0], [0.46, 0.56, 0.3, -0.03], [0.55, 0.6, 0.32, -0.08], [0.15, 0.25, 0.25, 0.25]),
    open: P([-0.06, 0.1, 0.05, 0.14], [-0.08, 0.08, 0.05, 0.02], [-0.06, 0.1, 0.05, -0.1], [-0.04, 0.14, 0.06, -0.24], [0.5, -0.1, 0.05, 0.05]),
    ready: P([0.25, 0.4, 0.22, 0.1], [0.27, 0.42, 0.22, 0.01], [0.3, 0.44, 0.24, -0.08], [0.34, 0.46, 0.24, -0.18], [0.45, 0.1, 0.15, 0.15]),
    loose: P([0.75, 0.95, 0.5, 0.01], [0.82, 1.0, 0.5, 0], [0.9, 1.05, 0.55, -0.02], [1.0, 1.1, 0.55, -0.05], [0.15, 0.45, 0.35, 0.4]),
    full: P([1.5, 0.3, 0.24, 0.03], [1.52, 0.27, 0.22, 0], [1.5, 0.32, 0.24, -0.03], [1.46, 0.38, 0.27, -0.07], [0.3, 0.55, 0.4, 0.5]),
    half: P([0.12, 1.5, 0.12, 0.02], [0.1, 1.52, 0.1, 0], [0.12, 1.5, 0.12, -0.02], [0.18, 1.45, 0.15, -0.05], [0.1, 0.6, 0.55, 0.5]),
    tips: P([-0.3, 2.0, -0.22, 0.01], [-0.32, 2.05, -0.25, 0], [-0.3, 2.0, -0.22, -0.01], [-0.22, 1.9, -0.18, -0.03], [-0.05, 0.95, 0.75, 0.8]),
    flat: P([0.02, 0.04, 0.03, 0.12], [0.0, 0.03, 0.02, 0.02], [0.02, 0.04, 0.03, -0.09], [0.05, 0.06, 0.04, -0.2], [0.55, -0.05, 0.05, 0.0]),
    reach: P([0.02, 0.16, 0.1, 0.2], [0.0, 0.14, 0.1, 0.03], [0.04, 0.18, 0.1, -0.13], [0.1, 0.22, 0.12, -0.3], [0.7, -0.15, 0.05, 0.05]),
    spread: P([-0.15, 0.05, 0.0, 0.24], [-0.18, 0.03, 0.0, 0.04], [-0.15, 0.05, 0.0, -0.16], [-0.1, 0.08, 0.02, -0.36], [0.75, -0.2, 0.0, -0.05]),
  };
  function twoFinger(base) {
    const p = base.slice();
    for (const f of [2, 3]) { p[f * 4] = 1.45; p[f * 4 + 1] = 1.62; p[f * 4 + 2] = 1.0; }
    p[16] = 0.05; p[17] = 0.85; p[18] = 0.65; p[19] = 0.7;
    return p;
  }
  POSES.half2 = twoFinger(POSES.half);
  POSES.tips2 = twoFinger(POSES.tips);
  POSES.full2 = twoFinger(POSES.full);

  // thick fingers on a broad palm: hands that have done this for years
  const FIN = [
    { x: -0.0305, z: -0.089, L: [0.040, 0.025, 0.021], r: 0.0102 },
    { x: -0.0102, z: -0.092, L: [0.044, 0.028, 0.022], r: 0.0106 },
    { x: 0.0102, z: -0.089, L: [0.040, 0.026, 0.021], r: 0.0100 },
    { x: 0.0298, z: -0.082, L: [0.031, 0.019, 0.018], r: 0.0089 },
  ];
  const THUMB = { x: -0.035, y: -0.005, z: -0.026, L: [0.036, 0.028, 0.024], r: 0.0118 };
  const UPPER = 0.31, FORE = 0.29, SKIN = 0xb5805f;
  // finger segments (finger * 3 + segment) taped on the left and on the right hand
  const TAPE = [[3], [6]];

  // ---- geometry helpers
  function taperCapsule(r0, r1, len, set) {
    const pts = [];
    const s0 = set * r0, s1 = len - set * r1;
    for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; pts.push(new THREE.Vector2(Math.sin(a) * r0, s0 + (1 - Math.cos(a)) * r0 * 0.75)); }
    for (let i = 6; i >= 0; i--) { const a = (i / 6) * Math.PI / 2; pts.push(new THREE.Vector2(Math.sin(a) * r1, s1 - (1 - Math.cos(a)) * r1 * 0.85)); }
    const g = new THREE.LatheGeometry(pts, 14);
    g.rotateX(-Math.PI / 2); // +Y -> -Z
    return g;
  }
  // the forearm, t along it from the elbow (0) to the wrist (1): how thick it is, and how much broader than deep it
  // has become (round at the elbow; at the wrist as broad as the hand and flat like it)
  function foreR(t) { return lerp(0.044, 0.031, smoothstep(0.3, 0.95, t)) + 0.006 * Math.sin(Math.PI * Math.min(1, t / 0.62)); }
  function foreFlat(t) { return smoothstep(0.35, 1, t); }
  function forearmGeo() {
    const pts = [], n = 14, r0 = foreR(0), r1 = foreR(1), end = FORE - r1 * 0.45;
    for (let i = 0; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; pts.push(new THREE.Vector2(Math.sin(a) * r0, (1 - Math.cos(a)) * r0 * 0.6)); }
    for (let i = 1; i < n; i++) { const z = r0 * 0.6 + (end - r0 * 0.6) * (i / n); pts.push(new THREE.Vector2(foreR(z / FORE), z)); }
    for (let i = 5; i >= 0; i--) { const a = (i / 5) * Math.PI / 2; pts.push(new THREE.Vector2(Math.sin(a) * r1, end + Math.cos(a) * r1 * 0.45)); }
    const g = new THREE.LatheGeometry(pts, 18);
    g.rotateX(-Math.PI / 2); // +Y -> -Z
    const p = g.attributes.position, nn = g.attributes.normal, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const k = foreFlat(-p.getZ(i) / FORE), sx = 1 + 0.07 * k, sy = 1 - 0.22 * k;
      p.setX(i, p.getX(i) * sx); p.setY(i, p.getY(i) * sy);
      v.set(nn.getX(i) / sx, nn.getY(i) / sy, nn.getZ(i)).normalize(); nn.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  }
  function roundedBox(w, h, d, r, seg) {
    const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
    const p = g.attributes.position, n = g.attributes.normal;
    const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
    const v = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      c.set(clamp(v.x, -hx, hx), clamp(v.y, -hy, hy), clamp(v.z, -hz, hz));
      v.sub(c);
      if (v.lengthSq() < 1e-12) v.fromBufferAttribute(n, i); else v.normalize();
      n.setXYZ(i, v.x, v.y, v.z);
      p.setXYZ(i, c.x + v.x * r, c.y + v.y * r, c.z + v.z * r);
    }
    return g;
  }

  // a rounded slab: |x|^4 + |y|^4 + |z|^4 = 1, stretched
  function pillow(hx, hy, hz, seg) {
    const g = new THREE.SphereGeometry(1, seg, seg), p = g.attributes.position, n = g.attributes.normal;
    const f = (c) => Math.sign(c) * Math.sqrt(Math.abs(c));
    for (let i = 0; i < p.count; i++) {
      const x = f(p.getX(i)), y = f(p.getY(i)), z = f(p.getZ(i));
      p.setXYZ(i, x * hx, y * hy, z * hz);
      const nx = (x * x * x) / hx, ny = (y * y * y) / hy, nz = (z * z * z) / hz, l = Math.hypot(nx, ny, nz) || 1;
      n.setXYZ(i, nx / l, ny / l, nz / l);
    }
    return g;
  }

  // skin that lives outdoors: tanned and uneven, the gripping side callused and with the rock's dirt worked into it.
  // Nothing on it is white. As the strength runs out the blood comes up in it.
  function skinMaterial(U, grime) {
    const m = new THREE.MeshPhysicalMaterial({ color: SKIN, roughness: 0.74, metalness: 0.0, sheen: 0.22, sheenRoughness: 0.7, sheenColor: 0xe0a888, envMapIntensity: 0.42 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      // (how grimed, a uniform: the hands' two skins are one program)
      sh.uniforms.uGrime = { value: grime };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP; varying vec3 vObjN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position; vObjN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vObjP; varying vec3 vObjN; uniform float uGlow, uGrime;
        float paHs(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        float paVn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(paHs(i), paHs(i + vec3(1,0,0)), f.x), mix(paHs(i + vec3(0,1,0)), paHs(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(paHs(i + vec3(0,0,1)), paHs(i + vec3(1,0,1)), f.x), mix(paHs(i + vec3(0,1,1)), paHs(i + vec3(1,1,1)), f.x), f.y), f.z); }
        float paWorn = 0.0;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        { float big = paVn(vObjP * 48.0), mid = paVn(vObjP * 120.0 + 7.0);
          float palm = smoothstep(0.15, -0.7, vObjN.y);
          paWorn = smoothstep(0.42, 0.8, mid * 0.55 + big * 0.3 + palm * 0.45) * (0.3 + 0.7 * palm) * uGrime;
          diffuseColor.rgb *= 0.87 + 0.22 * big;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 0.9, 0.85), 0.4 * smoothstep(0.5, 0.8, paVn(vObjP * 75.0 + 3.0)));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.7, 0.63, 0.56), paWorn * 0.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 0.85, 0.8), (1.0 - uGlow) * 0.3); }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, paWorn * 0.7);');
    };
    m.customProgramCacheKey = () => 'pa-skin';
    return m;
  }

  class Hand {
    constructor(side, mats) {
      this.side = side;
      this.group = new THREE.Group();
      this.hand = new THREE.Group();
      const inner = (this.inner = new THREE.Group());
      inner.scale.x = side; // built as a right hand; mirrored for the left
      this.hand.add(inner);
      this.group.add(this.hand);
      const { skin, arm, tape, cord, cloth } = mats;
      const add = (parent, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = false; m.receiveShadow = true; parent.add(m); return m; };

      // palm: a broad, thick block, narrowing a little to the wrist, with the heel of the thumb and of the hand
      const palm = pillow(0.047, 0.0158, 0.047, 28);
      { const p = palm.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), t = (z + 0.047) / 0.094; p.setX(i, p.getX(i) * (1 - 0.2 * t * t)); p.setY(i, p.getY(i) * (1 + 0.12 * t)); } }
      add(inner, palm, skin, 0, 0, -0.051);
      const thenar = new THREE.SphereGeometry(1, 16, 12); thenar.scale(0.0195, 0.0145, 0.03);
      add(inner, thenar, skin, -0.026, -0.008, -0.038).rotation.y = 0.35;
      const hypo = new THREE.SphereGeometry(1, 14, 10); hypo.scale(0.0145, 0.0115, 0.027);
      add(inner, hypo, skin, 0.027, -0.0065, -0.035);
      // the wrist: as broad as the hand it carries, and the forearm ends in the same shape
      const wr = new THREE.SphereGeometry(1, 18, 14); wr.scale(foreR(1) * 1.07 + 0.001, foreR(1) * 0.78 + 0.001, 0.031);
      add(inner, wr, skin, 0, 0.0005, -0.003);

      this.fingers = [];
      for (let f = 0; f < 4; f++) {
        const d = FIN[f];
        const base = new THREE.Group(); base.position.set(d.x, 0.0005, d.z); base.rotation.order = 'YXZ'; inner.add(base);
        const j = [base]; let parent = base, r = d.r;
        for (let k = 0; k < 3; k++) {
          // (the knuckles stand out, the big ones most)
          add(parent, new THREE.SphereGeometry(r * (k ? 1.07 : 1.13), 12, 10), skin, 0, k ? 0 : 0.0012, 0);
          add(parent, taperCapsule(r, r * 0.9, d.L[k], 0.16), skin);
          // tape round a finger, where a pocket once bit
          if (TAPE[side > 0 ? 1 : 0].includes(f * 3 + k)) { const tg = new THREE.CylinderGeometry(r * 1.07, r * 1.05, d.L[k] * 0.42, 12, 1, true); tg.rotateX(Math.PI / 2); add(parent, tg, tape, 0, 0, -d.L[k] * 0.5); }
          if (k < 2) { const g = new THREE.Group(); g.position.z = -d.L[k]; parent.add(g); j.push(g); parent = g; }
          r *= 0.9;
        }
        this.fingers.push(j);
      }
      { const d = THUMB;
        const base = new THREE.Group(); base.position.set(d.x, d.y, d.z); base.rotation.order = 'YXZ'; inner.add(base);
        const j = [base]; let parent = base, r = d.r;
        for (let k = 0; k < 3; k++) {
          add(parent, new THREE.SphereGeometry(r * (k ? 1.06 : 1.02), 12, 10), skin);
          add(parent, taperCapsule(r, r * 0.9, d.L[k], 0.16), skin);
          if (k < 2) { const g = new THREE.Group(); g.position.z = -d.L[k]; parent.add(g); j.push(g); parent = g; }
          r *= 0.9;
        }
        this.thumb = j; }

      // forearm (along -Z from the elbow to the wrist; its broad side is the hand's, and it turns with the hand): thick
      // with the muscle that closes the fingers, down to a broad wrist
      this.fore = new THREE.Group(); this.group.add(this.fore);
      add(this.fore, forearmGeo(), arm);
      // a cord tied round the wrist, and a second, older one
      if (side > 0) for (const z of [FORE - 0.036, FORE - 0.044]) {
        const t = z / FORE, k = foreFlat(t), r = foreR(t) + 0.0012;
        add(this.fore, new THREE.TorusGeometry(r, 0.0021, 6, 26), cord, 0, 0, -z).scale.set(1 + 0.07 * k, 1 - 0.22 * k, 1);
      }
      // a sleeve pushed up to below the elbow, its hem turned
      { const pts = []; const prof = [[0.0, 0.0515], [0.05, 0.0545], [0.09, 0.055], [0.11, 0.0556], [0.12, 0.0585], [0.124, 0.058], [0.122, 0.0545]];
        for (const [z, r] of prof) pts.push(new THREE.Vector2(r, z));
        const sl = new THREE.LatheGeometry(pts, 18); sl.rotateX(-Math.PI / 2);
        add(this.fore, sl, cloth); }
      add(this.fore, new THREE.SphereGeometry(0.0525, 14, 10), cloth);
      this.upper = new THREE.Group(); this.group.add(this.upper);
      const ug = new THREE.CylinderGeometry(0.057, 0.0525, UPPER, 14, 1, true); ug.rotateX(Math.PI / 2);
      add(this.upper, ug, cloth, 0, 0, -UPPER / 2);
      for (const g of [this.fore, this.upper]) g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      for (const o of inner.children) if (o.isMesh) o.castShadow = true;

      this.pose = new Float32Array(POSES.relaxed);
      this.pv = new Float32Array(20);
      this.tgt = new Float32Array(POSES.relaxed);
      this.delay = new Float32Array(20);
      this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.quat = new THREE.Quaternion();
      this.tpos = new THREE.Vector3(); this.tquat = new THREE.Quaternion();
      this.from = new THREE.Vector3(); this.last = new THREE.Vector3();
      this.seq = -1; this.init = false; this.lastState = 'free'; this.rhold = null; this.rdist = 0;
      this.squeeze = 0; this.life = 0; this.drag = { x: 0, v: 0 };
      // the arm: the elbow, which way the forearm lies and folds, how far the elbow is swung round, and how the hand
      // sits on an edge
      this.E = new THREE.Vector3(); this.fd = new THREE.Vector3(0, 1, 0); this.cd = new THREE.Vector3(0, 0, 1); this.pole = new THREE.Vector3(0, -1, 0);
      this.fdOK = false; this.armInit = false; this.tryT = 9; this.wasArmed = false; this.missT = undefined; this.strain = 0; this.elbowA = 0; this.a0 = 0; this.hgt = 0; this.over = 0; this.turn = 0;
      this.lean = 0; this.roll = 0; this.gp = new Float32Array(POSES.relaxed); this.mt = null; this.mtOff = false; this.want = new THREE.Vector3();
    }

    // pose target: a, or a blended toward b
    aim(a, b, k) {
      const t = this.tgt;
      if (b && k > 0) for (let i = 0; i < 20; i++) t[i] = a[i] + (b[i] - a[i]) * k; else t.set(a);
      return t;
    }
    setPose(omega, dt) {
      // each joint is its own little spring; fingers land one after another
      const p = this.tgt;
      for (let i = 0; i < 20; i++) {
        if (this.delay[i] > 0) { this.delay[i] -= dt; continue; }
        const f = 1 + 2 * dt * omega, oo = omega * omega, hoo = dt * oo, hhoo = dt * hoo, di = 1 / (f + hhoo);
        const x = (f * this.pose[i] + dt * this.pv[i] + hhoo * p[i]) * di;
        this.pv[i] = (this.pv[i] + hoo * (p[i] - this.pose[i])) * di;
        this.pose[i] = x;
      }
    }
    // index first when taking a hold; little finger first when it peels off
    stagger(step, rev) {
      for (let f = 0; f < 4; f++) for (let k = 0; k < 4; k++) this.delay[f * 4 + k] = (rev ? 3 - f : f) * step;
      for (let k = 16; k < 20; k++) this.delay[k] = step * (rev ? 0 : 2.5);
    }

    applyPose(tremor, time) {
      const p = this.pose, dr = this.drag.x, sq = this.squeeze, life = this.life;
      for (let f = 0; f < 4; f++) {
        const j = this.fingers[f], tr = tremor ? tremor * PA.noise1(time * 23 + f * 7.1 + this.side * 3) : 0;
        const w = life * 0.035 * Math.sin(time * 1.7 + f * 0.85 + this.side), d = dr * (0.75 + 0.17 * f);
        j[0].rotation.set(-Math.max(-0.5, p[f * 4] + tr * 0.5 + d * 0.55 + w), p[f * 4 + 3], 0);
        j[1].rotation.x = -Math.max(-0.08, p[f * 4 + 1] + tr + d + w * 0.7 + sq * 0.17);
        j[2].rotation.x = -(p[f * 4 + 2] + d * 0.5 + sq * 0.1);
      }
      const t = this.thumb;
      t[0].rotation.set(-p[17] * 0.9, 0.5 + p[16] * 0.9, 0.95);
      t[1].rotation.x = -(p[18] + sq * 0.12 + dr * 0.3);
      t[2].rotation.x = -p[19];
    }
  }

  const V = () => new THREE.Vector3();
  let _a, _b, _c, _d, _e, _e2, _f, _h, _m, _q, _q2, _eu;

  // joint position of the middle finger in hand space for a pose: ref 0 knuckle, 1 middle joint, 2 tip joint
  function contactLocal(pose, ref, out) {
    const L = FIN[1].L;
    let y = 0, z = FIN[1].z, a = 0;
    for (let k = 0; k < ref; k++) { a += pose[4 + k]; y += -Math.sin(a) * L[k]; z += -Math.cos(a) * L[k]; }
    return out.set(0, y, z);
  }
  const gripName = (o) => (o.cls === 2 ? 'full' : o.cls === 1 ? 'half' : 'tips') + (o.two ? '2' : '');

  // ---- keeping out of the rock. The mountain is boxes: a point is moved to stand r clear of every one, out of a
  // box it is inside by the shortest way that does not lead into the next box (upward when that is as short)
  const QB = [], QB2 = [];
  const inRock = (w, x, y, z, skip) => {
    const bs = w.query(x - 1e-3, y - 1e-3, z - 1e-3, x + 1e-3, y + 1e-3, z + 1e-3, QB2);
    for (let j = 0; j < bs.length; j++) if (bs[j] !== skip) return true;
    return false;
  };
  // moves p (a Vector3) clear of the rock; returns how far it went
  function unclip(w, p, r) {
    let moved = 0;
    for (let it = 0; it < 3; it++) {
      const bs = w.query(p.x - r, p.y - r, p.z - r, p.x + r, p.y + r, p.z + r, QB);
      let bx = 0, by = 0, bz = 0, bd = 0;
      for (let j = 0; j < bs.length; j++) {
        const b = bs[j];
        const cx = clamp(p.x, b.x0, b.x1), cy = clamp(p.y, b.y0, b.y1), cz = clamp(p.z, b.z0, b.z1);
        const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz, d2 = dx * dx + dy * dy + dz * dz;
        let px = 0, py = 0, pz = 0, pd;
        if (d2 > 1e-12) {
          const d = Math.sqrt(d2);
          if (d >= r - 1e-4) continue;
          // a face against the next box is not a surface: the box beyond will push instead
          if (inRock(w, cx + dx / d * 0.004, cy + dy / d * 0.004, cz + dz / d * 0.004, b)) continue;
          pd = r - d; px = dx / d * pd; py = dy / d * pd; pz = dz / d * pd;
        } else {
          // inside: out through the nearest face that does not open into the next box, upward if nearly as near
          const F = [[p.x - b.x0 + r, -1, 0, 0], [b.x1 - p.x + r, 1, 0, 0], [p.y - b.y0 + r, 0, -1, 0], [b.y1 - p.y + r, 0, 1, 0], [p.z - b.z0 + r, 0, 0, -1], [b.z1 - p.z + r, 0, 0, 1]];
          let best = 1e9;
          pd = 1e9;
          for (const [de, nx, ny, nz] of F) {
            const cost = ny > 0 ? de - 0.03 : de, e = de - r + 0.004;
            if (cost >= best || inRock(w, p.x + nx * e, p.y + ny * e, p.z + nz * e, b)) continue;
            best = cost; pd = de; px = nx * de; py = ny * de; pz = nz * de;
          }
          if (pd > 1e8) { const de = b.y1 - p.y + r; pd = de; px = 0; py = de; pz = 0; }
        }
        if (pd > bd) { bd = pd; bx = px; by = py; bz = pz; }
      }
      if (bd <= 0) break;
      p.x += bx; p.y += by; p.z += bz; moved += Math.hypot(bx, by, bz);
    }
    return moved;
  }
  // points of a hand, in its own space (fingers along -z, the back of the hand +y), each with how much room it wants
  const HAND_PTS = [[0, 0.004, 0.012, 0.026], [0, -0.004, -0.055, 0.02], [0, -0.004, -0.11, 0.016]];
  // how deep a point is in the rock, among boxes already fetched (0 when it stands r clear of them all)
  function depthIn(bs, x, y, z, r) {
    let worst = 0;
    for (let j = 0; j < bs.length; j++) {
      const b = bs[j];
      const dx = x - clamp(x, b.x0, b.x1), dy = y - clamp(y, b.y0, b.y1), dz = z - clamp(z, b.z0, b.z1), d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const pd = d > 1e-6 ? r - d : r + Math.min(x - b.x0, b.x1 - x, y - b.y0, b.y1 - y, z - b.z0, b.z1 - z);
      if (pd > worst) worst = pd;
    }
    return worst;
  }

  PA.depthIn = depthIn;

  // ---- the arm as a body has it. The bones keep their length. The elbow folds one way, and no tighter than FOLD
  // between shoulder and wrist. The forearm turns the hand over (palm up: supination; palm down: pronation) and the
  // wrist bends back, forward and to either side, each only so far (radians). A hand is never drawn outside these.
  const WRIST = { ext: 1.13, flex: 1.1, uln: 0.55, rad: 0.33, sup: 1.5, pro: 1.42, press: 1.3, lift: 1.25 };
  const REACH = (UPPER + FORE) * 0.997, FOLD = 0.2, HEAD_CLEAR = 0.3, ELBOW_UP = 20, EL_OUT = 8, EL_DOWN = 1.5;
  // An empty hand kept in sight (see inSight): its knuckles are brought PEEK of the way out from the middle of the
  // view to its edge, and kept there until they would pass PEEK_KEEP. It is looked for along the lines of sight
  // through SIGHT (+x: the hand's own side, +y: up; each inside PEEK, as the search needs): low and out on its own
  // side, or below. At rest it stays below the head by HEAD_LOW; staged for the next move it may come up as far as
  // STAGE over the head, out to its own side of it.
  const PEEK = 0.9, PEEK_KEEP = 0.97, HEAD_LOW = 0.22, STAGE = 0.2;
  const SIGHT = [[0.5, -0.75], [0.8, -0.8], [0.8, -0.4], [0.8, 0], [0.2, -0.8]];
  // from the wrist: to the middle of the fingers, and to the knuckles
  const HAND_LEN = 0.165, KNUCKLE = 0.09;
  // an empty hand by the wall is never further out from it than CHEST short of the shoulder, nor nearer it than
  // OFF_HOLDS out from the holds' plane
  const CHEST = 0.14, OFF_HOLDS = 0.07;
  // how long a hand strains after what is past its reach before it drops
  const LIMP = 0.55;
  // how much of a full run a speed is, for the arms' swing
  const runPart = (sp) => smoothstep(2.8, 6, sp);
  const SWING = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.0, -2.0]; // where the elbow is tried, round from where it hangs
  // how far a shoulder joint moves on the chest: up, down, forward, back, out, in
  const GIRDLE = { up: 0.105, dn: 0.03, fw: 0.09, bk: 0.04, out: 0.04, in: 0.03 };
  let _wx, _wy, _wz, _wm, _wf, _wq, _wt, _ws, _wl, _wn;
  const WA = { sup: 0, ext: 0, uln: 0 };
  // the hand's turn against a forearm lying along f that folds toward c (unit vectors, c square to f): how far it is
  // turned over, bent back and bent to the little finger's side. Leaves the straight-wrist frame in _wf, the turn in
  // _ws and the forearm as the hand sees it in _wl.
  function wristOf(Q, f, c, s) {
    _wx.copy(c).multiplyScalar(-s); _wy.crossVectors(f, c).multiplyScalar(s); _wz.copy(f).negate();
    _wf.setFromRotationMatrix(_wm.makeBasis(_wx, _wy, _wz));
    _wt.copy(_wf).invert().multiply(Q);
    const l = Math.hypot(_wt.z, _wt.w);
    let psi = 0;
    if (l > 1e-6) { _ws.set(0, 0, _wt.z / l, _wt.w / l); psi = 2 * Math.atan2(_ws.z, _ws.w); if (psi > Math.PI) psi -= 2 * Math.PI; else if (psi < -Math.PI) psi += 2 * Math.PI; }
    else _ws.set(0, 0, 0, 1);
    _wq.copy(_ws).invert().multiply(_wt); // the bend, with the turn taken out
    _wl.set(0, 0, -1).applyQuaternion(_wq.invert());
    WA.sup = -s * psi; WA.ext = Math.atan2(-_wl.y, -_wl.z); WA.uln = Math.asin(clamp(-s * _wl.x, -1, 1));
    return WA;
  }
  // how far outside what is easy (a fraction k of what is possible) that is: 0 when the wrist is at ease
  function wristStrain(Q, f, c, s, ext, k) {
    const a = wristOf(Q, f, c, s);
    const t = Math.max(0, a.sup - WRIST.sup * k, -a.sup - WRIST.pro * k);
    const e = a.ext / (a.ext > 0 ? ext : WRIST.flex), u = a.uln / (a.uln > 0 ? WRIST.uln : WRIST.rad), b = Math.max(0, Math.sqrt(e * e + u * u) - k);
    return t * t + b * b;
  }
  // the nearest turn of the hand to Q that the wrist allows, written to out; returns how far Q was beyond it. `was`
  // is which way round the forearm was last turned, for a hand asked to face the way no forearm turns to
  function wristClamp(Q, f, c, s, ext, was, out) {
    const a = wristOf(Q, f, c, s);
    let sup = a.sup, e = a.ext, u = a.uln, over = 0;
    if (Math.abs(sup) > 2.5 && was && sup * was < 0) sup += was > 0 ? 2 * Math.PI : -2 * Math.PI;
    if (sup > WRIST.sup) { over += sup - WRIST.sup; sup = WRIST.sup; } else if (sup < -WRIST.pro) { over += -WRIST.pro - sup; sup = -WRIST.pro; }
    const em = e > 0 ? ext : WRIST.flex, um = u > 0 ? WRIST.uln : WRIST.rad, r = Math.sqrt((e / em) * (e / em) + (u / um) * (u / um));
    if (r > 1) { over += Math.hypot(e, u) * (1 - 1 / r); e /= r; u /= r; }
    WA.sup = sup;
    if (over < 1e-5) { if (out !== Q) out.copy(Q); return 0; }
    const psi = -s * sup, cu = Math.cos(u);
    _wn.set(-s * Math.sin(u), -cu * Math.sin(e), -cu * Math.cos(e));
    _wq.setFromUnitVectors(_wn, _wz.set(0, 0, -1));
    out.copy(_wf).multiply(_ws.set(0, 0, Math.sin(psi / 2), Math.cos(psi / 2))).multiply(_wq);
    return over;
  }

  // where a shoulder joint goes on the chest for a hand at W: it lifts and comes forward as the arm goes up, and goes
  // after a hand at the end of its reach, as far as a shoulder moves. S comes in as where the chest puts the joint and
  // is moved; v is left as the line from it to W, whose length is returned
  function shrug(S, W, bf, br, s, v) {
    const over = smoothstep(0.05, 0.55, W.y - S.y), bx = S.x, by = S.y, bz = S.z;
    let gu = 0.07 * over, gf = 0.045 * over, go = 0;
    S.y += gu; S.addScaledVector(bf, gf);
    let d = v.copy(W).sub(S).length();
    for (let it = 0; it < 2 && d > REACH; it++) {
      const k = (d - REACH) / d;
      gu = clamp(gu + v.y * k, -GIRDLE.dn, GIRDLE.up); gf = clamp(gf + (v.x * bf.x + v.z * bf.z) * k, -GIRDLE.bk, GIRDLE.fw); go = clamp(go + (v.x * br.x + v.z * br.z) * s * k, -GIRDLE.in, GIRDLE.out);
      S.set(bx + bf.x * gf + br.x * go * s, by + gu, bz + bf.z * gf + br.z * go * s);
      d = v.copy(W).sub(S).length();
    }
    return d;
  }
  // how far short of a wrist at W the arm from a shoulder at S is (to out): what the body has to make up
  let _ss;
  PA.armShort = function (S, W, bf, br, s, out) {
    const d = shrug((_ss || (_ss = new root.THREE.Vector3())).copy(S), W, bf, br, s, out), far = REACH * 0.992;
    return d > far ? out.multiplyScalar((d - far) / d) : out.set(0, 0, 0);
  };

  class Hands {
    constructor(scene, U) {
      THREE = root.THREE;
      _a = V(); _b = V(); _c = V(); _d = V(); _e = V(); _e2 = V(); _f = V(); _h = V(); _m = new THREE.Matrix4(); _q = new THREE.Quaternion(); _q2 = new THREE.Quaternion(); _eu = new THREE.Euler();
      _wx = V(); _wy = V(); _wz = V(); _wl = V(); _wn = V(); _wm = new THREE.Matrix4(); _wf = new THREE.Quaternion(); _wq = new THREE.Quaternion(); _wt = new THREE.Quaternion(); _ws = new THREE.Quaternion();
      // Set at the top of update() for the helpers it calls this frame: the camera an empty hand is kept in sight of
      // (null: none), the eye and the look; and, while hanging, the wall: its normal (nx, nz), the way along it to the
      // right (tx, tz) and the plane the holds stand in along the normal (null when not on a wall)
      this.view = { cam: null, eye: null, fwd: null };
      this.wallF = { nx: 0, nz: 0, tx: 0, tz: 0, plane: -1e9 }; this.face = null;
      this._room = { v: 0, need: 0, out: 0 }; this._pk = V(); this._pv = V(); this._pq = V(); this._pc = V(); this._pd = V(); this._pm = V(); this._av = V(); this._asb = V(); this._ae = V(); this._af = V(); this._ac = V(); this._apl = V(); this._apo = V(); this._abs = []; this._aw = V();
      this.U = U;
      this.mats = {
        skin: skinMaterial(U, 1),
        arm: skinMaterial(U, 0.35),
        tape: new THREE.MeshStandardMaterial({ color: 0x9c8a6c, roughness: 0.97, metalness: 0.0, envMapIntensity: 0.3 }),
        cord: new THREE.MeshStandardMaterial({ color: 0x8a2e24, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.4 }),
        cloth: new THREE.MeshPhysicalMaterial({ color: 0x8e4630, roughness: 0.88, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 0.5, sheen: 1, sheenRoughness: 0.5, sheenColor: 0xd8a080 }),
      };
      for (const k of ['tape', 'cord']) { this.mats[k].onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U); }; this.mats[k].customProgramCacheKey = () => 'pa-plain'; }
      this.mats.cloth.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U); };
      this.mats.cloth.customProgramCacheKey = () => 'pa-cloth';
      this.hands = [new Hand(-1, this.mats), new Hand(1, this.mats)];
      this.root = new THREE.Group();
      for (const h of this.hands) this.root.add(h.group);
      scene.add(this.root);
      this.wall = { x: 0, y: 0, z: 0, nx: 0, nz: 1, cls: 2, two: false, roomy: false };
      this.armO = { w: null, dt: 0, ext: 0, elbowBack: 0, body: null, held: false };
      this.eLast = V(); this.eD = V(); this.eV = V(); this.eA = V(); this.eInit = false;
      this.runPhase = 0; this.breath = 0; this.wasGround = true; this.lastVy = 0; this.brace = 0; this.hop = 0;
      this.bf = V(); this.br = V(); this.S = [V(), V()]; this.zAxis = V(0, 0, 1);
    }

    fog(fn) { for (const k in this.mats) fn(this.mats[k]); }

    // A hand on an edge is turned to suit the arm it is on. lean: 0 flat against the face below the edge, fingers up
    // … pi/2 lying on the top behind it, fingers in (below 0 the fingers tip out from the face: a hand not yet on).
    // roll turns the fingers along the edge, away from where the forearm comes from.
    edgeQuat(hold, lean, roll, out) {
      const nx = hold.nx, nz = hold.nz, tx = nz, tz = -nx, cl = Math.cos(lean), sl = Math.sin(lean), cr = Math.cos(roll), sr = Math.sin(roll);
      _d.set(nx * sl * cr + tx * sr, -cl * cr, nz * sl * cr + tz * sr); // z: back along the fingers
      _b.set(nx * cl, sl, nz * cl); // y: the back of the hand
      _c.crossVectors(_b, _d);
      return out.setFromRotationMatrix(_m.makeBasis(_c, _b, _d));
    }
    // is there a top behind this edge that a whole hand can lie on? (worked out once for each)
    roomy(hold) {
      if (hold.roomy === undefined) {
        const w = this.w, nx = hold.nx, nz = hold.nz;
        hold.roomy = hold.cls === 2 && !!w && w.raycast(hold.x - nx * 0.004, hold.y + 0.03, hold.z - nz * 0.004, -nx * 0.19, 0, -nz * 0.19) > 1 &&
          w.raycast(hold.x - nx * 0.15, hold.y + 0.04, hold.z - nz * 0.15, 0, -0.07, 0) <= 1;
      }
      return hold.roomy;
    }
    // how far a hand leaning that much over the edge has gone from hooking it to lying on the top
    flat(hold, lean) { return lean > 1.0 && this.roomy(hold) ? smoothstep(1.0, 1.5, lean) : 0; }
    // the lean and roll that put the hand in line with a forearm lying along f (elbow to wrist)
    leanFor(hold, f, most) {
      return clamp(Math.atan2(-(f.x * hold.nx + f.z * hold.nz), f.y) * 0.88, 0, most === undefined ? (this.roomy(hold) ? Math.PI / 2 : 1.2) : most);
    }
    rollFor(hold, f) { return clamp(-Math.asin(clamp(f.x * hold.nz - f.z * hold.nx, -1, 1)) * 0.85, -0.62, 0.62); }
    // the fingers for an edge, on a hand leaning that far over it: what lies on the top goes on lying on it
    gripPose(H, hold, lean) {
      const base = POSES[gripName(hold)], p = H.gp, j = hold.cls === 2 ? 0 : 1, n = hold.two ? 2 : 4, a = Math.max(0, lean);
      p.set(base);
      for (let f = 0; f < n; f++) p[f * 4 + j] = Math.max(j ? 0.06 : -0.04, base[f * 4 + j] - a);
      return p;
    }
    // wrist position that puts the gripping joint of that pose on the edge, for a hand turned to quat
    edgePos(H, hold, lean, quat, pose, out) {
      const nx = hold.nx, nz = hold.nz, tx = nz, tz = -nx;
      const ref = hold.cls === 2 ? 0 : hold.cls === 1 ? 1 : 2;
      const gOut = ref === 0 ? 0.008 : ref === 1 ? 0.004 : 0.002, gUp = 0.0105;
      const lat = hold.two ? 0.018 * H.side : 0; // two-finger pockets sit under index and middle
      contactLocal(pose, ref, _a).applyQuaternion(quat);
      out.set(hold.x + nx * gOut + tx * lat - _a.x, hold.y + gUp - _a.y, hold.z + nz * gOut + tz * lat - _a.z);
      // A planted hand pivots about the same joint, including when the
      // elbow comes over. Only a scrambling palm can move onto the top.
      if (hold.held || hold === H.anchor || hold === H.rhold) return out;
      const k = this.flat(hold, lean);
      if (k > 0.001) {
        // lying on top: the palm on the rock behind the edge
        _a.set(0, 0, -0.05).applyQuaternion(quat);
        _b.set(hold.x - nx * 0.035 + tx * lat - _a.x, hold.y + 0.016 - _a.y, hold.z - nz * 0.035 + tz * lat - _a.z);
        out.lerp(_b, k);
      }
      return out;
    }
    // which way the forearm of this hand would come to an edge: as it lies now, or else from the shoulder
    comes(H, hold, S) {
      if (H.init && H.fdOK) return H.fd;
      return _h.set(hold.x - S.x, hold.y - S.y, hold.z - S.z).normalize();
    }
    // ---- the arm from a shoulder to the hand. S comes in as where the chest puts the shoulder and goes out as where
    // it is (see shrug). The bones keep their length, so a hand out of reach is brought back to where the arm ends:
    // it is the body that goes to a hold (body.js), never the arm that grows. The elbow swings to where the rock, the
    // chest and the wrist let it lie, and the hand is turned (toward Qt) no further than a wrist turns.
    arm(H, i, S, Qt, o) {
      const s = H.side, W = H.pos, bf = this.bf, br = this.br, v = this._av;
      const over = smoothstep(0.05, 0.55, W.y - S.y);
      let d = shrug(S, W, bf, br, s, v);
      if (d < 1e-5) { v.copy(bf); d = 1; }
      if (d > REACH) W.copy(S).addScaledVector(v, REACH / d);
      else if (d < FOLD) W.copy(S).addScaledVector(v, FOLD / d);
      d = v.copy(W).sub(S).length();
      const dir = v.multiplyScalar(1 / d);
      const a0 = (UPPER * UPPER - FORE * FORE + d * d) / (2 * d), hgt = Math.sqrt(Math.max(0, UPPER * UPPER - a0 * a0));
      // the elbow hangs down and out, flares as the hand goes overhead, and bends back on an arm at the side
      const eb = (o.elbowBack || 0) * (1 - over), out = (0.75 + 0.3 * over) * (1 - 0.7 * eb), dn = (-0.85 + 0.3 * over) * (1 - 0.75 * eb), bk = 0.25 + 0.75 * eb;
      const P0 = H.pole.set(br.x * s * out - bf.x * bk, dn, br.z * s * out - bf.z * bk);
      P0.addScaledVector(dir, -P0.dot(dir));
      if (P0.lengthSq() < 1e-6) { P0.set(br.x * s, 0, br.z * s); P0.addScaledVector(dir, -P0.dot(dir)); }
      P0.normalize();
      H.a0 = a0; H.hgt = hgt;
      // where it may swing to, round the line from shoulder to wrist
      const w = o.w, ext = o.ext || WRIST.ext, B = o.body, bs = this._abs;
      if (w) w.query(Math.min(S.x, W.x) - 0.36, Math.min(S.y, W.y) - 0.36, Math.min(S.z, W.z) - 0.36, Math.max(S.x, W.x) + 0.36, Math.max(S.y, W.y) + 0.36, Math.max(S.z, W.z) + 0.36, bs); else bs.length = 0;
      const E = this._ae, f = this._af, c = this._ac, P = this._apl;
      const cost = (a) => {
        this.elbow(H, S, W, dir, a, E, f, c);
        let k = B ? 45 * Math.pow(PA.Joints.armFit(S, E, W, B.chest0, s, UPPER, FORE, true).over, 1.5) : 0;
        k += 5 * wristStrain(Qt, f, c, s, ext, 0.72) + 0.06 * a * a + 0.22 * (a - H.elbowA) * (a - H.elbowA);
        // (an elbow does not ride up above the shoulder, out to the side, unless the hand goes up overhead)
        k += ELBOW_UP * Math.max(0, E.y - S.y + 0.04) * (1 - smoothstep(0.25, 0.6, W.y - S.y));
        // (with the hand up, the elbow goes forward to the rock and down rather than out to the side and up, where the
        // wrist does not pay for it: a climber's elbows are in, not winged)
        if (over > 0) k += over * (EL_OUT * Math.max(0, s * ((E.x - S.x) * br.x + (E.z - S.z) * br.z) - 0.03) + EL_DOWN * Math.max(0, E.y - S.y + 0.02));
        // (an elbow set down on a top stays there)
        if (o.elbowAt) k += 400 * o.elbowK * E.distanceToSquared(o.elbowAt);
        if (bs.length) k += 60 * (depthIn(bs, E.x, E.y, E.z, 0.055) + depthIn(bs, (E.x + W.x) / 2, (E.y + W.y) / 2, (E.z + W.z) / 2, 0.045) + depthIn(bs, (E.x + S.x) / 2, (E.y + S.y) / 2, (E.z + S.z) / 2, 0.05));
        if (B) {
          // not through the trunk (broad, and not as deep): the elbow and the middle of the forearm keep clear of it
          const R = B.right, K = B.back;
          for (let q = 0; q < 2; q++) {
            const px = q ? (E.x + W.x) / 2 : E.x, py = q ? (E.y + W.y) / 2 : E.y, pz = q ? (E.z + W.z) / 2 : E.z;
            P.copy(B.N).sub(B.P); const l2 = P.lengthSq() || 1e-6, t = clamp(((px - B.P.x) * P.x + (py - B.P.y) * P.y + (pz - B.P.z) * P.z) / l2, -0.12, 1);
            const qx = px - B.P.x - P.x * t, qy = py - B.P.y - P.y * t, qz = pz - B.P.z - P.z * t;
            const x = (qx * R.x + qy * R.y + qz * R.z) / ((q ? 0.19 : 0.205) * B.form.trunk), z = (qx * K.x + qy * K.y + qz * K.z) / ((q ? 0.13 : 0.145) * B.form.trunk), m = x * x + z * z;
            if (m < 1) k += 7 * (1 - Math.sqrt(m));
          }
        }
        return k;
      };
      let best = H.elbowA, bc = cost(best);
      for (const a of SWING) { const k = cost(a); if (k < bc - 1e-4) { bc = k; best = a; } }
      for (const da of [0.2, -0.2, 0.1, -0.1]) { const a = clamp(best + da, -2.2, 2.2), k = cost(a); if (k < bc - 1e-4) { bc = k; best = a; } }
      H.elbowA += (best - H.elbowA) * (H.armInit ? 1 - Math.exp(-16 * o.dt) : 1);
      H.armInit = true;
      this.elbow(H, S, W, dir, H.elbowA, E, f, c);
      // what the shoulder and the elbow will not do is not done: an empty hand stops where they stop. (One that holds
      // stays on its hold, the elbow where it is least against them; H.strain says how far past them that is)
      H.strain = 0;
      if (B) {
        const e1 = P.copy(E), w1 = this._aw.copy(W), o1 = PA.Joints.armFit(S, e1, w1, B.chest0, s, UPPER, FORE, o.held);
        H.strain = o1.over;
        if (!o.held && o1.off > 1e-4) {
          W.copy(w1); d = v.copy(W).sub(S).length(); dir.multiplyScalar(1 / Math.max(d, 1e-5));
          H.pole.copy(e1).sub(S).addScaledVector(dir, -_a.copy(e1).sub(S).dot(dir));
          if (H.pole.lengthSq() < 1e-8) H.pole.copy(P0); else H.pole.normalize();
          H.pole.applyAxisAngle(dir, -H.elbowA);
          H.a0 = (UPPER * UPPER - FORE * FORE + d * d) / (2 * d); H.hgt = Math.sqrt(Math.max(0, UPPER * UPPER - H.a0 * H.a0));
          this.elbow(H, S, W, dir, H.elbowA, E, f, c);
        }
      }
      H.over = wristClamp(H.quat, f, c, s, ext, H.turn, H.quat);
      H.turn = WA.sup;
      this.bones(H, i, S);
    }
    // the elbow swung by `a` round the line from the shoulder to the wrist: where it is, which way the forearm lies,
    // and which way it folds
    elbow(H, S, W, dir, a, E, f, c) {
      const P = this._apo.copy(H.pole);
      if (a) P.applyAxisAngle(dir, a);
      E.copy(S).addScaledVector(dir, H.a0).addScaledVector(P, H.hgt);
      f.copy(W).sub(E).normalize();
      c.copy(P).negate().addScaledVector(f, P.dot(f));
      if (c.lengthSq() < 1e-8) c.copy(P).negate();
      c.normalize();
    }
    // the bones laid from the shoulder to the hand where it is now, the elbow swung as it was last: the hand may have
    // been moved a little since (set back on its hold, or pushed out of the rock)
    bones(H, i, S) {
      const W = H.pos, v = this._av, E = H.E, f = H.fd;
      let d = v.copy(W).sub(S).length();
      if (d > REACH) { W.copy(S).addScaledVector(v, REACH / d); d = REACH; }
      else if (d < FOLD && d > 1e-5) { W.copy(S).addScaledVector(v, FOLD / d); d = FOLD; }
      v.copy(W).sub(S).multiplyScalar(1 / d);
      H.a0 = (UPPER * UPPER - FORE * FORE + d * d) / (2 * d); H.hgt = Math.sqrt(Math.max(0, UPPER * UPPER - H.a0 * H.a0));
      H.pole.addScaledVector(v, -H.pole.dot(v)).normalize();
      this.elbow(H, S, W, v, H.elbowA, E, f, H.cd);
      H.fdOK = true;
      H.upper.position.copy(S); H.upper.lookAt(E); H.upper.rotateY(Math.PI); // geometry runs along -Z
      // the forearm turns with the hand: its broad side is the hand's
      _wx.set(1, 0, 0).applyQuaternion(H.quat); _wz.copy(f).negate();
      _wx.addScaledVector(_wz, -_wx.dot(_wz));
      if (_wx.lengthSq() < 1e-6) _wx.copy(H.cd);
      _wx.normalize(); _wy.crossVectors(_wz, _wx);
      H.fore.position.copy(E); H.fore.quaternion.setFromRotationMatrix(_wm.makeBasis(_wx, _wy, _wz));
      H.hand.position.copy(W); H.hand.quaternion.copy(H.quat);
      this.S[i].copy(S);
    }

    // a hand whose fingers point along horizontal (ax, az) tipped up by th: palm down at 0, facing ahead at pi/2,
    // turned up beyond; roll lifts the thumb side
    palmQuat(ax, az, th, roll, out) {
      const ct = Math.cos(th), st = Math.sin(th);
      _d.set(-ax * ct, -st, -az * ct); // z: back along the fingers
      _b.set(-ax * st, ct, -az * st); // y: the back of the hand
      _c.crossVectors(_b, _d);
      _m.makeBasis(_c, _b, _d); out.setFromRotationMatrix(_m);
      return roll ? out.multiply(_q.setFromAxisAngle(this.zAxis, roll)) : out;
    }
    // a raised hand, curled a little: palm down with the fingers ahead at the shoulder's height; higher, the fingers
    // lift and the palm turns to face ahead, and then up
    raisedQuat(S, P, f, s, out) {
      let ax = P.x - S.x, az = P.z - S.z, l = Math.hypot(ax, az);
      if (l < 0.1) { ax = f.x; az = f.z; l = 1; }
      return this.palmQuat(ax / l, az / l, lerp(0.12, 1.9, smoothstep(-0.12, 0.55, P.y - S.y)), -s * 0.35, out);
    }
    // a hand at the end of a hanging arm: fingers down, or ahead as the arm swings forward or bends; palm to the thigh
    hangQuat(f, r, s, a, out) {
      _d.set(-f.x * Math.sin(a), Math.cos(a), -f.z * Math.sin(a));
      _b.set(r.x * s, 0, r.z * s);
      _c.crossVectors(_b, _d).normalize(); _b.crossVectors(_d, _c).normalize();
      _m.makeBasis(_c, _b, _d);
      return out.setFromRotationMatrix(_m);
    }
    // the arm down at the side: swinging against the stride at a walk, bent and pumping at a run
    lowered(S, f, r, s, sp, run, ph, crouch, brace, tp, tq) {
      const walkK = smoothstep(0.2, 2.2, sp), sw = -Math.cos(2 * Math.PI * (ph + (s > 0 ? 0.5 : 0)));
      // (standing, the arm hangs close by the side, the hand by the thigh a little ahead of the hip, the elbow a
      // little bent and back; walking, it swings a little either way of that)
      // (running, the forearms come up and in, the hands loose by the lower chest, swinging a little ahead and back)
      // (running, the elbows are bent square and driven back past the ribs, one and then the other; the hand comes up
      // before the breast, a little in, and goes back beside the hip)
      let F = lerp(0.05 + (sw > 0 ? 0.2 : 0.17) * sw * walkK, 0.12 + lerp(0.15, 0.2, runPart(sp)) * sw, run);
      let Dn = lerp(-0.578 + (sw > 0 ? 0.09 : 0.035) * Math.abs(sw) * walkK, -0.3 + 0.12 * sw, run);
      let Lt = lerp(0.03 - 0.03 * Math.max(0, sw) * walkK, 0.005 - 0.075 * sw, run), a = lerp(0.2 + 0.5 * sw * walkK, 1.55 + 0.5 * sw, run);
      // up a hill the arms pump, bent, driving the stride; down one they come out from the sides to keep the balance
      const up = this.slUp || 0, dn = this.slDn || 0;
      F += up * (0.06 + 0.07 * sw * walkK) + dn * 0.07; Dn += up * 0.07 + dn * 0.08; Lt += dn * 0.09; a += up * (0.35 + 0.25 * sw * walkK) + dn * 0.35;
      if (crouch) { F = lerp(F, 0.3, 0.75); Dn = lerp(Dn, -0.36, 0.75); Lt = 0.09; a = lerp(a, 1.2, 0.75); }
      tp.set(S.x + f.x * F + r.x * s * Lt, S.y + Dn, S.z + f.z * F + r.z * s * Lt);
      this.hangQuat(f, r, s, a, tq);
      if (run > 0.01 && !crouch) {
        // a running hand is not held on edge: the palm turns down and in toward the chest, the fingers loose across it
        const ix = f.x * 0.55 - r.x * s * 0.8, iz = f.z * 0.55 - r.z * s * 0.8, il = Math.hypot(ix, iz);
        tq.slerp(this.palmQuat(ix / il, iz / il, -0.3, -s * 0.5, _q2), run * 0.3);
      }
      if (brace > 0.01) {
        // a landing brings the hands up in front, palms down, to steady it
        tp.lerp(_f.set(S.x + f.x * 0.34 + r.x * s * 0.1, S.y - 0.24, S.z + f.z * 0.34 + r.z * s * 0.1), brace);
        tq.slerp(this.raisedQuat(S, _f, f, s, _q2), brace);
      }
    }
    // how far out to its own side of the head (along the body's right, this.br) a point p is (out), and how far out
    // it must be not to be by the head (need): beside it, in front of it or on top of it, it must be HEAD_CLEAR out;
    // well below it, or well above it (reaching up past it), it may be anywhere. v: how far over the head it is
    headRoom(B, p, s) {
      const hp = B ? B.head.position : this.view.eye, v = p.y - hp.y, R = this._room;
      R.v = v; R.need = HEAD_CLEAR * smoothstep(-0.36, -0.2, v) * (1 - smoothstep(0.4, 0.6, v));
      R.out = s * ((p.x - hp.x) * this.br.x + (p.z - hp.z) * this.br.z);
      return R;
    }
    // an empty hand never waits by the head: one that would be beside it, in front of it or on top of it waits
    // instead out to its own side of it
    clearHead(B, S, s, tp) {
      const { need, out } = this.headRoom(B, tp, s), rx = this.br.x, rz = this.br.z;
      if (out >= need) return;
      tp.x += rx * s * (need - out); tp.z += rz * s * (need - out);
      // and where the arm reaches: out of reach it waits nearer the body (not nearer the head), or failing that lower
      const R = REACH - 0.01, dx = tp.x - S.x, dy = tp.y - S.y, dz = tp.z - S.z, lat = dx * rx + dz * rz, fx = dx - rx * lat, fz = dz - rz * lat;
      const fl = Math.hypot(fx, fz), d2 = lat * lat + dy * dy;
      if (d2 + fl * fl <= R * R) return;
      if (d2 < R * R) { const k = Math.sqrt(R * R - d2) / fl; tp.x = S.x + rx * lat + fx * k; tp.z = S.z + rz * lat + fz * k; return; }
      tp.x = S.x + rx * lat; tp.z = S.z + rz * lat; tp.y = S.y + Math.sign(dy) * Math.sqrt(Math.max(0, R * R - lat * lat));
    }
    // An empty hand out of sight is brought just inside the view, low on its own side, so that a hand let go of out
    // of sight is seen to be free: where a shoulder can put it, no nearer the rock (this.face) than where it was and not
    // by the head. It stays below the head (HEAD_LOW) unless the climber is reading the next move (H.stageK, 0 to 1):
    // then, as a climber stages the free hand while looking up for the next hold, it may come up beside the head, out
    // to its own side and as far as STAGE over it, which from a face this close to the rock is the only place it can
    // be seen looking up. Where there is no such place (looking away, or up with nothing to go for) it stays put.
    // Once brought in, it stays where it was brought (with the shoulder) while the view moves, as a hand does, until
    // it would leave the view, or where it rests comes into view, and is only then looked for again; a place lost is
    // held a moment before the hand goes back to rest. tq: the turn the hand will have, to find its knuckles by.
    inSight(H, B, S, s, tp, tq) {
      const cam = this.view.cam, pk = H.peek || (H.peek = { on: false, off: V(), lost: 0 });
      if (!cam) { pk.on = false; return; }
      const P = cam.position, kn = this._pk.set(0, 0, -KNUCKLE).applyQuaternion(tq);
      const seen = (x, lim) => {
        const v = this._pv.copy(x).add(kn).project(cam);
        return v.z > -1 && v.z < 1 && Math.abs(v.x) < lim && Math.abs(v.y) < lim;
      };
      if (seen(tp, PEEK * 0.85)) { pk.on = false; return; }
      const F = this.face, nx = F ? F.nx : 0, nz = F ? F.nz : 0, n0 = tp.x * nx + tp.z * nz;
      const top = lerp(-HEAD_LOW, STAGE, H.stageK || 0);
      // (a place it may be: in reach, no nearer the rock, not by the head nor over it further than top)
      const fits = (C, slack) => {
        if (C.distanceTo(S) > REACH * 0.97 + slack || C.x * nx + C.z * nz < n0 - 0.02 - slack) return false;
        const R = this.headRoom(B, C, s);
        return R.out >= R.need - slack && R.v <= top + slack && (R.v <= -HEAD_LOW + slack || R.out >= HEAD_CLEAR - slack);
      };
      const M = this._pm;
      if (pk.on) {
        M.copy(S).add(pk.off);
        if (seen(M, PEEK_KEEP) && fits(M, 0.03)) { tp.copy(M); pk.lost = 0; return; }
      }
      // Q: on a line of sight through the low or outer edge of the view on its side, as near where it was as can be
      const Q = this._pq, C = this._pc, dir = this._pd;
      let best = Infinity;
      for (const [x, y] of SIGHT) {
        dir.set(s * x, y, 0.5).unproject(cam).sub(P).normalize();
        for (let d = 0.2; d <= 1.2; d += 0.05) {
          C.copy(P).addScaledVector(dir, d);
          if (!fits(C, 0)) continue;
          const k = C.distanceTo(tp);
          if (k < best) { best = k; Q.copy(C); }
        }
      }
      if (best === Infinity) {
        // (nowhere now, only because the view moved: where it was, for a moment, so a glance does not drop it)
        if (pk.on && (pk.lost += this.dt) < 0.3 && fits(M.copy(S).add(pk.off), 0.03)) { tp.copy(M); return; }
        pk.on = false; return;
      }
      // and from there back toward where it was, to the edge of the view
      let lo = 0, hi = 1;
      for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; if (seen(M.copy(tp).lerp(Q, m), PEEK)) hi = m; else lo = m; }
      tp.lerp(Q, hi);
      pk.on = true; pk.lost = 0; pk.off.copy(tp).sub(S);
    }
    // the point P kept between the body and the rock of the wall (this.face): no nearer the rock than lo along its
    // normal, and never further out than the chest
    offFace(S, lo, P) {
      const F = this.face, sn = S.x * F.nx + S.z * F.nz, an = P.x * F.nx + P.z * F.nz, hi = sn - CHEST, cn = clamp(an, Math.min(lo, hi), hi) - an;
      P.x += F.nx * cn; P.z += F.nz * cn;
    }
    // the wrist a hand's length short of this.wall (a spot on the rock, with its normal), the fingers to it: turned as
    // a hand coming from the shoulder S would be, leaning lean further back
    wristShort(H, S, lean, tp, tq) {
      const W = this.wall, f = this.comes(H, W, S);
      this.edgeQuat(W, this.leanFor(W, f, 1.0) + lean, this.rollFor(W, f), tq);
      _a.set(0, 0, HAND_LEN).applyQuaternion(tq);
      tp.set(W.x + _a.x, W.y + _a.y, W.z + _a.z);
    }
    // an empty hand sent for something with nothing there to take: not held out at arm's length but up by the
    // shoulder, before it and a little toward where you look, the elbow bent, the palm turned in and the fingers up
    // and loosely curled, as if deciding where to put it. Off the rock if on a wall (this.face); kept clear of the head
    ready(H, B, S, s, tp, tq) {
      const f = this.bf, r = this.br, look = this.view.fwd, sway = Math.sin(this.breath * 1.1 + s * 2);
      tp.set(S.x + f.x * 0.22 - r.x * s * 0.02 + look.x * 0.06, S.y - 0.06 + look.y * 0.04 + sway * 0.008, S.z + f.z * 0.22 - r.z * s * 0.02 + look.z * 0.06);
      if (this.face) this.offFace(S, this.face.plane + OFF_HOLDS, tp);
      this.clearHead(B, S, s, tp);
      this.palmQuat(f.x, f.z, 1.0, -s * 0.7, tq);
      H.aim(POSES.ready, POSES.relaxed, 0.55 + 0.1 * sway);
    }
    // An empty hand sent for something out of its reach goes for it all the same: out along the look as far as the arm
    // is long, the fingers spread; is held there, straining, a moment; and comes up short, and the arm drops and swings
    // from the shoulder before it is brought back up, ready. Returns false once that is over (H.tryT: how long since it
    // was sent, or, over LIMP, since it lost a hold it could not keep)
    tryFor(H, B, S, s, dt, time, tp, tq) {
      const t = (H.tryT += dt), look = this.view.fwd, f = this.bf, r = this.br;
      if (t > LIMP + 1.15 || !B) return false;
      if (t < LIMP) {
        const k = smoothstep(0, 0.26, t);
        // (toward what is looked at, but in front of the body and on its own side)
        _f.copy(look); const d = _f.x * f.x + _f.z * f.z, l = s * (_f.x * r.x + _f.z * r.z);
        if (d < 0.25) _f.addScaledVector(f, 0.25 - d);
        if (l < -0.15) _f.addScaledVector(r, s * (-0.15 - l));
        _f.normalize();
        const shake = smoothstep(0.24, LIMP, t) * 0.012;
        tp.copy(S).addScaledVector(_f, lerp(0.42, REACH + 0.05, k));
        tp.x += shake * PA.noise1(time * 23); tp.y += 0.03 * k + shake * PA.noise1(time * 27 + 4); tp.z += shake * PA.noise1(time * 21 + 9);
        const h = Math.hypot(_f.x, _f.z) || 1;
        this.palmQuat(_f.x / h, _f.z / h, Math.atan2(_f.y, h) + 0.25, -s * 0.15, tq);
        H.aim(POSES.reach, POSES.open, 0.4 * k);
      } else {
        tp.copy(S).addScaledVector(r, s * 0.05).addScaledVector(f, 0.03); tp.y -= 0.572;
        this.hangQuat(f, r, s, 0.12, tq);
        H.aim(POSES.loose, POSES.relaxed, 0.5);
      }
      return true;
    }
    // an empty hand at rest on the wall (this.face): by the rock a little below and out from its shoulder, the fingers
    // toward it, ready to go; and every few seconds down behind the hip into the chalk bag on the belt, and back
    rest(H, B, S, s, time, dt, tp, tq) {
      const w = this.w, F = this.face, y = S.y - 0.16, lx = S.x + F.tx * s * 0.2, lz = S.z + F.tz * s * 0.2;
      // the rock there, between the body and the holds
      const sn = S.x * F.nx + S.z * F.nz, t = w ? w.raycast(lx + F.nx * 0.1, y, lz + F.nz * 0.1, -F.nx, 0, -F.nz) : 9;
      const an = t <= 1 ? sn + 0.1 - t + 0.05 : F.plane > -1e8 ? F.plane + OFF_HOLDS : sn - 0.3, W = this.wall;
      W.x = lx + F.nx * (an - sn); W.y = y; W.z = lz + F.nz * (an - sn); W.nx = F.nx; W.nz = F.nz;
      this.offFace(S, an, W);
      this.wristShort(H, S, 0.15, tp, tq);
      tp.y += Math.sin(this.breath * 1.2 + s) * 0.006;
      this.inSight(H, B, S, s, tp, tq);
      // the chalk bag: from a second or two of rest, for two seconds in every six; not while staged for a move
      const t0 = s > 0 ? 1.9 : 1.2, want = B && H.restT > t0 && (H.restT - t0) % 6 < 2 && (H.stageK || 0) < 0.3 ? 1 : 0;
      H.chalk = (H.chalk || 0) + (want - (H.chalk || 0)) * (1 - Math.exp(-5 * dt));
      if (H.chalk < 1e-3) { H.aim(POSES.ready, POSES.relaxed, 0.5); return; }
      // the wrist above the bag's mouth, the fingers down into it, the palm to the back; dipping
      const Pq = B.pelvis.quaternion;
      _b.set(0.035 - s * 0.02, 0.2 + 0.02 * Math.sin(time * 9 + s), 0.17).applyQuaternion(Pq).add(B.pelvis.position);
      _c.set(0, 0, 1).applyQuaternion(Pq); _c.y = 0; if (_c.lengthSq() < 1e-6) _c.set(-F.nx, 0, -F.nz); _c.normalize();
      _d.set(0, 1, 0); _e2.crossVectors(_c, _d).normalize();
      _m.makeBasis(_e2, _c, _d); _q2.setFromRotationMatrix(_m);
      const k = smoothstep(0, 1, H.chalk);
      tp.lerp(_b, k); tq.slerp(_q2, k);
      H.aim(POSES.ready, POSES.loose, k);
    }
    // on rock too steep to walk upright, the hands go to it ahead, one at a time, each staying put until the body has
    // gone past it: onto the lip of a step in reach, the palm on its top and the fingers over it, or else flat on the
    // slope. A hand on its way lifts up and over and comes down onto the rock. Writes the wrist and turn to outPos and
    // outQuat; false if there is nothing to touch.
    plant(H, i, S, f, r, s, w, footY, dt, outPos, outQuat) {
      const P = H.plant || (H.plant = { x: 0, y: 0, z: 0, ok: false, t: 1, dur: 0.25, from: V(), sl: 0, lip: null, arc: 0.08 });
      const O = this.hands[1 - i].plant, reach = 0.69;
      const ahead = P.ok ? (P.x - S.x) * f.x + (P.z - S.z) * f.z : -1, far = P.ok ? Math.hypot(P.x - S.x, P.y - S.y, P.z - S.z) : 9;
      if ((ahead < 0.03 || far > reach + 0.06) && P.t >= 1 && !(O && O.ok && O.t < 1)) {
        P.ok = false; P.lip = null;
        const ox = O && O.ok ? O.x : 1e9, oz = O && O.ok ? O.z : 1e9;
        // the lane this hand reaches along: ahead of its shoulder, a little to its own side
        const lx = S.x + f.x * 0.42 + r.x * s * 0.12, lz = S.z + f.z * 0.42 + r.z * s * 0.12;
        let best = 1e9;
        for (const L of w.ledgesNear(lx, lz, 0.6, this._ls || (this._ls = []), footY + 0.06, S.y + 0.3)) {
          if (L.nx * f.x + L.nz * f.z > -0.45 || L.y < footY + 0.06 || L.y > S.y + 0.3 || L.hi - L.lo < 0.1) continue;
          const t = clamp(L.alongZ ? lz : lx, L.lo + 0.05, L.hi - 0.05), px = L.alongZ ? L.e : t, pz = L.alongZ ? t : L.e;
          const dx = px - S.x, dz = pz - S.z, a = dx * f.x + dz * f.z, lat = (dx * r.x + dz * r.z) * s;
          if (a < 0.1 || a > 0.75 || lat < -0.14 || lat > 0.45 || Math.hypot(dx, L.y - S.y, dz) > reach) continue;
          if (Math.hypot(px - ox, pz - oz) < 0.17) continue;
          const sc = Math.abs(a - 0.42) + Math.abs(lat - 0.12) * 1.4 + Math.abs(L.y - (S.y - 0.3)) * 0.5;
          if (sc < best) { best = sc; P.lip = { x: px, y: L.y, z: pz, nx: L.nx, nz: L.nz, cls: L.cls, two: false }; }
        }
        if (P.lip) { P.x = P.lip.x; P.y = P.lip.y; P.z = P.lip.z; P.sl = 0; P.ok = true; }
        else for (let d = 0.3; d <= 0.95; d += 0.13) {
          const x = S.x + f.x * d + r.x * s * 0.1, z = S.z + f.z * d + r.z * s * 0.1;
          if (Math.hypot(x - ox, z - oz) < 0.15) continue;
          const t = w.raycast(x, S.y + 0.1, z, 0, -1.0, 0);
          if (t > 1 || t < 1e-4) continue;
          const y = S.y + 0.1 - t;
          if (Math.hypot(d, S.y - y) > reach) continue;
          // the slope there, from a second look a little further on
          const t2 = w.raycast(x + f.x * 0.14, S.y + 0.3, z + f.z * 0.14, 0, -1.2, 0);
          P.sl = t2 <= 1 && t2 > 1e-4 ? clamp((S.y + 0.3 - 1.2 * t2 - y) / 0.14, -0.4, 2.5) : 0;
          P.x = x; P.y = y; P.z = z; P.ok = true;
          break;
        }
        if (P.ok) {
          P.t = 0; P.from.copy(H.pos);
          const d = Math.hypot(P.x - H.pos.x, P.y - H.pos.y, P.z - H.pos.z);
          P.dur = clamp(0.15 + d * 0.32, 0.17, 0.32);
          P.arc = 0.05 + 0.08 * Math.min(1, d * 2) + Math.max(0, P.y - H.pos.y) * 0.35;
        }
      }
      if (!P.ok) return false;
      if (P.lip) {
        // on the lip of the step as the arm comes to it: hooked over it from below, or the palm on its top with the
        // heel of the hand at the lip
        const f = this.comes(H, P.lip, S), lean = this.leanFor(P.lip, f), m = this.flat(P.lip, lean);
        P.pose = m > 0.4 ? POSES.flat : this.gripPose(H, P.lip, lean);
        this.edgeQuat(P.lip, lean, this.rollFor(P.lip, f) * 0.5, outQuat);
        this.edgePos(H, P.lip, lean, outQuat, P.pose, outPos);
        outPos.x -= P.lip.nx * 0.03 * m; outPos.z -= P.lip.nz * 0.03 * m; outPos.y += 0.006;
      } else {
        const th = Math.atan(P.sl) * 0.85, ct = Math.cos(th), st = Math.sin(th);
        P.pose = POSES.flat;
        // the wrist behind the heel of the palm, the palm flat on the rock
        outPos.set(P.x - f.x * ct * 0.055 - f.x * st * 0.026, P.y + ct * 0.026 - st * 0.055, P.z - f.z * ct * 0.055 - f.z * st * 0.026);
        this.palmQuat(f.x, f.z, th, 0, outQuat);
      }
      if (P.t < 1) {
        // up and over, and down onto it: the height comes early, the distance late, then the last of the drop
        P.t = Math.min(1, P.t + dt / P.dur);
        const t = P.t, uh = t * t * (3 - 2 * t), uv = 1 - (1 - t) * (1 - t);
        outPos.x = P.from.x + (outPos.x - P.from.x) * uh;
        outPos.z = P.from.z + (outPos.z - P.from.z) * uh;
        outPos.y = P.from.y + (outPos.y - P.from.y) * uv + P.arc * Math.sin(Math.PI * Math.pow(t, 0.8));
        if (P.t >= 1) { H.stagger(0.012); H.squeeze = 0.6; }
      }
      return true;
    }

    // the hand kept out of the rock (k: how much of the way); what speed it had into the rock is lost
    keepOut(w, H, k) {
      if (!w || k <= 0.001) return 0;
      const v = this._ko || (this._ko = V()), T = this._kt || (this._kt = V());
      T.set(0, 0, 0);
      for (let it = 0; it < 2; it++) for (const [x, y, z, r] of HAND_PTS) {
        v.set(x, y, z).applyQuaternion(H.quat).add(H.pos);
        const ox = v.x, oy = v.y, oz = v.z;
        if (!unclip(w, v, r)) continue;
        const dx = (v.x - ox) * k, dy = (v.y - oy) * k, dz = (v.z - oz) * k;
        H.pos.x += dx; H.pos.y += dy; H.pos.z += dz; T.x += dx; T.y += dy; T.z += dz;
      }
      const l = T.length();
      if (l > 1e-6) { T.multiplyScalar(1 / l); const n = H.vel.dot(T); if (n < 0) H.vel.addScaledVector(T, -n); }
      return l;
    }

    update(dt, c) {
      // c: { player, eye:Vector3, yaw, pitch, bodyYaw, alpha, time, fwd:Vector3, visible, cam (the camera, if any) }
      const pl = c.player, time = c.time;
      this.w = pl.world; this.dt = dt; this.view.cam = c.cam || null; this.view.eye = c.eye; this.view.fwd = c.fwd;
      this.root.visible = c.visible !== false;
      const cy = Math.cos(c.bodyYaw), sy = Math.sin(c.bodyYaw);
      const cyl = Math.cos(c.yaw), syl = Math.sin(c.yaw);
      const sp = Math.hypot(pl.vel.x, pl.vel.z), vy = pl.vel.y;
      const grounded = pl.onGround && pl.mode === 'loco', hang = pl.mode === 'hang';
      if (grounded) this.runPhase += dt * (2.2 + sp * 0.95) * (sp > 0.3 ? 1 : 0);
      this.breath += dt;
      const tremor = hang ? Math.max(pl.stamina < 0.32 ? (0.32 - pl.stamina) * 0.5 : 0, 0.14 * smoothstep(0.2, 1, pl.tire || 0)) : 0; // (the faster it tires, the more the fingers shake)
      const slip = hang ? smoothstep(0.3, 0.03, pl.stamina) : 0; // tired fingers uncurl, with the grip still pinned
      this.U.uGlow.value = lerp(this.U.uGlow.value, (0.06 + 0.94 * pl.stamina) * (0.88 + 0.12 * PA.noise1(time * 7.0)), 1 - Math.exp(-4 * dt));

      // arms take a landing and drive a jump
      if (grounded && !this.wasGround && this.lastVy < -3) this.brace = Math.max(this.brace, clamp(-this.lastVy / 13, 0, 1));
      if (!grounded && this.wasGround && pl.mode === 'loco' && vy > 3) this.hop = 1;
      this.wasGround = grounded; this.lastVy = vy;
      // free hands ride with the body (their springs work in its frame), and feel its changes of speed
      const eD = this.eD.copy(c.eye).sub(this.eLast), eA = this.eA.set(0, 0, 0);
      this.eLast.copy(c.eye);
      if (!this.eInit || eD.lengthSq() > 1) { eD.set(0, 0, 0); this.eV.set(0, 0, 0); this.eInit = true; }
      else if (dt > 1e-5) { _a.copy(eD).multiplyScalar(1 / dt); eA.copy(_a).sub(this.eV); this.eV.copy(_a); const l = eA.length(); if (l > 9) eA.multiplyScalar(9 / l); }
      this.brace *= Math.exp(-4.5 * dt); this.hop *= Math.exp(-5 * dt);
      const brace = this.brace, roll = grounded && pl.rollT > 0 ? smoothstep(0, 0.12, pl.rollT) : 0;

      // the wall being climbed: its normal, and the plane the holds stand proud of
      const wnx = pl.hn.x, wnz = pl.hn.z, wtx = wnz, wtz = -wnx;
      let plane = -1e9;
      for (const h of pl.hands) if (h.state !== 'free' && h.hold) plane = Math.max(plane, h.hold.x * wnx + h.hold.z * wnz);
      if (hang) { const F = this.wallF; F.nx = wnx; F.nz = wnz; F.tx = wtx; F.tz = wtz; F.plane = plane; this.face = F; } else this.face = null;

      const B = c.body, bf = this.bf.set(-sy, 0, -cy), br = this.br.set(cy, 0, -sy), dead = pl.mode === 'dead';
      const scr = B && grounded && !pl.sliding && roll === 0 ? B.scramble : 0;
      this.slUp = B && grounded ? B.up_ : 0; this.slDn = B && grounded ? B.dn_ : 0;
      // steep enough to bend into, not steep enough for the hands to go to the rock: a hand on each thigh, pushing
      const thighK = B && grounded && !pl.sliding && !pl.crouched && roll === 0 ? smoothstep(0.45, 0.9, B.up_) * (1 - smoothstep(0.02, 0.25, scr)) * (1 - B.runK) : 0;
      const gait = B ? B.phase : this.runPhase / (Math.PI * 2);
      let scrTw = 0;
      for (let i = 0; i < 2; i++) {
        const H = this.hands[i], h = pl.hands[i], s = H.side;
        // shoulder in world: the body's (as it stood, if it has fallen: the whole arm is tipped over with it below)
        const S = B ? _e.copy(B.tipped ? B.shRaw[i] : B.sh[i]) : _e.set(c.eye.x + cy * s * 0.26 + sy * 0.13, c.eye.y - 0.36, c.eye.z - sy * s * 0.26 + cy * 0.13);
        let lip = null, rolling = false;
        let om = 18, pom = 26, qRate = 14, pinned = false, life = 0, carry = 1, elbowBack = 0, clear = 1, ext = WRIST.ext, held = null, come = 0;
        const tp = H.tpos, tq = H.tquat;
        const view = (x, y, z) => { // offset in the yaw frame of the camera: +x right, +y up, -z ahead
          tp.set(c.eye.x + cyl * x + syl * z, c.eye.y + y, c.eye.z - syl * x + cyl * z);
        };
        const baseQuat = (rollA, pitch, yawOff) => { tq.setFromEuler(_eu.set(pitch, c.yaw + yawOff, rollA, 'YXZ')); };
        if (H.lastState === 'grip' && h.state !== 'grip') H.stagger(0.014, true);
        if (h.missT !== undefined && h.missT !== H.missT) { H.missT = h.missT; H.tryT = LIMP; } // (a hold lost that the arm could not be on)
        if (h.state !== 'free') H.tryT = 9; else if (h.armed && !H.wasArmed) H.tryT = 0;
        H.wasArmed = h.armed && h.state === 'free';
        // (how long it has rested counts from when it was last let go, and where it was kept in sight is forgotten)
        if (h.state !== 'free') { H.restT = 0; if (H.peek) H.peek.on = false; }
        if (!scr && H.plant) H.plant.ok = false;

        if (h.state === 'grip' && h.hold) {
          const o = h.hold;
          // Choose the grasp once. The shoulder, elbow and finally the wrist take
          // the strain. Turning the view never sends the palm to a new position.
          if (H.anchor !== o || H.seq !== h.seq) {
            H.seq = h.seq; H.anchor = o;
            const f = this.comes(H, o, S);
            H.lean = this.leanFor(o, f); H.roll = this.rollFor(o, f);
            H.stagger(0.022); H.squeeze = 1;
            this.edgeQuat(o, H.lean, H.roll, H.quat);
          }
          this.edgeQuat(o, H.lean, H.roll, tq);
          const gp = this.gripPose(H, o, H.lean), t = H.aim(gp);
          if (slip && H.lean <= 0.8) for (let q = 0; q < 4; q++) { t[q * 4 + 1] -= slip * 0.2; t[q * 4 + 2] += slip * 0.22; }
          H.vel.set(0, 0, 0);
          H.squeeze = Math.max(H.squeeze, 0.45 * (pl.heave || 0) + 0.35 * (pl.tire || 0));
          come = 1; pom = 34; pinned = true; held = o;
          const press = smoothstep(0.25, 0.8, pl.lift || 0);
          ext = lerp(ext, WRIST.lift, press); elbowBack = press;
          if (h.elbow) {
            // Rest the forearm beside the hand, without dragging the hand
            // a forearm's length over the edge after it.
            this.armO.elbowAt = (this._elbAt || (this._elbAt = V())).set(o.x + o.nz * s * 0.22 + o.nx * 0.1, o.y + 0.055, o.z - o.nx * s * 0.22 + o.nz * 0.1);
            this.armO.elbowK = 0.35;
          }
        } else if (h.state === 'reach' && h.hold) {
          // off the wall, across, and down onto the edge from just above it; lands on the tick the grip does
          const o = h.hold, f = this.comes(H, o, S), lean = this.leanFor(o, f), roll = this.rollFor(o, f), flat = this.flat(o, lean);
          const u = clamp((h.rt + c.alpha / 120) / h.rdur, 0, 1);
          const bump = Math.sin(u * Math.PI), late = Math.sin(Math.PI * Math.pow(u, 1.7));
          H.lean = lean; H.roll = roll;
          this.edgeQuat(o, lean - 0.5 * bump * (1 - flat), roll, tq);
          const gp = this.gripPose(H, o, lean);
          this.edgePos(H, o, lean, tq, gp, _f);
          if (H.lastState !== 'reach' || H.rhold !== o) { H.from.copy(H.init ? H.pos : _f); H.rhold = o; H.rdist = H.from.distanceTo(_f); }
          H.want.copy(_f); come = smoothstep(0, 0.8, u); // (the body is on its way there before the hand lands)
          tp.copy(H.from).lerp(_f, 1 - (1 - u) * (1 - u));
          const lift = clamp(0.03 + 0.12 * H.rdist, 0.04, 0.13) * bump * (1 - flat);
          tp.x += o.nx * lift; tp.z += o.nz * lift; tp.y += (0.012 + 0.03 * Math.min(1, H.rdist * 3)) * late;
          H.aim(POSES.reach, gp, smoothstep(0.4, 1, u) * 0.62);
          if (!H.init) H.quat.copy(tq);
          H.quat.slerp(tq, 1 - Math.exp(-34 * dt));
          if (dt > 1e-5) H.vel.copy(tp).sub(H.pos).multiplyScalar(1 / dt);
          H.pos.copy(tp);
          pom = 38; pinned = true; clear = 1 - smoothstep(0.72, 0.97, u);
        } else if (pl.mode === 'mantle' && pl.mt) {
          const m = pl.mt, u = m.t / m.dur, over = PA.overLip(m);
          const support = s !== m.lead, hold = s < 0 ? m.left : m.right;
          if (H.mt !== m) {
            H.mt = m; H.from.copy(H.pos);
            H.mtOff = !m.brace || !hold || (!support && !m.both);
          }
          if (over > (support ? 0.46 : 0.38)) H.mtOff = true;
          if (!H.mtOff) {
            // Pin the knuckle to this hand's lip. Uncurl the fingers
            // around it as the chest rises, then clear the leading knee.
            const { x, y, z, nx, nz } = hold;
            const hook = m.deep ? 1 - smoothstep(0.31, 0.57, u) : hold.held ? 1 - smoothstep(0, 0.28, u) : 0;
            const lean = lerp(Math.PI / 2, hold.held ? H.lean : lerp(0.32, 1.5, smoothstep(0.1, 0.6, m.sy - y)), hook);
            this.edgeQuat(hold, lean, -s * 0.1, tq);
            _a.set(0, 0, -0.092).applyQuaternion(tq);
            tp.set(x + nx * 0.005 - _a.x, y + 0.018 - _a.y, z + nz * 0.005 - _a.z);
            const touch = hold.held ? 1 : smoothstep(0, m.deep ? 0.13 : 0.25, u);
            if (hold.held) held = hold;
            else if (touch === 1) lip = hold;
            H.want.copy(tp); come = touch * (1 - smoothstep(0.33, 0.53, over));
            // Come up outside the face and then down onto the lip.
            const arc = Math.sin(Math.PI * touch);
            tp.lerp(H.from, 1 - touch);
            tp.y += 0.12 * arc; tp.x += nx * 0.06 * arc; tp.z += nz * 0.06 * arc;
            H.pos.copy(tp); H.vel.set(0, 0, 0);
            H.quat.slerp(tq, 1 - Math.exp(-38 * dt));
            H.aim(POSES.flat, POSES.full, hook * 0.8);
            ext = WRIST.press; pom = 42; pinned = true; elbowBack = 0.45 * (1 - hook);
          } else {
            const run = smoothstep(2.8, 5.8, m.speedOut) * m.go;
            const phase = (m.lead > 0 ? 0.5 : 0) + 0.16;
            this.lowered(S, bf, br, s, m.speedOut * m.go, run, phase, !m.stand, 0, tp, tq);
            // The free arm swings wide for balance, then across into the
            // opposing arm drive of the very next stride.
            const sweep = smoothstep(0, 0.28, over) * (1 - smoothstep(0.38, 0.93, over));
            if (!support) {
              tp.copy(S).addScaledVector(br, s * (0.06 + 0.32 * sweep)).addScaledVector(bf, 0.1 - 0.26 * sweep);
              tp.y -= 0.33 + 0.05 * sweep;
            }
            else tp.addScaledVector(bf, 0.18 * sweep);
            if (support) tp.y += 0.1 * sweep;
            H.aim(POSES.relaxed, POSES.open, 0.7 * sweep);
            om = 27; qRate = 21; elbowBack = support ? 1 : 0.45;
          }
        } else if (pl.mode === 'wallrun' && pl.wr && pl.wr.side === s) {
          const w = pl.wr, face = w.plane;
          tp.set(w.nx !== 0 ? face + w.nx * 0.02 : S.x + w.ax * 0.3, S.y + 0.14 + 0.02 * Math.sin(time * 31), w.nz !== 0 ? face + w.nz * 0.02 : S.z + w.az * 0.3);
          // palm on the wall, fingers ahead and up
          _a.set(w.ax, 0.45, w.az).normalize();
          _b.set(w.nx, 0, w.nz);
          _d.copy(_a).negate();
          _c.crossVectors(_b, _d).normalize();
          _m.makeBasis(_c, _b, _d);
          tq.setFromRotationMatrix(_m);
          H.aim(POSES.spread); om = 34; pom = 30; ext = WRIST.press;
        } else if (hang) {
          // a hand with nothing in it does not dangle, nor does it go toward a hold just because you look at one: only
          // a click sends it. Asked to take something with nothing there, it goes to the rock where you look and feels
          // about there. Otherwise it rests, low and on its own side: by the rock below the shoulder, ready, and now and
          // then down into the chalk bag at the back of the belt.
          life = 1;
          const ao = c.aim || c.eye, Lk = c.fwd;
          H.restT = h.armed ? 0 : (H.restT || 0) + dt;
          if (!H.restT) H.chalk = 0;
          // reading the next move (there is a hold to go for): comes on in a moment and goes off slowly, so a glance
          // across bare rock does not drop a staged hand
          const oh = pl.hands[1 - i], reading = !!h.pre;
          H.stageK = (H.stageK || 0) + ((reading ? 1 : 0) - (H.stageK || 0)) * (1 - Math.exp(-(reading ? 6 : 4) * dt));
          if (!h.armed && H.tryT < LIMP + 1.15 && this.tryFor(H, B, S, s, dt, time, tp, tq)) { const out = H.tryT < LIMP; om = out ? 17 : 7; qRate = out ? 14 : 7; carry = out ? 1 : 0.6; elbowBack = out ? 0 : 1; }
          else if (!h.armed) {
            this.rest(H, B, S, s, time, dt, tp, tq);
            om = 12; qRate = 10; carry = 1; elbowBack = H.chalk;
          } else {
            const t = pl.world.raycast(ao.x, ao.y, ao.z, Lk.x * 6, Lk.y * 6, Lk.z * 6), W = this.wall;
            W.x = ao.x + Lk.x * 6 * t; W.y = ao.y + Lk.y * 6 * t; W.z = ao.z + Lk.z * 6 * t; W.nx = wnx; W.nz = wnz;
            // (looking past the rock, or far off: held ready, not out where you look; the way in is nearer than the way
            // out, so it does not flick between the two at the edge)
            H.far = !(t <= 1) || Math.hypot(W.x - S.x, W.y - S.y, W.z - S.z) > (H.far ? 1.3 : 1.5);
            const trying = H.far && this.tryFor(H, B, S, s, dt, time, tp, tq);
            if (trying) { om = H.tryT < LIMP ? 17 : 7; qRate = H.tryT < LIMP ? 14 : 7; carry = H.tryT < LIMP ? 1 : 0.6; elbowBack = H.tryT < LIMP ? 0 : 1; }
            else if (H.far) { this.ready(H, B, S, s, tp, tq); om = 16; carry = 1; }
            else {
              H.tryT = 9;
              this.offFace(S, W.x * wnx + W.z * wnz + 0.055, W);
              // the wrist a hand's length short of the spot, so the fingers come to it, patting the rock for a hold
              this.wristShort(H, S, -0.12, tp, tq);
              const dl = 0.035 * Math.sin(time * 3.1 + s * 2), dn = -0.03 * Math.max(0, Math.sin(time * 6.2 + s));
              tp.x += wtx * dl + wnx * dn; tp.z += wtz * dl + wnz * dn; tp.y += 0.025 * Math.sin(time * 4.3 + s);
              H.aim(POSES.reach); om = 24; qRate = 13; carry = 0;
            }
            // it never crosses the hand that holds on, and keeps near its own side of the body
            if (oh.state !== 'free' && oh.hold) {
              const g = s * ((tp.x - oh.hold.x) * wtx + (tp.z - oh.hold.z) * wtz) - 0.16;
              if (g < 0) { tp.x -= wtx * s * g; tp.z -= wtz * s * g; }
            }
            const side = s * ((tp.x - S.x) * wtx + (tp.z - S.z) * wtz) + 0.18;
            if (side < 0) { tp.x -= wtx * s * side; tp.z -= wtz * s * side; }
            if (!trying) this.clearHead(B, S, s, tp);
            if (H.far && !trying) this.inSight(H, B, S, s, tp, tq);
          }
        } else if (h.armed && pl.mode !== 'dead') {
          // asked to take something with nothing there: held ready
          life = 0.6;
          if (this.tryFor(H, B, S, s, dt, time, tp, tq)) { om = H.tryT < LIMP ? 17 : 7; qRate = H.tryT < LIMP ? 14 : 7; elbowBack = H.tryT < LIMP ? 0 : 1; }
          else { this.ready(H, B, S, s, tp, tq); this.inSight(H, B, S, s, tp, tq); om = 16; }
        } else if (pl.mode === 'wallrun') {
          view(s * 0.42, -0.28, -0.3); baseQuat(-s * 0.9, 0.5, s * 0.3); H.aim(POSES.open); om = 16;
        } else if (B && B.rollU < 1 && pl.mode === 'loco') {
          // rolling: down to the ground before the body, then folded in over the shins, and out to the sides coming up
          const u = B.rollU, k = B.tuck, dn = smoothstep(0.02, 0.14, u) * (1 - smoothstep(0.2, 0.36, u)), Y = B.up, cf = _d.set(0, 0, -1).applyQuaternion(B.chest0);
          tp.copy(S).addScaledVector(cf, lerp(0.16, 0.36, k) + 0.1 * dn).addScaledVector(Y, lerp(-0.4, -0.2, k)).addScaledVector(br, s * lerp(0.08, -0.02, k)).addScaledVector(bf, 0.12 * dn);
          this.palmQuat(bf.x, bf.z, lerp(0.5, -0.5, dn), -s * 0.6, tq);
          // (with the shoulder, which goes down faster than a hand is eased)
          if (H.rollS) H.pos.add(_a.copy(S).sub(H.rollS).sub(eD)); else H.rollS = V();
          H.rollS.copy(S); rolling = true;
          H.aim(POSES.loose, POSES.spread, dn); om = 30; pom = 30; qRate = 24; clear = 0; ext = WRIST.press;
        } else if (grounded) {
          life = 1;
          if (roll > 0) {
            view(s * 0.2, -0.66, -0.4); baseQuat(-s * 0.25, -0.35, -s * 0.2); H.aim(POSES.flat, POSES.spread, 0.5); om = 26; ext = WRIST.press;
          } else if (pl.sliding) {
            if (s < 0) { view(-0.36, -0.52, 0.02); baseQuat(0.3, -0.2, 0.4); H.aim(POSES.spread); }
            else { view(0.24, -0.3, -0.38); baseQuat(-0.9, 0.4, 0); H.aim(POSES.open); }
            om = 16; ext = WRIST.press;
          } else {
            // the arms hang at the sides, below the eye, and swing with the stride
            const run = B ? Math.max(B.runK, Math.min(1, 1.9 * B.jogK)) : clamp(sp / PA.TUNE.runSpeed, 0, 1);
            this.lowered(S, bf, br, s, sp, run, gait, pl.crouched, brace, tp, tq);
            tp.y += Math.sin(this.breath * 1.3 + s) * 0.004;
            H.aim(run > 0.5 ? POSES.loose : POSES.relaxed, POSES.spread, smoothstep(0.15, 0.7, brace)); om = 16 + run * 8 + brace * 10;
            elbowBack = 1 - brace; carry = 1;
            if (thighK > 0.01) {
              // the palm a little above the knee, on the front of the thigh, the fingers round its inside
              const g = B.legs[i], hx = g.hip.x, hy = g.hip.y, hz = g.hip.z, kx = g.knee.x, ky = g.knee.y, kz = g.knee.z;
              _f.set(lerp(hx, kx, 0.7) + bf.x * 0.07 - br.x * s * 0.02, lerp(hy, ky, 0.7) + 0.06, lerp(hz, kz, 0.7) + bf.z * 0.07 - br.z * s * 0.02);
              tp.lerp(_f, thighK);
              tq.slerp(this.hangQuat(bf, br, s, 1.35, _q2), thighK);
              om = lerp(om, 22, thighK); carry = 1 - thighK; elbowBack *= 1 - thighK;
              if (thighK > 0.3) H.aim(POSES.relaxed, POSES.flat, thighK);
            }
            if (scr > 0.02 && this.plant(H, i, S, bf, br, s, pl.world, pl.pos.y + pl.stepOff, dt, _f, _q2)) {
              // scrambling: a hand on the rock ahead, or on its way there
              const k = smoothstep(0.03, 0.3, scr), moving = H.plant.t < 1;
              tp.lerp(_f, k); tq.slerp(_q2, k);
              H.aim(POSES.relaxed, moving ? POSES.open : H.plant.pose, moving ? k * 0.7 : k);
              om = lerp(om, moving ? 70 : 48, k); qRate = lerp(qRate, 20, k); carry = 1 - k; elbowBack *= 1 - k; ext = lerp(ext, WRIST.press, k);
              if (moving) scrTw += s * 0.28 * k; // the chest turns a little after the reaching hand
            }
          }
        } else if (dead && B) {
          this.lowered(S, bf, br, s, 0, 0, 0, false, 0, tp, tq);
          H.aim(POSES.loose); om = 10; carry = 0; elbowBack = 1;
        } else {
          // airborne: the arms come up with a jump, the hands loose and close in by the chest, and only go out wide
          // in a long fall
          life = 0.5;
          const rise = clamp(vy / 7, 0, 1), fall = smoothstep(-2, -11, vy);
          const wob = PA.noise1(time * 3.3 + s * 5) * 0.06 * fall, wob2 = PA.noise1(time * 2.7 + s * 9 + 3) * 0.07 * fall;
          if (c.first || !B) {
            view(s * (0.14 + 0.26 * fall) + wob, -0.44 + 0.24 * fall + wob2 + 0.08 * rise * (0.4 + 0.6 * this.hop), -0.27 - 0.17 * fall);
            const pump = smoothstep(2.8, 5.5, sp) * (1 - fall) * (pl.lead === s ? -1 : 1);
            tp.addScaledVector(bf, 0.16 * pump); tp.y += 0.095 * pump;
            baseQuat(-s * (0.35 - 0.15 * fall), -0.2 + 0.45 * fall, s * (0.55 - 0.2 * fall));
          } else {
            // (seen from outside: from the shoulders. A jump swings the arm across from the knee that is driven up; a
            // fall has them out to the sides, the elbows bent, treading the air to keep the body upright)
            const run = smoothstep(2.4, 5, sp) * (1 - fall), sw = (pl.lead === s ? -1 : 1) * run, tread = Math.sin(time * 6.5 + (s > 0 ? 0 : 2.4)) * fall;
            tp.copy(S).addScaledVector(bf, 0.12 + 0.06 * rise + 0.2 * sw + 0.08 * tread).addScaledVector(br, s * (0.09 + 0.34 * fall + 0.05 * run) + wob);
            tp.y += lerp(-0.44 + 0.16 * rise * (0.5 + 0.5 * this.hop) + 0.12 * run + 0.08 * sw, 0.03 + 0.09 * tread, fall) + wob2;
            this.hangQuat(bf, br, s, 0.9 + 0.5 * run + 0.4 * sw, tq);
            if (fall > 0.01) { _f.copy(br).multiplyScalar(s * 0.8).addScaledVector(bf, 0.6).normalize(); tq.slerp(this.palmQuat(_f.x, _f.z, 0.35 + 0.3 * tread, 0, _q2), fall); }
          }
          H.aim(POSES.relaxed, POSES.spread, smoothstep(0.3, 0.8, fall)); om = 15;
        }
        if (!rolling) H.rollS = null;
        if (!held || held.held) H.anchor = null;
        H.lastState = h.state;
        if (h.state !== 'grip') h.strain = 0;

        if (!H.init) { H.pos.copy(tp); H.quat.copy(tq); H.last.copy(tp); H.init = true; }
        if (!pinned) {
          // implicit spring toward the target, so the hands carry weight
          if (carry > 0) { H.pos.addScaledVector(eD, carry); H.vel.addScaledVector(eA, -0.42 * carry); }
          const f = 1 + 2 * dt * om, oo = om * om, hoo = dt * oo, hhoo = dt * hoo, di = 1 / (f + hhoo);
          _a.copy(H.pos).multiplyScalar(f).addScaledVector(H.vel, dt).addScaledVector(tp, hhoo).multiplyScalar(di);
          H.vel.addScaledVector(_b.copy(tp).sub(H.pos), hoo).multiplyScalar(di);
          H.pos.copy(_a);
          // never let a free hand trail too far behind the body
          _b.copy(H.pos).sub(tp); const dl = _b.length(); if (dl > 0.45) H.pos.copy(tp).addScaledVector(_b, 0.45 / dl);
          H.quat.slerp(tq, 1 - Math.exp(-qRate * dt));
        }
        // whatever the hand is doing, it does not go into the rock (a hand on a hold is where it is meant to be)
        const loose = !held && !lip;
        if (loose) this.keepOut(pl.world, H, clear);
        if (tremor && !held) { H.pos.x += PA.noise1(time * 19 + s) * tremor * 0.004; H.pos.y += PA.noise1(time * 17 + s * 3) * tremor * 0.004; }

        // fingers trail the hand: they curl when it is drawn back and open when the palm leads
        if (dt > 1e-5) {
          _a.copy(H.vel).applyQuaternion(_q.copy(H.quat).invert());
          PA.spring(H.drag, clamp(_a.y * 0.075 - Math.abs(_a.z) * 0.012, -0.3, 0.34), 26, 0.55, dt);
          H.squeeze *= Math.exp(-9 * dt);
          H.life += (life - H.life) * (1 - Math.exp(-6 * dt));
        }
        H.setPose(pom, dt);
        H.applyPose(tremor, time);
        if (held) {
          // the joint that grips stays on the edge as the fingers close and the hand turns
          this.edgePos(H, held, H.lean, H.quat, H.pose, tp);
          H.want.copy(tp); H.pos.copy(tp);
        }

        // the arm that carries it: the hand stays where a shoulder, an elbow and a wrist can have it
        this.armO.w = pl.world; this.armO.dt = dt; this.armO.ext = ext; this.armO.elbowBack = elbowBack; this.armO.body = B || null; this.armO.held = !!held || !!lip;
        this.arm(H, i, S, pinned ? tq : H.quat, this.armO);
        this.armO.elbowAt = null; this.armO.elbowK = 0;
        if (held && (H.over > 0 || held.held)) {
          // the wrist would not turn that far: the hand, turned as far as it will, is set back on its edge
          this.edgePos(H, held, H.lean, H.quat, H.pose, tp);
          H.want.copy(tp); H.pos.copy(tp);
          this.bones(H, i, S);
        } else if (lip) {
          // IK may have rotated the wrist. The knuckle stays in world space.
          _a.set(0, 0, -0.092).applyQuaternion(H.quat);
          H.pos.set(lip.x + lip.nx * 0.005, lip.y + 0.018, lip.z + lip.nz * 0.005).sub(_a);
          H.want.copy(H.pos);
          this.bones(H, i, S);
        } else if (loose) for (let it = 0; it < 3 && this.keepOut(pl.world, H, clear) > 1e-4; it++) this.bones(H, i, S);
        if (held && B) h.strain = h.elbow || pl.lift > 0.25 ? 0 : H.strain; // (what the sim lets a hold go for: player.js)
        if (B) { B.strain[i] = held ? H.strain : 0; B.grabT[i] = come; if (come > 0) B.grab[i].copy(H.want); }
      }
      if (B) {
        B.scrTw = scrTw;
        B.shoulderCaps(this.S[0], this.S[1]);
        // a body that has fallen takes its arms with it
        if (B.tipped) { this.root.quaternion.copy(B.tipQ); this.root.position.copy(B.tipP).applyQuaternion(B.tipQ).negate().add(B.tipP); this.root.position.y += B.tipY; }
        else { this.root.quaternion.identity(); this.root.position.set(0, 0, 0); }
      }
    }
  }

  // the body is built from the same shapes
  const lazy = (fn) => (...a) => { THREE = THREE || root.THREE; return fn(...a); };
  PA.HandGeo = { taperCapsule: lazy(taperCapsule), pillow: lazy(pillow), roundedBox: lazy(roundedBox) };
  PA.Hands = Hands;
  // (for the tests: how near the head an empty hand may be, and how far over it one may be staged)
  Hands.HEAD_CLEAR = HEAD_CLEAR; Hands.STAGE = STAGE;
  PA.HAND_POSES = POSES;
  PA.SKIN = SKIN;
})(typeof globalThis !== 'undefined' ? globalThis : this);
