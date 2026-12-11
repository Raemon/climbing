// life.js — what grows, moves and burns on the mountain: grass and trees, birds, prayer flags, rope bridges, water
// falling off the spires, fires and their smoke, and the other people on the mountain.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp } = PA;
  let THREE;
  const T = () => (THREE = root.THREE);

  const ADD = () => ({ blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthWrite: false, transparent: true });
  const C = (a, k) => new THREE.Color().setRGB(a[0], a[1], a[2], THREE.SRGBColorSpace).multiplyScalar(k === undefined ? 1 : k);
  const fogU = (U, extra) => Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), U, extra || {});
  // a built-in material that also knows the mist
  function share(mat, U, key, fn) { mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U); if (fn) fn(sh); }; mat.customProgramCacheKey = () => key; return mat; }

  // ---- merge simple parts into one coloured geometry
  function merge(parts) {
    const p = [], n = [], c = [], idx = [];
    let off = 0;
    for (const [g, col] of parts) {
      const gp = g.attributes.position, gn = g.attributes.normal;
      for (let i = 0; i < gp.count; i++) { p.push(gp.getX(i), gp.getY(i), gp.getZ(i)); n.push(gn.getX(i), gn.getY(i), gn.getZ(i)); c.push(col[0], col[1], col[2]); }
      if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + off); else for (let i = 0; i < gp.count; i++) idx.push(i + off);
      off += gp.count;
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    out.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    out.setIndex(idx);
    return out;
  }
  const lin = (h) => { const c = new THREE.Color(h).convertSRGBToLinear(); return [c.r, c.g, c.b]; };
  const at = (g, x, y, z, sx, sy, sz) => { if (sx) g.scale(sx, sy, sz); g.translate(x, y, z); return g; };

  let treeGeos = null;
  function treeGeo(kind) {
    if (!treeGeos) {
      const bark = lin(0x4a3828), pine = lin(0x2c4630), leaf = lin(0x46602e), olive = lin(0x78845a), dead = lin(0x6c625a);
      treeGeos = {
        pine: merge([
          [at(new THREE.CylinderGeometry(0.07, 0.13, 1.3, 6), 0, 0.65, 0), bark],
          [at(new THREE.ConeGeometry(1.05, 1.7, 7), 0, 1.6, 0), pine],
          [at(new THREE.ConeGeometry(0.8, 1.5, 7), 0, 2.45, 0), pine],
          [at(new THREE.ConeGeometry(0.52, 1.3, 7), 0, 3.25, 0), pine],
        ]),
        broadleaf: merge([
          [at(new THREE.CylinderGeometry(0.08, 0.15, 1.7, 6), 0, 0.85, 0), bark],
          [at(new THREE.IcosahedronGeometry(1, 1), 0, 2.2, 0, 1.15, 0.85, 1.1), leaf],
          [at(new THREE.IcosahedronGeometry(1, 1), 0.65, 1.85, 0.3, 0.75, 0.6, 0.75), leaf],
          [at(new THREE.IcosahedronGeometry(1, 1), -0.55, 1.95, -0.35, 0.7, 0.6, 0.7), leaf],
        ]),
        olive: merge([
          [at(new THREE.CylinderGeometry(0.1, 0.18, 1.0, 6).rotateZ(0.25), 0.1, 0.5, 0), bark],
          [at(new THREE.CylinderGeometry(0.07, 0.1, 0.9, 5).rotateZ(-0.5), 0.3, 1.25, 0), bark],
          [at(new THREE.IcosahedronGeometry(1, 1), 0.35, 1.75, 0, 1.1, 0.5, 1.0), olive],
          [at(new THREE.IcosahedronGeometry(1, 1), -0.35, 1.45, 0.25, 0.8, 0.4, 0.75), olive],
        ]),
        dead: merge([
          [at(new THREE.CylinderGeometry(0.05, 0.12, 2.4, 5), 0, 1.2, 0), dead],
          [at(new THREE.CylinderGeometry(0.03, 0.05, 1.0, 4).rotateZ(0.9), 0.35, 1.7, 0), dead],
          [at(new THREE.CylinderGeometry(0.025, 0.045, 0.8, 4).rotateZ(-1.0), -0.3, 1.4, 0.05), dead],
          [at(new THREE.CylinderGeometry(0.02, 0.04, 0.6, 4).rotateX(0.9), 0, 2.0, 0.22), dead],
        ]),
      };
      for (const k in treeGeos) treeGeos[k].userData.keep = true;
    }
    return treeGeos[kind] || treeGeos.pine;
  }

  // things rooted in place sway from the top
  const swayMat = (U, key, amt, side) => share(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: side || THREE.FrontSide, envMapIntensity: 0.4 }), U, key, (s) => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 ip = vec3(instanceMatrix[3]); float ph = ip.x * 0.37 + ip.z * 0.29;
        float k = max(position.y - 0.4, 0.0) * ${amt.toFixed(3)};
        transformed.x += (sin(uTime * 1.3 + ph) + 0.4 * sin(uTime * 3.1 + ph * 2.0)) * k;
        transformed.z += cos(uTime * 1.1 + ph * 1.3) * k * 0.6; }`)
      .replace('#include <common>', '#include <common>\nuniform float uTime;');
  });

  function trees(list, U) {
    T();
    const by = {};
    for (const t of list) (by[t.veg] || (by[t.veg] = [])).push(t);
    const g = new THREE.Group(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
    const mat = swayMat(U, 'pa-tree', 0.02);
    for (const k in by) {
      if (k === 'none') continue;
      const arr = by[k], im = new THREE.InstancedMesh(treeGeo(k), mat, arr.length);
      arr.forEach((t, i) => {
        const h = PA.hashInt(Math.round(t.x * 10), Math.round(t.z * 10)), r1 = (h & 1023) / 1023, r2 = ((h >> 10) & 1023) / 1023;
        e.set((r2 - 0.5) * 0.12, r1 * 6.28, (r1 - 0.5) * 0.1); q.setFromEuler(e);
        const s = t.s * (0.85 + 0.3 * r2);
        m4.compose(new THREE.Vector3(t.x, t.y - 0.3, t.z), q, new THREE.Vector3(s, s * (0.9 + 0.3 * r1), s));
        im.setMatrixAt(i, m4);
        col.setRGB(0.85 + 0.3 * r1, 0.85 + 0.3 * r2, 0.85 + 0.2 * r1); im.setColorAt(i, col);
      });
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
      g.add(im);
    }
    return g;
  }

  let tuftGeo = null;
  function grass(spots, look, U) {
    T();
    if (!spots.length) return null;
    if (!tuftGeo) {
      const p = [], n = [], c = [], rng = new PA.RNG(77);
      for (let b = 0; b < 9; b++) {
        const a = rng.range(0, 6.28), r = rng.range(0, 0.09), w = rng.range(0.012, 0.024), h = rng.range(0.6, 1.0), lean = rng.range(0.1, 0.35);
        const bx = Math.cos(a) * r, bz = Math.sin(a) * r, tx = Math.cos(a) * (r + lean * h), tz = Math.sin(a) * (r + lean * h), px = -Math.sin(a) * w, pz = Math.cos(a) * w;
        p.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, tx, h, tz);
        for (let k = 0; k < 3; k++) n.push(Math.cos(a) * 0.3, 0.9, Math.sin(a) * 0.3);
        c.push(0.45, 0.45, 0.45, 0.45, 0.45, 0.45, 1.1, 1.1, 1.0);
      }
      tuftGeo = new THREE.BufferGeometry();
      tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); tuftGeo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); tuftGeo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      tuftGeo.userData.keep = true;
    }
    const mat = swayMat(U, 'pa-grass', 0.09, THREE.DoubleSide);
    const im = new THREE.InstancedMesh(tuftGeo, mat, spots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), base = C(look.grass), col = new THREE.Color();
    const flower = C(look.flower);
    const rng = new PA.RNG(spots.length * 13 + 1);
    spots.forEach((s, i) => {
      q.setFromAxisAngle(up, rng.range(0, 6.28));
      const sc = s.s * rng.range(0.7, 1.3);
      m4.compose(new THREE.Vector3(s.x, s.y - 0.01, s.z), q, new THREE.Vector3(sc, sc * rng.range(0.7, 1.4), sc));
      im.setMatrixAt(i, m4);
      if (rng.chance(look.flowers || 0)) col.copy(flower).multiplyScalar(rng.range(0.85, 1.1));
      else col.copy(base).multiplyScalar(rng.range(0.75, 1.25));
      im.setColorAt(i, col);
    });
    im.receiveShadow = true; im.frustumCulled = false;
    return im;
  }

  // ---- birds wheeling over a stretch
  const BIRDS = {
    swift: { n: 40, flock: 8, size: [0.18, 0.26], speed: [0.35, 0.6], R: [8, 26], hi: [4, 30], col: 0x1e1e24, flap: 14 },
    swallow: { n: 60, flock: 10, size: [0.16, 0.22], speed: [0.3, 0.5], R: [6, 20], hi: [-8, 20], col: 0x232838, flap: 12 },
    crow: { n: 12, flock: 3, size: [0.42, 0.55], speed: [0.08, 0.14], R: [14, 40], hi: [6, 40], col: 0x121214, flap: 5 },
    song: { n: 16, flock: 4, size: [0.12, 0.16], speed: [0.2, 0.35], R: [4, 12], hi: [1, 10], col: 0x5a4a38, flap: 16 },
    gull: { n: 14, flock: 4, size: [0.5, 0.65], speed: [0.1, 0.18], R: [10, 34], hi: [3, 24], col: 0xd8dcdc, flap: 4 },
  };
  function birds(level, U) {
    T();
    const L = level.place.look, B = BIRDS[L.birds];
    if (!B) return null;
    const rng = new PA.RNG(level.seed ^ 0x5bd1), b = level.bounds;
    const pos = [], cen = [], par = [], vid = [];
    for (let i = 0; i < B.n; i++) {
      const f = Math.floor(i / B.flock), fr = new PA.RNG(level.seed + f * 31);
      const cx = lerp(b.x0, b.x1, fr.next()), cz = lerp(b.z0, b.z1, fr.next()), cy = lerp(b.y0, b.y1, fr.next()) + fr.range(B.hi[0], B.hi[1]);
      const R = fr.range(B.R[0], B.R[1]) + rng.range(-2, 2), sp = (fr.range(B.speed[0], B.speed[1]) + rng.range(-0.02, 0.02)) * (f % 2 ? 1 : -1);
      const ph = fr.range(0, 6.28) + rng.range(0, 0.7), sz = rng.range(B.size[0], B.size[1]), by = cy + rng.range(-2, 2);
      for (const t of [[0, 0], [-1, 0.5], [0, 1], [0, 0], [0, 1], [1, 0.5]]) { pos.push(0, 0, 0); cen.push(cx, by, cz); par.push(R, sp, ph, sz); vid.push(t[0], t[1]); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(cen, 3));
    g.setAttribute('aP', new THREE.Float32BufferAttribute(par, 4)); g.setAttribute('aV', new THREE.Float32BufferAttribute(vid, 2));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: fogU(U, { uCol: { value: new THREE.Color(B.col) }, uFlap: { value: B.flap } }), fog: true, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 aC; attribute vec4 aP; attribute vec2 aV; uniform float uTime, uFlap;
        #include <fog_pars_vertex>
        void main(){ float a = uTime * aP.y + aP.z; float R = aP.x;
          vec3 c = aC + vec3(cos(a) * R, sin(a * 0.7 + aP.z) * R * 0.12 + sin(a * 2.3) * 1.5, sin(a) * R);
          float sgn = sign(aP.y);
          vec3 fw = vec3(-sin(a), 0.0, cos(a)) * sgn, rt = vec3(cos(a), 0.0, sin(a));
          float glide = step(0.0, sin(uTime * 0.7 + aP.z * 3.0));
          float flap = sin(uTime * (uFlap + fract(aP.z) * 3.0) + aP.z * 10.0) * (1.0 - glide * 0.8);
          float near = smoothstep(3.0, 8.0, distance(c, cameraPosition));
          vec3 p = c + (fw * (0.5 - aV.y) * aP.w * 0.9 + rt * aV.x * aP.w * 1.4 + vec3(0.0, abs(aV.x) * flap * aP.w * 0.45, 0.0)) * near;
          vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform vec3 uCol;
        #include <fog_pars_fragment>
        void main(){ gl_FragColor = vec4(uCol, 1.0);
          #include <fog_fragment>
        }`,
    }));
    m.frustumCulled = false;
    return m;
  }

  // a hanging curve
  const curve = (a, b, sag, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u) - sag * 4 * u * (1 - u), lerp(a[2], b[2], u)];

  // ---- prayer flags: squares of cloth along a line, each with its own flutter
  const FLAGS = { low: [0x2c5aa0, 0xf2efe6, 0xb8322c, 0x3c8a4a, 0xe8c040], high: [0xf2efe6, 0xa8c8e8, 0xf2efe6, 0x7aa0c8] };
  function flags(list, U) {
    T();
    if (!list.length) return null;
    const p = [], c = [], f = [], lines = [];
    for (const L of list) {
      const a = [L.ax, L.ay, L.az], b = [L.bx, L.by, L.bz], len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const pal = (FLAGS[L.road] || FLAGS.low).map(lin), n = Math.max(2, Math.floor(len / 0.42));
      let prev = a;
      for (let k = 1; k <= 24; k++) { const q = curve(a, b, L.sag, k / 24); lines.push(prev[0], prev[1], prev[2], q[0], q[1], q[2]); prev = q; }
      for (let i = 1; i < n; i++) {
        const u0 = (i - 0.34) / n, u1 = (i + 0.34) / n, A = curve(a, b, L.sag, u0), B = curve(a, b, L.sag, u1), col = pal[i % pal.length], seed = (i * 0.37 + L.ax * 0.1) % 1;
        const h = 0.3;
        for (const [q, flap] of [[A, 0], [B, 0], [[B[0], B[1] - h, B[2]], 1], [A, 0], [[B[0], B[1] - h, B[2]], 1], [[A[0], A[1] - h, A[2]], 1]]) { p.push(q[0], q[1], q[2]); c.push(col[0], col[1], col[2]); f.push(flap, seed); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(f, 2));
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: fogU(U), fog: true, side: THREE.DoubleSide, vertexColors: true,
      vertexShader: `attribute vec2 aF; uniform float uTime; varying vec3 vC; varying float vF;
        #include <fog_pars_vertex>
        void main(){ vec3 p = position; float ph = aF.y * 40.0 + p.x * 0.7 + p.z * 0.5;
          p.x += aF.x * (0.09 * sin(uTime * 5.3 + ph) + 0.05); p.z += aF.x * 0.08 * cos(uTime * 4.1 + ph * 1.3); p.y += aF.x * 0.03 * sin(uTime * 6.0 + ph);
          vC = color; vF = aF.x; vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `varying vec3 vC; varying float vF;
        #include <fog_pars_fragment>
        void main(){ gl_FragColor = vec4(vC * (uSunCol * 0.35 + uHorizon * 0.45) * (0.85 + 0.15 * vF), 1.0);
          #include <fog_fragment>
        }`,
    }));
    mesh.frustumCulled = false;
    const rope = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)), share(new THREE.LineBasicMaterial({ color: 0x2a2420 }), U, 'pa-line'));
    rope.frustumCulled = false;
    const grp = new THREE.Group(); grp.add(mesh); grp.add(rope);
    return grp;
  }

  // ---- rope bridges: planks into the given Geo (wood), the ropes returned as lines
  function bridges(list, geo, wood, K, U) {
    T();
    if (!list.length) return null;
    const lines = [];
    for (const B of list) {
      const a = [B.ax, B.ay, B.az], b = [B.bx, B.by, B.bz], dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz);
      const F = [dx / len, 0, dz / len], R = [-F[2], 0, F[0]], n = Math.floor(len / 0.34);
      for (let i = 1; i < n; i++) {
        if (PA.hashInt(i, Math.round(B.ax)) % 9 === 0) continue; // a few boards gone
        const q = curve(a, b, B.sag, i / n);
        geo.obox(q, R, [0, 1, 0], F, 0.5, 0.025, 0.12, wood, [0, K.wood, 0, 0]);
      }
      for (const s of [-1, 1]) {
        for (const e of [a, b]) geo.pole([e[0] + R[0] * s * 0.6, e[1] - 0.2, e[2] + R[2] * s * 0.6], [e[0] + R[0] * s * 0.6, e[1] + 1.15, e[2] + R[2] * s * 0.6], 0.05, wood, [0, K.wood, 1, 0]);
        let prev = null;
        for (let k = 0; k <= 20; k++) {
          const q = curve(a, b, B.sag * 0.85, k / 20), r = [q[0] + R[0] * s * 0.6, q[1] + 1.0, q[2] + R[2] * s * 0.6];
          if (prev) lines.push(prev[0], prev[1], prev[2], r[0], r[1], r[2]);
          if (k % 3 === 0) { const d = curve(a, b, B.sag, k / 20); lines.push(r[0], r[1], r[2], d[0] + R[0] * s * 0.5, d[1], d[2] + R[2] * s * 0.5); }
          prev = r;
        }
      }
    }
    const ls = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)), share(new THREE.LineBasicMaterial({ color: 0x3a3028 }), U, 'pa-line'));
    ls.frustumCulled = false;
    return ls;
  }

  // ---- water pouring off a top into the mist
  function falls(list, U) {
    T();
    if (!list.length) return null;
    const grp = new THREE.Group();
    const mat = new THREE.ShaderMaterial({
      uniforms: fogU(U), fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `uniform float uTime; varying vec2 vUv; varying float vH;
        #include <fog_pars_vertex>
        void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vH = w.y;
          vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv; varying float vH;
        ${PA.Rock.NOISE}
        #include <fog_pars_fragment>
        void main(){ float x = vUv.x, y = vUv.y;
          float s = paNoise(vec2(x * 14.0, vH * 0.35 + uTime * 2.6)) * 0.6 + paNoise(vec2(x * 37.0, vH * 0.9 + uTime * 5.0)) * 0.4;
          float a = smoothstep(0.3, 0.75, s) * smoothstep(0.0, 0.18, x) * smoothstep(1.0, 0.82, x);
          a = max(a, 0.35 * smoothstep(0.0, 0.12, x) * smoothstep(1.0, 0.88, x));
          a *= smoothstep(1.0, 0.985, y) * 0.85;
          vec3 c = mix(vec3(0.75, 0.82, 0.85), vec3(1.0), s) * (uHorizon * 0.6 + uSunCol * 0.4);
          gl_FragColor = vec4(c, a);
          #include <fog_fragment>
        }`,
    });
    for (const F of list) {
      const h = F.y1 - F.y0, g = new THREE.PlaneGeometry(F.w, h, 1, 1);
      const m = new THREE.Mesh(g, mat);
      m.position.set(F.x + F.nx * 0.35, F.y0 + h / 2, F.z + F.nz * 0.35);
      m.rotation.y = Math.atan2(F.nx, F.nz);
      m.renderOrder = 2; m.frustumCulled = false;
      grp.add(m);
    }
    return grp;
  }

  // ---- fires: flickering flame sprites (beacons, camps, the summit)
  function flames(list, U) {
    T();
    if (!list.length) return null;
    const p = [], c = [], s = [];
    for (const f of list) { p.push(f.x, f.y, f.z); c.push(f.col[0], f.col[1], f.col[2]); s.push(f.size); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aSize', new THREE.Float32BufferAttribute(s, 1));
    const u = { uScale: U.uPx || { value: 500 }, uTime: U.uTime };
    const pm = new THREE.Points(g, new THREE.ShaderMaterial(Object.assign({
      uniforms: u, fog: false,
      vertexShader: `attribute vec3 aCol; attribute float aSize; uniform float uScale, uTime; varying vec3 vCol; varying float vSeed;
        void main(){ vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, aSize * 0.35, 0.0), 1.0); gl_Position = projectionMatrix * mv; float d = max(-mv.z, 0.05);
          gl_PointSize = clamp(aSize * uScale / d, 1.5, 300.0); vSeed = position.x * 1.7 + position.z * 3.1;
          vCol = aCol * (0.35 + 0.65 * exp(-d * 0.01)); }`,
      fragmentShader: `uniform float uTime; varying vec3 vCol; varying float vSeed;
        ${PA.Rock.NOISE}
        void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; p.y = -p.y;
          float n = paNoise(vec2(p.x * 3.0 + vSeed, p.y * 2.5 - uTime * 4.0));
          float w = (0.55 - 0.45 * (p.y * 0.5 + 0.5)) * (0.7 + 0.6 * n);
          float a = smoothstep(w, w * 0.4, abs(p.x)) * smoothstep(-1.0, -0.6, p.y) * smoothstep(1.0, 0.2 - 0.4 * n, p.y);
          vec3 col = mix(vCol, vec3(1.6, 1.4, 1.0) * vCol, smoothstep(0.2, -0.6, p.y));
          gl_FragColor = vec4(col * a * 2.2, 1.0); }`,
    }, ADD())));
    pm.frustumCulled = false; pm.renderOrder = 7; pm.userData.u = u;
    return pm;
  }

  // ---- smoke rising from a beacon, leaning with the wind: a signal you can see from a long way off
  function smoke(list, U) {
    T();
    if (!list.length) return null;
    const grp = new THREE.Group();
    for (const s of list) {
      const u = fogU(U, { uBase: { value: new THREE.Vector3(s.x, s.y, s.z) }, uH: { value: s.h }, uW: { value: s.w }, uTint: { value: new THREE.Color(s.col[0], s.col[1], s.col[2]) }, uSeed: { value: s.x * 0.13 + s.z * 0.07 } });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 40), new THREE.ShaderMaterial({
        uniforms: u, fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: `uniform vec3 uBase; uniform float uH, uW, uTime, uSeed; varying vec2 vUv;
          #include <fog_pars_vertex>
          void main(){ vUv = uv; float t = uv.y;
            vec3 tc = cameraPosition - uBase; tc.y = 0.0; vec3 rt = normalize(vec3(tc.z, 0.0, -tc.x) + 1e-5);
            float wdt = uW * (0.6 + 9.0 * t);
            vec3 lean = vec3(0.9, 0.0, 0.35) * t * t * uH * 0.45 + vec3(sin(t * 6.0 + uTime * 0.3 + uSeed), 0.0, cos(t * 5.0 + uTime * 0.25)) * t * 2.0;
            vec3 wp = uBase + rt * (uv.x - 0.5) * wdt + vec3(0.0, t * uH, 0.0) + lean;
            vec4 mvPosition = viewMatrix * vec4(wp, 1.0); gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `uniform float uTime, uSeed; uniform vec3 uTint; varying vec2 vUv;
          ${PA.Rock.NOISE}
          #include <fog_pars_fragment>
          void main(){ float x = vUv.x, t = vUv.y;
            float n = paFbm(vec2(x * 2.0 + uSeed, t * 4.0 - uTime * 0.12));
            float edge = 1.0 - abs(x - 0.5) * 2.0;
            float a = smoothstep(0.2, 0.75, n * pow(edge, 0.7) * 1.25) * smoothstep(0.0, 0.03, t) * (1.0 - smoothstep(0.2, 0.85, t)) * mix(0.5, 0.22, t);
            vec3 col = mix(uTint * 1.6, mix(uHorizon, vec3(0.8), 0.5) * (0.6 + 0.4 * uSunCol), smoothstep(0.0, 0.08, t));
            gl_FragColor = vec4(col, a);
            #include <fog_fragment>
          }`,
      }));
      m.frustumCulled = false; m.renderOrder = 8;
      grp.add(m);
    }
    return grp;
  }

  // ---- other people
  const CLOTH = [0x8a5a2a, 0x5a2e2a, 0x2e3a5a, 0x4a5a32, 0x6a3a4a, 0x5a5048, 0xa07a3a, 0x3a4a4a];
  const SKIN = [0xe0b090, 0xc08a68, 0x8a5a3e, 0x5e3a28, 0xd8a888];
  const mats = new Map();
  function mat(hex, U) {
    if (!mats.has(hex)) { const m = share(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.88, metalness: 0, envMapIntensity: 0.4 }), U, 'pa-person'); m.userData.keep = true; mats.set(hex, m); }
    return mats.get(hex);
  }

  class Traveler {
    constructor(prop, U) {
      T();
      this.prop = prop; this.pose = prop.pose; this.headYaw = 0; this.wave = 0; this.greeted = false;
      const r = new PA.RNG(prop.seed || 1);
      const cloth = mat(r.pick(CLOTH), U), cloth2 = mat(r.pick(CLOTH), U), skin = mat(r.pick(SKIN), U), pack = mat(r.pick([0x6a5238, 0x4a4038, 0x7a3a2a, 0x3a4048]), U);
      const cap = (rad, len) => new THREE.CapsuleGeometry(rad, len, 3, 8);
      const g = (this.root = new THREE.Group());
      const M = (geo, m, x, y, z, parent) => { const o = new THREE.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = true; (parent || g).add(o); return o; };
      const hips = (this.hips = new THREE.Group()); g.add(hips);
      const torso = (this.torso = new THREE.Group()); hips.add(torso);
      M(cap(0.17, 0.32), cloth, 0, 0.3, 0, torso).scale.set(1, 1, 0.78);
      const head = (this.head = new THREE.Group()); head.position.y = 0.72; torso.add(head);
      M(new THREE.SphereGeometry(0.11, 12, 10), skin, 0, 0, 0, head);
      if (r.chance(0.6)) { M(new THREE.CylinderGeometry(0.2, 0.22, 0.03, 12), cloth2, 0, 0.07, 0, head); M(new THREE.CylinderGeometry(0.1, 0.12, 0.09, 10), cloth2, 0, 0.12, 0, head); }
      else M(new THREE.SphereGeometry(0.118, 12, 8, 0, 6.3, 0, 1.6), cloth2, 0, 0.012, 0, head);
      M(new THREE.BoxGeometry(0.32, 0.42, 0.2), pack, 0, 0.36, 0.2, torso);
      if (r.chance(0.5)) M(new THREE.CylinderGeometry(0.06, 0.06, 0.36, 8).rotateZ(Math.PI / 2), cloth2, 0, 0.6, 0.24, torso);
      this.arms = [];
      for (const s of [-1, 1]) {
        const sh = new THREE.Group(); sh.position.set(s * 0.21, 0.52, 0); torso.add(sh);
        M(cap(0.05, 0.24), cloth, 0, -0.15, 0, sh);
        const el = new THREE.Group(); el.position.y = -0.3; sh.add(el);
        M(cap(0.044, 0.22), cloth, 0, -0.13, 0, el);
        M(new THREE.SphereGeometry(0.045, 8, 6), skin, 0, -0.28, 0, el);
        this.arms.push({ sh, el });
      }
      this.legs = [];
      for (const s of [-1, 1]) {
        const hp = new THREE.Group(); hp.position.set(s * 0.1, 0, 0); hips.add(hp);
        M(cap(0.068, 0.3), cloth2, 0, -0.21, 0, hp);
        const kn = new THREE.Group(); kn.position.y = -0.43; hp.add(kn);
        M(cap(0.058, 0.3), cloth2, 0, -0.2, 0, kn);
        M(new THREE.BoxGeometry(0.1, 0.07, 0.2), pack, 0, -0.43, -0.04, kn);
        this.legs.push({ hp, kn });
      }
      if (this.pose === 'walk') { this.len = Math.hypot(prop.bx - prop.ax, prop.bz - prop.az); this.t = r.range(0, 1); this.dirn = r.chance(0.5) ? 1 : -1; }
      this.place();
    }

    place() {
      const p = this.prop, g = this.root;
      g.position.set(p.x || 0, p.y || 0, p.z || 0);
      g.rotation.y = p.yaw || 0;
      const L = this.legs, A = this.arms;
      if (this.pose === 'sit') {
        this.hips.position.set(0, 0.16, 0);
        for (const [i, l] of L.entries()) { l.hp.rotation.set(-1.25, 0, (i ? -1 : 1) * 0.25); l.kn.rotation.set(2.2, 0, 0); }
        for (const [i, a] of A.entries()) { a.sh.rotation.set(-0.6, 0, (i ? -1 : 1) * 0.15); a.el.rotation.set(-0.9, 0, 0); }
        this.torso.rotation.x = 0.12;
      } else if (this.pose === 'ledge') {
        this.hips.position.set(0, 0.08, 0);
        for (const [i, l] of L.entries()) { l.hp.rotation.set(-1.45, 0, (i ? -1 : 1) * 0.08); l.kn.rotation.set(1.35 + i * 0.2, 0, 0); }
        for (const [i, a] of A.entries()) { a.sh.rotation.set(0.35, 0, (i ? -1 : 1) * 0.35); a.el.rotation.set(-0.3, 0, 0); }
        this.torso.rotation.x = -0.05;
      } else this.hips.position.set(0, 0.92, 0);
    }

    update(dt, time, eye) {
      const p = this.prop, g = this.root;
      if (this.pose === 'walk') {
        this.t += (this.dirn * p.speed * dt) / Math.max(1, this.len);
        if (this.t > 1) { this.t = 1; this.dirn = -1; } else if (this.t < 0) { this.t = 0; this.dirn = 1; }
        const u = 0.06 + this.t * 0.88, q = curve([p.ax, p.ay, p.az], [p.bx, p.by, p.bz], p.sag, u);
        g.position.set(q[0], q[1] + 0.03, q[2]);
        g.rotation.y = Math.atan2((p.bx - p.ax) * this.dirn, (p.bz - p.az) * this.dirn) + Math.PI;
        const ph = time * 5.5 * p.speed * 1.6 + (p.seed || 0);
        for (const [i, l] of this.legs.entries()) { const s = Math.sin(ph + i * Math.PI); l.hp.rotation.x = s * 0.45; l.kn.rotation.x = Math.max(0, -Math.cos(ph + i * Math.PI)) * 0.7; }
        for (const [i, a] of this.arms.entries()) { a.sh.rotation.x = -Math.sin(ph + i * Math.PI) * 0.35; a.el.rotation.x = -0.25; }
        this.hips.position.y = 0.92 + Math.abs(Math.cos(ph)) * 0.03;
        return;
      }
      // breathing, and a glance at whoever comes by
      this.torso.rotation.x = (this.pose === 'sit' ? 0.12 : -0.05) + Math.sin(time * 1.4 + (p.seed || 0)) * 0.02;
      const dx = eye.x - g.position.x, dz = eye.z - g.position.z, d = Math.hypot(dx, dz, eye.y - g.position.y);
      let want = Math.sin(time * 0.13 + (p.seed || 0)) * 0.5;
      if (d < 14) want = clamp(PA.angDiff(g.rotation.y + Math.PI, Math.atan2(dx, dz)) * -1, -1.3, 1.3);
      this.headYaw += (want - this.headYaw) * (1 - Math.exp(-3 * dt));
      this.head.rotation.y = this.headYaw;
      this.head.rotation.x = d < 14 ? clamp(-Math.atan2(eye.y - (g.position.y + 1), Math.hypot(dx, dz)), -0.5, 0.5) * 0.6 : 0;
      if (this.wave > 0) {
        this.wave -= dt;
        const a = this.arms[1];
        a.sh.rotation.set(-2.6, 0, -0.3 + Math.sin(time * 9) * 0.25); a.el.rotation.set(-0.5, 0, 0);
        if (this.wave <= 0) this.place();
      }
    }
  }

  PA.Life = { trees, grass, birds, flags, bridges, falls, flames, smoke, Traveler, curve, share };
})(typeof globalThis !== 'undefined' ? globalThis : this);
