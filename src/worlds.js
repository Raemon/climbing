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
  Worlds.add({
    id: 'fells', name: 'The Fells', status: 'finished', bake: [1013, 30], gen: PA.TerrainC.GEN_VERSION, make: (seed, era, opts) => new PA.TerrainC(seed, era, opts),
    blurb: 'Wild country laid out for parkour: seven kinds of rock, a cliff between each, a tree on the summit.',
  });
  Worlds.add({
    id: 'haar', name: 'The Haar', status: 'retired', gen: PA.TerrainD.GEN_VERSION, eras: true, plans: true, tower: true, make: (seed, era, opts) => new PA.TerrainD(seed, era, opts),
    blurb: 'A pier in the fog, a fishing town, and built places up a mountain to a tower. Retired: kept to look back at.',
  });
  PA.Worlds = Worlds;
})(typeof globalThis !== 'undefined' ? globalThis : this);
