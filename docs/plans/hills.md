# Hills: smooth ground between the Fells' cliffs

The owner (21 Dec, 01:40): "the hills before the cliffs are bumpy in a way that feels both annoying to play and
unrealistic (should be more like smooth hills most of the time)". And the Fells must still require more moves further
in, and combine them.

## How it is measured

`node tools/survey/hills.js <world> <seed> [--static] [--set key=json ...]` (about a minute and a half; `--static`
about one):

- **The body**: the game's Player stood every 6 m along the way up and sprinted 14 m on along it (or until a cliff,
  fissure or field stops it). Per 10 m run: step-ups and step-downs (a tick on the ground where the feet move 0.2 m
  or more), the camera's vertical jolt (acceleration of eye + stepOff, the y game.js draws: RMS, and ticks over
  25 m/s²), share of time in the air without a jump, and mean speed over run speed. On a hill that only rises a
  body steps down almost never, so **step-downs on the way up are the bumps**.
- **The ground**: every half-metre column within 30 m of the way: the share of neighbours 0.5 to 2 m apart (a
  step a stride takes with a jolt), and the share of ground steeper than 25% and than 50% over two metres.
- `--set` tries the world with sheet options changed, so each cause can be weighed by taking it away.
- `tools/survey/photo_way.js <world> <seed> <metres along> ... [--side]` photographs the real game at points
  along the way, one page load for all.

## What it is (Fells 1013, before any change)

![shore ahead](hills/shore-1013-ahead.png) ![shore side](hills/shore-1013-side.png)

The shore, 5 m from the start: the ground is a staircase of half-metre terraces with zig-zag edges, and the hill
behind it a stepped pyramid. Along the first 30 m of the way the ground rises 11 m in 12 m (a grade near 100%),
in 0.5 m steps every half metre, then falls 4 m before the first riser.

| stretch  | up/10 m | down/10 m | jolt RMS m/s² | jolts/10 m | ground > 25% | > 50% | 0.5–2 m steps |
|----------|--------:|----------:|--------------:|-----------:|-------------:|------:|--------------:|
| Skerries |     9.2 |       5.5 |            36 |         64 |          78% |   47% |         11.6% |
| Causeway |     4.8 |       1.0 |            22 |         18 |          44% |    6% |          1.1% |
| Rift     |     2.1 |       0.1 |            17 |          8 |          29% |   14% |          6.8% |
| Slabs    |     7.9 |       1.4 |            25 |         36 |          49% |   22% |          7.9% |
| Blocks   |     2.8 |       0.6 |            19 |         10 |          36% |   21% |         10.4% |
| Summit   |     2.7 |       1.3 |            18 |         12 |          21% |   12% |          2.7% |
| all      |     4.6 |       1.4 |            22 |         21 |          40% |   19% |          6.0% |

(fells 7: Skerries 8.3 up and 5.0 down per 10 m, jolt 29; Slabs 6.5 and 1.9.)

Weighing the causes by taking each away (Fells 1013, ground within 30 m of the way):

| | Skerries > 25% | > 50% | steps | all > 50% |
|---|---:|---:|---:|---:|
| as it is | 78% | 47% | 11.6% | 18.8% |
| no roll (`roll: 0`) | 68% | 26% | 7.1% | 15.8% |
| no land (`land: {}`) | 76% | 42% | 8.2% | 17.5% |
| neither | 67% | 23% | 4.8% | 14.2% |

So the bumps are, in order:

1. **The ground is steep where it is walked.** Two thirds of the shore is steeper than 25% with neither roll nor
   land: at 0.25 m to a column that is a step every metre or less, a staircase to the eye and to the camera. The shore
   got steeper on 19 Dec (5936db0, the Rift's terrace): the FELLS `profile` is a straight line below the Rift, a third
   of the height in the first 27% of the way in (a gradient of 1.22 against the cone's 0.8 there), and below about
   7 m (`ter = smoothstep(3, 7, h)` in `Terrain.heightC`) the shore is not cut into benches and risers, so all of it is
   one ramp of soil (the comment in the FELLS block says so).
2. **The roll's steep patches** (`TerrainC.roll`: a quarter of the island in round hills 10.5 m high over 42 m) halve
   the shore's ground steeper than 50% when taken away.
3. **The land's small pieces**: the Skerries' slate ribs (up to 1.5 m, every 3.6 m across the strike, over most of
   the shore), the Blockfield's blocks: a third of the half-metre steps on the shore.
4. Smaller: the fine erosion gullies (cells of 11 and 5.5 m) and the base's fbm, rolling at a few metres.

## The change (all in the FELLS block, options prefixed `hills`, defaults leaving the machinery as it is)

1. `hillsShore`: the shore's ramp eased. Not by bending the profile (tried before: it stranded the way on two seeds
   in the Rift and Slabs), but by carrying the shore's height in a riser or two of rock (lowering where the bands
   begin on the shore, so the first cliffs take the height) and leaving the ground between gentle: under about 15%
   where it is walked.
2. `hillsRoll`: the roll's steep patches lower and broader (hills, not knolls): the swells kept, the steep patches at a
   third or so of their height and twice as wide, so no rolling ground is steeper than about 20%.
3. `hillsFine`: the finest erosion and the base's small fbm turned down on benches (not near risers' faces, which the
   cliff worker owns), so the ground between features does not wobble at a few metres.
4. `hillsLand`: the land's pieces rarer and in clusters: the Skerries' ribs in patches covering a fifth of the shore
   (not most of it) and lower near the way, so a feature is a thing met now and then; tors, clints and blocks
   kept, but the open ground between them smooth.

Each step is pushed alone, with the numbers above for 1013 and 7, so what each does is plain.

## How I'll know

- Fells 1013, 7, 1, 2, 3 by `hills.js`: step-downs on the way up under 1 per 10 m on every stretch; step-ups on the
  shore under 4 per 10 m; jolt RMS under 18; ground steeper than 25% under a quarter, steeper than 50% under 5%
  (outside the fields and the land's own pieces).
- Photographs of the shore and the benches (`photo_way.js`), before and after, side by side: rolling ground, with
  now and then an outcrop.
- The board (`node tools/survey/board.js`) on 1013, 7, 1, 2, 3 against main: summit reached, each zone's required
  move still required, no way round a cliff or the Causeway's leap.
- `golden.js fells_before 1013` 8d7c40689fb1a257 and `fells_before 7` 8dc0e74f595bb0d9; `npm test` (t_fells).

## Revised after review (the lead, 21 Dec)

1. The view's own step spring first (done, 25cf72c): most of the jolt was the 0.25 m raster and the camera following
   every step on the body's stiff spring. Bounding its lag to 0.3 m by stiffening with the lag sent the shore's jolt to
   104 m/s², so it ships with the shore eased instead, where the lag is small.
2. No risers added to the shore (each would be a hand-climb); the shore drawn out instead (`hillsShore`).
3. The options act on whole stretches, not near the way.
4. `hillsRoll` and `hillsBump` only on the low ground; `hillsLand` below the Rift (in the Blockfield the land is
   what makes the burrow the way).

## What was built (fells-28h, in the FELLS block)

- `hillsShore: [0.1, 1.8]`: the island's ground below a tenth of the way in drawn out 1.8 times, the sea's edge with it.
- `hillsRoll: [0.35, 2, 0.55]`: the roll's steep patches a third as high and twice as broad, below 0.55 of the summit.
- `hillsLand: [0.1, 0.35, 0.33]`: the land's rock in patches about a hundred metres across, open ground between,
  below the Rift.
- `hillsBump: [0.3, 0.55]`: the rock's small bumps on open ground at a third, below the Slabs.
- The summit, the bands, the start and the waymarks are found with `hillsShore` and `hillsRoll` off, and what is laid
  out from the start (the Vents' fissures, the easy cliffs round it) stays where the start was found; only the body's
  start is then walked out along its bearing to the new coast. Without this the waymarks moved (the summit's height
  moved 0.2 m) and every cliff on the way was a different one.
- `fells_before` 1013 8d7c40689fb1a257, `fells_before` 7 8dc0e74f595bb0d9 and the Haar 1013 4593839541cb7f8f hold.

## Results

Sprinting along the way (`hills.js`; main measured with the view as it was drawn, eye + stepOff):

| seed, stretch | up/10 m | down/10 m | jolt RMS m/s² | jolts > 25/10 m |
|---|---|---|---|---|
| 1013 shore | 9.2 → 7.7 | 5.5 → 1.5 | 36 → 6.5 | 64 → 0.6 |
| 3 shore | 10.1 → 4.4 | 1.2 → 0.5 | 35 → 5.2 | 52 → 0.3 |
| 7 shore | 8.3 → 4.6 | 5.0 → 0.7 | 29 → 5.4 | 44 → 0 |
| 1013 whole way | 4.6 → 4.8 | 1.4 → 1.0 | 22 → 5.6 | 21 → 0.4 |
| 3 whole way | 4.1 → 4.3 | 1.6 → 1.2 | 21 → 5.5 | 20 → 0.7 |
| 7 whole way | 4.9 → 5.1 | 1.9 → 1.1 | 24 → 5.7 | 23 → 0.5 |

The shore is longer (1013: 59 → 131 m of it on the way; seed 3's start is 50 m further out). The Causeway's lowest
bench steps up more often on 3 and 7 (5.6 → 7.6, 4.1 → 9.0 per 10 m) but down less.

The board on 1013, 7, 1, 2, 3 against main (both with main's new throw rule, under which main needs a throw on four
of five): every zone forces what it did on main, with two more: the Rift the wall-run on 5/5 (4/5), the Slabs a
pair on 4/5 (3/5). Throws on 4/5 as main, at main's places. `drive_way.js` on 1, 2, 3: every wall-run crossing got
over all four ways; a jump away from the wall falls at each.

Pictures: `hills/after-shore-1013-*.png` (the real game at the start, and 25 m on; the survey's look).

## Left

- Single half-metre columns a quarter-metre low on the shore, from the fine erosion noise (`hillsFine`, next).
- The ink outlining every 0.25 m step: a slope of 15% still shows a line every 1.7 m (render.js; not this worker's).

## A fresh reader, told nothing (four photographs of the real game, 1013's shore, unlabelled)

- Before, ahead: "mostly steps", 2 of 5 to run over: "a stepped ziggurat ... ledge edges turn back on themselves in square zigzags".
- Before, to the side: "steps/stairs", 1 of 5: "small rectangular pedestals and shelves ... look like steps or furniture" (the slate ribs).
- After, to the side: "mostly natural", 4 of 5: "broad gently sloping sand ... contour lines curve along the shore"; the grey boxes on the skyline read as buildings.
- After, 25 m on, looking up the hill to the first cliff: "steps/stairs", 2 of 5: "risers repeat at exactly regular height and spacing ... reads as built terracing".
- Ranked: after-side > before-ahead > after-25m > before-side. Shared fault: every rise the same height, flat-topped,
  sheer-faced; where they fall at even spacing the eye reads stairs. Where the slope steepens toward a cliff the even
  0.25 m courses still read as a stepped hill: the next piece is there (irregular courses, or the ink's outline on
  a 0.25 m rise softened), and the single low columns of the fine noise.

## The ink on soft banks (hillsInk), and the shore's swells (hillsRollLow)

- The mesher (terrain.js, `hillsInk`) marks a face soft where it is earth and either the side of a column's top layer
  whose neighbour's top is one 0.25 m layer lower, or a top whose four neighbours are each within a layer of it. Rock,
  holds, nubs, slots and rises of 0.5 m or more are never soft. render.js puts it in aMisc.x (0.5); the stone shader
  writes the scene's alpha 0.98 there; the final pass draws no ink where the pixel and all it samples round it are
  soft; the rays pass counts 0.98 as solid. Ghostlight draws its edges on the cube, not in this pass, so it is unchanged.
- `hillsRollLow: [0.4, 0.13]`: the roll's broad swells at two fifths on the shore; the shore's small hills and noise
  damped by as much as it is drawn out. The way up to 1013's first cliff: 30-40% for 15 m before, about 25% now.
- Holds (holds_look.js, cliff 0 of 1013, all three styles, ink on against off, and off against off again): the
  frames are not repeatable run to run (grass, birds), so judged by the holds' numbers: ratio and fake the same at
  1, 2.5 and 5 m and hanging in every style, and within run-to-run noise at 10 and 15 m.
- Board on 1013, 7, 1, 2, 3: identical with and without `hillsRollLow`; summit with no throw on all five; no deadly
  miss in the first third on any. npm test: EXIT 0 (t_ghostlight ok).
- A fresh reader, blind (hills/ink-shore-1013-*.png): the 25 m view up toward the first cliff 2/5 "mostly steps"
  (it was 1/5 "steps/stairs", a ziggurat); to the side 3/5 on the open ground, "gently undulating", the slope to the
  right still "a flight of stairs"; 40 m on 2/5. Not the 4/5 aimed at: with the line gone the banks still read by
  their sheer, shaded faces and their level, evenly spaced edges. What the reader says would do most: banks that vary
  in height and spacing and fade into the slope instead of ending sheer: the visual mesh of a one-layer bank drawn as
  a slope (the body's boxes left as they are), which is the next thing to try.

## Banks drawn as slopes (hillsSlope)

- A soft bank (one layer of earth) is drawn as a slope from the upper top's edge down across the cell below (0.5 m
  run), its ends lit as ground; the cell's own top left under it. The boxes are as they were: the body, the board and
  every move are unchanged. The tile keeps the slopes it drew (`ramps`), the region hands them to the world
  (`World.addRamps`, `rampAt`), and `Body.ground` puts the feet on them.
- Feet against the drawn ground (`test/p_banks.js`, 1013's shore, walking, the lowest point of each step): median 0,
  90th percentile 4.7 cm, worst 9.7 cm, 86% within 3 cm (against the boxes before: 90th percentile 6.3 cm). Running is
  looser (worst 0.33 m), mostly feet in the air.
- A fresh reader, blind (`hills/slope-shore-1013-*.png` against `ink-shore-1013-*.png`): the 25 m view up toward the
  first cliff 5/5 "mostly natural, a smooth rolling slope" (it was 1-2/5 "rows of terraces"); to the side 5/5
  "natural hillside" (it was 2/5 "stair-stepped shelves"). Left: small dark wedges at some corners of the banks, and
  the slabs and grey blocks of the land.
