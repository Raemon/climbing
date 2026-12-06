'use strict';
const path = require('path');
for (const f of ['core', 'world', 'player', 'places', 'gen']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA;
const N = +process.argv[2] || 12;
let fails = 0;
for (const id of Object.keys(PA.PLACES)) {
  let tb = 0, tl = 0, tt = 0, att = 0, miss = 0, exp = 0, types = {}, hmax = 0, hmin = 0;
  for (let s = 1; s <= N; s++) {
    const t0 = Date.now();
    let L;
    try { L = PA.genLevel(id, s * 1013); } catch (e) { fails++; console.log(id, 'seed', s, 'FAILED', e.message); continue; }
    tt += Date.now() - t0; tb += L.world.boxes.length; tl += L.world.ledges.length; att += L.attempt;
    for (const r of L.route) types[r.road[0] + ':' + r.type] = (types[r.road[0] + ':' + r.type] || 0) + 1;
    hmax += L.bounds.y1; hmin += L.bounds.y0;
    // every intended hold must exist as a ledge of the intended class
    const out = [];
    for (const e of L.expect) {
      exp++;
      L.world.ledgesNear(e.x, e.z, 0.6, out);
      let ok = false;
      for (const l of out) {
        if (Math.abs(l.y - e.y) > 0.01) continue;
        const px = l.alongZ ? l.e : PA.clamp(e.x, l.lo, l.hi), pz = l.alongZ ? PA.clamp(e.z, l.lo, l.hi) : l.e;
        if (Math.hypot(px - e.x, pz - e.z) < 0.08 && l.cls === e.cls) ok = true;
      }
      if (!ok) { miss++; if (miss < 4) console.log('  missing hold', id, s, JSON.stringify(e)); }
    }
    if (L.gates.length !== (id === 'summit' ? 1 : 1 + (PA.PLACES[id].high ? 1 : 0) + (PA.PLACES[id].hidden ? 1 : 0))) console.log('  gate count wrong', id, s, L.gates.length);
  }
  console.log(id.padEnd(10), 'boxes', (tb / N) | 0, 'ledges', (tl / N) | 0, 'ms', (tt / N) | 0, 'retries', att, 'holds', exp, 'missing', miss, 'y', (hmin / N).toFixed(0), '..', (hmax / N).toFixed(0));
  console.log('   ', Object.keys(types).sort().map((k) => k + ' ' + types[k]).join(', '));
}
console.log('fails', fails);
process.exit(fails ? 1 : 0);
