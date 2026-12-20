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

  // (the Wall's: the nearest way of the grid to that angle, and how far across it a point lies)
  const square = (T) => Math.round(axis(T) / (TAU / 4)) * (TAU / 4), wallV = (T, X, Z) => -X * Math.sin(square(T)) + Z * Math.cos(square(T));
  // ------------------------------------------------------------ forms: an island's plan, and where the climb starts
  const FORMS = {
    // a long back with the top near one end: the climb starts at the far end and goes the whole length of it
    spine: (o) => ({
      plan: (T, X, Z, lobe) => { const u = along(T, X, Z) - o.top, v = across(T, X, Z); return Math.hypot(u < 0 ? u / o.long : u / o.short, v / (o.wide * lerp(1, lobe, 0.6))); },
      bearing: (T, a0, tries) => axis(T) + Math.PI + (a0 / TAU - 0.5) * (0.16 + 0.012 * tries), summitHalf: o.top + 120, reach: o.top + o.long + 200,
    }),
    // one side steep and near, the others long and easy: the climb goes straight up the steep side
    face: (o) => ({
      // (the face looks along the grid, and its front is nearly straight: so its cliffs run along the grid for a long
      // way either side of the climb, and a body can run along them)
      plan: (T, X, Z, lobe) => { const u = X * Math.cos(square(T)) + Z * Math.sin(square(T)), v = wallV(T, X, Z) / o.wide; return (u > 0 ? Math.pow(Math.pow(u / o.near, 4) + v * v * v * v, 0.25) : Math.hypot(u / o.far, v)) / lobe; },
      bearing: (T, a0) => square(T) + (a0 / TAU - 0.5) * 0.3,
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
          // (past the shore the sea floor goes on down, so nothing stands out of the water far from the island)
          const out = Math.max(0, d - o.flat) / w;
          return out > 1 ? 1 + (out - 1) * w / 60 : 1 - (o.low + (1 - o.low) * Math.min(1, f / 0.93)) * (1 - out);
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
  // The Fells' lobed outline, but rounder toward the middle (by o.round, shares of o.rad: all lobes outside, none inside), so
  // what lies in rings on a tableland lies in plain arcs. And the climb starts due north, south, east or west of the top, or
  // nearly, so the way up runs along the grid and what lies across it (a dyke over a fissure) is met square.
  FORMS.compass = (o) => ({
    plan: (T, X, Z, lobe) => { const r = Math.hypot(X, Z) + 1e-6; return r / (o.rad * lerp(1, lobe, smoothstep(o.round[0], o.round[1], r / o.rad))); },
    // (o.longest: of the four, the one where the sea is furthest from the top is tried first, so the run is as long as the island allows)
    bearing: (T, a0, tries) => {
      let q = Math.round(a0 / (TAU / 4));
      if (o.longest) {
        const S = T.summit, far = (k) => { let d = 40; while (d < (o.reach || 600) && T.height(S.x + Math.cos(k * TAU / 4) * d, S.z + Math.sin(k * TAU / 4) * d) > 1.2) d += 8; return d; };
        const D = T._tbDirs || (T._tbDirs = [0, 1, 2, 3].sort((a, b) => far(b) - far(a)));
        q = D[Math.min(3, tries >> 2)];
      }
      return q * (TAU / 4) + ((a0 * 7) % 1 - 0.5) * Math.min(0.5, 0.16 + 0.02 * tries);
    }, reach: o.reach || 600,
  });
  // profiles: how high the ground stands for how far in from the shore it is (b: 0 at the shore, 1 at the top)
  const PROFILES = {
    // steep sides, then a broad top that rises gently to the summit
    table: (o) => (b) => (b < o.rim ? o.lift * Math.pow(b / o.rim, 0.9) : o.lift + (1 - o.lift) * Math.pow((b - o.rim) / (1 - o.rim), 1.5)),
    // easy low ground steepening all the way to a sharp top
    horn: (o) => (b) => Math.pow(b, o.p),
    // by points [how far in, how high], straight between them: a beach, a shore platform, sea cliffs, an even top
    table3: (o) => (b) => { const P = o.pts; let i = 1; while (i < P.length - 1 && b > P[i][0]) i++; return lerp(P[i - 1][1], P[i][1], clamp((b - P[i - 1][0]) / (P[i][0] - P[i - 1][0]), 0, 1)); },
    // sea cliffs to a rim (their upper part the steeper), then a top that rises evenly, by the same little all the way in
    table2: (o) => (b) => (b < o.rim ? o.lift * Math.pow(b / o.rim, o.p || 1) : o.lift + (1 - o.lift) * ((b - o.rim) / (1 - o.rim))),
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
    return PA.Worlds.add({ id: s.id, name: s.name, status: s.status || 'draft', gen: C.GEN_VERSION, make: (seed, era, opts) => new C(seed, era, opts), blurb: s.blurb || s.premise, premise: s.blurb ? s.premise : undefined, seed: s.seed, guess: s.guess, notes: s.notes, sheet: s });
  }

  // The stretches a tier may be: cistern (slate ribs on the shore), galleries (basalt), aviary (gritstone tors), foundry
  // (lava), choir (limestone pavement), glass (granite slabs), crown (blockfield). Each tier: [how high it starts, as a
  // share of the summit, the stretch on the side the climb goes up, the stretch on the far side]. fields: what the near
  // side of each tier has in place of its land: 'pillars' (columns to leap between), 'vents' (fissures to cross), null.
  const LOW = { riser: [2.6, 3.9], band: [5.5, 8], tall: [8, 10] };
  // (a tier of a tableland: one broad bench, left by a step that is a catch or a kick)
  // (a tier of steps each a kick off the wall or a catch, its own cliff short)
  const KICKS = { riser: [3.2, 3.9], band: [6, 8], tall: [8, 10], cliff: [6, 7], moreP: 1 };
  const STEP = { cliff: [4, 4.4], moreP: 0 };

  // ---------------------------------------------------------------- dykes
  // (this world's block, in a scope of its own: only its owner edits between this line and the next like it)
  {
  draft({
    id: 'dykes', name: 'The Dykes', gen: 3,
    guess: 4, seed: 3, blurb: 'A broad limestone hillside cut by fissures, a black dyke standing across each bench: run its shelf and keep running.',
    notes: [
      'Sea cliffs, then a broad hillside of pale limestone cut by fissures that run straight across the climb, with a black dyke standing across each where the way goes; then columns, slabs and a blockfield to the top.',
      'A crossing: a level shelf of dark rock along the dyke, a 7.5 m gap with turf far below, and a broad block of the same rock beyond and lower. The fissures are now laid by the grid (ventsGrid), since on level benches the old measure broke them into hops.',
      'The move a body will try, driven with the physics: off the shelf with W held, a jump pressed anywhere from 2 m early to the edge, straight or 10 or 20 degrees either way, gets over 16 of 16 (seeds 1 and 3); running on with no jump at all 16 of 16; a jump out on the turf away from the dyke 0 of 16; with W let go at the jump none (measured before the last change: 0 of 24). No fall kills (deepest 7.8 m).',
      'Cold readers shown only the eye frames still do not name the wall-run first: the last three all said run forward and climb the steps beyond, two with the wall-run second. They see the drop now; the small holds on the dyke still read as a climb. Running forward is what gets over.',
      'The fastest way: 239, 218, 225 s on seeds 1 to 3, short of 280; climbing 38, 46, 36%; wall-running 5, 5, 9% (it was 2 to 4%). By the board the wall-run costs 33 s to avoid on seed 3; on seeds 1 and 2 it is not forced.',
      'Still wrong: no crossing is yet certain on every fissure of the way; a body a stride out from the wall on the shelf does not take the run; the shelf is a block got onto by a catch; the pit beside a crossing is squared; a fissure can be walked round where it meets a riser.',
      'Thirteen iterations.',
    ],
    premise: 'Pale limestone crossed by black dykes. Where a gully cuts the hill a dyke still stands across it: run its shelf, and keep running.',
    tiers: [[0, 'cistern'], [0.13, 'choir', 'aviary'], [0.47, 'galleries', 'foundry'], [0.62, 'glass'], [0.8, 'crown']],
    // (sea cliffs, then a broad hillside of limestone rising gently inland: the dyke country; then the hill proper.
    // The climb starts along a way of the grid, since the dykes stand along it.)
    W: {
      peak: 150, rad: 540, shoulder: 0, crossing: 'single', gap: 7.5, dykeLand: 2.75, dykePitTurf: true, dykeShelf: 1.75, dykePer: 24, vwide: 10, vlip: 10, fields: [null, 'vents', 'pillars', null, null], dykeRock: 'galleries', dykeLine: true, ventsGrid: true,
      // (the Table's fourth round: the shelf pinches out along the wall, so there is no lip to stop at)
      dykeBlank: true, dykeTaper: 3.5, dykeTongue: 1.5, dykeVein: 'glass',
      profile: (b) => (b < 0.07 ? 0.13 * Math.pow(b / 0.07, 0.9) : b < 0.5 ? 0.13 + 0.33 * ((b - 0.07) / 0.43) : 0.46 + 0.54 * Math.pow((b - 0.5) / 0.5, 1.15)),
      bearing: (T, a0, tries) => Math.round(a0 / (Math.PI / 2)) * (Math.PI / 2) + (PA.hash01(T.seed, 77 + tries) - 0.5) * (0.2 + 0.05 * tries),
    }, farHalf: 680,
  });
  }
  // ---------------------------------------------------------------- stair
  // (this world's block, in a scope of its own: only its owner edits between this line and the next like it)
  {
  // (most benches a few strides deep and nearly level; now and then a broad one, with room for its land; the steps of
  // each stretch are of one kind: CATCH a lip caught from a jump, KICK one reached by a kick off the wall)
  // (a riser stands a quarter to half a metre lower than asked once its lip is rounded)
  const CATCH = { riser: [2.3, 3], band: [3.1, 3.7] }, KICK = { riser: [3.95, 4.15], band: [4.2, 4.8] };
  draft({
    id: 'stair', name: "The Giant's Stair", gen: 4,
    premise: 'A mountain of low steps, each a catch or a kick off the wall, broken by two belts of fissures that are crossed by running along a black dyke.',
    blurb: 'Low steps to catch and kick up, and two belts of fissures to run the dykes across.', guess: 5, seed: 3,
    notes: [
      "THIS WORLD IS SEED 3'S. Its three seeds are three different worlds, and only seed 3 is the one meant: on seed 1 the way runs aslant the grid the dykes stand along, meets no crossing with a level run-up, and has no wall-run at all.",
      "Six stretches, no two neighbours alike: the shore; a belt of fissures, a black dyke across each (wall-runs, from about 20 m up, 22 s in, over falls that do not kill); a flight of catches among the tors; kicks among the columns; a second belt of fissures; a last steep flight of kicks two strides apart. Three 8 to 10 m cliffs are the only long pulls.",
      "Seed 3: 269 s; walking 34%, kicks 32, climbing 13, jumps 12, wall-running 4, catches 3; no deadly miss; fifths climb+wallrun, jump+spring, spring+climb, spring+climb, spring. Seed 2: 237 s, kicks 32%, climbing 5, wall-running 3, spring leads four fifths. Seed 1: 352 s, climbing 40% (in and out of the fissures by hand), first spring at 154 s.",
      "Driven with the game's physics (drive_way.js: every crossing on the fastest way, run on, jump at the shelf's end, jump early): seed 2 passes 5 of 5 and seed 3 passes 7 of 7 every way; seed 1 has none to pass. A plain jump away from the dyke never gets over; the deepest fall is 6.3 m.",
      "That is clean because a one-wall crossing is now made only where the six metres of its run-up lie in the field and level with the near side (machinery, every world): it leaves dykes out, it does not mend them. Seed 3 had 11 crossings before it and 7 after. What stood on the lost run-ups was not found.",
      "Wrong: under 280 s on seeds 2 and 3; the wall-run is forced on no seed; the last flight is about twenty-five kicks in a row, and a catch and a kick are the same keys, so the upper half is one move; from above the belts are rows of parallel ribs and squared pits, which may look built; bait on the line 9, 15, 17 places.",
      "Not done: making the first belt certain on every seed (asked for, not had in the time); no cold read of the new stair or its first crossing (two earlier reads failed: readers could not tell a kick wall from a cliff). Tried and undone: a flatter first belt, belt tiers wider or lower than their shelves, a 7.5 m gap (forced on seed 3 but fewer, harder crossings).",
      "Nineteen iterations. Machinery touched over the rounds: landRoom, crevasses (sheet options, default off) and the run-up rule for one-wall crossings; the Fells' fingerprints are unchanged.",
    ],
    // (up from the shore: a broad belt of fissures, a black dyke across each; a flight of catches among the tors; kicks
    // among the columns; a second belt of fissures; a last flight of kicks set two strides apart. Each belt is a shelf in
    // the island's profile, and the climb starts along a way of the grid, since the dykes stand along it.)
    tiers: [[0, 'cistern'], [0.05, 'foundry'], [0.13, 'aviary'], [0.36, 'galleries'], [0.58, 'foundry'], [0.65, 'glass']],
    W: {
      peak: 262, rad: 620, shoulder: 0, whole: true, fields: [null, 'vents', null, 'pillars', 'vents', null], landRoom: [1.5, 2.25], crevasses: false,
      crossing: 'single', gap: 5.5, dykeLand: 2.75, dykePitTurf: true, dykeShelf: 1.75, dykePer: 17, vwide: 8, vlip: 10, dykeRock: 'galleries', dykeLine: true, ventsGrid: true,
      // (the Table's fourth round: the shelf pinches out along the wall, so there is no lip to stop at)
      dykeBlank: true, dykeTaper: 3.5, dykeTongue: 1.5, dykeVein: 'glass',
      profile: (b) => (b < 0.06 ? 0.05 * (b / 0.06) : b < 0.26 ? 0.05 + 0.08 * ((b - 0.06) / 0.2) : b < 0.62 ? 0.13 + 0.45 * ((b - 0.26) / 0.36) : b < 0.78 ? 0.58 + 0.07 * ((b - 0.62) / 0.16) : 0.65 + 0.35 * ((b - 0.78) / 0.22)),
      bearing: (T, a0, tries) => Math.round(a0 / (Math.PI / 2)) * (Math.PI / 2) + (PA.hash01(T.seed, 77 + tries) - 0.5) * (0.2 + 0.05 * tries),
      bands: { band: [4.1, 4.7], tall: [7, 10], tallP: 0.1, riser: [2.6, 4.05], cliff: [7.5, 8.5], moreP: 1 },
      tierBands: [
        { moreP: 0, cliff: [2.6, 3.1] },
        { moreP: 0, cliff: [7.5, 8.5] },
        Object.assign({ cliff: [2.6, 3.1] }, CATCH),
        Object.assign({ cliff: [9, 10] }, KICK),
        { moreP: 0, cliff: [3.9, 4.1] },
        KICK,
      ],
    }, farHalf: 760,
  });
  }
  // ---------------------------------------------------------------- spine
  // (this world's block, in a scope of its own: only its owner edits between this line and the next like it)
  {
  // a stretch of low steps left by a cliff low enough to kick up (KICK) or to catch and pull over (CATCH), not a climb
  // a stretch that is a run of low steps all the way up, each a catch and pull over (CATCH) or a kick off the wall (KICK), its cliff no taller
  const CATCH = { band: [3.4, 4.6], tall: [5, 6], riser: [2.5, 3.1], cliff: [2.6, 3.1], moreP: 1 }, KICK = { band: [4.4, 5.6], tall: [6, 7], riser: [3.4, 3.9], cliff: [3.4, 3.9], moreP: 1 };
  draft({
    id: 'spine', name: 'The Spine', gen: 2,
    premise: 'A long narrow whaleback with the summit at its far end. The climb runs the whole length of the crest through seven rocks, each bench its own, with the flanks falling to the sea either side.',
    guess: 4, seed: 1,
    notes: [
      'A ridge about 135 m across and 500 to 650 m long, 240 m high, climbed end to end: tors, basalt columns, limestone pavement, the rift, slabs, the blockfield.',
      'Its own move is the kick: the tors, the pavement and the slabs are each a run of low scarps across the crest, every one a kick off the wall; from the eye they read as natural steps of rock, not a stair.',
      'The mix over seeds 1 to 3: climbing 38%, kicking 11%, jumping 6%, walking 40%; 17 apart from the Fells and 15 from the Cirque. The way takes 199 to 264 s.',
      'The board: summit reached, no spell over 30 s, kicks 9 to 12 times with a safe first miss; fails on length (1.0 to 1.4 times the Fells), on four kinds at 8% (two at best), on bait (4 to 15 on the line), and seed 1 is 48% climbing.',
      'Still wrong: a kick is not forced (6 to 8 s to avoid); no wall run on the way; seed 3 has a deadly jump on the shore 2% in.',
      'Twelve iterations; eye-level frames read on seed 3 for the first two legs only.',
    ],
    form: ['spine', { top: 230, long: 680, short: 150, wide: 135 }], farHalf: 900,
    tiers: [[0, 'cistern'], [0.06, 'aviary'], [0.27, 'galleries'], [0.4, 'choir'], [0.61, 'foundry'], [0.72, 'glass'], [0.89, 'crown']],
    W: { peak: 240, shoulder: 0, crossing: 'single', gap: 6.5, vwide: 7, vlip: 12, fields: [null, null, 'pillars', null, 'vents', null, null], dykeRock: 'galleries', tierBands: [null, KICK, { cliff: [7, 8], tallP: 0 }, KICK, { tallP: 0 }, KICK, null] },
  });
  }
  // ---------------------------------------------------------------- wall
  // (this world's block, in a scope of its own: only its owner edits between this line and the next like it)
  {
  draft({
    id: 'wall', name: 'The Wall', gen: 3, guess: 4, seed: 1,
    blurb: 'A great face of blank cliffs and ledges: link the breaks.',
    premise: 'One side of the mountain is a great face, cliff on cliff with ledges between. The cliffs are blank but for a break here and there: top out, read the cliff above, and go along the ledge to the next break.',
    notes: [
      'A straight-fronted face that looks along the grid: about a dozen cliffs, each with no hold on it but in breaks 6 m wide every 56 m, the breaks of each cliff set half way between those of the one below, so the way zigzags from ledge to ledge.',
      'What works: the breaks show from a ledge as patches of pocketed rock on a smooth cliff, the way is about 400 m where it was 380 m going straight up, and the cliffs of the first two stretches are under a killing fall (but the board still finds a deadly jump or vault in the first third on every seed).',
      'What is wrong: it is still 62 to 73% hand-climbing and the fastest way is 200 to 212 s, not 280: a climb is slow and a run along a ledge is quick, so the ledges are a small share of the time.',
      'The ledges do too little. Broken ledges to wall-run are on every site that will take one, but only one or two fall on the way (seed 1 has two, none forced: 8 s to go round); nothing narrows, leans out or makes a body crouch.',
      'It looks uneven: some ledges are three metres wide and bare, and here and there a bench is a moor sixty metres deep that is a walk and not a wall; a broken ledge is a square notch.',
      'Tried and set aside: broken ledges placed half way between breaks (the ledge machinery fits about 9 in 60 sites, and a ledge can be left by either end, so the way dodges them); bays cut in the ground itself (branch claude/wall-bays: they look quarried, squared pits in rows).',
      'Not done: breaks of other kinds (a stair of blocks, a corner to kick up), a place to crouch, a hand-traverse. The ledges want to be fewer and further apart before anything cut in them will look like the mountain did it. Thirteen iterations, seeds 1 to 3 each time.',
    ],
    tiers: [[0, 'cistern'], [0.13, 'aviary'], [0.33, 'choir'], [0.55, 'glass'], [0.76, 'crown']],
    form: ['face', { near: 135, far: 430, wide: 300 }], W: { peak: 170, ledgeP: 1, tierBands: [{ cliff: [8, 9.2] }, { cliff: [8, 9.2] }, null, null, null], shoulder: 0, fields: [null, null, null, null, null], bands: { band: [8, 10.5], tall: [10.5, 13], riser: [6, 8.5] }, breaks: { every: 56, wide: 6, jit: 8, top: 50, bay: 6.5, v: wallV } },
  });
  }
  // ---------------------------------------------------------------- table
  // (this world's block, in a scope of its own: only its owner edits between this line and the next like it)
  {
  draft({
    id: 'table', name: 'The Table', gen: 6, seed: 3, guess: 6,
    blurb: 'A mesa: sea cliffs all round, then a level limestone table to run, its fissures crossed along black dykes, and a tor in the middle.',
    premise: 'A shore platform cut by clefts, a black dyke along each; sea cliffs all round; then a broad limestone tableland cut by fissures, a dyke across each, to a blockfield and a tor in the middle.',
    notes: [
      'A mesa in three acts: a raised shore platform crossed by shallow clefts with a dyke along each, 130 m of sea cliff in two tiers (steps to spring up, then the rim\'s long pull), then 440 m of nearly level limestone in broad steps to a small tor.',
      'The belts are a course in the wall-run, each asking something the last did not: the shore teaches over a cleft 3.5 m deep; the first belt on the table is the same but longer (6.75 m clear); the second is two runs in a row over a pier 2.25 m long; the third a run that drops two metres to its landing; the fourth the long one over a pit 7.5 m deep.',
      'Every seed\'s fastest way goes over every one of the five. Driven over all of them (13, 9 and 13 crossings on seeds 1, 2, 3): running on, a jump at the end, a jump 1.5 m early, and stopping where the shelf pinches out then jumping from a stand all get over at every one. Walking without Shift falls in at every one.',
      'A run that ENDS IN A CATCH is now had (round 6): the landing stands 1.75 m over the shelf, and beside it the dyke\'s face stands half a metre back. Before, the body pulled up onto the landing was set down 5 mm inside the wall it had run along (the wall-run carries it nearer than a standing body fits) and could not take a step; that was the two failures of nine. The first belt on the table is made of these; every seed\'s way runs two. Still not tried: the tor gained by a run along its foot.',
      'Seeds 1 to 3 (round 6): 251, 264 and 286 s; climbing 28, 32 and 31%; the first wall-run at 8, 8 and 16 s, before the first hand-climb on every seed; wall-run and climb forced overall on all three. Driven four ways: 12 of 12, 7 of 7 and 13 of 13 crossings; walking without Shift falls in at every one. Seed 2\'s way has five wall-run legs that are at no crossing.',
      'Zone by zone, by the sheet\'s zones line (forced means no way on without it): the beach step is a catch (it was a 5 m hand-climb, the first move of the world). The shore: its clefts are 4.25 m deep and whole all round, and their FAR wall is blank (tbFarBlankBy), the near wall left to climb back to where the run began (about 7 s; no steps yet). On seed 3 the shore\'s wall-run is FORCED; on seed 1 it costs 22 s to go without and on seed 2 nothing, because where the far side lies low its lip is within a kick of the pit\'s floor. At 5 m deep seeds 2 and 3 are forced but seed 1 does not reach the top (a cleft on its way with no crossing the survey can take), so 4.25 is kept. On seeds 1 and 2 the 6 to 7 m cliff off the shore platform is a forced hand-climb before the sea wall. The sea wall\'s first tier: springs, not forced (a lip to 3.3 m can be reached as a hold at the same cost). The rim: the long hand-climb, forced. The table: wall-runs forced; the zones line counts no combination as forced, though the catch, the pier and the drop are on the way.',
      'The cliffs to be read (crag) are on, with values of the Table\'s own: the shore cliff generous (a body going straight up keeps 0.54 to 0.74 of its stamina), the rim hardest (0.02 to 0.32 without a stop, or no line; a careful line with rests gets up on seeds 1, 2 and 3). No climbing tree or stair of blocks against the shore cliff or the rim. Blunt tops are on.',
      'The shore, last try (round 6): the floor let down wherever the far side lies low, so its lip is 4.5 m over the floor all along (tbFarLipBy, now off): seed 3 forced, seed 2 reached, but seed 1 does not reach the top: it dead-ends in a cleft near 48, 607, as it did at 5 m deep, because one cleft on its way has no crossing the way can take; that cleft is the thing to mend. A ledge half way up the near wall, for a quick way back, broke every crossing (a crossing is found by the full step at its near wall) and was taken out: steps back up must be laid by the crossing itself, beside its run-up.',
      'More crossings and a way back up (round 6, last). crossTries 12 (places tried in each 18 m cell off the way; it was 3) added crossings far from the way but almost none near it. What kept them away was tbDykes, which lets one crossing in five stand more than 45 m off the planned way, and the fastest way wanders that far: crossNear 110 lets every one stand within 110 m. Crossings in all on seeds 1, 2, 3: 210, 170 and 243 (162, 129 and 182 before); seed 1\'s cleft near 48, 607, which had none within 14 m and dead-ended the way when the far walls were made unclimbable, now has one 10 m off. Steps back up are the Fells\' worker\'s (dykeStep): driven by back_up.js, a body on the pit floor stands on the run-up again at 6 of 7, 7 of 8 and 5 of 8 crossings in 2.7 to 4.1 s; the ones that fail are pits about 6 m deep on the table, where two steps do not reach. Seeds 1 to 3 with all this: 272, 284 and 281 s; driven four ways 11 of 11, 8 of 8 and 13 of 13. With steps in the pits the table\'s wall-runs are no longer counted forced on seeds 1 and 2 (71 s or more to go without).',
      'Every seed tried now reaches the top with pit far walls blank (round 6, last): seeds 1, 2, 3 and 7 in 255, 261, 301 and 264 s; the wall-run required on the table on 1, 3 and 7 (13 s to go without on seed 2). Two faults in how crossings were sited did it. crossFit: a fissure narrower than tongue plus gap was refused a crossing; now the crossing is fitted to the fissure (none where the clear gap would be under 4.5 m). crossSecond: a crossing squares its run-up and its landing, which reach the next fissure where fissures lie about 16 m apart, so only one of two on a line was kept and every other fissure on the way had none; now the fissures of the way take turns, one with its crossing on the line, the next with it 12 to 24 m to the side. Far walls blank on the shore and belts 5 and 11 (tbFarBlankBy). Driven four ways: 13 of 13, 8 of 8, 11 of 11 and 13 of 13. On seed 3 the zones line no longer shows the shore\'s wall-run as required.',
      'The shore again requires the wall-run (round 6, very last). Fitting the crossing to the shore\'s narrow clefts had left 2.75 m of clear gap between the end of the shelf and the landing\'s tongue, which a plain jump clears. Now a crossing is fitted only where that clear gap is 4 m or more, the shore\'s shelf pinches out over 2.5 m (it was 3.5) with a tongue of 0.75 m (clear gap about 4.5 m), and the floor is let down wherever the far lip would be within reach (tbFarLipBy 4.5). Seeds 1, 2, 3, 7: 260, 300, 279 and 280 s, all reach; the shore reads wall-run required on 1, 3 and 7 (not 2); driven four ways 13 of 13, 8 of 8, 15 of 15 and 12 of 12, stopping at the lip and jumping from a stand among them. Tried on the way: a 2 m taper (the stand-jump failed at every shore crossing), wider shore clefts (tbWideBy: seed 7 or seeds 3 and 7 dead-ended at the last shore cleft).',
      'Tried and undone in round 6: lower steps off the shore platform and up the first tier (the way then missed the shore\'s clefts and seed 1 did not reach the top). Seed 2\'s way has no pier crossing and three wall-run legs at no crossing: not looked into.',
      'Fresh readers of photographs of the first crossing (three each, six versions, round 4): none was ever surer than 4 of 10, and at most one in three named the wall-run first on the version kept. The game shows the keys there (Shift+W, Space, W held) until the first wall-run is made; the readers were not shown that.',
      'Still wrong: three kinds of move at 8% or more at best, not four; near the way the fissures are whole, parallel and square. The dykes\' faces are now blank, with no holds to say climb (dykeBlank). Forty iterations by its first owner, sixteen by its second.',
    ],
    form: ['compass', { rad: 680, round: [0.3, 0.72], reach: 1150, longest: true }], profile: ['table3', { pts: [[0, 0], [0.03, 0.035], [0.16, 0.085], [0.37, 0.7], [1, 1]] }], farHalf: 920,
    // (the wall: shore, kicks, two long pulls, kicks, low limestone steps, the rim's cliff; the table: pavement, fissures,
    // blockfield, fissures, pavement, fissures, blockfield, fissures, the tor)
    tiers: [[0, 'cistern'], [0.028, 'cistern'], [0.077, 'galleries', 'aviary'], [0.38, 'choir', 'aviary'],
      [0.686, 'choir'], [0.727, 'choir'], [0.777, 'crown'], [0.796, 'choir'], [0.846, 'choir'], [0.865, 'choir'], [0.914, 'crown'], [0.937, 'choir'], [0.964, 'aviary']],
    W: {
      bluntTops: true, peak: 212, rad: 680, shoulder: 0, roll: 0.3, calm: [0.56, 0.68, 1], markWide: 10, dip: 0, landFull: 0.9, crossing: 'single', gap: 6.5, vwide: 7.75, vlip: 12, dykeRock: 'galleries', tbGaps: 0.05, tbDykes: 0.2,
      fields: [null, 'vents', null, null, null, 'vents', null, 'vents', null, 'vents', null, 'vents', null], allRound: true,
      // (the shore platform's clefts are shallow and narrow enough to jump from the shelf; the table's widen with height)
      tbSkip: 0.15, tbCairnsOff: true, dykeBlank: true, dykeTaper: 3.5, dykeTongue: 1.5, dykePitDark: true, dykeVein: 'glass', dykeLand: 2, tbTail: 4, tbCalmLow: [0.1, 0.2], // (as every finished world: no pointed tops under a metre across)
      bluntTops: true,
      crag: { rest: [2.4, 3.6], pair: 1.25, wide: 2.2, gap: 0.2, lines: 2.2, dead: [0, 0.15], tips: [0, 0.5], half: [0.2, 0.45], bare: [false, true, false, true, false, false, false, false, false, false, false, false, false] },
      tbDeepBy: [0, 4.25, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7.5, 0], tbWholeBy: [0, [1e6, 1e6], 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], tbFarBlankBy: [0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0], tbFarLipBy: [0, 4.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      // (a crossing about every twenty metres along every fissure; and beside each, steps back up out of its pit)
      crossTries: 12, crossNear: 110, crossFit: true, crossSecond: true, dykeStep: true,
      // (the belts as a course in the move: the shore teaches; the first belt the same, longer; the second two runs in a row
      // over a pier; the third a run that ends in a catch; the fourth the long one over the deepest pit that does not kill)
      tbTaperBy: [0, 2.5, 0, 0, 0, 2.5, 0, 3, 0, 3, 0, 3, 0], tbTongueBy: [0, 0.75, 0, 0, 0, 1, 0, 0.75, 0, 1.5, 0, 0.5, 0],
      tbPierBy: [0, 0, 0, 0, 0, 0, 0, [5.5, 2.25], 0, 0, 0, 0, 0], tbLandBy: [0, 0, 0, 0, 0, 2.5, 0, 0, 0, -2, 0, 0, 0], tbGapBy: [0, 8.25, 0, 0, 0, 8.25, 0, 8.25, 0, 8.25, 0, 8.25, 0],
      // (the wall: a short cliff off the shore, kicks and catches, two long pulls with a ledge between, kicks again, low steps, and
      // the rim's cliff the tallest; the table: a step between its grounds, and the tor's own cliff)
      tierBands: [{ cliff: [2.8, 3.2], moreP: 0 }, { cliff: [6, 7], moreP: 0 }, { riser: [2.7, 3.1], band: [8, 11], tall: [11, 13], cliff: [5, 6], moreP: 1 }, Object.assign({}, KICKS, { cliff: [11, 13] }),
        STEP, STEP, STEP, STEP, STEP, STEP, STEP, { cliff: [7, 8], moreP: 0 }, null],
    },
  });
  }
  // ---------------------------------------------------------------- horn
  // (this world's block, in a scope of its own: only its owner edits between this line and the next like it)
  {
  const CATCH = { riser: [2.6, 3.3] }, KICK = { riser: [3.8, 4.05] };
  draft({
    id: 'horn', name: 'The Horn', gen: 3,
    premise: 'Low open country of easy steps that steepens all the way to a sharp peak: a walk in, a scramble, then the real climbing.',
    profile: ['horn', { p: 1.9 }], farHalf: 680, guess: 4, seed: 1,
    blurb: 'Open low country steepening to a sharp peak.',
    notes: [
      'Flat low country rising to a sharp peak about 220 m up: low catches on the shore and among the fissures, kicks among the columns and on the slabs, then risers of 7 to 9 m on the Blockfield.',
      'The summit is reached on seeds 1 to 3 (258, 203 and 259 s). It was not reached because the fissures lay on the steep middle tier, and the way stopped among them; they are moved down to the gentle second tier. What in the machinery blocks the way there was not found.',
      'Climbing is 35, 45 and 39%, walking 30 to 33%. Seed 1 has jumps 13% and kicks 12%; seed 3 kicks 16%; seed 2 only jumps 10%. Catches are 3 to 5% everywhere, so no seed has four kinds of move at 8%.',
      'The outline is the best thing about it: from the start the peak stands clear over open ground.',
      'Wrong: the walk in is 100 m of nothing; the fissures are crossed once at most, so wall-running is not taught; the mix changes a lot from seed to seed.',
      'Wrong: the top is three or four long pulls with benches between, not a face. Every seed is short of 280 s.',
      'Seven iterations, sheet only. The pictures of its upper legs were not read closely.',
    ],
    tiers: [[0, 'cistern'], [0.1, 'foundry', 'choir'], [0.26, 'galleries', 'aviary'], [0.5, 'glass'], [0.74, 'crown']],
    W: {
      peak: 215, rad: 460, shoulder: 0, fields: [null, 'vents', 'pillars', null, null],
      tierBands: [
        { band: [3.4, 4], tall: [6, 9], tallP: 0.1, riser: CATCH.riser, cliff: [4.5, 5.5], moreP: 1 },
        { band: [3.4, 4], tall: [7, 10], tallP: 0.1, riser: CATCH.riser, cliff: [6, 7], moreP: 1 },
        { band: [4.1, 4.8], tall: [7, 9], tallP: 0.1, riser: KICK.riser, cliff: [8, 9.5], moreP: 1 },
        { band: [4.1, 4.8], tall: [7, 9], tallP: 0.1, riser: KICK.riser, cliff: [8, 9.5], moreP: 1 },
        { band: [10, 13], tall: [13, 16], riser: [7, 9] },
      ],
    },
  });
  }
  // ---------------------------------------------------------------- cirque
  // (this world's block, in a scope of its own: only its owner edits between this line and the next like it)
  {
  const CATCH = { band: [3.4, 4.6], tall: [5, 6], riser: [2.5, 3.1], cliff: [2.6, 3.1], moreP: 1 }, KICK = { band: [4.4, 5.6], tall: [6, 7], riser: [3.4, 3.9], cliff: [3.4, 3.9], moreP: 1 };
  draft({
    id: 'cirque', name: 'The Cirque', gen: 2,
    premise: 'A horseshoe ridge round a drowned hollow. You start on the low horn; the summit is the high horn, across the water: the only way is the long way round the rim.',
    guess: 5, seed: 2,
    notes: [
      'A horseshoe island round a bay: the crest rises all the way round from the low horn to the high one, about 600 m and 250 m up, the bay on one hand and the open sea on the other.',
      'Every seed from 1 to 5 starts on the low horn and goes round the rim; the horseshoe is plain from above and the summit is in sight over the water from the start.',
      'Its own moves are the leap and the catch: two causeways of columns lie across the whole crest, and the tors, pavement, slabs and blockfield between are runs of catch-high steps.',
      'The mix over seeds 1 to 3: climbing 25%, jumping 17%, catching 7%, walking 47%; 31 apart from the Fells. The way takes 208 to 240 s.',
      'The board: summit reached, no kind over 45%, no spell over 30 s, leaps 21 to 26 times with a safe first miss, no deadly miss; fails on length (1.0 to 1.2 times the Fells), on four kinds at 8% (two), on bait (5 to 10 on the line).',
      'Still wrong: nearly half the fastest way is walking; a leap costs only 6 to 10 s to avoid; no wall run; the high horn is a very steep cone whose inner wall may look made.',
      'Thirteen iterations; the catch-high steps have not been read from the eye on this world.',
    ],
    form: ['cirque', { ring: 140, mouth: 0.9, inner: 60, outer: 95, flat: 14, low: 0.1 }], farHalf: 560,
    tiers: [[0, 'cistern'], [0.06, 'aviary'], [0.24, 'galleries'], [0.4, 'choir'], [0.56, 'galleries'], [0.7, 'glass'], [0.84, 'crown']],
    W: { peak: 240, shoulder: 0, fields: [null, null, 'pillars', null, 'pillars', null, null], tierBands: [null, CATCH, { cliff: [7, 8], riser: [2.5, 3.1] }, CATCH, { cliff: [7, 8], riser: [2.5, 3.1] }, CATCH, CATCH] },
  });
  }
  // ---------------------------------------------------------------- caldera
  {
  // (risers a catch high, so a tier's only climb is its cliff, and that short enough to drop down)
  const STEP_CATCH = { riser: [2, 2.9], band: [7, 10], tall: [10, 12], cliff: [8, 9.3], moreP: 0.5 };
  // (a tier of fissures: its risers tall enough that a fissure's crossing is laid, terrain_c.js crossingAt)
  const STEP_RIFT = { riser: [4.1, 4.7], band: [9, 12], tall: [12, 14] };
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
      'The board counts 50 to 75 baits on the line, the most of any world: the crater is fissure after fissure, each looking jumpable where it is not. That is the owner\'s own complaint, and it is not mended.',
      'About twelve rounds of change, read from cards, sheets, a crossing and the legs at eye level. The island is broad (over a kilometre): not yet tried in the game itself.',
    ],
    form: ['caldera', { ring: 460, inner: 70, outer: 300, rimH: 0.55, floor: 0.22, apron: 0.08, cone: 185 }], farHalf: 960,
    tiers: [[0, 'cistern'], [0.05, 'galleries'], [0.125, 'foundry'], [0.3, 'glass'], [0.65, 'crown']],
    W: { peak: 112, reach: 1200, shoulder: 0, whole: true, dip: 0, crossing: 'single', gap: 6.5, vwide: 7, vlip: 12, fields: [null, 'pillars', 'vents', null, null], dykeRock: 'galleries', bands: STEP_CATCH, tierBands: [null, null, STEP_RIFT, LOW, { riser: [5, 7] }] },
  });
  }
  // ---------------------------------------------------------------- steps
  {
  // (risers a catch high, so a tier's only climb is its cliff, and that short enough to drop down)
  const STEP_CATCH = { riser: [2, 2.9], band: [7, 10], tall: [10, 12], cliff: [8, 9.3], moreP: 0.5 };
  // (a tier of fissures: its risers tall enough that a fissure's crossing is laid, terrain_c.js crossingAt)
  const STEP_RIFT = { riser: [4.1, 4.7], band: [9, 12], tall: [12, 14] };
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
      'The board counts 57 to 91 baits on the line, and finds its mix of moves the same as the Caldera\'s and the Gorge\'s: another outline, not another game.',
      'Eleven rounds of change. The weakest of the three: a table with two more rims.',
    ],
    profile: ['steps', { n: 4, rise: 0.45, wall: 0.9, dome: 0.4 }], farHalf: 1040,
    tiers: [[0, 'cistern'], [0.21, 'choir'], [0.505, 'foundry'], [0.8, 'galleries'], [0.94, 'crown']],
    W: { peak: 88, rad: 860, reach: 1200, shoulder: 0, whole: true, dip: 0, crossing: [null, 'single', 'double', null, null], gap: 6.5, vwide: 8, vlip: 12, dykeRock: 'galleries', fields: [null, 'vents', 'vents', 'pillars', null], bands: { riser: [2, 2.9], band: [5.5, 8], tall: [8, 10], cliff: [9.6, 11], moreP: 0 }, tierBands: [null, STEP_RIFT, STEP_RIFT, null, null] },
  });
  }
  // ---------------------------------------------------------------- gorge
  {
  // (risers a catch high, so a tier's only climb is its cliff, and that short enough to drop down)
  const STEP_CATCH = { riser: [2, 2.9], band: [7, 10], tall: [10, 12], cliff: [8, 9.3], moreP: 0.5 };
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
      'Only two or three marks are found, where five are looked for. The board: 13 to 23 baits on the line, and leaping costs only 4 to 9 s to avoid, so nothing of its own is forced.',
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
      fields: [null, 'pillars', 'pillars', null, null], bands: Object.assign({}, STEP_CATCH, { cliff: [9.5, 11] }), tierBands: [null, POOLS, POOLS, null, null] },
  });
  }
  // ---------------------------------------------------------------- cleft
  // (this world's block, in a scope of its own: only its owner edits between this line and the next like it)
  {
  // (the cleft lies along the grid: the steep side of the island faces a quarter of the compass, drawn by the seed)
  const quarter = (T) => Math.floor(PA.hash01(T.seed, 913) * 4) * (Math.PI / 2);
  draft({
    id: 'cleft', name: 'The Cleft', seed: 1, guess: 3, blurb: 'One dark slot splits the mountain from the shore to the top, and the way goes up inside it.',
    premise: 'A steep mountain split by one cleft along its whole height. The way is the floor of the cleft: steps of jammed rock, and pits where the floor is gone and the slot is a body wide: run on, along the wall.',
    notes: [
      'One cleft along the grid from the shore to the top, four metres wide at a pit and three to seven between, its walls the blank hill cut sheer; on the card it is one dark line straight up the mountain. The way is its floor: steps a catch or a kick high, and pits. Before a pit the floor pinches out aslant against one wall, a ledge that narrows to nothing, and grows back out of the same wall beyond: a body that runs on along the ledge runs along the wall. The floor is pale, the hole dark; a key hint comes up before every pit.',
      'The way is found on seeds 1, 2 and 3 with the wall-run forced: 265, 217 and 256 s. By the way-finder jumps are 49, 39, 51% (over the mark on two seeds), kicks 13, 22, 13%, wall-running 9, 5, 7%; seed 2 has only 8 pits and its first wall-run comes 69 s in.',
      'Driven with the physics over every pit of the three seeds (15, 8 and 13), along the ledge: running on with W held 36 of 36; a jump at the edge 36 of 36; a jump a metre early 36 of 36; stopping half a second at the lip, then running and jumping, 36 of 36; W held without Shift 0 of 36 (a walk never takes the wall); a jump with W let go 0 of 36. No driven fall killed. What a fall costs in seconds was not measured.',
      'The first pit is 8 m, the rest 7 m. With a square lip the slot had to pinch to 1.5 m (at 2.5 m a body in the middle was out of the wall\'s reach and none got over); the ledge puts the body against the wall first, so the pit is the cleft\'s full width. Pits are laid only where no cliff of the hill crosses the cleft.',
      'Readers shown three photographs of the real game before the first pit, five tries of three readers, the place changed between (pale floor and dark pit; both walls pale; far floor lower; pit 8 m; the ledge): wall-run named first by 0, 1, 0, 0 and 1 of three; sure 3 to 5 of 10. They see the pit; nearly all say run and jump at the edge ("I cannot judge the pit\'s width"), wall-run second. That jump, with W held, gets over. The mark (two of three, sure 6) is not met.',
      'What I think would do it lies outside the land: the key hint (it does not show in a still) and the camera; in the land, the ledge wants to be longer and seen from higher, so the eye follows it to the wall.',
      'Still looks built: from above a straight channel with squared widenings; the walls are not ragged, the pits\' ends are square, steps come in flights. No headwalls, no chambers. Short of 280 s; jumping is near 45% and the fifths of the way are alike. About twenty-six iterations.',
    ],
    W: {
      peak: 215, rad: 400, reach: 1300, shoulder: 0, fields: [null, null, null, null, null],
      plan: (T, X, Z, lobe) => { const r = Math.hypot(X, Z) + 1e-6, c = (X * Math.cos(quarter(T)) + Z * Math.sin(quarter(T))) / r; return r / (lerp(860, 730, smoothstep(-0.2, 0.9, c)) * lerp(1, lobe, 0.5)); },
      bearing: (T, a0, tries) => quarter(T) + Math.floor(tries / 12) * (Math.PI / 2),
      cleft: { wide: 7, slot: 4, taper: true, deep: 9, pitP: 0.6, short: 14, heads: 0, pit: 14, pit0: 16, drop: 0, wander: true, paint: ['choir', 'galleries'] },
      // (no waymark stands in the cleft or on its brink)
      markOk: (T, x, z) => Math.abs(Math.round(quarter(T) / (Math.PI / 2)) % 2 ? x - T.summit.x : z - T.summit.z) > 9,
      // (the hill outside is blank cliff with no break in it: the cleft is the way)
      breaks: { every: 4e5, wide: 0, top: 30, v: () => 1e5 },
    }, farHalf: 1040,
  });
  }
  // ---------------------------------------------------------------- descent
  // (this world's block, in a scope of its own: only its owner edits between this line and the next like it)
  {
  // A way DOWN. The island is grown as any other (its bands, fields and marks laid from a shore start up to the summit),
  // and then shown to whoever asks from outside (the game, the survey) the other way up: the start is the summit, the
  // fire to reach is on the shore, the way runs from the top down. Inside, the machinery still sees its own summit.
  const down = (T) => {
    const bound = new Map(), S = T.summit, st = T.start;
    const start = { x: S.x, z: S.z, y: T.top, a: st.a + Math.PI }, goal = { x: st.x, z: st.z, y: st.y - 0.3 };
    return new Proxy(T, {
      get(t, k) {
        if (k === 'summit') return goal;
        if (k === 'start') return start;
        if (k === 'route') return () => t.route().slice().reverse();
        const v = t[k];
        if (typeof v !== 'function' || k === 'constructor') return v;
        let f = bound.get(k);
        if (!f || f.of !== v) { f = v.bind(t); f.of = v; bound.set(k, f); }
        return f;
      },
      set(t, k, v) { t[k] = v; return true; },
    });
  };
  // (tiers from the shore up, so from the top down the way meets them last to first: easy steps to run down; drops of
  // five or six metres off broad benches, to be rolled out of (a missed roll stuns); a cliff; the columns; taller drops;
  // a cliff a roll alone survives, or a down-climb; the shore)
  const w = draft({
    id: 'descent', name: 'The Long Drop', gen: 3,
    premise: 'You start on the summit with the shore in sight below: the way is down, a drop and a run at a time, and a roll out of the long ones.',
    blurb: 'From the summit down to the sea: drop, run, roll.', guess: 4, seed: 2,
    notes: [
      "A way DOWN: the body is put on the summit (about 280 to 310 m) and the fire to reach is on the shore. The island is grown as any other and shown to the game and the survey the other way up (a Proxy round the terrain, in this world's block: no change to the game's start or finish). Checked in the built game (tools/survey/spawn.js) on seeds 1 and 2: the body stands on the top, and standing at the shore fire wins.",
      "From the top: low steps to bound down; then drops of five to six metres off broad benches, to be rolled out of; a low step onto the columns; then drops of six to eight metres; two cliffs of about ten metres; the shore. The ground rolls a third as much as on the Fells: on a steep hillside a 5 m drop became a 14 m fall that killed with or without a roll.",
      "Driven with the game's physics (tools/survey/drops.js: every long drop of the fastest way, once pressing Ctrl a fifth of a second before landing, once not). A body that rolls survives every long drop on seeds 1, 2 and 3. Seed 2 (the one to show): 20 long drops, the roll saves the body from a stun at 15, nobody dies either way, the first comes 2 s in and a missed roll there stuns. Seed 3: the roll saves at 14; a body that does not roll dies once, at 105 s of 132.",
      "Seed 1 is at fault: a body that does not roll dies at 35 s, in the first third (a 4.75 m drop that carries on down a second), and twice more later; the roll saves it each time.",
      "The fastest way is 121, 135 and 132 s: short of three minutes. By the survey it is about half running across benches, a fifth drops and a fifth leaps down; the survey has no kind for a roll and calls nearly every fifth 'jump', so its mix says little here. The drops differ in height by stretch, but it is one move, drop and roll, most of the way.",
      "Wrong: the first frame shows sky and far ranges, not the shore below: the top is broad and flat and hides the mountain. Nothing asks for a slide; no dyke crossing was tried going downhill; the benches are mostly bare; the card's pictures are centred on the shore fire and crop the island. A sharper peak was tried and undone (drops overshot onto the next drop).",
      "Eight iterations in an hour. New tools: drops.js, spawn.js. No machinery was changed; the Fells' fingerprints hold.",
    ],
    W: {
      peak: 290, rad: 600, shoulder: 0, roll: 0.35, crevasses: false, landRoom: [6, 3.25], fields: [null, null, 'pillars', null, null],
      bands: { band: [4.1, 4.7], tall: [7, 10], tallP: 0.1, riser: [2.6, 3.3], cliff: [6.5, 8], moreP: 1 },
      tierBands: [
        { band: [7.6, 9.4], tall: [9.4, 11], riser: [6.2, 8], cliff: [9.4, 10.2] },
        { band: [7.6, 9.4], tall: [9.4, 11], riser: [6.2, 8], cliff: [9.4, 10.2] },
        { band: [3.4, 4], riser: [2.6, 3.3], cliff: [2.6, 3.3] },
        { band: [8, 11], tall: [11, 13], riser: [4.4, 5.8], cliff: [3.9, 4.7] },
        { band: [3.4, 4], riser: [2.6, 3.3] },
      ],
    }, farHalf: 1100,
  });
  const grow = w.make;
  w.make = (seed, era, opts) => down(grow(seed, era, opts));
  }
  // ---------------------------------------------------------------- warren
  // (this world's block, in a scope of its own: only its owner edits between this line and the next like it)
  {
  draft({
    id: 'warren', name: 'The Warren', seed: 1, guess: 3, blurb: 'Blank cliffs with burrows through them: crawl in, climb inside the rock, crawl on.',
    premise: 'A mountain whose cliffs are blank, and the way up each is through it: a low cave in its foot, a crawl, a pot to stand in and a ledge to catch, another crawl, another ledge, and out on the bench above.',
    notes: [
      'A mountain whose cliffs are blank, and the way up each one is a burrow through it (a course, c_burrow, behind W.tunnelOnly): a low hole at the cliff\'s foot, a crawl in to a pot where a body can stand, a ledge a catch above, a crawl back over the first to the next pot, and so on up in switchbacks inside one block of the hill, until the last pot opens to the sky on the bench above.',
      'The way is found on seeds 1, 2 and 3 with crawling forced (no way up without it): 234, 175 and 159 s. Crawling is 35, 27 and 28% of the time; the climbs and catches between the crawls 31, 29 and 34%; walking 33 to 40%. Crawling first comes 11 s in. The Fells crawl for about 1%.',
      'Inside a burrow the way reads crawl, climb, crawl, climb with no walking between: a cliff of 10 m takes five crawls and five climbs, an ordinary riser two or three of each.',
      'Driven with the physics: every crawl of the way, crouch and W held, 32 of 32, 19 of 19, 19 of 19; and whole burrows, crawls and climbs both (in a pot the body stands, turns to the ledge and jumps with W held), 12 of 12 on each seed. A body does pull over a ledge into a hole 1.25 m high. No ledge is over 2.65 m: a catch from a stand fails above about 2.7.',
      'The look: mouths of three kinds (a low arch worn wide at the floor, a hole beside a great boulder, a gap between two boulders), passages worn unevenly with low alcoves, pots with a corner left and a side hollowed. It is better than the square doorway it began as, and still plainly cut: flat roofs, right angles, every burrow the same plan.',
      'A run-out (W.tunnelRun) on the burrows where the bench above has room, 15 m: the last level walks up out of the rock by steps between two fins, sprints four metres, runs the wall over a six-metre pit and kicks up onto a lip 2.5 m higher. Driven whole, burrow and run-out in one go: every burrow near the way gets a body out (39 of 39, 17 of 17, 24 of 24), 11 of them with a run-out. It fits only 2, 6 and 3 burrows a seed and the fastest way does not take one. Not had: a chimney climbed by the hands (behind W.tunnelChimney, off: its walls often take no holds and seed 3 was stranded); a crawl along a ledge over a drop. Between burrows the benches are plain walking. Short of 280 s.',
      'For one zone of another world: tunnelOnly and breaks.tiers both take one yes or no a stretch. About sixteen iterations.',
    ],
    W: { tunnelOnly: true, tunnelChimney: 0, tunnelRun: { run: 4, pit: 6, land: 2 }, fields: [null, null, null, null, null], breaks: { every: 4e5, wide: 0, top: 30, v: () => 1e5 } },
  });
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
