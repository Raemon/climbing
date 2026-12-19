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
  };
  // profiles: how high the ground stands for how far in from the shore it is (b: 0 at the shore, 1 at the top)
  const PROFILES = {
    // steep sides, then a broad top that rises gently to the summit
    table: (o) => (b) => (b < o.rim ? o.lift * Math.pow(b / o.rim, 0.9) : o.lift + (1 - o.lift) * Math.pow((b - o.rim) / (1 - o.rim), 1.5)),
    // easy low ground steepening all the way to a sharp top
    horn: (o) => (b) => Math.pow(b, o.p),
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
    id: 'dykes', name: 'The Dykes', gen: 3,
    guess: 4, seed: 3, blurb: 'A broad limestone hillside cut by fissures, a black dyke standing across each bench: run its shelf and keep running.',
    notes: [
      'Sea cliffs, then a broad hillside of pale limestone cut by fissures, with a black dyke standing across each bench where the way goes; then columns, slabs and a blockfield to the top.',
      'A crossing is now: dark steps up along the dyke to a level shelf over the fissure, an 8.5 m gap with turf far below, and a broad block of the same dark rock beyond and lower. Jumping alone falls in every time; running on along the wall gets over 4 times in 6 with no jump and 5 in 6 with one.',
      'Cold readers shown only the eye frames: before, none chose the wall-run; now one in three chooses it first and the other two second, all about 35% sure. None says plainly that there is a gap; the stepped shelf reads as stairs to climb, and the small holds on the dyke read as a climb.',
      'Still wrong, and the main thing: wall-running is 3 to 4% of the way and costs little to avoid. On the broad upper benches the fissures come out narrow and broken (the bench is too level for the measure they are laid by), so the way hops them, a dozen jumps in a row.',
      'A steeper hillside makes the fissures whole, but then seed 3 was left with a fissure and no crossing; that wants a crossing guaranteed on every fissure of the way first.',
      'The fastest way is 217 to 257 s on seeds 1 to 3, short of 280; climbing 41 to 51%. The steps of the shelf look built; a body a stride out from the wall does not take the run at all.',
      'Eight iterations.',
    ],
    premise: 'Pale limestone crossed by black dykes. Where a gully cuts the hill a dyke still stands across it: run its shelf, and keep running.',
    tiers: [[0, 'cistern'], [0.13, 'choir', 'aviary'], [0.47, 'galleries', 'foundry'], [0.62, 'glass'], [0.8, 'crown']],
    // (sea cliffs, then a broad hillside of limestone rising gently inland: the dyke country; then the hill proper.
    // The climb starts along a way of the grid, since the dykes stand along it.)
    W: {
      peak: 150, rad: 540, shoulder: 0, crossing: 'single', gap: 8.5, landWide: 2.75, pitTurf: true, shelfHigh: 2.25, vper: 24, vwide: 10, vlip: 10, fields: [null, 'vents', 'pillars', null, null], dykeRock: 'galleries', dykeLine: true,
      profile: (b) => (b < 0.07 ? 0.13 * Math.pow(b / 0.07, 0.9) : b < 0.5 ? 0.13 + 0.33 * ((b - 0.07) / 0.43) : 0.46 + 0.54 * Math.pow((b - 0.5) / 0.5, 1.15)),
      bearing: (T, a0, tries) => Math.round(a0 / (Math.PI / 2)) * (Math.PI / 2) + (PA.hash01(T.seed, 77 + tries) - 0.5) * (0.2 + 0.05 * tries),
    }, farHalf: 680,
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
})(typeof globalThis !== 'undefined' ? globalThis : this);
