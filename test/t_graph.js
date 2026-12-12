'use strict';
// The Haar's web of places (haar_graph.js) and its eras (eras.js). For the default seeds on their own islands, and for
// many more draws over those islands' facts: the graph is valid (G1–G14, L7) or falls back to the canonical graph
// rarely; every route forces the core verbs and carries the stakes of each segment; every fork offers options whose
// cruxes differ and whose landmarks are told apart; a cave is offered and never forced; the same seed gives the same
// graph, whatever the era; the era is rolled from the seed among the built eras. Over all the graphs: no place's crux
// is one verb most of the time, the places above the Gauge come and go, side-links lead somewhere new, most zone exits
// fork, routes differ in what they ask, and the Chapel stands in most runs.
// usage: node test/t_graph.js [seeds]    FULL=1 for 200 islands and 1000 draws
const path = require('path');
for (const f of ['core', 'noise', 'world', 'player', 'places', 'ruins', 'eras', 'prims', 'haar_graph', 'courses', 'harbour', 'terrain', 'terrain_c', 'terrain_d']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, HG = PA.HaarGraph, P0 = HG.POOL, FULL = !!process.env.FULL;
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : FULL ? Array.from({ length: 200 }, (_, i) => i + 1) : [1013, 2026, 7];
const DRAWS = FULL ? 1000 : 120;
let fails = 0;
const fail = (m) => { if (fails < 40) console.log('FAIL: ' + m); fails++; };
const t0 = Date.now();

// ------------------------------------------------------------ eras
if (PA.ERAS.map((e) => e.id).join() !== 'W,T,S,I,R') fail('the eras are ' + PA.ERAS.map((e) => e.id));
if (PA.ERAS.filter((e) => e.built).map((e) => e.id).join() !== 'I') fail('built eras: ' + PA.ERAS.filter((e) => e.built).map((e) => e.id));
if (PA.ERA_G.id !== 'G' || PA.ERA_G.built) fail('the greybox era is rollable');
const rolled = {};
for (let s = 0; s < 2000; s++) { const e = PA.eraOf(s * 7919 + 3); rolled[e] = (rolled[e] || 0) + 1; }
if (Object.keys(rolled).join() !== 'I') fail('eraOf rolls ' + JSON.stringify(rolled));
if (PA.eraColor('I', 'plate', 2).map((v) => Math.round(v * 255)).join() !== '179,154,85') fail('the Iron palette: crane yellow is ' + PA.eraColor('I', 'plate', 2));

if (HG.VERBS.slice().sort().join() !== PA.Prims.VERBS.slice().sort().join()) fail('the graph\'s verbs are not the bands\' (' + HG.VERBS + ' / ' + PA.Prims.VERBS + ')');

// ------------------------------------------------------------ one graph
const strip = (G) => JSON.stringify({ n: G.nodes, e: G.edges, a: G.anchors, f: G.forks });
const stats = { graphs: 0, canonical: 0, tries: 0, caves: 0, seacave: 0, mine: 0, mirror: {}, paths: [], crux: {}, present: {}, exits: 0, forked: 0, spread: [], chapel: 0 };
function check(G, F, tag) {
  stats.graphs++; stats.tries += G.tries || 0;
  stats.mirror[G.mirror] = (stats.mirror[G.mirror] || 0) + 1;
  const res = HG.validate(G, F, { canonical: G.canonical });
  if (G.canonical) { stats.canonical++; if (!res.ok) fail(tag + ': the canonical graph fails ' + res.fails.slice(0, 3).join('; ')); }
  else if (!res.ok) fail(tag + ': ' + res.fails.slice(0, 3).join('; '));
  stats.paths.push(res.paths);
  const N = G.nodes, P = HG.POOL, segs = HG.allPaths(G), r = new PA.RNG(G.seed ^ 0x5eed);
  // coverage and stakes, route by route (sampled across the segments), apart from the Scree's
  for (let k = 0; k < 200; k++) {
    const route = segs.map((ps) => r.pick(ps));
    if (route[1].includes('scree')) continue;
    const forced = new Set(route.flat().flatMap((id) => (N[id].inputs ? [...N[id].inputs.tags, ...N[id].inputs.crux] : [])));
    const miss = HG.CORE.filter((v) => !forced.has(v));
    if (HG.CORE.length - miss.length < HG.CORE_MIN) { fail(tag + ': a route forces no ' + miss + ' (' + route.map((p) => p.join('>')).join(' | ') + ')'); break; }
    const stakes = route.map((p) => p.reduce((a, id) => a + (N[id].inputs && N[id].inputs.type === 'L' ? N[id].inputs.crux.length : 0), 0));
    if (stakes.join() !== HG.STAKES.join()) { fail(tag + ': a route has stakes ' + stakes + ', not ' + HG.STAKES); break; }
    for (const id of route.flat()) { const n = N[id]; if (n.inputs.band && n.inputs.band.some((b) => !PA.Prims.BANDS.H[b])) fail(tag + ': ' + id + ' asks a band ' + n.inputs.band); if (n.inputs.tags.length > 4 || (n.place !== 'guard' && n.place !== 'lid' && n.inputs.tags.length < 2)) { fail(tag + ': ' + id + ' asks ' + n.inputs.tags); break; } }
  }
  // the forks: the Guard offers three sea options; every fork's options have their own crux verbs and landmarks
  if (N.guard.next.length !== 3) fail(tag + ': the Guard offers ' + N.guard.next.length);
  if (N.quay.next.filter((b) => b !== 'scree').length !== 3 || !N.quay.next.includes('scree')) fail(tag + ': Fish Quay offers ' + N.quay.next);
  for (const fk of G.forks) {
    if (fk.side) continue;
    if (fk.options.length < 2) fail(tag + ': fork ' + fk.id + ' has one option');
    const lethal = fk.options.filter((b) => N[b].inputs.type === 'L').map((b) => N[b].inputs.crux);
    if (new Set(lethal.flat()).size !== lethal.flat().length) fail(tag + ': fork ' + fk.id + ' offers one crux verb twice');
    for (const b of fk.options) {
      const an = G.anchors.find((a) => a.zone === b);
      if (!an) { fail(tag + ': option ' + b + ' at ' + fk.id + ' has no landmark'); continue; }
      if (!an.forks.includes(fk.id)) fail(tag + ': ' + an.id + ' does not name ' + fk.id);
      for (const k of ['x', 'y', 'z', 'top', 'w', 'h', 'd']) if (!Number.isFinite(an[k])) fail(tag + ': ' + an.id + '.' + k + ' is ' + an[k]);
      if (!HG.SIL[an.sil] || !HG.anchorKind(an, 'I') || HG.anchorKind(an, 'G') !== 'block') fail(tag + ': ' + an.id + ' has no silhouette or object');
    }
  }
  // side-links lead somewhere new; zone exits fork; what varies between runs
  for (const e of G.edges) if (e.kind === 'side' && N[e.a].next.slice().sort().join() === N[e.b].next.slice().sort().join()) fail(tag + ': side-link ' + e.a + '-' + e.b + ' leads nowhere new');
  if (res.fMax > 3) fail(tag + ': ' + res.fMax + ' F cruxes on a route');
  for (const id in N) {
    const z = N[id];
    if (z.kind !== 'zone' || ['line', 'lid', 'scree'].includes(z.place) || z.next.some((b) => N[b].kind === 'hub' || N[b].place === 'lid')) continue;
    stats.exits++; if (z.next.length >= 2) stats.forked++;
  }
  if (!G.canonical) {
    for (const id in N) { const z = N[id]; if (!z.place || z.place === 'lid') continue; stats.present[z.place] = (stats.present[z.place] || 0) + 1; if (z.inputs.crux.length) { const c = (stats.crux[z.place] = stats.crux[z.place] || {}), k = z.inputs.crux.join('+'); c[k] = (c[k] || 0) + 1; } }
    stats.spread.push(HG.spread(G, segs)); if (N.chapel) stats.chapel++;
  }
  // a cave, offered and not forced
  const caves = Object.values(N).filter((n) => n.place && P[n.place].cave);
  if (!caves.length) fail(tag + ': no cave');
  stats.caves += caves.length ? 1 : 0;
  for (const c of caves) stats[c.place]++;
  if (caves.length && !G.forks.some((fk) => !fk.side && fk.options.length >= 2 && caves.some((c) => fk.options.includes(c.id)))) fail(tag + ': no cave at a fork');
  if (segs.some((ps) => ps.every((p) => p.some((id) => caves.some((c) => c.id === id))))) fail(tag + ': a cave on every route');
  return res;
}

// ------------------------------------------------------------ the islands
const facts = [];
for (const seed of SEEDS) {
  const t1 = Date.now(), T = new PA.TerrainD(seed), ms = Date.now() - t1, G = T.graph, F = HG.facts(T);
  facts.push(F);
  if (!G) { fail(seed + ': no graph'); continue; }
  check(G, F, 'seed ' + seed);
  // (timed again, warm, where there is time: the first build pays for compiling)
  const t2 = Date.now(), again = SEEDS.length <= 5 ? new PA.TerrainD(seed) : null, ms2 = again ? Date.now() - t2 : ms;
  if (Math.min(ms, ms2) > 1500) fail(seed + ': the island and its graph took ' + Math.min(ms, ms2) + ' ms');
  if (SEEDS.length <= 5 || seed % 50 === 0) {
    const zs = Object.values(G.nodes).filter((n) => n.kind === 'zone');
    console.log('seed', seed, Math.min(ms, ms2) + ' ms', G.canonical ? 'CANONICAL' : 'tries ' + G.tries, 'mirror', G.mirror, '| zones', zs.length, 'anchors', G.anchors.length, 'forks', G.forks.length, '| routes', G.valid.paths);
    for (const t of ['sea', 0, 1, 2, 3, 4, 5, 6]) console.log('   ', String(t).padEnd(3), G.rows[t].map((id) => { const n = G.nodes[id]; return n.sector + ' ' + id + ' ' + n.inputs.crux.join('+') + ' [' + n.inputs.tags.join(' ') + '] d' + n.inputs.difficulty + (n.side.length ? ' ~' + n.side.join(',') : ''); }).join('  |  '));
  }
  // the same seed, the same graph; and the graph's own seed stream, not the island's
  if (SEEDS.length <= 5) {
    if (strip(again.graph) !== strip(G)) fail(seed + ': not the same graph from the same seed');
    if (strip(HG.plan(seed, JSON.parse(JSON.stringify(F)))) !== strip(G)) fail(seed + ': not the same graph from the same facts');
  }
}

// ------------------------------------------------------------ more draws on those islands
for (let i = 0; i < DRAWS; i++) {
  const F = facts[i % facts.length], seed = 0x9e37 + i * 104729, G = HG.plan(seed, F);
  check(G, F, 'draw ' + seed);
  if (i < 3 && strip(HG.plan(seed, F)) !== strip(G)) fail('draw ' + seed + ': not deterministic');
}
const canon = HG.canonical(1, facts[0]);
check(canon, facts[0], 'canonical');

const n = stats.graphs, rate = (stats.canonical - 1) / (n - 1);
console.log('graphs', n, '| fallback', (rate * 100).toFixed(1) + '%', '| mean repair tries', (stats.tries / n).toFixed(2), '| with a cave', stats.caves + '/' + n, '(Sea Cave ' + stats.seacave + ', Mine ' + stats.mine + ')', '| mirror', JSON.stringify(stats.mirror), '| routes', Math.min(...stats.paths) + '..' + Math.max(...stats.paths), '|', ((Date.now() - t0) / 1000).toFixed(1), 's');
const live = n - stats.canonical, share = (o) => Math.max(...Object.values(o)) / Object.values(o).reduce((a, b) => a + b, 0);
const loose = FULL ? 0 : 0.1, hi = Object.keys(P0).filter((id) => P0[id].tier >= 4 && id !== 'ways');
for (const id in stats.crux) {
  // (a place whose crux count takes all its options has the one draw)
  if (P0[id].crux.count < P0[id].crux.options.length && share(stats.crux[id]) > 0.6 + loose) fail(id + "'s crux is " + JSON.stringify(stats.crux[id]));
  const tot = Object.values(stats.crux[id]).reduce((a, b) => a + b, 0);
  for (const v of P0[id].crux.options) if (Object.keys(stats.crux[id]).filter((k) => k.split('+').includes(v)).reduce((a, k) => a + stats.crux[id][k], 0) < tot * (FULL ? 0.1 : 0.02)) fail(id + ' hardly ever asks ' + v + ' (' + JSON.stringify(stats.crux[id]) + ')');
}
for (const id of hi) if ((stats.present[id] || 0) / live > 0.85 + loose / 2) fail(id + ' stands in ' + stats.present[id] + ' of ' + live + ' runs');
const far = stats.spread.filter((d) => d >= 5).length / live;
console.log('crux shares at most', Math.max(...Object.values(stats.crux).map(share)).toFixed(2), '| above the Gauge, present at most', (Math.max(...hi.map((id) => stats.present[id] || 0)) / live).toFixed(2), '| exits forking', (stats.forked / stats.exits).toFixed(2), '| routes 5 verbs apart', far.toFixed(2), '| Chapel', (stats.chapel / live).toFixed(2));
if (stats.forked / stats.exits < 0.75) fail('only ' + stats.forked + ' of ' + stats.exits + ' zone exits fork');
if (far < 0.8) fail('routes lie 5 verbs apart in ' + (far * 100).toFixed(0) + '% of runs');
if (stats.chapel / live < 2 / 3 - loose) fail('the Chapel stands in ' + stats.chapel + ' of ' + live + ' runs');
if (rate >= 0.05) fail('fallback ' + (rate * 100).toFixed(1) + '% (want < 5%)');
if (Object.keys(stats.mirror).length < 2) fail('the mirror coin never turns');
if (!stats.seacave || !stats.mine) fail('one of the caves is never drawn');
if (fails) { console.log(fails + ' failures'); process.exit(1); }
