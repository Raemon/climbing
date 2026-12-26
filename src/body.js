// body.js — the climber, whole: broad in the shoulder and thick in the arm and leg, in a short tunic and a long scarf,
// a pouch on the belt. The eye leads.
// The head sits on it, the spine hangs below it, and the legs find ground for the feet, or on the wall put each foot
// on a place and step it to the next as the body moves; they are a body's legs, as the arms are its arms. The arms and
// hands are in hands.js and hang from the shoulders made here.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep, angDiff } = PA;
  let THREE;

  // eye to neck base (down and back), neck base to the middle of the pelvis, and the joints off those
  const LOOK_BACK = 0.2, SCAN = [0.35, 0.6, 0.9], HIP_STAY = 0.5;
  const D = { neck: 0.19, neckBack: 0.07, spine: 0.52, shW: 0.178, shDrop: 0.05, hipW: 0.095, hipDrop: 0.07, thigh: 0.38, shin: 0.38, ankle: 0.078 };
  const COL = {
    skin: 0xb5805f, hair: 0x5e3320, tunic: 0x2f6468, hem: 0x234c50, scarf: 0xd49a2e, trousers: 0x3b3431,
    boot: 0x7a4a2a, rim: 0xa8743f, sole: 0x2a201a, belt: 0x3a2618, brass: 0xc49c52, canvas: 0xa8966e, eye: 0x1d1510, lip: 0xb07462,
  };
  const SEG = 6; // points along each scarf tail
  const CAND = [[0.6, 0], [0.6, 0.12], [0.6, -0.12], [0.95, 0], [0, 0.15], [0, -0.15], [0.95, 0.15], [0.95, -0.15]]; // where else a foot may stand: toward the body's middle, ahead, behind

  // the leg as a body has it: the knee folds no tighter than FOLD between hip and ankle, and turns out (from straight
  // ahead toward the side, radians) as far as it must to keep off the rock; the ankle bends the toes up toward the shin
  // and points them away from it only so far (sines of the angles); and the boot bears on the rock by the front of its
  // sole, `front` ahead of the ankle and `sole` below it, turned out by `turn` on the wall
  const LEG = D.thigh + D.shin, FOLD = 0.24, KNEE = [0.5, 0.8, 1.05, 1.3, 1.55, 1.8], ANKLE = { up: 0.5, dn: 0.82 };
  const FOOT = { front: 0.15, sole: 0.08, turn: 0.45 };
  // where else a smear is looked for, the nearest to the best place first: [toward the body's middle (-) or out, up]
  const SMEAR = [[0, 0], [0, 0.06], [0, 0.12], [-0.12, 0], [0.12, 0], [0, -0.12], [0, 0.24], [-0.12, 0.12], [0.12, 0.12], [-0.24, 0], [0, 0.36], [-0.12, 0.24], [-0.24, 0.12], [-0.24, 0.24]];

  // ---- how a person goes on two legs. A stride is two steps; for so much of it (duty) a foot is on the ground, going
  // back under the body, and for the rest it swings through. By speed (m/s): the seconds a stride takes, and the duty.
  // (A person walks at up to about 2 m/s, and goes over to a run with both feet off the ground between steps by 3.)
  // The walk the game gives (2.8 m/s) is past where a walk turns into a jog, so it is one, light and low. (The third: how
  // far behind the hips the middle of a foot's time on the ground is, metres: it lands a little ahead, leaves well behind)
  const STRIDE = [[0.3, 1.3, 0.64, 0], [1.4, 1.0, 0.59, -0.05], [1.9, 0.88, 0.52, -0.075], [2.8, 0.71, 0.365, -0.115], [4.2, 0.67, 0.28, -0.14], [6.2, 0.61, 0.215, -0.15]];
  function strideAt(sp, k) {
    const T = STRIDE;
    if (sp <= T[0][0]) return T[0][k];
    for (let i = 1; i < T.length; i++) if (sp <= T[i][0]) return lerp(T[i - 1][k], T[i][k], (sp - T[i - 1][0]) / (T[i][0] - T[i - 1][0]));
    return T[T.length - 1][k];
  }
  // The swing of a foot, at a walk and at a run, at even times from toe-off to landing: how far along (-1 where it left
  // the ground, 1 where it comes down), how high its ankle is over a foot flat on the ground, and how far the toe is
  // tipped up (+) or down. The heel rises first and trails, high behind at a run; the knee brings it through; it comes
  // down reaching, the toe a little up.
  const SWING = {
    walk: { o: [-1, -0.8, -0.2, 0.46, 0.94, 1], y: [0.051, 0.1, 0.09, 0.05, 0.03, 0.013], p: [-0.72, -0.85, -0.42, 0, 0.26, 0.3] },
    run: { o: [-1, -1.02, -0.3, 0.72, 1.24, 1], y: [0.055, 0.25, 0.38, 0.25, 0.09, 0.003], p: [-0.92, -1.35, -1.05, -0.35, 0.1, 0.05] },
  };
  function along(a, t) {
    const n = a.length - 1, x = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i, p1 = a[i], p2 = a[i + 1], p0 = i ? a[i - 1] : 2 * p1 - p2, p3 = i + 2 <= n ? a[i + 2] : 2 * p2 - p1;
    return p1 + 0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)));
  }
  // where a foot is at u of its stride: o along, y the ankle's rise, p the toe's tip; k: 0 a walk, 1 a run
  // (x: metres more along, as the foot turns up over its ball, or down off its heel, which stay where they are)
  const GAIT = { o: 0, y: 0, p: 0, x: 0 }, BALL = 0.1, HEEL = 0.055, HIGH = 0.063, PUSH = BALL - BALL * Math.cos(0.92) + HIGH * Math.sin(0.92);
  function pivot(p) {
    const c = Math.cos(p), n = Math.sin(p);
    if (p < 0) { GAIT.x = BALL - BALL * c - HIGH * n; GAIT.y = -BALL * n + HIGH * (c - 1); } else { GAIT.x = HEEL * c - HEEL - HIGH * n; GAIT.y = HEEL * n + HIGH * (c - 1); }
  }
  function gait(u, duty, k) {
    if (u < duty) {
      // heel down, foot flat, and the heel up off the ball of the foot as the body goes on over it
      const t = u / duty, off = smoothstep(lerp(0.5, 0.4, k), 1, t), p = lerp(0.3, 0.05, k) * (1 - smoothstep(0, 0.2, t)) - lerp(0.72, 0.92, k) * off * off * (1.6 - 0.6 * off);
      GAIT.o = 1 - 2 * t; GAIT.p = p; pivot(p);
    } else {
      const t = (u - duty) / (1 - duty);
      GAIT.x = PUSH * (1 - smoothstep(0, 0.3, t)) * lerp(0.66, 1, k);
      GAIT.o = lerp(along(SWING.walk.o, t), along(SWING.run.o, t), k); GAIT.y = lerp(along(SWING.walk.y, t), along(SWING.run.y, t), k); GAIT.p = lerp(along(SWING.walk.p, t), along(SWING.run.p, t), k);
    }
    return GAIT;
  }
  // a roll over the shoulder: how long it takes to come up out of, and how the tuck, and the turn over, go through it
  const ROLL = { time: 0.82, tuck: (u) => smoothstep(0, 0.17, u) * (1 - smoothstep(0.7, 0.98, u)), turn: (u) => 2 * Math.PI * smoothstep(0.05, 0.84, u) };

  // how far above its place a foot's ankle is: on a smear the heel is low, and the ankle about level with the toes
  const ankleUp = (a) => (a.kind === 'smear' ? 0 : D.ankle);

  let _a, _b, _c, _d, _m, _q, _q2, _eu;

  // p, the middle of a ball of radius r, moved out of the boxes bs the shortest way; true if it had to be
  function pushOut(bs, p, r) {
    let moved = false;
    for (let it = 0; it < 2; it++) {
      let worst = 0, wx = 0, wy = 0, wz = 0;
      for (let j = 0; j < bs.length; j++) {
        const b = bs[j], dx = p.x - clamp(p.x, b.x0, b.x1), dy = p.y - clamp(p.y, b.y0, b.y1), dz = p.z - clamp(p.z, b.z0, b.z1), d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d >= r) continue;
        let pd, ux, uy, uz;
        if (d > 1e-6) { pd = r - d; ux = dx / d; uy = dy / d; uz = dz / d; }
        else {
          // inside it: out by the nearest face
          const fx = Math.min(p.x - b.x0, b.x1 - p.x), fy = Math.min(p.y - b.y0, b.y1 - p.y), fz = Math.min(p.z - b.z0, b.z1 - p.z), m = Math.min(fx, fy, fz);
          pd = r + m; ux = uy = uz = 0;
          if (m === fx) ux = p.x - b.x0 < b.x1 - p.x ? -1 : 1; else if (m === fy) uy = p.y - b.y0 < b.y1 - p.y ? -1 : 1; else uz = p.z - b.z0 < b.z1 - p.z ? -1 : 1;
        }
        if (pd > worst) { worst = pd; wx = ux; wy = uy; wz = uz; }
      }
      if (worst <= 0) break;
      p.x += wx * worst; p.y += wy * worst; p.z += wz * worst; moved = true;
    }
    return moved;
  }

  // T, the way the toe points, brought within what the ankle allows about the shin (knee K to ankle A); true if it was not
  function ankleLimit(T, K, A) {
    const sx = A.x - K.x, sy = A.y - K.y, sz = A.z - K.z, sl = Math.hypot(sx, sy, sz), tl = T.length();
    if (sl < 1e-4 || tl < 1e-6) return false;
    const ux = sx / sl, uy = sy / sl, uz = sz / sl, c = (T.x * ux + T.y * uy + T.z * uz) / tl;
    if (c >= -ANKLE.up && c <= ANKLE.dn) return false;
    const cc = clamp(c, -ANKLE.up, ANKLE.dn), px = T.x / tl - c * ux, py = T.y / tl - c * uy, pz = T.z / tl - c * uz, pl = Math.hypot(px, py, pz);
    if (pl < 1e-4) return false;
    const k = Math.sqrt(1 - cc * cc) / pl;
    T.set(px * k + cc * ux, py * k + cc * uy, pz * k + cc * uz);
    return true;
  }

  // and no further round than the ankle and the shin together turn it from the way the knee points (F: that way, used
  // where the leg is too straight to say)
  const FOOT_TURN = 0.62;
  function footTurn(T, H, K, A, F) {
    const sx = A.x - K.x, sy = A.y - K.y, sz = A.z - K.z, sl = Math.hypot(sx, sy, sz) || 1, ux = sx / sl, uy = sy / sl, uz = sz / sl;
    let kx = K.x - (H.x + A.x) / 2, ky = K.y - (H.y + A.y) / 2, kz = K.z - (H.z + A.z) / 2;
    const w = smoothstep(0.03, 0.12, Math.hypot(kx, ky, kz)), kl = Math.hypot(kx, ky, kz) || 1;
    kx = (kx / kl) * w + F.x * (1 - w); ky = (ky / kl) * w + F.y * (1 - w); kz = (kz / kl) * w + F.z * (1 - w);
    let d = kx * ux + ky * uy + kz * uz; kx -= d * ux; ky -= d * uy; kz -= d * uz;
    const k2 = Math.hypot(kx, ky, kz);
    d = T.x * ux + T.y * uy + T.z * uz;
    const px = T.x - d * ux, py = T.y - d * uy, pz = T.z - d * uz, pl = Math.hypot(px, py, pz);
    if (k2 < 1e-4 || pl < 1e-4) return 0;
    kx /= k2; ky /= k2; kz /= k2;
    // (n: the shin's side, so that the turn has a sign)
    const nx = uy * kz - uz * ky, ny = uz * kx - ux * kz, nz = ux * ky - uy * kx;
    const a = Math.atan2(px * nx + py * ny + pz * nz, px * kx + py * ky + pz * kz), b = clamp(a, -FOOT_TURN, FOOT_TURN);
    if (a !== b) { const c = Math.cos(b) * pl, q = Math.sin(b) * pl; T.set(kx * c + nx * q + d * ux, ky * c + ny * q + d * uy, kz * c + nz * q + d * uz); }
    return Math.abs(a - b);
  }

  function plain(U, color, o) {
    const m = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.82, metalness: 0, envMapIntensity: 0.5 }, o));
    m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U); };
    m.customProgramCacheKey = () => 'pa-plain';
    return m;
  }
  // woven cloth: a fine weave and a little wear, fixed to the garment so it moves with it
  function cloth(U, color, o) {
    const m = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.9, metalness: 0, envMapIntensity: 0.45 }, o));
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vObjP;
        float pbH(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        float pbN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(pbH(i), pbH(i + vec3(1,0,0)), f.x), mix(pbH(i + vec3(0,1,0)), pbH(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(pbH(i + vec3(0,0,1)), pbH(i + vec3(1,0,1)), f.x), mix(pbH(i + vec3(0,1,1)), pbH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 q = vObjP * 900.0; float weave = 0.5 + 0.5 * sin(q.x + q.y * 0.7) * sin(q.z * 0.8 - q.y * 0.6);
          float wear = pbN(vObjP * 40.0) * 0.6 + pbN(vObjP * 110.0) * 0.4;
          diffuseColor.rgb *= 0.9 + 0.1 * weave + 0.16 * (wear - 0.5); }`);
    };
    m.customProgramCacheKey = () => 'pa-weave';
    return m;
  }

  // rings (y, half-width, half-depth, z shift) joined top to bottom, each a rounded-square section; closed at the top
  function loft(rows, seg, n) {
    const pos = [], idx = [], e = 2 / n;
    for (const [y, a, b, zs] of rows) for (let k = 0; k < seg; k++) {
      const ph = (k / seg) * Math.PI * 2, c = Math.cos(ph), s = Math.sin(ph);
      pos.push(a * Math.sign(c) * Math.pow(Math.abs(c), e), y, zs + b * Math.sign(s) * Math.pow(Math.abs(s), e));
    }
    for (let r = 0; r + 1 < rows.length; r++) for (let k = 0; k < seg; k++) { const a = r * seg + k, b = r * seg + ((k + 1) % seg); idx.push(a, b, a + seg, b, b + seg, a + seg); }
    const top = pos.length / 3; pos.push(0, rows[0][0] + 0.006, rows[0][3]);
    for (let k = 0; k < seg; k++) idx.push(top, (k + 1) % seg, k);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  // a limb segment: its geometry runs from the origin along -Z; point it from a joint at the next one
  function aim(g, from, to) { g.position.copy(from); g.lookAt(to); g.rotateY(Math.PI); }
  // a frame from three axes: x right, y up, z back
  function frame(g, x, y, z) { _m.makeBasis(x, y, z); g.quaternion.setFromRotationMatrix(_m); }

  class Body {
    constructor(scene, U) {
      THREE = root.THREE;
      _a = new THREE.Vector3(); _b = new THREE.Vector3(); _c = new THREE.Vector3(); _d = new THREE.Vector3();
      _m = new THREE.Matrix4(); _q = new THREE.Quaternion(); _q2 = new THREE.Quaternion(); _eu = new THREE.Euler();
      const G = PA.HandGeo, V = () => new THREE.Vector3();
      const M = (this.mats = {
        skin: plain(U, COL.skin, { roughness: 0.62 }), hair: plain(U, COL.hair, { roughness: 0.72 }), eye: plain(U, COL.eye, { roughness: 0.25 }), lip: plain(U, COL.lip, { roughness: 0.6 }),
        tunic: cloth(U, COL.tunic), hem: cloth(U, COL.hem, { side: THREE.DoubleSide }), scarf: cloth(U, COL.scarf, { side: THREE.DoubleSide }), trousers: cloth(U, COL.trousers),
        boot: plain(U, COL.boot, { roughness: 0.66 }), rim: plain(U, COL.rim, { roughness: 0.7 }), sole: plain(U, COL.sole, { roughness: 0.9 }),
        belt: plain(U, COL.belt, { roughness: 0.6 }), brass: plain(U, COL.brass, { roughness: 0.38, metalness: 0.7 }), canvas: cloth(U, COL.canvas),
      });
      this.hiddenMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, fog: false });
      this.root = new THREE.Group();
      scene.add(this.root);
      this.headMeshes = [];
      const add = (parent, geo, mat, x, y, z, head) => {
        const o = new THREE.Mesh(geo, mat); o.position.set(x || 0, y || 0, z || 0); o.castShadow = true; o.receiveShadow = true;
        parent.add(o); if (head) { o.userData.mat = mat; this.headMeshes.push(o); }
        return o;
      };
      const group = () => { const g = new THREE.Group(); this.root.add(g); return g; };
      const sphere = (r, a, b) => new THREE.SphereGeometry(r, a || 16, b || 12);

      // ---- chest: origin at the base of the neck; x right, y up the spine, z back
      const chest = (this.chest = group());
      // the tunic from the collar to under the belt: sloping shoulders, a deep chest, narrowing to the waist
      const tg = loft([[0.02, 0.062, 0.054, 0.004], [-0.012, 0.13, 0.08, 0.006], [-0.048, 0.183, 0.1, 0.006], [-0.1, 0.192, 0.113, 0.002], [-0.18, 0.181, 0.117, -0.006],
        [-0.27, 0.163, 0.107, -0.002], [-0.36, 0.149, 0.098, 0.002], [-0.44, 0.149, 0.099, 0.003], [-0.52, 0.151, 0.1, 0.003], [-0.6, 0.152, 0.102, 0.003]], 28, 2.6);
      add(chest, tg, M.tunic, 0, 0, 0.012);
      // a collar of the tunic, and the scarf wound round the neck above it
      const neckG = new THREE.CylinderGeometry(0.054, 0.062, 0.14, 14, 1, true); neckG.translate(0, 0.07, 0);
      this.neck = add(chest, neckG, M.skin, 0, -0.01, 0.006, true);
      const ring = new THREE.TorusGeometry(0.074, 0.032, 10, 24); ring.rotateX(Math.PI / 2); ring.scale(1, 1, 1.08);
      add(chest, ring, M.scarf, 0, 0.02, 0.004, true).rotation.x = 0.28;
      const ring2 = new THREE.TorusGeometry(0.07, 0.026, 10, 24); ring2.rotateX(Math.PI / 2);
      add(chest, ring2, M.scarf, 0, 0.055, 0.01, true).rotation.set(0.12, 0, 0.12);
      add(chest, sphere(0.034), M.scarf, -0.055, -0.012, -0.07, true).scale.set(1, 0.8, 0.7);
      // a strap across the chest, to the satchel at the left hip
      const strap = new THREE.TorusGeometry(0.2, 0.012, 6, 48); strap.rotateX(Math.PI / 2); strap.scale(1.04, 1, 0.66);
      add(chest, strap, M.belt, 0, -0.18, 0.014).rotation.z = 0.85;
      // the hem of the sleeves meets the shoulder: caps at each joint, moved with the arm (see shoulderCaps)
      const capG = sphere(0.066, 16, 12); capG.scale(1, 0.9, 1.05); capG.translate(0.004, -0.02, 0);
      this.caps = [add(this.root, capG, M.tunic), add(this.root, capG, M.tunic)];

      // ---- pelvis: origin in the middle of it
      const pelvis = (this.pelvis = group());
      const hg = G.pillow(0.136, 0.105, 0.094, 24);
      { const p = hg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = (0.105 - y) / 0.21; p.setX(i, p.getX(i) * (1 + 0.04 * t)); } hg.computeVertexNormals(); }
      add(pelvis, hg, M.trousers, 0, -0.01, 0.004);
      const belt = new THREE.TorusGeometry(0.152, 0.022, 8, 36); belt.rotateX(Math.PI / 2); belt.scale(1, 1, 0.71);
      add(pelvis, belt, M.belt, 0, 0.07, 0.006);
      add(pelvis, new THREE.BoxGeometry(0.046, 0.038, 0.012), M.brass, 0, 0.07, -0.118);
      // a pouch at the back of the belt
      const bag = new THREE.CylinderGeometry(0.042, 0.038, 0.08, 14); add(pelvis, bag, M.canvas, 0.035, 0.035, 0.15);
      const lip = new THREE.TorusGeometry(0.042, 0.008, 6, 16); lip.rotateX(Math.PI / 2); add(pelvis, lip, M.belt, 0.035, 0.076, 0.15);
      const dust = new THREE.CircleGeometry(0.036, 14); dust.rotateX(-Math.PI / 2); add(pelvis, dust, M.canvas, 0.035, 0.079, 0.15);
      // the satchel
      const sat = G.pillow(0.07, 0.06, 0.026, 14); add(pelvis, sat, M.boot, -0.2, -0.05, 0.03).rotation.y = -0.4;
      add(pelvis, new THREE.BoxGeometry(0.11, 0.035, 0.05), M.rim, -0.195, -0.005, 0.028).rotation.y = -0.4;
      // the tunic's skirt: a short flared ring from the belt, pushed out by the thighs as they swing (see drape)
      {
        const SK = 24, ROWS = 4, n = SK * ROWS, g = new THREE.BufferGeometry(), rest = new Float32Array(n * 3), idx = [];
        for (let r = 0; r < ROWS; r++) {
          const t = r / (ROWS - 1);
          for (let k = 0; k < SK; k++) { const ph = (k / SK) * Math.PI * 2, i = (r * SK + k) * 3; rest[i] = Math.cos(ph) * (0.152 + 0.04 * t); rest[i + 1] = 0.055 - 0.25 * t; rest[i + 2] = 0.004 + Math.sin(ph) * (0.108 + 0.04 * t); }
        }
        for (let r = 0; r + 1 < ROWS; r++) for (let k = 0; k < SK; k++) { const a = r * SK + k, b = r * SK + ((k + 1) % SK); idx.push(a, b, a + SK, b, b + SK, a + SK); }
        g.setAttribute('position', new THREE.BufferAttribute(rest.slice(), 3)); g.setIndex(idx); g.computeVertexNormals();
        this.skirt = add(pelvis, g, M.hem); this.skirt.frustumCulled = false;
        this.skirtRest = rest; this.skirtSeg = SK; this.thighs = [[V(), V()], [V(), V()]];
      }

      // ---- head: origin at the middle of the skull; x right, y up, z back. Hidden from the eye that is in it.
      const head = (this.head = group());
      const hs = new THREE.Group(); hs.scale.setScalar(1.06); head.add(hs);
      const skull = sphere(1, 28, 20); skull.scale(0.096, 0.112, 0.104); add(hs, skull, M.skin, 0, 0, 0, true);
      const jaw = sphere(1, 20, 14); jaw.scale(0.081, 0.064, 0.083); add(hs, jaw, M.skin, 0, -0.054, -0.022, true);
      add(hs, sphere(0.016, 10, 8), M.skin, 0, -0.016, -0.106, true).scale.set(0.9, 0.85, 1.2);
      for (const s of [-1, 1]) {
        add(hs, sphere(0.0125, 10, 8), M.eye, s * 0.036, 0.006, -0.094, true).scale.set(1, 1.25, 0.55);
        add(hs, new THREE.BoxGeometry(0.03, 0.007, 0.01), M.hair, s * 0.037, 0.03, -0.097, true).rotation.z = -s * 0.12;
        add(hs, sphere(0.02, 10, 8), M.skin, s * 0.094, -0.01, 0.006, true).scale.set(0.6, 1.2, 0.9);
      }
      add(hs, new THREE.BoxGeometry(0.026, 0.006, 0.01), M.lip, 0, -0.058, -0.096, true);
      // hair: a cap over the top and back, tufts swept back, a fringe over the brow
      const cap = sphere(0.114, 28, 20); cap.scale(1.0, 0.98, 1.04); add(hs, cap, M.hair, 0, 0.032, 0.02, true);
      const nape = sphere(1, 16, 12); nape.scale(0.085, 0.06, 0.06); add(hs, nape, M.hair, 0, -0.04, 0.07, true);
      const tuft = (r, h) => { const g = new THREE.ConeGeometry(r, h, 7, 1); g.translate(0, h / 2, 0); return g; };
      const rng = new PA.RNG(77);
      const tufts = [[0.2, 0.2, 0.04, 0.1], [-0.35, 0.5, 0.038, 0.095], [0.45, 0.6, 0.036, 0.09], [-0.1, 0.95, 0.042, 0.1], [0.3, 1.15, 0.04, 0.09], [-0.5, 1.3, 0.036, 0.085],
        [0.05, 1.55, 0.04, 0.085], [-0.75, 0.9, 0.034, 0.08], [0.8, 0.95, 0.034, 0.08], [-0.25, 1.85, 0.034, 0.07], [0.35, 1.8, 0.034, 0.07]];
      for (const [az, el, r, h] of tufts) {
        // on the cap at azimuth az (0: straight back) and angle el from the crown, leaning back and out
        const sx = Math.sin(el) * Math.sin(az), sy = Math.cos(el), sz = Math.sin(el) * Math.cos(az);
        const t = add(hs, tuft(r * 1.1, h * rng.range(0.75, 1.0)), M.hair, sx * 0.1, 0.032 + sy * 0.1, 0.02 + sz * 0.1, true);
        _a.set(sx * 0.55, sy * 0.45 + 0.05, sz * 0.55 + 0.8).normalize(); t.quaternion.setFromUnitVectors(_b.set(0, 1, 0), _a);
      }
      for (const [x, rz, len] of [[-0.05, 0.5, 0.075], [0.0, 0.1, 0.085], [0.05, -0.45, 0.07], [0.075, -0.8, 0.06]]) {
        const t = add(hs, tuft(0.03, len), M.hair, x, 0.09, -0.075, true);
        t.rotation.set(-2.25, 0, rz);
      }

      // ---- legs: thigh and shin point from joint to joint; the foot is set at the ankle
      this.legs = [];
      for (const s of [-1, 1]) {
        const thigh = group(), shin = group(), foot = group();
        add(thigh, G.taperCapsule(0.091, 0.071, D.thigh, 0.12), M.trousers);
        add(shin, sphere(0.071, 14, 10), M.trousers);
        add(shin, G.taperCapsule(0.069, 0.054, D.shin, 0.1), M.trousers);
        // a boot to mid-shin, its top turned down
        const shaft = new THREE.CylinderGeometry(0.067, 0.058, 0.19, 14, 1, true); shaft.rotateX(Math.PI / 2); shaft.translate(0, 0, -D.shin + 0.095);
        add(shin, shaft, M.boot);
        const fold = new THREE.TorusGeometry(0.069, 0.015, 6, 18); add(shin, fold, M.rim, 0, 0, -D.shin + 0.19);
        const boot = G.pillow(0.05, 0.044, 0.114, 18); add(foot, boot, M.boot, 0, -0.034, -0.05);
        add(foot, G.pillow(0.053, 0.012, 0.12, 14), M.sole, 0, -0.072, -0.05);
        add(foot, sphere(0.056, 14, 10), M.boot, 0, 0, 0.004);
        this.legs.push({ s, thigh, shin, foot, pos: V(), tgt: V(), vel: V(), toe: V(0, 0, -1), toeT: V(0, 0, -1), holdAt: V(), step: 0, stepFrom: V(), stepDur: 0.24, gy: 0, dk: 0, flag: 0, flagT: 0, scanT: s > 0 ? 0.06 : 0, knee: V(), hip: V(), at: null, best: null, want_: V(), deep: 0, about: V(), was: V(), carry: V(), carryT: 0, kdir: V(), mark: null, slack: 0, off: 0, offT: 0, strain: 0, wait: 0, kphi: KNEE[1] });
      }

      // ---- scarf tails, streaming behind
      this.tails = [];
      for (const [x, y, w] of [[-0.035, 0.0, 0.07], [0.03, -0.012, 0.062]]) {
        const g = new THREE.BufferGeometry(), n = SEG * 2;
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
        const idx = []; for (let i = 0; i + 1 < SEG; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        g.setIndex(idx);
        const mesh = new THREE.Mesh(g, M.scarf); mesh.castShadow = true; mesh.frustumCulled = false; this.root.add(mesh);
        const pts = [], old = [];
        for (let i = 0; i < SEG; i++) { pts.push(V()); old.push(V()); }
        this.tails.push({ x, y, w, mesh, pts, old, init: false });
      }

      // what hands.js reads: shoulder joints, and the body's own axes
      this.sh = [V(), V()]; this.shRaw = [V(), V()];
      this.tipQ = new THREE.Quaternion(); this.tipP = V(); this.tipY = 0; this.scramble = 0;
      this.fwd = V(0, 0, -1); this.right = V(1, 0, 0); this._r = V(1, 0, 0); this.up = V(0, 1, 0); this.back = V(0, 0, 1);
      this.N = V(); this.P = V(); this.P0 = V(); this.hipT = V();
      this.lean = { x: 0, v: 0 }; this.roll = { x: 0, v: 0 }; this.turnC = { x: 0, v: 0 }; this.turnH = { x: 0, v: 0 }; this.headY = { x: 0, v: 0 }; this.headP = { x: 0, v: 0 }; this.headT = 0; this.drop = 0; this.twist = 0; this.lookTw = 0;
      this.phase = 0; this.speed = 0; this.runK = 0; this.first = null; this.init = false; this.deadK = 0;
      this.grade = 0; this.sink = 0; this.up_ = 0; this.dn_ = 0; this.falls = []; this.elvis = 0;
      this.feetOn = 0; this.nextS = 1; this.held = [false, false]; this.shiftS = 0; this.shiftT = 0; this.mtFrom = null; this._l = []; this.look = 0; this.scrTw = 0;
      // the build of who is drawn (climbers.js): how far out from the middle the shoulder and hip joints are, how far apart
      // the feet stand, and how thick the trunk is that the arms keep clear of
      this.form = Body.FORM;
      // the pelvis and the chest as they are held, before a fall or a roll turns the whole body over (tipped)
      this._lq = new THREE.Quaternion(); this._la = V(); this._lp = V(); this._ch = V(); this._ca = V(); this._ck = V();
      this.pelvis0 = new THREE.Quaternion(); this.chest0 = new THREE.Quaternion(); this.tipped = false;
      this.strideK = 0; this.jogK = 0; this.rollU = 1; this.rollWas = 0; this.rollS = 1; this.tuck = 0; this.wS = 0; this.turnLean = { x: 0, v: 0 }; this.hipLead = { x: 0, v: 0 }; this.sq = { x: 0, v: 0 }; this.lastV = V(); this.rel = [V(), V()];
      this.wasHang = false; this.hangT = 0; this.footCool = 0; this.stepSide = 0; this.near = []; this.wf = {}; this._ri = {};
      // what the hands hold (where the wrist is wanted, and how much it counts), and how far the body has gone to them
      this.grab = [V(), V()]; this.grabT = [0, 0]; this.grabK = [0, 0]; this.strain = [0, 0]; this.cross = 0; this.room = 0; this.pull = V(); this._pw = V(); this._ps = [V(), V()]; this._pf = [0, 0];
    }

    fog(fn) { for (const k in this.mats) fn(this.mats[k]); }

    // the head (and the neck and the scarf at the throat) is not drawn for the eye inside it, but still throws its shadow
    setFirst(on) {
      if (on === this.first) return;
      this.first = on;
      for (const o of this.headMeshes) o.material = on ? this.hiddenMat : o.userData.mat;
    }

    // ground under (x, z), searched from y0 + up to y0 - down; null if none
    ground(w, x, y0, z, up, down) {
      const t = w.raycast(x, y0 + up, z, 0, -(up + down), 0);
      if (t > 1) return null;
      // (walking, on a bank of earth drawn as a slope, the feet go on the slope drawn: world.js rampAt; never on the
      // wall, hanging or mantling, where a foot is put on a place)
      const y = y0 + up - (up + down) * t;
      return this.onEarth && w.rampAt ? w.rampAt(x, z, y) : y;
    }

    update(dt, c) {
      const pl = c.player, mode = pl.mode, w = pl.world, time = c.time;
      const dead = mode === 'dead', abyss = dead && pl.deathCause === 'abyss';
      const vis = c.visible !== false && !(dead && !abyss && c.first);
      this.root.visible = vis;
      if (!vis) { this.init = false; return; }
      this.setFirst(!!(c.first || c.hideHead));
      dt = Math.min(dt, 1 / 20);
      // a body that has fallen is laid out from where its eye was when it fell, not from the eye on the ground
      if (dead && !abyss) { if (!this.deadEye) this.deadEye = c.eye.clone(); } else this.deadEye = null;
      // (on the wall the holds keep the body where it is: the heave, sway and shake of feel.js are the eye's alone)
      const fo = c.feel ? c.feel.own : null;
      // (and a long stride takes the whole body down between the feet: sink, from the last frame's legs)
      const sk = this.sink;
      // (the body's own rise and fall with the stride, in place of the eye's: at a walk it is highest over the planted
      // foot, at a run lowest)
      let bob = 0;
      if (!c.first && !dead) {
        const wb = this.strideK || 0, q = this.phase * 2, d = strideAt(this.speed, 2), k = this.jogK || 0;
        bob = wb * (lerp(0.017 * Math.cos(2 * Math.PI * (q - 0.62)), -lerp(0.024, 0.034, k) * Math.cos(2 * Math.PI * (q - d)), smoothstep(0.1, 0.5, k)) - (c.feel ? c.feel.gaitY : 0));
      }
      const e = this.deadEye || (fo || bob || sk > 1e-4 ? (this._e || (this._e = new THREE.Vector3())).set(c.eye.x - (fo ? fo.x : 0), c.eye.y - (fo ? fo.y : 0) - sk + bob, c.eye.z - (fo ? fo.z : 0)) : c.eye), v = dead && !abyss ? _b.set(0, 0, 0) : pl.vel, sp = Math.hypot(v.x, v.z);
      const grounded = pl.onGround && mode === 'loco', hang = mode === 'hang';
      this.onEarth = mode === 'loco';
      const mt = mode === 'mantle' && pl.mt, fast = mt && mt.kind === 'vault';
      const over = mt ? PA.overLip(mt) : 0;
      const tuck = smoothstep(0, 0.41, over) * (1 - smoothstep(0.49, 1, over));
      const by = c.bodyYaw, sb = Math.sin(by), cb = Math.cos(by);
      const f = this.fwd.set(-sb, 0, -cb), r = this._r.set(cb, 0, -sb), up = _d.set(0, 1, 0);
      this.speed = sp; this.jogK = smoothstep(1.5, 4.3, sp); this.runK = clamp((sp - PA.TUNE.walkSpeed) / (PA.TUNE.runSpeed - PA.TUNE.walkSpeed), 0, 1);
      // rock ahead too steep to walk upright: the body bends over it, and the hands go down to it (hands.js)
      let scrT = 0;
      if (grounded && !pl.sliding && !pl.crouched && pl.rollT <= 0) {
        // the steepest of the ground a step, two and three ahead (the way you go, or face when standing)
        const fy = pl.pos.y + pl.stepOff, mx = sp > 0.3 ? v.x / sp : f.x, mz = sp > 0.3 ? v.z / sp : f.z;
        for (const d of SCAN) {
          const gA = this.ground(w, pl.pos.x + mx * d, fy, pl.pos.z + mz * d, 1.1, 0.3);
          if (gA !== null && gA < fy + 1.05) scrT = Math.max(scrT, smoothstep(0.3, 0.72, (gA - fy) / Math.max(d, 0.5))); // (a wall is not ground)
        }
        scrT *= sp > 0.3 ? 1 : 0.7;
      }
      this.scramble += (scrT - this.scramble) * (1 - Math.exp(-(scrT > this.scramble ? 7 : 4) * dt));
      // the grade underfoot, the way the body goes (or faces, standing): + uphill
      if (grounded) {
        const fy = pl.pos.y + pl.stepOff, mx = sp > 0.3 ? v.x / sp : f.x, mz = sp > 0.3 ? v.z / sp : f.z;
        const ga = this.ground(w, pl.pos.x + mx * 0.55, fy, pl.pos.z + mz * 0.55, 0.7, 0.8), gb = this.ground(w, pl.pos.x - mx * 0.55, fy, pl.pos.z - mz * 0.55, 0.7, 0.8);
        const gT = clamp(((ga === null ? fy : Math.min(ga, fy + 0.6)) - (gb === null ? fy : Math.max(gb, fy - 0.6))) / 1.1, -1, 1);
        this.grade += (gT - this.grade) * (1 - Math.exp(-5 * dt));
      } else this.grade *= Math.exp(-2 * dt);
      {
        const mv = 0.45 + 0.55 * smoothstep(0.2, 1.2, sp), on = grounded && !pl.sliding ? 1 : 0;
        this.up_ = smoothstep(0.06, 0.6, this.grade) * mv * on; this.dn_ = smoothstep(0.06, 0.6, -this.grade) * mv * on;
      }

      // ---- how the spine hangs from the neck: lean (hips back as the chest goes forward) and roll (hips to one side)
      let lean = 0.04, roll = 0;
      const rise = clamp(v.y / 7, 0, 1), fall = smoothstep(-2, -11, v.y);
      // on the wall the hips come in over the feet, and go across over the one that stays on while the other steps
      if (hang) {
        // (standing on the feet the hips are in against the rock, the weight over the toes)
        lean = -0.3 * smoothstep(0, 1, this.feetOn) + 0.3 * (this.elbK || 0) + this.room; roll = -0.07 * this.stepSide;
        // hanging off one arm the hips swing out from under it (feel.js swings the eye the other way)
        if (c.feel) roll -= c.feel.bd.x * 1.2;
        // a pull up: the hips sink back out from the wall as the body gathers, then drive in to it on the heave
        if (pl.moveUp) {
          const u = (pl.heavePh || 0) % 1, g = u < 0.3 ? Math.sin(Math.PI * u / 0.3) : 0;
          lean += 0.16 * g - 0.3 * (pl.heave || 0);
          roll += (Math.floor(pl.heavePh) % 2 ? -1 : 1) * 0.085 * (pl.heave || 0);
        }
      }
      else if (mt) {
        lean = 0.08 + 0.13 * smoothstep(2, 6, mt.speedOut);
        if (mt.deep) lean += 0.32 * Math.sin(Math.PI * smoothstep(0.12, 0.74, mt.t / mt.dur));
      }
      else if (mode === 'wallrun' && pl.wr) { lean = 0.12; roll = pl.wr.side * 0.3; }
      else if (grounded) {
        if (pl.sliding) lean = -0.62;
        else lean = 0.015 + 0.07 * smoothstep(0.3, 2.8, sp) + 0.17 * this.runK + (pl.crouched ? 1.12 : 0) + 0.75 * this.scramble + (pl.rollT > 0 && c.first ? 0.9 : 0)
          // (into a hill, the chest out over it; down one, sat back on the heels)
          + (0.34 * this.up_ - 0.14 * this.dn_) * (1 - this.scramble);
      } else if (!dead) lean = 0.08 + 0.1 * this.runK - 0.1 * rise + 0.14 * fall;
      // on the ground: the body leans into a turn; goes with its hips toward where it is going, when that is not where
      // it looks; and standing, rests on one leg and then on the other
      {
        const cc = Math.exp(-6 * dt), ax = (v.x - this.lastV.x) / Math.max(dt, 1e-3), az = (v.z - this.lastV.z) / Math.max(dt, 1e-3);
        this.lastV.copy(v);
        const lat = grounded && sp > 1 ? clamp((ax * r.x + az * r.z) * 0.022, -0.2, 0.2) * smoothstep(1, 4, sp) : 0;
        PA.spring(this.turnLean, lat, 6, 1, dt);
        roll -= this.turnLean.x;
        let ang = 0;
        if (grounded && sp > 0.5 && !pl.sliding) { ang = Math.atan2(-(v.x * r.x + v.z * r.z), v.x * f.x + v.z * f.z); if (Math.abs(ang) > 1.75) ang -= Math.sign(ang) * Math.PI; }
        PA.spring(this.hipLead, clamp(ang * 0.62, -0.75, 0.75), 9, 1, dt);
        const st = grounded && sp < 0.15 && !pl.crouched && !pl.sliding ? 1 : 0;
        const w0 = Math.sin(time * 0.55) + 0.35 * Math.sin(time * 0.23 + 1);
        this.wS = this.wS * cc + (st * clamp(1.6 * w0, -1, 1)) * (1 - cc);
        roll += 0.06 * this.wS;
      }
      // On the wall the body turns to what the hands do. A hand reaching out to its own side, or up, brings that hip
      // and that shoulder in to the rock, side-on, which is what lets an arm reach further; and the hips swing out the
      // other way to balance. Hanging off one hand, the body turns open from it: the free side swings out from the
      // rock and the hips come under the hand. The chest goes first and the hips after it, each a little past where
      // it is going and back (this.turnC, this.turnH)
      let turnT = 0;
      // (where the knees have no room before the rock the hips come back out from it, and go in again when they have)
      { let tight = 0; if (hang) for (const g of this.legs) if (g.at) tight = Math.max(tight, g.deep); this.room = hang ? clamp(this.room + (tight > 0.012 ? Math.min(2.6, 60 * tight) : -0.12) * dt, 0, 0.42) : 0; }
      if (!hang) this.cross = 0;
      if (hang) {
        const tx = pl.hn.z, tz = -pl.hn.x;
        let ng = 0, gs = 0, busy = false;
        for (const h of pl.hands) {
          if (h.state === 'grip') { ng++; gs += h.side; continue; }
          if (h.state !== 'reach' || !h.hold) continue;
          busy = true;
          const o = h.hold, s = h.side, lat = smoothstep(0.12, 0.6, ((o.x - e.x) * tx + (o.z - e.z) * tz) * s), hi = smoothstep(0.2, 0.65, o.y - e.y);
          const k = Math.max(lat, 0.55 * hi);
          turnT += s * 0.42 * k; roll -= s * 0.13 * k * lat;
        }
        // (a hand on a hold across the body, or further round than its shoulder goes: the chest turns after it)
        const cr = clamp(this.strain[1] * 2.6, 0, 0.6) - clamp(this.strain[0] * 2.6, 0, 0.6);
        this.cross += (cr + 0.94 * this.cross - this.cross) * (1 - Math.exp(-9 * dt)); this.cross = clamp(this.cross, -0.7, 0.7);
        turnT += this.cross;
        // (a hand let go, the weight goes at once to the one that stays: the hips swing over toward it, and ease back
        // over half a second; the sim gives nothing before the hand goes, so this is the move's first beat. Seen from
        // outside: through the eye it would move the arms the view shows)
        for (let i = 0; i < 2; i++) {
          const h = pl.hands[i], o = pl.hands[1 - i], was = this.held[i];
          this.held[i] = h.state === 'grip';
          if (was && !this.held[i] && o.state === 'grip' && !c.first) { this.shiftS = o.side; this.shiftT = 0.5; }
        }
        if (this.shiftT > 0) { this.shiftT = Math.max(0, this.shiftT - dt); roll += this.shiftS * 0.2 * smoothstep(0, 0.35, this.shiftT); }
        // (a dropped knee turns its hip in over the foot)
        for (const g of this.legs) turnT += g.s * 0.3 * g.dk;
        // (seen from outside: through the eye, the arms the view shows stay where they were)
        if (ng === 1 && !busy && !c.first) { turnT += gs * lerp(0.3, 0.16, smoothstep(0, 1, this.feetOn)); roll += gs * 0.06; }
      }
      PA.spring(this.turnC, turnT, 8, 0.6, dt); PA.spring(this.turnH, turnT, 5.5, 0.65, dt);
      PA.spring(this.lean, lean, 11, 0.9, dt); PA.spring(this.roll, roll, 9, 0.9, dt);
      // The loaded shoulder stays down. The opposite hip opens out of
      // the way of the incoming knee. Drive this from the contact clock so
      // a short vault never completes while the spring is still winding up.
      const open = mt ? mt.lead * tuck : 0;
      const bank = mt && mt.bank ? mt.bank * smoothstep(0, 0.18, mt.t / mt.dur) * (1 - smoothstep(0.3, 0.66, over)) : 0;
      // Keep both shoulders square to a split lip until the low hand lets go.
      const turn = mt && mt.bank ? open * smoothstep(0.31, 0.56, over) : open;
      // a roll over the shoulder, from the moment of landing: the body folds up small, and all of it is turned over
      // together at the end (tumble). (Through the eye it is a deep stoop, as it was: the view does not go head over heels)
      if (pl.rollT > this.rollWas + 0.1 && !c.first) { this.rollU = 0; this.rollS = pl.lead > 0 ? 1 : -1; }
      this.rollWas = Math.max(0, pl.rollT);
      if (this.rollU < 1) this.rollU = mode !== 'loco' || c.first || (!grounded && v.y < -4) ? 1 : Math.min(1, this.rollU + dt / ROLL.time);
      const tk = (this.tuck = this.rollU < 1 ? ROLL.tuck(this.rollU) : 0);
      // (how much of a stride there is, eased; and the hips go over the foot that has the weight)
      this.strideK += ((grounded && !pl.sliding ? smoothstep(0.3, 1.8, sp) : 0) - this.strideK) * (1 - Math.exp(-10 * dt));
      const over1 = -0.045 * this.form.sway * lerp(1, 0.45, this.jogK) * Math.sin(this.phase * Math.PI * 2) * this.strideK * (1 - tk);
      const L = lerp(this.lean.x, 1.05, tk) + (fast ? 0.58 : 0.7) * tuck, R = this.roll.x * (1 - tk) + over1 + (fast ? 0.39 : 0.19) * turn + bank;
      // the hips turn with the leg that goes forward and the shoulders against them; the hip of the swinging leg drops
      const wk = this.strideK * (1 - tk), gs = Math.sin(this.phase * Math.PI * 2) * wk, sway = this.form.sway, gc = Math.cos(this.phase * Math.PI * 2) * wk;
      this.hipTurn = (fast ? 0.5 : 0.27) * open + 0.8 * this.turnH.x + this.hipLead.x * (1 - tk) - lerp(0.11, 0.17, this.runK) * sway * gc;
      this.list = (0.05 * this.wS - lerp(0.065, 0.05, this.jogK) * gs) * sway;
      // a twist of the chest toward where the eye looks, when the hips cannot follow it
      const tw = hang ? clamp(angDiff(by, c.yaw), -0.9, 0.9) * 0.35 : this.scrTw * this.scramble;
      this.lookTw += (tw - this.lookTw) * (1 - Math.exp(-8 * dt));
      this.twist = clamp(this.lookTw + this.turnC.x + 0.4 * this.hipLead.x * (1 - tk) + lerp(0.07, 0.2, this.runK) * gc, -0.95, 0.95);

      // looking down from inside the head, the body leans back out from under the eye, as you would to see your own
      // feet: the chest, belt and legs come into view below rather than the collar filling it
      const lookK = c.first && !dead ? smoothstep(0.2, 1.25, -c.pitch) : 0;
      this.look += (lookK - this.look) * (1 - Math.exp(-12 * dt));
      const N = this.N.copy(e).addScaledVector(up, -D.neck).addScaledVector(f, -(D.neckBack + LOOK_BACK * this.look));
      let sdx = -f.x * Math.sin(L) + r.x * Math.sin(R), sdy = -Math.cos(L) * Math.cos(R), sdz = -f.z * Math.sin(L) + r.z * Math.sin(R);
      // an arm is as long as it is: where a hand holds on further off than its arm reaches, the body goes to it. The
      // chest goes all the way and the hips part of it, so the body leans toward the hold
      const pull = this.pullTo(dt, c, N, f, r, sdx, sdy, sdz, dead);
      // on the elbows over a top the chest comes forward against the lip and up over it, so the shoulders stand over
      // the elbows (the sim's body is kept further out by its box; this is the drawn body only)
      let nEl = 0; for (const h of pl.hands) if (hang && h.state === 'grip' && h.elbow) nEl++;
      this.elbK = (this.elbK || 0) + (nEl / 2 - (this.elbK || 0)) * (1 - Math.exp(-6 * dt));
      if (this.elbK > 1e-3) { const k = smoothstep(0, 1, this.elbK); pull.addScaledVector(f, 0.21 * k); pull.y += 0.09 * k; }
      N.add(pull);
      if (tk) N.y -= 0.62 * tk;
      { const ax = sdx * D.spine - pull.x * HIP_STAY, ay = sdy * D.spine, az = sdz * D.spine - pull.z * HIP_STAY, l = 1 / Math.hypot(ax, ay, az); sdx = ax * l; sdy = ay * l; sdz = az * l; }
      // Flex into the lead foot as it takes weight, then straighten
      // gradually on the way back to a full stride.
      if (mt && mt.stand) {
        const plant = smoothstep(0.52, 0.73, over);
        N.y -= Math.max(0, N.y + sdy * D.spine - (mt.ey - PA.TUNE.eyeStand + 0.79)) * plant;
      }
      const P0 = this.P0.set(N.x + sdx * D.spine, N.y + sdy * D.spine, N.z + sdz * D.spine);
      // the pelvis leans less than the chest
      this.pelvis0.setFromEuler(_eu.set(-L * 0.55 + (mt ? 0.6 * tuck : 0), by + this.hipTurn, R * 0.5 + this.list, 'YXZ'));

      // ---- feet: where each one is wanted (ankle position) and which way its toe points
      this.footTargets(dt, c, pl, P0, f, r, grounded, hang, rise, fall);

      // the pelvis drops when a foot cannot otherwise reach its ground
      let need = 0;
      for (const g of this.legs) { this.hipAt(g, P0); const d = g.hip.distanceTo(g.tgt) - (D.thigh + D.shin) * (hang ? 0.985 : 0.994); if (d > need) need = d; }
      // (going along, they are carried at the height the longest reach of the stride needs, and let up slowly: they do not
      // duck for every step)
      const going = grounded && !pl.sliding ? this.strideK : 0;
      const dropT = hang ? clamp(need, 0, 0.08) : grounded ? clamp(need, 0, 0.08) * (1 - going) : 0;
      const sinkT = grounded && !pl.sliding ? clamp(this.sink + (need - 0.012) * (need > 0.012 ? 1 : 0.35), 0, 0.12) * going : 0;
      this.sink += (sinkT - this.sink) * (1 - Math.exp(-(sinkT > this.sink ? 12 : 1.6) * dt));
      this.drop += (dropT - this.drop) * (1 - Math.exp(-(dropT > this.drop ? 30 : 8) * dt));
      const P = this.P.copy(P0); P.y -= this.drop;

      // ---- death: a fall ends on the back, the body tipped over its feet
      this.deadK = dead && !abyss ? Math.min(1, this.deadK + dt / 0.55) : 0;

      // ---- chest and pelvis frames
      const Y = this.up.copy(N).sub(P).normalize(), Z = this.back.copy(f).negate();
      Z.addScaledVector(Y, -Z.dot(Y)).normalize();
      const X = _c.crossVectors(Y, Z);
      frame(this.chest, X, Y, Z);
      const twist = this.twist - (fast ? 0.52 : 0.24) * turn;
      if (twist) this.chest.quaternion.premultiply(_q.setFromAxisAngle(Y, twist));
      // (the shoulders tip the other way from the hips, which keeps the head over the feet)
      { const tip = hang || mt ? 0 : -(1.1 * R + 0.7 * this.list) * (1 - tk); if (tip) this.chest.quaternion.premultiply(_q.setFromAxisAngle(Z, tip)); }
      // a breath lifts and opens the chest (and off the wall, the shoulders with it)
      const br = c.feel && !dead ? c.feel.breath : 0;
      if (br) this.chest.quaternion.premultiply(_q.setFromAxisAngle(X, -0.05 * br));
      this.chest.position.copy(N);
      // (with nothing to pull on, the shoulders sit down and back)
      const ease = (this.easeK = (this.easeK || 0) + ((hang || mode === 'mantle' ? 0 : 1) - (this.easeK || 0)) * (1 - Math.exp(-9 * dt)));
      for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; _a.set(s * (this.form.shW - 0.012 * ease), -D.shDrop - this.form.slack * ease, 0.006 * ease).applyQuaternion(this.chest.quaternion); this.sh[i].copy(N).add(_a); if (!hang && mode !== 'mantle') this.sh[i].y += 0.012 * br; }
      this.pelvis.quaternion.copy(this.pelvis0);
      this.pelvis.position.copy(P);
      this.right.set(1, 0, 0).applyQuaternion(this.chest.quaternion); // hands use the chest's right

      // ---- head: on the eye, turned to where it looks (as far as a neck turns)
      let hy = clamp(angDiff(by, c.yaw), -1.25, 1.25), hp = clamp(c.pitch, -0.95, 0.85) * 0.85;
      const hy0 = by + hy, hp0 = hp;
      // Seen from outside, on the wall, the eyes go to the hold the next move is for: the one a hand is reaching for,
      // or else one a free hand has marked, or else where the view rests on the rock; and the head turns to them
      // a moment before the body does anything about it (it leads, on a quick spring; the chest and hips follow on
      // slower ones). Through the eye the head is the view, as it was.
      const gz = this.gaze(c, pl, e, hang);
      if (gz) { const dx = gz.x - e.x, dy = gz.y - e.y, dz = gz.z - e.z; hy = clamp(angDiff(by, Math.atan2(-dx, -dz)), -0.75, 0.75); hp = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.85, 0.8); }
      // (and when they come back to the view, the head comes round with them over a moment rather than at once)
      this.headT = gz ? 0.5 : Math.max(0, this.headT - dt);
      if (!this.init || this.headT <= 0) { this.headY.x = hy; this.headY.v = 0; this.headP.x = hp; this.headP.v = 0; }
      else { PA.spring(this.headY, hy, 13, 0.8, dt); PA.spring(this.headP, hp, 13, 0.8, dt); }
      // (turned to where the view looks, the head sits on the eye; turned further, to what the eyes go to, it turns
      // about the base of the skull, as a head does, not about its own eye)
      _eu.set(hp0, hy0, 0, 'YXZ'); _q.setFromEuler(_eu);
      _b.copy(e).add(_a.set(0, -0.05, 0.08).applyQuaternion(_q));
      _eu.set(this.headP.x - 1.75 * tk, by + this.headY.x * (1 - tk), 0, 'YXZ'); this.head.quaternion.setFromEuler(_eu);
      _a.set(0, 0.062, -0.002).applyQuaternion(this.head.quaternion);
      this.head.position.copy(_b).add(_a).add(pull);
      _a.set(0, 0.012, 0.078).applyQuaternion(this.head.quaternion);
      if (!c.first) {
        // Seen from outside the head sits on the neck, not on the eye: it nods and turns about the base of the skull,
        // which goes some of the way with the chest
        _q2.setFromEuler(_eu.set(0, by, 0)).slerp(this.chest.quaternion, 0.5);
        _b.set(0, 0.112 - this.form.neck, 0.02).applyQuaternion(_q2).add(N);
        this.head.position.set(0, 0.09, -0.025).applyQuaternion(this.head.quaternion).add(_b);
      } else if (mt) this.head.position.y = N.y + D.neck + _a.y;
      // (folded for a roll the head goes with the chest, the chin on it)
      // (and turned away from the shoulder it goes over)
      if (tk) this.head.quaternion.multiply(_q.setFromAxisAngle(_a.set(0, 0, 1), 0.45 * this.rollS * tk));
      if (tk) this.head.position.lerp(_a.set(-0.065 * this.rollS, 0.085, -0.155).applyQuaternion(this.chest.quaternion).add(N), tk);

      // ---- legs
      for (const g of this.legs) {
        this.hipAt(g, P);
        const H = g.hip, A = g.pos;
        // knees go forward and a little out; on the wall, out like a frog's, as far as clears the rock
        let K;
        if (hang) K = this.kneeOut(dt, g, H, A, f, r);
        else {
          // (with the hips, where they lead off to one side, and out a little)
          _b.set(0, 0, -1).applyQuaternion(this.pelvis0); _b.y = 0; _b.normalize().addScaledVector(r, g.s * this.form.knee);
          if (mt) {
            const kick = g.s === mt.lead ? tuck : smoothstep(0.4, 0.7, over) * (1 - smoothstep(0.7, 1, over));
            _b.addScaledVector(r, g.s * kick * (fast ? 0.5 : 0.5)).addScaledVector(up, kick * 1.2);
            // Against the face the knee must open out before it can come forward.
            const out = (H.x - mt.px) * mt.nx + (H.z - mt.pz) * mt.nz;
            const wall = (1 - smoothstep(0.2, 0.53, out)) * (1 - smoothstep(mt.py - 0.1, mt.py + 0.36, H.y));
            _b.addScaledVector(f, -1.12 * wall).addScaledVector(r, g.s * wall);
          }
          // (tucked for a roll, the knees come up to the chest)
          if (tk) _b.addScaledVector(up, 1.6 * tk);
          g.want_.copy(A); this.leg(g, _b, g.knee); K = g.knee;
        }
        // the foot goes no further round than its ankle lets it; one that is on the rock stays on it as it turns
        const turned = footTurn(g.toe, H, K, A, _a.set(0, 0, -1).applyQuaternion(this.pelvis0)) > 0.02;
        // (a foot the leg cannot keep on its place, for a hip or a knee that does not go that way, comes off it and hangs)
        g.offT = hang && g.at && g.step <= 0 && (Math.max(g.off, g.slack) > 0.026 || g.deep > 0.045) ? g.offT + dt * (1 + 60 * Math.max(0, g.deep - 0.045)) : 0;
        if (g.offT > 0.1) { g.at = null; g.best = null; g.offT = 0; g.drop = true; }
        if (this.init && (ankleLimit(g.toe, K, A) || turned) && hang && g.at && g.step <= 0) { this.footOn(g.at, g.toe, A); K = this.kneeOut(0, g, H, A, f, r); if (g.dk > 0) ankleLimit(g.toe, K, A); }
        if (hang && g.at && g.step <= 0) g.slack = this.footOn(g.at, g.toe, _c).distanceTo(A); else g.slack = 0;
        aim(g.thigh, H, K); aim(g.shin, K, A);
        g.foot.position.copy(A);
        // the foot: toe where it points (its -z), sole as level as that allows
        const tz = _b.copy(g.toe); if (tz.lengthSq() < 1e-6) tz.copy(f); tz.normalize().negate();
        const ty2 = _c.set(0, 1, 0).addScaledVector(tz, -tz.y);
        if (ty2.lengthSq() < 1e-4) ty2.copy(f).negate(); ty2.normalize();
        frame(g.foot, _a.crossVectors(ty2, tz), ty2, tz);
      }

      this.chest0.copy(this.chest.quaternion);
      if (this.classic !== false) this.drape();

      this.tipped = this.deadK > 0 || this.rollU < 1;
      if (this.deadK > 0) this.fallOver(pl, f, r); else if (this.rollU < 1) this.tumble(pl, f, r);
      if (this.classic !== false) this.scarf(dt, c, pl, f, r, time);
      this.init = true;
    }

    // where the eyes go on the wall, seen from outside (null: where the view looks)
    gaze(c, pl, e, hang) {
      if (c.first || !hang) return null;
      for (const h of pl.hands) if (h.state === 'reach' && h.hold) return h.hold;
      let best = null;
      for (const h of pl.hands) if (h.state === 'free' && h.pre && (!best || h.pre.y > best.y)) best = h.pre;
      if (best) return best;
      const a = c.aim || e, F = c.fwd;
      if (!F) return null;
      const t = pl.world.raycast(a.x, a.y, a.z, F.x * 5, F.y * 5, F.z * 5);
      if (!(t <= 1)) return null;
      const g = this._gz || (this._gz = new THREE.Vector3());
      return g.set(a.x + F.x * 5 * t, a.y + F.y * 5 * t, a.z + F.z * 5 * t);
    }

    // how far the base of the neck must move from N for the arms to reach what their hands hold (hands.js says where
    // the wrists are wanted, and how much each counts: a hand on its way to a hold counts more as it nears it)
    pullTo(dt, c, N, f, r, sdx, sdy, sdz, dead) {
      const want = this._pw, K = this.grabK, T = this.grabT, S = this._ps, far = this._pf;
      let any = false;
      for (let i = 0; i < 2; i++) {
        const t = dead || !this.init ? 0 : T[i];
        K[i] += (t - K[i]) * (1 - Math.exp(-(t > K[i] ? 40 : 9) * dt));
        if (K[i] < 0.004) K[i] = 0; else any = true;
      }
      want.set(0, 0, 0);
      if (any && PA.armShort) {
        for (let it = 0; it < 6; it++) {
          this.shouldersAt(N, want, f, sdx, sdy, sdz, S);
          for (let i = 0; i < 2; i++) {
            if (K[i] <= 0) continue;
            PA.armShort(S[i], this.grab[i], f, r, i ? 1 : -1, _a);
            const l = _a.length();
            if (it === 0) far[i] = l * (1 - K[i]); // (what a hand not yet counted in full is left short by)
            if (l > far[i] + 1e-5) { want.addScaledVector(_a, (l - far[i]) / l); if (K[1 - i] > 0) this.shouldersAt(N, want, f, sdx, sdy, sdz, S); }
          }
        }
        // only so far: beyond that the hand is not on its hold
        const h = Math.hypot(want.x, want.z), hm = 0.24;
        if (h > hm) { want.x *= hm / h; want.z *= hm / h; }
        want.y = clamp(want.y, -0.25, c.first ? 0.07 : 0.14);
      }
      return this.pull.copy(want);
    }
    // where the chest would put the shoulders with the base of the neck at N + p (as update lays the chest out)
    shouldersAt(N, p, f, sdx, sdy, sdz, out) {
      let ax = sdx * D.spine - p.x * HIP_STAY, ay = sdy * D.spine, az = sdz * D.spine - p.z * HIP_STAY;
      const l = D.spine / Math.hypot(ax, ay, az);
      const Y = _a.set(-ax * l, -ay * l + this.drop, -az * l).normalize(), Z = _b.copy(f).negate();
      Z.addScaledVector(Y, -Z.dot(Y)).normalize();
      const X = _c.crossVectors(Y, Z), ct = Math.cos(this.twist), st = Math.sin(this.twist);
      X.multiplyScalar(ct).addScaledVector(Z, -st);
      for (let i = 0; i < 2; i++) out[i].copy(N).add(p).addScaledVector(X, (i ? 1 : -1) * this.form.shW).addScaledVector(Y, -D.shDrop);
    }

    // the skirt hangs from the belt, and the thighs push it out of their way
    drape() {
      const pos = this.skirt.geometry.attributes.position, R = this.skirtRest, SK = this.skirtSeg, T = this.thighs;
      _q.copy(this.pelvis.quaternion).invert();
      for (let j = 0; j < 2; j++) { const g = this.legs[j]; T[j][0].copy(g.hip).sub(this.P).applyQuaternion(_q); T[j][1].copy(g.knee).sub(this.P).applyQuaternion(_q); }
      for (let i = 0; i < pos.count; i++) {
        let x = R[i * 3], y = R[i * 3 + 1], z = R[i * 3 + 2];
        if (i >= SK) for (const [h, k] of T) {
          const dx = k.x - h.x, dy = k.y - h.y, dz = k.z - h.z, L2 = dx * dx + dy * dy + dz * dz || 1e-6;
          const u = clamp(((x - h.x) * dx + (y - h.y) * dy + (z - h.z) * dz) / L2, 0, 1);
          const qx = h.x + dx * u, qy = h.y + dy * u, qz = h.z + dz * u, ex = x - qx, ey = y - qy, ez = z - qz, d = Math.hypot(ex, ey, ez), rr = 0.108;
          if (d < rr) { const m = d > 1e-5 ? rr / d : 0; x = d > 1e-5 ? qx + ex * m : qx; y = d > 1e-5 ? qy + ey * m : qy; z = d > 1e-5 ? qz + ez * m : qz - rr; }
        }
        pos.setXYZ(i, x, y, z);
      }
      pos.needsUpdate = true;
      this.skirt.geometry.computeVertexNormals();
    }

    // after hands.js has shrugged the shoulders: put the sleeve caps on them
    shoulderCaps(S0, S1) {
      this.caps[0].position.copy(S0); this.caps[1].position.copy(S1); this.caps[0].scale.x = -1;
      for (const o of this.caps) { o.quaternion.copy(this.chest.quaternion); if (this.tipped) this.tip(o, false); }
    }
    // turn an object over with the fallen body (its quaternion too, unless it already was)
    tip(o, turned) {
      o.position.sub(this.tipP).applyQuaternion(this.tipQ).add(this.tipP); o.position.y += this.tipY;
      if (turned !== true) o.quaternion.premultiply(this.tipQ);
    }

    hipAt(g, P) { g.hip.set(g.s * this.form.hipW, -D.hipDrop, 0).applyQuaternion(this.pelvis0).add(P); }

    // the leg laid from its hip to its ankle, the knee toward pole, and brought to what a leg does (joints.js): where
    // that is not where the ankle was asked to be, the ankle goes with it. Returns how far that was
    leg(g, pole, K) {
      const H = g.hip, A = g.pos, Q = this.pelvis0, tight = smoothstep(0.52, 0.3, H.distanceTo(A));
      // (folded tight, a knee stays on the side it is on: it does not flick over as the foot goes by the hip)
      if (this.init && tight > 0 && g.kdir.lengthSq() > 0.5) pole.normalize().lerp(this._lp.copy(g.kdir).applyQuaternion(Q), 0.8 * tight);
      this.ik(H, A, pole, K);
      let o = PA.Joints.legFit(H, K, A, Q, g.s, D.thigh, D.shin), off = 0;
      // (moved off its place, it is laid toward it again from the knee it can have, which mostly finds a way)
      for (let it = 0; it < 3 && o.off > 0.004; it++) {
        const w = this._lw || (this._lw = new THREE.Vector3());
        if (it === 0) w.copy(this._la.copy(g.want_)); else w.copy(this._la);
        A.copy(w);
        const pk = this._lp.copy(K).sub(H).addScaledVector(_a.copy(A).sub(H), -0.5);
        this.ik(H, A, pk, K);
        o = PA.Joints.legFit(H, K, A, Q, g.s, D.thigh, D.shin);
        off = A.distanceTo(w);
      }
      g.kdir.copy(K).sub(H).addScaledVector(_a.copy(A).sub(H), -0.5).applyQuaternion(this._lq.copy(Q).invert()).normalize();
      return off;
    }

    // two-bone leg: knee from hip and ankle, bending toward pole; the ankle is pulled in if out of reach
    ik(H, A, pole, K) {
      const a = D.thigh, b = D.shin;
      _a.copy(A).sub(H);
      let d = _a.length();
      const mx = (a + b) * 0.999, mn = FOLD;
      if (d > mx) { _a.multiplyScalar(mx / d); A.copy(H).add(_a); d = mx; }
      else if (d < mn) { if (d < 1e-5) _a.set(0, -1, 0); else _a.multiplyScalar(1 / d); _a.multiplyScalar(mn); A.copy(H).add(_a); d = mn; }
      const dir = _a.multiplyScalar(1 / d);
      const a0 = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - a0 * a0));
      const p = _c.copy(pole).addScaledVector(dir, -pole.dot(dir));
      if (p.lengthSq() < 1e-6) p.set(0, 0, -1); p.normalize();
      return K.copy(H).addScaledVector(dir, a0).addScaledVector(p, h);
    }

    // where each foot goes
    footTargets(dt, c, pl, P0, f, r, grounded, hang, rise, fall) {
      const w = pl.world, v = pl.vel, sp = Math.hypot(v.x, v.z), mode = pl.mode, time = c.time;
      const up = _d.set(0, 1, 0);
      let om = 30, onWall = 0;
      const wasAir = this.airT > 0;
      if (!grounded && mode !== 'wallrun') this.groundT = 0;
      if (this.mtFrom && mode !== 'mantle') {
        // Resume mid-stance on the foot we just planted. No phantom heel
        // strikes, no interpolation from the floor below the obstacle.
        this.phase = (this.mtFrom.mt.lead > 0 ? 0.5 : 0) + lerp(0.25, 0.14, smoothstep(3, 6, sp));
        this.mtFrom = null;
        for (const g of this.legs) { g.u0 = undefined; g.gy = pl.pos.y; g.step = 0; g.vel.set(0, 0, 0); }
      }
      if (grounded || mode === 'wallrun') {
        const wr = mode === 'wallrun' && pl.wr;
        // (across or backward the steps are shorter and quicker, and so up a hill or down one, and crouched)
        const fwdK = sp > 0.1 ? (v.x * f.x + v.z * f.z) / sp : 1, tk = this.tuck;
        const T = strideAt(sp, 1) * (1 - 0.2 * (1 - Math.max(0, fwdK))) * (pl.crouched ? 0.72 : 1) * (1 - 0.13 * this.up_ - 0.1 * this.dn_), duty = strideAt(sp, 2);
        const A = sp > 0.15 ? (sp * T * duty) / 2 : 0, gk = this.jogK * (pl.crouched ? 0 : 1);
        if (A > 0 && !pl.sliding) this.phase = (this.phase + dt / T) % 1;
        const mx = sp > 0.05 ? v.x / sp : f.x, mz = sp > 0.05 ? v.z / sp : f.z, walking = smoothstep(0.15, 0.8, sp);
        for (const g of this.legs) {
          const u = (this.phase + (g.s > 0 ? 0.5 : 0)) % 1, G = gait(u, duty, gk), low = pl.crouched ? 0.55 : 1;
          let o = A * G.o + G.x * walking * low, lift = (G.y * low + (u >= duty ? 0.06 * this.up_ * Math.sin((Math.PI * (u - duty)) / (1 - duty)) : 0)) * walking, pitch = G.p * walking * low;
          // a heel coming down: what the ear hears and the eye feels (game.js)
          if (!wr && this.init && g.u0 !== undefined && u < g.u0 - 0.5 && walking > 0.3 && this.rollU >= 1 && this.falls.length < 4) this.falls.push({ s: g.s, sp, up: this.up_, dn: this.dn_ });
          g.u0 = u;
          // under the hip, or nearly on one line at a run; a foot comes down a little ahead of the body and leaves the
          // ground well behind it, the more so the faster it goes
          let wide = lerp(this.form.stance - 0.02, 0.035, gk) * g.s, ahead = 0.03 + strideAt(sp, 3) * walking * Math.max(0, fwdK), x, z, y;
          if (pl.crouched) { wide = 0.13 * g.s; ahead = 0.1; }
          if (pl.sliding) { const ld = g.s === pl.lead; wide = (ld ? 0.07 : 0.13) * g.s; ahead = ld ? 0.7 : 0.36; pitch = ld ? 0.6 : -0.1; lift = ld ? 0.04 : 0; o = 0; }
          x = P0.x + r.x * wide + f.x * ahead + mx * o; z = P0.z + r.z * wide + f.z * ahead + mz * o;
          let tx = f.x, tz = f.z;
          if (sp >= 0.15 || pl.crouched || pl.sliding || wr || tk) { g.mark = null; if (!wr) { const h = this.hipLead.x, ch = Math.cos(h), sh = Math.sin(h); tx = f.x * ch - r.x * sh; tz = f.z * ch - r.z * sh; } }
          else {
            // Standing, a foot stays where it is put, turned a little out, one a little ahead of the other; it is moved, by
            // a step, only when the body has turned or gone too far from over it, and one foot at a time.
            const e = pl.eye, ix = e.x + r.x * g.s * this.form.stance + f.x * (g.s > 0 ? 0 : -0.085), iz = e.z + r.z * g.s * this.form.stance + f.z * (g.s > 0 ? 0 : -0.085), ax = f.x * 0.97 + r.x * g.s * 0.24, az = f.z * 0.97 + r.z * g.s * 0.24, M = g.mark, other = this.legs[g.s < 0 ? 1 : 0];
            if (!M || (other.step <= 0 && g.step <= 0 && (Math.hypot(M.x - ix, M.z - iz) > 0.13 || M.tx * ax + M.tz * az < 0.8))) {
              if (M) { g.step = 1; g.stepFrom.copy(g.pos); }
              g.mark = { x: ix, z: iz, tx: ax, tz: az };
            }
            x = g.mark.x; z = g.mark.z; tx = g.mark.tx; tz = g.mark.tz;
          }
          if (wr) {
            // running on the wall: the planted foot is on its face, at the height the body passes
            const gap = pl.wr.nx !== 0 ? (x - pl.wr.plane) * pl.wr.nx : (z - pl.wr.plane) * pl.wr.nz;
            x -= pl.wr.nx * (gap - 0.1); z -= pl.wr.nz * (gap - 0.1);
            y = Math.max(pl.pos.y, P0.y - 0.78) + 0.05 + lift;
          } else {
            let gy = this.ground(w, x, pl.pos.y, z, 0.55, 0.9);
            // a foot over a drop comes back onto what the body stands on (a step up ahead it takes as it comes)
            if (gy === null || gy < pl.pos.y - 0.07 || gy > pl.pos.y + (sp > 0.3 && o > 0 ? 0.35 : 0.07)) {
              let bd = gy === null ? 9 : Math.abs(gy - pl.pos.y);
              for (const [k, a] of CAND) {
                const cx = lerp(x, pl.pos.x, k) + f.x * a, cz = lerp(z, pl.pos.z, k) + f.z * a, cg = this.ground(w, cx, pl.pos.y, cz, 0.55, 0.9);
                if (cg !== null && Math.abs(cg - pl.pos.y) < bd - 0.02) { bd = Math.abs(cg - pl.pos.y); gy = cg; x = cx; z = cz; if (bd < 0.03) break; }
              }
            }
            if (g.gy === null || g.gy === undefined || !this.init) g.gy = gy === null ? pl.pos.y : gy;
            else g.gy += ((gy === null ? pl.pos.y : gy) - g.gy) * (1 - Math.exp(-28 * dt));
            y = g.gy + D.ankle + lift;
            if (u >= duty && walking > 0.01 && !tk) {
              // a foot going up onto a rock rises to it before it goes over the edge, the knee high
              const t = (u - duty) / (1 - duty), gL = this.ground(w, P0.x + r.x * wide + f.x * ahead + mx * A, pl.pos.y, P0.z + r.z * wide + f.z * ahead + mz * A, 0.55, 0.9);
              if (gL !== null && gL > g.gy + 0.05) y = Math.max(y, lerp(g.gy, gL, smoothstep(0, 0.45, t)) + D.ankle + (0.04 + 0.05 * Math.min(1, (gL - g.gy) * 3)) * Math.sin(Math.PI * t));
            }
          }
          // a foot that must go somewhere else at once (onto the next rock, or back onto what the body stands on) steps
          // there: up, across and down, rather than sliding through the rock
          const jump = this.init ? Math.hypot(x - g.holdAt.x, y - g.holdAt.y, z - g.holdAt.z) : 0;
          g.holdAt.set(x, y, z);
          if (!wr && this.wasGround && jump > 0.12 + sp * dt * 2.5 && g.step <= 0) { g.step = 1; g.stepFrom.copy(g.pos); }
          if (g.step > 0) {
            g.step = Math.max(0, g.step - dt / 0.2);
            const k = 1 - g.step, kh = k * k * (3 - 2 * k), kv = 1 - (1 - k) * (1 - k), arc = Math.sin(Math.PI * k) * (0.05 + 0.4 * Math.max(0, y - g.stepFrom.y));
            g.tgt.set(lerp(g.stepFrom.x, x, kh), lerp(g.stepFrom.y, y, kv) + arc, lerp(g.stepFrom.z, z, kh));
          } else g.tgt.set(x, y, z);
          { const cp = Math.cos(pitch); g.toeT.set(tx * cp, Math.sin(pitch), tz * cp); }
          if (tk) {
            // folded up for a roll: the feet drawn in under the body, one before the other
            const b = g.s === this.rollS ? 0.2 : 0.09;
            g.tgt.lerp(_a.copy(P0).addScaledVector(r, g.s * 0.09).addScaledVector(f, b).setY(P0.y - 0.4), tk);
          }
        }
        // a planted foot stays where it was put: on steady ground the feet go straight to their marks
        this.groundT = grounded || mode === 'wallrun' ? (this.groundT || 0) + dt : 0;
        om = 0;
      } else if (hang) {
        onWall = this.wallFeet(dt, pl, P0, f, r);
      } else if (mode === 'mantle' && pl.mt) {
        this.overFeet(pl, P0);
        om = 0; // the trajectory already starts at the previous pose
      } else {
        // In the air the legs go with the body, and are eased about it. A running jump goes out as a stride: one knee
        // driven up before, the other leg trailing. Falling, they hang a little bent and apart, treading for balance,
        // and are held out ready under the body for the ground.
        const run = smoothstep(2.4, 5, sp) * (1 - 0.75 * fall), oo = 13;
        this.legs.forEach((g, i) => {
          const front = g.s === pl.lead, R = this.rel[i], T = _a, pad = 0.13 * fall * Math.sin(time * 6.5 + (front ? 0 : Math.PI));
          T.set(g.s * (0.1 + 0.07 * fall), -0.72 + 0.13 * rise + 0.07 * fall, (front ? 0.07 : -0.05) + 0.06 * fall + pad);
          if (front) { T.y += 0.17 * run; T.z += 0.3 * run; } else { T.y += 0.16 * run; T.z -= 0.36 * run; }
          if (!this.airT) { R.copy(g.pos).sub(P0); const d = g.vel; d.set(0, 0, 0); const x = R.x * r.x + R.z * r.z, z = R.x * f.x + R.z * f.z; R.set(x, R.y, z); }
          if (this.init) { const k = 1 / (1 + 2 * dt * oo + dt * dt * oo * oo); T.sub(R).multiplyScalar(dt * oo * oo); g.vel.addScaledVector(T, 1).multiplyScalar(k); R.addScaledVector(g.vel, dt); } else R.copy(T);
          g.tgt.set(P0.x + r.x * R.x + f.x * R.z, P0.y + R.y, P0.z + r.z * R.x + f.z * R.z);
          g.toeT.set(f.x, front ? -0.25 - 0.2 * fall : -0.75 + 0.3 * fall, f.z);
        });
        this.airT = (this.airT || 0) + dt;
        om = -1;
      }
      if (om !== -1) this.airT = 0;
      this.feetOn += ((onWall >= 1 ? 1 : 0) - this.feetOn) * (1 - Math.exp(-6 * dt));
      this.wasGround = grounded;
      if (hang) { this.wasHang = true; return; } // (wallFeet has put them where they go)
      if (this.wasHang) { this.wasHang = false; this.stepSide = 0; for (const g of this.legs) { g.at = g.best = null; g.step = 0; } }
      // Each ankle goes with its target; and where that changes at once to another (landing, setting off, ducking into a
      // slide, stopping), from where the foot was, over a fifth of a second, about the body
      const key = (grounded ? 1 : 0) + (pl.sliding ? 2 : 0) + (pl.crouched ? 4 : 0) + (sp > 0.15 ? 8 : 0) + (mode === 'wallrun' ? 16 : 0) + (mode === 'mantle' ? 32 : 0);
      const swap = this.init && key !== this.legKey; this.legKey = key;
      for (const g of this.legs) {
        const X = _b.copy(g.tgt).sub(P0), Y = g.about;
        if (this.init && mode !== 'mantle' && (swap || X.distanceTo(g.was) > 0.16 + sp * dt * 2)) { g.carry.copy(Y).sub(X); g.carryT = 1; }
        g.was.copy(X);
        if (g.carryT > 0) {
          g.carryT = Math.max(0, g.carryT - dt / 0.2);
          const k = g.carryT * g.carryT * (3 - 2 * g.carryT);
          X.addScaledVector(g.carry, k); g.tgt.copy(P0).add(X);
          // (never through the ground on the way)
          if (grounded) g.tgt.y = Math.max(g.tgt.y, pl.pos.y + D.ankle - 0.02);
        }
        Y.copy(g.tgt).sub(P0);
        if (this.init) ankleLimit(g.toeT, g.knee, g.pos);
        if (om === -1) { if (!wasAir) g.step = 0; g.pos.copy(g.tgt); g.toe.lerp(g.toeT, this.init ? 1 - Math.exp(-14 * dt) : 1); continue; }
        if (!this.init || om === 0) {
          if (this.init && dt > 1e-5) g.vel.copy(g.tgt).sub(g.pos).multiplyScalar(1 / dt); else g.vel.set(0, 0, 0);
          g.pos.copy(g.tgt); g.toe.lerp(g.toeT, this.init ? 1 - Math.exp(-(grounded && g.carryT <= 0 ? 70 : 20) * dt) : 1); continue;
        }
        const ff = 1 + 2 * dt * om, oo = om * om, hoo = dt * oo, hhoo = dt * hoo, di = 1 / (ff + hhoo);
        _a.copy(g.pos).multiplyScalar(ff).addScaledVector(g.vel, dt).addScaledVector(g.tgt, hhoo).multiplyScalar(di);
        g.vel.addScaledVector(_b.copy(g.tgt).sub(g.pos), hoo).multiplyScalar(di);
        g.pos.copy(_a);
        g.toe.lerp(g.toeT, 1 - Math.exp(-14 * dt));
      }
    }

    // Feet in ledge coordinates. Lift on the near side, cut across the
    // corner, then set the lead boot on one fixed patch while the other
    // heel folds up behind. On a running vault the boot sweeps out sideways.
    overFeet(pl, P) {
      const m = pl.mt, u = PA.overLip(m), fast = m.kind === 'vault';
      const top = m.ey - (m.stand ? PA.TUNE.eyeStand : PA.TUNE.eyeCrouch);
      const tx = m.nz, tz = -m.nx;
      if (!this.mtFrom || this.mtFrom.mt !== m) {
        this.mtFrom = { mt: m };
        for (const g of this.legs) g.stepFrom.copy(this.init ? g.pos : P);
      }
      for (const g of this.legs) {
        const lead = g.s === m.lead, from = g.stepFrom;
        const start = lead ? 0.02 : 0.32, end = lead ? (m.deep ? 0.7 : m.plant) : 1;
        // (the trailing foot stays on the face under the lip, walking up it with the hips, the knee bent and the toe
        // pressing, and goes up and over only once the lead foot has the weight: not out behind in the air)
        const lift = smoothstep(lead ? start : 0.5, lead ? 0.4 : 0.82, u);
        const sweep = smoothstep(lead ? 0.2 : 0.58, end, u);
        const arc = lift * (1 - smoothstep(lead ? 0.45 : 0.76, end, u));
        const swing = Math.sin(Math.PI * smoothstep(start, end, u));
        // While pulling, brace a toe and extend the leg as the hips rise.
        const load = m.deep ? smoothstep(0, 0.17, m.t / m.dur) : 0;
        const braceY = Math.min(m.py - 0.24, P.y - 0.64 + (lead ? 0.17 : 0));
        const y0 = lead ? lerp(from.y, braceY, load) : lerp(from.y, Math.min(m.py - 0.14, P.y - 0.62), Math.max(load, smoothstep(0, 0.5, u)));
        const lat = g.s * (0.13 + swing * (fast && lead ? 0.62 : 0.12));
        // Land under the hips, not at the eye's end point. Fold the
        // moving leg at the knee instead of sending a straight leg ahead.
        const depth = (m.px - m.ex) * m.nx + (m.pz - m.ez) * m.nz;
        const back = Math.min(depth - 0.11, (lead ? (fast ? 0.4 : 0.29) : 0.58) - (m.braked || 0));
        const ex = m.ex + tx * lat + m.nx * back, ez = m.ez + tz * lat + m.nz * back;
        const near = lead ? 0.24 : 0.16;
        const reach = Math.max(load, smoothstep(0, lead ? 0.35 : 0.56, u));
        const x = lerp(from.x, m.px + tx * lat + m.nx * near, reach);
        const z = lerp(from.z, m.pz + tz * lat + m.nz * near, reach);
        // On a split top, the leading foot may land on the lower block.
        // Probe at the eventual plant, once, and lower it only after the toe clears.
        if (m.bank && g.floorMt !== m) {
          const fx = m.ex + tx * g.s * 0.13 + m.nx * back, fz = m.ez + tz * g.s * 0.13 + m.nz * back;
          g.floorMt = m; g.floorY = this.ground(pl.world, fx, top, fz, 0.05, 0.4) ?? top;
        }
        const stepDown = m.bank ? (g.floorY - top) * smoothstep(end - 0.18, end, u) : 0;
        const y = lerp(y0, top + D.ankle, lift) + arc * (fast && lead ? 0.23 : 0.16) + stepDown;
        g.tgt.set(lerp(x, ex, sweep), y, lerp(z, ez, sweep));
        const forward = (P.x - g.tgt.x) * m.nx + (P.z - g.tgt.z) * m.nz;
        const limit = lead ? 0.22 + 0.23 * smoothstep(0.24, 0.56, u) : -0.24 + 0.38 * smoothstep(0.54, 0.94, u);
        const fold = Math.max(0, forward - limit) * smoothstep(start, start + 0.22, u) * (1 - smoothstep(end - 0.12, end, u)) * (lead ? 1 : lift);
        g.tgt.x += m.nx * fold; g.tgt.z += m.nz * fold;
        if (lead) g.tgt.y = Math.min(g.tgt.y, P.y - 0.13 + 0.08 * swing);
        else g.tgt.y += 0.18 * swing * lift + 0.035 * smoothstep(0.75, 1, u); // trailing heel is still lifted
        const turn = g.s * (0.1 + swing * (fast ? 0.75 : 0.38));
        g.toeT.set(-m.nx + tx * turn, -0.32 * (1 - lift) + (lead ? 0.22 : -0.36) * arc, -m.nz + tz * turn);
      }
    }

    // ---- feet on the wall. A foot is put on a place — the lip of an edge, a smear on the bare face, the ground at the
    // wall's foot — and stays on it while the body moves over it, the knee folding and opening. It leaves for a new
    // place by a step (off the rock, across, back on) when its leg is all but straight or folded tight, or the place is
    // too far to one side, or there is plainly a better one the way the body is going. One foot steps at a time, the
    // more strained first, and not while a hand is on its way to a hold unless it must; only when the body is hauled
    // up faster than that do both leave the rock. With nothing for them (the sim's word, player.js) the legs hang from
    // the hips and swing as the body moves. Returns how many feet are on.
    wallFeet(dt, pl, P0, f, r) {
      const w = pl.world, legs = this.legs, v = pl.vel, nx = pl.hn.x, nz = pl.hn.z, tx = nz, tz = -nx, W = this.wf;
      let plane = -1e9, busy = false;
      for (const h of pl.hands) {
        if (h.state !== 'free' && h.hold) plane = Math.max(plane, h.hold.x * nx + h.hold.z * nz);
        if (h.state === 'reach') busy = true;
      }
      if (plane < -1e8) plane = pl.eye.x * nx + pl.eye.z * nz - 0.31;
      // where the body is going: to where the hands will have it, and a little on if it is moving fast
      const q = pl.hq || pl.eye, e = pl.eye, vl = v.x * tx + v.z * tz;
      let gl = (q.x - e.x) * tx + (q.z - e.z) * tz + vl * 0.05, gy = q.y - e.y + v.y * 0.05;
      { const m = Math.hypot(gl, gy); if (m > 0.3) { gl *= 0.3 / m; gy *= 0.3 / m; } }
      W.w = w; W.nx = nx; W.nz = nz; W.tx = tx; W.tz = tz; W.plane = plane; W.gl = gl; W.gy = gy; W.vy = v.y;
      // what bare rock counts against a place: more when the sim has the climber standing on an edge, and much more
      // when neither foot is on one (then a foot goes to an edge if any is in reach)
      W.bare = pl.feet === 'ledge' && !legs.some((g) => g.at && g.at.kind !== 'smear') ? 1.1 : pl.feet === 'ledge' ? 0.5 : 0.3;
      // (and the holds it has them on: with neither foot on one yet, a foot may step higher or reach lower for one of
      // those, on its toes)
      W.sim = W.bare > 1 ? pl.footBoxes : null;
      // the side the next move goes to: a hand on its way to a hold, or else the one hand that is free. (It changes only
      // when a hand does one of those, so the feet do not shuffle while the body is still.) The foot on that side may
      // step high, and turn its knee down and in under a hip turned over it; the other stays long and low
      { let fr = 0, fs = 0; for (const h of pl.hands) { if (h.state === 'reach') this.nextS = h.side; else if (h.state === 'free') { fr++; fs = h.side; } }
        if (!busy && fr === 1) this.nextS = fs; }
      W.next = this.nextS;
      // (the sim has not looked for footing in its first moment on the wall)
      this.hangT = this.wasHang ? this.hangT + dt : 0;
      const none = pl.feet === 'none' && !pl.hangGrounded && this.hangT > 0.1, dur = clamp(0.27 - 0.07 * Math.hypot(vl, v.y), 0.15, 0.27);
      // the rock about the legs (for the knees, and for a foot that swings)
      w.query(P0.x - 1, P0.y - 1.15, P0.z - 1, P0.x + 1, P0.y + 0.35, P0.z + 1, this.near);

      if (!this.wasHang) for (const g of legs) {
        g.step = 0; g.best = null; g.scanT = 0; g.wait = 0;
        // feet that were on the ground are on it still, until they have somewhere to go
        g.at = this.wasGround && this.init ? { kind: 'ground', x: g.pos.x, y: g.pos.y - D.ankle, z: g.pos.z, nx, nz, in: 0, lift: 0, box: null } : null;
      }

      let mover = null, due = null, dueU = 0, on = 0;
      for (const g of legs) if (g.step > 0) mover = g;
      this.footCool = Math.max(0, this.footCool - dt);
      for (const g of legs) {
        if (none) { g.at = g.best = null; g.step = 0; continue; }
        const o = legs[g.s < 0 ? 1 : 0], hx = P0.x + r.x * g.s * this.form.hipW, hy = P0.y - D.hipDrop, hz = P0.z + r.z * g.s * this.form.hipW;
        // a flag: a hand going a long way out to the other side, the other foot on something, and this leg comes off
        // its place and swings out straight to its own side against the reach, for the balance; it stays out a moment
        // after the hand has landed, and then comes back to the rock
        let fk = 0;
        for (const h of pl.hands) if (h.state === 'reach' && h.hold && h.side === -g.s) fk = Math.max(fk, smoothstep(0.52, 0.86, ((h.hold.x - e.x) * tx + (h.hold.z - e.z) * tz) * h.side));
        g.flagT = fk > 0.5 && o.at && o.flag < 0.05 ? 0.3 : Math.max(0, g.flagT - dt);
        g.flag += clamp((g.flagT > 0 ? 1 : 0) - g.flag, -3 * dt, 6 * dt);
        if (g.flag > 0.02) { if (g.at) { g.at = null; g.step = 0; g.best = null; } continue; }
        if (g.at && g.at.box && g.at.box.dead) { g.at = null; g.step = 0; }
        let u = 3;
        if (g.at) {
          u = g.strain = this.footStrain(g, g.at, hx, hy, hz);
          // it cannot stay there: the foot comes off. (So too one the body is coming down onto faster than the feet can
          // step in turn: it drops off the rock rather than ride up past the hip folded tight, and waits for the other)
          // A fast descent can overtake the foot even mid-step.
          const overtaken = g.at.kind !== 'ground' && hy - this.drop - g.at.y - ankleUp(g.at) < 0.12;
          if (overtaken || (g.step <= 0 && (W.far > (g.at.kind === 'ground' ? 0.9 : 0.84) || W.far < 0.19 || u > 4))) {
            g.drop = overtaken || u > 4; g.at = null; g.step = 0; u = 3;
          }
        }
        if (g.step > 0) continue;
        g.scanT -= dt;
        if (g.scanT <= 0 || u >= 0.7) { g.scanT = 0.1; g.best = this.footPlace(g, o, hx, hy, hz); }
        // one that must move and has nowhere to go comes off, and hangs
        g.wait = g.at && !g.best && u >= 1.5 ? g.wait + dt : 0;
        if (g.wait > 0.3) { g.at = null; g.wait = 0; }
        if (!g.best) continue;
        // With weight settled on a good edge, a marginally better place
        // beside it isn't a reason to shuffle while the player rests.
        if (g.at && (pl.moveUp || Math.hypot(gl, gy) > 0.025 || g.at.kind === 'smear')) u = Math.max(u, g.best.gain / 0.28);
        // (of two as due, the foot on the side of the next move first: it is the one that may stand high)
        if (u >= 1 && u + (g.s === W.next ? 1e-3 : 0) > dueU) { due = g; dueU = u; }
      }
      // (a foot that has lost its place does not wait for the other to come down: on a hard pull they both go)
      if (due && (!mover || (!due.at && !due.drop && mover.step < 0.65)) && (this.footCool <= 0 || dueU >= 2) && (!busy || dueU >= 1.6 || !due.at)) {
        const g = due, o = legs[g.s < 0 ? 1 : 0];
        // (quicker when the other foot is waiting on it)
        g.at = g.best; g.best = null; g.drop = false; g.step = this.init ? 1 : 0; g.stepFrom.copy(g.pos); g.stepDur = dur * (o.at && o.strain > 0.6 ? 0.72 : 1);
        o.scanT = 0;
        mover = g;
      }
      this.stepSide = mover && mover.step > 0 && legs[mover.s < 0 ? 1 : 0].at ? mover.s : 0;

      const kT = 1 - Math.exp(-14 * dt);
      this.t_ = (this.t_ || 0) + dt;
      { const eT = smoothstep(0.4, 0.08, pl.stamina) * (pl.feet === 'smear' ? 1 : 0.8); this.elvis += (eT - this.elvis) * (1 - Math.exp(-3 * dt)); }
      for (const g of legs) {
        const hx = P0.x + r.x * g.s * this.form.hipW, hy = P0.y - D.hipDrop, hz = P0.z + r.z * g.s * this.form.hipW, a = g.at, T = g.toeT;
        if (a) {
          on++;
          // toes to the rock and turned out, as the knee is; on a smear the heel is low and the sole on the face; on
          // the ground the heel comes up when the leg has no more length
          // (on a dropped knee the foot is on its outside edge, the toe turned out further)
          const gr = a.kind === 'ground', turn = gr ? 0.25 : FOOT.turn + 0.5 * g.dk, ct = Math.cos(turn), st = Math.sin(turn) * g.s;
          // (on an edge the heel sits a little below the toe, so the calf is not holding the body on its toes)
          let pitch = a.kind === 'smear' ? 0.5 : 0.12, quick = false;
          if (gr) { a.lift = clamp(Math.hypot(a.x - hx, a.y + D.ankle - hy, a.z - hz) - (LEG + 0.05), 0, 0.075); pitch = -a.lift / 0.11; } // (the hips drop to it first)
          else {
            // a leg with no more length in it goes up on its toes
            const ext = clamp((Math.hypot(a.x + a.nx * 0.1 - hx, a.y + ankleUp(a) - hy, a.z + a.nz * 0.1 - hz) - (LEG - 0.04)) / 0.09, 0, 1);
            if (ext > 0) { pitch = lerp(pitch, -1.1, ext); quick = true; }
          }
          // (in a step the toe points down at where it is going, as the heel came up first to peel it off)
          if (g.step > 0) pitch -= 0.4 * smoothstep(0.1, 0.3, 1 - g.step) * (1 - smoothstep(0.6, 0.85, 1 - g.step));
          // a tired leg on a small foothold shakes: the heel bouncing on the toe
          else if (this.elvis > 0.01 && !gr) pitch += this.elvis * (a.kind === 'smear' ? 0.12 : 0.2) * Math.sin(this.t_ * 52 + g.s * 1.3) * (0.6 + 0.4 * PA.noise1(this.t_ * 7 + g.s * 3));
          T.set(-a.nx * ct + a.nz * st, pitch, -a.nz * ct - a.nx * st);
          if (this.init) ankleLimit(T, g.knee, g.pos);
          g.toe.lerp(T, !this.init ? 1 : quick ? 1 - Math.exp(-34 * dt) : kT);
          this.footOn(a, g.toe, g.tgt);
          if (g.step > 0) {
            // off the rock, across, and back on. It peels off first, straight out from the rock, before it goes
            // anywhere; going up it rises before it goes over, going down it goes over before it drops; it comes onto
            // its place from out in front, level with it, the toe last; and it keeps out of the rock on the way
            g.step = Math.max(0, g.step - dt / g.stepDur);
            const u = 1 - g.step, far = Math.min(0.6, g.tgt.distanceTo(g.stepFrom)), rise = g.tgt.y > g.stepFrom.y;
            const off = smoothstep(0, 0.2, u) * (1 - smoothstep(0.78, 1, u)), p = smoothstep(0.16, 0.76, u), arc = Math.sin(Math.PI * p);
            const fast = 1 - (1 - p) * (1 - p), slow = p * p * (3 - 2 * p) * p, ky = rise ? fast : slow, kh = rise ? slow : fast;
            const out = gr ? 0.02 : 0.07 + 0.11 * far, lift = gr ? 0.05 + 0.1 * far : 0.025 * arc + 0.02 * smoothstep(0, 0.2, u) * (1 - smoothstep(0.66, 0.84, u));
            g.tgt.set(lerp(g.stepFrom.x, g.tgt.x, kh) + nx * out * off, lerp(g.stepFrom.y, g.tgt.y, ky) + (gr ? lift * arc : lift), lerp(g.stepFrom.z, g.tgt.z, kh) + nz * out * off);
            if (g.step > 0) pushOut(this.near, g.tgt, 0.08); else this.footCool = 0.05;
          }
          if (this.init && dt > 1e-5) g.vel.copy(g.tgt).sub(g.pos).multiplyScalar(1 / dt); else g.vel.set(0, 0, 0);
          g.pos.copy(g.tgt);
        } else {
          // nothing under it: the leg hangs from the hip, the knee easy, and swings behind the body's moving. With
          // nothing for either foot it hangs as weight does: a little ahead of the hip, the knees softly bent and not
          // both alike, a little apart, the feet pointed
          if (none) g.tgt.set(hx - nx * (0.05 + 0.03 * g.s) + tx * g.s * 0.035, hy - 0.705 + 0.025 * g.s, hz - nz * (0.05 + 0.03 * g.s) + tz * g.s * 0.035);
          else g.tgt.set(hx + nx * (0.05 + 0.03 * g.s), hy - 0.69 + 0.025 * g.s, hz + nz * (0.05 + 0.03 * g.s));
          T.set(-nx * 0.45, -1, -nz * 0.45);
          // (flagged: out to its own side, nearly straight, a little off the rock, the toe pointed out along it)
          if (g.flag > 0) {
            const k = smoothstep(0, 1, g.flag);
            g.tgt.lerp(_a.set(hx + tx * g.s * 0.6 + nx * 0.14, hy - 0.42, hz + tz * g.s * 0.6 + nz * 0.14), k);
            T.lerp(_a.set(tx * g.s * 0.75 - nx * 0.2, -0.65, tz * g.s * 0.75 - nz * 0.2), k);
          }
          if (this.init) ankleLimit(T, g.knee, g.pos);
          g.toe.lerp(T, this.init ? kT : 1);
          if (!this.init) { g.pos.copy(g.tgt); g.vel.set(0, 0, 0); continue; }
          // (with nothing to stand on it swings free; between two places it only trails)
          // (swinging free it is a pendulum a leg long: slower, and slow to settle)
          const om = none ? 5 : 15, zt = none ? 0.2 : 1;
          g.vel.addScaledVector(_a.copy(g.tgt).sub(g.pos), om * om * dt).multiplyScalar(1 / (1 + 2 * zt * om * dt));
          g.pos.addScaledVector(g.vel, dt);
          // a swinging foot stops at the rock
          _a.copy(g.pos);
          if (pushOut(this.near, g.pos, 0.075)) { _a.sub(g.pos).negate(); const l = _a.length(); if (l > 1e-6) { const vn = g.vel.dot(_a) / l; if (vn < 0) g.vel.addScaledVector(_a, -vn / l); } }
        }
      }
      return on;
    }

    // how badly a foot wants to be elsewhere than a: at 1 and over it steps. (W.far: hip to ankle, with the foot there)
    footStrain(g, a, hx, hy, hz) {
      const W = this.wf, gr = a.kind === 'ground', off = gr ? 0 : 0.1, toes = a.sim ? 0.02 : 0;
      const ax = a.x + a.nx * off, ay = a.y + ankleUp(a), az = a.z + a.nz * off;
      const d = Math.hypot(ax - hx, ay - hy, az - hz), dl = Math.hypot(ax - hx - W.tx * W.gl, ay - hy - W.gy, az - hz - W.tz * W.gl);
      const lat = ((ax - hx) * W.tx + (az - hz) * W.tz) * g.s;
      W.far = d;
      // out of leg (now, or where the body is going), folded tight, too far out to its side or across the body; and on
      // the rock, too high: under the hip going down, where the feet go first, and a smear (with no edge to push on, it
      // is no use folded up under the hip) sooner than an edge
      const high = gr ? (ay - hy + 0.09) / 0.04 : W.gy < -0.02 ? (ay - (hy + W.gy) + 0.36) / 0.08 : (ay - hy + (a.kind === 'smear' ? 0.27 : 0.2 - 2 * toes)) / 0.06;
      return Math.max((d - (gr ? 0.825 : 0.74 + toes)) / 0.035, (dl - (gr ? 0.825 : 0.71 + toes)) / 0.035, (0.31 - 2 * toes - Math.min(d, dl)) / 0.05, (lat - (gr ? 0.46 : 0.33)) / 0.08, (-lat - 0.09) / 0.05, high);
    }

    // the best place for a foot, for where the body will be when the foot gets there: the ground if it is under the
    // body, else an edge to stand on, else a smear on the face. `gain` is how much better it is than where the foot is
    footPlace(g, o, hx, hy, hz) {
      const W = this.wf, w = W.w, nx = W.nx, nz = W.nz, tx = W.tx, tz = W.tz, s = g.s, ri = this._ri;
      const hl = hx * tx + hz * tz, hlL = hl + W.gl, hyL = hy + W.gy, up = clamp(W.vy / 0.8, -1, 1);
      // not across the other foot, nor on top of it
      const lo = o.at ? o.at.x * tx + o.at.z * tz : null;
      let latI = hlL + s * 0.1;
      if (lo !== null && (latI - lo) * s < 0.23) latI = lo + s * 0.23;
      const yI = Math.min(hyL - (0.66 - (up > 0 ? 0.14 : 0.12) * up), hy - 0.27);
      const ix = hx + tx * (latI - hl), iz = hz + tz * (latI - hl);
      // (a foot high under the hip goes out wide, under its knee, as a frog's does: the shins stand up rather than
      // slant in from knees spread wider than the feet)
      const wide = (y) => s * 0.17 * smoothstep(0.55, 0.32, hyL - y);
      // (a foot above where it would best be is a leg with push left in it: it counts less than one below)
      // (and with the other foot on an edge, only the foot on the side the next move goes to stands high: the other
      // goes low, to a smear if it must, rather than the two folding up level into a frog)
      const lowK = s !== W.next && o.at && o.at.kind !== 'smear' ? 0.8 : 0;
      const cost = (y, lat, pen) => (y > yI ? 0.75 : 1.4) * Math.abs(y - yI) + Math.abs(lat - latI - wide(y)) + pen + lowK * smoothstep(0.5, 0.36, hyL - y);
      // (y: the ankle's height there)
      // (on a hold the sim stands the climber on, a foot steps up nearly to the hip, or reaches down on its toes)
      const fits = (px, y, pz, lat, sim) => {
        const hi = sim ? 0.15 : 0.27, toes = sim ? 0.02 : 0;
        if (y > hyL - hi || y < hyL - 0.73 - toes || y > hy - Math.min(hi, 0.24) || Math.abs(lat - hlL - s * 0.1) > 0.32) return false;
        if (lo !== null && (lat - lo) * s < 0.2) return false;
        const d = Math.hypot(px + nx * 0.1 - hx - tx * W.gl, y - hyL, pz + nz * 0.1 - hz - tz * W.gl);
        // (and only where the hip and the knee will go: a place that would twist the leg is no foothold)
        return d > (sim ? 0.27 : 0.33) && d < 0.73 + toes && this.canStand(g, hx + tx * W.gl, hyL, hz + tz * W.gl, px + nx * 0.1, y, pz + nz * 0.1);
      };
      let best = null, bc = 1e9;
      // the ground, where it is under the body: wider apart the lower the hips come to it, so the knees have room to fold
      {
        const low = Math.min(hy, hyL);
        let gx = ix + nx * 0.05, gz = iz + nz * 0.05, gy0 = this.ground(w, gx, low - 0.5, gz, 0.38, 0.5 + Math.abs(W.gy));
        if (gy0 !== null) {
          const wide = clamp(0.64 - (hyL - gy0), 0, 0.46) * 0.72;
          if (wide > 0.01) {
            const g2 = this.ground(w, gx + tx * s * wide, gy0, gz + tz * s * wide, 0.12, 0.2);
            if (g2 !== null) { gx += tx * s * wide; gz += tz * s * wide; gy0 = g2; }
          }
          // (within easy reach: a foot on the ground stays on it further than one would go down to it)
          const lat = gx * tx + gz * tz;
          if (gy0 + D.ankle < low - 0.1 && Math.hypot(gx - hx - tx * W.gl, gy0 + D.ankle - hyL, gz - hz - tz * W.gl) < 0.84
            && (lo === null || (lat - lo) * s >= 0.16)) { bc = -0.4; best = { kind: 'ground', x: gx, y: gy0, z: gz, nx, nz, in: 0, lift: 0, box: null, cost: bc }; }
        }
      }
      // (with neither foot on anything, the top of a block the sim stands the climber on, as near as it is to where
      // the foot would go, and nearly up to the hip)
      if (!best && W.sim) for (const b of W.sim) {
        if (b.thin) continue;
        const px = clamp(ix, b.x0 + 0.06, b.x1 - 0.06), pz = clamp(iz, b.z0 + 0.06, b.z1 - 0.06), lat = px * tx + pz * tz;
        if (b.y1 + D.ankle > Math.min(hyL - 0.15, hy - 0.24) || Math.abs(lat - hlL - s * 0.1) > 0.4 || (lo !== null && (lat - lo) * s < 0.16)) continue;
        if (Math.hypot(px - hx - tx * W.gl, b.y1 + D.ankle - hyL, pz - hz - tz * W.gl) > 0.84) continue;
        const cs = cost(b.y1 + D.ankle, lat, -0.2);
        if (cs < bc) { bc = cs; best = { kind: 'ground', x: px, y: b.y1, z: pz, nx, nz, in: 0, lift: 0, box: null, cost: cs }; }
      }
      // edges
      if (!best) {
        const Ls = w.ledgesNear(hx, hz, 0.85, this._l, hyL - 0.86, hyL - 0.1);
        for (const Ld of Ls) {
          if (Ld.nx * nx + Ld.nz * nz < 0.6 || (Ld.box && Ld.box.dead)) continue;
          const sim = !!(W.sim && Ld.box && W.sim.includes(Ld.box));
          const wa = wide(Ld.y + D.ankle), m = Ld.hi - Ld.lo < 0.1 ? (Ld.hi - Ld.lo) / 2 : 0.05, t = clamp(Ld.alongZ ? iz + tz * wa : ix + tx * wa, Ld.lo + m, Ld.hi - m);
          const px = Ld.alongZ ? Ld.e : t, pz = Ld.alongZ ? t : Ld.e, lat = px * tx + pz * tz, dn = px * nx + pz * nz - W.plane;
          if (dn > 0.25 || dn < -0.32 || !fits(px, Ld.y + D.ankle, pz, lat, sim)) continue;
          const cs = cost(Ld.y + D.ankle, lat, (2 - Ld.cls) * 0.04);
          if (cs >= bc) continue;
          // room over the lip for the toe of a boot, and how far in it may go
          // (at the toe's own height and at the height of the boot over it: a slot lower than a boot is no foothold)
          const rt = Math.min(w.raycast(px + Ld.nx * 0.14, Ld.y + 0.045, pz + Ld.nz * 0.14, -Ld.nx * 0.24, 0, -Ld.nz * 0.24),
            w.raycast(px + Ld.nx * 0.14, Ld.y + 0.09, pz + Ld.nz * 0.14, -Ld.nx * 0.24, 0, -Ld.nz * 0.24));
          if (rt * 0.24 < 0.138) continue;
          bc = cs; best = { kind: 'edge', x: px, y: Ld.y, z: pz, nx: Ld.nx, nz: Ld.nz, in: rt > 1 ? 0.055 : clamp(rt * 0.24 - 0.152, 0, 0.055), lift: 0, box: Ld.box || null, cost: cs, sim };
        }
        // a smear: the face itself, where the foot would best be; or the nearest to that the leg can get to (higher,
        // where the face stands back from the body; further in, where it ends to one side)
        const top = Math.min(hyL - 0.28, hy - 0.25);
        for (const [dl, dy] of SMEAR) {
          const sy = clamp(yI, hyL - 0.7, top) + dy, wa = wide(sy), lat = latI + wa + dl * s, cs = cost(sy, lat, W.bare);
          if (cs >= bc) break;
          if (sy > top) continue;
          const jx = ix + tx * (wa + dl * s), jz = iz + tz * (wa + dl * s), back = W.plane + 0.45 - (jx * nx + jz * nz), ox = jx + nx * back, oz = jz + nz * back;
          ri.box = null; ri.axis = -1;
          const rt = w.raycast(ox, sy, oz, -nx * 0.9, 0, -nz * 0.9, ri);
          if (rt <= 1e-4 || rt > 1 || ri.axis === 1) continue;
          const px = ox - nx * 0.9 * rt, pz = oz - nz * 0.9 * rt, dn = 0.45 - 0.9 * rt;
          if (dn > 0.22 || dn < -0.36 || !fits(px, sy, pz, lat)) continue;
          bc = cs; best = { kind: 'smear', x: px, y: sy, z: pz, nx: ri.axis === 0 ? (nx > 0 ? 1 : -1) : 0, nz: ri.axis === 2 ? (nz > 0 ? 1 : -1) : 0, in: 0, lift: 0, box: ri.box, cost: cs };
          break;
        }
      }
      if (!best) return null;
      // against where it is now
      const a = g.at;
      if (a) {
        const lat = a.x * tx + a.z * tz;
        const ca = a.kind === 'ground' ? (best.kind === 'ground' ? -0.4 + Math.hypot(a.x - best.x, a.z - best.z) : -0.4)
          : cost(a.y + ankleUp(a), lat, a.kind === 'smear' ? W.bare : 0.04);
        best.gain = ca - bc;
      } else best.gain = 9;
      return best;
    }

    // where the ankle is with the foot on its place a, the toe pointing along T
    footOn(a, T, out) {
      if (a.kind === 'ground') return out.set(a.x, a.y + D.ankle + a.lift, a.z);
      const l = T.length() || 1, x = T.x / l, y = T.y / l, z = T.z / l;
      // (the foot's up: the world's, squared to the toe)
      const ux = -x * y, uy = 1 - y * y, uz = -z * y, ul = FOOT.sole / (Math.hypot(ux, uy, uz) || 1);
      // (with the toes pointed down the face it is the top of the toe that would go into it: the foot stands off by that)
      const lean = -(ux * a.nx + uz * a.nz) / (Math.hypot(ux, uy, uz) || 1), inn = (a.kind === 'edge' ? -a.in : 0.004) + Math.max(0, 0.075 * lean), over = a.kind === 'edge' ? 0.004 : 0;
      return out.set(a.x + a.nx * inn - x * FOOT.front + ux * ul, a.y + over - y * FOOT.front + uy * ul, a.z + a.nz * inn - z * FOOT.front + uz * ul);
    }

    // the knee on the wall: turned out from the rock as far as it must be to clear it, and no further
    kneeOut(dt, g, H, A, f, r) {
      const bs = this.near, less = g.at ? 0 : 0.45; // (a leg that hangs has its knee nearer the front)
      let pick = KNEE[0] - less, least = 1e9;
      for (let i = 0; i < KNEE.length; i++) {
        const ph = KNEE[i] - less;
        _b.copy(f).multiplyScalar(Math.cos(ph)).addScaledVector(r, g.s * Math.sin(ph));
        const K = this.ik(H, A, _b, g.knee);
        // (a turn it already has it keeps a little longer than it would take it up)
        const slack = ph <= g.kphi + 0.02 ? 0.012 : 0;
        // (as far as the hip turns, too: what it would be past that counts as so much rock)
        const dp = Math.max(PA.depthIn(bs, K.x, K.y, K.z, 0.082), PA.depthIn(bs, (K.x + A.x) / 2, (K.y + A.y) / 2, (K.z + A.z) / 2, 0.062)) + 0.1 * PA.Joints.legFit(H, K, A, this.pelvis0, g.s, D.thigh, D.shin, true).over;
        if (dp <= slack) { pick = ph; break; }
        if (dp < least - 0.004) { least = dp; pick = ph; }
      }
      g.kphi += clamp(pick - g.kphi, -3 * dt, 14 * dt);
      _b.copy(f).multiplyScalar(Math.cos(g.kphi)).addScaledVector(r, g.s * Math.sin(g.kphi));
      // a drop-knee: a foot high on the side the next move goes to, the leg folded over it, turns its knee down and in
      // toward the other leg (as far as the rock lets it), the hip turned in over it (update)
      let dT = 0;
      if (g.at && g.at.kind === 'edge' && g.step <= 0 && g.s === this.wf.next) {
        const o = this.legs[g.s < 0 ? 1 : 0], fold = H.distanceTo(A);
        dT = smoothstep(0.56, 0.44, fold) * (o.at && o.at.y >= g.at.y - 0.05 ? 0.4 : 1);
      }
      g.dk += clamp(dT - g.dk, -2.5 * dt, 2.5 * dt);
      if (g.dk > 0.002) {
        const P = (this._dkp || (this._dkp = new THREE.Vector3())).set(-r.x * g.s * 0.55 + f.x * 0.3, -0.78, -r.z * g.s * 0.55 + f.z * 0.3).normalize();
        P.lerp(_b, 1 - g.dk);
        const K = this.ik(H, A, P, g.knee);
        if (PA.depthIn(this.near, K.x, K.y, K.z, 0.07) < 0.01 && PA.Joints.legFit(H, K, A, this.pelvis0, g.s, D.thigh, D.shin, true).over < 0.02) { g.off = 0; return K; }
        g.dk = Math.max(0, g.dk - 6 * dt);
      }
      g.want_.copy(A); g.off = this.leg(g, _b, g.knee);
      g.deep = PA.depthIn(bs, g.knee.x, g.knee.y, g.knee.z, 0.075);
      return g.knee;
    }
    // whether a leg from the hip at (hx, hy, hz) can have its ankle at (x, y, z), with its knee anywhere it goes
    canStand(g, hx, hy, hz, x, y, z) {
      const H = this._ch.set(hx, hy, hz), A = this._ca, K = this._ck, f = this.fwd, r = this._r;
      for (const ph of KNEE) {
        A.set(x, y, z);
        this.ik(H, A, _b.copy(f).multiplyScalar(Math.cos(ph)).addScaledVector(r, g.s * Math.sin(ph)), K);
        if (PA.Joints.legFit(H, K, A, this.pelvis0, g.s, D.thigh, D.shin, true).over < 0.09) return true;
      }
      return false;
    }

    // The whole folded body turned over forward, once, about an axis slanted across it, so that it goes down over one
    // shoulder and comes up off the other hip; whatever of it is lowest is on the ground.
    tumble(pl, f, r) {
      const u = this.rollU, a = ROLL.turn(u), s = this.rollS, C = this.tipP.copy(this.N).lerp(this.P, 0.5), Q = this.tipQ;
      _a.copy(r).addScaledVector(f, 0.62 * s).normalize();
      Q.setFromAxisAngle(_a, -a);
      // (and leant over onto that shoulder as it goes down)
      Q.premultiply(_q.setFromAxisAngle(f, 0.7 * s * Math.sin(Math.min(Math.PI, a)) * this.tuck));
      let low = 1e9;
      const at = (p, rad) => { _b.copy(p).sub(C).applyQuaternion(Q); low = Math.min(low, _b.y + C.y - rad); };
      at(this.head.position, 0.12);
      for (const x of this.sh) at(x, 0.075);
      at(_c.set(0, -0.2, 0.17).applyQuaternion(this.chest0).add(this.N), 0.06); // (the pack)
      at(this.P, 0.12);
      for (const g of this.legs) { at(g.knee, 0.07); at(g.pos, D.ankle); }
      this.tipY = (pl.pos.y + pl.stepOff - low) * smoothstep(0, 0.12, u) * (1 - smoothstep(0.86, 1, u));
      this.tipAll();
    }
    tipAll() {
      for (const o of [this.chest, this.pelvis, this.head]) this.tip(o);
      for (const g of this.legs) { this.tip(g.thigh); this.tip(g.shin); this.tip(g.foot); }
      for (let i = 0; i < 2; i++) { this.shRaw[i].copy(this.sh[i]); this.sh[i].sub(this.tipP).applyQuaternion(this.tipQ).add(this.tipP).y += this.tipY; }
    }

    // a fall that killed: tip the whole figure forward about its feet, onto the ground
    fallOver(pl, f, r) {
      const k = PA.easeOutCubic(this.deadK);
      this.tipQ.setFromAxisAngle(r, -1.45 * k); this.tipP.copy(pl.pos); this.tipY = 0.12 * k;
      this.tipAll();
    }

    // two tails of scarf: chains of points under gravity, dragged by the air the climber moves through
    scarf(dt, c, pl, f, r, time) {
      const v = pl.vel, h = Math.min(dt, 1 / 30) / 2;
      // from the chest as it is now (tipped over, if the body has fallen)
      const N = this.chest.position, Y = _d.set(0, 1, 0).applyQuaternion(this.chest.quaternion), PP = this.pelvis.position;
      for (const t of this.tails) {
        const P = t.pts, O = t.old, len = 0.085;
        _a.set(t.x, t.y, 0.088).applyQuaternion(this.chest.quaternion).add(N);
        if (!t.init || !this.init || P[0].distanceToSquared(_a) > 1) {
          for (let i = 0; i < SEG; i++) { P[i].copy(_a).addScaledVector(Y, -len * i * 0.7).addScaledVector(f, -len * i * 0.7); O[i].copy(P[i]); }
          t.init = true;
        }
        // the breeze, gusting, plus the air rushing past
        const gust = 0.6 + 0.4 * PA.noise1(time * 0.7 + t.x * 40);
        const wx = 0.9 * gust - v.x * 0.9, wy = -v.y * 0.5, wz = 0.5 * gust - v.z * 0.9;
        for (let sub = 0; sub < 2; sub++) {
          P[0].copy(_a);
          for (let i = 1; i < SEG; i++) {
            const p = P[i], o = O[i];
            const vx = (p.x - o.x) * 0.96, vy = (p.y - o.y) * 0.96, vz = (p.z - o.z) * 0.96;
            o.copy(p);
            const fl = PA.noise1(time * 6 + i * 1.3 + t.x * 50) * 1.5;
            p.x += vx + (wx + r.x * fl) * h * h * 6; p.y += vy + (-9.8 + wy) * h * h; p.z += vz + (wz + r.z * fl) * h * h * 6;
          }
          for (let it = 0; it < 3; it++) {
            for (let i = 1; i < SEG; i++) {
              const a = P[i - 1], b = P[i];
              _b.copy(b).sub(a); const d = _b.length() || 1e-6;
              b.copy(a).addScaledVector(_b, len / d);
            }
            // keep off the back: out of a capsule round the spine
            for (let i = 1; i < SEG; i++) {
              const p = P[i];
              _b.copy(p).sub(PP); const s = clamp(_b.dot(Y), 0, D.spine);
              _c.copy(PP).addScaledVector(Y, s); _b.copy(p).sub(_c);
              const d = _b.length(), rr = 0.135;
              if (d < rr) { if (d < 1e-5) _b.copy(this.back); else _b.multiplyScalar(1 / d); p.copy(_c).addScaledVector(_b, rr); }
            }
          }
        }
        // a ribbon through the points, as wide as the scarf, turned across the body
        const pos = t.mesh.geometry.attributes.position;
        for (let i = 0; i < SEG; i++) {
          const a = P[Math.max(0, i - 1)], b = P[Math.min(SEG - 1, i + 1)];
          _b.copy(b).sub(a).normalize();
          _c.crossVectors(_b, f); if (_c.lengthSq() < 1e-6) _c.copy(r); _c.normalize();
          const wd = t.w * (1 - 0.25 * (i / (SEG - 1))) / 2;
          pos.setXYZ(i * 2, P[i].x - _c.x * wd, P[i].y - _c.y * wd, P[i].z - _c.z * wd);
          pos.setXYZ(i * 2 + 1, P[i].x + _c.x * wd, P[i].y + _c.y * wd, P[i].z + _c.z * wd);
        }
        pos.needsUpdate = true;
        t.mesh.geometry.computeVertexNormals();
      }
    }
  }

  Body.FORM = { shW: D.shW, hipW: D.hipW, stance: 0.105, knee: 0.12, trunk: 1, slack: 0.026, neck: 0, sway: 0.8 };
  Body.aim = aim;
  Body.toeReach = FOOT.front;
  PA.Body = Body;
  PA.BODY = D;
})(typeof globalThis !== 'undefined' ? globalThis : this);
