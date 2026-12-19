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
  // look.rock: what the stone is made of — slate, sandstone, limestone, basalt, granite (shader detail); look.walls: up
  // to two more colours it comes in, in patches and beds (rock.js paBlockPal)
  // Each surface keeps to a main colour that only grows lighter, darker, duller or richer, a second where something grows
  // on it, and at most one accent: rock is wall, mossed in grass, spotted with accent lichen (or crusted with it, at the
  // vents); ground is soil, grassed in grass, with flowers in flower; cut stone is plat, mossed in grass.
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
        zenith: hex(0x2a4a78), horizon: hex(0xdcbc98), abyss: hex(0x3c5554), sun: hex(0xffcf9e), sunDir: [0.82, 0.13, -0.56],
        sunI: 1.5, amb: hex(0x7d93a4), ambI: 0.95, ground: hex(0x31443a),
        fog: 0.0125, fogFall: 0.022, wall: hex(0x56707c), plat: hex(0x5e7268), hold: hex(0x7a8c8c), far: hex(0x56706e), trim: hex(0x5a3a24),
        rock: 'slate', moss: 0.85, grass: hex(0x4a8e2e), soil: hex(0x5c4030), accent: hex(0xc8c040), lichen: 0.2, flower: hex(0xf2efe0), snow: 0, veg: 'pine', vegN: 0.55, flowers: 0.1, falls: 3, flags: 0.2, ruins: 0.25,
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
        zenith: hex(0x3f78b8), horizon: hex(0xf0d2a0), abyss: hex(0x9a8c74), sun: hex(0xffe4b8), sunDir: [0.7, 0.42, -0.58],
        sunI: 3.0, amb: hex(0x9aaac0), ambI: 0.85, ground: hex(0x7a6648),
        fog: 0.0072, fogFall: 0.008, wall: hex(0xd0784a), plat: hex(0xd08a5a), hold: hex(0xe0a070), far: hex(0xc07a50), trim: hex(0x6e4428),
        rock: 'sandstone', moss: 0.35, grass: hex(0xa8ac38), soil: hex(0xb0683a), accent: hex(0xe8a030), lichen: 0, flower: hex(0x9070d8), snow: 0, veg: 'olive', vegN: 0.6, flowers: 0.25, falls: 0, flags: 0.4, ruins: 0.8,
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
        zenith: hex(0x4588d0), horizon: hex(0xd8e6ee), abyss: hex(0x8a98a4), sun: hex(0xfff2dc), sunDir: [0.55, 0.55, -0.62],
        sunI: 2.8, amb: hex(0xa4b4c8), ambI: 0.95, ground: hex(0x6a7464),
        fog: 0.0068, fogFall: 0.007, wall: hex(0xd8ceb0), plat: hex(0xdcd4bc), hold: hex(0xe8e2d0), far: hex(0xc8c2ac), trim: hex(0x64462c),
        rock: 'limestone', moss: 0.5, grass: hex(0x5cae38), soil: hex(0x9a7650), accent: hex(0xe8862c), lichen: 0.45, flower: hex(0xe85a8c), snow: 0, veg: 'broadleaf', vegN: 0.35, flowers: 0.6, falls: 1, flags: 0.3, ruins: 0.3,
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
        zenith: hex(0x5e6680), horizon: hex(0xd8a070), abyss: hex(0x8a4a2a), sun: hex(0xffd2a0), sunDir: [0.2, 0.72, -0.66],
        sunI: 2.2, amb: hex(0x8a8078), ambI: 0.8, ground: hex(0xa04a20),
        fog: 0.0105, fogFall: 0.014, wall: hex(0x423a4c), plat: hex(0x4a4048), hold: hex(0x5c545c), far: hex(0x3e3842), trim: hex(0x3e2618),
        rock: 'basalt', moss: 0.05, grass: hex(0x8a8a3a), soil: hex(0x6e3426), accent: hex(0xe8c41c), lichen: 0, flower: hex(0xe8c41c), snow: 0, veg: 'dead', vegN: 0.15, flowers: 0, falls: 0, flags: 0.15, ruins: 0.2, sulfur: 1,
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
        zenith: hex(0x6c8cb0), horizon: hex(0xc8d4dc), abyss: hex(0x9aa2aa), sun: hex(0xfff0d8), sunDir: [-0.35, 0.5, -0.79],
        sunI: 1.3, amb: hex(0xa8b0bc), ambI: 1.15, ground: hex(0x6e7468),
        fog: 0.0165, fogFall: 0.006, wall: hex(0x9c8884), plat: hex(0xa09490), hold: hex(0xb0a6a0), far: hex(0x8e8684), trim: hex(0x6a2a20),
        rock: 'granite', moss: 0.65, grass: hex(0x3e8a3a), soil: hex(0x5a4630), accent: hex(0xb8c860), lichen: 0.45, flower: hex(0xf2efe0), snow: 0, veg: 'pine', vegN: 0.45, flowers: 0.1, falls: 1, flags: 1.0, ruins: 1.0,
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
        zenith: hex(0x2f6ec4), horizon: hex(0xe0ecf4), abyss: hex(0xb8c8d6), sun: hex(0xfff4e4), sunDir: [-0.62, 0.3, -0.72],
        sunI: 2.7, amb: hex(0xa8bcd4), ambI: 1.0, ground: hex(0xa0b4c4),
        fog: 0.0095, fogFall: 0.005, wall: hex(0x74808e), plat: hex(0x7a8698), hold: hex(0x8e98a8), far: hex(0x7a889c), trim: hex(0x4e3c2e),
        rock: 'granite', moss: 0, grass: hex(0x8a9060), soil: hex(0x6e6862), accent: hex(0xd8a040), lichen: 0, flower: hex(0xf2efe0), snow: 0.95, veg: 'none', vegN: 0, flowers: 0, falls: 0, flags: 0.2, ruins: 0.1,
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
        zenith: hex(0x2a3a70), horizon: hex(0xf6a060), abyss: hex(0xd8a080), sun: hex(0xffc080), sunDir: [-0.8, 0.1, -0.59],
        sunI: 3.2, amb: hex(0x7482aa), ambI: 0.85, ground: hex(0xb88a6a),
        fog: 0.0045, fogFall: 0.03, wall: hex(0xa87a60), plat: hex(0xae8a70), hold: hex(0xbc9a80), far: hex(0x9a7a66), trim: hex(0x603c24),
        rock: 'granite', moss: 0.15, grass: hex(0xc49a38), soil: hex(0x8a5e3a), accent: hex(0xe0702a), lichen: 0.3, flower: hex(0xe8c41c), snow: 0.3, veg: 'none', vegN: 0, flowers: 0, falls: 0, flags: 0.9, ruins: 0.2,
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
        zenith: hex(0x141c44), horizon: hex(0xee9460), abyss: hex(0x8a7090), sun: hex(0xff9a60), sunDir: [-0.85, 0.045, -0.52],
        sunI: 1.4, amb: hex(0x5a6490), ambI: 0.9, ground: hex(0x6a5a6a),
        fog: 0.004, fogFall: 0.03, wall: hex(0x907a70), plat: hex(0x968478), hold: hex(0xa49488), far: hex(0x7a6a62), trim: hex(0x4e3424),
        rock: 'granite', moss: 0.05, grass: hex(0x9a8a50), soil: hex(0x6e5644), accent: hex(0xe89040), lichen: 0.2, flower: hex(0xf2efe0), snow: 0.6, veg: 'none', vegN: 0, flowers: 0, falls: 0, flags: 1.0, ruins: 0.5,
        motes: 'spark', moteCol: hex(0xffd8a0), stars: 0.9, clouds: true, grade: [1.03, 1.0, 0.98], exposure: 1.0, wet: 0.0, birds: 'none',
      },
      audio: { root: 45, scale: [0, 4, 7, 11, 12, 14, 16], tone: 'horn', tempo: 1.0, wind: 0.6, gust: 0.5, water: 0, birds: 'none', insects: 0.2, bells: 0.3, chant: 0, rumble: 0, ice: 0.2, echo: 0.2 },
    },
  };
  // The Haar: a sea mist that lies over the island up to a layer of cloud, and clear air above it. The stretches are
  // the Fells' (like: which of those each stands for, for what is laid on it), seen through the mist.
  const haze = (o) => Object.assign({ stars: 0, grade: [0.97, 1.0, 1.03], exposure: 1.0, lichen: 0.35, flower: hex(0xd8d6c8), snow: 0, flowers: 0.05, falls: 0, flags: 0, ruins: 0, motes: 'mist', moteCol: hex(0xe4ebec), wet: 0.8 }, o);
  Object.assign(PLACES, {
    shoals: {
      name: 'The Shoals', tier: 1, alt: 0, like: 'cistern', diff: [0.5, 2], low: { n: 0, to: 'harbour' }, links: {},
      look: haze({
        zenith: hex(0x3e4a52), horizon: hex(0x8e9a9a), abyss: hex(0x26343a), sun: hex(0xc9cdc2), sunDir: [0.62, 0.16, -0.77],
        sunI: 0.55, amb: hex(0x7d8c92), ambI: 1.2, ground: hex(0x243034), fog: 0.034, fogFall: 0.01,
        wall: hex(0x485256), plat: hex(0x8c8e88), hold: hex(0x6a7476), far: hex(0x55605f), trim: hex(0x3a2c22),
        rock: 'slate', moss: 0.55, grass: hex(0x56684a), soil: hex(0x4a4438), accent: hex(0xb4ae88), veg: 'none', vegN: 0, water: true, birds: 'gull',
      }),
      audio: { root: 45, scale: [0, 2, 3, 5, 7, 8, 10, 12], tone: 'horn', tempo: 0.5, wind: 0.45, gust: 0.4, water: 0, sea: 1, horn: 1, birds: 'gull', echo: 0.45 },
    },
    harbour: {
      name: 'Saltgrave', tier: 1, alt: 0, like: 'cistern', diff: [1, 3], low: { n: 0, to: 'h_hollows' }, links: {},
      look: haze({
        zenith: hex(0x434e56), horizon: hex(0x96a09e), abyss: hex(0x2c383c), sun: hex(0xd2d0c2), sunDir: [0.62, 0.18, -0.77],
        sunI: 0.6, amb: hex(0x828e92), ambI: 1.2, ground: hex(0x2c3634), fog: 0.03, fogFall: 0.012,
        wall: hex(0x4e5858), plat: hex(0xb4b0a4), hold: hex(0x7a8282), far: hex(0x5a6462), trim: hex(0x3e2e24),
        rock: 'slate', moss: 0.6, grass: hex(0x5a6c48), soil: hex(0x4e463a), accent: hex(0xb8b088), veg: 'none', vegN: 0, water: true, birds: 'gull',
      }),
      audio: { root: 45, scale: [0, 2, 3, 5, 7, 8, 10, 12], tone: 'bell', tempo: 0.5, wind: 0.35, gust: 0.3, water: 0, sea: 0.7, horn: 0.6, bells: 0.25, birds: 'gull', echo: 0.6 },
    },
    h_hollows: {
      name: 'The Drowned Hollows', tier: 2, alt: 30, like: 'galleries', diff: [2, 4], low: { n: 0, to: 'h_shrouds' }, links: {},
      look: haze({
        zenith: hex(0x48525a), horizon: hex(0x9ea6a2), abyss: hex(0x3a4644), sun: hex(0xd8d4c4), sunDir: [0.5, 0.26, -0.83],
        sunI: 0.75, amb: hex(0x8a9494), ambI: 1.35, ground: hex(0x343e38), fog: 0.03, fogFall: 0.01,
        wall: hex(0x5a6260), plat: hex(0x8e908a), hold: hex(0x7a8280), far: hex(0x5e6866), trim: hex(0x3e2e24),
        rock: 'slate', moss: 0.75, grass: hex(0x566e46), soil: hex(0x4c4436), accent: hex(0xa8b078), veg: 'pine', vegN: 0.3, birds: 'crow',
      }),
      audio: { root: 43, scale: [0, 2, 3, 5, 7, 8, 10, 12], tone: 'flute', tempo: 0.55, wind: 0.5, gust: 0.45, water: 0.15, sea: 0.3, horn: 0.3, birds: 'crow', echo: 0.7 },
    },
    h_shrouds: {
      name: 'The Shrouds', tier: 3, alt: 60, like: 'choir', diff: [3, 6], low: { n: 0, to: 'h_crest' }, links: {},
      look: haze({
        zenith: hex(0x525a62), horizon: hex(0xaab0ae), abyss: hex(0x46504e), sun: hex(0xe0dccc), sunDir: [0.4, 0.34, -0.85],
        sunI: 0.85, amb: hex(0x949c9e), ambI: 1.35, ground: hex(0x3a423e), fog: 0.036, fogFall: 0.008,
        wall: hex(0x5e5c64), plat: hex(0x928e90), hold: hex(0x82808a), far: hex(0x646268), trim: hex(0x3a2a22),
        rock: 'granite', moss: 0.5, grass: hex(0x5e6c4a), soil: hex(0x4a4238), accent: hex(0xb8c098), veg: 'dead', vegN: 0.18, birds: 'crow',
      }),
      audio: { root: 41, scale: [0, 1, 3, 5, 7, 8, 10, 12], tone: 'horn', tempo: 0.6, wind: 0.65, gust: 0.6, water: 0, sea: 0.1, horn: 0.15, birds: 'crow', echo: 0.8 },
    },
    h_crest: {
      name: 'Above the Haar', tier: 4, alt: 90, like: 'glass', diff: [5, 7], low: { n: 0, to: 'h_heights' }, links: {},
      look: {
        zenith: hex(0x2f68b8), horizon: hex(0xeadcc4), abyss: hex(0xe6eaee), sun: hex(0xfff0d6), sunDir: [-0.55, 0.32, -0.77],
        sunI: 2.9, amb: hex(0xa6b6cc), ambI: 0.55, ground: hex(0x6e7474), fog: 0.0045, fogFall: 0.004, relief: 0.3, inkBoost: 1.4, moteK: 0.6, moteN: 0.35,
        wall: hex(0x6a6359), plat: hex(0x7a7368), hold: hex(0x9a9282), far: hex(0x6a6358), trim: hex(0x5a3e28),
        rock: 'granite', moss: 0.2, grass: hex(0x7a7840), soil: hex(0x5e4e3a), accent: hex(0xe0a040), lichen: 0.35, flower: hex(0xf2efe0), snow: 0.1, veg: 'pine', vegN: 0.12, flowers: 0.15, falls: 0, flags: 0, ruins: 0,
        motes: 'dust', moteCol: hex(0xfff2d4), stars: 0, clouds: true, grade: [1.03, 1.0, 0.97], exposure: 0.9, wet: 0.0, birds: 'swift',
      },
      audio: { root: 48, scale: [0, 2, 4, 6, 7, 9, 11, 12], tone: 'string', tempo: 0.8, wind: 0.6, gust: 0.5, water: 0, birds: 'swift', echo: 0.35 },
    },
    h_heights: {
      name: 'The Heights', tier: 5, alt: 110, like: 'crown', diff: [6, 8], low: { n: 0, to: 'h_summit' }, links: {},
      look: {
        zenith: hex(0x2a4a8e), horizon: hex(0xf4c48a), abyss: hex(0xf0e2d0), sun: hex(0xffc888), sunDir: [-0.78, 0.14, -0.61],
        sunI: 3.1, amb: hex(0x8090b4), ambI: 0.5, ground: hex(0x8a7058), fog: 0.004, fogFall: 0.02, relief: 0.3, inkBoost: 1.4, moteK: 0.6, moteN: 0.35,
        wall: hex(0x7c5a46), plat: hex(0x866a54), hold: hex(0xa4866c), far: hex(0x745a48), trim: hex(0x603c24),
        rock: 'granite', moss: 0.1, grass: hex(0x8e7432), soil: hex(0x664630), accent: hex(0xe0702a), lichen: 0.3, flower: hex(0xe8c41c), snow: 0.25, veg: 'none', vegN: 0, flowers: 0, falls: 0, flags: 0, ruins: 0,
        motes: 'dust', moteCol: hex(0xffe0b0), stars: 0.15, clouds: true, grade: [1.05, 1.0, 0.95], exposure: 0.9, wet: 0.0, birds: 'crow',
      },
      audio: { root: 45, scale: [0, 2, 4, 7, 9, 11, 12, 14], tone: 'horn', tempo: 0.8, wind: 0.75, gust: 0.65, water: 0, birds: 'crow', echo: 0.3 },
    },
    h_summit: {
      name: 'The Summit', tier: 6, alt: 125, final: true, like: 'summit', diff: [1, 1], low: { n: 0, to: null }, links: {},
      look: Object.assign({}, PLACES.summit.look, { abyss: hex(0xeed6c8), clouds: true, stars: 0.6, relief: 0.3, inkBoost: 1.3, moteN: 0.4 }),
      audio: PLACES.summit.audio,
    },
    // the tower on the summit (tower.js)
    h_tower: {
      name: 'The Signal Tower', tier: 6, alt: 200, like: 'summit', diff: [6, 8], low: { n: 0, to: null }, links: {},
      look: Object.assign({}, PLACES.summit.look, { abyss: hex(0xeed6c8), clouds: true, stars: 0.6, relief: 0.3, inkBoost: 1.3, moteN: 0.4 }),
      audio: PLACES.summit.audio,
    },
  });
  // the Haar in the Iron era: an overcast noon, the mist thicker and browner with the yards' smoke, soot in the air
  const iron = (P, o) => ({ name: P.name, tier: P.tier, alt: P.alt, like: P.like, diff: P.diff, low: P.low, links: {}, look: Object.assign({}, P.look, { motes: 'mist', moteCol: hex(0x9c958a), grade: [1.0, 0.99, 0.97] }, o), audio: P.audio });
  Object.assign(PLACES, {
    h_I_shoals: iron(PLACES.shoals, {
      zenith: hex(0x4a4a48), horizon: hex(0x9a968c), abyss: hex(0x2c302e), sun: hex(0xd4cfc2), sunDir: [0.3, 0.55, -0.78], sunI: 0.62, amb: hex(0x8a8a84), ambI: 1.2,
      ground: hex(0x2c302e), fog: 0.0374, fogFall: 0.01, wall: hex(0x4c4e4c), plat: hex(0x8a8780), far: hex(0x5c5c58),
    }),
    h_I_harbour: iron(PLACES.harbour, {
      zenith: hex(0x4e4d4a), horizon: hex(0x9e998e), abyss: hex(0x30322f), sun: hex(0xd8d2c4), sunDir: [0.3, 0.55, -0.78], sunI: 0.66, amb: hex(0x8c8a84), ambI: 1.2,
      ground: hex(0x30322f), fog: 0.033, fogFall: 0.012, wall: hex(0x545450), plat: hex(0xa8a296), far: hex(0x605e5a),
    }),
  });
  PLACES.h_I_shoals.name = 'The Iron Sea'; PLACES.h_I_harbour.name = 'Saltgrave Yard';
  PLACES.h_I_shoals.low = { n: 0, to: 'h_I_harbour' };
  // the Iron sea's sound: the swell, gulls, the foghorn and the buoys' bells; out of the yards, riveting and hammering
  // on plate, steam let off (audio.js beds); the harbour more of the yard and less of the open sea
  PLACES.h_I_shoals.audio = Object.assign({}, PLACES.shoals.audio, { sea: 1, horn: 0.8, birds: 'gull', bells: 0.35, hiss: 0.3, hammer: 0.55, wind: 0.4, gust: 0.35, echo: 0.4 });
  PLACES.h_I_harbour.audio = Object.assign({}, PLACES.harbour.audio, { sea: 0.7, horn: 0.5, birds: 'gull', bells: 0.25, hiss: 0.5, hammer: 0.8, echo: 0.45 });
  // the Iron land: the town in its lanes (the yards heard over the roofs, steam, the chapel's bell, gulls; the sea and the
  // horn far off), and the hills over it (a charge let off in the quarry, the winding engines' steam, stone dressed by
  // hand, crows), each the harbour's light
  PLACES.h_I_town = Object.assign({}, PLACES.h_I_harbour, { name: 'Saltgrave', audio: Object.assign({}, PLACES.harbour.audio, { sea: 0.3, horn: 0.3, birds: 'gull', bells: 0.35, hiss: 0.3, hammer: 0.4, wind: 0.3, gust: 0.25, echo: 0.6 }) });
  PLACES.h_I_hollows = Object.assign(iron(PLACES.h_hollows, { motes: 'mist', fog: 0.033 }), { name: PLACES.h_hollows.name, audio: Object.assign({}, PLACES.h_hollows.audio, { sea: 0.15, horn: 0.15, birds: 'crow', rumble: 0.25, hiss: 0.3, hammer: 0.25, bells: 0.1, wind: 0.55, echo: 0.6 }) });
  // the Haar in Ruin: late afternoon after everyone left, the mist thinner and blue-grey, the sun low and warm through it,
  // fireweed seed in the air; the sea heard further off, the wind, rust working in it, birds back; no yard, no horn
  const ruin = (P, o, au) => Object.assign(iron(P, Object.assign({ motes: 'dust', moteCol: hex(0xeae6dc), grade: [1.01, 1.0, 1.0], grass: hex(0x5e7a40), moss: 0.9, flower: hex(0xb0508a), flowers: 0.6 }, o)), { audio: Object.assign({}, P.audio, { horn: 0, hiss: 0, hammer: 0, bells: 0, rumble: 0 }, au) });
  const dusk = { zenith: hex(0x55606a), horizon: hex(0xb4b8b8), abyss: hex(0x2a3236), sun: hex(0xf0d2a4), sunDir: [0.62, 0.27, -0.74], sunI: 0.9, amb: hex(0x8a949c), ambI: 1.1, ground: hex(0x2a3236), wall: hex(0x50585a), far: hex(0x5e686c) };
  Object.assign(PLACES, {
    h_R_shoals: ruin(PLACES.shoals, Object.assign({}, dusk, { fog: 0.0323, fogFall: 0.01, plat: hex(0x948e84) }), { sea: 0.55, wind: 0.55, gust: 0.5, birds: 'gull', rust: 0.75, echo: 0.4 }),
    h_R_harbour: ruin(PLACES.harbour, Object.assign({}, dusk, { fog: 0.0285, fogFall: 0.012, plat: hex(0xa29c90) }), { sea: 0.45, wind: 0.5, gust: 0.4, birds: 'gull', rust: 0.55, echo: 0.45 }),
  });
  PLACES.h_R_shoals.name = 'The Drowned Yard'; PLACES.h_R_harbour.name = 'Saltgrave, Empty';
  PLACES.h_R_shoals.low = { n: 0, to: 'h_R_harbour' };
  PLACES.h_R_town = Object.assign({}, PLACES.h_R_harbour, { name: 'Saltgrave, Empty', audio: Object.assign({}, PLACES.h_R_harbour.audio, { sea: 0.25, wind: 0.45, gust: 0.35, birds: 'crow', insects: 0.3, rust: 0.3, echo: 0.65 }) });
  PLACES.h_R_hollows = Object.assign(ruin(PLACES.h_hollows, { fog: 0.0285, sunDir: [0.62, 0.3, -0.72], sun: hex(0xf0d2a4), sunI: 1.0 }, { sea: 0.1, wind: 0.55, gust: 0.45, birds: 'song', insects: 0.45, rust: 0.25, echo: 0.6 }), { name: PLACES.h_hollows.name });
  PLACES.h_R_tower = Object.assign({}, PLACES.h_tower, { name: 'The Broken Tower', look: Object.assign({}, PLACES.h_tower.look, { sun: hex(0xf6d8a8), sunDir: [0.6, 0.22, -0.77], horizon: hex(0xe8d6c4) }), audio: Object.assign({}, PLACES.h_tower.audio, { rust: 0.35 }) });
  // the Haar in Sail: a clear morning haar, the sun low and pale through it, the town limewashed; rigging creaking in
  // the swell, gulls, the chapel's bell, mallets and adzes on the slips; in the hills, sheep, the mill's sails, picks
  const sail = (P, o, au) => Object.assign(iron(P, Object.assign({ motes: 'mist', moteCol: hex(0xf0ece2), grade: [1.0, 1.0, 1.01], grass: hex(0x74864e) }, o)), { audio: Object.assign({}, P.audio, { horn: 0, hiss: 0, hammer: 0, rumble: 0, rust: 0 }, au) });
  const morn = { zenith: hex(0x6a7a88), horizon: hex(0xc4c6c0), abyss: hex(0x2e383c), sun: hex(0xf2e6c8), sunDir: [-0.55, 0.32, -0.77], sunI: 0.85, amb: hex(0x949ca2), ambI: 1.2, ground: hex(0x2e383c), wall: hex(0x585e5c), far: hex(0x667074) };
  Object.assign(PLACES, {
    h_S_shoals: sail(PLACES.shoals, Object.assign({}, morn, { fog: 0.0336, fogFall: 0.01, plat: hex(0x9e988a) }), { sea: 0.9, wind: 0.45, gust: 0.4, birds: 'gull', creak: 0.8, bells: 0.15, tools: 0.2, echo: 0.4 }),
    h_S_harbour: sail(PLACES.harbour, Object.assign({}, morn, { fog: 0.03, fogFall: 0.012, plat: hex(0xb0a894) }), { sea: 0.6, wind: 0.35, gust: 0.3, birds: 'gull', creak: 0.6, bells: 0.3, tools: 0.6, echo: 0.45 }),
  });
  PLACES.h_S_shoals.name = 'The Roads'; PLACES.h_S_harbour.name = 'Saltgrave Harbour';
  PLACES.h_S_shoals.low = { n: 0, to: 'h_S_harbour' };
  PLACES.h_S_town = Object.assign({}, PLACES.h_S_harbour, { name: 'Saltgrave', audio: Object.assign({}, PLACES.h_S_harbour.audio, { sea: 0.3, creak: 0.2, bells: 0.45, tools: 0.45, birds: 'gull', wind: 0.3, gust: 0.25, echo: 0.6 }) });
  PLACES.h_S_hollows = Object.assign(sail(PLACES.h_hollows, { fog: 0.03, sunDir: [-0.55, 0.36, -0.75], sun: hex(0xf2e6c8), sunI: 0.95 }, { sea: 0.12, wind: 0.55, gust: 0.4, birds: 'song', insects: 0.3, creak: 0.15, tools: 0.35, bells: 0.08, echo: 0.6 }), { name: PLACES.h_hollows.name });
  PLACES.h_S_tower = Object.assign({}, PLACES.h_tower, { name: 'The Signal Tower', look: Object.assign({}, PLACES.h_tower.look, { sun: hex(0xf4ead0), sunDir: [-0.55, 0.3, -0.78], horizon: hex(0xe4e2da) }), audio: Object.assign({}, PLACES.h_tower.audio, { creak: 0.2 }) });
  // The Fells: the mountain's stretches by their own names, each of its own rock: the light and the sound of the day
  // are the mountain's; the stone, what grows on it and what lives there their own. Nothing on them was built. Each
  // rock comes in three colours (wall and walls), in patches and beds across its stretch.
  const FELL = { cistern: 'f_skerries', galleries: 'f_causeway', aviary: 'f_tors', foundry: 'f_rift', choir: 'f_clints', glass: 'f_slabs', crown: 'f_blocks', summit: 'f_summit' };
  const fellWay = (W) => W && Object.assign({}, W, { to: FELL[W.to] || null });
  const fell = (id, name, o, au) => {
    const P = PLACES[id];
    return Object.assign({}, P, {
      name, low: fellWay(P.low), high: fellWay(P.high), hidden: fellWay(P.hidden),
      look: Object.assign({}, P.look, { flags: 0, ruins: 0, falls: 0, sing: false, nests: false, sulfur: 0, underglow: 0, steam: 0, ice: false, veg: 'none', vegN: 0 }, o),
      audio: Object.assign({}, P.audio, { bells: 0, chant: 0, sing: false }, o && o.birds ? { birds: o.birds } : {}, au),
    });
  };
  Object.assign(PLACES, {
    // dark slate, yellow lichen above the tide, thrift
    f_skerries: fell('cistern', 'The Skerries', {
      wall: hex(0x4a5560), walls: [hex(0x6e5a4e), hex(0x55624a)], plat: hex(0x56606a), hold: hex(0x6c7680), far: hex(0x4e5a62), rock: 'slate', moss: 0.35, grass: hex(0x6e8a4a), soil: hex(0x7a6e58),
      accent: hex(0xe0b828), lichen: 0.55, flower: hex(0xe890b0), flowers: 0.35, wet: 0.8, motes: 'mist', moteCol: hex(0xe8eeee), birds: 'gull',
    }, { water: 0.3, sea: 0.8 }),
    // cool black basalt, orange lichen, turf and sea campion on the tops
    f_causeway: fell('galleries', 'The Causeway', {
      wall: hex(0x34363c), walls: [hex(0x4e3830), hex(0x323e4a)], plat: hex(0x3e4046), hold: hex(0x54565c), far: hex(0x3a3c44), rock: 'basalt', moss: 0.45, grass: hex(0x6a9a3c), soil: hex(0x4a3a2c),
      accent: hex(0xe8782a), lichen: 0.6, flower: hex(0xf4f0e4), flowers: 0.3, motes: 'dust', birds: 'swift',
    }, { insects: 0.3 }),
    // brown gritstone on heather moor, a twisted rowan here and there
    f_tors: fell('aviary', 'The Tors', {
      wall: hex(0xa88a62), walls: [hex(0xa07a78), hex(0x8e8e6c)], plat: hex(0xb0946c), hold: hex(0xc4a880), far: hex(0x9a7e5a), rock: 'sandstone', moss: 0.3, grass: hex(0x7a5a5e), soil: hex(0x5a4230),
      accent: hex(0xc8c45a), lichen: 0.35, flower: hex(0xb05ab0), flowers: 0.55, veg: 'dead', vegN: 0.12, motes: 'dust', moteCol: hex(0xfff0d8), birds: 'crow',
    }, { insects: 0.4, wind: 0.6 }),
    // red-brown weathered lava under grey-green moss, steaming
    f_rift: fell('foundry', 'The Rift', {
      wall: hex(0x3a2c28), walls: [hex(0x54422a), hex(0x30343a)], plat: hex(0x443430), hold: hex(0x5a4a44), far: hex(0x3c302c), rock: 'basalt', moss: 0.9, grass: hex(0x8a9a6a), soil: hex(0x5e3a2a),
      accent: hex(0xd0c040), lichen: 0.15, flower: hex(0xd0c040), flowers: 0.05, steam: 1, motes: 'ash', birds: 'none',
    }, { rumble: 0.5, hiss: 0.6 }),
    // pale limestone, ferns in the grikes, ash trees
    f_clints: fell('choir', 'The Clints', {
      wall: hex(0xc4c2b8), walls: [hex(0xcdbd9e), hex(0xa6b0b6)], plat: hex(0xcac8be), hold: hex(0xdad8ce), far: hex(0xb4b2aa), rock: 'limestone', moss: 0.35, grass: hex(0x5a9a3a), soil: hex(0x6a5a40),
      accent: hex(0x8a9a5a), lichen: 0.4, flower: hex(0xc03a8a), flowers: 0.25, veg: 'broadleaf', vegN: 0.22, motes: 'petal', moteCol: hex(0xffffff), birds: 'song', wet: 0.1,
    }, { insects: 0.5, water: 0.25 }),
    // pink granite polished by the ice, deer grass, snow in the hollows
    f_slabs: fell('glass', 'The Slabs', {
      wall: hex(0xb09a92), walls: [hex(0x9ca4aa), hex(0xbca886)], plat: hex(0xb8a49c), hold: hex(0xc8b6ae), far: hex(0xa08c86), rock: 'granite', moss: 0.1, grass: hex(0xa89a5a), soil: hex(0x6a645e),
      accent: hex(0xc8d0b0), lichen: 0.25, flower: hex(0xf6f4ee), flowers: 0.2, snow: 0.45, wet: 0.3, birds: 'none',
    }),
    // mid-grey frost-broken granite crusted with yellow-green map lichen
    f_blocks: fell('crown', 'The Blockfield', {
      wall: hex(0x6c6a66), walls: [hex(0x7e6c5c), hex(0x5c686e)], plat: hex(0x76746e), hold: hex(0x8a8882), far: hex(0x66645e), rock: 'granite', moss: 0.05, grass: hex(0x9a8a50), soil: hex(0x5e5446),
      accent: hex(0xb8d040), lichen: 0.75, flower: hex(0xf2efe0), flowers: 0.05, snow: 0.1, birds: 'crow',
    }),
    f_summit: fell('summit', 'The Summit'),
  });
  PA.FELL = FELL;
  for (const k in PLACES) PLACES[k].id = k;

  // lamp colours by way on
  PA.EXIT = { low: { color: hex(0xffb056) }, high: { color: hex(0xa8d4ff) }, hidden: { color: hex(0xb48cff) }, lamp: { color: hex(0xfff2d0) } };
  PA.PLACES = PLACES;
  PA.hex = hex;
})(typeof globalThis !== 'undefined' ? globalThis : this);
