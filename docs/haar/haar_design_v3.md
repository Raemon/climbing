# The Haar, redesigned: final level design (v3)

*Scope: the default island only (`terrain_d.js`, `harbour.js`, plus new zone, era, tower, water and landmark code). The Fells are unchanged.*
*Status: final design before implementation. No source has been changed. This document stands alone and replaces v1 and v2.*
*Inputs: `haar_design_v2.md`, `review_playability_v1.md`, `haar_tech_brief.md`, and the current `src/` (line numbers are for HEAD of `claude/world-three-redesign-n3vk30`).*

---

## 0. Decisions

### 0.1 Binding decisions

| # | Decision | Consequence in v3 |
|---|---|---|
| D1 | **One era per run.** The seed rolls the era together with the layout. The whole island is in that era for the run, and the title screen shows which era it is. | Every place (shipyard, town districts, hill zones, hubs, tower) has a **variant per era**: the same place with the same role in the web, but different geometry, objects, materials and props. The story is told **across runs**, as the player recognises the same places, rocks, bell and ship in different times (§5). |
| D2 | **Shared zone skeletons.** Ability demands hold in every era-variant. | Each place is a **skeleton** (the traversal contract: gaps, lips, wallrun faces, hold ladders, crux, catches, exits). Each era **dresses** it and adds a few era-specific obstacles (§8). Moves are proven once per skeleton; dressings are checked for collision equivalence (§1, §13). |
| D3 | **Five eras:** Wild, Timber, Sail, Iron, Ruin. | Build order and cuts are in §5.6 and §13: Sail, Iron, Ruin first (the minimum shippable set), then Wild, then Timber. |
| D4 | **Water is swimmable and cold.** Falling into the sea is not instant death: you swim, cold builds, and you die if you stay in too long. | New `swim` mode and a cold meter (§2). Every water area you can fall into has an exit within swim range, in every era. The shipyard's jump chains become longer and riskier. |
| D5 | **One life.** No checkpoints, no resume, no save. v2's lamp stations and Onsight/Redpoint grading are removed. | Hubs are rest beats and rejoin points only. The lethality rules (§3) make most misses cost time; death comes mainly from big committed falls. |
| D6 | **Signposting by far landmarks.** Each fork option is announced by a distinct landmark visible from the fork. No coloured route lamps, flags or text. | An always-loaded far landmark layer with fog relief and a per-tile handoff (§6). Distinctness must hold in every era. |
| D7 | **The tower is the finale.** The run ends at the top of the tower. Its lower floors are an ordinary structure of the run's era; it then becomes gradually more dreamlike, ending as floating pieces. Euclidean throughout. | A tower skeleton with five era variants; the win gate moves to its top (§10). |
| D8 | **Kept:** the seed picks which places appear and how they connect (a braided web that splits and rejoins 4 times); the run is much longer than today; each era brings its own materials; delivery is one big PR. | §4, §7, §11, §13. |

### 0.2 Review issues: status in v2 and resolution in v3

| # | Review issue (sev) | Fixed in v2? | v3 resolution |
|---|---|---|---|
| 1 | Nothing past about 44 m is drawn (Crit) | No | §6: a concrete landmark layer (data, drawing, fog relief, LOD handoff, tests) |
| 2 | Hold pitch over 0.82 can't be climbed hand over hand (Crit) | Mostly | One constant `PITCH = 0.7` (0.6–0.8) for every sill, rung, peg, cleat, putlog and hold ladder, in every era. Wider spacing is a deliberate, tagged dyno (§1) |
| 3 | Dock floors below `killY` (Crit) | No | Floors below 0 are swimmable water with exits; dry floors are ≥ +0.5 (§2.3, W4) |
| 4 | Zones depend on terrain the Haar lacks (Crit) | No | Every skeleton is built from pieces on a plain bench (G11). `terrain_c.js` is untouched |
| 5 | The coverage matrix counts unforced moves (Major) | Partly | A tag counts only when a negative driver proves the weaker move fails (§1). Tags are per skeleton, so they hold in all eras |
| 6 | One life, no rest plan (Major) | Replaced by checkpoints, which D5 forbids | Lethality rules L1–L7 and the per-skeleton audit (§3, §9.2) |
| 7 | The safe option dominates (Major) | No | One crux per zone; ≥1 lethal crux per hub segment on every path; risky options save ≥45 s (G12) |
| 8 | The tower's "normal" floors are surreal (Major) | No | F1 is an ordinary structure in every era (§10) |
| 9 | Stub zones are drawable (Major) | No | Stubs are cut. Every place has a full skeleton and five variants |
| 10 | Repetition (Mod) | Partly | One trestle-and-dyno skeleton (the Incline). The Finger Heads are a vault-and-drop rhythm, the Cloud Piers a rising line. Flat LJ lines appear only at the start and the end |
| 11 | No industry on the trunk (Mod) | Partly | The Long Line's Iron variant is a working trot mooring; every era shows its working life on the trunk |
| 12 | Wallrun gaps can be jumped (Mod) | No | WR 5.0–5.5 with a level landing |
| 13 | Engine cost (Mod) | Yes | Kept: TowerStreamer, lazy zone building, one era palette per run (simpler than v2's 24-slot zone map) |
| 14 | Reveal numbers; audio-only guidance (Mod) | No | No sound-only guidance; the tower is revealed by the landmark layer |
| 15 | Colour coding; Rooftops heights (Minor) | Mostly | No route colours. `plan()` owns heights |

---

## 1. Move budget and proof rule

Engine facts from `PA.TUNE` (`player.js:9-58`) and the brief's measurements (§2):
- gravity 22, run 6.2 m/s, running jump 3.9 m level;
- catch top 3.15 m (3.25 with clicks), run + kick top 4.0 m;
- hand-over-hand ≤0.82 m;
- wallrun max gap 10.5 m;
- stun on falls >3.6 m, death ≥9.5 m (≥14 m with a roll).

**Proof rule.**
- A move tag counts toward coverage, distinctness or neighbour variety **only if the skeleton emits a check whose positive driver passes and whose negative driver fails**. The negative driver is the next-weaker move.
- Tags belong to the **skeleton** and must hold in every era. A tag that only one era's dressing provides (pegs as bars, an optional swim) is ○ only and never counts.

| Move | Mandatory geometry | Positive driver | Negative driver (must fail) |
|---|---|---|---|
| **H** hop | gap 1.5–2.5, rise −1.25…+0.5 | running jump lands | standing jump (1.3 m) |
| **LJ** long jump | gap 2.9–3.25 level (to 3.5 with a ≥1 m drop); ≥4 m run-up, or the flow rule (the landing top before it is ≥2.5 m long) | full-run jump lands | the same jump at 4.2 m/s falls short |
| **V** vault | wall 0.75–1.25 with a top ≥0.5 deep behind | run with W held passes | walking is blocked |
| **C** catch | lip 1.75–3.0 over the take-off | jump with W held ends on top | the same jump with grabs disabled does not |
| **K** kick | lip **3.4–3.9** over the take-off; wall from feet +1.95 to the lip; ≥3 m run-up | run + jump + kick + catch | run + jump + catch with the kick disabled (reach ≤3.25) |
| **WR** wallrun | gap **5.0–5.5**, landing level ±0.25 (or 5.5–6.0 landing ≤0.5 lower). Wall 2.5–3.5 over the deck, from 4 m before the gap to 3 m past it, ≤0.85 m off the line | run + jump 0.3–0.5 m off the wall | run + jump 1.6 m off the wall falls short |
| **WJ** wall-jump | two fins **3.5 apart**; no standable floor within 4 m below; target ledge on the far fin ≥1.5 above the take-off | wallrun, jump off, catch | wallrun without the jump; a jump without the wallrun |
| **F** face | hold ladder at `PITCH` 0.6–0.8 vertical, columns 0.75–1.0 apart. Top ≥4.25 over the standable base. Elbow rest every ≤6 m | climb hand over hand | run + kick + catch from the base does not reach the top |
| **Ba** bar | thin bars or rungs at `PITCH` (or 0.6–0.9 monkey) for ≥3 m, with no foot route between the ends | hang and traverse | `reach.js` finds no foot path between the ends |
| **Cr** crawl | clearance 1.0–1.25 for ≥1.5 m | crouch-walk passes | a standing body is blocked, and `reach.js` finds no bypass |
| **Dy** dyno | hold gap 1.2–1.8 vertical (2.0–2.8 sideways); ≤10 throws between standable rests | the throw catches | static hand-over-hand fails, and no foothold bridges the gap |
| **Lo** lowering | target ledge **recessed ≥0.5 under the lip**, ≤1.0 below the hang, over a drop ≥4 m | crouch, take the edge, drop onto the ledge | walking off misses the ledge and lands on the catch below |
| **Ro** roll-drop | drop 10–13 m onto open ground | the rolled landing survives | the unrolled landing kills (always a lethal crux) |
| **Sb** slab | a built slab face (new cell flag, §11.4) with holds | climb, smearing | standing on the slab tops slides off |
| **Sw** swim | water crossing of 5–8 m, entry to exit, with no wall to run | swim driver reaches the exit with `cold < 0.6` | a running jump across falls in |

- **Core set** (every source-to-Tower-Foot path, tower excluded): **H, LJ, V, C, K, WR, F, Ba, Cr.**
- **Signature set:** **WJ, Dy, Lo, Ro, Sb, Sw.**
- **Not counted:**
  - Slide is speed tech: crouch-walking passes wherever a slide does.
  - Balance has no mechanic, so it is only a descriptor.
  - Elbow rests are a rule (every ≤6 m of hands-only climbing).
  - Drop is folded into H.
- **Stamina cap:** no hands-only section is taller than 12 m or longer than 10 throws between standable rests.

**Collision equivalence (the skeleton contract).**
- A skeleton emits **move sites**: for each edge, the exact boxes of the faces where the move happens (take-off top, lip, wall face, hold ladder, bars, hole), plus a **keep-out volume** (the swept body path from take-off to landing, +2 m up, ±1 m to the side).
- An era dressing:
  - **must** produce exactly the move-site boxes (any material, any visual object around them);
  - **may not** add solid boxes inside a keep-out volume;
  - may add era obstacles only on ○ side lines, or as replacements that carry the same tag and pass the same drivers.
- `t_zones` drives the skeleton once per place. It then checks every era's collision inside the move sites and keep-outs against the skeleton's: a box-set hash after snapping to the 0.25 grid.

---

## 2. Water and swimming

### 2.1 What happens today (verified)

- `region.js:22` sets `waterY = 0` and `world.killY = waterY − 1.3` (`updateKill`, `region.js:182`).
- `player.js:177`: at the end of each tick, `pos.y < world.killY` gives `die('abyss')`. `tickDead` (`player.js:486`) keeps an abyss body moving on its velocity.
- `game.js:495` and `:760`: an abyss death has no shake and fades to `look.abyss × 0.5`. `audio.js:398-399` and `:993` play it.
- The sea is a visual 5000 m plane (`render.js:382`, `setWater` `:665`, `game.js:103`) with no collision and no physics. Any floor below −1.3 is lethal. The Fells share the rule.

### 2.2 Design

- **Falling in.**
  - Entry up to 24.5 m/s (a fall of up to about 14 m) is survivable. Above 12.5 m/s (a fall over 3.6 m) you are stunned for 0.6 s.
  - At ≥24.5 m/s the cause is `'fall'`.
  - A soft entry needs **depth ≥3.0 m** (floor ≤ −3.0; W3).
- **Swimming.**
  - Feet float at `waterY − 1.3`, so the eye is 0.32 m above the surface.
  - Speed is 1.6 m/s, or 2.2 m/s with Shift (costs stamina 0.05/s; not available below 0.15). Acceleration is 4 m/s².
  - No jumping, diving or crouching. No stamina regeneration in water.
- **Cold.**
  - `cold += dt / 10` while immersed (swimming, or feet below `waterY − 0.8`). You die at 1: **10 s** of continuous immersion.
  - Out of the water it decays at 0.1/s, so two dunks close together are dangerous.
  - **Effects ramp from 3 s:** `k = smoothstep(0.3, 1.0, cold)`.

  | k | Look | Feel | Sound |
  |---|---|---|---|
  | 0 → 0.4 (3–5 s) | saturation −35%, a blue grade, frost creeping from the corners | camera shiver 0.15° → 0.5° at 8–13 Hz | world low-passed 8 → 3 kHz; breath |
  | 0.4 → 0.8 (5–8.6 s) | saturation −70%, frost over the outer 35% of the frame | shiver 1.0°, FOV −3°, swim ×0.8 | heartbeat (the existing `pulse`); 1.5 kHz |
  | 0.8 → 1 (8.6–10 s) | saturation −85%, frost to 45% of the radius | shiver 1.5°, swim ×0.6, grip strain ×1.5 | breath falters |
  | death `'cold'` | fade to frost white `[0.86, 0.92, 0.97]` over 1.5 s; the body sinks at 0.4 m/s | — | sea swells, then silence |

  The shiver and the grade persist on land while cold decays.
- **Underwater moments.** After an entry the eye may dip for 0.3–0.8 s. While `eye.y < waterY` the frame tints toward the water colour (0.55) and sound is muffled.
- **Exit roles.** The skeleton places the role; each era supplies the object:

  | Role | Contract | W | T | S | I | R |
  |---|---|---|---|---|---|---|
  | **Ladder** | holds or rungs at `PITCH` 0.7 from `waterY − 0.3` (next +0.4) up to ≤0.7 under the lip; stand-off 0.15 | a crack with jug holds | a timber ladder lashed to piles | an iron ladder in granite | welded hull rungs, fender ladders | rusted rungs (spacing kept ≤0.8) |
  | **Slipway** | stepped ramp, 3–4 m wide, risers 0.25 every 0.5–1.0 m, from −2.0 to the deck (never slab) | a shingle beach in rock steps | a log-paved boat landing | a granite slipway | a concrete slip with rails | a silted slip |
  | **Haul-out** | a top at `waterY + 0.5…0.75`, ≥3 × 2 m | a flat seal rock | a log boom raft | a mooring pontoon | a steel pontoon | a half-sunk lighter |

  - Reaching a hold from the water: the shoulder is at `waterY + 0.12` and `freeReach` 0.82 reaches +0.94.
  - Haul-out: face the edge within 0.6 m with W or Space for a 0.9 s mantle.
  - Slipway: swim until the floor rises above −1.3, then wade (walk ×0.55, no run).
- **What a miss costs.** Every exit leads back to the mandatory line at or before the start of the chain you fell from: typically 20–60 s, a tense swim, and some cold carried forward.

### 2.3 Water rules (per seed, per era, on built geometry)

- **W1 Swim fields.** Water is swimmable inside `T.swimField(x, z)`: the shipyard and town frame areas over water (s −240…+10, |t| <95), each zone's water features and the scree shores, all with a 20 m margin. Outside it, feet below `waterY − 1.3` still mean `die('abyss')`. That open water is unreachable from every mandatory line (checked).
- **W2 Exit range.** The **fall footprint** is water within 6 m of a mandatory edge or within 3 m of any standable top in a swim field. From every footprint cell an exit is ≤10 m of swim path away (about 6 s, leaving about 4 s to climb). Flood fill on a 1 m grid of water cells, blocked by boxes between `waterY − 1.3` and `+0.3`.
- **W3 Depth.** Under any edge whose fall is over 3.6 m, the floor is ≤ −3.0. Floors between −3.0 and −1.3 appear only within 4 m of a slipway.
- **W4 No dry floors below water.** Every intended floor is ≥ +0.5. Anything lower is water and obeys W2 and W3.
- **W5 Mandatory swims** (Sw) are 5–8 m entry to exit, at most one per zone.

### 2.4 How the shipyard uses it

- The sea tier has no lethal edges over water below 14 m. Its chains are longer and more committed than a one-life game could otherwise afford:
  - the Long Line is three chains of 4–6 jumps;
  - the Spit has a mandatory swim and a wall-jump lane with water for a floor;
  - the Crane Basin's boom is the one place where water kills (entry from 16 m).
- A miss costs a swim, a ladder and the chain. A second miss soon after can kill through cold. This holds in every era: the Wild's reef is as committed as the Iron yard's trot.

### 2.5 Code changes

| File | Change |
|---|---|
| `player.js` | **TUNE:** `swimSpeed 1.6, swimSprint 2.2, swimAccel 4, swimSprintCost 0.05, floatFeet −1.3, swimEnter −0.9, coldTime 10, coldFx 0.3, coldWarm 0.1, haulTop [−0.1, 0.8], haulReach 0.6, haulDur 0.9, safeEntryDepth 3.0, wadeSpeed 0.55`. **`tick`:** replace line 177 with: `const w = this.world.water; if (w && this.pos.y < w.y + T.swimEnter && w.field(this.pos.x, this.pos.z)) { if (this.mode === 'loco') this.enterSwim(); } else if (this.pos.y < this.world.killY) this.die('abyss');`. Then accrue or decay `this.cold`; `die('cold')` at 1. **`enterSwim()`:** impact = −vel.y; die('fall') at ≥ `deathVRoll`; stun above `hardV`; `vel.y ×0.25` (max −4); mode `'swim'`; emit `splash`. **`tickSwim(dt, inp)`:** planar velocity toward input at swim speed (×(1 − 0.4·k)); vertical spring to `w.y + floatFeet` (ω 4, ζ 0.7) with a 0.05 m bob. If the floor top under the body is > `w.y − 1.3`, switch to loco (wading). Haul-out through a variant of `findVault` (`player.js:670`) with `haulTop` relative to `w.y`. `updateArming`/`findGrip` run unchanged, so a grip enters hang. Letting go over water re-enters swim through the tick check. Wading caps speed at `walkSpeed × wadeSpeed`, no run. `tickDead`: a cold death sinks at 0.4 m/s. `updateStamina`: no regeneration in swim. Expose `cold`, `inWater`, `eyeUnder`. |
| `world.js` | `this.water = null` (the Fells keep null). |
| `region.js` | `this.world.water = T.swim ? { y: this.waterY, field: (x, z) => T.swimField(x, z) } : null`. `killY` unchanged (it now applies outside swim fields). `updateKill()` also updates `water.y`. |
| `terrain_d.js` | `swim = true`; `swimField()` from zone water rects; `exits[]` for tests and hints. |
| `game.js` | `fx.shiver` from cold, added beside `shk` (`game.js:706`); frame state `cold`, `under`; the `'cold'` death fade beside the abyss branch (`:760`); no shake for cold; splash and haul events to `snd.event`; hint glyph `'haul'` near exits while swimming. |
| `render.js` | Post uniforms `uCold`, `uUnder`, `uFrostCol`. At `:544` saturation ×`(1 − 0.85·uCold)`. After the vignette (`:583`): `fr = smoothstep(0.55 − 0.3·uCold, 0.9 − 0.2·uCold, r2 + 0.12·sn2(pxs·0.02))·uCold; col = mix(col, uFrostCol, fr·0.75); col *= mix(vec3(1), vec3(0.86, 0.93, 1.06), uCold);`. `uUnder` mixes toward `look.waterCol` by 0.55. |
| `audio.js` | `st.inWater` gives a master low-pass (cutoff from cold); a splash from the `water`/`sea` beds; a cold death branch beside `'abyss'` (`:993`). |
| `places.js` | `look.frost` (default `#dbe8f2`) and `look.waterCol` per era. |
| `zones.js` | Exit roles `ladder()`, `slipway()`, `haulout()` with an era object per role; emitted into `T.exits`. |

---

## 3. One life: lethality rules

The run is about 70–95 minutes with one life and no save.

> **Inside a zone a miss costs time. Death comes from big committed falls, and you can see them coming.**

These rules are properties of the skeleton, so they hold in every era.

- **L1 One crux per zone.** Every skeleton has exactly one crux, either:
  - **lethal (L)**: a committed move over a lethal fall (≥9.5 m to ground, ≥14 m into water, or a roll-drop); or
  - **punishing (P)**: a miss costs ≥30 s (a swim, a pit, a lower bench).

  A skeleton has **at most one lethal edge** on its mandatory line, and the crux is it.
- **L2 Every other miss is caught.**
  - The catch is a bench, floor, roof, pit or swim-field water: ground ≤6 m below (stun above 3.6 m, never death), water ≤14 m below and satisfying W2/W3.
  - A way back of difficulty ≤ the zone's rejoins **at or before** the failed edge. Typical cost is 10–60 s.
- **L3 Exit risers.** A 9.5–12 m stretch-cliff exit is lethal in its top half. Either it **is** the crux, or it carries a catch ledge ≥1.5 m deep at ≤6 m.
- **L4 Visible stakes.** A lethal edge shows its drop from the take-off. No hidden deaths or blind lethal landings; nothing lethal in the lid.
- **L5 No death near a rest.** No lethal edge within 60 s (estimated) or 20 m after a hub, nor in the first 90 s after Pier Head.
- **L6 Rest beats.** A walkable patch ≥4 × 4 m between ⅓ and ⅔ of each zone, with a view of the next landmark. Hubs are ≥6 × 6 m with nothing lethal within 3 m.
- **L7 Segment budgets.** Lethal cruxes per hub segment: sea 0–1; Quay→Fold ≤2; Fold→Gauge ≤2; Gauge→Tower Foot ≤3. Tower: 0 in F1, then one per section (two in F5).

**G12 No safe route** (validated):
- every zone's crux is L or P;
- on every path, **each hub segment after the Fish Quay contains ≥1 lethal crux**;
- at every fork, an option whose crux is P is **≥45 s slower** (estimated) than the fastest option with an L crux.

The end card shows the time, so risk buys something.

---

## 4. Shape of the island and the run

### 4.1 Altitude plan (TerrainD only; its own `TIERS` and `zoneBand`; the same in every era)

| Tier | Altitude | Top riser | Notes |
|---|---|---|---|
| Sea | −8 … 14 | — | Start pier at s ≈ −230. Shore room 90–150 m |
| Town | 0 … 34 | Town Step 9–10 (upper bench 14–18), Town Cliff 12–14 to the lip at 32–36 | |
| T1 | 34 → 62 | 9.5–12 | **H2 The Fold** at 62 |
| T2 | 62 → 90 | 9.5–12 | |
| T3 | 90 → 116 | 9.5–12 | Cloud lid 104–116 (about 0.58 of the summit) |
| T4 | 118 → 146 | 9.5–12 | **H3 The Gauge** at 118 |
| T5 | 146 → 174 | 9.5–12 | |
| T6 | 174 → 200 | — | **H4 Tower Foot** at 200 (pad r 9) |
| Tower | 200 → about 420 | — | §10 |

- The island radius is about 500 m; the summit target is 195–205.
- Ordinary risers are 6–8.5 m and bands 9.5–13 m (proven climbable).
- **No flank fields.** Every pillar, fin, overhang and crest is a built piece on a bench (G11).
- **The rock never changes with the era**, so the island's shape is the constant a player learns across runs.

### 4.2 Hubs: split and rejoin 4 times

| Split at | Options | Rejoin at |
|---|---|---|
| **The Guard** (fork node at the end of the Long Line) | Finger Heads + 2 of {Crane Basin, Graving Docks, The Spit} | **H1 Fish Quay** (2–4 m) |
| **H1 Fish Quay** | Rooftops, Ropewalk & Hoist, Chapel & Cut (+ the Scree) | **H2 The Fold** (62) |
| **H2 The Fold** | Gardens, The Rifts, The Incline | **H3 The Gauge** (118) |
| **H3 The Gauge** | the Great Tree + 2 of {Organ, Cloud Piers, Mast Yard} | **H4 Tower Foot** (200) |

Within a segment the lanes cross-link (side-edges) and branch at tier boundaries (up-edges), so each segment is a braid.

**Hubs are rest beats only.** Each is ≥6 × 6 m, with a seat at elbow height, ground-rate stamina regeneration, the music falling back to its held chord, and the fork's landmarks in view. The **tended lamp** burns at every hub, in every era, the Wild included. It is the same lamp everywhere and is never explained. It is a story object, not a route signal, and it saves nothing.

### 4.3 Pacing (competent first run, no falls)

| Segment | Altitude | Mandatory path | Time |
|---|---|---|---|
| Pier Head → Long Line → the Guard | 2–7 | about 220 m | 4–6 min |
| Sea zone → Fish Quay | 0–14 | 90–120 m | 4–6 |
| Town zone (two cliffs) | 0–34 | 180–260 m | 8–12 |
| T1 zone → The Fold | 34–62 | 120–180 m | 6–9 |
| T2, T3, lid → The Gauge | 62–118 | 200–280 m | 12–16 |
| T4–T6 → Tower Foot | 118–200 | 260–340 m | 14–18 |
| Tower F1–F4 | 200–305 | about 160 m | 9–12 |
| Tower F5–F7 | 305–420 | about 230 m | 9–13 |
| **Total** | | **about 1.5–1.9 km** | **about 70–95 min** (today about 10–15) |

Caught falls cost 10–60 s each, so a typical run with 10–20 of them adds 5–12 minutes.

### 4.4 Difficulty bands (1–5, from skeleton parameters; era-invariant)

Sea 1–2 · Town 2–3 · T1 2–3 · T2 3–4 · Lid 2 · T3 3–4 · T4–T6 4 · Tower 2 (F1) → 5 (F7).

Along a path, difficulty never drops by more than 1 between consecutive zones, except into a hub.

---

## 5. Eras: one per run

### 5.1 Rolling the era and showing it

- `eras.js` holds `PA.ERAS = [{id: 'W', name: 'Before', built}, {id: 'T', name: 'First Fires', built}, {id: 'S', name: 'Saltgrave', built}, {id: 'I', name: 'The Yard', built}, {id: 'R', name: 'After', built}]`.
- `PA.eraOf(seed) = built[hashInt(seed, 0xE7A5) % built.length]`. It draws from its own stream, so the layout draw (§7.3) is identical whatever the era. **A layout is valid in every era by construction**, because tags and lethality live in the skeletons.
- **TerrainD.** `this.era = opts.era || PA.eraOf(seed)`. `Region(seed, kind, opts)` passes `opts.era` through (for tests and `PA.debug.era(id)`).
- **Title screen.**
  - `shell.html` gains `<span id="title-era"></span>` under the `<h1>` in `#s-title`, beside `#title-cue`.
  - `game.js` pre-rolls the next run's seed when it builds `this.run` (`game.js:86`). When the world is the Haar, it shows `The Haar · <era name>` there (for example "The Haar · The Yard"). The Fells show nothing.
  - The end card and the map title repeat the era.
  - Each new attempt rolls a new seed, and so possibly a new era.
- **Weights:** equal over built eras. The meta record keeps a per-era count of runs and summits (`this.meta`), so the player can see which times they have climbed.

### 5.2 The five eras and their mood (whole island)

| Era | The island's moment | Light and sky | Fog / haze | Sound bed | Life | Lights (what glows) |
|---|---|---|---|---|---|---|
| **W Before** | Before people: basalt, pine forest, seabird cliffs, the Great Tree alive. Nothing made, except the tended lamps. | dawn, low cool sun | fog ×0.85, green-grey haze | wind, surf, seabirds; no horn | seabirds, seals, thrift | none (the tended lamps aside) |
| **T First Fires** | The first settlers: turf houses, a stave chapel, boats on the beach, the Bell cast, the Great Tree felled for the Ship's keel. | evening, warm low sun | fog ×1.0, warm grey, smoke wisps | fire crackle, adze knocks, gulls | gulls, sheep | open fire, flickering |
| **S Saltgrave** | The stone town at its height: sailing ships, the Bell Tower, the quarry, the ropewalk, the lighthouse. | morning haar (today's look) | today's | bell, gulls, horn, rigging creak | gulls | oil lamps |
| **I The Yard** | The shipyard's industrial prime: steel hulls, cranes, rails, brick, glass. Late in it, everything points uphill. | overcast noon | fog ×1.1, brown-grey, soot motes | foghorn, distant hammering, steam | few gulls | arc lamps (cool white), red riding lights |
| **R After** | After the launch: everyone gone upward. Rust, ivy, fireweed, saplings, doors open, tables set. | late afternoon, pale | fog ×0.95, blue-grey | wind, creak, gulls; the Bell once, far off | crows, gulls | only the tended lamps |

Each era is a full look set in `places.js`: `h_<era>_<band>` for the bands shoals, harbour, hollows, shrouds, crest, heights and summit (35 looks, generated from `haze()` defaults plus era modifiers). There is also an era audio bed (from existing samples first; §13 P5) and an era rock and material palette (§11.3).

### 5.3 The story across runs

Within one run the story is **that era's moment**, told without words (§5.2). Across runs, the player sees **the same places in different times** and assembles the history. The levers for that are fixed places, fixed objects, and the island's unchanging rock.

**Recurring places.** Every place keeps its position in the web, its rock, and its skeleton's rhythm in every era. The player who crossed the reef of skerries in the Wild recognises the same line of jumps as the moored hulls of the Yard.

**Recurring objects** (each placed in the same spot of its home place in every era where it exists):

| Object (home place) | W | T | S | I | R |
|---|---|---|---|---|---|
| **The Anvil**, a flat-topped rock (Fish Quay) | bare on a shingle cove | the landing stone | built into the quay as the capstan seat | under a crane rail | ivy over it |
| **The Gauge**, a basalt column (The Gauge) | bare | the first notch | notches | notches and a painted gauge staff | a notch cut *above* its top on a lashed pole: the cloud rose |
| **The Great Tree** (Great Tree) | alive, 35 m | felled; the trunk squared into a keel timber | the stump as a chopping block | the stump paved round | a sapling from the stump |
| **The Ship**, 24 m with an oxblood strake (Graving Docks, else the Long Line) | — (the Tree is its future) | keel laid on stocks | in frames in the dry dock | re-plated, fitting out in the basin | capsized on the Long Line's ridge |
| **The Bell** (Rooftops' tower; else the Chapel) | — | new, in a timber frame by the chapel | green in the Bell Tower | the Guard's shift bell | cracked in the empty square |
| **The summit tower** (Tower Foot) | the bare tor stack | the broch and beacon | the stone tower | the iron signal tower | the broken stone tower |
| **The Lighthouse rock** (beside the Long Line) | bare rock | a fire basket | the stone lighthouse | an electric lantern | a dark frame |
| **Graves** (Chapel & Cut) | — | cairns facing the sea | rows facing the sea | the newest rows facing the **mountain** | full, the last row half dug |
| **The tended lamp** (hubs, Pier Head, the Last Pier) | the same lamp in every era | | | | |

**Placement rule (story check per seed).**
- Every object of the run's era is placed. Its home place is always drawn, or it has a declared fallback place that is always drawn.
- The Great Tree's place is always drawn at T4.
- The Graving Docks fall back to the Long Line's rest deck for the Ship.
- Every route sees ≥3 recurring objects: the Anvil, the Gauge and the tower are on every route by construction.

### 5.4 Thresholds within a run

Era seams no longer exist inside a run. Zone boundaries follow **natural thresholds** (riser top-outs, doorways, gullies, the lid), so each place reads as its own room.
- Looks blend over 1.5 s on `placeAt` changes, as today.
- **The cloud lid** stays the great threshold: grey inside, then clear air with the tower above. The music's riser and impact fire there (existing).

---

## 6. Signposting: the far landmark layer

### 6.1 What exists today

- `region.marks` (`region.js:31-36`) are always-loaded chunks whose `props` are `T.ruins.plan(m).signals`. They settle onto the rock as tiles install (`region.js:126-131`).
- `render.markGeo` (`render.js:1127-1142`) draws each mark's `solids` **with the far mountain's material**. That material discards fragments over built tiles (`uMask`, `render.js:848-855`, `markTile`), so a waymark's silhouette is replaced tile by tile by its real stone. That is a working LOD handoff.
- Halos attenuate gently, at `0.3 + 0.7·exp(−d·0.012)` (`render.js:1156`).
- Missing: no zone landmarks; silhouettes fog out with everything else.

### 6.2 Landmark records

Each zone, in its era variant, emits one landmark from **the same plan that builds its pieces**. Each tower section emits one.

```
Landmark {
  id, zone, era, cls,       // cls: silhouette class, from the variant tables in §8 (e.g. 'jib', 'spire', 'conifer')
  x, y, z, top,             // footprint centre at ground, and the highest y
  solids: [{ a:[x0,y0,z0,x1,y1,z1], m, tone }],   // ≤48 boxes ≥0.5 m; m ∈ stone|rock|wood|plate|brick|plaster|turf|iron|leaf
  glows:  [{ x, y, z, light: 'fire'|'oil'|'arc'|'riding'|'tended', s }],  // lights that belong to the object
  smoke:  [{ x, y, z }],
  forks:  [forkId],
  section                   // tower only
}
```

- **Solids follow the real structure.** Each solid lies within 0.5 m of the variant's real geometry (tested), so the handoff never changes shape.
- **Glows are part of the object** (a lit belfry, a crane's riding light, the woodcutters' fire). A fork must be readable **by silhouette class alone**. That keeps it colour-blind safe, and it works in the Wild, which has no lights.

### 6.3 Drawing and handoff

- **Region.**
  - `this.lands` are always-loaded chunks built like marks: their `props` are lamp, beacon and smoke props from `glows` and `smoke`, carrying `light` kinds.
  - `this.signals = [...this.marks, ...this.lands]` replaces `this.marks` in the settle loop (`region.js:126`).
  - TerrainD's `findMarks` returns `[]`.
- **Render.** `markGeo` becomes `landGeo(T, mat)`:
  - one merged geometry for `T.marks` (the Fells, unchanged) and `T.landmarks` (≤40 × ≤48 boxes ≈ 46 k vertices), coloured from the era palette;
  - a new vertex attribute `aLand`: 0 terrain, 1 landmark, 2 + k tower section k.
- **Handoff.**
  - Island landmarks use the far material, so `uMask` hands them over tile by tile, as waymarks do today.
  - Tower sections use `uTowerLo/uTowerHi`, the y range of TowerStreamer chunks currently in the World. `aLand ≥ 2` fragments inside the tower footprint and inside that range are discarded.
- **Fog relief.**
  - In the fog chunk (`render.js:97-98`), for `aLand > 0`: `fogT *= mix(1.0, uLandFog, smoothstep(50.0, 90.0, fogD))`, and the same factor on the haar term.
  - No relief while the camera is inside the cloud slab.
  - `uLandFog` comes from `look.landFog` (default 0.4).
  - Inside 50 m, silhouette and real geometry are fogged alike, so the handoff at 44–64 m has no contrast pop. Beyond 90 m silhouettes read as dark shapes through the haar.

### 6.4 Fork contract (G4; raycast on built terrain + landmark solids, in the run's era)

At each fork (hubs, the Guard, every zone exit with ≥2 out-edges, every side-link), from its viewpoint (a standable point, eye +1.62):

1. **One landmark per option.** It is visible: ≥30% of rays to the top half of its solids unoccluded, and fog transmission with relief ≥0.25. Budget: **≤110 m below the lid, ≤300 m above** (from a JS mirror of the shader's `fogT`, shared with the test).
2. **Distinct.** Options have pairwise different `cls` in the run's era.
3. **Separated.** Option landmarks are ≥20° apart in bearing.
4. **Honest.** Each landmark is within 30° of the bearing to its option's entry.
5. **No decoys.** No other landmark within 10° of an option's (the tower above the lid excepted).
6. **Side-links.** The destination's landmark is within 15° of the link's axis.
7. **Up-edges.** From each zone's exit lip landing, the next tier's option landmarks meet 1–3.

**Static distinctness check** (`t_graph`): for every era and every tier, the landmark classes of all places that can be drawn at that tier are pairwise distinct (the variant tables in §8 satisfy this).

No lamps, flags, fingerposts, paint, worn paths or text are used to mark routes, in any era.

---

## 7. Zone graph and generation

### 7.1 Vocabulary

- **Place:** an era-neutral zone kind 60–120 m across, in one tier and sector (L, C or R from the town's bearing; a seed coin mirrors them). It has a **skeleton** and **five era variants**.
- **Zone:** a place laid on this seed, in this run's era.
- **Edges:** *up* (through a riser), *side* (lateral), *hub*.

### 7.2 Pool (§8 for each place)

| Tier | Places (sector) | Drawn per seed |
|---|---|---|
| Sea | **Long Line** (C, always) → the Guard; **Finger Heads** (C, always); **Crane Basin**, **Graving Docks**, **The Spit** (L/R) | Line + Finger Heads + 2 of 3 |
| Town | **Rooftops** (C), **Ropewalk & Hoist**, **Chapel & Cut** (L/R); **Scree** (both far flanks, outside coverage) | all 3 + Scree; the seed picks sides and edges |
| T1 | **Saltpans**, **Quarry**, **The Overhang**, **The Haul Road** | 3 of 4 |
| T2 | **The Gardens**, **The Rifts**, **The Incline** (spans T2–T3 into the lid) | all 3 |
| T3 | **The Woods**, **The Chute** | both (the Incline is the third lane) |
| Lid | one **lid line** per lane, dressed by era | automatic |
| T4 | **The Great Tree** (always), **The Organ**, **Cloud Piers**, **Mast Yard** | Tree + 2 of 3 |
| T5 | **Knife Ridge**, **Tor Fields**, **Sledge Stair** | all 3 |
| T6 | **Summit Slabs**, **The Ways** | both |

That is 21 places and 4 hubs, each with 5 variants, plus the tower. Each run lays 19–20 zones. v2's era-only kinds are now variants:
- the Drowned Yard is Crane Basin R;
- Breakers' Beach is The Spit R;
- Empty Saltgrave is Rooftops R;
- the Ship-Road is The Haul Road R;
- the Felling is The Chute T;
- Ropewalk Ridge is Knife Ridge R;
- Basalt Organ is The Organ W;
- Bird Cliff and Eggers' Cliff are The Overhang W and T.

v2's stubs are cut.

**G11 Terrain needs.** Each place declares only `{bench width, bench depth, riser height range}`. TerrainD guarantees benches ≥30 × 40 m in each sector of each tier (checked). No place reads `fieldAt`, crevasses or ridges; places cut their own gullies and build their own fins, columns and overhangs.

### 7.3 Pipeline (once per seed, in TerrainD after `findStart`, before any tile grows)

1. **Era:** `PA.eraOf(seed)` (own stream; §5.1).
2. **Terrain facts:** tier benches per sector, the shore frame, the town room, the cloud lid.
3. **Mirror coin:** which flank is L.
4. **Draw places** per tier under sector constraints.
5. **Draw edges:**
   - every zone gets ≥1 up-edge;
   - side-edges between neighbours with p = 0.7, ≥1 per tier;
   - hub edges are automatic.
6. **Validate** G1–G12 (§7.4) on the abstract graph, using the skeleton tag table (§9.1). This is era-independent, so it runs once per layout.
7. **Repair** deterministically (swap a place, add or drop a side-edge), up to 50 tries. Otherwise use the canonical graph (§7.5). Target <2% fallback; the test asserts <5%.
8. **Lay zones.** Each gets a frame, ports, crux, the run's era, story objects, and its own RNG `hashInt(seed, 0x2a00 + placeId·977 + tier·31)` with a per-zone piece counter. **The skeleton RNG excludes the era**, so the same seed in another era (via `opts.era`) gives the same skeleton.
9. **Zone map** (2 m grid of zone ids) for `placeAt`, looks and the swim field.
10. **Emit** `landmarks`, `exits`, `swimField`, story objects, and per-zone `checks`.

Sea and town zones are built eagerly. Higher zones are planned eagerly and **built lazily per 24 m site on first `warm`**.

### 7.4 Structure rules

- **G1 Coverage.** Every path from Pier Head to Tower Foot has a proven instance of H, LJ, V, C, K, WR, F, Ba and Cr.
- **G2 Braiding.** There are 4 splits and 4 rejoins; ≥2 lanes per tier within a segment and ≥1 side-edge per tier; ≥40 distinct up-paths.
- **G3 Distinct routes.** There are ≥3 paths whose signature vectors (WJ, Dy, Lo, Ro, Sb, Sw) differ pairwise by L1 ≥4, with zone overlap ≤50% outside hubs.
- **G4 Fork visibility:** §6.4.
- **G5 No tier jumps**, except the Incline.
- **G6 Neighbour variety.** Consecutive zones on an up-edge have proven move vectors with cosine similarity <0.6.
- **G7 Fair blindness.** Lid lines have only H ≤2.0, F and Ba; no lethal edge; every landing visible within 4 m.
- **G8 Difficulty:** §4.4. Each skeleton has a verb budget: one signature verb on ≥50% of its mandatory edges, one secondary, ≤3 incidental.
- **G9 Pace.** A rest patch every ≤60 s of mandatory line; a hub every ≤22 min.
- **G10 Fallback.** The Scree joins the shore to the T1 bench and enters a T1 zone at its in-port, so that zone's crux applies. It is outside coverage and costs about 4 minutes.
- **G11 Terrain needs:** §7.2.
- **G12 No safe route:** §3.

### 7.5 Canonical graph (known valid; the example seed)

```
 ~420                       [F7 LAST PIER] (finish: the tended lamp)
 200-405     [TOWER F1 ordinary → F2 again → F3 scale → F4 loosening → F5 coming apart → F6 drift]
 200  ================((H4 TOWER FOOT))================
 174-200    [Summit Slabs]        <-side->        [The Ways]
 146-174    [Knife Ridge] <-side-> [Tor Fields] <-side-> [Sledge Stair]
 118-146    [GREAT TREE]  <-side-> [The Organ]   ·gully·  [Cloud Piers]
 118  ================((H3 THE GAUGE))==================
 104-116    ~[lid line]~~~~~~~~~~~~~[lid line]~~~~~~~~~~~~~[lid line]~  CLOUD LID
 90-116     [The Chute]           [The Woods]            | THE
 62-90      [The Gardens] -side-> [The Rifts]            | INCLINE
 62   ================((H2 THE FOLD))====================
 34-62      [The Overhang] <-side- [Quarry]  <-side->  [The Haul Road]
 0-34       [Chapel & Cut] <-side- [ROOFTOPS] <-side-> [Ropewalk & Hoist]     ...Scree
 2-4  ================((H1 FISH QUAY))=================
 -8-14      [Graving Docks]       [FINGER HEADS]          [The Spit]
 3-7                     (the Guard)
 2-7                     [THE LONG LINE] (180 m)
 2.5                     (H0 PIER HEAD) start, the tended lamp
```

**Up-edges:**
- Rooftops → Quarry, Haul Road
- Chapel → Overhang
- Ropewalk → Quarry, Overhang
- Gardens → Chute, Woods
- Rifts → Woods
- Great Tree → Knife, Tor
- Organ → Tor, Sledge
- Cloud Piers → Tor
- Knife → Slabs, Ways
- Tor → Slabs, Ways
- Sledge → Slabs

**Side-edges:** Rooftops ↔ Chapel, Rooftops ↔ Ropewalk, Quarry ↔ Overhang, Quarry ↔ Haul Road, Gardens → Rifts, T4 and T5 neighbours as drawn.

| Route | Zones | Core moves beyond the Line's H, LJ, V, C | Lethal cruxes (Quay→Fold / Fold→Gauge / Gauge→Foot) | Signature (WJ, Dy, Lo, Ro, Sb, Sw) |
|---|---|---|---|---|
| **R1** | Line → Docks → Chapel → Overhang → Gardens → Chute → Great Tree → Knife → Slabs | K Docks, WR Knife, F Docks, Ba Docks, Cr Chapel ✓ | 2 / 2 / 3 | (1, 2, 4, 1, 2, 0) |
| **R2** | Line → Spit → Rooftops → Haul Road → Incline → Organ → Sledge → Slabs | K Rooftops, WR Spit, F Rooftops, Ba Spit, Cr Spit ✓ | 2 / 1 / 3 | (1, 2, 0, 0, 3, 1) |
| **R3** | Line → Finger Heads → Ropewalk → Quarry → Rifts → Woods → Cloud Piers → Tor → Ways | K Ropewalk, WR Finger, F Quarry, Ba Ropewalk, Cr Woods ✓ | 2 / 2 / 3 | (3, 1, 0, 0, 1, 0) |

L1 distances: R1–R2 = 7, R1–R3 = 9, R2–R3 = 6. All are ≥4, so G3 holds. The same three routes are valid in all five eras; in R2, for example, Wild walks the driftwood spit and the boulder gully, while Iron walks the shipbreakers' yard and a tramway.

---

## 8. Places: skeletons and era variants

**Conventions.**
- `PITCH` = 0.7. Kick lips 3.6 (3.4–3.9). WR gaps 5.0–5.5, level. LJ gaps 2.9–3.25. WJ fins 3.5 apart.
- Heights are over the zone's bench unless stated.
- **Skeleton** lists the ordered move sites, the crux (**L**/**P**), the rest patch, where misses land, and the proven tags.
- **Variants** map the skeleton's roles to era objects, give the landmark class, and add **era extras**: 1–2 ○ obstacles on side lines that never change proven tags or add lethal edges.
- Every skeleton has an elbow rest every ≤6 m of hands-only climbing.

**Zone kit** (`zones.js`, generalised from `harbour.js`):

```
Place { id, tier, sector, needs: {benchW, benchD, riser},
        skeleton(rng, budget) -> Spine{ sites[{edge, move, boxes, keepout, role}], crux, rest, catches[], exits[] }
        variants: { W|T|S|I|R: Dresser } }
Dresser { roles: { top|lip|wall|ladder|bars|hole|slab|net|exit: (site, era) -> Piece[] },   // must reproduce site.boxes
          dress(spine)  -> Piece[] and props outside keep-outs
          extras(spine) -> Piece[] on ○ side lines
          landmark(spine) -> Landmark
          objects(spine)  -> story objects (§5.3) }
Zone = Place × Dresser[era], with checks emitted from the skeleton (drivers) and the dresser (equivalence)
```

### 8.1 Sea (water at y = 0; floors ≤ −3 under every line)

**H0 Pier Head** (2.5 m). A 5 × 5 head with the tended lamp in thick fog.

| Era | Pier Head |
|---|---|
| W | a flat rock at the reef's root |
| T | a timber landing stage |
| S | a timber jetty head |
| I | a steel pontoon head |
| R | a rotten jetty head |

**S1 The Long Line** (trunk, always). s −225 → −45; every top centred on t = 0 ± 1.
- **Skeleton.**
  - *Chain A:* run-up deck 11 × 2 (2.5) → top 3.0 (H 2.0) → long top 9 × 4 at 2.75 (LJ 3.0) → vault block (V 1.0; the next gap is an H, never an LJ after a vault) → H → top 2.5 (LJ 3.1 off a ≥4 m run).
  - *Rest:* a low deck 8 × 4 at +0.6 (also a haul-out exit).
  - *Chain B:* block 2.0 (C) → **ridge** at 4.0, 1.0 wide for 8 m then 0.6 wide for 8 m, at a run → H 2.0 with a 0.5 drop to a deck at 3.5 → V 1.0 → LJ 3.0 → big deck 22 × 6 at 3.5 (rest).
  - *Chain C:* V → H → LJ 3.2 with a 1.0 drop → H → LJ 3.0 to the Guard.
- **Crux (P):** the ridge run. A miss lands in water beside a slipway-role bank; restart the chain (about 45 s).
- **Misses:** water, with ladder-role exits on both sides of every element every ≤8 m.
- **Proven:** H, LJ, V, C.

| Era | The Line is | Roles (tops / ridge / big deck / exits) | Landmark (`cls`) | Extra (○) |
|---|---|---|---|---|
| W | a reef of skerries and seal rocks out from the shore | flat-topped rocks / a whaleback rock / a broad flat stack / cracks, seal rocks, a shingle bank | the Guard sea stack (`stack`) | a sea arch to crawl through |
| T | moorings of the first boats: fish-trap stakes, log booms, clinker boats | boats and booms / a boat hauled keel-up on the bank / a raft of seasoning logs / timber ladders, booms, a log landing | the Guard stockade on its rock (`stockade`) | net-drying racks (bars) |
| S | moored smacks, a brig, timber lighters | decks / a brig careened on a mud bank / **the Ship afloat** (if its home is not drawn) / iron ladders, pontoon, mud bank | the Guard ship of the line's masts (`masts`) | a bowsprit catch |
| I | a trot mooring: cargo lighters, a sheerlegs hulk, a coaster, chains between hulls | hatch covers / a careened hulk / the coaster deck (2 pieces) / welded rungs, steel pontoon | the Guard hulk with steel deckhouse (`deckhouse`) | the coaster's derrick boom monkey |
| R | rusting hulks and half-sunk lighters | rusted decks / **the capsized Ship** / a hulk's deck / rusted rungs, a half-sunk lighter | the Guard hulk, rusted, mast stumps (`stumps`) | a crawl through a stove-in hull |

**The Guard** (fork node, 3–7 m). A great object moored or standing across the end of the Line.
- **Skeleton.**
  - *Straight:* WR along its flank (3.0 over the approach) across 5.0–5.5, landing level on the Finger Heads' first top.
  - *Left/right:* a bar ladder (`PITCH`) 4.5 m up to its deck at 7.0, then down a bar ladder or cable into the flank zones.
  - A low opening at approach level frames both flank landmarks.
- **Variants:** W a sea stack with a ledge system · T a palisaded rock with a timber stair · S a ship of the line hulk (cargo net, gangways) · I the same with a steel deckhouse; the Bell hangs here · R rusted, the deckhouse open.

**S2 Finger Heads** (centre, always). A vault-and-drop rhythm.
- **Skeleton.**
  - 5–6 tops of alternating height (2.25 / 3.0 / 3.75): H 1.5–2.5 down, C 1.75 up, post vaults.
  - *Rest:* a hut deck.
  - A 22 m breakwater with walls across it every 4 m (V 0.75–1.0).
  - **WR** along a 3.0 m wall across 5.0–5.5 over a slip, landing level.
  - Drop 0.75 to the quay.
- **Crux (P):** the WR. A miss falls 4 m into the slip; walk up its slipway (about 40 s).
- **Proven:** H, V, C, WR.

| Era | Variant | Landmark | Extra |
|---|---|---|---|
| W | basalt skerries; a natural rock dyke as the breakwater (its ribs are the vault walls); the WR face a sea-cliff wall over a shingle gully | sea-cliff with a cleft (`cleft`) | rock pools to hop |
| T | timber staithes on piles, fish-drying stages; WR along a boathouse gable over a beach landing | boathouse with steep roof (`boathouse`) | fish-stage bars |
| S | granite finger piers, the mole, a bonded warehouse over the slip | warehouse with hoist gable (`gable-hoist`) | bollard row |
| I | the same with a brick warehouse, rails let into the mole, a crane jib on the gable | brick warehouse with roof cranes (`sawtooth-roof`) | rail wagon vault |
| R | broken piers; the warehouse a roofless shell, its wall still standing | warehouse shell (`shell`) | a fallen roof crawl |

**S3 Crane Basin.** Height and exposure.
- **Skeleton.**
  - Apron 2.5 → 1.5 m block stack (C 1.75, then K 3.6 with a 3 m run-up).
  - Ladder (`PITCH`) 2.5 → 7.0.
  - A girder 1.0 wide at 7.0 with a **4.5 m missing span** under which bars run (Ba).
  - *Rest:* a cab roof.
  - Ladder 7 → 16 with an elbow platform at 11.5.
  - A 1.5 m-wide boom 20 m out.
  - **LJ 3.0 with a 1.0 drop** from its end onto a top at 15.0.
  - Drop 4.5 (roll advised) → ladders to a deck at 6 → out to the quay.
- **Crux (L):** the boom jump. A miss enters water from 16 m and dies; the drop is in view.
- **Misses:** blocks and girder → the apron ≤4.5 (stun); ladders → the platform; the deck → the basin (6 m, swim, rungs; about 40 s).
- **Proven:** LJ, C, K, Ba. ○ Ro.

| Era | Variant | Landmark | Extra |
|---|---|---|---|
| W | a sea-stack cove: boulder steps; a rock rib with a collapsed section and jammed driftwood under it as bars; a 16 m stack with ledge ladders; a fallen giant pine bridging from the stack as the boom, onto a second stack | twin stacks with a fallen pine (`stacks-bridge`) | a kelp swim through the cove (Sw ○) |
| T | a log quay with a shear-legs and a treadwheel crane; the boom is the crane's timber jib; the target a timber lookout stage on the far quay | treadwheel crane (`treadwheel`) | log-pile catch |
| S | a masonry treadwheel crane house and a masting sheer; the jib is the sheer's spar; the target the Ship's maintop (if its home is not drawn) | masting sheer (`sheerlegs`) | a capstan vault |
| I | a steel gantry and a hammerhead crane; the target the fitting-out ship's bridge top | hammerhead crane (`jib`) | crate-stack monkey under the gantry |
| R | the Drowned Yard: the gantry broken (the missing span), the hammerhead leaning but standing, its jib slewed uphill; the target a half-sunk ship's bridge | leaning dead gantry (`leaning-frame`) | flooded-shed swim (Sw ○) |

**S4 Graving Docks.** Down and up, on a raised platform.
- **Skeleton.**
  - Copings at 8.5. Dock 1 is dry (floor +0.5); Dock 2 dry; Dock 3 flooded (floor −4).
  - Capstans (V 1.0).
  - **Lower** onto the top step, recessed 0.6 under the coping (Lo).
  - Steps down to the floor.
  - Rib bars (`PITCH`, Ba) to a staging at 6.0.
  - C 1.75 to a top at 11.0.
  - **A roll-drop of 10.5** into Dock 2.
  - Dock 2's wall: holds at `PITCH`, 8 m (F; elbow at 4).
  - A gate 2 × 14 at 8.5 over Dock 3.
  - K 3.6 up a cradle beam to the quay.
- **Crux (L):** the roll-drop.
- **Misses:** walking off at the Lo → Dock 1 floor (8 m, stun) and back up the steps (about 50 s); the gate → Dock 3 water, haul out on a step at +0.5 (about 40 s).
- **Proven:** V, C, K, F, Ba, Lo, Ro.

| Era | Variant | Landmark | Extra |
|---|---|---|---|
| W | three parallel tidal gullies in a raised rock platform (two dry, one flooded); an overhanging lip; a beached whale's ribs as the bars; a pinnacle top at 11 | whale ribs on the rocks (`ribs`) | rock-pool hops |
| T | three **nausts** (boat-sheds dug into the shore); the Ship's **keel on stocks** with log cradles; the stem post is the 11 m top | the keel and stem post on stocks (`stem`) | a lashed-ladder shortcut |
| S | stone dry docks with altars; **the Ship in frames**; staging; sheerlegs | the Ship's frames with sheerlegs (`frames`) | a pump-house crawl |
| I | the same docks with iron caissons; a steel hull on keel blocks; arc floodlights | dock floodlight towers and hull (`floods`) | caisson walkway monkey |
| R | Docks 1–2 silted dry with fireweed; Dock 3 flooded; caissons rusted open; a hull half-scrapped | rusted caisson gate standing (`gate`) | a hull crawl |

**S5 The Spit.** Swimming and wall-play on a spit in the water.
- **Skeleton.**
  - A balance 1.0 wide × 18 m at 3.0 with a break (H 2.0).
  - WR along a 3.0 m flank across 5.0, level.
  - **Two walls standing in water, 3.5 apart:** WR + WJ to a ledge at +1.6.
  - *Rest:* a raised cabin top.
  - **Mandatory swim** 7 m under a cover (roof 1.6 over the water) to a ladder (Sw).
  - Crawl 6 m (Cr 1.25).
  - Bars across water, 6 m (Ba).
  - Drop 2 to the quay.
- **Crux (P):** the WJ lane. A miss means water and the first wall's ladder; right after the swim, it risks a cold death.
- **Proven:** H, WR, WJ, Sw, Cr, Ba.

| Era | Variant | Landmark | Extra |
|---|---|---|---|
| W | a driftwood spit: a giant drift log, rock walls, two rock fins in the water, a kelp channel under an overhang, a boulder-choke crawl, a fallen tree's branches over the water | drift-log tangle on the spit (`driftwood`) | seal-rock hops |
| T | fish weirs: stake walls in the water as fins; a log bridge; a smokehouse crawl; net ropes as bars | weir stakes and smokehouse (`weir`) | net-rack bars |
| S | a careening grid with a beached brig, capstan houses, chain cables | careened brig on the grid (`careen`) | capstan vaults |
| I | a shipbreakers' yard: standing half-hulls as the fins, a toppled crane as the bridge, a cutting shed, chains | standing half-hulls (`half-hulls`) | plate-stack catch |
| R | rusted half-hulls, a half-sunk lighter, chains from a dead gantry | rusted hull halves leaning (`hull-halves`) | — |

**H1 Fish Quay** (2–4 m). Hub with the Anvil and the tended lamp. Lanes leave through a threshold to the town (§8.2).

| Era | Fish Quay |
|---|---|
| W | a shingle cove with the Anvil |
| T | a timber landing and turf stalls |
| S | granite quay and market roof |
| I | quay with rails and a crane over the Anvil |
| R | weeds in the setts, the market roof fallen |

### 8.2 Town (Town Step 9–10; Town Cliff 12–14 to the lip at 32–36)

Main-line tops stand ≤8.5 over the ground beside them, so falls stun but don't kill. `plan()` owns every height: a skeleton is an ordered list of tops and moves solved to the step and cliff budgets. In Wild and Timber, the "buildings" are rocks, stilt stores and stages that meet the same tops.

**T1 Rooftops** (centre).
- **Skeleton.**
  - *Lower:* lip 4.0 (C 1.75) → face at `PITCH`, 4.5 m to 8.5 (F) → H 2.5 → a long top 12 m → LJ 3.0 → **WR** 5.0–5.5 along a 3.0 wall, level → drop 3.0 → a ridge → **K 3.6 ×2** up the Town Step.
  - *Rest:* a walled patch on the upper bench (16).
  - *Upper:* 4 tops (H, LJ, C) → drop 2.0 to a balcony (+8 over the upper bench) → **face** at `PITCH` 8 m with an elbow ledge, then **Dy 1.5** to the lip.
- **Crux (L):** the top of the final face.
- **Misses:** lanes ≤8.5 (stun), back by a ladder at every lane end (30–50 s).
- **Proven:** H, LJ, C, K, WR, F, Dy.

| Era | Variant | Landmark | Extra |
|---|---|---|---|
| W | the town benches before the town: boulders, a rock rib, a gully where the lane will be; **a sea-stack pillar against the Town Cliff** where the Bell Tower will stand | the pillar (`pillar`) | a tree climb |
| T | timber storehouses raised on posts (8.5), turf longhouses below, a palisade watch tower against the cliff | watch tower with fire (`watchtower`) | fish-rack bars |
| S | Saltgrave's merchant quarter: sill ladders, warehouse, sail loft, the Kirk Stair, **the Bell Tower** (the Bell in its belfry) | Bell Tower (`spire`) | chimney vaults |
| I | brick tenements and a **brick clock tower** against the cliff; chimneys, iron fire-escapes as the ladders | clock tower (`clocktower`) | a washing-line monkey |
| R | Empty Saltgrave: roofless shells (joists as the ladders), standing gables (the WR wall), the **broken Bell Tower** (the final face is its stump); the Bell cracked in the square; tables set | broken tower stump (`stump`) | a roof-hole drop-and-catch |

**T2 Ropewalk & Hoist.**
- **Skeleton.**
  - Gable (C).
  - A 1 m ridge 80–120 m long along s: V every 12 m, H gaps 2.0–2.5. Misses land 4.5 m down (stun), back by bay-end ladders (40 s).
  - **WJ lane:** walls 3.5 apart over a yard 5 m below; WR + WJ to +1.6.
  - *Rest:* a yard on the upper bench.
  - **Hoist:** stepped stack (C 2.0, K 3.6 ×2, 8 m) → rungs (`PITCH`) 12 m up the Town Cliff with an elbow at 6 → **Dy 2.4 sideways** → spokes or bars (Ba) to the lip.
- **Crux (L):** the sideways throw (14 m over the bench).
- **Proven:** H, V, C, K, WR, WJ, Ba, Dy.

| Era | Variant | Landmark | Extra |
|---|---|---|---|
| W | a long basalt dyke rib (the ridge); twin fins at the Step; a waterfall gully up the cliff with boulder steps, a jug crack, a chockstone, roots | the waterfall (`falls`) | — |
| T | a long line of fish-drying racks (the ridge is the rack beam); two longhouse gables; a timber windlass hoist with ladder rails | windlass frame (`windlass`) | — |
| S | the ropewalk, net lofts, a counterweight hoist and wheelhouse | hoist headframe and counterweight tower (`headframe`) | rope-coil vaults |
| I | brick ropeworks with a sawtooth roof (the ridge), an iron steam-hoist headframe | iron headframe with smoke (`iron-headframe`) | — |
| R | a roofless ropewalk (its wall tops are the ridge), a rusted hoist | the hoist wheel alone on its stone tower (`wheel`) | — |

**T3 Chapel & Cut.**
- **Skeleton.**
  - Terraces (V 1.0–1.25 chain, C 2.0).
  - K 3.6 to an eaves ledge, then along the ridge.
  - **Lower** onto a ledge recessed 0.6 under the roof end (Lo).
  - Crawl 6–8 m (Cr).
  - Rung shaft 6 m (Ba).
  - *Rest:* a chamber with the tended lamp.
  - Crawl 4 m.
  - **Crack** at `PITCH`, 12 m, with a niche at 6.
  - Out through a hatch on the lip.
- **Crux (L):** the crack's upper 6 m.
- **Misses:** walking off at the Lo → a beach 6 m down (stun), back up cut steps (45 s).
- **Proven:** V, C, K, Lo, Cr, Ba, F.

| Era | Variant | Landmark | Extra |
|---|---|---|---|
| W | rock terraces, a flake ridge, a sea cave, a chockstone chimney (rungs) | the sea arch above the cave (`arch`) | — |
| T | a **stave chapel** in a turf yard, cairn graves facing the sea, the Bell new in a timber frame, the Ship's keel laid on the cave beach | stave chapel with fire (`stave`) | — |
| S | the stone chapel and graveyard terraces; the smugglers' cut | nave gable with a bellcote and yew (`bellcote`) | — |
| I | the chapel with iron railings, **graves facing the mountain**; the cut a drain culvert with an iron ladder | chapel with an iron spirelet (`spirelet`) | — |
| R | the chapel ruined; graves full, the last row half dug | roofless nave (`nave-ruin`) | — |

**Scree** (both far flanks, all eras). A rock ramp at 0.5 per metre along the cliff feet, about 4 minutes slower.

### 8.3 Tier 1 (34 → 62): bench ≥30 × 40

**M1 Saltpans.** A field of 3 m tops at −1…+1.5, gaps 1–2, channels 3.5 deep.
- **Skeleton.**
  - H 1.5–2.0, C 1.75.
  - Rims.
  - A 4 m dyke with culverts (Cr 1.25 × 4).
  - *Rest:* a hut.
  - The exit riser: a stepped face, K 3.6 chain, then F.
- **Crux (L):** the riser's top half.
- **Misses:** the channels (out at their stepped ends, 30 s).
- **Proven:** H, C, K, Cr, F.

| Era | Variant | Landmark |
|---|---|---|
| W | **basalt column field** (the Organ's small sibling), a natural dyke | broken columns with seabirds (`columns`) |
| T | turf-walled salt pans and boiling hearths | boiling-hearth smoke and stack (`hearth`) |
| S | stone-rimmed saltpans, the boilers' house | boilers' chimney (`chimney`) |
| I | brine works: iron pans, a tall brick chimney | tall brick chimney (`tall-chimney`) |
| R | dry pans, the chimney fallen across the dyke | fallen chimney (`fallen-chimney`) |

**M2 Quarry.**
- **Skeleton.**
  - Fins 4 m tall, 3.5 apart, over a 5 m pit (WR + WJ).
  - Benches (C 1.75–2.0, K 3.6).
  - Blocks (H 2.0).
  - *Rest:* a lodge.
  - **Face** at `PITCH`, 11 m, elbow at 5.
- **Crux (L):** the face's top half.
- **Misses:** the pit (a ladder out, 40 s).
- **Proven:** H, C, K, WR, WJ, F.

| Era | Variant | Landmark |
|---|---|---|
| W | natural rifts and fins | twin fins (`fins`) |
| T | first stone-getting: drystone ramps, sledges, a timber gin | timber gin pole (`gin`) |
| S | the quarry with derricks; mason's marks on the blocks | timber derrick (`derrick`) |
| I | a steam crane and rail incline | steam crane (`crane-cab`) |
| R | abandoned; the derrick fallen, ivy on the fins | fallen derrick mast (`fallen-mast`) |

**M3 The Overhang.** A built overhang 10 m tall, leaning out 0.25 per metre. A traverse.
- **Skeleton.**
  - A ledge band at 5 m with holds 1.0–1.2 apart sideways.
  - **Dy 2.4 sideways** across a blank.
  - Nest ledges (elbow).
  - **Lower** into a cleft (recessed 0.5, Lo).
  - *Rest:* a grassy shelf.
  - **The prow:** vertical Dy 1.5 to the lip.
- **Crux (L):** the prow (11 m).
- **Misses:** the traverse runs over a catch bench 5 m below (40 s).
- **Proven:** F, Dy, Lo. (Bars appear only in some eras, so Ba is ○.)

| Era | Variant | Landmark |
|---|---|---|
| W | Bird Cliff: flakes, guano, wheeling birds | prow with birds (`prow`) |
| T | Eggers' Cliff: iron pegs (○ Ba), rope hand-lines, a lookout hut | lookout hut on a cantilever (`cantilever`) |
| S | a coastguard look-out with iron pegs and a signal mast | signal mast (`signal-mast`) |
| I | a cableway anchor: iron rungs, a pylon on the lip | pylon (`pylon`) |
| R | rusted pegs half gone (remaining spacing ≤0.8), the hut fallen | broken pylon (`broken-pylon`) |

**M4 The Haul Road.** Switchbacks blocked by loads.
- **Skeleton.**
  - An end-on wall (K 3.6).
  - A frame cage (Ba) with holes (Cr 1.25).
  - WR 5.0, level, beside a built 6 m gully (ladder out).
  - Capstan vaults (V).
  - *Rest:* a platform.
  - **Slab** 10 m to the lip (Sb).
- **Crux (L):** the slab's top half.
- **Proven:** V, K, WR, Ba, Cr, Sb.

| Era | Variant | Landmark |
|---|---|---|
| W | a boulder-choked gully: a chockstone wall, a fallen giant tree's root cage, a rock wall, a natural slab | root cage of the fallen giant (`root-plate`) |
| T | a timber drag road: a boat on a log sledge (its transom is the wall), a boat skeleton, a greased log slide | the boat on its sledge (`sledge-boat`) |
| S | a cart road: carts, a barn frame, a dressed ramp running with water | barn frame (`barn`) |
| I | a tramway: a hull section on a bogie, wagons, a sheet-steel chute | the hull section on its bogie (`bogie-hull`) |
| R | the Ship-Road: the launch haul abandoned, a hull broken over the riser | the hull broken over the riser (`hull-ridge`) |

**H2 The Fold** (62).

| Era | The Fold |
|---|---|
| W | a hollow ringed by boulders |
| T | a turf fold |
| S | a drystone fold with dressed coping |
| I | the same with an iron gate and a weather vane |
| R | ruined, with a rusted sledge runner |

### 8.4 Tier 2 (62 → 90), Tier 3 (90 → 116) and the lid

**M5 The Gardens.**
- **Skeleton.**
  - Walls with culverts (Cr).
  - Rows (V 0.8–1.1).
  - **A pit 4.5 deep:** drop in, kick out (K 3.6).
  - Retaining walls (K 3.6).
  - *Rest:* a hearth.
  - **Face** at `PITCH`, 10 m.
- **Crux (L):** the face's top half.
- **Proven:** V, C, K, F, Cr.

| Era | Variant | Landmark |
|---|---|---|
| W | natural turf terraces, a spring hollow (the pit), rock ribs | the spring's lone rowan (`rowan`) |
| T | the bell-founders' terraces: **the casting pit**, the Bell new in its frame (if not at the chapel), a clay mould | great bell frame (`frame`) |
| S | walled market gardens with cold frames, a stone well-house | well-house with dovecote (`dovecote`) |
| I | allotments, sheds, a reservoir intake pit, a water tower | water tower (`water-tower`) |
| R | gardens overgrown, the casting pit cracked | dead water tower (`tank-ruin`) |

**M6 The Rifts.**
- **Skeleton.**
  - Fins over a pit (WR + WJ).
  - Benches (C, K).
  - H.
  - *Rest:* a floor.
  - **WR 5.5 over a 10 m gully.**
  - The exit riser with a catch ledge at 5.
- **Crux (L):** the gully WR.
- **Proven:** H, C, K, WR, WJ.

| Era | Variant | Landmark |
|---|---|---|
| W | natural rifts, moss, ferns | rock gateway (`gateway`) |
| T | a hill-fort rampart: turf-and-stone walls as the fins | rampart with a timber gate (`rampart`) |
| S | lead-mine open cuts with timber props | timber pit-head frame (`pithead`) |
| I | a mine with iron headgear and rail | iron headgear (`headgear`) |
| R | the mine collapsed, headgear down | collapsed headgear (`headgear-ruin`) |

**M7 The Incline** (62 into the lid at about 112). The only trestle-and-dyno skeleton.
- **Skeleton.**
  - Tops along the fall line (C, V, elbow).
  - Underside bars (Ba) with Dy 1.4–1.6 gaps (≤10 throws per pitch).
  - *Rest:* halfway, with the tended lamp.
  - Everywhere ≤6 m over a stepped cutting, except **the viaduct**: an 8 m dyno pitch over a 14 m gully.
- **Crux (L):** the viaduct.
- **Proven:** V, C, Ba, Dy.

| Era | Variant | Landmark |
|---|---|---|
| W | a watercourse gully: wedged fallen trunks (bars), chockstones (tops), a giant fallen trunk with branch stubs over the gully as the viaduct | the fallen trunk across the gully (`log-bridge`) |
| T | a log slide with cross-pieces and a timber trestle span | log-slide trestle (`trestle`) |
| S | a stone pilgrim stair with fallen sections, iron rings beneath an arch bridge whose parapet has gone | arch bridge (`arch-bridge`) |
| I | a cable-hauled incline railway: wagons, a steel trestle, a brick winding-house | winding-house chimney and trestle into the lid (`incline`) |
| R | the incline abandoned: rotten trestle, stopped wagons | broken trestle into the lid (`trestle-ruin`) |

**M8 The Woods.**
- **Skeleton.**
  - Root caves (Cr 1.25).
  - Pits (drop 2, C 2.0 out).
  - H.
  - Trunks with bars at `PITCH` (Ba) and nets ≥1.5 deep every 6 m.
  - Logs over a 5 m gully.
  - *Rest:* a clearing.
  - **A leaning trunk** 12 m to the lip.
- **Crux (L):** the leaning trunk's top half.
- **Proven:** H, C, Ba, Cr.

| Era | Variant | Landmark |
|---|---|---|
| W | the old pine forest | the tallest pine (`conifer`) |
| T | the last standing pines with felling scaffolds lashed to them | scaffolded pine (`scaffold-pine`) |
| S | a coppice with charcoal clamps (the pits) and tall standards | charcoal smoke over standards (`clamps`) |
| I | a sawmill clearing: a log flume on trestles (trunks → braced legs) | sawmill chimney (`mill-chimney`) |
| R | an overgrown plantation, a rusted saw-bench, a fallen flume | dead flume over the trees (`flume-ruin`) |

**M9 The Chute.**
- **Skeleton.**
  - Stumps or blocks (H 1.5–2.5).
  - Piles (C 2.0, K 3.6).
  - A pit (drop 2, climb out).
  - Sledges (V).
  - *Rest:* a fire.
  - **Slab** up the exit riser (Sb).
- **Crux (L):** the slab's top half.
- **Proven:** H, V, C, K, Sb.

| Era | Variant | Landmark |
|---|---|---|
| W | boulders below a water-polished slab with a waterfall | the slab waterfall (`slab-falls`) |
| T | **the Felling**: stumps, log piles, a sawpit, a greased log chute; the Tree's keel timber on trestles (if its home is not drawn) | log chute with woodcutters' smoke (`chute`) |
| S | a stone sledge-way for quarried blocks | sledge-way with a block crane (`block-crane`) |
| I | a timber flume, water-slick | flume (`flume`) |
| R | a broken flume, stumps grown over, a fallen water wheel | the fallen water wheel (`wheel-ruin`) |

**Lid lines** (104–116, one per lane). Skeleton: H ≤2.0, F at `PITCH`, ○ Ba rail; catch ledges ≤3 m under every move; no lethal edge; the stretch cliff out has holds at `PITCH` with an elbow every 5 m.

| Era | Lid line dressing |
|---|---|
| W | a stream's stepped bed |
| T | cairns every 6 m |
| S | posts with handbells |
| I | telegraph poles with an iron handrail |
| R | the rail rusted, the tended lamps on its posts |

**Proven:** H, F. The break-through at about 116 fires the music's riser and impact (existing).

**H3 The Gauge** (118). Hub: the basalt column and its notches (§5.3). The first full view of the tower.

### 8.5 Tiers 4–6 (118 → 200), clear air

**M10 The Great Tree** (always drawn).
- **Skeleton.**
  - Crawl entry (Cr).
  - A 30 m vertical bar climb at `PITCH` (Ba) with **nets** ≥1.5 deep every 6 m.
  - A Dy 1.5 gap.
  - *Rest:* a platform at 18.
  - A beam 0.75 × 8 out, then **LJ 3.0** to the lip.
- **Crux (L):** the leap (25 m void).
- **Proven:** LJ, Ba, Cr, Dy.

| Era | Variant | Landmark |
|---|---|---|
| W | **the Tree alive**: whorls, boughs, a crotch | the Tree (`tree`) |
| T | the fresh stump and the keel timber; a timber sea-mark of lashed logs beside it | log sea-mark (`seamark`) |
| S | the stump as a chopping block; a stone day-mark tower with an iron ladder and galleries | day-mark tower (`daymark`) |
| I | the stump paved round; a steel lattice signal mast | lattice mast (`lattice`) |
| R | the mast rusted; **a sapling from the stump** | rusted lattice with sapling (`lattice-ruin`) |

**M11 The Organ.**
- **Skeleton.**
  - Columns 0…+4 with gaps 1.5–2.5 (H, C) over 4 m channels.
  - Steps (K 3.6).
  - A culvert (Cr).
  - *Rest:* a column top.
  - **Pipes rising to 12 m, LJ 3.0** between the last two.
- **Crux (L):** the pipes.
- **Proven:** H, LJ, C, K, Cr.

| Era | Variant | Landmark |
|---|---|---|
| W | the Basalt Organ | column cluster (`organ`) |
| T | standing stones on the columns, a timber platform | stone ring (`ring`) |
| S | columns being quarried for setts, timber staging | staging on columns (`staging`) |
| I | a stone-crushing plant on concrete piers | crusher house (`crusher`) |
| R | the plant ruined, piers standing | bare piers (`piers`) |

**M12 Cloud Piers.** A rising line at the bench edge over the cloud.
- **Skeleton.**
  - 5–7 tops, each +0.5 higher (C and H), over a lower stage 3–4 m below with ladders.
  - A wall (V).
  - *Rest:* a cabin deck.
  - **WR 5.0** along a wall over the void.
  - V.
  - Rungs (Ba) to the next bench.
- **Crux (L):** the WR (15 m).
- **Proven:** H, V, C, WR, Ba.

| Era | Variant | Landmark |
|---|---|---|
| W | rock pinnacles out of the cloud sea, a slab ledge below | pinnacles in the cloud (`pinnacles`) |
| T | watch stages and cairn platforms out over the cloud | cairn stages (`cairn-stages`) |
| S | a line of signal stages with a semaphore arm | semaphore (`semaphore`) |
| I | launch piers under construction: scaffold, a boathouse | scaffolded pier (`pier-scaffold`) |
| R | the abandoned Cloud Piers, the tended lamps | pier posts over the white (`pier`) |

**M13 Mast Yard.**
- **Skeleton.**
  - Beams 0.6 wide over a 4 m gully.
  - Stacks (H, C).
  - Bars (Ba).
  - *Rest:* a platform.
  - **Face** of cleats at `PITCH`, 10 m (F).
- **Crux (L):** the face's top half.
- **Proven:** H, C, F, Ba.

| Era | Variant | Landmark |
|---|---|---|
| W | windthrow: giant pines fallen over a gully, a root-plate face | root plate on end (`root-wall`) |
| T | seasoning log stacks | log stacks (`log-stacks`) |
| S | masts seasoning in racks | mast rack (`mast-rack`) |
| I | steel tube racks | tube rack (`tube-rack`) |
| R | rotten racked masts | leaning masts (`mast-ruin`) |

**M14 Knife Ridge.** A built crest.
- **Skeleton.**
  - A WJ lane (fins 3.5 apart, floor 6 m down, a ramp out).
  - V.
  - LJ 3.0.
  - *Rest:* a saddle.
  - **WR 5.5 over a 12 m notch.**
- **Crux (L):** the notch.
- **Proven:** LJ, V, WR, WJ.

| Era | Variant | Landmark |
|---|---|---|
| W | the natural crest | sawtooth crest (`sawtooth`) |
| T | a turf-and-stone boundary dyke along the crest | dyke wall line (`dyke`) |
| S | the high ropewalk, walls 3.5 apart | long walls (`long-walls`) |
| I | the ropewalk as a cable works: iron stakes, a winding drum | winding drum frame (`drum`) |
| R | Ropewalk Ridge: roofless, the floor fallen into a cellar | broken long walls (`walls-ruin`) |

**M15 Tor Fields.**
- **Skeleton.**
  - Block field (H, C).
  - Choke (Cr).
  - Stacks (LJ).
  - Tor step (K 3.6).
  - *Rest:* a hollow.
  - **Face** at `PITCH`, 10 m.
- **Crux (L):** the face's top half.
- **Proven:** H, LJ, C, K, Cr, F.

| Era | Variant | Landmark |
|---|---|---|
| W | natural tors | tor (`tor`) |
| T | a cairn field and shieling huts | great cairn (`cairn`) |
| S | sheepfolds and a boundary stone | boundary stone on the tor (`standing-stone`) |
| I | a triangulation pillar and a weather hut | trig pillar and anemometer (`anemometer`) |
| R | all fallen | toppled pillar (`pillar-ruin`) |

**M16 Sledge Stair.**
- **Skeleton.**
  - Steps (C 2.0, K 3.6).
  - Sledges (V).
  - A chute (Sb).
  - *Rest:* a platform.
  - **Face** at `PITCH`, 10 m.
- **Crux (L):** the face's top half.
- **Proven:** C, K, V, Sb, F.

| Era | Variant | Landmark |
|---|---|---|
| W | a stepped gully with a water-slick slab | gully notch (`notch`) |
| T | a cut stair with log sledges | sledge at the top (`sledge`) |
| S | a paved stair with a greased drag | capstan with sheerlegs (`sheerlegs`) |
| I | a ballast stair with a rail chute | chute gantry (`chute-gantry`) |
| R | abandoned sledges | sheerlegs fallen (`sheerlegs-ruin`) |

**M17 Summit Slabs.**
- **Skeleton.**
  - Slab (Sb).
  - K 3.6.
  - **Lower** into a gully under a recessed lip (Lo).
  - *Rest:* the gully floor.
  - **Crack** at `PITCH`, 10 m.
- **Crux (L):** the crack.
- **Proven:** K, F, Lo, Sb.

| Era | Variant | Landmark |
|---|---|---|
| W | natural slab | slab with a lone cairn (`slab-cairn`) |
| T | a beacon-fuel drag, sledges stranded on the slab | fuel stack (`fuel-stack`) |
| S | a paved processional way | wayside cross (`cross`) |
| I | survey cable anchors, iron stanchions | stanchion line (`stanchions`) |
| R | overgrown, stanchions bent | bent stanchions (`stanchions-ruin`) |

**M18 The Ways.**
- **Skeleton.**
  - Slab tracks (Sb).
  - Beams (K 3.6).
  - Blocks (elbow).
  - A riser at `PITCH` (F).
  - *Rest:* a deck.
  - **LJ 3.0** between the last two beams over a 10 m drop.
- **Crux (L):** the trigger gap.
- **Proven:** LJ, C, K, F, Sb.

| Era | Variant | Landmark |
|---|---|---|
| W | twin slab channels with boulder "cradles" | twin channels (`channels`) |
| T | log ways for hauling the beacon timbers, timber trestles | trestle row (`log-ways`) |
| S | stone ramps with lifting frames | lifting frames (`lift-frames`) |
| I | the launching ways with cradles under construction | cradles (`cradles`) |
| R | the Ways abandoned, the trigger knocked out | empty cradles (`cradles-ruin`) |

**H4 Tower Foot** (200). Hub: the summit tor in all eras, with the tower's base variant (§10) and the summit fire (today's beacon, now only a light).

### 8.6 Distinctness note

The variant tables are chosen so that, **within each era**, classes at a tier are pairwise distinct (G4 static check). Where two R ruins would read alike, one was given a different class: the Ropewalk's `wheel` against the Crane Basin's `leaning-frame`, and the Chute's `wheel-ruin` against the Woods' `flume-ruin` and the Gardens' `tank-ruin`. The check in `t_graph` enumerates all era × tier combinations, so a future dressing change cannot quietly break it.

---

## 9. Ability matrix and lethality audit

### 9.1 Skeleton tag table (era-invariant; ● proven; read by `haar_graph.js`)

| Place | H | LJ | V | C | K | WR | F | Ba | Cr | WJ | Dy | Lo | Ro | Sb | Sw |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Long Line | ● | ● | ● | ● | | | | | | | | | | | |
| The Guard (straight) | | | | | | ● | | | | | | | | | |
| Finger Heads | ● | | ● | ● | | ● | | | | | | | | | |
| Crane Basin | | ● | | ● | ● | | | ● | | | | | ○ | | ○ |
| Graving Docks | | | ● | ● | ● | | ● | ● | | | | ● | ● | | |
| The Spit | ● | | | | | ● | | ● | ● | ● | | | | | ● |
| Rooftops | ● | ● | | ● | ● | ● | ● | | | | ● | | | | |
| Ropewalk & Hoist | ● | | ● | ● | ● | ● | | ● | | ● | ● | | | | |
| Chapel & Cut | | | ● | ● | ● | | ● | ● | ● | | | ● | | | |
| Saltpans | ● | | | ● | ● | | ● | | ● | | | | | | |
| Quarry | ● | | | ● | ● | ● | ● | | | ● | | | | | |
| The Overhang | | | | | | | ● | ○ | | | ● | ● | | | |
| The Haul Road | | | ● | | ● | ● | | ● | ● | | | | | ● | |
| The Gardens | | | ● | ● | ● | | ● | | ● | | | | | | |
| The Rifts | ● | | | ● | ● | ● | | | | ● | | | | | |
| The Incline | | | ● | ● | | | | ● | | | ● | | | | |
| The Woods | ● | | | ● | | | | ● | ● | | | | | | |
| The Chute | ● | | ● | ● | ● | | | | | | | | | ● | |
| Lid lines | ● | | | | | | ● | ○ | | | | | | | |
| Great Tree | | ● | | | | | | ● | ● | | ● | | | | |
| The Organ | ● | ● | | ● | ● | | | | ● | | | | | | |
| Cloud Piers | ● | | ● | ● | | ● | | ● | | | | | | | |
| Mast Yard | ● | | | ● | | | ● | ● | | | | | | | |
| Knife Ridge | | ● | ● | | | ● | | | | ● | | | | | |
| Tor Fields | ● | ● | | ● | ● | | ● | | ● | | | | | | |
| Sledge Stair | | | ● | ● | ● | | ● | | | | | | | ● | |
| The Ways | | ● | | ● | ● | | ● | | | | | | | ● | |
| Summit Slabs | | | | | ● | | ● | | | | | ● | | ● | |
| Tower F1–F7 | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | | | |

The Line supplies H, LJ, V and C on every path. The validator therefore mostly enforces K, WR, F, Ba and Cr, and repairs when they are missing. For example, Line → Crane → Chapel → Overhang → Gardens → Chute → Tree → Tor → Slabs has no WR, so it is rejected and repaired.

### 9.2 Lethality audit (per skeleton, so it holds in every era)

| Place | Lethal edges | Crux | Other misses land on | Typical cost |
|---|---|---|---|---|
| Long Line | 0 | P: ridge run | water, ladder exits every ≤8 m; slipway bank | 20–45 s + cold |
| The Guard | 0 | — (fork move) | water, ladder | 30 s |
| Finger Heads | 0 | P: slip WR | water; the slip's slipway | 20–40 s |
| Crane Basin | 1 | L: boom jump (16 m into water) | apron ≤4.5; platform; basin from 6 | 30–50 s |
| Graving Docks | 1 | L: roll-drop 10.5 | Dock 1 floor 8 (stun); Dock 3 water | 40–50 s |
| The Spit | 0 | P: WJ lane (cold risk) | water | 30–45 s + cold |
| Rooftops | 1 | L: final face | lanes ≤8.5 (stun) | 30–50 s |
| Ropewalk & Hoist | 1 | L: sideways throw | floor 4.5; yard 5 | 40–45 s |
| Chapel & Cut | 1 | L: crack top | beach 6 | 45 s |
| Saltpans | 1 | L: riser top | channels 3.5 | 30 s |
| Quarry | 1 | L: face top | pit 5 | 40 s |
| The Overhang | 1 | L: the prow | catch bench 5 | 40 s |
| The Haul Road | 1 | L: slab top | gully 6 | 40 s |
| The Gardens | 1 | L: face top | pit 4.5; benches ≤4 | 30 s |
| The Rifts | 1 | L: gully WR | pits; riser catch ledge | 40 s |
| The Incline | 1 | L: the viaduct | cutting ≤6 | 30–60 s |
| The Woods | 1 | L: leaning trunk top | nets ≤6; gully | 30 s |
| The Chute | 1 | L: slab top | pit 2; field | 20 s |
| Lid lines | 0 | P: the blind line | catch ledges ≤3 | 15 s |
| Great Tree | 1 | L: the leap | nets | 30–60 s |
| The Organ | 1 | L: the pipes | channels 4 | 30 s |
| Cloud Piers | 1 | L: WR over the void | lower stage 3–4 | 30 s |
| Mast Yard | 1 | L: face top | gully 4 | 40 s |
| Knife Ridge | 1 | L: the notch | WJ gully floor 6 | 40 s |
| Tor Fields | 1 | L: face top | blocks ≤4 | 20 s |
| Sledge Stair | 1 | L: face top | steps ≤3.6 | 20 s |
| The Ways | 1 | L: trigger gap | slab slides you back | 30 s |
| Summit Slabs | 1 | L: the crack | gully | 30 s |

A typical route meets **about 8 lethal cruxes on the island and 6 on the tower**, each visible and committed. Everything else costs time.

---

## 10. The tower: the finale

The run ends at the top of the tower, at **the Last Pier's tended lamp (about 420 m)**. The win gate (`game.js:473-476`, the gate in `region.beacon`) moves there; the summit fire stays as a prop.

### 10.1 Tower skeleton (era-invariant; footprint 13–15 m)

| Floor | Height | Role | Main line | Lethal |
|---|---|---|---|---|
| **F1 Ordinary** | 200–226 | an ordinary structure of the era | stair with landings (V; H 2.0 gaps; C 2.0) → a gallery at 12 with **WR 5.0** along a parapet across a collapsed span → bars (`PITCH`, Ba) 6 m to a ledge at 18 (elbow) → crawl through an opening (Cr) → vault the top's parapet (V) at 24 | **0**: every fall lands ≤6 m below, on landings, the gallery or a lean-to roof |
| **F2 Again** | 226–252 | the first wrongness: the top stage **repeats**, each set back 0.5 m | a column at `PITCH`, 8 m (F); K 3.6 inside; a ledge traverse | 1: the column top |
| **F3 Scale** | 252–280 | each stage **larger** than the one below, overhanging 1 m a side | **lower** under the overhang (Lo); scaffold bars (Ba); **Dy 1.5** round the lip | 1: the throw |
| **F4 Loosening** | 280–305 | the courses **separate**, hovering 0.25 → 0.5 → 1.0 m apart, sky through the walls | hops and catches through the gaps; lattice bars (Ba); crawl (Cr); **WR 5.0** along a big flank | 1: the WR |
| **F5 Coming Apart** | 305–360 | floating pieces of **this run's own zones** in a loose helix, plus a **segmented column or mast** whose gaps grow 0.5 → 1.0 → 1.5 m, with cross-members as a dyno ladder (≤10 throws, rests between) | separation schedule by piece index: H 1.5–2.0 → H 2.5 → LJ 2.9–3.25 → WR 5–5.5; rises 0.5 → C 2.0 → K 3.6 | 2 |
| **F6 Drift** | 360–405 | larger, stranger pieces; the era's recurring objects, enormous or whole; a WJ between two floating fins | the core set as an exam: H, LJ, V, C, K, WR, F, Ba, Cr, WJ | 1 |
| **F7 The Last Pier** | 405–420 | a straight pier, its posts ending in air, the cloud sea 2.5 m below as the sea was at the start; a 5 × 5 head with **the tended lamp** | **LJ ×5** at 2.9–3.0, tops ≥3 m (flow rule) | 1: the last committed chain |

**Net rule (F5–F6).** Every mandatory edge has a net piece ≥3 × 3 m within 6 m below its midpoint, with a way back of ≤2 moves. The exceptions are the section's designated lethal edges, which are over a visible void.

### 10.2 Tower variants

The lower floors are believable for the era; it becomes dreamlike only above them.

| Era | F1 Ordinary (believable) | F2–F4 (wrongness grows) | F5–F6 (floating) | F7 Last Pier |
|---|---|---|---|---|
| **W** | **a granite tor stack**: piled boulders with a ledge-ramp system (the stair), a jutting slab (the gallery), a crack with jammed chockstones (the bars) | the stack keeps piling (again), the boulders grow (scale), then hang apart (loosening) | boulders, pines, driftwood, the Great Tree's crown; **a whale skeleton** whose ribs are the dyno ladder | a line of driftwood logs floating level, moored to nothing |
| **T** | **a drystone broch** (a real drystone tower, here square-stepped 14 m) with an intramural stair, a timber gallery and a **timber beacon frame** on top with its fire | the broch repeats; the beacon frames grow; the stones separate | turf longhouses, boats, the Bell new in its frame; a **mast of lashed logs** as the dyno ladder | a log pier |
| **S** | **a granite masonry tower**: forestair, newel stair, a timber hoarding at 12, string courses, putlog holes at `PITCH` (recesses 0.5 × 0.25 × 0.25, full-class holds), a cast-iron downpipe with brackets, a louvred belfry with **the Bell**, battlements, a lantern with the tended lamp | belfry stages repeat; corbelled stages grow, with a timber scaffold and crane; the courses separate | Saltgrave roofs, the sail loft, the Ship's mast segments | a timber pier |
| **I** | **a brick-and-iron signal tower**: an external iron stair, a cast-iron gallery, rivet-plate panels, a lamp room | the lamp room repeats; the lattice grows; **the iron launch cradle grips the Ship stood on end** (F4's WR flank is its plating, strake visible) | crane jibs, hull plates, the shift Bell; a steel lattice mast | a steel pontoon pier |
| **R** | **the stone tower in ruin**: the S tower with its top fallen, ivy, scaffolding left, inner floors gone (catches are the surviving floor stubs and the rubble cone) | **the fallen stones hang in the air where the collapse froze**, then spread | rusted pieces of the run's zones; **the Bell cracked**, hanging; **the Great Tree whole** (the sapling grown back); the tended lamps | a rotten pier |

Every variant is Euclidean, made of rigid grid-aligned box sets in 90° rotations, and reproduces the skeleton's move sites exactly.

### 10.3 Reveal

- Below the lid the tower is not seen. *(Optional, cut 3:)* a faint glow on the lid's underside over the summit, added after fog in `paHaar`.
- From the break-through upward, the whole tower is drawn by the landmark layer (fog relief, 300 m budget), so it is the goal of every fork above the cloud.
- On the tower, TowerStreamer chunks replace the silhouette by section. After 300 m the cloud sea below appears to rise: this is render uniforms only. `T.cloud`, which drives the music's `above` switch (`game.js:790`), never moves.

### 10.4 Generator and engine

- **Fixed floor order; the seed varies:** footprint, storey heights within their bands, which side the gallery is on, the scale-creep factor, which courses loosen first, mast segment count (5–7), helix radius (8–14), piece count (18–26, drawn from **this run's own zone records**), and pier length (30–40).
- **The Drift planner** is a spine solver like `Harbour.plan`. Rises sum to each section; gaps follow the separation schedule.
- **No voxels.** A **`TowerStreamer`** in `region.js` adds the tower's boxes as **extras** (new kinds `ashlar` and `plate`, plus `beam` and `post`) directly to the World, in 24 m vertical chunks within ±30 m in y of the climber. Holds come from `_ledgesOf`: putlogs, string courses and joints are relief between boxes. Chunk add ≤15 ms.
- **Far LOD:** landmark records per section, handed off through `uTowerLo/Hi`.

---

## 11. Materials and palettes

### 11.1 Look constraints (README, "The look")

- Every face is one flat fill: one main colour, a second where something grows on it, at most one accent.
- Colour changes block by block.
- Inner lines are drawn at real size and fade with distance.
- **Only fire, lamps and hand marks glow.** Glass is a pale fill with a glint stroke.

### 11.2 Materials (K ids; today: rock 0, hold 1, wood 2, stone 3, far 4, glass 5, rope 6)

| Material | K | Inner lines | Eras used |
|---|---|---|---|
| plate (steel) | 7 | seams 1.5–2 m, butts 0.75, rivets | I, R |
| iron | 8 | bolt heads | S, I, R (pegs and rungs in T) |
| brick | 9 | running bond 0.075 / 0.23 | I, R |
| pane | 10 | glazing bars 0.5 | S lanterns, I |
| plaster | 11 | worn joints | S, R |
| turf | 12 | grass blades | T |
| wood, stone, rope | 2, 3, 6 | as today; colour by era | all |

Rust is a colour of plate and iron in the R palette. Bronze uses the bronze palette.

### 11.3 Palettes per era (main / grows / accent). One palette per run

| | W | T | S | I | R |
|---|---|---|---|---|---|
| Rock | `#5d6660` / moss `#6e8b4a` / lichen `#c9b860` | `#646a64` / `#7b8c55` | `#686c68` | `#5f6262` / soot `#4a4a48` | `#626862` / ivy `#4f6e3e` |
| Grass (flower) | `#7d9e56` (thrift `#d99bb2`) | `#8a9a5a` (buttercup `#d9c45a`) | `#83945a` (daisy `#e6e2d2`) | `#6f7d52` | `#6a8448` (fireweed `#c56a9e`) |
| Wood | bark `#5b4a3b` / driftwood `#9c9384` | fresh `#a67c52` / tarred `#3d3129` | weathered `#7b6a57` / oxblood `#7b302b` | creosote `#4a3c30` | rotten `#6a6458` / moss `#5e7a45` |
| Stone | — | drystone `#8b8a80` | granite `#8f8d86` | sooted `#7c7a74` | `#86847c` / ivy |
| Plaster | — | — | limewash `#dcd5c4` / stain `#a7ad8c` | — | faded `#b9b1a0` |
| Roof | — | turf `#76884e` | slate `#515a63` | slate or plate | open |
| Plate | — | — | — | hull `#2d2e31` / red oxide `#8c3e2e` / crane yellow `#d3ad3c` | rust `#a35a3b` / black `#3a3533` |
| Iron | — | `#2b2826` | `#302d2a` | `#3b3936` | rust `#8e4e34` |
| Brick | — | — | — | `#9b5b46` / soot `#4a3a33` | `#8f6250` / moss |
| Bronze (the Bell) | — | bright `#b88a48` | verdigris `#6f917a` | `#6f917a` | `#5d8f7a` |
| Light | the tended lamp only | fire `#ff9a3c` | oil `#ffc46e` | arc `#eef2ff`, riding `#d8453a` | the tended lamp `#ffc46e` |

### 11.4 Engine changes

1. **Cell codes:** `RO` values ≥12 are material cells, `mat = (v − 12) >> 3`, `tone = (v − 12) & 7`. `Draft.put(..., PA.cell(mat, tone))`; `Piece.plate/brick/pane/plaster/turf/iron(...)`.
2. **A `slab` cell flag** (`[nx, nz]`), so built faces get `run.slab` (`terrain.js:995-1002`) and Sb works off-terrain.
3. **Meshing** maps material to K per vertex and bakes the colour from **the run's era palette**. One palette per run means no zone-map palette texture is needed.
4. **Rock palette:** `TerrainD.palette` returns the era's 8 slots. `rock.js` `placeMountain` already uploads 8 slots (`rock.js:206-218`), so it is unchanged apart from TerrainD's own `TIERS`.
5. **Extras gain `mat`.** New kinds: `ashlar`, `plate`, `chain`. Bars take their colour from their material.
6. **Shader inner lines** for K 7–12, with the existing distance fade.
7. **Lamp props** gain `light: 'fire'|'oil'|'arc'|'riding'|'tended'`.

---

## 12. Engine fit and performance

| What breaks (brief §5) | Resolution |
|---|---|
| `placeAt` is band-based | Zone-map + band → `h_<era>_<band>` (35 era looks). `offshore` widens to \|t\| <95 |
| `HNODES` is a linear chain | End-screen map from the graph with the route taken and the era (cut 4: hubs by tier) |
| Cloud tied to `zoneBand[2]` | TerrainD's stretch cliff nearest 0.58·top |
| `findStart` room 26–90 | Room 90–150; two-cliff town |
| The harbour is one s-line | Long Line, Finger Heads and Rooftops become zones on the kit; `bySite` and the grow patch generalise to all zone areas |
| `route()` passes through marks | `route()` returns the canonical path's port polyline; courses, cairns and scenes are suppressed in zone areas |
| 5 waymarks | `findMarks` returns `[]`; landmarks replace them (§6) |
| `TIERS` / palette | TerrainD's own `TIERS`; era palette (§11.4) |
| Water kills below −1.3 | Swim fields (§2) |
| Win at the summit beacon | Win at the Last Pier lamp |
| `piece seq` reshuffles | Per-zone RNG and counters; the skeleton RNG excludes the era |
| No notion of era | `PA.eraOf(seed)`; `Region(seed, kind, {era})`; title, end card and meta show it (§5.1) |

Grid rules hold: every collider is an axis-aligned box; frames are grid axes; pieces are ≤24 m by site centre with ≤12 m spill.

| Budget | Today | Target |
|---|---|---|
| TerrainD constructor | 0.4–0.6 s | ≤1.5 s |
| Worst yield slice | 17–73 ms | ≤40 ms |
| Town tile | 0.5–0.6 s | ≤0.8 s |
| `Region.begin(all)` | 3.4–3.7 s | ≤6 s |
| Tower chunk add | — | ≤15 ms |
| Landmark layer | — | ≤50 k vertices, 1 draw call |
| `npm test` wall | 94 s | ≤150 s (all eras and heavy seeds behind `FULL=1`) |

---

## 13. Build plan (one PR; every phase leaves `npm test` green)

New source files go into `build.js`'s `order`, and new tests into `package.json`. **`t_fells` and `t_seal` pass unchanged in every phase.**

**Era build order: S → I → R → W → T.**
- **Sail** is closest to today's harbour and town and uses existing materials.
- **Iron** adds plate, brick and pane, and the cranes.
- **Ruin** is mostly a **decay pass** over the S and I dressings (remove roofs, rust the palette, break spans while keeping move sites), so it is the cheapest third era.
- **Wild** is rock, logs and trees only (no new materials, but every role needs a natural object).
- **Timber** needs turf and the broch.

**The minimum shippable set is S, I, R.** `ERAS[].built` gates the roll, so a partly built set still plays.

| Phase | Files | Tests |
|---|---|---|
| **P0 Tooling** | `test/reach.js` (patch-graph solver over World boxes; edges from §1); `test/drive.js` (positive and negative drivers for every move in §1, factored from `t_haar.js:44-99` and `t_fells`) | `t_zones.js` start: each driver passes inside its range and its negative fails, on synthetic frames; `reach.js` connects today's shoals and town (1013/2026) and fails a 4.5 m gap with no wall |
| **P1 Water** | `player.js`, `world.js`, `region.js`, `game.js`, `render.js`, `audio.js`, `places.js` (§2.5); `terrain_d.js` `swim` with a provisional field | **`t_swim.js`:** (1) a 3 m fall into deep water enters swim, not death; (2) 10.0 ± 0.1 s immersed gives `'cold'`; (3) out at 6 s and back in kills after about 4 more seconds; (4) rungs at 0.7 from −0.3 can be climbed from the water, rungs at 0.95 cannot; (5) haul-out onto +0.6 works, onto +1.0 fails; (6) slipway walk-out; (7) entry from 13 m survives, from 15 m dies; (8) outside the field, `'abyss'` as before; (9) the Fells: `water` null; (10) determinism. `t_haar` shoal drivers still pass. Probe `p_swim.js` (cold 0, 0.5, 1; underwater) |
| **P2 Landmark layer** | `region.js` (`lands`, `signals`), `render.js` (`landGeo`, `aLand`, fog relief, `uTowerLo/Hi`), `terrain_d.js` (first landmarks: today's lighthouse and tower) | **`t_land.js`:** solids within 0.5 m of real geometry; the mask texel is set after the tile installs; the JS fog mirror matches the shader formula; G4 raycast unit tests. Probe `p_land.js`: the tower seen from the pier at about 90 m |
| **P3 Eras, graph, terrain** | `eras.js` (`ERAS`, `eraOf`, looks, palettes, audio map); `haar_graph.js` (pool, draw, edges, G1–G12, repair, canonical graph, story placement, static distinctness); `terrain_d.js` rescale (summit ~200, 7 stretch cliffs, own `TIERS`, benches per sector, cloud tie, room 90–150); `shell.html` `#title-era`, `game.js` title, end card and meta | **`t_graph.js`** on 500 seeds (≤10 s): all G rules; fallback <5%; determinism; mirrored seeds; ≥3 G3 routes; the canonical graph valid; **`eraOf` uniform over built eras within ±5% on 5000 seeds; the layout is identical across `opts.era` overrides**; static landmark distinctness for every era × tier. **`t_haar` A:** summit 195–205; 7 stretch cliffs; lid 100–120; benches ≥30 × 40 per sector per tier; start at sea; constructor ≤1.5 s. Re-baseline `t_chain`, `t_arm`, `t_room`, `t_mantle`, `t_gen` |
| **P4 Zone kit and materials** | `zones.js` (Place, Spine, sites, keep-outs, roles, Dresser, exits, checks), `materials.js`; `harbour.js` reduced to wrappers; `ruins.js`, `terrain.js`, `rock.js`, `render.js` (cells, slab flag, K 7–12, extras `mat`) | `t_zones`: every MOVE kind built on a frame proves its pair; **dresser equivalence**: a test dresser that intrudes on a keep-out fails the check; material cells grow holds as stone does (`t_room`, `t_gen`); built slab slides a standing body |
| **P5 Looks and mood** | `places.js` era looks; audio beds per era (existing samples); lamp light kinds | every `h_<era>_<band>` look exists; `placeAt` returns the right zone at each port (3 seeds). Probe `p_eras.js`: the quay and the Gauge in each built era |
| **P6 Sea skeletons + S dressing** | `zones_sea.js` (Long Line, the Guard, Finger Heads, Crane Basin, Graving Docks, Spit, Fish Quay, Pier Head) | **`t_haar` B (1013, 2026, 7):** `reach.js` connects every sea path; every check pair proves its tag; W1–W5; L1–L2 (catches rejoin at or before the edge); G4 at the Guard and the Quay |
| **P7 Town, T1 + S** | `zones_town.js`, `zones_hill.js` (part), the Fold | as P6, plus the Scree (walk-only) and L3 riser ledges |
| **P8 T2, T3, lid + S** | `zones_hill.js`, the Gauge | as P6, plus G7 |
| **P9 T4–T6 + S** | `zones_high.js`, Tower Foot | as P6, plus full-island reachability on every path for 3 seeds (≤40 s; `FULL=1` 20 seeds); G12 on built geometry |
| **P10 Tower (S)** | `tower.js` (skeleton + S variant), `TowerStreamer`, tower landmarks, the win gate, render-only cloud rise | **`t_tower.js`:** F1 has no lethal edge; the separation schedule is monotone; every mandatory edge driven; net rule; chunk add ≤15 ms; pieces from this run's zones; win at the pier head |
| **P11 Iron** | I dressers for every place, hub and the tower | per place: **dresser equivalence** against the skeleton (no re-driving); W2 exits for I water objects; G4 on the I variant (3 seeds); a probe per tier |
| **P12 Ruin** | R dressers (decay pass over S/I plus R objects) | as P11 |
| **P13 Wild** | W dressers | as P11 |
| **P14 Timber** | T dressers, turf material, the broch | as P11 |
| **P15 Story and polish** | recurring objects per era (§5.3), graph map, era meta, README "How the Haar is made" | story placement per seed and era; G9 on built geometry; yield costs; `npm test` ≤150 s (default runs S plus the rolled era of each test seed; `FULL=1` runs all built eras) |

### Cut first (in order, if the PR must shrink)

1. Timber (P14), then Wild (P13). Ship with S, I, R.
2. The Mast Yard place (T4 draws the Tree + 2 of 2).
3. Era audio beds beyond today's (keep the mood by look alone) and the lid-underside glow.
4. The render-only rising cloud.
5. The graph map (a linear map by tier).
6. F5–F6 length: 100 → 60 m, and drop the F6 object set piece.
7. Inner-line patterns (keep only brick and plate joints).
8. The island rescale (last resort; Q1).

**Never cut:** swim exits (W1–W5), the landmark layer and G4, the proof rule and dresser equivalence, the lethality rules, `t_graph`, and `reach.js` reachability.

---

## 14. Open questions (need the user)

1. **Island rescale.** Raising the summit from about 125 to 200 m and the radius from 380 to 500 m re-baselines every Haar-run test (`t_arm`, `t_chain`, `t_room`, `t_mantle`, `t_gen`) and carries much of the PR's risk. Accept it, or keep 125 m and get the length from longer zones and the tower only (a run of about 55–70 minutes)?
2. **Shipping with three eras.** If the PR must shrink, is S, I, R a good first release (Wild and Timber to follow), or would you rather have Wild in the first set, since it is the most different to play?
3. **Accents.** Crane yellow, oxblood, red oxide and fireweed pink as accents, and the arc lamp's cool white beside the warm lamps: acceptable within the muted look?
