// Two climbing kits for the existing Body and Hands. The contact geometry (including every
// phalanx) stays on the original rig. Bake the rigid pieces into one colour mesh per joint.
(function (root) {
  'use strict';
  const PA = root.PA,
    PI = Math.PI,
    sides = [-1, 1];
  let T;
  const v = (...a) => new T.Vector3(...a);
  const ink = 0x21202a,
    leather = 0x613932,
    saddle = 0xa45332,
    tan = 0xdb8b4c,
    brass = 0xf4ae4e;
  const steel = 0xa7b9b2,
    nickel = 0xe7e3c6,
    web = 0x31303a,
    rubber = 0x212330,
    orange = 0xeb5c27;
  const kits = {
    rook: {
      skin: 0xbc734d,
      blush: 0xa35639,
      lip: 0x783c32,
      hair: 0x281e24,
      mid: 0x423039,
      light: 0x684838,
      shell: 0x377478,
      dark: 0x224652,
      lightShell: 0x61918b,
      scarf: 0xb84423,
      trim: 0xf08c3c,
      pants: 0x828054,
      pack: 0xc2863d,
    },
    ember: {
      skin: 0xefaa79,
      blush: 0xd97b55,
      lip: 0x973d3a,
      hair: 0x8e281c,
      mid: 0xd33c17,
      light: 0xff7626,
      shell: 0x499992,
      dark: 0x204651,
      lightShell: 0x86c1ab,
      scarf: 0x253643,
      trim: 0xf96124,
      pants: 0x49444a,
      pack: 0x7c8050,
    },
  };

  // Model space in millimetres, Y up, looking down -Z. A row is height, half-width,
  // half-depth, centre Z, centre X, value. Tight pairs of rows make the turned edges of cloth.
  class Surface {
    constructor() {
      this.p = [];
      this.c = [];
      this.i = [];
      this.matrix = new T.Matrix4();
    }
    at(x, y, z, rx, ry, rz, fn) {
      const save = this.matrix;
      this.matrix = save.clone().multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z));
      fn();
      this.matrix = save;
    }
    vertex(point, col, gain) {
      point.applyMatrix4(this.matrix);
      this.p.push(point.x * 0.001, point.y * 0.001, point.z * 0.001);
      this.c.push(col.r * gain, col.g * gain, col.b * gain);
    }
    rings(n, count, point, color) {
      const first = this.p.length / 3,
        col = new T.Color(color);
      for (let j = 0; j < count; j++)
        for (let k = 0; k < n; k++) {
          const a = first + j * n + k,
            b = first + j * n + ((k + 1) % n);
          point(j, (k * 2 * PI) / n, col);
          if (j) this.i.push(a - n, b - n, a, b - n, b, a);
          if (k > 0 && k < n - 1) {
            if (!j) this.i.push(first, b, a);
            if (j === count - 1) this.i.push(a - k, a, b);
          }
        }
    }
    cut(color, rows, power = 1, n = 16, folds = 0) {
      const arc = (a) => Math.sign(a) * Math.pow(Math.abs(a), power);
      this.rings(
        n,
        rows.length,
        (j, a, col) => {
          const [y, w, d, z = 0, x = 0, light = 1] = rows[j];
          const f = folds * Math.sin(4 * a + y * 0.043) * Math.sin(3 * a - y * 0.012);
          this.vertex(v(x + w * arc(Math.cos(a)) * (1 + f), y + 48 * f, z + d * arc(Math.sin(a)) * (1 + f)), col, light * (1 + 1.8 * f));
        },
        color,
      );
    }
    oval(color, x, y, z, w, h, d, power = 1, n = 12) {
      this.cut(
        color,
        [
          [y + h, w * 0.08, d * 0.08, z, x], [y + h * 0.82, w * 0.57, d * 0.57, z, x], [y + h * 0.45, w * 0.9, d * 0.9, z, x], [y, w, d, z, x],
          [y - h * 0.45, w * 0.9, d * 0.9, z, x], [y - h * 0.82, w * 0.57, d * 0.57, z, x, 0.92], [y - h, w * 0.08, d * 0.08, z, x, 0.8],
        ],
        power,
        n,
      );
    }
    box(color, x, y, z, w, h, d, bevel = 0.18) {
      const b = Math.min(w, h, d) * bevel;
      this.cut(
        color,
        [
          [y + h, w - b, d - b, z, x, 1.15], [y + h - b, w, d, z, x], [y - h + b, w, d, z, x, 0.9], [y - h, w - b, d - b, z, x, 0.68],
        ],
        0.32,
        12,
      );
    }
    // Parallel-transport a flattened brush down a curve. The final two coordinates on
    // each guide point can set the two radii independently (webbing, hair and piping).
    stroke(color, points, width, depth = width, axis = [1, 0, 0], n = 8) {
      const path = points.map((p) => v(...p)),
        X = v(...axis),
        Y = v(),
        Z = v(),
        P = v();
      this.rings(
        n,
        path.length,
        (j, a, col) => {
          if (!a) {
            Y.subVectors(path[Math.max(0, j - 1)], path[Math.min(j + 1, path.length - 1)]).normalize();
            Z.crossVectors(X, Y);
            if (Z.lengthSq() < 0.0001) Z.crossVectors(Math.abs(Y.z) < 0.9 ? v(0, 0, 1) : v(0, 1, 0), Y);
            Z.normalize();
            X.crossVectors(Y, Z).normalize();
          }
          const [, , , w = width, d = depth] = points[j];
          this.vertex(
            P.copy(path[j])
              .addScaledVector(X, w * Math.cos(a))
              .addScaledVector(Z, d * Math.sin(a)),
            col,
            1 - 0.1 * Math.abs(Math.cos(a)),
          );
        },
        color,
      );
    }
    mesh(material) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
      g.setIndex(this.i);
      g.computeVertexNormals();
      const m = new T.Mesh(g, material);
      m.castShadow = m.receiveShadow = true;
      return m;
    }
  }

  function face(b, k, red) {
    const jaw = red ? 64 : 82;
    b.cut(k.skin, [
      [110, 61, 73, 6], [77, 98, 100, 6], [38, 108, 108, 3], [12, 106, 104, 0, 0, 0.78], [-10, 104, 104, -1], [-32, 99, 103, -1, 0, 1.06],
      [-59, 91, 92, -8, 0, 0.91], [-86, jaw, 75, -19, 0, 0.82], [-106, red ? 42 : 60, 53, -39], [-116, red ? 24 : 42, 30, -59, 0, 0.82],
      [-120, 19, 15, -56, 0, 0.66],
    ], 0.82, 32);
    // Bridge, tip and wings of the nose
    b.cut(k.skin, [
      [17, 8, 6, -100], [-18, 10, 12, -103], [-34, red ? 13 : 16, 14, -109], [-39, 15, 12, -109], [-44, 10, 7, -105, 0, 0.63],
    ], 0.92);
    for (const s of sides) {
      b.oval(k.blush, s * 11, -40, -112, 5, 2.6, 4);
      b.oval(k.skin, s * 106, -21, 0, 16, 27, 17);
      b.oval(k.blush, s * 116, -21, -6, 7, 17, 10);
      if (red || s < 0) b.oval(brass, s * 113, -42, -6, 5, 7, 5);
      // Each eye sits on the cheek plane. The line at the top continues out past the iris.
      const brow = red ? 22 : 19;
      b.stroke(k.hair, [
        [s * 16, brow, -106, 2, 2], [s * 31, brow + 4, -105, red ? 4 : 6, 3], [s * 52, brow + 10, -100, red ? 4 : 6, 4], [s * 76, brow + 4, -87, 1, 1],
      ], 3, 3, [0, 1, 0]);
      if (red)
        for (const [x, y, z] of [
          [47, -30, -98], [58, -28, -94], [66, -33, -90], [39, -34, -101], [54, -36, -96],
        ])
          b.oval(k.blush, s * x, y, z, 1.65, 1.45, 1.6, 1, 6);
      else {
        b.stroke(0x503331, [
          [s * 96, -23, -32, 11, 8], [s * 89, -59, -39, 9, 7], [s * 74, -84, -53, 8, 7], [s * 50, -102, -76, 5, 4], [s * 25, -111, -87, 2, 2],
        ], 9, 6);
      }
    }
    b.stroke(k.lip, [
      [-28, -68, -96, 1, 1], [-12, -69, -99, 2, 2], [0, -68, -99, 2.8, 2], [13, -69, -99, 2, 2], [28, red ? -64 : -67, -96, 1, 1],
    ], 2, 2, [0, 1, 0]);
    b.stroke(0x49272b, [
      [-26, -68, -97], [0, -70, -101], [19, -68, -99], [28, red ? -64 : -67, -97],
    ], 1.25);
    if (!red) {
      b.cut(k.hair, [
        [-92, 9, 4, -93], [-102, 15, 6, -90], [-112, 24, 14, -82], [-121, 21, 16, -74], [-129, 10, 7, -68],
      ], 0.8, 14);
      b.stroke(k.mid, [
        [-9, -105, -96, 4, 2], [-6, -122, -90, 3, 2], [2, -130, -77, 1, 1],
      ], 4, 2);
    }
  }
  function eyes(b, k, red) {
    for (const s of sides)
      b.at(s * 43, 0, -98, 0, -s * 0.27, s * 0.09, () => {
        const h = red ? 13.5 : 10.8,
          r = red ? 11 : 9;
        b.oval(0xffefd4, 0, 0, 0, 23, h, 7, 0.86, 20);
        b.oval(ink, -s * 2, 1, -6, r + 1, h * 0.96, 3);
        b.oval(red ? 0x328078 : 0xbf7029, -s * 2, 0, -8, r - 1, h * 0.83, 2);
        b.oval(0x201822, -s * 2, 2, -9, r * 0.66, h * 0.73, 2);
        b.oval(0xfffdee, 2, 5, -11, 3.2, 3.2, 1);
        b.stroke(ink, [
          [-s * 22, -2, -2, 1, 1], [-s * 13, h * 0.7, -6, 1.9, 2], [0, h * 0.92, -7, 2.7, 2], [s * 14, h * 0.66, -5, 3, 3], [s * 23, h * 0.18, -1, 2, 2],
          [s * (red ? 30 : 24), red ? 6 : 1, 1, 0.4, 0.4],
        ], 2, 2, [0, 1, 0]);
      });
  }
  function hair(b, k, red) {
    b.oval(k.hair, 0, 40, 26, 126, 125, 128, 1, 24);
    b.oval(k.hair, 0, -25, 79, 99, 64, 66);
    const lock = (c, ps) => b.stroke(c, ps, 10, 8, [1, 0, 0], 10);
    // Swept locks rising to the knot, alternating umber and copper.
    for (const s of sides)
      for (let j = 0; j < 5; j++) {
        const a = j * 0.38,
          x = s * 108 * Math.cos(a),
          y = 47 + 106 * Math.sin(a);
        lock(j % 2 ? k.hair : k.mid, [
          [x * 0.88, y * 0.76, -64, 23, 23], [x, y, -23, 33, 25], [x * 1.04, y + 6, 44, 33, 25], [x * 0.8, y + 4, 111, 31, 23],
          [x * 0.43, red ? 113 : y - 24, 151, 24, 17], [s * (red ? 5 : 27), red ? 125 : y - 42, red ? 160 : 186, 2, 2],
        ]);
      }
    for (const s of sides) {
      lock(k.mid, [
        [s * 80, 85, -51, 26, 22], [s * 103, 36, -38, 21, 19], [s * 99, 1, -49, 14, 15], [s * 94, -40, -41, 2, 2],
      ]);
      lock(k.hair, [
        [s * 89, 17, 40, 30, 21], [s * 106, -28, 46, 23, 22], [s * 93, -82, 48, 2, 2],
      ]);
      if (red) {
        lock(k.mid, [
          [s * 64, 99, -79, 28, 20], [s * 91, 48, -77, 15, 12], [s * 87, 2, -85, 8, 7], [s * 95, -30, -72, 5, 4], [s * 84, -66, -78, 1, 1],
        ]);
        lock(k.light, [
          [s * 86, 55, -90, 3, 3], [s * 84, 1, -92, 2, 2], [s * 96, -30, -76, 1, 1],
        ]);
      }
    }
    if (red) {
      lock(k.mid, [
        [63, 113, -40, 45, 31], [35, 145, -57, 47, 30], [-15, 149, -49, 52, 35], [-79, 109, -47, 28, 23], [-106, 68, -54, 3, 4],
      ]);
      b.oval(ink, 0, 138, 144, 48, 43, 41);
      b.oval(brass, 0, 149, 151, 47, 40, 36);
    } else {
      for (const [x, y, w] of [
        [-65, 147, 38], [-23, 160, 45], [20, 166, 35], [58, 151, 28],
      ]) {
        lock(x < 0 ? k.mid : k.hair, [
          [x, 96, -54, w, 26], [x + 12, y - 22, -62, w, 28], [x + 6, y, -30, w * 0.7, 18], [x - 23, y + 15, 5, 15, 10], [x - 41, y + 36, 8, 1, 1],
        ]);
      }
      lock(k.mid, [
        [-58, 86, -82, 31, 20], [-91, 62, -75, 19, 14], [-115, 12, -64, 1, 1],
      ]);
      lock(k.hair, [
        [30, 99, -90, 25, 19], [62, 52, -92, 17, 17], [85, 26, -86, 1, 1],
      ]);
    }
    // Leather headband and two convex smoked lenses with painted reflections
    b.cut(leather, [
      [93, 133, 140, 14], [90, 138, 146, 14], [59, 138, 143, 14], [55, 131, 140, 14],
    ], 1, 32);
    b.cut(saddle, [
      [88, 139, 147, 14], [81, 139, 147, 14],
    ], 1, 32);
    b.box(steel, 0, 78, -128, 21, 7, 7);
    for (const s of sides) {
      b.at(s * 53, 82, -118, -0.26, -s * 0.33, 0, () => {
        b.oval(ink, 0, 0, 2, 55, 40, 22, 0.69, 24);
        b.oval(red ? brass : steel, 0, 1, -8, 51, 36, 20, 0.64, 24);
        b.oval(ink, 0, 1, -15, 46, 31, 17, 0.66, 24);
        b.oval(red ? 0x633934 : 0x21384c, 0, 1, -20, 42, 27, 15, 0.7, 24);
        b.oval(red ? 0xea9243 : 0x72bec2, 0, 10, -30, 36, 12, 5, 0.85, 16);
        b.stroke(0xfffbd1, [
          [-21, 17, -34, 4, 1], [-8, 0, -36, 3, 2], [-1, -10, -35, 1, 1],
        ], 3, 2);
        b.oval(nickel, 17, 17, -33, 9, 2, 2);
      });
      b.box(brass, s * 124, 75, -48, 9, 16, 16);
      b.box(leather, s * 131, 75, -47, 4, 10, 10);
    }
  }

  function tail(b, k, red) {
    if (red) {
      for (let i = -2; i <= 2; i++) {
        const x = i * 21;
        b.stroke(i === 0 ? k.light : i % 2 ? k.mid : k.hair, [
          [0, 0, 0, 19, 19], [x * 0.45, 38, 21, 29, 31], [x, 55 - Math.abs(i) * 9, 55, 33, 40], [x + 12, 24, 105, 30, 37], [x + 15, -33, 128, 24, 29],
          [x + 25, -82 + 9 * i, 144, 14, 17], [x + 37, -94 + 9 * i, 176, 1, 1],
        ], 18, 18);
      }
      b.stroke(k.light, [
        [-12, 15, 7], [-42, 56, 33], [-65, 46, 80], [-62, -12, 127], [-74, -31, 149, 1, 1],
      ], 4);
    } else {
      // Two narrow head-wrap ends
      for (const s of sides)
        b.stroke(s < 0 ? tan : saddle, [
          [0, 0, 0], [s * 16, 0, 56], [s * 23, -31, 91], [s * 39, -34, 140], [s * 45, -72, 194], [s * 65, -78, 211, 5, 1],
        ], 13, 2);
    }
  }

  function collar(b, k, red) {
    b.cut(k.skin, [
      [141, 54, 50], [63, 54, 52], [0, 67, 68],
    ]);
    b.oval(k.dark, 0, -40, 99, 167, 107, 100, 0.85, 24);
    b.oval(k.shell, 0, -29, 107, 159, 92, 100, 0.9, 24);
    // High wrapped cowl on Ember, a knotted neckerchief on Rook
    b.cut(k.scarf, [
      [67, 79, 75, 2], [54, 102, 93], [26, 110, 99], [-8, 122, 113], [-36, 105, 107, -8],
    ], 0.9, 24, 0.05);
    for (const s of sides) {
      b.stroke(s > 0 ? k.scarf : red ? k.dark : 0x93351d, [
        [-s * 95, 40, 52, 24, 25], [-s * 98, 22, -33, 25, 24], [-s * 65, -2, -89, 25, 19], [0, -25, -103, 22, 17], [s * 91, -28, -71, 16, 15],
      ], 22, 20, [0, 1, 0], 12);
    }
    if (!red) {
      b.cut(k.scarf, [
        [-14, 108, 36, -75], [-47, 105, 28, -100], [-110, 61, 23, -119, -7], [-175, 5, 8, -127, -18],
      ], 0.8, 16, 0.07);
      b.stroke(k.trim, [
        [78, -68, -121], [29, -130, -134], [-17, -159, -133], [-56, -105, -137],
      ], 3);
    } else
      b.stroke(k.lightShell, [
        [-105, 33, 55], [-113, 17, -20], [-81, -19, -78], [-20, -45, -106], [30, -53, -107],
      ], 4);
  }
  function jacket(b, k, red) {
    const w = red ? 0.91 : 1,
      waist = red ? 119 : 145;
    b.cut(k.shell, [
      [15, 74, 68, 2], [-12, 146 * w, 97], [-53, 202 * w, 116], [-108, 206 * w, 127, -2], [-174, 196 * w, 134, -6, 0, 1.05],
      [-209, 181 * w, 122, -7, 0, 0.83], [-267, waist + 16, 106], [-306, waist, 100, 0, 0, 0.81], [-318, waist + 3, 103, 0, -2, 1.04],
      [-331, waist, 99, 0, 0, 0.73], [-363, waist + 12, 110], [-397, waist + 14, 111], [-420, waist, 104, 0, 0, 0.7], [-490, waist, 95],
    ], 0.83, 24, 0.042);
    b.cut(red ? k.trim : k.dark, [
      [-406, waist + 9, 112], [-411, waist + 14, 115], [-452, waist + 13, 112], [-468, waist, 104],
    ], 0.83, 24, 0.025);
    b.stroke(k.dark, [
      [0, -40, -110], [0, -130, -137], [0, -183, -142], [0, -278, -109], [0, -334, -101], [0, -384, -113], [0, -417, -110],
    ], 9, 5);
    for (let j = 0; j < 4; j++) b.oval(red ? brass : steel, 0, -190 - j * 63, [-139, -121, -106, -115][j], 5, 5, 4, 1, 8);
    for (const s of sides) {
      const p = [
        [s * 96, -218, 142], [s * 140, -62, 97], [s * 142, -9, 33], [s * 136, -8, -33], [s * 121, -51, -99], [s * 106, -142, -124], [s * 109, -203, -119],
        [s * 128, -270, -79], [s * (waist + 5), -326, -18], [s * 114, -354, 75], [s * 68, -318, 144],
      ];
      b.stroke(ink, p, 27, 12);
      b.stroke(red ? 0x535052 : leather, p, 24, 14);
      // A short bar tack above the adjuster, then a bright keeper below it.
      for (const t of [0.33, 0.44, 0.55]) {
        const x = s * (121 - 15 * t),
          y = -51 - 91 * t,
          z = -114 - 25 * t;
        b.stroke(red ? 0xb4a690 : tan, [
          [x - 11, y, z], [x + 11, y, z],
        ], 1.6);
      }
      b.at(s * 113, -216, -125, 0.45, 0, 0, () => b.box(red ? k.trim : tan, 0, 0, 0, 24, 5, 4));
      b.at(s * 107, -176, -132, 0.06, 0, s * 0.06, () => {
        b.box(steel, 0, 0, 0, 25, 20, 6);
        b.box(web, 0, 0, -5, 17, 14, 4);
        b.box(red ? k.trim : saddle, 0, -13, -9, 14, 15, 3);
        b.box(nickel, 0, 7, -9, 19, 3, 3);
      });
      b.stroke(k.lightShell, [
        [s * 29, -360, -111, 1, 1], [s * 64, -342, -99, 3, 2], [s * 88, -321, -84, 1, 1],
      ], 3, 2, [0, 1, 0]);
      b.stroke(k.dark, [
        [s * 48, -377, -113], [s * 100, -331, -84], [s * 126, -301, -64],
      ], 5);
      b.stroke(k.lightShell, [
        [s * 50, -384, -112], [s * 102, -338, -84], [s * 126, -310, -64],
      ], 2);
    }
    if (red) {
      b.stroke(web, [
        [-105, -141, -134], [0, -152, -151], [105, -141, -134],
      ], 11, 6, [0, 1, 0]);
      b.box(steel, 24, -151, -158, 18, 14, 5);
      b.box(ink, 24, -151, -162, 10, 11, 3);
    }
  }
  function pack(b, k, red) {
    const w = red ? 128 : 149,
      h = red ? 143 : 165,
      z = red ? 178 : 188;
    b.box(web, 0, -220, 137, w + 4, h + 5, 50, 0.6);
    b.box(k.pack, 0, -218, z, w, h, 76, 0.75);
    b.box(leather, 0, -196 - h * 0.9, z, w + 2, 35, 78, 0.6);
    b.box(red ? 0x9da26b : 0xe3a54f, 0, -248 + h, z + 19, w + 5, 56, 77, 0.75);
    b.box(saddle, 0, -254, z + 67, w * 0.64, 72, 38, 0.65);
    b.box(tan, 0, -210, z + 79, w * 0.65, 28, 31, 0.55);
    for (const s of sides) {
      b.box(web, s * w * 0.72, -215, z + 73, 13, h * 0.91, 8);
      b.box(steel, s * w * 0.72, -202, z + 80, 17, 19, 6);
      b.box(leather, s * w * 0.72, -206, z + 87, 11, 14, 4);
      b.box(ink, s * w * 0.72, -197, z + 89, 14, 2, 3);
      b.oval(brass, s * w * 0.48, -224, z + 109, 5, 5, 3);
    }
    // Mountain badge in ivory tape, visible over the shoulder in play
    b.stroke(nickel, [
      [-44, -280, z + 107], [-12, -243, z + 107], [17, -280, z + 107],
    ], 5);
    b.stroke(nickel, [
      [5, -263, z + 107], [22, -248, z + 107], [48, -280, z + 107],
    ], 5);
    if (red) {
      b.at(0, -67, z + 18, 0, 0, PI / 2, () => {
        b.cut(0xcdaf76, [
          [171, 27, 27], [167, 42, 42], [154, 46, 46], [-154, 46, 46], [-167, 42, 42], [-171, 27, 27],
        ]);
        for (const s of sides)
          b.cut(leather, [
            [s * 92 + 12, 49, 49], [s * 92 - 12, 49, 49],
          ]);
      });
    } else {
      for (let i = 0; i < 5; i++) {
        const arc = [];
        for (let j = 0; j <= 24; j++) arc.push([133 + 16 * Math.cos((j * PI) / 12) + i * 6, -240 + 115 * Math.sin((j * PI) / 12), 224 + 42 * Math.cos((j * PI) / 12)]);
        b.stroke(i % 2 ? tan : brass, arc, 6);
      }
      b.box(leather, 151, -245, 262, 24, 17, 11);
    }
  }

  function harness(b, k, red) {
    const w = red ? 164 : 173;
    b.oval(k.pants, 0, -18, 0, w, 121, 116, 0.82, 20);
    b.cut(web, [
      [79, w - 9, 113], [69, w, 121], [19, w + 7, 126], [11, w, 120],
    ], 0.82, 24);
    b.cut(leather, [
      [67, w + 1, 124], [30, w + 8, 129],
    ], 0.82, 24);
    b.box(steel, 0, 49, -129, 42, 27, 7);
    b.box(ink, 0, 49, -137, 32, 17, 4);
    b.box(saddle, -14, 49, -142, 25, 13, 4);
    for (const s of sides) {
      b.stroke(web, [
        [s * 35, 53, -133], [s * 80, 4, -120], [s * 152, -45, -82], [s * 165, -56, 32],
      ], 19, 10);
      b.box(ink, s * 110, 51, -104, 13, 31, 13);
    }
    const side = red ? -1 : 1;
    b.at(side * 174, -9, -44, 0, -side * 0.7, -side * 0.16, () => {
      b.box(leather, 0, 0, 0, 63, 68, 39, 0.62);
      b.box(red ? 0xc05a2b : 0x984029, 0, -8, -21, 55, 48, 24, 0.6);
      b.box(saddle, 0, 26, -15, 62, 27, 37, 0.58);
      b.box(leather, 0, 16, -51, 13, 35, 4);
      b.oval(brass, 0, 0, -56, 6, 6, 4);
    });
    b.cut(k.trim, [
      [41, 52, 45, 147, -32], [-54, 49, 44, 148, -32], [-71, 34, 35, 146, -32],
    ]);
    b.cut(web, [
      [56, 53, 46, 147, -32], [38, 54, 47, 147, -32],
    ]);
    b.oval(nickel, -32, 56, 147, 41, 4, 32);
  }
  function rack(b) {
    for (const [x, y, c] of [
      [-15, 0, orange], [6, -18, steel], [24, -6, brass],
    ])
      b.at(x, y, 0, 0, x * 0.021, x * 0.013, () => {
        b.stroke(c, [
          [18, -67, 0], [16, -90, 0], [7, -100, 0], [-9, -98, 0], [-20, -90, 0], [-24, -72, 0], [-10, -16, 0], [0, -6, 0], [14, -7, 0], [20, -19, 0],
          [19, -36, 0],
        ], 6);
        b.stroke(nickel, [
          [18, -70, 0], [17, -35, 0],
        ], 4);
        b.stroke(ink, [
          [18, -60, 0], [18, -45, 0],
        ], 6);
      });
  }
  function leg(b, k, red, s) {
    const w = red ? 88 : 96;
    b.cut(k.pants, [
      [70, 49, 52], [46, w * 0.86, 88], [0, w, 99], [-81, w, 102], [-138, w - 4, 91, 0, 0, 0.76], [-180, w - 6, 93, 0, 0, 1.06],
      [-224, w - 10, 85, 0, 0, 0.84], [-250, 76, 79, 0, 0, 0.72], [-270, 81, 83, 0, 0, 1.09], [-295, 68, 71, 0, 0, 0.7], [-318, 76, 81], [-380, 65, 68],
    ], 0.9, 18, 0.06);
    b.cut(web, [
      [-92, w + 6, 106], [-99, w + 8, 107], [-126, w + 6, 103], [-131, w + 1, 98],
    ], 0.89);
    b.at(s * (w - 7), -191, 0, 0, (-s * PI) / 2, 0, () => {
      b.box(red ? 0x5e5450 : 0x727249, 0, 0, 0, 60, 63, 22, 0.65);
      b.box(red ? 0x73665c : 0x96915e, 0, 37, -7, 62, 26, 22, 0.7);
      b.box(saddle, 0, 31, -30, 13, 18, 3);
      b.oval(brass, 0, 22, -33, 4, 4, 3);
    });
  }
  function calf(b, k, red) {
    b.oval(k.pants, 0, 0, 0, 72, 74, 75);
    b.cut(k.pants, [
      [0, 70, 72], [-72, 70, 71], [-113, red ? 65 : 73, 66, 5, 0, 0.76], [-147, red ? 67 : 83, 79, 8, 0, 1.09], [-182, red ? 63 : 78, 76, 6, 0, 0.87],
      [-209, 55, 58, 6, 0, 0.7], [-242, 58, 60], [-255, 47, 49],
    ], 0.9, 16, 0.065);
    for (const y of [18, -69])
      b.cut(web, [
        [y + 12, 76, 76], [y - 13, 76, 77],
      ]);
    b.box(rubber, 0, -17, -63, 65, 76, 28, 0.72);
    b.box(red ? 0x847d6a : 0x43454b, 0, -16, -81, 56, 64, 18, 0.85);
    b.box(red ? 0xa2977c : 0x575960, 0, 17, -94, 46, 18, 8, 0.65);
    for (const s of sides) for (const y of [-50, 20]) b.oval(steel, s * 43, y, -100, 4, 4, 3, 1, 8);
    b.cut(leather, [
      [-224, 52, 53], [-370, 43, 45], [-388, 42, 44],
    ]);
    for (let i = 0; i < 4; i++)
      b.at(0, -240 - i * 24, 0, 0, 0, i % 2 ? 0.1 : -0.17, () => {
        const w = 56 - i * 2;
        b.cut(i % 2 ? (red ? orange : saddle) : 0xc19d6e, [
          [13, w - 2, w - 2], [9, w, w], [-10, w, w], [-13, w - 4, w - 3],
        ]);
      });
  }
  function boot(b, k) {
    b.cut(rubber, [
      [-43, 61, 124, -54], [-60, 63, 127, -54], [-78, 61, 124, -54],
    ], 0.54, 20);
    b.cut(web, [
      [42, 47, 51], [22, 53, 62, -4], [-4, 55, 78, -18], [-26, 60, 117, -51], [-47, 62, 124, -54], [-60, 61, 124, -54],
    ], 0.62, 20);
    b.cut(k.dark, [
      [39, 51, 58], [13, 56, 62], [-9, 57, 69, -8],
    ], 0.72);
    b.oval(rubber, 0, -43, -130, 60, 28, 54, 0.62);
    for (const s of sides) {
      b.stroke(saddle, [
        [s * 44, 20, -13], [s * 52, -26, -51], [s * 50, -48, -89],
      ], 12, 7, [0, 1, 0]);
      for (let i = 0; i < 3; i++)
        b.stroke(brass, [
          [s * 39, 15 - i * 17, -57 - i * 24], [0, 17 - i * 15, -78 - i * 21], [-s * 38, -i * 17, -83 - i * 22],
        ], 3.5);
    }
    b.box(k.trim, 0, 21, 58, 13, 24, 5);
  }
  function sleeve(b, k, red) {
    const w = red ? 70 : 81;
    b.cut(k.shell, [
      [59, 22, 22], [48, 55, 55], [10, w, w], [-51, w + 1, w], [-118, w - 6, w - 8], [-153, w - 9, w - 8, 0, 0, 0.77], [-194, w - 13, w - 12],
      [-209, w - 16, w - 12, 0, 0, 0.79], [-227, w - 8, w - 6, 0, 0, 1.08], [-247, w - 18, w - 14, 0, 0, 0.68], [-281, 67, 67], [-309, 56, 57],
    ], 0.97, 16, 0.058);
    b.cut(k.dark, [
      [-101, w - 2, w - 1], [-121, w - 1, w], [-137, w - 5, w - 2],
    ]);
    b.cut(red ? k.trim : k.lightShell, [
      [-108, w, w], [-115, w + 1, w + 1],
    ]);
  }
  function bracer(b, k, red) {
    b.oval(k.shell, 0, 0, 0, 63, 60, 64);
    b.cut(k.shell, [
      [0, 61, 63], [-41, 72, 71], [-72, 65, 65], [-96, 68, 67],
    ], 0.95, 16, 0.057);
    b.cut(red ? k.dark : 0xaba361, [
      [-70, 64, 65], [-78, 73, 72], [-109, 71, 72], [-116, 62, 62],
    ], 0.96, 16, 0.043);
    b.cut(k.skin, [
      [-85, 52, 52], [-141, 48, 49], [-207, 40, 38], [-285, 33, 27],
    ]);
    for (let j = 0; j < 4; j++)
      b.at(0, -146 - 20 * j, 0, 0, 0, j % 2 ? 0.18 : -0.13, () => {
        const w = 51 - j * 3;
        b.cut(red ? (j % 2 ? saddle : orange) : j % 2 ? 0xd2a467 : 0xf4d59b, [
          [14, w, w - 1], [10, w + 2, w], [-14, w, w - 2],
        ]);
      });
    b.cut(rubber, [
      [-220, 42, 39], [-232, 45, 40], [-276, 40, 33], [-298, 35, 27],
    ], 0.77);
    b.cut(saddle, [
      [-236, 46, 42], [-256, 46, 40],
    ], 0.76);
    b.box(steel, 0, -249, -40, 21, 17, 4);
    b.box(ink, 0, -249, -44, 14, 10, 3);
  }
  function glove(b, k) {
    b.box(web, 0, 0, -49, 47, 18, 43, 0.65);
    b.oval(rubber, 0, 0, -15, 39, 24, 29, 0.88);
    b.box(0x4f4d4e, 1, 18, -57, 34, 5, 24, 0.65);
    for (const x of [-28, -9, 10, 29]) b.box(rubber, x, 18, -78, 7, 5, 10, 0.7);
    b.box(k.trim, 0, 23, -44, 17, 2, 3);
    b.oval(web, -28, -7, -45, 21, 17, 29);
  }

  class Climbers {
    constructor(body, hands, uniforms) {
      T = root.THREE;
      this.body = body;
      this.hands = hands;
      this.classic = [];
      this.built = new Map();
      const collect = (o) => {
        if (o.isMesh) this.classic.push(o);
      };
      body.root.traverse(collect);
      for (const h of hands.hands) {
        h.upper.traverse(collect);
        h.fore.traverse(collect);
        h.inner.children.forEach(collect); // leave the moving fingers and thumb on the rig
      }
      const m = (this.material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.79, envMapIntensity: 0.4 }));
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, uniforms);
      };
      m.customProgramCacheKey = () => 'pa-climber';
      this.x = v();
      this.y = v();
      this.z = v();
      this.basis = new T.Matrix4();
      this.q = new T.Quaternion();
    }
    build(id) {
      const B = this.body,
        H = this.hands,
        red = id === 'ember',
        k = kits[id];
      const kit = { red, meshes: [], upper: [], legs: [], swing: { x: 0, v: 0 } };
      const bind = (parent, name, fn, ...args) => {
        const b = new Surface();
        fn(b, k, red, ...args);
        const mesh = b.mesh(this.material);
        mesh.name = id + '/' + name;
        parent.add(mesh);
        kit.meshes.push(mesh);
        return mesh;
      };
      bind(B.chest, 'shell', jacket);
      kit.upper.push(bind(B.chest, 'cowl', collar), bind(B.chest, 'pack', pack), bind(B.head, 'face', face), bind(B.head, 'hair', hair));
      kit.eyes = bind(B.head, 'eyes', eyes);
      kit.upper.push(kit.eyes);
      kit.tail = bind(B.head, 'tie', tail);
      kit.upper.push(kit.tail);
      kit.tail.position.set(0, red ? 0.16 : 0.066, red ? 0.146 : 0.158);
      bind(B.pelvis, 'harness', harness);
      kit.rack = bind(B.pelvis, 'rack', rack);
      kit.rack.position.set(red ? 0.191 : -0.2, 0.046, -0.042);
      for (const g of B.legs) {
        const h = H.hands[g.s > 0 ? 1 : 0];
        kit.legs.push({ g, thigh: bind(g.thigh, 'trousers', leg, g.s), shin: bind(g.shin, 'knee', calf) });
        bind(g.foot, 'boot', boot);
        bind(h.upper, 'sleeve', sleeve).rotation.x = PI / 2;
        bind(h.fore, 'wrap', bracer).rotation.x = PI / 2;
        bind(h.inner, 'glove', glove);
      }
      return kit;
    }
    select(id) {
      if (!PA.CLIMBERS.includes(id)) id = PA.CLIMBERS[0];
      if (this.id === id) return;
      this.id = id;
      if (this.active) for (const m of this.active.meshes) m.visible = false;
      for (const m of this.classic) m.visible = id === 'classic';
      if (id !== 'classic' && !this.built.has(id)) this.built.set(id, this.build(id));
      this.active = this.built.get(id);
      this.hands.mats.skin.color.set(this.active ? kits[id].skin : PA.SKIN);
      if (this.active) for (const m of this.active.meshes) m.visible = true;
      this.body.classic = !this.active;
    }
    // The round stock limbs have no roll constraint. Keep the knee plates facing out of
    // the bend as the leg folds, even when the shin is vertical and lookAt flips over.
    orient(mesh, pole) {
      const bone = mesh.parent,
        X = this.x,
        Y = this.y,
        Z = this.z;
      Y.set(0, 0, 1).applyQuaternion(bone.quaternion);
      X.copy(pole).addScaledVector(Y, -pole.dot(Y));
      if (X.lengthSq() < 0.0001) X.set(0, Math.abs(Y.z) > 0.9 ? 1 : 0, 1).cross(Y);
      X.normalize();
      Z.crossVectors(X, Y);
      mesh.quaternion.setFromRotationMatrix(this.basis.makeBasis(X, Y, Z)).premultiply(this.q.copy(bone.quaternion).invert());
    }
    update(dt, time, vy, effort = 0) {
      const a = this.active,
        B = this.body;
      if (!a || !B.root.visible) return;
      for (const m of a.upper) m.material = B.first ? B.hiddenMat : this.material;
      for (const { g, thigh, shin } of a.legs) {
        const angle = g.s * (B.wasHang ? g.kphi : 0.18);
        const pole = (this.pole || (this.pole = v())).set(Math.cos(angle), 0, Math.sin(angle)).applyQuaternion(B.pelvis.quaternion);
        this.orient(thigh, pole);
        this.orient(shin, pole);
      }
      const t = time + (a.red ? 1.4 : 0);
      const blink = Math.min(Math.abs((t % 4.73) - 2.2), Math.abs((t % 7.33) - 5.7));
      a.eyes.scale.y = (0.97 - effort * 0.18) * (0.05 + 0.95 * PA.smoothstep(0.014, 0.09, blink));
      const gait = Math.min(1, B.speed / 5) * Math.sin(B.phase * PI * 2),
        lift = PA.clamp(-vy * 0.06, -0.35, 0.55);
      PA.spring(a.swing, lift + gait * 0.22, 14, 0.5, Math.min(dt, 0.04));
      a.tail.rotation.set(-a.swing.x - 0.07 * Math.sin(2.7 * t), 0.13 * Math.sin(1.9 * t) + gait * 0.1, 0.08 * Math.sin(3 * t));
      a.rack.rotation.set(-a.swing.x * 0.6 + gait * 0.19, 0.27, (a.red ? 1 : -1) * (0.21 + 0.06 * Math.cos(2.3 * t)));
    }
  }
  PA.CLIMBERS = ['ember', 'rook', 'classic'];
  PA.Climbers = Climbers;
})(globalThis);
