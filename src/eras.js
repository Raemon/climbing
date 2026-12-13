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
  const RUIN = {
    rock: ['#5c6264', '#48504c', null], grass: ['#5e7a40', '#8a5a7a', null], wood: ['#5a4a3c', null, null], stone: ['#86827a', null, null],
    plate: ['#5a3b2c', '#8a4a2e', '#9a7a4a'], iron: ['#4a3a30', null, null], brick: ['#8e6452', '#4e4a40', null],
    bronze: ['#5f8a74', null, null], strake: [null, null, '#6a3a30'], light: ['#ffd9a0', null, '#ffc46e'],
    mats: {
      plate: [0x5a3b2c, 0x8a4a2e, 0x9a7a4a, 0x6a3a30, 0x7a7466, 0x3a2a22, 0x5a5a52, 0x5e6048],
      iron: [0x4a3a30, 0x3e3028, 0x5a4232, 0x6a4a34, 0x48403a, 0x54443a, 0x342a24, 0x5e5044],
      brick: [0x8e6452, 0x7e5a4a, 0x9a7660, 0x4e4a40, 0x725a48, 0x6a4a40, 0x86685a, 0x5a4a40],
      glass: [0x1e2226, 0x181c1e, 0x262c30, 0x20262a, 0x1a1e20, 0x2a3034, 0x141618, 0x22282a],
      lime: [0xb8b2a2, 0xaea896, 0xc2bcac, 0xa49e8a, 0xb0a88e, 0x9e9888, 0xc4bca8, 0xaaa496],
      turf: [0x4f6a38, 0x5e7a40, 0x46602e, 0x587040, 0x3e5630, 0x6a8048, 0x526a3a, 0x7a4a6a],
    },
  };
  const SAIL = {
    rock: ['#626866', '#545a56', null], grass: ['#74864e', null, null], wood: ['#6a5238', null, null], stone: ['#a49e90', null, null],
    plate: ['#3a302a', '#8a4a32', '#b0925e'], iron: ['#4e4236', null, null], brick: ['#e0d9c6', '#6e6a62', null],
    bronze: ['#a07a3c', null, null], strake: [null, null, '#2e4a5a'], light: ['#ffd890', '#e0a050', '#ffc46e'],
    mats: {
      plate: [0x3a302a, 0x8a4a32, 0xb0925e, 0x2e4a5a, 0xb4a888, 0x2c2622, 0x7a6248, 0x5e5040],
      iron: [0x4e4236, 0x3e352c, 0x5e5040, 0x6e5e4a, 0x4a5058, 0x564a3e, 0x34302a, 0x625648],
      brick: [0xe0d9c6, 0xd4ccb6, 0xebe5d4, 0x6e6a62, 0xd2bf98, 0xa0684c, 0xe4dabe, 0xbcb4a2],
      glass: [0x283038, 0x222a30, 0x34404a, 0x2c3640, 0x262e34, 0x3a464e, 0x1e2428, 0x303a42],
      lime: [0xe4dccb, 0xd8d0bc, 0xece6d8, 0xcac2ac, 0xdcd2b4, 0xc6c0b0, 0xeee6d0, 0xd2ccbc],
      turf: [0x647a46, 0x74864e, 0x5c7040, 0x6c7c4a, 0x56683e, 0x7c8a52, 0x66784a, 0x60724a],
    },
    k: { plate: 2, iron: [2, 2, 2, 2, 3, 2, 2, 2], brick: [6, 6, 6, 3, 6, 6, 6, 6] },
  };
  const GREY = {
    rock: ['#6a6a6a', '#5a5a5a', null], grass: ['#7a7a7a', null, null], wood: ['#8a8a8a', null, null], stone: ['#9a9a9a', null, null],
    plate: ['#8a8a8a', null, null], iron: ['#707070', null, null], brick: ['#9a9a9a', null, null],
    bronze: ['#8a8a8a', null, null], strake: [null, null, '#9a9a9a'], light: ['#ffffff', '#ffffff', '#ffc46e'],
  };

  const ERAS = [
    { id: 'W', name: 'Wild', moment: 'before people', light: 'dawn', fog: 0.85, glow: ['tended'] },
    { id: 'T', name: 'Timber', moment: 'the first settlers', light: 'evening', fog: 1, glow: ['fire', 'tended'] },
    { id: 'S', name: 'Sail', moment: 'the stone town at its height', light: 'morning', fog: 1, glow: ['oil', 'tended'], palette: SAIL },
    { id: 'I', name: 'Iron', moment: "the shipyard's industrial prime", light: 'noon', fog: 1.1, glow: ['arc', 'riding', 'tended'], palette: IRON },
    { id: 'R', name: 'Ruin', moment: 'after the launch', light: 'afternoon', fog: 0.95, glow: ['tended'], palette: RUIN },
  ];
  const BUILT = ['I', 'R', 'S'];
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

  // the tones an era gives the materials (ruins.js MATS), where it changes them
  const eraMats = (id) => (era(id).palette || IRON).mats || null;
  // the shading an era gives a material (render.js K), by tone, where it changes it
  const eraK = (id, mat, tone) => { const k = ((era(id).palette || IRON).k || {})[mat]; return k === undefined ? null : Array.isArray(k) ? k[tone & 7] : k; };
  Object.assign(PA, { ERAS, ERA_G: G, ERAS_BUILT: BUILT, eraOf, era, eraColor, eraMats, eraK });
})(typeof globalThis !== 'undefined' ? globalThis : this);
