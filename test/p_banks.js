// the feet on banks of earth drawn as slopes (terrain.js hillsSlope): a body walked and run up the shore of 1013 along
// the way, seen from behind; for each foot, at the lowest point of each step (once every quarter second), how far the
// sole is over the ground as drawn (world.js rampAt over the boxes) and over the boxes themselves
// usage: node test/probe.js test/p_banks.js   (SEED, WORLD; RUN=1 to run)
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 1013, world = process.env.WORLD || 'fells', run = !!process.env.RUN;
  await page.evaluate(([seed, world]) => { PA.debug.run(seed, world); PA.debug.settle(); PA.debug.step(30); PA.debug.third(true); }, [seed, world]);
  const out = await page.evaluate(([run]) => {
    const g = PA.game, T = g.region.T, rt = T.route(), dx = rt[1][0] - rt[0][0], dz = rt[1][1] - rt[0][1], yaw = Math.atan2(-dx, -dz);
    PA.debug.look(yaw, -0.2); PA.debug.key('f', true); if (run) PA.debug.key('run', true);
    const w = g.player.world, B = g.R.body, ANK = 0.078, gaps = [], boxGaps = [], ramps = [];
    const ground = (x, y, z) => { const t = w.raycast(x, y + 0.6, z, 0, -1.6, 0); return t <= 1 ? y + 0.6 - 1.6 * t : null; };
    const low = [1e9, 1e9], lowB = [1e9, 1e9]; let stretch = 0, bend = 9; const LEG = 0.38 + 0.38;
    for (let f = 0; f < 60 * 8; f++) {
      PA.debug.step(1);
      B.legs.forEach((L, i) => {
        const p = L.pos, gb = ground(p.x, p.y, p.z);
        // (the knee: how far the hip is from the foot over the leg's length, 1 straight; and the knee's angle, 180 straight)
        if (L.hip && L.knee) {
          stretch = Math.max(stretch, L.hip.distanceTo(p) / LEG);
          const a = L.hip.clone().sub(L.knee).normalize(), b = p.clone().sub(L.knee).normalize();
          bend = Math.min(bend, Math.PI - Math.acos(Math.max(-1, Math.min(1, a.dot(b)))));
        }
        if (gb === null) return;
        const gd = w.rampAt ? w.rampAt(p.x, p.z, gb) : gb;
        low[i] = Math.min(low[i], p.y - ANK - gd); lowB[i] = Math.min(lowB[i], p.y - ANK - gb);
        if (gd > gb + 0.01) ramps.push(1);
      });
      if (f % 15 === 14) { for (let i = 0; i < 2; i++) { if (low[i] < 1e8) { gaps.push(low[i]); boxGaps.push(lowB[i]); } low[i] = lowB[i] = 1e9; } }
    }
    PA.debug.key('f', false); PA.debug.key('run', false);
    const q = (a, k) => { const s = a.slice().sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(k * s.length))].toFixed(3); };
    const abs = gaps.map(Math.abs);
    return { n: gaps.length, onRamp: ramps.length, drawn: { p50: q(abs, 0.5), p90: q(abs, 0.9), max: q(abs, 1), within3cm: +(abs.filter((v) => v < 0.03).length / abs.length).toFixed(2) }, boxes: { p50: q(boxGaps.map(Math.abs), 0.5), p90: q(boxGaps.map(Math.abs), 0.9) }, knee: { maxStretch: +stretch.toFixed(3), minBendDeg: +(bend * 180 / Math.PI).toFixed(1) }, pos: [g.player.pos.x, g.player.pos.y, g.player.pos.z].map((v) => +v.toFixed(1)) };
  }, [run]);
  console.log(JSON.stringify(out));
  await shot('banks-' + seed);
};
