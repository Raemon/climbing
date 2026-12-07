// hands.js — the climber's two hands, chalked and taped: geometry, poses, arm IK, and where each hand wants to be.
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

  const FIN = [
    { x: -0.027, z: -0.089, L: [0.040, 0.025, 0.021], r: 0.0086 },
    { x: -0.009, z: -0.092, L: [0.044, 0.028, 0.022], r: 0.0088 },
    { x: 0.009, z: -0.089, L: [0.040, 0.026, 0.021], r: 0.0083 },
    { x: 0.026, z: -0.082, L: [0.031, 0.019, 0.018], r: 0.0073 },
  ];
  const THUMB = { x: -0.031, y: -0.005, z: -0.026, L: [0.036, 0.028, 0.024], r: 0.0096 };
  const UPPER = 0.31, FORE = 0.29, SHRUG = 0.1;
  // finger segments (finger * 3 + segment) taped on the left and on the right hand
  const TAPE = [[3, 1], [0, 6]];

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

  // skin, chalked on the gripping side; pumped fingers go pale as the strength runs out
  function skinMaterial(U, chalk) {
    const m = new THREE.MeshPhysicalMaterial({ color: 0xc8957a, roughness: 0.58, metalness: 0.0, sheen: 0.35, sheenRoughness: 0.6, sheenColor: 0xffd8c0, envMapIntensity: 0.6 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U, { uInk: { value: 0 } }); // hands move with the eye: hatched on the page, not on the skin
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP; varying vec3 vObjN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position; vObjN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vObjP; varying vec3 vObjN; uniform float uGlow;
        float paHs(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        float paVn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(paHs(i), paHs(i + vec3(1,0,0)), f.x), mix(paHs(i + vec3(0,1,0)), paHs(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(paHs(i + vec3(0,0,1)), paHs(i + vec3(1,0,1)), f.x), mix(paHs(i + vec3(0,1,1)), paHs(i + vec3(1,1,1)), f.x), f.y), f.z); }
        float paChalk = 0.0;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 q = vObjP * 260.0; float n = paVn(q) * 0.6 + paVn(q * 2.7) * 0.4, big = paVn(vObjP * 55.0);
          float palm = smoothstep(0.1, -0.7, vObjN.y);
          paChalk = clamp(smoothstep(0.35, 0.75, n * 0.7 + palm * 0.55 + big * 0.25 - 0.1), 0.0, 1.0) * (0.35 + 0.65 * palm) * ${chalk.toFixed(2)};
          float pump = 1.0 - uGlow;
          diffuseColor.rgb *= 0.9 + 0.2 * big;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 0.92, 0.88), 0.35 * smoothstep(0.55, 0.8, paVn(vObjP * 90.0 + 3.0)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.8, 0.78) * diffuseColor.rgb * 1.25, pump * 0.45);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.89, 0.86), paChalk * 0.85); }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, paChalk);');
    };
    m.customProgramCacheKey = () => 'pa-skin' + chalk;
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

      // palm: a carved block, narrowing to the wrist, with the heel of the thumb
      const palm = pillow(0.0415, 0.0128, 0.046, 28);
      { const p = palm.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), t = (z + 0.046) / 0.092; p.setX(i, p.getX(i) * (1 - 0.24 * t * t)); p.setY(i, p.getY(i) * (1 + 0.1 * t)); } }
      add(inner, palm, skin, 0, 0, -0.05);
      const thenar = new THREE.SphereGeometry(1, 16, 12); thenar.scale(0.0165, 0.0115, 0.027);
      add(inner, thenar, skin, -0.023, -0.0065, -0.037).rotation.y = 0.35;
      const hypo = new THREE.SphereGeometry(1, 14, 10); hypo.scale(0.012, 0.009, 0.024);
      add(inner, hypo, skin, 0.024, -0.005, -0.034);
      add(inner, new THREE.SphereGeometry(0.0175, 18, 14), skin, 0, 0, -0.002);

      this.fingers = [];
      for (let f = 0; f < 4; f++) {
        const d = FIN[f];
        const base = new THREE.Group(); base.position.set(d.x, 0.0005, d.z); base.rotation.order = 'YXZ'; inner.add(base);
        const j = [base]; let parent = base, r = d.r;
        for (let k = 0; k < 3; k++) {
          add(parent, new THREE.SphereGeometry(r * 0.99, 12, 10), skin);
          add(parent, taperCapsule(r, r * 0.9, d.L[k], 0.16), skin);
          // tape round a finger or two, where a pocket once bit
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
          add(parent, new THREE.SphereGeometry(r * 0.99, 12, 10), skin);
          add(parent, taperCapsule(r, r * 0.9, d.L[k], 0.16), skin);
          if (k < 2) { const g = new THREE.Group(); g.position.z = -d.L[k]; parent.add(g); j.push(g); parent = g; }
          r *= 0.9;
        }
        this.thumb = j; }

      // forearm (points along -Z from the elbow to the wrist) and sleeve
      this.fore = new THREE.Group(); this.group.add(this.fore);
      const fg = taperCapsule(0.038, 0.027, FORE, 0.1);
      add(this.fore, fg, arm);
      // a cord tied round the wrist, and a second, older one
      if (side > 0) for (const z of [FORE - 0.034, FORE - 0.041]) add(this.fore, new THREE.TorusGeometry(0.0285 + (FORE - z) * 0.035, 0.002, 6, 22), cord, 0, 0, -z);
      // a soft cuff, pushed up past the wrist
      { const pts = []; const prof = [[0.0, 0.0415], [0.05, 0.0425], [0.09, 0.0405], [0.11, 0.0412], [0.12, 0.0442], [0.124, 0.0436], [0.122, 0.0398]];
        for (const [z, r] of prof) pts.push(new THREE.Vector2(r, z));
        const sl = new THREE.LatheGeometry(pts, 18); sl.rotateX(-Math.PI / 2);
        add(this.fore, sl, cloth); }
      add(this.fore, new THREE.SphereGeometry(0.0425, 14, 10), cloth);
      this.upper = new THREE.Group(); this.group.add(this.upper);
      const ug = new THREE.CylinderGeometry(0.0425, 0.047, UPPER, 14, 1, true); ug.rotateX(Math.PI / 2);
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
  let _a, _b, _c, _d, _e, _f, _g, _h, _m, _q, _q2, _eu;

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
  // how deep a point is in the rock (0 when it stands r clear of it)
  function depth(w, x, y, z, r) {
    const bs = w.query(x - r, y - r, z - r, x + r, y + r, z + r, QB);
    let worst = 0;
    for (let j = 0; j < bs.length; j++) {
      const b = bs[j];
      const dx = x - clamp(x, b.x0, b.x1), dy = y - clamp(y, b.y0, b.y1), dz = z - clamp(z, b.z0, b.z1), d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const pd = d > 1e-6 ? r - d : r + Math.min(x - b.x0, b.x1 - x, y - b.y0, b.y1 - y, z - b.z0, b.z1 - z);
      if (pd > worst) worst = pd;
    }
    return worst;
  }
  // points of a hand, in its own space (fingers along -z, the back of the hand +y), each with how much room it wants
  const HAND_PTS = [[0, 0.004, 0.012, 0.026], [0, -0.004, -0.055, 0.02], [0, -0.004, -0.11, 0.016]];

  class Hands {
    constructor(scene, U) {
      THREE = root.THREE;
      _a = V(); _b = V(); _c = V(); _d = V(); _e = V(); _f = V(); _g = V(); _h = V(); _m = new THREE.Matrix4(); _q = new THREE.Quaternion(); _q2 = new THREE.Quaternion(); _eu = new THREE.Euler();
      this.U = U;
      this.mats = {
        skin: skinMaterial(U, 1),
        arm: skinMaterial(U, 0.18),
        tape: new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.4 }),
        cord: new THREE.MeshStandardMaterial({ color: 0x8a2e24, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.4 }),
        cloth: new THREE.MeshPhysicalMaterial({ color: 0x8e4630, roughness: 0.88, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 0.5, sheen: 1, sheenRoughness: 0.5, sheenColor: 0xd8a080 }),
      };
      for (const k of ['tape', 'cord']) { this.mats[k].onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U, { uInk: { value: 0 } }); }; this.mats[k].customProgramCacheKey = () => 'pa-plain'; }
      this.mats.cloth.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U, { uInk: { value: 0 } }); };
      this.mats.cloth.customProgramCacheKey = () => 'pa-cloth';
      this.hands = [new Hand(-1, this.mats), new Hand(1, this.mats)];
      this.root = new THREE.Group();
      for (const h of this.hands) this.root.add(h.group);
      scene.add(this.root);
      this.wall = { nx: 0, nz: 1 };
      this.eLast = V(); this.eD = V(); this.eV = V(); this.eA = V(); this.eInit = false;
      this.runPhase = 0; this.breath = 0; this.wasGround = true; this.lastVy = 0; this.brace = 0; this.hop = 0;
      this.bf = V(); this.br = V(); this.S = [V(), V()]; this.zAxis = V(0, 0, 1);
    }

    fog(fn) { for (const k in this.mats) fn(this.mats[k]); }

    // orientation of a hand on an edge. m: 0 hanging below it … 1 pressing down on top of it.
    // roll turns the wrist in the plane of the wall (toward the forearm); tilt leans the fingers off the wall.
    gripQuat(hold, m, roll, tilt, out) {
      const nx = hold.nx, nz = hold.nz, tx = nz, tz = -nx, cr = Math.cos(roll), sr = Math.sin(roll);
      // hang: X = t·cos + up·sin, Y = n, Z = -up·cos + t·sin (the fingers point along -Z)
      _m.set(tx * cr, nx, tx * sr, 0, sr, 0, -cr, 0, tz * cr, nz, tz * sr, 0, 0, 0, 0, 1);
      out.setFromRotationMatrix(_m);
      if (tilt) { _c.set(tx, 0, tz); out.premultiply(_q.setFromAxisAngle(_c, tilt)); }
      if (m > 0.001) {
        // press: X = t, Y = up, Z = n
        _m.set(tx, 0, nx, 0, 0, 1, 0, 0, tz, 0, nz, 0, 0, 0, 0, 1);
        out.slerp(_q.setFromRotationMatrix(_m), m);
      }
      return out;
    }
    // wrist position that puts the gripping joint of that pose on the edge, for a hand turned to quat
    gripPos(H, hold, m, quat, pose, out) {
      const nx = hold.nx, nz = hold.nz, tx = nz, tz = -nx;
      const ref = hold.cls === 2 ? 0 : hold.cls === 1 ? 1 : 2;
      const gOut = ref === 0 ? 0.008 : ref === 1 ? 0.004 : 0.002, gUp = 0.0105;
      const lat = hold.two ? 0.018 * H.side : 0; // two-finger pockets sit under index and middle
      contactLocal(pose, ref, _a).applyQuaternion(quat);
      out.set(hold.x + nx * gOut + tx * lat - _a.x, hold.y + gUp - _a.y, hold.z + nz * gOut + tz * lat - _a.z);
      if (m > 0.001) {
        _a.set(0, 0, -0.05).applyQuaternion(quat);
        _b.set(hold.x - nx * 0.035 + tx * lat - _a.x, hold.y + 0.016 - _a.y, hold.z - nz * 0.035 + tz * lat - _a.z);
        out.lerp(_b, m);
      }
      return out;
    }
    // how far the wrist turns for a shoulder at S
    wristRoll(hold, S, m) {
      const a = (S.x - hold.x) * hold.nz - (S.z - hold.z) * hold.nx, b = hold.y - S.y;
      return clamp(Math.atan2(a, Math.max(0.16, b + 0.1)), -0.7, 0.7) * 0.8 * (1 - m);
    }
    // an open hand held just short of an edge, as far as the arm goes (R: where the arm is measured from)
    hover(H, hold, S, R, back, down, cap, outPos, outQuat, lat) {
      const m = smoothstep(hold.y - 0.02, hold.y + 0.42, S.y);
      this.gripQuat(hold, m, this.wristRoll(hold, S, m), 0.3 * (1 - m), outQuat);
      this.gripPos(H, hold, m, outQuat, POSES[gripName(hold)], outPos);
      outPos.x += hold.nx * back * (1 - m); outPos.z += hold.nz * back * (1 - m); outPos.y += 0.07 * m - down * (1 - m);
      if (lat) { outPos.x += hold.nz * lat; outPos.z -= hold.nx * lat; } // along the edge, to the body's right
      if (!R) return false;
      _a.copy(outPos).sub(R); const d = _a.length();
      if (d <= cap) return false;
      outPos.copy(R).addScaledVector(_a, cap / d);
      return true; // out of reach: held at the arm's length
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
      let F = lerp(0.03 + 0.15 * sw * walkK, 0.1 + 0.22 * sw, run);
      let Dn = lerp(-0.555 + 0.03 * Math.abs(sw) * walkK, -0.34 + 0.12 * Math.max(0, sw), run);
      let Lt = lerp(0.075, 0.035, run), a = lerp(0.1 + 0.3 * sw * walkK, 1.15 + 0.35 * sw, run);
      if (crouch) { F = lerp(F, 0.3, 0.75); Dn = lerp(Dn, -0.36, 0.75); Lt = 0.09; a = lerp(a, 1.2, 0.75); }
      tp.set(S.x + f.x * F + r.x * s * Lt, S.y + Dn, S.z + f.z * F + r.z * s * Lt);
      this.hangQuat(f, r, s, a, tq);
      if (brace > 0.01) {
        // a landing brings the hands up in front, palms down, to steady it
        tp.lerp(_f.set(S.x + f.x * 0.34 + r.x * s * 0.1, S.y - 0.24, S.z + f.z * 0.34 + r.z * s * 0.1), brace);
        tq.slerp(this.raisedQuat(S, _f, f, s, _q2), brace);
      }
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
        // the palm on the top of the step, fingers over its edge, the heel of the hand at the lip
        const m = smoothstep(P.y - 0.02, P.y + 0.42, S.y);
        P.pose = m > 0.45 ? 'flat' : gripName(P.lip);
        this.gripQuat(P.lip, m, this.wristRoll(P.lip, S, m) * 0.5, 0, outQuat);
        this.gripPos(H, P.lip, m, outQuat, POSES[P.pose], outPos);
        outPos.x -= P.lip.nx * 0.03 * m; outPos.z -= P.lip.nz * 0.03 * m; outPos.y += 0.006;
      } else {
        const th = Math.atan(P.sl) * 0.85, ct = Math.cos(th), st = Math.sin(th);
        P.pose = 'flat';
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
      if (!w || k <= 0.001) return;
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
    }

    update(dt, c) {
      // c: { player, eye:Vector3, yaw, pitch, bodyYaw, alpha, time, fwd:Vector3, visible }
      const pl = c.player, time = c.time;
      this.root.visible = c.visible !== false;
      const cy = Math.cos(c.bodyYaw), sy = Math.sin(c.bodyYaw);
      const cyl = Math.cos(c.yaw), syl = Math.sin(c.yaw);
      const sp = Math.hypot(pl.vel.x, pl.vel.z), vy = pl.vel.y;
      const grounded = pl.onGround && pl.mode === 'loco', hang = pl.mode === 'hang';
      if (grounded) this.runPhase += dt * (2.2 + sp * 0.95) * (sp > 0.3 ? 1 : 0);
      this.breath += dt;
      const tremor = pl.stamina < 0.32 && hang ? (0.32 - pl.stamina) * 0.5 : 0;
      const slip = hang ? smoothstep(0.3, 0.03, pl.stamina) : 0; // tired fingers creep toward the lip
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
      // two empty hands drawn to the same spot on an edge go either side of it
      const p0 = pl.hands[0].pre, p1 = pl.hands[1].pre;
      const share = p0 && p1 && pl.hands[0].state === 'free' && pl.hands[1].state === 'free' ? 0.11 * (1 - smoothstep(0.02, 0.24, Math.hypot(p0.x - p1.x, p0.y - p1.y, p0.z - p1.z))) : 0;

      const B = c.body, bf = this.bf.set(-sy, 0, -cy), br = this.br.set(cy, 0, -sy), dead = pl.mode === 'dead';
      const scr = B && grounded && !pl.sliding && roll === 0 ? B.scramble : 0;
      const gait = B ? B.phase : this.runPhase / (Math.PI * 2);
      let scrTw = 0;
      for (let i = 0; i < 2; i++) {
        const H = this.hands[i], h = pl.hands[i], s = H.side;
        // shoulder in world: the body's (as it stood, if it has fallen: the whole arm is tipped over with it below)
        const S = B ? _e.copy(B.deadK > 0 ? B.shRaw[i] : B.sh[i]) : _e.set(c.eye.x + cy * s * 0.26 + sy * 0.13, c.eye.y - 0.36, c.eye.z - sy * s * 0.26 + cy * 0.13);
        // the arm's true reach is measured from higher up than the sleeve hangs
        const R = _g.set(c.eye.x + cy * s * 0.19, c.eye.y - 0.2, c.eye.z - sy * s * 0.19);
        let om = 18, pom = 26, qRate = 14, pinned = false, life = 0, carry = 1, elbowBack = 0, clear = 1;
        const tp = H.tpos, tq = H.tquat;
        const view = (x, y, z) => { // offset in the yaw frame of the camera: +x right, +y up, -z ahead
          tp.set(c.eye.x + cyl * x + syl * z, c.eye.y + y, c.eye.z - syl * x + cyl * z);
        };
        const baseQuat = (rollA, pitch, yawOff) => { tq.setFromEuler(_eu.set(pitch, c.yaw + yawOff, rollA, 'YXZ')); };
        if (H.lastState === 'grip' && h.state !== 'grip') H.stagger(0.014, true);
        if (!scr && H.plant) H.plant.ok = false;

        if (h.state === 'grip' && h.hold) {
          // planted: the gripping joint stays on the edge while the wrist follows the arm
          const o = h.hold, gp = POSES[gripName(o)];
          const m = smoothstep(o.y - 0.02, o.y + 0.42, S.y);
          this.gripQuat(o, m, this.wristRoll(o, S, m), 0, tq);
          let caught = false;
          if (H.seq !== h.seq) { H.seq = h.seq; H.stagger(0.022); H.squeeze = 1; caught = true; }
          if (!H.init) H.quat.copy(tq);
          H.quat.slerp(tq, 1 - Math.exp(-(caught ? 200 : 22) * dt));
          this.gripPos(H, o, m, H.quat, gp, tp);
          if (slip) { tp.y -= slip * 0.011; tp.x += o.nx * slip * 0.005; tp.z += o.nz * slip * 0.005; }
          if (caught && H.init) { H.off.copy(H.pos).sub(tp); const l = H.off.length(); if (l > 0.1) H.off.multiplyScalar(0.1 / l); }
          H.off.multiplyScalar(Math.exp(-36 * dt));
          H.pos.copy(tp).add(H.off); H.vel.set(0, 0, 0);
          const t = H.aim(m > 0.5 ? POSES.flat : gp);
          if (slip && m <= 0.5) for (let f = 0; f < 4; f++) { t[f * 4 + 1] -= slip * 0.2; t[f * 4 + 2] += slip * 0.22; }
          pom = 34; pinned = true;
        } else if (h.state === 'reach' && h.hold) {
          // off the wall, across, and down onto the edge from just above it; lands on the tick the grip does
          const o = h.hold, gp = POSES[gripName(o)];
          const u = clamp((h.rt + c.alpha / 120) / h.rdur, 0, 1);
          const m = smoothstep(o.y - 0.02, o.y + 0.42, S.y);
          const bump = Math.sin(u * Math.PI), late = Math.sin(Math.PI * Math.pow(u, 1.7));
          this.gripQuat(o, m, this.wristRoll(o, S, m), 0.5 * bump * (1 - m), tq);
          this.gripPos(H, o, m, tq, gp, _f);
          if (H.lastState !== 'reach' || H.rhold !== o) { H.from.copy(H.init ? H.pos : _f); H.rhold = o; H.rdist = H.from.distanceTo(_f); }
          tp.copy(H.from).lerp(_f, 1 - (1 - u) * (1 - u));
          const lift = clamp(0.03 + 0.12 * H.rdist, 0.04, 0.13) * bump * (1 - m);
          tp.x += o.nx * lift; tp.z += o.nz * lift; tp.y += (0.012 + 0.03 * Math.min(1, H.rdist * 3)) * late;
          H.aim(POSES.reach, gp, smoothstep(0.4, 1, u) * 0.62);
          if (!H.init) H.quat.copy(tq);
          H.quat.slerp(tq, 1 - Math.exp(-34 * dt));
          if (dt > 1e-5) H.vel.copy(tp).sub(H.pos).multiplyScalar(1 / dt);
          H.pos.copy(tp);
          pom = 38; pinned = true; clear = 1 - smoothstep(0.72, 0.97, u);
        } else if (pl.mode === 'mantle' && pl.mt) {
          const mt = pl.mt, tx = mt.nz, tz = -mt.nx, u = mt.t / mt.dur;
          _m.set(tx, 0, mt.nx, 0, 0, 1, 0, 0, tz, 0, mt.nz, 0, 0, 0, 0, 1);
          tq.setFromRotationMatrix(_m);
          // both palms press the top; the left comes away first, the right gives the last push
          if (u < (s < 0 ? 0.66 : 0.8)) {
            tp.set(mt.px + tx * s * 0.2 - mt.nx * 0.07, mt.py + 0.03, mt.pz + tz * s * 0.2 - mt.nz * 0.07);
            H.aim(POSES.flat, POSES.spread, 0.35); om = 32; pom = 30; qRate = 22; carry = 0;
          } else { view(s * 0.26, -0.5, -0.2); H.aim(POSES.relaxed); om = 12; }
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
          H.aim(POSES.spread); om = 34; pom = 30;
        } else if (hang) {
          // a hand with nothing in it does not dangle. It waits low in the corner of the view, held ready on the
          // wall side of the body, and goes to the hold it would take when that hold is close enough to reach.
          // It goes to the rock where you look, held a little under that spot and off the face (further under it, and
          // to its own side, when you look out through the eye, so as not to hide the spot), as far as the arm goes.
          life = 1;
          const pre = !h.armed && h.pre, ao = c.aim || c.eye, Lk = c.fwd, fp = c.first !== false;
          let t = pl.world.raycast(ao.x, ao.y, ao.z, Lk.x * 4, Lk.y * 4, Lk.z * 4);
          if (!(t <= 1)) t = fp ? 0.12 : 0.6;
          const sd = fp ? 0.14 : 0.04, dw = fp ? 0.21 : 0.1;
          let ax = ao.x + Lk.x * 4 * t + wtx * s * sd, ay = ao.y + Lk.y * 4 * t - dw, az = ao.z + Lk.z * 4 * t + wtz * s * sd;
          const sn = S.x * wnx + S.z * wnz, an = ax * wnx + az * wnz, hi = sn - 0.14, lo = plane > -1e8 ? Math.min(plane + 0.08, hi) : sn - 0.36;
          const cn = clamp(an, lo, hi) - an; ax += wnx * cn; az += wnz * cn;
          ay = clamp(ay, S.y - 0.4, S.y + 0.78);
          const lookLat = clamp(Lk.x * wtx + Lk.z * wtz, -0.7, 0.7);
          let own = 1;
          if (pre) {
            this.hover(H, pre, S, null, 0.075, 0.05, 0, _f, tq, s * share);
            const k = 1 - smoothstep(0.56, 0.8, _f.distanceTo(_h.set(S.x, S.y + SHRUG, S.z)));
            tp.set(ax, ay + Math.sin(this.breath * 1.3 + s) * 0.005, az).lerp(_f, Math.max(k, 0.22));
            const t = H.aim(POSES.open, POSES[gripName(pre)], 0.42), r = POSES.ready;
            for (let q = 0; q < 20; q++) t[q] += (r[q] - t[q]) * (1 - k) * 0.7;
            om = 21; qRate = 16; pom = 22; carry = 1 - k; own = 1 - k;
          } else {
            tp.set(ax, ay, az);
            if (h.armed) { // asked to take something and nothing is there: it goes to the wall and feels about for it
              tp.y += 0.1 + 0.025 * Math.sin(time * 4.3 + s);
              const dl = 0.035 * Math.sin(time * 3.1 + s * 2), dn = lo - (tp.x * wnx + tp.z * wnz) + 0.035 * (1 - Math.max(0, Math.sin(time * 6.2 + s)));
              tp.x += wtx * dl + wnx * dn; tp.z += wtz * dl + wnz * dn;
            } else tp.y += Math.sin(this.breath * 1.2 + s) * 0.007;
            this.wall.nx = wnx; this.wall.nz = wnz;
            // below the shoulder the palm turns down, as if onto the top of something
            const m = smoothstep(tp.y - 0.02, tp.y + 0.42, S.y) * 0.8;
            this.gripQuat(this.wall, m, s * 0.22 - lookLat * 0.3, h.armed ? 0.14 : 0.35, tq);
            if (h.armed) H.aim(POSES.reach); else H.aim(POSES.ready, POSES.relaxed, 0.45);
            om = h.armed ? 24 : 17; qRate = 12;
          }
          // it never crosses the hand that holds on, and keeps near its own side of the body unless a hold calls it across
          const oh = pl.hands[1 - i];
          if (oh.state !== 'free' && oh.hold) {
            const g = s * ((tp.x - oh.hold.x) * wtx + (tp.z - oh.hold.z) * wtz) - 0.08;
            if (g < 0) { tp.x -= wtx * s * g; tp.z -= wtz * s * g; }
          }
          const side = s * ((tp.x - S.x) * wtx + (tp.z - S.z) * wtz) + 0.3;
          if (side < 0) { tp.x -= wtx * s * side * own; tp.z -= wtz * s * side * own; }
          _h.set(S.x, S.y + SHRUG, S.z); _a.copy(tp).sub(_h); const d = _a.length(); if (d > 0.63) tp.copy(_h).addScaledVector(_a, 0.63 / d);
        } else if (h.armed && pl.mode !== 'dead') {
          // asked to take something: the arm goes out to where you look
          life = 0.6;
          tp.copy(S).addScaledVector(c.fwd, 0.5); tp.y += 0.06;
          this.raisedQuat(S, tp, bf, s, tq);
          H.aim(POSES.ready, POSES.reach, 0.3); om = 24;
        } else if (h.pre && !grounded && pl.mode !== 'dead') {
          // in the air with an edge in reach: the hand goes out to it
          life = 0.5;
          carry = this.hover(H, h.pre, S, R, 0.1, 0.06, 0.7, tp, tq, s * share) ? 1 : 0;
          H.aim(POSES.reach, POSES[gripName(h.pre)], 0.25); om = 27; qRate = 18;
        } else if (pl.mode === 'wallrun') {
          view(s * 0.42, -0.28, -0.3); baseQuat(-s * 0.9, 0.5, s * 0.3); H.aim(POSES.open); om = 16;
        } else if (grounded) {
          life = 1;
          if (roll > 0) {
            view(s * 0.2, -0.66, -0.4); baseQuat(-s * 0.25, -0.35, -s * 0.2); H.aim(POSES.flat, POSES.spread, 0.5); om = 26;
          } else if (pl.sliding) {
            if (s < 0) { view(-0.36, -0.52, 0.02); baseQuat(0.3, -0.2, 0.4); H.aim(POSES.spread); }
            else { view(0.24, -0.3, -0.38); baseQuat(-0.9, 0.4, 0); H.aim(POSES.open); }
            om = 16;
          } else {
            // the arms hang at the sides, below the eye, and swing with the stride
            const run = B ? B.runK : clamp(sp / PA.TUNE.runSpeed, 0, 1);
            this.lowered(S, bf, br, s, sp, run, gait, pl.crouched, brace, tp, tq);
            tp.y += Math.sin(this.breath * 1.3 + s) * 0.004;
            H.aim(run > 0.5 ? POSES.loose : POSES.relaxed, POSES.spread, smoothstep(0.15, 0.7, brace)); om = 16 + run * 8 + brace * 10;
            elbowBack = 1 - brace; carry = 1;
            if (scr > 0.02 && this.plant(H, i, S, bf, br, s, pl.world, pl.pos.y + pl.stepOff, dt, _f, _q2)) {
              // scrambling: a hand on the rock ahead, or on its way there
              const k = smoothstep(0.03, 0.3, scr), moving = H.plant.t < 1;
              tp.lerp(_f, k); tq.slerp(_q2, k);
              H.aim(moving ? POSES.relaxed : POSES.relaxed, moving ? POSES.open : POSES[H.plant.pose], moving ? k * 0.7 : k);
              om = lerp(om, moving ? 70 : 48, k); qRate = lerp(qRate, 20, k); carry = 1 - k; elbowBack *= 1 - k;
              if (moving) scrTw += s * 0.28 * k; // the chest turns a little after the reaching hand
            }
            if (h.pre) {
              // standing where an edge can be taken: the hand comes up toward it
              const k = pl.crouched ? 0.75 : 0.7;
              this.hover(H, h.pre, S, R, 0.1, 0.08, 0.62, _f, _q2, s * share);
              tp.lerp(_f, k); tq.slerp(_q2, k);
              H.aim(POSES.ready, POSES.relaxed, 0.35); om = 20;
            }
          }
        } else if (dead && B) {
          this.lowered(S, bf, br, s, 0, 0, 0, false, 0, tp, tq);
          H.aim(POSES.loose); om = 10; carry = 0; elbowBack = 1;
        } else {
          // airborne: the arms drive up with a jump, float at the top, and come out wide in a fall
          life = 0.5;
          const rise = clamp(vy / 7, 0, 1), fall = smoothstep(-2, -11, vy);
          const wob = PA.noise1(time * 3.3 + s * 5) * 0.06 * fall, wob2 = PA.noise1(time * 2.7 + s * 9 + 3) * 0.07 * fall;
          view(s * (0.3 + 0.1 * fall - 0.03 * rise) + wob, -0.32 + 0.14 * fall + wob2 + 0.16 * rise * (0.4 + 0.6 * this.hop), -0.38 - 0.06 * fall - 0.04 * rise);
          baseQuat(-s * (0.9 - 0.7 * fall), 0.55 - 0.3 * fall + 0.2 * rise, s * (0.15 + 0.2 * fall));
          H.aim(POSES.open, POSES.spread, fall > 0.4 ? 1 : 0.25 * rise); om = 15;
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
        if (!(h.state === 'grip' && h.hold) && pl.mode !== 'mantle') this.keepOut(pl.world, H, clear);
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

        // arm: two-bone IK from shoulder to wrist; the elbow hangs down and out, and flares as the hand goes overhead
        const W = H.pos;
        const over = smoothstep(0.05, 0.55, W.y - S.y);
        S.y += SHRUG * over; S.x -= sy * 0.07 * over; S.z -= cy * 0.07 * over; // the shoulder lifts and comes forward as the arm goes up
        _a.copy(W).sub(S);
        let d = _a.length(), k = 1;
        const full = (UPPER + FORE) * 0.995;
        // a hold taken at full stretch is ahead of the body for a moment: the arm gives a little, and only then does
        // the shoulder follow (hauling the shoulder up puts the whole sleeve in front of the eye)
        if (d > full) {
          k = Math.min(d / full, 1.12);
          if (d > full * k) { S.addScaledVector(_a, (d - full * k) / d); _a.copy(W).sub(S); d = full * k; }
        }
        const U = UPPER * k, F = FORE * k;
        const dir = _a.multiplyScalar(1 / Math.max(d, 1e-5));
        const a0 = (U * U - F * F + d * d) / (2 * d);
        const hgt = Math.sqrt(Math.max(0, U * U - a0 * a0));
        // an arm at the side bends its elbow back
        const eb = elbowBack * (1 - over), out = (0.75 + 0.3 * over) * (1 - 0.7 * eb), dn = (-0.85 + 0.3 * over) * (1 - 0.75 * eb), bk = 0.25 + 0.75 * eb;
        _b.set(cy * s * out + sy * bk, dn, -sy * s * out + cy * bk);
        _b.addScaledVector(dir, -_b.dot(dir)).normalize();
        // the elbow swings round the line from shoulder to wrist, as far as it must to keep the arm out of the rock
        let ea = 0;
        const w = pl.world;
        if (w && hgt > 0.02) {
          const ec = this._ec || (this._ec = V()), at = (a) => {
            ec.copy(_b).applyAxisAngle(dir, a).multiplyScalar(hgt).addScaledVector(dir, a0).add(S);
            return depth(w, ec.x, ec.y, ec.z, 0.05) + depth(w, (ec.x + W.x) / 2, (ec.y + W.y) / 2, (ec.z + W.z) / 2, 0.04) + depth(w, (ec.x + S.x) / 2, (ec.y + S.y) / 2, (ec.z + S.z) / 2, 0.045);
          };
          let bd = at(H.elbowA || 0);
          ea = H.elbowA || 0;
          if (bd > 0.003 || ea !== 0) {
            const d0 = at(0);
            if (d0 <= 0.003) { ea = 0; bd = d0; }
            else for (const a of [0.4, -0.4, 0.8, -0.8, 1.25, -1.25, 1.7, -1.7, 2.3, -2.3]) { const dd = at(a); if (dd < bd - 1e-4) { bd = dd; ea = a; if (dd <= 0.003) break; } }
          }
        }
        H.elbowA = (H.elbowA || 0) + (ea - (H.elbowA || 0)) * (1 - Math.exp(-18 * dt));
        if (Math.abs(H.elbowA) < 1e-3) H.elbowA = 0;
        if (H.elbowA) _b.applyAxisAngle(dir, H.elbowA);
        const E = _c.copy(S).addScaledVector(dir, a0).addScaledVector(_b, hgt);
        H.upper.position.copy(S); H.upper.lookAt(E);
        H.upper.rotateY(Math.PI); // geometry runs along -Z
        H.fore.position.copy(E); H.fore.lookAt(W); H.fore.rotateY(Math.PI);
        H.upper.scale.z = k; H.fore.scale.z = k;
        H.hand.position.copy(W); H.hand.quaternion.copy(H.quat);
        this.S[i].copy(S);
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
})(typeof globalThis !== 'undefined' ? globalThis : this);
