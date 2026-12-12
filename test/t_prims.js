'use strict';
// The moves the Haar's zones are made of (src/prims.js), driven, and the verifier (src/zcheck.js) held to the physics:
//   bands:     every band of every verb clear of what the weaker verb reaches (so a move of it is needed);
//   templates: draws from each band of each template (SAMPLES, default 12): the driver does the move, the weaker move
//              fails there, and zcheck agrees: it proves the way through (Z1) and finds the verb forced (Z2);
//   calibrate: random gaps, lips, walls and throws (CAL, default 150): wherever zcheck's inner graph has the move, the driver of
//              its weakest verb does it; wherever its outer graph has none, the strongest driver fails. (Gate 1 of the
//              design's first slice: the verifier agrees with physics, 100%.)
// FULL=1: 1000 draws per band, 3000 edges. VERBOSE=1 for every draw.
const path = require('path');
const { PA } = require('./harness');
const D = require('./drive');
for (const f of ['prims', 'zcheck']) require(path.join(__dirname, '..', 'src', f + '.js'));
const P = PA.Prims, Z = PA.ZCheck, B = P.BANDS;
const FULL = !!process.env.FULL, VERBOSE = !!process.env.VERBOSE;
const SAMPLES = +process.env.SAMPLES || (FULL ? 1000 : 12), CAL = +process.env.CAL || (FULL ? 3000 : 150);
let fails = 0;
const fail = (m) => { fails++; console.log('FAIL: ' + m); };
const t0 = Date.now();
const F = P.frame([0, 0], [1, 0]);

// ------------------------------------------------------------ bands
for (const v of P.VERBS) for (const band of ['easy', 'mid', 'hard']) {
  const b = B[v][band];
  if (!(b[0] <= b[1])) fail(v + ' ' + band + ' is not a range');
  const rises = B[v].rise && P.REACH[v] ? [B[v].rise[0], 0, B[v].rise[1]] : [0];
  if (!rises.some((r) => P.range(v, band, r))) fail(v + ' ' + band + ': nothing left of it clear of ' + B[v].weaker);
  const w = P.weakerOuter(v, 0);
  // (a crawl is needed under what a body stands in, the rest over what the weaker verb gets)
  if (v === 'Cr' ? b[1] >= w : !P.REACH[v] && typeof w === 'number' && b[0] <= w && v !== 'Ro' && v !== 'Lo') fail(v + ' ' + band + ' ' + b.join('-') + ' is within ' + B[v].weaker + "'s reach (" + w + ')');
}

// ------------------------------------------------------------ reservations
// two moves side by side keep their own volumes; a move whose path runs through another's, or a box of it into the
// other's keep-out, is refused; a box in another's no-new-hold zone is refused unless it is the landing
{
  const G = new P.Grid(), a = P.T.LJ({ gap: 3.2, rise: 0 }, F, { y: 3 }), b = P.T.LJ({ gap: 3.2, rise: 0 }, P.frame([0, 6], [1, 0]), { y: 3 });
  const c = P.T.H({ gap: 2, rise: 0 }, P.frame([0, 0.5], [1, 0]), { y: 3 }), d = P.T.F({ h: 5, cls: 2 }, P.frame([1.5, 0], [1, 0]), { y: 3 });
  if (!G.take(a, 'a') || !G.take(b, 'b')) fail('two long jumps 6 m apart do not both fit');
  if (G.take(c, 'c')) fail('a hop through the path of a long jump was let in');
  if (G.take(d, 'd')) fail('a face across the path of a long jump was let in');
  if (G.hit(a.keepout[0], 'ko', ['a']) !== null || G.hit(a.keepout[0], 'ko') !== 'a') fail('a reservation is not its own');
}

// ------------------------------------------------------------ templates
// (high enough that what a drop lands on is over the sea, out of reach of a swimmer)
const Y0 = { Ro: (p) => p.h + 1.5, Lo: () => 4 };
const stats = {};
for (const v of P.VERBS) for (const band of ['easy', 'mid', 'hard']) {
  const r = new PA.RNG(PA.hashInt(0x9a1, PA.hashStr(v + band))), st = (stats[v] = stats[v] || { n: 0, pos: 0, neg: 0, z1: 0, z2: 0, z2n: 0 });
  for (let k = 0; k < SAMPLES; k++) {
    const p = P.sample(v, band, r, { side: v === 'Dy' && k % 2 === 1 }), inst = P.chain(F, [{ verb: v, p }], { y: Y0[v] ? Y0[v](p) : 3 });
    const m = inst.moves[1], W = Z.world(inst), a = D.pos[v](W, m.mv), b = D.neg[v](Z.world(inst), m.mv);
    inst.tags = [v];
    const z = Z.check(inst, { only: ['Z1', 'Z2'] }), z1 = !z.failures.some((f) => f.startsWith('Z1')), z2 = z.tags.includes(v);
    // (the teaching band of a roll is a drop that only stuns without one: no move is needed, only one is better)
    const forced = !(v === 'Ro' && band === 'easy');
    st.n++; st.pos += a.ok; st.neg += !b.ok; st.z1 += z1; if (forced) { st.z2n++; st.z2 += z2; }
    const ok = a.ok && !b.ok && z1 && (z2 || !forced);
    if (!ok || VERBOSE) console.log((ok ? '  ok ' : 'FAIL ') + v + ' ' + band + ' ' + JSON.stringify(p, (kk, x) => (typeof x === 'number' ? +x.toFixed(3) : x)) + ': ' + (a.ok ? 'done' : 'not done (' + a.why + ')') + ', weaker ' + (b.ok ? 'does it too' : 'fails') + ', zcheck ' + (z1 ? 'through' : 'not through') + (forced ? (z2 ? ', forced' : ', not forced') : ''));
    if (!ok) fails++;
  }
}
console.log('templates (' + SAMPLES + ' per band):', Object.entries(stats).map(([v, s]) => v + ' ' + s.pos + '/' + s.n + (s.neg < s.n ? ' weaker ' + (s.n - s.neg) : '') + (s.z1 < s.n ? ' z1 ' + s.z1 : '') + (s.z2 < s.z2n ? ' z2 ' + s.z2 + '/' + s.z2n : '')).join(' | '));

// ------------------------------------------------------------ calibration
// a random move of one of four kinds; zcheck's edges from the take-off top to its landing (or, for a throw, from the
// hold thrown from to the one thrown for); then the drivers
const r = new PA.RNG(0xca1b), u = (a, b) => a + (b - a) * r.next(), q = (x) => Math.round(x * 4) / 4;
const cal = { inner: 0, outer: 0, between: 0, bad: 0 }, STRONG = { gap: 'LJ', up: 'K', wall: 'WR', throw: 'Dy' };
for (let k = 0; k < CAL; k++) {
  const kind = ['gap', 'up', 'wall', 'throw'][k % 4];
  let step;
  if (kind === 'gap') step = { verb: 'H', p: { gap: u(0.6, 5), rise: q(u(-2, 0.5)) } };
  else if (kind === 'up') step = { verb: 'C', p: { h: q(u(0.75, 4.75)) } };
  else if (kind === 'wall') step = { verb: 'WR', p: { gap: u(3, 13), rise: q(u(-0.25, 0.25)), off: u(0.55, 0.85), wall: u(4.5, 5), side: r.next() < 0.5 ? 1 : -1 } };
  else step = { verb: 'Dy', p: k % 8 < 4 ? { dv: u(1.0, 2.4) } : { dh: u(1.5, 4.5) } };
  const inst = P.chain(F, [step], { y: 3 }), m = inst.moves[1], G = new Z.Graph(Z.world(inst), inst);
  const near = (h, p, r0) => Math.abs(h.y - p[1]) < 0.03 && Math.hypot(h.x - p[0], h.z - p[2]) <= r0;
  const ends = kind === 'throw' ? [G.holds.filter((h) => near(h, m.mv.holds[0], 0.7)).map((h) => h.node), G.holds.filter((h) => near(h, m.mv.holds[1], 0.6)).map((h) => h.node)] : null;
  const a = G.at(inst.ports.in), b = G.at(inst.ports.outs[0]);
  const es = ends ? G.edges.filter((e) => ends[0].includes(e.a) && ends[1].includes(e.b)) : G.edges.filter((e) => e.a === a && e.b === b && e.kind === 'move');
  const inner = [...new Set(es.flatMap((e) => e.inner))], outer = es.flatMap((e) => e.outer);
  // (across from hold to hold without a throw: the static reach that a throw's weaker move is)
  const v = inner.length ? Z.cheapest(inner) : outer.length ? null : STRONG[kind];
  const drive = kind === 'throw' && ['F', 'Ba', 'Sb'].includes(v) ? D.neg.Dy : v && D.pos[v];
  if (!v) { cal.between++; continue; }
  const res = drive(Z.world(inst), m.mv), want = inner.length > 0, ok = res.ok === want;
  cal[want ? 'inner' : 'outer']++;
  if (!ok) { cal.bad++; fail('calibration: ' + kind + ' ' + JSON.stringify(step.p, (kk, x) => (typeof x === 'number' ? +x.toFixed(3) : x)) + ' zcheck ' + (want ? 'proves ' + v : 'finds nothing') + ', the ' + v + ' driver ' + (res.ok ? 'does it' : 'does not (' + res.why + ')')); }
  else if (VERBOSE) console.log('  ok calibration ' + kind + ' ' + JSON.stringify(step.p) + ' ' + (want ? v + ' done' : v + ' not done'));
}
console.log('calibration (' + CAL + ' edges): ' + cal.inner + ' proven and driven, ' + cal.outer + ' out of reach and not, ' + cal.between + ' between (a bypass, not a proof), ' + cal.bad + ' disagree');
console.log(fails ? fails + ' FAILED' : 'all agree', '|', ((Date.now() - t0) / 1000).toFixed(1), 's');
process.exit(fails ? 1 : 0);
