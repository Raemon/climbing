// Ember's head: a sculpted face (a signed distance, meshed finest where the eyes and mouth are), bright hair combed up
// into a loose knot with locks fallen out of it, and one-piece goggles pushed up on it.
// Millimetres in the head bone's frame, as in climberHead.js: Y up, looking down -Z, the eyes on y = 0.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, sstep, len3, ell, cone, hit, lerpC, rgb, gauss, blinkShape } = PA.ClimberHead.tools;
  // a union with a softer blend than climberHead.js's: no crease where the blend begins
  const smin = (a, b, k) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - (h * h * h * k) / 6;
  };
  const smax = (a, b, k) => -smin(-a, -b, k);

  const EYE = [30, 0, -65.5],
    LID = 13,
    BALL = 11.7;
  const SKULL = [0, 30, 12, 69, 84, 90];
  // the lids' edges at qx from the eye's centre (positive outward), the outer corner a little the higher
  const TILT = 0.09;
  const upperEdge = (qx) => -17.9 + Math.sqrt(Math.max(0, 21.2 * 21.2 - qx * qx)) + TILT * qx;
  const lowerEdge = (qx) => 17.6 - Math.sqrt(Math.max(0, 22.2 * 22.2 - qx * qx)) + TILT * qx;
  const opening = (qx, qy, qz) => {
    const y = qy - TILT * qx;
    return Math.max(Math.hypot(qx, y + 17.9) - 21.2, Math.hypot(qx, y - 17.6) - 22.2, qz + 4);
  };
  // the lips lie round the teeth: their z is taken back by the square of x
  const lipZ = (x, z) => z - 0.015 * x * x;
  // (a bow in the upper lip, and corners a little lifted)
  const upperLip = (x, y, z) => ell(x, y - 0.004 * x * x + 1.1 * Math.exp(-((x / 3.5) ** 2)), lipZ(x, z), 0, -54.6, -81.8, 20, 3.4, 6);
  const lowerLip = (x, y, z) => ell(x, y - 0.006 * x * x, lipZ(x, z), 0, -61.8, -80.6, 16.5, 4.4, 6.5);
  const mouthLine = (x) => -58.3 + 0.005 * x * x;

  function skinSDF() {
    const [ex, ey, ez] = EYE;
    return (x, y, z) => {
      const ax = Math.abs(x);
      let d = ell(x, y, z, ...SKULL);
      const add = (e, k) => (d = smin(d, e, k)),
        cut = (e, k) => (d = smax(d, -e, k));
      // forehead, the long soft oval of the face, cheeks
      add(ell(x, y, z, 0, 36, -26, 60, 54, 60), 30);
      add(ell(x, y, z, 0, -28, -31, 49.5, 66, 50), 30);
      add(ell(ax, y, z, 30, -25, -51, 23, 25, 24), 26);
      add(ell(ax, y, z, 44.5, -14, -38, 17, 13, 25), 26);
      // the jaw from the ear to a small chin
      add(cone(ax, y, z, 49, -34, 2, 41, -56, -9, 8, 8.5), 28);
      add(cone(ax, y, z, 41, -56, -9, 10, -86, -55, 9, 9), 28);
      add(ell(x, y, z, 0, -86, -64.5, 12.5, 11, 14), 22);
      if (z < -30 && y < 45 && y > -110 && d < 45) {
        // the mound of the mouth, the brow, and the hollow the eye lies in
        add(ell(x, y, z, 0, -56, -62, 26, 25, 20.5), 22);
        add(cone(ax, y, z, 7, 15, -76, 39, 16.5, -62, 6.5, 5), 20);
        cut(ell(ax, y, z, 27, 3, -91, 17, 10, 13), 14);
        add(len3(ax - ex, y - ey, z - ez) - LID, 6);
        if (Math.hypot(ax - ex, y - ey) < 22) cut(opening(ax - ex, y - ey, z - ez), 1.1);
        // the nose: a narrow bridge, sides falling to the cheek, a small tip turned a little up
        add(cone(x, y, z, 0, 8, -76, 0, -26, -94, 5, 5), 13);
        add(ell(x, y, z, 0, -25, -83, 10.5, 15, 11), 10);
        add(ell(x, y, z, 0, -29.5, -96.5, 6.6, 6.2, 7.4), 8);
        add(ell(ax, y, z, 8.4, -33.5, -87.5, 5, 4.9, 7.4), 6);
        cut(ell(ax, y, z, 4.5, -38.3, -94, 2.4, 2.2, 4.2), 2.4);
        // the lips and the line between them, the groove above and the hollow below
        cut(cone(x, y, z, 0, -42, -91, 0, -49, -92.5, 1.8, 2.4), 6);
        add(upperLip(x, y, z), 4.5);
        add(lowerLip(x, y, z), 5);
        cut(ell(x, y - 0.005 * x * x, lipZ(x, z), 0, -58.3, -91, 21, 0.75, 7), 1.6);
        cut(ell(x, y, z, 0, -72, -93, 15, 4.5, 9), 10);
      }
      // ears: a leaf laid back against the head, a rim round a bowl, a lobe
      if (ax > 42 && Math.abs(z - 8) < 30 && Math.abs(y + 9) < 36) {
        const u = ax - 63 - 0.3 * (z - 8) - 0.05 * (y + 8),
          w = z - 8 - 0.22 * (y + 8);
        let e = ell(u, y, w, 0, -9, 0, 4, 23.5, 12.5);
        e = smax(e, -ell(u, y, w, 5, -4.5, -1, 4.6, 15, 7.6), 2.5);
        e = smin(e, cone(u, y, w, 0.5, 4, 3, 0.5, -13, 4, 1.9, 1.9), 3);
        e = smin(e, ell(u, y, w, 1, -11, -8.5, 2.6, 4.6, 2.8), 3);
        add(e, 6);
      }
      add(cone(x, y, z, 0, -58, 22, 0, -132, 26, 39, 42), 14);
      return d;
    };
  }

  // Meshed through a warp of each axis that draws the grid close together about the eyes, nose and mouth and lets it
  // out toward the back of the skull: p = at + t (fine + k t^2).
  const AXES = [
    [0, 0.62, 3e-5, -100, 100],
    [-28, 0.68, 1.6e-5, -146, 152],
    [-88, 0.66, 3.3e-5, -46, 152],
  ];
  const WARP = AXES.map(([at, fine, k]) => (t) => at + t * (fine + k * t * t));
  const STEP = 1.95;
  function sculpt() {
    const f = skinSDF(),
      [wx, wy, wz] = WARP,
      most = 1.7; // (how far the warp stretches the grid where the face is: it keeps the mesher's skipping of far cells honest)
    const m = PA.ClimberHead.polygonize((x, y, z) => f(wx(x), wy(y), wz(z)) / most, AXES.map((a) => a[3]), AXES.map((a) => a[4]), STEP);
    for (let i = 0; i < m.P.length; i += 3) for (let a = 0; a < 3; a++) m.P[i + a] = WARP[a](m.P[i + a]);
    return m;
  }

  // The hair: a full head of it over the skull, gathered to the knot. PULL is the way to the knot from the skull's
  // middle; the hair runs along the great circles that meet there, and is ridged into clumps across them.
  const PULL = [0, 0.8, 0.6];
  const across = (nx, ny, nz) => Math.atan2(nx, ny * PULL[2] - nz * PULL[1]);
  const FULL = 11;
  function capSDF() {
    const s = SKULL;
    return (x, y, z) => {
      const ax = Math.abs(x);
      const face = ell(x, y, z, 0, -40, -88, 60, 96, 66);
      const ear = ell(ax, y, z, 69, -11, 5, 14, 24, 15);
      const nx = x / s[3],
        ny = (y - s[1]) / s[4],
        nz = (z - s[2]) / s[5],
        along = (nx * PULL[0] + ny * PULL[1] + nz * PULL[2]) / (len3(nx, ny, nz) || 1),
        ph = across(nx, ny, nz) + 0.12 * Math.sin(5 * along);
      const clump = Math.abs(Math.sin(ph * 13 + 1.3 * Math.sin(ph * 5))) * 1.9 + Math.abs(Math.sin(ph * 31 + 2 * along)) * 0.8;
      const t = 1 + (FULL - 2.4 + clump) * sstep(-2, 20, face) * (0.45 + 0.55 * sstep(0, 14, ear));
      let d = ell(x, y, z, 0, s[1], s[2], s[3] + t, s[4] + t, s[5] + t);
      d = smax(d, -face, 3);
      d = smax(d, -ear, 6);
      return smax(d, -9 - 49 * sstep(-14, 42, z) - y, 6);
    };
  }
  const CAP = [[-96, -76, -110], [96, 138, 128], 2.4];

  const MADE = {};
  const meshes = () => ({ skin: sculpt(), cap: PA.ClimberHead.polygonize(capSDF(), CAP[0], CAP[1], CAP[2]) });
  const prime = (m) => {
    if (!MADE.skin) Object.assign(MADE, { skin: m.skin, cap: m.cap });
  };
  const made = () => {
    if (!MADE.skin) Object.assign(MADE, meshes());
    return MADE;
  };

  // the brow's middle line at t from the nose (0) to the temple (1), and its half thickness
  const brow = (t) => (t < 0.62 ? 16.6 - 4.6 * ((t - 0.62) / 0.62) ** 2 : 16.6 - 5 * ((t - 0.62) / 0.38) ** 2);
  const browHalf = (t) => 3.3 * (1 - 0.7 * t * t) * sstep(-0.06, 0.12, t);

  function face(b, k) {
    const f = skinSDF(),
      mesh = made().skin,
      [ex, , ez] = EYE;
    const base = rgb(k.skin),
      lip = rgb(k.lip),
      blush = rgb(k.blush),
      browC = rgb(k.brow),
      inner = rgb(0xb9736a),
      dark = rgb(0x24110d);
    b.mesh(mesh.P, mesh.I, (x, y, z) => {
      const ax = Math.abs(x),
        qx = ax - ex,
        qz = z - ez;
      let c = base.slice();
      const mix = (t, to) => (c = lerpC(c, to, t));
      const front = sstep(-42, -58, z);
      // the blood in the cheeks, nose, chin and ears
      mix(
        clamp(0.16 * gauss(ax, y, z, 37, -26, -70, 19, 14, 30) + 0.3 * gauss(x, y, z, 0, -30, -100, 11, 9, 14) + 0.16 * gauss(x, y, z, 0, -92, -78, 14, 10, 14) + 0.45 * sstep(62, 71, ax) * sstep(-40, -25, y), 0, 0.8),
        blush,
      );
      // a shade in the socket's inner corner and the fold of the lid
      mix(0.16 * front * gauss(qx, y, 0, -11, 5, 0, 8, 7, 1) + 0.42 * front * gauss(qx, y, 0, 1, 7.4, 0, 13, 1.8, 1), blush);
      // the lips, the upper the darker, and the line between
      const up = upperLip(x, y, z),
        low = lowerLip(x, y, z);
      if (z < -62) {
        mix(0.75 * (1 - sstep(-0.3, 1.5, Math.min(up, low))), lip);
        if (y > mouthLine(x)) mix(0.22 * (1 - sstep(-0.3, 1.5, up)), dark);
        mix(0.72 * (1 - sstep(0.5, 1.5, Math.abs(y - mouthLine(x)))) * sstep(23, 18, ax), dark);
        mix(0.6 * (1 - sstep(0.8, 2.8, Math.hypot(ax - 4.5, (y + 37.8) * 1.2))), dark);
      }
      const r = len3(qx, y, qz);
      if (r < LID + 1 && qz > -8 && z < -56 && Math.abs(y) < 7) mix(0.6, inner);
      // the lashes' root, thickest at the outer corner, and a fainter one below
      if (r < LID + 2.5 && qz < -2 && Math.abs(qx) < 14.5) {
        mix(0.9 * (1 - sstep(0.6, 2.1 + 0.07 * (qx + 12), Math.abs(y - upperEdge(qx) - 0.5))), dark);
        mix(0.35 * (1 - sstep(0.3, 1.5, Math.abs(y - lowerEdge(qx) + 0.3))), dark);
      }
      const t = (ax - 9.5) / 37;
      if (z < -45 && t > -0.03 && t < 1.05) mix(0.92 * (1 - sstep(0.55, 1.25, Math.abs(y - brow(t)) / Math.max(0.4, browHalf(t)))), browC);
      // freckles over the nose and cheeks (drawn in climberPaint.js, as many as this says)
      const freckles = front * clamp(gauss(ax, y, 0, 30, -22, 0, 22, 13, 1) + 0.9 * gauss(x, y, 0, 0, -18, 0, 16, 14, 1), 0, 1);
      return { color: c, cls: [0, 0, 1, 0, 0, 0, freckles] };
    });
    const rng = new PA.RNG(29);
    for (const s of [-1, 1]) {
      // the brow's hairs, laid up and out toward the temple
      for (let i = 0; i < 46; i++) {
        const t = clamp((i + rng.range(-0.5, 0.5)) / 45, 0, 1),
          h = browHalf(t),
          x0 = 9.5 + 37 * t,
          y0 = brow(t) + h * rng.range(-0.8, 0.5),
          rise = PA.lerp(3.4, -0.6, sstep(0, 0.65, t));
        const pts = [];
        for (let j = 0; j <= 3; j++) {
          const u = j / 3,
            p = hit(f, s * (x0 + 5 * u), y0 + rise * u, -140, 0, 0, 1);
          if (p) pts.push([p[0], p[1], p[2] - 0.15 - 0.3 * u, 0.42 * (1 - 0.7 * u), 0.3]);
        }
        if (pts.length > 1) b.stroke(k.brow, pts, 0.4, 0.3, [0, 1, 0], 4);
      }
      // the lashes: a line along the upper lid's edge, drawn out past the outer corner
      const lash = [];
      for (let i = 0; i <= 14; i++) {
        const qx = -11.5 + 25 * (i / 14),
          qy = upperEdge(Math.min(qx, 12.6)) + 0.1,
          r = LID + 0.35;
        lash.push([s * (EYE[0] + qx), qy, EYE[2] - Math.sqrt(Math.max(4, r * r - qx * qx - qy * qy)), 0.3 + 0.65 * sstep(-11, 7, qx) * sstep(14, 10, qx), 0.8]);
      }
      b.stroke(0x24110d, lash, 0.6, 0.6, [0, 1, 0], 6);
    }
    // what moves the face, as offsets from its rest
    const n = b.p.length;
    const shape = (fn) => {
      const delta = new Float32Array(n);
      for (let j = 0; j < n; j += 3) fn(b.p[j] * 1000, b.p[j + 1] * 1000, b.p[j + 2] * 1000, delta, j);
      return new root.THREE.BufferAttribute(delta, 3);
    };
    b.expressions = [
      // a hard pull: the brows down and together, the lips pressed
      shape((x, y, z, d, j) => {
        if (z > -45) return;
        const w = sstep(5, 13, y) * sstep(38, 24, y) * sstep(56, 26, Math.abs(x)),
          press = (1 - sstep(4, 12, Math.abs(y + 58))) * sstep(28, 16, Math.abs(x));
        d[j] = -0.0015 * Math.sign(x) * w;
        d[j + 1] = -0.0028 * w - 0.0006 * press * Math.sign(y + 58);
      }),
      // expectant: a brow lifted, a corner of the mouth up
      shape((x, y, z, d, j) => {
        if (z > -45) return;
        const w = sstep(6, 14, y) * sstep(40, 26, y) * sstep(-10, 20, x) * sstep(58, 30, Math.abs(x)),
          corner = gauss(x, y, z, 19, -57, -80, 9, 7, 12);
        d[j + 1] = 0.0022 * w + 0.0022 * corner;
        d[j] = 0.0008 * corner;
      }),
      shape(blinkShape(EYE, LID, upperEdge, lowerEdge, 1)),
    ];
  }

  // a point on the hair's (or, lower, the face's) surface out from the skull's middle through q, lifted off it
  const skinF = skinSDF(),
    capF = capSDF(),
    headF = (x, y, z) => Math.min(skinF(x, y, z), capF(x, y, z));
  function onHead(q, lift, f = headF) {
    // (below the skull's middle the way out is level, so that a lock hanging by the jaw keeps its height)
    const cy = Math.min(SKULL[1], q[1]),
      dx = q[0],
      dy = q[1] - cy,
      dz = q[2] - SKULL[2],
      l = len3(dx, dy, dz) || 1;
    const p = hit(f, (dx / l) * 200, cy + (dy / l) * 200, SKULL[2] + (dz / l) * 200, -dx / l, -dy / l, -dz / l, 260);
    return p ? [p[0] + (dx / l) * lift, p[1] + (dy / l) * lift, p[2] + (dz / l) * lift] : q;
  }
  const anchor = () => {
    const r = [SKULL[3], SKULL[4], SKULL[5]].map((v) => v + FULL - 1);
    return [0, SKULL[1] + PULL[1] * r[1], SKULL[2] + PULL[2] * r[2]];
  };

  function hair(b, k) {
    const mesh = made().cap,
      A = anchor(),
      base = rgb(k.hair),
      mid = rgb(k.mid),
      rng = new PA.RNG(77),
      pick = () => {
        const u = rng.f();
        return u < 0.4 ? k.mid : u < 0.6 ? k.light : k.hair;
      };
    const toKnot = (x, y, z) => {
      const n = [x, y - SKULL[1], z - SKULL[2]],
        l = len3(...n) || 1,
        t = [A[0] - x, A[1] - y, A[2] - z],
        dn = (t[0] * n[0] + t[1] * n[1] + t[2] * n[2]) / (l * l);
      return t.map((c, i) => c - dn * n[i]);
    };
    b.mesh(mesh.P, mesh.I, (x, y, z) => {
      const ph = across(x / SKULL[3], (y - SKULL[1]) / SKULL[4], (z - SKULL[2]) / SKULL[5]);
      return { color: lerpC(base, mid, 0.5 + 0.5 * Math.sin(ph * 17 + 2 * Math.sin(ph * 7))), cls: [0, 0, 0, 0, 1, 0], tangent: toKnot(x, y, z) };
    });
    // clumps combed over the rest toward the knot: each rises out of the hair and sinks into it again
    for (let i = 0; i < 260; i++) {
      const u = (i + 0.5) / 260,
        th = Math.acos(1 - 2 * u),
        ph = i * 2.399963,
        d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      const r = onHead([d[0] * 100, SKULL[1] + d[1] * 100, SKULL[2] + d[2] * 100], 0, capF);
      if (skinF(...r) < 7 || len3(r[0] - A[0], r[1] - A[1], r[2] - A[2]) < 38) continue;
      const pts = [],
        wide = rng.range(3, 6.5),
        wave = rng.range(-5, 5),
        loose = rng.range(0.4, 2.6);
      for (let j = 0; j <= 9; j++) {
        const t = j / 9,
          q = lerpC(r, A, t * 0.96),
          s = Math.sin(Math.PI * t);
        const c = onHead([q[0] + wave * s, q[1], q[2] + 0.5 * wave * s], -2 + (1.4 + loose) * s, capF);
        pts.push([...c, 0.3 + wide * s * (1 - 0.35 * t), 0.3 + 2.4 * s]);
      }
      b.lock(pick(), pts, wide, 3, [d[2], 0, -d[0]], 6);
    }
    // a lock through points given on the head, waved a little, tapering at both ends
    const strand = (path, wide, thick, lift, wave = 0, col = pick()) => {
      const curve = new root.THREE.CatmullRomCurve3(path.map((p) => new root.THREE.Vector3(...onHead(p, p[3] ?? lift)))),
        n = 12,
        p0 = rng.range(0, 6);
      const pts = curve.getPoints(n).map((p, j) => {
        const t = j / n,
          w = Math.min(1, 0.25 + 4 * t) * Math.pow(1 - t, 0.55) + 0.06;
        return [p.x + wave * t * Math.sin(5 * t * 2 + p0), p.y, p.z + wave * t * Math.cos(5 * t * 2 + p0), wide * w, thick * w];
      });
      b.lock(col, pts, wide, thick, [0, 1, 0], wide < 2 ? 4 : 7);
    };
    for (const s of [-1, 1]) {
      // the fringe, parted off the middle, swept from under the goggles across the temple to the ear
      for (let i = 0; i < 13; i++) {
        const t = i / 12,
          j = () => rng.range(-2.5, 2.5);
        strand([
          [s * (1 + 22 * t) + 6, 58, -84, 0], [s * (17 + 22 * t) + 4, 47 - 6 * (1 - t) + j(), -76, 3], [s * (40 + 12 * t), 34 - 12 * (1 - t) + j(), -58, 4], [s * 60, 24 - 18 * (1 - t) + j(), -30, 4], [s * 68, 18 - 22 * (1 - t) + j(), -8, 2],
        ], rng.range(3.5, 6), 2.4, 3);
      }
      // locks fallen loose before the ear, to the jaw
      for (let i = 0; i < 5; i++) {
        const o = rng.range(-3, 3), low = rng.range(-92, -48);
        strand([
          [s * 50, 40, -44, 2], [s * 60, 14 + o, -32 + o, 4], [s * 62, -22, -24 + 2 * o, 5], [s * 60, low * 0.7, -26 + 2 * o, 6], [s * 57, low, -30 + 3 * o, 9],
        ], rng.range(1.2, 3), 1.4, 3, 4);
      }
      // wisps at the nape
      for (let i = 0; i < 5; i++) {
        const x = rng.range(12, 46);
        strand([[s * x, -20, 80, 0], [s * x, -50, 72, 3], [s * (x + 4), rng.range(-86, -66), 60, 7]], 1.6, 1, 3, 3);
      }
    }
    // one or two across the brow
    strand([[12, 58, -84, 1], [27, 40, -78, 5], [41, 14, -66, 7], [47, -16, -60, 7], [46, -44, -58, 9]], 1.5, 1, 4, 3);
    strand([[8, 58, -84, 1], [-20, 42, -80, 5], [-42, 20, -66, 7], [-52, -6, -54, 7]], 1.3, 0.9, 4, 3);
    // hairs standing off the crown
    for (let i = 0; i < 26; i++) {
      const a = rng.range(0, 6.28),
        r = rng.range(0.35, 1),
        p = [80 * r * Math.sin(a), 110, 20 + 80 * r * Math.cos(a)],
        l = rng.range(10, 26);
      strand([[...p, 0], [p[0] * 0.85, p[1], p[2] * 0.85 + 6, 0.35 * l], [p[0] * 0.7 + rng.range(-9, 9), p[1], p[2] * 0.7 + 14, l]], 0.55, 0.5, 3, 2);
    }
    goggles(b);
  }

  // One-piece goggles on the hair above the forehead: a moulded frame, a wide mirrored lens, a webbing strap.
  function goggles(b) {
    const V = root.THREE.Vector3;
    // a point round the head at a yaw (0 ahead) and a height, d outside the hair
    const at = (yaw, y, d) => {
      const e = FULL - 1,
        k0 = Math.sqrt(Math.max(0.05, 1 - ((y - SKULL[1]) / (SKULL[4] + e)) ** 2));
      return new V(Math.sin(yaw) * ((SKULL[3] + e) * k0 + d), y, SKULL[2] - Math.cos(yaw) * ((SKULL[5] + e) * k0 + d));
    };
    const Y0 = 63,
      n = 56,
      pw = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
    const rim = (a, s, d) => {
      const q = PA.lerp(1, 0.55, sstep(0.3, 1, s)),
        yaw = -0.8 * s * pw(Math.cos(a), q); // (wound to face outward)
      let y = 22 * (s < 0.8 ? s : 1 - (1 - s) * 1.9) * pw(Math.sin(a), q + 0.07);
      if (y < 0) y += 8 * Math.exp(-((yaw / 0.17) ** 2)) * Math.min(1, -y / 14);
      // (the lens is flatter than the head: further off it in the middle)
      return at(yaw, Y0 + y, d + 5 * Math.cos(yaw * 1.6));
    };
    const frame = [[1.0, -8], [1.05, 0], [1.05, 8], [1.0, 12], [0.93, 12.5], [0.89, 10.5], [0.88, 7]];
    b.rings(n, frame.length, (j, a, col) => b.vertex(rim(a, frame[j][0], frame[j][1]), col, j === 3 || j === 4 ? 1.15 : 0.85), 0x5c3f33);
    const inset = [[0.945, 13.1], [0.93, 13.6], [0.91, 13.1]];
    b.rings(n, inset.length, (j, a, col) => b.vertex(rim(a, inset[j][0], inset[j][1]), col, 1), 0xa57a55);
    // the mirror: bands of gold, green, blue and rose across it, as a coated lens has
    const bands = [0x6d3a3c, 0xb98a3a, 0xe0c25e, 0x6f9c7c, 0x4d8791, 0xc9b56a, 0xb0603e].map((h) => rgb(h));
    const lens = [0.9, 0.75, 0.6, 0.45, 0.3, 0.15, 0.02];
    b.rings(
      n,
      lens.length,
      (j, a, col) => {
        const p = rim(a, lens[j], 9 + 3.5 * (1 - lens[j] * lens[j]));
        const u = clamp(0.5 + p.x / 128 + (p.y - Y0) / 260, 0, 0.999) * (bands.length - 1),
          i = Math.floor(u),
          c = lerpC(bands[i], bands[i + 1], sstep(0, 1, u - i)),
          g = 0.75 + 0.5 * sstep(-16, 18, p.y - Y0);
        col.setRGB(c[0], c[1], c[2]);
        b.vertex(p, col, g);
      },
      0xe0c25e,
    );
    // the strap, back round the head and under the knot, and the clips that hold it to the frame
    const band = (color, from, to, count, half, thick) => {
      const drop = (yaw) => Y0 - 16 * sstep(0.8, 2.4, Math.abs(yaw > Math.PI ? yaw - 2 * Math.PI : yaw));
      const sec = [[-1, 0], [-1, 1], [-0.4, 1.2], [0.4, 1.2], [1, 1], [1, 0], [0.4, -1], [-0.4, -1]];
      b.rings(8, count, (j, a, col) => {
        const yaw = from + ((to - from) * j) / (count - 1),
          [h, d] = sec[Math.round((a * 8) / (2 * Math.PI)) % 8];
        b.vertex(at(yaw, drop(yaw) + h * half, 4.5 + d * thick), col, 1);
      }, color);
    };
    band(0x53605a, 0.78, 2 * Math.PI - 0.78, 60, 11, 2);
    band(0x7d8a78, 0.8, 2 * Math.PI - 0.8, 60, 5, 2.6);
    for (const s of [0, 1])
      for (const [y, w] of [[0.8, 0.1], [1.06, 0.045]]) {
        const u = s ? 2 * Math.PI - y - w : y;
        band(w > 0.08 ? 0x5c3f33 : 0x8f8a7c, u, u + w, 5, 14, 4.5);
      }
  }

  // What stands from the tie (the mesh's origin): a loose knot of curls, and the ends that have come out of it.
  function tail(b, k) {
    const rng = new PA.RNG(413),
      cols = [k.hair, k.mid, k.light, k.mid];
    b.at(0, 0, 0, 0.64, 0, 0, () => b.cut(0x2b2622, [[-6, 15, 15], [-2, 17, 17], [5, 17, 17], [9, 14, 14]], 1, 24));
    // up is out from the head, back away from the face
    const U = [0, 0.8, 0.6],
      B = [0, -0.6, 0.8];
    const put = (x, u, w) => [x, U[1] * u + B[1] * w, U[2] * u + B[2] * w];
    // the body of the knot, so that nothing shows through between the curls
    b.at(...put(0, 46, 12), 0.64, 0, 0, () => b.oval(k.hair, 0, 0, 0, 40, 42, 42, 1, 20));
    for (let i = 0; i < 64; i++) {
      // each curl goes up out of the tie, out round the knot and in again underneath or behind
      const a = i * 2.399963,
        out = rng.range(0.72, 1.1) * 47,
        turn = rng.range(-0.9, 0.9),
        pts = [],
        w0 = rng.range(4.5, 8);
      const end = rng.range(2.1, 2.9);
      for (let j = 0; j <= 11; j++) {
        const t = j / 11,
          th = t * end,
          r = 5 + out * Math.sin(th) * (1 + 0.08 * Math.sin(9 * t + i)),
          c = a + turn * t;
        pts.push([...put(r * Math.cos(c), 4 + 44 * (1 - Math.cos(th)), 12 * t + r * Math.sin(c)), w0 * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.15))) * (1 - 0.75 * t * t * t), 3.6 * (1 - 0.6 * t * t)]);
      }
      b.lock(cols[i % 4], pts, w0, 3.6, [Math.sin(a), 0, Math.cos(a)], 7);
    }
    // the ends: waving back and down from the knot, thinning to nothing
    for (let i = 0; i < 44; i++) {
      const pts = [],
        len = rng.range(90, i < 30 ? 190 : 240),
        w0 = i < 30 ? rng.range(4, 8) : rng.range(0.8, 1.6),
        fan = rng.range(-1, 1),
        p0 = rng.range(-0.7, 0.7),
        steps = 18,
        droop = rng.range(0.05, 0.13);
      let p = put(fan * 18, rng.range(34, 74), 30),
        d = [0.4 * fan, 0.25, 0.9];
      for (let j = 0; j <= steps; j++) {
        const t = j / steps,
          wv = (3 + 9 * t) * Math.sin(8.5 * t + p0 + 0.4 * fan);
        pts.push([p[0] + 0.5 * wv, p[1] + wv, p[2], w0 * Math.pow(1 - t, 0.7) + 0.25, 0.6 * w0 * Math.pow(1 - t, 0.7) + 0.2]);
        d = [d[0], d[1] - droop, d[2]];
        const l = len3(...d);
        d = d.map((c) => c / l);
        p = p.map((c, a) => c + (d[a] * len) / steps);
      }
      b.lock(cols[(i + 1) % 4], pts, w0, w0 * 0.6, [1, 0, 0], w0 < 2 ? 4 : 7);
    }
    // and stray hairs off the knot
    for (let i = 0; i < 16; i++) {
      const a = rng.range(0, 6.28),
        r = rng.range(28, 42),
        h = rng.range(30, 66),
        l = rng.range(16, 34);
      b.lock(k.mid, [put(r * Math.cos(a), h, r * Math.sin(a)), put((r + l * 0.5) * Math.cos(a), h + l * 0.6, (r + l * 0.4) * Math.sin(a)), put((r + l) * Math.cos(a + 0.4), h + l * 0.5, 8 + (r + l) * Math.sin(a + 0.4))].map((p, j) => [...p, 0.7 - 0.25 * j, 0.6 - 0.2 * j]), 0.6, 0.6, [1, 0, 0], 4);
    }
  }

  const eyeball = (b) => PA.ClimberHead.ball(b, BALL, 0x7f9660, 0x2c3a26);
  PA.EmberHead = { face, eyeball, hair, tail, anchor, meshes, prime, eye: EYE };
})(globalThis);
