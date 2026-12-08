// the mark of where a free hand would land: a white line along the edge, as wide as the hand (four fingers, then two)
// usage: node test/probe.js test/p_mark.js
module.exports = async (page, shot) => {
  await page.evaluate(() => { PA.debug.run(7); PA.debug.settle(); PA.debug.step(20); PA.debug.look(PA.game.yaw, -0.15); PA.debug.step(5); });
  for (const two of [false, true]) {
    await page.evaluate((two) => {
      const p = PA.game.player, e = p.eye, f = { x: -Math.sin(PA.game.yaw), z: -Math.cos(PA.game.yaw) };
      const x = e.x + f.x * 0.7, z = e.z + f.z * 0.7, y = e.y - 0.25, alongZ = Math.abs(f.x) > Math.abs(f.z);
      const L = { alongZ, e: alongZ ? x : z, lo: (alongZ ? z : x) - (two ? 0.03 : 0.5), hi: (alongZ ? z : x) + (two ? 0.03 : 0.5), y, nx: alongZ ? -Math.sign(f.x) : 0, nz: alongZ ? 0 : -Math.sign(f.z), cls: 2 };
      p.findGrip = () => ({ L, x, y, z, nx: L.nx, nz: L.nz, cls: 2, two });
      PA.debug.step(20);
    }, two);
    await shot(two ? 'mark_two' : 'mark');
  }
};
