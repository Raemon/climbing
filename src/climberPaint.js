// A small shared fabric swatch, finish data per vertex, and contact shading baked
// on the individual pieces. Nothing is fetched and no extra material passes are needed.
(function (root) {
  'use strict';
  const PA = root.PA;

  // In one tile: broad dye variation, a broken diagonal weave, and the wear
  // on the high parts of a pebbled hide. Mipmaps take out fine lines at distance.
  function swatch(T) {
    const n = 128,
      pixels = new Uint8Array(n * n * 4),
      rng = new PA.RNG(387);
    const noise = Float32Array.from({ length: n * n }, () => rng.f());
    const sample = (x, y) => noise[(x & 127) + n * (y & 127)];
    function dye(i, j, scale) {
      const x = i / scale,
        y = j / scale,
        u = x | 0,
        v = y | 0,
        period = n / scale;
      const row = (r) => PA.lerp(sample(u, r % period), sample((u + 1) % period, r % period), PA.smoothstep(0, 1, x - u));
      return PA.lerp(row(v), row(v + 1), PA.smoothstep(0, 1, y - v));
    }
    for (let i = 0; i < n * n; i++) {
      const x = i % n,
        y = (i / n) | 0;
      const fibre = (x + (y & 8 ? -y : y)) & 3;
      const grain = sample(x, y);
      pixels[4 * i] = 255 * (0.44 * dye(x, y, 32) + 0.34 * dye(x, y, 16) + 0.22 * dye(x, y, 4));
      pixels[4 * i + 1] = (fibre === 0 ? 183 : fibre === 1 ? 123 : 41) + 72 * grain;
      pixels[4 * i + 2] = 255 * (0.6 * dye(x, y, 4) + 0.4 * grain);
      pixels[4 * i + 3] = 255;
    }
    const map = new T.DataTexture(pixels, n, n);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.magFilter = T.LinearFilter;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.generateMipmaps = map.needsUpdate = true;
    return map;
  }

  // Approximate local sky visibility along the six cardinal directions. Rasterize
  // a piece once per axis, storing both depth extremes. This darkens the underside
  // of a folded cuff or a strap without baking the direction of the sun into it.
  function occlusion(g) {
    const { position, normal, color } = g.attributes,
      p = position.array,
      ns = normal.array;
    const idx = g.index.array,
      size = 48,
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
    for (let i = 0; i < shade.length; i++) {
      const s = shade[i];
      color.setXYZ(i, color.getX(i) * (1 - 0.39 * s), color.getY(i) * (1 - 0.46 * s), color.getZ(i) * (1 - 0.44 * s));
    }
  }

  const vary = 'varying vec3 vClothP, vClothN; varying vec4 vFinish;\n';
  const pigment = `
    vec3 weights = pow(abs(vClothN), vec3(5.));
    weights /= max(dot(weights,vec3(1.)),.001);
    vec3 pKit = vClothP * 4.6;
    vec3 kitGrain = texture2D(uSwatch,pKit.yz).rgb*weights.x + texture2D(uSwatch,pKit.xz).rgb*weights.y + texture2D(uSwatch,pKit.xy).rgb*weights.z;
    float wool = vFinish.x, hide = vFinish.y, skin = vFinish.z, polished = vFinish.w;
    float tint = (kitGrain.r-.5)*.64 + (kitGrain.g-.5)*.33;
    diffuseColor.rgb *= 1. + tint*wool + hide*((kitGrain.b-.5)*.63 + tint*.33);
    diffuseColor.rgb += vec3(.13,.09,.042)*hide*smoothstep(.68,.89,kitGrain.b);
    diffuseColor.rgb *= mix(vec3(1.), vec3(1.055,.98,.91),skin);
  `;
  const finish = `
    vec3 eyeKit = geometryViewDir;
    float fresnelKit = 1. - clamp(dot(normal,eyeKit),0.,1.);
    float edgeKit = fresnelKit*fresnelKit;
    float warmKit = smoothstep(-.12,.86,dot(normal,normalize(vec3(.78,.52,-.15))));
    vec3 bounceKit = mix(vec3(.24,.45,.63),vec3(1.,.64,.27),warmKit);
    outgoingLight += edgeKit*bounceKit*(.08 + .27*warmKit + .11*wool + .26*polished);
    outgoingLight += diffuseColor.rgb*skin*(vec3(.23,.122,.063) + edgeKit*vec3(.36,.135,.03));
    outgoingLight *= 1. - .29*smoothstep(.76,1.,fresnelKit);
    // A narrow, travelling reflection on convex glass and polished hardware.
    vec3 reflKit = reflect(-eyeKit,normal);
    float streakKit = smoothstep(.84,.99,abs(reflKit.y*.8+reflKit.x*.6));
    outgoingLight += polished * (.21*streakKit + .07*smoothstep(.1,.16,reflKit.y)) * vec3(.87,.94,1.);
  `;
  function material(T, uniforms) {
    const m = new T.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 0.53 });
    const map = swatch(T);
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms, { uSwatch: { value: map } });
      sh.vertexShader =
        vary +
        'attribute vec4 finish; attribute vec3 rest;\n' +
        sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFinish=finish; vClothP=rest; vClothN=normal;');
      sh.fragmentShader =
        vary +
        'uniform sampler2D uSwatch;\n' +
        sh.fragmentShader
          .replace('#include <color_fragment>', '#include <color_fragment>\n' + pigment)
          .replace(
            '#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\n roughnessFactor=.81-.22*hide-.24*skin-.57*polished+.14*(kitGrain.b-.5);',
          )
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor=.43*polished;')
          .replace('#include <opaque_fragment>', finish + '\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'pa-climbing-kit';
    m.addEventListener('dispose', () => map.dispose());
    return m;
  }
  PA.ClimberPaint = { material, occlusion };
})(globalThis);
