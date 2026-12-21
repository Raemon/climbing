// stream.js — the rock grown off the page's thread. A pool of workers, each with the run's terrain made again from the
// page's own generator source, grows the tiles; the page only asks for them, most wanted first, and takes the finished
// ones in. Where the terrain has zone jobs (the Haar's town, hill, mid and high places) one more worker, the planner,
// does those and hands each one's work straight to the tile workers; a tile that needs a job not yet handed over is
// put back ('wait') and asked for again once more of the plan has arrived. Nothing here is ever generated on the
// page's thread: with no workers to be had the pool is not live, and the region grows its tiles itself as it used to.
(function (root) {
  'use strict';
  const PA = root.PA;

  // (the workers' own code: written out as text after the generator's source, so it may use nothing from this scope)
  function workerMain() {
    let T = null;
    const PA = self.PA, post = (m, tr) => self.postMessage(m, tr || []);
    const make = (d) => PA.Worlds.make(d.world, d.seed, d.era);
    // a planned job's work, as it comes in parts from the planner
    function plan(port) {
      const parts = new Map();
      port.onmessage = (e) => {
        const m = e.data;
        try {
          if (m.done) { T.remote.waits = false; post({ installed: true, over: true }); return; }
          else {
            const got = parts.get(m.key) || { items: [] };
            parts.set(m.key, got);
            for (const x of m.items) got.items.push(x);
            if (!m.last) return;
            parts.delete(m.key);
            const j = (T.zoneJobs || []).find((x) => x.key === m.key);
            if (j) j.install({ items: got.items, meta: m.meta });
            // (tiles grown here before this job's pieces were known, over ground it has pieces on, are grown again)
            if (T.stale && T.stale.length) post({ stale: T.stale.splice(0).map((R) => [R.box.x0, R.box.z0, R.box.x1, R.box.z1]) });
          }
          post({ installed: true });
        } catch (err) { post({ fail: String((err && err.stack) || err) }); }
      };
    }
    self.onmessage = (e) => {
      const d = e.data;
      try {
        if (d.init && d.role === 'plan') {
          T = make(d);
          // (first what the page's own terrain left for it to bring: the landmarks and the tower)
          if (d.plan && T.plan) post({ plan: T.plan() });
          // (a sign of life to the page every second or two of the work, and each job's work to the tile workers)
          for (const m of PA.Zones.pack(T)) { if (m.tick) post({ tick: true }); else for (const p of e.ports) p.postMessage(m); }
          for (const p of e.ports) p.postMessage({ done: true });
          post({ planDone: true });
        } else if (d.init) {
          T = make(d);
          T.remote = { waits: !!e.ports.length };
          if (e.ports.length) plan(e.ports[0]);
          // (the first of them hands the page what its own terrain left for it to bring: the landmarks and the tower)
          if (d.plan && T.plan) post({ plan: T.plan() });
          post({ ready: true });
        } else if (d.nowait) { T.remote.waits = false; post({ installed: true, over: true }); }
        else if (d.bring) { if (T.plan) post({ plan: T.plan() }); }
        else if (d.far) {
          // the ground's height on a coarse grid ([x0, z0, n a side, step]): the rock from further off than its tiles reach
          const [x0, z0, n, step] = d.far, h = new Float32Array(n * n);
          for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = T.height(x0 + i * step, z0 + j * step);
          post({ id: d.id, far: h }, [h.buffer]);
        } else if (d.tile) {
          const it = T.tile(d.tile[0], d.tile[1]);
          for (;;) {
            const r = it.next();
            if (r.done) {
              const t = r.value;
              post({ id: d.id, tile: t }, PA.Stream.finish(t));
              break;
            }
            if (r.value === 'wait') { post({ id: d.id, wait: true }); break; }
          }
        }
      } catch (err) { post({ id: d.id, fail: String((err && err.stack) || err) }); }
    };
  }

  // A tile as it leaves whoever grew it (a worker; or the build, baking the start the page first opens on): what stands
  // on its ground set down on it, the rock's bevel worked out, its boxes as numbers in a row. Returns the buffers to
  // hand over with it.
  function finish(t) {
    const m = t.mesh;
    // (what stands on the ground set down on it: region.js settleProp, from the tile's own stone)
    for (const p of t.props) {
      if (!p.settle) continue;
      if (p.y0 === undefined) p.y0 = p.y;
      let y = -1e9;
      for (const b of t.boxes) if (b.x0 < p.x + 0.05 && b.x1 > p.x - 0.05 && b.z0 < p.z + 0.05 && b.z1 > p.z - 0.05 && Math.abs(b.y1 - p.y0) <= 0.5 && b.y1 > y) y = b.y1;
      if (y > -1e8) p.y = y;
    }
    // (and how far each corner of the rock is blunted, which the renderer would else work out as it builds the tile)
    if (PA.Rock && PA.Rock.bevel) m.bevel = PA.Rock.bevel(m.pos, m.nrm, 0.1, 0.025);
    // (the boxes as numbers in a row, not thousands of objects: six to a box, a: whether it has no ledge and
    // how long its slab's vector is, f; and that vector, s. Region.solidG reads them back)
    const B = t.boxes, n = B.length, a = new Float64Array(n * 6), f = new Uint8Array(n), s = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) {
      const b = B[i], sl = b.slab;
      a[i * 6] = b.x0; a[i * 6 + 1] = b.y0; a[i * 6 + 2] = b.z0; a[i * 6 + 3] = b.x1; a[i * 6 + 4] = b.y1; a[i * 6 + 5] = b.z1;
      f[i] = (b.noLedge ? 1 : 0) | ((sl ? sl.length : 0) << 1);
      if (sl) for (let k = 0; k < sl.length && k < 3; k++) s[i * 3 + k] = sl[k];
    }
    t.boxes = { n, a, f, s };
    return [m.pos.buffer, m.nrm.buffer, m.shade.buffer, m.mat.buffer, m.earth.buffer, t.tops.buffer, a.buffer, f.buffer, s.buffer].concat(m.bevel ? [m.bevel.buffer] : [], m.paint ? [m.paint.buffer] : [], m.soft ? [m.soft.buffer] : [], t.ramps ? [t.ramps.buffer] : []);
  }

  const DEPTH = 2, now = () => (root.performance ? root.performance.now() : Date.now());
  class Pool {
    // (src: the page's generator source, build.js; n: how many tile workers, else by the machine's cores. Made before
    // the page's own terrain is, so the workers lay theirs out while the page lays out its own: o.plans: whether the
    // world has zone jobs for a planner, o.lazy: whether the page's terrain leaves its landmarks to be brought)
    constructor(seed, src, world, era, o, n) {
      this.live = false; this.ws = []; this.planner = null; this.url = null; this.plan = null;
      // tiles come (key, tile); keys put back until more of the plan arrives; keys the workers could not grow; keys
      // had from a worker; keys of those to be grown again; keys being grown now
      this.fars = []; this.results = []; this.blocked = new Set(); this.failed = new Set(); this.had = new Set(); this.redo = new Set(); this.flying = new Set();
      if (!src || !root.Worker || !root.Blob || !root.URL) return;
      const plans = !!o.plans && !!root.MessageChannel, T = { seed: seed >>> 0, lazy: !!o.lazy };
      this.planDone = 0; this.planAt = 0; this.planned = !!o.planned;
      const cores = (root.navigator && root.navigator.hardwareConcurrency) || 4;
      n = n || Math.max(1, Math.min(3, cores - (plans ? 2 : 1)));
      try {
        this.url = root.URL.createObjectURL(new root.Blob([src, '\n;(' + workerMain.toString() + ')();'], { type: 'text/javascript' }));
        const init = (this.init = { init: true, seed: T.seed, world, era }), ports = [];
        this.restarts = 0;
        for (let i = 0; i < n; i++) {
          const ch = plans ? new root.MessageChannel() : null;
          if (ch) ports.push(ch.port1);
          this.ws.push(this.hire(i === 0 && !!T.lazy && !plans && !o.planned, ch && ch.port2));
        }
        if (plans) {
          this.planner = new root.Worker(this.url);
          this.planAt = now();
          this.planner.onmessage = (e) => { const m = e.data; this.planAt = now(); if (m.plan) { this.plan = m.plan; this.planned = true; } else if (m.fail) this.unplanned(m.fail); else if (m.planDone) { this.planDone = now(); this.rest(); } };
          this.planner.onerror = () => this.unplanned('the planner stopped');
          this.planner.postMessage(Object.assign({ role: 'plan', plan: !!T.lazy && !o.planned }, init), ports);
        }
        this.live = true;
      } catch (err) { this.drop(); }
    }
    // a tile worker (plan: it is to bring the landmarks and the tower; port: the planner's end, else it makes the zone
    // jobs its tiles need itself)
    hire(plan, port) {
      // (q: what it has been handed and not yet answered: a tile in hand and one waiting, so a slow frame leaves it busy)
      const w = { w: new root.Worker(this.url), ready: false, q: [], port: !!port, over: !port, at: now() };
      w.w.onmessage = (e) => this.take(w, e.data);
      w.w.onerror = (e) => this.lost(w, (e && e.message) || 'stopped');
      w.w.postMessage(Object.assign({ role: 'tile', plan }, this.init), port ? [port] : []);
      return w;
    }
    // A tile worker that stopped is replaced by a new one, and the tile it was on asked for again: the page's thread
    // never takes the work over. (Only when they keep stopping are the workers given up, and the region grows its
    // tiles itself as it does without them.)
    lost(w, why) {
      if (!this.live || !this.ws.includes(w)) return;
      if (root.console) root.console.warn('onsight: tile worker lost (' + why + '), ' + (this.restarts + 1) + ' so far');
      try { w.w.terminate(); } catch (err) { /* gone already */ }
      for (const k of w.q) this.flying.delete(k);
      if (++this.restarts > 8) { this.drop(); return; }
      try { this.ws[this.ws.indexOf(w)] = this.hire(!this.plan && !this.planned, null); } catch (err) { this.drop(); }
    }
    // (the planner's work is done, and every tile worker it handed it to has said it has it all: it is let go of, and
    // what it held with it. over: whether no tile is waiting on a plan any more)
    rest() {
      if (!this.planner || !this.planDone || this.ws.some((w) => w.port && !w.over)) return;
      try { this.planner.terminate(); } catch (err) { /* gone already */ }
      this.planner = null;
    }
    get over() { return !this.planner && this.ws.every((w) => w.over); }
    // Nothing is waited for for ever: a tile worker with work in hand and not a word for a minute is taken for lost; a
    // planner silent for two, or whose last word has not reached a tile worker within twenty seconds, is done without.
    watch() {
      if (!this.live) return;
      const t = now();
      for (const w of this.ws.slice()) if (w.q.length && t - w.at > 60000) this.lost(w, 'no answer in a minute');
      if (this.planner && (t - this.planAt > 120000 || (this.planDone && t - this.planDone > 20000))) this.unplanned('no word of the plan');
    }
    // (with no planner the tile workers do the zone jobs their tiles need themselves; and where it had not yet brought
    // the landmarks and the tower, one of them is asked to)
    unplanned(why) {
      if (root.console) root.console.warn('onsight: planner lost: ' + why);
      if (this.planner) { try { this.planner.terminate(); } catch (err) { /* gone already */ } this.planner = null; }
      for (const w of this.ws) if (!w.over) w.w.postMessage({ nowait: true });
      if (!this.planned && this.ws[0]) this.ws[0].w.postMessage({ bring: true });
    }
    take(w, m) {
      if (!this.live) return;
      w.at = now();
      if (m.plan) { this.plan = m.plan; this.planned = true; return; }
      if (m.ready) { w.ready = true; return; }
      if (m.installed) { this.blocked.clear(); if (m.over) { w.over = true; this.rest(); } return; }
      if (m.stale) {
        const TILE = PA.Terrain.TILE;
        for (const [x0, z0, x1, z1] of m.stale) for (let tx = Math.floor(x0 / TILE); tx <= Math.floor(x1 / TILE); tx++) for (let tz = Math.floor(z0 / TILE); tz <= Math.floor(z1 / TILE); tz++) if (this.had.has(tx + ',' + tz)) this.redo.add(tx + ',' + tz);
        return;
      }
      if (m.id === undefined) { if (m.fail) this.lost(w, m.fail); return; }
      w.q = w.q.filter((k) => k !== m.id); this.flying.delete(m.id);
      if (m.far) { this.fars.push({ key: m.id, h: m.far }); return; }
      if (m.fail) { if (root.console) root.console.error('onsight: tile ' + m.id + ' could not be grown: ' + m.fail); this.failed.add(m.id); }
      else if (m.wait) this.blocked.add(m.id);
      else { this.had.add(m.id); this.redo.delete(m.id); this.results.push({ key: m.id, t: m.tile }); }
    }
    // hand the idle workers the most wanted tiles (want: [{ key, tx, tz }], most wanted first) not being grown already
    ask(want) {
      if (!this.live) return;
      let i = 0;
      // (the idle first, then a second for each: the most wanted are never left waiting behind another)
      for (let depth = 0; depth < DEPTH; depth++) for (const w of this.ws) {
        if (!w.ready || w.q.length !== depth) continue;
        while (i < want.length && (this.flying.has(want[i].key) || this.blocked.has(want[i].key) || this.failed.has(want[i].key))) i++;
        if (i >= want.length) return;
        const q = want[i++];
        w.q.push(q.key); this.flying.add(q.key);
        w.w.postMessage({ tile: [q.tx, q.tz], id: q.key });
      }
    }
    // (and, any worker still idle after that, the far ground most wanted: far: [{ key, x0, z0, n, step }])
    askFar(far) {
      if (!this.live) return;
      let i = 0;
      for (const w of this.ws) {
        if (!w.ready || w.q.length >= DEPTH) continue;
        while (i < far.length && (this.flying.has(far[i].key) || this.failed.has(far[i].key))) i++;
        if (i >= far.length) return;
        const q = far[i++];
        w.q.push(q.key); this.flying.add(q.key);
        w.w.postMessage({ far: [q.x0, q.z0, q.n, q.step], id: q.key });
      }
    }
    forget(key) { this.had.delete(key); this.redo.delete(key); }
    drop() {
      this.live = false; this.results.length = 0; this.flying.clear();
      for (const w of this.ws) { try { w.w.terminate(); } catch (err) { /* gone already */ } }
      if (this.planner) { try { this.planner.terminate(); } catch (err) { /* gone already */ } }
      this.ws = []; this.planner = null;
      if (this.url) { root.URL.revokeObjectURL(this.url); this.url = null; }
    }
  }
  PA.Stream = { Pool, workerMain, finish };
})(typeof globalThis !== 'undefined' ? globalThis : this);
