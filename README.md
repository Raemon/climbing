# Onsight

A climbing game, played through the climber's eyes or from just behind them. Each run is generated from a seed, you get one life, and every route ends at the same summit.

The mountain is one island massif, grown from the seed. It rises from the shore through terraces, cliffs full of swallows, sulfur vents, a hermitage, an icefall and a long ridge to a fire on the summit. Nothing on it is laid out for you: the holds are whatever edges the rock happens to have, and the way up is wherever you find one.

### How the mountain is made

- **Shape.** A warped, lobed cone with ridged noise on it, then an erosion filter after [runevision's](https://blog.runevision.com/2026/03/fast-and-gorgeous-erosion-filter.html): per octave, stripes laid along the downhill direction carve gullies, and each octave's crests and creases decide where the next, smaller gullies may run.
- **Bands.** The slope is read as a stack of bands, each with its own height drawn once per seed. Most end in a riser: a cliff at least 5 m tall, too tall to get up by jumping, kicking off it and vaulting, so getting up one always takes your hands. Some bands are hillside instead, and are merely steep ground that you can walk and scramble up. Crevasses split some benches lengthwise, narrow enough to leap or wide enough that you have to climb down and out. Up on the ridge they come more often.
- **Faces.** A riser stands straight or leans out as it rises, and nothing on it sticks out far enough to stand on. Most holds are cut in. Pockets take the whole hand. Seams run sideways for shuffling. Insets are slots as deep as a fingertip, half a pad or a whole hand, and some are only wide enough for two fingers. Nubs stand out of the faces of risers, crevasse walls and steep hillside: knobs as deep as a fingertip, half a pad or a hand, and now and then a long, shallow flake to shuffle along. They are too narrow to stand on but enough to grab, and a toe can rest on one while you hang. In some places holds are so far apart that you have to throw for the next one. The bottom of some faces is blank, so you jump for the first hold or kick off the wall to reach it.
- **Voxels.** The heightfield is read as a 3D density and cut into voxels half a metre across and a quarter metre tall. Each voxel's open sides are trimmed to where the surface crosses. An open side never reaches out further than the rock above it, which is what keeps lips off the faces.
- **Holds.** Holds are not placed. Every top edge with air in front of it is a hold, and the room behind it decides its class: full, half or tips.
- **Ruins.** A site every 24 m may have something built on it, each piece assembled from parts and then decayed: halls, towers, ramparts, colonnades, arches, huts and stubs of wall out on the benches. Against the risers stand climbing trees, crawl caves with rung shafts, dressed-stone facings and scaffolds of beams. Across crevasses there are span walls, bar crossings and broken bridges. Between them they call for wallruns, bar swings, crouching through low doors and culverts, kicks and leaps. The ridge, where little else fits, gets more of them.
- **The look.** The mountain is drawn like a flat vector illustration inked by hand. Every face is a solid fill: a side the sun misses is a medium shade of its colour, leaning a little to the sky's hue, and a side the sun reaches is lighter the more squarely it meets it. A top is always lighter than any side in the same light, so you can tell at a glance whether you are looking at a top or a wall, and an underside is darker. The two flanks turned across the sun differ a touch, so the sides of a block always tell apart. Each surface keeps to a main colour, a second where something grows on it, and at most one accent. Rock is the stretch's stone, mossed in its green and spotted with lichen, or at the vents crusted with sulfur. Ground is its soil, grassed in the same green, with flowers all of one colour. Cut stone is a shade of the stretch's own stone, and snow is white. Heavy ink goes round whatever stands in front of something behind it and along the outer edges of blocks, with a lighter line in inner corners. The lines are weightier the nearer they are. Thin lines are drawn on the world at their real size: plates, beds, column joints and cracks in the rock, grit and ringed pebbles in the soil, blade strokes in the grass, the joints of dressed stone. Light strokes go in among them: the lit lip of a crack or seam, a glint on a pebble or a grain of quartz, light hatching, light blades of grass. They show brighter in the sun. A mark too small to see gives way to its own average colour, and the finer marks fade gently into the fill with distance, so nothing jumps as you come nearer. With distance the air takes over. The ink stops being black and becomes a deeper shade of the colour it bounds. The inner lines give out before the outlines do. A far ridge catches a pale rim of mist where something nearer stands across it, so each plane stands off the one behind. Fire, lamps and the marks of where a hand will go are the only things that glow.
- **Streaming.** The rock is grown in 16 m tiles around the climber, a few milliseconds a frame. Beyond them, a coarse mesh of the whole mountain is drawn, and it hides itself tile by tile as the detailed rock arrives.

Play it at https://raemon.github.io/climbing/

## Controls

| | |
|---|---|
| Move | W A S D |
| Run | Shift |
| Look | Mouse |
| Left hand / right hand | Left / right mouse button (or Q / E). Click a free hand to take the hold you look at. Click a holding hand to let go with it; it then follows your eye along the rock until you click it again to place it. |
| Jump | Space |
| Crouch, slide, roll | Ctrl (or C) |
| Through the eyes / from behind | P |
| Map | Tab |
| Pause | Esc (and Esc again to carry on) |

On the wall, a hand never crosses the other one, and letting go of a hold turns the view toward where the free hand could go next, past the hand still holding on. On rock too steep to walk upright, the climber bends over and puts a hand down ahead. Because Ctrl+W closes a browser tab before the page can stop it, the page asks before it is closed mid-climb.

How long a hand lasts depends on what it is holding: a full edge, half an edge, or fingertips, with two fingers or four, with one hand or two, and whether your feet are on anything.

## Build

```bash
node build.js
```

This folds `src/` into a single `index.html`. There are no dependencies to install; three.js is loaded from a CDN at runtime.

## Publishing

GitHub Pages serves the `gh-pages` branch, which holds only the built `index.html`. Every push to `main` runs `npm test`, builds the page and publishes it there (`.github/workflows/publish.yml`); a failing test stops the publish. It can also be run by hand from the Actions tab. `vercel.json` describes the same build for Vercel: `node build.js dist`, served from `dist/`.

## Layout

- `src/core.js`, `noise.js`, `world.js`, `player.js`, `places.js`, `ruins.js`, `terrain.js`, `region.js`: the simulation. Runs in Node with no browser. `terrain.js` is the mountain: heightfield, erosion, bands and faces, and one tile of voxels at a time (collision boxes and the mesh). `ruins.js` decides what is built on each site and rasterises it into the voxels. `region.js` keeps the tiles around the climber standing and recomputes the ledges along their seams.
- `src/rock.js`: the stone shader (and box-to-rock meshing for the few built things).
- `src/life.js`: trees, grass, birds, flags, bridges, waterfalls, fires, smoke and other travellers.
- `src/hands.js`: the arms and hands: where each hand goes (on a hold, reaching, following the eye, swinging at the side, planted on steep rock) and how it is curled.
- `src/body.js`: the rest of the climber: head, tunic, belt, legs and boots, and a scarf. The body hangs from the eye the simulation moves; the legs find ground, footholds or the wall for the feet, and the shoulders it makes are where the arms hang from.
- `render.js`, `audio.js`, `game.js`: drawing, sound, input, the camera (through the eye, or from behind with the rock pushing it in) and screens.
- `src/shell.html`: the page the scripts are folded into.

## Tests

```bash
npm test
```

Runs the movement, climbing, click-versus-hold, terrain and streaming checks. `t_gen.js` checks that the rock is deterministic, that you can stand at the start, and that holds of every class grow, and that nubs grow too and are never deep or solid enough to stand on. `t_nub.js` finds nubs over open ground and checks that a body dropped down the face slides past one, that a body standing under one can take it with a click, and that a climber hanging from one can go on up. `t_chain.js` walks from shore to summit and checks that the streamed ledges match a fresh pass. `t_noclick.js` lets a body that never grabs loose at the foot of risers and ruins. It runs, jumps, kicks and vaults, and must not get up a riser. `t_zones.js` counts, tier by tier along the way up, the places that call for each move, and fails if any tier averages fewer than one. `node test/t_holds.js` sends a greedy climber up steep faces it finds and reports how far it gets. The `test/p_*.js` scripts drive the built page in a browser and need Playwright: `node test/probe.js test/p_world.js` photographs the mountain at several heights; `SEED=7 node test/probe.js test/p_approach.js` walks up to a cliff and photographs it from 40, 20, 10, 5 and 2.5 m, to check that the rock looks the same at every distance; `p_body.js` photographs the climber standing, walking, running and crouched, and looking down at itself; `p_hang.js` on a wall with a hand let go, the camera looking up the wall from behind, and how far a free hand swept over the rock goes into it (it should not); `p_scramble.js` going up steep rocky ground from behind, beside and through the eye, with which rock each hand is on, tick by tick.
