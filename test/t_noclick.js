'use strict';
// Climbing takes hands. A body that only runs and jumps (and kicks off walls and vaults, which need no button) is let
// loose at the foot of risers all over the mountain, heading uphill and trying everything it can without grabbing.
// It must not get up a riser: the faces have nothing to stand on, and are taller than a jump, a kick and a vault.
const path = require('path');
const { run } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'terrain', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA;
const N = +process.argv[2] || 3, VERBOSE = !!process.env.VERBOSE;

// spots on a bench a few metres short of the next riser up
function feet(T, n, rng) {
  const out = [], S = T.summit, st = T.start;
  for (let i = 0; i < 4000 && out.length < n; i++) {
    const f = rng.range(0.1, 0.9), x = st.x + (S.x - st.x) * f + rng.range(-40, 40), z = st.z + (S.z - st.z) * f + rng.range(-40, 40);
    const o = T.heightG(x, z), fr = o[4] - Math.floor(o[4]), dAbove = (1 - fr) / o[6];
    if (o[5] < 5 || dAbove < 2 || dAbove > 5 || T.crevasseAt(x, z).hw > 0) continue;
    const gl = Math.hypot(o[1], o[2]) || 1;
    out.push({ x, z, dx: o[1] / gl, dz: o[2] / gl, band: Math.floor(o[4]) });
  }
  // and at the foot of what was built against risers: shafts, trees, facings, scaffolds
  for (let si = -12; si <= 12 && out.length < n + 6; si++) for (let sj = -12; sj <= 12 && out.length < n + 6; sj++) {
    for (const R of T.ruins.site(si, sj)) {
      if (!/shaft|tree|facing|scaffold/.test(R.kind) || !R.hints.length || !rng.chance(0.3)) continue;
      const h = R.hints[0], o = T.heightG(h.x, h.z), gl = Math.hypot(o[1], o[2]) || 1;
      out.push({ x: h.x, z: h.z, dx: o[1] / gl, dz: o[2] / gl, kind: R.kind, band: Math.floor(o[4]) });
    }
  }
  return out;
}

const kinds = {};
let tried = 0, escaped = 0, worst = 0;
for (let s = 1; s <= N; s++) {
  const R = new PA.Region(s * 977), T = R.T, rng = new PA.RNG(s * 31);
  for (const F of feet(T, 8, rng)) {
    R.update(F.x, F.z, Infinity);
    const W = R.world, y0 = R.groundAt(F.x, F.z);
    if (y0 < -100) continue;
    const pl = new PA.Player(W);
    pl.reset({ x: F.x, y: y0 + 0.05, z: F.z, yaw: Math.atan2(-F.dx, -F.dz) });
    const start = pl.pos.y;
    let best = start, band = 0, phase = 0, yaw = Math.atan2(-F.dx, -F.dz), lastP = { x: F.x, z: F.z }, stuckT = 0;
    const res = run(pl, 45, (t, w, p) => {
      if (p.mode === 'dead') return 'stop';
      // how many risers above the one it started under it has got (counted where it stands on the mountain's rock)
      if (p.onGround) {
        best = Math.max(best, p.pos.y);
        // (on the bench itself: not in a recess of the face, or down in a gully that cuts through it)
        const o = T.heightG(p.pos.x, p.pos.z), fr = o[4] - Math.floor(o[4]);
        if (o[5] > 4 && p.pos.y > start + 3 && fr < 0.9 && Math.abs(p.pos.y - o[0]) < 1) band = Math.max(band, Math.floor(o[4]) - F.band);
      }
      // every few seconds: a new heading, roughly uphill, and a run-up from a little way back
      const k = Math.floor(t / 3);
      if (k !== phase) { phase = k; yaw = Math.atan2(-F.dx, -F.dz) + rng.range(-1.3, 1.3); }
      const tt = t - k * 3;
      w.yaw = tt < 0.7 ? yaw + Math.PI : yaw; w.pitch = 0;
      w.mz = 1; w.mx = 0; w.run = true;
      w.jump = tt > 0.7 && ((Math.floor(t * 8) % 3) === 0 || Math.hypot(p.vel.x, p.vel.z) < 1.5);
      w.crouch = false;
      // follow a wall run through, if one starts
      w.grab[0] = w.grab[1] = false;
    });
    tried++;
    for (const e of res.events) if (e.type === 'kick' || e.type === 'mantle' || e.type === 'wallrunStart' || e.type === 'jump') kinds[e.type] = (kinds[e.type] || 0) + 1;
    const gain = best - start;
    worst = Math.max(worst, gain);
    if (band > 0) escaped++;
    if (VERBOSE || band > 0) console.log('seed', s, F.kind || 'rock', 'at', F.x.toFixed(1), F.z.toFixed(1), 'gained', gain.toFixed(2), 'm');
  }
}
console.log('moves tried', JSON.stringify(kinds));
console.log('tries', tried, 'got up a riser without hands', escaped, 'worst gain', worst.toFixed(2), 'm');
if (!tried || escaped > Math.max(1, tried * 0.05)) { console.log('FAIL'); process.exit(1); }
