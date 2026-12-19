'use strict';
// The Haar: the Fells cut deeper and wetter, with a way in from the sea (harbour.js) and hills that step back a hand's
// width at a time (terrain_d.js). Checks the land (the same from a seed every time; a start on a pier out at sea; a
// summit above the cloud; a town under the first cliff, its room 90-150 m; the climb won only at the tower's gate; scree round
// the shore), then the sea:
//   (streaming along the Long Line: test/t_haar_stream.js)
//   zones:     every zone of the sea made and proven (zcheck), the Guard's deck where the sea's ways leave from.
// The town's ways are zones (t_zones_town). And the steep hills: the slab steps are there, and no body can stand on one.
// usage: node test/t_haar.js [seeds]    VERBOSE=1 for every run
const path = require('path');
const { run } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'wfc', 'growth', 'cave', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', 'zones_sea', 'zones_town', 'zones_cave', 'zones_hill', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'tower', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, TU = PA.TUNE;
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : [1013];
const VERBOSE = !!process.env.VERBOSE;
let fails = 0;
const fail = (m) => { console.log('FAIL: ' + m); fails++; };
const tally = {};
const names = (res) => res.events.map((e) => e.type).filter((e) => e !== 'step').join(',');

// (a shore with little room for the town: the island built all the same)
{
  const t0 = Date.now(), T = new PA.TerrainD(11);
  if (Date.now() - t0 > 15000 || !T.harbour.zones) fail('11: the island with little room for the town was not built (' + (Date.now() - t0) + ' ms)');
}

for (const seed of SEEDS) {
  const t0 = Date.now();
  const R = new PA.Region(seed, 'haar'), T = R.T, H = T.harbour, F = H.F;
  const log = (what, ok, res) => { const t = (tally[what] = tally[what] || { tried: 0, ok: 0 }); t.tried++; if (ok) t.ok++; if (VERBOSE || !ok) console.log(' ', seed, what, ok ? 'ok' : 'FAILED', res ? names(res) : ''); };
  // ------------------------------------------------------------ the land
  const again = new PA.TerrainD(seed);
  for (const [x, z] of [[0, 0], [T.start.x, T.start.z], [T.shore.x, T.shore.z]]) if (again.height(x, z) !== T.height(x, z)) fail(seed + ': not the same land from the same seed');
  if (again.start.x !== T.start.x || again.harbour.pieces.length !== H.pieces.length) fail(seed + ': not the same harbour from the same seed');
  if (T.summit.y < 195 || T.summit.y > 205) fail(seed + ': the summit (' + T.summit.y.toFixed(1) + ') is not at about 200');
  if (T.summit.y < T.cloud.hi + 20) fail(seed + ': the summit (' + T.summit.y.toFixed(0) + ') is not well above the cloud (' + T.cloud.hi.toFixed(0) + ')');
  if (T.lips.length !== 7) fail(seed + ': ' + T.lips.length + ' stretch cliffs, not 7');
  T.lips.slice(1).forEach((l, i) => { const R0 = (1 - T.BT[T.zoneBand[i + 1]]) * T.BH[T.zoneBand[i + 1]]; if (Math.abs(l - PA.TerrainD.LIPS[i]) > 0.01 || R0 < 9.5 || R0 > 12) fail(seed + ': stretch cliff ' + (i + 1) + ' is ' + R0.toFixed(1) + ' m to a lip at ' + l.toFixed(1)); });
  if (Math.abs(T.cloud.lo - 104) > 0.5 || Math.abs(T.cloud.hi - 117.5) > 0.5) fail(seed + ': the cloud lid is at ' + T.cloud.lo.toFixed(0) + '-' + T.cloud.hi.toFixed(0) + ', not 104-116');
  if (T.benches.length !== 6 || T.benches.some((row) => PA.TerrainD.SECTORS.some((s) => !(row[s].d > 0 && row[s].w > 0)))) fail(seed + ': a tier with no bench in a sector');
  if (T.placeAt(T.benches[3].C.x, T.benches[3].C.y + 1, T.benches[3].C.z) !== 'h_crest') fail(seed + ': the tier over the lid is not clear air');
  if (T.height(T.start.x, T.start.z) > -1) fail(seed + ': the start is not out at sea');
  if (!/shoals/.test(T.placeAt(T.start.x, T.start.y, T.start.z))) fail(seed + ': the start is not out on the sea (' + T.placeAt(T.start.x, T.start.y, T.start.z) + ')');
  if (T.placeAt(T.summit.x, T.summit.y + 1, T.summit.z) !== 'h_summit') fail(seed + ': the summit is not the summit');
  // (the Haar opts out of the Fells' own rock: no land on its benches, its rock painted by height, its plain cliffs)
  if (T.ownRock || T.fellLand || T.paintAt || T.shapeV !== PA.TerrainC.PLAIN_SHAPE_V) fail(seed + ": the Haar has the Fells' own rock");
  R.update(T.start.x, T.start.z, Infinity);
  const sy = R.groundAt(T.start.x, T.start.z);
  if (Math.abs(sy - T.start.y) > 0.05) fail(seed + ': the pier head is not under the start (' + sy + ')');
  console.log('seed', seed, 'summit', T.summit.y.toFixed(0), 'cloud', T.cloud.lo.toFixed(0) + '-' + T.cloud.hi.toFixed(0), 'sea', H.path.map((e) => e.kind).join(','), '| town step', H.stepAt(0) ? H.stepAt(0).lip.toFixed(1) : '-', 'cliff', H.cliffAt(0).foot.toFixed(1) + '-' + H.cliffAt(0).lip.toFixed(1));

  const P = H.path, yaw = Math.atan2(-F.a[0], -F.a[1]);
  const body = (s, t, y, speed) => {
    const pl = new PA.Player(R.world), [x, z] = F.at(s, t);
    pl.reset({ x, y: y + 0.05, z, yaw });
    if (speed) { pl.vel.x = F.a[0] * speed; pl.vel.z = F.a[1] * speed; pl.momentum = 1; }
    return pl;
  };
  const near = (s0, s1) => { const [x0, z0] = F.at(s0, 0), [x1, z1] = F.at(s1, 0); R.update((x0 + x1) / 2, (z0 + z1) / 2, Infinity, Math.abs(s1 - s0) / 2 + 12); };

  // ------------------------------------------------------------ the sea's zones
  const S = H.sea.finish();
  for (const z of S.all()) if (!z.report.ok) fail(seed + ': ' + z.spec.id + ' fails zcheck: ' + z.report.failures.slice(0, 2).join('; '));
  log('the sea made, its zones proven (' + S.all().map((z) => z.spec.id + (z.canonical ? '*' : '')).join(' ') + ')', S.all().every((z) => z.report.ok));
  if (Math.abs(F.s(S.deck.c[0], S.deck.c[1]) - PA.SeaZones.AT.guard) > 20 || S.deck.y < 6 || S.deck.y > 8.5) fail(seed + ': the Guard\'s deck is not where it should be');

  // ------------------------------------------------------------ the town
  // (its ways are zones: t_zones_town proves them; here, that the town stands where the tiles want it, and the cliff)
  if (T.shore.room < 90 || T.shore.room > 150) fail(seed + ': the town room is ' + T.shore.room);
  const town = H.zones.get('town');
  if (!town || town.pieces.length < 10 || !town.scree) fail(seed + ': no town (' + (town ? town.pieces.length : 0) + ' pieces)');
  const gate = R.tower && R.tower.gate, at = (p) => ({ x: p.x, y: p.y + 0.5, z: p.z }), G = T.graph;
  if (!gate || !R.won(at(gate))) fail(seed + ': the tower\'s gate does not win');
  if (T.finish !== undefined || [G.nodes.quay.at, G.nodes.fold.at, T.fold, G.nodes.gauge.at, T.summit].some((p) => p && R.won(at(p)))) fail(seed + ': won short of the tower\'s gate');

  // ------------------------------------------------------------ the steep hills
  // tiles across the hills between the shore and the summit: slab steps, and a body set on one slides off it
  let slabs = 0, stood = 0, tried = 0;
  const SW = new Float64Array(7);
  // (below the cloud: the hills the slab was made for; the tiers above it are the zones')
  for (let f = 0.1, n = 0; f <= 0.9 && n < 7; f += 0.05) {
    const x = T.shore.x + (T.summit.x - T.shore.x) * f, z = T.shore.z + (T.summit.z - T.shore.z) * f;
    if (T.height(x, z) < 20 || T.height(x, z) > T.cloud.lo) continue;
    R.update(x, z, Infinity, 20); n++; f += 0.05;
  }
  for (const b of R.world.boxes) {
    if (!b.slab) continue;
    slabs++;
    if (tried >= 40 || b.x1 - b.x0 < 0.3 || b.z1 - b.z0 < 0.3 || (slabs % 5)) continue;
    // (a step well up the face: at its foot and its lip the steps run into the ground, which is ground)
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    // (a step of the slab itself: tops near it in the riser's face are flagged too, out to where the slab fades)
    // (and in the riser's face, a step or more up from the bench at its foot, as the tile has it)
    const o = T.heightG(cx, cz), f = o[4] - Math.floor(o[4]), gu = Math.max(1e-3, o[6]), base = o[3] - o[5] * f - ((1 - f) / gu < f / gu ? 0 : o[5]);
    T.slab(cx, cz, o, SW, 0);
    if (SW[0] < 0.3 || !(SW[5] > 0) || b.y1 < base + 0.75 || b.y1 > base + o[5] - 0.6) continue;
    T._inBlk = true;
    let top = -1e9, foot = 1e9;
    for (let dx = -2; dx <= 2; dx += 0.5) for (let dz = -2; dz <= 2; dz += 0.5) { const h = T.height(cx + dx, cz + dz); top = Math.max(top, h); foot = Math.min(foot, h); }
    T._inBlk = false;
    if (b.y1 > top - 1.2 || b.y1 < foot + 1.2) continue;
    tried++;
    const pl = new PA.Player(R.world);
    pl.reset({ x: cx, y: b.y1 + 0.02, z: cz, yaw: 0 });
    run(pl, 1.5, (time, w) => { w.mz = 0; w.mx = 0; });
    if (pl.onGround && Math.abs(pl.pos.y - b.y1) < 0.05 && Math.hypot(pl.pos.x - cx, pl.pos.z - cz) < 0.4) stood++;
  }
  console.log('  slab steps', slabs, 'tried', tried, 'stood on', stood, '|', ((Date.now() - t0) / 1000).toFixed(1), 's');
  if (slabs < 50) fail(seed + ': hardly any slab steps (' + slabs + ')');
  if (stood) fail(seed + ': a body stood on ' + stood + ' of ' + tried + ' slab steps');
}

console.log(Object.entries(tally).map(([k, v]) => k + ' ' + v.ok + '/' + v.tried).join(' | '));
for (const [k, v] of Object.entries(tally)) if (v.ok < v.tried) fail(k + ': ' + (v.tried - v.ok) + ' of ' + v.tried);
if (fails) process.exit(1);
