// growth.js — street agents, lot subdivision, space-colonisation trees and cellular-automaton carving (M-D). Pure.
(function (root) {
  'use strict';
  const PA = root.PA;
  const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1], PITCH = 0.7;

  // street agents on a w × d grid of `cell` m; the quay is row z = 0 (a lane), mouths [{x}] the lanes inland from it.
  // ground(x, z) in metres gives stairs where a step rises > 0.5. Returns the lane grid (1 lane, 2 stairs), segments and agents.
  function streets(q, seed) {
    const r = new PA.RNG(PA.hashInt(seed, 0x5a1)), w = q.w, d = q.d, cell = q.cell || 2, G = new Uint8Array(w * d), own = new Int16Array(w * d).fill(-1);
    const pTurn = q.pTurn == null ? 0.15 : q.pTurn, pBranch = q.pBranch == null ? 0.12 : q.pBranch, maxA = q.maxAgents || 6, mergeR = Math.round((q.mergeR || 4) / cell);
    const ground = q.ground || (() => 0), inb = (x, z) => x >= 0 && z >= 0 && x < w && z < d;
    for (let x = 0; x < w; x++) { G[x] = 1; own[x] = -2; }
    const mouths = q.mouths || [{ x: r.int(2, Math.max(2, (w >> 1) - 2)) }, { x: r.int(Math.min(w - 3, (w >> 1) + 2), w - 3) }];
    const agents = mouths.map((m, i) => ({ id: i, x: m.x, z: 0, dir: 1, len: 0, run: 0, alive: true, path: [[m.x, 0]] }));
    let nA = agents.length;
    const segs = [], merges = [];
    const inland = () => { let n = 0; for (let c = w; c < w * d; c++) if (G[c]) n++; return n; };
    for (let guard = 0; guard < w * d * 4; guard++) {
      if (!agents.some((a) => a.alive)) {
        if (nA >= maxA || inland() >= (w * d) / 12) break;
        const lanes = []; for (let c = w; c < w * d; c++) if (G[c]) lanes.push(c);
        const c = lanes.length ? r.pick(lanes) : r.int(1, w - 2), x = c % w, z = (c / w) | 0, dir = r.pick([0, 1, 2]);
        agents.push({ id: nA++, x, z, dir, len: 0, run: 0, alive: true, path: [[x, z]] });
      }
      for (const a of agents) {
        if (!a.alive) continue;
        if (a.run >= 3 && r.chance(pTurn)) { const nd = (a.dir + r.sign() + 4) % 4; if (nd !== 3) { a.dir = nd; a.run = 0; } }
        if (a.run >= 4 && nA < maxA && r.chance(pBranch)) {
          let nd = (a.dir + r.sign() + 4) % 4;
          if (nd === 3) nd = (nd + 2) % 4;
          agents.push({ id: nA, x: a.x, z: a.z, dir: nd, len: 0, run: 0, alive: true, path: [[a.x, a.z]] });
          nA++;
        }
        const nx = a.x + DX[a.dir], nz = a.z + DZ[a.dir];
        if (!inb(nx, nz) || (a.dir === 3 && nz < 1)) { a.alive = false; continue; }
        if (G[nz * w + nx] && own[nz * w + nx] !== a.id) { step(a, nx, nz); merges.push([nx, nz]); a.alive = false; continue; }
        // a lane of another agent close ahead or beside: meet it rather than run alongside
        let hit = null;
        for (let k = 1; k <= mergeR && !hit; k++) {
          const fx = nx + DX[a.dir] * (k - 1), fz = nz + DZ[a.dir] * (k - 1);
          for (const s of [1, -1]) {
            const sx = fx + DX[(a.dir + s + 4) % 4], sz = fz + DZ[(a.dir + s + 4) % 4];
            if (inb(sx, sz) && G[sz * w + sx] && own[sz * w + sx] !== a.id && Math.abs(sz) > 0) { hit = [fx, fz, sx, sz]; break; }
          }
        }
        if (hit && r.chance(0.7)) {
          let x = a.x, z = a.z;
          while (x !== hit[0] || z !== hit[1]) { x += Math.sign(hit[0] - x); z += Math.sign(hit[1] - z); step(a, x, z); }
          merges.push([hit[2], hit[3]]);
          a.alive = false; continue;
        }
        if (hit) { a.dir = (a.dir + 2) % 4 === 3 ? (a.dir + 1) % 4 : a.dir; }
        step(a, nx, nz);
        if (a.len > (q.maxLen || w + d)) a.alive = false;
      }
    }
    function step(a, x, z) {
      const c = z * w + x, rise = Math.abs(ground(x * cell, z * cell) - ground(a.x * cell, a.z * cell));
      if (!G[c]) { G[c] = rise > 0.5 ? 2 : 1; own[c] = a.id; }
      segs.push({ x0: a.x, z0: a.z, x1: x, z1: z, stairs: rise > 0.5, agent: a.id });
      a.x = x; a.z = z; a.len++; a.run++; a.path.push([x, z]);
    }
    return { w, d, cell, grid: G, segs, merges, agents: agents.map((a) => ({ id: a.id, path: a.path })) };
  }

  // the blocks between lanes: 4-connected components of non-lane cells
  function blocks(S) {
    const { w, d, grid } = S, id = new Int32Array(w * d).fill(-1), out = [];
    for (let c = 0; c < w * d; c++) {
      if (grid[c] || id[c] >= 0) continue;
      const cells = [c], b = out.length;
      id[c] = b;
      for (let i = 0; i < cells.length; i++) {
        const x = cells[i] % w, z = (cells[i] / w) | 0;
        for (let k = 0; k < 4; k++) { const X = x + DX[k], Z = z + DZ[k], o = Z * w + X; if (X >= 0 && Z >= 0 && X < w && Z < d && !grid[o] && id[o] < 0) { id[o] = b; cells.push(o); } }
      }
      out.push(cells);
    }
    return { id, list: out };
  }

  // lot classes in metres (min and max of the short and the long side)
  const LOTS = { cottage: [4, 5, 4, 6], tenement: [6, 8, 10, 14], warehouse: [10, 14, 20, 24], tower: [6, 8, 6, 8], yard: [6, 6, 8, 8] };
  const MIX = { cottage: 1, tenement: 2, warehouse: 0.6, tower: 0.25, yard: 0.3 };

  // each block cut into maximal rectangles, each rectangle split recursively into lots of the weighted classes; scraps become yards or gaps
  function lots(S, q, seed) {
    const r = new PA.RNG(PA.hashInt(seed, 0x6b2)), { w, d, cell } = S, B = blocks(S), mix = Object.assign({}, MIX, q && q.mix), out = [], owner = new Int32Array(w * d).fill(-1);
    const span = (k) => LOTS[k].map((v) => Math.max(1, Math.round(v / cell)));
    const fits = (k, a, b) => { const s = span(k), lo = Math.min(a, b), hi = Math.max(a, b); return lo >= s[0] && hi >= s[2]; };
    const emit = (x, z, rw, rd, kind, blk) => { const id = out.length; out.push({ id, x, z, w: rw, d: rd, kind, block: blk, front: 0 }); for (let j = z; j < z + rd; j++) for (let i = x; i < x + rw; i++) owner[j * w + i] = id; };
    function split(x, z, rw, rd, blk) {
      const ks = Object.keys(mix).filter((k) => mix[k] > 0 && fits(k, rw, rd));
      if (!ks.length) { emit(x, z, rw, rd, Math.min(rw, rd) >= 2 ? 'yard' : 'gap', blk); return; }
      const k = r.weighted(ks.map((k) => [k, mix[k]])), s = span(k), lo = Math.min(rw, rd), hi = Math.max(rw, rd);
      if (lo <= s[1] && hi <= s[3]) { emit(x, z, rw, rd, k, blk); return; }
      const cutX = (rw >= rd) === hi > s[3], len = hi > s[3] ? r.int(s[2], s[3]) : r.int(s[0], s[1]), whole = cutX ? rw : rd;
      if (whole - len < 1) { emit(x, z, rw, rd, k, blk); return; }
      const at = r.chance(0.5) ? len : whole - len;
      if (cutX) { split(x, z, at, rd, blk); split(x + at, z, rw - at, rd, blk); } else { split(x, z, rw, at, blk); split(x, z + at, rw, rd - at, blk); }
    }
    B.list.forEach((cells, blk) => {
      const left = new Set(cells);
      while (left.size) {
        const R = largestRect(left, w);
        for (let j = R.z; j < R.z + R.d; j++) for (let i = R.x; i < R.x + R.w; i++) left.delete(j * w + i);
        split(R.x, R.z, R.w, R.d, blk);
      }
    });
    for (const L of out) for (let j = L.z; j < L.z + L.d; j++) for (let i = L.x; i < L.x + L.w; i++) for (let k = 0; k < 4; k++) { const X = i + DX[k], Z = j + DZ[k]; if (X >= 0 && Z >= 0 && X < w && Z < d && S.grid[Z * w + X]) L.front++; }
    return { lots: out, owner, blocks: B };
  }

  function largestRect(set, w) {
    let xs = 1e9, xe = -1, zs = 1e9, ze = -1;
    for (const c of set) { const x = c % w, z = (c / w) | 0; xs = Math.min(xs, x); xe = Math.max(xe, x); zs = Math.min(zs, z); ze = Math.max(ze, z); }
    const bw = xe - xs + 1, h = new Int32Array(bw);
    let best = { x: xs, z: zs, w: 1, d: 1, a: 0 };
    for (let z = zs; z <= ze; z++) {
      for (let i = 0; i < bw; i++) h[i] = set.has(z * w + xs + i) ? h[i] + 1 : 0;
      const st = [];
      for (let i = 0; i <= bw; i++) {
        const hi = i < bw ? h[i] : 0;
        let start = i;
        while (st.length && st[st.length - 1][1] >= hi) { const [s, sh] = st.pop(); const a = sh * (i - s); if (a > best.a) best = { x: xs + s, z: z - sh + 1, w: i - s, d: sh, a }; start = s; }
        st.push([start, hi]);
      }
    }
    return best;
  }

  // space colonisation toward attractors: route ones [{x, y, z, kind: 'bar' | 'rest'}] that must be reached, and crown ones scattered in an ellipsoid.
  // Returns nodes {x, y, z, p, kids, thick}, the bars (horizontal stubs every PITCH of rise on the way to each route attractor) and the rests (crotches).
  function colonize(q, seed) {
    const r = new PA.RNG(PA.hashInt(seed, 0x7c3)), step = q.step || 0.5, di = q.influence || 7, dk = q.kill || 1.0, pitch = q.pitch || PITCH;
    const route = (q.route || []).map((a) => ({ x: a.x, y: a.y, z: a.z, kind: a.kind || 'bar', route: true, hit: -1 }));
    const C = q.crown || { x: q.root.x, y: q.root.y + 9, z: q.root.z, rx: 5, ry: 4, rz: 5 };
    const att = route.slice();
    for (let i = 0, n = q.crownN == null ? 60 : q.crownN; i < n; i++) {
      let x, y, z;
      do { x = r.range(-1, 1); y = r.range(-1, 1); z = r.range(-1, 1); } while (x * x + y * y + z * z > 1);
      att.push({ x: C.x + x * C.rx, y: C.y + y * C.ry, z: C.z + z * C.rz, kind: 'crown', hit: -1 });
    }
    const nodes = [{ x: q.root.x, y: q.root.y, z: q.root.z, p: -1, kids: [], thick: 0 }];
    // the trunk rises straight until the crown or the lowest route attractor is within reach
    const lowest = Math.min(C.y - C.ry, ...route.map((a) => a.y));
    while (nodes[nodes.length - 1].y + step < lowest - di * 0.5) { const t = nodes[nodes.length - 1]; nodes.push({ x: t.x + r.range(-0.08, 0.08), y: t.y + step, z: t.z + r.range(-0.08, 0.08), p: nodes.length - 1, kids: [], thick: 0 }); t.kids.push(nodes.length - 1); }
    for (let it = 0; it < (q.iters || 220); it++) {
      const pull = new Map();
      for (const a of att) {
        if (a.hit >= 0) continue;
        let bi = -1, bd = di * di;
        for (let i = 0; i < nodes.length; i++) { const n = nodes[i], dd = (n.x - a.x) ** 2 + (n.y - a.y) ** 2 + (n.z - a.z) ** 2; if (dd < bd) { bd = dd; bi = i; } }
        if (bi < 0) continue;
        if (bd < dk * dk) { a.hit = bi; continue; }
        const n = nodes[bi], l = Math.sqrt(bd), v = pull.get(bi) || [0, 0, 0, 0], wgt = a.route ? 3 : 1;
        v[0] += (a.x - n.x) / l * wgt; v[1] += (a.y - n.y) / l * wgt; v[2] += (a.z - n.z) / l * wgt; v[3]++;
        pull.set(bi, v);
      }
      if (!pull.size) {
        // a route attractor out of every node's reach: grow the nearest node toward it
        const lost = route.find((a) => a.hit < 0);
        if (!lost) break;
        let bi = 0, bd = 1e18;
        for (let i = 0; i < nodes.length; i++) { const n = nodes[i], dd = (n.x - lost.x) ** 2 + (n.y - lost.y) ** 2 + (n.z - lost.z) ** 2; if (dd < bd) { bd = dd; bi = i; } }
        const n = nodes[bi], l = Math.sqrt(bd);
        pull.set(bi, [(lost.x - n.x) / l, (lost.y - n.y) / l, (lost.z - n.z) / l, 1]);
      }
      for (const [i, v] of pull) {
        const n = nodes[i], up = 0.25, gx = v[0] + r.range(-0.15, 0.15), gy = v[1] + up, gz = v[2] + r.range(-0.15, 0.15), l = Math.hypot(gx, gy, gz) || 1;
        const k = { x: n.x + gx / l * step, y: n.y + gy / l * step, z: n.z + gz / l * step, p: i, kids: [], thick: 0 };
        if (nodes.some((m) => (m.x - k.x) ** 2 + (m.y - k.y) ** 2 + (m.z - k.z) ** 2 < step * step * 0.2)) continue;
        n.kids.push(nodes.length); nodes.push(k);
      }
      if (route.every((a) => a.hit >= 0) && it > (q.minIters || 60)) break;
    }
    for (const a of route) if (a.hit < 0) { let bi = 0, bd = 1e18; for (let i = 0; i < nodes.length; i++) { const n = nodes[i], dd = (n.x - a.x) ** 2 + (n.y - a.y) ** 2 + (n.z - a.z) ** 2; if (dd < bd) { bd = dd; bi = i; } } if (bd < dk * dk * 1.0001) a.hit = bi; }
    for (let i = nodes.length - 1; i >= 0; i--) { const n = nodes[i]; n.thick = n.kids.length ? Math.sqrt(n.kids.reduce((s, k) => s + nodes[k].thick ** 2, 0)) : 0.06; }
    // bars: along the path from the root to each route attractor, one every `pitch` of rise, sideways off the limb
    const bars = [], rests = [], seen = new Set();
    for (const a of route) {
      if (a.hit < 0) continue;
      const path = [];
      for (let i = a.hit; i >= 0; i = nodes[i].p) path.unshift(i);
      let next = nodes[0].y + pitch;
      for (let j = 1; j < path.length; j++) {
        const n = nodes[path[j]], m = nodes[path[j - 1]];
        while (n.y >= next) {
          const t = (next - m.y) / Math.max(1e-6, n.y - m.y), x = m.x + (n.x - m.x) * t, z = m.z + (n.z - m.z) * t, key = path[j] + ':' + Math.round(next / pitch);
          if (!seen.has(key)) { seen.add(key); bars.push({ x, y: next, z, axis: Math.abs(n.x - m.x) > Math.abs(n.z - m.z) ? 'z' : 'x', len: 0.8 + Math.min(0.6, nodes[path[j]].thick), node: path[j] }); }
          next += pitch;
        }
      }
      if (a.kind === 'rest') rests.push({ x: nodes[a.hit].x, y: nodes[a.hit].y, z: nodes[a.hit].z, r: 1.2, node: a.hit, route: true });
    }
    for (let i = 0; i < nodes.length; i++) if (nodes[i].kids.length >= 2 && nodes[i].thick > 0.2 && !rests.some((s) => s.node === i)) rests.push({ x: nodes[i].x, y: nodes[i].y, z: nodes[i].z, r: Math.min(1.2, 0.4 + nodes[i].thick), node: i, route: false });
    return { nodes, bars, rests, route: route.map((a) => ({ x: a.x, y: a.y, z: a.z, kind: a.kind, node: a.hit })) };
  }

  // rifts by cellular automaton: ridged anisotropic noise seeds long fissures, a smoothing CA cleans them; keep: Map(cell -> 0 rock | 1 open) is held fixed
  function carveCA(q, seed) {
    const r = new PA.RNG(PA.hashInt(seed, 0x8d4)), w = q.w, h = q.h, N = new PA.Noise(PA.hashInt(seed, 0x8d5)), ang = q.angle == null ? r.range(0, Math.PI) : q.angle;
    const ca = Math.cos(ang), sa = Math.sin(ang), fu = q.along || 0.035, fv = q.across || 0.11, t = q.fill || 0.16;
    let G = new Uint8Array(w * h);
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      const u = (x * ca + z * sa) * fu, v = (-x * sa + z * ca) * fv, n = Math.abs(N.n2(u, v)) + 0.15 * N.n2(x * 0.3, z * 0.3);
      G[z * w + x] = n < t + r.range(-0.03, 0.03) ? 1 : 0;
    }
    const keep = q.keep || new Map();
    for (const [c, v] of keep) G[c] = v;
    for (let it = 0; it < (q.iters || 3); it++) {
      const H = new Uint8Array(w * h);
      for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
        let s = 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const X = x + i, Z = z + j; s += X < 0 || Z < 0 || X >= w || Z >= h ? 0 : G[Z * w + X]; }
        const c = z * w + x;
        H[c] = G[c] ? (s >= 3 ? 1 : 0) : (s >= 5 ? 1 : 0);
      }
      for (const [c, v] of keep) H[c] = v;
      G = H;
    }
    const comp = new Int32Array(w * h).fill(-1), rifts = [];
    for (let c = 0; c < w * h; c++) {
      if (!G[c] || comp[c] >= 0) continue;
      const cells = [c], k = rifts.length;
      comp[c] = k;
      for (let i = 0; i < cells.length; i++) { const x = cells[i] % w, z = (cells[i] / w) | 0; for (let d = 0; d < 4; d++) { const X = x + DX[d], Z = z + DZ[d], o = Z * w + X; if (X >= 0 && Z >= 0 && X < w && Z < h && G[o] && comp[o] < 0) { comp[o] = k; cells.push(o); } } }
      let umin = 1e9, umax = -1e9;
      for (const o of cells) { const u = (o % w) * ca + ((o / w) | 0) * sa; umin = Math.min(umin, u); umax = Math.max(umax, u); }
      const len = umax - umin + 1;
      rifts.push({ cells: cells.length, len, width: cells.length / len });
    }
    return { w, h, grid: G, comp, rifts, angle: ang };
  }

  PA.Growth = { streets, blocks, lots, colonize, carveCA, LOTS, MIX, PITCH };
})(typeof globalThis !== 'undefined' ? globalThis : this);
