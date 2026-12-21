# The Causeway: bigger pillars, clefts that deepen, running jumps

Worker: claude/causeway. The owner (21 Dec, 01:40): "the causeway changed to being a bunch of too-small pillars, I want a
wider variety of sizes and most should be larger. I also want it to be reliably the case that you can climb back up to the
top at the beginning of the causeway section, but they get deeper/taller as you progress so that if you fall halfway
through you have to go back to the beginning. Some of them should be large enough and far enough apart that they
require/encourage running jumps."

## What it is now (main, FELLS_GEN fells-26)

Measured by `node tools/survey/causeway.js fells <seed> --png ...` (new: every half metre within 40 m of the way across the
Causeway's field: which cluster of columns, or a cleft; seconds a seed). Pictures `test/out/survey/causeway_<seed>_before.png`
(purple clefts, green tops, yellow/orange the strips left whole at the cliffs).

| seed | clusters | widest disc in a top, p10/50/90 | tops under 1 m | gaps (along x/z) p50/p90 | cleft at the start: floor under lowest top, % no catch | at the end |
|---|---|---|---|---|---|---|
| 1013 | 232 | 0.5 / 0.7 / 2.1 m | 77% | 3.5 / 9 m | 4.3 m, 93% | 5.7 m |
| 7 | 167 | 0.5 / 0.7 / 2.7 | 72% | 3.5 / 8 | 4.1, 89% | 5.1 |
| 1 | 174 | 0.5 / 0.7 / 2.7 | 76% | 3.0 / 8 | 4.5, 100% | 5.9 |
| 2 | 106 | 0.5 / 0.7 / 3.1 | 71% | 3.0 / 8 | 4.6, 100% | 5.9 |
| 3 | 180 | 0.5 / 0.7 / 2.5 | 77% | 3.0 / 8.5 | 4.1, 94% | 6.0 |

So: three tops in four are lone columns a metre or less across (clefts 1.5 to 2.1 m cut round a hex grid 3 m apart, and
10 to 60% of columns stand alone); the clefts are as deep at the start as anywhere (4 to 4.5 m: out of a catch from the
first row on), and a body that falls in climbs the up-hill face of the column it left (colBlankUp), wherever it is.
The board (seeds 1013, 7, 1, 2, 3): Causeway `jump! 5/5, climb! 5/5`.

## What I'll change (all behind one sheet option, `causeway: {...}`, in the FELLS block; default off, so `fells_before` and every draft stay as they are)

1. **Clusters of many sizes, most bigger.** The cluster a column is of: the nearest of jittered points whose spacing
   wanders over the field (slow noise, about 6 to 16 m apart, so a few tops are 2-3 m and most 4 to 12 m across, and now
   and then a great flat one); lone columns rare (a few %), and only where they are at least 1.5 m across. No top under
   1 m (checked by the probe's "under 1 m").
2. **Gaps of two kinds.** Between most clusters a hop (1.4 to 2.0 m, a standing jump). Between two big clusters, now and
   then, a gap of 2.6 to 3.4 m: too far from a stand (a walk's jump is about 1.8 m), a running jump from the run-up a big
   top gives (one clears about 3.9 m).
3. **Clefts that deepen up the stretch.** Depth by how far up the bench (0 at the cliff from the shore, 1 at the cliff
   above): about 1.75 m under the bench in the first sixth, so a wall is at most about 3 m (a catch) and a body that falls
   climbs out where it fell; easing to about 6.25 m by the middle and after (out of a kick's reach, 4.0 m, from every
   wall). The extra sink before the next cliff is dropped, and the tops' own heights kept within about a metre of the bench, so no fall is over about 7.5 m
   (9.5 kills). The cleft floors are one network down to the shallow first rows, so a body that falls halfway walks
   back to the start and climbs out there.
4. **No holds in the deep clefts.** Every cleft wall blank where the cleft is deeper than a catch (today the up-hill face
   keeps holds: that lets a fallen body climb back onto the column it left anywhere). The cliff out of the Causeway at
   the top keeps its holds above the strip at its foot (cliffColRiser), and the strip lies out of a kick's reach of the
   cleft floors, so the floors give no way round the leap. The cliff worker's holds are theirs; I'll tell them if the
   cliff from the last tops needs anything.

## How I'll know

- The probe: tops' widest disc median over 2.5 m, none under 1 m; gaps over 2.5 m a real share; at the start no cleft
  wall over 3.15 m, from 0.5 up every wall over 4.0 m, no fall over 8 m.
- `drive.js`/`drops.js`-style bodies dropped into a cleft at 10%, 50% and 90% up: at 10% they get out where they fell;
  at 50% and 90% only by walking down to the first rows.
- The board on 1013, 7, 1, 2, 3: `causeway jump! 5/5` kept; summit reached on all; no new deadly miss in the first third.
- `route.js --ban jump`: no way through the Causeway without leaping.
- Pictures: the sheet's overhead and eye frames, and photographs of the real game, for anything that looks built (rows of
  equal columns, a grid).
- Fingerprints of `fells_before` 1013 and 7 unchanged; `npm test` (t_fells) passes; FELLS_GEN to fells-27c.

## Revised after the review (21 Dec)

- The shallow zone is counted in metres: the cleft floor 1.8 m under the bench for 13 m past the 5.5 m strip at the foot
  of the stretch's first bench (8 m on its later benches), then a 9 m ramp to 6 m. "The beginning" is the foot of each
  bench: a cleft on a second bench cannot drain back over the cliff below it, so without a shallow start of its own it
  would be a pit with no way out (one life).
- Tops within half the old offset of the bench; no sunk columns; no lone columns; no slot under 1.2 m (Voronoi notches
  filled); a column whose neighbours are nearly all of one other cluster is of that one; the cleft floor follows the bed.
- Hops 1.4 to 1.8 m; 2.6 to 3.4 m only between clusters of 10 m spacing or more whose tops are within 0.5 m, hashed per
  cluster pair.
- Holds: in the Causeway's field nothing has a hold but the cliffs (every riser in the field, the one between two
  benches of the stretch included), and a cliff's face not where a cleft lies within 2.5 m below it. (Found by the flood
  fill: the strip's front face at the foot of the cliff out kept its holds, and blank() sampled past a cleft's narrow tail.)
- tools/survey/causeway.js: tops (widest disc, thin cells by a 1 m opening), each cluster pair's narrowest gap measured
  finely along its ray with the height difference, and a flood fill of the cleft floors. tools/survey/cw_gaps.js drives
  bodies over those gaps (hops from a near stand; wide gaps walked and with Shift from 2 m back).
