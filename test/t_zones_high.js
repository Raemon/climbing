'use strict';
// The high places (src/zones_high.js): Tiers 4–6 above the cloud and the Tower Foot.
//   zcheck:    every place × every crux option its pool gives it × the seeds, in the greybox and in Iron: zcheck passes,
//              Iron holds what the greybox holds inside every reservation, the crux is high over the void and deadly;
//   canonical: the fallback instance for every crux option passes;
//   fallback:  under 8% per place (200 seeds in FULL=1), and the time a zone takes;
//   variety:   distinct verb sequences and edit distance between derivations per place;
//   G4:        from the Gauge, every high zone's way out with two ways on, and every side-link above the lid: each
//              option's landmark visible, against what is behind it, told apart by shape, 30° or more apart;
//   foot:      the Tower Foot over the cloud in clear air, its apron joined to the tower's foot at its height;
//   stitched:  (FULL=1) the whole island's zones laid out: the high zones built and placed at their ways in, the
//              other groups' places stubbed by their canonical instance where they climb a tier and joined otherwise.
// usage: node test/t_zones_high.js [seeds]   FULL=1 for 200 seeds and the stitched build   VERBOSE=1
const path = require('path');
const { PA } = require('./harness');
for (const f of ['noise', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'kit_iron', 'zones', 'zones_high', 'tower', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'terrain_d', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const ZH = PA.ZonesHigh, Zs = PA.Zones, Gr = PA.Grammar, HG = PA.HaarGraph, Land = PA.Land, FULL = !!process.env.FULL, VERBOSE = !!process.env.VERBOSE;
const N = +process.argv[2] || (FULL ? 3 : 2), FB = FULL ? 200 : 6, VAR = FULL ? 50 : 12;
let fails = 0;
const t0 = Date.now();
const check = (name, ok, got) => { if (!ok) fails++; if (!ok || VERBOSE) console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || got === undefined ? '' : '  got ' + JSON.stringify(got).slice(0, 400))); };
const node = (id, v) => ({ tier: HG.POOL[id].tier, inputs: { crux: [v], tags: [], difficulty: 4 }, in: { x: 0, y: 116, z: 0 }, out: { x: 30, y: 116 + [0, 0, 0, 0, 30, 28, 26][HG.POOL[id].tier], z: 0 } });
const PL = Object.keys(ZH.PLACES);

// ------------------------------------------------------------ zcheck, G vs I, the crux high over the void
for (const id of PL) for (const v of HG.POOL[id].crux.options) {
  let ok = 0, n = 0, diffs = 0, high = 0, objs = 0, ms = 0;
  for (let seed = 1; seed <= N; seed++) for (const era of seed === 1 || FULL ? ['G', 'I'] : ['I']) {
    const res = ZH.make(id, node(id, v), { seed, era, compact: seed % 2 === 0 });
    n++; ok += res.report.ok ? 1 : 0; ms += res.ms;
    if (!res.report.ok) console.log('   ', id, v, seed, era, res.der.sig, res.report.failures.slice(0, 3));
    if (era === 'I') { diffs += Zs.diff(res.greybox, res.inst, res.grid).length ? 1 : 0; objs += res.props.length; }
    const c = res.inst.crux[0];
    if (c && c.from[1] - ZH.FLOOR >= 14 && res.report.lethal.some((l) => l.crux)) high++;
  }
  check(id + ' ' + v + ': zcheck passes (' + ok + '/' + n + '), ' + (ms / n).toFixed(0) + ' ms a zone', ok === n);
  check(id + ' ' + v + ': Iron holds what the greybox holds (' + diffs + ' differ), ' + objs + ' props', diffs === 0 && objs > 0);
  check(id + ' ' + v + ': the crux 14 m or more over the floor and deadly (' + high + '/' + n + ')', high === n);
  for (const compact of [false, true]) {
    const can = ZH.make(id, node(id, v), { seed: 1, era: 'I', canonical: true, compact });
    check(id + ' ' + v + ': the ' + (compact ? 'compact ' : '') + 'canonical instance passes', can.report.ok, can.report.failures);
  }
}

// ------------------------------------------------------------ fallback and time; variety
for (const id of PL) {
  const opts = HG.POOL[id].crux.options;
  let can = 0, ms = 0, worst = 0;
  for (let seed = 1; seed <= FB; seed++) { const res = ZH.make(id, node(id, opts[seed % opts.length]), { seed: seed * 7919, era: 'G', compact: true }); can += res.canonical ? 1 : 0; ms += res.ms; worst = Math.max(worst, res.ms); }
  check(id + ': fallback ' + can + '/' + FB + ' (under 8%), ' + (ms / FB).toFixed(0) + ' ms a zone, ' + worst.toFixed(0) + ' at most', (FULL ? can < FB * 0.08 : can <= 1) && ms / FB <= 900);
  const s = ZH.spec(id, node(id, opts[0])), ders = [];
  for (let seed = 1; seed <= VAR; seed++) ders.push(ZH.derive(s, Zs.streams(seed, s, 'G', 0).derive));
  const verbs = new Set(ders.map((d) => d.tokens.filter((t) => /^X?[A-Z]/.test(t)).join(' ')));
  let sum = 0, k = 0;
  for (let i = 0; i < ders.length; i++) for (let j = i + 1; j < ders.length; j++) { sum += Gr.dist(ders[i].tokens, ders[j].tokens); k++; }
  const want = FULL ? 30 : Math.ceil(VAR * 0.6);
  check(id + ': variety ' + verbs.size + ' verb sequences of ' + VAR + ', edit distance ' + (sum / k).toFixed(2), verbs.size >= want && sum / k >= 0.4);
}

// ------------------------------------------------------------ G4 above the lid; the Tower Foot
let g4 = 0, g4bad = 0, g4sep = 0;
for (const seed of FULL ? [1013, 2026, 7, 1, 2, 3, 4, 5, 6, 8, 9, 10] : [1013, 2026, 7]) {
  const T = new PA.TerrainD(seed), lands = T.landmarks.filter((L) => L.high), forks = ZH.forks(T, lands), look = PA.PLACES.h_crest ? PA.PLACES.h_crest.look : PA.PLACES.harbour.look, F = Land.fogOf(look, T.cloud);
  check(seed + ': a landmark for every high zone (' + lands.length + '), each built of solids in single tiles', lands.length === Object.values(T.graph.nodes).filter((n) => n.place && ZH.PLACES[n.place]).length && lands.every((L) => L.solids.every((q) => Math.floor(q.a[0] / 16) === Math.floor((q.a[3] - 1e-6) / 16) && Math.floor(q.a[2] / 16) === Math.floor((q.a[5] - 1e-6) / 16))));
  check(seed + ': every high fork is seen from above the lid', forks.length >= 3 && forks.every((fk) => fk.y > T.lid));
  for (const fk of forks) {
    const c = Land.check(T, look, F, fk, lands);
    const sep = c.pairs.every((p) => p.sep >= 30), sh = c.pairs.every((p) => p.iou < 0.55 && p.axes >= 2), vis = c.opts.every((o) => o.vis >= 0.3 && o.trans >= 0.25 && o.contrast >= 0.5);
    g4++; if (!(sep && sh && vis)) g4bad++; if (!sep) g4sep++;
    if (!(sep && sh && vis) || VERBOSE) console.log('   ', seed, fk.id, fk.y.toFixed(0), c.opts.map((o) => o.cls + ' vis ' + o.vis.toFixed(2) + ' trans ' + o.trans.toFixed(2) + ' contrast ' + o.contrast.toFixed(2) + ' ' + o.dist.toFixed(0) + ' m').join(' | '), c.pairs.map((p) => 'iou ' + p.iou.toFixed(2) + ' axes ' + p.axes + ' sep ' + p.sep.toFixed(0)).join(' | '));
  }
  const H = new ZH.High(T), TW = H.tower(), f = H.foot;
  const looks = [...H.sites.values()].flat().filter((R) => R.kind === 'lookout');
  check(seed + ': every high fork seen from a lookout ' + ZH.LOOK + ' m up that stands there (' + looks.length + ')', forks.every((fk) => looks.some((R) => fk.x > R.box.x0 && fk.x < R.box.x1 && fk.z > R.box.z0 && fk.z < R.box.z1)));
  check(seed + ': the Tower Foot over the cloud (' + f.y.toFixed(0) + ' over ' + T.cloud.hi.toFixed(0) + ') in clear air', f.y > T.cloud.hi + 20 && Land.fogT(F, { x: f.x, y: f.y + 1.6, z: f.z }, { x: TW.x, y: TW.top, z: TW.z }, true).haar === 0);
  const ft = TW.foot, ap = f.pieces[0].box;
  check(seed + ': the apron joins the tower\'s foot (' + [ft.x - f.x, ft.z - f.z].map((v) => v.toFixed(1)) + ')', ft.x > ap.x0 && ft.x < ap.x1 && ft.z > ap.z0 && ft.z < ap.z1 && Math.abs(ft.y - f.y) < 0.6);
  const n0 = TW.nodes[0].box;
  check(seed + ': the way up the tower starts from the plinth the apron is level with', Math.abs(n0.y1 - TW.y) < 0.01 && Math.abs(TW.y - f.y) < 0.6);
}
check('G4 above the lid: ' + (g4 - g4bad) + ' of ' + g4 + ' fork checks pass (visible, against what is behind, unlike, 30° apart); ' + g4sep + ' too close in bearing', g4bad <= Math.floor(g4 * 0.2));

// ------------------------------------------------------------ the whole island, stitched (FULL)
let outs = 0, outsAt = 0;
if (FULL) for (const seed of [1013, 2026, 7]) {
  const T = new PA.TerrainD(seed), G = T.graph, H = new ZH.High(T);
  let built = 0, stub = 0, walk = 0, off = [];
  const boxes = [];
  for (const n of Object.values(G.nodes)) {
    if (!n.place || !n.in || !n.out) continue;
    if (ZH.PLACES[n.place]) {
      const res = H.zone(n), pin = res.inst.ports.in, pout = res.inst.ports.outs[0];
      built++;
      if (Math.hypot(pin[0] - n.in.x, pin[2] - n.in.z) > 0.5 || Math.abs(pin[1] - n.in.y) > 0.3) off.push(n.id + ' in');
      if (Math.abs(pout[1] - n.out.y) > 1) off.push(n.id + ' out ' + (pout[1] - n.out.y).toFixed(2));
      outs++; if (Math.hypot(pout[0] - n.out.x, pout[2] - n.out.z) <= 3) outsAt++;
      if (!res.report.ok) off.push(n.id + ' zcheck');
      boxes.push({ id: n.id, room: ZH.room(res), decks: ZH.decks(res), n });
    } else if (n.out.y - n.in.y >= 24 && n.out.y - n.in.y <= 32 && n.inputs && n.inputs.type) {
      const res = ZH.stub(n, { seed });
      stub++;
      if (!res.report.ok) off.push(n.id + ' stub');
    } else walk++;
  }
  const hit = [];
  for (let i = 0; i < boxes.length; i++) for (let j = 0; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j], joint = Math.hypot(a.n.out.x - b.n.in.x, a.n.out.z - b.n.in.z) < 15;
    if ((i < j && ZH.meets(a.room, b.room)) || (i !== j && !joint && a.decks.some((d) => ZH.meets(d, b.room)))) hit.push(a.id + '/' + b.id);
  }
  const sites = [...H.sites.values()].reduce((a, s) => a + s.length, 0);
  check(seed + ': stitched: ' + built + ' high zones built and placed, ' + stub + ' stubbed by canonical instances, ' + walk + ' joined on foot; ' + sites + ' pieces', built === Object.values(G.nodes).filter((n) => n.place && ZH.PLACES[n.place]).length && built >= 5 && !off.length, off);
  check(seed + ': stitched: no two high zones\' rooms (route, yard, floor to over the top) meet, nor a deck on to a way out another\'s room but at the way in it leads to', !hit.length, hit);
  check(seed + ': stitched: compact, each high zone\'s room under 80 m a side', boxes.every((b) => b.room[3] - b.room[0] < 80 && b.room[5] - b.room[2] < 80), boxes.map((b) => b.id + ' ' + (b.room[3] - b.room[0]).toFixed(0) + 'x' + (b.room[5] - b.room[2]).toFixed(0)));
}

if (FULL) check('stitched: ' + outsAt + ' of ' + outs + ' high zones end within 3 m of their node\'s way out', outsAt >= outs * 0.8);
console.log(fails ? fails + ' FAILED' : 'all ok', '|', ((Date.now() - t0) / 1000).toFixed(1), 's');
process.exit(fails ? 1 : 0);
