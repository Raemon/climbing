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
      bearing: (T, a0, tries) => axis(T) + Math.PI + (a0 / TAU - 0.5) * (0.16 + 0.012 * tries), summitHalf: o.top + 120, reach: o.top + o.long + 200,
    }),
    // one side steep and near, the others long and easy: the climb goes straight up the steep side
    face: (o) => ({
      plan: (T, X, Z, lobe) => { const r = Math.hypot(X, Z) + 1e-6, c = (X * Math.cos(axis(T)) + Z * Math.sin(axis(T))) / r; return r / (lerp(o.far, o.near, smoothstep(-0.2, 0.9, c)) * lobe); },
      bearing: (T, a0) => axis(T) + (a0 / TAU - 0.5) * 0.5,
    }),
    // a horseshoe ridge round a drowned hollow, open to the sea: the crest rises all the way round from the low horn,
    // where the climb starts, to the high horn across the mouth from it (ring: the crest's radius; mouth: half the
    // mouth's angle; flat: half the width of its level top; inner, outer: how far the ground runs in and out from that; low: the low horn's share of the top)
    cirque: (o) => {
      const span = TAU - 2 * o.mouth, chord = 2 * o.ring * Math.sin(o.mouth);
      // (the plan's warp at a point: terrain_c.js base)
      const warp = (T, x, z) => { const N = T.N; return [60 * N.n2(x / 320 + 11.3, z / 320 - 4.1) + 10 * N.n2(x / 90 - 3.3, z / 90 + 1.7), 60 * N.n2(x / 320 - 7.7, z / 320 + 21.9) + 10 * N.n2(x / 90 + 8.8, z / 90 - 6.6)]; };
      // the crest's point f of the way round (0 the low horn, 1 the high one), in the world (the warp undone)
      const onCrest = (T, f) => {
        const th = axis(T) + o.mouth + (1 - f) * span, X = o.ring * Math.cos(th), Z = o.ring * Math.sin(th);
        let x = X, z = Z;
        for (let i = 0; i < 2; i++) { const w = warp(T, x, z); x = X - w[0]; z = Z - w[1]; }
        return { x, z };
      };
      // and how far round a point of the world is
      const roundOf = (T, x, z) => { const w = warp(T, x, z); let th = Math.atan2(z + w[1], x + w[0]) - axis(T); th -= TAU * Math.floor(th / TAU); return clamp(1 - (th - o.mouth) / span, 0, 1); };
      return {
        plan: (T, X, Z, lobe) => {
          let th = Math.atan2(Z, X) - axis(T);
          th -= TAU * Math.floor(th / TAU);
          const r = Math.hypot(X, Z), f = clamp(1 - (th - o.mouth) / span, 0, 1), w = lerp(o.inner, o.outer, smoothstep(-20, 20, r - o.ring)) * lerp(1, lobe, 0.5);
          let d = Math.abs(r - o.ring);
          if (th < o.mouth || th > TAU - o.mouth) { const e = axis(T) + (th < Math.PI ? o.mouth : -o.mouth); d = Math.hypot(X - o.ring * Math.cos(e), Z - o.ring * Math.sin(e)); }
          return 1 - (o.low + (1 - o.low) * Math.min(1, f / 0.93)) * Math.max(0, 1 - Math.max(0, d - o.flat) / w);
        },
        // the start: out past the low horn, on the line from the summit over the mouth to it
        bearing: (T, a0, tries) => { const A = onCrest(T, 0.02), S = T.summit; return Math.atan2(A.z - S.z, A.x - S.x) + (a0 / TAU - 0.5) * (0.06 + 0.02 * tries); },
        startFrom: (T) => { const A = onCrest(T, 0.02); return Math.hypot(A.x - T.summit.x, A.z - T.summit.z) - 6; }, reach: chord + 320, summitHalf: o.ring + 110,
        // each waymark is looked for along the crest, not on the line over the water to the summit
        aim: (T, n) => onCrest(T, Math.min(1, [0.15, 0.31, 0.47, 0.63, 0.79][n] + 0.14)),
        // and where two marks stand far apart round the rim, the way between them keeps to the crest
        wayVia: (T, pts) => {
          const out = [pts[0]];
          for (let i = 0; i + 1 < pts.length; i++) {
            const fa = roundOf(T, pts[i][0], pts[i][1]), fb = roundOf(T, pts[i + 1][0], pts[i + 1][1]), n = Math.ceil((fb - fa) / 0.17);
            for (let k = 1; k < n; k++) { const p = onCrest(T, fa + ((fb - fa) * k) / n); out.push([p.x, p.z]); }
            out.push(pts[i + 1]);
          }
          return out;
        },
      };
    },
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
  // a stretch of low steps left by a cliff low enough to kick up (KICK) or to catch and pull over (CATCH), not a climb
  const KICK = Object.assign({}, LOW, { cliff: [3.3, 3.9], moreP: 1 }), CATCH = Object.assign({}, LOW, { cliff: [2.5, 3.1], moreP: 1 });
  draft({
    id: 'spine', name: 'The Spine', gen: 2,
    premise: 'A long narrow whaleback with the summit at its far end. The climb runs the whole length of the crest through seven rocks, each bench its own, with the flanks falling to the sea either side.',
    guess: 4, seed: 1,
    notes: [
      'A ridge about 620 m long and 135 m across, climbed end to end: tors, basalt columns, limestone pavement, the rift, slabs, the blockfield.',
      'Seeds 1 to 5 all start at the far end and reach the top; the outline is plainly a whaleback and the sea is in view both sides.',
      'Alternate stretches end in a low cliff (a kick or a catch) not a climb, which brought climbing from 56% to 39 to 50% of the fastest way; walking is now 35 to 48%.',
      'Still wrong: only walking, climbing and sometimes jumping pass 8%; the fastest way takes 190 to 220 s, short of the 278 s wanted.',
      'Still wrong: the rift stretch is walked through with no wall run on the fastest way (its fissures can be got round on the crest); I did not find out why.',
      'Six iterations, not the ten asked for; the legs were looked at on seed 1 only.',
    ],
    form: ['spine', { top: 230, long: 620, short: 150, wide: 135 }], farHalf: 900,
    tiers: [[0, 'cistern'], [0.1, 'aviary'], [0.24, 'galleries'], [0.4, 'choir'], [0.55, 'foundry'], [0.7, 'glass'], [0.86, 'crown']],
    W: { peak: 175, shoulder: 0, crossing: 'single', gap: 6.5, vwide: 7, vlip: 12, fields: [null, null, 'pillars', null, 'vents', null, null], dykeRock: 'galleries', tierBands: [null, KICK, null, CATCH, null, KICK, null] },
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
    premise: 'A horseshoe ridge round a drowned hollow. You start on the low horn; the summit is the high horn, across the water: the only way is the long way round the rim.',
    guess: 5, seed: 2,
    notes: [
      'A horseshoe island round a bay: the crest rises all the way round from the low horn to the high one, about 640 m, with the bay on one hand and the open sea on the other.',
      'Every seed from 1 to 5 starts on the low horn and goes round the rim; the horseshoe is plain from above and the summit is in sight over the water from the start.',
      'Round the rim: skerries, tors, a causeway of columns across the whole crest, limestone pavement, the blockfield; two of the cliffs between are low (a kick, a catch).',
      'Climbing is 33 to 48% and jumping 10 to 12% of the fastest way, walking 37 to 46%: no fourth kind reaches 8%, and the way takes 200 to 235 s, short of the 278 s wanted.',
      'Still wrong: the high horn is a very steep cone, its inner wall nearly sheer for 150 m, which may look made; fissures (vents) laid on the level crest came out as odd rings, so the world has none and no wall run.',
      'Seven iterations, not the ten asked for; legs looked at on seed 2 only.',
    ],
    form: ['cirque', { ring: 140, mouth: 0.9, inner: 60, outer: 95, flat: 14, low: 0.1 }], farHalf: 560,
    tiers: [[0, 'cistern'], [0.13, 'aviary'], [0.33, 'galleries'], [0.55, 'choir'], [0.76, 'crown']],
    W: { peak: 185, shoulder: 0, fields: [null, null, 'pillars', null, null], tierBands: [null, KICK, null, CATCH, null] },
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
