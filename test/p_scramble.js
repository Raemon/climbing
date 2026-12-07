// the climber going up steep rocky ground, seen from behind (the play camera) and from the side, a frame every few
// ticks; and how deep any part of a free hand goes into the rock while it does (it should not)
// usage: node test/probe.js test/p_scramble.js   (SEED=7, FRAMES=8, EVERY=6, ONLY=behind,side,first)
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 7, frames = +process.env.FRAMES || 8, every = +process.env.EVERY || 6;
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null, want = (n) => !only || only.includes(n);
  const got = require('./spot').findScrambleSpot(seed);
  console.log('scramble at', JSON.stringify(got));
  if (!got) return;
  await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(10); }, seed);
  // deepest point of a hand that is not holding on, inside the rock
  await page.evaluate(() => {
    window.__clip = () => {
      const g = PA.game, w = g.region.world, pts = [[0, 0.004, 0.012], [0, -0.004, -0.055], [0, -0.004, -0.11]];
      let worst = 0;
      g.R.hands.hands.forEach((H, i) => {
        if (g.player.hands[i].state === 'grip') return;
        for (const p of pts) {
          const v = new THREE.Vector3(p[0], p[1], p[2]).applyQuaternion(H.quat).add(H.pos);
          for (const b of w.query(v.x - 1e-3, v.y - 1e-3, v.z - 1e-3, v.x + 1e-3, v.y + 1e-3, v.z + 1e-3, [])) {
            worst = Math.max(worst, Math.min(v.x - b.x0, b.x1 - v.x, v.y - b.y0, b.y1 - v.y, v.z - b.z0, b.z1 - v.z));
          }
        }
      });
      return worst;
    };
  });
  const views = [['behind', null], ['side', [Math.PI * 0.62, 3.2, 1.0]], ['first', null]].filter(([n]) => want(n));
  for (const [name, side] of views) {
    await page.evaluate(([sp, third]) => {
      PA.debug.third(third); PA.debug.go(sp.x, sp.z, sp.yaw); PA.debug.settle(); PA.debug.look(sp.yaw, third ? -0.05 : -0.35); PA.debug.step(30);
    }, [got, name !== 'first']);
    await page.evaluate(() => PA.debug.key('f', true));
    let deep = 0, line = '';
    const tick = () => page.evaluate(() => {
      PA.debug.step(1);
      const c = PA.game.R.hands.hands.map((H) => !H.plant || !H.plant.ok ? '.' : H.plant.t < 1 ? (H.plant.lip ? 'l' : 'f') : (H.plant.lip ? 'L' : 'F')).join('');
      return [window.__clip(), c];
    });
    for (let k = 0; k < frames; k++) {
      for (let j = 0; j < every; j++) { const [d, c] = await tick(); deep = Math.max(deep, d); line += c + ' '; }
      if (side) await page.evaluate(([ang, dist, up]) => {
        const p = PA.game.player, y = p.bodyYaw + ang, c = p.pos.y + 0.8;
        PA.debug.view(p.pos.x - Math.sin(y) * dist, c + up, p.pos.z - Math.cos(y) * dist, p.pos.x, c, p.pos.z, 45);
      }, side);
      await shot(`scr_${name}_${k}`);
    }
    await page.evaluate(() => PA.debug.key('f', false));
    const info = await page.evaluate(() => ({ scr: PA.game.R.body.scramble.toFixed(2), plants: PA.game.R.hands.hands.map((H) => H.plant && H.plant.ok ? (H.plant.lip ? 'lip' : 'flat') : '-') }));
    console.log(name, 'deepest hand point in rock', deep.toFixed(3), JSON.stringify(info));
    console.log('  hands each tick (left right; L/l a lip held/on the way, F/f flat rock, . none):', line);
  }
};
