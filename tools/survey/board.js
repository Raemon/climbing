// board.js — every world judged against the thresholds of CLAUDE.md ("What good means, measured"), side by side.
// For each world and seed, the fastest way up (route.js) and one line: pass or fail at each threshold, with the
// number, and what fails. Then how much the worlds' mixes of moves differ from the Fells' and from each other: two
// worlds whose mixes are nearly the same are the same world with another outline. The same as JSON and as a picture.
//   node tools/survey/board.js [world[:seed] ...] [--seeds 1013,7,1,2,3]    (default: every draft and the Fells, seeds 1 to 3)
// Each world and seed is a process of its own, as many at once as there are cores (about a minute each: the default
// 33 take 9 minutes on four cores). --redraw draws the picture again from the JSON.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const G = require('./gen'), Route = require('./route'), Naive = require('./naive');
const { Image } = require('./png');
const OUT = path.join(G.ROOT, 'test', 'out', 'survey');
const WALKING = { walk: 1, step: 1 }; // (dead time, not a kind of move)
const KINDS = Route.KINDS.filter((k) => !WALKING[k]);
const MARK = '@@board ';

// ------------------------------------------------------------ one world and seed (a child process)
function one(world, seed) {
  const t0 = Date.now();
  G.load();
  const T = G.make(world, seed), res = Route.analyse(T, new G.Tiles(T), {});
  // spells: runs of one kind, walking and stepping taken as one
  const spells = [];
  for (const L of res.legs) {
    const kind = WALKING[L.kind] ? 'walking' : L.kind, q = spells[spells.length - 1];
    if (q && q.kind === kind) { q.seconds += L.seconds; q.fall = Math.max(q.fall, L.fall); } else spells.push({ kind, seconds: L.seconds, fall: L.fall, at: L.from, stretch: L.stretch });
  }
  // the player who has learnt one trick (naive.js): A runs and jumps, B also climbs straight up
  let nv = null;
  try { nv = Naive.naive(res); } catch (e) { nv = null; }
  let sp = null;
  try { sp = Naive.spells(res); } catch (e) { sp = null; }
  const without = {};
  for (const k in res.without) without[k] = res.without[k] === Infinity ? 'Infinity' : res.without[k];
  return {
    world, seed, reached: res.reached, throws: res.throws, seconds: res.seconds, metres: res.metres, byKind: res.byKind, spells, without,
    bait: res.baitCount, baitWorst: res.baitWorst.filter((b) => b.onLine).slice(0, 3), kills: res.kills, cautious: res.cautious && { seconds: res.cautious.seconds, deadly: res.cautious.deadly, firstKill: res.cautious.firstKill },
    naive: nv && { A: nv.A, B: nv.B, line: Naive.line(nv) }, asks: sp, asksLine: Naive.spellLine(sp),
    zonesLine: res.zonesLine, zoneRule: res.zoneRule, zones: (res.zones || []).map((z) => Object.assign({}, z, { kinds: Object.fromEntries(Object.entries(z.kinds).map(([k, v]) => [k, { seconds: v.seconds, avoid: v.avoid === Infinity ? 'Infinity' : v.avoid }])), comboAvoid: z.comboAvoid === Infinity ? 'Infinity' : z.comboAvoid })),
    stops: res.reached ? null : res.end, took: (Date.now() - t0) / 1000,
  };
}

// ------------------------------------------------------------ the thresholds
// r: a world's numbers; fells: the Fells' on the same seed (or null); move: the world's own move, if its sheet names it
function judge(r, fells, move) {
  const total = r.seconds || 1, share = { walking: 0 };
  for (const k in r.byKind) { if (WALKING[k]) share.walking += r.byKind[k] / total; else share[k] = r.byKind[k] / total; }
  const kinds = KINDS.filter((k) => share[k] > 0).sort((a, b) => share[b] - share[a]);
  const pc = (v) => Math.round(v * 100) + '%';
  const own = move || kinds.find((k) => k !== 'climb') || null;
  const ownSpells = r.spells.filter((s) => s.kind === own), w = own ? r.without[own] : undefined;
  const avoid = w === 'Infinity' ? Infinity : w === undefined ? 0 : w - r.seconds;
  const longest = r.spells.reduce((q, s) => (!q || s.seconds > q.seconds ? s : q), null);
  const firstKill = r.kills[0] || null;
  const m = [];
  const mark = (id, name, ok, num) => m.push({ id, name, ok: ok === null ? null : !!ok, num });
  mark('S', 'summit reached, and with no throw from hold to hold', r.reached && !r.throws, r.reached ? (r.throws ? 'only with a throw' : 'yes') : 'no' + (r.stops ? ' (stops in ' + r.stops.stretch + ', ' + Math.round(r.stops.along) + ' of ' + Math.round(r.stops.of) + ' m)' : ''));
  mark('L', 'as long as 1.5 x the Fells', fells && fells.reached ? r.seconds >= 1.5 * fells.seconds : null, fells && fells.reached ? (r.seconds / fells.seconds).toFixed(2) + 'x (' + Math.round(r.seconds) + ' s to ' + Math.round(fells.seconds) + ')' : Math.round(r.seconds) + ' s');
  mark('M', 'no kind over 45%', kinds.length ? share[kinds[0]] <= 0.45 : false, kinds.length ? kinds[0] + ' ' + pc(share[kinds[0]]) : 'none');
  const big = kinds.filter((k) => share[k] >= 0.08);
  mark('K', 'four kinds at 8% or more', big.length >= 4, big.length + (big.length ? ' (' + big.join(', ') + ')' : ''));
  mark('C', 'no spell of 30 s without a change', longest ? longest.seconds < 30 : false, longest ? Math.round(longest.seconds) + ' s of ' + longest.kind : '-');
  mark('F', 'its own move forced or 30 s to avoid', own ? avoid >= 30 : false, own ? own + (avoid === Infinity ? ' forced' : ' +' + Math.round(avoid) + ' s') : 'none');
  mark('N', 'its own move met four times', ownSpells.length >= 4, ownSpells.length + ' times');
  mark('G', 'the first of them where a miss does not kill', ownSpells.length ? ownSpells[0].fall < Route.P.kill : false, ownSpells.length ? 'miss falls ' + ownSpells[0].fall + ' m' : 'never met');
  mark('B', 'no bait on the line', r.bait.onLine === 0, r.bait.onLine + ' on the line, ' + r.bait.near + ' near');
  mark('D', 'no deadly miss in the first third', !firstKill || firstKill.share >= 1 / 3, firstKill ? 'first ' + pc(firstKill.share) + ' in (' + firstKill.kind + ', ' + firstKill.stretch + '); ' + r.kills.length + ' in all, the cautious way ' + (r.cautious ? r.cautious.deadly : '?') : 'none');
  return { share, walking: share.walking, own, ownNamed: !!move, marks: m, fails: m.filter((q) => q.ok === false).map((q) => q.name) };
}
// how far apart two mixes are: half the sum of the differences of their shares of time (0 the same, 1 nothing shared)
const apart = (a, b) => { let d = 0; for (const k of ['walking', ...KINDS]) d += Math.abs((a[k] || 0) - (b[k] || 0)); return d / 2; };

// ------------------------------------------------------------ every core
function fanOut(jobs, each) {
  const { spawn } = require('child_process'), n = Math.max(1, os.cpus().length), out = new Array(jobs.length);
  let next = 0;
  const go = () => new Promise((res) => {
    const i = next++;
    if (i >= jobs.length) return res();
    const t0 = Date.now(), c = spawn(process.execPath, [__filename, '--one', jobs[i][0], String(jobs[i][1])], { env: process.env });
    let s = '';
    c.stdout.on('data', (d) => (s += d)); c.stderr.on('data', (d) => (s += d));
    c.on('close', (code) => {
      const line = s.split('\n').find((l) => l.startsWith(MARK));
      let r = null;
      try { r = line ? JSON.parse(line.slice(MARK.length)) : null; } catch (e) { r = null; }
      out[i] = r || { world: jobs[i][0], seed: jobs[i][1], error: (s.trim().split('\n').pop() || 'exit ' + code).slice(0, 200) };
      if (each) each(out[i], (Date.now() - t0) / 1000);
      res(go());
    });
  });
  return Promise.all(Array.from({ length: n }, go)).then(() => out);
}

// ------------------------------------------------------------ the picture: a row a world and seed
function draw(rows, mixes) {
  const RH = 22, W = 1500, top = 58, im = new Image(W, top + rows.length * RH + 46 + (mixes.ids.length + 3) * 12 + 30, [248, 246, 240]);
  const ink = [40, 40, 40], grey = [140, 140, 140], good = [70, 150, 80], bad = [205, 50, 40], BX = 170, BW = 700, MX = BX + BW + 60;
  im.text(10, 8, 'THE BOARD: EACH WORLD AGAINST THE THRESHOLDS', ink, 2);
  let x = BX;
  for (const k of ['walking', ...KINDS]) { im.rect(x, 34, x + 12, 46, k === 'walking' ? [205, 203, 195] : Route.COLOUR[k]); x = im.text(x + 16, 37, k, ink) + 14; }
  const ids = rows.find((r) => r.j) ? rows.find((r) => r.j).j.marks.map((q) => q.id) : [];
  ids.forEach((id, i) => im.text(MX + i * 26 + 6, 46, id, grey));
  im.text(MX + ids.length * 26 + 62, 46, 'NAIVE BODIES: SPELLS A PASSES, ONLY B, NEITHER; THEN THE SHARE OF THE WHOLE WAY EACH REACHES', grey);
  rows.forEach((r, n) => {
    const y = top + n * RH;
    im.text(10, y + 6, r.world + ':' + r.seed, ink);
    if (!r.j) { im.text(BX, y + 6, 'FAILED: ' + (r.error || ''), bad); return; }
    let bx = BX;
    for (const k of ['walking', ...KINDS]) { const w = (r.j.share[k] || 0) * BW; im.rect(Math.round(bx), y + 2, Math.round(bx + w), y + RH - 4, k === 'walking' ? [205, 203, 195] : Route.COLOUR[k]); bx += w; }
    im.text(BX + BW + 6, y + 6, Math.round(r.seconds) + ' S', ink);
    r.j.marks.forEach((q, i) => { im.rect(MX + i * 26, y + 2, MX + i * 26 + 20, y + RH - 4, q.ok === null ? [215, 213, 205] : q.ok ? good : bad); im.text(MX + i * 26 + 7, y + 6, q.id, [255, 255, 255]); });
    im.text(MX + ids.length * 26 + 10, y + 6, r.j.own ? r.j.own + (r.j.ownNamed ? '' : '?') : '', grey);
    if (r.asks) im.text(MX + ids.length * 26 + 62, y + 6, 'A ' + Math.round((100 * r.asks.A) / (r.asks.n || 1)) + '% B ' + Math.round((100 * r.asks.onlyB) / (r.asks.n || 1)) + '% NEITHER ' + Math.round((100 * r.asks.neither) / (r.asks.n || 1)) + '%   WHOLE WAY: A ' + (r.naive ? Math.round(r.naive.A.median * 100) + '% B ' + Math.round(r.naive.B.median * 100) + '%' : '?'), ink);
    else if (r.naive) im.text(MX + ids.length * 26 + 62, y + 6, 'A ' + Math.round(r.naive.A.median * 100) + '% ' + (r.naive.A.stoppedBy || '') + '  B ' + Math.round(r.naive.B.median * 100) + '% ' + (r.naive.B.stoppedBy || ''), ink);
  });
  let y = top + rows.length * RH + 10;
  const key = rows.find((r) => r.j);
  if (key) { const ks = key.j.marks.map((q) => q.id + ' ' + q.name); im.text(10, y, ks.slice(0, 5).join('   '), ink); im.text(10, y + 11, ks.slice(5).join('   ') + '   (? ITS OWN MOVE GUESSED: THE SHEET NAMES NONE)', ink); }
  y += 30;
  im.text(10, y, 'HOW FAR APART THE MIXES ARE (0 THE SAME, 100 NOTHING SHARED; UNDER ' + Math.round(SAME * 100) + ' IS THE SAME WORLD WITH ANOTHER OUTLINE)', ink);
  y += 14;
  mixes.ids.forEach((id, i) => im.text(110 + i * 56, y, id.slice(0, 8), grey));
  mixes.ids.forEach((a, i) => {
    im.text(10, y + 12 + i * 12, a, ink);
    mixes.ids.forEach((b, k) => { if (k !== i) { const d = mixes.d[i][k]; im.text(110 + k * 56, y + 12 + i * 12, Math.round(d * 100), d < SAME ? bad : ink); } });
  });
  return im;
}
const SAME = 0.1;

async function main() {
  const PA = G.load(), args = process.argv.slice(2);
  if (args[0] === '--one') { console.log(MARK + JSON.stringify(one(args[1], +args[2]))); return; }
  if (args[0] === '--redraw') { const b = JSON.parse(fs.readFileSync(path.join(OUT, 'board.json'), 'utf8')); fs.writeFileSync(path.join(OUT, 'board.png'), draw(b.rows, b.mixes).png()); return; }
  let SEEDS = [1, 2, 3];
  { const i = args.indexOf('--seeds'); if (i >= 0) { SEEDS = args[i + 1].split(',').map(Number); args.splice(i, 2); } }
  const t0 = Date.now(), jobs = [];
  const add = (w, s) => { if (!jobs.some((j) => j[0] === w && j[1] === s)) jobs.push([w, s]); };
  if (args.length) for (const a of args) { const [w, s] = a.split(':'); for (const q of s ? [+s] : SEEDS) add(w, q); }
  else for (const w of PA.Worlds.list) if (w.id === 'fells' || w.status === 'draft') for (const s of SEEDS) add(w.id, s);
  // (the Fells on every seed asked for: what the others are measured against)
  for (const s of [...new Set(jobs.map((j) => j[1]))]) add('fells', s);
  jobs.sort((a, b) => (a[0] === 'fells' ? -1 : 0) - (b[0] === 'fells' ? -1 : 0));
  console.log(jobs.length + ' ways to find, ' + os.cpus().length + ' at once (about ' + Math.ceil((jobs.length * 63) / os.cpus().length / 60) + ' min)');
  let done = 0;
  const rows = await fanOut(jobs, (r, s) => process.stderr.write('  ' + ++done + '/' + jobs.length + ' ' + r.world + ':' + r.seed + ' ' + s.toFixed(0) + ' s' + (r.error ? ' FAILED ' + r.error : '') + '\n'));
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'board-raw.json'), JSON.stringify(rows));
  const order = PA.Worlds.list.map((w) => w.id);
  rows.sort((a, b) => order.indexOf(a.world) - order.indexOf(b.world) || a.seed - b.seed);
  const fellsOn = (s) => rows.find((r) => r.world === 'fells' && r.seed === s && !r.error) || null;
  for (const r of rows) if (!r.error) { const w = PA.Worlds.get(r.world); r.j = judge(r, r.world === 'fells' ? null : fellsOn(r.seed), (w && w.sheet && w.sheet.move) || null); }
  // one line a world and seed
  console.log('\n' + 'world:seed'.padEnd(12) + (rows.find((r) => r.j) ? rows.find((r) => r.j).j.marks.map((q) => q.id).join(' ') : '') + '  walking  what fails (with the number)');
  for (const r of rows) {
    if (!r.j) { console.log((r.world + ':' + r.seed).padEnd(12) + 'ROUTE FAILED ' + r.error); continue; }
    console.log((r.world + ':' + r.seed).padEnd(12) + r.j.marks.map((q) => (q.ok === null ? '-' : q.ok ? '+' : 'X')).join(' ') + '  ' + (Math.round(r.j.walking * 100) + '%').padStart(5) + '    ' + (r.j.marks.filter((q) => q.ok === false).map((q) => q.name + ': ' + q.num).join(' | ') || 'nothing'));
  }
  // what the player who has learnt one trick reaches: A runs and jumps, B also climbs straight up (median of eight)
  console.log('\nthe naive bodies (share of the way reached, median of eight, best in brackets; what stopped the median one):');
  const nb = (o) => (Math.round(o.median * 100) + '%').padStart(4) + (' (' + Math.round(o.best * 100) + '%)').padEnd(7) + ' ' + (o.medianSeconds + ' s').padStart(5) + ' ' + (o.stoppedBy === 'summit' ? 'summit' : o.end + ' at ' + o.stoppedBy + ', ' + o.stretch).padEnd(30);
  for (const r of rows) if (r.naive) console.log((r.world + ':' + r.seed).padEnd(12) + 'A ' + nb(r.naive.A) + ' B ' + nb(r.naive.B));
  // the owner's rule, zone by zone: the first three zones each force one move, all different; the zones above force combinations
  console.log('\nzone by zone. kind! no way THROUGH that zone without it (in from below, out above, not leaving it); kind~Ns what the whole way costs without it in that zone (far: no way at all); 2! / 3! a pair / a triple of moves forced through it; [2xN 3xN] the pairs and triples the fastest way makes there (moves joined by under a second of walking). 1ST3: first three zones forcing a move / all different; PAIR, TRIPLE: zones above the third that force one; WORLD: kinds with no way to the summit without them:');
  for (const r of rows) if (r.zoneRule) console.log((r.world + ':' + r.seed).padEnd(16) + ('1ST3 ' + r.zoneRule.firstForcing + '/' + r.zoneRule.firstOf + (r.zoneRule.allDifferent ? ' different' : ' same/none')).padEnd(22) + ('PAIR ' + r.zoneRule.aboveCombo + '/' + r.zoneRule.aboveOf + ' TRIPLE ' + (r.zoneRule.aboveTriple || 0) + '/' + r.zoneRule.aboveOf).padEnd(22) + ('WORLD ' + ((r.zoneRule.forcedWorld || []).join(',') || '-')).padEnd(28) + r.zonesLine);
  // required, over the seeds: for each world and zone, on how many of its seeds each move is forced through the zone
  // (the owner: "pretty likely on average" that a check must be passed, not a guarantee), and a pair of moves
  const over = {};
  for (const r of rows) {
    if (!r.zones) continue;
    const w = (over[r.world] = over[r.world] || { seeds: 0, zones: {}, order: [], world: {} });
    w.seeds++;
    if (r.throws) w.throws = (w.throws || 0) + 1; // a seed reached only with a throw loosens every "required" on it
    for (const k of (r.zoneRule && r.zoneRule.forcedWorld) || []) w.world[k] = (w.world[k] || 0) + 1;
    for (const z of r.zones) {
      if (!w.zones[z.stretch]) { w.zones[z.stretch] = { on: 0, through: {}, pair: 0, triple: 0 }; w.order.push(z.stretch); }
      const o = w.zones[z.stretch];
      o.on++;
      for (const k of z.through || []) o.through[k] = (o.through[k] || 0) + 1;
      if (z.pairForced) o.pair++;
      if (z.tripleForced) o.triple++;
    }
  }
  console.log('\nrequired, over the seeds (kind! n/m: forced through that zone on n of the m seeds run; 2! a pair forced; WORLD: no way to the summit without it):');
  for (const id of Object.keys(over)) {
    const w = over[id];
    console.log(id.padEnd(14) + w.order.map((zn) => { const o = w.zones[zn], ks = Object.entries(o.through).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + '! ' + n + '/' + w.seeds); if (o.pair) ks.push('2! ' + o.pair + '/' + w.seeds); if (o.triple) ks.push('3! ' + o.triple + '/' + w.seeds); return zn.replace(/^f_/, '') + ' ' + (ks.join(', ') || '-') + (o.on < w.seeds ? ' (on the way on ' + o.on + ')' : ''); }).join(' | ') + ' || WORLD ' + (Object.entries(w.world).map(([k, n]) => k + ' ' + n + '/' + w.seeds).join(', ') || '-') + (w.throws ? ' || ONLY WITH A THROW on ' + w.throws + '/' + w.seeds : ''));
  }
  // spell by spell: a fresh body before each run of moves that are not walking
  console.log('\nspell by spell (a fresh naive body stood before each spell of the way that is not walking): how many A passes (it asks only for running and jumping), only B (climbing), neither (something read), and the kinds neither passes:');
  for (const r of rows) if (r.asks) console.log((r.world + ':' + r.seed).padEnd(12) + String(r.asks.n).padStart(3) + ' spells  A ' + (Math.round((100 * r.asks.A) / (r.asks.n || 1)) + '%').padStart(4) + '  only B ' + (Math.round((100 * r.asks.onlyB) / (r.asks.n || 1)) + '%').padStart(4) + '  neither ' + (Math.round((100 * r.asks.neither) / (r.asks.n || 1)) + '%').padStart(4) + '   ' + Object.entries(r.asks.byKind).filter(([, b]) => b.neither).map(([k, b]) => k + ' ' + b.neither + '/' + b.n).join(', '));
  const key = rows.find((r) => r.j);
  if (key) console.log('\n' + key.j.marks.map((q) => q.id + ' ' + q.name).join('; ') + '. + passes, X fails, - not measured (the Fells against themselves).');
  for (const r of rows) if (r.j) console.log((r.world + ':' + r.seed).padEnd(12) + r.j.marks.map((q) => q.id + ' ' + q.num).join(' | '));
  // the mixes: a world's shares of time, the mean of its seeds
  const ids = order.filter((id) => rows.some((r) => r.world === id && r.j)), mix = {};
  for (const id of ids) { const rs = rows.filter((r) => r.world === id && r.j); mix[id] = {}; for (const k of ['walking', ...KINDS]) mix[id][k] = rs.reduce((s, r) => s + (r.j.share[k] || 0), 0) / rs.length; }
  const d = ids.map((a) => ids.map((b) => apart(mix[a], mix[b])));
  console.log('\nhow far apart the mixes are (0 the same, 100 nothing shared):\n' + ''.padEnd(10) + ids.map((id) => id.slice(0, 7).padStart(8)).join(''));
  ids.forEach((a, i) => console.log(a.padEnd(10) + ids.map((b, k) => (k === i ? '.' : String(Math.round(d[i][k] * 100))).padStart(8)).join('')));
  const same = [];
  ids.forEach((a, i) => ids.forEach((b, k) => { if (k > i && d[i][k] < SAME) same.push(a + ' and ' + b + ' (' + Math.round(d[i][k] * 100) + ')'); }));
  console.log(same.length ? 'the same world with another outline (under ' + SAME * 100 + ' apart): ' + same.join(', ') : 'no two worlds under ' + SAME * 100 + ' apart');
  console.log('each world\'s mix: ' + ids.map((id) => id + ' ' + ['walking', ...KINDS].filter((k) => mix[id][k] >= 0.005).map((k) => k + ' ' + Math.round(mix[id][k] * 100)).join('/')).join('; '));
  fs.mkdirSync(OUT, { recursive: true });
  const mixes = { ids, d, mix, same };
  fs.writeFileSync(path.join(OUT, 'board.json'), JSON.stringify({ rows, mixes, requiredOverSeeds: over, took: (Date.now() - t0) / 1000 }, null, 1));
  fs.writeFileSync(path.join(OUT, 'board.png'), draw(rows, mixes).png());
  console.log('\n' + path.join(OUT, 'board.json') + '\n' + path.join(OUT, 'board.png') + '\n' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
}
if (require.main === module) main();
module.exports = { one, judge, apart, draw };
