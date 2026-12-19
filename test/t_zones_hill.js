'use strict';
// Tier 1 (src/zones_hill.js): on the default islands (FULL=1: 50), the Quarry, the Overhang and the Haul Road, each a
// zone fitted to its bench and proven by zcheck (or its canonical instance), coming out on the stretch cliff's lip;
// their landmarks; the Fold on the lip, the run not ending there; and L7 from Fish Quay to the Fold (two lethal cruxes on
// every path but the Scree's, the town's and T1's verbs differing on each). Variety of each place over 50 seeds.
// usage: node test/t_zones_hill.js [seeds]   FULL=1
const path = require('path');
require('./harness');
for (const f of ['noise', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'wfc', 'growth', 'cave', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', 'zones_town', 'zones_cave', 'zones_hill', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, HG = PA.HaarGraph, ZH = PA.ZonesHill, ZT = PA.ZonesTown, Gr = PA.Grammar, Zs = PA.Zones, FULL = !!process.env.FULL;
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : FULL ? Array.from({ length: 50 }, (_, i) => i + 1) : [1013, 7];
let fails = 0;
const t0 = Date.now();
const check = (name, ok, got) => { if (!ok) fails++; if (!ok || process.env.VERBOSE) console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || got === undefined ? '' : '  got ' + JSON.stringify(got))); };
const st = { zones: 0, ok: 0, canon: 0 };
for (const seed of SEEDS) {
  const T = new PA.TerrainD(seed), H = T.harbour, t1 = Date.now(), v = H.zones.get('hill'), G = T.graph;
  check(seed + ': three T1 places', v.res.length === 3, v.res.map((q) => q.place.place));
  for (const q of v.res) {
    st.zones++; st.ok += q.report.ok ? 1 : 0; st.canon += q.canonical ? 1 : 0;
    const out = q.inst.ports.outs[0], g = ZT.groundOf(T)(out[0], out[2]);
    check(seed + ': ' + q.place.place + ' comes out over the stretch cliff (' + out[1].toFixed(1) + ' over ground ' + g.toFixed(1) + ')' + (q.route.forced ? ' forced' : ''), out[1] > T.lips[1] - 9 && g > out[1] - 4 && (!!q.walkOff || Math.abs(out[1] - g) < 3));
    check(seed + ': ' + q.place.place + ' has what it was at work on by its way in', !!q.story);
    check(seed + ': ' + q.place.place + "'s crux is the graph's or its stand-in", q.inst.crux.every((cr) => ZT.buildable(q.place.graphCrux, true).includes(cr.verb)));
  }
  check(seed + ': T1 landmarks stand', T.landmarks.filter((L) => v.res.some((q) => q.place.id === L.zone)).length === 3);
  check(seed + ': the Fold is on the lip (' + (T.fold ? T.fold.y : '-') + '), the run not won there', !!T.fold && T.fold.y > T.lips[1] - 6 && T.finish === undefined);
  // L7 Fish Quay -> the Fold: two lethal cruxes on every path but the Scree's; no verb twice on one
  const paths = HG.segPaths(G, 1);
  for (const p of paths) {
    if (p.includes('scree')) continue;
    const vs = p.flatMap((id) => (G.nodes[id].inputs && G.nodes[id].inputs.type === 'L' ? G.nodes[id].inputs.crux : []));
    if (vs.length !== 2 || new Set(vs).size !== 2) { check(seed + ': L7 on ' + p.join('>'), false, vs); break; }
  }
  console.log('  ', seed, (Date.now() - t1) + ' ms', v.res.map((q) => q.place.place + ':' + q.place.crux[0] + (q.report.ok ? '' : ' (zcheck: ' + q.report.failures[0] + ')') + (q.canonical ? ' canonical' : '') + ' ' + q.der.sig).join(' | '), '| paths', paths.length);
}
const pass = st.ok / st.zones, fb = st.canon / st.zones;
console.log('   T1 zones', st.zones, '| zcheck passes', (pass * 100).toFixed(0) + '%', '| fallback', (fb * 100).toFixed(1) + '%');
check('zcheck: ' + st.ok + ' of ' + st.zones + ' T1 zones pass (at least half)', pass >= 0.5);
if (FULL) check('fallback under 8% (' + (fb * 100).toFixed(1) + '%)', fb < 0.08);
for (const [place, cr] of [['quarry', 'LJ'], ['overhang', 'Dy'], ['haulroad', 'Ba']]) {
  const spec = ZT.fitted({ id: place, tier: 1, crux: [cr], difficulty: 3, grammar: { weights: Object.assign({ [cr]: 1 }, ZH.VERBS[place]), edges: [3, 6] }, site: { minRise: 4, maxRise: 34 } });
  const ders = [];
  for (let s = 1; s <= 50; s++) ders.push(spec.derive(spec, Zs.streams(s, spec, 'G', 0).derive));
  const verbs = new Set(ders.map((d) => d.tokens.filter((t) => /^X?[A-Z]/.test(t)).join(' ')));
  let sum = 0, n = 0;
  for (let i = 0; i < ders.length; i++) for (let j = i + 1; j < ders.length; j++) { sum += Gr.dist(ders[i].tokens, ders[j].tokens); n++; }
  console.log('   variety', place, verbs.size, 'verb sequences, edit distance', (sum / n).toFixed(2));
  check('variety: ' + place + ' 30+ verb sequences and edit distance 0.4+', verbs.size >= 30 && sum / n >= 0.4);
}
console.log(fails ? fails + ' FAILED' : 'all ok', '|', ((Date.now() - t0) / 1000).toFixed(1), 's');
process.exit(fails ? 1 : 0);
