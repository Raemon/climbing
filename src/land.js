// land.js — the far landmarks of the Haar: what each fork's options look like from a long way off, and whether they can
// be told apart there. A landmark is an anchor (from the planner) made into boxes; the renderer draws them through the
// mist from anywhere, and the tiles hand them over as they are built. Pure.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;
  const TILE = 16, RW = 24, RH = 48, DL = 0.08;
  const D2R = Math.PI / 180;
  const TONES = { iron: [0.2, 0.19, 0.19], brick: [0.33, 0.2, 0.16], plate: [0.36, 0.25, 0.19], soot: [0.13, 0.12, 0.12], slate: [0.16, 0.17, 0.18] };

  // the shape of each class, in its own frame: u across the view, v along it (toward the fork, negative), y up.
  // [u0, y0, v0, u1, y1, v1, m]
  const SHAPES = {
    'tall-thin': (r, h) => {
      const H = h, s = 1.4;
      // a signal tower: a plinth, the shaft, a gallery, the lamp cage and a spike
      return [[-2.6, 0, -2.6, 2.6, 2.2, 2.6, 'brick'], [-s, 2.2, -s, s, H * 0.72, s, 'brick'], [-2.2, H * 0.72, -2.2, 2.2, H * 0.72 + 0.9, 2.2, 'iron'],
        [-1.1, H * 0.72 + 0.9, -1.1, 1.1, H * 0.88, 1.1, 'soot'], [-0.5, H * 0.88, -0.5, 0.5, H, 0.5, 'iron']];
    },
    'wide-low': (r, h) => {
      const L = lerp(13, 16, r.next()), D = 4.5, t = 1.2, out = [[-L - 1, h - t, -D, L + 1, h, D, 'plate']];
      // an open goods shed: a flat roof on legs, one bay walled in, and a long low wall along its back
      for (let k = 0, n = 5; k <= n; k++) { const u = -L + (2 * L * k) / n; out.push([u - 0.4, 0, -D + 0.5, u + 0.4, h - t, -D + 1.3, 'iron']); }
      out.push([-L, 0, -D + 0.5, -L + (2 * L) / 5, h - t, D - 0.5, 'brick'], [-L, 0, D - 1.2, L, 1.6, D - 0.4, 'brick']);
      return out;
    },
    'arm-horizontal': (r, h) => {
      const J = lerp(15, 19, r.next()), C = 6, y = h, out = [[-2, 0, -2, 2, 1.4, 2, 'iron'], [-0.9, 1.4, -0.9, 0.9, y, 0.9, 'iron']];
      out.push([-2, y - 3.2, -1.6, 1.6, y, 1.6, 'plate']);
      // the jib out to one side, the counter-jib and its weight to the other, a stay up to a peak, and the hook hanging
      out.push([1.6, y - 1.2, -0.6, J, y, 0.6, 'iron'], [-C, y - 1.2, -0.6, -2, y, 0.6, 'iron'], [-C, y - 4, -1.2, -C + 2.4, y - 1.2, 1.2, 'soot']);
      out.push([-0.6, y, -0.6, 0.6, y + 4, 0.6, 'iron'], [J - 2.4, y - 7, -0.3, J - 1.8, y - 1.2, 0.3, 'iron'], [J - 3, y - 8.2, -0.8, J - 1.2, y - 7, 0.8, 'soot']);
      return out;
    },
    tip: (r, h) => {
      const W = lerp(5, 6.5, r.next()), D = 3, y = h * 0.7, out = [];
      // the Scree's tip gantry: four legs close together and a cross-tie, a deck, the hopper on it (far wider than the legs
      // stand, the top third of it) and the chute under it
      for (const u of [-1, 1]) for (const v of [-1, 1]) out.push([u * 2 - 0.3, 0, v * D - 0.3, u * 2 + 0.3, y, v * D + 0.3, 'iron']);
      out.push([-2, y * 0.6 - 0.5, -D - 0.3, 2, y * 0.6, -D + 0.3, 'iron']);
      out.push([-W - 0.5, y, -D - 0.5, W + 0.5, y + 0.8, D + 0.5, 'plate'], [-W - 1.5, y + 0.8, -D - 0.5, W + 1.5, h, D + 0.5, 'soot'], [-1.2, y - 4, -1.2, 1.2, y, 1.2, 'soot']);
      return out;
    },
  };
  // the same classes as the Sail town had them: the chapel's bell tower, the chapel, a treadwheel crane
  const SHAPES_S = {
    'tall-thin': (r, h) => {
      const H = h, s = 1.7, b = H * 0.68, e = H * 0.8;
      // a bell tower: a plinth, the limewashed shaft, the belfry open on its four sides about the Bell, a slated spire
      const out = [[-2.6, 0, -2.6, 2.6, 2.2, 2.6, 'soot'], [-s, 2.2, -s, s, b, s, 'brick'], [-s - 0.3, b, -s - 0.3, s + 0.3, b + 0.5, s + 0.3, 'soot']];
      for (const u of [-1, 1]) for (const v of [-1, 1]) out.push([u * s - 0.35, b + 0.5, v * s - 0.35, u * s + 0.35, e, v * s + 0.35, 'soot']);
      out.push([-s - 0.3, e, -s - 0.3, s + 0.3, e + 0.5, s + 0.3, 'soot']);
      for (let k = 0, w = s + 0.1; w > 0.3; k++, w -= 0.45) out.push([-w, e + 0.5 + ((H - e - 0.5) * k) / 5, -w, w, e + 0.5 + ((H - e - 0.5) * (k + 1)) / 5, w, 'slate']);
      out.push([-0.2, H, -0.2, 0.2, H + 2.5, 0.2, 'iron'], [-0.8, H + 1.5, -0.15, 0.8, H + 1.8, 0.15, 'iron']);
      return out;
    },
    chapel: (r, h) => {
      const L = lerp(13, 16, r.next()), D = 4.5, w = h - 2.2, out = [];
      // the chapel: rubble walls under a slated roof in courses (its bell hangs in the bell tower)
      out.push([-L, 0, -D, L, w, -D + 0.8, 'soot'], [-L, 0, D - 0.8, L, w, D, 'soot'], [-L, 0, -D, -L + 0.8, w, D, 'soot'], [L - 0.8, 0, -D, L, w, D, 'soot']);
      for (let k = 0; k < 4; k++) out.push([-L - 0.4, w + k * 0.55, -D - 0.4 + k * 1.2, L + 0.4, w + (k + 1) * 0.55, D + 0.4 - k * 1.2, 'slate']);
      return out;
    },
    'arm-horizontal': (r, h) => {
      const J = lerp(15, 19, r.next()), y = h, out = [[-2, 0, -2, 2, 1.4, 2, 'soot'], [-0.7, 1.4, -0.7, 0.7, y, 0.7, 'iron']];
      // a treadwheel crane of timber: its post on a stone foot, the boarded wheelhouse at its head, the jib out, the fall
      out.push([-2.6, y - 4.4, -2.2, 1.4, y - 1, 2.2, 'iron'], [-3, y - 1, -2.6, 1.8, y - 0.4, 2.6, 'slate']);
      out.push([1.4, y - 1, -0.4, J, y, 0.4, 'iron'], [-0.4, y, -0.4, 0.4, y + 3, 0.4, 'iron'], [J - 1.8, y - 7, -0.15, J - 1.5, y - 1, 0.15, 'iron'], [J - 2.3, y - 8, -0.6, J - 1, y - 7, 0.6, 'iron']);
      return out;
    },
  };
  // (and the hills' own, on Iron's lines: a timber cistern, a whim, a brake tower and a mill stack of stone)
  Object.assign(SHAPES_S, {
    tank: (r, h) => { const t = h * 0.62, o = []; for (const u of [-3, 2.4]) for (const v of [-3, 2.4]) o.push([u, 0, v, u + 0.6, t, v + 0.6, 'iron']); o.push([-3.4, t, -3.4, 3.4, t + 0.6, 3.4, 'soot'], [-3.4, t + 0.6, -3.4, 3.4, h, 3.4, 'iron'], [-1, h, -1, 1, h + 0.8, 1, 'slate']); return o; },
    wheel: (r, h) => { const o = [[-7, 0, -0.8, -5.4, h * 0.5, 0.8, 'iron'], [5.4, 0, -0.8, 7, h * 0.5, 0.8, 'iron'], [-5.8, h * 0.5, -0.8, -3.8, h * 0.8, 0.8, 'iron'], [3.8, h * 0.5, -0.8, 5.8, h * 0.8, 0.8, 'iron'], [-4.6, h * 0.8, -1, 4.6, h * 0.86, 1, 'iron']], c = h * 0.86 + 2.6; o.push([-2.6, c - 2.6, -0.3, -2, c + 2.6, 0.3, 'iron'], [2, c - 2.6, -0.3, 2.6, c + 2.6, 0.3, 'iron'], [-2.6, c + 2, -0.3, 2.6, c + 2.6, 0.3, 'iron'], [-0.3, c - 2, -0.3, 0.3, c + 2, 0.3, 'iron'], [-6, 0, 3, 6, 4, 7, 'soot'], [-5, 4, 3.5, 5, 5.2, 6.5, 'slate'], [-3, 5.2, 4, 3, 6.4, 6, 'slate'], [-5.4, h * 0.25, -0.6, 5.4, h * 0.3, 0.6, 'iron']); return o; },
    incline: (r, h) => [[-1.3, 0, -1.3, 1.3, h, 1.3, 'soot'], [-1.6, h - 1, -1.6, 1.6, h, 1.6, 'slate'], [-4, 0, -3, 4, 6, 3, 'soot'], [4, h * 0.16, -1, 30, h * 0.2, 1, 'iron'], [10, 0, -0.5, 10.6, h * 0.16, 0.5, 'iron'], [17, 0, -0.5, 17.6, h * 0.16, 0.5, 'iron'], [24, 0, -0.5, 24.6, h * 0.16, 0.5, 'iron']],
    mill: (r, h) => [[-1, 0, -1, 1, h, 1, 'soot'], [-1.3, h - 2.5, -1.3, 1.3, h - 1.8, 1.3, 'slate'], [-7, 0, -4, 0, 7, 4, 'soot'], [-7, 7, -4, -5, 8.5, 4, 'slate'], [-4.5, 7, -4, -2.5, 8.5, 4, 'slate']],
  });
  const GLOW_S = { incline: () => ({ y: 3, u: 4.3, light: 'oil', s: 1.4 }), 'tall-thin': (h) => ({ y: h * 0.8 - 0.4, u: 0, light: 'oil', s: 0.9 }), 'arm-horizontal': (h) => ({ y: h + 0.1, u: 'jib', light: 'oil', s: 1.6 }) };
  const GLOW = { 'tall-thin': (h) => ({ y: h + 0.2, u: 0, light: 'fire', s: 1.1 }), 'wide-low': () => null, 'arm-horizontal': (h) => ({ y: h + 0.1, u: 'jib', light: 'riding', s: 2.6 }), tip: (h) => ({ y: h - 2.6, u: 0, light: 'oil', s: 0.9 }) };
  const SMOKE = { 'tall-thin': () => null, 'wide-low': (h) => ({ y: h + 0.3, u: -9 }), 'arm-horizontal': () => null, tip: () => null };

  // a box cut on the 16 m tile seams, so every piece lies in one tile and is handed over with it
  function split(a, tile) {
    tile = tile || TILE;
    const xs = cuts(a[0], a[3], tile), zs = cuts(a[2], a[5], tile), out = [];
    for (let i = 0; i + 1 < xs.length; i++) for (let k = 0; k + 1 < zs.length; k++) out.push([xs[i], a[1], zs[k], xs[i + 1], a[4], zs[k + 1]]);
    return out;
  }
  function cuts(a, b, t) { const o = [a]; for (let s = Math.floor(a / t) * t + t; s < b - 1e-6; s += t) if (s > a + 1e-6) o.push(s); o.push(b); return o; }

  // An anchor made into the landmark it stands for. anchor: { id, zone, cls, x, z, y (ground), h, axis ('x' | 'z': the
  // way across the view from its fork), flip, forks, section, glow, smoke, seed }; or the planner's anchor (it has
  // kinds), drawn as its era's kit object; or one that brings its own solids (those of the object built there) and glows
  function make(A, era) {
    if (A.solids) {
      const solids = A.solids.flatMap((q) => split(q.a).map((b) => ({ a: b, m: q.m || 'iron', tone: q.tone || 0 }))), top = Math.max(...solids.map((q) => q.a[4]));
      return { id: A.id, zone: A.zone, era: era || 'I', cls: A.cls, x: A.x, y: A.y, z: A.z, top, solids, glows: A.glows || [], smoke: A.smoke || [], forks: A.forks || [], section: A.section };
    }
    if (A.kinds) return fromKit(A, era);
    const X = (PA.LandShapes || {})[A.cls] || {}, r = new PA.RNG(A.seed >>> 0 || PA.hashStr(String(A.id))), sail = era === 'S', sk = sail && SHAPES_S[A.zone === 'chapel' ? 'chapel' : A.cls] ? (A.zone === 'chapel' ? 'chapel' : A.cls) : null, shp = (SHAPES_S[sk] || SHAPES[A.cls] || X.shape)(r, A.h), ax = A.axis === 'z', f = A.flip ? -1 : 1;
    const toW = (u, v) => (ax ? [A.x + v, A.z + u * f] : [A.x + u * f, A.z + v]);
    const lay = (shp) => { const out = []; for (const s of shp) { const [p, q] = [toW(s[0], s[2]), toW(s[3], s[5])], a = [Math.min(p[0], q[0]), A.y + s[1], Math.min(p[1], q[1]), Math.max(p[0], q[0]), A.y + s[4], Math.max(p[1], q[1])]; for (const b of split(a)) out.push({ a: b, m: s[6], tone: 0 }); } return out; };
    const solids = lay(shp), jib = Math.max(0, ...shp.map((s) => s[3]));
    const top = Math.max(...solids.map((s) => s.a[4]));
    const none = () => null, gl = A.glow === false ? null : (GLOW_S[sk] || GLOW[A.cls] || X.glow || none)(A.h), sm = A.smoke === false || sk ? null : (SMOKE[A.cls] || X.smoke || none)(A.h);
    const glows = [], smoke = [];
    if (gl) { const [x, z] = toW(gl.u === 'jib' ? jib - 0.4 : gl.u, 0); glows.push({ x, y: A.y + gl.y, z, light: A.glow || gl.light, s: gl.s }); }
    if (sm) { const [x, z] = toW(sm.u, 0); smoke.push({ x, y: A.y + sm.y, z }); }
    const L = { id: A.id, zone: A.zone, era: era || 'I', cls: A.cls, x: A.x, y: A.y, z: A.z, top, solids, glows, smoke, forks: A.forks || [], section: A.section };
    // (an era's own shape stands where Iron's would: the town is laid out round Iron's, the same in every era)
    if (sk) { const plan = lay((SHAPES[A.cls] || X.shape)(new PA.RNG(A.seed >>> 0 || PA.hashStr(String(A.id))), A.h)); L.plan = { solids: plan, top: Math.max(...plan.map((q) => q.a[4])) }; }
    return L;
  }

  // A landmark on its ground (height(x, z)): its foot no lower than the highest ground under it nor more than three
  // metres over it, on a brick plinth down into the lowest where the ground falls away under it
  const footOf = (L) => L.solids.filter((q) => q.a[1] <= L.y + 0.6 && q.a[4] > L.y);
  const under = (foot, height) => {
    let lo = 1e9, hi = -1e9;
    for (const q of foot) for (let x = q.a[0] + 0.25; x < q.a[3]; x += 0.5) for (let z = q.a[2] + 0.25; z < q.a[5]; z += 0.5) { const g = height(x, z); lo = Math.min(lo, g); hi = Math.max(hi, g); }
    return [lo, hi];
  };
  function seat(L, height) {
    if (L.plinth) { const p = L.plinth; L.solids = L.solids.filter((q) => !(q.m === 'brick' && q.a[1] === p[1] && q.a[4] === p[4])); L.plinth = null; }
    if (L.plinths) { const ps = new Set(L.plinths.map((p) => p.join())); L.solids = L.solids.filter((q) => !ps.has(q.pier)); }
    const foot = footOf(L);
    if (!foot.length) return L;
    const [, hi] = under(foot, height), y0 = Math.ceil(Math.max(hi, L.y) * 4) / 4, dy = y0 - L.y;
    L.solids = L.solids.map((q) => Object.assign({}, q, { a: [q.a[0], q.a[1] + dy, q.a[2], q.a[3], q.a[4] + dy, q.a[5]] }));
    L.glows = L.glows.map((g) => Object.assign({}, g, { y: g.y + dy })); L.smoke = (L.smoke || []).map((g) => Object.assign({}, g, { y: g.y + dy }));
    L.top += dy; L.y = y0;
    if (L.plan) L.plan = { solids: L.plan.solids.map((q) => Object.assign({}, q, { a: [q.a[0], q.a[1] + dy, q.a[2], q.a[3], q.a[4] + dy, q.a[5]] })), top: L.plan.top + dy };
    if (L.kit) L.kit = Object.assign({}, L.kit, { frame: [L.kit.frame[0], L.kit.frame[1], L.kit.frame[2] + dy, L.kit.frame[3]] });
    // (a pier of brick under each foot down to the lowest ground under it; under a long foot, legs six metres apart)
    L.plinths = [];
    const pier = (x0, z0, x1, z1) => {
      const [lo] = under([{ a: [x0, 0, z0, x1, 0, z1] }], height);
      if (y0 - lo > 0.5) L.plinths.push([Math.floor(x0 * 2) / 2, Math.floor(lo * 4) / 4 - 1, Math.floor(z0 * 2) / 2, Math.ceil(x1 * 2) / 2, y0, Math.ceil(z1 * 2) / 2]);
    };
    for (const q of footOf(L)) {
      const a = q.a, wx = a[3] - a[0], wz = a[5] - a[2];
      if (Math.max(wx, wz) <= 8) { pier(a[0], a[2], a[3], a[5]); continue; }
      const along = wx > wz, len = along ? wx : wz, n = Math.max(2, Math.round(len / 6) + 1), w = Math.min(1.5, along ? wz : wx);
      for (let k = 0; k < n; k++) {
        const u = (along ? a[0] : a[2]) + ((len - 1) * k) / (n - 1), c = along ? (a[2] + a[5]) / 2 : (a[0] + a[3]) / 2;
        if (along) pier(u, c - w / 2, u + 1, c + w / 2); else pier(c - w / 2, u, c + w / 2, u + 1);
      }
    }
    for (const p of L.plinths) for (const a of split(p)) L.solids.push({ a, m: 'brick', tone: 0, pier: p.join() });
    if (!L.plinths.length) L.plinths = null;
    return L;
  }


  // A landmark within n boxes: boxes that line up merged (within a tile), then the smallest dropped (not its feet nor
  // the piers under them)
  function budget(L, n) {
    if (L.solids.length <= n) return L;
    const q = L.solids.map((b) => Object.assign({}, b, { a: b.a.slice() })), tile = (v) => Math.floor((v + 1e-6) / TILE);
    for (let merged = true; merged && q.length > n; ) {
      merged = false;
      for (let i = 0; i < q.length && !merged; i++) for (let j = i + 1; j < q.length && !merged; j++) {
        const a = q[i].a, b = q[j].a;
        if (q[i].m !== q[j].m || !!q[i].pier !== !!q[j].pier) continue;
        for (let ax = 0; ax < 3 && !merged; ax++) {
          const o = [0, 1, 2].filter((k) => k !== ax);
          if (!o.every((k) => Math.abs(a[k] - b[k]) < 1e-6 && Math.abs(a[k + 3] - b[k + 3]) < 1e-6) || a[ax] > b[ax + 3] + 1e-6 || b[ax] > a[ax + 3] + 1e-6) continue;
          const u = a.slice(); u[ax] = Math.min(a[ax], b[ax]); u[ax + 3] = Math.max(a[ax + 3], b[ax + 3]);
          if (ax !== 1 && tile(u[ax]) !== tile(u[ax + 3] - 1e-3)) continue;
          q[i].a = u; q.splice(j, 1); merged = true;
        }
      }
    }
    const keep = (b) => b.pier || b.a[1] <= L.y + 0.6, vol = (b) => (b.a[3] - b.a[0]) * (b.a[4] - b.a[1]) * (b.a[5] - b.a[2]);
    const drop = q.filter((b) => !keep(b)).sort((x, y) => vol(x) - vol(y)).slice(0, Math.max(0, q.length - n));
    L.solids = q.filter((b) => !drop.includes(b));
    return L;
  }
  // whether a landmark stands on its ground as seat() puts it (or out in the water)
  function seated(L, height) {
    const foot = footOf(L), [lo, hi] = under(foot, height), bottom = Math.min(...L.solids.map((q) => q.a[1]));
    return { ok: !foot.length || lo <= 0.5 || (bottom <= lo + 0.5 && L.y >= hi - 0.25), y: L.y, bottom, lo, hi };
  }

  // The kit object a planner's anchor is in an era, and where it stands: { kind, seed, P, frame: [x, z, y, a] }; a zone
  // builds that object there (PA.KitIron.build(kind, seed, P) in PA.KitIron.frame(...frame)) and it is the landmark.
  // Its broad side faces the anchor's fork; it stands centred on the anchor. Null in the greybox era or with no kit.
  function kitOf(A, era) {
    const K = PA.kitOf ? PA.kitOf(era) : PA.KitIron, kind = A.kinds[era || 'I'] || A.kinds.I;
    if (!K || !K.anchor || (era || 'I') === 'G' || kind === 'block') return null;
    const seed = A.seed >>> 0 || PA.hashStr(String(A.id)), k = K.anchor(kind, seed, [A.w, A.h, A.d]), bb = k.sil.bbox;
    const f = A.face || [0, 1], a = [-f[1], f[0]], b = [-a[1], a[0]], sc = (bb.s0 + bb.s1) / 2, tc = (bb.t0 + bb.t1) / 2;
    return { kind: k.kind, seed, P: k.P, frame: [A.x - a[0] * sc - b[0] * tc, A.z - a[1] * sc - b[1] * tc, A.y, a], sil: k.sil, lamps: k.obj.lamps || [] };
  }
  const silSolids = (k) => {
    const F = PA.KitIron.frame(...k.frame), out = [];
    for (const q of k.sil.solids) {
      const p = F.at(q[0], q[2]), r = F.at(q[3], q[5]);
      for (const b of split([Math.min(p[0], r[0]), F.y + q[1], Math.min(p[1], r[1]), Math.max(p[0], r[0]), F.y + q[4], Math.max(p[1], r[1])])) out.push({ a: b, m: TONES[q[6]] ? q[6] : 'plate', tone: 0 });
    }
    return out;
  };
  function fromKit(A, era) {
    const k = kitOf(A, era), glows = [], solids = k ? silSolids(k) : split([A.x - A.w / 2, A.y, A.z - A.d / 2, A.x + A.w / 2, A.y + A.h, A.z + A.d / 2]).map((b) => ({ a: b, m: 'plate', tone: 0 }));
    if (k) { const F = PA.KitIron.frame(...k.frame); for (const l of k.lamps) { const [x, z] = F.at(l.s, l.t); glows.push({ x, y: F.y + l.y, z, light: ['fire', 'oil', 'arc', 'riding', 'tended'].includes(l.light) ? l.light : 'arc', s: 1 }); } }
    const top = Math.max(...solids.map((s) => s.a[4]));
    const L = { id: A.id, zone: A.zone, era: era || 'I', cls: A.sil, x: A.x, y: A.y, z: A.z, top, solids, glows, smoke: [], forks: A.forks || [], section: A.section, kit: k ? { kind: k.kind, seed: k.seed, P: k.P, frame: k.frame } : null };
    // (an era whose kit plans round Iron's: the Iron object's mass is what the zones about it keep clear of)
    const ki = k && PA.kitOf && PA.kitOf(era).plans ? kitOf(A, 'I') : null;
    if (ki) { const plan = silSolids(ki); L.plan = { solids: plan, top: Math.max(...plan.map((q) => q.a[4])) }; }
    return L;
  }

  // ------------------------------------------------------------ silhouettes
  // the landmark as seen from eye: its outline on a 24 x 48 grid (bottom centred, scaled to fit), and its signature
  function sil(L, eye) {
    const dx = L.x - eye.x, dz = L.z - eye.z, d = Math.hypot(dx, dz) || 1, ru = [-dz / d, dx / d];
    const rects = L.solids.map((s) => {
      const a = s.a, us = [];
      for (const x of [a[0], a[3]]) for (const z of [a[2], a[5]]) us.push((x - L.x) * ru[0] + (z - L.z) * ru[1]);
      return [Math.min(...us), a[1], Math.max(...us), a[4], s.m];
    });
    const u0 = Math.min(...rects.map((q) => q[0])), u1 = Math.max(...rects.map((q) => q[2])), y0 = Math.min(...rects.map((q) => q[1])), y1 = Math.max(...rects.map((q) => q[3]));
    const w = u1 - u0, h = y1 - y0, s = Math.max(w / RW, h / RH), uc = (u0 + u1) / 2, g = new Uint8Array(RW * RH), mat = [];
    for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) {
      const u = uc + (i + 0.5 - RW / 2) * s, y = y0 + (j + 0.5) * s;
      for (const q of rects) if (u >= q[0] && u <= q[2] && y >= q[1] && y <= q[3]) { g[j * RW + i] = 1; mat[j * RW + i] = q[4]; break; }
    }
    // signature: aspect (height over width), top (the width of its top tenth over that of its middle), centroid
    // (height of its middle of area, of its height), hollow (how much of its box is air)
    const row = (y) => { let a = 1e9, b = -1e9; for (const q of rects) if (y >= q[1] && y <= q[3]) { a = Math.min(a, q[0]); b = Math.max(b, q[2]); } return b > a ? b - a : 0; };
    let topW = 0, n = 0, cy = 0, area = 0;
    for (let k = 0; k < 8; k++) topW += row(y1 - h * (0.01 + 0.09 * k / 7)) / 8;
    for (let k = 0; k < 40; k++) { const y = y0 + h * (k + 0.5) / 40, wy = row(y); if (k >= 12 && k < 28) n += wy / 16; }
    for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) if (g[j * RW + i]) { area++; cy += j + 0.5; }
    const filledH = Math.ceil(h / s), filledW = Math.ceil(w / s);
    return { aspect: h / Math.max(w, 1e-3), top: topW / Math.max(n, 0.3), centroid: area ? cy / area / filledH : 0, hollow: 1 - area / Math.max(1, filledH * filledW), raster: g, mat, w, h, uc };
  }
  function iou(a, b) { let i = 0, u = 0; for (let k = 0; k < a.raster.length; k++) { const p = a.raster[k], q = b.raster[k]; i += p & q; u += p | q; } return u ? i / u : 0; }
  // on how many of the four axes two signatures differ
  function axes(a, b) {
    return (Math.max(a.aspect, b.aspect) / Math.min(a.aspect, b.aspect) >= 1.6) + (Math.abs(Math.log((a.top + 0.05) / (b.top + 0.05))) >= Math.log(1.6)) + (Math.abs(a.centroid - b.centroid) >= 0.1) + (Math.abs(a.hollow - b.hollow) >= 0.2);
  }

  // ------------------------------------------------------------ the mist, as the shader lays it (render.js fog_fragment)
  // fog: { a, b (look.fog, fogFall), lo, hi, k (the haar slab), landFog }. Returns the optical depths of the mist and
  // of the haar on the way from the eye to p, with the landmarks' relief when land.
  function haarDepth(y0, dy, len, lo, hi) {
    if (Math.abs(dy) < 1e-4) return y0 > lo && y0 < hi ? len : 0;
    const t0 = (lo - y0) / dy, t1 = (hi - y0) / dy, a = clamp(Math.min(t0, t1), 0, len), b = clamp(Math.max(t0, t1), 0, len);
    return (b - a) * (0.55 + 0.45 * smoothstep(0, 1, clamp(Math.min(y0 + dy * (a + b) * 0.5 - lo, hi - y0 - dy * (a + b) * 0.5) / Math.max(hi - lo, 1) * 3, 0, 1)));
  }
  function fogT(F, eye, p, land) {
    const dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z, d = Math.hypot(dx, dy, dz), uy = dy / Math.max(d, 1e-4);
    const fx = clamp(F.b * uy * d, -24, 60), fk = Math.abs(fx) < 1e-3 ? 1 : (1 - Math.exp(-fx)) / fx;
    let t = F.a * 0.62 * Math.max(d - 14, 0) * fk, h = F.k > 0 ? F.k * haarDepth(eye.y, uy, Math.max(d - 1.5, 0), F.lo, F.hi) : 0;
    if (land) { const rel = eye.y > F.lo && eye.y < F.hi ? 1 : lerp(1, F.landFog === undefined ? 0.4 : F.landFog, smoothstep(50, 90, d)); t *= rel; h *= rel; }
    return { fog: t, haar: h, trans: Math.exp(-t - h) };
  }
  // the numbers the mist is drawn with, from a place's look (as render.js lookTarget makes them) and the terrain's cloud
  function fogOf(look, cloud) {
    const k = cloud ? (look.haarK === undefined ? 0.07 : look.haarK) : 0;
    return { a: look.fog, b: look.fogFall, lo: cloud ? cloud.lo : -200, hi: cloud ? cloud.hi : -190, k, landFog: look.landFog === undefined ? 0.4 : look.landFog };
  }

  // ------------------------------------------------------------ how it reads: luminance against what is behind it
  const toLin = (c) => c.map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  const toSrgb = (c) => c.map((v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(Math.max(v, 0), 1 / 2.4) - 0.055));
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  function sky(look, d) {
    const z = toLin(look.zenith), h = toLin(look.horizon), ab = toLin(look.abyss), t = Math.pow(clamp(d[1], 0, 1), 0.5), k = smoothstep(-0.62, 0.02, d[1]);
    return h.map((v, i) => lerp(ab[i], lerp(v, z[i], t), k));
  }
  // a matte surface of albedo c in the look's light, about as the fill shades the faces the far eye sees of it
  function lit(look, c) {
    const sun = toLin(look.sun), amb = toLin(look.amb), al = toLin(c);
    const E = sun.map((v, i) => (v * look.sunI * 0.45 + amb[i] * look.ambI * 2.3 * 0.75) / Math.PI);
    return al.map((v, i) => v * E[i] * 2.2);
  }
  function seen(look, F, eye, p, base, land) {
    const dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z, d = Math.hypot(dx, dy, dz), dir = [dx / d, dy / d, dz / d];
    const f = fogT(F, eye, p, land), s = sky(look, dir), hc = toLin(look.haarCol || look.horizon);
    let c = base.map((v, i) => lerp(v, s[i], 1 - Math.exp(-f.fog)));
    c = c.map((v, i) => lerp(v, hc[i], 1 - Math.exp(-f.haar)));
    return lum(toSrgb(c));
  }
  // what the eye sees past (x, y, z) (along the ray from the eye): the ground where the ray meets it, else the sky
  function behind(T, look, F, eye, p, far) {
    const H = ground(T), dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z, d = Math.hypot(dx, dy, dz);
    for (let t = d + 2; t < (far || 350); t += 3) {
      const q = { x: eye.x + (dx * t) / d, y: eye.y + (dy * t) / d, z: eye.z + (dz * t) / d };
      if (H(q.x, q.z) > q.y) return seen(look, F, eye, q, lit(look, look.far || look.wall), false);
    }
    const dir = [dx / d, dy / d, dz / d], c = sky(look, dir), cl = F.k > 0 ? F.k * haarDepth(eye.y, dir[1], 600, F.lo, F.hi) : 0, hc = toLin(look.haarCol || look.horizon);
    return lum(toSrgb(c.map((v, i) => lerp(v, hc[i], 1 - Math.exp(-cl)))));
  }
  // the share of the outline where the landmark and what is just past it differ by DL or more
  function contrast(T, look, F, eye, L) {
    const S = sil(L, eye), dx = L.x - eye.x, dz = L.z - eye.z, d = Math.hypot(dx, dz), ru = [-dz / d, dx / d], s = Math.max(S.w / RW, S.h / RH);
    const at = (i, j) => { const u = S.uc + (i + 0.5 - RW / 2) * s; return { x: L.x + ru[0] * u, y: L.y + (j + 0.5) * s, z: L.z + ru[1] * u }; };
    const on = (i, j) => i >= 0 && j >= 0 && i < RW && j < RH && S.raster[j * RW + i];
    let n = 0, ok = 0;
    for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) {
      if (!on(i, j)) continue;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1]]) {
        if (on(i + a, j + b)) continue;
        const p = at(i, j), q = at(i + a, j + b);
        const lo = seen(look, F, eye, p, lit(look, TONES[S.mat[j * RW + i]]), true), lb = behind(T, look, F, eye, q);
        n++; if (Math.abs(lo - lb) >= DL) ok++;
      }
    }
    return n ? ok / n : 0;
  }

  // ------------------------------------------------------------ visible from the fork
  // the coarse ground, on a 2 m grid (kept, as the rays from one fork go over the same ground again and again)
  function ground(T) {
    if (T._landH) return T._landH;
    const memo = new Map(), at = (i, k) => { const key = i * 65536 + k; let v = memo.get(key); if (v === undefined) memo.set(key, (v = T.height(i * 2, k * 2))); return v; };
    return (T._landH = (x, z) => {
      const fx = x / 2, fz = z / 2, i = Math.floor(fx), k = Math.floor(fz), u = fx - i, v = fz - k;
      return lerp(lerp(at(i, k), at(i + 1, k), u), lerp(at(i, k + 1), at(i + 1, k + 1), u), v);
    });
  }
  function clear(T, eye, p) {
    const H = ground(T), L = Math.hypot(p.x - eye.x, p.z - eye.z), n = Math.ceil(L / 2);
    for (let i = 1; i < n; i++) { const t = i / n; if (H(eye.x + (p.x - eye.x) * t, eye.z + (p.z - eye.z) * t) > eye.y + (p.y - eye.y) * t - 0.3) return false; }
    return true;
  }
  // whether the ray from the eye on past p meets the ground within far
  function hits(T, eye, p, far) {
    const H = ground(T), dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z, d = Math.hypot(dx, dy, dz);
    for (let t = d + 2; t < far; t += 3) if (H(eye.x + (dx * t) / d, eye.z + (dz * t) / d) > eye.y + (dy * t) / d) return true;
    return false;
  }
  // the share of rays to the top half of its solids that the ground does not stop
  function visible(T, eye, L) {
    const mid = (L.y + L.top) / 2;
    let n = 0, ok = 0;
    for (const s of L.solids) {
      const a = s.a;
      if (a[4] <= mid) continue;
      for (let k = 0; k < 3; k++) {
        const p = { x: lerp(a[0], a[3], 0.5), y: lerp(Math.max(a[1], mid), a[4], (k + 0.5) / 3), z: lerp(a[2], a[5], 0.5) };
        n++; if (clear(T, eye, p)) ok++;
      }
    }
    return n ? ok / n : 0;
  }
  const bearing = (eye, p) => Math.atan2(p.x - eye.x, p.z - eye.z);
  const angle = (a, b) => Math.abs(PA.angDiff(a, b));

  // The fork contract (§6.3, 1–4 and the decoy rule) for one fork: { ok, opts: [{ id, vis, trans, contrast }], pairs:
  // [{ a, b, iou, axes, sep }], decoys: [...] }
  function check(T, look, F, fork, lands) {
    const eye = fork, by = new Map(lands.map((L) => [L.id, L])), opts = fork.opts.map((id) => by.get(id)), out = { fork: fork.id, ok: true, opts: [], pairs: [], decoys: [] };
    const above = !!(T.lid && eye.y > T.lid), budget = above ? 300 : 110, sepMin = above ? 30 : 20;
    for (const L of opts) {
      const top = { x: L.x, y: (L.y + L.top) / 2 + (L.top - L.y) * 0.25, z: L.z }, dist = Math.hypot(L.x - eye.x, L.z - eye.z);
      const o = { id: L.id, cls: L.cls, dist, vis: visible(T, eye, L), trans: fogT(F, eye, top, true).trans, contrast: contrast(T, look, F, eye, L) };
      o.ok = o.vis >= 0.3 && o.trans >= 0.25 && o.contrast >= 0.5 && dist <= budget;
      if (!o.ok) out.ok = false;
      out.opts.push(o);
    }
    for (let i = 0; i < opts.length; i++) for (let j = i + 1; j < opts.length; j++) {
      const a = sil(opts[i], eye), b = sil(opts[j], eye), p = { a: opts[i].id, b: opts[j].id, iou: iou(a, b), axes: axes(a, b), sep: angle(bearing(eye, opts[i]), bearing(eye, opts[j])) / D2R };
      p.ok = p.iou < 0.55 && p.axes >= 2 && p.sep >= sepMin;
      if (!p.ok) out.ok = false;
      out.pairs.push(p);
    }
    for (const L of opts) for (const M of lands) {
      if (M === L || fork.opts.includes(M.id) || M.section !== undefined || Math.hypot(M.x - eye.x, M.z - eye.z) > budget) continue;
      if (angle(bearing(eye, L), bearing(eye, M)) < 10 * D2R) { out.decoys.push([L.id, M.id]); out.ok = false; }
    }
    return out;
  }

  // ------------------------------------------------------------ until the planner gives anchors: a fork off the quay
  // Three options up the island from out on the shoals off the town's quay, one of each class, each where it can be seen and stands against
  // the mist. { anchors, forks }
  function provisional(T, look) {
    const sh = T.shore, ax = sh.a, H = T.harbour, P = H && H.path.length ? H.path.filter((q) => q.kind !== 'run').reduce((p, q) => (Math.abs((q.s0 + q.s1) / 2 + 30) < Math.abs((p.s0 + p.s1) / 2 + 30) ? q : p)) : null;
    const at = P ? H.F.at((P.s0 + P.s1) / 2, (P.t0 + P.t1) / 2) : [sh.x - ax[0] * 24, sh.z - ax[1] * 24], eyeG = { x: at[0], z: at[1] };
    const eye = { id: 'quay', x: eyeG.x, y: (P ? P.top : Math.max(T.height(eyeG.x, eyeG.z), 2.5)) + 1.62, z: eyeG.z, opts: [] };
    const F = fogOf(look, T.cloud), b0 = Math.atan2(ax[0], ax[1]), anchors = [], CLS = ['tall-thin', 'wide-low', 'arm-horizontal'];
    const r = new PA.RNG(PA.hashInt(T.seed, 0x1a2d));
    for (let i = CLS.length - 1; i > 0; i--) { const j = r.int(0, i); [CLS[i], CLS[j]] = [CLS[j], CLS[i]]; }
    [-1, 0, 1].forEach((side, k) => {
      const cls = CLS[k], H0 = { 'tall-thin': 24, 'wide-low': 11, 'arm-horizontal': 20 }[cls], found = [];
      // (over the old town only where nothing else will do)
      for (const town of [false, true]) for (const db of [0, -6, 6, -12, 12, -18, 18]) for (let dist = 70; dist <= 109; dist += 3) for (const lift of [1, 1.25, 1.5]) {
        if (lift > 1 && found.length && found[found.length - 1].sky) break;
        if (Math.abs(db) > 12 && found.length) break;
        const b = b0 + (side * 40 + db) * D2R, x = Math.round((eyeG.x + Math.sin(b) * dist) * 2) / 2, z = Math.round((eyeG.z + Math.cos(b) * dist) * 2) / 2;
        const y = T.height(x, z);
        if (town && found.length) break;
        if (y < 2 || (!town && T.harbour && T.harbour.covers(x, z, 1))) continue;
        const across = Math.abs(Math.sin(b)) < Math.abs(Math.cos(b)) ? 'x' : 'z';
        const A = { id: 'quay' + k, zone: 'quay', cls, x, z, y, h: H0 * lift, axis: across, flip: side < 0, forks: ['quay'], seed: PA.hashInt(T.seed, 0x2b + k) };
        const L = make(A), vis = visible(T, eye, L);
        if (vis < 0.5) continue;
        // (it stands against the sky, not the hill behind it)
        const p = { x: L.x, y: L.top, z: L.z }, sky = clear(T, eye, p) && !hits(T, eye, p, 350) ? 1 : 0;
        found.push({ A, L, sky, sc: vis * 0.3 + sky - (lift - 1) * 0.6 - Math.abs(db) * 0.004 - dist * 0.002 });
      }
      found.sort((p, q) => q.sc - p.sc);
      let best = null;
      for (const f of found.slice(0, 6)) {
        const c = contrast(T, look, F, eye, f.L);
        if (!best || c > best.c) best = { A: f.A, c };
        if (c >= 0.7) break;
      }
      if (best) { anchors.push(best.A); eye.opts.push(best.A.id); }
    });
    return { anchors, forks: [eye] };
  }

  PA.Land = { make, seat, seated, budget, kitOf, SHAPES, split, sil, iou, axes, fogT, fogOf, contrast, visible, check, provisional, TONES, TILE, RW, RH };
})(typeof globalThis !== 'undefined' ? globalThis : this);
