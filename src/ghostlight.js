// Ghostlight — perspective pixel art, after Dylan Ebert's texel splatting.
// https://dylanebert.com/texel-splatting/
//
// Each face is an ordinary WebGL2 colour + depth target so we can reuse the game's
// lighting, shadows, fog and materials. The cube never turns with the camera. Draw
// only the part of each face the view needs, plus a border for parallax and turns.
(function (root) {
  'use strict';
  const PA = root.PA;
  const CELL = 0.32, FADE = 0.075;
  const RES = { low: 192, medium: 256, high: 320, ultra: 416 };
  const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

  // Clip the square face against the four planes through the eye. In face
  // coordinates a ray is (x, y, -1). Its dot with each plane is linear in x,y.
  function footprint(planes, basis, size) {
    const m = basis.elements;
    let poly = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const p of planes) {
      const dot = (i) => p.x * m[i] + p.y * m[i + 1] + p.z * m[i + 2];
      const a = dot(0), b = dot(3), c = -dot(6), next = [];
      let u = poly[poly.length - 1], d = a * u[0] + b * u[1] + c;
      for (const v of poly) {
        const e = a * v[0] + b * v[1] + c;
        if ((d < 0) !== (e < 0)) {
          const t = d / (d - e);
          next.push([u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t]);
        }
        if (e >= 0) next.push(v);
        u = v; d = e;
      }
      if (!next.length) return null;
      poly = next;
    }
    const x = poly.map(p => (p[0] + 1) * size / 2), y = poly.map(p => (p[1] + 1) * size / 2);
    return [Math.max(0, Math.floor(Math.min(...x))), Math.max(0, Math.floor(Math.min(...y))),
      Math.min(size, Math.ceil(Math.max(...x))), Math.min(size, Math.ceil(Math.max(...y)))];
  }

  const DEPTH = `
    uniform sampler2D tZ;
    uniform vec2 clipZ;
    uniform ivec4 rect;
    float distanceAt(ivec2 p) {
      float z = texelFetch(tZ, clamp(p, rect.xy, rect.zw - 1), 0).x;
      return clipZ.x / (1.0 - z * (1.0 - clipZ.x / clipZ.y));
    }`;

  // One instanced quad per captured sample. Keep all four corners on the
  // same face-depth plane. Expand just the edges that can open a crack.
  const SPLAT = DEPTH + `
    uniform mat3 basis;
    uniform vec3 offset;
    uniform float size;
    flat out ivec2 sampleAt;
    void main() {
      int width = rect.z - rect.x;
      ivec2 p = rect.xy + ivec2(gl_InstanceID % width, gl_InstanceID / width);
      sampleAt = p;
      float d = distanceAt(p);
      vec2 xy = (vec2(p) + 0.5) * (2. / size) - 1.;
      vec2 signXY = sign(position.xy);
      vec2 adjacent = vec2(distanceAt(p + ivec2(signXY.x, 0)), distanceAt(p + ivec2(0, signXY.y)));
      vec2 jump = abs(adjacent - d) / d;
      vec3 delta = offset * basis;
      vec2 shift = abs(delta.xy + delta.z * xy) / max(d - delta.z, 0.05);
      vec2 grow = min(vec2(0.46), shift * jump * (size * 0.45));
      grow = mix(grow, vec2(0.32), smoothstep(0.025, 0.12, jump));
      vec2 corner = xy + signXY * (1.0 + grow) / size;
      vec3 ray = basis * vec3(corner, -1.);
      vec3 world = d > clipZ.y * 0.99 ? 900. * ray : offset + d * ray;
      gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * world, 1.);
    }`;

  // Lightness in OKLab. Subtracting the same value from all three LMS
  // cube roots changes L alone. Leave the peaks of lights in HDR for bloom.
  const COLOR = DEPTH + `
    uniform sampler2D tColor;
    float bayer(ivec2 p) {
      const int B[16] = int[16](0,8,2,10, 12,4,14,6, 3,11,1,9, 15,7,13,5);
      return (float(B[(p.x & 3) + 4 * (p.y & 3)]) + 0.5) / 16.;
    }
    vec4 shadeAt(ivec2 p, float d) {
      vec4 src = texelFetch(tColor, p, 0);
      vec3 col = clamp(src.rgb, 0., 48.);
      vec3 lms = pow(mat3(0.412222,0.211903,0.088302, 0.536333,0.680700,0.281719,
                         0.051446,0.107397,0.629979) * col, vec3(1./3.));
      float L = dot(lms, vec3(0.210454,0.793618,-0.004072));
      // A break in depth draws on the near side only. Second differences
      // of inverse depth find folds without inking flat, raking surfaces.
      vec4 q = d / vec4(distanceAt(p + ivec2(-1,0)), distanceAt(p + ivec2(1,0)),
                        distanceAt(p + ivec2(0,-1)), distanceAt(p + ivec2(0,1)));
      float edge = smoothstep(0.05, 0.23, 1. - min(min(q.x, q.y), min(q.z, q.w)));
      vec2 fold = q.xz + q.yw - 2.;
      float ridge = smoothstep(0.005, 0.036, max(fold.x, fold.y));
      float crease = smoothstep(0.008, 0.04, -min(fold.x, fold.y));
      float stepL = mix(0.046, 0.025, smoothstep(12., 75., d));
      float band = floor(L / stepL + 0.5 + 0.38 * (bayer(p) - 0.5)) * stepL;
      float ink = mix(0.043 * ridge - 0.044 * crease, -0.09, edge);
      float target = band + ink * (1. - smoothstep(12., 62., d)) * smoothstep(0.06,0.27,L);
      lms = max(lms + (target - L) * (1. - smoothstep(0.78,1.1,L)), 0.);
      col = mat3(4.076742,-1.268438,-0.004196, -3.307712,2.609757,-0.703419,
                 0.230970,-0.341319,1.707615) * (lms*lms*lms);
      return vec4(max(vec3(0.),col), src.a);
    }`;

  const PROJECT = COLOR + `
    flat in ivec2 sampleAt;
    uniform float fraction;
    uniform bool previous;
    void main() {
      if (previous == (bayer(ivec2(gl_FragCoord.xy)) < fraction)) discard;
      gl_FragColor = shadeAt(sampleAt, distanceAt(sampleAt));
    }`;

  // A single perspective capture suffices for the eye probe: it is already
  // aligned with the display. Put its samples just behind matching splats.
  // Newly revealed rock and the animated climber thus keep their own depth.
  const EYE = COLOR + `
    varying vec2 vUv;
    void main() {
      ivec2 p = ivec2(vUv * vec2(rect.zw));
      float d = distanceAt(p);
      gl_FragColor = shadeAt(p, d);
      gl_FragDepth = min(1., (1. - clipZ.x / (d * 1.035)) / (1. - clipZ.x / clipZ.y));
    }`;

  function target(T, w, h) {
    const z = new T.DepthTexture(w, h, T.FloatType);
    z.minFilter = z.magFilter = T.NearestFilter;
    return new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, minFilter: T.NearestFilter,
      magFilter: T.NearestFilter, generateMipmaps: false, depthTexture: z });
  }

  // Trace the actual finger-clear intervals from World, including cutouts,
  // rather than every seam in the voxel mesh. Draw after splatting so even
  // a two-finger hold retains a light edge at low detail. Keep depth testing
  // on so rock, hands and the climber's body can still hide it.
  const CHALK_RADIUS = 7;
  class Chalk {
    constructor(R) {
      const T = root.THREE;
      this.near = [];
      this.material = new T.ShaderMaterial({
        transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
        uniforms: {
          uJit: R.U.uJit, uPx: R.U.uPx, uRadius: { value: CHALK_RADIUS },
          uEye: { value: new T.Vector3() }, uScale: { value: R.H / 720 },
        },
        vertexShader: PA.Rock.DISP + `
          attribute vec4 span; // lo, hi, height, face coordinate
          attribute vec4 face; // outward x,z, grip class, thin
          uniform float uPx, uScale;
          varying vec3 vPoint;
          varying vec4 vChalk;
          void main() {
            float along = mix(span.x, span.y, uv.x);
            vec3 p = abs(face.x) > .5 ? vec3(span.w,span.z,along) : vec3(along,span.z,span.w);
            vPoint = p;
            p += paDisp(p, 0.);
            vec3 axis = vec3(-face.y,0.,face.x);
            vec3 across = cross(axis,cameraPosition-p);
            across /= max(length(across), .001);
            vec4 view = viewMatrix * vec4(p,1.);
            // Follow the top edge. Clamp the stroke in screen pixels so it
            // neither disappears at a distance nor fills a close-up grip.
            float pixel = max(.05,-view.z) / uPx;
            float width = clamp(.009 + .0025 * face.z, pixel * max(1.8,2.7*uScale), pixel * max(4.,7.*uScale));
            float band = uv.y * 2.35 - 1.85;
            view.xyz += mat3(viewMatrix) * across * (width * band);
            // A small allowance for the rock bevel and the depth of a splat.
            view.xyz *= 1. - min(.08, (.007 + pixel * 1.4) / max(.05,-view.z));
            gl_Position = projectionMatrix * view;
            vChalk = vec4(along, band, face.w, min(span.y-span.x,1.));
          }`,
        fragmentShader: `
          uniform vec3 uEye;
          uniform float uRadius;
          varying vec3 vPoint;
          varying vec4 vChalk;
          void main() {
            float fade = 1. - smoothstep(2.4,uRadius,distance(vPoint,uEye));
            float small = max(vChalk.z, 1. - smoothstep(.24,.8,vChalk.w));
            // Quieter on the ground below the climber than on the way up.
            float base = smoothstep(.32,1.7,uEye.y-vPoint.y) * (1. - vChalk.z);
            float grain = fract(52.982 * fract(.06711 * floor(vChalk.x * 64.) + .00584 * floor(vPoint.y * 32.)));
            float b = vChalk.y;
            vec3 chalk = vec3(.32,.56,.47) * (.72 + .38 * grain);
            vec3 ink = vec3(.005,.012,.029);
            float light = step(-.74 + .3 * grain,b) * step(b,.22);
            float dust = step(-1.45 + .6 * grain,b) * step(b,-.4);
            vec3 col = mix(ink, chalk, max(light, .27 * dust));
            float a = mix(.76,.97,small) * (1.-.74*base) * fade;
            gl_FragColor = vec4(col, a);
          }`,
      });
    }

    draw(R, player) {
      const T = root.THREE, e = player.eye, r = CHALK_RADIUS, p = R.camera.position;
      const list = player.world.ledgesNear(e.x, e.z, r, this.near, e.y - r, e.y + r);
      if (!list.length) return;
      if (!this.mesh || this.mesh.geometry.attributes.span.count < list.length) {
        if (this.mesh) this.mesh.geometry.dispose();
        const geo = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1));
        const capacity = T.MathUtils.ceilPowerOfTwo(list.length);
        for (const name of ['span', 'face']) geo.setAttribute(name,
          new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage));
        this.mesh = new T.Mesh(geo, this.material);
        this.mesh.frustumCulled = false;
      }
      const geo = this.mesh.geometry, { span, face } = geo.attributes;
      let n = 0;
      for (const L of list) {
        const side = ((L.alongZ ? p.x : p.z) - L.e) * (L.nx + L.nz);
        if (side < 0 && (p.y < L.y || L.box.thin)) continue;
        const t = L.alongZ ? e.z : e.x;
        const d = (L.alongZ ? e.x : e.z) - L.e, dy = e.y - L.y, dt = Math.max(L.lo - t, t - L.hi, 0);
        if (d*d + dy*dy + dt*dt >= r*r) continue;
        span.setXYZW(n, L.lo, L.hi, L.y, L.e);
        face.setXYZW(n++, L.nx, L.nz, L.cls, +L.box.thin);
      }
      if (!n) return;
      geo.instanceCount = n;
      for (const a of [span, face]) { a.clearUpdateRanges(); a.addUpdateRange(0, 4 * n); a.needsUpdate = true; }
      this.material.uniforms.uEye.value.copy(e);
      R.r.render(this.mesh, R.camera);
    }

    dispose() {
      if (this.mesh) this.mesh.geometry.dispose();
      this.material.dispose();
    }
  }

  class Ghostlight {
    constructor(R, pixelScale = 1) {
      const T = root.THREE, n = this.size = Math.round((RES[R.qName] || RES.high) * pixelScale);
      this.eye = target(T, Math.round(n * 0.85 * R.camera.aspect), Math.round(n * 0.85));
      this.cam = new T.PerspectiveCamera(90, 1, R.camera.near, R.camera.far);
      this.faces = AXES.map(([x, y, z]) => {
        this.cam.up.set(0, y ? 0 : 1, -y);
        this.cam.lookAt(x, y, z);
        this.cam.updateMatrixWorld();
        return { rotation: this.cam.quaternion.clone(), basis: new T.Matrix3().setFromMatrix4(this.cam.matrixWorld) };
      });
      this.grid = this.probe(); this.old = this.probe();
      this.snap = new T.Vector3();
      this.frustum = new T.Frustum(); this.matrix = new T.Matrix4();
      this.hidden = [R.body.root, R.hands.root, ...R.marks];
      this.chalk = new Chalk(R);
      const uniforms = this.uniforms = {
        size: { value: n }, clipZ: { value: new T.Vector2(this.cam.near, this.cam.far) },
        tColor: { value: null }, tZ: { value: null }, rect: { value: new Int32Array(4) },
        basis: { value: null }, offset: { value: new T.Vector3() }, fraction: { value: 1 }, previous: { value: false },
      };
      this.fill = new T.ShaderMaterial({ uniforms, vertexShader: R.mFinal.vertexShader, fragmentShader: EYE });
      this.scene = new T.Scene();
      const geo = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2, 2));
      this.mesh = new T.Mesh(geo, new T.ShaderMaterial({ uniforms, vertexShader: SPLAT, fragmentShader: PROJECT }));
      this.mesh.frustumCulled = false;
      this.scene.add(this.mesh);
    }

    probe() {
      return { origin: new root.THREE.Vector3(), faces: this.faces.map(() => ({})), valid: false };
    }

    dispose() {
      this.chalk.dispose();
      this.eye.dispose(); this.fill.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose();
      for (const p of [this.grid, this.old]) for (const f of p.faces) if (f.rt) f.rt.dispose();
    }

    // Cache a padded rectangle on each face. The small border lets the view
    // turn between refreshes. One ordinary shadow pass serves every face.
    capture(R, i, box) {
      const f = this.grid.faces[i], n = this.size, pad = Math.ceil(n * 0.08);
      if (f.box && box[0] >= f.box[0] && box[1] >= f.box[1] && box[2] <= f.box[2] && box[3] <= f.box[3] && R.time - f.time < 0.1) return;
      const x = Math.max(0, box[0] - pad), y = Math.max(0, box[1] - pad);
      const x1 = Math.min(n, box[2] + pad), y1 = Math.min(n, box[3] + pad);
      const rt = f.rt || (f.rt = target(root.THREE, n, n));
      rt.viewport.set(x, y, x1 - x, y1 - y);
      rt.scissor.copy(rt.viewport); rt.scissorTest = true;
      this.cam.setViewOffset(n, n, x, n - y1, x1 - x, y1 - y);
      this.cam.quaternion.copy(this.faces[i].rotation);
      R.r.setRenderTarget(rt);
      R.r.render(R.scene, this.cam);
      f.box = [x, y, x1, y1]; f.time = R.time;
    }

    bind(rt, box) {
      const u = this.uniforms;
      u.tColor.value = rt.texture; u.tZ.value = rt.depthTexture;
      u.rect.value.set(box);
    }

    draw(R, probe, boxes) {
      const u = this.uniforms;
      u.previous.value = probe === this.old;
      u.offset.value.subVectors(probe.origin, R.camera.position);
      probe.faces.forEach((f, i) => {
        if (!f.box || !boxes[i]) return;
        u.basis.value = this.faces[i].basis;
        this.bind(f.rt, f.box);
        this.mesh.geometry.instanceCount = (f.box[2] - f.box[0]) * (f.box[3] - f.box[1]);
        R.r.render(this.scene, R.camera);
      });
    }

    render(R, player) {
      const r = R.r, cam = R.camera, n = this.size, pos = cam.position;
      const snapped = this.snap.copy(pos).multiplyScalar(1 / CELL).round().multiplyScalar(CELL);
      if (!this.grid.valid || !snapped.equals(this.grid.origin)) {
        [this.old, this.grid] = [this.grid, this.old];
        this.grid.origin.copy(snapped); this.grid.valid = true;
        for (const f of this.grid.faces) f.box = null;
        this.changed = R.time;
      }
      const fraction = this.old.valid && this.old.origin.distanceTo(pos) < CELL * 1.5 ?
        PA.clamp((R.time - this.changed) / FADE, 0.08, 1) : 1;
      this.uniforms.fraction.value = fraction;
      this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const planes = this.frustum.planes.slice(0, 4).map(p => p.normal);
      const boxes = this.faces.map(face => footprint(planes, face.basis, n));
      const visible = this.hidden.map(o => o.visible), px = R.U.uPx.value;
      const shadows = r.shadowMap.autoUpdate, clear = r.autoClear;
      try {
        for (const mark of R.marks) mark.visible = false;
        R.U.uPx.value = px * this.eye.height / R.H;
        r.setRenderTarget(this.eye);
        r.render(R.scene, cam);
        r.shadowMap.autoUpdate = false;
        for (const o of this.hidden) o.visible = false;
        this.cam.position.copy(snapped);
        R.dome.position.copy(snapped); R.skyU.uCam.value.copy(snapped); R.U.uFogY.value = snapped.y;
        R.U.uPx.value = n / 2;
        boxes.forEach((box, i) => { if (box) this.capture(R, i, box); });
        this.bind(this.eye, [0, 0, this.eye.width, this.eye.height]);
        R.pass(this.fill, R.rt);
        r.autoClear = false;
        if (fraction < 1) this.draw(R, this.old, boxes);
        this.draw(R, this.grid, boxes);
        R.U.uPx.value = px;
        this.chalk.draw(R, player);
        // Marks stay aligned to the grip even if a probe missed a thin lip.
        R.marks.forEach((m, i) => { if (visible[i + 2]) { m.visible = true; r.render(m, cam); } });
      } finally {
        this.hidden.forEach((o, i) => { o.visible = visible[i]; });
        R.dome.position.copy(pos); R.skyU.uCam.value.copy(pos); R.U.uFogY.value = pos.y;
        R.U.uPx.value = px;
        r.shadowMap.autoUpdate = shadows; r.autoClear = clear;
      }
    }
  }
  PA.Ghostlight = Ghostlight;
})(typeof globalThis !== 'undefined' ? globalThis : this);
