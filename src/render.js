// render.js — how the building looks: sky, fog that is the sky, poured concrete, lantern light, bloom.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;
  let THREE;

  const SKY = `
    uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uAbyss; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uSunGlow;
    vec3 paSky(vec3 d){
      float h = d.y;
      vec3 c = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.5));
      c = mix(uAbyss, c, smoothstep(-0.62, 0.02, h));
      float s = max(dot(d, uSunDir), 0.0);
      c += uSunCol * (pow(s, 5.0) * 0.10 + pow(s, 40.0) * 0.32) * uSunGlow;
      return c;
    }`;
  const NOISE = `
    float paHash(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
    float paNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
      return mix(mix(paHash(i), paHash(i+vec2(1.0,0.0)), f.x), mix(paHash(i+vec2(0.0,1.0)), paHash(i+vec2(1.0,1.0)), f.x), f.y); }
    float paFbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a * paNoise(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }`;

  function installFog() {
    const C = THREE.ShaderChunk;
    C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogDir;\n#endif';
    C.fog_vertex = '#ifdef USE_FOG\n vFogDir = mvPosition.xyz * mat3(viewMatrix);\n#endif';
    C.fog_pars_fragment = '#ifdef USE_FOG\n varying vec3 vFogDir; uniform float uFogA; uniform float uFogB; uniform float uFogY;\n' + SKY + '\n#endif';
    C.fog_fragment = `#ifdef USE_FOG
      { float fogD = length(vFogDir); vec3 fogDir = vFogDir / max(fogD, 1e-4);
        float fx = clamp(uFogB * fogDir.y * fogD, -24.0, 60.0);
        float fk = abs(fx) < 1e-3 ? 1.0 : (1.0 - exp(-fx)) / fx;
        float fogT = uFogA * exp(-uFogB * (cameraPosition.y - uFogY)) * fogD * fk;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, paSky(fogDir), 1.0 - exp(-fogT)); }
    #endif`;
  }

  const ADD = () => ({ blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthWrite: false, transparent: true });

  const KIND = { concrete: 0, hold: 1, iron: 2, gate: 3, far: 4 };

  // one merged mesh of boxes; every vertex knows where it sits in its box so the shader can find edges
  class BoxMesh {
    constructor() { this.p = []; this.n = []; this.c = []; this.l = []; this.h = []; this.m = []; this.i = []; this.nv = 0; }
    box(x0, y0, z0, x1, y1, z1, col, kind, glow, noBottom) {
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, hz = (z1 - z0) / 2;
      const F = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
      for (let f = 0; f < 6; f++) {
        if (noBottom && f === 3) continue;
        const [nx, ny, nz] = F[f];
        // two tangents
        const ux = ny !== 0 ? 1 : 0, uy = 0, uz = nx !== 0 ? 1 : 0;
        const tx = nz !== 0 ? 1 : 0, ty = nz !== 0 || nx !== 0 ? 0 : 0, tz = ny !== 0 ? 1 : 0;
        const ax = nx !== 0 ? [0, 0, 1] : ny !== 0 ? [1, 0, 0] : [1, 0, 0];
        const bx = nx !== 0 ? [0, 1, 0] : ny !== 0 ? [0, 0, 1] : [0, 1, 0];
        const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        for (let k = 0; k < 4; k++) {
          const lx = nx * hx + ax[0] * q[k][0] * hx + bx[0] * q[k][1] * hx;
          const ly = ny * hy + ax[1] * q[k][0] * hy + bx[1] * q[k][1] * hy;
          const lz = nz * hz + ax[2] * q[k][0] * hz + bx[2] * q[k][1] * hz;
          this.p.push(cx + lx, cy + ly, cz + lz); this.n.push(nx, ny, nz); this.c.push(col[0], col[1], col[2]);
          this.l.push(lx, ly, lz); this.h.push(hx, hy, hz); this.m.push(glow || 0, kind);
        }
        // winding: (a x b) should equal n
        const cxn = ax[1] * bx[2] - ax[2] * bx[1], cyn = ax[2] * bx[0] - ax[0] * bx[2], czn = ax[0] * bx[1] - ax[1] * bx[0];
        const flip = cxn * nx + cyn * ny + czn * nz < 0;
        const b = this.nv;
        if (flip) this.i.push(b, b + 2, b + 1, b, b + 3, b + 2); else this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
        this.nv += 4;
      }
    }
    build(mat) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
      g.setAttribute('aLocal', new THREE.Float32BufferAttribute(this.l, 3));
      g.setAttribute('aHalf', new THREE.Float32BufferAttribute(this.h, 3));
      g.setAttribute('aMisc', new THREE.Float32BufferAttribute(this.m, 2));
      g.setIndex(this.nv > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, mat);
      mesh.frustumCulled = false;
      return mesh;
    }
  }

  const QUALITY = {
    low: { scale: 0.8, msaa: 0, shadow: 1024, rays: false, motes: 0.5 },
    medium: { scale: 1.0, msaa: 2, shadow: 2048, rays: true, motes: 0.8 },
    high: { scale: 1.5, msaa: 4, shadow: 2048, rays: true, motes: 1 },
    ultra: { scale: 2.0, msaa: 4, shadow: 4096, rays: true, motes: 1 },
  };

  class Renderer {
    constructor(canvas, opts) {
      THREE = root.THREE;
      opts = opts || {};
      installFog();
      const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }));
      r.setPixelRatio(1);
      r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
      r.toneMapping = THREE.NoToneMapping;
      r.setClearColor(0x000000, 0);
      r.autoClear = true;
      this.q = QUALITY[opts.quality] || QUALITY.high; this.qName = opts.quality || 'high';
      this.dyn = 1; // dynamic resolution factor
      const v3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), col = () => new THREE.Color(0, 0, 0);
      const U = (this.U = {
        uZenith: { value: col() }, uHorizon: { value: col() }, uAbyss: { value: col() }, uSunDir: { value: v3(0, 1, 0) }, uSunCol: { value: col() }, uSunGlow: { value: 1 },
        uFogA: { value: 0.01 }, uFogB: { value: 0.01 }, uFogY: { value: 0 }, uTime: { value: 0 },
        uWet: { value: 0 }, uIce: { value: 0 }, uWindows: { value: 0 }, uWinCol: { value: col() },
        uGlow: { value: 1 }, uGlowCol: { value: new THREE.Color(1.5, 0.62, 0.16) },
      });
      this.share = (mat, key, fn) => { mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U); if (fn) fn(sh); }; mat.customProgramCacheKey = () => key; return mat; };

      const scene = (this.scene = new THREE.Scene());
      scene.fog = new THREE.FogExp2(0x000000, 0.001);
      this.camera = new THREE.PerspectiveCamera(72, 1, 0.05, 2400);
      this.camera.rotation.order = 'YXZ';

      // ---- sky
      this.skyU = Object.assign({ uStars: { value: 0 }, uAurora: { value: 0 }, uClouds: { value: 0 }, uCloudY: { value: -100 }, uLampDir: { value: v3(0.1, 0.96, 0.26).normalize() }, uLampI: { value: 1 }, uSunDisc: { value: 1 }, uEnv: { value: 0 }, uCam: { value: v3() } }, U);
      this.skyMat = new THREE.ShaderMaterial({
        uniforms: this.skyU, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false,
        vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 vDir; uniform float uTime, uStars, uAurora, uClouds, uCloudY, uLampI, uSunDisc, uEnv; uniform vec3 uLampDir; uniform vec3 uCam;
          ${SKY} ${NOISE}
          float h31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
          void main(){
            vec3 d = normalize(vDir);
            vec3 c = paSky(d);
            float sd = dot(d, uSunDir);
            c += uSunCol * uSunDisc * (smoothstep(0.99955, 0.9998, sd) * 16.0 * (1.0 - 0.92 * uEnv) + pow(max(sd, 0.0), 700.0) * 1.3);
            if (uStars > 0.0 && d.y > -0.1 && uEnv < 0.5) {
              vec3 sp = d * 210.0; vec3 ip = floor(sp); vec3 fp = fract(sp) - 0.5; float hs = h31(ip);
              float star = step(0.9962, hs) * (1.0 - smoothstep(0.0, 0.36, length(fp)));
              float tw = 0.65 + 0.35 * sin(uTime * (1.0 + hs * 37.0) + hs * 100.0);
              c += mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.9, 0.75), fract(hs * 77.0)) * star * tw * uStars * 3.0 * smoothstep(-0.1, 0.3, d.y);
            }
            if (uAurora > 0.0 && d.y > 0.02) {
              vec2 ap = d.xz / (d.y + 0.28);
              float band = paFbm(vec2(ap.x * 1.1 + uTime * 0.012, ap.y * 0.33));
              float cur = smoothstep(0.46, 0.6, band) * (0.45 + 0.55 * paNoise(vec2(ap.x * 13.0 + band * 4.0, uTime * 0.2)));
              c += mix(vec3(0.12, 0.85, 0.6), vec3(0.45, 0.3, 1.0), smoothstep(0.1, 0.8, d.y)) * cur * uAurora * 0.34 * smoothstep(0.02, 0.3, d.y);
            }
            if (uClouds > 0.0 && d.y < -0.01) {
              float t = (uCam.y - uCloudY) / max(-d.y, 0.004);
              vec2 cp = uCam.xz + d.xz * t;
              float n = paFbm(cp * 0.0032 + uTime * 0.004);
              float lit = 0.55 + 0.45 * paFbm(cp * 0.011 - uTime * 0.006);
              vec3 cc = mix(uAbyss * 0.7, uHorizon * 1.05 + uSunCol * 0.14, smoothstep(0.3, 0.72, n) * lit);
              c = mix(c, cc, uClouds * exp(-t * 0.0011) * (1.0 - smoothstep(-0.12, -0.01, d.y)));
            }
            { float ld = dot(d, uLampDir);
              if (ld > 0.9) {
                vec3 e1 = normalize(cross(uLampDir, vec3(1.0, 0.0, 0.0))), e2 = cross(uLampDir, e1);
                vec3 lq = d - uLampDir * ld; float a = abs(dot(lq, e1)), b = abs(dot(lq, e2));
                float tw = 0.85 + 0.15 * sin(uTime * 2.3);
                float glint = pow(ld, 5000.0) * 9.0 + pow(ld, 400.0) * 0.22 + (exp(-a * 1400.0) * exp(-b * 46.0) + exp(-b * 1400.0) * exp(-a * 46.0)) * 1.6 * tw;
                c += vec3(1.0, 0.88, 0.68) * glint * uLampI * (1.0 - uEnv);
              } }
            gl_FragColor = vec4(c, 0.0);
          }`,
      });
      const domeGeo = new THREE.SphereGeometry(1000, 40, 20);
      this.dome = new THREE.Mesh(domeGeo, this.skyMat); this.dome.frustumCulled = false; this.dome.renderOrder = -1000;
      scene.add(this.dome);
      this.envScene = new THREE.Scene();
      this.envScene.add(new THREE.Mesh(domeGeo, this.skyMat));
      this.pmrem = new THREE.PMREMGenerator(r);
      this.envRT = null;

      // ---- lights
      this.sun = new THREE.DirectionalLight(0xffffff, 1);
      this.sun.castShadow = true;
      const sh = this.sun.shadow; sh.mapSize.set(this.q.shadow, this.q.shadow);
      const R = 44; sh.camera.left = -R; sh.camera.right = R; sh.camera.top = R; sh.camera.bottom = -R; sh.camera.near = 1; sh.camera.far = 460; sh.bias = -0.00035; sh.normalBias = 0.045;
      this.shadowR = R;
      scene.add(this.sun); scene.add(this.sun.target);
      this.hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1); scene.add(this.hemi);
      this.flame = new THREE.PointLight(0xffb070, 0, 15, 0.9); scene.add(this.flame);
      this.lanternLights = [];
      for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffb056, 0, 24, 1.6); scene.add(l); this.lanternLights.push(l); }
      this.lampLight = new THREE.PointLight(0xfff0d0, 0, 90, 1.3); scene.add(this.lampLight);

      // ---- world material
      this.worldMat = this.share(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.55 }), 'pa-world', (s) => {
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec3 aLocal; attribute vec3 aHalf; attribute vec2 aMisc; varying vec3 vLocal; varying vec3 vHalf; varying vec2 vMisc; varying vec3 vWP; varying vec3 vWN;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = aLocal; vHalf = aHalf; vMisc = aMisc; vWP = position; vWN = normal;');
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', `#include <common>
            varying vec3 vLocal; varying vec3 vHalf; varying vec2 vMisc; varying vec3 vWP; varying vec3 vWN;
            uniform float uWet, uIce, uWindows, uTime; uniform vec3 uWinCol;
            ${NOISE}
            float paRough = 0.9; vec3 paEmit = vec3(0.0);`)
          .replace('#include <color_fragment>', `#include <color_fragment>
            { vec3 an = abs(vWN);
              vec2 uv = an.y > 0.5 ? vWP.xz : (an.x > 0.5 ? vWP.zy : vWP.xy);
              float kind = vMisc.y;
              vec3 dd = vHalf - abs(vLocal);
              float mn = min(dd.x, min(dd.y, dd.z)), mx = max(dd.x, max(dd.y, dd.z));
              float edge = dd.x + dd.y + dd.z - mn - mx;
              float vert = 1.0 - an.y, top = step(0.5, vWN.y);
              float su = an.x > 0.5 ? vWP.z : vWP.x;
              if (kind < 0.5) {
                float n1 = paNoise(uv * 0.31 + 7.0), n2 = paNoise(uv * 1.9), n3 = paNoise(uv * 8.0), n4 = paNoise(uv * 37.0);
                float tone = 0.78 + 0.22 * n1 + 0.13 * n2 + 0.09 * n3 + 0.06 * n4;
                float by = vWP.y / 0.62;
                float line = smoothstep(0.468, 0.497, abs(fract(by) - 0.5)) * vert;
                tone *= 1.0 - 0.24 * line; tone *= 1.0 + 0.07 * (paHash(vec2(floor(by + 0.5), 3.0)) - 0.5) * vert;
                vec2 tc = vec2(su / 1.24, by + 0.5); vec2 tf = fract(tc) - 0.5;
                tone *= 1.0 - 0.3 * (1.0 - smoothstep(0.012, 0.03, length(tf * vec2(1.24, 0.62)))) * vert;
                float st = paNoise(vec2(su * 2.7, vWP.y * 0.09 + 3.0)) * paNoise(vec2(su * 9.0, vWP.y * 0.3));
                float below = vHalf.y - vLocal.y;
                tone *= 1.0 - 0.5 * smoothstep(0.2, 0.5, st) * vert * exp(-below * 0.06);
                tone *= 1.0 + 0.1 * top;
                float rim = 1.0 - smoothstep(0.0, 0.022 + 0.03 * n3, edge);
                diffuseColor.rgb *= tone;
                diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.55 + 0.015, rim * 0.6);
                diffuseColor.rgb *= 0.8 + 0.2 * smoothstep(0.0, 0.4, edge);
                float puddle = smoothstep(0.5, 0.66, n1 * 0.7 + n2 * 0.3) * top;
                paRough = mix(0.93, 0.1, puddle * uWet);
                paRough = mix(paRough, 0.2 + 0.25 * n2, uIce * (0.35 + 0.65 * top));
                diffuseColor.rgb *= 1.0 - 0.4 * puddle * uWet;
              } else if (kind < 1.5) {
                diffuseColor.rgb *= 0.88 + 0.16 * paNoise(uv * 14.0);
                paRough = 0.45;
                paEmit = diffuseColor.rgb * vMisc.x;
              } else if (kind < 2.5) {
                diffuseColor.rgb *= 0.8 + 0.3 * paNoise(uv * 22.0); paRough = 0.5;
                paEmit = diffuseColor.rgb * vMisc.x;
              } else if (kind < 3.5) {
                float rim = 1.0 - smoothstep(0.0, 0.03, edge);
                diffuseColor.rgb *= 0.65 + 0.35 * paNoise(uv * 5.0); paRough = 0.3;
                paEmit = vec3(1.0, 0.62, 0.26) * rim * vMisc.x;
              } else {
                float n1 = paNoise(uv * 0.08 + 3.0), n2 = paNoise(uv * 0.7);
                float tone = 0.78 + 0.26 * n1 + 0.12 * n2;
                float by = vWP.y / 3.6;
                tone *= 1.0 - 0.2 * smoothstep(0.47, 0.5, abs(fract(by) - 0.5)) * vert;
                float st = paNoise(vec2(su * 0.6, vWP.y * 0.02 + 3.0));
                tone *= 1.0 - 0.3 * smoothstep(0.45, 0.8, st) * vert;
                vec2 wc = vec2(su / 2.6, by); vec2 wi = floor(wc), wf = fract(wc);
                float hsh = paHash(wi + 17.0);
                float slot = step(0.4, wf.x) * step(wf.x, 0.6) * step(0.28, wf.y) * step(wf.y, 0.78) * vert * step(1.4, edge);
                float zone = smoothstep(0.42, 0.7, paNoise(wi * 0.13 + 5.0));
                tone *= 1.0 - 0.55 * slot * step(hsh, 0.55) * zone;
                float lit = slot * step(0.962, hsh) * zone;
                paEmit = uWinCol * lit * uWindows * (0.75 + 0.25 * sin(uTime * (0.4 + hsh * 2.0) + hsh * 40.0));
                diffuseColor.rgb *= tone;
                paRough = 0.95;
              }
            }`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = paRough;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += paEmit;');
      });

      // ---- the climber: a skeleton under the eye, hands that say where they want to be, and the figure drawn on both
      this.hands = new PA.Hands(scene, U);
      this.body = new PA.Body();
      this.figure = new PA.Figure(scene, this.hands);

      // ---- motes
      {
        const N = 1800, g = new THREE.BufferGeometry(), p = new Float32Array(N * 3), rn = new Float32Array(N * 4);
        const rng = new PA.RNG(1234);
        for (let i = 0; i < N * 3; i++) p[i] = rng.next();
        for (let i = 0; i < N * 4; i++) rn[i] = rng.next();
        g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aRnd', new THREE.BufferAttribute(rn, 4));
        this.moteU = { uDrift: { value: v3() }, uTime: U.uTime, uBox: { value: 26 }, uSize: { value: 0.02 }, uScale: { value: 500 }, uSway: { value: 0.3 }, uTwinkle: { value: 0 }, uCol: { value: col() }, uSquash: { value: 1 } };
        this.motes = new THREE.Points(g, new THREE.ShaderMaterial(Object.assign({
          uniforms: this.moteU, fog: false,
          vertexShader: `attribute vec4 aRnd; uniform vec3 uDrift; uniform float uTime, uBox, uSize, uScale, uSway, uTwinkle; varying float vA; varying float vRot;
            void main(){
              vec3 p = position * uBox + uDrift * uTime * (0.6 + 0.8 * aRnd.x);
              p.x += sin(uTime * (0.3 + aRnd.y) + aRnd.z * 6.28) * uSway;
              p.z += cos(uTime * (0.25 + aRnd.z) + aRnd.w * 6.28) * uSway;
              p.y += sin(uTime * (0.2 + aRnd.w * 0.5) + aRnd.x * 6.28) * uSway * 0.5;
              p = mod(p - cameraPosition + uBox * 0.5, uBox) - uBox * 0.5;
              float dist = length(p);
              vec4 mv = viewMatrix * vec4(p + cameraPosition, 1.0);
              gl_Position = projectionMatrix * mv;
              float d = max(-mv.z, 0.01);
              float sz = uSize * (0.5 + aRnd.x) * uScale / d;
              gl_PointSize = clamp(sz, 1.0, 48.0);
              float tw = 1.0 - uTwinkle * (0.5 + 0.5 * sin(uTime * (2.0 + aRnd.y * 5.0) + aRnd.z * 40.0));
              vA = smoothstep(0.25, 1.0, d) * (1.0 - smoothstep(uBox * 0.36, uBox * 0.5, dist)) * tw * min(1.0, sz);
              vRot = aRnd.w * 6.28 + uTime * (aRnd.y - 0.5) * 3.0;
            }`,
          fragmentShader: `uniform vec3 uCol; uniform float uSquash; varying float vA; varying float vRot;
            void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float c = cos(vRot), s = sin(vRot); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y); p.y /= uSquash;
              float a = 1.0 - smoothstep(0.2, 1.0, length(p)); gl_FragColor = vec4(uCol * a * vA, 1.0); }`,
        }, ADD())));
        this.motes.frustumCulled = false; this.motes.renderOrder = 5;
        scene.add(this.motes);
      }

      // ---- where each hand would land
      this.marks = [];
      for (let i = 0; i < 2; i++) {
        const u = { uCol: { value: new THREE.Color(1, 1, 1) }, uA: { value: 0 } };
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial(Object.assign({
          uniforms: u, depthTest: false, fog: false,
          vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: `varying vec2 vUv; uniform vec3 uCol; uniform float uA;
            void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p);
              float ring = 1.0 - smoothstep(0.0, 0.07, abs(r - 0.7)); float core = 1.0 - smoothstep(0.05, 0.2, r);
              gl_FragColor = vec4(uCol * (ring * 0.55 + core) * uA, 1.0); }`,
        }, ADD())));
        m.renderOrder = 20; m.visible = false; m.frustumCulled = false; m.userData.u = u; m.userData.a = 0;
        scene.add(m); this.marks.push(m);
      }

      this.level = null;
      this.buildPost();
      this.time = 0;
      this.W = 2; this.H = 2;
      this._v = v3(); this._v2 = v3(); this._v3 = v3(); this._c = {};
      this.exposure = 1; this.grade = new THREE.Vector3(1, 1, 1);
    }

    // ------------------------------------------------------------------ post chain
    buildPost() {
      const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
      const mk = (uniforms, fs) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, fog: false });
      this.pcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.pscene = new THREE.Scene();
      this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.quad.frustumCulled = false; this.pscene.add(this.quad);
      this.mDown = mk({ tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThresh: { value: 0 } }, `
        uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThresh; varying vec2 vUv;
        vec3 S(float x, float y){ return min(texture2D(tSrc, vUv + vec2(x, y) * uTexel).rgb, vec3(48.0)); }
        void main(){
          vec3 a=S(-2.,2.), b=S(0.,2.), c=S(2.,2.), d=S(-2.,0.), e=S(0.,0.), f=S(2.,0.), g=S(-2.,-2.), h=S(0.,-2.), i=S(2.,-2.), j=S(-1.,1.), k=S(1.,1.), l=S(-1.,-1.), m=S(1.,-1.);
          vec3 col = e*0.125 + (a+c+g+i)*0.03125 + (b+d+f+h)*0.0625 + (j+k+l+m)*0.125;
          if (uThresh > 0.0) { float br = max(col.r, max(col.g, col.b)); float knee = uThresh * 0.6; float rq = clamp(br - uThresh + knee, 0.0, 2.0 * knee); rq = rq * rq / (4.0 * knee + 1e-4);
            col *= max(rq, br - uThresh) / max(br, 1e-4); }
          gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
        }`);
      this.mUp = mk({ tSrc: { value: null }, tAdd: { value: null }, uTexel: { value: new THREE.Vector2() } }, `
        uniform sampler2D tSrc; uniform sampler2D tAdd; uniform vec2 uTexel; varying vec2 vUv;
        vec3 S(float x, float y){ return texture2D(tSrc, vUv + vec2(x, y) * uTexel).rgb; }
        void main(){
          vec3 s = S(-1.,-1.) + S(1.,-1.) + S(-1.,1.) + S(1.,1.) + 2.0 * (S(0.,-1.) + S(-1.,0.) + S(1.,0.) + S(0.,1.)) + 4.0 * S(0.,0.);
          gl_FragColor = vec4(texture2D(tAdd, vUv).rgb + s / 16.0, 1.0);
        }`);
      this.mRays = mk({ tScene: { value: null }, uSun: { value: new THREE.Vector2() }, uAmt: { value: 0 }, uAspect: { value: 1 } }, `
        uniform sampler2D tScene; uniform vec2 uSun; uniform float uAmt, uAspect; varying vec2 vUv;
        void main(){
          vec2 dv = uSun - vUv; const int N = 26; vec2 stp = dv / float(N) * 0.92;
          float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          vec2 p = vUv + stp * jit; vec3 acc = vec3(0.0); float w = 1.0;
          for (int i = 0; i < N; i++) {
            vec4 s = texture2D(tScene, clamp(p, 0.002, 0.998));
            float near = 1.0 - smoothstep(0.0, 0.8, length((p - uSun) * vec2(uAspect, 1.0)));
            acc += min(s.rgb, vec3(6.0)) * (1.0 - clamp(s.a, 0.0, 1.0)) * near * near * w; w *= 0.962; p += stp;
          }
          gl_FragColor = vec4(acc / float(N) * uAmt, 1.0);
        }`);
      this.mFinal = mk({
        tScene: { value: null }, tBloom: { value: null }, tRays: { value: null }, uBloom: { value: 0.1 }, uRays: { value: 0 }, uExposure: { value: 1 }, uGrade: { value: new THREE.Vector3(1, 1, 1) },
        uTime: { value: 0 }, uVig: { value: 0.42 }, uGrain: { value: 0.03 }, uDistress: { value: 0 }, uPulse: { value: 0 }, uFade: { value: 0 }, uFadeCol: { value: new THREE.Color(0, 0, 0) }, uAb: { value: 0 }, uCrack: { value: 0 },
      }, `
        uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tRays;
        uniform float uBloom, uRays, uExposure, uTime, uVig, uGrain, uDistress, uPulse, uFade, uAb, uCrack; uniform vec3 uGrade; uniform vec3 uFadeCol; varying vec2 vUv;
        vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
        float h21(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
        vec2 h22(vec2 p){ return vec2(h21(p), h21(p + 19.19)); }
        void main(){
          vec2 uv = vUv; vec2 cc = uv - 0.5; float r2 = dot(cc, cc);
          float crack = 0.0;
          if (uCrack > 0.0) { // the glaze breaks
            vec2 q = cc * vec2(1.6, 1.0) * 5.0; vec2 ip = floor(q), fp = fract(q); float f1 = 9.0, f2 = 9.0; vec2 id = vec2(0.0);
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); vec2 o = h22(ip + g); vec2 dl = g + o - fp; float dd = dot(dl, dl); if (dd < f1) { f2 = f1; f1 = dd; id = ip + g; } else if (dd < f2) { f2 = dd; } }
            float e = sqrt(f2) - sqrt(f1);
            crack = (1.0 - smoothstep(0.0, 0.03, e)) * uCrack;
            uv += (h22(id) - 0.5) * 0.03 * uCrack;
          }
          vec3 c;
          if (uAb > 0.0005) { vec2 o = cc * (r2 + 0.05) * uAb; c = vec3(texture2D(tScene, uv + o).r, texture2D(tScene, uv).g, texture2D(tScene, uv - o).b); }
          else c = texture2D(tScene, uv).rgb;
          c += texture2D(tBloom, uv).rgb * uBloom;
          c += texture2D(tRays, uv).rgb * uRays;
          c *= uExposure * uGrade;
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(c, vec3(l), uDistress * 0.7);
          c = aces(c);
          float vig = smoothstep(0.1, 0.62, r2 * (1.0 + uDistress * 1.5 + uPulse * 1.2));
          c *= 1.0 - vig * (uVig + uDistress * 0.4 + uPulse * 0.25);
          c += crack * 0.8;
          c = mix(c, uFadeCol, uFade);
          c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
          c += (h21(gl_FragCoord.xy + fract(uTime * 7.13) * 91.0) - 0.5) * uGrain;
          gl_FragColor = vec4(c, 1.0);
        }`);
      this.rt = null; this.bd = []; this.bu = []; this.rtRays = null;
    }

    allocTargets() {
      const W = this.W, H = this.H, q = this.q;
      const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false };
      const dispose = (t) => t && t.dispose();
      dispose(this.rt); this.bd.forEach(dispose); this.bu.forEach(dispose); dispose(this.rtRays);
      this.rt = new THREE.WebGLRenderTarget(W, H, Object.assign({}, opt, { depthBuffer: true, samples: q.msaa }));
      this.bd = []; this.bu = [];
      let w = W, h = H;
      for (let i = 0; i < 6; i++) {
        w = Math.max(2, w >> 1); h = Math.max(2, h >> 1);
        this.bd.push(new THREE.WebGLRenderTarget(w, h, opt));
        if (i < 5) this.bu.push(new THREE.WebGLRenderTarget(w, h, opt));
      }
      this.rtRays = new THREE.WebGLRenderTarget(Math.max(2, W >> 2), Math.max(2, H >> 2), opt);
    }

    setQuality(name) {
      if (!QUALITY[name]) return;
      this.q = QUALITY[name]; this.qName = name;
      const sh = this.sun.shadow;
      if (sh.mapSize.x !== this.q.shadow) { sh.mapSize.set(this.q.shadow, this.q.shadow); if (sh.map) { sh.map.dispose(); sh.map = null; } }
      this.motes.geometry.setDrawRange(0, Math.floor(1800 * this.q.motes));
      this.resize(this.cssW || 2, this.cssH || 2, this.dpr || 1, true);
    }

    resize(cssW, cssH, dpr, force) {
      this.cssW = cssW; this.cssH = cssH; this.dpr = dpr;
      const s = Math.min(dpr, this.q.scale) * this.dyn;
      const W = Math.max(2, Math.round(cssW * s)), H = Math.max(2, Math.round(cssH * s));
      if (!force && W === this.W && H === this.H) return;
      this.W = W; this.H = H;
      this.r.setSize(W, H, false);
      this.camera.aspect = cssW / cssH; this.camera.updateProjectionMatrix();
      this.allocTargets();
    }

    // ------------------------------------------------------------------ level
    setLevel(level, info) {
      const U = this.U, P = level.place, L = P.look, scene = this.scene;
      const C = (a, k) => new THREE.Color().setRGB(a[0], a[1], a[2], THREE.SRGBColorSpace).multiplyScalar(k === undefined ? 1 : k);
      if (this.level) {
        scene.remove(this.level.group);
        this.level.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material !== this.worldMat) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
      }
      const group = new THREE.Group(); scene.add(group);
      const lv = (this.level = { group, level, lanterns: [], gates: [], veils: [] });

      U.uZenith.value.copy(C(L.zenith)); U.uHorizon.value.copy(C(L.horizon)); U.uAbyss.value.copy(C(L.abyss));
      U.uSunDir.value.set(L.sunDir[0], L.sunDir[1], L.sunDir[2]).normalize();
      U.uSunCol.value.copy(C(L.sun)); U.uSunGlow.value = 0.5 + 0.25 * L.sunI;
      U.uFogA.value = L.fog; U.uFogB.value = L.fogFall;
      U.uWet.value = L.wet || 0; U.uIce.value = L.ice ? 1 : 0;
      const lum = (a) => 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
      const dark = 1 - smoothstep(0.12, 0.45, lum(L.horizon));
      U.uWindows.value = 0.5 + 9.0 * dark; U.uWinCol.value.copy(C(L.underglow ? [1, 0.5, 0.2] : [1, 0.78, 0.48]));
      this.skyU.uStars.value = L.stars || 0; this.skyU.uAurora.value = L.aurora || 0; this.skyU.uClouds.value = L.clouds ? 1 : 0;
      this.skyU.uCloudY.value = level.bounds.y0 - 70;
      this.skyU.uLampI.value = P.final ? 0 : 0.35 + 0.22 * P.tier;
      this.skyU.uSunDisc.value = clamp(L.sunI / 2.4, 0.3, 1.4);
      this.sun.color.copy(C(L.sun)); this.sun.intensity = L.sunI;
      this.hemi.color.copy(C(L.amb)); this.hemi.groundColor.copy(C(L.ground, L.underglow || 0.55)); this.hemi.intensity = L.ambI;
      this.exposure = L.exposure; this.grade.set(L.grade[0], L.grade[1], L.grade[2]);
      this.dark = dark;

      // ---- geometry
      const near = new BoxMesh(), far = new BoxMesh();
      const DEEPISH = -300;
      const tintC = (a, t, amt) => { const c = C(a); const k = 1 + t * amt; return [c.r * k, c.g * k, c.b * k]; };
      const holdGlow = 0.05 + 0.2 * dark;
      for (const b of level.world.boxes) {
        const t = b.tint || 0, nb = b.y0 < DEEPISH;
        switch (b.kind) {
          case 'far': far.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, tintC(L.far, t, 0.1), KIND.far, 0, nb); break;
          case 'hold': {
            const hidden = b.road === 'hidden';
            near.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, hidden ? tintC(L.wall, 0.4, 0.3) : tintC(L.hold, t, 0.03), KIND.hold, hidden ? 0 : holdGlow, false); break; }
          case 'bar': near.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, tintC(L.hold, t, 0.03), KIND.hold, holdGlow, false); break;
          case 'beam': near.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, tintC(L.trim, t, 0.1), KIND.iron, 0, false); break;
          case 'post': near.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, tintC(L.trim, 0, 0), KIND.iron, 0, false); break;
          case 'gate': near.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, [0.035, 0.034, 0.04], KIND.gate, 0.45, false); break;
          case 'trim': near.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, tintC(L.trim, t, 0.08), KIND.concrete, 0, false); break;
          case 'plat': near.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, tintC(L.plat, t, 0.06), KIND.concrete, 0, false); break;
          default: near.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, tintC(L.wall, t, 0.08), KIND.concrete, 0, nb);
        }
      }
      const iron = tintC(L.trim, 0, 0).map((v) => v * 0.6);
      for (const rd of level.rods) near.box(rd.x - 0.02, rd.y0, rd.z - 0.02, rd.x + 0.02, rd.y1, rd.z + 0.02, iron, KIND.iron, 0, false);
      // lantern bodies
      for (const ln of level.lanterns) {
        const ec = PA.EXIT[ln.road] || PA.EXIT.low, c = C(ec.color);
        if (ln.road === 'hidden') continue;
        near.box(ln.x - 0.07, ln.y - 0.1, ln.z - 0.07, ln.x + 0.07, ln.y + 0.1, ln.z + 0.07, [c.r, c.g, c.b], KIND.iron, 7, false);
        near.box(ln.x - 0.1, ln.y + 0.1, ln.z - 0.1, ln.x + 0.1, ln.y + 0.13, ln.z + 0.1, iron, KIND.iron, 0, false);
        near.box(ln.x - 0.1, ln.y - 0.13, ln.z - 0.1, ln.x + 0.1, ln.y - 0.1, ln.z + 0.1, iron, KIND.iron, 0, false);
        lv.lanterns.push({ x: ln.x, y: ln.y, z: ln.z, c, d: 0 });
      }
      const nm = near.build(this.worldMat); nm.castShadow = true; nm.receiveShadow = true; group.add(nm);
      const fm = far.build(this.worldMat); fm.castShadow = false; fm.receiveShadow = false; group.add(fm);

      // cables
      if (level.cables.length) {
        const pts = [];
        for (const c of level.cables) {
          const N = 14; let px = c.ax, py = c.ay, pz = c.az;
          for (let i = 1; i <= N; i++) { const u = i / N; const x = lerp(c.ax, c.bx, u), z = lerp(c.az, c.bz, u), y = lerp(c.ay, c.by, u) - c.sag * 4 * u * (1 - u); pts.push(px, py, pz, x, y, z); px = x; py = y; pz = z; }
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        const lm = this.share(new THREE.LineBasicMaterial({ color: C(L.trim, 0.5) }), 'pa-line');
        const ls = new THREE.LineSegments(g, lm); ls.frustumCulled = false; group.add(ls);
      }

      // halos: lanterns, gate lamps, the lamp at the top
      {
        const p = [], c = [], s = [];
        for (const ln of lv.lanterns) { p.push(ln.x, ln.y, ln.z); c.push(ln.c.r * 1.2, ln.c.g * 1.2, ln.c.b * 1.2); s.push(1.5); }
        if (level.lamp) { p.push(level.lamp.x, level.lamp.y, level.lamp.z); c.push(3.0, 2.4, 1.5); s.push(16); }
        if (p.length) {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aSize', new THREE.Float32BufferAttribute(s, 1));
          this.haloU = { uScale: { value: 500 }, uTime: U.uTime };
          const pm = new THREE.Points(g, new THREE.ShaderMaterial(Object.assign({
            uniforms: this.haloU, fog: false,
            vertexShader: `attribute vec3 aCol; attribute float aSize; uniform float uScale, uTime; varying vec3 vCol;
              void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float d = max(-mv.z, 0.05);
                float sz = aSize * uScale / d; gl_PointSize = clamp(sz, 2.0, 420.0);
                float fl = 0.88 + 0.12 * sin(uTime * 7.0 + position.x * 3.1 + position.z * 1.7) * sin(uTime * 3.3 + position.y);
                vCol = aCol * fl * min(1.0, sz / 2.0) * (0.3 + 0.7 * exp(-d * 0.012)); }`,
            fragmentShader: `varying vec3 vCol; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r2 = dot(p, p);
              float a = max(exp(-r2 * 5.0) - 0.0067, 0.0) * 0.55 + max(exp(-r2 * 60.0) - 1e-5, 0.0) * 0.6; gl_FragColor = vec4(vCol * a, 1.0); }`,
          }, ADD())));
          pm.frustumCulled = false; pm.renderOrder = 6; group.add(pm);
        }
      }

      // gates: veil and beam
      for (const gt of level.gates) {
        const ec = PA.EXIT[gt.road] || PA.EXIT.low, c = C(ec.color);
        if (gt.lamp) {
          const orb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 7, 4.2), fog: false }));
          orb.position.set(level.lamp.x, level.lamp.y, level.lamp.z); group.add(orb); lv.orb = orb;
          continue;
        }
        const u = { uCol: { value: c }, uTime: U.uTime, uI: { value: gt.road === 'hidden' ? 0.5 : 1.25 }, uNear: { value: gt.road === 'hidden' ? 1 : 0 } };
        const veil = new THREE.Mesh(new THREE.PlaneGeometry(gt.hw * 2, gt.h), new THREE.ShaderMaterial(Object.assign({
          uniforms: u, side: THREE.DoubleSide, fog: false,
          vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: `varying vec2 vUv; varying vec3 vW; uniform vec3 uCol; uniform float uTime, uI, uNear;
            void main(){ float x = vUv.x, y = vUv.y;
              float cur = 0.5 + 0.5 * sin(x * 44.0 + sin(y * 5.0 + uTime * 0.7) * 2.2 + uTime * 0.45);
              float fall = fract(y * 1.3 + uTime * 0.1 + sin(x * 23.0) * 0.5);
              float a = (0.25 + 0.75 * cur * cur) * (0.5 + 0.5 * smoothstep(0.0, 0.6, fall));
              a *= smoothstep(0.0, 0.1, x) * (1.0 - smoothstep(0.9, 1.0, x)) * (0.45 + 0.55 * y);
              float d = distance(vW, cameraPosition);
              a *= mix(1.0, 1.0 - smoothstep(6.0, 22.0, d), uNear);
              gl_FragColor = vec4(uCol * a * uI, 1.0); }`,
        }, ADD())));
        veil.position.set(gt.x, gt.y + gt.h / 2, gt.z); veil.rotation.y = Math.atan2(gt.fx, gt.fz); veil.renderOrder = 4; group.add(veil);
        if (gt.road !== 'hidden') {
          const Hh = 190;
          const bu = { uCol: { value: c }, uTime: U.uTime, uY0: { value: gt.y + gt.h }, uH: { value: Hh } };
          const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.0, Hh, 12, 1, true), new THREE.ShaderMaterial(Object.assign({
            uniforms: bu, side: THREE.DoubleSide, fog: false,
            vertexShader: 'varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
            fragmentShader: `varying vec3 vN; varying vec3 vW; uniform vec3 uCol; uniform float uTime, uY0, uH;
              void main(){ vec3 v = normalize(cameraPosition - vW); float f = abs(dot(normalize(vN), v)); float core = f * f * f;
                float hg = clamp((vW.y - uY0) / uH, 0.0, 1.0); float d = distance(cameraPosition, vW);
                float a = core * (1.0 - hg) * (1.0 - hg) * (0.2 + 0.8 * exp(-d * 0.005)) * (0.85 + 0.15 * sin(uTime * 1.3 + vW.y * 0.21));
                gl_FragColor = vec4(uCol * a * 0.55, 1.0); }`,
          }, ADD())));
          beam.position.set(gt.x, gt.y + gt.h + Hh / 2 + 0.6, gt.z); beam.renderOrder = 3; beam.frustumCulled = false; group.add(beam);
        }
        lv.gates.push({ gate: gt, veil });
      }

      // water
      if (level.waterY !== undefined) {
        const wm = this.share(new THREE.MeshStandardMaterial({ color: C(L.abyss, 0.6), roughness: 0.06, metalness: 0.0, envMapIntensity: 1.6 }), 'pa-water', (s) => {
          s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
              { vec3 wp = cameraPosition + vFogDir; float t = uTime;
                vec2 g = vec2(sin(wp.x * 0.9 + t * 0.7) + 0.6 * sin(wp.z * 1.7 - t * 0.5) + 0.4 * sin((wp.x + wp.z) * 3.1 + t * 1.1), cos(wp.z * 0.8 + t * 0.6) + 0.6 * cos(wp.x * 1.9 + t * 0.4) + 0.4 * cos((wp.x - wp.z) * 2.7 - t * 0.9));
                normal = normalize(normal + (viewMatrix * vec4(g.x, 0.0, g.y, 0.0)).xyz * 0.035); }`);
        });
        const w = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), wm); w.rotation.x = -Math.PI / 2; w.position.y = level.waterY; w.receiveShadow = true; group.add(w);
        lv.water = w;
      }

      // birds
      if (L.birds) group.add(this.makeBirds(level, C(L.trim, 0.5)));

      // motes
      const MU = this.moteU, mc = C(L.moteCol);
      const kinds = {
        dust: { size: 0.02, drift: [0.06, -0.03, 0.03], sway: 0.3, tw: 0.3, k: 0.55 + 0.9 * dark, squash: 1, box: 22 },
        petal: { size: 0.05, drift: [0.35, -0.55, 0.12], sway: 0.7, tw: 0, k: 0.6, squash: 0.45, box: 26 },
        ember: { size: 0.034, drift: [0.12, 1.2, 0.05], sway: 0.5, tw: 0.8, k: 4.5, squash: 1, box: 26 },
        spark: { size: 0.028, drift: [0.0, 0.06, 0.0], sway: 0.22, tw: 1.0, k: 3.2, squash: 1, box: 24 },
        snow: { size: 0.036, drift: [1.7, -1.3, 0.5], sway: 0.5, tw: 0, k: 0.75, squash: 1, box: 28 },
      };
      const mk = kinds[L.motes] || kinds.dust;
      MU.uSize.value = mk.size; MU.uDrift.value.set(mk.drift[0], mk.drift[1], mk.drift[2]); MU.uSway.value = mk.sway; MU.uTwinkle.value = mk.tw; MU.uSquash.value = mk.squash; MU.uBox.value = mk.box;
      MU.uCol.value.copy(mc).multiplyScalar(mk.k);

      // the lamp at the top, when we are finally beside it
      if (level.lamp) { this.lampLight.position.set(level.lamp.x, level.lamp.y, level.lamp.z); this.lampLight.intensity = 260; } else this.lampLight.intensity = 0;

      // environment for reflections
      this.skyU.uEnv.value = 1; this.skyU.uCam.value.set(0, 0, 0);
      const old = this.envRT;
      this.envRT = this.pmrem.fromScene(this.envScene, 0, 1, 3000);
      scene.environment = this.envRT.texture;
      if (old) old.dispose();
      this.skyU.uEnv.value = 0;
      this.r.shadowMap.needsUpdate = true;
    }

    makeBirds(level, colr) {
      const N = 70, rng = new PA.RNG(level.seed ^ 0x5bd1), b = level.bounds;
      const pos = [], cen = [], par = [], vid = [];
      for (let i = 0; i < N; i++) {
        const f = Math.floor(i / 10);
        const fr = new PA.RNG(level.seed + f * 31);
        const cx = lerp(b.x0, b.x1, fr.next()), cz = lerp(b.z0, b.z1, fr.next()), cy = lerp(b.y0, b.y1, fr.next()) + fr.range(6, 30);
        const R = fr.range(14, 40) + rng.range(-3, 3), sp = (fr.range(0.12, 0.22) + rng.range(-0.01, 0.01)) * (f % 2 ? 1 : -1), ph = fr.range(0, 6.28) + rng.range(0, 0.9), sz = rng.range(0.28, 0.42);
        const tri = [[0, 0], [-1, 0.5], [0, 1], [0, 0], [0, 1], [1, 0.5]];
        for (const t of tri) { pos.push(0, 0, 0); cen.push(cx, cy + rng.range(-3, 3), cz); par.push(R, sp, ph, sz); vid.push(t[0], t[1]); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(cen, 3));
      g.setAttribute('aP', new THREE.Float32BufferAttribute(par, 4)); g.setAttribute('aV', new THREE.Float32BufferAttribute(vid, 2));
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), this.U, { uCol: { value: colr } }), fog: true, side: THREE.DoubleSide,
        vertexShader: `attribute vec3 aC; attribute vec4 aP; attribute vec2 aV; uniform float uTime;
          #include <fog_pars_vertex>
          void main(){ float a = uTime * aP.y + aP.z; float R = aP.x;
            vec3 c = aC + vec3(cos(a) * R, sin(a * 0.7 + aP.z) * R * 0.14, sin(a) * R);
            float sgn = sign(aP.y);
            vec3 fw = vec3(-sin(a), 0.0, cos(a)) * sgn, rt = vec3(cos(a), 0.0, sin(a));
            float flap = sin(uTime * (6.0 + fract(aP.z) * 3.0) + aP.z * 10.0);
            vec3 p = c + fw * (0.5 - aV.y) * aP.w * 0.9 + rt * aV.x * aP.w * 1.3 + vec3(0.0, abs(aV.x) * flap * aP.w * 0.7, 0.0);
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

    // ------------------------------------------------------------------ frame
    // s: { dt, time, player, eye, yaw, pitch, alpha, fwd, bodyVisible, headVisible, distress, pulse, fade, fadeCol[3], ab, crack, marks:[{x,y,z,cls}|null,…], flame, bloom }
    frame(s) {
      const r = this.r, U = this.U, cam = this.camera, lv = this.level, pl = s.player, dt = s.dt;
      this.time = s.time; U.uTime.value = s.time;
      U.uFogY.value = cam.position.y;
      this.dome.position.copy(cam.position);
      this.skyU.uCam.value.copy(cam.position);
      const pxScale = this.H / (2 * Math.tan((cam.fov * Math.PI) / 360));
      this.moteU.uScale.value = pxScale; if (this.haloU) this.haloU.uScale.value = pxScale;

      // sun follows the player, snapped to shadow texels
      {
        const L = U.uSunDir.value, rt = this._v.set(0, 1, 0).cross(L).normalize(), up = this._v2.copy(L).cross(rt).normalize();
        const texel = (this.shadowR * 2) / this.q.shadow, p = s.eye;
        const a = Math.round(p.dot(rt) / texel) * texel, b = Math.round(p.dot(up) / texel) * texel, c = p.dot(L);
        this.sun.target.position.set(0, 0, 0).addScaledVector(rt, a).addScaledVector(up, b).addScaledVector(L, c);
        this.sun.position.copy(this.sun.target.position).addScaledVector(L, 220);
        this.sun.target.updateMatrixWorld();
      }
      // flame: behind the head so it reads as your own light
      const fl = s.flame === undefined ? 1 : s.flame;
      this.flame.position.set(s.eye.x - s.fwd.x * 0.3, s.eye.y + 0.22, s.eye.z - s.fwd.z * 0.3);
      const flick = 0.9 + 0.1 * PA.noise1(s.time * 9) + (fl < 0.3 ? 0.25 * PA.noise1(s.time * 31) * (0.3 - fl) / 0.3 : 0);
      this.flame.intensity = (0.5 + 2.6 * this.dark) * (0.25 + 0.75 * fl) * flick;

      // nearest lanterns get real lights
      if (lv) {
        const ls = lv.lanterns;
        for (const l of ls) l.d = (l.x - s.eye.x) ** 2 + (l.y - s.eye.y) ** 2 + (l.z - s.eye.z) ** 2;
        const pick = [];
        for (const l of ls) {
          let i = pick.length;
          while (i > 0 && pick[i - 1].d > l.d) i--;
          if (i < 5) { pick.splice(i, 0, l); if (pick.length > 5) pick.pop(); }
        }
        const d5 = pick.length === 5 ? Math.sqrt(pick[4].d) : 1e9;
        for (let i = 0; i < 4; i++) {
          const L = this.lanternLights[i], l = pick[i];
          if (!l) { L.intensity = 0; continue; }
          const d = Math.sqrt(l.d);
          L.position.set(l.x, l.y, l.z); L.color.copy(l.c);
          L.intensity = (5 + 16 * this.dark) * (1 - smoothstep(0.6, 1.0, d / d5)) * (1 - smoothstep(20, 30, d));
        }
        if (lv.orb) { const k = 1 + 0.06 * Math.sin(s.time * 2.1); lv.orb.scale.setScalar(k); }
      }

      this.climber(s);

      // grip markers
      for (let i = 0; i < 2; i++) {
        const m = this.marks[i], t = s.marks && s.marks[i];
        const target = t ? 1 : 0; m.userData.a += (target - m.userData.a) * (1 - Math.exp(-18 * dt));
        if (t) { m.position.set(t.x, t.y, t.z); m.userData.cls = t.cls; }
        m.visible = m.userData.a > 0.01;
        if (m.visible) {
          const d = m.position.distanceTo(cam.position); m.scale.setScalar(d * 0.03); m.quaternion.copy(cam.quaternion);
          const c = m.userData.u.uCol.value, cls = m.userData.cls;
          if (cls === 2) c.setRGB(1.0, 0.92, 0.75); else if (cls === 1) c.setRGB(1.0, 0.66, 0.3); else c.setRGB(1.0, 0.3, 0.22);
          m.userData.u.uA.value = m.userData.a * 0.9;
        }
      }

      // ---- render
      r.setRenderTarget(this.rt);
      r.clear();
      r.render(this.scene, cam);

      // bloom
      const md = this.mDown, mu = this.mUp;
      let src = this.rt.texture, sw = this.W, sh = this.H;
      for (let i = 0; i < this.bd.length; i++) {
        md.uniforms.tSrc.value = src; md.uniforms.uTexel.value.set(1 / sw, 1 / sh); md.uniforms.uThresh.value = i === 0 ? 1.0 : 0;
        this.pass(md, this.bd[i]); src = this.bd[i].texture; sw = this.bd[i].width; sh = this.bd[i].height;
      }
      let low = this.bd[this.bd.length - 1];
      for (let i = this.bu.length - 1; i >= 0; i--) {
        mu.uniforms.tSrc.value = low.texture; mu.uniforms.uTexel.value.set(1 / low.width, 1 / low.height); mu.uniforms.tAdd.value = this.bd[i].texture;
        this.pass(mu, this.bu[i]); low = this.bu[i];
      }
      // god rays
      let rays = 0;
      if (this.q.rays) {
        const sd = this._v.copy(U.uSunDir.value), f = this._v2.set(0, 0, -1).applyQuaternion(cam.quaternion), facing = sd.dot(f);
        if (facing > 0.15) {
          const sp = this._v3.copy(cam.position).addScaledVector(sd, 1000).project(cam);
          this.mRays.uniforms.tScene.value = this.rt.texture; this.mRays.uniforms.uSun.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
          this.mRays.uniforms.uAspect.value = cam.aspect; this.mRays.uniforms.uAmt.value = 1;
          this.pass(this.mRays, this.rtRays);
          rays = smoothstep(0.15, 0.5, facing) * 0.55;
        }
      }
      const F = this.mFinal.uniforms;
      F.tScene.value = this.rt.texture; F.tBloom.value = this.bu[0].texture; F.tRays.value = this.rtRays.texture; F.uRays.value = rays;
      F.uBloom.value = (s.bloom === undefined ? 1 : s.bloom) * 0.085; F.uExposure.value = this.exposure; F.uGrade.value.copy(this.grade); F.uTime.value = s.time;
      F.uDistress.value = s.distress || 0; F.uPulse.value = s.pulse || 0; F.uFade.value = s.fade || 0; F.uAb.value = (s.ab || 0) + (s.distress || 0) * 0.02; F.uCrack.value = s.crack || 0;
      if (s.fadeCol) F.uFadeCol.value.setRGB(s.fadeCol[0], s.fadeCol[1], s.fadeCol[2]);
      this.pass(this.mFinal, null);
    }

    // the trunk goes under the eye, the hands go where they want, then the arms and legs settle between them
    climber(s) {
      const c = this._c, H = this.hands, B = this.body, pl = s.player;
      if (pl.mode === 'dead' && pl.deathCause !== 'abyss') { this.figure.shatter(s.dt, pl.pos.y, s.bodyVisible); return; }
      c.player = s.player; c.eye = s.eye; c.yaw = s.yaw; c.pitch = s.pitch; c.bodyYaw = s.player.bodyYaw; c.alpha = s.alpha; c.time = s.time; c.fwd = s.fwd; c.visible = s.bodyVisible; c.body = B;
      B.begin(s.dt, c); H.update(s.dt, c); B.finish(s.dt, c, H.wrists, H.pinned, H.vels);
      this.figure.update(B, s.bodyVisible, s.headVisible); H.place();
    }

    pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.pscene, this.pcam); }

    warm() { this.r.compile(this.scene, this.camera); }
  }

  PA.Renderer = Renderer;
  PA.QUALITY = QUALITY;
})(typeof globalThis !== 'undefined' ? globalThis : this);
