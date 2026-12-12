# The Haar, v4: the design to implement

*Scope: the default island (`terrain_d.js`, `harbour.js`, and new generator, era, tower and landmark code). The Fells are unchanged.*
*Status: binding design. It stands alone and replaces v1–v3. Inputs: `haar_design_v3.md`, `review_v3.md`, `haar_tech_brief.md`, and the user's decisions recorded in §0.*
*Line numbers refer to HEAD of `claude/world-three-redesign-n3vk30` before PR 1.*

---

## 0. Decisions

### 0.1 Binding decisions

| # | Decision | Consequence |
|---|---|---|
| D1 | **One era per run**, rolled by the seed and shown on the title screen. Eras: **Wild, Timber, Sail, Iron, Ruin**. | §5. Every place has a variant per era; the era sets objects, materials, look and sound. |
| D2 | **Delivery: one era per PR.** PR 1 = the shared framework + **Iron**. Then Ruin, Sail, Wild, Timber. | §13–14. `ERAS[].built` gates the roll, so each PR ships a playable game. |
| D3 | **Within-zone layouts are procedural and open-ended.** No fixed skeletons. | §7–8. Proof-carrying move templates, a validator in `src/` that checks every generated zone at generation time, repair and fallback, and one generator family per zone type. Zones branch and merge inside themselves. |
| D4 | **Genuinely deadly.** One life, no checkpoints, hard lethal cruxes. No forgiving death budget. | §2. A lethal crux is hard *and* visibly lethal before you commit. Other misses cost time. Finishing is an achievement. |
| D5 | **Autosave** in `localStorage`, with Continue / New run on page load (implemented separately, now). | It is a suspend, not a checkpoint: cleared on death or win. Generation is deterministic so Continue can rebuild the world (§11.4). |
| D6 | **The whole Haar sea is swimmable.** Cold effects from about 3 s, death at 12 s, swim 1.6 m/s, an exit within about 6 m wherever play happens over water (implemented separately, now). | §3. A fall into water under a move is the time-costing miss. Water kills only on a hard entry (≥14 m). |
| D7 | **The Scree is kept** as a slow, long, safe detour round the town. | §4.3. It is the one declared safe option; it costs ≥6 minutes. |
| D8 | Summit at about **200 m**, tower to about **420 m**. **Muted accent colours.** | §4, §9, §10. |
| D9 | **Forks are signposted only by distinct landmarks** seen in the distance. | §6, with the review's contrast and silhouette checks. |
| D10 | The review's other fixes apply: greybox reference era and hold/cell diff, budgets, streaming, signposting contrast. | §7.7, §11, §12. |

### 0.2 What changed from v3

- **Skeletons → place specs + generators.** A place is a spec (tier, size, ports, verb budget, crux options, catch policy, object vocabulary), not geometry. v3's skeleton survives as each place's **canonical instance** (the fallback).
- **Proof moves from zones to templates.** Each move template is driver-proven once over its parameter band (`t_prims`). Each generated instance is verified by `zcheck` (in `src/`, run by the game and the tests). Cross-era box equivalence is gone; the greybox diff replaces it as a dresser test.
- **Lethality:** equal lethal counts on every option of a segment; crux verbs differ at each fork; every crux previewed from its zone's entry and taught before it is tested. The Incline gets two cruxes. Hazard is reported, not capped (D4).
- **Water:** the whole sea swims; `coldTime` 12; exit ≤6 m of swim path; exit in view on entry.
- **Pool:** Saltpans and Mast Yard are cut (T1 and T4 draw 3 of 3). The Guard draws 3 of 4 sea options, all leaving from its deck (no default straight line).
- **Iron variants get their own masses**, not trims: Finger Heads is a container quay with a gantry, the Graving Docks hold a floating dock, the Fold is a railhead. T5–T6 places each get a built structure the line goes through.
- **Engine:** zones generated lazily one hub segment ahead; tile look-ahead along the route; per-tile ruin index; worst yield slice ≤20 ms; `farHalf` 620; tower skips `uMask`; landmark solids split on tile seams.

---

## 1. Moves: envelope, bands, templates

### 1.1 Engine envelope (measured; `PA.TUNE`, `player.js:9-58`)

Gravity 22; run 6.2 m/s; running jump 3.9 m level; catch top 3.15 m (3.25 with clicks); run + kick top 4.0 m; hand-over-hand ≤0.82 m; dyno 2.5 m up, 3.9 m sideways; wall-run gap ≤10.5 m; wall-jump landing 4.5 m off the wall; crouch clearance 1.0 m; stun on falls >3.6 m; death ≥9.5 m (≥14 m with a roll, and into water).

### 1.2 Bands (one table drives generators, `zcheck` and drivers)

Each verb has an **inner envelope** split into three bands, and an **outer limit**.
- **Inner** = what generators may emit and `zcheck` uses to prove connectivity. Every value in it is driver-proven (§12).
- **Outer** = the measured physics limit + 5%. `zcheck` uses it to search for **bypasses** (anything a strong player might do).
- **Forcing condition:** the next-weaker verb's outer limit is below this verb's inner minimum. That makes a tagged move necessary by construction.
- **Band use:** *easy* for teaching and difficulty 1–2; *mid* for P edges and difficulty 3–4; *hard* for **every lethal crux** at difficulty ≥3 (mid-to-hard at difficulty ≤2, i.e. the sea).

| Verb | Parameter | Easy | Mid | Hard | Outer | Next-weaker outer |
|---|---|---|---|---|---|---|
| **H** hop | level gap (rise −1.25…+0.5) | 1.5–2.0 | 2.0–2.4 | 2.4–2.6 | 2.8 at 4.2 m/s | standing 1.35 |
| **LJ** long jump | level gap (+0.3 per 1 m drop, ≤1 m); ≥4 m run-up or flow rule | 2.9–3.1 | 3.1–3.3 | 3.3–3.5 | 4.1 | H 2.8 |
| **V** vault | wall 0.75–1.25, top ≥0.5 deep | all | | | 1.3 | walk 0.52 |
| **C** catch | lip over take-off | 1.75–2.25 | 2.25–2.6 | 2.6–2.9 | 3.3 | V 1.3 |
| **K** kick | lip over take-off, wall from feet +1.95, ≥3 m run-up | 3.4–3.5 | 3.5–3.65 | 3.65–3.75 | 4.2 | C 3.3 |
| **WR** wall-run | gap, landing level ±0.25; wall 2.5–3.5 over deck, from 4 m before to 3 m past, ≤0.85 off the line | 5.0–5.5 | 5.5–7.0 | 7.0–8.5 | 11.0 | LJ 4.1 |
| **WJ** wall-jump | fins apart, no floor within 4 m below, ledge +1.5…+1.8 | 3.5–3.7 | 3.7–3.9 | 3.9–4.1 | 4.7 | — |
| **F** face | holds at `PITCH` 0.6–0.75 vertical, columns 0.75–1.0; height between rests | full holds, ≤6 m | half holds, ≤8 m | tips holds, 8–12 m | static step 0.86 | K 4.2 from the base |
| **Ba** bar | rungs at `PITCH` (monkey 0.6–0.9), no foot route | ≤4 m | 4–8 m | 8–10 m with a Dy | — | foot path |
| **Dy** dyno | hold gap vertical / sideways; ≤10 throws between rests | 1.2–1.5 / 2.0–2.4 | 1.5–1.8 / 2.4–2.9 | 1.8–2.2 / 2.9–3.4 | 2.6 / 4.1 | F 0.86 |
| **Lo** lowering | ledge recessed 0.5–0.75 under the lip, ≤1.0 below the hang, ≥0.5 deep | 1.0 deep | 0.75 deep | 0.5 deep | — | walk-off misses |
| **Ro** roll-drop | drop onto open ground ≥4 × 4 | teach 5–8 (roll avoids stun) | 10–11.5 | 11.5–13 | 14 | — |
| **Sb** slab | built slab face with holds | ≤6 m | 6–8 m | 8–10 m | — | — |
| **Cr** crawl | clearance 1.0–1.25 for ≥1.5 m | all | | | 1.0 | stand 1.75 |
| **Sw** swim | entry to exit, no wall to run | 5–6 m | 6–7 m | 7–8 m | — | LJ 4.1 |

`PITCH` is 0.7 by default and never exceeds 0.75 on a mandatory face. Difficulty on faces comes from **hold class, height between rests and blanks**, not from pitch beyond the hand-over-hand limit.

### 1.3 Move templates (proof-carrying primitives)

A **template** is a function `(params, frame, cursor) → {boxes, extras, takeoff, landing, keepout, nohold, footprints, exits?}` for each verb, plus `rest`, `commit`, `catch`, `exit-ladder`, `exit-slipway`, `exit-haulout`. Each template:
- draws its parameters only from one band of §1.2;
- builds its **role boxes** with a fixed **role kind**: `solid`, `thin` (bars, rungs), or `recess` (putlogs, cleft ledges). No later layer may change a role's kind;
- reserves two volumes in the zone's **reservation grid** (0.5 m cells, sparse):
  - **keep-out:** the swept body path from take-off to landing, +2 m up, ±1 m to the side;
  - **no-new-hold zone** (per verb): ±1.5 m beside hold ladders and bars; the full throw cone for Dy (3.9 m sideways, 2.5 m up); the wall-run band for WR; the jump arc ±1 m for H, LJ and WR. No new top edge with air in front may appear in it.
- emits the **ballistic footprints** of its misses (short, long, off each side; the straight drop for hand moves), used by `zcheck` (§7.4).

`t_prims` drives every template's positive and negative drivers on random samples across its band (§12). Templates whose reservations don't overlap compose correctly at the local level; `zcheck` proves the composition.

---

## 2. One life: deadly, fair and readable

> **Each zone holds one hard move over a fall that kills. You can see it, you can read it, and you were taught its verb before. Every other miss costs time.**

These rules are measured on every generated instance by `zcheck` (§7.4), not asserted from a table.

- **L1 One crux per zone.** Each zone has exactly one crux (the Incline two). A crux is **lethal (L)** in every place except the Long Line, the Guard, the lid lines, hubs, the Scree and tower F1, whose cruxes are **punishing (P)**: a miss costs ≥30 s. A lethal crux draws from the hard band (§1.2).
- **L2 Every other miss is caught.** Non-crux footprints land on ground ≤6 m below (stun allowed above 3.6 m) or in water with an entry <14 m. From the landing, a way back at or before the failed edge costs ≤60 s and has no lethal edge.
- **L3 Readable lethality.** At each lethal edge:
  1. **Homogeneous footprints:** every miss footprint of the crux is lethal. No edge anywhere has a mix of lethal and caught footprints, so a fall is never a lottery.
  2. **Stakes in view:** the lethal landing surface is visible from the take-off eye (raycast, with the look's fog transmission ≥0.3).
  3. **Preview:** the crux's take-off is visible from the zone's in-port or its rest patch.
  4. **Commit patch:** a standable patch ≥2 × 2 m immediately before the crux, with no slab, slide or timing that forces the move.
  5. **No lookalikes:** nowhere in a zone is there a gap or lip within 0.8 m beyond a verb's outer limit (it would read as a move and isn't), except street-scale gaps ≥6 m.
- **L4 Teach before test.** The crux verb, if it is a signature verb (WR, WJ, Dy, Lo, Ro, Sb, Sw), appears earlier on every path at an easy-band P edge, in the same zone unless the graph proves every path into the zone already taught it.
- **L5 No death near a rest.** No lethal edge within 20 m (or 60 s estimated) after a hub, nor in the first 90 s after Pier Head.
- **L6 Rest beats.** A patch ≥4 × 4 m between ⅓ and ⅔ of each zone, with a view of the next landmark; a rest at least every 60 s of estimated line. Hubs ≥6 × 6 m with nothing lethal within 3 m.
- **L7 Equal stakes per segment.** Every path through a hub segment carries the same number of lethal cruxes (the Scree excepted, by D7):

  | Segment | Lethal per path |
  |---|---|
  | Pier Head → Fish Quay | 1 (the sea zone) |
  | Fish Quay → the Fold | 2 (town zone + T1 zone) |
  | The Fold → the Gauge | 2 (T2 + T3 zones, or the Incline's two) |
  | The Gauge → Tower Foot | 3 |
  | Tower | 7 (F2, F3, F4, F5 ×2, F6, F7) |

  **15 per path.** This is the user's choice (D4): a first summit is expected to take several attempts.
- **L8 No stacking.** ≥45 s of estimated line between consecutive lethal edges (F5's pair excepted).
- **G12 Real choices.** At every fork the options' crux verbs differ, and each crux is previewed from its zone entry (L3.3). Players choose by the deadly verb they trust.
- **G13 Crux variety.** No two lethal cruxes of the same verb on one path within a hub segment; at most 3 F cruxes per path.
- **Hazard index (report only).** `t_graph` prints, per path, `Σp` with `p = 0.01 + 0.15·(1 − margin/0.4)⁺` from each crux's margin to its outer limit. It is a design dial, not a gate.
- **Restart.** `R` abandons the run (with a confirm) and clears the autosave. There is no other way out of a run.

---

## 3. Water and cold

Swimming, cold and haul-out are being implemented separately (D6). The design relies on these values; if the implementation lands different numbers, `zcheck` reads them from `PA.TUNE`.

| | Value |
|---|---|
| Swimmable | the whole Haar sea (`world.water.field` is true everywhere when `T.swim`); the Fells keep `water = null` |
| Swim speed | 1.6 m/s (sprint 2.2 at a stamina cost) |
| Cold | accrues while swimming; effects from about 3 s; death `'cold'` at 12 s; decays on land, so two dunks close together are dangerous |
| Hard entry | entry ≥24.5 m/s (a fall of ≥14 m) kills; >12.5 m/s stuns 0.6 s |
| Exits | ladder (rungs at `PITCH` from `waterY − 0.3`), slipway, haul-out (top `waterY + 0.5…0.75`) |

**Generator obligations (checked by `zcheck` Z7):**
- **W2 Exit range.** Every water footprint cell has an exit ≤6 m of swim path away (flood fill on a 1 m grid, blocked by boxes between `waterY − 1.3` and `+0.3`). That is about 4 s of swimming, leaving about 8 s of margin for orientation and the climb out.
- **W3 Depth.** Under any edge whose fall is >3.6 m, the floor is ≤ −3.0.
- **W4 No dry floors below water.** Every intended floor is ≥ +0.5.
- **W5 Mandatory swims** are 5–8 m and at most one per zone. After a mandatory swim, the next water-caught edge has an exit ≤4 m away (cold carried forward).
- **W6 Exit in view.** From every footprint cell, an exit lies within 60° of the direction the player faces after entry (the edge's direction).
- **W7 Loud exits.** Every exit carries a pale top or a fender and lamp object in every era. It is an object, not a route mark, so D9 allows it.
- **Water lethal only by height.** An edge over water is lethal only if its entry is ≥14 m. Below that, the miss is a swim: the time-costing miss wherever water lies under a move.

---

## 4. The island and the run

### 4.1 Altitude plan (TerrainD; the rock is the same in every era)

| Tier | Altitude | Notes |
|---|---|---|
| Sea | −8 … 14 | Start pier at s ≈ −230; town room 90–150 m |
| Town | 0 … 34 | Town Step 9–10 (upper bench 14–18); Town Cliff 12–14 to the lip at 32–36 |
| T1 | 34 → 62 | **H2 The Fold** at 62 |
| T2 | 62 → 90 | |
| T3 | 90 → 116 | cloud lid 104–116 |
| T4 | 118 → 146 | **H3 The Gauge** at 118 |
| T5 | 146 → 174 | |
| T6 | 174 → 200 | **H4 Tower Foot** at 200 (pad r 9) |
| Tower | 200 → about 420 | §9 |

Island radius about 500 m; summit 195–205; ordinary risers 6–8.5 m; stretch cliffs 9.5–12 m. TerrainD guarantees benches ≥30 × 40 m per sector per tier. No place reads `fieldAt`; places build their own fins, pits and overhangs (G11).

### 4.2 Hubs and pool

| Split at | Options (drawn) | Rejoin |
|---|---|---|
| **The Guard** (end of the Long Line) | 3 of {Finger Heads, Crane Basin, Graving Docks, The Spit}, all leaving from the Guard's deck | **H1 Fish Quay** (2–4) |
| **H1 Fish Quay** | town: Rooftops (C), Ropewalk & Hoist, Chapel & Cut (L/R), or **the Scree** (both far flanks); then T1: Quarry, The Overhang, The Haul Road (3 of 3) | **H2 The Fold** (62) |
| **H2 The Fold** | T2: Gardens, Rifts, or **the Incline** (T2–T3 into the lid); T3: Woods, Chute; then a lid line per lane | **H3 The Gauge** (118) |
| **H3 The Gauge** | T4: Great Tree, Organ, Cloud Piers (3 of 3); T5: Knife Ridge, Tor Fields, Sledge Stair; T6: Summit Slabs, The Ways | **H4 Tower Foot** (200) |

Within a segment, lanes cross-link (side-edges, p 0.7, ≥1 per tier) and branch at tier boundaries (up-edges), so each segment is a braid; zones also branch inside themselves (§7.3). Each run lays about 28 zones (lid lines and the Scree included), 4 hubs and the tower; a path crosses about 11 of them.

### 4.3 The Scree (kept; D7)

A walk-only detour from Fish Quay's two far flanks round the town to a T1 zone's in-port, so the T1 crux still applies. It is safe (no fall >3.6 m, no water) and slow: its estimated time is **≥ the slowest town lane + 6 minutes** (about 10–12 minutes). It is the only option exempt from L7 and G12. It is signposted like any option (its landmark is the tip's gantry, §8.3).

### 4.4 Pacing (competent first run, no falls)

| Segment | Time |
|---|---|
| Pier Head → Long Line → the Guard | 4–6 min |
| Sea zone → Fish Quay | 4–6 |
| Town zone → T1 zone → the Fold | 14–20 |
| T2, T3, lid → the Gauge | 12–16 |
| T4–T6 → Tower Foot | 14–18 |
| Tower F1–F7 | 18–25 |
| **Total** | **about 70–95 min** (caught falls add 5–12) |

Difficulty (1–5, sets band choice): Sea 1–2 · Town 2–3 · T1 2–3 · T2 3–4 · Lid 2 · T3 3–4 · T4–T6 4 · Tower 2 (F1) → 5 (F7). Never a drop of more than 1 between consecutive zones, except into a hub.

### 4.5 The graph planner (`haar_graph.js`; once per seed, abstract, era-free)

1. Terrain facts: tier benches per sector, the shore frame, the town room, the lid.
2. Mirror coin (which flank is L).
3. Draw places per tier; draw edges.
4. **Assign zone inputs** (this is what makes graph validation exact while layouts vary): for each zone, its **crux verb(s)** from the place's crux options, its **required tags** (2–4 from the place's forceable set), its difficulty, and its **anchor** (landmark object position, class and silhouette; §6.2).
5. Validate G1–G13 on the assigned inputs:
   - **G1 Coverage:** every Pier Head → Tower Foot path forces H, LJ, V, C, K, WR, F, Ba and Cr (the Scree path is outside coverage).
   - **G2 Braiding:** 4 splits and rejoins; ≥2 lanes per tier; ≥1 side-edge per tier; ≥40 distinct up-paths.
   - **G3 Distinct routes:** ≥3 paths whose signature vectors (WJ, Dy, Lo, Ro, Sb, Sw) differ pairwise by L1 ≥4.
   - **G4 Fork visibility:** §6.3, on anchors and the heightfield.
   - **G5** no tier jumps except the Incline; **G6** neighbour variety (cosine of required-tag vectors <0.6); **G7** lid lines blind-fair; **G8** difficulty steps; **G9** a hub every ≤22 min; **G11** terrain needs; **G12, G13** §2; **L7** equal stakes.
6. Repair deterministically (swap a place, reassign a crux verb or tag, add or drop a side-edge), up to 50 tries; else the canonical graph. Target <2% fallback, asserted <5%.
7. Emit: zone records with frames, ports and inputs; the zone map (2 m grid) for `placeAt`; anchors for the landmark layer; story-object placements.

Because every zone generator **must** meet its assigned inputs (or fall back to its canonical instance, which meets any legal assignment), graph validation never re-runs after zones are built.

---

## 5. Eras

### 5.1 Rolling and showing the era

- `eras.js`: `PA.ERAS = [{id:'W', name:'Wild'}, {id:'T', name:'Timber'}, {id:'S', name:'Sail'}, {id:'I', name:'Iron'}, {id:'R', name:'Ruin'}]`, each with `built`. **PR 1: only `I` is built.** A sixth era `G` (**greybox**) is never rolled; it exists for tests and `PA.debug.era('G')` (§7.7).
- `PA.eraOf(seed) = built[hashInt(seed, 0xE7A5) % built.length]`, from its own stream, so the layout (graph, zone inputs, derivations) is identical whatever the era. `Region(seed, kind, {era})` overrides it for tests.
- **Title:** `shell.html` gains `<span id="title-era">` under the `<h1>`. `game.js` pre-rolls the next run's seed and shows `The Haar · Iron`. The end card repeats it; `meta` counts runs and summits per era. Each new run rolls a new seed (and possibly era). Continue shows the saved run's era.

### 5.2 The five eras (one moment of the island each)

| Era | Moment | Light / fog | Glows |
|---|---|---|---|
| **Wild** | before people: basalt, pines, seabird cliffs, the Great Tree alive | dawn; fog ×0.85, green-grey | the tended lamps only |
| **Timber** | first settlers: turf houses, stave chapel, boats on the beach, the Tree felled for the keel | evening; warm grey, smoke | open fire |
| **Sail** | the stone town at its height: ships, Bell Tower, quarry, ropewalk | morning haar (today's look) | oil lamps |
| **Iron** | the shipyard's industrial prime: steel hulls, cranes, rails, brick, glass; late in it, everything points uphill | overcast noon; fog ×1.1, brown-grey, soot motes | arc lamps (cool white), red riding lights |
| **Ruin** | after the launch: rust, ivy, fireweed, doors open, tables set | late afternoon; fog ×0.95, blue-grey | the tended lamps only |

### 5.3 Story across runs

A place is recognised across eras by its **spec** (crux type, signature verbs, size, position in the web), its **landmark** and its **anchor objects**, not by identical geometry. Each zone's **derivation** (its verb sequence and branch structure, §7.3) is drawn from an era-free stream, so the same seed in two eras has the same rhythm; only embedding and objects differ.

**Recurring objects in Iron** (pinned anchors; every generator must respect them):

| Object | Home | Iron form |
|---|---|---|
| The Anvil | Fish Quay | a flat rock under a crane rail |
| The Gauge | the Gauge | basalt column, notches and a painted gauge staff |
| The Great Tree | Great Tree | the stump, paved round, under the lattice mast |
| The Ship (24 m, oxblood strake) | Crane Basin (fallback Graving Docks, then the Long Line's rest) | re-plated, fitting out |
| The Bell | the Guard | the shift bell on the deckhouse |
| The summit tower | Tower Foot | the iron signal tower |
| The Lighthouse rock | beside the Long Line | an electric lantern |
| Graves | Chapel & Cut | the newest rows face the **mountain** |
| The tended lamp | hubs, Pier Head, the Last Pier | the same lamp in every era |

Every route sees ≥3 recurring objects (the Anvil, the Gauge and the tower are on every route).

---

## 6. Signposting: the far landmark layer

### 6.1 Records and drawing

```
Landmark { id, zone, era, cls, x, y, z, top,
           solids: [{a:[x0,y0,z0,x1,y1,z1], m, tone}],   // ≤48 boxes ≥0.5 m, split on 16 m tile seams
           glows: [{x,y,z, light:'fire'|'oil'|'arc'|'riding'|'tended', s}], smoke: [{x,y,z}],
           sil: {aspect, top, centroid, hollow, raster24x48}, forks: [forkId], section }
```

- **Region:** `this.lands` are always-loaded chunks of glows and smoke; `this.signals = [...this.marks, ...this.lands]` drives settling (`region.js:126`). TerrainD's `findMarks` returns `[]`.
- **Render:** `markGeo` becomes `landGeo`: one merged geometry for Fells marks and Haar landmarks (≤50 k vertices, one draw call), coloured from the era palette, with a vertex attribute `aLand` (0 terrain, 1 landmark, 2 + k tower section k).
- **Handoff:** island landmarks use the far material, so `uMask` (`render.js:848-855`) hands them over tile by tile. Solids are **split on tile seams** at authoring time so a wide object never loses its far half. **Tower sections skip the `uMask` test** and are discarded only inside `uTowerLo/Hi` (the y range of streamed tower chunks).
- **Fog relief:** for `aLand > 0`, `fogT *= mix(1, uLandFog, smoothstep(50, 90, fogD))`, also on the haar term; none while the camera is inside the cloud slab; `look.landFog` default 0.4.
- `TerrainD.farHalf = 620` (the island plus sea).

### 6.2 Anchors: landmarks before layouts

Zones are generated lazily (§11.3), but the landmark layer needs every landmark from the start. So each zone's **anchor** is chosen by the graph planner (§4.5 step 4) from the era kit: object kind, position (on the zone's far or outer side, on its line), height, and its `solids` from the object builder's `silhouette()` method. The zone generator then **builds that object at that spot** and may use it as a role (the hammerhead is the boom crux). `zcheck` Z11 asserts the real geometry lies within 0.5 m of the solids.

### 6.3 Fork contract (G4)

From each fork viewpoint (hubs, the Guard deck, every zone exit with ≥2 out-edges, every side-link), eye +1.62, in the run's era:

1. **Visible:** ≥30% of rays to the top half of each option's solids unoccluded; fog transmission with relief ≥0.25 (JS mirror of the shader's `fogT`, shared with the test). Budget ≤110 m below the lid, ≤300 m above.
2. **Contrast:** the landmark's fogged luminance differs from that of the terrain or sky just past its outline by **ΔL ≥0.08 over ≥50% of the outline**. On failure the planner raises the anchor to break the skyline, or picks an object with a glow or smoke.
3. **Distinct by shape:** for every pair of options, silhouette IoU <0.55 and the signature (aspect, top shape, centroid height, hollowness) differs on ≥2 axes. Class strings are not enough.
4. **Separated:** ≥20° apart in bearing below the lid, **≥30° above it** (where every option sits under the tower); anchors above the lid sit on their zone's outer side.
5. **Honest:** within 30° of the bearing to the option's entry. **No decoys:** no other landmark within 10° (the tower excepted). **Side-links:** destination landmark within 15° of the link's axis.
6. **Fish Quay shape rule:** its three town options are always one **tall-thin**, one **wide-low** and one **arm/horizontal** silhouette, in every era (§8.3).

No lamps, flags, paint, worn paths or text mark routes, in any era.

---

## 7. Procedural generation within zones

### 7.1 Place spec

```
PlaceSpec { id, tier, sector, needs:{benchW, benchD, riser}, size:[w,d],
            ports: {in, outs[]},                    // positions solved on the bench
            forceable: [verbs], signature: [verbs], forbidden: [verbs],
            crux: {type:'L'|'P', options:[verbs], count:1|2},
            catch: 'water'|'floor'|'bench'|'net',  rest: {min:[4,4]},
            time: [min,max] s, difficulty,
            gen: 'line'|'yard'|'town'|'carve'|'growth'|'truss'|'field'|'hub'|'walk',
            branches: {min, max},
            canonical(inputs) -> Instance }          // v3's skeleton, parametrised by the crux verb
EraKit[era] { objects: {kind: ObjectType}, modules: {...}, growth: {...}, palette, looks, landmarkPick(spec) }
```

### 7.2 The pipeline (per zone; pure, deterministic, yielding)

```
inputs (from the graph) ─► 1 anchor     build the pinned landmark/story objects; reserve them
                         ─► 2 derive    grammar derivation: verbs, bands, splits     [era-free stream]
                         ─► 3 embed     turtle on the 0.5 grid + height solve; reserve every template
                         ─► 4 claim     era objects claim route templates (M-B), or WFC/growth fill
                         ─► 5 dress     non-route fabric and props through a reservation-masked Draft
                         ─► 6 zcheck    Z1–Z11 on the built instance
                         ─► 7 repair ×3 → re-roll embed/claim ×8 → canonical instance
                         ─► emit        pieces, extras, exits, landmark, rest, crux record, report
```

**RNG streams** (no shared counters):
- derivation: `hashInt(seed, 0x2a00 + placeId·977 + tier·31)`;
- embedding and claim: `hashInt(seed, zoneSalt ^ eraSalt ^ 0x3b1)`;
- dress: `hashInt(seed, zoneSalt ^ eraSalt ^ 0x5d2)`;
- each repair and re-roll draws its own sub-stream `(…, attempt)`.

The result depends only on `(seed, era, placeId, GEN_VERSION)`, never on load order. That is what lets Continue rebuild the world (§11.4).

**Layers and what they may touch:**
- **Route layer** (templates): owns every role box. The greybox era is this layer alone, with generic supports.
- **Object layer** (M-B claims): an object reproduces the role boxes of the templates it claims **exactly, with the same role kind**, and adds its body boxes **outside** every reservation.
- **Dress layer:** a `Draft` with the reservation mask: any `put`, `stone`, `clear` or `D.fall` touching a reserved cell is clipped. Visual props inside a no-new-hold zone must be collidable at the same AABB or flagged `decorHigh` (above 2.5 m over every standable top within reach). No visual-only object may suggest a hold that isn't there.

### 7.3 Generative mechanisms

**M-A Move grammar (the backbone; every zone).**

```
Zone     → In Seg Rest Seg CruxSeg Seg Out          (Rest may follow the crux if the crux is before ⅔)
Seg      → Edge Seg | Edge | Split Seg
Split    → ⟨ Seg_a | Seg_b [| Seg_c] ⟩ Merge         (2 branches; 3 in yards and the town)
CruxSeg  → Teach … Commit Crux
         | Teach … ⟨ Commit Crux_a | Commit Crux_b ⟩ Merge     (crux split: two lethal verbs)
Edge     → verb(band)  weighted by spec, era kit and difficulty
Shortcut → ○ edge chain that rejoins before the crux or after it, never around it
```

Context rules (checked in derivation, re-checked by `zcheck`):
- after V the next gap is H; after a WR landing, no WR within 4 m; LJ needs ≥4 m run-up or the flow rule (the top before is ≥2.5 m long); K needs ≥3 m head-on run-up;
- hands-only ≤12 m tall or ≤10 throws between standable rests; an elbow rest every ≤6 m;
- at most one Sw per zone; the crux follows a Teach of its verb (L4) and a Commit patch;
- **branches differ:** distinct dominant verb, and either time differs ≥20% or the risk profile differs (over water vs over a floor). Branch length 2–6 edges; merges on a patch ≥3 × 3. Both branches meet every L-rule; a crux split gives each branch its own lethal edge, so the path count stays 1.

**Embedding.** A turtle walks the zone frame on the 0.5 grid with headings restricted per generator (straight for the Long Line; 90° turns elsewhere). Each emitted template places its take-off and landing tops (2–12 m long, 1–6 m wide) and reserves its volumes. A conflict backtracks to the last choice (≤64 steps). Heights are then solved as in `Harbour.plan()`: rises are distributed inside each edge's band so that they sum to the riser between ports; if infeasible, insert a K, C or F edge or a down-hop, and retry.

**M-B Route-first object placement (the shipyard, works, quarries).** The embedded route is a list of templates. Each era object type declares `claims(run)`: placements that cover a contiguous run of templates with matching roles and parameters (§8.1). A greedy beam search (width 4) maximises coverage, preferring larger objects, era weights and variety (a penalty for repeating the previous object). Uncovered templates get generic fillers (pontoon, pile, crate stack). **Side lines** use the reverse order: scatter extra hulls, cranes or stacks, then let `zcheck` discover ○ shortcuts; keep those that pass Z3 (no crux bypass) and add no lethal footprint, delete the rest.

**M-C Lattice fill with constrained WFC (town roofs, container yards, block fields, plots).**
- A lattice (2 m town, 2.5 × 6 m containers, 2.5 m piers and boulders) of **modules** (height level on 0.25, top type, faces).
- **Adjacency is a move label.** Two neighbours are compatible if their Δh and gap fall inside some verb's inner band (H, LJ, C, K, drop ≤3.6, V), or are deliberately *blocked* (beyond every outer limit + 0.8). The lookalike zone between is forbidden (L3.5).
- **Route first:** the M-A route's cells are pre-collapsed; WFC fills the rest by minimum entropy with style weights. A **catch constraint** collapses neighbours of high route cells so that each non-crux footprint has a catch ≤6 m below. Contradictions restart with a sub-seed (≤20), then the canonical instance.

**M-D Agents and growth.**
- **Street agents** (town): from Fish Quay's lane mouths, agents walk inland in 2 m steps, turn 90° with p 0.15, branch with p 0.12 (≤6 agents per zone), merge within 4 m, and become stairs where the ground rises. Lanes are the L2 way-back network; blocks between them become lots.
- **Lot subdivision:** recursive split of each block into size classes (cottage 4×4–5×6, tenement 6×10–8×14, warehouse 10×20–14×24, tower 6×6–8×8, yard 6×8), weighted per zone.
- **Carving** (quarry benches, rifts, crests, culverts): a cellular automaton or a constrained 3D walk carves into the bench while preserving the M-A route's reserved cells.
- **Growth** (trees in the Woods; trusses for lattice masts): space colonisation toward **attractor points placed at the route's required bars and rests**, so the structure grows *to* the route.

### 7.4 `zcheck`: the instance verifier (`src/zcheck.js`)

Builds the zone's boxes and extras into a fresh standalone `World` (no terrain mesh; terrain sampled only at the ports), runs `addLedges`, and builds a **patch graph**: standable patches (tops with ≥0.56 × 0.56 free and 1.75 m headroom, or 1.0 m crouch), hold clusters (ledges grouped by `PITCH` adjacency), and water cells. Edges come from analytic predicates of §1.2, each labelled with the **weakest verb** that admits it. Two graphs are built: **inner** (connectivity) and **outer** (bypass search).

| Check | Rule |
|---|---|
| **Z1 Connected** | in → every out on the inner graph |
| **Z2 Forced tags** | for each required tag T: deleting all T-labelled edges from the **outer** graph disconnects in → out |
| **Z3 No crux bypass** | deleting the crux edge(s) from the outer graph disconnects in → out; repeated for each crux branch |
| **Z4 Lethality** | each edge's footprints are labelled lethal / stun / safe / water (entry height and depth). Exactly the spec's lethal count on every in → out path, all at crux edges; L3.1 homogeneity; L3.2 stakes in view; L3.4 commit patch; L8 spacing |
| **Z5 Catches** | every non-lethal footprint lands on a patch that reaches the edge's start or an earlier patch on the same path without a lethal edge, in ≤60 s estimated (P crux ≥30 s); **no soft-locks**: every patch reachable from in reaches an out or the in |
| **Z6 Rests and pace** | L6 rest patch; a rest every ≤60 s; zone time inside the spec band (walk 2.8 m/s on patches plus fixed costs per verb) |
| **Z7 Water** | W2–W7 on every water footprint |
| **Z8 Readability** | L3.3 crux preview from in-port or rest; L3.5 lookalike ban |
| **Z9 Teach** | L4 |
| **Z10 Budgets** | ≤9 k boxes per zone; every piece within 26 m of its centre site; generation time ≤0.9 s (Node reference) |
| **Z11 Landmark** | anchor geometry within 0.5 m of its solids; solids inside single tiles |

Output: `{ok, failures[], tags, lethal[], crux, rests[], exits[], time, stats}`. The game keeps the report for hints in debug builds and for the end-screen map.

**Repair operators** (in order, up to 3 passes): shrink or grow a gap within its band; add a catch ledge or net; add an exit ladder; insert a rest; move an object's body box out of a no-new-hold zone; replace an object with a filler; swap a branch's verb. Then **re-roll** the embedding/claim streams (≤8). Then the **canonical instance**. Targets: fallback <3% per place, asserted <8% on 200 seeds (`FULL=1`).

### 7.5 Why this is sound

- **Layer 1, templates:** `t_prims` drives positive and negative drivers on samples across each band.
- **Layer 2, instances:** `zcheck` proves connectivity, forcing, lethality, catches and water on every instance, in the game, before the zone is built into tiles.
- **Layer 3, calibration:** a property test generates random edges the inner predicates accept and drives them with `Player` (all must pass), and random edges the outer predicates reject (all must fail). Any disagreement fails the build. So `zcheck` is continuously checked against the real physics.

### 7.6 Variety

Variety comes from derivation (order, branch structure, crux verb, chain lengths), embedding (turns, lengths, heights within bands), objects (which object serves which role) and fill (WFC, growth). `t_zones` reports per place over 50 seeds: distinct verb sequences (target ≥30) and mean normalised edit distance between derivations (target ≥0.4). These are gates for the slice (§13.3).

### 7.7 Greybox era and the hold/cell diff (dresser safety)

- **Greybox (`G`)** builds the route layer with bare stone supports: the reference instance, a debug view (`PA.debug.era('G')`) and the canonical fallback's look.
- **Hold/cell diff (tests):** for every place and test seed, build the instance in greybox and in each built era. Inside every reservation (keep-outs and no-new-hold zones), compare cell occupancy and value class, every extra (kind, thin, box, sides) and the **ledge set** `(y, e, lo, hi, cls)` to 1 cm. Any difference fails, naming the object that caused it. This catches the review's failure modes: a bypass hold beside a ladder, a flush box killing a hold, cells merging into a different top, a role built as a different kind, thin bars built solid, decay inside a site, and RNG coupling.
- **Mutation tests:** a dresser that plants a 0.5 m cube 1.2 m beside a hold ladder must fail the diff *and* Z2/Z3; one that adds a flush box against a lip must fail the diff; one that builds bars as a solid beam must fail the diff.

---

## 8. Iron era: zone generators

### 8.1 The Iron kit (`kit_iron.js`)

Objects carry their roles, parameter ranges, materials, exits and silhouette.

| Object | Parameters | Roles it can claim | Exits | Materials |
|---|---|---|---|---|
| **Lighter** | 6–10 × 3–4, deck 1.5–3.0 | top (H/LJ take-off and landing), rest if ≥4 × 4 | welded rungs both sides every ≤8 m | plate, red oxide |
| **Coaster** | 14–24 × 5–7, deck 3–5; hatch coamings +0.75–1.25; deckhouse 2.5–3.75 tall; derrick boom 4–8 m at 5–7 | tops, V (coamings), C/K (deckhouse face), Ba (derrick boom), rest | pilot ladder, rungs | plate, crane yellow derrick |
| **Careened hulk** | 16–24 long, keel ridge 0.6–1.0 wide at 3.5–5, sides slab-flagged | ridge run (P), Sb | — | plate (black) |
| **Steel pontoon** | 4–12 × 3–6, top +0.5…0.75 | rest, haul-out | itself | plate, pale deck |
| **Mooring buoy** | 2 × 2, top 0.75–1.25 | H top | haul-out if ≤0.75 | red oxide |
| **Mooring chain** | thin rungs at `PITCH` between bollards, 0.5 under deck | Ba | — | iron |
| **Container** | 6 or 12 × 2.5, height 2.5 or 2.75 (high cube); flat rack 1.0 | tops, C/K faces, WR wall (stack side), V (flat rack) | — | plate, 4 muted tones |
| **Portal gantry** | span 8–20, height 8–16, lattice legs 1 × 1 with internal rungs, girder 1.0 wide, sill beam | F/Ba (legs), top and LJ take-off (girder), Ba (under sill) | — | crane yellow |
| **Hammerhead crane** | tower 9–24 m (2 × 2 lattice, internal ladder at `PITCH`, elbow platforms ≤6 m), cab roof, jib 1.5 × 12–30 m, counterweight block, trolley rails under the jib | F, Ba, Dy (rails), rest (cab roof), top (jib), LJ take-off | — | crane yellow, black |
| **The Ship** (fitting out) | 24 × 7, deck 5–7, superstructure tiers +2.5 each, bridge top 13–16, funnel 3–4 tall × 4–6 | tops, C, K, WR wall (funnel, plating), LJ landing | rungs | plate, oxblood strake |
| **Floating dock** | pontoon deck 30–50 × 14–20 at +1; wing walls 1.5–2.5 thick, 9–12 tall, internal galleries recessed 0.5–0.75 | Lo (galleries), F (wing-wall rungs), top (wing-wall tops), Ro landing (deck) | rungs every ≤8 m | plate |
| **Graving dock** | 30–50 × 10–14, depth 8–9, floor +0.5, altars (steps 0.5–1.0) | Ro landing, stairs (way back) | — | sooted stone |
| **Caisson** | gate 2 × 12–14 at coping height, walkway | top (walk), Ba (underside) | — | plate |
| **Hull on keel blocks** | 18–30 × 5–8, deck 6–9 over the floor, **narrowing downward** (every step covered by the one above: no side holds); keel blocks 1.0–1.25 tall | Cr (between blocks), top, Ro take-off | — | plate |
| **Staging** | scaffold platforms every 2.0–2.6 m vertical, ladders at `PITCH` | C, H, F | — | iron tube, wood boards |
| **Half-hull** (breakers) | fin 8–16 long × 0.75–1.25, 4–12 tall, standing in water or on hard standing | WJ fins, WR wall | rungs | plate, rust black |
| **Toppled crane** | lattice boom lying 1.0–1.5 wide × 12–24 at 3–10 | ridge top, Ba (underside), LJ take-off | — | crane yellow |
| **Cutting shed** | 8–12 × 6, rolled doors leaving 1.0–1.25 | Cr, top | — | plate, brick |
| **Rail wagon / bogie** | 6–8 × 2.5, top 1.0–1.25 | V, top | — | iron |
| **Brick warehouse / works** | 10–120 × 8–14, eaves 6–10, sawtooth teeth 0.75–1.25 every 4–12 m, parapets, roof cranes | tops, V (teeth), WR (gable), K (face) | — | brick, slate, glass |
| **Tenement** | 6×10–8×14, 3–5 storeys, flush glazing (no sill holds), iron fire escape | tops, F/Ba (fire escape), K, WR (gable) | — | brick, glass, iron |
| **Steel cabin / deckhouse** | 3–6 × 3–5 × 2.5–3.75 | C/K face, top, rest | — | plate |
| **Lattice mast / tower** | bays 2–3 m; ladders, cross-bars, platforms | F, Ba, Dy, rest, net | — | iron, plate |
| **Fender ladder** | welded rungs from `waterY − 0.3` with a pale fender | exit (ladder) | — | iron, pale rubber |

Fillers: pontoon, piles, crate stack, plate stack (C, top). Every hull narrows downward or is flush-sided, so hull sides never carry holds (the diff enforces this).

### 8.2 The sea

Water at y = 0; floor ≤ −3 under every line (W3). Difficulty 1–2.

**H0 Pier Head.** A steel pontoon head 5 × 5 at 2.5 with the tended lamp, in thick fog. Varies: pontoon shape, bollards. Validation: rest, exits.

---

**S1 The Long Line** (trunk, always; the trot mooring). *Generator `line`: M-A straight + M-B.*
- **Inputs:** frame s −225 → −45, axis t = 0; the Guard's approach patch; required H, LJ, V, C; crux **P** from {ridge run, LJ chain, Ba chain}; anchor: the Lighthouse rock at t ±16–22 (electric lantern).
- **Grammar:** `Line → Runup Chain Rest Chain Rest Chain [Rest Chain] Approach`; `Chain → Edge^{4..7}`. Edge weights: H 0.30, LJ 0.30, V 0.15, C 0.10, down-hop 0.10, ridge 0.05 (once per line). Heading +s only; trunk tops on t = 0 ± 1; tops 1.5–5.0.
- **Branches:** one chain (the 2nd or 3rd) is a Split into two parallel lines at t = ±4…7 for 3–5 edges, merging on a rest hull: the **hatch line** (LJ ×2–3 across hatch covers, fast) and the **chain line** (Ba 4–8 m along mooring chains, then H; about 15 s slower, lower over the water). Optional ○ shortcut: a derrick-boom monkey skipping two edges.
- **Objects:** tops by lighters, coasters, hulks, pontoons, buoys; V by coamings and bollards; C by deckhouses and forecastles; the ridge by a careened hulk's keel; Ba by chains and derrick booms. Hulls are linked by hawser props.
- **Varies:** 3–4 chains; 4–7 edges each; gap and height draws; hull kinds and lengths; which chain splits and to which side; ridge position; the lighthouse side.
- **Variety:** the rhythm changes every run, e.g. `LJ H V H LJ | rest | C ridge H V LJ | ⟨LJ LJ | Ba H⟩ | rest | H LJ down H LJ`, carried by a different fleet each time.
- **Validation:** Z1–Z11; H, LJ, V, C forced; **0 lethal edges** (all entries <14 m); W2/W6 with fender ladders both sides of every hull at ≤8 m; the P crux costs ≥30 s (swim, rung, restart the chain); time 3–5 min.
- **Canonical:** v3's chains A–C.

**The Guard** (fork node; a hulk with a steel deckhouse and the shift Bell). *Generator `hub`-like, M-B.*
- **Inputs:** the Line's end; the 3 drawn options' in-ports at bearings spread ≥20°; their anchors.
- **Rules:** approach → a climb to the deck at 6–7.5, one of {bar ladder (Ba), welded rungs (F easy), K onto the deckhouse}; the deck is a ≥6 × 6 rest with sightlines to all three landmarks through gaps in the superstructure; **every option leaves from the deck** by a distinct descent: {bar ladder down, drop 3–4 m to a pontoon, WR easy off the deckhouse flank, H onto a lighter}.
- **Varies:** hulk length 20–30 and orientation, deck height, approach climb, descent kinds, deckhouse position, Bell side.
- **Validation:** no lethal edge; exits; G4 from the deck; **no option in-port reachable from the approach without passing the deck patch** (outer graph); the shift Bell placed.

**S2 Finger Heads → the Container Quay.** *Generator `yard`: M-A route + M-C container lattice + M-B gantry.*
- **Inputs:** frame 60–90 m from the Guard's descent to Fish Quay, half apron, half slip water; required from {H, V, C, K, WR}; crux **L** from {WR hard at tier 4, LJ hard across the gantry}; anchor: the portal gantry (`container-gantry`, wide arm).
- **Lattice:** 2–4 rows of 2.5 × 6 m slots separated by aisles of 3–7 m (over apron or slip water); stack height 0–4 tiers (2.5 or 2.75 each; flat rack 1.0).
- **Route moves as slot edges:** H across aisle ends; LJ across 2.9–3.5 aisles; C +1 tier; K +1 high cube on a flat rack (3.5–3.75); down-hops −1 tier; WR along a stack side across a 5–8.5 aisle; V over flat racks.
- **Branches:** the route splits into two rows for 3–6 edges (one row carries the WR teach low over slip water, the other a K stack climb) and merges at a gantry leg. WFC fills the rest, so the yard is a braid with cross-links the player discovers.
- **Crux:** WR 7.0–8.5 between tier-4 stacks (10–11 m over the concrete apron), or LJ 3.3–3.5 between gantry girders at 12–16 m.
- **Catch constraint:** every non-crux route slot at tier ≥3 has a stack ≤6 m below in each footprint direction, or water.
- **Varies:** rows, aisle widths, stack heights, container tones, gantry span and position, crux verb, split rows.
- **Variety:** a different stacked city each run; the same verbs reappear in new arrangements.
- **Validation:** Z1–Z11; WR taught before the crux; crux previewed from the in-port; lookalike ban across aisles.

**S3 Crane Basin.** *Generator `yard`: M-A with a vertical section + M-B cranes and the Ship.*
- **Inputs:** frame 70–100 m around a basin (depth ≥6) with quays on 2–3 sides; required from {LJ, C, K, Ba, F}; crux **L** from {LJ off the jib end, Dy sideways along the trolley rails, WR along the Ship's superstructure}; anchors: a hammerhead crane (`hammerhead`, tall T) and **the Ship** fitting out.
- **Grammar:** `Apron → Climb(C/K stack) → ⟨ crane tower (F ladder, elbow platforms, Ba across a gantry's missing span) | the Ship (C/K up superstructure tiers, Ba on the derrick) ⟩ Merge(jib root or cab roof: rest) → Jib walk (1.5 wide, 12–30 m) → Commit → Crux → Descent (C/H down the Ship's tiers; a 5–8 m roll-optional drop) → Quay`.
- **Objects:** 1–3 cranes (hammerhead, portal, gantry), slewed in 90° steps so a jib reaches its target; the Ship berthed along one quay.
- **Rules:** the crux is ≥15.5 m over water with **nothing standable below it** (homogeneous lethal footprints); every non-crux edge >14 m over water or >9.5 m over the quay has a cab roof, walkway or deck ≤6 m below; fender ladders on quay walls and the Ship's side every ≤8 m.
- **Varies:** crane count, kinds and heights; jib length and slew; the Ship's berth; gantry span; crux verb; which branch is faster.
- **Variety:** sometimes one giant hammerhead, sometimes two cranes with a gantry between them; the boom crux points in different directions over the basin.
- **Validation:** Z1–Z11; W2/W6 for the basin; crux visible from the apron against the sky.

**S4 Graving Docks.** *Generator `yard`: M-A + M-B dock layout.*
- **Inputs:** frame 70–100 m on a raised platform (copings 8–9); required from {V, C, K, F, Ba, Lo, Cr}; crux **L** from {Ro 11.5–13 into a dry dock, LJ hard between wing-wall ends 11–12 m over the pontoon deck, Lo onto a 0.5 m gallery 10+ m over the floor}; anchor: the floating dock with flood-light towers (`floating-dock`, wide-low U).
- **Layout (claimed after the route):** one floating dock plus 0–2 stone graving docks with a caisson.
- **Grammar:** `Coping → V(bollards) → Down(Lo onto a gallery | altar steps) → Floor → ⟨ Cr under the hull between keel blocks | Ba along the bilge staging ⟩ Merge(staging foot) → Up(F staging ladder | C chain of staging platforms) → Hull deck → [Teach Ro: 5–8 m] → Commit → Crux → Out(K up a cradle beam | wing-wall rungs F)`.
- **Misses:** dry floors (≥ +0.5) with altar stairs back; water outside the floating dock with rungs.
- **Varies:** dock count and lengths, hull size and position, keel-block spacing (crawl gaps), staging layout, gallery wing, caisson walkway (a Ba alternative), crux verb.
- **Validation:** Z1–Z11; W4; the Ro landing is open ground ≥4 × 4 with no edge within 2 m; Ro taught before an Ro crux; hull sides hold-free (diff).

**S5 The Spit → the Breakers' Yard.** *Generator `line` with water: M-A + M-B.*
- **Inputs:** frame 70–100 m along a spit; required {H, WR, Ba, Cr, Sw} (subset assigned); crux **L** from {WJ between tall half-hulls 10+ m over the hard standing, LJ hard off the toppled crane's boom end}; anchor: standing half-hulls (`half-hulls`, jagged fins).
- **Grammar:** `Toppled boom (ridge 1.0 wide, 12–24 m) → WR teach along a half-hull over water → WJ teach between low fins in water (3.5–3.8 apart) → Rest(cutting-shed roof) → Sw 5–8 m under a hull overhang (roof 1.6 over the water) to a fender ladder → Cr through the shed → Ba on chains across water → Commit → Crux → drop to the quay`. The grammar may swap the swim and the WJ lane; after the swim, W5 tightens the next exit to ≤4 m.
- **Varies:** fin count 2–5, spacing and heights; boom length; swim length and position; chain length; order; shed size; plate stacks; crux verb.
- **Validation:** Z1–Z11; Sw forced (Z2); W5; WJ taught low over water before a high WJ crux.

**H1 Fish Quay** (hub, 2–4 m).
- **Generator `hub`:** apron 30–40 × 12–20; rail tracks and wagons; a portal crane over **the Anvil**; the tended lamp and a seat; three lane mouths to the town and two flank paths to the Scree.
- **Validation:** L6 hub; G4 from the lamp, with the shape rule (Rooftops' clock tower tall-thin, Chapel's nave wide-low, Ropewalk's headframe arm); nothing lethal within 3 m. **During the slice it holds the temporary finish gate** at the lamp.

### 8.3 The town (Town Step 9–10, Town Cliff 12–14 to the lip at 32–36; difficulty 2–3)

**Shared town pipeline (`zones_town.js`):** street agents from Fish Quay (M-D) → lots → per-zone M-A route (lower: quay → Town Step; upper: Step → lip) → height solve to the step and cliff budgets → M-C roof WFC → facades.
- **Roof modules:** flat (standable), pitched (stepped cells with the slab flag: unstandable, slides you to the lane), parapet (V), chimney stack (V/C), water tank (C), skylight (a hole: a drop-in catch).
- **Facades:** windows are **flush glazing** (no sill holds), so non-route walls are blank to the hand. Route faces come from claimed objects: iron fire escapes (F/Ba), gables (WR walls), plain brick (K).
- **Lanes** catch every non-crux miss ≤8.5 m below (stun at most); every lane end has stairs or a ladder back onto the line within 50 s.

**T1 Rooftops** (C).
- **Inputs:** C sector 60–90 wide; required from {H, LJ, C, K, WR, F}; crux **L** from {Dy hard up the clock-tower face (iron dial ring and string courses as holds), WR hard along the cliff-top parapet 14 m over a yard, LJ hard between chimney stacks 12 m over a lane}; anchor: the **brick clock tower** against the Town Cliff (`clocktower`, tall-thin).
- **Lots:** tenements common, warehouses some, cottages rare, 1–2 yards (rests).
- **Branches:** the lower route splits over two roof rows (left/right alternatives) and merges at the Town Step; ○ shortcut up a fire escape. Upper: fire-escape climb (F/Ba) → balcony rest → the crux.
- **Varies:** street layout, lot sizes, roof heights and types, route order, fire-escape positions, clock-tower height, crux verb.
- **Validation:** Z1–Z11; slab-roof footprints resolved to their slide destination (a lane); lookalike ban across lanes.

**T2 Ropewalk & Hoist** (L/R).
- **Inputs:** a long strip along s; required from {H, V, K, WR, WJ, Ba}; crux **L** from {Dy hard sideways across the headframe, WJ high between the ropeworks and a warehouse over a 10 m yard, Ba hard with a Dy across the sheave spokes}; anchor: the **iron steam-hoist headframe** with its jutting sheave jib (`iron-headframe`, arm).
- **Objects:** the brick ropeworks (60–120 m, sawtooth teeth every 4–12 m as V, roof gaps 2.0–2.5 as H); a parallel warehouse; yards; the headframe at the Town Cliff.
- **Branches:** the **ridge line** (V/H rhythm on the teeth) or the **yard line** (WR + WJ between the ropeworks wall and the warehouse, 3.5–4.1 apart, 5 m over a yard), merging at the Step. Upper: stepped stack (C, K ×2) → rungs 12 m with an elbow at 6 → crux → spokes to the lip.
- **Varies:** shed length, tooth spacing, gaps, which side the yard line runs, headframe height, rung columns, crux verb.
- **Validation:** Z1–Z11; ridge misses ≤4.5 m with bay-end ladders ≤40 s.

**T3 Chapel & Cut** (L/R).
- **Inputs:** required from {V, C, K, Lo, Cr, Ba, F}; crux **L** from {F hard up the culvert shaft (tips holds, 10–12 m), Lo onto a 0.5 m ledge off the chapel's roof end 10 m over the cut, Dy hard up the bellcote}; anchor: the chapel nave with a squat iron bellcote and graveyard wall (`nave`, wide-low); graves face the mountain.
- **Terraces:** M-C with terrace-wall modules (V 0.75–1.25, C 1.75–2.5, K 3.4–3.75) and grave-row props.
- **Chapel:** pitched slab roof with a 1.0 m ridge cap (walkable); Lo off its end.
- **The Cut (M-D carve):** a culvert network carved into the Town Cliff by a constrained 3D walk on a 1 m grid from the terrace foot to the lip: crawls 1.0–1.25 × 2–8 m, rung shafts 4–8 m (Ba), climbing shafts 6–12 m (F), one chamber (rest, with the tended lamp), monotone overall, total rise = the cliff. **Branch:** two culverts split at a junction (a long crawl, a short shaft) and merge in the chamber. Out through a hatch on the lip.
- **Varies:** terrace layout, chapel orientation, culvert topology, shaft heights, crux verb.
- **Validation:** Z1–Z11; Cr forced; inside shafts, falls land on a landing ≤6 m below except at the crux; L3.2 in a shaft means a grating lights it from above.

**The Scree → the Spoil Tips** (both far flanks).
- **Generator `walk`:** ballast switchbacks along the cliff feet and up the T1 riser to a T1 in-port; step rise ≤0.5; gradient 0.25–0.35 per metre; a kerb on the outer side keeps every edge drop ≤3 m; tip wagons and rails as props; a tipping gantry at the top (landmark, `tip-gantry`).
- **Varies:** switchback count and spacing, wagon positions.
- **Validation:** walk-only (no edge other than walk or step), no stun or lethal footprint, time ≥ slowest town lane + 6 min.

### 8.4 Tier 1 (34 → 62; difficulty 2–3)

| Zone | Generator | Inputs (crux options; anchor) | Rules and branches | Varies | Zone-specific validation |
|---|---|---|---|---|---|
| **M2 Quarry** | `carve` + M-B | crux L {F hard face top 11 m, WJ high over a 10 m pit}; anchor **steam crane** on rails (`steam-crane`, arm) | benches carved into the riser: K benches 3.4–3.75 or C benches 1.75–2.5, set back 2–6 m; fins left between cuts (WJ 3.5–4.1 over a 5 m pit); rail incline with wagons (V); block stacks (H). **Split:** bench line (K chain) vs fin line (WR + WJ), merging at the lodge rest | bench count and heights, fin positions, pit depths, crane position | pit misses climb out by a ladder ≤40 s; WJ taught low before a high WJ crux |
| **M3 The Overhang** | `field` on a 2D face lattice | crux L {Dy hard vertical up the prow, Dy hard sideways across a blank}; anchor **cableway pylon** on the lip (`pylon`, tall-thin) | a built overhang 10–12 m leaning 0.25 per m; hold paths are constrained random walks on a 0.25 grid; ledge band at 4–6; nest ledges every ≤6 m; Lo into a cleft. **Split:** low traverse over a catch bench 5 m below vs a higher line on iron rungs (Ba), merging at the shelf rest | overhang shape (prow, roofs), hold paths, blanks | stamina cap (≤10 throws); low-traverse footprints all on the catch bench |
| **M4 The Haul Road** | `line` with 90° turns + M-B | crux L {Sb hard up a sheet-steel chute with a lethal runout, WR hard along a hull section over a 10 m gully}; anchor **hull section on its bogie** (`bogie-hull`, wide-low) | 2–4 switchbacks blocked by loads: the hull end-on (K), wagons (V), a frame cage (Ba with Cr holes); a WR easy beside a 6 m gully | switchback count, load sequence, chute length | slab tops slide (Sb forced) |

**H2 The Fold → the Railhead** (62). A turntable yard: turntable pit (a catch) with its deck, an engine shed, a weather vane. Hub rules; G4 to T2's options.

### 8.5 Tier 2, Tier 3 and the lid (62 → 116; difficulty 3–4, lid 2)

| Zone | Generator | Inputs (crux; anchor) | Rules and branches | Varies | Zone-specific validation |
|---|---|---|---|---|---|
| **M5 Gardens → Allotments** | M-C plots + M-B | crux L {F hard up the retaining face 10 m, LJ hard from the water-tower tank to the lip}; anchor **water tower** (`water-tower`, box on legs) | plots of sheds (V/C), cold frames, rows (V 0.8–1.1), walls with culverts (Cr); a reservoir intake pit (drop in, K out); retaining walls (K). **Split:** through the plots vs along the reservoir wall | plot layout, shed sizes, pit position, tower height | pit has a K exit and a ladder (no soft-lock) |
| **M6 The Rifts → the Mine** | `carve` + M-B | crux L {WR hard over a 10 m gully, WJ high}; anchor **iron headgear** (`headgear`, A-frame with wheels) | a CA carves rifts into the bench: fissures 3.5–4.1 (WJ), gullies 5–8.5 (WR); benches (C, K); rail wagons (H). **Split:** rift A (WJ) vs rift B (WR + C), merging at the floor rest; exit riser with a catch ledge at 5 | rift layout, widths, headgear position | gully floors have ramps out |
| **M7 The Incline** (T2–T3, into the lid) | `line` up the fall line | **2 lethal cruxes** {Dy pitch hard on the viaduct over a 14 m gully; Ba hard with a Dy over a second gully below 104}; anchor **winding-house chimney and steel trestle** (`incline`) | wagons as tops (V/C); underside trestle bars (Ba) with Dy gaps, ≤10 throws per pitch; a rest halfway at the winding house with the tended lamp; everywhere else ≤6 m over a stepped cutting | trestle spans, gully positions, dyno gaps, wagon spacing | two cruxes ≥45 s apart; neither in the lid (G7) |
| **M8 The Woods → the Sawmill** | `growth` + M-B | crux L {Ba/Dy hard on the flume trestle over a 12 m gully, F hard up a leaning trunk}; anchor **sawmill chimney** above the canopy (`mill-chimney`, tall-thin) | space-colonisation pines grow to route attractors (branches as bars at `PITCH`, crotches as rests); cargo nets ≥1.5 deep every 6 m under climbs; root caves (Cr); sawpits (drop 2, C out); the log flume on braced trestles. **Split:** through the canopy vs along the flume | tree shapes and positions, flume path, pit positions | nets catch every non-crux climb footprint |
| **M9 The Chute → the Flume** | `line` + M-B | crux L {Sb hard up the water-slick flume bed, K hard}; anchor **flume on trestles** (`flume`, horizontal line) | stumps and blocks (H), log piles (C, K), a pit, sledges (V), a fire (rest) | element order and spacing, flume length | Sb forced |
| **Lid lines** | `line`, constrained | crux P (the blind line); dressing: telegraph poles with an iron handrail | H ≤2.0, F at `PITCH`, ○ Ba rail; catches ≤3 m under every move; landings visible within 4 m; the stretch cliff out has holds at `PITCH` with an elbow every 5 m | pole spacing, turns, step heights | **G7**: no lethal edge |

**H3 The Gauge** (118). The basalt column with notches and a painted gauge staff; the first full view of the tower. T4 options ≥30° apart.

### 8.6 Tiers 4–6 (118 → 200; difficulty 4)

Each place has a **built structure the line goes through**, not a prop on rock.

| Zone | Generator | Inputs (crux; anchor) | Rules and branches | Varies |
|---|---|---|---|---|
| **M10 Great Tree → the Signal Mast** | `truss` (growth) | crux L {LJ hard from the yardarm to the lip over a 25 m void, Dy hard across a missing bay}; anchor **steel lattice mast** over the paved stump (`lattice`, tall-thin) | bays 2–3 m tall; each bay draws {internal ladder F, external cross-bar ladder Ba, platform (rest or net ≥1.5 deep), Dy gap}; a net every ≤6 m; Cr entry through the base cabin; a yardarm beam 0.75 × 8. **Split:** inside vs outside the lattice for 2–4 bays | bay sequence, height 30–40, yardarm side, nets |
| **M11 The Organ → the Crusher** | `field` (M-C piers) | crux L {LJ hard between the last two pipes at 12 m, K hard}; anchor **crusher house** with conveyor arms (`crusher`, blocky arm) | concrete piers on a 2.5 m lattice at 0…+4 (H, C) over 4 m channels (catches); steps (K); a conveyor culvert (Cr); the crusher house (rest); pipes rising to 12 m | field layout, pier heights, conveyor path |
| **M12 Cloud Piers → the Launch Piers** | `line` rising | crux L {WR hard over the void, LJ hard}; anchor **scaffolded pier** (`pier-scaffold`, horizontal) | 5–7 tops each +0.5 (C, H) over a scaffold stage 3–4 below with ladders; V; a boathouse deck (rest); rungs (Ba) to the next bench. **Split:** pier top vs scaffold stage for 3 edges | top count, stage layout, crux verb |
| **M14 Knife Ridge → the Cable Works** | `carve` crest + M-B | crux L {WR hard over a 12 m notch, WJ high}; anchor **winding drum frame** (`drum`) | a WJ lane (teach: fins 3.5–3.7 over a 6 m floor with a ramp out); iron stakes (V); LJ; a saddle rest; the drum frame the line passes under (Cr) | crest profile, notch position, stake rows |
| **M15 Tor Fields → the Weather Station** | `field` (M-C boulders) | crux L {F hard up the tor face 10 m, LJ hard between tors}; anchor **trig pillar, hut and anemometer mast** (`anemometer`) | block field (H, C); a choke (Cr); stacks (LJ); the tor step (K); the hut (rest); the anemometer mast's ladder as a ○ line | field layout, tor heights |
| **M16 Sledge Stair → the Ballast Stair** | `line` + M-B | crux L {F hard face 10 m, Sb hard}; anchor **chute gantry** (`chute-gantry`) | steps (C, K); wagons (V); the rail chute (Sb); a platform rest | step heights, chute length |
| **M17 Summit Slabs → the Survey Tramway** | `line` + M-B | crux L {Lo onto a 0.5 m ledge under a recessed lip over a 12 m drop, F hard crack top, LJ hard from the trestle end}; anchor **tramway trestle** (`tramway-trestle`) | slab (Sb); K; the trestle the line runs along and under (tops, Ba); a gully rest | trestle path, slab size, crux verb |
| **M18 The Ways → the Launching Ways** | `line` + M-B | crux L {LJ hard across the trigger gap over a 10 m drop, WR hard along a cradle}; anchor **cradles** (`cradles`) | slab tracks (Sb); beams (K); blocks; a riser (F); a deck rest | cradle count, beam heights |

**H4 Tower Foot** (200). The base of the iron signal tower, the summit fire as a prop, the tended lamp.

### 8.6a Caves (user requirement: at least one cave zone)

**Graph rule G14:** every seed's graph contains at least one cave place, offered as an option at a fork (never forced on every route). Two cave places are in the pool. **The Sea Cave** joins the town draw at Fish Quay, which becomes 3 of {Rooftops, Ropewalk & Hoist, Chapel & Cut, Sea Cave} under the shape rule; the cave mouth counts as the **wide-low** silhouette. **The Mine** replaces M6's surface-only version in T2. If the draw leaves both out, the Sea Cave is swapped in for the town option with the same silhouette class.

**Shared cave pipeline (`zones_cave.js`, mechanism M-E: tunnel network + carving):**
1. **Network first.** Inside the rock mass behind the riser, lay a 3D graph from the entry port to the exit port. Each edge is a template (crawl, climb, drop, swim, span), and the graph has 2–4 junctions where it branches and rejoins, plus at least one dead-end gallery with something to see. Edges are bent by noise, and chambers (4–12 m) sit at the junctions.
2. **Carve.** Subtract along the network from the terrain density, as tunnels 1.2–3 m wide (crawls 0.9 m tall). Chambers are carved as noisy ellipsoids. Floors are levelled to standable platforms, and walls keep their natural holds (holds still come from top edges with air in front of them).
3. **Place moves on edges.** Crawl squeezes (Cr; the standing height is too low, proven by the crouch driver). Shafts climbed on cut-in holds ≤0.8 m apart (C), with a chamber floor or a pool under every non-crux climb. Bar spans over shafts (Ba) on era objects: tree roots (Wild), timber props (Timber), chain (Sail), rail and pipe (Iron), fallen rail (Ruin). Flooded sumps (Sw: short underwater-free swims ≤6 m between air pockets, using the same cold rule, so a wrong turn in cold water is the danger). Drops into pools (a time cost). The crux is one lethal shaft or chasm per cave, lit and visible from the far side before you commit.
4. **Light as signpost.** Inside, the only light is the era's lamps along the true route and **daylight shafts** from the surface. The exit is always toward a visible column of daylight. Junction branches are told apart by what light lies down each one (lamp vs daylight vs darkness). Dead ends are dark. Fog density is raised inside (a cave flag on cells), so nothing far off reads through rock.
5. **Validate.** Z1–Z11 as usual. Also: every chamber has a ceiling ≥2.2 m except marked crawls; no carve breaks through to the surface except at ports and daylight shafts; the renderer's `seen through the rock` test (t_seal) passes for every cave tile.

**Sea Cave (town tier, Iron: "the Cut").** The entrance is a sea arch in the cliff beside the town, reached by swimming or along a rope-and-plank catwalk on the cliff foot. Inside are smugglers' and fishermen's galleries. In Iron it is the yard's **cable tunnel**: a rail-and-pipe gallery with junction boxes, an iron spiral stair in a shaft, and a tide gauge. It comes out through a hatch on the cliff top at the lip. Variety comes from the network shape, the chamber count, the sump placement, and whether the exit is the hatch or a daylight shaft climb.

**The Mine (T2, Iron).** You enter at the headgear (anchor). You go down a cage shaft on its guide rails (Ba/C), along galleries with ore wagons (H, vault), through a flooded stope (Sw), and up a raise ladder-way (C) to an adit high on the next riser, where you come out into daylight. In the Ruin era the galleries have caved in, so more crawls and fewer straight runs; in the Wild era it is a natural cave with no works at all.

**Engine notes.** Tunnels are carved from the voxel density (as the Fells adits already carve stairs into rock), not built from boxes, so holds come for free. The far-landmark layer treats a cave mouth as a dark arch silhouette with the era's lamp or smoke at the mouth. The hole in the far mesh is ≤ a cell wide, so no gaps show from a distance.

### 8.7 Shared validation for §8.4–8.6a

Every zone passes Z1–Z11 with its assigned inputs; its crux is in the hard band, previewed and taught; the canonical instance exists for every crux option. Zone-specific rows above add to that, never replace it.

---

## 9. The tower (Iron)

The run ends at **the Last Pier's tended lamp (about 420 m)**; the win gate moves there (`game.js:473-476`).

| Floor | Height | Iron form | Generator | Lethal |
|---|---|---|---|---|
| **F1 Ordinary** | 200–226 | a **brick-and-iron signal tower**: external iron stair, cast-iron gallery, rivet-plate panels, the lamp room | M-A on a fixed floor plan: stair (V, H 2.0, C 2.0) → gallery at 12 with WR easy along the parapet → Ba 6 m → Cr → V the parapet at 24. Varies: stair side, gallery side, which span collapsed | **0**: every fall ≤6 m onto landings, the gallery or a lean-to roof |
| **F2 Again** | 226–252 | the lamp room repeats, each set back 0.5 m | M-A: column F, K inside, a ledge traverse | 1 |
| **F3 Scale** | 252–280 | the lattice grows, each stage overhanging 1 m a side | Lo under the overhang; scaffold Ba; Dy round the lip | 1 |
| **F4 Loosening** | 280–305 | the iron launch cradle grips **the Ship stood on end**; the courses separate (0.25 → 1.0 m gaps) | hops and catches through gaps; lattice Ba; Cr; **WR along the Ship's plating** (strake visible) | 1 |
| **F5 Coming Apart** | 305–360 | floating pieces in a loose helix: crane jibs, hull plates, the shift Bell, lattice-mast segments as a dyno ladder | M-A with the **separation schedule** as a grammar parameter: H 1.5–2.0 → 2.5 → LJ → WR; rises 0.5 → C → K; M-B from a **tower-local Iron kit** (not instances of this run's zones) | 2 |
| **F6 Drift** | 360–405 | larger pieces; the era's recurring objects enormous; a WJ between two floating fins | the core set as an exam: H, LJ, V, C, K, WR, F, Ba, Cr, WJ | 1 |
| **F7 The Last Pier** | 405–420 | a steel pontoon pier, posts ending in air, the cloud sea 2.5 m below; a 5 × 5 head with the tended lamp | LJ ×5 at 2.9–3.1, tops ≥3 m | 1 |

- **Net rule (F5–F6):** every non-crux mandatory edge has a net piece ≥3 × 3 m within 6 m below its midpoint, with a way back of ≤2 moves.
- **Varies:** footprint 13–15, storey heights in bands, gallery side, scale-creep factor, which courses loosen first, mast segments 5–7, helix radius 8–14, piece count 18–26, pier length 30–40.
- **`TowerStreamer`** (`region.js`) adds the tower's boxes as extras (kinds `ashlar`, `plate`, `beam`, `post`) in 24 m vertical chunks within ±30 m in y of the climber; chunk add ≤15 ms. Each section is one zone for `zcheck`.
- **Reveal:** hidden below the lid; from the break-through up, drawn by the landmark layer (300 m budget).

---

## 10. Materials and the Iron palette

- **Cells:** `RO` values ≥12 are material cells: `mat = (v − 12) >> 3`, `tone = (v − 12) & 7`. `Draft.put(..., PA.cell(mat, tone))`.
- **Materials for PR 1:** plate (K 7, seams 1.5–2 m, butts 0.75), iron (K 8, bolt heads), brick (K 9, running bond). **Glass reuses K 5** (no pane material). Plaster and turf come with Sail and Timber.
- **Slab cell flag** `[nx, nz]`, so built faces get `run.slab` (`terrain.js:995-1002`) and Sb works off-terrain.
- **Extras gain `mat`**; new kinds `ashlar`, `plate`, `chain`.
- **Meshing** bakes colour from the run's era palette (one palette per run). Inner lines in PR 1: brick and plate only.
- **Lamp props** gain `light: 'fire'|'oil'|'arc'|'riding'|'tended'`.

**Iron palette (muted accents approved):**

| Slot | Main | Grows / second | Accent |
|---|---|---|---|
| Rock | `#5f6262` | soot `#4a4a48` | — |
| Grass | `#6f7d52` | — | — |
| Wood | creosote `#4a3c30` | — | — |
| Stone | sooted `#7c7a74` | — | — |
| Plate | hull `#2d2e31` | red oxide `#7d4535` | crane yellow `#b39a55` |
| Iron | `#3b3936` | — | — |
| Brick | `#9b5b46` | soot `#4a3a33` | — |
| Bronze (the Bell) | verdigris `#6f917a` | — | — |
| The Ship's strake | — | — | oxblood `#6e3330` |
| Light | arc `#e4e8f2` | riding `#c4554a` | the tended lamp `#ffc46e` |

Only fire, lamps and hand marks glow. Every face is one flat fill plus at most one accent.

---

## 11. Engine, streaming, save and budgets

### 11.1 What changes in the engine

| Area | Change |
|---|---|
| `placeAt` | zone map + band → `h_I_<band>` looks (7 bands); `offshore` widens to the sea frame |
| Map | end-screen map from the graph and `zcheck` reports (route taken, era) |
| Cloud | tied to the stretch cliff nearest 0.58 of the top |
| `findStart` | town room 90–150; two-cliff town |
| `route()` | returns the canonical path's port polyline; courses, cairns and scenes are suppressed in zone areas |
| Waymarks | `findMarks` returns `[]` on TerrainD; landmarks replace them |
| Win | the Last Pier lamp (temporary gates at Fish Quay, the Fold, the Gauge and Tower Foot while PR 1 is built) |

### 11.2 Tile cost

- **Per-tile ruin index:** before the cell loop, bucket each piece's cell bounds by tile column into an `(i, j) → piece list` grid, so `roAt` (`terrain.js:662-679`) stops scanning every overlapping piece per cell. Dense zones otherwise cost 1.5–3 s per tile.
- New generators `yield` at least every 4 ms of work.

### 11.3 Generation and streaming

- **Constructor:** TerrainD builds terrain, the graph, zone inputs and anchors only (≤1.2 s).
- **Before spawn** (title screen, pier fade-in, or Continue): generate Pier Head, the Long Line, the Guard and the three drawn sea zones, as a yielding job overlapped with `Region.begin` (≤5 s total on the reference machine).
- **During play:** when the player enters a zone, queue generation of every zone on its out-edges and side-edges (one zone ahead; zones are 4–8 minutes apart). On entering a hub, queue the whole next segment. Generation runs inside the stream budget's yields at a lower priority than tiles within 44 m. A Web Worker is a later option (generation is pure); PR 1 stays on the main thread.
- **Tile look-ahead:** tiles along the current zone's route polyline up to 60 m ahead are queued before radius-based tiles. The per-frame budget rises to 8 ms while the player is inside a zone (5 ms elsewhere, as today).

### 11.4 Autosave interplay (D5)

The save module (implemented separately) stores the run's seed, era and player state, written periodically and on `pagehide`; Continue / New run is offered on load; death, win and `R` clear it. The generator adds:
- **`GEN_VERSION`** (`terrain_d.js`), stored in the save. On a mismatch, Continue is unavailable for that save ("made by an older version") and New run is offered.
- **Order-independent determinism** (§7.2), so Continue regenerates exactly the same zones. Before spawning a continued run, the current zone, its out-edges and the tiles near the player are generated and built.
- **A golden-hash test** (§12) so a change to Iron output can't land without a `GEN_VERSION` bump.

### 11.5 Budgets

| Budget | Today | Target |
|---|---|---|
| TerrainD constructor | 0.4–0.6 s | ≤1.2 s |
| Zone generation incl. `zcheck` | — | ≤0.9 s per zone (Node), sliced ≤8 ms |
| Pre-spawn generation + `Region.begin` | 3.4–3.7 s | ≤5 s |
| Town tile | 0.5–0.6 s | ≤0.8 s (with the ruin index) |
| Worst yield slice | 17–73 ms | **≤20 ms** (tested) |
| Tower chunk add | — | ≤15 ms |
| Landmark layer | — | ≤50 k vertices, 1 draw call |
| Boxes per zone | — | ≤9 k |

---

## 12. Tests and runtime

**Target: `npm test` ≤150 s wall on 4 cores** (94 s today), with **no single file over 70 s** (t_fells is 69 s and sets the floor). `FULL=1` (nightly or before merge) ≤25 minutes. Default seeds 1013, 2026, 7.

| File | What it checks | Default budget |
|---|---|---|
| t_arm, t_chain, t_room, t_mantle, t_gen | unchanged assertions, **moved to fixtures** (`Region(seed,'fells')` or a saved ≤200 KB box set of the tiles they use) | ≤ today's times |
| t_fells, t_seal, t_cross, t_leg, t_elbow, t_click | unchanged | today |
| t_swim, t_save | from the swim and save work (D5, D6) | ≤10 s |
| **t_prims** | positive and negative drivers on 30 samples per template band; layer-3 calibration (inner-accepted edges pass under `Player`, outer-rejected edges fail) | ≤45 s |
| **t_zcheck** | unit tests of the patch graph and each Z check on synthetic frames; mutation tests (planted bypass hold, flush box, solid bars, decay in a site); `zcheck` connects today's shoals | ≤15 s |
| **t_graph** | 100 seeds: G1–G13, L7, fallback <5%, determinism, mirrored seeds, `eraOf` uniform over built eras, layout identical across `opts.era`, anchors' silhouette distinctness | ≤12 s |
| **t_land** | solids within 0.5 m of real geometry; tile-split; JS fog mirror equals the shader formula; G4 raycasts, contrast and IoU at the Guard and the hubs | ≤15 s |
| **t_zones_sea / t_zones_town / t_zones_hill / t_zones_high** | every place × 3 seeds × {G, I}: `zcheck` passes, hold/cell diff G vs I, crux full drives (positive and negative), generation time, canonical instance for every crux option, golden hashes; variety report | ≤50 s each |
| **t_tower** | F1 lethal-free; separation schedule monotone; every crux driven; net rule; chunk add ≤15 ms; win at the pier head | ≤30 s |
| **t_haar** | rescaled A asserts (summit 195–205, stretch cliffs, lid, benches, start at sea); streaming run along the Long Line at 6.2 m/s meets no unbuilt tile; worst slice ≤20 ms | ≤50 s |

The default budgets sum to about 570 s of CPU, which fits 150 s on 4 cores only if `test/run.js` starts the longest files first (sort by last recorded time). If the sum grows past 600 s, move samples to `FULL=1` before adding wall time.

`FULL=1` adds: 200 seeds per place (fallback and repair rates, variety), 1000 samples per template band, crux drives on 20 seeds, and a full-island stitched build on 3 seeds.

---

## 13. PR 1: framework + Iron

**Prerequisite:** the swim/cold work and the autosave work (being implemented now in `src/`) have landed on the branch. PR 1 builds on their interfaces and does not reimplement them.

One PR made of ordered commit groups; **each group leaves `npm test` green** and within its time budget. New source files go into `build.js`'s `order` between `ruins` and `courses`, in this order: `eras, prims, zcheck, grammar, claim, wfc, growth, kit_iron, zones, zones_sea, zones_town, zones_hill, zones_high, tower, haar_graph`. New tests go into `package.json`.

### 13.1 Groups

| # | Group | Files (create / touch) | Tests (green on landing) | `npm test` |
|---|---|---|---|---|
| **1** | **Test isolation and drivers** | create `test/drive.js` (positive and negative drivers per verb, from `t_haar.js:44-99`), `test/fixtures/` + `test/fixtures/make.js`; touch t_arm, t_chain, t_room, t_mantle, t_gen, `package.json` | the five tests pass unchanged on fixtures; `drive.js` self-check on synthetic frames | ≤100 s |
| **2** | **Bands, templates, `zcheck`** | create `src/prims.js` (bands table §1.2, templates, reservation grid), `src/zcheck.js` (standalone World, patch graph, inner/outer predicates, Z1–Z11, report); touch `build.js` | **t_prims**, **t_zcheck** (incl. mutation tests; `zcheck` connects today's harbour shoals) | ≤115 s |
| **3** | **Material cells and tile cost** | touch `ruins.js` (`Draft.put` material cells, reservation mask), `terrain.js` (cell codes ≥12, slab flag, per-tile ruin index), `rock.js`, `render.js` (K 7–9, brick and plate inner lines), `world.js` if extras need `mat` | t_zcheck: material cells give holds as stone does; a built slab slides a standing body; town-tile time ≤ before; t_haar unchanged | ≤115 s |
| **4** | **Eras, graph, terrain rescale** | create `src/eras.js` (ERAS with `built: ['I']`, greybox `G`, `eraOf`, Iron palette), `src/haar_graph.js` (pool, specs, draw, zone inputs, anchors, G1–G13, L7, repair, canonical graph); touch `terrain_d.js` (summit ~200, 7 stretch cliffs, own `TIERS`, benches per sector, cloud tie, `farHalf` 620, `GEN_VERSION`; **town room unchanged until group 9**) | **t_graph**; t_haar A rescaled (the old harbour still passes its own asserts) | ≤125 s |
| **5** | **Landmark layer** | touch `region.js` (`lands`, `signals`, `TowerStreamer` stub), `render.js` (`landGeo`, `aLand`, fog relief, tower skips `uMask`, `uTowerLo/Hi`), `terrain_d.js` (`landmarks` from anchors; `findMarks` → `[]`) | **t_land**; probe `p_land.js` | ≤135 s |
| **6** | **Zone kit and generator framework** | create `src/grammar.js` (M-A), `src/claim.js` (M-B), `src/kit_iron.js` (§8.1 catalogue, sea objects first), `src/zones.js` (PlaceSpec runtime, pipeline, RNG streams, layers, repair/re-roll/fallback, greybox, emit, lazy generation queue); touch `region.js` (generation queue, look-ahead tiles, 8 ms budget in zones) | t_zones_sea (framework part): a toy spec over 50 seeds passes `zcheck`; a forced failure falls back; order independence; G vs I diff; mutation dresser fails | ≤135 s |
| **7** | **Vertical slice: the Iron sea** (§13.2) | create `src/zones_sea.js`; touch `harbour.js` (shoals replaced; the old town kept behind the quay), `terrain_d.js`, `game.js` (temporary finish, title line, `R` restart, `GEN_VERSION` into the save), `shell.html` (`#title-era`), `places.js` (`h_I_shoals`, `h_I_harbour`) | t_zones_sea full; t_haar streaming test; probe `p_slice.js` | ≤140 s |
| **8** | **Rest of the sea** | touch `zones_sea.js` (Finger Heads as the Container Quay, the Spit as the Breakers' Yard, the Guard 3 of 4, Fish Quay hub proper), `kit_iron.js` | t_zones_sea for all six places; G4 at the Guard for every 3-of-4 draw | ≤140 s |
| **9** | **Town, T1 and the Fold** | create `src/wfc.js` (M-C), `src/growth.js` (street agents, lots, carving; growth comes in 10), `src/zones_cave.js` (M-E, the Sea Cave; §8.6a), `src/zones_town.js`, `src/zones_hill.js` (Quarry, Overhang, Haul Road, the Fold); touch `terrain_d.js` (room 90–150, Town Step), `harbour.js` (old town removed; reduced to wrappers), `places.js`; temporary finish → the Fold | **t_zones_town**, **t_zones_cave** (Sea Cave over 50 seeds; G14 on 200 seeds), t_zones_hill (T1); G4 at Fish Quay incl. the shape rule; L7 Quay→Fold; t_haar town asserts replaced by zone checks | ≤145 s |
| **10** | **T2, T3, the lid and the Gauge** | touch `zones_hill.js` (Gardens, Rifts, Incline, Woods, Chute, lid lines, the Gauge), `zones_cave.js` (the Mine), `growth.js` (space colonisation); finish → the Gauge | t_zones_hill complete; G7; the Incline's two cruxes; L7 Fold→Gauge | ≤145 s |
| **11** | **T4–T6 and Tower Foot** | create `src/zones_high.js` (`truss` and the six places, Tower Foot); finish → Tower Foot | **t_zones_high**; G4 above the lid (≥30°); full-island stitched build in `FULL=1` | ≤150 s |
| **12** | **The tower** | create `src/tower.js` (F1–F7, tower-local Iron kit); touch `region.js` (`TowerStreamer`), `render.js` (render-only cloud rise is deferred), `game.js` (win at the Last Pier) | **t_tower** | ≤150 s |
| **13** | **Iron look, sound and story** | touch `places.js` (all `h_I_<band>` looks), `audio.js` (Iron bed from existing samples: horn, hammering, steam), `kit_iron.js` (recurring objects), `game.js` (end card era, per-era meta), README "How the Haar is made" | story placement per seed; G9 on built geometry; yield costs; probes per tier | ≤150 s |

### 13.2 The first vertical slice (group 7)

**Content:** Pier Head → **the Long Line** → **the Guard** (offering **Crane Basin** and **Graving Docks** only) → **temporary finish at Fish Quay** (a win gate at the quay lamp). The old town stays behind the quay, unreachable as a goal. All in Iron, with greybox available via `PA.debug.era('G')`.

**It exercises every risky system except the town, the hill and the tower:** templates and drivers, `zcheck` in the game, M-A (a straight committed line with a branch) and M-B (cranes, the Ship, the floating dock), repair and fallback, material cells, swimming catches and exits verified per instance, G4 landmarks with contrast and silhouette checks, the generation queue, and tile streaming at run speed over dense ship pieces.

**Go / no-go gates** (all must pass before group 8):

| # | Gate | Measure |
|---|---|---|
| 1 | Verifier agrees with physics | t_prims calibration: 100% agreement on the default samples and on 1000 per band in `FULL=1` |
| 2 | Fallback rate | <8% per place on 200 seeds (target <3%); repair rate reported |
| 3 | Generation time | ≤0.9 s per zone (Node); pre-spawn job ≤5 s |
| 4 | Streaming | a scripted run along the Long Line at 6.2 m/s never meets an unbuilt tile within 12 m ahead; worst yield slice ≤20 ms |
| 5 | Signposting | at the Guard, both option landmarks pass visibility, contrast ΔL ≥0.08 and IoU <0.55 in the Iron look, on 3 seeds and in `FULL=1` on 200 |
| 6 | Variety | per place over 50 seeds: ≥30 distinct verb sequences and mean derivation edit distance ≥0.4 |
| 7 | Deadly and fair | every crux is in its hard band, previewed and taught (Z4, Z8, Z9); a human plays ≥3 seeds and can say, for every death, what killed them and that they saw it coming; water misses are survivable with the exit in view |
| 8 | Tests | `npm test` ≤140 s; no file >70 s |

If a gate fails, fix it before building the town. Gates 4 and 5 are the likeliest to fail; their fallbacks are a coarser look-ahead (pre-build the whole Long Line before spawn) and raising anchors or adding glows.

### 13.3 After the slice

- **Group 8** completes the sea (the Guard's full 3-of-4 draw).
- **Group 9** is the second big risk: M-C and street agents. Its own mini-gate: town fallback <8% on 200 seeds, and the WFC restart count ≤20 in 99% of instances.
- **Groups 10–11** reuse M-A, M-B, M-C and add growth and trusses.
- **Group 12** is the tower; **group 13** is look and story, which do not change geometry (golden hashes unchanged).

---

## 14. Later PRs (one era each)

Order: **PR 2 Ruin → PR 3 Sail → PR 4 Wild → PR 5 Timber.** Each adds an era kit and flips `built`; none changes generators or Iron output.

| Each era PR adds | Tests |
|---|---|
| object catalogue covering every place's roles and crux options; M-C module sets; growth parameters; landmark anchors per place passing the shape rule at every fork; palette and looks; the era's audio bed; recurring-object variants; the tower variant | t_zones_* in that era (3 seeds default); G vs era hold/cell diff; G4 at every fork in that era; fallback <8% on 200 seeds (`FULL=1`); **Iron golden hashes unchanged** |

- **Ruin:** its own collapse routes (floors fallen into cellars, flooded rooms as Sw alternatives); `D.fall` decay is masked inside reservations. Needs no new materials.
- **Sail:** plaster; closest to today's harbour.
- **Wild:** vegetation and life as mass (forest, seabird cliff, whale, driftwood); the tended lamps' smoke on Wild landmarks for contrast; growth and carving do most of the work.
- **Timber:** turf material and the broch.

---

## 15. Open questions

1. **Generation off the main thread.** PR 1 generates on the main thread inside yields. If gate 3 or 4 is marginal, move generation into a Web Worker (a Blob URL from the single bundle). Acceptable?
2. **Cold while hanging.** The design assumes cold accrues only while swimming, not while hanging on a ladder from the water. The swim implementation decides; `zcheck` follows `PA.TUNE`.
3. **Cuts.** v4 cuts Saltpans and Mast Yard (the review's recommendation), so T1 and T4 draw 3 of 3. Reinstate either in a later PR if more tier variety is wanted.
