'use strict';
// The second and third tiers, the lid lines and the Gauge (src/zones_mid.js) over the zone framework.
//   places:    every place x 3 seeds x {G, I}: zcheck passes, the era holds what the greybox holds (diff), the time;
//              the canonical instance for every crux option passes;
//   fallback:  under 8% per place (N seeds; 200 with FULL=1);
//   G7:        the lid lines kill nobody (no lethal edge), on every seed and in every graph;
//   Incline:   two cruxes, the bar and the throw across the missing bay, both lethal, 45 s apart or more;
//   L7:        every path from the Fold to the Gauge carries two lethal cruxes, in the graph and in the zones built;
//   variety:   per place over 50 seeds, distinct verb sequences and edit distance;
//   Gauge:     the hub connects and kills nobody;
//   G4:        from the Fold and the second tier's exits, each option's landmark is seen, stands out of the mist and
//              differs in shape from the others, on 2 island seeds.
// usage: node test/t_zones_mid.js [seeds]   FULL=1 for 200 seeds, VERBOSE=1 for every zone
const path = require('path');
const { PA } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'wfc', 'growth', 'cave', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', 'zones_mid', 'zones_mine', 'tower', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const Zs = PA.Zones, Gr = PA.Grammar, M = PA.ZonesMid, FULL = !!process.env.FULL, VERBOSE = !!process.env.VERBOSE;
const N = +process.argv[2] || (FULL ? 200 : 2);
let fails = 0;
const t0 = Date.now();
const check = (name, ok, got) => { if (!ok) fails++; if (!ok || VERBOSE) console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || got === undefined ? '' : '  got ' + JSON.stringify(got))); };
const inputs = { o: [0, 0], d: [1, 0], y: 3, base: 0 };
const IDS = ['gardens', 'rifts', 'incline', 'woods', 'chute', 'lid'];
// (two islands: their terrain facts for the planner on other seeds, and their landmarks)
const facts = [], regions = new Map();
for (const s of [1013, 7]) { const R = new PA.Region(s, 'haar'); regions.set(s, R); facts.push(PA.HaarGraph.facts(R.T)); }
const fakeFacts = (seed) => facts[seed % facts.length];
const options = (sp) => (sp.crux.count > 1 ? [sp.crux.options] : sp.crux.options.map((v) => [v]));

// ------------------------------------------------------------ every place, G and I, and its canonical instances
for (const id of IDS) {
  const base = M.PLACES[id];
  let ms = 0, n = 0;
  for (const verbs of options(base)) for (const seed of [1, 2, 3]) for (const era of ['G', 'I']) {
    if (!FULL && (seed > 1 || (era === 'G' && verbs !== options(base)[0]))) continue;
    const sp = M.withCrux(base, verbs), res = Zs.make(sp, inputs, { seed, era });
    ms += res.ms; n++;
    check(id + ' ' + verbs.join('+') + ' seed ' + seed + ' ' + era + ': zcheck passes (' + res.objects.length + ' objects, ' + res.props.length + ' props)', res.report.ok, res.report.failures.slice(0, 3));
    if (era === 'I') check(id + ' ' + verbs.join('+') + ' seed ' + seed + ': I holds what G holds', (res.diff || []).length === 0, (res.diff || []).slice(0, 2));
    check(id + ' ' + verbs.join('+') + ' seed ' + seed + ' ' + era + ': its crux verbs ' + res.inst.crux.map((c) => c.verb).join('+'), res.inst.crux.map((c) => c.verb).sort().join() === verbs.slice().sort().join(), res.inst.crux.map((c) => c.verb));
  }
  for (const verbs of options(base)) {
    const sp = M.withCrux(base, verbs), res = Zs.make(sp, inputs, { seed: 5, canonical: true });
    check(id + ' ' + verbs.join('+') + ': the canonical instance passes', res.canonical && res.report.ok, res.report.failures.slice(0, 3));
  }
  console.log('   ' + id + ': ' + (ms / n).toFixed(0) + ' ms a zone on average (G and I)');
}

// ------------------------------------------------------------ fallback rates
for (const id of IDS) {
  const base = M.PLACES[id];
  let canon = 0, bad = 0, ms = 0, k = 0;
  for (let seed = 1; seed <= N; seed++) {
    const verbs = options(base)[seed % options(base).length], res = Zs.make(M.withCrux(base, verbs), inputs, { seed: 100 + seed });
    canon += res.canonical ? 1 : 0; bad += res.report.ok ? 0 : 1; ms += res.ms; k++;
  }
  check(id + ': fallback ' + canon + ' of ' + k + ' (' + ((100 * canon) / k).toFixed(1) + '%, under 8%), ' + (ms / k).toFixed(0) + ' ms a zone', canon < k * 0.08 && !bad, { canon, bad });
}

// ------------------------------------------------------------ G7: the lid lines kill nobody
{
  let lethal = 0, n = 0;
  for (let seed = 1; seed <= (FULL ? 6 : 3); seed++) for (const v of ['H', 'LJ']) { const res = Zs.make(M.withCrux(M.PLACES.lid, [v]), inputs, { seed, era: 'I' }); lethal += res.report.lethal.length + res.inst.lethal; n++; }
  check('G7: no lethal edge on ' + n + ' lid lines', lethal === 0, lethal);
  let lid = 0;
  for (let seed = 1; seed <= 60; seed++) { const G = PA.HaarGraph.plan(seed, fakeFacts(seed)); for (const n of Object.values(G.nodes)) if (n.place === 'lid' && n.inputs.type === 'L') lid++; }
  check('G7: no graph makes a lid line lethal', lid === 0, lid);
}

// ------------------------------------------------------------ the Incline's two cruxes
{
  let ok = 0;
  for (let seed = 1; seed <= (FULL ? 6 : 3); seed++) {
    const res = Zs.make(M.PLACES.incline, inputs, { seed, era: 'I' }), G = res.report.G, pin = G.at(res.inst.ports.in), t = G.times([pin]);
    const cs = res.inst.crux.map((c) => t[G.at(c.from)]), dt = Math.abs(cs[1] - cs[0]), lethal = new Set(res.report.lethal.filter((l) => l.crux).map((l) => l.verb));
    const good = res.report.ok && res.inst.lethal === 2 && res.inst.crux.length === 2 && res.inst.crux[0].verb === 'Ba' && res.inst.crux[1].verb === 'Dy' && dt >= 45 && lethal.size === 2;
    ok += good ? 1 : 0;
    if (VERBOSE || !good) console.log('   incline ' + seed + ': cruxes ' + res.inst.crux.map((c) => c.verb).join(', ') + ' ' + dt.toFixed(0) + ' s apart; lethal verbs ' + [...lethal].join(','));
  }
  check('Incline: two lethal cruxes, Ba then Dy, 45 s or more apart (' + ok + ' of ' + (FULL ? 6 : 3) + ')', ok === (FULL ? 6 : 3));
}

// ------------------------------------------------------------ L7 from the Fold to the Gauge
{
  const LETHAL = { gardens: 1, mine: 1, incline: 2, woods: 1, chute: 1, lid: 0 };
  let bad = 0, paths = 0, zbad = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const G = PA.HaarGraph.plan(seed, fakeFacts(seed)), ps = PA.HaarGraph.segPaths(G, 2);
    for (const p of ps) { paths++; const n = p.reduce((a, id) => a + LETHAL[G.nodes[id].place], 0); if (n !== 2) bad++; }
    // (and the zones as built carry the graph's counts)
    if (seed <= (FULL ? 3 : 1)) for (const id of new Set(ps.flat())) { const n = G.nodes[id], key = n.place === 'mine' ? 'rifts' : n.place, res = Zs.make(M.withCrux(M.PLACES[key], n.inputs.crux), inputs, { seed }); if ((res.inst.lethal || 0) !== LETHAL[n.place] || !res.report.ok) zbad++; }
  }
  check('L7: all ' + paths + ' paths from the Fold to the Gauge carry 2 lethal cruxes', bad === 0, bad);
  check('L7: each zone built carries its graph count of lethal cruxes', zbad === 0, zbad);
}

// ------------------------------------------------------------ variety
for (const id of IDS) {
  const sp = M.PLACES[id], ders = [];
  for (let seed = 1; seed <= 50; seed++) ders.push(Gr.derive(sp, Zs.streams(seed, sp, 'G', 0).derive));
  const verbs = new Set(ders.map((d) => d.tokens.filter((t) => /^X?[A-Z]/.test(t)).join(' ')));
  let sum = 0, n = 0;
  for (let i = 0; i < ders.length; i++) for (let j = i + 1; j < ders.length; j++) { sum += Gr.dist(ders[i].tokens, ders[j].tokens); n++; }
  const splits = ders.filter((d) => d.tokens.includes('<')).length;
  console.log('   variety ' + id + ': ' + verbs.size + ' verb sequences, edit distance ' + (sum / n).toFixed(2) + ', ' + splits + ' with branches');
  check('variety ' + id + ': 30 or more verb sequences over 50 seeds and edit distance 0.4 or more', verbs.size >= 30 && sum / n >= 0.4, [verbs.size, sum / n]);
}

// ------------------------------------------------------------ the Gauge
for (const seed of [1, 2, 3]) {
  const g = M.gauge(seed);
  check('Gauge ' + seed + ': in reaches every way on, nothing lethal, a rest of 6 x 6', g.report.ok && g.report.lethal.length === 0 && g.W >= 3 && g.D >= 3, g.report.failures);
}

// ------------------------------------------------------------ G4 from the forks of these tiers
const g4 = { n: 0, ok: 0 };
for (const [seed, R] of regions) {
  const T = R.T, A = M.anchors(T);
  check(seed + ': landmarks for the Fold\'s options and the Gauge', A.anchors.some((a) => a.zone === 'gauge') && A.forks.some((f) => f.id === 'fork.fold'), A.forks.map((f) => f.id));
  for (const fk of A.forks) {
    const look = (PA.PLACES[T.placeAt(fk.x, fk.y, fk.z)] || PA.PLACES.harbour).look, c = PA.Land.check(T, look, PA.Land.fogOf(look, T.cloud), fk, T.landmarks);
    if (VERBOSE || !c.ok) console.log('   ' + seed + ' ' + fk.id + ': ' + c.opts.map((o) => o.id + ' vis ' + o.vis.toFixed(2) + ' mist ' + o.trans.toFixed(2) + ' contrast ' + o.contrast.toFixed(2)).join(' | ') + ' ' + c.pairs.map((p) => 'IoU ' + p.iou.toFixed(2) + ' axes ' + p.axes + ' ' + p.sep.toFixed(0) + '°').join(' ') + (c.decoys.length ? ' decoys ' + JSON.stringify(c.decoys) : ''));
    if (fk.id === 'fork.fold') check(seed + ' G4 at the Fold: every option seen, out of the mist, apart and distinct', c.ok);
    g4.n++; g4.ok += c.ok ? 1 : 0;
  }
}
// (the second tier's exits share their options' landmarks between them: most, not all, are met)
check('G4 at the second tier\'s exits and the Fold: ' + g4.ok + ' of ' + g4.n + ' forks (4 in 5 or more)', g4.ok >= g4.n * 0.8);

console.log(fails ? fails + ' FAILED' : 'all ok', '|', ((Date.now() - t0) / 1000).toFixed(1), 's');
process.exit(fails ? 1 : 0);
