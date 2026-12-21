// render.js — how the mountain looks: a sky with ranges beyond ranges, mist that is the sky, the light of the hour
// drifting from one stretch to the next, and each stretch of rock built (a little each frame) as it is raised.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;
  let THREE;

  const SKY = `
    uniform float uGhost; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uAbyss; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uSunGlow;
    vec3 paSky(vec3 d){
      float h = d.y;
      if (uGhost > 0.5) {
        // The band of light just over the water is also the colour of the far fog.
        float lobe = max(dot(d, uSunDir), 0.);
        vec3 air = mix(uHorizon, uZenith, 1. - exp(-max(h, 0.) * 5.8));
        air = mix(uAbyss, air, smoothstep(-0.21, 0.015, h));
        return air + vec3(0.055, 0.021, 0.022) * pow(lobe, 7.) + vec3(0.065, 0.035, 0.043) * exp(-abs(h - 0.04) * 22.);
      }
      vec3 c = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.5));
      c = mix(uAbyss, c, smoothstep(-0.62, 0.02, h));
      float s = max(dot(d, uSunDir), 0.0);
      c += uSunCol * (pow(s, 5.0) * 0.10 + pow(s, 40.0) * 0.32) * uSunGlow;
      return c;
    }
    uniform float uCloudLo; uniform float uCloudHi; uniform float uCloudK; uniform vec3 uCloudCol;
    // how much of a ray from y0 going dy per metre for len metres lies in the haar (its top and bottom heaving a little)
    float paHaar(float y0, float dy, float len, vec2 at){
      if (uCloudK <= 0.0) return 0.0;
      float w = sin(at.x * 0.021 + 1.3) * sin(at.y * 0.017 - 0.4) + 0.5 * sin(at.x * 0.057 - at.y * 0.049);
      float lo = uCloudLo + 1.6 * w, hi = uCloudHi + 2.4 * w;
      if (abs(dy) < 1e-4) return (y0 > lo && y0 < hi) ? len : 0.0;
      float t0 = (lo - y0) / dy, t1 = (hi - y0) / dy;
      float a = clamp(min(t0, t1), 0.0, len), b = clamp(max(t0, t1), 0.0, len);
      // (thicker in its middle than at its edges)
      return (b - a) * (0.55 + 0.45 * smoothstep(0.0, 1.0, clamp(min(y0 + dy * (a + b) * 0.5 - lo, hi - y0 - dy * (a + b) * 0.5) / max(hi - lo, 1.0) * 3.0, 0.0, 1.0)));
    }`;

  function installFog() {
    const C = THREE.ShaderChunk;
    C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogDir;\n#endif';
    C.fog_vertex = '#ifdef USE_FOG\n vFogDir = mvPosition.xyz * mat3(viewMatrix);\n#endif';
    C.fog_pars_fragment = '#ifdef USE_FOG\n varying vec3 vFogDir; uniform float uFogA; uniform float uFogB; uniform float uFogY;\n' + SKY + '\n#endif';
    // Light is laid on as flat colour, the way an illustrator fills shapes. A side the sun misses is a medium shade of its
    // colour, and a side it reaches is lighter the more squarely it meets it. A top is always lighter than any side in
    // the same light, sunlit or shaded, so a top never reads as a wall. An underside is darker. The two flanks turned
    // across the sun differ a touch, so the sides of a block tell apart. Every face is measured against one light level,
    // not the light that happens to reach it, so the order holds wherever the climber is. Lamps add what they give on
    // top. The mist begins a little way off and takes what is far back into the sky.
    C.fog_fragment = `#ifdef USE_FOG
      { float fogD = length(vFogDir); vec3 fogDir = vFogDir / max(fogD, 1e-4);
        float fx = clamp(uFogB * fogDir.y * fogD, -24.0, 60.0);
        float fk = abs(fx) < 1e-3 ? 1.0 : (1.0 - exp(-fx)) / fx;
        float fogT = uFogA * 0.62 * exp(-uFogB * (cameraPosition.y - uFogY)) * max(fogD - 14.0, 0.0) * fk;
        #ifdef PA_LAND
        // (a landmark is seen through less of the mist than the land round it, from fifty metres off; not from inside the haar)
        float paRel = vLand > 0.5 && (cameraPosition.y < uCloudLo || cameraPosition.y > uCloudHi) ? mix(1.0, uLandFog, smoothstep(50.0, 90.0, fogD)) : 1.0;
        fogT *= paRel;
        #endif
        #if defined(STANDARD) && defined(OPAQUE) && NUM_DIR_LIGHTS > 0
        { vec3 al = max(diffuseColor.rgb, vec3(1e-4)), LWc = vec3(0.2126, 0.7152, 0.0722);
          vec3 Ld = directionalLights[0].direction, gn = normalize(nonPerturbedNormal);
          float sh = 1.0;
          #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          if (receiveShadow) sh = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
          #endif
          vec3 sunE = directionalLights[0].color * RECIPROCAL_PI, ambE = reflectedLight.indirectDiffuse / al;
          float gNL = dot(gn, Ld), bNL = max(dot(normal, Ld), 0.0);
          vec3 wn = (vec4(gn, 0.0) * viewMatrix).xyz, sd = normalize(uSunDir);
          float top = smoothstep(0.5, 0.85, wn.y), under = smoothstep(0.3, 0.8, -wn.y);
          // a top is in the sun whenever the sun is up at all and nothing shades it; a side only once the sun meets it
          float inSun = mix(smoothstep(0.02, 0.12, gNL), smoothstep(-0.02, 0.03, gNL), top) * sh, toward = smoothstep(0.15, 0.95, gNL);
          vec2 sideA = normalize(vec2(-sd.z, sd.x) + 1e-5);
          vec3 skyE = ambE;
          #if NUM_HEMI_LIGHTS > 0
          skyE = mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, 0.75) * RECIPROCAL_PI;
          #endif
          vec3 litE = sunE + skyE;
          float lv = dot(litE, LWc), la = max(dot(skyE, LWc), 1e-5);
          // shade is the thing's own colour at a middling depth, leaning a little to the sky's hue, never the sun's
          vec3 shadeE = lv * mix(vec3(1.0), skyE / la, 0.3);
          float litK = mix(mix(0.8, 1.0, toward), 1.2, top), shadeK = mix(0.5 + 0.05 * dot(wn, sd), 0.7, top);
          float bumpK = 0.6;
          float turn = (1.0 + 0.06 * dot(wn.xz, sideA) * (1.0 - top)) * (1.0 - 0.15 * under);
          #ifdef PA_STONE
          // (Reforged: deeper shade, and the relief of every stone catching the sun)
          shadeK *= 1.0 - 0.2 * uDetail; bumpK += 0.8 * uDetail;
          litE = mix(litE, sunE * vec3(1.1, 1.0, 0.86) + skyE, uDetail);
          // (rock in shade is a light middling tone and the underside of a lip darker, so a hold reads as a pale top
          // over a shadow against a quiet wall; and a side even in full sun stays well under a top, in sun or not)
          shadeK *= 1.0 + 0.2 * (1.0 - top) * (1.0 - under) + 0.45 * top; turn *= 1.0 - 0.22 * under;
          // (Reforged: the underside of a lip darker still, so a hold's pale top sits over a plain dark shadow)
          turn *= 1.0 - 0.3 * under * uDetail * (1.0 - step(0.5, uGhost));
          litK = mix(min(litK, mix(0.74, 0.84, toward)), litK, top);
          #endif
          vec3 E = mix(shadeE * shadeK, litE * litK, inSun) * turn;
          // what the bumps of the surface catch or lose of the sun, a little
          float bf = 1.0 + bumpK * (bNL - max(gNL, 0.0)) * inSun, rf = 1.0;
          #ifdef PA_STONE
          // (Reforged: the relief also takes the sky's light, more where it leans up to it and less where it leans away,
          // in shade as in sun; and it is laid on after a top is lifted, so a top keeps its relief and stays a clear step
          // over any side, whose relief lifts it only a little)
          // (and a touch from across the sun, so a face turned that way off the face it is on reads in shade too)
          vec3 bwn = (vec4(normal, 0.0) * viewMatrix).xyz;
          float bUp = bwn.y - wn.y, bSide = dot(bwn.xz - wn.xz, sideA);
          rf = mix(1.0, clamp(bf * (1.0 + 0.55 * bUp + 0.3 * bSide), mix(0.6, 0.88, top), mix(1.15, 1.35, top)), uDetail);
          bf = mix(bf, 1.0, uDetail);
          #endif
          E *= bf;
          vec3 fill = al * E;
          #ifdef PA_STONE
          // light strokes drawn into the detail: bright where the sun is on them, dimmer in shade
          fill = mix(fill, max(fill, al * litE * 1.32) + 0.02 * dot(litE, LWc), paHi * (0.3 + 0.7 * inSun));
          // A top of stone is always a clear step lighter than any side of the rock round it could be, lit or not and
          // whatever lies on it (earth, grass, moss): so whether one is looking at a top or a side is never in doubt.
          // (what is lifted much is muted a little as it is lifted, so dark earth comes up pale, not garish)
          // (Reforged: judged by how bright the top is before it is textured, so the whole top is lifted alike and keeps its texture)
          float sideY = paWallY * dot(litE, LWc) * 0.84 * 1.15, fy = max(paBaseY >= 0.0 ? paBaseY * dot(E, LWc) : dot(fill, LWc), 1e-5);
          // (Reforged: earth and grass, which stand off the rock by their colour as well, are lifted less, and keep their colour as they are)
          float lift = mix(1.0, max(1.0, paLiftK * sideY / fy), top * step(1e-4, paWallY));
          fill *= lift; fill = mix(vec3(dot(fill, LWc)), fill, mix(1.0 / (1.0 + 0.15 * (lift - 1.0)), 1.0, uDetail));
          fill *= rf;
          #endif
          vec3 sunDD = al * sunE * bNL * sh;
          gl_FragColor.rgb += fill - reflectedLight.indirectDiffuse - sunDD - 0.5 * (reflectedLight.directSpecular + reflectedLight.indirectSpecular); }
        #endif
        gl_FragColor.rgb = mix(gl_FragColor.rgb, paSky(fogDir), 1.0 - exp(-fogT));
        float haar = uCloudK * paHaar(cameraPosition.y, fogDir.y, max(fogD - 1.5, 0.0), cameraPosition.xz + vFogDir.xz * 0.5);
        #ifdef PA_LAND
        haar *= paRel;
        #endif
        // From below, cloud on a distant summit is in the shadow of the island.
        vec3 mist = uCloudCol;
        if (uGhost > .5) mist = mix(mist, vec3(.027,.065,.103), smoothstep(0.,45.,uCloudLo-cameraPosition.y));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mist, 1.0 - exp(-haar));
      }
    #endif`;
  }

  const ADD = () => ({ blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthWrite: false, transparent: true });

  const QUALITY = {
    low: { scale: 0.8, msaa: 0, shadow: 1024, rays: false, motes: 0.5, grass: 0.4 },
    medium: { scale: 1.0, msaa: 2, shadow: 2048, rays: true, motes: 0.8, grass: 0.7 },
    high: { scale: 1.5, msaa: 4, shadow: 2048, rays: true, motes: 1, grass: 1 },
    ultra: { scale: 2.0, msaa: 4, shadow: 4096, rays: true, motes: 1, grass: 1.3 },
  };

  // How the mountain is drawn. bevel: how far the edges of the voxel rock are blunted; jit: how far its corners are pushed off true; facet: how much each pushed face is lit as
  // the flat it is; inkK: the weight of the line; inkTint: how far the line is a deep shade of what it bounds rather than ink; sat;
  // detail: every block painted as a dense texture rather than a flat fill (and, outside
  // Ghostlight, the faces of rock where hands go painted quietly: rock.js paSurfRF); wash: how far the tones are lifted; split: how far
  // shadows lean cool and lights warm; curve: how firm the contrast is;
  // pixelScale: drawn as pixels under the moon (Ghostlight), this many times the Detail setting's own along each axis
  const STYLES = {
    ink: { name: 'Ink', bevel: 0, jit: 0, facet: 0, inkK: 1, sat: 0.75 },
    reforged: { name: 'Reforged', bevel: 0, jit: 0, facet: 0, inkK: 0.5, inkTint: 1, sat: 1.0, detail: 1, wash: 0.2, split: 1.8, curve: 0.2 },
    ghostlightFine: { name: 'Ghostlight · Fine Pixel', pixelScale: 1.25, bevel: 0.3, jit: 0.25, facet: 0.5, inkK: 0, sat: 1, wash: 0, detail: 1 },
  };
  const STYLE_ORDER = ['ink', 'reforged', 'ghostlightFine'];

  // what drifts in the air, by kind
  const MOTES = {
    dust: { size: 0.02, drift: [0.06, -0.03, 0.03], sway: 0.3, tw: 0.3, k: 0.55, squash: 1, box: 22, max: 12 },
    petal: { size: 0.05, drift: [0.35, -0.55, 0.12], sway: 0.7, tw: 0, k: 0.6, squash: 0.45, box: 26, max: 28 },
    ash: { size: 0.03, drift: [0.18, -0.32, 0.08], sway: 0.6, tw: 0, k: 0.32, squash: 0.7, box: 24, max: 16 },
    spark: { size: 0.028, drift: [0.0, 0.06, 0.0], sway: 0.22, tw: 1.0, k: 3.2, squash: 1, box: 24, max: 12 },
    snow: { size: 0.036, drift: [1.7, -1.3, 0.5], sway: 0.5, tw: 0, k: 0.75, squash: 1, box: 28, max: 18 },
    mist: { size: 1.6, drift: [0.3, 0.03, 0.12], sway: 1.4, tw: 0, k: 0.03, squash: 0.55, box: 30, max: 110, near: 5, clear: true },
  };

  // ---- how each kind of box is shaped (see Rock.Geo.rock)
  const F2 = [0.5, 1];
  const O = {
    far: { rs: 6, rt: 3, rb: 0.1, cell: 5, grow: 14, fr: F2, amp: 2.2, ampDeep: 7, deepLen: 80, topAmp: 0.6, freq: 0.05, yf: 0.5, oct: 2, flare: 0.12, flareAt: 4, noBottom: true },
    wall: { rs: 0.5, rt: 0.04, rb: 0.1, cell: 1.1, cellY: 0.7, grow: 2.5, amp: 0.12, ampDeep: 1.6, deepLen: 14, topAmp: 0.015, freq: 0.35, yf: 0.55, oct: 3, flare: 0.09, flareAt: 9 },
    wild: { rs: 0.9, rt: 0.12, rb: 0.1, cell: 1.2, cellY: 0.85, grow: 2.5, amp: 0.25, ampDeep: 2.4, deepLen: 14, topAmp: 0.03, freq: 0.32, yf: 0.55, oct: 3, flare: 0.11, flareAt: 7 },
    plat: { rs: 0.15, rt: 0.04, rb: 0.03, cell: 0.9, grow: 3, fr: F2, amp: 0.05, ampDeep: 0.3, deepLen: 6, topAmp: 0.012, freq: 0.6, yf: 0.6, oct: 3, flare: 0 },
    corbel: { rs: 0.3, rt: 0.02, rb: 0.25, cell: 0.9, grow: 1e9, fr: F2, amp: 0.16, ampDeep: 0.16, deepLen: 1, topAmp: 0, freq: 0.5, yf: 0.6, oct: 2, flare: 0 },
    keel: { rs: 0.4, rt: 0.05, rb: 0.5, cell: 0.6, grow: 1e9, amp: 0.14, ampDeep: 0.14, deepLen: 1, topAmp: 0, freq: 0.8, yf: 0.6, oct: 2, flare: 0 },
    hold: { rs: 0.03, rt: 0.022, rb: 0.03, cell: 0.4, grow: 1e9, fr: [1], amp: 0.006, ampDeep: 0.006, deepLen: 1, topAmp: 0, freq: 7, yf: 1, oct: 1, flare: 0 },
    flake: { rs: 0.04, rt: 0.01, rb: 0.06, cell: 0.4, grow: 1e9, fr: [1], amp: 0.01, ampDeep: 0.01, deepLen: 1, topAmp: 0, freq: 5, yf: 1, oct: 1, flare: 0 },
    gate: { rs: 0.05, rt: 0.04, rb: 0.02, cell: 0.8, grow: 1e9, fr: F2, amp: 0.015, ampDeep: 0.015, deepLen: 1, topAmp: 0.01, freq: 1.3, yf: 1, oct: 2, flare: 0 },
    ruin: { rs: 0.07, rt: 0.06, rb: 0.03, cell: 1.6, grow: 6, fr: [1], amp: 0.05, ampDeep: 0.1, deepLen: 4, topAmp: 0.03, freq: 0.9, yf: 0.8, oct: 2, flare: 0, noBottom: true },
    band: { rs: 0.06, rt: 0.04, rb: 0.08, cell: 0.6, grow: 1e9, fr: F2, amp: 0.03, ampDeep: 0.05, deepLen: 2, topAmp: 0.01, freq: 0.9, yf: 0.6, oct: 2, flare: 0 },
  };
  const DEEPISH = -300;

  // linear colour from an sRGB triple
  const LIN = (a) => { const T = root.THREE, c = new T.Color().setRGB(a[0], a[1], a[2], T.SRGBColorSpace); return [c.r, c.g, c.b]; };
  const lum = (a) => 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  // cut stone is the stretch's own stone (look.plat), each builder's a shade lighter or darker, duller or richer: [v, s]
  const STONE_SHADES = [[1, 1], [1.15, 0.65], [0.85, 1.15], [0.7, 0.9], [1.25, 0.45], [0.95, 1.3], [1.05, 0.8], [0.8, 0.6]];
  const shade = (c, v, s) => { const l = lum(c); return c.map((x) => Math.max(0, (l + (x - l) * s) * v)); };
  // a material cell's colour (linear) and shading kind, by cell value
  let MC = null, MERA = null;
  const matCol = (v) => {
    if (!MC) { const em = (PA.eraMats && MERA && PA.eraMats(MERA)) || {}, ek = (m, i) => (PA.eraK && MERA ? PA.eraK(MERA, m.id, i) : null); MC = PA.MATS.flatMap((m) => (em[m.id] || m.tones).map((t, i) => ({ c: LIN(PA.hex(t)), k: ek(m, i) === null ? m.k : ek(m, i) }))); }
    return MC[v - 12] || MC[0];
  };

  // ---- the hour and the weather of one stretch, as numbers that can be blended
  function lookTarget(L, P, extra) {
    const M = MOTES[L.motes] || MOTES.dust, dark = 1 - smoothstep(0.12, 0.45, lum(L.horizon));
    const sd = L.sunDir, sl = Math.hypot(sd[0], sd[1], sd[2]);
    return {
      zenith: LIN(L.zenith), horizon: LIN(L.horizon), abyss: LIN(L.abyss), sun: LIN(L.sun), sunDir: [sd[0] / sl, sd[1] / sl, sd[2] / sl],
      sunI: L.sunI, amb: LIN(L.amb), ambI: L.ambI, ground: LIN(L.ground).map((v) => v * (L.underglow || 0.55)),
      fog: L.fog, fogFall: L.fogFall, exposure: L.exposure, grade: L.grade.slice(), stars: L.stars || 0, clouds: L.clouds ? 1 : 0, cirrus: L.clouds ? 0.8 : 0.35,
      wet: L.wet || 0, ice: L.ice ? 1 : 0, dark, sunDisc: clamp(L.sunI / 2.4, 0.3, 1.4), sunGlow: 0.5 + 0.25 * L.sunI,
      ridgeSnow: Math.max(L.snow || 0, P.tier >= 4 ? 0.7 : P.tier >= 3 ? 0.45 : 0.25), lampI: P.final ? 0 : 0.35 + 0.22 * P.tier, lampEl: lerp(0.07, 0.2, P.tier / 6),
      cloudY: extra && extra.cloudY !== undefined ? extra.cloudY : -100,
      haar: extra && extra.cloud ? [extra.cloud.lo, extra.cloud.hi, L.haarK === undefined ? 0.07 : L.haarK] : [-200, -190, 0],
      landFog: L.landFog === undefined ? 0.4 : L.landFog, relief: L.relief === undefined ? 1 : L.relief, inkBoost: L.inkBoost || 1, moteN: L.moteN === undefined ? 1 : L.moteN,
      haarCol: LIN(L.haarCol || L.horizon).map((v, i) => lerp(v, LIN(L.sun)[i] * 0.4 + 0.5, L.haarCol ? 0 : 0.35)),
      moteCol: LIN(L.moteCol), mSize: M.size, mDrift: M.drift.slice(), mSway: M.sway, mTw: M.tw, mK: M.k * (L.motes === 'dust' ? 1 + 1.6 * dark : 1) * (L.moteK === undefined ? 1 : L.moteK), mSquash: M.squash, mBox: M.box, mMax: M.max, mNear: M.near || 0.5, mClear: M.clear && extra && extra.cloud ? 1 : 0,
    };
  }
  function blend(cur, tgt, k) {
    for (const key in tgt) {
      const t = tgt[key];
      if (Array.isArray(t)) { for (let i = 0; i < t.length; i++) cur[key][i] += (t[i] - cur[key][i]) * k; } else cur[key] += (t - cur[key]) * k;
    }
  }
  const copyLook = (t) => JSON.parse(JSON.stringify(t));

  // the width of a hand's grip on an edge: four fingers, or two
  const HAND_W = 0.085, HAND_W2 = 0.045;

  class Renderer {
    constructor(canvas, opts) {
      THREE = root.THREE;
      opts = opts || {};
      installFog();
      const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }));
      // (each pass of the drawing says it is starting: the first after a new material is where its shader is compiled)
      { const draw = r.render.bind(r); r.render = (sc, cam) => { if (PA.Stall) PA.Stall.crumb('draw: GPU pass ' + (this.passN = (this.passN || 0) + 1) + ', ' + r.info.programs.length + ' shaders so far'); draw(sc, cam); }; const comp = r.compile.bind(r); r.compile = (sc, cam) => { if (PA.Stall) PA.Stall.crumb('draw: compiling shaders'); return comp(sc, cam); }; }
      r.setPixelRatio(1);
      r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = true;
      r.toneMapping = THREE.NoToneMapping;
      r.setClearColor(0x000000, 0);
      this.q = QUALITY[opts.quality] || QUALITY.high; this.qName = opts.quality || 'high';
      this.dyn = 1;
      const v3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), col = () => new THREE.Color(0, 0, 0);
      const U = (this.U = Object.assign({
        uZenith: { value: col() }, uHorizon: { value: col() }, uAbyss: { value: col() }, uSunDir: { value: v3(0, 1, 0) }, uSunCol: { value: col() }, uSunGlow: { value: 1 },
        uFogA: { value: 0.01 }, uFogB: { value: 0.01 }, uFogY: { value: 0 }, uTime: { value: 0 }, uPx: { value: 500 },
        // the haar: a layer of cloud lying over the land between two heights, and how thick it is (0: none)
        uCloudLo: { value: -200 }, uCloudHi: { value: -190 }, uCloudK: { value: 0 }, uCloudCol: { value: col() },
        // how much of the mist a far landmark is seen through; the heights of the tower standing as boxes
        uLandFog: { value: 0.4 }, uTowerLo: { value: 1e9 }, uTowerHi: { value: -1e9 },
        uWet: { value: 0 }, uIce: { value: 0 },
        uGlow: { value: 1 }, uGlowCol: { value: new THREE.Color(1.5, 0.62, 0.16) },
        uGhost: { value: 0 }, uJit: { value: 0 }, uFacet: { value: 0 }, uBevel: { value: 0 }, uDetail: { value: 0 },
      }, PA.Rock.paletteUniforms()));
      this.stoneDepth = PA.Rock.stoneDepthMaterial(U);
      this.share = (mat, key, fn) => PA.Life.share(mat, U, key, fn);

      const scene = (this.scene = new THREE.Scene());
      scene.fog = new THREE.FogExp2(0x000000, 0.001);
      this.camera = new THREE.PerspectiveCamera(72, 1, 0.05, 3000);
      this.camera.rotation.order = 'YXZ';

      // ---- sky: gradient, sun, stars, high cloud, the ranges beyond, a sea of cloud below, the fire on the summit
      this.skyU = Object.assign({
        uStars: { value: 0 }, uClouds: { value: 0 }, uCirrus: { value: 0 }, uCloudY: { value: -100 }, uLampDir: { value: v3(0.12, 0.12, -1).normalize() }, uLampI: { value: 1 },
        uSunDisc: { value: 1 }, uEnv: { value: 0 }, uCam: { value: v3() }, uRidgeSnow: { value: 0.3 },
      }, U);
      this.skyMat = new THREE.ShaderMaterial({
        uniforms: this.skyU, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false,
        vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 vDir; uniform float uTime, uStars, uClouds, uCirrus, uCloudY, uLampI, uSunDisc, uEnv, uRidgeSnow; uniform vec3 uLampDir; uniform vec3 uCam;
          ${SKY} ${PA.Rock.NOISE}
          float h31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
          float paRidge(float az, float k){
            vec2 q = vec2(cos(az), sin(az)) * (1.7 + k * 1.4) + vec2(k * 7.31, k * 3.17);
            float n = 0.0, a = 0.5;
            for (int i = 0; i < 5; i++) { float v = 1.0 - abs(paNoise(q) * 2.0 - 1.0); n += a * v * v; q = q * 2.13 + 5.7; a *= 0.48; }
            return n;
          }
          void main(){
            vec3 d = normalize(vDir);
            vec3 c = paSky(d);
            float sd = dot(d, uSunDir);
            if (uGhost > 0.5) {
              // An old moon, with the dark part just visible by earthshine.
              vec3 east = normalize(cross(uSunDir, vec3(0., 1., 0.)));
              vec2 uv = vec2(dot(d, east), dot(d, cross(east, uSunDir)));
              float r = length(d - uSunDir);
              float halo = exp(-r * 8.);
              c += vec3(.115,.071,.046) * halo + vec3(.10,.062,.033) * exp(-abs(r - .071) * 58.);
              vec3 cell = floor(d * 187.);
              float star = h31(cell);
              float grain = paFbm(d.xz * 4.5 + d.y * 3.);
              float galaxy = exp(-abs(dot(d, normalize(east + vec3(0.,.65,0.))) + .26) * 9.);
              c += vec3(.055,.105,.145) * galaxy * grain * grain;
              c += vec3(.9,1.,1.16) * smoothstep(.12,.48,d.y) * step(.994 - galaxy * .012, star)
                   * (.045 + .75 * pow(h31(cell + 17.), 6.));
              if (r < .071) {
                float phase = length(uv + vec2(.041, -.026));
                float salt = paFbm(uv * 74.);
                c = mix(vec3(.052,.065,.109) + .025 * salt, vec3(2.6,1.23,.48) * (.76 + salt * .5), step(.068,phase));
              }
              // Long broken banks of high cloud. Project onto a cylinder so
              // the streaks continue through the joins between cube faces.
              vec2 wind = vec2(dot(d,east) * 3.4 + sd * 1.25, d.y * 16.) + vec2(uTime * .009, 0.);
              float drift = paFbm(wind * vec2(.55,.23)) * 2.2;
              float bank = paFbm(wind + vec2(0.,drift)) * .76 + paFbm(wind * vec2(2.,3.)) * .24;
              float veil = smoothstep(.39,.68,bank) * smoothstep(.005,.095,d.y) * (1.-smoothstep(.7,.97,d.y));
              vec3 cloud = mix(vec3(.023,.042,.081), vec3(.059,.131,.176), grain);
              cloud += vec3(.35,.14,.063) * pow(max(sd,0.),8.) * (1.-smoothstep(.45,.67,bank));
              c = mix(c,cloud,veil * .87);
            } else {
              c += uSunCol * uSunDisc * (smoothstep(0.99955, 0.9998, sd) * 16.0 * (1.0 - 0.92 * uEnv) + pow(max(sd, 0.0), 700.0) * 1.3);
              if (uStars > 0.0 && d.y > -0.1 && uEnv < 0.5) {
                vec3 sp = d * 210.0; vec3 ip = floor(sp); vec3 fp = fract(sp) - 0.5; float hs = h31(ip);
                float star = step(0.9962, hs) * (1.0 - smoothstep(0.0, 0.36, length(fp)));
                float tw = 0.65 + 0.35 * sin(uTime * (1.0 + hs * 37.0) + hs * 100.0);
                c += mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.9, 0.75), fract(hs * 77.0)) * star * tw * uStars * 3.0 * smoothstep(-0.1, 0.3, d.y);
              }
              if (uCirrus > 0.0 && d.y > 0.0) {
                vec2 cp = d.xz / (d.y + 0.12) * 1.3 + vec2(uTime * 0.004, 0.0);
                float n = paFbm(cp * vec2(0.55, 2.4)) * 0.7 + paFbm(cp * 1.7 + 9.0) * 0.3;
                float a = smoothstep(0.52, 0.8, n) * smoothstep(0.0, 0.3, d.y) * uCirrus;
                c = mix(c, uHorizon * 1.05 + uSunCol * (0.12 + 0.5 * pow(max(sd, 0.0), 6.0)), a * 0.55);
              }
            }
            // ranges beyond ranges: far and pale, near and dark, snow on the high ones, mist pooled in the valleys
            if (d.y < 0.45) {
              float az = atan(d.z, d.x);
              vec2 sxz = normalize(uSunDir.xz + vec2(1e-4)), tang = vec2(-sin(az), cos(az)), dh = normalize(d.xz + vec2(1e-5));
              for (int i = 0; i < 3; i++) {
                float k = float(i);
                float rr = paRidge(az, k);
                float top = mix(0.07, -0.02, k * 0.5) + (rr - 0.3) * mix(0.24, 0.13, k * 0.5);
                if (i == 0 && uLampI > 0.0) {
                  float ang = acos(clamp(dot(dh, normalize(uLampDir.xz)), -1.0, 1.0));
                  top = max(top, uLampDir.y - 0.003 - ang * 1.1 - ang * ang * 3.0 + paNoise(vec2(az * 70.0, 1.0)) * 0.006);
                }
                if (d.y < top + 0.002) {
                  float depth = top - d.y;
                  float slope = (paRidge(az + 0.004, k) - paRidge(az - 0.004, k)) / 0.008;
                  vec2 nh = normalize(-dh - slope * 0.5 * tang);
                  float lit = clamp(0.3 + 0.8 * dot(nh, sxz) * (1.0 - abs(uSunDir.y) * 0.5) + 0.2 * uSunDir.y, 0.0, 1.0);
                  vec3 rock = mix(uAbyss, uHorizon, 0.2) * 0.4;
                  vec3 col = rock * mix(vec3(0.55), uSunCol * 1.4, lit) + uZenith * 0.06;
                  float snow = uRidgeSnow * (1.0 - smoothstep(0.015, 0.05 + 0.03 * paNoise(vec2(az * 30.0, k * 3.0)), depth)) * smoothstep(0.32, 0.62, rr + 0.25 * step(0.5, uLampI) * (1.0 - k));
                  col = mix(col, vec3(0.9, 0.93, 0.98) * mix(vec3(0.5), uSunCol * 1.15, lit), clamp(snow, 0.0, 1.0));
                  float h0 = mix(0.8, 0.3, k * 0.5);
                  float haze = h0 + (1.0 - h0) * smoothstep(0.01, 0.2, depth) * 0.75;
                  col = mix(col, paSky(vec3(d.x, max(d.y, top - 0.03), d.z)), clamp(haze, 0.0, 1.0));
                  c = mix(c, col, smoothstep(-0.0015, 0.0015, top - d.y));
                }
              }
            }
            if (uClouds > 0.0 && d.y < -0.01) {
              float t = (uCam.y - uCloudY) / max(-d.y, 0.004);
              vec2 cp = uCam.xz + d.xz * t;
              float n = paFbm(cp * 0.0032 + uTime * 0.004);
              float lit = 0.55 + 0.45 * paFbm(cp * 0.011 - uTime * 0.006);
              vec3 cc = mix(uAbyss * 0.7, uHorizon * 1.05 + uSunCol * 0.14, smoothstep(0.3, 0.72, n) * lit);
              c = mix(c, cc, uClouds * exp(-t * 0.0011) * (1.0 - smoothstep(-0.12, -0.01, d.y)));
            }
            // the haar between the eye and the sky: from under it, a grey lid; from inside it, all grey
            if (uCloudK > 0.0) {
              float lid = 1.0 - exp(-uCloudK * paHaar(uCam.y, d.y, 4000.0, uCam.xz));
              if (uGhost > 0.5) lid *= 1. - smoothstep(0., 14., uCloudLo - uCam.y) * smoothstep(0.02, 0.19, d.y);
              c = mix(c, uCloudCol, lid);
            }
            { float ld = dot(d, uLampDir);
              if (ld > 0.99) {
                float tw = 0.8 + 0.2 * sin(uTime * 2.3) * sin(uTime * 5.1);
                c += vec3(1.0, 0.72, 0.4) * (pow(ld, 60000.0) * 6.0 + pow(ld, 3000.0) * 0.35) * tw * uLampI * (1.0 - uEnv);
              } }
            gl_FragColor = vec4(c, 0.0);
          }`,
      });
      const domeGeo = new THREE.SphereGeometry(1000, 48, 24);
      this.dome = new THREE.Mesh(domeGeo, this.skyMat); this.dome.frustumCulled = false; this.dome.renderOrder = -1000;
      scene.add(this.dome);
      this.envScene = new THREE.Scene();
      this.envScene.add(new THREE.Mesh(domeGeo, this.skyMat));
      this.pmrem = new THREE.PMREMGenerator(r);
      this.envRT = null; this.envAt = -1e9;

      // ---- lights
      this.sun = new THREE.DirectionalLight(0xffffff, 1);
      this.sun.castShadow = true;
      const sh = this.sun.shadow; sh.mapSize.set(this.q.shadow, this.q.shadow);
      const R = 44; sh.camera.left = -R; sh.camera.right = R; sh.camera.top = R; sh.camera.bottom = -R; sh.camera.near = 1; sh.camera.far = 520; sh.bias = -0.00035; sh.normalBias = 0.05;
      this.shadowR = R;
      scene.add(this.sun); scene.add(this.sun.target);
      this.hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1); scene.add(this.hemi);
      this.flame = new THREE.PointLight(0xfff0dc, 0, 16, 0.9); scene.add(this.flame);
      this.lights = [];
      for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffb056, 0, 28, 1.6); scene.add(l); this.lights.push(l); }

      // ---- the climber: hands, and the body they hang from
      this.hands = new PA.Hands(scene, U);
      this.body = new PA.Body(scene, U);
      this.climbers = new PA.Climbers(this.body, this.hands, U);
      this.climbers.select(opts.climber);

      // ---- motes
      {
        const N = 1800, g = new THREE.BufferGeometry(), p = new Float32Array(N * 3), rn = new Float32Array(N * 4);
        const rng = new PA.RNG(1234);
        for (let i = 0; i < N * 3; i++) p[i] = rng.next();
        for (let i = 0; i < N * 4; i++) rn[i] = rng.next();
        g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aRnd', new THREE.BufferAttribute(rn, 4));
        this.moteU = { uDrift: { value: v3() }, uTime: U.uTime, uBox: { value: 26 }, uSize: { value: 0.02 }, uScale: U.uPx, uSway: { value: 0.3 }, uTwinkle: { value: 0 }, uCol: { value: col() }, uSquash: { value: 1 }, uMax: { value: 48 }, uNear: { value: 0.25 }, uTop: { value: 0 }, uClear: { value: 0 } };
        this.motes = new THREE.Points(g, new THREE.ShaderMaterial(Object.assign({
          uniforms: this.moteU, fog: false,
          vertexShader: `attribute vec4 aRnd; uniform vec3 uDrift; uniform float uTime, uBox, uSize, uScale, uSway, uTwinkle, uMax, uNear, uTop, uClear; varying float vA; varying float vRot;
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
              float mx = uMax * uScale / 600.0;
              gl_PointSize = clamp(sz, 1.0, mx);
              float tw = 1.0 - uTwinkle * (0.5 + 0.5 * sin(uTime * (2.0 + aRnd.y * 5.0) + aRnd.z * 40.0));
              vA = smoothstep(uNear, uNear * 4.0, d) * (1.0 - smoothstep(uBox * 0.36, uBox * 0.5, dist)) * tw * min(1.0, sz) * min(1.0, mx / max(sz, 1.0)) * (1.0 - uClear * smoothstep(uTop, uTop + 12.0, p.y + cameraPosition.y));
              vRot = aRnd.w * 6.28 + uTime * (aRnd.y - 0.5) * 3.0;
            }`,
          fragmentShader: `uniform vec3 uCol; uniform float uSquash; varying float vA; varying float vRot;
            void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float c = cos(vRot), s = sin(vRot); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y); p.y /= uSquash;
              float a = 1.0 - smoothstep(0.2, 1.0, length(p)); gl_FragColor = vec4(uCol * a * vA, 1.0); }`,
        }, ADD())));
        this.motes.frustumCulled = false; this.motes.renderOrder = 5;
        this.motes.geometry.setDrawRange(0, Math.floor(1800 * this.q.motes));
        scene.add(this.motes);
      }

      // ---- where each hand would land: a white line along the edge as wide as the hand that would take it, glowing out
      this.marks = [];
      for (let i = 0; i < 2; i++) {
        const u = { uGhost: U.uGhost, uA: { value: 0 }, uLen: { value: 0.08 }, uG: { value: 0.01 }, uCore: { value: 0.002 }, uCol: { value: new THREE.Color(1, 1, 1) } };
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial(Object.assign({
          uniforms: u, depthTest: false, fog: false,
          vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: `varying vec2 vUv; uniform float uGhost, uA, uLen, uG, uCore; uniform vec3 uCol;
            void main(){ vec2 p = (vUv - 0.5) * vec2(uLen + 2.0 * uG, 2.0 * uG);
              float d = length(vec2(max(abs(p.x) - 0.5 * uLen, 0.0), p.y));
              // Separate the active finger span from Ghostlight's pale chalk.
              if (uGhost > .5) {
                float core = 1. - smoothstep(1.4, 2., d / uCore);
                float rim = 1. - smoothstep(3., 3.8, d / uCore);
                gl_FragColor = vec4(mix(vec3(.004,.006,.02), 2.5 * uCol, core) * rim, rim) * uA;
                return;
              }
              float core = 1.0 - smoothstep(uCore, uCore * 1.8, d), glow = exp(-3.2 * d / uG) * (1.0 - smoothstep(0.7, 1.0, d / uG));
              float a = clamp(core + glow * 0.7, 0.0, 1.0) * uA;
              gl_FragColor = vec4(uCol * (core * 1.6 + glow * 0.5) * uA, a * 0.85); }`,
        }, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthWrite: false, transparent: true })));
        m.renderOrder = 20; m.visible = false; m.frustumCulled = false; m.userData.u = u; m.userData.a = 0;
        m.userData.axis = new THREE.Vector3(1, 0, 0); m.userData.see = 1; m.userData.no = 0;
        scene.add(m); this.marks.push(m);
      }

      // ---- water far below (the gorge)
      this.waterMat = this.share(new THREE.MeshStandardMaterial({ color: 0x203030, roughness: 0.06, metalness: 0.0, envMapIntensity: 1.5 }), 'pa-water', (s) => {
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace('#include <fog_fragment>', `#include <fog_fragment>
            if (uGhost > 0.5) {
              // Moon broken into horizontal flecks on the swell, then lost in the haar.
              vec3 ray = normalize(vFogDir);
              vec3 p = cameraPosition + vFogDir;
              vec2 wave = floor(p.xz * 12.) / 12.;
              float s = dot(wave, normalize(uSunDir.xz)), b = dot(wave, normalize(vec2(-uSunDir.z,uSunDir.x)));
              float detail = 1. - smoothstep(7., 24., length(vFogDir));
              float w = sin(3.2*s + uTime + sin(b*2.6 - uTime)) + .5*sin(9.1*s - uTime*.7 + b*3.5) * detail;
              w += .42 * sin(16.*s + 2.*sin(5.*b+uTime)) * detail;
              float glint = pow(max(0., dot(normalize(ray.xz), normalize(uSunDir.xz))), 32.);
              float band = step(1.18 - glint * .58, w);
              vec3 sea = vec3(.006,.028,.051) + vec3(.006,.022,.026) * (floor(w * 2.) * .5 + 1.);
              sea += vec3(.05,.10,.095) * band + vec3(1.1,.54,.195) * glint * (.08 + .78 * band + .6 * step(1.45,w));
              float horizon = exp(-length(vFogDir) * .044);
              gl_FragColor.rgb = mix(gl_FragColor.rgb,sea, horizon*.88);
            }`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            { vec3 wp = cameraPosition + vFogDir; float t = uTime;
              vec2 g = vec2(sin(wp.x * 0.9 + t * 0.7) + 0.6 * sin(wp.z * 1.7 - t * 0.5) + 0.4 * sin((wp.x + wp.z) * 3.1 + t * 1.1), cos(wp.z * 0.8 + t * 0.6) + 0.6 * cos(wp.x * 1.9 + t * 0.4) + 0.4 * cos((wp.x - wp.z) * 2.7 - t * 0.9));
              normal = normalize(normal + (viewMatrix * vec4(g.x, 0.0, g.y, 0.0)).xyz * 0.035); }`);
      });
      this.water = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), this.waterMat);
      this.water.rotation.x = -Math.PI / 2; this.water.receiveShadow = true; this.water.visible = false; this.water.frustumCulled = false;
      scene.add(this.water);

      this.chunks = new Map(); this.jobs = [];
      this.cur = null; this.tgt = null;
      this.buildPost();
      this.time = 0; this.shown = 0; this.pq = []; this.covered = false; this.compiling = null;
      // (whether the GPU builds programs alongside the page)
      this.par = !!this.r.getContext().getExtension('KHR_parallel_shader_compile');
      this.W = 2; this.H = 2;
      this._v = v3(); this._v2 = v3(); this._v3 = v3(); this._q = [];
      this.exposure = 1; this.grade = new THREE.Vector3(1, 1, 1); this.dark = 0;
      this.setStyle(opts.style);
    }

    // how the mountain is drawn (STYLES)
    setStyle(name) {
      const S = STYLES[name] || STYLES.ink, U = this.U, F = this.mFinal.uniforms;
      this.style = STYLES[name] ? name : 'ink';
      const pixel = !!S.pixelScale;
      if (pixel !== !!U.uGhost.value) {
        U.uGhost.value = +pixel;
        if (this.rt) this.allocTargets();
        if (this.cur) { this.applyLook(); this.makeEnv(); }
      }
      const detail = U.uDetail.value;
      U.uJit.value = S.jit; U.uFacet.value = S.facet; U.uBevel.value = S.bevel; U.uDetail.value = S.detail || 0;
      // (the stone's programs have the detail fixed in them, rock.js detailFixed: built again for the new one)
      if (U.uDetail.value !== detail) this.scene.traverse((o) => { const m = o.material; if (m && m.defines && 'PA_DETAIL' in m.defines) m.needsUpdate = true; });
      F.uInkK.value = S.inkK; F.uSplit.value = S.split === undefined ? 1 : S.split; F.uCurve.value = S.curve === undefined ? 0.1 : S.curve; F.uInkTint.value = S.inkTint || 0; F.uSat.value = S.sat; F.uWash.value = S.wash === undefined ? 1 : S.wash;
      if (this.r.shadowMap) this.r.shadowMap.needsUpdate = true;
    }
    // the rock casts its shadow from where it is drawn, pushed off true as it is
    stoneShadows(group) {
      group.traverse((o) => { if (o.isMesh && o.castShadow && o.material && o.material.defines && 'PA_STONE' in o.material.defines) o.customDepthMaterial = this.stoneDepth; });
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
            acc += min(s.rgb, vec3(6.0)) * (1.0 - clamp(s.a + step(0.97, s.a), 0.0, 1.0)) * near * near * w; // (0.98: a soft face of earth, solid all the same) w *= 0.962; p += stp;
          }
          gl_FragColor = vec4(acc / float(N) * uAmt, 1.0);
        }`);
      // The final pass colours the frame like a printed comic: a filmic curve that keeps colours their own hue and
      // strength, pushed a little richer, shadows leaning cool and lights warm, and a line of ink round whatever stands
      // well in front of what is behind it. The line is a fixed width on the screen, and nothing on a surface changes
      // with how far off it is.
      this.mFinal = mk({
        uGhost: this.U.uGhost,
        tScene: { value: null }, tDepth: { value: null }, tBloom: { value: null }, tRays: { value: null }, uBloom: { value: 0.1 }, uRays: { value: 0 }, uExposure: { value: 1 }, uGrade: { value: new THREE.Vector3(1, 1, 1) },
        uTime: { value: 0 }, uVig: { value: 0.36 }, uDistress: { value: 0 }, uPulse: { value: 0 }, uFade: { value: 0 }, uFadeCol: { value: new THREE.Color(0, 0, 0) }, uAb: { value: 0 }, uCold: { value: 0 },
        uTexel: { value: new THREE.Vector2(1, 1) }, uS: { value: 1 }, uNear: { value: 0.05 }, uFar: { value: 3000 },
        uInkC: { value: new THREE.Color(0.07, 0.055, 0.09) }, uSat: { value: 0.75 }, uFocal: { value: 500 }, uHazeK: { value: 0.01 }, uRelief: { value: 1 }, uInkBoost: { value: 1 },
        uInkK: { value: 1 }, uInkTint: { value: 0 }, uWash: { value: 1 }, uSplit: { value: 1 }, uCurve: { value: 0.1 }, uCamW: { value: new THREE.Matrix4() },
      }, `
        uniform sampler2D tScene; uniform sampler2D tDepth; uniform sampler2D tBloom; uniform sampler2D tRays;
        uniform float uBloom, uRays, uExposure, uTime, uVig, uDistress, uPulse, uFade, uAb, uS, uNear, uFar, uSat, uCold; uniform vec3 uGrade; uniform vec3 uFadeCol;
        uniform vec2 uTexel; uniform vec3 uInkC; uniform float uFocal, uHazeK, uRelief, uInkBoost; varying vec2 vUv;
        uniform float uGhost, uInkK, uInkTint, uWash, uSplit, uCurve; uniform mat4 uCamW;
        float sh2(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
        float sn2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(sh2(i), sh2(i + vec2(1.0, 0.0)), f.x), mix(sh2(i + vec2(0.0, 1.0)), sh2(i + vec2(1.0, 1.0)), f.x), f.y); }
        vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
        vec3 paTone(vec3 c, float v, float s){ float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return clamp(mix(vec3(l), c, s) * v, 0.0, 1.0); }
        vec3 srgb(vec3 c){ c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
        // depth as 1/z, which runs straight across any plane on the screen
        float iz(vec2 uv){ float d = texture2D(tDepth, uv).r; return (1.0 - d * (uFar - uNear) / uFar) / uNear; }
        // what the ink finds r pixels round here, looking four ways. 1/z is flat across any flat face, so where it bends
        // there is an edge of a block, and where it jumps, the outline of something in front of what lies behind.
        // x: the near side of a jump (an outline); y: an outer edge of a block; z: an inner corner
        // (a crease running up the screen, a seam between two walls, is drawn lighter than one running across it, the
        // lip of a ledge: so what a hand can take stands out of the wall it is on)
        vec3 inkAt(vec2 uv, float zc, float r){
          vec3 E = vec3(0.0); float across = 0.0, up = 0.0;
          for (int k = 0; k < 4; k++) {
            vec2 d = k == 0 ? vec2(1.0, 0.0) : k == 1 ? vec2(0.0, 1.0) : k == 2 ? vec2(0.7071, 0.7071) : vec2(0.7071, -0.7071);
            vec2 o = d * r * uTexel;
            float a = iz(uv - o), b = iz(uv + o);
            float A = (zc - a) / zc, B = (b - zc) / zc, S = (a + b - 2.0 * zc) / zc;
            float drop = max(zc - a, zc - b) / zc, rise = max(a - zc, b - zc) / max(max(a, b), 1e-9);
            // the bend as a difference of slopes, and as a share of how steeply the faces run away from the eye
            float tb = abs(S) * uFocal / r, rel = abs(S) / (abs(A) + abs(B) + 0.25 * r / uFocal);
            float cr = smoothstep(0.3, 0.6, rel) * smoothstep(0.3, 0.7, tb) * (1.0 - smoothstep(0.05, 0.14, max(drop, rise)));
            E.x = max(E.x, smoothstep(0.05, 0.14, drop));
            E.y = max(E.y, cr * step(S, 0.0));
            E.z = max(E.z, cr * step(0.0, S));
            if (k == 0) up = cr; else if (k == 1) across = cr;
          }
          E.yz *= 1.0 - 0.4 * smoothstep(0.55, 0.85, up / (up + across + 1e-3));
          return E;
        }
        // (1 on a soft face of earth: its alpha just under one; sky is 0, all else 1)
        float softAt(vec2 p){ float a = texture2D(tScene, p).a; return step(0.9, a) * step(a, 0.995); }
        // how much nearer something stands r pixels round here (seen from what lies behind it)
        float behindAt(vec2 uv, float zc, float r){
          float m = 0.0;
          for (int k = 0; k < 4; k++) {
            vec2 d = k == 0 ? vec2(1.0, 0.0) : k == 1 ? vec2(0.0, 1.0) : k == 2 ? vec2(0.7071, 0.7071) : vec2(0.7071, -0.7071);
            vec2 o = d * r * uTexel;
            m = max(m, max(iz(uv - o), iz(uv + o)));
          }
          return 1.0 - zc / max(m, zc);
        }
        void main(){
          vec2 uv = vUv; vec2 cc = uv - 0.5; float r2 = dot(cc, cc);
          vec2 pxs = uv / uTexel / max(uS, 1.0);
          vec3 c = texture2D(tScene, uv).rgb;
          // where the pen is (whole pixels only: depth read between pixels would show folds in flat rock)
          vec2 uvI = (floor(uv / uTexel) + 0.5) * uTexel;
          if (uAb > 0.0005) { vec2 o = cc * (r2 + 0.05) * uAb; c = vec3(texture2D(tScene, uv + o).r, c.g, texture2D(tScene, uv - o).b); }
          c += texture2D(tBloom, uv).rgb * uBloom;
          c += texture2D(tRays, uv).rgb * uRays;
          c *= uExposure * uGrade * 1.35; // lifted: the illustration is drawn light
          // the filmic curve on brightness alone keeps hue and saturation; blended with the per-channel one so that
          // what burns brightest still runs to white
          vec3 LW = vec3(0.2126, 0.7152, 0.0722);
          float l = max(dot(c, LW), 1e-5);
          vec3 t = mix(aces(c), c * (aces(vec3(l)).r / l), 0.65);
          vec3 col = srgb(t);
          // colour kept muted and the frame light, as if laid on in thin washes: the middle tones and shadows are lifted
          // (black and white stay where they are), with only a touch of bite left in the middle tones
          col = pow(col, vec3(mix(1.0, 0.82, uWash)));
          float y = dot(col, LW);
          col = clamp(mix(vec3(y), col, uSat * (1.0 - 0.75 * uDistress) * (1.0 - 0.85 * uCold)), 0.0, 1.0);
          col = mix(col, col * col * (3.0 - 2.0 * col), uCurve);
          // shadows lean a touch cool and lights a touch warm, no more, so shade stays the colour of what it falls on
          y = dot(col, LW);
          col *= mix(vec3(1.0), vec3(0.94, 0.96, 1.05), (1.0 - smoothstep(0.05, 0.42, y)) * 0.5 * uSplit);
          col *= mix(vec3(1.0), vec3(1.03, 1.0, 0.96), smoothstep(0.5, 0.95, y) * 0.5 * uSplit);
          // Keep the dark end of the palette indigo and the lamp cores warm.
          if (uGhost > 0.5) {
            col = mix(vec3(.044,.044,.115), col * vec3(.83,1.,1.04) + vec3(.015,.025,.045), smoothstep(0.,.24,y));
            // Cool the grass and moss in moonlight, including the far terrain.
            float leaf = smoothstep(.01,.15,col.g - max(col.r,col.b));
            col = mix(col, vec3(.38,.87,.89) * y + vec3(.01,.02,.066), leaf * .91);
            float ember = smoothstep(.03,.24,c.r - c.b) * smoothstep(.21,1.25,c.r);
            col = mix(col, vec3(1.,.59,.24) + vec3(0.,.31,.37)*smoothstep(.65,2.3,c.r), ember * .83);
          } else {
            // Ghostlight already has its edges and tone bands on the cube.
            // ink. Heavy round whatever stands in front of what lies behind it and along the outer edges of blocks, lighter in
            // the inner corners, and weightier the nearer it is. With distance the lines are drawn in the colour of the air
            // rather than black (a deeper shade of what they bound), the inner ones give out first, and far ridges catch a
            // pale rim of mist where something nearer stands across them, so each plane stands off the one behind.
            float zc = iz(uvI), zf = 1.0 / max(zc, 1e-6), sc = max(uS, 1.0);
            float haze = 1.0 - exp(-max(zf - 14.0, 0.0) * uHazeK);
            float w = clamp(4.5 * sqrt(6.0 / zf), 1.4, 6.0) * sc;
            vec3 E1 = inkAt(uvI, zc, w), E2 = inkAt(uvI, zc, w * 0.66), E3 = inkAt(uvI, zc, w * 0.33);
            float near = 1.0 - smoothstep(20.0, 60.0, zf), recede = max(smoothstep(8.0, 55.0, zf), haze);
            float sil = max(E2.x, 0.6 * E1.x) * mix(1.0, 0.7, haze);
            float edge = max(E3.y, 0.6 * E2.y) * near;
            float corner = 0.6 * E3.z * near;
            // (Reforged: round the mouth of a hole the line is no picture frame. Under a lip, where the hole lies just
            // above, it is drawn whole, the cue a hand goes by; everywhere else near the eye it is thinner and broken, in
            // stretches fixed to the rock)
            if (uInkTint > 0.5 && zf < 20.0) {
              float sp = max(2.0 * sc, 1.0), zu = 1.0 / max(iz(uvI + vec2(0.0, sp) * uTexel), 1e-6);
              float lip = step(0.015 + 0.004 * zf, zu - zf);
              vec3 Pw = (uCamW * vec4(vec3((uvI - 0.5) / uTexel / uFocal, -1.0) * zf, 1.0)).xyz;
              vec2 ap = vec2(Pw.x + Pw.z, Pw.y);
              float brk = mix(0.3, 1.0, smoothstep(0.45, 0.6, 0.7 * sn2(ap * 14.0) + 0.3 * sn2(ap * 40.0 + 3.0)));
              float fr = mix(1.0, max(lip, brk), 1.0 - smoothstep(10.0, 20.0, zf));
              sil *= fr; edge *= fr; corner *= fr;
            }
            // (where the line is a shade of what it bounds, Reforged's, the creases and corners nearby are drawn at Ink's
            // full weight: the lip of a hold is a crease, and it must outweigh anything painted on the face round it)
            float ink = max(sil * uInkK, max(0.9 * edge, corner) * mix(uInkK, 1.0, uInkTint * near));
            // (a soft face of earth, terrain.js hillsInk, its alpha just under one: a bank one layer high on walkable ground.
            // Where it and all round it within the pen's reach are soft, no line: a gentle slope reads as hillside)
            float soft = softAt(uvI);
            for (int k = 0; k < 4; k++) {
              vec2 o = (k == 0 ? vec2(1.0, 0.0) : k == 1 ? vec2(0.0, 1.0) : k == 2 ? vec2(0.7071, 0.7071) : vec2(0.7071, -0.7071)) * w * uTexel;
              soft *= softAt(uvI - o) * softAt(uvI + o);
            }
            ink *= 1.0 - soft;
            vec3 lineCol = mix(mix(uInkC + col * 0.12, paTone(col, 0.45, 1.35), uInkTint), col * 0.58, recede / uInkBoost);
            col = mix(col, lineCol, clamp(ink * 0.92 * uInkBoost, 0.0, 1.0));
            float gap = behindAt(uv, zc, w * 2.4);
            col = mix(col, mix(col, vec3(1.0), 0.3), smoothstep(0.08, 0.4, gap) * smoothstep(0.15, 0.6, haze) * 0.55 * uRelief * (1.0 - ink));
          }
          // the frame darkens toward its edges; distress and the heartbeat close it in
          float vig = smoothstep(0.1, 0.62, r2 * (1.0 + uDistress * 1.5 + uPulse * 1.2));
          col = mix(col, uInkC, vig * (uVig * 0.45 + uDistress * 0.5 + uPulse * 0.3));
          // the cold: the colour drained to a blue-grey, and frost creeping in from the edges, feathered and uneven
          if (uCold > 0.0) {
            col *= mix(vec3(1.0), vec3(0.84, 0.93, 1.08), uCold);
            float fe = r2 + 0.07 * (sn2(pxs * 0.035) - 0.5) + 0.03 * (sn2(pxs * 0.21 + 7.0) - 0.5);
            float fr = smoothstep(0.34 - 0.22 * uCold, 0.5 - 0.18 * uCold, fe) * smoothstep(0.0, 0.25, uCold);
            col = mix(col, vec3(0.86, 0.92, 0.97), fr * (0.55 + 0.3 * uCold));
          }
          vec3 fc = srgb(max(uFadeCol, vec3(0.0)));
          col = mix(col, fc, uFade);
          gl_FragColor = vec4(col, 1.0);
        }`);
      this.rt = null; this.bd = []; this.bu = []; this.rtRays = null;
    }

    allocTargets() {
      const W = this.W, H = this.H, q = this.q;
      const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false };
      const dispose = (t) => t && t.dispose();
      dispose(this.pixel); this.pixel = null;
      dispose(this.rt); this.bd.forEach(dispose); this.bu.forEach(dispose); dispose(this.rtRays);
      // the scene keeps its depth, so the final pass can find outlines and folds
      const dt = new THREE.DepthTexture(W, H); dt.type = THREE.FloatType; dt.minFilter = dt.magFilter = THREE.NearestFilter;
      this.rt = new THREE.WebGLRenderTarget(W, H, Object.assign({}, opt, { depthBuffer: true, samples: this.U.uGhost.value ? 0 : q.msaa, depthTexture: dt }));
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
      this.motes.geometry.setDrawRange(0, Math.floor(1800 * this.q.motes * (this.cur ? this.cur.moteN : 1)));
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

    // ------------------------------------------------------------------ the hour and the weather
    // Drift toward a stretch's light and weather (instant: jump there). extra.cloudY: height of the sea of cloud.
    setLook(place, extra, instant) {
      this.tgt = lookTarget(place.look, place, extra);
      this.lookPlace = place;
      if (instant || !this.cur) { this.cur = copyLook(this.tgt); this.applyLook(); this.makeEnv(); }
    }
    applyLook() {
      const c = this.cur, U = this.U, S = this.skyU, MU = this.moteU;
      U.uZenith.value.setRGB(c.zenith[0], c.zenith[1], c.zenith[2]); U.uHorizon.value.setRGB(c.horizon[0], c.horizon[1], c.horizon[2]); U.uAbyss.value.setRGB(c.abyss[0], c.abyss[1], c.abyss[2]);
      U.uSunDir.value.set(c.sunDir[0], c.sunDir[1], c.sunDir[2]).normalize();
      U.uSunCol.value.setRGB(c.sun[0], c.sun[1], c.sun[2]); U.uSunGlow.value = c.sunGlow;
      U.uFogA.value = c.fog; U.uFogB.value = c.fogFall; U.uWet.value = c.wet; U.uIce.value = c.ice;
      U.uCloudLo.value = c.haar[0]; U.uCloudHi.value = c.haar[1]; U.uCloudK.value = c.haar[2]; U.uCloudCol.value.setRGB(c.haarCol[0], c.haarCol[1], c.haarCol[2]); U.uLandFog.value = c.landFog;
      S.uStars.value = c.stars; S.uClouds.value = c.clouds; S.uCirrus.value = c.cirrus; S.uCloudY.value = c.cloudY; S.uSunDisc.value = c.sunDisc; S.uRidgeSnow.value = c.ridgeSnow;
      S.uLampI.value = c.lampI; S.uLampDir.value.set(0.12, c.lampEl, -1).normalize();
      this.sun.color.setRGB(c.sun[0], c.sun[1], c.sun[2]); this.sun.intensity = c.sunI;
      this.hemi.color.setRGB(c.amb[0], c.amb[1], c.amb[2]); this.hemi.groundColor.setRGB(c.ground[0], c.ground[1], c.ground[2]);
      // the sky fills the shade well, so what is out of the sun keeps its colour
      this.hemi.intensity = c.ambI * 2.3;
      this.exposure = c.exposure; this.grade.set(c.grade[0], c.grade[1], c.grade[2]); this.dark = c.dark;
      MU.uSize.value = c.mSize; MU.uDrift.value.set(c.mDrift[0], c.mDrift[1], c.mDrift[2]); MU.uSway.value = c.mSway; MU.uTwinkle.value = c.mTw; MU.uSquash.value = c.mSquash; MU.uBox.value = c.mBox; MU.uMax.value = c.mMax; MU.uNear.value = c.mNear; MU.uTop.value = c.haar[1] + 4; MU.uClear.value = c.mClear;
      MU.uCol.value.setRGB(c.moteCol[0], c.moteCol[1], c.moteCol[2]).multiplyScalar(c.mK);
      if (this.motes) this.motes.geometry.setDrawRange(0, Math.floor(1800 * this.q.motes * c.moteN));
      this.waterMat.color.setRGB(c.abyss[0] * 0.45, c.abyss[1] * 0.5, c.abyss[2] * 0.5);
      if (U.uGhost.value) {
        // Keep one moon over the island, to the left of the first approach.
        // The air clears and warms on the way up, following the region's light.
        const a = (this.T ? this.T.start.a : 0) + Math.PI - 0.58;
        const high = clamp(c.sunI * 0.45 - 0.28, 0, 1);
        U.uSunDir.value.set(Math.cos(a), .44, Math.sin(a)).normalize();
        U.uZenith.value.setRGB(.004, .009, .033);
        U.uHorizon.value.setRGB(.073 + high * .15, .21 + high * .04, .227 + high * .09);
        U.uAbyss.value.setRGB(.008, .019, .042);
        U.uCloudCol.value.setRGB(.15 + .15 * high, .265, .29);
        U.uSunCol.value.setRGB(1., .69, .43);
        this.sun.color.setRGB(1., .79, .62); this.sun.intensity = 1.12 + high * .75;
        this.hemi.color.setRGB(.20, .43, .61); this.hemi.groundColor.setRGB(.065, .042, .13);
        this.hemi.intensity = 1.8;
        this.waterMat.color.setRGB(.006,.022,.048);
        this.exposure = .67;
        U.uFogA.value *= .68;
      }
    }
    // the sky as seen by everything that reflects
    makeEnv() {
      this.skyU.uEnv.value = 1; this.skyU.uCam.value.set(0, 0, 0);
      const old = this.envRT;
      this.envRT = this.pmrem.fromScene(this.envScene, 0, 1, 3000);
      this.scene.environment = this.envRT.texture;
      if (old) old.dispose();
      this.skyU.uEnv.value = 0;
      this.envAt = this.time;
    }
    setWater(y) { this.water.visible = y !== undefined && y !== null; if (this.water.visible) this.water.position.y = y; }

    // ------------------------------------------------------------------ stretches of mountain
    // Build what a stretch looks like; now = before returning (otherwise a little each frame)
    addChunk(lvl, now) {
      if (this.chunks.has(lvl)) return;
      const rec = { lvl, group: null, travelers: [], lights: [], ver: 0, dead: false };
      this.chunks.set(lvl, rec);
      this.queue(rec, now);
    }
    refreshChunk(lvl, now) { const rec = this.chunks.get(lvl); if (rec) this.queue(rec, now); }
    removeChunk(lvl) {
      const rec = this.chunks.get(lvl);
      if (!rec) return;
      this.chunks.delete(lvl); rec.dead = true;
      this.markTile(lvl, false);
      if (rec.group) { this.scene.remove(rec.group); this.disposeTree(rec.group); }
      this.jobs = this.jobs.filter((j) => j.rec !== rec);
    }
    reset() {
      if (this.pixel) { this.pixel.dispose(); this.pixel = null; }
      for (const lvl of [...this.chunks.keys()]) this.removeChunk(lvl);
      for (const mesh of (this.rings || new Map()).values()) { this.scene.remove(mesh); mesh.geometry.dispose(); }
      if (this.ringMat) this.ringMat.dispose();
      this.rings = new Map(); this.ringMat = null;
      this.jobs.length = 0;
      if (this.mask) { this.mask.data.fill(0); this.mask.tex.needsUpdate = true; }
    }
    queue(rec, now) {
      const job = { rec, it: this.buildChunk(rec, ++rec.ver) };
      this.jobs = this.jobs.filter((j) => j.rec !== rec);
      if (now) { while (!job.it.next().done); } else this.jobs.push(job);
    }
    get busy() { return this.jobs.length > 0; }
    // build for up to ms milliseconds
    pump(ms) {
      const now = () => (root.performance ? root.performance.now() : Date.now()), t0 = now();
      while (this.jobs.length && now() - t0 < ms) { const j = this.jobs[0]; if (j.it.next().done) this.jobs.shift(); }
    }
    disposeTree(g) {
      g.traverse((o) => {
        if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose();
        const m = o.material;
        if (m && !Array.isArray(m) && !m.userData.keep) m.dispose();
      });
    }

    tone(a, t, amt, h) {
      const c = LIN(a), k = (1 + (t || 0) * amt) * (1 + ((h || 0) - 0.5) * 0.06);
      return [c[0] * k, c[1] * k, c[2] * k];
    }

    // a hold reaches back into the rock it stands from, so weathered rock never leaves it floating
    holdReach(b, W) {
      let x0 = b.x0, x1 = b.x1, z0 = b.z0, z1 = b.z1, side = -1;
      const E = 0.025, ext = b.wild ? 0.9 : 0.4;
      for (const o of W.query(b.x0 - E, b.y0 + 0.004, b.z0 - E, b.x1 + E, b.y1 - 0.004, b.z1 + E, this._q)) {
        if (o === b || o.thin || o.dead) continue;
        if (Math.abs(o.x0 - b.x1) < E) { x1 = Math.max(x1, Math.min(b.x1 + ext, lerp(o.x0, o.x1, 0.45))); side = 0; }
        else if (Math.abs(o.x1 - b.x0) < E) { x0 = Math.min(x0, Math.max(b.x0 - ext, lerp(o.x1, o.x0, 0.45))); side = 1; }
        else if (Math.abs(o.z0 - b.z1) < E) { z1 = Math.max(z1, Math.min(b.z1 + ext, lerp(o.z0, o.z1, 0.45))); side = 2; }
        else if (Math.abs(o.z1 - b.z0) < E) { z0 = Math.min(z0, Math.max(b.z0 - ext, lerp(o.z1, o.z0, 0.45))); side = 3; }
      }
      const out = [x0, z0, x1, z1]; out.side = side;
      return out;
    }

    boxGeo(b, G, lvl, L) {
      const K = PA.Rock.K, t = b.tint || 0, B = lvl.bounds, h = PA.Rock.h3(Math.round(b.x0 * 7), Math.round(b.y0 * 7), Math.round(b.z0 * 7));
      const deepRef = Math.min(B.y0, b.y1 - 8) - 0.5, nb = b.y0 < DEEPISH;
      const opt = (base, more) => Object.assign({}, base, { deepRef }, nb ? { noBottom: true } : null, more);
      const ex = b.x1 - b.x0, ey = b.y1 - b.y0, ez = b.z1 - b.z0, axis = ex >= ez ? 0 : 2;
      if (b.tower) return this.towerBox(b, G.near, 0.5 + (h - 0.5) * 0.4);
      // built of a material (b.mat: a cell value), or one of the built kinds: plain boxes in their own colour
      if (b.kind !== 'hold' && b.kind !== 'ashlar' && (b.mat >= 12 || b.kind === 'plate' || b.kind === 'chain')) {
        const mc = matCol(b.mat >= 12 ? b.mat : b.kind === 'chain' ? 20 : 12);
        G.near.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, mc.c.map((x) => x * (0.96 + 0.08 * h)), [0, b.kind === 'chain' ? K.rope : mc.k, axis, h]);
        return;
      }
      switch (b.kind) {
        case 'ashlar': G.near.rock(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, opt(O.gate), this.tone(L.plat, t, 0.1, h), [0, K.stone, 0, h]); break;
        case 'far': {
          const d = Math.max(B.x0 - b.x1, b.x0 - B.x1, B.z0 - b.z1, b.z0 - B.z1, 0), close = d < 22;
          const o = Object.assign({}, O.far, { deepRef: b.y1 - 3 }, close ? { cell: 2.6, flare: 0.05, amp: 1.2 } : d > 70 ? { cell: 8, grow: 24, oct: 1 } : null);
          (close ? G.nfar : G.far).rock(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, o, this.tone(L.far, t, 0.1, h), [0, K.far, 0, h]);
          break;
        }
        case 'hold': {
          const R = this.holdReach(b, lvl.world), [x0, z0, x1, z1] = R;
          const chalk = b.wild ? 0 : b.road === 'low' ? 1 : b.road === 'high' ? 0.65 : 0;
          G.near.rock(x0, b.y0, z0, x1, b.y1, z1, O.hold, this.tone(L.hold, t, 0.05, h), [chalk, K.hold, 0, h]);
          // a flake: the hold thins into the face below it, so it reads as rock that split away rather than a shelf
          if (R.side >= 0) {
            const th = Math.min(0.16, (b.y1 - b.y0) * 1.6), dx = (b.x1 - b.x0) * 0.45, dz = (b.z1 - b.z0) * 0.45;
            const f = R.side === 0 ? [x0 + dx, z0, x1, z1] : R.side === 1 ? [x0, z0, x1 - dx, z1] : R.side === 2 ? [x0, z0 + dz, x1, z1] : [x0, z0, x1, z1 - dz];
            G.near.rock(f[0], b.y0 - th, f[1], f[2], b.y0 + 0.01, f[3], O.flake, this.tone(L.wall, t, 0.08, h), [0, K.rock, 0, h]);
          }
          break;
        }
        case 'bar':
          if (Math.min(ey, axis ? ex : ez) < 0.06) G.near.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, [0.11, 0.085, 0.055], [0, K.rope, axis, h]);
          else G.near.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, this.tone(L.trim, t, 0.1, h), [0, K.wood, axis, h]);
          break;
        case 'beam': G.near.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, this.tone(L.trim, t, 0.1, h), [0, K.wood, axis, h]); break;
        case 'post': G.near.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, this.tone(L.trim, 0, 0, h), [0, K.wood, 1, h]); break;
        case 'door': G.near.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, [0.06, 0.035, 0.022], [0, K.wood, 1, h]); break;
        case 'gate': G.near.rock(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, opt(O.gate), this.tone(L.plat, 0.3, 0.1, h), [0, K.stone, 0, h]); break;
        case 'ruin': G.near.rock(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, opt(O.ruin), this.tone(L.plat, t, 0.12, h), [0, K.stone, 0, h]); break;
        case 'trim': break; // hidden in the corbel under the slab
        case 'band': G.near.rock(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, opt(O.band), this.tone(L.wall, t, 0.08, h), [0, K.rock, 0, h]); break;
        case 'plat': G.near.rock(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, opt(O.plat), this.tone(L.plat, t, 0.06, h), [0, K.rock, 0, h]); break;
        default: {
          G.near.rock(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, opt(b.wild || b.scenery ? O.wild : O.wall), this.tone(L.wall, t, 0.08, h), [0, K.rock, 0, h]);
          // a column under a slab swells to meet it, as if the slab were the column's own head
          if (b.stem) {
            let P = null;
            for (const o of lvl.world.query(b.x0, b.y1 - 0.02, b.z0, b.x1, b.y1 + 0.05, b.z1, this._q)) if (o.kind === 'plat' && Math.abs(o.y0 - b.y1) < 0.02) P = o;
            if (P && (b.x0 - P.x0 > 0.15 || P.x1 - b.x1 > 0.15 || b.z0 - P.z0 > 0.15 || P.z1 - b.z1 > 0.15)) {
              // narrower than its slab: it tapers out to the slab in a few weathered steps
              const hh = clamp(Math.max(b.x0 - P.x0, P.x1 - b.x1, b.z0 - P.z0, P.z1 - b.z1) * 2.2, 0.8, 3.2), n = 3;
              for (let k = 0; k < n; k++) {
                const f = 0.06 + (k / n) * 0.94, ya = P.y0 - hh * ((k + 1) / n), yb = P.y0 - hh * (k / n) + (k ? 0.02 : 0.01);
                G.near.rock(lerp(P.x0 + 0.04, b.x0, f), ya, lerp(P.z0 + 0.04, b.z0, f), lerp(P.x1 - 0.04, b.x1, f), yb, lerp(P.z1 - 0.04, b.z1, f), O.corbel, this.tone(L.wall, t, 0.08, h), [0, K.rock, 0, h]);
              }
            }
          }
        }
      }
    }

    // ground cover: tufts on whatever faces the sky, kept off the middle of landings where feet go
    grassSpots(boxes, L, W, seed) {
      const dens = clamp((L.moss || 0) * 1.1 + 0.08, 0, 1) * (1 - (L.snow || 0)) * this.q.grass, out = [];
      if (dens < 0.02) return out;
      const r = new PA.RNG(seed ^ 0x6a55);
      for (const b of boxes) {
        if (b.dead || b.thin) continue;
        const wild = b.kind === 'wall' && (b.wild || b.scenery) && !b.stem, plat = b.kind === 'plat';
        if (!wild && !plat) continue;
        const w = b.x1 - b.x0, d = b.z1 - b.z0;
        if (w < 0.6 || d < 0.6) continue;
        const n = Math.round(w * d * dens * (plat ? 0.9 : 2.2) * r.range(0.5, 1.5));
        for (let k = 0; k < n && out.length < 3600; k++) {
          let x = r.range(b.x0 + 0.15, b.x1 - 0.15), z = r.range(b.z0 + 0.15, b.z1 - 0.15);
          if (plat) { const e = r.int(0, 3), in_ = r.range(0.15, 0.6); if (e === 0) x = b.x0 + in_; else if (e === 1) x = b.x1 - in_; else if (e === 2) z = b.z0 + in_; else z = b.z1 - in_; }
          if (W.blocked(x - 0.06, b.y1 + 0.01, z - 0.06, x + 0.06, b.y1 + 0.45, z + 0.06)) continue;
          out.push({ x, y: b.y1, z, s: r.range(0.22, 0.5) * (wild ? 1.2 : 0.9) });
        }
      }
      return out;
    }

    // ------------------------------------------------------------------ the voxel mountain
    // the whole mountain, coarse, for everything beyond the tiles that are standing: hidden tile by tile as they are built
    // It is drawn first on a coarse grid, at once, and then again on a fine one, a few milliseconds a frame (tickFar).
    setTerrain(T) {
      if (this.far) { this.scene.remove(this.far); this.far.geometry.dispose(); }
      if (this.lands) { this.scene.remove(this.lands); this.lands.geometry.dispose(); this.lands = null; }
      this.T = T;
      if ((T.era || null) !== MERA) { MERA = T.era || null; MC = null; }
      PA.Rock.placeMountain(this.U, T);
      // (roughly at once, then finer and finer a little each frame: tickFar)
      // (16 m apart where that was kept from another day, region.js; else 48 m apart, which costs next to nothing, and
      // the 16 with the rest)
      const first = T.far16 ? 16 : 48, it = this.farGeo(T, first);
      let r; while (!(r = it.next()).done);
      this.farMesh(r.value);
      this.farNext = first === 16 ? [8, 4] : [16, 8, 4]; this.farJob = this.farGeo(T, this.farNext.shift());
    }
    // carry on with the fine far mountain for up to ms milliseconds; swap it in when done
    tickFar(ms) {
      if (!this.farJob) return;
      const t0 = performance.now();
      while (performance.now() - t0 < ms) {
        const r = this.farJob.next();
        if (r.done) { const old = this.far.geometry; this.far.geometry = r.value; old.dispose(); this.farJob = this.farNext && this.farNext.length ? this.farGeo(this.T, this.farNext.shift()) : null; return; }
      }
    }
    *farGeo(T, step) {
      const half = T.farHalf || 480, n = Math.floor((2 * half) / step) + 1, F = { x0: T.summit.x - half, z0: T.summit.z - half, step, n, h: new Float32Array(n * n) }, K = PA.Rock.K;
      // (the roughest is had already where the region laid the terrain out: region.js)
      if (step === 16 && T.far16 && T.far16.length === n * n) F.h.set(T.far16);
      else for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) { F.h[j * n + i] = T.height(F.x0 + i * step, F.z0 + j * step); if ((i & 3) === 3) yield; } }
      // (kept for another day: snap.js)
      if (step === 16 && !T.far16) T.far16 = F.h.slice();
      const pos = new Float32Array(n * n * 3), nrm = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), misc = new Float32Array(n * n * 4), idx = [];
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const k = j * n + i, x = F.x0 + i * F.step, z = F.z0 + j * F.step, y = F.h[k];
        const hx = (F.h[j * n + Math.min(n - 1, i + 1)] - F.h[j * n + Math.max(0, i - 1)]) / (2 * F.step), hz = (F.h[Math.min(n - 1, j + 1) * n + i] - F.h[Math.max(0, j - 1) * n + i]) / (2 * F.step);
        const nl = Math.hypot(hx, 1, hz), up = 1 / nl;
        pos.set([x, y, z], k * 3); nrm.set([-hx / nl, up, -hz / nl], k * 3);
        // gentle slopes are earth, as the benches near the climber are; steep ones rock
        col.set([1, 1, 1], k * 3); misc.set([0, K.far, 1 - smoothstep(0.6, 1.3, Math.hypot(hx, hz)), 0.5], k * 4);
        if (i === n - 1 && (j & 3) === 3) yield;
      }
      for (let j = 0; j + 1 < n; j++) { for (let i = 0; i + 1 < n; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d); } if ((j & 7) === 7) yield; }
      yield;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aMisc', new THREE.BufferAttribute(misc, 4));
      g.setIndex(new THREE.Uint32BufferAttribute(idx, 1));
      return g;
    }
    farMesh(g) {
      // which tiles are built, one texel each
      const T = this.T, half = T.farHalf || 480, TILE = PA.Terrain.TILE, mt = Math.ceil((2 * half + 4) / TILE) + 2, mx0 = Math.floor((T.summit.x - half) / TILE) - 1, mz0 = Math.floor((T.summit.z - half) / TILE) - 1;
      const data = new Uint8Array(mt * mt * 4), tex = new THREE.DataTexture(data, mt, mt, THREE.RGBAFormat);
      tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
      this.mask = { data, tex, mt, mx0, mz0 };
      const m = (this.far = new THREE.Mesh(g, this.farMat(false)));
      m.receiveShadow = true; m.frustumCulled = false;
      this.scene.add(m);
      this.setLands(T);
    }
    // the far material: what stands in for a tile is not drawn once the tile is built. land: for the landmark layer
    // (aLand 1: a landmark, handed over with its tiles; 2 + k: tower section k, not drawn where the tower stands as boxes)
    // (ring: the far ground nearer the climber, addRing; the far mountain itself is not drawn where that stands either:
    // the mask's green)
    farMat(land, ring) {
      const mat = PA.Rock.stoneMaterial(this.U), ob = mat.onBeforeCompile, M = this.mask, TILE = PA.Terrain.TILE;
      // (load speed) The far mountain, the far ground near the climber and the landmarks are one program: what differs
      // between them is in uniforms, so only one is built. uMaskG: whether the mask's green (where the ring stands) hides
      // the far mountain too; uLandOn: whether the geometry has aLand (without it aLand is not read, vLand is 0: an attribute
      // the geometry does not have reads whatever was last set at its index).
      const T = 'texture2D(uMask, (vWP.xz - uMaskO) / uMaskS)', built = `max(${T}.r, ${T}.g * uMaskG) > 0.5`;
      mat.onBeforeCompile = (sh) => {
        ob(sh);
        sh.uniforms.uMask = { value: M.tex }; sh.uniforms.uMaskO = { value: new THREE.Vector2(M.mx0 * TILE, M.mz0 * TILE) }; sh.uniforms.uMaskS = { value: M.mt * TILE };
        sh.uniforms.uMaskG = { value: land || ring ? 0 : 1 }; sh.uniforms.uLandOn = { value: land ? 1 : 0 };
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLand; varying float vLand; uniform float uLandOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLand = uLandOn > 0.5 ? aLand : 0.0;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMask; uniform vec2 uMaskO; uniform float uMaskS, uMaskG; varying float vLand; uniform float uLandFog, uTowerLo, uTowerHi;')
          .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (' + `vLand < 1.5 ? ${built} : (vWP.y >= uTowerLo && vWP.y <= uTowerHi)` + ') discard;');
      };
      mat.defines.PA_LAND = '';
      mat.customProgramCacheKey = () => 'pa-stone-far';
      return mat;
    }
    // The far ground in a square near the climber (region.js ring: heights R.step apart, one sample more all round than
    // is drawn), in place of the far mountain's coarser ground there, with a skirt down its sides so no gap shows
    // against what lies beside it.
    addRing(R) {
      this.removeRing(R);
      const M = this.mask;
      if (!M) return;
      const n = R.n, m = n - 2, h = R.h, st = R.step, K = PA.Rock.K;
      let top = -1e9;
      for (let k = 0; k < h.length; k++) if (h[k] > top) top = h[k];
      // (all under the sea: the far mountain's floor will do)
      if (top < -1) return;
      PA.Rock.setThree(THREE);
      const nv = m * m + 4 * m, pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), col = new Float32Array(nv * 3).fill(1), misc = new Float32Array(nv * 4), idx = [];
      const put = (k, x, y, z, nx, ny, nz, e) => { pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z; nrm[k * 3] = nx; nrm[k * 3 + 1] = ny; nrm[k * 3 + 2] = nz; misc[k * 4 + 1] = K.far; misc[k * 4 + 2] = e; misc[k * 4 + 3] = 0.5; };
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
        const g = (j + 1) * n + i + 1, hx = (h[g + 1] - h[g - 1]) / (2 * st), hz = (h[g + n] - h[g - n]) / (2 * st), nl = Math.hypot(hx, 1, hz);
        put(j * m + i, R.x0 + (i + 1) * st, h[g], R.z0 + (j + 1) * st, -hx / nl, 1 / nl, -hz / nl, 1 - smoothstep(0.6, 1.3, Math.hypot(hx, hz)));
      }
      for (let j = 0; j + 1 < m; j++) for (let i = 0; i + 1 < m; i++) { const a = j * m + i, b = a + 1, c = a + m, d = c + 1; idx.push(a, c, b, b, c, d); }
      // the skirt: each edge's points again, a few metres down
      const edge = (e, k) => (e === 0 ? k : e === 1 ? (m - 1) * m + k : e === 2 ? k * m : k * m + m - 1);
      for (let e = 0; e < 4; e++) for (let k = 0; k < m; k++) {
        const a = edge(e, k), s = m * m + e * m + k;
        put(s, pos[a * 3], pos[a * 3 + 1] - 6, pos[a * 3 + 2], nrm[a * 3], nrm[a * 3 + 1], nrm[a * 3 + 2], misc[a * 4 + 2]);
        if (k + 1 < m) { const b = edge(e, k + 1), t = s + 1; idx.push(a, b, s, b, t, s, a, s, b, b, s, t); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aMisc', new THREE.BufferAttribute(misc, 4));
      g.setIndex(new THREE.Uint32BufferAttribute(idx, 1));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, this.ringMat || (this.ringMat = this.farMat(false, true)));
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      (this.rings || (this.rings = new Map())).set(R.key, mesh);
      this.markRing(R, true);
    }
    removeRing(R) {
      const mesh = this.rings && this.rings.get(R.key);
      if (!mesh) return;
      this.rings.delete(R.key);
      this.scene.remove(mesh); mesh.geometry.dispose();
      this.markRing(R, false);
    }
    markRing(R, on) {
      const M = this.mask, TILE = PA.Terrain.TILE, k = R.size / TILE, i0 = Math.round((R.x0 + R.step) / TILE) - M.mx0, j0 = Math.round((R.z0 + R.step) / TILE) - M.mz0;
      for (let j = j0; j < j0 + k; j++) for (let i = i0; i < i0 + k; i++) if (i >= 0 && j >= 0 && i < M.mt && j < M.mt) M.data[(j * M.mt + i) * 4 + 1] = on ? 255 : 0;
      M.tex.needsUpdate = true;
    }
    markTile(lvl, on) {
      const M = this.mask;
      if (!M || !lvl.tile) return;
      const i = lvl.tx - M.mx0, j = lvl.tz - M.mz0;
      if (i < 0 || j < 0 || i >= M.mt || j >= M.mt) return;
      M.data[(j * M.mt + i) * 4] = on ? 255 : 0; M.tex.needsUpdate = true;
    }

    *buildTile(rec, ver) {
      const lvl = rec.lvl, L = lvl.place.look, U = this.U, K = PA.Rock.K, Life = PA.Life, T = this.T, M = lvl.mesh, n = M.shade.length;
      PA.Rock.setThree(THREE);
      const col = new Float32Array(n * 3), misc = new Float32Array(n * 4), nrm = new Float32Array(M.nrm);
      const plat = LIN(L.plat), stone = STONE_SHADES.map(([v, s]) => shade(plat, v, s)), white = [1, 1, 1];
      for (let i = 0; i < n; i++) {
        const mt = M.mat ? M.mat[i] : 0, sh = M.shade[i];
        // the mountain's own rock (painted by the shader from where it is), or cut stone (its tone chosen by whoever built there)
        const mc = mt >= 12 ? matCol(mt) : null, base = mc ? mc.c : mt >= 2 ? stone[(mt - 2) & 7] : mt === 1 ? stone[(lvl.tx * 3 + lvl.tz) & 7] : white;
        col[i * 3] = base[0] * sh; col[i * 3 + 1] = base[1] * sh; col[i * 3 + 2] = base[2] * sh;
        // (a soft face of earth, terrain.js hillsInk: aMisc.x 0.5, which the ink leaves be)
        if (M.soft && M.soft[i] && !mt) misc[i * 4] = 0.5;
        misc[i * 4 + 1] = mc ? mc.k : mt ? K.stone : K.rock; misc[i * 4 + 2] = M.earth ? M.earth[i] / 255 : 0; misc[i * 4 + 3] = 2 + sh; // above 2: how open the corner is
        if ((i & 4095) === 4095) yield;
      }
      // Negative chalk marks a small projection that needs reflected light in
      // Ghostlight. Its geometry otherwise shares the rock's material.
      if (M.nubRanges) for (let j = 0; j < M.nubRanges.length; j += 2) {
        for (let i = M.nubRanges[j]; i < M.nubRanges[j + 1]; i++) misc[i * 4] = -1;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(M.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aMisc', new THREE.BufferAttribute(misc, 4));
      // (which stretch the rock is painted as, where the world says: paPal)
      if (M.paint) g.setAttribute('aPaint', new THREE.BufferAttribute(M.paint, 1));
      yield;
      // the edges blunted, as far as the style asks (uBevel)
      // (worked out already where the tile was grown by a worker, stream.js)
      g.setAttribute('aBevel', new THREE.BufferAttribute(M.bevel || (yield* PA.Rock.bevelIt(M.pos, M.nrm, 0.1, 0.025)), 3));
      g.computeBoundingSphere();
      const mat = PA.Rock.stoneMaterial(U, !!M.paint), group = new THREE.Group();
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      group.add(mesh);
      yield;
      // tufts on what faces the sky
      const dens = clamp((L.moss || 0) * 1.1 + 0.08, 0, 1) * (1 - (L.snow || 0)) * this.q.grass, spots = [], tops = lvl.tops, r = new PA.RNG(lvl.seed ^ 0x6a55);
      if (dens > 0.02) for (let i = 0; i < tops.length && spots.length < 2400; i += 4) {
        if (tops[i + 1] < 0.4 || !r.chance(dens * tops[i + 3] * 1.6)) continue;
        spots.push({ x: tops[i] + r.range(-0.15, 0.15), y: tops[i + 1], z: tops[i + 2] + r.range(-0.15, 0.15), s: r.range(0.22, 0.5) });
      }
      yield;
      // what was built or grew besides the rock: bars, rungs, timbers, trunks and branches
      const extras = lvl.boxes.filter((b) => b.extra && !b.dead && b.kind !== 'nub'); // nubs are drawn with the rock
      if (extras.length) {
        const G = { near: new PA.Rock.Geo() }, bark = this.tone(L.trim, -0.3, 0, 0.4), iron = [0.05, 0.045, 0.04];
        let ne = 0;
        for (const b of extras) {
          if (!(++ne & 31)) yield;
          const begin = G.near.m.length;
          const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, h = PA.Rock.h3(Math.round(b.x0 * 7), Math.round(b.y0 * 7), Math.round(b.z0 * 7));
          if (b.kind === 'trunk') G.near.pole([cx, b.y0, cz], [cx, b.y1, cz], (b.x1 - b.x0) / 2, bark, [0, K.wood, 1, h]);
          else if (b.kind === 'branch') {
            const cy = (b.y0 + b.y1) / 2, r = (b.y1 - b.y0) / 2, alongX = b.x1 - b.x0 > b.z1 - b.z0;
            G.near.pole(alongX ? [b.x0, cy, cz] : [cx, cy, b.z0], alongX ? [b.x1, cy + 0.08, cz] : [cx, cy + 0.08, b.z1], r, bark, [0, K.wood, alongX ? 0 : 2, h]);
          } else if (b.kind === 'rung') G.near.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, iron, [0, K.rope, b.x1 - b.x0 > b.z1 - b.z0 ? 0 : 2, h]);
          else this.boxGeo(b, G, lvl, L);
          if (b.thin) for (let i = begin; i < G.near.m.length; i += 4) {
            const kind = G.near.m[i + 1];
            if (kind !== K.glass && kind !== K.hold) G.near.m[i] = -1;
          }
        }
        yield;
        if (G.near.nv) { const m = G.near.build(mat); m.castShadow = true; m.receiveShadow = true; group.add(m); }
        yield;
      }
      // what people left lying about, and what they keep burning
      const bag = { trees: [], flags: [], bridges: [], falls: [], walkers: [], fires: [], smokes: [], halos: [], lights: [] }, PG = { near: new PA.Rock.Geo() };
      this.dress(lvl.props, PG, L, lvl.seed, bag);
      yield;
      if (PG.near.nv) { const m = PG.near.build(mat); m.castShadow = true; m.receiveShadow = true; group.add(m); }
      const add = (o) => { if (o) group.add(o); };
      yield;
      add(Life.grass(spots, L, U));
      yield;
      add(Life.trees(bag.trees, U));
      yield;
      add(Life.flags(bag.flags, U));
      add(Life.flames(bag.fires, U));
      add(Life.smoke(bag.smokes, U));
      add(this.haloPoints(bag.halos));
      const travelers = [];
      for (const p of bag.walkers) { const tr = new Life.Traveler(p, U); travelers.push(tr); group.add(tr.root); }
      if ((lvl.tx + 2 * lvl.tz) % 7 === 0) add(Life.birds(lvl, U));
      yield;
      if (rec.dead || rec.ver !== ver) { this.disposeTree(group); return; }
      if (rec.group) { this.scene.remove(rec.group); this.disposeTree(rec.group); }
      this.stoneShadows(group);
      rec.group = group; rec.travelers = travelers; rec.mat = mat;
      rec.lights = bag.lights.map((l) => ({ x: l.x, y: l.y, z: l.z, c: new THREE.Color(l.c[0], l.c[1], l.c[2]), k: l.k, d: 0 }));
      rec.box = { x0: lvl.bounds.x0, x1: lvl.bounds.x1, z0: lvl.bounds.z0, z1: lvl.bounds.z1, y0: lvl.bounds.y0, y1: lvl.bounds.y1 };
      this.scene.add(group);
      this.markTile(lvl, true);
      this.r.shadowMap.needsUpdate = true;
    }

    *buildChunk(rec, ver) {
      if (rec.lvl.mesh) { yield* this.buildTile(rec, ver); return; }
      const lvl = rec.lvl, L = lvl.place.look, U = this.U, W = lvl.world, K = PA.Rock.K, Life = PA.Life, Geo = PA.Rock.Geo;
      PA.Rock.setThree(THREE);
      const G = { near: new Geo(), nfar: new Geo(), far: new Geo() };
      const boxes = lvl.boxes.filter((b) => !b.dead);
      let n = 0;
      for (const b of boxes) { this.boxGeo(b, G, lvl, L); if ((++n & 7) === 0) yield; }

      // what people built and keep: lanterns, beacons, fires
      const halos = [], fires = [], smokes = [], lights = [], iron = [0.05, 0.045, 0.04];
      for (const ln of lvl.lanterns) {
        if (ln.road === 'hidden') continue;
        const c = LIN((PA.EXIT[ln.road] || PA.EXIT.low).color);
        G.near.box(ln.x - 0.07, ln.y - 0.1, ln.z - 0.07, ln.x + 0.07, ln.y + 0.1, ln.z + 0.07, c, [6, K.glass, 0, 0]);
        G.near.box(ln.x - 0.1, ln.y + 0.1, ln.z - 0.1, ln.x + 0.1, ln.y + 0.13, ln.z + 0.1, iron, [0, K.rope, 0, 0]);
        G.near.box(ln.x - 0.1, ln.y - 0.13, ln.z - 0.1, ln.x + 0.1, ln.y - 0.1, ln.z + 0.1, iron, [0, K.rope, 0, 0]);
        halos.push({ x: ln.x, y: ln.y, z: ln.z, c: c.map((v) => v * 1.2), s: 1.3 });
        lights.push({ x: ln.x, y: ln.y, z: ln.z, c, k: 1 });
      }
      const brazier = (x, y, z, s) => this.brazier(G, L, x, y, z, s);
      for (const g of lvl.gates) {
        if (g.lamp || !g.beacon || g.road === 'hidden' || !g.dest) continue;
        const b = g.beacon, y = brazier(b.x, b.y, b.z, 1), c = LIN((PA.EXIT[g.road] || PA.EXIT.low).color);
        fires.push({ x: b.x, y, z: b.z, col: [3.2, 1.7, 0.6], size: 1.1 });
        smokes.push({ x: b.x, y: y + 0.6, z: b.z, h: 42, w: 1.4, col: g.road === 'high' ? [0.75, 0.85, 1.0] : [1.0, 0.86, 0.62] });
        halos.push({ x: b.x, y: y + 0.4, z: b.z, c: [2.4, 1.4, 0.6], s: 4 });
        lights.push({ x: b.x, y: y + 0.6, z: b.z, c: [1, 0.62, 0.3], k: 2.2, cool: c });
      }
      if (lvl.lamp) {
        const p = lvl.lamp, y = brazier(p.x, p.y - 2.2, p.z, 2.2);
        fires.push({ x: p.x, y, z: p.z, col: [3.6, 2.0, 0.8], size: 3.4 });
        smokes.push({ x: p.x, y: y + 1.6, z: p.z, h: 70, w: 2.6, col: [1.0, 0.85, 0.6] });
        halos.push({ x: p.x, y: y + 1.2, z: p.z, c: [3.0, 2.0, 1.0], s: 14 });
        lights.push({ x: p.x, y: y + 1.5, z: p.z, c: [1, 0.7, 0.4], k: 8 });
      }
      yield;

      // what grows and stands on the rock
      const props = lvl.props.slice();
      for (const p of lvl.pieces) if (p.alive) for (const q of p.props) if (!(q.other && !q.other.alive)) props.push(q);
      const bag = { trees: [], flags: [], bridges: [], falls: [], walkers: [], fires, smokes, halos, lights };
      this.dress(props, G, L, lvl.seed, bag);
      const { trees, flags, bridges, falls, walkers } = bag;
      yield;


      const mat = PA.Rock.stoneMaterial(U);
      const group = new THREE.Group();
      if (G.near.nv) { const nm = G.near.build(mat); nm.castShadow = true; nm.receiveShadow = true; group.add(nm); }
      yield;
      if (G.nfar.nv) { const m = G.nfar.build(mat); m.castShadow = true; m.receiveShadow = true; group.add(m); }
      if (G.far.nv) { const m = G.far.build(mat); m.receiveShadow = true; group.add(m); }
      yield;
      const add = (o) => { if (o) group.add(o); };
      add(Life.trees(trees, U));
      add(Life.grass(this.grassSpots(boxes, L, W, lvl.seed), L, U));
      yield;
      add(Life.flags(flags, U));
      if (bridges.length) { const bg = new Geo(); add(Life.bridges(bridges, bg, this.tone(L.trim, 0, 0, 0.5), K, U)); if (bg.nv) { const m = bg.build(mat); m.castShadow = true; m.receiveShadow = true; group.add(m); } }
      add(Life.falls(falls, U));
      add(Life.flames(fires, U));
      add(Life.smoke(smokes, U));
      add(Life.birds(lvl, U));
      add(this.haloPoints(halos));
      const travelers = [];
      for (const p of walkers) { const tr = new Life.Traveler(p, U); travelers.push(tr); group.add(tr.root); }
      yield;

      if (rec.dead || rec.ver !== ver) { this.disposeTree(group); return; }
      if (rec.group) { this.scene.remove(rec.group); this.disposeTree(rec.group); }
      this.stoneShadows(group);
      rec.group = group; rec.travelers = travelers; rec.mat = mat;
      rec.lights = lights.map((l) => ({ x: l.x, y: l.y, z: l.z, c: new THREE.Color(l.c[0], l.c[1], l.c[2]), k: l.k, d: 0 }));
      rec.box = { x0: lvl.bounds.x0, x1: lvl.bounds.x1, z0: lvl.bounds.z0, z1: lvl.bounds.z1, y0: lvl.bounds.y0, y1: lvl.bounds.y1 };
      this.scene.add(group);
      this.r.shadowMap.needsUpdate = true;
    }

    brazier(G, L, x, y, z, s) {
      G.near.rock(x - 0.4 * s, y, z - 0.4 * s, x + 0.4 * s, y + 0.32 * s, z + 0.4 * s, O.gate, this.tone(L.plat, -0.6, 0.2, 0.5), [0, PA.Rock.K.stone, 0, 0]);
      return y + 0.32 * s;
    }

    // what stands about on the rock: geometry into G.near, and the rest sorted into bag (trees, flags, bridges, falls,
    // walkers, fires, smokes, halos, lights) for the caller to draw
    dress(props, G, L, seed, bag) {
      const K = PA.Rock.K, rr = new PA.RNG(seed ^ 0x77), iron = [0.05, 0.045, 0.04], warm = [1.0, 0.62, 0.28];
      for (const p of props) {
        switch (p.type) {
          case 'tree': if (p.veg && p.veg !== 'none') bag.trees.push(p); break;
          case 'flags': bag.flags.push(p); break;
          case 'bridge': bag.bridges.push(p); break;
          case 'fall': bag.falls.push(p); break;
          case 'traveler': bag.walkers.push(p); break;
          case 'camp': {
            for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2, x = p.x + Math.cos(a) * 0.42, z = p.z + Math.sin(a) * 0.42, s = rr.range(0.08, 0.13); G.near.rock(x - s, p.y - 0.02, z - s, x + s, p.y + s * 1.1, z + s, O.band, this.tone(L.wall, -0.5, 0.2, 0.3), [0, K.rock, 0, 0]); }
            bag.fires.push({ x: p.x, y: p.y, z: p.z, col: [3.0, 1.5, 0.5], size: 0.5 });
            bag.smokes.push({ x: p.x, y: p.y + 0.4, z: p.z, h: 14, w: 0.35, col: [0.8, 0.78, 0.72] });
            bag.lights.push({ x: p.x, y: p.y + 0.4, z: p.z, c: [1, 0.55, 0.25], k: 0.8 });
            break;
          }
          // a fire kept burning on something built: seen from anywhere on the mountain, its smoke from further still
          case 'beacon': {
            const s = p.s || 1, y = this.brazier(G, L, p.x, p.y, p.z, s);
            bag.fires.push({ x: p.x, y, z: p.z, col: [3.2, 1.7, 0.6], size: 1.2 * s });
            bag.smokes.push({ x: p.x, y: y + 0.6, z: p.z, h: p.h || 42, w: 1.4, col: [1.0, 0.86, 0.62] });
            bag.halos.push({ x: p.x, y: y + 0.4, z: p.z, c: [2.4, 1.4, 0.6], s: 5 * s });
            bag.lights.push({ x: p.x, y: y + 0.6, z: p.z, c: [1, 0.62, 0.3], k: 2.2 });
            break;
          }
          // a lamp: hung from something, set in a cup, or a little one left burning before a shrine
          case 'lamp': {
            const r = p.small ? 0.035 : 0.09, h = p.small ? 0.05 : 0.13, y = p.y + h;
            G.near.box(p.x - r, y - h, p.z - r, p.x + r, y + h, p.z + r, warm, [6, K.glass, 0, 0]);
            if (!p.small) {
              G.near.box(p.x - r - 0.03, y + h, p.z - r - 0.03, p.x + r + 0.03, y + h + 0.04, p.z + r + 0.03, iron, [0, K.rope, 0, 0]);
              G.near.box(p.x - r - 0.03, y - h - 0.04, p.z - r - 0.03, p.x + r + 0.03, y - h, p.z + r + 0.03, iron, [0, K.rope, 0, 0]);
            } else G.near.box(p.x - r - 0.03, p.y, p.z - r - 0.03, p.x + r + 0.03, p.y + 0.03, p.z + r + 0.03, [0.45, 0.28, 0.16], [0, K.rope, 0, 0]);
            bag.halos.push({ x: p.x, y, z: p.z, c: [1.8, 1.15, 0.55], s: p.s || 1.3 });
            bag.lights.push({ x: p.x, y, z: p.z, c: [1, 0.66, 0.34], k: p.small ? 0.25 : 1 });
            break;
          }
          case 'smoke': bag.smokes.push({ x: p.x, y: p.y, z: p.z, h: p.h || 30, w: p.w || 0.5, col: [0.85, 0.82, 0.76] }); break;
          case 'bits': this.bits(p, G.near, L); break;
          case 'keel': {
            const w = p.x1 - p.x0, d = p.z1 - p.z0, dep = p.depth, o = Object.assign({}, O.keel, { deepRef: p.y - 100 });
            G.near.rock(p.x0 + w * 0.1, p.y - dep * 0.55, p.z0 + d * 0.1, p.x1 - w * 0.1, p.y, p.z1 - d * 0.1, o, this.tone(L.wall, 0.2, 0.08, 0.4), [0, K.rock, 0, 0]);
            G.near.rock(p.x0 + w * 0.28, p.y - dep, p.z0 + d * 0.3, p.x1 - w * 0.32, p.y - dep * 0.5, p.z1 - d * 0.26, o, this.tone(L.wall, -0.2, 0.08, 0.6), [0, K.rock, 0, 0]);
            break;
          }
          case 'aframe': {
            const wood = this.tone(L.trim, 0, 0, 0.5);
            // shear-legs: two rough poles lashed where they cross, splayed and leaning back a little
            const lean = 0.35, bx = p.x - p.fx * lean * (p.dir || 1), bz = p.z - p.fz * lean * (p.dir || 1);
            for (const s of [-1, 1]) G.near.pole([bx + p.ax * s * 0.8, p.foot - 0.1, bz + p.az * s * 0.8], [p.x - p.ax * s * 0.12, p.y + 0.28, p.z - p.az * s * 0.12], 0.05, wood, [0, K.wood, 1, 0]);
            break;
          }
        }
      }
    }

    // the small things people left (ruins.js Bits): wood, cloth, iron, clay, bone, rope, ash and stones
    bits(p, geo, L) {
      const K = PA.Rock.K, h = PA.Rock.h3(Math.round(p.x * 7), Math.round(p.y * 7), Math.round(p.z * 7));
      const CLOTH = [0x8a3a2a, 0x2e4a6a, 0x9a7a3a, 0x4a5a32], FADED = [0x8a7a6a, 0x7a8a92, 0x9a8a70, 0x8a7a80];
      const col = (m, i) => {
        switch (m) {
          case 'wood': return this.tone(L.trim, (i % 3) * 0.1 - 0.1, 1, 0.5);
          case 'cloth': return LIN(PA.hex(CLOTH[(Math.floor(h * 97) + i) & 3]));
          case 'cloth2': return LIN(PA.hex(FADED[(Math.floor(h * 97) + i) & 3]));
          case 'iron': return [0.05, 0.045, 0.04];
          case 'clay': return LIN(PA.hex(0xa0603a));
          case 'bone': return LIN(PA.hex(0xd8ceb2));
          case 'canvas': return LIN(PA.hex([0xe6dcc4, 0xddd2b8, 0xece4d0][i % 3]));
          case 'rope': return LIN(PA.hex(0x9a8660));
          case 'ash': return [0.11, 0.105, 0.1];
          case 'char': return [0.03, 0.026, 0.022];
          case 'dark': return this.tone(L.wall, -0.5, 0.2, 0.3);
          case 'leaf': return LIN(PA.hex([0x46602e, 0x56703a, 0x3c5428][i % 3]));
          case 'bronze': return LIN(PA.hex([0x5f8a74, 0x4e7a64, 0x6a947c][i % 3]));
          case 'bloom': return LIN(PA.hex([0xb0508a, 0x9a4a7a, 0xc0609a][i % 3]));
          default: return this.tone(L.wall, 0.15, 0.3, (i % 5) / 5);
        }
      };
      const kind = (m) => (m === 'wood' ? K.wood : m === 'dark' || m === 'stone' ? K.rock : K.rope);
      p.parts.forEach((q, i) => {
        const c = col(q.m, i);
        if (q.k === 'pole') {
          const a = [p.x + q.a[0], p.y + q.a[1], p.z + q.a[2]], b = [p.x + q.b[0], p.y + q.b[1], p.z + q.b[2]];
          const d = [Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2])], ax = d[1] >= d[0] && d[1] >= d[2] ? 1 : d[0] >= d[2] ? 0 : 2;
          geo.pole(a, b, q.r, c, [0, kind(q.m), ax, h]);
        } else if (q.k === 'box') geo.box(p.x + q.a[0], p.y + q.a[1], p.z + q.a[2], p.x + q.b[0], p.y + q.b[1], p.z + q.b[2], c, [0, kind(q.m), 0, h]);
        else if (q.k === 'rock') geo.rock(p.x + q.a[0], p.y + q.a[1] - 0.02, p.z + q.a[2], p.x + q.b[0], p.y + q.b[1], p.z + q.b[2], q.m === 'bone' ? O.keel : O.band, c, [0, kind(q.m), 0, h]);
        else if (q.k === 'sheet') {
          const U = q.u, V = q.v, W = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]], wl = Math.hypot(W[0], W[1], W[2]) || 1;
          geo.obox([p.x + q.c[0], p.y + q.c[1], p.z + q.c[2]], U, V, [W[0] / wl, W[1] / wl, W[2] / wl], q.hu, q.hv, q.t / 2, c, [0, kind(q.m), 0, h]);
        }
      });
    }

    // ------------------------------------------------------------------ the tower (tower.js): brick and iron
    towerBox(b, geo, h) {
      const K = PA.Rock.K, c = LIN(PA.hex(PA.Tower.colors(this.T && this.T.era)[b.mat] || 0x3b3936)), k = 0.9 + 0.2 * h, brick = b.mat === 'brick' || b.mat === 'soot' || b.mat === 'stone';
      geo.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, [c[0] * k, c[1] * k, c[2] * k], [b.mat === 'glass' ? 0.45 : 0, brick ? K.stone : b.mat === 'glass' ? K.glass : K.rope, 0, h]);
    }
    // the tower from afar, by section, in the landmark layer's material (its mist relief, and left out where the tower
    // stands as boxes, uTowerLo/Hi): each section clear, and again in haze for while it is still far over the climber
    setTower(TS) {
      for (const m of this.towerFar || []) { this.scene.remove(m); m.geometry.dispose(); }
      this.towerFar = [];
      if (!TS || !this.mask) return;
      PA.Rock.setThree(THREE);
      const mat = this.farMat(true), haze = LIN(PA.hex(0xd8d2c8));
      for (const part of TS.far()) for (const hz of part.haze ? [0, part.haze] : [0]) {
        const geo = new PA.Rock.Geo(), K = PA.Rock.K;
        for (const b of part.boxes) {
          const c = LIN(PA.hex(PA.Tower.colors(this.T && this.T.era)[b.mat] || 0x3b3936)), brick = b.mat === 'brick' || b.mat === 'soot' || b.mat === 'stone';
          geo.box(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, c.map((v, k) => lerp(v, haze[k], hz)), [b.mat === 'glass' ? 0.45 : 0, brick ? K.stone : b.mat === 'glass' ? K.glass : K.rope, 0, 0.5]);
        }
        if (!geo.nv) continue;
        const m = geo.build(mat);
        m.geometry.setAttribute('aLand', new THREE.Float32BufferAttribute(new Float32Array(m.geometry.attributes.position.count).fill(2 + part.sec), 1));
        m.visible = false; m.frustumCulled = false; m.userData.sec = part.sec; m.userData.haze = hz > 0; m.userData.both = part.haze > 0;
        this.scene.add(m); this.towerFar.push(m);
      }
    }
    showTower(TS, y) { for (const m of this.towerFar || []) { const v = TS.shown(m.userData.sec, y); m.visible = v === 'clear' ? !m.userData.haze : v === 'haze' ? m.userData.haze || !m.userData.both : false; } }

    // the waymarks and landmarks as they look from a long way off, until the rock round each is grown and they stand
    // there: one geometry, one draw
    setLands(T) {
      const was = this.lands;
      if (was) { this.scene.remove(was); was.geometry.dispose(); }
      this.lands = this.landGeo(T, this.farMat(true));
      if (this.lands) this.scene.add(this.lands);
      // (the new material takes up the program before the old lets it go, so the program is not built again)
      if (was) { if (this.lands) this.compileScene(); was.material.dispose(); }
    }
    landGeo(T, mat) {
      const geo = new PA.Rock.Geo(), K = PA.Rock.K, tag = [];
      const LEAF = { rs: 2.4, rt: 2.0, rb: 1.6, cell: 1.4, grow: 1e9, amp: 0.7, ampDeep: 0.7, deepLen: 1, topAmp: 0.5, freq: 0.35, yf: 1, oct: 2, flare: 0 };
      const mark = (v) => { while (tag.length < geo.nv) tag.push(v); };
      for (const m of T.marks || []) {
        if (!T.ruins) break;
        const P = T.ruins.plan(m), L = PA.PLACES[T.placeAt(m.x, m.y, m.z)].look, st = STONE_SHADES[m.tone & 7], stone = shade(LIN(L.plat), st[0], st[1]);
        for (const s of P.solids) {
          const [x0, y0, z0, x1, y1, z1] = s.a;
          if (s.m === 'leaf') geo.rock(x0, y0, z0, x1, y1, z1, LEAF, LIN(PA.hex(0x46602e)), [0, K.rope, 0, 0]);
          else if (s.m === 'wood') geo.box(x0, y0, z0, x1, y1, z1, LIN(PA.hex(0x4a3828)), [0, K.wood, 1, 0]);
          else geo.box(x0, y0, z0, x1, y1, z1, stone, [0, K.stone, 0, 0]);
        }
        mark(1);
      }
      const TN = PA.Land ? PA.Land.TONES : {};
      for (const L of T.landmarks || []) {
        for (const s of L.solids) geo.box(s.a[0], s.a[1], s.a[2], s.a[3], s.a[4], s.a[5], LIN(TN[s.m] || [0.3, 0.28, 0.26]), [0, K.stone, 0, 0]);
        mark(L.section === undefined ? 1 : 2 + L.section);
      }
      if (!geo.nv) return null;
      const mesh = geo.build(mat);
      mesh.geometry.setAttribute('aLand', new THREE.Float32BufferAttribute(tag, 1));
      return mesh;
    }

    haloPoints(list) {
      if (!list.length) return null;
      const p = [], c = [], s = [];
      for (const h of list) { p.push(h.x, h.y, h.z); c.push(h.c[0], h.c[1], h.c[2]); s.push(h.s); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aSize', new THREE.Float32BufferAttribute(s, 1));
      if (!this.haloMat) {
        this.haloMat = new THREE.ShaderMaterial(Object.assign({
          uniforms: { uScale: this.U.uPx, uTime: this.U.uTime, uGhost: this.U.uGhost }, fog: false,
          vertexShader: `attribute vec3 aCol; attribute float aSize; uniform float uScale, uTime, uGhost; varying vec3 vCol;
            void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float d = max(-mv.z, 0.05);
              float sz = aSize * uScale / d; gl_PointSize = clamp(sz, 2.0, 420.0);
              float fl = 0.88 + 0.12 * sin(uTime * 7.0 + position.x * 3.1 + position.z * 1.7) * sin(uTime * 3.3 + position.y);
              vCol = aCol * mix(vec3(1.),vec3(1.35,.50,.25),uGhost) * fl * min(1.0, sz / 2.0) * (0.3 + 0.7 * exp(-d * 0.012)); }`,
          fragmentShader: `varying vec3 vCol; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r2 = dot(p, p);
            float a = max(exp(-r2 * 5.0) - 0.0067, 0.0) * 0.55 + max(exp(-r2 * 60.0) - 1e-5, 0.0) * 0.6; gl_FragColor = vec4(vCol * a, 1.0); }`,
        }, ADD()));
        this.haloMat.userData.keep = true;
      }
      const pm = new THREE.Points(g, this.haloMat);
      pm.frustumCulled = false; pm.renderOrder = 6;
      return pm;
    }

    // a traveler turns and lifts a hand
    wave(prop) {
      for (const rec of this.chunks.values()) for (const t of rec.travelers) if (t.prop === prop) { t.wave = 2.4; return t; }
      return null;
    }

    // ------------------------------------------------------------------ frame
    // s: { dt, time, player, eye, yaw, pitch, alpha, fwd, handsVisible, first, hideHead, aim, distress, pulse, fade, fadeCol[3], ab, marks:[{x,y,z,cls}|null,…], flame, bloom }
    // eye: the climber's eye (the camera's place only when looking out through it); aim: where the look ray starts
    frame(s) {
      const r = this.r, U = this.U, cam = this.camera, pl = s.player, dt = s.dt;
      this.time = s.time; U.uTime.value = s.time;
      // (where the drawing has got to, for the watcher of stalls: stall.js)
      this.passN = 0;
      if (PA.Stall) PA.Stall.crumb('draw: building tile meshes (' + this.jobs.length + ' waiting)');
      this.pump(s.budget === undefined ? 5 : s.budget);
      if (PA.Stall) PA.Stall.crumb('draw: setting the scene up');
      if (this.tgt) {
        blend(this.cur, this.tgt, 1 - Math.exp(-dt / 2.6));
        this.applyLook();
        if (s.time - this.envAt > 2.5 && Math.abs(this.cur.horizon[0] - this.tgt.horizon[0]) + Math.abs(this.cur.sunI - this.tgt.sunI) * 0.1 > 0.004) this.makeEnv();
      }
      U.uFogY.value = cam.position.y;
      if (this.tower && this.tower.lo !== undefined) { U.uTowerLo.value = this.tower.lo; U.uTowerHi.value = this.tower.hi; }
      this.dome.position.copy(cam.position);
      this.skyU.uCam.value.copy(cam.position);
      U.uPx.value = this.H / (2 * Math.tan((cam.fov * Math.PI) / 360));

      // sun follows the climber, snapped to shadow texels
      {
        const L = U.uSunDir.value, rt = this._v.set(0, 1, 0).cross(L).normalize(), up = this._v2.copy(L).cross(rt).normalize();
        const texel = (this.shadowR * 2) / this.q.shadow, p = s.eye;
        const a = Math.round(p.dot(rt) / texel) * texel, b = Math.round(p.dot(up) / texel) * texel, c = p.dot(L);
        this.sun.target.position.set(0, 0, 0).addScaledVector(rt, a).addScaledVector(up, b).addScaledVector(L, c);
        this.sun.position.copy(this.sun.target.position).addScaledVector(L, 260);
        this.sun.target.updateMatrixWorld();
      }
      // a headlamp, once the light goes
      const on = s.flame === undefined ? 1 : s.flame > 0 ? 1 : 0;
      this.flame.position.set(s.eye.x - s.fwd.x * 0.25, s.eye.y + 0.2, s.eye.z - s.fwd.z * 0.25);
      this.flame.intensity = 2.2 * this.dark * on;

      // the nearest fires and lamps get real light; travelers near enough to see move
      const ex = s.eye.x, ey = s.eye.y, ez = s.eye.z, pick = [];
      for (const rec of this.chunks.values()) {
        if (!rec.group) continue;
        for (const l of rec.lights) {
          l.d = (l.x - ex) ** 2 + (l.y - ey) ** 2 + (l.z - ez) ** 2;
          let i = pick.length;
          while (i > 0 && pick[i - 1].d > l.d) i--;
          if (i < 5) { pick.splice(i, 0, l); if (pick.length > 5) pick.pop(); }
        }
        const b = rec.box, out = Math.max(b.x0 - ex, ex - b.x1, b.z0 - ez, ez - b.z1, 0);
        if (out < 90) for (const t of rec.travelers) t.update(dt, s.time, s.eye);
      }
      const d5 = pick.length === 5 ? Math.sqrt(pick[4].d) : 1e9;
      for (let i = 0; i < 4; i++) {
        const L = this.lights[i], l = pick[i];
        if (!l) { L.intensity = 0; continue; }
        const d = Math.sqrt(l.d);
        L.position.set(l.x, l.y, l.z); L.color.copy(l.c);
        L.intensity = (4 + 14 * this.dark + 7 * U.uGhost.value) * l.k * (0.9 + 0.1 * PA.noise1(s.time * 8 + i * 3)) * (1 - smoothstep(0.6, 1.0, d / d5)) * (1 - smoothstep(22, 32, d));
      }

      // the climber: the body first, then the arms from its shoulders
      const hc = { player: pl, eye: s.eye, yaw: s.yaw, pitch: s.pitch, bodyYaw: pl.bodyYaw, alpha: s.alpha, time: s.time, fwd: s.fwd, visible: s.handsVisible,
        first: s.first !== false, hideHead: s.hideHead, aim: s.aim || s.eye, body: this.body, feel: s.feel, cam: this.camera };
      this.body.update(dt, hc);
      this.hands.update(dt, hc);
      this.climbers.update(dt, s.time, pl.vel.y, pl.heave || 0);

      // grip markers
      for (let i = 0; i < 2; i++) {
        const m = this.marks[i], t = s.marks && s.marks[i], ud = m.userData;
        const target = t ? 1 : 0; ud.a += (target - ud.a) * (1 - Math.exp(-18 * dt));
        if (t) {
          // the span of the edge the fingers would cover, centred on the hold and kept on the edge
          const L = t.L, w = t.two ? HAND_W2 : HAND_W, at = L ? (L.alongZ ? t.z : t.x) : 0;
          let a0 = at - w / 2, a1 = at + w / 2;
          if (L) { if (a0 < L.lo) { a1 = Math.min(L.hi, a1 + L.lo - a0); a0 = L.lo; } if (a1 > L.hi) { a0 = Math.max(L.lo, a0 - (a1 - L.hi)); a1 = L.hi; } }
          const c = (a0 + a1) / 2, out = 0.004;
          m.position.set(L && !L.alongZ ? c : t.x, t.y + 0.002, L && L.alongZ ? c : t.z);
          m.position.x += (t.nx || 0) * out; m.position.z += (t.nz || 0) * out;
          ud.axis.set(L && L.alongZ ? 0 : 1, 0, L && L.alongZ ? 1 : 0); ud.len = Math.max(0.02, a1 - a0);
        }
        m.visible = ud.a > 0.01;
        if (!m.visible) ud.no = 0;
        else {
          // a press refused (the hold is across the other hand): the mark turns amber and blinks. Through the eye that is
          // all; from behind, where an edge is a few pixels across (and seen end on, fewer), it also swells to a size
          // that holds on screen, and turns to lie across the view
          ud.no += ((t && t.ask ? 1 : 0) - ud.no) * (1 - Math.exp(-(t && t.ask ? 30 : 8) * dt));
          const big = s.first === false ? ud.no : 0;
          // laid along the edge and turned about it to face the eye; the glow keeps a steady size on screen
          let ax = ud.axis;
          if (big > 0.001) {
            const rt = (this._v4 || (this._v4 = new THREE.Vector3())).setFromMatrixColumn(cam.matrixWorld, 0);
            if (rt.dot(ax) < 0) rt.negate();
            ax = rt.lerp(ud.axis, 1 - big).normalize();
          }
          const d = m.position.distanceTo(cam.position), v = this._v.copy(cam.position).sub(m.position).normalize();
          const up = this._v2.crossVectors(v, ax), ul = up.length();
          if (ul > 1e-4) {
            up.multiplyScalar(1 / ul);
            const nz = this._v3.crossVectors(ax, up);
            this._mm = this._mm || new THREE.Matrix4();
            this._mm.makeBasis(ax, up, nz); m.quaternion.setFromRotationMatrix(this._mm);
          }
          const len = Math.max(ud.len, d * 0.06 * big), g = d * (0.012 + 0.02 * big), U2 = ud.u;
          U2.uLen.value = len; U2.uG.value = g; U2.uCore.value = d * 0.0022 * (1 + 1.2 * big);
          U2.uCol.value.setRGB(1 - 0.4 * ud.no, 1 - 0.78 * ud.no, 1 - 0.96 * ud.no);
          m.scale.set(len + 2 * g, 2 * g, 1);
          ud.see += ((t && t.hid ? 0.35 : 1) - ud.see) * (1 - Math.exp(-12 * dt)); // (faint behind rock)
          let see = ud.see;
          if (t && t.ask) { const b = 0.5 + 0.5 * Math.cos(s.time * 16); see = big > 0 ? Math.max(see, 0.8) * (0.6 + 0.4 * b) : Math.min(see, 0.25 + 0.45 * b); } // (blinking)
          U2.uA.value = ud.a * see;
        }
      }

      // ---- render
      if (U.uGhost.value) {
        if (!this.pixel) this.pixel = new PA.Ghostlight(this, STYLES[this.style].pixelScale);
        this.pixel.render(this, pl);
      } else {
        r.setRenderTarget(this.rt);
        r.clear();
        r.render(this.scene, cam);
      }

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
      // light through the gaps
      let rays = 0;
      if (this.q.rays) {
        const sd = this._v.copy(U.uSunDir.value), f = this._v2.set(0, 0, -1).applyQuaternion(cam.quaternion), facing = sd.dot(f);
        if (facing > 0.15) {
          const sp = this._v3.copy(cam.position).addScaledVector(sd, 1000).project(cam);
          this.mRays.uniforms.tScene.value = this.rt.texture; this.mRays.uniforms.uSun.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
          this.mRays.uniforms.uAspect.value = cam.aspect; this.mRays.uniforms.uAmt.value = 1;
          this.pass(this.mRays, this.rtRays);
          rays = smoothstep(0.15, 0.5, facing) * (U.uGhost.value ? 0.14 : 0.5);
        }
      }
      const F = this.mFinal.uniforms;
      F.tDepth.value = this.rt.depthTexture; F.uTexel.value.set(1 / this.W, 1 / this.H); F.uS.value = this.H / 720; F.uNear.value = cam.near; F.uFar.value = cam.far;
      F.uFocal.value = this.H / (2 * Math.tan(cam.fov * Math.PI / 360)); F.uCamW.value.copy(cam.matrixWorld); F.uHazeK.value = U.uFogA.value * 0.62; if (this.cur) { F.uRelief.value = this.cur.relief; F.uInkBoost.value = this.cur.inkBoost; }
      F.tScene.value = this.rt.texture; F.tBloom.value = this.bu[0].texture; F.tRays.value = this.rtRays.texture; F.uRays.value = rays;
      F.uBloom.value = (s.bloom === undefined ? 1 : s.bloom) * 0.08; F.uExposure.value = this.exposure; F.uGrade.value.copy(this.grade); F.uTime.value = s.time;
      F.uCold.value = s.cold || 0; F.uDistress.value = s.distress || 0; F.uPulse.value = s.pulse || 0; F.uFade.value = s.fade || 0; F.uAb.value = (s.ab || 0) + (s.distress || 0) * 0.02;
      if (s.fadeCol) F.uFadeCol.value.setRGB(s.fadeCol[0], s.fadeCol[1], s.fadeCol[2]);
      this.pass(this.mFinal, s.output || null);
    }

    pass(mat, target) {
      this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.pscene, this.pcam);
      if (!target) this.shown++;
    }

    // ---- the programs, made before they are drawn (load speed)
    // A program costs the most the first time it is used: a GPU builds it when it is linked and the page waits for it
    // at its first use; SwiftShader (headless Chromium) builds it again at its first draw, seconds for the rock's. So
    // what a frame will draw is made beforehand, one program a frame, while the title is up (R.tick, from game.js), and
    // the page answers between them. Where the GPU builds programs alongside the page (KHR_parallel_shader_compile)
    // they are all asked for at once and only looked at each frame.
    // prepare(top, camera, target, urgent): every program under top, with top's own lights, for the target it will be
    // drawn into (null: the screen). Resolves when each has been linked and drawn once (or, alongside, built).
    // urgent: before what is queued already. R.covered: nothing of the 3D is drawn (game.js; something covers the
    // canvas), only the programs made. R.compiling: the scene's own are not all made yet.
    prepare(top, camera, target, urgent) {
      const items = [], seen = new Set();
      top.traverse((o) => {
        if (!(o.isMesh || o.isPoints || o.isLine) || !o.material) return;
        for (const m of [].concat(o.material)) {
          const k = m.uuid + (o.isSkinnedMesh ? 's' : '') + (o.morphTargetInfluences ? 'm' : '') + (o.isInstancedMesh ? 'i' : '') + (o.isPoints ? 'p' : o.isLine ? 'l' : '');
          if (!seen.has(k)) { seen.add(k); items.push(o); }
        }
      });
      return new Promise((done) => { const job = { top, camera, target: target || null, items, done, linked: null }; if (urgent) this.pq.unshift(job); else this.pq.push(job); });
    }
    get pending() { return this.pq.reduce((n, j) => n + (j.linked && this.par ? j.linked.size : j.items.length), 0); }
    // (the title is gone: what is not the scene's is let go of)
    sceneOnly() { if (this.pq.some((j) => j.top !== this.scene)) this.pq = this.pq.filter((j) => j.top === this.scene || (j.done(), false)); }
    tick() {
      const job = this.pq[0];
      if (!job) return;
      const r = this.r, par = this.par;
      if (!job.linked) {
        // (all linked at once: a link does not stop the page, only a program's first use does)
        const was = r.getRenderTarget();
        r.setRenderTarget(job.target);
        try { job.linked = r.compile(job.top, job.camera) || new Set(); } finally { r.setRenderTarget(was); }
        // (one object for each program: the rock's tiles each have a material of their own, and share a program)
        const progs = new Set();
        job.items = job.items.filter((o) => {
          let fresh = false;
          for (const m of [].concat(o.material)) {
            const pr = r.properties.get(m).currentProgram, k = (pr ? pr.id : m.uuid) + (o.isSkinnedMesh ? 's' : '') + (o.morphTargetInfluences ? 'm' : '') + (o.isInstancedMesh ? 'i' : '');
            if (!progs.has(k)) { progs.add(k); fresh = true; }
          }
          return fresh;
        });
        // (the rock's last: by far the longest to build, so what comes before it, the page's answers to a click among
        // them, waits behind the small ones only)
        const rock = (o) => ([].concat(o.material).some((m) => m.defines && 'PA_STONE' in m.defines) ? 1 : 0);
        job.items.sort((a, b) => rock(a) - rock(b));
        if (!par) return;
      }
      if (par) {
        for (const m of job.linked) { const pr = r.properties.get(m).currentProgram; if (!pr || pr.isReady()) job.linked.delete(m); }
        if (job.linked.size) return;
      } else {
        // (one object a frame drawn into a target of four pixels, alone but for the scene's lights)
        const o = job.items.shift();
        if (o && o.parent) this.drawOne(job.top, job.camera, o, job.target);
        if (job.items.length) return;
      }
      this.pq.shift();
      job.done();
    }
    // (into a target of four pixels made as the one it will be drawn into is, its formats and samples: SwiftShader keeps
    // what it builds by those as well)
    drawOne(top, camera, o, target) {
      const r = this.r, L = 31, cam = this.oneCam || (this.oneCam = new THREE.PerspectiveCamera()), T = (this.oneRTs = this.oneRTs || new Map());
      let tiny = T.get(target);
      if (!tiny) { tiny = target ? target.clone() : new THREE.WebGLRenderTarget(2, 2); tiny.setSize(2, 2); T.set(target, tiny); }
      cam.copy(camera, false); cam.layers.set(L);
      const keep = [], lights = [];
      for (let p = o; p; p = p.parent) { keep.push([p, p.visible]); p.visible = true; }
      top.traverse((x) => { if (x.isLight) { lights.push([x, x.layers.mask]); x.layers.enable(L); } });
      const mask = o.layers.mask, culled = o.frustumCulled, sm = r.shadowMap, au = sm.autoUpdate, nu = sm.needsUpdate, was = r.getRenderTarget();
      o.layers.set(L); o.frustumCulled = false; sm.autoUpdate = false; sm.needsUpdate = false;
      try { r.setRenderTarget(tiny); r.render(top, cam); } finally {
        r.setRenderTarget(was); o.layers.mask = mask; o.frustumCulled = culled; sm.autoUpdate = au; sm.needsUpdate = nu;
        for (const [x, m] of lights) x.layers.mask = m;
        for (const [p, v] of keep) p.visible = v;
      }
    }
    // (the screen dark, a frame put on it without the scene)
    blank() { const r = this.r, a = r.getClearAlpha(); r.setRenderTarget(null); r.setClearColor(0x000000, 1); r.clear(true, false, false); r.setClearColor(0x000000, a); this.shown++; }
    // (the scene's programs: those the frame will draw, for the target the scene is drawn into, whose output is linear)
    warm() {
      const job = (this.compiling = this.prepare(this.scene, this.camera, this.rt || null).then(() => { if (this.compiling === job) this.compiling = null; }));
    }
    // (the same, at once: what the landmarks' new material needs before the old lets its program go)
    compileScene() { const r = this.r, was = r.getRenderTarget(); r.setRenderTarget(this.rt || null); const m = r.compile(this.scene, this.camera); r.setRenderTarget(was); return m; }
  }

  PA.Renderer = Renderer;
  PA.QUALITY = QUALITY;
  PA.STYLES = STYLES; PA.STYLE_ORDER = STYLE_ORDER;
})(typeof globalThis !== 'undefined' ? globalThis : this);
