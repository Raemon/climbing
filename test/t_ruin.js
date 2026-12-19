'use strict';
// The Ruin era: rolled from the seed beside Iron, the same for the same seed, both rolled, shown by name; Iron built as it
// was (golden hashes of a high zone, every mid place, the tower and seed 7's town); in Ruin every tier passes zcheck and
// holds what its greybox holds (the G vs R diff), the town's and the hill's built pieces hold in the routes' reservations
// what Iron's do, the tower's checks pass and its shaft has come down, the lighthouse is dark and the Guard's bell is down.
// usage: node test/t_ruin.js     GOLD=1 prints the Iron hashes
const path = require('path');
require('./harness');
for (const f of ['core', 'noise', 'world', 'player', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'wfc', 'growth', 'cave', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', 'zones_sea', 'zones_mid', 'zones_town', 'zones_cave', 'zones_mine', 'zones_hill', 'zones_high', 'tower', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, Zs = PA.Zones, M = PA.ZonesMid, ZH = PA.ZonesHigh, HG = PA.HaarGraph;
let fails = 0;
const t0 = Date.now();
const check = (name, ok, got) => { if (!ok) fails++; if (!ok || process.env.VERBOSE) console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || got === undefined ? '' : '  got ' + JSON.stringify(got).slice(0, 300))); };
const hs = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return (h >>> 0).toString(16); };
const pc = (P) => JSON.stringify([P.kind, P.bb, P.occ ? Array.from(P.occ) : null, P.extras, P.props]);

// ------------------------------------------------------------ the roll
const rolled = {};
for (let s = 0; s < 2000; s++) { const e = PA.eraOf(s * 7919 + 3); rolled[e] = (rolled[e] || 0) + 1; check('roll: seed ' + s + ' rolls the same era twice', PA.eraOf(s * 7919 + 3) === e); }
check('roll: every built era rolled, near evenly ' + JSON.stringify(rolled), Object.keys(rolled).sort().join() === PA.ERAS_BUILT.slice().sort().join() && Math.max(...Object.values(rolled)) - Math.min(...Object.values(rolled)) < 200);
check('roll: the title reads The Haar · Ruin', 'The Haar · ' + PA.era('R').name === 'The Haar · Ruin');
check('roll: a terrain is in the era asked of it, else its seed\'s', new PA.TerrainD(1013, 'I').era === 'I' && new PA.TerrainD(1013).era === PA.eraOf(1013));

// ------------------------------------------------------------ Iron as it was
const GOLD = { high: '182c827e', mid: 'df7555f', tower: 'fb6d3999', town7: 'dac9bab9' };
const node = (id, v) => ({ tier: HG.POOL[id].tier, inputs: { crux: [v], tags: [], difficulty: 4 }, in: { x: 0, y: 116, z: 0 }, out: { x: 30, y: 116 + [0, 0, 0, 0, 30, 28, 26][HG.POOL[id].tier], z: 0 } });
const inputs = { o: [0, 0], d: [1, 0], y: 3, base: 0 };
const IDS = ['gardens', 'rifts', 'incline', 'woods', 'chute', 'lid'], HIGH = Object.keys(ZH.PLACES);
const gold = {};
gold.high = hs(HIGH.map((id) => Zs.hash(ZH.make(id, node(id, HG.POOL[id].crux.options[0]), { seed: 1, era: 'I' }).inst)).join());
gold.mid = hs(IDS.map((id) => { const r = Zs.make(M.withCrux(M.PLACES[id], M.PLACES[id].crux.options.slice(0, M.PLACES[id].crux.count || 1)), inputs, { seed: 1, era: 'I' }); return Zs.hash(r.inst) + JSON.stringify(r.props); }).join());
const towerOf = (era) => new PA.Tower(0x7077, { x: 0, y: 200, z: 0 }, () => 180, era);
gold.tower = hs(JSON.stringify(towerOf('I').boxes));
const T7 = new PA.TerrainD(7, 'I');
gold.town7 = hs(T7.harbour.zones.get('town').pieces.map(pc).join('|'));
if (process.env.GOLD) console.log(JSON.stringify(gold));
for (const k in GOLD) check('Iron: ' + k + ' is built as it was', gold[k] === GOLD[k], gold[k]);

// ------------------------------------------------------------ Ruin, tier by tier: zcheck and the G vs R diff
const zone = (name, res) => {
  const d = Zs.diff(res.greybox, res.inst, res.grid);
  check('Ruin ' + name + ': zcheck passes', res.report.ok, res.report.failures.slice(0, 3));
  check('Ruin ' + name + ': holds what its greybox holds', !d.length && !(res.diff || []).length, d.slice(0, 2));
  return res;
};
const FR = { a: [1, 0], b: [0, 1], at: (s, t) => [s, t], s: (x) => x, t: (x, z) => z };
const sea = new PA.SeaZones.Sea(FR, 1013, { era: 'R', options: [{ place: 'container', side: 0 }, { place: 'crane', side: -1 }, { place: 'spit', side: 1 }] }).finish();
for (const z of sea.all()) zone('sea ' + z.spec.id, z);
check('Ruin: the Guard\'s bell lies on its deck', sea.zones.guard.props.filter((p) => p.parts && p.parts.some((q) => q.m === 'clay')).length === 1 && sea.zones.guard.props.some((p) => p.parts && p.parts.some((q) => q.m === 'bronze')));
check('Ruin: no lamp burns at sea but a tended one', sea.all().every((z) => z.props.every((p) => p.type !== 'lamp' || p.light === 'tended')));
let props = 0;
for (const id of IDS) { const r = zone('mid ' + id, Zs.make(M.withCrux(M.PLACES[id], M.PLACES[id].crux.options.slice(0, M.PLACES[id].crux.count || 1)), inputs, { seed: 1, era: 'R' })); props += r.props.length; }
for (const id of HIGH) zone('high ' + id, ZH.make(id, node(id, HG.POOL[id].crux.options[0]), { seed: 1, era: 'R' }));
check('Ruin: the mid places are overgrown (' + props + ' props)', props > IDS.length * 3);
const tw = towerOf('R'), ti = towerOf('I');
check('Ruin: the tower passes its own checks', !tw.problems.length, tw.problems.slice(0, 3));
check('Ruin: the tower holds the way Iron does', JSON.stringify(tw.edges.map((e) => [e.v, e.a, e.b])) === JSON.stringify(ti.edges.map((e) => [e.v, e.a, e.b])));
check('Ruin: the tower\'s shaft has come down', tw.boxes.filter((b) => b.role === 'body' && b.sec < 2).reduce((n, b) => n + b.y1 - b.y0, 0) < 0.8 * ti.boxes.filter((b) => b.role === 'body' && b.sec < 2).reduce((n, b) => n + b.y1 - b.y0, 0));

// ------------------------------------------------------------ Ruin on land: the town's and the hill's pieces in the routes' reservations
const cells = (pieces) => {
  const m = new Map();
  for (const P of pieces) if (P.occ) { const b = P.bb, ni = b.i1 - b.i0 + 1, nj = b.j1 - b.j0 + 1; for (let k = b.k0; k <= b.k1; k++) for (let j = b.j0; j <= b.j1; j++) for (let i = b.i0; i <= b.i1; i++) { const v = P.occ[((k - b.k0) * nj + (j - b.j0)) * ni + (i - b.i0)]; if (v) m.set(i + ',' + k + ',' + j, v === 2 ? 0 : 1); } }
  return m;
};
const TI = new PA.TerrainD(1013, 'I'), TR = new PA.TerrainD(1013, 'R');
for (const job of ['town', 'hill']) {
  const zi = TI.harbour.zones.get(job), zr = TR.harbour.zones.get(job), ci = cells(zi.pieces), cr = cells(zr.pieces);
  let n = 0, bad = 0;
  for (const q of zr.res) {
    check('Ruin ' + job + ' ' + q.place.place + ': zcheck passes', q.report.ok, q.report.failures.slice(0, 3));
    for (const [key, e] of q.grid.cells) {
      if ((e.ko === undefined || e.ko === 'anchor' || e.ko === 'keep') && (e.nh === undefined || e.nh === 'anchor')) continue;
      const i = Math.floor(key / 67108864) - 4096, rem = key - (i + 4096) * 67108864, k = Math.floor(rem / 8192) - 4096, j = rem - (k + 4096) * 8192 - 4096;
      for (const kk of [j * 2, j * 2 + 1]) { const c = i + ',' + kk + ',' + k; n++; if ((ci.get(c) || 0) !== (cr.get(c) || 0)) bad++; }
    }
  }
  check('Ruin ' + job + ': its pieces hold what Iron\'s do in ' + n + ' reserved cells (' + bad + ' differ)', n > 0 && bad === 0);
  // (a cell Iron has that Ruin has lost: what is overgrown may outweigh what fell, so counts alone do not tell)
  check('Ruin ' + job + ': something has come down', [...ci].some(([c, v]) => v && !cr.get(c)));
}
check('Ruin: no lamp in the town but the tended', TR.harbour.zones.get('town').pieces.every((P) => P.props.every((p) => p.type !== 'lamp' || p.light === 'tended')));
TR.harbour.sea.finish(); { const it = TR.harbour.warm(-1e4, -1e4, 1e4, 1e4); while (!it.next().done); }
check('Ruin: the lighthouse is dark', !TR.harbour.pieces.some((P) => P.harbour && P.harbour.kind === 'lighthouse' && P.props.some((p) => p.type === 'beacon')));
check('Ruin: a crane lies fallen on Fish Quay', TR.harbour.pieces.some((P) => P.kind === 'iron-toppled'));
check('Ruin: the island sounds as Ruin', TR.placeAt(TR.start.x, 2, TR.start.z) === 'h_R_shoals');
console.log(fails ? fails + ' FAILED' : 'all ok', '|', ((Date.now() - t0) / 1000).toFixed(1), 's');
process.exit(fails ? 1 : 0);
