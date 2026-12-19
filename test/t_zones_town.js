'use strict';
// The town (src/zones_town.js): on the default islands (FULL=1: 200), the three ways up from Fish Quay, each a zone
// fitted to its lane and proven by zcheck (or its canonical instance), reaching the lip of the Town Cliff; the town
// round them (streets, lots of every size, WFC roofs: restarts at most 20 in 99% of blocks); the Scree; and the fork at
// the quay: the three town landmarks visible through the mist, standing against what is behind them, told apart by
// shape (one tall-thin, one wide-low, one arm). Variety: derivations of each place over 50 seeds.
// usage: node test/t_zones_town.js [seeds]   FULL=1
const path = require('path');
require('./harness');
for (const f of ['noise', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'wfc', 'growth', 'cave', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', 'zones_town', 'zones_cave', 'zones_hill', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, ZT = PA.ZonesTown, Gr = PA.Grammar, Zs = PA.Zones, FULL = !!process.env.FULL;
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : FULL ? Array.from({ length: 200 }, (_, i) => i + 1) : [2026, 7];
let fails = 0;
const t0 = Date.now();
const check = (name, ok, got) => { if (!ok) fails++; if (!ok || process.env.VERBOSE) console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || got === undefined ? '' : '  got ' + JSON.stringify(got))); };
const st = { zones: 0, ok: 0, canon: 0, ms: [], restarts: [], wfcFail: 0, kinds: {}, sizes: [], forks: 0, forkOk: 0, shape: 0 };
for (const seed of SEEDS) {
  const T = new PA.TerrainD(seed), H = T.harbour, F = H.F, t1 = Date.now(), v = H.zones.get('town');
  st.ms.push(Date.now() - t1);
  check(seed + ': the town has three ways up', v.res.length + (v.cave ? 1 : 0) >= 3, v.res.length);
  for (const q of v.res) {
    st.zones++; st.ok += q.report.ok ? 1 : 0; st.canon += q.canonical ? 1 : 0;
    // (on the hill over the cliff: the ground under the way out is where it stands, and the cliff's foot is far below)
    const out = q.inst.ports.outs[0], g = ZT.groundOf(T)(out[0], out[2]), c = H.cliffAt(F.t(out[0], out[2]));
    check(seed + ': ' + q.place.place + ' comes out on the lip (' + out[1].toFixed(1) + ' over ground ' + g.toFixed(1) + ', foot ' + c.foot.toFixed(1) + ')' + (q.route.forced ? ' forced' : ''), out[1] - c.foot > 5 && !!q.walkOff && g > out[1] - 4);
    check(seed + ': ' + q.place.place + "'s crux is the graph's or its stand-in (" + q.place.graphCrux + ' -> ' + q.place.crux[0] + ')', q.inst.crux.length >= 1 && q.inst.crux.every((cr) => ZT.buildable(q.place.graphCrux, false).includes(cr.verb)));
  }
  st.restarts.push(...v.fabric.stats.restarts); st.wfcFail += v.fabric.stats.failed;
  for (const b of v.fabric.built) { st.kinds[b.lot.kind] = (st.kinds[b.lot.kind] || 0) + 1; st.sizes.push(b.lot.w * b.lot.d * 4); }
  const nb = v.fabric.built.length + v.res.reduce((n, q) => n + new Set(q.route.bld ? q.route.bld.values() : []).size, 0);
  check(seed + ': a town of ' + nb + ' buildings', nb >= 40);
  if (v.res.some((q) => q.place.place === 'chapel')) check(seed + ': the chapel has its graves', !!v.graves);
  if (H.era === 'I') { const q = v.res[0], ip = q.inst.ports.in; check(seed + ': the town sounds as the Iron town', T.placeAt(ip[0], ip[1], ip[2]) === 'h_I_town', T.placeAt(ip[0], ip[1], ip[2])); }
  check(seed + ': the Scree climbs the cliff at the far flank', !!v.scree && v.scree.legs >= 1 && v.scree.rise > 5);
  // the fork at the quay (land.js §6.3): visible, contrast, distinct, separated; one of each shape
  const fk = T.forks.find((f) => f.id === 'quay'), look = PA.PLACES.harbour.look, Fg = PA.Land.fogOf(look, T.cloud), town = fk.opts.map((id) => T.landmarks.find((L) => L.id === id)).filter((L) => L.cls !== 'tip');
  const SH = (L) => ({ 'arm-horizontal': 'arm' }[L.cls] || PA.HaarGraph.SHAPE[L.cls] || L.cls);
  const res = PA.Land.check(T, look, Fg, Object.assign({}, fk, { opts: town.map((L) => L.id) }), T.landmarks);
  st.forks++; if (res.ok) st.forkOk++;
  const shapes = town.map(SH).sort().join(',');
  if (shapes === 'arm,tall-thin,wide-low') st.shape++;
  if (!res.ok || process.env.VERBOSE) console.log('   ', seed, 'quay fork', res.ok ? 'ok' : 'short', JSON.stringify(res.opts.map((o) => [o.cls, +o.vis.toFixed(2), +o.trans.toFixed(2), +o.contrast.toFixed(2), Math.round(o.dist)])), JSON.stringify(res.pairs.map((p) => [+p.iou.toFixed(2), p.axes, Math.round(p.sep)])), res.decoys.length ? 'decoys ' + res.decoys : '');
  console.log('  ', seed, (Date.now() - t1) + ' ms', v.res.map((q) => q.place.place + ':' + q.place.crux[0] + (q.report.ok ? '' : ' (zcheck: ' + q.report.failures[0] + ')') + (q.canonical ? ' canonical' : '') + ' ' + q.der.sig).join(' | '), '|', v.fabric.built.length, 'buildings');
}
st.restarts.sort((a, b) => a - b);
const p99 = st.restarts[Math.floor(st.restarts.length * 0.99)];
check('WFC: restarts at most 20 in 99% of ' + st.restarts.length + ' blocks (p99 ' + p99 + ', unsolved ' + st.wfcFail + ')', p99 <= 20);
check('town: buildings of every size: ' + JSON.stringify(st.kinds), Object.keys(st.kinds).length >= 3 && (st.kinds.tenement || 0) > 0 && (st.kinds.cottage || 0) > 0);
st.sizes.sort((a, b) => a - b);
check('town: footprints from ' + st.sizes[0] + ' to ' + st.sizes[st.sizes.length - 1] + ' m²', st.sizes[st.sizes.length - 1] >= 4 * st.sizes[0]);
check('quay: one tall-thin, one wide-low and one arm on ' + st.shape + ' of ' + st.forks + ' islands', st.shape === st.forks);
check('quay: the fork contract holds on ' + st.forkOk + ' of ' + st.forks, st.forkOk >= Math.ceil(st.forks * 0.6));
const fb = st.canon / st.zones, pass = st.ok / st.zones;
console.log('   zones', st.zones, '| zcheck passes', (pass * 100).toFixed(0) + '%', '| fallback', (fb * 100).toFixed(1) + '%', '| town ms', Math.max(...st.ms));
check('zcheck: ' + st.ok + ' of ' + st.zones + ' town zones pass (at least 60%)', pass >= 0.6);
if (FULL) check('fallback under 8% (' + (fb * 100).toFixed(1) + '%)', fb < 0.08);
// variety: each place's derivations over 50 seeds
for (const [place, cr] of [['rooftops', 'LJ'], ['ropewalk', 'Ba'], ['chapel', 'H']]) {
  const site = { minRise: 6, maxRise: 34 }, spec = ZT.fitted({ id: place, tier: 0, crux: [cr], difficulty: 3, grammar: { weights: Object.assign({ [cr]: 1 }, ZT.VERBS[place]), edges: [3, 6] }, site });
  const ders = [];
  for (let s = 1; s <= 50; s++) ders.push(spec.derive(spec, Zs.streams(s, spec, 'G', 0).derive));
  const verbs = new Set(ders.map((d) => d.tokens.filter((t) => /^X?[A-Z]/.test(t)).join(' ')));
  let sum = 0, n = 0;
  for (let i = 0; i < ders.length; i++) for (let j = i + 1; j < ders.length; j++) { sum += Gr.dist(ders[i].tokens, ders[j].tokens); n++; }
  console.log('   variety', place, verbs.size, 'verb sequences, edit distance', (sum / n).toFixed(2));
  check('variety: ' + place + ' has 30 or more verb sequences over 50 seeds', verbs.size >= 30);
  check('variety: ' + place + ' mean edit distance 0.4 or more', sum / n >= 0.4);
}
console.log(fails ? fails + ' FAILED' : 'all ok', '|', ((Date.now() - t0) / 1000).toFixed(1), 's');
process.exit(fails ? 1 : 0);
