// eras.js — the Haar's eras: one moment of the island each, one per run, rolled from the seed. Pure.
// The rock is the same in every era; the era sets what is built on it, its materials, look and sound. Only the built
// eras are rolled. The greybox era (G) is never rolled: it is the route alone on bare stone, for tests and debugging.
(function (root) {
  'use strict';
  const PA = root.PA;

  // palette slots: [main, second, accent] (hex; null where an era has none)
  const IRON = {
    rock: ['#5f6262', '#4a4a48', null], grass: ['#6f7d52', null, null], wood: ['#4a3c30', null, null], stone: ['#7c7a74', null, null],
    plate: ['#2d2e31', '#7d4535', '#b39a55'], iron: ['#3b3936', null, null], brick: ['#9b5b46', '#4a3a33', null],
    bronze: ['#6f917a', null, null], strake: [null, null, '#6e3330'], light: ['#e4e8f2', '#c4554a', '#ffc46e'],
  };
  const GREY = {
    rock: ['#6a6a6a', '#5a5a5a', null], grass: ['#7a7a7a', null, null], wood: ['#8a8a8a', null, null], stone: ['#9a9a9a', null, null],
    plate: ['#8a8a8a', null, null], iron: ['#707070', null, null], brick: ['#9a9a9a', null, null],
    bronze: ['#8a8a8a', null, null], strake: [null, null, '#9a9a9a'], light: ['#ffffff', '#ffffff', '#ffc46e'],
  };

  const ERAS = [
    { id: 'W', name: 'Wild', moment: 'before people', light: 'dawn', fog: 0.85, glow: ['tended'] },
    { id: 'T', name: 'Timber', moment: 'the first settlers', light: 'evening', fog: 1, glow: ['fire', 'tended'] },
    { id: 'S', name: 'Sail', moment: 'the stone town at its height', light: 'morning', fog: 1, glow: ['oil', 'tended'] },
    { id: 'I', name: 'Iron', moment: "the shipyard's industrial prime", light: 'noon', fog: 1.1, glow: ['arc', 'riding', 'tended'], palette: IRON },
    { id: 'R', name: 'Ruin', moment: 'after the launch', light: 'afternoon', fog: 0.95, glow: ['tended'] },
  ];
  const BUILT = ['I'];
  for (const e of ERAS) e.built = BUILT.includes(e.id);
  const G = { id: 'G', name: 'Greybox', moment: 'the route alone', light: 'noon', fog: 1, glow: ['tended'], palette: GREY, built: false };
  const BY = {};
  for (const e of [...ERAS, G]) BY[e.id] = e;

  // the era of a run: from its own stream, so the layout is the same whatever the era
  const eraOf = (seed) => BUILT[PA.hashInt(seed, 0xe7a5) % BUILT.length];
  const era = (id) => BY[id] || BY[BUILT[0]];
  // the palette colour of a slot ('plate'), part 0 main, 1 second, 2 accent: as [r, g, b] in 0..1
  const eraColor = (id, slot, part) => {
    const p = era(id).palette || IRON, h = (p[slot] || p.rock)[part || 0] || (p[slot] || p.rock)[0];
    const v = parseInt(h.slice(1), 16);
    return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
  };

  Object.assign(PA, { ERAS, ERA_G: G, ERAS_BUILT: BUILT, eraOf, era, eraColor });
})(typeof globalThis !== 'undefined' ? globalThis : this);
