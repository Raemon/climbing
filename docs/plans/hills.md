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
