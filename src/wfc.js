// wfc.js — constrained wave-function collapse on a lattice (M-C): pinned route cells, move-label adjacency, bounded restarts. Pure.
(function (root) {
  'use strict';
  const PA = root.PA;
  const DX = [1, -1, 0, 0], DZ = [0, 0, 1, -1];

  // what move joins two neighbouring tops dh apart: a verb of the inner bands, 'blocked' (beyond every outer limit + 0.8), or null (the lookalike zone)
  function label(dh) {
    const a = Math.abs(dh), e = 1e-6;
    if (a <= 0.5 + e) return 'walk';
    if (a >= 0.75 - e && a <= 1.25 + e) return 'V';
    if (a >= 1.75 - e && a <= 2.9 + e) return 'C';
    if (a >= 3.4 - e && a <= 3.75 + e) return 'K';
    if (a >= 5.0 - e) return 'blocked';
    return null;
  }

  // a kit: n modules and allow(a, b, d) (b on side d of a; must agree with allow(b, a, d ^ 1); sym: the same both ways and every way); compiled once into bitsets
  function compile(kit) {
    const n = kit.n, W = (n + 31) >> 5, A = [];
    for (let d = 0; d < 4; d++) {
      if (kit.sym && d) { A.push(A[0]); continue; }
      const rows = new Uint32Array(n * W);
      for (let a = 0; a < n; a++) for (let b = kit.sym ? a : 0; b < n; b++) if (kit.allow(a, b, d)) { rows[a * W + (b >> 5)] |= 1 << (b & 31); if (kit.sym) rows[b * W + (a >> 5)] |= 1 << (a & 31); }
      A.push(rows);
    }
    const w = new Float64Array(n);
    for (let m = 0; m < n; m++) w[m] = kit.weight ? kit.weight(m) : 1;
    return { kit, n, W, A, w };
  }

  const popc = (x) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };

  // p: {w, h, pin: Map(cell -> [modules]) | null, group: Int32Array | null, pair(a, b, same) -> weight, restarts, backtracks}
  function solve(K, p, seed) {
    const t0 = Date.now(), { n, W, A } = K, nc = p.w * p.h, maxR = p.restarts == null ? 20 : p.restarts, maxB = p.backtracks == null ? 64 : p.backtracks;
    const base = new Uint32Array(nc * W), full = new Uint32Array(W);
    for (let m = 0; m < n; m++) full[m >> 5] |= 1 << (m & 31);
    for (let c = 0; c < nc; c++) base.set(full, c * W);
    if (p.pin) for (const [c, ms] of p.pin) { base.fill(0, c * W, c * W + W); for (const m of ms) base[c * W + (m >> 5)] |= 1 << (m & 31); }
    let backtracks = 0, restarts = 0;
    for (; restarts <= maxR; restarts++) {
      const r = new PA.RNG(PA.hashInt(seed, 0x3c1 + restarts)), out = attempt(K, p, base, r, maxB);
      backtracks += out.backtracks;
      if (out.cells) return { ok: true, cells: out.cells, restarts, backtracks, ms: Date.now() - t0 };
      if (out.root) return { ok: false, root: true, cells: null, restarts, backtracks, ms: Date.now() - t0 };
    }
    return { ok: false, cells: null, restarts, backtracks, ms: Date.now() - t0 };
  }

  function attempt(K, p, base, r, maxB) {
    const { n, W, A, w } = K, pw = p.w, nc = pw * p.h, D = base.slice(), cnt = new Int32Array(nc), done = new Int32Array(nc).fill(-1);
    const trail = [], stack = [], queue = [];
    for (let c = 0; c < nc; c++) { let s = 0; for (let k = 0; k < W; k++) s += popc(D[c * W + k]); cnt[c] = s; }
    const nb = (c, d) => { const x = c % pw + DX[d], z = ((c / pw) | 0) + DZ[d]; return x < 0 || z < 0 || x >= pw || z >= p.h ? -1 : z * pw + x; };
    const mark = new Int32Array(nc).fill(-1);
    let lvl = 0;
    const save = (c) => { if (mark[c] === lvl) return; trail.push(c, mark[c], done[c], cnt[c]); for (let k = 0; k < W; k++) trail.push(D[c * W + k]); mark[c] = lvl; };
    const propagate = () => {
      while (queue.length) {
        const c = queue.pop();
        for (let d = 0; d < 4; d++) {
          const o = nb(c, d);
          if (o < 0) continue;
          const R = A[d ^ 1], cb = c * W, ob = o * W;
          let saved = false, sc = 0;
          for (let k = 0; k < W; k++) {
            let bits = D[ob + k], keep = bits;
            while (bits) {
              const bb = bits & -bits; bits ^= bb;
              const row = ((k << 5) + 31 - Math.clz32(bb)) * W;
              let hit = false;
              for (let j = 0; j < W; j++) if (R[row + j] & D[cb + j]) { hit = true; break; }
              if (!hit) keep &= ~bb;
            }
            if (keep !== D[ob + k]) { if (!saved) { save(o); saved = true; } D[ob + k] = keep; }
            sc += popc(keep);
          }
          if (!saved) continue;
          cnt[o] = sc;
          if (!sc) { queue.length = 0; return false; }
          queue.push(o);
        }
      }
      return true;
    };
    const undo = (to) => { while (trail.length > to) { const c = trail[trail.length - W - 4]; for (let k = W - 1; k >= 0; k--) D[c * W + k] = trail.pop(); cnt[c] = trail.pop(); done[c] = trail.pop(); mark[c] = trail.pop(); trail.pop(); } };
    for (let c = 0; c < nc; c++) queue.push(c);
    if (!propagate()) return { root: true, backtracks: 0 };
    trail.length = 0;
    let backtracks = 0;
    const weights = new Float64Array(n), cand = new Int32Array(n);
    for (;;) {
      let best = -1, bs = 1e9;
      for (let c = 0; c < nc; c++) if (cnt[c] > 1 || (cnt[c] === 1 && done[c] < 0)) { const s = cnt[c] + r.next() * 0.5; if (s < bs) { bs = s; best = c; } }
      if (best < 0) break;
      let nCand = 0, sum = 0;
      for (let k = 0; k < W; k++) { let bits = D[best * W + k]; while (bits) { const b = bits & -bits; bits ^= b; const m = (k << 5) + 31 - Math.clz32(b); let wt = w[m]; if (p.pair) for (let d = 0; d < 4; d++) { const o = nb(best, d); if (o >= 0 && done[o] >= 0) wt *= p.pair(m, done[o], p.group ? p.group[best] === p.group[o] : false); } cand[nCand] = m; weights[nCand++] = wt; sum += wt; } }
      let pick = cand[nCand - 1], x = r.next() * sum;
      for (let i = 0; i < nCand; i++) { x -= weights[i]; if (x <= 0) { pick = cand[i]; break; } }
      stack.push([best, pick, trail.length]);
      lvl = stack.length;
      let ok = choose(best, pick);
      while (!ok) {
        if (++backtracks > maxB || !stack.length) return { backtracks };
        const [c, m, at] = stack.pop();
        undo(at);
        lvl = stack.length;
        save(c);
        D[c * W + (m >> 5)] &= ~(1 << (m & 31));
        cnt[c]--;
        if (!cnt[c]) continue;
        queue.push(c);
        ok = propagate();
      }
    }
    function choose(c, m) {
      save(c);
      D.fill(0, c * W, c * W + W);
      D[c * W + (m >> 5)] = 1 << (m & 31);
      cnt[c] = 1; done[c] = m;
      queue.push(c);
      return propagate();
    }
    const cells = new Int32Array(nc);
    for (let c = 0; c < nc; c++) for (let k = 0; k < W; k++) if (D[c * W + k]) { cells[c] = (k << 5) + 31 - Math.clz32(D[c * W + k] & -D[c * W + k]); break; }
    return { cells, backtracks };
  }

  // town roofs: modules are (type, level on 0.25); lanes and yards are ground (any wall beside them); roofs meet roofs by a move or not at all
  const TYPES = ['lane', 'yard', 'flat', 'pitched', 'parapet', 'chimney', 'tank', 'skylight'];
  const TW = { lane: 1, yard: 1, flat: 1, pitched: 0.7, parapet: 0.25, chimney: 0.1, tank: 0.3, skylight: 0.3 };
  const kits = new Map();
  function roofKit(lo, hi) {
    const key = lo + ':' + hi;
    if (!kits.has(key)) kits.set(key, makeRoofKit(lo, hi));
    return kits.get(key);
  }
  function makeRoofKit(lo, hi) {
    const L = Math.round((hi - lo) / 0.25) + 1, n = TYPES.length * L;
    const TY = [], HH = [];
    for (let m = 0; m < n; m++) { TY.push(TYPES[(m / L) | 0]); HH.push(lo + (m % L) * 0.25); }
    const type = (m) => TY[m], hOf = (m) => HH[m], ground = (t) => t === 'lane' || t === 'yard';
    const one = (ta, tb, dh) => {
      if (ta === 'skylight') return tb === 'flat' && dh === 0;
      if (ta === 'chimney') return tb === 'chimney' ? dh === 0 : tb !== 'skylight' && tb !== 'tank' && dh <= -0.75 && (label(dh) === 'V' || label(dh) === 'C');
      if (ta === 'tank') return tb !== 'chimney' && tb !== 'tank' && tb !== 'skylight' && label(dh) === 'C' && dh < 0;
      return true;
    };
    const allow = (a, b) => {
      const ta = type(a), tb = type(b), dh = hOf(b) - hOf(a);
      if (ground(ta) || ground(tb)) return !(ta === 'skylight' || tb === 'skylight' || ta === 'tank' || tb === 'tank');
      return one(ta, tb, dh) && one(tb, ta, -dh) && label(dh) !== null;
    };
    const K = compile({ n, allow, sym: true, weight: (m) => TW[type(m)] });
    return Object.assign(K, { L, lo, hi, type, hOf, mod: (t, h) => TYPES.indexOf(t) * L + Math.round((h - lo) / 0.25) });
  }

  // a roof field: w × h cells of `cell` m; ground[c] the street level; kind[c] 'lane' | 'yard' | a lot kind; lot[c] its lot id;
  // route: [{c, h}] pinned flat tops; storeys per lot kind; catch: every route top more than 6 m over its ground gets a neighbour within 6 m below
  const FLAT = ['flat', 'parapet', 'chimney', 'tank', 'skylight'], PITCHED = ['pitched', 'chimney'];
  const STOREYS = { cottage: [3, 6], tenement: [8, 14], warehouse: [6, 10], tower: [12, 18] };
  function roofs(q, seed) {
    const nc = q.w * q.h, r = new PA.RNG(PA.hashInt(seed, 0x3b1));
    let lo = 1e9, hi = -1e9;
    for (let c = 0; c < nc; c++) { lo = Math.min(lo, q.ground[c]); hi = Math.max(hi, q.ground[c] + 18); }
    for (const t of q.route || []) hi = Math.max(hi, t.h);
    lo = Math.floor(lo / 4) * 4; hi = Math.ceil(hi / 4) * 4;
    const K = q.kit && q.kit.lo <= lo && q.kit.hi >= hi ? q.kit : roofKit(lo, hi), pin = new Map(), snap = (h) => Math.round(h * 4) / 4;
    const lotH = new Map(), style = new Map(), routeLots = new Set((q.route || []).map((t) => q.lot[t.c]));
    for (const t of q.route || []) if (q.kind[t.c] !== 'lane' && q.kind[t.c] !== 'yard') lotH.set(q.lot[t.c], snap(t.h - q.ground[t.c]));
    for (let c = 0; c < nc; c++) {
      const k = q.kind[c], g = snap(q.ground[c]);
      if (k === 'lane' || k === 'yard') { pin.set(c, [K.mod(k, g)]); continue; }
      const st = STOREYS[k] || [4, 10];
      if (!lotH.has(q.lot[c])) lotH.set(q.lot[c], snap(r.range(st[0], st[1])));
      if (!style.has(q.lot[c])) style.set(q.lot[c], routeLots.has(q.lot[c]) || !r.chance(k === 'cottage' ? 0.7 : k === 'warehouse' ? 0.3 : 0.45) ? FLAT : PITCHED);
      const base = g + lotH.get(q.lot[c]), ms = [];
      for (let h = Math.max(g + 2.5, base - 1.5); h <= Math.min(base + 2.25, K.hi) + 1e-6; h += 0.25) for (const t of style.get(q.lot[c])) ms.push(K.mod(t, h));
      pin.set(c, ms.length ? ms : [K.mod('flat', Math.max(g + 2.5, base))]);
    }
    const route = new Set();
    for (const t of q.route || []) { pin.set(t.c, [K.mod('flat', snap(t.h))]); route.add(t.c); }
    for (const t of q.route || []) {
      if (t.h - q.ground[t.c] <= 6) continue;
      const x = t.c % q.w, z = (t.c / q.w) | 0, nbs = [];
      for (let d = 0; d < 4; d++) { const X = x + DX[d], Z = z + DZ[d]; if (X >= 0 && Z >= 0 && X < q.w && Z < q.h) nbs.push(Z * q.w + X); }
      if (nbs.some((o) => { if (!route.has(o)) return false; const h = q.route.find((u) => u.c === o).h; return h <= t.h && t.h - h <= 6; })) continue;
      const free = nbs.filter((o) => !route.has(o) && q.kind[o] !== 'lane' && q.kind[o] !== 'yard');
      if (!free.length) continue;
      const o = free[r.int(0, free.length - 1)], ms = pin.get(o).filter((m) => { const tt = K.type(m); return (tt === 'flat' || tt === 'parapet') && K.hOf(m) >= t.h - 6 && K.hOf(m) <= t.h; });
      if (ms.length) pin.set(o, ms);
    }
    const pair = (a, b, same) => { const dh = Math.abs(K.hOf(a) - K.hOf(b)), ta = K.type(a), tb = K.type(b); return same ? (dh === 0 ? (ta === tb ? 12 : 0.5) : 0.1) : (ta === tb ? 1.3 : 1); };
    const res = solve(K, { w: q.w, h: q.h, pin, group: q.lot, pair, restarts: q.restarts, backtracks: q.backtracks }, seed);
    if (res.ok) res.tops = Array.from(res.cells, (m) => ({ type: K.type(m), h: K.hOf(m) }));
    res.kit = K;
    return res;
  }

  PA.WFC = { label, compile, solve, roofKit, roofs, TYPES, STOREYS, DX, DZ };
})(typeof globalThis !== 'undefined' ? globalThis : this);
