// zones_town.js — the town under the first cliff (design v4 §8.3): its streets, lots and roofs grown from the quay
// (growth.js, wfc.js), and three ways up it over what is built there, each a zone (zones.js) fitted to the ground: the
// Rooftops, the Ropewalk & Hoist and the Chapel & Cut; and the Scree, the long walk round. What is built is handed to
// the tiles lazily, the first time a tile wants a site the town reaches. Pure.
(function (root) {
  'use strict';
  const PA = root.PA, P = PA.Prims, Zs = PA.Zones, Gr = PA.Grammar;
  const XZ = 0.5, YL = 0.25, SITE = 24, PITCH = P.PITCH;
  const sn = (v) => Math.round(v / XZ) * XZ, qy = (v) => Math.round(v / YL) * YL, qd = (v) => Math.floor(v / YL + 1e-6) * YL;
  const GAPS = ['H', 'LJ', 'WR', 'Ba', 'WJ'], APRONS = false;
  const AIR = 2, ROCK = 1;
  const cell = (m, tone) => (PA.cell ? PA.cell(m, tone) : PA.Ruins.STONE + (tone || 0));

  // ------------------------------------------------------------------ a fitted route
  // A zone's way, grown by the grammar and moved whole to where its last move up (onto the lip) stands at the cliff,
  // its tops kept clear of the ground under them and of what other zones took. site: { F (s inland, t across), face(t)
  // -> { s, lip }: where the move up onto the lip stands, ground(x, z), lane: t, spread, inside(x, z), taken: [boxes],
  // minRise, maxRaise }
  const trim = (ns) => { let i = -1; ns.forEach((n, k) => { if (n.k === 'crux' || (n.k === 'split' && n.crux)) i = k; }); return i >= 0 ? ns.slice(0, ns[i].k === 'crux' ? i + 2 : i + 1) : ns; };
  function fitted(o) {
    const site = o.site;
    const spec = {
      id: o.id, tier: o.tier, catch: 'floor', gen: o.gen || 'town', difficulty: o.difficulty || 2, forceable: [], taught: o.taught || [],
      crux: { type: 'L', options: o.crux, count: 1 }, branches: o.branches || { min: 1, max: 2 }, time: o.time || [20, 420],
      grammar: Object.assign({ edges: [7, 11], split: 0.55, cruxSplit: 0, restAfter: 0, sep: 10, turn: 0.1 }, o.grammar), tries: o.tries || 96,
    };
    // the derivation, ending at the move up after the crux (what comes after it is on the hill, the zone's out-port);
    // how high it climbs, drawn with it
    spec.derive = (sp, r, pin) => {
      let d = Gr.derive(sp, r);
      // (asked for a rise its moves cannot make: another draw, until one can)
      for (let n = 0; pin !== undefined && n < 24; n++) { const s = span(trim(d.nodes)); if (pin >= s[0] - 0.5 && pin <= s[1] + 0.5) break; d = Gr.derive(sp, r); }
      d.nodes = trim(d.nodes);
      // (on land a face crux kills only from high up it)
      for (const n of d.nodes.flatMap((n) => (n.k === 'split' ? n.arms.flat() : [n]))) if (n.k === 'crux' && (n.v === 'F' || n.v === 'Dy')) n.band = 'high';
      d.sig = Gr.sig(d.nodes); d.tokens = Gr.tokens(d.nodes);
      const sp2 = span(d.nodes), lo = Math.max(site.minRise, sp2[0]), hi = Math.min(site.maxRise, sp2[1]);
      sp.rise = site.minRise === undefined ? undefined : qy(lo <= hi ? r.range(lo, hi) : r.range(site.minRise, site.maxRise));
      if (pin !== undefined) sp.rise = qy(Math.max(sp2[0], Math.min(sp2[1], pin)));
      return d;
    };
    spec.fit = (rt, inputs, eo, it) => place(rt, site, eo, spec, it);
    spec.catches = (route) => catches(route, site, o.id);
    spec.canonical = (inputs) => canonical(spec, inputs, site, o);
    return spec;
  }
  // the least and the most a derivation can climb (each split as much as all of its arms can)
  const dys = (n) => { const D = Gr.domain(n.v, n.band); return D.length ? [Math.min(...D.map((d) => d.dy)), Math.max(...D.map((d) => d.dy))] : [0, 0]; };
  const span = (nodes) => nodes.reduce((a, n) => {
    if (n.k === 'e' || n.k === 'crux') { const d = dys(n); return [a[0] + d[0], a[1] + d[1]]; }
    if (n.k === 'split') { const ar = n.arms.map(span), lo = Math.max(...ar.map((x) => x[0])), hi = Math.min(...ar.map((x) => x[1])); return [a[0] + lo, a[1] + hi]; }
    return a;
  }, [0, 0]);
  // the move up onto the lip (the last face move, the furthest in where the crux splits)
  function upMove(rt) {
    let best = null, bs = -1e9;
    for (const p of rt.parts) if (p.kind === 'move' && Gr.isFace(p.v) && !p.crux) { const s = p.F.o[0] * p.F.d[0] + p.F.o[1] * p.F.d[1], y = p.m.landing.y; if (y > (best ? best.m.landing.y : -1e9) - 1e-6 && (y > (best ? best.m.landing.y : -1e9) + 1e-6 || s > bs)) { best = p; bs = s; } }
    return best;
  }
  // where the route goes: moved so its move up stands at the cliff; null if its tops will not stand clear of the ground
  // (or of what is taken), the way in is not on the ground of the town, or it leaves the town; or, the first times, a
  // rise that would bring the way in down (or up) to the ground where it starts
  function place(rt, site, eo, spec, it, force) {
    const up = upMove(rt);
    if (!up) return null;
    if (!force && !previewed(rt)) { WHY.preview = (WHY.preview || 0) + 1; return null; }
    const F = site.F, f0 = up.F.at(0, 0), lane = site.lane, out = site.out || 0, ts = out ? [0, 4, 8, -4, 12, 16, -8, 20, 24, 28].map((k) => lane + out * k) : [0, 4, -4, 8, -8, 12, -12, 16, -16].concat(site.spread ? [20, -20, 24, -24, 28, -28, 32, -32] : []).map((k) => lane + k);
    const r = new PA.RNG(PA.hashInt(PA.hashStr(spec.id), Math.round(rt.ports.in[0] * 2) * 7 + Math.round(rt.ports.in[2] * 2)));
    let steer = null, best = null;
    for (const t of out || r.chance(0.5) ? ts : ts.reverse()) {
      const fc = site.face(t);
      if (!fc) continue;
      const [tx, tz] = F.at(fc.s, t), dx = sn(tx - f0[0]), dz = sn(tz - f0[1]), dy = qy(fc.lip - up.m.landing.y), got = fits(rt, site, dx, dy, dz, up);
      if (got === true) return { o: [eo.o[0] + dx, eo.o[1] + dz], y: eo.y + dy, base: site.base !== undefined ? site.base : eo.base + dy, shift: [dx, dy, dz] };
      if (steer === null && got.err !== undefined) steer = got.err;
      // (forced: whatever the ground, at the face where the way out stands nearest the hill; the cuts, the stair off
      // it and the ladder to the way in make it good)
      if (force) {
        const po = rt.parts.find((p) => p.role === 'out'), b = po.m.boxes[0].a, a = [b[0] + dx, b[1] + dy, b[2] + dz, b[3] + dx, b[4] + dy, b[5] + dz], e = Math.abs(gmax(site.ground, a) - a[4]);
        if (!best || e < best.e) best = { e, at: { o: [eo.o[0] + dx, eo.o[1] + dz], y: eo.y + dy, base: site.base !== undefined ? site.base : eo.base + dy, shift: [dx, dy, dz], forced: true } };
      }
    }
    if (best) return best.at;
    if (root.DBG) root.DBG.push([it, spec.rise, steer && +steer.toFixed(1)]);
    if (it < 2 && steer !== null && spec.rise !== undefined && Math.abs(steer) > 0.6) return { rise: qy(Math.max(site.minRise, Math.min(site.maxRise, spec.rise + steer))) };
    return null;
  }
  // the parts on the hill: the move up, and every pad after it
  function onHill(rt, up) {
    const after = new Set(), ids = rt.parts.map((p) => p.id), k = ids.indexOf(up.id);
    after.add(up.id);
    for (let i = k + 1; i < rt.parts.length; i++) if (rt.parts[i].kind === 'pad') after.add(rt.parts[i].id);
    return after;
  }
  const WHY = {}, why = (k, o) => { WHY[k] = (WHY[k] || 0) + 1; return Object.assign({ why: k }, o); };
  const gmax = (G, a) => { let g = -1e9; for (const [x, z] of [[a[0] + 0.25, a[2] + 0.25], [a[3] - 0.25, a[2] + 0.25], [a[0] + 0.25, a[5] - 0.25], [a[3] - 0.25, a[5] - 0.25], [(a[0] + a[3]) / 2, (a[2] + a[5]) / 2]]) g = Math.max(g, G(x, z)); return g; };
  // the face of the way in's first top its ladder goes down: the one over the highest ground (the back first), never the
  // one the way leaves by; and that ground, at its foot
  const inFace = (G, pin) => {
    const a = pin.m.boxes[0].a, d = pin.m.F.d, cx = (a[0] + a[3]) / 2, cz = (a[2] + a[5]) / 2, fs = [[a[0], cz, -1, 0], [a[3], cz, 1, 0], [cx, a[2], 0, -1], [cx, a[5], 0, 1]];
    let best = null;
    for (const [x, z, nx, nz] of fs.sort((p, q) => p[2] * d[0] + p[3] * d[1] - (q[2] * d[0] + q[3] * d[1]))) {
      if (nx * d[0] + nz * d[1] > 0.5) continue;
      const g = Math.max(...[-0.3, 0.3].map((k) => G(x + nx * 0.6 - nz * k, z + nz * 0.6 + nx * k)));
      if (!best || g > best.g + 0.25) best = { F: P.frame([x, z], [nx, nz]), g };
    }
    return best;
  };
  // whether the crux is seen from the rest before it (else the way in): its take-off or its landing, a body's height
  // over it, past every other top of the way
  function previewed(rt) {
    const ps = rt.parts, k = ps.findIndex((p) => p.crux), c = ps[k], v = ps.find((p) => p.role === 'rest') || ps.find((p) => p.role === 'in');
    if (!c || !v) return true;
    const va = v.m.boxes[0].a, e = [(va[0] + va[3]) / 2, va[4] + 1.62, (va[2] + va[5]) / 2], L = c.m.landing, a = c.F.at(0, 0), b = c.F.at((L.s0 + L.s1) / 2, L.t || 0);
    const skip = new Set([v.id, c.id, ps[k - 1] && ps[k - 1].id]), boxes = ps.filter((p) => !skip.has(p.id)).flatMap((p) => p.m.boxes.filter((q) => q.kind !== 'thin').map((q) => q.a));
    return [[a[0], c.m.y0 + 1.5, a[1]], [b[0], L.y + 1.5, b[1]]].some((t) => { for (let i = 2; i < 40; i++) { const f = i / 40, x = e[0] + (t[0] - e[0]) * f, y = e[1] + (t[1] - e[1]) * f, z = e[2] + (t[2] - e[2]) * f; if (boxes.some((q) => x > q[0] && x < q[3] && y > q[1] && y < q[4] && z > q[2] && z < q[5])) return false; } return true; });
  }
  // true, or why not (and how far the way in stands over where it should: err)
  function fits(rt, site, dx, dy, dz, up) {
    const hill = onHill(rt, up), G = site.ground, F = site.F, mv = (b) => [b.a[0] + dx, b.a[1] + dy, b.a[2] + dz, b.a[3] + dx, b.a[4] + dy, b.a[5] + dz];
    const pin = rt.parts.find((p) => p.role === 'in'), ia = mv(pin.m.boxes[0]), ig = gmax(G, ia), err = ia[4] - ig - (site.lift || 1.5);
    if (ig > ia[4] + (site.sunk || 0.25) || ig < ia[4] - (site.ladder || 8)) return why('in', { err });
    for (const p of rt.parts) for (const b of p.m.boxes) {
      if (b.kind === 'thin') continue;
      const a = mv(b);
      if (!site.inside(a)) return why('inside', { err });
      for (const q of site.taken || []) if (a[0] < q[3] + 2 && q[0] < a[3] + 2 && a[2] < q[5] + 2 && q[2] < a[5] + 2) return why('taken', { err });
      // (the way out stands on the hill over the cliff, not in front of it nor sunk in it)
      if (p.role === 'out' && (gmin(G, a) < a[4] - 4 || gmax(G, a) > a[4] + (site.outSunk || 6) || (site.footAt && a[4] - site.footAt(F.t((a[0] + a[3]) / 2, (a[2] + a[5]) / 2)) < 5))) return why('out', { err });
      if (hill.has(p.id) || p === pin) continue;
      // (in front of the cliff: no top of the way in under its lip)
      const fc = site.face(F.t((a[0] + a[3]) / 2, (a[2] + a[5]) / 2));
      if (fc && Math.min(F.s(a[0], a[2]), F.s(a[3], a[5])) > fc.s - 1) return why('cliff', { err });
      if (a[4] < gmax(G, a) + (site.clear === undefined ? -0.25 : site.clear)) return why('low', { err });
    }
    return true;
  }

  // what catches a miss: under every gap that is not the crux, a lower top five and a half to six metres under the
  // move (too far under the far top to climb out onto it, a stun to land on), wide enough for a miss off either side
  // of it, and a ladder up the take-off's face back onto the way; round every other top, an apron as far under it,
  // with a ladder up each of its faces. None of it under the crux: from where it takes off to where it lands and a
  // body's width or two beside.
  function catches(route, site, place) {
    const out = [], danger = [];
    for (const p of route.crux) {
      const L = p.m.landing;
      let t0 = -1, t1 = 1;
      for (const b of p.m.boxes) for (const [x, z] of [[b.a[0], b.a[2]], [b.a[3], b.a[5]]]) { const t = p.F.t(x, z); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
      danger.push(p.F.box(-2, L.s1 + 0.5, t0 - 3.5, t1 + 3.5, -1e3, 1e3));
      // (where nothing catches, a hand on any lip is at the crux)
      p.danger = [p.F.box(-2, L.s1 + 2.5, t0 - 3.5, t1 + 3.5, -1e3, 1e3)];
    }
    const clip = (a) => {
      let parts = [a];
      for (const d of danger) {
        const nx = [];
        for (const q of parts) {
          if (q[0] >= d[3] || d[0] >= q[3] || q[2] >= d[5] || d[2] >= q[5]) { nx.push(q); continue; }
          if (q[0] < d[0]) nx.push([q[0], q[1], q[2], d[0], q[4], q[5]]);
          if (q[3] > d[3]) nx.push([d[3], q[1], q[2], q[3], q[4], q[5]]);
          const x0 = Math.max(q[0], d[0]), x1 = Math.min(q[3], d[3]);
          if (q[2] < d[2]) nx.push([x0, q[1], q[2], x1, q[4], d[2]]);
          if (q[5] > d[5]) nx.push([x0, q[1], d[5], x1, q[4], q[5]]);
        }
        parts = nx;
      }
      return parts.filter((q) => q[3] - q[0] >= 1 && q[5] - q[2] >= 1);
    };
    const cruxIds = new Set(route.crux.map((p) => p.id));
    for (const p of route.parts) {
      if (p.kind !== 'move' && p.kind !== 'pad') continue;
      const m = new P.Move('catch', 'easy', {}, p.F || P.frame([0, 0], [1, 0]), { y: 0, base: p.m.base });
      if (p.kind === 'move' && !p.crux && GAPS.includes(p.v)) {
        const L = p.m.landing, y0 = p.m.y0, yc = qd(Math.min(y0, L.y) - (p.v === 'WJ' ? 6 : 5.5));
        let t0 = -Math.max(p.w0 || 2, L.w || 2) / 2, t1 = -t0, s1 = L.s1;
        for (const b of p.m.boxes) for (const [x, z] of [[b.a[0], b.a[2]], [b.a[3], b.a[5]]]) { const t = p.F.t(x, z); t0 = Math.min(t0, t); t1 = Math.max(t1, t); s1 = Math.max(s1, p.F.s(x, z)); }
        const cs = clip(p.F.box(0, s1 + 1.5, sn(t0 - 1.25), sn(t1 + 1.25), p.m.base, yc));
        for (const a of cs) m.boxes.push({ a, kind: 'solid', role: 'catch' });
        const F = P.frame(p.F.at(0, 0), p.F.d), under = (s, t) => { const [x, z] = p.F.at(s, t); return cs.some((q) => x > q[0] && x < q[3] && z > q[2] && z < q[5]); };
        if (under(0.5, -0.6) && under(0.5, 0.6)) for (let y = y0 - PITCH; y >= yc + 0.5 - 1e-6; y -= PITCH) m.boxes.push({ a: F.box(...P.RUNG, -0.3, 0.3, qy(y) - 0.05, qy(y)), kind: 'thin', role: 'rung' });
      }
      // (aprons: round every top but the crux's landing, as far under it)
      if ((APRONS || (route.padAprons && p.role !== 'commit' && p.role !== 'out')) && !cruxIds.has(p.id)) for (const b of p.m.boxes) {
        if (b.kind === 'thin' || (b.role !== 'landing' && b.role !== p.role)) continue;
        const a = b.a, yc = qd(a[4] - 6.25), pieces = clip([a[0] - 1.25, p.m.base, a[2] - 1.25, a[3] + 1.25, yc, a[5] + 1.25]);
        if (!pieces.length) continue;
        for (const q of pieces) m.boxes.push({ a: q, kind: 'solid', role: 'catch' });
        // (a ladder up the middle of each face over an apron)
        for (const [x, z, nx, nz] of [[(a[0] + a[3]) / 2, a[2], 0, -1], [(a[0] + a[3]) / 2, a[5], 0, 1], [a[0], (a[2] + a[5]) / 2, -1, 0], [a[3], (a[2] + a[5]) / 2, 1, 0]]) {
          const fx = x + nx * 0.6, fz = z + nz * 0.6;
          const ok = (u, v) => pieces.some((q) => u > q[0] + 0.25 && u < q[3] - 0.25 && v > q[2] + 0.25 && v < q[5] - 0.25);
          if (!ok(fx + nz * 0.6, fz + nx * 0.6) || !ok(fx - nz * 0.6, fz - nx * 0.6)) continue;
          const F = P.frame([x, z], [nx, nz]);
          for (let y = a[4] - PITCH; y >= yc + 0.5 - 1e-6; y -= PITCH) m.boxes.push({ a: F.box(...P.RUNG, -0.3, 0.3, qy(y) - 0.05, qy(y)), kind: 'thin', role: 'rung' });
        }
      }
      if (m.boxes.length) out.push({ kind: 'exit', m: m.done({}, { s0: 0, s1: 1, y: 0, w: 1 }, {}), of: p, lane: p.lane, id: p.id + 'c' });
    }
    if (site && site.ground && site.groundInZone) out.push(groundPart(route, site, out));
    if (site && site.wings) out.push(...lots(route, out, cruxIds, place, site));
    return out;
  }
  // A way's tops are the roofs of buildings of a believable size. The way parts into buildings at each gap (and at the
  // crux); each building's tops are grown out at their own heights, a metre a side a round, until its footprint is its
  // kind's, keeping a lane's width from every other building's tops and clear of every path a body takes
  const KINDS = { rooftops: [[6, 8], [8, 12], [10, 14]], ropewalk: [[8, 18], [10, 24], [6, 10]], chapel: [[8, 12], [6, 8], [10, 16]] };
  function buildings(route) {
    const of = new Map();
    let n = 0;
    for (const p of route.parts) {
      if (p.kind === 'exit') continue;
      if (p.kind === 'move' && (GAPS.includes(p.v) || p.crux || p.v === 'Dy' || p.v === 'F')) n++;
      of.set(p.id, n);
      if (p.crux) n++;
    }
    return of;
  }
  function lots(route, more, cruxIds, place, site) {
    const parts = route.parts, out = [], solids = [], keep = [], bld = buildings(route);
    route.bld = bld;
    for (const p of parts.concat(more)) for (const b of p.m.boxes) if (b.kind !== 'thin') solids.push({ a: b.a, k: bld.has(p.id) ? bld.get(p.id) : p.of ? -1 : -2 });
    for (const p of parts) for (const a of p.m.keepout || []) keep.push(a);
    const near = new Set(route.crux.map((p) => p.id));
    route.crux.forEach((c) => { const k = parts.indexOf(c); for (let i = k - 1; i >= 0 && i >= k - 2; i--) near.add(parts[i].id); for (let i = k + 1; i < parts.length && i <= k + 2; i++) near.add(parts[i].id); });
    const ov = (a, q, m) => a[0] < q[3] + m && q[0] < a[3] + m && a[2] < q[5] + m && q[2] < a[5] + m;
    // (and out of the lines the crux is seen along from the apron)
    const lines = site && site.F ? route.crux.flatMap((p) => { const L = p.m.landing, a = p.F.at(0, 0), b = p.F.at((L.s0 + L.s1) / 2, L.t || 0); return previewLines(site.F, site.lane, { from: [a[0], p.m.y0, a[1]], to: [b[0], L.y, b[1]] }); }) : [];
    const sighted = (a) => lines.some(([e, t]) => { for (let k = 1; k < 40; k++) { const f = k / 40, x = e[0] + (t[0] - e[0]) * f, y = e[1] + (t[1] - e[1]) * f, z = e[2] + (t[2] - e[2]) * f; if (x > a[0] - 0.5 && x < a[3] + 0.5 && z > a[2] - 0.5 && z < a[5] + 0.5 && y < a[4] + 1 && y > a[1]) return true; } return false; });
    const clash = (a, k) => sighted(a) || solids.some((q) => q.a !== a && (q.k === k ? ov(a, q.a, -1e-6) : q.k === -1 ? ov(a, q.a, -1e-6) && q.a[4] > a[4] - 4.5 : ov(a, q.a, 3) && q.a[4] > a[4] - 4.5)) || keep.some((q) => ov(a, q, -0.3) && q[1] < a[4] + 2);
    const groups = new Map();
    for (const p of parts) {
      if (near.has(p.id) || cruxIds.has(p.id) || p.role === 'out' || p.role === 'commit' || !p.m) continue;
      const b = p.m.boxes.find((x) => x.kind !== 'thin' && (x.role === 'landing' || x.role === p.role));
      if (!b) continue;
      const k = bld.get(p.id), g = groups.get(k) || { k, tops: [] };
      g.tops.push({ p, a: b.a, r: b.a.slice() });
      groups.set(k, g);
    }
    const sizes = KINDS[place] || KINDS.rooftops;
    for (const g of groups.values()) {
      const h = PA.hashInt(Math.round(g.tops[0].a[0] * 2) * 7919 + Math.round(g.tops[0].a[2] * 2), 0x1075), [w0, w1] = sizes[h % sizes.length];
      const ext = () => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const t of g.tops) { x0 = Math.min(x0, t.r[0]); z0 = Math.min(z0, t.r[2]); x1 = Math.max(x1, t.r[3]); z1 = Math.max(z1, t.r[5]); } return [x1 - x0, z1 - z0]; };
      const live = g.tops.map(() => [true, true, true, true]);
      for (let round = 0; round < 12; round++) {
        let grew = false;
        g.tops.forEach((t, i) => {
          for (let s = 0; s < 4; s++) {
            if (!live[i][s]) continue;
            const [ex, ez] = ext(), ax = s < 2 ? 0 : 2, big = Math.max(ex, ez), small = Math.min(ex, ez), along = (ax === 0 ? ex : ez);
            const cap = along >= (along === big ? w1 : w0) || (along === small && big < w0 && along >= w0);
            if (cap) { live[i][s] = false; continue; }
            const r = t.r, strip = s === 0 ? [r[0] - 1, r[1], r[2], r[0], r[4], r[5]] : s === 1 ? [r[3], r[1], r[2], r[3] + 1, r[4], r[5]] : s === 2 ? [r[0], r[1], r[2] - 1, r[3], r[4], r[2]] : [r[0], r[1], r[5], r[3], r[4], r[5] + 1];
            if (clash(strip, g.k)) { live[i][s] = false; WHY.lotClash = (WHY.lotClash || 0) + 1; continue; }
            if (s === 0) r[0] -= 1; else if (s === 1) r[3] += 1; else if (s === 2) r[2] -= 1; else r[5] += 1;
            solids.push({ a: strip, k: g.k });
            grew = true;
          }
        });
        if (!grew) break;
      }
      for (const t of g.tops) {
        const a = t.a, r = t.r, m = new P.Move('roof', 'easy', {}, P.frame([0, 0], [1, 0]), { y: 0, base: t.p.m.base });
        const pcs = [[r[0], a[0], r[2], r[5]], [a[3], r[3], r[2], r[5]], [a[0], a[3], r[2], a[2]], [a[0], a[3], a[5], r[5]]];
        for (const [x0, x1, z0, z1] of pcs) if (x1 - x0 > 1e-6 && z1 - z0 > 1e-6) m.boxes.push({ a: [x0, a[1], z0, x1, a[4], z1], kind: 'solid', role: 'roof' });
        if (m.boxes.length) out.push({ kind: 'exit', m: m.done({}, { s0: 0, s1: 1, y: 0, w: 1 }, {}), id: t.p.id + 'w', bld: g.k });
      }
    }
    return out;
  }
  // The ground round a way, as it will be once the way is built: two metres a column, merged along rows; cut down to the
  // top of whatever of the way stands on it and to the foot of where a body moves over it, and under the crux, to ten
  // and a half metres below where it takes off (a pit, walled round with a railing too tall to vault). The ladder up
  // to (or down to) the way in. (route.ground: what dressRoute builds to match it)
  function groundPart(route, site, more) {
    const G = site.ground, solids = [], keep = [], crux = route.crux;
    for (const p of route.parts.concat(more)) for (const b of p.m.boxes) if (b.kind !== 'thin') solids.push(b.a);
    for (const p of route.parts) for (const a of p.m.keepout || []) keep.push(a);
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const a of solids) { x0 = Math.min(x0, a[0]); z0 = Math.min(z0, a[2]); x1 = Math.max(x1, a[3]); z1 = Math.max(z1, a[5]); }
    const C = 2, X0 = Math.floor((x0 - 6) / C) * C, Z0 = Math.floor((z0 - 6) / C) * C, nx = Math.ceil((x1 + 6 - X0) / C), nz = Math.ceil((z1 + 6 - Z0) / C);
    const pits = crux.map((p) => { const L = p.m.landing; return { a: p.F.box(-1, L.s1, -(L.w || 2) / 2 - 2.5, (L.w || 2) / 2 + 2.5, 0, 0), y: qd(p.m.y0 - 10.5) }; });
    const hit = (a, x, z, m) => x + C > a[0] - m && x < a[3] + m && z + C > a[2] - m && z < a[5] + m;
    const H = new Float64Array(nx * nz), pit = new Uint8Array(nx * nz);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const x = X0 + i * C, z = Z0 + k * C;
      let g = -1e9;
      for (const [u, v] of [[0.5, 0.5], [1.5, 0.5], [0.5, 1.5], [1.5, 1.5]]) g = Math.max(g, G(x + u, z + v));
      g = qd(g);
      for (const a of solids) if (hit(a, x, z, 0.5)) g = Math.min(g, a[4]);
      for (const a of keep) if (hit(a, x, z, 0)) g = Math.min(g, qd(a[1]));
      for (const q of pits) if (hit(q.a, x, z, 0) && g > q.y) { g = q.y; pit[k * nx + i] = 1; }
      H[k * nx + i] = g;
    }
    const m = new P.Move('ground', 'easy', {}, P.frame([0, 0], [1, 0]), { y: 0, base: -6 }), fence = [];
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; ) {
      let j = i + 1;
      while (j < nx && H[k * nx + j] === H[k * nx + i]) j++;
      m.boxes.push({ a: [X0 + i * C, -6, Z0 + k * C, X0 + j * C, H[k * nx + i], Z0 + (k + 1) * C], kind: 'solid', role: 'ground' });
      i = j;
    }
    // (the railing round a pit, on the ground beside it)
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const c = k * nx + i;
      if (pit[c]) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([di, dk]) => i + di >= 0 && k + dk >= 0 && i + di < nx && k + dk < nz && pit[(k + dk) * nx + i + di]) && !solids.some((a) => hit(a, X0 + i * C, Z0 + k * C, 0.25))) {
        const a = [X0 + i * C + 0.75, H[c], Z0 + k * C + 0.75, X0 + i * C + 1.25, H[c] + 1.5, Z0 + k * C + 1.25];
        m.boxes.push({ a, kind: 'solid', role: 'railing' }); fence.push(a);
      }
    }
    // (the ladder to the way in, from the lane)
    const pin = route.parts.find((p) => p.role === 'in');
    if (pin) {
      const a = pin.m.boxes[0].a, g = gmax(G, a), f = inFace(G, pin);
      if (g - a[4] > 0.75) { const F1 = P.frame(pin.m.F.at(-(pin.len || 5) - 0.5, 0), pin.m.F.d); for (let y = a[4] + PITCH; y <= g + 0.75; y += PITCH) m.boxes.push({ a: F1.box(...P.RUNG, -0.3, 0.3, qy(y) - 0.05, qy(y)), kind: 'thin', role: 'rung' }); }
      else if (a[4] - f.g > 0.75) for (let y = a[4] - PITCH; y >= f.g + 0.3; y -= PITCH) m.boxes.push({ a: f.F.box(...P.RUNG, -0.3, 0.3, qy(y) - 0.05, qy(y)), kind: 'thin', role: 'rung' });
    }
    route.ground = { x0: X0, z0: Z0, nx, nz, C, H, pit, fence };
    return { kind: 'exit', m: m.done({}, { s0: 0, s1: 1, y: 0, w: 1 }, {}), id: 'ground' };
  }

  // the canonical instance: a fixed derivation (a face, catches up, a rest, the crux taught and made, a catch up),
  // fitted as any other is (its rise steered to the ground); failing every fit, the last draw where it falls
  function canonical(spec, inputs, site, o) {
    const E = (v, b) => ({ k: 'e', v, band: b || 'easy' }), v = o.crux[0], teach = Gr.SIGNATURE.includes(v) ? [Object.assign(E(v, 'easy'), { teach: true })] : [];
    const nodes = [E('C'), E('K'), E('C'), { k: 'rest' }, E('K'), E('H'), E('C'), ...teach, { k: 'commit' }, { k: 'crux', v, band: v === 'F' || v === 'Dy' ? 'high' : 'hard' }, E('C')];
    const der = () => { const d = { nodes: JSON.parse(JSON.stringify(nodes)) }; d.sig = Gr.sig(d.nodes); d.tokens = Gr.tokens(d.nodes); return d; };
    const sp = span(nodes);
    let last = null, tried = 0, forcedTries = 0, firstForced = null;
    for (let k = 0; k < 48; k++) {
      const eo = { o: inputs.o, d: inputs.d, y: inputs.y, base: inputs.base, water: 0 };
      let at = null;
      spec.rise = qy(sp[0] + ((sp[1] - sp[0]) * ((k * 7) % 48)) / 47);
      for (let it = 0; it < 3 && !at; it++) {
        const rt0 = Gr.embed(der(), spec, new PA.RNG(0xc0ffee + k), new P.Grid(), eo);
        at = rt0 && place(rt0, site, eo, spec, it);
        if (at && at.rise !== undefined) { spec.rise = Math.max(sp[0], Math.min(sp[1], at.rise)); at = null; }
      }
      if (at) Object.assign(eo, at);
      const r = new PA.RNG(0xc0ffee + k), grid = new P.Grid(), d = der(), rt = Gr.embed(d, spec, r, grid, eo);
      if (rt && at) {
        rt.padAprons = true;
        const cand = Object.assign(Zs.parts(spec, rt, r, inputs), { grid, der: d });
        // (the canonical instance proves itself: the first of a few fits that zcheck passes)
        if (tried++ < 6 && !PA.ZCheck.check(Zs.instance(spec, inputs, cand)).ok) { last = last || cand; continue; }
        return cand;
      }
      if (rt) last = Object.assign(Zs.parts(spec, rt, r, inputs), { grid, der: d, unplaced: true });
    }
    // (no fit anywhere: forced onto the cliff, so there is always a way up)
    for (let k = 0; k < 48; k++) {
      const eo = { o: inputs.o, d: inputs.d, y: inputs.y, base: inputs.base, water: 0 };
      spec.rise = qy(sp[0] + ((sp[1] - sp[0]) * ((k * 7) % 48)) / 47);
      const rt0 = Gr.embed(der(), spec, new PA.RNG(0xc0ffee + k), new P.Grid(), eo), at = rt0 && place(rt0, site, eo, spec, 9, true);
      if (!at) continue;
      Object.assign(eo, at);
      // (and proves itself where it can: with aprons round its tops or without, the first fit zcheck passes)
      for (const ap of [false, true]) {
        const r = new PA.RNG(0xc0ffee + k), grid = new P.Grid(), d = der(), rt = Gr.embed(d, spec, r, grid, eo);
        if (!rt) break;
        rt.padAprons = ap;
        const cand = Object.assign(Zs.parts(spec, rt, r, inputs), { grid, der: d, forced: true });
        if (forcedTries++ < 16 && !PA.ZCheck.check(Zs.instance(spec, inputs, cand)).ok) { firstForced = firstForced || cand; continue; }
        return cand;
      }
    }
    if (firstForced) return firstForced;
    if (last) return last;
    throw new Error('zones_town: no canonical instance for ' + spec.id);
  }

  // ------------------------------------------------------------------ the town's sites
  // The shore frame's ground, memoised on the half-metre grid
  function groundOf(T) {
    if (T._zg) return T._zg;
    const memo = new Map();
    return (T._zg = (x, z) => { const k = Math.round(x * 2) * 131072 + Math.round(z * 2); let v = memo.get(k); if (v === undefined) { const was = T._inBlk; T._inBlk = true; v = T.height(x, z); T._inBlk = was; memo.set(k, v); } return v; });
  }
  const W = 66, WX = 6;
  // where a lane's way goes up the town: from anywhere in it over what is built (a cutting where it meets the step) to
  // the cliff's lip
  function site(H, lane, taken, out) {
    const F = H.F, T = H.T, ground = groundOf(T);
    const box = (a) => { const s0 = Math.min(F.s(a[0], a[2]), F.s(a[3], a[5])), s1 = Math.max(F.s(a[0], a[2]), F.s(a[3], a[5])), t0 = Math.min(F.t(a[0], a[2]), F.t(a[3], a[5])), t1 = Math.max(F.t(a[0], a[2]), F.t(a[3], a[5])); return { s0, s1, t0, t1 }; };
    return {
      F, lane, out, ground, base: -4, taken, wings: true, minRise: 6, maxRise: 34, ladder: 12, sunk: 6, lift: 2, clear: -8,
      face: (t) => { const c = H.cliffAt(t); return { s: sn(c.s), lip: qd(c.lip) }; }, footAt: (t) => H.cliffAt(t).foot,
      inside: (a) => { const b = box(a), t = (b.t0 + b.t1) / 2; return b.s0 > 14 && b.t0 > -W - WX && b.t1 < W + WX && Math.abs(t - lane) < 36 && b.s1 < H.cliffAt(t).s + 14; },
    };
  }

  // ------------------------------------------------------------------ what is built, handed to the tiles
  // Boxes of cells in world coordinates, in the order they are laid (what comes later wins), cut on the 24 m site
  // seams into one Draft per site; thin boxes (rungs, bars) and props by where they stand.
  class Build {
    constructor(T, seed, kind) { this.T = T; this.seed = seed; this.kind = kind; this.sites = new Map(); this.n = 0; }
    D(si, sj) {
      const key = si + ',' + sj;
      if (!this.sites.has(key)) { const d = new PA.Ruins.Draft(this.T, PA.hashInt(this.seed, si * 7919 + sj), si * SITE + SITE / 2, sj * SITE + SITE / 2); d.kind = this.kind; this.sites.set(key, d); }
      return this.sites.get(key);
    }
    put(a, v, slab, ruin) {
      if (a[3] - a[0] < 1e-6 || a[4] - a[1] < 1e-6 || a[5] - a[2] < 1e-6) return;
      for (let si = Math.floor(a[0] / SITE); si * SITE < a[3] - 1e-6; si++) for (let sj = Math.floor(a[2] / SITE); sj * SITE < a[5] - 1e-6; sj++) {
        const x0 = Math.max(a[0], si * SITE), x1 = Math.min(a[3], (si + 1) * SITE), z0 = Math.max(a[2], sj * SITE), z1 = Math.min(a[5], (sj + 1) * SITE);
        if (x1 - x0 > 1e-6 && z1 - z0 > 1e-6) this.D(si, sj).put(x0, x1, a[1], a[4], z0, z1, v, !!ruin, slab);
      }
    }
    thin(a, kind) { this.D(Math.floor((a[0] + a[3]) / 2 / SITE), Math.floor((a[2] + a[5]) / 2 / SITE)).extras.push({ x0: a[0], y0: a[1], z0: a[2], x1: a[3], y1: a[4], z1: a[5], kind: kind || 'rung', thin: true }); }
    prop(p) { if (this.ruin && !(p = PA.KitRuin.quiet(p))) return; if (this.sail && !(p = PA.KitSail.calm(p))) return; const x = p.x === undefined ? p.ax : p.x, z = p.z === undefined ? p.az : p.z; this.D(Math.floor(x / SITE), Math.floor(z / SITE)).props.push(p); }
    // (in Ruin: a building whose roof and upper storeys come down, patch by patch, and never inside what the routes keep)
    fallen(a) { (this.falls || (this.falls = [])).push(a); }
    keep(res) {
      const ms = res.filter((q) => q.grid).map((q) => new PA.Claim.Mask(q.grid, q.inst.boxes.filter((b) => b.kind !== 'thin').map((b) => b.a)));
      this.kept = (i, k, j) => ms.some((m) => m.hit(i, k, j));
    }
    fall() {
      const idx = new Map(), salt = PA.hashInt(this.seed, 0x2a7), P = PA.KitRuin.PROF.house;
      for (const a of this.falls || []) for (let u = Math.floor(a[0] / 4); u <= Math.floor(a[3] / 4); u++) for (let v = Math.floor(a[2] / 4); v <= Math.floor(a[5] / 4); v++) { const key = u + ',' + v; if (!idx.has(key)) idx.set(key, []); idx.get(key).push(a); }
      return (x, y, z) => {
        for (const a of idx.get(Math.floor(x / 4) + ',' + Math.floor(z / 4)) || []) if (x > a[0] && x < a[3] && z > a[2] && z < a[5]) { const c = PA.KitRuin.cutAt(x, z, a[1], a[4] + 3, P, salt); return c !== null && y > c; }
        return false;
      };
    }
    pieces(info) { const it = this.piecesG(info); for (;;) { const r = it.next(); if (r.done) return r.value; } }
    *piecesG(info) {
      const out = [], fall = this.ruin && this.falls ? this.fall() : null;
      for (const d of this.sites.values()) { yield 'pieces'; if (fall) { d.fall = fall; d.mask = this.kept || null; } const R = d.finish(); if (R) { R.zone = info; R.harbour = { kind: this.kind }; out.push(R); } } return out; }
  }

  // Jobs that build what stands in a rectangle, run the first time a site there is wanted (or a slice at a time before,
  // when the region is idle); their pieces by the site of their middles
  class Lazy {
    constructor() { this.jobs = []; this.bySite = new Map(); }
    // (pack and install: what a job made as the page needs it, for a job done by the planner, stream.js)
    add(key, rect, prio, gen) {
      const j = { key, rect, prio, gen, it: null, done: false, value: null };
      j.iter = () => this.iter(j);
      j.pack = () => ({ items: j.value.pieces, meta: { areas: j.value.areas || [] } });
      j.install = (v) => { if (!j.done) this.finish(j, { pieces: v.items, areas: v.meta.areas, remote: true }); };
      this.jobs.push(j); return j;
    }
    finish(j, value) {
      j.done = true; j.value = value || { pieces: [] };
      for (const R of j.value.pieces) R.lazy = true;
      for (const R of j.value.pieces) { const key = Math.floor((R.box.x0 + R.box.x1) / 2 / SITE) + ',' + Math.floor((R.box.z0 + R.box.z1) / 2 / SITE); if (!this.bySite.has(key)) this.bySite.set(key, []); this.bySite.get(key).push(R); }
      // (a site grown before this was done, that it has pieces in, is grown again; the tiles over them too: Region)
      const S = this.T && this.T.ruins && this.T.ruins.sites;
      if (S) for (const R of j.value.pieces) { const key = Math.floor((R.box.x0 + R.box.x1) / 2 / SITE) + ',' + Math.floor((R.box.z0 + R.box.z1) / 2 / SITE); if (S.delete(key)) (this.T.stale || (this.T.stale = [])).push(...this.bySite.get(key)); }
    }
    step(j) {
      if (j.done) return true;
      if (!j.it) j.it = j.gen();
      const s = j.it.next();
      if (s.done) this.finish(j, s.value); else j.label = s.value;
      return j.done;
    }
    run(j) { while (!this.step(j)); return j.value; }
    *iter(j) { while (!this.step(j)) yield j.label; return j.value; }
    // all a job made, for the jobs that build on it (the routes, not only the pieces): a job installed from the worker
    // has only its pieces here, so it is made again here for whoever reads the rest, its pieces not taken twice
    *full(j) {
      yield* this.iter(j);
      if (!j.value.remote) return j.value;
      if (!j.whole) { if (!j.again) j.again = j.gen(); for (;;) { if (j.whole) break; const s = j.again.next(); if (s.done) { j.whole = s.value; break; } yield s.value; } }
      return j.whole;
    }
    get(key) { const j = this.jobs.find((x) => x.key === key); if (!j) return null; const it = this.full(j); for (;;) { const s = it.next(); if (s.done) return s.value; } }
    covers(b) { return this.jobs.some((j) => j.done && (j.value.areas || []).some((a) => b.x0 < a.x1 && a.x0 < b.x1 && b.z0 < a.z1 && a.z0 < b.z1)); }
    wants(si, sj) {
      const x0 = si * SITE - 2, x1 = (si + 1) * SITE + 2, z0 = sj * SITE - 2, z1 = (sj + 1) * SITE + 2;
      const waits = !!(this.T && this.T.remote && this.T.remote.waits);
      return this.jobs.filter((j) => !j.done && j.rect.x0 < x1 && x0 < j.rect.x1 && j.rect.z0 < z1 && z0 < j.rect.z1 && (!j.hit || j.hit(x0, z0, x1, z1)) && !(waits && j.near && !j.near(x0, z0, x1, z1)));
    }
    // (the jobs a site wants, a step at a time, for a tile's warming to yield between)
    // (a job being done off the page's thread is waited for: 'wait' says there is nothing to do here meanwhile)
    *ready(si, sj) { for (const j of this.wants(si, sj)) { while (!j.done && this.T && this.T.remote && this.T.remote.waits) yield 'wait'; yield* this.iter(j); } }
    at(si, sj) {
      for (const j of this.wants(si, sj)) this.run(j);
      return this.bySite.get(si + ',' + sj) || [];
    }
  }

  // the crux a land zone builds for the graph's: LJ, H and Ba as they are (Dy too on the hill, where a stretch cliff is
  // tall enough to throw from); the rest, which the land's templates cannot yet make kill, a stand-in
  const STAND = { WR: 'LJ', WJ: 'LJ', F: 'Dy', Lo: 'H', Sb: 'Ba', K: 'H', Ro: 'H', Dy: 'Dy' };
  function buildable(vs, hill) { const v = vs[0]; if (['LJ', 'H', 'Ba'].includes(v) || (hill && v === 'Dy')) return [v]; const w = STAND[v] || 'LJ'; return [w === 'Dy' && !hill ? 'H' : w]; }
  // ------------------------------------------------------------------ the town's places, its landmarks
  const SX = { L: -1, C: 0, R: 1 }, CLS = { tower: 'tall-thin', mast: 'tall-thin', lamp: 'tall-thin', jib: 'arm-horizontal', gantry: 'arm-horizontal', hammer: 'arm-horizontal', nave: 'wide-low', arch: 'wide-low', hull: 'wide-low', dock: 'wide-low', deck: 'wide-low', line: 'wide-low', tip: 'tip' };
  const PLACES = ['rooftops', 'ropewalk', 'chapel', 'seacave', 'scree'];
  // the town's places (from the graph, or a default draw): { id, place, sector, lane (t), crux, difficulty, anchor }
  function places(H) {
    const T = H.T, F = H.F, G = T.graph, out = [];
    if (G) for (const id in G.nodes) {
      const n = G.nodes[id];
      if (n.tier !== 0 || !PLACES.includes(n.place)) continue;
      const lane = n.out ? sn(F.t(n.out.x, n.out.z)) : 0, an = G.anchors.find((a) => a.zone === id);
      out.push({ id, place: n.place, sector: n.sector, lane, graphCrux: n.inputs ? n.inputs.crux : [], crux: buildable(n.inputs && n.inputs.crux.length ? n.inputs.crux : ['LJ'], false), difficulty: (n.inputs && n.inputs.difficulty) || 2, tags: (n.inputs && n.inputs.tags) || [], anchor: an });
    }
    else for (const [place, sector, lane, crux] of [['rooftops', 'C', 0, 'LJ'], ['ropewalk', 'L', -36, 'Ba'], ['chapel', 'R', 36, 'Dy'], ['scree', 'R', 100, null]]) out.push({ id: place, place, sector, lane, crux: crux ? [crux] : [], difficulty: 2, tags: [] });
    return out.sort((a, b) => PLACES.indexOf(a.place) - PLACES.indexOf(b.place));
  }
  // the landmark each town place is announced by, as the far layer takes it (land.js), on the ground where the graph
  // put it, its silhouette across the view from the quay
  function landAnchor(H, p, avoid) {
    const T = H.T, F = H.F, an = p.anchor;
    if (!an || !PA.Land || !CLS[an.sil]) return null;
    const ground = groundOf(T), [qx, qz] = F.at(0, 0), eye = { x: qx, y: 2.25 + 1.62, z: qz }, b0 = Math.atan2(an.x - qx, an.z - qz), D = Math.hypot(an.x - qx, an.z - qz) || 1;
    // (near the planner's bearing from the quay, no further than a hundred metres, 21° and more round from the others,
    // seated on its ground, raised on a plinth where the town hides it: where most of it is seen)
    let best = null;
    for (const lift of [0, 5, 10]) for (const off of [0, 5, -5, 10, -10]) for (let d = Math.min(D, 100); d >= Math.min(62, D) - 1e-6; d -= 6) {
      const b = b0 + (off * Math.PI) / 180, x = sn(qx + Math.sin(b) * d), z = sn(qz + Math.cos(b) * d), near = (avoid || []).some((a) => Math.abs(PA.angDiff(a, Math.atan2(x - qx, z - qz))) < (21 * Math.PI) / 180);
      let y = -1e9;
      for (let dx = -4; dx <= 4; dx += 2) for (let dz = -4; dz <= 4; dz += 2) y = Math.max(y, ground(x + dx, z + dz));
      const A = { id: an.id, zone: p.id, cls: CLS[an.sil], x, z, y: qy(y + lift), h: CLS[an.sil] === 'tip' ? Math.max(an.h, 22) : an.h, axis: Math.abs(F.b[0]) > Math.abs(F.b[1]) ? 'x' : 'z', flip: F.t(x, z) < 0, forks: an.forks, seed: PA.hashInt(T.seed, PA.hashStr(an.id)) };
      const vis = PA.Land.visible(T, eye, PA.Land.seat(PA.Land.make(A, 'I'), (u, v) => T.height(u, v))) - (near ? 1 : 0) - lift * 0.01;
      if (!best || vis > best.vis + 0.05) best = { A, vis };
      if (vis > 0.85) return A;
    }
    return best && best.A;
  }

  // the town's landmarks and the fork at Fish Quay that offers them: { anchors, forks }
  function lands(T) {
    const H = T.harbour;
    if (!H) return null;
    const ps = places(H), [qx, qz] = H.F.at(0, 0), seen = [], anchors = ps.map((p) => { const A = landAnchor(H, p, seen); if (A) seen.push(Math.atan2(A.x - qx, A.z - qz)); return A; }).filter(Boolean);
    if (PA.ZonesHill) { const h = PA.ZonesHill.lands(T); if (h) anchors.push(...h.anchors); if (H.zones && !H.zones.jobs.some((j) => j.key === 'hill')) PA.ZonesHill.attach(H, H.zones); }
    return { anchors, forks: [{ id: 'quay', x: qx, y: 2.25 + 1.62, z: qz, opts: anchors.filter((a) => ps.some((p) => p.id === a.zone)).map((a) => a.id) }] };
  }

  // ------------------------------------------------------------------ the town
  // (catches and faces most, kicks seldom: a kick's lip is near the most a body can reach, and the town comes early)
  const VERBS = {
    rooftops: { H: 1.5, LJ: 1, C: 4, K: 1, F: 4 },
    ropewalk: { H: 1.5, V: 1, K: 1.5, C: 4, Ba: 0.5, F: 3 },
    chapel: { V: 1, C: 4, K: 1, F: 4, H: 1 },
  };
  // the ways up: each a zone fitted to its lane, clear of the ways before it and of every landmark
  function* routes(H, ps, lands, out) {
    const F = H.F, T = H.T, taken = lands.flatMap((L) => (L.plan || L).solids.map((q) => q.a));
    for (const p of ps) {
      if (!VERBS[p.place]) continue;
      const L = lands.find((q) => q.zone === p.id), site0 = site(H, p.lane, taken.slice(), Math.sign(p.lane));
      const cv = p.crux[0], spec = fitted({ id: p.place, tier: 0, crux: p.crux, difficulty: 3, grammar: { weights: Object.assign({ [cv]: 1 }, VERBS[p.place]), edges: [3, 6] }, site: site0 });
      const [ox, oz] = F.at(30, p.lane), Ls = L && (L.plan || L).solids, inputs = { o: [sn(ox), sn(oz)], d: F.a, y: 10, base: -4, anchor: L ? { boxes: Ls.map((q) => q.a), solids: Ls.map((q) => q.a) } : undefined };
      const res = yield* Zs.generate(spec, inputs, { seed: T.seed, era: 'G' });
      res.place = p; res.land = L;
      out.push(res);
      for (const b of res.inst.boxes) if (b.kind !== 'thin') taken.push(b.a);
    }
  }
  // a hard look at a way: its tops, its catches, the crux's move and where it falls
  const routeBoxes = (res) => res.inst.boxes.filter((b) => b.kind !== 'thin');

  // the town itself round the ways: lanes from the quay, blocks between them cut into lots, the roofs of each block
  // laid by WFC, each lot a building of its kind under its roof
  // the lines a way's crux is seen along from the apron: from the eye at its lane's mouth to its take-off and landing
  const previewLines = (F, lane, c) => { const [x, z] = F.at(APRON[0] + 2, lane), e = [x, 2.25 + 1.62, z]; return [c.from, c.to].map((t) => [e, [t[0], t[1] + 0.5, t[2]]]); };
  function* fabric(H, B, res, lands, r, keep) {
    const F = H.F, T = H.T, ground = groundOf(T), CELL = 2;
    let smax = 0;
    for (let t = -W; t <= W; t += 4) smax = Math.max(smax, H.cliffAt(t).s);
    const w = Math.round((2 * W) / CELL), d = Math.ceil(smax / CELL) + 1, cx = (i, k) => F.at((k + 0.5) * CELL, -W + (i + 0.5) * CELL);
    const gAt = new Float64Array(w * d), cliffS = [];
    for (let i = 0; i < w; i++) cliffS.push(H.cliffAt(-W + (i + 0.5) * CELL).s);
    for (let k = 0; k < d; k++) for (let i = 0; i < w; i++) { const [x, z] = cx(i, k); gAt[k * w + i] = ground(x, z); }
    // (the lanes: from the quay inland, one up each way's lane)
    const mouths = res.map((q) => ({ x: Math.max(1, Math.min(w - 2, Math.round((q.place.lane + W) / CELL))) }));
    for (const x of [8, w >> 1, w - 9]) if (!mouths.some((m) => Math.abs(m.x - x) < 6)) mouths.push({ x });
    const S = PA.Growth.streets({ w, d, cell: CELL, mouths, ground: (i, k) => gAt[Math.min(d - 1, k) * w + i], maxAgents: 9, pBranch: 0.16 }, PA.hashInt(T.seed, 0x7a1));
    yield 'streets';
    for (let k = 0; k < d; k++) for (let i = 0; i < w; i++) if (S.grid[k * w + i] && (k + 1) * CELL < cliffS[i] - 1) paveLane(B, F, ground, k * CELL, -W + i * CELL, CELL);
    // (no building over the cliff, the sea, a way, a landmark or the lane to where a way starts)
    const block = new Uint8Array(w * d), mark = (a, m) => {
      const s0 = Math.min(F.s(a[0], a[2]), F.s(a[3], a[5])) - m, s1 = Math.max(F.s(a[0], a[2]), F.s(a[3], a[5])) + m, t0 = Math.min(F.t(a[0], a[2]), F.t(a[3], a[5])) - m, t1 = Math.max(F.t(a[0], a[2]), F.t(a[3], a[5])) + m;
      for (let k = Math.max(0, Math.floor(s0 / CELL)); k <= Math.min(d - 1, Math.floor(s1 / CELL)); k++) for (let i = Math.max(0, Math.floor((t0 + W) / CELL)); i <= Math.min(w - 1, Math.floor((t1 + W) / CELL)); i++) block[k * w + i] = 1;
    };
    for (let k = 0; k < d; k++) for (let i = 0; i < w; i++) if ((k + 1) * CELL > cliffS[i] - 1 || gAt[k * w + i] < 0.6 || k < 7) block[k * w + i] = 1;
    for (const q of res) {
      for (const b of routeBoxes(q)) mark(b.a, 1.5);
      for (const m of q.inst.moves) for (const a of m.keepout || []) mark(a, 0.5);
      if (q.pit) mark(q.pit, 1.5);
      // (nor under a crux, where it would catch the fall that kills)
      for (const p of q.route.crux) for (const a of p.danger || []) mark(a, 1);
      const ip = q.inst.ports.in;
      for (let s = 0; s <= F.s(ip[0], ip[2]); s += 1) { const t = F.t(ip[0], ip[2]), [x, z] = F.at(s, t); mark([x - 1, 0, z - 1, x + 1, 0, z + 1], 0.5); }
    }
    for (const L of lands) for (const q of (L.plan || L).solids) mark(q.a, 1.5);
    for (const a of keep || []) mark(a, 1);
    for (let c = 0; c < w * d; c++) if (block[c]) S.grid[c] = S.grid[c] || 3;
    const Lt = PA.Growth.lots(S, { mix: { cottage: 1.2, tenement: 1.6, warehouse: 0.7, tower: 0.2, yard: 0.35 } }, PA.hashInt(T.seed, 0x7a2));
    yield 'lots';
    // the caps: under a way (no roof within five and a quarter metres of a top of it nearby); in the sight of a landmark
    // from the quay
    const nearTop = new Float64Array(w * d).fill(1e9);
    for (const q of res) for (const b of routeBoxes(q)) {
      const a = b.a, s0 = Math.min(F.s(a[0], a[2]), F.s(a[3], a[5])) - 6, s1 = Math.max(F.s(a[0], a[2]), F.s(a[3], a[5])) + 6, t0 = Math.min(F.t(a[0], a[2]), F.t(a[3], a[5])) - 6, t1 = Math.max(F.t(a[0], a[2]), F.t(a[3], a[5])) + 6;
      for (let k = Math.max(0, Math.floor(s0 / CELL)); k <= Math.min(d - 1, Math.floor(s1 / CELL)); k++) for (let i = Math.max(0, Math.floor((t0 + W) / CELL)); i <= Math.min(w - 1, Math.floor((t1 + W) / CELL)); i++) nearTop[k * w + i] = Math.min(nearTop[k * w + i], a[4] - 5.25);
    }
    const [ex, ez] = F.at(0, 0), eye = 2.25 + 1.62;
    const sight = (i, k) => {
      const [x, z] = cx(i, k), D = Math.hypot(x - ex, z - ez);
      let cap = 1e9;
      for (const L of lands) {
        const dx = L.x - ex, dz = L.z - ez, DL = Math.hypot(dx, dz), half = Math.atan2(12, DL) + 0.05;
        if (D > DL - 4 || Math.abs(PA.angDiff(Math.atan2(x - ex, z - ez), Math.atan2(dx, dz))) > half) continue;
        cap = Math.min(cap, eye + ((L.y + ((L.plan || L).top - L.y) * 0.45 - eye) * D) / DL - 0.5);
      }
      return cap;
    };
    // (and in the sight of each way's crux from its lane's mouth on the apron: its take-off and its landing)
    const lines = res.flatMap((q) => (q.inst.crux[0] ? previewLines(F, q.place.lane, q.inst.crux[0]) : []));
    const preview = (i, k) => {
      const [x, z] = cx(i, k);
      let cap = 1e9;
      for (const [e, t] of lines) {
        const dx = t[0] - e[0], dz = t[2] - e[2], L2 = dx * dx + dz * dz || 1, f = Math.max(0, Math.min(1, ((x - e[0]) * dx + (z - e[2]) * dz) / L2));
        if (Math.hypot(x - e[0] - dx * f, z - e[2] - dz * f) < CELL * 1.5 && f < 0.97) cap = Math.min(cap, e[1] + (t[1] - e[1]) * f - 3.5);
      }
      return cap;
    };
    // each block's roofs by WFC (lanes and yards its ground, every lot one module wide in kind), then a building a lot
    const kind = new Array(w * d), lot = new Int32Array(w * d).fill(-1);
    for (let c = 0; c < w * d; c++) kind[c] = S.grid[c] ? 'lane' : 'yard';
    for (const L of Lt.lots) for (let k = L.z; k < L.z + L.d; k++) for (let i = L.x; i < L.x + L.w; i++) { kind[k * w + i] = L.kind === 'gap' ? 'yard' : L.kind; lot[k * w + i] = L.id; }
    const tops = new Array(w * d), stats = { restarts: [], blocks: 0, failed: 0 };
    for (const cells of Lt.blocks.list) {
      let i0 = 1e9, i1 = -1, k0 = 1e9, k1 = -1;
      for (const c of cells) { const i = c % w, k = (c / w) | 0; i0 = Math.min(i0, i); i1 = Math.max(i1, i); k0 = Math.min(k0, k); k1 = Math.max(k1, k); }
      const bw = i1 - i0 + 1, bd = k1 - k0 + 1, q = { w: bw, h: bd, ground: [], kind: [], lot: new Int32Array(bw * bd) };
      for (let k = 0; k < bd; k++) for (let i = 0; i < bw; i++) { const c = (k0 + k) * w + i0 + i; q.ground.push(gAt[c]); q.kind.push(cells.includes(c) ? kind[c] : 'lane'); q.lot[k * bw + i] = cells.includes(c) ? lot[c] : -1 - k * bw - i; }
      const sol = PA.WFC.roofs(q, PA.hashInt(T.seed, 0x7b0 + stats.blocks));
      stats.blocks++;
      if (sol.ok) stats.restarts.push(sol.restarts); else { stats.failed++; stats.restarts.push(21); }
      for (let k = 0; k < bd; k++) for (let i = 0; i < bw; i++) { const c = (k0 + k) * w + i0 + i; if (cells.includes(c)) tops[c] = sol.ok ? sol.tops[k * bw + i] : { type: 'flat', h: qy(gAt[c] + 4) }; }
      yield 'roofs';
    }
    const built = [];
    for (const L of Lt.lots) {
      if (L.kind === 'gap' || L.kind === 'yard') continue;
      const cs = [];
      for (let k = L.z; k < L.z + L.d; k++) for (let i = L.x; i < L.x + L.w; i++) cs.push(k * w + i);
      let h = Math.max(...cs.map((c) => (tops[c] ? tops[c].h : 0))), g0 = Math.min(...cs.map((c) => gAt[c])), g1 = Math.max(...cs.map((c) => gAt[c]));
      const cap = Math.min(...cs.map((c) => Math.min(nearTop[c], sight(c % w, (c / w) | 0), preview(c % w, (c / w) | 0))));
      h = Math.min(h, cap);
      if (h < g1 + 2.5) continue;
      const types = {};
      for (const c of cs) if (tops[c]) types[tops[c].type] = (types[tops[c].type] || 0) + 1;
      const roof = Object.keys(types).sort((a, b) => types[b] - types[a])[0] || 'flat';
      built.push(building(B, F, L, qy(h), g0, roof, cs.map((c) => tops[c] && tops[c].type), r, w, g1));
    }
    return { S, lots: Lt, stats, built };
  }

  // a building on a lot: walls of its kind's material, glazing in rows a storey apart on sills and under hoods or a
  // lintel course, a framed door to the lane, quoins or a downpipe to climb by, and its roof: flat with a parapet or a tank, or pitched in steps (slab, that slides you off), chimneys smoking
  const MATS = { cottage: [['lime', 0], ['lime', 1], ['brick', 0]], tenement: [['brick', 0], ['brick', 1], ['brick', 2]], warehouse: [['brick', 1], ['plate', 0], ['brick', 3]], tower: [['brick', 0], ['brick', 3]] };
  function building(B, F, L, top, g0, roof, types, r, gw, g1) {
    const CELL = 2, s0 = L.z * CELL, s1 = (L.z + L.d) * CELL, t0 = -W + L.x * CELL, t1 = -W + (L.x + L.w) * CELL, inset = 0.5;
    const a0 = s0 + inset, a1 = s1 - inset, b0 = t0 + inset, b1 = t1 - inset, y0 = qd(g0 - 1.5), m = r.pick(MATS[L.kind] || MATS.tenement);
    // (in Sail, the town no more than three storeys under its slates)
    if (B.sail && L.kind !== 'cottage') top = Math.min(top, Math.max(qy(g1 + 3), qy(g0 + 9.5)));
    const box = (sa, sb, ta, tb, ya, yb) => F.box ? F.box(sa, sb, ta, tb, ya, yb) : (() => { const R = F.rect(sa, sb, ta, tb); return [R.x0, ya, R.z0, R.x1, yb, R.z1]; })();
    const put = (q, v, sl) => B.put(q, v, sl, !!B.ruin);
    if (B.ruin) B.fallen(box(a0 - 0.5, a1 + 0.5, b0 - 0.5, b1 + 0.5, y0, top));
    put(box(a0, a1, b0, b1, y0, top), cell(m[0], m[1]));
    // glazing: rows a storey apart on the long faces, each window on a stone sill standing half a metre out (a hold)
    // under a hood or, on a tenement or tower, a lintel course run the length of the face (a ledge to traverse on)
    const storey = L.kind === 'warehouse' ? 4 : 3, trim = cell(...(m[0] === 'lime' ? ['brick', 3] : ['lime', 2]));
    const course = L.kind === 'tenement' || L.kind === 'tower', dt = sn((b0 + b1) / 2 - 0.5), gd = qd(g0);
    // (the faces glazed: the two long sides, out to -t and +t, and the face to the sea, out to -s)
    const faces = [
      { lo: a0, hi: a1, win: (u, v, ya, yb) => box(u, v, b0, b0 + 0.5, ya, yb), out: (u, v, ya, yb) => box(u, v, b0 - 0.5, b0, ya, yb) },
      { lo: a0, hi: a1, win: (u, v, ya, yb) => box(u, v, b1 - 0.5, b1, ya, yb), out: (u, v, ya, yb) => box(u, v, b1, b1 + 0.5, ya, yb) },
      { lo: b0, hi: b1, win: (u, v, ya, yb) => box(a0, a0 + 0.5, u, v, ya, yb), out: (u, v, ya, yb) => box(a0 - 0.5, a0, u, v, ya, yb) },
    ];
    for (let y = qd(g0 + 1.25), row = 0; y + 1.5 < top - 0.5; y += storey, row++) {
      for (const f of faces) {
        for (let u = f.lo + 1; u + 1 <= f.hi - 0.5; u += 2) {
          // (none over the door's frame)
          if (!row && f === faces[2] && u < dt + 1.5 && u + 1 > dt - 0.5) continue;
          put(f.win(u, u + 1, y, y + 1.5), cell('glass', 0));
          put(f.out(u, u + 1, y - 0.25, y), trim);
          if (!course) put(f.out(u, u + 1, y + 1.5, y + 1.75), trim);
        }
        if (course && f.lo + 2 <= f.hi - 0.5) put(f.out(f.lo, f.hi, y + 1.5, y + 1.75), trim);
      }
    }
    // a door on the face to the sea, dark, in a frame of jambs and a hood that stand out (a first hold from the lane)
    put(box(a0, a0 + 0.5, dt, dt + 1, gd + 0.25, gd + 2.25), cell('plate', 5));
    put(box(a0 - 0.5, a0, dt - 0.5, dt, gd, gd + 2.25), trim); put(box(a0 - 0.5, a0, dt + 1, dt + 1.5, gd, gd + 2.25), trim);
    put(box(a0 - 0.5, a0, dt - 0.5, dt + 1.5, gd + 2.25, gd + 2.5), trim);
    // quoins standing out at the corners of a cottage or a tower, a metre apart and turn about on either face, so a
    // corner climbs like a ladder; on a warehouse (but in Sail), an iron downpipe from the eaves on a long face, its
    // collars rungs
    if (L.kind === 'cottage' || L.kind === 'tower') {
      for (const [sc, tc, ds, dz] of [[a0, b0, -1, -1], [a1, b0, 1, -1], [a0, b1, -1, 1], [a1, b1, 1, 1]]) {
        let k = 0;
        for (let y = gd + 0.75; y + 0.5 <= top - 0.25; y += 1, k++) {
          const sa = ds < 0 ? sc : sc - 1, ta = dz < 0 ? tc : tc - 1;
          if (k & 1) put(box(sa, sa + 1, dz < 0 ? tc - 0.5 : tc, dz < 0 ? tc : tc + 0.5, y, y + 0.5), trim);
          else put(box(ds < 0 ? sc - 0.5 : sc, ds < 0 ? sc : sc + 0.5, ta, ta + 1, y, y + 0.5), trim);
        }
      }
    } else if (!course && !B.sail && a1 - a0 >= 4 && top - g0 > 3) {
      // (in a pier between two windows, on the long side the hash picks)
      const hb = PA.hashInt(Math.round(a0 * 2) * 7919 + Math.round(b0 * 2), 0x7c3), side = hb & 1, n = Math.max(1, Math.floor((a1 - a0 - 1.5) / 2)), s = a0 + 2.5 + 2 * ((hb >> 1) % n), e = side ? b1 : b0, o = side ? 1 : -1;
      const [x, z] = F.at(s, e + o * 0.1), ytop = top - 0.25;
      B.prop({ type: 'bits', x, y: gd, z, settle: false, parts: [{ k: 'pole', a: [0, 0, 0], b: [0, ytop - gd, 0], r: 0.06, m: 'iron' }] });
      for (let y = gd + 1; y <= ytop - 0.3; y += PITCH) { const yy = qy(y); B.thin(box(s - 0.3, s + 0.3, side ? e + P.RUNG[0] : e - P.RUNG[1], side ? e + P.RUNG[1] : e - P.RUNG[0], yy - 0.05, yy), 'rung'); }
    }
    // (in Ruin, a shell: the floors gone, into the cellar in some, the door open, fireweed inside)
    if (B.ruin && a1 - a0 >= 3 && b1 - b0 >= 3) {
      const h = PA.hashInt(Math.round(a0 * 2) * 7919 + Math.round(b0 * 2), B.seed), fl = qd(Math.max(0.75, g0 - (h & 1 ? 2.25 : 0)));
      put(box(a0 + 0.5, a1 - 0.5, b0 + 0.5, b1 - 0.5, fl, top + 3), AIR);
      put(box(a0, a0 + 0.5, dt, dt + 1, gd + 0.25, gd + 2.25), AIR);
      const [x, z] = F.at((a0 + a1) / 2, (b0 + b1) / 2);
      PA.KitRuin.weeds((p) => B.prop(p), x, fl, z, 1.4, h);
    }
    // (in Sail, most flat roofs slated and pitched instead: the town before tanks and leads)
    const slated = roof !== 'pitched' && B.sail && L.kind !== 'warehouse' && !types.includes('tank') && (PA.hashInt(Math.round(a0 * 2) * 7919 + Math.round(b0 * 2), 0x5a1) & 3) !== 0, flat = slated ? () => {} : put;
    if (roof === 'pitched' || slated) {
      const along = a1 - a0 >= b1 - b0, n = Math.floor((along ? b1 - b0 : a1 - a0) / 2 / XZ);
      for (let j = 0; j < n; j++) {
        const y = top + j * YL, d = j * XZ;
        const q = along ? box(a0, a1, b0 + d, b1 - d, y, y + YL) : box(a0 + d, a1 - d, b0, b1, y, y + YL);
        const nrm = along ? [F.b[0], F.b[1]] : [F.a[0], F.a[1]];
        put(q, cell('iron', 4), j < n - 1 ? nrm : null);
      }
    }
    if (roof !== 'pitched') {
      // a parapet round a flat roof, or its leads bare
      if (roof === 'parapet' || (L.kind !== 'cottage' && r.chance(0.5))) for (const q of [box(a0, a1, b0, b0 + 0.5, top, top + 0.5), box(a0, a1, b1 - 0.5, b1, top, top + 0.5), box(a0, a0 + 0.5, b0, b1, top, top + 0.5), box(a1 - 0.5, a1, b0, b1, top, top + 0.5)]) flat(q, cell('brick', 3));
      if (types.includes('tank') || (L.kind === 'warehouse' && r.chance(0.4))) { const s = sn(a0 + 1 + r.range(0, Math.max(0, a1 - a0 - 4))), t = sn(b0 + 1 + r.range(0, Math.max(0, b1 - b0 - 4))); put(box(s, s + 2, t, t + 2, top + 1, top + 2.5), cell('plate', 1)); for (const [u, v] of [[s, t], [s + 1.5, t], [s, t + 1.5], [s + 1.5, t + 1.5]]) put(box(u, u + 0.5, v, v + 0.5, top, top + 1), cell('iron', 0)); }
      if (types.includes('skylight')) { const s = sn((a0 + a1) / 2 - 1), t = sn((b0 + b1) / 2 - 0.5); flat(box(s, s + 2, t, t + 1, top - 0.25, top), cell('glass', 0)); }
    }
    // chimneys, smoking
    const nch = L.kind === 'cottage' ? 1 : L.kind === 'warehouse' ? r.int(0, 1) : r.int(1, 2);
    for (let k = 0; k < nch; k++) {
      const s = sn(a0 + 0.5 + r.range(0, Math.max(0, a1 - a0 - 1.5))), t = r.chance(0.5) ? b0 + 0.5 : sn(b1 - 1), hh = qy(top + (roof === 'pitched' || slated ? 1.75 : 1) + r.range(0, 0.75));
      put(box(s, s + 1, t, t + 0.5, top, hh - 0.25), cell('brick', r.int(0, 2))); put(box(s, s + 1, t, t + 0.5, hh - 0.25, hh), cell('brick', 3));
      if (r.chance(0.6)) { const [x, z] = F.at(s + 0.5, t + 0.25); B.prop({ type: 'smoke', x, y: hh, z, h: 9, w: 0.3 }); }
    }
    return { lot: L, top, g0 };
  }

  // a way's boxes as what they are: its tops brick (a tenement's flush glazing on their faces), its catches lower roofs,
  // its rungs and bars iron; over its tops and along its moves the hill cut back, so nothing of it is buried; under the
  // crux, a pit where the ground is not ten metres down, walled round where a lane comes by it
  function cutRoute(B, H, q) {
    const ground = groundOf(H.T), boxes = routeBoxes(q), crux = q.route.crux;
    for (const b of boxes) { const a = b.a, g = gmax(ground, a); if (g > a[4] - 0.25) B.put([a[0] - 0.5, a[4], a[2] - 0.5, a[3] + 0.5, qy(g + 1.5), a[5] + 0.5], AIR); }
    for (const m of q.inst.moves) for (const a of m.keepout || []) { const g = gmax(ground, a); if (g > a[1]) B.put([a[0], a[1], a[2], a[3], qy(Math.max(a[4], g + 1)), a[5]], AIR); }
    for (const p of crux) {
      const L = p.m.landing, y = p.m.y0, a = p.F.box(-1, L.s1, -(L.w || 2) / 2 - 2.5, (L.w || 2) / 2 + 2.5, y - 10.5, y);
      if (gmax(ground, a) > y - 10.25) { const g = gmax(ground, a); B.put([a[0], qd(y - 10.5), a[2], a[3], qy(g + 2), a[5]], AIR); q.pit = a; }
      // (the alley's floor under it paved pale, to be seen from the take-off's edge)
      for (let x = a[0]; x < a[3]; x += 1) for (let z = a[2]; z < a[5]; z += 1) { const f = q.pit ? qd(y - 10.5) : qd(ground(x + 0.5, z + 0.5)); if (f > 0.5) B.put([x, f - 0.5, z, x + 1, f, z + 1], cell('lime', (Math.round(x) + Math.round(z)) & 1 ? 5 : 2)); }
    }
  }
  const ROUTE_LOOK = {
    rooftops: { wall: [['brick', 0], ['brick', 1], ['brick', 2]], band: ['lime', 0], roof: ['iron', 4], low: ['brick', 2], lowRoof: ['iron', 4], pane: 2 },
    ropewalk: { wall: [['plate', 0], ['plate', 3], ['brick', 1]], roof: ['plate', 4], low: ['plate', 1], lowRoof: ['plate', 4], pane: 1.5, clerestory: true },
    chapel: { wall: [['lime', 0], ['lime', 1]], quoin: ['brick', 3], roof: ['iron', 4], low: ['lime', 2], lowRoof: ['iron', 4], pane: 3 },
  };
  function dressRoute(B, H, q) {
    const F = H.F, ground = groundOf(H.T), boxes = routeBoxes(q), base = (a) => qd(Math.max(a[1], gmin(ground, a) - 1.5));
    // (each way's tops are its place's buildings: the Rooftops' brick tenements banded with stone, the Ropewalk's plate
    // sheds glazed under their eaves, the Chapel's limewashed houses with brick quoins; catches the lower roofs round
    // them. Only the materials of the cells: nothing a hand or foot meets is changed)
    const look = ROUTE_LOOK[q.place.place] || ROUTE_LOOK.rooftops;
    const bld = new Map();
    for (const p of q.route.parts) { const k = p.bld !== undefined ? p.bld : q.route.bld ? q.route.bld.get(p.id) : undefined; if (k !== undefined) bld.set(p.id, k); }
    for (const b of boxes) {
      const a = b.a, catchy = b.role === 'catch', k = bld.get(b.src), tone = PA.hashInt(k === undefined ? Math.round(a[0] * 2) : k, PA.hashStr(q.place.place) + (k === undefined ? Math.round(a[2] * 2) : 0)) % 3, lo = base(a);
      const wall = catchy ? look.low : look.wall[tone % look.wall.length];
      B.put([a[0], lo, a[2], a[3], a[4], a[5]], cell(...wall));
      const inner = (x, z) => boxes.some((o) => o !== b && bld.get(o.src) === k && x > o.a[0] && x < o.a[3] && z > o.a[2] && z < o.a[5]);
      if (look.quoin && !catchy) for (const [x, z] of [[a[0], a[2]], [a[3] - 0.5, a[2]], [a[0], a[5] - 0.5], [a[3] - 0.5, a[5] - 0.5]]) if (k === undefined || ![[-0.25, 0.25], [0.75, 0.25], [0.25, -0.25], [0.25, 0.75]].some(([u, v]) => inner(x + u, z + v))) B.put([x, lo, z, x + 0.5, a[4] - 0.25, z + 0.5], cell(...look.quoin));
      if (a[4] - lo > 4) for (let y = qd(lo + 2.5); y + 1.5 < a[4] - 1; y += 3) {
        if (look.band && !catchy) for (const q2 of [[a[0], y - 0.25, a[2], a[3], y, a[2] + 0.5], [a[0], y - 0.25, a[5] - 0.5, a[3], y, a[5]], [a[0], y - 0.25, a[2], a[0] + 0.5, y, a[5]], [a[3] - 0.5, y - 0.25, a[2], a[3], y, a[5]]]) B.put(q2, cell(...look.band));
        if (look.clerestory && y + 3 < a[4] - 1) continue;
        for (let x = a[0] + 0.5; x + 1 <= a[3] - 0.5; x += look.pane) { B.put([x, y, a[2], x + 1, y + 1.5, a[2] + 0.5], cell('glass', 0)); B.put([x, y, a[5] - 0.5, x + 1, y + 1.5, a[5]], cell('glass', 0)); }
        for (let z = a[2] + 0.5; z + 1 <= a[5] - 0.5; z += look.pane) { B.put([a[0], y, z, a[0] + 0.5, y + 1.5, z + 1], cell('glass', 0)); B.put([a[3] - 0.5, y, z, a[3], y + 1.5, z + 1], cell('glass', 0)); }
      }
      B.put([a[0], a[4] - 0.25, a[2], a[3], a[4], a[5]], cell(...(catchy ? look.lowRoof : look.roof)));
      // (a stack at the outer end of each grown roof, smoking)
      if (b.role === 'roof' && a[3] - a[0] >= 2 && a[5] - a[2] >= 2 && (PA.hashInt(Math.round(a[0] * 2), Math.round(a[5] * 2)) & 1)) {
        const own = boxes.filter((o) => o !== b && bld.get(o.src) === k && o.role !== 'roof' && Math.abs(o.a[4] - a[4]) < 0.1)[0], cx = own ? (own.a[0] + own.a[3]) / 2 : 0, cz = own ? (own.a[2] + own.a[5]) / 2 : 0;
        const x = Math.abs(a[0] - cx) > Math.abs(a[3] - cx) ? a[0] : a[3] - 1, z = Math.abs(a[2] - cz) > Math.abs(a[5] - cz) ? a[2] : a[5] - 0.5, hh = a[4] + 1.75;
        B.put([x, a[4], z, x + 1, hh - 0.25, z + 0.5], cell(...look.wall[0])); B.put([x, hh - 0.25, z, x + 1, hh, z + 0.5], cell('brick', 3));
        B.prop({ type: 'smoke', x: x + 0.5, y: hh, z: z + 0.25, h: 9, w: 0.3 });
      }
    }
    for (const b of q.inst.boxes) if (b.kind === 'thin') B.thin(b.a, b.role === 'bar' ? 'bar' : 'rung');
    // (a column of holds up a face is a fire escape's: two iron stringers either side of it; a bar is hung from a trestle
    // whose posts stand on the tops at its ends)
    const cols = new Map();
    for (const b of q.inst.boxes) if (b.kind === 'thin' && b.role !== 'bar') { const k = Math.round((b.a[0] + b.a[3]) * 2) + ',' + Math.round((b.a[2] + b.a[5]) * 2); const c = cols.get(k) || { a: b.a, y0: 1e9, y1: -1e9 }; c.y0 = Math.min(c.y0, b.a[1]); c.y1 = Math.max(c.y1, b.a[4]); cols.set(k, c); }
    for (const c of cols.values()) if (c.y1 - c.y0 > 1.5) {
      const x = (c.a[0] + c.a[3]) / 2, z = (c.a[2] + c.a[5]) / 2, wx = c.a[3] - c.a[0] > c.a[5] - c.a[2];
      B.prop({ type: 'bits', x, y: c.y0, z, settle: false, parts: [-1, 1].map((k) => ({ k: 'pole', a: [wx ? k * 0.42 : 0, -0.3, wx ? 0 : k * 0.42], b: [wx ? k * 0.42 : 0, c.y1 - c.y0 + 0.6, wx ? 0 : k * 0.42], r: 0.03, m: 'iron' })) });
    }
    for (const b of q.inst.boxes) if (b.kind === 'thin' && b.role === 'bar') {
      const a = b.a, y = a[4];
      // (each post beside the bar's line, not on it where a body stands to take it; its arm across to the bar's end)
      const ox = a[3] - a[0] > 1 ? 0 : 0.7, oz = a[3] - a[0] > 1 ? 0.7 : 0;
      for (const [x, z] of [[a[0], a[2]], [a[3], a[5]]]) B.prop({ type: 'bits', x: x + ox, y: y - 2.2, z: z + oz, settle: false, parts: [{ k: 'pole', a: [0, 0, 0], b: [0, 2.6, 0], r: 0.08, m: 'iron' }, { k: 'pole', a: [0, 2.6, 0], b: [-ox, 2.2, -oz], r: 0.06, m: 'iron' }] });
    }
    // the way in: a ladder up from the lane where its first top stands over it
    const pin = q.route.parts.find((p) => p.role === 'in');
    if (pin) {
      const a = pin.m.boxes[0].a, Fp = P.frame(pin.F ? pin.F.at(0, 0) : [a[0], a[2]], pin.F ? pin.F.d : F.a), g = gmax(ground, a);
      if (g - a[4] > 0.75) {
        const F0 = P.frame(pin.m.F.at(-(pin.len || 5) - 0.5, 0), pin.m.F.d);
        for (let y = a[4] + PITCH; y <= g + 0.75; y += PITCH) B.thin(F0.box(...P.RUNG, -0.3, 0.3, qy(y) - 0.05, qy(y)), 'rung');
      } else if (a[4] - inFace(ground, pin).g > 0.75) {
        const { F: F0, g: gf } = inFace(ground, pin);
        for (let y = a[4] - PITCH; y >= gf + 0.3; y -= PITCH) B.thin(F0.box(...P.RUNG, -0.3, 0.3, qy(y) - 0.05, qy(y)), 'rung');
        for (const k of [-0.35, 0.3]) B.thin(F0.box(...P.RUNG, k, k + 0.05, qy(gf), a[4] - 0.5), 'rung');
        void Fp;
      }
    }
    q.stair = stairOut(B, q, ground, F);
    // a lamp at the start and over the rest
    for (const p of q.route.parts) if (p.role === 'in' || p.role === 'rest') Zs.bracket((o) => B.prop(o), p.m.boxes[0].a, ((p.F || p.m.F || {}).d || [1, 0]), { s: 1.6 });
  }
  // off the way out onto the hill: a stair cut into it (or built down to it), a quarter metre a half-metre step
  function stairOut(B, q, ground, F) {
    const po = q.route.parts.find((p) => p.role === 'out');
    if (!po) return 0;
    const a = po.m.boxes[0].a, d = po.m.F ? po.m.F.d : F.a, o = po.m.F ? po.m.F.at(0, 0) : [a[3], a[5]], w = 1.5;
    // (straight on; where the hill behind is too steep for it, along the lip either way)
    const cells = [], walk = (Fo, build) => {
      let y = a[4], n = 0;
      for (let s0 = 0; n < 120; s0 += XZ, n++) {
        const [x, z] = Fo.at(s0 + 0.25, 0), g = qd(ground(x, z));
        if (!build && (B.avoid || []).some((r) => { const b = Fo.box(s0, s0 + XZ, -w, w, 0, 0); return b[0] < r[3] && r[0] < b[3] && b[2] < r[5] && r[2] < b[5]; })) return { n };
        if (Math.abs(g - y) < 0.55) { if (build) { const box = Fo.box(s0, s0 + XZ, -w, w, 0, 0); cells.push([box[0], box[2], box[3], box[5], qd(g)]); } return { n, at: { x, z, y, g } }; }
        y = qy(y + Math.sign(g - y) * Math.min(0.5, Math.abs(g - y) - 0.25));
        if (!build) continue;
        const box = Fo.box(s0, s0 + XZ, -w, w, -10, 0);
        B.put([box[0], qd(Math.min(g, y) - 2), box[2], box[3], y, box[5]], cell('plate', 4));
        B.put([box[0], y, box[2], box[3], qy(Math.max(g, y) + 2.5), box[5]], AIR);
        cells.push([box[0], box[2], box[3], box[5], y]);
      }
      return { n };
    };
    const Fs = [P.frame(o, d), P.frame(o, [-d[1], d[0]]), P.frame(o, [d[1], -d[0]])], Fo = Fs.find((f) => walk(f, false).at) || Fs[0], got = walk(Fo, true);
    if (got.at) q.walkOff = got.at;
    q.stairCells = cells;
    return got.n;
  }
  const gmin = (G, a) => { let g = 1e9; for (const [x, z] of [[a[0] + 0.25, a[2] + 0.25], [a[3] - 0.25, a[2] + 0.25], [a[0] + 0.25, a[5] - 0.25], [a[3] - 0.25, a[5] - 0.25], [(a[0] + a[3]) / 2, (a[2] + a[5]) / 2]]) g = Math.min(g, G(x, z)); return g; };

  // a landmark built as it is drawn from afar
  const LM = { iron: ['iron', 0], brick: ['brick', 0], plate: ['plate', 0], soot: ['brick', 3], slate: ['iron', 4] };
  function dressLand(B, L) {
    if (L.kit && PA.KitIron) { const k = L.kit, o = (PA.kitOf ? PA.kitOf(L.era) : PA.KitIron).build(k.kind, k.seed, k.P, undefined, 'mark'); for (const q of L.plinths || []) B.put(q, cell('brick', 3)); return PA.KitIron.drafts(o, B.T, PA.KitIron.frame(...k.frame), PA.hashInt(k.seed, 0x1a)); }
    for (const q of L.solids) B.put(q.a, cell(...(LM[q.m] || LM.brick)));
    // (in Sail, the Bell in the bell tower's belfry, on its headstock, its rope down)
    if (L.era === 'S' && L.cls === 'tall-thin') { const H = L.top - L.y, y = L.y + H * 0.68 + 0.5; L.bell = { x: L.x, y: y + 1.2, z: L.z }; B.prop({ type: 'bits', x: L.x, y, z: L.z, settle: false, decorHigh: true, parts: [{ k: 'pole', a: [-1.4, 2.6, 0], b: [1.4, 2.6, 0], r: 0.12, m: 'wood' }, { k: 'rock', a: [-0.55, 1.1, -0.55], b: [0.55, 2.4, 0.55], m: 'bronze' }, { k: 'rock', a: [-0.75, 1.0, -0.75], b: [0.75, 1.3, 0.75], m: 'bronze' }, { k: 'pole', a: [0, 1.4, 0], b: [0, -H * 0.6, 0], r: 0.02, m: 'rope' }] }); }
    return [];
  }

  // ------------------------------------------------------------------ the Scree
  // The long way round (design v4 §4.3, §8.3): at the town's far flank, ballast laid against the Town Cliff in
  // switchbacks, each leg three metres wide rising a step of a quarter metre every three quarters of a metre, a kerb
  // too tall to vault along its open side, tip wagons on the turns. Walking only. { legs, len, rise, top }
  function scree(B, H, t, r) {
    const F = H.F, g = groundOf(H.T), c = H.cliffAt(t), foot = c.s, lip = qd(c.lip);
    let g0 = 1e9;
    for (let u = -14; u <= 14; u += 2) g0 = Math.min(g0, g(...F.at(foot - 2, t + u)));
    g0 = qd(g0);
    const L = 26, wid = 3, per = (L / 0.75) * 0.25, n = Math.max(1, Math.ceil((lip - g0) / per)), legs = [];
    let y = g0, len = 0;
    for (let k = 0; k < n; k++) {
      const s1 = foot - (n - 1 - k) * (wid + 0.5), s0 = s1 - wid, dir = k % 2 ? -1 : 1;
      for (let u = 0; u < L; u += 0.75) {
        const tt = t + dir * (u - L / 2), yy = qd(Math.min(lip, y + (u / 0.75) * 0.25)), R = F.rect(s0, s1, Math.min(tt, tt + dir * 0.75), Math.max(tt, tt + dir * 0.75));
        B.put([R.x0, qd(g0 - 2), R.z0, R.x1, yy, R.z1], cell('lime', 2));
        B.put([R.x0, yy, R.z0, R.x1, yy + 3, R.z1], AIR);
        if (k) { const K = F.rect(s0 - 0.5, s0, Math.min(tt, tt + dir * 0.75), Math.max(tt, tt + dir * 0.75)); B.put([K.x0, yy, K.z0, K.x1, yy + 1.5, K.z1], cell('brick', 3)); }
      }
      y = qd(Math.min(lip, y + per)); len += L;
      // (the turn: a landing, a tip wagon on it)
      const tt = t + dir * (L / 2), R = F.rect(s0 - (k < n - 1 ? 0 : 0), s1 + wid + 0.5, tt - 2, tt + 2);
      B.put([R.x0, qd(g0 - 2), R.z0, R.x1, y, R.z1], cell('lime', 2));
      B.put([R.x0, y, R.z0, R.x1, y + 3, R.z1], AIR);
      if (r.chance(0.7)) { const W2 = F.rect(s0 + 0.5, s0 + 2, tt - 1.5, tt - 0.5); B.put([W2.x0, y, W2.z0, W2.x1, y + 1, W2.z1], cell('iron', 3)); }
      legs.push({ s0, s1, y });
    }
    // (off the top onto the hill)
    const T2 = F.rect(foot - wid, c.top + 4, t - 2, t + 2);
    B.put([T2.x0, qd(g0 - 2), T2.z0, T2.x1, lip, T2.z1], cell('lime', 2));
    B.put([T2.x0, lip, T2.z0, T2.x1, lip + 3, T2.z1], AIR);
    return { legs: legs.length, len: len + Math.abs(t) + foot, rise: lip - g0, top: lip, at: F.at(foot, t) };
  }

  // ------------------------------------------------------------------ attach: the town as the harbour holds it
  // Fish Quay's apron: setts from the quay's back ten metres in, level with its deck and the market on it, walled and
  // stepped where the ground stands over it; the lanes out of it paved, a step a quarter metre
  const SETT = (k, s, t) => cell('lime', [5, 3, 7, 5][PA.hashInt(Math.round(s * 2) * 7919 + Math.round(t * 2), 0x5e7) % (k ? 2 : 4)] || 5), APRON = [2, 14];
  function apron(B, H) {
    const F = H.F, ground = groundOf(H.T), y = PA.SeaZones ? PA.SeaZones.AT.quayTop : 2.25;
    for (let t = -W - WX; t < W + WX; t += 1) for (let s = APRON[0]; s < APRON[1]; s += 1) {
      const gs = [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].map(([u, v]) => ground(...F.at(s + u, t + v)));
      if (Math.max(...gs) < -1) continue;
      const R = F.rect(s, s + 1, t, t + 1);
      B.put([R.x0, qd(Math.min(...gs) - 1), R.z0, R.x1, y, R.z1], SETT(0, s, t));
      if (Math.max(...gs) > y - 0.25) B.put([R.x0, y, R.z0, R.x1, qy(Math.max(...gs) + 1.5), R.z1], AIR);
    }
  }
  function paveLane(B, F, ground, s0, t0, n) {
    for (let s = s0; s < s0 + n; s += XZ) for (let t = t0; t < t0 + n; t += XZ) {
      if (s < APRON[1]) continue;
      const R = F.rect(s, s + XZ, t, t + XZ), g = qd(ground((R.x0 + R.x1) / 2, (R.z0 + R.z1) / 2));
      if (g > 0.5) B.put([R.x0, g - 0.5, R.z0, R.x1, g, R.z1], SETT(1, s, t));
    }
  }
  // Chapel & Cut's graves (§5.3): a walled yard on level ground by the chapel, clear of the ways; its rows of stones
  // with their kerbs, the newest (nearest the mountain) facing it
  function graves(B, H, res, LS, ps) {
    const cp = ps.find((p) => p.place === 'chapel'), L = cp && LS.find((q) => q.zone === cp.id);
    if (!L) return null;
    const F = H.F, ground = groundOf(H.T), s0 = sn(F.s(L.x, L.z)), t0 = sn(F.t(L.x, L.z)), D = 6, Wd = 9;
    const taken = res.flatMap((q) => q.inst.boxes.filter((b) => b.kind !== 'thin').map((b) => b.a)).concat((L.plan || L).solids.map((q) => q.a));
    // (by the chapel, else beside its lane anywhere between the apron and the cliff)
    const lane = cp.lane, at = [[0, 9], [0, -9], [-8, 0], [-8, 9], [-8, -9], [8, 0], [0, 14], [0, -14], [-12, 0]].map(([ds, dt]) => [s0 + ds, t0 + dt]);
    for (let s = APRON[1] + 6; s < H.cliffAt(lane).s - 8; s += 4) for (const dt of [8, -8, 14, -14, 20, -20]) at.push([s, lane + dt]);
    for (const [sc, tc] of at) {
      const S0 = sn(sc - D / 2), T0 = sn(tc - Wd / 2), R = F.rect(S0, S0 + D, T0, T0 + Wd), a = [R.x0, -1e3, R.z0, R.x1, 1e3, R.z1];
      if (S0 < APRON[1] + 2 || S0 + D > H.cliffAt(T0 + Wd / 2).s - 4) continue;
      if (taken.some((q) => q[0] < a[3] + 2 && a[0] < q[3] + 2 && q[2] < a[5] + 2 && a[2] < q[5] + 2)) continue;
      let lo = 1e9, hi = -1e9;
      for (let s = S0; s <= S0 + D; s += 1) for (let t = T0; t <= T0 + Wd; t += 1) { const g = ground(...F.at(s, t)); lo = Math.min(lo, g); hi = Math.max(hi, g); }
      if (hi - lo > 3 || lo < 1) continue;
      const y = qd(hi), box = (sa, sb, ta, tb, ya, yb) => { const Q = F.rect(sa, sb, ta, tb); return [Q.x0, ya, Q.z0, Q.x1, yb, Q.z1]; };
      B.put(box(S0, S0 + D, T0, T0 + Wd, qd(lo - 1), y), cell('lime', 3));
      B.put(box(S0, S0 + D, T0, T0 + Wd, y, y + 3), AIR);
      for (const [sa, sb, ta, tb] of [[S0, S0 + 0.5, T0, T0 + Wd / 2 - 1], [S0, S0 + 0.5, T0 + Wd / 2 + 1, T0 + Wd], [S0 + D - 0.5, S0 + D, T0, T0 + Wd], [S0, S0 + D, T0, T0 + 0.5], [S0, S0 + D, T0 + Wd - 0.5, T0 + Wd]]) B.put(box(sa, sb, ta, tb, y, y + 0.75), cell('lime', 1));
      for (let s = S0 + 1.5; s + 1.5 <= S0 + D - 0.5; s += 1.75) for (let t = T0 + 1; t + 0.75 <= T0 + Wd - 1; t += 1.25) {
        const hgt = 0.5 + 0.25 * (PA.hashInt(Math.round(s * 2), Math.round(t * 2)) % 3);
        B.put(box(s + 0.75, s + 1, t, t + 0.5, y, y + hgt), cell('lime', (Math.round(s) + Math.round(t)) % 2 ? 0 : 5));
        B.put(box(s - 0.5, s + 0.75, t, t + 0.5, y, y + 0.25), cell('lime', 5));
      }
      return { a, s: S0, t: T0, y };
    }
    return null;
  }
  function attach(H) {
    const F = H.F, T = H.T, Z = new Lazy();
    let smax = 0;
    for (let t = -W; t <= W; t += 4) smax = Math.max(smax, H.cliffAt(t).s);
    const rect = F.rect(-2, smax + 16, -W - 40, W + 40);
    H.area(-2, smax + 16, -W - 40, W + 40);
    Z.add('town', rect, 1, function* () {
      const t0 = Date.now(), ps = places(H), LS = (T.landmarks || []).filter((L) => ps.some((p) => p.id === L.zone));
      const res = [], B = new Build(T, PA.hashInt(T.seed, 0x70e2), 'town'), r = new PA.RNG(PA.hashInt(T.seed, 0x70e3));
      yield* routes(H, ps, LS, res);
      if (T.era === 'R') { B.ruin = true; B.keep(res); }
      B.sail = T.era === 'S' && !!PA.KitSail;
      // (cuts and pits first, then the town, then the ways and the landmarks over it)
      for (const q of res) cutRoute(B, H, q);
      apron(B, H);
      const yard = graves(B, H, res, LS, ps);
      const cp = ps.find((p) => p.place === 'seacave'), cave = cp && PA.ZonesCave ? PA.ZonesCave.seaCave(H, cp.lane, PA.hashInt(T.seed, 0xca5e)) : null;
      if (cave) { cave.place = cp; cave.build(B); }
      yield 'cave';
      const sp = ps.find((p) => p.place === 'scree'), scr = sp ? scree(B, H, Math.max(-W - 30, Math.min(W + 30, sp.lane)), r) : null;
      const fab = yield* fabric(H, B, res, LS, r, yard ? [yard.a] : []);
      B.avoid = (T.landmarks || []).filter((L) => !L.high).flatMap((L) => ((L.plan || L).solids || []).map((q) => q.a).concat(L.plinths || []));
      for (const q of res) dressRoute(B, H, q);
      if (B.ruin) res.forEach((q, n) => PA.KitRuin.overgrow((p) => B.prop(p), q.route, PA.hashInt(T.seed, 0x70e4 + n)));
      const kits = LS.flatMap((L) => dressLand(B, L));
      const pieces = (yield* B.piecesG({ id: 'town' })).concat(kits);
      return { pieces, res, cave, scree: scr, fabric: fab, lands: LS, graves: yard, ms: Date.now() - t0 };
    });
    T.zoneJobs = (T.zoneJobs || []).concat(Z.jobs);
    Z.F = F; Z.T = T;
    return Z;
  }

  PA.ZonesTown = { WHY, dressLand, buildable, stairOut, scree, site, groundOf, Build, Lazy, places, lands, attach, VERBS, fitted, catches, place, upMove, GAPS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
