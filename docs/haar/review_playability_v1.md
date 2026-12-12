# Review: playability and buildability of the Haar redesign (v1)

*Reviewed: `docs/haar/haar_design_v1.md` against `docs/haar/haar_tech_brief.md`, `src/player.js`, `src/region.js`, `src/render.js`, `src/places.js`, `src/audio.js`, `src/game.js`. Nothing has been edited apart from adding this file.*

**Verdict.** The fiction is strong: the yard moves uphill stage by stage, everything points up, and the last pier mirrors the first. The graph-plus-validator approach is the right architecture. But the design's **move table disagrees with the code in four places that matter**, so the ability-coverage matrix (and therefore validity rules 1, 3 and 6) is measuring paper tags rather than real demands. Its **visibility promises assume geometry the engine does not draw** past about 44 m. Two zones (Graving Docks, Saltpans/Quarry/Eggers') depend on world features that **do not exist on the Haar**. The pacing has no plan for a 40–60 minute one-life run. All of this is fixable, and most of the fixes simplify the design.

---

## 0. Severity ranking (read this first)

| # | Sev | Issue | Section |
|---|---|---|---|
| 1 | **Critical** | Nothing beyond the tile radius (`LOAD=44`, `DROP=64` m) is drawn, so the far landmarks that every fork, the Long Line's readability and the "visible destinations" goal rely on are invisible. Only waymark signals are always loaded. | 1, 4, 6 |
| 2 | **Critical** | Sill and rung pitches of 0.9–1.25 m (Bell Tower, Guardship gunports, "dressed facings", the Ways riser, rib ladders at 0.9) **cannot be climbed hand over hand**: `feasibleWith` caps the vertical hand gap at 0.82 m. Every "F" built this way is really a dyno chain or is impossible. | 3, 5 |
| 3 | **Critical** | Graving Dock floors at −4 m are below `killY = −1.3` (instant "abyss" death), and they render under the global y=0 water plane. The "forgiving branch" is a death pit that looks flooded. | 4, 6 |
| 4 | **Critical** | The Haar has **no pillar fields, no fissure fields and no overhanging flank** (`TerrainD.findStart` never sets `fields`, and Haar risers lean *back*). Saltpans, Quarry Rifts and Eggers' Cliff, the canonical fallback graph, and example route R3 all depend on them. | 3, 6 |
| 5 | **Major** | The coverage matrix overstates what is mandatory. Kick lips of 2.5–3.15 m can be caught without a kick, and slides of 1.2–1.4 m can be crouch-walked (1.0 m clearance). Lowering and rolling are mostly optional, and the wall-jump "lanes" have floors you can walk along. Validator rules 1, 3 and 6 will pass routes that never ask for K, Sl, Ro, Lo or WJ. | 1, 3 |
| 6 | **Major** | One life over a run of roughly 40–60 min ending in a 175 m tower "exam". No checkpoint, no rest-beat plan, and the hubs are bunched: two in the first 3 minutes, then none for about 20 minutes. | 2 |
| 7 | **Major** | With one life and no strong speed reward, the safe option dominates every fork (white/Chapel/Docks/Mast Yard). Most choices reduce to "take the safe one". | 1 |
| 8 | **Major** | The tower's "believable" floors (a keel on end, hulls stacked as storeys, a dock stood on end) are already surreal. That contradicts "normal for its first floors". | 7 |
| 9 | **Major** | Six of the 24 pool zones (Cooperage, Peat, Kiln, Watch, Sledge Stair, Ossuary) and Breakers' Beach are one-line stubs, yet the seed can draw them. | 3, 6 |
| 10 | Moderate | The same set-pieces repeat. The trestle with underside bars and 1.6 m dynos appears four times (Hoist, Incline, Eggers', Tower T4). Straight LJ lines appear four times (Long Line, Finger Heads, Cloud Piers, Last Pier), two of them back to back. Crane Basin and Graving Docks share 7 of 9 mandatory moves. | 3 |
| 11 | Moderate | The shipyard's working parts (cranes, cargo, docks) are all in **side** branches. The always-taken trunk is a row of boats, and the cranes beside it are not drawn (issue 1). | 4 |
| 12 | Moderate | Several wallrun gaps are jumpable. Running jumps reach 4.8 m with a 1.25 m drop and 5.2 m with a 2 m drop, so Coopers' Lane (down to cottages) and the Crane Basin bow corner do not force WR. | 3, 5 |
| 13 | Moderate | Engine cost: the tower spans roughly 700 voxel layers per tile column. Zone pieces are built synchronously in the constructor. Built slab needs a new flag. The town grows to about ±60 m. Test time multiplies. | 6 |
| 14 | Moderate | The reveal-by-altitude numbers don't work: with a haze base of y+70 the Last Pier is never glimpsed before the tower. A smear on the lid's underside 400 m away is fogged out. Audio is stereo-pan only, so "tolls from above" and "follow the bell" are not available as written. | 7 |
| 15 | Minor | Three-colour coding uses red against ochre (poorly told apart by about 6% of players, and worse under warm fog). The Rooftops' fixed heights don't add up. The visibility budget (≤35 m) contradicts the "read 110 m from the pier" claim. | 1, 5 |

---

## 1. Move envelope: design table vs the code (verified)

I re-derived these from `PA.TUNE` and the player code, not just from the brief.

| Design claim | Code fact | Consequence |
|---|---|---|
| "Sill columns 1.0 m apart (±0.25); anything ≥3.5 m is climbed by holds" | `feasibleWith` (player.js:1063): R = √(0.74²−0.31²)−0.03 = 0.642; it rejects when `hi + 0.2 − R > lo + 0.38`, i.e. **vertical hand gap > 0.822 m** | Sills at 1.0 ± 0.25 need a throw at every move. Rib/rung ladders "0.75–0.9" fail at 0.9. **Fix: global pitch constants `SILL = 0.6–0.75`, `RUNG = 0.6–0.8`**. Keep ≥1.4 only where a dyno is *intended*. |
| Kick lips "2.5–3.4" (`MOVE.kick [2.5,3.25]`) | Standing jump + catch reaches a top **3.15 m** over the feet (3.25 with clicks). The kick needs a head-on hit at >2.8 m/s and a wall at feet+1.95..2.3 (player.js:438–449). Run + kick tops out at **4.0** | Every listed kick (crates 2.75–3.0, transom 3.0, slip cradle 3.0, chapel window 3.0, quarry 3.0, Ways cradles 3.0, Sledge Stair 2–2.5) is **catchable without kicking**. **Fix: `kick` = lip 3.35–3.9 over take-off, with ≥3 m of run-up**, plus a negative driver (a standing W-jump must fail). |
| Slide "underside 1.2–1.4 m, ≤3 m deep" | Crouch height 1.0 and clearance 1.00 measured; crouch-walk at 1.4 m/s works anywhere a slide does | **Slide is never mandatory.** It is a speed option. **Fix:** move Sl out of coverage and signature vectors and call it "speed tech". If you want it forced, put the lintel at 1.1 over a **slab** lane: crouch-walking slips back, and only a slide's momentum carries through (driver needed). |
| Roll as signature | Hard landing at >12.5 m/s (≈3.6 m) means stun only. Death at ≥9.5 m, or ≥13.6 m rolled (verified in `land()`) | Roll is mandatory only for drops of 9.6–13.5 m. The casting pit (4.5 m) and Dock 2 (8 m) are optional. **Fix:** count Ro only where the drop is 10–13 m onto the mandatory line. |
| Lowering as signature | `findLowering` grabs the edge you are crouched on | Lowering is mandatory only if dropping is lethal, or if the target is **under an overhang**. "Lower off the nave end onto the cave ledge" can just be dropped. **Fix:** recess the target ledge ≥0.5 m under the lip, or put it over a ≥10 m void. |
| Wall-jump "lane 2.0–3.5 m" | Proven geometry is the Fells fin crossing: fins 4 m tall, **3.5 m** apart, driven in `t_fells` | Ropewalk Ridge's 2.0–2.5 m corridor has a floor, so you walk it. The 2.5 m net-loft lane is untested and probably turns into a head-on kick (`into ≤ 0.8` in `tryWallrun`). **Fix:** reuse the fin crossing (3.5 m, no floor, or a lethal floor), and force WJ only where the target is on the far wall and higher than a wallrun's +1.36 peak. |
| Wallrun "gap 4.5–6" | Running jump: 3.9 level, 4.3 at −0.5, 4.8 at −1.25, 5.2 at −2.0 | Any gap whose landing is lower than the take-off can be jumped. **Fix:** WR edges must land ≥ take-off height − 0.25, with gap ≥ 4.75 (≥ 5.5 if landing 0.5 lower). |
| Balance (Bl) | No balance mechanic exists; body 0.56 wide | Fine as "precision footing", but not an ability. Keep it out of distinctness scoring. |
| Dyno 1.4–1.8 ("1.9 hard max") | Measured **2.5 m** straight up, 2+2 diagonal | Conservative, which is good. Note the stamina cost (0.04–0.12 per throw) against `regenRest` of only 0.035/s on elbows: T4's 35 m dyno ladder is about 20 throws. |
| Running jump vs LJ 2.75–3.25 | 3.9 level at full speed; distance ≈ v × 0.65 s, so a 3.0 m gap needs ≈4.6 m/s | Good: LJ really does require a run. The "flow rule" (≥2.5 m tops) means about 0.4 s between landing and take-off at full run, which is tight but within the jump buffer of 0.13 s and coyote time of 0.11 s. **It must be driven, not assumed.** |

**Systemic fix (adopt before anything else):** a move tag counts as *mandatory* only if the zone's `checks` contain a **positive driver** (the move succeeds) **and a negative driver** (the next-weaker move fails: a catch instead of a kick, a jump instead of a wallrun, crouch-walking instead of a slide, a drop instead of lowering). `t_haar` already does this for sea walls ("a jump alone falls short"). Validator rules 1/3/6 then read tags emitted by passing negative drivers, not hand-written tags.

---

## 2. Choice quality

### 2.1 Can the player see and tell apart the options?
- **Fish Quay (hub 2).** The design is good: fingerpost, three landmarks, framed thresholds, and the first obstacle within 15–20 m of each lane. But the Bell Tower sits at the cliff foot **57–73 m** from the quay, and the Hoist wheelhouse is on the lip beyond that. Both lie at or past the tile radius (44 m load, 64 m drop), so they pop in. Under the town fog (0.03), transmission at 60 m is about 40%. **Fix:** an **always-loaded "signal layer"** per zone, the generalisation of `region.marks` (region.js:31–46): lamps, smoke and flags, plus a low-poly far silhouette for each landmark via a `markGeo`-style `solids` list. Rule 4 should raycast against exactly these silhouettes, and should fail if a landmark has none.
- **Guardship (hub 1).** This fork is sequential, not three-way: red (wallrun) versus "climb the Guardship", and then left/right on its deck. That's fine, but from L2 the player is choosing between a visible wallrun and a **sill column 1.0 m apart** (issue 2), and there is no hint of what lies behind the climb except distant lamps. **Fix:** put the deck's view into the decision. A low gunport or a cargo-net gap at L2 level should frame the Crane Basin's jib and the Docks' floodlamps, so the player knows what climbing *buys*. Rebuild the gunports at 0.7 m pitch, or replace them with a cargo net (bars at 0.6).
- **Mid-zone side links** (W1 → Ropewalk ridge; the net racks → graveyard; switchback ends → neighbouring benches). These are forks too, but the design gives them no landmark or threshold. **Fix:** each side-edge gets a *threshold object*: a plank laid across, a lit lamp of the destination's colour, and the destination's landmark visible down the link's axis.
- **The Gauge (hub 3).** Clear air with options 60–150 m away. Visibility is genuinely easy here, *provided* the signal layer exists.
- **Tier exits inside the fog** (T1→T2): no landmarks are specified for the up-edges at the 46 m lip. **Fix:** every up-edge ends at a "lip landing" whose landmark (derrick, winding-house chimney, bell frame) belongs to the next zone.

**Colour coding.** `PA.EXIT` already carries several lamp colours (places.js), so tinting is cheap. But red against ochre is a deuteranopia trap, and under warm fog all three drift toward amber. **Fix:** code by *shape first, colour second*: ochre = a rope-wrapped post lantern, red = a ship's riding light on a spar, white = a bell-lantern. The shapes also tell the story (rope / ship / bell), which serves the "no words" rule better than arbitrary guild colours.

### 2.2 Are the choices meaningful?
Partly. On paper, R1/R2/R3 are well separated (L1 distances 9, 6 and 13). In practice the separation is driven by Sl/Ro/Lo/Bl counts, which are mostly not forced (section 1). Recomputing with only the moves that *are* forced, the routes differ mainly in **WR/WJ against F/Cr/Dy**. That is still a real difference, but smaller than claimed.

### 2.3 Dominant route
With one life, and a time that is only shown when you win (`showOver`: time if won, altitude if not), **survival dominates**. The design labels forgiving branches (Graving Docks, Chapel and Cut "safest", Mast Yard "forgiving") and exposed ones (Hoist "most exposed", Cloud Piers "scariest"). A rational player always picks the forgiving one, and on many seeds the white sector is forgiving at every tier. **Fixes:**
1. **No sector may be uniformly safe.** Add a validator rule: along every path, forgiving and exposed zones alternate at least once in each colour.
2. **Make the reward concrete.**
   - Exposed routes save real time: target ≥60–90 s per zone, enforced by a path-length ratio in the generator.
   - Exposed routes also reach the **better viewpoint**, the first sight of the next landmark or the tower.
   - If Q3 (lamps lit on passing) is adopted, exposed routes light more lamps.
   - Safe routes cost time *and* view.
3. Show the **chosen path on the end-screen map** (`mapSvg` is linear today; `HNODES` must become the zone graph). A route is a "trophy", so variety becomes a reason to replay.

---

## 3. Pacing, difficulty curve, one-life harshness

### 3.1 Rough run length (first-time player, no deaths)
| Leg | Estimate |
|---|---|
| Long Line + sea branch | 3–5 min |
| Town zone | 4–6 min |
| T1, T2 (two zones incl. side links) | 8–12 min |
| Haar Lid | 1–2 min |
| T3, T4 | 6–10 min |
| Tower T1–T6 (175 m) | 10–18 min |
| **Total** | **≈ 35–55 min**, against roughly 10–15 today |

### 3.2 Problems
- **Hub placement.** Hubs sit at 3–7 m and 2–4 m (minutes 2 and 4), then at 76 m (minute ~25), then at 125 m. The longest, foggiest, most braided stretch (town lip → T1 → T2 → Lid) has **no rejoin point and no rest**. "Split and rejoin 3–4 times" is met by two rejoins that happen almost together. **Fix:** move the hubs to **Fish Quay (≈4), the Lip Green at 22 m (top of the town cliff, where the town zones meet), the Gauge at 76, and Tower Foot**. Demote the Guardship to an ordinary fork. The rejoins are then spread evenly through the run.
- **The difficulty rule is not a curve.** Rule 8 (never drop by more than 2; T4 ≥ 3) allows a flat line of 3s or a saw-tooth. **Fix:** set target bands per tier, e.g. sea 1–2, town 2–3, T1 2–3, T2 3–4, Lid 2 (tension through blindness, not difficulty), T3 3–4, T4 4, tower 3 → 5. Also require **one rest beat per zone**: a walkable patch ≥4×4 m with a view of the next landmark, placed between ⅓ and ⅔ of the zone.
- **Lethality should fall as run time rises.** At present lethal-on-miss shows up everywhere: the Line, Hoist, Cloud Piers, Eggers' top, and all of the tower. Deaths in the first 90 s are cheap; deaths at minute 45 are rage-quits. **Fix:** a *lethality budget* per tier. After the town, each zone may contain at most **two** lethal edges on its mandatory line, and every other miss lands on a ≤6 m catch bench with a climb-back. This is the Saltpans/Quarry "climb out" idea applied everywhere.
- **Stamina grind.** The tower T4 dyno ladder (≈20 throws over 35 m) and the Hoist and Incline monkey runs are long. Elbow regen is 0.035/s against 0.34/s on the ground. **Fix:** cap any hands-only section at about 12 m of height, or 10 throws, between standable rests.

### 3.3 One life: checkpoint options (pick one; Q4 should be decided now)
1. **Hub braziers (recommended).** Lighting a hub fire (walking through it) records a checkpoint. Death returns you there, and the end screen shows **deaths** next to the time. A run with zero deaths gets the "Onsight" mark. This keeps the game's identity and makes 45 minutes survivable.
2. **The summit fire is the win; the tower is an epilogue.** Reaching Tower Foot finishes the run as today (the `game.js:475` gate is unchanged). The tower is then an optional continuation with its own single checkpoint at its foot. This is also the cheapest option to build.
3. **Two modes.** "Onsight" (one life, today's rules) and "Redpoint" (hub checkpoints). The seed and the geometry are identical.

Option 2 combined with option 1 is the best value: hub checkpoints on the island, and the summit as the guaranteed finish.

---

## 4. Zone distinctness and coverage gaps

### 4.1 Too similar
- **Crane Basin and Graving Docks** share V, C, K, WR, Ba, Bl and D, so they read as two takes on "yard with a wallrun along a hull". **Fix:** give each one *verb*.
  - Crane Basin = **height and exposure on steel**: girder, jib, a 5 m roll drop, bars. Drop its WR.
  - Graving Docks = **down and up**: lower into the dock (forced, with the target under the coping overhang), cross the floor, climb the altars and ribs out. Drop its WR too, so that the trunk's Guardship/Finger route owns WR at sea.
- **The trestle repeats** (Ropewalk Hoist, Incline, Eggers' pegs, Tower T4): underside monkey plus 1.6 m dynos four times. **Fix:**
  - Keep the dyno/bar trestle in **one** island zone, the Incline.
  - Make the Hoist a **pulley-and-counterweight** climb: a stepped weight stack to catch and kick, then the wheelhouse's spokes as bars.
  - Make Eggers' a **traverse** zone: sideways pegs at 1.0–1.2 m lateral, with rests, and pegs that are *only* dyno-able sideways. It then differs from vertical dyno ladders.
- **Straight LJ lines** (Long Line, Finger Heads, Cloud Piers, Last Pier). The echo is lovely at the start and the end, but the **Finger Heads right after the Long Line** gives the red route about 8 identical committed jumps in its first two minutes. **Fix:**
  - Turn the Finger Heads into a **vault-and-drop rhythm**: pier heads at alternating heights, mooring-post vaults, one catch.
  - Make Cloud Piers' line **rise** (each dolphin +0.5, so the jumps become catches).
  - That keeps pure flat LJ lines for the first and last minutes only.
- **Kitchen-sink zones.** Ship-Road (8 mandatory), Bell Gardens (7) and Crane Basin (9) try to do everything, because rule 1 pushes every zone toward full coverage. **Fix:** a **verb budget** per zone: one signature verb on ≥50% of mandatory edges, one secondary, and at most three incidentals. Coverage is a property of the *path*, not of each zone.
- **Rule 6 (neighbour variety)** looks only at the top-2 signature moves, so Long Line followed by Finger Heads (both LJ-heavy core moves) passes. **Fix:** compare full mandatory vectors and require cosine similarity <0.6 between consecutive zones.

### 4.2 Weak or filler
- The six pool stubs and Breakers' Beach. **Cut them from v1's draw pool**, or draw them only once they have a full entry and drivers. The v1 pool becomes 17 zones; with 13–16 used per run, seed variety will be thin. That is acceptable: it is better to show 3 strong options per tier than 4 with one blank.
- **The Scree** bypasses the whole town's choice structure. **Fix:** make it the slow, safe route that arrives at the Lip Green hub *last* (a long walk, with no view of the tower smear), or make it a dead end with a view, per Q9.
- **Haar Lid overlays.** Fixed Rail is distinct. Lamp Posts and Bell Line are the same climb with different dressing. That is fine, but count them as one zone in distinctness.

### 4.3 Coverage gaps (counting only moves that are truly forced, as in section 1)
| Gap | Where |
|---|---|
| **K is mandatory almost nowhere** (every listed lip is ≤3.15) | everywhere: retune per section 1 |
| **Tier 3 has no climbing**: Cloud Piers ✕F and Mast Yard ✕F, and the Watch is a stub | the clear-air tier, the most beautiful one, is a jumping tier. Add a sea-cliff traverse under Cloud Piers' boathouse, or a face climb to the Mast Yard's rack top |
| Sb is forced only on the Ways and Ship-Road, and **built slab does not exist** (slab flags come only from terrain columns) | needs an engine feature, or cut Sb from built pieces |
| Cr appears at sea only via the Breakers' stub | acceptable: the town and T1 cover it |
| WJ is real only where fin-crossing geometry is used (Quarry) | Ridge and Hoist must adopt it (section 1) |

---

## 5. Shipyard: realism versus gameplay

**Does it read as a working yard?** Not on the trunk. The always-taken route is jetty, dolphin, lighter, smack, dolphin, capsized hull, lighter: a line of boats. Cranes, cargo, docks and the inland slip are all in **side** branches. Beside the Line they are 30–60 m away, which is beyond the 44 m tile radius and behind fog (shoals fog 0.034: about 53% transmission at 44 m and about 13% at 110 m). So a red-route player may see almost none of the yard. **Fixes:**
1. **Put industry on the trunk.**
   - Make the lighters *cargo* lighters: stacked crates and hatch covers as the vaults, a cargo net as the optional bar traverse.
   - Add a **sheerlegs hulk** (a floating crane) as one of the trot's hulls. Its A-frame is a visual-only `aframe` prop, which already has a renderer and no emitter; its deck winch is a vault.
2. **Explain the dead-straight line.** It is a **trot mooring**: ships moored bow-to-stern between buoys. Show the mooring chains and hawsers between hulls (visual `bits`), buoys and fenders. Players then read the straightness as seamanship, not level design.
3. **Explain the capsized hull.** A hull capsized in a mooring trot is odd. Make it a **careened hulk** heeled on a mud bank, or a hull hauled down for breaking. The slab flank and keel run stay the same.
4. **Silhouettes in the always-loaded signal layer**: the hammerhead's tower and jib, the gantry, the Guardship's masts (stumps, per the story), and the dock floodlamps.

**Is the long straight line committed and readable?**
- **Committed: yes.** Every gap is lethal, LJ needs a real run (a 3.0 m gap needs ≈4.6 m/s), and the flow rule keeps the speed.
- **Rhythm:** the catch onto the hull (a 1.2–1.7 s pull-over), two vaults and the deckhouse break the flow, so this is a *stop-start* line, not a runway. **Fix:** keep the catch, because it is the line's one breath, but move the hatch-cover vault onto a lighter whose next gap is a *hop*, not an LJ. A vault kills speed (a mantle) right before a committed jump, and that is an unfair trap.
- **Readable: not as claimed.** "The whole sequence can be read from the pier" is false. Geometry exists only within about 44–64 m, and the lamp props are tile-bound too. **Fix:** put the Line's **lamps on every second top in the always-loaded layer**. Lamp glows attenuate gently (`exp(-d·0.012)`, render.js:1156), so a row of glows *can* read at 110 m, and that row *is* the line. Ships appear as you approach; the line of light is the promise.
- **Water death plus a balance run.** The keel is 0.5–1.0 wide, at full run, over slab flanks that slide you into the sea. It is the hardest thing in the first minute. Make it 1.0 wide on every seed for the first 8 m, narrowing to 0.5 only after that.
- **Graving Docks** (issue 3): dock floor −4 means abyss death plus a flooded-looking render. **Fix:** set the dock floor at +0.5 and the copings at 8.5 (the docks are built into a raised quay). Better still, make the Graving Docks *the* inland, landward side of the yard, which also fits "slip No. 1 runs inland". Dock 3 "flooded" can then be a painted water box, not real water. The alternative, a local water mask with per-area `killY`, is a bigger engine change.

---

## 6. Town

- **Building-size variety: good on paper.** The catalogue (cottage, merchant, warehouse, sail loft, net loft, ropewalk, chapel, Bell Tower) covers 3–24 m. **But the Rooftops' listed heights are inconsistent:**
  - the sail loft is at 8.5, then a wallrun lands "to cottage roofs" (≤5.5);
  - then "stepped gable stairs" rise to a ridge from which a 2.0 m drop lands on a 9.25 m balcony, which puts the ridge at ≈11.25, on a cottage.
  - The wallrun also lands about 3 m lower, so a plain running jump (5.2 m at −2) clears the 5 m lane (issue 12).
  - **Fix:** let `plan()` own all the heights, and express the zone as an *ordered list of building types and moves*. Add a building type "tall merchant house 11–12 m with a stepped gable", and make the Coopers' Lane wallrun land **level** on it.
- **Lane lethality.** Roofs at 9–11 m over cobbles sit right on the 9.5 m death line. The whole Rooftops route becomes lethal by accident. **Decide on purpose:** keep the main-line roofs ≤8.5 (falls stun), and let only the Bell Tower be lethal.
- **The Bell Tower climb** (9–15 m of 1.0 m sills) is impossible hand over hand. Use a 0.7 m sill pitch, the belfry as the elbow rest, and **one** deliberate 1.5 m throw near the top for drama.
- **Rooftop route vs the alternatives.**
  - The Ropewalk ridge run (80–120 m sprint) and Chapel and Cut (slow, enclosed) are genuinely different from the rooftops. That is the best fork in the design.
  - The Hoist trestle duplicates the Incline (section 4).
  - **Sizing:** a 100 m ropewalk plus a chapel spur widens the town from ±34 to about ±60 m. Check `room` (26–90) and the scree ramps on the perpendicular shores. The ropewalk may have to run *along s*, which is fine and makes it the Fish Quay's long vista.
- **Signposting without text.** The fingerpost, landmarks and framed thresholds are right. Add:
  1. **Wear:** a worn, paler stone path (tone shift, cheap) along each mandatory line for its first 15 m.
  2. **Lamp shapes** (section 2.1).
  3. Mid-route **intermediate destinations with a lamp**: the sail loft's hoist door, the net-loft gallery, the chapel tower. Each should be visible from the square, so the player sees two hops ahead and not only the end.
  4. "Ladders lashed to gables, pointing up" as mandatory-line markers. They are also the story motif.

---

## 7. Buildability in this engine (what fails first, what to cut)

| Risk | Likelihood / cost | Recommendation |
|---|---|---|
| **Far visibility** (signal layer plus far silhouettes for about 20 landmarks and the tower) | Certain to be needed; moderate cost (`markGeo` and `region.marks` exist) | Build this **first**. Rule 4 depends on it. |
| **Flank fields / overhang on the Haar** | They don't exist. Turning `fields` on changes `heightG` and moves every course, mark and test seed | **Build Saltpans and Quarry as pieces** (pans as stone cells, fins as `Harbour.wallrun`-style walls). Replace the "needs flank" constraints with "needs a bench ≥30 m wide". Build Eggers' overhang as a stepped stone piece leaning out 0.25 per metre. |
| **Linear assumptions** (`placeAt` bands, `HNODES` chain, `route()` polyline used by courses/cairns/scenes, 5 waymarks, bearing-based rock palette) | Certain breakage | Decide explicitly: (a) the zone graph's **main path becomes `route()`**; (b) **courses, cairns and waymarks are suppressed inside zone areas** (the design never says what happens to the 5 marks; make the hubs the marks); (c) `placeAt` returns a zone id, with look/sound mapped from the zone kind; (d) use the bearing palette slots *as* sector tint, which comes almost free. |
| **Tower voxel cost** | High. Ruin boxes extend each column's y-range, so 125→300 m is about 700 layers × 1024 columns per tile, with `roAt` scanning every cell. The tower's tiles all load together (horizontal radius) while the player is on T4 | Build the tower (and the drift pieces) mostly from **`extras` AABBs** (wood/beam/post boxes, which collide and give ledges) rather than voxel cells. Use voxels only for the floors that need weathered faces. Add `yield`s per piece. Measure with `t_chain END=1`. |
| **Synchronous construction** | Harbour pieces (71–80) take 0.4–0.6 s today; a full graph is about 4× that | Construct zones **lazily per tier** (on approach, deterministic `hashInt(seed, zoneKind*977+tier)` streams, never the shared `seq` counter). |
| **Built slab** (the Ways, capsized flanks, salt stair, drag chute) | A new flag path: slab is only set from terrain SLB columns | Add `slab:[nx,nz]` to Draft cells, or cut Sb from built pieces and let the Ways be a dressed-stone face. |
| **Diagonal trestles/booms** (Hoist 50°, Incline 35–45°, jibs) | AABB only; they become staircases of boxes | Fine for bars. Draw the diagonal visually with `bits`/`aframe` and keep collision as steps. |
| **Spatial audio** (bell line, tower bell "from above") | Only `StereoPanner` exists | Use pan + distance gain, and **always pair sound with a lamp**. Don't make sound the only guide (front/back is ambiguous, and it excludes deaf players). |
| **Validator plus driven tests on ≥20 seeds** | `t_haar` is already 47 s for 2 seeds; drivers per edge × 15 zones × 20 seeds would take tens of minutes | Run the abstract graph validator on 500 seeds (cheap), and driven edge checks on 3 seeds plus the canonical graph. |
| **Canonical fallback graph** | It includes Saltpans/Quarry/Eggers', so it is invalid on the Haar as written | Re-derive it from zones with no terrain constraints. |

**Cut or simplify first, in order:**
1. The six stub zones and Breakers'.
2. Tower T5's scale-shifted and turned houses (keep same-scale houses and yard pieces).
3. The inside-the-bell climb: holds are *top* edges only, and the inside of a narrowing bell has none. Climb its stepped shoulder outside instead.
4. The Hoist trestle (reuse the Incline).
5. The high-haze band (replace with section-wise silhouette reveal only).
6. The Kiln/Watch/Sledge variety.

---

## 8. The tower

- **The normal-to-dreamlike escalation breaks at the start.** "The Cradle" (a keel on end), "Hull Storeys" (overhanging rotated hulls) and "Dock Stood on End" are already impossible objects. The user asked for the first floors to be *normal*. **Fix:**
  - **T1–T2 = a real masonry tower** of the quarried blocks (the mason's marks seen in the Quarry; the story already says the blocks match), 14 m square. It has an external stair, windows at a 0.7 pitch, a bell chamber, and a timber crane hoisting ship timber at its top.
  - **T3 = the first wrongness**, the dock stood on end, framed as *construction*: scaffold, a ship's hull used as a roof.
  - **T4 onward** float as designed.
  - The mast-pulled-apart sequence (0.5, then 1.0, then 1.5 m gaps) is the best single idea in the tower. Keep it, but shorten it to about 20 m, or about 10 throws (stamina; section 3).
- **Euclidean: yes** throughout. Scaled and rotated houses are fine, if they are kept.
- **Reveal by altitude: partly feasible.**
  - *Pier smear on the lid's underside:* the pier is about 400 m from the summit and shoals fog gives fogT ≈ 8 there, so it is invisible. **Fix:** add a brightening term to `paHaar` for the summit's xz, applied **after** fog, and promise it only from the town square upward.
  - *Break-through reveal at 74–76 m:* feasible with a far silhouette, as for waymarks. Frame it: the Lid's exit should face the summit.
  - *High-haze base = y+70:* at T4 (125 m) the base is 195, so the Last Pier (300) is **never** glimpsed before the tower, contradicting the reveal table. **Fix:** either `base = y + 70 + 0.6·max(0, y−76)`, which reaches 254+ at 125, or use per-section silhouette fade-ins (cheaper, and no new cloud slab).
  - *Rising cloud sea on the tower:* animate **only the render uniforms**. `T.cloud` feeds the music's "above" switch (`game.js:790`) and the look options, so moving it would flip the score back to minor.
  - *Streaming:* the tower's tiles are horizontally within 44 m of Tower Foot, so they are loaded before the climb starts. The cost is the problem (section 7), not pop-in.
- **Win condition.** The win gate is the summit beacon (`game.js:475`). Moving it to the Last Pier makes the tower mandatory at one life. See section 3.3: keep the summit as the guaranteed finish.

---

## 9. Checklist of concrete changes to fold into v2

1. Fix the move table: SILL/RUNG ≤0.75; kick 3.35–3.9; WR landings level, gap ≥4.75; WJ = fin crossing at 3.5; Sl, Ro and Lo forced only by the stated geometry.
2. Mandatory tags come from passing **positive and negative drivers**.
3. Add an always-loaded **signal layer** plus far silhouettes, and point rule 4 at them.
4. Hubs at Fish Quay, Lip Green (22 m), Gauge, Tower Foot; hub braziers are checkpoints; the summit is the guaranteed finish.
5. A lethality budget after the town (≤2 lethal edges per zone); one rest beat per zone; a per-tier difficulty band.
6. A verb budget per zone; neighbour variety on full vectors; no uniformly safe sector.
7. Cut the stubs; one trestle zone; Finger Heads as a vault/drop rhythm.
8. Graving Docks floor ≥ +0.5; build Saltpans/Quarry/Eggers' as pieces.
9. Put industry on the trunk (cargo lighters, sheerlegs hulk, trot moorings); the Line's lamps go in the always-loaded layer.
10. Tower T1–T2 as real masonry; build from extras; a shorter dyno mast; fix the haze formula; render-only cloud rise.
