// hangs.js — the holds of each cliff on the fastest way, one at a time, with the game's body hung from them: what the
// feet find there (ground, a hold, smear, nothing) and what it costs or gives back a second; and the face as a climb:
// the lowest hold against a standing reach, and the line up that needs the shortest step from hold to hold.
// Seconds a cliff, on the cliffs kept by cliffs.js (run `node tools/survey/cliffs.js <world> <seed>` once first).
//   node tools/survey/hangs.js <world> <seed> [cliff]
'use strict';
const path = require('path'), fs = require('fs');
const G = require('./gen'), C = require('./cliffs');
G.load();
const D = require('../../test/drive'), { run } = require('../../test/harness');

function probe(world, seed, only) {
  const list = JSON.parse(fs.readFileSync(path.join(G.ROOT, 'test', 'out', 'survey', 'cliffs-' + world + '-' + seed + '.json'), 'utf8'));
  const T = G.make(world, seed), tiles = new G.Tiles(T), out = [];
  list.forEach((c, ci) => {
    if (only !== undefined && ci !== only) return;
    const W = C.local(T, tiles, c.face.x, c.face.z, 14), H = c.top - c.foot.y;
    // (the face: the way the most holds between 2 m over the foot and 1 m under the top look)
    const all = W.ledgesNear(c.face.x, c.face.z, 4, [], c.foot.y + 0.3, c.top - 0.3).filter((L) => L.hi - L.lo >= 0.06);
    const by = {};
    for (const L of all) if (L.y > c.foot.y + 2 && L.y < c.top - 1) { const k = L.nx + ',' + L.nz; by[k] = (by[k] || 0) + 1; }
    const nk = Object.keys(by).sort((a, b) => by[b] - by[a])[0];
    if (!nk) { out.push({ ci, foot: c.foot.y, H, none: true }); return; }
    const [nx, nz] = nk.split(',').map(Number), tx = -nz, tz = nx, t0 = c.face.x * tx + c.face.z * tz;
    // (and its plane: the middle of where those holds stand out to; only holds within a metre of it, 4 m either side)
    const es = all.filter((L) => L.nx === nx && L.nz === nz && L.y > c.foot.y + 2 && L.y < c.top - 1).map((L) => L.e * (L.alongZ ? nx : nz)).sort((a, b) => a - b), e0 = es[es.length >> 1];
    const hs = [];
    for (const L of all) {
      if (L.nx !== nx || L.nz !== nz || Math.abs(L.e * (L.alongZ ? nx : nz) - e0) > 1) continue;
      // (a hold every 0.3 m along a ledge)
      for (let t = L.lo + 0.03; t <= L.hi - 0.03 + 1e-6; t += 0.3) {
        const x = L.alongZ ? L.e : t, z = L.alongZ ? t : L.e;
        if (Math.abs(x * tx + z * tz - t0) > 4) continue;
        hs.push({ x, y: L.y, z, a: x * tx + z * tz - t0, cls: L.cls - (L.len < 0.09 ? 0.5 : 0), r: (L.y - c.foot.y) / H });
      }
    }
    // the body hung from each (both hands), settled half a second
    let ground = 0, rest = 0, n = 0;
    const feet = {};
    for (const h of hs) {
      const pl = D.hang(W, h.x, h.y, h.z, nx, nz);
      if (!pl) { h.feet = 'x'; continue; }
      let dr = 0;
      run(pl, 0.5, (t, w) => { w.yaw = Math.atan2(nx, nz); w.pitch = 0.3; dr = pl.drain; });
      h.feet = pl.feet; h.drain = dr; n++;
      feet[pl.feet] = (feet[pl.feet] || 0) + 1;
      if (dr > 0.1) ground++; else if (dr > 0) rest++;
    }
    // the line that needs the shortest longest step: holds within 0.9 m along the face of one another
    const start = hs.filter((h) => h.y - c.foot.y <= 2.35 && Math.abs(h.a) < 4);
    const lowest = hs.reduce((m, h) => Math.min(m, h.y - c.foot.y), 99);
    const need = new Map();
    const q = start.map((h) => { need.set(h, Math.max(0, h.y - c.foot.y - 2.35)); return h; });
    let top = Infinity;
    while (q.length) {
      q.sort((a, b) => need.get(a) - need.get(b));
      const h = q.shift(), m = need.get(h);
      if (c.top - h.y <= 0.85) { top = Math.min(top, Math.max(m, c.top - h.y)); continue; }
      for (const g of hs) {
        if (g === h || Math.abs(g.a - h.a) > 0.9 || g.y < h.y - 0.6) continue;
        const v = Math.max(m, g.y - h.y);
        if (!need.has(g) || v < need.get(g) - 1e-6) { need.set(g, v); q.push(g); }
      }
    }
    // the rests up the face: shares of its height where a hang gives stamina back
    const rests = [...new Set(hs.filter((h) => h.drain > 0).map((h) => Math.round(h.r * 20) / 20))].sort((a, b) => a - b);
    out.push({ ci, foot: Math.round(c.foot.y * 10) / 10, H: Math.round(H * 10) / 10, n: [nx, nz], holds: hs.length, hung: n, feet, ground, rest, lowest: Math.round(lowest * 100) / 100, step: Math.round(top * 100) / 100, rests, stretch: c.stretch });
  });
  return out;
}

if (require.main === module) {
  const [world, seed, one] = process.argv.slice(2);
  for (const r of probe(world, +seed, one === undefined ? undefined : +one)) {
    if (r.none) { console.log('  #' + r.ci + ' foot ' + r.foot + ' high ' + r.H + ': no face found'); continue; }
    console.log('  #' + r.ci + ' foot ' + String(r.foot).padStart(5) + ' high ' + String(r.H).padStart(4) + '  holds ' + String(r.holds).padStart(3) + '  feet ' + JSON.stringify(r.feet) + '  stand-rests ' + r.ground + ' hand-rests ' + r.rest + '  lowest ' + r.lowest + ' m  longest step on best line ' + r.step + ' m  rests at ' + r.rests.join(' ') + '  ' + r.stretch);
  }
}
module.exports = { probe };
