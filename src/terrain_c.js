// terrain_c.js — the Fells: a third island, grown the way the mountain is and on the same footprint, but lower, and
// smoother in every stretch. Pure.
// The massif is the mountain's (a warped, lobed cone with a shoulder, cut into bands of strata, each ending in a riser
// as tall as the mountain's), but its flanks are gentler, so its benches are wider, and the ground rolls over them
// (roll): gently for the most part, steeply here and there. What makes the mountain's stretches jagged is turned down:
// the benches rise as ramps, not stairs of terraces; no columns or jointed blocks in the bench itself; fewer gullies,
// boulders and crevasses. Over the benches each stretch has a land of its own rock (fell_land.js), and courses
// (courses.js) laid out to be leapt, run along, vaulted, crawled through and jumped up.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;
  const Terrain = PA.Terrain, LAID = Terrain.LAID, UDIR = Terrain.UDIR, BARE = Terrain.BARE, BLK = Terrain.BLK;
  const PEAK = 115, RAD = 380;
  // (each stretch's place in the palette: Terrain.ORDER)
  const PAINT = {};
  Terrain.ORDER.forEach((id, i) => { PAINT[id] = i; });
  // The Terraces (the Causeway) are a field of basalt columns (the 'pillars' field: FellLand.columnOver) over clefts
  // PDEEP deep: the lowest columns a kick up from a cleft, but not the bench. The bench is left whole at the top of
  // each riser and at the foot of the next, wherever the columns' middles lie within PLIP (PFOOT) and a little more
  // (FellLand's CSTRIP) of it, with a cleft along it; the clefts sink PSINK deeper before the next riser, out of a
  // kick's reach, so the way on is over the columns and not along the clefts. Nearer the risers than PNEAR (and
  // PNEAR_FOOT) no column reaches. (All in metres along the bench.)
  const PDEEP = 3.25, PSINK = 1.5, PLIP = 3, PFOOT = 2.5, PNEAR = 1.5, PNEAR_FOOT = 1.2;
  // The Vents are cut by fissures along the benches, VDEEP deep and seven to nine metres wide (too wide to cross
  // but by running along a wall and leaping off it to another: the crossings, below), the first VLIP up from the lip
  // of the riser below, then one to every 9 + VRIB metres up the bench (a rib VRIB wide or a little more between),
  // wherever there is room for it and VFOOT more before the riser above; where there is not, it ends square.
  const VLIP = 6, VRIB = 7, VFOOT = 3.5, VDEEP = 6, VRAMP = 6;
  // (the crossings: one to a cell of a grid XG across at most, none within XS of another nor the ground it squares
  // near another's; fins FD apart, the second tapering over FE; the fissure squared XW out beyond the face of each, far
  // enough that nothing there is a wall to run along straight off the back of a fin)
  const XG = 18, XS = 12, FD = 3.5, FE = 2, XW = 3.5, TONGUE = 2, TONGUE_W = 1.25, WALL_BACK = 9, SHELF = 1.25, DYKE = 2, VEIN = 3;
  // (the fissures pinch to narrows only NW or more from the way up, so the ones it crosses keep their crossings)
  const NW = 40;
  const snapH = (v) => Math.round(v * 2) / 2, qy = (v) => Math.floor(v / Terrain.YL) * Terrain.YL;
  // A waymark in the Terraces stands on a stack of its own, broader than the rest (MESA across, within a lumpy edge
  // reaching MESA_REACH at most), with the columns round it cleft from it.
  const MESA = 5.5, MESA_LUMP = 0.08, MESA_REACH = MESA * (1 + MESA_LUMP), EDGE = 30;
  // (the bench's distances (benchAt) are measured on a grid BG apart, in BS steps each way)
  const BG = 3, BS = 8;

  // the stretches' cliffs are the mountain's, with smoother ground: wider level tops, the benches ramps (no terraces,
  // columns or jointed blocks), and fewer gullies, bumps, crevasses and boulders. The risers themselves are no kinder:
  // every one leans out, most of them further than the mountain's.
  // And each stretch's faces are cut as its rock breaks. ROCKS may set only what the tile reads to cut a face (lean,
  // rough, flute) and to roughen the voxels (bump): never what heightC lays the ground by, so the waymarks don't move.
  const ROCKS = {
    cistern: { rough: 1.15 }, galleries: { flute: 0.6, rough: 0.45 }, aviary: { rough: 0.7, bump: 0.5 }, foundry: { flute: 0.5, rough: 0.55 },
    choir: { flute: 0.2, rough: 0.9 }, glass: { rough: 0.3, lean: 0.75 }, crown: { rough: 1.25 },
  };
  for (const k in ROCKS) for (const q in ROCKS[k]) if (!['lean', 'rough', 'flute', 'bump'].includes(q)) throw new Error('ROCKS.' + k + '.' + q + ' would move the ground');
  // (PLAIN_SHAPE_V: the same without each stretch's own rock, the Haar's)
  const SHAPE_V = {}, PLAIN_SHAPE_V = {};
  for (const k in Terrain.SHAPES) {
    const o = Object.assign({}, Terrain.SHAPES[k]);
    o.lean = Math.max(0.6, o.lean * 1.25); o.rough *= 0.8; o.cap *= 1.3; o.fine *= 0.4; o.gully *= 0.35; o.step = 0; o.cols = 0; o.joint = 0;
    o.flute *= 0.5; o.bump *= 0.4; o.crev *= 0.6; o.blk *= 0.35;
    PLAIN_SHAPE_V[k] = Terrain.shapeVector(o);
    SHAPE_V[k] = Terrain.shapeVector(Object.assign(o, ROCKS[k]));
  }

  class TerrainC extends Terrain {
    // The mountain's cone, lower, so gentler: steepening toward the top, with the mountain's lobes and shoulder, the
    // ridges turned well down, and broad swells over it.
    base(x, z) {
      const N = this.N;
      const wx = 60 * N.n2(x / 320 + 11.3, z / 320 - 4.1) + 10 * N.n2(x / 90 - 3.3, z / 90 + 1.7);
      const wz = 60 * N.n2(x / 320 - 7.7, z / 320 + 21.9) + 10 * N.n2(x / 90 + 8.8, z / 90 - 6.6);
      const X = x + wx, Z = z + wz, r = Math.sqrt(X * X + Z * Z) + 1e-6;
      const lobe = 1 + 0.24 * N.n2((X / r) * 1.4 + 5.5, (Z / r) * 1.4 - 2.5) + 0.1 * N.n2((X / r) * 3.1 - 9.2, (Z / r) * 3.1 + 4.4);
      // (a world's sheet may give the island another plan (how far out a point is, 0 at the top to 1 at the shore) and
      // another profile (how high it stands for how far in it is): W.plan, W.profile; the Fells have the cone's)
      const W = this.W, HS = this._hillsOff ? null : W.hillsShore, t0 = W.plan ? W.plan(this, X, Z, lobe) : r / (W.rad * lobe);
      // (W.hillsShore [b, k]: the island's ground below b of the way in (1 - t) drawn out k times as far, and the sea's edge
      // with it: a longer, gentler shore under the first cliff, everything above it where it was)
      const t = HS && t0 > 1 - HS[0] ? 1 - HS[0] + (t0 - 1 + HS[0]) / HS[1] : t0;
      const ridge = N.ridged2(X / 150 + 3.1, Z / 150 + 8.4, 3);
      const body = W.profile ? W.profile(Math.max(0, 1 - t), this, X, Z) : Math.pow(Math.max(0, 1 - t), 1.15);
      const sx = X - this.sh[0], sz = Z - this.sh[1], sh = W.shoulder * Math.exp(-(sx * sx + sz * sz) / (2 * 70 * 70));
      // (W.calm [from, to, by]: over the high ground, body from..to and above, the ridges and the small hills are turned down by
      // that share, so a tableland lies level and its bands run in plain lines)
      // (W.tbCalmLow [from, to]: the low ground too, body under from, lies calm: a shore platform)
      // (W.dykeCalm [a, b, c, d]: the ridges and small hills turned down over one band of height only, body a..b rising
      // and c..d falling: a terrace whose fissures then run in plain lines, the mountain above and below as it was)
      const calmB = W.dykeCalm ? 1 - smoothstep(W.dykeCalm[0], W.dykeCalm[1], body) * (1 - smoothstep(W.dykeCalm[2], W.dykeCalm[3], body)) : 1;
      const calm0 = W.calm ? (1 - W.calm[2] * smoothstep(W.calm[0], W.calm[1], body)) * (W.tbCalmLow ? smoothstep(W.tbCalmLow[0], W.tbCalmLow[1], body) : 1) : 1;
      const calm = calm0 * calmB;
      let h = W.peak * (body + sh * Math.min(1, body * 3)) * (calm === 1 ? 0.92 + 0.16 * ridge : 1 + calm * (0.16 * ridge - 0.08));
      // the hills: none on the beach nor on the summit's dome
      // (these bend the bands' lines, so the risers wander; the rolling of the benches themselves is roll's)
      const e = smoothstep(0.0, 0.1, 1 - t) * (1 - smoothstep(0.55, 0.85, body)) * calm;
      // (W.hillsShore: on the shore drawn out, the small hills and the noise as much lower as the shore is longer, so
      // they are no steeper on it than they were)
      const hk = HS ? 1 - (1 - 1 / HS[1]) * smoothstep(1 - HS[0] - 0.04, 1 - HS[0], t0) : 1;
      if (e > 0) h += hk * e * (3.5 * N.n2(x / 105 + 1.3, z / 105 - 7.9) + 1.2 * N.n2(x / 44 + 7.1, z / 44 - 3.3));
      return h + hk * 2 * N.fbm2(x / 55 + 2.2, z / 55 - 6.1, 2) * (0.35 + body) * calm - 9 * smoothstep(0.88, 1.2, t) + 1.5;
    }

    // The bands, bottom up, each ending in a riser of six to eight metres, taller than the mountain's (too tall to get
    // up without hands, or something built to get up by); now and then a taller band, whose bench climbs further
    // before its riser. And where one stretch gives way to the next (TIERS), a cliff of nine and a half to twelve metres
    // stands across the edge, its bench below at least a few metres deep: every stretch is left by climbing one, and
    // none of the courses at a riser's foot is laid against one (see faceOf). Half the stretches have one more riser
    // below that, with a bench between; the others are one long bench under their cliff. (zoneBand: the bands whose
    // risers are those cliffs.)
    bands() {
      // (W.hillsShore, W.hillsRoll: off from the first, while the summit, the start and the waymarks are found: hillsOff)
      if (!this._hillsDone && (this.W.hillsShore || this.W.hillsRoll || this.W.hillsRollLow)) this._hillsOff = true;
      // (W.summitTor: the Summit's own cliff is left out until the summit is found (findStart draws the bands again with it),
      // so the summit's height, and every cliff below, are as they were without it)
      const TL = this.constructor.TIERS || Terrain.TIERS, TT = this.W.summitTor && !this._summitTier ? TL.slice(0, Terrain.TIERS.length) : TL;
      if (!this._summitTier) this._bandTop = this.top;
      const rb = new PA.RNG(PA.hashInt(this.seed, 31)), edges = TT.slice(1).map((t) => t[0] * (this.W.summitTor ? this._bandTop : this.top));
      // (W.tierBands: what a tier's bands have of their own, by how many cliffs lie below)
      const B0 = this.W.bands, TB = this.W.tierBands;
      let B = TB && TB[0] ? Object.assign({}, B0, TB[0]) : B0;
      this.zoneBand = [];
      let at = -7.6, k = 0, R = lerp(B.cliff[0], B.cliff[1], rb.range(0, 1)), more = rb.chance(B.moreP);
      for (let i = 0; i < 80; i++) {
        const r1 = rb.range(0, 1), r2 = rb.range(0, 1), tall = rb.chance(B.tallP);
        let bh, bt;
        if (i === 0) { bh = 7.6; bt = 0.1; }
        else {
          bh = tall ? lerp(B.tall[0], B.tall[1], r1) : lerp(B.band[0], B.band[1], r1);
          let rise = lerp(B.riser[0], B.riser[1], r2);
          if (k < edges.length && (!more || at + bh > edges[k] - R / 2 - 3.5)) {
            bh = edges[k] + R / 2 - at; rise = R;
            this.zoneBand.push(i); k++;
            if (TB) B = TB[k] ? Object.assign({}, B0, TB[k]) : B0;
            R = lerp(B.cliff[0], B.cliff[1], rb.range(0, 1)); more = rb.chance(B.moreP);
          }
          bt = 1 - rise / bh;
        }
        this.B0[i] = at; this.BH[i] = bh; this.BT[i] = bt;
        at += bh;
      }
    }

    // Which stretch (x, z) is in: by the cliffs at their edges (bands), not by the height, so a stretch begins at the
    // top of its cliff wherever the ground rolls. (placeAt: by the name it goes by on the Fells)
    placeAt(x, y, z) { const id = this.stretchAt(x, y, z); return this.names[id] || id; }
    stretchAt(x, y, z) {
      if (!this.zoneBand || !this.summit) return super.placeAt(x, y, z);
      return this.stretchOf(x, y, z, this.bandAt(x, z));
    }
    // (the same where the band coordinate U is known: by this world's tiers)
    stretchOf(x, y, z, U) {
      const S = this.summit, TIERS = this.constructor.TIERS;
      if (y > S.y - 10 && Math.hypot(x - S.x, z - S.z) < 40) return 'summit';
      const tier = TIERS[Math.min(this.tierOf(U), TIERS.length - 1)];
      return tier.length > 2 && this.farSide(x, z) ? tier[2] : tier[1];
    }
    // which stretch's cliff the band coordinate U is above: 0 the shore, 1 above the first cliff, ...
    tierOf(U) {
      let k = 0;
      while (k < this.zoneBand.length && U >= this.zoneBand[k] + 1) k++;
      return k;
    }
    // which stretch the rock at (x, z) is painted as: its place in the palette (by its band, as its name and its land are)
    // (a dyke, the wall of a one-wall crossing and the shelf along it, is of a rock of its own where the world's sheet names one)
    cleftPaint(x, z) {
      const O = this.W.cleft;
      if (!O || !O.paint || !this.fieldsReady) return -1;
      const L = this.cleftLine(), t = ((L.ax ? z : x) - L.q0) * L.sa, d = (L.ax ? x : z) + 0.001 - L.c, l = Math.abs(d);
      if (t < 5 || t >= L.N / 2 || l > L.HW + 1) return -1;
      const i = Math.floor(t * 2), hw = L.half[i];
      if (l < hw) return PAINT[L.pit[i] || (!O.taper && L.pit[i - 1]) || (L.led[i] < 90 && hw - d > L.led[i]) ? O.paint[1] : O.paint[0]];
      return l < hw + 1 && (L.pit[i] || L.pit[i + 1] || L.pit[i - 1]) ? PAINT[O.paint[0]] : -1;
    }
    paintAt(x, z, o) { const cp = this.cleftPaint(x, z); if (cp >= 0) return cp; return o[BARE] === VEIN && this.W.dykeVein ? PAINT[this.W.dykeVein] : o[BARE] === DYKE && this.W.dykeRock ? PAINT[this.W.dykeRock] : PAINT[this.stretchOf(x, o[0], z, o[4])]; }

    // The climb starts on the beach, below the first cliff: where a bench comes down to the sea under it, the
    // mountain's way (the first ground three metres up) would set the start on the cliff's top. Nor is there a riser
    // within a few steps of it, which the flattened ground at the start would smooth into a ramp.
    findStart(r) {
      if (this.W.summitTor && !this._summitTier) { this._summitTier = true; this.bands(); this._bl = null; this._blkC = null; }
      const S = this.summit, first = this.zoneBand[0] + 1, g = new Float64Array(this._g.length);
      const at = (x, z) => this.heightG(x, z, g);
      // (W.hillsShore, W.hillsRoll: the start and the waymarks are looked for on the ground as it was without them, so the
      // way up is the way it was; findMarks then walks the start out along its bearing to the new coast)
      this.hillsOff(true);
      for (let tries = 0; tries < 40; tries++) {
        const a0 = r.range(0, Math.PI * 2), a = this.W.bearing ? this.W.bearing(this, a0, tries) : a0, dx = Math.cos(a), dz = Math.sin(a);
        // (W.startFrom: how far out from the summit the shore is looked for from, where nearer water lies between)
        let d = this.W.startFrom ? this.W.startFrom(this) : 40;
        const far = this.W.reach || 600;
        while (d < far && this.height(S.x + dx * d, S.z + dz * d) > 1.2) d += 2;
        if (d >= far) continue;
        while (d > 40 && this.height(S.x + dx * d, S.z + dz * d) < 1.8) d -= 0.5;
        const x = S.x + dx * (d - 1.5), z = S.z + dz * (d - 1.5);
        const y = at(x, z)[0], U = g[4], sl = Math.hypot(g[1], g[2]);
        // (a world with a cleft starts where its axis meets the shore, whatever the shore is like there)
        const must = !!this.W.cleft;
        if (!must && (U >= first || (sl > 0.8 && tries < 36))) continue;
        let near = false;
        for (let k = 0; k < 16 && !near; k++) for (const rr of [3, 6]) {
          const h = at(x + rr * Math.cos((k * Math.PI) / 8), z + rr * Math.sin((k * Math.PI) / 8))[0];
          if (Math.floor(g[4]) !== Math.floor(U) || h - y > 3) near = true;
        }
        if (near && tries < 36 && !must) continue;
        this.start = { x, z, y, a };
        this.pads.push({ x, z, y: Math.max(2.2, y), r: 4 });
        this.layFields();
        return;
      }
      super.findStart(r);
      this.layFields();
    }
    // (the hills options taken off while the way is laid out, and put back: what was worked out meanwhile let go)
    hillsOff(off) {
      if (!this.W.hillsShore && !this.W.hillsRoll && !this.W.hillsRollLow) return;
      this._hillsOff = off; this._hillsDone = !off; this._bl = null; this._blkC = null; this._bn = null;
      // (W.hillsShoreCliff: the cliff at the top of the shore no taller than that, its bench taking the rest of the band,
      // so a slip from its top does not kill; set once the summit and the waymarks are found, so nothing above moves)
      const SC = this.W.hillsShoreCliff, i = this.zoneBand ? this.zoneBand[0] : -1;
      if (!off && SC && i >= 0 && (1 - this.BT[i]) * this.BH[i] > SC) this.BT[i] = 1 - SC / this.BH[i];
      if (this.fellLand) this.fellLand.forget();
    }
    // (the fields, and the land of the other stretches where this world has its own rock)
    // (a world with a cleft has no courses: one laid in the cleft would stop it up)
    layFields() { this.fields = true; if (this.W.cleft) this.courses = false; if (this.ownRock) this.fellLand = new PA.FellLand(this); }

    // The waymarks, as on the mountain, but in the Vents only where no fissure is within three metres (a tree and the
    // camp at its foot fit on a rib), and in the Terraces each on a stack of its own (mesas), at the height of the ground there.
    findMarks(r) {
      if (this.W.markWide) this.markWide = this.W.markWide;
      // (the Vents' ways over the fissures are laid once the marks are set, and kept clear of them; where fewer than
      // four are found, a few more tries, the most found kept)
      super.findMarks(r);
      let best = this.marks;
      for (let t = 0; t < 6 && this.fields && best.length < 4 && !this._knownMarks; t++) {
        super.findMarks(new PA.RNG(PA.hashInt(this.seed, 0x3a1 + t)));
        if (this.marks.length > best.length) best = this.marks;
      }
      this.marks = best;
      this.hillsOff(false);
      // The crossings, the narrows and the land are laid round the marks, so only once they are final: and before the
      // first call to route(), which keeps the way it first finds.
      this.fieldsReady = !!this.fields;
      const g = new Float64Array(this._g.length);
      this.mesas = [];
      for (const m of this.marks) {
        if (this.fieldAt(m.x, m.z, super.heightG(m.x, m.z, g)[4]) !== 'pillars') continue;
        this.mesas.push({ x: m.x, z: m.z, top: Math.floor(g[0] / Terrain.YL) * Terrain.YL, ph: (m.n * 2.3) % 6.28, bare: 0 });
      }
      // (marks handed back have their heights already: working them out asks for the crossings round each, which come
      // when they are first wanted)
      if (!this._knownMarks) for (const m of this.marks) m.y = this.height(m.x, m.z);
      // (W.hillsShore: the start, found on the coast as it was, walked out along its bearing to the coast as it is)
      const st = this.start, S = this.summit;
      if (this.W.hillsShore && st && st.a !== undefined) {
        const dx = Math.cos(st.a), dz = Math.sin(st.a), P = this.pads.find((p) => p.x === st.x && p.z === st.z);
        let d = Math.hypot(st.x - S.x, st.z - S.z);
        while (d < 700 && this.height(S.x + dx * d, S.z + dz * d) > 1.2) d += 2;
        while (d > 40 && this.height(S.x + dx * d, S.z + dz * d) < 1.8) d -= 0.5;
        const x = S.x + dx * (d - 1.5), z = S.z + dz * (d - 1.5), y = this.heightG(x, z, g)[0];
        // (what is laid out from where the start was, the Vents and the easy cliffs round it, stays where it was)
        this._start0 = { x: st.x, z: st.z, y: st.y, a: st.a };
        Object.assign(st, { x, z, y });
        if (P) Object.assign(P, { x, z, y: Math.max(2.2, y) });
        this._route = null; this._viaDone = false;
      }
    }
    // (what was worked out from ground asked for at points of its own while the island was laid out is let go)
    forgetLaidOut() { this._bn = null; if (this.fellLand) this.fellLand.forget(); }
    // Below the Glass, each mark stands well inside the fields' side of the mountain (EDGE metres from where it gives
    // way to the Aviary's and the Choir's), so the way up keeps to the Terraces and the Vents and can't skirt them.
    markFits(x, z) {
      // (W.markOk: where a world's sheet lets a mark stand)
      if (this.W.markOk && !this.W.markOk(this, x, z)) return false;
      const g = this._mf || (this._mf = new Float64Array(this._g.length)), U = this.heightG(x, z, g)[4];
      if (this.fields && this.tierOf(U) <= 3 && this.fieldSide(x, z) < EDGE) return false;
      if (this.fieldAt(x, z, U) !== 'vents') return true;
      for (let k = 0; k < 17; k++) {
        const a = (k * Math.PI) / 8, d = k === 16 ? 0 : 3;
        if (this.heightG(x + Math.cos(a) * d, z + Math.sin(a) * d, g)[LAID] === 1) return false;
      }
      return true;
    }
    // the mesa (x, z) is on, or null
    mesaOver(x, z) {
      for (const M of this.mesas || []) {
        const dx = x - M.x, dz = z - M.z;
        if (Math.hypot(dx, dz) < MESA * (1 + MESA_LUMP * Math.sin(3 * Math.atan2(dz, dx) + M.ph))) return M;
      }
      return null;
    }

    // (which way the next mark, at about the height want, is looked for off the line from the last (px, pz) on by
    // (dx, dz): below the Crown, away from the edge of the fields' side when that is near)
    markSide(px, pz, dx, dz, want, side) {
      if (!this.fields || want > this.B0[this.zoneBand[3] + 1]) return side;
      const L = Math.hypot(dx, dz) || 1, mx = px + dx / 2, mz = pz + dz / 2, at = (s) => this.fieldSide(mx - (dz / L) * s * 40, mz + (dx / L) * s * 40);
      return at(side) < EDGE && at(-side) > at(side) ? -side : side;
    }
    // how far (x, z) is inside the fields' side (not the far side: Terrain.farSide), in metres
    // from the nearer of the two lines out from the summit where that side ends; less than 0 outside it
    fieldSide(x, z) {
      if (this.W.whole) return 1e9;
      const S = this.summit, r = Math.hypot(x - S.x, z - S.z), a = Math.atan2(z - S.z, x - S.x) - this.start.a;
      let d = Infinity;
      for (const e of [Math.asin(Terrain.FAR_SIDE), Math.PI - Math.asin(Terrain.FAR_SIDE)]) {
        const D = Math.atan2(Math.sin(a - e), Math.cos(a - e));
        d = Math.min(d, Math.abs(D) < Math.PI / 2 ? r * Math.abs(Math.sin(D)) : r);
      }
      return this.farSide(x, z) ? -d : d;
    }

    // (W.whole: the island has no far side: each tier's first stretch, and its field, go all the way round)
    farSide(x, z) { return this.W.whole ? false : super.farSide(x, z); }

    // the band coordinate at (x, z) (which the fields leave as it is: so worked out without them)
    bandAt(x, z) { return super.heightG(x, z, this._pg || (this._pg = new Float64Array(this._g.length)))[4]; }
    // which field (x, z) lies in, if any (see fieldAt)
    fieldHere(x, z) { return this.fieldAt(x, z, this.bandAt(x, z)); }

    // (W.causeway rubble: blocks fallen from the columns lying on a cleft's floor, one to a cell 1.5 m across now and then,
    // a quarter to H metres high)
    causewayRubble(x, z, H) {
      const C = 1.5, i = Math.floor(x / C), j = Math.floor(z / C);
      let y = 0;
      for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
        const h = PA.hashInt(PA.hashInt(a + 4049, b - 2111), this.seed + 0x6b1);
        if (PA.hash01(h, 1) > 0.35) continue;
        const cx = (a + PA.hash01(h, 2)) * C, cz = (b + PA.hash01(h, 3)) * C, r = 0.35 + 0.45 * PA.hash01(h, 4);
        if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) y = Math.max(y, 0.25 * Math.ceil(PA.hash01(h, 5) * H * 4));
      }
      return y;
    }
    // Which field (x, z) lies in, where U is its band coordinate: 'pillars' (the Terraces), 'vents', or null. By the
    // stretch it is in (see placeAt), only once the start is known; never on the summit's dome.
    fieldAt(x, z, U) {
      if (!this.fields) return null;
      const k = this.tierOf(U);
      const kind = this.W.fields[k];
      // (W.allRound: this world's fields lie all round the island, not only on the side the climb goes up)
      return !kind || (!this.W.allRound && this.farSide(x, z)) ? null : kind;
    }

    // The ground with the fields laid over it (the Terraces' columns and clefts, the Vents' fissures and fins, laid
    // exactly: out[LAID] 1; the rest of the bench kept as it is, narrow or not: 2), and elsewhere each stretch's land.
    // (While the boulders are left out (_inBlk, Terrain.bed), the ground as it lies, without the fields or the land.)
    heightG(x, z, out) {
      if (this._inBlk) return super.heightG(x, z, out);
      const FZ = this.W.fissRough ? this._fz || (this._fz = new Float64Array(6)) : null;
      if (FZ) FZ[0] = 0;
      out = this.fieldG(x, z, out);
      // (_fk: which field this point is in, for whoever reads it after; a crossing worked out for the first time asks
      // for the ground elsewhere, so it is put back)
      const fk = this._fk;
      if (fk === 'vents' && this.fieldsReady) {
        // (W.fissRough: a fissure reads as split rock, not a trench: see fissRough. Never where a crossing has its
        // ground, nor where a fin, a dyke or its shelf has laid anything.)
        const rough = FZ && FZ[0] === 1, fa = rough ? FZ[1] : 0, fw = rough ? FZ[2] : 0, ffl = rough ? FZ[3] : 0, fnh = rough ? FZ[4] : 0, fkk = rough ? FZ[5] : 0, h0 = out[0];
        this.fins(x, z, out); this._fk = fk;
        if (rough && out[0] === h0 && !this.inCrossing(x, z, 2)) this.fissRough(x, z, out, fa, fw, ffl, fnh, fkk);
      }
      else if (!fk && this.W.breaks && this.W.breaks.bay && this.fieldsReady && this.bay(x, z, out)) return out;
      else if (!fk && this.fellLand && this.fieldsReady) this.fellLand.lay(x, z, out);
      if (this.W.cleft && this.fieldsReady) this.cleftG(x, z, out);
      if (this.W.summitTor && this.fieldsReady) this.torG(x, z, out);
      return out;
    }
    // W.summitTor { r, moat, drop, deep, land, fin, noise, apron, ct }: the summit stands as a tor, its top level at the
    // summit's height and r or so out from it, ringed at its foot by a moat `moat` wide and `deep` deep; the ground round
    // it (out to `apron` past the moat) is planed level `drop` under the top. The tor's face is blank up to `land` over
    // that ground, held above (as hard as ct), and fallen from lands in the moat (under a killing fall). At each of the
    // four ways of the grid from the summit, a crossing of two fins: a body runs along the first (from six metres back),
    // leaps to the second, runs that, and at its end catches a foothold `land` up against the tor, a crack straight up
    // over it; the face over the foothold is out of a kick's reach, and the foothold is no wider than a body, so the run,
    // the catch and the climb are one. Away from the crossings the tor's and the moat's edges wander.
    // (nothing grows or is set down on the tor or in its moat: they are kept as clear as a pad)
    nearPad(x, z, more) {
      const O = this.W.summitTor, S = this.summit;
      return super.nearPad(x, z, more) || (!!O && !!S && Math.hypot(x - S.x, z - S.z) < O.r + O.noise + O.moat + 3 + (more || 0));
    }
    // (whether a box of ground { x0, x1, z0, z1 } comes within the tor's clear ground)
    torKeepsOff(b) {
      const O = this.W.summitTor, S = this.summit;
      if (!O || !S) return false;
      const dx = Math.max(b.x0 - S.x, 0, S.x - b.x1), dz = Math.max(b.z0 - S.z, 0, S.z - b.z1);
      return Math.hypot(dx, dz) < O.r + O.noise + O.moat + 4.5;
    }
    tor() {
      if (this._tor) return this._tor;
      const O = this.W.summitTor, S = this.summit;
      if (!O || !S || !this.fieldsReady) return null;
      const top = qy(S.y), rim = qy(S.y - O.drop);
      return (this._tor = { O, x: Math.round(S.x), z: Math.round(S.z), top, rim, floor: rim - O.deep, land: rim + O.land, R: O.r, W: O.moat });
    }
    // (where (x, z) is about the tor: [how far from its middle, the tor's edge there, the moat's outer edge there, the
    // distance off the nearest way of the grid through the middle, along it, and across it])
    torAt(x, z) {
      const T = this.tor(), O = T.O, u = x - T.x, v = z - T.z, au = Math.abs(u), av = Math.abs(v), m = Math.min(au, av), M = Math.max(au, av);
      // (round, and wandering but where a crossing comes in along a way of the grid)
      const k = smoothstep(6, 10, m), rho = Math.hypot(u, v), c = u / (rho || 1), s = v / (rho || 1), N = this.M;
      const Rt = T.R + k * O.noise * (N.n2(c * 1.3 + 3.1, s * 1.3 - 2.2) + 0.45 * N.n2(c * 3.7 - 1.4, s * 3.7 + 5.5));
      const Ro = Rt + T.W + k * 2.5 * (0.5 + 0.5 * N.n2(c * 2.1 - 5.4, s * 2.1 + 1.6));
      const o = this._ta || (this._ta = [0, 0, 0, 0, 0, 0]);
      o[0] = rho; o[1] = Rt; o[2] = Ro; o[3] = m; o[4] = M; o[5] = au >= av ? v : u;
      return o;
    }
    torG(x, z, out) {
      const T = this.tor();
      if (!T) return out;
      const O = T.O, A = this.torAt(x, z), rho = A[0], Rt = A[1], Ro = A[2], m = A[3], M = A[4], p = A[5];
      if (rho > Ro + O.apron + 40) return out;
      const set = (y, bare) => { out[0] = y; out[1] = out[2] = 0; out[LAID] = 1; if (bare !== undefined) out[BARE] = bare; };
      // (its top a little uneven inside its rim; the moat's floor too, never shallower than `deep`)
      if (rho < Rt) set(T.top + qy(0.75 * smoothstep(Rt - 2, Rt - 5, rho) * (0.5 + 0.5 * this.M.n2(x / 5 + 1.1, z / 5 - 3.3))));
      else if (rho < Ro) set(qy(T.floor - 0.5 * (0.5 + 0.5 * this.M.n2(x / 5 - 2.7, z / 5 + 4.4))), 1);
      else if (rho < Ro + O.apron) set(T.rim);
      // (beyond the apron the ground comes back up to its own lie over twelve metres)
      else if (out[0] > T.rim) { const w = smoothstep(Ro + O.apron, Ro + O.apron + 12, rho); if (w < 1) { out[0] = qy(lerp(T.rim, out[0], w)); out[1] *= w; out[2] *= w; out[LAID] = 1; } }
      // the crossings: along each way of the grid, p across it; qn in from the moat's outer edge
      if (m >= 7) return out;
      const qn = T.R + T.W - M, Wd = T.W, h = FD / 2, N = this.M, ph = (x > T.x ? 1 : 0) + (z > T.z ? 2 : 0) + (Math.abs(x - T.x) >= Math.abs(z - T.z) ? 4 : 0);
      const wb = (s, k) => 0.5 + 0.5 * N.n2(s / 1.7 + ph * 13.1, k * 7.3 + ph);
      // the foothold: against the tor, in the lane along the second fin, room for a body to be caught onto (a lip is
      // caught only where there is room to stand on its top: half a metre square was too small for every way driven)
      if (qn >= Wd - 1.25 && qn < Wd && p >= h - 1.5 && p < h) { set(T.land, 1); return out; }
      // the first fin: its face at -h, standing back from it, from six metres back on the rim to four out over the moat
      if (qn >= -6 && qn < 4 && p <= -h && p > -h - (0.75 + snapH(0.75 * wb(qn, 1)))) { set(Math.max(out[0], qy(T.rim + O.fin + wb(qn, 2))), DYKE); return out; }
      // the second: its face at +h, from five metres out to a metre and a half short of the foothold, and taller than the
      // first, out of reach from the foothold
      if (qn >= 5 && qn < Wd - 1.5 && p >= h && p < h + 0.75 + snapH(0.75 * wb(qn, 3))) { set(qy(T.land + 4.25 + 0.5 * wb(qn, 4)), DYKE); return out; }
      return out;
    }
    // W.cleft: a slot cut along the grid from the start toward the summit, and the way goes up inside it. Its floor
    // is laid along it (cleftLine): level stretches, steps a catch or a kick high where the hill has got ahead of it,
    // and pits where the floor is gone and the slot pinches to a body's width, so a body that runs on runs along
    // a wall. Its walls are the hill either side, cut sheer on the grid.
    cleftLine() {
      if (this._cl) return this._cl;
      const O = this.W.cleft, S = this.summit, st = this.start, dx = S.x - st.x, dz = S.z - st.z, ax = Math.abs(dx) > Math.abs(dz) ? 0 : 1, sa = Math.sign(ax ? dz : dx);
      const c = Math.round(ax ? st.x : st.z), q0 = ax ? st.z : st.x, D = Math.abs(ax ? dz : dx), N = Math.max(0, Math.floor((D - (O.short || 14)) * 2));
      const g = new Float64Array(this._g.length), HW = O.wide / 2, SL = O.slot / 2;
      const at = (t, l) => (ax ? super.heightG(c + l, q0 + sa * t, g)[0] : super.heightG(q0 + sa * t, c + l, g)[0]);
      const rim = new Float64Array(N + 40), floor = new Float64Array(N + 40), half = new Float64Array(N + 40).fill(HW), pit = new Uint8Array(N + 40), led = new Float64Array(N + 40).fill(99), under = new Float64Array(N + 40), pits = [], heads = [];
      for (let i = 0; i < N + 40; i++) rim[i] = Math.min(at(i / 2, -HW - 1.5), at(i / 2, HW + 1.5), at(i / 2, 0));
      const deep = (i) => O.deep * smoothstep(0, 50, i / 2) * (1 - smoothstep(N / 2 - 45, N / 2 - 6, i / 2));
      const target = (i) => { let m = 1e9; for (let j = Math.max(0, i - 4); j <= Math.min(N + 39, i + 12); j++) m = Math.min(m, rim[j]); return m - deep(Math.min(i, N)); };
      const r = new PA.RNG(PA.hashInt(this.seed, 0xc1ef));
      let y = snapH(Math.max(st.y, 2)), i = 10, since = 0, ramp = false;
      for (let j = 0; j < 10; j++) floor[j] = 1e9;
      const level = (n) => { for (let k = 0; k < n && i < N + 40; k++, i++) floor[i] = y; since += n; };
      while (i < N) {
        const def = target(i + 6) - y;
        if (i % 80 < 2) ramp = r.chance(0.5) && !!O.ramps;
        // a pit: six metres of level floor in the slot, the pit, three metres beyond; where the walls stand four metres or more over it all
        const first = !pits.length, len = (first && O.pit0) || O.pit || 12, dp = first ? 3 : 4.5 + 0.5 * r.int(0, 3), lead = first ? 24 : 12, span = lead + len + 6;
        let room = since >= 8 && def < 2.4 && i + span < N && (!first || (i > 30 && y - dp >= 3));
        // (and where no cliff of the hill crosses the cleft from before the run up to beyond the landing)
        for (let j = i; room && j < i + span; j++) if (rim[j] - y < 4 || Math.abs(rim[j] - rim[i]) > 3.5) room = false;
        const fifth = Math.min(4, Math.floor((5 * i) / N)), pitP = [0.35, 0.3, 1, 0.6, 1][fifth] * (O.pitP / 0.6), kickP = [0, 0.9, 0.15, 0.8, 0.5][fifth];
        if (room && (first || r.chance(pitP))) {
          const i0 = i;
          level(lead);
          pits.push({ t0: i / 2, t1: (i + len) / 2, y, deep: dp });
          for (let k = 0; k < len; k++, i++) { floor[i] = y - (dp > 3 && k < 4 ? 3 : dp); pit[i] = 1; }
          // (O.drop: the floor beyond a pit that much lower, so the whole hole and the floor going on are seen from before it)
          y -= O.drop || 0;
          level(6);
          for (let j = i0 + lead - 14; j < i; j++) half[j] = SL;
          // (O.taper: the floor pinches out along one wall before the pit, a ledge that narrows to nothing, and grows
          // back out of the same wall beyond it: led is how wide the floor is from that wall, under what lies beside it)
          if (O.taper) {
            const p0 = i0 + lead, p1 = p0 + len;
            for (let k = 0; k < 12; k++) { led[p0 - 12 + k] = Math.max(0.5, Math.round(lerp(2 * SL, 0.5, (k + 1) / 12) * 2) / 2); under[p0 - 12 + k] = y - dp; }
            for (let k = 0; k < 6; k++) { led[p1 + k] = Math.max(0.5, Math.round(lerp(0.5, 2 * SL, (k + 1) / 6) * 2) / 2); under[p1 + k] = y - dp; }
          }
          since = 0;
        } else if (def >= 6 && since >= 4 && heads.length < (O.heads || 0) && i > 120) {
          // (a headwall, climbed by the hands: its face is held, where the rest of the hill may be blank)
          heads.push(i / 2); y = snapH(y + Math.min(def, 8.5)); since = 0; level(8);
        } else if (def >= 2.4 && since >= 4) {
          // (a step a catch high, or a kick; where the hill has got far ahead, a headwall to climb by the hands)
          y = snapH(y + (def >= 3.4 && r.chance(kickP) ? Math.min(def, 3.75) : Math.min(def, 3)));
          since = 0; level(4 + (O.wander && def < 5 ? 2 * r.int(0, 3) : 0));
        } else if (def < -1) { y = snapH(y + Math.max(def, -3)); since = 0; level(4);
        } else if (ramp && def > 0.5) { y += 0.25; level(1); }
        else level(2);
      }
      // (the head of the cleft comes out within a catch of the ground beyond it: where it has not, the last of its floor is stepped up)
      for (let need = rim[N] - floor[N - 1], j = N - 4; need > 2.5 && j > N - 80; j -= 4, need -= 3) for (let k = j; k < N + 40; k++) floor[k] += 3;
      // (O.wander: away from the pits the cleft is as narrow as three metres and as wide as its full width, never long the same)
      if (O.wander) for (let j = 0; j < N + 40; j++) if (half[j] === HW) half[j] = Math.max(1.5, Math.round((1.5 + (HW - 1.5) * (0.5 + 0.5 * this.M.n2(j / 37 + 7.7, 3.3 + (this.seed % 97))) + 0.6 * this.M.n2(j / 5 + 1.1, 9.9)) * 2) / 2);
      return (this._cl = { ax, sa, c, q0, N, floor, half, pit, led, under, pits, heads, HW });
    }
    cleftG(x, z, out) {
      const L = this.cleftLine(), t = ((L.ax ? z : x) - L.q0) * L.sa, l = Math.abs((L.ax ? x : z) + 0.001 - L.c);
      if (t < 5 || t >= L.N / 2 || l > L.HW + 1) return out;
      const i = Math.floor(t * 2), hw = L.half[i];
      if (l < hw) { const off = L.led[i] < 90 && hw - ((L.ax ? x : z) + 0.001 - L.c) > L.led[i]; if (L.floor[i] < out[0] || hw < L.HW) { out[0] = off ? L.under[i] : L.floor[i]; out[1] = out[2] = 0; out[LAID] = 1; out[BARE] = L.pit[i] && !this.W.cleft.paint ? 0 : 1; out[BLK] = 0; if (off) this._cOff = true; } }
      else if (l < hw + 1 || hw < L.HW) { out[0] = qy(out[0]); out[1] = out[2] = 0; out[LAID] = 1; out[BARE] = 1; }
      return out;
    }
    // (whether (x, z) is at a headwall of the cleft: its face is held all over, as the cliffs round the start are)
    cleftHead(x, z) {
      if (!this.W.cleft || !this.fieldsReady) return false;
      const L = this.cleftLine(), t = ((L.ax ? z : x) - L.q0) * L.sa;
      if (Math.abs((L.ax ? x : z) - L.c) < L.HW + 1) for (const h of L.heads) if (Math.abs(t - h) < 1.5) return true;
      return false;
    }
    easy(x, z) { return this.cleftHead(x, z) ? 1 : super.easy(x, z); }
    // (the pits of the cleft, each where it is in the world: for whoever drives a body over them)
    cleftPits() { const L = this.cleftLine(), P = (t) => (L.ax ? [L.c, L.q0 + L.sa * t] : [L.q0 + L.sa * t, L.c]); const Q = (t, d) => (L.ax ? [L.c + d, L.q0 + L.sa * t] : [L.q0 + L.sa * t, L.c + d]), run = this.W.cleft.taper ? this.W.cleft.slot / 2 - 0.4 : 0; return L.pits.map((p) => ({ from: P(p.t0), to: P(p.t1), line: Q(p.t0, run), y: p.y, deep: p.deep, len: p.t1 - p.t0, dir: L.ax ? [0, L.sa] : [L.sa, 0] })); }
    route() { return this.W.cleft ? this._route || (this._route = [[this.start.x, this.start.z], [this.summit.x, this.summit.z]]) : super.route(); }
    // (the same without the Vents' fins; _fk: the field it is in)
    fieldG(x, z, out) {
      out = super.heightG(x, z, out);
      this._fk = null;
      if (!this.fields || out[5] < 4) return out;
      const U = out[4], kind = (this._fk = this.fieldAt(x, z, U));
      if (!kind) return out;
      out[LAID] = 2;
      if (kind === 'pillars') {
        // (d0, dA copied: benchAt's array is scratch, and a column made for the first time below asks it again)
        const d = this.benchAt(x, z, out), d0 = d[0], dA = d[1];
        if (d0 < PNEAR || dA < PNEAR_FOOT) return out;
        const P = this.mesaOver(x, z) || this.fellLand.columnOver(x, z);
        if (P && P.strip) return out;
        if (P) { out[0] = P.top; out[1] = out[2] = 0; out[BARE] = P.bare; }
        // (a cleft's floor is under the boulders strewn on the bench: one lying in it would raise it within a kick of
        // the bench)
        else {
          // (W.causeway: the clefts K.deep[0] deep for K.shallow metres past the strip at the bottom of the bench (on the
          // first of the stretch's benches, and K.shallow[1] on the others), then eased over K.ramp metres to K.deep[1]; no
          // sink before the next cliff)
          const K = this.W.causeway;
          let D;
          if (K) {
            const first = this.tierOf(Math.floor(U) - 0.5) !== this.tierOf(U), a0 = PLIP + 2.5 + K.shallow[first ? 0 : 1];
            // (and deep before the cliff at the top of the bench too, from 3 m short of the strip at its foot, so that a short
            // bench, all within the shallow zone, is not walked over by its clefts)
            const a1 = PFOOT + 2.5 + 3;
            D = lerp(K.deep[0], K.deep[1], Math.max(smoothstep(a0, a0 + K.ramp, d0), smoothstep(a1 + K.ramp, a1, dA)));
          } else D = (this.W.colDeep || PDEEP) + PSINK * (1 - smoothstep(PFOOT + 4.5, PFOOT + 7.5, dA));
          out[0] = (out[BLK] || K ? this.bed(x, z)[0] : out[0]) - D;
          // (K.rubble: pieces of fallen column on the floor, at most that high: not a way out of a deep cleft)
          if (K && K.rubble) out[0] += this.causewayRubble(x, z, K.rubble);
        }
        out[LAID] = 1;
      } else {
        // (by the distances measured down and up the bench: the band coordinate alone is no measure of metres)
        if (this.W.ventsGrid) return this.gridVents(x, z, out);
        const f = U - Math.floor(U);
        const VL = this.W.vlip;
        if (f / out[6] < VL && (1 - f) / out[6] < VL) return out;
        const d = this.benchAt(x, z, out), u = d[0] - VL;
        if (u < 0) return out;
        // (W.tbWideBy: by tier, how much wider its fissures are than the rest)
        const w = this.ventWidth(x, z) + ((this.W.tbWideBy && this.W.tbWideBy[this.tierOf(U)]) || 0), per = this.W.dykePer, k = Math.floor(u / per), a = u - k * per;
        // (W.tbSkip: that share of a tier's fissures are not there at all, so they are not evenly spaced)
        if (this.W.tbSkip && PA.hash01(PA.hashInt(k * 31 + 7, this.tierOf(U) * 17 + 3), this.seed + 0x7b5) < this.W.tbSkip) return out;
        // (W.tbGaps: the fissures are not whole rings but arcs that start and stop, each ring its own; whole within forty-five
        // metres of the way up, so it is still crossed and not walked round)
        // (W.tbWholeBy: by tier, how far off the way its fissures stay whole, [from, to] metres, where not 45 to 80: a tier
        // whose crossing must not be walked round keeps them whole all the way)
        const WB = this.W.tbWholeBy && this.W.tbWholeBy[this.tierOf(U)];
        if (this.W.tbGaps !== null && this.fieldsReady && this.M.n2(x / 55 + k * 13.7 + 3.1, z / 55 - k * 7.3) - (1 - smoothstep(WB ? WB[0] : 45, WB ? WB[1] : 80, this.offRoute(x, z))) > this.W.tbGaps) return out;
        const ux = out[UDIR], uz = out[UDIR + 1], g2 = this._fg || (this._fg = new Float64Array(this._g.length));
        // (the fissure k is cut only where there is room for it and a ledge VFOOT wide past it, before the riser
        // above: judged at its near side, so that where the bench narrows it ends square, all its width at once)
        if (a < w + VRAMP) {
          const sx = x - ux * a, sz = z - uz * a;
          if (this.benchAt(sx, sz, super.heightG(sx, sz, g2))[1] < w + VFOOT) return out;
        }
        // (the ground at the near side of the fissure k, back down the bench)
        const near = () => super.heightG(x - ux * (a + 0.5), z - uz * (a + 0.5), g2)[0];
        if (a < w) {
          // in the fissure: its floor VDEEP under the near side
          // (W.tbDeepBy: how deep the fissures of each tier are, where not VDEEP)
          const tr = this.tierOf(U), nh = near();
          let fl = nh - ((this.W.tbDeepBy && this.W.tbDeepBy[tr]) || VDEEP);
          // (W.tbFarLipBy, by tier: the floor is let down wherever the far side lies low, so that its lip stands that far
          // over the floor all along: out of a kick's reach from the pit)
          const FL = this.W.tbFarLipBy && this.W.tbFarLipBy[tr];
          // (never more than two and a half metres under the fissure's own floor: where the far side falls right away, it is no lip)
          if (FL) fl = Math.max(fl - 2.5, Math.min(fl, super.heightG(x + ux * (w - a + 0.5), z + uz * (w - a + 0.5), g2)[0] - FL));
          // (W.fissRough: what heightG needs to break the fissure up, kept for it)
          if (this.W.fissRough) { const F = this._fz || (this._fz = new Float64Array(6)); F[0] = 1; F[1] = a; F[2] = w; F[3] = fl; F[4] = nh; F[5] = k; }
          out[0] = fl; out[1] = out[2] = 0; out[LAID] = 1;
          return out;
        }
        // On the rib past it: where the bench is steep, the rib's near end is let down so that the far side of the
        // fissure is no more than a metre and a half over the near; the rib climbs back up to the hill over VRAMP.
        const r0 = a - w;
        if (r0 >= VRAMP) return out;
        const nr = near(), nf = super.heightG(x - ux * r0, z - uz * r0, g2)[0], dn = Math.max(0, nf - nr - 1.5), q = r0 / VRAMP;
        if (dn > 0) {
          out[0] -= dn * (1 - q * q * (3 - 2 * q));
          const ds = (dn * 6 * q * (1 - q)) / VRAMP;
          out[1] += ds * ux; out[2] += ds * uz;
        }
      }
      return out;
    }
    // (W.ventsGrid: the fissures laid by plain distance along the way of the grid nearest the climb, not by the bench:
    // on a level bench the distance up the bench is no measure at all, and the fissures came out broken. Each runs
    // straight across the climb, wandering a little, whole from side to side of the field, through the risers too.)
    ventAxis() { if (!this._va) { const st = this._start0 || this.start, dx = this.summit.x - st.x, dz = this.summit.z - st.z; this._va = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)]; } return this._va; }
    ventU(x, z) { const A = this.ventAxis(), st = this._start0 || this.start; return (x - st.x) * A[0] + (z - st.z) * A[1] + 4 * this.M.n2(x / 70 + 3.3, z / 70 - 1.1); }
    gridVents(x, z, out) {
      const A = this.ventAxis(), per = this.W.dykePer, w = this.ventWidth(x, z), u = this.ventU(x, z), a = u - Math.floor(u / per) * per;
      const g2 = this._fg || (this._fg = new Float64Array(this._g.length));
      const near = () => super.heightG(x - A[0] * (a + 0.5), z - A[1] * (a + 0.5), g2)[0];
      if (a < w) { out[0] = near() - VDEEP; out[1] = out[2] = 0; out[LAID] = 1; return out; }
      const r0 = a - w;
      if (r0 >= VRAMP) return out;
      const nr = near(), nf = super.heightG(x - A[0] * r0, z - A[1] * r0, g2)[0], dn = Math.max(0, nf - nr - 1.5), q = r0 / VRAMP;
      if (dn > 0) { out[0] -= dn * (1 - q * q * (3 - 2 * q)); const ds = (dn * 6 * q * (1 - q)) / VRAMP; out[1] += ds * A[0]; out[2] += ds * A[1]; }
      return out;
    }
    // How far (x, z) is from the lip of the riser below, down the bench, and from the foot of the riser above, up it,
    // in metres along the way the bands rise: [down, up]. Worked out on a grid BG apart (kept) and eased between, but
    // where a corner of the grid lies in another band, at (x, z) itself. o: heightG at (x, z).
    benchAt(x, z, o) {
      const n = Math.floor(o[4]), i = Math.floor(x / BG), j = Math.floor(z / BG), fx = x / BG - i, fz = z / BG - j;
      const a = this.benchNode(i, j), b = this.benchNode(i + 1, j), c = this.benchNode(i, j + 1), d = this.benchNode(i + 1, j + 1);
      const r = this._bd || (this._bd = [0, 0]);
      if (a[2] !== n || b[2] !== n || c[2] !== n || d[2] !== n) { const q = this.bench(x, z); r[0] = q[0]; r[1] = q[1]; return r; }
      for (let k = 0; k < 2; k++) r[k] = lerp(lerp(a[k], b[k], fx), lerp(c[k], d[k], fx), fz);
      return r;
    }
    benchNode(i, j) {
      const M = this._bn || (this._bn = new Map()), key = PA.cellKey(i, j);
      let v = M.get(key);
      if (!v) { if (M.size > 200000) M.clear(); v = this.bench(i * BG, j * BG); M.set(key, v); }
      return v;
    }
    // (stepping down the bench, and up it, in BS equal steps of the band coordinate, each as many metres as that step
    // is at the rate the bands rise where it starts)
    bench(x, z) {
      const g = this._bg || (this._bg = new Float64Array(this._g.length));
      super.heightG(x, z, g);
      const n = Math.floor(g[4]), f = g[4] - n, out = [0, 0, n];
      for (let s = 0; s < 2; s++) {
        const df = (s ? 1 - f : f) / BS, sg = s ? 1 : -1;
        let px = x, pz = z;
        for (let k = 0; k < BS; k++) {
          // (each step taken from its middle: half a step at the rate where it starts, then the whole at the middle's)
          super.heightG(px, pz, g);
          const h = df / 2 / Math.max(g[6], 1e-3);
          super.heightG(px + sg * g[UDIR] * h, pz + sg * g[UDIR + 1] * h, g);
          const m = df / Math.max(g[6], 1e-3);
          out[s] += m; px += sg * g[UDIR] * m; pz += sg * g[UDIR + 1] * m;
        }
      }
      return out;
    }
    // The Vents' ways over their fissures, one to a cell of a grid XG across at most, where a fissure passes through
    // the cell near enough along a way of the grid: two fins of rock standing up out of it, FD apart across the way,
    // the face of each toward the other sheer and straight. The first stands out four metres from the near side
    // (from six metres back on the rib before it); the second from a metre past that to two and a half beyond the far
    // side. The fissure is too wide to jump, or to cross by running along the first alone: a body runs along the
    // first, leaps off it toward the second, and runs along that to the far side. (Their tops are out of reach, four
    // metres up or more, worn uneven, the first sheer at its end on the rib too, so that none climbs onto it to leap
    // from its top; the far side of each is ragged, and the second sinks into the far side at its outer end.)
    // whether (x, z) lies in the ground of any crossing, or within m of it
    inCrossing(x, z, m) {
      const i0 = Math.floor(x / XG), j0 = Math.floor(z / XG);
      for (let j = j0 - 2; j <= j0 + 2; j++) for (let i = i0 - 2; i <= i0 + 2; i++) {
        const C = this.crossing(i, j);
        if (C && x >= C.box.x0 - m && x <= C.box.x1 + m && z >= C.box.z0 - m && z <= C.box.z1 + m) return true;
      }
      return false;
    }
    // W.fissRough: a column of a fissure's floor (a from its near wall, the fissure w wide, its floor fl, its near side
    // nh, the k-th up its bench), raised so that the fissure reads as rock that has split: the near lip broken in by
    // up to a metre, the near wall stepping down in two ragged ledges (each a catch over the last: a body that falls
    // gets back up to where it ran from), fallen rock piled against the foot of the far wall (never more than a
    // metre and a quarter: the far lip stays out of reach from it), and blocks lying about the floor. The far wall
    // itself is left sheer: nothing here makes a way up it.
    fissRough(x, z, out, a, w, fl, nh, k) {
      const N = this.M, ux = out[UDIR], uz = out[UDIR + 1], t = z * ux - x * uz, o = k * 17.3;
      const q5 = (v) => Math.round(v * 2) / 2, q4 = (v) => Math.round(v * 4) / 4;
      const e1 = q5(Math.max(0, 1.1 * N.n2(t / 3.1 + o, 0.7)));
      const s1 = e1 + 0.5 + q5(0.9 * Math.abs(N.n2(t / 5.3 + 9.1, o)));
      const s2 = s1 + 0.5 + q5(0.9 * Math.abs(N.n2(t / 4.7 - 3.3, o + 5)));
      const db = w - a;
      let h = fl;
      // (the far wall stands in buttresses half a metre or a metre proud of its line, here and there, each as high as
      // the far side itself and as sheer: its face is broken up and no way is made up it)
      const bt = q5(Math.max(0, 1.5 * N.n2(t / 2.7 + 6.6, o + 4) - 0.25));
      if (bt > 0 && db < Math.min(bt, 1)) {
        const g3 = this._fzg || (this._fzg = new Float64Array(this._g.length)), fk = this._fk;
        const far = this.fieldG(x + ux * (db + 0.5), z + uz * (db + 0.5), g3)[0];
        this._fk = fk;
        if (far > fl + 2) { out[0] = far; return out; }
      }
      if (a < e1) h = nh;
      else if (a < s1) h = nh - 1.5 - q4(0.5 * Math.abs(N.n2(t / 2.3, o + 1.7)));
      else if (a < s2) h = nh - 3.5 - q4(0.5 * Math.abs(N.n2(t / 2.9, o + 8.3)));
      else if (db < 0.5 + q5(Math.max(0, N.n2(t / 3.7 + 4.4, o - 2)))) h = fl + 0.5 + q4(0.75 * Math.abs(N.n2(t / 1.9, o + 3.1)));
      else {
        const bi = Math.floor(x / 1.5), bj = Math.floor(z / 1.5), hh = PA.hashInt(PA.hashInt(bi * 7 + 1, bj * 13 - 5), this.seed + 0xf155);
        if (PA.hash01(hh, 1) < 0.22) {
          const fx = x / 1.5 - bi, fz = z / 1.5 - bj;
          // (a block is a metre across at the least, and squat: nothing pointed)
          if (fx < 0.67 + 0.33 * Math.round(PA.hash01(hh, 2)) && fz < 0.67 + 0.33 * Math.round(PA.hash01(hh, 3))) h = fl + 0.5 + q4(0.5 * PA.hash01(hh, 4));
        }
      }
      if (h > fl) out[0] = Math.min(h, nh);
      return out;
    }
    fins(x, z, out) {
      const i0 = Math.floor(x / XG), j0 = Math.floor(z / XG);
      for (let j = j0 - 2; j <= j0 + 2; j++) for (let i = i0 - 2; i <= i0 + 2; i++) {
        const C = this.crossing(i, j);
        if (C && x >= C.box.x0 && x <= C.box.x1 && z >= C.box.z0 && z <= C.box.z1) this.finOne(C, x, z, out);
      }
      return out;
    }
    finOne(C, x, z, out) {
      const q = C.ax ? z * C.sa : x * C.sa, p = (C.ax ? x : z) * C.sg, qn = q - C.qN;
      // (here the fissure is cut square across the way, XW beyond the face of either fin: its near side straight,
      // filled up where the fissure reaches past it; and its far side, as far as the second fin goes, a metre over
      // the near, then stairs up a metre to each metre to meet the rib: cut down into it, or filled up, and all of it
      // laid exactly, so that no face of the riser above leans out over where the second run comes down)
      // (and the run up to the near side between the fins, from six metres back, cleared of boulders)
      if (q < C.qN && qn >= -4 - FE && p >= C.pA && p < C.pA + FD) {
        const g = this._fo || (this._fo = new Float64Array(this._g.length)), was = this._inBlk, fk = this._fk;
        this._inBlk = true; this.fieldG(x, z, g); this._inBlk = was; this._fk = fk;
        if (out[0] > g[0] + 0.25) { out.set(g); out[LAID] = 1; }
      }
      if (qn >= -3 && q < C.qF + 7 && p >= C.pA - XW && p < C.pA + FD + XW) {
        if (q < C.qN) { if (out[0] < C.rim - 2) { out[0] = qy(C.rim); out[1] = out[2] = 0; out[LAID] = 1; } }
        else if (q < C.qF) {
          // (the ledge along the one wall: a body on it is within reach of the wall, and its end is where the run begins)
          // (W.dykeTaper: the shelf does not end in a square lip but pinches out along the wall over that many metres, a
          // metre and a half wide to half a metre and then nothing, the pit opening beside the body first: the way goes on
          // along the wall; and the far landing grows out of the wall the same way)
          // (by the tier, where the sheet says: W.tbTaperBy and W.tbTongueBy, the taper and the far tongue of each tier's
          // crossings; W.tbPierBy [from, long]: a pier of the dyke's rock standing in the pit beside the wall, that far past
          // the near side and that long: a run, a landing, and a run again)
          const BY = (k, d) => { const a = this.W[k]; return a && a[C.tier] ? a[C.tier] : d; };
          const TP = BY('tbTaperBy', this.W.dykeTaper), TG = BY('tbTongueBy', this.W.dykeTongue), PR = BY('tbPierBy', null);
          const on = C.single && p >= C.pA && (TP ? qn < TP && p < C.pA + Math.ceil(3 * (1 - qn / TP)) / 2 : qn < TONGUE && p < C.pA + TONGUE_W + this.W.tbShelfWide);
          // (W.dykeTongue: the far landing stands that far out over the pit toward the eye, of the dyke's own rock at the
          // landing's level, and is cut level into the far side behind: the same dark floor is seen to go on past the hole)
          const far = C.single && p >= C.pA && ((TG && q >= C.qF - TG && p < C.pA + (BY('tbLandBy', 0) ? TONGUE_W : TP ? (q < C.qF - TG / 2 ? 0.5 : 1) : this.W.dykeLand || TONGUE_W)) || (PR && qn >= PR[0] && qn < PR[0] + PR[1] && p < C.pA + 1));
          out[0] = on ? C.shelf : far ? C.land : C.floor; out[1] = out[2] = 0; out[LAID] = 1;
          // (W.dykeStep: a way back up: against the pit's near wall, clear of the run's own line, two steps, each a catch: from
          // the floor, from the first, and from the second onto the ground the run began on)
          if (this.W.dykeStep && !on && !far && C.rim - C.floor > 4 && qn < 3) {
            const p0 = C.pA + (C.single ? 2.5 : FD + 1), top = C.rim - 2.25;
            if (p >= p0 && p < p0 + 2.5) out[0] = qy(qn < 1.5 ? top : C.floor + (top - C.floor) / 2);
          }
          // (one wall: the fissure's floor there is bare rock, so it reads as a drop and not as a lawn)
          // (W.dykePitDark: the floor of the pit of the dyke's dark rock too: a hole, not a pale yard to drop into)
          if (C.single && (on || far || this.W.dykePitDark)) out[BARE] = DYKE;
          else if (C.single && !this.W.dykePitTurf) out[BARE] = 1;
        }
        else if (C.single) {
          // (one wall: a landing three metres deep beside it and no more; the far side beyond is as it lies)
          if (p >= C.pA && p < C.pA + (this.W.dykeLand || TONGUE_W) && q < C.qF + WALL_BACK) { out[0] = this.W.dykeTongue && q < C.qF + 4 ? C.land : Math.max(out[0], C.land); out[1] = out[2] = 0; out[LAID] = 1; out[BARE] = DYKE; }
        } else {
          const st = C.land + Math.max(0, Math.ceil((q - C.qF - 2.5) * 2) / 2);
          out[0] = qy(out[0] > st || out[0] < C.land - 2 ? st : out[0]); out[1] = out[2] = 0; out[LAID] = 1;
        }
      }
      // (one wall: the foot of it bare rock a body wide, from where the wall begins to the ledge's end: the line to run)
      // (and that line a shelf of the wall's own rock, level, SHELF over the near side: a body on it sees down into the
      // fissure and across to the landing, and is within reach of the wall)
      // (W.tbShelfWide: the shelf that much wider, so what the face of its side step is roughened into stands clear of the line a body runs)
      if (C.single && qn >= -WALL_BACK && qn < (this.W.dykeTaper ? 0 : TONGUE) && p >= C.pA && p < C.pA + (this.W.dykeTaper ? 1.5 : TONGUE_W + this.W.tbShelfWide)) { if (!this.W.dykeShelf || qn >= -6) out[0] = Math.max(out[0], C.shelf); out[1] = out[2] = 0; out[LAID] = 1; out[BARE] = DYKE; }
      // (W.dykeVein: a pale vein, of the rock named, along the foot of the wall on the shelf and on again on the landing: a
      // line for the eye to follow over the gap)
      if (C.single && this.W.dykeVein && out[BARE] === DYKE && p >= C.pA && p < C.pA + (this.W.dykeVeinWide || 0.5) && qn >= -WALL_BACK && q < C.qF + WALL_BACK && out[0] > C.floor + 1) out[BARE] = VEIN;
      // (W.tbLandBy over nought, a landing raised above the shelf, the run ending in a catch: beside that landing the
      // dyke's face stands half a metre back, at the landing's level. A body pulled up onto the landing is set down as near
      // the wall as it ran, which is a hair nearer than it can stand, and could not take a step: so no wall there.)
      const LB = (C.single && this.W.tbLandBy && this.W.tbLandBy[C.tier]) || 0;
      if (LB > 0 && p < C.pA && p >= C.pA - 0.5 && q >= C.qF - ((this.W.tbTongueBy && this.W.tbTongueBy[C.tier]) || this.W.dykeTongue) - 0.5 && q < C.qF + WALL_BACK) { out[0] = C.land; out[1] = out[2] = 0; out[LAID] = 1; out[BARE] = DYKE; return out; }
      const y = this.finAt(C, q, p);
      if (y > -1e8) { out[0] = Math.max(out[0], y); out[1] = out[2] = 0; out[LAID] = 1; if (C.single || this.W.dykeFins) out[BARE] = DYKE; }
      return out;
    }
    // the top of a fin of the crossing C at (q along it, p across it toward the second fin), or -1e9 where none stands
    finAt(C, q, p) {
      const N = this.M, wb = (v, k) => 0.5 + 0.5 * N.n2(v / 1.7 + C.ph, k * 7.3 + C.ph);
      const qn = q - C.qN, qf = q - C.qF;
      // (a world whose crossings are of one wall, W.crossing 'single': a dyke standing from six metres back on the near
      // side to three and a half past the far side, its face at pA straight and sheer the whole way, the bench beside it
      // whole on either side of the fissure: a body running along its foot runs on along it over the fissure)
      if (C.single) {
        // (W.tbTail: how far the dyke stands on past the far side, where not WALL_BACK: short enough not to reach the shelf of the next crossing up the way)
        if (qn >= -WALL_BACK && qf < (this.W.tbTail || WALL_BACK) && p <= C.pA && p > C.pA - (1.5 + snapH(0.5 * wb(q, 1)))) return qy(C.shelf + 3.75 + 0.5 * wb(q, 2));
        return -1e9;
      }
      // (W.bluntFins: each fin half a metre thicker at the back, so nowhere one column across: its top is no pointed
      // ridge. The faces a body runs along are where they were, and so is the leap between them.)
      const FT = this.W.bluntFins ? 0.5 : 0;
      // the first: its face at pA, standing back from it
      if (qn >= -4 - FE && qn < 4 && p <= C.pA && p > C.pA - (0.75 + FT + snapH(0.75 * wb(q, 1)))) {
        return qy(C.rim + 3.5 + wb(q, 2));
      }
      // the second: its face at pA + FD, standing out beyond it
      const pB = C.pA + FD;
      if (qn >= 5 && qf < 2.5 + FE && p >= pB && p < pB + 0.75 + FT + snapH(0.75 * wb(q, 3))) {
        const hi = Math.max(C.rim, C.far);
        return qy(qf > 2.5 ? hi + 0.5 + (3 * (2.5 + FE - qf)) / FE : hi + 3.5 + wb(q, 4));
      }
      return -1e9;
    }
    // the crossing of the cell (i, j) of the grid, or null: kept. One is dropped where a neighbour's that comes first
    // (by a hash of the cells) and is kept itself stands within XS of it, or squares the ground of its run up, fissure
    // or landing (or within a metre of those). (The stairs up from one landing may run on under the next
    // crossing's run up. A crossing may stand most of a cell off its own, moved to a fissure; hence three cells round.)
    crossing(i, j) {
      const M = this._xc || (this._xc = new Map()), key = PA.cellKey(i, j);
      let C = M.get(key);
      if (C !== undefined) return C;
      C = this.crossingRaw(i, j);
      // (W.crossNear: how far off the way every crossing stands, where not forty-five metres: the fastest way wanders, and a
      // body that misses should find another crossing near)
      // (W.tbDykes: the share of the crossings more than forty-five metres off the way that stand: fewer than all, so the dykes are not in rows)
      if (C && !C.way && this.W.tbDykes < 1 && this.offRoute(C.x, C.z) > (this.W.crossNear || 45) && PA.hash01(PA.hashInt(i * 7 + 3, j * 13 - 5), this.seed + 0x7bd) > this.W.tbDykes) C = null;
      if (C) {
        // (those where the way goes over come first)
        const pr = (a, b, O) => (O.way ? 2 ** 32 : 0) + PA.hashInt(PA.hashInt(a + 17, b - 31), this.seed + 0x5e5);
        const c = C.core;
        for (let b = -3; b <= 3 && C; b++) for (let a = -3; a <= 3 && C; a++) {
          if (!a && !b) continue;
          const O = this.crossingRaw(i + a, j + b);
          if (!O || pr(i + a, j + b, O) < pr(i, j, C) || (C.line && O.line === C.line)) continue;
          const o = O.core, near = o.x0 < c.x1 + 1 && c.x0 < o.x1 + 1 && o.z0 < c.z1 + 1 && c.z0 < o.z1 + 1;
          if ((near || Math.hypot(O.x - C.x, O.z - C.z) < XS) && this.crossing(i + a, j + b)) C = null;
        }
      }
      M.set(key, C);
      return C;
    }
    crossingRaw(i, j) {
      const M = this._xr || (this._xr = new Map()), key = PA.cellKey(i, j);
      let C = M.get(key);
      if (C !== undefined) return C;
      M.set(key, (C = this.makeCrossing(i, j)));
      return C;
    }
    // (a few places in the cell are tried, the first that will take one kept; first, where the way the waymarks set out
    // goes over a fissure in the cell, there or a few steps along the fissure either side)
    // (the fissures of the way that take the second turn: each that lies within twenty metres of the one before it on the
    // way, unless that one took it)
    waySeconds() {
      if (this._ws) return this._ws;
      const out = [];
      let prev = null, prevSecond = false;
      for (const P of this.wayOver()) {
        const second = prev !== null && !prevSecond && Math.hypot(P.x - prev.x, P.z - prev.z) < 20;
        if (second) out.push(P);
        prev = P; prevSecond = second;
      }
      return (this._ws = out);
    }
    makeCrossing(i, j) {
      const h = PA.hashInt(PA.hashInt(i - 7703, j + 1201), this.seed + 0x7e7), u = (n) => PA.hash01(h, n);
      const sec = this.W.crossSecond ? this.waySeconds() : null;
      for (const P of this.wayOver()) {
        if (Math.floor(P.x / XG) !== i || Math.floor(P.z / XG) !== j) continue;
        if (sec && sec.includes(P)) continue;
        // (W.dykeLine: the dyke of the bench's line first, its face where the others of the bench have theirs)
        if (P.line) { const C = this.crossingAt(P.x, P.z, P.sg, 0.7); if (C) { C.ph = u(4) * 100; C.i = i; C.j = j; C.way = true; C.line = P.line; return C; } }
        for (const m of [0, 3, -3, 6, -6, 9, -9, 12, -12]) for (const sg of [1, -1]) {
          const C = this.crossingAt(P.x - P.uz * m, P.z + P.ux * m, sg, 0.7);
          if (C) { C.ph = u(4) * 100; C.i = i; C.j = j; C.way = true; return C; }
        }
      }
      // (W.crossSecond: a crossing squares its run-up and its landing, which reach the next fissure's where fissures lie
      // under twenty metres apart, and only one of two on a line is kept. So along the way the fissures take turns: one has
      // its crossing on the line, the next has it in the cell beside, twelve to twenty-four metres along the fissure.)
      if (this.W.crossSecond) {
        for (const P of this.waySeconds()) {
          const pi = Math.floor(P.x / XG), pj = Math.floor(P.z / XG);
          if (Math.abs(pi - i) + Math.abs(pj - j) !== 1) continue;
          for (const m of [12, -12, 15, -15, 18, -18, 21, -21, 24, -24]) for (const sg of [1, -1]) {
            const C = this.crossingAt(P.x - P.uz * m, P.z + P.ux * m, sg, 0.7);
            if (C && Math.floor(C.x / XG) === i && Math.floor(C.z / XG) === j) { C.ph = u(4) * 100; C.i = i; C.j = j; C.way = true; return C; }
          }
        }
      }
      // (W.crossTries: how many places in a cell off the way are tried, where not three: with more, nearly every cell a
      // fissure passes through has its crossing, one about every twenty metres along it, so a miss is never a long walk)
      for (let c = 0; c < (this.W.crossTries || 3); c++) {
        const C = this.crossingAt((i + 0.15 + 0.7 * u(10 + 2 * c)) * XG, (j + 0.15 + 0.7 * u(11 + 2 * c)) * XG, u(3) < 0.5 ? 1 : -1);
        if (C) { C.ph = u(4) * 100; C.i = i; C.j = j; return C; }
      }
      return null;
    }
    // where the way the waymarks set out goes over a fissure of the Vents: the middle of each stretch of it in one,
    // with the way up the bench there
    wayOver() {
      if (this._wo) return this._wo;
      const out = (this._wo = []), g = new Float64Array(this._g.length);
      const rt = this.route();
      let run = null;
      for (let i = 0; i + 1 < rt.length; i++) {
        const [ax, az] = rt[i], [bx, bz] = rt[i + 1], L = Math.hypot(bx - ax, bz - az);
        for (let d = 0; d <= L; d += 1) {
          const x = ax + ((bx - ax) * d) / L, z = az + ((bz - az) * d) / L;
          this.fieldG(x, z, g);
          const inF = this._fk === 'vents' && g[LAID] === 1;
          if (inF && !run) run = [x, z, x, z];
          else if (inF) { run[2] = x; run[3] = z; }
          else if (run) { const cx = (run[0] + run[2]) / 2, cz = (run[1] + run[3]) / 2, GA = this.W.ventsGrid ? this.ventAxis() : null; this.fieldG(cx, cz, g); out.push({ x: cx, z: cz, ux: GA ? GA[0] : g[UDIR], uz: GA ? GA[1] : g[UDIR + 1], n: Math.floor(g[4]) }); run = null; }
        }
      }
      // (W.dykeLine: the fissures of one bench are crossed on one line of the grid, so that one dyke stands across the
      // whole bench: each run of fissures of a bench the way goes over, taken up the same way of the grid, is moved
      // along its fissure onto the line through the middle one)
      if (this.W.dykeLine) for (let a = 0, b; a < out.length; a = b) {
        const ax = (P) => (Math.abs(P.uz) > Math.abs(P.ux) ? 1 : 0), A = out[a], k = ax(A);
        for (b = a + 1; b < out.length && out[b].n === A.n && ax(out[b]) === k; b++);
        const M = out[(a + b - 1) >> 1], at = Math.round(k ? M.x : M.z), sg = PA.hash01(this.seed, 0x1d + A.n) < 0.5 ? 1 : -1;
        for (let q = a; q < b; q++) { const P = out[q]; if (k) P.x = at; else P.z = at; P.sg = sg; P.line = A.n + ':' + k + ':' + at; }
      }
      return out;
    }
    crossingAt(x, z, sg, cos) {
      const g = this._xg || (this._xg = new Float64Array(this._g.length));
      const why = PA.crossWhy ? (k) => { PA.crossWhy[k] = (PA.crossWhy[k] || 0) + 1; return null; } : () => null;
      this.fieldG(x, z, g);
      if (this._fk !== 'vents' || g[5] < 4) return null;
      // to the middle of the nearest fissure, up or down the bench
      const d = this.benchAt(x, z, g), w = this.ventWidth(x, z) + ((this.W.tbWideBy && this.W.tbWideBy[this.tierOf(g[4])]) || 0), per = this.W.dykePer, VL = this.W.vlip, k = Math.max(0, Math.round((d[0] - VL - w / 2) / per));
      // (W.ventsGrid: by the grid's measure, along its way)
      const GA = this.W.ventsGrid ? this.ventAxis() : null, gu = GA ? this.ventU(x, z) : 0;
      const off = GA ? Math.round((gu - w / 2) / per) * per + w / 2 - gu : VL + k * per + w / 2 - d[0];
      if (Math.abs(off) > per) return why('off');
      x += (GA ? GA[0] : g[UDIR]) * off; z += (GA ? GA[1] : g[UDIR + 1]) * off;
      this.fieldG(x, z, g);
      if (this._fk !== 'vents' || g[LAID] !== 1) return why('none');
      // along the way of the grid nearest the way up the bench
      const ux = GA ? GA[0] : g[UDIR], uz = GA ? GA[1] : g[UDIR + 1], ax = Math.abs(uz) > Math.abs(ux) ? 1 : 0, sa = Math.sign(ax ? uz : ux);
      if (Math.max(Math.abs(ux), Math.abs(uz)) < (cos || 0.8)) return why('skew');
      x = Math.round(x * 2) / 2; z = Math.round(z * 2) / 2;
      const at = (s, t) => (ax ? [x + t * sg, z + s * sa] : [x + s * sa, z + t * sg]);
      const H = (s, t) => { const [px, pz] = at(s, t); return this.fieldG(px, pz, g)[0]; };
      // its walls, where the ground steps three metres or more within a cell, along the middle of the way between the fins
      let sN = null, sF = null;
      for (let s = 0; s > -12 && sN === null; s -= 0.5) if (H(s - 0.25, 0) - H(s + 0.25, 0) > 3) sN = s;
      for (let s = 0; s < 12 && sF === null; s += 0.5) if (H(s + 0.25, 0) - H(s - 0.25, 0) > 3) sF = s;
      if (sN === null || sF === null) return why('walls');
      // (where the crossing is of one wall, a ledge TONGUE long stands out from the near side along the wall and the far
      // side is set W.gap from its end, brought in or cut back; the landing is a little under the near side, with no
      // jump off the wall to lift a body)
      // (W.tbGapBy: the gap of each tier's crossings, where not W.gap)
      // (W.dykeFirst: the first that many fissures up every bench of a tier are crossed by one wall, whatever the tier's kind,
      // and so are all of every bench but its topmost: the one-wall run is met, and has to be made, before the two-wall
      // crossing is, whichever way a body comes)
      const tierC = this.tierOf(g[4]), b0 = tierC > 0 ? this.zoneBand[tierC - 1] + 1 : 0, nb = tierC < this.zoneBand.length ? this.zoneBand[tierC] - b0 + 1 : 1;
      const lowest = this.W.dykeFirst > 0 && (k < this.W.dykeFirst || Math.floor(g[4]) < b0 + nb - 1);
      const single = this.crossKind(g[4]) === 'single' || lowest, wide = sF - sN, gapT = (this.W.tbGapBy && this.W.tbGapBy[tierC]) || this.W.gap;
      // (W.dykeWideMax: how wide a fissure a one-wall crossing may be laid over, where wider than the two-wall crossing's twelve and a half metres)
      if (wide < (single ? 5.5 : 7) || wide > ((single && this.W.dykeWideMax) || 12.5)) return why('width');
      // (W.crossFit: where the fissure is narrower than the tongue and the gap asked, the crossing is fitted to the fissure
      // and not the fissure to the crossing: its far side stays where it lies, so nothing beyond it is cut back; but none
      // where the clear gap would be under four and a half metres, which a plain jump might clear)
      // (but only where the clear gap that leaves, from where the shelf pinches out to the landing's tongue, is more than
      // a plain jump clears; else the far side is brought in or cut back to the gap asked, as without the option)
      let fit = false;
      if (single && this.W.crossFit && wide < TONGUE + gapT) {
        const tr = this.tierOf(g[4]), tp = (this.W.tbTaperBy && this.W.tbTaperBy[tr]) || this.W.dykeTaper || TONGUE, tg = (this.W.tbTongueBy && this.W.tbTongueBy[tr]) || this.W.dykeTongue || 0;
        fit = wide - TONGUE >= 4.5 && wide - tp - tg >= 4;
      }
      if (single && !fit) sF = sN + TONGUE + gapT;
      const W = sF - sN, rim = H(sN - 0.75, 0), far = H(sN + wide + 0.75, 0);
      if (far - rim > 4.5 || far - rim < -3) return why('rise');
      // (one wall: the six metres of its run up lie in the field and level with the near side, or no dyke stands here)
      if (single) for (let s = sN - 6; s <= sN - 1; s += 1) { const [px, pz] = at(s, 0), h = this.fieldG(px, pz, g)[0]; if (this._fk !== 'vents' || Math.abs(h - rim) > 1.5) return why('runup'); }
      // and a fin's width either side, the fissure there too, and the ribs either side of it (none where the fissure
      // ends within the way over it), all slid up or down the bench as the fissure runs aslant the grid
      const sk = (ax ? ux : uz) * sg / Math.max(Math.abs(ux), Math.abs(uz)), lo = Math.min(rim, far);
      for (const t of [-FD / 2 - 1, FD / 2 + 1]) {
        const n = sN - t * sk, f = sF - t * sk;
        if (!(H(n + 2.75, t) < lo - 3 && H(f - 2.75, t) < lo - 3)) return why('sides:fissure');
        if (!(H(n - 2.75, t) > rim - 2.5 && H(f + 2.75, t) > lo - 2.5)) return why('sides:rib');
      }
      // (and the fissure going on, out to ten metres either side, six metres wide at the least, square across)
      const c = Math.max(Math.abs(ux), Math.abs(uz));
      for (const t of [-10, -6.5, 6.5 + FD, 10 + FD]) {
        const m = (sN + sF) / 2 - t * sk;
        let run = 0, best = 0;
        for (let s = m - W; s <= m + W; s += 0.5) {
          const [px, pz] = at(s, t);
          this.fieldG(px, pz, g);
          run = this._fk === 'vents' && g[LAID] === 1 ? run + 0.5 : 0;
          best = Math.max(best, run);
        }
        if (best * c < 6) return why('sides:far');
      }
      // and no waymark within three metres of anything it squares
      const qC = (ax ? z : x) * sa, pC = (ax ? x : z) * sg;
      // (all the ground it squares or stands fins on; and of that, its run up, the fissure and the landing)
      const rect = (q0, q1, p0 = -XW, p1 = FD + XW) => {
        const qa = (qC + q0) * sa, qb = (qC + q1) * sa, pa = (pC - 1.5 + p0) * sg, pb = (pC - 1.5 + p1) * sg;
        return ax ? { x0: Math.min(pa, pb), x1: Math.max(pa, pb), z0: Math.min(qa, qb), z1: Math.max(qa, qb) } : { x0: Math.min(qa, qb), x1: Math.max(qa, qb), z0: Math.min(pa, pb), z1: Math.max(pa, pb) };
      };
      const box = rect(sN - (single ? WALL_BACK + 0.5 : 4 + FE), sF + (single ? WALL_BACK + 0.5 : 7)), core = rect(sN - 4 - FE, sF + 2.5);
      const C = { single, x, z, ax, sa, sg, qN: qC + sN, qF: qC + sF, pA: pC - 1.5, W, rim, far, shelf: qy(rim + (this.W.dykeShelf || SHELF)), land: qy(single ? rim + SHELF - 0.75 + ((this.W.tbLandBy && this.W.tbLandBy[tierC]) || 0) : Math.min(far, rim + 1)), tier: tierC, floor: qy(H((sN + sF) / 2, 0)), box, core };
      // (and no waymark on or by ground it changes)
      const g2 = this._xm || (this._xm = new Float64Array(this._g.length));
      const moves = (px, pz) => { const h = this.fieldG(px, pz, g2)[0]; return Math.abs(this.finOne(C, px, pz, g2)[0] - h) > 0.25; };
      for (const m of this.marks) {
        if (m.x < box.x0 - 2 || m.x > box.x1 + 2 || m.z < box.z0 - 2 || m.z > box.z1 + 2) continue;
        for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (moves(m.x + a * 0.75, m.z + b * 0.75)) return why('mark');
      }
      return C;
    }
    // (the crossings the ground in a rectangle could be laid by, worked out one at a time ahead of it, yielding after
    // each: first those of the cells round it whose crossings could reach it (see fins), with the cells those look at
    // to be kept (see crossing), and those the cells they look at look at, a few times over; then which are kept)
    *warmCrossings(x0, z0, x1, z1) {
      if (!this.fieldsReady) return;
      const i0 = Math.floor(x0 / XG) - 2, i1 = Math.floor(x1 / XG) + 2, j0 = Math.floor(z0 / XG) - 2, j1 = Math.floor(z1 / XG) + 2;
      const raw = this._xr || (this._xr = new Map()), kept = this._xc || (this._xc = new Map()), key = PA.cellKey;
      for (let j = j0 - 8; j <= j1 + 8; j++) for (let i = i0 - 8; i <= i1 + 8; i++) if (!raw.has(key(i, j))) { this.crossingRaw(i, j); yield; }
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!kept.has(key(i, j))) { this.crossing(i, j); yield; }
    }
    // the crossings whose middles lie in a rectangle
    crossingsIn(x0, z0, x1, z1) {
      const out = [];
      for (let j = Math.floor(z0 / XG) - 2; j <= Math.floor(z1 / XG) + 2; j++) for (let i = Math.floor(x0 / XG) - 2; i <= Math.floor(x1 / XG) + 2; i++) {
        const C = this.crossing(i, j);
        if (C && C.x >= x0 && C.x <= x1 && C.z >= z0 && C.z <= z1) out.push(C);
      }
      return out;
    }

    // where to say how the crossings in a rectangle are crossed: on the run up beside the first fin
    hintsIn(x0, z0, x1, z1) {
      if (!this.fieldsReady) return [];
      // (and before every pit of a cleft: run on, along the wall)
      const pits = this.W.cleft ? this.cleftPits().map((p) => ({ x: p.from[0] - p.dir[0] * 4, z: p.from[1] - p.dir[1] * 4, y: p.y + 1, r: 3.5, id: 'wallrun' })) : [];
      return this.crossingsIn(x0 - 12, z0 - 12, x1 + 12, z1 + 12).map((C) => {
        const q = C.qN - 3.5, p = C.pA + FD / 2;
        return { x: C.ax ? p * C.sg : q * C.sa, z: C.ax ? q * C.sa : p * C.sg, y: C.rim + 1, r: 3.5, id: C.single ? 'wallrun' : 'walljump' };
      }).concat(pits).filter((h) => h.x >= x0 && h.x < x1 && h.z >= z0 && h.z < z1);
    }

    // W.crag: cliffs that are a climb to be read (null: holds scattered all over, as they were). A face has no pockets.
    // Its whole-hand holds are where a crack meets a bedding plane: a seam a hand deep and crag.wide along the face,
    // at one crack in every few (all but crag.gap of them), one level to every crag.rest metres up from the cliff's
    // foot, and with each a second crag.pair over it, so a body with its hands in the upper has its feet on the lower
    // and gets its breath back fast: one line up has a rest where the next has none. Between them, edges and knobs only along cracks:
    // lines up the face about crag.lines apart that wander, and others that slant across them, each dying out and
    // coming back, more of it dead the harder the cliff (crag.dead); and the edges shallower: crag.tips and crag.half
    // are the shares that take only the fingertips and only half the pads. Each of rest, dead, tips and half is two
    // figures: for a cliff whose foot is at the foot of the mountain, and for one at its top. How hard a cliff is goes
    // by how high its foot stands, not by how tall it is; round the start (easy) every cliff is as at the foot.
    // crag.bare: the stretches (by cliffs below) where no climbing tree stands against a riser (ruins.js).
    cragOn() { return !!this.W.crag; }
    // (the foot of the riser (x, z) is on, and how hard it is, 0 to 1)
    cragFoot(x, z) {
      const o = super.heightG(x, z, this._cf || (this._cf = new Float64Array(this._g.length))), gl = Math.hypot(o[1], o[2]) || 1;
      // (the riser nearest: the one that ends the band below the nearest whole band coordinate; its foot and its
      // height as the bands were drawn, the same for every column of the face, above its lip and below)
      const i = Math.max(0, Math.round(o[4]) - 1), base = this.B0[i] + this.BH[i] * this.BT[i];
      this._crH = this.BH[i] * (1 - this.BT[i]);
      // (W.cliffOffInner, by stretch: on the risers that rise out of such a stretch's bands (not the cliff into it), the options above the
      // machinery's crag (cliffRests, cliffDense, cliffScatter, cliffSure, cliffForms) are off: the Causeway's way is its
      // leap: its cliffs, the one out of it to the Rift among them, stay as hard as they were, so no climb from its floor goes round it)
      const OI = this.W.cliffOffInner;
      this._cliffOff = !!(OI && OI[this.tierOf(i + 0.5)]);
      this._tierBelow = this.tierOf(i + 0.5);
      // (W.crag.top: the share of the summit's height by which a cliff's foot makes it as hard as cliffs get)
      this._ct = clamp(base / (this.summit.y * (this.W.crag.top || 1)), 0, 1) * (1 - this.easy(x, z));
      // (W.summitTor.ct: the tor's face as hard as that; cliffCt: the cliff into the Summit)
      this._sumCliff = !!this.W.summitTor && this.W.summitTor.ct !== undefined && i === this.zoneBand[this.zoneBand.length - 1] && this.zoneBand.length >= this.constructor.TIERS.length - 1;
      if (this._sumCliff) this._ct = Math.min(this._ct, this.W.summitTor.cliffCt);
      if (this.W.summitTor && this.fieldsReady && this.W.summitTor.ct !== undefined) { const A = this.torAt(x, z); if (Math.abs(A[0] - A[1]) < 2) { this._ct = this.W.summitTor.ct; this._torFace = true; this._torLine = A[3] < 7 && Math.abs(A[5] - FD / 2 + 0.25) < 1.25; if (this._torLine) this._ct = Math.min(this._ct, 0.4); } else this._torFace = this._torLine = false; }
      // (and how far along the face it is, as the cracks are counted)
      this._cs = (x * o[2] - z * o[1]) / gl;
      // (and whether it is a riser at all: a face under 3.2 m by its band is cut with no seam or slot, only knobs)
      // (nor is the rock of a field, a fissure's walls or a column's sides: those keep their knobs all over)
      // (that is, field ground more than a few metres from the riser's own line)
      const f = o[4] - Math.floor(o[4]);
      this._cr = this.BH[i] * (1 - this.BT[i]) >= 3.2 && (Math.min(f, 1 - f) / Math.max(1e-3, o[6]) < 2.4 || !this.fieldAt(x, z, o[4]));
      // (and whether the rock of its face can take slots: the tile cuts them only in a band whose own riser is 3.2 m
      // or more, and the face's rock is the band above's; where it cannot, the knobs along a crack are many more)
      this._cn = o[5] < 3.2;
      // (the tor's face is no riser of the bands, so takes no slot: its knobs along a crack are the more)
      if (this._torFace) { this._cr = true; this._cn = true; this._torFace = false; }
      return base;
    }
    // (the crag of the riser cragFoot last found: W.cliffInnerCrag over W.crag on a riser inside a stretch of
    // W.cliffOffInner, so those cliffs stay as they were before the crag was changed for the rest)
    cragOf() { return this._cliffOff && this.W.cliffInnerCrag ? (this._cic || (this._cic = Object.assign({}, this.W.crag, this.W.cliffInnerCrag))) : this.W.crag; }
    // (which crack a point sc along the face at height y is on or nearest, and how far from it: _ck, _cd)
    crackAt(sc, y) {
      const G = this.W.crag, u = sc / G.lines + 0.55 * this.M.n2(sc / 11 + 3.3, y / 2.5 - 1.7);
      this._ck = Math.round(u); this._cd = Math.abs(u - this._ck) * G.lines;
    }
    // a rest: where a crack meets a bedding plane, a pair of seams crag.wide across, one crag.pair over the other
    cragRest(x, y, z) {
      const M = this.M, base = this.cragFoot(x, z), G = this.cragOf(), I = lerp(G.rest[0], G.rest[1], this._ct);
      if (!this._cr) return this.M.n2(x / 26 + 1.5, z / 26 + 3.25) >= 0.18 && ((y + 0.7 * this.M.n2(x / 9 - 4, z / 9 + 2)) / 2.7) % 1 < 0.09 && y > 0;
      // (W.cliffRests: the rests by the cliff's own height, not every so many metres: one pair of seams with its upper
      // seam about half way up a cliff under R.split metres, two at about a third and two thirds of a taller one, each
      // set R.jit of the height up or down by the cliff, and on all but R.gap of the cracks; none elsewhere on the face)
      if (this.W.cliffRests && !this._cliffOff) {
        const R = this.W.cliffRests, H = this._crH, fr = H < R.split ? R.short : R.tall, yw = y + 0.4 * M.n2(x / 9 - 4, z / 9 + 2);
        for (let q = 0; q < fr.length; q++) {
          const up = clamp(H * (fr[q] + (PA.hash01(this.seed, 8191 + Math.round(base * 4) * 7 + q) - 0.5) * 2 * R.jit), Math.max(G.pair + 1, R.low || 0), H - 1.2), d = yw - (base + up - G.pair);
          if (R.noSlots || (!(d >= 0 && d < 0.25) && !(d >= G.pair && d < G.pair + 0.25))) continue;
          this.crackAt(this._cs, y - d);
          return this._cd < G.wide / 2 && PA.hash01(PA.hashInt(this.seed, 9173 + this._ck * 131), q + 17) >= R.gap;
        }
        return false;
      }
      // (by the height itself, not from the foot: the ground rolls, and a seam does not roll with it)
      const L = (y + 0.4 * M.n2(x / 9 - 4, z / 9 + 2)) / I + PA.hash01(this.seed, 811 + Math.round(base * 4)), k = Math.floor(L), d = (L - k) * I;
      if (!(d < 0.25 || (d >= G.pair && d < G.pair + 0.25))) return false;
      this.crackAt(this._cs, y - d);
      return this._cd < G.wide / 2 && PA.hash01(PA.hashInt(this.seed, 9173 + this._ck * 131), k) >= G.gap;
    }
    // W.cliffForms: what a climber sees from the foot of a crag: at each rest's height (W.cliffRests: about half way, or a
    // third and two thirds, never under R.low over the foot), every so far along the face (F.every, give or take), a
    // block standing proud of the face by F.proud with its top at that height to stand on, or a scoop cut into the face
    // with its floor there and room over it to stand; of mixed widths (F.wide) and heights, their edges ragged, some
    // places with none. The displacement out of the face at (x, y, z) (0: none).
    cliffForm(x, y, z, nx, nz) {
      const f = this.cliffForm0(x, y, z, nx, nz);
      // (none on a face that is to be blank: the Blockfield's cliffs are got up by burrows, not by stepping from block to block)
      if (!f) return 0;
      const top = this._formTop, base = this.cragFoot(x, z);
      if (this.blank(x, z, y) || this.blank(x, z, base + 1) || this.blank(x, z, base + this._crH * 0.5)) return 0;
      // (and none whose top or floor a body could reach from the ground before the face, as it lies, with a kick or a catch:
      // the ground at a riser's foot can stand well over the band's own foot)
      const g = this._fg || (this._fg = new Float64Array(this._g.length));
      for (const d of [1.5, 3]) if (top - this.heightG(x + nx * d, z + nz * d, g)[0] < (this.W.cliffForms.clear || 4.6)) return 0;
      return f;
    }
    cliffForm0(x, y, z, nx, nz) {
      const F = this.W.cliffForms;
      if (!F) return 0;
      const base = this.cragFoot(x, z);
      if (!this._cr || this._cliffOff) return 0;
      const R = this.W.cliffRests, H = this._crH, fr = H < R.split ? R.short : R.tall, M = this.M;
      const LO = F.low || R.low;
      if (H < LO + F.room) return 0;
      const sc = x * -nz + z * nx, wob = M.n2(x / 1.7 + 7.3, z / 1.7 - 2.9 + y / 1.3);
      for (let q = 0; q < fr.length; q++) {
        const hq = PA.hashInt(this.seed, 6131 + Math.round(base * 4) * 7 + q);
        const ys0 = base + clamp(H * fr[q], LO, H - F.room);
        if (y < base - 0.5 || y > ys0 + F.room + 0.8) continue;
        const u = sc / F.every + PA.hash01(hq, 1), i = Math.floor(u), p = (u - i) * F.every, hi = PA.hashInt(hq, i);
        const h = (k) => PA.hash01(hi, k), wob2 = 0.5 * wob + 0.3 * M.n2(sc / 0.9 - 4.4, y / 0.9 + 8.1);
        if (h(1) < F.none) continue;
        const scoop = !(h(6) < F.blocks), w = Math.max(scoop && F.scoopWide || 0, F.wide[0] + (F.wide[1] - F.wide[0]) * h(2)), c = F.every * (0.2 + 0.6 * h(3));
        const half = w / 2 + wob2, dp = (p - c) / Math.max(0.3, half);
        if (Math.abs(dp) > 1) continue;
        const ys = Math.max(base + LO, ys0 + (h(4) - 0.5) * 0.6), P = F.proud[0] + (F.proud[1] - F.proud[0]) * h(5);
        // (F.off, by the stretch a cliff rises out of: none on those cliffs; on the shore a scoop's floor or a block's top let
        // a body round the climb)
        if (F.off && F.off[this._tierBelow]) continue;
        if (h(6) < F.blocks) {
          // (a block, broken into one to three pieces with a crack between each: each its own top, a little tilted, and its
          // own depth; less proud at its foot, a metre or two under its top)
          const m = 1 + Math.floor(h(8) * 3), u2 = (dp + 1) / 2 * m, j = Math.min(m - 1, Math.floor(u2)), f2 = u2 - j;
          if (m > 1 && ((j > 0 && f2 < 0.1) || (j < m - 1 && f2 > 0.9))) continue;
          const hj = (k) => PA.hash01(PA.hashInt(hi, 31 + j), k), top = ys + (j ? (hj(1) - 0.5) * 0.6 : 0) + 0.2 * (hj(2) - 0.5) * dp * 2;
          // (a buttress: from the cliff's foot up to its top, a little more proud low down than high, so nothing
          // overhangs a body climbing beside or under it: no roof)
          const Pj = P * (0.75 + 0.4 * hj(3));
          if (y <= top) { this._formTop = top; return Pj * (1 + 0.25 * clamp((top - y) / Math.max(1, top - base), 0, 1)); }
        } else {
          // (a scoop: its floor flat, its back rounded across and domed over the floor)
          const ty = (y - ys) / (F.room + 0.25 * h(7));
          if (ty < 0 || ty > 1) continue;
          const across = Math.sqrt(Math.max(0, 1 - dp * dp)), up = ty < 0.55 ? 1 : Math.sqrt(Math.max(0, 1 - ((ty - 0.55) / 0.45) ** 2)), dd = P * across * up;
          if (dd > 0.15) { this._formTop = ys; return -dd; }
        }
      }
      return 0;
    }
    cragCrack(x, y, z, sc) {
      const M = this.M, base = this.cragFoot(x, z), G = this.cragOf();
      // (rock that is no riser has no bedding to rest on: its knobs are left as they lie, all over)
      this._sure = false; this._scat = false; this._patch = false;
      // (W.cliffPatch.all: the faces of a field's rock, not only the risers, are patches too)
      const PA0 = !this._cliffOff && this.W.cliffPatch;
      if (!this._cr && !(PA0 && PA0.all && !this._torFace)) return false;
      const t = this._ct, dead = lerp(G.dead[0], G.dead[1], t) * 2 - 1;
      // (the cracks that go up, wandering; and the ones that slant across)
      this.crackAt(sc, y);
      const k = this._ck;
      // (W.summitTor.sure: on the cliff into the Summit one crack in every `sure` never dies out and has an edge at every
      // step up it (terrain.js inset), small but within reach: a way up the hardest cliff with no throw from hold to hold)
      // (W.cliffSure: and so on every crag, one crack in every cliffSure: none of its cliffs needs a throw or a long lock-off)
      const n = (this._sumCliff && this.W.summitTor.sure) || (!this._cliffOff && this.W.cliffSure);
      // (and so does the crack up the tor from each foothold: W.summitTor's line, _torLine)
      if ((n && this._cd < 0.36 && ((k % n) + n) % n === 0) || (this._torLine && this.W.summitTor.sure)) { this._sure = true; this._sureTop = this._torLine ? this.tor().top : base + this._crH; const o = this._cg || (this._cg = [0, 0]); o[0] = lerp(G.tips[0], G.tips[1], t); o[1] = lerp(G.half[0], G.half[1], t); return this.crackVary(o, k); }
      // (W.summitTor: a crack goes straight up the tor from each foothold)
      // (W.cliffPatch: no cracks: the holds lie in patches, clusters of edges and knobs of every size with bare rock
      // between, the patches larger and closer at the foot of the mountain and smaller, fewer and further apart at its
      // top (P.scale, P.cover, each for the foot and the top); each patch its own grade, thin or kind)
      const P = !this._cliffOff && this.W.cliffPatch;
      if (P && !(this._torLine && this._cn)) {
        const sz = lerp(P.scale[0], P.scale[1], t), v = 0.7 * M.n2(sc / sz + 13.7, y / (sz * P.tall) - 4.1) + 0.3 * M.n2(sc / (sz * 0.45) - 2.3, y / (sz * 0.45 * P.tall) + 6.6);
        // (P.shore.lines: on the shore's cliffs, instead of patches, a few lines up the face (cracks and flakes) P.every apart,
        // each slanting and wandering, P.wide across, with bare rock between them but for the odd knob)
        const SL = P.shore && this._tierBelow === 0 && P.shore.lines;
        if (SL) {
          let on = false;
          for (let i = Math.round(sc / SL.every) - 1, i1 = i + 2; i <= i1 && !on; i++) {
            const hi = PA.hashInt(this.seed, 7193 + i * 31), c = (i + (PA.hash01(hi, 1) - 0.5) * 0.4) * SL.every + (PA.hash01(hi, 2) - 0.5) * 2 * SL.slant * (y - base) + SL.wander * M.n2(i * 7.1 + 0.3, y / 2.5);
            if (Math.abs(sc - c) < SL.wide / 2) on = true;
          }
          if (!on && PA.hash01(PA.hashInt(this.seed, 7211), Math.floor(sc * 2) * 977 + Math.floor(y * 2)) > SL.odd) return null;
        } else if (!(P.foot && y - base < P.foot) && v < 1 - 2 * lerp(P.cover[0], P.cover[1], P.coverPow ? Math.pow(t, P.coverPow) : t)) return null;
        // (P.lip [over, from, to]: on a cliff taller than `over`, no hold from `to` to `from` metres under its lip, where a
        // hold makes a vault over the top the quick way, and a missed vault the long fall)
        if (P.lip && this._crH > P.lip[0] && y > base + this._crH - P.lip[2] && y < base + this._crH - P.lip[1]) return null;
        // (P.shore: the shore's cliffs, the first a body climbs, their own grade)
        const shore = P.shore && this._tierBelow === 0, tp = shore && P.shore.tips ? P.shore.tips : lerp(G.tips[0], G.tips[1], t), hf = shore && P.shore.half ? P.shore.half : lerp(G.half[0], G.half[1], t);
        const o = this._cg || (this._cg = [0, 0]), g = M.n2(sc / (sz * 1.3) + 40.1, y / (sz * 1.3) - 17.3) * P.vary;
        o[0] = clamp(tp + g, 0, 1); o[1] = Math.min(hf + (g < 0 ? -g * 0.5 : 0), 1 - o[0]);
        this._patch = true;
        return o;
      }
      let on = (this._torLine && this._cn) || this._cd < 0.36 && M.n2(k * 3.71 + 0.5, y / 5 + k * 1.3) >= dead;
      if (!on) {
        const w = (sc + 0.7 * y) / (G.lines * 1.7) + 0.3 * M.n2(sc / 6 - 8.1, y / 6 + 2.2), q = Math.round(w);
        on = Math.abs(w - q) * G.lines * 1.7 < 0.25 && M.n2(q * 2.37 - 4.5, sc / 4 + q * 1.9) >= dead + 0.25;
      }
      // (W.cliffScatter: between the cracks, knobs and pockets as far apart as on sparse rock, as shallow as the crack's)
      if (!on && this.W.cliffScatter && !this._cliffOff) this._scat = on = true;
      if (!on) return null;
      const o = this._cg || (this._cg = [0, 0]);
      o[0] = lerp(G.tips[0], G.tips[1], t); o[1] = lerp(G.half[0], G.half[1], t);
      return this._scat ? o : this.crackVary(o, k);
    }
    // (W.cliffCrackVary: each crack its own grade, the share of fingertip edges up to that much more or less than the
    // cliff's: one line thin, the next kind, so a body chooses its line by what it has left)
    crackVary(o, k) {
      const v = this.W.cliffCrackVary;
      if (!v) return o;
      const s = 2 * PA.hash01(PA.hashInt(this.seed, 9311 + k * 131), 3) - 1;
      o[0] = clamp(o[0] + v * s, 0, 1); o[1] = Math.min(o[1] + (s < 0 ? -v * s * 0.5 : 0), 1 - o[0]);
      return o;
    }
    // W.breaks: what the cliffs are. null: a climb everywhere (the Fells). Or { every, wide, jit, top, tiers, v, bay }:
    // the faces are blank (no pocket, seam, slot or knob) but for breaks `wide` across, one to every `every` metres
    // along the face, the breaks of each riser set half way between those of the riser below (give or take jit): so
    // the way up is to top out, go along the ledge to the next break, and go on. tiers: which stretches' risers are
    // so (by how many cliffs lie below; all of them if not given). Within `top` of the summit the faces are held all
    // over, as they curve too tightly there for a break to be near. v(T, x, z): how far along the faces a point is
    // (if not given: round the summit).
    // (how far along its riser's run of breaks (x, z) is: a whole number at the middle of a break; NaN where there are none)
    breakQ(x, z, n) {
      const B = this.W.breaks, S = this.summit;
      if (!B || !S || Math.hypot(x - S.x, z - S.z) < (B.top || 0)) return NaN;
      if (n === undefined) n = Math.round(this.bandAt(x, z));
      // (B.cliffs: besides, the one cliff at the top of a stretch, by how many cliffs lie below it: the way into the stretch above)
      // (W.summitTor: the cliff into the Summit is held all over: a hard climb by the hands, not a burrow)
      if (this.W.summitTor && this.W.summitTor.held && this.zoneBand[this.zoneBand.length - 1] === n - 1 && this.zoneBand.length >= this.constructor.TIERS.length - 1) return NaN;
      if (B.tiers) { const tk = this.tierOf(n - 0.5); if (!B.tiers[tk] && !(B.cliffs && B.cliffs[tk] && this.zoneBand[tk] === n - 1)) return NaN; }
      const v = B.v ? B.v(this, x, z) : Math.atan2(z - S.z, x - S.x) * Math.hypot(x - S.x, z - S.z);
      return (v + (n & 1) * B.every / 2 + (PA.hash01(this.seed, 7717 + n) - 0.5) * (B.jit || 0)) / B.every;
    }
    // W.breaks.bay: half way between a riser's breaks and those of the riser below, the ledge at its foot has fallen
    // away into a bay B.bay metres long, and the riser behind it stands as one flat face along the grid, from RUN
    // before the bay to RUN beyond it, with the ledge level beside it at both ends: whoever goes from one break to the
    // next runs the face across. Only where B.v runs along the grid and the riser with it. Laid exactly (LAID 1).
    // (the bay of riser n nearest (x, z), found once: where its face is, the ledge's height, the face's top; or null)
    bayOf(x, z, n) {
      const B = this.W.breaks, v = B.v(this, x, z), ex = B.v(this, x + 1, z) - v, ez = B.v(this, x, z + 1) - v;
      if (Math.abs(Math.abs(ex) + Math.abs(ez) - 1) > 1e-6 || Math.abs(ex * ez) > 1e-6) return null;
      const q = this.breakQ(x, z, n);
      if (q !== q) return null;
      const k = Math.round((q - 0.25) * 2), vc = v - (q - 0.25 - k / 2) * B.every, key = n * 4096 + k;
      const M = this._bays || (this._bays = new Map());
      if (M.has(key)) return M.get(key);
      // (u: across the faces; the point with v = vc + a and u = u is P(a, u))
      const u0 = Math.round((x * -ez + z * ex) * 2) / 2, P = (a, u) => [ex * (vc + a) - ez * u, ez * (vc + a) + ex * u];
      const half = B.bay / 2, RUN = 3.5, g = this._bg || (this._bg = new Float64Array(this._g.length));
      const U = (a, u) => { const p = P(a, u); return super.heightG(p[0], p[1], g)[4]; }, H = (a, u) => { const p = P(a, u); return super.heightG(p[0], p[1], g)[0]; };
      // which way is up the face, and where riser n's lip is all along the run: the face is laid where it stands furthest back
      const up = U(0, u0 + 6) > U(0, u0 - 6) ? 1 : -1;
      let back = -1e9, front = 1e9;
      for (let a = -half - RUN; a <= half + RUN; a += 0.5) {
        let b = -14;
        while (b <= 14 && U(a, u0 + up * b) < n) b += 0.5;
        if (b <= -14 || b > 14) return null;
        back = Math.max(back, b); front = Math.min(front, b);
      }
      let S = null;
      const plane = u0 + up * back;
      let hb = -1e9, top = 1e9, tmax = -1e9;
      for (let a = -half - RUN; a <= half + RUN; a += 0.5) {
        const t = H(a, plane + up * 1);
        top = Math.min(top, t); tmax = Math.max(tmax, t);
        if (Math.abs(a) > half) hb = Math.max(hb, H(a, plane - up * (back - front + 1)));
      }
      hb = snapH(hb); top = qy(top);
      const p0 = P(0, plane);
      // (not where the riser wanders more than a few metres, nor where it is low, nor by a waymark, the start or the top)
      if (back - front <= 8 && top - hb >= 5 && tmax - top <= 6 && !this.marks.some((m) => Math.hypot(m.x - p0[0], m.z - p0[1]) < 16) && Math.hypot(this.start.x - p0[0], this.start.z - p0[1]) > 30)
        S = { vc, plane, up, ex, ez, hb, top, floor: hb - 5.5, half, wide: Math.max(2, back - front + 0.5) };
      M.set(key, S);
      return S;
    }
    bay(x, z, out) {
      const B = this.W.breaks, n0 = Math.floor(out[4]), RUN = 3.5;
      for (let n = n0; n <= n0 + 1; n++) {
        const S = this.bayOf(x, z, n);
        if (!S) continue;
        const a = B.v(this, x, z) - S.vc, b = (S.plane - (x * -S.ez + z * S.ex)) * S.up;
        if (Math.abs(a) > S.half + RUN || b < -2 || b > 14) continue;
        if (b < 0) out[0] = S.top;
        else if (Math.abs(a) < S.half) { if (out[0] <= S.floor) continue; out[0] = S.floor; }
        else if (b < S.wide) out[0] = S.hb;
        else continue;
        out[1] = out[2] = 0; out[LAID] = 1; out[BARE] = 1;
        return true;
      }
      return false;
    }
    blank(x, z, y) {
      // (W.summitTor: the tor's face is blank up to its ledges)
      // (and held above them, whatever the stretch's cliffs are)
      if (this.W.summitTor && y !== undefined && this.fieldsReady) { const A = this.torAt(x, z); if (A[0] < A[1] + 1.5 && A[0] > A[1] - 1.5) return y < this.tor().land + 0.25; }
      // (W.dykeBlank: a dyke's faces, and its shelf's and its landing's, have no pocket, seam, slot or knob: a wall to run, not to climb)
      if (this.W.dykeBlank && this.fieldsReady) {
        const g = this._bk || (this._bk = new Float64Array(this._g.length));
        for (const [a, b] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) { const v = this.heightG(x + a, z + b, g)[BARE]; if (v === DYKE || v === VEIN) return true; }
      }
      // (W.tbFarBlankBy, by tier: the FAR wall of that tier's fissures, the one that looks down the hill into the pit, has
      // no hold on it: a body in the pit cannot climb on, only back up the near wall to where its run began)
      const FB = this.W.tbFarBlankBy;
      if (FB && this.fieldsReady) {
        const g = this._bk || (this._bk = new Float64Array(this._g.length)), o = this.heightG(x, z, g), h0 = o[0], ux = o[UDIR], uz = o[UDIR + 1], laid = o[LAID];
        if (FB[this.tierOf(o[4])] && this.fieldAt(x, z, o[4]) === 'vents') {
          for (const d of [0.5, 1]) {
            const lo = this.heightG(x - ux * d, z - uz * d, g);
            if (h0 - lo[0] > 2.5 && lo[LAID]) return true;
            if (laid && this.heightG(x + ux * d, z + uz * d, g)[0] - h0 > 2.5) return true;
          }
        }
      }
      // (W.colBlankUp: in the columns' field a cleft's walls have no hold on them, but for the faces that look up the hill:
      // a body down a cleft climbs back onto the column it left, below it, and the way on is the leap)
      if (this.W.colBlankUp && this.fieldsReady) {
        const g = this._bk || (this._bk = new Float64Array(this._g.length)), o = this.heightG(x, z, g), h0 = o[0], ux = o[UDIR], uz = o[UDIR + 1];
        // (W.cliffColRiser: but not the cliff into the field's stretch from the one below, within 2.4 m of its line, as
        // cragFoot tells a riser from a field's rock: that is the cliff into the stretch, to be climbed by the hands)
        const fr = o[4] - Math.floor(o[4]), rb = Math.round(o[4]);
        // (W.causeway: and the cliff between two benches of the stretch, too)
        let onRiser = this.W.cliffColRiser && Math.min(fr, 1 - fr) / Math.max(1e-3, o[6]) < 2.4 && (!!this.W.causeway || this.tierOf(rb - 0.5) !== this.tierOf(rb + 0.5));
        // (W.causeway: but a face over a cleft is a cleft's wall, near a cliff or not: else a body down a cleft climbs
        // onto the strip at the cliff's foot, round the leap)
        if (onRiser && this.W.causeway && this.fellLand) for (let d = 0.5; d <= 2.5 && onRiser; d += 0.5) for (const s of [-0.7, 0, 0.7]) { const ax = x - (ux - s * uz) * d, az = z - (uz + s * ux) * d; if (this.fieldHere(ax, az) === 'pillars' && !this.mesaOver(ax, az) && !this.fellLand.columnOver(ax, az)) { onRiser = false; break; } }
        if (o[5] >= 4 && !onRiser && this.fieldAt(x, z, o[4]) === 'pillars') {
          // (W.causeway: nothing in the field has a hold on it but the cliffs: every wall of every cleft, whichever way it looks,
          // so a body down a cleft walks out at the start)
          if (this.W.causeway) return true;
          for (let k = 0; k < 8; k++) {
            const nx = Math.cos(k * Math.PI / 4), nz = Math.sin(k * Math.PI / 4), up = nx * ux + nz * uz;
            const dh = this.heightG(x + nx * 0.75, z + nz * 0.75, g)[0] - h0;
            // (a face of this cell looking out along n; or this cell at the foot of a face that looks back along -n)
            if (dh < -2.5 && up <= 0.5) return true;
            if (dh > 2.5 && -up <= 0.5) return true;
          }
        }
      }
      // (W.dykeFarBlank: the far wall of every fissure is blank too, so a body that drops in comes out only the way it went
      // in, by the near wall: the one way over is a crossing)
      if (this.W.dykeFarBlank && this.fieldsReady) {
        const g = this._bk2 || (this._bk2 = new Float64Array(this._g.length)), o = super.heightG(x, z, g);
        if (o[5] >= 4 && this.fieldAt(x, z, o[4]) === 'vents') {
          const i0 = Math.floor(x / XG), j0 = Math.floor(z / XG);
          // (W.dykeFarBlankNear: only within so many metres of a crossing; further off, where a fissure runs on the slant
          // and no crossing can be laid, its far wall keeps its holds and is climbed, so no way up is shut)
          const NR = this.W.dykeFarBlankNear;
          let near = !NR;
          for (let j = j0 - 2; j <= j0 + 2; j++) for (let i = i0 - 2; i <= i0 + 2; i++) {
            const C = this.crossing(i, j);
            if (C && NR && Math.hypot(C.x - x, C.z - z) < NR) near = true;
            if (!C || x < C.box.x0 || x > C.box.x1 || z < C.box.z0 || z > C.box.z1) continue;
            const q = C.ax ? z * C.sa : x * C.sa;
            if (q > C.qF - 2.5 && q < C.qF + 1.5) return true;
          }
          const u = this.benchAt(x, z, o)[0] - this.W.vlip;
          if (near && u >= 0) { const w = this.ventWidth(x, z), a = u % this.W.dykePer; if (a > w * 0.45 && a < w + 2) return true; }
        }
      }
      const B = this.W.breaks;
      if (!B) return false;
      if (this.cleftHead(x, z)) return false;
      const q = this.breakQ(x, z);
      return q === q && Math.abs(q - Math.round(q)) * B.every > B.wide / 2;
    }
    // how the fissures of the tier with the band coordinate U are crossed: W.crossing, one kind for all or one a tier
    crossKind(U) { const c = this.W.crossing; return typeof c === 'string' ? c : c[this.tierOf(U)] || 'double'; }
    // (a fissure's width where it passes (x, z): seven to nine metres, wandering along it; and here and there, off the
    // way up, it pinches in to a narrows two to three metres across, a running jump or a jump to catch the far lip)
    ventWidth(x, z) {
      const M = this.M, w = this.W.vwide + M.n2(x / 37 + 5.1, z / 37 - 2.3), q = M.n2(x / 19 - 8.3, z / 19 + 4.6);
      if (q <= 0.62 || !this.fieldsReady || this.W.dykeNoNarrows) return w;
      const k = smoothstep(0.62, 0.72, q) * smoothstep(NW, NW + 10, this.offRoute(x, z));
      return k > 0 ? lerp(w, 2.5 + 0.5 * M.n2(x / 7 + 1.7, z / 7 - 3.1), k) : w;
    }

    // (no crevasses of the mountain's kind cut through either field)
    crevasse(x, z, o, CW, CV, g) {
      // (W.crevasses false: a world whose sheet says so has none at all)
      if (o[LAID] || this.W.crevasses === false) { CW[g] = 0; CV[g] = 0; return; }
      // (W.hillsShore: none on the shore drawn out, below the first cliff: a hill, not a field of slots)
      if (this.W.hillsShore && o[0] < 0.13 * this.top) { CW[g] = 0; CV[g] = 0; return; }
      super.crevasse(x, z, o, CW, CV, g);
    }

    // The rolling of the ground over the bands at (x, z), where the ground there would be h: [height, d/dx, d/dz]. It is
    // smooth and the same on both sides of a riser (see Terrain.heightG), so a riser rises and falls along its length
    // with the hills it crosses and keeps its height. Low swells everywhere a few metres high; and in patches, a
    // quarter or so of the island, steep round hills, up to half as steep as they are wide. None on the shore, nor on
    // the summit's dome.
    roll(x, z, h) {
      const N = this.N, o = this._rl || (this._rl = [0, 0, 0]);
      const w = smoothstep(4, 12, h) * (1 - smoothstep(0.72, 0.92, h / this.top));
      o[0] = o[1] = o[2] = 0;
      if (w <= 0) return o;
      let v = 0, gx = 0, gz = 0;
      const add = (a, L, ox, oz) => { const d = N.n2d(x / L + ox, z / L + oz); v += a * d[0]; gx += (a * d[1]) / L; gz += (a * d[2]) / L; };
      // (W.hillsRollLow [share, up to]: the broad swells that much lower below that share of the summit's height, the shore)
      const HL = this._hillsOff ? null : this.W.hillsRollLow, kl = HL ? lerp(HL[0], 1, smoothstep(HL[1] - 0.03, HL[1] + 0.02, h / this.top)) : 1;
      add(4.2 * kl, 72, 3.7, -1.9); add(1.5 * kl, 30, -6.2, 5.3);
      const p = N.n2d(x / 240 + 4.4, z / 240 - 8.8), pv = p[0], px = p[1] / 240, pz = p[2] / 240, P0 = 0.05, PW = 0.35;
      const S = smoothstep(P0, P0 + PW, pv);
      if (S > 0) {
        const v0 = v, gx0 = gx, gz0 = gz;
        v = 0; gx = 0; gz = 0;
        // (W.hillsRoll [height, width, up to]: below that share of the summit's height, eased off over the next twentieth,
        // the steep patches that much lower and that much broader)
        const HR = this._hillsOff ? null : this.W.hillsRoll, e = HR ? 1 - smoothstep(HR[2], HR[2] + 0.05, h / this.top) : 0;
        if (e < 1) { add(10.5 * (1 - e), 42, -2.6, 7.4); add(2.2 * (1 - e), 18, 9.1, -4.8); }
        if (e > 0) { add(10.5 * HR[0] * e, 42 * HR[1], -2.6, 7.4); add(2.2 * HR[0] * e, 18 * HR[1], 9.1, -4.8); }
        const q = (pv - P0) / PW, dS = q < 1 ? (6 * q * (1 - q)) / PW : 0;
        gx = gx0 + S * gx + dS * px * v; gz = gz0 + S * gz + dS * pz * v; v = v0 + S * v;
      }
      const k = this.W.roll;
      o[0] = w * v * k; o[1] = w * gx * k; o[2] = w * gz * k;
      return o;
    }
  }
  // What a world's sheet may set (drafts.js): the island's size and form, how tall its bands, risers and cliffs are,
  // how much the ground rolls, which field the near side of each tier has, and which land each stretch has (land:
  // FellLand's own where null). The Fells' own values are these.
  TerrainC.prototype.W = {
    peak: PEAK, rad: RAD, plan: null, profile: null, shoulder: 0.3, bearing: null, roll: 1, summitHalf: 160, summitTor: null,
    bands: { band: [9.5, 13], tall: [13, 17], tallP: 0.25, riser: [6, 8], cliff: [9.5, 12], moreP: 0.5 },
    fields: [null, 'pillars', 'vents', null, null], land: null,
    fissRough: false, // a fissure broken up to read as split rock: lip, stepped near wall, talus, fallen blocks (fissRough)
    bluntFins: false, // the two fins of a crossing a metre thick at the least
    bluntTeeth: false, // with bluntTops: on a crossing's ground too, a single column standing out of a fissure's straight edge is taken down
    bluntTops: false, // no pointed tops: a top under a metre across with a metre's fall on both sides is taken down (terrain.js tile)
    // the Vents' fissures (how wide, about) and how they are crossed: 'double' (run along one fin, leap to a second, run
    // along that) or 'single' (one wall the whole way over, the far side brought in to gap metres: a run alone)
    // (colGap [least, most]: how wide the clefts between the Causeway's clusters of columns are, where not a hop's
    // width: wide enough and the way over is a leap from cluster to cluster; colDeep: how deep the clefts lie)
    vwide: 8, vlip: VLIP, crossing: 'double', gap: 6.5, dykeRock: null, tierBands: null, breaks: null, crag: null, cliffRests: null, cliffSure: 0, cliffDense: null, cliffScatter: false, cliffColRiser: false, causeway: null, cliffSureTop: 0, cliffCrackVary: 0, cliffForms: null, cliffOffInner: null, cliffInnerCrag: null, cliffPatch: null, calm: null, ledgeP: 0, whole: false, markWide: 0, markOk: null, dip: null, allRound: false, landFull: 0, tbGaps: null, tbWholeBy: null, tbFarBlankBy: null, tbFarLipBy: null, colGap: null, colDeep: 0, crossTries: 0, crossNear: 0, tbDykes: 1, tbSkip: 0, dykeTongue: 0, dykePitDark: false, dykeBlank: false, dykeTaper: 0, dykeVein: null, dykeVeinWide: 0, tbShelfWide: 0, tbTaperBy: null, tbTongueBy: null, tbPierBy: null, tbLandBy: null, tbTail: 0, tbCairnsOff: false, tbCalmLow: null, tbDeepBy: null, tbGapBy: null, landRoom: null, crevasses: true, tbWholeBy: null, dykeFirst: 0, dykeFins: false, dykeFarBlank: false, dykeNoNarrows: false, dykeCalm: null, dykeWideMax: 0, dykeStep: false, crossFit: false, tbWideBy: null, crossSecond: false, dykeFarBlankNear: 0, colBlankUp: false,
    // (one wall: the fissures of a bench the way goes over crossed on one line, one dyke across the bench; how wide
    // the landing of the dyke's rock beyond the fissure is, where wider than the shelf before it)
    // dykeShelf: the shelf before the fissure that far over its near side, stepped down behind; dykePer: a fissure to
    // every that many metres up the bench)
    // cleft: { wide, slot, deep, pitP, short }: see cleftLine
    cleft: null, tunnelOnly: false, tunnelChimney: 0, tunnelRun: false, courseFootOff: null, courseTierOff: null, dykeLine: false, ventsGrid: false, dykeLand: 0, dykePitTurf: false, dykeShelf: 0, dykePer: 9 + VRIB,
    hillsTer: null, hillsRoll: null, hillsLand: null, hillsShore: null, hillsBump: null, hillsShoreCliff: 0, hillsInk: false, hillsRollLow: null, hillsSlope: false,
  };
  TerrainC.prototype.erode = 1.4;
  // holds further apart than on the mountain over more of every face, so more throws, and more risers whose foot is
  // blank
  TerrainC.prototype.sparseCut = 0.02;
  TerrainC.prototype.blankCut = 0.2;
  // but the cliffs round the start, up to and including the first stretch's, are held all over, so the climb begins
  // with one that can be got up
  TerrainC.prototype.easyR = [150, 190];
  TerrainC.prototype.shapeV = SHAPE_V;
  // what is built on the Fells: courses, more of them, and one of each on the shore
  TerrainC.prototype.courses = true;
  // and nothing else built: no halls, towers, huts, bridges or scaffolds, only the land (see Ruins.grow). The waymarks
  // are great trees.
  TerrainC.prototype.wild = true;
  TerrainC.prototype.markKinds = ['tree'];
  // the Fells' stretches go by their own names and have their own rock: each painted as its rock (places.js: FELL),
  // its faces cut as its rock breaks, and its own land on its benches (fell_land.js). (TerrainD, the Haar, opts out
  // of all of it: see the end of terrain_d.js.)
  TerrainC.prototype.ownRock = true;
  TerrainC.prototype.names = PA.FELL;
  TerrainC.prototype.palette = Terrain.ORDER.map((id) => PA.FELL[id]);
  TerrainC.prototype.summitPlace = PA.FELL.summit;
  // (GEN_VERSION: which version of the Fells' generator this is; a run kept from another is not taken up again. The
  // Haar has its own, TerrainD.GEN_VERSION: a change here that reaches the Haar too bumps both)
  Object.assign(TerrainC, { GEN_VERSION: 3, PLAIN_SHAPE_V, PLIP, PFOOT, MESA_REACH, XZ: Terrain.XZ, YL: Terrain.YL, TILE: Terrain.TILE, TN: Terrain.TN, BOTTOM: Terrain.BOTTOM, TIERS: Terrain.TIERS });

  PA.TerrainC = TerrainC;
})(typeof globalThis !== 'undefined' ? globalThis : this);
