// zones.js — a zone from its place spec (design v4 §7.1-7.2, §7.7): the route derived and embedded (grammar.js) and
// proven on the greybox by zcheck, the era's objects claimed round it (claim.js) and its dress put through the mask,
// zcheck again, repaired or rolled again, and the canonical instance where nothing will do; then built into Drafts for
// the tiles or into a World. Each stage draws from a stream of its own, so a zone depends only on (seed, era, place,
// GEN_VERSION). Generation yields between stages; a queue runs it a slice at a time. Pure.
(function (root) {
  'use strict';
  const PA = root.PA, P = PA.Prims, Z = PA.ZCheck, Gr = PA.Grammar, C = PA.Claim;
  const GEN_VERSION = 1, XZ = 0.5, YL = 0.25, SITE = 24, TRIES = 8, REPAIRS = 3, CLAIMS = 3;
  const now = () => (root.performance ? root.performance.now() : Date.now());
  const sn = (v) => Math.round(v / XZ) * XZ, sy = (v) => Math.round(v / YL) * YL;
  const ERA_SALT = { G: 0x0, I: 0x1e0, R: 0x2a7, S: 0x1e0, W: 0x4c1, T: 0x5f3 };

  // ------------------------------------------------------------------ eras
  // the greybox: the route alone, on bare stone (the reference instance, the debug look and the fallback's)
  const kits = { G: { objects: {}, greybox: true } };
  function kit(era) {
    if (!kits[era] && era === 'I' && PA.KitIron) kits.I = C.iron(PA.KitIron);
    if (!kits[era] && era === 'R' && PA.KitRuin && kit('I') !== kits.G) kits.R = PA.KitRuin.wrap(kits.I);
    if (!kits[era] && era === 'S' && PA.KitSail && kit('I') !== kits.G) kits.S = PA.KitSail.wrap(C.iron(PA.KitSail));
    return kits[era] || kits.G;
  }
  // a place's own kit in an era (spec.kit(era) or spec.kits[era]); in Ruin, its Iron kit come down where it has none of its own
  function kitOf(spec, era) {
    const own = (e) => (spec.kit && spec.kit(e)) || (spec.kits && spec.kits[e]);
    const W = era === 'R' ? PA.KitRuin : era === 'S' ? PA.KitSail : null;
    if (W) { const k = own(era) || own('I'); if (k) return W.wrap(k, spec.id); }
    return own(era) || kit(era);
  }

  // ------------------------------------------------------------------ streams
  // derivation (era-free), embedding (era-free: the greybox and every era share the route), claim and dress (the era's)
  function streams(seed, spec, era, k) {
    const place = PA.hashStr(spec.id), zone = PA.hashInt(place, 0x51e), es = ERA_SALT[era] || PA.hashStr(era);
    return {
      derive: new PA.RNG(PA.hashInt(PA.hashInt(seed, 0x2a00 + place * 977 + (spec.tier || 0) * 31), k >> 1)),
      embed: new PA.RNG(PA.hashInt(PA.hashInt(seed, zone ^ 0x3b1), k)),
      claim: new PA.RNG(PA.hashInt(PA.hashInt(seed, zone ^ es ^ 0x4c7), k)),
      dress: new PA.RNG(PA.hashInt(PA.hashInt(seed, zone ^ es ^ 0x5d2), k)),
    };
  }

  // ------------------------------------------------------------------ the instance zcheck checks
  // The route's parts (moves, pads, exits) and the layers over them as one instance: route boxes snapped to
  // the cell grid, each box saying which part or object it came from (src) and its layer.
  function instance(spec, inputs, route, layers) {
    const boxes = [], moves = [], water = spec.catch === 'water' ? (inputs.water || 0) : null;
    for (const p of route.parts) for (const b of p.m.boxes) {
      const a = b.kind === 'thin' ? b.a : [sn(b.a[0]), sy(b.a[1]), sn(b.a[2]), sn(b.a[3]), sy(b.a[4]), sn(b.a[5])];
      boxes.push(Object.assign({}, b, { a, src: p.id, layer: 'route' }));
    }
    for (const L of layers || []) for (const b of L.boxes) boxes.push(Object.assign({ layer: L.name }, b));
    // (a template's miss into a box taller than it lands in front of that box: it is not a fall from there)
    const solid = boxes.filter((b) => b.kind !== 'thin' && b.layer === 'route');
    for (const p of route.parts) if (p.kind === 'move') {
      const m = Object.create(p.m);
      m.footprints = p.m.footprints.filter((f) => !solid.some((b) => f.x > b.a[0] && f.x < b.a[3] && f.z > b.a[2] && f.z < b.a[5] && b.a[4] > f.y + 0.05 && b.a[1] < f.y));
      m.part = p; moves.push(m);
    }
    const crux = route.crux.map((p) => {
      const m = p.m, L = m.landing, a = p.F.at(-0.75, 0), b = p.F.at(Math.min(L.s1 - 0.5, L.s0 + 1), L.t || 0);
      return { verb: p.v, region: !!p.danger, move: moves.findIndex((x) => x.part === p), from: [a[0], m.y0, a[1]], to: [b[0], L.y, b[1]], holds: m.boxes.filter((x) => x.kind === 'thin').map((x) => x.a).concat(p.v === 'Lo' ? [p.F.box(-0.3, 0.3, -(L.w || 3) / 2, (L.w || 3) / 2, m.y0 - 0.2, m.y0 + 0.1)] : [], p.danger ? [p.F.box(L.s0 - 0.3, L.s0 + 0.2, (L.t || 0) - (L.w || 2) / 2 - 0.1, (L.t || 0) + (L.w || 2) / 2 + 0.1, L.y - 0.3, L.y + 0.1)] : [], p.danger || []), group: route.crux.length > 1 ? 0 : undefined };
    });
    const io = (q) => [q[0], q[2], q[1]], forced = (spec.forceable || []).filter((v) => route.der && route.der.nodes.every((n) => n.k !== 'split') && route.parts.some((p) => p.v === v && p.kind === 'move' && Gr.isFace(v)));
    return {
      boxes, extras: [], water, moves, crux, lethal: spec.crux.type === 'L' ? spec.crux.count || 1 : 0, tags: forced,
      ports: { in: io(route.ports.in), outs: route.ports.outs.map(io) }, exits: route.parts.flatMap((p) => p.m.exits.map((x) => Object.assign({ mark: 'fender' }, x))),
      spec: { time: spec.time, rest: spec.rest, skip: spec.skip }, anchor: inputs.anchor, taught: inputs.taught || spec.taught,
    };
  }
  // the parts of a route with what catches its misses: over the sea, its ladders and pontoon
  function parts(spec, route, r, inputs) {
    const more = spec.catch === 'water' ? Gr.exits(route, r, inputs.water || 0, spec) : spec.catches ? spec.catches(route, r, inputs) : [];
    const rt = Object.assign({}, route, { parts: route.parts.concat(more) });
    if (spec.shape) spec.shape(rt, inputs);
    return rt;
  }

  // where the turtle starts, and what the tops stand on: the sea floor (inputs.base, or 4 m under the water) or 20 m
  // under the start
  const embedOpts = (spec, inputs) => Object.assign({ o: inputs.o, d: inputs.d, to: inputs.to, y: inputs.y, water: inputs.water || 0, base: inputs.base !== undefined ? inputs.base : spec.catch === 'water' ? (inputs.water || 0) - 4 : (inputs.y === undefined ? 3 : inputs.y) - 20 }, inputs.embed);

  // what a route keeps clear of: its anchor's solids, and inputs.keep (the boxes of the zones beside it, as made)
  function* keepG(grid, inputs) {
    let n = 0;
    if (inputs.anchor) for (const a of inputs.anchor.solids || []) { grid.reserve('anchor', a, 'ko'); grid.reserve('anchor', a, 'nh'); if (!(++n & 1)) yield; }
    for (const a of inputs.keep || []) { grid.reserve('keep', a, 'ko'); if (!(++n & 1)) yield; }
  }
  const keep = (grid, inputs) => { const it = keepG(grid, inputs); while (!it.next().done); };

  // ------------------------------------------------------------------ the route
  // derive, embed and prove on the greybox: the first of TRIES draws that zcheck passes. (era-free)
  function* findRoute(spec, inputs, seed, opts, log) {
    const derive = spec.derive || Gr.derive;
    for (let k = 0; k < (spec.tries || TRIES); k++) {
      const S = streams(seed, spec, 'G', k), grid = new P.Grid(), eo = embedOpts(spec, inputs);
      yield* keepG(grid, inputs);
      // (where the zone is fitted to its ground (spec.fit): embedded where it starts, then again where that puts it; the
      // fit may ask for a rise to fit the ground better, twice at most; a derive hook is handed that rise as its pin)
      let pin;
      if (spec.fit) {
        let at = null;
        for (let it = 0; it < 3; it++) {
          const S0 = streams(seed, spec, 'G', k), rt0 = Gr.embed(derive(spec, S0.derive, pin), spec, S0.embed, new P.Grid(), eo);
          yield 'fit';
          at = rt0 && spec.fit(rt0, inputs, eo, it);
          if (at && at.rise !== undefined) { pin = at.rise; at = null; continue; }
          break;
        }
        if (!at) { log.push({ k, stage: 'place' }); yield 'place'; continue; }
        Object.assign(eo, at);
      }
      const der = derive(spec, S.derive, pin);
      yield 'derive';
      const rt = Gr.embed(der, spec, S.embed, grid, eo);
      yield 'embed';
      if (!rt) { log.push({ k, stage: 'embed' }); continue; }
      const route = parts(spec, rt, S.embed, inputs);
      yield 'parts';
      const inst = instance(spec, inputs, route);
      if (opts.mutate) opts.mutate(inst, 'route', k);
      const rep = yield* Z.checkG(inst);
      yield 'zcheck';
      log.push({ k, stage: 'zcheck', ok: rep.ok, failures: rep.failures.slice(0, 4) });
      if (rep.ok) return { route, der, grid, inst, rep, k };
    }
    return null;
  }

  // ------------------------------------------------------------------ the era's layers
  // objects claimed round the route and the dress, each through the mask (cells the route reserves or fills are left
  // as they were); props in a no-new-hold volume only where they are high (decorHigh) or collidable
  function* layersG(spec, inputs, R, era, seed, k, opts, drop) {
    const K = kitOf(spec, era), S = streams(seed, spec, era, k), routeSolids = R.inst.boxes.filter((b) => b.kind !== 'thin').map((b) => b.a), mask = new C.Mask(R.grid, routeSolids);
    const picks = K.greybox ? [] : C.claim(R.route, K, S.claim).map((p, n) => Object.assign(p, { id: 'o' + n + ':' + p.kind })), built = C.build(picks.filter((p) => !(drop || []).includes(p.id)), mask, PA.hashInt(seed, 0x0b7 + k), K.ruin);
    yield 'objects';
    const objects = { name: 'object', boxes: [] };
    for (const o of built.objects) {
      for (const b of o.boxes) objects.boxes.push(Object.assign(b, { src: o.id }));
      for (const t of o.thin) objects.boxes.push({ a: t.a, kind: t.thin ? 'thin' : 'solid', role: t.kind === 'bar' ? 'bar' : t.thin ? 'rung' : t.kind || 'beam', ekind: t.kind, mat: t.mat, src: o.id, extra: true });
    }
    const dress = { name: 'dress', boxes: [] }, props = built.props.slice(), cells = new C.Cells(mask), raw = [];
    const ctx = {
      r: S.dress, exits: R.inst.exits, route: R.route, mask,
      put: (a, v, sl) => cells.put(a, v, 'dress', sl), ghost: [], water: spec.catch === 'water' ? inputs.water || 0 : null,
      prop: (p) => { const cell = [Math.floor(p.x / XZ), Math.floor(p.y / YL), Math.floor(p.z / XZ)]; if (p.decorHigh || !mask.reserved(cell[0], cell[1], cell[2])) props.push(Object.assign({ src: 'dress' }, p)); },
      // (what goes round the mask: only a careless dresser does this)
      raw: (b) => raw.push(Object.assign({ src: 'dress:raw' }, b)),
    };
    if (!(drop || []).includes('dress')) (opts.dresser || K.dress || (() => {}))(ctx);
    yield 'dress';
    if (K.ruin) K.ruin(cells, 'dress', PA.hashInt(seed, 0x0b8 + k));
    for (const b of cells.boxes()) dress.boxes.push(b);
    dress.boxes.push(...raw);
    return { objects: built.objects, layers: [objects, dress], props, paint: built.paint, mask, ghost: ctx.ghost };
  }
  // where a failure points: the place it names, if any
  const at = (f) => { const m = / at (-?[\d.]+),(-?[\d.]+)(?:,(-?[\d.]+))?/.exec(f); return m ? (m[3] !== undefined ? [+m[1], +m[3]] : [+m[1], +m[2]]) : null; };
  const near = (o, p, d) => o.boxes.concat(o.thin || []).some((b) => p[0] > b.a[0] - d && p[0] < b.a[3] + d && p[1] > b.a[2] - d && p[1] < b.a[5] + d);

  // ------------------------------------------------------------------ the pipeline
  // opts: { seed, era, mutate(inst, stage, k), dresser(ctx), strict (the era's first draw, no repair), canonical }
  function* generate(spec, inputs, opts) {
    opts = opts || {};
    const t0 = now(), seed = opts.seed >>> 0, era = opts.era || 'G', log = [];
    // (opts.from: the same zone made in another era, whose route this one takes as it is: the route is era-free)
    const F0 = opts.from;
    let R = F0 ? { route: F0.route, der: F0.der, grid: F0.grid, inst: F0.greybox, rep: F0.greyReport, k: F0.tries - 1 } : opts.canonical ? null : yield* findRoute(spec, inputs, seed, opts, log), canonical = !!(F0 && F0.canonical);
    if (!R && !F0) {
      // the canonical instance (v3's skeleton for the place): the greybox of a fixed derivation
      canonical = true;
      const route = spec.canonicalG ? yield* spec.canonicalG(inputs) : spec.canonical(inputs), inst = instance(spec, inputs, route);
      yield 'canonical';
      R = { route, der: route.der, grid: route.grid, inst, rep: yield* Z.checkG(inst), k: -1 };
      yield 'canonical';
    }
    // (opts.reach: what the era's first claim and dress would build round the route, unchecked: for how far it reaches)
    if (opts.reach && era !== 'G') { const L = yield* layersG(spec, inputs, R, era, seed, 0, opts, []); return { spec, inputs, seed, era, route: R.route, der: R.der, grid: R.grid, greybox: R.inst, greyReport: R.rep, canonical, tries: R.k + 1, inst: instance(spec, inputs, R.route, L.layers), reach: true }; }
    const res = { spec, inputs, seed, era, gen: GEN_VERSION, route: R.route, der: R.der, grid: R.grid, greybox: R.inst, greyReport: R.rep, canonical, tries: R.k + 1, log, repairs: 0, objects: [], props: [], paint: [] };
    if (era === 'G' || kitOf(spec, era).greybox) Object.assign(res, { inst: R.inst, report: R.rep });
    else {
      // the era: claim and dress; whatever the greybox diff names is taken out at once (it changed what the route
      // holds); then zcheck, and repair: drop the objects its failures point at, then the dress, then every object,
      // REPAIRS passes at most; then another claim draw (CLAIMS in all); then the route with nothing on it
      let done = null;
      for (let k = 0; k < (opts.strict ? 1 : CLAIMS) && !done; k++) {
        const drop = [];
        for (let pass = 0; pass <= (opts.strict ? 0 : REPAIRS); pass++) {
          let L = yield* layersG(spec, inputs, R, era, seed, k, opts, drop);
          yield 'claim';
          // (layers that hold nothing change nothing: the greybox's proof stands)
          if (!opts.mutate && !opts.strict && L.layers.every((x) => !x.boxes.length)) { done = { inst: R.inst, rep: R.rep, L, diff: [] }; break; }
          let inst = instance(spec, inputs, R.route, L.layers), d = yield* diffG(R.inst, inst, R.grid);
          if (d.length && !opts.strict) {
            const bad = [...new Set(d.map((x) => (x.src && x.src.startsWith('dress') ? 'dress' : x.src)).filter(Boolean))];
            drop.push(...(bad.length ? bad : L.objects.map((o) => o.id).concat(['dress'])));
            L = yield* layersG(spec, inputs, R, era, seed, k, opts, drop);
            yield 'claim';
            inst = instance(spec, inputs, R.route, L.layers); d = yield* diffG(R.inst, inst, R.grid);
            res.repairs++;
          }
          if (opts.mutate) opts.mutate(inst, 'era', k);
          yield 'layers';
          const rep = yield* Z.checkG(inst);
          if (d.length) { rep.ok = false; rep.failures.push(...d.map((x) => 'diff ' + x.what + ' ' + (x.src || ''))); }
          yield 'era';
          log.push({ k, pass, stage: 'era', ok: rep.ok, failures: rep.failures.slice(0, 4) });
          if (rep.ok || opts.strict) { done = { inst, rep, L, diff: d }; break; }
          res.repairs++;
          const ps = rep.failures.map(at).filter(Boolean), hit = L.objects.filter((o) => ps.some((p) => near(o, p, 3)));
          if (hit.length) drop.push(...hit.map((o) => o.id));
          else if (!drop.includes('dress') && L.layers[1].boxes.length) drop.push('dress');
          else if (L.objects.length) drop.push(...L.objects.map((o) => o.id));
          else break;
        }
      }
      if (!done) done = { inst: R.inst, rep: R.rep, L: { objects: [], props: [], paint: [] } };
      Object.assign(res, { inst: done.inst, report: done.rep, diff: done.diff || [], objects: done.L.objects, props: done.L.props, paint: done.L.paint, ghost: done.L.ghost || [] });
    }
    res.ms = now() - t0;
    return res;
  }
  // the same, all at once
  function make(spec, inputs, opts) { const it = generate(spec, inputs, opts); for (;;) { const s = it.next(); if (s.done) return s.value; } }

  // ------------------------------------------------------------------ the greybox diff (§7.7)
  // Inside every reservation, the greybox and the era's instance must hold the same: each cell's occupancy and class
  // (solid, slab, thin, empty), each thin box, and each ledge (y, e, lo, hi, cls) to a centimetre. What differs, and
  // the object or layer nearest it.
  function diff(G, I, grid) { const it = diffG(G, I, grid); for (;;) { const r = it.next(); if (r.done) return r.value; } }
  function* diffG(G, I, grid) {
    const WG = yield* Z.worldG(G);
    yield 'diff';
    const WI = yield* Z.worldG(I), out = [], q = [];
    yield 'diff';
    let nn = 0;
    const cls = (W, x, y, z) => { const bs = W.query(x - 0.01, y - 0.01, z - 0.01, x + 0.01, y + 0.01, z + 0.01, q); return bs.some((b) => b.thin) ? 'thin' : bs.some((b) => b.slab) ? 'slab' : bs.length ? 'solid' : ''; };
    const cells = [];
    for (const [key, e] of grid.cells) {
      if (e.ko === undefined && e.nh === undefined) continue;
      const i = Math.floor(key / 67108864) - 4096, rem = key - (i + 4096) * 67108864, k = Math.floor(rem / 8192) - 4096, j = rem - (k + 4096) * 8192 - 4096;
      cells.push([i, j, k]);
    }
    const inRes = (x, y, z) => { const e = grid.cells.get((Math.floor(x / XZ) + 4096) * 67108864 + (Math.floor(z / XZ) + 4096) * 8192 + (Math.floor(y / XZ) + 4096)); return !!e && (e.ko !== undefined || e.nh !== undefined); };
    const src = (x, y, z) => { const bs = I.boxes.filter((b) => b.layer !== 'route' && x > b.a[0] - 1.1 && x < b.a[3] + 1.1 && y > b.a[1] - 1.1 && y < b.a[4] + 1.1 && z > b.a[2] - 1.1 && z < b.a[5] + 1.1); return bs.length ? bs[0].src : null; };
    for (const [i, j, k] of cells) for (const [dx, dy, dz] of [[0.25, 0.125, 0.25], [0.25, 0.375, 0.25]]) {
      if (!(++nn & 1023)) yield 'diff';
      const x = i * XZ + dx, y = j * XZ + dy, z = k * XZ + dz, a = cls(WG, x, y, z), b = cls(WI, x, y, z);
      if (a !== b) { out.push({ what: 'cell', at: [x, y, z], G: a, I: b, src: src(x, y, z) }); if (out.length > 20) return out; }
    }
    const thin = (inst) => new Set(inst.boxes.filter((b) => b.kind === 'thin' && inRes((b.a[0] + b.a[3]) / 2, (b.a[1] + b.a[4]) / 2, (b.a[2] + b.a[5]) / 2)).map((b) => b.a.map((v) => v.toFixed(2)).join(' ')));
    const tg = thin(G), ti = thin(I);
    for (const s of ti) if (!tg.has(s)) { const a = s.split(' ').map(Number); out.push({ what: 'thin', box: a, src: src((a[0] + a[3]) / 2, (a[1] + a[4]) / 2, (a[2] + a[5]) / 2) }); }
    for (const s of tg) if (!ti.has(s)) out.push({ what: 'thin gone', box: s });
    const ledges = (W) => {
      const m = new Map();
      for (const L of W.ledges) {
        const t = (L.lo + L.hi) / 2, x = L.alongZ ? L.e + L.nx * 0.05 : t, z = L.alongZ ? t : L.e + L.nz * 0.05;
        if (inRes(x, L.y - 0.05, z)) m.set([L.y, L.e, L.lo, L.hi].map((v) => v.toFixed(2)).join(' ') + ' ' + L.cls + (L.alongZ ? 'z' : 'x'), [x, L.y, z]);
      }
      return m;
    };
    yield 'diff';
    const lg = ledges(WG), li = ledges(WI);
    for (const [s, p] of li) if (!lg.has(s)) out.push({ what: 'ledge', ledge: s, src: src(...p) });
    for (const [s, p] of lg) if (!li.has(s)) out.push({ what: 'ledge gone', ledge: s, src: src(...p) });
    return out;
  }

  // ------------------------------------------------------------------ emit
  // into Drafts (ruins.js), one per 24 m site its boxes' centres fall in: the route's solids in stone (the greybox) or
  // the material the object that took them paints them, the objects' and the dress's cells as they are, thin boxes as
  // extras, props as props
  function emit(res, T, split) { const it = emitG(res, T, split); for (;;) { const r = it.next(); if (r.done) return r.value; } }
  // the same, a slice at a time (a site's piece finished in each)
  // (split: each solid cut on the sites' seams, so no piece reaches into another site)
  function* emitG(res, T, split) {
    const sites = new Map(), STONE = PA.Ruins.STONE, D = (x, z) => {
      const key = Math.floor(x / SITE) + ',' + Math.floor(z / SITE);
      if (!sites.has(key)) { const d = new PA.Ruins.Draft(T, PA.hashInt(res.seed, PA.hashStr(res.spec.id + key)), sn(x), sn(z)); d.kind = 'zone-' + res.spec.id; sites.set(key, d); }
      return sites.get(key);
    };
    const paint = (a) => { for (const p of res.paint) if (p.box && p.box.every((v, k) => Math.abs(v - a[k]) < 0.26)) return p; return null; };
    // (no solid extra in the room over a way in or out)
    const ports = [res.inst.ports.in, ...res.inst.ports.outs];
    let nb = 0;
    for (const b of res.inst.boxes) {
      if (!(++nb & 63)) yield;
      const a = b.a, c = D((a[0] + a[3]) / 2, (a[2] + a[5]) / 2), d = !split ? c : { extras: c.extras, put: (x0, x1, y0, y1, z0, z1, ...r) => { for (let i = Math.floor(x0 / SITE); i * SITE < x1 - 1e-6; i++) for (let k = Math.floor(z0 / SITE); k * SITE < z1 - 1e-6; k++) { const u0 = Math.max(x0, i * SITE), u1 = Math.min(x1, (i + 1) * SITE), v0 = Math.max(z0, k * SITE), v1 = Math.min(z1, (k + 1) * SITE); if (u1 - u0 > 1e-6 && v1 - v0 > 1e-6) D((u0 + u1) / 2, (v0 + v1) / 2).put(u0, u1, y0, y1, v0, v1, ...r); } } };
      if (b.kind !== 'thin' && b.extra && ports.some((q) => a[0] < q[0] + 0.5 && a[3] > q[0] - 0.5 && a[2] < q[2] + 0.5 && a[5] > q[2] - 0.5 && a[1] < q[1] + 2.5 && a[4] > q[1] + 0.05)) continue;
      if (b.kind === 'thin' || b.extra) d.extras.push({ x0: a[0], y0: a[1], z0: a[2], x1: a[3], y1: a[4], z1: a[5], kind: b.ekind || (b.role === 'bar' ? 'bar' : b.kind === 'thin' ? 'rung' : 'beam'), thin: b.kind === 'thin', mat: b.mat });
      else {
        // (a top an object took is in its material, and its top half metre in the object's deck where it has one)
        const p = b.layer === 'route' && paint(a), sl = b.slab || (b.role === 'slab' ? [0, 0] : null);
        d.put(a[0], a[3], a[1], a[4], a[2], a[5], b.v || (p && p.v) || STONE + (b.layer === 'route' ? 0 : 2), false, sl);
        if (p && p.top) d.put(a[0], a[3], Math.max(a[1], a[4] - 0.5), a[4], a[2], a[5], p.top, false, sl);
        // (bands of other materials up its sides: a boot-top at the water, a rubbing band, windows)
        for (const [y0, y1, v] of b.bands || []) if (Math.min(a[4], y1) > Math.max(a[1], y0)) d.put(a[0], a[3], Math.max(a[1], y0), Math.min(a[4], y1), a[2], a[5], v, false, sl);
        // (in Ruin, moss over half the route's tops: their colour only)
        if (res.era === 'R' && b.layer === 'route' && !b.bands && PA.cell && (PA.hashInt(Math.round(a[0] * 2) * 7919 + Math.round(a[2] * 2), Math.round(a[4] * 4)) & 3) < 2) d.put(a[0], a[3], a[4] - 0.25, a[4], a[2], a[5], PA.cell('turf', (Math.round(a[0]) & 1) * 3 + 1), false, sl);
        // (and its four upright edges in another: the chords of a lattice)
        if (b.edges) for (const [x0, z0] of [[a[0], a[2]], [a[3] - 0.5, a[2]], [a[0], a[5] - 0.5], [a[3] - 0.5, a[5] - 0.5]]) d.put(x0, x0 + 0.5, Math.max(a[1], b.edges[0]), a[4], z0, z0 + 0.5, b.edges[1], false, sl);
        // (and the parts of it the object paints in its own materials, course by course)
        for (const q of (p && p.parts) || []) { const c = [0, 1, 2].map((k) => Math.max(a[k], q[k])).concat([3, 4, 5].map((k) => Math.min(a[k], q[k]))); if (c[0] < c[3] && c[1] < c[4] && c[2] < c[5]) d.put(c[0], c[3], c[1], c[4], c[2], c[5], q[6], false, sl); }
      }
    }
    for (const p of res.props) D(p.x, p.z).props.push(p);
    const out = [];
    for (const d of sites.values()) { yield; const R = d.finish(); if (R) { R.zone = { id: res.spec.id, era: res.era }; out.push(R); } }
    return out;
  }
  // into a World, as zcheck builds it (for tests and tools)
  function world(res, W) { W = W || new PA.World(); const w = Z.world(res.inst); for (const b of w.boxes) W.add(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1, { kind: b.kind, thin: b.thin, slab: b.slab, noLedge: b.noLedge }); W.addLedges(W.boxes); W.water = w.water; return W; }
  // a hash of what was built (golden hashes, order independence)
  function hash(inst) {
    let h = 0x811c9dc5;
    const add = (s) => { for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); };
    for (const b of inst.boxes) add(b.a.map((v) => v.toFixed(2)).join(',') + b.kind + (b.v || '') + ';');
    return (h >>> 0).toString(16);
  }

  // ------------------------------------------------------------------ the canonical instance
  // a fixed derivation (nodes as derive makes them), embedded from a fixed stream: a place's v3 skeleton
  function fixed(spec, inputs, nodes) {
    const der = { nodes: JSON.parse(JSON.stringify(nodes)) };
    der.sig = Gr.sig(der.nodes); der.tokens = Gr.tokens(der.nodes);
    for (let k = 0; k < 16; k++) {
      const r = new PA.RNG(0xc0ffee + k), grid = new P.Grid();
      if (inputs.keep) keep(grid, { keep: inputs.keep });
      const rt = Gr.embed(JSON.parse(JSON.stringify(der)), spec, r, grid, embedOpts(spec, inputs));
      if (rt) return Object.assign(parts(spec, rt, r, inputs), { grid, der });
    }
    throw new Error('zones: no canonical instance for ' + spec.id);
  }

  // ------------------------------------------------------------------ the queue
  // zones to make, most wanted first (lower prio), each a slice at a time: step(ms) works for up to ms and returns
  // whether anything is left
  class Queue {
    constructor() { this.jobs = []; this.done = new Map(); }
    want(key, prio, start) {
      if (this.done.has(key)) return this.done.get(key);
      const j = this.jobs.find((x) => x.key === key);
      if (j) { j.prio = Math.min(j.prio, prio); } else this.jobs.push({ key, prio, start, it: null });
      this.jobs.sort((a, b) => a.prio - b.prio);
      return null;
    }
    get(key) { return this.done.get(key); }
    busy() { return this.jobs.length > 0; }
    step(ms) {
      const t0 = now();
      while (this.jobs.length && now() - t0 < ms) {
        const j = this.jobs[0];
        if (!j.it) j.it = j.start();
        const s = j.it.next();
        if (s.done) { this.done.set(j.key, s.value); this.jobs.shift(); }
      }
      return this.jobs.length > 0;
    }
  }

  // ------------------------------------------------------------------ off the page's thread
  // Every zone job of a terrain run to its end, most wanted first, and what each made as the page needs it (the job's
  // pack()), cut into parts small enough that taking one in costs a frame nothing: { key, items, meta, last }
  const PART = 6;
  function* pack(T) {
    const jobs = (T.zoneJobs || []).filter((j) => j.pack).sort((a, b) => a.prio - b.prio);
    for (const j of jobs) {
      const it = j.iter();
      // (a sign of life every second or two of the work)
      for (let t = now(); !it.next().done;) if (now() - t > 1500) { t = now(); yield { tick: true }; }
      const v = j.pack();
      for (let i = 0; i < v.items.length || i === 0; i += PART) { const last = i + PART >= v.items.length; yield { key: j.key, items: v.items.slice(i, i + PART), meta: last ? v.meta : null, last }; }
    }
  }
  // The same terrain made again in a worker (from the page's own generator source, src), its zone jobs run there flat
  // out from the start of the run, and each one's work installed here as it comes: the page's thread only ever takes
  // finished pieces in (the terrain itself takes seconds to make before the first job starts). While it is live, whoever needs a job waits for it (the jobs' ready()). In a hurry (the ground
  // a run starts on, or a job wanted this instant) the job is made here as well, a slice at a time, and whichever is
  // done first stands; with no worker, or after an error, they all are, as they are without it. What comes out is the
  // same every way.
  class Remote {
    get waits() { return this.live && !this.hurry; }
    constructor(T, src, world, era) {
      this.T = T; this.live = false; this.hurry = false; this.done = false; this.rev = 0; this.last = 0; this.url = null; this.parts = new Map(); this.w = null;
      const jobs = (T.zoneJobs || []).filter((j) => j.pack);
      if (!src || !jobs.length || !root.Worker || !root.Blob || !root.URL) return;
      try {
        const url = root.URL.createObjectURL(new root.Blob([src, '\n;(' + workerMain.toString() + ')();'], { type: 'text/javascript' }));
        this.w = new root.Worker(url); this.url = url;
        this.w.onmessage = (e) => this.take(e.data);
        this.w.onerror = () => this.drop();
        this.w.postMessage({ seed: T.seed, world, era });
        this.live = true; this.last = now();
      } catch (err) { this.drop(); }
    }
    take(m) {
      if (!this.live) return;
      this.last = now();
      if (this.url) { root.URL.revokeObjectURL(this.url); this.url = null; }
      if (m.tick) return;
      if (m.fail) { this.drop(); return; }
      if (m.done) { this.done = true; this.drop(); return; }
      const got = this.parts.get(m.key) || { items: [] };
      this.parts.set(m.key, got);
      for (const x of m.items) got.items.push(x);
      if (!m.last) return;
      this.parts.delete(m.key);
      const j = (this.T.zoneJobs || []).find((x) => x.key === m.key);
      if (j) j.install({ items: got.items, meta: m.meta });
      this.rev++;
    }
    // (a worker not heard from in two minutes is taken for dead)
    check() { if (this.live && now() - this.last > 120000) this.drop(); }
    drop() { this.live = false; this.parts.clear(); if (this.url) { root.URL.revokeObjectURL(this.url); this.url = null; } if (this.w) { try { this.w.terminate(); } catch (err) { /* gone already */ } this.w = null; } }
  }
  // (the worker's own code: written out as text after the generator's source, so it may use nothing from this scope)
  function workerMain() {
    self.onmessage = (e) => {
      try {
        const PA = self.PA, d = e.data, T = new (d.world === 'fells' ? PA.TerrainC : PA.TerrainD)(d.seed, d.era);
        for (const m of PA.Zones.pack(T)) self.postMessage(m);
        self.postMessage({ done: true });
      } catch (err) { self.postMessage({ fail: String((err && err.stack) || err) }); }
    };
  }

  // Lamps are objects, never route marks (D9): on an iron bracket off a top's side under its edge, out of the line a body
  // takes across it (d: that line); or on a post of their own
  function bracket(prop, a, d, o) {
    const side = (o && o.side) || 1, nx = Math.abs(d[0]) > 0.5 ? 0 : side, nz = Math.abs(d[0]) > 0.5 ? side : 0;
    const x = nx > 0 ? a[3] : nx < 0 ? a[0] : (a[0] + a[3]) / 2, z = nz > 0 ? a[5] : nz < 0 ? a[2] : (a[2] + a[5]) / 2, y = a[4] - 1.1;
    prop({ type: 'bits', x, y, z, settle: false, parts: [{ k: 'pole', a: [0, 0.35, 0], b: [nx * 0.8, 0.35, nz * 0.8], r: 0.04, m: 'iron' }, { k: 'pole', a: [0, -0.25, 0], b: [nx * 0.55, 0.35, nz * 0.55], r: 0.03, m: 'iron' }] });
    prop({ type: 'lamp', x: x + nx * 0.8, y, z: z + nz * 0.8, chain: 0.3, s: (o && o.s) || 1.4, light: (o && o.light) || 'oil', decorHigh: !!(o && o.decorHigh) });
  }
  function lampPost(prop, x, y, z, o) {
    prop({ type: 'bits', x, y, z, settle: false, parts: [{ k: 'pole', a: [0, 0, 0], b: [0, 2.5, 0], r: 0.06, m: 'iron' }] });
    prop({ type: 'lamp', x, y: y + 2.5, z, chain: 0.1, s: (o && o.s) || 1.3, light: (o && o.light) || 'arc', decorHigh: !!(o && o.decorHigh) });
  }
  PA.Zones = { kitOf, bracket, lampPost, GEN_VERSION, ERA_SALT, kits, kit, streams, instance, parts, generate, make, diff, emit, emitG, world, hash, fixed, Queue, pack, Remote };
})(typeof globalThis !== 'undefined' ? globalThis : this);
