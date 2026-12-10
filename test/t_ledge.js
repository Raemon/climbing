'use strict';
// Broken ledges: a bench along the foot of a riser, broken by a notch too wide to jump, with a straight face above it.
// A body that runs along the bench beside the face, jumps at the notch and keeps running must get across on the
// face (a wallrun) and land on the far side; one that only jumps, with no wall beside it, must fall short.
const path = require('path');
const { run } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'terrain', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA;
const N = +process.argv[2] || 1, VERBOSE = !!process.env.VERBOSE;

let tried = 0, crossed = 0, jumped = 0, fails = 0;
for (let s = 1; s <= N; s++) {
  const R = new PA.Region(s * 6007), T = R.T, S = T.summit, st = T.start, found = [];
  for (let si = Math.floor((Math.min(st.x, S.x) - 40) / 24); si <= Math.floor((Math.max(st.x, S.x) + 40) / 24); si++) {
    for (let sj = Math.floor((Math.min(st.z, S.z) - 40) / 24); sj <= Math.floor((Math.max(st.z, S.z) + 40) / 24); sj++) {
      for (const Ru of T.ruins.site(si, sj)) if (Ru.ledge) found.push(Ru);
    }
  }
  for (const Ru of found.slice(0, 2)) {
    const L = Ru.ledge;
    // b: how far out of the face to run (a body's half width and a little)
    const at = (a, b) => (L.alongX ? [a, L.bw + L.sb * b] : [L.bw + L.sb * b, a]);
    for (const dir of [1, -1]) {
      for (const wall of [true, false]) {
        const a0 = dir > 0 ? L.a0 + 0.4 : L.a1 - 0.4, jumpAt = dir > 0 ? L.g0 - 0.45 : L.g1 + 0.45, land = dir > 0 ? L.g1 : L.g0;
        const [x, z] = at(a0, wall ? 0.4 : 2.4);
        R.update(x, z, Infinity);
        const pl = new PA.Player(R.world), fx = L.alongX ? dir : 0, fz = L.alongX ? 0 : dir, yaw = Math.atan2(-fx, -fz);
        pl.reset({ x, y: R.groundAt(x, z) + 0.05, z, yaw });
        const y0 = pl.pos.y;
        let jumpedAt = -1, over = false, wr = false;
        const res = run(pl, 5, (t, w, p) => {
          const a = L.alongX ? p.pos.x : p.pos.z;
          w.yaw = yaw; w.pitch = 0; w.mz = 1; w.mx = 0; w.run = true; w.crouch = false; w.grab[0] = w.grab[1] = false;
          if (jumpedAt < 0 && (a - jumpAt) * dir > 0) jumpedAt = t;
          w.jump = jumpedAt >= 0 && t - jumpedAt < 0.15;
          if (p.mode === 'wallrun') wr = true;
          if (p.onGround && jumpedAt >= 0 && t - jumpedAt > 0.2) { over = (a - land) * dir > 0 && p.pos.y > y0 - 0.6; return 'stop'; }
          if (p.mode === 'dead' || p.pos.y < y0 - 3) return 'stop';
        });
        if (wall) { tried++; if (over) crossed++; } else if (over) jumped++;
        if (VERBOSE || (wall && !over)) console.log('seed', s, '#' + found.indexOf(Ru), 'ledge at', Ru.x.toFixed(1), Ru.z.toFixed(1), 'gap', (L.g1 - L.g0).toFixed(1), dir > 0 ? '+' : '-', wall ? 'by the face' : 'away from it', over ? 'crossed' : 'fell', wr ? '(wallran)' : '', res.events.map((e) => e.type).filter((t) => t !== 'step').join(','));
      }
    }
  }
}
console.log('ledges run', tried, 'crossed on the face', crossed, 'crossed by jumping alone', jumped);
if (!tried || crossed < tried * 0.75) { console.log('FAIL: too few crossed'); fails++; }
if (jumped > tried * 0.1) { console.log('FAIL: jumped across without the face'); fails++; }
if (fails) process.exit(1);
