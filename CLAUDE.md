# Working rules for agents

## Never start a process and just wait for it

This applies to anything that runs unattended: a build, a bake, a test run, a batch of renders, a browser probe, a subagent, a cloud session.

Before starting it:

1. Guess how long it should take, and say so.
2. Guess the earliest moment you could tell it is going wrong (the first tile grown, the first file written, the first line of output).
3. Set a timer for each.

Then:

- **At the first timer, look.** If what you see surprises you, stop waiting and find out why: read the code, measure where the time goes.
- **At the second timer, if it has not finished, assume it is broken.** Stop it and start over with what you learned. Do not extend the deadline.

A process that takes hours when it should have taken minutes is the failure this rule exists to catch.

The owner's rule (20 Dec, 23:30), for every tool call, subagent or piece of work, not only long ones: before it starts, predict how long it will take, judged by what a frontier model can do (not a human), and for a tool call by what the call does and the code under it. Also predict the soonest moment you could tell it has gone off the rails: doing something that will predictably take very long, or an inefficiency visible from reading the code. Look then; if it surprises you, fix the inefficiency instead of waiting. "I don't want you to spend unnecessary time waiting for things."

## Do not queue on one machine

CPU-bound batches (many seeds, many drafts, many renders) can go to several cloud sessions at once. Each one gets the same two timers.

# Making and judging worlds

## What the owner has said (their words; judge by these)

The full checklist of what the owner has asked for, and nothing else, with where each stands, is `ASKS.md`. What follows here is the part a world-maker most needs.

- The goal now: "get the fells to a point where it satisfies all the requirements I've asked for, and get one second world with a different set of mechanical introductions and aesthetic vibe to a finished polished quality."

- "I want to see a lot of drafts and a lot of distinct variations on world design." Draft worlds and finished worlds; the game shows finished ones by default. The owner sets a world finished or draft on the worlds page (the lead's practice, not an order: the lead does not set a world finished itself).
- "you need to find a way to make it possible to generate 10 worlds per round and have them all be good quickly and efficiently." (In the lead's reading, set aside for now by the goal above.) What the owner wants fast is "building and testing a world".
- "One life is still the rule to design around. I want it to be longer and more interesting than the fells currently are."
- The Fells: "The structure is pretty good, but kind of boring. The gameplay is pretty similar all throughout", "the jumping focused ones aren't very interesting", "there isn't anywhere that leverages wall running".
- The Fells' wall-running section "never gave me a point where it was really obvious that the thing I was supposed to do was wall run. I kept thinking I was supposed to jump and then failing. I want some worlds that are set up similarly." (The last sentence is the owner's; whether it means worlds built around wall-running, as the lead has read it, was never asked.)
- Asked whether a wall-run should start from a walk as well as a sprint: "I have no problem wall-running when the level design makes it obvious that's what I'm supposed to do. I don't think we should change the rule, just tweak world design such that it's more obvious." So the wall-run's rule is not ours to change; the place is. (A body set down inside a wall after a catch, and stuck there, was a bug, and was mended.)
- Said just after seeing the Fells' wall-runs (so the lead takes "the world" to be the Fells; it may hold for the second world too): "the world needs to force a one-shot wall run before introducing two step, as well as making both more obvious." And: "There should be more crossways so there's not a long wandering if you miss it or fall. When you fall also, it should be easier to get back up to the preceding ledge so you can try again to do the wall run onto the next ledge." Forced means there is no way on without it: a plain jump that also gets over does not force a wall-run.
- What every finished (non-draft) world must have: "the first couple zones introducing one forced mechanic at a time ... for each zone there might be some mechanics you can do optionally, but each of them should have one mechanic that you have to do in order to proceed. And subsequent zones deeper up the mountain, steeper up the mountain, should require combining mechanics: so like you might need to do a wall run and then jump to grab a ledge, or might need to do a lot of crouching to get through tunnels while interweaving that and climbing, instead of tunnels being a thing you briefly crouched through and then don't really engage with."
- How the owner conceives of forcing (22:24): "each zone should have one required mechanic for progressing. You can bypass a zone but only by moving far enough to enter a new zone (which should have a natural-feeling aesthetic and geologic transition). And each world should be designed such that no matter which way you go, you always have each mechanic forced (not necessarily in the same order), and then multiple mechanics integrated (first with 2 and then with 3 integrated mechanics)." So a zone may be gone round only by going far enough to be in another zone, which forces its own move; and the measure of a world is every way up, not only the fastest.
- And how to get there (23:20): "fwiw I think I prefer to solve this by you deliberately creating procedural worlds where 'it's pretty likely on average' you'll need to pass a check, rather than trying to rely on formal guarantees (which I think will take a lot longer). Although I think it should be fairly possible to make things a requirement by, say, always having a cliff in an area, or a series of crawlspaces, etc, in practice." So a zone is built deliberately of its feature across its width (a cliff band, a belt of fissures, a run of crawlspaces), and "required" is judged on average over several seeds; a way round on one seed is a note, not a failure to chase.
- "There should not be any places where a ridge is very pointy and less than one meter wide. Right now some terraces and cliffs have little pointy parts at the top that the game lets you climb on, but feel unnatural." Allowed: a thin edge that is part of a larger flat ledge directly against a wall, as where it signals a wall-run.
- "Cliffs should get harder to climb the further up the mountain you go. Cliffs shouldn't have too many places where you can rest an entire hand. The structure should be something like you move from safe section on the cliff to safe resting section on the cliff, and in between have to make some tough choices about where to grip without running out of stamina." Today it is "a ladder of easy handholds", a less interesting challenge and less realistic: "try on the margin to make cliffs look more like realistic cliffs."
- The Haar (retired): set pieces "cobbled together kind of randomly, in a way that feels uncanny and lame"; past Saltgrave "surreal and broken in the way it wasn't supposed to"; "the tower at the top was supposed to be kind of surreal, but there were not supposed to be weird, floating platforms or staircases throughout the mountain. The mountain itself was supposed to be mostly closer to the fells." Near future: "an improvement to the fells and then like rebuilding the haar"; ultimately "a system that includes building". (That the drafts so far are wild country, with no built places, is the lead's choice.)

## A world is a sheet

`src/drafts.js`: each draft is one `draft({...})` call: a premise, the island's form and size, how its bands lie, and what each tier's ground is. Nothing in a sheet places a single rock. A fault seen in one world is mended in the machinery (behind a sheet option whose default leaves the machinery's defaults, `fells_before`, as they are), and every world is grown again. `src/terrain_c.js` `TerrainC.prototype.W` lists what a sheet may set.

## The loop (seconds, not minutes)

```bash
node tools/survey.js card  <world> <seed>     # ~4 s: outline, flank, map, ground along the way
node tools/survey.js sheet <world> <seed>     # ~35 s: the card, the fastest way move by move, every leg from behind, overhead and through the eye
node tools/survey.js wall  a:1 b:1 c:2 ...    # cards of many worlds side by side, on every core
node tools/survey.js sheets a:1 b:1 ...       # full sheets of many, on every core; prints each one's numbers
node tools/survey.js look  <world> <seed> <x> <z> [r] [yaw]   # the rock round a place
node tools/survey.js crossing <world> <seed> [n]              # a fissure crossing, with the approach through the eye
node tools/survey/drive.js crossings <world> <seed> [n]       # a body driven over crossings with the game's physics
node tools/survey/route.js <world> <seed> out.png             # the fastest way alone, with what each move kind costs if taken away
node tools/survey/drive_way.js <world> <seed>                 # a body driven over EVERY wall-run crossing on the fastest way, three ways each (~1 min)
node tools/survey/cleft.js <world> <seed> [n]                 # the same over the pits of a cleft
node tools/survey/drops.js <world> <seed>                     # every long drop of a way down, with a roll and without
node tools/survey/photo.js <world> <seed> <x> <z> <dx> <dz>   # the REAL game photographed 9, 5 and 1.5 m before a place (~3 min; build first)
node tools/survey/eyes.js <world> <seed> <x> <z> <dx> <dz>    # the survey's own frames of the same approach (seconds)
node tools/survey/golden.js fells_before 1013 # must print 8d7c40689fb1a257 (and fells_before 7: 8dc0e74f595bb0d9) after ANY change to the machinery
```

Pictures go to `test/out/survey/`. Look at them: a number cannot see a floating slab or a staircase that looks built. Read the picture, change one thing, run again.

A sheet's line of numbers ends with the fastest way in fifths of its time (what each fifth mostly asks; a catch, a kick and a vault are one kind there, `spring`, being the same keys) and the second at which each kind of move first comes. The Fells read climb > climb > climb > climb.

## The lead's own checks, measured (the `way` numbers a sheet prints)

These are the lead's guesses at numbers that go with what the owner asked, not the owner's requirements, and not calibrated: the Fells as they were fail several. Use them to compare worlds and to find faults. Where one of them pulls against something the owner asked (a cap on climbing's share against the owner's harder cliffs, say), the owner's ask wins. The owner's own asks are `ASKS.md`.


- The summit is reached on seeds 1, 2 and 3.
- The fastest way takes at least half as long again as the Fells' (the Fells: about 185 s of perfect play).
- No one kind of move is more than 45% of the time; at least four kinds other than walking have 8% or more each. Walking is dead time, not a kind of move. (The Fells are about 60% climbing, and so was every draft at first: a new outline with the Fells' mix is a reskin.)
- A world's mix differs from the Fells' and from every other world's. `node tools/survey/board.js` holds every world against these marks.
- The world's own move (what its premise promises) is forced, or costs 30 s or more to avoid, and comes at least four times, the first time where a miss does not kill.
- No bait on the way: no gap that looks jumpable and is not, unless the true way over is plain to see from the approach.
- No deadly miss in the first third of the way.
- The world's own move first comes within 45 s of the start (on the Table it first came at 145 s, after two minutes that played like the Fells).
- No two neighbouring fifths of the way are led by the same kind of move.
- Every wall-run crossing on the fastest way is got over by a driven body running on, jumping at the end, jumping early, and stopping at the lip and then jumping from a stand, on seeds 1 to 3 (`drive_way.js`, which also drives W without Shift: that falls, by the game's rule). One crossing the owner cannot get over undoes the world; the first time this was run it found one on the opening seed of a front-runner.
- Nothing floats; nothing looks built that is not meant to (squared pits, flights of stairs, walls in rows).

What the marks cannot yet be trusted for (found by an independent review of the first round; mend these before leaning on them):

- They are not calibrated: the Fells themselves fail four or five of them. Use the board to compare worlds, not as a gate.
- Bait as counted includes every fissure with a dyke beside it, where the jump a body tries from the shelf succeeds.
- A "catch" and a "kick" are the same keys to a player (run at the wall and jump): a mix that differs only in those is not a difference the player feels. Climbing by the hands, leaping a gap, running a wall and crawling are.
- The seconds are the fastest way's, by a perfect player. `tools/survey/naive.js` drives bodies that only hold forward and jump (and one kind that also climbs straight up). Over a whole way they tell nothing (every one stops at the first cliff or wall-run, 2 to 25% up). Stood afresh before each spell of moves they do: the share of spells the runner passes is how little a world asks (the Cirque 82 to 88%, the Fells 35 to 48%). Trust its passes and its stops at wall-runs; its climber is crude, so a stop at a climb proves nothing.
- No number here has been checked against the owner playing. When verdicts come back, hold each mark against them.

- A finished world, zone by zone (the owner's rule above, measured by `sheet`'s zones line): each zone has one move required to get through it, and the only way round a zone is through another zone (which requires its own); whichever way a body goes, it is made to do each move, then two together, then three; the stretches above force moves in combination, in the owner's words "a wall run and then jump to grab a ledge", or "a lot of crouching to get through tunnels while interweaving that and climbing, instead of tunnels being a thing you briefly crouched through and then don't really engage with".

## The lead's own checks, looked at

- From the start, the island's outline says what kind of mountain it is, and no two worlds share an outline.
- Each stretch of the way asks for something the last did not.
- A fresh reader shown only the eye-level frames of an approach, and told nothing of what the place is for, says what to do, and chooses the move the place was made for. This is the lead's stand-in for the owner's "obvious", nothing more. It reproduced the owner's own mistake on the Fells' old crossing (the reader jumped); but it has never passed, even on the Table's crossing, of which the owner said "yes this is more clearly a wall run". The owner's own look and play are the judge. Eighteen readers have now been shown one-wall crossings and cleft pits, on the survey's frames and on photographs of the real game (they answer alike on both): not one named the wall-run first. They say hold forward, run, jump at the edge. Two of the lead's marks came of it. The first, that a reader names the wall-run, has failed every time. The second, that what a reader says they would do (run at it and jump beside the wall), done by a driven body, gets over (`drive_way.js`, `cleft.js`): a jump made beside the wall with W held becomes the wall-run. Neither is the owner's; and a crossing where a plain jump away from the wall ALSO gets over does not force the wall-run, which the owner did ask for. Neither has yet been tested for the player who stops at the lip, looks, and then jumps without a run; and every driven body sprints (Shift held), which a new player may not. The readers were also never shown what the game shows a player there: a key hint (sprint, jump, hold forward) comes up at every one-wall crossing (`hintsIn`), though not yet at a cleft's pits; photograph the real game with the hint up before reading a place cold. The fourth round was spent on this alone, on photographs of the real game (`tools/survey/photo.js`): eleven versions of the crossing and the pit, three readers each. Best: three of three named the wall-run first, each sure only 3 of 10 (a dark landing tongue, a pale line at the wall's foot, a gap of 5 m); most versions one or none. Readers say they cannot tell from a still whether a wall can be run. What did change play: a shelf that PINCHES OUT along the wall in place of a square lip (`dykeTaper`; in a cleft `taper`). There is no lip to stop at, the body is against the wall before the floor is gone, and a body that stops and then jumps from a stand gets over every crossing (it was 0 of 34); a cleft's pit can then be the slot's full width. A body that walks without Shift still falls everywhere, and that stays: lowering the wall-run's entry speed to a walk's pace carried it over every crossing, the owner was asked, and the answer was to leave the rule and make the place obvious. What might yet make readers name it, untried: the climbing holds taken off the dyke, a line on its face at the height of the feet made of the face's own detail, the hint drawn into what readers are shown. `node tools/survey/eyes.js` draws the frames; the question put to readers is in its header.

## Rules

- Keep the machinery's defaults and the Haar's rock as they are (the lead's engineering choice, so that every draft grown on the machinery stays as it was and a change shows at once; not the owner's): the fingerprints above, taken of `fells_before` (the Fells as they were, the machinery's defaults alone) and of the Haar, must not change. The Fells themselves (`fells`) may change, but only as the owner asks: their own options are the `FELLS` block in `src/worlds.js`; bump `FELLS_GEN` with any change there.
- Wall runs only work along faces that lie along the grid (±x or ±z), flat from knee to hip, standing 1.9 m or more over the ground the body left, entered in the air at a run; about 1.6 s, 7 to 11 m. See `src/player.js` `tryWallrun`.
- A running jump clears about 3.9 m; a lip up to 3.15 m over the feet is caught and pulled over; a kick off a wall reaches a lip 4.0 m up; falls of 9.5 m and over kill.

## The owner's verdicts

The worlds page (`worlds.html`, beside the game) lists every world with its maker's guess, the fastest way and its mix of moves, and lets the owner call each one finished or draft, rate it 1 to 5 and leave a line. That is kept in their browser (`localStorage`, key `onsight/worlds`) and decides at once which worlds their title screen offers. It reaches the repository only when they send it: the page's "Copy verdicts" gives JSON to paste, and "Open a GitHub issue with them" files it. When verdicts arrive, make them permanent: set `status: 'finished'` in the sheet of each world they finished (and give it a `bake` seed if it should open instantly on a first visit), write their rating and line into the sheet's `notes`, and treat every rating of 1 or 2 with a reason as a new thing to look for in every world.

## A round, as it has gone best

- The lead writes or revises the brief, then gives each world (or two) to a cloud worker of its own; a worker's loop is change, `sheet`, read the pictures, judge, again, a dozen times or more, pushing each betterment to its own branch.
- Every worker merges the lead's branch and checks that the generator loads and the fingerprints of `fells_before` hold BEFORE it pushes; the lead's merge is then a fast one. Two workers must never add a sheet option of the same name: prefix an option with what it is for.
- What made a world different in the first round was a new formation (the dyke across a fissure, with its shelf), not a new outline or a turned option: ten outlines of the Fells' machinery came out as ten Fells. Spend a round's first effort on what the player does.
- Once a world's own move works, lay it out as a course and not as one place many times: on the Table the crossings go teach, the same but longer, two in a row over a short pier, a run that drops to its landing, the long one over a deep pit (round 5; before it, thirteen copies of one crossing).
- A world need not go up. The Long Drop starts on the summit and ends at the shore fire: the island is grown as any other and shown to the game and the survey the other way up by a Proxy in its own sheet's block, with no change to the game. The survey has no kind for a roll, so such a world is judged by `drops.js` and by the eye, not by the board.
- The one big idea goes in the first brief. Sent as a second message it has reached workers twenty minutes late, because a worker reads its messages between turns. (20-21 Dec: a load worker in one long turn got 40 minutes of the lead's messages at once, after it had stopped, a plan review among them. So every brief tells the worker: after each push, or every 15 minutes of work, call `send_later` with a delay of one minute and "Resume: carry on with ...", then end the turn; queued messages arrive, and it resumes a minute later either way.)
- The lead measures every world side by side after each merge (`board.js`), looks at the cards and at the real game at a few points of the best ones (`index.html?world=<id>&seed=<n>&at=0.5`), tells each owner where its world stands among the others, and publishes a preview.
- Workers stop when they think they are done, not at the deadline they were given: watch their status, not only their branches.
- A new round for an idle owner is a message to its session, not a new session: it keeps what it knows, and its first push has come within five to seven minutes.
- On every push the lead measures all three seeds again and drives every crossing, and sends the owner the numbers and the failures word for word within minutes. A mend in one place has twice taken the wall-runs off another seed's way.
- The lead does not edit a file a worker is editing (two hand merges in ten minutes came of it).
- Finished pieces go to main as they are done (the owner's instruction): `npm test` on a frozen worktree of the commit (about ten minutes, while work goes on), then a fast-forward of main to that commit; the workflow on main publishes the site in about fifteen minutes.
- Lessons of the night of 20-21 Dec (loading, cliffs, Reforged, hills, Causeway; 7 workers, about 20 pieces merged):
  - A message that must change what a worker is doing goes with priority "now"; "next" waits for the turn to end.
  - Every plan gets a fresh reviewer before building; every review found a fault that would have cost an hour
    (a proxy target, a wrong cause, a measure that could not see the fault).
  - Merge pieces that do not touch the same files in one test run; re-test only when main has moved since the
    worker's own run; a commit that changes only tools/ or ASKS.md can go straight in.
  - When a clean merge changes the Fells' ground or holds, git keeps main's FELLS_GEN: bump it by hand.
  - Gate a push of the Fells on the board of five seeds run on the merged commit itself, not on each piece alone:
    twice a combination made something new (a deadly first cliff on 1013; a vault top-out on seed 3).
  - Never run CPU-heavy subagents on the lead's machine while it runs npm test: the timed tests (t_mat, t_mech)
    fail under load.
  - Measure as the owner meets it: a climber driven at a person's pace with the game's own reach (climber.js), a
    fresh reader of real photographs, a first visit served over http with the bake; a number the survey computes
    by itself (the hold graph's reach was 1.3 m against the game's 0.82) can be wrong for a whole night.
- Every half hour or so a fresh agent is shown the lead's timed log and asked only where time is being lost; and once a round another, shown the goals and the results, is asked whether the whole thing makes sense. Both have been right about things the lead could not see.
