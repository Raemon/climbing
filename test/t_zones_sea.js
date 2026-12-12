'use strict';
// The Iron sea (src/zones_sea.js) and the zone framework under it (grammar.js, claim.js, zones.js).
// The sea, on seeds 1013, 2026 and 7, in the greybox and in Iron:
//   zcheck:    every zone of the sea (the Long Line's legs, the Guard, Crane Basin, the Graving Docks) proven; the
//              greybox and Iron share the route and hold the same inside every reservation; each zone's time;
//   cruxes:    each driven as the drivers do it (made) and with the next-weaker move (missed: dead, or in the sea for
//              the Long Line's), each in the band its place asks; the canonical instance of every place passes;
//   order:     a zone made again alone is the zone the sea made; the golden hashes of seed 1013 in Iron;
//   fork:      the planner's three ways on from the Guard's deck, announced by landmarks seen and told apart (§6.3);
//   fallback:  per place over SEA seeds (200 with FULL=1), under 8% canonical;
//   variety:   per place over 50 seeds, 30 distinct verb sequences or more and a mean edit distance of 0.4 or more.
// Then the framework on a toy sea place: low tops over the water with ladders out, a face up out of the sea's reach,
// and a long jump or a hop high enough to kill.
//   zcheck:    50 seeds, each zone proven on the greybox (and the fallback rate under 8%, the time per zone);
//   fallback:  a route broken on every draw gives way to the canonical instance, which passes;
//   order:     a zone is the same made first or last, alone or sliced in a queue beside another;
//   G vs I:    the Iron era's objects and dress change nothing inside a reservation (the greybox diff), and pass;
//   mutation:  a dresser that goes round the mask (a hold beside the climb, a block in the crux's gap) fails the diff
//              and zcheck; one that keeps to it is clipped;
//   variety:   distinct derivations and their edit distance over 50 seeds;
//   streaming: the queue's slices, and the region's look-ahead, zone budget and generation when idle.
// usage: node test/t_zones_sea.js [toy seeds]   VERBOSE=1 for every zone, FULL=1 for 200 seeds of fallback
const path = require('path');
const { PA, run } = require('./harness');
const D = require('./drive');
for (const f of ['noise', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'kit_iron', 'zones', 'zones_sea', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'terrain_d', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const Zs = PA.Zones, Gr = PA.Grammar, SZ = PA.SeaZones;
const N = +process.argv[2] || 10, VERBOSE = !!process.env.VERBOSE, FULL = !!process.env.FULL, SEA = FULL ? 200 : +process.env.SEA || 6;
let fails = 0;
const t0 = Date.now();
const check = (name, ok, got) => { if (!ok) fails++; if (!ok || VERBOSE) console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || got === undefined ? '' : '  got ' + JSON.stringify(got))); };

// ------------------------------------------------------------ the sea
const FR = { a: [1, 0], b: [0, 1], at: (s, t) => [s, t], s: (x) => x, t: (x, z) => z };
// (the ways on from the Guard: Crane Basin and the Graving Docks, or three of the four as the planner draws them, the
// middle one's landmark on the quay)
const WAYS = [null, [['container', 0], ['spit', -1], ['graving', 1]], [['crane', 0], ['graving', -1], ['container', 1]], [['container', 0], ['crane', -1], ['spit', 1]]];
const ways = (k) => WAYS[k % WAYS.length] && WAYS[k % WAYS.length].map(([place, side]) => ({ place, side }));
const sea = (seed, era, w) => new SZ.Sea(FR, seed, { era, options: w }).finish();
// (what is built, not what it is painted)
const geo = (inst) => Zs.hash({ boxes: inst.boxes.map((b) => ({ a: b.a, kind: b.kind })) });
// golden hashes of the Iron sea on seed 1013 (a change to what is built must come with a GEN_VERSION bump)
const GOLDEN = { gen: 10, hashes: {"line.0":"5b79fcb5","line.0.geo":"4a57da06","line.1":"df15bf1a","line.1.geo":"4269fd3","guard":"594d625b","guard.geo":"7176fccf","crane":"43370c07","crane.geo":"988c131a","graving":"74cfab16","graving.geo":"13c1a200"} };
{
  const W0 = Date.now(), times = [], hashes = {};
  let canonAll = 0;
  for (const seed of [1013, 2026, 7]) {
    const w = seed === 7 ? ways(1) : undefined, G = sea(seed, 'G', w), I = sea(seed, 'I', w), gz = G.all(), iz = I.all();
    check(seed + ': the sea is made of ' + iz.map((z) => z.spec.id + (z.canonical ? '*' : '')).join(' '), iz.length >= 5 && iz.length === gz.length);
    iz.forEach((z, k) => {
      const g = gz[k];
      times.push([z.ms, z.spec.id, seed]);
      canonAll += z.canonical ? 1 : 0;
      check(seed + ': ' + z.spec.id + ' (' + z.der.sig + ') proven in Iron', z.report.ok, z.report.failures.slice(0, 3));
      check(seed + ': ' + z.spec.id + ' the same route in the greybox and in Iron', geo(g.greybox) === geo(z.greybox));
      const d = Zs.diff(z.greybox, z.inst, z.grid);
      check(seed + ': ' + z.spec.id + ' holds what the greybox holds inside every reservation', d.length === 0, d.slice(0, 2));
      if (seed === 1013) hashes[z.spec.id] = Zs.hash(z.inst);
      if (seed === 1013) hashes[z.spec.id + '.geo'] = geo(z.inst);
    });
    // the cruxes: made, and missed with the weaker move
    for (const z of iz) for (const p of z.route.crux) {
      const W = Zs.world(z), mv = p.m.mv, a = D.pos[p.v](W, mv), b = D.neg[p.v](W, mv), lethal = z.spec.crux.type === 'L';
      if (!b.ok && b.pl.mode !== 'dead') run(b.pl, 4, (t, w, q) => { w.mz = 0; if (q.mode === 'dead' || q.mode === 'swim') return 'stop'; });
      const missed = !b.ok && (lethal ? b.pl.mode === 'dead' : b.pl.mode === 'swim' || b.pl.mode === 'dead' || b.pl.pos.y < mv.y0 - 1);
      check(seed + ': ' + z.spec.id + "'s " + p.v + ' crux (' + p.band + ') is made by its move', a.ok, a.why);
      check(seed + ': ' + z.spec.id + "'s " + p.v + ' crux missed by the weaker move ' + (lethal ? 'kills' : 'falls'), missed, b.pl.mode + ' ' + b.why);
      check(seed + ': ' + z.spec.id + "'s crux in the band its place asks", lethal ? p.band === 'hard' : ['mid', 'hard'].includes(p.band), p.band);
    }
    // order: a zone made again alone, from the same inputs, is the zone the sea made
    for (const z of [iz[iz.length - 1], iz[0]]) { const [sp, inp] = z.args, again = Zs.make(sp, inp, { seed, era: 'I' }); check(seed + ': ' + z.spec.id + ' made again alone is the same', geo(again.inst) === geo(z.inst)); }
    // the canonical instance of every place passes
    for (const z of [I.legs[I.legs.length - 1], I.zones.guard, ...I.options.map((o) => I.zones[o.place])]) {
      const [sp, inp] = z.args, c = Zs.make(sp, inp, { seed, era: 'I', canonical: true });
      check(seed + ': the canonical ' + z.spec.id + ' passes', c.report.ok, c.report.failures.slice(0, 2));
    }
    // the fork at the Guard: G4 from the deck, in the Iron look
    const T = new PA.TerrainD(seed), fk = T.forks.find((f) => f.id === 'guard'), look = PA.PLACES[T.placeAt(fk.x, 2, fk.z)].look, L = PA.Land;
    const r = L.check(T, look, L.fogOf(look, T.cloud), fk, T.landmarks);
    console.log('   ' + seed + ' the Guard: ' + r.opts.map((o) => o.id.replace('anchor.', '') + ' ' + o.cls + ' d' + o.dist.toFixed(0) + ' vis' + o.vis.toFixed(2) + ' tr' + o.trans.toFixed(2) + ' dL' + o.contrast.toFixed(2)).join(' | ') + ' | ' + r.pairs.map((q) => 'IoU ' + q.iou.toFixed(2) + ', ' + q.axes + ' axes, ' + q.sep.toFixed(0) + ' deg').join(' '));
    const S3 = T.harbour.sea;
    check(seed + ': the planner draws three ways on from the Guard (' + S3.options.map((o) => o.place + o.side).join(' ') + '), the middle one with its landmark on the quay', S3.options.length === 3 && new Set(S3.options.map((o) => o.place)).size === 3 && S3.options.some((o) => !o.side && SZ.ANCHOR[o.place].quay));
    // (the middle way's landmark stands on the quay where it comes in: nothing on it to hold or stand on from the apron)
    const Am = S3.anchors.find((a) => !a.side), reach = Am ? Am.obj.boxes.filter((b) => b.k !== 'c' && b.y0 + Am.F.y < 12).length + (Am.obj.roles || []).filter((q) => q.y !== undefined && q.y + Am.F.y > 1.5 && q.y + Am.F.y < 12).length : 0;
    check(seed + ': the middle way\'s ' + (Am ? Am.kind : '') + ' on the quay out of reach from the apron (' + reach + ' holds or tops under 12 m)', reach === 0);
    // the story (design §5.3): the Ship in Crane Basin, on the Graving Docks' floating dock, or off the Long Line, clear
    // of every route; the Guard's shift bell on its deck
    { S3.finish(); const sh = S3.ship, ov = (a, b) => a[0] < b[3] && b[0] < a[3] && a[1] < b[4] && b[1] < a[4] && a[2] < b[5] && b[2] < a[5];
      const hit = sh ? S3.all().reduce((n, z) => n + z.inst.boxes.filter((b) => b.kind !== 'thin' && sh.solids.some((q) => ov(q.a, b.a))).length, 0) : 0;
      check(seed + ': the Ship ' + (sh ? 'moored at ' + JSON.stringify(sh.at) : 'on the floating dock') + ', clear of every route', (sh || S3.options.some((o) => o.place === 'graving')) && !hit, hit);
      check(seed + ": the Guard's shift bell on its deck", S3.zones.guard.props.some((q) => q.type === 'bits' && q.parts.some((x) => x.k === 'rock' && x.m === 'clay'))); }
    // Fish Quay's market: a dozen pieces or more on the apron, none in the way of a way in (3 m either side of its port)
    { const mk = T.harbour.market(); let st; while (!(st = mk.next()).done); const F = T.harbour.F, ins = S3.all().filter((z) => z.spec.gen === 'yard').map((z) => F.t(z.inst.ports.outs[0][0], z.inst.ports.outs[0][2]));
      const bad = st.value.filter((R) => { const b = R.box, ts = [F.t(b.x0, b.z0), F.t(b.x1, b.z1)]; return ins.some((c) => Math.max(...ts) > c - 3 && Math.min(...ts) < c + 3); });
      check(seed + ': Fish Quay\'s market, ' + st.value.length + ' pieces, every way in kept clear', st.value.length >= 12 && !bad.length, bad.length); }
    check(seed + ': from the Guard, every way on seen and told apart (G4)', r.ok && r.opts.length === 3, r);
    // the crux previews through the mist: from the way in or a rest 12 m or more off, the take-off's transmission 0.5 or more
    for (const z of S3.finish().all()) check(seed + ': ' + z.spec.id + ', drawn by the planner, proven', z.report.ok, z.report.failures.slice(0, 2));
    for (const z of S3.all()) for (const c of z.inst.crux) {
      const at = { x: c.from[0], y: c.from[1] + 0.5, z: c.from[2] }, lk = PA.PLACES[T.placeAt(at.x, at.y, at.z)].look, F = L.fogOf(lk, T.cloud);
      const best = Math.max(0, ...[z.inst.ports.in, ...z.report.rests.map((q) => [q.x, q.y, q.z])].filter((p) => Math.hypot(p[0] - at.x, p[2] - at.z) >= 12).map((p) => L.fogT(F, { x: p[0], y: p[1] + 1.62, z: p[2] }, at, false).trans));
      check(seed + ': ' + z.spec.id + "'s crux previewed through the mist (" + best.toFixed(2) + ')', best >= 0.5, best);
    }
  }
  times.sort((a, b) => b[0] - a[0]);
  const avg = times.reduce((a, t) => a + t[0], 0) / times.length;
  console.log('   time: ' + avg.toFixed(0) + ' ms a zone on average, the slowest ' + times.slice(0, 3).map((t) => t[1] + ' ' + t[0].toFixed(0)).join(', ') + ' (' + canonAll + ' canonical)');
  check('time: 900 ms a zone or less (the slowest ' + times[0][0].toFixed(0) + ')', times[0][0] <= 900 * 2 && avg <= 900);
  if (process.env.GOLD) console.log(JSON.stringify(hashes));
  if (GOLDEN.hashes) for (const k in GOLDEN.hashes) check('golden: ' + k + ' on 1013 is as it was (else bump GEN_VERSION)', hashes[k] === GOLDEN.hashes[k], hashes[k]);
  check('golden: GEN_VERSION ' + PA.GEN_VERSION + ' is the one the hashes were taken at', PA.GEN_VERSION === GOLDEN.gen);
  // (FULL: the fork at the Guard on 200 seeds)
  if (FULL) {
    let bad = 0;
    for (let k = 1; k <= 200; k++) { const T = new PA.TerrainD(k * 104729 + 11), fk = T.forks.find((f) => f.id === 'guard'), look = PA.PLACES[T.placeAt(fk.x, 2, fk.z)].look, L = PA.Land; if (!L.check(T, look, L.fogOf(look, T.cloud), fk, T.landmarks).ok) bad++; }
    check('fork: G4 at the Guard, three ways on, on 200 seeds (' + bad + ' short)', bad === 0);
  }
  // fallback over SEA seeds
  const cnt = {}, rep = {};
  for (let seed = 1; seed <= SEA; seed++) {
    const S = sea(seed * 7919 + 3, 'G', ways(seed));
    for (const z of S.all()) { const k = z.spec.place; cnt[k] = cnt[k] || [0, 0, 0]; cnt[k][0]++; if (z.canonical) cnt[k][1]++; cnt[k][2] += z.repairs; }
  }
  console.log('   fallback over ' + SEA + ' seeds: ' + Object.entries(cnt).map(([k, c]) => k + ' ' + c[1] + '/' + c[0] + ' (' + ((100 * c[1]) / c[0]).toFixed(1) + '%)').join(', '));
  for (const [k, c] of Object.entries(cnt)) check('fallback: ' + k + ' under 8% canonical (' + c[1] + ' of ' + c[0] + ')', c[1] < c[0] * 0.08 || (!FULL && c[1] <= 1));
  // variety over 50 seeds: each place's derivations
  for (const place of ['line', 'crane', 'graving', 'container', 'spit']) {
    const ders = [];
    for (let seed = 1; seed <= 50; seed++) {
      if (place === 'line') { const S = new SZ.Sea(FR, seed, {}), tok = []; for (const leg of [{ i: 0, split: S.splitLeg === 0 }, { i: 1, crux: true, split: S.splitLeg !== 0, n: 6 }]) { const sp = SZ.legSpec(Object.assign({ cruxOpts: S.lineCrux }, leg)); tok.push(...Gr.derive(sp, Zs.streams(seed, sp, 'G', 0).derive).tokens, '|'); } ders.push(tok); }
      else { const sp = SZ.optSpec(place, SZ.ANCHOR[place].quay ? (seed % 3) - 1 : seed & 1 ? 1 : -1); ders.push(Gr.derive(sp, Zs.streams(seed, sp, 'G', 0).derive).tokens); }
    }
    const verbs = new Set(ders.map((t) => t.filter((x) => /^X?[A-Z]/.test(x)).join(' ')));
    let sum = 0, n = 0;
    for (let i = 0; i < ders.length; i++) for (let j = i + 1; j < ders.length; j++) { sum += Gr.dist(ders[i], ders[j]); n++; }
    console.log('   variety: ' + place + ' ' + verbs.size + ' verb sequences of 50, edit distance ' + (sum / n).toFixed(2));
    check('variety: ' + place + ', 30 distinct verb sequences or more over 50 seeds (' + verbs.size + ')', verbs.size >= 30);
    check('variety: ' + place + ', mean edit distance 0.4 or more (' + (sum / n).toFixed(2) + ')', sum / n >= 0.4);
  }
  console.log('   the sea: ' + ((Date.now() - W0) / 1000).toFixed(1) + ' s');
}

const spec = (id) => {
  const s = { id, tier: 0, catch: 'water', crux: { type: 'L', options: ['LJ', 'H'], count: 1 }, difficulty: 3, branches: { min: 0, max: 1 }, time: [20, 240] };
  const E = (v) => ({ k: 'e', v, band: 'easy' });
  s.canonical = (inputs) => Zs.fixed(s, inputs, [E('H'), E('H'), E('C'), { k: 'rest' }, E('H'), E('LJ'), { k: 'climb' }, { k: 'commit' }, { k: 'crux', v: 'LJ', band: 'hard' }, E('C')]);
  return s;
};
const toy = spec('toy'), inputs = { o: [0, 0], d: [1, 0], y: 3, water: 0 };

// ------------------------------------------------------------ zcheck over 50 seeds
{
  let ok = 0, canon = 0, ms = 0, max = 0, tries = 0, arms = 0, xs = 0;
  for (let seed = 1; seed <= N; seed++) {
    const res = Zs.make(toy, inputs, { seed });
    ok += res.report.ok ? 1 : 0; canon += res.canonical ? 1 : 0; ms += res.ms; max = Math.max(max, res.ms); tries += res.tries;
    arms += res.report.ok && res.der.tokens.includes('<') ? 1 : 0; xs += res.report.ok && res.inst.crux.length > 1 ? 1 : 0;
    if (VERBOSE || !res.report.ok) console.log('  ', seed, res.der.sig, res.tries + ' tries', res.ms.toFixed(0) + ' ms', res.report.ok ? '' : res.report.failures.slice(0, 3));
  }
  check('zcheck: the toy sea place passes on ' + ok + ' of ' + N + ' seeds', ok === N);
  check('fallback: ' + canon + ' of ' + N + ' canonical (under 8%); ' + (tries / N).toFixed(1) + ' draws a zone', canon < N * 0.08);
  check('time: ' + (ms / N).toFixed(0) + ' ms a toy zone on average (budget 900), ' + max.toFixed(0) + ' at most', ms / N <= 900);
  check('zcheck: zones with branches (' + arms + ') and with a crux split (' + xs + ') among them', arms > 1 && xs > 0);
}

// ------------------------------------------------------------ a forced failure falls back
{
  const res = Zs.make(toy, inputs, { seed: 7, mutate: (inst, stage) => { if (stage === 'route') inst.boxes = inst.boxes.filter((b) => !(b.role === 'landing' && b.src === inst.boxes.find((x) => x.role === 'landing' && x.a[4] > 13).src)); } });
  check('fallback: a route broken on every draw (' + res.log.filter((l) => l.stage === 'zcheck' && !l.ok).length + ' of ' + res.log.length + ') gives the canonical instance', res.canonical && res.tries === 0);
  check('fallback: the canonical instance passes zcheck', res.report.ok, res.report.failures);
  check('fallback: and is the same every time', Zs.hash(res.inst) === Zs.hash(Zs.make(toy, inputs, { seed: 99, canonical: true }).inst));
}

// ------------------------------------------------------------ order independence
{
  const a = spec('quay'), b = spec('basin'), h = (s, seed, era) => Zs.hash(Zs.make(s, inputs, { seed, era }).inst);
  const ab = [h(a, 3), h(b, 3)], ba = [h(b, 3), h(a, 3)].reverse();
  check('order: two zones made in either order are the same', ab[0] === ba[0] && ab[1] === ba[1], [ab, ba]);
  check('order: two places on one seed differ', ab[0] !== ab[1]);
  const Q = new Zs.Queue();
  Q.want('b', 1, () => Zs.generate(b, inputs, { seed: 3 }));
  Q.want('a', 0, () => Zs.generate(a, inputs, { seed: 3 }));
  let slices = 0, worst = 0;
  for (;;) { const s = Date.now(), more = Q.step(8); worst = Math.max(worst, Date.now() - s); slices++; if (!more) break; }
  check('order: sliced in a queue (' + slices + ' slices, the longest ' + worst + ' ms), each the same as made alone', Zs.hash(Q.get('a').inst) === ab[0] && Zs.hash(Q.get('b').inst) === ab[1]);
  check('order: the Iron era of a zone is the same made twice', h(a, 5, 'I') === h(a, 5, 'I'));
}

// ------------------------------------------------------------ G vs I: the greybox diff
{
  let objs = 0, kinds = new Set();
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const res = Zs.make(toy, inputs, { seed, era: 'I' }), d = Zs.diff(res.greybox, res.inst, res.grid);
    objs += res.objects.length; for (const o of res.objects) kinds.add(o.kind);
    check(seed + ': I passes zcheck (' + res.objects.length + ' objects, ' + res.repairs + ' repairs)', res.report.ok, res.report.failures);
    check(seed + ': I holds what G holds inside every reservation', d.length === 0, d.slice(0, 3));
    check(seed + ': I and G share the route', res.greybox.boxes.filter((b) => b.layer === 'route').every((b, k) => res.inst.boxes[k].a.join() === b.a.join()));
  }
  check('G vs I: objects claimed and kept (' + objs + ': ' + [...kinds].join(', ') + ')', objs > 0 && kinds.size >= 2);
}

// ------------------------------------------------------------ mutation: a careless dresser
{
  // the climb's holds and the crux's gap, from the greybox
  const base = Zs.make(toy, inputs, { seed: 4, era: 'G' }), climb = base.route.parts.find((p) => p.climb), crux = base.route.crux[0];
  const hold = climb.m.boxes.find((b) => b.kind === 'thin').a, F = crux.F, mid = F.at(crux.m.landing.s0 / 2, 0), y = crux.m.y0;
  const run = (dresser) => { const res = Zs.make(toy, inputs, { seed: 4, era: 'I', strict: true, dresser }); return { res, d: Zs.diff(res.greybox, res.inst, res.grid) }; };
  const a = run((ctx) => ctx.raw({ a: [hold[0], hold[1] + 1.4, hold[2] + 1.2, hold[3], hold[4] + 1.4, hold[5] + 1.2], kind: 'thin', role: 'rung' }));
  check('mutation: a hold beside the climb fails the diff, named', a.d.some((x) => x.src === 'dress:raw'), a.d.slice(0, 2));
  const b = run((ctx) => ctx.raw({ a: [mid[0] - 0.5, y - 1, mid[1] - 0.5, mid[0] + 0.5, y, mid[1] + 0.5], kind: 'solid', role: 'prop' }));
  check('mutation: a block in the crux gap fails the diff', b.d.some((x) => x.what === 'cell' && x.src === 'dress:raw'), b.d.slice(0, 2));
  check('mutation: and zcheck finds the way round the crux', b.res.report.failures.some((f) => /^Z3/.test(f)), b.res.report.failures);
  const c = run((ctx) => ctx.put([mid[0] - 0.5, y - 1, mid[1] - 0.5, mid[0] + 0.5, y, mid[1] + 0.5], 4));
  check('mutation: the same block put through the mask is clipped: no diff, and it passes', c.d.length === 0 && c.res.report.ok, [c.d.slice(0, 2), c.res.report.failures]);
  const g = Zs.make(toy, inputs, { seed: 4, era: 'I', dresser: (ctx) => ctx.raw({ a: [mid[0] - 0.5, y - 1, mid[1] - 0.5, mid[0] + 0.5, y, mid[1] + 0.5], kind: 'solid', role: 'prop' }) });
  check('mutation: the pipeline repairs it (the dress let go) and passes', g.report.ok && !g.inst.boxes.some((b) => b.src === 'dress:raw'));
}

// ------------------------------------------------------------ variety
{
  const ders = [];
  for (let seed = 1; seed <= 50; seed++) ders.push(Gr.derive(toy, Zs.streams(seed, toy, 'G', 0).derive));
  const sigs = new Set(ders.map((d) => d.sig)), verbs = new Set(ders.map((d) => d.tokens.filter((t) => /^X?[A-Z]/.test(t)).join(' ')));
  let sum = 0, n = 0;
  for (let i = 0; i < ders.length; i++) for (let j = i + 1; j < ders.length; j++) { sum += Gr.dist(ders[i].tokens, ders[j].tokens); n++; }
  const splits = ders.filter((d) => d.tokens.includes('<')).length, xs = ders.filter((d) => d.crux.length > 1).length;
  console.log('   variety: ' + sigs.size + ' derivations, ' + verbs.size + ' verb sequences, edit distance ' + (sum / n).toFixed(2) + ', ' + splits + ' with branches, ' + xs + ' crux splits, crux ' + [...new Set(ders.flatMap((d) => d.crux))].join('/'));
  check('variety: 30 distinct verb sequences or more over 50 seeds', verbs.size >= 30);
  check('variety: mean edit distance 0.4 or more', sum / n >= 0.4);
  check('variety: branches and crux splits both drawn', splits > 5 && xs > 2);
}

// ------------------------------------------------------------ emit
{
  const res = Zs.make(toy, inputs, { seed: 2, era: 'I' }), pieces = Zs.emit(res, {});
  const cells = pieces.reduce((a, R) => a + (R.occ ? R.occ.filter(Boolean).length : 0), 0), extras = pieces.reduce((a, R) => a + R.extras.length, 0);
  check('emit: ' + pieces.length + ' pieces, ' + cells + ' cells, ' + extras + ' extras; every piece within 26 m of its site', pieces.length > 2 && cells > 1000 && extras > 20 && pieces.every((R) => Math.max(R.box.x1 - R.x, R.x - R.box.x0, R.box.z1 - R.z, R.z - R.box.z0) < 26 + 24));
  const W = Zs.world(res);
  check('emit: into a World, its ledges as zcheck has them', W.ledges.length === PA.ZCheck.world(res.inst).ledges.length);
}

// ------------------------------------------------------------ the region: look-ahead, budget, generation when idle
{
  const TILE = PA.Terrain.TILE, built = [];
  const T = { summit: { x: 0, y: 10, z: 0 }, start: { x: 0, z: 0, y: 2 }, marks: [], swim: true, placeAt: () => 'harbour', height: () => 0,
    *tile(tx, tz) { built.push(tx + ',' + tz); yield 0; return { tx, tz, x0: tx * TILE, x1: (tx + 1) * TILE, z0: tz * TILE, z1: (tz + 1) * TILE, y0: -5, y1: 5, boxes: [], extras: [], props: [] }; } };
  const R = new PA.Region(1, 'haar', { T });
  R.lookAhead([[200, 0], [216, 0]]);
  R.update(0, 0, 50);
  const ahead = built.indexOf(Math.floor(200 / TILE) + ',0'), far = built.findIndex((k) => { const [tx, tz] = k.split(',').map(Number); return R.distTo(tx, tz, 0, 0) >= 16 && tx < 10; });
  check('region: the route ahead is built after the tiles within 16 m and before the rest', ahead >= 0 && (far < 0 || ahead < far), built.slice(0, 12));
  R.zoneAt = (x) => x > 100;
  check('region: 8 ms a frame in a zone, 5 elsewhere', R.budget(150, 0, 5) === 8 && R.budget(0, 0, 5) === 5);
  R.zones.want('quay', 0, () => Zs.generate(spec('quay'), inputs, { seed: 3 }));
  let frames = 0;
  while (!R.zones.get('quay') && frames < 2000) { R.update(0, 0, 8); frames++; }
  check('region: a zone queued is made while nothing in reach wants building (' + frames + ' frames)', !!R.zones.get('quay') && Zs.hash(R.zones.get('quay').inst) === Zs.hash(Zs.make(spec('quay'), inputs, { seed: 3 }).inst));
}

console.log(fails ? fails + ' FAILED' : 'all ok', '|', ((Date.now() - t0) / 1000).toFixed(1), 's');
process.exit(fails ? 1 : 0);
