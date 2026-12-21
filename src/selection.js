// The title portrait uses the same meshes and two-bone solvers as the climb, but a separate
// pose so that trying a different climber can never move the hands in a saved run.
(function (root) {
  'use strict';
  const PA = root.PA,
    D = PA.BODY,
    aim = PA.Body.aim;
  let T;
  const el = (id) => root.document.getElementById(id);
  const V = (...args) => new T.Vector3(...args);
  const ease = PA.smoothstep;
  const beat = (t, a, b, c, d) => ease(a, b, t) * (1 - ease(c, d, t));

  const STEP = 0.21;
  const noise = (x, k) => PA.noise1(x + 37.1 * k);
  // A timeline of what a climber does while waiting, drawn once per choice from a seed, so that a given moment always
  // looks the same: for each kind of act, when each one starts, how long it lasts, and a number to vary it by.
  function timeline(seed, kinds) {
    const rng = new PA.RNG(seed),
      out = {};
    for (const name of Object.keys(kinds)) {
      const k = kinds[name],
        list = [];
      let t = rng.range(k.first[0], k.first[1]);
      while (t < 1200) {
        const d = rng.range(k.dur[0], k.dur[1]);
        list.push({ t, d, v: rng.f() });
        t += d + rng.range(k.gap[0], k.gap[1]);
      }
      out[name] = list;
    }
    return out;
  }
  // the act of a list going on at t: its envelope (rising over `rise` seconds, falling over `fall`), its own number,
  // and how far into it t is
  function during(list, t, rise, fall) {
    let lo = 0,
      hi = list.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (list[m].t <= t) lo = m;
      else hi = m - 1;
    }
    const e = list[lo];
    if (!e || t < e.t || t > e.t + e.d) return { w: 0, v: 0, at: 0, e: null };
    return { w: beat(t, e.t, e.t + rise, e.t + e.d - fall, e.t + e.d), v: e.v, at: t - e.t, e };
  }
  const springs = (names) => Object.fromEntries(names.map((n) => [n, { x: 0, v: 0 }]));

  // What each climber's eyes go to between moves, as a turn of the head from the chest's front and a lift: the summit
  // off to the right and up, the line of the route, the ledge at their boots, back the other way, and (rarely) whoever
  // is choosing them.
  const SIGHTS = [
    [0.55, 0.13, 0.42], [0.3, -0.07, 0.22], [0.12, -0.34, 0.13], [-0.32, -0.02, 0.13], [-0.12, -0.03, 0.1],
  ];
  const ACTS = {
    ember: {
      look: { first: [0.4, 1.2], dur: [1.6, 4.2], gap: [0, 0.05] },
      blink: { first: [0.8, 2], dur: [0.17, 0.2], gap: [1.8, 5.5] },
      shift: { first: [5, 8], dur: [4, 7], gap: [6, 11] },
      check: { first: [6, 9], dur: [3.8, 4.6], gap: [9, 15] },
      stretch: { first: [16, 22], dur: [2.6, 3.2], gap: [18, 30] },
    },
    rook: {
      look: { first: [0.4, 1.2], dur: [1.8, 4.6], gap: [0, 0.05] },
      blink: { first: [0.8, 2], dur: [0.17, 0.2], gap: [2, 6] },
      shade: { first: [4, 6], dur: [4.6, 6], gap: [8, 13] },
      tug: { first: [2.5, 4], dur: [0.9, 1.2], gap: [5, 9] },
      stretch: { first: [14, 20], dur: [2.6, 3.2], gap: [18, 30] },
    },
  };

  class Portrait {
    constructor() {
      T = root.THREE;
      this.scene = new T.Scene();
      const U = { uGlow: { value: 1 } };
      this.hands = new PA.Hands(this.scene, U);
      this.body = new PA.Body(this.scene, U);
      this.models = new PA.Climbers(this.body, this.hands, U);
      // The sky (an environment map, set by the Selection once it has a renderer) does the fill. A sun high on the
      // camera's side models the form; a cooler, lower light behind cuts the figure off the haze.
      this.fill = new T.HemisphereLight(0xfff5e9, 0x9e9db7, 0);
      this.scene.add(this.fill);
      const light = (color, strength, x, y, z) => {
        const l = new T.DirectionalLight(color, strength);
        l.position.set(x, y, z);
        this.scene.add(l);
        return l;
      };
      this.key = light(0xffe6bf, 3.6, 4.2, 5, -2.6);
      this.rim = light(0xffd593, 3, -3, 3.2, 3.4);
      this.kick = light(0xc9eaff, 0.5, -4, 1.4, -3);
      // a 55 mm lens on a full frame: the figure keeps its true proportions and stands off the land behind
      this.camera = new T.PerspectiveCamera(24, 1, 0.5, 40);
      this.wind = { vel: V() };
      this.pole = V();
      this.offset = V();
      this.euler = new T.Euler();
      this.turn = new T.Quaternion();
      this.gaze = { yaw: 0, pitch: 0, blink: 0 };
    }
    // a fresh start for whoever is chosen: their own timeline, and every spring at rest
    reset(id) {
      this.plan = timeline(id === 'rook' ? 5113 : 2741, ACTS[id] || ACTS.ember);
      this.s = springs(['eyeY', 'eyeP', 'headY', 'headP', 'chestY', 'chestP', 'side', 'dip', 'gesture', 'tug', 'roll']);
      this.s.side.x = 1;
      this.planFor = id;
      this.last = -1;
    }
    pose(t, dt) {
      const B = this.body,
        H = this.hands,
        id = this.models.id;
      const red = id === 'ember',
        rook = id === 'rook';
      if (!this.plan || this.planFor !== id || t < this.last) this.reset(id);
      this.last = t;
      const P = this.plan,
        S = this.s,
        h = Math.min(Math.max(dt, 0), 1 / 20);
      // Breath: in quicker than out, with a rest at the bottom; the rate itself drifts.
      const rate = (red ? 0.26 : 0.22) * (1 + 0.12 * noise(t * 0.05, 1));
      const ph = (t * rate + 0.15 * noise(t * 0.11, 2)) % 1;
      const breath = ph < 0.38 ? ease(0, 0.38, ph) : 1 - ease(0.38, 0.92, ph);
      // The slow sway of a body keeping its balance, never quite still.
      const sway = (k, f) => noise(t * f, k) * 0.6 + noise(t * f * 2.3, k + 9) * 0.4;
      // Where the eyes go: they jump to each new sight, the head turns after them and the chest after the head.
      const look = during(P.look, t, 0.01, 0.01);
      const pick = look.e ? SIGHTS[this.sightOf(look.v)] : SIGHTS[0];
      const gest = rook ? during(P.shade, t, 0.9, 1.1) : during(P.check, t, 0.7, 0.9);
      const shade = rook ? gest.w : 0,
        check = red ? gest.w : 0;
      let wantY = pick[0] + 0.04 * sway(3, 0.3),
        wantP = pick[1] + 0.03 * sway(4, 0.27);
      // shading the eyes means looking far, to the summit; checking the glove means looking at it
      wantY = PA.lerp(wantY, 0.62, shade);
      wantP = PA.lerp(wantP, 0.2, shade);
      wantY = PA.lerp(wantY, red ? -0.1 : wantY, check);
      wantP = PA.lerp(wantP, -0.5, check);
      PA.spring(S.headY, wantY, 6.5, 1, h);
      PA.spring(S.headP, wantP, 6.5, 1, h);
      PA.spring(S.eyeY, PA.clamp(wantY - S.headY.x, -0.5, 0.5), 55, 1, h);
      PA.spring(S.eyeP, PA.clamp(wantP - S.headP.x, -0.35, 0.35), 55, 1, h);
      PA.spring(S.chestY, 0.32 * S.headY.x, 2.6, 1, h);
      PA.spring(S.chestP, 0.18 * S.headP.x, 2.4, 1, h);
      // Blinks: on their own, now and then twice, and with every big turn of the eyes.
      const bl = during(P.blink, t, 0.06, 0.11);
      const turnBlink = look.e && look.at < 0.16 ? beat(look.at, 0, 0.05, 0.06, 0.16) * (Math.abs(pick[0] - this.prevSight) > 0.3 ? 1 : 0) : 0;
      if (look.e && look.at > 0.2) this.prevSight = pick[0];
      if (this.prevSight === undefined) this.prevSight = pick[0];
      const blink = Math.max(bl.w, turnBlink, bl.e && bl.v > 0.8 ? beat(bl.at, 0.22, 0.27, 0.29, 0.4) : 0);
      // Weight: Ember stands on one leg and, now and then, gives it a rest. A small sink before the hips travel.
      const shift = red ? during(P.shift, t, 1.2, 1.3) : { w: 0, at: 0 };
      PA.spring(S.side, red ? 1 - 1.6 * shift.w : 1, 4.2, 0.82, h);
      const sink = red && shift.e ? beat(shift.at, 0, 0.35, 0.45, 1.2) + beat(shift.at, shift.e.d - 1.4, shift.e.d - 1.0, shift.e.d - 0.9, shift.e.d - 0.2) : 0;
      PA.spring(S.dip, sink, 9, 0.7, h);
      const side = S.side.x;
      // A stretch of the neck: the head rolled over to one side, then the other.
      const st = during(P.stretch, t, 0.5, 0.6);
      const roll = st.e ? Math.sin((st.at / st.e.d) * Math.PI * 2) * st.w : 0;
      PA.spring(S.roll, 0.22 * roll, 5, 0.9, h);
      const tugA = rook ? during(P.tug, t, 0.18, 0.5) : { w: 0 };
      const tug = tugA.w * (rook ? 1 : 0) + (red ? check * beat(gest.at, 1.6, 1.9, 2.1, 2.7) : 0);
      PA.spring(S.gesture, gest.w, 7, 0.95, h);
      const gesture = PA.clamp(S.gesture.x, 0, 1),
        arc = Math.sin(Math.PI * gesture);

      // The stance. Ember: weight on her right leg, the hip out over it and the shoulders tipped against it.
      // Rook: a boot up on the rock and his weight forward over it.
      const shiftX = red ? 0.01 + 0.085 * side : 0.03 + 0.012 * shade;
      const tilt = red ? 0.13 * side : -0.07 - 0.02 * shade;
      const y = (red ? 0.872 : 0.866) - 0.018 * S.dip.x + 0.003 * breath - (red ? 0.006 * (1 - Math.abs(side)) : 0.01 * (1 - shade)) + 0.003 * sway(5, 0.2);
      B.pelvis.position.set(shiftX + 0.004 * sway(6, 0.17), y, (rook ? -0.06 - 0.03 * (1 - shade) : -0.004) + 0.005 * sway(7, 0.13));
      B.pelvis.rotation.set(rook ? 0.06 * (1 - shade) : -0.04, (red ? 0.2 + 0.06 * side : 0.16 + 0.04 * shade) + 0.25 * S.chestY.x * 0.3, tilt, 'YXZ');
      B.P.copy(B.pelvis.position);
      const lean = rook ? -0.3 + 0.22 * shade : -0.045;
      B.chest.rotation.set(
        lean + 0.03 * breath + S.chestP.x - 0.1 * check + 0.01 * sway(8, 0.22),
        (red ? -0.2 : 0.02) + S.chestY.x + (red ? 0.12 : -0.06) * check,
        -tilt * 0.62 - 0.05 * tug + 0.01 * sway(9, 0.19),
        'YXZ',
      );
      B.chest.position.set(
        shiftX * 0.45 + 0.01 * sway(10, 0.15),
        y + 0.526 + 0.006 * breath - 0.012 * tug,
        B.P.z + (rook ? -0.13 + 0.07 * shade : -0.035) - 0.03 * check,
      );
      B.head.position.set(0, 0.196, -0.03).applyQuaternion(B.chest.quaternion).add(B.chest.position);
      // the head holds its line while the chest breathes and sways under it
      B.head.rotation.set(
        S.headP.x - S.chestP.x - (lean + 0.03 * breath) * 0.75 + 0.01 * sway(11, 0.4),
        S.headY.x - S.chestY.x * 0.6,
        -tilt * 0.15 + (red ? 0.05 * side : 0.03) + S.roll.x + 0.008 * sway(12, 0.35),
        'YXZ',
      );
      for (let i = 0; i < 2; i++) {
        const g = B.legs[i],
          s = g.s;
        g.hip
          .set(s * D.hipW, -D.hipDrop, 0)
          .applyQuaternion(B.pelvis.quaternion)
          .add(B.P);
        if (rook) g.pos.set(s < 0 ? -0.212 : 0.2, D.ankle + (s < 0 ? STEP : 0), s < 0 ? -0.262 : 0.118);
        else if (red) g.pos.set(s < 0 ? -0.168 : 0.14, D.ankle, s < 0 ? -0.13 : 0.07);
        else g.pos.set(s * 0.191, D.ankle, s * 0.078);
        B.ik(g.hip, g.pos, this.pole.set(s * (red ? 0.24 : 0.5), 0, -1), g.knee);
        aim(g.thigh, g.hip, g.knee);
        aim(g.shin, g.knee, g.pos);
        g.foot.position.copy(g.pos);
        g.foot.rotation.y = -s * (s < 0 ? 0.14 : red ? 0.41 : 0.55);

        const hd = H.hands[i],
          Sh = B.sh[i]
            .set(s * (D.shW - 0.006), -D.shDrop - 0.008 + 0.004 * breath - (red && s < 0 ? 0.008 * (1 - gesture) : 0), -0.012)
            .applyQuaternion(B.chest.quaternion)
            .add(B.chest.position);
        let curl = 0.3 + 0.06 * breath + 0.05 * sway(13 + i, 0.5);
        if (s > 0 && red) {
          // Plant the heel of the glove on the belt as the hip shifts underneath it.
          hd.pos.set(0.181, 0.137, -0.129).applyQuaternion(B.pelvis.quaternion).add(B.P);
          hd.pole.set(1, 0, 0.92);
          hd.quat.setFromEuler(this.euler.set(-1.16, 0.93, -0.82, 'YXZ'));
          curl = 0.05 + 0.04 * Math.max(0, sway(15, 0.6));
        } else if (!red && s > 0) {
          // A loaded pack strap. The elbow comes in after the fingers close.
          hd.pos
            .set(0.183, -0.196 - 0.029 * tug, -0.153 - 0.017 * tug)
            .applyQuaternion(B.chest.quaternion)
            .add(B.chest.position);
          hd.pole.set(0.62 - 0.32 * tug, -1.32, 0.52);
          hd.quat.setFromEuler(this.euler.set(0.43 - 0.08 * tug, 1.32, -1.92 + 0.14 * tug, 'YXZ')).premultiply(B.chest.quaternion);
          curl = 0.96 + 0.04 * tug;
        } else {
          if (rook) {
            // Rook rests a glove on the raised knee, and now and then stands to shade his eyes and sight the route.
            this.offset.copy(g.knee).add(this.pole.set(-0.11, 0.1, -0.03));
            hd.pos.set(-0.151, 0.049, -0.159).applyQuaternion(B.head.quaternion).add(B.head.position);
            hd.pos.lerp(this.offset, 1 - gesture);
            // the hand travels out round the shoulder, not punched forward past the chest
            hd.pos.x -= 0.13 * arc;
            hd.pos.z += 0.04 * arc;
          } else {
            // The free arm hangs by the thigh, elbow soft; to check the glove it comes up and the palm turns over.
            hd.pos.set(-0.232 + 0.01 * side - 0.03 * arc + 0.09 * gesture, -0.56 + 0.35 * gesture + 0.006 * breath, -0.035 - 0.2 * arc - 0.2 * gesture);
            hd.pos.applyQuaternion(B.chest.quaternion).add(B.chest.position);
          }
          hd.pole.set(-0.35 - 1.45 * gesture, -0.45 - 1 * gesture, 1.1 - 0.85 * gesture);
          hd.quat.setFromEuler(this.euler.set(rook ? -0.97 : -1.38, rook ? -0.15 : -0.05, rook ? 1.48 : 2.4, 'YXZ'));
          if (rook) {
            this.turn.setFromEuler(this.euler.set(0.05, -1.42, -0.28, 'YXZ')).premultiply(B.head.quaternion);
          } else this.turn.setFromEuler(this.euler.set(0.86 + 0.19 * tug, -0.35, 2.21 - 0.85 * tug, 'YXZ'));
          hd.quat.slerp(this.turn, gesture);
          if (red) curl = 0.52 + 0.05 * breath;
          curl = PA.lerp(curl, 0.025 + 0.93 * tug, gesture);
        }
        H.bones(hd, i, Sh);
        if (rook && s < 0) hd.aim(PA.HAND_POSES.relaxed, PA.HAND_POSES.flat, gesture);
        else hd.aim(PA.HAND_POSES.relaxed, PA.HAND_POSES.loose, curl);
        if (red && s < 0)
          for (let j = 0; j < 16; j++) {
            // flexing the fingers one after another, little finger first
            const lag = 0.06 * (3 - Math.floor(j / 4));
            const spread = gest.e ? beat(gest.at - lag, 1.25, 1.55, 1.7, 2.05) : 0;
            hd.tgt[j] = PA.lerp(hd.tgt[j], PA.HAND_POSES.open[j], spread * 0.72);
          }
        if (rook && s > 0) {
          for (let j = 0; j < 16; j += 4) {
            hd.tgt[j] += 0.12 * tug;
            hd.tgt[j + 1] += 0.28 + 0.14 * tug;
            hd.tgt[j + 2] += 0.24;
          }
          hd.tgt[16] = 0.04;
          hd.tgt[17] = 0.91;
          hd.tgt[18] = 0.77;
        }
        hd.pose.set(hd.tgt);
        hd.life = 1;
        hd.applyPose(0, t);
      }
      B.shoulderCaps(B.sh[0], B.sh[1]);
      if (B.classic) {
        B.drape();
        B.scarf(dt, null, this.wind, this.pole.set(0, 0, -1), this.offset.set(1, 0, 0), t);
        B.init = true;
      }
      this.gaze.yaw = S.eyeY.x;
      this.gaze.pitch = S.eyeP.x;
      this.gaze.blink = blink;
      this.models.update(dt, t, 0.12 * breath, tug * 0.4, PA.clamp(Math.abs(S.eyeY.x) * 2, 0, 1) * 0.5, check, this.gaze);
    }
    // which of the sights an act's number picks, by their weights
    sightOf(v) {
      let r = v;
      for (let i = 0; i < SIGHTS.length; i++) {
        r -= SIGHTS[i][2];
        if (r <= 0) return i;
      }
      return 0;
    }
  }
  // The ledge under the boots: slabs of bedded rock, sculpted as a distance field (rounded, chipped, split along their
  // beds) and meshed, coloured by weathering (paler where the sky has bleached it, lichen on the tops, dark in the
  // cracks), with tufts of dry grass in clumps along the lips. The top under the feet stays flat where they stand.
  // (the same lattice noise as ever, to the bit, without a closure a corner: the four columns' hashes are shared)
  const vnoise = (x, y, z) => {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      zi = Math.floor(z);
    const fx = x - xi,
      fy = y - yi,
      fz = z - zi;
    const u = fx * fx * (3 - 2 * fx),
      v = fy * fy * (3 - 2 * fy),
      w = fz * fz * (3 - 2 * fz);
    const H = PA.hashInt,
      a = H(xi, yi),
      b = H(xi + 1, yi),
      c = H(xi, yi + 1),
      d = H(xi + 1, yi + 1),
      z1 = zi + 1;
    const h = (q, k) => (H(q, k) & 0xffff) / 65535;
    const l = (p, q, t) => p + (q - p) * t;
    return l(l(l(h(a, zi), h(b, zi), u), l(h(c, zi), h(d, zi), u), v), l(l(h(a, z1), h(b, z1), u), l(h(c, z1), h(d, z1), u), v), w) * 2 - 1;
  };
  const fbm = (x, y, z) => 0.55 * vnoise(x, y, z) + 0.28 * vnoise(x * 2.1 + 5, y * 2.1, z * 2.1) + 0.17 * vnoise(x * 4.3, y * 4.3 + 9, z * 4.3);
  const rockMaterials = new Map();
  function rockMaterial() {
    if (rockMaterials.has(T)) return rockMaterials.get(T);
    const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0, envMapIntensity: 0.6 });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = 'varying vec3 vRockP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRockP = (modelMatrix * vec4(position, 1.)).xyz;');
      sh.fragmentShader =
        'varying vec3 vRockP;\n' +
        `float rH(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
         float rN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
           return mix(mix(mix(rH(i), rH(i + vec3(1,0,0)), f.x), mix(rH(i + vec3(0,1,0)), rH(i + vec3(1,1,0)), f.x), f.y),
                      mix(mix(rH(i + vec3(0,0,1)), rH(i + vec3(1,0,1)), f.x), mix(rH(i + vec3(0,1,1)), rH(i + vec3(1,1,1)), f.x), f.y), f.z); }
         vec3 rBump(vec3 surf, vec3 n, vec2 dH, float face){ vec3 sx = dFdx(surf), sy = dFdy(surf), r1 = cross(sy, n), r2 = cross(n, sx);
           float det = dot(sx, r1) * face; return normalize(abs(det) * n - sign(det) * (dH.x * r1 + dH.y * r2)); }\n` +
        sh.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
             float rg = rN(vRockP * 23.) * .6 + rN(vRockP * 61.) * .4;
             diffuseColor.rgb *= .82 + .36 * rg;`,
          )
          .replace(
            '#include <normal_fragment_maps>',
            `#include <normal_fragment_maps>
             float fwR = length(fwidth(vRockP));
             float hR = .006 * rN(vRockP * 9.) + .0025 * rN(vRockP * 31.) * (1. - smoothstep(.1, .4, fwR * 31.)) + .001 * rN(vRockP * 97.) * (1. - smoothstep(.1, .4, fwR * 97.));
             normal = rBump(-vViewPosition, normal, vec2(dFdx(hR), dFdy(hR)), faceDirection);`,
          );
    };
    m.customProgramCacheKey = () => 'pa-portrait-rock';
    rockMaterials.set(T, m);
    return m;
  }
  // The ledge and the step are the same every time: once made they are kept on this machine (snap.js), under a name
  // drawn from the code that makes them, and the next visit takes them as they were kept (game.js boot asks for them
  // with the island). KEPT: what was read back; MADE: what this visit made, to be kept.
  let KEPT = null;
  const MADE = {};
  const keptName = () => 'ledge:' + PA.hashStr([outcrop, vnoise, fbm, PA.ClimberHead.polygonize, PA.hashInt, PA.RNG, PA.clamp].map(String).join('|') + STEP);
  function keep() {
    return PA.Snap.load(keptName()).then((v) => { if (v && v.ledge && v.step) KEPT = v; }, () => {});
  }
  function kept() {
    if (!KEPT && MADE.ledge && MADE.step && PA.Snap && PA.Snap.ok) PA.Snap.saveVista(keptName(), { ledge: MADE.ledge, step: MADE.step });
  }
  function outcrop(scene, step = false) {
    T = root.THREE;
    const rng = new PA.RNG(241),
      rnd = (a, b) => rng.range(a, b);
    // [x, z, top, half-width, half-depth, colour, grass]
    const slabs = step
      ? [[-0.217, -0.31, STEP, 0.227, 0.295, 0x877766, false]]
      : [
          [0, 0, 0, 0.86, 0.61, 0x817566, false], [0.96, -0.16, -0.07, 0.56, 0.48, 0x5e5a53, true], [0.77, 0.39, -0.025, 0.59, 0.34, 0x817263, true],
          [-0.55, 0.17, -0.17, 0.47, 0.56, 0x726356, true], [-0.92, -0.07, -0.39, 0.58, 0.66, 0x58504a, true], [2, 0, -0.14, 1.38, 0.76, 0x686257, true],
        ];
    const stones = [];
    if (!step)
      for (let i = 0; i < 26; i++) {
        const x = rnd(-0.64, 0.64),
          z = rnd(-0.3, 0.31),
          r = rnd(0.012, 0.05);
        if (Math.abs(x) > 0.34 || Math.abs(z) > 0.24) stones.push([x, r * 0.35, z, r * rnd(0.9, 1.4), r * 0.55, r]);
      }
    // (each pebble with its shortest and longest radius, for the bound below, in one array)
    const S = Float64Array.from(stones.flatMap((st) => [...st, Math.min(st[3], st[4], st[5]), Math.max(st[3], st[4], st[5])]));
    const depth = step ? 0.3 : 1.7;
    // (a slab or pebble whose least possible distance here, its noise at its bounds, fbm being within [-1, 1], is no
    // nearer than one already found cannot be the nearest, and is not worked out: the field is the same to the bit,
    // and the ledge is made in a fraction of the time)
    const slab = (x, y, z, cx, cz, top, w, dd) => {
      const ax = (x - cx) / w,
        az = (z - cz) / dd;
      // an outline broken by the rock's own grain, wider toward the bottom, and the beds it splits along
      const r = Math.hypot(ax, az),
        m = Math.min(w, dd);
      const ragged = 0.07 * fbm(x * 3 + cx, y * 2, z * 3) + 0.02 * fbm(x * 11, y * 11, z * 11);
      const beds = 0.02 * Math.max(0, Math.sin((y - top) * 30 + 3 * fbm(x * 2, y, z * 2))) ** 3;
      // joints: the rock split straight down along a couple of directions
      const joint = 0.03 * Math.max(0, 1 - Math.abs(Math.sin((x * 0.8 + z * 0.6) * 9 + 2 * fbm(x, 0, z))) * 14);
      const side = (r - 1) * m - ragged + beds + joint - 0.04 * PA.clamp((top - y) / 0.6, 0, 1);
      const flat = r < 0.6 ? 0 : (r - 0.6) / 0.4;
      const lid = y - top - 0.008 * flat * fbm(x * 6, 0, z * 6) + 0.012 * Math.max(0, r - 0.92) * 10;
      const below = top - depth - y;
      const k = 0.014;
      let s = Math.max(side, lid, below);
      const h = Math.max(k - Math.abs(side - lid), 0) / k;
      s += h * h * k * 0.25;
      return s;
    };
    const slabLeast = (x, y, z, cx, cz, top, w, dd) => {
      const r = Math.hypot((x - cx) / w, (z - cz) / dd),
        flat = r < 0.6 ? 0 : (r - 0.6) / 0.4;
      return Math.max((r - 1) * Math.min(w, dd) - 0.09 - 0.04 * PA.clamp((top - y) / 0.6, 0, 1), y - top - 0.008 * flat + 0.012 * Math.max(0, r - 0.92) * 10, top - depth - y) - 1e-9;
    };
    const least = new Float64Array(slabs.length);
    const sdf = (x, y, z) => {
      let first = 0;
      for (let i = 0; i < slabs.length; i++) {
        const [cx, cz, top, w, dd] = slabs[i];
        least[i] = slabLeast(x, y, z, cx, cz, top, w, dd);
        if (least[i] < least[first]) first = i;
      }
      let d = Infinity;
      for (let n = -1; n < slabs.length; n++) {
        const i = n < 0 ? first : n;
        if (n === first || least[i] >= d) continue;
        const [cx, cz, top, w, dd] = slabs[i];
        d = Math.min(d, slab(x, y, z, cx, cz, top, w, dd));
      }
      for (let j = 0; j < S.length; j += 8) {
        const cx = S[j],
          cy = S[j + 1],
          cz = S[j + 2],
          rx = S[j + 3],
          ry = S[j + 4],
          rz = S[j + 5],
          lo = S[j + 6],
          hi = S[j + 7];
        // (k0 is at least the distance over the longest radius; for k0 past 1, the field at least (k0 - 1) times the
        // shortest)
        const far = (Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy) + (z - cz) * (z - cz)) * (1 - 1e-9)) / hi;
        if (far > 1 && (far - 1) * lo - 0.004 - 1e-9 >= d) continue;
        const qx = (x - cx) / rx,
          qy = (y - cy) / ry,
          qz = (z - cz) / rz,
          k0 = Math.hypot(qx, qy, qz),
          k1 = Math.hypot(qx / rx, qy / ry, qz / rz),
          e = (k0 * (k0 - 1)) / k1;
        if (e - 0.004 - 1e-9 >= d) continue;
        d = Math.min(d, e + 0.004 * fbm(x * 60, y * 60, z * 60));
      }
      return d;
    };
    const lo = step ? [-0.48, STEP - 0.34, -0.64] : [-1.62, -2.15, -0.75],
      hi = step ? [0.04, STEP + 0.05, 0.02] : [3.45, 0.08, 0.8];
    // (made here the first time; after, as this machine kept it, Selection.keep: the same arrays)
    const c = new T.Color(),
      kept = KEPT && KEPT[step ? 'step' : 'ledge'];
    const made = () => {
      const { P: mm, I } = PA.ClimberHead.polygonize((x, y, z) => sdf(x / 1000, y / 1000, z / 1000) * 1000, lo.map((v) => v * 1000), hi.map((v) => v * 1000), step ? 12 : 26);
      const pos = new Float32Array(mm.length),
        col = new Float32Array(mm.length);
      for (let i = 0; i < mm.length; i += 3) {
        const x = (pos[i] = mm[i] / 1000),
          y = (pos[i + 1] = mm[i + 1] / 1000),
          z = (pos[i + 2] = mm[i + 2] / 1000);
        // the nearest slab's stone, bleached on top, darker down its sides and in its beds, lichen on the tops
        let best = slabs[0],
          bd = Infinity;
        for (const sl of slabs) {
          const dd = Math.hypot((x - sl[0]) / sl[3], (z - sl[1]) / sl[4]) + Math.max(0, y - sl[2]) * 3;
          if (dd < bd) {
            bd = dd;
            best = sl;
          }
        }
        c.set(best[5]);
        const below = PA.clamp((best[2] - y) / 0.9, 0, 1),
          bed = 0.5 + 0.5 * Math.sin((y - best[2]) * 34 + 3 * fbm(x * 2, y, z * 2));
        c.multiplyScalar((1.06 - 0.45 * below) * (0.9 + 0.12 * bed) * (0.92 + 0.16 * fbm(x * 5, y * 5, z * 5)));
        const lichen = Math.max(0, fbm(x * 7 + 3, y * 7, z * 7) - 0.25) * 2.2 * PA.clamp(1 - Math.abs(y - best[2]) / 0.06, 0, 1);
        c.lerp(new T.Color(0x9a9a7a), 0.45 * Math.min(1, lichen));
        col[i] = c.r;
        col[i + 1] = c.g;
        col[i + 2] = c.b;
      }
      return { pos, col, I };
    };
    const { pos, col, I } = kept || made();
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.setIndex(ArrayBuffer.isView(I) ? new T.BufferAttribute(I, 1) : I);
    g.computeVertexNormals();
    if (!kept) MADE[step ? 'step' : 'ledge'] = { pos, col, I: g.index.array };
    const ledge = new T.Mesh(g, rockMaterial());
    ledge.receiveShadow = true;
    ledge.castShadow = !step;
    scene.add(ledge);
    if (!step) {
      // dry grass in clumps along the lips: thin blades bent over by their own weight and the wind, straw to sage
      const gp = [],
        gc = [],
        gi = [];
      const blade = (x, y, z, hgt, lean, turn, tone) => {
        const base = gp.length / 3,
          seg = 5,
          w = 0.0035 * (0.7 + 0.6 * tone);
        const dirx = Math.cos(turn),
          dirz = Math.sin(turn);
        for (let j = 0; j <= seg; j++) {
          const t = j / seg,
            bend = lean * t * t,
            px = x + dirx * bend * hgt,
            pz = z + dirz * bend * hgt,
            py = y + hgt * t * (1 - 0.35 * lean * t),
            ww = w * (1 - 0.92 * t);
          gp.push(px - dirz * ww, py, pz + dirx * ww, px + dirz * ww, py, pz - dirx * ww);
          c.setRGB(0.31 + 0.25 * tone + 0.25 * t, 0.27 + 0.2 * tone + 0.2 * t, 0.13 + 0.07 * tone + 0.12 * t, T.SRGBColorSpace).multiplyScalar(0.55 + 0.45 * t);
          gc.push(c.r, c.g, c.b, c.r, c.g, c.b);
          if (j) gi.push(base + 2 * j - 2, base + 2 * j - 1, base + 2 * j, base + 2 * j - 1, base + 2 * j + 1, base + 2 * j);
        }
      };
      for (const [cx, cz, top, w, dd, , grass] of slabs) {
        if (!grass) continue;
        for (let k = 0; k < 14; k++) {
          const a = rnd(0, Math.PI * 2),
            rr = rnd(0.72, 0.95),
            x = cx + w * rr * Math.cos(a),
            z = cz + dd * rr * Math.sin(a);
          if (z > 0.3 || (Math.abs(x) < 0.55 && Math.abs(z) < 0.45)) continue;
          const n = Math.round(rnd(30, 60)),
            hgt = rnd(0.12, 0.3);
          for (let m = 0; m < n; m++)
            blade(x + rnd(-0.04, 0.04), top - 0.01, z + rnd(-0.03, 0.03), hgt * rnd(0.55, 1.1), rnd(0.15, 0.85), rnd(-1.1, 0.4), rng.f());
        }
      }
      const gg = new T.BufferGeometry();
      gg.setAttribute('position', new T.Float32BufferAttribute(gp, 3));
      gg.setAttribute('color', new T.Float32BufferAttribute(gc, 3));
      gg.setIndex(gi);
      gg.computeVertexNormals();
      const tufts = new T.Mesh(gg, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.75, envMapIntensity: 0.7 }));
      tufts.receiveShadow = true;
      ledge.add(tufts);
    }
    return ledge;
  }

  // Frame the summit about two thirds across the image and a third of the way down.
  // Step back from spawn for a clear view of the first pitches. A descent looks downhill.
  function opening(terrain, spawn, aspect) {
    const S = terrain.summit,
      dx = S.x - spawn.x,
      dz = S.z - spawn.z;
    const distance = Math.hypot(dx, dz) || 1,
      rise = S.y - spawn.y,
      retreat = Math.min(24, distance * 0.067);
    const fov = 52,
      half = Math.tan((fov * Math.PI) / 360),
      elevation = Math.atan2(rise - 7, distance + retreat);
    const pitch = PA.clamp(elevation - 0.32 * half, -0.39, 0.86);
    const yaw = Math.atan2(-dx, -dz) + Math.atan((0.37 * half * aspect) / Math.max(0.7, Math.cos(elevation)));
    return { x: spawn.x - (dx / distance) * retreat, y: spawn.y + (rise < 0 ? 12 : 7), z: spawn.z - (dz / distance) * retreat, yaw, pitch, fov };
  }

  // The expensive landscape is a still from the game's render pass. Keep one image per
  // world, replacing it only after the close ground, distant ridges and light are ready.
  class Selection {
    constructor(R) {
      this.R = R;
      const P = (this.portrait = new Portrait());
      this.actor = new T.Group();
      this.actor.add(P.body.root, P.hands.root);
      P.scene.add(this.actor);
      outcrop(P.scene);
      this.step = outcrop(this.actor, true);
      kept();
      // the sky fills less than the sun lights: a ratio a photographer would choose outdoors
      P.models.material.envMapIntensity = 0.75;
      const sun = P.key;
      sun.castShadow = true;
      Object.assign(sun.shadow.camera, { left: -1.55, right: 1.55, bottom: -1.5, top: 2.4, near: 1, far: 13 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.normalBias = 0.0015;
      sun.shadow.bias = -0.0002;
      this.sky(R.r);
      const canvas = (this.still = root.document.createElement('canvas'));
      this.tex = new T.CanvasTexture(canvas);
      this.tex.minFilter = T.LinearFilter;
      this.tex.generateMipmaps = false;
      // the climber is drawn in linear light, past white, and given its curve here with the land behind
      this.rt = new T.WebGLRenderTarget(1, 1, { samples: 4, type: T.HalfFloatType });
      this.land = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
      this.mix = new T.ShaderMaterial({
        uniforms: { land: { value: this.land.texture }, rock: { value: this.rt.texture }, pixel: { value: new T.Vector2() }, exposure: { value: 1 } },
        vertexShader: 'varying vec2 uv0; void main(){uv0=uv; gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `varying vec2 uv0; uniform sampler2D land, rock; uniform vec2 pixel; uniform float exposure;
          // the ACES filmic curve as three.js fits it (input and output matrices about the RRT and ODT)
          vec3 rrt(vec3 v){ vec3 a = v * (v + .0245786) - .000090537; vec3 b = v * (.983729 * v + .4329510) + .238081; return a / b; }
          vec3 aces(vec3 c){
            const mat3 I = mat3(vec3(.59719, .07600, .02840), vec3(.35458, .90834, .13383), vec3(.04823, .01566, .83777));
            const mat3 O = mat3(vec3(1.60475, -.10208, -.00327), vec3(-.53108, 1.10813, -.07276), vec3(-.07367, -.00605, 1.07602));
            return clamp(O * rrt(I * c), 0., 1.);
          }
          vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(vec3(.0031308), c)); }
          void main(){
            vec4 f = texture2D(rock, uv0);
            vec3 sky = texture2D(land, uv0).rgb;
            vec3 c = srgb(aces(max(f.rgb / max(f.a, .001), vec3(0.)) * exposure));
            // the grade the land was given: shadows a breath cooler, lights a breath warm
            float y = dot(c, vec3(.2126, .7152, .0722));
            c *= mix(vec3(1.), vec3(.96, .98, 1.04), (1. - smoothstep(.05, .4, y)) * .5);
            c *= mix(vec3(1.), vec3(1.02, 1., .97), smoothstep(.55, .95, y) * .5);
            c = mix(sky, c, clamp(f.a, 0., 1.));
            float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
            gl_FragColor = vec4(c + (grain - .5) * .018, 1.);
          }`,
      });
      this.turn = 0;
      this.target = 0;
      this.time = 0;
      const drag = el('turn');
      drag.onpointerdown = (e) => {
        drag.setPointerCapture(e.pointerId);
        this.from = e.clientX;
      };
      drag.onpointermove = (e) => {
        if (drag.hasPointerCapture(e.pointerId)) {
          this.target -= (e.clientX - this.from) * 0.012;
          this.from = e.clientX;
        }
      };
    }
    // the sky the climber is lit by and reflects: the world's own colours where it has them
    sky(r, o) {
      // (a renderer that cannot compile, as in the tests, has no sky to give)
      if (!r || typeof r.compile !== 'function' || !PA.ClimberPaint.sky) return;
      if (this.env) this.env.dispose();
      this.env = PA.ClimberPaint.sky(T, r, { sunDir: this.portrait.key.position, ...o });
      this.portrait.scene.environment = this.env.texture;
    }
    choose(id) {
      this.portrait.models.select(id);
      this.portrait.reset(id);
      this.step.visible = id === 'rook';
      this.target = 0;
      this.turn = -0.18;
      this.time = 0;
      el('player-name').textContent = id[0].toUpperCase() + id.slice(1);
    }
    world(run, region, remember) {
      const R = this.R,
        key = 'vista:' + run.world;
      const state = (this.view = { key, region, remember, run, age: 0, next: 0, ready: false });
      if (R.sun && R.hemi) {
        const P = this.portrait,
          night = R.U.uGhost.value || R.dark;
        P.fill.color.copy(R.hemi.color).lerp(new T.Color(0xfff5e9), night ? 0.14 : 0.44);
        P.fill.groundColor.copy(R.hemi.groundColor).lerp(new T.Color(0x9e9db7), 0.56);
        P.key.color.copy(R.sun.color).lerp(new T.Color(0xffe8bd), 0.42);
        P.key.intensity = night ? 1.6 : 3.6;
        P.rim.color.set(night ? 0x82cfe6 : 0xffd593);
        P.rim.intensity = night ? 1.6 : 3;
        // the world's hues at the brightness a lit portrait needs (its own lights are set for a whole landscape)
        const hue = (c, lum, base) => {
          const k = lum / Math.max(1e-3, 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b);
          return new T.Color().copy(c).multiplyScalar(k).lerp(new T.Color(base), 0.5);
        };
        this.sky(R.r, {
          zenith: hue(R.hemi.color, night ? 0.1 : 0.26, 0x6f8fb0),
          horizon: hue(P.fill.color, night ? 0.16 : 0.6, 0xd9cbb4),
          ground: hue(R.hemi.groundColor, night ? 0.03 : 0.054, 0x4a4036),
          sun: P.key.color,
        });
      }
      // Loading an old preview must never replace the new one after a quick change of world.
      if (!remember || !PA.Snap.ok || !root.createImageBitmap) return;
      PA.Snap.load(key)
        .then(async (data) => {
          if (
            !data ||
            data.seed !== run.seed ||
            data.style !== R.style ||
            data.gen !== PA.Worlds.get(run.world).gen ||
            Math.abs(data.aspect / R.camera.aspect - 1) > 0.08 ||
            data.layout !== 1 ||
            this.view !== state
          )
            return;
          const bmp = await root.createImageBitmap(data.image);
          if (this.view === state && !state.ready && Math.abs(data.aspect / R.camera.aspect - 1) <= 0.08) {
            this.copy(bmp);
            state.cached = true;
            state.aspect = data.aspect;
          }
          bmp.close();
        })
        .catch(() => {});
    }
    copy(src) {
      const dst = this.still,
        scale = Math.min(1, 2048 / src.width, 1440 / src.height);
      dst.width = Math.round(src.width * scale);
      dst.height = Math.round(src.height * scale);
      dst.getContext('2d', { alpha: false }).drawImage(src, 0, 0, dst.width, dst.height);
      this.tex.needsUpdate = true;
      this.mix.uniforms.land.value = this.tex;
    }
    draw(s, calm) {
      const R = this.R,
        Vw = this.view,
        P = this.portrait,
        r = R.r,
        cam = P.camera,
        ar = R.camera.aspect;
      const w = R.W,
        h = R.H,
        dt = s.dt;
      if (w !== this.rt.width || h !== this.rt.height) {
        this.rt.setSize(w, h);
        this.land.setSize(w, h);
        this.mix.uniforms.pixel.value.set(1 / w, 1 / h);
        Vw.ready = false;
        Vw.next = 0;
        if (Math.abs(Vw.aspect / ar - 1) > 0.08) Vw.cached = false;
      }
      let drew = false;
      Vw.age += dt;
      // (not in the first frame, which shows the climber alone, and not while the rock's programs are still being built
      // alongside the page: render.js warm)
      if (!Vw.ready && Vw.age >= Vw.next && R.shown !== 0 && !R.compiling) {
        const reg = Vw.region,
          sp = reg.spawn;
        const ready = reg.settled && !R.farJob && !reg.pending(sp.x, sp.z, 38) && (!R.busy || Vw.age > 7);
        if (ready || !Vw.cached) {
          // Keep the landscape on the GPU while the tiles stream in. Only the
          // final still needs to be read back for storage between visits.
          const store = ready && Vw.remember && PA.Snap.ok;
          R.frame({ ...s, fade: 0, output: store ? null : this.land });
          drew = true;
          this.mix.uniforms.land.value = this.land.texture;
          if (ready) {
            Vw.ready = true;
            if (store) {
              this.copy(r.domElement);
              const meta = { aspect: ar, seed: Vw.run.seed, gen: PA.Worlds.get(Vw.run.world).gen, style: R.style, layout: 1 };
              this.still.toBlob(
                (image) => {
                  if (image && this.view === Vw) PA.Snap.saveVista(Vw.key, { ...meta, image });
                },
                'image/jpeg',
                0.93,
              );
            }
          }
        }
        Vw.next = Vw.age + 0.2;
      }
      if (!drew && R.busy) R.pump(6);
      this.time += dt * (calm ? 0.25 : 1);
      this.turn += (this.target - this.turn) * (1 - Math.exp(-11 * dt));
      // Bone targets are in rig space. Solve before rotating the whole figure.
      this.actor.rotation.y = 0;
      P.pose(this.time, dt);
      this.actor.rotation.y = this.turn + 0.42;
      // the same frame the climber always had (the figure a quarter across, the boots a quarter up), now through a
      // lens: stood back far enough that the climber's plane spans it, a little above the belt and looking level
      const span = Math.max(2.96, 1.98 / ar),
        x = -0.25 * span * ar,
        y = span * 0.245,
        back = (0.5 * span) / Math.tan((cam.fov * Math.PI) / 360);
      cam.aspect = ar;
      cam.position.set(x, y + 0.35, -back);
      cam.lookAt(x, y, 0);
      cam.near = back - 3;
      cam.far = back + 6;
      cam.updateProjectionMatrix();
      r.setRenderTarget(this.rt);
      r.clear();
      r.render(P.scene, cam);
      R.pass(this.mix, null);
    }
    dispose() {
      this.view = null;
      this.R.quad.material = this.R.mFinal;
      const drag = el('turn');
      drag.onpointerdown = drag.onpointermove = null;
      const materials = new Set([this.portrait.models.material]),
        geometries = new Set();
      this.portrait.scene.traverse((o) => {
        if (o.isMesh) {
          geometries.add(o.geometry);
          materials.add(o.material);
        }
      });
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      this.portrait.key.shadow.dispose();
      if (this.env) this.env.dispose();
      this.rt.dispose();
      this.land.dispose();
      this.tex.dispose();
      this.mix.dispose();
    }
  }
  PA.Portrait = Portrait;
  PA.opening = opening;
  PA.Selection = Selection;
  // (for the tests: the ledge alone, made into a scene that only needs add)
  Selection.outcrop = outcrop;
  Selection.keep = keep;
})(globalThis);
