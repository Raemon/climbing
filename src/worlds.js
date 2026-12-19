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
    bluntTops: true, // (the owner, 19 Dec: no pointed tops under a metre across)
    // (the owner, 19 Dec: cliffs harder the higher, few places to rest a whole hand, from rest to rest with choices between)
    crag: { rest: [2.6, 5.5], pair: 1.25, wide: 1.8, gap: 0.35, lines: 2.2, dead: [0, 0.5], tips: [0, 0.7], half: [0.2, 0.45], bare: [true, false, false, true, false] },
    // The Rift's lowest bench (or, where it is one bench, its first fissure) is crossed by one wall, made as the Table's are: the shelf pinching out along a
    // dark blank dyke, the far landing a tongue of it, a pale vein at its foot. The two-wall crossings come after, their
    // fins of the same dark blank rock. (No cairn on a shelf; a dyke's tail short of the next shelf.)
    dykeFirst: 1, dykeRock: 'galleries', dykeTaper: 3.5, dykeTongue: 1.5, dykeBlank: true, dykeVein: 'glass', dykeLand: 2, dykeFins: true,
    gap: 8.25, tbTail: 4, tbCairnsOff: true,
  };
  const FELLS_GEN = 'fells-8';
  class TerrainFells extends PA.TerrainC {}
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
