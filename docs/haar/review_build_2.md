# The Haar, build review 2: the whole Iron island, played

*Reviewer: an independent level designer, reading against `haar_design_v4.md` and the user's goals. Branch `claude/world-three-redesign-n3vk30` at 50de0d2. Nothing in the repo was changed except this file.*

**Evidence used**
- The stock probes on seed 1013: `p_slice`, `p_town` (quay, roofs, cave, hill), `p_mid`, `p_high` and `p_tower`. I also ran `p_town` with seed 10 (cave) and seed 7 (quay).
- My own route probe. It followed one graph route on seed 1013 (pier → Long Line → Guard → Container Quay → Fish Quay → Rooftops → Quarry → Fold → Mine → Woods → lid → Gauge → Piers → Ridge → Ways → Tower Foot) and took a shot at each entry, crux and fork: `test/out/route_1013_*.png`.
- A tower probe with stand-off cameras: `test/out/rv2_t_*.png`.
- Node scripts over 60–160 seeds that compared the graph with what gets built.
- Some probe frames are broken by the probe itself, not by the game: a teleport into the sea kills the climber (route_06–13 first pass, slice_*_side), the stock `p_tower` fades to black because the region never settles, and `p_high` hit my timeout. Those frames are excluded below. My probes disable death.

---

## Critical

**C1. A run ends at the Fold, so nothing above 62 m is ever played.**
- **Location:** `zones_hill.js:167` sets `T.finish = T.fold.finish`. `game.js:518` (`checkLamp`) calls `win()` on reaching it.
- **Effect:** The tower, the high tiers and the summit lamp are not the goal of any real run.
- **Fix:** Set `T.finish` only when the upper island is not wired. Once the mid tiers stream (C2), drop it and let the tower's gate lamp end the run.

**C2. T2, T3, the lid lines, the Gauge hub and the Mine are not built in the game.**
- **Location:** `ZonesMid.place`, `placeGauge` and `ZonesMine.place` are called only from `test/p_mid.js`. There is no `T.zoneJobs` entry for them; only town, hill and high are jobs.
- **What you see:** Raw terrain with far landmarks standing in it: `route_1013_15_mine_entry.png`, `_16_mine_fork_exit`, `_17_woods_entry`, `_18_lid.woods_entry`. The "Gauge hub" camera is pressed against the Gauge column (`_19_gauge_hub`).
- **Consequences:** The Fold → Gauge segment has 0 lethal cruxes, not the 2 that L7 requires. The Mine (one of the two caves) does not exist in play.
- **Even when injected** (`mid_gardens_over.png`, `mid_incline_in.png`, `mid_chute_over.png`), these places read as bare voxel cuttings. There are no gardens, flume or incline structure.
- **Fix:** Add a `mid` Lazy job, like `High`, with per-node rects and `hit`, plus the Gauge piece. Seam its in-ports to the Fold and its out-ports to the T4 in-ports. Then give each mid place a built structure, as the high places have.

**C3. About 40% of real seeds fall back to the canonical web.**
- **Measurements:**
  - 32 of 80 random 31-bit seeds (the game rolls `Math.random()*0x7fffffff`) fall back.
  - 15 of seeds 1–60 do, including 1, 9, 11, 13 and 23, which all get the identical graph.
- **Cause:** Every repair attempt on those seeds fails G6, G11, G12 and G13. G11 (terrain needs) is the likely root cause.
- **Why it matters:** The design target is under 2% and the design asserts under 5%. The user asked for the seed to pick the zone web; two runs in five get the same one.
- **Fix:**
  - Make TerrainD guarantee the bench sizes G11 needs, or let `repair` move a place to a sector that fits.
  - Run `t_graph` FULL on large random seeds, not only 1–200.

**C4. Fork choices collapse to the same crux verb.**
- **Location:** Land and sea zones build stand-ins: `zones_town.js:377` `STAND`, `buildable()`, and `zones_sea.js` `OPT[*].cruxOpts`.
- **Scale:** Over 160 seeds, 392 of 610 sea, town and T1 zones build a different crux verb from the one the graph assigned. 103 of 584 forks (18%) offer two options whose built cruxes are the same verb.
- **Examples:**
  - Seed 1013, Fish Quay: Rooftops WR→LJ and Ropewalk WJ→LJ. The Guard offers Container WR→LJ.
  - Seed 7: at the Guard, Container K→LJ beside Crane LJ. At Fish Quay, Rooftops WR→LJ beside Sea Cave LJ.
- **Effect:** G12 ("choose by the deadly verb you trust") is validated on labels the world does not build. The sea, town and T1 tiers are mostly LJ, H and Dy.
- **Fix:** Either make WR, WJ, K, F, Lo, Ro and Sb buildable as lethal cruxes on land, or have `assign()` draw only from `buildable()` per tier and re-validate G12 on the built verbs.

## Major

**M1. Landmarks float or sink.**
- **Location:** Land anchors are placed at a planner height with no plinth down to the ground.
- **Floating:**
  - Seed 1013 Rooftops tower: base 29.8 m over ground 16.8–18.3 m.
  - Seed 1013 Chute flume: 13 m up.
  - Seed 7 Rooftops tower: base 23.3 m over ground 13.4 m.
  - Seed 7 Incline: 20.7 m up.
- **Sunk:** Seed 1013 Ridge drum, 6 m under; seed 7 Ways dock, 4.5 m under.
- **Seen in:** `town_from_lip.png` (a brick tower hangs in the air over the lip), `town_quay_rooftops.png` (seed 7), `town_way_rooftops.png`, `mid_woods_over.png`.
- **Fix:** At authoring, set the base to the minimum ground under the footprint and add legs or a plinth. Alternatively, re-pick the anchor where the ground varies by 1.5 m or less. Add a `t_land` check that the base sits at most 0.5 m above the lowest ground and no lower than the highest.

**M2. Hub viewpoints are blind.**
- **What you see:** The Fold's hub point faces a brick wall (`route_1013_14_fold_hub.png`). The Gauge's is inside its own column (`_19`). Seed 7's Sea Cave landmark is hidden behind cottages from the quay (`town_quay_seacave.png`).
- **Cause:** G4 is checked on anchors and the heightfield, not on the built geometry.
- **Fix:** Define each hub's lookout as a standable patch. Re-run G4's ray test against the built boxes after zones emit, and move the lookout or the anchor when it fails.

**M3. Above the lid the world goes cream on cream.**
- **Seen in:** `high_organ_side.png`, `high_piers_near.png`, `route_1013_20_piers_entry.png`, `mid_woods_over.png`.
- **Effect:** Benches, yards and drops lose edge contrast, so the stakes and preview rules (L3.2, L3.3) fail visually even where zcheck passes. The bloom motes add noise (`route_1013_32_tower_up.png`).
- **Fix:** In the above-lid look, darken the ground albedo, reduce the fog relief on terrain (keep it on landmarks) and strengthen the outlines. Thin out the motes.

**M4. Lamps mark the route, against D9.**
- **Where:**
  - A lamp at the foot of the Chapel climb (`town_way_chapel.png`).
  - A glowing gate at the Quarry's way in (`route_1013_11_quarry_entry.png`).
  - `zones_high.js:277`, which puts a lamp on every rest and in-port.
  - Lamps hanging in mid-air on the lid line (`mid_lid.chute_in.png`).
- **Fix:** Keep the tended lamp at hubs only. Remove the route lamps, or put them on visible brackets off the line.

**M5. Fish Quay is a grassy voxel slope, not a quay.**
- **Seen in:** `route_1013_07_quay_hub.png`, `town_quay.png`.
- **Effect:** The hand-off from shipyard to town lands on terraced turf. There is no paved apron, and the Anvil cannot be seen.
- **Fix:** Build a 6 × 6 m or larger quay deck with bollards and the Anvil under its crane rail, and run the lanes out of it.

**M6. The tower's upper half reads as generic box debris.**
- **Seen in:** `rv2_t_f5.png`, `rv2_t_f6.png`, `rv2_t_top.png`.
- **Effect:** It does escalate into the dreamlike, but the iron vocabulary (plates, jibs, the Bell, the Ship on end) is not legible. The Last Pier is a row of T-posts with little colour or focus.
- **Fix:**
  - Use fewer, larger, recognisable pieces in the brick and iron palette, and silhouette the Ship and the Bell.
  - Make the Pier read as a pier ending in air under the lantern.
  - F1–F2 are already right (`rv2_t_low.png`).

**M7. Not every crux is previewed from its zone's entry.**
- **What you see:** At the Rooftops way in, a brick parapet fills the view (`route_1013_08_rooftops_entry.png`). From the crux take-off you see the landing block but not the lethal floor (`route_1013_09_rooftops_crux0_LJ.png`, `town_crux_ropewalk.png`).
- **Fix:** Lower or open parapets on the line of sight from the in-port to the crux. Put the commit patch at the roof's edge so the alley floor is in view.

## Minor

- **m1. The town backdrop cliff is high-frequency voxel noise.** The seam between the built town and the stretch cliff is harsh (`route_1013_10_rooftops_cruxside0.png`, `town_crux_ropewalk.png`). Smooth the cliff behind the town, or dress it as a retaining wall.
- **m2. The Sea Cave chambers have grass floors** (`town_cave_2.png`, seed 10). Use rock or shingle.
- **m3. Container stacks read as apartment blocks.** The panels look like windows (`route_1013_06_container_cruxside0.png`). Add corrugation and door ends.
- **m4. High zones report their crux records in local coordinates; the sea, town and hill zones report them in world coordinates.** Tools cannot check L3 uniformly. Emit world coordinates.
- **m5. From Pier Head the island reads as one low mound, and the tower is a speck** (`route_1013_00_pier_hub.png`). The "much longer island" and the intermediate destinations need more presence from the sea: tower fog relief and the lantern glow.
- **m6. The stock probes need fixes.** `p_tower` fades to black because `R.tower.update(…, Infinity)` leaves the region unsettled (`game.js:811`). Also check whether fast climbing on the tower can trigger the same fade in real play. `p_slice` side cameras teleport the climber into the sea and kill it. Both probes should disable `die` and call `region.settle()`.

## What is genuinely good

- **The shipyard is a real place.** The Guard's rampart has ladders, ships carry oxblood strakes, and there are gantry and derrick cranes. The committed line runs straight, and the crux 15 m over the sea between stacks is visibly deadly (`slice_1013_guard_approach.png`, `slice_1013_opt0_climb.png`, `route_1013_05_container_crux0_LJ.png`).
- **The town is the best tier.** Buildings come in several sizes, with gables and smoking chimneys, and brick tenements over cottages. From the quay the three town landmarks are cleanly distinct silhouettes (tower, jib crane, water tank), so the shape rule works (`town_quay_ropewalk.png`, `route_1013_08_rooftops_entry.png`).
- **The Sea Cave mouth**, a brick arch over the water into a lit tunnel, is a memorable moment (`town_cave_mouth.png`, seed 10).
- **The high places are built structures, not terrain:** scaffolded piers, trestles and pilings (`high_sledge_near.png`, `route_1013_23_piers_fork_exit.png`).
- **The tower reveals itself well.** It is an ordinary brick signal tower with an outside stair and galleries (`rv2_t_low.png`), then it visibly comes apart. Its lantern hangs over the whole upper island as a beacon (`route_1013_20_piers_entry.png`, `rv2_t_whole.png`).
