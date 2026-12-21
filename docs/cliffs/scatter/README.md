# Fells cliffs with scattered holds (claude/fells-cliff-rests f4a4a6b), real game, 21 Dec ~04:10

The 1013 shore cliff and seed 2's Rift cliff, 15 m, 5 m, hanging, Ink and Reforged. Compare docs/cliffs/final/ (holds one
to a lattice cell, 340a66c).

A fresh reader, told nothing: natural rock face with holds (a), a ladder (b), rows of windows (c)?
- lattice (final/): shore 15 m c, c; shore 5 m b, b; Rift 15 m c, c; Rift 5 m b, b. None a.
- scattered (here): shore 15 m c, c; shore 5 m c (leaning a), a (weakly); Rift 15 m c, c; Rift 5 m a/c, a. "None of the eight
  looked like a ladder. The marks don't line up in vertical columns."
What still reads as built, in the reader's words: "crisp little rectangles and dashes of similar size, spread evenly in loose
horizontal rows over a flat, sheer panel ... Real cliff features come in clusters and follow cracks and ledges, with big
gaps of blank rock between them. In the 'reforged' versions the mottled colour helps a lot up close, but it doesn't fix
this at a distance."

## Open, for the owner: the look of the faces themselves

- Cliffs that run on the slant are made of 0.5 m stair facets, each a narrow flat panel; holds placed on such a face show
  as strips. A face that is not 0.5 m facets would need the mesher (src/terrain.js) to change, not the holds.
- Faces of a field's rock (the Rift's fissure walls and benches) keep the machinery's own regular lattice of slots (rows of
  windows), because the Rift's wall-runs depend on which of those walls have holds; patches there opened ways round them.
- Holds are evenly spread inside a patch, and patches cover most of a low cliff so that the shore needs no throw. Bigger
  blank gaps (what the reader asks for) pull against "no throw on the shore".
