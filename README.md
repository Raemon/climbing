# Onsight

A first-person climbing game. Each run is generated from a seed, you get one life, and every route ends at the same summit.

The mountain is one island massif, grown from the seed. It rises from the shore through terraces, cliffs full of swallows, sulfur vents, a hermitage, an icefall and a long ridge to a fire on the summit. Nothing on it is laid out for you: the holds are whatever edges the rock happens to have, and the way up is wherever you find one.

### How the mountain is made

- **Shape.** A warped, lobed cone with ridged noise on it, then an erosion filter after [runevision's](https://blog.runevision.com/2026/03/fast-and-gorgeous-erosion-filter.html): per octave, stripes laid along the downhill direction carve gullies, and each octave's crests and creases decide where the next, smaller gullies may run.
- **Cliff bands.** Tilted strata steepen into cliffs where a slow noise says the rock is hard and fade back into slopes where it is soft. The soft places are the breaks in a band.
- **Voxels.** The heightfield is read as a 3D density and cut into voxels half a metre across and a quarter metre tall. On steep ground the rock is first pushed in and out by bedding planes (which step back at the top of each bed), lumps and vertical joints. Each voxel's open sides are then trimmed to where the surface crosses, so neighbouring layers differ by anything from a hair to a hand's depth. Rock that does not join the ground is removed.
- **Holds.** Holds are not placed. Every top edge with air in front of it is a hold, and how deep it is decides its class: jugs where a bed steps back, crimps where two layers nearly line up, nothing where they do.
- **Streaming.** The rock is grown in 16 m tiles around the climber, a few milliseconds a frame. Beyond them, a coarse mesh of the whole mountain is drawn, and it hides itself tile by tile as the detailed rock arrives.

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

- `src/core.js`, `noise.js`, `world.js`, `player.js`, `places.js`, `terrain.js`, `region.js`: the simulation. Runs in Node with no browser. `terrain.js` is the mountain: heightfield, erosion, strata, and one tile of voxels at a time (collision boxes and the mesh). `region.js` keeps the tiles around the climber standing and recomputes the ledges along their seams.
- `src/rock.js`: the stone shader (and box-to-rock meshing for the few built things).
- `src/life.js`: trees, grass, birds, flags, bridges, waterfalls, fires, smoke and other travellers.
- `src/hands.js`, `render.js`, `audio.js`, `game.js`: drawing, sound, input, screens.
- `src/shell.html`: the page the scripts are folded into.

## Tests

```bash
npm test
```

Runs the movement, climbing, click-versus-hold, terrain and streaming checks. `t_gen.js` checks that the rock is deterministic, that you can stand at the start, and that holds of every class grow. `t_chain.js` walks from shore to summit and checks that the streamed ledges match a fresh pass. `node test/t_holds.js` sends a greedy climber up steep faces it finds and reports how far it gets. The `test/p_*.js` scripts drive the built page in a browser and need Playwright: `node test/probe.js test/p_world.js` photographs the mountain at several heights.
