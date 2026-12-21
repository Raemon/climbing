# The Fells' cliffs: rests part way up, choices between (plan)

Worker: claude/fells-cliff-rests, 20 Dec 23:15. The owner (23:15): "a variety of realistic outcrops and pits that you
could climb that were stamina draining, with places to rest at 1/2 or 1/3 and 2/3 up the cliff. Instead now the
cliffs just seem unscalable." With ASKS item 10.

## What the cliffs are now (measured, `tools/survey/crag.js fells <seed>`)

Every cliff of 3.2 m or more on the fastest way. "graph" is crag.js's hold-graph estimate (straight body's least
stamina); "driven" is its body with the game's physics (straight | careful).

| seed | foot (m) | height | holds | rests* | longest between | graph straight | driven |
|---|---|---|---|---|---|---|---|
| 1013 | 7.5 | 11.3 | 9 | 8 | 2.3 | 0.45 | stuck (never got on) |
| 1013 | 35.3 | 10.5 | 10 | 5 | 3.3 | 0.32 | stuck (never got on) |
| 1013 | 63.3 | 10.3 | 9 | 7 | 2.8 | 0.21 | spent in 10 s |
| 1013 | 102.5 | 7.3 | 7 | 4 | 2.8 | 0.35 | stuck at 0.27 |
| 1013 | 120.5 | 4.8 | 3 | 2 | 3.2 | 0.74 | up |
| 7 | 7.5 | 10.5 | 7 | 7 | 3.3 | 0.61 | spent |
| 7 | 32.5 | 9.8 | 8 | 6 | 3.3 | 0.46 | stuck (never got on) |
| 7 | 61.3 | 11.0 | 9 | 5 | 6.5 | FALLS | spent |
| 7 | 99.5 | 11.8 | 9 | 5 | 3.2 | 0.15 | stuck (never got on) |
| 7 | 117.8 | 4.8 | 3 | 3 | 2.9 | 0.88 | stuck at 0.19 |
| 2 | 4.3 / 36 / 49.5 / 62.5 / 115 | 11.5 / 7.8 / 8 / 11.3 / 4.8 | | | 3–4.3 | 0.42–0.78 | stuck on 4, up on the last (careful) |
| 3 | 7 / 33 / 50.5 / 60.5 / 102 / 112 / 117.5 | 10.8 … 3.3 | | | up to 6.3 | 0.38–0.97 | spent or stuck on 6 of 7 |

\* crag.js counts any whole-hand hold (class 2) on the line as a rest, including one seam of a pair.

The two measures disagree completely: the graph says every cliff goes with stamina to spare; the driven body gets up
almost nothing (1 of 5, 1 of 5, 1 of 5, 1 of 7). CLAUDE.md already says crag.js's driven climber is crude (forward
held, a hand sent up on a beat, never aimed at a hold), so its stops prove little alone. But the owner's report agrees
with the driven body, not the graph. So the first job is an honest driver (below).

What in the generator makes the cliffs hard (src/terrain_c.js cragRest/cragCrack, src/terrain.js Cliff, FELLS.crag):

1. **Rests are spaced in metres, and the spacing grows to 9 m up high.** `crag.rest: [2.4, 9]`, `top: 0.8`: a cliff whose
   foot is at 63 m (half way up the mountain) gets a seam level about every 6.5 m; from 100 m up, every 9 m, i.e. none
   on the face: "a rest only at the lip" (commit 4939cae, 01:20). The owner now asks for rests at 1/2, or 1/3 and 2/3.
2. **A rest is a whole-hand seam, not a stance.** The game gives back stamina at 0.035/s with both hands on whole-hand
   holds and the feet on a hold (0 to 0.9 takes ~26 s), but 0.34/s when the feet stand on rock (`feet === 'ground'`).
   The faces have nothing to stand on by design (Cliff: "never a lip to stand on"). And 35% of the cracks have no seam
   (`gap`), so a rest level is not met on every line.
3. **Holds only along cracks 2 m apart, the cracks dying out** (`dead` 0.15–0.4), the edges on a 0.75 m pitch with a
   third of them dropped and jittered: gaps over a hanging body's reach (~0.8 m above the higher hand) are common, and
   a gap means a throw (a dyno), which costs a lot and can miss. Up high, 75% of edges are fingertips.
4. The difficulty is set by how high a cliff's foot is, through all of rest spacing, dead cracks and edge depth at
   once, so a high cliff loses its rests and its line at the same time.

## What I will change (FELLS block only, new options prefixed `cliff`, machinery defaults untouched)

1. **An honest measure first**: a driver (tools/survey/cliffs.js, or a mode of crag.js) that climbs each cliff on
   the fastest way hand over hand by AIMING at holds (test/drive.js `climb`, which uses the game's own input and
   aimAt), picking among holds in reach, resting where the game actually regenerates, and reporting: got up or not,
   least stamina, where it rested (as fractions of the cliff's height), longest stretch between rests, and whether it
   needed a throw. Check crag.js's constants against player.js (they match: strain 0.085/0.048/0.026, twoFinger 1.5,
   feetCls 0.42 for a middling foothold, regenRest 0.035; crag.js's FEET is always 0.42 and it never credits
   regenRest on half-pad holds, which the game does, nor 'ground' feet). Confirm on one or two cliffs in the real
   built game with Playwright.
2. **`cliffRests`: rests by fraction of the cliff's own height.** One stance at about 1/2 of a cliff under ~7 m; two at
   about 1/3 and 2/3 of a taller one (jittered ±0.07 of the height, never within 1.5 m of the foot or the lip). The
   level is found from the riser's foot and height (cragFoot already knows both) instead of `y / rest`.
3. **The rest is a stance: a pit or an outcrop**, on several (not all) cracks at that level, each 1.5–2.5 m wide:
   - *pits* (a recess, an undercut cave): the face cut back ~1 m over ~1.8 m of height; its floor is rock the feet
     stand on (the game's 'ground' feet, regen 0.34/s), its lip a whole-hand hold to pull in on;
   - *outcrops* (a block standing proud with a flat top): the face pushed out ~0.6–1 m under the stance level, its top
     a ledge to stand on.
   Which of the two, and how wide, by noise, so no two rest levels look alike. A rest level is met by every crack line
   within reach (a traverse of a metre or two), so missing one is not missing all.
4. **Between rests, a pumpy stretch with choices.** No whole-hand holds between stances (keep the seam pairs off, or a
   single one rarely). Cracks with edges of half-pad and fingertip depth, harder higher up the mountain (tips share and
   dead share graded as now), but at least one crack line per stance-to-stance stretch with an edge within 0.8 m at
   every step (as the Summit's "sure" line, `cliffSure`), so no throw is ever required. The others die out or are all
   tips: the choice is between the short, thin line and the longer, kinder one.
5. **Harder higher** by the length of a stretch (more of the cliff between stances as cliffs are taller), the share of
   tips and the deadness of the other cracks, not by taking the rests away.
6. A few proud **flakes and knobs** between rests where a crack runs (already there as nubs), kept.

All in `cragRest` / `cragCrack` / Cliff.face behind sheet options that default to off; FELLS turns them on; FELLS_GEN
bumped.

## How I will know it is right

- The new driver gets up every cliff on the fastest way on seeds 1013, 7, 1, 2, 3 without a throw, with its least
  stamina between ~0.15 and ~0.5 (draining, not trivial), lower the higher the cliff's foot; and with no rest it fails
  some tall high cliffs (rests matter).
- It rests at roughly 1/2 or 1/3 and 2/3 of each cliff's height (reported per cliff).
- crag.js's straight body: least stamina lower than now high up; careful body always gets up.
- One cliff climbed in the real built game by a Playwright driver of the game's input agrees with the driver.
- Photographs (photo_face.js, Ink and Reforged) of the same faces before and after: pits and outcrops read as rock
  (no square boxes in rows), and the stances are visible from the foot.
- `golden.js fells_before 1013` = 8d7c40689fb1a257, `fells_before 7` = 8dc0e74f595bb0d9; `survey.js sheet fells <seed>`
  zones line and `board.js` as before (shore hand-climb, Causeway leap, Rift wall-run, Blockfield three, Summit);
  `npm test` with t_fells passing.

## What could break

- A stance is ground to stand on: it may let a body walk round a zone's forced move, or show up as a new "thin top"
  (ASKS 9). Pits are inside the face, so cannot be walked onto from beside; outcrop tops are kept ≥1 m wide and only on
  cliffs of 5 m or more. The Blockfield's blank cliffs (tunnelOnly / breaks) keep no stances.
- The fastest way may change (a stance shortens a climb): the route's mix shifts toward climbing a little.
- The Summit's sure lines (982edc8, c4af761) must still hold.
- Rasterisation is 0.5 m across, 0.25 m up: a pit narrower than ~1.5 m or shallower than 0.5 m may not give a floor
  the game counts as ground.
- Cost of generation: one more lookup per face cell; must not slow tile building noticeably.

## Revised after the review (23:45) and what was measured since

- Measured with the game's Player: a hanging body reaches about 0.85 m above its hands (a hold at 0.9 m or more needs a
  throw), and one hand move with the feet on nothing costs 0.10 to 0.17 of the stamina. The repo's own driven climb
  (test/t_route_moves.js ONLY=climb, test/drive.js climb over the survey's line) gets up none of the big cliffs on 1013
  (3 fail, exhausted at 1.7 to 2.5 m up in 6 to 8 s) or 7: the cause is the holds, 1.0 to 1.3 m apart up one crack, so
  every move is a lock-off with dangling feet. (crag.js's graph allows 1.3 m steps without a throw and uses feet 0.42:
  both too kind.)
- So, not new geometry: (1) `cliffRests`: the seam-pair rests set by fractions of each cliff's height (1/2 under 7 m,
  1/3 and 2/3 over), never under 4.2 m above the foot (a kick reaches 4.0), with `crag.pair` 2.0 so the feet stand in
  the lower seam ('ground', +0.34/s), per the review. (2) `cliffDense`: along the cracks the edges as close as on the
  old Fells (0.5 m), so the feet find edges under the hands; a stretch is hard by how shallow the edges are (tips share
  graded by height as now), not by gaps. (3) `cliffScatter`: between the cracks, sparse knobs and slots as on sparse
  rock (variety, choices); crag.dead lowered to [0, 0.2] so a crack mostly reaches the next rest. No sure ladder.
- Measures: t_route_moves ONLY=climb (game physics over the line), crag.js, tools/survey/hangs.js (each hold hung
  from: feet, drain, longest step on the best line), photographs in one page load.

## Where it stands (21 Dec, ~01:30)

What was wrong, measured:
- The cliff into the Causeway had no holds on its face: `colBlankUp`, meant for the clefts between the columns, blanked
  every face in the columns' field that looks down the hill, the stretch's own cliff included (seed 7: 5 holds where the
  generator offered about 200). Landed alone as ec27f6c (`cliffColRiser`), on main.
- Elsewhere the holds ran up single cracks 1.0 to 1.3 m apart, past a hanging hand's 0.85 m reach. With the survey's
  reach capped at 0.85 m (`REACH=0.85 node tools/survey/route.js`), main stops at the first cliffs: 1013 at 17 s, 3 at 4.5 s,
  7 and 2 at the shore cliff.

What changed (FELLS only; `fells_before` fingerprints unchanged):
- `cliffRests`: a stance by fractions of each cliff's height (1/2 under 7 m, 1/3 and 2/3 over), never under 4.2 m above
  the foot; `crag.pair` 2.0 so the feet stand in the lower seam.
- `cliffDense`: edges 0.5 m apart along the cracks (feet find edges under the hands); `cliffScatter`: knobs and slots
  between the cracks; `crag.dead` [0, 0.2]; `cliffSure` 1 and `cliffSureTop` 0.55: no gap over reach, an edge under the lip.
- `cliffCrackVary` 0.35: each crack its own grade, one thin, the next kind; tips/half graded 20/50 at the foot to 75/25
  at the top.

Measured after:
- REACH=0.85: the summit is reached on 1013, 7, 1, 2 and 3.
- crag.js with REACH=0.85 FEET=0.75 (feet smearing): a body that never stops falls on most big cliffs; a body that
  stops at the rests gets up every cliff on all five seeds, 0.45 to 0.97 left at the top.
- faceclimb.js (the game's input at a person's pace): the Summit tor goes up on 1013 and 7 (least 0.62, 0.74). Elsewhere
  it still stalls in ways that are its own (it does not traverse well); not a verdict on the rock.

Not done: photographs before and after in the real game (Ink and Reforged); a real-game climb.
