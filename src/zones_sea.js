// zones_sea.js — the Iron sea (design v4 §8.2): Pier Head, the Long Line, the Guard, Crane Basin, the Graving Docks and
// Fish Quay, laid on the shore frame (s in toward the quay's face, t across), each zone a place spec with a derivation
// of its own, embedded and proven by zones.js, generated a slice at a time in the order a climber meets them. Pure.
(function (root) {
  'use strict';
  const PA = root.PA, Zs = PA.Zones, KI = PA.KitIron;
  const E = (v, band) => ({ k: 'e', v, band: band || 'easy' });
  const q2 = (v) => Math.round(v * 2) / 2, qy = (v) => Math.round(v * 4) / 4;
  // the first of a list of fixed derivations that embeds (a place's canonical instance)
  const fixedAny = (spec, inputs, lists) => { for (const ns of lists) { try { return Zs.fixed(spec, inputs, ns); } catch (e) { if (root.SEADBG) console.log(e.message); } } throw new Error('zones_sea: no canonical instance for ' + spec.id); };
  const RO = () => ({ k: 'e', v: 'Ro', band: 'easy' });
  const shuffleArr = (r, a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pickW = (r, W) => { let s = 0; for (const k in W) s += W[k]; let u = r.next() * s; for (const k in W) if ((u -= W[k]) < 0) return k; return Object.keys(W)[0]; };
  // where things stand along the frame: the pier head's back, the Guard's approach, the quay's face; the quay's top
  const AT = { pier: -252, guard: -124, approach: 3, quay: -6, quayTop: 2.25, water: 0 };

  // ------------------------------------------------------------------ the Long Line
  // legs of four to seven moves between moored hulls, straight in along the line; one leg parts into the hatch line
  // (long jumps over hatch covers) and the chain line (a monkey along a mooring chain, then a hop); one holds the
  // punishing crux, a hard move with a patch before it; the last ends on the Guard's approach
  const LINE_W = { H: 0.3, LJ: 0.3, V: 0.15, C: 0.1, Hd: 0.1 }, DY = { H: 0, LJ: -0.9, V: 1, C: 2.1, Ba: 0 };
  function chain(r, n, est) {
    const out = [];
    let prev = null;
    est = est || 0;
    for (let k = 0; k < n; k++) {
      let v = prev === 'V' ? 'H' : est < -0.6 ? r.pick(['C', 'V', 'V']) : pickW(r, est > 1.2 ? { H: 0.3, LJ: 0.4 } : LINE_W);
      if (v === 'Hd') v = 'H';
      est += DY[v];
      out.push(E(v, r.next() < 0.7 ? 'easy' : 'mid'));
      prev = v;
    }
    return out;
  }
  function legSpec(leg) {
    const s = {
      id: 'line.' + leg.i, place: 'line', tier: 'sea', catch: 'water', gen: 'line', difficulty: 1, keepRest: true, kit: seaKit, sides: true,
      crux: leg.crux ? { type: 'P', options: leg.cruxOpts, count: 1 } : { type: 'P', options: [], count: 0 },
      grammar: { turn: 0, sep: 12 }, time: [8, 150], rest: false,
      derive: (r) => {
        const n = leg.n ? Math.max(1, leg.n + r.int(-1, 1) - (leg.split ? 2 : 0) - (leg.crux ? 1 : 0)) : leg.split ? r.int(2, 4) : leg.crux ? r.int(3, 5) : r.int(4, 6), nodes = chain(r, n);
        if (leg.split) {
          const at = r.int(Math.min(1, nodes.length), nodes.length), hatch = Array.from({ length: r.int(2, 3) }, () => E('LJ', 'mid')), lines = [E('Ba', 'easy'), E('H', 'mid')];
          nodes.splice(at, 0, { k: 'split', arms: r.next() < 0.5 ? [hatch, lines] : [lines, hatch] });
        }
        if (leg.crux) {
          const v = r.pick(leg.cruxOpts), at = r.int(Math.min(1, nodes.length), nodes.length);
          nodes.splice(at, 0, { k: 'commit' }, { k: 'crux', v, band: r.next() < 0.5 ? 'mid' : 'hard' });
          if (v === 'Ba') nodes.splice(at + 2, 0, E('H'));
        }
        if (leg.n) nodes.push({ k: 'fill', min: 14 });
        return nodes;
      },
    };
    s.canonical = (inputs) => {
      const n = leg.n || 5, lists = [];
      for (const base of [['H', 'C', 'LJ', 'H', 'V', 'LJ'], ['LJ', 'H', 'V', 'H', 'LJ', 'H'], ['H', 'LJ', 'H', 'H']]) for (const m of [n, n - 1, n + 1, n - 2, n + 2, n - 3, n + 3, n + 4]) if (m >= 1) lists.push(Array.from({ length: m }, (_, k) => E(base[k % base.length])).concat(leg.crux ? [{ k: 'commit' }, { k: 'crux', v: 'LJ', band: 'mid' }, E('H')] : [], leg.n ? [{ k: 'fill', min: 14 }] : []));
      return fixedAny(s, inputs, lists);
    };
    return s;
  }

  // ------------------------------------------------------------------ the Guard
  // a hulk moored across the end of the line, its deck a climb up from the approach: up its welded rungs, a kick onto
  // its deckhouse, or a catch and a catch up its sides; the deck a rest the sea's ways leave from
  function guardSpec() {
    const s = {
      id: 'guard', place: 'guard', tier: 'sea', catch: 'water', gen: 'hub', difficulty: 1, keepRest: true, kit: seaKit, sides: true, crux: { type: 'P', options: [], count: 0 },
      grammar: { turn: 0 }, time: [3, 90], rest: false,
      derive: (r) => r.pick([[E('K', 'easy')], [E('C'), E('C')], [E('F', 'easy')]]),
    };
    s.canonical = (inputs) => Zs.fixed(s, inputs, [E('C'), E('C')]);
    return s;
  }

  // ------------------------------------------------------------------ the sea's options
  // Each leaves the Guard's deck sideways by a way down of its own, turns in toward the quay, climbs a face out of
  // reach of the water, crosses its crux high over the sea, and comes down to the quay. side: which way off the deck.
  //   Crane Basin: hops down onto the Ship's deck; low moves among moored hulls, parting round a stack (a catch) or
  //   along a derrick (a monkey); up the crane tower; the crux off the jib (a long jump, a throw along the trolley
  //   rails, or a run along the Ship's funnel plating); down the Ship's tiers and onto the quay.
  //   The Graving Docks: a drop onto the floating dock's deck; a crawl under the hull between keel blocks or a monkey
  //   along the staging; up the wing wall's rungs; a long jump between the wing walls' ends over the dock's deck; down
  //   the far wing and onto the quay.
  const OPT = {
    crane: { after: [1, 3, 0, 2], high: 15.5, low: [1.5, 11.5], lowEnd: [4.5, 10.25], first: (r) => E(r && r.next() < 0.4 ? 'LJ' : 'H', 'mid'), cruxOpts: ['LJ'], W: { H: 3, LJ: 4, C: 1, V: 1, K: 0.5 }, arms: [[E('C'), E('H')], [E('Ba'), E('C')], [E('K'), E('LJ', 'mid'), E('H')], [E('H'), E('C'), E('H', 'mid')], [E('V'), E('H'), E('C')]] },
    graving: { lift: true, after: [1, 3, 0, 2], high: 14.5, low: [0.75, 10], lowEnd: [4.5, 9.25], first: () => ({ k: 'e', v: 'Ro', band: 'easy' }), cruxOpts: ['Ro'], W: { H: 3, LJ: 2, V: 2, C: 2, Cr: 1 }, arms: [[E('Cr'), E('C')], [E('Ba'), E('C')], [E('V'), E('H'), E('C')], [E('C'), E('Cr'), E('H')]] },
  };
  function optSpec(place, side, cruxOpts) {
    const O = OPT[place], opts = (cruxOpts || O.cruxOpts).filter((v) => O.cruxOpts.includes(v));
    const s = {
      id: place, place, tier: 'sea', catch: 'water', gen: 'yard', difficulty: 2, keepRest: true, commitSame: true, kit: seaKit, sides: true, high: O.high, low: O.low, lowEnd: O.lowEnd,
      crux: { type: 'L', options: opts.length ? opts : O.cruxOpts, count: 1 }, grammar: { turn: 0, sep: 11 }, time: [30, 300], rest: false,
      derive: (r) => {
        const lowE = (n) => Array.from({ length: n }, () => E(pickW(r, O.W), r.next() < 0.6 ? 'easy' : 'mid'));
        const fix = (ns) => { for (let k = 1; k < ns.length; k++) if (ns[k - 1].v === 'V' && ns[k].k === 'e' && ns[k].v !== 'H') ns[k] = E('H'); return ns; };
        const pair = shuffleArr(r, O.arms.map((_, i) => i)).slice(0, 2), arms = pair.map((i) => JSON.parse(JSON.stringify(O.arms[i])));
        const v = r.pick(s.crux.options), wr = v === 'WR' ? [E('WR', 'easy')] : [], split = { k: 'split', arms }, mid = lowE(r.int(O.after[0], O.after[1]));
        const before = lowE(r.int(1, 2)), tail = v === 'Ro' ? [{ k: 'turn', side: -side }] : [E('C'), ...r.pick([[RO(), RO()], [RO(), E('H', 'mid'), RO()], [RO(), E('LJ', 'mid'), RO()]])];
        return fix([O.first(r), ...(O.lift ? [E('C')] : []), ...before.slice(O.lift ? 1 : 0), { k: 'turn', side: -side }, ...mid, split, ...(r.next() < 0.3 ? [{ k: 'rest' }] : []), ...lowE(r.int(O.after[2], O.after[3])), ...(r.next() < 0.4 ? [{ k: 'rest' }] : []), ...wr, { k: 'climb' }, ...(v === 'Ro' ? [{ k: 'turn', side }] : []), { k: 'commit' }, { k: 'crux', v, band: 'hard', len: v === 'Ro' ? 10 : undefined }, ...tail, { k: 'fill', min: 12 }]);
      },
    };
    s.canonical = (inputs) => {
      const lists = [];
      for (const j of [1, 2, 0, 3]) for (const i of [1, 2, 0, 3]) lists.push([O.first(), ...Array.from({ length: i }, () => E('H')), { k: 'turn', side: -side }, E('C'), E('V'), E('H'), ...Array.from({ length: j }, () => E('H')), { k: 'rest' }, { k: 'climb' }, { k: 'commit' }, { k: 'crux', v: 'LJ', band: 'hard' }, E('C'), { k: 'e', v: 'Ro', band: 'easy' }, { k: 'e', v: 'Ro', band: 'easy' }, { k: 'fill', min: 12 }]);
      return fixedAny(s, inputs, lists);
    };
    return s;
  }

  // ------------------------------------------------------------------ the anchors
  // the landmark object each option is announced by, standing beyond its route at the basin's outer side: a hammerhead
  // crane over Crane Basin, the floating dock with its flood-light towers over the Graving Docks
  const ANCHOR = {
    crane: { kind: 'hammerhead', cls: 'arm-horizontal', s: -44, t: 50, P: (r) => ({ H: qy(r.range(20, 24)), J: q2(r.range(18, 24)) }) },
    graving: { kind: 'floatdock', cls: 'wide-low', s: -58, t: 56, P: () => ({ L: 34, W: 16, wh: 10, ship: true }) },
  };
  // an object's solids: its cells on a grid of a metre, runs up each column merged along x, the biggest 44 (for the
  // far layer: thin chords and truss posts count as the metre they stand in)
  function solidsOf(o, Fo) {
    const occ = new Map(), mat = { stone: 'soot', oxide: 'plate', brick: 'brick', yellow: 'plate' };
    for (const b of o.boxes) {
      if (b.k !== 'c' || b.y1 <= 0) continue;
      const R = Fo.rect(b.s0, b.s1, b.t0, b.t1);
      for (let x = Math.floor(R.x0); x < Math.ceil(R.x1); x++) for (let z = Math.floor(R.z0); z < Math.ceil(R.z1); z++) for (let y = Math.max(0, Math.floor(Fo.y + b.y0)); y < Math.ceil(Fo.y + b.y1); y++) occ.set(x + ',' + z + ',' + y, mat[b.m] || 'iron');
    }
    const cols = new Map();
    for (const [k, m] of occ) { const [x, z, y] = k.split(',').map(Number), c = x + ',' + z; if (!cols.has(c)) cols.set(c, []); cols.get(c).push([y, m]); }
    const runs = new Map();
    for (const [c, ys] of cols) {
      ys.sort((a, b) => a[0] - b[0]);
      const [x, z] = c.split(',').map(Number);
      for (let n = 0; n < ys.length;) { let e = n; while (e + 1 < ys.length && ys[e + 1][0] === ys[e][0] + 1) e++; const key = z + ',' + ys[n][0] + ',' + (ys[e][0] + 1); if (!runs.has(key)) runs.set(key, []); runs.get(key).push([x, ys[n][1]]); n = e + 1; }
    }
    const out = [];
    for (const [key, xs] of runs) {
      const [z, y0, y1] = key.split(',').map(Number);
      xs.sort((a, b) => a[0] - b[0]);
      for (let n = 0; n < xs.length;) { let e = n; while (e + 1 < xs.length && xs[e + 1][0] === xs[e][0] + 1 && (xs[e + 1][0] & 15) !== 0) e++; out.push({ a: [xs[n][0], y0, z, xs[e][0] + 1, y1, z + 1], m: xs[n][1], tone: 0 }); n = e + 1; }
    }
    const vol = (q) => (q.a[3] - q.a[0]) * (q.a[4] - q.a[1]) * (q.a[5] - q.a[2]);
    return out.sort((a, b) => vol(b) - vol(a)).slice(0, 44);
  }

  // ------------------------------------------------------------------ the Iron skin
  // What each top of a sea zone is in the Iron era. Every top a jump lands on is a vessel moored in the line (a lighter,
  // a pontoon, a coaster), and every top a face climbs to is part of the one it rose from: a hatch coaming, a deckhouse,
  // a forecastle; up out of the sea's reach, the crane's tower and jib in Crane Basin, the floating dock's wing walls
  // in the Graving Docks. Hulls are plate to the water and dark under it, with a boot-top at the waterline and a
  // rubbing band under the deck; decks are plate, superstructure pale with a band of windows. Masts, derricks, stays and
  // mooring lines stand on the decks to be seen (high, or thin and off the way), and a lamp on a post marks every way
  // out of the sea. Paint and props only: the route's boxes are as zcheck proved them.
  const HULLS = ['black', 'plate', 'oxide', 'black', 'rust'];
  const seaKit = () => ({ objects: {}, dress() {} });
  function skin(res, place) {
    const C = KI.cellOf, parts = res.route.parts, byId = new Map(parts.map((p) => [p.id, p])), r = new PA.RNG(PA.hashInt(res.seed, PA.hashStr(res.spec.id) ^ 0x5c1));
    const vessel = new Map(), lanes = new Map();
    let nv = 0;
    for (const p of parts) {
      if (p.kind === 'exit') continue;
      const prev = lanes.get(p.lane), gap = p.kind === 'move' && PA.Grammar.isGap(p.v) || p.v === 'Ro' || prev === undefined || p.role === 'meet' || p.role === 'part';
      const v = gap ? { n: nv++, hull: HULLS[r.int(0, HULLS.length - 1)], mast: r.next() < 0.6, parts: [] } : prev;
      v.parts.push(p); vessel.set(p.id, v); lanes.set(p.lane, v);
    }
    const climbAt = parts.findIndex((p) => p.climb), high = (p) => climbAt >= 0 && parts.indexOf(p) >= climbAt && p.kind !== 'exit' && p.m.landing.y > 9;
    const what = (p) => {
      if (high(p)) return place === 'graving' ? (p.crux && p.v === 'Ro' ? 'floor' : 'wing') : p.climb ? 'tower' : 'jib';
      if (place === 'graving' && p.v === 'Ro' && p.crux) return 'floor';
      if (p.kind === 'move' && (p.v === 'C' || p.v === 'K' || p.v === 'F')) return 'house';
      if (p.kind === 'move' && p.v === 'V') return 'hatch';
      if (p.m.landing.y <= 1.75) return 'pontoon';
      return 'hull';
    };
    for (const b of res.inst.boxes) {
      if (b.layer !== 'route' || b.kind === 'thin') continue;
      const p = byId.get(b.src);
      if (!p || p.kind === 'exit') { if (p && p.kind === 'exit') { b.v = C('oxide'); b.bands = [[b.a[4] - 0.25, b.a[4], C('pale')]]; } continue; }
      const y = b.a[4], k = what(p), hull = (vessel.get(p.id) || { hull: 'black' }).hull;
      if (k === 'hull') { b.v = C(hull); b.bands = [[-9, 0, C('rust')], [0, 0.5, C('oxblood')], [y - 0.75, y - 0.5, C(hull === 'black' ? 'oxide' : 'black')], [y - 0.25, y, C('deck')]]; }
      else if (k === 'pontoon') { b.v = C('oxide'); b.bands = [[-9, 0, C('rust')], [y - 0.25, y, C('deck')]]; }
      else if (k === 'hatch') { b.v = C(hull); b.bands = [[-9, 0, C('rust')], [0, 0.5, C('oxblood')], [y - 1.25, y - 0.25, C('oxide')], [y - 0.25, y, C('deck')]]; }
      else if (k === 'house') { b.v = C(hull); b.bands = [[-9, 0, C('rust')], [0, 0.5, C('oxblood')], [y - 2.5, y, C('pale')], [y - 1.5, y - 1, C('glass')], [y - 0.25, y, C('deck')]]; }
      else if (k === 'tower') { b.v = C('black'); b.bands = [[-9, 1, C('stone')]]; for (let g = 3; g < y - 0.5; g += 2.5) b.bands.push([g, g + 0.5, C('yellow')]); b.bands.push([y - 0.5, y, C('yellow')]); b.edges = [1, C('yellow')]; }
      else if (k === 'jib') { b.v = C('black'); b.bands = [[-9, 1, C('stone')], [y - 1, y, C('yellow')]]; for (let g = 3; g < y - 1.5; g += 2.5) b.bands.push([g, g + 0.5, C('yellow')]); b.edges = [1, C('yellow')]; }
      else if (k === 'wing') { b.v = C('oxide'); b.bands = [[-9, 0.5, C('black')], [y - 0.5, y, C('black')]]; }
      else if (k === 'floor') { b.v = C('stone'); b.bands = [[y - 0.25, y, C('soot')]]; }
    }
    // the props: a mast on most hulls (its head out of reach), mooring lines off the ends, a lamp at every way out
    const props = [], pole = (a, q, rad, m) => ({ k: 'pole', a, b: q, r: rad, m });
    for (const v of new Set(vessel.values())) {
      const p = v.parts.find((q) => q.kind === 'move' || q.role === 'rest' || q.role === 'in') || v.parts[0], L = p.m.landing, F = p.F || p.m.F, y = L.y;
      if (y > 7 || (L.s1 - L.s0) < 4) continue;
      const side = r.sign(), t = side * ((L.w || 2) / 2 - 0.35), [x, z] = F.at(L.s1 - 1, (L.t || 0) + t);
      if (v.mast) {
        const h = r.range(6, 9), [bx, bz] = F.at(L.s1 - 4.5, (L.t || 0) + t * 0.2), [sx, sz] = F.at(L.s0 + 0.5, (L.t || 0) + t);
        props.push({ type: 'bits', x, y, z, settle: false, parts: [pole([0, 0, 0], [0, h, 0], 0.09, 'iron'), pole([0, h - 1.2, 0], [bx - x, 3.2, bz - z], 0.06, 'yellow'), pole([0, h - 0.1, 0], [sx - x, 0.1, sz - z], 0.015, 'rope'), pole([0, h - 0.1, 0], [bx - x, 3.25, bz - z], 0.015, 'rope')] });
        props.push({ type: 'lamp', x, y: y + h + 0.2, z, chain: 0.1, s: 0.7, light: 'riding' });
      }
      const [mx, mz] = F.at(L.s0 + 0.3, (L.t || 0) - side * ((L.w || 2) / 2)), [wx, wz] = F.at(L.s0 + 1.5, (L.t || 0) - side * ((L.w || 2) / 2 + 2.5));
      props.push({ type: 'bits', x: mx, y, z: mz, settle: false, parts: [pole([0, -0.1, 0], [wx - mx, -y, wz - mz], 0.03, 'rope')] });
    }
    // diagonal bracing up the sides of a crane's tower (not the face the holds are on)
    for (const p of parts) {
      if (p.kind !== 'move' || !p.climb || place !== 'crane') continue;
      const L = p.m.landing, F = p.F, y0 = p.m.y0, w = (L.w || 3) / 2 + 0.03, bits = [];
      for (const sd of [-1, 1]) for (let y = Math.max(1, y0); y < L.y - 1; y += 2.5) { const [ax, az] = F.at(0.3, sd * w), [bx, bz] = F.at(L.s1 - 0.3, sd * w), k = Math.round(y / 2.5) % 2; bits.push(pole([k ? ax : bx, y, k ? az : bz], [k ? bx : ax, Math.min(L.y - 0.5, y + 2.5), k ? bz : az], 0.05, 'iron')); }
      const [ox, oz] = F.at(0, 0);
      props.push({ type: 'bits', x: ox, y: 0, z: oz, settle: false, parts: bits.map((q) => ({ k: 'pole', a: [q.a[0] - ox, q.a[1], q.a[2] - oz], b: [q.b[0] - ox, q.b[1], q.b[2] - oz], r: q.r, m: q.m })) });
    }
    for (const x of res.inst.exits) {
      if (x.kind !== 'ladder') continue;
      const cx = (x.a[0] + x.a[3]) / 2, cz = (x.a[2] + x.a[5]) / 2, top = x.a[4];
      props.push({ type: 'bits', x: cx, y: top, z: cz, settle: false, parts: [{ k: 'box', a: [-0.18, -1.6, -0.18], b: [0.18, -0.2, 0.18], m: 'bone' }] });
      props.push({ type: 'lamp', x: cx, y: top - 0.15, z: cz, chain: 0.05, s: 0.45, light: 'riding' });
    }
    res.props = (res.props || []).concat(props);
    return res;
  }

  // ------------------------------------------------------------------ the sea
  // F: the shore frame ({ at(s, t), a, b, s(x, z), t(x, z) }); opts: { era, mirror, options: [{ place, side }], cruxes:
  // { place: [verbs] } }
  class Sea {
    constructor(F, seed, opts) {
      opts = opts || {};
      this.F = F; this.seed = seed >>> 0; this.era = opts.era || 'I';
      const r = new PA.RNG(PA.hashInt(seed, 0x5ea)), m = opts.mirror || (r.next() < 0.5 ? 1 : -1);
      this.options = opts.options || [{ place: 'crane', side: -m }, { place: 'graving', side: m }];
      this.cruxes = opts.cruxes || {};
      this.lineCrux = this.cruxes.line || ['H', 'LJ', 'Ba'];
      this.legs = []; this.zones = {}; this.done = false; this.it = null;
      // the crux and the split in legs of their own (the crux never the first)
      this.cruxLeg = 9; this.splitLeg = r.pick([0, 9]);
      // the anchors: where they stand and what they are
      this.anchors = this.options.map((o) => {
        const A = ANCHOR[o.place], ar = new PA.RNG(PA.hashInt(seed, PA.hashStr(o.place) ^ 0xa1c)), [x, z] = F.at(A.s, o.side * A.t);
        const a = [F.a[0], F.a[1]], obj = KI.build(A.kind, PA.hashInt(seed, 0xa2 + PA.hashStr(o.place)), A.P(ar)), bb = obj.bbox;
        const [ox, oz] = F.at(A.s - (bb.s0 + bb.s1) / 2, o.side * A.t - (bb.t0 + bb.t1) / 2);
        const Fo = KI.frame(ox, oz, 0, a);
        return { place: o.place, side: o.side, kind: A.kind, cls: A.cls, obj, F: Fo, x, z, solids: solidsOf(obj, Fo) };
      });
    }
    dress(res, spec, inputs) { res.args = [spec, inputs]; return this.era === 'I' ? skin(res, res.spec.place) : res; }
    dir(sign) { return [sign * this.F.a[0], sign * this.F.a[1]]; }
    across(sign) { return [sign * this.F.b[0], sign * this.F.b[1]]; }
    get pierStart() { const [x, z] = this.F.at(AT.pier + 2, 0); return { x, z, y: 2.5 }; }

    // the whole sea, a slice at a time, in the order it is met
    *gen() {
      if (!this.zones.guard) yield* this.guard();
      yield* this.line();
      for (const o of this.options) yield* this.option(o);
      this.done = true;
    }
    // drive it on for up to ms milliseconds (true when it is done)
    step(ms) {
      const now = () => (root.performance ? root.performance.now() : Date.now()), t0 = now();
      if (!this.it) this.it = this.gen();
      while (!this.done && now() - t0 < ms) this.it.next();
      return this.done;
    }
    finish() { while (!this.step(1e9)); return this; }
    // the Guard alone, at once (its deck is where the sea's fork is seen from)
    hub() { if (!this.zones.guard) { const it = this.guard(); while (!it.next().done); } return this.deck; }
    // where the Guard's deck will be, from its first draw's embedding alone (no proof: quick enough for the
    // constructor; the Guard is drawn once nearly always, and where it is not its deck moves by a metre or two)
    deckAt() {
      if (this.deck) return this.deck;
      const [spec, inputs] = this.guardArgs(), S = Zs.streams(this.seed, spec, 'G', 0), rt = PA.Grammar.embed(PA.Grammar.derive(spec, S.derive), spec, S.embed, new PA.Prims.Grid(), Object.assign({ o: inputs.o, d: inputs.d, y: inputs.y, water: inputs.water, base: inputs.water - 4 }, inputs.embed));
      if (!rt) return this.hub();
      const dk = rt.parts.find((p) => p.role === 'out'), s1 = this.F.s(...dk.m.F.o);
      return { s0: s1 - 8, s1, t0: -4, t1: 4, y: dk.m.y0, c: this.F.at(s1 - 4, 0) };
    }

    *line() {
      const F = this.F, q = F.s.bind(F);
      let o = F.at(AT.pier, 0), y = 2.5, inPad = [5, 5];
      for (let i = 0; ; i++) {
        const left = AT.guard - q(...o), last = left < 95 || i >= 4;
        const leg = { i, crux: i === this.cruxLeg || (last && this.cruxLeg > i), split: i === this.splitLeg || (last && this.splitLeg > i), cruxOpts: this.lineCrux, n: last ? Math.max(1, Math.round((left - inPad[0] - 14) / 11)) : 0 };
        if (leg.crux) this.cruxLeg = i;
        if (leg.split) this.splitLeg = i;
        const outPad = last ? (tu) => { const len = q2(AT.guard - q(...tu.o)); return len >= 4.5 && len <= 20 ? [len, 5] : null; } : (tu, r) => (q(...tu.o) < AT.guard - 60 ? [q2(r.range(5, 7)), 5] : null);
        const inputs = { o, d: this.dir(1), y, water: AT.water, embed: { yRange: [1.5, 5], yEnd: last ? [AT.approach - 0.25, AT.approach + 0.25] : [2, 4.5], inPad, outPad, fillTo: (tu) => AT.guard - q(...tu.o) } };
        const spec = legSpec(leg), res = this.dress(yield* Zs.generate(spec, inputs, { seed: this.seed, era: this.era }), spec, inputs);
        this.legs.push(res);
        const op = res.route.parts.find((p) => p.role === 'out');
        o = F.at(q(...op.m.F.o) - op.len, 0); y = op.m.y0; inPad = [op.len, op.w];
        if (last) break;
      }
      this.approach = { o, y, len: inPad[0] };
    }
    guardArgs() { const inputs = { o: this.F.at(AT.guard - 6, 0), d: this.dir(1), y: AT.approach, water: AT.water, embed: { yRange: [1.5, 9], yEnd: [6, 8.5], inPad: [6, 5], outPad: () => [8, 8] } }; return [guardSpec(), inputs]; }
    *guard() {
      const F = this.F, [spec, inputs] = this.guardArgs(), res = this.dress(yield* Zs.generate(spec, inputs, { seed: this.seed, era: this.era }), spec, inputs);
      this.zones.guard = res;
      const dk = res.route.parts.find((p) => p.role === 'out'), s1 = F.s(...dk.m.F.o);
      this.deck = { s0: s1 - 8, s1, t0: -4, t1: 4, y: dk.m.y0, c: F.at(s1 - 4, 0) };
    }
    *option(o) {
      const D = this.deck, F = this.F, spec = optSpec(o.place, o.side, this.cruxes[o.place]), q = F.s.bind(F), an = this.anchors.find((a) => a.place === o.place);
      const outPad = (tu) => { const len = q2(AT.quay + 4 - q(...tu.o)); return len >= 4.5 && len <= 18 && Math.abs(tu.d[0] - F.a[0]) + Math.abs(tu.d[1] - F.a[1]) < 1e-6 ? [len, 5] : null; };
      const inputs = { o: D.c, d: this.across(o.side), y: D.y, water: AT.water, anchor: { solids: an.solids.map((s) => s.a), boxes: an.solids.map((s) => s.a) }, embed: { yEnd: [AT.quayTop, AT.quayTop], yLow: 1, inPad: [4, 5], outPad, fillTo: (tu) => AT.quay - q(...tu.o) } };
      this.zones[o.place] = this.dress(yield* Zs.generate(spec, inputs, { seed: this.seed, era: this.era }), spec, inputs);
    }
    // every zone made, in order
    all() { return [...this.legs, ...['guard', ...this.options.map((o) => o.place)].map((k) => this.zones[k]).filter(Boolean)]; }
  }

  PA.SeaZones = { AT, LINE_W, skin, seaKit, legSpec, guardSpec, optSpec, solidsOf, Sea, ANCHOR, OPT };
})(typeof globalThis !== 'undefined' ? globalThis : this);
