// zcheck.js — the instance verifier (design v4 §7.4): a zone's boxes and extras built into a world of their own, and
// a graph of where a body can stand (patches), hang (holds) and swim (water cells), with edges from the moves of
// prims.js between them, each labelled with the verbs that do it: inner (proven by the drivers; a way counts only on
// these) and outer (the furthest a strong player gets; a bypass counts on these). Then the checks Z1-Z11 on it. Pure.
//
// An instance: { boxes: [{ a, kind, role, slab }], extras, water (y or null), ports: { in: [x, y, z], outs: [[x, y, z]] },
//   tags: [verb], crux: [{ verb, from: [x, y, z], to: [x, y, z], holds: [aabb] }], lethal (per path), spec: { time,
//   rest }, moves (templates), exits: [{ kind, a, mark }], anchor: { boxes: [aabb], solids: [aabb] }, taught: [verb] }
(function (root) {
  'use strict';
  const PA = root.PA, P = PA.Prims, TU = PA.TUNE;
  const C = 0.5, HW = TU.halfW, SIGNATURE = ['WR', 'WJ', 'Dy', 'Lo', 'Ro', 'Sb', 'Sw'];
  const HANG = P.HANG; // (the feet of a body hanging from a hold, under it)
  // seconds a move costs over the walk to it (per metre where it is a climb or a swim)
  const COST = { '': 0.5, walk: 0.5, S: 1, H: 1, LJ: 1.5, V: 1.5, C: 2.5, K: 3, WR: 3, WJ: 3, Cr: 2, Ro: 2, Lo: 3, Dy: 3, F: 1.5, Sb: 1.5, Ba: 1.2, Sw: 0.7 };
  const ORDER = ['walk', 'S', 'V', 'H', 'Cr', 'LJ', 'C', 'Lo', 'F', 'Ba', 'Sb', 'K', 'Sw', 'Ro', 'WR', 'Dy', 'WJ'];
  // what does what a verb does and more (a zone forces a verb if nothing weaker than it gets through, whatever stronger
  // does: a ladder climbed by throws is still climbed)
  const ABOVE = { S: ['H', 'LJ', 'WR', 'WJ'], H: ['LJ', 'WR', 'WJ'], LJ: ['WR', 'WJ'], WR: ['WJ'], V: ['C', 'K'], C: ['K'], F: ['Dy'], Sb: ['Dy'], Ba: ['Dy'] };
  const atLeast = (v) => [v, ...(ABOVE[v] || [])];

  // ------------------------------------------------------------------ the world
  function world(inst) { const it = worldG(inst); for (;;) { const r = it.next(); if (r.done) return r.value; } }
  function* worldG(inst) {
    const W = new PA.World();
    let n = 0;
    for (const b of inst.boxes) { if (!(++n & 127)) yield; W.add(...b.a, b.kind === 'thin' ? { thin: true, kind: b.role === 'bar' ? 'bar' : 'rung' } : { kind: b.role || 'wall', slab: b.slab || (b.role === 'slab' ? [0, 0] : undefined), noLedge: !!b.noLedge || b.role === 'catch' || !!(b.slab && b.slab[2]) }); }
    for (const e of inst.extras || []) W.add(e.x0, e.y0, e.z0, e.x1, e.y1, e.z1, { kind: e.kind, thin: !!e.thin, sides: e.sides, slab: e.slab });
    W.water = inst.water === undefined || inst.water === null ? null : { y: inst.water };
    W.killY = W.water ? W.water.y - 8 : -40;
    for (const b of W.boxes) { if (!(++n & 63)) yield; W.addLedges([b]); }
    return W;
  }
  const bounds = (inst, pad) => {
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const a of inst.boxes.map((b) => b.a).concat((inst.extras || []).map((e) => [e.x0, e.y0, e.z0, e.x1, e.y1, e.z1]))) { x0 = Math.min(x0, a[0]); z0 = Math.min(z0, a[2]); x1 = Math.max(x1, a[3]); z1 = Math.max(z1, a[5]); y0 = Math.min(y0, a[1]); y1 = Math.max(y1, a[4]); }
    return [Math.floor((x0 - pad) / C) * C, Math.floor((z0 - pad) / C) * C, Math.ceil((x1 + pad) / C) * C, Math.ceil((z1 + pad) / C) * C, y0 - 1, y1 + 1];
  };

  // ------------------------------------------------------------------ the graph
  class Graph {
    // (lazy: built by build(), a slice at a time)
    constructor(W, inst, lazy) {
      this.W = W; this.inst = inst; this.wy = W.water ? W.water.y : null;
      const bb = (this.bb = bounds(inst, 6));
      this.ni = Math.round((bb[2] - bb[0]) / C); this.nj = Math.round((bb[3] - bb[1]) / C);
      this.cols = new Map(); this.cells = []; this.patches = []; this.holds = []; this.edges = [];
      if (!lazy) drain(this.build());
    }
    *build() { yield* this.columns(); yield* this.union(); yield* this.rays(); yield* this.water(); yield* this.hands(); }
    key(i, j) { return i * 65536 + j; }
    cx(i) { return this.bb[0] + (i + 0.5) * C; }
    cz(j) { return this.bb[1] + (j + 0.5) * C; }
    ij(x, z) { return [Math.floor((x - this.bb[0]) / C), Math.floor((z - this.bb[1]) / C)]; }
    col(i, j) { return this.cols.get(this.key(i, j)) || EMPTY; }
    // standable tops in every column: the body (or a crouched one) fits over it, and it is not slab or under the sea
    *columns() {
      const W = this.W, q = [];
      for (let i = 0; i < this.ni; i++) for (let j = 0; j < this.nj; j++) {
        if (!(j & 31)) yield;
        const x = this.cx(i), z = this.cz(j), bs = W.query(x - 0.01, this.bb[4], z - 0.01, x + 0.01, this.bb[5], z + 0.01, q).filter((b) => !b.thin);
        if (!bs.length) continue;
        const out = [];
        for (const b of bs) {
          const y = b.y1;
          if (b.slab || bs.some((o) => o !== b && o.y0 <= y + 1e-6 && o.y1 > y + 1e-6) || out.some((c) => Math.abs(c.y - y) < 1e-6)) continue;
          if (this.wy !== null && y < this.wy - 0.5) continue;
          // (anywhere over the column: a body against a wall stands a little off its middle)
          const fits = (h) => OFFS.some(([u, v]) => b.x0 < x + u + HW && b.x1 > x + u - HW && b.z0 < z + v + HW && b.z1 > z + v - HW && !W.blocked(x + u - HW, y + 0.01, z + v - HW, x + u + HW, y + h, z + v + HW));
          const stand = fits(TU.standH);
          if (!stand && !fits(TU.crouchH)) continue;
          const c = { i, j, x, z, y, b, low: !stand, pid: -1, id: this.cells.length };
          out.push(c); this.cells.push(c);
        }
        if (out.length) this.cols.set(this.key(i, j), out.sort((a, b) => a.y - b.y));
      }
    }
    // patches: cells a walk apart (a step up or down), stood or crouched
    *union() {
      yield;
      const par = this.cells.map((c, k) => k), find = (k) => { while (par[k] !== k) k = par[k] = par[par[k]]; return k; };
      let n = 0;
      for (const c of this.cells) {
        if (!(++n & 4095)) yield;
        for (const d of this.col(c.i + 1, c.j)) if (d.low === c.low && Math.abs(d.y - c.y) <= TU.stepH) par[find(c.id)] = find(d.id);
        for (const d of this.col(c.i, c.j + 1)) if (d.low === c.low && Math.abs(d.y - c.y) <= TU.stepH) par[find(c.id)] = find(d.id);
      }
      const ids = new Map();
      for (const c of this.cells) {
        if (!(++n & 4095)) yield;
        const r = find(c.id);
        if (!ids.has(r)) { ids.set(r, this.patches.length); this.patches.push({ id: this.patches.length, cells: [], low: c.low, y0: 1e9, y1: -1e9, x: 0, z: 0, node: this.patches.length }); }
        const p = this.patches[ids.get(r)];
        c.pid = p.id; p.cells.push(c); p.y0 = Math.min(p.y0, c.y); p.y1 = Math.max(p.y1, c.y); p.x += c.x; p.z += c.z;
      }
      for (const p of this.patches) { p.x /= p.cells.length; p.z /= p.cells.length; p.y = p.cells.reduce((a, c) => a + c.y, 0) / p.cells.length; }
      // (the crouched way between a patch and a low one beside it)
      for (const c of this.cells) { if (!(++n & 4095)) yield; for (const [di, dj] of NB4) for (const d of this.col(c.i + di, c.j + dj)) if (d.low !== c.low && Math.abs(d.y - c.y) <= TU.stepH) this.edge(c.pid, d.pid, ['Cr'], ['Cr'], { from: c, to: d, kind: 'crawl' }); }
    }
    edge(a, b, inner, outer, info) {
      if (a === b || (!inner.length && !outer.length)) return;
      const e = Object.assign({ a, b, inner, outer, id: this.edges.length }, info);
      this.edges.push(e);
      return e;
    }
    // what is under (x, z) from y down: the highest standable cell (and its fall), the sea, or nothing
    under(x, z, y) {
      const [i, j] = this.ij(x, z);
      let best = null;
      for (const c of this.col(i, j)) if (c.y <= y + 0.05 && (!best || c.y > best.y)) best = c;
      // (feet already in a top beside the hold: the body is on it)
      if (!best && this.wy === null) for (const c of this.col(i, j)) if (c.y <= y + 1.0 && this.W.query(x - 0.01, c.y - 0.2, z - 0.01, x + 0.01, c.y - 0.01, z + 0.01, []).some((b) => !b.thin)) return { cell: c, h: 0 };
      // (a body falling down a wall lands where it stands, half a step out from it)
      if (!best && this.wy === null && !this.col(i, j).length && this.W.query(x - 0.01, -1e3, z - 0.01, x + 0.01, y, z + 0.01, []).some((b) => !b.thin)) for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const c of this.col(i + di, j + dj)) if (c.y <= y + 1.0 && (!best || c.y > best.y)) best = c;
      // (off the sea, a fall into a nook too tight to stand in, or onto slab, comes to rest on what is beside it)
      if (!best && this.wy === null) {
        let t = -Infinity;
        for (const b of this.W.query(x - 0.01, this.bb[4], z - 0.01, x + 0.01, y + 0.05, z + 0.01, [])) if (!b.thin && b.y1 <= y + 0.05) t = Math.max(t, b.y1);
        for (let k = 1; k <= 3 && !best; k++) for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) if (Math.max(Math.abs(a), Math.abs(b)) === k) for (const c of this.col(i + a, j + b)) if (c.y <= t + 0.05 && (!best || c.y > best.y)) best = c;
      }
      if (best && best.y > y) return { cell: best, h: 0 };
      if (best) return { cell: best, h: y - best.y };
      // (into a crack too narrow to stand in, over something solid: the body comes to rest in the nearest cell beside it)
      if (this.wy === null && this.W.query(x - 0.01, this.bb[4], z - 0.01, x + 0.01, y, z + 0.01, []).some((b) => !b.thin)) {
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) for (const c of this.col(i + di, j + dj)) if (c.y <= y + 0.05 && (!best || c.y > best.y)) best = c;
        if (best) return { cell: best, h: y - best.y };
      }
      if (this.wy !== null) return { water: true, h: y - this.wy, floor: this.floorAt(x, z) };
      // (a point inside something solid is no place to fall from: a wall a miss runs into)
      if (this.W.blocked(x - 0.05, y - 0.05, z - 0.05, x + 0.05, y + 0.05, z + 0.05)) return { inside: true, h: 0 };
      return { abyss: true, h: Infinity };
    }
    floorAt(x, z) { let y = -60; for (const b of this.W.query(x - 0.01, this.bb[4], z - 0.01, x + 0.01, this.wy, z + 0.01, [])) if (!b.thin && b.y1 <= this.wy + 1e-6) y = Math.max(y, b.y1); return y; }
    // a fall of h onto ground (or into the sea): 'safe', 'stun', 'lethal' or 'water'
    fate(u) { if (u.abyss) return 'lethal'; if (u.water) return u.h >= TU.waterFall ? 'lethal' : 'water'; return u.h >= 9.5 ? 'lethal' : u.h > 3.6 ? 'stun' : 'safe'; }
    // jump and step edges: from every border cell along 8 directions, the first cell of each other patch met; the gap
    // is between the boxes the two tops are (so not rounded to cells)
    *rays() {
      const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], best = new Map(), wj = new Map();
      let n = 0;
      for (const c of this.cells) {
        if (!(++n & 15)) yield;
        if (c.low) continue;
        for (let di8 = 0; di8 < 8; di8++) {
          const [di, dj] = DIRS[di8];
          if (this.col(c.i + di, c.j + dj).some((d) => d.pid === c.pid && Math.abs(d.y - c.y) <= TU.stepH)) continue; // (not a border along this way)
          const step = Math.hypot(di, dj) * C, seen = new Set();
          let run = 0, top = -1e9; // (the run-up behind; the highest thing passed over so far)
          for (let k = 1; k <= 12 && this.col(c.i - di * k, c.j - dj * k).some((d) => d.pid === c.pid && Math.abs(d.y - c.y) < 0.3); k++) run = k * step;
          if (!(di && dj) && run >= 2) this.wallJumps(c, di, dj, run, wj);
          for (let k = 1; k * step <= 12.5; k++) {
            const i = c.i + di * k, j = c.j + dj * k, x = this.cx(i), z = this.cz(j), col = this.col(i, j);
            for (const d of col) {
              if (d.pid === c.pid || seen.has(d.pid) || d.low || d.y > c.y + P.BANDS.K.outer + 0.3) continue; // (nor a top out of reach overhead)
              seen.add(d.pid);
              if (top > Math.max(c.y, d.y) + 0.3) continue;
              const gx = di > 0 ? d.b.x0 - c.b.x1 : di < 0 ? c.b.x0 - d.b.x1 : 0, gz = dj > 0 ? d.b.z0 - c.b.z1 : dj < 0 ? c.b.z0 - d.b.z1 : 0;
              const gap = Math.hypot(Math.max(0, gx), Math.max(0, gz)), kk = (c.pid * 1048576 + d.pid) * 8 + di8, o = best.get(kk);
              const r = { c, d, gap, rise: d.y - c.y, run, di, dj };
              if (!o || gap < o[0].gap - 0.05) best.set(kk, [r]);
              else if (gap < o[0].gap + 0.05 && o.length < 12) o.push(r);
            }
            // (a top far overhead is not in the way, unless what it is the top of stands in the jump's way)
            const hi = c.y + TU.standH + 1.25, arc = col.some((d) => d.y >= hi) && this.W.blocked(x - 0.05, c.y + 0.3, z - 0.05, x + 0.05, hi, z + 0.05);
            for (const d of col) if (d.y < hi || arc) top = Math.max(top, d.y);
            // (a wall in the way, not stood on: nothing past it along here)
            if (!col.some((d) => d.y < c.y + 4.3) && this.W.blocked(x - 0.05, c.y + 0.6, z - 0.05, x + 0.05, c.y + TU.standH + 0.5, z + 0.05)) break;
          }
        }
      }
      for (const r of wj.values()) this.edge(r.c.pid, r.d.pid, r.inner ? ['WJ'] : [], ['WJ'], { from: r.c, to: r.d, gap: r.D, rise: r.rise, run: r.run, dir: [r.di, r.dj], kind: 'move' });
      this.near = [];
      yield;
      for (const rs of best.values()) {
        if (!(++n & 63)) yield;
        const inner = new Set(), outer = new Set();
        let at = rs[0];
        for (const r of rs) { const [a, b] = this.judge(r); for (const v of a) inner.add(v); for (const v of b) outer.add(v); if (a.length > 0 && !(at.inner > 0)) { at = r; at.inner = a.length; } }
        const r = at;
        if (inner.size || outer.size) this.edge(r.c.pid, r.d.pid, [...inner], [...outer], { from: r.c, to: r.d, gap: r.gap, rise: r.rise, run: r.run, dir: [r.di, r.dj], kind: 'move' });
        else if (r.gap < 6 && r.rise > -9.5 && this.past(r) <= 0.8) this.near.push(r);
      }
    }
    // a run along a wall from c, and off it across to a top on the other side: how far that top is from the wall's
    // face, and how much higher (the nearest of each patch found)
    wallJumps(c, di, dj, run, out) {
      const w = this.wall({ c, di, dj, gap: 2 }, 2.5, 0, 0), B = P.BANDS.WJ;
      if (!w) return;
      const nx = -dj, nz = di;
      for (let s = 1.5; s <= 9; s += 0.5) for (let m = 1.5; m <= 5.5; m += 0.5) {
        const x = c.x + di * s - nx * w.side * m, z = c.z + dj * s - nz * w.side * m, [i, j] = this.ij(x, z);
        for (const d of this.col(i, j)) {
          const rise = d.y - c.y, D = m + w.off - 0.25;
          if (d.pid === c.pid || d.low || rise < 0.5 || rise > 2.6 || D > B.outer) continue;
          const inner = run >= B.run && rise >= 1.0 && rise <= 2.2 && D <= B.hard[1] && D >= 3.0, k = c.pid + ',' + d.pid, o = out.get(k);
          if (!o || (inner && !o.inner) || (inner === !!o.inner && D < o.D)) out.set(k, { c, d, D, rise, run, di, dj, inner });
        }
      }
    }
    // a wall beside the way from c over the gap: its face within reach of the side, along the whole gap, tall enough
    wall(r, tall, from, past) {
      const { c, di, dj } = r;
      if (di && dj) return null;
      const ux = di, uz = dj, nx = -uz, nz = ux;
      for (const side of [1, -1]) {
        let ok = true, off = 9;
        for (let s = from; s <= r.gap + past && ok; s += 0.5) {
          let hit = null;
          const px = c.x + ux * (s + 0.25), pz = c.z + uz * (s + 0.25);
          if (s >= 0 && this.W.blocked(px - 0.2, c.y + 0.4, pz - 0.2, px + 0.2, c.y + 1.7, pz + 0.2)) return null;
          for (let m = 0.5; m <= 1.5 && hit === null; m += 0.5) {
            const x = c.x + ux * (s + 0.25) + nx * side * m, z = c.z + uz * (s + 0.25) + nz * side * m;
            if (this.W.blocked(x - 0.2, c.y + 0.4, z - 0.2, x + 0.2, c.y + 0.7, z + 0.2) && this.W.blocked(x - 0.2, c.y + tall - 0.3, z - 0.2, x + 0.2, c.y + tall, z + 0.2)) hit = m - 0.25;
          }
          if (hit === null) ok = false; else off = Math.min(off, hit);
        }
        if (ok) return { side, off };
      }
      return null;
    }
    // the verbs that do a move of this gap and rise (inner: proven; outer: the furthest a strong player gets)
    judge(r) {
      const { gap, rise, run } = r, inner = [], outer = [], B = P.BANDS;
      const jump = (v, most) => P.reach(v, rise, most) * (most ? P.OUT : 1) - (most ? 0 : 0.15);
      if (gap <= 0.05 && rise < -TU.stepDown) {
        // off the edge: a walk (and a fall), or a roll where the fall would kill. (Stepped off at a walk: a careful step
        // lands closer, so a ledge shallower than this throw is taken as out of reach of a walk, as the drivers have it)
        const h = -rise, far = TU.walkSpeed * Math.sqrt((2 * h) / TU.gravity) + 0.3, deep = this.depth(r);
        if (deep < far) return [inner, outer];
        if (h < 9.5) { inner.push('walk'); outer.push('walk'); } else if (h < 14) { if (h <= B.Ro.hard[1]) inner.push('Ro'); outer.push('Ro'); }
        return [inner, outer];
      }
      if (gap <= 0.05 && rise <= TU.stepH) return [['walk'], ['walk']];
      // up a face at the edge
      if (gap <= 1.2 && rise > TU.stepH) {
        if (gap <= 0.7 && rise <= B.V.inner[1]) inner.push('V');
        if (gap <= 1.0 && rise <= B.V.outer) outer.push('V');
        if (gap <= 0.75 && rise <= B.C.inner[1]) inner.push('C');
        if (rise <= B.C.outer) outer.push('C');
        if (gap <= 0.3 && rise <= B.K.inner[1] && run >= B.K.run) inner.push('K');
        if (gap <= 0.6 && rise <= B.K.outer && run >= 1) outer.push('K');
      }
      // (a jump: across a gap, onto a top no higher than a step, or over a gap onto a top it vaults or catches)
      // (a jump down further than a body lives through is no move)
      if (gap > 0.05 && rise <= 1.5 && rise > -9.5 && (gap > 0.75 || rise <= TU.stepH)) {
        for (const v of ['S', 'H', 'LJ']) {
          const need = v === 'LJ' ? 3.5 : v === 'H' ? 0.5 : 0;
          if (rise <= 0.5 && rise >= -2 && gap <= jump(v) && run >= need) inner.push(v);
          if (gap <= jump(v, true) && run >= need / 2) outer.push(v);
        }
      }
      if (gap > 2 && run >= 2 && !(r.di && r.dj)) {
        const wIn = Math.abs(rise) <= 0.25 && run >= 4 && gap >= B.WR.inner[0] && gap <= B.WR.inner[1] && this.wall(r, 2.5, -1, 1);
        if (wIn && wIn.off <= 1.15) inner.push('WR');
        const wOut = rise <= 1.4 && rise >= -3 && gap <= B.WR.outer && this.wall(r, 1.9, 0.5, -1);
        if (wOut && wOut.off <= 1.25) outer.push('WR');
      }
      return [inner, outer];
    }
    // how far past the furthest a verb gets a move of this gap and rise is (a lip too high, a gap too wide)
    past(r) {
      const { gap, rise } = r, B = P.BANDS;
      if (gap <= 1.2 && rise > TU.stepH) return rise - B.K.outer;
      if (rise > 1.5) return Infinity;
      const w = !(r.di && r.dj) && this.wall(r, 1.9, 0.5, -1);
      return gap - (w ? B.WR.outer : P.reach('LJ', rise, true) * P.OUT);
    }
    // how far the patch met goes on along the way (a walk off an edge lands this far out)
    depth(r) {
      let k = 0;
      while (k < 12 && this.col(r.d.i + r.di * k, r.d.j + r.dj * k).some((d) => d.pid === r.d.pid)) k++;
      return k * C * Math.hypot(r.di, r.dj) - 0.25;
    }
    // the sea: cells of a metre a body swims in, and from each patch that stands over it, the exits a swim reaches
    *water() {
      yield;
      this.wcells = new Map();
      if (this.wy === null) return;
      const W = this.W, wy = this.wy, M = 1.0;
      for (let x = Math.floor(this.bb[0]) + 0.5; x < this.bb[2]; x += M) for (let z = Math.floor(this.bb[1]) + 0.5; z < this.bb[3]; z += M) {
        if (W.blocked(x - 0.3, wy - 1.3, z - 0.3, x + 0.3, wy + 0.3, z + 0.3)) continue;
        const k = Math.floor(x) + ',' + Math.floor(z);
        this.wcells.set(k, { x, z, k });
      }
    }
    nearWater(x, z) { return this.wcells.get(Math.floor(x) + ',' + Math.floor(z)); }
    // swim distances from water cells (multi-source) out to dist
    swim(srcs, dist) {
      const d = new Map(), q = new Heap();
      for (const s of srcs) { d.set(s.k, 0); q.push(0, s); }
      while (q.size) {
        const [g, s] = q.pop();
        if (g > d.get(s.k) || g > dist) continue;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const n = this.nearWater(s.x + dx, s.z + dz);
          if (!n) continue;
          const ng = g + Math.hypot(dx, dz);
          if (ng < (d.has(n.k) ? d.get(n.k) : 1e9)) { d.set(n.k, ng); q.push(ng, n); }
        }
      }
      return d;
    }
    // ways out of the sea from a water cell: a top to haul out on or wade up (a patch), or a hold in reach (a ladder)
    exitsAt(s) {
      const out = [];
      for (let dx = -1; dx <= 1; dx += 0.5) for (let dz = -1; dz <= 1; dz += 0.5) {
        const [i, j] = this.ij(s.x + dx, s.z + dz);
        for (const c of this.col(i, j)) if (!c.low && c.y <= this.wy + 0.75) out.push({ node: c.pid, cell: c });
      }
      for (const h of this.holdsNear(s.x, s.z, 1.4)) if (h.y >= this.wy - 0.6 && h.y <= this.wy + 0.9) out.push({ node: h.node, hold: h });
      return out;
    }
    // ------------------------------------------------------------------ hands
    *hands() {
      const W = this.W, hs = this.holds, np = this.patches.length;
      let n = 0;
      for (const L of W.ledges) {
        // (a node every 0.4 m or less, the end ones a hand in from the ends)
        const n = L.len <= 0.2 ? 0 : Math.ceil((L.len - 0.2) / 0.4);
        for (let k = 0; k <= n; k++) {
          const t = n ? L.lo + 0.1 + ((L.len - 0.2) * k) / n : (L.lo + L.hi) / 2;
          hs.push({ x: L.alongZ ? L.e : t, y: L.y, z: L.alongZ ? t : L.e, nx: L.nx, nz: L.nz, L, thin: !!L.box.thin, slab: !!L.box.slab, node: np + hs.length });
        }
      }
      this.hgrid = new Map();
      for (const h of hs) { const k = Math.floor(h.x) * 65536 + Math.floor(h.z); if (!this.hgrid.has(k)) this.hgrid.set(k, []); this.hgrid.get(k).push(h); }
      // (a throw's reach up and across, hold to hold: across, between the nodes nearest each other, about 0.4 m nearer
      // than the middles of the 0.6 m holds the bands are measured between)
      const sv = P.BANDS.Dy, dyIn = [sv.hard[1] + 0.05, sv.side.hard[1] - 0.4], dyOut = [sv.outer, sv.side.outer - 0.4];
      for (const h of hs) {
        if (!(++n & 31)) yield;
        // hand to hand: a reach (F; Ba along bars, Sb up slab), or a throw (Dy)
        for (const o of this.holdsNear(h.x, h.z, dyOut[1], h.y - 1.2, h.y + dyOut[0])) {
          const dy = o.y - h.y;
          if (o === h || dy > dyOut[0] || dy < -1.2 || h.nx * o.nx + h.nz * o.nz < 0.5) continue;
          const dh = Math.hypot(o.x - h.x, o.z - h.z);
          if ((o.L === h.L && dh > 1.0) || Math.abs((o.x - h.x) * h.nx + (o.z - h.z) * h.nz) > 0.5) continue;
          if (dy <= 0.83 && dy >= -1.2 && dh <= 1.0) {
            const v = h.thin && o.thin && Math.abs(dy) < 0.3 ? 'Ba' : h.slab || o.slab ? 'Sb' : 'F';
            this.edge(h.node, o.node, [v], [v], { kind: 'hand', h, o });
          } else if (dy > -0.5) {
            const e = (lim) => (Math.max(0, dy) / lim[0]) ** 2 + (dh / lim[1]) ** 2 <= 1;
            if (e(dyOut)) this.edge(h.node, o.node, e(dyIn) ? ['Dy'] : [], ['Dy'], { kind: 'throw', h, o });
          }
        }
        // off it: over its top, or let go
        const [bi, bj] = this.ij(h.x - h.nx * 0.3, h.z - h.nz * 0.3);
        let lip = null;
        for (const c of this.col(bi, bj)) if (!c.low && c.y >= h.y - 0.1 && c.y <= h.y + 0.3) { this.edge(h.node, c.pid, [''], [''], { kind: 'mantle', h, to: c }); if (Math.abs(c.y - h.y) < 0.15) lip = c; }
        h.lip = lip;
        // onto it: from a top in front of it, standing or with a jump. (A top's lip taken from below is a way up its
        // face: a vault's or a catch's, however it is taken)
        const fx = h.x + h.nx * 0.45, fz = h.z + h.nz * 0.45, [fi, fj] = this.ij(fx, fz), Bv = P.BANDS.V, Bc = P.BANDS.C;
        for (const c of this.col(fi, fj)) {
          const up = h.y - c.y;
          if (c.low || up < 0.3 || up > Bc.outer) continue;
          const inner = lip ? (up <= Bv.inner[1] ? ['V'] : up <= Bc.inner[1] ? ['C'] : []) : up <= 2.3 ? [''] : up <= Bc.inner[1] ? ['C'] : [];
          const outer = lip ? (up <= Bv.outer ? ['V'] : ['C']) : up <= 2.3 ? [''] : ['C'];
          this.edge(c.pid, h.node, inner, outer, { kind: 'grab', h, from: c });
        }
        // (where a top is under the feet of the hanging body, it stands on it)
        let u = this.under(h.x + h.nx * TU.standoff, h.z + h.nz * TU.standoff, h.y - HANG);
        if (!u.cell) { const v = this.under(h.x + h.nx * TU.standoff, h.z + h.nz * TU.standoff, h.y - 0.3); if (v.cell) u = { cell: v.cell, h: 0 }; }
        h.drop = u;
        if (u.cell && u.cell.pid !== (lip && lip.pid)) {
          const f = this.fate(u);
          if (f !== 'lethal') this.edge(h.node, u.cell.pid, [''], [''], { kind: 'drop', h, to: u.cell, fall: u.h, fate: f });
          // (crouched at a top's edge, the hands go down onto it: a way down onto what is under it)
          if (lip && f !== 'lethal') this.edge(lip.pid, h.node, u.h <= 1.0 + 0.05 ? ['Lo'] : [], ['Lo'], { kind: 'lower', h, from: lip });
        }
      }
      // the sea: into it off a top (a walk off or a drop of under 14 m), and out of it within a swim
      if (this.wy === null) return;
      const into = new Map();
      for (const c of this.cells) {
        if (!(++n & 255)) yield;
        if (c.low) continue;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const [i, j] = [c.i + dx, c.j + dz];
          if (this.col(i, j).some((d) => d.y > c.y - 3)) continue;
          const s = this.nearWater(this.cx(i) + dx * 0.5, this.cz(j) + dz * 0.5);
          if (!s || c.y - this.wy >= TU.waterFall) continue;
          if (!into.has(c.pid)) into.set(c.pid, new Map());
          into.get(c.pid).set(s.k, s);
        }
      }
      const iw = P.BANDS.Sw.hard[1] + 1, ow = TU.coldTime * TU.swimSpeed * 0.8;
      for (const [pid, srcs] of into) {
        yield;
        const d = this.swim([...srcs.values()], ow), got = new Map();
        for (const [k, g] of d) for (const x of this.exitsAt(this.wcells.get(k))) if (x.node !== pid && (!got.has(x.node) || got.get(x.node) > g)) got.set(x.node, g);
        for (const [node, g] of got) this.edge(pid, node, g <= iw ? ['Sw'] : [], ['Sw'], { kind: 'swim', swim: g });
      }
    }
    holdsNear(x, z, r, y0, y1) {
      const out = [], r2 = r * r;
      if (y0 === undefined) { y0 = -Infinity; y1 = Infinity; }
      for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++) for (let j = Math.floor(z - r); j <= Math.floor(z + r); j++) {
        const hs = this.hgrid.get(i * 65536 + j);
        if (hs) for (const h of hs) if (h.y >= y0 && h.y <= y1 && (h.x - x) * (h.x - x) + (h.z - z) * (h.z - z) <= r2) out.push(h);
      }
      return out;
    }
    // ------------------------------------------------------------------ queries
    get n() { return this.patches.length + this.holds.length; }
    adj() {
      if (this._adj) return this._adj;
      const a = Array.from({ length: this.n }, () => []);
      for (const e of this.edges) a[e.a].push(e);
      return (this._adj = a);
    }
    // the nodes reached from src on the inner or outer edges, leaving out edges labelled (by their weakest verb) with a
    // banned verb, and edges skip says
    reach(src, outer, ban, skip) {
      const adj = this.adj(), seen = new Uint8Array(this.n), st = [...src];
      for (const s of st) seen[s] = 1;
      while (st.length) {
        const u = st.pop();
        for (const e of adj[u]) {
          if (seen[e.b] || (skip && skip(e))) continue;
          const vs = outer ? e.outer : e.inner;
          if (!vs.length || (ban && ban.includes(cheapest(vs)))) continue;
          seen[e.b] = 1; st.push(e.b);
        }
      }
      return seen;
    }
    // the patch at a point (a cell within a metre of it, at its height)
    at(p) {
      const [x, y, z] = p, [i, j] = this.ij(x, z);
      let best = null, bd = 1e9;
      for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++) for (const c of this.col(i + di, j + dj)) {
        const d = Math.hypot(c.x - x, c.z - z) + Math.abs(c.y - y) * 2;
        if (d < bd && Math.abs(c.y - y) < 0.6) { bd = d; best = c; }
      }
      return best ? best.pid : -1;
    }
    // seconds along the edges from src (inner, leaving out skip): walking over patches and each move's cost
    times(src, skip) { return drain(this.timesG(src, skip)); }
    *timesG(src, skip) {
      const adj = this.adj(), d = new Float64Array(this.n).fill(Infinity), q = new Heap();
      for (const s of src) { d[s] = 0; q.push(0, s); }
      const pos = (u) => (u < this.patches.length ? this.patches[u] : this.holds[u - this.patches.length]);
      let n = 0;
      while (q.size) {
        if (!(++n & 2047)) yield;
        const [g, u] = q.pop();
        if (g > d[u]) continue;
        for (const e of adj[u]) {
          if (!e.inner.length || (skip && skip(e))) continue;
          let c = e.cost;
          if (c === undefined) {
            const v = cheapest(e.inner), a = pos(e.a), b = pos(e.b), f = e.from || a, t = e.to || b;
            c = COST[v] + (Math.hypot(f.x - a.x, f.z - a.z) + Math.hypot(t.x - b.x, t.z - b.z)) / TU.walkSpeed;
            if (v === 'F' || v === 'Sb' || v === 'Ba') c += COST[v] * Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
            if (v === 'Sw') c += COST.Sw * (e.swim || 0) + 3;
            e.cost = c;
          }
          if (d[u] + c < d[e.b]) { d[e.b] = d[u] + c; q.push(d[e.b], e.b); }
        }
      }
      return d;
    }
  }
  // a binary heap of [key, value], least key first
  class Heap {
    constructor() { this.k = []; this.v = []; }
    get size() { return this.k.length; }
    push(key, val) {
      const k = this.k, v = this.v;
      let i = k.length;
      k.push(key); v.push(val);
      while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
      k[i] = key; v[i] = val;
    }
    pop() {
      const k = this.k, v = this.v, top = [k[0], v[0]], lk = k.pop(), lv = v.pop(), n = k.length;
      if (n) {
        let i = 0;
        for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= lk) break; k[i] = k[c]; v[i] = v[c]; i = c; }
        k[i] = lk; v[i] = lv;
      }
      return top;
    }
  }
  const NB4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], EMPTY = [], OFFS = [[0, 0], [0.22, 0], [-0.22, 0], [0, 0.22], [0, -0.22]];
  const RANK = new Map(ORDER.map((v, k) => [v, k])), cheapest = (vs) => { let b = vs[0], rb = RANK.has(b) ? RANK.get(b) : -1; for (const v of vs) { const r = RANK.has(v) ? RANK.get(v) : -1; if (r < rb) { b = v; rb = r; } } return b; };

  // ------------------------------------------------------------------ the checks
  // a square of side m (metres) of one patch's cells, within r of (x, z) (r: anywhere)
  function square(G, p, m, x, z, r) {
    const k = Math.round(m / C), has = new Set(p.cells.map((c) => G.key(c.i, c.j)));
    for (const c of p.cells) {
      if (r !== undefined && Math.hypot(c.x - x, c.z - z) > r) continue;
      let ok = true;
      for (let a = 0; a < k && ok; a++) for (let b = 0; b < k && ok; b++) if (!has.has(G.key(c.i + a, c.j + b))) ok = false;
      if (ok) return c;
    }
    return null;
  }
  // the edges a crux is: patch to patch from its take-off to its landing, and every hold in its boxes
  function cruxEdges(G, cr) {
    const a = G.at(cr.from), b = G.at(cr.to), inBox = (h) => (cr.holds || []).some((q) => h.x >= q[0] - 0.1 && h.x <= q[3] + 0.1 && h.y >= q[1] - 0.1 && h.y <= q[4] + 0.1 && h.z >= q[2] - 0.1 && h.z <= q[5] + 0.1);
    // (and where a crux keeps a region of its own, any move in it from end to end)
    return (e) => (e.a === a && e.b === b) || (e.h && inBox(e.h)) || (e.o && inBox(e.o)) || (!!cr.region && !!e.from && !!e.to && inBox(e.from) && inBox(e.to));
  }
  // a square of side m of the patch, with the cell c in it
  function squareAt(G, c, m) {
    const k = Math.round(m / C), p = G.patches[c.pid], has = new Set(p.cells.map((d) => G.key(d.i, d.j)));
    for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) {
      let ok = true;
      for (let u = 0; u < k && ok; u++) for (let v = 0; v < k && ok; v++) if (!has.has(G.key(c.i - a + u, c.j - b + v))) ok = false;
      if (ok) return true;
    }
    return false;
  }
  // where a body that misses a move falls: from a jump, short, in the middle and long along it, and off either side of
  // its middle; from a hand move, straight down
  function misses(G, e) {
    if (e.kind === 'move' && e.from && e.to && e.gap > 0.05) {
      const dx = e.to.x - e.from.x, dz = e.to.z - e.from.z, l = Math.hypot(dx, dz) || 1, y = Math.max(e.from.y, e.to.y), out = [];
      for (const f of [0.15, 0.5, 0.85]) out.push(G.under(e.from.x + dx * f, e.from.z + dz * f, y));
      for (const k of [-1, 1]) out.push(G.under(e.from.x + dx / 2 - (dz / l) * k, e.from.z + dz / 2 + (dx / l) * k, y));
      return out.filter((u) => !u.inside);
    }
    // (off the lip of a top, the top behind the hands: a fall from there is a step off that top, not a move's miss)
    if ((e.kind === 'hand' || e.kind === 'throw') && e.h.lip) return [];
    if ((e.kind === 'hand' || e.kind === 'throw') && e.h.drop) return e.h.drop.inside ? [] : [e.h.drop];
    // (a drop a body lives through only with a roll: the drop itself, not rolled)
    if (e.kind === 'move' && e.to && e.gap <= 0.05 && e.rise <= -9.5) return [{ cell: e.to, h: -e.rise }];
    return [];
  }
  const sees = (W, a, b) => W.raycast(a[0], a[1], a[2], b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 0.98;

  const drain = (it) => { for (;;) { const r = it.next(); if (r.done) return r.value; } };
  function check(inst, opts) { return drain(checkG(inst, opts)); }
  // the same, a slice at a time (it yields every few milliseconds' work)
  function* checkG(inst, opts) {
    opts = opts || {};
    const t0 = Date.now(), W = yield* worldG(inst);
    yield;
    const G = new Graph(W, inst, true), fails = [], fail = (z, m) => fails.push(z + ' ' + m);
    yield* G.build();
    let nn = 0;
    const report = { ok: true, failures: fails, tags: [], lethal: [], crux: inst.crux || [], rests: [], exits: [], time: 0, stats: {}, G, W };
    const only = opts.only ? new Set(opts.only) : null, on = (z) => (!only || only.has(z)) && !(inst.spec && inst.spec.skip || []).includes(z);
    const pin = G.at(inst.ports.in), pouts = inst.ports.outs.map((p) => G.at(p));
    if (pin < 0 || pouts.some((p) => p < 0)) { fail('Z1', 'a port stands on nothing'); report.ok = false; return report; }
    const ends = [pin, ...pouts];
    // Z1 connected
    const inner = G.reach([pin], false);
    if (on('Z1')) pouts.forEach((p, k) => { if (!inner[p]) fail('Z1', 'out ' + k + ' is not reached from in'); });
    // Z2 forced tags: without them the outer graph does not get through
    yield;
    for (const v of inst.tags || []) {
      yield;
      const r = G.reach([pin], true, atLeast(v));
      if (pouts.some((p) => r[p])) { if (on('Z2')) fail('Z2', v + ' is not forced (a way round it)'); } else report.tags.push(v);
    }
    // Z3 no crux bypass
    // (the cruxes of a crux split are one: a way round counts only round all of them)
    for (const cr of inst.crux || []) {
      yield;
      const fs = (inst.crux || []).filter((o) => o === cr || (cr.group !== undefined && o.group === cr.group)).map((o) => cruxEdges(G, o)), r = G.reach([pin], true, null, (e) => fs.some((f) => f(e)) || (inst.lethal === 0 && e.kind === 'swim'));
      if (on('Z3') && pouts.some((p) => r[p])) fail('Z3', 'the ' + cr.verb + ' crux has a way round it');
    }
    // Z4 lethality: every forward edge's misses (a way through goes on from in, and on to an out): falls from the
    // short end, the middle and the long end of a jump and off either side of its middle; off a hand move, straight down
    const isCrux = (inst.crux || []).map((cr) => cruxEdges(G, cr)), cruxOf = (e) => isCrux.some((f) => f(e));
    const tin = yield* G.timesG([pin]), rev = reverse(G, pouts), fwd = (e) => e.inner.length && inner[e.a] && rev[e.b] && tin[e.b] > tin[e.a];
    yield;
    for (const e of G.edges) {
      if (!(++nn & 255)) yield;
      if (!fwd(e)) continue;
      const fs = misses(G, e).map((u) => G.fate(u)), lethal = fs.includes('lethal');
      e.lethal = lethal;
      if (!lethal) continue;
      const c = cruxOf(e);
      report.lethal.push({ edge: e.id, verb: cheapest(e.inner), crux: c });
      if (!on('Z4')) continue;
      if (!c) fail('Z4', 'a lethal ' + cheapest(e.inner) + ' that is not the crux');
      if (fs.some((f) => f !== 'lethal')) fail('Z4', 'a ' + cheapest(e.inner) + ' whose misses are not all lethal');
      // stakes in view (from the edge, looking down), and a patch to commit from
      if (e.from && e.to) {
        const drop = e.gap <= 0.05, mx = drop ? e.to.x : (e.from.x + e.to.x) / 2, mz = drop ? e.to.z : (e.from.z + e.to.z) / 2, u = G.under(mx, mz, e.from.y), l = Math.hypot(mx - e.from.x, mz - e.from.z) || 1;
        const at = [e.from.x + ((mx - e.from.x) / l) * 0.3, e.from.y + TU.eyeStand, e.from.z + ((mz - e.from.z) / l) * 0.3];
        const ly = (u.cell ? u.cell.y : G.wy) + 0.1, ux = (mx - e.from.x) / l, uz = (mz - e.from.z) / l;
        if (!u.abyss && ![0, 1, 2, 3].some((k) => (k === 0 || drop) && sees(W, at, [mx + ux * k, ly, mz + uz * k]))) fail('Z4', 'the fall under the ' + cheapest(e.inner) + ' is out of sight');
        if (!squareAt(G, e.from, 2)) fail('Z4', 'no 2 x 2 patch to commit from before the ' + cheapest(e.inner));
      }
    }
    // the misses the moves themselves give (templates): lethal only at a crux, and there every one of them
    if (on('Z4')) (inst.moves || []).forEach((m, k) => {
      const fs = (m.footprints || []).map((f) => G.under(f.x, f.z, f.y)).filter((u) => !u.inside).map((u) => G.fate(u)), crux = (inst.crux || []).some((cr) => cr.move === k);
      if (!crux && fs.includes('lethal')) fail('Z4', 'a ' + m.verb + ' (move ' + k + ') with a lethal miss that is not the crux');
      if (crux && inst.lethal && fs.length && !fs.every((f) => f === 'lethal')) fail('Z4', 'the ' + m.verb + ' crux (move ' + k + ') with a miss that does not kill');
    });
    // lethal edges on each way through (forward edges, so ways do not go round in circles), and how far apart
    const lethalSet = (e) => e.lethal;
    if (on('Z4') && inst.lethal !== undefined) {
      // (a crux made of several hand moves over the drop, a traverse out and up, counts once)
      const k = inst.lethal, adj = G.adj(), cap = k + 2, cid = (e) => isCrux.findIndex((f) => f(e)), bits = (m) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);
      const seen = new Set([pin + ':0:0']), st = [[pin, 0, 0]];
      let lo = Infinity, hi = -1;
      while (st.length) {
        if (!(++nn & 4095)) yield;
        const [u, n, c] = st.pop(), t = Math.min(cap, n + bits(c));
        if (pouts.includes(u)) { lo = Math.min(lo, t); hi = Math.max(hi, t); }
        for (const e of adj[u]) {
          if (!fwd(e)) continue;
          const i = e.lethal ? cid(e) : -1, m = e.lethal && i < 0 ? Math.min(cap, n + 1) : n, cc = i >= 0 ? c | (1 << Math.min(i, 3)) : c, s = e.b + ':' + m + ':' + cc;
          if (!seen.has(s)) { seen.add(s); st.push([e.b, m, cc]); }
        }
      }
      if (lo !== k || hi !== k) fail('Z4', 'lethal edges on a way through: ' + (lo === hi ? lo : lo + '..' + (hi >= cap ? '>' + (cap - 1) : hi)) + ', not ' + k);
      // (not back across a lethal edge the wrong way either)
      const deadly = new Set(G.edges.filter(lethalSet).flatMap((e) => [e.a + ',' + e.b, e.b + ',' + e.a]));
      for (const e of G.edges.filter(lethalSet)) {
        yield;
        const d = yield* G.timesG([e.b], (x) => deadly.has(x.a + ',' + x.b));
        const ce = cid(e);
        if (G.edges.some((o) => o.lethal && o.a !== e.a && d[o.a] < 45 && (ce < 0 || cid(o) !== ce))) { fail('Z4', 'two lethal edges less than 45 s apart'); break; }
      }
    }
    // Z5 catches: a fall that does not kill lands where the way back is short and safe; and no soft-locks
    if (on('Z5')) {
      const memo = new Map();
      for (const e of G.edges) {
        if (!(++nn & 127)) yield;
        if (!e.inner.length || !inner[e.a] || e.lethal || !(e.from && e.to) || e.kind !== 'move' || e.gap <= 0.05) continue;
        const u = G.under((e.from.x + e.to.x) / 2, (e.from.z + e.to.z) / 2, Math.max(e.from.y, e.to.y));
        if (G.fate(u) === 'lethal') continue;
        let land = u.cell ? [u.cell.pid] : [];
        if (u.water) { const s = G.nearWater((e.from.x + e.to.x) / 2, (e.from.z + e.to.z) / 2); if (s) { const d = G.swim([s], 6); for (const [kk] of d) for (const x of G.exitsAt(G.wcells.get(kk))) land.push(x.node); } }
        if (!land.length) continue;
        yield;
        const lk = land.slice().sort((x, y) => x - y).join(',');
        if (!memo.has(lk)) memo.set(lk, yield* G.timesG(land, lethalSet));
        const d = memo.get(lk), lim = cruxOf(e) ? Infinity : 60;
        if (!G.patches.some((p) => d[p.id] <= lim && tin[p.id] <= tin[e.a] + 1e-6)) { fail('Z5', 'a miss off the ' + cheapest(e.inner) + ' at ' + e.from.x.toFixed(1) + ',' + e.from.z.toFixed(1) + ' has no way back'); break; }
      }
      const back = reverse(G, ends);
      for (const p of G.patches) if (inner[p.id] && !back[p.id]) { fail('Z5', 'a soft-lock: a patch at ' + p.x.toFixed(1) + ',' + p.y.toFixed(1) + ',' + p.z.toFixed(1) + ' leads nowhere'); break; }
    }
    yield;
    // Z6 rests and pace
    const total = Math.min(...pouts.map((p) => tin[p]));
    report.time = total;
    for (const p of G.patches) { const c = inner[p.id] && square(G, p, 4); if (c) report.rests.push({ patch: p.id, x: c.x, y: c.y, z: c.z, t: tin[p.id] }); }
    if (on('Z6') && inst.spec) {
      if (inst.spec.rest !== false && !report.rests.some((r) => r.t >= total / 3 && r.t <= (total * 2) / 3)) fail('Z6', 'no rest between a third and two thirds of the way');
      const ts = report.rests.map((r) => r.t).concat([0, total]).filter((t) => t <= total).sort((a, b) => a - b);
      for (let k = 1; k < ts.length; k++) if (ts[k] - ts[k - 1] > 60) { fail('Z6', 'over 60 s without a rest'); break; }
      if (inst.spec.time && (total < inst.spec.time[0] || total > inst.spec.time[1])) fail('Z6', 'the zone takes ' + total.toFixed(0) + ' s, not ' + inst.spec.time.join('-'));
    }
    // Z7 water: from every miss into the sea, an exit within 6 m of swimming, in front; deep water under high edges;
    // no floor of the way under the sea
    if (on('Z7') && G.wy !== null) {
      for (const p of G.patches) if (inner[p.id] && p.y0 < G.wy + 0.5 && !p.cells.some((c) => c.y > G.wy + 0.5) && !(inst.exits || []).some((x) => p.cells.some((c) => inBox(c, x.a)))) { fail('Z7', 'a floor of the way under the sea (' + p.y0.toFixed(2) + ')'); break; }
      for (const e of G.edges) {
        if (!(++nn & 127)) yield;
        if (!e.inner.length || !inner[e.a] || e.kind !== 'move' || e.gap <= 0.05) continue;
        const mx = (e.from.x + e.to.x) / 2, mz = (e.from.z + e.to.z) / 2, u = G.under(mx, mz, Math.max(e.from.y, e.to.y));
        if (!u.water || u.h >= TU.waterFall) continue;
        // (ahead: for a move made on the way through; any way out within reach for one made back or across)
        const onward = fwd(e);
        if (u.h > 3.6 && u.floor > G.wy - 3) fail('Z7', 'shallow water (' + u.floor.toFixed(1) + ') under a fall of ' + u.h.toFixed(1));
        const s = G.nearWater(mx, mz);
        if (!s) continue;
        yield;
        const d = G.swim([s], 6), dx = e.to.x - e.from.x, dz = e.to.z - e.from.z, dl = Math.hypot(dx, dz) || 1;
        let near = false, ahead = false;
        for (const [kk] of d) for (const x of G.exitsAt(G.wcells.get(kk))) {
          near = true;
          const px = x.hold ? x.hold.x : x.cell.x, pz = x.hold ? x.hold.z : x.cell.z, l = Math.hypot(px - mx, pz - mz);
          if (l < 0.5 || (dx * (px - mx) + dz * (pz - mz)) / (dl * l) >= Math.cos(Math.PI / 3)) ahead = true;
        }
        if (!near) fail('Z7', 'no way out of the sea within 6 m under the ' + cheapest(e.inner) + ' at ' + mx.toFixed(1) + ',' + mz.toFixed(1));
        else if (!ahead && onward) fail('Z7', 'the way out from under the ' + cheapest(e.inner) + ' at ' + mx.toFixed(1) + ',' + mz.toFixed(1) + ' is behind');
      }
      for (const x of inst.exits || []) { report.exits.push(x); if (!x.mark) fail('Z7', 'a ' + x.kind + ' with nothing to see it by'); }
      const dry = G.reach([pin], false, ['Sw']), swims = G.edges.filter((e) => e.kind === 'swim' && inner[e.a] && e.inner.length && !dry[e.b]);
      if (swims.length && pouts.every((p) => !dry[p])) {
        if (swims.some((e) => e.swim < P.BANDS.Sw.easy[0] - 1 || e.swim > P.BANDS.Sw.hard[1])) fail('Z7', 'a swim that must be made is not 5-8 m');
      }
    }
    yield;
    // Z8 readability: the crux seen from the way in or a rest; nothing that looks like a move and is not one
    if (on('Z8')) {
      for (const cr of inst.crux || []) {
        const at = [cr.from[0], cr.from[1] + 0.5, cr.from[2]], from = [G.patches[pin], ...report.rests.map((r) => G.patches[r.patch])].map((p) => [p.x, p.y + TU.eyeStand, p.z]);
        if (!from.some((e) => sees(W, e, at))) fail('Z8', 'the ' + cr.verb + ' crux cannot be seen from the way in or a rest');
      }
      const linked = new Set(G.edges.filter((e) => e.outer.length).map((e) => e.a + ',' + e.b));
      for (const r of G.near) {
        if (!inner[r.c.pid] || linked.has(r.c.pid + ',' + r.d.pid)) continue;
        fail('Z8', 'a ' + (r.gap <= 1.2 ? 'lip ' + r.rise.toFixed(2) + ' up' : 'gap of ' + r.gap.toFixed(2)) + ' at ' + r.c.x.toFixed(1) + ',' + r.c.z.toFixed(1) + ' looks like a move and is not one'); break;
      }
    }
    // Z9 teach: the crux's verb done earlier on every way to it
    if (on('Z9')) for (const cr of inst.crux || []) {
      if (!SIGNATURE.includes(cr.verb) || (inst.taught || []).includes(cr.verb)) continue;
      const a = G.at(cr.from), f = cruxEdges(G, cr), r = G.reach([pin], false, null, (e) => !f(e) && ((e.inner.length === 1 && e.inner[0] === cr.verb) || (cr.verb === 'Ro' && ((e.kind === 'move' && e.gap <= 0.05 && e.rise <= -P.BANDS.Ro.easy[0]) || e.kind === 'swim'))));
      if (a >= 0 && r[a]) fail('Z9', 'the ' + cr.verb + ' crux is not taught on every way to it');
    }
    // Z10 budgets
    if (on('Z10')) {
      if (inst.boxes.length > 9000) fail('Z10', inst.boxes.length + ' boxes');
      for (const pc of inst.pieces || []) if (pc.reach > 26) fail('Z10', 'a piece reaches ' + pc.reach.toFixed(1) + ' m from its site');
      if (inst.genTime > 900) fail('Z10', 'generated in ' + inst.genTime + ' ms');
    }
    // Z11 landmark: the anchor's real boxes within 0.5 m of its solids, and each solid in one 16 m tile
    if (on('Z11') && inst.anchor) {
      const sol = inst.anchor.solids, near = (a, b) => a[0] >= b[0] - 0.5 && a[1] >= b[1] - 0.5 && a[2] >= b[2] - 0.5 && a[3] <= b[3] + 0.5 && a[4] <= b[4] + 0.5 && a[5] <= b[5] + 0.5;
      for (const a of inst.anchor.boxes) if (!sol.some((s) => near(a, s))) { fail('Z11', 'the anchor is not where its solids are'); break; }
      // (and each solid filled to within 0.5 m of each of its faces by what is built in it)
      for (const s of sol) {
        const U = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
        for (const a of inst.anchor.boxes) if (overlaps(a, s)) for (let k = 0; k < 3; k++) { U[k] = Math.min(U[k], Math.max(a[k], s[k])); U[k + 3] = Math.max(U[k + 3], Math.min(a[k + 3], s[k + 3])); }
        if (U.some((v, k) => Math.abs(v - s[k]) > 0.5)) { fail('Z11', 'a solid not filled by what is built in it'); break; }
      }
      for (const s of sol) if (Math.floor(s[0] / 16) !== Math.floor((s[3] - 1e-6) / 16) || Math.floor(s[2] / 16) !== Math.floor((s[5] - 1e-6) / 16)) { fail('Z11', 'a solid across a tile seam'); break; }
    }
    report.ok = !fails.length;
    report.stats = { patches: G.patches.length, holds: G.holds.length, edges: G.edges.length, ms: Date.now() - t0 };
    return report;
  }
  const inBox = (c, a) => c.x >= a[0] - 0.5 && c.x <= a[3] + 0.5 && c.z >= a[2] - 0.5 && c.z <= a[5] + 0.5 && c.y >= a[1] - 0.5 && c.y <= a[4] + 0.5;
  const overlaps = (a, b) => a[0] < b[3] && b[0] < a[3] && a[1] < b[4] && b[1] < a[4] && a[2] < b[5] && b[2] < a[5];
  // the nodes from which the given ones can be reached (inner)
  function reverse(G, ends) {
    const radj = Array.from({ length: G.n }, () => []);
    for (const e of G.edges) if (e.inner.length) radj[e.b].push(e.a);
    const seen = new Uint8Array(G.n), st = [...ends];
    for (const s of st) seen[s] = 1;
    while (st.length) for (const a of radj[st.pop()]) if (!seen[a]) { seen[a] = 1; st.push(a); }
    return seen;
  }

  PA.ZCheck = { world, worldG, Graph, check, checkG, ORDER, SIGNATURE, cheapest, atLeast };
})(typeof globalThis !== 'undefined' ? globalThis : this);
