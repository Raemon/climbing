// rock.js — turning the world's boxes into stone: rounded, weathered, recessed where nobody touches it and true
// where hands and feet go. Also the one material that paints rock, earth, holds, wood and dressed stone.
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
  const K = { rock: 0, hold: 1, wood: 2, stone: 3, far: 4, glass: 5, rope: 6, plate: 7, iron: 8, brick: 9 };
  const ROCK = { slate: 0, sandstone: 1, limestone: 2, basalt: 3, granite: 4 };
  // the stretches, in the order the shader knows them (paPal)
  const ORDER = PA.Terrain.ORDER;

  const NOISE = `
    float paHash(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
    float paNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
      return mix(mix(paHash(i), paHash(i+vec2(1.0,0.0)), f.x), mix(paHash(i+vec2(0.0,1.0)), paHash(i+vec2(1.0,1.0)), f.x), f.y); }
    float paFbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a * paNoise(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }`;

  // (a stretch's other rocks, look.walls: as many as two more colours its rock comes in, here and there; none: its own)
  const wallOf = (l, k) => (l.walls && l.walls[k]) || l.wall;
  // What each stretch of the mountain is made of and what grows on it. The shader looks it up by where a point is, so
  // the far slopes and the rock grown near the climber are painted alike, and a border between stretches is blended.
  function paletteUniforms() {
    THREE = root.THREE;
    const C = (a) => new THREE.Color().setRGB(a[0], a[1], a[2], THREE.SRGBColorSpace);
    const L = ORDER.map((id) => PA.PLACES[id].look);
    const one = (r) => new THREE.Vector4(r === 'slate' ? 1 : 0, r === 'sandstone' ? 1 : 0, r === 'limestone' ? 1 : 0, r === 'basalt' ? 1 : 0);
    return {
      uPWall: { value: L.map((l) => C(l.wall)) }, uPWall2: { value: L.map((l) => C(wallOf(l, 0))) }, uPWall3: { value: L.map((l) => C(wallOf(l, 1))) }, uPSoil: { value: L.map((l) => C(l.soil)) }, uPGrass: { value: L.map((l) => C(l.grass)) },
      uPAcc: { value: L.map((l) => C(l.accent)) }, uPFlower: { value: L.map((l) => C(l.flower)) },
      uPRock: { value: L.map((l) => one(l.rock)) },
      uPCov: { value: L.map((l) => new THREE.Vector4(l.moss || 0, l.snow || 0, l.sulfur || 0, l.wet || 0)) },
      uPMore: { value: L.map((l) => new THREE.Vector4(l.flowers || 0, l.lichen || 0, 0, 0)) },
      uPlace: { value: new THREE.Vector4(0, 1e5, 0, 300) }, uStartA: { value: 0 }, uTiers: { value: new THREE.Vector4(0.13, 0.33, 0.55, 0.76) },
    };
  }
  // where the stretches lie on this seed's mountain (as terrain.js placeAt has them)
  function placeMountain(U, T) {
    const t = (T.constructor && T.constructor.TIERS) || PA.Terrain.TIERS;
    U.uPlace.value.set(T.summit.x, T.summit.y, T.summit.z, T.top);
    U.uStartA.value = T.start.a;
    U.uTiers.value.set(t[1][0], t[2][0], t[3][0], t[4][0]);
    // (a world of its own stretches paints with theirs)
    const L = (T.palette || ORDER).map((id) => PA.PLACES[id].look), C = (c, a) => c.setRGB(a[0], a[1], a[2], THREE.SRGBColorSpace);
    L.forEach((l, i) => {
      C(U.uPWall.value[i], l.wall); C(U.uPWall2.value[i], wallOf(l, 0)); C(U.uPWall3.value[i], wallOf(l, 1)); C(U.uPSoil.value[i], l.soil); C(U.uPGrass.value[i], l.grass); C(U.uPAcc.value[i], l.accent); C(U.uPFlower.value[i], l.flower);
      U.uPRock.value[i].set(l.rock === 'slate' ? 1 : 0, l.rock === 'sandstone' ? 1 : 0, l.rock === 'limestone' ? 1 : 0, l.rock === 'basalt' ? 1 : 0);
      U.uPCov.value[i].set(l.moss || 0, l.snow || 0, l.sulfur || 0, l.wet || 0); U.uPMore.value[i].set(l.flowers || 0, l.lichen || 0, 0, 0);
    });
  }

  // The rock is cut on a grid, but no mason cut it: every corner of the grid is pushed a little off true, sideways only,
  // so faces lean and bulge and edges wander while every top stays level where a foot or a hand goes. The push is
  // blended straight between grid corners (and a coarser grid of whole multiples of it), so a corner that lies part way
  // along another face's edge moves exactly as that edge does, and no crack opens between them. uJit: how far.
  const DISP = `
    uniform float uJit, uBevel; attribute vec3 aBevel;
    float paLH(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    vec3 paLat(vec3 q){
      vec3 i = floor(q), f = q - i, s = vec3(0.0);
      for (int k = 0; k < 8; k++) {
        vec3 o = vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1)), c = i + o;
        vec3 w = mix(1.0 - f, f, o);
        s += w.x * w.y * w.z * (vec3(paLH(c), paLH(c + 19.19), paLH(c + 41.7)) - 0.5);
      }
      return s * 2.0;
    }
    vec3 paDisp(vec3 p, float kind){
      if (uJit <= 0.0) return vec3(0.0);
      if (kind > 3.5 && kind < 4.5) return paLat(p / 6.0) * vec3(1.2, 0.0, 1.2) * uJit;
      vec3 a = paLat(p / vec3(0.5, 0.25, 0.5)), b = paLat(p / vec3(1.5, 0.75, 1.5) + 7.0);
      return vec3(a.x * 0.034 + b.x * 0.055, 0.0, a.z * 0.034 + b.z * 0.055) * uJit;
    }`;

  // Every mark below is fixed to the world at its own size. One too small to see from here gives way to its own average
  // colour (paVis), so the rock keeps its colour and look as the climber comes nearer and only gains detail.
  const STONE = `
    varying vec4 vMisc; varying vec3 vWP; varying vec3 vWN; varying float vPaint;
    uniform float uTime, uIce, uWet, uFacet, uDetail;
    uniform vec3 uPWall[8]; uniform vec3 uPWall2[8]; uniform vec3 uPWall3[8]; uniform vec3 uPSoil[8]; uniform vec3 uPGrass[8]; uniform vec3 uPAcc[8]; uniform vec3 uPFlower[8];
    uniform vec4 uPRock[8]; uniform vec4 uPCov[8]; uniform vec4 uPMore[8];
    uniform vec4 uPlace; uniform vec4 uTiers; uniform float uStartA;
    ${NOISE}
    // (paWallY: how light the rock's sides are at this point, for the light to keep every top a clear step lighter; 0:
    // not stone, no such rule)
    float paWallY = 0.0;
    float paRough = 0.9; vec3 paEmit = vec3(0.0); float paH = 0.0; float paPx = 0.01; float paPxR = 0.01; float paHi = 0.0; float paInkK = 1.0; vec2 paHUV = vec2(0.0); vec3 paNW = vec3(0.0); float paBaseY = -1.0; float paLiftK = 1.3;
    vec3 paBump(vec3 sp, vec3 sn, float h){
      vec3 sx = dFdx(sp), sy = dFdy(sp), r1 = cross(sy, sn), r2 = cross(sn, sx);
      float det = dot(sx, r1); vec2 dh = vec2(dFdx(h), dFdy(h));
      return normalize(abs(det) * sn - sign(det) * (dh.x * r1 + dh.y * r2));
    }
    float paH3(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float paN3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(paH3(i), paH3(i + vec3(1,0,0)), f.x), mix(paH3(i + vec3(0,1,0)), paH3(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(paH3(i + vec3(0,0,1)), paH3(i + vec3(1,0,1)), f.x), mix(paH3(i + vec3(0,1,1)), paH3(i + vec3(1,1,1)), f.x), f.y), f.z); }
    vec2 paH22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
    // the nearest point of a jittered grid: x its distance and z the next one's (in cells), y a hash of which it is
    vec4 paCell(vec2 p, float jit){
      vec2 i = floor(p), f = fract(p); float b1 = 9.0, b2 = 9.0; vec2 bi = vec2(0.0);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y)), o = g + 0.5 + (paH22(i + g) - 0.5) * jit - f; float d = dot(o, o);
        if (d < b1) { b2 = b1; b1 = d; bi = i + g; } else if (d < b2) b2 = d;
      }
      return vec4(sqrt(b1), paHash(bi + 0.37), sqrt(b2), 0.0);
    }
    // as paCell, and o: from here to the nearest point, in cells
    vec4 paCellO(vec2 p, float jit, out vec2 o){
      vec2 i = floor(p), f = fract(p); float b1 = 9.0; vec2 bi = vec2(0.0); o = vec2(0.0);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y)), q = g + 0.5 + (paH22(i + g) - 0.5) * jit - f; float d = dot(q, q);
        if (d < b1) { b1 = d; bi = i + g; o = q; }
      }
      return vec4(sqrt(b1), paHash(bi + 0.37), 0.0, 0.0);
    }
    // how much of a mark s metres across can be seen: none under a pixel and a half, all of it from four pixels up
    float paVis(float s){ return smoothstep(1.5, 4.0, s / paPx); }
    // v past t, with an edge one pixel soft
    float paStep(float t, float v){ float w = max(fwidth(v), 1e-4) * 0.7; return smoothstep(t - w, t + w, v); }
    // a line w metres wide, d metres off: under a pixel it widens and pales, so it keeps its weight on the rock
    float paLine(float d, float w){ float ww = max(w, paPx * 1.5); return (1.0 - smoothstep(0.5 * ww - 0.5 * paPx, 0.5 * ww + 0.5 * paPx, d)) * min(1.0, w / ww); }
    // metres from where n crosses t
    float paIso(float n, float t){ return abs(n - t) * paPx / max(fwidth(n), 1e-5); }
    // a stack of bands, each its own shade, with soft seams
    float paBand(float x, float s){ float i = floor(x), fw = clamp(fwidth(x), 0.02, 1.0); return mix(paHash(vec2(i - 1.0, s)), paHash(vec2(i, s)), smoothstep(0.0, fw, fract(x))); }

    // wall: the rock; grass: what grows on rock and ground; soil: the ground; acc: the rock's one accent; flower: the ground's
    struct PaPal { vec3 wall; vec3 wall2; vec3 wall3; vec3 soil; vec3 grass; vec3 acc; vec3 flower; vec4 rock; vec4 cov; vec4 more; };
    #define PA_ADD(i, q) { float a_ = (q); o.wall += a_ * uPWall[i]; o.wall2 += a_ * uPWall2[i]; o.wall3 += a_ * uPWall3[i]; o.soil += a_ * uPSoil[i]; o.grass += a_ * uPGrass[i]; o.acc += a_ * uPAcc[i]; o.flower += a_ * uPFlower[i]; o.rock += a_ * uPRock[i]; o.cov += a_ * uPCov[i]; o.more += a_ * uPMore[i]; }
    // t in thirds, the step chosen by d (0..1) so that, block by block, the thirds come out as often as t asks; k: how
    // far apart the blocks can be told (0: not at all, so t as it is)
    float paQ(float t, float d, float k){ return mix(t, clamp(floor(t * 3.0 + d) / 3.0, 0.0, 1.0), k); }
    // which stretch a point is in: bands of height, two flanks on some of them, and the summit. Across a border the
    // blocks go over a few at a time: some all of one stretch, some a third or two thirds of the way to the next (d: the
    // block's own draw, k: how far apart blocks can be told from here)
    PaPal paPal(vec3 p, float d, float k){
      PaPal o; o.wall = vec3(0.0); o.wall2 = vec3(0.0); o.wall3 = vec3(0.0); o.soil = vec3(0.0); o.grass = vec3(0.0); o.acc = vec3(0.0); o.flower = vec3(0.0); o.rock = vec4(0.0); o.cov = vec4(0.0); o.more = vec4(0.0);
      // (where the world has said which stretch the rock is of (vPaint, one more than its place), that one)
      if (vPaint > 0.5) { int i = int(vPaint - 0.5); PA_ADD(i, 1.0) return o; }
      float jit = (paN3(p * 0.035) - 0.5) * 10.0 + (paN3(p * 0.19 + 7.0) - 0.5) * 3.0;
      float tp = max(uPlace.w, 1.0), f = (p.y + jit) / tp, e = mix(2.0, 7.0, k) / tp;
      float t1 = paQ(smoothstep(uTiers.x - e, uTiers.x + e, f), d, k), t2 = paQ(smoothstep(uTiers.y - e, uTiers.y + e, f), d, k);
      float t3 = paQ(smoothstep(uTiers.z - e, uTiers.z + e, f), d, k), t4 = paQ(smoothstep(uTiers.w - e, uTiers.w + e, f), d, k);
      float s2 = paQ(smoothstep(0.1, 0.4, sin(atan(p.z - uPlace.z, p.x - uPlace.x) - uStartA)), fract(d * 7.31), k);
      float sm = paQ((1.0 - smoothstep(35.0, 45.0, length(p.xz - uPlace.xz) + jit * 0.3)) * smoothstep(uPlace.y - 13.0, uPlace.y - 7.0, p.y + jit * 0.3), fract(d * 3.7), k);
      float ks = 1.0 - sm;
      PA_ADD(0, (1.0 - t1) * ks) PA_ADD(1, (t1 - t2) * (1.0 - s2) * ks) PA_ADD(2, (t1 - t2) * s2 * ks)
      PA_ADD(3, (t2 - t3) * (1.0 - s2) * ks) PA_ADD(4, (t2 - t3) * s2 * ks) PA_ADD(5, (t3 - t4) * ks) PA_ADD(6, t4 * ks) PA_ADD(7, sm)
      return o;
    }

    // c made v times as bright and s times as rich: the one way a surface's colour is let vary, so its hue holds
    vec3 paTone(vec3 c, float v, float s){ float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return max(mix(vec3(l), c, s) * v, 0.0); }

    // Rock, whatever it is made of, is kept light and quiet: its brightness drawn into a band from a middling grey to a
    // pale one and its colour muted, so that the edges of its holds read by light and shade, and nothing of the rock's
    // own darkness or colour hides them.
    vec3 paQuiet(vec3 c){ float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return paTone(c, (0.15 + 0.68 * l) / max(l, 1e-3), 0.8); }

    // Every block of the mountain is one stone of one colour. Its shade is the stretch's own, moved a little: lighter or
    // darker, richer or duller, warmer (toward the stretch's earth) or cooler (toward grey), by drifts a few metres
    // across, so that a face reads as patches of kindred stones; and each block is moved a little more on its own, so no
    // two neighbours are quite alike. b: the block's centre; h: its own draws; k: how far apart blocks can be told
    void paBlockPal(inout PaPal L, vec3 b, vec4 h, float k){
      // which of the stretch's rocks the block is of (wall, wall2, wall3): patches tens of metres across, and beds a
      // few metres deep running through them, so the colour of the stone changes as a climber goes
      float pa = paN3(b * vec3(0.024, 0.05, 0.024) + 13.0), pb = paN3(b * vec3(0.04, 0.16, 0.04) - 7.0);
      L.wall = mix(mix(L.wall, L.wall2, smoothstep(0.44, 0.58, pa)), L.wall3, smoothstep(0.56, 0.68, pb));
      k *= 1.0 - 0.7 * uDetail; // (Reforged: the tone goes by the stone, not by the block, so no square cuts across a stone)
      float n1 = paN3(b * 0.12 + 2.0), n2 = paN3(b * 0.45 + 9.0), n3 = paN3(b * 0.08 - 4.0);
      float v = 1.0 + k * (0.22 * (n1 - 0.5) + 0.1 * (n2 - 0.5) + 0.13 * (h.y - 0.5));
      float s = 1.0 + k * (0.36 * (n2 - 0.5) + 0.2 * (h.z - 0.5));
      float lean = k * clamp((n3 - 0.5) * 2.6 + (h.w - 0.5) * 0.7, -1.0, 1.0);
      vec3 warm = mix(L.wall, L.soil, 0.55), cool = paTone(L.wall, 1.02, 0.45);
      vec3 w = mix(L.wall, lean > 0.0 ? warm : cool, abs(lean) * 0.45);
      // (Reforged: the rock keeps more of its own darkness and colour, earthier and deeper, as a painted texture has it)
      vec3 wt = paTone(w, v, s); float wl = max(dot(wt, vec3(0.2126, 0.7152, 0.0722)), 1e-3);
      L.wall = mix(paQuiet(wt), paTone(wt, (0.12 + 0.72 * wl) / wl, 1.0), uDetail);
      L.soil = paTone(L.soil, 1.0 + k * (0.14 * (n1 - 0.5) + 0.1 * (h.y - 0.5)), 1.0 + k * 0.2 * (h.z - 0.5));
      L.grass = paTone(L.grass, 1.0 + k * (0.12 * (n2 - 0.5) + mix(0.1, 0.04, uDetail) * (h.w - 0.5)), 1.0 + k * mix(0.24, 0.12, uDetail) * (n1 - 0.5));
    }

    // ---- the pen. Ink is near black, warmed a little by what it is drawn on.
    const vec3 PA_INK = vec3(0.028, 0.024, 0.034);
    vec3 paInk(vec3 c, float k){ return mix(c, PA_INK + c * 0.15, k * paInkK); }
    // a dot r metres across, its centre d metres off: under a pixel it widens and pales by its area
    float paDot(float d, float r){ float rr = max(r, paPx * 0.75); return (1.0 - smoothstep(rr - 0.5 * paPx, rr + 0.5 * paPx, d)) * (r / rr) * (r / rr); }
    // stipple: dots on a jittered grid s metres apart, about r metres across, in dens of the cells
    float paStipple(vec2 w, float s, float r, float dens, float seed){
      vec4 c = paCell(w / s + seed, 0.85);
      return paDot(c.x * s, r * (0.7 + 0.6 * fract(c.y * 3.3))) * step(fract(c.y * 7.7 + seed), dens);
    }
    // short strokes, one to a cell of a grid s metres across, each leaning its own way about dir and tapering to its tip
    float paStrokes(vec2 w, float s, vec2 dir, float len, float wid, float dens, float seed){
      vec2 q = w / s, i = floor(q); float ink = 0.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 c = i + vec2(float(x), float(y)), r = paH22(c + seed), o = c + 0.2 + 0.6 * paH22(c + seed + 7.0);
        float a = (r.y - 0.5) * 1.1, ca = cos(a), sa = sin(a);
        vec2 d = vec2(dir.x * ca - dir.y * sa, dir.x * sa + dir.y * ca);
        float L = len * (0.6 + 0.6 * fract(r.x * 13.0)) / s;
        vec2 pq = q - o; float t = clamp(dot(pq, d), 0.0, L);
        ink = max(ink, paLine(length(pq - d * t) * s, wid * (1.0 - 0.7 * t / L)) * step(r.x, dens));
      }
      return ink;
    }

    // bare rock of whatever the stretch is made of: very nearly a solid fill of its colour, its bedding, joints and cracks
    // drawn in ink, and light strokes where whoever drew it caught the sun on it.
    // w: where on the face (along it and up it, or across a top); hi: how much light stroke lies here
    // pb: the middle of the block p is on (what its colours are drawn from: one to a block)
    vec3 paRock(vec3 p, vec3 pb, vec2 w, float top, PaPal L, inout float h, inout float hi){
      vec4 rk = L.rock; float gr = clamp(1.0 - rk.x - rk.y - rk.z - rk.w, 0.0, 1.0), side = 1.0 - top;
      // where its lines run
      float b1 = paN3(p * 0.09), b2 = paN3(p * 0.33 + 5.0), b3 = paN3(p * 1.4 + 9.0);
      // and what colour the block is
      float c1 = paN3(pb * 0.09), c2 = paN3(pb * 0.33 + 5.0), c3 = paN3(pb * 1.4 + 9.0), ca = pb.x + pb.z;
      vec3 W = L.wall, c = W;
      // weathered grain, felt in the relief only
      float m1 = mix(0.5, paN3(p * 4.0 + 1.0), paVis(0.12)), m2 = mix(0.5, paN3(p * 13.0 + 2.0), paVis(0.04)), m3 = mix(0.5, paN3(p * 41.0 + 3.0), paVis(0.012));
      h += (m1 * 0.5 + m2 * 0.3 + m3 * 0.2) * 0.006;
      // the pen lifts now and then along any line it draws
      float lift = smoothstep(0.3, 0.42, paN3(p * 2.2 + 50.0));
      vec3 col = vec3(0.0); float lt = 0.0;
      if (rk.x > 0.01) { // slate: thin tilted plates, some of their edges drawn and the lip above lit, dark seeps, pale veins
        float cl = (p.y + 0.36 * w.x) * 6.0 + b2 * 1.4, fl = fract(cl), on = side * lift * step(0.35, paHash(vec2(floor(cl + 0.5), 4.0)));
        vec3 s = c;
        s = mix(s, paTone(s, 0.8, 1.2), step(0.64, paN3(pb * vec3(0.8, 0.3, 0.8) + 3.0) * 0.7 + c3 * 0.3) * 0.35);
        float gap = paLine(min(fl, 1.0 - fl) / 6.0, 0.006 * (0.5 + paN3(p * 3.0))) * on;
        s = paInk(s, gap * 0.85);
        float l0 = paLine(abs(fract(cl - 0.075 + 0.5) - 0.5) / 6.0, 0.004) * on;
        float qn = paN3(p * 0.5 + 17.0), vein = paLine(paIso(qn, 0.5), 0.012) * step(0.6, paN3(p * 0.11 + 2.0));
        s = mix(s, paTone(W, 1.4, 0.45), vein * 0.85);
        h -= gap * 0.005;
        col += rk.x * s; lt += rk.x * max(0.7 * l0, 0.5 * vein);
      }
      if (rk.y > 0.01) { // sandstone: pale beds and deep ones, their seams drawn with the top lip lit, laminae, varnish, honeycomb
        float by = p.y * 1.25 + b1 * 1.8 + b2 * 0.5, bf = fract(by), on = side * lift * step(0.4, paHash(vec2(floor(by + 0.5), 9.0)));
        // the beds, a block at a time: each block takes the colour of the bed its middle lies in
        float band = paHash(vec2(floor(pb.y * 1.25 + c1 * 1.8 + c2 * 0.5), 5.0));
        vec3 cream = paTone(W, 1.14, 0.75), red = paTone(W, 0.86, 1.15);
        vec3 s = mix(red, c, smoothstep(0.15, 0.5, band));
        s = mix(s, cream, smoothstep(0.65, 0.95, band));
        float lam = fract((p.y - w.x * (0.3 + 0.6 * paHash(vec2(floor(by), 2.0)))) * 20.0);
        s = paInk(s, 0.18 * paLine(min(lam, 1.0 - lam) / 20.0, 0.0025) * side);
        s = paInk(s, 0.8 * paLine(min(bf, 1.0 - bf) / 1.25, 0.007) * on);
        float l0 = paLine(abs(fract(by - 0.016 + 0.5) - 0.5) / 1.25, 0.0045) * on;
        float var = smoothstep(0.55, 0.8, paNoise(vec2(ca * 2.2, pb.y * 0.09 + 3.0))) * side;
        s = mix(s, paTone(s, 0.6, 1.1), step(0.5, var) * 0.35);
        float hm = smoothstep(0.74, 0.86, b2 * 0.6 + b3 * 0.4);
        s = paInk(s, 0.5 * paStipple(w, 0.045, 0.007, 0.45, 2.0) * hm);
        col += rk.y * s; lt += rk.y * 0.7 * l0;
      }
      if (rk.z > 0.01) { // limestone: pale, runnelled by rain with one side of each runnel lit, streaked dark where water runs, pocked
        vec3 s = c;
        float rn = w.x * 16.0 + paNoise(vec2(w.x * 2.5, p.y * 1.2)) * 2.0;
        float rv = side * smoothstep(0.35, 0.7, paN3(p * 0.3 + 2.0)) * lift;
        s = paInk(s, 0.35 * paLine(abs(fract(rn) - 0.5) / 16.0, 0.0025) * rv);
        float l0 = paLine(abs(fract(rn) - 0.62) / 16.0, 0.002) * rv;
        float st = paNoise(vec2(ca * 1.3, pb.y * 0.05 + 7.0)) * 0.7 + paNoise(vec2(ca * 5.0, pb.y * 0.18)) * 0.3;
        s = mix(s, paTone(s, 0.55, 0.8), step(0.62, st) * side * 0.4);
        s = paInk(s, 0.75 * paStipple(w, 0.09, 0.006, 0.35, 3.0));
        col += rk.z * s; lt += rk.z * 0.55 * l0;
      }
      if (rk.w > 0.01) { // basalt: columns with their joints drawn in and one edge of each lit, cross-jointed, pitted with bubbles
        vec3 s; float jt, l0;
        if (top < 0.5) {
          float cx = w.x * 1.6 + paNoise(vec2(p.y * 0.3, w.x * 0.2)) * 0.5, ci = floor(cx), cf = fract(cx);
          float cy = p.y * 1.1 + paHash(vec2(ci, 1.0)) * 7.0, cyf = fract(cy);
          jt = max(paLine(min(cf, 1.0 - cf) / 1.6, 0.012), 0.8 * lift * paLine(min(cyf, 1.0 - cyf) / 1.1, 0.008));
          l0 = paLine(abs(cf - 0.035) / 1.6, 0.005) * lift;
          s = c;
        } else {
          vec4 cc = paCell(w * 1.7, 0.6);
          float ed = (cc.z - cc.x) * 0.5 / 1.7;
          jt = paLine(ed, 0.012); l0 = paLine(abs(ed - 0.02), 0.005) * lift;
          s = c;
        }
        s = paInk(s, 0.9 * jt); h -= jt * 0.01;
        s = paInk(s, 0.7 * paStipple(w, 0.035, 0.004, 0.5, 5.0));
        col += rk.w * s; lt += rk.w * 0.65 * l0;
      }
      if (gr > 0.01) { // granite: faint crystals, mica stippled in black and quartz glinting, joints running straight through
        vec4 cr = paCell(w * 50.0, 1.0); float kx = cr.y;
        vec3 xt = kx < 0.5 ? paTone(c, 1.0, 1.03) : kx < 0.75 ? paTone(c, 1.025, 0.95) : c * 0.98;
        vec3 s = mix(c, xt, paVis(0.016));
        s = paInk(s, 0.6 * paStipple(w, 0.016, 0.0026, 0.22, 1.0));
        float jx = w.x * 0.42 + b1 * 0.6, jy = (top > 0.5 ? w.y * 0.42 : p.y * 0.55) + b2 * 0.6;
        float jxo = step(0.45, paHash(vec2(floor(jx + 0.5), 7.0))), jyo = step(0.5, paHash(vec2(floor(jy + 0.5), 8.0)));
        float jd = max(paLine(abs(fract(jx + 0.5) - 0.5) / 0.42, 0.01) * jxo, paLine(abs(fract(jy + 0.5) - 0.5) / 0.55, 0.008) * jyo * lift);
        s = paInk(s, 0.85 * jd); h -= jd * 0.01;
        col += gr * s; lt += gr * 0.8 * paStipple(w + 0.31, 0.03, 0.0035, 0.2, 7.0);
      }
      // cracks, meandering through some stretches of every rock and round its corners, one lip of each catching the light
      float cn = paN3(p * vec3(0.8, 0.45, 0.8) + 21.0), cm = smoothstep(0.5, 0.68, paN3(p * 0.15 + 31.0));
      float ck = paLine(paIso(cn, 0.5), 0.013 * (0.4 + paN3(p * 3.0 + 2.0))) * cm;
      float cs = (cn - 0.5) * paPx / max(fwidth(cn), 1e-5);
      lt = max(lt, 0.7 * paLine(abs(cs - 0.016), 0.005) * cm * lift);
      float cn2 = paN3(p * 2.6 + 41.0);
      ck = max(ck, paLine(paIso(cn2, 0.5), 0.005) * cm * lift * smoothstep(0.35, 0.5, abs(cn - 0.5) * 3.0 + 0.2));
      col = paInk(col, 0.9 * ck); h -= ck * 0.012;
      // and here and there light hatching, where the sun lay on the rock as it was drawn
      float hp = paStep(0.66, paN3(p * 0.7 + 61.0) * 0.7 + b3 * 0.3);
      lt = max(lt, 0.55 * hp * paStrokes(w, 0.05, vec2(0.6, 0.8), 0.045, 0.003, 0.7, 31.0));
      hi += lt * (1.0 - ck);
      return col;
    }

    // earth: soil, nearly a solid fill, with damp patches, grit stippled in, and pebbles and now and then a stone, paler
    // and duller than the soil, each ringed in ink with a spot of light on it; in a bank, layers of it
    vec3 paSoil(vec3 p, vec2 w, float bank, PaPal L, inout float h, inout float hi){
      float n1 = paN3(p * 0.45), n2 = paN3(p * 2.1 + 4.0);
      vec3 s = L.soil * (0.93 + 0.14 * n1);
      s *= 1.0 + (mix(0.5, n2, paVis(0.15)) - 0.5) * 0.1;
      s = mix(s, paTone(s, 0.78, 1.1), paStep(0.62, n1 * 0.6 + n2 * 0.4) * 0.5);
      s *= mix(1.0, 0.95 + 0.1 * mix(0.5, paBand(p.y * 9.0 + n2, 3.0), paVis(0.1)), bank);
      s = paInk(s, 0.55 * paStipple(w, 0.028, 0.0024, 0.55, 2.0));
      vec3 st = paTone(s, 1.3, 0.5);
      vec2 po; vec4 pb = paCellO(w * 18.0, 0.9, po);
      float pr = 0.16 + 0.2 * fract(pb.y * 13.1), on = step(fract(pb.y * 7.3), 0.3 - 0.2 * bank), pv = paVis(0.03);
      float pd = pb.x / pr + (mix(0.5, paN3(p * 120.0), paVis(0.005)) - 0.5) * 0.4, pm = (1.0 - smoothstep(0.9, 1.0, pd)) * on;
      vec3 pc = st * (0.85 + 0.3 * fract(pb.y * 31.7));
      vec3 det = paInk(mix(s, pc, pm), 0.85 * paLine(abs(pd - 1.0) * pr / 18.0, 0.0025) * on);
      s = mix(mix(s, st, 0.04), det, pv);
      float pl = 1.0 - smoothstep(0.6, 1.0, length(po + pr * vec2(-0.34, 0.38)) / (pr * 0.24));
      h += pm * sqrt(max(1.0 - pd * pd, 0.0)) * pr / 18.0 * 0.6 * pv;
      vec2 so_; vec4 sb = paCellO(w * 2.6 + 7.0, 0.8, so_);
      float sr = 0.18 + 0.14 * fract(sb.y * 5.3), so = step(fract(sb.y * 3.7), 0.1 - 0.05 * bank), sv = paVis(0.2);
      float sd = sb.x / sr + (paN3(p * 14.0) - 0.5) * 0.35, sm = (1.0 - smoothstep(0.93, 1.0, sd)) * so;
      vec3 sc = paTone(L.soil, 1.35, 0.45) * (0.9 + 0.2 * fract(sb.y * 17.3)) * (1.0 + (mix(0.5, paN3(p * 18.0), paVis(0.03)) - 0.5) * 0.1);
      vec3 sdet = paInk(mix(s, sc, sm), 0.9 * paLine(abs(sd - 1.0) * sr / 2.6, 0.004) * so);
      s = mix(s, sdet, sv);
      float sl = 1.0 - smoothstep(0.7, 1.0, length(so_ + sr * vec2(-0.32, 0.36)) / (sr * 0.42));
      h += sm * sqrt(max(1.0 - sd * sd, 0.0)) * sr / 2.6 * 0.5 * sv;
      hi = max(pm * pl * pv * 0.55, sm * sl * sv * 0.6);
      return s;
    }
    // grass over the earth: crisp-edged drifts of it, sun-bleached in places, its blades drawn in dark strokes with light
    // ones among them, flowers in it, all of the stretch's one colour. bank: on a face, where the blades stand up it
    vec3 paGrass(vec3 p, vec2 w, vec3 under, float amt, float bank, PaPal L, inout float h, inout float hi){
      float g0 = paN3(p * 0.3 + 11.0) * 0.55 + paN3(p * 1.3 + 2.0) * 0.3 + mix(0.5, paN3(p * 6.0), paVis(0.08)) * 0.15;
      float g = paStep(1.0 - amt, g0);
      vec3 gc = L.grass * (0.93 + 0.14 * paN3(p * 0.6 + 1.0)) * (0.97 + 0.06 * mix(0.5, paN3(p * 4.0 + 6.0), paVis(0.1)));
      gc = mix(gc, paTone(gc, 1.1, 0.75), paStep(0.7, paN3(p * 1.7 + 8.0)) * 0.4);
      float ang = paN3(p * 0.5 + 3.0) * 9.0;
      vec2 dir = bank > 0.5 ? vec2(0.0, 1.0) : vec2(cos(ang), sin(ang));
      float dk = paStrokes(w, 0.045, dir, 0.05, 0.0035, 0.8, 1.0), lt = paStrokes(w + 0.013, 0.05, dir, 0.04, 0.003, 0.45, 9.0);
      gc = mix(gc, gc * 0.3 + PA_INK * 0.5, dk * 0.85 * paInkK);
      vec4 fl = paCell(w * 20.0 + 3.0, 0.9);
      float fm = paDot(fl.x / 20.0, 0.009) * step(fl.y, L.more.x * 0.3), fk = fract(fl.y * 17.3);
      vec3 fc = L.flower * (0.85 + 0.25 * fk);
      gc = mix(gc, fc, fm);
      h += g * (lt - dk) * 0.003;
      hi = mix(hi, lt * 0.75 * (1.0 - fm) + fm * 0.5, g);
      return mix(under, gc, g);
    }
    // moss: cushions, a flat shape of a deep green, stippled dark and light
    vec3 paMossCol(vec3 p, vec2 w, PaPal L, out float hi){
      vec3 m = paTone(L.grass, 0.72, 0.85) * (0.94 + 0.12 * paN3(p * 1.1)) * (0.96 + 0.08 * mix(0.5, paN3(p * 7.0), paVis(0.05)));
      m = paInk(m, 0.45 * paStipple(w, 0.02, 0.0028, 0.6, 4.0));
      hi = 0.6 * paStipple(w + 0.007, 0.025, 0.0025, 0.4, 8.0);
      return m;
    }
    // where moss grows on bare rock: a crisp-edged shape, now and then, on open rock; insets and corners where the
    // rock closes in stay bare stone (nook: 0 open … 1 shut in)
    float paMoss(vec3 p, float amt, float nook){
      float m = paN3(p * 0.9 + 13.0) * 0.5 + paN3(p * 3.3 + 1.0) * 0.3 + mix(0.5, paN3(p * 13.0), paVis(0.03)) * 0.2 - nook * 0.4;
      return paStep(1.0 - amt * 0.75, m) * step(0.005, amt);
    }
    // lichen: rosettes a few centimetres across, in the stretch's accent, scattered as thick as it has them (amt)
    float paLichen(vec3 p, vec2 w, float amt){
      vec4 lc = paCell(w * 9.0 + 11.0, 0.9);
      float r = 0.12 + 0.2 * fract(lc.y * 9.1), dens = smoothstep(0.58, 0.82, paN3(p * 0.37 + 9.0)) * amt;
      float rim = lc.x / r + (mix(0.5, paN3(p * 70.0), paVis(0.008)) - 0.5) * 0.5;
      float m = (1.0 - smoothstep(0.8, 1.0, rim)) * step(fract(lc.y * 5.7), dens);
      return mix(dens * 0.1, m, paVis(0.04));
    }

    // ---- Reforged: every block painted as a dense texture, 64 texels to the metre (32 to a half-metre block), the way
    // a detailed resource pack paints its blocks, with a normal map under it: stones set in the rock, each its own
    // shade, rounded over at their edges with sunk joints between, so the light itself runs over them; and every texel
    // a little off its neighbours in tone and in tilt. Each scale gives way to its own average once it is too small to
    // see (the stones, then the texels), so far off a face is just its blocks' colours, and nothing shimmers.
    const float PA_TX = 64.0;
    // the middle of the texel p lies in (pushed a hair into the rock, so a face on a texel boundary keeps to one)
    vec3 paTq(vec3 p, vec3 n){ return (floor((p - n * 0.004) * PA_TX) + 0.5) / PA_TX; }
    vec2 paTq2(vec2 w){ return (floor(w * PA_TX) + 0.5) / PA_TX; }
    float paTH(vec3 q, float s){ return paH3(floor(q * PA_TX) + s); }
    // a texel's draw, clumped with its neighbours' so the texture reads as patches, not salt and pepper
    float paTN(vec3 q, float s){ return mix(paTH(q, s), paN3(q * PA_TX * 0.4 + s), 0.65); }
    // how much of a mark s metres across is drawn: only once it is big enough to read easily, well before it is too
    // small to see, so a face never turns to grain. (Measured on the pixel's footprint across both its sides, as a
    // texture is filtered: a top seen aslant, as nearly every top is seen, keeps its texture well out from the feet.)
    float paVisR(float s){ return smoothstep(2.0, 6.0, s / paPxR); }
    // stones laid on a face, sc metres apart (across, up): x how far in from the stone's edge, y its own draw,
    // zw from here to its middle (metres)
    vec4 paStones(vec2 w, vec2 sc, float jit, float seed){
      vec2 q = w / sc, i = floor(q), f = fract(q); float b1 = 9.0, b2 = 9.0; vec2 bi = vec2(0.0), bo = vec2(0.0);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y)), o = (g + 0.5 + (paH22(i + g + seed) - 0.5) * jit - f) * sc; float d = dot(o, o);
        if (d < b1) { b2 = b1; b1 = d; bi = i + g; bo = o; } else if (d < b2) b2 = d;
      }
      return vec4(0.5 * (sqrt(b2) - sqrt(b1)), paHash(bi + seed + 0.37), bo);
    }
    // ---- the five rocks, each laid as it lies. kind: 0 slate, 1 sandstone, 2 limestone, 3 basalt, 4 granite. A block is of
    // its stretch's rock; where two stretches meet, of one or the other block by block (r: the block's own draw)
    float paKindRF(vec4 rk, float r){
      float c = rk.x; if (r < c) return 0.0; c += rk.y; if (r < c) return 1.0; c += rk.z; if (r < c) return 2.0; c += rk.w; if (r < c) return 3.0; return 4.0;
    }
    // where y lies among bands about h apart, each edge pushed off true by up to half of jit*h: x the band, y how far to
    // its nearer edge, z where it starts, w how deep it is
    vec4 paBands(float y, float h, float jit, float seed){
      float k = floor(y / h), b0 = (k + (paHash(vec2(k, seed)) - 0.5) * jit) * h;
      if (y < b0) { k -= 1.0; b0 = (k + (paHash(vec2(k, seed)) - 0.5) * jit) * h; }
      float b1 = (k + 1.0 + (paHash(vec2(k + 1.0, seed)) - 0.5) * jit) * h;
      if (y >= b1) { k += 1.0; b0 = b1; b1 = (k + 1.0 + (paHash(vec2(k + 1.0, seed)) - 0.5) * jit) * h; }
      return vec4(k, min(y - b0, b1 - y), b0, b1 - b0);
    }
    // rock laid down in beds (as paStones: x how far in from a joint, y the piece's draw, zw from here to its middle):
    // beds about h deep, waving by wv and thickening and thinning along their length, and joints about l apart, wavy and
    // leaning by lean, running through only some of the beds and thin as cracks. paRow: the bed's band (as paBands)
    vec4 paRow = vec4(0.0);
    vec4 paBeds(vec2 w, float h, float wv, float l, float lean, float seed){
      float y = w.y + wv * (paN3(vec3(w.x * 0.7 / h * 0.1, 0.0, seed)) - 0.5) * 2.0 + wv * 0.5 * (paN3(vec3(w.x * 3.0, 1.0, seed)) - 0.5);
      vec4 r = paBands(y, h, 0.9, seed); paRow = r;
      float u = w.x + lean * w.y + 0.08 * l * (paN3(vec3(0.0, w.y * 3.0, seed + 5.0)) - 0.5);
      vec4 c = paBands(u, l, 0.9, seed + 7.0);
      float on = step(0.45, paHash(vec2(r.x, c.x) + seed + 1.7)), cj = mix(9.0, c.y * 2.2, on);
      float id = paHash(vec2(r.x, on > 0.5 ? c.x : 0.0) + seed);
      return vec4(min(r.y, cj), id, (on > 0.5 ? c.z + 0.5 * c.w - u : 0.0), r.z + 0.5 * r.w - y);
    }
    // columns seen end on: their middles on a hexagonal lattice s apart, each pushed off true by jit (as paStones)
    vec4 paHexSt(vec2 w, float s, float jit, float seed){
      vec2 i = floor(vec2(w.x / s - w.y / (s * 1.7320508), w.y / (s * 0.8660254))); float b1 = 9.0, b2 = 9.0; vec2 bi = vec2(0.0), bo = vec2(0.0);
      for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
        vec2 g = i + vec2(float(x), float(y));
        vec2 o = vec2(g.x + 0.5 * g.y, g.y * 0.8660254) * s + (paH22(g + seed) - 0.5) * jit * s - w; float d = dot(o, o);
        if (d < b1) { b2 = b1; b1 = d; bi = g; bo = o; } else if (d < b2) b2 = d;
      }
      return vec4(0.5 * (sqrt(b2) - sqrt(b1)), paHash(bi + seed + 0.37), bo);
    }
    // The stones of a rock (as paStones), and what else it has there, set alongside: paRx a mark of its own (0..1: a
    // honeycomb pit, a runnel, a vein, a ripple, a pan), paRh how far the rock's own shape raises (+) or sinks (-) the
    // face (m), paRk how high a stone stands out of its joints, paRed the joint's half-width and how far in from it a
    // stone is rounded over.
    float paRx = 0.0, paRh = 0.0, paRk = 0.0, paFacet = 0.0; vec2 paRed = vec2(0.0);
    // stones of mixed sizes, as broken rock lies: now and then a big one is broken into a cluster of small
    vec4 paStonesV(vec2 w, vec2 sc, float jit, float seed){
      vec4 st = paStones(w, sc, jit, seed);
      if (fract(st.y * 5.31) < 0.18) { vec4 s2 = paStones(w, sc * 0.55, 0.85, seed + 7.7); st = vec4(min(st.x, s2.x), s2.y, s2.zw); }
      return st;
    }
    // w pushed about by a metres at f to the metre, and a third of that at four times f: so a joint wanders and kinks
    // as a crack in rock does, and nothing is ruled
    vec2 paWarp(vec2 w, float a, float f, float seed){
      return w + a * (vec2(paN3(vec3(w * f, seed)), paN3(vec3(w * f, seed + 9.0))) - 0.5) + a * 0.33 * (vec2(paN3(vec3(w * f * 4.0, seed + 3.0)), paN3(vec3(w * f * 4.0, seed + 5.0))) - 0.5);
    }
    vec4 paStRF(float kind, vec2 w, float top){
      paRx = 0.0; paRh = 0.0; paFacet = 0.0;
      if (kind < 0.5) { // slate: thin plates stacked, now and then one standing proud; on a top, the cleaved face of a plate
        if (top > 0.5) { // (long, angular, laid along the cleavage)
          vec2 wr = vec2(0.8776 * w.x - 0.4794 * w.y, 0.4794 * w.x + 0.8776 * w.y);
          vec4 st = paStones(wr, vec2(0.7, 0.2), 0.7, 1.0); paRed = vec2(0.004, 0.012); paRk = 0.003 + 0.006 * fract(st.y * 7.3); paFacet = 0.04; return st;
        }
        // (in packets a hand or two thick, each standing out of the face by its own amount, fine laminae within)
        vec4 st = paBeds(w, 0.16, 0.04, 0.8, 0.4, 1.0);
        paRed = vec2(0.004, 0.012); paRk = 0.004 + 0.03 * paHash(vec2(paRow.x, 4.0));
        float lam = abs(fract((w.y - paRow.z) / 0.018 + 0.3 * paN3(vec3(w.x * 2.0, 0.0, 3.0))) - 0.5);
        paRx = 1.0 - smoothstep(0.06, 0.16, lam); paRh = -0.0012 * paRx;
        return st;
      }
      if (kind < 1.5) { // sandstone: beds, wavy, broken by a joint now and then, some honeycombed low down; on a top, rippled slabs
        if (top > 0.5) {
          vec4 st = paStones(w, vec2(0.7, 0.55), 0.6, 2.0); paRed = vec2(0.008, 0.05); paRk = 0.012; paFacet = 0.05;
          vec2 dir = vec2(cos(st.y * 6.283), sin(st.y * 6.283));
          float rp = sin(dot(w, dir) * 70.0 + 3.0 * paN3(vec3(w * 2.0, 1.0)));
          paRx = 0.5 + 0.5 * rp; paRh = 0.0012 * rp; return st;
        }
        vec4 st = paBeds(w, 0.26, 0.08, 1.8, 0.1, 2.0);
        // (some beds stand proud of the rest, weathered back less)
        paRed = vec2(0.006, 0.05); paRk = 0.008 + 0.03 * paHash(vec2(paRow.x, 4.0));
        float hc = step(0.62, paHash(vec2(paRow.x, 11.0))) * (1.0 - smoothstep(0.2, 0.75, (paRow.w * 0.5 - st.w) / paRow.w));
        if (hc > 0.0) { vec4 pc = paStones(w, vec2(0.055), 0.9, 5.0); float pit = smoothstep(0.004, 0.014, pc.x) * hc; paRx = pit; paRh = -0.007 * pit; }
        return st;
      }
      if (kind < 2.5) { // limestone: rounded blocks fluted by the rain; on a top, a pavement of clints split by deep grikes
        if (top > 0.5) {
          vec4 st = paStones(w, vec2(0.7, 0.55), 0.5, 3.0); paRed = vec2(0.022, 0.02); paRk = 0.006; paFacet = 0.03;
          // (a shallow pan dissolved into some clints)
          vec2 pc = st.zw + (paH22(vec2(st.y * 91.0, 3.0)) - 0.5) * 0.15; float pr = 0.05 + 0.06 * fract(st.y * 13.1);
          float pan = (1.0 - smoothstep(pr * 0.6, pr, length(pc))) * step(0.88, fract(st.y * 5.7));
          paRx = pan; paRh = -0.005 * pan; return st;
        }
        // (thick beds cut by joints into blocks, the edges rounded away by the rain)
        vec4 st = paBeds(paWarp(w, 0.16, 1.4, 31.0), 0.4, 0.04, 0.75, 0.04, 3.0);
        paRed = vec2(0.01, 0.07); paRk = 0.012 + 0.02 * paHash(vec2(paRow.x, 4.0)); paFacet = 0.05;
        // (runnels down the faces of some stones, fading down from the stone's top)
        float fl = 0.5 + 0.5 * cos(6.2832 * (w.x + 0.012 * paN3(vec3(0.0, w.y * 4.0, 7.0))) / 0.055);
        float on = step(0.45, fract(st.y * 3.7)) * smoothstep(-0.1, 0.05, -st.w);
        paRx = fl * on; paRh = -0.004 * fl * on; return st;
      }
      if (kind < 3.5) { // basalt: columns, each two faces of a prism, cracked across; on a top, their hexagonal ends
        if (top > 0.5) {
          vec4 st = paHexSt(w, 0.34, 0.22, 4.0); paRed = vec2(0.006, 0.02); paRk = 0.008;
          // (some ends dished, some domed)
          paRh = (fract(st.y * 7.7) < 0.5 ? -0.008 : 0.006) * (1.0 - min(dot(st.zw, st.zw) / 0.03, 1.0));
          return st;
        }
        w.x += 0.06 * (paN3(vec3(0.0, w.y * 0.35, 3.0)) - 0.5);
        vec4 c = paBands(w.x, 0.34, 0.6, 4.0);
        float sh = paHash(vec2(c.x, 2.0)) * 0.5;
        float t = (w.x - c.z) / c.w, rp = 0.35 + 0.3 * paHash(vec2(c.x, 5.0));
        // (cracked across now and then, the crack thin, bowed and leaning a little)
        float cy = w.y + sh + 0.05 * (t - 0.5) * (paHash(vec2(c.x, 6.0)) - 0.5) * 4.0 + 0.04 * (t - 0.5) * (t - 0.5);
        vec4 r = paBands(cy, 0.7, 0.9, 4.0 + fract(c.x * 0.618) * 13.0);
        paRed = vec2(0.008, 0.012); paRk = 0.004;
        paRh = 0.075 * min(t / rp, (1.0 - t) / (1.0 - rp)) + 0.006 * smoothstep(0.0, 0.06, (cy - r.z));
        return vec4(min(c.y, r.y * 2.5), paHash(vec2(c.x, r.x) + 4.0), c.z + 0.5 * c.w - w.x, r.z + 0.5 * r.w - cy);
      }
      // granite: big blocks rounded at their corners by the weather, a vein of quartz now and then; on a top, broad slabs
      if (top > 0.5) { // (broad rounded domes, few joints, and now and then a pan the weather has worn in)
        vec4 st = paStones(paWarp(w, 0.2, 0.8, 41.0), vec2(1.1, 0.9), 0.6, 5.0); paRed = vec2(0.012, 0.16); paRk = 0.04; paFacet = 0.02;
        vec2 pc = st.zw + (paH22(vec2(st.y * 77.0, 5.0)) - 0.5) * 0.3; float pr = 0.08 + 0.08 * fract(st.y * 11.3);
        float pan = (1.0 - smoothstep(pr * 0.5, pr, length(pc))) * step(0.75, fract(st.y * 3.9));
        paRx = pan; paRh = -0.01 * pan; return st;
      }
      // (a tor: huge blocks stacked on curved sheeting joints, their corners worn heavily round)
      vec2 wg = vec2(w.x, w.y + 0.12 * sin(w.x * 1.1 + 2.0 * paN3(vec3(w.x * 0.3, 0.0, 5.0))));
      vec4 st = paBeds(paWarp(wg, 0.22, 0.9, 37.0), 0.75, 0.0, 1.1, 0.06, 5.0);
      paRed = vec2(0.012, 0.18); paRk = 0.06; paFacet = 0.04;
      float vein = (1.0 - smoothstep(0.004, 0.009, abs(paN3(vec3(w * 1.1, 13.0)) - 0.5))) * step(0.55, paN3(vec3(w * 0.25, 17.0)));
      paRx = vein; paRh = 0.002 * vein;
      return st;
    }
    // how far a stone has risen out of its joint (0 in the joint, 1 once rounded over): steep at its edge, a pillow across
    float paStE(float d, vec2 ed){ float p = 1.0 - clamp((d - ed.x) / ed.y, 0.0, 1.0); return 1.0 - p * p * p; }
    // the rock's relief (metres out from the face), smooth: each stone risen out of its joint, tilted on its own so no
    // two catch the sun alike, its face pitted, and the rock's own shape on it
    float paRockHRF(float kind, vec2 w, float top){
      vec4 st = paStRF(kind, w, top);
      float e = paStE(st.x, paRed), tilt = dot(st.zw, vec2(fract(st.y * 17.3), fract(st.y * 29.1)) - 0.5) * 0.04;
      // (split into a few flat planes meeting in ridges, as broken stone is, rather than a cushion)
      float f = 0.0;
      if (paFacet > 0.0) {
        float a = fract(st.y * 41.7) * 6.2832; f = -1.0;
        for (int i = 0; i < 3; i++) { float ai = a + float(i) * 2.0944 + (fract(st.y * (13.1 + float(i) * 7.3)) - 0.5) * 0.9; f = max(f, dot(-st.zw, vec2(cos(ai), sin(ai)))); }
      }
      return e * (paRk + paRh + tilt - paFacet * f + 0.0016 * paN3(vec3(w * 32.0, 7.0)));
    }
    // how big the rock's stones are (m): their detail and relief are drawn while that can be told apart
    float paKindSz(float kind, float top){ return top > 0.5 ? 0.3 : kind < 0.5 ? 0.16 : kind < 1.5 ? 0.26 : kind < 2.5 ? 0.4 : kind < 3.5 ? 0.34 : 0.7; }
    // the colour of the rock: e (out) how far the stone has risen out of its joint here
    vec3 paRockRF(float kind, vec3 q, vec2 w, float top, PaPal L, float cm, float fq, out float e){
      vec4 st = paStRF(kind, w, top);
      float rx = paRx; vec4 row = paRow;
      vec4 rk = L.rock; float gr = step(3.5, kind);
      float sv = paVisR(paKindSz(kind, top) * 0.7), tv = paVisR(1.0 / PA_TX), mv = paVisR(0.03);
      vec3 W = L.wall;
      // (how quietly a face is painted: 0 as it was, 1 where hands go in Reforged; fq 0.6 is a face as it was)
      float qq = clamp((0.6 - fq) / 0.48, 0.0, 1.0);
      // the stone's own shade, warmer or cooler
      float sd = st.y, s2 = fract(sd * 13.7), s3 = fract(sd * 71.3), odd = fract(sd * 37.1);
      vec3 warm = mix(W, L.soil, 0.5), cool = paTone(W, 1.0, 0.35);
      // (stones differ in value as they do in a painted texture: a few notably pale, a few dark, most between)
      float vv = sd < 0.12 ? 0.78 : sd > 0.88 ? 1.2 : 0.9 + 0.2 * (sd - 0.12) / 0.76;
      vv = 1.0 + (vv - 1.0) * (1.0 - 0.7 * qq);
      vec3 sc_ = paTone(mix(W, s2 > 0.5 ? warm : cool, abs(s2 - 0.5) * 0.3), vv, 0.9 + 0.2 * s3);
      // now and then an odd stone: of the rock's accent, or pale
      sc_ = mix(sc_, mix(W, L.acc, 0.35), step(0.975, odd) * 0.5 * (1.0 - 0.6 * qq));
      sc_ = mix(sc_, paTone(W, 1.15, 0.6), step(0.94, odd) * step(odd, 0.975) * 0.5);
      if (top < 0.5) {
        if (kind < 0.5) { // slate: each plate its own tone, now and then a rusty one, a sheen along the top of some
          float rh = paHash(vec2(row.x, 13.0));
          sc_ = paTone(sc_, 0.9 + 0.2 * rh, 1.0);
          sc_ = mix(sc_, paTone(mix(sc_, vec3(0.55, 0.3, 0.15), 0.45), 1.0, 1.1), step(0.93, paHash(vec2(row.x, 17.0))) * 0.6);
          sc_ = mix(sc_, paTone(sc_, 1.12, 0.8), step(row.z + row.w - 0.012, w.y) * step(0.6, rh) * 0.5 * mv);
          sc_ *= 1.0 - 0.07 * rx * mv;
        } else if (kind < 1.5) { // sandstone: the beds banded cream to rust, laid across in fine cross-bedding; pits darker
          float bd = paHash(vec2(row.x, 5.0));
          sc_ *= 1.0 + (0.24 * fract(row.x * 0.5 + 0.25 * bd) - 0.14) * (1.0 - 0.7 * qq); // (bed by bed, lighter and darker)
          sc_ = mix(sc_, bd < 0.35 ? paTone(mix(sc_, L.soil, 0.35), 0.9, 1.15) : bd > 0.7 ? paTone(sc_, 1.12, 0.75) : sc_, 0.8);
          float sl = (paHash(vec2(row.x, 7.0)) - 0.5) * 1.2, cb = abs(fract((w.x * sl + w.y - row.z) / 0.022) - 0.5);
          sc_ *= 1.0 - 0.07 * (1.0 - smoothstep(0.08, 0.2, cb)) * mv;
          sc_ = mix(sc_, paTone(sc_, 0.72, 1.1), rx * 0.6 * (1.0 - 0.8 * qq));
        } else if (kind < 2.5) { // limestone: the runnels hold a little shadow; a fossil now and then
          sc_ *= 1.0 - 0.07 * rx;
          float fo = step(0.92, fract(sd * 19.3)) * mv;
          if (fo > 0.0) { float fr = length(st.zw + (paH22(vec2(sd * 47.0, 1.0)) - 0.5) * 0.12); sc_ = mix(sc_, paTone(sc_, 0.8, 1.0), fo * step(fr, 0.03) * step(0.6, fract(fr * 110.0))); }
        } else if (kind < 3.5) { // basalt: a brown rind weathered on some columns
          sc_ = mix(sc_, paTone(mix(sc_, L.soil, 0.5), 1.05, 1.0), step(0.7, fract(sd * 3.1)) * 0.35);
        } else { // granite: a pale vein of quartz; rust bleeding from some joints
          sc_ = mix(sc_, paTone(W, 1.35, 0.3), rx * 0.75);
          float ru = smoothstep(0.6, 0.78, paN3(vec3(w.x * 3.0, w.y * 1.2, 11.0)));
          sc_ = mix(sc_, paTone(sc_ * vec3(1.15, 0.92, 0.72), 0.95, 1.2), ru * 0.45);
        }
        // the rain's dark streaks down the face (least on slate, none on basalt)
        float rs = smoothstep(0.6, 0.82, paN3(vec3(w.x * 6.0, w.y * 0.35, 21.0))) * (kind < 0.5 ? 0.35 : kind < 2.5 ? 1.0 : kind < 3.5 ? 0.0 : 0.6);
        sc_ = mix(sc_, paTone(sc_, 0.72, 0.75), rs * 0.45 * mv * (1.0 - 0.7 * qq));
      } else {
        if (kind > 0.5 && kind < 1.5) sc_ *= 1.0 + 0.05 * (rx - 0.5) * mv; // the ripples
        if (kind > 1.5 && kind < 2.5) sc_ = mix(sc_, paTone(mix(sc_, L.grass, 0.15), 0.8, 1.0), rx * 0.6); // a pan, damp
        if (kind > 2.5 && kind < 3.5) sc_ *= 1.0 + 0.06 * fract(sd * 9.1) - 0.03; // each column end its own shade
        if (kind > 3.5) sc_ = mix(sc_, paTone(mix(sc_, L.grass, 0.1), 0.78, 1.0), rx * 0.55); // a weathering pan
      }
      // painted depth, as a detailed texture has it, so a stone keeps its shape out where the light no longer runs
      // over its relief: shadow gathered where it rounds down into its joint and in the joint deep, and its upper edge
      // (on a top, the edge toward the sun's usual quarter) caught in light
      e = paStE(st.x, paRed);
      float joint = step(st.x, paRed.x), rim = 1.0 - smoothstep(paRed.x, paRed.x + paRed.y * 0.9, st.x);
      vec2 tw = st.zw / max(length(st.zw), 1e-4), ld = top > 0.5 ? vec2(0.6, -0.8) : vec2(0.0, 1.0);
      float upper = smoothstep(-0.3, 0.7, -dot(tw, ld));
      vec3 c = sc_ * mix(1.0 - 0.24 * fq, 1.0, e) * (1.0 + rim * fq * (0.3 * upper - 0.12 * (1.0 - upper)));
      vec3 jc = paTone(W, top > 0.5 ? 0.5 : 0.38, 1.1);
      c = mix(c, jc, joint * (0.2 + 0.8 * fq) * (1.0 - 0.6 * qq) * (kind > 1.5 && kind < 2.5 && top > 0.5 ? 1.25 : top > 0.5 ? 0.75 : 1.0));
      // cracks wandering across the stones
      float cn = paN3(q * vec3(1.3, 0.7, 1.3) + 21.0);
      // (fine and faint: in granite and limestone, where the stone is massive, and hardly at all in bedded rock)
      c = mix(c, paTone(c, 0.72, 1.05), step(abs(cn - 0.5), 0.008) * cm * paVisR(0.05) * fq * (kind > 1.5 && kind < 2.5 || kind > 3.5 ? 0.7 : 0.15));
      vec3 col = mix(W * 0.95, c, sv);
      // the texels: each a little lighter or darker, clumped, blotched at a hand's span; only now and then a speck
      float t1 = paTN(q, 0.5), t2 = paTH(q, 17.3), t3 = paTN(q, 41.9), blot = paN3(q * 6.0 + 3.0);
      col *= mix(1.0, 0.95 + 0.1 * t1, tv) * mix(1.0, 0.95 + 0.1 * blot, paVisR(0.1));
      float clear = e * (1.0 - joint), bas = step(2.5, kind) * step(kind, 3.5);
      float dk = step(0.993 - 0.01 * gr - 0.02 * bas, t2) * tv * clear, lt = step(t2, 0.006 + 0.012 * gr + 0.006 * step(1.5, kind) * step(kind, 2.5)) * tv * clear;
      col = mix(col, paTone(col, 0.78, 1.1), dk * 0.5 * fq);
      col = mix(col, paTone(col, 1.15, 0.75), lt * 0.45 * fq);
      // granite's crystals: feldspar warm among the grey, and dark mica; slate's sheen in faint streaks along the plates
      col = mix(col, paTone(mix(col, L.soil, 0.35), 1.05, 1.1), step(0.75, t3) * gr * tv * 0.35);
      col = mix(col, paTone(col, 0.7, 1.0), step(t3, 0.2) * gr * tv * 0.3);
      col = mix(col, paTone(col, 1.05, 0.75), step(0.88, paN3(vec3(q.x * 2.0, q.y * 40.0, q.z * 2.0))) * step(kind, 0.5) * (1.0 - top) * tv * 0.3);
      return col;
    }
    // moss of many greens, a texel at a time
    vec3 paMossRF(vec3 q, PaPal L){
      float t = paTN(q, 8.1), t2 = paTH(q, 29.3);
      vec3 m = paTone(L.grass, 0.74 + 0.16 * t, 0.92 + 0.16 * paN3(q * 5.0));
      m = mix(m, paTone(L.grass * vec3(1.15, 1.1, 0.7), 0.92, 0.9), step(0.95, t2) * 0.5);
      return mix(paTone(L.grass, 0.82, 0.95), m, paVisR(1.0 / PA_TX));
    }
    // how much grass covers the ground here (amt: the stretch's green)
    float paGrassCov(vec3 q, float amt){
      float g0 = paN3(q * 0.3 + 11.0) * 0.55 + paN3(q * 1.6 + 2.0) * 0.32 + mix(0.5, paN3(q * 9.0), paVisR(0.1)) * 0.13;
      // (its edge frayed, blade by blade, not a clean step)
      g0 += (paTH(q, 77.0) - 0.5) * 0.09 * paVisR(1.0 / PA_TX);
      // (a fuller turf than the pen draws: the grass runs on in sward, not in scattered patches)
      return step(1.0 - min(amt * 1.3, 1.0), g0) * step(0.005, amt);
    }
    // grass: many greens, some texels dried toward straw, some deep among the blades, and flowers
    // the tufts of grass, and the clods of earth, as high as they stand (0..1), on a face's own coordinates w
    // (each tuft a few centimetres across, highest at its middle where the blades stand, low between; each clod a
    // rounded lump with a crack round it)
    float paTuftRF(vec2 w){ vec4 t = paStones(w, vec2(0.055), 0.95, 21.0); float c = smoothstep(0.0, 0.024, t.x); return c * (0.75 + 0.25 * fract(t.y * 7.3)) * (0.8 + 0.2 * paN3(vec3(w * 9.0, 3.0))); }
    float paClodRF(vec2 w){ vec4 t = paStones(w, vec2(0.05), 0.9, 23.0); return smoothstep(0.002, 0.014, t.x) * (0.7 + 0.3 * fract(t.y * 5.1)); }
    vec3 paGrassRF(vec3 q, vec2 w, PaPal L){
      float tv = paVisR(1.0 / PA_TX), t1 = paTN(q, 3.1), t2 = paTH(q, 9.7), pa = paN3(q * 1.6 + 5.0), cl = paN3(q * 5.0 + 1.0);
      // the green in drifts a stride across, some yellower; in clumps a hand across; the tufts lighter where they stand
      // up and darker down among them; the texels a little off one another; a few dry blades and deep shadows
      vec3 g = mix(L.grass, paTone(L.grass * vec3(1.1, 1.05, 0.8), 1.05, 0.9), smoothstep(0.55, 0.8, pa) * 0.5 * paVisR(0.3));
      g *= (1.0 + 0.2 * (pa - 0.5) * paVisR(0.3)) * (1.0 + 0.25 * (cl - 0.5) * paVisR(0.1)) * mix(1.0, 0.8 + 0.3 * paTuftRF(w), paVisR(0.05));
      g *= mix(1.0, 0.86 + 0.28 * paTH(q, 3.7), tv); // (blade by blade)
      g = paTone(g, 0.8, 0.82); // (a deep, natural green, not a bright one)
      g = mix(g, paTone(L.grass * vec3(1.15, 1.08, 0.7), 1.08, 0.85), step(0.95, t2) * 0.5 * tv);
      g = mix(g, paTone(L.grass, 0.6, 1.15), step(t2, 0.14) * 0.55 * tv);
      float fl = step(1.0 - 0.025 * L.more.x, paTH(q, 55.5)) * step(0.5, paN3(q * 1.1 + 7.0));
      return mix(g, L.flower * (0.85 + 0.3 * t1), fl * tv);
    }
    // earth: texels of many browns, dark clods and pale grit, pebbles with a lit top, layered in a bank
    vec3 paSoilRF(vec3 q, vec2 w, float bank, PaPal L){
      float tv = paVisR(1.0 / PA_TX), t1 = paTN(q, 1.3), t2 = paTH(q, 7.9), cl = paN3(q * 4.0 + 2.0);
      vec3 s = L.soil * mix(1.0, 0.92 + 0.16 * t1, tv) * (1.0 + 0.3 * (cl - 0.5) * paVisR(0.1)) * mix(1.0, 0.68 + 0.42 * paClodRF(w), paVisR(0.045));
      s *= 1.0 + bank * 0.1 * (paHash(vec2(floor(q.y * 14.0 + paN3(q * 2.0) * 2.0), 3.0)) - 0.5) * paVis(0.07);
      s = mix(s, paTone(s, 0.72, 1.1), step(0.975, t2) * tv * 0.5);
      s = mix(s, paTone(s, 1.2, 0.55), step(t2, 0.025) * tv * 0.7);
      vec4 pb = paStones(w + 3.7, vec2(0.09), 0.9, 3.0);
      float on = step(0.93, pb.y) * paVisR(0.05), pr = step(0.012, pb.x);
      vec3 pc = paTone(mix(L.wall, L.soil, 0.45), 0.95 + 0.2 * fract(pb.y * 7.0), 0.6) * (1.0 + 0.25 * step(pb.x, 0.03) * clamp(-pb.w * 30.0, -1.0, 1.0));
      return mix(s, pc, on * pr);
    }
    // where moss lies on the stones: in patches, thicker on tops, and on a face creeping out of the joints first
    // (jb: how near a joint the point is, 0..1)
    float paMossOnRF(vec3 q, float top, float moss, float hold, float jb){
      float mm = paN3(q * 2.2 + 13.0) * 0.6 + paN3(q * 7.0 + 1.0) * 0.3 + mix(0.5, paTH(q, 8.8), paVisR(1.0 / PA_TX)) * 0.1;
      mm += (top > 0.5 ? 0.04 : 0.1) * jb * smoothstep(0.45, 0.7, mm);
      return step(1.0 - moss * (top > 0.5 ? 0.6 : 0.22) * (1.0 - hold), mm) * step(0.005, moss);
    }
    // the relief at texel scale (metres out from the face): the tooth of the stone, cracks cut into it, moss lying on
    // it, and where there is earth its clods, or the blades of its grass
    float paTexHRF(vec3 q, float top, PaPal L, float earth, float moss, float hold, float cm, float jb){
      float h = 0.0022 * paTN(q, 3.3) - 0.005 * step(abs(paN3(q * vec3(1.3, 0.7, 1.3) + 21.0) - 0.5), 0.011) * cm;
      h = mix(h, 0.003 + 0.004 * paTN(q, 8.1), paMossOnRF(q, top, moss, hold, jb));
      if (earth < 0.01) return h;
      float he = 0.004 * paTN(q, 1.3);
      if (top > 0.5) he = mix(he, 0.002 + 0.006 * paTN(q, 3.1) * paTH(q, 9.7), paGrassCov(q, moss));
      return mix(h, he, earth);
    }
    // the relief at the scale of stones, clods and tufts (metres out from the face), smooth, so the light runs over it
    // (gc: how much grass is here)
    float paSmoothHRF(float kind, vec2 w, float top, float earth, float gc){
      float h = 0.0;
      if (earth < 0.99) h = paRockHRF(kind, w, top);
      if (earth > 0.01) {
        float he = mix(0.01 * paClodRF(w), 0.016 * paTuftRF(w), gc * top);
        h = mix(h, he, earth);
      }
      return h;
    }
    // the whole surface of a block of the mountain, Reforged: P the point, w where on the face, U and V the face's
    // directions along w, top: a top or a face. g (out): which way the face is tilted there, along U and V; by (out):
    // how bright the surface is here before it is textured (a top is lifted by this, so its texture is kept)
    vec3 paSurfRF(vec3 P, vec3 N, vec2 w, vec3 U, vec3 V, float top, vec3 bc, vec4 bh, PaPal L, float earth, float moss, float hold, float qk, out vec2 g, out float by){
      float kind = paKindRF(L.rock, fract(bh.y * 7.31)), slab = paN3(bc * 0.3 + 5.0) * 1.4 - 0.2;
      // parallax: close to, the face is drawn as if seen into, its joints and hollows sunk below the stones' crowns and
      // shifting against them as the eye moves (the view's ray followed down into the relief a few steps)
      // (qk, Reforged: on a face of rock where hands go, holds' faces too, none of this, and the stones painted quietly
      // and not raised at all, so a face reads as flat and only a hold's lip as a pale top over a shadow; tops, ground
      // and earth keep it all)
      float qf = qk * (1.0 - top) * (1.0 - earth);
      float pv = paVisR(0.12) * (1.0 - qf);
      if (pv > 0.0) {
        vec3 E_ = normalize(cameraPosition - P); float en = max(dot(E_, N), 0.35);
        vec2 et = vec2(dot(E_, U), dot(E_, V)) / en, off = vec2(0.0);
        float gc0 = top > 0.5 ? paGrassCov(paTq(P, N), moss) : 0.0, hm = 0.03 * pv;
        for (int i = 0; i < 3; i++) off = -et * max(hm - paSmoothHRF(kind, w + off, top, earth, gc0) * pv, 0.0) * 0.8;
        w += off; P += U * off.x + V * off.y;
      }
      vec3 q = paTq(P, N); vec2 wq = paTq2(w);
      // (on a face, where hands go, its stones are drawn and raised more quietly: so the edges of its holds stand out)
      float fq = top > 0.5 ? 1.0 : mix(0.6, 0.12, qf);
      float cm = step(0.72 - (slab < 0.3 ? 0.22 : 0.0), paN3(q * 0.22 + 31.0)), e;
      vec3 r = paRockRF(kind, q, wq, top, L, cm, fq, e);
      // lichen: small, close to the rock's own colour, and only where it can be made out
      float lw = 0.4 * paLichen(q, wq, L.more.y * 0.5) * (1.0 - hold) * step(0.3, paTH(q, 4.4)) * paVisR(0.06);
      r = mix(r, paTone(mix(L.acc, r, 0.45), 0.92 + 0.12 * paTH(q, 4.4), 0.7), lw);
      float jb = 1.0 - e, mo = paMossOnRF(q, top, moss, hold, jb);
      // (on a face the moss is darker, and thins out into the rock round its edge)
      float mf = top > 0.5 ? 1.0 : 0.8 * mix(1.0, step(0.35, paTH(q, 61.0)), 1.0 - paMossOnRF(q + 0.04, top, moss, hold, jb));
      r = mix(r, paTone(paMossRF(q, L), top > 0.5 ? 1.0 : 0.84, 1.0), mo * mf);
      const vec3 LW = vec3(0.2126, 0.7152, 0.0722);
      by = mix(dot(L.wall, LW) * 0.95, dot(L.grass, LW) * 0.82, mo);
      // the relief: the stones' (or the clods' and tufts') own, smooth, out to where they can be told apart, and the
      // texels' while they can be
      float gc = top > 0.5 ? paGrassCov(q, moss) : 0.0;
      float sv = mix(paVisR(paKindSz(kind, top) * 0.5) * mix(1.0, 0.5, mo) * (0.55 + 0.45 * fq) * (1.0 - qf), paVisR(0.05), earth), tv = paVisR(1.0 / PA_TX) * (1.0 - 0.4 * qf);
      g = vec2(0.0);
      if (sv > 0.0) {
        float d = max(paPxR, 0.003), h0 = paSmoothHRF(kind, w, top, earth, gc);
        g = vec2(paSmoothHRF(kind, w + vec2(d, 0.0), top, earth, gc) - h0, paSmoothHRF(kind, w + vec2(0.0, d), top, earth, gc) - h0) / d * sv;
        // the shadow a stone casts, as a painted texture has it: on a face from above, on a top from the sun's usual quarter
        float hs = paSmoothHRF(kind, w + (top > 0.5 ? vec2(-0.02, 0.026) : vec2(0.004, 0.032)), top, earth, gc);
        r *= 1.0 - 0.42 * smoothstep(0.002, 0.012, hs - h0) * sv * (1.0 - earth) * (1.0 - 0.9 * qf);
      }
      if (tv > 0.0) {
        float t0 = paTexHRF(q, top, L, earth, moss, hold, cm, jb);
        g += vec2(paTexHRF(paTq(P + U / PA_TX, N), top, L, earth, moss, hold, cm, jb) - t0, paTexHRF(paTq(P + V / PA_TX, N), top, L, earth, moss, hold, cm, jb) - t0) * PA_TX * tv;
      }
      if (earth < 0.01) return r;
      by = mix(by, dot(mix(L.soil, L.grass * 0.95, gc), LW), earth);
      vec3 ea = paSoilRF(q, wq, 1.0 - top, L);
      if (top > 0.5) ea = mix(ea, paGrassRF(q, wq, L), gc);
      else { // a bank of earth: the grass hangs a few ragged texels down from the block's top
        float al = q.x + q.z, dt = (bc.y + 0.125 - q.y) / 0.25;
        float fd = (0.08 + 0.36 * paN3(vec3(al * 7.0, bc.y, 1.0)) + 0.18 * paN3(vec3(al * 28.0, bc.y, 5.0)) + 0.06 * paTH(vec3(al, bc.y, 0.0), 2.0)) * paGrassCov(vec3(q.x, bc.y + 0.12, q.z), moss);
        // (a little shadow under the overhang)
        ea *= 1.0 - 0.22 * step(dt, fd + 0.1) * step(fd, dt) * step(0.01, fd);
        // (roots hanging in the earth under the grass, and stones bedded in it)
        float rn = abs(paN3(vec3((q.x + q.z) * 9.0, q.y * 2.5, 3.0)) - 0.5), roots = (1.0 - smoothstep(0.012, 0.03, rn)) * (1.0 - smoothstep(0.05, 0.4, dt)) * step(0.01, fd);
        ea = mix(ea, paTone(L.soil, 0.55, 1.1), roots * 0.7 * paVisR(0.03));
        vec4 bs = paStones(wq + 9.1, vec2(0.16), 0.9, 7.0);
        float bon = step(0.9, bs.y) * step(0.012, bs.x) * paVisR(0.08);
        ea = mix(ea, paTone(mix(L.wall, L.soil, 0.55), (0.7 + 0.2 * fract(bs.y * 9.0)) * (1.0 + 0.2 * clamp(-bs.w * 12.0, -1.0, 1.0)), 0.8), bon);
        ea = mix(ea, paTone(paGrassRF(q, wq, L), 0.88, 1.0), step(dt, fd));
      }
      return mix(r, ea, earth);
    }`;

  // per stretch (look) the same material: the stretch is found from where each point is. U: the shared uniforms
  // (paint: the geometry says which stretch each vertex is painted as, aPaint; without it, by height. A define, not a
  // missing attribute read as 0: a disabled attribute reads whatever value was last set at its index)
  // (load speed) The style's detail (uDetail: 0 in Ink, 1 in Reforged and Ghostlight) is fixed when the stone's
  // program is compiled, so the compiler drops what the style does not draw: Ink's program is a quarter the work to
  // build, and is drawn the same. The value is read whenever three builds the program; render.js setStyle marks every
  // stone material to be built again when it changes. (Keyed on the name uDetail: if it is renamed, nothing is fixed.)
  function detailFixed(m, U) {
    Object.defineProperty(m.defines, 'PA_DETAIL', { enumerable: true, get: () => { const v = +U.uDetail.value; return Number.isInteger(v) ? v + '.0' : String(v); } });
    const ob = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => { ob(s, r); s.fragmentShader = s.fragmentShader.replace(/uniform float[^;]*\buDetail\b[^;]*;/, '$&\n#define uDetail PA_DETAIL\n'); };
  }
  function stoneMaterial(U, paint) {
    THREE = root.THREE;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.5 });
    // (load speed: painted or not is a uniform, uPaintOn, not a define, so both are one program; without paint aPaint is
    // not read, see above)
    m.defines = { PA_STONE: '' };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.uniforms.uPaintOn = { value: paint ? 1 : 0 };
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aMisc; varying vec4 vMisc; varying vec3 vWP; varying vec3 vWN; varying float vPaint;\nattribute float aPaint; uniform float uPaintOn;\n' + DISP)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMisc = aMisc; vWP = position; vWN = normal; transformed += paDisp(position, aMisc.y) + aBevel * uBevel;\nvPaint = uPaintOn > 0.5 ? aPaint : 0.0;\n');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\n' + STONE)
        .replace('#include <color_fragment>', `#include <color_fragment>
          { vec3 N = normalize(vWN); vec3 an = abs(N); float up = N.y;
            vec3 P = vWP; float kind = vMisc.y;
            paPx = max(length(fwidth(P)) * 0.7, 1e-4); paPxR = max(sqrt(length(dFdx(P)) * length(dFdy(P))), 1e-4);
            // the pen draws its finer marks less firmly into what is far off, fading them gently into the fill
            paInkK = 1.0 - 0.75 * smoothstep(10.0, 60.0, length(vViewPosition));
            float su = an.x > an.z ? P.z : P.x;
            vec2 wuv = vec2(su, P.y), tuv = P.xz;
            paHUV = an.y > 0.6 ? tuv : wuv;
            if (kind < 1.5 || (kind > 3.5 && kind < 4.5)) { // the mountain: rock, the holds on it, the far slopes
              float far = step(3.5, kind), hold = step(0.5, kind) * (1.0 - far);
              // the block (voxel) this point is on: everything about its colour and what lies on it is drawn once for
              // the whole block, so blocks differ from one another but no colour runs across one. From far enough off
              // that blocks cannot be told apart, the slope takes their average instead.
              vec3 BS = vec3(0.5, 0.25, 0.5), bi = floor((P - N * 0.01) / BS), bc = (bi + 0.5) * BS;
              float bk = smoothstep(3.0, 7.0, 0.5 / paPx);
              vec4 bh = vec4(paH3(bi + 0.31), paH3(bi + 17.7), paH3(bi + 5.13), paH3(bi + 9.91));
              vec3 PB = mix(P, bc, bk);
              PaPal L = paPal(PB, bh.x, bk);
              paBlockPal(L, bc, bh, bk);
              paWallY = dot(L.wall, vec3(0.2126, 0.7152, 0.0722));
              float ao = vMisc.w > 1.5 ? vMisc.w - 2.0 : 1.0;
              ao = mix(1.0, ao, 0.35);
              // whether a block is earth or bare rock is the block's, not a blend
              float earth = clamp(vMisc.z, 0.0, 1.0) * (1.0 - hold);
              earth = mix(earth, step(paH3(bi + 41.0) * 0.98 + 0.01, earth), bk);
              float topW = smoothstep(0.6, 0.85, up), moss = L.cov.x * (1.0 - hold);
              vec3 cw = vec3(0.0), ct = vec3(0.0); float hw = 0.0, ht = 0.0, iw = 0.0, it = 0.0;
              if (uDetail > 0.5) {
                ao = mix(ao, mix(1.0, vMisc.w > 1.5 ? vMisc.w - 2.0 : 1.0, 0.7), uDetail);
                vec3 Uw = an.x > an.z ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), X = vec3(1.0, 0.0, 0.0), Y = vec3(0.0, 1.0, 0.0), Z = vec3(0.0, 0.0, 1.0);
                vec2 gw = vec2(0.0), gt = vec2(0.0); float bw = 0.0, bt = 0.0;
                if (topW < 0.999) cw = paSurfRF(P, N, wuv, Uw, Y, 0.0, bc, bh, L, earth, moss, hold, 1.0 - step(0.5, uGhost), gw, bw);
                // (Reforged: a nub, a knob standing out of the face, has a front of one plain pale stone, a cue only holds have)
                cw = mix(cw, paTone(L.wall, 1.12, 0.85), step(vMisc.x, -0.5) * (1.0 - step(0.5, uGhost)) * 0.85);
                if (topW > 0.001) ct = paSurfRF(P, N, tuv, X, Z, 1.0, bc, bh, L, earth, moss, hold, 1.0 - step(0.5, uGhost), gt, bt);
                paBaseY = mix(bw, bt, topW); paLiftK = mix(1.3, 1.1, earth);
                // (a normal map: the face tilted as its relief runs, laid on the light in place of the pen's bumps)
                paNW = -mix(gw.x * Uw + gw.y * Y, gt.x * X + gt.y * Z, topW);
              } else {
              if (topW < 0.999) { // a face: rock, or where it is only a step high, a bank of earth
                float hr = 0.0, he = 0.0, ir = 0.0, ie = 0.0, mh;
                // (where hands go, the face's own marks are drawn lightly and its lichen sparse and muted, so the
                // edges of its holds are what stand out on it)
                float ik = paInkK; paInkK *= 0.45;
                vec3 r = paRock(P, PB, wuv, 0.0, L, hr, ir);
                paInkK = ik; ir *= 0.6;
                float lw = 0.25 * paLichen(P, wuv, L.more.y) * (1.0 - hold);
                r = mix(r, mix(L.acc, r, 0.45) * (0.92 + 0.16 * paN3(PB * 9.0)), lw); ir *= 1.0 - lw;
                float mw = paMoss(PB, moss * 0.3, 0.0); vec3 mc = paMossCol(PB, wuv, L, mh);
                r = mix(r, mc, mw); ir = mix(ir, mh, mw); hr += mw * 0.01;
                vec3 e = r;
                if (earth > 0.01) { e = paSoil(PB, wuv, 1.0, L, he, ie); e = paGrass(PB, wuv, e, moss * 0.35, 1.0, L, he, ie); }
                cw = mix(r, e, earth); hw = mix(hr, he, earth); iw = mix(ir, ie, earth);
              }
              if (topW > 0.001) { // a top: bare rock on a ledge, or ground, grassed as the stretch is green
                float hr = 0.0, he = 0.0, ir = 0.0, ie = 0.0, mh;
                vec3 r = paRock(P, PB, tuv, 1.0, L, hr, ir);
                float lt_ = 0.9 * paLichen(P + 3.0, tuv, L.more.y) * (1.0 - hold);
                r = mix(r, L.acc * (0.92 + 0.16 * paN3(PB * 9.0)), lt_); ir *= 1.0 - lt_;
                float mt = paMoss(PB, moss * 0.45, 0.0); vec3 mc = paMossCol(PB, tuv, L, mh);
                r = mix(r, mc, mt); ir = mix(ir, mh, mt); hr += mt * 0.012;
                vec3 e = r;
                if (earth > 0.01) { e = paSoil(PB, tuv, 0.0, L, he, ie); e = paGrass(PB, tuv, e, moss, 0.0, L, he, ie); }
                ct = mix(r, e, earth); ht = mix(hr, he, earth); it = mix(ir, ie, earth);
              }
              }
              vec3 col = mix(cw, ct, topW); paH = mix(hw, ht, topW); paHi = mix(iw, it, topW);
              col *= 1.0 + 0.12 * hold;
              // snow lies on whole blocks: on the tops, and plastered over some of the faces
              float sg = paN3(PB * 0.6 + 4.0) * 0.55 + paN3(PB * 2.3 + 1.0) * 0.25 + paN3(PB * 9.0) * 0.2;
              float sw = sg + 0.18 + (paN3(PB * vec3(1.5, 6.0, 1.5)) - 0.5) * 0.25, tw = 1.12 - 0.1 * L.cov.y;
              float snow = L.cov.y * mix(step(tw, sw) * smoothstep(-0.35, -0.1, up), step(0.38 - 0.25 * L.cov.y, sg), topW);
              col = mix(col, vec3(0.86, 0.9, 0.98) * (0.95 + 0.08 * bh.y) * (1.0 + uDetail * paVisR(1.0 / PA_TX) * (0.05 * paTN(paTq(P, N), 6.0) - 0.025)), snow);
              paHi = mix(paHi, 0.8 * paStipple(topW > 0.5 ? tuv : wuv, 0.05, 0.003, 0.3, 17.0), snow);
              // sulfur crusts round the vents
              float sf = L.cov.z * step(0.6, paN3(PB * 0.7 + 21.0) * 0.6 + paN3(PB * 3.1) * 0.4) * step(0.5 - 0.35 * topW, bh.z) * (1.0 - hold);
              // (Reforged: a crust in patches over the stones, its colour leaning to the rock's, not a block of flat yellow)
              if (uDetail > 0.5) sf *= 0.7 * mix(1.0, step(0.42, paTN(paTq(P, N), 23.0)), paVisR(1.0 / PA_TX));
              col = mix(col, L.acc * (0.9 + 0.2 * bh.w), sf * 0.85);
              // wet rock is darker; puddles stand on wet ground
              float wet = max(L.cov.w, uWet);
              float puddle = step(0.64, paN3(PB * 0.5) * 0.7 + paN3(PB * 2.0) * 0.3) * step(0.9, up) * wet * earth * (1.0 - snow);
              col *= (1.0 - 0.3 * puddle) * (1.0 - 0.15 * wet * (1.0 - topW));
              // chalk where people have held on
              float ch = vMisc.x * hold * smoothstep(0.25, 0.75, paN3(P * 23.0) * 0.7 + paN3(P * 41.0) * 0.3 + 0.15 * step(0.5, up));
              col = mix(col, vec3(0.88, 0.87, 0.84), ch * 0.8);
              diffuseColor.rgb = col * ao;
              if (paBaseY >= 0.0) paBaseY = mix(mix(paBaseY, 0.88, snow), 0.88, ch * 0.8) * mix(1.0, 0.9, sf * 0.85) * (1.0 - 0.3 * puddle) * (1.0 - 0.15 * wet * (1.0 - topW)) * ao;
              paHi *= paInkK * (1.0 - puddle) * (1.0 - ch);
              paRough = mix(mix(0.92, 0.74, uDetail * (1.0 - earth)), 0.1, puddle); // (Reforged: bare stone takes a little sheen)
              paRough = mix(paRough, 0.45, snow * 0.5);
              paRough = mix(paRough, 0.18, uIce * snow);
              paH *= 1.0 - snow * 0.7;
              // (Reforged: snow hides the stones' relief under its own, soft drifts combed by the wind)
              if (uDetail > 0.5 && snow > 0.0) {
                vec2 sw2 = topW > 0.5 ? tuv : wuv; float sd2 = 0.02 * paVisR(0.05);
                float s0 = paN3(vec3(sw2 * vec2(2.5, 7.0), 31.0)), su2 = paN3(vec3((sw2 + vec2(sd2, 0.0)) * vec2(2.5, 7.0), 31.0)), sv2 = paN3(vec3((sw2 + vec2(0.0, sd2)) * vec2(2.5, 7.0), 31.0));
                vec2 sg = vec2(su2 - s0, sv2 - s0) / max(sd2, 1e-4) * 0.012 * paVisR(0.05);
                paNW = mix(paNW, -(topW > 0.5 ? sg.x * vec3(1.0, 0.0, 0.0) + sg.y * vec3(0.0, 0.0, 1.0) : sg.x * (an.x > an.z ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)) + sg.y * vec3(0.0, 1.0, 0.0)), snow);
              }
            } else if (kind < 2.5) { // wood: grain along the length, greyed where it faces the sky
              float ax = vMisc.z; float along = ax < 0.5 ? vWP.x : ax < 1.5 ? vWP.y : vWP.z;
              float across = ax < 0.5 ? vWP.y + vWP.z : ax < 1.5 ? vWP.x + vWP.z : vWP.x + vWP.y;
              float gr = mix(0.5, paNoise(vec2(along * 0.7, across * 38.0)), paVis(0.03)), kn = paNoise(vec2(along * 3.0, across * 6.0));
              diffuseColor.rgb *= (0.9 + 0.14 * gr) * (1.0 - 0.2 * paStep(0.82, kn));
              if (uDetail > 0.5) { // Reforged: boards a few texels wide, each its own tone, dark grain running along them
                float aq = floor(along * PA_TX * 0.5), xq = floor(across * PA_TX), bt = PA_TX / 8.0, bd = floor(xq / bt);
                float gl = paHash(vec2(floor(aq / (2.0 + 6.0 * paHash(vec2(xq, 1.0)))), xq));
                float wt = (0.86 + 0.28 * paHash(vec2(bd, 3.1))) * (0.92 + 0.16 * paH3(vec3(aq, xq, 7.0))) * (1.0 - 0.28 * step(0.82, gl)) * (1.0 - 0.3 * step(bt - 0.5, mod(xq, bt)) * paVis(0.2));
                diffuseColor.rgb *= mix(1.0, wt, paVisR(1.0 / PA_TX));
              }
              paH = gr * 0.004; paHi = 0.45 * paStep(0.66, gr) * paVis(0.03) * paInkK;
              diffuseColor.rgb = mix(diffuseColor.rgb, paTone(diffuseColor.rgb, 1.2, 0.35), 0.35 * max(up, 0.0));
              paRough = 0.82;
            } else if (kind < 3.5) { // dressed stone in courses, each block a shade lighter or darker, worn at the arrises, some mossed
              vec3 vb = floor((P - N * 0.01) / vec3(0.5, 0.25, 0.5));
              PaPal L = paPal((vb + 0.5) * vec3(0.5, 0.25, 0.5), paH3(vb + 0.31), smoothstep(3.0, 7.0, 0.5 / paPx));
              float flat_ = step(0.6, an.y), row = floor(P.y / 0.25 + 1e-3);
              vec2 g = flat_ > 0.5 ? vec2(P.x + 0.5 * mod(floor(P.z / 0.5), 2.0), P.z / 0.5) : vec2(su + 0.5 * mod(row, 2.0), P.y / 0.25);
              vec2 gi = floor(g), gf = fract(g);
              // each stone's own draws: which stone it is, and which face of the wall
              vec3 sk = vec3(gi, floor(dot(P - N * 0.01, an) / 0.5) + 7.0 * sign(dot(N, vec3(1.0, 2.0, 3.0))));
              float sh1 = paH3(sk + 1.7), sh2 = paH3(sk + 8.3), sh3 = paH3(sk + 4.1);
              float sy = flat_ > 0.5 ? 0.5 : 0.25;
              float dj = min(min(gf.x, 1.0 - gf.x), min(gf.y, 1.0 - gf.y) * sy);
              float joint = paLine(dj, 0.012), lift = smoothstep(0.3, 0.42, paN3(P * 2.2 + 50.0));
              vec3 c = paTone(diffuseColor.rgb, mix(1.0, 0.92 + 0.16 * paHash(gi + 0.5), paVis(0.25)), mix(1.0, 0.85 + 0.3 * paHash(gi + 3.7), paVis(0.25)));
              paWallY = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
              c = paInk(c, joint * mix(0.45, 0.9, lift));
              c *= 1.0 - 0.15 * step(0.8, sh1) * (1.0 - flat_) * paVis(0.25);
              float ay = flat_ > 0.5 ? gf.y * 0.5 - 0.018 : (1.0 - gf.y) * 0.25 - 0.018;
              float arris = max(paLine(abs(ay), 0.005), 0.6 * paLine(abs(gf.x - 0.018), 0.004)) * lift;
              if (uDetail > 0.5) { // Reforged: each stone a texture of its own, pale mortar between, lit along its top and left
                vec3 q = paTq(P, N); float suq = an.x > an.z ? q.z : q.x;
                vec2 gq = flat_ > 0.5 ? vec2(q.x + 0.5 * mod(floor(q.z / 0.5), 2.0), q.z / 0.5) : vec2(suq + 0.5 * mod(floor(q.y / 0.25), 2.0), q.y / 0.25);
                vec2 qi = floor(gq), qf = fract(gq);
                float ex = min(qf.x, 1.0 - qf.x), ey = min(qf.y, 1.0 - qf.y) * sy, tv = paVisR(1.0 / PA_TX), sv = paVisR(0.15);
                float mj = step(min(ex, ey), 0.016);
                vec3 base = diffuseColor.rgb, st = paTone(base, 0.88 + 0.22 * paHash(qi + 0.5), 0.82 + 0.36 * paHash(qi + 3.7));
                float lit = step((1.0 - qf.y) * sy, 0.045) + 0.6 * step(qf.x, 0.045) - step(qf.y * sy, 0.04) - 0.6 * step(1.0 - qf.x, 0.04);
                st *= 1.0 + 0.13 * clamp(lit, -1.0, 1.0) * sv;
                float t1 = paTN(q, 2.2), t2 = paTH(q, 12.9);
                st *= mix(1.0, 0.94 + 0.12 * t1, tv) * (0.93 + 0.14 * mix(0.5, paN3(q * 7.0 + vec3(qi, 1.0)), paVisR(0.1)));
                st = mix(st, paTone(st, 0.72, 1.1), step(0.985, t2) * tv * 0.7);
                st = mix(st, paTone(st, 1.18, 0.7), step(t2, 0.012) * tv * 0.6);
                // a crack across some stones, a chip out of some corners
                float ck = step(abs(paN3(q * vec3(2.2, 1.4, 2.2) + vec3(qi, 3.0)) - 0.5), 0.02) * step(0.6, paHash(qi + 9.1));
                float chip = step(length(vec2(min(qf.x, 1.0 - qf.x), min(qf.y, 1.0 - qf.y) * sy)), 0.05) * step(0.85, paHash(qi + floor(qf * 2.0) + 4.4));
                st = mix(st, paTone(base, 0.6, 1.05), max(ck * 0.8, chip * 0.45) * paVisR(0.05));
                vec3 mortar = paTone(base, 1.04, 0.3) * mix(1.0, 0.94 + 0.12 * t1, tv);
                mortar = mix(mortar, paMossRF(q, L), step(1.0 - L.cov.x * 0.6, paN3(q * 3.0 + 1.0)) * step(0.005, L.cov.x));
                c = mix(c, mix(st, mortar, mj), paVisR(0.05));
                arris = 0.0;
              }
              float mo = step(1.0 - L.cov.x * 0.4, paN3((vb + 0.5) * 0.45 + 3.0) * 0.6 + up * 0.3 + sh2 * 0.2) * paVis(0.25);
              float mh; vec3 mc = paMossCol((vb + 0.5) * vec3(0.5, 0.25, 0.5), flat_ > 0.5 ? P.xz : wuv, L, mh); mo *= step(0.005, L.cov.x);
              if (uDetail > 0.5) { mc = paMossRF(paTq(P, N), L); mh = 0.0; }
              c = mix(c, mc, mo);
              float snow = L.cov.y * step(0.35, up + (sh3 - 0.5) * 0.5);
              diffuseColor.rgb = mix(c, vec3(0.86, 0.91, 1.0), snow);
              paHi = mix(0.65 * arris, mh, mo) * (1.0 - snow) * paInkK;
              paH = -joint * 0.015 + (paN3(P * 14.0) - 0.5) * 0.004 * paVis(0.03);
              paRough = 0.9;
            } else if (kind < 5.5) { // lamp glass
              paEmit = diffuseColor.rgb * vMisc.x; paRough = 0.3;
            } else if (kind < 6.5) { // rope and iron
              diffuseColor.rgb *= 0.8 + 0.3 * mix(0.5, paNoise(tuv * 30.0), paVis(0.03)); paRough = 0.75;
            } else if (kind < 7.5) { // plate: strakes 1.5 m deep, butts 2 m apart and a third of the way on from the strake below
              vec2 g = an.y > 0.6 ? vec2(P.x, P.z) / vec2(2.0, 1.5) : vec2(su, P.y) / vec2(2.0, 1.5);
              g.x += 0.375 * mod(floor(g.y), 4.0);
              vec2 gi = floor(g), gf = fract(g);
              float seam = max(paLine(min(gf.y, 1.0 - gf.y) * 1.5, 0.014), paLine(min(gf.x, 1.0 - gf.x) * 2.0, 0.012));
              vec3 c = paTone(diffuseColor.rgb, mix(1.0, 0.95 + 0.1 * paHash(gi + 2.3), paVis(1.0)), 1.0);
              diffuseColor.rgb = paInk(c, seam * 0.75);
              paH = -seam * 0.01; paRough = 0.62;
            } else if (kind < 8.5) { // iron: bolt heads on a half-metre grid
              vec2 g = (an.y > 0.6 ? P.xz : vec2(su, P.y)) / 0.5 + 0.5, d = (fract(g) - 0.5) * 0.5;
              float bolt = paDot(length(d), 0.022);
              diffuseColor.rgb = paInk(diffuseColor.rgb * (0.94 + 0.1 * mix(0.5, paNoise(paHUV * 6.0), paVis(0.1))), bolt * 0.7);
              paHi = 0.5 * bolt * paInkK; paH = bolt * 0.004; paRough = 0.68;
            } else { // brick in running bond: courses a third of a cell, bricks a quarter metre long
              float row = floor((an.y > 0.6 ? P.z / 0.125 : P.y / 0.08333) + 1e-3);
              vec2 g = an.y > 0.6 ? vec2(P.x / 0.25 + 0.5 * mod(row, 2.0), P.z / 0.125) : vec2(su / 0.25 + 0.5 * mod(row, 2.0), P.y / 0.08333);
              vec2 gi = floor(g), gf = fract(g);
              float dj = min(min(gf.x, 1.0 - gf.x) * 0.25, min(gf.y, 1.0 - gf.y) * (an.y > 0.6 ? 0.125 : 0.08333));
              float joint = paLine(dj, 0.009);
              vec3 c = paTone(diffuseColor.rgb, mix(1.0, 0.9 + 0.2 * paHash(gi + 0.7), paVis(0.08)), mix(1.0, 0.85 + 0.3 * paHash(gi + 5.1), paVis(0.08)));
              diffuseColor.rgb = paInk(c, joint * 0.55);
              paH = -joint * 0.006; paRough = 0.9;
            }
            if (uGhost > 0.5) {
              // Weather at three scales: a wash of damp, broken patches and salt flecks.
              // Work on the face's own lattice, right down to the last chip of paint.
              vec2 tile = (floor(paHUV * 24.) + .5) / 24.;
              float fleck = paHash(tile * 24.), stain = paNoise(tile * 1.6) * .68 + paNoise(tile * 5.) * .32;
              float visible = paVis(.125), light = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
              vec3 paint = diffuseColor.rgb;
              if (kind < 1.5 || (kind > 2.5 && kind < 3.5)) {
                // Blue slate with pale fractured seams, and verdigris lichen
                // sheltered in its broken edges. Leave chalked holds clear.
                vec2 bed = tile * vec2(1.2, 7.);
                float seam = abs(fract(bed.y + .38 * paNoise(bed) + bed.x * .34) - .5);
                float vein = step(seam, .052) * step(.46, stain);
                float crust = step(.68, stain + .14 * (fleck - .5));
                float bare = (1. - step(.5,kind) * step(kind,1.5)) * (1. - smoothstep(.42,.78,light));
                paint = mix(paint, vec3(.075,.216,.158) * (.68 + .6 * fleck), bare * crust * .66);
                paint += vec3(.09,.125,.13) * vein * bare;
              } else if (kind < 2.5) {
                // Driftwood: ink-dark splits, silvered fibres, the occasional knot.
                float ax = vMisc.z;
                vec2 uv = ax < .5 ? vec2(P.x,P.y+P.z) : ax < 1.5 ? vec2(P.y,P.x+P.z) : vec2(P.z,P.x+P.y);
                vec2 grain = floor(uv * vec2(10.,35.));
                grain.y += floor(2.4 * paNoise(grain * vec2(.09,.18)));
                float fibre = paNoise(grain * vec2(.24,1.));
                paint *= .75 + .5 * step(.44,fibre) - .38 * step(.78,fibre);
                paint += vec3(.08,.081,.076) * step(fibre,.14);
              } else if (kind > 4.5 && kind < 5.5 && vMisc.x == 0. && an.y < .5) {
                // Clusters of lit rooms, with narrow glazing bars that
                // disappear in the distance. Sample at each pane's centre.
                vec2 pane = abs(fract(paHUV * 2.) - .5);
                float sash = smoothstep(.408,.47,max(pane.x,pane.y)) * paVis(.32);
                vec2 room = (floor(paHUV * 2.) + .5) * .5;
                float lit = smoothstep(.46,.65,paNoise(room * vec2(.39,.30) + dot(P,N) * .61));
                paint *= 1. - .65 * sash;
                paEmit += vec3(1.7,.52,.108) * lit * (1. - sash) * (.57 + .43 * stain);
              } else if (kind > 5.5) {
                // Rain-darkened quay slabs. A few catches of reflected sky are
                // much bluer than the dry concrete. Rust streaks on ship plate.
                if (kind < 6.5 && light > .32) {
                  vec2 joint = abs(fract(tile / 1.5) - .5);
                  float groove = step(.478, max(joint.x,joint.y));
                  float pools = step(.57,stain + .055 * fleck) * step(.8,up);
                  paint *= vec3(.53,.61,.72) * (.72 + .28 * step(.43,stain)) * (1. - .57 * groove);
                  paint = mix(paint,vec3(.092,.163,.22) + vec3(.13,.19,.21) * step(.75,stain),pools);
                  paint *= 1. + .33 * step(.93,fleck) - .46 * step(fleck,.07);
                } else if (kind > 6.5 && kind < 8.5) {
                  float rust = paNoise(tile * vec2(6.,.9)) + .36 * (stain - .5);
                  paint = mix(paint,vec3(.24,.072,.037),step(.74, rust) * .58);
                  paint += vec3(.12,.17,.18) * step(.96,fleck) * step(.59,stain);
                }
              }
              float weight = kind > 5.5 && kind < 6.5 && light > .32 ? paVis(.45) : visible;
              diffuseColor.rgb = mix(diffuseColor.rgb, paint, weight);
              // Keep a cool midtone on small holds, even under a roof. The
              // darker underside makes the depth of each projection visible.
              if (vMisc.x < -.5 || (kind > .5 && kind < 1.5)) {
                float face = mix(.33, 1., smoothstep(-1., 0., up)) + .65 * max(up, 0.);
                float worn = .83 + .28 * stain + .18 * (fleck - .5) * visible;
                paEmit += vec3(.059,.11,.117) * face * worn * (1. - smoothstep(5.,12.,length(vViewPosition)));
              }
            }
          }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = paRough;')
        // where the rock was pushed off true, each face is lit as the flat facet it now is
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
          if (uFacet > 0.0) { vec3 fN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); fN *= sign(dot(fN, normal) + 1e-6);
            normal = normalize(mix(normal, fN, uFacet)); nonPerturbedNormal = normal; }`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = paBump(-vViewPosition, normal, paH);\nif (uDetail > 0.5) normal = normalize(normal + mat3(viewMatrix) * paNW);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += paEmit;')
        // (a soft face of earth, terrain.js hillsInk, says so in the scene's alpha: the ink leaves it be)
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif (abs(vMisc.x - 0.5) < 0.01 && vMisc.y < 0.5) gl_FragColor.a = 0.98;');
    };
    m.customProgramCacheKey = () => 'pa-stone';
    detailFixed(m, U);
    return m;
  }

  // How far each corner of a tile's voxel rock would draw back to blunt the edges it stands on: the upright arrises of a
  // block by up to ra, the lips over a top by no more than rl (a hand takes the lip where it truly is), and nothing in
  // an inner corner. Only ever sideways, so tops stay level, and never more than a share of the face it draws back
  // across, so a nub a fingertip deep is not turned inside out. How far varies from corner to corner, as if chipped.
  // A corner lying part way along another face's edge goes where that edge goes, so no crack opens.
  // pos: the tile's triangles, three corners each; nrm: one axis normal per corner. Returns a push per corner.
  function* bevelIt(pos, nrm, ra, rl) {
    const n = pos.length / 3, Q = 1000, key = (i) => Math.round(pos[i * 3] * Q) + ',' + Math.round(pos[i * 3 + 1] * Q) + ',' + Math.round(pos[i * 3 + 2] * Q);
    const id = new Int32Array(n), map = new Map(), P = [];
    for (let i = 0; i < n; i++) {
      const k = key(i); let u = map.get(k);
      if (u === undefined) { u = P.length / 3; map.set(k, u); P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); }
      id[i] = u;
      if ((i & 32767) === 32767) yield;
    }
    const nu = P.length / 3, mask = new Uint8Array(nu), lip = new Uint8Array(nu);
    // the six axis normals as bits: +x -x +y -y +z -z
    const bit = (i) => { const x = nrm[i * 3], y = nrm[i * 3 + 1], z = nrm[i * 3 + 2]; return x > 0 ? 0 : x < 0 ? 1 : y > 0 ? 2 : y < 0 ? 3 : z > 0 ? 4 : 5; };
    const AX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    for (let i = 0; i < n; i++) mask[id[i]] |= 1 << bit(i);
    const amt = new Float32Array(nu * 4), cap = new Float32Array(nu * 4).fill(1e9); // per +x -x +z -z
    const HB = [0, 1, 4, 5];
    for (let t = 0; t < n; t += 3) {
      if ((t & 32767) < 3) yield;
      const b = bit(t), cx = (pos[t * 3] + pos[t * 3 + 3] + pos[t * 3 + 6]) / 3, cy = (pos[t * 3 + 1] + pos[t * 3 + 4] + pos[t * 3 + 7]) / 3, cz = (pos[t * 3 + 2] + pos[t * 3 + 5] + pos[t * 3 + 8]) / 3;
      for (let c = 0; c < 3; c++) {
        const v = id[t + c], m = mask[v], vx = P[v * 3], vy = P[v * 3 + 1], vz = P[v * 3 + 2];
        for (let h = 0; h < 4; h++) {
          const nb = HB[h];
          if (nb === b || !(m & (1 << nb))) continue;
          const A = AX[nb], d = (cx - vx) * A[0] + (cy - vy) * A[1] + (cz - vz) * A[2];
          if (d > -2e-3) continue;
          // this face lies back from the plane of a face beside it: the edge between them stands out
          amt[v * 4 + h] = Math.max(amt[v * 4 + h], b === 2 || b === 3 ? rl : ra);
          if (b === 2) lip[v] = 1;
          cap[v * 4 + h] = Math.min(cap[v * 4 + h], -d * 3 * 0.35);
        }
      }
    }
    const D = new Float32Array(nu * 3);
    for (let v = 0; v < nu; v++) {
      if (!(amt[v * 4] || amt[v * 4 + 1] || amt[v * 4 + 2] || amt[v * 4 + 3])) continue;
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], k = 0.45 + 0.9 * vnoise(x * 2.3, y * 3.1, z * 2.3);
      for (let h = 0; h < 4; h++) {
        const a = Math.min(amt[v * 4 + h] * k, cap[v * 4 + h]);
        if (a > 0) { const A = AX[HB[h]]; D[v * 3] -= A[0] * a; D[v * 3 + 2] -= A[2] * a; }
      }
      // on a lip, wherever the corners beside it go, no further back than rl
      const m = Math.hypot(D[v * 3], D[v * 3 + 2]);
      if (lip[v] && m > rl * k) { D[v * 3] *= (rl * k) / m; D[v * 3 + 2] *= (rl * k) / m; }
    }
    // corners part way along another face's edge follow that edge
    const lines = new Map(), lk = (ax, i, j) => ax + ':' + i + ',' + j;
    for (let t = 0; t < n; t += 3) for (let c = 0; c < 3; c++) {
      if (c === 0 && (t & 32767) < 3) yield;
      const a = id[t + c], b = id[t + (c + 1) % 3];
      for (let ax = 0; ax < 3; ax++) {
        const o1 = (ax + 1) % 3, o2 = (ax + 2) % 3;
        if (Math.abs(P[a * 3 + o1] - P[b * 3 + o1]) > 1e-4 || Math.abs(P[a * 3 + o2] - P[b * 3 + o2]) > 1e-4) continue;
        const lo = P[a * 3 + ax] < P[b * 3 + ax] ? a : b, hi = lo === a ? b : a;
        if (P[hi * 3 + ax] - P[lo * 3 + ax] < 2e-3) continue;
        const K2 = lk(ax, Math.round(P[a * 3 + o1] * Q), Math.round(P[a * 3 + o2] * Q));
        let L = lines.get(K2); if (!L) lines.set(K2, (L = []));
        L.push(lo, hi);
      }
    }
    for (let pass = 0; pass < 2; pass++) for (let v = 0; v < nu; v++) for (let ax = 0; ax < 3; ax++) {
      if (ax === 0 && (v & 16383) === 16383) yield;
      const o1 = (ax + 1) % 3, o2 = (ax + 2) % 3, L = lines.get(lk(ax, Math.round(P[v * 3 + o1] * Q), Math.round(P[v * 3 + o2] * Q)));
      if (!L) continue;
      const p = P[v * 3 + ax];
      for (let e = 0; e < L.length; e += 2) {
        const lo = L[e], hi = L[e + 1], a = P[lo * 3 + ax], b = P[hi * 3 + ax];
        if (p <= a + 1e-3 || p >= b - 1e-3) continue;
        const f = (p - a) / (b - a);
        for (let q = 0; q < 3; q++) D[v * 3 + q] = D[lo * 3 + q] + (D[hi * 3 + q] - D[lo * 3 + q]) * f;
      }
    }
    const out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const v = id[i]; out[i * 3] = D[v * 3]; out[i * 3 + 1] = D[v * 3 + 1]; out[i * 3 + 2] = D[v * 3 + 2]; }
    return out;
  }

  function bevel(pos, nrm, ra, rl) { const it = bevelIt(pos, nrm, ra, rl); let r; while (!(r = it.next()).done); return r.value; }

  // the shadow pass sees the rock where it is drawn
  function stoneDepthMaterial(U) {
    THREE = root.THREE;
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    m.onBeforeCompile = (s) => {
      s.uniforms.uJit = U.uJit; s.uniforms.uBevel = U.uBevel;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aMisc;' + DISP)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += paDisp(position, aMisc.y) + aBevel * uBevel;');
    };
    m.customProgramCacheKey = () => 'pa-stone-depth';
    m.userData.keep = true;
    return m;
  }

  PA.Rock = { Geo, stoneDepthMaterial, bevel, bevelIt, fbm3, vnoise, h3, K, ROCK, ORDER, stoneMaterial, paletteUniforms, placeMountain, NOISE, DISP, setThree: (T) => { THREE = T; } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
