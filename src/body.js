// body.js — the climber, whole: broad in the shoulder and thick in the arm and leg, in a short tunic and a long scarf,
// a pouch on the belt. The eye leads.
// The head sits on it, the spine hangs below it, and the legs find ground, or the wall, for the feet. The arms and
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

  let _a, _b, _c, _d, _m, _q, _q2, _eu;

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
        this.legs.push({ s, thigh, shin, foot, pos: V(), tgt: V(), vel: V(), toe: V(0, 0, -1), toeT: V(0, 0, -1), hold: null, holdAt: V(), step: 0, stepFrom: V(), gy: 0, scanT: s > 0 ? 0.06 : 0, knee: V(), hip: V() });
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
      this.lean = { x: 0, v: 0 }; this.roll = { x: 0, v: 0 }; this.drop = 0; this.twist = 0;
      this.phase = 0; this.speed = 0; this.runK = 0; this.first = null; this.init = false; this.deadK = 0;
      this.feetOn = 0; this.mtFrom = null; this._l = []; this.look = 0; this.scrTw = 0;
      // what the hands hold (where the wrist is wanted, and how much it counts), and how far the body has gone to them
      this.grab = [V(), V()]; this.grabT = [0, 0]; this.grabK = [0, 0]; this.pull = V(); this._pw = V(); this._ps = [V(), V()]; this._pf = [0, 0];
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
      return t <= 1 ? y0 + up - (up + down) * t : null;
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
      const e = this.deadEye || c.eye, v = dead && !abyss ? _b.set(0, 0, 0) : pl.vel, sp = Math.hypot(v.x, v.z);
      const grounded = pl.onGround && mode === 'loco', hang = mode === 'hang';
      const by = c.bodyYaw, sb = Math.sin(by), cb = Math.cos(by);
      const f = this.fwd.set(-sb, 0, -cb), r = this._r.set(cb, 0, -sb), up = _d.set(0, 1, 0);
      this.speed = sp; this.runK = clamp((sp - PA.TUNE.walkSpeed) / (PA.TUNE.runSpeed - PA.TUNE.walkSpeed), 0, 1);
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

      // ---- how the spine hangs from the neck: lean (hips back as the chest goes forward) and roll (hips to one side)
      let lean = 0.04, roll = 0;
      const rise = clamp(v.y / 7, 0, 1), fall = smoothstep(-2, -11, v.y);
      if (hang) lean = this.feetOn > 0.5 ? -0.16 : 0.0;
      else if (mode === 'mantle' && pl.mt) { const u = pl.mt.t / pl.mt.dur; lean = 0.65 * Math.sin(Math.PI * clamp(u * 1.1, 0, 1)); }
      else if (mode === 'wallrun' && pl.wr) { lean = 0.12; roll = pl.wr.side * 0.3; }
      else if (grounded) {
        if (pl.sliding) lean = -0.5;
        else lean = 0.04 + 0.16 * this.runK + (pl.crouched ? 0.72 : 0) + 0.75 * this.scramble + (pl.rollT > 0 ? 0.9 : 0);
      } else if (!dead) lean = 0.08 - 0.12 * rise + 0.18 * fall;
      PA.spring(this.lean, lean, 11, 0.9, dt); PA.spring(this.roll, roll, 9, 0.9, dt);
      const L = this.lean.x, R = this.roll.x;
      // a twist of the chest toward where the eye looks, when the hips cannot follow it
      const tw = hang ? clamp(angDiff(by, c.yaw), -0.9, 0.9) * 0.35 : this.scrTw * this.scramble;
      this.twist += (tw - this.twist) * (1 - Math.exp(-8 * dt));

      // looking down from inside the head, the body leans back out from under the eye, as you would to see your own
      // feet: the chest, belt and legs come into view below rather than the collar filling it
      const lookK = c.first && !dead ? smoothstep(0.2, 1.25, -c.pitch) : 0;
      this.look += (lookK - this.look) * (1 - Math.exp(-12 * dt));
      const N = this.N.copy(e).addScaledVector(up, -D.neck).addScaledVector(f, -(D.neckBack + LOOK_BACK * this.look));
      let sdx = -f.x * Math.sin(L) + r.x * Math.sin(R), sdy = -Math.cos(L) * Math.cos(R), sdz = -f.z * Math.sin(L) + r.z * Math.sin(R);
      // an arm is as long as it is: where a hand holds on further off than its arm reaches, the body goes to it. The
      // chest goes all the way and the hips part of it, so the body leans toward the hold
      const pull = this.pullTo(dt, c, N, f, r, sdx, sdy, sdz, dead);
      N.add(pull);
      { const ax = sdx * D.spine - pull.x * HIP_STAY, ay = sdy * D.spine, az = sdz * D.spine - pull.z * HIP_STAY, l = 1 / Math.hypot(ax, ay, az); sdx = ax * l; sdy = ay * l; sdz = az * l; }
      const P0 = this.P0.set(N.x + sdx * D.spine, N.y + sdy * D.spine, N.z + sdz * D.spine);

      // ---- feet: where each one is wanted (ankle position) and which way its toe points
      this.footTargets(dt, c, pl, P0, f, r, grounded, hang, rise, fall);

      // the pelvis drops when a foot cannot otherwise reach its ground
      let need = 0;
      for (const g of this.legs) { this.hipAt(g, P0, f, r, L, R); const d = g.hip.distanceTo(g.tgt) - (D.thigh + D.shin) * 0.985; if (d > need) need = d; }
      const dropT = grounded || hang ? clamp(need, 0, grounded ? 0.05 : 0.08) : 0;
      this.drop += (dropT - this.drop) * (1 - Math.exp(-(dropT > this.drop ? 30 : 8) * dt));
      const P = this.P.copy(P0); P.y -= this.drop;

      // ---- death: a fall ends on the back, the body tipped over its feet
      this.deadK = dead && !abyss ? Math.min(1, this.deadK + dt / 0.55) : 0;

      // ---- chest and pelvis frames
      const Y = this.up.copy(N).sub(P).normalize(), Z = this.back.copy(f).negate();
      Z.addScaledVector(Y, -Z.dot(Y)).normalize();
      const X = _c.crossVectors(Y, Z);
      frame(this.chest, X, Y, Z);
      if (this.twist) this.chest.quaternion.premultiply(_q.setFromAxisAngle(Y, this.twist));
      this.chest.position.copy(N);
      for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; _a.set(s * D.shW, -D.shDrop, 0).applyQuaternion(this.chest.quaternion); this.sh[i].copy(N).add(_a); }
      // the pelvis leans less than the chest, and swings a little with the stride
      const pl_ = L * 0.55, gaitTw = grounded && !pl.sliding ? Math.sin(this.phase * Math.PI * 2) * 0.12 * smoothstep(0.3, 2.5, sp) : 0;
      _eu.set(-pl_, by + gaitTw, R * 0.5, 'YXZ');
      this.pelvis.quaternion.setFromEuler(_eu);
      this.pelvis.position.copy(P);
      this.right.set(1, 0, 0).applyQuaternion(this.chest.quaternion); // hands use the chest's right

      // ---- head: on the eye, turned to where it looks (as far as a neck turns)
      const hy = by + clamp(angDiff(by, c.yaw), -1.25, 1.25), hp = clamp(c.pitch, -0.95, 0.85) * 0.85;
      _eu.set(hp, hy, 0, 'YXZ'); this.head.quaternion.setFromEuler(_eu);
      _a.set(0, 0.012, 0.078).applyQuaternion(this.head.quaternion);
      this.head.position.copy(e).add(_a).add(pull);

      // ---- legs
      for (const g of this.legs) {
        this.hipAt(g, P, f, r, L, R);
        const H = g.hip, A = g.pos;
        // knees go forward and a little out; on the wall, out like a frog's so they clear the rock
        _b.copy(f).multiplyScalar(hang ? 0.55 : 1).addScaledVector(r, g.s * (hang ? 0.85 : 0.18));
        if (mode === 'mantle') _b.addScaledVector(up, 0.3);
        const K = this.ik(H, A, _b, g.knee);
        aim(g.thigh, H, K); aim(g.shin, K, A);
        g.foot.position.copy(A);
        // the foot: toe where it points (its -z), sole as level as that allows
        const tz = _b.copy(g.toe); if (tz.lengthSq() < 1e-6) tz.copy(f); tz.normalize().negate();
        const ty2 = _c.set(0, 1, 0).addScaledVector(tz, -tz.y);
        if (ty2.lengthSq() < 1e-4) ty2.copy(f).negate(); ty2.normalize();
        frame(g.foot, _a.crossVectors(ty2, tz), ty2, tz);
      }

      this.drape();

      if (this.deadK > 0) this.fallOver(pl, f, r);
      this.scarf(dt, c, pl, f, r, time);
      this.init = true;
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
      for (let i = 0; i < 2; i++) out[i].copy(N).add(p).addScaledVector(X, (i ? 1 : -1) * D.shW).addScaledVector(Y, -D.shDrop);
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
      for (const o of this.caps) { o.quaternion.copy(this.chest.quaternion); if (this.deadK > 0) this.tip(o, false); }
    }
    // turn an object over with the fallen body (its quaternion too, unless it already was)
    tip(o, turned) {
      o.position.sub(this.tipP).applyQuaternion(this.tipQ).add(this.tipP); o.position.y += this.tipY;
      if (turned !== true) o.quaternion.premultiply(this.tipQ);
    }

    hipAt(g, P, f, r, L, R) {
      // pelvis frame from lean and roll (the same numbers as the pelvis group, worked out without a matrix)
      const pl = L * 0.55;
      const yx = f.x * Math.sin(pl) - r.x * Math.sin(R * 0.5), yy = Math.cos(pl) * Math.cos(R * 0.5), yz = f.z * Math.sin(pl) - r.z * Math.sin(R * 0.5);
      g.hip.set(P.x + r.x * g.s * D.hipW - yx * D.hipDrop, P.y - yy * D.hipDrop, P.z + r.z * g.s * D.hipW - yz * D.hipDrop);
    }

    // two-bone leg: knee from hip and ankle, bending toward pole; the ankle is pulled in if out of reach
    ik(H, A, pole, K) {
      const a = D.thigh, b = D.shin;
      _a.copy(A).sub(H);
      let d = _a.length();
      const mx = (a + b) * 0.999, mn = 0.16;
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
      if (grounded || mode === 'wallrun') {
        // a stride: each foot spends `duty` of the cycle on the ground travelling back under the body, the rest in the air
        const wr = mode === 'wallrun' && pl.wr;
        const A = sp > 0.15 ? clamp(0.1 + 0.075 * sp, 0.1, 0.52) * (pl.crouched ? 0.7 : 1) : 0;
        const duty = lerp(0.62, 0.36, smoothstep(3.2, 5.6, sp));
        if (A > 0 && !pl.sliding) this.phase = (this.phase + (sp * dt) / ((2 * A) / duty)) % 1;
        const mx = sp > 0.05 ? v.x / sp : f.x, mz = sp > 0.05 ? v.z / sp : f.z, walking = smoothstep(0.15, 0.8, sp);
        for (const g of this.legs) {
          const u = (this.phase + (g.s > 0 ? 0.5 : 0)) % 1;
          let o, lift = 0, pitch = 0;
          if (u < duty) o = A - 2 * A * (u / duty);
          else { const t = (u - duty) / (1 - duty); o = -A + 2 * A * t * t * (3 - 2 * t); lift = Math.sin(Math.PI * t) * (0.05 + 0.035 * sp) * (pl.crouched ? 0.6 : 1) * walking; pitch = Math.sin(Math.PI * 2 * t) * 0.35 * walking; }
          // under the hip (ahead of it when crouched or sliding), a little wider when standing still
          const wide = (0.1 + 0.03 * (1 - smoothstep(0, 1, sp))) * g.s, ahead = pl.sliding ? 0.55 : pl.crouched ? 0.16 : 0.02 + (A === 0 && g.s > 0 ? 0.06 : 0);
          let x = P0.x + r.x * wide + f.x * ahead + mx * o, z = P0.z + r.z * wide + f.z * ahead + mz * o, y;
          if (wr) {
            // running on the wall: the planted foot is on its face, at the height the body passes
            const gap = pl.wr.nx !== 0 ? (x - pl.wr.plane) * pl.wr.nx : (z - pl.wr.plane) * pl.wr.nz;
            x -= pl.wr.nx * (gap - 0.1); z -= pl.wr.nz * (gap - 0.1);
            y = P0.y - 0.72 + lift;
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
            if (u >= duty && walking > 0.01) {
              // a foot going up onto a rock rises to it before it goes over the edge, the knee high
              const t = (u - duty) / (1 - duty), gL = this.ground(w, P0.x + r.x * wide + f.x * ahead + mx * A, pl.pos.y, P0.z + r.z * wide + f.z * ahead + mz * A, 0.55, 0.9);
              if (gL !== null && gL > g.gy + 0.05) y = Math.max(y, lerp(g.gy, gL, smoothstep(0, 0.45, t)) + D.ankle + (0.04 + 0.05 * Math.min(1, (gL - g.gy) * 3)) * Math.sin(Math.PI * t));
            }
          }
          // a foot that must go somewhere else at once (onto the next rock, or back onto what the body stands on) steps
          // there: up, across and down, rather than sliding through the rock
          const jump = this.init ? Math.hypot(x - g.holdAt.x, y - g.holdAt.y, z - g.holdAt.z) : 0;
          g.holdAt.set(x, y, z);
          if (!wr && jump > 0.12 + sp * dt * 2.5 && g.step <= 0) { g.step = 1; g.stepFrom.copy(g.pos); }
          if (g.step > 0) {
            g.step = Math.max(0, g.step - dt / 0.2);
            const k = 1 - g.step, kh = k * k * (3 - 2 * k), kv = 1 - (1 - k) * (1 - k), arc = Math.sin(Math.PI * k) * (0.05 + 0.4 * Math.max(0, y - g.stepFrom.y));
            g.tgt.set(lerp(g.stepFrom.x, x, kh), lerp(g.stepFrom.y, y, kv) + arc, lerp(g.stepFrom.z, z, kh));
          } else g.tgt.set(x, y, z);
          g.toeT.set(f.x, pitch, f.z);
          g.hold = null;
        }
        // a planted foot stays where it was put: on steady ground the feet go straight to their marks
        this.groundT = grounded || mode === 'wallrun' ? (this.groundT || 0) + dt : 0;
        om = this.groundT > 0.18 ? 0 : 22;
      } else if (hang) {
        // on the wall: a foothold for each foot if there is one in reach, else a smear on the face, else they hang
        const nx = pl.hn.x, nz = pl.hn.z;
        let plane = -1e9;
        for (const h of pl.hands) if (h.state !== 'free' && h.hold) plane = Math.max(plane, h.hold.x * nx + h.hold.z * nz);
        if (plane < -1e8) plane = pl.eye.x * nx + pl.eye.z * nz - 0.31;
        const tx = nz, tz = -nx;
        let moving = 0;
        for (const g of this.legs) if (g.step > 0) moving++;
        for (const g of this.legs) {
          g.scanT -= dt;
          const hx = P0.x + r.x * g.s * D.hipW, hz = P0.z + r.z * g.s * D.hipW, iy = P0.y - 0.7;
          if (g.scanT <= 0) {
            g.scanT = 0.14;
            const Ls = w.ledgesNear(hx, hz, 0.7, this._l, iy - 0.38, iy + 0.36);
            let best = null, bs = 1e9;
            for (const Ld of Ls) {
              if (Ld.nx * nx + Ld.nz * nz < 0.6) continue;
              const t = clamp(Ld.alongZ ? hz : hx, Ld.lo + 0.04, Ld.hi - 0.04);
              const px = Ld.alongZ ? Ld.e : t, pz = Ld.alongZ ? t : Ld.e;
              const lat = (px - hx) * tx + (pz - hz) * tz, dn = px * nx + pz * nz - plane;
              if (Math.abs(lat) > 0.3 || dn > 0.25 || dn < -0.3) continue;
              const sc = Math.abs(Ld.y - iy) * 1.3 + Math.abs(lat) + (g.s * lat < -0.05 ? 0.2 : 0);
              if (sc < bs) { bs = sc; best = { x: px, y: Ld.y, z: pz, nx: Ld.nx, nz: Ld.nz }; }
            }
            g.hold = best;
          }
          let x, y, z;
          if (pl.feet === 'ground' || pl.hangGrounded) {
            x = hx + nx * 0.05; z = hz + nz * 0.05;
            const gy = this.ground(w, x, P0.y - 0.6, z, 0.3, 0.8);
            y = (gy === null ? P0.y - 0.85 : gy) + D.ankle;
            g.toeT.set(-nx, 0, -nz); onWall++;
          } else if (g.hold) {
            // toes on the edge, the heel out from the rock
            x = g.hold.x - g.hold.nx * 0.03 + g.hold.nx * 0.12; z = g.hold.z - g.hold.nz * 0.03 + g.hold.nz * 0.12;
            y = g.hold.y + D.ankle + 0.01;
            g.toeT.set(-nx, -0.15, -nz); onWall++;
          } else if (pl.feet === 'smear' || pl.feet === 'ledge') {
            // pressed flat to the face, toes into it
            const d0 = hx * nx + hz * nz - plane;
            x = hx - nx * (d0 - 0.13); z = hz - nz * (d0 - 0.13);
            y = iy + 0.06 + g.s * 0.05;
            g.toeT.set(-nx, -0.45, -nz); onWall++;
          } else {
            // nothing for them: they hang, swinging a little, toes down
            const sw = Math.sin(time * 1.3 + g.s) * 0.04;
            x = hx + nx * 0.06 + tx * sw; z = hz + nz * 0.06 + tz * sw;
            y = P0.y - 0.8 - 0.02 * g.s;
            g.toeT.set(-nx * 0.4, -1.2, -nz * 0.4);
          }
          // a big change of place is a step: off the rock, across, and back on, one foot at a time
          const jump = Math.hypot(x - g.holdAt.x, y - g.holdAt.y, z - g.holdAt.z);
          if (jump > 0.1 && g.step <= 0 && moving === 0 && this.init) { g.step = 1; g.stepFrom.copy(g.pos); moving++; }
          g.holdAt.set(x, y, z);
          if (g.step > 0) {
            g.step = Math.max(0, g.step - dt / 0.24);
            const u = 1 - g.step, k = u * u * (3 - 2 * u), arc = Math.sin(Math.PI * u);
            g.tgt.set(lerp(g.stepFrom.x, x, k) + nx * 0.12 * arc, lerp(g.stepFrom.y, y, k) + 0.06 * arc, lerp(g.stepFrom.z, z, k) + nz * 0.12 * arc);
          } else g.tgt.set(x, y, z);
        }
        om = 26;
      } else if (mode === 'mantle' && pl.mt) {
        // from the wall to the top: the knees come up and the feet step onto the ledge, the second after the first
        const mt = pl.mt, u = mt.t / mt.dur;
        if (!this.mtFrom || this.mtFrom.mt !== mt) this.mtFrom = { mt, a: this.legs[0].pos.clone(), b: this.legs[1].pos.clone() };
        const tx = mt.nz, tz = -mt.nx;
        for (const g of this.legs) {
          const from = g.s < 0 ? this.mtFrom.a : this.mtFrom.b;
          const k = smoothstep(g.s < 0 ? 0.3 : 0.45, g.s < 0 ? 0.85 : 1, u), arc = Math.sin(Math.PI * k);
          const ex = mt.ex + tx * g.s * 0.1, ez = mt.ez + tz * g.s * 0.1, ey = mt.ey - (mt.stand ? PA.TUNE.eyeStand : PA.TUNE.eyeCrouch) + D.ankle;
          g.tgt.set(lerp(from.x, ex, k) + mt.nx * 0.18 * arc, lerp(from.y, ey, k) + 0.22 * arc, lerp(from.z, ez, k) + mt.nz * 0.18 * arc);
          g.toeT.set(-mt.nx, 0, -mt.nz);
        }
        om = 34;
      } else {
        // in the air: drawn up on a jump, hanging and paddling in a fall; dead, splayed
        for (const g of this.legs) {
          const hx = P0.x + r.x * g.s * (0.1 + 0.08 * fall), hz = P0.z + r.z * g.s * (0.1 + 0.08 * fall);
          const pad = fall * 0.1 * Math.sin(time * 9 + g.s * 1.7);
          const fwdK = (g.s > 0 ? 0.22 : -0.04) * rise + 0.08 + pad;
          g.tgt.set(hx + f.x * fwdK, P0.y - 0.74 + 0.22 * rise - 0.04 * fall, hz + f.z * fwdK);
          g.toeT.set(f.x, -0.5 - 0.4 * fall, f.z);
          g.hold = null;
        }
        om = 14;
      }
      this.feetOn += ((onWall >= 1 ? 1 : 0) - this.feetOn) * (1 - Math.exp(-6 * dt));
      this.wasGround = grounded;
      // ease each ankle to its target
      for (const g of this.legs) {
        if (!this.init || om === 0) {
          if (this.init && dt > 1e-5) g.vel.copy(g.tgt).sub(g.pos).multiplyScalar(1 / dt); else g.vel.set(0, 0, 0);
          g.pos.copy(g.tgt); g.toe.lerp(g.toeT, this.init ? 1 - Math.exp(-20 * dt) : 1); continue;
        }
        const ff = 1 + 2 * dt * om, oo = om * om, hoo = dt * oo, hhoo = dt * hoo, di = 1 / (ff + hhoo);
        _a.copy(g.pos).multiplyScalar(ff).addScaledVector(g.vel, dt).addScaledVector(g.tgt, hhoo).multiplyScalar(di);
        g.vel.addScaledVector(_b.copy(g.tgt).sub(g.pos), hoo).multiplyScalar(di);
        g.pos.copy(_a);
        g.toe.lerp(g.toeT, 1 - Math.exp(-14 * dt));
      }
    }

    // a fall that killed: tip the whole figure forward about its feet, onto the ground
    fallOver(pl, f, r) {
      const k = PA.easeOutCubic(this.deadK);
      this.tipQ.setFromAxisAngle(r, -1.45 * k); this.tipP.copy(pl.pos); this.tipY = 0.12 * k;
      for (const o of [this.chest, this.pelvis, this.head]) this.tip(o);
      for (const g of this.legs) { this.tip(g.thigh); this.tip(g.shin); this.tip(g.foot); }
      for (let i = 0; i < 2; i++) { this.shRaw[i].copy(this.sh[i]); this.sh[i].sub(this.tipP).applyQuaternion(this.tipQ).add(this.tipP).y += this.tipY; }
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

  PA.Body = Body;
  PA.BODY = D;
})(typeof globalThis !== 'undefined' ? globalThis : this);
