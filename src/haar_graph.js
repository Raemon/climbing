// haar_graph.js — the Haar's web of places for a seed: which places a run draws, how they join, what each must ask of
// the climber (its zone inputs) and the landmarks that announce them (anchors). Once per seed, abstract, era-free. Pure.
(function (root) {
  'use strict';
  const PA = root.PA;

  const VERBS = ['H', 'LJ', 'V', 'C', 'K', 'WR', 'WJ', 'F', 'Ba', 'Dy', 'Lo', 'Ro', 'Sb', 'Cr', 'Sw'];
  const CORE = ['H', 'LJ', 'V', 'C', 'K', 'WR', 'F', 'Ba', 'Cr'], SIG = ['WJ', 'Dy', 'Lo', 'Ro', 'Sb', 'Sw'];
  // zone sequences up the island a run must offer at the least (G2)
  const SEQS = 200;
  // lethal cruxes on every path through each hub segment (L7)
  const STAKES = [1, 2, 2, 3];
  // silhouette classes: [aspect, top, centroid, hollow] (G4.3 compares them axis by axis)
  const SIL = {
    gantry: ['wide', 'flat', 'high', 1], hammer: ['tall', 'flat', 'high', 0], dock: ['wide', 'notch', 'low', 1], fins: ['square', 'jagged', 'mid', 0],
    tower: ['tall', 'point', 'high', 0], jib: ['wide', 'flat', 'high', 1], nave: ['wide', 'point', 'low', 0], arch: ['wide', 'arch', 'low', 1],
    tip: ['square', 'flat', 'mid', 1], mast: ['tall', 'point', 'high', 1], hull: ['wide', 'round', 'low', 0], tank: ['square', 'flat', 'high', 1],
    wheel: ['tall', 'wheel', 'high', 1], line: ['wide', 'flat', 'mid', 1], block: ['square', 'flat', 'mid', 0], deck: ['wide', 'flat', 'low', 1],
    drum: ['square', 'round', 'mid', 1], lamp: ['tall', 'point', 'mid', 0],
  };
  // the shape rule's class of each silhouette at Fish Quay (§6.3.6)
  const SHAPE = { tower: 'tall-thin', nave: 'wide-low', arch: 'wide-low', jib: 'arm' };

  // The pool: every place a run may draw, as a spec (§7.1, abstract: no geometry). seg: the hub segment; tier: 'sea',
  // 0 the town, 1..6; lanes: the sectors it may take; crux: L lethal or P punishing, its verb options (only those its
  // zone builds deadly) and count; time: [min, max] s; diff: [min, max]; needs: the bench it wants, [across, in];
  // anchor: silhouette, size [w, h, d], its object in each era.
  const P = (id, name, seg, tier, gen, lanes, forceable, crux, time, diff, needs, anchor, more) => Object.assign({ id, name, seg, tier, gen, lanes, forceable, crux, time, diff, needs, anchor }, more);
  const L = (options, count) => ({ type: 'L', options, count: count || 1 }), Pc = (options) => ({ type: 'P', options, count: 1 });
  const A = (sil, size, I) => ({ sil, size, kinds: { I, G: 'block' } });
  const POOL = {};
  for (const p of [
    P('line', 'The Long Line', 0, 'sea', 'line', 'C', ['H', 'LJ', 'V', 'C'], Pc(['H', 'LJ', 'Ba']), [180, 300], [1, 1], null, A('lamp', [6, 18, 6], 'lighthouse')),
    P('guard', 'The Guard', 0, 'sea', 'hub', 'C', ['Ba', 'F', 'K'], null, [40, 90], [1, 2], null, null),
    P('container', 'The Container Quay', 0, 'sea', 'yard', 'LCR', ['H', 'V', 'C', 'K', 'WR', 'Cr'], L(['LJ']), [150, 240], [1, 2], null, A('gantry', [30, 24, 12], 'container-gantry')),
    P('crane', 'Crane Basin', 0, 'sea', 'yard', 'LCR', ['LJ', 'C', 'K', 'Ba', 'F', 'WR'], L(['LJ', 'Ba']), [150, 240], [1, 2], null, A('hammer', [30, 38, 6], 'hammerhead')),
    P('graving', 'The Graving Docks', 0, 'sea', 'yard', 'LCR', ['V', 'C', 'K', 'F', 'Ba', 'Lo', 'Cr', 'WR'], L(['Ro']), [150, 240], [1, 2], null, A('dock', [40, 14, 16], 'floating-dock')),
    P('spit', "The Breakers' Yard", 0, 'sea', 'line', 'LCR', ['H', 'WR', 'Ba', 'Cr', 'Sw'], L(['Ba', 'LJ']), [150, 240], [1, 2], null, A('fins', [24, 18, 10], 'half-hulls')),
    P('rooftops', 'Rooftops', 1, 0, 'town', 'C', ['H', 'LJ', 'C', 'K', 'WR', 'F'], L(['LJ', 'H', 'Ba']), [360, 540], [2, 3], null, A('tower', [7, 30, 7], 'clocktower')),
    P('ropewalk', 'Ropewalk & Hoist', 1, 0, 'town', 'LR', ['H', 'V', 'K', 'WR', 'WJ', 'Ba'], L(['Ba', 'H', 'LJ']), [360, 540], [2, 3], null, A('jib', [18, 26, 8], 'iron-headframe')),
    P('chapel', 'Chapel & Cut', 1, 0, 'town', 'LR', ['V', 'C', 'K', 'Lo', 'Cr', 'Ba', 'F'], L(['H', 'Ba', 'LJ']), [360, 540], [2, 3], null, A('nave', [22, 12, 10], 'nave')),
    P('seacave', 'The Sea Cave', 1, 0, 'cave', 'LR', ['C', 'Cr', 'Ba', 'Sw', 'H'], L(['F', 'LJ', 'Ba']), [360, 540], [2, 3], null, A('arch', [16, 10, 6], 'cable-tunnel'), { cave: true }),
    P('scree', 'The Scree', 1, 0, 'walk', 'F', [], null, [600, 720], [1, 1], null, A('tip', [14, 16, 8], 'tip-gantry'), { safe: true }),
    P('quarry', 'The Quarry', 1, 1, 'carve', 'LCR', ['K', 'C', 'WR', 'WJ', 'V', 'H'], L(['Dy', 'LJ', 'H', 'Ba']), [300, 480], [2, 3], [30, 18], A('jib', [16, 18, 8], 'steam-crane')),
    P('overhang', 'The Overhang', 1, 1, 'field', 'LCR', ['Dy', 'Lo', 'Ba', 'F', 'Cr', 'K'], L(['Dy', 'H', 'Ba', 'LJ']), [300, 480], [2, 3], [30, 18], A('mast', [6, 26, 6], 'pylon')),
    P('haulroad', 'The Haul Road', 1, 1, 'line', 'LCR', ['K', 'V', 'Ba', 'Cr', 'WR', 'Sb'], L(['Ba', 'LJ', 'H', 'Dy']), [300, 480], [2, 3], [30, 18], A('hull', [24, 10, 8], 'bogie-hull')),
    P('gardens', 'The Allotments', 2, 2, 'plots', 'LCR', ['V', 'C', 'Cr', 'K', 'H'], L(['LJ', 'H', 'WR']), [300, 420], [3, 4], [30, 18], A('tank', [8, 22, 8], 'water-tower')),
    P('mine', 'The Mine', 2, 2, 'cave', 'LCR', ['Ba', 'C', 'H', 'V', 'Sw', 'Cr', 'WJ', 'WR'], L(['WR', 'WJ']), [300, 420], [3, 4], [30, 18], A('wheel', [10, 24, 8], 'headgear'), { cave: true }),
    P('incline', 'The Incline', 2, 2, 'line', 'LCR', ['V', 'C', 'Ba', 'Dy'], L(['Ba', 'Dy'], 2), [600, 780], [3, 4], [20, 18], A('tower', [6, 32, 6], 'incline'), { span: 2 }),
    P('woods', 'The Sawmill', 2, 3, 'growth', 'LCR', ['Ba', 'Dy', 'F', 'Cr', 'C'], L(['Ba', 'Dy']), [300, 420], [3, 4], [30, 18], A('tower', [5, 34, 5], 'mill-chimney')),
    P('chute', 'The Flume', 2, 3, 'line', 'LCR', ['H', 'C', 'K', 'V', 'Sb'], L(['WR', 'LJ', 'H']), [300, 420], [3, 4], [30, 18], A('line', [30, 12, 4], 'flume')),
    P('lid', 'The Lid Line', 2, 3, 'line', 'LCR', ['H', 'F', 'Ba'], Pc(['H', 'LJ']), [90, 150], [2, 2], [10, 12], null, { lid: true }),
    P('tree', 'The Signal Mast', 3, 4, 'truss', 'LCR', ['F', 'Ba', 'Dy', 'Cr', 'LJ'], L(['LJ', 'Dy', 'Ba']), [240, 360], [4, 4], [60, 24], A('mast', [10, 38, 10], 'lattice')),
    P('organ', 'The Crusher', 3, 4, 'field', 'LCR', ['H', 'C', 'K', 'Cr', 'LJ'], L(['LJ', 'H', 'Ba']), [240, 360], [4, 4], [60, 24], A('block', [18, 16, 14], 'crusher')),
    P('piers', 'The Launch Piers', 3, 4, 'line', 'LCR', ['C', 'H', 'V', 'Ba', 'WR', 'LJ', 'Cr'], L(['WR', 'LJ', 'Ba']), [240, 360], [4, 4], [60, 24], A('deck', [30, 10, 8], 'pier-scaffold')),
    P('ridge', 'The Cable Works', 3, 5, 'carve', 'LCR', ['WJ', 'V', 'LJ', 'Cr', 'WR'], L(['WR', 'Dy', 'F']), [240, 360], [4, 4], [60, 24], A('drum', [12, 12, 8], 'drum')),
    P('tors', 'The Weather Station', 3, 5, 'field', 'LCR', ['H', 'C', 'Cr', 'LJ', 'K'], L(['F', 'LJ', 'H']), [240, 360], [4, 4], [60, 24], A('lamp', [6, 20, 6], 'anemometer')),
    P('sledge', 'The Ballast Stair', 3, 5, 'line', 'LCR', ['C', 'K', 'V', 'Sb', 'F'], L(['F', 'Ba', 'Dy']), [240, 360], [4, 4], [60, 24], A('jib', [20, 18, 6], 'chute-gantry')),
    P('slabs', 'The Survey Tramway', 3, 6, 'line', 'LCR', ['Sb', 'K', 'Ba', 'Lo', 'F', 'LJ'], L(['Ba', 'F', 'LJ']), [240, 360], [4, 4], [60, 24], A('line', [30, 10, 4], 'tramway-trestle')),
    P('ways', 'The Launching Ways', 3, 6, 'line', 'LCR', ['Sb', 'K', 'F', 'LJ', 'WR'], L(['LJ', 'WR', 'H']), [240, 360], [4, 4], [60, 24], A('dock', [24, 10, 10], 'cradles')),
  ]) POOL[p.id] = p;
  const HUBS = { pier: 'Pier Head', quay: 'Fish Quay', fold: 'The Fold', gauge: 'The Gauge', foot: 'Tower Foot' };

  // ------------------------------------------------------------ terrain facts
  // What the planner reads of a TerrainD (§4.5.1): the summit, the start's bearing, the shore frame and the town room,
  // the lips of the stretch cliffs, the lid, and the benches per sector.
  function facts(T) {
    const sh = T.shore, H = T.harbour;
    return {
      summit: { x: T.summit.x, y: T.summit.y, z: T.summit.z }, a0: T.start.a,
      shore: { x: sh.x, z: sh.z, a: sh.a.slice(), room: sh.room, sF: H ? H.sF : Math.max(24, sh.room) },
      start: { x: T.start.x, y: T.start.y, z: T.start.z }, lips: T.lips.slice(), lid: T.lid, cloud: Object.assign({}, T.cloud),
      benches: T.benches.map((row) => { const o = {}; for (const k in row) o[k] = Object.assign({}, row[k]); return o; }),
      hm: heights(T),
    };
  }
  // the ground on an 8 m grid out to 330 m from the summit (for the mid lines' paths)
  const HM = 8, HR = 330;
  function heights(T) {
    const n = Math.round((2 * HR) / HM) + 1, x0 = T.summit.x - HR, z0 = T.summit.z - HR, h = [];
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) h.push(Math.round(T.height(x0 + i * HM, z0 + k * HM) * 10) / 10);
    return { x0, z0, n, h };
  }
  const hAt = (F, x, z) => {
    const m = F.hm, u = Math.max(0, Math.min(m.n - 1.001, (x - m.x0) / HM)), v = Math.max(0, Math.min(m.n - 1.001, (z - m.z0) / HM)), i = Math.floor(u), k = Math.floor(v), a = u - i, b = v - k, H = (ii, kk) => m.h[kk * m.n + ii];
    return (H(i, k) * (1 - a) + H(i + 1, k) * a) * (1 - b) + (H(i, k + 1) * (1 - a) + H(i + 1, k + 1) * a) * b;
  };
  // a mid line's path from p along heading a: 4 m at a time, bending up to 40 degrees a step to keep the ground at the
  // height the line climbs to there (rise g a metre) and away from the summit's foot of other lines; len metres
  function trace(F, p, a, g, len) {
    const h0 = hAt(F, p.x, p.z), pts = [[p.x, p.z]];
    let x = p.x, z = p.z;
    for (let s = 4; s <= len; s += 4) {
      let best = null;
      for (let d = -40; d <= 40; d += 10) {
        const b = a + (d * Math.PI) / 180, nx = x + Math.cos(b) * 4, nz = z + Math.sin(b) * 4, c = Math.abs(hAt(F, nx, nz) - h0 - g * s) + Math.abs(d) * 0.01;
        if (!best || c < best.c) best = { c, b, nx, nz };
      }
      a = best.b; x = best.nx; z = best.nz; pts.push([Math.round(x * 2) / 2, Math.round(z * 2) / 2]);
    }
    return pts;
  }

  // ------------------------------------------------------------ the draw
  // tier layout: which places stand in which sector (L, C, R) of each tier; the mirror coin says which flank is L. Above
  // the Gauge every place but the Ways may stand in any tier, two or three a tier, so the upper island differs by seed.
  const HIGH = ['tree', 'organ', 'piers', 'ridge', 'tors', 'sledge', 'slabs'];
  const holds = (b, n) => !n || (b.w >= n[0] && b.d >= n[1]);
  const fits = (F, t, sc, id) => holds(F.benches[t - 1][sc], POOL[id].needs);
  // the zones of a row ({sector: place}) whose benches fall short where another seating of the row would hold more
  const unfit = (F, t, row) => {
    const scs = Object.keys(row), bad = scs.filter((sc) => !fits(F, t, sc, row[sc]));
    if (!bad.length) return bad;
    const room = ['L', 'C', 'R'].filter((sc) => holds(F.benches[t - 1][sc], POOL[row[bad[0]]].needs)).length;
    return bad.length > scs.length - Math.min(scs.length, room) ? bad : [];
  };
  const unlike = (ids) => ids.every((a, i) => ids.every((b, j) => j <= i || SIL[POOL[a].anchor.sil].filter((x, k) => x !== SIL[POOL[b].anchor.sil][k]).length >= 2));
  // whether places can each take a crux verb of their own
  const apart = (ids, used) => !ids.length || POOL[ids[0]].crux.options.some((v) => !(used || []).includes(v) && apart(ids.slice(1), [...(used || []), v]));
  function draw(r, canon, F) {
    const pick = (ids, n) => { const a = ids.slice(); for (let i = a.length - 1; i > 0; i--) { const j = r.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return canon ? ids.slice(0, n) : a.slice(0, n); };
    const place = (ids, secs) => { const out = {}; const a = canon ? ids : pick(ids, ids.length); secs.forEach((s, i) => { if (a[i]) out[s] = a[i]; }); return out; };
    const secs = (n) => (n === 3 ? ['L', 'C', 'R'] : canon ? ['L', 'R'] : pick(['L', 'C', 'R'], n).sort());
    const D = { mirror: canon ? 1 : r.sign(), tiers: {} };
    let sea = pick(['crane', 'graving', 'container', 'spit'], 3);
    for (let k = 0; k < 12 && !apart(sea); k++) sea = pick(['crane', 'graving', 'container', 'spit'], 3);
    D.tiers.sea = place(sea, ['L', 'C', 'R']);
    const drawn = canon ? ['gardens', 'mine'] : pick(['gardens', 'mine', 'incline'], r.chance(0.6) ? 3 : 2), t2 = ['gardens', 'mine'];
    // (the Chapel stands on a flank whenever the Mine gives the run its cave, mostly; else the Sea Cave does)
    const flank = canon ? ['chapel', 'ropewalk'] : pick([drawn.includes('mine') && r.chance(0.85) ? 'chapel' : 'seacave', 'ropewalk'], 2);
    D.tiers[0] = { L: flank[0], C: 'rooftops', R: flank[1] };
    D.screeTo = canon ? 'R' : r.chance(0.5) ? 'L' : 'R';
    const seat = (t, ids, ss) => { let row = place(ids, ss()); for (let k = 0; k < 12 && !canon && unfit(F, t, row).length; k++) row = place(ids, ss()); return row; };
    D.tiers[1] = seat(1, ['quarry', 'overhang', 'haulroad'], () => ['L', 'C', 'R']);
    D.tiers[2] = seat(2, t2, () => secs(t2.length));
    const inc = Object.keys(D.tiers[2]).find((s) => D.tiers[2][s] === 'incline');
    const s3 = ['L', 'C', 'R'].filter((s) => s !== inc);
    D.tiers[3] = seat(3, ['woods', 'chute'], () => (s3.length === 3 ? (canon ? ['L', 'R'] : pick(s3, 2).sort()) : s3));
    let hi = null;
    // (who stands is drawn first, then where, so that look-alikes kept out of one row are not kept off the island)
    for (let k = 0; k < 40 && !hi; k++) {
      const n4 = canon || r.chance(0.25) ? 3 : 2, n5 = canon || r.chance(0.25) ? 3 : 2, m = pick(HIGH, n4 + n5 + 1);
      for (let j = 0; j < 16 && !hi; j++) {
        const a = j ? pick(m, m.length) : m, rows = [a.slice(0, n4), a.slice(n4, n4 + n5), [a[n4 + n5], 'ways']];
        if (!canon && !rows.every(unlike)) continue;
        const at = rows.map((ids) => place(ids, secs(ids.length)));
        if (canon || at.every((row, i) => !unfit(F, 4 + i, row).length)) hi = at;
      }
    }
    (hi || [{ L: 'tree', C: 'organ', R: 'piers' }, { L: 'ridge', C: 'tors', R: 'sledge' }, { L: 'slabs', R: 'ways' }]).forEach((row, i) => { D.tiers[4 + i] = row; });
    return D;
  }

  const MID = { woods: [120, 0.07], chute: [100, 0.07], lid: [65, 0.08] };
  const SX = { L: -1, C: 0, R: 1 }, ORDER = ['sea', 0, 1, 2, 3, 4, 5, 6];
  // the nodes and edges: hubs, zones, up-edges between tiers (every zone at least one in and one out; a zone joins the
  // next tier's zone in its own sector, or the nearest, and mostly its neighbour in that row too, a diagonal) and
  // side-edges between neighbouring sectors of a tier whose ways on differ (p 0.7, at least one where any differ)
  function build(D, r, canon) {
    const G = { nodes: {}, edges: [], mirror: D.mirror };
    const node = (id, o) => (G.nodes[id] = Object.assign({ id, next: [], side: [] }, o));
    const edge = (a, b, kind) => { if (G.edges.some((e) => e.a === a && e.b === b)) return; G.edges.push({ a, b, kind }); if (kind === 'side') { G.nodes[a].side.push(b); G.nodes[b].side.push(a); } else G.nodes[a].next.push(b); };
    for (const h in HUBS) node(h, { kind: 'hub', name: HUBS[h], seg: { pier: 0, quay: 1, fold: 2, gauge: 3, foot: 4 }[h] });
    node('line', { kind: 'zone', place: 'line', seg: 0, tier: 'sea', sector: 'C' });
    node('guard', { kind: 'fork', place: 'guard', seg: 0, tier: 'sea', sector: 'C' });
    edge('pier', 'line', 'trunk'); edge('line', 'guard', 'trunk');
    const rows = {};
    for (const t of ORDER) {
      rows[t] = [];
      for (const s of ['L', 'C', 'R']) {
        const id = D.tiers[t][s];
        if (!id) continue;
        node(id, { kind: 'zone', place: id, seg: t === 'sea' ? 0 : t <= 1 ? 1 : t <= 3 ? 2 : 3, tier: t, sector: s });
        rows[t].push(id);
      }
    }
    const lane = (id) => SX[G.nodes[id].sector];
    const link = (from, to) => {
      const fr = from.filter((a) => G.nodes[a].place !== 'incline'), tt = to.slice().sort((x, y) => lane(x) - lane(y));
      for (const a of fr) {
        const i = tt.slice().sort((x, y) => Math.abs(lane(x) - lane(a)) - Math.abs(lane(y) - lane(a)) || lane(x) - lane(y)).map((b) => tt.indexOf(b))[0];
        edge(a, tt[i], 'up');
        const nb = [tt[i - 1], tt[i + 1]].filter(Boolean).sort((x, y) => Math.abs(lane(x) - lane(a)) - Math.abs(lane(y) - lane(a)) || (canon ? 0 : r.next() - 0.5));
        if (nb.length && (canon ? lane(a) === 0 : r.chance(0.85))) edge(a, nb[0], 'up');
      }
      for (const b of tt) if (!G.edges.some((e) => e.b === b && fr.includes(e.a))) edge(fr.slice().sort((x, y) => Math.abs(lane(x) - lane(b)) - Math.abs(lane(y) - lane(b)))[0], b, 'up');
    };
    const sides = (row) => {
      const ss = row.filter((a) => G.nodes[a].place !== 'incline').sort((a, b) => lane(a) - lane(b)), pairs = [];
      for (let i = 0; i + 1 < ss.length; i++) if (G.nodes[ss[i]].next.slice().sort().join() !== G.nodes[ss[i + 1]].next.slice().sort().join()) pairs.push([ss[i], ss[i + 1]]);
      let n = 0;
      for (const [a, b] of pairs) if (canon ? false : r.chance(0.7)) { edge(a, b, 'side'); n++; }
      if (!n && pairs.length) { const [a, b] = canon ? pairs[0] : r.pick(pairs); edge(a, b, 'side'); }
    };
    for (const id of rows.sea) edge('guard', id, 'up');
    for (const id of rows.sea) edge(id, 'quay', 'up');
    for (const id of rows[0]) edge('quay', id, 'up');
    node('scree', { kind: 'zone', place: 'scree', seg: 1, tier: 0, sector: D.screeTo });
    edge('quay', 'scree', 'up');
    edge('scree', rows[1].slice().sort((a, b) => Math.abs(lane(a) - SX[D.screeTo]) - Math.abs(lane(b) - SX[D.screeTo]))[0], 'up');
    link(rows[0], rows[1]);
    for (const id of rows[1]) edge(id, 'fold', 'up');
    for (const id of rows[2]) edge('fold', id, 'up');
    link(rows[2], rows[3]);
    // a lid line over each lane of the third tier, the Incline's included, up through the cloud to the Gauge
    for (const id of [...rows[3], ...rows[2].filter((a) => G.nodes[a].place === 'incline')]) {
      const lid = 'lid.' + id;
      node(lid, { kind: 'zone', place: 'lid', seg: 2, tier: 3, sector: G.nodes[id].sector, of: id });
      edge(id, lid, 'up'); edge(lid, 'gauge', 'up');
    }
    for (const id of rows[4]) edge('gauge', id, 'up');
    link(rows[4], rows[5]); link(rows[5], rows[6]);
    for (const id of rows[6]) edge(id, 'foot', 'up');
    for (const t of ORDER) sides(rows[t]);
    G.rows = rows;
    return G;
  }

  // ------------------------------------------------------------ paths
  const SEG = [['pier', 'quay'], ['quay', 'fold'], ['fold', 'gauge'], ['gauge', 'foot']];
  // every path through a hub segment, as the zones (and the Guard) it goes through: from a node's exit, up to a zone
  // (through it) or a hub, or across a side-edge to a neighbour's exit (without going through it)
  function segPaths(G, s) {
    const [from, to] = SEG[s], out = [], seen = new Set([from]), zs = [];
    const go = (x) => {
      const n = G.nodes[x];
      for (const b of n.next) {
        if (b === to) { out.push(zs.slice()); continue; }
        if (G.nodes[b].kind === 'hub' || seen.has(b)) continue;
        seen.add(b); zs.push(b); go(b); zs.pop(); seen.delete(b);
      }
      for (const b of n.side) if (!seen.has(b)) { seen.add(b); go(b); seen.delete(b); }
    };
    go(from);
    return out;
  }
  const allPaths = (G) => SEG.map((_, s) => segPaths(G, s));
  const forced = (G, id) => { const n = G.nodes[id]; return n.inputs ? [...n.inputs.tags, ...n.inputs.crux] : []; };
  const lethal = (G, id) => { const n = G.nodes[id]; return n.inputs && n.inputs.type === 'L' ? n.inputs.crux.length : 0; };
  const onScree = (p) => p.includes('scree');
  // the forks: every node a climber chooses at (hubs, the Guard, a zone's exit with two or more ways on), with the
  // zones it offers; and each side-link, offering the zone at its far end
  function forks(G) {
    const out = [];
    for (const id in G.nodes) {
      const n = G.nodes[id], opts = n.next.filter((b) => G.nodes[b].kind === 'zone');
      if (opts.length >= 2) out.push({ id: 'fork.' + id, node: id, options: opts });
      for (const b of n.side) out.push({ id: 'side.' + id + '.' + b, node: id, options: [b], side: true });
    }
    return out;
  }
  // the edges of a segment's zones the planner may let go: side-links, and up-edges from a zone with another way on to
  // a zone with another way in
  const spare = (G, s) => G.edges.filter((e) => {
    const a = G.nodes[e.a], b = G.nodes[e.b];
    if (a.kind !== 'zone' || b.kind !== 'zone' || a.seg !== s || b.seg !== s || b.place === 'lid') return false;
    return e.kind === 'side' || (a.next.length > 1 && G.edges.filter((x) => x.b === e.b && x.kind === 'up').length > 1);
  });
  const cut = (G, e) => {
    const i = G.edges.indexOf(e), a = G.nodes[e.a], b = G.nodes[e.b], ai = (e.kind === 'side' ? a.side : a.next).indexOf(e.b), bi = b.side.indexOf(e.a);
    G.edges.splice(i, 1);
    if (e.kind === 'side') { a.side.splice(ai, 1); b.side.splice(bi, 1); } else a.next.splice(ai, 1);
    return () => { G.edges.splice(i, 0, e); if (e.kind === 'side') { a.side.splice(ai, 0, e.b); b.side.splice(bi, 0, e.a); } else a.next.splice(ai, 0, e.b); };
  };
  // G2 in a tier: a side-edge where neighbours lead on apart, and none between two that lead on alike
  const braided = (G, t) => {
    const key = (id) => G.nodes[id].next.slice().sort().join(), open = G.rows[t].filter((id) => G.nodes[id].place !== 'incline').sort((a, b) => SX[G.nodes[a].sector] - SX[G.nodes[b].sector]);
    if (open.some((id, i) => i && key(id) !== key(open[i - 1])) && !open.some((id) => G.nodes[id].side.length)) return false;
    return G.edges.every((e) => e.kind !== 'side' || key(e.a) !== key(e.b));
  };
  // nodes each node sees as a neighbour (G6): up and side edges between zones
  const neighbours = (G) => G.edges.filter((e) => G.nodes[e.a].kind === 'zone' && G.nodes[e.b].kind === 'zone');

  // ------------------------------------------------------------ zone inputs
  const cos = (a, b) => { if (!a.length || !b.length) return 0; let n = 0; for (const v of a) if (b.includes(v)) n++; return n / Math.sqrt(a.length * b.length); };
  // Each sector is a road for the seed: one flank asks for momentum, the other for climbing, the middle for both; a
  // zone leans its crux and its tags toward its road, so whole routes differ in what they ask.
  const ROAD = { move: ['WR', 'WJ', 'LJ', 'H', 'V', 'Sb', 'Ro', 'Sw'], climb: ['F', 'C', 'Dy', 'K', 'Ba', 'Lo', 'Cr'] };
  const lean = (G, n, v) => { const rd = G.roads && G.roads[n.sector]; return rd && ROAD[rd] && n.place !== 'line' && n.place !== 'guard' && n.place !== 'lid' ? (ROAD[rd].includes(v) ? 1 : -1) : 0; };
  function assign(G, r, canon) {
    const zones = Object.values(G.nodes).filter((n) => n.place);
    const fl = canon ? ['move', 'climb'] : r.chance(0.5) ? ['move', 'climb'] : ['climb', 'move'];
    G.roads = { L: fl[0], C: 'both', R: fl[1] };
    for (const n of zones) {
      const p = POOL[n.place];
      n.inputs = { type: p.crux ? p.crux.type : null, crux: [], tags: [], difficulty: canon ? p.diff[0] : r.int(p.diff[0], p.diff[1]), band: null };
      // (a zone below a lid line steps down to it by one at most: G8)
      if (n.next.some((b) => G.nodes[b].place === 'lid')) n.inputs.difficulty = p.diff[0];
      if (n.place === 'line') n.inputs.tags = p.forceable.slice();
    }
    // the cruxes, segment by segment: fork options differ (G12), no verb twice on a path in a segment (G13); the
    // Incline takes two of its verbs. Every option is tried, in an order leaning toward the zone's road. Where none
    // fits, a side-link or a diagonal of the segment is let go (one G2 can spare), and again.
    const paths = allPaths(G);
    for (let s = 0; s < 4; s++) {
      let fks;
      const zs = [...new Set(paths[s].flat())].filter((id) => POOL[G.nodes[id].place].crux);
      const order = canon ? zs : zs.map((z) => [z, r.next()]).sort((a, b) => a[1] - b[1]).map((a) => a[0]);
      const ok = () => {
        for (const p of paths[s]) { const v = p.flatMap((id) => (lethal(G, id) ? G.nodes[id].inputs.crux : [])); if (new Set(v).size < v.length) return false; }
        for (const f of fks) {
          const cs = f.options.map((b) => G.nodes[b].inputs.crux).filter((c) => c.length && G.nodes[f.options[0]].inputs.type === 'L');
          for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) if (cs[i].some((v) => cs[j].includes(v))) return false;
        }
        return true;
      };
      const solve = (i) => {
        if (i === order.length) return true;
        const n = G.nodes[order[i]], c = POOL[n.place].crux;
        let opts = c.count > 1 ? c.options.flatMap((v, k) => c.options.slice(k + 1).map((w) => [v, w])) : c.options.map((v) => [v]);
        if (!canon) opts = opts.map((o) => [o, r.next() - 0.3 * o.reduce((a, v) => a + lean(G, n, v), 0)]).sort((a, b) => a[1] - b[1]).map((a) => a[0]);
        for (const o of opts) { n.inputs.crux = o; if (ok() && solve(i + 1)) return true; }
        n.inputs.crux = [];
        return false;
      };
      const again = () => { paths[s] = segPaths(G, s); fks = forks(G).filter((f) => !f.side && f.options.every((b) => G.nodes[b].seg === s)); return solve(0); };
      let done = again();
      for (let k = 0; k < 4 && !done; k++) {
        const cs = spare(G, s);
        let keep = null;
        for (const e of canon ? cs : cs.map((e) => [e, r.next()]).sort((a, b) => a[1] - b[1]).map((a) => a[0])) {
          const undo = cut(G, e), fine = braided(G, G.nodes[e.a].tier);
          if (fine && (done = again())) break;
          undo();
          if (fine && !keep) keep = e;
        }
        if (!done && keep) cut(G, keep);
      }
      if (!done) { again(); for (const id of order) { const n = G.nodes[id]; if (!n.inputs.crux.length) n.inputs.crux = POOL[n.place].crux.options.slice(0, POOL[n.place].crux.count); } }
    }
    G.paths = paths;
    for (const n of zones) if (n.inputs.type) n.inputs.band = n.inputs.type === 'L' ? (n.inputs.difficulty <= 2 ? ['mid', 'hard'] : ['hard']) : ['mid'];
    // the tags: each zone filled to its least count with the verbs of its road least like its neighbours' (G6), then
    // what coverage needs (G1)
    const nb = neighbours(G);
    for (const n of zones) {
      const p = POOL[n.place], min = n.place === 'guard' || n.place === 'lid' ? 1 : n.place === 'scree' ? 0 : 2;
      while (n.inputs.tags.length < min) {
        const near = nb.filter((e) => e.a === n.id || e.b === n.id).map((e) => G.nodes[e.a === n.id ? e.b : e.a]);
        const cand = p.forceable.filter((v) => !n.inputs.tags.includes(v) && !n.inputs.crux.includes(v));
        if (!cand.length) break;
        const score = (v) => near.reduce((s, m) => s + (m.inputs.tags.includes(v) ? 1 : 0), 0) - 0.8 * lean(G, n, v) + (canon ? 0 : r.next() * 0.5);
        n.inputs.tags.push(cand.map((v) => [v, score(v)]).sort((a, b) => a[1] - b[1])[0][0]);
      }
    }
    cover(G, paths, r, canon);
  }
  // Every route (the Scree's aside) as the set of verbs it forces: one per distinct set, with a route giving it
  // (bitmasks over VERBS, joined segment by segment)
  const BIT = {};
  VERBS.forEach((v, i) => { BIT[v] = 1 << i; });
  const maskOf = (G, p) => p.reduce((m, id) => forced(G, id).reduce((a, v) => a | BIT[v], m), 0);
  function routes(G, paths) {
    let acc = new Map([[0, []]]);
    for (const ps of paths) {
      const seg = new Map();
      for (const p of ps) if (!onScree(p)) { const m = maskOf(G, p); if (!seg.has(m)) seg.set(m, p); }
      const nx = new Map();
      for (const [a, w] of acc) for (const [b, p] of seg) { const m = a | b; if (!nx.has(m)) nx.set(m, [...w, p]); }
      acc = nx;
    }
    return acc;
  }
  const bits = (m) => { let n = 0; for (; m; m &= m - 1) n++; return n; };
  const CORE_M = CORE.reduce((a, v) => a | BIT[v], 0), CORE_MIN = 7;
  // the core verbs a route forces, at the least, and how far apart two routes' verb sets lie, at the most
  const coreMin = (G, paths) => Math.min(...[...routes(G, paths).keys()].map((m) => bits(m & CORE_M)));
  function spread(G, paths) {
    const ms = [...routes(G, paths).keys()];
    let d = 0;
    for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) d = Math.max(d, bits(ms[i] ^ ms[j]));
    return d;
  }
  // G1 repair: while a route forces fewer than CORE_MIN core verbs, one it lacks put on a zone of it, the verb of that
  // zone's road first, on the zone asking least
  function cover(G, paths, r, canon) {
    for (let k = 0; k < 40; k++) {
      let worst = null, wn = 99;
      for (const [m, w] of routes(G, paths)) { const n = bits(m & CORE_M); if (n < wn) { wn = n; worst = [m, w]; } }
      if (!worst || wn >= CORE_MIN) return;
      const miss = CORE.filter((v) => !(worst[0] & BIT[v])), c = [];
      for (const id of worst[1].flat()) {
        const n = G.nodes[id];
        if (n.place === 'line' || n.place === 'scree' || n.inputs.tags.length >= 4) continue;
        for (const v of miss) if (POOL[n.place].forceable.includes(v) && !n.inputs.crux.includes(v)) c.push([n, v, n.inputs.tags.length - lean(G, n, v) + (canon ? 0 : r.next())]);
      }
      if (!c.length) return;
      const [n, v] = c.sort((a, b) => a[2] - b[2])[0];
      n.inputs.tags.push(v);
    }
  }

  // ------------------------------------------------------------ frames and anchors
  // Each zone's frame: its in-port, out-port and the bearing of its line, from the terrain facts. The sea and the town
  // are laid on the shore frame (s in from the quay's face, t across); the tiers above on their benches per sector.
  function frames(G, F) {
    const sh = F.shore, a = sh.a, b = [-a[1], a[0]], at = (s, t, y) => ({ x: sh.x + a[0] * s + b[0] * t, y, z: sh.z + a[1] * s + b[1] * t });
    const S = F.summit, m = G.mirror, sF = sh.sF, T = Math.min(40, Math.max(18, 0.6 * sF));
    // (a mid line's path along its bench from its way in, away from the middle, and its way out where the path ends)
    const line = (n, ra) => { const [len, g] = MID[n.place]; n.path = trace(F, n.in, ra + ((SX[n.sector] || 1) * m * Math.PI) / 2, g, len); const e = n.path[n.path.length - 1], q = n.path[Math.floor(n.path.length * 0.75)]; n.out = { x: e[0], y: hAt(F, e[0], e[1]), z: e[1] }; if (n.anchorAt) n.anchorAt = { x: q[0], y: hAt(F, q[0], q[1]) - 4, z: q[1] }; };
    const ray = (ang, r, y) => ({ x: S.x + Math.cos(ang) * r, y, z: S.z + Math.sin(ang) * r });
    const bench = (k, s) => F.benches[k - 1][s];
    const lip = (k) => F.lips[Math.min(k, F.lips.length - 1)];
    const set = (id, o) => Object.assign(G.nodes[id], o);
    set('pier', { at: { x: F.start.x, y: F.start.y, z: F.start.z } });
    set('quay', { at: at(0, 0, 2.25) });
    set('line', { in: at(-225, 0, 2.5), out: at(-50, 0, 2.5), anchorAt: at(-140, 19 * m, 0) });
    set('guard', { at: at(-45, 0, 7), in: at(-50, 0, 2.5), out: at(-40, 0, 7) });
    const b2 = bench(2, 'C'), b4 = bench(4, 'C');
    set('fold', { at: ray(b2.a, b2.r1 - 4, lip(1)) });
    set('gauge', { at: ray(b4.a, b4.r1 - 4, lip(3) + 2) });
    set('foot', { at: { x: S.x, y: S.y, z: S.z } });
    for (const id in G.nodes) {
      const n = G.nodes[id];
      if (n.kind !== 'zone' || n.in) continue;
      const x = SX[n.sector] * m;
      // (the sea's and the town's ways in leave their fork toward their landmarks)
      if (n.tier === 'sea') Object.assign(n, { in: at(-39, x * 4.5, 2.5), out: at(-3, x * 20, 2.25), anchorAt: at(-6, x * 30, 0) });
      else if (n.tier === 0 && n.place === 'scree') { const t = (2 * T + 30) * SX[n.sector] * m; Object.assign(n, { in: at(2 + 0.1 * (sF + 10), 0.1 * t, 2.25), out: at(sF + 12, t, lip(0)), anchorAt: at(sF + 12, t, lip(0)) }); }
      else if (n.tier === 0) Object.assign(n, { in: at(2 + 0.2 * (sF - 5), 0.2 * x * T, 2.25), out: at(sF + 1, x * T, lip(0)), anchorAt: at(sF - 3, x * T, 2.25) });
      else {
        const k = n.tier, be = bench(k, n.sector), hi = n.place === 'incline' ? bench(3, n.sector) : be;
        if (n.place === 'lid') continue;
        const top = n.place === 'incline' || k === 3 ? lip(3) - 12 : lip(k);
        Object.assign(n, { in: ray(be.a, be.r1 - 2, lip(k - 1)), out: ray(hi.a, k === 3 || n.place === 'incline' ? (hi.r0 + hi.r1) / 2 : hi.r0 - 3, top) });
        // (three quarters of the way up the zone's line; above the cloud a flank's stands out on its outer side)
        const fl = lip(k - 1) >= F.lid - 0.5 && n.sector !== 'C', ar = be.r1 + 0.75 * (hi.r0 - be.r1), aa = be.a + (fl ? SX[n.sector] * m * Math.min(0.2, 20 / Math.max(20, ar)) : 0);
        n.anchorAt = ray(aa, ar, lip(k - 1) + 0.75 * (top - lip(k - 1)) - 4);
        if (MID[n.place]) line(n, be.a);
      }
    }
    // (a lid line on from its zone's way out)
    for (const id in G.nodes) { const n = G.nodes[id], o = G.nodes[n.of]; if (n.place !== 'lid' || n.in) continue; n.in = { x: o.out.x, y: o.out.y, z: o.out.z }; line(n, Math.atan2(o.out.z - S.z, o.out.x - S.x)); }
    for (const id in G.nodes) { const n = G.nodes[id]; if (n.in && n.out) n.a = Math.atan2(n.out.z - n.in.z, n.out.x - n.in.x); }
  }

  // The anchors: one landmark per zone that has one (its place's), at its anchorAt, with the forks it announces.
  function anchors(G, F) {
    const out = [], fk = forks(G);
    for (const id in G.nodes) {
      const n = G.nodes[id], p = n.place && POOL[n.place];
      if (!p || !p.anchor || !n.anchorAt) continue;
      const [w, h, d] = p.anchor.size, y = n.anchorAt.y;
      const an = {
        id: 'anchor.' + id, zone: id, place: n.place, sil: p.anchor.sil, sig: SIL[p.anchor.sil], shape: SHAPE[p.anchor.sil] || null, kinds: p.anchor.kinds,
        x: n.anchorAt.x, y, z: n.anchorAt.z, x0: n.anchorAt.x, z0: n.anchorAt.z, top: y + h, w, h, d, tier: n.tier, above: y >= F.lid - 0.5,
        forks: fk.filter((f) => f.options.includes(id)).map((f) => f.id),
      };
      n.anchor = an.id;
      out.push(an);
    }
    return out;
  }
  // each anchor's broad side toward the fork it is first seen from (else its zone's way in), on a line of the grid; and
  // its object's seed
  function face(G) {
    for (const an of G.anchors) {
      const fk = G.forks.find((f) => an.forks[0] === f.id), z = G.nodes[an.zone], v = fk ? viewOf(G, fk.node) : z.in || z.at, dx = v.x - an.x, dz = v.z - an.z;
      an.face = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx) || 1, 0] : [0, Math.sign(dz) || 1];
      an.seed = PA.hashInt(G.seed >>> 0, PA.hashStr(an.id));
    }
  }
  // the object an anchor is in an era (the greybox era: a plain block of its size)
  const anchorKind = (an, era) => an.kinds[era] || an.kinds.I;
  // where a fork is seen from: a hub's middle, the Guard's deck, a zone's exit; eye height over it
  const viewOf = (G, id) => { const n = G.nodes[id], p = n.at || n.out; return { x: p.x, y: p.y + 1.62, z: p.z }; };

  // G4 on the anchors as they stand: each shortfall as [what, by how much (radians)]. Separated: options ≥20° apart
  // (≥30° above the cloud). Honest: within 30° of the way to the option (its way in from the Guard and Fish Quay, whose
  // ways in leave toward their landmarks; its line from the hubs above and from a zone's exit, where a neighbouring
  // sector's zone is reached along the lip), and a side-link's within 15° of its far end.
  function g4(G, F) {
    const out = [], deg = (a) => ((a * 180) / Math.PI).toFixed(0) + '°';
    for (const fk of G.forks) {
      const v = viewOf(G, fk.node), ans = fk.options.map((b) => G.anchors.find((a) => a.zone === b)).filter(Boolean);
      const shore = fk.node === 'quay' || fk.node === 'guard';
      for (const an of ans) {
        const z = G.nodes[an.zone], lim = ((fk.side ? 15 : 30) * Math.PI) / 180, to = fk.side ? z.out : shore ? z.in : mid(z), e = dAng(bearing(v, an), bearing(v, to));
        if (Math.hypot(to.x - v.x, to.z - v.z) > 8 && e > lim) out.push([an.zone + ' is ' + deg(e) + ' off its way from ' + fk.node, e - lim, !shore]);
      }
      if (fk.side) continue;
      const sep = ((v.y > F.lid + 1 ? 30 : 20) * Math.PI) / 180;
      for (let i = 0; i < ans.length; i++) for (let j = i + 1; j < ans.length; j++) {
        const d = dAng(bearing(v, ans[i]), bearing(v, ans[j]));
        if (d < sep) out.push([ans[i].zone + ' and ' + ans[j].zone + ' ' + deg(d) + ' apart from ' + fk.node, sep - d, G.nodes[fk.node].kind === 'zone']);
      }
    }
    return out;
  }
  // The planner's G4 repair: each anchor tries a few spots along and across its zone's line (or about its spot by the
  // shore), keeping the one with the least shortfall over every fork; twice round.
  function settle(G, F) {
    const score = () => g4(G, F).reduce((a, x) => a + x[1], 0);
    let best = score();
    for (let pass = 0; pass < 2 && best > 0; pass++) for (const an of G.anchors) {
      const z = G.nodes[an.zone], L = Math.hypot(z.out.x - z.in.x, z.out.z - z.in.z) || 1, ux = (z.out.x - z.in.x) / L, uz = (z.out.z - z.in.z) / L;
      const low = z.tier === 'sea' || z.tier === 0, cands = [];
      for (const f of low ? [-12, -6, 0, 6, 12] : [0.5, 0.65, 0.8, 0.95]) for (const o of [-2, -1, -0.5, 0, 0.5, 1, 2]) {
        const w = o * (low ? 8 : Math.min(14, 0.2 * L));
        if (low) cands.push([an.x0 + ux * f - uz * w, an.y, an.z0 + uz * f + ux * w]);
        else cands.push([z.in.x + (z.out.x - z.in.x) * f - uz * w, z.in.y + (z.out.y - z.in.y) * f - 4, z.in.z + (z.out.z - z.in.z) * f + ux * w]);
      }
      let keep = [an.x, an.y, an.z];
      for (const c of cands) {
        [an.x, an.y, an.z] = c;
        const sc = score();
        if (sc < best - 1e-9) { best = sc; keep = c; }
      }
      [an.x, an.y, an.z] = keep; an.top = an.y + an.h; an.above = an.y >= F.lid - 0.5;
    }
  }

  // ------------------------------------------------------------ validation (G1–G14, L7)
  const bearing = (v, p) => Math.atan2(p.z - v.z, p.x - v.x);
  const mid = (n) => ({ x: (n.in.x + n.out.x) / 2, y: (n.in.y + n.out.y) / 2, z: (n.in.z + n.out.z) / 2 });
  const dAng = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  function validate(G, F, opts) {
    const fails = [], warn = [], paths = G.paths || allPaths(G), f = (rule, m) => fails.push(rule + ': ' + m);
    const loose = !!(opts && opts.canonical);
    // G1 coverage: every route forces CORE_MIN of the core verbs
    const cm = coreMin(G, paths);
    if (cm < CORE_MIN) f('G1', 'a route forces ' + cm + ' core verbs');
    // G2 braiding: four splits and rejoins, two lanes a tier, a side-edge in a tier whose neighbours lead on apart, and
    // SEQS distinct zone sequences up the island
    const counts = paths.map((ps) => new Set(ps.map((p) => p.join('>'))).size), total = counts.reduce((a, b) => a * b, 1);
    if (counts.some((c) => c < 2)) f('G2', 'a segment with one path');
    for (const t of ORDER) {
      const row = G.rows[t], open = row.filter((id) => G.nodes[id].place !== 'incline').sort((a, b) => SX[G.nodes[a].sector] - SX[G.nodes[b].sector]);
      const apart = open.some((id, i) => i && G.nodes[id].next.slice().sort().join() !== G.nodes[open[i - 1]].next.slice().sort().join());
      if (row.length < 2) f('G2', 'tier ' + t + ' has ' + row.length + ' lanes');
      else if (apart && !open.some((id) => G.nodes[id].side.length)) f('G2', 'tier ' + t + ' has no side-edge');
    }
    for (const e of G.edges) if (e.kind === 'side' && G.nodes[e.a].next.slice().sort().join() === G.nodes[e.b].next.slice().sort().join()) f('G2', 'side-edge ' + e.a + '-' + e.b + ' leads nowhere new');
    if (total < SEQS) f('G2', total + ' zone sequences');
    // G3 distinct routes
    if (!distinct(G, paths)) f('G3', 'no three routes differing by 4 in their signature verbs');
    // G4 forks: separated, honest, distinct by shape (the rays and contrast are the landmark layer's, §6.3.1–2)
    // (honesty and separation from a zone's exit, and honesty along side-links, wait for the zones' own ports: reported,
    // not failed)
    for (const [m, , soft] of g4(G, F)) (loose || soft ? warn : fails).push('G4: ' + m);
    for (const fk of G.forks) {
      if (fk.side) continue;
      const ans = fk.options.map((b) => G.anchors.find((a) => a.zone === b)).filter(Boolean);
      for (let i = 0; i < ans.length; i++) for (let j = i + 1; j < ans.length; j++) if (ans[i].sig.filter((x, k) => x !== ans[j].sig[k]).length < 2) f('G4', ans[i].zone + ' and ' + ans[j].zone + ' look alike from ' + fk.node);
      if (fk.node === 'quay') { const sh = ans.filter((a) => a.zone !== 'scree').map((a) => a.shape).sort().join(','); if (sh !== 'arm,tall-thin,wide-low') f('G4', 'Fish Quay offers ' + sh); }
    }
    // G5 tiers: up-edges climb one tier (the Incline two, through the third's lid)
    for (const e of G.edges) {
      const a = G.nodes[e.a], b = G.nodes[e.b];
      if (e.kind === 'side' && a.tier !== b.tier) f('G5', 'side-edge across tiers ' + e.a + '-' + e.b);
      if (e.kind === 'up' && a.kind === 'zone' && b.kind === 'zone' && typeof a.tier === 'number' && b.tier !== a.tier + 1 && !(a.place === 'incline' && b.place === 'lid') && !(b.place === 'lid' && b.of === e.a) && a.place !== 'scree') f('G5', e.a + ' to ' + e.b);
    }
    // G6 neighbours unlike; G7 lid lines blind-fair; G8 difficulty steps
    for (const e of neighbours(G)) {
      const a = G.nodes[e.a], b = G.nodes[e.b];
      if (a.place === 'scree' || b.place === 'scree') continue;
      if (cos(a.inputs.tags, b.inputs.tags) >= 0.6) f('G6', e.a + ' and ' + e.b + ' ask alike (' + a.inputs.tags + ' / ' + b.inputs.tags + ')');
      if (e.kind === 'up' && a.inputs.difficulty - b.inputs.difficulty > 1) f('G8', e.a + ' (' + a.inputs.difficulty + ') to ' + e.b + ' (' + b.inputs.difficulty + ')');
    }
    for (const id in G.nodes) if (G.nodes[id].place === 'lid' && lethal(G, id)) f('G7', id + ' is lethal');
    // G9 a hub every 22 minutes; G11 terrain needs; L7 stakes; G12 choices; G13 crux variety
    for (let s = 0; s < 4; s++) for (const p of paths[s]) {
      const t = p.reduce((a, id) => a + (POOL[G.nodes[id].place].time[0] + POOL[G.nodes[id].place].time[1]) / 2, 0);
      if (t > 22 * 60) f('G9', 'segment ' + s + ' path ' + p.join('>') + ' takes ' + (t / 60).toFixed(1) + ' min');
      const n = p.reduce((a, id) => a + lethal(G, id), 0);
      if (!onScree(p) && n !== STAKES[s]) f('L7', 'segment ' + s + ' path ' + p.join('>') + ' has ' + n + ' lethal cruxes, not ' + STAKES[s]);
      const vs = p.flatMap((id) => (lethal(G, id) ? G.nodes[id].inputs.crux : []));
      if (new Set(vs).size < vs.length) f('G13', 'segment ' + s + ' path ' + p.join('>') + ' repeats a crux verb (' + vs + ')');
    }
    const fMax = maxF(G, paths);
    if (fMax > 3) f('G13', fMax + ' F cruxes on a route');
    for (let t = 1; t <= 6; t++) {
      const row = {};
      for (const id of G.rows[t]) row[G.nodes[id].sector] = G.nodes[id].place;
      for (const sc of unfit(F, t, row)) { const be = F.benches[t - 1][sc]; (loose ? warn : fails).push('G11: ' + row[sc] + ' wants ' + POOL[row[sc]].needs.join('×') + ', its bench is ' + be.w + '×' + be.d); }
    }
    for (const fk of forks(G)) {
      if (fk.side) continue;
      const cs = fk.options.filter((b) => lethal(G, b)).map((b) => G.nodes[b].inputs.crux);
      for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) if (cs[i].some((v) => cs[j].includes(v))) f('G12', 'options at ' + fk.node + ' share a crux verb');
    }
    // G14 a cave, offered at a fork and never forced
    const caves = Object.values(G.nodes).filter((n) => n.place && POOL[n.place].cave);
    if (!caves.length) f('G14', 'no cave');
    else if (!caves.some((c) => forks(G).some((fk) => !fk.side && fk.options.includes(c.id) && fk.options.length >= 2))) f('G14', 'no cave offered at a fork');
    if (caves.length && paths.some((ps) => ps.every((p) => p.some((id) => G.nodes[id].place && POOL[G.nodes[id].place].cave)))) f('G14', 'a cave on every route');
    for (const id in G.nodes) { const n = G.nodes[id]; if (n.inputs && n.inputs.type && n.inputs.crux.length !== POOL[n.place].crux.count) f('inputs', id + ' has no crux'); }
    return { ok: !fails.length, fails, warn, paths: total, fMax, coreMin: cm };
  }
  // the most F cruxes on any route: the most on any path of each segment, summed (the segments are independent)
  const fOf = (G, p) => p.reduce((a, id) => a + (lethal(G, id) ? G.nodes[id].inputs.crux.filter((v) => v === 'F').length : 0), 0);
  const maxF = (G, paths) => paths.reduce((a, ps) => a + Math.max(0, ...ps.filter((p) => !onScree(p)).map((p) => fOf(G, p))), 0);
  // G3: three routes whose signature-verb counts differ pairwise by 4 or more (from the sums of each segment's)
  const sigOf = (G, p) => SIG.map((v) => p.reduce((a, id) => a + (forced(G, id).includes(v) ? 1 : 0), 0));
  function distinct(G, paths) {
    let acc = new Map([['0,0,0,0,0,0', [0, 0, 0, 0, 0, 0]]]);
    for (const ps of paths) {
      const vs = new Map();
      for (const p of ps) if (!onScree(p)) { const v = sigOf(G, p); vs.set(v.join(), v); }
      const nx = new Map();
      for (const a of acc.values()) for (const b of vs.values()) { const c = a.map((x, i) => x + b[i]); nx.set(c.join(), c); }
      acc = nx;
    }
    const V = [...acc.values()], d = (a, b) => a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0);
    for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) {
      if (d(V[i], V[j]) < 4) continue;
      for (let k = j + 1; k < V.length; k++) if (d(V[i], V[k]) >= 4 && d(V[j], V[k]) >= 4) return [V[i], V[j], V[k]];
    }
    return null;
  }

  // ------------------------------------------------------------ repair
  // One pass of deterministic fixes for what validate found: tags for G6 (a verb neither neighbour needs swapped for
  // one they don't share), difficulty for G8, signature tags for G3. Returns whether anything changed.
  function repair(G, res, r) {
    let changed = false;
    const paths = G.paths;
    for (const m of res.fails) {
      const g6 = /^G6: (\S+) and (\S+) ask alike/.exec(m), g8 = /^G8: (\S+) \((\d)\) to (\S+)/.exec(m);
      if (g6) {
        const [a, b] = [G.nodes[g6[1]], G.nodes[g6[2]]], n = r.chance(0.5) ? a : b, o = n === a ? b : a;
        const shared = n.inputs.tags.filter((v) => o.inputs.tags.includes(v)), cand = POOL[n.place].forceable.filter((v) => !n.inputs.tags.includes(v) && !o.inputs.tags.includes(v) && !n.inputs.crux.includes(v));
        for (const v of shared) {
          const i = n.inputs.tags.indexOf(v);
          n.inputs.tags.splice(i, 1);
          if (coreMin(G, paths) < CORE_MIN) { n.inputs.tags.splice(i, 0, v); continue; }
          if (cand.length && n.inputs.tags.length < 2) n.inputs.tags.push(r.pick(cand));
          changed = true; break;
        }
        if (!changed && cand.length && n.inputs.tags.length < 4) { n.inputs.tags.push(r.pick(cand)); changed = true; }
      } else if (g8) {
        const a = G.nodes[g8[1]], b = G.nodes[g8[3]], pa = POOL[a.place].diff, pb = POOL[b.place].diff;
        if (a.inputs.difficulty > pa[0]) { a.inputs.difficulty--; changed = true; } else if (b.inputs.difficulty < pb[1]) { b.inputs.difficulty++; changed = true; }
      } else if (/^G3/.test(m)) {
        // a signature verb on one lane of the segment with the most lanes, where its siblings lack it
        const zs = Object.values(G.nodes).filter((n) => n.inputs && n.inputs.tags.length < 4 && POOL[n.place].forceable.some((v) => SIG.includes(v) && !n.inputs.tags.includes(v)));
        if (zs.length) { const n = r.pick(zs), c = POOL[n.place].forceable.filter((v) => SIG.includes(v) && !n.inputs.tags.includes(v) && !n.inputs.crux.includes(v)); if (c.length) { n.inputs.tags.push(r.pick(c)); changed = true; } }
      }
    }
    return changed;
  }

  // ------------------------------------------------------------ the plan
  // plan(seed, facts): draw, build, assign, lay out, validate; repair up to 50 times (a fresh draw every fifth), else
  // the canonical graph. The result:
  //   { seed, mirror, canonical, tries, nodes: {id: node}, edges: [{a, b, kind}], rows, anchors, forks, valid }
  //   node: { id, kind: 'hub'|'fork'|'zone', place, name, seg, tier ('sea', 0..6), sector, in, out, at, a,
  //           inputs: { type: 'L'|'P'|null, crux: [verbs], tags: [verbs], difficulty, band: [the crux's prims bands] }, anchor }
  function make(seed, F, attempt, canon) {
    const r = new PA.RNG(PA.hashInt(seed, 0x6a7a + attempt * 7919));
    const D = draw(r, canon, F), G = build(D, r, canon);
    G.seed = seed; G.canonical = !!canon; G.paths = allPaths(G);
    assign(G, r, canon);
    frames(G, F);
    G.forks = forks(G);
    G.anchors = anchors(G, F);
    settle(G, F);
    face(G);
    for (const id in G.nodes) { const n = G.nodes[id]; if (!n.name) n.name = POOL[n.place].name; }
    return { G, r };
  }
  function plan(seed, F) {
    let tries = 0;
    for (let attempt = 0; attempt < 10; attempt++) {
      const { G, r } = make(seed, F, attempt, false);
      for (let k = 0; k < 5; k++, tries++) {
        const res = validate(G, F);
        if (res.ok) { G.tries = tries; G.valid = res; return G; }
        if (!repair(G, res, r)) break;
      }
      tries++;
    }
    const G = canonical(seed, F);
    G.tries = tries;
    return G;
  }
  function canonical(seed, F) {
    const { G } = make(seed, F, 0, true);
    G.valid = validate(G, F, { canonical: true });
    return G;
  }

  PA.HaarGraph = { CORE_MIN, SEQS, routes, coreMin, spread, maxF, VERBS, CORE, SIG, SIL, SHAPE, STAKES, POOL, HUBS, facts, plan, canonical, validate, segPaths, allPaths, forks, anchorKind, viewOf, distinct };
})(typeof globalThis !== 'undefined' ? globalThis : this);
