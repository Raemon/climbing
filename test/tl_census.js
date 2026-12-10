// The Tablelands, counted: the tiles along the way up are grown, their stone laid out again as columns half a metre
// square, and every place found where the ground asks for a move. Only the boxes are looked at, never the plan that
// made them: a top a vault high, a lip a catch high, a wall tall enough to kick off, a gap a jump wide, one too wide
// with a wall beside it to run along, a ceiling low enough to slide under, a drop tall enough to want a roll, and a
// face too tall to jump with holds on it (and among those holds, gaps to throw across and seams to shuffle along).
'use strict';
const path = require('path');
for (const f of ['core', 'noise', 'world', 'player', 'places', 'ruins', 'terrain', 'terrain_b', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA;
const CS = 0.5, TILE = 16, NC = 32;
const MOVES = ['vault', 'catch', 'kick', 'gap', 'wallrun', 'crouch', 'drop', 'climb', 'throw', 'shuffle'];
const ZONES = ['cistern', 'galleries', 'aviary', 'foundry', 'choir', 'glass', 'crown'];

const grow = (T, tx, tz) => { const it = T.tile(tx, tz); let r; while (!(r = it.next()).done); return r.value; };

// a tile's stone as columns: for each, its solid spans (flat pairs, low to high), and the holds standing out of it
function columns(t) {
  const cols = new Array(NC * NC);
  for (let k = 0; k < cols.length; k++) cols[k] = [];
  for (const b of t.boxes) {
    const i0 = Math.round((b.x0 - t.x0) / CS), i1 = Math.round((b.x1 - t.x0) / CS), j0 = Math.round((b.z0 - t.z0) / CS), j1 = Math.round((b.z1 - t.z0) / CS);
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) cols[j * NC + i].push(b.y0, b.y1);
  }
  for (let k = 0; k < cols.length; k++) {
    const c = cols[k], pairs = [];
    for (let q = 0; q < c.length; q += 2) pairs.push([c[q], c[q + 1]]);
    pairs.sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const [a, b] of pairs) {
      if (out.length && a <= out[out.length - 1] + 0.01) out[out.length - 1] = Math.max(out[out.length - 1], b);
      else out.push(a, b);
    }
    cols[k] = out;
  }
  return cols;
}

// grow every tile whose middle lies within `half` metres of the way up (straight from the start to the summit), and
// count what each zone asks for. opts.near: also count, separately, what lies within that many metres of the start.
function census(T, opts) {
  opts = opts || {};
  const half = opts.half || 130, near = opts.near || 300, st = T.start, S = T.summit;
  const L = Math.hypot(S.x - st.x, S.z - st.z), ux = (S.x - st.x) / L, uz = (S.z - st.z) / L;
  const tiles = new Map();
  const x0 = Math.min(st.x, S.x) - half - 16, x1 = Math.max(st.x, S.x) + half + 16, z0 = Math.min(st.z, S.z) - half - 16, z1 = Math.max(st.z, S.z) + half + 16;
  for (let tx = Math.floor(x0 / TILE); tx <= Math.floor(x1 / TILE); tx++) for (let tz = Math.floor(z0 / TILE); tz <= Math.floor(z1 / TILE); tz++) {
    const cx = tx * TILE + 8, cz = tz * TILE + 8, a = (cx - st.x) * ux + (cz - st.z) * uz, b = -(cx - st.x) * uz + (cz - st.z) * ux;
    if (a < -24 || a > L + 24 || Math.abs(b) > half + 12) continue;
    const t = grow(T, tx, tz);
    tiles.set(tx + ',' + tz, { t, cols: columns(t), nubs: t.extras.filter((e) => e.kind === 'nub') });
  }
  const colAt = (ix, iz) => {
    const tx = Math.floor(ix / NC), tz = Math.floor(iz / NC), r = tiles.get(tx + ',' + tz);
    return r ? r.cols[(iz - tz * NC) * NC + (ix - tx * NC)] : null;
  };
  const surf = (c) => (c && c.length ? c[c.length - 1] : null);
  // holds on the face between column (ix, iz) and the one beyond it along (dx, dz), standing out toward -(dx, dz), and
  // a hand's width either side of it
  const nubsOn = (ix, iz, dx, dz, ylo, yhi) => {
    const plane = dx ? (ix + (dx > 0 ? 1 : 0)) * CS : (iz + (dz > 0 ? 1 : 0)) * CS, l0 = (dx ? iz : ix) * CS - 0.25, l1 = l0 + CS + 0.5;
    const out = [];
    for (const [ox, oz] of [[0, 0], [dx, dz]]) {
      const r = tiles.get(Math.floor((ix + ox) / NC) + ',' + Math.floor((iz + oz) / NC));
      if (!r) continue;
      for (const q of r.nubs) {
        const face = dx ? (dx > 0 ? q.x1 : q.x0) : (dz > 0 ? q.z1 : q.z0);
        if (Math.abs(face - plane) > 0.01) continue;
        const a = dx ? q.z0 : q.x0, b = dx ? q.z1 : q.x1;
        if (b <= l0 || a >= l1 || q.y1 < ylo || q.y1 > yhi) continue;
        if (!out.includes(q)) out.push(q);
      }
    }
    return out;
  };
  const counts = {}, nearCounts = {}, area = {}, seen = new Set(), faces = [];
  for (const z of ZONES.concat(['summit'])) { counts[z] = {}; area[z] = 0; for (const m of MOVES) counts[z][m] = 0; }
  for (const m of MOVES) nearCounts[m] = 0;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const mark = (m, x, y, z) => {
    const zone = T.placeAt(x, y, z), key = m + zone + Math.floor(x / 4) + ',' + Math.floor(z / 4);
    if (seen.has(key)) return;
    seen.add(key);
    counts[zone][m]++;
    if (opts.log) opts.log.push({ m, zone, x, y, z });
    if (Math.hypot(x - st.x, z - st.z) <= near && zone === 'cistern') nearCounts[m]++;
  };
  for (const [key, r] of tiles) {
    const [tx, tz] = key.split(',').map(Number);
    for (let j = 0; j < NC; j++) for (let i = 0; i < NC; i++) {
      const ix = tx * NC + i, iz = tz * NC + j, c = r.cols[j * NC + i], y = surf(c);
      if (y === null || y < 0.3) continue;
      const x = ix * CS + CS / 2, z = iz * CS + CS / 2;
      area[T.placeAt(x, y, z)] += CS * CS;
      // a ceiling low enough to send a body under it on its knees
      for (let q = 1; q + 2 < c.length; q += 2) { const gap = c[q + 1] - c[q]; if (gap >= 1.0 && gap <= 1.7) mark('crouch', x, c[q], z); }
      for (const [dx, dz] of DIRS) {
        const n = colAt(ix + dx, iz + dz), ny = surf(n);
        if (ny === null) continue;
        const rise = ny - y;
        if (rise >= 0.6 && rise <= 1.25) mark('vault', x, y, z);
        else if (rise >= 1.3 && rise <= 2.1) mark('catch', x, y, z);
        else if (rise >= 2.3 && rise <= 3.6) mark('kick', x, y, z);
        else if (rise >= 5) {
          const hs = nubsOn(ix, iz, dx, dz, y, ny);
          if (hs.length) {
            mark('climb', x, y, z);
            faces.push({ x, z, y, top: ny, dx, dz, ix, iz });
            const ys = hs.map((q) => q.y1).sort((a, b) => a - b);
            for (let k = 0; k + 1 < ys.length; k++) if (ys[k + 1] - ys[k] >= 1.3 && ys[k + 1] - ys[k] <= 2.2) { mark('throw', x, ys[k], z); break; }
            if (hs.some((q) => Math.max(q.x1 - q.x0, q.z1 - q.z0) >= 1.2)) mark('shuffle', x, y, z);
          } else faces.push({ x, z, y, top: ny, dx, dz, ix, iz, blank: true });
        }
        // a drop: from here down to the next column, its face bare
        if (-rise >= 3.5 && -rise <= 13.6 && !nubsOn(ix + dx, iz + dz, -dx, -dz, ny, y).length) mark('drop', x, y, z);
        // a gap: lower ground a jump wide, then ground about as high again; too wide, with a wall alongside, a wallrun
        let k = 1;
        while (k <= 18) { const m = surf(colAt(ix + dx * k, iz + dz * k)); if (m === null || m > y - 2) break; k++; }
        const w = (k - 1) * CS, land = surf(colAt(ix + dx * k, iz + dz * k));
        if (k > 1 && land !== null && Math.abs(land - y) <= 1.5) {
          if (w >= 1.5 && w <= 4) mark('gap', x, y, z);
          else if (w > 4 && w <= 9) {
            for (const s of [-1, 1]) {
              let ok = true;
              for (let q = 1; q < k && ok; q++) {
                const wc = colAt(ix + dx * q + dz * s, iz + dz * q + dx * s);
                if (!wc || !wc.some((v, p) => p % 2 === 0 && v <= y + 0.35 && wc[p + 1] >= y + 1.45)) ok = false;
              }
              if (ok) { mark('wallrun', x, y, z); break; }
            }
          }
        }
      }
    }
  }
  return { counts, nearCounts, area, faces, tiles: tiles.size };
}

module.exports = { census, MOVES, ZONES, grow, columns, PA };
