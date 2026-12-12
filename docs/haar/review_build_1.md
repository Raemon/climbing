# The Haar, build review 1: the web, the Iron kit, landmarks and the tower

*Reviewer: an independent level designer, reading against `haar_design_v4.md` and the user's goals. Branch `claude/world-three-redesign-n3vk30` at the time of review. Nothing in the repo was changed except this file.*

**Evidence used**
- The planner (`src/haar_graph.js`) on 20 real islands (`new PA.TerrainD(seed)`) printed as diagrams, then 200 to 300 more plans per island to get the statistics. The scripts were scratch files outside the repo, loading `src/` the way `test/t_graph.js` does.
- `npm run build`, then `node test/probe.js test/p_kit.js` (all 31 `kit_*.png`). I also took extra side and bow shots of the Ship, the docks and the buildings with a scratch probe.
- `test/p_land.js` (`land_*.png`).
- `ONLY=lid,foot,f2,f4,f6 node test/probe.js test/p_tower.js`, plus `hill,near,f1,side_mid`.

---

## 1. The web

### 1.1 What a run looks like (seed 1013, abridged)

```
pier → Long Line (P: H) → Guard
Guard ▸ graving(Ro, dock) | container(LJ, gantry) | spit(WJ, fins)            side: container~graving
  → Fish Quay ▸ chapel(F, nave) | rooftops(LJ, tower) | ropewalk(Ba, jib) | scree(safe, tip)
       chapel → haulroad | overhang      rooftops → overhang      ropewalk → quarry
  T1   haulroad(Sb) | overhang(Dy) | quarry(WJ)                               side: haulroad~overhang, overhang~quarry
  → The Fold ▸ gardens(LJ, tank) | mine(WJ, wheel)        [cave]
       gardens → woods | chute          mine → chute
  T3   woods(Ba) | chute(K) → a lid line each (P)
  → The Gauge ▸ organ(K, block) | piers(LJ, deck) | tree(Dy, mast)
  T5   tors(F) | ridge(WR) | sledge(F)        T6  slabs(Lo) | ways(WR) → Tower Foot
```

### 1.2 Numbers

| Measure | Result |
|---|---|
| Zones per run | 25–27 (lid lines and the Scree included) |
| Canonical fallback | 2 of 20 islands, 0 of 300 draws on one island |
| Cave offered | 20/20 islands (Sea Cave 11, Mine 17, both 8); never forced. **G14 holds.** |
| Raw paths per run (G2 counts these) | median **95,472** |
| Distinct zone sequences | median **2,430**, so side-link permutations inflate the count about 40× |
| Distinct lethal-crux sets per run | median 1,080, minimum 270 |
| Decision points on one run | about 4 hub forks plus 2–4 zone-exit forks. **55% of zone exits have only one way on.** |
| Pairwise tag overlap between a fork's options | mean Jaccard 0.14 (good: the options ask different things) |
| Verbs forced per whole route | **10–14 of 15**. The 9 core verbs are forced on every route by G1. |
| Distinct place sets in 300 seeds | 28, mostly from 3 small draws (sea 3 of 4, Chapel or Sea Cave, T2 2–3 of 3) |
| Soft G4 warnings | 0.1 per graph |

**Places drawn in every run:** Long Line, Rooftops (always the centre lane), Ropewalk, all three T1 places, Woods, Chute, all three T4 places, all three T5 places, both T6 places and the Scree. That is about 20 of the 27 places. Chapel & Cut appears in only 9 of 20 runs, because the Sea Cave usually displaces it.

**How often each crux verb is assigned (300 draws):**
- Locked or nearly locked: Overhang Dy 100%, Incline Dy+Ba 100%, Tree Dy 99%, Organ K 98%, Ridge WJ 91%, Tors F 90%, Slabs Lo 85%.
- Spread well: Rooftops LJ/WR (Dy 6%), Crane, Graving, Container, Ways, Piers, Mine, Quarry.

Per route:
- **Ro** is a lethal crux on only 0.10 of routes.
- **Sw** is not forced on any route in about half of the islands.
- **Cr** is a tag on about 80% of T4 zones, because G1's cover picks the cheapest segment. That puts crawling on the lattice mast at 150 m.

### 1.3 Judgement

- **Are there many meaningful choices? Yes, at the hubs. Thinly between them.** Each run makes about 8 real choices, and the options at each fork really do ask different things (distinct cruxes, low tag overlap). But half the zone exits have one way on, and the side-links are mostly not choices (§3, issue 3).
- **Do routes differ in ability mix? In the crux verbs, yes. In the overall mix, barely.** Every route forces 10–14 of the 15 verbs, so two routes differ by only 1–5 verbs, all signature verbs. The difference the user will feel is which deadly verb they trust at each fork. That matches G12, but it falls short of "each zone forces a different combination" once you add up a whole route.
- **Does the web vary between seeds? Below the Fold, adequately. Above the Gauge, not enough.**
  - From the Gauge to Tower Foot, every run has the same eight places. Their sectors shuffle, but most of their crux verbs are fixed.
  - The first run with only Iron built will be fresh. By the third run, the upper island will feel like a fixed course.
- **Dominant or degenerate routes:**
  - There is no dominant route by stakes, because L7 equalises them.
  - The degenerate part is the side-links between zones that all exit into the same hub: the sea row, T1, the T3 lid row and T6. They lead nowhere new, yet they make up most of the G2 path count.
- **Caves:** a cave is offered on every island, two in 40% of them, and none is ever forced. Good.

---

## 2. The kit and the landmarks

### 2.1 The kit (`kit_*.png`)

The hand-inked style carries over well: outlines, hatching, a muted palette, flat fills.

**Reads as a real shipyard object:**
- **Portal gantry** is the strongest object: lattice legs, girder, rails.
- **Hammerhead crane:** lattice tower, trussed jib, hook block and cab.
- **Coaster:** derrick, funnel, deckhouse, rungs.
- **Lighter**, **careened hulk** and **staging** (the scaffold reads at once).
- **Containers** (corrugation reads).
- **Brick warehouse**, in a clear side view: sawtooth teeth and windows.
- **Floating dock:** wing walls and flood-light towers.
- **The Ship, side on:** strake, tiered superstructure, masts.
- **Cutting shed**, adequately.

**Weak:**
1. **Half-hull and breakers' fins** read as basalt columns or a ruined wall: grey, a jagged top, no frames or ribs, no rust, no curvature of the plating, no sense of a ship cut in two. They are the Spit's anchor and its WJ fins, so the Breakers' Yard currently has no story.
2. **Toppled crane** reads as a beam resting between two boxes. Neither a wrecked cab nor a bent boom is legible.
3. **Graving dock** reads as two concrete strips on water. The pit, its altars and the caisson don't show in the showcase, so nobody can yet judge whether it reads as a dock.
4. **Slipway** is almost invisible: low, fogged and small.
5. **The Ship's bow** is a stepped voxel staircase that reads as stairs from three-quarters. It is the hero object (it returns on end in the tower), so it needs a cleaner raked stem.
6. **Showcase conditions:**
   - Every object sits on a grassy stone plinth at sea, so the docks, quays and copings it belongs to are missing.
   - Several shots are fogged out entirely: the warehouse, the tenement and the floating dock.
   - The kit can't be judged in context until one shot shows objects in a quay setting.

**Gap:** the kit covers only the sea tier. **20 of the 26 anchor objects the planner names have no builder.** These include `clocktower`, `nave`, `iron-headframe`, `steam-crane`, `pylon`, `water-tower`, `headgear`, `mill-chimney`, `flume`, `crusher`, `lattice` and `anemometer`. The names the planner does use also differ from the kit's: `container-gantry` vs `gantry`, `floating-dock` vs `floatdock`, `half-hulls` vs `fins`, `lattice` vs `mast`. Only `hammerhead` resolves. No kit object has the `silhouette()` that §6.2 requires.

### 2.2 Landmarks (`land_*.png`)

- **At a glance, yes, the three options are told apart.** Tall-thin (a signal column with a lamp), arm (a T-crane with a riding light) and wide-low (a colonnade) stand out against the hill and the mist. Fog relief works.
- **They are not the planner's landmarks.** `land.js` still uses its `provisional()` fork:
  - The viewpoint is an eye out on the shoals, not Fish Quay.
  - There are 3 generic classes. The planner has 18 silhouette classes, and the Scree's tip gantry as a fourth quay option.
- **The wide-low shape contradicts the planner.** It is drawn as a flat-roofed goods shed, but the planner gives the Chapel's nave a *point* top and the Sea Cave an *arch*.
- **The arm is the same T-crane silhouette as the sea tier's hammerhead.** A player who learned "T-crane = Crane Basin" at the Guard is told something else at Fish Quay.
- **The planner checks shape distinctness only by comparing class tuples.** §6.3.3 says that is not enough. The raster IoU and the ΔL contrast tests in `land.js` are never run on the graph's anchors.

---

## 3. The tower (`tower_*.png`)

- **The progression works, mostly.**
  - **F2:** brick, a door, cantilevered stair treads, and the first rotated blocks floating overhead.
  - **F4:** dense and claustrophobic. The Ship stood on end is not recognisable from on it.
  - **F6:** clearly floating, Euclidean pieces over the cloud sea: boxes, bars, a yellow jib.

  That is the arc the user asked for.
- **"The first floors are normal" does not read from below.**
  - From the foot, F1 is a plain dark slab on a voxel ledge.
  - From close beside the summit, the lower floors are a tapering column with white bands.
  - No external stair, gallery rail, lamp-room glazing or cap is legible as an ordinary signal tower.
- **Recurring objects don't read:** the Bell, the Ship on end, the jibs. The pieces are generic boxes, so the island's story doesn't pay off at the top.
- **It doesn't dominate from below.**
  - From the hill about 100 m out, just above the cloud, at eye height, the summit cliff hides it. Only its top peeks over.
  - From the lid camera, it is a thin noisy spike about a third of the screen tall.
  - With a helix radius of 8–14 m, the top is too narrow to make a silhouette at 100–300 m.
- **Large soft white blobs** cover the sky and walls in every high shot (f4, f6, side_mid, near). They look like motes or dapple rendered close to the camera, and they obscure the tower. Verify whether this is intended.

---

## 4. Issues ranked, with fixes for the zone-generator phase

### Critical (fix before or while building the zone generators)

1. **Anchors are not wired to the landmarks or the kit.**
   - *Fix:*
     - Add one name table from `POOL[].anchor.kinds.I` to kit kinds.
     - Give every kit object (and each new tier object) a `silhouette()`.
     - Have `Land.make` build from the planner's anchors, not `provisional()`.
     - Run `Land.check` (raster IoU <0.55, ΔL ≥0.08, ≥30% visible) inside the planner's `settle`/repair loop, so G4 is proven on real shapes.
     - Make the Fish Quay wide-low a nave with a pointed roof and bellcote, or an arch.
     - Give the town's arm a headframe with a sheave wheel, so it doesn't read like the sea's hammerhead.
2. **The upper island is nearly fixed between seeds.**
   - *Fix:*
     - In T1, T4 and T5, draw 2 of 3, or add one place per tier so each draws 3 of 4.
     - Reinstate Saltpans and the Mast Yard (§15.3).
     - Widen the locked crux options: the Overhang gets {Dy, Lo, F}, the Tree {Dy, LJ, Ba}, the Organ an equal {LJ, K}, Tors {F, LJ, K}.
     - Shuffle the G12/G13 solver over all options before backtracking.
     - Add a `t_graph` gate: every crux option of every place is assigned ≥15% of the time over 300 draws.
3. **Side-links are mostly fake choices, and they inflate G2.**
   - *Fix:*
     - In G2, count distinct zone sequences, not raw paths, and re-tune the target from 40.
     - Place side-links only where the two zones have different onward edges.
     - Or make a side-link a mid-zone lane change (from one zone's rest patch into the neighbour's second half), which creates a real web inside a tier.
4. **About 55% of zones have one way on.**
   - *Fix:* raise the second up-edge's probability from 0.5 to about 0.75, so that most zone exits are forks. Each fork then needs a landmark pair, which the wired G4 checks.

### High

5. **Routes differ by only 1–5 verbs out of 15.**
   - *Fix:*
     - Relax G1 so that, per route, 7 of the 9 core verbs must be forced (or the core verbs over the sea and town only), and let the higher tiers specialise.
     - Spread `cover()` across segments, weighted by fit, so Cr doesn't land on the T4 mast 80% of the time.
     - Force Sw on at least one sea option and one cave whenever they are drawn.
     - Weight Ro into the Graving Docks and the Ways.
6. **G13's F cap is barely checked.** `validate` uses `fullPaths(paths, 400)`, which enumerates in lexicographic order. In 18 of 20 islands, every one of the 400 routes shares the same sea and town path.
   - Sampled routes reach at most 3 F cruxes today, so the cap isn't broken yet, but the gate is close to meaningless.
   - *Fix:* compute the maximum F count by dynamic programming over the segments (it is additive), or sample routes randomly.
7. **Weak kit objects:** the half-hull and fins, the toppled crane, the graving dock, the slipway and the Ship's bow.
   - *Fix:*
     - Give the half-hulls frames and ribs on the cut face, a red-oxide and rust boot, and plating that curves at the bilge, while staying flush or narrowing downward so there are no holds.
     - Show the toppled crane's cab on its side, a kinked boom and a hook in the water.
     - Show the graving dock inset in a coping with visible altars and the caisson.
     - Give the Ship a smooth raked stem built of thin slices.
     - Add a context showcase: one quay with a basin, a dock and a slip.
8. **The tower's F1–F2 don't read as an ordinary tower, and the tower doesn't dominate from below.**
   - *Fix:*
     - Keep F1–F2 unrotated, with a legible external stair, gallery rail, lamp-room glazing and cap.
     - Widen the F5–F6 envelope (helix radius up to about 20 m), and make 2–3 pieces large, recognisable silhouettes: the Ship on end, a crane jib, the Bell.
     - Add a test that the tower top is visible (≥30% of rays) from the Gauge and from each T4–T6 zone's rest patch.

### Medium

9. **Fog vs zone previews.**
   - At 40–90 m, kit objects are already grey ghosts in the showcase, and L3.3 needs the crux visible from the in-port.
   - *Fix:* run `Land.fogT` on each crux take-off from its preview point inside `zcheck` Z8, and keep sea-zone frames at ≤60 m between the preview and the crux.
10. **Chapel & Cut appears in fewer than half the runs.** It is the town's narrative zone (graves facing the mountain).
    - *Fix:* when the Sea Cave is drawn, have it take the Ropewalk's flank half the time.
11. **The blob overlay at altitude.** Verify the motes and dapple scale with distance and fov. They cover the tower shots.
12. **The Scree joins only the nearest T1 zone.** That is fine by D7. Its landmark (the tip gantry) has no shape in `land.js` and no kit object.

### What is good and should be kept

- The braid shape: hubs, forks with distinct crux verbs, and equal stakes.
- The cave rule.
- Low tag overlap at forks.
- Deterministic, era-free planning with rare fallback.
- The gantry, crane, coaster, staging and warehouse.
- Landmark fog relief.
- The tower's arc from brick to floating pieces.
