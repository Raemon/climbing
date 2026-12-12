// Walks the climber along the way in, from the pier head over the shoals, into Saltgrave and up its roofs to the tower,
// at running speed with the page's own frame loop running (tiles stream as they would in play), and logs frame
// intervals, long tasks, what each frame spent its time on, and what the renderer holds.
// usage: SEED=1013 node test/probe.js test/p_walk_town.js
module.exports = async (page) => {
  const seed = process.env.SEED !== undefined ? +process.env.SEED : 1013, speed = +process.env.SPEED || 6;
  await page.evaluate(({ seed, speed }) => {
    const g = PA.game;
    PA.debug.run(seed);
    const H = g.region.T.harbour, F = H.F;
    // waypoints (s, t, top)
    const wp = [];
    for (const e of H.path) { const t = (e.t0 + e.t1) / 2; wp.push([e.s0 + 0.3, e.kind === 'quay' ? wp[wp.length - 1][1] : t, e.top], [e.s1 - 0.3, e.kind === 'quay' ? wp[wp.length - 1][1] : t, e.top]); }
    for (const h of H.houses) { const t = (h.t0 + h.t1) / 2; wp.push([h.s0 + 0.3, t, h.top], [h.s1 - 0.3, t, h.top]); }
    const tw = H.tower, tt = (tw.t0 + tw.t1) / 2;
    wp.push([tw.s0 + 0.3, tt, tw.top], [tw.s1 + 3, tt, tw.top], [tw.s1 + 30, tt, tw.top + 10]);
    const segs = []; let L = 0;
    for (let i = 1; i < wp.length; i++) { const a = wp[i - 1], b = wp[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); segs.push({ a, b, l, L }); L += l; }
    const M = (window.M = { d: 0, L, frames: [], longs: [], done: false, samples: [], slowSteps: [] });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) M.longs.push({ t: e.startTime, d: e.duration, s: M.s }); }).observe({ entryTypes: ['longtask'] });
    // time what a frame does
    const acc = (M.acc = { tick: 0, update: 0, pump: 0, drain: 0, draw: 0, tickFar: 0, tile: 0, build: 0 });
    const wrap = (o, k, key) => { const f = o[k]; o[k] = function () { const t0 = performance.now(); try { return f.apply(this, arguments); } finally { acc[key] += performance.now() - t0; } }; };
    const rr = g.R.r; rr.info.autoReset = false; const rend = rr.render.bind(rr); let pc = 0, pt = 0;
    rr.render = function (sc, cam) { const c0 = rr.info.render.calls, t0 = rr.info.render.triangles; rend(sc, cam); pc += rr.info.render.calls - c0; pt += rr.info.render.triangles - t0; };
    M.perFrame = () => { const o = { calls: pc, tris: pt }; pc = 0; pt = 0; return o; }; M.pf = [];
    wrap(g, 'draw', 'draw'); wrap(g, 'tick', 'tick');
    wrap(g.region, 'update', 'update'); wrap(g.R, 'pump', 'pump'); wrap(g, 'drain', 'drain'); wrap(g.R, 'tickFar', 'tickFar');
    const T = g.region.T, tile = T.tile;
    T.tile = function (tx, tz) { const it = tile.call(this, tx, tz); let tot = 0, mx = 0; return { next() { const t0 = performance.now(); const r = it.next(); const d = performance.now() - t0; tot += d; mx = Math.max(mx, d); acc.tile += d; if (d > 100) M.slowSteps.push({ what: 'tile', k: tx + ',' + tz, d: +d.toFixed(0), s: +M.s.toFixed(1) }); if (r.done) (M.tiles = M.tiles || []).push({ k: tx + ',' + tz, tot: +tot.toFixed(0), mx: +mx.toFixed(0), s: +M.s.toFixed(1) }); return r; } }; };
    const bc = g.R.buildChunk;
    g.R.buildChunk = function* (rec, ver) { const it = bc.call(this, rec, ver); let tot = 0; while (true) { const t0 = performance.now(); const r = it.next(); const d = performance.now() - t0; tot += d; acc.build += d; if (d > 100) M.slowSteps.push({ what: 'build', k: rec.lvl.key, d: +d.toFixed(0), s: +M.s.toFixed(1) }); if (r.done) { (M.builds = M.builds || []).push({ k: rec.lvl.key, tot: +tot.toFixed(0), s: +M.s.toFixed(1) }); return r.value; } yield; } };
    let last = 0; M.s = wp[0][0];
    const step = (now) => {
      if (M.done) return;
      requestAnimationFrame(step);
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; if (last) M.frames.push({ t: now, dt: now - last, s: M.s }); M.pf.push(M.perFrame()); last = now;
      M.d = Math.min(L, M.d + dt * speed);
      let sg = segs[segs.length - 1]; for (const q of segs) if (M.d < q.L + q.l) { sg = q; break; }
      const k = sg.l ? (M.d - sg.L) / sg.l : 1, s = sg.a[0] + (sg.b[0] - sg.a[0]) * k, t = sg.a[1] + (sg.b[1] - sg.a[1]) * k, top = k < 0.5 ? sg.a[2] : sg.b[2];
      M.s = s;
      const [x, z] = F.at(s, t);
      PA.debug.tp(x, top + 0.02, z); g.yaw = Math.atan2(-F.a[0], -F.a[1]);
      if (M.d >= L) { M.endT = (M.endT || now); if (now - M.endT > 8000) M.done = true; }
    };
    requestAnimationFrame(step);
    g.manual = false;
    M.sample = () => {
      const r = g.R.r, i = r.info, f = M.frames.splice(0), d = f.map((x) => x.dt).sort((a, b) => a - b);
      const o = { s: +M.s.toFixed(0), d: +M.d.toFixed(0), L: +L.toFixed(0), state: g.state, place: g.chunk && g.chunk.place && g.chunk.place.id, n: f.length, med: d.length ? +d[d.length >> 1].toFixed(0) : 0, max: d.length ? +d[d.length - 1].toFixed(0) : 0,
        heap: performance.memory ? +(performance.memory.usedJSHeapSize / 1e6).toFixed(0) : 0, geo: i.memory.geometries, tex: i.memory.textures, calls: M.pf.length ? Math.max(...M.pf.map((x) => x.calls)) : 0, ktris: M.pf.length ? +(Math.max(...M.pf.map((x) => x.tris)) / 1000).toFixed(0) : 0, dyn: +g.R.dyn.toFixed(2), px: rr.domElement.width + 'x' + rr.domElement.height, prog: i.programs ? i.programs.length : 0,
        scene: g.R.scene.children.length, tiles: g.region.tiles.size, chunks: g.region.chunks.length, rchunks: g.R.chunks.size, jobs: g.R.jobs.length, regionJob: !!g.region.job, world: g.region.world.boxes ? g.region.world.boxes.length : -1 };
      M.pf.length = 0;
      for (const k in acc) { o[k] = +acc[k].toFixed(0); acc[k] = 0; }
      return o;
    };
  }, { seed, speed });
  const t0 = Date.now(), limit = (+process.env.LIMIT || 600) * 1000;
  while (Date.now() - t0 < limit) {
    await new Promise((r) => setTimeout(r, +process.env.EVERY || 3000));
    const a = Date.now();
    const o = await page.evaluate(() => M.sample());
    o.rt = Date.now() - a;
    const extra = await page.evaluate(() => { const l = M.longs.splice(0), ss = M.slowSteps.splice(0); return { longs: l.length, longMax: l.length ? Math.max(...l.map((x) => x.d)).toFixed(0) : 0, slow: ss.slice(0, 6), done: M.done }; });
    console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', JSON.stringify(o), 'long', extra.longs, extra.longMax, extra.slow.length ? JSON.stringify(extra.slow) : '');
    if (extra.done) break;
  }
  const tiles = await page.evaluate(() => (M.tiles || []).sort((a, b) => b.tot - a.tot).slice(0, 8));
  const builds = await page.evaluate(() => (M.builds || []).sort((a, b) => b.tot - a.tot).slice(0, 8));
  console.log('slowest tiles', JSON.stringify(tiles));
  console.log('slowest builds', JSON.stringify(builds));
};
