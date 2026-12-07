// one riser face, photographed from further and further off along the same line: its colours and marks should hold
// steady as the climber comes nearer, only gaining detail
// usage: SEED=7 node test/probe.js test/p_approach.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 7;
  await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5); }, seed);
  const face = await page.evaluate(() => {
    const T = PA.game.region.T, S = T.summit, st = T.start;
    for (let i = 0; i < 20000; i++) {
      const f = 0.12 + ((i * 0.618) % 0.4), x = st.x + (S.x - st.x) * f + Math.sin(i * 7.1) * 40, z = st.z + (S.z - st.z) * f + Math.cos(i * 5.3) * 40;
      const o = T.heightG(x, z), fr = o[4] - Math.floor(o[4]), above = (1 - fr) / o[6];
      if (o[5] < 8 || above < 2.2 || above > 3 || T.crevasseAt(x, z).hw > 0 || T.C.sparse(x, z)) continue;
      // the riser rises uphill of the spot: (fx, fz) is the way to it
      const gl = Math.hypot(o[1], o[2]) || 1, fx = o[1] / gl, fz = o[2] / gl;
      // level ground all the way back from the face, so every photograph looks at it from the same height
      if ([5, 10, 20, 30, 40].some((d) => Math.abs(T.heightG(x - fx * d, z - fz * d)[0] - o[0]) > 2.5)) continue;
      const y = PA.debug.go(x, z, Math.atan2(-fx, -fz));
      if (Math.abs(PA.game.region.groundAt(x - fx * 20, z - fz * 20) - y) > 3) continue;
      return { x, z, fx, fz, ty: y + 3.2 };
    }
  });
  console.log('face', JSON.stringify(face));
  if (!face) return;
  for (const d of [40, 20, 10, 5, 2.5]) {
    const at = await page.evaluate(({ face, d }) => {
      const x = face.x - face.fx * (d - 2.5), z = face.z - face.fz * (d - 2.5);
      const y = PA.debug.go(x, z), eye = y + 1.6, yaw = Math.atan2(-face.fx, -face.fz);
      PA.debug.settle(); PA.debug.look(yaw, Math.atan2(face.ty - eye, d)); PA.debug.step(30); PA.debug.look(yaw, Math.atan2(face.ty - eye, d)); PA.debug.step(2);
      return { d, y };
    }, { face, d });
    console.log(JSON.stringify(at));
    await shot('approach_' + d);
  }
};
