// region.js — the mountain as it is loaded: one shared world holding the tiles of voxel rock around the climber.
// Tiles are grown (a little each frame) as the climber nears them and let go of once well behind. Pure.
(function (root) {
  'use strict';
  const PA = root.PA;
  const TILE = PA.Terrain.TILE;
  const LOAD = 44, DROP = 64, FIRST = 32, HASTE = 20;
  // what has to stand before the first frame: the ground under the start and just around it. The rest is grown while
  // the page is already drawing, and until then the coarse mountain stands in for it.
  const NEAR = 5;

  // the islands there are to climb: the Haar and the Fells
  const WORLDS = { haar: () => PA.TerrainD, fells: () => PA.TerrainC };

  class Region {
    // (opts.T: a terrain already made, such as a test's saved tiles)
    constructor(seed, kind, opts) {
      this.seed = seed >>> 0;
      this.kind = WORLDS[kind] ? kind : 'haar';
      this.T = (opts && opts.T) || new (WORLDS[this.kind]())(this.seed, opts && opts.era);
      this.world = new PA.World();
      this.tiles = new Map(); this.chunks = []; this.log = []; this.job = null; this.settled = false; this.skip = new Set(); this.skipRev = 0; this.stale = new Set();
      // zones made a slice at a time when no tile in reach is wanting (zones.js); the route ahead, whose tiles come
      // first; where the zones are (a budget of 8 ms a frame in one)
      this.zones = PA.Zones ? new PA.Zones.Queue() : null; this.ahead = []; this.zoneAt = null;
      if (this.zones) for (const j of this.T.zoneJobs || []) this.zones.want(j.key, j.prio, j.iter);
      // (opts.remote: the page's generator source; the zones are then made in a worker, zones.js Remote)
      if (opts && opts.remote && PA.Zones && PA.Zones.Remote && !this.T.remote) this.T.remote = new PA.Zones.Remote(this.T, opts.remote, this.kind, opts.era);
      // (where the whole sea can be swum, nothing in it is the abyss)
      this.waterY = 0; this.world.water = this.T.swim ? { y: this.waterY } : null; this.updateKill();
      const T = this.T, S = T.summit, st = T.start;
      // the fire on the summit: reach it and the climb is done
      const gate = { lamp: true, x: S.x, z: S.z, y: S.y, hw: 3.2, h: 5 };
      this.beacon = {
        key: 'beacon', place: PA.PLACES[T.summitPlace || 'summit'], seed: this.seed, world: this.world, alive: true, dirty: false,
        boxes: [], props: [], pieces: [], lanterns: [], hints: [], gates: [gate], lamp: { x: S.x, y: S.y + 2.2, z: S.z },
        bounds: { x0: S.x - 10, x1: S.x + 10, z0: S.z - 10, z1: S.z + 10, y0: S.y - 20, y1: S.y + 10 }, origin: { x: S.x, y: S.y, z: S.z },
      };
      // the waymarks: their fires, lamps, smoke and flags are kept burning from the start, to be seen from anywhere
      this.marks = (T.marks || []).map((m) => ({
        key: 'mark' + m.n, mark: m, place: PA.PLACES[T.placeAt(m.x, m.y, m.z)], seed: PA.hashInt(this.seed, 0x3a7 + m.n), world: this.world, alive: true, dirty: false,
        boxes: [], props: T.ruins ? T.ruins.plan(m).signals : [], pieces: [], lanterns: [], hints: [], gates: [], lamp: null,
        bounds: { x0: m.x - 12, x1: m.x + 12, z0: m.z - 12, z1: m.z + 12, y0: m.y - 5, y1: m.y + 25 }, origin: { x: m.x, y: m.y, z: m.z },
      }));
      // the landmarks' fires, lamps and smoke, the same
      const LIT = { fire: (g) => ({ type: 'beacon', x: g.x, y: g.y, z: g.z, s: g.s, h: 40 }) };
      this.lands = (T.landmarks || []).map((L, n) => ({
        key: 'land' + L.id, land: L, place: PA.PLACES[T.placeAt(L.x, L.y, L.z)], seed: PA.hashInt(this.seed, 0x1a9 + n), world: this.world, alive: true, dirty: false,
        boxes: [], pieces: [], lanterns: [], hints: [], gates: [], lamp: null,
        props: [...L.glows.map((g) => (LIT[g.light] || ((g) => ({ type: 'lamp', x: g.x, y: g.y, z: g.z, s: g.s })))(g)), ...L.smoke.map((m) => ({ type: 'smoke', x: m.x, y: m.y, z: m.z, h: 30, w: 0.6 }))],
        bounds: { x0: L.x - 24, x1: L.x + 24, z0: L.z - 24, z1: L.z + 24, y0: L.y - 5, y1: L.top + 10 }, origin: { x: L.x, y: L.y, z: L.z },
      }));
      this.signals = [...this.marks, ...this.lands];
      // the tower on the summit (tower.js): streamed by height; the climb is won at its top, and the fire burns at its foot
      this.tower = PA.TowerStreamer && this.kind === 'haar' ? new PA.TowerStreamer(this) : null;
      if (this.tower) { const f = this.tower.foot; this.beacon.lamp = { x: f.x, y: f.y + 2.2, z: f.z }; }
      this.spawn = { x: st.x, y: 0, z: st.z, yaw: Math.atan2(-(S.x - st.x), -(S.z - st.z)) };
      this.here = { place: PA.PLACES[T.placeAt(st.x, st.y, st.z)], spawn: this.spawn, gates: [gate], hints: [], bounds: { y0: 0 }, origin: { x: 0, y: 0, z: 0 } };
    }

    // load the ground around the start (all: everything in reach, as tests want; later: nothing yet, so the page can
    // draw at once, and the start is settled by settle() once its ground has grown)
    begin(all, later) {
      const sp = this.spawn;
      this.chunks.push(this.beacon); this.log.push({ raised: this.beacon });
      for (const c of this.signals) { this.chunks.push(c); this.log.push({ raised: c }); }
      if (later) { sp.y = this.T.height(sp.x, sp.z) + 0.02; this.settled = false; return this.here; }
      this.update(sp.x, sp.z, Infinity, all ? LOAD : NEAR);
      this.settle();
      return this.here;
    }
    // once the ground around the start stands, stand the start on it. True when that has just happened.
    settle() {
      const sp = this.spawn;
      if (this.settled || this.pending(sp.x, sp.z, NEAR) || this.route(sp.x, sp.z).some(([x, z]) => Math.hypot(x - sp.x, z - sp.z) < FIRST && !this.tiles.has(this.keyOf(Math.floor(x / TILE), Math.floor(z / TILE))))) return false;
      if (this.ahead === this.auto) this.ahead = [];
      sp.y = this.groundAt(sp.x, sp.z) + 0.02;
      this.here.bounds.y0 = sp.y;
      return (this.settled = true);
    }

    // whether p stands at the climb's end: the tower's gate where there is a tower, else the summit's fire
    won(p) { return (this.tower ? [this.tower.gate] : this.here.gates).some((g) => g.lamp && Math.hypot(p.x - g.x, p.z - g.z) < g.hw && p.y > g.y - 0.5 && p.y < g.y + g.h); }

    groundAt(x, z) {
      const q = this.world.query(x - 0.01, -20, z - 0.01, x + 0.01, 1000, z + 0.01, []);
      let y = -1e9;
      for (const b of q) if (!b.thin && b.y1 > y) y = b.y1;
      return y;
    }

    keyOf(tx, tz) { return tx + ',' + tz; }

    // tiles that should be standing around (x, z), nearest first
    wanted(x, z, reach) {
      reach = reach || LOAD;
      const out = [], r = Math.ceil(reach / TILE) + 1, cx = Math.floor(x / TILE), cz = Math.floor(z / TILE);
      for (let tx = cx - r; tx <= cx + r; tx++) for (let tz = cz - r; tz <= cz + r; tz++) {
        const d = this.distTo(tx, tz, x, z);
        if (d < reach) out.push({ tx, tz, d });
      }
      return out.sort((a, b) => a.d - b.d);
    }
    distTo(tx, tz, x, z) {
      const dx = Math.max(tx * TILE - x, 0, x - (tx + 1) * TILE), dz = Math.max(tz * TILE - z, 0, z - (tz + 1) * TILE);
      return Math.hypot(dx, dz);
    }

    // the tiles under the route ahead (points along it, nearest first) not yet standing: after those within 16 m, before
    // the rest
    lookAhead(points) { this.ahead = points || []; }
    route(x, z) { const H = this.T.harbour; return H && H.ahead ? H.ahead(x, z) : []; }
    aheadTile(x, z, reach) {
      let best = null;
      for (const [px, pz] of this.ahead) {
        const d = Math.hypot(px - x, pz - z), tx = Math.floor(px / TILE), tz = Math.floor(pz / TILE);
        if (d < reach && (!best || d < best.d) && !this.tiles.has(this.keyOf(tx, tz)) && !this.skip.has(this.keyOf(tx, tz))) best = { tx, tz, d };
      }
      return best;
    }
    budget(x, z, ms) { return Math.max(ms, this.aheadTile(x, z, HASTE) ? 16 : this.zoneAt && this.zoneAt(x, z) ? 8 : 0); }

    pending(x, z, reach) { return this.wanted(x, z, reach).some((w) => !this.tiles.has(this.keyOf(w.tx, w.tz))) || (!reach && !!this.job); }

    // keep the tiles around (x, z) standing; grow for up to ms milliseconds. Returns true when nothing is left to grow.
    update(x, z, ms, reach) {
      const now = () => (root.performance ? root.performance.now() : Date.now()), t0 = now();
      if (!this.settled && !this.ahead.length) this.ahead = (this.auto = this.route(x, z));
      ms = this.budget(x, z, ms);
      const rm = this.T.remote;
      // (what the start stands on, or is wanted this instant, is not waited for)
      if (rm) { rm.check(); rm.hurry = ms === Infinity || !this.settled; if (this.skipRev !== rm.rev || !rm.waits) { this.skip.clear(); this.skipRev = rm.rev; } }
      // (a tile set aside that the climber has since come near is taken up again)
      for (const k of this.skip) { const [tx, tz] = k.split(',').map(Number); if (this.distTo(tx, tz, x, z) < 12) this.skip.delete(k); }
      // (tiles grown over sites a zone job had not yet given its pieces to, zones_town.js Lazy: grown again, once the
      // climber is clear of them)
      if (this.T.stale && this.T.stale.length) {
        const bs = this.T.stale.splice(0), over = (t) => bs.some((b) => b.box.x0 < (t.tx + 1) * TILE && t.tx * TILE < b.box.x1 && b.box.z0 < (t.tz + 1) * TILE && t.tz * TILE < b.box.z1);
        for (const t of this.tiles.values()) if (over(t)) this.stale.add(t);
        if (this.job && over(this.job)) this.job.stale = true;
      }
      for (const t of this.stale) if (!t.alive || this.distTo(t.tx, t.tz, x, z) >= 12) { this.stale.delete(t); this.drop(t); }
      // let go of what is far behind
      for (const t of [...this.tiles.values()]) if (this.distTo(t.tx, t.tz, x, z) > DROP) this.drop(t);
      while (now() - t0 < ms) {
        if (!this.job) {
          const want = this.wanted(x, z, reach).filter((w) => !this.tiles.has(this.keyOf(w.tx, w.tz)) && !this.skip.has(this.keyOf(w.tx, w.tz))), w = want.find((w) => w.d < 8) || this.aheadTile(x, z, 24) || want.find((w) => w.d < 16) || this.aheadTile(x, z, Infinity) || want[0];
          // (zones being made in a worker are left to it)
          if (!w) { if (rm && rm.live) return true; if (this.zones && this.zones.busy() && ms !== Infinity) { this.zones.step(ms - (now() - t0)); continue; } return !(this.zones && this.zones.busy()); }
          this.job = { tx: w.tx, tz: w.tz, it: this.T.tile(w.tx, w.tz) };
        }
        const r = this.job.it.next();
        if (r.done) { this.install(this.job, r.value); if (this.job.stale) this.stale.add(this.tiles.get(this.keyOf(this.job.tx, this.job.tz))); this.job = null; if (rm) rm.hurry = ms === Infinity || !this.settled; }
        // (the tile waits for a zone the worker has not sent yet. Within a stride or two it cannot: the zone is made here.
        // Further off it is left until the worker next sends something, and the next tile is taken up meanwhile; what
        // its warming had worked out is kept, so nothing is done twice)
        else if (r.value === 'wait') {
          if (this.distTo(this.job.tx, this.job.tz, x, z) < 12) rm.hurry = true;
          else { this.skip.add(this.keyOf(this.job.tx, this.job.tz)); this.job = null; }
        }
      }
      return false;
    }

    install(job, t) {
      const W = this.world, T = this.T;
      const cx = (t.x0 + t.x1) / 2, cz = (t.z0 + t.z1) / 2, cy = (t.y0 + t.y1) / 2;
      const c = {
        key: this.keyOf(t.tx, t.tz), tx: t.tx, tz: t.tz, tile: true, seed: PA.hashInt(this.seed, t.tx * 7349 + t.tz * 131),
        place: PA.PLACES[T.placeAt(cx, cy, cz)], world: W, alive: true, dirty: false,
        boxes: [], props: t.props, pieces: [], lanterns: [], gates: [], hints: t.hints || [], lamp: null, ruins: t.ruins || [],
        mesh: t.mesh, tops: t.tops, bounds: { x0: t.x0, x1: t.x1, z0: t.z0, z1: t.z1, y0: t.y0, y1: t.y1 }, origin: { x: t.x0, y: 0, z: t.z0 },
      };
      for (const s of t.boxes) {
        const b = W.add(s.x0, s.y0, s.z0, s.x1, s.y1, s.z1, { kind: 'wall', wild: true, noLedge: s.noLedge, slab: s.slab });
        b.chunk = c; c.boxes.push(b);
      }
      // what was built besides the stone: bars, rungs, branches (hands only) and trunks
      for (const e of t.extras || []) {
        const b = W.add(e.x0, e.y0, e.z0, e.x1, e.y1, e.z1, { kind: e.kind, thin: !!e.thin, sides: e.sides, mat: e.mat });
        b.chunk = c; b.extra = true; c.boxes.push(b);
      }
      W.addLedges(c.boxes);
      W.reledge(this.seam(c).filter((b) => b.chunk !== c));
      for (const p of c.props) if (p.settle) this.settleProp(p);
      // what burns at a waymark and stands on the ground there is set down on it too, once the ground is grown
      for (const m of this.signals) for (const p of m.props) {
        if (!p.settle || p.x < t.x0 || p.x >= t.x1 || p.z < t.z0 || p.z >= t.z1) continue;
        const y = p.y;
        this.settleProp(p);
        if (p.y !== y) m.dirty = true;
      }
      this.tiles.set(c.key, c); this.chunks.push(c);
      this.gatherHints();
      this.log.push({ raised: c });
    }

    // set something left lying about down on the rock as it turned out to be (the ruin that left it only knew the
    // height of the ground roughly): onto the top of the highest stone under it within a step of where it was meant
    // to be
    settleProp(p) {
      if (p.y0 === undefined) p.y0 = p.y;
      const q = this.world.query(p.x - 0.05, p.y0 - 0.6, p.z - 0.05, p.x + 0.05, p.y0 + 0.6, p.z + 0.05, []);
      let y = -1e9;
      for (const b of q) if (!b.thin && !b.extra && Math.abs(b.y1 - p.y0) <= 0.5 && b.y1 > y) y = b.y1;
      if (y > -1e8) p.y = y;
    }

    // boxes along the edges of a tile, on both sides: whose ledges change when a neighbour comes or goes
    seam(c) {
      const W = this.world, B = c.bounds, e = 0.4, out = new Set(), q = [];
      const strips = [[B.x0 - e, B.z0 - e, B.x0 + e, B.z1 + e], [B.x1 - e, B.z0 - e, B.x1 + e, B.z1 + e], [B.x0 - e, B.z0 - e, B.x1 + e, B.z0 + e], [B.x0 - e, B.z1 - e, B.x1 + e, B.z1 + e]];
      for (const s of strips) for (const b of W.query(s[0], -20, s[1], s[2], 420, s[3], q)) out.add(b);
      // things that stand on their own (bars, trunks) reach across seams: whatever they reach into, and whatever
      // reaches into this tile, is worked out again too
      // (nubs keep to the cell they stand out of)
      for (const b of W.query(B.x0, -20, B.z0, B.x1, 420, B.z1, q)) if (b.extra && b.kind !== 'nub') out.add(b);
      for (const x of c.boxes) if (x.extra && x.kind !== 'nub') for (const b of W.query(x.x0 - e, x.y0 - e, x.z0 - e, x.x1 + e, x.y1 + e, x.z1 + e, q)) out.add(b);
      return [...out];
    }

    drop(c) {
      if (!c.alive) return;
      const W = this.world;
      c.alive = false;
      W.removeBoxes(c.boxes);
      W.reledge(this.seam(c));
      W.compact();
      this.tiles.delete(c.key);
      this.chunks = this.chunks.filter((x) => x !== c);
      this.gatherHints();
      this.log.push({ dropped: c });
    }

    // the hints of every tile standing, for whoever is passing
    gatherHints() {
      const out = this.here.hints;
      out.length = 0;
      for (const t of this.tiles.values()) for (const h of t.hints) out.push(h);
    }

    placeAt(x, y, z) { return PA.PLACES[this.tower && this.tower.contains(x, y, z) ? 'h_tower' : this.T.placeAt(x, y, z)]; }
    updateKill() { const w = this.world.water; if (w) w.y = this.waterY; this.world.killY = this.waterY - (w ? 8 : 1.3); }
    chunkAt(box) { return box && box.chunk && box.chunk.alive ? box.chunk : null; }
  }

  PA.Region = Region;
  PA.WORLDS = Object.keys(WORLDS);
})(typeof globalThis !== 'undefined' ? globalThis : this);
