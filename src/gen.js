// gen.js — procedural stretches of mountain. A route is grown link by link from moves the body can make,
// then the mountain is raised around it: wild rock and ruins near at hand, spires and mesas beyond. Every stretch
// after the first is grown into the same world as the ones already standing, from where the last one's way on ends.
// Pure.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, RNG } = PA;
  const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const DEEP = -420;

  function frame(S, dir) {
    const f = DIRS[dir], r = [-f[1], f[0]];
    const cx = (S.x0 + S.x1) / 2, cz = (S.z0 + S.z1) / 2;
    const hd = f[0] !== 0 ? (S.x1 - S.x0) / 2 : (S.z1 - S.z0) / 2;
    const hw = f[0] !== 0 ? (S.z1 - S.z0) / 2 : (S.x1 - S.x0) / 2;
    const ox = cx + f[0] * hd, oz = cz + f[1] * hd;
    return { f, r, hd, hw, ox, oz, y: S.y, dir, wx: (u, v) => ox + f[0] * u + r[0] * v, wz: (u, v) => oz + f[1] * u + r[1] * v };
  }
  const yawOf = (dir) => Math.atan2(-DIRS[dir][0], -DIRS[dir][1]);

  // how far a running jump carries, given the run-up available and the height change
  function jumpRange(runup, dh) {
    const T = PA.TUNE;
    const v = runup < 1.2 ? T.walkSpeed : lerp(T.walkSpeed, T.sprintSpeed, clamp((runup - 1.2) / 3.0, 0, 1));
    const disc = T.jumpV * T.jumpV - 2 * T.gravity * dh;
    if (disc < 0) return 0;
    return v * ((T.jumpV + Math.sqrt(disc)) / T.gravity);
  }

  class Gen {
    // opts: world (shared; omitted = a world of its own), origin {x,y,z}, heading 0..3, stitched (no door behind the start),
    // clears (the keep-clear volumes of the stretches already standing), group0 (first group id, unique per stretch)
    constructor(place, seed, opts) {
      opts = opts || {};
      this.place = place; this.seed = seed; this.rng = new RNG(seed);
      this.W = opts.world || new PA.World(); this.shared = !!opts.world; this.n0 = this.W.boxes.length;
      this.h = opts.heading || 0; this.O = opts.origin || { x: 0, y: 0, z: 0 }; this.stitched = !!opts.stitched; this.turn = opts.turn || 0;
      this.clear = (opts.clears || []).slice(); this.c0 = this.clear.length;
      this.lanterns = []; this.gates = []; this.hints = []; this.props = []; this.pieces = []; this.wilds = [];
      this.expect = []; this.route = []; this.pending = []; this.group = opts.group0 || 0; this.lamp = null;
    }
    R(d) { return (d + this.h) % 4; }

    mark() {
      return { b: this.W.boxes.length, c: this.clear.length, l: this.lanterns.length, h: this.hints.length, e: this.expect.length, pr: this.props.length, w: this.wilds.length, p: this.pending.length, gr: this.group, gt: this.gates.length };
    }
    rollback(m) {
      this.W.truncate(m.b); this.clear.length = m.c; this.lanterns.length = m.l; this.hints.length = m.h; this.props.length = m.pr; this.wilds.length = m.w;
      this.expect.length = m.e; this.pending.length = m.p; this.group = m.gr; this.gates.length = m.gt;
    }

    B(F, u0, u1, v0, v1, y0, y1, o) {
      const xa = F.wx(u0, v0), xb = F.wx(u1, v1), za = F.wz(u0, v0), zb = F.wz(u1, v1);
      return this.W.add(Math.min(xa, xb), F.y + y0, Math.min(za, zb), Math.max(xa, xb), F.y + y1, Math.max(za, zb),
        Object.assign({ group: this.group, tint: this.rng.range(-1, 1) }, o));
    }
    C(F, u0, u1, v0, v1, y0, y1) {
      const xa = F.wx(u0, v0), xb = F.wx(u1, v1), za = F.wz(u0, v0), zb = F.wz(u1, v1);
      this.clear.push({ x0: Math.min(xa, xb), y0: F.y + y0, z0: Math.min(za, zb), x1: Math.max(xa, xb), y1: F.y + y1, z1: Math.max(za, zb), owner: this.group });
    }
    stance(F, u0, u1, v0, v1, y, o) {
      const th = (o && o.th) || this.rng.range(0.45, 0.85);
      const b = this.B(F, u0, u1, v0, v1, y - th, y, { kind: 'plat' });
      this.C(F, u0, u1, v0, v1, y + 0.05, y + 3.0);
      this.clear[this.clear.length - 1].head = b;
      this.pending.push(b);
      return { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, y: F.y + y, group: this.group, box: b };
    }
    topStance(b) { return { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, y: b.y1, group: this.group, box: b }; }

    // New geometry may touch the stance it departs from (and reach into the air right above it), nothing else.
    valid(m, S) {
      const W = this.W, tmp = [], E = 0.012;
      const own = (o) => o === S.box || (o.group === S.group && (o.stem || o.kind === 'trim' || o.kind === 'post'));
      for (let i = m.b; i < W.boxes.length; i++) {
        const b = W.boxes[i];
        if (!b.solid) continue;
        W.query(b.x0 + E, b.y0 + E, b.z0 + E, b.x1 - E, b.y1 - E, b.z1 - E, tmp);
        for (const o of tmp) if (o.i < m.b && !own(o) && !o.scenery) return false;
        for (let j = 0; j < m.c; j++) {
          const c = this.clear[j];
          if (c.head === S.box) continue;
          if (b.x1 > c.x0 && b.x0 < c.x1 && b.y1 > c.y0 && b.y0 < c.y1 && b.z1 > c.z0 && b.z0 < c.z1) return false;
        }
      }
      for (let j = m.c; j < this.clear.length; j++) {
        const c = this.clear[j];
        W.query(c.x0, c.y0, c.z0, c.x1, c.y1, c.z1, tmp);
        for (const o of tmp) if (o.i < m.b && !own(o) && !o.scenery) return false;
      }
      return true;
    }

    free(x0, y0, z0, x1, y1, z1, ownGroup, margin, overScenery) {
      const W = this.W, tmp = this._t || (this._t = []), g = margin || 0;
      W.query(x0 - g, y0, z0 - g, x1 + g, y1, z1 + g, tmp);
      for (const o of tmp) if (o.group !== ownGroup && !(overScenery && o.scenery)) return false;
      for (const c of this.clear) if (x1 + g > c.x0 && x0 - g < c.x1 && y1 > c.y0 && y0 < c.y1 && z1 + g > c.z0 && z0 - g < c.z1) return false;
      return true;
    }

    // slabs stand on a column of rock into the deep where there is room; stair treads stand on their own, full width
    support(b) {
      const r = this.rng, w = b.x1 - b.x0, d = b.z1 - b.z0;
      // the slab is the top of its own rock where there is room below; failing that, of a narrower column
      const tries = b.step ? [[0, 0], [0.14, 0.14]] : [[0, 0], [w * r.range(0.05, 0.12), d * r.range(0.05, 0.12)], [w * r.range(0.2, 0.32), d * r.range(0.2, 0.32)], [w * 0.4, d * 0.4]];
      for (const [ix, iz] of tries) {
        const x0 = b.x0 + ix, x1 = b.x1 - ix, z0 = b.z0 + iz, z1 = b.z1 - iz;
        if (x1 - x0 < 0.3 || z1 - z0 < 0.3) continue;
        if (!this.free(x0, DEEP, z0, x1, b.y0 - 0.01, z1, b.group, 0.05, true)) continue;
        const stem = this.W.add(x0, DEEP, z0, x1, b.y0, z1, { kind: 'wall', group: b.group, tint: r.range(-1, 1), stem: true, road: b.road });
        if (!b.step && ix > 0.25 && iz > 0.25 && w > 1.6 && d > 1.6) this.W.add(b.x0 + ix * 0.5, b.y0 - 0.5, b.z0 + iz * 0.5, b.x1 - ix * 0.5, b.y0, b.z1 - iz * 0.5, { kind: 'trim', group: b.group, tint: r.range(-1, 1), noLedge: true });
        // the top of the column is rock like any other: things to hold that nobody put there
        if (!b.step) this.wilds.push({ b: stem, faces: [0, 1, 2, 3], y0: b.y0 - 5, y1: b.y0 - 0.55, dens: 0.16, D: b.D || 3 });
        return;
      }
      // nothing below has room: a knuckle of rock hangs under the slab instead
      this.props.push({ type: 'keel', x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, y: b.y0, depth: r.range(1.6, 3.6), group: b.group });
    }

    // holds that lead wherever they lead: scattered over faces, kept clear of every hold and lip that means something
    scatter(w) {
      const r = this.rng, W = this.W, tmp = this._st || (this._st = []), b = w.b, D = w.D === undefined ? 4 : w.D;
      if (b.dead) return;
      for (const s of w.faces) {
        const alongZ = s < 2, sg = s % 2 === 0 ? 1 : -1;
        const lo = alongZ ? b.z0 : b.x0, hi = alongZ ? b.z1 : b.x1;
        const e = s === 0 ? b.x1 : s === 1 ? b.x0 : s === 2 ? b.z1 : b.z0;
        const ya = Math.max(w.y0, b.y0 + 0.3), yb = Math.min(w.y1, b.y1 - 0.45);
        if (yb - ya < 0.25 || hi - lo < 0.7) continue;
        const n = Math.round((hi - lo) * (yb - ya) * w.dens * r.range(0.6, 1.4));
        for (let k = 0; k < n; k++) {
          const x = r.next(), cls = x < clamp(0.9 - 0.08 * D, 0.2, 0.8) ? 2 : x < 0.9 ? 1 : 0;
          const wl = r.chance(0.12) ? r.range(0.6, 1.6) : r.chance(0.45) ? r.range(0.25, 0.6) : r.range(0.08, 0.25);
          if (hi - lo - 0.4 < wl) continue;
          const t = r.range(lo + 0.2 + wl / 2, hi - 0.2 - wl / 2), y = r.range(ya, yb);
          const dep = this.depthOf(cls), th = cls === 0 ? 0.05 : r.range(0.06, 0.12);
          const n1 = e + sg * dep;
          const hx0 = alongZ ? Math.min(e, n1) : t - wl / 2, hx1 = alongZ ? Math.max(e, n1) : t + wl / 2;
          const hz0 = alongZ ? t - wl / 2 : Math.min(e, n1), hz1 = alongZ ? t + wl / 2 : Math.max(e, n1);
          let ok = true;
          for (const o of W.query(hx0 - 0.32, y - th - 0.35, hz0 - 0.32, hx1 + 0.32, y + 0.4, hz1 + 0.32, tmp)) if (o !== b) { ok = false; break; }
          if (!ok) continue;
          for (const c of this.clear) if (c.owner !== b.group && hx1 + 0.05 > c.x0 && hx0 - 0.05 < c.x1 && y + 0.05 > c.y0 && y - th - 0.05 < c.y1 && hz1 + 0.05 > c.z0 && hz0 - 0.05 < c.z1) { ok = false; break; }
          if (!ok) continue;
          const h = W.add(hx0, y - th, hz0, hx1, y, hz1, { thin: true, kind: 'hold', cls, wild: true, group: b.group, tint: r.range(-1, 1), road: b.road, scenery: !!b.scenery, piece: b.piece });
          if (b.piece) b.piece.boxes.push(h);
        }
      }
    }

    pickCls(D) {
      const pFull = clamp(1.05 - 0.13 * D, 0.12, 1), pTips = clamp(0.085 * D - 0.25, 0, 0.5);
      const x = this.rng.next();
      return x < pFull ? 2 : x < pFull + pTips ? 0 : 1;
    }
    depthOf(cls) { const r = this.rng; return cls === 2 ? r.range(0.1, 0.14) : cls === 1 ? r.range(0.05, 0.072) : r.range(0.024, 0.031); }

    // a hold or ledge strip on a wall face at local u = uf, facing -f
    hold(F, uf, v, y, w, cls, grips) {
      const dep = this.depthOf(cls), th = cls === 0 ? 0.05 : this.rng.range(0.07, 0.11);
      this.B(F, uf - dep, uf, v - w / 2, v + w / 2, y - th, y, { thin: true, kind: 'hold', cls });
      const g = { x: F.wx(uf - dep, v), y: F.y + y, z: F.wz(uf - dep, v), cls, w };
      this.expect.push(g);
      if (grips) grips.push(g);
      return g;
    }

    lantern(S, road, F) {
      if (road === 'hidden') return;
      const r = this.rng;
      const cx = r.chance(0.5) ? S.x0 + 0.22 : S.x1 - 0.22, cz = r.chance(0.5) ? S.z0 + 0.22 : S.z1 - 0.22;
      if (this.W.blocked(cx - 0.1, S.y + 0.05, cz - 0.1, cx + 0.1, S.y + 1.5, cz + 0.1)) return;
      const h = r.range(1.0, 1.5);
      this.W.add(cx - 0.05, S.y, cz - 0.05, cx + 0.05, S.y + h, cz + 0.05, { kind: 'post', group: S.group, noLedge: true, thin: true });
      this.lanterns.push({ x: cx, y: S.y + h + 0.14, z: cz, road });
    }

    // which face of a box looks along (nx, nz): 0 +x, 1 -x, 2 +z, 3 -z
    faceOf(nx, nz) { return nx > 0.5 ? 0 : nx < -0.5 ? 1 : nz > 0.5 ? 2 : 3; }

    // ----------------------------------------------------------------- links
    L_gap(S, dir, D, o) {
      const F = frame(S, dir), r = this.rng;
      o = o || {};
      const dh = o.dh !== undefined ? o.dh : r.range(-0.9, 0.55);
      const range = jumpRange(F.hd * 2 - 0.7, dh);
      const gmax = range * 0.76 - 0.15;
      const g = o.g !== undefined ? o.g : clamp(r.range(1.4 + 0.16 * D, 2.1 + 0.2 * D), 1.2, Math.max(1.2, gmax));
      const nd = o.nd || clamp(r.range(3.0, 5.2) - D * 0.12, 2.4, 5.2), nw = o.nw || clamp(r.range(2.6, 4.6) - D * 0.16, 1.7, 5);
      const dv = o.dv !== undefined ? o.dv : r.range(-1, 1) * Math.min(1.3, (F.hw + nw / 2) * 0.45);
      const N = this.stance(F, g, g + nd, dv - nw / 2, dv + nw / 2, dh);
      this.C(F, -0.3, g + 0.3, Math.max(Math.min(-F.hw, dv - nw / 2), -2.6), Math.min(Math.max(F.hw, dv + nw / 2), 2.6), Math.min(0, dh) + 0.15, Math.max(0, dh) + 3.3);
      return { S: N, dir, type: o.type || 'gap', g, dh, dv };
    }

    L_fork(S, dir, D) {
      const r = this.rng;
      return this.L_gap(S, dir, D, { dh: r.range(-0.3, 0.4), nd: r.range(6, 7), nw: r.range(6.4, 7.4), dv: 0, type: 'gap' });
    }

    L_catchgap(S, dir, D) {
      const F = frame(S, dir), r = this.rng;
      if (F.hd * 2 < 4.6) return null;
      const dh = r.range(-0.3, 0.3);
      const range = jumpRange(F.hd * 2 - 0.7, dh);
      const res = this.L_gap(S, dir, D, { dh, g: range * r.range(0.84, 0.9), dv: r.range(-0.4, 0.4), nd: r.range(3.6, 5), nw: r.range(3, 4.4), type: 'catchgap' });
      this.hints.push({ x: F.ox, y: S.y + 1, z: F.oz, r: 4, id: 'catch' });
      return res;
    }

    L_drop(S, dir, D) {
      const r = this.rng;
      const dh = -clamp(r.range(2.6, 4.0) + D * 0.3, 2.6, 7.0);
      const res = this.L_gap(S, dir, D, { dh, g: r.range(0.7, 2.0), nd: r.range(3.4, 5), nw: r.range(3.2, 4.6), type: 'drop' });
      if (dh < -3.4) { const F = frame(S, dir); this.hints.push({ x: F.ox, y: S.y + 1, z: F.oz, r: 3.5, id: 'roll' }); }
      return res;
    }

    L_pillars(S, dir, D) {
      const F = frame(S, dir), r = this.rng;
      const k = r.int(2, D > 4 ? 4 : 3);
      let u = 0, v = r.range(-0.5, 0.5) * F.hw, y = 0;
      const pts = [];
      for (let i = 0; i < k; i++) {
        const lim = jumpRange(i === 0 ? F.hd * 2 - 0.7 : 0.6, 0.4) * 0.72 - 0.2;
        const g = clamp(r.range(1.15, 1.6 + 0.09 * D), 1.0, lim), s = clamp(r.range(1.0, 1.45) - 0.04 * D, 0.75, 1.45);
        v = clamp(v + r.range(-0.8, 0.8), -3, 3); y += r.range(-0.25, 0.4); u += g;
        const b = this.B(F, u, u + s, v - s / 2, v + s / 2, y - r.range(0.6, 2.4), y, { kind: 'plat' });
        this.pending.push(b);
        this.C(F, u - 0.15, u + s + 0.15, v - s / 2 - 0.15, v + s / 2 + 0.15, y + 0.05, y + 3);
        pts.push({ x: F.wx(u + s / 2, v), y: F.y + y, z: F.wz(u + s / 2, v) });
        u += s;
      }
      const lim = jumpRange(0.6, 0.4) * 0.72 - 0.2;
      const g = clamp(r.range(1.2, 1.7 + 0.08 * D), 1.1, lim), nd = r.range(3, 4.4), nw = r.range(2.8, 4.2);
      v = clamp(v + r.range(-0.6, 0.6), -3, 3); y += r.range(-0.2, 0.4);
      const N = this.stance(F, u + g, u + g + nd, v - nw / 2, v + nw / 2, y);
      this.C(F, -0.3, u + g + 0.3, -3.4, 3.4, Math.min(0, y) + 0.5, Math.max(0, y) + 3.3);
      return { S: N, dir, type: 'pillars', pts };
    }

    L_stairs(S, dir, D, o) {
      const F = frame(S, dir), r = this.rng;
      const k = (o && o.k) || r.int(4, 8), du = r.range(0.55, 0.75), dy = r.range(0.26, 0.34);
      const w = Math.min(clamp(r.range(1.8, 3), 1.4, 3), F.hw * 2), vc = r.range(-1, 1) * Math.max(0, F.hw - w / 2);
      const miss = !(o && o.whole) && D >= 2.5 && k >= 6 ? r.int(2, k - 3) : -9;
      for (let i = 0; i < k; i++) {
        if (i === miss || i === miss + 1) continue;
        this.pending.push(this.B(F, i * du, (i + 1) * du, vc - w / 2, vc + w / 2, (i + 1) * dy - 0.28, (i + 1) * dy, { kind: 'plat', step: true }));
      }
      const nd = (o && o.nd) || r.range(3, 4.6), nw = Math.max(w, (o && o.nw) || r.range(2.8, 4.2));
      const N = this.stance(F, k * du, k * du + nd, vc - nw / 2, vc + nw / 2, k * dy);
      this.C(F, 0, k * du, vc - w / 2, vc + w / 2, 0.2, k * dy + 3.1);
      return { S: N, dir, type: 'stairs', v: vc };
    }

    L_wall(S, dir, D, o) {
      const F = frame(S, dir), r = this.rng, holds = !!(o && o.holds);
      const Ww = Math.max(r.range(4.5, 8), F.hw * 1.5), Tt = r.range(3.6, 6.5);
      let H = clamp(r.range(3.3, 4.6) + D * r.range(0.4, 0.85), 3.3, 11.5);
      const vc = r.range(-1, 1) * Math.max(0, Ww / 2 - F.hw) * 0.8;
      const lo = Math.max(vc - Ww / 2 + 0.6, -F.hw + 0.45), hi = Math.min(vc + Ww / 2 - 0.6, F.hw - 0.45);
      if (hi < lo) return null;
      const lo2 = vc - Ww / 2 + 0.5, hi2 = vc + Ww / 2 - 0.5;
      let vp = r.range(lo, hi), y = D >= 3 && r.chance(0.35) ? r.range(2.35, 2.7) : r.range(1.86, 2.06);
      const grips = [];
      let sinceRest = 0, first = true, lastW = 0;
      while (y < H - 0.42) {
        if (!first) vp = clamp(vp + r.range(-1, 1) * (holds ? 0.55 : 0.5), lo2, hi2);
        if (!first && y - sinceRest > 3.4 + Math.max(0, D - 5) * 0.9 && y < H - 1.9) {
          // a shelf to stand on
          const sw = r.range(1.2, 1.7);
          const b = this.B(F, -0.38, 0, vp - sw / 2, vp + sw / 2, y - 0.16, y, { kind: 'plat', shelf: true });
          const g = { x: F.wx(-0.38, vp), y: F.y + y, z: F.wz(-0.38, vp), cls: 2, w: sw, shelf: true };
          this.expect.push(g); grips.push(g);
          sinceRest = y; y += r.range(1.6, 1.95);
          first = false;
          continue;
        }
        const cls = this.pickCls(D), two = holds && r.chance(clamp(0.05 * D - 0.1, 0, 0.3));
        const wl = holds ? (two ? r.range(0.06, 0.08) : r.range(0.15, 0.32)) : r.range(0.75, 2.2);
        this.hold(F, 0, vp, y, wl, two ? Math.max(cls, 1) : cls, grips);
        if (holds && r.chance(0.35)) {
          const ve = clamp(vp + r.sign() * r.range(0.4, 0.75), lo2, hi2);
          const ye = y - r.range(0.15, 0.25), we = r.range(0.12, 0.25), xe = F.wx(0, ve), ze = F.wz(0, ve);
          // a side hold never sits where it would close up the room over a hold that matters
          const crowd = grips.some((g) => Math.abs(g.y - F.y - ye) < 0.45 && Math.hypot(g.x - xe, g.z - ze) < (g.w || 0.3) / 2 + we / 2 + 0.3);
          if (Math.abs(ve - vp) > wl / 2 + 0.3 && !crowd) this.hold(F, 0, ve, ye, we, this.pickCls(D));
        }
        first = false; lastW = wl;
        y += r.range(0.5, 0.69);
      }
      H = grips[grips.length - 1].y - F.y + r.range(0.5, 0.66);
      if (grips[grips.length - 1].shelf) H = grips[grips.length - 1].y - F.y + r.range(1.7, 2.0);
      const tower = this.B(F, 0, Tt, vc - Ww / 2, vc + Ww / 2, DEEP - F.y, H, { kind: 'wall' });
      this.C(F, 0, Tt, vc - Ww / 2, vc + Ww / 2, H + 0.05, H + 3);
      this.clear[this.clear.length - 1].head = tower;
      this.C(F, -0.95, 0, vc - Ww / 2, vc + Ww / 2, 0.15, H + 2.6);
      this.wilds.push({ b: tower, faces: [0, 1, 2, 3], y0: F.y - 3, y1: F.y + H, dens: 0.2, D });
      this.hints.push({ x: F.ox, y: S.y + 1, z: F.oz, r: 3.2, id: holds ? 'holds' : 'grip' });
      return { S: this.topStance(tower), dir, type: holds ? 'holds' : 'wall', grips, H, topV: grips[grips.length - 1] };
    }
    L_holds(S, dir, D) { return this.L_wall(S, dir, D, { holds: true }); }

    L_dyno(S, dir, D) {
      const F = frame(S, dir), r = this.rng;
      const Ww = Math.max(r.range(4.5, 7), F.hw * 1.5), Tt = r.range(3.6, 6);
      const vc = r.range(-1, 1) * Math.max(0, Ww / 2 - F.hw) * 0.8;
      const lo = Math.max(vc - Ww / 2 + 0.8, -F.hw + 0.5), hi = Math.min(vc + Ww / 2 - 0.8, F.hw - 0.5);
      if (hi < lo) return null;
      const vp = r.range(lo, hi), grips = [];
      let y = r.range(1.9, 2.05);
      this.hold(F, 0, vp, y, r.range(0.5, 0.7), 2, grips);
      const dg = clamp(r.range(1.35, 1.6) + (D - 6) * 0.08, 1.35, 1.9);
      y += dg;
      const g2 = this.hold(F, 0, vp + r.range(-0.25, 0.25), y, r.range(0.8, 1.1), 2, grips);
      g2.dyno = true;
      if (r.chance(0.6)) { y += r.range(0.5, 0.65); this.hold(F, 0, vp + r.range(-0.4, 0.4), y, r.range(0.2, 0.4), this.pickCls(D), grips); }
      const H = y + r.range(0.5, 0.64);
      const tower = this.B(F, 0, Tt, vc - Ww / 2, vc + Ww / 2, DEEP - F.y, H, { kind: 'wall' });
      this.C(F, 0, Tt, vc - Ww / 2, vc + Ww / 2, H + 0.05, H + 3);
      this.clear[this.clear.length - 1].head = tower;
      this.C(F, -0.95, 0, vc - Ww / 2, vc + Ww / 2, 0.15, H + 2.6);
      this.wilds.push({ b: tower, faces: [0, 1, 2, 3], y0: F.y - 3, y1: F.y + H, dens: 0.14, D });
      this.hints.push({ x: F.ox, y: S.y + 1, z: F.oz, r: 3.2, id: 'throw' });
      return { S: this.topStance(tower), dir, type: 'dyno', grips, H };
    }

    L_kick(S, dir, D) {
      const F = frame(S, dir), r = this.rng;
      const hard = D >= 5 && F.hd * 2 >= 3;
      const Hk = hard ? r.range(3.2, 3.55) : r.range(2.7, 3.02);
      const Ww = Math.max(F.hw * 2, r.range(3, 5)), Tt = r.range(3, 5);
      const tower = this.B(F, 0, Tt, -Ww / 2, Ww / 2, DEEP - F.y, Hk, { kind: 'wall' });
      this.C(F, 0, Tt, -Ww / 2, Ww / 2, Hk + 0.05, Hk + 3);
      this.clear[this.clear.length - 1].head = tower;
      this.C(F, -1.0, 0, -Ww / 2, Ww / 2, 0.15, Hk + 2.6);
      const front = this.faceOf(-F.f[0], -F.f[1]);
      this.wilds.push({ b: tower, faces: [0, 1, 2, 3].filter((k) => k !== front), y0: F.y - 3, y1: F.y + Hk, dens: 0.18, D });
      this.hints.push({ x: F.ox, y: S.y + 1, z: F.oz, r: 3.5, id: hard ? 'kick' : 'leap' });
      return { S: this.topStance(tower), dir, type: 'kick', H: Hk, hard };
    }

    L_side(S, dir, D, kind) {
      const F = frame(S, dir), r = this.rng, side = r.sign();
      if (F.hw < 0.9) return null;
      const Tt = r.range(3, 6);
      const G = kind === 'wallrun' ? clamp(r.range(4.0, 4.8) + D * 0.17, 4.0, 6.2) : clamp(r.range(3.4, 5.0) + D * 0.42, 3.4, 8.5);
      const dh = kind === 'wallrun' ? r.range(-0.7, 0.1) : r.range(-0.6, 0.25);
      const top = r.range(4.2, 9.5);
      const va = side > 0 ? F.hw : -F.hw - Tt, vb = side > 0 ? F.hw + Tt : -F.hw;
      const wallB = this.B(F, -2.4, G + 2.6, va, vb, DEEP - F.y, top, { kind: 'wall' });
      const nd = r.range(3, 4.4), nw = clamp(r.range(2.4, 3.6), 1.8, 4);
      const N = this.stance(F, G, G + nd, side > 0 ? F.hw - nw : -F.hw, side > 0 ? F.hw : -F.hw + nw, dh);
      const face = side * F.hw, segs = [];
      let hL = 0;
      if (kind === 'traverse') {
        hL = r.range(1.93, 2.05);
        let u = -1.1;
        while (u < G + 0.85) {
          let len = r.range(1.3, 3.2);
          if (u + len > G + 1.15 || G + 1.15 - (u + len) < 0.8) len = G + 1.15 - u;
          segs.push({ u0: u, u1: u + len, cls: this.pickCls(D) });
          u += len + (D < 2.5 ? 0 : r.range(0.2, 0.25 + 0.06 * D));
        }
        const foot = D < 5 || r.chance(0.3);
        // keep the whole crossing inside what one tank of grip pays for: grip per metre by class, plus each break
        const per = [0.1, 0.056, 0.031];
        const cost = () => segs.reduce((a, g) => a + (g.u1 - g.u0) * per[g.cls], 0) * (foot ? 0.45 : 1) + (segs.length - 1) * 0.1;
        const budget = 0.4 + 0.026 * D;
        for (let n = 0; n < 12 && cost() > budget; n++) {
          let w = null;
          for (const g of segs) if (g.cls < 2 && (!w || g.cls < w.cls || (g.cls === w.cls && g.u1 - g.u0 > w.u1 - w.u0))) w = g;
          if (!w) break;
          w.cls++;
        }
        for (const g of segs) {
          const dep = this.depthOf(g.cls);
          this.B(F, g.u0, g.u1, face - side * dep, face, hL - (g.cls === 0 ? 0.05 : 0.09), hL, { thin: true, kind: 'hold', cls: g.cls });
          this.expect.push({ x: F.wx((g.u0 + g.u1) / 2, face - side * dep), y: F.y + hL, z: F.wz((g.u0 + g.u1) / 2, face - side * dep), cls: g.cls });
        }
        if (foot) this.B(F, -1.1, G + 1.15, face - side * 0.06, face, hL - 1.47, hL - 1.41, { thin: true, kind: 'hold', cls: 1 });
        this.hints.push({ x: F.ox, y: S.y + 1, z: F.oz, r: 3, id: 'shuffle' });
      } else this.hints.push({ x: F.wx(-1.5, 0), y: S.y + 1, z: F.wz(-1.5, 0), r: 3.5, id: 'wallrun' });
      this.C(F, -0.4, G + 0.4, side > 0 ? F.hw - 1.3 : -F.hw, side > 0 ? F.hw : -F.hw + 1.3, Math.min(0, dh) - 0.5, 3.3);
      const inner = this.faceOf(-side * F.r[0], -side * F.r[1]);
      this.wilds.push({ b: wallB, faces: [0, 1, 2, 3].filter((k) => kind === 'traverse' || k !== inner), y0: F.y + dh - 3, y1: F.y + top, dens: 0.14, D });
      return { S: N, dir, type: kind, side, G, dh, hL, segs, face };
    }
    L_traverse(S, dir, D) { return this.L_side(S, dir, D, 'traverse'); }
    L_wallrun(S, dir, D) { return this.L_side(S, dir, D, 'wallrun'); }

    L_beam(S, dir, D) {
      const F = frame(S, dir), r = this.rng;
      const Lb = clamp(r.range(4, 6.5) + D * 0.3, 4, 10), wb = clamp(r.range(0.5, 0.7) - D * 0.035, 0.3, 0.7);
      const vb = r.range(-0.6, 0.6) * Math.max(0, F.hw - wb);
      let dh = 0;
      if (D >= 3.5 && r.chance(0.5)) {
        const a = r.range(0.35, 0.5) * Lb, g = clamp(r.range(1.2, 1.7), 1.2, jumpRange(a - 0.4, 0.3) * 0.7);
        dh = r.range(-0.3, 0.3);
        this.B(F, 0, a, vb - wb / 2, vb + wb / 2, -0.4, 0, { kind: 'beam' });
        this.B(F, a + g, Lb, vb - wb / 2, vb + wb / 2, dh - 0.4, dh, { kind: 'beam' });
      } else this.B(F, 0, Lb, vb - wb / 2, vb + wb / 2, -0.4, 0, { kind: 'beam' });
      const nd = r.range(3, 4.4), nw = r.range(2.6, 4);
      const N = this.stance(F, Lb, Lb + nd, vb - nw / 2, vb + nw / 2, dh);
      this.C(F, 0, Lb, vb - 1.2, vb + 1.2, Math.min(0, dh) + 0.1, 3.2);
      return { S: N, dir, type: 'beam', vb, Lb };
    }

    L_monkey(S, dir, D) {
      const F = frame(S, dir), r = this.rng;
      const wide = D < 5 ? 0.14 : D < 7.6 ? 0.075 : 0.03;
      const G = clamp(r.range(3.4, 4.4) + D * 0.4, 3.4, wide > 0.1 ? 8.5 : wide > 0.05 ? 6.2 : 4.2);
      const yb = r.range(2.06, 2.17), vb = r.range(-0.5, 0.5) * F.hw;
      this.B(F, -0.7, G + 0.7, vb - wide / 2, vb + wide / 2, yb - 0.09, yb, { thin: true, kind: 'bar' });
      const dh = r.range(-0.5, 0), nd = r.range(3, 4.2), nw = r.range(2.6, 3.8);
      for (const [u, foot] of [[-0.62, 0], [G + 0.62, dh]]) this.props.push({ type: 'aframe', x: F.wx(u, vb), z: F.wz(u, vb), y: F.y + yb, foot: F.y + foot, ax: F.r[0], az: F.r[1], fx: F.f[0], fz: F.f[1], dir: u < 0 ? 1 : -1, rope: wide < 0.05 });
      const N = this.stance(F, G, G + nd, vb - nw / 2, vb + nw / 2, dh);
      this.C(F, -0.4, G + 0.4, vb - 1, vb + 1, Math.min(0, dh) - 0.4, 3.2);
      this.expect.push({ x: F.wx(G / 2, vb - wide / 2), y: F.y + yb, z: F.wz(G / 2, vb - wide / 2), cls: wide > 0.1 ? 2 : wide > 0.05 ? 1 : 0 });
      this.hints.push({ x: F.ox, y: S.y + 1, z: F.oz, r: 3, id: 'bar' });
      return { S: N, dir, type: 'monkey', vb, yb, G, dh };
    }

    L_duct(S, dir, D) {
      const F = frame(S, dir), r = this.rng;
      const Ld = r.range(2, 3.6), hw2 = r.range(1.6, 2.4), tot = 1.5 + Ld + r.range(3, 4);
      const N = this.stance(F, 0, tot, -hw2, hw2, 0);
      const vo = r.range(-0.5, 0.5) * (hw2 - 0.9), ht = r.range(4.4, 6.5);
      this.B(F, 1.5, 1.5 + Ld, -hw2, vo - 0.62, 0, ht, { kind: 'wall' });
      this.B(F, 1.5, 1.5 + Ld, vo + 0.62, hw2, 0, ht, { kind: 'wall' });
      this.B(F, 1.5, 1.5 + Ld, vo - 0.62, vo + 0.62, 1.15, ht, { kind: 'wall' });
      // depart from the far part of the slab
      const xa = F.wx(1.5 + Ld, -hw2), xb = F.wx(tot, hw2), za = F.wz(1.5 + Ld, -hw2), zb = F.wz(tot, hw2);
      const far = { x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: Math.min(za, zb), z1: Math.max(za, zb), y: N.y, group: N.group, box: N.box };
      this.hints.push({ x: F.wx(0.3, vo), y: S.y + 1, z: F.wz(0.3, vo), r: 2.6, id: 'crouch' });
      return { S: far, dir, type: 'duct', vo, Ld };
    }

    // ------------------------------------------------------------ assembly
    step(S, dir, D, weights, dirs, road, forceType) {
      const r = this.rng;
      for (let a = 0; a < 9; a++) {
        const m = this.mark();
        this.group++;
        const type = forceType && a < 3 ? forceType : a < 6 ? r.weighted(weights) : a < 8 ? 'gap' : 'stairs';
        const d = a === 0 ? dir : r.pick(dirs);
        const fn = this['L_' + type];
        const res = fn ? fn.call(this, S, d, D) : null;
        if (res && this.valid(m, S)) {
          for (let i = m.b; i < this.W.boxes.length; i++) { this.W.boxes[i].road = road; this.W.boxes[i].D = D; }
          this.settle(m);
          res.from = S; res.road = road; res.D = D;
          this.route.push(res);
          this.lantern(res.S, road);
          return res;
        }
        this.rollback(m);
      }
      return null;
    }

    eligible(D, road) {
      const src = this.place.links, out = [];
      const minD = { holds: 1.5, traverse: 0.8, wallrun: 1.2, monkey: 1.8, kick: 3, dyno: 6, catchgap: 3 };
      const maxD = { stairs: 6.5, wall: 8.5 };
      for (const k in src) {
        if (minD[k] !== undefined && D < minD[k]) continue;
        if (maxD[k] !== undefined && D > maxD[k]) continue;
        out.push([k, src[k]]);
      }
      if (!out.length) out.push(['gap', 1]);
      return out;
    }

    road(S, n, d0, d1, road, mainDir, sideDirs, opts) {
      const r = this.rng;
      opts = opts || {};
      let dir = mainDir, last = '', stances = [S];
      for (let i = 0; i < n; i++) {
        const D = clamp(lerp(d0, d1, n > 1 ? i / (n - 1) : 0) + r.range(-0.35, 0.35), 0, 10);
        let weights = this.eligible(D, road).map(([k, w]) => [k, k === last ? w * 0.25 : w]);
        let force = opts.intro && opts.intro[i] ? opts.intro[i] : null;
        if (opts.first && i === 0) force = opts.first;
        // heading: mostly onward, sometimes turning
        const dirs = [mainDir].concat(sideDirs);
        if (i > 0 && r.chance(0.3)) dir = r.pick(dirs); else if (r.chance(0.5)) dir = mainDir;
        if (opts.forkAt === i) { dir = mainDir; force = 'fork'; }
        if (i > 0 && opts.forkAt === i - 1) dir = mainDir;
        const res = this.step(S, dir, D, weights, dirs, road, force);
        if (!res) return null;
        if (opts.forkAt === i + 1 || opts.forkAt2 === i + 1) res.S.fork = true;
        S = res.S; dir = res.dir; last = res.type;
        stances.push(S);
      }
      // the door
      const dest = opts.to;
      for (let a = 0; a < 8; a++) {
        const m = this.mark();
        this.group++;
        const d = a === 0 ? dir : r.pick([mainDir].concat(sideDirs));
        const g = this.gate(S, d, road, dest);
        if (g && this.valid(m, S)) {
          for (let i = m.b; i < this.W.boxes.length; i++) this.W.boxes[i].road = road;
          this.settle(m);
          this.route.push({ type: 'gate', from: S, S: g.S, dir: d, road, gate: g.gate });
          stances.push(g.S);
          return stances;
        }
        this.rollback(m);
      }
      return null;
    }

    // supports for what was just placed, then whatever the rock offers besides
    settle(m) {
      for (let i = m.p; i < this.pending.length; i++) this.support(this.pending[i]);
      this.pending.length = m.p;
      for (let i = m.w; i < this.wilds.length; i++) this.scatter(this.wilds[i]);
      this.wilds.length = m.w;
    }

    // the way on: a stone arch at the end of a long landing. Past it, room is kept for the next stretch to begin.
    gate(S, dir, road, dest) {
      const F = frame(S, dir), r = this.rng;
      const g = clamp(r.range(1.2, 1.9), 1.2, jumpRange(F.hd * 2 - 0.7, 0.2) * 0.7);
      const N = this.stance(F, g, g + 6.2, -2.7, 2.7, 0.2, { th: 1.1 });
      const ua = g + 4.5, y0 = 0.2;
      this.B(F, ua, ua + 0.5, -1.6, -1.1, y0, y0 + 3.5, { kind: 'gate', noLedge: true });
      this.B(F, ua, ua + 0.5, 1.1, 1.6, y0, y0 + 3.5, { kind: 'gate', noLedge: true });
      this.B(F, ua - 0.1, ua + 0.6, -1.85, 1.85, y0 + 3.5, y0 + 4.1, { kind: 'gate', noLedge: true });
      this.C(F, -0.3, g + 0.3, -2.5, 2.5, 0.1, 3.4);
      this.C(F, ua - 0.4, ua + 0.9, -1.1, 1.1, y0 + 4.2, y0 + 30);
      if (dest) this.C(F, g + 6.2, g + 6.2 + 8.6, -4.5, 4.5, y0 - 1.6, y0 + 4.6);
      const gate = {
        x: F.wx(ua + 0.25, 0), y: F.y + y0, z: F.wz(ua + 0.25, 0), dir, fx: F.f[0], fz: F.f[1], hw: 1.1, h: 3.5, dest, road,
        next: { x: F.wx(g + 10.6, 0), y: F.y + y0, z: F.wz(g + 10.6, 0), heading: dir },
        beacon: { x: F.wx(ua + 0.25, 0), y: F.y + y0 + 4.1, z: F.wz(ua + 0.25, 0) },
      };
      this.gates.push(gate);
      for (const sv of [-1, 1]) {
        this.lanterns.push({ x: F.wx(ua - 0.25, sv * 1.35), y: F.y + y0 + 2.2, z: F.wz(ua - 0.25, sv * 1.35), road, gate: true });
        if (road !== 'hidden') this.props.push({ type: 'flags', ax: F.wx(ua + 0.25, sv * 1.85), ay: F.y + y0 + 4.1, az: F.wz(ua + 0.25, sv * 1.85), bx: F.wx(g + 0.5, sv * 2.55), by: F.y + y0 + 0.25, bz: F.wz(g + 0.5, sv * 2.55), sag: 0.5, road });
      }
      return { S: N, gate };
    }

    start() {
      const W = this.W, O = this.O, f = DIRS[this.h], rr = [-f[1], f[0]];
      const F = { f, r: rr, y: O.y, wx: (u, v) => O.x + f[0] * u + rr[0] * v, wz: (u, v) => O.z + f[1] * u + rr[1] * v };
      this.group++;
      const m = this.mark();
      const b = this.B(F, -4.4, 3.6, -3.8, 3.8, -1.3, 0, { kind: 'plat', tint: 0, road: 'low' });
      this.clear.push({ x0: b.x0, y0: O.y + 0.05, z0: b.z0, x1: b.x1, y1: O.y + 4.5, z1: b.z1, owner: this.group, head: b });
      if (!this.stitched) {
        // the first stretch begins at a door in the gorge wall
        const o = { kind: 'gate', noLedge: true, tint: 0 };
        this.B(F, -4.1, -3.6, -1.6, -1.1, 0, 3.5, o); this.B(F, -4.1, -3.6, 1.1, 1.6, 0, 3.5, o);
        this.B(F, -4.2, -3.5, -1.85, 1.85, 3.5, 4.1, o);
        this.B(F, -4.0, -3.78, -1.1, 1.1, 0, 3.5, { kind: 'door', noLedge: true, tint: 0 });
        const back = this.B(F, -12, -4.2, -9, 9, DEEP - O.y, r0(this.rng, 9, 16), { kind: 'wall', noLedge: false });
        this.wilds.push({ b: back, faces: [0, 1, 2, 3], y0: O.y - 2, y1: O.y + 16, dens: 0.12, D: 1 });
      }
      this.pending.push(b);
      this.settle(m);
      this.spawn = { x: F.wx(-1.8, 0), y: O.y + 0.02, z: F.wz(-1.8, 0), yaw: yawOf(this.h) };
      return this.topStance(b);
    }

    build() {
      const P = this.place, r = this.rng;
      const S0 = this.start();
      if (P.final) return this.buildSummit(S0);
      const R = (d) => this.R(d + this.turn);
      const hiSide = r.chance(0.5) ? 1 : 3, hidSide = hiSide === 1 ? 3 : 1;
      const low = this.road(S0, P.low.n, P.diff[0], P.diff[1], 'low', R(0), [R(1), R(3)],
        { to: P.low.to, intro: P.intro, forkAt: P.high ? P.high.at - 1 : -1, forkAt2: P.hidden ? P.hidden.at : -1 });
      if (!low) return null;
      if (P.high) {
        const from = low[P.high.at];
        const d0 = Math.min(10, lerp(P.diff[0], P.diff[1], 0.5) + P.high.plus);
        const hi = this.road(from, P.high.n, d0, Math.min(10, P.diff[1] + P.high.plus), 'high', R(hiSide), [R(0)], { to: P.high.to, first: r.chance(0.5) ? 'holds' : 'wall' });
        if (!hi) return null;
      }
      if (P.hidden) {
        const from = low[P.hidden.at];
        const D = Math.min(10, P.diff[1] + P.hidden.plus);
        const first = P.hidden.lock === 'drop' ? 'hdrop' : P.hidden.lock;
        const hid = this.road(from, P.hidden.n, D, D, 'hidden', R(hidSide), [R(0), R(2)], { to: P.hidden.to, first });
        if (!hid) return null;
      }
      this.cull();
      this.scenery();
      return this.finish();
    }

    // the unlit way down: a small landing far below the lip
    L_hdrop(S, dir, D) {
      const r = this.rng;
      return this.L_gap(S, dir, D, { dh: -r.range(5.4, 6.4), g: 0.45, nd: 3.4, nw: 3.4, dv: 0, type: 'hdrop' });
    }

    buildSummit(S0) {
      let S = S0;
      const d = this.R(this.turn);
      for (let i = 0; i < 3; i++) {
        this.group++;
        const m = this.mark();
        const res = this.L_stairs(S, d, 0, { k: 9, whole: true, nd: 4.5, nw: 4 });
        for (let k = m.b; k < this.W.boxes.length; k++) this.W.boxes[k].road = 'low';
        this.settle(m);
        this.route.push(Object.assign(res, { from: S, road: 'low' }));
        this.lantern(res.S, 'low');
        S = res.S;
      }
      this.group++;
      const m = this.mark();
      const F = frame(S, d);
      const dais = this.stance(F, 0, 11, -5.5, 5.5, 0.3, { th: 1.6 });
      this.settle(m);
      // a cairn of dressed stone with a fire bowl on four posts
      const cx = F.wx(6.5, 0), cz = F.wz(6.5, 0), y = dais.y, W = this.W, o = { kind: 'gate', group: this.group, noLedge: true, tint: 0 };
      W.add(cx - 1.1, y, cz - 1.1, cx + 1.1, y + 0.5, cz + 1.1, o);
      W.add(cx - 0.7, y + 0.5, cz - 0.7, cx + 0.7, y + 1.0, cz + 0.7, o);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) W.add(cx + sx * 0.62 - 0.06, y + 1.0, cz + sz * 0.62 - 0.06, cx + sx * 0.62 + 0.06, y + 3.4, cz + sz * 0.62 + 0.06, o);
      W.add(cx - 0.85, y + 3.4, cz - 0.85, cx + 0.85, y + 3.7, cz + 0.85, o);
      this.lamp = { x: cx, y: y + 2.2, z: cz };
      this.gates.push({ x: cx, y, z: cz, dir: d, fx: F.f[0], fz: F.f[1], hw: 2.3, h: 4, dest: null, road: 'lamp', lamp: true });
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.props.push({ type: 'flags', ax: cx, ay: y + 3.7, az: cz, bx: cx + sx * 5, by: y + 0.3, bz: cz + sz * 5, sag: 0.4, road: 'low' });
      this.cull();
      this.scenery();
      return this.finish();
    }

    // ------------------------------------------------------------ the mountain around the route
    // rock of other stretches that this route now runs through gives way to it
    cull() {
      this.culled = [];
      if (!this.shared) return;
      const W = this.W, tmp = [], hit = new Set();
      const look = (x0, y0, z0, x1, y1, z1) => { for (const o of W.query(x0, y0, z0, x1, y1, z1, tmp)) if (o.scenery && o.piece && o.i < this.n0) hit.add(o.piece); };
      for (let i = this.n0; i < W.boxes.length; i++) { const b = W.boxes[i]; if (!b.dead) look(b.x0 - 0.6, b.y0, b.z0 - 0.6, b.x1 + 0.6, b.y1 + 0.6, b.z1 + 0.6); }
      for (let j = this.c0; j < this.clear.length; j++) { const c = this.clear[j]; look(c.x0 - 0.5, c.y0 - 0.5, c.z0 - 0.5, c.x1 + 0.5, c.y1, c.z1 + 0.5); }
      for (const p of hit) { W.removeBoxes(p.boxes); p.alive = false; }
      this.culled = [...hit];
    }

    piece(kind) { this.group++; const p = { id: this.pieces.length, kind, group: this.group, boxes: [], props: [], alive: true }; this.pieces.push(p); return p; }
    P(p, x0, y0, z0, x1, y1, z1, o) {
      const b = this.W.add(x0, y0, z0, x1, y1, z1, Object.assign({ group: p.group, tint: this.rng.range(-1, 1), scenery: true, piece: p, kind: 'far' }, o));
      p.boxes.push(b);
      return b;
    }
    // a box on a piece if it has room (margin m from anything not of the piece)
    tryP(p, x0, y0, z0, x1, y1, z1, m, o) { return this.free(x0, y0, z0, x1, y1, z1, p.group, m) ? this.P(p, x0, y0, z0, x1, y1, z1, o) : null; }

    scenery() {
      const W = this.W, r = this.rng.fork('land'), L = this.place.look;
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = this.O.y, y1 = this.O.y;
      for (let i = this.n0; i < W.boxes.length; i++) { const b = W.boxes[i]; if (b.dead) continue; x0 = Math.min(x0, b.x0); x1 = Math.max(x1, b.x1); z0 = Math.min(z0, b.z0); z1 = Math.max(z1, b.z1); }
      for (const l of this.route) { y0 = Math.min(y0, l.S.y); y1 = Math.max(y1, l.S.y); }
      this.bounds = { x0, x1, z0, z1, y0, y1 };
      this.nearRock(r, L);
      this.farField(r, L);
      this.travelers(r);
    }

    // rock and ruin within a jump or two of the route: tops to stand on, edges and holds that go nowhere in particular
    nearRock(r, L) {
      const P = this.place, D0 = (P.diff[0] + P.diff[1]) / 2;
      for (const l of this.route) {
        const S = l.S;
        if (!S || l.type === 'gate') continue;
        const n = r.int(0, 3);
        for (let k = 0; k < n; k++) {
          const a = r.range(0, Math.PI * 2), d = r.range(3.5, 12);
          const cx = (S.x0 + S.x1) / 2 + Math.cos(a) * d, cz = (S.z0 + S.z1) / 2 + Math.sin(a) * d;
          const w = r.range(1.6, 6.5), dd = r.range(1.6, 6.5), top = S.y + r.range(-7, 4.5);
          const bx0 = cx - w / 2, bx1 = cx + w / 2, bz0 = cz - dd / 2, bz1 = cz + dd / 2;
          if (!this.free(bx0, DEEP, bz0, bx1, top + 2.6, bz1, -1, 0.7)) continue;
          const ruin = r.chance((L.ruins || 0) * 0.3);
          const p = this.piece(ruin ? 'ruin' : 'rock');
          const main = this.P(p, bx0, DEEP, bz0, bx1, top, bz1, { kind: ruin ? 'ruin' : 'wall', wild: true });
          if (!ruin && r.chance(0.4)) {
            const ix = w * r.range(0.15, 0.35), iz = dd * r.range(0.15, 0.35), ox = r.range(-1, 1) * ix * 0.5, oz = r.range(-1, 1) * iz * 0.5;
            const b2 = this.tryP(p, bx0 + ix + ox, top, bz0 + iz + oz, bx1 - ix + ox, top + r.range(0.8, 2.6), bz1 - iz + oz, 0.7, { kind: 'wall', wild: true });
            if (b2) this.scatter({ b: b2, faces: [0, 1, 2, 3], y0: top, y1: b2.y1, dens: 0.2, D: D0 });
          }
          if (r.chance(0.6)) this.band(p, main, r.int(0, 3), top - r.range(1.2, 5), r);
          if (ruin) this.merlons(p, main, r);
          this.scatter({ b: main, faces: [0, 1, 2, 3], y0: top - 7, y1: top, dens: 0.22, D: D0 });
          if (!ruin && L.vegN > 0 && w > 2.2 && dd > 2.2 && r.chance(L.vegN * 0.5)) p.props.push({ type: 'tree', x: cx + r.range(-0.25, 0.25) * w, y: top, z: cz + r.range(-0.25, 0.25) * dd, s: r.range(0.5, 1.0), veg: L.veg });
        }
      }
    }

    // a natural ledge running along one face
    band(p, b, s, y, r) {
      const alongZ = s < 2, sg = s % 2 === 0 ? 1 : -1, e = s === 0 ? b.x1 : s === 1 ? b.x0 : s === 2 ? b.z1 : b.z0;
      const lo = alongZ ? b.z0 : b.x0, hi = alongZ ? b.z1 : b.x1, len = (hi - lo) * r.range(0.4, 0.95), t0 = lo + r.range(0, hi - lo - len);
      const dep = r.range(0.12, 0.42), th = r.range(0.15, 0.4), n0 = Math.min(e, e + sg * dep), n1 = Math.max(e, e + sg * dep);
      if (y - th < b.y0 + 0.5 || len < 0.6) return null;
      return alongZ ? this.tryP(p, n0, y - th, t0, n1, y, t0 + len, 0.35, { kind: 'band' }) : this.tryP(p, t0, y - th, n0, t0 + len, y, n1, 0.35, { kind: 'band' });
    }

    // the broken teeth along the top of an old wall
    merlons(p, b, r) {
      const y = b.y1, mw = r.range(0.45, 0.7), gap = r.range(0.45, 0.8);
      for (const [ax, az, len, alongX] of [[b.x0, b.z0, b.x1 - b.x0, true], [b.x0, b.z1 - mw, b.x1 - b.x0, true], [b.x0, b.z0, b.z1 - b.z0, false], [b.x1 - mw, b.z0, b.z1 - b.z0, false]]) {
        for (let t = 0.05; t + mw < len - 0.05; t += mw + gap) {
          if (r.chance(0.3)) continue;
          const h = r.range(0.35, 0.8);
          if (alongX) this.tryP(p, ax + t, y, az, ax + t + mw, y + h, az + mw, 0.3, { kind: 'ruin' });
          else this.tryP(p, ax, y, az + t, ax + mw, y + h, az + t + mw, 0.3, { kind: 'ruin' });
        }
      }
    }

    // spires, mesas and ridges beyond reach, with what grows and stands on them
    farField(r, L) {
      const B = this.bounds, G = 30, RR = 150, mid = (B.y0 + B.y1) / 2, tops = [];
      let falls = L.falls || 0;
      for (let gx = Math.floor((B.x0 - RR) / G); gx <= Math.ceil((B.x1 + RR) / G); gx++) for (let gz = Math.floor((B.z0 - RR) / G); gz <= Math.ceil((B.z1 + RR) / G); gz++) {
        if (r.chance(0.35)) continue;
        // a broad massif, a long ridge, or a tor standing on its own
        const roll = r.next(), form = roll < 0.35 ? 'massif' : roll < 0.62 ? 'ridge' : 'tor';
        let w, d, tall, top;
        if (form === 'massif') { w = r.range(18, 36); d = r.range(18, 36); tall = r.chance(0.6); top = tall ? B.y1 + r.range(4, 45) : B.y0 - r.range(4, 40); }
        else if (form === 'ridge') { const lg = r.range(26, 48), th = r.range(7, 12); if (r.chance(0.5)) { w = lg; d = th; } else { w = th; d = lg; } tall = r.chance(0.5); top = tall ? B.y1 + r.range(2, 30) : B.y0 - r.range(2, 30); }
        else { w = r.range(10, 19); d = r.range(10, 19); tall = r.chance(0.5); top = tall ? B.y1 + r.range(2, Math.min(34, w * 2.2)) : B.y0 - r.range(4, 50); }
        const cx = gx * G + r.range(-9, 9), cz = gz * G + r.range(-9, 9);
        const bx0 = cx - w / 2, bx1 = cx + w / 2, bz0 = cz - d / 2, bz1 = cz + d / 2;
        if (!this.free(bx0, DEEP, bz0, bx1, top + 4, bz1, -1, 4)) continue;
        const p = this.piece(form);
        const main = this.P(p, bx0, DEEP, bz0, bx1, top, bz1, { kind: 'far', form });
        // a ridge's crest is broken into teeth
        if (form === 'ridge') {
          const alongX = w > d, len = alongX ? w : d, n = r.int(3, 6);
          let t = r.range(0, 3);
          for (let k = 0; k < n && t < len - 3; k++) {
            const sl = r.range(4, 11), h = r.range(1.5, 12), ins = r.range(0.6, 2.2);
            const a0 = t, a1 = Math.min(len - 0.5, t + sl);
            if (alongX) this.tryP(p, bx0 + a0, top, bz0 + ins, bx0 + a1, top + h, bz1 - ins, 2, { kind: 'far', form });
            else this.tryP(p, bx0 + ins, top, bz0 + a0, bx1 - ins, top + h, bz0 + a1, 2, { kind: 'far', form });
            t = a1 + r.range(-2, 2);
          }
          continue;
        }
        // shoulders: lower benches stepping out from the flanks, so the rock widens toward its roots
        for (let k = form === 'massif' ? r.int(2, 5) : r.int(0, 3); k > 0; k--) {
          const s = r.int(0, 3), out = form === 'massif' ? r.range(5, 14) : r.range(3, 10), yb = top - r.range(form === 'massif' ? 3 : 12, 70), f0 = r.range(0, 0.5), f1 = r.range(0.5, 1);
          if (s < 2) { const xa = s === 0 ? bx1 : bx0 - out, xb = s === 0 ? bx1 + out : bx0; this.tryP(p, xa, DEEP, bz0 + d * f0, xb, yb, bz0 + d * f1, 3, { kind: 'far' }); }
          else { const za = s === 2 ? bz1 : bz0 - out, zb = s === 2 ? bz1 + out : bz0; this.tryP(p, bx0 + w * f0, DEEP, za, bx0 + w * f1, yb, zb, 3, { kind: 'far' }); }
        }
        let ty = top, tx0 = bx0, tx1 = bx1, tz0 = bz0, tz1 = bz1;
        if (tall && r.chance(0.4)) {
          const ins = Math.min(w, d) * r.range(0.15, 0.32), h2 = r.range(3, 12);
          if (this.tryP(p, bx0 + ins, top, bz0 + ins, bx1 - ins, top + h2, bz1 - ins, 3, { kind: 'far' })) { ty = top + h2; tx0 += ins; tx1 -= ins; tz0 += ins; tz1 -= ins; }
        }
        const near = Math.abs(ty - mid) < 60;
        let ruinBox = null;
        if (r.chance((L.ruins || 0) * (near ? 0.25 : 0.08))) ruinBox = this.ruinOn(p, r, tx0, tx1, tz0, tz1, ty);
        const area = (tx1 - tx0) * (tz1 - tz0), nt = L.vegN > 0 ? Math.round(L.vegN * area / 26 * r.range(0.4, 1.2)) : 0;
        for (let k = 0; k < Math.min(nt, 14); k++) {
          const x = r.range(tx0 + 0.8, tx1 - 0.8), z = r.range(tz0 + 0.8, tz1 - 0.8);
          if (ruinBox && x > ruinBox.x0 - 1 && x < ruinBox.x1 + 1 && z > ruinBox.z0 - 1 && z < ruinBox.z1 + 1) continue;
          p.props.push({ type: 'tree', x, y: ty, z, s: r.range(0.7, 1.6), veg: L.veg });
        }
        if (falls > 0 && near && ty > B.y0 && r.chance(0.35)) {
          const s = r.int(0, 3), alongZ = s < 2, e = s === 0 ? bx1 : s === 1 ? bx0 : s === 2 ? bz1 : bz0, sg = s % 2 === 0 ? 1 : -1;
          const t = alongZ ? r.range(bz0 + 1.5, bz1 - 1.5) : r.range(bx0 + 1.5, bx1 - 1.5);
          p.props.push({ type: 'fall', x: alongZ ? e + sg * 0.08 : t, z: alongZ ? t : e + sg * 0.08, nx: alongZ ? sg : 0, nz: alongZ ? 0 : sg, y1: top - 0.1, y0: B.y0 - 90, w: r.range(1.2, 4) });
          falls--;
        }
        if (near && !ruinBox && r.chance(0.1)) {
          const x = r.range(tx0 + 1.2, tx1 - 1.2), z = r.range(tz0 + 1.2, tz1 - 1.2), a = r.range(0, Math.PI * 2);
          p.props.push({ type: 'camp', x, y: ty, z });
          p.props.push({ type: 'traveler', pose: 'sit', x: x + Math.cos(a) * 0.95, y: ty, z: z + Math.sin(a) * 0.95, yaw: Math.atan2(Math.cos(a), Math.sin(a)), seed: r.int(0, 1e6), music: r.chance(0.5) });
        }
        if (tall && near) tops.push({ p, x0: tx0, x1: tx1, z0: tz0, z1: tz1, y: ty, cx, cz });
      }
      // rope bridges and prayer flags between neighbours of about the same height
      for (let i = 0; i < tops.length; i++) for (let j = i + 1; j < tops.length; j++) {
        const a = tops[i], b = tops[j], dist = Math.hypot(a.cx - b.cx, a.cz - b.cz);
        if (dist < 16 || dist > 52 || Math.abs(a.y - b.y) > 10) continue;
        const ax = clamp(b.cx, a.x0 + 0.5, a.x1 - 0.5), az = clamp(b.cz, a.z0 + 0.5, a.z1 - 0.5), bx = clamp(a.cx, b.x0 + 0.5, b.x1 - 0.5), bz = clamp(a.cz, b.z0 + 0.5, b.z1 - 0.5);
        const len = Math.hypot(ax - bx, az - bz), sag = len * r.range(0.06, 0.12);
        let ok = len > 8;
        for (let k = 1; k < 8 && ok; k++) {
          const u = k / 8, x = lerp(ax, bx, u), z = lerp(az, bz, u), y = lerp(a.y, b.y, u) - sag * 4 * u * (1 - u);
          if (!this.free(x - 0.8, y - 1, z - 0.8, x + 0.8, y + 2.2, z + 0.8, a.p.group, 0) && !this.free(x - 0.8, y - 1, z - 0.8, x + 0.8, y + 2.2, z + 0.8, b.p.group, 0)) ok = false;
        }
        if (!ok) continue;
        const ends = { ax, ay: a.y, az, bx, by: b.y, bz, sag, other: b.p };
        if (r.chance(0.3)) {
          a.p.props.push(Object.assign({ type: 'bridge' }, ends));
          if (r.chance(0.45)) a.p.props.push(Object.assign({ type: 'traveler', pose: 'walk', seed: r.int(0, 1e6), speed: r.range(0.5, 0.8) }, ends));
        } else if (r.chance((L.flags || 0) * 0.25)) a.p.props.push(Object.assign({ type: 'flags' }, ends, { ay: a.y + 3, by: b.y + 3 }));
      }
    }

    // what is left of a lookout on a top: a tower, a stretch of wall, now and then an arch
    ruinOn(p, r, x0, x1, z0, z1, y) {
      const tw = r.range(2.6, Math.min(6, (x1 - x0) * 0.6)), td = r.range(2.6, Math.min(6, (z1 - z0) * 0.6));
      if (x1 - x0 < tw + 1 || z1 - z0 < td + 1) return null;
      const tx = r.range(x0 + 0.5, x1 - tw - 0.5), tz = r.range(z0 + 0.5, z1 - td - 0.5), th = r.range(2.5, 8);
      const t = this.tryP(p, tx, y, tz, tx + tw, y + th, tz + td, 0.5, { kind: 'ruin' });
      if (!t) return null;
      this.merlons(p, t, r);
      for (let k = r.int(0, 2); k > 0; k--) {
        const alongX = r.chance(0.5), len = r.range(3, 9), hh = r.range(1.2, 3.6), th2 = r.range(0.5, 0.8);
        const wx = r.range(x0 + 0.3, Math.max(x0 + 0.3, x1 - (alongX ? len : th2) - 0.3)), wz = r.range(z0 + 0.3, Math.max(z0 + 0.3, z1 - (alongX ? th2 : len) - 0.3));
        this.tryP(p, wx, y, wz, wx + (alongX ? Math.min(len, x1 - wx - 0.3) : th2), y + hh, wz + (alongX ? th2 : Math.min(len, z1 - wz - 0.3)), 0.3, { kind: 'ruin' });
      }
      if (r.chance(0.3)) {
        const ax = r.range(x0 + 1, x1 - 4), az = r.range(z0 + 1, z1 - 1.6);
        this.tryP(p, ax, y, az, ax + 0.6, y + 3.2, az + 0.6, 0.2, { kind: 'ruin' });
        this.tryP(p, ax + 2.4, y, az, ax + 3, y + 3.2, az + 0.6, 0.2, { kind: 'ruin' });
        this.tryP(p, ax - 0.1, y + 3.2, az - 0.05, ax + 3.1, y + 3.75, az + 0.65, 0.05, { kind: 'ruin' });
      }
      return t;
    }

    // people on the low road: someone resting at the edge of a landing, looking out
    travelers(r) {
      const cands = [];
      for (let i = 1; i < this.route.length - 1; i++) {
        const l = this.route[i], nx = this.route[i + 1], S = l.S;
        if (l.road !== 'low' || l.type === 'gate' || !nx || nx.from !== S || (S.x1 - S.x0) * (S.z1 - S.z0) < 7) continue;
        cands.push([l, nx]);
      }
      for (let n = Math.min(cands.length, r.int(1, 2)); n > 0; n--) {
        const [l, nx] = cands.splice(r.int(0, cands.length - 1), 1)[0], S = l.S;
        const fin = DIRS[l.dir], fout = DIRS[nx.dir];
        let best = null, bs = 1e9;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const score = (sx === fout[0] || sz === fout[1] ? 10 : 0) + (sx === -fin[0] || sz === -fin[1] ? 3 : 0) + r.next();
          if (score < bs) { bs = score; best = [sx, sz]; }
        }
        const x = best[0] > 0 ? S.x1 - 0.35 : S.x0 + 0.35, z = best[1] > 0 ? S.z1 - 0.35 : S.z0 + 0.35;
        if (this.W.blocked(x - 0.35, S.y + 0.05, z - 0.35, x + 0.35, S.y + 1.3, z + 0.35)) continue;
        if (this.lanterns.some((ln) => Math.hypot(ln.x - x, ln.z - z) < 1)) continue;
        this.props.push({ type: 'traveler', pose: 'ledge', x, y: S.y, z, yaw: Math.atan2(-best[0], -best[1]), seed: r.int(0, 1e6), greet: true });
      }
    }

    finish() {
      const W = this.W, boxes = [];
      for (let i = this.n0; i < W.boxes.length; i++) if (!W.boxes[i].dead) boxes.push(W.boxes[i]);
      const lvl = {
        place: this.place, seed: this.seed, world: W, boxes, spawn: this.spawn, gates: this.gates, lanterns: this.lanterns,
        hints: this.hints, props: this.props, pieces: this.pieces, culled: this.culled || [], lamp: this.lamp, route: this.route,
        bounds: this.bounds, expect: this.expect, clear: this.clear.slice(this.c0), heading: this.h, origin: this.O,
      };
      for (const b of boxes) b.chunk = lvl;
      for (const p of this.pieces) p.owner = lvl;
      if (this.shared) {
        const touched = boxes.slice();
        for (const p of lvl.culled) for (const b of p.boxes) touched.push(b);
        W.refreshLedges(touched);
      } else { W.buildLedges(); W.killY = this.bounds.y0 - 42; }
      return lvl;
    }
  }

  const r0 = (r, a, b) => r.range(a, b);

  // opts as for Gen. Retries with fresh seeds until a stretch fits; in a shared world each failed try is taken back out.
  function genLevel(placeId, seed, opts) {
    const place = PA.PLACES[placeId], W = opts && opts.world, n0 = W ? W.boxes.length : 0;
    for (let a = 0; a < (W ? 60 : 40); a++) {
      // in a crowded world, after a while let the route set off to one side of the landing instead of straight on
      const turn = !W || a < 30 ? 0 : a < 45 ? 1 : 3;
      const g = new Gen(place, PA.hashInt(seed, a * 7919 + PA.hashStr(placeId)), Object.assign({}, opts, { turn }));
      const lvl = g.build();
      if (lvl) { lvl.attempt = a; lvl.id = placeId; return lvl; }
      if (W) W.truncate(n0);
    }
    throw new Error('could not raise ' + placeId);
  }

  PA.genLevel = genLevel;
  PA.genFrame = frame;
  PA.jumpRange = jumpRange;
  PA.DEEP = DEEP;
})(typeof globalThis !== 'undefined' ? globalThis : this);
