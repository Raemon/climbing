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

## 5. Bodies have limits, and look like it

- Bones keep length, elbows fold one way, wrists turn and bend only so far. Tested every frame by `t_arm.js` and `t_leg.js`.
- Hand orientation follows the hold's position relative to the shoulder:
  - Overhead: elbow down, forearm near vertical, fingers over the edge, wrist straight.
  - Shoulder height and wide: thumb up, elbow down and out, the hand rolled along the edge.
  - Below the chest: the hand comes over onto the top and presses (mantle), heel of the palm down, wrist bent back.
  - Sidepull and gaston: pull or push sideways, thumb up or thumb down with the elbow out. These are not yet modelled; holds are all top edges.
- Open: choose a gaston or sidepull orientation for edges that face sideways, and an undercling (palm up) for features facing down.

## 6. The camera never lies about control

Effort moves the eye a little, but never turns the look. The crosshair stays where the player put it (`p_cam.js`).

## 7. From a jump into the next stride

`player.js` distinguishes a step, running vault, high catch and press from a hang. It tests the jump against the approaching face. A clean jump continues in flight. A boot about to clip a lip can convert to a step or vault. For a jump just after hitting the face, the controller remembers approach velocity for 105 ms. The existing jump buffer (130 ms) and coyote time (110 ms) cover either side of ground contact.

With W held and room to stand, a fresh climber carries 94% of approach speed through a step or vault, 74% through a high catch. The route extends only onto supported ground. The controller matches velocity across the approach and push. When the input changes it replans from the current position and speed. A long hang dissipates the approach speed.

Body, hands and camera share `PA.overLip`. A high catch loads the arms before the hips start to turn. The lead knee opens, the boot passes the corner and the trailing leg folds. The lead foot plant triggers the landing sound and the small dip of the eye. The next stride continues on that foot.

The timing and contact model draw on [Celeste and Forgiveness](https://maddymakesgames.com/articles/celeste_and_forgiveness/index.html), [Motion Warping](https://dev.epicgames.com/documentation/en-us/unreal-engine/motion-warping-in-unreal-engine) and [Spring-It-On](https://theorangeduck.com/page/spring-roll-call).

## Checking

- `node test/t_parkour.js` checks exit speed, braking, a buffered follow-up jump, a mid-vault save, fixed hand contacts, split lips on both axes and leg clearance.
- `node test/t_elbow.js`: drain order, a slow costly pull-up, resting on the elbows, pressing over.
- `node test/probe.js test/p_grips.js`: hands planted through low, high, wide and one-armed hangs, and a heave in frames.
- `node test/probe.js test/p_elbow.js`: a pull-up onto the elbows at a riser lip, and the rest there.
