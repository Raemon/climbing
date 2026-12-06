// places.js — the levels of the building, how they connect, and how each one looks and sounds. Pure data.
(function (root) {
  'use strict';
  const PA = root.PA;
  const hex = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

  // Exits: low = normal route (long, gentle, amber lanterns). high = direct (short, severe, blue). hidden = unmarked; found, not shown.
  const PLACES = {
    cistern: {
      name: 'Sump', tier: 1, alt: 0,
      diff: [0.2, 2.3],
      low: { n: 11, to: 'galleries' }, high: { at: 5, n: 6, plus: 2.4, to: 'aviary' }, hidden: { at: 2, n: 3, plus: 3.2, lock: 'drop', to: 'choir' },
      intro: ['gap', 'wall', 'stairs', 'traverse', 'fork', 'wallrun', 'pillars'],
      links: { gap: 3, pillars: 2.5, stairs: 2, wall: 3, traverse: 1.5, beam: 1.2, duct: 1.2, drop: 1, wallrun: 1, monkey: 0.6, holds: 0.6 },
      look: {
        zenith: hex(0x0a1820), horizon: hex(0x5a8582), abyss: hex(0x04121a), sun: hex(0xbfe6dc), sunDir: [-0.45, 0.62, 0.64],
        sunI: 2.2, amb: hex(0x40606a), ambI: 0.75, ground: hex(0x0c2a30),
        fog: 0.0105, fogFall: 0.012, wall: hex(0x66736f), plat: hex(0x76827d), hold: hex(0xcfd8cc), far: hex(0x56635f), trim: hex(0x2c3a3a),
        motes: 'dust', moteCol: hex(0xa8d8c8), water: true, stars: 0.0, grade: [0.94, 1.02, 1.06], exposure: 1.0, wet: 0.5,
      },
      audio: { root: 38, scale: [0, 3, 5, 7, 10, 12, 15], wind: 0.25, drip: 1, tone: 'glass', tempo: 0.7 },
    },
    galleries: {
      name: 'Arcade', tier: 2, alt: 140,
      diff: [2.0, 4.2],
      low: { n: 11, to: 'foundry' }, high: { at: 4, n: 6, plus: 2.2, to: 'choir' },
      links: { gap: 2, pillars: 1.5, wall: 2, holds: 1.5, traverse: 3, wallrun: 3, beam: 1.5, duct: 1, kick: 1, catchgap: 1, stairs: 1, drop: 0.8 },
      look: {
        zenith: hex(0x5d6a7c), horizon: hex(0xe0cfa8), abyss: hex(0x8a8170), sun: hex(0xffe2b0), sunDir: [0.62, 0.38, 0.68],
        sunI: 3.0, amb: hex(0x8e98a8), ambI: 0.8, ground: hex(0x6a5f4c),
        fog: 0.0085, fogFall: 0.006, wall: hex(0xb3aa98), plat: hex(0xc2b9a6), hold: hex(0xf2ecdc), far: hex(0xa39a88), trim: hex(0x6e6658),
        motes: 'dust', moteCol: hex(0xfff0c8), stars: 0, grade: [1.04, 1.0, 0.94], exposure: 0.92, wet: 0.0,
      },
      audio: { root: 41, scale: [0, 2, 3, 7, 9, 12, 14], wind: 0.4, tone: 'bell', tempo: 0.8 },
    },
    aviary: {
      name: 'Pigeon Loft', tier: 2, alt: 150, special: true,
      diff: [3.2, 5.4],
      low: { n: 10, to: 'foundry' }, high: { at: 3, n: 6, plus: 2.0, to: 'glass' },
      links: { beam: 3, monkey: 3, gap: 2.5, pillars: 3, catchgap: 2, wallrun: 1.5, holds: 1.5, wall: 1, drop: 1.5, kick: 0.6 },
      look: {
        zenith: hex(0x191630), horizon: hex(0xb47c8c), abyss: hex(0x1c1228), sun: hex(0xffb49a), sunDir: [-0.7, 0.2, 0.68],
        sunI: 2.6, amb: hex(0x5a4c78), ambI: 0.85, ground: hex(0x2a1c30),
        fog: 0.0075, fogFall: 0.008, wall: hex(0x5b5368), plat: hex(0x6a6078), hold: hex(0xe6d2d8), far: hex(0x4b4458), trim: hex(0x2a2434),
        motes: 'petal', moteCol: hex(0xffc8d0), birds: true, cages: true, stars: 0.5, grade: [1.03, 0.97, 1.05], exposure: 1.0, wet: 0.0,
      },
      audio: { root: 43, scale: [0, 2, 5, 7, 9, 12, 14], wind: 0.5, tone: 'flute', tempo: 0.9 },
    },
    foundry: {
      name: 'Boiler House', tier: 3, alt: 290,
      diff: [4.0, 6.2],
      low: { n: 11, to: 'glass' }, high: { at: 4, n: 6, plus: 2.0, to: 'crown' },
      links: { holds: 3, wall: 1.5, duct: 2.5, traverse: 2, monkey: 2, wallrun: 1.5, kick: 1.5, gap: 1.5, dyno: 0.6, drop: 1, beam: 1, pillars: 1 },
      look: {
        zenith: hex(0x0b090b), horizon: hex(0x4a2e26), abyss: hex(0xd0561a), sun: hex(0xff9a5a), sunDir: [0.3, 0.75, -0.58],
        sunI: 1.3, amb: hex(0x4a3a3a), ambI: 0.7, ground: hex(0xc04a14),
        fog: 0.0095, fogFall: 0.02, wall: hex(0x4b403b), plat: hex(0x574a44), hold: hex(0xc9b8a6), far: hex(0x3a302c), trim: hex(0x1c1614),
        motes: 'ember', moteCol: hex(0xff8a3a), stars: 0, grade: [1.06, 0.98, 0.9], exposure: 1.1, wet: 0.0, underglow: 1.4,
      },
      audio: { root: 36, scale: [0, 1, 5, 7, 8, 12, 13], wind: 0.3, tone: 'iron', tempo: 0.6, rumble: 1 },
    },
    choir: {
      name: 'Belfry', tier: 3, alt: 300, special: true,
      diff: [5.0, 7.0],
      low: { n: 10, to: 'glass' }, high: { at: 3, n: 6, plus: 1.8, to: 'crown' },
      links: { holds: 3, traverse: 2.5, monkey: 2, dyno: 1.5, wallrun: 2, catchgap: 1.5, gap: 1, pillars: 1.5, beam: 1, kick: 1 },
      look: {
        zenith: hex(0x04061a), horizon: hex(0x2c4374), abyss: hex(0x02030c), sun: hex(0xc8d8ff), sunDir: [0.2, 0.8, 0.56],
        sunI: 2.0, amb: hex(0x3a4a80), ambI: 0.9, ground: hex(0x0a1030),
        fog: 0.007, fogFall: 0.007, wall: hex(0x76829c), plat: hex(0x8490aa), hold: hex(0xeef2ff), far: hex(0x5a6684), trim: hex(0x2a3250),
        motes: 'spark', moteCol: hex(0xbfe0ff), stars: 1.0, aurora: 1, grade: [0.95, 1.0, 1.08], exposure: 1.05, wet: 0.0, sing: true,
      },
      audio: { root: 45, scale: [0, 2, 4, 7, 9, 12, 14, 16], wind: 0.35, tone: 'bell', tempo: 1.0, sing: true },
    },
    glass: {
      name: 'Cold Store', tier: 4, alt: 450,
      diff: [6.0, 8.0],
      low: { n: 11, to: 'crown' }, hidden: { at: 3, n: 3, plus: 2.0, lock: 'dyno', to: 'summit' },
      links: { holds: 3.5, dyno: 2, traverse: 2, wallrun: 2.5, catchgap: 2, kick: 1.5, pillars: 1.5, beam: 2, monkey: 1.5, gap: 1 },
      look: {
        zenith: hex(0x8ea6c0), horizon: hex(0xe9eff4), abyss: hex(0xb4c6d6), sun: hex(0xffffff), sunDir: [-0.3, 0.55, -0.78],
        sunI: 2.6, amb: hex(0xa8bcd0), ambI: 1.0, ground: hex(0x90a8c0),
        fog: 0.012, fogFall: 0.004, wall: hex(0x9fb6c8), plat: hex(0xb0c6d6), hold: hex(0xffffff), far: hex(0x94aabd), trim: hex(0x5a7088),
        motes: 'snow', moteCol: hex(0xffffff), stars: 0, grade: [0.96, 1.0, 1.05], exposure: 0.85, wet: 0.7, ice: true,
      },
      audio: { root: 48, scale: [0, 2, 7, 9, 12, 14, 19], wind: 0.9, tone: 'glass', tempo: 0.6 },
    },
    crown: {
      name: 'Roof', tier: 5, alt: 600,
      diff: [7.2, 9.2],
      low: { n: 12, to: 'summit' },
      links: { holds: 4, dyno: 2.5, traverse: 2.5, wallrun: 2, monkey: 2, catchgap: 2, kick: 1.5, beam: 1.5, pillars: 1 },
      look: {
        zenith: hex(0x22305a), horizon: hex(0xf4b47a), abyss: hex(0xdcae90), sun: hex(0xffd29a), sunDir: [0.75, 0.16, 0.64],
        sunI: 3.4, amb: hex(0x6a78a8), ambI: 0.85, ground: hex(0xc89878),
        fog: 0.0045, fogFall: 0.03, wall: hex(0xbfa48c), plat: hex(0xccb29a), hold: hex(0xfff4e2), far: hex(0xa88e7a), trim: hex(0x6a5648),
        motes: 'dust', moteCol: hex(0xffe0b0), stars: 0.35, clouds: true, grade: [1.05, 1.0, 0.96], exposure: 0.9, wet: 0.0,
      },
      audio: { root: 40, scale: [0, 2, 4, 7, 9, 11, 12, 14], wind: 0.7, tone: 'bell', tempo: 0.9 },
    },
    summit: {
      name: 'Lamp Room', tier: 6, alt: 760, final: true,
      diff: [1, 1],
      low: { n: 0, to: null },
      links: { stairs: 1 },
      look: {
        zenith: hex(0x101c44), horizon: hex(0xffd9a8), abyss: hex(0xeec4a0), sun: hex(0xfff0d0), sunDir: [0.0, 0.3, 0.95],
        sunI: 3.0, amb: hex(0x8088b0), ambI: 1.0, ground: hex(0xd8b090),
        fog: 0.004, fogFall: 0.03, wall: hex(0xd8c4ac), plat: hex(0xe4d2ba), hold: hex(0xffffff), far: hex(0xc0a890), trim: hex(0x806a58),
        motes: 'spark', moteCol: hex(0xfff0c0), stars: 0.6, clouds: true, grade: [1.04, 1.0, 0.97], exposure: 0.95, wet: 0.0,
      },
      audio: { root: 45, scale: [0, 4, 7, 11, 12, 14, 16], wind: 0.5, tone: 'bell', tempo: 1.2 },
    },
  };
  for (const k in PLACES) PLACES[k].id = k;

  // beacon colours by exit kind
  PA.EXIT = { low: { color: hex(0xffb056) }, high: { color: hex(0xa8d4ff) }, hidden: { color: hex(0xb48cff) }, lamp: { color: hex(0xfff2d0) } };
  PA.PLACES = PLACES;
  PA.hex = hex;
})(typeof globalThis !== 'undefined' ? globalThis : this);
