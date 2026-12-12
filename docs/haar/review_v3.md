# Review of the Haar v3 design

*Reviewer stance: an independent level designer and engine engineer. Skeptical on purpose.*
*Inputs: `haar_design_v3.md` (all of it), `haar_tech_brief.md`, and source at HEAD of `claude/world-three-redesign-n3vk30` (`player.js`, `world.js`, `region.js`, `render.js`, `terrain*.js`, `harbour.js`, `places.js`). No source or design text was changed.*
*Decisions made since v3 was written: (a) the summit raise to about 200 m and the tower to about 420 m are approved; (b) muted versions of the new accent colours are approved; (c) **delivery is one era per PR**, not one big PR. §6 and §7 are written for (c).*

---

## 0. Verdict

v3 is a strong document. The proof rule, the lethality rules and the fork contract are the right ideas, and most engine claims I checked hold. Five problems need fixing before implementation starts:

1. **The skeleton contract can't be enforced the way §1 describes.** In this engine holds come from how neighbouring boxes sit (`world.js:252-305`). A keep-out of ±1 m, checked with a box hash, misses the most likely failure: a dressing just outside the keep-out that adds a hold or a foot route and makes the tagged move unnecessary. (§4)
2. **The one-life numbers don't add up for a 70–95 minute run.** There are about 15 lethal cruxes per path, and the crux of each zone is also its hardest move. Even at a 5% death chance per crux, only about half of runs reach the top, and the deaths fall where the most time has been invested. A "≥45 s faster" reward can't outweigh that, so the risk-for-time trade in G12 doesn't work. The Scree and the Incline are safe routes that slip past G12. (§3, §2)
3. **The cold budget is too tight for a player who can't see the exit.** A 10 m swim at 1.6 m/s, plus stun, the dip under water, and the slowdown as cold builds, leaves about 1.5–2 s of margin with perfect play. Swimming across the edge of a swim field kills instantly because the float height equals `killY`. (§3.3)
4. **The test and stream budgets are underestimated by about 5–10×.** "Full-island reachability on 3 seeds in ≤40 s" implies hundreds of tiles at 0.5–1.3 s each. The dense sea and town zones will exceed the constructor and tile targets. At run speed, tile streaming can't keep up on the Long Line. (§5)
5. **Era variants differ only in looks, because the design requires it.** Skeletons fix every move-relevant box, so an era can only change things off the line. That is fine for a story told across runs, but T4–T6, the lid lines, the hubs, and the S↔I pairs read as reskins. About ten of 21 cruxes are the same `PITCH` 0.7 hold ladder. (§1)

6. **A newer binding requirement, procedural choices *within* zones, makes the fixed skeleton per place too rigid.** §8 replaces "proven once per skeleton, dressed per era" with **proof-carrying generators plus a fast verifier per generated instance**, and picks a generative mechanism for each zone type. That also makes most of problem 1 (cross-era equivalence) unnecessary.

**First era: Iron**, as the coordinator suggested. The engine argument agrees: the material-cell pipeline is framework and has to be proven in PR 1 anyway, and Iron's objects are the most box-shaped. PR 1 also needs a **greybox era**: the bare skeleton, used as the reference for the equivalence checks. §7 gives the split.

---

## 1. Era distinctness: real variants or reskins?

### 1.1 The structural limit (Major, by design)

D2 and §1 fix every move-site box and keep-out volume per skeleton, and ○ extras may not change tags or add lethal edges. So in every era the player makes **the same moves on the same boxes in the same order**. Only silhouette, material, props, light and sound change. This is a consequence of D2, not a mistake, and it makes the across-runs story work ("the same line of jumps as the moored hulls"). But "genuinely distinct" can only mean distinct to look at. The design should say so, and buy some play difference cheaply:

- **Fix A: slot alternates.** Give each skeleton 2–3 alternates at one or two slots, each proven once and independent of era. Examples: the Crane Basin's middle span as a bar monkey *or* a wall-run; Knife Ridge's notch as a WR *or* a vertical dyno. Each era's dresser **chooses** an alternate, with era-specific weights (Iron likes girders and monkeys; Wild likes fins and wall-runs). The proof rule still holds, because a tag is proven per alternate. The repeat player then meets a different move at a familiar place. That cost is far below that of a new skeleton.
- **Fix B: ○ extras that matter.** Today's extras are cosmetic side lines ("a capstan vault"). Let each era's extra be a **real shortcut with its own P-risk** that rejoins after the crux. It must never bypass the crux; that is tested by `reach.js` with the crux edge removed (§4.4). Then an era changes which shortcuts exist.

### 1.2 Weakest places and eras

| Where | Problem | Fix |
|---|---|---|
| **S vs I pairs** (the Guard, Finger Heads, Graving Docks, Chapel, the Fold) | The I variant is "the same with" bricks, caissons, railings or a deckhouse. In fog they read as one place recoloured. | Give I a different **mass**, not a different trim: Finger Heads I as a container stack and a gantry (not a brick warehouse); Graving Docks I as a floating dock (a steel U-section in water, not stone docks with caissons); the Fold I as a railhead or turntable yard. |
| **T5–T6** (Knife Ridge, Tor Fields, Sledge Stair, Summit Slabs, The Ways) | Each variant is a prop on rock: cairn, cross, stanchions, sledge. This is 14–18 minutes of the run in which the era barely shows. | Each needs one **built structure the line goes through**: Summit Slabs I a survey tramway trestle, T a beacon-fuel slide frame, S a processional stair with a gatehouse. Otherwise cut one of these places (see §7.4). |
| **Lid lines** | Cairns, handbells, poles: props only. | This is acceptable, because the lid is meant to be blind. Leave it. |
| **Hubs** (Fish Quay, the Fold, the Gauge) | One-line dressings. Hubs are where the player stops and looks, so they matter most for the story. | Make each hub the **richest story set** of its era. Move the recurring-object budget there. |
| **Wild era overall** | Every place is "natural rock X": columns, fins, rifts, tors, crest, slab. Inside W, places blur together, and W has no lights, so G4 relies on rock-coloured silhouettes against rock (§2.2). | Use more vegetation and life as mass in W (the forest, the seabird cliff, a whale, driftwood tangles), and give the tended lamps' smoke to W landmarks. Lower priority, since W is not in PR 1. |
| **Ruin era** | It is planned as a "decay pass over S/I", and decay can't touch move sites, so the ruins are never broken where it matters. The "missing span" of the Drowned Yard is a gap present in every era. R risks reading as "S, rusted". | Give R its own **slot alternates** (Fix A): collapse routes, floors fallen into cellars, flooded rooms as Sw alternates. Forbid `D.fall` inside sites (§4.3) and use it freely elsewhere. |

### 1.3 The same crux everywhere (Major, fun)

`F` at `PITCH` 0.7 (a hold ladder, 8–12 m) is the crux or the main climb in Rooftops, Chapel (crack), Saltpans, Quarry, Gardens, Woods (trunk), Mast Yard, Tor Fields, Sledge Stair, Summit Slabs, and the lid exits. Each is "the top half of a face". G6 (cosine <0.6 between neighbours) doesn't catch it, because F is one entry in a vector of fifteen.

- **Fix:** add **G13 crux variety**: no two lethal cruxes of the same verb on one path within the same hub segment, and at most 3 F-cruxes on any path. Give faces their own sub-shapes that still obey `PITCH`: a traverse under a roof, a lip mantle over an overhang, a face that needs a lowering in the middle, a ladder that changes columns at a blank and forces a dyno. Tag them `F/trav`, `F/lip` and so on, so G13 can tell them apart.

---

## 2. Choice and signposting

### 2.1 What holds

The landmark layer is technically sound. `markGeo` already hands the far silhouette over to real stone tile by tile through `uMask` (`render.js:848-855`), and the camera's far plane is 3000 (`render.js:212`). I checked the fog numbers. In the shoals look (`fog 0.034`, `places.js:142`), the shader term `0.62·fogA·(d−14)` gives a transmission of about 0.13 at 110 m. With `uLandFog` 0.4 it gives about 0.44, which passes the ≥0.25 contract. Town landmarks at 150 m in the harbour look give about 0.36. So the **visibility** budget is plausible.

### 2.2 What the contract misses (Major)

1. **Contrast, not visibility.** G4 counts unoccluded rays and fog transmission. It doesn't check that the silhouette **reads against what is behind it**. Every uphill fork looks at landmarks with a higher tier of hillside behind them, not sky, and the Town zones' landmarks stand against the Town Cliff. Fog relief makes landmarks darker than the hillside behind them, which gives some contrast. But in W (no lights, rock-coloured masses) and in I (fog ×1.1, brown-grey, sooted brick) that contrast may be small.
   - **Fix:** add check 8, **contrast**. Using the JS fog mirror, compute the landmark's fogged luminance against the fogged luminance of the terrain or sky ray just past its silhouette. Require ΔL ≥0.08 over ≥50% of the outline. Where it fails, the dresser must raise the landmark to break the skyline or give it a glow or smoke.
2. **Class labels are not shapes.** "Pairwise different `cls`" is a string check. Several same-era pairs at one fork will look alike at 100 m in fog:
   - I at Fish Quay: `clocktower` and `spirelet` are both a thin vertical spike against the cliff.
   - S at Fish Quay: `spire` (Bell Tower) and `bellcote` are both church towers.
   - T at Fish Quay: `watchtower` with fire and `stave` with fire are both tall timber with a flame on top.
   - R at Fish Quay: `stump` (broken tower) and `nave-ruin` are both broken stone masses.
   - I at T1: `tall-chimney`, `pylon` and `crane-cab` are three thin verticals. At the Guard, `jib` and `floods` are both lattice masts.
   - Across tiers: `chimney`/`tall-chimney`/`mill-chimney` and `pier`/`piers` are near-duplicates. They may never meet at one fork, but the names show how close the shapes are.
   - **Fix:** make the static distinctness check **geometric**. Rasterise each landmark's `solids` into a 24 × 48 silhouette, normalised by height and centred, and compute a 4-number signature: aspect ratio, top shape (pointed, flat, arm, notched), mass centroid height, and hollowness. Require IoU <0.55 and a signature difference on ≥2 axes for every pair at a fork in every era. This test is cheap and it catches the pairs above. Then redesign them: the Fish Quay should always offer one **tall-thin**, one **wide-low** and one **arm/horizontal** shape, in every era. Make that a rule of the variant tables, not a coincidence.
3. **The tower swamps every fork above the lid.** It is excepted from the decoy rule. But at the Gauge and above, every option sits beneath it, and the honest-bearing tolerance (30°) can't separate options that are all "toward the tower". Options at T4–T6 need ≥30° separation, not 20°, and their landmarks should be placed on the **outer** side of their zone.

### 2.3 Dominant routes (Major)

The design's answer to dominance is G12: a P option must be ≥45 s slower than the fastest L option. That doesn't work with one life (see §3.1): 45 s can't outweigh the risk of losing 60+ minutes. Players will pick by **how many lethal cruxes a route has**, then by which verb they trust. Findings:

| Fork | Dominant option | Why | Fix |
|---|---|---|---|
| **Fish Quay → (Scree)** | **The Scree** | The Scree skips the town zone's lethal crux for about 4 minutes. It still meets G12, because the T1 zone it enters has a crux. Over a long one-life run, 4 minutes to skip a lethal move is cheap. | Cut the Scree as a route. Keep it as the **way back** from town catches, ending at the town's lower bench, never at T1. Or give it a lethal crux of its own and make it ≥8 minutes. |
| **The Fold** | **The Incline** | One zone with one lethal crux covers T2–T3. The other lanes are two zones with two lethal cruxes. | Give the Incline two lethal cruxes (it spans two tiers), or give it a cruxless lid entry and one more lethal pitch. Add to L7: **every path in a hub segment has the same lethal count, ±0**. |
| **The Guard** | **Finger Heads** | It is straight ahead (one WR along the flank, against a bar ladder up and down for the flanks), it is always drawn, and it has no lethal edge. Crane Basin and Docks each have one. | This is the sea, so the stakes are low. But to keep routes balanced, put the flank options' lethal cruxes on ○ alternates, or give Finger Heads a 14 m-plus water crux. At minimum, put the Guard's straight line **behind** the bar-ladder deck, so that no option is the default. |
| **Every fork** | the option whose crux verb the player trusts most | This is good. It is the real choice in a one-life game. | Make it visible: each option's **crux** should be seen from the fork or from the zone entry (the boom, the viaduct, the notch). Today L4 only requires the drop to be visible from the take-off. Add "preview from the entry". |

**G12 rewrite:** replace the 45 s rule with (i) equal lethal counts per path within a segment, (ii) at each fork the options' crux verbs differ, and (iii) each crux is in view from its zone's entry.

---

## 3. One life over a long run

### 3.1 The hazard arithmetic (Critical)

From L7 and §9.2: about 7–8 lethal cruxes on the island and 7 on the tower, counting F2, F3, F4, F5 ×2, F6 and F7. That is about **15 per path**. (§9.2 says 6 on the tower. Fix the count.)

| Death chance per crux for an onsight player | Chance of a clean summit | Expected runs to the first summit | Mean time lost per death |
|---|---|---|---|
| 3% | 63% | 1.6 | about 45 min |
| 5% | 46% | 2.2 | about 45 min |
| 10% | 21% | 4.8 | about 45 min |

At 5%, the first summit takes **2–3 hours of play**, and two thirds of the deaths cost more than 30 minutes. The tower puts seven lethal edges at difficulty 4–5 in the last 20 minutes, where the most time has been invested. The design also places each zone's lethal edge **on its hardest move** ("the crux"). That couples difficulty with lethality, which is the wrong pairing for a one-life game.

**Fixes:**
1. **Separate hard from deadly.** A lethal edge must have **≥20% margin** against the measured envelope: LJ ≤3.1 on a full run (envelope 3.9), K lips ≤3.6 (the design allows 3.9, a 0.1 m margin against 4.0), C ≤2.75 (against 3.15), WR gaps ≤5.0, vertical dynos ≤1.5 and sideways ≤2.4. The **hard** move of each zone is a P edge with a proper catch. The deadly move is easy but exposed. This also makes L4's "you can see it coming" true in practice.
2. **A hazard budget in code.** Each lethal edge gets an estimated `p` from its margin (for example `p = 0.01 + 0.15·(1 − margin/0.4)⁺`). `t_graph` asserts `Σp ≤ 0.6` per path (about 55% clean summits for a first-timer), with ≤0.15 of it on the tower above F4.
3. **Lethal count:** cap the island at 6 and the tower at 4 (F3, F5, F6, F7). Use the net rule for the rest.
4. **Teach before testing (new rule G14).** On every path, the first mandatory use of each verb (Ro, Lo, Dy, WJ, Sw, Sb, WR) must be at a P edge. Today the roll-drop is first met as the Graving Docks' lethal crux, and Ro is a timing input (0.32 s window) that the player may never have used. Lowering and dynos have the same problem at the Overhang and the Ropewalk.

### 3.2 Is it fun at 70–95 minutes?

- Roughly 1.5–1.9 km of mandatory line is fine. Climbing games with long runs work when **the middle changes texture**. Here the texture is varied up to the lid. From the Gauge on, it is three zones of "face top half" or similar (§1.3), then a tower that reruns the core set. Cutting one of T5/T6 (§7.4) and adding crux variety (G13) does more for fun than any era work.
- **Browser reality:** a 70–95 minute session with no save loses everything to a tab reload, a laptop sleeping, or a crash. D5 forbids checkpoints. A **suspend-on-quit** save is not a checkpoint: it is written on page hide, deleted on load, and offers no rewind. It doesn't violate D5 as I read it, but it is the user's call. Raise it as an open question.
- **Soft-locks are fatal to the run.** A generated pit with no exit costs the whole run, and there is no give-up key on the Haar. Add `R` to restart (abandon the run), and add the L2 "way back" for **every** catch surface to `reach.js`, not just a sample.

### 3.3 Cold and swimming (Major)

The time budget for a miss into water with an exit 10 m away (W2's limit):

| Step | Time |
|---|---|
| Entry stun (fall >3.6 m) | 0.6 s |
| Eye under water, getting oriented in thick fog, looking for the exit | 0.8–1.5 s |
| Swim 10 m at 1.6 m/s, slowed by `(1 − 0.4k)` from about 4 s | about 6.6 s |
| Grab the first rung; feet below `waterY − 0.8` still count as immersed | about 0.5–1.0 s |
| **Total** | **8.5–9.7 s of the 10 s** |

So a first-timer who doesn't know where the exit is dies on an ordinary P miss. That breaks L2 ("every other miss is caught").

**Fixes:** set W2 to an exit **≤6 m** of swim path (about 4 s). Count cold only while in `swim` mode, not while hanging. Raise `coldTime` to 12 s with effects from 40% (not 30%). Add **W6: every footprint cell sees an exit within 60° of the direction the player faces after entry.** Exits should be visually loud: the haul-out top is pale, and each ladder has a lamp or fender in every era (an object, not a route mark, so it is allowed under D6).

**Swim-field edge (Major bug in the plan):** `floatFeet = −1.3` equals `killY = waterY − 1.3` (`region.js:22`). With the planned tick order, a swimmer who crosses the boundary of `swimField` dies at once with `'abyss'`, with no warning. **Fix:** on the Haar, make **the whole sea swimmable** (field = true when `T.swim`). Cold already limits how far you can swim, so W1 and its "unreachable from every mandatory line" proof disappear. Keep `killY` as it is for the Fells.

---

## 4. The skeleton contract: is it enforceable?

### 4.1 How holds really arise

`World._ledgesOf` (`world.js:252-305`) makes a hold on **every top edge of every solid box**, unless another box sits within 0.01–0.09 m in front of it, or over the top within 0.092 m. Its class is capped by the box's own depth. Cells merge into boxes per column (`terrain.js:977-1040`), and `noLedge` is set when the cell above covers the top. So a hold depends on **neighbouring boxes and on how cells merge**, not on the site box alone.

### 4.2 Ways a dressing can silently break a route

These all pass §1's check (no solid box inside the keep-out, and identical site boxes after snapping):

1. **A bypass hold or foothold just outside the keep-out.** The keep-out is ±1 m to the side of the body path. A hand reaches 1.28 m sideways between shoulders (`feasibleWith`, `player.js:1063`), and a sideways throw reaches 3.9 m. A drainpipe, a rivet strip, a window sill or a crate 1.2 m beside a hold ladder or dyno gap creates a static route. Dy becomes F, and the negative driver would now pass. Ba "with no foot route" has the same problem when a dressing adds a ledge under the bars.
2. **A hold destroyed from outside.** A dressing box flush against a lip, within 0.09 m, kills the hold or demotes full to tips. It doesn't overlap the site box or intrude into the body sweep.
3. **Cell merging.** A dressing cell stacked on a site cell in the same column merges into one box with a different top. Snapped hashes catch this, but as a **false positive**, so authors learn to ignore the check. Hashing boxes after meshing is the wrong place to compare.
4. **Role objects that change kind.** The same ladder role built as thin rungs (S/I), as protruding voxel jugs (W "a crack with jug holds"), or as recessed putlogs (S tower) gives different moves. Protruding 0.5 m-deep jug cells at 0.7 pitch with 1 m of headroom can be **vaulted up like stairs** (`findVault`, edges 0.4–1.25 over the feet). The F negative driver ("run+kick+catch from the base fails") still fails, so the check passes, but the face is now a staircase.
5. **Visual-only props inside the play space.** `bits` poles, sheets and the existing `keel`/`aframe` render with no collision. A "leaning gantry" (R) or "slewed jib" with axis-aligned collision shows one surface and collides with another. A drawn downpipe beside a lethal face invites a grab that isn't there.
6. **Decay (`D.fall`) in the R pass** removes random cells, including site cells, unless it is masked.
7. **RNG coupling.** If dresser pieces share the per-zone piece counter with skeleton pieces, an era changes the skeleton's draws. §7.3 excludes the era from the skeleton RNG but not from the counter.
8. **Thin against solid.** An era that builds a bar role as a non-thin `beam` extra makes it standable. The bars become a walk.

### 4.3 Making it enforceable

- **Compare in cell space, before meshing.** The skeleton emits its site **cells** (Draft occupancy, value class) and **extras** (with kind, thin and own depth). The equivalence check compares occupancy inside `dilate(sites, 1 cell)` ∪ keep-outs, plus every extra that touches that region, field by field.
- **Widen the keep-out per verb**, to the move's reach envelope: ±1.5 m beside hold ladders and bars, the full throw cone for Dy (3.9 m sideways, 2.5 m up), the wall-run band for WR, and the jump arc ±1 m for H, LJ and WR. Call it the **no-new-hold zone**: no new top edge with air in front may appear in it.
- **Compare ledges, not just boxes.** Build the zone alone in a fresh `World`, from pieces only with no terrain mesh, and run `addLedges`. The ledge set (y, e, lo, hi, cls) inside the no-new-hold zone must equal the greybox era's, to the cm. This catches failure modes 1, 2, 4 and 8.
- **Role kind is part of the contract.** A site says `thin`, `recess` or `solid`. The dresser may not change it.
- **Mask decay and visuals.** `D.fall` is a no-op inside site cells. Visual props inside the no-new-hold zone must be either collidable at the same AABB or flagged `decorHigh` (above 2.5 m over every standable top within reach).
- **Separate RNG streams:** `hashInt(seed, zoneSalt)` for the skeleton, and `hashInt(seed, zoneSalt ^ eraSalt)` with its own counter for the dresser.

### 4.4 Tests that catch it

1. **`t_zones` equivalence (fast, every era, every place):** cell and extra equality, plus ledge-set equality against **the greybox era**, which is the skeleton built with bare stone. Greybox is the reference, so the check works in PR 1, when only one real era exists.
2. **`reach.js` per era, crux removed:** build the patch graph of the dressed zone with the crux edge deleted. The out-port must be unreachable. Repeat for each tagged edge using its **negative envelope**: remove move kinds ≥ the tag and require disconnection. This is a graph search with no physics, at about 0.1 s per zone. It catches every bypass, including ones the no-new-hold zone missed.
3. **Re-drive per era, in `FULL=1` only:** the positive and negative drivers on every crux and every tagged edge. The default run drives only the greybox and the era rolled by the test seed.
4. **Seeded mutation test:** a test dresser that adds a 0.5 m cube 1.2 m beside a hold ladder must fail (1) and (2). One that adds a flush box against a lip must fail (1). This keeps the checks honest.

---

## 5. Engine risk and cost

### 5.1 What holds (checked)

- **The World's spatial hash** has `YOFF 512` with 2 m cells, so it supports y from −1024 to above 1000 (`world.js:8`). 420 m is fine.
- **Camera far** is 3000 and the sky dome radius is 1000 (`render.js:212, 295`). Fine.
- **The shadow camera** is an orthographic box of ±44 m that follows the sun target. Its altitude doesn't matter.
- **`B0/BH/BT`** hold 80 bands (`terrain.js:164`), enough for 7 stretch cliffs.
- **Lowering exists** (`player.js:1231`), so Lo is a real verb.
- **The tick order** for the swim check (`player.js:177`) is as described.

### 5.2 Where the plan underestimates

| Item | v3 estimate | Realistic | Why | Fix |
|---|---|---|---|---|
| **Full-island reachability test** | 3 seeds in ≤40 s | **150–400 s per seed per era** | About 1.7 km of line × ±20 m corridor is about 250–350 tiles at 0.13–1.3 s each (brief §5). | Test zones **standalone**: pieces only, in a fresh World with no terrain density or meshing, and port-to-port stitching checked on the abstract graph plus terrain samples at the ports. About 0.1–0.3 s per zone. Full builds only in `FULL=1`. |
| **TerrainD constructor** | ≤1.5 s | 2–4 s | The sea and town are built eagerly. Five sea zones of ships, cranes and hulls and three town zones are roughly 5–8× today's 71–80 pieces (0.4–0.6 s). | Build only the Long Line eagerly. Build the rest lazily per site, like the hill, but **pre-warm along the graph's out-edges** during the title screen. |
| **Tile cost in dense zones** | town tile ≤0.8 s | 1.5–3 s | `roAt` scans every overlapping ruin per cell (`terrain.js:662-679`), and ship and crane pieces overlap a lot. | Bucket each ruin's cell bounds per tile column before the cell loop: a per-tile `(i,j) → ruin list` grid. Today's cost is O(cells × ruins). |
| **Streaming at speed** | not addressed | fails on the Long Line | 5 ms a frame (`game.js:584-590`) gives about 0.3 s of build time per real second. A 0.6–1.3 s tile takes 2–4 s, and a runner covers 16 m in 2.6 s. The 24 ms "pending within 12 m" mode then stutters. The worst yield slice today is already 17–73 ms. | Pre-build the next tiles **along the zone line**, not by radius: a look-ahead queue from the graph. Raise the per-frame budget to 8 ms while running in a zone. Add a test asserting the worst slice ≤20 ms (not ≤40). |
| **Re-baselining** | "re-baseline t_chain, t_arm, t_room, t_mantle, t_gen" | a week of churn | They run on the Haar because it is the default world (brief §4). Every Haar change in P3–P9 moves them again. | **P0:** point those five tests at a frozen fixture, either `Region(seed,'fells')` or a saved box set, before touching the Haar. They test player mechanics, not the island. |
| **Tower F5 "floating pieces of this run's zones"** | bullet point | large | Turning voxel `Draft` pieces into extras (greedy box merge, materials, ledges, `sides` masks) is a new subsystem. | Use a **tower-local kit** of the era's object builders, the same functions as the zones but not instances. Cut "of this run's own zones" from PR 1. |
| **Landmark handoff for wide objects** | "uMask hands them over" | holes | `uMask` is per tile in xz. A jib or landmark crossing a tile seam loses its far half when the near tile builds, but its real extras install with the tile **containing their centre** (`terrain.js:1182-1205`). | Clip landmark solids by tile at authoring time (split boxes on 16 m seams). Test: each landmark solid lies inside one tile. |
| **Tower and `uMask`** | `aLand ≥ 2` uses `uTowerLo/Hi` | needs explicit exclusion | The summit tile is built at Tower Foot, so `uMask` would discard the whole tower silhouette. | The tower section path must **skip** the `uMask` test, not just add the y window. Spell this out in P2. |
| **`farHalf`** | not mentioned | needed | `farGeo` defaults to ±480 around the summit (`render.js:830`). An island radius of 500 plus the sea needs about 600. | Set `TerrainD.farHalf = 620`. At step 4 that is about 96 k vertices. |
| **`npm test` ≤150 s** | | about 300 s+ | Five eras × places × drivers, plus `t_graph` on 500 seeds, plus tower drives. | The default runs greybox plus one era. Per-era driver re-runs go behind `FULL=1`. Budget `t_graph` at 100 seeds by default. |

### 5.3 Critical path

```
P0 tooling (reach.js over World boxes, drivers, standalone zone builder, test decoupling)
 → P3 terrain rescale + haar_graph (validator, repair)
   → P4 zone kit + cell materials + greybox era + equivalence checks
     → sea zones → town → T1–T3 → T4–T6   (skeletons, greybox, Iron)
       → tower (TowerStreamer, F1–F7)
```

Swimming (P1) and the landmark layer (P2) run **in parallel** and join at the sea zones and at G4 respectively. The longest single item is the **28 skeletons with their drivers and negative drivers**. That work is about 60% of PR 1, not the engine changes.

### 5.4 Cut or defer (to keep PR 1 landable)

1. **The Scree as a route:** cut. It is a dominant safe route (§2.3).
2. **Mast Yard and Saltpans:** cut permanently. That is 10 fewer dressings over the project, and T1 draws 3 of 3.
3. **The swim-field system:** replace with "the whole Haar sea" (§3.3).
4. **F5 "this run's zones", the render-only rising cloud, the lid-underside glow, the graph map, era audio beds beyond existing samples:** defer.
5. **Pane material (K 10):** use the existing glass (K 5).
6. **Inner lines:** only brick and plate joints in PR 1.
7. **Weighted era roll and per-era meta:** come for free with `built`. No UI beyond the title line.

**Never cut** (agreeing with v3): swim exits, the landmark layer and G4, the proof rule, equivalence (as revised), the lethality rules, `t_graph` and `reach.js`.

---

## 6. Build plan and one era per PR

### 6.1 Problems with the 16-phase order

- **Too late:** the test decoupling (should be P0), the greybox reference era (missing), and the zone-standalone builder (needed by P6 tests and missing).
- **Too early:** P5 "looks and mood" for all eras before any zone exists.
- **Built for a world that no longer exists:** P11–P14 assume one PR. With one era per PR, they **are** PRs 2–5.
- **G4 needs real landmark geometry.** P2 tests it on the lighthouse and tower, but distinctness only means something once a fork's three options exist (the sea, P6).
- **No playable milestone until P10.** The first time anyone plays the run end to end is the end of the PR.

### 6.2 First era: Iron

I agree with the coordinator's lean.

- **Player intent:** "a shipyard of real ships, cargo and cranes with one long straight committed jump line" is the Yard era's whole identity: the trot mooring, the hammerhead crane, the floating dock, the shipbreakers' yard.
- **Engine:** the cell-material pipeline (cell codes ≥12, K 7–9, meshing, inner lines) is **framework**. If Sail goes first, PR 1 can skip it, and PR 2 becomes a framework PR in disguise, with every Sail zone re-checked against the new mesher. Iron forces the pipeline to be proven once, in PR 1.
- **Geometry:** Iron's objects (containers, hull blocks, girders, gantries, lattice masts, pontoons) are the most box-shaped of all five eras, so axis-aligned collision fits them naturally. Wild and Timber are the hardest (organic shapes), and they should go last.
- **Against Iron:** it is the furthest from today's harbour, so none of `harbour.js`'s current look carries over, and it needs plate, brick and iron materials at once. That is acceptable. Sail's advantage was only "reuse today's harbour", and §12 rebuilds the harbour as zones anyway.
- **Order for later PRs:** Iron → Ruin (Ruin over Iron is the cheapest second era, and it tests the decay masking) → Sail → Wild → Timber.

### 6.3 Splitting PR 1 so it is reviewable

One era per PR still makes PR 1 the largest by far: the framework, 26 skeletons, the tower and the Iron dressings. Keep it **one PR made of ordered commits, each green** (or stacked PRs into an integration branch, if the user allows), in this order. The game is playable from step 6 onward.

| # | Commit group | Contents | Gate (tests) |
|---|---|---|---|
| 1 | **Tooling and isolation** | Freeze t_arm/t_chain/t_room/t_mantle/t_gen on a fixture; `test/drive.js` (positive and negative drivers); `test/reach.js` (patch graph over World boxes); `zones.js` standalone builder (pieces → fresh World, no mesh). | Drivers prove each envelope row on synthetic frames; `reach.js` connects today's shoals and town. |
| 2 | **Swim and cold** | §2.5 with the whole sea swimmable, 12 s, a 6 m exit rule, cold only in `swim`. | `t_swim` (v3's list, minus the field-edge cases). |
| 3 | **Rescale and graph** | `eras.js` (built = [greybox, I]); `haar_graph.js` with the revised G12 and G13/G14 and a hazard budget; TerrainD at about 200 m; `farHalf`. | `t_graph` (100 seeds by default); `t_haar` A. |
| 4 | **Zone kit, materials, greybox era** | Cells ≥12, K 7–9, slab flag, extras `mat`; Place/Spine/Dresser; cell- and ledge-level equivalence; mutation tests. | `t_zones` mutation tests fail as they should. |
| 5 | **Landmark layer** | `lands`, `landGeo`, fog relief, tile-split solids, tower exclusion from `uMask`; geometric silhouette check. | `t_land`. |
| 6 | **Vertical slice: the sea, end to end, greybox + Iron** | Pier Head, Long Line, the Guard, Finger Heads, Crane Basin, Graving Docks, Spit, Fish Quay; temporary win at Fish Quay. | Every check of §4.4 on 3 seeds; G4 at the Guard; streaming look-ahead; **a human plays it**. |
| 7 | Town + T1 (greybox + I) | | as 6, plus G13 per segment |
| 8 | T2–T3, lid, the Gauge | | as 6, plus G7 |
| 9 | T4–T6, Tower Foot | | as 6, plus G12 on built geometry; full-island reach in `FULL=1` |
| 10 | **Tower (greybox + I)** | `TowerStreamer`, F1–F7 with a tower-local kit, win at the Last Pier. | `t_tower` |
| 11 | Iron look and story | Era looks, recurring objects, title line, end card. | probes |

**Minimum vertical slice to build first: step 6.** The sea zones of the Iron yard, with real swim, cold and exits, the Guard fork with three distant landmarks, the Long Line as the committed jump chain, and a temporary finish at Fish Quay. It exercises every risky system except the tower and the summit: drivers, `reach.js`, equivalence against greybox, materials, swimming, G4 landmarks, and tile streaming at run speed over dense ship pieces. It is also the part the user cares about most. **If the slice can't hold its stream budget or its G4 contrast, stop and fix before building the hill.**

---

## 7. Changes to the design, in short

| # | Severity | Change |
|---|---|---|
| 1 | Critical | Lethal edges ≥20% margin; hard moves are P edges; hazard budget Σp ≤0.6 per path; island ≤6 and tower ≤4 lethal edges. |
| 2 | Critical | Equivalence in cell and ledge space against a greybox era; per-verb no-new-hold zones; role kind (thin/recess/solid) fixed; `reach.js` crux-removed disconnection per era; mutation tests. |
| 3 | Major | Cold: exit ≤6 m, cold only in `swim`, 12 s, effects from 40%, W6 exit in view. The whole Haar sea is swimmable (fixes the field-edge instant death). |
| 4 | Major | G12 rewritten: equal lethal counts per segment, different crux verbs per fork, crux preview from the entry. Cut the Scree route; give the Incline two cruxes. |
| 5 | Major | G4 adds contrast (ΔL ≥0.08) and geometric silhouette distinctness. Fish Quay always offers tall-thin, wide-low and arm shapes. Options ≥30° apart above the lid. |
| 6 | Major | Test and stream budgets: standalone zone builds, a per-tile ruin index, look-ahead streaming along the graph, worst slice ≤20 ms, test isolation in P0. |
| 7 | Major | Era play variance through slot alternates and real ○ shortcuts. Fix the S/I pairs, T5–T6 and the hubs. G13 crux variety. G14 teach before testing. |
| 8 | Moderate | Tile-split landmark solids; tower skips `uMask`; `farHalf` 620; restart key; suspend-on-quit as an open question for the user. |
| 9 | Moderate | PR 1 = framework + greybox + Iron, in the 11 ordered groups of §6.3, with the sea slice playable first. Then Ruin, Sail, Wild, Timber. |
| 10 | Minor | Fix §9.2's tower lethal count (7, not 6). K lips ≤3.75 for mandatory edges. Glass in place of pane. |
| 11 | Critical (new requirement) | Replace fixed skeletons with place specs, proof-carrying primitives, the per-instance verifier `zcheck`, and repair or fallback (§8). Grammar for lines and the tower; route-first object placement for the shipyard; lots plus constrained WFC for the town; growth for trees and Wild forms. |

---

## 8. Procedural variety within zones (a new binding requirement)

> The user's requirement: "in addition to random zones, choices within a zone should be randomized procedurally, ideally via mechanisms that are very open-ended and can produce a lot of interesting variety."

### 8.1 Why v3's model doesn't meet it

In v3 a place is **one skeleton**: a fixed ordered list of move sites, with RNG only on the parameters inside each move's band (a gap of 2.9 or 3.2). Its proof is a set of drivers attached to that list. After three runs the player knows Crane Basin. It is always C, K, ladder, girder monkey, ladder, boom, LJ, and only the paint changes. Slot alternates (§1.1 Fix A) help, but they don't reach "open-ended".

The fix is to change **what gets proven**. Don't prove a zone. Prove the **primitives** the zones are built from, once, over their parameter ranges. Then **verify each generated instance** with a fast checker that needs no physics. The skeleton becomes a **place spec**: tier, size, ports, verb budget (required, signature and forbidden tags), crux type, lethal budget, catch policy, and the era's object vocabulary. It is no longer geometry.

### 8.2 The proof when layouts vary: three layers

| Layer | What it guarantees | When it runs | Cost |
|---|---|---|---|
| **1. Proof-carrying primitives** | Each primitive (H, LJ, V, C, K, WR, WJ, F, Ba, Cr, Dy, Lo, Ro, Sb, Sw, rest, catch, exit) is a parametrised template. Its **inner envelope** (v3 §1's ranges with the ≥20% margin of §3.1) is driver-proven once. The negative driver is proven at the template's limits. Each template also emits a **reservation**: its keep-out and no-new-hold zone (§4.3) in a shared occupancy grid. Any composition whose reservations don't conflict is correct *by construction* at the local level. | Tests only (`t_prims`): positive and negative drivers on 50 random parameter samples per primitive by default, 1000 in `FULL=1` | about 30 s by default |
| **2. Instance verifier (`zcheck`, shared by the game and tests)** | Builds the zone's boxes into a standalone `World` and runs `addLedges`. Builds a **patch graph**: standable tops merged into patches, plus hold clusters. Edges come from the **analytic envelope predicates**, which are the same numbers as layer 1, evaluated on geometry, with no physics. It then checks: **(a)** in-port → each out-port connected; **(b)** forced tags: for each required tag, removing that verb and every stronger one disconnects in → out (this is the negative proof, per instance); **(c)** lethality: for each edge, ballistic fall footprints (short, long, and off each side) give a landing height or water entry, which labels the edge lethal, stun or safe. On every in→out path there must be exactly the spec's number of lethal edges, all at the crux; **(d)** catches: every non-lethal footprint lands on a patch from which the edge's start is reachable (L2); **(e)** rests (L6), and exits for every water footprint (W2/W6); **(f)** G4 inputs: the landmark object is chosen, and its silhouette and contrast are computed. | **In the game**, at generation time, for every zone; and in tests | 0.2–0.8 s per zone (see §8.5) |
| **3. Physics calibration** | That layer 2's predicates are a **subset** of what `Player` can really do, and that its negative predicates are a **superset** of what it can't. A property test generates random edges the verifier accepts and drives them with `Player`, and generates random edges it rejects as weaker-move-impossible and drives those too. Any disagreement fails. Plus full drives of every crux on 3 seeds. | Tests | about 40 s by default; nightly `FULL=1` |

**Reject, repair, fall back.** When `zcheck` fails, the generator first **repairs locally**: shrink the offending gap, add a catch ledge, insert a rest, move a prop out of a no-new-hold zone. Then it **re-rolls** the zone's RNG sub-stream, up to 8 times. Then it takes the **canonical instance** of the place spec: v3's skeleton, now just one valid output. So every place still always yields a valid zone, and the **graph-level validation (G1–G14) stays abstract**. It reads the spec, which every instance is guaranteed to meet, so it doesn't need to re-run after zones are built. Fallback rate target: <3% per place (asserted <8%).

Consequences for §4: the cross-era **equivalence** check is no longer needed, because each instance, in each era, proves itself. The greybox era stays useful as a debug view and as the canonical fallback's reference, but it stops being the source of truth. The failure modes of §4.2 are all caught by layer 2(b) and the no-new-hold reservations.

### 8.3 Mechanisms, and which zone type each fits

**M-A. Move-primitive graph grammar** (the backbone, used everywhere).
- **Symbols:** `Zone(spec) → In · Seg · Rest · Seg · Crux · Seg · Out`. `Seg(budget, verbs) → Edge Seg | Edge`. `Seg → Split(Seg_a, Seg_b) Merge`, for branches inside the zone that differ in verb and risk. `Edge → H | LJ | V | C | K | WR | …`, weighted by the spec's verb budget and the era's vocabulary. `Crux → the spec's crux verb with a lethal catch policy`. There are also context rules: no LJ right after a vault; after a WR, the next gap is H; a dyno section is ≤10 throws between rests.
- **Embedding:** a turtle walks the frame on the 0.5 grid, turning only by 90°. Each emitted primitive places its take-off and landing boxes and **reserves** its envelopes. A conflict backtracks to the last choice point. Height budgets are solved afterwards by a small linear solve, as `Harbour.plan()` does today, so that the rises sum to the riser between the ports.
- **Variety:** large. Order, branch structure, turn sequence, verb mix and rest placement all vary, while the spec stays fixed. Branch-and-merge inside a zone also makes the user's "rooftop route plus left/right alternatives" a zone property, not just a graph property.
- **Best for:** the Long Line (a long straight committed jump line: the grammar with turns disabled and LJ/H/V weights high), Finger Heads, the Spit, Knife Ridge, Cloud Piers, the Incline, lid lines, and **the tower F2–F7**, where the separation schedule becomes a grammar parameter.

**M-B. Route-first constraint placement of era objects** (the shipyard, cranes, quarries, docks).
- After M-A embeds a route, era **objects claim its primitives**. Each object type declares the roles it can serve, with parameter ranges:
  - a coaster hull: a top 12–24 × 4–7 at deck 2.5–6, with a hatch-cover sub-top and a derrick that serves as Ba;
  - a lighter: a top 6–10 × 3;
  - a hammerhead crane: a vertical F/ladder 9–16 m, a horizontal 1.5 m top up to 20 m (the boom), and a jib-end take-off;
  - a container stack: tops on a 2.5 m grid, with C and K faces;
  - a gantry: a beam with bars beneath (Ba).
- Assigning objects to route segments is a small **constraint problem**: cover the mandatory primitives with object instances. The objects may not intrude into reservations. Their own non-role boxes (hull flare, superstructure, jib counterweight) must stay outside the no-new-hold zones, or must themselves be on a ○ side line that `zcheck` accepts. Solve it **greedily with bounded backtracking** (a beam of 4). If a segment can't be covered, fall back to a generic era filler: a pontoon, crates, piles.
- The reverse order (place ships first, then search for a route) gives more natural-looking yards but weaker guarantees. Use it **only for side lines**: scatter extra hulls and cranes, then let `zcheck` discover ○ shortcuts and keep those that rejoin after the crux.
- **Best for:** Crane Basin, Graving Docks (floating dock and hulls), the Spit (half-hulls as WJ fins), the Long Line's dressing, Quarry, Haul Road, Mast Yard if kept, and The Ways.

**M-C. Lot subdivision plus constrained WFC** (the town).
- Building sizes come first: a **BSP or street-agent subdivision** (see M-D) of the town bench into lots of several sizes (4×4 cottages, 6×10 tenements, 10×20 warehouses, 8×8 towers).
- Then **WFC over roof modules** on a 2 m lattice, where adjacency labels are **edge moves**. Two roofs side by side are compatible if their Δh and gap fall inside some primitive's envelope (H, LJ, C, K, a drop ≤3.6) or are deliberately non-traversable ("wall", "street").
- WFC alone guarantees local consistency, not a route. So **pin the route first**: M-A generates the rooftop line (with the left/right alternatives as branches) as a sequence of required lot-to-lot edges, those cells are pre-collapsed, and WFC fills the rest. Contradictions restart with a new sub-seed (bounded at 20). Facades are generated per module: sill ladders become F at `PITCH`, fire escapes become Ba, gables become WR walls.
- **Best for:** Rooftops, the Ropewalk's yards, Chapel & Cut's terraces, Saltpans (if kept), the Gardens (plots), and the Tor Fields block field (modules are boulders).

**M-D. Agent and growth processes** (the fabric, and the natural places).
- **Street agents:** from the Fish Quay's thresholds, agents walk uphill, branch with probability p and merge when close, giving lanes and stairs; lots grow along them (feeding M-C). The town looks grown, the lanes are the catch and return network (L2 ways back), and roofs are the line.
- **Space colonisation and L-systems** for trees: the Great Tree, the Woods, a fallen giant pine. Branches become Ba and bars, and crotches become rests. Growth is constrained by the M-A route: attractor points are placed at the required bar and rest positions, so the tree grows *to* the route.
- **Erosion-style carving** for rifts, gullies and the Wild era's rock forms (W Quarry, the Rifts, Knife Ridge): carve a route-preserving gully network with a cellular automaton over the bench, then let `zcheck` tag the result.
- **Best for:** the town's non-route fabric, the Woods, the Great Tree, the Rifts, and the Wild variants of everything.

**Not recommended** as primary mechanisms: unconstrained WFC (it can't guarantee a route), pure search-based generation (evolving whole zones against a fitness function: too slow at game time), and ML generation (not deterministic or verifiable here).

| Zone type | Primary | Secondary | Main variety lever |
|---|---|---|---|
| Sea lines (Long Line, Finger Heads, Spit) | M-A | M-B (hulls, lighters) | verb order, chain length, branch at mid-chain |
| Shipyard set pieces (Crane Basin, Graving Docks) | M-A | **M-B** | which objects serve which roles, crane count, hull layout |
| Town (Rooftops, Ropewalk, Chapel) | M-A route | **M-C**, M-D streets | lot sizes, roof graph, left/right alternatives |
| T1–T3 built places (Quarry, Haul Road, Gardens, Rifts) | M-A | M-B or M-D carve | layout of benches, fins and pits |
| Woods, Great Tree | M-A | **M-D growth** | branch structure |
| T4–T6 (Organ, Tor, Knife, Sledge, Slabs, Ways) | M-A | M-C (block fields) | |
| Lid lines | M-A (constrained: H ≤2, F, Ba) | — | |
| Tower F1 | M-A on a fixed floor plan | — | stair side, gallery |
| Tower F2–F7 | **M-A** with the separation schedule | M-B (era objects as floating pieces) | everything |

### 8.4 Keeping v3's other commitments

- **Recognition across runs (§5.3).** A place stays recognisable by its **spec** (crux type, signature verbs, size, position in the web), its **landmark class** and its **anchor objects** (the Anvil, the Gauge, the Ship, the Bell), not by identical geometry. If the user wants "the same line of jumps as moored hulls in another era", derive the abstract M-A derivation from an era-free stream and only the embedding and objects from the era stream. Then the same seed in two eras has the same verb sequence. This is optional, and it costs nothing.
- **One crux per zone, lethal budgets and G14** become `zcheck` (c), so they are **measured on the instance**, not asserted from a table.
- **G4 signposting:** the landmark is chosen after generation (the tallest era object near the zone's centre of mass, on the side facing its forks). The geometric silhouette check (§2.2) runs per instance, with a repair that swaps the object kind.
- **Era materials:** each object type carries its materials, so zones bring their own materials, as the user asked.

### 8.5 Costs

**Generation time (in the game, per zone; JS on the main thread with yields):**

| Step | Estimate |
|---|---|
| M-A derivation and embedding with backtracking | 2–20 ms |
| M-B object assignment (beam 4) | 10–60 ms |
| M-C lots plus WFC (with up to 20 restarts) | 20–200 ms |
| Build pieces → standalone World and ledges (2–8 k boxes) | 30–100 ms |
| `zcheck` (a)–(f): patch graph 500–2000 nodes; forced-tag removal ×(required tags, about 6) | 150–500 ms |
| **Total per zone; per run** (19–20 zones plus the tower's 7 sections) | **about 0.2–0.9 s; about 6–20 s** |

That is too much to do up front. Do it **lazily, one zone ahead along every out-edge of the player's current zone**, inside the stream budget's yields (or in a Web Worker, since generation is pure). Zones are 4–8 minutes apart, so there is plenty of slack. The **sea zones and the town** are generated during the title screen and the pier fade-in, about 3–5 s, overlapping with `Region.begin`. **Determinism:** each zone's result depends only on `(seed, era, placeId)`, never on load order, because every repair loop draws from its own sub-stream.

**Test runtime:**

| Suite | Default | `FULL=1` / nightly |
|---|---|---|
| `t_prims` (driver calibration, layers 1 and 3) | about 40 s | about 10 min |
| `t_zones`: generate and verify every place, 3 seeds × built eras (about 60–100 instances) | about 30–60 s | 1000 instances per place: about 2 h. Report fallback and repair rates. |
| Crux full drives, 3 seeds | about 20 s | 20 seeds |
| Full-island stitched build | — | yes |

This lands near v3's 150 s target only if `t_fells` and `t_haar` stay as they are and the five player tests run on a fixture (§5.2). Plan on **≈180 s** by default.

**Code cost:** the verifier (`zcheck` and the patch graph) is the same `reach.js` v3 already plans, moved from `test/` into `src/`, so it is shared. The new pieces are the grammar engine (about 400 lines), the M-B solver (about 300), M-C WFC and lots (about 500), and M-D agents and growth (about 400). Against that, it **removes** v3's 26 hand-written skeletons with their per-skeleton drivers, and the per-era equivalence machinery. **Net, it's comparable effort, with far more variety.** The risk moves from "26 hand proofs" to "one verifier must be correct". That is the better place for it, because layer 3 checks the verifier against `Player` continuously.

### 8.6 Effect on the PR 1 plan (§6.3)

- Group 1 builds `zcheck` in `src/` (not just `test/reach.js`) and `t_prims`.
- Group 4 becomes **zone kit = primitives + reservations + M-A grammar + the M-B solver**, plus the canonical fallback per spec. Equivalence and mutation tests become "`zcheck` rejects an instance with a planted bypass hold", which is the same mutation idea against the new checker.
- **Group 6, the vertical slice, is unchanged in scope.** The Iron sea zones are generated by M-A and M-B, with Crane Basin and Graving Docks as the showcase for object placement. It is the right first proof of the whole approach: a long straight committed line (constrained M-A), real ships and cranes serving routes (M-B), swimming catches verified per instance, and variety visible from run to run.
- Group 7 (the town) introduces M-C and the M-D street agents. Group 8 introduces M-D growth for the Woods. Groups 9–10 reuse M-A.
- **Gate for continuing past the slice:** on 200 seeds, the sea zones' fallback rate is <8%, `zcheck` agrees with the physics drivers on 100% of the calibration samples, and the generation time per zone is ≤0.9 s on the reference machine.
