// the score: it starts with the climb, runs on the audio clock, and builds only as the climber keeps going (a few
// seconds of running warms it a little; test/p_score.js runs a whole climb)
// usage: node test/probe.js test/p_music.js
module.exports = async (page) => {
  await page.evaluate(() => { PA.debug.run(1013); PA.debug.settle(); PA.debug.step(10); PA.game.snd.start();
    // (how loud the score comes out, and the whole mix)
    const s = PA.game.snd, an = (n) => { const a = s.ctx.createAnalyser(); a.fftSize = 2048; n.connect(a); const d = new Float32Array(2048); return () => { a.getFloatTimeDomainData(d); let pk = 0, sq = 0; for (const v of d) { pk = Math.max(pk, Math.abs(v)); sq += v * v; } return [pk, Math.sqrt(sq / d.length)]; }; };
    window.__mus = an(s.music.out); window.__mix = an(s.master); window.__lv = { mp: 0, mr: 0, xp: 0, xr: 0 };
  });
  const realtime = (sec, keys, speed) => page.evaluate(async ([sec, keys, speed]) => {
    for (const k of keys) PA.debug.key(k, true);
    const t0 = performance.now();
    let last = performance.now();
    while (performance.now() - t0 < sec * 1000) {
      const now = performance.now(), p = PA.game.player.pos;
      // (carried along the pier toward the summit at speed, as if running)
      if (speed) PA.debug.tp(p.x + speed * (now - last) / 1000, p.y + speed * 0.3 * (now - last) / 1000, p.z);
      PA.debug.step(1, Math.max(1 / 120, (now - last) / 1000)); last = now;
      { const [a, b] = window.__mus(), [c, d] = window.__mix(), L = window.__lv; L.mp = Math.max(L.mp, a); L.mr = Math.max(L.mr, b); L.xp = Math.max(L.xp, c); L.xr = Math.max(L.xr, d); } await new Promise((r) => setTimeout(r, 12));
    }
    for (const k of keys) PA.debug.key(k, false);
    const s = PA.game.snd, m = s.music, lv = Object.fromEntries(Object.entries(window.__lv).map(([k, v]) => [k, +v.toFixed(3)])); window.__lv = { mp: 0, mr: 0, xp: 0, xr: 0 };
    return { lv, ctx: s.ctx && s.ctx.state, err: s.err ? String(s.err) : null, samples: Object.keys(s.buf || {}), music: m ? { heat: +m.heat.toFixed(3), tier: m.tier, level: +m.level.toFixed(2), drive: +m.drive.toFixed(2), steps: m.i, combo: m.combo, mode: m.mode, on: m.on } : null, alt: PA.debug.info().alt, pos: PA.debug.info().pos.map((v) => +v.toFixed(1)) };
  }, [sec, keys, speed || 0]);
  console.log('standing', JSON.stringify(await realtime(3, [])));
  console.log('standing again', JSON.stringify(await realtime(1, [])));
  console.log('driving up and on', JSON.stringify(await realtime(6, [], 6)));
  console.log('layers', JSON.stringify(await page.evaluate(() => { const m = PA.game.snd.music; return { tier: m.tier, heat: m.heat, gains: Object.fromEntries(Object.entries(m.L).map(([k, g]) => [k, +g.gain.value.toFixed(3)])), out: m.out.gain.value, lp: m.lp.frequency.value, duck: m.duck.gain.value, master: PA.game.snd.master.gain.value }; })));
  console.log('after', JSON.stringify(await realtime(6, [])));
};
