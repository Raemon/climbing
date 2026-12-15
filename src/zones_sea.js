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
  const AT = { pier: -152, guard: -116, approach: 3, quay: -6, quayTop: 2.25, water: 0 };

  // ------------------------------------------------------------------ the Long Line
  // one leg from the pier head to the Guard's approach, straight in across a fleet moored abeam: lighters, tugs and
  // coasters, each hop's landing a vessel's deck, its beam drawn first; the punishing crux a hard move off a patch
  const LINE_W = { H: 0.3, LJ: 0.3, V: 0.15, C: 0.1, Hd: 0.1 }, DY = { H: 0, LJ: -0.9, V: 1, C: 2.1, Ba: 0 }, RUN = { H: 1, LJ: 4, Ba: 1.5 };
  const BEAM = { lighter: [3, 4.5], tug: [4, 5.5], coaster: [4, 7.5] };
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
      id: 'line.0', place: 'line', tier: 'sea', catch: 'water', gen: 'line', difficulty: 1, keepRest: true, kit: (era) => (era === 'I' || era === 'R' ? FLEET : era === 'S' && PA.KitSail ? FLEET_S : seaKit()), sides: true, shape: fleet, skip: ['Z2', 'Z3', 'Z8'],
      crux: { type: 'P', options: leg.cruxOpts, count: 1 }, grammar: { turn: 0 }, time: [8, 150], rest: false,
      nodes: (r) => {
        const nodes = chain(r, Math.max(1, leg.n + r.int(-1, 1) - 1)), v = r.pick(leg.cruxOpts), at = r.int(Math.min(1, nodes.length), nodes.length);
        nodes.splice(at, 0, { k: 'commit' }, { k: 'crux', v, band: r.next() < 0.5 ? 'mid' : 'hard' });
        if (v === 'Ba') nodes.splice(at + 2, 0, E('H'));
        nodes.forEach((n, k) => {
          const nx = nodes[k + 1], need = nx && (nx.k === 'e' || nx.k === 'crux') ? RUN[nx.v] || 2 : 0, B = BEAM[r.pick(['lighter', 'tug', 'coaster', 'coaster'])], b = r.int(Math.ceil(B[0]), Math.floor(B[1]));
          if ((n.k === 'e' || n.k === 'crux') && (n.v === 'H' || n.v === 'LJ') && b >= need + 0.5) n.len = b;
        });
        nodes.push({ k: 'fill', min: 14 });
        return nodes;
      },
    };
    s.canonical = (inputs) => {
      const lists = [];
      for (const base of [['H', 'LJ', 'H'], ['LJ', 'H', 'V', 'H'], ['H', 'C', 'LJ']]) for (const m of [leg.n, leg.n - 1, leg.n + 1, leg.n - 2, leg.n + 2]) if (m >= 1) lists.push(Array.from({ length: m }, (_, k) => E(base[k % base.length])).concat([{ k: 'commit' }, { k: 'crux', v: 'LJ', band: 'mid' }, E('H'), { k: 'fill', min: 14 }]));
      return fixedAny(s, inputs, lists);
    };
    return s;
  }

  // ------------------------------------------------------------------ the fleet
  // each run of tops flush at one height: kit vessels rafted abeam, a gangway clear across each where the line crosses;
  // the hull to the deck is the route (every era), the fit-out over it Iron's claim; ladders wherever a side faces water
  function vessel(kind, a, b, y, hw, Fr, rr, bow) {
    const Bc = Math.ceil(b - a - 1e-6), W = Bc - (kind === 'lighter' ? 1 : 0), gw = 2 * hw + 3;
    const L = kind === 'lighter' ? gw + 7 : kind === 'tug' ? Math.min(22, q2(Math.max(10, (gw + 6) / 0.53))) : Math.min(22, q2(Math.max(14, (gw + 6.5) / 0.7)));
    const g0 = kind === 'lighter' ? 1.5 : kind === 'tug' ? q2(L * 0.68 - gw) : q2(L * 0.1 + 6), uc = g0 + gw / 2, dir = bow, sc = a + Bc / 2;
    const rungs = [];
    for (let t = 1.25; t < 30; t += 2.5) for (const u of [uc + t, uc - t]) if (u > 0.5 && u < L - 0.5 && !(hw >= 2 && Math.abs(Math.abs(u - uc) - hw + 0.75) < 0.6)) rungs.push(u);
    const o = KI.build(kind, rr.int(1, 1 << 30), { L, W, deck: y, gang: [g0, g0 + gw], rails: true, round: true, sheer: 1.5, rungs }), [ox, oz] = Fr.at(sc, -dir * uc), Fo = KI.frame(ox, oz, 0, [dir * Fr.n[0], dir * Fr.n[1]]);
    const clip = (R, y0, y1) => { const ss = [Fr.s(R.x0, R.z0), Fr.s(R.x1, R.z1)], ts = [Fr.t(R.x0, R.z0), Fr.t(R.x1, R.z1)], s0 = Math.max(a, Math.min(...ss)), s1 = Math.min(b, Math.max(...ss)); return s1 - s0 > 1e-6 ? Fr.box(s0, s1, Math.min(...ts), Math.max(...ts), y0, y1) : null; };
    const fitOf = (o) => {
      const hull = [], fit = { cells: [], props: [], thin: [] }, low = (q) => Math.min(q.a[1], q.b[1]) <= y + 1.1, keep = [];
      for (const P of KI.bits(o, Fo)) if (P.type !== 'bits') fit.props.push(P); else for (const [L, on] of [[keep, true], [fit.props, false]]) { const parts = P.parts.filter((q) => q.k === 'pole' && low(q) === on || q.k !== 'pole' && !on); if (parts.length) L.push(Object.assign({}, P, { parts })); }
      for (const q of o.boxes) {
        if ((q.k !== 'c' && q.k !== 'x') || q.tag === 'bulwark') continue;
        const A = clip(Fo.rect(q.s0, q.s1, q.t0, q.t1), q.y0, q.y1);
        if (!A) continue;
        // (a post or mast thick enough to bump into is solid, as the kit builds it, and drawn only where the mask leaves
        // it: nothing is seen that a body passes through; thinner ones are drawn as poles)
        if (q.k === 'x' && Math.min(A[3] - A[0], A[5] - A[2]) >= 0.2) fit.thin.push({ a: A, thin: false, kind: 'post', mat: KI.cellOf(q.m || 'iron') });
        else if (q.k === 'x') (A[1] <= y + 0.6 ? keep : fit.props).push({ type: 'bits', x: (A[0] + A[3]) / 2, y: A[1], z: (A[2] + A[5]) / 2, settle: false, parts: [{ k: 'pole', a: [0, 0, 0], b: [0, A[4] - A[1], 0], r: Math.min(A[3] - A[0], A[5] - A[2]) / 2, m: q.m || 'iron' }] });
        else if (q.tag === 'hull') { if (A[4] > 1e-6) hull.push({ a: A, kind: 'solid', role: 'hull', mat: q.m }); }
        else fit.cells.push({ a: A, v: KI.cellOf(q.m) });
      }
      return { hull, fit, keep };
    };
    const { hull, fit, keep } = fitOf(o);
    // (the kit's own ladders up her sides, each on the side of the beam it faces, moved onto the hull where it is cut short)
    const ladders = o.roles.filter((R) => R.type === 'ladder' && R.exit).map((R) => {
      const [fx, fz] = Fo.at((R.lo + R.hi) / 2, R.e), fs = Fr.s(fx, fz), sg = fs > (a + b) / 2 ? 1 : -1, sh = sg > 0 && fs > b ? b - fs : 0, mv = (A) => [A[0] + sh * Fr.d[0], A[1], A[2] + sh * Fr.d[1], A[3] + sh * Fr.d[0], A[4], A[5] + sh * Fr.d[1]];
      const boxes = o.boxes.filter((q) => q.k === 't' && q.s1 > R.lo - 0.1 && q.s0 < R.hi + 0.1 && Math.min(Math.abs(q.t0 - R.e), Math.abs(q.t1 - R.e)) < 0.2).map((q) => { const Q = Fo.rect(q.s0, q.s1, q.t0, q.t1); return { a: mv([Q.x0, q.y0, Q.z0, Q.x1, q.y1, Q.z1]), kind: 'thin', role: 'rung' }; });
      const F = PA.Prims.frame(Fr.at(fs + sh, Fr.t(fx, fz)), [sg * Fr.d[0], sg * Fr.d[1]]);
      return { sg, boxes, exit: { kind: 'ladder', a: F.box(0, 0.5, -0.5, 0.5, -1.3, R.top), mark: 'fender', face: { x: F.o[0], z: F.o[1], nx: F.d[0], nz: F.d[1], top: R.top } } };
    });
    return { kind, a, b, y, hull, fit, keep, ladders, L, span: [dir * -uc, dir * (L - uc)].sort((p, q) => p - q), refit: (post) => fitOf(post(o)) };
  }
  function fleet(route, inputs) {
    const water = inputs.water || 0, Fr = PA.Prims.frame(inputs.o, inputs.d), groups = [];
    const sOf = (p) => { const bs = p.m.boxes.filter((x) => x.kind !== 'thin'); return bs.length ? [Math.min(...bs.map((x) => Math.min(Fr.s(x.a[0], x.a[2]), Fr.s(x.a[3], x.a[5])))), Math.max(...bs.map((x) => Math.max(Fr.s(x.a[0], x.a[2]), Fr.s(x.a[3], x.a[5]))))] : null; };
    let pier = null, out = null;
    for (const p of route.parts) {
      if (p.kind === 'exit') continue;
      const S = sOf(p), y = p.m.landing.y, hw = (p.m.landing.w || 2) / 2;
      if (!S) continue;
      if (p.role === 'in') { pier = S; continue; }
      if (p.role === 'out') { out = S; continue; }
      const g = groups[groups.length - 1];
      if (p.kind === 'pad' && g && Math.abs(g.y - y) < 1e-6 && Math.abs(g.b - S[0]) < 1e-6) { g.b = S[1]; g.hw = Math.max(g.hw, hw); g.parts.push(p); continue; }
      groups.push({ a: S[0], b: S[1], y, hw, parts: [p] });
    }
    const kinds = (y) => (y > 3.25 ? ['coaster'] : y < 2.75 ? ['lighter', 'tug'] : ['lighter', 'tug', 'coaster']);
    for (const g of groups) {
      g.rr = new PA.RNG(PA.hashInt(Math.round(g.a * 2) * 7919 + Math.round(g.y * 4), 0xf1ee7)); g.plan = [];
      const ks = kinds(g.y);
      for (let a = g.a; a < g.b - 1e-6;) {
        const rem = g.b - a, fits = ks.filter((k) => rem >= BEAM[k][0] - 1e-6 && rem <= BEAM[k][1] + 1e-6), k = fits.length ? g.rr.pick(fits) : rem < BEAM[ks[0]][0] ? ks[0] : g.rr.pick(ks);
        const b = fits.length || rem < BEAM[k][0] ? g.b : a + Math.min(Math.floor(BEAM[k][1]), Math.max(Math.ceil(BEAM[k][0]), rem - 3));
        g.plan.push([k, a, b]);
        a = b;
      }
    }
    groups.forEach((g, gi) => {
      const vs = g.plan.map(([k, a, b]) => vessel(k, a, b, g.y, g.hw, Fr, g.rr, inputs.bow || 1));
      for (const p of g.parts) { p.m.boxes = p.m.boxes.filter((x) => x.kind === 'thin'); p.afloat = gi; }
      const p0 = g.parts[0];
      p0.m.boxes.push(...vs.flatMap((v) => v.hull));
      p0.fleet = { cells: vs.flatMap((v) => v.fit.cells), props: vs.flatMap((v) => v.fit.props), thin: vs.flatMap((v) => v.fit.thin), keep: vs.flatMap((v) => v.keep), refit: (post) => { const fs = vs.map((v) => v.refit(post)); return { cells: fs.flatMap((f) => f.fit.cells), props: fs.flatMap((f) => f.fit.props), thin: fs.flatMap((f) => f.fit.thin), keep: fs.flatMap((f) => f.keep) }; } };
      g.vs = vs;
    });
    // ladders up every side that faces water
    const ends = [pier && pier[1], ...groups.flatMap((g) => g.vs.flatMap((v) => [v.a, v.b])), out && out[0]];
    groups.forEach((g, gi) => g.vs.forEach((v, vi) => {
      const m = new PA.Prims.Move('exit', 'easy', {}, Fr, { y: v.y, base: water - 4 }), lo = ends.indexOf(v.a) !== ends.lastIndexOf(v.a), hi = ends.indexOf(v.b) !== ends.lastIndexOf(v.b);
      for (const l of v.ladders) if (!(l.sg < 0 ? lo : hi)) { m.boxes.push(...l.boxes); m.exits.push(l.exit); }
      if (m.boxes.length) route.parts.push({ kind: 'exit', m: m.done({}, { s0: v.a, s1: v.b, y: v.y, w: 2 }, {}), lane: 0, id: 'f' + gi + '.' + vi });
    }));
    // (the grammar's ladders up the pier head's sides; none up the middle of a deck)
    route.parts = route.parts.filter((x) => !(x.kind === 'exit' && route.parts.some((q) => q.afloat !== undefined && x.id === q.id + 'y')));
    // (the crux: any move across its gap)
    for (const c of route.crux) {
      const B = groups.findIndex((g) => g.parts.includes(c)), A = groups[B - 1], G = groups[B];
      if (A && G) c.danger = [Fr.box(A.a, G.b, -20, 20, water - 1, Math.max(A.y, G.y) + 12)];
    }
    route.fleet = groups.map((g) => g.vs.map((v) => ({ kind: v.kind, a: v.a, b: v.b, y: v.y, L: v.L, span: v.span })));
    hulls(route, inputs, ['out'], (p) => p.afloat === undefined);
  }
  const FLEET = { objects: { vessel: { weight: 1, claims: (lane, i) => (lane[i].part.fleet ? { n: 1, size: 3, build: () => lane[i].part.fleet } : null) } }, dress() {} };
  const FLEET_S = { objects: { vessel: { weight: 1, claims: (lane, i) => (lane[i].part.fleet ? { n: 1, size: 3, build: () => PA.KitSail.fleet(lane[i].part.fleet) } : null) } }, dress() {} };

  // ------------------------------------------------------------------ the Guard
  // a hulk moored across the end of the line, its deck a climb up from the approach: up its welded rungs, a kick onto
  // its deckhouse, or a catch and a catch up its sides; the deck a rest the sea's ways leave from
  function guardSpec() {
    const s = {
      id: 'guard', place: 'guard', tier: 'sea', catch: 'water', gen: 'hub', difficulty: 1, keepRest: true, kit: seaKit, sides: true, hull: true, shape: hulls, crux: { type: 'P', options: [], count: 0 },
      grammar: { turn: 0 }, time: [3, 90], rest: false,
      nodes: (r) => r.pick([[E('K', 'easy')], [E('C'), E('C')], [E('F', 'easy')]]),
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
    crane: { after: [1, 3, 0, 2], high: 15.5, low: [1.5, 11.5], lowEnd: [4.5, 10.25], first: (r) => E(r && r.next() < 0.4 ? 'LJ' : 'H', 'mid'), cruxOpts: ['LJ', 'Ba'], W: { H: 3, LJ: 4, C: 1, V: 1, K: 0.5 }, arms: [[E('C'), E('H')], [E('Ba'), E('C')], [E('K'), E('LJ', 'mid'), E('H')], [E('H'), E('C'), E('H', 'mid')], [E('V'), E('H'), E('C')], [E('LJ', 'mid'), E('V'), E('V')], [E('H'), E('LJ', 'mid'), E('K')]] },
    container: { lift: ['C', 'V', 'H', 'K', 'LJ'], after: [1, 3, 0, 2], high: 15.5, low: [0.75, 11.5], lowEnd: [4.5, 10.25], first: () => RO(), cruxOpts: ['LJ'], W: { H: 3, LJ: 3, C: 1.5, V: 1.5, K: 0.5 }, arms: [[E('C'), E('H')], [E('K'), E('LJ', 'mid')], [E('V'), E('H'), E('C')], [E('H'), E('C'), E('H', 'mid')], [E('LJ', 'mid'), E('C')], [E('V'), E('V'), E('LJ', 'mid')], [E('H'), E('H'), E('C')], [E('C'), E('V'), E('LJ', 'mid'), E('LJ', 'mid')], [E('K'), E('H', 'mid'), E('LJ')]] },
    spit: { lift: ['C', 'V', 'H', 'LJ'], after: [1, 2, 0, 1], high: 15, low: [0.75, 11], lowEnd: [4.5, 10], first: () => RO(), cruxOpts: ['Ba', 'LJ'], W: { H: 3, LJ: 3, V: 1.5, C: 1.5 }, arms: [[E('C'), E('H')], [E('H'), E('LJ', 'mid'), E('C')], [E('H'), E('V'), E('C')], [E('LJ', 'mid'), E('C')], [E('V'), E('V'), E('H')], [E('C'), E('LJ', 'mid'), E('H', 'mid')], [E('V'), E('LJ', 'mid'), E('V'), E('H')], [E('H', 'mid'), E('C')], [E('C'), E('H'), E('H', 'mid'), E('LJ', 'mid')], [E('LJ', 'mid'), E('V'), E('H')]] },
    graving: { lift: true, after: [1, 3, 0, 2], high: 14.5, low: [0.75, 10], lowEnd: [4.5, 9.25], first: () => ({ k: 'e', v: 'Ro', band: 'easy' }), cruxOpts: ['Ro'], W: { H: 3, LJ: 2, V: 2, C: 2 }, arms: [[E('H'), E('C')], [E('Ba'), E('C')], [E('V'), E('H'), E('C')], [E('C'), E('LJ', 'mid'), E('H')], [E('V'), E('V'), E('H', 'mid')]] },
  };
  // two arms of a split that can climb to one height (within a metre and a half down and 3 m up, as embed asks)
  const sums = (arm) => arm.reduce((S, n) => { const out = new Set(); for (const a of S) for (const d of Gr().domain(n.v, n.band)) out.add(Math.round((a + d.dy) * 4) / 4); return out; }, new Set([0]));
  function pairOf(r, arms) {
    const ks = shuffleArr(r, arms.map((_, i) => i)), H = arms.map((a) => [...sums(a)].filter((v) => v >= -1.5 && v <= 3));
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) if (H[ks[i]].some((v) => H[ks[j]].includes(v))) return [ks[i], ks[j]];
    return ks.slice(0, 2);
  }
  function optSpec(place, side, cruxOpts) {
    const O = OPT[place], opts = (cruxOpts || O.cruxOpts).filter((v) => O.cruxOpts.includes(v));
    const s = {
      id: place, place, tier: 'sea', catch: 'water', gen: 'yard', difficulty: 2, tries: 12, keepRest: true, commitSame: true, kit: seaKit, sides: true, hull: true, shape: hulls, high: O.high, low: O.low, lowEnd: O.lowEnd, climbCls: 2,
      crux: { type: 'L', options: opts.length ? opts : O.cruxOpts, count: 1 }, grammar: { turn: 0, sep: 11 }, time: [30, 300], rest: false,
      nodes: (r) => {
        const lowE = (n) => Array.from({ length: n }, () => E(pickW(r, O.W), r.next() < 0.6 ? 'easy' : 'mid'));
        const fix = (ns) => { for (let k = 1; k < ns.length; k++) if (ns[k - 1].v === 'V' && ns[k].k === 'e' && ns[k].v !== 'H') ns[k] = E('H'); return ns; };
        const pair = pairOf(r, O.arms), arms = pair.map((i) => JSON.parse(JSON.stringify(O.arms[i])));
        const v = r.pick(s.crux.options), wr = v === 'WR' ? [E('WR', 'easy')] : [], split = { k: 'split', arms }, mid = lowE(side ? r.int(O.after[0], O.after[1]) : r.int(0, 1));
        const so = side || 1, turn = side ? [{ k: 'turn', side: -side }] : [];
        // (the middle way on heads in from the first: fewer low moves, or it is past the quay before its crux)
        const n0 = side ? r.int(1, 2) : 1, n1 = side ? r.int(O.after[2], O.after[3]) : r.int(0, 1);
        const before = lowE(n0), tail = v === 'Ro' ? [{ k: 'turn', side: -so }] : [E('C'), ...r.pick([[RO(), RO()], [RO(), E('H', 'mid'), RO()], [RO(), E('LJ', 'mid'), RO()]])];
        return fix([O.first(r), ...(O.lift ? [E(O.lift === true ? 'C' : r.pick(O.lift))] : []), ...before.slice(O.lift ? 1 : 0), ...turn, ...mid, split, ...(r.next() < 0.3 ? [{ k: 'rest' }] : []), ...lowE(n1), ...(r.next() < 0.4 ? [{ k: 'rest' }] : []), ...wr, { k: 'climb' }, ...(v === 'Ro' ? [{ k: 'turn', side: so }] : []), { k: 'commit' }, { k: 'crux', v, band: 'hard', len: v === 'Ro' ? 10 : undefined }, ...tail, { k: 'fill', min: 12 }]);
      },
    };
    s.canonical = (inputs) => {
      const lists = [];
      for (const v of [...new Set([s.crux.options[0], 'LJ'])].filter((v) => v !== 'Ro')) for (const j of [1, 2, 0, 3]) for (const i of [1, 2, 0, 3]) lists.push([O.first(), ...Array.from({ length: i }, () => E('H')), ...(side ? [{ k: 'turn', side: -side }] : []), E('C'), E('V'), E('H'), ...Array.from({ length: j }, () => E('H')), { k: 'rest' }, { k: 'climb' }, { k: 'commit' }, { k: 'crux', v, band: 'hard' }, E('C'), { k: 'e', v: 'Ro', band: 'easy' }, { k: 'e', v: 'Ro', band: 'easy' }, { k: 'fill', min: 12 }]);
      return fixedAny(s, inputs, lists);
    };
    return s;
  }

  // ------------------------------------------------------------------ the anchors
  // the landmark object each option is announced by, standing beyond its route at the basin's outer side: a hammerhead
  // crane over Crane Basin, the floating dock with its flood-light towers over the Graving Docks
  // (the middle way's stands on the quay where it comes in, a gantry over its berth or a crane beside it: only those may)
  const ANCHOR = {
    crane: { kind: 'hammerhead', cls: 'arm-horizontal', s: -44, t: 50, quay: { s: -5, t: 9, P: (r) => ({ H: qy(r.range(20, 24)), J: q2(r.range(18, 24)), ladders: false }) }, P: (r) => ({ H: qy(r.range(20, 24)), J: q2(r.range(18, 24)) }) },
    graving: { kind: 'floatdock', cls: 'wide-low', s: -58, t: 56, P: () => ({ L: 34, W: 16, wh: 10, ship: true }) },
    container: { kind: 'gantry', cls: 'wide-high', s: -46, t: 50, quay: { s: -4, t: 0, P: (r) => ({ span: q2(r.range(21, 23)), H: 15, over: 3, back: 3, ladders: false }) }, P: (r) => ({ span: q2(r.range(16, 18)), H: 15, over: q2(r.range(9, 11)) }) },
    spit: { kind: 'steamcrane', cls: 'arm-low', s: -50, t: 52, P: (r) => ({ J: q2(r.range(14, 16)), M: q2(r.range(5.5, 6.5)) }) },
  };
  const QUAYED = Object.keys(ANCHOR).filter((k) => ANCHOR[k].quay);
  const anchorAt = (A, side, m, mid) => (side ? { s: A.s, t: side * (A.t + (mid ? 10 : 0)), y: 0, P: A.P } : { s: AT.quay + A.quay.s, t: A.quay.t * m, y: 0, P: A.quay.P || A.P });
  // an object's solids: its cells on a grid of a metre, runs up each column merged along x, the biggest 44 (for the
  // far layer: thin chords and truss posts count as the metre they stand in)
  function solidsOf(o, Fo) {
    const occ = new Map(), mat = { stone: 'soot', oxide: 'plate', brick: 'brick', yellow: 'plate' };
    for (const b of o.boxes) {
      if ((b.k !== 'c' && !(o.sailed && b.k === 'x')) || b.y1 <= 0) continue;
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

  // ------------------------------------------------------------------ the hulls
  // Every low top a jump lands on is a hull afloat, in every era: under its deck and a rubbing strake its ends rake
  // back to the keel (the bow sharper than the stern), wherever an end stands free (no other top against it, no rung
  // or hold on it); its sides stay plumb for the ladders up them. Each layer no longer than the one over it: nothing
  // a raked end makes is a top.
  function hulls(route, inputs, pads, only) {
    const water = inputs.water || 0, solid = [], thin = [];
    for (const p of route.parts) for (const b of p.m.boxes) (b.kind === 'thin' ? thin : solid).push(b.a);
    const free = (a, ax, e) => {
      const f = e > 0 ? a[ax + 3] : a[ax], o = 2 - ax, near = (q) => q[o] < a[o + 3] - 1e-6 && q[o + 3] > a[o] + 1e-6 && q[4] > water;
      return !solid.some((q) => q !== a && Math.abs((e > 0 ? q[ax] : q[ax + 3]) - f) < 1e-6 && near(q)) && !thin.some((q) => Math.abs((e > 0 ? q[ax] : q[ax + 3]) - f) < 0.2 && near(q));
    };
    for (const p of route.parts) {
      if (p.kind === 'exit' || (only && !only(p)) || !(p.kind === 'move' ? Gr().isGap(p.v) : p.role === 'rest' || (pads || []).includes(p.role)) || p.m.landing.y - water > 10) continue;
      const Fp = p.F || p.m.F, ax = Math.abs(Fp.d[0]) > 0.5 ? 0 : 2, sg = ax === 0 ? Math.sign(Fp.d[0]) : Math.sign(Fp.d[1]), out = [];
      for (const b of p.m.boxes) {
        const a = b.a, len = a[ax + 3] - a[ax], h = PA.hashInt(Math.round(a[0] * 2) * 7919 + Math.round(a[2] * 2), 0xb0);
        if (b.kind === 'thin' || Math.abs(a[4] - p.m.landing.y) > 1e-6 || len < 3) { out.push(b); continue; }
        const bowE = h & 1 ? sg : -sg, rk = { [bowE]: 1.6, [-bowE]: 0.8 }, cap = { [bowE]: Math.min(4, q2(len * 0.35)), [-bowE]: Math.min(2, q2(len * 0.2)) };
        for (const e of [-1, 1]) if (!free(a, ax, e)) cap[e] = 0;
        // (and short of every ladder up its sides: their rungs on plating to the water)
        const o = 2 - ax;
        for (const q of thin) if (q[ax] < a[ax + 3] && q[ax + 3] > a[ax] && (Math.abs(q[o] - a[o + 3]) < 0.2 || Math.abs(q[o + 3] - a[o]) < 0.2 || Math.abs(q[o] - a[o]) < 0.2 || Math.abs(q[o + 3] - a[o + 3]) < 0.2)) for (const e of [-1, 1]) {
          const d = e > 0 ? a[ax + 3] - q[ax + 3] : q[ax] - a[ax];
          cap[e] = Math.max(0, Math.min(cap[e], Math.floor((d - 0.5) / 0.5) * 0.5));
        }
        if (!cap[1] && !cap[-1]) { out.push(b); continue; }
        const yk = a[4] - 0.5, rows = [[yk, a[4], 0, 0]];
        for (let y = yk; y > a[1] + 1e-6; y -= 0.25) {
          const d = yk - y + 0.25, i0 = Math.min(cap[-1], Math.floor((d * rk[-1]) / 0.5) * 0.5), i1 = Math.min(cap[1], Math.floor((d * rk[1]) / 0.5) * 0.5), last = rows[rows.length - 1];
          if (last[2] === i0 && last[3] === i1) last[0] = y - 0.25; else rows.push([y - 0.25, y, i0, i1]);
        }
        for (const [y0, y1, i0, i1] of rows) { const q = a.slice(); q[1] = Math.max(a[1], y0); q[4] = y1; q[ax] += i0; q[ax + 3] -= i1; out.push(Object.assign({}, b, { a: q, hull: true })); }
      }
      p.m.boxes = out;
    }
  }
  const Gr = () => PA.Grammar;

  // ------------------------------------------------------------------ the Iron skin
  // What each top of a sea zone is in the Iron era. Every top a jump lands on is a vessel moored in the line (a lighter,
  // a pontoon, a coaster), and every top a face climbs to is part of the one it rose from: a hatch coaming, a deckhouse,
  // a forecastle; up out of the sea's reach, the crane's tower and jib in Crane Basin, the floating dock's wing walls
  // in the Graving Docks. Hulls are plate to the water and dark under it, with a boot-top at the waterline and a
  // rubbing band under the deck; decks are plate, superstructure pale with a band of windows. Mooring lines run off the
  // decks, a lantern sits at the edge of every landing, and a lamp on a post marks every way out of the sea. Paint and props only: the route's boxes are as zcheck proved them.
  const HULLS = ['black', 'plate', 'oxide', 'black', 'rust'];
  const seaKit = () => ({ objects: {}, dress() {} });
  function skin(res, place) {
    const C = KI.cellOf, parts = res.route.parts, byId = new Map(parts.map((p) => [p.id, p])), r = new PA.RNG(PA.hashInt(res.seed, PA.hashStr(res.spec.id) ^ 0x5c1));
    const vessel = new Map(), lanes = new Map();
    let nv = 0;
    for (const p of parts) {
      if (p.kind === 'exit') continue;
      const prev = lanes.get(p.lane), gap = p.kind === 'move' && PA.Grammar.isGap(p.v) || p.v === 'Ro' || prev === undefined || p.role === 'meet' || p.role === 'part';
      const v = gap ? { n: nv++, hull: HULLS[r.int(0, HULLS.length - 1)], parts: [] } : prev;
      v.parts.push(p); vessel.set(p.id, v); lanes.set(p.lane, v);
    }
    const climbAt = parts.findIndex((p) => p.climb), high = (p) => climbAt >= 0 && parts.indexOf(p) >= climbAt && p.kind !== 'exit' && p.m.landing.y > 9;
    const what = (p) => {
      if (place === 'line' && p.role === 'in') return 'pier';
      if (high(p)) return place === 'graving' ? (p.crux && p.v === 'Ro' ? 'floor' : 'wing') : place === 'spit' ? 'wreck' : p.climb ? 'tower' : 'jib';
      if (place === 'graving' && p.v === 'Ro' && p.crux) return 'floor';
      if (place === 'container' && p.kind === 'move' && Gr().isFace(p.v)) return 'box';
      if (place === 'spit' && p.kind === 'move' && Gr().isFace(p.v)) return 'wreck';
      if (p.kind === 'move' && (p.v === 'C' || p.v === 'K' || p.v === 'F')) return 'house';
      if (p.kind === 'move' && p.v === 'V') return 'hatch';
      if (p.m.landing.y <= 1.75) return 'pontoon';
      return 'hull';
    };
    for (const b of res.inst.boxes) {
      if (b.layer !== 'route' || b.kind === 'thin') continue;
      const p = byId.get(b.src);
      if (b.mat) { b.v = C(b.mat); continue; }
      if (!p || p.kind === 'exit') { if (p && p.kind === 'exit') { b.v = C('oxide'); b.bands = [[b.a[4] - 0.25, b.a[4], C('pale')]]; } continue; }
      const y = b.a[4], k = what(p), hull = (vessel.get(p.id) || { hull: 'black' }).hull;
      if (k === 'pier') { b.v = C('stone'); b.bands = [[-9, 0.5, C('soot')], [y - 0.25, y, C('pale')]]; }
      else if (k === 'hull') { b.v = C(hull); b.bands = [[-9, 0, C('rust')], [0, 0.5, C('oxblood')], [y - 0.75, y - 0.5, C(hull === 'black' ? 'oxide' : 'black')], [y - 0.25, y, C('deck')]]; }
      else if (k === 'pontoon') { b.v = C('oxide'); b.bands = [[-9, 0, C('rust')], [y - 0.25, y, C('deck')]]; }
      else if (k === 'hatch') { b.v = C(hull); b.bands = [[-9, 0, C('rust')], [0, 0.5, C('oxblood')], [y - 1.25, y - 0.25, C('oxide')], [y - 0.25, y, C('deck')]]; }
      else if (k === 'house') { b.v = C(hull); b.bands = [[-9, 0, C('rust')], [0, 0.5, C('oxblood')], [y - 2.5, y, C('pale')], [y - 1.5, y - 1, C('glass')], [y - 0.25, y, C('deck')]]; }
      else if (k === 'tower') { b.v = C('black'); b.bands = [[-9, 1, C('stone')]]; for (let g = 3; g < y - 0.5; g += 2.5) b.bands.push([g, g + 0.5, C('yellow')]); b.bands.push([y - 0.5, y, C('yellow')]); b.edges = [1, C('yellow')]; }
      else if (k === 'jib') { b.v = C('black'); b.bands = [[-9, 1, C('stone')], [y - 1, y, C('yellow')]]; for (let g = 3; g < y - 1.5; g += 2.5) b.bands.push([g, g + 0.5, C('yellow')]); b.edges = [1, C('yellow')]; }
      else if (k === 'wing') { b.v = C('oxide'); b.bands = [[-9, 0.5, C('black')], [y - 0.5, y, C('black')]]; }
      else if (k === 'box') { const c = C('box' + (1 + (vessel.get(p.id) || { n: 0 }).n % 4)); b.v = C(hull); b.bands = [[-9, 0, C('rust')], [0, 0.5, C('oxblood')]]; for (let g = y - 2.75; g > (p.m.y0 || 0) - 0.01; g -= 2.75) b.bands.push([g + 0.25, g + 2.5, c], [g, g + 0.25, C('black')]); b.bands.push([y - 0.25, y, C('black')]); }
      else if (k === 'wreck') { b.v = C('black'); b.bands = [[-9, 0.75, C('oxide')], [y - 0.5, y, C('rust')]]; for (let g = 2; g < y - 1; g += r.range(1.5, 3)) b.bands.push([g, g + 0.25, C(r.next() < 0.5 ? 'rust' : 'oxide')]); }
      else if (k === 'floor') { b.v = C('stone'); b.bands = [[y - 0.25, y, C('soot')]]; }
    }
    // the props: mooring lines off the ends, a lamp at every way out, and a lantern set down at the far edge of every
    // landing the way jumps to, so a line of lights leads on through the fog (nothing standing on a deck a body walks through)
    const props = [], pole = (a, q, rad, m) => ({ k: 'pole', a, b: q, r: rad, m });
    for (const v of new Set(vessel.values())) {
      if (v.parts.some((q) => q.afloat !== undefined || q.role === 'in')) continue;
      const p = v.parts.find((q) => q.kind === 'move' || q.role === 'rest' || q.role === 'in') || v.parts[0], L = p.m.landing, F = p.F || p.m.F, y = L.y;
      if (y > 7 || (L.s1 - L.s0) < 4) continue;
      const side = r.sign();
      const [mx, mz] = F.at(L.s0 + 0.3, (L.t || 0) - side * ((L.w || 2) / 2)), [wx, wz] = F.at(L.s0 + 1.5, (L.t || 0) - side * ((L.w || 2) / 2 + 2.5));
      props.push({ type: 'bits', x: mx, y, z: mz, settle: false, parts: [pole([0, -0.1, 0], [wx - mx, -y, wz - mz], 0.03, 'rope')] });
    }
    for (const p of parts) {
      if (p.kind !== 'move' || !(PA.Grammar.isGap(p.v) || p.v === 'Ro') || p.m.landing.y > 12) continue;
      const L = p.m.landing, F = p.F || p.m.F, sd = r.sign(), [x, z] = F.at(Math.max(L.s0 + 0.3, L.s1 - 0.35), (L.t || 0) + sd * Math.max(0, (L.w || 2) / 2 - 0.35));
      props.push({ type: 'lamp', x, y: L.y, z, chain: 0, s: 1.1, light: 'riding' });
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
      if (x.kind !== 'ladder' || !x.face || (place === 'line' && parts.some((p) => p.afloat !== undefined))) continue;
      const f = x.face, q = (n, a) => [f.nx * n - f.nz * a, f.nz * n + f.nx * a], [u0, w0] = q(0, 0.42), [u1, w1] = q(0.2, 0.72), lo = x.a[1] + 1 - f.top;
      props.push({ type: 'bits', x: f.x, y: f.top, z: f.z, settle: false, parts: [{ k: 'box', a: [Math.min(u0, u1), lo, Math.min(w0, w1)], b: [Math.max(u0, u1), -0.3, Math.max(w0, w1)], m: 'bone' }] });
    }
    // the lamps that mean something: the crux's take-off and the Guard's deck (the crane's cab has its own)
    const post = (x, y, z, h, light, sz) => { props.push({ type: 'bits', x, y, z, settle: false, parts: [pole([0, 0, 0], [0, h, 0], 0.07, 'iron')] }); props.push({ type: 'lamp', x, y: y + h, z, chain: 0.1, s: sz, light }); };
    for (const p of res.route.crux) { const L = p.m.landing, [x, z] = p.F.at(-1, ((p.w0 || L.w || 3) / 2 - 0.4) * (r.next() < 0.5 ? -1 : 1)); post(x, p.m.y0, z, 2.4, 'arc', 1.6); }
    if (place === 'guard') {
      const o = res.route.parts.find((p) => p.role === 'out'), L = o.m.landing, F = o.m.F, hw = (L.w || 6) / 2, [x, z] = F.at(L.s0 + 1, (L.t || 0) + hw - 0.6);
      post(x, L.y, z, 3.2, 'tended', 2.2);
      // the shift bell (design §5.3): hung in an iron frame at the deck's far corner, its rope down
      const [bx, bz] = F.at(L.s1 - 1, (L.t || 0) - hw + 0.8), [ux, uz] = [F.n[0] * 0.7, F.n[1] * 0.7];
      // (hung over a head, so it is plainly something to walk under)
      props.push({ type: 'bits', x: bx, y: L.y, z: bz, settle: false, parts: [pole([-ux, 0, -uz], [-ux, 3.1, -uz], 0.06, 'iron'), pole([ux, 0, uz], [ux, 3.1, uz], 0.06, 'iron'), pole([-ux, 3.1, -uz], [ux, 3.1, uz], 0.06, 'iron'),
        { k: 'rock', a: [-0.32, 2.35, -0.32], b: [0.32, 3.05, 0.32], m: 'clay' }, pole([0, 2.4, 0], [0, 1.2, 0], 0.015, 'rope')] });
    }
    for (const p of parts) if (p.fleet) props.push(...(p.fleet.sail || p.fleet).keep);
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
      this.m = m; this.opts = opts;
      this.legs = []; this.zones = {}; this.done = false; this.it = null;
    }
    // the ways on from the Guard and their cruxes: opts.options, or the middle one of the planner's draw (opts.plan(): its
    // graph, read when first wanted), or Crane Basin straight in; side: -1, 0 or 1 across the frame
    get options() { if (!this._options) this.draw(); return this._options; }
    get cruxes() { if (!this._options) this.draw(); return this._cruxes; }
    get lineCrux() { return this.cruxes.line || ['H', 'LJ', 'Ba']; }
    draw() {
      const o = this.opts, G = typeof o.plan === 'function' ? o.plan() : o.plan, SX = { L: -1, C: 0, R: 1 };
      let opts = o.options, cruxes = {};
      const sea = G && G.nodes ? Object.values(G.nodes).filter((n) => n.tier === 'sea' && n.kind === 'zone' && OPT[n.place]).sort((a, b) => SX[a.sector] - SX[b.sector]) : [];
      if (!opts && sea.length) {
        opts = sea.map((n) => ({ place: n.place, side: SX[n.sector] * (G.mirror || 1) }));
        const c = opts.find((q) => q.side === 0), sw = c && !QUAYED.includes(c.place) && opts.find((q) => q.side && QUAYED.includes(q.place));
        if (sw) [c.place, sw.place] = [sw.place, c.place];
        // (only the middle way is built: the opening is one straight line in from the Guard to the quay, no fork. The
        // planner still draws three, so the rest of the island draws as it always has)
        opts = [c || opts[(opts.length - 1) >> 1]];
        for (const n of sea) if (n.inputs && n.inputs.crux) cruxes[n.place] = n.inputs.crux;
        if (G.nodes.line && G.nodes.line.inputs && G.nodes.line.inputs.crux) cruxes.line = G.nodes.line.inputs.crux;
      }
      this._options = opts || [{ place: 'crane', side: 0 }];
      this._cruxes = Object.assign(cruxes, o.cruxes || {});
    }
    // the landmark each way on is announced by: where it stands and what it is
    get anchors() {
      if (this._anchors) return this._anchors;
      const F = this.F, a = [F.a[0], F.a[1]];
      return (this._anchors = this.options.map((o) => {
        const A = ANCHOR[o.place], at = anchorAt(A, o.side, this.m, this.options.some((q) => !q.side)), ar = new PA.RNG(PA.hashInt(this.seed, PA.hashStr(o.place) ^ 0xa1c)), [x, z] = F.at(at.s, at.t);
        const obj = (PA.kitOf ? PA.kitOf(this.era) : PA.KitIron).build(A.kind, PA.hashInt(this.seed, 0xa2 + PA.hashStr(o.place)), at.P(ar), undefined, 'mark'), bb = obj.bbox;
        const [ox, oz] = F.at(at.s - (bb.s0 + bb.s1) / 2, at.t - (bb.t0 + bb.t1) / 2), Fo = KI.frame(ox, oz, at.y, a);
        return { place: o.place, side: o.side, kind: A.kind, cls: A.cls, obj, F: Fo, x, z, solids: solidsOf(obj, Fo) };
      }));
    }
    // the Ship (design §5.3; the kit's 40–60 m ship, the hero object), re-plated and fitting out: moored beyond Crane Basin's hammerhead where Crane Basin is a way
    // beside the middle (when ways are given); else on the Graving Docks' floating dock (its anchor carries her); else off the pier
    get ship() {
      if (this._ship !== undefined) return this._ship;
      const F = this.F, cr = this.options.find((o) => o.place === 'crane' && o.side), mid = this.options.some((q) => !q.side);
      if (!cr && this.options.some((o) => o.place === 'graving')) return (this._ship = null);
      const at = cr ? { s: ANCHOR.crane.s + 4, t: cr.side * (ANCHOR.crane.t + (mid ? 10 : 0) + 15) } : { s: AT.pier - 19, t: 22 * this.m };
      const obj = (PA.kitOf ? PA.kitOf(this.era) : PA.KitIron).build('ship', PA.hashInt(this.seed, 0x5419), {}), bb = obj.bbox, [ox, oz] = F.at(at.s - (bb.s0 + bb.s1) / 2, at.t - (bb.t0 + bb.t1) / 2), Fo = KI.frame(ox, oz, 0, [F.a[0], F.a[1]]);
      return (this._ship = { obj, F: Fo, solids: solidsOf(obj, Fo), at });
    }
    // the order the ways on are made in: the middle one first, those beside it kept clear of it
    get order() { return this.options.slice().sort((p, q) => Math.abs(p.side) - Math.abs(q.side)); }
    dress(res, spec, inputs) { res.args = [spec, inputs]; for (const q of [res.report, res.greyReport]) if (q) q.G = q.W = null; return this.era === 'I' ? skin(res, res.spec.place) : this.era === 'R' ? PA.KitRuin.reskin(skin(res, res.spec.place)) : this.era === 'S' && PA.KitSail ? PA.KitSail.reskin(skin(res, res.spec.place)) : res; }
    dir(sign) { return [sign * this.F.a[0], sign * this.F.a[1]]; }
    across(sign) { return [sign * this.F.b[0], sign * this.F.b[1]]; }
    get pierStart() { const [x, z] = this.F.at(AT.pier + 2, 0); return { x, z, y: 2.5 }; }

    // the whole sea, a slice at a time, in the order it is met
    *gen() {
      if (!this.zones.guard) yield* this.guard();
      yield* this.line();
      for (const o of this.order) yield* this.option(o);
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
      const F = this.F, q = F.s.bind(F), o = F.at(AT.pier, 0), leg = { cruxOpts: this.lineCrux, n: Math.max(1, Math.round((AT.guard - AT.pier - 5 - 14) / 11)) };
      const outPad = (tu) => { const len = q2(AT.guard - q(...tu.o)); return len >= 4.5 && len <= 20 ? [len, 5] : null; };
      const inputs = { o, d: this.dir(1), y: 2.5, water: AT.water, bow: this.opts.bow ? this.opts.bow() : 1, embed: { yRange: [1.5, 5], yEnd: [AT.approach, AT.approach], inPad: [5, 5], outPad, fillTo: (tu) => AT.guard - q(...tu.o) } };
      const spec = legSpec(leg), res = this.dress(yield* Zs.generate(spec, inputs, { seed: this.seed, era: this.era }), spec, inputs);
      this.legs.push(res);
      const op = res.route.parts.find((p) => p.role === 'out');
      this.approach = { o: F.at(q(...op.m.F.o) - op.len, 0), y: op.m.y0, len: op.len };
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
      // (with a way on down the middle, clear of the ways on made before it by four metres, and of every landmark but its own)
      const keep = [], mid = this.options.some((q) => !q.side);
      // (as the walls of the box round each, from the water to 4 m over its tops: a way crossing in is a way crossing them)
      if (mid) for (const p of this.order.slice(0, this.order.indexOf(o))) {
        const u = [1e9, 1e9, -1e9, -1e9], y1 = [AT.water + 1];
        for (const pt of this.zones[p.place].route.parts) {
          if (pt.kind === 'exit' || pt.role === 'in') continue;
          for (const b of pt.m.boxes) if (b.kind !== 'thin' && Math.hypot((b.a[0] + b.a[3]) / 2 - D.c[0], (b.a[2] + b.a[5]) / 2 - D.c[1]) > 14) { u[0] = Math.min(u[0], b.a[0]); u[1] = Math.min(u[1], b.a[2]); u[2] = Math.max(u[2], b.a[3]); u[3] = Math.max(u[3], b.a[5]); y1.push(b.a[4]); }
        }
        if (u[0] > u[2]) continue;
        const [x0, z0, x1, z1] = [u[0] - 4, u[1] - 4, u[2] + 4, u[3] + 4], y = Math.max(...y1) + 4, w = AT.water;
        keep.push([x0, w, z0, x0 + 0.5, y, z1], [x1 - 0.5, w, z0, x1, y, z1], [x0, w, z0, x1, y, z0 + 0.5], [x0, w, z1 - 0.5, x1, y, z1]);
      }
      if (mid) for (const A of this.anchors) if (A !== an) for (const q of A.solids) keep.push(q.a);
      if (this.ship) for (const q of this.ship.solids) keep.push(q.a);
      const inputs = { o: D.c, d: o.side ? this.across(o.side) : this.dir(1), y: D.y, water: AT.water, keep: keep.length ? keep : undefined, anchor: { solids: an.solids.map((s) => s.a), boxes: an.solids.map((s) => s.a) }, embed: { yEnd: [AT.quayTop, AT.quayTop], yLow: 1, inPad: [mid && o.side ? 12 : 4, 5], outPad, fillTo: (tu) => AT.quay - q(...tu.o) } };
      this.zones[o.place] = this.dress(yield* Zs.generate(spec, inputs, { seed: this.seed, era: this.era }), spec, inputs);
    }
    // every zone made, in order
    all() { return [...this.legs, ...['guard', ...this.order.map((o) => o.place)].map((k) => this.zones[k]).filter(Boolean)]; }
  }

  PA.SeaZones = { hulls, AT, LINE_W, skin, seaKit, legSpec, guardSpec, optSpec, solidsOf, Sea, ANCHOR, OPT };
})(typeof globalThis !== 'undefined' ? globalThis : this);
