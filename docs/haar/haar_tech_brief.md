# Haar redesign: technical brief

Repo `/home/user/climbing`, branch `claude/world-three-redesign-n3vk30`, clean tree. No source files were edited. The scratch measurement scripts are in `/tmp/claude-0/s/026256040626/scratchpad/env/`. Line numbers below are for the current HEAD.

---

## 1. Pipeline, end to end

### 1.1 Construction order (all synchronous, in `new Region(seed,'haar')`)
1. `region.js:13` `WORLDS.haar → PA.TerrainD`; `region.js:19` constructs it. `haar` is the default world (`region.js:18`, `game.js:51`).
2. `terrain.js:158-180` `Terrain` constructor runs:
   - `N`/`M` noise, RNG `hashInt(seed,5)`, `B0/BH/BT` band arrays (80 bands).
   - `bands(); findSummit();` runs twice, with `this.top=280` as the first guess (`terrain.js:173-175`).
     - `bands()` is `TerrainD.bands` at `terrain_d.js:28-49`.
     - `findSummit()` is at `terrain.js:427`: the highest point on a 6 m grid within ±160 of the origin, refined at 1 m. It sets `summit={x,z,y:best-1.2}` and `top=best`, and pushes pad r=9.
   - `findStart(r)`: `terrain_d.js:62-83`. This builds the harbour (below).
   - `findMarks(...)`: `terrain_c.js:149` → `terrain.js:460`. It places 5 waymarks at fractions `FR=[.15,.31,.47,.63,.79]` of the height from start to summit. Kinds come from `TerrainD.prototype.markKinds=['tower','stele','tower','arch','tree']` (`terrain_d.js:130`), shuffled. Marks keep 16 m off pads and the harbour (`nearPad`, `terrain.js:475`; overridden at `terrain_d.js:86` to include `harbour.covers`). TerrainC retries up to 6 times for ≥4 marks.
   - `new Cliff(this)` (faces and holds) and `new PA.Ruins(this)` (`terrain.js:178-179`).
3. The `TerrainD` constructor tail sets `cloud = {lo: top-8, hi: top+1.5, y: top-3}`, where `top = B0[zoneBand[2]+1]` is the top of the third stretch cliff (`terrain_d.js:18-23`). Both seeds measured give cloud 64.4–73.9 m and summit 124–126 m.
4. `Region` creates `World`, sets `waterY=0` and `killY=-1.3` (`region.js:22`). It adds the summit beacon gate (hw 3.2, h 5; win at `game.js:475`) and the waymark chunks whose `props = ruins.plan(m).signals` (fires and lamps, always loaded, `region.js:26-36`).

### 1.2 Bands, stretches, cliffs (`terrain_d.js:28-49`)
- Band 0 is the beach: 7.6 m, starting at y=-7.6.
- With `more=false` on the first pass, **band 1 is the town cliff**: riser `R = lerp(12,13)`, slab 0, no riser below it. Measured: 12.6 m (seed 1013) and 12.0 m (seed 2026).
- Stretch edges sit at `TIERS[1..4][0]*top` = 0.13 / 0.33 / 0.55 / 0.76 of summit height (`terrain.js:34`).
  - Each edge gets a cliff of `R = lerp(9.5,12)` with `SLAB = lerp(.15,.4)`.
  - Ordinary risers are `lerp(6,8.5)` with `SLAB = lerp(.55,.95)`.
  - Band heights are `lerp(9.5,13)`, or `lerp(13,17)` for a tall band (25% chance).
  - `zoneBand[]` holds the indices of the stretch cliffs.
- Measured bottom-up risers, seed 1013: `12.6* 11.0* 8.3 10.4* 8.2 10.2* 6.3 7.2 6.9` (* = stretch cliff).
- **Places.**
  - `TerrainC.placeAt` (`terrain_c.js:104-115`) goes by band (`bandAt`, not y) and by the side of the island: `sin(bearing-start.a)>0.25` picks the second tier name.
  - `TerrainD.placeAt` (`terrain_d.js:51-55`) maps Fells names to Haar names through `NAME` (`terrain_d.js:15`). It returns `'shoals'` when `harbour.offshore(x,z)`, i.e. `s<-1.5 && |t|<60` in the harbour frame (`harbour.js:108`).
  - `stretchAt` (`terrain_d.js:57`) returns the *Fells* name. Courses and scenes use it to choose kinds.
- **Haar has no Terraces pillars, Vents fissures or crossing fins.** `TerrainD.findStart` never sets `this.fields` (TerrainC's does, `terrain_c.js:140`), so `fieldAt` returns null and `finsOn=false` (verified: `fields undefined finsOn false`). Inherited from TerrainC: `courses=true`, `wild=true` (no buildings, only climbing trees at riser feet, `WILD_SCENES` camp/pack/bones), `erode`, `sparseCut`, `blankCut`, `roll` hills (`terrain_c.js:599-631`).
- **Slab risers.**
  - `TerrainD.slab()` (`terrain_d.js:91-113`) writes 7 floats per column. Slab and cliff alternate over 20–30 m along a riser. A riser can be slab all the way up, slab only in its lower part (r1=0.6), or only in its upper part (r0=0.4).
  - Each step is 2–5 layers tall (0.5–1.25 m) and steps in at most 0.42 m (`slabBack`, `terrain_d.js:115-124`).
  - Consumed in `terrain.js:559/569` (per-column SLB), 604-611 (face displacement), 764-772 (`slabCell`) and 995-1002, where tops in a slab face get `run.slab=[nx,nz]`.
  - `Player.slabUnder()` (`player.js:304`) then pushes a body standing only on slab tops off at 2.4 m/s (`player.js:427-433`).
  - Slab is suppressed within 3 m of harbour areas (`nearPad(x,z,3)` at `terrain_d.js:96`).

### 1.3 Harbour layout (`harbour.js`; built inside `findStart`, `terrain_d.js:79-80`)
**Where the shore is** (`terrain_d.js:62-83`):
- For the 4 grid axes out from the summit, walk out until `height ≤ 1`. That is the shore.
- `room` is the distance inland until band ≥ first cliff; it must be 26–90.
- `deep` counts samples along s=12..110 out to sea with height < -2; it must be > 18.
- From the passing options one is picked at random; otherwise the one with room nearest 45.
- `shore = {x,z,a:[-dx,-dz],room}`. **The frame axis `a` is always a grid axis.** `Piece.put` relies on this (`F.rect` takes min/max).
- Both test seeds put the shore at x≈-480, with axis a=[1,0].

**Frame** (`harbour.js:30-55`): s runs inland from the quay face and t runs across. `F.g(s,t)` is the ground with `_inBlk=true` (no boulders, no fields), memoised. `F.span` gives the lo/hi of a rectangle.

**Piece** (`harbour.js:58-82`) wraps a `Ruins.Draft`:
- `stone`, `rock`, `air` are cell boxes with values 4+tone, 1 and 2.
- `wood(kind)` pushes a non-thin extra box ('beam' | 'post' | 'door').
- `lamp()` adds a pole bits-prop and a lamp prop.
- `finish()` adds to `H.pieces`.
- Piece seeds are `hashInt(seed, 0x51a7 + seq++)`, so **they depend on creation order** (`harbour.js:102`).

**`shoals()`** (`harbour.js:112-182`) uses RNG `this.r = hashInt(seed,0x4a7b)` and runs from s=-118 inland. Each element is `{kind,s0,s1,t0,t1,top}` in `H.path`. In order:
1. Pier head deck: 5×5, top 2.5. The start is at s0+1.5.
2. Jetty deck: 9–13 m, w2.
3. 3–4 rocks. The move is hop|drop from `MOVE` (`harbour.js:22-27`):
   - hop: gap 1.5–2.5, rise ±0.5
   - drop: gap 1.5–2.5, rise -1.25..-0.5
   - catch: gap 0.5–0.75, rise 1.5–1.75
   - climb: gap 0, rise 2.5–3.5
   - t wanders ±1.5 (clamped ±6); tops are clamped to 2..4.
4. Wall-run #1 (stone), from `wallrun()` at `harbour.js:187-197`:
   - run-up deck 6 m long, 2.5 wide;
   - gap **4.5–5 m**;
   - landing deck 5.5–7 m;
   - a wall on side ±1, inner face at `tw`, running from 4 m before the gap to 3 m past it;
   - wall top 2.5/2.75/3 m over the deck; thickness 1–1.5, ragged at the ends (`runway`, `harbour.js:198-212`).
5. Rock, then the sea stack (gap 0.5, rise 1.5–1.75: a catch), then a rock 0.75–1.25 down.
6. Breakwater: 13–16 m stone with walls 0.5 deep, 0.75 or 1 m tall, every 3.5–4.5 m (vaults).
7. Wall-run #2 (mat rock).
8. Last deck to the quay, top 2.25.
9. Quay: s -4..2, t ±14, bollards and lamps.
- Areas: `area(-130,0,-18,18)`.
- Lighthouse on a rock at s≈-100, t=±(16–22), tapering 2→1.5 m up to y=15, beacon prop at 14.5 (`harbour.js:170-181`). It is a precedent for a "tower" built per 0.25 m layer.
- Builders: decks (`deck`, `harbour.js:214-222`) are wood planks with stringers and posts down to the sea floor. Rocks and stacks (`stack`, `harbour.js:224-232`) have a flat top and flared sides; the stack has a 2.5 m sheer drop before the flare.

**`town()`** (`harbour.js:235-268`):
- `cliff(t)` scans s from 4 until a 3 m height jump to find the foot and the lip.
- Tower: centred at `tc = this.r.range(-5,5)` (shares the shoals RNG). It is 4.5 m deep and 4 m wide against the cliff foot `sF`, with its top equal to the lip. Windows on its s0 face, and a 3 m-wide stone path at lip-1.5..lip with 3.5 m of air cut over it into the hill to sF+4.5.
- `plan()` (`harbour.js:273-314`, RNG `0x70e`, up to 400 tries):
  - n = 3–9 houses; move 0 is climb|catch, later moves are climb|catch|catch|hop.
  - The rises sum to `tower.top - quay.top - climb`; the last house→tower step is a climb with rise 2.25–3.75.
  - Depths share the remaining room, each ≥3.5 m and with `room ∈ [3.5n, 7n]`.
  - Every roof is ≥2.5 m over its ground.
  - `fallback()` is a straight stair of climbs.
- `house(h,main)` (`harbour.js:329-357`): a stone box from ground-1.5 up to `top`.
  - Main (path) houses have a flat roof. Their climb face gets `windows(...,'s0')` with sills about 1 m apart (0.75–1.25, columns every 1–1.5 m).
  - Other houses get loose windows on random faces.
  - Cottages (`main=false`) get a stepped gable, a chimney with 60% smoke, and a door (air + wood 'door').
- `windows()` (`harbour.js:360-371`): recesses one cell (0.5 m) deep, 0.75 m tall and 0.5 or 1 m wide. Each sill is a full-class hold. The recess is too low to stand or crouch in (crouch needs 1.0 m).
- `fill()` (`harbour.js:373-406`, RNG `0xf111`): rows of cottages 4–6 m square, every 8–10 m in s, up to 4 per side of the kept-open lane, |t|≤32, ≤10 lamps.
- Areas: `area(-4, sF+5, -34, 34)`.

**`scree()`** (`harbour.js:411-443`): along both perpendicular shores, a rock ramp rising 0.5 m per 1 m along the cliff foot, then a landing onto the hill. It gives `ramps[]` and an area each. This is the "long way round".

**Routing pieces into the world** (`harbour.js:95-100`, `447-453`):
- Pieces are bucketed by the 24 m site of their **box centre** (`bySite`).
- `Ruins.prototype.grow` is monkey-patched: harbour pieces come first, and every other ruin, course, scene, cairn or tree whose box is within 2 m of a harbour area is dropped.
- `TerrainD.nearPad` also keeps marks, scenes and slab off the areas.

### 1.4 Courses, ruins, waymarks, route on the Haar hill
- `T.route()` (`terrain.js:514`) is the start (pier head, at sea), then each mark, then the summit, as straight segments (about 545 m).
  - `courses.js:269-333` `course()`: a site the route passes through always tries for one, with kind weights by `stretchAt` (`OPEN`/`FOOT`, `courses.js:23-41`).
  - The kinds are channel, gallery, hurdles, culvert, terraces, blocks and adit (`c_*`, `courses.js:346-725`). Each sits in its own `Lay` frame with s uphill along a grid axis.
  - Courses keep off pads, marks, broken ledges and each other, keep within `SPILL=12` of their site, and avoid crevasses. They are kept off the harbour only by the grow patch.
- Ruins in `wild` mode (`ruins.js:165-186`): waymark first, then broken ledge (`ledgeAt`, `ruins.js:722`), course, `more` (only climbing trees at riser feet, `ruins.js:203-221`), `along` (cairns, `ruins.js:811`) and `scene` (camp/pack/bones, `ruins.js:850`).
- Waymarks (`ruins.js:582-720`): `plan(m)` gives `solids` (the far silhouette) and `signals` (beacon, lamp, smoke, flags; always rendered). `waymark(D,m)` builds the stone. A tower is 5×5 m and 15–19 m tall with a beacon at the top.

### 1.5 Tiles: how a box gets into the world
- `Region.update(x,z,ms,reach)` (`region.js:88-102`):
  - grows the nearest missing tile within `LOAD=44` m by stepping the `T.tile(tx,tz)` generator until `ms` runs out;
  - drops tiles beyond `DROP=64`;
  - `NEAR=5` must stand before spawn (`settle`).
- Game budget per frame (`game.js:584-590`): 60 ms until settled, 24 ms if a tile within 12 m is pending, otherwise 5 ms (10 on the title screen). `tickFar` gets 2 ms.
- `Terrain.tile()` (`terrain.js:542-1214`), one 16 m tile (32×32 columns of 0.5×0.5, layers of 0.25):
  - column samples of `heightG`, plus slab per column (SLB);
  - `ruins.warm(...)` (`terrain.js:578`, `ruins.js:136`) works out ledges, courses and sites one per yield;
  - the density function (`terrain.js:587`);
  - ruins as cells via `roAt`/`RO` (`terrain.js:663-760`), where cell value 1=rock, 2=air (carve), 3=lining, ≥4=stone tone. Ruins override density: ≥4 or 1 is solid, 2 is empty;
  - `boxes` (`terrain.js:977-1040`): per column, vertical runs of solid cells, flagged `noLedge` when the cell above covers the top, and `slab` near slab faces;
  - mesh, `tops`, and props (`terrain.js:1182-1205`; trees plus each ruin's props, extras and hints *whose centre lies in this tile*);
  - `hintsIn` (`terrain.js:1207`);
  - return `{boxes, mesh, extras, hints, props, ruins, tops}` (`terrain.js:1208-1213`).
- `Region.install` (`region.js:104-135`):
  - each box goes in with `W.add(..., {kind:'wall', wild:true, noLedge, slab})`;
  - extras (bars, rungs, branches, trunks, nubs, harbour wood) go in with `{kind, thin, sides}`;
  - `W.addLedges(c.boxes)`, then `W.reledge(seam)` for neighbours along the tile seam;
  - props are settled onto the rock (`settleProp`);
  - `gatherHints()`.
- `World` (`world.js`):
  - AABB boxes, spatial hash with 2 m cells in x, y and z (`world.js:8`);
  - `add` (`:23`), `query` (`:55`), `blocked` (`:75`; thin boxes are ignored for the body), `clip` (`:95`), `raycast` (`:133`).
  - **Holds** come from `_ledgesOf` (`world.js:252-305`). Every side of every solid box's top edge is probed:
    - room in front for the hand: 0.01–0.09 m out, y±0.06;
    - finger room over the top at depths 0.02, 0.036 and 0.092.
    - The class is tips (<0.036 deep), half (<0.092) or full. A box `own` depth caps the class.
    - Segments are cut where neighbours block. So **any 0.5 m voxel top edge with air in front is a full hold** automatically, including harbour stone and wood.
  - `ledgesNear` (`:308`).
  - Boxes flagged `noLedge`, or with a `sides` bitmask, suppress ledges.

### 1.6 Summit and win
`summit` comes from `findSummit` (`terrain.js:427`). `summitPlace='h_summit'` (`terrain_d.js:128`). `placeAt` returns `summit` when `y > S.y-10` within 40 m (`terrain_c.js:107`). Win: inside the beacon gate cylinder, r 3.2, y from S.y-0.5 to +5 (`game.js:475`). There is a pad of r 9 at the summit.

### 1.7 Mood: cloud, fog, look, sound
- **Look per place.** `game.stream()` (`game.js:145-153`) checks every 0.1 s whether `placeAt` changed while on the ground or hanging. If so it calls `R.setLook(P, lookOpts())` and `snd.setPlace(P)`.
  - `lookOpts()` passes `{cloudY: T.cloud.y, cloud: T.cloud}` (`game.js:513`).
  - The Haar places are in `places.js:137-205`: shoals, harbour, h_hollows, h_shrouds, h_crest, h_heights, h_summit, via `haze()` defaults (`places.js:136`). Each has fog, fogFall, wet and palette values. h_crest and above are clear air with `clouds:true`.
- **Cloud layer.** The render uniforms are `uCloudLo/Hi/K/Col` (`render.js:201-203`, set in `applyLook` at `render.js:643`).
  - `paHaar()` (`render.js:21-31`) integrates the path length of a ray through a heaving slab between lo and hi.
  - It is applied in the fog chunk to every material (`render.js:97-98`) and in the sky (`render.js:286`), giving a grey lid below, grey inside, and a white floor above.
  - `haarK` defaults to 0.07 (`render.js:169`). Haar density comes from `lookTarget` (`render.js:157-172`) and blends between places.
- **Rock colour is NOT per place.** `Rock.placeMountain` (`rock.js:206-218`) uploads 8 palette slots from `T.palette` (`terrain_d.js:131`). The shader picks the slot by **height tier fractions (TIERS) and bearing vs `start.a`**, not by `placeAt`.
- Water plane at y=0 (`render.js:665`, `game.js:103`).
- **Audio.**
  - Beds include `sea` and `horn` (`audio.js:11`).
  - Sea gain is `m.sea * (1 - alt/45)` (`audio.js:384`).
  - Foghorn every 24–50 s × `horn` (`audio.js:454,695`); gulls fade with altitude (`:455`); buoy bell (`:456`).
  - Samples are in `src/samples/*.mp3`, base64-folded by `build.js`.
  - Music gets `above: camEye.y > cloud.hi` (`game.js:790`). This switches minor to the relative major and plays a riser and an impact (`music.js:20-27`).
- **Map.** `HNODES` (`game.js:39`) is a hard-coded linear chain shoals→…→h_summit, used when `T.cloud` exists (`game.js:517`). Place `low.to` links in places.js are a chain too.

---

## 2. Ability envelope (hard numbers)

Source: `PA.TUNE` (`player.js:9-58`). Measured with real `Player` on synthetic box worlds (`scratchpad/env/envelope.js`, `walk.js`, `dbg2.js`, `sill.js`; 120 Hz harness).
- `hands.js`, `body.js` and `feel.js` are presentation only. Nothing in `player.js` reads them, so they impose no gameplay limits.
- Body: half-width 0.28 (box 0.56 square); stand 1.75, crouch 1.0, hang 1.13; eye 1.62 standing, 0.88 crouched.
- Physics: g 22, jumpV 7.2 (apex **1.18 m**, 0.65 s to land level); jumpCut ×2 gravity if Space is released early.
- Speeds: walk 2.8, run 6.2 (Shift+W builds over 0.7 s), crouch 1.4. Coyote time 0.11 s, jump buffer 0.13 s. Auto step-up **0.52**, step-down 0.54.

| Move | Numeric limits (measured unless "code") | What geometry uniquely demands it |
|---|---|---|
| Walk/step | Rise ≤0.52 per step is walked. Slab tops are not standable (slide out at 2.4 m/s). Crouched bodies won't walk off edges. | Stairs of 0.25–0.5 m risers |
| Standing jump (from lip) | Gap **1.3 m** level; 1.7 m with a -1.25 drop; 1.8 m with +0.5..+1.0 (catch/vault helps) | Gaps 1.0–1.3 |
| Walking jump | **1.8 m** level; 2.2 m with a -1.25 drop; 2.3 m with +0.5/+1 | Gaps 1.3–1.8 |
| Running jump | **3.9 m** level; 4.3 m at -0.5; 4.8 at -1.25; 5.2 at -2; 4.4 at +0.5/+1.0; 4.1 at +1.5; 3.8 at +2.0 (lip caught) | Gaps 2.0–3.9 level (needs about 3+ m run-up to reach 6.2 m/s). The harbour hop range 1.5–2.5 is easy for any run. |
| Vault (auto, W held in air) | Full-class edge 0.4–**1.25 m** over the current feet, 0.05–0.72 m ahead, facing it (`findVault`, `player.js:670`); a top patch of 0.2×0.2 with **1.0 m** crouch room | Walls 0.75–1.25 high (breakwater walls 0.75/1). Walls ≤1.9 above takeoff are vaulted, never wall-run. |
| Catch lip (auto "deep" mantle) | Edge 1.25–**2.1 m** over the current feet, or >1.6 above takeoff ground (slow pull-over, 1.2–1.7 s). Highest top reached from a standing jump with W only is **3.15 m** (3.25 with hand clicks). Grab fails if speed >17 m/s. | Lips 1.5–3.1 above ground (stack 1.5–1.75, roofs 1.25–2) |
| Kick-off-wall (kick-up) | Once per airtime. Head-on (facing·n >0.55), inbound speed >2.8, vy >-4.5, wall solid at feet+1.95..2.3. Gives vy = min(6.4, 0.4·vy+5.6), about +0.7–0.9 m. **Running jump + kick tops 4.0 m** (with or without hands). | Walls 3.2–4.0 m (house "climb" 2.5–3.5 needs run-up + kick above 3.15) |
| Grab reach | Ground: 0.9 m from the shoulder (eye-0.2), about 2.3 m over the feet; `spot.js` uses edges 1.85–2.2. Air: 0.82 + up to 0.12. Hang: two holds must satisfy `feasibleWith` (`player.js:1063`): shoulder separation ≤1.28 m and **vertical gap ≤0.82**. | Hold spacing |
| Hand-over-hand step (static) | Measured **0.8 m max** vertical between successive holds (0.9 fails, with or without 0.4 m lateral offset). Lock-off: eye ≤0.72 over the highest hand. Mantle from hang needs a top within +0.3 of the grip and a crouch spot ≤0.75 back. | Holds 0.5–0.8 apart. **Sills 0.9–1.25 apart (harbour windows) cannot be climbed hand-over-hand; they need a throw or feet.** |
| Dyno/throw | Hold Space ≤0.5 s, speed 5.6–9.2 (×0.8 when stamina <0.12), costs 0.04–0.12 stamina. From a 2-hand hang: **2.5 m straight up** hold-to-hold; **3.9 m sideways** centre-to-centre (about 3.5 m edge gap); about **2.0 up + 2.0 across** diagonally. | Holds 0.9–2.5 m apart; blank sections |
| Bar | A thin box: hands and feet only, the body passes through. **No pendulum swing physics.** "Bar swing" means hang, shuffle and throw. | Hint id 'bar' |
| Wall-run | Starts in the air from ≥3.6 m/s along a wall ≤0.85 m off the side, wall top ≥1.9 over takeoff, angle into the wall ≤~37°. Up to 1.6 s at 7.6 m/s; vy 2.6–3.0 initially, g 5 until 0.9 s then rising sharply. **Run length 11.8 m, feet peak +1.36 m. Max gap crossed between level decks: 10.5 m** (jump at the edge) or 10.75 (run off). The README's "~8 m" understates it. | Gaps **4.0–10 m** with a wall beside them (the harbour uses 4.5–5, wall 2.5–3 tall) |
| Wall jump | During a wall-run press Space: horizontal max(sa, 6.4), vy 6.6, biased 0.5 off the wall and toward the look direction. Reaches a **level landing 4.5 m perpendicular from the wall face**. | Parallel walls or fins 3.5–4.5 apart; a turn mid-run |
| Crouch/slide/crawl | Clearance **1.00 m** (measured). Slide starts at >4.4 m/s and ends <2.6 (about 4 m from a full run), then crawl at 1.4. Stand needs 1.75 clear. | Lintels and holes 1.0–1.7 high (culverts, hurdle overhangs) |
| Roll | Ctrl pressed ≤0.32 s before landing: no stun, death threshold raised | Drops 9.5–13.6 m |
| Landing | Impact >12.5 m/s (fall **>3.6 m**): stun 0.35–0.8 s, speed ×0.25, −0.1..0.4 stamina. Death >20.5 m/s (**≥9.5 m** fall); with roll >24.5 (**≥14 m**; 13.5 survived). | Cliff tops (risers 6–12.6 m) are lethal to drop from above about 9.5 m |
| Water | Feet below **y=-1.3** (`killY`, `region.js:22`) is instant death ('abyss', `player.js:177`). Sea surface drawn at y 0. Any ground lower than -1.3 is also lethal. | Every shoal gap |
| Stamina (code) | strain/s, 2 hands with feet off: tips .085, half .048, full .026; ×1.5 two-finger; one hand ×2.1; elbow .006. Feet: ledge ×0.3–0.58, smear ×0.75. Ground regen .34/s. Wall-run .03/s. | Long traverses and throws |

---

## 3. Building vocabulary

**Primitives.**
- `Ruins.Draft` (`ruins.js:20-76`): `put/stone/clear/open(x0,x1,y0,y1,z0,z1)` on the 0.5×0.25 grid (rounded in `finish`). Later ops override earlier ones. Decay is via `D.fall`.
  - `bar()` makes a thin extra; `hint(x,y,z,id,r)`; `extras` hold arbitrary AABB boxes `{kind, thin, sides}`.
  - `props` are visual only: `bits` (poles, boxes, sheets, rocks), `lamp`, `beacon`, `smoke`, `camp`, `flags`, `tree`, `bridge`, `fall`, `traveler`. `keel` and `aframe` are rendered (`render.js:1074-1085`) but **have no emitter**; they are a ready visual-only hull and shear-legs.
- Frames:
  - `harbour.Frame` / `Piece` (`harbour.js:30-82`): `stone`, `rock`, `air`, `wood(kind)`, `lamp`.
  - `courses.Lay` (`courses.js:46-124`): `rock`, `raise`, `cut`, `level`, `sheer`, `rubble`, wobble, `hint`.
  - Both work in (s,t) on a grid axis.
- Rendering of extras is by `kind` (`render.js:728-770`): bar/rung (iron or rope or wood), beam, post, door, gate, ruin, band, plat, trunk, branch. The default is rock.
- Cell stone colours are 8 `STONE_SHADES` of the place's `plat` (`render.js:155`) by `tone`. There is no arbitrary colour.

**Existing kinds.**
- Harbour: deck, rock, stack, run+wall, breakwater, quay, lighthouse, house, cottage, tower, lamp, scree.
- Ruins (non-wild, not used on the Haar because `wild=true`): span wall, bar crossing, broken bridge, shaft, climbing tree, facing, scaffold, hall, tower, rampart, colonnade, huts, plus scenes, cairns and broken ledges.
- Courses: channel, gallery, hurdles, culvert, terraces, blocks, adit.

**Holds** are automatic: every voxel or extra top edge with air in front (§1.5). To deny a hold, put the cell above or set `noLedge`/`sides`. Slab-flagged tops can be held but not stood on.

**Window-sill climbs (Saltgrave)** (`harbour.js:335,360-371`):
- Recesses 0.5 deep, 0.75 tall, 0.5 or 1 wide; sills 0.75–1.25 apart vertically, columns 1–1.5 m apart.
- Per §2 these exceed the 0.82 m hand-over-hand limit. In practice the "climb" step (rise 2.5–3.5, houses abutting) is done by a **running jump + kick + catch** of the roof lip (≤4.0 m), which the house depth ≥3.5 m allows.
- **No test drives a window climb or a house "climb"/"hop" step.** `t_haar` drives only the "catch" steps.

**Hints and signs.**
- Hints are `{x,y,z,r,id}` from ruins, courses and `hintsIn` (`terrain.js:1199-1207`). They are shown as key glyphs (`HINT` table, `game.js:18-34`) when in loco mode within r horizontally and `|feet+1-y|<1.6` (`game.js:834-841`).
- **The harbour emits no hints at all.**
- There are no in-world text signs. The `where` banner shows `place.name` on arrival (`game.js:127-133`). Waymark fires, lamps and smoke serve as signposts.

**Ease of adding new geometry.**
- **Containers and cargo stacks:** easy as stone or rock cell boxes. Coloured containers need new material or tone support (`rock.js` K ids 0–6 and palette uniforms).
- **Gantries and catwalks:** easy with `wood()`/beam extras (non-thin boxes collide and give ledges). Thin bars are for hands only.
- **Rooftops of varied height:** trivial with `house()`/`plan()` (MOVE table). Keep tops on the 0.25 grid.
- **Ship hulls:** axis-aligned stair-stepped cells (as in `stack`, or the lighthouse taper per layer), or a visual `keel` prop with an invisible cell collider. No rotation and no curves in collision.
- **Cranes:** a vertical mast of cells plus a horizontal jib as beam/bar extras (AABB only). A diagonal boom can only be visual (`bits` poles, `aframe`).
- **Signposts:** a `bits` prop (pole plus sheet), visual only. Text would need a new prop type in render.js.
- **Distant surreal tower:** harbour pieces are not drawn far away. The far mesh is the heightfield only (`render.js:808-870`), so a tower appears only when its tiles load (≤44 m). Follow the waymark path:
  - a far silhouette like `markGeo` (`render.js:1127`) from a `plan()`-style `solids` list;
  - a beacon or signal prop in an always-loaded chunk like `region.marks` (`region.js:32-36`).
  - "Grows with height" must be a render-side transform (no collision change), or many collision boxes far above the reach of any route. Mind the `inRect` site limit for a tall piece (footprint only matters, not height).

---

## 4. Tests and tools

- **`npm test`** runs `test/run.js` on 12 files in parallel (one per CPU). Here, 4 cores: **94 s wall**, all passing.
  - t_fells 68.9 s, t_haar 47.1 s, t_arm 28.4, t_mantle 20.3, t_gen 20.2, t_chain 17.1, t_seal 14.6, t_room 13.6, t_cross 11.0, t_leg 3.7, t_elbow 0.6, t_click 0.3.
  - Single file: `node test/t_haar.js [seed,seed]` (default 1013,2026), `VERBOSE=1` for every run.
  - The Haar is the default Region world, so **t_arm, t_chain, t_room, t_mantle, t_gen and spot.js all run on the Haar**. t_seal uses TerrainC only.
- **`t_haar.js` asserts:**
  1. Determinism: same heights at 3 points and same harbour piece count across two constructions.
  2. `summit.y ≥ cloud.hi + 20`.
  3. `height(start) ≤ -1` (out at sea), `placeAt(start)=='shoals'`, `placeAt(summit)=='h_summit'`.
  4. At least one scree ramp; pier-head ground within 0.05 of `start.y`.
  5. **Driven shoal moves:** for each consecutive `H.path` pair, a body runs and jumps.
     - Run+wall pairs are checked 3 ways: jump at the edge 0.3 off the wall, 0.5 off, and no jump. A jump 1.6 off the wall must fail.
     - The stack must be caught.
     - The breakwater walls must be vaulted.
  6. Town geometry windows:
     - climb: rise 2.25–3.75, gap <0.1;
     - catch: rise 1.25–2, gap 0.5–0.8;
     - hop: |rise| ≤0.6, gap 1.5–2.6.
  7. Tower meets the lip within 0.3. **Only catch steps are driven.**
  8. Slab: ≥50 slab boxes, and 40 bodies set on mid-face slab steps must all slide off.
- **Gaps in `t_haar`:** nothing checks the route above the tower (cliffs climbable, marks reachable, summit reachable), the scree route, house climb/hop steps, window sills, or cloud/places beyond start and summit.
- **Reusable reachability tools:**
  - `t_fells.js:52-97` `across(T, way, leaps)` is a **heightfield BFS** on a 0.5 m grid within 20 m of the way.
    - Moves: walk (+0.5 / -4.6), stride ≤1 m, catch/kick to an adjacent cell +2.8, leap ring ≤2.5 m (+1, +2 at ≤2 m).
    - It reads `T.heightG`, so **it does not see ruins, harbour or course voxels**. It is not exported (copy it, or swap `H[]` for world-box column tops via `R.groundAt` or tile boxes).
  - Driven per-move checks through `harness.run` (`test/harness.js`) with `Player` are the ground truth. Patterns: `t_haar.js:44-99` (frame-relative body, run, jump at the edge) and t_fells course drivers.
  - `test/spot.js` finds a standing hang spot near the start.
  - There is **no** general route solver.
  - Recommended for a branching level: build a node graph of standable patches from World boxes (reuse `Player.standSpot` logic), with edges from the §2 envelope. Then verify every edge on required paths with a driven `Player` run, as t_haar does.
- **Screenshots.**
  - Steps: `node build.js` (writes the gitignored `/index.html`, 1.2 MB), then `NODE_PATH=/opt/node22/lib/node_modules SEED=1013 node test/probe.js test/p_haar.js`.
  - Playwright is global here, and `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers` is already set. three.js is served from `vendor/`. The page is driven via `PA.debug` (`game.js:887-910`: `run`, `go`, `look`, `step`, `sim`, `key`, `tp`, `view`, `info`, `region`).
  - **Verified: 4 min 12 s** (SwiftShader), writing 5 PNGs to `test/out/haar_{quay,wallrun,tower,cloud,above}.png` (gitignored).
  - Caveat: the "cloud" shot for seed 1013 lands at y 78.75, above the cloud (64–74), so it shows the cloud floor rather than the inside. Also `info().place` is stale after `debug.go` because `stream()` is not called.
- **Envelope scripts** (`scratchpad/env/*.js`, about 12 s) are reusable for re-measuring after any TUNE change.

---

## 5. Risks and constraints

- **Performance.**
  - Tile cost (Node, measured):
    - town tile 0.5–0.6 s, shoal tile 0.13–0.18 s, hill tile about 1.3 s;
    - 117–130 yields per tile;
    - **worst single yield slice 17–73 ms**, which overshoots the 5 ms frame budget. The budget is only checked between `next()` calls.
  - `Region.begin(all)`: about 3.4–3.7 s, 33–34 tiles, about 35 k boxes, about 4.3 k ledges.
  - `TerrainD` constructor 0.4–0.6 s, including all harbour pieces (71–80), built eagerly and synchronously.
  - Every ruin overlapping a tile is scanned per cell (`roAt` loops `rzE`), so dense many-piece zones multiply tile cost.
  - Keep work out of single yield slices, and add `yield`s in new generators.
- **Determinism by seed.**
  - Harbour RNG streams: `this.r` (`0x4a7b`) is shared by the shoals, the lighthouse, the tower `tc`, and the scree sides; `plan` uses `0x70e`; `fill` uses `0xf111`.
  - Piece seeds come from the `seq` counter, so inserting or removing any piece or draw reshuffles everything after it.
  - Mark placement depends on harbour areas (through `nearPad`), and courses and cairns depend on `route()`. A harbour change moves the whole hill's courses.
  - Seeds 1013/2026 are hard-wired in tests. Keep new generators on their own `hashInt(seed, const)` streams.
- **Construction order.** The harbour is built inside `findStart`, before `marks`, `C` and `ruins` exist. It can only use `T.height`/`heightG` (with `_inBlk`). Anything that needs marks or ruins must be deferred.
- **Grid constraints.**
  - Everything is axis-aligned. Frames must be grid axes, otherwise `F.rect` breaks.
  - Cells are 0.5×0.5×0.25.
  - Pieces are bucketed by the site of their box centre, and `inRect` searches only ±26 m of sites. **A piece must not reach more than about 26 m past its centre site**; split large structures (ships, long walls) into several pieces.
  - Harbour exclusion is by `areas` rectangles (grow patch margin 2 m; `nearPad` margins 3–16 m).
- **Restructuring into a graph of zones will break the following:**
  1. `placeAt` is band-based plus the `offshore` test, which drives look, sound, map and arrival names. The shader palette is height-tier and bearing based (`rock.js:206-218`), so zone colours won't follow `placeAt` unless the shader changes.
  2. `HNODES` (`game.js:39`) and place `low.to` form a linear chain.
  3. The cloud is tied to `zoneBand[2]`.
  4. `findStart` assumes one axis line, summit → shore → sea, with `room` 26–90.
  5. The harbour assumes one s-line (pier s=-118 → quay s≈0 → tower at sF) and `offshore()` with |t|<60.
  6. `route()` is a straight polyline start → marks → summit, used by courses (`routeIn`/`offRoute`), cairns and scenes. A branching graph needs `route()` to return the main path, or courses would need multiple polylines.
  7. t_haar's structural asserts (§4) and its path-kind semantics.
  8. Marks must be ≥40 m apart, 15 m+ higher than the previous one, and on benches with `markDrop`.
  9. `zoneBand.length` and the `TIERS` count are fixed at 4 cliffs and 5 tiers; `palette` has 8 slots.
- **Other gotchas.**
  - Slab tops are unstandable; slab is off within 3 m of harbour areas only.
  - Cliffs ≥9.5 m kill on a drop without a roll.
  - The `README` wall-run figure (~8 m) is conservative versus the measured 10.5 m.
  - Harbour wood boxes are solid and hold-bearing (planks give ledges).
  - Everything with a top below -1.3 m is lethal.
