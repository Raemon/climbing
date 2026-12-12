// kit_ruin.js — the Ruin era: the Iron island after everyone left. The same objects, come down: roofs and upper storeys
// fallen in, hulls holed with rust, moss on whatever faces up, the lamps out but the tended ones, no smoke. Decay takes
// cells from the top of each column down, patch by patch, and never a cell a zone reserves (the mask). Pure.
(function (root) {
  'use strict';
  const PA = root.PA, XZ = 0.5, YL = 0.25;
  const qy = (v) => Math.round(v / YL) * YL;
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
  const GROW = { gardens: [0.55, 0.45, 0.5, 0.85, 0.8], woods: [0.6, 0.5, 0.5, 0.9, 0.8], rifts: [0.45, 0.4, 0.5, 0.4, 0.4], incline: [0.5, 0.5, 0.75, 0.45, 0.5], chute: [0.5, 0.45, 0.5, 0.5, 0.5], lid: [0.3, 0.3, 0.5, 0.2, 0.2] };
  const PROF = { any: [0.4, 0.4, 0.5, 0.35], hull: [0.5, 0.55, 0.75, 0.2], house: [0.85, 0.55, 1.25, 0.5], mark: [0.35, 0.2, 0.5, 0.3], cells: [0.45, 0.45, 0.5, 0.45], none: [0, 0, 0, 0.2] };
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
    return Math.max(qy(bot + YL), qy(top - d));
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
    const cols = new Map();
    for (const b of PA.KitIron.world(o).boxes) {
      if (b.thin || b.extra) continue;
      const key = b.x0 + ',' + b.z0;
      if (!cols.has(key)) cols.set(key, []);
      cols.get(key).push(b);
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
  function anchor(plannerKind, seed, size) { const a = PA.KitIron.anchor(plannerKind, seed, size); a.obj = ruin(a.obj, 'mark'); a.sil = PA.KitIron.silhouette(a.obj); return a; }

  // ------------------------------------------------------------ a layer of cells, come down (claim.js Cells)
  function decay(cells, salt, prof) {
    const P = Array.isArray(prof) ? prof : PROF[prof || 'cells'], cols = new Map();
    for (const [key, e] of cells.c) { const ck = e.i + ',' + e.j; if (!cols.has(ck)) cols.set(ck, []); cols.get(ck).push([key, e]); }
    for (const col of cols.values()) {
      const e0 = col[0][1], x = (e0.i + 0.5) * XZ, z = (e0.j + 0.5) * XZ;
      let kt = -1e9, kb = 1e9;
      for (const [, e] of col) { kt = Math.max(kt, e.k); kb = Math.min(kb, e.k); }
      const cut = cutAt(x, z, kb * YL, (kt + 1) * YL, P, salt);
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
      if (b.kind === 'thin') continue;
      const a = b.a, w = a[3] - a[0], d = a[5] - a[2];
      if (w < 1 || d < 1) continue;
      const s = PA.hashInt(salt, n++);
      if (h01(n, 1, salt) < gw) weeds(prop, a[0] + 0.3 + h01(n, 2, s) * (w - 0.6), a[4], h01(n, 3, s) < 0.5 ? a[2] + 0.25 : a[5] - 0.25, 0.8, s);
      if (a[4] - a[1] > 2 && h01(n, 4, salt) < gw * 0.9) { const side = h01(n, 5, s) < 0.5; ivy(prop, side ? a[0] - 0.02 : (a[0] + a[3]) / 2, a[4] - 0.1, side ? (a[2] + a[5]) / 2 : a[2] - 0.02, side ? [-1, 0] : [0, -1], Math.min(a[4] - a[1], 2 + h01(n, 6, s) * 4), s); }
    }
  }

  // the Guard's shift bell, down off its deckhouse: on its side at the back of the deck, cracked up its lip
  function bell(prop, route, r) {
    const dk = route.parts.find((p) => p.role === 'out');
    if (!dk) return;
    const L = dk.m.landing, F = dk.F || dk.m.F, side = r.sign(), [x, z] = F.at(L.s0 + 1.5, (L.t || 0) + side * ((L.w || 4) / 2 - 1)), u = [F.d[0], 0, F.d[1]], parts = [];
    for (let k = 0; k < 6; k++) { const a = k * 0.16, w = 0.32 + k * 0.07; parts.push({ k: 'rock', a: [u[0] * a - w, w * 0.8 - w, u[2] * a - w], b: [u[0] * (a + 0.17) + w, w * 0.8 + w * 0.6, u[2] * (a + 0.17) + w], m: 'bronze' }); }
    parts.push({ k: 'sheet', c: [u[0] * 0.9, 0.55, u[2] * 0.9], u: [0, 1, 0], v: [-u[2], 0, u[0]], hu: 0.3, hv: 0.03, t: 0.02, m: 'char', upright: true });
    parts.push({ k: 'pole', a: [-u[0] * 0.1, 0.55, -u[2] * 0.1], b: [-u[0] * 0.5, 0.5, -u[2] * 0.5], r: 0.06, m: 'iron' });
    prop({ type: 'bits', x, y: L.y, z, settle: false, decorHigh: true, parts });
  }

  // ------------------------------------------------------------ an Iron zone kit, in Ruin
  const wrapped = new WeakMap();
  function wrap(K, place) {
    if (!K || K.greybox) return K;
    if (wrapped.has(K)) return wrapped.get(K);
    const g = GROW[place], P = g ? g.slice(0, 4) : PROF.cells, green = g ? g[4] : 0.45;
    const R = {
      objects: K.objects || {}, weight: K.weight,
      ruin: (cells, id, seed) => decay(cells, PA.hashInt(seed >>> 0, PA.hashStr(id || 'dress')), P),
      dress: (ctx) => {
        const c = Object.assign({}, ctx, { prop: (p) => { const q = quiet(p); if (q) ctx.prop(q); } });
        if (K.dress) K.dress(c);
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
    res.props = res.props.map(quiet).filter(Boolean);
    overgrow((p) => res.props.push(p), res.route, r.int(0, 0x7fffffff));
    if (res.spec.id === 'guard') bell((p) => res.props.push(p), res.route, r);
    return res;
  }

  const KitRuin = Object.assign({}, PA.KitIron, { build, anchor, ruin, decay, cutAt, bell, wrap, reskin, quiet, weeds, ivy, overgrow, vn, PROF, profOf });
  PA.KitRuin = KitRuin;
  // the kit an era builds its objects from
  PA.kitOf = (era) => (era === 'R' ? KitRuin : PA.KitIron);
})(typeof globalThis !== 'undefined' ? globalThis : this);
