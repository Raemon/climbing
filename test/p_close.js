// up close: a riser face with its insets and pockets, and a few of the things built on the mountain
// usage: SEED=7 node test/probe.js test/p_close.js
module.exports = async (page, shot) => {
  const seed = +process.env.SEED || 7;
  await page.evaluate((seed) => { PA.debug.run(seed); PA.debug.settle(); PA.debug.step(5); }, seed);
  // a face: a spot on a bench a couple of metres short of a tall riser, looking at it
  const face = await page.evaluate(() => {
    const T = PA.game.region.T, S = T.summit, st = T.start;
    for (let i = 0; i < 4000; i++) {
      const f = 0.2 + ((i * 0.618) % 0.5), x = st.x + (S.x - st.x) * f + Math.sin(i * 7.1) * 40, z = st.z + (S.z - st.z) * f + Math.cos(i * 5.3) * 40;
      const o = T.heightG(x, z), fr = o[4] - Math.floor(o[4]), above = (1 - fr) / o[6];
      if (o[5] < 8 || above < 2.2 || above > 3 || T.crevasseAt(x, z).hw > 0 || T.C.sparse(x, z)) continue;
      const yaw = Math.atan2(-o[1], -o[2]);
      PA.debug.go(x, z, yaw); PA.debug.settle(); PA.debug.look(yaw, 0.45); PA.debug.step(3);
      return { x, z, drop: o[5] };
    }
  });
  console.log('face', JSON.stringify(face));
  await shot('close_face');
  // built things: stand back from each and look at it
  for (const want of ['scaffold', 'tower', 'hall', 'tree', 'bar crossing', 'facing', 'colonnade', 'shaft']) {
    const got = await page.evaluate((want) => {
      const T = PA.game.region.T, st = T.start;
      for (let r = 0; r < 14; r++) for (let si = -r; si <= r; si++) for (let sj = -r; sj <= r; sj++) {
        if (Math.max(Math.abs(si), Math.abs(sj)) !== r) continue;
        for (const R of T.ruins.site(Math.floor(st.x / 24) + si, Math.floor(st.z / 24) + sj)) {
          if (!R.kind.includes(want) || !R.box) continue;
          const cx = (R.box.x0 + R.box.x1) / 2, cz = (R.box.z0 + R.box.z1) / 2, o = T.heightG(cx, cz), gl = Math.hypot(o[1], o[2]) || 1;
          const d = Math.max(R.box.x1 - R.box.x0, R.box.z1 - R.box.z0) * 0.7 + 4, x = cx + (o[1] / gl) * -d, z = cz + (o[2] / gl) * -d;
          const yaw = Math.atan2(x - cx, z - cz);
          PA.debug.go(x, z, yaw); PA.debug.settle();
          PA.debug.look(yaw, 0.3); PA.debug.step(3);
          return { kind: R.kind, x: cx, z: cz };
        }
      }
      return null;
    }, want);
    console.log(want, JSON.stringify(got));
    if (got) await shot('close_' + want.replace(' ', '_'));
  }
};
