# The Haar, redesigned: level-design document (v1)

*Scope: the default island only (`terrain_d.js`, `harbour.js`, plus new zone generators). The Fells stay as they are.*
*Status: design only. No source has been changed.*

User decisions folded in:
1. The Haar is redesigned in place. The Fells are untouched.
2. Branching is a **braided web**. Each altitude tier offers 2–3 zones that cross-link sideways. Routes split and rejoin 3–4 times between the shore and the tower.
3. The graph is **seeded**. The seed picks which zones appear and how they connect, from a pool bigger than any one run uses. Validity rules (section 3) guarantee ability coverage and fork visibility on every run.
4. The **tower** is Euclidean throughout. Its first floors are a believable built tower. Above them it grows gradually more dreamlike and breaks into floating pieces, spaced further apart and stranger the higher you go. It never becomes non-Euclidean.

---

## 0. The move budget (measured from the code, not guessed)

Every dimension in this document is derived from `PA.TUNE` in `src/player.js` and from what the existing generators already prove works in `harbour.js`, `courses.js`, `ruins.js` and `terrain_c.js`. Gravity is 22 m/s².

| Move | Engine fact | Design range used here |
|---|---|---|
| **Run** | walk 2.8, run 6.2 m/s, about 0.7 s to reach full run | committed jumps need **≥4 m of run-up**, or a landing from the previous running jump on a top **≥2.5 m long** (the "flow rule", to be confirmed by the test drives) |
| **Hop** (running jump, level) | jumpV 7.2 gives an apex of 1.18 m and 0.65 s in the air, so a full-speed flat jump in theory clears about 4.0 m | **hop 1.5–2.5 m** (the harbour's `MOVE.hop`); rise −0.5…+0.5 |
| **Committed jump** | same physics | **2.75–3.25 m** level, up to **3.5 m with a ≥1 m drop**. Never more than 3.5. Anything ≥4.5 m needs a wallrun. |
| **Drop** | | gap 1.5–2.5 with a fall of 0.5–1.25 (`MOVE.drop`). Longer drops are below. |
| **Step** | stepH 0.52 | stairs of 0.25–0.5 can be walked |
| **Vault** | vaultTop 1.25 over the feet | **0.75–1.25** (hurdle ribs 0.8–1.1, breakwater walls 0.75–1.0) |
| **Catch** | catchTop 2.1 over the feet | **1.5–2.0** (the harbour uses 1.5–1.75; blocks 1.5–2.0) |
| **Kick-up** | kickV 5.6 on a wall hit head-on, worth about +0.7 m | lips **2.5–3.4** over the feet (ramparts 2.9–3.4) |
| **Climb** | sills and edges are holds; risers 6–8.5 m, stretch cliffs 9.5–12 m | sill columns 1.0 m apart (±0.25); anything ≥3.5 m is climbed by holds |
| **Wallrun** | ≥3.6 m/s entry, wall ≥1.9 m over the take-off, ≤0.85 m to the side, ≤1.6 s, about 8 m along | gap **4.5–6.0 m**; the wall runs from 4 m before the gap to 3 m past it, and the run-up is level for 4.5 m beside the wall (as `Harbour.wallrun`) |
| **Wall-jump** | off a wallrun: vy 6.6, ≥6.4 m/s, pushed off the wall | lane between parallel walls **2.0–3.5 m**; an angled jump-off to a second fin 3.5 m away (the Vents' crossings) |
| **Crouch / crawl** | crouchH 1.0, 1.4 m/s | holes **1.25 tall** (1.5 at the mouths), 1.0–1.5 wide, 1.5–8 m long |
| **Slide** | needs ≥4.4 m/s; decel 3.2, plus 7 after 0.75 s, so it carries about 4–4.5 m | underside **1.2–1.4 m** over the lane, **≤3 m deep**, with ≥4 m of run-up |
| **Roll / fall** | hard landing from 12.5 m/s (a fall of about **3.5 m**: stun and stamina lost); death from 20.5 m/s (about **9.5 m**); rolled death from 24.5 m/s (about **13.6 m**) | drops of 3.5–6 m are "roll-advised"; 6–9 m are "roll or be stunned near an edge"; **9.5–13 m only rolled**; anything deeper is lethal |
| **Dyno** | 5.6–9.2 m/s from a hang, so the body rises 0.7–1.9 m | throw gaps **1.4–1.8 m** vertical (1.9 is the hard maximum) |
| **Bar** | thin boxes are holds; a jump catches a bar at about 2.15 over the take-off; hands shuffle and never cross | rungs and ribs **0.75–0.9 m** apart; monkey runs of bars 0.6–0.9 apart; traverse speed 0.85 m/s |
| **Lowering** | crouch at a lip, reach down and take the edge | onto anything a hang can reach (≤1.0 m below the hang) |
| **Elbow rest** | a top ≥0.26 m deep lets the forearms rest; it barely tires | belfry ledges and wagon tops 0.5 m deep, every ≤8 m of sustained climbing |
| **Slab** | stepped faces 0.22–0.42 in per step; the body cannot stand on them | greased launching ways, capsized hull flanks |
| **Water** | falling into the sea = death (as now) | open water is always lethal; dry docks, pits and quarry floors can be climbed out of |

Abbreviations used in the matrices: **H** hop, **LJ** committed long jump, **D** drop, **V** vault, **C** catch, **K** kick, **WR** wallrun, **WJ** wall-jump, **Cr** crawl, **Sl** slide, **Ro** roll, **F** face climb (holds/sills), **Sb** slab, **Lo** lowering, **Dy** dyno, **Ba** bars, **Bl** balance (a top ≤1 m wide), **ER** elbow rest / stamina management.

**Core set.** Every complete route must contain at least one **mandatory** instance of each of these: H, LJ, D, V, C, K, WR, Cr, F, Ba. The others (WJ, Sl, Ro, Sb, Lo, Dy, Bl, ER) are **signature moves**. They give routes their character, and the graph rules ensure each route has a different mix.

### Altitudes (sampled from seeds 1013, 2026 and 7 with `TerrainD`)
- Sea 0. Pier deck 2.5. Island radius about 380 m. Summit about 125 m.
- Stretch 0 (shore and town): the shore rises to about 10 m, then the first cliff (about 12 m) brings you to a **lip at 18–24 m**. The shore to cliff-foot distance is 57–73 m.
- Tier 1: lip 22 → **46**. Tier 2: 46 → **72**. **The cloud lid is at 64–74.** Tier 3: 72 → **98**. Tier 4: 98 → **125**.
- The Fells' flank fields stay in the ground. On one flank of tier 1 the benches are **pillar fields**; on one flank of tier 2 they are **fissure fields**. Zones are placed to use them, not to fight them.

---

## 1. The zone graph

### 1.1 Node vocabulary
- **Zone**: a parametric generator about 40–90 m across in one altitude tier and one **sector** (left, centre or right of the climb's bearing as seen from the town).
- **Hub**: a small convergence space where braids rejoin and where every fork is signposted. There are always **4 hubs**: Guardship (shipyard), Fish Quay (town), the Gauge (just above the cloud), Tower Foot (summit). These are the "split and rejoin 3–4 times" of decision 2.
- **Edge types**:
  - **Up**: a zone's exit up a riser or cliff into the zone above.
  - **Side**: a lateral cross-link along a bench into the neighbouring sector at the same tier. It costs some extra obstacles but no extra height.
  - **Hub**: a zone into or out of a hub.

### 1.2 The pool (larger than any run uses)

| Tier (alt) | Pool, with sector constraint | Picked per run |
|---|---|---|
| **Sea** (−7…14) | **The Long Line** (C, *always*), **Crane Basin** (L/R), **Graving Docks** (L/R), **Breakers' Beach** (L/R) | Line + 2 of the 3 side zones |
| **Town** (0…24) | **Rooftops** (C, *always*), **Ropewalk & Fish Hoist** (L/R), **Chapel & Smugglers' Cut** (L/R), **Cooperage & Smokehouses** (L/R), **Scree** (far L/R, *always*: the walking fallback) | Rooftops + 2 of 3 + Scree |
| **Tier 1** (22…46) | **Saltpans** (needs the pillar flank), **Ship-Road** (C or any), **Eggers' Cliff** (needs an overhanging flank), **Peat Cuttings** (any) | 3 of 4 |
| **Tier 2** (46…72) | **Quarry Rifts** (needs the fissure flank), **The Incline** (any; needs a straight fall-line), **Bell Gardens** (any), **Kiln Terraces** (any) | 2–3 of 4 |
| **Cloud band** (64…74) | **Haar Lid** overlays (one per tier-2 zone; their kinds follow the zone below): *Bell Line*, *Lamp Posts*, *Fixed Rail* | automatic |
| **Tier 3** (74…98) | **Cloud Piers** (the flank facing the open cloud sea), **Mast Yard** (any), **The Watch** (any), **Sledge Stair** (any) | 2–3 of 4 |
| **Tier 4** (98…125) | **The Ways** (C, *always*: it points at the tower), **Ropewalk Ridge** (needs a ridge crest), **Ossuary Terraces** (any) | Ways + 1–2 |
| **Summit** | **Tower Foot** hub → **The Tower** | always |

One run uses about 13–16 zones out of a pool of 24.

### 1.3 ASCII map: one example seed (side elevation; altitude up, sectors across)

```
 ALT m   LEFT (ochre: ropers' way)        CENTRE (red: shipwrights' way)      RIGHT (white: bell way)
 ~300                          ·  ·    [T6 THE LAST PIER]    ·   ·            (floating, wide apart)
 ~250                       ·    [T5 DRIFT: hulls, houses, cranes in air] ·
 ~205                              [T4 THE MAST, PULLED APART]
 ~175                              [T3 THE DOCK STOOD ON END]
 ~150                              [T2 THE HULL STOREYS]
 ~137                              [T1 THE CRADLE]
 125 =================================(( TOWER FOOT ))=====================================  hub 4
              ^                                ^      ^                           ^
 98-125  [Ropewalk Ridge] <--side-->  [THE WAYS] <-------side------> [Ossuary Terraces]
              ^         ^                  ^    ^                       ^
 74-98   [Cloud Piers] <--side-- (( THE GAUGE )) --side--> [Mast Yard]               hub 3
              ^                  ^      ^      ^                   ^
 64-74 ~~~~~~[Bell Line]~~~~~~~~~~~~~[Lamp Posts]~~~~~~~~~~~~~~~~~[Fixed Rail]~~~~~~~~  CLOUD LID
 46-72   [Quarry Rifts] <--side-->  [THE INCLINE] <--side-->  [Bell Gardens]
              ^      ^________________^      ^______________________^
 22-46   [Saltpans] <----side---->  [SHIP-ROAD] <----side---->  [Eggers' Cliff]
              ^                         ^                            ^
 lip 18-24 (Hoist wheelhouse)       (Bell Tower top)              (shrine hatch)
 0-24    [Ropewalk & Hoist] <-side-> [ROOFTOPS] <-side-> [Chapel & Smugglers' Cut]  ...Scree (walk)
              ^________________________ ^ ___________________________^
 2-4                              (( FISH QUAY ))                                    hub 2
              ^                         ^                            ^
 -7-14   [Crane Basin]            [LINE: finger heads, mole]   [Graving Docks]
              ^_________________________^____________________________^
 3-7                              (( GUARDSHIP / lighter L2 ))                       hub 1
                                         ^
 2-5                              [THE LONG LINE: trunk]
 2.5                              (PIER HEAD)  START
```

### 1.4 Plan view of the sea and the town (s = into the island from the quay face, t = across)

```
  t=-60        t=-30          t=0            t=+30         t=+60
   |             |             |               |             |
   |   CLIFF ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ |  s≈60 (foot), lip 18-24
   | [Hoist trestle]      [Bell Tower]          [chapel rock/cut]
   | [net lofts]   [merchant][warehouse]        [graveyard terraces]
   | ====ROPEWALK (80-120 m along t)====   [sail loft]  [chapel]
   |          [cottages] [lean-to]  MARKET SQUARE (fingerpost)
   |=================== FISH QUAY  s=-4..2 =========================
   | [gantry][hammerhead]   | mole |          [dock1][dock2][dock3]
   | [fitting-out ship]    finger heads ::::    [caisson]  [slip ->inland]
   |   CRANE BASIN           |pontoon|          GRAVING DOCKS
   |                      [GUARDSHIP]==L2       s≈-70
   |                          capsized hull
   |                           smack, lighter, dolphins      THE LONG LINE
   |                           jetty                          (t=0 ±1 m, dead straight)
   |                         [PIER HEAD]  s=-150              lighthouse rock (t ±16-22)
```

### 1.5 Three example full routes (on the seed drawn above)

| Route | Sea | Town | T1 | T2 | Cloud | T3 | T4 | Character |
|---|---|---|---|---|---|---|---|---|
| **R1 Keel Line** (red) | Long Line → finger heads | Rooftops → Bell Tower | Ship-Road | Incline | Lamp Posts | Gauge → Cloud Piers | The Ways | rhythm, balance, sustained bars |
| **R2 Rope Road** (ochre) | Long Line → Crane Basin | Ropewalk & Hoist | Saltpans | Quarry Rifts | Bell Line | Gauge → Cloud Piers | Ropewalk Ridge | momentum: wallruns and wall-jumps, little face climbing |
| **R3 Bell Road** (white) | Long Line → Graving Docks | Chapel & Cut | Eggers' Cliff | Bell Gardens | Fixed Rail | Gauge → Mast Yard | The Ways | climbing, crawling, lowering, dyno |

The number of distinct pier-to-tower paths on this seed, counting only up-edges, is 3 (sea) × 3 (town) × 5 (town exit to T2: L1, C3, R1) × 4 (above the Gauge) = **180**. Side links add more.

---

## 2. Story, told only environmentally

There are no words in the world: no painted names, no notes. Everything is told by objects, their orientation, and their absence.

**The history, in five layers that the climb passes through in order:**
1. **Saltgrave lived from the sea under the haar.** There are nets, fish racks, smokehouses, a lighthouse, and a shipyard with real ships.
2. **The sea failed them.** The fish racks are empty and the saltpans are dry. Wrecks lie in the shoals (the capsized hull, the Breakers' Beach). The newest rows of graves are sailors' graves, each with an anchor stone.
3. **They looked up.** Lookouts (Eggers' Cliff, The Watch) have telescopes pointing **up at the cloud's top**, not out to sea. The Gauge, a graduated stone column above the lid, records where the cloud lay year by year. They came to see the cloud as a second sea, the **Upper Sea**.
4. **They moved the shipyard uphill, stage by stage.**
   - In the yard, every crane jib is slewed to point at the mountain. One slipway runs **inland**: its launching ways go up the beach, not down into the water.
   - The moored ships have had their masts pulled. The masts are seasoning in the Mast Yard, 80 m up.
   - Keels lie stranded on sledges up the Ship-Road where the hauling stopped. Quarried blocks carry the same mason's marks as the tower's lower courses.
   - The town's bell is missing from the Bell Tower. It hangs in a frame in the Bell Gardens, halfway up, and an identical bell tolls from the tower.
   - Above the lid, piers are built out over the cloud sea, with bollards and mooring rings. A fishing smack sits hauled up at the end of one, as if waiting for a tide of cloud.
5. **They built the launch.** The Ways (tier 4) are greased launching ways running uphill to a cradle at the summit. A keel stands on end in it, and the tower is built from all of it: hulls, houses, the dock, the mast.
   - The lower floors are what people could build.
   - Above that, the pieces float apart, each still recognisably something from below. Either the work was finished by something that wasn't them, or the "ship" was launched and you are climbing its wake.
   - The game never says which.

**Recurring motifs** (one or two per zone, never a monologue):
- **Doors left open and tables set.** People left in good order, as if for a voyage, not in panic.
- **Lit lamps along the ways up.** Someone still tends them. The lamps are the only glowing things, so they are both the signposting and the mystery.
- **Everything points up**: jibs, slipways, telescopes, ladders lashed to gables, weathervanes jammed pointing at the summit.
- **Sea things where the sea isn't**: mooring rings in quarry walls, anchors used as counterweights on the Incline, gull calls and the foghorn at 250 m.
- **The same lamp at both ends**: the pier-head lamp at the start reappears at the tower's last pier.

**Per-tier beat list** (dressing tables the generators draw from):

| Zone | 2–4 beats (props, all buildable from boxes, bars, lamps, smoke, flags) |
|---|---|
| Long Line | masts pulled (stumps and empty mast-steps); capsized unfinished hull with no deck beams; lamp on every second top |
| Crane Basin | jibs all slewed inland; crates of rope coils and pitch barrels stacked for loading, never loaded |
| Graving Docks | ship-in-frames, unplanked; Dock 2's keel blocks empty (the keel is gone); slip No. 1 runs **inland** |
| Breakers' Beach | wrecks broken up for timber, the frames stripped in neat order (salvaged, not lost) |
| Rooftops | ladders lashed upright to gables; the Bell Tower's belfry empty, the headstock still there |
| Ropewalk | one rope still on the walk, running out of the far door and up the cliff (a line of bars guiding the Hoist) |
| Chapel | graves facing the mountain; the newest row of sailors' graves ends mid-row |
| Cooperage | barrels stacked by the hundred, provisions-sized |
| Saltpans | dry pans, salt blocks squared and stacked for carrying |
| Ship-Road | keels on sledges, capstans, drag ruts; one hull broken across a riser where it fell |
| Eggers' Cliff | egg pegs in the overhang; the lookout's telescope pointed up at the lid |
| Peat Cuttings | fuel stacked by a cutting face; carry-frames abandoned |
| Quarry Rifts | numbered blocks with the tower's marks; mooring rings in the quarry walls |
| Incline | wagons stopped mid-slope, an anchor as a brake weight; the winding-house chimney still smoking |
| Bell Gardens | casting pits; the town's bell in a timber frame; a mould for a far larger bell |
| Kiln Terraces | pitch and tar kilns; tar for caulking hulls at 60 m altitude |
| Haar Lid | posts with lamps and small bells every 6 m; tally notches cut in each post |
| Gauge | a graduated column with years of cloud-line notches, rising |
| Cloud Piers | bollards, rings and a hauled-up smack on the end of a pier over the cloud |
| Mast Yard | the moored ships' masts, racked and seasoning |
| The Watch | instrument masts, a log-hut with a chair facing up |
| Sledge Stair | the last sledges, empty, at the top of a cut stair |
| The Ways | greased ways uphill, empty cradles, the launch trigger knocked out |
| Ropewalk Ridge | a second, roofless ropewalk along the crest: the longest rope, made to reach |
| Ossuary | the islanders' bones, neatly laid, facing the tower (some stayed) |

---

## 3. Seeded graph generation and validity rules

### 3.1 Pipeline (runs once per seed, before any tile grows, beside `findStart`)
1. **Terrain facts.** The existing `TerrainD` gives the bands, flanks (which sector holds the pillar field, the fissure field, the overhang flank), the shore bearing, the town's room, and the cloud lid.
2. **Sectors.** Seen from the town, the sectors are C = bearing ±20°, L = −20…−70°, R = +20…+70°. A seed coin flip mirrors the zone assignment, so the ochre ways are not always on the left.
3. **Draw zones** per tier from the pool, by weight, honouring each zone's sector constraint (for example, Saltpans only where the pillar field lies; Quarry Rifts only on the fissure flank). If a constrained zone has no legal sector it is not drawn.
4. **Draw edges.**
   - Every zone gets ≥1 up-edge into the tier above.
   - Neighbouring sectors in a tier get a side-edge with probability 0.7, and each tier has ≥1.
   - Hubs collect everything at the four fixed points.
   - A zone's up-edge may go to a non-adjacent sector only via a hub.
5. **Validate** (below). If validation fails, **repair** deterministically: swap a zone for another of its tier, or add a side-edge. Then validate again, up to 50 tries. After that, use the **canonical graph**: Line, Rooftops, Ship-Road, Incline, Gauge, Cloud Piers, Ways, with Crane Basin/Ropewalk/Saltpans/Quarry on one side and Docks/Chapel/Eggers/Bell Gardens on the other. The canonical graph is known valid.
6. **Lay zones.** Each zone generator gets a frame (origin, a grid axis, ground sampler), its in/out ports, and an RNG `hashInt(seed, zoneKind*977 + tier)`.
7. **Verify geometry.** Each generator also emits its own move-edge checks, which the test suite drives, as `t_haar` does today.

### 3.2 Validity rules (all checked on the abstract graph with each zone's ability tags; section 6)
1. **Coverage.** Every source-to-sink path (pier to Tower Foot, side-edges included) contains a **mandatory** instance of each core move (H, LJ, D, V, C, K, WR, Cr, F, Ba). Paths are enumerated; at ≤16 zones that is cheap. The tower covers everything again, but the rule is checked **without** the tower, so the island itself teaches each core move before the finale asks for it.
2. **Braiding.** There are exactly 4 hubs and ≥2 zones in each tier between hubs. Each tier has ≥1 side-edge. The number of distinct up-paths is ≥24.
3. **Distinct routes.** There are ≥3 paths whose **signature vectors** (counts of WJ, Sl, Ro, Sb, Lo, Dy, Bl, ER) differ pairwise by L1 ≥ 4, and whose zone sets overlap by ≤50% outside the hubs.
4. **Visibility.** At each fork node (hubs and zone exits with ≥2 out-edges), every out-option's **landmark** is within the sightline budget: ≤35 m below the cloud (fog), ≤200 m above it, and unoccluded at eye height from a marked **viewpoint**. Checked by raycasting the coarse heightfield plus the landmark silhouettes.
5. **No tier jumps.** No up-edge skips a tier; the Incline is the one exception (it may connect T1 directly to the lid), and it then counts as T2.
6. **Neighbour variety.** No up-edge joins two zones that share their top-2 signature moves, so consecutive zones always ask for different things.
7. **Fair blindness.** Zones whose up-edge passes through the cloud band take a Haar Lid overlay, which forbids LJ, WR and Dy on its mandatory line.
8. **Difficulty.** Each zone has a difficulty in [1, 5] from its parameters. Along any path, difficulty never drops by more than 2 between consecutive zones, and tier 4 is ≥3.
9. **The fallback exists.** The Scree must connect the shore to tier 1 on every seed. It is the "walk round" (as today), and it **does not** count toward coverage. Taking it simply means tier-1 zones must cover what the town would have.

---

## 4. The zones

Each entry gives: **Fantasy**, **Layout** (with dimensions), **Demands / avoids**, **Obstacles**, **Sightlines**, **Signposting**, **Failure**, **Generator** (parameters and seed variation).

Common generator kit, an extension of the harbour's `Frame`/`Piece`/`MOVE`:

```
Zone { kind, tier, sector, frame: Frame(x, z, a∈grid), ports: {in[], out[]},
       plan(rng, budget) -> Spine{ tops[], edges[{from,to,move,params}] }   // like Harbour.plan: rises solved to the height budget
       assets(spine)     -> Piece[] split per 24 m site (≤12 m spill)       // exact faces where moves happen, the rest weathered
       dress(rng)        -> props from the zone's beat table
       landmark          -> {x,y,z, silhouette, glow}
       checks            -> [{edge, driver}]                               // fed to t_haar
       fallback()        -> a plain stair of the zone's own kit }
```
`MOVE` gains: `long [2.75,3.25]×[-0.25,0.25]`, `kick [0.5,0.75]×[2.5,3.25]`, `wallrun gap [4.5,6]`, `walljump lane [2,3.5]`, `crawl`, `slide`, `bar`, `dyno [1.4,1.8]`, `rolldrop [3.5,9]`.

---

### SEA

#### S0 Pier Head (start, 2.5 m)
- **Fantasy.** The same lit lamp as now, on a 5×5 timber head. The fog is so thick you see only lamps.
- **Sightline.** The **Long Line** runs dead straight away from you along t=0. Lamps on every second top make a row of glows fading into the haar. To one side is the lighthouse beam (kept). Further off are faint red (cranes) and white (dock floodlamps) glows.
- **Generator.** As now, s = −150.

#### SEA-1 The Long Line (trunk, always) — 2–7 m
- **Fantasy.** The moorings: ships and dolphins moored in a line in the outer roads. It is a runway of committed jumps from ship to ship. **This is the brief's long straight line**, about 110 m long, with every top centred on t=0 ±1 m so the whole sequence can be read from the pier.
- **Layout (s from −145 to about −35).** Order drawn by seed within the constraints below:
  1. **Old jetty**: 11 m × 2 m, deck 2.5. This is the run-up.
  2. **Dolphin cluster**: timber piles, top 3.0, 2.5×3 m. Hop 2.5 from the jetty, rise +0.5.
  3. **Lighter** (a flat barge), 9×4 m, deck 2.75. LJ 3.0. A hatch cover runs across it, 1.0 high: vault.
  4. **Smack**: a fishing boat 14×4.5 m, deck 2.5, bulwarks 0.75 (vault onto, then down). A deckhouse in the middle is 2.5 tall. Either take a side deck 0.75 wide (balance) or catch its roof (2.25 over the deck: kick or catch). Its bowsprit is a bar 3 m out at 3.5 m height: an optional hand traverse.
  5. **Dolphin**: top 2.75. LJ 3.25 with a drop of 0.25 from the smack's bow.
  6. **Capsized hull**: 16×5 m, keel-up and unfinished. Its keel ridge is 0.5–1.0 wide with the top at 4.5. **Catch**: the lip is 1.75 over the dolphin. Then **balance-run** the keel for 16 m. The flanks are slab steps down to the water, unstandable.
  7. **Lighter L2**, 10×4 m, deck 3.0. LJ 3.0 with a 1.5 drop off the keel's end.
- **Demands:** H, LJ (×3–5), D, C, Bl. **Optional:** V, Ba. **Avoids:** F, Cr, Dy, WJ. This is a pure locomotion opening.
- **Failure:** every gap is open water, so a miss is death (as now). Restarts are cheap: the Line is 60–90 s long.
- **Generator parameters.**
  - Hull catalogue {lighter 8–10 m, smack 12–16, schooner 20–28 (split across 2 pieces), dolphin 2–3, pontoon 5–7, capsized 14–18}.
  - Pick count n = 6–8. Gaps are drawn from `MOVE.hop`/`long`/`drop` with ≥3 `long` edges.
  - Constraints: tops ≥2.5 m long after a `long` landing (the flow rule); the first `long` follows ≥4 m of run-up.
  - Hull bodies are stepped cells. Beam narrows by 0.5 per 0.25 below the waterline-ish chine, which gives tumblehome; deck and bulwark are wood boxes.
  - The order is shuffled under the constraint that the capsized hull is never first or last.

#### HUB 1: Guardship (about 3–7 m)
- **Fantasy.** A big old hulk, 30–36 m long (split across 2–3 site pieces), moored across the end of the Line as a guard ship. Lighter L2 lies along its flank.
- **The fork.** Three options from L2:
  - **Straight (red):** wallrun along the Guardship's hull flank. The wall is 4.0 over L2's deck, straight and grid-aligned, from 4 m before a **5.0–5.5 m gap** to 3 m past it, onto the **pontoon**. This is the Line's continuation.
  - **Left / right:** climb the Guardship. Its accommodation ladder is collapsed, but its gunports form a sill column 1.0 apart, 4 m up. From its deck at 7.0 (the shipyard's **one high vantage**) you see both side zones. Leave down the port gangway (a 3 m sloped plank, walk) or the starboard anchor cable (bars, lowering) into the Crane Basin or the Graving Docks.
- **Signposting.**
  - The Guardship's deck has a mast stump with three fingerboards: plain boards, painted red, ochre and white, pointing.
  - From L2 the red line of lamps continues past the wallrun gap. Over the bulwark, the ochre lamps on the crane jibs and the white dock lamps are visible at about 25–35 m.
  - First time here, the hint is "wallrun", with the alternative shown by the gunport handholds glowing as holds do.

#### SEA-2a Line continuation: Finger Heads and the Mole (centre) — 2.5–4 m
- **Layout.**
  - Pontoon 6×3 (top 3.0).
  - Then **four finger-pier heads** in a straight line across the basin mouth. Each is 3.5 m deep along s, top 2.75, with **water gaps of 2.75–3.25**. That is four committed jumps back to back "between docks"; landing on 3.5 m tops keeps the flow.
  - Then **the Mole**: 13–16 m of breakwater with walls across it (vault 0.75–1.0) and bollards (0.5 steps).
  - A final **drop** of 0.5–1.0 onto the quay.
- **Demands:** LJ (×4), WR (at the hub), V, D. **Avoids:** C, K, climbing.
- **Generator:** the `Harbour.shoals` code generalised. Finger count 3–5, the mole's wall spacing 3.5–4.5.

#### SEA-2b Crane Basin (side) — 0–14 m
- **Fantasy.** The fitting-out basin. A ship lies alongside half rigged; there is a travelling gantry on rails and a hammerhead crane with its jib slewed toward the mountain. Cargo is stacked for loading.
- **Layout (along s, about 50 m):**
  1. Off the Guardship's gangway onto the fitting-out quay apron (2.5).
  2. **Crate stacks**: 1.5 m cubes, 1–3 high. Catch 1.5, then kick to 3.0 (a lip 2.75–3.0 over the feet).
  3. **Gantry**: legs 6 m apart; the girder top is 7.0 and 1.0 wide. The run is along the girder. At its middle a **missing section of 2.5 m** is a hop. Alternatively, hang from the bars on the girder's underside and monkey across (0.75 spacing).
  4. **Hammerhead tower**: a lattice with rungs inside (0.8 apart, bars), 7 → 14 m. Then the **jib**: 1.5 wide with railings 1.0 (vault where a railing is bent across), 18 m out over the basin.
  5. Off the jib's end, a **drop of 5.0** onto the fitting-out ship's deck (roll-advised: hard landing without a roll).
  6. Off the ship's bow onto the quay corner: a **wallrun** along the ship's flank (4.0 over the apron) across a 5 m basin corner gap.
  7. Under the gantry's low **cross-tie** (underside 1.3 over the apron, 1.5 deep): **slide**.
- **Demands:** C, K, Ba, Bl, WR, Sl, V, D. **Optional:** Ro. **Avoids:** LJ (already done in the trunk), F, Cr, Dy.
- **Sightlines:** from the jib (14 m) over the fog: the quay's lamps, the Ropewalk's long roof, and the Hoist wheelhouse's smoke at the cliff lip.
- **Failure:** the basin is water (death). The apron is ground, so falls from the gantry (7 m) stun but don't kill, and you can retry from the crate stacks.
- **Generator:** crane types {gantry, hammerhead, sheerlegs} pick 2; jib length 14–20; crate stack count 3–6 laid as a `blocks` stair; the ship from the hull catalogue (schooner/smack); mirror by sector.

#### SEA-2c Graving Docks (side) — −4 (dock floor) to 9 m
- **Fantasy.** Three stone dry docks with stepped sides ("altars"). Dock 1 holds a ship in frames. Dock 2 is empty, its keel blocks bare. Dock 3 is flooded. A slipway runs inland.
- **Layout.**
  - Dock **copings** at 4.0, 3 m wide; dock **floor** at −4.0 (8 m deep). The **altars** are 6 steps, each 1.25 high and 1.0 deep (vault up / drop down).
  - The way:
    1. Along Dock 1's coping, past capstans and bollards (vault 0.75–1.0).
    2. Onto the **staging** around the ship in frames: planks 0.5 wide (balance) at 6.0 and 8.5. They are reached by **climbing the ribs** (bars 0.75 apart, 6 m of ladder) or by lowering from the coping onto the lower staging.
    3. The planked part of the hull is a 10 m wall, 3.5 tall over the lower staging. **Wallrun** along it across a 5 m gap in the staging.
    4. **Catch** the sheer strake (gunwale) at 1.75 over the upper staging, then mantle onto the deck beams.
    5. Across the **caisson gate** (2 m wide, 14 m long, top 4.0).
    6. **Slip No. 1**, inland: the cradle's side beam is 3.0 over the slip, **kick** and catch. Its ways rise inland.
    7. Down to the quay's right end.
- **Demands:** V, D, Ba, Bl, WR, C, K, Lo. **Optional:** Ro (dropping into Dock 2 is 8 m, about 18.8 m/s: stun or roll, not death; climb out up the altars). **Avoids:** LJ, Sl, Dy, Cr.
- **Failure:** this is the **forgiving branch**. The dock floors are survivable; only Dock 3 (flooded) and the outer water kill.
- **Generator:** dock count 2–4, depth 6–8, altar step count from the depth (1.0–1.25 per step), which dock holds the frames, the frames' rib spacing 0.75–0.9, staging heights.

#### SEA-2d Breakers' Beach (pool alternative) — 0–6 m
- **Fantasy.** Wrecks being broken for timber on a shingle spit: frames in rows (bars), hull halves standing on end like walls, stacks of planks.
- **Demands:** WR (between two standing hull halves 2.5 apart, then a wall-jump to the next), Ba, C, K, Cr (through a stove-in hull). **Avoids:** LJ.
- It gives the shipyard a **wall-jump** variant on some seeds.

#### HUB 2: Fish Quay and Market Square (2–4 m)
- **Fantasy.** Saltgrave's heart: the quay, a fish market under an open roof (posts and beams), and a fingerpost in the square.
- **The fork (three town zones plus the Scree).**
  - **Fingerpost.** A post 3 m tall with 3–4 arms (prop `bits`), each arm's tip carrying a small lamp in its colour. Each arm points along a lane that opens onto its zone's first obstacle within 15–20 m.
  - **Landmarks** visible from the square's centre (raycast-validated):
    - **Bell Tower** (centre): 18–24 m tall, against the cliff, lamp at its top, belfry open and empty.
    - **Hoist wheelhouse** (one side): on the cliff lip, chimney smoking, with an inclined line of 6–8 lamps down the trestle.
    - **Chapel lantern** (other side): on a rock spur, a white lamp in its tower.
  - **Thresholds.** Each branch begins with a framed opening: the market roof's end posts (centre), the ropewalk's gable door (ochre), the graveyard gate arch (white).
  - The first-time hint is "fork" (already in `places.intro`).

---

### TOWN (Saltgrave), 0–24 m. Buildings come in multiple sizes.

Building catalogue for every town zone: **cottage** 4–6 m square, 3–5.5 tall, stepped gable; **merchant house** 6–9 m, three storeys, 8–9.5 tall, flat lead roof with parapet 0.75; **warehouse** 10–16 × 6–8, 6–8 tall, flat or low gable; **sail loft** 14–20 × 5, 9 tall; **net loft** 4×4, 10–12 tall, with a hoist beam (bar) at the top; **ropewalk** 4 wide × 80–120 long × 4.5 tall; **chapel** nave 14×7, 7 tall, tower 14–16; **Bell Tower** 4×4 against the cliff, top at the lip. Lanes between buildings are 2.5–5 m.

#### T-C Rooftops (always): red
- **Fantasy.** Over the roofs of the old merchant quarter to the Bell Tower: the current route, made richer.
- **Layout and obstacles** (rises solved to the lip by the existing `plan()` solver, extended with new moves):
  1. **Lean-to** off the fish market, top 4.0: catch (1.75 over the quay).
  2. **Merchant house A**: a sill wall 5 m to a roof at 9.0; parapet 0.75 (vault over).
  3. **Lane** of 2.5: hop to warehouse W1's roof (8.75), 12 m long, flat: the run-up.
  4. **Fish Lane**: 3.0, an LJ to the sail loft roof (8.5).
  5. **Coopers' Lane**: 5.0 wide. **Wallrun** along the flank of merchant house B (3 m over the roof's level) to cottage roofs.
  6. **Chimneys**: vault 1.0. **Stepped gable stairs** (0.25 steps, walkable) up to a **ridge** 1 m wide and 8 m long: balance-run.
  7. **Drop** of 2.0 with a 2.5 gap onto the Bell Tower's balcony (9.25).
  8. **The Bell Tower**: a sill column 1.0 apart, 9–13 m of climbing. The empty belfry ledge (0.5 deep) is an **elbow rest** halfway. The top is level with the lip, with a path off.
- **Demands:** C, F, H, LJ, WR, V, D, ER. **Optional:** Bl, K. **Avoids:** Cr, Sl, Dy, Ba.
- **Side-links:**
  - From W1, a 2.5 hop onto the Ropewalk's ridge (ochre).
  - From the sail loft, the **net-drying racks** (bars 0.75 apart, 2.15 over a terrace) carry a monkey traverse across to the graveyard (white).
- **Failure:** lanes are 6–9 m down onto cobbles: stun, or death beyond 9.5. Restart from the street via any lean-to.
- **Generator:** the current `plan()` plus a building-type picker per top, sized from the room. The main line's cross-section alternates widths so the skyline steps. The `fill()` rows gain sizes from the catalogue.

#### T-L Ropewalk and Fish Hoist (side): ochre
- **Fantasy.** The ropemakers' quarter: a ropewalk 100 m long, tall net lofts, and a timber fish hoist (an inclined trestle) up the cliff to a wheelhouse.
- **Layout.**
  1. **Gable**: a sill climb of 4.5, or a catch from a lean-to.
  2. **Ridge run** along the ropewalk: 80–120 m on a 1 m ridge. Vents (vault 1.0) every 12 m; skylight gaps of 2.5 (hop).
     - This is the fastest lateral transit in the town and a long, flowing **sprint**.
  3. **Net lofts**: 3–4 lofts 4×4 m, 10–12 tall, lanes **2.5 m** between them.
     - **Wallrun** along loft A, then **wall-jump** across the lane.
     - **Catch the hoist beam** (a bar) of loft B, 1 m above the jump's apex. Hang, shuffle, and mantle into its loading door (1.0×1.5, sill as hold).
  4. **The Hoist**: a trestle of bents (frames) climbing the 12 m cliff at about 50°. The cart track's sleepers are mostly fallen. Moves:
     - **monkey** along the underside bars (0.75);
     - **dyno** between bents where 1.6 m separates the hand bars;
     - **kick** off the cliff to reach a bent's crossbeam;
     - **elbow** on the surviving track sections.
  5. The wheelhouse is on the lip.
- **Demands:** WR, WJ, Ba, Dy, H, V, C. **Optional:** ER, K. **Avoids:** LJ, F (as a rock face), Cr, Sl.
- **Failure:** off the trestle onto the rocks at the cliff foot, 6–12 m: death above 9.5. This is the most exposed town zone.
- **Generator:** ropewalk length from the available t-room (60–120), vent spacing 10–14, loft count 2–4, lane width 2.0–3.0, the trestle's bent spacing 2.0–2.5 and fallen-sleeper fraction 0.3–0.6. The dyno gaps are placed where the fallen sleepers leave no bar within 1.4 m.

#### T-R Chapel and Smugglers' Cut (side): white
- **Fantasy.** The chapel on its rock with its graveyard, and below it a sea cave the smugglers cut up through the cliff.
- **Layout.**
  1. **Graveyard terraces**: walls 1.0–1.25 (vault-up chain); two are 2.0 (catch). Headstone rows are 0.75 (vault).
  2. The chapel **buttresses** are 1 m proud and 2.5 m apart. **Kick** up the nave wall between them to a window ledge (3.0): catch.
  3. Along the nave roof (stepped gable). **Lower** off the far end onto the sea-cave ledge.
  4. **Crawl** 6–8 m into the cave (holes 1.25 tall).
  5. A chamber with a **rung shaft**: rungs 0.8 apart, 6 m.
  6. An upper gallery: **lower** into a 1.2 m slot, then **crawl** 4 m, then a **slide-down** (optional) to a lamp-lit chamber.
  7. A **chimney-like crack**: face holds 0.75–1.0 apart, 5 m, out through a **hatch** inside a shrine on the lip.
- **Demands:** V, C, K, Cr, F, Lo, ER (shaft landings). **Avoids:** LJ, WR, WJ, Dy.
- **Failure:** inside the cut, falls are short (≤6 m). The graveyard is low. This is **the safest town zone, but the slowest**.
- **Generator:** the terrace count from the spur height; the cut is assembled from `ruins.js`'s adit and rung-shaft parts (already proven), with chamber count 2–3 and crawl lengths 4–8; the chapel's size from the catalogue.

#### T-X Cooperage and Smokehouses (pool alternative)
- Barrel stacks (rolling? no, static), smokehouses with low doors (crawl) and drying racks (bars). The exit is the **Kiln Stair**: a stepped chimney 1.5 wide with kick-catch steps of 3.0 up the cliff.
- **Demands:** Cr, K, Ba, Sl.

#### Scree (always; the walk round)
- Kept as now: far round the shore. It counts for nothing in coverage, and is reachable from the quay ends.

---

### TIER 1 (lip 22 → 46)

#### M1-a Saltpans (pillar flank)
- **Fantasy.** The salt works. The Fells' pillar field is reskinned: every pillar is a stone-rimmed **evaporation pan** (3 m across), dry and crusted white. The gaps between them are brine channels.
- **Layout (as `terrain_c` pillars):** pan tops at −1.0…+1.5 relative to the bench; gaps 1–2 m; channels 3.25 deep (4.75 near the riser).
- **Obstacles.**
  - **Hops** 1.5–2.0; **catches** onto pans +1.5 higher.
  - **Balance** along a pan's rim wall (0.5 wide) where pans join.
  - The **sluice dyke** across the field: 4 m high with **sluice culverts** (the `c_culvert` course, holes 1.25): **crawl**.
  - Drying racks (bars at 2.15): optional monkey traverses.
  - Exit riser: a **salt stair** (the `terraces` course) of shelves a jump apart, with slab riser as the alternative.
- **Demands:** H, C, Bl, Cr, D. **Optional:** Ba, Sb. **Avoids:** WR, Dy, F.
- **Failure:** fall into a channel and **kick out** onto the lowest pans, never back onto the bench (existing rule). It is recoverable.
- **Sightlines:** the Quarry derricks above (tier 2) and the Ship-Road's stranded keel on the skyline.
- **Generator:** existing pillar parameters (PC 4.6, PGAP 0.9…) plus a dressing pass; the dyke via `c_culvert`.

#### M1-b Ship-Road (centre usually)
- **Fantasy.** The haul road the islanders used to drag keels and hull sections uphill. It zig-zags up the risers, blocked where loads were abandoned.
- **Layout.** A 4 m road switchbacking up 2–3 risers via cut ramps. Each ramp is blocked by a load:
  - a **hull section end-on**: the transom is a wall 3.0 over the road, so **kick** and catch the taffrail;
  - a **hull skeleton** on a sledge: climb **through the frames** (bars 0.75), **crawl** through limber holes 1.25;
  - a **planked hull flank** along a crevasse: **wallrun** across 5 m;
  - a **keel laid as a bridge** over a crevasse: **balance** 0.5 wide, 10 m, with the crevasse 6 m deep below (survivable, climb-out);
  - a **capsized hull** fallen against the riser: its flank is **slab** steps, so climb it rather than walk it.
- Capstans and sledge runners are vaults (0.75–1.0).
- **Demands:** K, C, Ba, Cr, WR, Bl, Sb, V. **Avoids:** LJ, Dy.
- **Side-links:** along each switchback's end, onto the Saltpans or Eggers' benches.
- **Landmark:** the **stranded keel** on its sledge at the top, its ribs silhouetted against the cloud lid's underside. It is visible from the Bell Tower's top.
- **Generator:** switchback count from the number of risers in the sector; loads drawn from {transom, skeleton, flank, keel-bridge, capsized} with ≥3 distinct; road width 3.5–4.5.

#### M1-c Eggers' Cliff (overhang flank)
- **Fantasy.** The egg-gatherers' cliff: an overhanging riser full of nest ledges, with iron pegs driven in.
- **Layout.** A riser of 8–10 m leaning out (the overhang flank).
  - **Pegs** (bars 0.4 long) spaced 1.4–1.8 vertically: **dyno** chains.
  - **Nest ledges** 0.3–0.5 deep: **elbow rests** every 4–6 m.
  - A **cleft**: **lower** down into it and climb out the other side.
  - Lookout hut on top, its telescope pointing up.
- **Demands:** F, Dy, ER, Lo, Ba. **Avoids:** H, LJ, WR, V, Sl.
- **Failure:** falls of up to 10 m onto the bench: death possible at the top section. Holds glow; the challenge is stamina.
- **Generator:** the face's lean from the flank; peg columns 2–3, with the gap drawn per peg in the dyno range; ledge spacing; cleft depth 2–3.

#### M1-d Peat Cuttings (pool alternative)
- Cut peat banks in steps of 1.0–1.25 (a vault ladder), drainage ditches 2.5–3.25 (**LJ** with no water), and stacked peat walls 2.0 (catch).
- **Demands:** LJ, V, C, H. A jumping tier-1 option for seeds where the town branch lacked jumps.

---

### TIER 2 (46 → 72; the top 8 m is inside the cloud)

#### M2-a Quarry Rifts (fissure flank)
- **Fantasy.** The quarry the tower's stone came from. The Fells' fissures are quarry cuts; the fin crossings are walls of rock the quarrymen left standing.
- **Obstacles.**
  - **Fin crossings** exactly as `terrain_c`: fins 4 m tall, 3.5 m apart. Wallrun the first, jump off at 35–50° to the second, then wallrun the second (**WR, WJ**).
  - Quarry faces in **benches** of 1.5–2.0 (catch) with a 3.0 step now and then (**kick**).
  - **Derricks**: masts 8 m with a boom (bars) for an optional traverse.
  - **Suspended blocks**: a block hung at an underside of 1.3 over a sledge track, **slide**.
  - Numbered blocks stacked (hop 2.0).
- **Demands:** WR, WJ, C, K, H. **Optional:** Sl, Ba. **Avoids:** F (rock face), Dy, Cr.
- **Failure:** a fissure is 6 m deep. You survive and climb out along the stairs at a fissure end (exists).
- **Generator:** existing fissures and crossings plus a dressing table, quarry bench steps on the risers (a `blocks` course variant), derrick count 1–3.

#### M2-b The Incline
- **Fantasy.** A cable-hauled inclined railway straight up the fall line from the Ship-Road's top to a winding house inside the cloud.
- **Layout.** A trestle 26 m high at about 35–45°. Wagons are stopped on it, with an anchor as a brake weight.
  - **Wagons**: 2 m tall boxes, so catch, vault the low ones (1.0), and **elbow-rest** on top.
  - **Fallen track sections**: **monkey** along the trestle's underside bars (0.75), then **dyno** between bents 1.6 apart.
  - A **passing loop** in a level cutting with low **tie beams** at 1.3, 2 m deep: **slide** (4 m run-up). Crawl is also possible.
  - The top 8 m is in the cloud (the Lamp Posts overlay).
- **Demands:** Ba, Dy, Sl, C, V, ER. **Avoids:** WR, LJ, F.
- **Failure:** falling from the trestle is lethal above 9.5 m. The wagons give rest. Stamina is the challenge.
- **Generator:** trestle bents every 2.0–2.5; the fallen fraction is 0.25–0.5 with dyno gaps placed where needed; wagon count 3–5; loop position. It requires a fall line with ≤45° average over 26 m.

#### M2-c Bell Gardens
- **Fantasy.** The bell-founders' terraces: walled gardens, casting pits, and the town's bell hung in a great frame.
- **Obstacles.**
  - **Garden walls** 4 m high with **culverts** (crawl 1.25).
  - **Mould rows** (the `hurdles` course): ribs 0.8–1.1 (vault) and overhangs 1.2–1.4 (**slide**).
  - **Casting pit** 4.5 deep across the way. **Drop and roll** (13.3 m/s, hard, so roll), then kick out up its low side (3.0).
  - **Retaining walls** of dressed stone 3.0–3.4: **kick** and catch.
  - The **riser**: dressed facing of sills (face climb).
  - **Bell frame**: headstock bars across a ravine, an optional monkey.
- **Demands:** Cr, Sl, V, K, C, Ro, F. **Optional:** Ba. **Avoids:** WR, Dy, LJ.
- **Generator:** wall count 1–2, pit depth 4–5, hurdles parameters as is; the frame spans 6–9.

#### M2-d Kiln Terraces (pool alternative)
- Tar kilns as round towers 5 m tall with stoke holes (crawl). Gaps between kiln tops are 2.75–3.25 (**LJ**). The chimney stacks form **wall-jump** lanes 2.5 wide.
- **Demands:** LJ, WJ, Cr.

---

### CLOUD BAND (64–74): Haar Lid overlays

- **Fantasy.** Inside the cloud, visibility is about 4 m and everything is grey. The islanders laid a line through it.
- **Variants** (one per tier-2 zone below):
  - **Bell Line**: posts with bells that ring in the wind, spatialised. Follow the sound.
  - **Lamp Posts**: lamps every 6 m, each visible from the last.
  - **Fixed Rail**: a timber handrail (bar) along a ledge traverse. Hand-traverse it with the feet on the ledge.
- **Rule: fair blindness.** The mandatory line has no jump whose landing isn't visible: hops ≤2.0 only, plus climbing. No LJ, WR or Dy.
- **Climbing out.** Through the stretch cliff (9.5–12 m): sills and holds lit by the hand marks. Tally notches on the posts count down to the break-through.
- **The break-through** at about 74 m fires the existing riser and impact in the music.

### HUB 3: The Gauge (about 76 m)
- **Fantasy.** Just above the lid is a level shelf with the graduated stone column (the Gauge), 12 m tall, notched with years of cloud lines. The notches are holds, so the column is an optional face climb for the view.
- **First full reveal of the tower** (section 5). From here the Ways run straight up to the Tower Foot.
- **The fork:**
  - the **Cloud Piers**' lamp heads jutting out over the white sea on one side;
  - the **Mast Yard**'s racked masts silhouetted on the other;
  - the **Watch**'s instrument masts if drawn.
  - Fingerpost as at the quay. Distances are 60–150 m in clear air, so the visibility rule is easy.

### TIER 3 (74 → 98), clear air

#### M3-a Cloud Piers
- **Fantasy.** Jetties built out from the bench edges over the cloud sea, as if for boats. **The second long straight line** echoes the Long Line.
- **Layout.**
  - Pier A runs 20 m out from the bench edge, deck 2 m wide, on tall posts down to the bench 8–12 m below.
  - Pier A's end leads to **4–6 mooring dolphins** on stilts, in a straight line parallel to the riser, gaps 2.75–3.25 (**LJ**).
  - Then a **boathouse** on pier B with a 4 m wall alongside a 5.0 gap: **wallrun**.
  - Then the **hauled-up smack**: vault over the gunwale (0.75) and through.
  - Then **rung gangways** (bars) up to the next bench.
- **Demands:** LJ, H, WR, V, Ba, D. **Optional:** Ro (drop to a lower pier, 4 m). **Avoids:** F, Cr, Dy.
- **Failure:** below the piers is the riser drop, 8–20 m: often lethal. This is the run's scariest exposure before the tower, and intentionally so.
- **Generator:** the pier count 2–3 by bench width; the dolphin line along the riser's grid axis; gaps from `long`; the smack from the hull catalogue.

#### M3-b Mast Yard
- **Fantasy.** The moored ships' masts are here. Masts of 15–25 m, 0.5×0.5 timber, are laid on racks spanning a crevasse, stacked at staggered heights, and leaned against the riser.
- **Obstacles.**
  - **Balance runs** on single masts (0.5 wide) 10–14 m across a crevasse 6 m deep.
  - Mast stacks staggered ±1.0 (hop or drop).
  - Rack cross-members at 1.3: **slide** under.
  - **Yards** (bars) on standing masts: monkey 0.75.
  - Exit up a **cleated mast** leaned at 70° against the riser: rungs as a ladder.
  - An optional **dyno** shortcut between two standing masts' yards.
- **Demands:** Bl, H, D, Sl, Ba, C. **Avoids:** WR, LJ, F.
- **Failure:** the crevasse is 6 m: hard landing, climb-out by its end stairs. Forgiving.
- **Generator:** mast lengths, rack count 2–4, which masts stand, slide rack positions.

#### M3-c The Watch (pool)
- Instrument masts (bars, dyno), log huts with low doors (crawl), a long boardwalk with gaps (hop).
- **Demands:** Dy, Cr, Ba, F.

#### M3-d Sledge Stair (pool)
- A cut stair of 2.0–2.5 m steps up a riser (catch and kick), with abandoned sledges as vaults and a drag chute that is **slab**.
- **Demands:** C, K, Sb, V.

### TIER 4 (98 → 125)

#### M4-a The Ways (always; centre)
- **Fantasy.** The launching ways: two parallel greased timber tracks running **uphill** from the bench to the tower's cradle at the summit, on piers over the hillside, with empty cradles stacked along them.
- **Obstacles.**
  - The **ways themselves** are inclined slab: greased, unstandable steps. Climb them with hands, feet smearing (**Sb**).
  - **Cradles** (poppets): side beams 3.0 over the way (**kick + catch**).
  - **Bilge blocks** 0.5 deep: **elbow rests**.
  - The **riser** under the cradles: dressed stone (face).
  - Low **shoring** at 1.25: crawl (optional).
- **Demands:** Sb, F, K, C, ER. **Avoids:** LJ, WR.
- **Landmark:** the tower directly ahead and above, always.
- **Generator:** ways length from the summit slope; cradle count 3–6; the slab k and step height come from `TerrainD.slab`'s parameters.

#### M4-b Ropewalk Ridge
- **Fantasy.** A roofless ropewalk along the ridge crest: two walls 3 m high and **2.0–2.5 m apart**, 100+ m long, with rope stakes (T-heads) every 6 m.
- **Obstacles.**
  - The corridor is a **wall-jump lane**.
  - Ridge **notches** of 5–6 m are crossed by **wallrunning** along the surviving wall, which spans them.
  - **Stakes**: vault 1.0.
  - Tar-kettle huts: 2.75 gaps (**LJ**).
- **Demands:** WR, WJ, V, LJ, H. **Avoids:** F, Ba, Cr.
- **Generator:** ridge-following polyline snapped to grid segments of ≥12 m; notch positions from the ridge's natural lows.

#### M4-c Ossuary Terraces (pool)
- Terrace walls of laid bones and stone, 1.0–2.0 (vault and catch); niches as holds; a crypt crawl.
- **Demands:** V, C, Cr, F.

### HUB 4: Tower Foot (125 m)
- The existing summit fire burns in the cradle's brazier: **this is the old summit's end**, and the tower is the finale beyond it. All tier-4 zones arrive here.

---

## 5. The Tower

### 5.1 Reveal by altitude
| Where the climber is | What of the tower is seen |
|---|---|
| **Below the lid (0–64)** | Nothing directly. The summit fire and the tower's lamps make a **pale vertical smear** on the underside of the cloud lid, visible from the pier on still frames. Its bell tolls every 20–30 s, spatialised from above. |
| **In the cloud (64–74)** | Grey. The bell is louder, the lamps on the posts are closer, and nothing else shows. |
| **Break-through (74–76)** | The tower appears all at once above the summit: the lower floors (T1–T3) clear and solid, the upper parts lost in a **high haze** band. |
| **Tiers 3–4 (76–125)** | The high haze's floor rises with the climber (haze base ≈ player.y + 70), so **each tier of the island reveals another layer** of the tower's upper parts: first the Mast, then the drifting pieces, finally a glimpse of the Last Pier. |
| **On the tower** | Everything above is visible; everything below, the island included, slowly disappears as the **cloud sea rises** (visual only) to just under the Last Pier at the end. |

Rendering: the tower gets its own far-silhouette LOD, like the waymarks, drawn section by section with per-section visibility tied to the climber's height. The rising cloud is the existing cloud layer with `cloud.y` animated after the climber passes 140 m. It has no collision, so it is physically honest.

### 5.2 Structure (Euclidean throughout; footprint 14–18 m)

**Believable floors (125 → about 175 m).**
- **T1 The Cradle (125–137).** A keel (1×1.5 m) stands on end in the launching cradle. **Frames** (ribs) curve out from it as bars every 0.8 m vertically, leaning out 0.25 m per metre, so this is an **overhanging bar ladder** with the feet smearing on the planks. Climb out through a deck hatch (crouch). Demands Ba, F, Cr.
- **T2 The Hull Storeys (137–160).** Three or four hulls from the yard's catalogue (lighter, smack, schooner, Guardship-type) are stacked as storeys, each rotated 90° from the one below (grid-aligned), each 6–7 m tall. You:
  - **crawl** out of a gunport (1×1.25) onto the **chain-wale** (a ledge 0.4 deep: hand traverse, elbow rest);
  - **wallrun** along the planked flank across a 5 m gap to the next hull's overhanging bow;
  - **catch** its bowsprit (a bar) and mantle.
  - Each storey's overhang is a little longer: plausible, but a carpenter would wince.
- **T3 The Dock Stood on End (160–175).** A graving dock built as a shaft: the stepped **altars** spiral up the inside walls (1.25 steps: a vault-up chain); a ship in frames stands on its bow in the shaft (climb its ribs). Water stains (tide lines) on the dock walls are high above any water that could be there. This is the last of the solid floors.

**Dreamlike floors (175 → about 300 m)**: floating pieces, with separation and strangeness increasing.

*Principle: every piece is a rigid, recognisable, solid Euclidean object with honest collision. What is dreamlike is that pieces **hang in the air unsupported**, separated by gaps that grow with height, oriented in ways the island wouldn't place them, and repeating things you have already seen.*

- **T4 The Mast, Pulled Apart (175–210).**
  - The keel continues as a mast, but it is **broken into segments 6–8 m long, floating one above another** with 0.5 m, then 1 m, then 1.5 m of air between them, perfectly aligned.
  - Yards (bars 6–10 m) sit every 1.6–1.8 m, so this is a **dyno ladder**: catch, dyno, catch.
  - The crosstrees are **rest platforms** (0.5 deep, elbow) every third yard.
  - Between segments the dyno crosses the gap in the mast itself. You can see sky through the mast.
  - Demands Dy, Ba, ER.
- **T5 Drift (210–270).** A **floating archipelago** of pieces of the island, circling the mast's line in a loose helix and rising.
  - **Separation schedule** (edge to edge, along the mandatory line): 1.5–2.0 (hops) → 2.5 → 2.75–3.25 (LJ) → wallrun gaps 5–6 between pieces that offer a wall. Vertical separation per piece rises from 0.5 to 1.5–2.0 (catch and kick distances). By the top the pieces are 8–15 m apart **laterally** too, with only the mandatory line connected by playable gaps.
  - **Pieces, in order of strangeness:**
    1. **Saltgrave houses**: the *same* houses from this seed's Rooftops (regenerated from the town's house records, with the same windows and the same lamp). Roof-to-roof jumps; sill-wall climbs.
    2. **Houses at the wrong scale**: 0.75, so the doors are 1.3 tall (crawl), then 0.5, so the whole house is a 2.5 m block to vault and catch. Their chimneys still smoke.
    3. **Turned houses**: a house on its side, so its front wall is a floor with windows as holes to drop through (drop and catch), and its roof's stepped gable is a wall.
    4. **Shipyard pieces**: a crane jib alone (balance 1.5 wide), a dolphin cluster, the capsized hull right side up, a dock coping 3 m wide ending in air.
    5. **The Bell**: the town's bell, enormous, hanging from nothing: you crawl under the lip and climb its inside to the crown. It tolls when you touch it.
  - The **rising cloud sea** below reaches about 200 m by now. Gulls circle. The foghorn sounds.
  - Demands everything: H, LJ, D, V, C, K, WR, Cr, F, Ba. This is the core set **once more**, as an exam.
- **T6 The Last Pier (about 300 m).**
  - A pier deck (2 m wide, planks on posts) floats in a straight line, **its posts ending in air** a few metres below.
  - Its planks are broken into sections with gaps of 2.75–3.25: **6 committed jumps in a dead-straight line**, mirroring the Long Line.
  - It ends at a **5×5 pier head with a lamp**, the same lamp as the start's.
  - The cloud sea has risen to lie 2.5 m below the deck, as the sea did at the start.
- **The ending.**
  - Stepping onto the head lights the lamp (or, if lamps-mark-your-route is adopted, open question Q3: all the lamps you passed glow up through the cloud as a line back down to the pier you started on).
  - The camera holds; the haar closes; the run ends.
  - The last image deliberately looks like the first.

### 5.3 Tower generator
Sections are fixed in order (the narrative). The seed varies:
- footprint 14–18; hull types and storey count 3–4; dock depth;
- mast segment count 4–6 and gap schedule;
- the Drift's helix radius 8–14, piece count 14–22, and piece selection from **this seed's own** generated town and yard (it reuses their records, so every run's tower is made of *that* run's island);
- the Last Pier's length 30–50.

The Drift's planner is a spine solver (like `Harbour.plan`): rises add up to the section height, and gaps are drawn from the separation schedule's range for each piece's index. Pieces are rigid **Pieces** placed at the solved positions, each a grid-aligned box-set rotated in 90° steps.

**Streaming / engine:** about 110–175 m of vertical structure sits in a handful of tiles. Collision boxes are bounded by keeping each piece ≤12×12×8 m. The pieces register under the summit's sites by centre (as `Harbour.bySite` does); the ≤12 m spill rule means the helix radius must stay ≤14 m or the tower gets its own site keying.

---

## 6. Ability-coverage matrix

● = mandatory on the zone's main line. ○ = offered (optional or alternative). ✕ = deliberately excluded. Blank = incidental.

| Zone | H | LJ | D | V | C | K | WR | WJ | Cr | Sl | Ro | F | Sb | Lo | Dy | Ba | Bl | ER |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Long Line (trunk) | ● | ● | ● | ○ | ● | ✕ |  | ✕ | ✕ | ✕ |  | ✕ | ✕ |  | ✕ | ○ | ● | ✕ |
| Guardship hub | | | | | | | ●¹ | | | | | ○ | | ○ | | ○ | | |
| Line cont. (fingers, mole) | ● | ● | ● | ● | ✕ | ✕ | ● | ✕ | ✕ | ✕ |  | ✕ | ✕ |  | ✕ | ✕ |  |  |
| Crane Basin | ● |  | ● | ● | ● | ● | ● | ✕ | ✕ | ● | ○ | ✕ |  |  | ✕ | ● | ● |  |
| Graving Docks | ○ | ✕ | ● | ● | ● | ● | ● | ✕ | ✕ | ✕ | ○ | ○ |  | ● | ✕ | ● | ● |  |
| Breakers' Beach* | ○ | ✕ |  |  | ● | ● | ● | ● | ● |  |  |  |  |  |  | ● |  |  |
| Rooftops | ● | ● | ● | ● | ● | ○ | ● | ✕ | ✕ | ✕ |  | ● | ✕ |  | ✕ | ✕ | ○ | ● |
| Ropewalk & Hoist | ● | ✕ |  | ● | ● | ○ | ● | ● | ✕ | ✕ |  | ✕ |  |  | ● | ● | ○ | ○ |
| Chapel & Cut | ○ | ✕ |  | ● | ● | ● | ✕ | ✕ | ● | ○ |  | ● |  | ● | ✕ |  |  | ● |
| Cooperage* |  |  |  |  |  | ● |  |  | ● | ● |  |  |  |  |  | ● |  |  |
| Saltpans | ● |  | ● |  | ● | ○ | ✕ |  | ● |  |  | ✕ | ○ |  | ✕ | ○ | ● |  |
| Ship-Road |  | ✕ |  | ● | ● | ● | ● |  | ● |  |  | ○ | ● |  | ✕ | ● | ● |  |
| Eggers' Cliff | ✕ | ✕ |  | ✕ | ○ |  | ✕ |  | ✕ | ✕ |  | ● | ○ | ● | ● | ● |  | ● |
| Peat Cuttings* | ● | ● |  | ● | ● |  |  |  |  |  |  |  |  |  |  |  |  |  |
| Quarry Rifts | ● |  | ● |  | ● | ● | ● | ● | ✕ | ○ |  | ✕ |  |  | ✕ | ○ |  |  |
| Incline |  | ✕ |  | ● | ● |  | ✕ |  | ○ | ● |  | ✕ |  |  | ● | ● |  | ● |
| Bell Gardens |  | ✕ |  | ● | ● | ● | ✕ |  | ● | ● | ● | ● |  |  | ✕ | ○ |  |  |
| Kiln Terraces* |  | ● |  |  |  |  |  | ● | ● |  |  |  |  |  |  |  |  |  |
| Haar Lid (any) | ● | ✕ |  |  |  |  | ✕ |  |  |  |  | ● |  |  | ✕ | ○ |  |  |
| Gauge hub |  |  |  |  |  |  |  |  |  |  |  | ○ |  |  |  |  |  |  |
| Cloud Piers | ● | ● | ● | ● |  |  | ● |  | ✕ |  | ○ | ✕ |  |  | ✕ | ● |  |  |
| Mast Yard | ● | ✕ | ● |  | ● |  | ✕ |  |  | ● |  | ✕ |  |  | ○ | ● | ● |  |
| The Watch* | ● |  |  |  |  |  |  |  | ● |  |  | ● |  |  | ● | ● |  |  |
| Sledge Stair* |  |  |  | ● | ● | ● |  |  |  |  |  |  | ● |  |  |  |  |  |
| The Ways |  | ✕ |  |  | ● | ● | ✕ |  | ○ |  |  | ● | ● |  |  |  |  | ● |
| Ropewalk Ridge | ● | ● | ● | ● |  |  | ● | ● | ✕ |  |  | ✕ |  |  |  | ✕ |  |  |
| Ossuary* |  |  |  | ● | ● |  |  |  | ● |  |  | ● |  |  |  |  |  |  |
| **Tower** (T1–T6) | ● | ● | ● | ● | ● | ● | ● |  | ● |  |  | ● |  |  | ● | ● | ● | ● |

¹ The red option at the Guardship is the wallrun. Climbing the Guardship instead puts the wallrun into the side zone, and both side zones have ● WR. \* = pool zone not drawn on the example seed.

### Route verification (example seed; tower excluded, as rule 3.2-1 requires)

| Core move | R1 Keel Line | R2 Rope Road | R3 Bell Road |
|---|---|---|---|
| H | Long Line | Long Line | Long Line |
| LJ | Long Line, fingers, Rooftops, Cloud Piers | Long Line, Cloud Piers, Ridge | Long Line |
| D | Long Line | Long Line, Crane Basin | Long Line, Docks |
| V | mole, Rooftops, Ship-Road | Crane Basin, Ropewalk | Docks, Chapel, Bell Gardens |
| C | Long Line, Rooftops | Long Line, Crane Basin, Saltpans | Long Line, Docks, Chapel |
| K | Ship-Road, Ways | Crane Basin, Quarry | Docks, Chapel, Bell Gardens, Ways |
| WR | Guardship, Rooftops, Ship-Road, Cloud Piers | Crane Basin, Ropewalk, Quarry, Piers, Ridge | Docks |
| Cr | Ship-Road | Saltpans | Chapel, Bell Gardens |
| F | Rooftops, Lid, Ways | Lid | Chapel, Eggers', Bell Gardens, Lid, Ways |
| Ba | Ship-Road, Incline, Piers | Crane Basin, Ropewalk, Piers | Docks, Eggers', Mast Yard |
| **all core** | ✔ | ✔ | ✔ |

**Signature vectors** (mandatory counts of WJ, Sl, Ro, Sb, Lo, Dy, Bl, ER):

| Route | WJ | Sl | Ro | Sb | Lo | Dy | Bl | ER | Reads as |
|---|---|---|---|---|---|---|---|---|---|
| R1 | 0 | 1 | 0 | 2 | 0 | 1 | 2 | 3 | balance, slab and endurance |
| R2 | 3 | 1 | 0 | 0 | 0 | 1 | 3 | 0 | flow and wall-play |
| R3 | 0 | 2 | 1 | 1 | 3 | 1 | 2 | 4 | crawl, lower and hang |

The pairwise L1 distances are R1–R2 = 9, R1–R3 = 6 and R2–R3 = 13, all ≥4, so rule 3 is satisfied. The wallrun count is 4 on R1, **5 on R2** and **1 on R3**. Face climbs are **3, 1 and 5**. The routes genuinely feel different.

---

## 7. Buildability notes (engine fit)

- **All geometry is grid-aligned boxes**: 0.5 m cells, 0.25 m layers, plus wood boxes (`extras`) and thin bars. Hull curvature is stepped cells (a narrowing of 0.5 per 0.25 down for tumblehome); decks and bulwarks are wood boxes. Every rotation is in 90° steps: ships moor along s or t.
- **Big things are split** into pieces ≤24 m keyed by site centre (`Harbour.bySite`), with ≤12 m spill. Ships >24 m become bow, waist and stern pieces.
- **Faces where a move happens are exact; dressing is weathered**, as `courses.js` already does. Wallrun walls are straight along the grid with level run-ups; catch lips are exact to 0.25.
- **Reuse** proven parts: `Harbour.wallrun`, `plan()`/`fallback()`, the `deck`/`stack` builders, `courses` (culvert, hurdles, terraces, blocks, adit), `ruins` (rung shafts, bar crossings, span walls), and `terrain_c` pillars and fissures (reskinned).
- **Colours / guilds**: three route tints for lamps, flags and fingerpost arms. Today lamps are one colour, so this needs a lamp tint parameter (Q5).
- **Tests**: every zone emits its move edges to an extended `t_haar` that drives bodies over each, including the new long, kick, wall-jump, slide, dyno and bar drivers. The graph validator runs per seed in `t_haar` across ≥20 seeds and asserts rules 3.2-1…9.
- **Performance**: more built geometry near the shore (the yard and the larger town) and the tower's vertical stack. The tile budget needs measuring with `t_chain`.

---

## 8. Open questions, ranked by how much they change the design

1. **Water and lethality.** Should open water stay instant death? If you'd like swimming or a "climb back out at a ladder" rule, the whole shipyard can be much more ambitious: longer chains, deliberate dunks. As written, water kills and the Graving Docks are the forgiving branch.
2. **Run length and difficulty target.** How long should a full run be (20 min? 45?), and should every branch be equally hard, or should branches be **difficulty-graded** (for example, white = slow and safe, ochre = fast and exposed)? This changes rule 3.2-8 and the pool weights.
3. **The ending and lamp mechanics.** Should lamps you pass **light up** (unlit until visited) so the ending shows your route as a line of light through the cloud? It's a strong payoff, but it changes the "lamps are always lit, someone tends them" mystery. And what follows the Last Pier: an end screen, a stats card, a new seed?
4. **Tower height and pacing.** About 175 m of tower, more than the island's own 125, is a big finale. Is the tower **mandatory** to finish, or is reaching the summit fire a finish with the tower as an epilogue? Should it have its own checkpoint (one life is harsh at 280 m)?
5. **Visual language for route colours.** Is it OK to add tinted lamps and flags (red, ochre, white) given the "only fire and lamps glow" style rule? The alternative is shape-only signposting (lamp style, flag shape).
6. **How braided is too braided.** Side-edges at 0.7 per tier pair give lots of mixing. Do you want players to be able to *see* the whole web (a map screen showing zones once seen), or discover it only by eye?
7. **Story explicitness.** Is the strict "no text anywhere" right, or are you open to unreadable painted ship names or mason's marks as visual motifs?
8. **Keep the Fells-derived flank fields?** Pillars and fissures become Saltpans and Quarry Rifts. Is that reskin enough, or should those flanks be replaced by fully new generators?
9. **The Scree.** Keep it as a no-skill bypass of the town, remove it, or make it a dead end with a view?
10. **Audio per zone.** Should each zone get its own bed (rope creak, quarry picks, bell hum), given the sample budget?
