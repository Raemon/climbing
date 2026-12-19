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
    // sea cliffs to a rim (their upper part the steeper), then a top that rises evenly, by the same little all the way in
    table2: (o) => (b) => (b < o.rim ? o.lift * Math.pow(b / o.rim, o.p || 1) : o.lift + (1 - o.lift) * ((b - o.rim) / (1 - o.rim))),
  };

  // ------------------------------------------------------------ a sheet made into a world
  function draft(s) {
    const base = PA.TerrainC.prototype.W, C = class extends PA.TerrainC {};
    const form = s.form ? FORMS[s.form[0]](s.form[1] || {}) : {}, profile = s.profile ? { profile: PROFILES[s.profile[0]](s.profile[1] || {}) } : {};
    C.prototype.W = Object.assign({}, base, form, profile, s.W, { bands: Object.assign({}, base.bands, s.W && s.W.bands) });
    if (s.tiers) { C.TIERS = s.tiers; C.prototype.shapeTiers = s.tiers; }
    if (s.farHalf) C.prototype.farHalf = s.farHalf;
    C.GEN_VERSION = 'draft-' + s.id + '-' + (s.gen || 1);
    return PA.Worlds.add({ id: s.id, name: s.name, status: s.status || 'draft', gen: C.GEN_VERSION, make: (seed, era, opts) => new C(seed, era, opts), blurb: s.blurb || s.premise, premise: s.blurb ? s.premise : undefined, seed: s.seed, guess: s.guess, notes: s.notes, sheet: s });
  }

  // The stretches a tier may be: cistern (slate ribs on the shore), galleries (basalt), aviary (gritstone tors), foundry
  // (lava), choir (limestone pavement), glass (granite slabs), crown (blockfield). Each tier: [how high it starts, as a
  // share of the summit, the stretch on the side the climb goes up, the stretch on the far side]. fields: what the near
  // side of each tier has in place of its land: 'pillars' (columns to leap between), 'vents' (fissures to cross), null.
  const LOW = { riser: [2.6, 3.9], band: [5.5, 8], tall: [8, 10] };
  // (a tier of a tableland: one broad bench, left by a step that is a catch or a kick)
  const STEP = { cliff: [4, 4.4], moreP: 0 };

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
  // (most benches a few strides deep and nearly level; now and then a broad one, with room for its land; the steps of
  // each stretch are of one kind: CATCH a lip caught from a jump, KICK one reached by a kick off the wall)
  const CATCH = { riser: [2.3, 3.1] }, KICK = { riser: [3.55, 3.85] };
  draft({
    id: 'stair', name: "The Giant's Stair", gen: 3,
    premise: 'A mountain of low steps: each one a catch or a kick off the wall, not a climb. The four cliffs between its stretches are the only long pulls.',
    W: { peak: 200, rad: 560, bands: { band: [3.3, 4.6], tall: [8, 11], tallP: 0.3, riser: [2.6, 3.9], cliff: [8, 9.5], moreP: 1 }, tierBands: [CATCH, CATCH, KICK, null, KICK] }, farHalf: 720,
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
    form: ['face', { near: 190, far: 430 }], W: { peak: 170, shoulder: 0, fields: [null, null, null, null, null], bands: { band: [8, 10.5], tall: [10.5, 13], riser: [6, 8.5] }, breaks: { every: 44, wide: 6, jit: 8, v: across } },
  });
  // ---------------------------------------------------------------- table
  // (this world's block: only its owner edits between this line and the next like it)
  draft({
    id: 'table', name: 'The Table', gen: 2,
    premise: 'Sea cliffs all round, then a broad limestone tableland cut by fissures, a black dyke across each, to a blockfield and a tor in the middle.',
    profile: ['table2', { rim: 0.3, lift: 0.76 }], farHalf: 560,
    tiers: [[0, 'cistern'], [0.1, 'galleries', 'aviary'], [0.3, 'foundry', 'aviary'], [0.52, 'glass', 'aviary'], [0.72, 'choir'], [0.82, 'galleries', 'choir'], [0.89, 'choir'], [0.95, 'crown']],
    W: {
      peak: 150, rad: 430, shoulder: 0, roll: 0.3, calm: [0.72, 0.8, 0.85], crossing: 'single', gap: 6.5, vwide: 7, vlip: 12, dykeRock: 'galleries',
      fields: [null, null, null, null, 'vents', 'pillars', 'vents', null],
      tierBands: [null, LOW, null, LOW, STEP, STEP, STEP, null],
    },
  });
  // ---------------------------------------------------------------- horn
  // (this world's block: only its owner edits between this line and the next like it)
  draft({
    id: 'horn', name: 'The Horn', gen: 3,
    premise: 'Low open country of easy steps that steepens all the way to a sharp peak: a walk in, a scramble, then the real climbing.',
    profile: ['horn', { p: 1.9 }], farHalf: 680,
    tiers: [[0, 'cistern'], [0.1, 'foundry', 'choir'], [0.26, 'galleries', 'aviary'], [0.5, 'glass'], [0.74, 'crown']],
    W: {
      peak: 175, rad: 500, shoulder: 0, fields: [null, 'vents', 'pillars', null, null],
      tierBands: [
        { band: [3.6, 5], tall: [6, 9], riser: [2.3, 3.1], cliff: [4.5, 5.5], moreP: 1 },
        { band: [3.6, 5], tall: [7, 10], riser: [2.6, 3.9], cliff: [6, 7], moreP: 1 },
        { band: [5, 7], tall: [7, 9], riser: [3.55, 3.85], cliff: [8, 9.5], moreP: 1 },
        { band: [5, 7], tall: [7, 9], riser: [3.55, 3.85], cliff: [10, 12], moreP: 1 },
        { band: [12, 16], tall: [16, 18], riser: [6, 7.5] },
      ],
    },
  });
  // ---------------------------------------------------------------- cirque
  // (this world's block: only its owner edits between this line and the next like it)
  draft({
    id: 'cirque', name: 'The Cirque', gen: 2,
    premise: 'A horseshoe of high ground round a hollow: up the outside, then the long way round the rim to the top.',
    form: ['cirque', { ring: 250, inner: 150, outer: 230, floor: 0.82, mouth: 0.12 }], W: { peak: 160, shoulder: 0 }, farHalf: 720,
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
