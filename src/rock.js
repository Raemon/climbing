// rock.js — turning the world's boxes into stone: rounded, weathered, recessed where nobody touches it and true
// where hands and feet go. Also the one material that shades rock, holds, wood and dressed stone.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;
  let THREE;

  // ---- value noise on the CPU, for shaping
  function h3(x, y, z) {
    let h = Math.imul(x | 0, 0x8da6b343) ^ Math.imul(y | 0, 0xd8163841) ^ Math.imul(z | 0, 0xcb1ab31f);
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  }
  function vnoise(x, y, z) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    let fx = x - ix, fy = y - iy, fz = z - iz;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    const a = h3(ix, iy, iz), b = h3(ix + 1, iy, iz), c = h3(ix, iy + 1, iz), d = h3(ix + 1, iy + 1, iz);
    const e = h3(ix, iy, iz + 1), f = h3(ix + 1, iy, iz + 1), g = h3(ix, iy + 1, iz + 1), k = h3(ix + 1, iy + 1, iz + 1);
    const x1 = a + (b - a) * fx, x2 = c + (d - c) * fx, x3 = e + (f - e) * fx, x4 = g + (k - g) * fx;
    const y1 = x1 + (x2 - x1) * fy, y2 = x3 + (x4 - x3) * fy;
    return y1 + (y2 - y1) * fz;
  }
  function fbm3(x, y, z, oct) {
    let s = 0, a = 0.55, t = 0;
    for (let i = 0; i < oct; i++) { s += a * vnoise(x, y, z); t += a; x = x * 2.07 + 13.1; y = y * 2.07 + 7.7; z = z * 2.07 + 3.3; a *= 0.5; }
    return s / t;
  }

  // sample positions along an edge-rounded span: dense where the corner bends, every `cell` between
  const FR = [0.2, 0.6, 1];
  function axisS(a, b, r, cell, fr) {
    const out = [a];
    for (const k of fr) if (r * k < (b - a) / 2 - 1e-4) out.push(a + r * k);
    const ia = a + r, ib = b - r, n = Math.max(1, Math.ceil((ib - ia) / cell));
    for (let i = 1; i < n; i++) out.push(ia + ((ib - ia) * i) / n);
    for (let i = fr.length - 1; i >= 0; i--) if (r * fr[i] < (b - a) / 2 - 1e-4) out.push(b - r * fr[i]);
    out.push(b);
    return out;
  }
  // heights: fine at the top, opening out with depth (nobody looks closely at the roots of a spire)
  function yS(y0, y1, rb, rt, cell, grow, fr) {
    const top = [y1];
    for (const k of fr) if (rt * k < (y1 - y0) / 2) top.push(y1 - rt * k);
    let y = y1 - rt;
    const stop = y0 + rb;
    while (true) {
      const step = cell * (1 + (y1 - y) / grow);
      if (y - step <= stop + step * 0.3) break;
      y -= step; top.push(y);
    }
    const bot = [];
    for (let i = fr.length - 1; i >= 0; i--) if (rb * fr[i] < (y1 - y0) / 2) bot.push(y0 + rb * fr[i]);
    bot.push(y0);
    const all = top.concat(bot).sort((p, q) => p - q);
    const out = [all[0]];
    for (let i = 1; i < all.length; i++) if (all[i] - out[out.length - 1] > 1e-4) out.push(all[i]);
    return out;
  }

  // a point on the box surface, moved onto the rounded box and pressed into the rock by weathering
  const SH = new Float64Array(6);
  function shape(S, px, py, pz) {
    const o = S.o;
    const cx = clamp(px, S.x0 + S.rs, S.x1 - S.rs), cy = clamp(py, S.y0 + S.rb, S.y1 - S.rt), cz = clamp(pz, S.z0 + S.rs, S.z1 - S.rs);
    const ry = py > cy ? S.rt : S.rb;
    let ux = (px - cx) / S.rs, uy = (py - cy) / ry, uz = (pz - cz) / S.rs;
    let L = Math.sqrt(ux * ux + uy * uy + uz * uz);
    if (L < 1e-9) { ux = 0; uy = 1; uz = 0; L = 1; }
    ux /= L; uy /= L; uz /= L;
    px = cx + ux * S.rs; py = cy + uy * ry; pz = cz + uz * S.rs;
    let nx = ux / S.rs, ny = uy / ry, nz = uz / S.rs;
    L = Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= L; ny /= L; nz /= L;
    const bnx = nx, bnz = nz;
    if (o.amp > 0) {
      const lip = S.y1 - py, deep = o.deepRef - py;
      let a = lerp(o.amp, o.ampDeep, smoothstep(1.5, o.deepLen, deep));
      if (ny > 0.7) a = o.topAmp * smoothstep(0.12, 0.9, Math.min(px - S.x0, S.x1 - px, pz - S.z0, S.z1 - pz));
      else a *= smoothstep(0.0, 0.45, lip);
      if (a > 1e-4) {
        const f = o.freq, yf = o.yf, oc = o.oct, e = 0.3 / f;
        const F0 = fbm3(px * f, py * f * yf, pz * f, oc);
        const gx = a * (fbm3((px + e) * f, py * f * yf, pz * f, oc) - F0) / e;
        const gy = a * (fbm3(px * f, (py + e) * f * yf, pz * f, oc) - F0) / e;
        const gz = a * (fbm3(px * f, py * f * yf, (pz + e) * f, oc) - F0) / e;
        const gd = gx * nx + gy * ny + gz * nz, d = a * F0;
        px -= nx * d; py -= ny * d; pz -= nz * d;
        nx += gx - gd * nx; ny += gy - gd * ny; nz += gz - gd * nz;
        L = Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= L; ny /= L; nz /= L;
      }
    }
    // far below the route the rock spreads into the slopes it grew from
    if (o.flare) {
      const k = (o.deepRef - o.flareAt - py) * o.flare;
      if (k > 0) { px += bnx * k; pz += bnz * k; }
    }
    SH[0] = px; SH[1] = py; SH[2] = pz; SH[3] = nx; SH[4] = ny; SH[5] = nz;
  }

  class Geo {
    constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; this.nv = 0; }
    v(x, y, z, nx, ny, nz, col, m) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(col[0], col[1], col[2]); this.m.push(m[0], m[1], m[2], m[3]); return this.nv++; }

    // o: rs (round of upright edges), rt (top), rb (bottom), cell, cellY (if rows differ), grow, fr (where the rounding is sampled, as fractions of the
    // radius), amp (near), ampDeep, deepLen, deepRef (y below which rock may weather deeply), topAmp, freq, yf (vertical squash
    // of the weathering), oct, flare, flareAt, noBottom
    rock(x0, y0, z0, x1, y1, z1, o, col, m) {
      const S = { x0, y0, z0, x1, y1, z1, o };
      S.rs = Math.max(1e-3, Math.min(o.rs, (x1 - x0) * 0.45, (z1 - z0) * 0.45));
      S.rt = Math.max(1e-3, Math.min(o.rt, (y1 - y0) * 0.45));
      S.rb = Math.max(1e-3, Math.min(o.rb, (y1 - y0) * 0.45));
      const fr = o.fr || FR, xs = axisS(x0, x1, S.rs, o.cell, fr), zs = axisS(z0, z1, S.rs, o.cell, fr), ys = yS(y0, y1, S.rb, S.rt, o.cellY || o.cell, o.grow || 1e9, fr);
      this.face(S, 0, x1, 1, zs, ys, 2, 1, col, m);
      this.face(S, 0, x0, -1, zs, ys, 2, 1, col, m);
      this.face(S, 2, z1, 1, xs, ys, 0, 1, col, m);
      this.face(S, 2, z0, -1, xs, ys, 0, 1, col, m);
      this.face(S, 1, y1, 1, xs, zs, 0, 2, col, m);
      if (!o.noBottom) this.face(S, 1, y0, -1, xs, zs, 0, 2, col, m);
    }
    face(S, ax, val, sg, us, vs, ua, va, col, m) {
      const base = this.nv, nu = us.length, nv = vs.length, P = [0, 0, 0];
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        P[ax] = val; P[ua] = us[i]; P[va] = vs[j];
        shape(S, P[0], P[1], P[2]);
        this.v(SH[0], SH[1], SH[2], SH[3], SH[4], SH[5], col, m);
      }
      const e = [0, 0, 0], f = [0, 0, 0]; e[ua] = 1; f[va] = 1;
      const cr = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      const flip = cr[ax] * sg < 0;
      for (let j = 0; j + 1 < nv; j++) for (let i = 0; i + 1 < nu; i++) {
        const a = base + j * nu + i, b = a + 1, c = a + nu + 1, d = a + nu;
        if (flip) this.i.push(a, c, b, a, d, c); else this.i.push(a, b, c, a, c, d);
      }
    }

    // a plain box (lantern glass, iron caps)
    box(x0, y0, z0, x1, y1, z1, col, m) {
      const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
      this.obox(c, [1, 0, 0], [0, 1, 0], [0, 0, 1], (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2, col, m);
    }
    // a box along any three orthogonal unit axes (planks, poles, struts)
    obox(c, U, V, Wd, hu, hv, hw, col, m) {
      const ax = [U, V, Wd], h = [hu, hv, hw];
      for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
        const n = ax[k], a = ax[(k + 1) % 3], b = ax[(k + 2) % 3], ha = h[(k + 1) % 3], hb = h[(k + 2) % 3], hn = h[k] * s;
        const base = this.nv;
        for (const [qa, qb] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          this.v(c[0] + n[0] * hn + a[0] * qa * ha + b[0] * qb * hb, c[1] + n[1] * hn + a[1] * qa * ha + b[1] * qb * hb, c[2] + n[2] * hn + a[2] * qa * ha + b[2] * qb * hb, n[0] * s, n[1] * s, n[2] * s, col, m);
        }
        if (s > 0) this.i.push(base, base + 1, base + 2, base, base + 2, base + 3); else this.i.push(base, base + 2, base + 1, base, base + 3, base + 2);
      }
    }
    // a pole from p to q, square in section
    pole(p, q, r, col, m) {
      const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(d[0], d[1], d[2]) || 1e-6;
      const V = [d[0] / L, d[1] / L, d[2] / L];
      let U = Math.abs(V[1]) < 0.9 ? [V[2], 0, -V[0]] : [1, 0, 0];
      const ul = Math.hypot(U[0], U[1], U[2]); U = [U[0] / ul, U[1] / ul, U[2] / ul];
      const Wd = [V[1] * U[2] - V[2] * U[1], V[2] * U[0] - V[0] * U[2], V[0] * U[1] - V[1] * U[0]];
      this.obox([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], U, V, Wd, r, L / 2, r, col, m);
    }
    build(mat) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
      g.setAttribute('aMisc', new THREE.Float32BufferAttribute(this.m, 4));
      g.setIndex(this.nv > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, mat);
      mesh.frustumCulled = false;
      return mesh;
    }
  }

  // shading kinds (aMisc.y): what the surface is
  const K = { rock: 0, hold: 1, wood: 2, stone: 3, far: 4, glass: 5, rope: 6 };
  const ROCK = { slate: 0, sandstone: 1, limestone: 2, basalt: 3, granite: 4 };

  const NOISE = `
    float paHash(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
    float paNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
      return mix(mix(paHash(i), paHash(i+vec2(1.0,0.0)), f.x), mix(paHash(i+vec2(0.0,1.0)), paHash(i+vec2(1.0,1.0)), f.x), f.y); }
    float paFbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a * paNoise(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }`;

  // per stretch: what the rock is and what lies on it. U: the shared uniforms (time, wetness, ice, fog, sky).
  function stoneMaterial(U, look) {
    THREE = root.THREE;
    const C = (a) => new THREE.Color().setRGB(a[0], a[1], a[2], THREE.SRGBColorSpace);
    const own = {
      uRock: { value: ROCK[look.rock] || 0 }, uMoss: { value: look.moss || 0 }, uSnow: { value: look.snow || 0 }, uSulfur: { value: look.sulfur || 0 },
      uGrass: { value: C(look.grass || [0.4, 0.5, 0.3]) }, uLichen: { value: C(look.rock === 'sandstone' ? [0.75, 0.62, 0.3] : [0.62, 0.66, 0.5]) }, uWetL: { value: look.wet || 0 },
    };
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.5 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U, own);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aMisc; varying vec4 vMisc; varying vec3 vWP; varying vec3 vWN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMisc = aMisc; vWP = position; vWN = normal;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          #define PA_INKWARP
          float paInkWarp = 0.0, paInkMark = 9.0, paInkOcc = 0.0;
          varying vec4 vMisc; varying vec3 vWP; varying vec3 vWN;
          uniform float uTime, uIce, uRock, uMoss, uSnow, uSulfur, uWetL; uniform vec3 uGrass, uLichen;
          ${NOISE}
          float paRough = 0.9; vec3 paEmit = vec3(0.0); float paH = 0.0;
          vec3 paBump(vec3 sp, vec3 sn, float h){
            vec3 sx = dFdx(sp), sy = dFdy(sp), r1 = cross(sy, sn), r2 = cross(sn, sx);
            float det = dot(sx, r1); vec2 dh = vec2(dFdx(h), dFdy(h));
            return normalize(abs(det) * sn - sign(det) * (dh.x * r1 + dh.y * r2));
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          { vec3 N = normalize(vWN); vec3 an = abs(N); float up = N.y;
            vec2 uv = an.y > 0.6 ? vWP.xz : (an.x > an.z ? vWP.zy : vWP.xy);
            float su = an.x > an.z ? vWP.z : vWP.x;
            float kind = vMisc.y, y = vWP.y;
            // how big a pixel is here, in metres: drawn marks give way as they shrink toward the size of the pen
            float pxm = length(fwidth(vWP)), near = 1.0 - smoothstep(0.012, 0.035, pxm);
            if (kind < 0.5 || (kind > 3.5 && kind < 4.5) || (kind > 0.5 && kind < 1.5)) {
              float far = step(3.5, kind), hold = step(0.5, kind) * (1.0 - far);
              float n1 = paNoise(uv * 0.21 + 3.1), n2 = paNoise(uv * 1.25), n3 = paNoise(uv * 5.3), n4 = paNoise(uv * 21.0);
              float tone = 0.74 + 0.3 * n1 + 0.14 * n2 + 0.08 * n3 + 0.06 * n4 * (1.0 - far);
              vec3 tint = vec3(1.0);
              paInkWarp = (n1 - 0.5) * 0.5 + (n2 - 0.5) * 0.1; // the pen follows the bedding, as it wanders
              // inner corners and the ground under a step are hatched sooner, as the rock closes in over them
              float ao = vMisc.w > 1.5 ? vMisc.w - 2.0 : 1.0;
              paInkOcc = 0.3 * smoothstep(0.8, 0.45, ao);
              paH = far > 0.5 ? n1 * 0.55 + n2 * 0.12 : n2 * 0.07 + n3 * 0.028 + n4 * 0.008 * (1.0 - hold);
              if (uRock < 0.5) { // slate: thin tilted cleavage
                float s = fract((y + vWP.x * 0.21 + n2 * 0.5) * 2.6); tone *= 0.84 + 0.16 * smoothstep(0.0, 0.25, s) * smoothstep(1.0, 0.7, s);
                paH += smoothstep(0.0, 0.3, s) * smoothstep(1.0, 0.85, s) * 0.025 * (1.0 - an.y) * (1.0 - far);
              } else if (uRock < 1.5) { // sandstone: bands of iron and bleach
                float b = paNoise(vec2(y * 0.55 + n1 * 1.2, 1.7)); tint = mix(vec3(0.82, 0.76, 0.78), vec3(1.14, 0.98, 0.84), b);
                float bed = fract(y * 1.6 + n2 * 0.8 + su * 0.12 * step(0.5, n1));
                tone *= 0.86 + 0.14 * smoothstep(0.0, 0.18, bed);
                paH += smoothstep(0.0, 0.18, bed) * smoothstep(1.0, 0.9, bed) * 0.035 * (1.0 - an.y) * (1.0 - far);
                float varnish = smoothstep(0.45, 0.8, paNoise(vec2(su * 1.3, y * 0.04 + 2.0))) * (1.0 - an.y);
                tone *= 1.0 - 0.35 * varnish * smoothstep(0.3, 0.7, n3);
              } else if (uRock < 2.5) { // limestone: runnels and pale crust
                tone *= 0.88 + 0.16 * paNoise(vec2(su * 2.6, y * 0.22)) * (1.0 - an.y);
              } else if (uRock < 3.5) { // basalt: columns and bubbles
                float c = abs(fract(su * 0.85 + n2 * 0.25) - 0.5); tone *= 0.8 + 0.25 * smoothstep(0.02, 0.09, c) * (1.0 - an.y);
                paH += smoothstep(0.02, 0.12, c) * 0.05 * (1.0 - an.y) * (1.0 - far);
                tone *= 1.0 - 0.3 * step(0.83, paNoise(uv * 29.0)) * (1.0 - far);
              } else { // granite: speckle and joints
                float sp = paHash(floor(uv * 53.0)); tone *= 1.0 + (0.15 * step(0.72, sp) - 0.12 * step(sp, 0.12) - 0.07) * (1.0 - far);
                float j = smoothstep(0.47, 0.5, abs(fract(su * 0.27 + n1 * 0.25) - 0.5)); tone *= 1.0 - 0.28 * j * (1.0 - an.y);
                paH -= j * 0.04 * (1.0 - an.y) * (1.0 - far);
              }
              float streak = paNoise(vec2(su * 1.6, y * 0.05)) * (1.0 - an.y);
              tone *= 1.0 - 0.25 * smoothstep(0.55, 0.85, streak);
              diffuseColor.rgb *= tone * tint;
              float li = smoothstep(0.66, 0.8, paNoise(uv * 4.3 + 11.0)) * (0.4 + 0.6 * n4) * (1.0 - hold) * smoothstep(0.35, 0.7, n1) * (1.0 - 0.8 * far);
              diffuseColor.rgb = mix(diffuseColor.rgb, uLichen * tone, li * 0.3 * clamp(uMoss + 0.3, 0.0, 1.0));
              float cover = (far > 0.5 ? smoothstep(0.82, 0.97, up) : smoothstep(0.55, 0.95, up)) * smoothstep(0.36, 0.62, (far > 0.5 ? n1 * 0.8 + n2 * 0.2 : n2 * 0.55 + n1 * 0.3 + n4 * 0.15) + (uMoss - 0.5) * 0.35) * (1.0 - hold);
              diffuseColor.rgb = mix(diffuseColor.rgb, uGrass * (0.62 + 0.6 * n3), cover * min(1.0, uMoss * 1.25));
              // on what faces the sky, the pen leaves flecks of grit, and short strokes where grass grows
              if (up > 0.8 && far < 0.5 && hold < 0.5 && near > 0.0) {
                vec2 g = vWP.xz / 0.2, gi = floor(g), d = fract(g) - 0.5 - (vec2(paHash(gi + 7.1), paHash(gi + 3.3)) - 0.5) * 0.5;
                float hh = paHash(gi), gr = cover * min(1.0, uMoss * 1.5), ang = hh * 2.4 + 0.4;
                vec2 ax = vec2(cos(ang), sin(ang));
                float al = dot(d, ax), ac = dot(d, vec2(-ax.y, ax.x)), len = mix(0.03, 0.2, step(0.5, gr));
                float w = 0.035 + fwidth(ac) * 0.7;
                float m = (1.0 - smoothstep(len, len + w, abs(al))) * (1.0 - smoothstep(w * 0.5, w, abs(ac))) * step(paHash(gi + 1.9), 0.3 + 0.5 * gr);
                paInkMark = mix(9.0, -0.04, m * near);
              }
              float hang = smoothstep(0.6, 0.85, paNoise(vec2(su * 1.8, y * 0.09 + n1))) * smoothstep(0.5, 0.75, paNoise(vec2(su * 0.21, y * 0.05) + 4.0)) * (1.0 - an.y);
              diffuseColor.rgb = mix(diffuseColor.rgb, uGrass * (0.45 + 0.3 * n4), hang * uMoss * 0.55 * (1.0 - hold) * (1.0 - far));
              float snow = far > 0.5 ? smoothstep(0.45, 0.8, up + (n1 - 0.5) * 0.5) : smoothstep(0.3, 0.65, up + (n2 - 0.5) * 0.6) + smoothstep(0.78, 0.92, n1 * 0.6 + n4 * 0.4) * (1.0 - an.y) * 0.3;
              snow = clamp(snow, 0.0, 1.0) * uSnow;
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.91, 1.0), snow);
              float sulf = smoothstep(0.6, 0.85, paNoise(uv * 0.7 + 21.0) * 0.7 + n3 * 0.3) * smoothstep(0.35, 0.75, n3 * 0.5 + n4 * 0.5) * uSulfur * (0.4 + 0.6 * up) * (1.0 - far);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.7, 0.32) * (0.8 + 0.3 * n4), sulf * 0.5);
              // chalk where people have held on
              float ch = vMisc.x * hold * smoothstep(0.25, 0.75, paNoise(vWP.xz * 23.0 + y * 9.0) * 0.7 + paNoise(uv * 41.0) * 0.3 + 0.15 * step(0.5, up));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.87, 0.84), ch * 0.8);
              float puddle = smoothstep(0.5, 0.66, n1 * 0.7 + n2 * 0.3) * step(0.8, up);
              paRough = mix(0.92, 0.12, puddle * uWetL);
              paRough = mix(paRough, 0.4, max(snow * 0.4, ch * 0.0));
              paRough = mix(paRough, 0.18 + 0.2 * n2, uIce * snow);
              diffuseColor.rgb *= 1.0 - 0.35 * puddle * uWetL;
              diffuseColor.rgb *= 1.0 - 0.15 * uWetL * (1.0 - an.y);
            } else if (kind < 2.5) { // wood: grain along the length
              float ax = vMisc.z; float along = ax < 0.5 ? vWP.x : ax < 1.5 ? vWP.y : vWP.z;
              float across = ax < 0.5 ? vWP.y + vWP.z : ax < 1.5 ? vWP.x + vWP.z : vWP.x + vWP.y;
              float gr = paNoise(vec2(along * 0.7, across * 38.0)), kn = paNoise(vec2(along * 3.0, across * 6.0));
              diffuseColor.rgb *= 0.7 + 0.35 * gr - 0.15 * smoothstep(0.75, 0.9, kn);
              paH = gr * 0.004;
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.62, 0.6) * diffuseColor.rgb * 1.6, 0.35 * up);
              paRough = 0.82;
            } else if (kind < 3.5) { // dressed stone, laid in courses
              float by = y / 0.44; float row = floor(by);
              float bx = su / 0.95 + paHash(vec2(row, 3.0)) * 3.0; float col = floor(bx);
              float fy = fract(by), fx = fract(bx);
              float mortar = 1.0 - smoothstep(0.0, 0.05, min(min(fy, 1.0 - fy), min(fx, 1.0 - fx) * 0.47)) ;
              mortar *= 1.0 - an.y;
              float n2 = paNoise(uv * 1.3), n3 = paNoise(uv * 6.0);
              float bt = 0.82 + 0.25 * paHash(vec2(row, col)) + 0.1 * n2 + 0.06 * n3;
              diffuseColor.rgb *= bt * (1.0 - 0.45 * mortar);
              paInkMark = mix(9.0, 0.02, step(0.45, mortar) * near); // the courses drawn in, where they are big enough to draw
              paH = -mortar * 0.02 + n3 * 0.01;
              float cover = smoothstep(0.55, 0.85, up + (n2 - 0.5) * 0.5);
              diffuseColor.rgb = mix(diffuseColor.rgb, uGrass * (0.7 + 0.5 * n3), cover * uMoss * 0.8);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.98), smoothstep(0.4, 0.7, up + (n2 - 0.5) * 0.5) * uSnow);
              float stain = smoothstep(0.55, 0.8, paNoise(vec2(su * 0.8, y * 0.08))) * (1.0 - an.y);
              diffuseColor.rgb *= 1.0 - 0.3 * stain;
              paRough = 0.9;
            } else if (kind < 5.5) { // lamp glass
              paEmit = diffuseColor.rgb * vMisc.x; paRough = 0.3;
            } else { // rope and iron
              diffuseColor.rgb *= 0.8 + 0.3 * paNoise(uv * 30.0); paRough = 0.75;
            }
          }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = paRough;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = paBump(-vViewPosition, normal, paH);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += paEmit;');
    };
    m.customProgramCacheKey = () => 'pa-stone';
    m.userData.own = own;
    return m;
  }

  PA.Rock = { Geo, fbm3, vnoise, h3, K, ROCK, stoneMaterial, NOISE, setThree: (T) => { THREE = T; } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
