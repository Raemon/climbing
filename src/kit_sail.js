// kit_sail.js — the Sail era: the island as a stone-and-plaster fishing and sailing town before industry. The same places
// and the same objects where the route needs them, in timber, canvas, limewash and slate (eras.js SAIL): ships rigged
// with masts, yards and furled sails where Iron's had funnels; sheer-legs, treadwheel cranes and guyed derricks for the
// yards' cranes; a windmill for the winding house, a horse whim for the headgear; every lamp an oil lamp. Pure.
(function (root) {
  'use strict';
  const PA = root.PA, KI = PA.KitIron, SH = KI.shapes, XZ = 0.5, YL = 0.25;
  const sn = (v) => Math.round(v / XZ) * XZ, qy = (v) => Math.round(v / YL) * YL;
  const oil = (L) => (L.light === 'tended' ? L : Object.assign({}, L, { light: 'oil' }));
  // what a run's lights and smoke come to: lamps lit with oil, no steam or works' smoke (a hearth's thin smoke kept)
  const calm = (p) => (p.type === 'lamp' ? oil(p) : p.type === 'smoke' && (p.w || 0.6) > 0.4 ? null : p);
  const HOMES = new Set(['tenement', 'cabin', 'shed', 'nave']);
  const MASTS = { lighter: 1, tug: 2, coaster: 2, ship: 3 };

  // ------------------------------------------------------------ the rig: masts, yards, sails, stays and a bowsprit
  function rig(o, n, square) {
    const r = new PA.RNG(PA.hashInt(o.seed, 0x5a11)), cols = new Map(), parts = o.parts;
    for (const q of o.boxes) if (q.k === 'c' && q.tag === 'hull') for (let i = Math.round(q.s0 / XZ); i < Math.round(q.s1 / XZ); i++) { const c = cols.get(i) || { y: -1e9, w: 0 }; c.y = Math.max(c.y, q.y1); c.w = Math.max(c.w, q.t1, -q.t0); cols.set(i, c); }
    if (!cols.size) return;
    const ks = [...cols.keys()].sort((a, b) => a - b), s0 = ks[0] * XZ, s1 = Math.max(o.bbox.s1, (ks[ks.length - 1] + 1) * XZ), L = s1 - s0;
    const at = (s) => { let k = Math.round((s - 0.25) / XZ); k = Math.max(ks[0], Math.min(ks[ks.length - 1], k)); while (!cols.has(k)) k--; return cols.get(k); };
    const hw = Math.max(...[...cols.values()].map((c) => c.w)), P = (p, q, rad, m) => parts.push({ k: 'pole', p, q, r: rad, m }), B = (a0, a1, b0, b1, y0, y1, m) => parts.push({ k: 'box', s0: a0, s1: a1, t0: b0, t1: b1, y0, y1, m });
    const FR = n === 3 ? [0.7, 0.48, 0.26] : n === 2 ? [0.64, 0.3] : [0.6], tops = [];
    FR.forEach((f, i) => {
      const s = sn(s0 + L * f) + 0.25, y = at(s).y, H = square ? Math.min(34, L * (n === 3 ? [0.62, 0.7, 0.5][i] : [0.85, 0.78][i])) : Math.min(13, L * (i ? 0.55 : 0.8) + 2.5);
      P([s, y - 0.5, 0], [s, y + H * 0.62, 0], square ? 0.2 : 0.12, 'wood'); P([s, y + H * 0.55, 0], [s, y + H, 0], square ? 0.12 : 0.08, 'wood');
      tops.push([s, y + H]);
      for (const k of [-1, 1]) for (let j = 0; j < 3; j++) P([s, y + H * 0.55, k * 0.2], [s + (j - 1) * 0.7, at(s).y + 0.6, k * (at(s + (j - 1) * 0.7).w - 0.1)], 0.02, 'rope');
      if (square) {
        B(s - 0.9, s + 0.9, -1.3, 1.3, y + H * 0.53, y + H * 0.56, 'wood');
        const loose = i === (n === 3 ? 1 : 0) && r.next() < 0.6;
        [[0.36, 1], [0.58, 0.82], [0.78, 0.64], [0.93, 0.46]].forEach(([fy, fw], j) => {
          const yy = y + H * fy, w = (hw + 1.2) * fw;
          P([s + 0.25, yy, -w], [s + 0.25, yy, w], 0.09 * fw + 0.03, 'wood');
          if (j === 0 && loose) parts.push({ k: 'obox', p: [s + 0.6, yy - H * 0.11, 0], u: [0, 0, 1], v: [-0.12, 0.99, 0], hu: w * 0.92, hv: H * 0.11, th: 0.05, m: 'canvas' });
          else B(s + 0.3, s + 0.65, -w * 0.9, w * 0.9, yy - 0.32, yy - 0.02, 'canvas');
        });
      } else {
        const bl = Math.min(L * (i ? 0.25 : 0.42), 7), gy = y + H * 0.72;
        P([s, y + 1.3, 0], [s - bl, y + 1.6, 0], 0.07, 'wood'); P([s - 0.2, y + 1.55, 0], [s - bl + 0.3, y + 1.85, 0], 0.17, 'canvas');
        P([s, gy, 0], [s - bl * 0.8, gy + H * 0.2, 0], 0.06, 'wood');
      }
    });
    // the bowsprit and the stays to it, the stays between the mastheads, a backstay to the stern
    const by = at(s1 - 0.5).y + 0.3, bl = square ? Math.min(12, L * 0.24) : Math.min(4, L * 0.25), tip = [s1 + bl, by + bl * 0.32, 0];
    P([s1 - 1.5, by, 0], tip, square ? 0.16 : 0.09, 'wood');
    P([s1 + bl * 0.2, by + bl * 0.08, 0], [tip[0] - 0.4, tip[1] - 0.1, 0], square ? 0.17 : 0.12, 'canvas');
    P([tops[0][0], tops[0][1] - 0.3, 0], tip, 0.025, 'rope');
    for (let i = 1; i < tops.length; i++) P([tops[i][0], tops[i][1] - 0.3, 0], [tops[i - 1][0], tops[i - 1][1] * 0.6, 0], 0.02, 'rope');
    const last = tops[tops.length - 1];
    P([last[0], last[1] - 0.3, 0], [s0 + 0.3, at(s0 + 0.3).y + 0.5, 0], 0.02, 'rope');
    const mt = tops[n === 3 ? 1 : 0];
    parts.push({ k: 'obox', p: [mt[0] - 0.9, mt[1] - 0.25, 0], u: [1, 0, 0], v: [0, 1, 0], hu: 0.9, hv: 0.18, th: 0.02, m: 'cloth' });
    if (square) o.lamps.push({ s: s0 + 0.2, y: at(s0 + 0.5).y + 1.6, t: 0, light: 'oil' });
  }

  // ------------------------------------------------------------ one object, as the Sail town had it
  function sail(o) {
    if (o.sailed) return o;
    const n = Object.assign({}, o, { boxes: o.boxes.slice(), parts: o.parts.slice(), lamps: o.lamps.map(oil), sailed: true });
    if (!HOMES.has(o.kind)) n.parts = n.parts.filter((q) => q.k !== 'smoke');
    const m = MASTS[o.kind];
    if (m) {
      n.boxes = n.boxes.filter((q) => q.tag !== 'funnel' && q.tag !== 'mast' && q.tag !== 'wheel' && !(o.kind === 'ship' && q.tag === 'house'));
      n.parts = n.parts.filter((q) => q.tag !== 'mast');
      n.lamps = n.lamps.filter((q) => q.tag !== 'mast');
      // (a deckhouse cut down to a low cabin; the Ship's steamer tiers to a galley amidships and her boats)
      const hs = n.boxes.filter((q) => q.tag === 'house');
      if (hs.length) { const y0 = Math.min(...hs.map((q) => q.y0)), cap = y0 + 1.75; n.boxes = n.boxes.filter((q) => q.tag !== 'house' || q.y0 < cap - 1e-6).map((q) => (q.tag === 'house' && q.y1 > cap ? Object.assign({}, q, { y1: cap }) : q)); }
      if (o.kind === 'ship') {
        const tp = o.roles.find((R) => R.type === 'top' && R.verbs.includes('land'));
        if (tp) { const c = sn((tp.s0 + tp.s1) * 0.48), y = tp.y; n.boxes.push({ k: 'c', s0: c - 2, s1: c + 1.5, t0: -1.5, t1: 1.5, y0: y, y1: y + 2, m: 'yellow', tag: 'house' }, { k: 'c', s0: c - 2.5, s1: c + 2, t0: -2, t1: 2, y0: y + 2, y1: y + 2.25, m: 'deck', tag: 'house' }); for (const k of [-1, 1]) n.parts.push({ k: 'box', s0: c + 3, s1: c + 7, t0: k * 2.5 - 0.6, t1: k * 2.5 + 0.6, y0: y + 0.3, y1: y + 0.9, m: 'wood' }); }
      }
      if (o.kind !== 'lighter' || o.bbox.s1 - o.bbox.s0 >= 7) rig(n, m, o.kind === 'ship' || o.kind === 'coaster');
    }
    if (o.kind === 'nave') n.parts = n.parts.map((q) => (q.k === 'box' && q.m === 'iron' ? Object.assign({}, q, { s0: q.s0 - 0.1, s1: q.s1 + 0.1, t0: q.t0 - 0.05, t1: q.t1 + 0.05, m: 'bronze' }) : q));
    return n;
  }

  // ------------------------------------------------------------ the Sail yards' own: cranes of timber, a mill, a whim
  const K = KI.kinds;
  // a leg of timber from (s0, t0) at y0 to (s1, t1) at y1, in short square lengths (solid, for the silhouette)
  const leg = (b, a, c, w, m) => { const n = Math.max(2, Math.ceil((c[1] - a[1]) / 1)); for (let k = 0; k < n; k++) { const u = (k + 0.5) / n, s = a[0] + (c[0] - a[0]) * u, t = a[2] + (c[2] - a[2]) * u, y0 = a[1] + ((c[1] - a[1]) * k) / n; b.x(s - w / 2, s + w / 2, t - w / 2, t + w / 2, y0, y0 + (c[1] - a[1]) / n + 0.05, 'beam', 0, m || 'iron'); } b.pole(a, c, w * 0.5, 'wood'); };
  // masting sheers: two great spars lashed at the head, leaning out over the water from a stone pier, guyed back
  K.sheerlegs = (b) => {
    const r = b.r, P = b.P, H = qy(P.H || r.range(20, 28)), lean = sn(Math.min((P.J || 20) * 0.35, H * 0.3)), W = sn(H * 0.2);
    b.c(sn(-H * 0.45) - 1, lean + 3, -W - 2, W + 2, 0, 1.5, 'stone');
    for (const k of [-1, 1]) leg(b, [0, 1.5, k * W], [lean, H, k * 0.4], 0.7);
    b.x(lean - 0.4, lean + 0.4, -1.2, 1.2, H - 0.6, H + 0.2, 'beam', 0, 'iron');
    b.pole([lean, H, 0], [sn(-H * 0.45), 1.5, 0], 0.04, 'rope'); b.pole([lean, H, 0], [sn(-H * 0.45), 1.5, -W], 0.03, 'rope'); b.pole([lean, H, 0], [sn(-H * 0.45), 1.5, W], 0.03, 'rope');
    b.pbox(lean - 0.3, lean + 0.3, -0.3, 0.3, H - 1.6, H - 0.9, 'wood');
    for (const k of [-0.12, 0.12]) b.pole([lean + k, H - 1.5, 0], [lean + k, 4, 0], 0.025, 'rope');
    b.pbox(lean - 0.35, lean + 0.35, -0.35, 0.35, 3.4, 4, 'wood');
    b.pbox(sn(-H * 0.45) + 0.5, sn(-H * 0.45) + 1.5, -0.6, 0.6, 1.5, 2.4, 'wood');
    b.lamp(lean, H + 0.4, 0, 'oil');
  };
  // a treadwheel crane: a stone base, a boarded housing over the great wheel, a slated roof, the jib out over the water
  K.treadwheel = (b) => {
    const r = b.r, P = b.P, H = qy(P.H || r.range(13, 17)), J = sn(Math.min(P.span || P.J || 12, H)), hh = qy(H * 0.55), R = qy(Math.min(3, hh * 0.32));
    b.c(-3, 3, -3, 3, 0, 2, 'stone');
    b.c(-2, 2, -2, 2, 2, hh, 'iron');
    for (let y = 3; y < hh - 1; y += 2.5) for (const t of [-2, 1.5]) b.c(-0.5, 0.5, t, t + XZ, y, y + 1, 'glass');
    SH.roof(b, -2.5, 2.5, 0, 2.5, hh, 0.75, 'slate');
    for (const k of [-1, 1]) SH.wheel(b, 0, 2 + R + 0.25, R, XZ, k < 0 ? -3 : 2.5, k < 0 ? -2.5 : 3, 'yellow');
    b.x(-0.35, 0.35, -0.35, 0.35, hh, H, 'post', 0, 'iron');
    SH.slant(b, 0.5, J, -0.3, 0.3, (s) => hh + 0.5 + ((H - hh - 0.5) * (s - 0.5)) / (J - 0.5), 0.6, 'wood');
    b.pole([0, H, 0], [J, H, 0], 0.03, 'rope'); b.pole([J, H - 0.2, 0], [J, 3.5, 0], 0.025, 'rope'); b.pbox(J - 0.3, J + 0.3, -0.3, 0.3, 3, 3.5, 'wood');
    b.lamp(J - 0.3, H + 0.3, 0, 'oil');
  };
  // a harbour crane: a stone tower, the timber wheelhouse on it with a treadwheel either side, a slated roof, and its
  // jib held out level over the water from a king post, a counterweight of stone behind
  K.cranetower = (b) => {
    const r = b.r, P = b.P, H0 = qy((P.H || r.range(18, 24)) * 1.25), J = sn(Math.min(P.J || 18, H0)), base = qy(H0 * 0.7), top = qy(H0 * 0.9), R = qy(Math.min(2.25, (top - base) * 0.42));
    b.c(-1, 1, -1, 1, 0, base, 'stone');
    for (let y = 3; y < base - 1.5; y += 3) b.c(-0.5, 0, -1, -0.5, y, y + 1.25, 'glass');
    b.c(-2.5, 2.5, -2.5, 2.5, base, base + 0.5, 'stone');
    for (const k of [-1, 1]) { b.pole([0, base * 0.7, k * 0.9], [0, base, k * 2.2], 0.15, 'wood'); b.pole([k * 0.9, base * 0.7, 0], [k * 2.2, base, 0], 0.15, 'wood'); }
    b.c(-2.5, 2.5, -1.5, 1.5, base + 0.5, top, 'iron');
    for (const [t0, t1] of [[-2, -1.5], [1.5, 2]]) SH.wheel(b, 0, base + 0.75 + R, R, XZ, t0, t1, 'yellow');
    const H = SH.roof(b, -3, 3, 0, 2.5, top, 0.25, 'slate');
    b.pole([0, H - 1, 0], [0, H + 2, 0], 0.2, 'wood');
    b.x(2, J, -0.35, 0.35, H - 1.2, H - 0.5, 'beam', 0, 'iron'); b.x(-6, -2, -0.35, 0.35, H - 1.2, H - 0.5, 'beam', 0, 'iron');
    b.c(-6, -4, -1, 1, H - 2.75, H - 1.25, 'stone');
    b.pole([0, H + 2, 0], [J, H - 0.5, 0], 0.035, 'rope'); b.pole([0, H + 2, 0], [-5.5, H - 0.5, 0], 0.035, 'rope');
    b.pole([J - 0.4, H - 1.2, 0], [J - 0.4, 3.5, 0], 0.025, 'rope'); b.pbox(J - 0.75, J - 0.05, -0.35, 0.35, 3, 3.5, 'wood');
    b.lamp(J - 0.4, H - 0.2, 0, 'oil');
  };
  // a staithe: a high timber jetty on trestles out over the water, a long shed on its deck over the rails for the
  // chaldrons, a shoot down off its end into the hold of a ship under it
  K.staithe = (b) => {
    const r = b.r, P = b.P, H = qy(P.H || r.range(13, 16)), L = sn((P.span || r.range(16, 22)) + (P.over || 3)), t0 = -sn(L / 2), t1 = t0 + L;
    b.c(-4, 4, t0, t1, H - 0.5, H, 'deck');
    const bay = (L - 0.5) / Math.max(1, Math.round((L - 0.5) / 7));
    for (let t = t0; t <= t1 - 0.5 + 1e-6; t += bay) {
      const u = sn(t);
      for (const s of [-4, 3.5]) b.x(s, s + 0.5, u, u + 0.5, 0, H - 0.5, 'post', 0, 'iron');
      b.pole([-4, H * 0.45, u + 0.25], [4, H * 0.45, u + 0.25], 0.12, 'wood');
      if (u + bay <= t1) for (const s of [-4.02, 4.02]) b.pole([s, 0.5, u + 0.25], [s, H * 0.45, u + bay + 0.25], 0.06, 'wood');
    }
    for (const s of [-0.8, 0.8]) b.pole([s, H + 0.05, t0], [s, H + 0.05, t1], 0.05, 'iron');
    b.parts.push({ k: 'obox', p: [0, H - 2.6, t1 + 2.2], u: [0, -0.77, 0.64], v: [1, 0, 0], hu: 3, hv: 0.5, th: 0.15, m: 'wood' });
    b.c(-1, 1, t0 + 1, t1 - 3, H, H + 1.5, 'iron'); b.c(-1.5, 1.5, t0 + 0.5, t1 - 2.5, H + 1.5, H + 2, 'slate');
    b.lamp(1.5, H + 1.5, t1 - 0.5, 'oil');
  };
  // a guyed derrick: a mast of timber on a stone footing, its boom raised over the work, guys to the four quarters
  K.derrick = (b) => {
    const r = b.r, P = b.P, H = qy(P.H || r.range(14, 20)), J = sn(Math.min(P.J || 14, H * 1.1)), bh = qy(H * 0.45);
    b.c(-1.5, 1.5, -1.5, 1.5, 0, 1, 'stone');
    b.x(-0.4, 0.4, -0.4, 0.4, 1, H, 'post', 0, 'iron');
    SH.slant(b, 0.5, J, -0.3, 0.3, (s) => 2 + ((bh - 2) * (s - 0.5)) / (J - 0.5), 0.55, 'wood');
    b.pole([0, H, 0], [J, bh, 0], 0.03, 'rope'); b.pole([J, bh - 0.2, 0], [J, 2.5, 0], 0.025, 'rope'); b.pbox(J - 0.3, J + 0.3, -0.3, 0.3, 2, 2.5, 'iron');
    for (const [s, t] of [[-H * 0.7, 0], [H * 0.2, -H * 0.6], [H * 0.2, H * 0.6], [-H * 0.4, -H * 0.4]]) b.pole([0, H - 0.2, 0], [s, 0, t], 0.025, 'rope');
    b.x(-1.8, -0.6, -0.6, 0.6, 1, 2.2, 'beam', 0, 'iron');
    b.pole([-1.2, 1.6, -0.7], [-1.2, 1.6, 0.7], 0.25, 'wood');
  };
  // a tower mill: a tapering limewashed tower on a stone plinth, its cap turned to the wind, four sails
  K.windmill = (b) => {
    const r = b.r, P = b.P, H = qy(P.H || r.range(11, 16)), R0 = P.R ? Math.min(P.R, 4) : r.pick([3, 3.5]), R1 = R0 - 1, S = sn(Math.min(H - 1.5, H * 0.75 + 2));
    SH.round(b, 0, 0, (y) => R0 - ((R0 - R1) * y) / H, 0, H, (y) => (y < 1.25 ? 'stone' : 'lime'));
    b.c(R0 - 0.5, R0, -0.5, 0.5, 0, 2.25, 'black');
    for (let y = 4, k = 0; y < H - 2; y += 3.5, k++) { const w = Math.floor((R0 - ((R0 - R1) * y) / H) / XZ + 0.5) * XZ, t = k % 2 ? -w : w - XZ; b.c(0, XZ, t, t + XZ, y, y + 1, 'glass'); }
    SH.round(b, 0, 0, (y) => Math.max(0.5, R1 + 0.5 - (y - H) * 0.55), H, H + 2.5, 'iron');
    const fs = R1 + 1, cy = qy(H + 1.25);
    b.x(fs - 0.2, fs + 0.4, -0.3, 0.3, cy - S, cy + S, 'beam', 0, 'iron');
    b.x(fs - 0.2, fs + 0.4, -S, S, cy - 0.3, cy + 0.3, 'beam', 0, 'iron');
    for (const [dy, dt] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const set = dy === 1 || dt === 1, c = [fs + 0.5, cy + dy * S * 0.58, dt * S * 0.58];
      b.parts.push({ k: 'obox', p: c, u: dy ? [0, 1, 0] : [0, 0, 1], v: dy ? [0, 0, 1] : [0, 1, 0], hu: S * 0.38, hv: 0.85, th: 0.05, m: set ? 'canvas' : 'wood' });
      for (const w of [-0.85, 0.85]) b.pole([fs + 0.45, cy + dy * S * 0.2 + (dt ? w : 0), dt * S * 0.2 + (dy ? w : 0)], [fs + 0.45, cy + dy * S * 0.96 + (dt ? w : 0), dt * S * 0.96 + (dy ? w : 0)], 0.04, 'wood');
    }
    b.pole([-R1 - 0.2, H + 0.6, 0], [-R1 - 3.5, 1, 0], 0.08, 'wood');
  };
  // a horse whim: a timber frame over the shaft and its pulley, the whim beside it, a drum under a conical roof, its
  // sweep out over the ring the horse walks
  K.whim = (b) => {
    const r = b.r, P = b.P, H = qy(P.H || r.range(11, 14)), ws = 2.5, wt = 1.75;
    for (const k of [-1, 1]) for (const j of [-1, 1]) leg(b, [k * ws, 0, j * wt], [k * 0.75, H, j * 0.6], 0.6);
    b.x(-1.25, 1.25, -1, 1, H, H + 0.5, 'beam', 0, 'iron');
    for (const y of [H * 0.4]) b.x(-2, 2, -0.2, 0.2, y, y + 0.4, 'beam', 0, 'iron');
    SH.wheel(b, 0, qy(H + 2), 1.5, XZ, -0.5, 0.5, 'yellow');
    const wc = -sn(H * 0.75), wr = 3;
    b.c(wc - 5.5, wc + 5.5, -5.5, 5.5, 0, 0.25, 'deck');
    for (const [s, t] of [[-wr, -wr], [wr - 0.5, -wr], [-wr, wr - 0.5], [wr - 0.5, wr - 0.5]]) b.x(wc + s, wc + s + 0.5, t, t + 0.5, 0.25, 4, 'post', 0, 'iron');
    SH.round(b, wc, 0, 1.25, 0.25, 3, 'yellow');
    SH.spire(b, wc, 0, wr + 0.5, wr + 0.5, 4, 0.5, 'slate');
    b.pole([wc, 1.2, 0], [wc + 5.2, 1.2, 0], 0.09, 'wood');
    b.pole([wc + 1, 2.5, 0], [0, H + 2 + 1.5, 0], 0.025, 'rope'); b.pole([1.5, qy(H + 2), 0], [1.5, 0.5, 0], 0.025, 'rope');
  };

  // the yards' and the hills' landmarks in Sail: Iron's anchors where the Sail town had them too, the rest its own
  const ANCHOR = {
    'container-gantry': { kind: 'staithe', P: { H: 16, span: 18, over: 4 }, fit: { H: [1, 'y'] } },
    hammerhead: { kind: 'cranetower', P: { H: 24, J: 20 }, fit: { H: [1, 'y'] } },
    'iron-headframe': { kind: 'derrick', P: { H: 22, J: 18 }, fit: { H: [1, 'y'], J: [0, 's'] } },
    'steam-crane': { kind: 'derrick', P: { H: 15, J: 14 }, fit: { J: [0, 's'] } },
    'chute-gantry': { kind: 'derrick', P: { H: 16, J: 16 }, fit: { J: [0, 's'] } },
    headgear: { kind: 'whim', P: { H: 15 }, fit: { H: [1, 'y'] } },
    'mill-chimney': { kind: 'windmill', P: { H: 18 }, fit: { H: [1, 'y'] } },
    drum: { kind: 'windmill', P: { H: 10, R: 3 } },
    'water-tower': { kind: 'windmill', P: { H: 14, R: 3 }, fit: { H: [1, 'y'] } },
  };
  const SWAP = { hammerhead: 'cranetower', gantry: 'staithe', steamcrane: 'derrick', headframe: 'whim', windinghouse: 'windmill', chimney: 'windmill', watertower: 'windmill' };
  const COUNT = new Set(['bays', 'lifts', 'n']);
  function build(kind, seed, P, want, prof) { return sail(KI.build(prof === 'mark' && SWAP[kind] ? SWAP[kind] : kind, seed, P, want)); }
  function anchor(plannerKind, seed, size) {
    const A = ANCHOR[plannerKind];
    if (!A) return KI.anchor(plannerKind, seed, size, sail);
    const P = Object.assign({}, A.P);
    let o = KI.build(A.kind, seed, P);
    if (size && A.fit) {
      const ext = { s: o.bbox.s1 - o.bbox.s0, y: o.bbox.y1 - Math.max(0, o.bbox.y0), t: o.bbox.t1 - o.bbox.t0 };
      for (const k in A.fit) { const [i, ax] = A.fit[k], f = PA.clamp(size[i] / Math.max(1, ext[ax]), 0.75, 1.35); P[k] = COUNT.has(k) ? Math.max(1, Math.round(A.P[k] * f)) : Math.round(A.P[k] * f * 4) / 4; }
      o = KI.build(A.kind, seed, P);
    }
    o = sail(o);
    return { kind: A.kind, P, obj: o, sil: KI.silhouette(o) };
  }

  // ------------------------------------------------------------ a zone kit (Iron's, or a place's own) in Sail
  // (out of the town, its brick is the hills' own dry stone)
  const BRICK = PA.cell ? [0, 1, 2, 4, 5, 6].map((t) => PA.cell('brick', t)) : [], DRY = PA.cell ? PA.cell('brick', 3) : 0, stone = (v) => (BRICK.includes(v) ? DRY : v);
  const wrapped = new WeakMap();
  function wrap(K0, place) {
    if (!K0 || K0.greybox) return K0;
    if (wrapped.has(K0)) return wrapped.get(K0);
    const objects = {}, st = place === 'line' ? (v) => v : stone, pv = (e) => Object.assign({}, e, e.v !== undefined ? { v: st(e.v) } : {}, e.top !== undefined ? { top: st(e.top) } : {}, e.parts ? { parts: e.parts.map((q) => (q.length > 6 ? q.slice(0, 6).concat([st(q[6])]) : q)) } : {});
    for (const [k, T] of Object.entries(K0.objects || {})) objects[k] = Object.assign({}, T, { claims: (lane, i, r) => { const c = T.claims(lane, i, r); return c && Object.assign({}, c, { build: (x) => { const o = c.build(x); return Object.assign({}, o, { cells: (o.cells || []).map(pv), paint: (o.paint || []).map(pv), props: (o.props || []).map(calm).filter(Boolean) }); } }); } });
    const W = { objects, weight: K0.weight, sail: true, dress: (ctx) => { if (K0.dress) K0.dress(Object.assign({}, ctx, { works: WORKS, put: (a, v, sl) => ctx.put(a, st(v), sl), prop: (p) => { const q = calm(p); if (q) ctx.prop(q); } })); } };
    wrapped.set(K0, W);
    return W;
  }
  // the hills' works in Sail (zones_mid.js WORKS): a dovecote over the fields, a guyed derrick in the quarry worked by
  // hand, a tower mill for the winding house, a smock mill sawing for the sawmill; boxes from the spot, sails as props
  const sails = (c, x, y, z, S) => { for (const [dy, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.prop({ type: 'bits', x, y, z, settle: false, decorHigh: true, parts: [{ k: 'sheet', c: [0, dy * S * 0.58, dz * S * 0.58], u: dy ? [0, 1, 0] : [0, 0, 1], v: dy ? [0, 0, 1] : [0, 1, 0], hu: S * 0.38, hv: 0.8, t: 0.05, m: dy + dz > 0 ? 'canvas' : 'wood' }, { k: 'pole', a: [0.1, 0, 0], b: [0.1, dy * S, dz * S], r: 0.12, m: 'wood' }] }); };
  const WORKS = {
    tower(c, h) { const o = [[-2, 0, -2, 2, h - 1.5, 2, 'stone']]; for (let k = 0; k < 4; k++) o.push([-2.5 + k * 0.5, h - 1.5 + k * 0.5, -2.5 + k * 0.5, 2.5 - k * 0.5, h - 1 + k * 0.5, 2.5 - k * 0.5, 'slate']); o.push([-0.5, h * 0.6, -2.5, 0.5, h * 0.6 + 0.5, -2, 'black']); return o; },
    headgear(c, h, at) { if (at) c.prop({ type: 'bits', x: at[0] + 0.25, y: at[1], z: at[2] + 0.25, settle: false, decorHigh: true, parts: [{ k: 'pole', a: [0, 1, 0], b: [6, h * 0.45, 0.5], r: 0.16, m: 'wood' }, { k: 'pole', a: [0, h, 0], b: [6, h * 0.45, 0.5], r: 0.03, m: 'rope' }, { k: 'pole', a: [6, h * 0.45, 0.5], b: [6, 1.5, 0.5], r: 0.025, m: 'rope' }, ...[[-8, 0], [4, -7], [4, 7]].map(([u, v]) => ({ k: 'pole', a: [0, h - 0.2, 0], b: [u, -5, v], r: 0.025, m: 'rope' }))] }); return [[0, 0, 0, 0.5, h, 0.5, 'iron'], [-1, 0, -1, 1.5, 1, 1.5, 'stone'], [5, 0, 0, 6.5, 1, 1.5, 'stone'], [3, 0, 2, 4.5, 0.75, 3.5, 'stone'], [3.5, 0.75, 2, 4.5, 1.5, 3, 'stone']]; },
    winding(c, h, at) { const H = Math.min(12, h * 0.55), o = []; for (let k = 0; k < 5; k++) { const w = 3 - k * 0.25; o.push([-w, (H * k) / 5, -w, w, (H * (k + 1)) / 5, w, k ? 'lime' : 'stone']); } o.push([-2.5, H, -2.5, 2.5, H + 1, 2.5, 'slate'], [-1.5, H + 1, -1.5, 1.5, H + 2, 1.5, 'slate'], [-3, 0, -0.5, -2.5, 2, 0.5, 'black']); if (at) sails(c, at[0] + 3.2, at[1] + H + 1, at[2], H * 0.75); return o; },
    mill(c, h, at) { const H = Math.min(13, h * 0.5), o = [[-5, 0, -3, 5, 4, 3, 'iron'], [-5.5, 4, -3.5, 5.5, 4.5, 3.5, 'slate'], [-5, 4.5, -2.5, 5, 5, 2.5, 'slate'], [6, 0, -2, 10, 1.5, 2, 'stone']]; for (let k = 0; k < 4; k++) { const w = 2 - k * 0.25; o.push([8 - w, 1.5 + (H * k) / 4, -w, 8 + w, 1.5 + (H * (k + 1)) / 4, w, 'iron']); } o.push([6.5, H + 1.5, -1.5, 9.5, H + 2.5, 1.5, 'slate']); if (at) sails(c, at[0] + 10, at[1] + H + 2, at[2], H * 0.7); return o; },
  };
  // the moored fleet in Sail: each vessel's fit-out made again from her rigged self (zones_sea.js vessel)
  const fleet = (f) => f.sail || (f.sail = f.refit ? f.refit(sail) : f);
  // a mast on a hull of the sea's skin, as a sailing vessel's: of timber, a boom and a gaff, the sail furled on the boom
  function mast(p) {
    const m = p.parts && p.parts[0];
    if (!m || m.k !== 'pole' || m.r !== 0.09 || m.a[1] !== 0 || m.b[0] !== 0 || !p.parts[1]) return p;
    const h = m.b[1], d = p.parts[1].b, l = Math.hypot(d[0], d[2]) || 1, u = [d[0] / l, d[2] / l], bl = Math.min(l, 5);
    const pt = (a, y) => [u[0] * a, y, u[1] * a];
    return Object.assign({}, p, { parts: [{ k: 'pole', a: [0, 0, 0], b: [0, h + 1.5, 0], r: 0.11, m: 'wood' }, { k: 'pole', a: pt(0, 1.4), b: pt(-bl, 1.7), r: 0.07, m: 'wood' }, { k: 'pole', a: pt(-0.2, 1.6), b: pt(-bl + 0.3, 1.9), r: 0.17, m: 'canvas' }, { k: 'pole', a: pt(0, h * 0.75), b: pt(-bl * 0.8, h * 0.95), r: 0.06, m: 'wood' }, { k: 'pole', a: [0, h + 1.3, 0], b: pt(l, 0.2), r: 0.02, m: 'rope' }, { k: 'pole', a: [0, h + 1.3, 0], b: pt(-bl, 1.8), r: 0.015, m: 'rope' }] });
  }
  // the sea's zones in Sail, once skinned as the Iron ones are: masts of timber, lamps of oil, the Bell gone up to the chapel
  function reskin(res) {
    res.props = res.props.filter((p) => !(res.spec.id === 'guard' && p.parts && p.parts.some((q) => q.m === 'clay'))).map(calm).filter(Boolean).map(mast);
    return res;
  }

  const KitSail = Object.assign({}, KI, { build, anchor, sail, rig, wrap, reskin, fleet, calm, oil, ANCHOR_S: ANCHOR, SWAP });
  PA.KitSail = KitSail;
  const prev = PA.kitOf;
  PA.kitOf = (era) => (era === 'S' ? KitSail : prev ? prev(era) : KI);
})(typeof globalThis !== 'undefined' ? globalThis : this);
