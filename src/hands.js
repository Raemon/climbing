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
  const UPPER = 0.31, FORE = 0.29, SHRUG = 0.1, SKIN = 0xb5805f;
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
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP; varying vec3 vObjN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position; vObjN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vObjP; varying vec3 vObjN; uniform float uGlow;
        float paHs(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        float paVn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(paHs(i), paHs(i + vec3(1,0,0)), f.x), mix(paHs(i + vec3(0,1,0)), paHs(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(paHs(i + vec3(0,0,1)), paHs(i + vec3(1,0,1)), f.x), mix(paHs(i + vec3(0,1,1)), paHs(i + vec3(1,1,1)), f.x), f.y), f.z); }
        float paWorn = 0.0;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        { float big = paVn(vObjP * 48.0), mid = paVn(vObjP * 120.0 + 7.0);
          float palm = smoothstep(0.15, -0.7, vObjN.y);
          paWorn = smoothstep(0.42, 0.8, mid * 0.55 + big * 0.3 + palm * 0.45) * (0.3 + 0.7 * palm) * ${grime.toFixed(2)};
          diffuseColor.rgb *= 0.87 + 0.22 * big;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 0.9, 0.85), 0.4 * smoothstep(0.5, 0.8, paVn(vObjP * 75.0 + 3.0)));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.7, 0.63, 0.56), paWorn * 0.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 0.85, 0.8), (1.0 - uGlow) * 0.3); }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, paWorn * 0.7);');
    };
    m.customProgramCacheKey = () => 'pa-skin' + grime;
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
      this.from = new THREE.Vector3(); this.off = new THREE.Vector3(); this.last = new THREE.Vector3();
      this.seq = -1; this.init = false; this.lastState = 'free'; this.rhold = null; this.rdist = 0;
      this.squeeze = 0; this.life = 0; this.drag = { x: 0, v: 0 };
      // the arm: the elbow, which way the forearm lies and folds, how far the elbow is swung round, and how the hand
      // sits on an edge
      this.E = new THREE.Vector3(); this.fd = new THREE.Vector3(0, 1, 0); this.cd = new THREE.Vector3(0, 0, 1); this.pole = new THREE.Vector3(0, -1, 0);
      this.fdOK = false; this.armInit = false; this.elbowA = 0; this.a0 = 0; this.hgt = 0; this.over = 0; this.turn = 0;
      this.lean = 0; this.roll = 0; this.press = 0; this.pr = 0; this.prs = side; this.pb = 0.02; this.pf = 0; this.gp = new Float32Array(POSES.relaxed); this.mt = null; this.mtOff = false; this.want = new THREE.Vector3();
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
  const REACH = (UPPER + FORE) * 0.997, FOLD = 0.2, HEAD_CLEAR = 0.3, ELBOW_UP = 20;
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
      this._av = V(); this._asb = V(); this._ae = V(); this._af = V(); this._ac = V(); this._apl = V(); this._apo = V(); this._abs = [];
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
      this.armO = { w: null, dt: 0, ext: 0, elbowBack: 0, body: null };
      this.eLast = V(); this.eD = V(); this.eV = V(); this.eA = V(); this.eInit = false;
      this.runPhase = 0; this.breath = 0; this.wasGround = true; this.lastVy = 0; this.brace = 0; this.hop = 0;
      this.bf = V(); this.br = V(); this._pp = V(); this.S = [V(), V()]; this.zAxis = V(0, 0, 1);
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
      const k = this.flat(hold, lean);
      if (k > 0.001) {
        // lying on top: the palm on the rock behind the edge
        _a.set(0, 0, -0.05).applyQuaternion(quat);
        _b.set(hold.x - nx * 0.035 + tx * lat - _a.x, hold.y + 0.016 - _a.y, hold.z - nz * 0.035 + tz * lat - _a.z);
        out.lerp(_b, k);
      }
      return out;
    }
    // how far back from the lip the top of an edge goes before the rock rises again (worked out once for each)
    room(hold) {
      if (hold.room === undefined) {
        const w = this.w, nx = hold.nx, nz = hold.nz, t = w ? w.raycast(hold.x - nx * 0.004, hold.y + 0.02, hold.z - nz * 0.004, -nx * 0.25, 0, -nz * 0.25) : 2;
        hold.room = t > 1 ? 0.25 : t * 0.25 + 0.004;
      }
      return hold.room;
    }
    // A body pressed up high over its holds (player.lift) bears on them with the heel of the hand: the palm flat on the
    // top just behind the lip, the fingers forward over it, the wrist bent back. Where the top is too short for that
    // before the rock rises again the hand turns a little along the edge, in or out as the forearm lets it turn easier;
    // if it still does not fit the palm comes out over the lip and the fingers bend up against the rock. Writes the turn (H.pr), how far behind the lip the heel is (H.pb)
    // and how far the fingers bend back (H.pf).
    pressTurn(H, hold) {
      const room = this.room(hold) - 0.005, palm = (a) => 0.07 * Math.cos(a) + 0.047 * Math.sin(a);
      let a = 0;
      while (a < 0.7 && 0.02 + palm(a) + 0.09 * Math.cos(a) > room) a += 0.1;
      H.pb = clamp(room - palm(a), -0.035, 0.02);
      H.pf = clamp((H.pb + palm(a) + 0.09 * Math.cos(a) - room) / 0.06, 0, 0.6);
      if (a > 0 && H.fdOK) {
        // (the way that asks less of the wrist, with the forearm as it lies; the one it has it keeps unless the other
        // is plainly easier)
        const k = (sg) => wristStrain(this.edgeQuat(hold, Math.PI / 2, sg * a, _q), H.fd, H.cd, H.side, WRIST.lift, 0.72) + (sg === H.prs ? 0 : 0.05);
        H.prs = k(H.side) <= k(-H.side) ? H.side : -H.side;
      }
      H.pr = H.prs * a;
      return H.pr;
    }
    // wrist position for a hand pressing on an edge, turned to quat: the heel of the palm on the top
    pressPos(H, hold, quat, out) {
      _a.set(0, 0, -0.02).applyQuaternion(quat);
      return out.set(hold.x - hold.nx * H.pb - _a.x, hold.y + 0.016 - _a.y, hold.z - hold.nz * H.pb - _a.z);
    }
    // where the wrist of a hand on its edge is: hooked on it, or as far into a press as the body has gone
    holdPos(H, hold, lean, quat, pose, out) {
      this.edgePos(H, hold, lean, quat, pose, out);
      if (H.press > 0.001) out.lerp(this.pressPos(H, hold, quat, this._pp), H.press);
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
        let k = 5 * wristStrain(Qt, f, c, s, ext, 0.72) + 0.06 * a * a + 0.22 * (a - H.elbowA) * (a - H.elbowA);
        // (an elbow does not ride up above the shoulder, out to the side, unless the hand goes up overhead)
        k += ELBOW_UP * Math.max(0, E.y - S.y + 0.04) * (1 - smoothstep(0.25, 0.6, W.y - S.y));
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
            const x = (qx * R.x + qy * R.y + qz * R.z) / (q ? 0.19 : 0.205), z = (qx * K.x + qy * K.y + qz * K.z) / (q ? 0.13 : 0.145), m = x * x + z * z;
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
      let F = lerp(0.045 + 0.18 * sw * walkK, 0.12 + 0.16 * sw, run);
      let Dn = lerp(-0.583 + 0.025 * Math.abs(sw) * walkK, -0.25 + 0.07 * Math.max(0, sw), run);
      let Lt = lerp(0.028, -0.04, run), a = lerp(0.18 + 0.42 * sw * walkK, 1.15 + 0.35 * sw, run);
      // up a hill the arms pump, bent, driving the stride; down one they come out from the sides to keep the balance
      const up = this.slUp || 0, dn = this.slDn || 0;
      F += up * (0.06 + 0.07 * sw * walkK) + dn * 0.07; Dn += up * 0.07 + dn * 0.08; Lt += dn * 0.09; a += up * (0.35 + 0.25 * sw * walkK) + dn * 0.35;
      if (crouch) { F = lerp(F, 0.3, 0.75); Dn = lerp(Dn, -0.36, 0.75); Lt = 0.09; a = lerp(a, 1.2, 0.75); }
      tp.set(S.x + f.x * F + r.x * s * Lt, S.y + Dn, S.z + f.z * F + r.z * s * Lt);
      this.hangQuat(f, r, s, a, tq);
      if (run > 0.01 && !crouch) {
        // a running hand is not held on edge: the palm turns down and in toward the chest, the fingers loose across it
        const ix = f.x * 0.55 - r.x * s * 0.8, iz = f.z * 0.55 - r.z * s * 0.8, il = Math.hypot(ix, iz);
        tq.slerp(this.palmQuat(ix / il, iz / il, -0.3, -s * 0.5, _q2), run);
      }
      if (brace > 0.01) {
        // a landing brings the hands up in front, palms down, to steady it
        tp.lerp(_f.set(S.x + f.x * 0.34 + r.x * s * 0.1, S.y - 0.24, S.z + f.z * 0.34 + r.z * s * 0.1), brace);
        tq.slerp(this.raisedQuat(S, _f, f, s, _q2), brace);
      }
    }
    // an empty hand never waits by the head: one that would be beside it, in front of it or on top of it waits
    // instead out to its own side of it (along r, the body's right). Well above the head it is reaching up past it.
    clearHead(B, eye, S, s, rx, rz, tp) {
      const hp = B ? B.head.position : eye, v = tp.y - hp.y;
      const need = HEAD_CLEAR * smoothstep(-0.36, -0.2, v) * (1 - smoothstep(0.4, 0.6, v));
      const u = s * ((tp.x - hp.x) * rx + (tp.z - hp.z) * rz);
      if (u >= need) return;
      tp.x += rx * s * (need - u); tp.z += rz * s * (need - u);
      // and where the arm reaches: out of reach it waits nearer the body (not nearer the head), or failing that lower
      const R = REACH - 0.01, dx = tp.x - S.x, dy = tp.y - S.y, dz = tp.z - S.z, lat = dx * rx + dz * rz, fx = dx - rx * lat, fz = dz - rz * lat;
      const fl = Math.hypot(fx, fz), d2 = lat * lat + dy * dy;
      if (d2 + fl * fl <= R * R) return;
      if (d2 < R * R) { const k = Math.sqrt(R * R - d2) / fl; tp.x = S.x + rx * lat + fx * k; tp.z = S.z + rz * lat + fz * k; return; }
      tp.x = S.x + rx * lat; tp.z = S.z + rz * lat; tp.y = S.y + Math.sign(dy) * Math.sqrt(Math.max(0, R * R - lat * lat));
    }
    // an empty hand at rest on the wall: by the rock a little below and out from its shoulder, the fingers toward it,
    // ready to go; and every few seconds down behind the hip into the chalk bag on the belt, and back
    rest(H, B, S, s, wnx, wnz, wtx, wtz, plane, time, dt, tp, tq) {
      const w = this.w, y = S.y - 0.16, lx = S.x + wtx * s * 0.2, lz = S.z + wtz * s * 0.2;
      // the rock there, between the body and the holds: off the face, never further out than the chest
      const sn = S.x * wnx + S.z * wnz, hi = sn - 0.14, t = w ? w.raycast(lx + wnx * 0.1, y, lz + wnz * 0.1, -wnx, 0, -wnz) : 9;
      let an = t <= 1 ? sn + 0.1 - t + 0.05 : plane > -1e8 ? plane + 0.07 : sn - 0.3;
      an = Math.min(an, hi);
      const ax = lx + wnx * (an - sn), az = lz + wnz * (an - sn);
      this.wall.x = ax; this.wall.y = y; this.wall.z = az; this.wall.nx = wnx; this.wall.nz = wnz;
      const f = this.comes(H, this.wall, S);
      this.edgeQuat(this.wall, this.leanFor(this.wall, f, 1.0) + 0.15, this.rollFor(this.wall, f), tq);
      _a.set(0, 0, 0.165).applyQuaternion(tq);
      tp.set(ax + _a.x, y + _a.y + Math.sin(this.breath * 1.2 + s) * 0.006, az + _a.z);
      // the chalk bag: from a second or two of rest, for two seconds in every six
      const t0 = s > 0 ? 1.9 : 1.2, want = B && H.restT > t0 && (H.restT - t0) % 6 < 2 ? 1 : 0;
      H.chalk = (H.chalk || 0) + (want - (H.chalk || 0)) * (1 - Math.exp(-5 * dt));
      if (H.chalk < 1e-3) { H.aim(POSES.ready, POSES.relaxed, 0.5); return; }
      // the wrist above the bag's mouth, the fingers down into it, the palm to the back; dipping
      const Pq = B.pelvis.quaternion;
      _b.set(0.035 - s * 0.02, 0.2 + 0.02 * Math.sin(time * 9 + s), 0.17).applyQuaternion(Pq).add(B.pelvis.position);
      _c.set(0, 0, 1).applyQuaternion(Pq); _c.y = 0; if (_c.lengthSq() < 1e-6) _c.set(-wnx, 0, -wnz); _c.normalize();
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
      // c: { player, eye:Vector3, yaw, pitch, bodyYaw, alpha, time, fwd:Vector3, visible }
      const pl = c.player, time = c.time;
      this.w = pl.world;
      this.root.visible = c.visible !== false;
      const cy = Math.cos(c.bodyYaw), sy = Math.sin(c.bodyYaw);
      const cyl = Math.cos(c.yaw), syl = Math.sin(c.yaw);
      const sp = Math.hypot(pl.vel.x, pl.vel.z), vy = pl.vel.y;
      const grounded = pl.onGround && pl.mode === 'loco', hang = pl.mode === 'hang';
      if (grounded) this.runPhase += dt * (2.2 + sp * 0.95) * (sp > 0.3 ? 1 : 0);
      this.breath += dt;
      const tremor = hang ? Math.max(pl.stamina < 0.32 ? (0.32 - pl.stamina) * 0.5 : 0, 0.14 * smoothstep(0.2, 1, pl.tire || 0)) : 0; // (the faster it tires, the more the fingers shake)
      const slip = hang ? smoothstep(0.3, 0.03, pl.stamina) : 0; // tired fingers creep toward the lip
      const press = hang ? smoothstep(0.25, 0.8, pl.lift || 0) : 0; // how far the body is pressed up over its holds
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
        const S = B ? _e.copy(B.deadK > 0 ? B.shRaw[i] : B.sh[i]) : _e.set(c.eye.x + cy * s * 0.26 + sy * 0.13, c.eye.y - 0.36, c.eye.z - sy * s * 0.26 + cy * 0.13);
        let om = 18, pom = 26, qRate = 14, pinned = false, life = 0, carry = 1, elbowBack = 0, clear = 1, ext = WRIST.ext, held = null, come = 0;
        const tp = H.tpos, tq = H.tquat;
        const view = (x, y, z) => { // offset in the yaw frame of the camera: +x right, +y up, -z ahead
          tp.set(c.eye.x + cyl * x + syl * z, c.eye.y + y, c.eye.z - syl * x + cyl * z);
        };
        const baseQuat = (rollA, pitch, yawOff) => { tq.setFromEuler(_eu.set(pitch, c.yaw + yawOff, rollA, 'YXZ')); };
        if (H.lastState === 'grip' && h.state !== 'grip') H.stagger(0.014, true);
        if (!scr && H.plant) H.plant.ok = false;

        if (h.state === 'grip' && h.hold) {
          // planted: the gripping joint stays on the edge, and the hand turns about it to lie along the forearm
          const o = h.hold, f = this.comes(H, o, S);
          let caught = false;
          if (H.seq !== h.seq) { H.seq = h.seq; H.stagger(0.022); H.squeeze = 1; caught = true; H.press = 0; H.pressOn = false; }
          // pressed up over it: the hand comes over onto the top as the body rises
          // (on an edge too narrow for the heel of the hand the fingers keep their hold on it however high the body)
          // (a hand is on a hold or pressing on it, not somewhere between: it goes over onto the top in one quick shift
          // once the body is well up, and back down off it once the body is well down)
          const pw = press * smoothstep(0.035, 0.055, this.room(o));
          if (caught) H.pressOn = pw > 0.55; else if (pw > 0.55) H.pressOn = true; else if (pw < 0.3) H.pressOn = false;
          const pT = H.pressOn ? 1 : 0, shifting = Math.abs(pT - H.press) > 0.02;
          H.press += (pT - H.press) * (1 - Math.exp(-11 * dt));
          if (H.press < 1e-3) H.press = 0;
          const pk = smoothstep(0, 1, H.press), leanT = lerp(this.leanFor(o, f), Math.PI / 2, pk), rollT = lerp(this.rollFor(o, f), pk > 0 ? this.pressTurn(H, o) : 0, pk);
          // A hand that holds stays as it is while the body moves under it: the wrist takes up the change. Only when the
          // wrist would be strained does it shift its grip, all at once, as fingers re-set on an edge.
          if (H.lastState !== 'grip' && H.lastState !== 'reach') { H.lean = leanT; H.roll = rollT; H.regrip = false; }
          else if (caught || shifting) { const k = 1 - Math.exp(-(caught ? 30 : 14) * dt); H.lean += (leanT - H.lean) * k; H.roll += (rollT - H.roll) * k; }
          else {
            const dl = leanT - H.lean, dr = rollT - H.roll;
            if (!H.regrip && (Math.abs(dl) > 0.42 || Math.abs(dr) > 0.3 || H.over > 0.12)) { H.regrip = true; H.stagger(0.012); H.squeeze = 0.5; }
            if (H.regrip) {
              const k = 1 - Math.exp(-18 * dt);
              H.lean += dl * k; H.roll += dr * k;
              if (Math.abs(dl) < 0.04 && Math.abs(dr) < 0.04) H.regrip = false;
            }
          }
          this.edgeQuat(o, H.lean, H.roll, tq);
          if (!H.init) H.quat.copy(tq);
          H.quat.slerp(tq, 1 - Math.exp(-(caught ? 200 : 22) * dt));
          const gp = this.gripPose(H, o, H.lean);
          if (pk > 0) for (let q = 0; q < 20; q++) gp[q] = lerp(gp[q], lerp(POSES.flat[q], POSES.spread[q], 0.3) - (q < 16 && q % 4 === 0 ? H.pf : 0), pk);
          this.holdPos(H, o, H.lean, H.quat, gp, tp);
          if (slip && !H.press) { tp.y -= slip * 0.011; tp.x += o.nx * slip * 0.005; tp.z += o.nz * slip * 0.005; }
          H.want.copy(tp); come = 1;
          if (caught && H.init) { H.off.copy(H.pos).sub(tp); const l = H.off.length(); if (l > 0.1) H.off.multiplyScalar(0.1 / l); }
          H.off.multiplyScalar(Math.exp(-36 * dt));
          H.pos.copy(tp).add(H.off); H.vel.set(0, 0, 0);
          const t = H.aim(gp);
          if (slip && H.lean <= 0.8) for (let q = 0; q < 4; q++) { t[q * 4 + 1] -= slip * 0.2; t[q * 4 + 2] += slip * 0.22; }
          // (bearing hard on it, heaving or tiring fast, the fingers clamp down on it)
          H.squeeze = Math.max(H.squeeze, 0.45 * (pl.heave || 0) + 0.35 * (pl.tire || 0));
          pom = 34; pinned = true; held = o; if (this.flat(o, H.lean) > 0.3) ext = WRIST.press;
          // an elbow over the top: the elbow down on the lip, the forearm along the top, the palm flat behind it
          H.elb = (H.elb || 0) + ((h.elbow ? 1 : 0) - (H.elb || 0)) * (1 - Math.exp(-(h.elbow ? 7 : 10) * dt));
          if (H.elb < 1e-3) H.elb = 0;
          if (H.elb > 0) {
            const k = smoothstep(0, 1, H.elb), tx = o.nz, tz = -o.nx, lat = (S.x - o.x) * tx + (S.z - o.z) * tz; // (the elbow under its shoulder)
            // (the forearms angle a little in toward each other, as they would lying on a table)
            const ix = -o.nx - tx * H.side * 0.12, iz = -o.nz - tz * H.side * 0.12, il = Math.hypot(ix, iz);
            const ex = o.x + o.nx * 0.03 + tx * lat, ey = o.y + 0.045, ez = o.z + o.nz * 0.03 + tz * lat;
            _f.set(ex + (ix / il) * FORE * 0.96, o.y + 0.04, ez + (iz / il) * FORE * 0.96);
            this.palmQuat(ix / il, iz / il, 0, 0, _q2);
            tp.lerp(_f, k); tq.slerp(_q2, k); H.quat.slerp(_q2, k); H.pos.copy(tp);
            this.armO.elbowAt = (this._elbAt || (this._elbAt = V())).set(ex, ey, ez); this.armO.elbowK = k;
            H.aim(gp, POSES.flat, k); ext = lerp(ext, WRIST.press, k); held = k > 0.5 ? null : o;
          }
          // (pressing, the elbow goes back behind the hand and the wrist bends back as far as it goes under load)
          if (pk > 0) { ext = lerp(ext, WRIST.lift, pk); elbowBack = pk; }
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
          const mt = pl.mt, tx = mt.nz, tz = -mt.nx, u = mt.t / mt.dur;
          // both palms press the top; the left comes away first, the right gives the last push, and either comes
          // away sooner if the body has risen past what its arm can still press on
          // a lip caught from a jump: the fingers hooked over it while the body hangs, then the forearms laid on the top,
          // elbows at the lip, as it pulls up onto them, then the palms brought in to press over
          const deep = mt.deep, e1 = deep ? smoothstep(0.3, 0.46, u) : 0, e2 = deep ? smoothstep(0.58, 0.72, u) : 1;
          const back = 0.01 + 0.31 * e1 * (1 - e2) + 0.06 * e2, wide = 0.2 + (deep ? 0.04 * (1 - e2) : 0);
          // (from the hook up over the lip onto the top, the hand comes up and over the corner, not through it)
          tp.set(mt.px + tx * s * wide - mt.nx * back, mt.py + 0.03 - 0.012 * (1 - e1) * (deep ? 1 : 0) + 0.09 * Math.sin(Math.PI * e1) * (1 - e2), mt.pz + tz * s * wide - mt.nz * back);
          if (H.mt !== mt) { H.mt = mt; H.mtOff = false; }
          if (u >= (deep ? (s < 0 ? 0.84 : 0.92) : s < 0 ? 0.66 : 0.8) || (tp.distanceTo(S) > REACH + 0.07 && (!deep || u > 0.6))) H.mtOff = true;
          if (!H.mtOff) {
            const hook = deep ? 1 - e1 : 0;
            if (hook > 0.5) {
              // hanging from the lip: hooked over it as on any edge, turned to suit the forearm coming up to it
              const L = this._mtL || (this._mtL = { cls: 2, two: false, roomy: false, room: 0 });
              L.x = mt.px + tx * s * wide; L.y = mt.py; L.z = mt.pz + tz * s * wide; L.nx = mt.nx; L.nz = mt.nz;
              const f = this.comes(H, L, S), lean = this.leanFor(L, f, 1.2);
              this.edgeQuat(L, lean, this.rollFor(L, f), tq);
              const gp = this.gripPose(H, L, lean);
              this.edgePos(H, L, lean, tq, gp, tp);
              H.aim(gp); ext = WRIST.ext;
            } else {
              _m.set(tx, 0, mt.nx, 0, 0, 1, 0, 0, tz, 0, mt.nz, 0, 0, 0, 0, 1);
              tq.setFromRotationMatrix(_m);
              H.aim(POSES.flat, POSES.spread, 0.35); ext = WRIST.press;
            }
            om = deep ? 22 : 32; pom = 30; qRate = 22; carry = 0;
          } else { this.lowered(S, bf, br, s, 0, 0, 0, false, 0, tp, tq); H.aim(POSES.relaxed); om = 14; elbowBack = 1; }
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
          if (!h.armed) {
            this.rest(H, B, S, s, wnx, wnz, wtx, wtz, plane, time, dt, tp, tq);
            om = 12; qRate = 10; carry = 1; elbowBack = H.chalk;
          } else {
            let t = pl.world.raycast(ao.x, ao.y, ao.z, Lk.x * 6, Lk.y * 6, Lk.z * 6);
            // (looking past the rock, or far off: out ahead of the shoulder, the way you look)
            const far = !(t <= 1) || (ao.x + Lk.x * 6 * t - S.x) * (ao.x + Lk.x * 6 * t - S.x) + (ao.y + Lk.y * 6 * t - S.y) * (ao.y + Lk.y * 6 * t - S.y) + (ao.z + Lk.z * 6 * t - S.z) * (ao.z + Lk.z * 6 * t - S.z) > 1.4 * 1.4;
            let ax, ay, az;
            if (far) { ax = S.x + Lk.x * 0.55; ay = S.y + SHRUG + Lk.y * 0.55; az = S.z + Lk.z * 0.55; }
            else { ax = ao.x + Lk.x * 6 * t; ay = ao.y + Lk.y * 6 * t; az = ao.z + Lk.z * 6 * t; }
            // between the body and the rock: off the face, never further out than the chest
            const sn = S.x * wnx + S.z * wnz, an = ax * wnx + az * wnz, hi = sn - 0.14, lo = far && plane > -1e8 ? Math.min(plane + 0.07, hi) : Math.min(an + 0.055, hi);
            const cn = clamp(an, lo, hi) - an; ax += wnx * cn; az += wnz * cn;
            this.wall.x = ax; this.wall.y = ay; this.wall.z = az; this.wall.nx = wnx; this.wall.nz = wnz;
            const f = this.comes(H, this.wall, S), lean = this.leanFor(this.wall, f, 1.0), roll = this.rollFor(this.wall, f);
            this.edgeQuat(this.wall, lean - 0.12, roll, tq);
            // the wrist a hand's length short of the spot, so the fingers come to it, patting the rock for a hold
            _a.set(0, 0, 0.165).applyQuaternion(tq);
            tp.set(ax + _a.x, ay + _a.y, az + _a.z);
            const dl = 0.035 * Math.sin(time * 3.1 + s * 2), dn = -0.03 * Math.max(0, Math.sin(time * 6.2 + s));
            tp.x += wtx * dl + wnx * dn; tp.z += wtz * dl + wnz * dn; tp.y += 0.025 * Math.sin(time * 4.3 + s);
            H.aim(POSES.reach); om = 24; qRate = 13; carry = far ? 1 : 0;
            // it never crosses the hand that holds on, and keeps near its own side of the body
            const oh = pl.hands[1 - i];
            if (oh.state !== 'free' && oh.hold) {
              const g = s * ((tp.x - oh.hold.x) * wtx + (tp.z - oh.hold.z) * wtz) - 0.16;
              if (g < 0) { tp.x -= wtx * s * g; tp.z -= wtz * s * g; }
            }
            const side = s * ((tp.x - S.x) * wtx + (tp.z - S.z) * wtz) + 0.18;
            if (side < 0) { tp.x -= wtx * s * side; tp.z -= wtz * s * side; }
            this.clearHead(B, c.eye, S, s, br.x, br.z, tp);
          }
        } else if (h.armed && pl.mode !== 'dead') {
          // asked to take something: the arm goes out to where you look
          life = 0.6;
          tp.copy(S).addScaledVector(c.fwd, 0.5); tp.y += 0.06;
          this.raisedQuat(S, tp, bf, s, tq);
          H.aim(POSES.ready, POSES.reach, 0.3); om = 24;
        } else if (pl.mode === 'wallrun') {
          view(s * 0.42, -0.28, -0.3); baseQuat(-s * 0.9, 0.5, s * 0.3); H.aim(POSES.open); om = 16;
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
            const run = B ? B.runK : clamp(sp / PA.TUNE.runSpeed, 0, 1);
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
          view(s * (0.14 + 0.26 * fall) + wob, -0.44 + 0.24 * fall + wob2 + 0.08 * rise * (0.4 + 0.6 * this.hop), -0.27 - 0.17 * fall);
          baseQuat(-s * (0.35 - 0.15 * fall), -0.2 + 0.45 * fall, s * (0.55 - 0.2 * fall));
          H.aim(POSES.relaxed, POSES.spread, smoothstep(0.3, 0.8, fall)); om = 15;
        }
        H.lastState = h.state;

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
        const loose = !held && (pl.mode !== 'mantle' || (H.mtOff || (pl.mt && pl.mt.deep && Math.abs(pl.mt.t / pl.mt.dur - 0.38) < 0.1)));
        if (loose) this.keepOut(pl.world, H, clear);
        if (tremor) { H.pos.x += PA.noise1(time * 19 + s) * tremor * 0.004; H.pos.y += PA.noise1(time * 17 + s * 3) * tremor * 0.004; }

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
          this.holdPos(H, held, H.lean, H.quat, H.pose, tp);
          if (slip && !H.press) { tp.y -= slip * 0.011; tp.x += held.nx * slip * 0.005; tp.z += held.nz * slip * 0.005; }
          H.pos.copy(tp).add(H.off);
        }

        // the arm that carries it: the hand stays where a shoulder, an elbow and a wrist can have it
        this.armO.w = pl.world; this.armO.dt = dt; this.armO.ext = ext; this.armO.elbowBack = elbowBack; this.armO.body = B && B.deadK <= 0 ? B : null;
        this.arm(H, i, S, pinned ? tq : H.quat, this.armO);
        this.armO.elbowAt = null; this.armO.elbowK = 0;
        if (held && H.over > 0) {
          // the wrist would not turn that far: the hand, turned as far as it will, is set back on its edge
          this.holdPos(H, held, H.lean, H.quat, H.pose, tp);
          H.pos.copy(tp).add(H.off);
          this.bones(H, i, S);
        } else if (loose) for (let it = 0; it < 3 && this.keepOut(pl.world, H, clear) > 1e-4; it++) this.bones(H, i, S);
        if (B) { B.grabT[i] = come; if (come > 0) B.grab[i].copy(H.want); }
      }
      if (B) {
        B.scrTw = scrTw;
        B.shoulderCaps(this.S[0], this.S[1]);
        // a body that has fallen takes its arms with it
        if (B.deadK > 0) { this.root.quaternion.copy(B.tipQ); this.root.position.copy(B.tipP).applyQuaternion(B.tipQ).negate().add(B.tipP); this.root.position.y += B.tipY; }
        else { this.root.quaternion.identity(); this.root.position.set(0, 0, 0); }
      }
    }
  }

  // the body is built from the same shapes
  const lazy = (fn) => (...a) => { THREE = THREE || root.THREE; return fn(...a); };
  PA.HandGeo = { taperCapsule: lazy(taperCapsule), pillow: lazy(pillow), roundedBox: lazy(roundedBox) };
  PA.Hands = Hands;
  PA.HAND_POSES = POSES;
  PA.SKIN = SKIN;
})(typeof globalThis !== 'undefined' ? globalThis : this);
