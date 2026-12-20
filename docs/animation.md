# How the climber should move

A working model of what makes climbing animation read as real, and how the code maps to it. Each rule names what is done and what is still open.

## 1. Contact is sacred

A hand or foot on the rock is an anchor. The body moves around it; the anchor does not move.

- A gripping hand pivots around one finger joint in world space. `hands.js` solves the wrist around that joint again after the arm limits its rotation. The elbow, shoulder and chest absorb the pull. Fatigue changes the finger curl and the effort in the arm.
- Only A/D requests a traverse. W/S, looking down a bar and lifting onto the elbows preserve the same holds. A deliberate reach can replace a grip.
- On a mantle, `mantleHand` keeps existing grips or samples the exposed edge under each palm separately. Each target includes its own height and depth. On split tops the shoulders bank with the height difference, then the lower hand releases first.
- Hands do nothing on their own. An empty hand stays at the side (standing) or rests low by the wall (hanging) until the player clicks it. Looking at a hold only marks it. *Done.*
- Open: fingers could visibly re-set (one finger lifts and re-curls) on a long hang, and a hand that slips could creep off the edge in steps rather than glide.

## 2. Effort has a rhythm

Climbers move in pulses, not at a constant speed. Pacing is what makes the effort readable.

- Pulling up comes in heaves: a short gather (hips sink out from the wall onto straight arms), then a hard pull (hips drive in, fingers clamp, the eye surges). *Done:* `player.js` `heavePh`/`heave`, `body.js` lean, `feel.js` pull. On average it is well under half the speed of moving across, slower again when high or tired, and it costs stamina on every heave.
- Lateral moves are smoother and cheaper than vertical ones. Down is quicker and controlled.
- Open: legs should drive in the heave (a knee comes up, a foot pushes), and a tired climber's heaves should stall partway and sag back.

## 3. Show how fast you are tiring, not only how tired you are

The player should feel the rate of drain before the bar shows it.

- Drain ladder (two hands, feet off, per second): two-finger tips 0.128 > tips 0.085 > two-finger half 0.072 > half 0.048 > two-finger full 0.039 > full 0.026 > elbows 0.006. One hand ×2.1; feet take a large share. *Done, tested in `t_elbow.js`.*
- `player.tire` (smoothed drain rate) drives: shake of the view and body (`feel.js`), finger tremor and clamp (`hands.js`), breath depth and rate. *Done.*
- Open: a pumped climber shakes out a free hand; breath could be heard to quicken with `tire`.

## 4. Rest positions are real positions

Good climbers rest: straight arms, hips in, feet bearing weight, a forearm over a ledge.

- Elbow over: on a top deep enough for a forearm, the pull up stops on the elbows (elbow beside the planted hand, chest close to the lip) and the arms barely tire there. W again presses over. *Done:* `player.js` `updateElbows`/`overElbows`, `hands.js` elbow blend.
- Open: a straight-arm rest that drains less than a bent-arm hang; knee bars and heel hooks on suitable features.

## 5. Weight over the feet, hips to the rock, and asymmetry

A climber on vertical rock stands on the feet with the hips in, not hanging off the arms with the hips out; and two feet are rarely level.

- On the wall, standing on its feet, the spine leans the hips in by 0.3 rad, eased with how far the feet are on (`body.js` `update`, the hang lean). It was 0.16 and a switch. The pelvis was 0.42 m out from a vertical face with the neck at 0.50; now about 0.35. A larger lean (0.48, or one that grows when a foot reaches an edge) made the feet step while the body was still, because moving the hips strained the other foot (`t_leg.js` catches it). *Done.*
- A foot's best place is 0.66 m under the hip, not 0.56: the standing leg is longer (`footPlace`, `yI`). Letting a foot stand further off than 0.73 m (on its toes) was tried and undone: at full stretch the ankle cannot point far enough and the toe hangs off its edge. *Done.*
- A foot that must go high goes out wide, under the knee that folds over it, as a frog's does (`footPlace`, `wide`): the shins stand up rather than slanting in from knees spread wider than the feet (the inverted-V frog). With edges at two heights, one foot now takes the low one with a long leg and the other high-steps wide, which is how a climber stands. *Done.*
- Open: when both feet are on edges well above where the hips hang (the sim keeps the eye where the hands put it), the legs must fold to 70° and the result is still a frog squat; a real climber would stand up on them, which is the sim's to decide. The feet never prefer different heights on purpose; staggering comes only from where the holds are.

## 6. The body turns to the move, and the head leads

- A hand reaching out to its own side, or up, brings that hip and that shoulder in to the rock, side-on, which is what extends a reach; and the hips swing out the other way to balance (`body.js` `update`: `turnC` on the chest twist, `turnH` on the hip turn, `roll`). The chest turns on a quick spring (8, damping 0.6) and the hips on a slower one (5.5, 0.65), so the move has a lead, a follow, a little overshoot and a settle when the hand lands. *Done.*
- Hanging off one hand, seen from outside, the body turns open from it: the free side swings out and the hips come under the hand. Through the eye it does not (it moved the free hand the view shows: `t_arm.js` "held still while the view moves"). *Done.*
- Seen from outside, on the wall, the head looks at the hold a hand is reaching for, or one a free hand has marked, or where the view rests on the rock (`gaze`), on a quick spring, turning about the base of the skull. It looks at the next hold before the hand goes. Through the eye the head is the view. *Done.*
- The hold a free hand has marked was also tried as a cue for the body to turn toward it ahead of the move: as the view moves, the mark changes and the body wandered with it. Only a reach turns the body.
- Open: no weight shift before a move (the sim gives the body nothing before the click); a free leg does not flag out against a long reach; no drop-knee or backstep (the feet always stand square on the toe).

## 7. Bodies have limits, and look like it

- Bones keep length, elbows fold one way, wrists turn and bend only so far. Tested every frame by `t_arm.js` and `t_leg.js`.
- Hand orientation follows the hold's position relative to the shoulder:
  - Overhead: elbow down, forearm near vertical, fingers over the edge, wrist straight.
  - Shoulder height and wide: thumb up, elbow down and out, the hand rolled along the edge.
  - Below the chest: the hand comes over onto the top and presses (mantle), heel of the palm down, wrist bent back.
  - Sidepull and gaston: pull or push sideways, thumb up or thumb down with the elbow out. These are not yet modelled; holds are all top edges.
- Open: choose a gaston or sidepull orientation for edges that face sideways, and an undercling (palm up) for features facing down.
- Elbows with the hands on holds just above the head and the eye just under them (pulled up, arms bent) sit at shoulder height: with the shoulder 0.34 m out from the hand and 0.26 m under it, no swing of the elbow round the shoulder-to-wrist line puts it lower (measured: the lowest is 2 cm under the shoulder). That is a half pull-up, and correct for one; but from behind it reads as elbows flared. Open: the elbow could prefer forward (toward the rock) to out to the side, at some cost in how the wrist sits on the edge.

## 8. The camera never lies about control

Effort moves the eye a little, but never turns the look. The crosshair stays where the player put it (`p_cam.js`).

## 9. From a jump into the next stride

`player.js` distinguishes a step, running vault, high catch and press from a hang. It tests the jump against the approaching face. A clean jump continues in flight. A boot about to clip a lip can convert to a step or vault. For a jump just after hitting the face, the controller remembers approach velocity for 105 ms. The existing jump buffer (130 ms) and coyote time (110 ms) cover either side of ground contact.

With W held and room to stand, a fresh climber carries 94% of approach speed through a step or vault, 74% through a high catch. The route extends only onto supported ground. The controller matches velocity across the approach and push. When the input changes it replans from the current position and speed. A long hang dissipates the approach speed.

Body, hands and camera share `PA.overLip`. A high catch loads the arms before the hips start to turn. The lead knee opens, the boot passes the corner and the trailing leg folds. The lead foot plant triggers the landing sound and the small dip of the eye. The next stride continues on that foot.

The timing and contact model draw on [Celeste and Forgiveness](https://maddymakesgames.com/articles/celeste_and_forgiveness/index.html), [Motion Warping](https://dev.epicgames.com/documentation/en-us/unreal-engine/motion-warping-in-unreal-engine) and [Spring-It-On](https://theorangeduck.com/page/spring-roll-call).

## Checking

- `node tools/poses.js [situation ...]` draws the climber (classic, ember and rook; `CLIMBERS=classic` for one) on a plain test wall in headless Chromium, in a page of its own that opens in a fraction of a second: hanging on edges, on smears, off a roof's lip, off one hand; a heave; a wide reach; a traverse; moves up a wall of edges; a mantle over the top; stepping onto the wall from the ground; a running jump caught at the top; a wall-run. A moment is a row of views (side, three-quarter behind, behind, below, and from inside the rock with the rock not drawn); a motion is a strip of frames, a row for each view. Pictures go to `test/out/poses/`; each pose's label carries its measures (how far the hips and the neck stand out from the rock, the knees' angles, how far each elbow is under its shoulder). The situations are in `tools/poses_stage.js`. Holds there are aimed at from the eye (the camera behind cannot be turned to look at a hold that near).

- `node test/t_parkour.js` checks exit speed, braking, a buffered follow-up jump, a mid-vault save, fixed hand contacts, split lips on both axes and leg clearance.
- `node test/t_elbow.js`: drain order, a slow costly pull-up, resting on the elbows, pressing over.
- `node test/probe.js test/p_grips.js`: hands planted through low, high, wide and one-armed hangs, and a heave in frames.
- `node test/probe.js test/p_elbow.js`: a pull-up onto the elbows at a riser lip, and the rest there.
