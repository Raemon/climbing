# Load speed: plan

The owner: "Since recent updates to the 3d engine ... The home page and game now take a long time to load instead of
being close to instantaneous."

## How it was measured

`NOBAKE=1 node build.js`, then headless Chromium (Playwright, `--use-angle=swiftshader --enable-unsafe-swiftshader
--ignore-gpu-blocklist`, 1280x720, `file://index.html`, every non-file request aborted), timed from `goto` to
`window.PA.game`. A CDP CPU profile (1 ms sampling) splits script from GPU waits; WebGL calls were wrapped to time
`linkProgram`, the first blocking query after it, and the first draw of each program; every program's source was dumped
and each compiled and drawn alone in a fresh context. Scripts: the scratchpad (to be added as `tools/loadtime.js`).

## What it costs now (e5d4c78, SwiftShader)

| | ms |
|---|---|
| DOMContentLoaded | 300 |
| `PA.game` exists | 82 000 to 92 000 |
| worlds.html loaded | 68 (fine; not touched) |

Bisect (each commit built into its own worktree, timed the same way; two at a time, so about ±15%):

| commit | `PA.game` at | what came |
|---|---|---|
| 9c884fa (before the engine work) | 27.5 s | |
| cc67840 three styles | 25.9 s | nothing |
| 2717366 climbers made real | 42.7 s | +15 s: the title's rock outcrop |
| f744f95 / 44604d1 Reforged | 32.6 / 48.0 s | the stone shader grows |
| 956c29f Reforged as a resource pack | 69.2 s | +21 s: the stone shader |
| 40af58f Reforged in black and white | 87.2 s | +18 s: the stone shader |

Where the 92 s go (profile of e5d4c78):

1. **The stone fragment shader, about 55 s of GPU waits.** It is 154 KB of GLSL, and every style's code is in it
   behind `if (uDetail > 0.5)` (Reforged) and `if (uGhost > 0.5)`: a player in Ink (the default) compiles all of
   Reforged. Compiling and linking it alone takes 40 ms, but SwiftShader JIT-compiles a program at its first draw:
   **15.3 s** for one stone program (three's stock 80 KB standard shader: 0.47 s; the stone program before these commits,
   132 KB: 4.7 s). There are three stone programs (tiles, far mountain, landmarks): ~46 s.
   With `uDetail` made a compile-time constant (0.0 for Ink) the same program's first draw is **3.3 s**; with 1.0
   (Reforged) 11.6 s. Folding `uGhost` as well saves only another 0.1 s.
2. **`R.warm()` compiles the wrong programs.** It calls `renderer.compile` with no render target bound, so three
   builds each program for sRGB output; the frame is drawn into a linear render target, so every warmed program differs
   by one line (`linearToOutputTexel`), is deleted 0.3 s later, and is built again at the first frame. SwiftShader pays
   little for the wasted link (its cost is at first draw), **but a real GPU driver compiles at link, so a real GPU pays
   for the stone shaders twice**, on the main thread.
3. **The title screen's rock outcrop (`outcrop()` in src/selection.js), 13.8 s of script.** A signed-distance field
   of six slabs and ~20 pebbles, each evaluation ~15 value-noise lookups per slab, polygonised on a 26 mm grid over
   5 x 2.2 x 1.5 m. This is plain JavaScript: **every machine pays it**, perhaps 5 to 8 s on a fast laptop.
4. `newRun` (the island grown for the title), 5.7 s of script: was there before these commits; not the regression.

Which of these a real GPU pays: (3) fully (CPU). (1) and (2): real drivers compile at link, not at first draw, and
their cost grows with shader size and unrolled loops (the stone shader has many 3x3 and 4x4 cell loops calling noise);
ANGLE on Windows (D3D11/FXC) is known to take seconds on shaders of this kind. A 154 KB shader compiled twice over three
variants is very plausibly most of what the owner feels. I cannot measure a real GPU here; SwiftShader numbers are an
upper bound on GPU work and exact on script work.

## What I will change (when and how things are built, not what they look like)

1. **Compile only the style in use.** In `stoneMaterial` (src/rock.js, a few lines in their own place): make `uDetail`
   a compile-time constant by a `#define` after the uniform's declaration, its value from the style, carried in
   `material.defines` so three keys programs by it; `setStyle` marks stone materials `needsUpdate` when the style
   changes (one recompile then, as any style change needs). Ink and Ghostlight then never compile Reforged's code. The
   value used in the shader is the same number the uniform held, so pixels are the same (the compiler only drops dead
   branches and folds `mix(a, b, 0.0)`).
2. **`warm()` compiles what is drawn**: bind the scene's render target (linear) while compiling, and use
   `compileAsync` where `KHR_parallel_shader_compile` exists, so a real GPU compiles off the main thread while the
   title shows.
3. **The outcrop, exactly as now, cheaper.** Prune the distance field: each slab and pebble has a cheap lower bound
   (the noise terms are bounded: fbm is in [-1, 1]); when the bound is not below the running minimum, that slab cannot
   change the minimum, so it is skipped. Same mesh, bit for bit (checked by hashing the geometry before and after).
   Then keep the finished geometry in IndexedDB (`PA.Snap`, versioned by a hash of the outcrop's source) so a second
   visit skips it.
4. If the title still waits after these: show the title before the island's first frame is drawn, and build the
   far-off stone programs after the first frame.

## How I will know it is fixed

- `PA.game` under SwiftShader, no bake, first visit: from 82 to 92 s down to under 27 s (where it was before the engine
  commits), aiming for 15 s.
- Script before `PA.game` (CPU profile, what every machine pays): from about 20 s to under 7 s.
- Stone programs compiled per load: from 6 (3 wasted) to 3, each a third of today's size for Ink.
- With the bake (`node build.js`), first visit and a reload, timed the same way.
- Pictures: title screen and a game view (`?world=fells&seed=1013&at=0.3`) in Ink, Reforged and Ghostlight, before and
  after, compared pixel by pixel. Expected identical; any difference reported with the reason.

## What could break

- Style switching at runtime: needs the recompile (a pause of a second or so when the style is changed in settings).
- Another worker is changing how the rock is painted in rock.js/render.js: my edit in rock.js is a few lines at the end
  of `stoneMaterial`, and keys on the name `uDetail`; if they rename it, the define must follow.
- `compileAsync` is three r158+; the vendored three is r160. Where the extension is missing (SwiftShader) it falls back
  to blocking compile, as now.
- The outcrop's bounds must truly bound: a wrong bound would change the rock's shape. Guarded by the hash check.

## What was done, and what it gave (claude/load-speed)

Measured with `tools/loadtime.js` (headless Chromium, SwiftShader, 1280x720, the page served over http as the site
is; with the bake, `node build.js`). Times from the start of navigation.

| | main (e5d4c78) | now |
|---|---|---|
| game made, first visit | 15.7 s | 5.1 s |
| first frame done, first visit | 89 s | 15.3 s |
| game made, reload (after DOMContentLoaded) | 13.6 s | 1.6 s |
| first frame done, reload | 62 s | 15.4 s |
| first visit, no bake, from file:// (the lead's measure): first frame done | ~90 s | 14.7 s |

1. The title's ledge: its distance field skips slabs and pebbles that cannot be the nearest (bounds from fbm being in
   [-1, 1]), and its noise shares its hashes: 20.9 s -> 1.95 s in node, the mesh hashing the same. Then kept in
   IndexedDB once made (snap.js, named by a hash of the code that makes it); a reload reads it back, the same to the
   bit (checked in the page).
2. The stone shader: `uDetail` fixed at compile (rock.js `detailFixed`; render.js `setStyle` rebuilds the stone
   programs when the style's detail changes). SwiftShader's first draw of a stone program: 15.3 s -> 3.3 s in Ink,
   11.6 s in Reforged.
3. `warm()` compiles for the linear render target the scene is drawn into (it compiled for the screen, so all three
   stone programs were thrown away and built again); the landmarks' new material takes up the program before the old is
   let go. Stone programs built per load: 6 -> 3.
4. Where `KHR_parallel_shader_compile` exists (real GPUs in Chrome; not SwiftShader), the title waits for the stone
   programs without blocking the page, holding its view of the land until they are built (5 s at most). Tested with a
   stand-in extension only.

Pictures: the title and a game view (`?world=fells&seed=1013`, stepped by hand) in Ink, Reforged and Ghostlight, before
and after. Titles: identical in all three styles. Ink game: one pixel off by one level (constant folding). Reforged and
Ghostlight game views differ from run to run of the same build (Reforged 0.5% of pixels by up to 4 levels; Ghostlight
up to 9%), and before vs after falls within that: a second Ghostlight run of the new build matched the old to the pixel.

Left as it was: `newRun` growing the island (2 s with the bake; the Fells' generator), the climber's face and hair made
at the title (0.6 s), a first sky (PMREM) that the world's own sky replaces at once (0.4 s), and Reforged's shader size
itself (another worker's ground). On a real GPU the remaining first-frame cost is the driver compiling three stone
programs, now once each and, in Ink, without Reforged's code.
