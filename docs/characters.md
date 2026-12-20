# How the climbers are made and lit

The kit climbers (Ember, Rook) are built in code at load, bound to the same rig as the classic climber (`src/body.js`, `src/hands.js`). Nothing is fetched.

## Pieces

- `src/climbers.js`: the body's kit. Each piece is lofted, cut or stroked in millimetres (`Surface`), baked once per climber, and bound to a bone. Each vertex carries its surface class (`finishByColor`: cloth, hide, skin, metal, hair, gloss) and, along a lock or a strap, its direction (`strand`). The shell colour is quilted (down baffles).
- `src/climberHead.js`: the heads, sculpted as a signed distance (`skinSDF`: skull, brow, sockets, lidded eyes, nose, lips, jaw, ears), meshed by surface nets (`polygonize`, about 2 mm), and painted by anatomy. Eyeballs are their own meshes and turn to look; a blink is a morph of the upper lid about the eye's centre. Hair is a cap (`capSDF`) with locks grown over it to the tie (`anchor`); what hangs from the tie is `tail`. A head costs about a second to build, once per climber per page.
- `src/climberPaint.js`: the material, a `MeshPhysicalMaterial` with hooks: relief, roughness, sheen, clearcoat, skin scatter and hair highlights per class, dust from the ground (`uFloor`), contact occlusion (`ao`, baked per piece) on sky light. `sky()` prefilters an environment for the title.

## The title screen

`src/selection.js`. A 55 mm lens (24° vertical) frames the figure as before. The climber is drawn in linear light to a half-float target and given the ACES curve in the composite, over the world's still. The light: the world's hues at a portrait's brightness (`world()`), a sun, a rim. The ledge is a sculpted distance field (`outcrop`).

The idle is a seeded timeline of acts per climber (`ACTS`: looks, blinks, weight shifts, gestures, a neck stretch), each with an eased envelope, run through springs: the eyes jump to a sight, the head follows, the chest follows the head; breath and postural sway run under everything. A given moment always looks the same.

## Looking at it

`node tools/portrait.js ember,rook 0.5,3,8.5` photographs the title's climber in seconds (`test/out/portrait/`): the frame, a head crop and a body crop. `CLOSE=0,0.8` adds close-ups of the head at those turns; `VIDEO=20` writes 20 s of the idle as mp4; `SIZE=2560x1440` for detail. `t_climbers` checks that every limb still meets its joint through the idle, that feet stay planted, and that every shader hook lands in the vendored three.js.
