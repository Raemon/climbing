# Onsight

A first-person climbing game. Each run is generated from a seed, you get one life, and every route ends at the same summit.

The mountain is one continuous place. It rises from a flooded gorge through terraces, cliffs full of swallows, sulfur vents, a hermitage, an icefall and a long ridge to the summit, and the next stretch of rock grows out of the one you are on as you near it. Not all of it is there for you: there are holds that lead nowhere, ledges that happen to go somewhere, ruins, rope bridges, beacons, and other travellers on their own way up.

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
| Pause | Esc |

How long a hand lasts depends on what it is holding: a full edge, half an edge, or fingertips, with two fingers or four, with one hand or two, and whether your feet are on anything.

## Build

```bash
node build.js
```

This folds `src/` into a single `index.html`. There are no dependencies to install; three.js is loaded from a CDN at runtime.

## Publishing

GitHub Pages serves the `gh-pages` branch, which holds only the built `index.html`. Every push to `main` runs `npm test`, builds the page and publishes it there (`.github/workflows/publish.yml`); a failing test stops the publish. It can also be run by hand from the Actions tab. `vercel.json` describes the same build for Vercel: `node build.js dist`, served from `dist/`.

## Layout

- `src/core.js`, `world.js`, `player.js`, `places.js`, `gen.js`, `region.js`: the simulation. Runs in Node with no browser. `gen.js` grows one stretch of mountain; `region.js` keeps the stretches around the climber standing and stitches new ones on ahead.
- `src/rock.js`: turns the collision boxes into weathered rock meshes, and the stone shader.
- `src/life.js`: trees, grass, birds, flags, bridges, waterfalls, fires, smoke and other travellers.
- `src/hands.js`, `render.js`, `audio.js`, `game.js`: drawing, sound, input, screens.
- `src/shell.html`: the page the scripts are folded into.

## Tests

```bash
npm test
```

Runs the movement, climbing, click-versus-hold, level-generation and streaming checks (`t_chain.js` raises stretch after stretch and checks each one stitches onto the last). `node test/bot.js 1,2,3 0.3 all` sends a scripted climber over every link of every place for the given seeds. The `test/p_*.js` scripts drive the built page in a browser and need Playwright.
