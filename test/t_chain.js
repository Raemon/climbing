'use strict';
// Climbs whole mountains the way the game streams them: one shared world, each stretch raised from the last one's
// way on before the climber gets there, stretches far behind taken away. Checks every way on gets something beyond it,
// that intended holds survive their neighbours, and that the seams are flush.
const path = require('path');
for (const f of ['core', 'world', 'player', 'places', 'gen', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA;
const N = +process.argv[2] || 10;
let fails = 0, worst = 0, raised = 0, ms = 0, blocked = 0;

function missingHolds(lvl) {
  const out = [];
  let miss = 0;
  for (const e of lvl.expect) {
    lvl.world.ledgesNear(e.x, e.z, 0.6, out);
    let ok = false;
    for (const l of out) {
      if (Math.abs(l.y - e.y) > 0.01) continue;
      const px = l.alongZ ? l.e : PA.clamp(e.x, l.lo, l.hi), pz = l.alongZ ? PA.clamp(e.z, l.lo, l.hi) : l.e;
      if (Math.hypot(px - e.x, pz - e.z) < 0.08 && l.cls === e.cls) ok = true;
    }
    if (!ok) miss++;
  }
  return miss;
}

for (let s = 1; s <= N; s++) {
  const rng = new PA.RNG(s * 31);
  const R = new PA.Region(s * 977);
  let t0 = Date.now();
  let c = R.begin('cistern');
  R.raiseAhead(c);
  const path = [c.id];
  let dt = Date.now() - t0; ms += dt; worst = Math.max(worst, dt); raised++;
  while (c && !c.place.final) {
    const ahead = c.gates.filter((g) => g.dest);
    for (const g of ahead) if (!g.child) { blocked++; console.log('seed', s, c.key, g.road, 'way on blocked'); }
    const open = ahead.filter((g) => g.child);
    if (!open.length) { fails++; break; }
    const g = rng.pick(open), next = g.child;
    if (Math.abs(next.boxes[0].y1 - g.next.y) > 1e-6) { fails++; console.log('seed', s, next.key, 'seam height off'); }
    t0 = Date.now();
    const { raised: up } = R.enter(next);
    dt = Date.now() - t0; ms += dt; worst = Math.max(worst, dt); raised += up.length;
    c = next; path.push(c.id);
    let miss = 0;
    for (const l of R.chunks) miss += missingHolds(l);
    if (miss) { fails++; console.log('seed', s, 'at', c.key, 'missing intended holds', miss); }
  }
  console.log('seed', s, path.join(' > '), '| loaded', R.chunks.length, 'boxes', R.world.boxes.length, 'killY', R.world.killY.toFixed(0), 'top', c ? c.bounds.y1.toFixed(0) : '-');
}
console.log('stretches raised', raised, 'avg ms per step', (ms / raised).toFixed(0), 'worst step ms', worst, 'blocked', blocked, 'fails', fails);
if (fails || blocked) process.exit(1);
