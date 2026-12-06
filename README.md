# Onsight

A first-person climbing game. Each run is generated from a seed, you get one life, and every route ends at the same summit.

Play it at https://raemon.github.io/climbing/

## Controls

| | |
|---|---|
| Move | W A S D |
| Look | Mouse |
| Left hand / right hand | Left / right mouse button (or Q / E). Hold it to hang on, or click to take a hold and click again to let go. |
| Jump | Space |
| Crouch, slide, roll | Shift |
| Map | Tab |
| View: from the eye, or over the shoulder | V |
| Pause | Esc |

You have a whole body in either view: arms of a fixed length from real shoulders, hips, legs, and feet that stand on what is under them. A hand on a hold stays on it and the body comes to the hand. Over the shoulder, the crosshair still picks the hold: it is the edge under the crosshair that a hand goes to.

How long a hand lasts depends on what it is holding: a full edge, half an edge, or fingertips, with two fingers or four, with one hand or two, and whether your feet are on anything.

## Build

```bash
node build.js
```

This folds `src/` into a single `index.html`. There are no dependencies to install; three.js is loaded from a CDN at runtime.

## Publishing

GitHub Pages serves the `gh-pages` branch, which holds only the built `index.html`. `vercel.json` describes the same build for Vercel: `node build.js dist`, served from `dist/`.

## Layout

- `src/core.js`, `world.js`, `player.js`, `places.js`, `gen.js`: the simulation. Runs in Node with no browser.
- `src/body.js`: the climber's skeleton, laid under the simulation's eye each frame: trunk, shoulders, limbs that keep their length, feet that plant. Also runs in Node.
- `src/hands.js`, `figure.js`, `render.js`, `audio.js`, `game.js`: drawing, sound, input, camera, screens.
- `src/shell.html`: the page the scripts are folded into.

## Tests

```bash
npm test
```

Runs the movement, climbing, click-versus-hold, level-generation, skeleton and crosshair checks. `node test/bot.js 1,2,3 0.3 all` sends a scripted climber over every link of every place for the given seeds. The `test/p_*.js` scripts drive the built page in a browser and need Playwright.
