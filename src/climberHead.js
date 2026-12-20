// The climbers' heads, sculpted: a signed distance (skull, brow, sockets, lidded eyes, nose, lips, jaw, ears) meshed
// once at about 2 mm, painted by anatomy, with eyeballs of their own that turn and lids that close over them. And the
// hair grown over it as locks that follow the scalp to where they are tied.
// Millimetres in the head bone's frame: Y up, looking down -Z, the eyes on y = 0.
(function (root) {
  'use strict';
  const PA = root.PA;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x),
    sstep = (a, b, x) => {
      const t = clamp((x - a) / (b - a), 0, 1);
      return t * t * (3 - 2 * t);
    };
  const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
  const sph = (px, py, pz, cx, cy, cz, r) => len3(px - cx, py - cy, pz - cz) - r;
  function ell(px, py, pz, cx, cy, cz, rx, ry, rz) {
    const x = (px - cx) / rx,
      y = (py - cy) / ry,
      z = (pz - cz) / rz;
    const k0 = Math.sqrt(x * x + y * y + z * z),
      k1 = Math.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2);
    return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
  }
  // a capsule whose radius runs from ra at a to rb at b
  function cone(px, py, pz, ax, ay, az, bx, by, bz, ra, rb) {
    const ux = bx - ax,
      uy = by - ay,
      uz = bz - az,
      qx = px - ax,
      qy = py - ay,
      qz = pz - az;
    const h = clamp((qx * ux + qy * uy + qz * uz) / (ux * ux + uy * uy + uz * uz), 0, 1);
    return len3(qx - ux * h, qy - uy * h, qz - uz * h) - (ra + (rb - ra) * h);
  }
  const smin = (a, b, k) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  };
  const smax = (a, b, k) => -smin(-a, -b, k);

  // Where things are, for one head. g scales the whole (Ember's head is a little smaller and finer).
  function plan(red) {
    const g = red ? 0.94 : 1;
    return {
      red,
      g,
      eye: [31 * g, 0, -71 * g],
      lid: 13.3 * g,
      ball: 11.7 * g,
      skull: [0, 28 * g, 14 * g, 72 * g, 90 * g, 95 * g],
    };
  }
  // the opening between the lids, round the eye's centre: an almond of two arcs, the outer corner a touch higher
  function opening(qx, qy, qz, g) {
    const ty = qy - 0.06 * qx;
    const up = Math.hypot(qx, ty + 16.5 * g) - 21 * g,
      lo = Math.hypot(qx, ty - 17.5 * g) - 21.8 * g;
    return Math.max(up, lo, qz + 5.5 * g);
  }
  // the upper lid's edge above the eye's centre at qx (as opening() draws it)
  const upperEdge = (qx, g) => -16.5 * g + Math.sqrt(Math.max(0, (21 * g) ** 2 - qx * qx)) + 0.06 * qx;
  const lowerEdge = (qx, g) => 17.5 * g - Math.sqrt(Math.max(0, (21.8 * g) ** 2 - qx * qx)) + 0.06 * qx;

  // Rook's beard: a short, kept beard from the sideburns down the jaw to the chin, and a moustache. 1 inside.
  const BEARD = [
    [0, -46], [20, -46.5], [30, -45], [44, -40], [56, -16], [90, -16],
  ];
  function beardAt(H, x, y, z) {
    if (H.red) return 0;
    const ax = Math.abs(x);
    let top = BEARD[BEARD.length - 1][1];
    for (let i = 1; i < BEARD.length; i++)
      if (ax <= BEARD[i][0]) {
        const [x0, y0] = BEARD[i - 1],
          [x1, y1] = BEARD[i];
        top = y0 + ((y1 - y0) * (ax - x0)) / (x1 - x0);
        break;
      }
    const lips = Math.max(0, 1 - Math.max(0, Math.min(ell(x, y, z, 0, -57.5, -85, 22, 3.8, 7), ell(x, y, z, 0, -67.5, -83, 19, 4.6, 7))) / 2.2);
    const side = ax > 50 ? sstep(6, -6, z) : 1;
    return clamp(sstep(top + 4, top - 5, y) * (1 - lips) * sstep(-132, -116, y) * side * sstep(50, 30, z), 0, 1);
  }

  // the lips' centres and heights: [, y, z, , height]
  let LU, LL;
  function skinSDF(H) {
    const g = H.g,
      red = H.red;
    LU = [0, red ? -55.5 : -57.5, -85, 0, red ? 4.4 : 3.8];
    LL = [0, red ? -65 : -67.5, -83, 0, red ? 5.2 : 4.6];
    const [ex, ey, ez] = H.eye,
      s = H.skull;
    // Each feature is tried only where it could change the surface: outside its bounding ball by more than its blend,
    // a union leaves d as it is, and a cut changes nothing it does not reach. (Most of the head is far from most of it.)
    const far = (px, py, pz, cx, cy, cz, r) => len3(px - cx, py - cy, pz - cz) - r * g;
    const jx = (red ? 44 : 50) * g,
      nt = red ? -31 : -34;
    return (x, y, z) => {
      const ax = Math.abs(x);
      let d = ell(x, y, z, 0, s[1], s[2], s[3], s[4], s[5]);
      const add = (bound, k, fn) => {
        if (bound < d + k * g) d = smin(d, fn(), k * g);
      };
      const cut = (bound, k, fn) => {
        if (bound < k * g - d) d = smax(d, -fn(), k * g);
      };
      add(far(x, y, z, 0, -36 * g, -38 * g, 62), 20, () => ell(x, y, z, 0, -36 * g, -38 * g, 50 * g, 62 * g, 50 * g));
      // the front of the jaw, from under the lip to the chin
      add(far(x, y, z, 0, -90 * g, -66 * g, 26), 14, () => ell(x, y, z, 0, -90 * g, -66 * g, (red ? 22 : 26) * g, 20 * g, 16 * g));
      // the jaw: up from its angle to the ear, forward from it to the chin; then the chin
      add(far(ax, y, z, jx, -58 * g, 5 * g, 34), 22, () => cone(ax, y, z, jx + 2 * g, -36 * g, 10 * g, jx - 2 * g, -80 * g, 0, 8 * g, (red ? 8 : 10) * g));
      const cy = (red ? -99 : -106) * g;
      add(far(ax, y, z, (jx + 15 * g) / 2, -93 * g, -32 * g, 49), red ? 22 : 18, () => cone(ax, y, z, jx - 2 * g, (red ? -76 : -80) * g, 0, (red ? 13 : 17) * g, cy, -64 * g, (red ? 7 : 10) * g, (red ? 7.5 : 9.5) * g));
      add(far(x, y, z, 0, cy + 3 * g, -73 * g, 20), 12, () => ell(x, y, z, 0, cy + 3 * g, -73 * g, (red ? 14 : 20) * g, (red ? 11 : 12) * g, 13 * g));
      // cheekbones, and the soft cheek under them
      add(far(ax, y, z, 45 * g, -17 * g, -60 * g, 18), 13, () => ell(ax, y, z, 45 * g, -17 * g, -60 * g, 15 * g, 10 * g, 18 * g));
      add(far(ax, y, z, 38 * g, -40 * g, -57 * g, 22), 16, () => ell(ax, y, z, 38 * g, -40 * g, -57 * g, 19 * g, 22 * g, 18 * g));
      // brow ridge, the sockets under it, and the lids
      add(far(ax, y, z, 20.5 * g, 17.5 * g, -81 * g, 31), 12, () => cone(ax, y, z, 0, 17 * g, -84 * g, 41 * g, 18 * g, -78 * g, (red ? 7 : 9.5) * g, (red ? 5 : 7) * g));
      cut(far(ax, y, z, ex, 3 * g, -81 * g, 16), 9, () => sph(ax, y, z, ex, 3 * g, -81 * g, 16 * g));
      add(far(ax, y, z, ex, ey, ez, H.lid / g), 3.5, () => sph(ax, y, z, ex, ey, ez, H.lid));
      // the fold of the upper lid, and the bag under the lower
      add(far(ax, y, z, ex, 8.5 * g, ez - 9 * g, 12), 2.5, () => ell(ax, y, z, ex, 8.5 * g, ez - 9 * g, 12 * g, 2.6 * g, 3.5 * g));
      add(far(ax, y, z, ex + g, -10 * g, ez - 6 * g, 9), 4, () => ell(ax, y, z, ex + 1 * g, -10 * g, ez - 6 * g, 9 * g, 1.8 * g, 3 * g));
      if (Math.hypot(ax - ex, y - ey) - 14 * g < 1.2 * g - d) d = smax(d, -opening(ax - ex, y - ey, z - ez, g), 1.2 * g);
      // nose: bridge, tip, wings, nostrils
      add(far(x, y, z, 0, -16 * g, -94 * g, 24), 6, () => cone(x, y, z, 0, -2 * g, -87 * g, 0, (nt + 4) * g, -102 * g, (red ? 4.5 : 5.5) * g, (red ? 6 : 7.5) * g));
      add(far(x, y, z, 0, nt * g, -103 * g, 9.5), 5, () => sph(x, y, z, 0, nt * g, -103 * g, (red ? 7 : 9.5) * g));
      add(far(ax, y, z, (red ? 9.5 : 11) * g, (nt - 4) * g, -95 * g, 8), 5, () => ell(ax, y, z, (red ? 9.5 : 11) * g, (nt - 4) * g, -95 * g, (red ? 6.5 : 8) * g, 6 * g, 7.5 * g));
      cut(far(ax, y, z, (red ? 5.5 : 6.5) * g, (nt - 9.5) * g, -99 * g, 4.2), 1.5, () => ell(ax, y, z, (red ? 5.5 : 6.5) * g, (nt - 9.5) * g, -99 * g, 3.2 * g, 1.6 * g, 4.2 * g));
      // lips, the line between them, the philtrum
      add(far(x, y, z, 0, LU[1] * g, LU[2] * g, 22), 4, () => ell(x, y, z, 0, LU[1] * g, LU[2] * g, 22 * g, LU[4] * g, 7 * g));
      add(far(x, y, z, 0, LL[1] * g, LL[2] * g, 19), 4, () => ell(x, y, z, 0, LL[1] * g, LL[2] * g, 19 * g, LL[4] * g, 7 * g));
      cut(far(x, y, z, 0, -62.5 * g, -93 * g, 23), 1, () => ell(x, y, z, 0, -62.5 * g, -93 * g, 23 * g, 0.8 * g, 9 * g));
      cut(far(x, y, z, 0, -51 * g, -93 * g, 5.5), 2, () => ell(x, y, z, 0, -51 * g, -93 * g, 3 * g, 5.5 * g, 2.2 * g));
      // ears, and the bowl of each
      add(far(ax, y, z, 68 * g, -10 * g, 10 * g, 27), 5, () => ell(ax, y, z, 68 * g, -10 * g, 10 * g, 6.5 * g, 27 * g, 15 * g));
      cut(far(ax, y, z, 74 * g, -12 * g, 11 * g, 12), 2.5, () => ell(ax, y, z, 74 * g, -12 * g, 11 * g, 4 * g, 12 * g, 7 * g));
      // into the neck (the collar's own neck takes over below)
      add(far(x, y, z, 0, -94 * g, 27 * g, 83), 8, () => cone(x, y, z, 0, -60 * g, 26 * g, 0, -128 * g, 28 * g, (red ? 40 : 48) * g, (red ? 41 : 49) * g));
      return d;
    };
  }

  // Surface nets over f in a box at a step: a vertex in every cell the surface crosses, pulled onto the surface, and a
  // quad across every grid edge it crosses. Far from the surface a coarse sample stands in for the fine ones.
  function polygonize(f, lo, hi, step) {
    const n = [0, 1, 2].map((a) => Math.ceil((hi[a] - lo[a]) / step) + 1);
    const [nx, ny, nz] = n,
      C = 4,
      cs = step * C;
    const cn = n.map((m) => Math.ceil((m - 1) / C) + 1);
    const coarse = new Float32Array(cn[0] * cn[1] * cn[2]);
    for (let k = 0; k < cn[2]; k++)
      for (let j = 0; j < cn[1]; j++)
        for (let i = 0; i < cn[0]; i++) coarse[i + cn[0] * (j + cn[1] * k)] = f(lo[0] + i * cs, lo[1] + j * cs, lo[2] + k * cs);
    const val = new Float32Array(nx * ny * nz),
      band = cs * 1.8;
    for (let k = 0; k < nz; k++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const c = coarse[Math.round(i / C) + cn[0] * (Math.round(j / C) + cn[1] * Math.round(k / C))];
          val[i + nx * (j + ny * k)] = Math.abs(c) > band ? c : f(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step);
        }
    const at = (i, j, k) => val[i + nx * (j + ny * k)];
    const cell = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
    const ci = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
    const P = [];
    const corners = [
      [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
    ];
    const edges = [
      [0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    const v = new Float32Array(8);
    for (let k = 0; k < nz - 1; k++)
      for (let j = 0; j < ny - 1; j++)
        for (let i = 0; i < nx - 1; i++) {
          let neg = 0;
          for (let c = 0; c < 8; c++) {
            v[c] = at(i + corners[c][0], j + corners[c][1], k + corners[c][2]);
            if (v[c] < 0) neg++;
          }
          if (neg === 0 || neg === 8) continue;
          let sx = 0,
            sy = 0,
            sz = 0,
            m = 0;
          for (const [a, b] of edges) {
            if (v[a] < 0 === v[b] < 0) continue;
            const t = v[a] / (v[a] - v[b]);
            sx += corners[a][0] + t * (corners[b][0] - corners[a][0]);
            sy += corners[a][1] + t * (corners[b][1] - corners[a][1]);
            sz += corners[a][2] + t * (corners[b][2] - corners[a][2]);
            m++;
          }
          cell[ci(i, j, k)] = P.length / 3;
          P.push(lo[0] + (i + sx / m) * step, lo[1] + (j + sy / m) * step, lo[2] + (k + sz / m) * step);
        }
    // onto the surface: a Newton step along the gradient (forward differences: four samples a vertex)
    const e = step * 0.25;
    for (let q = 0; q < P.length; q += 3) {
      const x = P[q],
        y = P[q + 1],
        z = P[q + 2],
        d = f(x, y, z);
      const gx = (f(x + e, y, z) - d) / e,
        gy = (f(x, y + e, z) - d) / e,
        gz = (f(x, y, z + e) - d) / e;
      const gl = gx * gx + gy * gy + gz * gz;
      if (gl < 1e-9) continue;
      const k = clamp(d / gl, -step / Math.sqrt(gl), step / Math.sqrt(gl));
      P[q] -= k * gx;
      P[q + 1] -= k * gy;
      P[q + 2] -= k * gz;
    }
    const I = [];
    const quad = (a, b, c, d, flip) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      if (flip) I.push(a, c, b, a, d, c);
      else I.push(a, b, c, a, c, d);
    };
    for (let k = 1; k < nz - 1; k++)
      for (let j = 1; j < ny - 1; j++)
        for (let i = 1; i < nx - 1; i++) {
          const v0 = at(i, j, k);
          if (i < nx - 1 && v0 < 0 !== at(i + 1, j, k) < 0) quad(cell[ci(i, j - 1, k - 1)], cell[ci(i, j, k - 1)], cell[ci(i, j, k)], cell[ci(i, j - 1, k)], v0 >= 0);
          if (j < ny - 1 && v0 < 0 !== at(i, j + 1, k) < 0) quad(cell[ci(i - 1, j, k - 1)], cell[ci(i - 1, j, k)], cell[ci(i, j, k)], cell[ci(i, j, k - 1)], v0 >= 0);
          if (k < nz - 1 && v0 < 0 !== at(i, j, k + 1) < 0) quad(cell[ci(i - 1, j - 1, k)], cell[ci(i, j - 1, k)], cell[ci(i, j, k)], cell[ci(i - 1, j, k)], v0 >= 0);
        }
    return { P, I };
  }

  // the first point along a ray where f turns negative (sphere tracing)
  function hit(f, ox, oy, oz, dx, dy, dz, far = 300) {
    let t = 0;
    for (let i = 0; i < 200 && t < far; i++) {
      const d = f(ox + dx * t, oy + dy * t, oz + dz * t);
      if (d < 0.05) return [ox + dx * t, oy + dy * t, oz + dz * t];
      t += Math.max(d * 0.8, 0.05);
    }
    return null;
  }
  const lerpC = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const rgb = (hex) => {
    const c = new root.THREE.Color(hex);
    return [c.r, c.g, c.b];
  };
  const gauss = (x, y, z, cx, cy, cz, rx, ry, rz) => Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2));

  const CACHE = new Map();
  function skin(red) {
    if (CACHE.has(red)) return CACHE.get(red);
    const H = plan(red),
      f = skinSDF(H);
    const mesh = polygonize(f, [-92, -142, -128], [92, 128, 126], 2.25);
    const out = { H, f, mesh };
    CACHE.set(red, out);
    return out;
  }

  // The face: the sculpted skin, painted, with brows, the line of the lashes, and three shapes to move it
  // (a hard pull, an expectant glance, a blink).
  function face(b, k, red) {
    const { H, f, mesh } = skin(red),
      g = H.g,
      [ex, , ez] = H.eye;
    const base = rgb(k.skin),
      lip = rgb(k.lip),
      blush = rgb(k.blush),
      beardC = rgb(k.hair),
      inner = rgb(0xc07a72);
    b.mesh(mesh.P, mesh.I, (x, y, z) => {
      const ax = Math.abs(x),
        qx = ax - ex,
        qy = y,
        qz = z - ez;
      let c = base.slice();
      const mix = (t, to) => {
        for (let i = 0; i < 3; i++) c[i] += (to[i] - c[i]) * t;
      };
      const mul = (r, gg, bb) => {
        c[0] *= r;
        c[1] *= gg;
        c[2] *= bb;
      };
      // lips: their own colour, fading at the edge
      const lipU = ell(x, y, z, 0, LU[1] * g, LU[2] * g, 22 * g, LU[4] * g, 7 * g),
        lipL = ell(x, y, z, 0, LL[1] * g, LL[2] * g, 19 * g, LL[4] * g, 7 * g);
      const onLip = (1 - sstep(-0.5, 1.8, Math.min(lipU, lipL))) * sstep(-72 * g, -86 * g, z);
      mix(0.85 * onLip, lip);
      // blood near the surface: cheeks, nose, ears; cool and thin under the eyes; shade in the lid's fold
      mix(0.32 * gauss(ax, y, z, 42 * g, -32 * g, -80 * g, 20, 16, 30) + 0.25 * gauss(x, y, z, 0, -34 * g, -110 * g, 10, 10, 10) + 0.35 * sstep(64 * g, 74 * g, ax) * sstep(-45, -30, y) * sstep(40, 25, y), blush);
      const under = gauss(qx, qy, z, 1, -13 * g, ez - 9, 13, 5, 10);
      mul(1 - 0.05 * under, 1 - 0.07 * under, 1 - 0.02 * under);
      const fold = gauss(qx, qy, z, 0, 9 * g, ez - 10, 13, 3.5, 8);
      mul(1 - 0.08 * fold, 1 - 0.1 * fold, 1 - 0.09 * fold);
      // inside the corners of the eye
      if (len3(qx, qy, qz) < H.lid + 1.2 && qz > -9 * g && Math.abs(qy) < 7) mix(0.7, inner);
      // the lash line, darkest at the outer corner
      const edge = Math.abs(qy - upperEdge(qx, g));
      if (qz < -4 && Math.abs(qx) < 13.5 * g && len3(qx, qy, qz) < H.lid + 1.5) mul(1 - 0.75 * (1 - sstep(0.4, 1.8, edge)) * (0.6 + 0.4 * sstep(-10, 10, qx)), 1 - 0.78 * (1 - sstep(0.4, 1.8, edge)), 1 - 0.7 * (1 - sstep(0.4, 1.8, edge)));
      // a day's growth, and the beard
      let cls = null;
      if (!red) {
        const beard = beardAt(H, x, y, z),
          stubble = clamp(beardAt(H, x, y + 6, z) * 1.3, 0, 1);
        mul(1 - 0.16 * stubble, 1 - 0.2 * stubble, 1 - 0.14 * stubble);
        const crisp = sstep(0.15, 0.85, beard);
        mix(0.9 * crisp, beardC);
        if (crisp > 0.5) cls = [0, 0, 0, 0, 0.5, 0];
      }
      return { color: c, cls: cls || [0, 0, 1, 0, 0, 0], tangent: cls ? [0.15 * Math.sign(x), -1, 0.1] : null };
    });
    // brows, each hair laid toward the temple
    for (const s of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const t = i / 8,
          x = (11 + t * 38) * g,
          y = (13 + (red ? 6 : 4) * Math.sin(Math.PI * Math.min(1, t * 1.3)) - (red ? 3 : 1.5) * t * t) * g;
        const p = hit(f, s * x, y, -160, 0, 0, 1);
        if (!p) continue;
        const w = (red ? 2.2 : 3) * (1 - 0.6 * t) * (0.55 + 0.45 * sstep(0, 0.2, t)) + 0.3;
        pts.push([p[0], p[1], p[2] - 0.25, w, 0.45]);
      }
      b.stroke(k.hair, pts, 3, 0.45, [0, 1, 0]);
      // and the lashes, a dark line along each upper lid
      const lash = [];
      for (let i = 0; i <= 10; i++) {
        const qx = (-12.2 + 24.4 * (i / 10)) * g,
          qy = upperEdge(qx, g) - 0.2,
          r = H.lid + 0.15,
          qz = -Math.sqrt(Math.max(0, r * r - qx * qx - qy * qy));
        lash.push([s * (ex + qx), qy, ez + qz, (0.45 + 0.4 * sstep(-12, 12, qx)) * g, 0.55]);
      }
      b.stroke(ink, lash, 0.6, 0.5, [0, 1, 0]);
    }
    // the shapes, as offsets from the rest
    const n = b.p.length;
    const shape = (fn) => {
      const delta = new Float32Array(n);
      for (let j = 0; j < n; j += 3) fn(b.p[j] * 1000, b.p[j + 1] * 1000, b.p[j + 2] * 1000, delta, j);
      return new root.THREE.BufferAttribute(delta, 3);
    };
    b.expressions = [
      // a hard pull: brows down and in, the lids narrowed, the lips pressed
      shape((x, y, z, d, j) => {
        if (z > -50) return;
        const brow = sstep(4, 14, y) * sstep(40, 26, y) * sstep(58, 30, Math.abs(x));
        const press = (1 - sstep(4, 12, Math.abs(y + 62 * g))) * sstep(30, 18, Math.abs(x));
        d[j] = -0.0018 * Math.sign(x) * brow;
        d[j + 1] = -0.0032 * brow - 0.0007 * press * Math.sign(y + 62 * g);
        d[j + 2] = -0.0006 * brow;
      }),
      // expectant: one brow lifted, a corner of the mouth up
      shape((x, y, z, d, j) => {
        if (z > -50) return;
        const brow = sstep(2, 14, y) * sstep(42, 26, y) * sstep(-30, 20, x) * sstep(60, 30, Math.abs(x));
        const corner = gauss(x, y, z, 20 * g, -63 * g, -88 * g, 10, 8, 12);
        d[j + 1] = 0.0034 * brow + 0.0022 * corner;
        d[j] = 0.0008 * corner;
      }),
      // a blink: the upper lid turned down over the eye about its centre, the lower one up a little
      shape((x, y, z, d, j) => {
        const ax = Math.abs(x),
          qx = ax - ex,
          qy = y,
          qz = z - ez,
          r = len3(qx, qy, qz);
        if (r > H.lid + 4 || qz > -1) return;
        const top = upperEdge(qx, g),
          bottom = lowerEdge(qx, g);
        let a = 0;
        if (qy > top - 0.6) a = -0.9 * (1 - sstep(top, 12 * g, qy)) * (1 - sstep(10 * g, 13.5 * g, Math.abs(qx)));
        else if (qy < bottom + 0.6) a = 0.16 * (1 - sstep(-bottom, 9 * g, -qy)) * (1 - sstep(10 * g, 13.5 * g, Math.abs(qx)));
        if (!a) return;
        const c = Math.cos(a),
          s = Math.sin(a);
        const ny = qy * c - qz * s,
          nz = qy * s + qz * c;
        d[j + 1] = 0.001 * (ny - qy);
        d[j + 2] = 0.001 * (nz - qz);
      }),
    ];
  }
  const ink = 0x21202a;

  // An eyeball, its iris looking down -Z: a sphere with the cornea's dome over the iris, rings drawn closer together
  // toward the front.
  function eyeball(b, k, red) {
    const H = plan(red),
      R = H.ball,
      iris = rgb(red ? 0x3f7a62 : 0x5b3a1e),
      deep = rgb(red ? 0x1f4033 : 0x2a1a0e),
      sclera = rgb(0xe9ded6),
      vein = rgb(0xd9a79c),
      pupil = rgb(0x070608);
    const count = 40,
      n = 48;
    b.rings(
      n,
      count,
      (j, a, col) => {
        const th = Math.PI * Math.pow(j / (count - 1), 1.7),
          lim = 0.52;
        const bulge = 0.75 * Math.max(0, Math.cos(Math.min(1, th / lim) * Math.PI * 0.5)) - 0.35 * sstep(lim * 0.8, lim, th) * (1 - sstep(lim, lim * 1.25, th));
        const r = R + (th < lim * 1.3 ? bulge : 0);
        const x = r * Math.sin(th) * Math.cos(a),
          y = r * Math.sin(th) * Math.sin(a),
          z = -r * Math.cos(th);
        // the iris: fibres round from the pupil, dark at the limbus, a paler ring about the pupil
        const fib = 0.5 + 0.5 * Math.sin(a * 37 + 3 * Math.sin(a * 11)) * Math.sin(a * 23 + 1.3);
        let c;
        if (th < 0.17) c = pupil;
        else if (th < lim) {
          const u = (th - 0.17) / (lim - 0.17);
          c = lerpC(lerpC(iris, rgb(0xb59a6a), 0.35 * (1 - sstep(0, 0.3, u))), deep, 0.25 * fib + 0.7 * sstep(0.72, 1, u));
        } else c = lerpC(sclera, vein, 0.25 * sstep(1.0, 1.6, th) * (0.5 + 0.5 * Math.cos(2 * a)));
        col.setRGB(c[0], c[1], c[2]);
        b.vertex(new root.THREE.Vector3(x, y, z), col, 1);
      },
      0xffefd4,
    );
  }

  // the hair's outer surface: over the skull, back from a hairline, clear of the ears, thickening from nothing at its edge
  function capSDF(H, thick) {
    const g = H.g,
      s = H.skull;
    return (x, y, z) => {
      const ax = Math.abs(x);
      const out = ell(x, y, z, 0, -40 * g, -98 * g, 62 * g, 110 * g, 72 * g);
      const t = 1.2 + (thick - 1.2) * clamp(out / (16 * g), 0, 1);
      let d = ell(x, y, z, 0, s[1], s[2], s[3] + t, s[4] + t, s[5] + t);
      d = smax(d, -out, 2 * g);
      d = smax(d, -ell(ax, y, z, 73 * g, -14 * g, 6 * g, 15 * g, 36 * g, 25 * g), 4 * g);
      const floor = (H.red ? -14 : -24) * g + (-58 * g + 14 * g) * sstep(-10 * g, 60 * g, z);
      return smax(d, floor - y, 3 * g);
    };
  }
  const CAPS = new Map();
  function cap(red) {
    if (CAPS.has(red)) return CAPS.get(red);
    const H = plan(red),
      f = capSDF(H, red ? 7 : 5);
    const out = { H, f, mesh: polygonize(f, [-95, -80, -120], [95, 135, 130], 2.5) };
    CAPS.set(red, out);
    return out;
  }
  // where the hair is gathered and tied: Ember high at the crown, Rook low at the back
  function anchor(red) {
    const { H, f } = cap(red),
      s = H.skull,
      dir = red ? [0, 0.72, 0.69] : [0, 0.12, 0.99];
    const p = hit(f, s[0] + dir[0] * 160, s[1] + dir[1] * 160, s[2] + dir[2] * 160, -dir[0], -dir[1], -dir[2]);
    return p || [0, 100, 80];
  }
  // a point dropped onto the hair's surface along the skull's radius, and lifted off it by `lift`
  function onCap(H, f, x, y, z, lift) {
    const s = H.skull,
      dx = x - s[0],
      dy = y - s[1],
      dz = z - s[2],
      l = len3(dx, dy, dz) || 1;
    const p = hit(f, s[0] + (dx / l) * 200, s[1] + (dy / l) * 200, s[2] + (dz / l) * 200, -dx / l, -dy / l, -dz / l, 260);
    if (!p) return [x, y, z];
    return [p[0] + (dx / l) * lift, p[1] + (dy / l) * lift, p[2] + (dz / l) * lift];
  }

  function hair(b, k, red) {
    const { H, f, mesh } = cap(red),
      A = anchor(red),
      g = H.g;
    const base = rgb(k.hair),
      mid = rgb(k.mid);
    const sc = H.skull;
    // the cap: combed from the hairline toward the tie
    b.mesh(mesh.P, mesh.I, (x, y, z) => {
      const nx = x - sc[0],
        ny = y - sc[1],
        nz = z - sc[2],
        nl = len3(nx, ny, nz) || 1;
      let tx = A[0] - x,
        ty = A[1] - y,
        tz = A[2] - z;
      const dn = (tx * nx + ty * ny + tz * nz) / nl;
      tx -= (dn * nx) / nl;
      ty -= (dn * ny) / nl;
      tz -= (dn * nz) / nl;
      const w = 0.5 + 0.5 * Math.sin(x * 0.21 + 0.7 * Math.sin(z * 0.05)) * Math.sin(z * 0.09 + y * 0.05);
      return { color: lerpC(base, mid, 0.35 * w), cls: [0, 0, 0, 0, 1, 0], tangent: [tx, ty, tz] };
    });
    const rng = new PA.RNG(red ? 77 : 91);
    // locks from the scalp to the tie, each following the hair's surface: flat for Ember's combed hair, round for
    // Rook's locs. Roots spread evenly (a Fibonacci spiral), none too near the tie itself.
    const roots = [];
    const tries = red ? 420 : 300;
    for (let i = 0; i < tries; i++) {
      const u = (i + 0.5) / tries,
        th = Math.acos(1 - 2 * u),
        ph = i * 2.399963;
      const d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      if (d[1] < -0.35 || (d[2] > 0.8 && d[1] < 0.5)) continue;
      const p = onCap(H, f, sc[0] + d[0] * 100, sc[1] + d[1] * 100, sc[2] + d[2] * 100, 0);
      if (Math.abs(f(p[0], p[1], p[2])) > 0.6 || ell(p[0], p[1], p[2], 0, sc[1], sc[2], sc[3] + 1, sc[4] + 1, sc[5] + 1) < 0 || len3(p[0] - A[0], p[1] - A[1], p[2] - A[2]) < (red ? 22 : 35)) continue;
      roots.push(p);
    }
    for (const r of roots) {
      const pts = [],
        wob = rng.range(-1, 1),
        n = [r[0] - sc[0], r[1] - sc[1], r[2] - sc[2]];
      const steps = 10,
        wide = red ? rng.range(4, 6.5) : 4.2;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps,
          p = lerpC(r, A, t);
        const lift = red ? 0.9 + 1.4 * Math.sin(Math.PI * t) * rng.range(0.6, 1) : 3.6 + 1.2 * Math.sin(Math.PI * t);
        const c = onCap(H, f, p[0] + wob * 5 * Math.sin(Math.PI * t), p[1], p[2], lift);
        // a combed lock thins as it gathers toward the tie, and starts fine at the hairline
        const k0 = red ? (0.35 + 0.65 * sstep(0, 0.15, t)) * (1 - 0.45 * t) : 1 - 0.15 * t;
        pts.push(red ? [c[0], c[1], c[2], 1.1, wide * k0] : [c[0], c[1], c[2], 4.2 * k0, 4 * k0]);
      }
      const pick = rng.f();
      b.lock(pick < 0.35 ? k.mid : pick < 0.45 && red ? k.light : k.hair, pts, red ? 1.1 : 4.2, red ? wide : 4, red ? n : [1, 0, 0]);
    }
    // the band and the goggles, sat on the hair over the forehead
    const bandY = (red ? 58 : 50) * g;
    const ring = (y, grow) => {
      const t = red ? 7 : 5,
        ry = (y - sc[1]) / (sc[4] + t),
        k0 = Math.sqrt(Math.max(0.05, 1 - ry * ry));
      return [y, (sc[3] + t) * k0 + grow, (sc[5] + t) * k0 + grow, sc[2]];
    };
    b.at(0, 0, 0, red ? -0.16 : -0.1, 0, 0, () => {
      b.cut(leather, [ring(bandY + 8, 0.6), ring(bandY + 7, 2.2), ring(bandY - 7, 2.2), ring(bandY - 8, 0.6)], 1, 40);
      b.cut(saddle, [ring(bandY + 4, 2.8), ring(bandY - 4, 2.8)], 1, 40);
    });
    for (const s of [-1, 1]) {
      const p = hit(f, s * 30 * g, bandY + 6 * g, -170, 0, 0, 1);
      if (!p) continue;
      // facing out of the hair where it sits
      const e = 0.6,
        nx = f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]),
        ny = f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]),
        nz = f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e),
        nl = len3(nx, ny, nz) || 1;
      const ry = -Math.asin(clamp(nx / nl, -1, 1)),
        rx = Math.atan2(ny / nl, -nz / nl) - 0.2;
      b.at(p[0] + (nx / nl) * 9, p[1] + (ny / nl) * 9, p[2] + (nz / nl) * 9, rx, ry, 0, () => {
        b.oval(ink, 0, 0, 7, 25, 19, 9, 0.75, 28);
        b.oval(red ? brass : steel, 0, 0, 2, 23, 17, 8, 0.7, 28);
        b.oval(ink, 0, 0, -2, 20, 14.5, 6, 0.72, 28);
        b.oval(red ? 0x633934 : 0x21384c, 0, 0, -4, 18, 13, 5, 0.75, 28);
      });
    }
    b.box(steel, 0, bandY + 6 * g, -88 * g, 9, 4, 4);
  }

  // what hangs from the tie (the mesh's origin is the tie): Ember's tail, Rook's bundle of locs
  function tail(b, k, red) {
    const rng = new PA.RNG(red ? 413 : 271),
      cols = [k.hair, k.mid, k.mid, k.light];
    // the tie itself
    b.at(0, 0, 0, red ? -0.75 : -1.45, 0, 0, () => {
      b.cut(red ? k.scarf || leather : leather, [
        [7, 8, 8], [5, 13, 13], [-5, 13, 13], [-7, 8, 8],
      ], 1, 24);
      if (!red) b.cut(saddle, [
        [-8, 9, 9], [-11, 11.5, 11.5], [-19, 11, 11], [-22, 8, 8],
      ], 1, 24);
    });
    // clumps of strands: out of the tie, up and back, then over and down under their own weight, each strand of a
    // clump on its clump's path a little apart, the clump fanning from the rest and tapering to points
    const clumps = red ? 16 : 16;
    for (let i = 0; i < clumps; i++) {
      const a = (i / clumps) * Math.PI * 2 + rng.range(-0.2, 0.2),
        r0 = red ? rng.range(4, 10) : rng.range(2, 8);
      const len = red ? rng.range(190, 280) : rng.range(110, 210),
        spread = rng.range(0.5, 1),
        steps = 14,
        ds = len / steps;
      let p = [r0 * Math.cos(a), r0 * Math.sin(a), 0],
        dir = red ? [0.06 * Math.cos(a), 0.55 + 0.05 * Math.sin(a), 0.83] : [0.05 * Math.cos(a), -0.35, 0.94];
      const path = [];
      for (let j = 0; j <= steps; j++) {
        path.push(p);
        dir = [dir[0] + spread * (red ? 0.045 : 0.03) * Math.cos(a) + 0.015 * Math.sin(j * 1.1 + i), dir[1] - (red ? 0.19 : 0.26), dir[2] - (red ? 0.035 : 0.07)];
        const l = len3(...dir);
        dir = dir.map((c) => c / l);
        p = [p[0] + dir[0] * ds, p[1] + dir[1] * ds, Math.max(p[2] + dir[2] * ds, (red ? -10 : 4) + 0.05 * Math.abs(p[1]))];
      }
      const strands = red ? 6 : 1;
      for (let q = 0; q < strands; q++) {
        const off = [rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)],
          w0 = red ? rng.range(4, 6) : rng.range(4.4, 5.4),
          cut = red ? rng.range(0.72, 1) : 1;
        const pts = [];
        for (let j = 0; j <= Math.round(steps * cut); j++) {
          const t = j / steps,
            spreadOut = (red ? 5 : 1) * Math.sin(Math.PI * Math.min(1, t * 1.4));
          const w = red ? w0 * (1 - 0.9 * Math.pow(t / cut, 1.3)) + 0.35 : w0 * (1 - 0.18 * t);
          pts.push([path[j][0] + off[0] * spreadOut, path[j][1] + off[1] * spreadOut, path[j][2] + off[2] * spreadOut, w, w * (red ? 0.6 : 1)]);
        }
        b.lock(cols[(i + q) % cols.length], pts, w0, w0 * 0.6);
      }
    }
  }
  const leather = 0x613932,
    saddle = 0xa45332,
    brass = 0xf4ae4e,
    steel = 0xa7b9b2;

  PA.ClimberHead = { face, eyeball, hair, tail, anchor, plan, polygonize };
})(globalThis);
