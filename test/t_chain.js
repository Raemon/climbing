'use strict';
// Streams the mountain the way the game does, walking up from the shore (the first quarter of the way to the summit,
// far enough that tiles are let go of; END=1 for the whole way): tiles grown ahead, let go of behind, and the ledges
// along every seam kept exactly as if the whole world had been worked out at once. On the saved tiles of seed 977
// (test/fixtures); more seeds, LIVE=1 or END grow the island as it is now.
const path = require('path');
for (const f of ['core', 'noise', 'world', 'player', 'places', 'ruins', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA;
const fixtures = require('./fixtures/make');
const N = +process.argv[2] || 1, END = +process.env.END || 0.25, LIVE = !!process.env.LIVE || END > 0.25;
let fails = 0;

const sig = (W) => W.ledges.map((L) => [L.y, L.e, L.lo, L.hi, L.cls, L.nx, L.nz].map((v) => v.toFixed(3)).join(',')).sort().join('|');

for (let s = 1; s <= N; s++) {
  const R = s === 1 && !LIVE ? fixtures.region('chain') : new PA.Region(s * 977, 'haar'), T = R.T, S = T.summit, st = T.start;
  R.begin(true);
  let worst = 0, most = 0, steps = 0;
  for (let f = 0.05; f <= END + 1e-4; f += 0.05) {
    const x = st.x + (S.x - st.x) * f, z = st.z + (S.z - st.z) * f, t0 = Date.now();
    R.update(x, z, Infinity);
    worst = Math.max(worst, Date.now() - t0); most = Math.max(most, R.tiles.size); steps++;
    for (const t of R.tiles.values()) if (R.distTo(t.tx, t.tz, x, z) > 64) { fails++; console.log('seed', s, 'kept a far tile'); }
  }
  // the streamed ledges are the ledges a fresh pass over the same boxes finds
  const streamed = sig(R.world), n = R.world.nLedges;
  R.world.buildLedges();
  const fresh = sig(R.world);
  if (streamed !== fresh || n !== R.world.nLedges) { fails++; console.log('seed', s, 'streamed ledges differ from a fresh pass', n, R.world.nLedges); }
  const dead = R.world.boxes.filter((b) => b.dead).length;
  if (dead) { fails++; console.log('seed', s, dead, 'dead boxes left in the world'); }
  console.log('seed', s, 'steps', steps, 'most tiles', most, 'boxes', R.world.boxes.length, 'ledges', n, 'worst step ms', worst);
}
console.log('fails', fails);
if (fails) process.exit(1);
