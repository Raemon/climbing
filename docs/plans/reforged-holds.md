# Reforged: holds you can tell from the face

The owner (20 Dec, 23:15): "the new conquest reforged look's design makes it too hard to distinguish small handholds
from flat cliff with deep looking textures and normal maps."

## What I see (before)

Photographed in the real game (built page, swiftshader) with `tools/survey/holds_look.js`: the first three cliffs of
the fastest way (`crag.js --json`), square on to the face at 1, 2.5, 5 and 15 m, in Ink and in Reforged. The game's
own ledges near the camera are projected into each frame (`*.json` beside each picture), so a frame can be scored.

Pictures (seed 7, `docs/reforged-holds/before/`):

- `fells-7-c2-2.5m-reforged.jpg` against `fells-7-c2-2.5m-ink.jpg` (sandstone, the rift). In Ink the holds (pockets and
  small edges) are the only marks on a pale quiet wall. In Reforged the wall is cut into beds by wavy dark joints, each
  with a lit upper rim and a painted shadow under it: every bed joint is drawn exactly as a hold is meant to read (pale
  top over a shadow), right across the face. The real holds are dim, their outline half-weight, lost among them.
- `fells-7-c2-1m-reforged.jpg`: close to, the parallax and the normal map make every bed a pillow 3 cm proud, its
  lower edge a dark ledge-like line. The small pockets look shallower than the joints.
- `fells-7-c1-5m-reforged.jpg` against `-ink.jpg` (basalt): each column is drawn as two faces of a prism, one lit, one
  dark (0.075 m of relief in the normal map), so the wall is vertical stripes of strong light and dark; the small holds
  are small dark rectangles among the columns' cracks, which are also small dark marks.
- `fells-7-c2-15m-reforged.jpg`: from the foot, choosing a line, the face is a grid of beds and joints; the pockets
  are a scatter of specks no different from the joints' kinks. In Ink they read as a scatter of holds on a blank wall.

Numbers (seed 7, cliffs 0-2; the luminance step across a small hold's lip (most over 1-4 px either side, linear
luminance) divided by the standard deviation of luminance over the flat face round the holds, frames averaged):

| distance | Ink | Reforged |
|---|---|---|
| 1 m | 1.84 | 0.53 |
| 2.5 m | 0.80 | 0.39 |
| 5 m | 0.66 | 0.41 |
| 15 m | 0.58 | 0.61 |

On the sandstone cliff alone (c2, the clearest frame): Ink 3.67 / 1.88 / 1.47 / 1.06, Reforged 1.02 / 0.97 / 0.99 /
0.70. The face's own noise (its sd) is 1.4 to 1.9 times Ink's close to, and the holds' lip step about 0.7 of Ink's.
(Seed 1013 is being measured the same way; its numbers go in the first commit.) Caveats: the lip step is taken along
the projected lip without testing occlusion, and the face sd counts everything in the holds' box farther than 10 px
from a ledge, which takes in block seams and far rock at 15 m; it compares styles fairly, not absolutely.

## What hides the holds (in `src/rock.js` `paSurfRF` / `paRockRF`, and the light in `src/render.js`)

1. The painted depth of every stone on a face: joint darkened toward `jc`, rim lit along the upper edge and shaded
   along the lower (`fq` = 0.6 on faces), and the cast shadow painted on the joint below (`0.42`). This is the same
   pattern as a hold's lip.
2. The normal-map relief on faces (`sv` x up to 1, `bumpK` + 0.8, `rf` clamp 0.6..1.15): stones pillow and catch the
   sun along their edges; basalt prisms' 0.075 m of relief makes light/dark stripes.
3. Parallax on faces (`pv`): close to, joints sink and shift, looking as deep as a pocket.
4. A wide value range among stones on a face (0.78..1.2 by stone; sandstone beds 0.86..1.1; rain streaks 0.72),
   overlapping a hold's own tone.
5. The ink at half weight (`inkK` 0.5) and tinted to the surface, so the geometric outline of a real hold, which Ink
   draws boldly, is faint.

## What I will change (Reforged only; Ink and Ghostlight untouched)

Ghostlight Fine also has `detail: 1` and so also runs `paSurfRF`; every change is gated on the Reforged style through
a new uniform (`uFaceQuiet`, 0 except in Reforged), so Ghostlight's look and `t_ghostlight` stay as they are.

1. On rock faces (not tops, not earth, not the hold boxes), quiet the painting where hands go: joints thin and only a
   little darker, no lit rims, the painted cast shadow mostly gone, stone-to-stone value spread and bed banding
   narrowed, rain streaks lighter. The stones' colour and texel grain stay, so the face is still a Reforged face,
   just a calm one.
2. On faces, the normal map's relief cut to about a quarter (and basalt's prism relief with it), and no parallax.
   Tops, ground, earth banks, moss and grass keep the full texture, relief and parallax.
3. Holds given Ink's reading: the outline drawn heavier near the eye in Reforged (`inkK` stays 0.5 far off, rising to
   about 0.9 within a few metres), which only ever draws real geometry (depth edges), never paint. If that is not
   enough: the hold boxes' tops lifted a step paler and their undersides a step darker in Reforged.

## How I will know it is fixed

- `holds_look.js` on seeds 7 and 1013, cliffs 0-2: Reforged's ratio at 1, 2.5 and 5 m at least Ink's, and at 15 m
  not under Ink's. Numbers before and after in each commit.
- Fresh subagents shown ONLY the Reforged frames (no hints where holds are) mark every handhold they see; their marks
  are scored against the projected ledges (a hit within 15 px of a small hold's lip; a false hold more than 25 px from
  any ledge). Before and after, on the same frames.
- My own look at the frames: a flat face should read as flat.

## What could break

- Ghostlight Fine shares `paSurfRF`: guarded by the new uniform; `t_ghostlight` run before handing off.
- The Reforged character (the owner liked the look in general): tops and ground keep everything; faces keep stone
  colour and grain. Pictures go with every step so the lead can judge.
- Loading: a new uniform adds nothing to compile; I will not touch how shaders or textures are compiled or cached
  (the other worker's ground).
- `fells_before` golden is terrain only; checked anyway.

Note for the lead: the page now takes about 80-100 s to open from file:// here (the bake cannot be fetched from a
file URL, so the world is grown on the main thread), longer than `test/browser.js`'s 60 s wait for `PA.game`;
`holds_look.js` waits longer.

## Revised after the review (21 Dec, 00:20; the review reached me after the first piece, 24dc6df, was pushed)

1. The crease (a lip's line) in Reforged is drawn at Ink's full weight wherever `near` is 1 (within 20 m), gated on
   `uInkTint` (1 only in Reforged); the outline of what stands in front stays at Reforged's 0.5. Painted joints on a
   face are lighter than that line (about 0.12 of the way to the joint colour).
2. `holds_look.js` reports `fake`: the share of face round the holds whose own lip step is at least the median small
   hold's. Lower is better; it is the false lips the ratio cannot see.
3. On faces (holds' faces included) the stones' relief is flattened, not scaled: the smooth relief is off, so proud beds,
   basalt's crack ledges and prisms are gone from the light; honeycomb pits barely darkened; undersides of lips darker
   in Reforged. The texel grain stays.
4. Readers: 96 px crops on small-hold lips and on the face's most lip-like spots, Ink and Reforged before and after
   shuffled together, each answered "hold or flat rock"; hits and false alarms per style. Views at 10 m and hanging
   (0.7 m off, 35 degrees up) added.
5. No new uniform: Reforged is `uDetail` with `uGhost < 0.5` in the stone shader; `setStyle` and `STYLES` are as they
   were. Ink and Ghostlight frames are compared before/after for identity.
6. Style is the outer loop; the page is served over http.

## What was tried after (21 Dec, 01:20-02:40), and what is left

- Ghostlight's corner push in Reforged: at sizes that keep the rock watertight it only shifts a pocket (the lattice is
  coarser than a pocket); a finer push opens cracks at pocket corners. Not kept. Pictures: docs/reforged-holds/jit/.
- A ragged band painted round a pocket's mouth (final pass): natural-or-built 1.2 -> 2.0 of 5, holds slightly worse.
  Reverted.
- `W.roundMouths` (terrain.js, no world sets it): a slot's mouth drawn with eaten, wavering corners, bites from its
  roof and bulges from its cheeks, on the face's plane; the slot a body holds is as it was. Natural 1.2 -> 2.4. With
  the outline round a hole whole under its lip and broken elsewhere (tried in d59f4b2, reverted): 2.5; holds found no
  worse than Ink on the same frames. Under the mark of 3, so off.
- What still reads as built, in the readers' words: straight sides and flat, cut-looking floors and backs, and faces of
  stacked rectangular slabs ("masonry or a pueblo") with rows of notches. The first is the holds' geometry (the cliff
  worker's new kinds). The second comes from the voxel grid itself: a later, larger question for the owner.
