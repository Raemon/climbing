// kit_ruin.js — the Ruin era: the Iron island after everyone left. The same objects, come down: roofs and upper storeys
// fallen in, hulls holed with rust, moss on whatever faces up, the lamps out but the tended ones, no smoke. Decay takes
// cells from the top of each column down, patch by patch, and never a cell a zone reserves (the mask). Pure.
(function (root) {
  'use strict';
  const PA = root.PA, XZ = 0.5, YL = 0.25;
  const qy = (v) => Math.round(v / YL) * YL, sn = (v) => Math.round(v / XZ) * XZ;
  const h01 = (x, z, s) => (PA.hashInt(PA.hashInt(x | 0, z | 0), s) >>> 0) / 4294967296;
  const sm = (t) => t * t * (3 - 2 * t);
  // value noise over cells of c metres
  function vn(x, z, c, s) {
    const u = x / c, v = z / c, i = Math.floor(u), j = Math.floor(v), fu = sm(u - i), fv = sm(v - j);
    const a = h01(i, j, s), b = h01(i + 1, j, s), d = h01(i, j + 1, s), e = h01(i + 1, j + 1, s);
    return (a + (b - a) * fu) * (1 - fv) + (d + (e - d) * fu) * fv;
  }
  // how much comes down: [share of the ground decayed, deepest as a share of the column, least in metres, moss]
  // (and per place, how hard its works came down and how green it went: the gardens and woods gone wild, the lid bare)
  const GROW = { gardens: [0.55, 0.45, 0.5, 0.85, 0.8], woods: [0.5, 0.3, 0.5, 0.9, 0.8], rifts: [0.45, 0.4, 0.5, 0.4, 0.4], incline: [0.45, 0.3, 0.75, 0.45, 0.5], chute: [0.5, 0.45, 0.5, 0.5, 0.5], lid: [0.3, 0.3, 0.5, 0.2, 0.2] };
  const PROF = { any: [0.4, 0.4, 0.5, 0.35], hull: [0.5, 0.55, 0.75, 0.2], house: [0.85, 0.55, 1.25, 0.5], mark: [0.55, 0.45, 1.5, 0.3, 12], cells: [0.45, 0.45, 0.5, 0.45], none: [0, 0, 0, 0.2] };
  const KIND = {
    house: ['warehouse', 'tenement', 'cabin', 'shed', 'nave', 'windinghouse', 'crusher', 'cuttingshed'],
    hull: ['lighter', 'coaster', 'hulk', 'ship', 'keelhull', 'halfhull', 'fins', 'floatdock'],
    none: ['fender', 'bollard', 'buoy', 'chain', 'pontoon', 'piles', 'gangway', 'plates', 'crates', 'wagon'],
  };
  const profOf = (kind) => Object.keys(KIND).find((k) => KIND[k].includes(kind)) || 'any';
  const MOSS = () => (PA.cell ? PA.cell('turf', 4) : 4);
  // where a column of a decaying thing has come down to: its cut height, or null where it stands
  function cutAt(x, z, bot, top, P, salt) {
    if (!P[0]) return null;
    const n = vn(x, z, 3, salt) * 0.8 + h01(Math.floor(x), Math.floor(z), salt ^ 0x51) * 0.2;
    if (n >= P[0]) return null;
    const d = Math.max(P[2], (top - bot) * P[1] * (1 - n / P[0]));
    const c = Math.max(qy(bot + (P[4] || YL)), qy(top - d));
    return c < top - 1e-6 ? c : null;
  }
  const mossy = (x, z, P, salt) => vn(x, z, 2, salt ^ 0x3ad) < P[3];

  // what a run's lights and smoke come to: the tended lamps alone burn; nothing smokes
  const quiet = (p) => (p.type === 'lamp' ? (p.light === 'tended' ? p : null) : p.type === 'smoke' || p.type === 'beacon' ? null : p);

  // ------------------------------------------------------------ one object, come down (kit_iron.js Obj)
  function ruin(o, prof) {
    const P = PROF[prof || profOf(o.kind)], salt = PA.hashInt(o.seed, 0x2a7);
    o.lamps = o.lamps.filter((L) => L.light === 'tended');
    o.parts = o.parts.filter((q, n) => q.k !== 'smoke' && !(q.m === 'rope' && h01(n, 0, salt) < 0.6));
    o.ruined = prof || profOf(o.kind);
    // (its cells by column, as the tiles would stand them: [x0, z0, set of k])
    const cm = new Map();
    for (const q of o.boxes) {
      if (q.k !== 'c' && q.k !== 'a') continue;
      for (let i = Math.round(q.s0 / XZ); i < Math.round(q.s1 / XZ); i++) for (let j = Math.round(q.t0 / XZ); j < Math.round(q.t1 / XZ); j++) {
        const key = i * 65536 + j;
        let c = cm.get(key);
        if (!c) cm.set(key, (c = { i, j, ks: new Set() }));
        for (let k = Math.round(q.y0 / YL); k < Math.round(q.y1 / YL); k++) if (q.k === 'c') c.ks.add(k); else c.ks.delete(k);
      }
    }
    const cols = new Map();
    for (const c of cm.values()) {
      if (!c.ks.size) continue;
      const ks = [...c.ks].sort((a, b) => a - b), runs = [];
      for (let n = 0; n < ks.length;) { let e = n; while (e + 1 < ks.length && ks[e + 1] === ks[e] + 1) e++; runs.push({ x0: c.i * XZ, x1: (c.i + 1) * XZ, z0: c.j * XZ, z1: (c.j + 1) * XZ, y0: ks[n] * YL, y1: (ks[e] + 1) * YL }); n = e + 1; }
      cols.set(c.i * 65536 + c.j, runs);
    }
    const cuts = [];
    for (const runs of cols.values()) {
      const b0 = runs[0], x = b0.x0 + 0.25, z = b0.z0 + 0.25, top = Math.max(...runs.map((b) => b.y1)), bot = Math.min(...runs.map((b) => b.y0));
      const cut = cutAt(x, z, bot, top, P, salt);
      let y = top;
      if (cut !== null) {
        o.boxes.push({ k: 'a', s0: b0.x0, s1: b0.x1, t0: b0.z0, t1: b0.z1, y0: cut, y1: top + YL });
        cuts.push([b0.x0, b0.z0, cut]);
        const r = runs.find((b) => b.y0 < cut - 1e-6 && b.y1 >= cut - 1e-6);
        y = r ? cut : null;
      }
      if (y !== null && mossy(x, z, P, salt)) o.boxes.push({ k: 'c', s0: b0.x0, s1: b0.x1, t0: b0.z0, t1: b0.z1, y0: y - YL, y1: y, m: 'moss' });
    }
    if (cuts.length) {
      const cm = new Map(cuts.map((c) => [c[0] + ',' + c[1], c[2]]));
      o.boxes = o.boxes.filter((q) => {
        if (q.k !== 't' && q.k !== 'x') return true;
        const s = Math.floor((q.s0 + q.s1) / 2 / XZ) * XZ, t = Math.floor((q.t0 + q.t1) / 2 / XZ) * XZ, c = cm.get(s + ',' + t);
        return c === undefined || (q.y0 + q.y1) / 2 < c;
      });
    }
    return o;
  }
  function build(kind, seed, P, want, prof) { return ruin(PA.KitIron.build(kind, seed, P, want), prof); }
  function anchor(plannerKind, seed, size) { return PA.KitIron.anchor(plannerKind, seed, size, (o) => ruin(o, 'mark')); }

  // ------------------------------------------------------------ a layer of cells, come down (claim.js Cells)
  function decay(cells, salt, prof) {
    const P = Array.isArray(prof) ? prof : PROF[prof || 'cells'], cols = new Map();
    for (const [key, e] of cells.c) { const ck = e.i + ',' + e.j; if (!cols.has(ck)) cols.set(ck, []); cols.get(ck).push([key, e]); }
    for (const col of cols.values()) {
      const e0 = col[0][1], x = Math.floor(e0.i * XZ / 2) * 2 + 1, z = Math.floor(e0.j * XZ / 2) * 2 + 1;
      let kt = -1e9, kb = 1e9;
      for (const [, e] of col) { kt = Math.max(kt, e.k); kb = Math.min(kb, e.k); }
      const c0 = cutAt(x, z, kb * YL, (kt + 1) * YL, P, salt), cut = c0 === null ? null : Math.max(kb * YL + YL, Math.floor(c0));
      let top = kt;
      if (cut !== null) { top = -1e9; for (const [key, e] of col) if (e.k * YL >= cut - 1e-6) cells.c.delete(key); else top = Math.max(top, e.k); }
      if (top > -1e9 && mossy(x, z, P, salt)) for (const [, e] of col) if (e.k === top) e.v = MOSS();
    }
    return cells;
  }

  // ------------------------------------------------------------ green things: fireweed, ivy, grass in the cracks
  function weeds(prop, x, y, z, s, salt) {
    const parts = [], n = 2 + (PA.hashInt(salt, 7) % 3);
    for (let k = 0; k < n; k++) {
      const a = h01(k, 1, salt) * 6.283, r = 0.1 + h01(k, 2, salt) * 0.35 * s, h = (0.3 + h01(k, 3, salt) * 0.6) * s, dx = Math.cos(a) * r, dz = Math.sin(a) * r;
      parts.push({ k: 'pole', a: [dx, 0, dz], b: [dx * 1.2, h, dz * 1.2], r: 0.02, m: 'leaf' });
      if (h01(k, 4, salt) < 0.6) parts.push({ k: 'rock', a: [dx * 1.2 - 0.06, h - 0.25 * s, dz * 1.2 - 0.06], b: [dx * 1.2 + 0.06, h + 0.05, dz * 1.2 + 0.06], m: 'bloom' });
    }
    parts.push({ k: 'rock', a: [-0.3 * s, 0, -0.3 * s], b: [0.3 * s, 0.18 * s, 0.3 * s], m: 'leaf' });
    prop({ type: 'bits', x, y, z, settle: false, decorHigh: true, parts });
  }
  // ivy down a face from its top edge: [x, z] a point on the edge, n its outward normal
  function ivy(prop, x, y, z, n, len, salt) {
    const parts = [], w = 0.6 + h01(1, 9, salt) * 0.8;
    for (let k = 0; k < 3; k++) {
      const off = (h01(k, 5, salt) - 0.5) * w, l = len * (0.5 + h01(k, 6, salt) * 0.5), ux = -n[1], uz = n[0];
      parts.push({ k: 'sheet', c: [ux * off + n[0] * 0.03, -l / 2, uz * off + n[1] * 0.03], u: [ux, 0, uz], v: [0, 1, 0], hu: 0.25 + h01(k, 7, salt) * 0.2, hv: l / 2, t: 0.04, m: 'leaf', upright: true });
    }
    prop({ type: 'bits', x, y, z, settle: false, decorHigh: true, parts });
  }
  // a zone's route overgrown: weeds on some of its tops' corners, ivy down some of its faces
  function overgrow(prop, route, salt, green) {
    const gw = green === undefined ? 0.45 : green;
    let n = 0;
    for (const p of route.parts) for (const b of p.m.boxes) {
      if (b.kind === 'thin' || b.role === 'floor' || b.role === 'ground' || n > 60) continue;
      const a = b.a, w = a[3] - a[0], d = a[5] - a[2];
      if (w < 1 || d < 1) continue;
      const s = PA.hashInt(salt, n++);
      if (h01(n, 1, salt) < gw) weeds(prop, a[0] + 0.3 + h01(n, 2, s) * (w - 0.6), a[4], h01(n, 3, s) < 0.5 ? a[2] + 0.25 : a[5] - 0.25, 0.8, s);
      if (a[4] - a[1] > 2 && h01(n, 4, salt) < gw * 0.9) { const side = h01(n, 5, s) < 0.5; ivy(prop, side ? a[0] - 0.02 : (a[0] + a[3]) / 2, a[4] - 0.1, side ? (a[2] + a[5]) / 2 : a[2] - 0.02, side ? [-1, 0] : [0, -1], Math.min(a[4] - a[1], 2 + h01(n, 6, s) * 4), s); }
    }
  }

  // a mast in Ruin: snapped part way up, its top and boom lying across the deck, the rigging gone
  function broken(p, r) {
    const m = p.parts && p.parts[0];
    if (!m || m.k !== 'pole' || m.r !== 0.09 || m.a[1] !== 0 || m.b[0] !== 0) return p;
    const h = m.b[1], s = h * r.range(0.3, 0.55), a = r.range(0, 6.283), l = h - s, dx = Math.cos(a) * l * 0.95, dz = Math.sin(a) * l * 0.95;
    return Object.assign({}, p, { parts: [{ k: 'pole', a: [0, 0, 0], b: [0.03, s, 0], r: 0.09, m: 'iron' }, { k: 'pole', a: [Math.cos(a) * 0.3, 0.15, Math.sin(a) * 0.3], b: [dx, -0.2 + r.range(0, 0.6), dz], r: 0.08, m: 'iron' }] });
  }
  // hulks gone down beside the line, solid: a hull on its side, its deck a slope rising away from the line out of the
  // water (slab, so nothing stands on it), a stump of funnel on its high side; put through the zone's mask and zcheck
  function wrecks(ctx, r) {
    const tops = ctx.route.parts.filter((p) => p.kind === 'move' && p.m.landing.y < 7), w0 = ctx.water || 0, hull = PA.cell ? PA.cell('plate', 5) : 4, rust = PA.cell ? PA.cell('iron', 3) : 4;
    for (let n = 1; n < tops.length; n += 5 + r.int(0, 1)) {
      const p = tops[n], L = p.m.landing, F = p.F || p.m.F, side = r.sign(), off = sn((L.w || 4) / 2 + r.range(10, 14)), len = sn(r.range(6, 9)), w = 4, s0 = sn((L.s0 + L.s1) / 2 - len / 2), lift = r.range(0.75, 1.25);
      const n2 = [-side * F.n[0], -side * F.n[1]];
      for (let k = 0; k < w; k++) {
        const t0 = (L.t || 0) + side * (off + k), q = F.at(s0, t0), e = F.at(s0 + len - (k > 2 ? (k - 2) : 0), t0 + side), y = qy(w0 + lift + k);
        const a = [sn(Math.min(q[0], e[0])), w0 - 4, sn(Math.min(q[1], e[1])), sn(Math.max(q[0], e[0])), y, sn(Math.max(q[1], e[1]))];
        if (a[3] - a[0] < XZ || a[5] - a[2] < XZ) continue;
        ctx.put(a, k === 0 || k === 2 ? rust : hull, n2);
      }
      if (r.next() < 0.6) { const q = F.at(s0 + 2, (L.t || 0) + side * (off + w - 1.5)), x = sn(q[0]), z = sn(q[1]); ctx.put([x, qy(w0 + lift + 3), z, x + 1, qy(w0 + lift + 5.5), z + 1], rust, n2); }
    }
  }

  // the Guard's shift bell, down: its frame's crossbar gone, the bell on its side at the frame's foot, cracked up its lip
  function bell(props) {
    const P = props.find((p) => p.parts && p.parts.some((q) => q.m === 'clay'));
    if (!P) return;
    const ups = P.parts.filter((q) => q.k === 'pole' && q.m === 'iron' && q.a[1] === 0), u = ups.length ? [ups[0].a[0], 0, ups[0].a[2]] : [0.7, 0, 0], l = Math.hypot(u[0], u[2]) || 1, v = [-u[2] / l, 0, u[0] / l], parts = ups.slice();
    for (let k = 0; k < 6; k++) { const a = 0.3 + k * 0.12, w = 0.2 + k * 0.05; parts.push({ k: 'rock', a: [v[0] * a - w, 0.42 - w, v[2] * a - w], b: [v[0] * (a + 0.13) + w, 0.42 + w, v[2] * (a + 0.13) + w], m: k & 1 ? 'bronze' : 'clay' }); }
    parts.push({ k: 'sheet', c: [v[0] * 1.05, 0.5, v[2] * 1.05], u: [0, 1, 0], v: [u[0] / l, 0, u[2] / l], hu: 0.3, hv: 0.03, t: 0.02, m: 'char', upright: true });
    P.parts = parts;
  }

  // ------------------------------------------------------------ each mid place's works, come down in its own way
  const CI = (n) => PA.KitIron.cellOf(n), tall = (a) => a[4] - a[1], ring = (cx, cy, cz, R, u, v, m) => { const out = []; for (let k = 0; k < 12; k++) { const a0 = (k / 12) * 6.283, a1 = ((k + 1) / 12) * 6.283, P = (a) => [cx + (u[0] * Math.cos(a) + v[0] * Math.sin(a)) * R, cy + (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * R, cz + (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * R]; out.push({ k: 'pole', a: P(a0), b: P(a1), r: 0.09, m }); } return out; };
  // a sheave wheel down on the ground beside its headgear, half sunk in the weeds, a spoke or two gone
  function wheel(prop, x, y, z, R, s) {
    const parts = ring(0, 0.25, 0, R, [1, 0.12, 0], [0, 0.05, 1], 'iron');
    for (let k = 0; k < 6; k++) if (h01(k, 3, s) < 0.7) { const a = (k / 6) * 6.283; parts.push({ k: 'pole', a: [0, 0.25, 0], b: [Math.cos(a) * R, 0.25 + Math.cos(a) * R * 0.12, Math.sin(a) * R], r: 0.05, m: 'iron' }); }
    prop({ type: 'bits', x, y, z, settle: false, decorHigh: true, parts });
  }
  const DRESS = {
    // the Allotments gone to scrub: hedges grown out and bushed over, the cold frames' glass gone, the terrace walls
    // slumped into heaps of rubble at their feet
    gardens: {
      put(c, a, v, sl, st) {
        if (v === CI('glass')) return;
        if (v === (PA.cell ? PA.cell('turf', 1) : 0) && tall(a) <= 1) { c.put([a[0], a[1], a[2], a[3], a[4] + 0.75, a[5]], v, sl); c.prop({ type: 'tree', veg: 'broadleaf', x: (a[0] + a[3]) / 2, y: a[4], z: (a[2] + a[5]) / 2, s: 0.45 + st.r.range(0, 0.3), decorHigh: true }); return; }
        c.put(a, v, sl);
      },
      after(c, st) {
        for (const p of c.route.parts) for (const b of p.m.boxes) if (b.role === 'wall' && b.kind === 'solid') {
          const a = b.a, alongX = a[3] - a[0] >= a[5] - a[2];
          for (const e of [-1, 1]) for (let u = alongX ? a[0] : a[2]; u < (alongX ? a[3] : a[5]) - 0.5; u += 1) {
            if (st.r.next() < 0.45) continue;
            const h = qy(st.r.range(0.25, 0.75)), d = sn(st.r.range(0.5, 1.5)), q = alongX ? [u, a[1], e < 0 ? a[2] - d : a[5], u + 1, a[1] + h, e < 0 ? a[2] : a[5] + d] : [e < 0 ? a[0] - d : a[3], a[1], u, e < 0 ? a[0] : a[3] + d, a[1] + h, u + 1];
            c.put(q, PA.Ruins.STONE + 3);
          }
        }
        for (let k = 0; k < 10; k++) { const p = c.route.parts[st.r.int(0, c.route.parts.length - 1)], a = p.m.boxes[0] && p.m.boxes[0].a; if (a) c.prop({ type: 'tree', veg: 'broadleaf', x: a[0] - 2 - st.r.range(0, 3), y: a[1], z: a[2] - 2 - st.r.range(0, 3), s: 0.6 + st.r.range(0, 0.5), decorHigh: true }); }
      },
    },
    // the Flume: its trestles leaning, some down, gaps in its trough where lengths have fallen and hang off the next
    chute: {
      put(c, a, v, sl, st) {
        if (v === CI('iron') && tall(a) >= 8) { st.n++; st.leg = a; st.cut = st.n % 4 === 3; st.gap = st.n % 4 === 1; if (st.cut) { c.prop({ type: 'bits', x: a[0] + 0.25, y: a[1] + 6, z: a[2] + 0.25, settle: false, decorHigh: true, parts: [{ k: 'pole', a: [0, 0, 0], b: [st.r.range(-3, 3), tall(a) - 7.5, st.r.range(-3, 3)], r: 0.25, m: 'iron' }] }); return; } c.put(a, v, sl); return; }
        if ((v === CI('plate') || v === CI('rust')) && st.leg && a[1] > st.leg[1] + 8) {
          if (st.cut || st.gap) { if (v === CI('plate') && st.gap) { const L = Math.max(a[3] - a[0], a[5] - a[2]), ax = a[3] - a[0] > a[5] - a[2]; c.prop({ type: 'bits', x: ax ? a[0] : (a[0] + a[3]) / 2, y: a[4], z: ax ? (a[2] + a[5]) / 2 : a[2], settle: false, decorHigh: true, parts: [{ k: 'sheet', c: ax ? [0.4, -L * 0.42, 0] : [0, -L * 0.42, 0.4], u: ax ? [0.2, -0.98, 0] : [0, -0.98, 0.2], v: ax ? [0, 0, 1] : [1, 0, 0], hu: L * 0.45, hv: 0.6, t: 0.2, m: 'dark' }] }); } return; }
          if (st.r.next() < 0.3) return;
        }
        c.put(a, v, sl);
      },
      after(c, st) {
        for (const p of c.route.crux) { const L = p.m.landing, F = p.F || p.m.F, [x, z] = F.at(L.s1 + 0.5, (L.t || 0) + (L.w || 2) / 2 + 0.6); c.prop({ type: 'bits', x, y: L.y - 0.4, z, settle: false, decorHigh: true, parts: [{ k: 'sheet', c: [F.d[0] * 0.6, -1.3, F.d[1] * 0.6], u: [F.d[0] * 0.35, -0.94, F.d[1] * 0.35], v: [F.n[0], 0, F.n[1]], hu: 1.5, hv: 0.55, t: 0.12, m: 'dark' }, { k: 'pole', a: [0, 0.2, 0], b: [F.d[0] * 0.2, -0.4, F.d[1] * 0.2], r: 0.03, m: 'iron' }] }); }
        void st;
      },
    },
    // the Rifts' headgear: its yellow gone to rust, the sheave wheel down in the weeds at its foot
    rifts: {
      put(c, a, v, sl, st) {
        if (v === CI('black') && Math.abs(tall(a) - 2.25) < 0.01) { wheel((p) => c.prop(p), a[3] + 2, st.foot === undefined ? a[1] - 14 : st.foot, a[5] + 1.5, 1.2, st.r.int(0, 1e6)); return; }
        if (v === CI('yellow')) { if (st.foot === undefined && tall(a) > 8) st.foot = a[1] + 6; c.put(a, CI('rust'), sl); return; }
        c.put(a, v, sl);
      },
    },
  };

  // the Gauge's column cracked: a dark split wandering up it, its head broken off at one corner, the piece at its foot
  function crack(G) {
    const col = G.inst.boxes.filter((b) => b.role === 'gauge'), top = Math.max(...col.map((b) => b.a[4])), dark = PA.cell ? PA.cell('iron', 6) : 4, out = [];
    let u = 0;
    for (const b of G.inst.boxes) {
      if (b.role !== 'gauge' || b.a[3] - b.a[0] < 2 - 1e-6) { out.push(b); continue; }
      const a = b.a, y = a[1] - G.y;
      if (a[1] >= top - 1.5 && a[1] < top) { out.push(Object.assign({}, b, { a: [a[0], a[1], a[2], a[3] - 1, a[4], a[5]] }), Object.assign({}, b, { a: [a[3] - 1, a[1], a[2] + 1, a[3], a[4], a[5]] })); continue; }
      if (y < 1.5) { out.push(b); continue; }
      u = Math.max(0, Math.min(3, u + (PA.hashInt(Math.round(y * 2), 0x6a0) % 3) - 1));
      const x = a[0] + u * 0.5;
      if (x > a[0]) out.push(Object.assign({}, b, { a: [a[0], a[1], a[2], x, a[4], a[5]] }));
      out.push(Object.assign({}, b, { a: [x, a[1], a[2], x + 0.5, a[4], a[2] + 1], v: dark }), Object.assign({}, b, { a: [x, a[1], a[2] + 1, x + 0.5, a[4], a[5]] }));
      if (x + 0.5 < a[3]) out.push(Object.assign({}, b, { a: [x + 0.5, a[1], a[2], a[3], a[4], a[5]] }));
    }
    G.inst.boxes = out;
    G.props.push({ type: 'bits', x: G.o[0] + 2.2, y: G.y, z: G.o[1] + 1.6, settle: false, parts: [{ k: 'rock', a: [-0.5, 0, -0.5], b: [0.5, 0.9, 0.5], m: 'dark' }, { k: 'rock', a: [0.4, 0, 0.2], b: [0.9, 0.4, 0.7], m: 'dark' }] });
    return G;
  }

  // ------------------------------------------------------------ an Iron zone kit, in Ruin
  const wrapped = new WeakMap();
  function wrap(K, place) {
    if (!K || K.greybox) return K;
    if (wrapped.has(K)) return wrapped.get(K);
    const g = GROW[place], P = g ? g.slice(0, 4) : PROF.cells, green = g ? g[4] : 0.45;
    const objects = {};
    for (const [k, T] of Object.entries(K.objects || {})) objects[k] = Object.assign({}, T, { claims: (lane, i, r) => { const c = T.claims(lane, i, r); return c && Object.assign({}, c, { build: (x) => { const o = c.build(x), g = new PA.RNG(x.seed); return Object.assign({}, o, { props: (o.props || []).map(quiet).filter(Boolean).map((p) => broken(p, g)) }); } }); } });
    const R = {
      objects, weight: K.weight,
      ruin: (cells, id, seed) => decay(cells, PA.hashInt(seed >>> 0, PA.hashStr(id || 'dress')), P),
      dress: (ctx) => {
        const D = DRESS[place] || {}, st = { n: 0, r: new PA.RNG(ctx.r.int(0, 0x7fffffff)) }, c = Object.assign({}, ctx, { prop: (p) => { const q = quiet(p); if (q) ctx.prop(q); } });
        if (D.put) { const c0 = Object.assign({}, c); c.put = (a, v, sl) => D.put(c0, a, v, sl, st); }
        if (K.dress) K.dress(c);
        if (D.after) D.after(c, st);
        if (ctx.water !== null && ctx.water !== undefined && Object.keys(K.objects || {}).length) wrecks(c, st.r);
        overgrow(c.prop, ctx.route, ctx.r.int(0, 0x7fffffff), green);
      },
    };
    wrapped.set(K, R);
    return R;
  }
  // the sea's zones in Ruin, once skinned as the Iron ones are: their hulls streaked with rust, their lamps out
  function reskin(res) {
    const r = new PA.RNG(PA.hashInt(res.seed, PA.hashStr(res.spec.id) ^ 0x2a7)), rust = PA.cell ? PA.cell('iron', 3) : 4;
    for (const b of res.inst.boxes) {
      if (b.layer !== 'route' || b.kind === 'thin' || !b.bands) continue;
      for (let y = b.a[1] + r.range(0.5, 2); y < b.a[4] - 0.75; y += r.range(1, 3)) b.bands.push([qy(y), qy(y) + YL, rust]);
    }
    for (const b of res.inst.boxes) if (b.layer === 'route' && b.kind !== 'thin' && b.bands && r.next() < 0.55) b.bands.push([b.a[4] - YL, b.a[4], MOSS()]);
    res.props = res.props.map(quiet).filter(Boolean).map((p) => broken(p, r));
    overgrow((p) => res.props.push(p), res.route, r.int(0, 0x7fffffff));
    if (res.spec.id === 'guard') bell(res.props);
    return res;
  }

  const KitRuin = Object.assign({}, PA.KitIron, { build, anchor, ruin, decay, cutAt, bell, wheel, crack, wrap, reskin, quiet, weeds, ivy, overgrow, vn, PROF, profOf });
  PA.KitRuin = KitRuin;
  // the kit an era builds its objects from
  PA.kitOf = (era) => (era === 'R' ? KitRuin : PA.KitIron);
})(typeof globalThis !== 'undefined' ? globalThis : this);
