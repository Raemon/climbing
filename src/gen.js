// gen.js — procedural levels. Routes are grown link by link from parametric moves the body can make,
// then a field of megastructure is raised around them. Pure.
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
    constructor(place, seed) {
      this.place = place; this.seed = seed; this.rng = new RNG(seed); this.W = new PA.World();
      this.clear = []; this.lanterns = []; this.gates = []; this.hints = []; this.glyphs = []; this.cables = []; this.rods = [];
      this.expect = []; this.route = []; this.pending = []; this.group = 0; this.lamp = null; this.glyphPool = [];
    }

    mark() {
      return { b: this.W.boxes.length, c: this.clear.length, l: this.lanterns.length, h: this.hints.length, g: this.glyphs.length, e: this.expect.length, r: this.rods.length, p: this.pending.length, gr: this.group, gt: this.gates.length };
    }
    rollback(m) {
      this.W.truncate(m.b); this.clear.length = m.c; this.lanterns.length = m.l; this.hints.length = m.h; this.glyphs.length = m.g;
      this.expect.length = m.e; this.rods.length = m.r; this.pending.length = m.p; this.group = m.gr; this.gates.length = m.gt;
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
        for (const o of tmp) if (o.i < m.b && !own(o)) return false;
        for (let j = 0; j < m.c; j++) {
          const c = this.clear[j];
          if (c.head === S.box) continue;
          if (b.x1 > c.x0 && b.x0 < c.x1 && b.y1 > c.y0 && b.y0 < c.y1 && b.z1 > c.z0 && b.z0 < c.z1) return false;
        }
      }
      for (let j = m.c; j < this.clear.length; j++) {
        const c = this.clear[j];
        W.query(c.x0, c.y0, c.z0, c.x1, c.y1, c.z1, tmp);
        for (const o of tmp) if (o.i < m.b && !own(o)) return false;
      }
      return true;
    }

    free(x0, y0, z0, x1, y1, z1, ownGroup, margin) {
      const W = this.W, tmp = this._t || (this._t = []), g = margin || 0;
      W.query(x0 - g, y0, z0 - g, x1 + g, y1, z1 + g, tmp);
      for (const o of tmp) if (o.group !== ownGroup) return false;
      for (const c of this.clear) if (x1 + g > c.x0 && x0 - g < c.x1 && y1 > c.y0 && y0 < c.y1 && z1 + g > c.z0 && z0 - g < c.z1) return false;
      return true;
    }

    // slabs stand on a column into the deep where there is room; otherwise they hang from rods
    support(b) {
      const r = this.rng, w = b.x1 - b.x0, d = b.z1 - b.z0;
      const ix = w * r.range(0.2, 0.32), iz = d * r.range(0.2, 0.32);
      const x0 = b.x0 + ix, x1 = b.x1 - ix, z0 = b.z0 + iz, z1 = b.z1 - iz;
      if (this.free(x0, DEEP, z0, x1, b.y0 - 0.01, z1, b.group, 0.05)) {
        this.W.add(x0, DEEP, z0, x1, b.y0, z1, { kind: 'wall', group: b.group, tint: r.range(-1, 1), stem: true });
        // a corbel under the slab
        if (w > 1.6 && d > 1.6) this.W.add(b.x0 + ix * 0.5, b.y0 - 0.5, b.z0 + iz * 0.5, b.x1 - ix * 0.5, b.y0, b.z1 - iz * 0.5, { kind: 'trim', group: b.group, tint: r.range(-1, 1), noLedge: true });
      } else {
        const up = r.range(18, 40);
        for (const [cx, cz] of [[b.x0 + 0.12, b.z0 + 0.12], [b.x1 - 0.12, b.z0 + 0.12], [b.x0 + 0.12, b.z1 - 0.12], [b.x1 - 0.12, b.z1 - 0.12]])
          this.rods.push({ x: cx, z: cz, y0: b.y1 - 0.02, y1: b.y1 + up });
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

    glyph(F, u, v, y, nx, nz) {
      if (!this.glyphPool.length) return;
      const id = this.glyphPool.shift();
      this.glyphs.push({ x: F.wx(u, v), y: F.y + y, z: F.wz(u, v), nx, nz, id });
    }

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
        this.B(F, i * du, (i + 1) * du, vc - w / 2, vc + w / 2, (i + 1) * dy - 0.28, (i + 1) * dy, { kind: 'plat', step: true });
        if (i % 3 === 1) for (const sv of [-1, 1]) this.rods.push({ x: F.wx((i + 0.5) * du, vc + sv * (w / 2 - 0.06)), z: F.wz((i + 0.5) * du, vc + sv * (w / 2 - 0.06)), y0: F.y + (i + 1) * dy, y1: F.y + (i + 1) * dy + r.range(14, 30) });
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
          if (Math.abs(ve - vp) > wl / 2 + 0.3) this.hold(F, 0, ve, y - r.range(0.15, 0.25), r.range(0.12, 0.25), this.pickCls(D));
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
      if (r.chance(0.5)) this.glyph(F, -0.012, grips[0] && F.wx(0, 0) !== undefined && vp > vc ? lo2 + 0.4 : hi2 - 0.4, 1.5, -F.f[0], -F.f[1]);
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
      this.B(F, -2.4, G + 2.6, va, vb, DEEP - F.y, top, { kind: 'wall' });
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
      if (r.chance(0.45)) this.glyph(F, G + 1.6, face - side * 0.012, dh + 1.5, -side * F.r[0], -side * F.r[1]);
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
      for (let u = -0.5; u < G + 0.7; u += r.range(1.8, 2.6)) this.rods.push({ x: F.wx(u, vb), z: F.wz(u, vb), y0: F.y + yb, y1: F.y + yb + r.range(10, 26) });
      const dh = r.range(-0.5, 0), nd = r.range(3, 4.2), nw = r.range(2.6, 3.8);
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
          for (let i = m.p; i < this.pending.length; i++) this.support(this.pending[i]);
          this.pending.length = m.p;
          res.from = S; res.road = road; res.D = D;
          for (let i = m.b; i < this.W.boxes.length; i++) this.W.boxes[i].road = road;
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
          for (let i = m.p; i < this.pending.length; i++) this.support(this.pending[i]);
          this.pending.length = m.p;
          this.route.push({ type: 'gate', from: S, S: g.S, dir: d, road, gate: g.gate });
          stances.push(g.S);
          return stances;
        }
        this.rollback(m);
      }
      return null;
    }

    gate(S, dir, road, dest) {
      const F = frame(S, dir), r = this.rng;
      const g = clamp(r.range(1.2, 1.9), 1.2, jumpRange(F.hd * 2 - 0.7, 0.2) * 0.7);
      const N = this.stance(F, g, g + 6.2, -2.7, 2.7, 0.2, { th: 1.1 });
      const ua = g + 4.5, y0 = 0.2;
      this.B(F, ua, ua + 0.5, -1.6, -1.1, y0, y0 + 3.5, { kind: 'gate', noLedge: true });
      this.B(F, ua, ua + 0.5, 1.1, 1.6, y0, y0 + 3.5, { kind: 'gate', noLedge: true });
      this.B(F, ua - 0.1, ua + 0.6, -1.85, 1.85, y0 + 3.5, y0 + 4.1, { kind: 'gate', noLedge: true });
      this.C(F, -0.3, g + 0.3, -2.5, 2.5, 0.1, 3.4);
      this.C(F, ua - 0.4, ua + 0.9, -1.1, 1.1, y0 + 4.2, y0 + 140);
      const gate = { x: F.wx(ua + 0.25, 0), y: F.y + y0, z: F.wz(ua + 0.25, 0), dir, fx: F.f[0], fz: F.f[1], hw: 1.1, h: 3.5, dest, road };
      this.gates.push(gate);
      for (const sv of [-1, 1]) this.lanterns.push({ x: F.wx(ua - 0.25, sv * 1.35), y: F.y + y0 + 2.2, z: F.wz(ua - 0.25, sv * 1.35), road, gate: true });
      return { S: N, gate };
    }

    start() {
      const W = this.W;
      this.group++;
      const b = W.add(-3.8, -1.3, -4.4, 3.8, 0, 3.6, { kind: 'plat', group: this.group, tint: 0 });
      const S = { x0: -3.8, x1: 3.8, z0: -4.4, z1: 3.6, y: 0, group: this.group, box: b };
      this.clear.push({ x0: -3.8, y0: 0.05, z0: -4.4, x1: 3.8, y1: 4.5, z1: 3.6, owner: this.group, head: b });
      const o = { kind: 'gate', group: this.group, noLedge: true, tint: 0 };
      W.add(-1.6, 0, -4.1, -1.1, 3.5, -3.6, o); W.add(1.1, 0, -4.1, 1.6, 3.5, -3.6, o);
      W.add(-1.85, 3.5, -4.2, 1.85, 4.1, -3.5, o);
      W.add(-1.1, 0, -4.0, 1.1, 3.5, -3.78, { kind: 'trim', group: this.group, noLedge: true, tint: 0 });
      this.support(b);
      this.spawn = { x: 0, y: 0.02, z: -1.8, yaw: Math.PI };
      this.arrival = { x: 0, y: 0, z: -3.7 };
      return S;
    }

    build() {
      const P = this.place, r = this.rng;
      const S0 = this.start();
      if (P.final) return this.buildSummit(S0);
      const hiSide = r.chance(0.5) ? 1 : 3, hidSide = hiSide === 1 ? 3 : 1;
      this.glyphPool = this.pickGlyphs();
      const low = this.road(S0, P.low.n, P.diff[0], P.diff[1], 'low', 0, [1, 3],
        { to: P.low.to, intro: P.intro, forkAt: P.high ? P.high.at - 1 : -1, forkAt2: P.hidden ? P.hidden.at : -1 });
      if (!low) return null;
      if (P.high) {
        const from = low[P.high.at];
        const d0 = Math.min(10, lerp(P.diff[0], P.diff[1], 0.5) + P.high.plus);
        const hi = this.road(from, P.high.n, d0, Math.min(10, P.diff[1] + P.high.plus), 'high', hiSide, [0], { to: P.high.to, first: r.chance(0.5) ? 'holds' : 'wall' });
        if (!hi) return null;
      }
      if (P.hidden) {
        const from = low[P.hidden.at];
        const D = Math.min(10, P.diff[1] + P.hidden.plus);
        const first = P.hidden.lock === 'drop' ? 'hdrop' : P.hidden.lock;
        const hid = this.road(from, P.hidden.n, D, D, 'hidden', hidSide, [0, 2], { to: P.hidden.to, first });
        if (!hid) return null;
      }
      this.megastructure();
      return this.finish();
    }

    // the unlit way down: a small landing far below the lip
    L_hdrop(S, dir, D) {
      const r = this.rng;
      return this.L_gap(S, dir, D, { dh: -r.range(5.4, 6.4), g: 0.45, nd: 3.4, nw: 3.4, dv: 0, type: 'hdrop' });
    }

    pickGlyphs() {
      const byTier = { 1: ['catch', 'rest', 'one', 'lower', 'roll'], 2: ['wallrun', 'kick', 'tips', 'unlit', 'throw'], 3: ['throw', 'tips', 'rest', 'kick', 'unlit'], 4: ['throw', 'one', 'roll', 'lower'], 5: ['tips', 'one', 'throw'] };
      const a = (byTier[this.place.tier] || ['rest']).slice();
      for (let i = a.length - 1; i > 0; i--) { const j = this.rng.int(0, i); const t = a[i]; a[i] = a[j]; a[j] = t; }
      return a.slice(0, 4);
    }

    buildSummit(S0) {
      const r = this.rng;
      let S = S0;
      for (let i = 0; i < 3; i++) {
        this.group++;
        const m = this.mark();
        const res = this.L_stairs(S, 0, 0, { k: 9, whole: true, nd: 4.5, nw: 4 });
        for (let k = m.p; k < this.pending.length; k++) this.support(this.pending[k]);
        this.pending.length = m.p;
        this.route.push(Object.assign(res, { from: S, road: 'low' }));
        this.lantern(res.S, 'low');
        S = res.S;
      }
      this.group++;
      const F = frame(S, 0);
      const dais = this.stance(F, 0, 11, -5.5, 5.5, 0.3, { th: 1.6 });
      this.support(dais.box); this.pending.length = 0;
      const cx = F.wx(6.5, 0), cz = F.wz(6.5, 0), y = dais.y, W = this.W, o = { kind: 'gate', group: this.group, noLedge: true, tint: 0 };
      W.add(cx - 1.1, y, cz - 1.1, cx + 1.1, y + 0.5, cz + 1.1, o);
      W.add(cx - 0.7, y + 0.5, cz - 0.7, cx + 0.7, y + 1.0, cz + 0.7, o);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) W.add(cx + sx * 0.62 - 0.06, y + 1.0, cz + sz * 0.62 - 0.06, cx + sx * 0.62 + 0.06, y + 3.4, cz + sz * 0.62 + 0.06, o);
      W.add(cx - 0.85, y + 3.4, cz - 0.85, cx + 0.85, y + 3.7, cz + 0.85, o);
      this.lamp = { x: cx, y: y + 2.2, z: cz };
      this.gates.push({ x: cx, y, z: cz, dir: 0, fx: 0, fz: 1, hw: 2.3, h: 4, dest: null, road: 'lamp', lamp: true });
      this.megastructure();
      return this.finish();
    }

    megastructure() {
      const W = this.W, r = this.rng.fork('mega');
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 0, y1 = 0;
      for (const b of W.boxes) { x0 = Math.min(x0, b.x0); x1 = Math.max(x1, b.x1); z0 = Math.min(z0, b.z0); z1 = Math.max(z1, b.z1); }
      for (const l of this.route) { y0 = Math.min(y0, l.S.y); y1 = Math.max(y1, l.S.y); }
      this.bounds = { x0, x1, z0, z1, y0, y1 };
      const towers = [];
      const G = 27, R = 190;
      this.group++;
      const farGroup = this.group;
      for (let gx = Math.floor((x0 - R) / G); gx <= Math.ceil((x1 + R) / G); gx++) for (let gz = Math.floor((z0 - R) / G); gz <= Math.ceil((z1 + R) / G); gz++) {
        if (r.chance(0.3)) continue;
        const w = r.range(6, 21), d = r.range(6, 21);
        const cx = gx * G + r.range(-8, 8), cz = gz * G + r.range(-8, 8);
        const tall = r.chance(0.72);
        const top = tall ? y1 + r.range(15, 260) : y0 - r.range(4, 70);
        const bx0 = cx - w / 2, bx1 = cx + w / 2, bz0 = cz - d / 2, bz1 = cz + d / 2;
        if (!this.free(bx0, DEEP, bz0, bx1, top, bz1, -1, 3.2)) continue;
        const t = W.add(bx0, DEEP, bz0, bx1, top, bz1, { kind: 'far', group: farGroup, tint: r.range(-1, 1) });
        towers.push(t);
        // bands: ledges to no one
        const nb = r.int(0, 3);
        for (let k = 0; k < nb; k++) {
          const yb = r.range(y0 - 30, Math.min(top - 3, y1 + 50)), th = r.range(0.5, 1.8), ov = r.range(0.25, 0.7);
          if (yb + th > top - 1) continue;
          if (!this.free(bx0 - ov, yb, bz0 - ov, bx1 + ov, yb + th, bz1 + ov, farGroup, 0.5)) continue;
          W.add(bx0 - ov, yb, bz0 - ov, bx1 + ov, yb + th, bz1 + ov, { kind: 'far', group: farGroup, tint: r.range(-1, 1), band: true });
        }
        // stepped crown
        if (tall && r.chance(0.5)) {
          const ins = Math.min(w, d) * r.range(0.15, 0.3), h2 = r.range(4, 30);
          W.add(bx0 + ins, top, bz0 + ins, bx1 - ins, top + h2, bz1 - ins, { kind: 'far', group: farGroup, tint: r.range(-1, 1) });
        }
      }
      // bridges between neighbours
      for (let i = 0; i < towers.length; i++) {
        const a = towers[i];
        if (!r.chance(0.3)) continue;
        for (let j = 0; j < towers.length; j++) {
          if (i === j) continue;
          const b = towers[j];
          const yb = r.range(y0 - 10, y1 + 60);
          if (yb > Math.min(a.y1, b.y1) - 2) continue;
          const th = r.range(0.8, 2.2), wd = r.range(1.2, 3);
          // aligned along x?
          const zo0 = Math.max(a.z0, b.z0), zo1 = Math.min(a.z1, b.z1);
          const xo0 = Math.max(a.x0, b.x0), xo1 = Math.min(a.x1, b.x1);
          let bx;
          if (zo1 - zo0 > wd + 0.5 && b.x0 > a.x1 && b.x0 - a.x1 < 42) { const zc = r.range(zo0 + wd / 2, zo1 - wd / 2); bx = [a.x1, yb, zc - wd / 2, b.x0, yb + th, zc + wd / 2]; }
          else if (xo1 - xo0 > wd + 0.5 && b.z0 > a.z1 && b.z0 - a.z1 < 42) { const xc = r.range(xo0 + wd / 2, xo1 - wd / 2); bx = [xc - wd / 2, yb, a.z1, xc + wd / 2, yb + th, b.z0]; }
          if (!bx) continue;
          if (!this.free(bx[0] + 0.01, bx[1], bx[2] + 0.01, bx[3] - 0.01, bx[4], bx[5] - 0.01, farGroup, 0)) continue;
          // also must not cross other towers
          const tmp = W.query(bx[0] + 0.05, bx[1], bx[2] + 0.05, bx[3] - 0.05, bx[4], bx[5] - 0.05, []);
          if (tmp.length) continue;
          W.add(bx[0], bx[1], bx[2], bx[3], bx[4], bx[5], { kind: 'far', group: farGroup, tint: r.range(-1, 1), bridge: true });
          break;
        }
      }
      // cables: long catenaries between tower flanks
      for (let i = 0; i < towers.length; i++) {
        if (!r.chance(0.22)) continue;
        const a = towers[i], b = towers[r.int(0, towers.length - 1)];
        if (a === b) continue;
        const ax = (a.x0 + a.x1) / 2, az = (a.z0 + a.z1) / 2, bx = (b.x0 + b.x1) / 2, bz = (b.z0 + b.z1) / 2;
        const dist = Math.hypot(ax - bx, az - bz);
        if (dist > 90 || dist < 14) continue;
        const ya = Math.min(a.y1 - 1, r.range(y0, y1 + 70)), yb = Math.min(b.y1 - 1, ya + r.range(-18, 18));
        this.cables.push({ ax, ay: ya, az, bx, by: yb, bz, sag: dist * r.range(0.08, 0.2) });
      }
      this.towers = towers;
    }

    finish() {
      const W = this.W;
      W.buildLedges();
      W.killY = this.bounds.y0 - 42;
      return {
        place: this.place, seed: this.seed, world: W, spawn: this.spawn, arrival: this.arrival, gates: this.gates, lanterns: this.lanterns,
        hints: this.hints, glyphs: this.glyphs, cables: this.cables, rods: this.rods, lamp: this.lamp, route: this.route,
        bounds: this.bounds, expect: this.expect, clear: this.clear,
      };
    }
  }

  function genLevel(placeId, seed) {
    const place = PA.PLACES[placeId];
    for (let a = 0; a < 40; a++) {
      const g = new Gen(place, PA.hashInt(seed, a * 7919 + PA.hashStr(placeId)));
      const lvl = g.build();
      if (lvl) { lvl.attempt = a; return lvl; }
    }
    throw new Error('could not raise ' + placeId);
  }

  PA.genLevel = genLevel;
  PA.genFrame = frame;
  PA.jumpRange = jumpRange;
})(typeof globalThis !== 'undefined' ? globalThis : this);
