'use strict';
// The Mine (src/zones_mine.js) on PA.Cave: on a bench under a riser, from the headgear down the cage shaft, along the
// galleries, through the flooded stope where there is one, up the raise and out of the adit.
//   holds:     the cave's own checks (ceilings, no breach, the route carved and joined, no way round the crux,
//              branches apart) and zcheck's connection (in to out on the inner graph) on the boxes built from it;
//   works:     a ladderway up every shaft, guide rails down the cage shaft, a rail over every span, lamps on the route;
//   fallback:  where no mine holds, the Rifts over the top (its canonical instance), which passes; the rate reported
//              and under 30% (FULL=1: 200 seeds);
//   variety:   distinct route signatures, and how many have the flooded stope;
//   emit:      the carving reaches the rock as air, the works as extras, in pieces within their sites;
//   island:    built where the planner put it on an island seed (or the Rifts in its place).
// usage: node test/t_zones_mine.js [seeds]   FULL=1 for 200 seeds, VERBOSE=1 for every mine
const path = require('path');
const { PA } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'wfc', 'growth', 'cave', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', 'zones_mid', 'zones_mine', 'tower', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const Mi = PA.ZonesMine, C = PA.Cave, FULL = !!process.env.FULL, VERBOSE = !!process.env.VERBOSE;
const N = +process.argv[2] || (FULL ? 200 : 8);
let fails = 0;
const t0 = Date.now();
const check = (name, ok, got) => { if (!ok) fails++; if (!ok || VERBOSE) console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || got === undefined ? '' : '  got ' + JSON.stringify(got))); };

// a bench at 0 and a riser from 50 m on to 15 m: the shaft's head on the bench, the adit half way up the riser
const surface = (x) => (x < 50 ? 0 : x < 56 ? (x - 50) * 2.5 : 15);
const q = { entry: { x: 0, y: 0, z: 0, up: true }, exit: { x: 52.5, y: 6.5, z: 0, dir: [1, 0] }, surface };

{
  let ok = 0, wet = 0, ms = 0, max = 0;
  const sigs = new Set();
  for (let seed = 1; seed <= N; seed++) {
    const res = Mi.make(q, seed);
    ms += res.ms; max = Math.max(max, res.ms);
    if (!res.ok) {
      // (the Rifts in its place, which passes)
      const R = PA.Zones.make(PA.ZonesMid.PLACES.rifts, { o: [0, 0], d: [1, 0], y: 3, base: 0 }, { seed });
      check(seed + ': no mine holds; the Rifts in its place pass', R.report.ok, R.report.failures.slice(0, 2));
      continue;
    }
    ok++; wet += res.wet ? 1 : 0; sigs.add(res.sig);
    const net = res.net, route = net.edges.filter((e) => e.route), W = res.works;
    if (VERBOSE) console.log('   ' + seed + ': ' + res.sig + (res.wet ? ' (flooded stope)' : '') + ', ' + res.inst.boxes.length + ' boxes, ' + res.ms + ' ms, ' + res.tries + ' draws');
    check(seed + ': the cave holds (' + JSON.stringify(res.cave) + ')', res.cave.ok);
    check(seed + ': in reaches out through the boxes (zcheck Z1)', res.report.ok, res.report.failures);
    check(seed + ': a cage shaft from the head with its guide rails', route[0].type === 'climb' && W.rails.length === 2);
    const shafts = net.edges.filter((e) => e.shaft).length;
    check(seed + ': a ladderway up every shaft (' + shafts + ' shafts, ' + W.rungs.length + ' rungs)', W.rungs.length >= (shafts + 1) * 4);
    check(seed + ': a rail over every span', W.bars.length === net.edges.filter((e) => e.gap && !e.gap.water).length);
    check(seed + ': a crux on the route, lit', !!res.crux && net.lamps.some((L) => L.crux));
    check(seed + ': the boxes within budget (' + res.inst.boxes.length + ')', res.inst.boxes.length <= 9000);
  }
  console.log('   mines: ' + ok + ' of ' + N + ' hold, ' + wet + ' with a flooded stope, ' + sigs.size + ' route signatures, ' + (ms / N).toFixed(0) + ' ms a mine (at most ' + max + ')');
  check('fallback to the Rifts under 30% (' + (N - ok) + ' of ' + N + ')', N - ok < N * 0.3);
  check('variety: the routes differ (' + sigs.size + ' signatures of ' + ok + ')', sigs.size >= Math.min(ok, 4));
  if (N >= 8) check('a flooded stope on some (' + wet + ')', wet >= 1);
}

// ------------------------------------------------------------ emit
{
  let res = null;
  for (let seed = 1; seed < 20 && !(res && res.ok); seed++) res = Mi.make(q, seed);
  const pcs = Mi.emit(res, {}, { x: 0, y: 0, z: 0, h: 14 }), AIR = PA.Ruins.AIR;
  const air = pcs.reduce((a, R) => a + (R.occ ? R.occ.filter((v) => v === AIR).length : 0), 0), extras = pcs.reduce((a, R) => a + R.extras.length, 0);
  check('emit: ' + pcs.length + ' pieces, ' + air + ' cells carved, ' + extras + ' extras, every piece within 26 m of its site', pcs.length > 2 && air > 2000 && extras >= res.works.rungs.length && pcs.every((R) => Math.max(R.box.x1 - R.x, R.x - R.box.x0, R.box.z1 - R.z, R.z - R.box.z0) < 26 + 24));
}

// ------------------------------------------------------------ on the island
for (const seed of [1013]) {
  const R = new PA.Region(seed, 'haar'), T = R.T, n = T.graph.nodes.mine;
  if (!n) { console.log('   ' + seed + ': no Mine in this run\'s graph'); continue; }
  const P = Mi.place(T, n);
  if (P) check(seed + ': the Mine under the second tier (' + P.res.sig + ')', P.res.ok && P.pieces.length > 0);
  else { const Q = PA.ZonesMid.place(T, 'rifts', { node: 'mine' }); check(seed + ': no mine fits there; the Rifts in its place pass', Q && Q.res.report.ok, Q && Q.res.report.failures.slice(0, 2)); }
}

console.log(fails ? fails + ' FAILED' : 'all ok', '|', ((Date.now() - t0) / 1000).toFixed(1), 's');
process.exit(fails ? 1 : 0);
