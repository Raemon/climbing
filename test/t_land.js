'use strict';
// The landmark layer (land.js): each landmark's boxes are few and cut on the tile seams; the mist the tests reckon with
// is the mist the shader draws (the fog lines of render.js, read and run); and from every fork each option is seen
// (rays to its top half), stands out of the mist (fogged luminance against what is just past its outline, ΔL ≥ 0.08
// over half of it), is far enough round from the others and differs from them in shape (IoU < 0.55, two signature
// axes). Then the checks are shown to catch what they should: two of a shape, one behind a hill, one lost in the mist.
// usage: node test/t_land.js [seeds]
const path = require('path'), fs = require('fs');
const zs = fs.readdirSync(path.join(__dirname, '..', 'src')).filter((f) => /^zones_.+\.js$/.test(f)).sort().map((f) => f.slice(0, -3));
for (const f of ['core', 'noise', 'world', 'player', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'wfc', 'growth', 'cave', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', ...zs, 'tower', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region']) require(path.join(__dirname, '..', 'src', f + '.js'));
const PA = globalThis.PA, Land = PA.Land;
const SEEDS = process.argv[2] ? process.argv[2].split(',').map(Number) : [2026];
let fails = 0;
const fail = (m) => { console.log('FAIL: ' + m); fails++; };
const f2 = (v) => v.toFixed(2);

// ------------------------------------------------------------ the shader's mist, run in JS against the mirror
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'render.js'), 'utf8');
  const line = (name) => { const m = src.match(new RegExp('float ' + name + ' = ([^;]+);')); if (!m) throw new Error('no ' + name + ' in render.js'); return m[1]; };
  const glsl = (e) => e.replace(/\bexp\(/g, 'Math.exp(').replace(/\babs\(/g, 'Math.abs(').replace(/\bmax\(/g, 'Math.max(').replace(/\bmin\(/g, 'Math.min(');
  const fn = new Function('uFogA', 'uFogB', 'uFogY', 'cameraPosition', 'fogD', 'fogDir', 'vLand', 'uCloudLo', 'uCloudHi', 'uLandFog', 'clamp', 'mix', 'smoothstep',
    `const fx = ${glsl(line('fx'))}; const fk = ${glsl(line('fk'))}; let fogT = ${glsl(line('fogT'))}; const paRel = ${glsl(line('paRel'))}; return fogT * paRel;`);
  const r = new PA.RNG(5);
  let worst = 0;
  for (let i = 0; i < 400; i++) {
    const F = { a: r.range(0.002, 0.03), b: r.range(0, 0.05), lo: r.range(10, 60), hi: 0, k: 0, landFog: r.range(0.2, 1) };
    F.hi = F.lo + r.range(3, 12);
    const eye = { x: 0, y: r.range(-2, 90), z: 0 }, p = { x: r.range(-150, 150), y: r.range(-10, 120), z: r.range(-150, 150) }, land = r.chance(0.6);
    const d = Math.hypot(p.x, p.y - eye.y, p.z), dir = { y: (p.y - eye.y) / d };
    const want = fn(F.a, F.b, eye.y, eye, d, dir, land ? 1 : 0, F.lo, F.hi, F.landFog, PA.clamp, PA.lerp, PA.smoothstep);
    const got = Land.fogT(F, eye, p, land).fog;
    worst = Math.max(worst, Math.abs(want - got) / Math.max(1e-6, Math.abs(want)));
  }
  if (worst > 1e-6) fail('the mirror of the mist differs from the shader by ' + worst);
  console.log('fog mirror: worst relative difference', worst.toExponential(1));
}

// ------------------------------------------------------------ the island's landmarks
for (const seed of SEEDS) {
  const t0 = Date.now(), R = new PA.Region(seed, 'haar'), T = R.T, look = PA.PLACES.harbour.look, F = Land.fogOf(look, T.cloud);
  if (T.marks.length) fail(seed + ': the Haar still has waymarks');
  if (!T.landmarks.length || !T.forks.length) { fail(seed + ': no landmarks or forks'); continue; }
  for (const L of T.landmarks) {
    if (L.solids.length > 48) fail(seed + ' ' + L.id + ': ' + L.solids.length + ' boxes');
    for (const s of L.solids) {
      const a = s.a, i = Math.floor((a[0] + 1e-6) / 16), k = Math.floor((a[2] + 1e-6) / 16);
      if (a[3] > (i + 1) * 16 + 1e-6 || a[5] > (k + 1) * 16 + 1e-6) fail(seed + ' ' + L.id + ': a box crosses a tile seam');
      if (Math.min(a[3] - a[0], a[4] - a[1], a[5] - a[2]) <= 0) fail(seed + ' ' + L.id + ': an empty box');
    }
    const st = Land.seated(L, (x, z) => T.height(x, z));
    if (!st.ok) fail(seed + ' ' + L.id + ': floats or sinks (foot ' + st.y.toFixed(1) + ', lowest box ' + st.bottom.toFixed(1) + ', ground ' + st.lo.toFixed(1) + '–' + st.hi.toFixed(1) + ')');
    const c = R.lands.find((x) => x.land === L);
    if (!c || !R.signals.includes(c) || c.props.length !== L.glows.length + L.smoke.length) fail(seed + ' ' + L.id + ': its fires and smoke are not kept burning');
  }
  // (the shoals' fork offers one of each shape: tall and thin, wide and low, an arm held out)
  const q = T.forks.find((f) => f.id === 'quay');
  if (q && q.opts.map((id) => T.landmarks.find((L) => L.id === id).cls).filter((c) => c !== 'tip').sort().join() !== 'arm-horizontal,tall-thin,wide-low') fail(seed + ': the quay fork is not one of each shape');
  for (const fork of T.forks) {
    const c = Land.check(T, look, F, fork, T.landmarks);
    console.log(seed, fork.id, c.ok ? 'ok' : 'FAILED', c.opts.map((o) => o.cls + ' d' + o.dist.toFixed(0) + ' vis' + f2(o.vis) + ' tr' + f2(o.trans) + ' ΔL' + f2(o.contrast)).join(' | '), '|', c.pairs.map((p) => 'iou' + f2(p.iou) + ' ax' + p.axes + ' ' + p.sep.toFixed(0) + '°').join(' '));
    if (!c.ok) fail(seed + ' ' + fork.id + ': ' + JSON.stringify(c));
  }
  console.log(seed, 'region + checks', Date.now() - t0, 'ms');
}

// ------------------------------------------------------------ the checks catch what they should
{
  const T = new PA.TerrainD(SEEDS[0]), look = PA.PLACES.harbour.look, F = Land.fogOf(look, T.cloud), fork = T.forks.find((f) => f.opts.length >= 2);
  const by = (id) => T.landmarks.find((L) => L.id === id);
  const same = (A, cls) => Land.make({ id: A.id, cls, x: A.x, y: A.y, z: A.z, h: A.top - A.y, axis: 'x', seed: 9 });
  // two of a shape
  const two = fork.opts.slice(0, 2).map((id) => same(by(id), 'tall-thin'));
  const c2 = Land.check(T, look, F, { id: 'two', x: fork.x, y: fork.y, z: fork.z, opts: two.map((L) => L.id) }, two);
  if (c2.pairs[0].iou < 0.55 && c2.pairs[0].axes >= 2) fail('two towers alike pass as different (iou ' + f2(c2.pairs[0].iou) + ')');
  // one behind the hill: the eye sunk under the ground in front of it
  const L = by(fork.opts[0]), dx = L.x - fork.x, dz = L.z - fork.z, dl = Math.hypot(dx, dz);
  let low = null;
  for (let t = 0.2; t < 0.9 && !low; t += 0.05) { const x = fork.x + dx * t, z = fork.z + dz * t, h = T.height(x, z); if (h > 6) low = { x: x - (dx / dl) * 3, y: h - 3, z: z - (dz / dl) * 3 }; }
  if (low && Land.visible(T, low, L) >= 0.3) fail('a landmark behind the hill passes as seen');
  // lost in the mist: a far thicker mist
  const thick = Object.assign({}, look, { fog: 0.2 });
  const c3 = Land.check(T, thick, Land.fogOf(thick, T.cloud), fork, T.landmarks);
  if (c3.opts.some((o) => o.trans >= 0.25)) fail('a landmark in thick mist passes as visible');
  // and two the same seen together are one shape (IoU 1)
  if (Land.iou(Land.sil(L, fork), Land.sil(L, fork)) !== 1) fail('a shape against itself is not IoU 1');
  // a box cut on the seams keeps its volume
  const a = [-7.3, 0, 3.1, 30.2, 5, 40.6], vol = (b) => (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]), parts = Land.split(a);
  if (Math.abs(parts.reduce((s, b) => s + vol(b), 0) - vol(a)) > 1e-6 || parts.length !== 9) fail('a box cut on the seams lost volume or was cut wrong (' + parts.length + ')');
}

// ------------------------------------------------------------ the Scree's tip gantry is told from the town's three
{
  const eye = { x: 0, y: 4, z: -90 }, at = (cls, h) => Land.make({ id: cls, cls, x: 0, y: 0, z: 0, h, axis: 'x', seed: 3 }), tip = Land.sil(at('tip', 16), eye);
  for (const [cls, h] of [['tall-thin', 24], ['wide-low', 11], ['arm-horizontal', 20]]) {
    const o = Land.sil(at(cls, h), eye), u = Land.iou(tip, o), ax = Land.axes(tip, o);
    if (u >= 0.55 || ax < 2) fail('the tip gantry looks like the ' + cls + ' (iou ' + f2(u) + ', ' + ax + ' axes)');
  }
}

if (fails) { console.log(fails + ' failure(s)'); process.exit(1); }
console.log('all landmark checks pass');
