// drafts.js — the draft worlds: each a sheet of what it is, laid over the Fells' machinery (terrain_c.js W). Pure.
// A sheet says what kind of mountain the world is (its premise), the island's form and size, how its bands lie, and
// what each tier's ground is. Nothing in a sheet places a single rock: a fault seen in one world is mended in the
// machinery, and every world is grown again.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;
  const TAU = Math.PI * 2;
  // the way a world's island lies, drawn once per seed: an angle
  const axis = (T) => (T._ax !== undefined ? T._ax : (T._ax = PA.hash01(T.seed, 911) * TAU));
  // (X, Z) along and across that way
  const along = (T, X, Z) => X * Math.cos(axis(T)) + Z * Math.sin(axis(T)), across = (T, X, Z) => -X * Math.sin(axis(T)) + Z * Math.cos(axis(T));

  // ------------------------------------------------------------ forms: an island's plan, and where the climb starts
  const FORMS = {
    // a long back with the top near one end: the climb starts at the far end and goes the whole length of it
    spine: (o) => ({
      plan: (T, X, Z, lobe) => { const u = along(T, X, Z) - o.top, v = across(T, X, Z); return Math.hypot(u < 0 ? u / o.long : u / o.short, v / o.wide) / lobe; },
      bearing: (T, a0, tries) => axis(T) + Math.PI + (a0 / TAU - 0.5) * (0.3 + 0.06 * tries), summitHalf: o.top + 120, reach: o.top + o.long + 200,
    }),
    // one side steep and near, the others long and easy: the climb goes straight up the steep side
    face: (o) => ({
      plan: (T, X, Z, lobe) => { const r = Math.hypot(X, Z) + 1e-6, c = (X * Math.cos(axis(T)) + Z * Math.sin(axis(T))) / r; return r / (lerp(o.far, o.near, smoothstep(-0.2, 0.9, c)) * lobe); },
      bearing: (T, a0) => axis(T) + (a0 / TAU - 0.5) * 0.5,
    }),
    // a crescent of high ground round a hollow open to the sea: in by the mouth, over the floor, up the headwall
    cirque: (o) => ({
      plan: (T, X, Z, lobe) => {
        const r = Math.hypot(X, Z) + 1e-6, a = Math.atan2(Z, X) - axis(T), c = Math.cos(a);
        // (how far round from the mouth, 0 in it to 1 at the back; the crest stands o.ring out from the middle)
        const round = smoothstep(o.mouth, o.mouth + 0.45, 1 - c), d = r - o.ring;
        const crest = d < 0 ? Math.min(-d / o.inner, o.floor) : d / o.outer;
        return lerp(Math.max(0.9, r / (o.ring + o.outer)), crest, round) / lerp(1, lobe, 0.5);
      },
      bearing: (T, a0) => axis(T) + (a0 / TAU - 0.5) * 0.25, summitHalf: o.ring + 80, reach: o.ring * 2 + o.outer + 200,
    }),
    // a ring of high ground all the way round a hollow, and a cone standing in the middle of it higher than the ring
    caldera: (o) => ({
      plan: (T, X, Z, lobe) => {
        const r = Math.hypot(X, Z), d = r - o.ring * lerp(1, lobe, 0.4);
        const rim = d < 0 ? Math.max(o.floor, o.rimH * (1 + d / o.inner)) : o.rimH * (1 - d / o.outer);
        return 1 - Math.max(rim, 1 - r / o.cone, r < o.ring ? o.floor + o.apron * (1 - r / o.ring) : 0);
      },
      summitHalf: 100, reach: o.ring + o.outer + 250,
    }),
  };
  // profiles: how high the ground stands for how far in from the shore it is (b: 0 at the shore, 1 at the top)
  const PROFILES = {
    // steep sides, then a broad top that rises gently to the summit
    table: (o) => (b) => (b < o.rim ? o.lift * Math.pow(b / o.rim, 0.9) : o.lift + (1 - o.lift) * Math.pow((b - o.rim) / (1 - o.rim), 1.5)),
    // easy low ground steepening all the way to a sharp top
    horn: (o) => (b) => Math.pow(b, o.p),
    // a few great steps: each a broad terrace rising a little, then a wall; the last a low dome
    steps: (o) => (b) => { const q = Math.min(b, 0.9999) * o.n, k = Math.floor(q), f = q - k; return (k + (k === o.n - 1 ? o.dome * f : o.rise * f + (1 - o.rise) * smoothstep(o.wall, 1, f))) / (o.n - 1 + o.dome); },
    // a tableland with one gorge cut into it from the shore to a headwall under the top: its floor rises from the sea to
    // o.head (a share of the top) over o.len, o.w wide at the bottom, the walls standing back o.lean more at the brink
    gorge: (o) => (b, T, X, Z) => {
      // (the gorge lies along the grid, one of four ways, so that walls across it can be run along)
      if (T._ax === undefined) T._ax = Math.floor(PA.hash01(T.seed, 911) * 4) * (Math.PI / 2);
      const u = along(T, X, Z), a = across(T, X, Z), v = Math.abs(a - (o.wind || 0) * Math.sin(u / o.wave)), q = (u - o.at) / o.len;
      // (the tableland, with a knoll over the gorge's head for its top; the gorge opening to a cove at its mouth)
      const tab = (b < o.rim ? o.lift * Math.pow(b / o.rim, 0.9) : o.lift + (1 - o.lift) * Math.pow((b - o.rim) / (1 - o.rim), 1.5) * 0.55) + 0.45 * (1 - o.lift) * Math.exp(-((u - o.at + 60) * (u - o.at + 60) + a * a) / 5000) * smoothstep(o.rim, o.rim * 2, b);
      const w = o.w + o.flare * smoothstep(0.7, 1, q), g = (1 - smoothstep(w, w + o.lean, v)) * smoothstep(o.at - 14, o.at + 6, u), floor = Math.min(tab, o.head * clamp(1 - q, 0, 1));
      return lerp(tab, floor, g);
    },
  };

  // ------------------------------------------------------------ a sheet made into a world
  function draft(s) {
    const base = PA.TerrainC.prototype.W, C = class extends PA.TerrainC {};
    const form = s.form ? FORMS[s.form[0]](s.form[1] || {}) : {}, profile = s.profile ? { profile: PROFILES[s.profile[0]](s.profile[1] || {}) } : {};
    C.prototype.W = Object.assign({}, base, form, profile, s.W, { bands: Object.assign({}, base.bands, s.W && s.W.bands) });
    if (s.tiers) { C.TIERS = s.tiers; C.prototype.shapeTiers = s.tiers; }
    if (s.farHalf) C.prototype.farHalf = s.farHalf;
    C.GEN_VERSION = 'draft-' + s.id + '-' + (s.gen || 1);
    return PA.Worlds.add({ id: s.id, name: s.name, status: s.status || 'draft', gen: C.GEN_VERSION, make: (seed, era, opts) => new C(seed, era, opts), blurb: s.blurb, premise: s.premise, guess: s.guess, notes: s.notes, sheet: s });
  }

  // The stretches a tier may be: cistern (slate ribs on the shore), galleries (basalt), aviary (gritstone tors), foundry
  // (lava), choir (limestone pavement), glass (granite slabs), crown (blockfield). Each tier: [how high it starts, as a
  // share of the summit, the stretch on the side the climb goes up, the stretch on the far side]. fields: what the near
  // side of each tier has in place of its land: 'pillars' (columns to leap between), 'vents' (fissures to cross), null.
  const LOW = { riser: [2.6, 3.9], band: [5.5, 8], tall: [8, 10] };

  // ---------------------------------------------------------------- dykes
  // (this world's block: only its owner edits between this line and the next like it)
  draft({
    id: 'dykes', name: 'The Dykes', gen: 2,
    premise: 'Pale limestone crossed by black dykes. Where a gully cuts the hill a dyke still stands across it: run its shelf, and keep running.',
    tiers: [[0, 'cistern'], [0.13, 'choir', 'aviary'], [0.33, 'galleries', 'foundry'], [0.55, 'glass'], [0.76, 'crown']],
    W: { peak: 150, rad: 430, crossing: 'single', gap: 6.5, vwide: 7, vlip: 12, fields: [null, 'vents', 'pillars', null, null], dykeRock: 'galleries' }, farHalf: 560,
  });
  // ---------------------------------------------------------------- stair
  // (this world's block: only its owner edits between this line and the next like it)
  draft({
    id: 'stair', name: "The Giant's Stair", gen: 2,
    premise: 'A mountain of low steps: each one a catch or a kick off the wall, not a climb. The four cliffs between its stretches are the only long pulls.',
    W: { bands: LOW },
  });
  // ---------------------------------------------------------------- spine
  // (this world's block: only its owner edits between this line and the next like it)
  draft({
    id: 'spine', name: 'The Spine', gen: 2,
    premise: 'A long whaleback with the summit at its far end: the climb runs the whole length of the ridge, tors first, then limestone and its dykes.',
    form: ['spine', { top: 230, long: 620, short: 200, wide: 230 }], farHalf: 900,
    tiers: [[0, 'cistern'], [0.13, 'aviary', 'galleries'], [0.33, 'choir', 'foundry'], [0.55, 'glass'], [0.76, 'crown']],
    W: { peak: 150, shoulder: 0, crossing: 'single', gap: 6.5, vwide: 7, vlip: 12, fields: [null, null, 'vents', null, null], dykeRock: 'galleries' },
  });
  // ---------------------------------------------------------------- wall
  // (this world's block: only its owner edits between this line and the next like it)
  draft({
    id: 'wall', name: 'The Wall', gen: 2,
    premise: 'One side of the mountain is a great face, cliff on cliff with ledges between: the climb goes straight up it. Climbing all the way.',
    form: ['face', { near: 190, far: 430 }], W: { peak: 170, shoulder: 0, fields: [null, null, null, null, null], bands: { band: [8, 10.5], tall: [10.5, 13], riser: [6, 8.5] } },
  });
  // ---------------------------------------------------------------- table
  // (this world's block: only its owner edits between this line and the next like it)
  draft({
    id: 'table', name: 'The Table', gen: 2,
    premise: 'Sea cliffs all round, then a broad limestone tableland cut by fissures, a black dyke across each, to a blockfield and a tor in the middle.',
    profile: ['table', { rim: 0.3, lift: 0.78 }], farHalf: 560,
    tiers: [[0, 'cistern'], [0.2, 'galleries', 'aviary'], [0.5, 'foundry', 'aviary'], [0.79, 'choir'], [0.9, 'crown']],
    W: { peak: 150, rad: 430, shoulder: 0, crossing: 'single', gap: 6.5, vwide: 7, vlip: 12, fields: [null, null, null, 'vents', null], dykeRock: 'galleries' },
  });
  // ---------------------------------------------------------------- horn
  // (this world's block: only its owner edits between this line and the next like it)
  draft({
    id: 'horn', name: 'The Horn', gen: 2,
    premise: 'Low open country of easy steps that steepens all the way to a sharp peak: a walk in, a scramble, then the real climbing.',
    profile: ['horn', { p: 1.9 }], farHalf: 560,
    W: { peak: 190, rad: 420, shoulder: 0, tierBands: [LOW, LOW, null, null, { riser: [7, 9], band: [10, 13] }] },
  });
  // ---------------------------------------------------------------- cirque
  // (this world's block: only its owner edits between this line and the next like it)
  draft({
    id: 'cirque', name: 'The Cirque', gen: 2,
    premise: 'A horseshoe of high ground round a hollow: up the outside, then the long way round the rim to the top.',
    form: ['cirque', { ring: 250, inner: 150, outer: 230, floor: 0.82, mouth: 0.12 }], W: { peak: 160, shoulder: 0 }, farHalf: 720,
  });
  // (risers a catch high, so a tier's only climb is its cliff, and that short enough to drop down)
  const CATCH = { riser: [2, 2.9], band: [7, 10], tall: [10, 12], cliff: [8, 9.3], moreP: 0.5 };
  // (a tier of fissures: its risers tall enough that a fissure's crossing is laid, terrain_c.js crossingAt)
  const RIFT = { riser: [4.1, 4.7], band: [9, 12], tall: [12, 14] };
  // ---------------------------------------------------------------- caldera
  draft({
    id: 'caldera', name: 'The Caldera', seed: 2, guess: 5, blurb: 'Over the rim, down into the crater, up the cone.',
    premise: 'A ring of high ground all the way round a sunken floor, and a cone standing in the middle of it. Up the outside, down into the crater, over its ring fissures by their dykes, and up the cone.',
    notes: [
      'From the shore it is a long low wall with a peak behind it; from the rim the cone stands across a floor of fissures, so the way on is plain.',
      'The only draft whose way goes down: about 30 m off the rim, by drops and one cliff short enough to survive.',
      'Seeds 1, 2 and 3 reach the top in 260, 275 and 241 s (the Fells: about 185): close to half as long again, not quite there.',
      'Climbing is 37 to 42% of the time, walking 35 to 38%, jumping 15 to 18%; no fourth kind of move reaches 8%.',
      'The crater floor is three hundred metres of ring fissures: on seed 2 doing without the leaps costs 130 s. But the fastest way leaps them at narrows more often than it runs a dyke (wall-running is 1 to 3%).',
      'The cone is the dull part: ring on ring of low cliff, the same from foot to top.',
      'About twelve rounds of change, read from cards, sheets, a crossing and the legs at eye level. The island is broad (over a kilometre): not yet tried in the game itself.',
    ],
    form: ['caldera', { ring: 460, inner: 70, outer: 300, rimH: 0.55, floor: 0.22, apron: 0.08, cone: 185 }], farHalf: 960,
    tiers: [[0, 'cistern'], [0.05, 'galleries'], [0.125, 'foundry'], [0.3, 'glass'], [0.65, 'crown']],
    W: { peak: 112, reach: 1200, shoulder: 0, whole: true, dip: 0, crossing: 'single', gap: 6.5, vwide: 7, vlip: 12, fields: [null, 'pillars', 'vents', null, null], dykeRock: 'galleries', bands: CATCH, tierBands: [null, null, RIFT, LOW, { riser: [5, 7] }] },
  });
  // ---------------------------------------------------------------- steps
  draft({
    id: 'steps', name: 'The Steps', seed: 1, guess: 3, blurb: 'Three great walls and a broad terrace on each.',
    premise: 'Three walls, one inside the other, with a broad terrace on top of each: limestone cut by fissures with a dyke across each on the first, lava fissures crossed fin to fin on the second, a dome of columns on the third.',
    notes: [
      'The outline is its own: three dark rings of cliff, each wall seen whole from the terrace below it. But the island is so broad now that from the shore it lies low.',
      'Each terrace asks for something the last did not: the one-wall run is met first, where a miss is a six-metre drop, and the two-fin crossing after it.',
      'Seeds 1, 2 and 3 reach the top in 229, 219 and 212 s (the Fells: about 185): longer, not half as long again.',
      'Climbing is 28 to 46% of the time, walking 38 to 53%, jumping 13 to 14%. The four walls are plain climbs of about ten metres.',
      'On seed 1 doing without the leaps over the fissures costs 162 s, but the fastest way leaps them at narrows and hardly runs a wall (1%).',
      'The shore terrace and the dome are long walks with little to do: 24 to 29 s without a change.',
      'Eleven rounds of change. The weakest of the three: a table with two more rims.',
    ],
    profile: ['steps', { n: 4, rise: 0.45, wall: 0.9, dome: 0.4 }], farHalf: 1040,
    tiers: [[0, 'cistern'], [0.21, 'choir'], [0.505, 'foundry'], [0.8, 'galleries'], [0.94, 'crown']],
    W: { peak: 88, rad: 860, reach: 1200, shoulder: 0, whole: true, dip: 0, crossing: [null, 'single', 'double', null, null], gap: 6.5, vwide: 8, vlip: 12, dykeRock: 'galleries', fields: [null, 'vents', 'vents', 'pillars', null], bands: { riser: [2, 2.9], band: [5.5, 8], tall: [8, 10], cliff: [9.6, 11], moreP: 0 }, tierBands: [null, RIFT, RIFT, null, null] },
  });
  // ---------------------------------------------------------------- gorge
  // (a stream bed: short level reaches, a catch up between each two)
  const POOLS = { band: [3.6, 5], tall: [5, 6.5], riser: [2.7, 3.1] };
  // (where the gorge lies: its middle line at u along the island's way; and the island's plan is laid over ground
  // that is warped (terrain_c.js base), so a place on the plan is found on the ground by undoing that)
  const GORGE = { rim: 0.08, lift: 0.62, at: 60, len: 560, head: 0.5, w: 14, lean: 22, flare: 40, wind: 40, wave: 70 };
  const gorgeMid = (u) => GORGE.wind * Math.sin(u / GORGE.wave);
  const warped = (T, x, z) => { const N = T.N; return [x + 60 * N.n2(x / 320 + 11.3, z / 320 - 4.1) + 10 * N.n2(x / 90 - 3.3, z / 90 + 1.7), z + 60 * N.n2(x / 320 - 7.7, z / 320 + 21.9) + 10 * N.n2(x / 90 + 8.8, z / 90 - 6.6)]; };
  const onGround = (T, X, Z) => { let x = X, z = Z; for (let k = 0; k < 8; k++) { const w = warped(T, x, z); x += X - w[0]; z += Z - w[1]; } return [x, z]; };
  draft({
    id: 'gorge', name: 'The Gorge', seed: 2, guess: 4, blurb: 'In by the cove and up the gorge to its headwall.',
    premise: 'A tableland with sea cliffs all round and one gorge cut into it. The climb starts in the cove at its mouth and goes up its floor between the walls, over black columns and then red ones, to the headwall under the top.',
    notes: [
      'The gorge shows from the start: a notch in the cliffs with a cove in it, and at eye level its two walls lead the way all the way up.',
      'The way is laid along the gorge, not across it: the marks stand on its floor (a new sheet option), and the fastest way goes up it for most of its length (on seed 1 it climbs out early onto the tableland).',
      'Seeds 1, 2 and 3 reach the top in 230, 226 and 208 s (the Fells: about 185): longer, not half as long again.',
      'Walking is 43 to 44% of the time and climbing 41 to 47% (over the mark on seed 1); jumping only 7 to 9%. The upper floor is too easy: long level reaches, 27 s of walking without a change.',
      'Nothing here is done nowhere else. Fissures on the floor would not take a crossing (the gorge is too narrow for one), so there is no wall-running at all.',
      'Only two or three marks are found, where five are looked for.',
      'About twelve rounds of change, most of them spent getting the start into the cove and the marks onto the floor on every seed.',
    ],
    profile: ['gorge', GORGE], farHalf: 800,
    tiers: [[0, 'cistern'], [0.09, 'galleries'], [0.24, 'foundry'], [0.45, 'choir'], [0.8, 'crown']],
    W: { peak: 125, rad: 620, reach: 1000, shoulder: 0, whole: true, dip: 0,
      // the climb starts in the gorge's mouth, and the marks stand on its floor or above its head
      bearing: (T, a0, tries) => {
        const c = Math.cos(axis(T)), s = Math.sin(axis(T));
        let p = null;
        for (let u = GORGE.at + GORGE.len + 250; u > GORGE.at; u -= 4) { const v = gorgeMid(u); p = onGround(T, u * c - v * s, u * s + v * c); if (T.height(p[0], p[1]) > 2.6) break; }
        return Math.atan2(p[1] - T.summit.z, p[0] - T.summit.x) + (a0 / TAU - 0.5) * 0.004 * tries;
      },
      markOk: (T, x, z) => { const w = warped(T, x, z), u = along(T, w[0], w[1]); return u < GORGE.at - 10 || Math.abs(across(T, w[0], w[1]) - gorgeMid(u)) < GORGE.w + 8; },
      fields: [null, 'pillars', 'pillars', null, null], bands: Object.assign({}, CATCH, { cliff: [9.5, 11] }), tierBands: [null, POOLS, POOLS, null, null] },
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
