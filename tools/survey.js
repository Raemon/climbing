// survey.js — a world looked at without the game: pictures and numbers of a whole island, made in seconds, to judge
// a draft by and to hold many drafts side by side. No browser, no dependencies.
//
//   node tools/survey.js card  <world> <seed>      the island's outline, its ground along the way up, a map (seconds)
//   node tools/survey.js sheet <world> <seed>      the card, then each leg of the way up from the side and through the eye
//   node tools/survey.js wall  <world[:seed]>...   a card of each, grown side by side on every core, on one picture
//   node tools/survey.js look  <world> <seed> <x> <z> [r] [yaw]   the rock round a place: from above, from the side, through the eye
//   node tools/survey.js keep  <world> <seed>      the card, sheet and numbers written where the worlds page shows them
//   node tools/survey.js keep-all [folder]         that for every world in the registry, side by side on every core
//   node tools/survey.js board-page                the board's last run (tools/survey/board.js) written for the worlds page
//   node tools/survey.js crossing <world> <seed> [n]   a fissure crossing: from behind, overhead, and through the eye coming up to it
//
// Pictures go to test/out/survey/ unless OUT is set.
'use strict';
const path = require('path'), fs = require('fs'), os = require('os');
const G = require('./survey/gen'), R = require('./survey/raster'), { Image } = require('./survey/png');
const OUT = process.env.OUT || path.join(G.ROOT, 'test', 'out', 'survey');
const INK = [40, 38, 36], PAPER = [244, 242, 234], WAY = [214, 60, 40];

// ------------------------------------------------------------ what is known of a world before any rock is grown
function open(world, seed) {
  const PA = G.load(), t0 = Date.now(), T = G.make(world, seed), W = PA.Worlds.get(world);
  const pal = (T.palette || ['cistern']).map((id) => R.rockOf(PA.PLACES[id].look)), names = (T.palette || []).map((id) => PA.PLACES[id].name);
  const S = { PA, T, W, world, seed, pal, names, tiles: new G.Tiles(T), ms: { open: Date.now() - t0 } };
  S.route = T.route().map((p) => p.slice());
  // the way up, a point every half metre: [x, z, ground, metres along, which leg]
  const way = [];
  let along = 0;
  for (let i = 0; i + 1 < S.route.length; i++) {
    const [ax, az] = S.route[i], [bx, bz] = S.route[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 0.5));
    for (let k = 0; k < n; k++) { const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n; way.push([x, z, T.height(x, z), along + (L * k) / n, i]); }
    along += L;
  }
  S.way = way; S.length = along;
  return S;
}
// the ground on a coarse grid about the summit: height, and which stretch each point is painted as
function coarse(S, half, step) {
  const T = S.T, c = T.summit, n = Math.floor((2 * half) / step) + 1, x0 = c.x - half, z0 = c.z - half, h = new Float32Array(n * n), p = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = x0 + i * step, z = z0 + j * step, o = T.heightG(x, z);
    h[j * n + i] = o[0]; p[j * n + i] = T.paintAt ? T.paintAt(x, z, o) : 0;
  }
  return { n, x0, z0, step, h, p };
}
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
// the coarse ground as triangles: rock where it is steep, grass where it is not, the sea below; skip(x, z): left out
function addCoarse(sc, S, C, o) {
  o = o || {};
  const { n, x0, z0, step, h, p } = C, drop = o.drop || 0, sun = R.SUN;
  for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) {
    const x = x0 + i * step, z = z0 + j * step;
    if (o.skip && o.skip(x + step / 2, z + step / 2)) continue;
    const a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
    if (Math.max(a, b, c, d) < -1.5) continue;
    const P = S.pal[Math.min(S.pal.length - 1, p[j * n + i])] || S.pal[0];
    for (const [u, v, w] of [[[x, a, z], [x, c, z + step], [x + step, b, z]], [[x + step, b, z], [x, c, z + step], [x + step, d, z + step]]]) {
      const ex = v[0] - u[0], ey = v[1] - u[1], ez = v[2] - u[2], fx = w[0] - u[0], fy = w[1] - u[1], fz = w[2] - u[2];
      let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const steep = 1 - Math.min(1, Math.max(0, (ny - 0.72) / 0.2)), lit = 0.55 + 0.45 * Math.max(0, nx * sun[0] + ny * sun[1] + nz * sun[2]);
      const sea = Math.max(u[1], v[1], w[1]) < 0.3, col = sea ? [150, 172, 186] : mix(P[1], P[0], steep).map((q) => q * lit * (steep > 0.5 ? 0.86 : 1));
      sc.tri([u[0], u[1] - drop, u[2]], [v[0], v[1] - drop, v[2]], [w[0], w[1] - drop, w[2]], col, sea ? 30 : steep > 0.5 ? 31 : 32);
    }
  }
}
// the way up drawn over a picture: a line through the points, a dot and a number at each mark
function drawWay(im, cam, S, o) {
  o = o || {};
  let prev = null;
  for (let k = 0; k < S.way.length; k += o.every || 4) {
    const w = S.way[k], q = cam.project(w[0], w[2] + 1, w[1]);
    if (q && prev) im.line(prev[0], prev[1], q[0], q[1], WAY, o.t || 2);
    prev = q;
  }
  S.route.forEach((p, i) => {
    const q = cam.project(p[0], S.T.height(p[0], p[1]) + 1, p[1]);
    if (!q) return;
    im.disc(q[0], q[1], 5, PAPER); im.disc(q[0], q[1], 3.5, WAY);
    im.text(q[0] + 7, q[1] - 4, i === 0 ? 'START' : i === S.route.length - 1 ? 'TOP' : String(i), INK, 1, PAPER);
  });
}
const yawTo = (dx, dz) => Math.atan2(-dx, -dz);

// ------------------------------------------------------------ the card
// the island from the side it is climbed from, to scale: what kind of mountain is this
function outline(S, C, w, h) {
  const T = S.T, c = T.summit, st = T.start, sc = new R.Scene();
  addCoarse(sc, S, C);
  // (from the right of the way up, so the way runs left to right as in the profile; the whole island in view)
  const dx = c.x - st.x, dz = c.z - st.z, L = Math.hypot(dx, dz), yaw = yawTo(-dz, dx), half = (C.n - 1) * C.step * 0.5;
  const cam = new R.Camera({ w, h, at: [c.x - (dx / L) * Math.min(half - 60, L) * 0.5, c.y * 0.4, c.z - (dz / L) * Math.min(half - 60, L) * 0.5], yaw, pitch: -0.16, scale: w / Math.max(L + 420, 2 * half * 0.75) });
  const F = R.draw(sc, cam, { shadow: false }), im = R.image(F);
  drawWay(im, cam, S, { every: 8 });
  return im;
}
// the side of the island the way goes up, from above and behind the start
function flank(S, C, w, h) {
  const T = S.T, c = T.summit, st = T.start, sc = new R.Scene();
  addCoarse(sc, S, C);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const p of S.route) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  const yaw = yawTo(c.x - st.x, c.z - st.z), span = Math.max(x1 - x0, z1 - z0) + 90;
  const cam = new R.Camera({ w, h, at: [(x0 + x1) / 2, c.y * 0.5, (z0 + z1) / 2], yaw, pitch: -0.62, scale: Math.min(w, h * 1.25) / span });
  const im = R.image(R.draw(sc, cam, { shadow: false }));
  drawWay(im, cam, S);
  return im;
}
// the island from straight above, with the stretches named
function map(S, C, w) {
  const T = S.T, c = T.summit, sc = new R.Scene();
  addCoarse(sc, S, C);
  const half = (C.n - 1) * C.step * 0.5, cam = new R.Camera({ w, h: w, at: [c.x, 0, c.z], yaw: 0, pitch: -Math.PI / 2, scale: w / (2 * half) });
  const im = R.image(R.draw(sc, cam, { shadow: false }));
  drawWay(im, cam, S, { every: 8 });
  im.line(12, w - 14, 12 + cam.k * 100, w - 14, INK, 2); im.text(12, w - 30, '100 M', INK, 1);
  return im;
}
// the ground along the way up, to scale, each stretch in its colour
function profile(S, w, h) {
  const im = new Image(w, h, PAPER), T = S.T, top = Math.max(T.summit.y, ...S.way.map((p) => p[2])) + 6, L = S.length, pad = 26;
  const k = Math.min((w - 2 * pad) / L, (h - 2 * pad) / top), X = (d) => pad + d * k, Y = (y) => h - pad - y * k;
  for (let y = 0; y <= top; y += 25) { im.line(pad, Y(y), w - pad, Y(y), [214, 210, 200], 1); im.text(2, Y(y) - 3, String(y), [130, 126, 120], 1); }
  let last = null;
  for (const p of S.way) {
    const id = T.placeAt(p[0], p[2], p[1]), i = Math.max(0, (T.palette || []).indexOf(id)), col = S.pal[i][0].map((q) => q * 0.78), x = Math.round(X(p[3]));
    im.rect(x, Y(p[2]), x + Math.max(1, Math.ceil(k * 0.5)), Y(0) + 1, col);
    if (id !== last) { im.line(x, Y(p[2]) - 4, x, Y(p[2]) - 30, INK, 1); im.text(x + 3, Math.max(4, Y(p[2]) - 30), S.PA.PLACES[id] ? S.PA.PLACES[id].name.replace(/^The /, '') : id, INK, 1, PAPER); last = id; }
  }
  S.route.forEach((p, i) => { if (i && i < S.route.length - 1) { const d = S.way.find((q) => q[4] === i)[3]; im.disc(X(d), Y(T.height(p[0], p[1])) - 6, 3, WAY); im.text(X(d) - 2, Y(T.height(p[0], p[1])) - 20, String(i), WAY, 1); } });
  im.text(pad, h - 12, 'THE WAY UP, ' + Math.round(L) + ' M ALONG AND ' + Math.round(T.summit.y) + ' M UP, TO SCALE', INK, 1);
  return im;
}
// numbers that can be had from the ground alone
function facts(S) {
  const T = S.T, w = S.way, by = {};
  let climb = 0, cliffs = 0, run = 0;
  // (a cliff on the way: the ground rising more than three metres in two)
  for (let i = 4; i < w.length; i++) { const d = w[i][2] - w[i - 4][2]; if (d > 3) { if (!run) cliffs++; run = 8; } else if (run) run--; if (w[i][2] > w[i - 1][2]) climb += w[i][2] - w[i - 1][2]; }
  for (const p of w) { const id = T.placeAt(p[0], p[2], p[1]); by[id] = (by[id] || 0) + 0.5; }
  return { world: S.world, seed: S.seed, summit: +T.summit.y.toFixed(1), length: Math.round(S.length), marks: T.marks.length, cliffs, climbed: Math.round(climb), stretches: by };
}
// the card small, for holding many worlds side by side: the outline, the map, the ground along the way
function thumb(S) {
  const C = S.coarse, W = 748, im = new Image(W, 356, PAPER), f = S.facts;
  im.paste(outline(S, C, 470, 150), 0, 26); im.paste(profile(S, 470, 176), 0, 180); im.paste(map(S, C, 274), 474, 26);
  im.rect(0, 0, W, 24, INK);
  im.text(6, 5, S.world + ':' + S.seed, PAPER, 2);
  im.text(250, 9, 'TOP ' + Math.round(f.summit) + '  WAY ' + f.length + ' M  CLIFFS ' + f.cliffs + '  MARKS ' + f.marks, PAPER, 1);
  im.text(478, 306, (S.W && S.W.premise ? S.W.premise : '').slice(0, 44), INK, 1); im.text(478, 318, (S.W && S.W.premise ? S.W.premise : '').slice(44, 88), INK, 1); im.text(478, 330, (S.W && S.W.premise ? S.W.premise : '').slice(88, 132), INK, 1);
  return im;
}
function card(S) {
  // (the whole island: as far as its far ground is drawn in the game, or past the start if that is further)
  const t0 = Date.now(), half = Math.max(S.T.farHalf || 480, Math.hypot(S.T.start.x - S.T.summit.x, S.T.start.z - S.T.summit.z) + 150), C = (S.coarse = coarse(S, half, Math.max(5, Math.round(half / 90))));
  S.ms.coarse = Date.now() - t0;
  const W = 1500, im = new Image(W, 860, PAPER), f = (S.facts = facts(S));
  im.paste(outline(S, C, 900, 250), 0, 40); im.paste(flank(S, C, 900, 560), 0, 296); im.paste(map(S, C, 594), 906, 40); im.paste(profile(S, 594, 216), 906, 640);
  im.rect(0, 0, W, 36, INK);
  im.text(10, 10, (S.W ? S.W.name : S.world) + '  ' + S.world + ':' + S.seed + '   ' + (S.W ? S.W.status : ''), PAPER, 2);
  im.text(700, 14, 'TOP ' + f.summit + ' M   WAY ' + f.length + ' M   CLIFFS ON IT ' + f.cliffs + '   MARKS ' + f.marks + '   ' + (S.ms.open + S.ms.coarse) + ' MS', PAPER, 1);
  return im;
}

// ------------------------------------------------------------ the sheet: each leg of the way, in the rock itself
function sceneOf(S, tiles, bare) {
  const sc = new R.Scene(); sc.rock = S.pal;
  const have = new Set();
  for (const t of tiles) { sc.addTile(t); have.add(t.tx + ',' + t.tz); }
  // (the far ground stands in where no tile was grown, a little low so it never shows through the rock; bare: none)
  if (S.coarse && !bare) addCoarse(sc, S, S.coarse, { drop: 2.5, skip: (x, z) => have.has(Math.floor(x / 16) + ',' + Math.floor(z / 16)) });
  return sc;
}
// the top of the rock at (x, z), from the tiles
function standY(S, x, z) {
  const t = S.tiles.get(Math.floor(x / 16), Math.floor(z / 16));
  let best = -1e9;
  for (const b of t.boxes) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && b.y1 > best) best = b.y1;
  return best > -1e8 ? best : S.T.height(x, z);
}
function leg(S, i, o) {
  o = o || {};
  const [ax, az] = S.route[i], [bx, bz] = S.route[i + 1], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, r = o.r || 26;
  const t0 = Date.now(), tiles = S.tiles.along([[ax, az], [bx, bz]], r), sc = sceneOf(S, tiles, true), far = sceneOf(S, tiles);
  const ms = Date.now() - t0, ay = standY(S, ax, az), by = standY(S, bx, bz);
  sc.figure(ax, ay, az); sc.figure(bx, by, bz, [60, 110, 214]);
  for (let d = 10; d < L - 5; d += 10) { const x = ax + dx * d, z = az + dz * d; sc.figure(x, standY(S, x, z), z, [240, 170, 40]); }
  // from behind and above the start of the leg, and from overhead: the way goes up the picture in both
  const W = 1500, HH = 560, yaw = yawTo(dx, dz), mid = [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2];
  const im = new Image(W, 30 + HH + 4 + 290, PAPER);
  im.paste(R.image(R.draw(sc, new R.Camera({ w: 900, h: HH, at: mid, yaw, pitch: -0.7, scale: Math.min(12, (HH - 40) / (L * 0.72 + 20)) }))), 0, 30);
  im.paste(R.image(R.draw(sc, new R.Camera({ w: 596, h: HH, at: [mid[0], 0, mid[2]], yaw, pitch: -Math.PI / 2, scale: Math.min(11, (HH - 30) / (L + 16)) }))), 904, 30);
  // through the eye, at four places along the leg, looking on along the way (from the highest ground within reach, not a cleft)
  const E = 372, eyes = o.eyes || [0, 0.3, 0.6, 0.85];
  eyes.forEach((f, k) => {
    let x = ax + dx * L * f, z = az + dz * L * f, y = standY(S, x, z);
    for (const [u, v] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]) { const yy = standY(S, x + u, z + v); if (yy > y + 0.7) { x += u; z += v; y = yy; } }
    const sub = R.image(R.draw(far, new R.Camera({ w: E, h: 290, eye: [x, y + 1.65, z], yaw, pitch: 0.06, fov: 74 })));
    sub.text(4, 4, Math.round(L * f) + ' M ALONG, LOOKING ON', INK, 1, PAPER);
    im.paste(sub, k * (E + 4), 34 + HH);
  });
  const from = S.T.placeAt(ax, ay, az), to = S.T.placeAt(bx, by, bz), nm = (id) => (S.PA.PLACES[id] ? S.PA.PLACES[id].name : id);
  im.rect(0, 0, W, 28, INK);
  im.text(8, 7, 'LEG ' + (i + 1) + '  ' + (i === 0 ? 'START' : 'MARK ' + i) + ' TO ' + (i + 2 === S.route.length ? 'TOP' : 'MARK ' + (i + 1)) + '   ' + Math.round(L) + ' M ALONG, ' + Math.round(by - ay) + ' M UP   ' + nm(from) + (to !== from ? ' TO ' + nm(to) : '') + '   THE WAY GOES UP THE PICTURE; FIGURES EVERY 10 M (RED START, BLUE END)   ' + tiles.length + ' TILES ' + ms + ' MS', PAPER, 1);
  return im;
}
// What a body sees before each move of the fastest way: through the eye from about three metres before the move
// begins, looking the way it then goes (route.js decisions). Every move that is not a climb, and the first few climbs;
// twenty at most, in the order they come.
function moves(S) {
  const D = S.decisions || [], seen = {}, pick = [];
  for (const d of D) { seen[d.kind] = (seen[d.kind] || 0) + 1; if (d.kind !== 'climb' || seen[d.kind] <= 3) pick.push(d); }
  const step = Math.max(1, pick.length / 20), take = [];
  for (let i = 0; i < pick.length && take.length < 20; i += step) take.push(pick[Math.floor(i)]);
  if (!take.length) return null;
  const E = 372, H = 290, cols = 4, rows = Math.ceil(take.length / cols), im = new Image(1500, 30 + rows * (H + 4), PAPER);
  take.forEach((d, k) => {
    const [x, y, z] = d.eye, tiles = S.tiles.rect(x - 34, z - 34, x + 34, z + 34), sc = sceneOf(S, tiles);
    const sub = R.image(R.draw(sc, new R.Camera({ w: E, h: H, eye: [x, y, z], yaw: d.yaw, pitch: d.kind === 'climb' || d.kind === 'kick' || d.kind === 'catch' ? 0.12 : -0.12, fov: 74 })));
    sub.text(4, 4, (k + 1) + '  ' + d.kind + '  AT ' + Math.round(d.seconds) + ' S  (' + (d.back || 0).toFixed(1) + ' M BEFORE IT)', INK, 1, PAPER);
    im.paste(sub, (k % cols) * (E + 4), 30 + Math.floor(k / cols) * (H + 4));
  });
  im.rect(0, 0, 1500, 28, INK);
  im.text(8, 7, S.world + ':' + S.seed + '  WHAT A BODY SEES BEFORE EACH MOVE OF THE FASTEST WAY (EVERY MOVE THAT IS NOT A CLIMB, AND THE FIRST THREE CLIMBS; ' + take.length + ' OF ' + D.length + ')', PAPER, 1);
  return im;
}
// What a player feels as one kind of move: a catch and a kick are the same keys (run at the wall and jump): 'spring'.
const FELT = { walk: 'walking', step: 'walking', catch: 'spring', kick: 'spring', vault: 'spring', drop: 'walking' };
// The fastest way cut into n equal shares of its time: what each mostly asks (walking apart), and when each kind first comes.
function acts(legs, total, n) {
  const out = [], first = {};
  for (let i = 0; i < n; i++) out.push({ by: {}, walking: 0 });
  for (const L of legs) {
    const kind = FELT[L.kind] || L.kind;
    if (kind !== 'walking' && first[kind] === undefined) first[kind] = Math.round(L.at);
    for (let i = 0; i < n; i++) {
      const a = (i * total) / n, b = ((i + 1) * total) / n, sec = Math.min(b, L.at + L.seconds) - Math.max(a, L.at);
      if (sec <= 0) continue;
      if (kind === 'walking') out[i].walking += sec; else out[i].by[kind] = (out[i].by[kind] || 0) + sec;
    }
  }
  return { first, acts: out.map((q) => { const e = Object.entries(q.by).sort((x, y) => y[1] - x[1]), all = e.reduce((t, x) => t + x[1], q.walking) || 1; return { lead: e.length ? e[0][0] : 'walking', share: e.length ? Math.round((100 * e[0][1]) / all) : 0, second: e[1] && e[1][1] / all >= 0.1 ? e[1][0] : null, walking: Math.round((100 * q.walking) / all) }; }) };
}
function sheet(S) {
  const c = card(S), legs = [];
  // the fastest way from the start to the summit, move by move (route.js), on the same tiles
  const Route = require('./survey/route'), t0 = Date.now();
  let way = null;
  try {
    // (a retired world is not measured: the way's moves are the Fells' machinery's, and the Haar's built places are not)
    if (S.W && S.W.status === 'retired') throw new Error('retired: not measured');
    const res = Route.analyse(S.T, S.tiles, {});
    way = Route.draw(res, S.world + ':' + S.seed + '  THE FASTEST WAY UP, MOVE BY MOVE');
    const by = {}; for (const k in res.byKind || {}) if (res.byKind[k]) by[k] = Math.round(res.byKind[k]);
    S.decisions = res.decisions || [];
    const cw = res.cautious || null, bc = res.baitCount || null;
    S.facts.way = { cautious: cw ? { seconds: Math.round(cw.seconds), deadly: cw.deadly } : null, baitOnLine: bc ? bc.onLine : null, baitNear: bc ? bc.near : null, reached: !!res.reached, seconds: Math.round(res.seconds || 0), metres: Math.round(res.metres || 0), by, forced: res.forced || [], bait: bc ? bc.onLine : (res.bait || []).filter((b) => b.off <= 2).length, deadly: (res.deadly || []).filter((d) => d.kills).length, longest: res.longestSame ? Math.round(res.longestSame.seconds) + ' s of ' + res.longestSame.kind : null, stops: res.reached ? null : res.end, ms: Date.now() - t0 };
    Object.assign(S.facts.way, acts(res.legs || [], res.seconds || 1, 5));
    S.facts.way.zones = res.zonesLine || ''; S.facts.way.zoneRule = res.zoneRule || null;
    try { const Nv = require('./survey/naive'); S.facts.way.naive = Nv.line(Nv.naive(res)) + ' | ' + Nv.spellLine(Nv.spells(res)); } catch (e) { S.facts.way.naive = 'failed'; }
  } catch (e) { S.facts.way = { error: String(e && e.stack || e).slice(0, 300) }; }
  for (let i = 0; i + 1 < S.route.length; i++) legs.push(leg(S, i));
  return [c, way, ...legs].filter(Boolean);
}
// the rock round a place
function look(S, x, z, r, yaw) {
  r = r || 30;
  const tiles = S.tiles.rect(x - r, z - r, x + r, z + r), sc = sceneOf(S, tiles), y = standY(S, x, z);
  if (yaw === undefined) yaw = yawTo(S.T.summit.x - x, S.T.summit.z - z);
  const W = 1500, im = new Image(W, 1010, PAPER), eyeSc = sceneOf(S, tiles);
  sc.figure(x, y, z);
  im.paste(R.image(R.draw(sc, new R.Camera({ w: 900, h: 600, at: [x, y, z], yaw, pitch: -0.6, scale: 430 / r }))), 0, 30);
  im.paste(R.image(R.draw(sc, new R.Camera({ w: 596, h: 600, at: [x, 0, z], yaw, pitch: -Math.PI / 2, scale: 290 / r }))), 904, 30);
  [-0.9, 0, 0.9].forEach((a, k) => im.paste(R.image(R.draw(eyeSc, new R.Camera({ w: 498, h: 376, eye: [x, y + 1.65, z], yaw: yaw + a, pitch: process.env.PITCH === undefined ? 0.1 : +process.env.PITCH, fov: 74 }))), k * 501, 634));
  im.rect(0, 0, W, 28, INK);
  im.text(8, 7, S.world + ':' + S.seed + '  AT ' + Math.round(x) + ', ' + Math.round(y) + ', ' + Math.round(z) + '  ' + S.T.placeAt(x, y, z) + '   ABOVE: FROM BEHIND AND FROM OVERHEAD (' + 2 * r + ' M ACROSS); BELOW: THROUGH THE EYE, LEFT, AHEAD, RIGHT', PAPER, 1);
  return im;
}

// ------------------------------------------------------------ many at once
// a sheet's numbers on one line: how long the fastest way is, what it is made of, what is forced, what is wrong
function brief(f) {
  const w = f.way || {}, by = w.by || {}, tot = Object.values(by).reduce((a, b) => a + b, 0) || 1;
  return 'top ' + Math.round(f.summit) + ' way ' + f.length + ' m cliffs ' + f.cliffs + ' | ' + (w.error ? 'ROUTE FAILED ' + w.error.slice(0, 120) : (w.reached ? 'reached' : 'NOT REACHED (stops ' + JSON.stringify(w.stops) + ')') + ' ' + w.seconds + ' s | '
    + Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + Math.round((100 * v) / tot) + '%').join(' ') + ' | forced ' + (w.forced || []).join(',') + ' | bait ' + w.bait + ' deadly ' + w.deadly + ' | longest ' + w.longest
    + (w.acts ? ' | fifths ' + w.acts.map((a) => a.lead + (a.second ? '+' + a.second : '')).join(' > ') + ' (' + w.acts.filter((a, i) => i && a.lead !== w.acts[i - 1].lead).length + ' changes) | first ' + Object.entries(w.first).map(([k, v]) => k + ' ' + v + ' s').join(', ') : '')) + (w.naive ? ' | naive ' + w.naive : '') + (w.zones ? ' | zones ' + w.zones + (w.zoneRule ? ' (first three forcing ' + w.zoneRule.firstForcing + '/' + w.zoneRule.firstOf + (w.zoneRule.allDifferent ? ', all different' : '') + '; above them pairs forced ' + w.zoneRule.aboveCombo + '/' + w.zoneRule.aboveOf + ', triples ' + (w.zoneRule.aboveTriple || 0) + '; world forces ' + ((w.zoneRule.forcedWorld || []).join(',') || 'nothing') + ')' : '') : '');
}
function save(im, name) { fs.mkdirSync(OUT, { recursive: true }); const f = path.join(OUT, name + '.png'); fs.writeFileSync(f, im.png()); return f; }
// run `node survey.js <args>` for each job on every core; resolves with each one's last line of output
const LIMIT = +process.env.LIMIT || 240000;
function fanOut(jobs) {
  const { spawn } = require('child_process'), n = Math.max(1, os.cpus().length), out = new Array(jobs.length);
  let next = 0;
  const one = () => new Promise((res) => {
    const i = next++;
    if (i >= jobs.length) return res();
    const t0 = Date.now(), c = spawn(process.execPath, [__filename, ...jobs[i]], { env: process.env });
    let s = '';
    c.stdout.on('data', (d) => (s += d)); c.stderr.on('data', (d) => (s += d));
    // (a world that will not finish is stopped, and the rest go on: four minutes is several times what one should take)
    const stop = setTimeout(() => { s += '\nSTOPPED: took over ' + Math.round(LIMIT / 1000) + ' s'; c.kill('SIGKILL'); }, LIMIT);
    c.on('close', (code) => { clearTimeout(stop); out[i] = { job: jobs[i], code: code === null ? 1 : code, ms: Date.now() - t0, out: s.trim() }; res(one()); });
  });
  return Promise.all(Array.from({ length: n }, one)).then(() => out);
}
function stack(ims, gap) {
  const w = Math.max(...ims.map((i) => i.w)), h = ims.reduce((s, i) => s + i.h + (gap || 0), 0), im = new Image(w, h, PAPER);
  let y = 0;
  for (const i of ims) { im.paste(i, 0, y); y += i.h + (gap || 0); }
  return im;
}

async function main() {
  const [cmd, ...a] = process.argv.slice(2), t0 = Date.now();
  if (cmd === 'card' || cmd === 'sheet' || cmd === 'keep') {
    const S = open(a[0], +a[1] || 1), name = a[0] + '-' + S.seed;
    if (cmd === 'card') { const f = save(card(S), name + '-card'); fs.mkdirSync(path.join(OUT, 'raw'), { recursive: true }); fs.writeFileSync(path.join(OUT, 'raw', name + '.rgb'), thumb(S).raw()); console.log(JSON.stringify(Object.assign(S.facts, { ms: Date.now() - t0, file: f }))); return; }
    const parts = sheet(S), way = S.facts.way && !S.facts.way.error ? parts[1] : null, legs = parts.slice(way ? 2 : 1), files = [save(way ? stack([parts[0], way], 6) : parts[0], name + '-card')];
    // (a sheet is long: the legs two to a picture, so each can be read at its own size)
    for (let i = 0; i < legs.length; i += 2) files.push(save(stack(legs.slice(i, i + 2), 6), name + '-legs' + (i / 2 + 1)));
    const mv = moves(S);
    if (mv) files.push(save(mv, name + '-moves'));
    if (cmd === 'keep') {
      // (the card with the fastest way under it; the legs, one under another; and the numbers)
      const dir = process.env.KEEP_DIR || path.join(G.ROOT, 'docs', 'worlds'); fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, a[0] + '.png'), (way ? stack([parts[0], way], 6) : parts[0]).png()); if (process.env.SHEETS) fs.writeFileSync(path.join(dir, a[0] + '-sheet.png'), stack(legs, 6).png());
      fs.writeFileSync(path.join(dir, a[0] + '.json'), JSON.stringify(S.facts, null, 1));
      if (mv && process.env.SHEETS) fs.writeFileSync(path.join(dir, a[0] + '-moves.png'), mv.png());
    }
    fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify(S.facts, null, 1));
    if (!process.send && process.stdout.isTTY) console.log(brief(S.facts));
    console.log(JSON.stringify(Object.assign(S.facts, { ms: Date.now() - t0, tiles: S.tiles.map.size, tileMs: S.tiles.ms, files })));
    return;
  }
  if (cmd === 'look') {
    const S = open(a[0], +a[1] || 1);
    S.coarse = coarse(S, 300, 6);
    const f = save(look(S, +a[2], +a[3], +a[4] || 30, a[5] === undefined ? undefined : +a[5]), a[0] + '-' + S.seed + '-look-' + Math.round(+a[2]) + '_' + Math.round(+a[3]));
    console.log(JSON.stringify({ file: f, ms: Date.now() - t0 }));
    return;
  }
  if (cmd === 'crossing') {
    // the n-th nearest crossing to the way: from behind, from overhead, and through the eye coming up to it
    const S = open(a[0], +a[1] || 1), T = S.T, W = T.wayOver(), c = T.summit, X = T.crossingsIn(c.x - 800, c.z - 800, c.x + 800, c.z + 800);
    const off = (C) => Math.min(...W.map((P) => Math.hypot(C.x - P.x, C.z - P.z)), 1e9), C = X.sort((p, q) => off(p) - off(q))[+a[2] || 0];
    if (!C) { console.log(JSON.stringify({ crossings: X.length, fissuresOnWay: W.length })); return; }
    const wx = (q, p) => (C.ax ? p * C.sg : q * C.sa), wz = (q, p) => (C.ax ? q * C.sa : p * C.sg), al = C.ax ? [0, C.sa] : [C.sa, 0], yaw = yawTo(al[0], al[1]);
    const mx = wx((C.qN + C.qF) / 2, C.pA + 1), mz = wz((C.qN + C.qF) / 2, C.pA + 1), tiles = S.tiles.rect(mx - 30, mz - 30, mx + 30, mz + 30), sc = sceneOf(S, tiles), plain = sceneOf(S, tiles);
    // (the eye comes up to the edge along the line a body would take, then looks down from the brink)
    const edge = C.qN + (C.single ? 2 : 0), im = new Image(1500, 1010, PAPER), eyes = new Image(1500, 760, PAPER), back = [edge - 10, edge - 6.5, edge - 3.5, edge - 0.8, edge - 0.8], line = C.pA + (C.single ? 0.5 : 0.9);
    sc.figure(wx(C.qN - 4.5, line), standY(S, wx(C.qN - 4.5, line), wz(C.qN - 4.5, line)), wz(C.qN - 4.5, line));
    im.paste(R.image(R.draw(sc, new R.Camera({ w: 900, h: 600, at: [mx, C.rim, mz], yaw, pitch: -0.55, scale: 17 }))), 0, 30);
    im.paste(R.image(R.draw(sc, new R.Camera({ w: 596, h: 600, at: [mx, 0, mz], yaw, pitch: -Math.PI / 2, scale: 13 }))), 904, 30);
    back.forEach((q, k) => {
      const x = wx(q, line), z = wz(q, line), sub = R.image(R.draw(plain, new R.Camera({ w: 296, h: 300, eye: [x, standY(S, x, z) + 1.65, z], yaw, pitch: k === 4 ? -0.6 : -0.14, fov: 74 })));
      const big = R.image(R.draw(plain, new R.Camera({ w: 496, h: 376, eye: [x, standY(S, x, z) + 1.65, z], yaw, pitch: k === 4 ? -0.6 : -0.14, fov: 74 })));
      eyes.paste(big, (k % 3) * 500, Math.floor(k / 3) * 380); eyes.text((k % 3) * 500 + 6, Math.floor(k / 3) * 380 + 6, String(k + 1), INK, 3, PAPER);
      sub.text(4, 4, k === 4 ? 'AT THE EDGE, LOOKING DOWN' : (edge - q).toFixed(1) + ' M BEFORE THE EDGE', INK, 1, PAPER);
      im.paste(sub, k * 300, 634);
    });
    // (the four views alone, numbered and nothing else said: for someone who has not been told what the place is for)
    save(eyes, a[0] + '-' + S.seed + '-crossing' + (+a[2] || 0) + '-eyes');
    im.rect(0, 0, 1500, 28, INK);
    im.text(8, 7, S.world + ':' + S.seed + '  CROSSING ' + (+a[2] || 0) + ' (' + (C.single ? 'ONE WALL' : 'TWO WALLS') + ', ' + Math.round(off(C)) + ' M OFF THE WAY)  FROM BEHIND, FROM OVERHEAD, AND THROUGH THE EYE COMING UP TO IT', PAPER, 1);
    console.log(JSON.stringify({ file: save(im, a[0] + '-' + S.seed + '-crossing' + (+a[2] || 0)), ms: Date.now() - t0, crossings: X.length, fissuresOnWay: W.length, off: Math.round(off(C)) }));
    return;
  }
  if (cmd === 'board-page') {
    // the board's last run (tools/survey/board.js: test/out/survey/board.json) as the worlds page reads it: for each
    // world, at its own seed where the board has it, the marks it fails with their numbers
    const PA = G.load(), B = JSON.parse(fs.readFileSync(path.join(OUT, 'board.json'), 'utf8')), worlds = {};
    for (const w of PA.Worlds.list) {
      const rows = B.rows.filter((r) => r.world === w.id && r.j), r = rows.find((q) => q.seed === (w.seed || 1)) || rows[0];
      if (r) worlds[w.id] = { seed: r.seed, passed: r.j.marks.filter((m) => m.ok).length, of: r.j.marks.length, fails: r.j.marks.filter((m) => m.ok === false).map((m) => ({ name: m.name, why: m.num })) };
    }
    const dir = path.join(G.ROOT, 'docs', 'worlds'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'board.json'), JSON.stringify({ worlds }, null, 1));
    for (const id in worlds) console.log(id + ':' + worlds[id].seed, worlds[id].passed + ' of ' + worlds[id].of, '| fails: ' + worlds[id].fails.map((f) => f.name).join('; '));
    return;
  }
  if (cmd === 'keep-all') {
    // every world in the registry kept (card, sheet, numbers) into a folder: what the worlds page shows. Seeds: each world's `seed`, or 1
    const PA = G.load(), dir = path.resolve(a[0] || path.join(G.ROOT, 'docs', 'worlds'));
    process.env.KEEP_DIR = dir;
    const res = await fanOut(PA.Worlds.list.map((w) => ['keep', w.id, String((w.sheet && w.sheet.seed) || w.seed || 1)]));
    for (const r of res) console.log(r.job[1], Math.round(r.ms / 1000) + ' s', r.code === 0 ? 'kept' : 'FAILED ' + r.out.slice(-400));
    console.log('kept ' + res.filter((r) => r.code === 0).length + ' of ' + res.length + ' worlds in ' + dir + ' in ' + Math.round((Date.now() - t0) / 1000) + ' s');
    if (res.some((r) => r.code !== 0)) process.exitCode = 1;
    return;
  }
  if (cmd === 'sheets') {
    const res = await fanOut(a.map((w) => { const [id, seed] = w.split(':'); return ['sheet', id, seed || '1']; }));
    for (const r of res) console.log(r.job.slice(1).join(':'), Math.round(r.ms / 1000) + ' s', r.code === 0 ? brief(JSON.parse(r.out.split('\n').pop())) : 'FAILED ' + r.out.slice(-800));
    console.log('sheets of ' + res.length + ' in ' + (Date.now() - t0) + ' ms');
    return;
  }
  if (cmd === 'wall') {
    const jobs = a.map((w) => { const [id, seed] = w.split(':'); return ['card', id, seed || '1']; }), res = await fanOut(jobs);
    for (const r of res) console.log(r.job.slice(1).join(':'), r.code === 0 ? r.out.split('\n').pop() : 'FAILED ' + r.out.slice(-600));
    // (the cards small, two across, on one picture)
    const th = res.filter((r) => r.code === 0).map((r) => Image.fromRaw(fs.readFileSync(path.join(OUT, 'raw', r.job[1] + '-' + r.job[2] + '.rgb'))));
    const rows = [];
    for (let i = 0; i < th.length; i += 2) { const row = new Image(1500, 360, PAPER); row.paste(th[i], 0, 0); if (th[i + 1]) row.paste(th[i + 1], 752, 0); rows.push(row); }
    for (let i = 0; i < rows.length; i += 4) console.log('wall picture ' + save(stack(rows.slice(i, i + 4)), (process.env.NAME || 'wall') + (i ? '-' + (i / 4 + 1) : '')));
    console.log('wall of ' + jobs.length + ' in ' + (Date.now() - t0) + ' ms');
    return;
  }
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(0, 11).join('\n'));
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { open, card, sheet, leg, look, coarse, facts, sceneOf, standY, save };
