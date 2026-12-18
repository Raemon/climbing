// Sound on, the score driven to its top tier at a place two fifths of the way up: every tier is reached, no frame throws
// and the sound catches no error of its own.
// usage: node test/probe.js test/p_audio.js
module.exports = async (page) => {
  const errs = []; page.on('pageerror', (e) => errs.push(e.message + ' @ ' + ((e.stack || '').split('\n')[1] || '').trim()));
  await page.waitForFunction(() => window.PA && PA.game && PA.game.region.settled, null, { timeout: 120000 });
  const r = await page.evaluate(async () => {
    const g = PA.game, out = { frames: 0, thrown: [], tiers: [] }, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    g.R.r.render = function () {}; g.R.r.compile = function () {};
    g.free = true; g.begin();                       // starts the sound
    await sleep(1500);
    out.ctx = g.snd.ctx ? g.snd.ctx.state : 'none'; out.music = !!g.snd.music; out.samples = g.snd.buf ? Object.keys(g.snd.buf).length : 0;
    const adv = g.advance.bind(g); g.advance = function (dt) { try { adv(dt); out.frames++; } catch (e) { if (out.thrown.length < 6) out.thrown.push(String(e && e.message) + ' @ ' + String((e && e.stack) || '').split('\n').slice(1, 4).map((l) => l.trim().replace(/file:.*index.html/, '')).join(' < ')); throw e; } };
    const reg = g.region, S = reg.T.summit, sp = reg.spawn, D = Math.hypot(S.x - sp.x, S.z - sp.z), k = 0.42, x = sp.x + (S.x - sp.x) * k, z = sp.z + (S.z - sp.z) * k;
    const iv = setInterval(() => { let y = reg.groundAt(x, z); if (!(y > -5)) y = reg.T.height(x, z); PA.debug.tp(x, y + 0.05, z); const m = g.snd.music; if (m) { m.heat = 1; m.idle = 0; } }, 30);
    for (let i = 0; i < 40; i++) { await sleep(1000); const m = g.snd.music; out.tiers.push(m ? m.tier : -1); }
    clearInterval(iv);
    out.err = g.snd.err ? String(g.snd.err.stack || g.snd.err).split("\n").slice(0, 9).map((l) => l.trim().replace(/file:.*index.html/, "")).join(" < ") : null; out.progress = g.snd.music ? +g.snd.music.progress.toFixed(2) : null; out.shep = !!(g.snd.music && g.snd.music.shep);
    return out;
  });
  console.log(JSON.stringify(r).slice(0, 1800)); console.log('page errors:', JSON.stringify(errs.slice(0, 5)).slice(0, 900));
};
