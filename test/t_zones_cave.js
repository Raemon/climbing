'use strict';
// The Sea Cave (src/zones_cave.js, M-E): over 18 draws (three islands, six draws each; FULL=1: fifty islands), from the
// sea through a flooded brick tunnel into the rock and up to a hatch on the lip: carved without breaking the surface,
// connected, its crux a shaft or chasm that kills (no way round it), junctions where it branches, lamps along the true
// way and daylight down a shaft. G14 on the graph: a cave in every draw, offered at a fork, never on every route.
// usage: node test/t_zones_cave.js   FULL=1
const path = require('path');
require('./harness');
for (const f of ['noise', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'wfc', 'growth', 'cave', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', 'zones_town', 'zones_cave', 'zones_hill', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, HG = PA.HaarGraph, FULL = !!process.env.FULL;
const ISLANDS = FULL ? Array.from({ length: 50 }, (_, i) => i + 1) : [1013, 7, 1], DRAWS = FULL ? 1 : 6;
let fails = 0;
const t0 = Date.now();
const check = (name, ok, got) => { if (!ok) fails++; if (!ok || process.env.VERBOSE) console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || got === undefined ? '' : '  got ' + JSON.stringify(got))); };
const st = { n: 0, ok: 0, lethal: 0, junc: 0, lit: 0, day: 0, swim: 0, kinds: {}, ms: 0, shapes: new Set() };
const facts = [];
for (const seed of ISLANDS) {
  const T = new PA.TerrainD(seed), H = T.harbour;
  facts.push(HG.facts(T));
  for (let k = 0; k < DRAWS; k++) {
    const lane = (k % 2 ? 1 : -1) * (32 + (k % 3) * 4), t1 = Date.now(), c = PA.ZonesCave.seaCave(H, lane, PA.hashInt(seed, 0xca5e + k));
    st.ms += Date.now() - t1; st.n++;
    if (!c || !c.ok) { if (process.env.VERBOSE) console.log('  ', seed, k, c ? JSON.stringify(c.report) : 'none'); continue; }
    st.ok++;
    st.lethal += c.crux.fall >= 10 && !c.report.bypass ? 1 : 0;
    st.junc += c.net.junctions.length >= 2 ? 1 : 0;
    st.lit += c.lamps >= 4 ? 1 : 0;
    st.day += c.shafts >= 1 ? 1 : 0;
    st.swim += c.swims >= 1 ? 1 : 0;
    st.kinds[c.crux.kind] = (st.kinds[c.crux.kind] || 0) + 1;
    st.shapes.add(c.net.edges.map((e) => e.type).join(',') + '/' + c.net.junctions.length);
  }
}
console.log('   caves', st.n, 'made', st.ok, 'crux', JSON.stringify(st.kinds), 'distinct networks', st.shapes.size, 'mean ms', (st.ms / st.n).toFixed(0));
check('Sea Cave: carved and checked on ' + st.ok + ' of ' + st.n + ' draws (90% or more)', st.ok >= st.n * 0.9);
check('Sea Cave: every crux kills (a fall of ten metres or more) with no way round it', st.lethal === st.ok);
check('Sea Cave: every cave branches (two junctions or more)', st.junc === st.ok);
check('Sea Cave: lamps along the way, daylight down a shaft, a swim at the mouth', st.lit === st.ok && st.day === st.ok && st.swim === st.ok);
check('Sea Cave: varied (' + st.shapes.size + ' networks)', st.shapes.size >= st.ok * 0.8);
// G14 over many draws on these islands' facts
const N = FULL ? 200 : 60;
let caves = 0, offered = 0, forced = 0;
for (let i = 0; i < N; i++) {
  const F = facts[i % facts.length], G = HG.plan(PA.hashInt(i, 0x6a14), F), res = HG.validate(G, F, { canonical: G.canonical });
  const cv = Object.values(G.nodes).filter((n) => n.place && HG.POOL[n.place].cave);
  if (cv.length) caves++;
  if (cv.some((c) => G.forks.some((fk) => !fk.side && fk.options.includes(c.id) && fk.options.length >= 2))) offered++;
  if (res.fails.some((f) => /G14/.test(f))) forced++;
}
check('G14: a cave in ' + caves + ' of ' + N + ' graphs, offered at a fork in ' + offered + ', G14 failing in ' + forced, caves === N && offered === N && forced === 0);
console.log(fails ? fails + ' FAILED' : 'all ok', '|', ((Date.now() - t0) / 1000).toFixed(1), 's');
process.exit(fails ? 1 : 0);
