// world.js — axis-aligned box world, spatial hash, ledge extraction. Pure.
// One world holds every tile of mountain that is loaded; tiles come and go as the climber moves.
(function (root) {
  'use strict';
  const PA = root.PA;

  // boxes and ledges are hashed in 3D: a cliff of small voxels stacks hundreds of them over one patch of ground
  const CELL = 2, YCELL = 2, LCELL = 2, LYCELL = 2, OFF = 4096, MUL = 8192, YOFF = 512;
  const key = (ix, iz, iy) => ((iy + YOFF) * MUL + (ix + OFF)) * MUL + (iz + OFF);

  class World {
    constructor() {
      this.boxes = [];
      this.grid = new Map();
      this.nLedges = 0;
      this.lgrid = new Map();
      this.stamp = 1;
      this.killY = -80;
      this.water = null; // { y }: a sea to swim in
      this._q = [];
    }

    // opts: solid (default true), thin (hands/feet only, body passes), noLedge, kind, tint, group
    add(x0, y0, z0, x1, y1, z1, opts) {
      if (x0 > x1) { const t = x0; x0 = x1; x1 = t; }
      if (y0 > y1) { const t = y0; y0 = y1; y1 = t; }
      if (z0 > z1) { const t = z0; z0 = z1; z1 = t; }
      const b = { x0, y0, z0, x1, y1, z1, i: this.boxes.length, solid: true, thin: false, noLedge: false, kind: 'wall', tint: 0, group: 0, st: 0 };
      if (opts) Object.assign(b, opts);
      this.boxes.push(b);
      if (b.solid) this._insert(b);
      return b;
    }

    _insert(b) {
      const ix0 = Math.floor(b.x0 / CELL), ix1 = Math.floor(b.x1 / CELL);
      const iz0 = Math.floor(b.z0 / CELL), iz1 = Math.floor(b.z1 / CELL);
      const iy0 = Math.floor(b.y0 / YCELL), iy1 = Math.floor(b.y1 / YCELL);
      for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
        const k = key(ix, iz, iy);
        let a = this.grid.get(k);
        if (!a) { a = []; this.grid.set(k, a); }
        a.push(b);
      }
    }

    // remove the most recently added boxes down to count n (generator rollback)
    truncate(n) {
      while (this.boxes.length > n) {
        const b = this.boxes.pop();
        if (b.solid && !b.dead) this._unindex(b);
      }
    }

    // all solid boxes overlapping the region (strict overlap). out is cleared.
    query(x0, y0, z0, x1, y1, z1, out) {
      out = out || this._q; out.length = 0;
      const st = ++this.stamp;
      const ix0 = Math.floor(x0 / CELL), ix1 = Math.floor(x1 / CELL);
      const iz0 = Math.floor(z0 / CELL), iz1 = Math.floor(z1 / CELL);
      const iy0 = Math.floor(y0 / YCELL), iy1 = Math.floor(y1 / YCELL);
      for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
        const a = this.grid.get(key(ix, iz, iy));
        if (!a) continue;
        for (let j = 0; j < a.length; j++) {
          const b = a[j];
          if (b.st === st) continue;
          b.st = st;
          if (b.x1 > x0 && b.x0 < x1 && b.y1 > y0 && b.y0 < y1 && b.z1 > z0 && b.z0 < z1) out.push(b);
        }
      }
      return out;
    }

    // does a body-blocking box overlap the region?
    blocked(x0, y0, z0, x1, y1, z1) {
      const st = ++this.stamp;
      const ix0 = Math.floor(x0 / CELL), ix1 = Math.floor(x1 / CELL);
      const iz0 = Math.floor(z0 / CELL), iz1 = Math.floor(z1 / CELL);
      const iy0 = Math.floor(y0 / YCELL), iy1 = Math.floor(y1 / YCELL);
      for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
        const a = this.grid.get(key(ix, iz, iy));
        if (!a) continue;
        for (let j = 0; j < a.length; j++) {
          const b = a[j];
          if (b.st === st) continue;
          b.st = st;
          if (b.thin) continue;
          if (b.x1 > x0 && b.x0 < x1 && b.y1 > y0 && b.y0 < y1 && b.z1 > z0 && b.z0 < z1) return b;
        }
      }
      return null;
    }

    // Clip a displacement d of an AABB along one axis (0=x,1=y,2=z) against body-blocking boxes.
    clip(x0, y0, z0, x1, y1, z1, axis, d, hit) {
      if (d === 0) return 0;
      const E = 1e-6;
      let qx0 = x0, qy0 = y0, qz0 = z0, qx1 = x1, qy1 = y1, qz1 = z1;
      if (axis === 0) { if (d > 0) qx1 += d; else qx0 += d; }
      else if (axis === 1) { if (d > 0) qy1 += d; else qy0 += d; }
      else { if (d > 0) qz1 += d; else qz0 += d; }
      const st = ++this.stamp;
      const ix0 = Math.floor(qx0 / CELL), ix1 = Math.floor(qx1 / CELL);
      const iz0 = Math.floor(qz0 / CELL), iz1 = Math.floor(qz1 / CELL);
      const iy0 = Math.floor(qy0 / YCELL), iy1 = Math.floor(qy1 / YCELL);
      for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
        const a = this.grid.get(key(ix, iz, iy));
        if (!a) continue;
        for (let j = 0; j < a.length; j++) {
          const b = a[j];
          if (b.st === st) continue;
          b.st = st;
          if (b.thin) continue;
          if (axis === 0) {
            if (!(b.y1 > y0 + E && b.y0 < y1 - E && b.z1 > z0 + E && b.z0 < z1 - E)) continue;
            if (d > 0 && x1 <= b.x0 + 1e-4) { const m = Math.max(0, b.x0 - x1); if (m < d) { d = m; if (hit) hit.box = b; } }
            else if (d < 0 && x0 >= b.x1 - 1e-4) { const m = Math.min(0, b.x1 - x0); if (m > d) { d = m; if (hit) hit.box = b; } }
          } else if (axis === 1) {
            if (!(b.x1 > x0 + E && b.x0 < x1 - E && b.z1 > z0 + E && b.z0 < z1 - E)) continue;
            if (d > 0 && y1 <= b.y0 + 1e-4) { const m = Math.max(0, b.y0 - y1); if (m < d) { d = m; if (hit) hit.box = b; } }
            else if (d < 0 && y0 >= b.y1 - 1e-4) { const m = Math.min(0, b.y1 - y0); if (m > d) { d = m; if (hit) hit.box = b; } }
          } else {
            if (!(b.x1 > x0 + E && b.x0 < x1 - E && b.y1 > y0 + E && b.y0 < y1 - E)) continue;
            if (d > 0 && z1 <= b.z0 + 1e-4) { const m = Math.max(0, b.z0 - z1); if (m < d) { d = m; if (hit) hit.box = b; } }
            else if (d < 0 && z0 >= b.z1 - 1e-4) { const m = Math.min(0, b.z1 - z0); if (m > d) { d = m; if (hit) hit.box = b; } }
          }
        }
      }
      return d;
    }

    // segment cast against body-blocking boxes. returns t in [0,1] or 2 if none.
    // The slopes a bank of earth one layer high is drawn as (terrain.js hillsSlope): seen only, the body stands on the
    // boxes; body.js puts the feet on them. R: [axis 0 x / 2 z, which way down, the bank's plane, along from, to, the
    // lower top] per slope; owner: what they go with (gone once it is not alive).
    addRamps(R, owner) {
      const G = this.ramps || (this.ramps = new Map());
      for (let i = 0; i < R.length; i += 6) {
        const ax = R[i], sg = R[i + 1], pl = R[i + 2], a0 = R[i + 3], a1 = R[i + 4], y = R[i + 5], d = pl + sg * 0.25;
        const cx = Math.floor((ax === 0 ? d : (a0 + a1) / 2) / 0.5), cz = Math.floor((ax === 0 ? (a0 + a1) / 2 : d) / 0.5), key = cx * 65536 + cz;
        const L = (G.get(key) || []).filter((e) => e.owner.alive !== false);
        L.push({ ax, sg, pl, a0, a1, y, owner }); G.set(key, L);
      }
    }
    // the height drawn at (x, z) over a top at y: y, or higher on a slope
    rampAt(x, z, y) {
      const L = this.ramps && this.ramps.get(Math.floor(x / 0.5) * 65536 + Math.floor(z / 0.5));
      if (!L) return y;
      let h = y;
      for (const e of L) {
        if (e.owner.alive === false || Math.abs(e.y - y) > 0.02) continue;
        const a = e.ax === 0 ? z : x, d = ((e.ax === 0 ? x : z) - e.pl) * e.sg;
        if (a < e.a0 - 1e-3 || a > e.a1 + 1e-3 || d < 0 || d > 0.5) continue;
        h = Math.max(h, e.y + 0.25 * (1 - d / 0.5));
      }
      return h;
    }

    raycast(ox, oy, oz, dx, dy, dz, info) {
      const out = this.query(Math.min(ox, ox + dx) - 0.01, Math.min(oy, oy + dy) - 0.01, Math.min(oz, oz + dz) - 0.01,
        Math.max(ox, ox + dx) + 0.01, Math.max(oy, oy + dy) + 0.01, Math.max(oz, oz + dz) + 0.01, this._rq || (this._rq = []));
      let best = 2;
      for (const b of out) {
        if (b.thin) continue;
        let t0 = 0, t1 = 1, ax = -1;
        const o = [ox, oy, oz], d = [dx, dy, dz], lo = [b.x0, b.y0, b.z0], hi = [b.x1, b.y1, b.z1];
        let ok = true;
        for (let k = 0; k < 3 && ok; k++) {
          if (Math.abs(d[k]) < 1e-9) { if (o[k] <= lo[k] || o[k] >= hi[k]) ok = false; continue; }
          let ta = (lo[k] - o[k]) / d[k], tb = (hi[k] - o[k]) / d[k];
          if (ta > tb) { const t = ta; ta = tb; tb = t; }
          if (ta > t0) { t0 = ta; ax = k; }
          if (tb < t1) t1 = tb;
          if (t0 > t1) ok = false;
        }
        if (ok && t0 < best) { best = t0; if (info) { info.box = b; info.axis = ax; } }
      }
      return best;
    }

    // ---------------------------------------------------------------- ledges
    // Every top edge with room in front of it is something to hold. Ledges are kept per box, so a stretch of
    // mountain can be added to or taken out of the world without recomputing the rest.
    buildLedges() {
      this.nLedges = 0; this.lgrid = new Map();
      for (const b of this.boxes) b.ledges = null;
      this.addLedges(this.boxes);
      return this.ledges;
    }

    // every ledge standing (slow: for tests and tools)
    get ledges() {
      const out = [];
      for (const b of this.boxes) if (b.ledges && !b.dead) for (const L of b.ledges) out.push(L);
      return out;
    }

    addLedges(boxes) {
      for (const b of boxes) {
        if (b.dead || !b.solid || b.noLedge) continue;
        const ls = (b.ledges = this._ledgesOf(b));
        for (const L of ls) { L.id = this.nLedges++; this._insertLedge(L); }
      }
    }

    // work out again the ledges of these boxes and of anything beside them (the boxes may be gone already)
    refreshLedges(boxes) {
      const tmp = [], seen = new Set();
      for (const b of boxes) {
        for (const o of this.query(b.x0 - 0.3, b.y0 - 0.3, b.z0 - 0.3, b.x1 + 0.3, b.y1 + 0.3, b.z1 + 0.3, tmp)) seen.add(o);
      }
      this._dropLedges(seen);
      this.addLedges(seen);
    }

    // work out again the ledges of exactly these boxes (their neighbours have changed)
    reledge(boxes) {
      const live = boxes.filter((b) => !b.dead);
      this._dropLedges(live);
      this.addLedges(live);
    }

    // take boxes out of the world for good
    removeBoxes(boxes) {
      const gone = new Set();
      for (const b of boxes) {
        if (b.dead) continue;
        if (b.solid) this._unindex(b);
        b.dead = true; b.solid = false; gone.add(b);
      }
      this._dropLedges(gone);
      return gone;
    }

    // forget the dead (never while a generator holds indices into the list)
    compact() {
      this.boxes = this.boxes.filter((b) => !b.dead);
      for (let i = 0; i < this.boxes.length; i++) this.boxes[i].i = i;
    }

    _unindex(b) {
      const ix0 = Math.floor(b.x0 / CELL), ix1 = Math.floor(b.x1 / CELL);
      const iz0 = Math.floor(b.z0 / CELL), iz1 = Math.floor(b.z1 / CELL);
      const iy0 = Math.floor(b.y0 / YCELL), iy1 = Math.floor(b.y1 / YCELL);
      for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
        const a = this.grid.get(key(ix, iz, iy));
        if (a) { const j = a.lastIndexOf(b); if (j >= 0) a.splice(j, 1); }
      }
    }

    _dropLedges(boxes) {
      for (const b of boxes) {
        if (!b.ledges) continue;
        for (const L of b.ledges) {
          L.gone = true; this.nLedges--;
          for (const k of L.keys) { const a = this.lgrid.get(k); if (a) { const j = a.indexOf(L); if (j >= 0) a.splice(j, 1); } }
        }
        b.ledges = null;
      }
    }

    _insertLedge(L) {
      const n = Math.max(1, Math.ceil(L.len / LCELL));
      let last = -1;
      L.keys = [];
      for (let i = 0; i <= n; i++) {
        const t = L.lo + (L.len * i) / n;
        const x = L.alongZ ? L.e : t, z = L.alongZ ? t : L.e;
        const k = key(Math.floor(x / LCELL), Math.floor(z / LCELL), Math.floor(L.y / LYCELL));
        if (k === last) continue;
        last = k;
        let a = this.lgrid.get(k);
        if (!a) { a = []; this.lgrid.set(k, a); }
        if (a[a.length - 1] !== L) { a.push(L); L.keys.push(k); }
      }
    }

    _ledgesOf(b) {
      const out = [];
      const tmp = this._lt || (this._lt = []);
      const world = this;
      const iv = this._liv || (this._liv = [[], [], [], []]);
      function probe(alongZ, e, sgn, lo, hi, r0, r1, y0, y1, list) {
        list.length = 0;
        let n0 = e + sgn * r0, n1 = e + sgn * r1;
        if (n0 > n1) { const t = n0; n0 = n1; n1 = t; }
        const q = alongZ ? world.query(n0, y0, lo, n1, y1, hi, tmp) : world.query(lo, y0, n0, hi, y1, n1, tmp);
        for (const o of q) {
          if (o === b) continue;
          list.push(alongZ ? o.z0 : o.x0, alongZ ? o.z1 : o.x1);
        }
      }
      const inside = (list, t) => { for (let i = 0; i < list.length; i += 2) if (t > list[i] && t < list[i + 1]) return true; return false; };
      const y = b.y1;
      for (let s = 0; s < 4; s++) {
        if (b.sides !== undefined && !(b.sides & (1 << s))) continue; // the builder knows this side is closed
        const nx = s === 0 ? 1 : s === 1 ? -1 : 0, nz = s === 2 ? 1 : s === 3 ? -1 : 0;
        const alongZ = nx !== 0;
        const lo = alongZ ? b.z0 : b.x0, hi = alongZ ? b.z1 : b.x1;
        if (hi - lo < 0.05) continue;
        const sgn = alongZ ? nx : nz;
        const e = alongZ ? (nx > 0 ? b.x1 : b.x0) : (nz > 0 ? b.z1 : b.z0);
        const own = alongZ ? b.x1 - b.x0 : b.z1 - b.z0;
        // a hand fits wherever there is room for it: its thickness in front of the face, and fingers' height over the top
        probe(alongZ, e, sgn, lo, hi, 0.01, 0.09, y - 0.06, y + 0.06, iv[0]); // room in front for the hand
        probe(alongZ, e, sgn, lo, hi, -0.02, -0.001, y + 0.004, y + 0.05, iv[1]); // finger room
        probe(alongZ, e, sgn, lo, hi, -0.036, -0.02, y + 0.004, y + 0.05, iv[2]); // beyond tips
        probe(alongZ, e, sgn, lo, hi, -0.092, -0.036, y + 0.004, y + 0.05, iv[3]); // beyond half pad
        const pts = [lo, hi];
        for (let k = 0; k < 4; k++) for (const t of iv[k]) if (t > lo && t < hi) pts.push(t);
        pts.sort((a, c) => a - c);
        let segLo = 0, segCls = -2;
        const flush = (end) => {
          if (segCls >= 0 && end - segLo >= 0.05) out.push({ id: 0, y, nx, nz, alongZ, e, lo: segLo, hi: end, len: end - segLo, cls: segCls, box: b, st: 0 });
        };
        for (let i = 0; i + 1 < pts.length; i++) {
          const p = pts[i], q = pts[i + 1];
          if (q - p < 1e-5) continue;
          const mid = (p + q) / 2;
          let cls;
          if (inside(iv[0], mid) || inside(iv[1], mid)) cls = -1;
          else {
            cls = inside(iv[2], mid) ? 0 : inside(iv[3], mid) ? 1 : 2;
            if (own < 0.036) cls = 0; else if (own < 0.092) cls = Math.min(cls, 1);
            // (a bar is held round, the whole hand closed on it, however thin)
            if (b.thin && b.kind === 'bar') cls = 2;
          }
          if (cls !== segCls) { flush(p); segLo = p; segCls = cls; }
        }
        flush(hi);
      }
      return out;
    }

    // ledges within r of (x, z) whose height lies in [y0, y1]
    ledgesNear(x, z, r, out, y0, y1) {
      out.length = 0;
      const st = ++this.stamp;
      const ix0 = Math.floor((x - r) / LCELL), ix1 = Math.floor((x + r) / LCELL);
      const iz0 = Math.floor((z - r) / LCELL), iz1 = Math.floor((z + r) / LCELL);
      const iy0 = Math.floor(y0 / LYCELL), iy1 = Math.floor(y1 / LYCELL);
      for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
        const a = this.lgrid.get(key(ix, iz, iy));
        if (!a) continue;
        for (let j = 0; j < a.length; j++) { const L = a[j]; if (L.st !== st) { L.st = st; out.push(L); } }
      }
      return out;
    }
  }

  PA.World = World;
})(typeof globalThis !== 'undefined' ? globalThis : this);
