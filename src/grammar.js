// grammar.js — the move grammar (design v4 §7.3, M-A): a zone's way from its in-port to its out-port derived as a
// string of moves (verbs, bands, rests, branches that part and meet again, the crux and the move that teaches it),
// then embedded: a turtle on the 0.5 m grid builds each move from its template (prims.js) and keeps its volumes in the
// reservation grid; over the sea, ladders out in front of every miss and a pontoon under the crux. Pure.
(function (root) {
  'use strict';
  const PA = root.PA, P = PA.Prims, B = P.BANDS;
  const GAP = ['H', 'LJ', 'WR', 'Ba', 'WJ', 'Sw'], FACE = ['V', 'C', 'K', 'F', 'Sb', 'Dy'], SIGNATURE = ['WR', 'WJ', 'Dy', 'Lo', 'Ro', 'Sb', 'Sw'];
  const isGap = (v) => GAP.includes(v), isFace = (v) => FACE.includes(v);
  const q2 = (v) => Math.round(v * 2) / 2, q4 = (v) => Math.round(v * 4) / 4;
  const shuffle = (r, a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const COST = { H: 1, LJ: 1.5, V: 1.5, C: 2.5, K: 3, WR: 3, WJ: 3, Ba: 6, Dy: 3, Lo: 3, Ro: 2, Cr: 2, Sb: 1.5, F: 1.5, Sw: 6 };
  const RUN = (v) => (v === 'Ro' || v === 'Lo' ? 0 : (B[v] && B[v].run) || (isFace(v) ? 2 : 1.5));
  // what the derivation draws when a spec says nothing
  const DEFAULT = { weights: { H: 4, LJ: 3, C: 2, K: 1, F: 1, WR: 1, Ba: 1, V: 1 }, edges: [6, 11], split: 0.5, cruxSplit: 0.35, restAfter: 0.3, sep: 11, turn: 0.12 };

  // ------------------------------------------------------------------ derivation
  // Nonterminals rewritten leftmost first, so an edge is drawn knowing the move before it.
  const NT = (nt, o) => Object.assign({ nt }, o);
  const pickW = (r, W) => { let s = 0; for (const k in W) s += W[k]; let u = r.next() * s; for (const k in W) if ((u -= W[k]) < 0) return k; return Object.keys(W)[0]; };
  const RULES = {
    Zone: (c) => {
      if (c.spec.zone) return c.spec.zone(c, NT);
      // (over the sea: low over the water, a face up out of reach of it, and the crux high enough to kill)
      if (c.spec.catch === 'cutting') { const n = c.budget, a = Math.max(1, Math.round(n * c.r.range(0.3, 0.45))), b = Math.max(0, Math.round(n * c.r.range(0.15, 0.3))); c.low = true; return [NT('Seg', { n: a }), NT('Rest'), NT('Seg', { n: b }), NT('CruxSeg'), NT('Seg', { n: Math.max(1, n - a - b) })]; }
      if (c.spec.catch === 'water' || c.spec.climb) { const n = c.budget - 2, a = Math.max(1, Math.round(n * c.r.range(0.55, 0.8))); c.low = true; return [NT('Seg', { n: a }), NT('Rest'), NT('Seg', { n: Math.max(1, n - a) }), { k: 'climb' }, NT('CruxSeg')]; }
      const n = c.budget, a = Math.max(1, Math.round(n * c.r.range(0.25, 0.45))), b = Math.max(0, Math.round(n * c.r.range(0.15, 0.3)));
      return c.r.next() < c.g.restAfter ? [NT('Seg', { n: a }), NT('CruxSeg'), NT('Rest'), NT('Seg', { n: Math.max(1, n - a) })]
        : [NT('Seg', { n: a }), NT('Rest'), NT('Seg', { n: b }), NT('CruxSeg'), NT('Seg', { n: Math.max(1, n - a - b) })];
    },
    Seg: (c, s) => {
      if (s.n <= 0) return [];
      if (c.splits > 0 && s.n >= 2 && c.r.next() < c.g.split) { c.splits--; return [NT('Split'), NT('Seg', { n: s.n - 2 })]; }
      return [NT('Edge'), NT('Seg', { n: s.n - 1 })];
    },
    Rest: () => [{ k: 'rest' }],
    // two (or three) arms, each led by a verb of its own
    Split: (c) => {
      const n = c.spec.gen === 'yard' || c.spec.gen === 'town' ? c.r.pick([2, 2, 3]) : 2, doms = [];
      const pool = Object.keys(c.W).filter((v) => !c.no.includes(v));
      while (doms.length < n && doms.length < pool.length) { const v = pickW(c.r, Object.fromEntries(pool.filter((p) => !doms.includes(p)).map((p) => [p, c.W[p]]))); doms.push(v); }
      return [{ k: 'split', arms: doms.map((v) => Array.from({ length: c.r.int(2, 4) }, (_, i) => NT('Edge', { dom: v, first: i === 0 }))) }];
    },
    CruxSeg: (c) => {
      const high = c.low !== undefined;
      if (c.spec.catch !== 'cutting') c.low = false;
      const opts = c.spec.crux.options.filter((v) => c.W[v] !== undefined || isGap(v)), two = opts.length >= 2 && c.r.next() < c.g.cruxSplit;
      const vs = two ? shuffle(c.r, opts.slice()).slice(0, 2) : [c.r.pick(opts)];
      const out = [];
      for (const v of vs) if (SIGNATURE.includes(v) && !(c.spec.taught || []).includes(v)) out.push(NT('Edge', { v, band: 'easy', teach: true }));
      for (let k = high ? 0 : c.r.int(0, 1); k > 0; k--) out.push(NT('Edge', { gapOnly: true }));
      const arm = (v) => [{ k: 'commit' }, { k: 'crux', v, band: c.spec.difficulty <= 2 && c.r.next() < 0.5 ? 'mid' : 'hard' }, NT('Edge', { up: true, narrow: v === 'Ba' })];
      out.push(two ? { k: 'split', crux: true, arms: vs.map(arm) } : arm(vs[0]));
      return out.flat();
    },
    // a move: weighted by the spec, with the context rules (after V a hop; no wall-run straight after a wall-run;
    // at most one swim; after the crux, a move up the face its far side stands under)
    Edge: (c, s, prev) => {
      if (s.v) return [{ k: 'e', v: s.v, band: s.band, teach: !!s.teach }];
      let W = Object.assign({}, c.W);
      for (const v of c.no) delete W[v];
      if (c.low) for (const v of c.spec.lowNo || ['F', 'K', 'Sb', 'Dy', 'Ro', 'WJ']) delete W[v];
      if (s.up) { W = Object.fromEntries(Object.entries(W).filter(([v]) => isFace(v) && v !== 'V' && !(s.narrow && ['F', 'Sb', 'Dy'].includes(v)))); if (!Object.keys(W).length) W = { C: 1 }; }
      if (s.gapOnly) W = Object.fromEntries(Object.entries(W).filter(([v]) => isGap(v)));
      if (prev === 'V' && W.H) W = { H: 1 };
      if (prev === 'WR') delete W.WR;
      if (c.sw) delete W.Sw;
      if (s.dom && W[s.dom] !== undefined) W[s.dom] *= s.first ? 1e3 : 4;
      if (!Object.keys(W).length) W = { H: 1 };
      const v = pickW(c.r, W);
      if (v === 'Sw') c.sw = 1;
      const d = c.spec.difficulty || 2, band = c.r.next() < (d <= 2 ? 0.7 : 0.35) ? 'easy' : 'mid';
      return [{ k: 'e', v, band }];
    },
  };
  function derive(spec, r) {
    if (spec.nodes) { const nodes = spec.nodes(r, spec); return { nodes, sig: sig(nodes), tokens: tokens(nodes), crux: cruxOf(nodes) }; }
    const g = Object.assign({}, DEFAULT, spec.grammar || {}), W = {};
    for (const [v, w] of Object.entries(g.weights)) if (!(spec.forbidden || []).includes(v) && (!spec.verbs || spec.verbs.includes(v))) W[v] = w;
    const c = { r, g, W, spec, budget: r.int(g.edges[0], g.edges[1]), splits: r.int((spec.branches || {}).min || 0, (spec.branches || {}).max || 1), sw: 0, no: (spec.crux.options || []).filter((v) => SIGNATURE.includes(v)) };
    // (leftmost first, through split arms too)
    const expand = (list, prev) => {
      const out = [];
      for (let k = 0; k < list.length; k++) {
        const s = list[k];
        if (s.nt) { list.splice(k + 1, 0, ...RULES[s.nt](c, s, prev)); continue; }
        if (s.k === 'split') { s.arms = s.arms.map((a) => expand(a.slice(), prev)); prev = null; }
        if (s.k === 'e' || s.k === 'crux') prev = s.v;
        out.push(s);
      }
      return out;
    };
    const nodes = expand([NT('Zone')], null);
    // (the arms of a split can climb as much as each other: a catch up added to the one that would not)
    for (const s of nodes.filter((n) => n.k === 'split')) for (let k = 0; k < 4; k++) {
      const sp = s.arms.map((a) => span(a.filter((n) => n.k === 'e' || n.k === 'crux'))), lo = Math.max(...sp.map((x) => x[0])), i = sp.findIndex((x) => x[1] < lo);
      if (i < 0) break;
      s.arms[i].splice(s.arms[i].length - (s.crux ? 1 : 0), 0, { k: 'e', v: 'C', band: 'easy' });
    }
    // (over the sea the low tops climb a metre and a half at least before the face up: a catch where they would not)
    const ci = nodes.findIndex((n) => n.k === 'climb');
    if (ci >= 0 && span(nodes.slice(0, ci).filter((n) => n.k === 'e'))[1] < 1.5) nodes.splice(r.int(0, ci - 1), 0, { k: 'e', v: 'C', band: 'easy' });
    return { nodes, sig: sig(nodes), tokens: tokens(nodes), crux: cruxOf(nodes) };
  }
  const cruxOf = (nodes) => nodes.flatMap((n) => (n.k === 'crux' ? [n.v] : n.k === 'split' ? n.arms.flat().filter((m) => m.k === 'crux').map((m) => m.v) : []));
  // the derivation as a string and as tokens (for variety: distinct strings and edit distance)
  const tokens = (nodes) => nodes.flatMap((n) => (n.k === 'split' ? ['<', ...n.arms.flatMap((a, i) => (i ? ['|', ...tokens(a)] : tokens(a))), '>'] : n.k === 'e' ? [n.v + (n.teach ? '!' : '')] : n.k === 'crux' ? ['X' + n.v] : [{ rest: 'R', commit: '=', climb: '^', turn: n.side > 0 ? 'r' : 'l' }[n.k] || n.k]));
  const sig = (nodes) => tokens(nodes).join(' ');
  function dist(a, b) {
    const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n] / Math.max(1, m, n);
  }

  // ------------------------------------------------------------------ parameters and heights
  // every draw of a move's parameters on the grid (gaps and lengths on 0.5, heights on 0.25) in its band, with the
  // height it climbs
  function domain(v, band) {
    const out = [], Bv = B[v], steps = (a, q) => { const o = []; for (let x = Math.ceil(a[0] / q - 1e-6) * q; x <= a[1] + 1e-6; x += q) o.push(+x.toFixed(2)); return o; };
    if (v === 'H' || v === 'LJ') {
      // (and taken back the other way it is a jump too, or plainly none: not a gap that reads as one)
      const back = (gap, rise) => { const o = Math.max(...['S', 'H', 'LJ'].map((w) => P.reach(w, -rise, true) * P.OUT)); return gap <= o - 0.05 || gap > o + 0.85; };
      for (let rise = -1; rise <= 0.5; rise += 0.25) { const g = P.range(v, band, rise); if (g) for (const gap of steps(g, 0.5)) if (back(gap, rise)) out.push({ p: { band, rise, gap }, dy: rise }); }
    } else if (v === 'WR') {
      for (const rise of [-0.25, 0, 0.25]) for (const gap of steps(Bv[band], 0.5)) out.push({ p: { band, rise, gap, wall: 5.75, off: 1, side: 1 }, dy: rise });
    // (a bar shorter than 5 m is a gap that reads as a long jump that is not there)
    } else if (v === 'Ba') { for (const len of steps(Bv[band], 0.5)) if (len >= 5) out.push({ p: { band, len }, dy: 0 }); }
    else if (v === 'Ro') for (const h of steps(Bv[band], 0.25)) out.push({ p: { band, h }, dy: -h });
    else if (v === 'Lo') for (const below of [0.5, 0.75, 1.0]) out.push({ p: { band, deep: Bv[band][0], below }, dy: -(P.HANG + below) });
    // (a face of holds from 4.2 to 5 m reads as a kick that is not there: F and Sb start over it)
    // (a band the verb has no range in draws nothing: see 'high' below)
    else if (Bv && Bv.p === 'h' && Bv[band]) { for (const h of steps(Bv[band], 0.25)) if (!((v === 'F' || v === 'Sb') && h < 5.25)) out.push({ p: Object.assign({ band, h }, v === 'F' ? { cls: Bv.cls[band] } : {}), dy: h }); }
    // (Dy: the throw from the hold PITCHes over the take-off to a top on the 0.25 grid; and on land, where a crux must
    // kill: 'high', a throw from eleven metres over the take-off, and for F a face of tips holds whose last hold alone
    // is that high)
    else if (v === 'Dy') { const hb = band === 'high', a = 2.0 + P.PITCH * (hb ? 13 : 2), B2 = Bv[hb ? 'hard' : band]; for (let dy = a + 1; dy <= a + 2.25; dy += 0.25) { const q = Math.round(dy * 4) / 4, dv = +(q - a).toFixed(2); if (dv >= B2[0] - 1e-6 && dv <= B2[1] + 1e-6) out.push({ p: Object.assign({ band: hb ? 'hard' : band, dv }, hb ? { at: a } : {}), dy: q }); } }
    else if (v === 'F' && band === 'high') { for (const h of [11.25, 11.5, 11.75]) out.push({ p: { band: 'hard', h, cls: Bv.cls.hard }, dy: h }); }
    // (a wall-jump's rise on the 0.25 grid, as every other height is)
    else if (v === 'WJ') { for (const rise of [1.5, 1.75]) out.push({ p: Object.assign(P.sample(v, band, { next: () => 0.5 }), { rise }), dy: rise }); }
    else { const p = P.sample(v, band, { next: () => 0.5 }); out.push({ p, dy: P.T[v] ? q4(P.T[v](p, P.frame([0, 0], [1, 0]), { y: 0 }).landing.y) : 0 }); }
    return out;
  }
  const DOM = new Map();
  const dom = (v, band) => { const k = v + band; if (!DOM.has(k)) DOM.set(k, domain(v, band)); return DOM.get(k); };
  // draw each edge's parameters, then move them about within their bands until the edges climb target in all (null
  // where they cannot)
  function heights(edges, target, r) {
    for (const e of edges) { const D = dom(e.v, e.band); if (!D.length) return null; e.d = r.pick(D); }
    if (target === undefined) return edges;
    for (let pass = 0; pass < 6; pass++) {
      let res = target - edges.reduce((a, e) => a + e.d.dy, 0);
      if (Math.abs(res) < 1e-6) return edges;
      for (const e of shuffle(r, edges.slice())) {
        const D = dom(e.v, e.band), want = e.d.dy + res;
        let best = e.d;
        for (const d of D) if (Math.abs(d.dy - want) < Math.abs(best.dy - want) - 1e-6 || (Math.abs(Math.abs(d.dy - want) - Math.abs(best.dy - want)) < 1e-6 && r.next() < 0.3)) best = d;
        res -= best.dy - e.d.dy; e.d = best;
        if (Math.abs(res) < 1e-6) return edges;
      }
    }
    return null;
  }

  // a draw from each of a string of domains that climbs target in all, staying between lo and hi on the way from y0
  // (a search in a random order, a few hundred steps at most): null where there is none
  function fit(Ds, target, r, y0, lo, hi, avoid) {
    y0 = y0 || 0; lo = lo === undefined ? -1e9 : lo; hi = hi === undefined ? 1e9 : hi;
    const n = Ds.length, mn = new Array(n + 1).fill(0), mx = new Array(n + 1).fill(0), out = [];
    for (let k = n - 1; k >= 0; k--) { mn[k] = mn[k + 1] + Math.min(...Ds[k].map((d) => d.dy)); mx[k] = mx[k + 1] + Math.max(...Ds[k].map((d) => d.dy)); }
    let steps = 0;
    const go = (k, y) => {
      if (++steps > 400) return false;
      if (k === n) return Math.abs(y - y0 - target) < 1e-6;
      for (const d of shuffle(r, Ds[k].slice())) {
        const z = y + d.dy, left = y0 + target - z;
        if (z < lo - 1e-6 || z > hi + 1e-6 || left < mn[k + 1] - 1e-6 || left > mx[k + 1] + 1e-6 || (avoid && z > avoid[0] + 1e-6 && z < avoid[1] - 1e-6)) continue;
        out[k] = d;
        if (go(k + 1, z)) return true;
      }
      return false;
    };
    return n && Ds.every((D) => D.length) && go(0, y0) ? out : n ? null : Math.abs(target) < 1e-6 ? [] : null;
  }
  // the same, exactly (every reachable height, a step at a time, then back from the end): for long strings
  function fitAll(Ds, target, r, y0, lo, hi, avoid) {
    y0 = y0 || 0; lo = lo === undefined ? -1e9 : lo; hi = hi === undefined ? 1e9 : hi;
    y0 = y0 || 0; lo = lo === undefined ? -1e9 : lo; hi = hi === undefined ? 1e9 : hi;
    const n = Ds.length, K = (v) => Math.round(v * 4), reach = [new Set([K(y0)])], ok = (z) => z >= K(lo) - 1e-9 && z <= K(hi) + 1e-9 && !(avoid && z > K(avoid[0]) + 1e-9 && z < K(avoid[1]) - 1e-9);
    if (!n) return Math.abs(target) < 1e-6 ? [] : null;
    if (!Ds.every((D) => D.length)) return null;
    for (let k = 0; k < n; k++) {
      const nx = new Set(), dys = [...new Set(Ds[k].map((d) => K(d.dy)))];
      for (const y of reach[k]) for (const d of dys) { const z = y + d; if (ok(z)) nx.add(z); }
      reach.push(nx);
    }
    let e = K(y0 + target);
    if (!reach[n].has(e)) return null;
    const out = [];
    for (let k = n - 1; k >= 0; k--) {
      const d = shuffle(r, Ds[k].slice()).find((q) => reach[k].has(e - K(q.dy)));
      if (!d) return null;
      out[k] = d; e -= K(d.dy);
    }
    return out;
  }
  // every height a string of domains can climb in all (on the 0.25 grid)
  const sums = (Ds) => Ds.reduce((S, D) => { const o = new Set(); for (const a of S) for (const d of D) o.add(q4(a + d.dy)); return o; }, new Set([0]));
  // the least and the most a string of edges climbs
  const span = (edges) => edges.reduce((a, e) => { const D = dom(e.v, e.band); return D.length ? [a[0] + Math.min(...D.map((d) => d.dy)), a[1] + Math.max(...D.map((d) => d.dy))] : [Infinity, -Infinity]; }, [0, 0]);

  // ------------------------------------------------------------------ embedding
  // A turtle on the 0.5 grid: at the take-off edge of the top it stands on (o, heading d, height y), with run metres of
  // that top behind it and w of its width. Pads (rests, the commit patch, turns, where arms part and meet) are tops
  // laid on ahead. opts: { o: [x, z], d: [dx, dz], y, base, sep, water }
  class Turtle {
    constructor(grid, r, opts) {
      Object.assign(this, { grid, r, o: opts.o, d: opts.d, y: opts.y, base: opts.base === undefined ? opts.y - 20 : opts.base, run: 0, w: 4, lane: 0, parts: [], n: 0 });
    }
    clone() { const t = Object.create(Turtle.prototype); return Object.assign(t, this, { parts: [] }); }
    F() { return P.frame(this.o, this.d); }
    at(s, t) { return this.F().at(s, t || 0); }
    put(part) { part.id = this.prefix + ':' + this.n++; part.lane = this.lane; this.parts.push(part); return part; }
    // a top len ahead, w wide (centred on t), the way on from its far end
    pad(len, w, role, t) {
      // (widths whole metres, so a top centred on the way has its sides on the grid)
      len = q2(len); w = Math.round(w);
      const F = P.frame(this.at(len, t || 0), this.d), m = P.T.rest({ len, w, role: role || 'pad' }, F, { y: this.y, base: this.base });
      const id = this.prefix + ':' + this.n;
      if (!this.grid.take(m, id)) return null;
      const part = this.put({ kind: 'pad', role: role || 'pad', m, len, w });
      this.o = this.at(len); this.run += len; this.w = Math.max(this.w, w);
      return part;
    }
    // a flight of steps a quarter up every half metre, laid on ahead while the way lies more than 2 m under the ground
    // there, to top at most: an incline's bed up the slope
    flight(ground, top) {
      const F0 = this.F(), y0 = this.y, w = Math.max(2, Math.min(4, Math.round(this.w)));
      let n = 0;
      while (n < 80 && y0 + n * 0.25 < top && ground(...F0.at(n * 0.5 + 0.25, 0)) - (y0 + n * 0.25) > 2) n++;
      if (n < 8) return true;
      const L = n * 0.5, F = P.frame(this.at(L), this.d), m = new P.Move('rest', 'easy', {}, F, { y: y0, base: this.base }), y1 = y0 + n * 0.25;
      for (let i = 0; i < n; i++) m.top(-L + i * 0.5, -L + (i + 1) * 0.5, -w / 2, w / 2, y0 + (i + 1) * 0.25, 'flight');
      m.done({ y1, s1: -L, s2: 0 }, { s0: -L, s1: 0, y: y1, w }, { s: 0, y: y1 });
      if (!this.grid.take(m, this.prefix + ':' + this.n)) return false;
      this.put({ kind: 'pad', role: 'flight', m, len: L, w });
      this.o = this.at(L); this.y = y1; this.run = 0; this.w = w;
      return true;
    }
    // a move from its template: the drawn parameters, a landing len long and w wide
    move(v, d, len, w, info) {
      if (this.run < RUN(v) - 1e-6 && !this.pad(RUN(v) - this.run + 0.5, Math.max(2, Math.min(this.w, 4)), 'run')) return null;
      const p = Object.assign({}, d.p, v === 'Ba' ? { landLen: len } : v === 'Cr' ? {} : { len }, { w });
      if (v === 'WR') p.side = this.r.next() < 0.5 ? 1 : -1;
      const F = this.F(), m = P.T[v](p, F, { y: this.y, base: this.base }), id = this.prefix + ':' + this.n;
      if (!this.grid.take(m, id)) return null;
      // (a wall-run's wall half a metre thick: a miss beside the way falls past it, not into it)
      for (const b of m.boxes) if (b.role === 'wall' && v === 'WR') { const t0 = F.t(b.a[0], b.a[2]), t1 = F.t(b.a[3], b.a[5]), near = Math.abs(t0) < Math.abs(t1) ? t0 : t1, far = near + Math.sign(near) * 0.5; b.a = F.box(-4, p.gap + 3, Math.min(near, far), Math.max(near, far), b.a[1], b.a[4]); }
      const part = this.put(Object.assign({ kind: 'move', v, m, F, y0: this.y, w0: this.w }, info));
      const L = m.landing;
      // (the way on from a landing off to one side, on the half-metre grid: what follows is built square on it)
      this.o = F.at(m.cur.s, q2(m.cur.t || 0)); this.y = m.cur.y; this.run = L.s1 - L.s0; this.w = L.w || 2;
      return part;
    }
    // turn a quarter on a square pad
    turn(side) {
      const S = Math.max(4, Math.ceil(this.w));
      if (!this.pad(S, S, 'turn')) return false;
      const c = this.at(-S / 2), n = P.frame(this.o, this.d).n, nd = [side * n[0], side * n[1]];
      this.o = [c[0] + nd[0] * S / 2, c[1] + nd[1] * S / 2]; this.d = nd; this.run = S; this.w = S;
      return true;
    }
  }

  // the way on to a target [x, z] from where a turtle stands: straight on where the target is within 2.5 m of its line,
  // else a deck to abreast of it, a quarter turn and the out pad on to it (behind or beside: a quarter turn first)
  function plan(o, d, w, to, depth) {
    const F = P.frame(o, d), s = F.s(to[0], to[1]), t = F.t(to[0], to[1]), S = Math.max(4, Math.ceil(w));
    if (Math.abs(t) <= 2.5) { const L = q2(2 * s); if (L >= 4.5 && L <= 90) return { steps: [], L, err: Math.abs(t), pts: [o, F.at(L, 0)] }; }
    const p = q2(s - S / 2), deck = p >= 1 ? p : 0, L = q2(Math.max(4.5, 2 * (Math.abs(t) - S / 2)));
    if (p >= -1 && L <= 90 && Math.abs(t) > 2.5) {
      const c = F.at(deck + S / 2, 0), sg = t > 0 ? 1 : -1, end = [c[0] + F.n[0] * sg * (S / 2 + L / 2), c[1] + F.n[1] * sg * (S / 2 + L / 2)];
      return { steps: [...(deck ? [{ pad: deck }] : []), { turn: sg }], L, err: Math.hypot(end[0] - to[0], end[1] - to[1]), pts: [o, c, [c[0] + F.n[0] * sg * (S / 2 + L), c[1] + F.n[1] * sg * (S / 2 + L)]] };
    }
    if (depth) return null;
    let best = null;
    for (const sg of [1, -1]) {
      const c = F.at(S / 2, 0), nd = [F.n[0] * sg, F.n[1] * sg], o2 = [c[0] + nd[0] * S / 2, c[1] + nd[1] * S / 2], q = plan(o2, nd, 4, to, 1);
      if (q && (!best || q.err < best.err)) best = Object.assign(q, { steps: [{ turn: sg }, ...q.steps], pts: [o, c, ...q.pts] });
    }
    return best;
  }
  function walk(tu, to) {
    const pl = plan(tu.o, tu.d, tu.w, to);
    if (!pl) return null;
    for (const st of pl.steps) if (st.pad ? !tu.pad(st.pad, 3, 'deck') : !tu.turn(st.turn)) return null;
    return [pl.L, 4];
  }

  // the point of a path 20 m on from the one nearest o, as [ahead, aside] of frame F
  const ahead = (path, o, F, k) => { let i = 0, d = Infinity; path.forEach((p, k) => { const e = Math.hypot(p[0] - o[0], p[1] - o[1]); if (e < d) { d = e; i = k; } }); const p = path[Math.min(path.length - 1, i + (k || 5))]; return [F.s(p[0], p[1]), F.t(p[0], p[1])]; };
  // the derivation built: { parts, crux, ports, lanes } or null where it will not go (the caller rolls again)
  function embed(der, spec, r, grid, opts) {
    opts = opts || {};
    const g = Object.assign({}, DEFAULT, spec.grammar || {}), tu = new Turtle(grid, r, { o: opts.o || [0, 0], d: opts.d || [1, 0], y: opts.y === undefined ? 3 : opts.y, base: opts.base });
    tu.prefix = 'r';
    const all = [], crux = [], landLen = () => q2(r.range(4, 7)), landW = () => r.pick([2, 3, 3, 4, 5]);
    // heights: the main line climbs spec.rise in all, each arm of a split the same as the others
    const moves = (a) => a.filter((n) => n.k === 'e' || n.k === 'crux'), ci = der.nodes.findIndex((n) => n.k === 'climb'), y0 = opts.y === undefined ? 3 : opts.y;
    const fl = spec.catch === 'cutting';
    if (ci < 0 && !opts.yRange && !(fl && spec.hi !== undefined) && spec.rise === undefined && !heights(moves(der.nodes), undefined, r)) return null;
    // (the arms of a split climb the same: a height all of them can climb; over the sea, a low split within a metre
    // of level)
    for (const s of der.nodes.filter((n) => n.k === 'split')) {
      const sp = s.arms.map((a) => span(moves(a))), low = (fl && spec.hi !== undefined) || (ci >= 0 && der.nodes.indexOf(s) < ci);
      let lo = Math.max(...sp.map((x) => x[0])), hi = Math.min(...sp.map((x) => x[1]));
      if (low) { lo = Math.max(lo, -1.5); hi = Math.min(hi, 3); }
      const both = [...sums(moves(s.arms[0]).map((n) => dom(n.v, n.band)))].filter((v) => v >= lo - 1e-6 && v <= hi + 1e-6 && s.arms.every((a) => sums(moves(a).map((n) => dom(n.v, n.band))).has(v)));
      // (on land, a height that leaves the rest of the way able to climb what is left of the rise)
      let ok = both;
      if (ci < 0 && spec.rise !== undefined) {
        const rest = [span(moves(der.nodes)), ...der.nodes.filter((n) => n.k === 'split' && n !== s).map((n) => (n.dy !== undefined ? [n.dy, n.dy] : n.arms.map((a) => span(moves(a))).reduce((a, b) => [Math.max(a[0], b[0]), Math.min(a[1], b[1])])))].reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]);
        const f = both.filter((v) => spec.rise - v >= rest[0] - 1e-6 && spec.rise - v <= rest[1] + 1e-6);
        if (f.length) ok = f;
      }
      if (!ok.length) return null;
      s.dy = r.pick(ok);
      for (const a of s.arms) { const ms = moves(a), got = fit(ms.map((n) => dom(n.v, n.band)), s.dy, r); if (!got) return null; ms.forEach((n, k) => (n.d = got[k])); }
    }
    // (and the main line what is left of the rise once the splits have climbed theirs)
    if (ci < 0 && spec.rise !== undefined && !heights(moves(der.nodes), spec.rise - der.nodes.reduce((a, n) => a + (n.k === 'split' ? n.dy : 0), 0), r)) return null;
    // (between lo and hi all the way, ending within the range yEnd: the drawn edges and the splits' climbs)
    const D = (n) => (n.k === 'split' ? [{ dy: n.dy }] : dom(n.v, n.band));
    const ranged = (ns, from, lo, hi, end) => {
      const top = ns.filter((n) => n.k === 'e' || n.k === 'crux' || n.k === 'split'), Ds = top.map(D), want = r.range(end[0], end[1]);
      const ends = [...sums(Ds)].map((v) => from + v).filter((v) => v >= end[0] - 1e-6 && v <= end[1] + 1e-6).sort((a, b) => Math.abs(a - want) - Math.abs(b - want));
      for (const e of ends) { const got = fitAll(Ds, e - from, r, from, lo, hi); if (got) { top.forEach((n, k) => { if (n.k !== 'split') n.d = got[k]; }); return true; } }
      return false;
    };
    if (ci < 0 && opts.yRange && !ranged(der.nodes, y0, opts.yRange[0], opts.yRange[1], opts.yEnd || opts.yRange)) return null;
    if (ci >= 0) {
      // (low over the sea, from 2 m to 9 m (or spec.low), ending a face's height under where the crux is high enough to kill: each
      // edge drawn from what keeps it so and leaves the rest able to end where it must)
      const low = der.nodes.slice(0, ci).filter((n) => n.k === 'e' || n.k === 'split'), D = (n) => (n.k === 'split' ? [{ dy: n.dy }] : dom(n.v, n.band));
      const LR = spec.low || [2, 9], LE = spec.lowEnd || [LR[0] + 2.5, LR[1]], ends = [...sums(low.map(D))].map((v) => y0 + v).filter((v) => v >= LE[0] - 1e-6 && v <= LE[1] + 1e-6), want = spec.lowEnd ? r.range(LE[0] - 0.25, Math.min(LE[1], LE[0] + 1.75)) : r.range(4.25, 6.25);
      ends.sort((a, b) => Math.abs(a - want) - Math.abs(b - want));
      let got = null;
      for (const end of spec.lowEnd ? ends : ends.slice(0, 3)) if ((got = (spec.lowEnd ? fitAll : fit)(low.map(D), end - y0, r, y0, LR[0], LR[1]))) break;
      if (!got) return null;
      low.forEach((n, k) => { if (n.k === 'e') n.d = got[k]; });
      if (opts.yEnd) {
        if (!ranged(der.nodes.slice(ci + 1), (spec.high === undefined ? 14.5 : spec.high) + (opts.water || 0), opts.yLow === undefined ? -1e9 : opts.yLow, 1e9, opts.yEnd)) return null;
      } else {
      // (and from the top of the climb the rest of the rise, where the spec gives one)
      if (!heights(moves(der.nodes.slice(ci)), spec.rise === undefined ? undefined : y0 + spec.rise - ((spec.high === undefined ? 14.5 : spec.high) + (opts.water || 0)) - der.nodes.slice(ci).reduce((a, n) => a + (n.k === 'split' ? n.dy : 0), 0), r)) return null;
      }
    }
    // (over a floor, every top from lo to hi over it, on the main line as in each arm)
    if (fl && spec.hi !== undefined) {
      const all = der.nodes.filter((n) => n.k === 'e' || n.k === 'crux' || n.k === 'split'), D = (n) => (n.k === 'split' ? [{ dy: n.dy }] : dom(n.v, n.band)), lo = spec.lo === undefined ? 2 : spec.lo, hi = spec.hi === undefined ? 6.5 : spec.hi;
      const ends = [...sums(all.map(D))].map((v) => y0 + v).filter((v) => v >= lo - 1e-6 && v <= hi + 1e-6);
      let got = null;
      for (const end of shuffle(r, ends.filter((v) => !(spec.avoid && v > spec.avoid[0] && v < spec.avoid[1]))).slice(0, 4)) if ((got = fit(all.map(D), end - y0, r, y0, lo, hi, spec.avoid))) break;
      if (!got) return null;
      all.forEach((n, k) => { if (n.k !== 'split') n.d = got[k]; });
    }
    // (the rest where about half the zone's time is behind it: an estimate of each node's seconds, as zcheck counts them)
    const ri = der.nodes.findIndex((n) => n.k === 'rest');
    if (ri >= 0 && !spec.keepRest) {
      const est = (n) => (n.k === 'split' ? Math.max(...n.arms.map((a) => a.reduce((t, m) => t + est(m), 0))) : n.d ? (COST[n.v] || 1) + (5.5 + (n.d.p.gap || n.d.p.len || 0)) / 2.8 + (n.v === 'F' ? 1.5 * n.d.p.h : 0) : n.k === 'climb' ? 20 : 2);
      const rest = der.nodes.splice(ri, 1)[0], all = der.nodes.reduce((t, n) => t + est(n), 0);
      let k = 0, t = 0;
      while (k < der.nodes.length && t + est(der.nodes[k]) / 2 < all / 2 && der.nodes[k].k !== 'commit' && !(der.nodes[k].k === 'split' && der.nodes[k].crux)) t += est(der.nodes[k++]);
      der.nodes.splice(k, 0, rest);
    }
    const start = opts.inPad ? tu.pad(opts.inPad[0], opts.inPad[1], 'in') : tu.pad(q2(r.range(5, 7)), 5, 'in');
    if (!start) return null;
    const inPort = [...tu.at(-start.len / 2), tu.y];
    // one node from where the turtle stands
    const step = (t, n, next) => {
      if (n.k === 'climb') {
        const cv = spec.climb && spec.climb !== true ? spec.climb : 'F', h = q4((spec.high === undefined ? 14.5 : spec.high) + (opts.water || 0) - t.y), d = ['easy', 'mid', 'hard'].map((b) => dom(cv, b).find((x) => Math.abs(x.p.h - h) < 1e-6)).find(Boolean);
        // (long enough, with the commit patch, that the pontoon under the crux is more than a swim from the low tops)
        // (a zone may ask for its climb's holds at one size, whatever its height: spec.climbCls)
        const dc = d && cv === 'F' && spec.climbCls !== undefined ? Object.assign({}, d, { p: Object.assign({}, d.p, { cls: spec.climbCls }) }) : d;
        return dc && t.move(cv, dc, Math.max(6, RUN(next.v) + 0.5), 4, { band: d.p.band, climb: true });
      }
      if (n.k === 'rest') return t.pad(q2(r.range(4.5, 6)), r.int(5, 6), 'rest');
      // (wider or narrower than the top before by a metre a side, so the two tops' sides are not one ledge to hang along)
      if (n.k === 'commit') return t.pad(Math.max(5, RUN(next.v) + 0.5), spec.commitSame ? t.w : t.w <= 3 ? 5 : t.w + 2, 'commit');
      if (n.k === 'e' || n.k === 'crux') {
        const after = next && (next.k === 'e' || next.k === 'crux') ? next.v : null, need = after ? RUN(after) : 0;
        // (the crux lands short of a face, so its long miss falls past the landing into the face: nothing under it)
        // (a face of holds is no narrower than 3 m: the sides of its holds are not in line with its top's sides)
        // (and a face's top no wider than what it rises from: no part of its lip hangs over nothing)
        let w = n.k === 'crux' || after === 'WR' || n.v === 'F' || n.v === 'Sb' || n.v === 'Dy' ? Math.max(3, landW()) : landW();
        if (isFace(n.v)) w = Math.min(w, Math.max(n.v === 'F' || n.v === 'Sb' || n.v === 'Dy' ? 3 : 2, q2(t.w)));
        // (a face's top 6 m long at least: over it, from the face above to a top below, is no gap that reads as a jump)
        const len = n.len || Math.max(landLen(), need + 0.5, isFace(n.v) ? 6 : 0);
        const part = t.move(n.v, n.d, len, w, { crux: n.k === 'crux', teach: !!n.teach, band: n.band });
        if (part && n.k === 'crux') crux.push(part);
        return part;
      }
      return null;
    };
    const line = (t, nodes) => {
      for (let k = 0; k < nodes.length; k++) {
        const n = nodes[k];
        if (n.k === 'split') { if (!split(t, n)) return false; continue; }
        if (n.k === 'turn') { if (!t.turn(n.side)) return false; continue; }
        // (level hops until what is left to go is short: the way on to a fixed out-port)
        if (n.k === 'fill') {
          const D = dom(n.v || 'H', n.band || 'easy').filter((d) => Math.abs(d.dy) < 1e-6);
          for (let g = 0; g < 12 && opts.fillTo && opts.fillTo(t) > (n.min || 12); g++) if (!t.move(n.v || 'H', r.pick(D), q2(r.range(4, 6)), 4, { band: n.band || 'easy', fill: true })) return false;
          continue;
        }
        // (a quarter turn now and then, on a pad, between moves that are not about the crux)
        const free = n.k === 'e' && !n.teach && t.lane === 0 && !(nodes[k + 1] && nodes[k + 1].k === 'commit') && !(nodes[k - 1] && nodes[k - 1].k === 'crux');
        // (toward opts.to where given: a quarter turn its way when the way out lies more than 6 m to a side, and back
        // when it lies ahead)
        const to = opts.to && !t.back && t.lane === 0 ? P.frame(t.o, t.d).t(opts.to[0], opts.to[1]) : 0;
        // (along a planned path: a quarter turn toward it where the point 20 m on along it (40 m before a crux, where the
        // line cannot turn) lies 6 m or more to a side, or behind)
        const ph = opts.path && t.lane === 0 ? ahead(opts.path, t.o, P.frame(t.o, t.d), nodes.slice(k + 1, k + 4).some((q) => q.k === 'commit' || q.k === 'crux') ? 10 : 5) : null;
        if (opts.ground) {
          if (ph && (free || n.k === 'rest') && (Math.abs(ph[1]) >= 6 || ph[0] < 2) && (!t.flight(opts.ground, opts.top) || !t.turn(ph[1] > 0 ? 1 : -1))) return false;
        } else if (free && (Math.abs(to) > 6 ? r.next() < 0.6 : !opts.to && r.next() < g.turn)) {
          const side = opts.to ? (to > 0 ? 1 : -1) : r.next() < 0.5 ? 1 : -1, back = t.d;
          if (!t.turn(side)) return false;
          t.back = t.back || back;
        } else if (t.back && free && (opts.to ? Math.abs(P.frame(t.o, t.back).t(opts.to[0], opts.to[1])) < 2 : r.next() < 0.6)) {
          // (and back to the way out)
          const n0 = P.frame(t.o, t.d).n, side = n0[0] * t.back[0] + n0[1] * t.back[1] > 0 ? 1 : -1;
          if (!t.turn(side)) return false;
          t.back = null;
        }
        if (opts.ground && ((n.k === 'e' && !n.teach) || n.k === 'rest' || n.k === 'commit') && t.lane === 0 && !(nodes[k - 1] && ['commit', 'crux'].includes(nodes[k - 1].k)) && !t.flight(opts.ground, opts.top)) return false;
        if (!step(t, n, nodes[k + 1])) return false;
      }
      return true;
    };
    // arms side by side, sep apart, from a pad as wide as all of them to another
    const split = (t, s) => {
      const k = s.arms.length, sep = g.sep, W = sep * (k - 1) + 5;
      if (!t.pad(4, W, 'part')) return false;
      const base = t.clone(), ends = [];
      s.arms.forEach((arm, i) => {
        const a = base.clone(), off = (i - (k - 1) / 2) * sep;
        a.o = base.at(0, off); a.lane = (t.lane || 0) * 10 + i + 1; a.run = 4; a.w = 4; a.prefix = t.prefix + 'a' + i; a.n = 0; a.back = null;
        ends.push(line(a, arm) ? a : null);
      });
      if (ends.some((a) => !a) || ends.some((a) => Math.abs(a.y - ends[0].y) > 1e-6)) return false;
      // (the arms in step, then the pad where they meet)
      const F = base.F(), far = Math.max(...ends.map((a) => F.s(...a.o)));
      for (const a of ends) { const gap = far - F.s(...a.o); if (gap > 1e-6 && !a.pad(gap, Math.max(2, a.w), 'even')) return false; all.push(...a.parts.splice(0)); }
      t.o = base.at(far); t.y = ends[0].y; t.run = 0; t.n = base.n;
      if (!t.pad(4, W, 'meet')) return false;
      s.lanes = ends.map((a) => a.lane);
      return true;
    };
    if (!line(tu, der.nodes)) return null;
    if (tu.back && !tu.turn(P.frame(tu.o, tu.d).n[0] * tu.back[0] + P.frame(tu.o, tu.d).n[1] * tu.back[1] > 0 ? 1 : -1)) return null;
    if (opts.ground && !tu.flight(opts.ground, opts.top)) return null;
    const ol = opts.outPad ? opts.outPad(tu, r) : [q2(r.range(4.5, 6)), 4.5];
    if (!ol) return null;
    const out = tu.pad(ol[0], ol[1], 'out');
    if (!out) return null;
    all.push(...tu.parts);
    const outPort = [...tu.at(-out.len / 2), tu.y];
    return { parts: all, crux, ports: { in: inPort, outs: [outPort] }, der };
  }

  // ------------------------------------------------------------------ catches
  // where the catch is the sea: ladders of rungs up the face of each landing, from the water to its top, in front of
  // every miss (as W6 asks): one on the middle of the way and, on a broad top, one near each side. Under the crux, a
  // pontoon: what a miss falls fourteen metres onto, and the way out of the sea that leads nowhere.
  function exits(route, r, water, spec) {
    const out = [], cx = route.parts.findIndex((p) => p.crux), last = cx < 0 || route.parts[cx].m.y0 - water < 9 ? route.parts.length : cx;
    // (spec.hull: a top with ladders up its sides has none on its ends, which are a hull's bow and stern)
    const lim = spec && spec.hull ? 10 : 6, sided = (p, i) => spec && spec.sides && i < last && (p.kind === 'pad' || (p.kind === 'move' && isGap(p.v))) && p.m.landing.y - water <= lim && p.m.landing.s1 - p.m.landing.s0 >= 3.5;
    const hulled = (x, z, y) => spec && spec.hull && route.parts.some((q, i) => sided(q, i) && Math.abs(q.m.landing.y - y) < 1e-6 && q.m.boxes.some((b) => b.kind !== 'thin' && x > b.a[0] - 0.05 && x < b.a[3] + 0.05 && z > b.a[2] - 0.05 && z < b.a[5] + 0.05 && Math.abs(b.a[4] - y) < 1e-6));
    for (const p of route.parts) {
      if (p.kind !== 'move' || !isGap(p.v) || (p.crux && p.m.y0 - water >= 14)) continue;
      const L = p.m.landing, m = new P.Move('exit', 'easy', {}, p.F, { y: L.y, base: p.m.base });
      if (p.crux && p.m.y0 - water >= 9 && p.m.y0 - water < 14) {
        const s0 = 0.5, s1 = Math.max(1, q2(L.s0 - 0.5));
        m.top(s0, s1, -1.5, 1.5, water + 0.5, 'pontoon');
        m.exits.push({ kind: 'haulout', a: p.F.box(s0 - 0.5, s1 + 0.5, -2, 2, water - 1.3, water + 0.5), mark: 'fender' });
      } else {
        // (on the landing's face and on the take-off's: a miss either way has one in front of it)
        const ts = [[L.s0, L.t || 0, -1, L.y]], hw = (L.w || 2) / 2;
        if (hw >= 2) ts.push([L.s0, (L.t || 0) - hw + 0.75, -1, L.y], [L.s0, (L.t || 0) + hw - 0.75, -1, L.y]);
        if (p.v !== 'WJ') { ts.push([0, 0, 1, p.m.y0]); if (p.w0 >= 4) ts.push([0, -p.w0 / 2 + 0.75, 1, p.m.y0], [0, p.w0 / 2 - 0.75, 1, p.m.y0]); }
        for (const [s0, t, dir, top] of ts) {
          const F = P.frame(p.F.at(s0, t), [dir * p.F.d[0], dir * p.F.d[1]]);
          if (hulled(...p.F.at(s0 - dir * 0.25, t), top)) continue;
          for (let y = top - P.PITCH; y >= water - 0.3 - 1e-6; y -= P.PITCH) { const a = F.box(...P.RUNG, -0.3, 0.3, y - 0.05, y); m.boxes.push({ a, kind: 'thin', role: 'rung' }); }
          m.exits.push({ kind: 'ladder', a: F.box(0, 0.5, -0.5, 0.5, water - 1.3, top), mark: 'fender', face: { x: F.o[0], z: F.o[1], nx: F.d[0], nz: F.d[1], top } });
        }
      }
      out.push({ kind: 'exit', m: m.done({}, L, {}), of: p, lane: p.lane, id: p.id + 'x' });
    }
    // (spec.sides: up both sides of every low top a jump lands on, and of every pad, every eight metres or less, clear
    // of its ends; never up a top a face climbs to, which they would be a way round)
    // (and none past the crux: a swim there would be a way round it)
    if (spec && spec.sides) for (const p of route.parts.slice(0, last)) {
      const pad = p.kind === 'pad', L = p.m.landing, F0 = pad ? p.m.F : p.F, len = L.s1 - L.s0;
      if (!(pad || (p.kind === 'move' && isGap(p.v))) || L.y - water > lim || len < 3.5) continue;
      const m = new P.Move('exit', 'easy', {}, F0, { y: L.y, base: p.m.base }), n = Math.ceil(len / 4), hw = (L.w || 2) / 2;
      for (let i = 0; i < n; i++) for (const sd of [-1, 1]) {
        const sc = q2(L.s0 + (len * (i + 0.5)) / n), F = P.frame(F0.at(sc, (L.t || 0) + sd * hw), [sd * F0.n[0], sd * F0.n[1]]);
        for (let y = L.y - P.PITCH; y >= water - 0.3 - 1e-6; y -= P.PITCH) m.boxes.push({ a: F.box(...P.RUNG, -0.3, 0.3, y - 0.05, y), kind: 'thin', role: 'rung' });
        m.exits.push({ kind: 'ladder', a: F.box(0, 0.5, -0.5, 0.5, water - 1.3, L.y), mark: 'fender', face: { x: F.o[0], z: F.o[1], nx: F.d[0], nz: F.d[1], top: L.y } });
      }
      out.push({ kind: 'exit', m: m.done({}, L, {}), lane: p.lane, id: p.id + 'y' });
    }
    return out;
  }

  PA.Grammar = { plan, walk, DEFAULT, GAP, FACE, SIGNATURE, RULES, isGap, isFace, derive, sig, tokens, dist, domain, heights, Turtle, embed, exits };
})(typeof globalThis !== 'undefined' ? globalThis : this);
