// region.js — the mountain as it is loaded: one shared world holding the tiles of voxel rock around the climber.
// Tiles are asked of the workers (stream.js) as the climber nears them, taken into the world a slice a frame as they
// come, and let go of once well behind; the page's thread grows none itself. With no workers (tests, tools, or
// update() told to finish before it returns) they are grown here instead, a little each call. Pure.
(function (root) {
  'use strict';
  const PA = root.PA;
  const TILE = PA.Terrain.TILE;
  const LOAD = 44, DROP = 64, FIRST = 32, HASTE = 20;
  // with the workers growing the rock: how far out tiles are shown, and let go of; how near the climber a tile is made
  // solid (its boxes and ledges put in the world, for bodies and hands), and how far off it is no longer
  const SHOW = 72, GONE = 92, SOLID = 26, SOFT = 40;
  // the far ground: beyond the tiles, the ground's height RSTEP apart in squares RING across, out to RFAR from the climber
  const RING = 64, RSTEP = 2, RFAR = 270, RGONE = 340;
  // what has to stand before the first frame: the ground under the start and just around it. The rest is grown while
  // the page is already drawing, and until then the coarse mountain stands in for it.
  const NEAR = 5;


  class Region {
    // (opts.T: a terrain already made, such as a test's saved tiles)
    constructor(seed, kind, opts) {
      this.seed = seed >>> 0;
      // (the worlds there are to climb: worlds.js. One not known is the usual one)
      this.kind = PA.Worlds.get(kind) ? kind : PA.Worlds.default;
      const W = PA.Worlds.get(this.kind);
      // (with workers to be had, the terrain here leaves its landmarks and tower for one of them to bring: adopt())
      const lazy = !!(opts && opts.remote && !opts.T && PA.Stream && root.Worker && root.Blob && root.URL);
      // (and is laid out from the tape of another day's laying out, opts.tape, or keeps one: terrain.js heightX)
      // (opts.remote: the page's generator source; the tiles and the zones are then made in workers, stream.js: started
      // first, so that they lay their terrain out while this one is laid out here)
      this.pool = opts && opts.remote && !opts.T && PA.Stream ? new PA.Stream.Pool(this.seed, opts.remote, this.kind, opts.era, { plans: !!W.plans, lazy, planned: !!opts.planned }) : null;
      if (lazy) PA.Terrain.TAPE = opts.tape || 'rec';
      PA.Terrain.KNOWN = (opts && opts.known) || null;
      this.T = (opts && opts.T) || W.make(this.seed, opts && opts.era, { lazy, known: opts && opts.known });
      // (kept with the tape only where the tape was made with it: the laying out asks different questions without)
      this.known = opts && opts.known ? opts.known : null;
      PA.Terrain.TAPE = null; PA.Terrain.KNOWN = null;
      this.world = new PA.World();
      this.tiles = new Map(); this.chunks = []; this.log = []; this.job = null; this.settled = false; this.stale = new Set(); this.inbox = []; this.taking = null; this.rings = new Map(); this.going = []; this.dead = 0;
      // zones made a slice at a time when no tile in reach is wanting (zones.js); the route ahead, whose tiles come
      // first; where the zones are (a budget of 8 ms a frame in one)
      this.zones = PA.Zones ? new PA.Zones.Queue() : null; this.ahead = []; this.zoneAt = null;
      // (with the workers, a start is stood on as soon as the ground under it is there: what lies further along the way
      // on is a moment behind, and the climber waits for ground that has not come)
      this.eager = !!(this.pool && this.pool.live);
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
      this.lands = []; this.signals = this.marks.slice(); this.tower = null;
      this.spawn = { x: st.x, y: 0, z: st.z, yaw: Math.atan2(-(S.x - st.x), -(S.z - st.z)) };
      this.here = { place: PA.PLACES[T.placeAt(st.x, st.y, st.z)], spawn: this.spawn, gates: [gate], hints: [], bounds: { y0: 0 }, origin: { x: 0, y: 0, z: 0 } };
      if (!T.lazy) this.adopt();
      else if (!(this.pool && this.pool.live)) this.adopt(null);
      // (the tape of the laying out ends here; and the far mountain's first ground, where it was kept from another
      // day, for the renderer, which works it out itself a little a frame where it was not)
      if (lazy) { this.tape = T.tapeEnd ? T.tapeEnd() : null; if (opts && opts.far16) T.far16 = opts.far16; }
    }

    // The landmarks and the tower, once the terrain has them (at once, or brought by a worker: plan): their fires, lamps
    // and smoke kept burning from then on, and the tower streamed by height. (fresh: for the renderer to take up)
    adopt(plan) {
      const T = this.T;
      if (plan) this.planned = plan;
      if (T.adopt && plan !== undefined) T.adopt(plan);
      if (this.zones) for (const j of T.zoneJobs || []) this.zones.want(j.key, j.prio, j.iter);
      // the landmarks' fires, lamps and smoke, the same
      const LIT = { fire: (g) => ({ type: 'beacon', x: g.x, y: g.y, z: g.z, s: g.s, h: 40 }) };
      this.lands = (T.landmarks || []).map((L, n) => ({
        key: 'land' + L.id, land: L, place: PA.PLACES[T.placeAt(L.x, L.y, L.z)], seed: PA.hashInt(this.seed, 0x1a9 + n), world: this.world, alive: true, dirty: false,
        boxes: [], pieces: [], lanterns: [], hints: [], gates: [], lamp: null,
        props: [...L.glows.map((g) => (LIT[g.light] || ((g) => ({ type: 'lamp', x: g.x, y: g.y, z: g.z, s: g.s })))(g)), ...L.smoke.map((m) => ({ type: 'smoke', x: m.x, y: m.y, z: m.z, h: 30, w: 0.6 }))],
        bounds: { x0: L.x - 24, x1: L.x + 24, z0: L.z - 24, z1: L.z + 24, y0: L.y - 5, y1: L.top + 10 }, origin: { x: L.x, y: L.y, z: L.z },
      }));
      this.signals = [...this.marks, ...this.lands];
      // (a run already begun: they are raised now)
      if (this.begun) for (const c of this.lands) { this.chunks.push(c); this.log.push({ raised: c }); }
      // the tower on the summit (tower.js): streamed by height; the climb is won at its top, and the fire burns at its foot
      this.tower = PA.TowerStreamer && PA.Worlds.get(this.kind).tower ? new PA.TowerStreamer(this) : null;
      if (this.tower) { const f = this.tower.foot; this.beacon.lamp = { x: f.x, y: f.y + 2.2, z: f.z }; this.beacon.dirty = true; }
      this.fresh = true;
    }

    // load the ground around the start (all: everything in reach, as tests want; later: nothing yet, so the page can
    // draw at once, and the start is settled by settle() once its ground has grown)
    begin(all, later) {
      const sp = this.spawn;
      this.begun = true;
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
      // (eager: a start shown from what was kept, snap.js, whose rock further out is a moment behind it: not waited for)
      if (this.settled || this.pending(sp.x, sp.z, NEAR) || !this.eager && this.route(sp.x, sp.z).some(([x, z]) => Math.hypot(x - sp.x, z - sp.z) < FIRST && !this.tiles.has(this.keyOf(Math.floor(x / TILE), Math.floor(z / TILE))))) return false;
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
        if (d < reach && (!best || d < best.d) && !this.tiles.has(this.keyOf(tx, tz))) best = { tx, tz, d };
      }
      return best;
    }
    budget(x, z, ms) { return Math.max(ms, this.aheadTile(x, z, HASTE) ? 16 : this.zoneAt && this.zoneAt(x, z) ? 8 : 0); }

    pending(x, z, reach) { const F = this.pool && this.pool.live ? this.pool.failed : null; return this.wanted(x, z, reach).some((w) => !(reach && reach <= SOLID ? this.firm(this.keyOf(w.tx, w.tz)) : this.tiles.has(this.keyOf(w.tx, w.tz))) && !(F && F.has(this.keyOf(w.tx, w.tz)))) || (!reach && !!(this.job || this.taking)); }

    // whether the ground the climber stands on (and any within a stride of them) is there: until it is, they wait
    // (a tile the workers could not grow is not waited for: there is only the far mountain there)
    standing(x, z) { return !(this.pool && this.pool.live) || !this.wanted(x, z, 1.5).some((w) => !this.firm(this.keyOf(w.tx, w.tz)) && !this.pool.failed.has(this.keyOf(w.tx, w.tz))); }
    // (whether a tile is there for a body: standing, and solid)
    firm(key) { const c = this.tiles.get(key); return !!c && c.solid; }

    // keep the tiles around (x, z) standing; work for up to ms milliseconds. Returns true when nothing is left to do.
    update(x, z, ms, reach) {
      const now = () => (root.performance ? root.performance.now() : Date.now()), t0 = now();
      if (!this.settled && !this.ahead.length) this.ahead = (this.auto = this.route(x, z));
      if (this.pool && this.pool.live && ms !== Infinity) return this.stream(x, z, ms, reach);
      // (the workers lost, or told to finish here, before one brought the landmarks: made here after all)
      if (this.T.lazy) this.adopt(null);
      ms = this.budget(x, z, ms);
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
      // (a tile half taken in from the workers, or half let go of, is finished first)
      for (const it of this.going.splice(0)) while (!it.next().done);
      if (this.taking) { while (!this.taking.it.next().done); this.taking = null; }
      // (and a tile only shown so far, within reach, is made solid: here every tile standing is)
      for (const c of [...this.tiles.values()]) if (!c.solid && this.distTo(c.tx, c.tz, x, z) < (reach || LOAD)) { const it = this.solidG(c); while (!it.next().done); }
      while (now() - t0 < ms) {
        if (!this.job) {
          const want = this.wanted(x, z, reach).filter((w) => !this.tiles.has(this.keyOf(w.tx, w.tz))), w = want.find((w) => w.d < 8) || this.aheadTile(x, z, 24) || want.find((w) => w.d < 16) || this.aheadTile(x, z, Infinity) || want[0];
          if (!w) { if (this.zones && this.zones.busy() && ms !== Infinity) { this.zones.step(ms - (now() - t0)); continue; } return !(this.zones && this.zones.busy()); }
          this.job = { tx: w.tx, tz: w.tz, it: this.T.tile(w.tx, w.tz) };
        }
        const r = this.job.it.next();
        if (r.done) { this.install(r.value); if (this.job.stale) this.stale.add(this.tiles.get(this.keyOf(this.job.tx, this.job.tz))); this.job = null; }
      }
      return false;
    }

    // The same with the workers growing the tiles: ask for what is wanted, most wanted first (what is within a stride
    // or two, then what lies under the way on, then the rest by how near), and take what has come into the world, the
    // nearest first, for up to ms milliseconds.
    stream(x, z, ms, reach) {
      const P = this.pool, now = () => (root.performance ? root.performance.now() : Date.now()), t0 = now();
      if (P.plan) { if (this.T.lazy) this.adopt(P.plan); P.plan = null; }
      P.watch();
      // (tiles taken in from what was kept before the plan of their day was done, snap.js, are grown again once this
      // day's is: no worker here grew them, so none would say they had gone stale)
      if (this.early && P.over) { for (const k of this.early) if (this.tiles.has(k)) { P.had.add(k); P.redo.add(k); } this.early = null; }
      // (what is far behind is let go of a slice at a time too, before anything more is taken in)
      reach = reach || this.reach || SHOW;
      const gone = Math.max(GONE, reach + 20);
      for (const t of [...this.tiles.values()]) if (!t.going && this.distTo(t.tx, t.tz, x, z) > gone) { t.going = true; this.going.push(this.dropG(t)); }
      while (this.going.length && now() - t0 < ms) if (this.going[0].next().done) this.going.shift();
      if (this.going.length) return false;
      const dist = (q) => this.distTo(q.tx, q.tz, x, z);
      for (const r of P.results.splice(0)) { const [tx, tz] = r.key.split(',').map(Number); this.inbox.push({ key: r.key, tx, tz, t: r.t }); }
      // (what came for ground since left behind is let go of)
      this.inbox = this.inbox.filter((q) => dist(q) <= gone || (P.forget(q.key), false));
      const coming = new Set(this.inbox.map((q) => q.key));
      const under = new Set(this.ahead.map(([px, pz]) => this.keyOf(Math.floor(px / TILE), Math.floor(pz / TILE))));
      const want = this.wanted(x, z, reach).map((w) => Object.assign(w, { key: this.keyOf(w.tx, w.tz) }));
      // (a tile to be grown again is wanted like any other, after those not there at all)
      const ask = want.filter((w) => !coming.has(w.key) && !P.failed.has(w.key) && (!this.tiles.has(w.key) || P.redo.has(w.key)))
        .map((w) => Object.assign(w, { p: this.tiles.has(w.key) ? 1000 + w.d : w.d < 8 ? w.d : under.has(w.key) ? 8 + w.d * 0.25 : 20 + w.d }))
        .sort((a, b) => a.p - b.p);
      P.ask(ask);
      this.ring(x, z);
      // What has come is shown at once (that costs nothing to speak of: the renderer builds its mesh in its own time).
      // One grown again takes the place of the one standing, and only while the climber is clear of it.
      for (const q of this.inbox.splice(0)) {
        const old = this.tiles.get(q.key);
        if (old && dist(q) < 12) { this.inbox.push(q); continue; }
        if (old) this.drop(old, true);
        this.show(q.t);
      }
      // Then, a slice at a time: the tiles near the climber made solid, the nearest first, and those since left well
      // behind made soft again.
      do {
        if (!this.taking) {
          let best = null;
          for (const c of this.tiles.values()) { if (c.solid || c.going) continue; const d = dist(c); if (d < SOLID && (!best || d < best.d)) best = { c, d }; }
          if (best) this.taking = { key: best.c.key, it: this.solidG(best.c) };
          else {
            const far = [...this.tiles.values()].find((c) => c.solid && !c.going && dist(c) > SOFT);
            if (!far) break;
            this.taking = { key: far.key, it: this.softG(far) };
          }
        }
        if (this.taking.it.next().done) this.taking = null;
      } while (now() - t0 < ms);
      return !ask.length && !this.inbox.length && !this.taking;
    }

    // The far ground round the climber, asked of whichever worker has nothing nearer to grow: squares of heights, one
    // sample more all round than is drawn (for the slope at the edges), raised for the renderer as they come and let go
    // of well behind. (Only over the island: what the far mountain covers.)
    ring(x, z) {
      const P = this.pool, S = this.T.summit, half = this.T.farHalf || 480, n = RING / RSTEP + 3;
      for (const r of P.fars.splice(0)) {
        const R = this.rings.get(r.key);
        if (!R || R.h) continue;
        R.h = r.h; this.log.push({ ring: R });
      }
      const dist = (i, j) => Math.hypot(Math.max(i * RING - x, 0, x - (i + 1) * RING), Math.max(j * RING - z, 0, z - (j + 1) * RING));
      for (const [k, R] of this.rings) if (dist(R.i, R.j) > RGONE || (!R.h && !P.flying.has(k))) { this.rings.delete(k); if (R.h) this.log.push({ unring: R }); }
      const want = [], ci = Math.floor(x / RING), cj = Math.floor(z / RING), r = Math.ceil(RFAR / RING) + 1;
      for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
        const d = dist(i, j), key = 'far' + i + ',' + j;
        if (d >= RFAR || this.rings.has(key) || P.failed.has(key)) continue;
        if ((i + 1) * RING < S.x - half || i * RING > S.x + half || (j + 1) * RING < S.z - half || j * RING > S.z + half) continue;
        want.push({ key, i, j, d, x0: i * RING - RSTEP, z0: j * RING - RSTEP, n, step: RSTEP });
      }
      want.sort((a, b) => a.d - b.d);
      const idle = P.ws.filter((w) => w.ready && w.q.length < 2).length;
      for (const q of want.slice(0, idle)) this.rings.set(q.key, { key: q.key, i: q.i, j: q.j, x0: q.x0, z0: q.z0, n: q.n, step: q.step, size: RING, h: null });
      P.askFar(want.slice(0, idle));
    }

    // What stands round (x, z), within r, as it could be shown again at once on another day (snap.js): the tiles as they
    // came from the workers, the far ground, and what the planner brought. And the same taken in: restore().
    snapshot(x, z, r) {
      const tiles = [];
      const P = this.pool;
      for (const c of this.tiles.values()) {
        // (not one that is to be grown again: it would be kept as it should not have been)
        if (!c.alive || this.distTo(c.tx, c.tz, x, z) > r || (P && P.redo.has(c.key))) continue;
        const B = c.bounds;
        tiles.push({ tx: c.tx, tz: c.tz, x0: B.x0, z0: B.z0, x1: B.x1, z1: B.z1, y0: B.y0, y1: B.y1, boxes: c.spec.boxes, extras: c.spec.extras, props: c.props, mesh: c.mesh, hints: c.hints, ruins: c.ruins, tops: c.tops, d: this.distTo(c.tx, c.tz, x, z) });
      }
      tiles.sort((a, b) => a.d - b.d);
      return { tiles, rings: [...this.rings.values()].filter((R) => R.h), plan: this.planned || null, tape: this.tape || null, known: this.known, far16: this.T.far16 || null, whole: !P || !P.live || P.over };
    }
    restore(S) {
      if (S.plan && this.T.lazy) this.adopt(S.plan);
      for (const t of S.tiles || []) if (!this.tiles.has(this.keyOf(t.tx, t.tz))) { this.show(t); if (this.pool) this.pool.had.add(this.keyOf(t.tx, t.tz)); if (S.whole === false) (this.early || (this.early = new Set())).add(this.keyOf(t.tx, t.tz)); }
      for (const R of S.rings || []) if (!this.rings.has(R.key)) { this.rings.set(R.key, R); this.log.push({ ring: R }); }
    }

    install(t) { const it = this.solidG(this.show(t)); while (!it.next().done); }
    // A tile as it is shown: its mesh and what stands on it, for the renderer, and what its boxes are to be (spec), not
    // yet in the world. (What was built besides the stone is drawn from boxes: stand-ins for them until it is solid.)
    show(t) {
      const W = this.world, T = this.T;
      const cx = (t.x0 + t.x1) / 2, cz = (t.z0 + t.z1) / 2, cy = (t.y0 + t.y1) / 2;
      const c = {
        key: this.keyOf(t.tx, t.tz), tx: t.tx, tz: t.tz, tile: true, seed: PA.hashInt(this.seed, t.tx * 7349 + t.tz * 131),
        place: PA.PLACES[T.placeAt(cx, cy, cz)], world: W, alive: true, dirty: false, solid: false, spec: { boxes: t.boxes, extras: t.extras || [], ramps: t.ramps || null },
        boxes: [], props: t.props, pieces: [], lanterns: [], gates: [], hints: t.hints || [], lamp: null, ruins: t.ruins || [],
        mesh: t.mesh, tops: t.tops, bounds: { x0: t.x0, x1: t.x1, z0: t.z0, z1: t.z1, y0: t.y0, y1: t.y1 }, origin: { x: t.x0, y: 0, z: t.z0 },
      };
      c.boxes = this.standIns(c);
      this.tiles.set(c.key, c); this.chunks.push(c);
      this.gatherHints();
      this.log.push({ raised: c });
      return c;
    }
    standIns(c) { return c.spec.extras.map((e) => Object.assign({ solid: true, noLedge: false, tint: 0, group: 0, st: 0 }, e, { thin: !!e.thin, extra: true, dead: false, chunk: c })); }
    // The tile made solid, a slice at a time: its boxes put in the world, then their ledges a few at a time, then the
    // seams, and what stands on the ground set down on it.
    *solidG(c) {
      if (!c.alive || c.solid) return;
      const W = this.world, t = c.spec, boxes = [];
      // (let go of meanwhile: what was put in the world is taken out again)
      const gone = () => { if (c.alive) return false; W.removeBoxes(boxes); W.reledge(this.seam(c)); return true; };
      let n = 0;
      // (as a worker sent them, numbers in a row: stream.js; or as objects, grown here)
      const P = t.boxes;
      // (the slopes a soft bank of earth is drawn as, terrain.js hillsSlope: the feet are put on them, world.js rampAt)
      if (t.ramps && W.addRamps) W.addRamps(t.ramps, c);
      if (P.a) for (let i = 0; i < P.n; i++) {
        const a = P.a, o = i * 6, sl = P.f[i] >> 1;
        const b = W.add(a[o], a[o + 1], a[o + 2], a[o + 3], a[o + 4], a[o + 5], { kind: 'wall', wild: true, noLedge: !!(P.f[i] & 1), slab: sl ? Array.from(P.s.subarray(i * 3, i * 3 + sl)) : undefined });
        b.chunk = c; boxes.push(b);
        if (!(++n & 255)) { yield; if (gone()) return; }
      }
      else for (const s of P) {
        const b = W.add(s.x0, s.y0, s.z0, s.x1, s.y1, s.z1, { kind: 'wall', wild: true, noLedge: s.noLedge, slab: s.slab });
        b.chunk = c; boxes.push(b);
        if (!(++n & 255)) { yield; if (gone()) return; }
      }
      // what was built besides the stone: bars, rungs, branches (hands only) and trunks
      for (const e of t.extras) {
        const b = W.add(e.x0, e.y0, e.z0, e.x1, e.y1, e.z1, { kind: e.kind, thin: !!e.thin, sides: e.sides, mat: e.mat });
        b.chunk = c; b.extra = true; boxes.push(b);
      }
      c.boxes = boxes;
      yield;
      // (a box given its ledges meanwhile, by a neighbour's coming or going, is not given them twice)
      for (let i = 0; i < boxes.length; i += 16) { if (gone()) return; W.addLedges(boxes.slice(i, i + 16).filter((b) => !b.dead && !b.ledges)); yield; }
      if (gone()) return;
      const seam = this.seam(c).filter((b) => b.chunk !== c);
      for (let i = 0; i < seam.length; i += 48) { W.reledge(seam.slice(i, i + 48)); yield; }
      if (gone()) return;
      // (set down already where a worker grew the tile; anything that moves is drawn again where it now is)
      for (const p of c.props) if (p.settle) { const y = p.y; this.settleProp(p); if (p.y !== y) c.dirty = true; }
      // what burns at a waymark and stands on the ground there is set down on it too, once the ground is solid
      const B = c.bounds;
      for (const m of this.signals) for (const p of m.props) {
        if (!p.settle || p.x < B.x0 || p.x >= B.x1 || p.z < B.z0 || p.z >= B.z1) continue;
        const y = p.y;
        this.settleProp(p);
        if (p.y !== y) m.dirty = true;
      }
      c.solid = true;
    }
    // (and soft again, well behind the climber: out of the world, still shown)
    *softG(c) {
      if (!c.alive || !c.solid) return;
      const W = this.world, boxes = c.boxes;
      c.solid = false; c.boxes = this.standIns(c);
      for (let i = 0; i < boxes.length; i += 256) { W.removeBoxes(boxes.slice(i, i + 256)); yield; }
      const seam = this.seam(c);
      for (let i = 0; i < seam.length; i += 48) { W.reledge(seam.slice(i, i + 48)); yield; }
      if (++this.dead >= 6) { this.dead = 0; yield; W.compact(); }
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

    // (again: one grown again is about to take its place)
    drop(c, again) {
      if (!c.alive) return;
      if (this.pool && !again) this.pool.forget(c.key);
      const W = this.world;
      c.alive = false;
      if (c.solid) { W.removeBoxes(c.boxes); W.reledge(this.seam(c)); W.compact(); }
      this.tiles.delete(c.key);
      this.chunks = this.chunks.filter((x) => x !== c);
      this.gatherHints();
      this.log.push({ dropped: c });
    }

    // the same a slice at a time: out of the tiles at once (so it may be asked for again), its boxes taken out of the
    // world a few hundred a slice, then the seams; the world's list of boxes is tidied once every few tiles
    *dropG(c) {
      if (!c.alive) return;
      const W = this.world;
      c.alive = false;
      if (this.pool) this.pool.forget(c.key);
      this.tiles.delete(c.key);
      this.chunks = this.chunks.filter((x) => x !== c);
      this.gatherHints();
      this.log.push({ dropped: c });
      if (!c.solid) return;
      for (let i = 0; i < c.boxes.length; i += 256) { W.removeBoxes(c.boxes.slice(i, i + 256)); yield; }
      const seam = this.seam(c);
      for (let i = 0; i < seam.length; i += 48) { W.reledge(seam.slice(i, i + 48)); yield; }
      if (++this.dead >= 6) { this.dead = 0; yield; W.compact(); }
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

  // the far mountain's first, roughest ground (16 m apart over the island), for the renderer
  Region.far16 = (T) => {
    const S = T.summit, half = T.farHalf || 480, n = Math.floor((2 * half) / 16) + 1, h = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = T.height(S.x - half + i * 16, S.z - half + j * 16);
    return h;
  };
  Region.RING = { size: RING, step: RSTEP, far: RFAR };
  PA.Region = Region;
})(typeof globalThis !== 'undefined' ? globalThis : this);
