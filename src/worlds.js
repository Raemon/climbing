// worlds.js — the worlds there are to climb, finished and draft. Pure.
// A world is a record: { id, name, status, make(seed, era, opts) -> its terrain, gen, blurb, ... }. Finished worlds are
// what the game offers; drafts are offered only where asked for (the worlds page, or ?world= in the address); a retired
// world is kept to look back at. The drafts themselves are in drafts.js.
//   status   'finished' | 'draft' | 'retired'
//   gen      the version of its generator: a run kept from another version is not taken up again
//   blurb    a sentence on what kind of place it is, for the worlds page
//   premise  what the world is trying to be, and guess: how good its maker thinks it is, 0 to 10, with why (notes)
//   eras, plans, tower: what only the Haar has (an era per run, a planner worker, the tower over the summit)
(function (root) {
  'use strict';
  const PA = root.PA;
  const list = [], by = new Map();
  const Worlds = {
    list, default: 'fells',
    add(def) {
      if (!def || !def.id || typeof def.make !== 'function') throw new Error('a world needs an id and a way to make its terrain');
      if (!['finished', 'draft', 'retired'].includes(def.status)) throw new Error('world ' + def.id + ': status ' + def.status);
      if (by.has(def.id)) list.splice(list.indexOf(by.get(def.id)), 1);
      by.set(def.id, def); list.push(def);
      return def;
    },
    get(id) { return by.get(id) || null; },
    ids() { return list.map((w) => w.id); },
    make(id, seed, era, opts) { return (by.get(id) || by.get(Worlds.default)).make(seed, era, opts); },
  };
  // The Fells: the machinery's own defaults (TerrainC.prototype.W), and over them what the owner has asked of the Fells
  // since (FELLS). Every draft starts from the defaults, not from this. (A change to FELLS changes the Fells and nothing
  // else: bump FELLS_GEN with it, so that a run kept from before is not taken up on ground that has moved.)
  const FELLS = {
    // (the owner, 19 Dec: the Fells must force a wall-run of one wall before it brings in the two-wall crossing, and make
    // both more obvious: set here, by whoever does that work)
    fissRough: true, // (the lead, 20 Dec: the pits and fissures looked dug; nothing should look built that is not meant to)
    roundMouths: true, // (the lead, 21 Dec: the mouths of slots looked cut square; drawn with their corners eaten away, held as before)
    roundNubs: true, // (21 Dec: knobs drawn with a broken, rounded outline, their top edge true; held as before)
    bluntFins: true, bluntTeeth: true, bluntTops: true, // (the owner, 19 Dec: no pointed tops under a metre across)
    // (the owner, 19 Dec: cliffs harder the higher, few places to rest a whole hand, from rest to rest with choices between)
    // (cracks 2 m apart and rests 2.6 m wide: with 2.6 and 1.8, seeds 1013, 1 and 2 had no way up some cliffs, the
    // first off the shore among them, but by a throw from hold to hold; now none of 1013, 7, 1, 2, 3 needs one)
    crag: { rest: [2.4, 9], top: 0.8, pair: 2.0, wide: 2.6, gap: 0.35, lines: 2.0, dead: [0, 0.2], tips: [0.25, 0.75], half: [0.65, 0.25], bare: [true, false, false, true, false] },
    // (the owner, 20 Dec 23:15: "a variety of realistic outcrops and pits that you could climb that were stamina draining,
    // with places to rest at 1/2 or 1/3 and 2/3 up the cliff. Instead now the cliffs just seem unscalable." A hanging body
    // reaches 0.85 m over its hands, and a move with the feet on nothing costs a tenth of its stamina: so the rests by
    // the cliff's height, a stance at each (a pair of seams, the feet in the lower, standing); the edges along the cracks
    // as close as on the Fells as they were, so the feet find edges under the hands, their depth what makes a stretch
    // hard; and knobs and pockets scattered between the cracks)
    cliffRests: { split: 7, short: [0.5], tall: [1 / 3, 2 / 3], jit: 0.06, gap: 0.2, low: 4.2, noSlots: true }, cliffSureTop: 0.55,
    // (the owner, 21 Dec 01:40: "an interesting patchwork of challenging handholds", not a ladder; no throw needed on the
    // shore's cliffs, rarely on those above, commonly only at the top: the holds in patches, large and close at the foot
    // of the mountain, smaller and further apart at its top, each patch thin or kind; inset/nub: the lattice in a patch)
    cliffPatch: { scale: [2.6, 3.2], tall: 2.5, cover: [0.8, 0.6], coverPow: 0.5, foot: 2.5, vary: 0.3, inset: [0.7, 55], nub: [0.6, 150], flake: [2.2, 1.6, 0.6], scatter: { cx: 0.9, cy: 0.4, n: 2, crack: 0.25, step: 0.5, slots: 0.12 },
      // (the lead, 21 Dec 05:00: the shore the gentlest cliff of the mountain, the first a new player meets: holds closer, kinder, more of
      // them on slanting cracks and fewer in slots)
      shore: { tips: 0.1, half: 0.45, scatter: { cx: 0.6, cy: 0.32, crack: 0.45, step: 0.45, slots: 0.04 }, lines: { every: 3.5, wide: 1.4, slant: 0.3, wander: 0.5, odd: 0.03 } } },
    // (the lead and a review, 21 Dec: the owner's "outcrops and pits", to be seen from the foot: at each rest a block
    // standing proud with its top to stand on, or a scoop with a floor; F.room the headroom over a scoop's floor)
    // (the cliffs out of the Causeway take patches too: the Causeway's own blank rule keeps the strip over its clefts bare)
    cliffForms: { scoopWide: 2.4, off: [true, false, false, false, false, false], clear: 4.6, low: 6, every: 4.5, none: 0.25, wide: [1.5, 2.75], proud: [0.6, 1.1], blocks: 0.55, room: 2.1 },
    // (the owner, 20 Dec 23:15: the cliffs "just seem unscalable". The cliff into the Causeway was blank on its face that
    // looks down the hill: colBlankUp, meant for the clefts between the columns, took it too. It is a cliff to climb)
    cliffColRiser: true,
    // The Rift's lowest bench (or, where it is one bench, its first fissure) is crossed by one wall, made as the Table's are: the shelf pinching out along a
    // dark blank dyke, the far landing a tongue of it, a pale vein at its foot. The two-wall crossings come after, their
    // fins of the same dark blank rock. (No cairn on a shelf; a dyke's tail short of the next shelf.)
    dykeFirst: 3, dykeRock: 'galleries', dykeTaper: 3.5, dykeTongue: 1.5, dykeBlank: true, dykeVein: 'glass', dykeLand: 2, dykeFins: true,
    gap: 8.25, tbTail: 4, tbCairnsOff: true,
    // The owner's rule: each zone has one move without which there is no way on. The Rift's is the one-wall run, so the Rift is
    // a broad terrace (the mountain's profile eased between a third and just over half its height) whose fissures the way
    // meets five or six of; the first three are crossed by one wall and the rest by two; no fissure pinches to a jump; and
    // the far wall of every one is blank, so a body that drops in climbs out only by the near wall and tries again.
    profile: (b) => (b < 0.27 ? (0.33 * b) / 0.27 : b < 0.62 ? 0.33 + (0.22 * (b - 0.27)) / 0.35 : 0.55 + (0.45 * (b - 0.62)) / 0.38),
    dykeFarBlank: true, dykeNoNarrows: true, dykeStep: true,
    // (the owner: whichever way a body goes, each zone's move is met: the columns and the fissures lie the whole way round
    // their tiers, on the far side too, where the rock is the Tors' and the Clints')
    allRound: true,
    // (a one-wall crossing may be laid where a fissure runs on the slant; a rib between fissures as long as a shelf)
    dykeWideMax: 15, dykePer: 19,
    // (and the terrace's ground calm, the beds nearly level, so the fissures run in plain lines and keep their width)
    dykeCalm: [0.3, 0.35, 0.53, 0.58], dip: 0.2,
    // The Slabs, above the Rift, bring two moves together: their fissures are crossed by a one-wall run that ends in a catch,
    // the landing two metres over the shelf.
    fields: [null, 'pillars', 'vents', 'vents', null], tbLandBy: [0, 0, 0, 3, 0], crossTries: 12, colGap: [1.5, 2.1], colDeep: 4.75, colBlankUp: true,
    // The Causeway (the owner, 21 Dec 01:40: "a bunch of too-small pillars, I want a wider variety of sizes and most should
    // be larger ... you can climb back up to the top at the beginning of the causeway section, but they get deeper/taller as
    // you progress so that if you fall halfway through you have to go back to the beginning. Some of them should be large
    // enough and far enough apart that they require/encourage running jumps"): clusters about S metres apart, lone columns
    // rare; hops between most, a running jump's gap between some big ones level with each other; clefts deep[0] for
    // shallow metres past the strip at the foot of each bench (a catch out), then over ramp metres to deep[1], every wall blank (fell_land.js causewayCluster, terrain_c.js fieldG)
    causeway: { S: [6, 16], lone: 0, big: 9, hop: [1.2, 1.6], wide: [2.7, 2.9], wideP: 0.7, wideNear: [15, 1, 8, 0.75], level: 0.5, deep: [1.8, 6.25], shallow: [13, 8], ramp: 9, off: 0.5,
      // (a fresh reader saw the tops as a street grid of buildings: each column its own step, clefts that vary along their length, rubble on their floors)
      colStep: [-0.25, 0, 0, 0.25, 0.5, 0.75], colJitter: 0.2, rubble: 0.5 },
    // The Blockfield, under the summit, brings three together: its cliffs are blank, and so is the cliff into it, and the
    // way up each is a burrow: crawled and climbed by turns inside the rock, and where the bench above has room, out by
    // steps between two fins to a run along the wall over a pit that ends in a lip to catch.
    tunnelOnly: [false, false, false, false, true], tunnelRun: { run: 2.5, pit: 6, land: 2, turn: true, only: true },
    breaks: { every: 4e5, wide: 0, top: 30, v: () => 1e5, tiers: [false, false, false, false, true], cliffs: [false, false, false, true, false] },
    // The Skerries, the shore: no stair, adit or blocks laid at the foot of a riser there (and no climbing tree: crag.bare
    // above), so its risers and the first cliff are got up by the hands.
    courseFootOff: [true, false, false, false, false],
    // The look from the start: no course is laid on the shore (courseTierOff); the hurdles beside the start stood there as
    // a squared frame. (The even steps of the hill behind come of the profile above: below the Rift it is a straight line, a
    // third of the height in the first quarter of the way in, so the shore is one steep bench of soil. Bending that line
    // as the cone's was bent (the way in to the power 1.5 or 2) brought the rocky shore back and stranded the way on two
    // seeds of five in the Rift and the Slabs, so it is left as it was: the shore is drawn out instead, hillsShore below.)
    courseTierOff: [true, false, false, false, false],
    // The Summit, over a cliff of its own above the Blockfield (TerrainFells.TIERS), brings three together: the summit is a
    // tor ringed by a moat, and the one way onto it is a crossing of two fins (run one, leap to the other, run it) that
    // ends in a catch onto a ledge against the tor, whose face above is climbed by the hands; below the ledge it is blank.
    summitTor: { r: 13, moat: 10, drop: 7, deep: 2.25, land: 2.25, fin: 4.75, noise: 3, apron: 8, ct: 0.75, cliffCt: 0.75, held: true, sure: 3 },
    // (the owner, 21 Dec 01:40: "the hills before the cliffs are bumpy in a way that feels both annoying to play and
    // unrealistic (should be more like smooth hills most of the time)". The shore under the first cliff drawn out 1.8
    // times as far, so its rise is a hill and not a staircase; the land's rock in patches with open ground between;
    // the rock's small bumps on open ground at a third)
    hillsShore: [0.1, 1.8],
    hillsShoreCliff: 10.6, // (the shore's cliff: a slip from its top falls under 9.5 m; 1013 is where every new player starts)
    hillsRollLow: [0.4, 0.13], // (and the broad swells at two fifths on the shore: they made the way up to the first cliff a stair of 0.5 m banks)
    hillsRoll: [0.35, 2, 0.55], // (the roll's steep patches a third as high and twice as broad below the Slabs)
    hillsLand: [0.1, 0.35, 0.33], // (below the Rift: in the Blockfield the land is what makes the burrow the way)
    hillsBump: [0.3, 0.55],
    hillsSlope: true, // (and drawn as a slope down across the cell below; the body's boxes as they were)
    hillsInk: true, // (no ink line along a bank of earth one layer high on walkable ground: a gentle slope, not stairs)
  };
  const FELLS_GEN = 'fells-36';
  class TerrainFells extends PA.TerrainC {}
  // (the Summit a stretch of its own, over the Blockfield's top cliff)
  TerrainFells.TIERS = PA.Terrain.TIERS.concat([[0.86, 'summit']]);
  TerrainFells.prototype.W = Object.assign({}, PA.TerrainC.prototype.W, FELLS);
  TerrainFells.GEN_VERSION = FELLS_GEN;
  PA.TerrainFells = TerrainFells;
  Worlds.add({
    id: 'fells', name: 'The Fells', status: 'finished', bake: [1013, 30], gen: FELLS_GEN, make: (seed, era, opts) => new TerrainFells(seed, era, opts),
    blurb: 'Wild country laid out for parkour: seven kinds of rock, a cliff between each, a tree on the summit.',
  });
  // (the Fells as they were before the owner asked for them to change: the machinery's defaults alone. Kept to look
  // back at, and because the fingerprints that guard the machinery every world is grown by are taken of it)
  Worlds.add({
    id: 'fells_before', name: 'The Fells, as they were', status: 'retired', gen: PA.TerrainC.GEN_VERSION, make: (seed, era, opts) => new PA.TerrainC(seed, era, opts),
    blurb: 'The Fells before their wall-runs were taught one wall first: kept to look back at.',
  });
  Worlds.add({
    id: 'haar', name: 'The Haar', status: 'retired', gen: PA.TerrainD.GEN_VERSION, eras: true, plans: true, tower: true, make: (seed, era, opts) => new PA.TerrainD(seed, era, opts),
    blurb: 'A pier in the fog, a fishing town, and built places up a mountain to a tower. Retired: kept to look back at.',
  });
  PA.Worlds = Worlds;
})(typeof globalThis !== 'undefined' ? globalThis : this);
