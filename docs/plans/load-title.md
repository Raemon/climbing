# Load: the title in under a second (the page's own work)

The owner: "4s is better but we want < 1s". Target: the first title frame painted under 1 s from navigation, headless
Chromium + SwiftShader, localhost http server, first visit, fresh profile; main-thread script before it under 300 ms.
The shaders (render.js, rock.js) are the other load worker's; this plan is the page's own work and weight.

## How it is measured

`tools/loadtitle.js [dir]` serves the built page over http (gzipped, as a host would), opens it in a fresh context with
SwiftShader, and prints: HTML received, first paint, first contentful paint (the title's text), `PA.game`, the
game's first `R.frame`, the bytes fetched, and with `--profile f` a CPU profile's self times. A build with
`performance.mark`s put in at the start of each piece (scratch copy, not committed) gives the breakdown below.

## Where the time goes now (4f83afe, bake on, page time in ms)

| mark | ms | step |
|---|---|---|
| HTML received | 164 | 2.28 MB gzipped (4.9 MB raw; 2.1 MB of it base64 audio) |
| three.js parsed | 184 | |
| generator parsed and run | 352 | ~170 ms parse + run of 2.3 MB of our script |
| boot | 361 | IndexedDB asked, then the baked start fetched (2.05 MB gz, 17 MiB raw) and decoded |
| Game: Renderer | 428 → 486 | 58 |
| Game: Selection (outcrop SDF + climbers' portrait) | → 2076 | **1590** (outcrop() alone ~1480 in the profile) |
| Game: ui() → choose() → the climber's body built | → 2627 | **551** |
| Game: newRun (Region, Terrain made) | → 4643 | **2016**; of it `TerrainFells.make` 1664, `findMarks` 1560 (crossings 930): run in the page even with the bake |
| first frames (shader compiles: the other worker's) | → ~18 500 | ~14 000 |
| title text first painted (FCP) | 18 580 | nothing yields to the browser before the first frame is done |

Script before the first frame (profile): about 4.2 s of our JS, the rest GPU/driver.

## What I will change, biggest first

1. **Paint the title before building anything.** `boot` yields a frame (rAF + timeout) before `new Game`, and the
   title's fade-in does not start from opacity 0, so the title's text and backdrop are painted at ~250 ms whatever
   follows. (FCP from 18.6 s to ~0.3 s; costs nothing.)
2. **Terrain's laying out from the bake.** What `make` finds (`findMarks`: benches, crossings, gullies) is computed at
   build time and carried in the baked start (`known`), so a first visit skips ~1.6 s. Values identical (checked
   by comparing the Terrain's fields and the fingerprints). Where the bake lacks it, as now.
3. **The outcrop and the climbers off the critical path.** The outcrop mesh is deterministic: built at build time
   into a compact binary beside the page (quantised positions/normals, or exact Float32 if small), fetched after the
   first frame; or built in a worker. The Selection is made after the first frame (idle), and the title frame draws
   the land alone until it is there (a moment later). select.step visible at once once made (test/t_climbers.js).
4. **Audio out of the page.** 58 mp3s (1.6 MB, 2.1 MB as base64) become files beside the page, fetched on first
   sound. Page 4.9 MB → ~2.8 MB; ~0.9 MB less on the wire before the first frame.
5. **The baked start smaller for the first frame**: 2.05 MB gz before the game is made. The title view needs the far
   ground and the start's near tiles; the rest can come after. (Measure first; over a real link this is the largest
   wait after the shaders.)
6. Fonts: the Google Fonts stylesheet is render-blocking in `<head>`; made non-blocking (preload + swap), so a slow
   font host cannot hold the first paint.
7. Script parse (~170 ms for 2.3 MB): measured again after 4; GEN kept as text already, so no second copy.

## Target and how I will know

- FCP (title text) < 300 ms; `PA.game` < 600 ms; our script before the first frame < 300 ms; bytes before it
  ~2.8 MB page + baked start (smaller after 5). The first 3D frame under 1 s also needs the shader work.
- `node tools/survey/golden.js fells_before 1013` → 8d7c40689fb1a257; `npm test`; title and game pictures compared
  before and after.

## What was done, and what it gave (bake on, localhost, SwiftShader, fresh profile; tools/loadtitle.js)

| | 4f83afe | now |
|---|---|---|
| title's text painted (FCP) | 18 600 ms | 250 ms |
| poster on screen (Element Timing) | — | 250 ms (throttled 20 Mbit/s, 40 ms: 300 ms) |
| `PA.game` | 4 600 ms | 800 to 1 000 ms (throttled: 2 200 ms) |
| our script before the first frame | ~4 200 ms | ~600 ms |
| page | 4.9 MB, 2.3 MB on the wire | 2.9 MB, 0.9 MB on the wire |

1. A frame is let through before the game is made, and the title's first showing is not faded in from nothing: the
   title (with its names filled in) is painted at once.
2. The waymarks, and the ways over the fissures worked out while the terrain is laid out, ride in the bake's `known`
   (tools/bake.js knownOf; terrain.js Terrain.KNOWN): the page skips the 1.4 s search. The marks alone are not enough
   (the crossings worked out during the layout differ from those worked out after: heights off by up to 18 m);
   test/t_known.js holds the page's terrain to a worker's, height for height round every mark and along the whole way.
3. The climber's portrait is made after the title's first frame; its ledge (src/ledge.js) by a worker of its own from
   the page's generator text (the same to the bit), or as this machine kept it (load-speed's IndexedDB copy).
4. The GPU's name is read when first said (it forced a sync on the programs just sent to be built: 380 ms).
5. The poster: src/poster.webp (tools/poster.js), preloaded, over the canvas till the live title is drawn.
6. The sounds out of the page (sounds-<hash>.bin, fetched when sound starts); the fonts' sheet non-blocking; the baked
   start asked for from `<head>` on a first visit.

Not met, and not this worker's: under SwiftShader every frame after the first builds three.js programs synchronously
(seconds each), so the page does not answer a click from about 1 s until the programs are built, and the live title
does not take over within 40 s. On a GPU with KHR_parallel_shader_compile the renderer's R.prepare builds them
alongside. Next lever on the wire: the baked start (2 MB, 18 tiles of ~1 MB raw mesh each).
