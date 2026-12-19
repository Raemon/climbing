// raster.js — the rock drawn without the game's renderer: a tile's faces into a depth buffer, on the CPU, in flat
// tones with ink on the edges and the sun's shadow. Meant to be looked at quickly, not to be pretty: a top is always
// lighter than a side, grass and earth are coloured, each stretch's rock keeps a tint of its own.
'use strict';
const { Image } = require('./png');

const SKY = [226, 224, 214];
// (the way to the sun: from the upper left of a view from above with -z up the picture)
const SUN = (() => { const v = [-0.52, 0.7, -0.49], l = Math.hypot(...v); return v.map((q) => q / l); })();
// how light a face is by the way it looks: [-x, +x, -y, +y, -z, +z]
const TONE = [0.8, 0.56, 0.38, 1.0, 0.7, 0.5];

// A camera: where it is, which way it looks (the game's yaw and pitch: yaw 0 looks along -z, pitch up), and either a
// field of view (fov, degrees: a view through an eye) or a scale (px to the metre: a view from far off, with no
// perspective, centred on `at`).
class Camera {
  constructor(o) {
    this.w = o.w; this.h = o.h;
    const cy = Math.cos(o.yaw), sy = Math.sin(o.yaw), cp = Math.cos(o.pitch), sp = Math.sin(o.pitch);
    this.f = [-sy * cp, sp, -cy * cp]; this.r = [cy, 0, -sy];
    this.u = [this.r[1] * this.f[2] - this.r[2] * this.f[1], this.r[2] * this.f[0] - this.r[0] * this.f[2], this.r[0] * this.f[1] - this.r[1] * this.f[0]];
    this.persp = o.fov !== undefined;
    this.o = this.persp ? o.eye : o.at;
    this.k = this.persp ? o.h / 2 / Math.tan((o.fov * Math.PI) / 360) : o.scale;
    this.near = 0.08;
  }
  // a point of the world on the picture: [x, y, how far in front]
  project(x, y, z) {
    const dx = x - this.o[0], dy = y - this.o[1], dz = z - this.o[2];
    const cx = dx * this.r[0] + dy * this.r[1] + dz * this.r[2], cy = dx * this.u[0] + dy * this.u[1] + dz * this.u[2], cz = dx * this.f[0] + dy * this.f[1] + dz * this.f[2];
    if (this.persp) return cz < this.near ? null : [this.w / 2 + (this.k * cx) / cz, this.h / 2 - (this.k * cy) / cz, cz];
    return [this.w / 2 + this.k * cx, this.h / 2 - this.k * cy, cz];
  }
}

class Frame {
  constructor(cam) {
    this.cam = cam; this.w = cam.w; this.h = cam.h;
    const n = this.w * this.h;
    // q: nearer is greater (1 / distance through an eye, minus the distance from far off)
    this.q = new Float32Array(n).fill(-Infinity); this.rgb = new Uint8Array(n * 3); this.id = new Uint8Array(n);
  }
  tri(x0, y0, q0, x1, y1, q1, x2, y2, q2, r, g, b, id) {
    const w = this.w, h = this.h;
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2)));
    if (minX > maxX || minY > maxY) return;
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (area === 0) return;
    const s = area > 0 ? 1 : -1, inv = 1 / area;
    const dqx = ((q1 - q0) * (y2 - y0) - (q2 - q0) * (y1 - y0)) * inv, dqy = ((q2 - q0) * (x1 - x0) - (q1 - q0) * (x2 - x0)) * inv;
    const a0 = -(y1 - y0) * s, b0 = (x1 - x0) * s, a1 = -(y2 - y1) * s, b1 = (x2 - x1) * s, a2 = -(y0 - y2) * s, b2 = (x0 - x2) * s;
    const px = minX + 0.5, py = minY + 0.5;
    let r0 = a0 * (px - x0) + b0 * (py - y0), r1 = a1 * (px - x1) + b1 * (py - y1), r2 = a2 * (px - x2) + b2 * (py - y2), rq = q0 + (px - x0) * dqx + (py - y0) * dqy;
    const Q = this.q, C = this.rgb, I = this.id, E = -1e-7;
    for (let y = minY; y <= maxY; y++) {
      let e0 = r0, e1 = r1, e2 = r2, q = rq, i = y * w + minX;
      for (let x = minX; x <= maxX; x++, i++) {
        if (e0 >= E && e1 >= E && e2 >= E && q > Q[i]) { Q[i] = q; C[i * 3] = r; C[i * 3 + 1] = g; C[i * 3 + 2] = b; I[i] = id; }
        e0 += a0; e1 += a1; e2 += a2; q += dqx;
      }
      r0 += b0; r1 += b1; r2 += b2; rq += dqy;
    }
  }
}

// What there is to draw: tiles' rock (mesh: pos, nrm, shade, mat, earth, paint) and plain boxes and triangles of a
// colour of their own (figures, marks, the far ground).
class Scene {
  constructor() { this.tiles = []; this.pos = []; this.col = []; this.lo = [1e9, 1e9, 1e9]; this.hi = [-1e9, -1e9, -1e9]; this.rock = null; }
  // palette: for each of the world's stretches, [rock, grass, soil] as rgb 0..255 (rockOf below)
  addTile(t) {
    this.tiles.push(t);
    this.lo[0] = Math.min(this.lo[0], t.x0); this.lo[2] = Math.min(this.lo[2], t.z0); this.hi[0] = Math.max(this.hi[0], t.x1); this.hi[2] = Math.max(this.hi[2], t.z1);
    const p = t.mesh.pos;
    for (let i = 1; i < p.length; i += 3) { if (p[i] < this.lo[1]) this.lo[1] = p[i]; if (p[i] > this.hi[1]) this.hi[1] = p[i]; }
  }
  tri(a, b, c, rgb, id) { this.pos.push(...a, ...b, ...c); this.col.push(rgb[0], rgb[1], rgb[2], id === undefined ? 7 : id); }
  quad(a, b, c, d, rgb, id) { this.tri(a, b, c, rgb, id); this.tri(a, c, d, rgb, id); }
  // a box, each side its own tone (id: what the ink tells apart; 8 and over is never inked against rock of its own id)
  box(x0, y0, z0, x1, y1, z1, rgb, id) {
    const c = (k) => rgb.map((v) => Math.round(v * TONE[k])), I = id === undefined ? 8 : id;
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], c(0), I); this.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], c(1), I + 1);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], c(2), I + 2); this.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], c(3), I + 3);
    this.quad([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], c(4), I + 4); this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], c(5), I + 5);
  }
  // a climber standing at (x, y, z): 1.8 m, to judge the size of things by
  figure(x, y, z, rgb) {
    const c = rgb || [214, 60, 40];
    this.box(x - 0.2, y, z - 0.14, x + 0.2, y + 0.85, z + 0.14, c, 16); this.box(x - 0.25, y + 0.85, z - 0.16, x + 0.25, y + 1.5, z + 0.16, c, 16); this.box(x - 0.12, y + 1.5, z - 0.12, x + 0.12, y + 1.8, z + 0.12, [236, 200, 170], 16);
  }
  // a post with a head, standing h tall at (x, y, z): a mark on the way
  post(x, y, z, h, rgb) { this.box(x - 0.12, y, z - 0.12, x + 0.12, y + h, z + 0.12, rgb, 24); this.box(x - 0.5, y + h, z - 0.5, x + 0.5, y + h + 1, z + 0.5, rgb, 24); }
}

// the colours a stretch's rock, grass and soil are drawn in: its own, drawn toward a pale grey so shape reads first
function rockOf(look) {
  const m = (c, to, k) => c.map((v, i) => Math.round(v * 255 * (1 - k) + to[i] * k));
  const rock = m(look.wall, [206, 202, 194], 0.5), lum = 0.3 * rock[0] + 0.59 * rock[1] + 0.11 * rock[2], lift = lum < 138 ? 138 / lum : 1;
  return [rock.map((v) => Math.min(255, Math.round(v * lift))), m(look.grass, [150, 176, 120], 0.45), m(look.soil, [150, 130, 104], 0.4)];
}
// what was built, by material (ruins.js MAT): plate, iron, brick, glass, lime, turf
const BUILT = [[168, 166, 160], [96, 78, 66], [158, 92, 72], [140, 176, 196], [226, 222, 210], [120, 160, 96]];

function draw(scene, cam, o) {
  o = o || {};
  const F = new Frame(cam), R = cam.r, U = cam.u, D = cam.f, O = cam.o, K = cam.k, hw = cam.w / 2, hh = cam.h / 2, persp = cam.persp, near = cam.near;
  const pal = scene.rock || [[[200, 198, 190], [150, 176, 120], [150, 130, 104]]];
  const P = new Float64Array(15); // up to five corners after the near plane has cut a triangle: x, y, z in the camera's frame
  const emit = (n, r, g, b, id) => {
    for (let k = 0; k < n; k++) {
      const cx = P[k * 3], cy = P[k * 3 + 1], cz = P[k * 3 + 2];
      if (persp) { P[k * 3] = hw + (K * cx) / cz; P[k * 3 + 1] = hh - (K * cy) / cz; P[k * 3 + 2] = 1 / cz; } else { P[k * 3] = hw + K * cx; P[k * 3 + 1] = hh - K * cy; P[k * 3 + 2] = -cz; }
    }
    for (let k = 1; k + 1 < n; k++) F.tri(P[0], P[1], P[2], P[k * 3], P[k * 3 + 1], P[k * 3 + 2], P[k * 3 + 3], P[k * 3 + 4], P[k * 3 + 5], r, g, b, id);
  };
  const V = new Float64Array(9);
  // one triangle of the world (its corners in V, in the camera's frame): cut by the near plane through an eye
  const put = (r, g, b, id) => {
    if (!persp) { P.set(V); emit(3, r, g, b, id); return; }
    const in0 = V[2] >= near, in1 = V[5] >= near, in2 = V[8] >= near;
    if (!in0 && !in1 && !in2) return;
    if (in0 && in1 && in2) { P.set(V); emit(3, r, g, b, id); return; }
    let n = 0;
    for (let k = 0; k < 3; k++) {
      const a = k * 3, b2 = ((k + 1) % 3) * 3, ia = V[a + 2] >= near, ib = V[b2 + 2] >= near;
      if (ia) { P[n * 3] = V[a]; P[n * 3 + 1] = V[a + 1]; P[n * 3 + 2] = V[a + 2]; n++; }
      if (ia !== ib) { const t = (near - V[a + 2]) / (V[b2 + 2] - V[a + 2]); P[n * 3] = V[a] + (V[b2] - V[a]) * t; P[n * 3 + 1] = V[a + 1] + (V[b2 + 1] - V[a + 1]) * t; P[n * 3 + 2] = near; n++; }
    }
    emit(n, r, g, b, id);
  };
  const toCam = (x, y, z, k) => { const dx = x - O[0], dy = y - O[1], dz = z - O[2]; V[k] = dx * R[0] + dy * R[1] + dz * R[2]; V[k + 1] = dx * U[0] + dy * U[1] + dz * U[2]; V[k + 2] = dx * D[0] + dy * D[1] + dz * D[2]; };
  for (const t of scene.tiles) {
    const m = t.mesh, pos = m.pos, nrm = m.nrm, n = pos.length / 9;
    for (let i = 0; i < n; i++) {
      const a = i * 9, nx = nrm[a], ny = nrm[a + 1], nz = nrm[a + 2];
      // (a face turned away is not drawn)
      if (persp ? nx * (pos[a] - O[0]) + ny * (pos[a + 1] - O[1]) + nz * (pos[a + 2] - O[2]) >= 0 : nx * D[0] + ny * D[1] + nz * D[2] >= 0) continue;
      toCam(pos[a], pos[a + 1], pos[a + 2], 0); toCam(pos[a + 3], pos[a + 4], pos[a + 5], 3); toCam(pos[a + 6], pos[a + 7], pos[a + 8], 6);
      const face = nx < 0 ? 0 : nx > 0 ? 1 : ny < 0 ? 2 : ny > 0 ? 3 : nz < 0 ? 4 : 5, v = i * 3;
      const mat = m.mat[v], ea = m.earth[v] / 255, sh = 0.62 + 0.38 * ((m.shade[v] + m.shade[v + 1] + m.shade[v + 2]) / 3);
      let c;
      if (mat >= 12) c = BUILT[(mat - 12) >> 3] || BUILT[0];
      else {
        const p = pal[m.paint && m.paint[v] ? Math.min(pal.length - 1, m.paint[v] - 1) : 0] || pal[0], e = face === 3 ? p[1] : p[2];
        c = ea > 0 ? [p[0][0] + (e[0] - p[0][0]) * ea, p[0][1] + (e[1] - p[0][1]) * ea, p[0][2] + (e[2] - p[0][2]) * ea] : p[0];
      }
      const k = TONE[face] * sh;
      put(Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k), face);
    }
  }
  for (let i = 0, n = scene.pos.length / 9; i < n; i++) {
    const p = scene.pos, a = i * 9;
    toCam(p[a], p[a + 1], p[a + 2], 0); toCam(p[a + 3], p[a + 4], p[a + 5], 3); toCam(p[a + 6], p[a + 7], p[a + 8], 6);
    put(scene.col[i * 4], scene.col[i * 4 + 1], scene.col[i * 4 + 2], scene.col[i * 4 + 3]);
  }
  if (o.shadow !== false) shadow(scene, F);
  finish(F, o);
  return F;
}

// the sun's shadow: the scene's tops from the sun's side into a depth buffer of its own, and each point seen held against it
function shadow(scene, F) {
  if (!scene.tiles.length) return;
  const S = SUN, r = (() => { const l = Math.hypot(S[2], S[0]); return [S[2] / l, 0, -S[0] / l]; })(), u = [r[1] * -S[2] - r[2] * -S[1], r[2] * -S[0] - r[0] * -S[2], r[0] * -S[1] - r[1] * -S[0]];
  const lo = scene.lo, hi = scene.hi, RES = 3;
  let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
  for (let k = 0; k < 8; k++) {
    const x = k & 1 ? hi[0] : lo[0], y = k & 2 ? hi[1] : lo[1], z = k & 4 ? hi[2] : lo[2], a = x * r[0] + z * r[2], b = x * u[0] + y * u[1] + z * u[2];
    a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
  }
  const w = Math.min(4096, Math.ceil((a1 - a0) * RES) + 2), h = Math.min(4096, Math.ceil((b1 - b0) * RES) + 2), ka = (w - 2) / (a1 - a0), kb = (h - 2) / (b1 - b0);
  const Z = new Float32Array(w * h).fill(-Infinity);
  // (how far toward the sun a point is: the greatest seen in each cell is what the sun reaches)
  const sx = (x, z) => (x * r[0] + z * r[2] - a0) * ka + 1, sy = (x, y, z) => (x * u[0] + y * u[1] + z * u[2] - b0) * kb + 1, sd = (x, y, z) => x * S[0] + y * S[1] + z * S[2];
  const fake = { w, h, q: Z, rgb: new Uint8Array(3), id: new Uint8Array(1) };
  const tri = Frame.prototype.tri.bind({ w, h, q: Z, rgb: new Uint8Array(w * h * 3 > 0 ? 3 : 3), id: new Uint8Array(1) });
  // (only depth is wanted: a lean copy of the triangle fill)
  const fill = (x0, y0, q0, x1, y1, q1, x2, y2, q2) => {
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxX = Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2))), minY = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxY = Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2)));
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (area === 0 || minX > maxX || minY > maxY) return;
    const s = area > 0 ? 1 : -1, inv = 1 / area, dqx = ((q1 - q0) * (y2 - y0) - (q2 - q0) * (y1 - y0)) * inv, dqy = ((q2 - q0) * (x1 - x0) - (q1 - q0) * (x2 - x0)) * inv;
    const A0 = -(y1 - y0) * s, B0 = (x1 - x0) * s, A1 = -(y2 - y1) * s, B1 = (x2 - x1) * s, A2 = -(y0 - y2) * s, B2 = (x0 - x2) * s, px = minX + 0.5, py = minY + 0.5;
    let r0 = A0 * (px - x0) + B0 * (py - y0), r1 = A1 * (px - x1) + B1 * (py - y1), r2 = A2 * (px - x2) + B2 * (py - y2), rq = q0 + (px - x0) * dqx + (py - y0) * dqy;
    for (let y = minY; y <= maxY; y++) {
      let e0 = r0, e1 = r1, e2 = r2, q = rq, i = y * w + minX;
      for (let x = minX; x <= maxX; x++, i++) { if (e0 >= -1e-7 && e1 >= -1e-7 && e2 >= -1e-7 && q > Z[i]) Z[i] = q; e0 += A0; e1 += A1; e2 += A2; q += dqx; }
      r0 += B0; r1 += B1; r2 += B2; rq += dqy;
    }
  };
  void fake; void tri;
  for (const t of scene.tiles) {
    const pos = t.mesh.pos, nrm = t.mesh.nrm;
    for (let a = 0; a < pos.length; a += 9) {
      if (nrm[a] * S[0] + nrm[a + 1] * S[1] + nrm[a + 2] * S[2] <= 0) continue;
      fill(sx(pos[a], pos[a + 2]), sy(pos[a], pos[a + 1], pos[a + 2]), sd(pos[a], pos[a + 1], pos[a + 2]), sx(pos[a + 3], pos[a + 5]), sy(pos[a + 3], pos[a + 4], pos[a + 5]), sd(pos[a + 3], pos[a + 4], pos[a + 5]), sx(pos[a + 6], pos[a + 8]), sy(pos[a + 6], pos[a + 7], pos[a + 8]), sd(pos[a + 6], pos[a + 7], pos[a + 8]));
    }
  }
  const cam = F.cam, R = cam.r, U = cam.u, D = cam.f, O = cam.o, K = cam.k, hw = cam.w / 2, hh = cam.h / 2;
  for (let y = 0; y < F.h; y++) for (let x = 0; x < F.w; x++) {
    const i = y * F.w + x, q = F.q[i], id = F.id[i];
    if (q === -Infinity || id >= 8 || id === 2) continue;
    // (the point seen, back in the world)
    let cx, cy, cz;
    if (cam.persp) { cz = 1 / q; cx = ((x + 0.5 - hw) * cz) / K; cy = (-(y + 0.5 - hh) * cz) / K; } else { cz = -q; cx = (x + 0.5 - hw) / K; cy = -(y + 0.5 - hh) / K; }
    const wx = O[0] + cx * R[0] + cy * U[0] + cz * D[0], wy = O[1] + cx * R[1] + cy * U[1] + cz * D[1], wz = O[2] + cx * R[2] + cy * U[2] + cz * D[2];
    const px = Math.floor(sx(wx, wz)), py = Math.floor(sy(wx, wy, wz));
    if (px < 0 || py < 0 || px >= w || py >= h) continue;
    // (a face the sun does not look at is dark already)
    const facing = id === 0 ? -S[0] : id === 1 ? S[0] : id === 3 ? S[1] : id === 4 ? -S[2] : S[2];
    if (facing <= 0) continue;
    if (Z[py * w + px] > sd(wx, wy, wz) + 0.6) { F.rgb[i * 3] *= 0.7; F.rgb[i * 3 + 1] *= 0.71; F.rgb[i * 3 + 2] *= 0.76; }
  }
}

// ink where one thing stands in front of another (heavy) and where a face turns (light); the air between the eye and
// what is far; the sky where nothing is
function finish(F, o) {
  const w = F.w, h = F.h, Q = F.q, C = F.rgb, I = F.id, persp = F.cam.persp, ink = new Uint8Array(w * h);
  // (flat ground seen aslant changes depth evenly from pixel to pixel: an edge is where that change itself jumps)
  const lim = persp ? 0 : 0.45;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, q = Q[i];
    if (q === -Infinity) { if (Q[i - 1] !== -Infinity || Q[i + 1] !== -Infinity || Q[i - w] !== -Infinity || Q[i + w] !== -Infinity) ink[i] = 2; continue; }
    const l = Q[i - 1], r = Q[i + 1], u = Q[i - w], d = Q[i + w];
    if (l === -Infinity || r === -Infinity || u === -Infinity || d === -Infinity) continue;
    const dx = Math.abs(l + r - 2 * q), dy = Math.abs(u + d - 2 * q), t = persp ? 0.03 * q : lim;
    // (the nearer side of a jump in depth takes the line)
    if ((dx > t && q >= l && q >= r) || (dy > t && q >= u && q >= d)) ink[i] = 2;
    else if (I[i] !== I[i + 1] || I[i] !== I[i + w]) ink[i] = 1;
  }
  const fog = o.fog === undefined ? (persp ? 0.006 : 0) : o.fog;
  for (let i = 0; i < w * h; i++) {
    if (Q[i] === -Infinity) { C[i * 3] = SKY[0]; C[i * 3 + 1] = SKY[1]; C[i * 3 + 2] = SKY[2]; if (ink[i]) { C[i * 3] *= 0.5; C[i * 3 + 1] *= 0.5; C[i * 3 + 2] *= 0.5; } continue; }
    let k = ink[i] === 2 ? 0.3 : ink[i] === 1 ? 0.78 : 1, f = 0;
    if (fog && persp) { const z = 1 / Q[i]; f = 1 - Math.exp(-z * fog); k = 1 - (1 - k) * (1 - f); }
    C[i * 3] = C[i * 3] * k * (1 - f) + SKY[0] * f; C[i * 3 + 1] = C[i * 3 + 1] * k * (1 - f) + SKY[1] * f; C[i * 3 + 2] = C[i * 3 + 2] * k * (1 - f) + SKY[2] * f;
  }
}

// the frame as an image, to label and lay beside others
function image(F) { const im = new Image(F.w, F.h); im.rgb = F.rgb; return im; }

module.exports = { Camera, Scene, draw, image, rockOf, SKY, SUN };
