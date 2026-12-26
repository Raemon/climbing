// How the climbing kits are lit: a physical material per surface class, with the detail a close look expects worked in
// the fragment shader from the piece's own rest position (so nothing swims as the body moves), contact occlusion baked
// once per piece, and a sky of the world's own colours to reflect. Nothing is fetched.
//
// Each vertex carries its surface class. finish: cloth, hide (leather, rubber, webbing), skin, metal. kind: hair,
// gloss (the wet of an eye, a lens). What is in none of them (ink, painted marks) is a matte dielectric.
(function (root) {
  'use strict';
  const PA = root.PA;

  // Local sky visibility along the six axis directions. Rasterize a piece once per axis, keeping both depth
  // extremes: a vertex with its own surface in front of it along a direction it faces is shut in that way. The
  // result is a per-vertex `ao` (1 open, 0 shut) for the shader to apply to light that comes from the sky, and in
  // part to the sun: the shadow map cannot resolve the crease under a strap.
  function occlusion(g) {
    const { position, normal } = g.attributes,
      p = position.array,
      ns = normal.array;
    const idx = g.index.array,
      size = 56,
      hi = new Float32Array(size * size),
      lo = new Float32Array(size * size);
    const x = new Float32Array(position.count),
      y = new Float32Array(position.count);
    const shade = new Float32Array(position.count);
    g.computeBoundingBox();
    const box = g.boundingBox,
      low = box.min.toArray(),
      high = box.max.toArray();
    const step = Math.max(...high.map((v, i) => v - low[i])) / (size - 2);
    for (let z = 0; z < 3; z++) {
      hi.fill(-Infinity);
      lo.fill(Infinity);
      const a = (z + 1) % 3,
        b = (z + 2) % 3;
      for (let j = 0; j < x.length; j++) {
        x[j] = 1 + (p[j * 3 + a] - low[a]) / step;
        y[j] = 1 + (p[j * 3 + b] - low[b]) / step;
      }
      for (let j = 0; j < idx.length; j += 3) {
        const i0 = idx[j],
          i1 = idx[j + 1],
          i2 = idx[j + 2];
        const x0 = x[i0],
          y0 = y[i0],
          ax = x[i1] - x0,
          ay = y[i1] - y0,
          bx = x[i2] - x0,
          by = y[i2] - y0;
        const det = ax * by - ay * bx;
        if (Math.abs(det) < 1e-5) continue;
        const xmax = Math.max(x0, x[i1], x[i2]),
          ymax = Math.max(y0, y[i1], y[i2]);
        const xmin = Math.ceil(Math.min(x0, x[i1], x[i2])),
          ymin = Math.ceil(Math.min(y0, y[i1], y[i2]));
        for (let v = ymin; v <= ymax; v++)
          for (let u = xmin; u <= xmax; u++) {
            const r = ((u - x0) * by - (v - y0) * bx) / det,
              s = ((v - y0) * ax - (u - x0) * ay) / det;
            if (r < 0 || s < 0 || r + s > 1) continue;
            const d = (1 - r - s) * p[3 * i0 + z] + r * p[3 * i1 + z] + s * p[3 * i2 + z],
              k = v * size + u;
            hi[k] = Math.max(hi[k], d);
            lo[k] = Math.min(lo[k], d);
          }
      }
      for (let i = 0; i < x.length; i++) {
        const k = Math.round(y[i]) * size + Math.round(x[i]),
          h = p[i * 3 + z],
          f = ns[i * 3 + z];
        const d = f > 0 ? hi[k] - h : h - lo[k];
        if (d > step) shade[i] += f * f * PA.smoothstep(step, step * 3, d);
      }
    }
    const ao = new Float32Array(position.count);
    for (let i = 0; i < ao.length; i++) ao[i] = 1 - 0.62 * Math.min(1, shade[i]);
    g.setAttribute('ao', new root.THREE.Float32BufferAttribute(ao, 1));
  }

  const vary = 'varying vec3 vRest, vRestN, vWorldP, vStrandV, vStrandM; varying vec4 vFinish; varying vec3 vKind; varying float vAO;\n';
  const noise = `
    float paHash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float paNoise(vec3 x){
      vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
      return mix(mix(mix(paHash(i), paHash(i + vec3(1,0,0)), f.x), mix(paHash(i + vec3(0,1,0)), paHash(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(paHash(i + vec3(0,0,1)), paHash(i + vec3(1,0,1)), f.x), mix(paHash(i + vec3(0,1,1)), paHash(i + vec3(1,1,1)), f.x), f.y), f.z);
    }
    float paFbm(vec3 p){ return .5 * paNoise(p) + .25 * paNoise(p * 2.03 + 17.1) + .125 * paNoise(p * 4.01 + 31.7) + .0625 * paNoise(p * 8.05 + 5.3); }
    // detail at frequency f (cycles a metre) kept only where a pixel spans well under a cycle of it
    float paKeep(float fw, float f){ return 1. - smoothstep(.12, .45, fw * f); }
    vec3 paBump(vec3 surf, vec3 n, vec2 dH, float face){
      vec3 sx = dFdx(surf), sy = dFdy(surf);
      vec3 r1 = cross(sy, n), r2 = cross(n, sx);
      float det = dot(sx, r1) * face;
      vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2);
      return normalize(abs(det) * n - grad);
    }
  `;
  // The surface's own colour: the dye never quite even, the hide darker where it creases, the dust of the ground
  // climbing the boots and trouser legs, skin warmer in its thin places.
  const pigment = `
    float cloth = vFinish.x, hide = vFinish.y, skin = vFinish.z, metal = vFinish.w, hair = vKind.x, gloss = vKind.y;
    // the third kind goes by the surface: on cloth, sewn in baffles (above 0) or worn by weather (below); on skin, freckled
    float quilt = cloth * max(vKind.z, 0.), worn = cloth * max(-vKind.z, 0.), freckled = skin * max(vKind.z, 0.);
    vec3 P = vRest;
    float fw = length(fwidth(P));
    // a down shell's baffles: puffed between the stitch lines, the stitching itself pulled in and darker
    float qy = P.y / .072, qf = fract(qy);
    float seam = (1. - smoothstep(.0, .07, min(qf, 1. - qf))) * paKeep(fw, 40.);
    float puff = sqrt(max(sin(3.14159 * qf), 0.));
    float dye = paFbm(P * 6.5) - .5, mottle = paNoise(P * 41.) - .5;
    float lum = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
    // real dyes sit a little off the swatch: less saturated, and uneven
    diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, 1. - .16 * cloth - .1 * hide);
    diffuseColor.rgb *= 1. + cloth * (.22 * dye + .09 * mottle * paKeep(fw, 41.)) + hide * (.3 * dye + .16 * mottle * paKeep(fw, 41.)) + skin * (.1 * dye);
    // cloth long out in the weather: stained, bleached in strokes where it rubs, and here and there worn to its brown
    float wearA = paFbm(P * 11. + 4.), wearB = paNoise(vec3(P.x * 55., P.y * 21., P.z * 55.) + 9. * wearA);
    diffuseColor.rgb *= 1. - .42 * worn * smoothstep(.42, .62, paFbm(P * vec3(7., 4.5, 7.) + 9.));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.45 + .025, worn * .6 * smoothstep(.5, .78, wearB));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3, .2, .1) * (.7 + .6 * wearB), worn * .75 * smoothstep(.6, .66, wearA + .05 * wearB));
    // skin: blood under the thin places, a cooler cast where it is thick
    diffuseColor.rgb *= mix(vec3(1.), vec3(1.04, .97, .95) + vec3(.05, -.03, -.03) * mottle, skin);
    // freckles: a spot in some of the cells of a grid, each of its own size and strength
    // (two grids turned from one another, so that neither shows)
    float spot = 0.;
    for (int i = 0; i < 2; i++) {
      vec2 fp = (i == 0 ? mat2(.8, .6, -.6, .8) : mat2(.45, -.89, .89, .45)) * P.xy * (i == 0 ? 210. : 290.) + 7., fc = floor(fp);
      float fr = paHash(vec3(fc, 3.));
      vec2 at = .5 + .6 * (vec2(paHash(vec3(fc, 9.)), paHash(vec3(fc, 5.))) - .5);
      spot = max(spot, step(.5, fr) * (.35 + .65 * paHash(vec3(fc, 2.))) * (1. - smoothstep(.03, .08 + .12 * fr, length(fract(fp) - at))));
    }
    diffuseColor.rgb *= mix(vec3(1.), vec3(.72, .52, .4), spot * freckled * paKeep(fw, 150.));
    // hair: strands, each its own shade
    vec3 Tm = normalize(vStrandM + vec3(1e-5));
    vec3 across = normalize(cross(Tm, vec3(.31, .87, .38)));
    float strands = paNoise(vec3(dot(P, across) * 2600., dot(P, Tm) * 24., dot(P, cross(Tm, across)) * 2600.));
    diffuseColor.rgb *= 1. + hair * (.55 * strands - .27) * paKeep(fw, 2600.) + hair * .25 * dye;
    // dust from the ground: thickest at the soles, thinning by the knee, in drifts
    float ground = 1. - smoothstep(.0, .62, vWorldP.y - uFloor);
    float dust = clamp(ground * ground * (.35 + .9 * paFbm(P * 19. + 3.)) - .12, 0., 1.) * (cloth + hide);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46, .41, .35) * (.8 + .4 * mottle), .55 * dust);
    diffuseColor.rgb *= 1. - quilt * (.22 * seam + .06 * (1. - puff));
  `;
  // Relief finer than the mesh: folds and the weave in cloth, the pebble of leather, pores, the brushing on
  // metal. As a height in metres turned into a normal by its screen-space slope.
  const relief = `
    float hB = 0.;
    hB += cloth * (.0022 * paFbm(P * vec3(34., 19., 34.)) * paKeep(fw, 80.) + .00018 * paNoise(P * 520.) * paKeep(fw, 520.) + .00035 * paNoise(P * vec3(160., 60., 160.)) * paKeep(fw, 160.));
    hB += hide * (.00055 * abs(paNoise(P * 240.) - .5) * paKeep(fw, 240.) + .0008 * paFbm(P * 28.));
    hB += skin * (.00016 * paNoise(P * 380.) * paKeep(fw, 380.) + .0003 * paFbm(P * 45.));
    hB += metal * .00006 * paNoise(P * vec3(700., 30., 700.)) * paKeep(fw, 700.);
    hB += hair * .0007 * strands * paKeep(fw, 2600.);
    hB += quilt * .0045 * puff * paKeep(fw, 14.);
    normal = paBump(-vViewPosition, normal, vec2(dFdx(hB), dFdy(hB)), faceDirection);
  `;
  const rough = `
    float plain = clamp(1. - cloth - hide - skin - metal - hair - gloss, 0., 1.);
    roughnessFactor = cloth * .9 + hide * (.58 + .22 * paNoise(P * 60.)) + skin * (.6 + .08 * mottle) + metal * (.3 + .25 * paNoise(P * 90.)) + hair * .62 + gloss * .18 + plain * .7;
    roughnessFactor = mix(roughnessFactor, .97, dust);
  `;
  const layers = `
    #ifdef USE_SHEEN
      // the fuzz on woven cloth: light caught at grazing angles, in the cloth's own colour lifted
      material.sheenColor = cloth * (1. - .6 * dust) * mix(vec3(.62), diffuseColor.rgb * 1.6 + .08, .55);
      material.sheenRoughness = .5;
    #endif
    #ifdef USE_CLEARCOAT
      // a second, sharper lobe: the oil on skin, the polish on leather, the wet of an eye and the glass of a lens
      material.clearcoat = clamp(gloss + .14 * hide + .1 * skin, 0., 1.) * (1. - dust);
      material.clearcoatRoughness = mix(mix(.36, .42, skin), .02, gloss);
    #endif
    // woven cloth reflects little but its sheen; skin a little less than glass
    material.specularColor *= 1. - .6 * cloth - .3 * skin - .65 * hair;
  `;
  // Light through skin: wrapped round the terminator and reddened (blood scatters red the furthest), and along hair the
  // two highlights of a fibre (the white one shifted toward the tip, the coloured one toward the root).
  const scatter = `
    #if NUM_DIR_LIGHTS > 0
    {
      vec3 sss = vec3(0.), hs = vec3(0.);
      vec3 Vh = normalize(vViewPosition);
      vec3 Th = normalize(vStrandV + vec3(1e-5));
      for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
        vec3 L = directionalLights[i].direction, C = directionalLights[i].color;
        float nl = dot(geometryNormal, L);
        float w = clamp((nl + .55) / 1.55, 0., 1.);
        sss += C * max(w * w - max(nl, 0.), 0.);
        vec3 H = normalize(L + Vh);
        float d1 = dot(normalize(Th + .14 * geometryNormal), H), d2 = dot(normalize(Th - .2 * geometryNormal), H);
        float k1 = pow(sqrt(max(1. - d1 * d1, 0.)), 110.), k2 = pow(sqrt(max(1. - d2 * d2, 0.)), 26.);
        hs += C * smoothstep(-.2, .45, nl) * (.03 * k1 + .07 * k2 * diffuseColor.rgb);
      }
      reflectedLight.directDiffuse += skin * BRDF_Lambert(diffuseColor.rgb) * vec3(.95, .3, .16) * sss;
      reflectedLight.directSpecular += hair * hs;
    }
    #endif
    reflectedLight.indirectDiffuse *= mix(vec3(1.), vec3(1.07, .97, .93), skin);
  `;
  const shut = `
    float aoK = mix(vAO, 1., .55 * skin);
    reflectedLight.indirectDiffuse *= aoK;
    reflectedLight.indirectSpecular *= aoK * aoK;
    reflectedLight.directDiffuse *= mix(1., aoK, .35);
    reflectedLight.directSpecular *= mix(1., aoK, .5);
  `;
  const coatShut = `
    #ifdef USE_SHEEN
      sheenSpecularIndirect *= aoK;
    #endif
    #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= aoK;
    #endif
  `;
  function material(T, uniforms) {
    const m = new T.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.8,
      metalness: 0,
      sheen: 1,
      sheenRoughness: 0.5,
      sheenColor: 0xffffff,
      clearcoat: 1,
      clearcoatRoughness: 0.3,
      envMapIntensity: 1,
    });
    const floor = { value: 0 };
    m.userData.floor = floor;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms, { uFloor: floor });
      sh.vertexShader =
        vary +
        'attribute vec4 finish; attribute vec3 kind; attribute vec3 rest, strand; attribute float ao;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vFinish = finish; vKind = kind; vRest = rest; vRestN = normal; vAO = ao; vStrandM = strand;
          vStrandV = (modelViewMatrix * vec4(strand, 0.)).xyz;
          vWorldP = (modelMatrix * vec4(position, 1.)).xyz;`,
        );
      sh.fragmentShader =
        vary +
        'uniform float uFloor;\n' +
        noise +
        sh.fragmentShader
          .replace('#include <color_fragment>', '#include <color_fragment>\n' + pigment)
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + relief)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + rough)
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = metal;')
          .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + layers)
          .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + scatter)
          .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + shut + coatShut);
    };
    m.customProgramCacheKey = () => 'pa-climbing-kit-3';
    return m;
  }

  // A sky to reflect and be lit by: the world's zenith and haze, the ground's bounce below the horizon, a ragged line of
  // far ridges, and the sun. Prefiltered once (PMREM) for every roughness.
  function sky(T, renderer, o) {
    o = o || {};
    const scene = new T.Scene();
    const U = {
      zen: { value: new T.Color(o.zenith || 0x6f8fb0) },
      hor: { value: new T.Color(o.horizon || 0xd9cbb4) },
      gnd: { value: new T.Color(o.ground || 0x4a4036) },
      sunDir: { value: (o.sunDir || new T.Vector3(3, 5, -4)).clone().normalize() },
      sunCol: { value: new T.Color(o.sun || 0xffe2b8) },
    };
    const mat = new T.ShaderMaterial({
      uniforms: U,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec3 zen, hor, gnd, sunDir, sunCol; varying vec3 vDir;
        float h1(float x){ return fract(sin(x * 127.1) * 43758.5453); }
        float n1(float x){ float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h1(i), h1(i + 1.), f); }
        void main(){
          vec3 d = normalize(vDir);
          float az = atan(d.x, d.z);
          vec3 c = mix(hor, zen, pow(clamp(d.y, 0., 1.), .55));
          // far ridges, darker and bluer than the near ground
          float ridge = .035 + .05 * n1(az * 3.1) + .025 * n1(az * 9.7 + 4.) + .01 * n1(az * 31.);
          c = mix(c, mix(gnd, hor, .55), step(d.y, ridge) * smoothstep(-.06, 0., d.y));
          c = mix(c, gnd * (.75 + .25 * smoothstep(-1., -.1, d.y)), smoothstep(0., -.08, d.y));
          float s = max(dot(d, sunDir), 0.);
          c += sunCol * (pow(s, 1200.) * 60. + pow(s, 24.) * .35 + pow(s, 4.) * .08);
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    const ball = new T.Mesh(new T.SphereGeometry(10, 48, 24), mat);
    scene.add(ball);
    const pm = new T.PMREMGenerator(renderer);
    const rt = pm.fromScene(scene, 0, 0.1, 50);
    pm.dispose();
    ball.geometry.dispose();
    mat.dispose();
    return rt;
  }
  PA.ClimberPaint = { material, occlusion, sky };
})(globalThis);
