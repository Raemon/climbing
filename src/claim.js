// claim.js — route-first object placement (design v4 §7.3, M-B): the era's objects take the moves of a zone's route as
// their own (a ship's deck is the landing of a hop, a stack of containers the top a catch reaches), fitted round the
// route's boxes, which they never change: whatever an object would put inside a move's keep-out or no-new-hold volume,
// or inside the route's own boxes, is left out cell by cell. A beam search picks the objects; what none takes gets a
// filler or nothing. Pure.
(function (root) {
  'use strict';
  const PA = root.PA, P = PA.Prims;
  const XZ = 0.5, YL = 0.25, B = 2;
  const sk = (c) => (c.sl ? c.sl.join(':') : '');
  const ck = (i, k, j) => (i + 4096) * 67108864 + (j + 4096) * 16384 + (k + 8192);

  // ------------------------------------------------------------------ the mask
  // what nothing but the route may fill: the reserved volumes of the grid (keep-out and no-new-hold) and the route's
  // own solid boxes. hit(i, k, j) on the cells of a Draft (0.5 x 0.25 x 0.5)
  class Mask {
    constructor(grid, boxes) {
      this.grid = grid; this.idx = new Map();
      for (const a of boxes) for (let u = Math.floor(a[0] / B); u <= Math.floor((a[3] - 1e-6) / B); u++) for (let v = Math.floor(a[2] / B); v <= Math.floor((a[5] - 1e-6) / B); v++) {
        const key = u + ',' + v;
        if (!this.idx.has(key)) this.idx.set(key, []);
        this.idx.get(key).push(a);
      }
    }
    reserved(i, k, j, m) {
      if (!this.grid) return false;
      const g = Math.floor((k * YL) / XZ + 1e-6);
      m = m || 0;
      for (let a = -m; a <= m; a++) for (let b = -m; b <= m; b++) for (let c = -m; c <= m; c++) {
        const e = this.grid.cells.get((i + a + 4096) * 67108864 + (j + b + 4096) * 8192 + (g + c + 4096));
        if (e && (e.ko !== undefined || e.nh !== undefined)) return true;
      }
      return false;
    }
    route(x, y, z) { for (const a of this.idx.get(Math.floor(x / B) + ',' + Math.floor(z / B)) || []) if (x > a[0] && x < a[3] && z > a[2] && z < a[5] && y > a[1] && y < a[4]) return true; return false; }
    // (and half a metre off a reservation: an object's own edge is never in one)
    hit(i, k, j) { return this.reserved(i, k, j, 1) || this.route((i + 0.5) * XZ, (k + 0.5) * YL, (j + 0.5) * XZ); }
    // a box (an AABB) touches what is kept
    box(a) {
      for (let i = Math.floor(a[0] / XZ + 1e-6); i < Math.ceil(a[3] / XZ - 1e-6); i++) for (let j = Math.floor(a[2] / XZ + 1e-6); j < Math.ceil(a[5] / XZ - 1e-6); j++) for (let k = Math.floor(a[1] / YL + 1e-6); k < Math.ceil(a[4] / YL - 1e-6); k++) if (this.hit(i, k, j)) return true;
      return false;
    }
  }

  // ------------------------------------------------------------------ cells
  // a layer of cells as a Draft would have them (a value each: a material cell, or 0 for air cut out of the layer),
  // put through a mask; as boxes again for zcheck and the diff
  class Cells {
    constructor(mask) { this.mask = mask; this.c = new Map(); this.clipped = 0; }
    put(a, v, src, sl) {
      for (let i = Math.round(a[0] / XZ); i < Math.round(a[3] / XZ); i++) for (let j = Math.round(a[2] / XZ); j < Math.round(a[5] / XZ); j++) for (let k = Math.round(a[1] / YL); k < Math.round(a[4] / YL); k++) {
        if (this.mask && this.mask.hit(i, k, j)) { this.clipped++; continue; }
        if (v) this.c.set(ck(i, k, j), { v, src, i, k, j, sl }); else this.c.delete(ck(i, k, j));
      }
    }
    // runs up each column, then equal runs side by side along x merged
    boxes() {
      const cols = new Map();
      for (const e of this.c.values()) { const key = e.i + ',' + e.j; if (!cols.has(key)) cols.set(key, []); cols.get(key).push(e); }
      const runs = new Map();
      for (const col of cols.values()) {
        col.sort((a, b) => a.k - b.k);
        for (let n = 0; n < col.length;) {
          let e = n;
          while (e + 1 < col.length && col[e + 1].k === col[e].k + 1 && col[e + 1].v === col[n].v && col[e + 1].src === col[n].src && sk(col[e + 1]) === sk(col[n])) e++;
          const key = col[n].j + ',' + col[n].k + ',' + col[e].k + ',' + col[n].v + ',' + sk(col[n]) + ',' + col[n].src;
          if (!runs.has(key)) runs.set(key, []);
          runs.get(key).push(col[n].i);
          n = e + 1;
        }
      }
      const out = [];
      for (const [key, is] of runs) {
        const [j, k0, k1, v] = key.split(',').map(Number), sl = key.split(',')[4], src = key.split(',').slice(5).join(',');
        is.sort((a, b) => a - b);
        for (let n = 0; n < is.length;) {
          let e = n;
          while (e + 1 < is.length && is[e + 1] === is[e] + 1) e++;
          out.push(Object.assign({ a: [is[n] * XZ, k0 * YL, j * XZ, (is[e] + 1) * XZ, (k1 + 1) * YL, (j + 1) * XZ], kind: 'solid', role: 'body', v, src }, sl ? { slab: sl.split(':').map(Number) } : {}));
          n = e + 1;
        }
      }
      return out;
    }
  }

  // ------------------------------------------------------------------ claiming
  // The moves of the route, in order along each lane: what an object may take. A kit's object type declares
  // claims(slots, i, r) -> null or { n (slots taken from i on), kind, build(ctx) -> { cells: [{ a, v }], thin: [{ a,
  // kind }], props, paint: [{ box, v }] } }; a beam (width 4) keeps the best few ways of covering the route, scored by
  // the slots covered times the type's weight, a little more for bigger objects, less for the same type twice running.
  function slots(route) {
    const lanes = new Map();
    for (const p of route.parts) if (p.kind === 'move' || p.kind === 'pad') { if (!lanes.has(p.lane)) lanes.set(p.lane, []); lanes.get(p.lane).push(p); }
    return [...lanes.values()].map((ps) => ps.map((p) => {
      const L = p.m.landing, top = p.m.boxes.find((b) => b.role === 'landing' || b.role === p.role) || p.m.boxes[0];
      return { part: p, v: p.v || p.role, y0: p.y0 === undefined ? p.m.y0 : p.y0, y: L.y, F: p.F || p.m.F, L, top: top && top.a, w: L.w || 2, len: L.s1 - L.s0 };
    }));
  }
  function claim(route, kit, r, opts) {
    opts = opts || {};
    const W = opts.width || 4, out = [];
    for (const lane of slots(route)) {
      let beam = [{ i: 0, score: 0, picks: [], last: null }];
      for (let step = 0; step < lane.length * 2 && beam.some((s) => s.i < lane.length); step++) {
        const next = [];
        for (const s of beam) {
          if (s.i >= lane.length) { next.push(s); continue; }
          next.push({ i: s.i + 1, score: s.score, picks: s.picks, last: null });
          for (const [kind, T] of Object.entries(kit.objects)) {
            const c = T.claims(lane, s.i, r);
            if (!c) continue;
            next.push({ i: s.i + c.n, score: s.score + c.n * (T.weight || 1) * (1 + 0.1 * (c.size || 0)) - (kind === s.last ? 0.6 : 0) + r.next() * 0.2, picks: s.picks.concat([Object.assign({ kind, at: s.i }, c)]), last: kind });
          }
        }
        next.sort((a, b) => b.score - a.score);
        beam = next.slice(0, W);
      }
      out.push(...beam[0].picks);
    }
    return out;
  }
  // the objects built, each through the mask: { boxes (solid, by cell), thin, props, paint, objects: [{ id, kind,
  // boxes, clipped }] }
  function build(picks, mask, seed, ruin) {
    const objects = [], thin = [], props = [], paint = [];
    picks.forEach((pk, n) => {
      const id = pk.id || 'o' + n + ':' + pk.kind, b = pk.build({ seed: PA.hashInt(seed, n), mask }), cells = new Cells(mask);
      for (const c of b.cells || []) cells.put(c.a, c.v, id, c.sl);
      if (ruin) ruin(cells, id, seed);
      const keep = (b.thin || []).filter((t) => !mask.box(t.a));
      for (const t of keep) thin.push(Object.assign({ src: id }, t));
      for (const p of b.props || []) props.push(Object.assign({ src: id }, p));
      for (const p of b.paint || []) paint.push(Object.assign({ src: id }, p));
      objects.push({ id, kind: pk.kind, boxes: cells.boxes(), thin: keep, clipped: cells.clipped + (b.thin || []).length - keep.length, at: pk.at, n: pk.n });
    });
    return { objects, thin, props, paint };
  }

  // ------------------------------------------------------------------ the Iron era's objects (kit_iron.js)
  // which of the kit's objects take which moves, and how one is sized and set down to fit: a lighter's deck is the
  // landing of a hop or a long jump, a container's roof the top a catch reaches, a bollard stands on a pad's edge.
  function iron(K) {
    const solids = (o, F) => { const { boxes } = K.world(o, F); return boxes; };
    const asCells = (bs) => ({ cells: bs.filter((b) => !b.thin && !b.extra).map((b) => ({ a: [b.x0, b.y0, b.z0, b.x1, b.y1, b.z1], v: b.mat !== undefined ? K.cellOf(b.mat) : K.cellOf('plate') })), thin: bs.filter((b) => b.thin || b.extra).map((b) => ({ a: [b.x0, b.y0, b.z0, b.x1, b.y1, b.z1], kind: b.kind, thin: !!b.thin })) });
    const frameOf = (sl, s, t, y) => { const [x, z] = sl.F.at(s, t); return K.frame(x, z, y, sl.F.d); };
    return {
      objects: {
        lighter: {
          weight: 1.2,
          claims(lane, i) {
            const sl = lane[i];
            if (!['H', 'LJ', 'Ba', 'WR'].includes(sl.v) || sl.part.crux || sl.w < 4 || sl.len < 6 || sl.len > 10) return null;
            return { n: 1, size: sl.len / 4, build: (c) => {
              const o = K.build('lighter', c.seed, { L: sl.len, W: sl.w - 1, deck: 2 });
              return Object.assign(asCells(solids(o, frameOf(sl, sl.L.s0, sl.L.t || 0, sl.y - 2))), { paint: [{ box: sl.top, v: K.cellOf(c.seed & 1 ? 'black' : 'plate'), top: K.cellOf('deck') }] });
            } };
          },
        },
        containers: {
          weight: 1,
          claims(lane, i) {
            const sl = lane[i], h = sl.y - sl.y0;
            if (sl.v !== 'C' || sl.part.crux || Math.abs(h - 2.5) > 1e-6 && Math.abs(h - 2.75) > 1e-6 || sl.len < 6) return null;
            return { n: 1, size: 1.5, build: (c) => {
              const o = K.build('containers', c.seed, { bays: 1, rows: 1, len: 6, tiers: [[1]], hc: h > 2.6 });
              const bb = o.bbox;
              return Object.assign(asCells(solids(o, frameOf(sl, sl.L.s0 - bb.s0, (sl.L.t || 0) - (bb.t0 + bb.t1) / 2, sl.y0))), { paint: [{ box: sl.top, v: K.cellOf('box' + (1 + (c.seed % 4))) }] });
            } };
          },
        },
        bollard: {
          weight: 0.3,
          claims(lane, i) {
            const sl = lane[i];
            if (sl.part.kind !== 'pad' || !['rest', 'in', 'out', 'meet', 'part'].includes(sl.v) || sl.w < 4.5) return null;
            return { n: 1, size: 0, build: (c) => {
              const o = K.build('bollard', c.seed, { h: 0.5 });
              // (a metre and a half in from the pad's edges: no lip of it in line with the pad's)
              return asCells(solids(o, frameOf(sl, -Math.min(2, sl.len / 2), sl.w / 2 - 1.5, sl.y)));
            } };
          },
        },
      },
      // the dress layer: a lamp and a fender at every way out of the sea (W7), to be seen and not held
      dress(ctx) {
        for (const x of ctx.exits) {
          const cx = (x.a[0] + x.a[3]) / 2, cz = (x.a[2] + x.a[5]) / 2;
          ctx.prop({ type: 'lamp', x: cx, y: x.a[4] + 3, z: cz, chain: 0.1, s: 1.6, light: 'riding', decorHigh: true });
        }
      },
    };
  }

  PA.Claim = { Mask, Cells, slots, claim, build, iron, XZ, YL };
})(typeof globalThis !== 'undefined' ? globalThis : this);
