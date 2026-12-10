'use strict';
// The Tablelands' cliffs take hands. A body that only runs and jumps (and kicks off walls and vaults, which need no
// button) is let loose a few metres short of faces five metres and more tall, all the way up the island, heading at the
// face and trying everything it can without grabbing. It must not get onto the top: the holds are for hands alone, and
// the faces are taller than a jump, a kick and a vault. (Going round is another matter: a body that wanders more than
// a few metres to either side has left the face, and that try is over.)
// usage: node test/t_tablelands_hands.js [seeds]    VERBOSE=1 for every try
const { run } = require('./harness');
const { census, PA } = require('./tl_census');
const N = +process.argv[2] || 2, VERBOSE = !!process.env.VERBOSE;

const kinds = {};
let tried = 0, escaped = 0;
for (let s = 1; s <= N; s++) {
  const seed = s * 1013, T = new PA.TerrainB(seed), rng = new PA.RNG(s * 31);
  // faces with holds on them, a few metres apart, spread over the whole climb
  const faces = census(T).faces.filter((f) => !f.blank && f.top - f.y >= 5);
  const picked = [];
  for (let i = 0; i < 400 && picked.length < 12; i++) {
    const f = faces[rng.int(0, faces.length - 1)];
    if (f && !picked.some((g) => Math.hypot(g.x - f.x, g.z - f.z) < 10)) picked.push(f);
  }
  const R = new PA.Region(seed, 'tablelands');
  for (const F of picked) {
    // a few metres back from its foot, facing it
    const back = rng.range(2.5, 5), x = F.x - F.dx * back, z = F.z - F.dz * back;
    R.update(x, z, Infinity);
    const y0 = R.groundAt(x, z);
    if (y0 < -100 || Math.abs(y0 - F.y) > 1.5) continue;
    const pl = new PA.Player(R.world), face = Math.atan2(-F.dx, -F.dz);
    pl.reset({ x, y: y0 + 0.05, z, yaw: face });
    let up = false, yaw = face, phase = -1;
    const res = run(pl, 30, (t, w, p) => {
      if (p.mode === 'dead') return 'stop';
      // across the face, and how far along it
      const along = (p.pos.x - F.x) * F.dx + (p.pos.z - F.z) * F.dz, side = -(p.pos.x - F.x) * F.dz + (p.pos.z - F.z) * F.dx;
      if (Math.abs(side) > 4) return 'stop';
      if (p.onGround && along > 0 && p.pos.y > F.top - 0.6) { up = true; return 'stop'; }
      // every few seconds a new line at the face, and a run-up from a little way back
      const k = Math.floor(t / 3);
      if (k !== phase) { phase = k; yaw = face + rng.range(-0.9, 0.9); }
      const tt = t - k * 3;
      w.yaw = tt < 0.6 ? yaw + Math.PI : yaw; w.pitch = 0;
      w.mz = 1; w.mx = 0; w.run = true;
      w.jump = tt > 0.6 && ((Math.floor(t * 8) % 3) === 0 || Math.hypot(p.vel.x, p.vel.z) < 1.5);
      w.crouch = false;
      w.grab[0] = w.grab[1] = false;
    });
    tried++;
    for (const e of res.events) if (e.type === 'kick' || e.type === 'mantle' || e.type === 'wallrunStart' || e.type === 'jump') kinds[e.type] = (kinds[e.type] || 0) + 1;
    if (up) escaped++;
    if (VERBOSE || up) console.log('seed', s, 'face at', F.x.toFixed(1), F.z.toFixed(1), (F.top - F.y).toFixed(1), 'm tall', up ? 'GOT UP WITHOUT HANDS' : 'held');
  }
}
console.log('moves tried', JSON.stringify(kinds));
console.log('tries', tried, 'got up a face without hands', escaped);
if (tried < 8 || escaped > 0) { console.log('FAIL'); process.exit(1); }
