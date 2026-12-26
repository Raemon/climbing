// Ember's clothes and gear: a worn hooded jacket, a wound scarf, a small canvas pack with a flask and a radio on it, a
// climbing belt, loose trousers with plate knee guards, ragged wraps on the forearms. Each piece is a function of
// climbers.js's Surface (millimetres, Y up, looking down -Z; the limbs run down -Y from their joint).
(function (root) {
  'use strict';
  const PA = root.PA,
    PI = Math.PI,
    sides = [-1, 1];
  const V = (...a) => new root.THREE.Vector3(...a);
  const { clamp, sstep } = PA.ClimberHead.tools;

  // colours, and the surface each is of: [cloth, hide, skin, metal, hair, gloss, worn or quilted]
  const C = {
    jacket: 0x628f8c, lining: 0x27474a, scarf: 0x4b504b, scarfDark: 0x363b39, wrap: 0xb8501f, wrapDark: 0x8a3816, sash: 0xc2461c,
    canvas: 0x716b4a, canvasDark: 0x4e4a35, strap: 0x5d5344, strapDark: 0x37322b, pouch: 0x7a5a41, pouchDark: 0x573d2c,
    trousers: 0x756a4f, patch: 0x3c372d, plate: 0xb9b7a6, plateDark: 0x77756b, buckle: 0x33332f, cream: 0xd9d0b2, tin: 0x9ea2a0,
    blue: 0x3f6f96, red: 0xb23a28, sock: 0xc9bfa8, boot: 0x3f4937, bootDark: 0x2a2f26, toe: 0x9a7d52, lace: 0xc8b083, sole: 0x2b2723,
    glove: 0x4a4b47, gloveDark: 0x2b2c2b, frame: 0x5c3f33, frameEdge: 0xa57a55, webbing: 0x53605a, webbingEdge: 0x7d8a78, clip: 0x8f8a7c,
  };
  const cloth = [1, 0, 0, 0, 0, 0, 0],
    worn = [1, 0, 0, 0, 0, 0, -1],
    hide = [0, 1, 0, 0, 0, 0, 0],
    scuffed = [0, 0.55, 0, 0.4, 0, 0, 0],
    metal = [0, 0, 0, 1, 0, 0, 0];
  const finishes = new Map([
    [C.jacket, worn], [C.trousers, [1, 0, 0, 0, 0, 0, -0.7]], [C.canvas, [1, 0, 0, 0, 0, 0, -0.6]], [C.plate, scuffed], [C.plateDark, scuffed], [C.tin, metal], [C.clip, metal],
    ...[C.strap, C.strapDark, C.pouch, C.pouchDark, C.buckle, C.boot, C.bootDark, C.toe, C.sole, C.glove, C.gloveDark, C.frame, C.frameEdge, C.cream, C.blue, C.red].map((c) => [c, hide]),
    [0xe0c25e, [0, 0, 0, 0.25, 0, 1, 0]], // the goggles' mirror
  ]);

  // Folds: ridges of a smooth noise, long round a limb and short along it, as cloth pushed up a limb bunches.
  const hash = (i, j, k) => {
    const h = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
    return h - Math.floor(h);
  };
  function noise(x, y, z) {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    const s = (t) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), w = s(z - k), L = PA.lerp;
    const row = (b, c) => L(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u);
    return L(L(row(0, 0), row(1, 0), v), L(row(0, 1), row(1, 1), v), w);
  }
  // 0 in the hollows to 1 on the ridges
  const folds = (x, y, z, wide, tall, seed) => {
    const skew = 0.35 * x + 0.25 * z,
      n = noise(x / wide + seed, (y + skew) / tall, z / wide + 3.1 * seed),
      m = noise((x / wide) * 1.9 + seed, ((y - skew) / tall) * 1.7, (z / wide) * 1.9);
    return 0.68 * (1 - Math.abs(2 * n - 1)) ** 1.6 + 0.32 * (1 - Math.abs(2 * m - 1)) ** 1.6;
  };
  const pw = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);

  // A garment's form: rows of [y, half width, front, back, x, z], smooth between them. at(a, y, off) is a point on it,
  // a round from its right (+x) by the back (+z).
  function form(rows, power = 0.9) {
    const read = (y) => {
      let i = 0;
      while (i < rows.length - 2 && y < rows[i + 1][0]) i++;
      const p = rows[Math.max(0, i - 1)], a = rows[i], b = rows[i + 1], q = rows[Math.min(rows.length - 1, i + 2)],
        t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
      return [1, 2, 3, 4, 5].map((k) => {
        const [P, A, B, Q] = [p, a, b, q].map((r) => r[k] || 0),
          m0 = (B - P) / 2, m1 = (Q - A) / 2;
        return A + t * (m0 + t * (3 * (B - A) - 2 * m0 - m1 + t * (2 * (A - B) + m0 + m1)));
      });
    };
    const at = (a, y, off = 0) => {
      const [w, f, b, x, z] = read(y),
        c = pw(Math.cos(a), power),
        s = pw(Math.sin(a), power);
      return V(x + c * (w + off), y, z + s * ((s < 0 ? f : b) + off));
    };
    return { at, top: rows[0][0], low: rows[rows.length - 1][0] };
  }
  // the garment itself, its folds `deep` (a number, or by a and y) and its ends turned under
  function sew(b, color, F, count, n, deep, wide = 70, tall = 34, seed = 1) {
    const d = typeof deep === 'function' ? deep : () => deep;
    b.rings(
      n,
      count + 4,
      (j, a, col) => {
        const u = clamp((j - 2) / (count - 1), 0, 1),
          y = F.top + (F.low - F.top) * u,
          p = F.at(a, y),
          h = folds(p.x, p.y, p.z, wide, tall, seed),
          k = d(a, y);
        const turn = j < 2 ? j - 2 : j > count + 1 ? count + 1 - j : 0;
        b.vertex(F.at(a, y - Math.sign(j - 2) * turn * 1.5, k * (h - 0.4) + turn * 7), col, 0.72 + 0.46 * h * Math.min(1, k / 5) + 0.28 * (1 - Math.min(1, k / 5)));
      },
      color,
    );
  }
  // A strap laid along points of a form: [a, y, off]. half: its half width; thick: how far it stands.
  function strap(b, color, F, path, half, thick, more = 3) {
    const curve = new root.THREE.CatmullRomCurve3(path.map((p) => V(...p))),
      n = (path.length - 1) * more,
      pts = [];
    for (let j = 0; j <= n; j++) {
      const q = curve.getPoint(j / n),
        p = F.at(q.x, q.y, q.z),
        e = F.at(q.x + 0.05, q.y, q.z).sub(F.at(q.x - 0.05, q.y, q.z)),
        g = F.at(q.x, q.y + 4, q.z).sub(F.at(q.x, q.y - 4, q.z));
      pts.push([p, g.cross(e).normalize()]);
    }
    ribbon(b, color, pts, half, thick);
  }
  // a flat band through [point, the way it faces]
  function ribbon(b, color, pts, half, thick) {
    const sec = [[-1, 0], [-0.94, 1], [0, 1.15], [0.94, 1], [1, 0], [0.94, -1], [0, -1], [-0.94, -1]],
      T = V(), X = V();
    b.rings(8, pts.length, (j, a, col) => {
      const [p, N] = pts[j],
        [w, h] = sec[Math.round((a * 4) / PI) % 8];
      T.subVectors(pts[Math.min(j + 1, pts.length - 1)][0], pts[Math.max(0, j - 1)][0]);
      X.crossVectors(T, N).normalize();
      b.vertex(V().copy(p).addScaledVector(X, half * w).addScaledVector(N, thick * h), col, Math.abs(w) > 0.9 && h ? 0.82 : 1);
    }, color);
  }
  // a stitched bag: a rounded box of cloth with a little sag to it
  function bag(b, color, x, y, z, w, h, d, sag = 4, power = 0.45, seed = 5) {
    const F = form([[h, w * 0.86, d * 0.8, d * 0.8], [h * 0.78, w * 0.97, d * 0.96, d * 0.96], [0, w, d, d], [-h * 0.72, w * 1.02, d * 1.04, d * 1.04], [-h, w * 0.86, d * 0.84, d * 0.84]], power);
    b.at(x, y, z, 0, 0, 0, () => sew(b, color, F, 14, 32, sag, 60, 42, seed));
  }
  function buckle(b, x, y, z, rx, ry, rz, w = 20, h = 15) {
    b.at(x, y, z, rx, ry, rz, () => {
      b.box(C.buckle, 0, 0, 0, w, h, 5);
      b.box(C.gloveDark, 0, 0, -4, w * 0.62, h * 0.62, 3);
      b.box(C.plateDark, 0, 0, -7, w * 0.16, h * 0.8, 2);
    });
  }

  const TORSO = form([
    [26, 60, 50, 62], [8, 102, 66, 84], [-14, 148, 80, 96], [-46, 170, 95, 105], [-100, 160, 113, 108], [-155, 151, 124, 103], [-205, 137, 115, 97],
    [-262, 119, 97, 90], [-318, 113, 93, 88], [-368, 121, 98, 95], [-412, 134, 106, 107], [-440, 134, 107, 109],
  ], 0.86);

  function jacket(b, k) {
    // deepest folds where the arms pull at it and where it blouses over the belt
    sew(b, C.jacket, TORSO, 46, 56, (a, y) => 8 + 11 * sstep(-230, -400, y) + 7 * sstep(-190, -90, y) * Math.abs(Math.cos(a)), 74, 36, 2);
    // the flap down the front, a little off the middle, and the seam it is sewn along
    const run = (a, from, to, off) => [0, 1, 2, 3, 4, 5].map((i) => [a, from + ((to - from) * i) / 5, off]);
    strap(b, C.jacket, TORSO, run(-PI / 2 + 0.05, 2, -436, 6), 21, 3);
    strap(b, C.lining, TORSO, run(-PI / 2 - 0.12, 2, -436, 5), 3, 2.5);
    for (let i = 0; i < 5; i++) {
      const p = TORSO.at(-PI / 2 + 0.05, -60 - 84 * i, 11);
      b.oval(C.clip, p.x, p.y, p.z, 5.5, 5.5, 3, 1, 10);
    }
    for (const s of sides) {
      const A = (a) => (s > 0 ? a : PI - a);
      // the pack's strap: over the shoulder, down the chest and back under the arm
      const over = [[1.05, -78, 7], [0.85, -20, 8], [0.3, 8, 8], [-0.45, 4, 8], [-0.85, -34, 8], [-1.0, -100, 8], [-0.98, -170, 8], [-0.75, -236, 8], [-0.25, -286, 8], [0.45, -316, 8], [1.0, -330, 8]].map(([a, y, o]) => [A(a), y, o]);
      strap(b, C.strapDark, TORSO, over, 26, 4);
      strap(b, C.strap, TORSO, over.map(([a, y, o]) => [a, y, o + 4]).slice(0, 8), 19, 4);
      const p = TORSO.at(A(-0.98), -190, 19);
      buckle(b, p.x, p.y, p.z, 0.1, -s * 0.35, s * 0.05, 23, 14);
      // slanted pockets
      strap(b, C.lining, TORSO, [[A(-0.55), -300, 5], [A(-0.85), -335, 5], [A(-1.1), -372, 5]], 5, 3);
    }
    // the broad strap across the chest, under the arms to the pack
    const belt = [1.1, 0.6, 0.1, -0.4, -0.85, -1.2, -PI / 2, -PI + 1.2, -PI + 0.85, -PI + 0.4, -PI - 0.1, -PI - 0.6, -PI - 1.1].map((a) => [a, -176 - 26 * Math.cos(a) ** 2, 12]);
    strap(b, C.strapDark, TORSO, belt, 19, 4);
    strap(b, C.strap, TORSO, belt.map(([a, y, o]) => [a, y, o + 3]), 13, 3.5);
    const q = TORSO.at(-PI / 2, -176, 22);
    buckle(b, q.x + 4, q.y, q.z, 0.05, 0, 0, 25, 17);
    // the bound hem
    strap(b, C.lining, TORSO, [...Array(17)].map((_, i) => [-PI / 2 + (i * PI) / 8, -434, 1]), 8, 4, 2);
  }

  // a thick roll of cloth round the neck along a ring of points [x, y, z, across, high]
  function roll(b, color, ring, deep, seed, tall = 26) {
    const P = ring.map((r) => V(r[0], r[1], r[2])),
      closed = ring.closed,
      curve = new root.THREE.CatmullRomCurve3(P, closed),
      n = 64,
      T = V(), X = V(), Y = V();
    b.rings(24, n + 1, (j, a, col) => {
      const t = j / n,
        p = curve.getPoint(t),
        u = t * (closed ? ring.length : ring.length - 1),
        i = Math.floor(u) % ring.length,
        i2 = closed ? (i + 1) % ring.length : Math.min(i + 1, ring.length - 1),
        f = u - Math.floor(u);
      T.copy(curve.getTangent(t));
      // across is out from the neck, high is up
      X.set(p.x, 0, p.z).normalize();
      Y.crossVectors(X, T).normalize();
      if (Y.y < 0) Y.negate();
      const w = PA.lerp(ring[i][3], ring[i2][3], f), h = PA.lerp(ring[i][4], ring[i2][4], f);
      // the folds run the length of the roll
      const c = t * 2 * PI,
        g = folds(a * 26 + 11 * Math.sin(2 * c + seed), 110 * Math.sin(c), 14 * Math.cos(c), 15, 130, seed) * (0.6 + 0.4 * noise(2.5 * Math.cos(c), a + 2.5 * Math.sin(c), seed)),
        m = 1 + (deep * (g - 0.4)) / tall;
      b.vertex(V().copy(p).addScaledVector(X, -w * m * Math.cos(a)).addScaledVector(Y, h * m * Math.sin(a)), col, 0.6 + 0.65 * g);
    }, color);
  }

  // the neck, standing on the chest's origin: climbers.js turns and stretches it to end in the skull's base
  const NECK = 150;
  function neck(b, k) {
    b.cut(k.skin, [[NECK + 18, 26, 28], [NECK + 8, 36, 38], [105, 39, 41], [55, 42, 44], [-10, 50, 50]], 1, 32);
  }
  function collar(b) {
    // the scarf: two loose turns, low under the chin, and a fold hanging in front
    const ring = (y, tilt, r, zc, w, h) => {
      const out = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 2 * PI;
        out.push([r * 0.98 * Math.cos(a), y + tilt * Math.sin(a) + 3 * Math.sin(3 * a), zc + r * Math.sin(a), w * (1 + 0.12 * Math.sin(2 * a + y)), h]);
      }
      out.reverse().closed = true;
      return out;
    };
    roll(b, C.scarfDark, ring(62, 16, 61, 2, 17, 24), 19, 3);
    roll(b, C.scarf, ring(34, 20, 76, -2, 23, 24), 24, 7);
    roll(b, C.scarf, ring(4, 26, 84, -14, 22, 26), 24, 11);
    // the hood, thrown back: its rim round the shoulders open at the throat, its bag hanging behind
    const rim = [[-50, -28, -98, 9, 12], [-86, 6, -62, 17, 22], [-106, 34, -8, 23, 32], [-92, 62, 54, 26, 40], [-48, 76, 96, 28, 42], [0, 80, 108, 29, 42], [48, 76, 96, 28, 42], [92, 62, 54, 26, 40], [106, 34, -8, 23, 32], [86, 6, -62, 17, 22], [50, -28, -98, 9, 12]];
    roll(b, C.jacket, rim, 24, 5, 30);
    const F = form([[78, 62, 40, 30, 0, 96], [40, 98, 60, 52, 0, 92], [-6, 104, 66, 56, 0, 88], [-46, 84, 50, 44, 0, 86], [-78, 40, 24, 22, 0, 86]], 0.95);
    sew(b, C.jacket, F, 18, 40, 11, 52, 40, 9);
  }

  function pack(b) {
    const z = 170;
    bag(b, C.strapDark, 0, -214, 120, 104, 138, 34, 2);
    bag(b, C.canvas, 0, -212, z, 112, 142, 58, 7, 0.55, 3);
    // the lid, a front pocket, and the straps over both
    bag(b, C.canvas, 0, -88, z + 4, 118, 34, 68, 6, 0.6, 8);
    bag(b, C.canvasDark, 0, -262, z + 58, 76, 66, 26, 5, 0.5, 6);
    bag(b, C.canvas, 0, -212, z + 62, 79, 21, 27, 3, 0.5, 2);
    for (const s of sides) {
      const x = s * 47;
      const F = (y, d) => [V(x, y, z + d), V(0, 0, 1)];
      ribbon(b, C.strap, [[V(x, -52, z - 20), V(0, 1, 0)], [V(x, -48, z + 30), V(0, 1, 0.2)], [V(x, -62, z + 68), V(0, 0.8, 0.6)], F(-100, 78), F(-150, 72), F(-200, 92), F(-262, 90), F(-326, 80)], 10, 3);
      buckle(b, x, -146, z + 78, 0, PI, 0, 15, 12);
      // compression straps round the sides
      for (const y of [-160, -290]) ribbon(b, C.strap, [[V(s * 106, y, z - 46), V(s, 0, 0)], [V(s * 119, y, z), V(s, 0, 0)], [V(s * 108, y, z + 50), V(s * 0.8, 0, 0.6)], [V(s * 78, y, z + 64), V(0, 0, 1)]], 8, 3);
    }
    // on the right: a flask in a sleeve, and the radio's aerial; on the left, a bottle
    b.at(116, -118, z + 6, 0.12, 0, -0.16, () => {
      b.cut(C.cream, [[62, 20, 20], [58, 27, 27], [-60, 27, 27], [-64, 24, 24]], 1, 24);
      b.cut(C.tin, [[84, 13, 13], [81, 17, 17], [64, 17, 17], [60, 21, 21]], 1, 20);
      for (const y of [30, -34]) b.cut(C.strapDark, [[y + 8, 27, 27], [y + 7, 29.5, 29.5], [y - 7, 29.5, 29.5], [y - 8, 27, 27]], 1, 24);
    });
    b.at(82, -52, z + 30, 0.3, 0, -0.3, () => {
      b.box(C.buckle, 0, 0, 0, 17, 34, 12);
      b.cut(C.gloveDark, [[172, 2, 2], [168, 3, 3], [60, 3.4, 3.4], [56, 5.5, 5.5], [30, 5.5, 5.5]], 1, 10);
      b.oval(C.tin, -8, 38, 0, 5, 7, 5, 1, 10);
    });
    b.at(-118, -236, z + 8, 0, 0, 0.06, () => {
      bag(b, C.canvasDark, 0, -34, 0, 34, 52, 34, 4, 0.8);
      b.cut(C.blue, [[74, 14, 14], [70, 24, 24], [-30, 26, 26], [-34, 22, 22]], 1, 20);
      b.cut(C.buckle, [[96, 12, 12], [93, 14, 14], [74, 14, 14], [72, 12, 12]], 1, 16);
    });
    // a pen of tools and a rag through the straps
    b.stroke(C.wrapDark, [[70, -300, z + 60, 10, 5], [92, -336, z + 62, 15, 5], [84, -372, z + 64, 11, 4], [90, -398, z + 60, 2, 2]], 9, 5);
  }

  const HIPS = form([[92, 122, 96, 98], [60, 134, 104, 108], [10, 147, 111, 120], [-40, 149, 110, 122], [-90, 134, 100, 108], [-126, 90, 70, 80]], 0.88);
  function harness(b) {
    sew(b, C.trousers, HIPS, 18, 48, 6, 70, 34, 4);
    // the sash wound under the jacket's hem, over it the belt
    for (const [y, h, s] of [[92, 21, 3], [68, 19, 8]]) {
      const ring = [...Array(12)].map((_, i) => {
        const p = HIPS.at((i * PI) / 6, y + 6 * Math.sin((i * PI) / 6 + s), 3);
        return [p.x, p.y, p.z, 13, h];
      });
      ring.reverse().closed = true;
      roll(b, C.sash, ring, 11, s, 20);
    }
    const round = (y, o) => [...Array(17)].map((_, i) => [-PI / 2 + (i * PI) / 8, y, o]);
    strap(b, C.strapDark, HIPS, round(34, 9), 19, 5, 2);
    strap(b, C.webbing, HIPS, round(34, 13), 9, 3.5, 2);
    const q = HIPS.at(-PI / 2, 34, 20);
    buckle(b, q.x, q.y, q.z, 0, 0, 0, 27, 20);
    for (const s of sides) {
      const A = (a) => (s > 0 ? a : PI - a);
      // the belt's leg loops, from the buckle down round the thigh
      strap(b, C.strapDark, HIPS, [[A(-1.35), 28, 8], [A(-1.1), -10, 9], [A(-0.6), -52, 9], [A(0), -74, 10], [A(0.6), -84, 10], [A(1.2), -88, 10]], 15, 4);
      const g = HIPS.at(A(-0.75), 32, 18);
      b.at(g.x, g.y - 14, g.z, 0, -s * 0.8, 0, () => b.stroke(C.lace, [[-20, 8, 0], [-14, -16, -5], [0, -24, -7], [14, -16, -5], [20, 8, 0]], 3.5));
    }
    // the pouch behind the right hip, with a flap, two straps and a loop of hose under it
    const [px, pz] = [138, 92];
    b.at(px, -22, pz, 0, 0.75, -0.05, () => {
      b.at(0, 0, 0, 0, PI, 0, () => {
        bag(b, C.pouch, 0, -8, 0, 54, 62, 34, 6, 0.5, 4);
        bag(b, C.pouchDark, 0, 34, -5, 58, 26, 38, 4, 0.55, 9);
        for (const x of [-26, 26]) {
          ribbon(b, C.strapDark, [[V(x, 58, 0), V(0, 1, 0)], [V(x, 52, -38), V(0, 0.6, -0.8)], [V(x, 20, -46), V(0, 0, -1)], [V(x, -26, -42), V(0, 0, -1)]], 6, 3);
          b.box(C.clip, x, -4, -47, 8, 7, 3);
        }
      });
    });
    b.stroke(C.gloveDark, [[150, -66, 96], [158, -128, 84], [146, -186, 58], [120, -196, 22], [112, -150, 0], [120, -92, -8]].map((p) => [...p, 5, 5]), 5, 5, [1, 0, 0], 10);
    b.cut(C.clip, [[-112, 7, 7, 87, 157], [-130, 7, 7, 82, 157]], 1, 12);
    // the red and blue altimeter clipped before it
    b.at(152, -34, 14, 0, -1.35, 0.08, () => {
      b.box(C.buckle, 0, 0, 0, 25, 31, 14, 0.4);
      b.box(C.red, 0, 7, -10, 19, 18, 7, 0.4);
      b.box(C.cream, 0, 7, -16, 11, 9, 3, 0.4);
      b.box(C.blue, 0, -22, -9, 17, 6, 6, 0.4);
    });
  }
  // the sash's tied end, hanging at the hip and swinging by itself
  function sash(b) {
    b.oval(C.sash, 0, 0, 0, 23, 20, 19, 0.85, 20);
    for (const [c, path] of [
      [C.wrapDark, [[0, 0, 0, 14, 9], [7, -32, -8, 21, 6], [2, -74, -13, 20, 5], [13, -112, -15, 17, 4], [9, -140, -18, 5, 2]]],
      [C.sash, [[2, 0, 0, 15, 9], [22, -34, 5, 22, 7], [30, -72, 9, 19, 6], [42, -104, 18, 12, 5], [46, -124, 24, 2, 2]]],
    ])
      b.lock(c, path, 16, 6);
  }
  function rack(b) {
    for (const [x, y, c] of [[-15, 0, C.tin], [6, -14, C.wrap], [26, -4, C.clip]])
      b.at(x, y, 0, 0, x * 0.021, x * 0.013, () => {
        b.stroke(c, [[16, -60, 0], [14, -80, 0], [6, -90, 0], [-8, -88, 0], [-18, -80, 0], [-21, -64, 0], [-9, -14, 0], [0, -6, 0], [12, -7, 0], [17, -18, 0], [17, -32, 0]], 4.5);
        b.stroke(C.tin, [[16, -62, 0], [16, -31, 0]], 3.2);
      });
  }

  function leg(b, k, s) {
    const F = form([[60, 62, 58, 66], [30, 80, 84, 88], [-30, 84, 91, 94], [-110, 80, 88, 90], [-200, 74, 81, 82], [-290, 69, 76, 74], [-350, 66, 73, 70], [-392, 60, 64, 62]], 0.92);
    sew(b, C.trousers, F, 34, 40, (a, y) => 10 + 9 * sstep(-230, -330, y) + 7 * sstep(-60, 20, y), 58, 40, 6 + s);
    // a dark patch down the inside, a pocket on the outside
    b.at(s * 74, -176, 6, 0, (-s * PI) / 2, 0, () => {
      bag(b, C.trousers, 0, 0, 0, 52, 62, 17, 4, 0.5, 7);
      bag(b, C.trousers, 0, 42, -4, 55, 21, 18, 3, 0.5, 3);
      b.box(C.strapDark, 0, 24, -22, 9, 17, 3);
      b.box(C.clip, 0, 18, -26, 8, 5, 2);
    });
    // the knee guard's upper strap
    strap(b, C.strapDark, F, [...Array(9)].map((_, i) => [-PI / 2 + (i * PI) / 4, -318, 3]), 9, 2.5);
  }

  function calf(b) {
    const F = form([[40, 58, 60, 58], [0, 65, 69, 66], [-60, 63, 65, 70], [-120, 60, 62, 72], [-180, 62, 66, 72], [-222, 63, 68, 70], [-250, 50, 54, 54]], 0.92);
    sew(b, C.trousers, F, 30, 40, (a, y) => 9 + 13 * sstep(-90, -210, y), 56, 27, 12);
    strap(b, C.strapDark, F, [...Array(9)].map((_, i) => [-PI / 2 + (i * PI) / 4, -62, 3]), 9, 2.5);
    strap(b, C.strapDark, F, [...Array(9)].map((_, i) => [-PI / 2 + (i * PI) / 4, -222, 5]), 4, 2.5);
    // The guard: a domed plate of scuffed metal bent round the knee, with a rolled lip and a second plate under it.
    const plate = (color, y0, w, h, rise, z0, lipped) => {
      const rows = [[0.86, -7], [1, -5], [1.03, 1], [0.99, 4.5], [0.93, 3.5], [0.88, 3], [0.7, 0.45 * rise], [0.45, 0.78 * rise], [0.22, 0.95 * rise], [0.02, rise]];
      b.rings(40, rows.length, (j, a, col) => {
        const [s, d] = rows[j],
          x = -w * s * pw(Math.cos(a), 0.78) * (1 - 0.16 * Math.sin(a) * (a > PI ? 1 : 0.2)),
          y = h * s * pw(Math.sin(a), 0.8);
        const dent = 2.2 * (noise(x / 17 + 5, y / 17, y0) - 0.5) * (1 - s);
        b.vertex(V(x, y0 + y, z0 - d - dent + x * x * 0.0085 + y * y * 0.0024), col, j < 2 ? 0.5 : j === 5 ? 0.62 : 0.86 + 0.3 * noise(x / 11, y / 11, 2));
      }, color);
      if (lipped) for (const s of sides) for (const y of [0.5, -0.45]) {
        const x = s * w * 0.8;
        b.oval(C.buckle, x, y0 + y * h, z0 - 4 + x * x * 0.0085 + (y * h) ** 2 * 0.0024, 4.5, 4.5, 3.5, 1, 10);
      }
    };
    plate(C.buckle, -2, 63, 76, 20, -66, false);
    plate(C.plateDark, -58, 43, 36, 12, -73, false);
    plate(C.plate, 6, 60, 62, 33, -74, true);
    // the sock over the boot, and a turn of the orange wrap
    b.cut(C.sock, [[-236, 44, 46], [-262, 49, 51], [-280, 44, 46], [-296, 48, 50], [-314, 43, 45], [-380, 42, 45]], 1, 24, 0.05);
    windings(b, C.wrapDark, -268, -300, 47, 46, 2, 10, 3);
  }

  function boot(b, k) {
    const sole = [[-44, 57, 118, -52], [-50, 61, 124, -54], [-64, 61, 125, -54], [-78, 58, 122, -54]];
    b.cut(C.sole, sole, 0.56, 28);
    b.cut(C.toe, [[-40, 57, 118, -52], [-43, 60, 123, -54], [-52, 60, 123, -54], [-54, 58, 120, -54]], 0.56, 28);
    // the upper, its cuff padded, the toe capped and the heel counter
    b.cut(C.boot, [[66, 42, 44, 6], [62, 47, 49, 6], [46, 49, 52, 4], [40, 45, 49, 4], [22, 47, 55, 0], [0, 50, 70, -13], [-20, 54, 100, -39], [-34, 57, 114, -50], [-46, 58, 118, -52]], 0.68, 28, 0.02);
    b.cut(C.bootDark, [[60, 48, 51, 8], [54, 52, 54, 8], [44, 52, 54, 8], [38, 47, 50, 8]], 0.85, 24);
    b.oval(C.toe, 0, -39, -126, 56, 27, 49, 0.68, 24);
    b.oval(C.bootDark, 0, -22, 42, 47, 30, 25, 0.7, 20);
    // the tongue, with laces crossed over it from hook to hook
    b.stroke(C.bootDark, [[0, 78, -40, 26, 6], [0, 44, -53, 27, 7], [0, 14, -72, 27, 7], [0, -6, -98, 24, 6], [0, -18, -112, 14, 4]], 26, 6);
    const hook = (i) => [27 + i, 50 - 16 * i, -44 - 7.5 * i - 1.9 * i * i];
    for (let i = 0; i < 4; i++)
      for (const s of sides) {
        const [x0, y0, z0] = hook(i),
          [x1, y1, z1] = hook(i + 1);
        b.stroke(C.lace, [[s * x0, y0, z0], [0, (y0 + y1) / 2 + 3, (z0 + z1) / 2 - 15], [-s * x1, y1, z1]], 3);
        b.oval(C.clip, s * x0, y0, z0, 4.5, 4.5, 4.5, 1, 8);
      }
    for (const s of sides) b.stroke(C.lace, [[0, 52, -58], [s * 17, 60, -66], [s * 29, 46, -64], [s * 14, 40, -62], [0, 50, -58]], 2.6);
    b.stroke(C.toe, [[-9, 36, 54], [-8, 74, 60], [8, 74, 60], [9, 36, 54]], 4);
    for (const s of sides) for (let j = 0; j < 5; j++) b.box(C.sole, s * 55, -69, 30 - j * 40, 8, 9, 12, 0.55);
    // (the toe at the front of the sole that Body.footOn puts on the rock)
    let front = 0;
    for (let j = 2; j < b.p.length; j += 3) front = Math.max(front, -b.p[j]);
    for (let j = 2; j < b.p.length; j += 3) if (b.p[j] < 0) b.p[j] *= PA.Body.toeReach / front;
  }

  function sleeve(b) {
    const F = form([[14, 8, 8, 10], [11, 19, 20, 22], [3, 31, 32, 35], [-14, 42, 43, 47], [-56, 51, 53, 56], [-130, 51, 51, 53], [-210, 50, 51, 52], [-280, 53, 54, 53], [-322, 46, 47, 46]], 0.96);
    sew(b, C.jacket, F, 30, 36, (a, y) => 10 + 9 * sstep(-170, -270, y) + 4 * sstep(-60, 0, y), 52, 30, 15);
  }
  // strips wound round a limb from y0 down to y1, each turn a little askew and frayed at its edge
  function windings(b, color, y0, y1, r0, r1, turns, half, seed) {
    for (let i = 0; i < turns; i++) {
      const pts = [],
        t0 = (i + 0.5) / turns,
        tilt = (hash(i, seed, 1) - 0.5) * 16;
      for (let j = 0; j <= 24; j++) {
        const a = (j / 24) * 2 * PI + i,
          y = PA.lerp(y0, y1, t0) + tilt * Math.sin(a + seed) + ((y1 - y0) / turns) * (j / 24 - 0.5) * 0.4,
          r = PA.lerp(r0, r1, clamp((y - y0) / (y1 - y0), 0, 1)) + 1.4 * (i % 3) + 2.2 * noise(4 * Math.cos(a), i * 3.7, 4 * Math.sin(a));
        pts.push([V(r * Math.cos(a), y, r * Math.sin(a)), V(Math.cos(a), 0.18 * (hash(i, j, seed) - 0.5), Math.sin(a))]);
      }
      ribbon(b, color, pts, half * (0.85 + 0.3 * hash(i, 2, seed)), 2.4);
    }
  }
  function bracer(b, k) {
    // the jacket's cuff, pushed up and turned back
    const F = form([[44, 40, 40, 40], [20, 51, 51, 51], [-20, 52, 53, 52], [-52, 53, 54, 53], [-74, 54, 55, 54], [-86, 46, 47, 46]], 0.96);
    sew(b, C.jacket, F, 18, 36, 10, 50, 24, 21);
    b.cut(k.skin, [[-74, 41, 41], [-141, 38, 38], [-207, 32, 30], [-285, 27, 22]], 1, 24);
    windings(b, C.wrapDark, -78, -208, 45, 36, 7, 14, 2);
    windings(b, C.wrap, -72, -212, 47, 37, 8, 11, 9);
    // ends that have worked loose
    for (const [a, y, l, w] of [[0.5, -128, 62, 7], [0.95, -168, 48, 5], [2.4, -108, 44, 6], [-0.4, -190, 34, 4]]) {
      const c = Math.cos(a), s = Math.sin(a), r = 47;
      b.lock(C.wrap, [[r * c, y, r * s, w, 2], [(r + 9) * c, y - 0.2 * l, (r + 9) * s, w, 2], [(r + 13) * c + 4, y - 0.6 * l, (r + 11) * s, w * 0.8, 1.6], [(r + 10) * c, y - l, (r + 16) * s, 1, 1]], w, 2);
    }
    // a splint of plate along the back of the arm, held by the wraps
    b.at(0, -146, -45, 0.09, 0, 0, () => {
      b.box(C.plateDark, 0, 0, 0, 17, 58, 6, 0.4);
      b.box(C.plate, 0, 3, -5, 11, 46, 4, 0.5);
      for (const y of [46, -48]) b.oval(C.buckle, 0, y, -7, 4, 4, 3, 1, 10);
    });
    windings(b, C.wrap, -112, -118, 55, 55, 1, 9, 4);
    windings(b, C.wrapDark, -178, -184, 48, 48, 1, 8, 5);
    // the glove's cuff
    b.cut(C.gloveDark, [[-226, 32, 29], [-230, 37, 33], [-282, 35, 30], [-298, 32, 25]], 0.82, 24);
    b.cut(C.glove, [[-238, 38, 34], [-241, 40, 36], [-262, 39, 35], [-265, 37, 33]], 0.82, 24);
    b.box(C.plateDark, 0, -251, -36, 20, 15, 4);
    b.box(C.buckle, 0, -251, -40, 13, 9, 3);
  }
  function glove(b) {
    b.box(C.gloveDark, 0, 0, -49, 44, 17, 42, 0.65);
    b.oval(C.gloveDark, 0, 0, -13, 36, 22, 28, 0.88, 20);
    b.oval(C.gloveDark, -27, -7, -45, 19, 16, 28, 1, 16);
    // a moulded plate on the back of the hand, and a guard over the knuckles
    b.box(C.glove, 0, 17, -51, 35, 7, 31, 0.6);
    b.box(C.plateDark, 0, 23, -50, 24, 3, 20, 0.6);
    b.box(C.glove, 0, 16, -82, 40, 8, 9, 0.7);
    for (const s of sides) b.oval(C.clip, s * 28, 24, -30, 3, 2, 3, 1, 8);
  }

  PA.EmberKit = { finishes, NECK, jacket, neck, collar, pack, harness, sash, rack, leg, calf, boot, sleeve, bracer, glove };
})(globalThis);
