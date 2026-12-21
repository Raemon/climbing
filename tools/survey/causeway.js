// causeway.js — the Causeway's columns measured near the way up, in seconds: how big the tops are, how far apart, and
// where a body that falls into a cleft can get out.
//   node tools/survey/causeway.js <world> <seed> [--png out.png] [--r metres: 30] [--gaps out.json: every pair's narrowest gap, for cw_gaps.js]
// Every half metre within r of the way across the Causeway's field: a top (which cluster of columns, the strip left whole
// at a cliff, a waymark's mesa), or a cleft floor; and how far it is up its bench (metres past the cliff below).
//   tops     per cluster, the widest disc inside its top (p10/50/90); thin: top cells in no 1 m disc wholly of top (ASKS 9)
//   gaps     between each pair of neighbouring clusters, the narrowest edge-to-edge distance (the jump a body takes) and
//            the difference in height there
//   clefts   a flood fill of the floors: a body walks (up to a catch, 2.8 m, from cell to cell), and gets out onto a top
//            where its wall is a catch (2.8 m), a kick (4.0 m; any face, which is generous), or a face T.blank() leaves
//            holds on. The shallow zone: W.causeway's shallow metres past the 5.5 m strip at the foot of a bench (13 where
//            the world has none). Pass: from the shallow zone a way out within 3 m; from past the ramp no way out but in the
//            shallow zone or the ramp (where the walls rise from a catch to past a kick), and none by holds; no cell shut in.
'use strict';
const G = require('./gen');
const args = process.argv.slice(2), world = args[0] || 'fells', seed = +(args[1] || 1013);
const opt = (k, d) => (args.indexOf(k) >= 0 ? args[args.indexOf(k) + 1] : d);
const pngAt = opt('--png', null), R = +opt('--r', 30), H = 0.5;
const PA = G.load(), T = G.make(world, seed);
new G.Tiles(T).get(Math.floor(T.start.x / PA.Terrain.TILE), Math.floor(T.start.z / PA.Terrain.TILE));
const K = T.W.causeway, SH = K ? K.shallow : [13, 8], RAMP = K ? K.ramp : 9, STRIP = 5.5;
const rt = T.route(), o = new Float64Array(T._g.length), FL = T.fellLand;
const pts = [];
for (let i = 0; i + 1 < rt.length; i++) {
  const [ax, az] = rt[i], [bx, bz] = rt[i + 1], L = Math.hypot(bx - ax, bz - az);
  for (let s = 0; s < L; s += 2) { const x = ax + ((bx - ax) * s) / L, z = az + ((bz - az) * s) / L; T.heightG(x, z, o); if (T._fk === 'pillars') pts.push([x, z]); }
}
if (!pts.length) { console.log(world + ':' + seed + ' the way does not cross the Causeway'); process.exit(0); }
let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
for (const [x, z] of pts) { x0 = Math.min(x0, x - R); x1 = Math.max(x1, x + R); z0 = Math.min(z0, z - R); z1 = Math.max(z1, z + R); }
const NX = Math.ceil((x1 - x0) / H), NZ = Math.ceil((z1 - z0) / H), NN = NX * NZ;
// id: NaN unseen, -2 a cleft, -1 the strip or other ground, a cluster's id, or -100-k a mesa
const id = new Float64Array(NN).fill(NaN), top = new Float64Array(NN).fill(NaN), up = new Float64Array(NN), dn = new Float64Array(NN), zoneA = new Float64Array(NN);
const CX = (i) => x0 + (i + 0.5) * H, CZ = (j) => z0 + (j + 0.5) * H;
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
  const x = CX(i), z = CZ(j);
  let near = false;
  for (const [px, pz] of pts) if ((px - x) ** 2 + (pz - z) ** 2 < R * R) { near = true; break; }
  if (!near) continue;
  const k = j * NX + i;
  T.heightG(x, z, o);
  top[k] = o[0];
  if (T._fk !== 'pillars') { id[k] = -1; continue; }
  const d = T.benchAt(x, z, o), first = T.tierOf(Math.floor(o[4]) - 0.5) !== T.tierOf(o[4]);
  up[k] = d[0]; dn[k] = d[1]; zoneA[k] = STRIP + SH[first ? 0 : 1];
  const M = T.mesaOver(x, z), P = M || FL.columnOver(x, z);
  id[k] = M ? -100 - T.mesas.indexOf(M) : P ? (P.strip ? -1 : P.id) : -2;
}
const isTop = (k) => id[k] === id[k] && id[k] !== -2, isCleft = (k) => id[k] === -2, isCol = (k) => id[k] >= 0 || id[k] <= -100;
const q = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN);
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// ---- tops: widest disc per cluster (a chamfer distance to anything else); thin cells by an opening of radius 0.5 m
const dist = new Float64Array(NN);
for (let k = 0; k < NN; k++) dist[k] = isCol(k) ? 1e9 : 0;
for (let pass = 0; pass < 2; pass++) {
  const s = pass ? -1 : 1;
  for (let jj = 0; jj < NZ; jj++) for (let ii = 0; ii < NX; ii++) {
    const j = pass ? NZ - 1 - jj : jj, i = pass ? NX - 1 - ii : ii, k = j * NX + i;
    if (!dist[k]) continue;
    for (const [di, dj, c] of [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.414], [1, -1, 1.414]]) {
      const a = i + di * s, b = j + dj * s;
      if (a < 0 || b < 0 || a >= NX || b >= NZ) { dist[k] = Math.min(dist[k], 0.5); continue; }
      const k2 = b * NX + a;
      dist[k] = Math.min(dist[k], id[k2] === id[k] ? dist[k2] + c : 0.5 * c);
    }
  }
}
const C = new Map();
for (let k = 0; k < NN; k++) if (isCol(k)) { let c = C.get(id[k]); if (!c) C.set(id[k], (c = { n: 0, r: 0 })); c.n++; c.r = Math.max(c.r, dist[k] * H); }
const cl = [...C.values()].filter((c) => c.n * H * H >= 1);
const wide = cl.map((c) => 2 * c.r).sort((a, b) => a - b);
// (the opening: a cell is in a 1 m disc wholly of its own top when some cell within a cell of it is a metre (two cells) from anything else)
let thin = 0, topCells = 0;
for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) {
  const k = j * NX + i;
  if (!isCol(k)) continue;
  topCells++;
  let ok = false;
  for (let b = -1; b <= 1 && !ok; b++) for (let a = -1; a <= 1; a++) { const k2 = (j + b) * NX + i + a; if (id[k2] === id[k] && dist[k2] >= 1.5) { ok = true; break; } }
  if (!ok) thin++;
}
console.log(world + ':' + seed + '  tops ' + cl.length + ': widest disc p10/50/90 ' + [0.1, 0.5, 0.9].map((p) => q(wide, p).toFixed(1)).join('/') + ' m; under 1 m ' + wide.filter((w) => w < 1).length + '; thin ' + (thin * H * H).toFixed(0) + ' m2 of ' + (topCells * H * H).toFixed(0));

// ---- gaps: from each column cell along 8 ways through cleft to the first top of another cluster; the narrowest per pair
const pairs = new Map();
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
  const k = j * NX + i;
  if (!isCol(k)) continue;
  for (const [di, dj] of N8) {
    const a1 = i + di, b1 = j + dj;
    if (a1 < 0 || b1 < 0 || a1 >= NX || b1 >= NZ || !isCleft(b1 * NX + a1)) continue;
    for (let s = 2; s < 12; s++) {
      const a = i + di * s, b = j + dj * s;
      if (a < 0 || b < 0 || a >= NX || b >= NZ) break;
      const k2 = b * NX + a;
      if (isCleft(k2)) continue;
      if (isCol(k2) && id[k2] !== id[k]) {
        const gc = (s - 1) * H * Math.hypot(di, dj), key = Math.min(id[k], id[k2]) + ',' + Math.max(id[k], id[k2]), p = pairs.get(key);
        if (p && gc > p.gMin + 1) break;
        // (measured finely along the ray: where the top ends, and where the far one begins)
        const n = Math.hypot(di, dj), ux = di / n, uz = dj / n, x = CX(i), z = CZ(j), y0 = top[k];
        let se = -1, sl = -1, y1 = 0;
        for (let t = 0; t < 7; t += 0.1) {
          const h = T.heightG(x + ux * t, z + uz * t, o)[0];
          if (se < 0) { if (h < y0 - 1) se = t; } else if (h > Math.min(y0, top[k2]) - 0.6) { sl = t; y1 = h; break; }
        }
        if (se < 0 || sl < 0) break;
        const g = sl - se;
        // (the run-up behind the take-off: until the ground falls or rises a metre, up to 6 m)
        let room = 0;
        for (let t = 0.25; t <= 6; t += 0.25) { if (Math.abs(T.heightG(x + ux * (se - 0.05 - t), z + uz * (se - 0.05 - t), o)[0] - y0) > 1) break; room = t; }
        // (per pair, the narrowest gap; and among those within 0.3 m of it, the one with the longest run-up)
        const rec = { g, gMin: p ? Math.min(p.gMin, g) : g, room, dh: Math.abs(y1 - y0), at: up[k], x: x + ux * (se - 0.05), z: z + uz * (se - 0.05), d: [ux, uz], y0, y1 };
        if (!p) pairs.set(key, rec);
        else { p.gMin = Math.min(p.gMin, g); if (g < p.gMin + 0.3 && (room > p.room + 0.5 || (g < p.g && room >= p.room - 0.5)) ) pairs.set(key, Object.assign(rec, { gMin: p.gMin })); }
      }
      break;
    }
  }
}
const gapsAt = opt('--gaps', null);
if (gapsAt) {
  const wayD = (x, z) => Math.sqrt(Math.min(...pts.map(([px, pz]) => (px - x) ** 2 + (pz - z) ** 2)));
  require('fs').writeFileSync(gapsAt, JSON.stringify([...pairs.values()].map((p) => Object.assign({ way: +wayD(p.x, p.z).toFixed(1) }, p))));
}
const gl = [...pairs.values()], gw = gl.map((p) => p.g).sort((a, b) => a - b);
const wideG = gl.filter((p) => p.g >= 2.4);
console.log('  gaps ' + gl.length + ' pairs, narrowest edge to edge p10/50/90 ' + [0.1, 0.5, 0.9].map((p) => q(gw, p).toFixed(1)).join('/') + ' m; over 1.9 (past a stand) ' + gl.filter((p) => p.g > 1.9).length + '; 2.4 or more ' + wideG.length + ' (height difference p50/max ' + q(wideG.map((p) => p.dh).sort((a, b) => a - b), 0.5).toFixed(1) + '/' + Math.max(0, ...wideG.map((p) => p.dh)).toFixed(1) + ')');

// ---- clefts: the flood fill
let DBG = 0;
const exitAt = new Int8Array(NN); // a way out from this cell: 1 in the shallow zone, or by a catch or kick in the ramp; 2 past that, or by holds past the shallow zone; 3 the edge of what is seen
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
  const k = j * NX + i;
  if (!isCleft(k)) continue;
  let how = 0;
  for (const [di, dj] of N8.slice(0, 4)) {
    const a = i + di, b = j + dj, k2 = b * NX + a;
    if (a < 0 || b < 0 || a >= NX || b >= NZ || id[k2] !== id[k2]) { how = Math.max(how, 3); continue; }
    if (!isTop(k2)) continue;
    const dh = top[k2] - top[k];
    if (dh <= 4.0 || !T.blank(CX(a), CZ(b), top[k] + 1)) { const h = up[k] <= zoneA[k] + (dh > 4.0 ? 0 : RAMP) ? 1 : 2; how = how === 3 ? 3 : Math.max(how, h); if (h === 2 && process.env.CW_DEBUG && DBG++ < 8) console.log("    late exit", CX(i).toFixed(1), CZ(j).toFixed(1), "up", up[k].toFixed(1), "dh", dh.toFixed(1), "to", id[k2], "blank", T.blank(CX(a), CZ(b), top[k] + 1), T.blank(CX(i), CZ(j), top[k] + 1)); }
  }
  exitAt[k] = how;
}
// which cells can reach a way out of each kind: back from the ways out, over the floor's moves reversed
const reach = (want) => {
  const seen = new Uint8Array(NN), Q = [];
  for (let k = 0; k < NN; k++) if (want(exitAt[k])) { seen[k] = 1; Q.push(k); }
  for (let h = 0; h < Q.length; h++) {
    const k = Q[h], i = k % NX, j = (k - i) / NX;
    for (const [di, dj] of N8) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= NX || b >= NZ) continue;
      const k2 = b * NX + a;
      // (from k2 a body moves to k when k is no more than a catch over it)
      if (seen[k2] || !isCleft(k2) || top[k] - top[k2] > 2.8) continue;
      seen[k2] = 1; Q.push(k2);
    }
  }
  return seen;
};
const anyOut = reach((e) => e > 0), lateOut = reach((e) => e === 2);
let deepN = 0, deepLate = 0, shut = 0, shallowN = 0, shallowNear = 0, cleftN = 0;
const lateAt = [], shutAt = [];
let pin = 0;
const missAt = [];
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
  const k = j * NX + i;
  if (!isCleft(k)) continue;
  cleftN++;
  if (!anyOut[k]) { let nb = 0; for (const [di, dj] of N8.slice(0, 4)) if (isCleft((j + dj) * NX + i + di)) nb++; if (nb === 0) { pin++; continue; } shut++; if (shutAt.length < 3) shutAt.push(CX(i).toFixed(1) + ',' + CZ(j).toFixed(1) + ' up ' + up[k].toFixed(0)); }
  if (up[k] >= zoneA[k] + RAMP) { deepN++; if (lateOut[k]) { deepLate++; if (lateAt.length < 3) lateAt.push(CX(i).toFixed(0) + ',' + CZ(j).toFixed(0)); } }
  if (up[k] <= zoneA[k] && dn[k] >= 8 + RAMP) {
    shallowN++;
    let near = false;
    for (let b = -6; b <= 6 && !near; b++) for (let a = -6; a <= 6 && !near; a++) { const k2 = (j + b) * NX + i + a; if (a * a + b * b <= 36 && k2 >= 0 && k2 < NN && exitAt[k2] === 1) near = true; }
    if (near) shallowNear++;
    else if (missAt.length < 3) missAt.push(CX(i).toFixed(1) + ',' + CZ(j).toFixed(1) + ' up ' + up[k].toFixed(0) + ' floor ' + top[k].toFixed(1));
  }
}
console.log('  clefts ' + (cleftN * H * H).toFixed(0) + ' m2: shallow zone, a way out within 3 m ' + shallowNear + '/' + shallowN + (missAt.length ? ' (not at ' + missAt.join('; ') + ')' : '') + '; past the ramp, a way out past the shallow zone ' + deepLate + '/' + deepN + (lateAt.length ? ' (at ' + lateAt.join(' ') + ')' : '') + '; shut in ' + shut + (pin ? ' (and ' + pin + ' single pinholes, narrower than a body)' : '') + (shutAt.length ? ' (at ' + shutAt.join('; ') + ')' : '') + (deepLate || shut || shallowNear < shallowN ? '  FAIL' : '  pass'));
// the depth: floor under the lowest top beside it, by metres up the bench past the strip
const bins = {};
let maxFall = 0;
for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) {
  const k = j * NX + i;
  if (!isCleft(k)) continue;
  let lo = Infinity;
  for (let b = -5; b <= 5; b++) for (let a = -5; a <= 5; a++) { const k2 = (j + b) * NX + i + a; if (isTop(k2)) lo = Math.min(lo, top[k2]); }
  for (const [di, dj] of N8) { const k2 = (j + dj) * NX + i + di; if (isCol(k2)) maxFall = Math.max(maxFall, top[k2] - top[k]); }
  if (lo === Infinity) continue;
  const B = Math.floor((up[k] - STRIP) / 4) * 4;
  (bins[B] = bins[B] || []).push(lo - top[k]);
}
console.log('  floor under the lowest top within 2.5 m, p50 (max), by metres past the strip; the longest fall from a column top beside a cleft ' + maxFall.toFixed(1));
console.log('   ' + Object.keys(bins).map(Number).sort((a, b) => a - b).filter((b) => bins[b].length > 20).map((b) => { const lo = bins[b].sort((x, y) => x - y); return b + ':' + q(lo, 0.5).toFixed(1) + '(' + lo[lo.length - 1].toFixed(1) + ')'; }).join(' '));

if (pngAt) {
  const { Image, encode } = require('./png');
  const S = 4, img = new Image(NX * S, NZ * S);
  let ymin = Infinity, ymax = -Infinity;
  for (let k = 0; k < NN; k++) if (top[k] === top[k]) { ymin = Math.min(ymin, top[k]); ymax = Math.max(ymax, top[k]); }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = j * NX + i, set = (c) => img.rect(i * S, j * S, i * S + S, j * S + S, c), v = (top[k] - ymin) / (ymax - ymin + 1e-9);
    if (id[k] !== id[k]) set([40, 40, 50]);
    else if (isCleft(k)) set(lateOut[k] && up[k] >= zoneA[k] + RAMP ? [230, 30, 30] : !anyOut[k] ? [255, 0, 255] : exitAt[k] ? [60, 160, 230] : [20 + 60 * v, 30, 90 + 80 * v]);
    else if (!isCol(k)) set([200, 190 * v + 40, 80]);
    else { const h = Math.abs(Math.floor(id[k])) % 7; set([60 + 150 * v + 6 * h, 80 + 150 * v, 50 + 120 * v + 6 * h]); }
  }
  for (const [x, z] of pts) img.disc(((x - x0) / H) * S, ((z - z0) / H) * S, 3, [255, 255, 255]);
  require('fs').writeFileSync(pngAt, encode(img.w, img.h, img.rgb));
  console.log('  ' + pngAt + '  (purple clefts, light blue a way out, red reaches a way out past the shallow zone, magenta shut in; white the way)');
}
