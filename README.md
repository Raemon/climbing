# Onsight

A first-person climbing game. Each run is generated from a seed, you get one life, and every route ends at the same summit.

## Controls

| | |
|---|---|
| Move | W A S D |
| Look | Mouse |
| Left hand / right hand | Left / right mouse button (or Q / E) |
| Jump | Space |
| Crouch, slide, roll | Shift |
| Map | Tab |
| Pause | Esc |

How long a hand lasts depends on what it is holding: a full edge, half an edge, or fingertips, with two fingers or four, with one hand or two, and whether your feet are on anything.

## Build

```bash
node build.js
```

This folds `src/` into a single `index.html`. There are no dependencies to install; three.js is loaded from a CDN at runtime. Vercel runs `node build.js dist` and serves `dist/`.

## Layout

- `src/core.js`, `world.js`, `player.js`, `places.js`, `gen.js`: the simulation. Runs in Node with no browser.
- `src/hands.js`, `render.js`, `audio.js`, `game.js`: drawing, sound, input, screens.
- `src/shell.html`: the page the scripts are folded into.

## Tests

```bash
npm test
```

Runs the movement, climbing and level-generation checks. `node test/bot.js 1,2,3 0.3 all` sends a scripted climber over every link of every place for the given seeds. The `test/p_*.js` scripts drive the built page in a browser and need Playwright.
