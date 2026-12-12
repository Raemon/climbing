# The Haar, redesigned: level-design document (v2)

*Scope: the default island only (`terrain_d.js`, `harbour.js`, plus new zone, era, tower and material modules). The Fells stay as they are.*
*Status: design only. No source has been changed. This document stands alone; it replaces v1 (`haar_design_v1.md`) and keeps what still works from it.*

## Decisions folded in

From the v1 round:
1. The Haar is redesigned in place. The Fells are untouched.
2. Branching is a **braided web**. Each altitude tier offers 2–3 zones that cross-link sideways, and routes split and rejoin at hubs.
3. The graph is **seeded**. The seed picks the zones and their connections from a pool bigger than any one run uses. Validity rules guarantee ability coverage and fork visibility on every run.
4. The **tower** is Euclidean throughout. Its first floors are a believable built tower. Above them it grows more dreamlike and breaks into floating pieces, further apart and stranger the higher you go. It never becomes non-Euclidean.

New in this round:
5. **Story: the same island at different points in its history.** Each zone shows the island in one **era**. The route you choose is also a choice of which histories you walk through. Recurring objects let the player piece the timeline together without any text (section 2).
6. **Much longer run.** The island summit rises from about 125 m to about **200 m**. The town and shipyard are about twice as long, and the tower climbs to about **420 m**. Lamp stations give rest beats and checkpoints (section 3). Whether a checkpoint can bring you back after a death is left as open question Q1, because it changes the one-life rule.
7. **Materials.** Each zone uses the materials and palette of its era: steel hulls, timber, brick, glass, rope, iron, turf, plaster. All of it stays within the hand-inked flat-vector look (section 8).
8. **Delivery is one big PR.** Section 11 gives the build plan: ordered phases, the files each one touches, what its tests assert, and what to cut first.

## What changed from v1, at a glance

| Area | v1 | v2 |
|---|---|---|
| Story | One history told in five layers, in order, as you climb | **Five eras of the same island**. Below the cloud, climbing takes you back in time. The tower then climbs forward through all of them. A Ruin (the future) seam cuts through the island. |
| Scale | Summit 125 m, tower to about 300 m, 4 hubs | Summit 200 m, tower to about 420 m, **6 island hubs plus Tower Foot**, 9 lamp stations, about 65–95 min |
| Zones | 24-zone pool, each in one guise | About 30 zone kinds. Many are **dual-era**: one generator with two era dressings. 20–22 zones per run. |
| Route colours | Guild tints (red, ochre, white) on lamps and fingerposts | Routes are read by **era light signatures** (fire, oil lamp, arc lamp, none). The single tended lamp is the one era-less light. Q5 from v1 is mostly dissolved. |
| Move budget | Some ranges did not force the move | Corrected from the tech brief's measurements: kick lips 3.25–3.75, hold ladders ≤0.8 apart, dyno gaps 1.2–1.8 (section 0) |
| Materials | Stone, rock and wood only | 6 new material ids, cell material codes, and a zone-map palette (section 8) |
| Tower | Built from the yard | **The timeline stacked**: tor, timber beacon, stone tower, iron cradle, ship on end, then the eras coming apart |

---

## 0. The move budget

All numbers come from `PA.TUNE` (`src/player.js`) and from the measurements in the tech brief (§2). Gravity is 22 m/s². Where v1 differed from the measurements, v2 follows the measurements; these rows are marked **(fixed)**.

| Move | Engine fact (measured) | Design range for a *mandatory* instance |
|---|---|---|
| **Run** | walk 2.8, run 6.2 m/s, about 0.7 s (about 3 m) to reach full run | Committed jumps need **≥4 m of run-up**, or a landing from the previous running jump on a top **≥2.5 m long** (the "flow rule") |
| **Hop** (H) | running jump clears 3.9 m level | gap **1.5–2.5**, rise −0.5…+0.5 |
| **Long jump** (LJ) | 3.9 level; 4.3 at −0.5; 4.8 at −1.25 | **2.75–3.25** level, up to 3.5 with a ≥1 m drop |
| **Drop** (D) | | gap 1.5–2.5, fall 0.5–1.25 |
| **Step** | auto step 0.52 | stairs of 0.25–0.5 |
| **Vault** (V) | edge 0.4–1.25 over the feet, crouch room 1.0 | **0.75–1.25** |
| **Catch** (C) | edge 1.25–2.1 over the feet; standing-jump catch reaches a top 3.15 over the ground | **1.5–2.75** over the take-off ground |
| **Kick** (K) **(fixed)** | once per airtime, about +0.7–0.9 m; a running jump plus kick reaches a top of **4.0 m** | lips **3.25–3.75** over the take-off ground. v1's 2.5–3.4 could be caught without a kick. |
| **Face climb** (F) **(fixed)** | hand-over-hand step **≤0.8 m** vertical; sills 0.9–1.25 apart cannot be climbed hand over hand | hold or sill ladders **0.6–0.8** apart vertically, columns 0.75–1.0 apart. Wider spacings are dyno or kick-catch, never F. |
| **Wallrun** (WR) | ≥3.6 m/s entry, wall ≥1.9 over the take-off, ≤0.85 m to the side; **measured max gap 10.5 m** | gap **4.5–6.0**. The wall runs from 4 m before the gap to 3 m past it, 2.5–4 m over the deck, with a level 4.5 m run-up beside it (`Harbour.wallrun`). |
| **Wall-jump** (WJ) | off a wallrun: horizontal ≥6.4, vy 6.6; level landing 4.5 m out from the wall | lanes **2.0–3.5** between parallel walls, or an angled jump-off to a second fin 3.5 m away |
| **Crawl** (Cr) | clearance 1.00, 1.4 m/s | holes **1.25** tall (1.5 at the mouths), 1.0–1.5 wide, 1.5–8 m long |
| **Slide** (Sl) | starts >4.4 m/s, carries about 4 m | underside **1.2–1.4**, ≤3 m deep, ≥4 m run-up |
| **Roll** (Ro) | hard landing >3.6 m fall; death ≥9.5 m; rolled death ≥14 m | roll-advised drops 3.5–6; **mandatory roll drops 9.5–12** (only onto ground, never next to an edge) |
| **Dyno** (Dy) **(fixed)** | measured 2.5 m straight up hold to hold, 3.9 sideways | throw gaps **1.2–1.8** vertical, or 2.0–2.8 sideways |
| **Bar** (Ba) | thin boxes are hand-only; a jump catches a bar about 2.15 over the take-off; no swing physics | rungs 0.75–0.8; monkey bars 0.6–0.9 apart |
| **Lowering** (Lo) | crouch at a lip, take the edge | onto anything ≤1.0 m below the hang |
| **Elbow rest** (ER) | a top ≥0.26 deep; strain 0.006/s | ledges 0.5 deep every ≤8 m of sustained climbing |
| **Slab** (Sb) | stepped faces 0.22–0.42 in per step; not standable | greased ways, capsized flanks, natural slab |
| **Balance** (Bl) | | tops ≤1.0 wide, ≥6 m long |
| **Water** | feet below y = −1.3 is death | open water always kills. Dry docks, pits and quarry floors can be climbed out of. |

**Core set.** Every complete route (tower excluded) has at least one **mandatory** instance of each of H, LJ, D, V, C, K, WR, Cr, F, Ba.
**Signature moves:** WJ, Sl, Ro, Sb, Lo, Dy, Bl, ER. They give each route its character.

---

## 1. Shape of the new island

### 1.1 Altitude plan (TerrainD only; targets for `bands()` with its own `TIERS`)

| Tier | Altitude | Stretch cliff at its top | Notes |
|---|---|---|---|
| **Sea** | −8 … 14 | | Start pier at s ≈ −230 (today −150). Long Line about 180 m. |
| **Town** | 0 … 34 | Town Step 9–10 m (lower town to upper town at 14–18), then Town Cliff 12–14 m to the **lip at 32–36** | The shore room grows from 26–90 to **90–150 m**. |
| **T1** | 34 → 62 | 9.5–12 | Hub **The Fold** at the top (62) |
| **T2** | 62 → 90 | 9.5–12 | |
| **T3** | 90 → 116 | stretch cliff 3; **the cloud lid lies at 104–116** | Lid at about 0.58 of the summit height (today about 0.55) |
| **T4** | 120 → 146 | 9.5–12 | Hub **The Gauge** at the bottom (118–120), in clear air |
| **T5** | 146 → 174 | 9.5–12 | Hub **The Saddle** at the top (174) |
| **T6** | 174 → 200 | | Summit dome, pad r 9 → **Tower Foot** |
| **Tower** | 200 → about 420 | | Section 7 |

- The island radius grows from about 380 to about **500 m**. The summit target is 195–205 m.
- There are 7 stretch cliffs, counting the two town cliffs, against 4 today. TerrainD gets its own `TIERS` and `zoneBand`.
- Ordinary risers stay 6–8.5 m; band heights stay 9.5–13 m. These are proven to climb.
- Flank fields (Fells pillars and fissures) are placed by TerrainD per tier:
  - **pillar fields** on one flank of T1 and one flank of T4;
  - **fissure fields** on one flank of T2 and one flank of T5;
  - an **overhang flank** on T1 and T2;
  - a **ridge crest** through T5 into T6.
  Zones that need them are drawn only where they lie.

### 1.2 Run length and pacing (estimates for a competent first run)

| Segment | Altitude | Mandatory path | Est. time | Lamp station at its end |
|---|---|---|---|---|
| Pier head → Long Line → Guardship | 2–7 | about 220 m | 4–6 min | **L1 Guardship** |
| Sea side zone → Fish Quay | 0–14 | 90–120 m | 4–6 min | **L2 Fish Quay** |
| Town (lower town, Town Step, upper town, Town Cliff) | 0–34 | 180–260 m | 8–12 min | **L3** at the lip (each town zone's exit) |
| T1 → The Fold | 34–62 | 120–180 m | 6–9 min | **L4 The Fold** |
| T2, T3 and the cloud lid → The Gauge | 62–120 | 200–280 m | 12–16 min | **L5 The Gauge** |
| T4, T5 → The Saddle | 120–174 | 200–260 m | 10–14 min | **L6 The Saddle** |
| T6 → Tower Foot | 174–200 | 80–120 m | 4–6 min | **L7 Tower Foot** |
| Tower: believable floors | 200–300 | about 150 m | 7–10 min | **L8 The Belfry** (about 250 m) |
| Tower: coming apart, Drift, Last Pier | 300–420 | about 250 m | 8–12 min | (end) |
| **Total** | | **about 1.6–2.1 km** | **about 65–95 min** | 9 stations |

For comparison, today's polyline from start to summit is about 545 m.

### 1.3 Rest beats and checkpoints

**Lamp stations.** "The lamp" is the pier-head lamp: one design that appears in every era, even before people. It is the one thing outside time (section 2.5). A station is:
- A **safe patch** ≥6×6 m, level, with no lethal edge within 3 m of the lamp and no drop >3.5 m within 1.5 m of its rim.
- A seat: an elbow-height ledge, a bollard, a cradle beam, something to lean on.
- Stamina regenerates at the ground rate. The music falls back to the held chord (`music.js` already does this standing still).
- A **long view**: every station is placed as a viewpoint over the fork ahead. Stations double as the fork-visibility viewpoints of rule G4.
- On arrival the lamp **flares** (it brightens for 2 s and stays a little brighter). This marks it as visited, and it is all the UI there is.

**What a station does (proposal; Q1 decides the death rule):**
- **Bivouac: save and resume (keeps the one-life rule).** Each visited station saves `{seed, world, station id, clock, stats, path}` to localStorage. Closing the page and coming back resumes at that station, alive. The world regenerates from the seed, which is deterministic. This is needed at 65–95 minutes whatever Q1 decides.
- **Option A, strict.** A death ends the run, as today. Stations are only rest and save.
- **Option B, Redpoint (recommended).** After a death, the end card offers **"From the last lamp"**. The run continues from there with its fall count kept. The finish card grades the ascent:
  - **Onsight**: no falls (the game's name, and the climbing term for a clean first try);
  - **Redpoint**: finished with falls, showing the count.
  This keeps one life as the standard of a perfect run without making a 90-minute climb unplayable.
- **Option C, limited.** One "spare" per hub segment, spent on a death.

**Rest beats inside zones.**
- **G9 (pace rule):** no mandatory line has more than about 60 s (estimated) between safe patches ≥2.5×2.5 m.
- Every zone follows the shape **warm-up → crux → breather → exit**. The crux is never within 15 m of a station.
- **Elbow rests** come every ≤8 m of sustained climbing, as in v1.

---

## 2. Story: one island, five times

There are no words in the world: no painted names and no notes. Everything is told by objects, materials, light, orientation and absence.

### 2.1 The eras

| Era | Code | What the island is | Built materials | Light signature (glowing things) | Sound bed |
|---|---|---|---|---|---|
| **Wild**: before people | **W** | Basalt, pine forest, seabird cliffs, the Great Tree, thrift on the cliffs. Nothing made, except the tended lamp. | none | **no light** (the tended lamp aside). Landmarks are silhouettes and wheeling birds. | wind, seabirds, surf; no horn |
| **Timber**: first fires | **T** | First settlers: turf houses, a stave chapel, fish racks full, a timber beacon on the summit | fresh and tarred timber, turf, hemp rope, drystone | **open fire** (flicker, orange) | gulls, fire crackle, adze knocks |
| **Sail**: Saltgrave | **S** | The stone town at its height: chapel tower and bell, sailing ships, the lighthouse, quarries, ropewalk | granite, limewash, slate, weathered timber, rope, bronze | **oil lamp** (steady, warm; today's lamp colour) | bell, gulls, horn, rigging creak |
| **Iron**: the Yard | **I** | The shipyard's industrial prime: steel hulls, cranes, rails, brick sheds, glass roofs. Late in it the sea fails and everything starts to point uphill. | steel plate, iron, brick, glass panes, rope, timber | **arc lamp** (steady, cool white, wide halo), with a red riding light on cranes | foghorn, distant hammering, steam |
| **Ruin**: after | **R** | Long after everyone left (upward, by the launch): rust, fallen roofs, ivy, fireweed, saplings. The lamps are still lit. | rusted steel, rotten timber, faded plaster, verdigris, broken panes (frames only) | **only the tended lamp** | wind, creak, gulls, silence; the bell, once, far off |

Order in time: **W < T < S < I < R**. The *launch* (the Exodus: the islanders hauling the Ship uphill and launching it into the cloud, the "Upper Sea") is the event between I and R. Its works (the Ship-Road, the Incline, the Cloud Piers, the Ways) are seen only abandoned, in Ruin zones.

### 2.2 How eras are distributed: the time map

The distribution is **mixed**. Altitude sets the drift, sector sets the choice, and one seam carries the future.

1. **Altitude is depth in time (below the cloud).** The higher you climb on the island, the further back you go:
   - the shipyard at sea level is the Iron prime;
   - the town is Sail;
   - the hills are Timber;
   - just under the cloud, and everywhere above it, is the island before people.
   The rock is layered the same way: old at the bottom of the history and old at the top of the climb. This gives the run its arc, from the busiest island into the emptiest.
2. **Sector is the route's history.** Each tier offers zones in **≥2 different eras**. One flank tends to run one step older than the centre (the "elder flank"), so choosing a sector is choosing a history.
3. **The Ruin seam is the future.** Ruin zones (R) can appear at any tier, but in short runs (≤2 consecutive on any path). They carry the Exodus relics up the island: the yard's wrecks, the empty town, the haul road and the incline, the piers built over the cloud, the launching ways.
4. **The cloud lid is the great threshold.** Above it, the island is Wild except where the Ruin seam's Exodus works climb on toward the summit.
5. **The tower runs time forward.** It stands on the Wild summit and stacks every era in order (section 7):
   - the tor (W);
   - the timber beacon frame (T);
   - the stone tower (S);
   - the iron launch cradle with the Ship stood on end (I);
   - then the eras **come apart** into floating pieces (all eras jumbled);
   - the Ruin future;
   - and finally the Last Pier, which is the start.

   **The island takes you down through history; the tower takes you back up through all of it and out past its end.**

**Era windows per tier** (the eras a zone there may take):

| Tier | Window | Typical centre / elder flank / seam |
|---|---|---|
| Sea | **I, S, R** | I / S / R |
| Town | **S, T, R** | S / T / R |
| T1 | **S, T, R** | S or T / T / R |
| T2 | **T, W, R** | T / W / R |
| T3 (+ lid) | **T, W, R** | T or W / W / R |
| T4–T6 | **W, R** | W / W / R |
| Hubs | **palimpsest** (2.4) | |

### 2.3 Thresholds: how one era gives way to another, in this engine

The rule (**E4**): **an era boundary never runs across open, level, visible ground.** It always coincides with one of the following.

| Threshold | Where | How it reads | Engine |
|---|---|---|---|
| **Riser top-out** | every up-edge | You climb a cliff in one era and mantle over the lip into another. From the foot the bench above is invisible, and the mantle is the reveal. This is the most common and the most natural threshold. | The zone map changes at the lip line. `placeAt` changes when you stand on the top. Look blend 1.5 s. |
| **Haar veil** | side-edges and forks below the cloud | Visibility is already about 35 m. At an era seam the haar **thickens** in a band 10–15 m wide, so the other era shows only as silhouettes and its light signature. Crossing the band, everything greys out, then resolves into the other time. | Per-zone look `fog` plus a seam fog bump: `lookTarget` blends by the distance to the seam, from the zone map. |
| **Doorway / arch / tunnel** | town and hub exits, cave routes | A framed opening: the ropewalk gable door, the graveyard gate, a sea cave, a whalebone arch, a ship's gunport. Through it you see a small slice of the other era. | Geometry changes material at the door plane. The aperture is small, so the mismatch reads as a view through, not as a seam. |
| **Crevasse, ridge crest or fault** | clear air above the cloud | Two eras face each other across a natural divide. From the Gauge you can see the Wild flank and the Ruin seam's piers on either side of a gully. **This is intended**: the one place where two times are seen at once, in full light, framed by the land. | Seams follow crevasse lines and ridge crests, which the zone layout snaps to. |
| **The cloud lid** | the T3 → Gauge crossing | Inside the cloud nothing has an era (grey). You break through into the time before people, with the tower standing impossibly on the summit. The music's existing riser and impact fire here. | Existing cloud layer. Lid overlays are era-dressed (section 5). |
| **Air** | the tower's dreamlike floors | Pieces of different eras float apart. The gap between them is the threshold. | Rigid pieces |

**What swaps with the era:** materials and palette (section 8), ground cover (grass, flower colour, moss or ivy), fog density and haze colour, light signature, audio bed, the far tower smear (2.5), and bird life. **What never swaps:** the rock's shape, the risers, the sea, the cloud's height, the lamp, and the tower's silhouette above the cloud.

### 2.4 Hubs are palimpsests

Hubs are where braids from different eras rejoin. They are drawn in **era-invariant materials**: bare rock, old granite blocks, sea-worn stone. On them lie layered traces of every era that touches them, and each exit lane is dressed in its destination's era through a threshold.

| Hub | Its invariant core | Traces of each era |
|---|---|---|
| **H1 Guardship** (sea) | A huge hulk moored across the Line | Timber hull (S), a steel deckhouse bolted on (I), rust streaks (R); the Bell hangs here in I (2.5) |
| **H2 Fish Quay** | granite quay and market posts | Turf-and-timber stalls (T) beside stone arcades (S), iron rails let into the cobbles (I), a fallen roof beam (R); a fingerpost |
| **H3 The Fold** (62) | a drystone sheepfold on a broad bench | Turf (T), dressed coping (S), a rusted sledge runner (R) |
| **H4 The Gauge** (118) | a natural basalt column 12 m tall | Notches cut by people (S, I), a notch higher than the column (R) |
| **H5 The Saddle** (174) | a col between two tors | bare (W), a cairn of ballast stones (R) |
| **H6 Tower Foot** (200) | the summit tor | The iron launch cradle bolted to the Wild rock: the tower's foot (section 7) |

### 2.5 Recurring objects: the timeline told without text

Five "story chains". Each is one object shown at a different stage in each era. A player who meets the Bell new in a timber frame, then green in a stone belfry, then cracked in an empty square has read the history.

| Object | W | T | S | I | R | Tower |
|---|---|---|---|---|---|---|
| **The Great Tree** | Alive: a 35 m pine above the cloud (T4), the island's tallest thing | Felled: a stump 3 m across, with its trunk squared into a **keel timber** on trestles beside it | The stump is the boatyard's chopping block, ringed with adze marks | The stump is paved round with brick in the yard square, the one old thing kept | A **sapling** grows from the stump | Whole again, floating, its roots hanging in air (F6) |
| **The Ship** (24 m; raked stem block, raised quarterdeck, an **oxblood strake** band) | — | Its keel laid on the beach by the stave chapel, made from the Tree | In frames in the graving dock, then afloat at the moorings with masts | Masts pulled, re-plated in steel to the strake, fitting out in the crane basin | Capsized on the breakers, or its broken half on the Ship-Road | **Stood on end** in the launch cradle (F3–F4), then in pieces in the Drift |
| **The Bell** | — | Cast in the Bell Gardens' pit: bright bronze in a timber frame by the stave chapel | Green in the Bell Tower's belfry | The belfry is empty; the Bell hangs on the Guardship as the yard's shift bell | Fallen and cracked in the empty square, ivy through the headstock | **Enormous**, hanging from nothing; you climb inside it (F6). It tolls when touched. |
| **The Tower** (the summit's stages) | The bare tor | A timber beacon frame with a fire | A stone tower with a lamp | An iron lattice cradle | A broken stump, but its lamp still lit | Every stage stacked: the whole tower |
| **The Lighthouse** (off the Long Line) | Bare rock | A fire basket on the rock | The stone tower (today's lighthouse) | An electric lantern; the beam sweeps | Dark: lantern glass broken, frame only | — |

Smaller recurring tells, one or two per zone, never a monologue:
- **Graves.** A few cairns facing the sea (T); rows facing the sea by the chapel (S); sailors' graves with anchor stones, the newest rows facing the **mountain** (I); full and overgrown, the last row half dug (R).
- **The cloud line.** No notches (W, T); the first notches (S); notches rising (I); a notch cut *above* the column's top on a lashed pole (R): the cloud rose past it.
- **Everything points up** (late I and R only): crane jibs slewed to the summit, slipways running inland, telescopes aimed at the lid.
- **Doors left open and tables set** (R): people left in good order, as if for a voyage.

**The far tower smear.** Below the cloud the tower is never seen, only a glow on the lid's underside. Its colour follows **the era of the zone you stand in**, which is the tower's stage in that era:
- W: none;
- T: a flickering orange;
- S: a steady warm glow;
- I: white with a red point;
- R: a faint warm glow (the tended lamp).

This is a render-side uniform from the current zone. It is cheap, and it is the clue that the summit has had a different structure in every time.

**The tended lamp.** The lamp is the same everywhere, in every era, including the Wild, where there should be no one to light it. It marks every station and every lid line. The game never explains it. Q3 covers the ending, in which the lamps you lit form a line.

### 2.6 Story coherence rules (checked per seed; section 4.3)

- **E5 Monotone time below the cloud.** Along any up-edge, the era of the next non-R zone is the **same or older** than the last non-R zone's. Hubs are transparent to this rule.
- **E6 Short futures.** No path has more than **2 consecutive R zones**, hubs counted. R zones never form a hub.
- **E7 Every route crosses time.** Every source-to-Tower-Foot path passes through **≥3 distinct eras**, tower excluded.
- **E8 Each era appears.** On every seed, each of W, T, S, I and R is on **≥1** route.
- **E9 One stage per era.** A story-chain stage appears **at most once** per seed: there is one Bell per era. If two zones share an era, only one of them shows that era's Bell.
- **E10 Timeline completeness.** Across the seed's island, each of the Bell, the Ship and the Tree shows **≥3 of its stages**. Every route sees **≥2 stages of ≥3 chains**. The tower always shows all of them, so a player who took the thinnest route still sees the whole timeline at the end.

---

## 3. The zone graph

### 3.1 Vocabulary

- **Zone**: a parametric generator about **60–120 m** across (v1: 40–90) in one tier and one sector. It has an **era**, chosen from its legal eras and the tier's window.
- **Hub**: a palimpsest convergence with a lamp station and a fork viewpoint. There are 6 island hubs (H1–H6) plus the Pier Head start (H0).
- **Lamp station**: L1–L9. Each hub is one. Tier exits without a hub (the lip at 34) get a station in each zone's exit landing.
- **Edges**:
  - **Up**: into the tier above, through a riser (a top-out threshold).
  - **Side**: a lateral cross-link at the same tier, with a threshold if the eras differ.
  - **Hub**: into or out of a hub.
- **Sector**: L, C or R from the town's bearing (C = ±20°, L −20…−70°, R +20…+70°). A seed coin mirrors it.

### 3.2 The pool

Era codes in brackets list a zone's **legal eras**. A zone with two is one generator with two dressings: the *same place in two times*.

| Tier | Pool (sector constraint) [eras] | Picked per run |
|---|---|---|
| **Sea** (−8…14) | **The Long Line** (C, *always*) [I, S]; **Finger Heads & Mole** (C) [I, S]; **Crane Basin** (L/R) [I]; **Graving Docks** (L/R) [S, I]; **Breakers' Beach** (L/R) [R]; **Drowned Yard** (L/R) [R] | Line + 2–3 of the rest, in ≥2 eras |
| **Town** (0…34) | **Rooftops** (C, *always*) [S]; **Ropewalk & Fish Hoist** (L/R) [S]; **Chapel & Smugglers' Cut** (L/R) [T, S]; **Cooperage & Smokehouses** (any) [T, S]; **Empty Saltgrave** (L/R) [R]; **Scree** (far L/R, *always*, walk round) [W] | Rooftops + 2 + Scree, in ≥2 eras |
| **T1** (34→62) | **Saltpans / Basalt Organ** (pillar flank) [S, T / W]; **Quarry Rifts** (fissure flank or any) [S]; **Eggers' Cliff / Bird Cliff** (overhang flank) [T / W]; **Peat Cuttings** (any) [T]; **Ship-Road** (any) [R] | 3 of 5 |
| **T2** (62→90) | **Bell Gardens** (any) [T]; **Kiln Terraces** (any) [T]; **Shieling** (any) [T]; **The Rifts** (fissure flank) [W]; **Bird Cliff** (overhang flank) [W]; **The Incline** (straight fall line) [R] (spans T2 and T3 into the lid) | 2–3 of 6 |
| **T3** (90→116) | **Pine Wood** (any) [W]; **The Felling** (any) [T]; **Tarn Steps** (any) [W] | 2 of 3 (the Incline fills a sector if drawn) |
| **Lid** (104–116) | Overlays by the era of the zone below: **Water Line** [W], **Bell Line** [T, S], **Lamp Posts** [any], **Fixed Rail** [R] | automatic |
| **T4** (120→146) | **The Great Tree** (any; one per seed) [W]; **Basalt Organ** (pillar flank) [W]; **Cloud Piers** (flank over the open cloud) [R]; **Mast Yard** (any) [R]; **The Watch** (any) [R] | 2–3 of 5 |
| **T5** (146→174) | **Knife Ridge** (ridge crest) [W]; **Tor Fields** (any) [W]; **Ropewalk Ridge** (ridge crest) [R]; **Sledge Stair** (any) [R] | 2–3 of 4 |
| **T6** (174→200) | **Summit Slabs** (any) [W]; **The Ways** (C) [R]; **Ossuary Terraces** (any) [R] | 2 of 3 |
| **Summit** | **Tower Foot** → **The Tower** | always |

Each run uses about **20–22 zones** from a pool of 31 kinds (about 40 kind-era pairs). Kinds with "/" are one generator under two names.

### 3.3 Example seed (side elevation; altitude up, sectors across)

```
 ALT m    LEFT                              CENTRE                               RIGHT
 ~420                                  [F7 THE LAST PIER]  (= the start pier, its lamp)
 300-410            ·   [F5 COMING APART: eras jumbled]  ·   [F6 DRIFT: Ruin, the Bell, the Tree]   ·
 280-300                               [F4 HULL STOREYS (I)]
 252-280                               [F3 IRON CRADLE: the Ship on end (I)]
 228-252                               [F2 STONE TOWER (S)]  ... L8 Belfry ~250
 210-228                               [F1 BEACON FRAME (T)]
 200-210 =========================((H6 TOWER FOOT: tor + cradle)) L7 ===========================
 174-200  [Summit Slabs W] <---side--->  [THE WAYS R]
            ^         ^____________________^      ^____________________________
 174 ====================================((H5 THE SADDLE)) L6 ==============================
 146-174  [Knife Ridge W] <-side->     [Sledge Stair R] <-side->  [Tor Fields W]
            ^       ^_________________^       ^________________________^   ^
 120-146  [Great Tree W]  <--side-->   [Basalt Organ W]  ··gully··  [Cloud Piers R]
            ^                             ^                              ^
 118 ====================================((H4 THE GAUGE)) L5  (break-through: music turns major)
 104-116 ~~~[Water Line W]~~~~~~~~~~~~~~~~[Fixed Rail R]~~~~~~~~~~~~~~~~[Bell Line T]~~~ CLOUD LID
 90-116   [Pine Wood W]                     | THE                         [The Felling T]
            ^                               | INCLINE R                       ^
 62-90    [The Rifts W]  <--side-->      [THE INCLINE R]  <--side-->    [Bell Gardens T]
            ^___________________________________^____________________________^
 62 ====================================((H3 THE FOLD)) L4 ================================
 34-62    [Saltpans S] <----side---->   [SHIP-ROAD R]  <----side---->  [Eggers' Cliff T]
            ^      ^__________________^       ^______________________^       ^
 34 lip   (L3: Hoist wheelhouse)    (L3: Bell Tower top)       (L3: shrine hatch)
 0-34     [Empty Saltgrave R] <-side-> [ROOFTOPS S] <-side-> [Chapel & Cut T]   ...Scree
            ^______________________________ ^ __________________________^
 2-4                                  ((H2 FISH QUAY)) L2
            ^                               ^                            ^
 -8-14    [Breakers' Beach R]      [FINGER HEADS & MOLE I]        [Graving Docks S]
            ^_______________________________^____________________________^
 3-7                                  ((H1 GUARDSHIP)) L1
 2-7                                  [THE LONG LINE I]  (180 m, dead straight)
 2.5                                  (H0 PIER HEAD) START, the lamp
```

The elder flank is on the right and the Ruin seam on the left on this seed; a coin mirrors them.

Up-paths counted across hubs: sea and town to T1 (5 strands after the quay) × T2/T3 (3) × T4/T5 (5) × T6 (2) = **150 strands from the quay**, × 3 sea choices = **450**.

### 3.4 Three example routes on this seed

| Route | Sea | Town | T1 | T2–T3 | Lid | T4 | T5 | T6 | Eras walked |
|---|---|---|---|---|---|---|---|---|---|
| **R1 Down Through Time** | Line → Graving Docks (S) | Chapel & Cut (T) | Eggers' Cliff (T) | Bell Gardens → Felling (T) | Bell Line | Great Tree (W) | Knife Ridge (W) | Summit Slabs (W) | **I → S → T → W**: the whole history backwards, ending in the Wild |
| **R2 The Exodus Road** | Line → Finger Heads (I) | Rooftops (S) | Ship-Road (R) | Incline (R) | Fixed Rail | Basalt Organ (W) | Sledge Stair (R) | The Ways (R) | **I → S → R → W → R**: the prime, the town, then the abandoned haul up with a glimpse of the Wild |
| **R3 After, then Before** | Line → Breakers' (R) | Empty Saltgrave (R) | Saltpans (S) | Rifts → Pine Wood (W) | Water Line | Cloud Piers (R) | Tor Fields (W) | The Ways (R) | **I → R → S → W → R**: the end first, then deep time |

Checks on these three:
- Monotone non-R eras (E5): R1 I,S,T,T,T,T,W,W,W ✓; R2 I,I,S,W ✓; R3 I,S,W,W,W ✓.
- R runs (E6): R1 has none; R2 has Ship-Road + Incline (2), then Sledge Stair + Ways (2); R3 has Breakers' + Saltgrave (2) ✓.
- Story chains, Bell: R1 sees it new (Chapel, T); R2 sees it in the belfry (Rooftops, S) and on the Guardship (I); R3 sees it fallen (Saltgrave, R) and on the Guardship.

---

## 4. Seeded generation and validity rules

### 4.1 Pipeline (once per seed, beside `findStart`, before any tile grows)

1. **Terrain facts.** `TerrainD` gives the bands, the flanks (pillar, fissure, overhang, ridge, open-cloud), the shore bearing, the town room and the cloud lid.
2. **Sectors and mirror coin.** The coin also picks which flank is the **elder flank** and which carries the **Ruin seam** bias.
3. **Draw zones** per tier, by weight, honouring sector constraints and the era window. Each draw is a `(kind, era)` pair. Weights favour R on the seam flank and the older era on the elder flank. Each tier is redrawn until it holds ≥2 eras.
4. **Draw edges.**
   - Every zone gets ≥1 up-edge into the tier above.
   - Neighbouring sectors get a side-edge with probability 0.7, ≥1 per tier.
   - Edges into a hub are automatic.
   - An up-edge may reach a non-adjacent sector only through a hub.
   - Up-edges that break E5 are not drawn.
5. **Validate** the structure and the eras (4.2, 4.3).
6. **Assign story tokens.** A bipartite matching assigns chain stages to zones whose kind can host them in their era (each zone's beat table lists them), to satisfy E9 and E10.
7. **Repair** deterministically if any step fails: swap a zone for another of its tier, change a dual-era zone's era, add or drop a side-edge. Then validate again, up to 50 tries.
   - After that, use the **canonical graph** (4.4), which is known valid.
   - Target: <2% of seeds fall back. The test asserts <5%.
8. **Lay zones.** Each generator gets:
   - a frame (origin, grid axis, ground sampler);
   - its in and out ports;
   - its era;
   - its story tokens;
   - an RNG `hashInt(seed, 0x2a00 + kindId*977 + tier*31 + era)`, its own stream so other zones' draws never shift it.
9. **Build the zone map** (coarse 2 m grid of zone ids, plus seam distances) for `placeAt`, looks and palette (section 8.4).
10. **Emit checks.** Each generator emits its move-edge checks and port positions for the tests.

### 4.2 Structure rules (from v1, rescaled)

1. **G1 Coverage.** Every source-to-sink path (pier to Tower Foot, side-edges included, tower excluded) contains a **mandatory** instance of each core move. Paths are enumerated; at about 22 zones this is a few thousand paths and still cheap.
2. **G2 Braiding.** There are 6 hubs and ≥2 zones in every tier between hubs. Each tier has ≥1 side-edge. There are **≥48** distinct up-paths.
3. **G3 Distinct routes.** There are ≥3 paths whose signature vectors (WJ, Sl, Ro, Sb, Lo, Dy, Bl, ER) differ pairwise by L1 ≥4, and whose zone sets overlap ≤50% outside hubs.
4. **G4 Fork visibility.** At each fork node (hubs, and zone exits with ≥2 out-edges), every option's **landmark** is within the sightline budget and unoccluded at eye height from the fork's **viewpoint** (its lamp station):
   - ≤35 m below the cloud;
   - ≤200 m above it;
   - across a haar veil, the landmark's **light signature** must be within 35 m, or its silhouette within 25 m.
   It is checked by raycasting the coarse heightfield plus landmark silhouettes. **New:** options at one fork must be distinguishable by era light signature or silhouette class, so no two options look alike.
5. **G5 No tier jumps**, except the Incline (T2 into the lid), which counts as T2 and T3.
6. **G6 Neighbour variety.** No up-edge joins two zones that share their top-2 signature moves.
7. **G7 Fair blindness.** Lid lines have no LJ, WR or Dy on their mandatory line, and every landing is visible within 4 m.
8. **G8 Difficulty.** Each zone has a difficulty in [1, 5] from its parameters. Along any path it never drops by more than 2 between consecutive zones. T5 and T6 are ≥3. A zone's crux is ≥15 m from any station.
9. **G9 Pace.** Stations L1–L7 exist on every seed. Every path has a station every ≤12 estimated minutes and ≤45 m of climbing. Safe patches come every ≤60 s of mandatory line (1.3).
10. **G10 The fallback exists.** The Scree joins the shore to T1 on every seed. It does not count toward coverage.

### 4.3 Era rules

E4–E10 are given in section 2. In summary:
- **E1 Window.** Each zone's era is in its tier's window and its kind's legal eras.
- **E2 Choice.** Every tier has zones in ≥2 eras.
- **E3 Seams.** Every side-edge or hub exit joining two eras has a declared threshold: veil, doorway or fault.
- **E4** Era boundaries follow a threshold, never open level ground. This is checked on the zone map: every seam cell lies within 2 m of a riser lip or foot, a crevasse, a ridge crest, a threshold piece, or inside the lid.
- **E5** Monotone time below the cloud.
- **E6** ≤2 consecutive R zones on any path.
- **E7** ≥3 eras per route.
- **E8** Each era is on some route.
- **E9** One stage per era.
- **E10** Timeline completeness.

### 4.4 Canonical graph (known valid)

- **Sea:** Line (I) → Guardship → Graving Docks (S) | Finger Heads (I) | Breakers' (R) → Fish Quay
- **Town:** Chapel (T) | Rooftops (S) | Empty Saltgrave (R)
- **T1:** Eggers' (T) | Quarry Rifts (S) | Ship-Road (R) → Fold
- **T2–T3:** Bell Gardens (T) → Felling (T); Incline (R); Rifts (W) → Pine Wood (W) → Gauge
- **T4:** Great Tree (W) | Cloud Piers (R)
- **T5:** Knife Ridge (W) | Tor Fields (W) → Saddle
- **T6:** Summit Slabs (W) | Ways (R) → Tower Foot

---

## 5. The zones

Each entry gives:
- **Era(s)** and **Fantasy**;
- **Layout** with dimensions;
- **Demands** (● on the main line) / **Avoids**;
- **Materials**;
- **Story tokens** it can host;
- **Failure**;
- **Generator** parameters.

Dimensions follow section 0. Zones are now 60–120 m: most have **two sections with a breather** between them.

Common generator kit (extends the harbour's `Frame`/`Piece`/`MOVE`, in the new `zones.js`):

```
Zone { kind, tier, sector, era, frame: Frame(x, z, a∈grid), ports: {in[], out[]}, tokens[],
       plan(rng, budget) -> Spine{ tops[], edges[{from,to,move,params}] }  // solved to the height budget, like Harbour.plan
       assets(spine)     -> Piece[] per 24 m site (≤12 m spill)             // exact faces where moves happen, the rest weathered
       dress(rng, era)   -> props and materials from the zone's era beat table
       landmark          -> {x,y,z, silhouette, light: era signature}
       station?          -> {x,y,z, patch}                                 // exit lamp where no hub follows
       checks            -> [{edge, driver}]                               // fed to t_zones / t_haar
       fallback()        -> a plain stair in the zone's own kit }
MOVE += long [2.75,3.25]×[-0.25,0.25], kick [0.5,0.75]×[3.25,3.75], wallrun gap [4.5,6], walljump lane [2,3.5],
        crawl, slide, bar, dyno [1.2,1.8], rolldrop [3.5,6] (advised) and [9.5,12] (mandatory roll), face ladder 0.6–0.8
```

### SEA (−8…14)

#### H0 Pier Head (start, 2.5 m)
- A 5×5 timber head with **the lamp**. The fog is so thick you see only lights.
- **Sightline:** the Long Line runs dead straight away along t=0, with its lights fading into the haar. To one side is the lighthouse in its seed's era for the Line.
- **Station L0:** it is the start; nothing to save.

#### SEA-1 The Long Line (trunk, always): [I] (or [S] on 30% of seeds), 2–7 m
- **Fantasy.** The moorings in the outer roads, crossed ship to ship. This is the brief's long straight line, now **about 180 m** with every top centred on t=0 ±1 m.
  - In I: steel lighters, a steam tug, a coaster, timber dolphins.
  - In S: smacks, a brig, timber lighters, the Ship afloat (if its token is here).
- **Layout (s from −225 to about −45), 10–12 elements in two halves:**
  - *First half (about 90 m):* old jetty run-up (11×2, deck 2.5) → dolphin cluster (top 3.0, hop 2.5) → lighter (9×4, deck 2.75, LJ 3.0; hatch coaming 1.0, vault) → smack or tug (14×4.5, deck 2.5; bulwark 0.75 vault; deckhouse roof 2.25 over the deck: catch) → dolphin (LJ 3.25, drop 0.25).
  - *Breather:* a **mooring pontoon** 8×4 with bollards, safe (water only beyond its rim), and a view back to the lamp.
  - *Second half (about 90 m):* **capsized hull** (16×5; keel ridge 0.5–1.0 wide at 4.5: catch 1.75, then a **16 m balance-run**; slab flanks) → **coaster** (I: a steel hull 22×6; deck 3.5; hatch coamings 1.0 vault; cargo derrick boom as an optional monkey; LJ 3.0 off its stern) → lighter L2 (10×4, deck 3.0, LJ 3.0 with a 1.5 drop).
- **Demands:** ● H, LJ (×4–6), D, C, Bl. ○ V, Ba, K (catch the coaster's bridge wing 3.5 over the deck). **Avoids:** F, Cr, Dy, WJ.
- **Materials.**
  - I: hull black steel plate with a red-oxide boot-top, iron bitts, tarred timber dolphins, hemp rope.
  - S: tarred timber hulls, oxblood strake, rope.
- **Tokens:** the Ship (S: afloat with masts); the Lighthouse (I or S).
- **Failure:** every gap is open water: death. This is the run's opening and the station is at its far end, so a death here costs 2–5 min.
- **Generator.** Hull catalogue:
  - lighter 8–10;
  - smack 12–16;
  - tug 12–14 (I);
  - coaster 20–24 (I, split into 2 pieces);
  - brig 20–28 (S, 2 pieces);
  - dolphin 2–3;
  - pontoon 5–8;
  - capsized 14–18.

  n = 10–12, with ≥4 `long` edges and the pontoon breather between elements 5 and 7. Tops are ≥2.5 m long after a `long` (the flow rule). The capsized hull is never first or last. Hull bodies are stepped cells for tumblehome.

#### H1 Guardship (3–7 m): palimpsest hub, **L1**
- **Fantasy.** A huge old ship of the line (timber, S), 36 m in 3 pieces, moored across the end of the Line. A steel deckhouse (I) is bolted on and rust streaks run from its iron (R). In I seeds the **Bell** hangs at its mast stump as the shift bell.
- **Station:** its upper deck at 7.0 (the shipyard's one high vantage). Bulwarks keep it safe.
- **The fork (3 options from L2, the last lighter):**
  - **Straight:** wallrun the Guardship's flank (4.0 over L2's deck) across a **5.0–5.5 m gap** onto the pontoon, then Finger Heads.
  - **Left / right:** climb its gunport sill ladder (0.75 apart, 4 m) to the deck and station. Leave down the port gangway or the starboard anchor cable (bars, lowering) into the side zones.
- **Signposting:** the side zones' light signatures are visible from the deck at 25–35 m: arc floods (I), oil lamps (S), or darkness plus the one tended lamp (R).

#### SEA-2a Finger Heads & Mole (centre): [I, S], 2.5–4 m
- **Layout.**
  - Pontoon 6×3 (top 3.0).
  - **5–6 finger-pier heads** in a straight line, each 3.5 deep, top 2.75, with water gaps **2.75–3.25**.
  - *Breather:* a pier-master's hut platform 6×5.
  - **The Mole**: 20–24 m of breakwater with walls across it (vault 0.75–1.0) and bollards.
  - A second short wallrun along a **bonded warehouse** gable (I: brick; S: granite) over a 4.5 m slip mouth.
  - Drop 0.5–1.0 to the quay.
- **Demands:** ● LJ (×5), WR, V, D, H. **Avoids:** C, K, climbing.
- **Materials.** I: concrete-grey granite copings (stone), cast-iron bollards (iron), brick warehouse. S: granite and timber fendering.
- **Generator:** `Harbour.shoals` generalised: finger count 4–6, wall spacing 3.5–4.5.

#### SEA-2b Crane Basin: [I], 0–16 m
- **Fantasy.** The fitting-out basin at the Yard's prime: a travelling gantry on rails, a hammerhead crane, and a steel ship alongside. In late I the crane jibs are slewed to the mountain.
- **Layout (about 90 m, two sections).**
  1. Quay apron (2.5). **Crate and container stacks**, 1.5 m cubes 1–3 high: catch 1.5, then a kick to a lip 3.25–3.5.
  2. **Gantry** girder (top 7.0, 1.0 wide); a missing 2.5 m section (hop), or monkey the underside bars (0.75).
  3. *Breather:* the gantry's operator cab roof (4×3, railed).
  4. **Hammerhead tower**: rungs 0.8 apart, 7 → 16 m. **Jib**: 1.5 wide, 20 m out; a bent railing is a vault.
  5. **Drop 5.0** onto the fitting-out ship's deck (roll-advised).
  6. Off its bow: **wallrun** along the ship's flank (4.0 over the apron) across a 5 m corner gap.
  7. **Slide** under the gantry's cross-tie (underside 1.3, 1.5 deep).
- **Demands:** ● H, D, V, C, K, WR, Sl, Ba, Bl. ○ Ro. **Avoids:** LJ, F, Cr, Dy.
- **Materials:** crane steel in muted signal yellow (accent) over iron grey; the ship in black plate and red oxide; brick sheds with glass-pane roofs; rope coils.
- **Tokens:** the Ship (I: re-plated); Everything points up (late I).
- **Failure:** the basin is death; the apron is ground (falls from the gantry, 7 m, stun).
- **Generator:** crane kinds {gantry, hammerhead, sheerlegs}, pick 2; jib 16–22; stacks 3–6 as a `blocks` stair; mirror by sector.

#### SEA-2c Graving Docks: [S, I], −4 (floor) to 9 m
- **Fantasy.**
  - S: three stone dry docks with stepped altars. Dock 1 holds **the Ship in frames** (timber, unplanked). Dock 2 is empty. Dock 3 is flooded. A timber slip runs out to sea.
  - I: the same docks with iron caissons, and a steel hull on the keel blocks. In late I the slip runs **inland**.
- **Layout.**
  - Copings at 4.0, 3 m wide; floors at −4.0; altars of 6 steps 1.25 × 1.0.
  - Path: coping vaults (capstans, bollards) → staging planks 0.5 wide at 6.0 and 8.5 (balance), reached by **rib ladders** (bars 0.75) or by lowering from the coping → **wallrun** along the planked hull (3.5 over the lower staging) across a 5 m staging gap → **catch** the sheer strake (1.75) → *breather* on the caisson gate (2×14 m, top 4.0) → slip cradle side beam (**kick**, lip 3.25–3.5) → quay.
- **Demands:** ● V, D, Ba, Bl, WR, C, K, Lo. ○ Ro (into Dock 2: 8 m, stun or roll, then climb out up the altars), F. **Avoids:** LJ, Sl, Dy, Cr.
- **Materials.** S: granite altars, fresh oak frames (timber), tarred staging, oxblood strake. I: granite, iron caisson, black plate hull, arc floodlamps on posts.
- **Tokens:** the Ship (S: in frames; I: plated in dock).
- **Failure:** the forgiving branch. Dock floors are survivable; only Dock 3 and the outer water kill.
- **Generator:** dock count 2–4, depth 6–8, altar steps from depth, rib spacing 0.75–0.8, staging heights.

#### SEA-2d Breakers' Beach: [R], 0–8 m
- **Fantasy.** After: the yard's ships broken on a shingle spit and never finished. Rusted half-hulls stand on end like walls. Frames stand in rows. The Ship lies capsized, its strake still faintly oxblood.
- **Layout.**
  - Two standing hull halves **2.5 apart**: wallrun one, **wall-jump** to the other.
  - Frame rows (bars 0.75).
  - Crawl through the stove-in capsized hull (1.25).
  - *Breather* on a slab of beached deck.
  - A rusted plate ramp to a kick (lip 3.25).
- **Demands:** ● C, K, WR, WJ, Cr, Ba. ○ H. **Avoids:** LJ.
- **Materials:** rust-red plate (R steel), rotten timber, shingle (ground), ivy and fireweed on the spit's top.
- **Tokens:** the Ship (R: capsized).

#### SEA-2e Drowned Yard: [R], −2…12 m
- **Fantasy.** The fitting-out basin after: a crane toppled across the basin as a bridge, a ship half-sunk at its berth, chains hanging from a dead gantry.
- **Layout.**
  - **Balance** along the toppled jib (1.0 wide, 18 m), with a gap where it broke: hop 2.0.
  - **Wallrun** along the half-sunk hull's flank (3.0 above the waterline deck) across 5.0.
  - **Chains** (bars, 0.6 apart hanging links) to monkey.
  - **Crawl** through a collapsed shed's roof void.
  - *Breather* on the gantry cab.
  - Drop and roll-advised 4.5 onto the quay.
- **Demands:** ● H, D, C, WR, Cr, Ba, Bl. ○ Ro, Dy. **Avoids:** LJ, F.
- **Materials:** rust, broken pane frames (iron, no glass), verdigris on bronze fittings, ivy.
- **Generator:** reuses the Crane Basin's layout solver with a "toppled" transform: the jib laid flat across the basin, the gantry leaning (visual only), the ship sunk 3 m.

#### H2 Fish Quay and Market Square (2–4 m): palimpsest hub, **L2**
- **Fantasy.** Saltgrave's quay in every time at once. Granite setts. A market roof on posts: turf-roofed stalls at one end (T), stone arcades (S), iron rails let into the cobbles (I), a fallen beam (R). The station is a capstan seat under the lamp.
- **The fork:** a fingerpost (3 m, 3–4 arms; prop `bits`) whose arms point down lanes. Each lane opens on its zone's first obstacle within 15–20 m, through a **threshold**:
  - the market roof's end posts (Rooftops);
  - the ropewalk's gable door (Ropewalk);
  - a lychgate of turf and timber (Chapel, T);
  - a fallen arch with ivy (Empty Saltgrave, R).
- **Landmarks** (raycast-validated), each with its era light:
  - the **Bell Tower** (S, lamp at the top);
  - the **Hoist wheelhouse** (S, smoke and lamp);
  - the **stave chapel** (T, fire);
  - the **broken Bell Tower** of the empty town (R, dark, one tended lamp).

  The Bell Tower stands in both S and R versions only if both zones are drawn. Each stands at its own zone's cliff, 60+ m apart, with a veil between them.

### TOWN (0…34): two cliffs, lower town and upper town

**Building catalogue** (all town zones; dimensions as in v1; materials by era):

| Building | Size | T | S | R |
|---|---|---|---|---|
| **cottage** | 4–6 m square, 3–5.5 tall, stepped gable | turf-roofed longhouse, timber walls | limewashed granite, slate roof | roof fallen in, ivy |
| **merchant house** | 6–9 m, 3 storeys, 8–9.5 tall, flat lead roof, parapet 0.75 | — | ✓ | floors gone: joists remain as bars |
| **warehouse** | 10–16 × 6–8, 6–8 tall | timber shed | stone | roofless shell |
| **sail loft** | 14–20 × 5, 9 tall | — | ✓ | — |
| **net loft** | 4×4, 10–12 tall, hoist beam bar | timber | stone | — |
| **ropewalk** | 4 × 100–140 × 4.5 | — | ✓ | — |
| **chapel** | stave chapel 10×6, 6 tall, steep shingled roof (T); stone nave 14×7, tower 14–16 (S) | ✓ | ✓ | — |
| **Bell Tower** | 4×4 against the Town Cliff, top at the lip | — | ✓ | — |

Lanes between buildings are 2.5–5 m. The **Town Step** is a 9–10 m riser across the town at s ≈ 60–80. Each town zone has its own way up the Step, then a breather on the upper town's bench (14–18), then its way up the Town Cliff to the lip (32–36).

#### T-C Rooftops (always, centre): [S]
- **Fantasy.** The merchant quarter, over the roofs to the Bell Tower: today's route, twice as long.
- **Lower town (quay → Step).**
  1. Lean-to (top 4.0): catch 1.75.
  2. Merchant house A: a **sill ladder** (sills 0.75 apart, column 0.75) 5 m to a roof at 9.0; parapet vault.
  3. Lane 2.5: hop to warehouse W1 (8.75), 12 m long: run-up.
  4. Fish Lane 3.0: LJ to the sail loft (8.5).
  5. Coopers' Lane 5.0: **wallrun** along merchant house B.
  6. Cottage roofs: chimneys (vault 1.0), stepped gables, a ridge 1 m wide × 8 m (balance).
  7. **The Town Step:** the **Kirk Stair**, a stepped street up the riser, its stair walls a kick-catch chain (lips 3.25–3.5).
- *Breather:* a walled garden on the upper bench.
- **Upper town (Step → lip).**
  1. A second roof run: 4–6 roofs with hop / LJ / catch.
  2. Drop 2.0 onto the Bell Tower's balcony (24–28).
  3. **The Bell Tower:** sill ladder 0.75 apart for 8 m, with the **belfry ledge** (0.5 deep) as an elbow rest halfway. The Bell is here in S seeds.
  4. Top at the lip: **station L3**.
- **Demands:** ● C, F, H, LJ, WR, V, D, K, ER. ○ Bl. **Avoids:** Cr, Sl, Dy, Ba.
- **Materials:** limewash (main) over granite quoins; slate roofs (dark blue-grey); oxblood doors (accent); lead roofs; oil lamps.
- **Tokens:** the Bell (S, belfry).
- **Side-links:** a hop onto the Ropewalk ridge; net-drying racks (bars) to the Chapel's graveyard.
- **Generator:** today's `plan()` run twice (lower and upper budgets), with a building-type picker per top. `fill()` rows use the catalogue.

#### T-L Ropewalk and Fish Hoist: [S]
- **Layout.**
  - Gable (catch).
  - **Ridge run** 100–140 m on a 1 m ridge: vents (vault) every 12 m, skylight gaps 2.5 (hop). The longest sprint in the game.
  - **Net lofts** at the Town Step: lanes 2.5. Wallrun loft A, **wall-jump** across, catch loft B's hoist beam (bar), mantle into its loading door.
  - *Breather:* the upper bench's tar yard.
  - **The Hoist**, a timber trestle up the Town Cliff at about 50°:
    - monkey the underside bars (0.75);
    - **dyno** 1.4–1.6 between bents where sleepers fell;
    - kick off the cliff to a crossbeam (3.25);
    - elbow on the surviving track.
  - Wheelhouse on the lip: **L3**.
- **Demands:** ● WR, WJ, Ba, Dy, H, V, C. ○ ER, K. **Avoids:** LJ, F, Cr, Sl.
- **Materials:** granite and limewash lofts; hemp rope (accent: tarred black rope); timber trestle; oil lamps down the trestle.
- **Failure:** the most exposed town zone (trestle falls of 6–12 m).
- **Generator:** ropewalk length 80–140 from the room; loft count 2–4; lane 2.0–3.0; bent spacing 2.0–2.5; fallen fraction 0.3–0.6, with dyno gaps placed where no bar lies within 1.2 m.

#### T-R Chapel & Smugglers' Cut: [T, S]
- **Fantasy.**
  - T: a **stave chapel** of tarred timber with a turf-walled yard, a few cairn graves facing the sea, and the new Bell in a timber frame. The cut is a natural sea cave the first settlers stepped.
  - S: the stone chapel and graveyard terraces; the smugglers' cut through the cliff.
- **Layout.**
  - Graveyard terraces (vault chain 1.0–1.25; two catches 2.0).
  - Buttresses or stave posts 2.5 apart: **kick** up to a window or eaves ledge (lip 3.25).
  - Along the roof, then **lower** onto the sea-cave ledge.
  - **Crawl** 6–8 m.
  - **Rung shaft** (6 m, rungs 0.8) up the Town Step's inside.
  - *Breather:* a lamp-lit chamber.
  - Upper gallery: lower into a 1.2 m slot, crawl 4 m.
  - A **crack** with holds 0.6–0.8 apart, 8 m.
  - Out through a hatch in a shrine on the lip: **L3**.
- **Demands:** ● V, C, K, Cr, F, Lo, ER. **Avoids:** LJ, WR, WJ, Dy.
- **Materials.** T: tarred timber (main), shingle roof, turf, rope lashings; open fire. S: granite, limewash, slate; oil lamp.
- **Tokens:** the Bell (T: new, in a timber frame); the Ship (T: its keel laid on the cave beach); the Tree (T: the keel timber); Graves (T or S).
- **Failure:** the safest town zone, and the slowest.
- **Generator:** the cut uses `ruins.js`'s adit and rung-shaft parts; chamber count 2–3; crawl lengths 4–8.

#### T-X Cooperage & Smokehouses: [T, S] (pool)
- Barrel stacks (catch), smokehouses with low doors (crawl), fish racks (bars; full in T, empty in late S), a drying-yard slide under racks at 1.3.
- The exit is the **Kiln Stair**, a stepped chimney with kick-catch steps (3.25) up the Town Cliff.
- **Demands:** ● Cr, K, Ba, Sl, V.

#### T-Z Empty Saltgrave: [R]
- **Fantasy.** The stone town long after. Roofs have fallen in, floors are gone, ivy is on everything. The Bell lies cracked in the square. Doors stand open and tables are laid. A sapling grows from the paved stump in the square (the Tree, R).
- **Layout.**
  - **Roof holes**: drop 2–3 into a house, then catch out through the floor joists above. **Joists are monkey bars** (0.75) across roofless shells.
  - **Wallrun** along gable walls standing alone (3.5 tall) across lanes of 5.
  - **Crawl** under a collapsed roof (1.25).
  - *Breather:* the square (the Bell, the sapling, **lamp**).
  - The Town Step by a collapsed stair street (rubble catch, kick 3.25).
  - Upper town: **lower** into a roofless sail loft and through.
  - The **broken Bell Tower**: its top 6 m are gone, and a fallen section leans against the Town Cliff as a ramp of courses (vault and catch chain) to a crack climb (holds 0.7 apart, 6 m) to the lip: **L3**.
- **Demands:** ● D, C, Ba, WR, Cr, Lo, F, K. ○ Ro, Sl. **Avoids:** LJ, Dy.
- **Materials:** faded limewash (R plaster), slate shards, rotten timber, ivy (growth), fireweed (accent flowers), verdigris bronze (the Bell).
- **Tokens:** the Bell (R); the Tree (R: sapling); Graves (R); Tables set.
- **Generator:** the town's `plan()` with a decay pass. Roofs are removed with probability 0.6; floors become joists (bars). Gables stand where a wallrun is needed (exact faces); the rest is weathered.

#### Scree (always; the walk round): [W]
- As today: far round the shore, a rock ramp up both cliffs. It counts for nothing in coverage.

### TIER 1 (34 → 62)

#### M1-a Saltpans / Basalt Organ (pillar flank): [S, T] / [W]
- **Fantasy.**
  - S or T: the salt works on the pillar field. Each pillar is a stone-rimmed evaporation pan (3 m across). In T the pans are full and white; in late S they are dry.
  - W ("Basalt Organ"): the same pillar field undressed, as the Fells have it: basalt columns with thrift and seabirds.
- **Layout (as `terrain_c` pillars, two benches of it in v2):**
  - pan tops −1.0…+1.5 over the bench; gaps 1–2; channels 3.25 deep (4.75 near the riser);
  - hops 1.5–2.0; catches +1.5;
  - **balance** on rim walls (0.5 wide);
  - the **sluice dyke** (S/T) or a natural dyke (W): 4 m high, culverts 1.25 (**crawl**);
  - drying racks (bars at 2.15, optional);
  - *breather:* the salt-boilers' hut (S/T) or a broad mesa (W);
  - exit riser: a **salt stair** (`terraces` course) or slab.
- **Demands:** ● H, C, Bl, Cr, D. ○ Ba, Sb. **Avoids:** WR, Dy, F.
- **Materials.** S/T: drystone rims, salt-white crust (an accent on tops), timber racks. W: basalt (rock), thrift, moss.
- **Failure:** fall into a channel and kick out onto the lowest pans.
- **Generator:** existing pillar parameters plus the era dressing; the dyke via `c_culvert`.

#### M1-b Quarry Rifts (fissure flank or any): [S]
- **Fantasy.** The quarry Saltgrave's stone came from: fissures as quarry cuts, the fins as walls of rock the quarrymen left. Derricks of timber.
- **Obstacles.**
  - **Fin crossings** as in `terrain_c` (fins 4 m, 3.5 apart): WR then WJ.
  - Quarry benches of 1.5–2.0 (catch) with steps of 3.25–3.5 (kick).
  - Derricks (8 m masts, boom bars, optional traverse).
  - A suspended block at 1.3 over the sledge track: **slide**.
  - Numbered blocks (hop 2.0).
  - *Breather* at the masons' lodge.
- **Demands:** ● WR, WJ, C, K, H, D. ○ Sl, Ba. **Avoids:** F, Dy, Cr.
- **Materials:** granite (cut stone in fresh pale shades), timber derricks, hemp rope, iron dogs on blocks.

#### M1-c Eggers' Cliff / Bird Cliff (overhang flank): [T] / [W]
- **Fantasy.** An overhanging riser full of nest ledges.
  - T: the egg-gatherers' **iron pegs** (bars 0.4 long) driven in, with a lookout hut.
  - W ("Bird Cliff"): the same cliff with **no pegs**; natural flakes and nubs (half and full holds), and the birds.
- **Layout.** A riser of 8–10 m leaning out:
  - peg or flake columns with gaps **1.2–1.8** (dyno chains);
  - nest ledges 0.3–0.5 deep (elbow rests every 4–6 m);
  - a cleft to **lower** into and climb out of;
  - *breather* on a grassy shelf mid-face (3 m deep);
  - a second, shorter overhang.
- **Demands:** ● F, Dy, ER, Lo (T adds ● Ba on pegs). **Avoids:** H, LJ, WR, V, Sl.
- **Materials.** T: iron pegs (accent: black iron), tarred rope hand-lines (visual), timber lookout. W: slate-grey rock with guano white (accent), thrift.
- **Generator:** lean from the flank; 2–3 peg columns with per-peg gaps drawn in the dyno range; ledge spacing; cleft depth 2–3.

#### M1-d Peat Cuttings: [T] (pool)
- Cut peat banks in steps of 1.0–1.25 (vault ladder), drainage ditches 2.75–3.25 (**LJ**, no water), stacked peat walls 2.0 (catch), carry-frames left.
- **Demands:** ● LJ, V, C, H.

#### M1-e Ship-Road: [R]
- **Fantasy.** The haul road the islanders dragged the Ship's sister hulls up for the launch, abandoned: keels on sledges, capstans, ruts, a hull broken across a riser.
- **Layout.** A 4 m road switchbacking up 2–3 risers. Each ramp is blocked by a load:
  - **transom** end-on (wall 3.25–3.5): kick and catch the taffrail;
  - **skeleton** on a sledge: climb through the frames (bars 0.75), **crawl** through limber holes;
  - **planked flank** along a crevasse: **wallrun** 5 m;
  - **keel bridge** over a crevasse: balance 0.5 × 10 m, 6 m deep below;
  - **capsized hull** against the riser: **slab**.

  Plus capstans and runners (vault) and a *breather* at a winding capstan platform.
- **Demands:** ● K, C, Ba, Cr, WR, Bl, Sb, V. **Avoids:** LJ, Dy.
- **Materials:** rotten timber hulls (R timber), rusted iron sledge shoes, rope gone grey, fireweed in the ruts.
- **Tokens:** the Ship (R: its broken half, if not on the Breakers'); Everything points up.
- **Landmark:** the stranded keel's ribs against the lid's underside.

#### H3 The Fold (62 m): palimpsest hub, **L4**
- A drystone sheepfold on a broad bench: turf in its walls (T), a dressed coping (S), a rusted sledge runner (R). The station is the fold's gate stone.
- **The fork** to T2: zones are seen by their light (fire: Bell Gardens or Kilns; none, with seabirds: Rifts or Bird Cliff; the tended lamp on rusted posts: the Incline).

### TIER 2 (62 → 90)

#### M2-a Bell Gardens: [T]
- **Fantasy.** The bell-founders' terraces of the first settlers. A **casting pit**; the Bell, new and bright, in a timber frame; a clay mould for a far larger bell.
- **Obstacles.**
  - Garden walls 4 m with culverts (crawl).
  - Mould rows (`hurdles`): ribs 0.8–1.1 (vault), overhangs 1.2–1.4 (slide).
  - The **casting pit** 4.5 deep: drop and roll, kick out (lip 3.25).
  - Retaining walls 3.25–3.5 (kick).
  - *Breather* by the furnace (fire).
  - The riser: drystone facing with holds 0.7 apart (face).
  - The bell frame's headstock bars across a ravine (optional monkey).
- **Demands:** ● Cr, Sl, V, K, C, Ro, F. ○ Ba. **Avoids:** WR, Dy, LJ.
- **Materials:** timber frames (fresh), drystone, bright bronze (accent: warm gold), turf; fire.
- **Tokens:** the Bell (T: cast, in its frame), if the Chapel doesn't hold it this seed.

#### M2-b Kiln Terraces: [T] (pool)
- Tar kilns as round-ish stepped towers 5 m tall with stoke holes (crawl). Gaps between kiln tops are 2.75–3.25 (LJ). Chimney stacks form wall-jump lanes 2.5 wide.
- **Demands:** ● LJ, WJ, Cr, C.

#### M2-c Shieling: [T] (pool)
- Summer pasture: drystone fold walls (vault chain), turf huts with low doors (crawl), peat stacks (catch), a burn gorge with stepping stones (hop) and one LJ, a kick up a gorge wall.
- **Demands:** ● V, Cr, C, H, LJ, K.

#### M2-d The Rifts (fissure flank): [W]
- The Quarry Rifts' generator undressed: the Fells' natural fissures and fins before any quarrying. Fin crossings (WR, WJ), rock benches (catch, kick), a natural arch (slide under a 1.3 underside).
- **Demands:** ● WR, WJ, C, K, H, D. ○ Sl.
- **Materials:** basalt, moss, ferns in the fissures (growth).

#### M2-e Bird Cliff: [W] (overhang flank)
- As M1-c in its W dressing, on T2's overhang flank. Only one Eggers'/Bird Cliff is drawn per seed.

#### M2-f The Incline: [R], from 62 into the lid (about 112)
- **Fantasy.** A cable-hauled inclined railway straight up the fall line, built for the launch, abandoned: wagons stopped on it with an anchor as a brake weight. It vanishes into the cloud.
- **Layout.** A trestle about 45 m long in plan, rising about 50 m at 35–45°, in two pitches with a level passing loop between:
  - **wagons** (2 m boxes): catch, vault the low ones, elbow on top;
  - **fallen track**: monkey the underside bars (0.75), **dyno** 1.4–1.6 between bents;
  - **passing loop** in a cutting with tie beams at 1.3: **slide** (4 m run-up). *Breather* here: the winding-house halfway (a lamp);
  - the top pitch enters the cloud: **Fixed Rail** overlay.
- **Demands:** ● Ba, Dy, Sl, C, V, ER. **Avoids:** WR, LJ, F.
- **Materials:** rusted iron rails and wheels, rotten timber trestle, rope gone grey; the winding-house in brick with broken pane frames.
- **Failure:** falls from the trestle above 9.5 m kill. The wagons give rest.
- **Generator:** bents every 2.0–2.5; fallen fraction 0.25–0.5; wagons 3–6; needs a fall line ≤45° over 50 m.

### TIER 3 (90 → 116, the top inside the cloud)

#### M3-a Pine Wood: [W]
- **Fantasy.** The old forest before anyone felled it: great pines, windthrow, root caves. The light is dim and green under the haar.
- **Obstacles.**
  - **Trunks** (1.5×1.5 cells) with branch whorls every 0.75–0.8 (bars): climb, with **elbow** on boughs (0.5 deep) every 6 m.
  - **Fallen trunks** as balance beams (0.75 wide, 10–14 m) across a gully 5 m deep.
  - **Root caves** (crawl 1.25).
  - **Windthrow pits**: drop 2.0, catch out (2.0).
  - Dyno between whorls where a branch broke (1.4).
  - *Breather* in a clearing.
  - Exit by a trunk that leans against the riser lip (climb, then lower onto the lip shelf).
- **Demands:** ● Ba, Bl, Cr, C, ER, D. ○ Dy. **Avoids:** WR, LJ, V.
- **Materials:** living bark (W timber, warm brown), pine foliage (dark green; visual props), moss, ferns.
- **Generator:** `life.js` climbing trees scaled up, with collision from bars and trunk boxes; trunk count 4–8; the gully from a crevasse if one lies near.

#### M3-b The Felling: [T]
- **Fantasy.** The same forest being felled by the first settlers: stumps, a **log chute** down the riser (greased: slab), sawpits, log piles, and **the Great Tree's stump** with its keel timber squared on trestles (if the Tree's T token lands here).
- **Obstacles.**
  - **Stumps** in a field (hop 1.5–2.5 between tops).
  - **Log piles** (catch 2.0, kick 3.25).
  - **Sawpit** (drop 2, climb out).
  - The **log chute** as slab to climb.
  - *Breather* at the woodcutters' fire.
  - A timber-sledge track with stopped sledges (vault).
- **Demands:** ● H, Sb, C, K, V, D. **Avoids:** WR, Dy.
- **Materials:** fresh-cut timber (bright pale wood on cut faces: accent), bark, sawdust soil, turf huts; fire.
- **Tokens:** the Tree (T: felled, keel timber).

#### M3-c Tarn Steps: [W] (pool)
- A chain of rock basins stepping up a gully, each with a tarn (the water kills only below y = −1.3, so tarns are cosmetic floors). Hop and catch the basin rims, slab between, a waterfall riser climbed by its flakes (holds 0.7 apart).
- **Demands:** ● H, C, Sb, F.

### CLOUD LID (104–116): overlays by the era below

- **Fantasy.** Inside the cloud: visibility about 4 m, everything grey, era-less. A line through it is dressed by the era of the zone below.
- **Variants:**
  - **Water Line** [W]: a stream in a gully. Follow its sound (spatialised water bed) up stepped rock beside it.
  - **Bell Line** [T, S]: posts with handbells that ring in the wind.
  - **Lamp Posts** [any]: the tended lamps every 6 m, each visible from the last. These are the lamp's own line and appear in any era.
  - **Fixed Rail** [R]: an iron handrail (bar), rusted, along a ledge traverse.
- **Fair blindness (G7):** hops ≤2.0 and climbing only; no LJ, WR or Dy.
- **Climbing out:** the stretch cliff (9.5–12) with holds 0.6–0.8 apart, lit by the hand marks. Tally notches on the posts count down (S, I and R lines; the Water Line counts down by the stream's falls).
- **The break-through** at about 116 fires the music's riser and impact. This is the great threshold: you come out above the cloud **into the Wild**, with the tower on the summit.

### H4 The Gauge (118–120): palimpsest hub, **L5**
- **Fantasy.** A natural **basalt column** 12 m tall on a level shelf. Its notches are holds: an optional face climb for the view. Notches are cut by people (S, I). One notch is cut **above** its top on a lashed pole (R): the cloud rose past the column.
- **First full reveal of the tower.**
  - From W zones' viewpoints: the tor, and floating pieces above it.
  - From R viewpoints: the whole structure.

  Above the cloud you see the full tower from the Gauge itself, which is a palimpsest; see 7.1.
- **The fork:** the Great Tree's crown (W, silhouette, birds), the Basalt Organ's columns (W), and the Cloud Piers' tended lamps over the white sea across the gully (R).

### TIER 4 (120 → 146), clear air

#### M4-a The Great Tree: [W] (at most one per seed)
- **Fantasy.** The island's tallest living thing: a 35 m pine on a riser edge. Every era below has its stump, its keel, its sapling. Here it is alive.
- **Layout.**
  - Root crawl entry (1.25).
  - **Trunk** with whorls every 0.75–0.8 (bars), 30 m, with **elbow rests** on boughs every 6–7 m.
  - Where a whorl is missing: **dyno** 1.4–1.6.
  - *Breather:* a crotch platform at 18 m (3×3, branches round it like a railing).
  - Out along a **bough** (0.75 wide, 8 m: balance) to the riser lip above.
- **Demands:** ● Ba, ER, Dy, Bl, Cr. ○ F. **Avoids:** H, LJ, WR, V.
- **Materials:** living bark (W timber), dark foliage (props), moss at the base, the station lamp hung on a bough at the top (the anomaly).
- **Failure:** fully exposed above 9.5 m. The crotch platform is the rest.
- **Tokens:** the Tree (W).
- **Generator:** trunk height 28–35; whorl spacing; missing-whorl positions solved into dyno gaps.

#### M4-b Basalt Organ: [W] (pillar flank)
- The T1 pillar generator in its W dressing, on T4's pillar flank. It is wider and higher: pillar tops up to +2.0, so there are more catches.

#### M4-c Cloud Piers: [R]
- **Fantasy.** Jetties built out from the bench edges over the cloud sea for the launch, as if for boats. **The second long straight line**, echoing the Long Line. Rotting, lit by the tended lamps.
- **Layout.**
  - Pier A 20 m out on tall posts (8–12 m down to the bench).
  - **5–7 mooring dolphins** in a straight line (LJ 2.75–3.25).
  - *Breather* on a boathouse deck.
  - **Wallrun** along the boathouse wall across 5.0.
  - A **hauled-up smack** (vault the gunwale).
  - **Rung gangways** (bars) to the next bench.
- **Demands:** ● LJ, H, WR, V, Ba, D. ○ Ro. **Avoids:** F, Cr, Dy.
- **Materials:** grey rotten timber, rusted iron rings and bollards, rope gone grey; the white cloud floor below.
- **Failure:** the riser drop below (8–20 m): the scariest exposure before the tower.

#### M4-d Mast Yard: [R] (pool)
- The moored ships' masts, racked and seasoning for the launch, abandoned:
  - **balance** on single masts (0.5 wide, 10–14 m) over a crevasse;
  - staggered stacks (hop, drop);
  - rack cross-members at 1.3 (slide);
  - yards (bars);
  - a cleated mast leaned against the riser (rungs).
- **Demands:** ● Bl, H, D, Sl, Ba, C.

#### M4-e The Watch: [R] (pool)
- Instrument masts (bars, dyno), log huts with low doors (crawl), a boardwalk with gaps (hop), a chair facing up at the summit.
- **Demands:** ● Dy, Cr, Ba, F, H.

### TIER 5 (146 → 174)

#### M5-a Knife Ridge (ridge crest): [W]
- **Fantasy.** The ridge before anyone walked it.
- **Obstacles.**
  - A natural **chimney gully** (rock walls 2.0–3.0 apart, 4 m tall): wall-jump lane.
  - **Notches** of 5–6 m crossed by wallrunning along a surviving rock fin.
  - Boulders to vault.
  - Gaps between crest towers 2.75–3.0 (LJ).
  - *Breather:* a grassy saddle.
- **Demands:** ● WR, WJ, V, LJ, H. **Avoids:** F, Ba, Cr.
- **Materials:** granite (W rock, paler with altitude), lichen, thrift.
- **Generator:** a ridge-following polyline snapped to grid segments ≥12 m, with notches at the ridge's natural lows. Fin faces are laid exact, as `courses.js` does.

#### M5-b Tor Fields: [W]
- The Fells' blocks and courses, wild: a block field to hop and catch, a tor (catch, then kick 3.25), a culvert-like boulder choke (crawl), a gallery of stacks (LJ).
- **Demands:** ● H, C, K, V, Cr, LJ. ○ Bl.

#### M5-c Ropewalk Ridge: [R]
- The launch's longest rope, made to reach. A roofless ropewalk along the crest: two walls 3 m high and **2.0–2.5 apart**, 120+ m long, with rope stakes (T-heads) every 6 m.
  - The corridor is a wall-jump lane.
  - Notches are crossed by wallrunning the surviving wall.
  - Stakes are vaults.
  - Tar-kettle huts are 2.75 apart (LJ).
- **Demands:** ● WR, WJ, V, LJ, H.
- **Materials:** granite and faded limewash walls, rusted iron stakes, grey rope remnants.
- **Rule:** only one of Knife Ridge and Ropewalk Ridge is drawn per seed (they share the crest).

#### M5-d Sledge Stair: [R]
- A cut stair of 2.0–3.5 m steps up a riser (catch and kick), with abandoned sledges (vault) and a greased drag chute (slab).
- **Demands:** ● C, K, Sb, V.

### H5 The Saddle (174): palimpsest hub, **L6**
- A col between two tors, bare (W), with a cairn of ballast stones (R). It is the last fork before the summit: Summit Slabs (W, silhouette) or the Ways (R, the tended lamps up the greased tracks).

### TIER 6 (174 → 200)

#### M6-a The Ways: [R]
- **Fantasy.** The launching ways: two greased timber tracks running **uphill** to the cradle at Tower Foot, with empty cradles along them and the launch trigger knocked out.
- **Obstacles.**
  - The ways are inclined **slab** (climb with hands and feet smearing).
  - **Cradles**: side beams 3.25–3.5 over the way (kick and catch).
  - Bilge blocks 0.5 deep (elbow rests).
  - The riser under the cradles: dressed stone with holds 0.7 apart (face).
  - Shoring at 1.25 (crawl, optional).
  - *Breather:* a cradle deck.
- **Demands:** ● Sb, F, K, C, ER. **Avoids:** LJ, WR.
- **Materials:** tar-black greased timber (the ways), rusted iron cradle fittings, granite.

#### M6-b Summit Slabs: [W]
- The Ways' generator undressed: natural slab sweeping up to the tor, cracks with holds 0.7 apart, a lower-off into a gully, a kick up a blocky step.
- **Demands:** ● Sb, F, Lo, ER, K.

#### M6-c Ossuary Terraces: [R] (pool)
- The islanders who stayed: terrace walls of laid bones and stone (vault, catch), niches as holds (0.7 apart), a crypt crawl.
- **Demands:** ● V, C, Cr, F.

### H6 Tower Foot (200): **L7**
- The summit tor (W) with the **iron launch cradle** (I) bolted to it. The summit beacon (today's win gate) burns in the cradle's brazier.
- See Q4 for whether reaching it counts as a finish.

---

## 6. Ability-coverage matrix

● mandatory on the main line, ○ offered, ✕ excluded, blank incidental.

| Zone [era] | H | LJ | D | V | C | K | WR | WJ | Cr | Sl | Ro | F | Sb | Lo | Dy | Ba | Bl | ER |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Long Line [I,S] | ● | ● | ● | ○ | ● | ○ | | ✕ | ✕ | ✕ | | ✕ | ✕ | | ✕ | ○ | ● | |
| Guardship hub | | | | | | | ●¹ | | | | | ○ | | ○ | | ○ | | |
| Finger Heads & Mole [I,S] | ● | ● | ● | ● | ✕ | ✕ | ● | ✕ | ✕ | ✕ | | ✕ | ✕ | | ✕ | ✕ | | |
| Crane Basin [I] | ● | ✕ | ● | ● | ● | ● | ● | ✕ | ✕ | ● | ○ | ✕ | | | ✕ | ● | ● | |
| Graving Docks [S,I] | | ✕ | ● | ● | ● | ● | ● | ✕ | ✕ | ✕ | ○ | ○ | | ● | ✕ | ● | ● | |
| Breakers' Beach [R] | ○ | ✕ | | | ● | ● | ● | ● | ● | | | | | | | ● | | |
| Drowned Yard [R] | ● | ✕ | ● | | ● | | ● | | ● | | ○ | ✕ | | | ○ | ● | ● | |
| Rooftops [S] | ● | ● | ● | ● | ● | ● | ● | ✕ | ✕ | ✕ | | ● | ✕ | | ✕ | ✕ | ○ | ● |
| Ropewalk & Hoist [S] | ● | ✕ | | ● | ● | ○ | ● | ● | ✕ | ✕ | | ✕ | | | ● | ● | ○ | ○ |
| Chapel & Cut [T,S] | ○ | ✕ | | ● | ● | ● | ✕ | ✕ | ● | | | ● | | ● | ✕ | | | ● |
| Cooperage* [T,S] | | | | ● | | ● | | | ● | ● | | | | | | ● | | |
| Empty Saltgrave [R] | | ✕ | ● | | ● | ● | ● | | ● | ○ | ○ | ● | | ● | ✕ | ● | | |
| Saltpans / Organ [S,T/W] | ● | | ● | | ● | ○ | ✕ | | ● | | | ✕ | ○ | | ✕ | ○ | ● | |
| Quarry Rifts [S] | ● | | ● | | ● | ● | ● | ● | ✕ | ○ | | ✕ | | | ✕ | ○ | | |
| Eggers' / Bird Cliff [T/W] | ✕ | ✕ | | ✕ | ○ | | ✕ | | ✕ | ✕ | | ● | ○ | ● | ● | ●² | | ● |
| Peat Cuttings* [T] | ● | ● | | ● | ● | | | | | | | | | | | | | |
| Ship-Road [R] | | ✕ | | ● | ● | ● | ● | | ● | | | ○ | ● | | ✕ | ● | ● | |
| Bell Gardens [T] | | ✕ | | ● | ● | ● | ✕ | | ● | ● | ● | ● | | | ✕ | ○ | | |
| Kiln Terraces* [T] | | ● | | | ● | | | ● | ● | | | | | | | | | |
| Shieling* [T] | ● | ● | | ● | ● | ● | | | ● | | | | | | | | | |
| The Rifts [W] | ● | | ● | | ● | ● | ● | ● | ✕ | ○ | | ✕ | | | ✕ | | | |
| The Incline [R] | | ✕ | | ● | ● | | ✕ | | ○ | ● | | ✕ | | | ● | ● | | ● |
| Pine Wood [W] | | ✕ | ● | ✕ | ● | | ✕ | | ● | | | | | | ○ | ● | ● | ● |
| The Felling [T] | ● | | ● | ● | ● | ● | ✕ | | | | | | ● | | ✕ | | | |
| Tarn Steps* [W] | ● | | | | ● | | | | | | | ● | ● | | | | | |
| Lid line (any) | ● | ✕ | | | | | ✕ | | | | | ● | | | ✕ | ○ | | |
| Gauge hub | | | | | | | | | | | | ○ | | | | | | |
| Great Tree [W] | ✕ | ✕ | | ✕ | | | ✕ | | ● | | | ○ | | | ● | ● | ● | ● |
| Cloud Piers [R] | ● | ● | ● | ● | | | ● | | ✕ | | ○ | ✕ | | | ✕ | ● | | |
| Mast Yard* [R] | ● | ✕ | ● | | ● | | ✕ | | | ● | | ✕ | | | ○ | ● | ● | |
| The Watch* [R] | ● | | | | | | | | ● | | | ● | | | ● | ● | | |
| Knife Ridge [W] | ● | ● | | ● | | | ● | ● | ✕ | | | ✕ | | | | ✕ | | |
| Tor Fields [W] | ● | ● | | ● | ● | ● | | | ● | | | | | | | | ○ | |
| Ropewalk Ridge [R] | ● | ● | ● | ● | | | ● | ● | ✕ | | | ✕ | | | | ✕ | | |
| Sledge Stair [R] | | | | ● | ● | ● | | | | | | | ● | | | | | |
| The Ways [R] | | ✕ | | | ● | ● | ✕ | | ○ | | | ● | ● | | | | | ● |
| Summit Slabs [W] | | | | | | ● | | | | | | ● | ● | ● | | | | ● |
| Ossuary* [R] | | | | ● | ● | | | | ● | | | ● | | | | | | |
| **Tower F0–F7** | ● | ● | ● | ● | ● | ● | ● | ● | ● | | | ● | | | ● | ● | ● | ● |

¹ The straight option at the Guardship is the wallrun. Climbing the hulk instead moves the wallrun into the side zone, and every sea side zone has ● WR.
² Bars are ● in the T dressing (pegs) only. In W the same holds are natural flakes, so they count as F.
\* Pool zone, not on the example seed.

### Route verification (example seed, tower excluded)

| Core move | R1 Down Through Time | R2 Exodus Road | R3 After, then Before |
|---|---|---|---|
| H | Line | Line, Fingers, Rooftops | Line, Saltpans, Rifts, Cloud Piers, Tor Fields |
| LJ | Line | Line, Fingers, Rooftops | Line, Cloud Piers, Tor Fields |
| D | Line, Docks | Line, Fingers | Line, Saltpans, Pine Wood |
| V | Docks, Chapel, Bell Gardens, Felling, Knife Ridge | Fingers, Rooftops, Ship-Road, Incline, Sledge Stair | Cloud Piers, Tor Fields |
| C | Docks, Chapel, Bell Gardens | Rooftops, Ship-Road, Incline | Breakers', Saltgrave, Saltpans, Rifts |
| K | Docks, Chapel, Bell Gardens, Felling, Slabs | Rooftops, Ship-Road, Sledge, Ways | Breakers', Saltgrave, Rifts, Tor Fields |
| WR | Docks, Knife Ridge | Guardship, Fingers, Rooftops, Ship-Road | Breakers', Saltgrave, Rifts, Cloud Piers |
| Cr | Chapel, Bell Gardens, Great Tree | Ship-Road | Breakers', Saltgrave, Saltpans, Pine Wood |
| F | Chapel, Eggers', Bell Gardens, Slabs, lid | Rooftops, lid, Ways | Saltgrave, lid |
| Ba | Docks, Eggers', Great Tree | Ship-Road, Incline | Breakers', Saltgrave, Pine Wood, Cloud Piers |
| **all core** | ✔ | ✔ | ✔ |

**Signature vectors** (WJ, Sl, Ro, Sb, Lo, Dy, Bl, ER), counting one per zone that has it ●:

| Route | WJ | Sl | Ro | Sb | Lo | Dy | Bl | ER | Reads as |
|---|---|---|---|---|---|---|---|---|---|
| R1 | 1 | 1 | 1 | 2 | 4 | 2 | 3 | 4 | hanging, lowering, endurance |
| R2 | 0 | 1 | 0 | 3 | 0 | 1 | 3 | 3 | slab, balance, the long haul |
| R3 | 2 | 0 | 0 | 1 | 1 | 0 | 3 | 2 | flow, balance, wall-play |

Pairwise L1 distances: R1–R2 = 9, R1–R3 = 11, R2–R3 = 8. All are ≥4, so G3 holds.

---

## 7. The Tower: the timeline stacked

### 7.1 Reveal

| Where the climber is | What of the tower is seen |
|---|---|
| **Below the lid (0–104)** | Only a **smear** of light on the lid's underside. Its colour is the tower's stage in the **era you are standing in** (2.5). The Bell tolls from above every 20–30 s. |
| **In the cloud** | Grey. The Bell is louder. |
| **Break-through (116)** | The tower appears all at once over the Wild summit. Its believable floors (F0–F4) are clear. Its upper parts are lost in a **high haze** whose floor sits at about the player's y + 90. |
| **Above the lid** | Each tier reveals another layer of the upper parts as the haze floor rises with the climber. The silhouette is the same from every era above the cloud. The cloud lid is the threshold, and above it the tower is the one thing that is in all times at once. |
| **On the tower** | Everything above is visible. Below, the cloud sea **rises** (visual only) until it lies just under the Last Pier. |

### 7.2 Structure (Euclidean throughout; footprint 14–18 m)

The floors are the island's eras **in chronological order, bottom to top**, the opposite of the island below. Each is a real building stage of one tower, so the lower part reads as "a tower built over centuries".

**Believable floors (200 → about 300 m).**

| Floor | Era | Height | Fantasy | Main moves |
|---|---|---|---|---|
| **F0 The Tor** | W | 200–210 | The summit's own rock: a granite tor with flakes (holds 0.7) | F, K |
| **F1 The Beacon Frame** | T | 210–228 | The first settlers' timber beacon: posts, beams and rope lashings, with a fire basket as a ledge | Ba (beams as monkey bars 0.75), C, Lo, ER (basket ledge 0.5) |
| **F2 The Stone Tower** | S | 228–252 | Dressed granite courses with a sill ladder (0.75), a gallery round the outside (a **wallrun** along its parapet wall across a 5 m collapsed span), and the **Belfry**: an empty headstock where the Bell once hung | F, WR, V, ER; **L8 at the Belfry (about 250)** |
| **F3 The Iron Cradle** | I | 252–280 | A riveted steel lattice gripping **the Ship stood on end**. Climb the lattice (rungs 0.8), **crawl** in through a gunport (1×1.25), climb inside the hull's frames, and wallrun the plated flank (strake band visible) across 5.5 m. | Ba, Cr, WR, C |
| **F4 The Hull Storeys** | I | 280–300 | Three hulls stacked as storeys, each turned 90°: a timber boat (T), a sailing brig (S), a steel coaster (I). This is the last solid floor, and the first where the eras visibly stack. Crawl out of a gunport onto the chain-wale (0.4: hand traverse, elbow), wallrun a flank across 5 m, catch the bowsprit (bar). | Cr, ER, WR, Ba, C |

**Dreamlike floors (300 → about 420 m).** Every piece is a rigid, recognisable, solid Euclidean object with honest collision. What is dreamlike is that pieces **hang in the air unsupported**, separated by gaps that grow with height, oriented as the island would never place them, and **drawn from different eras side by side**.

- **F5 Coming Apart (300–360).** The stack splits. The mast above the Ship continues as **segments floating one above another** with 0.5, then 1.0, then 1.5 m of air between them. Its yards (bars) every 1.6–1.8 make a dyno ladder, with the crosstrees as rest platforms. Around it, pieces from this seed's own zones drift in a loose helix, **jumbled across eras**:
  - a turf longhouse (T) next to a steel crane jib (I);
  - a Saltgrave roof (S) beside a basalt column (W);
  - a house at 0.75 scale (doors 1.3 tall: crawl), a house on its side (a window wall as a floor to drop through), a dock coping ending in air.

  **Separation schedule** along the mandatory line: hops 1.5–2.0 → 2.5 → LJ 2.75–3.25 → wallrun gaps 5–6. Vertical steps rise from 0.5 to 1.5–2.0 (catch, kick).
  **Lamp station L9** stands on a dock coping at about 330 if Q1 B or C is adopted; otherwise it is a rest beat only.
- **F6 Drift: After (360–410).** The pieces are now all **Ruin**: rusted, ivied, their tended lamps still lit. Among them:
  - **The Bell**, enormous, hanging from nothing. Crawl under its lip and climb its inside to the crown. It tolls when touched.
  - **The Great Tree, whole**, floating with its roots hanging in air. Climb the roots (bars), then the trunk. The cycle: the Ruin's sapling grown back into the Wild tree.

  The cloud sea has risen to about 380. Gulls circle. The foghorn sounds.
  **This is the core set once more, as an exam:** H, LJ, D, V, C, K, WR, Cr, F, Ba.
- **F7 The Last Pier (about 420).**
  - A pier deck (2 m wide, planks on posts) floats in a straight line, its posts ending in air.
  - **6 committed jumps** (2.75–3.25) in a dead-straight line mirror the Long Line.
  - It ends at a **5×5 pier head with the lamp**, the same lamp as the start's.
  - The cloud sea lies 2.5 m below the deck, as the sea did at the start.
  - Stepping on lights the lamp (Q3). The camera holds and the haar closes. The last image looks like the first.

### 7.3 Tower generator and engine

- **Fixed order** of floors (it is the timeline). The seed varies:
  - footprint 14–18;
  - floor heights within their bands;
  - the hull types and the order of F4's storeys;
  - mast segment count 5–7 and gap schedule;
  - helix radius 8–14;
  - piece count 18–28;
  - piece selection from **this seed's own** zones (it reuses their records: the houses from this seed's Rooftops or Empty Saltgrave, this seed's crane, this seed's Ship);
  - the Last Pier's length 30–50.
- **The Drift planner** is a spine solver like `Harbour.plan`: rises add up to each section's height, and gaps are drawn from the separation schedule by piece index. Pieces are rigid grid-aligned box sets rotated in 90° steps.
- **Do not voxelise the tower.**
  - A tile's voxel range spans its content's whole height: `NL = kmax−kmin+1` at 0.25 m layers. A 220 m tower would put about 900 layers into a tile, with scratch arrays of tens of MB.
  - Instead a **`TowerStreamer`** (new, in `region.js`) adds the tower's boxes and extras **directly to the World** in **24 m vertical chunks** within reach of the climber, and meshes them as built boxes (like harbour wood extras).
  - Holds come from `_ledgesOf` as usual.
- **Far LOD:** a section-by-section silhouette (like `markGeo`) in an always-loaded chunk, with per-section visibility from the high-haze rule.
- **Rising cloud:** animate `cloud.y` after the climber passes 300 m. It is visual only and has no collision.
- **Win:** the beacon gate moves to the Last Pier head (Q4).

---

## 8. Materials and palettes

### 8.1 Constraints from the look (README "The look")

- Every face is one flat fill. Each surface keeps **one main colour, a second where something grows on it, and at most one accent**.
- Colour changes from block to block, never within one. Materials change in steps of whole blocks.
- Inner lines are drawn at real size (plates, joints, planks) and fade with distance. The ink becomes a deeper shade of the fill with distance.
- Everything is muted, laid on in thin washes.
- **Only fire, lamps and the hand marks glow.** Glass panes are *not* emissive; they are a pale flat fill with a light-stroke glint.

### 8.2 Material set

Today's `PA.Rock.K` ids are `rock 0, hold 1, wood 2, stone 3, far 4, glass 5 (emissive lamp glass), rope 6`. New ids:

| Material | K id | Inner lines (real size) | Light strokes | Used for |
|---|---|---|---|---|
| **plate** (steel) | 7 | seams every 1.5–2 m horizontal, 0.75 m vertical butts, rivet dots along seams | a glint on the upper seam lip | hulls, cranes, gantries, lattice |
| **iron** (cast or wrought) | 8 | none (solid dark) or bolt heads | edge glint | bollards, rails, pegs, rings, sledge shoes, bitts |
| **brick** | 9 | running bond: courses 0.075 m, joints 0.23 | none | yard sheds, winding house, chimneys |
| **pane** (glass, non-emissive) | 10 | glazing bars every 0.5 m | a diagonal glint stroke | roof lights, the winding-house windows, the lighthouse lantern |
| **plaster** (limewash) | 11 | faint course joints where it has worn | none | Saltgrave walls (S), faded (R) |
| **turf** | 12 | grass blade strokes (as the ground) | blade lights | T roofs and walls, fold walls |
| existing **wood** | 2 | plank lines along the axis (0.15–0.2) | | timber of every era (colour by era) |
| existing **stone** | 3 | dressed joints | | granite, drystone (colour by era) |
| existing **rope** | 6 | helical strokes | | rope, rigging, hand-lines |

Bone (Ossuary) uses stone with a bone palette. Rust is a **colour** of plate and iron in the R palette, not a material.

### 8.3 Palettes per era (main / second where something grows / accent)

Linear-space conversion and the shader's grade apply as today. The values are starting points for tuning in screenshots.

| Material | **W** Wild | **T** Timber | **S** Sail | **I** Iron | **R** Ruin |
|---|---|---|---|---|---|
| **Rock** | basalt `#5d6660` / moss `#6e8b4a` / lichen `#c9b860` | `#646a64` / grazed moss `#7b8c55` / lichen | `#686c68` / moss / lichen | `#5f6262` / soot `#4a4a48` / — | `#626862` / ivy `#4f6e3e` / lichen |
| **Soil & grass** (flowers) | peat `#4b3f31`, grass `#7d9e56` (thrift `#d99bb2`) | `#544636`, turf `#8a9a5a` (buttercup `#d9c45a`) | `#5a4c3c`, `#83945a` (daisy `#e6e2d2`) | cinder `#4a4440`, sparse `#6f7d52` (none) | `#4e4536`, rank `#6a8448` (fireweed `#c56a9e`) |
| **Wood** | living bark `#5b4a3b` / moss / — | fresh `#a67c52` / tarred `#3d3129` / ochre paint `#c58c3a` | weathered `#7b6a57` / — / oxblood `#7b302b` | creosoted `#4a3c30` / — / — | rotten grey `#6a6458` / moss `#5e7a45` / — |
| **Stone** (cut) | — | drystone `#8b8a80` / lichen | granite `#8f8d86` / lichen | granite, sooted `#7c7a74` | `#86847c` / ivy |
| **Plaster** | — | — | limewash `#dcd5c4` / green stain `#a7ad8c` | — | faded `#b9b1a0` / ivy / — |
| **Roof** | — | turf `#76884e` | slate `#515a63` | slate, or plate with pane | open (fallen) |
| **Plate** | — | — | — | hull black `#2d2e31` / red oxide `#8c3e2e` / crane yellow `#d3ad3c` | rust `#a35a3b` / ivy / black remnant `#3a3533` |
| **Iron** | — | black `#2b2826` | `#302d2a` | `#3b3936` | rust `#8e4e34` |
| **Brick** | — | — | — | `#9b5b46` / soot `#4a3a33` | `#8f6250` / moss |
| **Pane** | — | — | lantern `#c9d4d2` | sooty `#8fa3a6` | frames only |
| **Rope** | — | hemp `#b39a68` | `#9a8660` (today's) | `#8a7a58` / tarred `#2e2a26` | grey `#8d877a` |
| **Bronze** (the Bell) | — | bright `#b88a48` | verdigris `#6f917a` | `#6f917a` | `#5d8f7a` |
| **Light** (glows) | none | fire `#ff9a3c`, flicker | oil lamp `#ffc46e` | arc `#eef2ff` + red `#d8453a` riding light | the tended lamp `#ffc46e` |
| **Haze / fog** (below the lid) | cool green-grey, fog −15% | warm grey, smoke wisps | today's harbour look | brown-grey, fog +10%, soot motes | blue-grey, fog −5% |

Above the lid the eras keep their material palettes, but sky, sun and haze are shared (clear air). The era reads by its materials, cover and birds.

### 8.4 Per-zone material sets (summary)

| Zone | Main materials (in order of area) |
|---|---|
| Long Line (I) | plate, iron, wood (dolphins), rope |
| Long Line (S) | wood (tarred hulls), rope, stone (lighthouse) |
| Guardship | wood (S) + plate (I deckhouse) + rust stains (R): the one deliberate mix |
| Finger Heads (I/S) | stone, iron, brick (I) / wood fendering (S) |
| Crane Basin | plate (yellow cranes, black ship), brick, pane, iron, rope |
| Graving Docks (S/I) | stone, wood frames / stone, iron, plate |
| Breakers', Drowned Yard | plate (rust), wood (rotten), iron, pane frames |
| Rooftops, Ropewalk | plaster, stone, slate, wood, rope |
| Chapel (T) | wood (tarred), turf, rope, drystone |
| Chapel (S) | stone, plaster, slate |
| Empty Saltgrave | plaster (faded), stone, wood (rotten), bronze |
| Saltpans (S/T) | stone (drystone), wood, salt-white top accent |
| Quarry Rifts | stone (fresh pale cut), wood (derricks), rope, iron |
| Eggers' (T) | rock, iron pegs, wood hut |
| W zones (Bird Cliff, Organ, Rifts, Pine Wood, Great Tree, Ridge, Tor, Slabs) | rock and living wood only |
| Bell Gardens, Felling, Shieling, Kilns, Peat (T) | wood (fresh), turf, drystone, bronze, rope |
| Ship-Road, Incline, Cloud Piers, Mast Yard, Ways, Sledge, Ropewalk Ridge, Ossuary (R) | wood (rotten or greased), iron (rust), brick (Incline house), plaster (ridge), stone |
| Tower F0–F4 | rock → wood (T) → stone (S) → plate and wood (I); Drift pieces keep their source era's palette, faintly bleached |

### 8.5 Engine changes for materials

1. **Cell material codes.** `RO` is a `Uint8Array`. Values today are 0 (none), 1 (rock), 2 (air), 3 (lining) and 4–11 (stone tone 0–7).
   - New: **v ≥ 12 → material cell**, with `mat = (v−12) >> 3` and `tone = (v−12) & 7`. That leaves room for about 30 materials.
   - `Ruins.Draft` gains `put(..., PA.cell(mat, tone))` and `Piece` gains `plate/brick/pane/plaster/turf/iron(...)`.
2. **Meshing.** `terrain.js` maps the cell material to a K id per vertex (`mt`, already a Uint8 per vertex). It bakes the block colour from **the zone's era palette** at mesh time. The zone is known from the zone map at the tile's cell positions.
3. **Extras.** Extras gain `mat` (and the era comes from the zone map). `render.js` `case 'beam'/'post'/...` reads the colour from the era palette instead of `L.trim`. New extra kinds: `plate` (a thin non-bar wall plate), `chain` (bar look). Rung and bar colours follow the material: iron, rope or wood.
4. **Rock palette by zone.** Today the shader picks among **8 palette slots** by height tier fractions (`uTiers`, a vec4: 4 boundaries) and bearing. Changes:
   - palette slots go to **24** (era × altitude band);
   - the shader samples a **zone-map texture** (R8, 2 m per texel; about 500² for a 1 km island) giving the slot per x,z, with altitude bands as now;
   - blending is per voxel block (sampled at the block centre), so colour still changes block by block;
   - `rock.js` `placeMountain` uploads the slots and the texture.
5. **Shader inner lines** for K 7–12 (plate seams and rivets, brick bond, glazing bars, plaster wear, turf blades). Each follows the existing distance fade.
6. **Lamps.** The `lamp` prop gains `light: 'fire'|'oil'|'arc'|'tended'`. Fire flickers; arc is cooler with a bigger halo and an optional red riding light. The tended lamp is today's lamp and is used for stations and lid lines.

---

## 9. Engine fit (what breaks, and the plan for each)

The tech brief's list (§5) applies with these resolutions:

1. **`placeAt`** becomes zone-map based: `{zone, era, band}` → a place id `h_<era>_<band>` with era looks in `places.js`. `offshore` stays for the Line.
2. **`HNODES` / map** is generated from the graph: hubs, plus zones seen (Q6).
3. **The cloud** is tied to TerrainD's own stretch cliff nearest 0.58·top, not `zoneBand[2]`.
4. **`findStart`** looks for room 90–150 m. It must also allow a two-cliff town (the Town Step).
5. **Harbour** becomes the Long Line, Finger Heads and Rooftops zones on the zone kit. `offshore()` widens to |t|<90.
6. **`route()`** returns the **canonical path** through the graph's laid zones (for courses, cairns and scenes). Courses are only allowed outside zone footprints (zones bring their own obstacles).
7. **t_haar** is rewritten around zones (section 11).
8. **Marks:** the 5 waymarks are replaced by hub and zone landmarks on the Haar. TerrainD overrides `findMarks` to return hub positions, so the always-loaded signal chunks become the hubs' lamps and the era lights.
9. **`TIERS` and `palette`:** TerrainD gets its own `TIERS` (8 entries). The shader moves to the zone-map palette (8.5).

**Grid rules hold.** Every collider is an axis-aligned box. Frames are grid axes. Pieces are ≤24 m, keyed by site centre with ≤12 m spill (split ships and long walls into pieces). The tower is streamed separately (7.3).

**Determinism.** Every new generator has its own `hashInt(seed, const)` stream. Piece seeds come from a **per-zone** sequence counter, not the harbour's global `seq`, so adding a piece in one zone never reshuffles another.

---

## 10. Performance budget

| Item | Today (brief) | Target |
|---|---|---|
| TerrainD constructor (incl. harbour) | 0.4–0.6 s | ≤1.5 s, including the graph, validation and sea/town zone pieces. Upper zones are planned eagerly but **built lazily per site on first `warm`**. |
| Worst single yield slice | 17–73 ms | ≤40 ms. New generators `yield` per piece. |
| Town tile | 0.5–0.6 s | ≤0.8 s |
| `Region.begin(all)` | 3.4–3.7 s | ≤6 s (bigger island) |
| `npm test` wall | 94 s | ≤150 s |
| Tower chunk add (24 m) | — | ≤15 ms per chunk, spread over frames |

---

## 11. Build plan (one PR, ordered phases)

Each phase is a commit series that leaves `npm test` green. New source files must be added to `build.js`'s `order` list (flat `src/`, no subfolders) and new tests to `package.json`'s `test` script.

### New modules

| File | Contents | Loaded after |
|---|---|---|
| `src/eras.js` | Era table: palettes, light signatures, look modifiers, audio beds, beat tables, story-chain stage tables | `places` |
| `src/materials.js` | `PA.MAT` (ids, K mapping, line style), `PA.cell(mat,tone)`, palette lookup by era | `eras` |
| `src/haar_graph.js` | Zone pool and legality; seeded draw; edges; validators G1–G10 and E1–E10; story-token matching; repair; canonical graph; zone map builder. **Pure**: needs only terrain facts. | `courses` |
| `src/zones.js` | The zone kit: `Frame`/`Piece` generalised from `harbour.js`, `MOVE` extended, `Spine` planner, check emission, stations | `harbour` (and `harbour.js` then uses it) |
| `src/zones_sea.js` | Long Line, Guardship, Finger Heads, Crane Basin, Graving Docks, Breakers', Drowned Yard, Fish Quay | `zones` |
| `src/zones_town.js` | Rooftops, Ropewalk & Hoist, Chapel & Cut, Cooperage, Empty Saltgrave, Scree | `zones` |
| `src/zones_hill.js` | T1–T3 zones, the lid overlays, the Fold and the Gauge | `zones` |
| `src/zones_high.js` | T4–T6 zones, the Saddle, Tower Foot | `zones` |
| `src/tower.js` | Tower floors F0–F7, the Drift planner, chunked box emission, the far silhouette plan | `zones` |

### Changed modules

| File | Change |
|---|---|
| `terrain_d.js` | Rescale (summit ~200, 7 stretch cliffs, own `TIERS`, `zoneBand`), flank fields per tier, `findStart` room 90–150, cloud tie, `findMarks` → hubs, build graph and zones, zone-map `placeAt`, `palette` → era slots |
| `harbour.js` | Reduced to wrappers over `zones.js`; keeps `bySite`/grow patch and areas (generalised to all zone areas) |
| `terrain_c.js` | `fields` accept per-tier flank specs from a subclass. The Fells' own values are unchanged (t_fells guards this). |
| `ruins.js` | `Draft` material cells (v ≥ 12); grow patch over zone areas |
| `terrain.js` | Mesh material → K id and era colour; `route()` hook for the canonical path |
| `region.js` | `TowerStreamer`; always-loaded chunks for hub lamps and era lights; station spawn (`begin` from a station) |
| `places.js` | Era looks `h_<era>_<band>` (fog, haze, palette slot, birds, audio bed) |
| `rock.js` | K ids 7–12, 24 palette slots, zone-map texture, inner-line patterns |
| `render.js` | Extras by material; lamp light kinds; tower far LOD and era smear; rising cloud; seam fog bump in `lookTarget` |
| `game.js` | Graph map; stations (flare, save/resume; Q1 death option); finish at the Last Pier; stats card (Onsight/Redpoint) |
| `audio.js` | Era beds (wind/birds W, fire T, machinery I, silence R) from existing samples first |
| `README.md` | "How the Haar is made" rewritten |

### Phases

**P0. Route-solver tooling (no behaviour change).**
- New `test/reach.js`: a **patch-graph reachability solver**.
  - It builds standable patches from World boxes (using `Player.standSpot` logic), plus hold segments from `ledgesNear`.
  - Its edges follow section 0's envelope: walk, hop ≤2.5, LJ ≤3.5, drop ≤9.5 (≤12 with roll), catch ≤2.75, kick ≤3.75, wallrun ≤6 with a wall, wall-jump lanes, crawl and slide clearances, bar and dyno spans, hold ladders ≤0.8.
- New `test/drive.js`: per-move drivers (`long`, `kick`, `wallrun`, `walljump`, `crawl`, `slide`, `bar`, `dyno`, `rolldrop`, `face`), factored from `t_haar.js:44-99` and the `t_fells` course drivers.
- **Tests:**
  - `reach.js` proves today's shoals and town connected on seeds 1013 and 2026, and proves a pier with a 4.5 m gap *not* connected without a wall.
  - Each driver passes and fails on synthetic frames at its range edges (in `t_zones.js`).

**P1. Eras and the graph (pure).** `eras.js`, `haar_graph.js`, and stubs of zone kinds with their demand tags, legal eras and token capabilities.
- **`test/t_graph.js`** on **500 seeds** (synthetic terrain facts, plus 3 real TerrainD facts), asserting per seed:
  - G1–G10 and E1–E10 on the abstract graph;
  - fallback rate <5%;
  - determinism (the same seed gives the same graph);
  - mirror symmetry (a mirrored seed's graph is valid);
  - each era on ≥1 route;
  - ≥3 distinct routes by G3;
  - the canonical graph valid.
- It also prints pool usage, so a never-drawn zone is visible.
- **Runtime:** ≤10 s.

**P2. Terrain rescale.** `terrain_d.js` (+ `terrain_c.js` field hooks), `rock.js` `TIERS`.
- **Tests (`t_haar.js` part A):**
  - summit 195–205;
  - 7 stretch cliffs ≥8.5 m;
  - cloud lid within 100–120 and `summit ≥ cloud.hi + 70`;
  - shore room 90–150;
  - the flank fields where the graph expects them;
  - start at sea;
  - determinism.
- `t_chain` (`END=1` locally) still matches streamed ledges.
- `t_fells` is untouched and must still pass.
- Constructor ≤1.5 s.

**P3. Zone kit and materials pipeline.** `zones.js`, `materials.js`; `harbour.js` refactored onto the kit (Long Line, Finger Heads, Rooftops **in their S/I dressing only**); `ruins.js` / `terrain.js` / `rock.js` / `render.js` material cells and K ids.
- **Tests:**
  - `t_zones.js`: every MOVE kind built on a synthetic frame is driven and passes inside its range; outside, the guard cases fail (a jump alone 1.6 m off a wallrun wall falls short, a kick lip 3.75 is not caught without a kick, a 0.9 hold step cannot be climbed hand over hand);
  - old `t_haar` shoal and town drivers pass on the refactored zones;
  - `t_room` and `t_gen` confirm material cells grow holds as stone does;
  - a render smoke probe (`p_haar.js`) shows plate, brick and pane.

**P4. Zone map, looks, thresholds and lights.** Zone-map texture and palette slots, era looks, seam fog bump, lamp light kinds, era smear, audio beds.
- **Tests:**
  - `placeAt` returns the right `{zone, era}` at each zone's ports on 3 seeds;
  - every era seam cell satisfies E4 (it lies on a riser line, a crevasse, a ridge, a threshold piece or the lid);
  - every (era, band) look exists;
  - **G4 fork visibility on real terrain**: from each station, raycast to each option's landmark and light, within budget and unoccluded.
- New probe `p_eras.js` photographs each era and each threshold kind (veil, doorway, top-out, lid) for review.

**P5. Sea and town zones** (all eras), the Guardship and Fish Quay hubs, and stations L1–L3.
- **Tests (`t_haar` part B, per seed for 1013, 2026 and 7):**
  - **route reachability**: for **every** graph path through the sea and town, `reach.js` connects each zone's in-port to its out-port and each out-port to the next in-port;
  - **driven checks** on every move edge of the canonical path, plus one random path per seed (all paths with `FULL=1`);
  - **ability coverage on built geometry**: each zone's emitted mandatory moves match its ● tags (a zone tagged ● WR must emit a wallrun check whose driver passes and whose no-jump guard fails);
  - fork visibility at H1 and H2;
  - station patches are safe (no lethal edge within 3 m; spawn at the lamp is standable).

**P6. Hill zones T1–T3**, lid overlays, the Fold and the Gauge, stations L4–L5.
- **Tests:** as P5 for T1–lid, plus:
  - **fair blindness**: lid mandatory edges are only H ≤2.0 or climbing, and every landing is within 4 m of its take-off;
  - the Scree joins the shore to T1 (`reach.js`, walk-only).

**P7. High zones T4–T6**, the Saddle, Tower Foot, stations L6–L7.
- **Tests:** as P5 for T4–T6, plus a full-island reachability check, pier to Tower Foot, on every enumerated path for 3 seeds (≤40 s with `reach.js`; `FULL=1` for 20 seeds).

**P8. Tower.** `tower.js`, `TowerStreamer`, far LOD, high haze, rising cloud, the Last Pier finish.
- **New `test/t_tower.js`:**
  - the separation schedule is monotone;
  - every mandatory edge is driven (dyno ladder, Drift hops, LJs, wallruns, the bell crawl, the pier LJs);
  - chunk add ≤15 ms;
  - pieces reuse this seed's own zone records;
  - the floor order matches the era order;
  - win at the pier head.

**P9. Story tokens and stations.** Recurring objects dressed per token; the station flare; save and resume; the death option per Q1; graph map; Onsight/Redpoint card.
- **Tests:**
  - per seed, the tokens placed in the world match the graph's assignment (E9, E10);
  - **resume determinism**: resuming at each station regenerates an identical world (box hash around the station) with a standable spawn;
  - pace rule G9 on built geometry (estimated route time between stations from path length and move counts).

**P10. Performance and polish.**
- Measure tile and yield costs with `t_chain`; add yields.
- Keep the `npm test` wall ≤150 s (heavy seeds behind `FULL=1`).
- Update `README.md` and run the screenshot probes.

### What each phase's tests assert (cross-reference)

| Assertion | Where | Phase |
|---|---|---|
| **Route reachability per seed** (every graph path connected on built geometry) | `t_haar` B (+ `reach.js`) | P5–P7 |
| **Ability coverage** (abstract: every path has every core move; built: every ● tag has a passing driven check) | `t_graph` G1; `t_haar` B | P1, P5–P7 |
| **Fork visibility** (landmarks and light signatures within budget and unoccluded from stations) | `t_graph` G4 (abstract), `t_haar` (raycast) | P1, P4–P7 |
| Era coherence (E1–E10) | `t_graph`; `t_haar` (E4 on the zone map; tokens in the world) | P1, P4, P9 |
| Move envelopes (pass inside, fail outside) | `t_zones` | P0, P3 |
| Tower | `t_tower` | P8 |
| Stations and resume | `t_haar`, `t_station` (or part of `t_haar`) | P5–P9 |
| The Fells unchanged | `t_fells`, `t_seal` | every phase |

### What to cut first (in order, if the PR must shrink)

1. **Pool-only zones**: Cooperage, Peat Cuttings, Kiln Terraces, Shieling, Tarn Steps, The Watch, Mast Yard, Ossuary, Drowned Yard. Keep the pool at ≥3 per tier, with ≥2 eras per tier still possible.
2. **The era-dependent tower smear and the per-era audio beds.** One smear colour; today's beds.
3. **The rising cloud sea and the high-haze reveal.** The tower is simply visible above the lid.
4. **Map screen from the graph.** Keep a linear `HNODES` by tier.
5. **Second dressings of dual-era zones** beyond what keeps ≥2 eras per tier: keep Long Line (I), Graving Docks (S), Chapel (T), Saltpans/Organ (S, W), Eggers'/Bird Cliff (T, W), Rifts/Quarry (S, W), Ways/Slabs (R, W).
6. **F5–F6 length.** Shorten the Drift from about 110 m to about 60 m and drop the floating Tree (keep the Bell).
7. **Inner-line patterns** for the new materials. Flat fills with joints only for brick and plate.
8. **Island rescale to 200 m.** Keep 125 m and 4 cliffs, and get the length from longer zones plus the tower alone. This is the last resort, because it costs the "much longer" brief most.

**Never cut:** `t_graph` validation, `reach.js` route reachability, era thresholds (E4), the stations (rest and save), the move-envelope corrections.

---

## 12. Open questions, ranked by impact

1. **Death and checkpoints.** At 65–95 minutes, should a death send you back to the last lamp?
   - **A, strict:** today's rule; stations are rest and save only.
   - **B, Redpoint (recommended):** continue from the last lamp, with the run graded Onsight or Redpoint and the fall count shown.
   - **C:** one spare per hub segment.

   This decides P9's scope and whether L9 exists on the tower. Save and resume (bivouac) is proposed either way.
2. **Direction of time.** v2 runs the island **backwards in time** as you climb (Iron at sea → Wild above the cloud) and the tower **forwards** through every era to the Last Pier. Is that the reading you want? The alternatives are:
   - time by sector only (each flank one era, top to bottom);
   - time running forward with altitude (Wild at sea, Ruin at the summit), which conflicts with your example of a timber town above an industrial shipyard.
3. **Run length and the finish line.** Is about 75 minutes right? Is the **tower mandatory** for the win, or is reaching Tower Foot (the old summit fire) a finish, with the tower as the full ascent and graded separately?
4. **The Ruin seam.** Should the future appear in short runs scattered up the island (as written, ≤2 in a row), or as one continuous "Exodus road" from the yard to the Ways?
5. **Two eras in one view above the cloud.** In clear air, a Wild flank and a Ruin seam are seen across a gully at once. Is that the intended effect (I think it is the strongest image of "the same island at different times"), or should a high haze hide the other flank?
6. **The lamps.** The tended lamp appears in every era, the Wild included, and doubles as the checkpoint. Do the lamps light **as you reach them** (so the ending shows your route as a line of light), or are they always lit (someone tends them)?
7. **Accents within the muted look.** Are crane yellow, oxblood strakes, red oxide and fireweed pink acceptable as each surface's one accent? Is the arc lamp's cool white OK beside the warm lamps, given that only lights glow?
8. **Island scale.** Raising the Haar's summit to about 200 m and its radius to about 500 m changes the coarse mesh, `Region.begin` and every Haar-run test (t_arm, t_chain, t_room, t_mantle, t_gen). Acceptable, or should the length come only from longer zones and the tower (cut 8)?
9. **Water and lethality** (carried from v1). Open water stays instant death. Swimming, or a ladder out, would make the yard far more ambitious.
10. **Seeing the web.** Should the map (Tab) show the zone graph as you discover it, with era icons, or stay hub-only?
11. **Audio per era.** How much new sample budget is there: machinery and hammering (I), fire and adzes (T), stream (W)?
12. **The Scree.** Keep it as the no-skill bypass of the town, or make it a dead end with a view?
