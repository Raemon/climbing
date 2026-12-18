// The rock streamed from the workers (stream.js), in the page: runs from the start toward the summit at 7 m/s and logs, every
// five seconds, what the page's own script cost a frame (drawing left out), how often the climber had to wait, and the pool's state.
// NODRAW=1 leaves the drawing out (the renderer still builds its meshes), so a headless browser's frames come at full rate.
// usage: WORLD=haar|fells LIMIT=150 NODRAW=1 node test/probe.js test/p_stream.js
module.exports = async (page) => {
  const world = process.env.WORLD || 'haar';
  await page.evaluate(({ world, nodraw }) => {
    const g = PA.game; g.manual = true; g.newRun(1013, undefined, world); g.free = true; g.wantPlay = true;
    const M = (window.M = { js: [], held: 0, d: 0, errs: [] });
    const adv = g.advance.bind(g), draw = g.draw.bind(g); let dr = 0;
    g.draw = nodraw ? function () { g.R.pump(5); } : function () { const a = performance.now(); draw.apply(null, arguments); dr += performance.now() - a; };
    g.advance = function (dt) { dr = 0; const a = performance.now(); adv(dt); M.js.push(performance.now() - a - dr); };
    g.manual = false;
    let last = 0, started = false;
    const step = (now) => {
      requestAnimationFrame(step);
      const reg = g.region, T = reg.T; if (!reg.settled) return;
      if (!started) { started = true; g.play(); g.fade = 0; g.fadeTo = 0; M.sp = { x: reg.spawn.x, z: reg.spawn.z }; M.t0 = now; }
      const sp = M.sp, S = T.summit, D = Math.hypot(S.x - sp.x, S.z - sp.z), dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
      const p = g.player.pos, ok = reg.standing(p.x, p.z); if (!ok) M.held++; else M.d = Math.min(D - 20, M.d + dt * 7);
      const x = sp.x + (S.x - sp.x) * M.d / D, z = sp.z + (S.z - sp.z) * M.d / D; let y = reg.groundAt(x, z); if (!(y > -5)) y = Math.max(0.5, T.height(x, z));
      PA.debug.tp(x, y + 0.02, z);
    };
    requestAnimationFrame(step);
    M.sample = () => { const reg = g.region, P = reg.pool, j = M.js.splice(0).sort((a, b) => a - b), h = M.held; M.held = 0; return { d: +M.d.toFixed(0), settled: reg.settled, frames: j.length, jsMed: j.length ? +j[j.length >> 1].toFixed(1) : 0, jsP95: j.length ? +j[Math.floor(j.length * 0.95)].toFixed(1) : 0, jsMax: j.length ? +j[j.length - 1].toFixed(1) : 0, held: h, over16: j.filter((v) => v > 16).length, tiles: reg.tiles.size, solid: [...reg.tiles.values()].filter((c) => c.solid).length, rings: g.R.rings ? g.R.rings.size : 0, inbox: reg.inbox.length, live: P && P.live, ready: P ? P.ws.filter((w) => w.ready).length : 0, flying: P ? P.flying.size : 0, blocked: P ? P.blocked.size : 0, failed: P ? P.failed.size : 0, redo: P ? P.redo.size : 0, planner: !!(P && P.planner) }; };
  }, { world, nodraw: !!process.env.NODRAW });
  const t0 = Date.now();
  while (Date.now() - t0 < (+process.env.LIMIT || 150) * 1000) { await new Promise((r) => setTimeout(r, 5000)); console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', JSON.stringify(await page.evaluate(() => M.sample()))); }
};
