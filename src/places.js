// places.js — the stretches of the mountain, how they join, and how each one looks and sounds. Pure data.
// One climb is one day: dawn in the gorge, dusk on the summit. The stretches are bands of height on one mountain
// (terrain.js decides which band and which flank a point lies on); the ways on below only draw the map.
(function (root) {
  'use strict';
  const PA = root.PA;
  const hex = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

  // Ways on: low = the walked path (long, gentle, warm lamps and saffron flags). high = the direct line (short, severe, cold lamps).
  // hidden = nobody's path; nothing marks it.
  //
  // look.rock: what the stone is made of — slate, sandstone, limestone, basalt, granite (shader detail)
  // look.moss / grass / snow: how much grows or lies on what faces up; look.veg: trees on the high tops
  // look.falls: water pouring off the spires; look.flags: prayer flags strung where people pass; look.ruins: how much was built here once
  // audio: root/scale/tone/tempo for the music that drifts in; the rest are beds and wildlife, 0..1
  const PLACES = {
    cistern: {
      name: 'The Gorge', tier: 1, alt: 0,
      diff: [0.2, 2.3],
      low: { n: 11, to: 'galleries' }, high: { at: 5, n: 6, plus: 2.4, to: 'aviary' }, hidden: { at: 2, n: 3, plus: 3.2, lock: 'drop', to: 'choir' },
      intro: ['gap', 'wall', 'stairs', 'traverse', 'fork', 'wallrun', 'pillars'],
      links: { gap: 3, pillars: 2.5, stairs: 2, wall: 3, traverse: 1.5, beam: 1.2, duct: 1.2, drop: 1, wallrun: 1, monkey: 0.6, holds: 0.6 },
      look: {
        zenith: hex(0x2c4566), horizon: hex(0xc9b9a4), abyss: hex(0x3c5554), sun: hex(0xffcf9e), sunDir: [0.82, 0.13, -0.56],
        sunI: 1.5, amb: hex(0x7d93a4), ambI: 0.95, ground: hex(0x31443a),
        fog: 0.0125, fogFall: 0.022, wall: hex(0x6b6d66), plat: hex(0x74766c), hold: hex(0x8a8a80), far: hex(0x5e6662), trim: hex(0x4a3a2c),
        rock: 'slate', moss: 0.85, grass: hex(0x5a7a3a), snow: 0, veg: 'pine', vegN: 0.55, flowers: 0.1, falls: 3, flags: 0.2, ruins: 0.25,
        motes: 'dust', moteCol: hex(0xd8e6e0), water: true, stars: 0.15, grade: [0.97, 1.0, 1.03], exposure: 1.0, wet: 0.65, birds: 'swift',
      },
      audio: { root: 38, scale: [0, 2, 3, 7, 9, 12, 14], tone: 'flute', tempo: 0.6, wind: 0.25, gust: 0.3, water: 1.0, birds: 'swift', insects: 0.1, bells: 0, chant: 0, rumble: 0, ice: 0, echo: 0.9 },
    },
    galleries: {
      name: 'The Terraces', tier: 2, alt: 140,
      diff: [2.0, 4.2],
      low: { n: 11, to: 'foundry' }, high: { at: 4, n: 6, plus: 2.2, to: 'choir' },
      links: { gap: 2, pillars: 1.5, wall: 2, holds: 1.5, traverse: 3, wallrun: 3, beam: 1.5, duct: 1, kick: 1, catchgap: 1, stairs: 1, drop: 0.8 },
      look: {
        zenith: hex(0x4f79a8), horizon: hex(0xe8d6b4), abyss: hex(0x9a8c74), sun: hex(0xffe4b8), sunDir: [0.7, 0.42, -0.58],
        sunI: 3.0, amb: hex(0x9aaac0), ambI: 0.85, ground: hex(0x7a6648),
        fog: 0.0072, fogFall: 0.008, wall: hex(0xb08c62), plat: hex(0xbb9a70), hold: hex(0xc8a880), far: hex(0xa88a66), trim: hex(0x6a4a30),
        rock: 'sandstone', moss: 0.1, grass: hex(0xa89a52), snow: 0, veg: 'olive', vegN: 0.6, flowers: 0.25, falls: 0, flags: 0.4, ruins: 0.8,
        motes: 'dust', moteCol: hex(0xfff0c8), stars: 0, grade: [1.04, 1.0, 0.95], exposure: 0.92, wet: 0.0, birds: 'song',
      },
      audio: { root: 41, scale: [0, 2, 4, 7, 9, 12, 14], tone: 'string', tempo: 0.8, wind: 0.35, gust: 0.35, water: 0.1, birds: 'song', insects: 0.7, bells: 0.15, chant: 0, rumble: 0, ice: 0, echo: 0.35 },
    },
    aviary: {
      name: 'Swallow Cliffs', tier: 2, alt: 150, special: true,
      diff: [3.2, 5.4],
      low: { n: 10, to: 'foundry' }, high: { at: 3, n: 6, plus: 2.0, to: 'glass' },
      links: { beam: 3, monkey: 3, gap: 2.5, pillars: 3, catchgap: 2, wallrun: 1.5, holds: 1.5, wall: 1, drop: 1.5, kick: 0.6 },
      look: {
        zenith: hex(0x5a86b8), horizon: hex(0xdfe2dc), abyss: hex(0x8a98a4), sun: hex(0xfff2dc), sunDir: [0.55, 0.55, -0.62],
        sunI: 2.8, amb: hex(0xa4b4c8), ambI: 0.95, ground: hex(0x6a7464),
        fog: 0.0068, fogFall: 0.007, wall: hex(0xc2beb2), plat: hex(0xcac6ba), hold: hex(0xd8d4c8), far: hex(0xaeaca4), trim: hex(0x5e4e3e),
        rock: 'limestone', moss: 0.3, grass: hex(0x7c9448), snow: 0, veg: 'broadleaf', vegN: 0.35, flowers: 0.6, falls: 1, flags: 0.3, ruins: 0.3,
        motes: 'petal', moteCol: hex(0xffe8f0), stars: 0, grade: [1.0, 1.0, 1.02], exposure: 0.9, wet: 0.0, birds: 'swallow', nests: true,
      },
      audio: { root: 43, scale: [0, 2, 5, 7, 9, 12, 14], tone: 'flute', tempo: 0.9, wind: 0.55, gust: 0.5, water: 0.15, birds: 'swallow', insects: 0.3, bells: 0, chant: 0, rumble: 0, ice: 0, echo: 0.5 },
    },
    foundry: {
      name: 'The Vents', tier: 3, alt: 290,
      diff: [4.0, 6.2],
      low: { n: 11, to: 'glass' }, high: { at: 4, n: 6, plus: 2.0, to: 'crown' },
      links: { holds: 3, wall: 1.5, duct: 2.5, traverse: 2, monkey: 2, wallrun: 1.5, kick: 1.5, gap: 1.5, dyno: 0.6, drop: 1, beam: 1, pillars: 1 },
      look: {
        zenith: hex(0x6a6e78), horizon: hex(0xcfa880), abyss: hex(0x8a4a2a), sun: hex(0xffd2a0), sunDir: [0.2, 0.72, -0.66],
        sunI: 2.2, amb: hex(0x8a8078), ambI: 0.8, ground: hex(0xa04a20),
        fog: 0.0105, fogFall: 0.014, wall: hex(0x4a4542), plat: hex(0x56504a), hold: hex(0x6a645c), far: hex(0x48423e), trim: hex(0x3a2a20),
        rock: 'basalt', moss: 0.0, grass: hex(0x6a6a40), snow: 0, veg: 'dead', vegN: 0.15, flowers: 0, falls: 0, flags: 0.15, ruins: 0.2, sulfur: 1,
        motes: 'ash', moteCol: hex(0xd8d0c8), stars: 0, grade: [1.04, 0.99, 0.93], exposure: 1.0, wet: 0.0, underglow: 1.0, steam: 1, birds: 'none',
      },
      audio: { root: 36, scale: [0, 1, 5, 7, 8, 12, 13], tone: 'horn', tempo: 0.5, wind: 0.3, gust: 0.4, water: 0, birds: 'none', insects: 0, bells: 0, chant: 0, rumble: 1.0, ice: 0, echo: 0.4, hiss: 1.0 },
    },
    choir: {
      name: 'The Hermitage', tier: 3, alt: 300, special: true,
      diff: [5.0, 7.0],
      low: { n: 10, to: 'glass' }, high: { at: 3, n: 6, plus: 1.8, to: 'crown' },
      links: { holds: 3, traverse: 2.5, monkey: 2, dyno: 1.5, wallrun: 2, catchgap: 1.5, gap: 1, pillars: 1.5, beam: 1, kick: 1 },
      look: {
        zenith: hex(0x8492a4), horizon: hex(0xc8ccd0), abyss: hex(0x9aa2aa), sun: hex(0xfff0d8), sunDir: [-0.35, 0.5, -0.79],
        sunI: 1.3, amb: hex(0xa8b0bc), ambI: 1.15, ground: hex(0x6e7468),
        fog: 0.0165, fogFall: 0.006, wall: hex(0x8a8a84), plat: hex(0x94948c), hold: hex(0xa4a49c), far: hex(0x84867e), trim: hex(0x5a2a22),
        rock: 'granite', moss: 0.55, grass: hex(0x68804a), snow: 0, veg: 'pine', vegN: 0.45, flowers: 0.1, falls: 1, flags: 1.0, ruins: 1.0,
        motes: 'mist', moteCol: hex(0xffffff), stars: 0, grade: [0.99, 1.0, 1.02], exposure: 1.0, wet: 0.3, sing: true, birds: 'crow',
      },
      audio: { root: 45, scale: [0, 2, 3, 7, 9, 12, 14, 15], tone: 'bell', tempo: 0.7, wind: 0.3, gust: 0.25, water: 0.2, birds: 'crow', insects: 0, bells: 1.0, chant: 1.0, rumble: 0, ice: 0, echo: 0.6, sing: true },
    },
    glass: {
      name: 'The Icefall', tier: 4, alt: 450,
      diff: [6.0, 8.0],
      low: { n: 11, to: 'crown' }, hidden: { at: 3, n: 3, plus: 2.0, lock: 'dyno', to: 'summit' },
      links: { holds: 3.5, dyno: 2, traverse: 2, wallrun: 2.5, catchgap: 2, kick: 1.5, pillars: 1.5, beam: 2, monkey: 1.5, gap: 1 },
      look: {
        zenith: hex(0x3f6ea8), horizon: hex(0xe4ecf2), abyss: hex(0xb8c8d6), sun: hex(0xfff4e4), sunDir: [-0.62, 0.3, -0.72],
        sunI: 2.7, amb: hex(0xa8bcd4), ambI: 1.0, ground: hex(0xa0b4c4),
        fog: 0.0095, fogFall: 0.005, wall: hex(0x7c8088), plat: hex(0x8a8e96), hold: hex(0x9a9ea6), far: hex(0x8c929c), trim: hex(0x4a3e34),
        rock: 'granite', moss: 0.0, grass: hex(0x8a8a6a), snow: 0.95, veg: 'none', vegN: 0, flowers: 0, falls: 0, flags: 0.2, ruins: 0.1,
        motes: 'snow', moteCol: hex(0xffffff), stars: 0, grade: [0.96, 1.0, 1.05], exposure: 0.82, wet: 0.4, ice: true, birds: 'none',
      },
      audio: { root: 48, scale: [0, 2, 7, 9, 12, 14, 19], tone: 'bell', tempo: 0.5, wind: 0.9, gust: 0.8, water: 0, birds: 'none', insects: 0, bells: 0, chant: 0, rumble: 0, ice: 1.0, echo: 0.5 },
    },
    crown: {
      name: 'The Ridge', tier: 5, alt: 600,
      diff: [7.2, 9.2],
      low: { n: 12, to: 'summit' },
      links: { holds: 4, dyno: 2.5, traverse: 2.5, wallrun: 2, monkey: 2, catchgap: 2, kick: 1.5, beam: 1.5, pillars: 1 },
      look: {
        zenith: hex(0x2e3e6a), horizon: hex(0xf2a86a), abyss: hex(0xd8a080), sun: hex(0xffc080), sunDir: [-0.8, 0.1, -0.59],
        sunI: 3.2, amb: hex(0x7482aa), ambI: 0.85, ground: hex(0xb88a6a),
        fog: 0.0045, fogFall: 0.03, wall: hex(0x8a7c70), plat: hex(0x968878), hold: hex(0xa69888), far: hex(0x8a7a6e), trim: hex(0x5a3e2a),
        rock: 'granite', moss: 0.15, grass: hex(0xb08a4a), snow: 0.3, veg: 'none', vegN: 0, flowers: 0, falls: 0, flags: 0.9, ruins: 0.2,
        motes: 'dust', moteCol: hex(0xffe0b0), stars: 0.25, clouds: true, grade: [1.05, 1.0, 0.95], exposure: 0.9, wet: 0.0, birds: 'crow',
      },
      audio: { root: 40, scale: [0, 2, 4, 7, 9, 11, 12, 14], tone: 'horn', tempo: 0.8, wind: 0.8, gust: 0.7, water: 0, birds: 'crow', insects: 0, bells: 0.1, chant: 0, rumble: 0, ice: 0.2, echo: 0.3 },
    },
    summit: {
      name: 'The Summit', tier: 6, alt: 760, final: true,
      diff: [1, 1],
      low: { n: 0, to: null },
      links: { stairs: 1 },
      look: {
        zenith: hex(0x141c3c), horizon: hex(0xe89a6a), abyss: hex(0x8a7090), sun: hex(0xff9a60), sunDir: [-0.85, 0.045, -0.52],
        sunI: 1.4, amb: hex(0x5a6490), ambI: 0.9, ground: hex(0x6a5a6a),
        fog: 0.004, fogFall: 0.03, wall: hex(0x7a7068), plat: hex(0x867c72), hold: hex(0x968c82), far: hex(0x6e665e), trim: hex(0x4a3628),
        rock: 'granite', moss: 0.05, grass: hex(0x8a7a5a), snow: 0.6, veg: 'none', vegN: 0, flowers: 0, falls: 0, flags: 1.0, ruins: 0.5,
        motes: 'spark', moteCol: hex(0xffd8a0), stars: 0.9, clouds: true, grade: [1.03, 1.0, 0.98], exposure: 1.0, wet: 0.0, birds: 'none',
      },
      audio: { root: 45, scale: [0, 4, 7, 11, 12, 14, 16], tone: 'horn', tempo: 1.0, wind: 0.6, gust: 0.5, water: 0, birds: 'none', insects: 0.2, bells: 0.3, chant: 0, rumble: 0, ice: 0.2, echo: 0.2 },
    },
  };
  for (const k in PLACES) PLACES[k].id = k;

  // lamp colours by way on
  PA.EXIT = { low: { color: hex(0xffb056) }, high: { color: hex(0xa8d4ff) }, hidden: { color: hex(0xb48cff) }, lamp: { color: hex(0xfff2d0) } };
  PA.PLACES = PLACES;
  PA.hex = hex;
})(typeof globalThis !== 'undefined' ? globalThis : this);
