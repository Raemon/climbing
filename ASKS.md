# What the owner has asked for

Only what the owner has said, in their words where it matters. Nothing here is the lead's own idea unless the owner
confirmed it. The lead's working marks and tools (the board's numbers, the fifths, the readers' test, the driven
bodies) are in CLAUDE.md: they are ways of checking, not requirements.

Status: done, partly, not yet, or later (asked for, but not now). Last brought up to date 20 Dec, 03:45, from the board over seeds 1013, 7, 1, 2, 3 (the zone measure: a move is "required" in a zone on a seed when the fastest-way search finds no way through that zone without it).

## The climber (26 Dec)

- **"The female character looks weird and gross, try to make her look exactly like this"** (a painting of a red-haired
  climber). Done, on main: her own head, hair and kit (`src/emberHead.js`, `src/emberKit.js`). Not judged by the owner.
- **"She can do shoulder rolls."** Built: Ctrl tapped at a run or on landing (held, it is still a slide). (The tap is the
  lead's choice of key, not asked for.) Seen from outside; through the eye it is the deep stoop it was.
- **"Her idle pose doesn't look so distorted."** Built, on the title and in the game.
- **"She walks and runs more naturally."** Built: strides at a person's rate (about 160 to 190 steps a minute; it was
  about 250), arms that drive, hips and shoulders that turn against each other.
- **"Her legs and elbows can't bend in unnatural ways, if you would need to position them unnaturally instead she should
  fail to do the action (dangle an arm, fail to reach, dangle a leg, etc, in a way that feels natural ...)."** Built:
  `src/joints.js`, held to in every frame by `test/t_joints.js`. A foot with no place its leg goes to hangs; a hand sent
  past its reach stretches, comes short and drops; a hold the arm cannot be on is lost, if the other hand holds.
- **"Her proportions seem a bit off, should look more feminine, and animations should feel more natural."** Built, not yet
  judged by the owner: her own build on the shared bones (`form` in `src/climbers.js`: narrower shoulders, the feet and
  knees under her), clothes cut to it (bust, waist, hips), a larger head; the stride made for legs her length (at the
  walking speed, 2.8 m/s, a light jog, as a person's is), the hips' rise and fall 6 cm where it was 13, and swaying over
  the foot that has the weight. `FILM=1 node tools/poses.js all` films her going from one move to the next.
- **"Don't feel constrained by the existing animation / skeleton, they look far enough off we should be making pretty major
  changes."** Followed.

## The night of 20-21 Dec: what the 3D engine's changes broke, and what the owner asked after playing

Brought up to date 21 Dec, 06:45, after an audit of every ask against main and a measure of every cliff. Each is with a worker; main has what is marked on main.

32. **Loading** (23:15): "The home page and game now take a long time to load instead of being close to
    instantaneous." Then (00:14): "4s is better but we want < 1s". Mostly, pending the owner's own numbers.
    - On main, measured in headless SwiftShader over localhost with the bake, a first visit in a fresh profile:
      - a still of the title (the poster) on screen at 0.25 s, faded to the live title once its programs are made;
      - the game made at 0.8-1.0 s (was 4.6 s; the first frame was 89 s);
      - a click at 0.5 s or 1 s shown within 0.5-1.0 s (was 11 s);
      - Climb to the first frame 4.5 s (one indivisible SwiftShader first draw; expected well under 1 s on a GPU,
        but not yet measured there, so not yet met).
    - What changed: the shaders built once, for the target drawn into, with the style's detail fixed (stone programs 6
      to 2); no 3D drawn while the poster covers it, one program built a frame; the title's ledge and the climbers'
      heads made in a worker; the island's waymarks carried in the bake; the sounds out of the page (4.9 to 2.9 MB,
      0.9 MB on the wire); fonts not blocking; the baked start preloaded. Merging: programs 47 to 43.
    - "Copy load timings" (under ?perf) is live, for the owner's real GPU and connection: the only measure of "< 1s"
      that counts. Not yet received. Until then "< 1s" is met only by a stand-in (a still of the title in headless
      SwiftShader over localhost), not as the owner would measure it.
33. **Cliffs** (23:15): "at least on the Fells, the cliffs do not have the right mix of climb ability. I had asked to
    have a variety of realistic outcrops and pits that you could climb that were stamina draining, with places to rest
    at 1/2 or 1/3 and 2/3 up the cliff. Instead now the cliffs just seem unscalable." Then (01:40): "the climbing still
    feeling like a ladder instead of an interesting patchwork of challenging handholds". Mostly: climbable, no early
    throws and not a ladder; the look still part built.
    - On main: the shore cliff under the Causeway given back its holds (an option meant for the Causeway's clefts had
      blanked it: 5 holds where about 200 were meant).
    - On main: tools/survey/climber.js, a driven climber with the game's input at a person's pace, using only holds in
      reach, resting where the game gives stamina back; validated on fells_before (which the owner climbed): 9-10 of
      10 cliffs up. And the survey's reach set to the game's (a hand never more than 0.82 m over the other; it had
      counted 1.3 m as plain climbing, so "no seed needs a throw" was wrong).
    - Measured by it on main as it was before tonight's cliff work: 18 of 31 cliffs up over five seeds; on 4 of 5
      seeds no way to the summit without a throw.
      Its "ladder" measure says the old Fells' cliffs were true ladders (even steps, 83-100% whole-hand holds).
    - On main (185d772): holds placed at scattered points in patches (knobs, slanting flakes and cracks, edges,
      slopers, the odd jug; few slots), not one per lattice cell; rests as buttress tops and scoop floors to stand on,
      6 m or more up. climber.js over five seeds: 25 of 26 cliffs up (main had 18 of 30); on the shore 17% of holds
      whole-hand (85% before) and steps far less even. A fresh reader: "the marks don't line up in vertical columns"
      (no ladder), close to natural rock up close; from 15 m the shore still reads as rows of windows.
    - Merging (with the hills): clusters with bare rock between, sparser higher up; 26 of 26 up; on seed 3's
      Blockfield cliff the climber rests standing at 0.34 and 0.68 of its height; a reader called that cliff natural
      rock in 4 of 4 views. Next: the shore's holds fewer, more varied and slanting, still with no throw.
    - Outcrops and pits: on the cliffs above the shore only (cliffForms: blocks standing proud with tops to stand on,
      and scoops), and only where a cliff is about 8 m or more and the form 4.6 m or more over the ground. The shore,
      the first cliff met, has none: there a buttress or scoop let a body round its climb. Being tried again as scoops
      cut into the face only, high up.
    - Measured on main (climber.js, 5 seeds, every cliff of the way, 06:00): all 27 up; 2 throws in all (tiers 3
      and 5). Least stamina, median by tier: shore 0.70, out of the Causeway 0.79, Rift 0.33, Slabs 0.16, Blockfield
      0.82, summit 0.40: the low tiers barely drain, the higher ones do. Rests (tools/survey/rests.js): by the game's
      rule nearly every hold with a foothold under it gives stamina back, so hand rests are everywhere (16 to 58 per
      third of height on the 10 m shore cliffs) and there is no "safe section to safe resting section" structure.
      Real stances (the feet on rock) are on or near the line on only 9 of 27 cliffs; none of the four 10.5 m shore
      cliffs has one. The 1/3 and 2/3 pattern is used on one cliff (seed 3's Blockfield).
    - 14 of the 27 cliffs on the way are only 3 to 5 m tall, and 13 of those are low notches in a riser that is 10 to
      17 m tall within 15 m along it: the way finds the cliffs' low points, so a player meets few full cliffs.
    - On main (ff4e757): the shore's holds in 2 to 4 wandering crack lines with bare rock between (least stamina 0.33
      to 0.56, hand rests used, no throw; a reader at 5 m "natural rock", at 15 m still "tight vertical columns on a
      flat face"). A denser, gentler shore that read as "a hold ladder" is kept on claude/fells-cliff-rests (ed812d9)
      as the other option.
    - What still reads as built, for the owner to weigh: the cliffs' blocky shapes (slanting cliffs are 0.5 m stair
      facets of the voxel grid) and the field rock's level rows of slots in the Rift (its wall-runs depend on them).
34. **Reforged** (23:15): "the new conquest reforged look's design makes it too hard to distinguish small handholds
    from flat cliff with deep looking textures and normal maps." Done, as far as the style goes.
    - On main: in Reforged, faces where hands go are quiet (no parallax, no stone relief, no painted fake ledges); the
      lip line drawn at Ink's weight near the eye; a knob's front one plain pale stone; the line round a hole whole at
      its lip, thinner elsewhere.
    - Fresh readers, each shown one style, find small holds in Reforged as well as in Ink, with no more false marks.
    - Also on main, in every style: a slot's mouth drawn with an irregular outline (roundMouths; physics unchanged). A
      reader scored the faces 2.5 of 5 for "natural rock" (1 built, 5 natural) against 1.3 before. What still reads
      as built is the stacked-slab faces of the voxel grid, and straight-sided, flat-floored holes: the cliff worker's
      new hold kinds, and a larger question for the owner later.
35. **The hills** (01:40): "the hills before the cliffs are bumpy in a way that feels both annoying to play and
    unrealistic (should be more like smooth hills most of the time)". Done, on main (0c8a518, 45ff6f3, 83417bf).
    - Found: most of the jolt was the 0.25 m raster and a stiff camera spring, not the grade alone (the old Fells were
      as bumpy); the shore was a ~100% soil ramp.
    - On main: the view has its own softer step spring (body physics unchanged); the shore drawn out to a gentle
      hill, the roll's steep patches broadened, the noise that scattered single-block bumps and the land's pieces
      thinned; the shore's first cliff capped so a slip from its top is survivable. Sprinting, the view's jolt over
      the shore went from about 30-36 to 5-6.5, over the whole way from about 22 to 5.6; big jolts per 10 m 21 to 0.4.
      Every zone as it was; every wall-run crossing still got over all four ways.
    - On main (45ff6f3, 83417bf): the ink dropped on one-layer earth banks, the shore's broad swells eased (the way up
      to 1013's first cliff from 30-40% to about 25%), and such banks drawn as slopes in the picture, the body's ground
      unchanged and the feet set on the drawn slope while walking only, never on the wall (86% within 3 cm). A fresh reader: 5/5 "mostly natural, a
      smooth rolling slope" from 25 m and 5/5 "natural hillside" from the side (were 1/5 "ziggurat" and 2/5
      "stair-stepped shelves"). Left: small dark wedges at some bank corners; the land's slabs and grey blocks.
36. **No leaps up a cliff early** (01:40): "I want the cliffs to involve no required 'leaps' to proceed up the
    middle, until at least the second tier of cliff further inland (and even then have it fairly rare until the final
    tier)". (The lead reads "leaps" as throws from hold to hold; the owner was not asked.) Done on main, by climber.js
    over five seeds: no throw on the shore (tier 1) or out of the Causeway (tier 2); in the Rift (tier 3) one cliff
    with one throw; in the Blockfield (tier 5) one cliff with one throw; none at the summit (before tonight main had
    throws on 3 of 4 shore cliffs, and on 4 of 5 seeds no way to the summit without one).
37. **The Causeway** (01:40): "the causeway changed to being a bunch of too-small pillars, I want a wider variety of
    sizes and most should be larger. I also want it to be reliably the case that you can climb back up to the top at
    the beginning of the causeway section, but they get deeper/taller as you progress so that if you fall halfway
    through you have to go back to the beginning. Some of them should be large enough and far enough apart that they
    require/encourage running jumps." Done on main, but for the look.
    - Measured on main (causeway.js, 5 seeds, 05:38): tops' widest disc p50 2.5 to 4.9 m (was 0.7 on all five), tops
      under 1 m 2 to 15 a seed (were 75 to 178); the shallow start has a way out within 3 m from every cell; past the
      ramp no way out but back at the start, on every seed; nothing shut in that a body fits; longest fall into a
      cleft 7.3 to 8.0 m; hops from a near-stand 89 of 94 up.
    - Running jumps: at first only 5 of 23 designed wide gaps had a run-up, none on seeds 1, 2 or 7. On main
      (fac8980): every pair of big clusters near the way gets a 2.7-2.9 m gap; gaps with 4 m or more of run-up 2 to 14 a seed; driven,
      a walk fails 18 of 19 and a full sprint clears 15 of 19 (the 4 misses traced to the tool's landing test, not
      proven), so every seed has at least one gap that needs a run.
    - Its look: a reader called it "mostly built: a street grid of buildings"; columns at their own heights, wobbling
      clefts and rubble (on main) did not change that. What would (tops stepped column by column, or clefts broken
      into pools) fights the big tops with run-ups and the cleft network that carries a fallen body back to the start:
      a question for the owner.
38. **Further inland** (01:40): "I haven't tested further in but it should still require additional moves to progress
    further inland and eventually require combining different moves". Held so far: every merge keeps the board's zones
    (one move required per zone, then two together, then three) on five seeds; the Causeway's rework loosened seed 1's
    Slabs (crawling avoidable at +19 s). With the hills and the cliffs, no deadly miss in the first third on 1013, 7
    and 2, and the summit reached on all five.
**Open questions for the owner** (21 Dec, 06:05; nothing above waits on them, but each decides the next step):
- Rests: the game gives stamina back on any two half-hand edges with a foothold, so rests are everywhere. "Cliffs
  shouldn't have too many places where you can rest an entire hand" suggests only whole-hand holds and stances should
  rest you. That is a change to the game's rule (src/player.js updateStamina), not the cliffs': yes or no?
- The way finds the cliffs' low notches (3-5 m), so a player meets few full cliffs: should the cliffs keep their
  height along the way (no notches near it)?
- The Causeway's look: accept the street-grid look, or trade the big run-up tops (stepped columns) or the cleft
  network back to the start (broken clefts) for a more natural one?
- The cliffs' shapes: what still reads as built is the rock itself (0.5 m stair facets on slanting cliffs, flat
  four-sided faces, the Rift's rows of slots that carry its wall-runs). Worth changing how rock is built?
- The shore: dense holds keep it throw-free but read as rows from 15 m; fewer holds read as rock but drain harder.
  Which way?
- Loading: the "Copy load timings" paste from the owner's machine (?perf), the only measure of "< 1s" that counts.

39. **How the work is done** (23:17-23:33): "get started fixing all three with different sub agents have other sub
    agents review the plans of the first sub agents do all of them in parallel ... as each piece finishes merge it into
    origin main"; predict every call's time and its earliest sign of trouble, judged by what a frontier model can do
    ("I don't want you to spend unnecessary time waiting for things"); "proactively think about how to anticipate and
    resolve bottleneck, especially for anything relating to measuring"; and (01:40) "make sure all requests are
    handled". Done and followed: a worker for each, a fresh reviewer for each plan (the loading plans' reviews were
    sent to their workers by message and are not written into docs/plans/load-*.md), each piece merged when the full
    suite passes, the rule in CLAUDE.md. Publishing now puts the game out as soon as the tests pass, before the worlds
    page's pictures.

## The goal now (22:07)

1. **The Fells meet every requirement below.** Not yet. The new Fells meet several; see each item below. (On the owner's word at 01:40, "merge incremental progress onto origin/main each time it seems to be an improvement", the new Fells go to main as each step passes the tests.) 02:30: held back from main for a throw needed on the
   opening seed's first cliff (since the harder cliffs, 01:20). 03:40: mended (cracks 2 m apart, rests 2.6 m wide; no
   seed of five needs a throw) and the new Fells put on main (6cb137e), all 45 test files passing.
2. **One second world, "with a different set of mechanical introductions and aesthetic vibe", at "a finished polished
   quality".** Not yet. The lead's pick, not the owner's: the Table (its first move a wall-run; a pale limestone mesa).
   Open question: the Fells must now force a wall-run too, so the two share that move and differ in its order and in
   what comes with it; the Long Drop (drops and rolls, going down) would differ more. The owner may choose.
   Asked of the owner at 01:50: the Table or the Long Drop? No answer yet.
   02:15: the Table's shore now requires the wall-run on 4 of 5 seeds (its first lesson, where the Fells' is the
   hand-climb); the clints the wall-run 4/5; nothing required above them yet; all five seeds reach (248 to 298 s).
   Where the Table stood (00:50): all four seeds tested reach the top; the shore's wall-run required on one seed of
   three; on the table top the wall-run required on three of four (the pits' far walls blank, a crossing at every
   fissure on the way); every crossing driven four ways; harder cliffs, the rim no longer a ladder. Not finished: no
   crawling, no forced move in its first zones but the climb, not yet looked at whole in the game.

## Every finished world

3. **One life** is the rule to design around. (14:20) Partly: on the new Fells every seed's fastest way still has a miss that kills somewhere (one at 16% in on seed 2); a careful way avoids most.
4. **Longer and more interesting than the Fells** were: "One life is still the rule to design around. I want it to be
   longer and more interesting than the fells currently are." (14:20) Partly. (Said of the worlds being made then; the
   lead takes it for every world.) The new Fells (02:15): somewhat longer, 205 to 276 s of perfect play against about 185 to 199 before; a summit zone with its own content is being made (growing the mountain taller added only 4%).
5. **The first couple of zones each force one mechanic, introduced one at a time**; other moves may be optional in a
   zone, but each zone has "one mechanic that you have to do in order to proceed": no way on without it, not merely a
   cost to go round. (22:04) Partly, on the new Fells, by the zone measure over five seeds (00:23): the shore requires
   the hand-climb 5/5; the Causeway requires the hand-climb again 4/5 (the leap between columns, which would be its
   own new move, is not required); the Rift requires the one-wall wall-run 4/5. 02:15: the Causeway's clefts
   now have holds only on faces that look up the hill, so its leap is required: 5/5 when made, 4/5 since other changes
   came in (seed 1013 has a way round at +16 s; being mended). So the first three zones: climb, leap, one-wall run.
   03:40: the leap is required 5/5 again (1013's way round was a throw up a cleft wall, gone with the throws).
5a. **The owner's refinement (22:24)**, after reading that the lead had written "forced" as "or costs 30 s or more to
   avoid" ("this actually is maybe a better rule than mine now that I look at it. But, the way I would conceptualize it
   is:") "each zone should have one required mechanic for progressing. You can bypass a zone but only by moving far enough to enter a new zone (which should have a natural-feeling aesthetic and geologic transition). And each world should be designed such that no matter which way you go, you always have each mechanic forced (not necessarily in the same order), and then multiple mechanics integrated (first with 2 and then with 3 integrated mechanics)." Not yet. (Which moves count as "each mechanic" has not been settled with the owner; the lead reads it
   as the moves the game has: climbing by the hands, leaping a gap, the catch or kick to a lip, the wall-run, the
   two-wall run, crawling; and perhaps the roll.)
5b. **How to get there (23:20):** "fwiw I think I prefer to solve this by you deliberately creating procedural worlds where 'it's pretty likely on average' you'll need to pass a check, rather than trying to rely on formal guarantees (which I think will take a lot longer). Although I think it should be fairly possible to make things a requirement by, say, always having a cliff in an area, or a series of crawlspaces, etc, in practice." So: build each zone deliberately of its feature,
   across the zone, and judge "required" on average over seeds, not as a proof on every one.
6. **Zones higher and steeper up force mechanics in combination**: "a wall run and then jump to grab a ledge", or "a
   lot of crouching to get through tunnels while interweaving that and climbing, instead of tunnels being a thing you
   briefly crouched through and then don't really engage with". (22:04) Partly, on the new Fells: the Slabs require
   a wall-run that ends in a catch (a pair) on 4/5; the Blockfield requires crawling, with climbing, on 5/5 (burrows
   crawled and climbed by turns); no three together required yet. 02:15: the Blockfield's every burrow now
   comes out to a run along a wall over a pit to a lip, and its wall-run, crawl and catch are each required on 5 of 5;
   the measure's "three together" reads 0 of 5 (whether that is the measure's fault is being checked); a summit zone
   built to require three together was begun and stopped (02:28) uncommitted. 03:40: with the measure mended (a chain
   of moves is no longer broken by pacing on a ledge), the Blockfield requires the three together on 5 of 5.
7. **Where wall-running is the move, the place makes that obvious**: of the Fells, "never gave me a point where it was
   really obvious that the thing I was supposed to do was wall run. I kept thinking I was supposed to jump and then
   failing. I want some worlds that are set up similarly." (14:18; what the last sentence means was not asked) Partly:
   the owner on the Table's new crossing, "yes this is more clearly a wall run" (21:45).
8. **The wall-run's rule stays** (it needs a sprint): "I don't think we should change the rule, just tweak world
   design such that it's more obvious." (21:38) Done (the trial option was taken out).
9. **No pointy ridge under a metre wide**: "there should not be any places where a ridge is very pointy and less than
   one meter wide; right now some terraces and cliffs have little pointy parts at the top that the game lets you climb
   on, but feel unnatural." Allowed: the thin edge of a larger flat ledge directly
   against a wall, as where it signals a wall-run. (22:07) Partly: thin tops within 30 m of the way cut from about
   800 to about 100 on the new Fells; not none. 02:15: 57, 50 and 66 on seeds 1013, 7, 1 (teeth on fissure edges
   taken down); most of those left on 1013 are the tops of the two-wall crossings' fins (one column wide), being
   thickened, then burrows, lone columns and the land. 03:40: fins thickened at the back: 41, 28, 60; left are
   burrows, fissure edges, the land, the roll of the ground, culverts and hurdles.
10. **Cliffs get harder further up**; few places to rest a whole hand; "you move from safe section on the cliff to
    safe resting section on the cliff and in between have to make some tough choices about where to grip without
    running out of stamina"; not "a ladder of easy handholds"; on the margin, more like real cliffs. (22:18) Partly:
    rests now pairs of seams between stretches of small holds, graded by height on the mountain, high faces read as
    real cliffs; but the highest cliffs on the way are short and not hard, and low faces look busy. 01:20: cliffs high on the
    mountain are hard whatever their height (a rest only at the lip), low ones quieter.
11. **No floating platforms or staircases on the mountain, no set pieces "cobbled together kind of randomly"**: said of
    the Haar, whose "mountain itself was supposed to be mostly closer to the fells" and whose tower at the top "was
    supposed to be kind of surreal". (14:01) On the new Fells: not met yet. From the start the mountain reads as a
    stepped pyramid (cause found: the new profile below the Rift; mending under way); a built-looking frame there
    was removed; some pits are ringed by flat walls. 02:15: the
    fissures' walls are broken (ledges, buttresses, talus, fallen blocks), plain from inside, modest from the lip; the
    start still reads as a stepped pyramid (the profile's bend was tried twice and lost the Rift's wall-run; the
    shore's steps are now to be broken in place).

## The Fells

12. **Keep the Fells** (as a finished world) and improve them: "The structure ... is pretty good, but kind of boring.
    The gameplay is pretty similar all throughout ... the jumping focused ones aren't very interesting. There isn't
    anywhere that leverages wall running." (14:01, 14:18) Partly: the new Fells have zones that ask different things
    and require wall-running; climbing is 43 to 54% of the time (was about 60%); not live.
13. **"The world needs to force a one-shot wall run before introducing two step, as well as making both more
    obvious."** (21:58, just after seeing the Fells' two-wall crossings: the lead takes "the world" to be the Fells; it
    may hold for the second world too.) Forced: a plain jump that also gets over does not force it. Partly: the
    one-wall run is required in the Rift on 4 of 5 seeds, a plain jump away from the wall falls; the two-wall
    crossings come after it, but nothing shows the two-wall run is required (02:15: a summit zone that requires it is
    being made).
14. **"There should be more crossways so there's not a long wandering if you miss it or fall; when you fall also, it
    should be easier to get back up to the preceding ledge so you can try again to do the wall run onto the next
    ledge."** (22:02; the same note on "the world".) Mostly: two catch-high steps beside each crossing bring a body
    back to where its run began in about 3 to 4 s (most pits; some deep ones fail); crossings stand at or near every
    fissure the way meets.

## Worlds and the page

15. **Draft worlds and finished worlds; the game shows the finished ones by default.** (14:18) Done.
16. **Retire the Haar as a finished world.** (14:18) Done.
17. **Many drafts and many distinct variations**, set up like funwalking to give many worlds "but with a bit more
    curation"; **nothing specific taken from funwalking.** (14:18, 14:20) Partly: fourteen worlds, several alike.
18. **A page on the website with all the drafts, to set each permanently finished or draft and rate it, with a guess
    of how good each is.** (14:32) Done: worlds.html.
19. **At least a couple of really good worlds that have been through a lot of iteration.** (14:32) Not yet. (In the
    lead's reading, the goal above now stands in its place.)

## How the work is done

20. **Iterate fast**: look at a world's results and shape, notice what is wrong visually or holistically. (14:01) Done:
    the survey tools.
21. **Generate many variations of an idea in minutes and show the data so it is quick to review, with deep judgment
    applied.** What takes too long is "building and testing a world", not a sub-agent's thinking. (14:27) Partly.
22. **"Find a way to make it possible to generate 10 worlds per round and have them all be good quickly and
    efficiently."** (14:25) Not yet. (In the lead's reading, set aside for now by the goal above.)
23. **Never start a long process and just wait**: guess how long and when a fault would first show, a timer for each;
    look at the first, assume broken at the second. (14:23) Done: in CLAUDE.md, and followed.
24. **"You can spin up multiple cloud instances so that you aren't bottlenecked on CPU in one computer"; keep thinking
    while sub-agents run.** (14:23, 14:27) Done.
25. **A sub-agent that "only has the high-level goals but doesn't look at the fun walking or climbing repo code" for
    "ideas for maximally fast iteration at a parkour game level design", told "don't assume any existing solutions are
    good"; then the lead's own best guesses; then a sub-agent review of "does the whole thing seem to be making
    sense"**, against being anchored on what came before. (14:20) Done, and the review repeated each round.
26. **Sub-agents that look at the process now and then for where time is being lost.** (14:32) Done, about each half
    hour.
27. **Merge finished pieces to main as they are done.** (19:20) And (01:40): "go ahead and merge incremental progress onto
    origin/main each time it seems to be an improvement". Done each time, after the full tests pass.
28. **Keep this checklist of only what was asked; a sub-agent checks that the documents do not present the lead's
    guesses as decisions.** (22:07) Done 22:25: fourteen faults found and mended here, in CLAUDE.md, README.md and the
    page's notes (the worst: "forced" had been written as "or 30 s to go round", weaker than the owner's words).

## Later (asked for, not now)

29. **Rebuild the Haar's goals**: "a somewhat consistent but pretty different each time procedural layout that didn't
    just vary within zones, but across runs"; "near future ... an improvement to the fells and then rebuilding the
    haar". (14:01, 14:18)
30. **A system that includes building**: "arbitrary levels similar to what the haar was originally going for". (14:18)
31. **The pier as a boat yard** where boats are lashed together for a reason; **houses that are real houses** shaped
    for climbing, not simulacra. (14:18)
