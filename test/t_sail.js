'use strict';
// The Sail era: rolled from the seed beside Iron and Ruin, shown by name; Iron and Ruin built as they were (golden
// hashes of the high zones, every mid place, the tower, seed 7's town and the sea); in Sail every tier passes zcheck and
// holds what its greybox holds (the G vs S diff), the town's and the hill's pieces hold in the routes' reservations what
// Iron's do, the tower passes its checks and carries canvas, the fleet is rigged, the lighthouse burns oil, the Bell
// has gone up from the Guard to the bell tower, and from every fork of a Sail island its landmarks pass G4.
// usage: node test/t_sail.js     GOLD=1 prints the hashes
const path = require('path');
require('./harness');
for (const f of ['core', 'noise', 'world', 'player', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'wfc', 'growth', 'cave', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', 'zones_sea', 'zones_mid', 'zones_town', 'zones_cave', 'zones_mine', 'zones_hill', 'zones_high', 'tower', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, Zs = PA.Zones, M = PA.ZonesMid, ZH = PA.ZonesHigh, HG = PA.HaarGraph, Land = PA.Land;
let fails = 0;
const t0 = Date.now();
const check = (name, ok, got) => { if (!ok) fails++; if (!ok || process.env.VERBOSE) console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || got === undefined ? '' : '  got ' + JSON.stringify(got).slice(0, 300))); };
const hs = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return (h >>> 0).toString(16); };
const pc = (P) => JSON.stringify([P.kind, P.bb, P.occ ? Array.from(P.occ) : null, P.extras, P.props]);

// ------------------------------------------------------------ the roll
const rolled = {};
for (let s = 0; s < 1500; s++) { const e = PA.eraOf(s * 7919 + 3); rolled[e] = (rolled[e] || 0) + 1; }
check('roll: Sail rolled with Iron and Ruin, near evenly ' + JSON.stringify(rolled), Object.keys(rolled).sort().join() === 'I,R,S' && Math.max(...Object.values(rolled)) - Math.min(...Object.values(rolled)) < 150);
check('roll: the title reads The Haar · Sail', 'The Haar · ' + PA.era('S').name === 'The Haar · Sail');
check('roll: a terrain is in Sail when asked', new PA.TerrainD(1013, 'S').era === 'S');

// ------------------------------------------------------------ Iron and Ruin as they were
const GOLD = { I: { high: '182c827e', mid: 'df7555f', tower: 'fb6d3999', town7: 'dac9bab9', sea: '7d260ca5' }, R: { high: '182c827e', mid: 'b0c4f055', tower: '5da45b7e', town7: '3c074ab3', sea: 'eea8bacd' } };
const FR = { a: [1, 0], b: [0, 1], at: (s, t) => [s, t], s: (x) => x, t: (x, z) => z }, OPTS = [{ place: 'container', side: 0 }, { place: 'crane', side: -1 }, { place: 'spit', side: 1 }];
const node = (id, v) => ({ tier: HG.POOL[id].tier, inputs: { crux: [v], tags: [], difficulty: 4 }, in: { x: 0, y: 116, z: 0 }, out: { x: 30, y: 116 + [0, 0, 0, 0, 30, 28, 26][HG.POOL[id].tier], z: 0 } });
const inputs = { o: [0, 0], d: [1, 0], y: 3, base: 0 };
const IDS = ['gardens', 'rifts', 'incline', 'woods', 'chute', 'lid'], HIGH = Object.keys(ZH.PLACES);
const mids = (era) => IDS.map((id) => Zs.make(M.withCrux(M.PLACES[id], M.PLACES[id].crux.options.slice(0, M.PLACES[id].crux.count || 1)), inputs, { seed: 1, era }));
const highs = (era) => HIGH.map((id) => ZH.make(id, node(id, HG.POOL[id].crux.options[0]), { seed: 1, era }));
const towerOf = (era) => new PA.Tower(0x7077, { x: 0, y: 200, z: 0 }, () => 180, era);
const seaOf = (era) => new PA.SeaZones.Sea(FR, 1013, { era, options: OPTS }).finish();
const gold = {};
for (const era of ['I', 'R']) {
  const g = (gold[era] = {});
  g.high = hs(highs(era).map((r) => Zs.hash(r.inst)).join());
  g.mid = hs(mids(era).map((r) => Zs.hash(r.inst) + JSON.stringify(r.props)).join());
  g.tower = hs(JSON.stringify(towerOf(era).boxes));
  g.town7 = hs(new PA.TerrainD(7, era).harbour.zones.get('town').pieces.map(pc).join('|'));
  g.sea = hs(seaOf(era).all().map((z) => Zs.hash(z.inst) + JSON.stringify(z.props)).join());
  for (const k in GOLD[era]) check((era === 'I' ? 'Iron' : 'Ruin') + ': ' + k + ' is built as it was', g[k] === GOLD[era][k], g[k]);
}
if (process.env.GOLD) console.log(JSON.stringify(gold));

// ------------------------------------------------------------ Sail, tier by tier: zcheck and the G vs S diff
const zone = (name, res) => {
  const d = Zs.diff(res.greybox, res.inst, res.grid);
  check('Sail ' + name + ': zcheck passes', res.report.ok, res.report.failures.slice(0, 3));
  check('Sail ' + name + ': holds what its greybox holds', !d.length && !(res.diff || []).length, d.slice(0, 2));
  return res;
};
const sea = seaOf('S'), seaI = seaOf('I');
for (const z of sea.all()) zone('sea ' + z.spec.id, z);
check('Sail: the Guard rings no bell (it hangs in the bell tower)', !sea.zones.guard.props.some((p) => p.parts && p.parts.some((q) => q.m === 'clay')));
check('Sail: every lamp at sea burns oil or is the tended lamp', sea.all().every((z) => z.props.every((p) => p.type !== 'lamp' || p.light === 'oil' || p.light === 'tended')));
const line = sea.legs[0], canvas = (ps) => ps.filter((p) => p.parts && p.parts.some((q) => q.m === 'canvas')).length;
check('Sail: the fleet is rigged, canvas on its yards (' + canvas(line.props) + ' rigs)', canvas(line.props) >= 3 && !line.props.some((p) => p.type === 'smoke'));
check('Sail: the fleet\'s hulls are Iron\'s, the route the same', Zs.hash(line.greybox) === Zs.hash(seaI.legs[0].greybox));
for (const r of mids('S')) zone('mid ' + r.spec.id, r);
for (const r of highs('S')) zone('high ' + r.spec.id, r);
const tw = towerOf('S'), ti = towerOf('I');
check('Sail: the tower passes its own checks', !tw.problems.length, tw.problems.slice(0, 3));
check('Sail: the tower holds the way Iron does', JSON.stringify(tw.edges.map((e) => [e.v, e.a, e.b])) === JSON.stringify(ti.edges.map((e) => [e.v, e.a, e.b])));
check('Sail: canvas drifts up the tower (' + canvas(tw.props) + ')', canvas(tw.props) >= 2);
for (const k of ['sheerlegs', 'treadwheel', 'cranetower', 'staithe', 'derrick', 'windmill', 'whim']) { const o = PA.KitSail.build(k, 7, {}); check('Sail kit: a ' + k + ' is built of something, on the grid', o.boxes.length > 4 && !o.offgrid && o.bbox.y1 > 6, [o.boxes.length, o.offgrid, o.bbox]); }
const sh = PA.KitSail.build('ship', 9, { L: 44 });
check('Sail kit: the ship has no funnel and carries three masts', !sh.boxes.some((q) => q.tag === 'funnel') && sh.parts.filter((q) => q.k === 'pole' && q.m === 'wood' && q.r >= 0.2).length === 3);

// ------------------------------------------------------------ Sail on land: the town's and the hill's pieces in the routes' reservations
const cells = (pieces) => {
  const m = new Map();
  for (const P of pieces) if (P.occ) { const b = P.bb, ni = b.i1 - b.i0 + 1, nj = b.j1 - b.j0 + 1; for (let k = b.k0; k <= b.k1; k++) for (let j = b.j0; j <= b.j1; j++) for (let i = b.i0; i <= b.i1; i++) { const v = P.occ[((k - b.k0) * nj + (j - b.j0)) * ni + (i - b.i0)]; if (v) m.set(i + ',' + k + ',' + j, v === 2 ? 0 : 1); } }
  return m;
};
const TI = new PA.TerrainD(1013, 'I'), TS = new PA.TerrainD(1013, 'S');
for (const job of ['town', 'hill']) {
  const zi = TI.harbour.zones.get(job), zs = TS.harbour.zones.get(job), ci = cells(zi.pieces), cs = cells(zs.pieces);
  let n = 0, bad = 0;
  for (const q of zs.res) {
    check('Sail ' + job + ' ' + q.place.place + ': zcheck passes', q.report.ok, q.report.failures.slice(0, 3));
    for (const [key, e] of q.grid.cells) {
      if ((e.ko === undefined || e.ko === 'anchor' || e.ko === 'keep') && (e.nh === undefined || e.nh === 'anchor')) continue;
      const i = Math.floor(key / 67108864) - 4096, rem = key - (i + 4096) * 67108864, k = Math.floor(rem / 8192) - 4096, j = rem - (k + 4096) * 8192 - 4096;
      for (const kk of [j * 2, j * 2 + 1]) { const c = i + ',' + kk + ',' + k; n++; if ((ci.get(c) || 0) !== (cs.get(c) || 0)) bad++; }
    }
  }
  check('Sail ' + job + ': its pieces hold what Iron\'s do in ' + n + ' reserved cells (' + bad + ' differ)', n > 0 && bad === 0);
}
check('Sail: no lamp in the town but oil or the tended', TS.harbour.zones.get('town').pieces.every((P) => P.props.every((p) => p.type !== 'lamp' || p.light === 'oil' || p.light === 'tended')));
const bt = TS.landmarks.find((L) => L.cls === 'tall-thin' && L.zone === 'rooftops');
check('Sail: the Bell hangs in the bell tower', !!bt && TS.harbour.zones.get('town').pieces.some((P) => P.props.some((p) => p.parts && p.parts.some((q) => q.m === 'bronze'))));
TS.harbour.sea.finish(); { const it = TS.harbour.warm(-1e4, -1e4, 1e4, 1e4); while (!it.next().done); }
check('Sail: the lighthouse is lit, by oil', TS.harbour.pieces.some((P) => P.harbour && P.harbour.kind === 'lighthouse' && P.props.some((p) => p.type === 'beacon')) && TS.landmarks.find((L) => L.id === 'anchor.line').glows.every((g) => g.light === 'oil'));
check('Sail: a sailing ship at her berth', !!TS.harbour.berth && TS.harbour.berth.obj.sailed && !TS.harbour.berth.obj.boxes.some((q) => q.tag === 'funnel'));
check('Sail: the island sounds as Sail', TS.placeAt(TS.start.x, 2, TS.start.z) === 'h_S_shoals');

// ------------------------------------------------------------ G4 from every fork of a Sail island
const SEED = +process.env.SEED || 3, RS = new PA.Region(SEED, 'haar'), T = RS.T, look = PA.PLACES.harbour.look, F = Land.fogOf(look, T.cloud);
check('G4: seed ' + SEED + ' rolls Sail', T.era === 'S');
for (const fork of T.forks) { const c = Land.check(T, look, F, fork, T.landmarks); check('G4: seed ' + SEED + ' ' + fork.id + ' (' + c.opts.map((o) => o.cls).join(', ') + ')', c.ok, { opts: c.opts.filter((o) => !o.ok), pairs: c.pairs.filter((p) => !p.ok), decoys: c.decoys }); }
console.log(fails ? fails + ' FAILED' : 'all ok', '|', ((Date.now() - t0) / 1000).toFixed(1), 's');
process.exit(fails ? 1 : 0);
