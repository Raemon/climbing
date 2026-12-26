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

  // a jacket cut for her: sloped narrow shoulders, the bust, drawn in at the waist and out again over the hips
  const CUT = form([
    [24, 50, 44, 54], [12, 70, 56, 70], [-4, 96, 68, 82], [-24, 124, 79, 91], [-52, 139, 90, 96], [-92, 138, 100, 100], [-140, 134, 108, 98], [-190, 122, 101, 92],
    [-245, 106, 88, 84], [-295, 99, 82, 80], [-340, 108, 88, 87], [-385, 126, 97, 102], [-425, 136, 102, 111],
  ], 0.92);
  const TORSO = {
    ...CUT,
    at(a, y, off = 0) {
      const p = CUT.at(a, y, off);
      if (p.z < 0) p.z -= 21 * Math.exp(-(((Math.abs(p.x) - 58) / 46) ** 2) - ((y + 152) / (y > -152 ? 58 : 38)) ** 2);
      return p;
    },
  };

  function jacket(b, k) {
    // deepest folds where the arms pull at it and where it blouses over the belt
    sew(b, C.jacket, TORSO, 46, 56, (a, y) => 6 + 8 * sstep(-260, -390, y) + 5 * sstep(-190, -90, y) * Math.abs(Math.cos(a)), 74, 36, 2);
    // the flap down the front, a little off the middle, and the seam it is sewn along
    const run = (a, from, to, off) => [0, 1, 2, 3, 4, 5].map((i) => [a, from + ((to - from) * i) / 5, off]);
    strap(b, C.jacket, TORSO, run(-PI / 2 + 0.05, 2, -421, 6), 21, 3);
    strap(b, C.lining, TORSO, run(-PI / 2 - 0.12, 2, -421, 5), 3, 2.5);
    for (let i = 0; i < 5; i++) {
      const p = TORSO.at(-PI / 2 + 0.05, -56 - 80 * i, 11);
      b.oval(C.clip, p.x, p.y, p.z, 5.5, 5.5, 3, 1, 10);
    }
    for (const s of sides) {
      const A = (a) => (s > 0 ? a : PI - a);
      // the pack's strap: over the shoulder, down the chest and back under the arm
      const over = [[1.05, -78, 7], [0.85, -20, 8], [0.3, 8, 8], [-0.45, 4, 8], [-0.85, -34, 8], [-1.02, -90, 7], [-0.86, -165, 7], [-0.6, -225, 7], [-0.15, -268, 7], [0.45, -296, 7], [1.0, -310, 7]].map(([a, y, o]) => [A(a), y, o]);
      strap(b, C.strapDark, TORSO, over, 20, 3.5);
      strap(b, C.strap, TORSO, over.map(([a, y, o]) => [a, y, o + 3.5]).slice(0, 8), 14, 3.5);
      const p = TORSO.at(A(-0.78), -186, 16);
      buckle(b, p.x, p.y, p.z, 0.1, -s * 0.55, s * 0.1, 18, 11);
      // slanted pockets
      strap(b, C.lining, TORSO, [[A(-0.5), -318, 5], [A(-0.8), -345, 5], [A(-1.05), -376, 5]], 5, 3);
    }
    // the broad strap across the chest, under the arms to the pack
    const belt = [1.1, 0.6, 0.1, -0.4, -0.85, -1.2, -PI / 2, -PI + 1.2, -PI + 0.85, -PI + 0.4, -PI - 0.1, -PI - 0.6, -PI - 1.1].map((a) => [a, -104 - 40 * Math.cos(a) ** 2, 10]);
    strap(b, C.strapDark, TORSO, belt, 13, 3.5);
    strap(b, C.strap, TORSO, belt.map(([a, y, o]) => [a, y, o + 3]), 9, 3);
    const q = TORSO.at(-PI / 2, -104, 18);
    buckle(b, q.x + 4, q.y, q.z, 0.05, 0, 0, 19, 13);
    // the bound hem
    strap(b, C.lining, TORSO, [...Array(17)].map((_, i) => [-PI / 2 + (i * PI) / 8, -418, 1]), 8, 4, 2);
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
    b.cut(k.skin, [[NECK + 18, 26, 27], [NECK + 8, 33, 35], [105, 34, 36], [55, 37, 39], [-10, 48, 46]], 1, 32);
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
    roll(b, C.scarfDark, ring(50, 14, 52, 0, 14, 19), 15, 3);
    roll(b, C.scarf, ring(27, 17, 62, -4, 18, 20), 19, 7);
    roll(b, C.scarf, ring(3, 22, 68, -14, 17, 21), 19, 11);
    // the hood, thrown back: its rim round the shoulders open at the throat, its bag hanging behind
    const rim = [[-44, -30, -86, 7, 9], [-72, 2, -52, 12, 16], [-86, 22, -4, 16, 21], [-73, 42, 44, 18, 26], [-38, 52, 74, 19, 27], [0, 55, 84, 20, 27], [38, 52, 74, 19, 27], [73, 42, 44, 18, 26], [86, 22, -4, 16, 21], [72, 2, -52, 12, 16], [44, -30, -86, 7, 9]];
    roll(b, C.jacket, rim, 17, 5, 22);
    const F = form([[52, 48, 30, 22, 0, 76], [24, 74, 44, 38, 0, 74], [-12, 80, 48, 42, 0, 74], [-48, 64, 38, 34, 0, 76], [-74, 30, 18, 16, 0, 78]], 0.95);
    sew(b, C.jacket, F, 18, 40, 11, 52, 40, 9);
  }

  // (made on a broader back than hers, and set on it smaller: climbers.js packAt)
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

  const HIPS = form([[96, 104, 84, 86], [62, 122, 92, 104], [20, 144, 98, 122], [-24, 160, 100, 134], [-66, 162, 96, 130], [-104, 142, 82, 106], [-132, 84, 56, 68]], 0.94);
  function harness(b) {
    sew(b, C.trousers, HIPS, 18, 48, 6, 70, 34, 4);
    // the sash wound under the jacket's hem, over it the belt
    for (const [y, h, s] of [[84, 19, 3]]) {
      const ring = [...Array(12)].map((_, i) => {
        const p = HIPS.at((i * PI) / 6, y + 6 * Math.sin((i * PI) / 6 + s), 3);
        return [p.x, p.y, p.z, 13, h];
      });
      ring.reverse().closed = true;
      roll(b, C.sash, ring, 11, s, 20);
    }
    const round = (y, o) => [...Array(17)].map((_, i) => [-PI / 2 + (i * PI) / 8, y, o]);
    strap(b, C.strapDark, HIPS, round(48, 5), 15, 4, 2);
    strap(b, C.webbing, HIPS, round(48, 8), 7, 3, 2);
    const q = HIPS.at(-PI / 2, 48, 14);
    buckle(b, q.x, q.y, q.z, 0, 0, 0, 21, 15);
    for (const s of sides) {
      const A = (a) => (s > 0 ? a : PI - a);
      // the belt's leg loops, from the buckle down round the thigh
      strap(b, C.strapDark, HIPS, [[A(-1.35), 38, 5], [A(-1.1), 0, 6], [A(-0.6), -50, 6], [A(0), -78, 7], [A(0.6), -88, 7], [A(1.2), -92, 7]], 11, 3.5);
      const g = HIPS.at(A(-0.75), 46, 13);
      b.at(g.x, g.y - 14, g.z, 0, -s * 0.8, 0, () => b.stroke(C.lace, [[-20, 8, 0], [-14, -16, -5], [0, -24, -7], [14, -16, -5], [20, 8, 0]], 3.5));
    }
    // the pouch behind the right hip, with a flap, two straps and a loop of hose under it
    const [px, pz] = [132, 98];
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
    const F = form([[56, 50, 52, 64], [26, 72, 78, 88], [-30, 79, 88, 92], [-100, 74, 85, 82], [-190, 65, 76, 69], [-280, 57, 67, 60], [-350, 53, 63, 57], [-392, 50, 56, 52]], 0.96);
    sew(b, C.trousers, F, 34, 40, (a, y) => 7 + 7 * sstep(-240, -340, y) + 4 * sstep(-60, 20, y), 58, 40, 6 + s);
    // a dark patch down the inside, a pocket on the outside
    b.at(s * 66, -150, 4, 0, (-s * PI) / 2, s * 0.06, () => {
      bag(b, C.trousers, 0, 0, 0, 44, 52, 12, 4, 0.5, 7);
      bag(b, C.trousers, 0, 36, -3, 46, 17, 13, 3, 0.5, 3);
      b.box(C.strapDark, 0, 20, -16, 7, 14, 3);
      b.box(C.clip, 0, 14, -19, 6, 4, 2);
    });
    // the knee guard's upper strap
    strap(b, C.strapDark, F, [...Array(9)].map((_, i) => [-PI / 2 + (i * PI) / 4, -322, 3]), 7, 2.5);
  }

  function calf(b) {
    const F = form([[38, 46, 50, 46], [0, 52, 59, 54], [-60, 50, 55, 62], [-120, 50, 53, 66], [-180, 50, 54, 63], [-226, 51, 56, 58], [-252, 41, 46, 47]], 0.96);
    sew(b, C.trousers, F, 30, 40, (a, y) => 6 + 11 * sstep(-100, -215, y), 56, 27, 12);
    strap(b, C.strapDark, F, [...Array(9)].map((_, i) => [-PI / 2 + (i * PI) / 4, -58, 3]), 7, 2.5);
    strap(b, C.strapDark, F, [...Array(9)].map((_, i) => [-PI / 2 + (i * PI) / 4, -222, 5]), 4, 2.5);
    // The guard: a domed plate of scuffed metal bent round the knee, with a rolled lip and a second plate under it.
    const plate = (color, y0, w, h, rise, z0, lipped) => {
      const rows = [[0.86, -7], [1, -5], [1.03, 1], [0.99, 4.5], [0.93, 3.5], [0.88, 3], [0.7, 0.45 * rise], [0.45, 0.78 * rise], [0.22, 0.95 * rise], [0.02, rise]];
      b.rings(40, rows.length, (j, a, col) => {
        const [s, d] = rows[j],
          x = -w * s * pw(Math.cos(a), 0.78) * (1 - 0.16 * Math.sin(a) * (a > PI ? 1 : 0.2)),
          y = h * s * pw(Math.sin(a), 0.8);
        const dent = 2.2 * (noise(x / 17 + 5, y / 17, y0) - 0.5) * (1 - s);
        b.vertex(V(x, y0 + y, z0 - d - dent + x * x * 0.0105 + y * y * 0.0024), col, j < 2 ? 0.5 : j === 5 ? 0.62 : 0.86 + 0.3 * noise(x / 11, y / 11, 2));
      }, color);
      if (lipped) for (const s of sides) for (const y of [0.5, -0.45]) {
        const x = s * w * 0.8;
        b.oval(C.buckle, x, y0 + y * h, z0 - 4 + x * x * 0.0105 + (y * h) ** 2 * 0.0024, 4.5, 4.5, 3.5, 1, 10);
      }
    };
    plate(C.buckle, -1, 51, 62, 15, -56, false);
    plate(C.plateDark, -48, 35, 29, 9, -62, false);
    plate(C.plate, 5, 49, 51, 25, -62, true);
    // the sock over the boot, and a turn of the orange wrap
    b.cut(C.sock, [[-236, 37, 40], [-262, 42, 45], [-280, 38, 41], [-296, 41, 44], [-314, 37, 40], [-380, 38, 42]], 1, 24, 0.05);
    windings(b, C.wrapDark, -268, -300, 41, 40, 2, 9, 3);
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
    const F = form([[20, 7, 8, 9], [17, 15, 18, 20], [9, 26, 30, 32], [-10, 37, 41, 43], [-54, 45, 48, 49], [-130, 42, 43, 45], [-210, 40, 41, 43], [-280, 43, 44, 43], [-322, 38, 39, 38]], 0.96);
    sew(b, C.jacket, F, 30, 36, (a, y) => 7 + 8 * sstep(-180, -275, y) + 3 * sstep(-60, 0, y), 52, 30, 15);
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
    const F = form([[38, 33, 33, 33], [18, 42, 42, 42], [-20, 43, 44, 43], [-52, 44, 45, 44], [-74, 45, 46, 45], [-86, 38, 39, 38]], 0.96);
    sew(b, C.jacket, F, 18, 36, 10, 50, 24, 21);
    b.cut(k.skin, [[-74, 35, 35], [-141, 32, 32], [-207, 27, 25], [-285, 25, 20]], 1, 24);
    windings(b, C.wrapDark, -78, -208, 38, 30, 7, 13, 2);
    windings(b, C.wrap, -72, -212, 39.5, 31, 8, 10, 9);
    // ends that have worked loose
    for (const [a, y, l, w] of [[0.5, -128, 62, 7], [0.95, -168, 48, 5], [2.4, -108, 44, 6], [-0.4, -190, 34, 4]]) {
      const c = Math.cos(a), s = Math.sin(a), r = 39;
      b.lock(C.wrap, [[r * c, y, r * s, w, 2], [(r + 9) * c, y - 0.2 * l, (r + 9) * s, w, 2], [(r + 13) * c + 4, y - 0.6 * l, (r + 11) * s, w * 0.8, 1.6], [(r + 10) * c, y - l, (r + 16) * s, 1, 1]], w, 2);
    }
    // a splint of plate along the back of the arm, held by the wraps
    b.at(0, -146, -37, 0.09, 0, 0, () => {
      b.box(C.plateDark, 0, 0, 0, 14, 52, 5, 0.4);
      b.box(C.plate, 0, 3, -4, 9, 41, 3.5, 0.5);
      for (const y of [46, -48]) b.oval(C.buckle, 0, y, -7, 4, 4, 3, 1, 10);
    });
    windings(b, C.wrap, -112, -118, 46, 46, 1, 8, 4);
    windings(b, C.wrapDark, -178, -184, 40, 40, 1, 7, 5);
    // the glove's cuff
    b.cut(C.gloveDark, [[-226, 27, 25], [-230, 32, 28], [-282, 31, 27], [-298, 29, 23]], 0.82, 24);
    b.cut(C.glove, [[-238, 33, 29], [-241, 35, 31], [-262, 34, 30], [-265, 32, 28]], 0.82, 24);
    b.box(C.plateDark, 0, -251, -31, 17, 13, 4);
    b.box(C.buckle, 0, -251, -35, 11, 8, 3);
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

  PA.EmberKit = { finishes, NECK, packAt: { scale: 0.86, y: -0.012, z: -0.006 }, jacket, neck, collar, pack, harness, sash, rack, leg, calf, boot, sleeve, bracer, glove };
})(globalThis);
