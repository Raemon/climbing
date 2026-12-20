// The title portrait uses the same meshes and two-bone solvers as the climb, but a separate
// pose so that trying a different climber can never move the hands in a saved run.
(function (root) {
  'use strict';
  const PA = root.PA,
    D = PA.BODY,
    aim = PA.Body.aim;
  let T;
  const el = (id) => root.document.getElementById(id);
  const V = (...args) => new T.Vector3(...args);
  const ease = PA.smoothstep;
  const beat = (t, a, b, c, d) => ease(a, b, t) * (1 - ease(c, d, t));

  const STEP = 0.21;
  class Portrait {
    constructor() {
      T = root.THREE;
      this.scene = new T.Scene();
      const U = { uGlow: { value: 1 } };
      this.hands = new PA.Hands(this.scene, U);
      this.body = new PA.Body(this.scene, U);
      this.models = new PA.Climbers(this.body, this.hands, U);
      this.fill = new T.HemisphereLight(0xfff5e9, 0x9e9db7, 1.34);
      this.scene.add(this.fill);
      const light = (color, strength, x, y, z) => {
        const l = new T.DirectionalLight(color, strength);
        l.position.set(x, y, z);
        this.scene.add(l);
        return l;
      };
      this.key = light(0xffe6bf, 2.36, 3, 5, -4);
      this.rim = light(0xffd593, 3.2, -3, 4, 3);
      light(0xc9eaff, 1.43, -4, 2, -4);
      this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 12);
      this.wind = { vel: V() };
      this.pole = V();
      this.offset = V();
      this.euler = new T.Euler();
      this.turn = new T.Quaternion();
    }
    pose(t, dt) {
      const B = this.body,
        H = this.hands,
        id = this.models.id;
      const red = id === 'ember',
        rook = id === 'rook';
      const cycle = t % (red ? 13.6 : 16.2);
      // Eyes lead the chin, then the sternum and finally the pack. Give the
      // inhalation a faster attack and a little pause at the end of the exhale.
      const phase = t * (red ? 1.76 : 1.46) + 0.16 * Math.sin(0.67 * t);
      const breath = Math.sin(phase) + 0.18 * Math.sin(2 * phase + 0.8);
      const glance = beat(cycle, 1.4, 1.78, 4.38, 4.75);
      const look = beat(cycle, 1.59, 2.45, 4.57, 5.44);
      const lean = beat(cycle, 1.85, 3.14, 4.9, 6.44);
      const change = beat(cycle, 5.18, 6.81, 10.92, 12.85);
      const dip = beat(cycle, 5.15, 5.72, 5.73, 6.65) + beat(cycle, 11.15, 11.62, 11.68, 12.65);
      const check = beat(cycle, 7.35, 8.43, 9.24, 10.2);
      const reach = beat(cycle, 7.09, 8.17, 9.58, 10.88);
      const tug = beat(cycle, 8.53, 8.81, 8.91, 9.41);
      const gesture = rook ? look : reach;
      const arc = Math.sin(Math.PI * gesture);
      const shift = red ? 0.091 - 0.109 * change : rook ? 0.046 - 0.112 * change : -0.037 + 0.062 * change;
      const tilt = red ? 0.095 - 0.124 * change : rook ? -0.076 - 0.03 * change : 0.02;
      const y = (red ? 0.864 : rook ? 0.851 : 0.87) - dip * 0.027 - change * 0.011 + 0.003 * breath;
      B.pelvis.position.set(shift, y, (rook ? -0.056 : -0.001) - 0.046 * change);
      B.pelvis.rotation.set(-0.04, (red ? 0.26 : rook ? 0.18 : -0.08) - 0.13 * change, tilt, 'YXZ');
      B.P.copy(B.pelvis.position);
      B.chest.rotation.set(
        (rook ? -0.199 : -0.059) + 0.038 * breath + 0.055 * lean - 0.1 * check,
        (red ? -0.24 : 0.04) + 0.22 * lean + (red ? 0.16 : -0.12) * reach,
        -tilt * 0.83 - 0.07 * tug,
        'YXZ',
      );
      B.chest.position.set(
        shift * 0.43 - 0.045 * lean,
        y + 0.526 + 0.01 * breath - 0.017 * tug,
        B.P.z + (rook ? -0.107 : -0.04) + 0.021 * lean - 0.037 * check,
      );
      B.head.position.set(0, 0.196, -0.03).applyQuaternion(B.chest.quaternion).add(B.chest.position);
      B.head.rotation.set(
        0.025 + 0.023 * breath + 0.29 * look - 0.41 * check,
        (red ? 0.08 : 0.02) + 0.05 * Math.sin(t * 0.88) + 0.48 * look + (red ? 0.39 : -0.36) * check - 0.23 * change,
        -tilt * 0.57 - 0.137 * check + 0.049 * lean,
        'YXZ',
      );
      for (let i = 0; i < 2; i++) {
        const g = B.legs[i],
          s = g.s;
        g.hip
          .set(s * D.hipW, -D.hipDrop, 0)
          .applyQuaternion(B.pelvis.quaternion)
          .add(B.P);
        if (rook) g.pos.set(s < 0 ? -0.216 : 0.206, D.ankle + (s < 0 ? STEP : 0), s < 0 ? -0.257 : 0.082);
        else if (red) g.pos.set(s < 0 ? -0.175 : 0.142, D.ankle, s < 0 ? -0.142 : 0.077);
        else g.pos.set(s * 0.191, D.ankle, s * 0.078);
        B.ik(g.hip, g.pos, this.pole.set(s * (red ? 0.24 : 0.54), 0, -1), g.knee);
        aim(g.thigh, g.hip, g.knee);
        aim(g.shin, g.knee, g.pos);
        g.foot.position.copy(g.pos);
        g.foot.rotation.y = -s * (s < 0 ? 0.14 : red ? 0.41 : 0.55);

        const h = H.hands[i],
          S = B.sh[i]
            .set(s * D.shW, -D.shDrop, 0)
            .applyQuaternion(B.chest.quaternion)
            .add(B.chest.position);
        let curl = 0.23 + 0.12 * breath;
        if (s > 0 && red) {
          // Plant the heel of the glove on the belt as the hip shifts underneath it.
          h.pos.set(0.181, 0.137, -0.129).applyQuaternion(B.pelvis.quaternion).add(B.P);
          h.pole.set(1, 0, 0.92);
          h.quat.setFromEuler(this.euler.set(-1.16, 0.93, -0.82, 'YXZ'));
          curl = 0.04;
        } else if (!red && s > 0) {
          // A loaded pack strap. The elbow comes in after the fingers close.
          h.pos
            .set(0.183, -0.196 - 0.029 * tug, -0.153 - 0.017 * tug)
            .applyQuaternion(B.chest.quaternion)
            .add(B.chest.position);
          h.pole.set(0.62 - 0.32 * tug, -1.32, 0.52);
          h.quat.setFromEuler(this.euler.set(0.43 - 0.08 * tug, 1.32, -1.92 + 0.14 * tug, 'YXZ')).premultiply(B.chest.quaternion);
          curl = 0.96 + 0.04 * tug;
        } else {
          if (rook) {
            this.offset.copy(g.knee).add(this.pole.set(-0.128, 0.151, 0.032));
            // Rook sights the route under a raised glove, then settles onto the knee.
            h.pos.set(-0.151, 0.049, -0.159).applyQuaternion(B.head.quaternion).add(B.head.position);
            h.pos.lerp(this.offset, 1 - look);
            h.pos.z -= 0.22 * arc;
            h.pos.x -= 0.065 * arc;
          } else {
            // Turn the palm over to inspect the tape, then flex the fingers.
            h.pos.set(-0.327 - 0.046 * arc + 0.152 * reach, -0.57 + 0.39 * reach, -0.09 - 0.215 * arc - 0.312 * reach + 0.029 * breath);
            h.pos.applyQuaternion(B.chest.quaternion).add(B.chest.position);
          }
          h.pole.set(-0.67 - 1.2 * gesture, -0.6 - 0.87 * gesture, 0.83 - 0.61 * gesture);
          h.quat.setFromEuler(this.euler.set(rook ? -0.97 : -1.35, -0.15, 1.48, 'YXZ'));
          if (rook) {
            this.turn.setFromEuler(this.euler.set(0.05, -1.42, -0.28, 'YXZ')).premultiply(B.head.quaternion);
          } else this.turn.setFromEuler(this.euler.set(0.86 + 0.19 * tug, -0.35, 2.21 - 0.85 * tug, 'YXZ'));
          h.quat.slerp(this.turn, gesture);
          curl = PA.lerp(curl, 0.025 + 0.93 * tug, gesture);
        }
        H.bones(h, i, S);
        if (rook && s < 0) h.aim(PA.HAND_POSES.relaxed, PA.HAND_POSES.flat, look);
        else h.aim(PA.HAND_POSES.relaxed, PA.HAND_POSES.loose, curl);
        if (red && s < 0)
          for (let j = 0; j < 16; j++) {
            const lag = 0.024 * Math.floor(j / 4);
            const spread = beat(cycle - lag, 7.95, 8.4, 8.49, 8.81);
            h.tgt[j] = PA.lerp(h.tgt[j], PA.HAND_POSES.open[j], spread * 0.72);
          }
        if (rook && s > 0) {
          for (let j = 0; j < 16; j += 4) {
            h.tgt[j] += 0.12 * tug;
            h.tgt[j + 1] += 0.28 + 0.14 * tug;
            h.tgt[j + 2] += 0.24;
          }
          h.tgt[16] = 0.04;
          h.tgt[17] = 0.91;
          h.tgt[18] = 0.77;
        }
        h.pose.set(h.tgt);
        h.life = 1;
        h.applyPose(0, t);
      }
      B.shoulderCaps(B.sh[0], B.sh[1]);
      if (B.classic) {
        B.drape();
        B.scarf(dt, null, this.wind, this.pole.set(0, 0, -1), this.offset.set(1, 0, 0), t);
        B.init = true;
      }
      this.models.update(dt, t, 0.12 * breath, tug * 0.4, glance - look, check);
    }
  }
  // A shelf under the boots, with a broken lip, a few wind-bent tufts and deep
  // fissures in the shade. It stays under the same sun as the moving climber.
  function outcrop(scene, step = false) {
    const p = [],
      colors = [],
      rng = new PA.RNG(241),
      rnd = (a, b) => rng.range(a, b);
    function triangle(a, b, c, hex, gain) {
      const col = new T.Color(hex).multiplyScalar(gain);
      for (const u of [a, b, c]) {
        p.push(...u);
        colors.push(col.r, col.g, col.b);
      }
    }
    function slab(x, z, y, w, d, stone, grass) {
      const N = 11,
        rim = [],
        bevel = [],
        bottom = [];
      for (let i = 0; i < N; i++) {
        const a = (2 * Math.PI * (i + rnd(-0.18, 0.18))) / N,
          dx = w * Math.cos(a) * rnd(0.9, 1.12),
          dz = d * Math.sin(a) * rnd(0.9, 1.12);
        rim.push([x + dx, y, z + dz]);
        bevel.push([x + dx * 1.07, y - rnd(0.04, 0.15), z + dz * 1.09]);
        bottom.push([x + dx * rnd(0.8, 1.2), y - (step ? 0.28 : 1.7), z + dz * rnd(0.8, 1.2)]);
      }
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        triangle([x, y, z], rim[i], rim[j], stone, rnd(1, 1.14));
        triangle(rim[i], bevel[i], bevel[j], stone, 0.74);
        triangle(rim[i], bevel[j], rim[j], stone, 0.94);
        triangle(bevel[i], bottom[i], bottom[j], stone, 0.39);
        triangle(bevel[i], bottom[j], bevel[j], stone, 0.52);
        if (grass && rng.f() < 0.7) {
          const [ax, , az] = rim[i];
          for (let m = 0; m < 24; m++) {
            const u = ax + rnd(-0.08, 0.08),
              b = az + rnd(-0.06, 0.06),
              h = rnd(0.033, 0.23),
              k = rnd(-0.7, 0.25);
            triangle([u, y, b], [u + 0.014, y, b + 0.009], [u + h * k, y + h, b + 0.04], m % 4 ? 0xa98a47 : 0xecc066, rnd(0.58, 1.2));
          }
        }
      }
    }
    if (step) slab(-0.217, -0.31, STEP, 0.227, 0.295, 0x877766, false);
    else {
      slab(0, 0, 0, 0.86, 0.61, 0x817566, false);
      slab(0.96, -0.16, -0.07, 0.56, 0.48, 0x5e5a53, true);
      slab(0.77, 0.39, -0.025, 0.59, 0.34, 0x817263, true);
      slab(-0.55, 0.17, -0.17, 0.47, 0.56, 0x726356, true);
      slab(-0.92, -0.07, -0.39, 0.58, 0.66, 0x58504a, true);
      slab(2, 0, -0.14, 1.38, 0.76, 0x686257, true);
      for (let i = 0; i < 44; i++) {
        const x = rnd(-0.64, 0.64),
          z = rnd(-0.3, 0.31),
          w = rnd(0.009, 0.067);
        if (Math.abs(x) > 0.32 || Math.abs(z) > 0.24) slab(x, z, w * 0.55, w, w * 0.66, 0x988878, false);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const ledge = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 1 }));
    ledge.receiveShadow = true;
    scene.add(ledge);
    return ledge;
  }

  // Frame the summit about two thirds across the image and a third of the way down.
  // Step back from spawn for a clear view of the first pitches. A descent looks downhill.
  function opening(terrain, spawn, aspect) {
    const S = terrain.summit,
      dx = S.x - spawn.x,
      dz = S.z - spawn.z;
    const distance = Math.hypot(dx, dz) || 1,
      rise = S.y - spawn.y,
      retreat = Math.min(24, distance * 0.067);
    const fov = 52,
      half = Math.tan((fov * Math.PI) / 360),
      elevation = Math.atan2(rise - 7, distance + retreat);
    const pitch = PA.clamp(elevation - 0.32 * half, -0.39, 0.86);
    const yaw = Math.atan2(-dx, -dz) + Math.atan((0.37 * half * aspect) / Math.max(0.7, Math.cos(elevation)));
    return { x: spawn.x - (dx / distance) * retreat, y: spawn.y + (rise < 0 ? 12 : 7), z: spawn.z - (dz / distance) * retreat, yaw, pitch, fov };
  }

  // The expensive landscape is a still from the game's render pass. Keep one image per
  // world, replacing it only after the close ground, distant ridges and light are ready.
  class Selection {
    constructor(R) {
      this.R = R;
      const P = (this.portrait = new Portrait());
      this.actor = new T.Group();
      this.actor.add(P.body.root, P.hands.root);
      P.scene.add(this.actor);
      outcrop(P.scene);
      this.step = outcrop(this.actor, true);
      const sun = P.key;
      sun.castShadow = true;
      Object.assign(sun.shadow.camera, { left: -1.55, right: 1.55, bottom: -1.5, top: 2.4, near: 1, far: 13 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.normalBias = 0.002;
      sun.shadow.bias = -0.00025;
      const canvas = (this.still = root.document.createElement('canvas'));
      this.tex = new T.CanvasTexture(canvas);
      this.tex.minFilter = T.LinearFilter;
      this.tex.generateMipmaps = false;
      this.rt = new T.WebGLRenderTarget(1, 1, { samples: 4 });
      this.land = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
      this.mix = new T.ShaderMaterial({
        uniforms: { land: { value: this.land.texture }, rock: { value: this.rt.texture }, pixel: { value: new T.Vector2() } },
        vertexShader: 'varying vec2 uv0; void main(){uv0=uv; gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `varying vec2 uv0; uniform sampler2D land, rock; uniform vec2 pixel;
          void main(){
            vec4 f=texture2D(rock,uv0);
            vec3 sky=texture2D(land,uv0).rgb;
            vec3 ink=vec3(.057,.092,.105);
            float edge=min(texture2D(rock,uv0+pixel*vec2(1.,0.)).a,texture2D(rock,uv0+pixel*vec2(0.,1.)).a);
            vec3 c=pow(max(f.rgb/max(f.a,.001),vec3(0.)),vec3(.4545));
            c=mix(c,ink,.46*(1.-edge));
            c=mix(sky,c,f.a);
            float paper=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
            gl_FragColor=vec4(c+(paper-.5)*.024,1.);
          }`,
      });
      this.turn = 0;
      this.target = 0;
      this.time = 0;
      const drag = el('turn');
      drag.onpointerdown = (e) => {
        drag.setPointerCapture(e.pointerId);
        this.from = e.clientX;
      };
      drag.onpointermove = (e) => {
        if (drag.hasPointerCapture(e.pointerId)) {
          this.target -= (e.clientX - this.from) * 0.012;
          this.from = e.clientX;
        }
      };
    }
    choose(id) {
      this.portrait.models.select(id);
      this.step.visible = id === 'rook';
      this.target = 0;
      this.turn = -0.18;
      this.time = 0;
      el('player-name').textContent = id[0].toUpperCase() + id.slice(1);
    }
    world(run, region, remember) {
      const R = this.R,
        key = 'vista:' + run.world;
      const state = (this.view = { key, region, remember, run, age: 0, next: 0, ready: false });
      if (R.sun && R.hemi) {
        const P = this.portrait,
          night = R.U.uGhost.value || R.dark;
        P.fill.color.copy(R.hemi.color).lerp(new T.Color(0xfff5e9), night ? 0.14 : 0.44);
        P.fill.groundColor.copy(R.hemi.groundColor).lerp(new T.Color(0x9e9db7), 0.56);
        P.key.color.copy(R.sun.color).lerp(new T.Color(0xffe8bd), 0.42);
        P.key.intensity = night ? 1.48 : 2.83;
        P.rim.color.set(night ? 0x82cfe6 : 0xffd593);
        P.rim.intensity = night ? 1.9 : 3.2;
      }
      // Loading an old preview must never replace the new one after a quick change of world.
      if (!remember || !PA.Snap.ok || !root.createImageBitmap) return;
      PA.Snap.load(key)
        .then(async (data) => {
          if (
            !data ||
            data.seed !== run.seed ||
            data.style !== R.style ||
            data.gen !== PA.Worlds.get(run.world).gen ||
            Math.abs(data.aspect / R.camera.aspect - 1) > 0.08 ||
            data.layout !== 1 ||
            this.view !== state
          )
            return;
          const bmp = await root.createImageBitmap(data.image);
          if (this.view === state && !state.ready && Math.abs(data.aspect / R.camera.aspect - 1) <= 0.08) {
            this.copy(bmp);
            state.cached = true;
            state.aspect = data.aspect;
          }
          bmp.close();
        })
        .catch(() => {});
    }
    copy(src) {
      const dst = this.still,
        scale = Math.min(1, 2048 / src.width, 1440 / src.height);
      dst.width = Math.round(src.width * scale);
      dst.height = Math.round(src.height * scale);
      dst.getContext('2d', { alpha: false }).drawImage(src, 0, 0, dst.width, dst.height);
      this.tex.needsUpdate = true;
      this.mix.uniforms.land.value = this.tex;
    }
    draw(s, calm) {
      const R = this.R,
        Vw = this.view,
        P = this.portrait,
        r = R.r,
        cam = P.camera,
        ar = R.camera.aspect;
      const w = R.W,
        h = R.H,
        dt = s.dt;
      if (w !== this.rt.width || h !== this.rt.height) {
        this.rt.setSize(w, h);
        this.land.setSize(w, h);
        this.mix.uniforms.pixel.value.set(1 / w, 1 / h);
        Vw.ready = false;
        Vw.next = 0;
        if (Math.abs(Vw.aspect / ar - 1) > 0.08) Vw.cached = false;
      }
      let drew = false;
      Vw.age += dt;
      if (!Vw.ready && Vw.age >= Vw.next) {
        const reg = Vw.region,
          sp = reg.spawn;
        const ready = reg.settled && !R.farJob && !reg.pending(sp.x, sp.z, 38) && (!R.busy || Vw.age > 7);
        if (ready || !Vw.cached) {
          // Keep the landscape on the GPU while the tiles stream in. Only the
          // final still needs to be read back for storage between visits.
          const store = ready && Vw.remember && PA.Snap.ok;
          R.frame({ ...s, fade: 0, output: store ? null : this.land });
          drew = true;
          this.mix.uniforms.land.value = this.land.texture;
          if (ready) {
            Vw.ready = true;
            if (store) {
              this.copy(r.domElement);
              const meta = { aspect: ar, seed: Vw.run.seed, gen: PA.Worlds.get(Vw.run.world).gen, style: R.style, layout: 1 };
              this.still.toBlob(
                (image) => {
                  if (image && this.view === Vw) PA.Snap.saveVista(Vw.key, { ...meta, image });
                },
                'image/jpeg',
                0.93,
              );
            }
          }
        }
        Vw.next = Vw.age + 0.2;
      }
      if (!drew && R.busy) R.pump(6);
      this.time += dt * (calm ? 0.25 : 1);
      this.turn += (this.target - this.turn) * (1 - Math.exp(-11 * dt));
      // Bone targets are in rig space. Solve before rotating the whole figure.
      this.actor.rotation.y = 0;
      P.pose(this.time, dt);
      this.actor.rotation.y = this.turn + 0.42;
      const span = Math.max(2.96, 1.98 / ar),
        x = -0.25 * span * ar;
      cam.left = -span * ar * 0.5;
      cam.right = -cam.left;
      cam.top = span * 0.5;
      cam.bottom = -cam.top;
      const y = span * 0.245;
      cam.position.set(x, y + 0.68, -5);
      cam.lookAt(x, y, 0);
      cam.updateProjectionMatrix();
      r.setRenderTarget(this.rt);
      r.clear();
      r.render(P.scene, cam);
      R.pass(this.mix, null);
    }
    dispose() {
      this.view = null;
      this.R.quad.material = this.R.mFinal;
      const drag = el('turn');
      drag.onpointerdown = drag.onpointermove = null;
      const materials = new Set([this.portrait.models.material]),
        geometries = new Set();
      this.portrait.scene.traverse((o) => {
        if (o.isMesh) {
          geometries.add(o.geometry);
          materials.add(o.material);
        }
      });
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      this.portrait.key.shadow.dispose();
      this.rt.dispose();
      this.land.dispose();
      this.tex.dispose();
      this.mix.dispose();
    }
  }
  PA.Portrait = Portrait;
  PA.opening = opening;
  PA.Selection = Selection;
})(globalThis);
