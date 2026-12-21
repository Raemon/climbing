// terrain.js — the mountain, grown from noise rather than laid out in boxes. Pure.
//
// The shape is a heightfield in three layers:
//   1. a warped cone with ridged noise riding on it (the massif and its arêtes),
//   2. an erosion filter after Rune Skovbo Johansen's ("runevision"): per octave, stripes laid along the downhill
//      direction carve gullies, and each octave's crests and creases decide where the next, smaller gullies may run,
//      so drainage branches at every scale,
//   3. bands: the slope read as a stack of bands, each with its own height drawn once per seed. Most end in a riser at
//      least 5 m tall (more than a jump, a kick and a vault together), and some are only steep hillside.
//      Crevasses split some benches lengthwise.
// That heightfield is then read as a 3D density and cut into small voxels: half a metre across, a quarter metre
// tall. Near a riser the face is moved in or out. It may lean out as it rises, and has pockets and seams cut back into
// it, but nothing is ever pushed out to stand on. Each voxel's open sides are trimmed back to where the surface
// crosses, never further out than the rock above it. Insets are then cut into single face cells: slots as deep as a
// fingertip, half a pad or a hand, some only two fingers wide. And nubs stand out of faces, on risers and on steep
// hillside alike: knobs no deeper than a hand, which a hand can take but a body slides past.
// The holds are not placed. They are the edges the faces happen to have. What is built on the mountain comes from
// ruins.js and is rasterised into the same voxels.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;

  const XZ = 0.5, YL = 0.25, TILE = 16, TN = TILE / XZ, BOTTOM = -16, MAT0 = 12;
  const PEAK = 235, RAD = 380, MAXD = 2.0, WIN = 6, PAD = WIN + 10;
  const TAU = Math.PI * 2;
  // (the lattice the massif is kept on: metres apart, points a side)
  const BL = 2, BLN = 1024;
  // (the pages the ground is kept in: cells a side, and how many are kept of each set)
  const PGN = 32, PGC = 160, PGCB = 64;
  // working buffers, reused from tile to tile (one tile grows at a time)
  const SCR = {};
  const scratch = (k, n) => { let a = SCR[k]; if (!a || a.length < n) a = SCR[k] = new Float32Array(Math.ceil(n * 1.25)); return a.subarray(0, n); };
  const ease_out = (t) => { const v = 1 - clamp(t, 0, 1); return 1 - v * v; };
  const pow_inv = (t, p) => 1 - Math.pow(1 - clamp(t, 0, 1), p);

  // where on the mountain each stretch lies: by height (as a share of the summit's), and for two tiers, by flank
  const TIERS = [[0, 'cistern'], [0.13, 'galleries', 'aviary'], [0.33, 'foundry', 'choir'], [0.55, 'glass'], [0.76, 'crown']];
  // the stretches in the order a world's palette lists them, and the shader knows them (rock.js paPal)
  const ORDER = ['cistern', 'galleries', 'aviary', 'foundry', 'choir', 'glass', 'crown', 'summit'];
  // a tier's second stretch is on the far side of the island from the start: past FAR_SIDE (the sine of the bearing
  // from the summit, from the start's)
  const FAR_SIDE = 0.25;

  // How the cliffs of each stretch are shaped. Every top is level for a way back from its lip, and what changes from
  // stretch to stretch is how far:
  //   lean: how far a riser leans out at its top (times what the noise gives), rough: how uneven its face is,
  //   cap: metres of level ground behind a lip, fine: how much of the finer gullies is left at a riser (gully: and
  //   anywhere on the stretch), step: whether the rise of a bench comes in level terraces, sh: how high each of those
  //   is (a vault is up to 1.25 m, a lip caught 2.1), cols: whether
  //   the benches stand in columns of basalt of a few heights (steps to hop between), joint: whether the rock breaks
  //   into blocks a little proud of one another, flute: whether the faces are fluted in columns, bump: how uneven the
  //   ground is, crev: how often the benches are split, blk: how thickly the benches are strewn with blocks of rock
  //   (BLOCKS) sized for the moves a body has without its hands: things to vault, jump to the lip of, hop between and
  //   run along.
  const SHAPES = {
    cistern: { lean: 1.0, rough: 1.0, cap: 2.5, fine: 0.15, gully: 0.3, step: 1, sh: 1.0, cols: 0, joint: 0, flute: 0, bump: 0.3, crev: 1.0, blk: 0.6 },
    galleries: { lean: 0.15, rough: 0.4, cap: 4.0, fine: 0.05, gully: 0.25, step: 1, sh: 1.0, cols: 0, joint: 0, flute: 0, bump: 0.2, crev: 0.35, blk: 0.4 },
    aviary: { lean: 1.4, rough: 1.1, cap: 2.0, fine: 0.15, gully: 0.3, step: 1, sh: 1.6, cols: 0, joint: 0, flute: 0, bump: 0.3, crev: 1.0, blk: 0.55 },
    foundry: { lean: 0.3, rough: 0.45, cap: 2.5, fine: 0.1, gully: 0.25, step: 0.5, sh: 1.0, cols: 1, joint: 0, flute: 1, bump: 0.2, crev: 0.8, blk: 0.3 },
    choir: { lean: 0.6, rough: 0.8, cap: 2.5, fine: 0.15, gully: 0.3, step: 1, sh: 1.2, cols: 0, joint: 1, flute: 0, bump: 0.3, crev: 1.0, blk: 0.5 },
    glass: { lean: 0.8, rough: 0.5, cap: 3.0, fine: 0.1, gully: 0.25, step: 1, sh: 0.9, cols: 0, joint: 0, flute: 0, bump: 0.25, crev: 1.0, blk: 0.45 },
    crown: { lean: 0.9, rough: 1.0, cap: 1.75, fine: 0.15, gully: 0.3, step: 1, sh: 1.1, cols: 0, joint: 0, flute: 0, bump: 0.3, crev: 1.0, blk: 0.6 },
  };
  const SHAPE_KEYS = ['lean', 'rough', 'cap', 'fine', 'gully', 'step', 'sh', 'cols', 'joint', 'flute', 'bump', 'crev', 'blk'];
  // (after the shape, whether the ground there is a boulder's top (BLK); then LAID: 0 for the mountain's own ground; 1
  // where a kind of mountain made after this one has laid the top of the rock exactly (out[0], flat, with sheer sides,
  // nothing worn off it, its slope given as 0); 2 where it has kept narrow tops on purpose, so they are not taken down
  // as spires)
  const BLK = 8 + SHAPE_KEYS.length;
  const LAID = BLK + 1;
  // (and after it, the way the bands rise there, a unit step [x, z])
  const UDIR = LAID + 1;
  // (and how much of the top is bare rock, where what is laid over the ground says so: 0 as the ground is)
  const BARE = UDIR + 2;
  const SH = {}; SHAPE_KEYS.forEach((k, i) => { SH[k] = i; });
  const SHAPE_V = {}; for (const k in SHAPES) SHAPE_V[k] = SHAPE_KEYS.map((q) => SHAPES[k][q]);
  // The blocks strewn on the benches, one at most to a cell of a grid this wide, each a box laid along the grid with a
  // level top. Their heights are the moves a body has without its hands (TUNE: a step up is 0.52, a vault onto a top
  // 1.25, a lip caught 2.1): low ones to vault, taller ones to jump to the lip of (or kick up off) and pull over, and
  // none tall enough to take hands, nor ever close enough to a riser to make it shorter. Most are boulders a couple of
  // metres across, with a metre or two between them to hop; some are long walls to run along or vault over.
  const BLOCKS = { cell: 3.5, rise: [0.75, 1.0, 1.0, 1.25, 1.25, 1.5, 1.75, 1.75] };


  // How a riser's face is shaped, as a displacement out of the face (metres; negative is cut back into it).
  // Nothing here ever pushes rock out further low down than higher up, so the face is straight or overhanging and
  // there is never a lip to stand on: the holds are all cut in, as pockets and seams, and are only for the hands.
  class Cliff {
    constructor(T) { this.T = T; this.M = T.M; this.N = T.N; this.seed = PA.hashInt(T.seed, 404); }

    // pockets: hand-sized holes on a jittered lattice; dense in places, and in others so far apart that the
    // climber has to throw for the next one
    sparse(x, z) { return this.M.n2(x / 34 + 5.5, z / 34 - 7.25) < this.T.sparseCut - 2 * this.T.easy(x, z); }
    // (nx, nz): the way the face looks out, so the lattice lies along the face whichever way it runs
    pocket(x, y, z, nx, nz) {
      if (this.T.blank && this.T.blank(x, z, y)) return 0;
      // (a crag has no pockets: its whole-hand holds are its bedding planes, the seams)
      if (this.T.cragOn && this.T.cragOn()) return 0;
      const sp = this.sparse(x, z), sx = sp ? 1.45 : 0.75, sy = sp ? 1.75 : 0.72;
      const sc = x * -nz + z * nx;
      const is = Math.floor(sc / sx), iy = Math.floor(y / sy);
      const h = PA.hashInt(PA.hashInt(is * 73856093, iy * 83492791), this.seed);
      if ((h & 255) > (sp ? 230 : 248)) return 0;
      const ps = (is + 0.25 + 0.5 * (((h >>> 8) & 255) / 255)) * sx, py = (iy + 0.2 + 0.6 * (((h >>> 16) & 255) / 255)) * sy;
      if (Math.abs(sc - ps) >= 0.3 || Math.abs(y - py) >= 0.13) return 0;
      // most are deep enough for the whole hand; some are only an edge
      return ((h >>> 5) & 7) < 3 ? 0.35 : 1;
    }
    // seams: a bedding plane weathered out into a slot that runs along the face, for shuffling sideways
    seam(x, y, z) {
      if (this.T.blank && this.T.blank(x, z, y)) return 0;
      if (this.T.cragOn && this.T.cragOn()) return this.T.cragRest(x, y, z) ? 1 : 0;
      if (this.M.n2(x / 26 + 1.5, z / 26 + 3.25) < 0.18) return 0;
      const u = (y + 0.7 * this.M.n2(x / 9 - 4, z / 9 + 2)) / 2.7;
      return u - Math.floor(u) < 0.09 ? 1 : 0;
    }
    // (T.blank: a world whose faces are blank but for breaks every so often has no hold of any kind between them)
    // insets: slots cut into the face, on a lattice of their own. The edge each leaves is as deep as a fingertip, half
    // a pad or a whole hand, and sometimes only wide enough for two fingers. For the cell centred on (x, y, z): null,
    // or { dd: depth, w: width, off: how far the slot's middle is from the cell's }
    // (W.cliffPatch.scatter: in a patch, the holds at points scattered over the face, not one to a cell of a lattice: in each
    // cell of S.cx by S.cy one to S.n points anywhere in it, or, in S.crack of them, a short crack: four points on a slanting
    // line S.step or so apart; each point a slot (S.slots of them) or a knob. The hold at the cell of the face centred on
    // (sc, y), if a point of the kind wanted falls in it: { off: how far along from the cell's middle, g: a hash for its
    // make }; else null)
    patchHold(sc, y, want) {
      const P = this.T.W.cliffPatch, S = P.shore && P.shore.scatter && this.T._tierBelow === 0 ? Object.assign({}, P.scatter, P.shore.scatter) : P.scatter, i0 = Math.floor(sc / S.cx), j0 = Math.floor(y / S.cy);
      for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
        const h = PA.hashInt(PA.hashInt(i * 92821 + 3, j * 68917 + 5), this.seed ^ 0x51ed27a3), r = (k) => PA.hash01(h, k);
        const crack = r(0) < S.crack, n = crack ? 4 : 1 + Math.floor(r(1) * S.n), ang = (r(2) - 0.5) * 2.2;
        for (let m = 0; m < n; m++) {
          let px, py;
          if (crack) { const t = (m - 1.5) * S.step * (0.75 + 0.5 * r(10 + m)); px = (i + 0.2 + 0.6 * r(3)) * S.cx + Math.sin(ang) * t; py = (j + 0.2 + 0.6 * r(4)) * S.cy + Math.cos(ang) * t; }
          else { px = (i + r(20 + 2 * m)) * S.cx; py = (j + r(21 + 2 * m)) * S.cy; }
          if (Math.abs(sc - px) >= 0.25 || Math.abs(y - py) >= YL / 2) continue;
          return (r(40 + m) < S.slots ? 'inset' : 'nub') === want ? { off: sc - px, g: PA.hashInt(h, 77 + m) } : null;
        }
      }
      return null;
    }
    inset(x, y, z, nx, nz) {
      if (this.T.blank && this.T.blank(x, z, y)) return null;
      // (on a crag: only along its cracks, and no deeper than the height allows: cg[0] and cg[1] are the shares of
      // fingertip and of half-pad edges)
      const cg = this.T.cragOn && this.T.cragOn() ? this.T.cragCrack(x, y, z, x * -nz + z * nx) : undefined;
      if (cg === null) return null;
      if (cg && this.T._patch && this.T.W.cliffPatch.scatter) {
        const q = this.patchHold(x * -nz + z * nx, y, 'inset');
        if (!q) return null;
        const u = (q.g >>> 24) / 255;
        return { dd: u < cg[0] ? 0.028 : u < cg[0] + cg[1] ? 0.065 : 0.15, w: ((q.g >>> 3) & 3) === 0 ? 0.075 : 0.12 + 0.3 * (((q.g >>> 12) & 15) / 15), off: q.off };
      }
      // (and there fewer, further apart up the crack, so they do not stand in rows)
      // (W.cliffDense: along a crag's cracks as close as on rock that is no crag, so the feet find edges under the
      // hands; T._scat: an edge on the face between the cracks, as far apart as on sparse rock)
      const dn = cg && !this.T._cliffOff && (this.T._patch ? this.T.W.cliffPatch.inset : this.T.W.cliffDense), sc0 = cg && this.T._scat;
      const sp = (!cg && this.sparse(x, z)) || sc0, sx = sp ? 1.6 : 0.5, sy = sp ? 1.9 : cg && !dn ? 0.75 : dn ? dn[0] : 0.5;
      const sc = x * -nz + z * nx, is = Math.floor(sc / sx), iy = Math.floor(y / sy);
      const h = PA.hashInt(PA.hashInt(is * 19349663, iy * 50331653), this.seed ^ 0x5bd1e995);
      if ((h & 255) > (sc0 ? 215 : dn ? dn[1] : cg ? 175 : 215)) return null;
      const ps = (is + 0.3 + 0.4 * (((h >>> 8) & 255) / 255)) * sx, py = (iy + 0.25 + 0.5 * (((h >>> 16) & 255) / 255)) * sy;
      if (Math.abs(sc - ps) >= 0.25 || Math.abs(y - py) >= YL / 2) return null;
      const q = (h >>> 24) & 255;
      if (cg) return { dd: q < 256 * cg[0] ? 0.028 : q < 256 * (cg[0] + cg[1]) ? 0.065 : 0.15, w: ((h >>> 3) & 3) === 0 ? 0.075 : 0.16 + 0.26 * (((h >>> 12) & 15) / 15), off: sc - ps };
      return { dd: q < 100 ? 0.028 : q < 190 ? 0.065 : 0.15, w: ((h >>> 3) & 3) === 0 ? 0.075 : 0.16 + 0.26 * (((h >>> 12) & 15) / 15), off: sc - ps };
    }
    // nubs: knobs and flakes that stand out of the face, on a lattice of their own. Each juts out as far as a
    // fingertip, half a pad or a whole hand and is never deeper than that, so a hand can take its top but no foot or
    // body can stand on it. Knobs are a hand wide or less, a few only two fingers; flakes are long, thin and shallow,
    // a fingertip edge to shuffle along. For the cell centred on (x, y, z): null, or { dd: how far it juts, w: width,
    // h: height, off: how far its middle is from the cell's, top: its top as a share of the cell's height }
    nub(x, y, z, nx, nz) {
      if (this.T.blank && this.T.blank(x, z, y)) return null;
      const cg = this.T.cragOn && this.T.cragOn() ? this.T.cragCrack(x, y, z, x * -nz + z * nx) : undefined;
      if (cg === null) return null;
      // (a sure crack, T._sure: an edge at every step of 0.7 m up it, as shallow as the cliff's height makes edges)
      if (cg && this.T._sure) {
        // (W.cliffSureTop: and one edge that far under the top of the face, so the last reach is to the lip, not past it)
        const st = this.T.W.cliffSureTop;
        if (st && Math.abs(y - (this.T._sureTop - st)) < YL / 2) return { dd: 0.065, w: 0.3, h: 0.07, top: 0.7, off: 0 };
        const iy = Math.floor(y / 0.7);
        if (Math.abs(y - (iy + 0.5) * 0.7) >= YL / 2) return null;
        const h = PA.hashInt(PA.hashInt(Math.floor((x * -nz + z * nx) / 0.5) * 2654435761, iy * 40503), this.seed ^ 0x27d4eb2f), q = (h >>> 24) & 255;
        return { dd: q < 256 * cg[0] ? 0.03 : q < 256 * (cg[0] + cg[1]) ? 0.065 : 0.11, w: 0.12 + 0.24 * (((h >>> 12) & 15) / 15), h: 0.07, top: 0.7, off: 0 };
      }
      // (T._patch, W.cliffPatch: in a patch, flakes first: thin edges a cell wide that run on the slant for a metre or
      // two across several cells, one every few metres; then knobs of mixed size, the odd sloper and the odd jug)
      if (cg && this.T._patch) {
        const P = this.T.W.cliffPatch, sc = x * -nz + z * nx, A = P.flake[0], B = P.flake[1], ia = Math.floor(sc / A), ib = Math.floor(y / B);
        for (let a = ia - 1; a <= ia + 1; a++) for (let b = ib - 1; b <= ib + 1; b++) {
          const fh = PA.hashInt(PA.hashInt(a * 73856093 + 11, b * 19349663 + 7), this.seed ^ 0x1b873593), f = (k) => ((fh >>> (k * 4)) & 15) / 15;
          if (f(0) > P.flake[2]) continue;
          const cs = (a + 0.2 + 0.6 * f(1)) * A, cy = (b + 0.2 + 0.6 * f(2)) * B, L = 0.8 + 1.8 * f(3), sl = (f(4) - 0.5) * 1.4;
          if (Math.abs(sc - cs) > L / 2 || Math.abs(y - (cy + sl * (sc - cs))) >= YL / 2) continue;
          return { dd: f(5) < cg[0] / Math.max(0.01, cg[0] + cg[1]) ? 0.03 : 0.065, w: 0.42, h: 0.045 + 0.03 * f(6), top: 0.5 + 0.4 * f(7), off: 0 };
        }
      }
      if (cg && this.T._patch && this.T.W.cliffPatch.scatter) {
        const q = this.patchHold(x * -nz + z * nx, y, 'nub');
        if (!q) return null;
        const g = q.g, u = (g >>> 24) / 255, top = 0.5 + 0.4 * (((g >>> 20) & 7) / 7);
        // (a sloper now and then: wide and shallow; else a knob of any size from two fingers to a hand and a half)
        if ((g & 7) === 0) return { dd: 0.03, w: 0.3 + 0.12 * (((g >>> 12) & 15) / 15), h: 0.05 + 0.03 * (((g >>> 6) & 3) / 3), top, off: q.off };
        return { dd: u < cg[0] ? 0.03 : u < cg[0] + cg[1] ? 0.065 : 0.11, w: ((g >>> 3) & 7) === 0 ? 0.075 : 0.1 + 0.3 * (((g >>> 12) & 15) / 15), h: 0.06 + 0.16 * (((g >>> 6) & 7) / 7), top, off: q.off };
      }
      const dn = cg && !this.T._cliffOff && (this.T._patch ? this.T.W.cliffPatch.nub : this.T.W.cliffDense), sc0 = cg && this.T._scat;
      const cn = cg && this.T._cn && !this.T._patch, sp = (!cg && this.sparse(x, z)) || sc0, sx = sp ? 1.9 : 0.9, sy = sp ? 2.3 : cn ? 0.7 : dn ? dn[2] : 1.2;
      // (in a patch each row of knobs set along by its own amount, so the knobs of one row never stand over those of the
      // next: no columns)
      const iy = Math.floor(y / sy), so = cg && this.T._patch ? PA.hash01(this.seed ^ 0x2c1b3c6d, iy) * sx : 0;
      const sc = x * -nz + z * nx + so, is = Math.floor(sc / sx);
      const h = PA.hashInt(PA.hashInt(is * 2654435761, iy * 40503), this.seed ^ 0x27d4eb2f);
      if ((h & 255) > (sc0 ? 120 : cn ? 215 : dn ? dn[3] : 90)) return null;
      const ps = (is + 0.3 + 0.4 * (((h >>> 8) & 255) / 255)) * sx, py = (iy + 0.25 + 0.5 * (((h >>> 16) & 255) / 255)) * sy;
      if (Math.abs(sc - ps) >= 0.25 || Math.abs(y - py) >= YL / 2) return null;
      const q = (h >>> 24) & 255, g = PA.hashInt(h, 0x6c8e9cf5), top = 0.6 + 0.25 * (((g >>> 20) & 7) / 7);
      if ((g & 7) === 0) return { dd: q < 128 ? 0.03 : 0.05, w: 0.3 + 0.14 * (((g >>> 12) & 15) / 15), h: 0.045 + 0.02 * (((g >>> 6) & 3) / 3), top, off: sc - ps };
      return {
        dd: cg ? (q < 256 * cg[0] ? 0.03 : q < 256 * (cg[0] + cg[1]) ? 0.065 : 0.11) : q < 90 ? 0.03 : q < 185 ? 0.065 : 0.11, w: ((g >>> 3) & 7) === 0 ? 0.075 : 0.12 + 0.24 * (((g >>> 12) & 15) / 15),
        h: (this.T._patch ? 0.06 + 0.14 * (((g >>> 6) & 3) / 3) : 0.07 + 0.07 * (((g >>> 6) & 3) / 3)), top, off: sc - ps,
      };
    }
    // where the first hold is out of reach from the ground: jump for it, or kick off the wall
    blankFoot(x, z) { return this.M.n2(x / 17 + 40.5, z / 17 - 0.5) > this.T.blankCut + 2 * this.T.easy(x, z); }
    lean(x, z) { return clamp(0.1 + 0.8 * this.N.n2(x / 55 - 13, z / 55 + 6), 0, 0.85) * (1 - 0.6 * this.T.easy(x, z)); }

    // r: how far up the riser (0 at its foot, 1 at its top); base: the height of its foot; the rest from SHAPES: how
    // far it leans, how rough it is, whether it is broken into blocks or fluted in columns
    face(x, y, z, r, base, nx, nz, ln, rg, jt, fl) {
      const rr = clamp(r, 0, 1);
      let d = this.lean(x, z) * ln * Math.pow(rr, 1.6) + 0.22 * rg * this.M.n2(x / 2.7 + 3, z / 2.7 - 1);
      // (T.cliffForm: blocks standing proud and scoops cut in, at a crag's rests: W.cliffForms)
      if (this.T.W && this.T.W.cliffForms) { const f = this.T.cliffForm(x, y, z, nx, nz); if (f) return d + f; }
      // blocks and columns run the full height of the face, so neither leaves anything to stand on
      if (jt > 0.01 || fl > 0.01) {
        const sc = x * -nz + z * nx;
        if (jt > 0.01) { const b = Math.floor(sc / 2.3 + 0.7 * this.M.n2(x / 9 + 2, z / 9 - 5)); d += jt * 0.32 * ((PA.hashInt(b, this.seed ^ 0x3c6ef372) & 3) / 3 - 0.5); }
        if (fl > 0.01) { const u = sc / 1.1 + 0.4 * this.M.n2(x / 6 - 1, z / 6 + 4); d += fl * 0.2 * (Math.abs(u - Math.floor(u) - 0.5) * 4 - 1); }
      }
      if (r > 0.03 && r < 0.96) {
        const foot = y - base < 2.7 && this.blankFoot(x, z);
        let pk;
        if (!foot && (pk = this.pocket(x, y, z, nx, nz))) d -= 0.62 * pk;
        else if (r > 0.08 && this.seam(x, y, z)) d -= 0.62;
      }
      return d;
    }
  }

  class Terrain {
    constructor(seed) {
      this.seed = seed >>> 0;
      this.N = new PA.Noise(this.seed);
      this.M = new PA.Noise(PA.hashInt(this.seed, 77));
      const r = new PA.RNG(PA.hashInt(this.seed, 5));
      this.dip = [r.range(-0.05, 0.05), r.range(-0.05, 0.05)];
      // (a world's sheet may lay its beds flatter, W.dip: on a broad island the full dip sets a tier's cliff a long way up or down the hill)
      if (this.W && this.W.dip != null) { this.dip[0] *= this.W.dip; this.dip[1] *= this.W.dip; }
      this.B0 = new Float64Array(80); this.BH = new Float64Array(80); this.BT = new Float64Array(80);
      const sa = r.range(0, Math.PI * 2);
      this.sh = [Math.cos(sa) * 130, Math.sin(sa) * 130];
      this._g = new Float64Array(BARE + 1); this._sp = new Float64Array(SHAPE_KEYS.length);
      // (the waymarks, where a terrain of this seed laid out before found them, handed back so they are not looked for
      // again (Terrain.KNOWN, as the region is given it, known.marks: the build's bake, tools/bake.js); and with them the
      // ways over the fissures worked out while it was laid out, which come out otherwise when worked out after it)
      {
        const k = Terrain.KNOWN; Terrain.KNOWN = null;
        this._knownMarks = (k && k.marks) || null;
        if (k && k.marks && k.crossings) this._xr = new Map(JSON.parse(JSON.stringify(k.crossings)));
      }
      { const t = Terrain.TAPE; Terrain.TAPE = null; this._tape = t === 'rec' ? { v: new Float64Array(1 << 18), i: 0, depth: 0, play: false } : t ? { v: t, i: 0, depth: 0, play: true } : null; }
      // the bands are drawn for a guess at the summit's height, and drawn again once it is known, so that the wide
      // bands of the terraces fall where the terraces are
      this.top = 280; this.pads = [];
      this.bands(); this.findSummit();
      this.pads = []; this.bands(); this.findSummit();
      this.findStart(r);
      this.findMarks(new PA.RNG(PA.hashInt(this.seed, 61)));
      // (from here on nothing the ground depends on changes: it is kept by the column, heightG)
      // (and the boulders' tops found so far, from ground asked at points of its own while the mountain was still being
      // laid out, are found again from the columns: so they are the same whoever lays it out, and however: heightX's tape)
      this._paged = true; this._blkC = null;
      // (and so is whatever else a kind of mountain kept, worked out from ground asked for at points of its own)
      if (this.forgetLaidOut) this.forgetLaidOut();
      this.C = new Cliff(this);
      this.ruins = PA.Ruins ? new PA.Ruins(this) : null;
    }

    // the bands of the strata, bottom up: where each starts and how tall it is, and how much of each is hillside and
    // how much is cliff: some bands are nearly all cliff, others a long slope with a riser at its top. Every riser is
    // still too tall to get up without hands. Through the terraces the bands are taller, so their benches are wider.
    bands() {
      const rb = new PA.RNG(PA.hashInt(this.seed, 31));
      let at = -7.6;
      for (let i = 0; i < 80; i++) {
        const a = rb.chance(0.4), r1 = rb.range(0, 1), b = rb.chance(0.3), r2 = rb.range(0, 1), t = (at + 4) / this.top;
        let bh, bt;
        if (i === 0) { bh = 7.6; bt = 0.1; }
        else if (t > 0.12 && t < 0.34) { bh = 11 + 5 * r1; bt = 0.25 + 0.12 * r2; }
        else {
          bh = a ? lerp(6.2, 9.4, r1) : lerp(9, 15, r1);
          const most = 1 - 5 / bh;
          bt = most < 0.3 || b ? lerp(0.06, 0.14, r2) : lerp(0.3, most, r2);
        }
        this.B0[i] = at; this.BH[i] = bh; this.BT[i] = bt;
        at += bh;
      }
    }

    // How the cliffs are shaped about (x, z) at height h: SHAPES, blended across the edges of the stretches
    shapeAt(x, h, z) {
      const o = this._sp, t = h / this.top, S = this.summit, st = this.start, SV = this.shapeV, TIERS = this.shapeTiers || Terrain.TIERS;
      const fl = S && st ? smoothstep(0.12, 0.38, Math.sin(Math.atan2(z - S.z, x - S.x) - st.a)) : 0;
      o.fill(0);
      let prev = 1;
      for (let i = 0; i < TIERS.length; i++) {
        const nxt = i + 1 < TIERS.length ? smoothstep(TIERS[i + 1][0] - 0.025, TIERS[i + 1][0] + 0.025, t) : 0, w = prev - nxt;
        prev = nxt;
        if (w <= 0) continue;
        const A = SV[TIERS[i][1]], B = TIERS[i].length > 2 ? SV[TIERS[i][2]] : A, wa = w * (1 - fl), wb = w * fl;
        for (let k = 0; k < A.length; k++) o[k] += A[k] * wa + B[k] * wb;
      }
      return o;
    }

    // ------------------------------------------------------------ the heightfield
    base(x, z) {
      const N = this.N;
      const wx = 70 * N.n2(x / 320 + 11.3, z / 320 - 4.1) + 14 * N.n2(x / 90 - 3.3, z / 90 + 1.7);
      const wz = 70 * N.n2(x / 320 - 7.7, z / 320 + 21.9) + 14 * N.n2(x / 90 + 8.8, z / 90 - 6.6);
      const X = x + wx, Z = z + wz, r = Math.sqrt(X * X + Z * Z) + 1e-6;
      // lobes: the massif reaches further along some bearings than others
      const lobe = 1 + 0.28 * N.n2((X / r) * 1.4 + 5.5, (Z / r) * 1.4 - 2.5) + 0.12 * N.n2((X / r) * 3.1 - 9.2, (Z / r) * 3.1 + 4.4);
      const t = r / (RAD * lobe);
      const ridge = N.ridged2(X / 120 + 3.1, Z / 120 + 8.4, 4);
      const body = Math.pow(Math.max(0, 1 - t), 1.35);
      // a shoulder: a second, lower top somewhere on the flank
      const sx = X - this.sh[0], sz = Z - this.sh[1], sh = 0.4 * Math.exp(-(sx * sx + sz * sz) / (2 * 70 * 70));
      const h = PEAK * (body + sh * Math.min(1, body * 3)) * (0.68 + 0.5 * ridge) + 7 * N.fbm2(x / 55 + 2.2, z / 55 - 6.1, 3) * (0.35 + body) - 9 * smoothstep(0.88, 1.2, t) + 1.5;
      // through the terraces the massif eases off, so their benches run wider
      return h - 18 * smoothstep(0.1 * this.top, 0.34 * this.top, h);
    }

    // The massif as the ground reads it: base() on a lattice BL apart, each point worked out when first wanted and kept,
    // and read between by Catmull-Rom (the massif has nothing finer than a dozen metres). The ground asks nine times
    // for every height, at points of its own, so this is most of what a height costs. Past the lattice's edge, a
    // kilometre out, base() itself.
    baseL(x, z) {
      const L = this._bl || (this._bl = new Float64Array(BLN * BLN).fill(NaN));
      const u = x / BL + BLN / 2, v = z / BL + BLN / 2, i = Math.floor(u), j = Math.floor(v);
      if (!(i >= 1 && j >= 1 && i < BLN - 2 && j < BLN - 2)) return this.base(x, z);
      const t = u - i, w = v - j, t2 = t * t, t3 = t2 * t, w2 = w * w, w3 = w2 * w;
      const a0 = -0.5 * t3 + t2 - 0.5 * t, a1 = 1.5 * t3 - 2.5 * t2 + 1, a2 = -1.5 * t3 + 2 * t2 + 0.5 * t, a3 = 0.5 * t3 - 0.5 * t2;
      let s = 0;
      for (let b = -1; b <= 2; b++) {
        const k = (j + b) * BLN + i - 1;
        let p0 = L[k], p1 = L[k + 1], p2 = L[k + 2], p3 = L[k + 3];
        if (p0 !== p0) p0 = L[k] = this.base((i - 1 - BLN / 2) * BL, (j + b - BLN / 2) * BL);
        if (p1 !== p1) p1 = L[k + 1] = this.base((i - BLN / 2) * BL, (j + b - BLN / 2) * BL);
        if (p2 !== p2) p2 = L[k + 2] = this.base((i + 1 - BLN / 2) * BL, (j + b - BLN / 2) * BL);
        if (p3 !== p3) p3 = L[k + 3] = this.base((i + 2 - BLN / 2) * BL, (j + b - BLN / 2) * BL);
        const r = a0 * p0 + a1 * p1 + a2 * p2 + a3 * p3;
        s += r * (b === -1 ? -0.5 * w3 + w2 - 0.5 * w : b === 0 ? 1.5 * w3 - 2.5 * w2 + 1 : b === 1 ? -1.5 * w3 + 2 * w2 + 0.5 * w : 0.5 * w3 - 0.5 * w2);
      }
      return s;
    }

    // which band a height (with the dip) falls in
    bandOf(v) {
      let n = clamp(Math.floor((v + 7.6) / 10), 0, 79);
      while (n > 0 && v < this.B0[n]) n--;
      while (n < 79 && v >= this.B0[n] + this.BH[n]) n++;
      return n;
    }

    // one octave of gullies: stripes across the downhill direction (dx, dz), blended from jittered cell pivots.
    // Returns [height in -1..1, d/dx, d/dz] (per cell unit) in this._o.
    gully(px, pz, dx, dz) {
      const ix = Math.floor(px), iz = Math.floor(pz), cut = Math.exp(-4.5);
      let c = 0, s = 0, w = 0;
      // every pivot within reach (1.5 cells): fewer, and the height jumps where a pivot drops out
      // (a pivot lies somewhere in its cell: the column and the row of cells too far off whatever it is are left out)
      const fx = px - ix, fz = pz - iz, i0 = fx < 0.5 ? -2 : -1, i1 = fx > 0.5 ? 2 : 1, j0 = fz < 0.5 ? -2 : -1, j1 = fz > 0.5 ? 2 : 1;
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const cx = ix + i, cz = iz + j, h = PA.hashInt(cx * 7919 + cz * 104729, this.seed);
        const ox = px - cx - (h & 1023) / 1023, oz = pz - cz - ((h >>> 10) & 1023) / 1023;
        const d2 = ox * ox + oz * oz;
        if (d2 >= 2.25) continue;
        const wt = Math.exp(-2 * d2) - cut;
        if (wt <= 0) continue;
        const ph = (ox * dx + oz * dz) * TAU;
        c += Math.cos(ph) * wt; s += Math.sin(ph) * wt; w += wt;
      }
      const o = this._o || (this._o = new Float64Array(3));
      if (w <= 0) { o[0] = o[1] = o[2] = 0; return o; }
      c /= w; s /= w;
      const len = Math.hypot(c, s) + 1e-9, k = Math.min(1, len * 2) / len;
      c *= k; s *= k;
      o[0] = c; o[1] = -s * TAU * dx; o[2] = -s * TAU * dz;
      o.s = s;
      return o;
    }

    // Height and slope: out = [h, dh/dx, dh/dz, ...]. The ground is worked out once per column of the world (the cell
    // XZ across that (x, z) is in, at its middle: heightX) and kept, in pages PGN cells a side; whoever asks is told what
    // its column has. The rock is built a column at a time from exactly these, so this is the ground as it stands, and
    // the tiles, the courses, the benches and whatever is built all read the same pages rather than each working the
    // ground out again at points of its own. (Two sets: with the boulders and, _inBlk, without. Not while the mountain
    // is still being laid out, when what the ground depends on is still changing.)
    heightG(x, z, out) {
      out = out || this._g;
      if (!this._paged) return this.heightX(x, z, out);
      const ci = Math.floor(x / XZ), cj = Math.floor(z / XZ), pi = Math.floor(ci / PGN), pj = Math.floor(cj / PGN), key = (pi + 4096) * 8192 + (pj + 4096);
      const S = this._inBlk ? this._pgB || (this._pgB = { m: new Map(), last: null, n: 0 }) : this._pgA || (this._pgA = { m: new Map(), last: null, n: 0 });
      let P = S.last;
      if (!P || P.key !== key) {
        P = S.m.get(key);
        if (!P) {
          // (the page least lately read is let go of: it can always be worked out again, the same)
          // (its arrays go to the new page: nothing is thrown away for the collector to find)
          if (S.m.size >= (this._inBlk ? PGCB : PGC)) { let old = null; for (const q of S.m.values()) if (!old || q.at < old.at) old = q; S.m.delete(old.key); old.has.fill(0); old.key = key; P = old; }
          else P = { key, v: new Float64Array(PGN * PGN * this._g.length), has: new Uint8Array(PGN * PGN), at: 0 };
          S.m.set(key, P);
        }
        P.at = ++S.n; S.last = P;
      }
      const NG = this._g.length, c = (cj - pj * PGN) * PGN + (ci - pi * PGN), o = c * NG, v = P.v;
      if (!P.has[c]) {
        this.heightX((ci + 0.5) * XZ, (cj + 0.5) * XZ, out);
        // (working it out may have read other pages, and this one's arrays may have gone to another meanwhile)
        if (P.key === key) { for (let k = 0; k < NG; k++) v[o + k] = out[k]; P.has[c] = 1; }
        return out;
      }
      for (let k = 0; k < NG; k++) out[k] = v[o + k];
      return out;
    }
    // The ground worked out at (x, z): heightC. While a terrain is being laid out it may keep a tape of every answer in
    // the order asked (Terrain.TAPE 'rec'), or be handed one kept from the same terrain made before (snap.js) and read
    // its answers off it instead of working them out: the laying out asks the same questions in the same order every
    // time, and nearly all it costs is the answers. (Only what is asked from outside: what working one answer out asks
    // in turn is not on the tape. A question that is not the tape's next ends the tape: worked out from there on.)
    heightX(x, z, out) {
      const tp = this._tape;
      if (!tp || tp.depth) return this.heightC(x, z, out);
      out = out || this._g;
      const NG = this._g.length, W = NG + 3, o = tp.i * W;
      if (tp.play) {
        const v = tp.v;
        if (o + W <= v.length && v[o] === x && v[o + 1] === z && v[o + 2] === (this._inBlk ? 1 : 0)) { for (let k = 0; k < NG; k++) out[k] = v[o + 3 + k]; tp.i++; return out; }
        this._tape = null;
        return this.heightC(x, z, out);
      }
      tp.depth = 1;
      try { this.heightC(x, z, out); } finally { tp.depth = 0; }
      if (o + W > tp.v.length) { const v = new Float64Array(tp.v.length * 2); v.set(tp.v); tp.v = v; }
      const v = tp.v;
      v[o] = x; v[o + 1] = z; v[o + 2] = this._inBlk ? 1 : 0;
      for (let k = 0; k < NG; k++) v[o + 3 + k] = out[k];
      tp.i++;
      return out;
    }
    // the tape as kept so far (null: none kept, or one handed in that did not fit), and no more of it
    tapeEnd() {
      const tp = this._tape;
      this._tape = null;
      if (!tp) return null;
      return tp.play ? (tp.i > 0 ? tp.v : null) : tp.v.slice(0, tp.i * (this._g.length + 3));
    }
    heightC(x, z, out) {
      out = out || this._g;
      const e = 0.75;
      let h = this.baseL(x, z);
      let gx = (this.baseL(x + e, z) - this.baseL(x - e, z)) / (2 * e), gz = (this.baseL(x, z + e) - this.baseL(x, z - e)) / (2 * e);

      // erosion: gullies, finer and finer, each confined by the last
      const fadeT = clamp(h / this.top, 0, 1) * 2 - 1;
      let cell = 44, amp = this.erode, mask = ease_out(Math.hypot(gx, gz) * 1.4), hs = h, gsx = gx, gsz = gz;
      // the gullies are steered by the slope of the massif taken over a few metres: at the crease of an arête the
      // slope turns at once, and stripes steered by it there would fray the rock into needles
      const E = 6, sgx = this.baseL(x + E, z) - this.baseL(x - E, z), sgz = this.baseL(x, z + E) - this.baseL(x, z - E);
      const bl = Math.hypot(sgx, sgz) || 1, bdx = -sgz / bl, bdz = sgx / bl;
      // and where the massif is nearly flat (tops, saddles) there is no downhill to steer by: no gullies
      mask *= smoothstep(0.1, 0.35, bl / (2 * E));
      for (let oct = 0; oct < 4; oct++) {
        // the bands follow the coarse gullies only: the fine ones would fray the risers into needles
        if (oct === 1) { hs = h; gsx = gx; gsz = gz; }
        const gl = Math.hypot(gx, gz);
        if (gl > 1e-5 && mask > 1e-3) {
          const o = this.gully(x / cell, z / cell, bdx, bdz);
          h += amp * lerp(fadeT, o[0], mask);
          gx += amp * mask * o[1] / cell; gz += amp * mask * o[2] / cell;
          mask = pow_inv(mask, 1.5) * ease_out(Math.abs(o.s) * 1.6);
        } else h += amp * fadeT * (1 - mask);
        cell *= 0.5; amp *= 0.5;
      }

      // bands: above the shore the mountain is cut into bands of strata, each a stretch of hillside (anything from a
      // ledge to a long slope) with a riser at its top. A riser is a step in the height, so there is no ramp up it:
      // only rock face. The bands follow the bedding (contours of the coarse height plus a gentle dip). Each band's
      // height and its share of slope are drawn once for the whole mountain, so they do not drift from place to place.
      const v = hs + this.dip[0] * x + this.dip[1] * z, n = this.bandOf(v), bh = this.BH[n];
      const U = n + (v - this.B0[n]) / bh, f = U - n;
      // (W.hillsTer [from, to]: the heights over which the bands come in; below them the ground is one ramp of soil)
      const HT = this.W && this.W.hillsTer, ter = HT ? smoothstep(HT[0], HT[1], h) : smoothstep(3, 7, h);
      let drop = ter * (1 - this.BT[n]) * bh;
      const gU = Math.hypot(gsx + this.dip[0], gsz + this.dip[1]) / bh, dfx = (gsx + this.dip[0]) / bh, dfz = (gsz + this.dip[1]) / bh;
      // (all of it only where there is a riser: hillside, the shore and the sea floor are left as they lie)
      const sp = this.shapeAt(x, hs, z), rw = smoothstep(2.5, 4.5, drop), rise = rw * (bh - drop), gu = Math.max(gU, 1e-3);
      // Near a riser, on either side of it, the finer gullies are smoothed away: its top is level and nothing narrow
      // stands on its lip, and (the same on both sides) the riser keeps its full height.
      const near = Math.min(f, 1 - f) / gu, m = lerp(1, sp[SH.gully] * lerp(sp[SH.fine], 1, smoothstep(0.5, sp[SH.cap] + 4, near)), rw);
      let dh = -(h - hs) * (1 - m);
      gx -= (gx - gsx) * (1 - m); gz -= (gz - gsz) * (1 - m);
      // and the bench is level for a way back from the lip, rising after that toward the next riser's foot: in the
      // terraces in level steps (sh) high, and in the vents in columns standing at a few heights
      const c = clamp(sp[SH.cap] * gu, 0, 0.4), cf = clamp(1.5 * gu, 0, 0.25), stw = sp[SH.step], ns = rise > 0.6 ? Math.max(1, Math.round(rise / (sp[SH.sh] + 0.15 * this.M.n2(x / 40 + 3, z / 40)))) : 0;
      const wob = ns ? (0.4 / ns) * this.M.n2(x / 11 - 7, z / 11 + 2) : 0;
      const prof = (ff) => {
        if (ff <= c) return 0;
        const u = Math.min(1, (ff - c) / (1 - c));
        if (!(stw > 0.01 && ns)) return u;
        // (the last step up ends a body's width or two short of the next riser's foot, so it never makes a corner there)
        const us = Math.min(1, (ff - c) / Math.max(0.05, 1 - c - cf));
        return lerp(u, Math.ceil(clamp(us + wob * (1 - us), 0, 1) * ns - 1e-9) / ns, stw);
      };
      const pf = prof(f);
      dh -= rise * (f - pf);
      // A world may roll its ground over the bands (TerrainC.roll): the same smooth rise and fall on both sides of every
      // riser, so the risers wander up and down with it but none is any shorter, and their lines are where they were.
      const rl = this.roll ? this.roll(x, z, h) : null, R0 = rl ? rl[0] : 0, R1 = rl ? rl[1] : 0, R2 = rl ? rl[2] : 0;
      // (the slope given out stays the hillside's own, levelled or not, so it still says which way is up)
      for (let q = 0; q < 2; q++) {
        const w = sp[q ? SH.joint : SH.cols];
        if (w < 0.01) continue;
        // the nearest column (or block): the whole of it stands at the height its middle would, raised by a few steps
        const S = q ? 2.4 : 1.4, ci = Math.floor(x / S), cj = Math.floor(z / S);
        let bd = 1e9, bx = 0, bz = 0, bhsh = 0;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
          const hh = PA.hashInt((ci + a) * 92837111 + q, (cj + b) * 689287499 + this.seed), px = (ci + a + 0.2 + 0.6 * ((hh & 255) / 255)) * S, pz = (cj + b + 0.2 + 0.6 * (((hh >>> 8) & 255) / 255)) * S;
          const d = (px - x) * (px - x) + (pz - z) * (pz - z);
          if (d < bd) { bd = d; bx = px; bz = pz; bhsh = hh; }
        }
        const fc = f + (bx - x) * dfx + (bz - z) * dfz;
        if (fc <= 0 || fc >= 1) continue;
        // never close to a riser's foot (which would make it shorter) nor at a lip
        const safe = Math.min(smoothstep(1.0, 2.0, Math.min(f, fc) / gu), smoothstep(2.25, 3.25, (1 - Math.max(f, fc)) / gu));
        if (safe <= 0) continue;
        const patch = q ? 1 : smoothstep(-0.15, 0.2, this.M.n2(bx / 17 + 9.5, bz / 17 - 3.5));
        const lv = (bhsh >>> 16) & 3, extra = q ? [0, 0.5, 0.75, 1.0][lv] : [0, 0.5, 1.0, 1.5][lv] * patch;
        // (a column's top is level, at the rolling of its middle)
        dh += w * safe * (rise * (prof(fc) - pf) + extra * rw + (rl ? this.roll(bx, bz, h)[0] - R0 : 0));
      }
      // the blocks (BLOCKS): the one belonging to this cell of the grid, if (x, z) is inside it. The taller it is, the
      // further from the foot of the riser above, so it is never a step up the riser.
      let blk = 0;
      if (sp[SH.blk] > 0.01 && rw > 0.5) {
        const S = BLOCKS.cell, ci = Math.floor(x / S), cj = Math.floor(z / S);
        const hh = PA.hashInt(ci * 73856093 + 5, cj * 19349663 + this.seed), u = (k) => ((hh >>> (4 * k)) & 15) / 15;
        // thick fields and open ground: the chance a cell has a block follows a broad noise
        const field = smoothstep(-0.55, 0.15, this.M.n2(ci * S / 23 - 4.5, cj * S / 23 + 7.5) + sp[SH.blk] - 0.4);
        if (PA.hashInt(ci * 2654435761 + 11, cj * 40503 + this.seed) % 1000 < 1000 * field * Math.min(1, sp[SH.blk] * 2)) {
          // a boulder 1.5 to 2.75 m across, or now and then a wall 3 m long and a metre thick
          const wall = u(0) < 0.22, alongX = u(1) < 0.5;
          let hx = wall ? 1.5 : 0.75 + 0.625 * u(2), hz = wall ? 0.5 : 0.75 + 0.625 * u(3);
          if (wall && !alongX) { const t = hx; hx = hz; hz = t; }
          const cx = (ci + 0.5) * S + (u(4) - 0.5) * (S - 2 * hx - 0.2), cz = (cj + 0.5) * S + (u(5) - 0.5) * (S - 2 * hz - 0.2);
          if (Math.abs(x - cx) < hx && Math.abs(z - cz) < hz) {
            const fc = f + (cx - x) * dfx + (cz - z) * dfz;
            // never near a riser's foot nor its lip, on any corner of it
            let lo = 1, hi = 0;
            for (const [ax, az] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]]) { const fq = f + (cx + ax - x) * dfx + (cz + az - z) * dfz; lo = Math.min(lo, fq); hi = Math.max(hi, fq); }
            const r = BLOCKS.rise[(hh >>> 24) & 7] - (wall ? 0.25 * ((hh >>> 27) & 1) : 0);
            if (!this._inBlk && lo > 0 && hi < 1 && lo / gu > 1.5 && (1 - hi) / gu > 1.0 + 1.25 * r) {
              const top = this.blockTop(ci, cj, cx, cz, hx, hz, r);
              if (top === top) { dh = top + drop * f - h; blk = 1; }
            }
          }
        }
      }
      // (a block's top was found with the rolling already under it)
      if (rl && !blk) { dh += R0; gx += R1; gz += R2; }
      h += dh;
      const h0 = h, gx0 = gx, gz0 = gz;
      // the summit and the shore where the climb begins are flattened into something to stand on
      let pw = 0, py = 0;
      for (const P of this.pads) {
        const d = Math.hypot(x - P.x, z - P.z);
        if (d >= P.r) continue;
        const w = smoothstep(P.r, P.r * 0.4, d);
        if (w > pw) { pw = w; py = P.y; }
      }
      drop *= 1 - pw;
      h = lerp(h0 - drop * f, py, pw);
      gx = (gx0 - (drop * (gsx + this.dip[0])) / bh) * (1 - pw); gz = (gz0 - (drop * (gsz + this.dip[1])) / bh) * (1 - pw);
      out[0] = h; out[1] = gx; out[2] = gz;
      // what a tile needs to cut the risers itself: the height before terracing, the band coordinate, the drop
      out[3] = lerp(h0, py, pw); out[4] = U; out[5] = drop; out[6] = gU; out[7] = bh;
      for (let k = 0; k < sp.length; k++) out[8 + k] = sp[k];
      out[BLK] = blk;
      out[LAID] = 0;
      const dl = Math.hypot(dfx, dfz) || 1;
      out[UDIR] = dfx / dl; out[UDIR + 1] = dfz / dl;
      out[BARE] = 0;
      return out;
    }
    height(x, z) { return this.heightG(x, z)[0]; }

    // the top of a block (BLOCKS) of the cell (ci, cj), r over the ground at its middle: on a slope it is lower over the
    // ground uphill and taller downhill, but more than a step over the highest of the ground round it and no taller
    // over the lowest than a kick and a catch reach; or NaN where the ground is too uneven for that
    blockTop(ci, cj, cx, cz, hx, hz, r) {
      const C = this._blkC || (this._blkC = new Map()), k = ci * 100003 + cj;
      let v = C.get(k);
      if (v !== undefined) return v;
      if (C.size > 4096) C.clear();
      const o = this._gb || (this._gb = new Float64Array(this._g.length));
      this._inBlk = true;
      let lo = 1e9, hi = -1e9, mid = 0;
      for (const [a, b] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const y = this.heightG(cx + a * (hx + 0.25), cz + b * (hz + 0.25), o)[0];
        if (!a && !b) mid = y;
        lo = Math.min(lo, y); hi = Math.max(hi, y);
      }
      this._inBlk = false;
      v = Math.max(mid + r, hi + 0.6);
      if (v - lo > 2.85) v = NaN;
      C.set(k, v);
      return v;
    }

    findSummit() {
      let best = -1e9, bx = 0, bz = 0;
      const half = (this.W && this.W.summitHalf) || 160;
      for (let x = -half; x <= half; x += 6) for (let z = -half; z <= half; z += 6) { const h = this.height(x, z); if (h > best) { best = h; bx = x; bz = z; } }
      const cx = bx, cz = bz;
      for (let x = cx - 6; x <= cx + 6; x += 1) for (let z = cz - 6; z <= cz + 6; z += 1) { const h = this.height(x, z); if (h > best) { best = h; bx = x; bz = z; } }
      this.summit = { x: bx, z: bz, y: best - 1.2 };
      this.top = best;
      // (the massif reads the top's height: its lattice is begun again)
      this._bl = null; this._blkC = null;
      this.pads.push({ x: bx, z: bz, y: best - 1.2, r: 9 });
    }

    // the climb starts on the shore, on a random side, looking up at the summit
    findStart(r) {
      const S = this.summit;
      for (let tries = 0; tries < 24; tries++) {
        const a = r.range(0, TAU), dx = Math.cos(a), dz = Math.sin(a);
        let d = 40;
        while (d < 600 && this.height(S.x + dx * d, S.z + dz * d) > 1.2) d += 2;
        if (d >= 600) continue;
        while (d > 40 && this.height(S.x + dx * d, S.z + dz * d) < 3) d -= 0.5;
        const x = S.x + dx * d, z = S.z + dz * d, g = this.heightG(x, z);
        if (Math.hypot(g[1], g[2]) > 0.8 && tries < 20) continue;
        this.start = { x, z, y: g[0], a };
        this.pads.push({ x, z, y: Math.max(2.2, g[0]), r: 4 });
        return;
      }
      this.start = { x: S.x + 200, z: S.z, y: 3, a: 0 };
    }

    // Waymarks: a chain of things built high on the mountain, each a stage of the climb, each higher than the last. Each
    // stands toward the outer edge of a bench, where the ground round about falls away, so it shows against the sky
    // from below and a long way off (and the renderer draws it, and its fire or lamps, from anywhere on the mountain), near the line from the last one up toward the summit but
    // wandering from side to side. What each one is, ruins.js builds (and the renderer lights) from what is kept here:
    // { x, z, y (the ground), kind, n (its place in the chain), tone }.
    findMarks(r) {
      if (this._knownMarks) { this.marks = this._knownMarks.map((m) => ({ x: m.x, z: m.z, y: m.y, kind: m.kind, n: m.n, tone: m.tone })); return; }
      const S = this.summit, st = this.start, out = [], KINDS = this.markKinds || ['tower', 'tree', 'arch', 'stele'];
      for (let i = KINDS.length - 1; i > 0; i--) { const j = r.int(0, i); [KINDS[i], KINDS[j]] = [KINDS[j], KINDS[i]]; }
      const FR = [0.15, 0.31, 0.47, 0.63, 0.79];
      let px = st.x, pz = st.z, py = st.y, side = r.sign();
      for (let n = 0; n < FR.length; n++) {
        // (W.aim: where a world's way makes for from its nth mark, when not straight for the summit)
        const aim = this.W && this.W.aim ? this.W.aim(this, n) : S;
        const want = st.y + (S.y - st.y) * FR[n], dx = aim.x - px, dz = aim.z - pz, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
        side = r.chance(0.7) ? -side : side;
        if (this.markSide) side = this.markSide(px, pz, dx, dz, want, side);
        let best = null, bs = -1e9;
        const found = [];
        // look for the best place near the height wanted; if there is none, settle for less
        // (markWide: how far to one side of the line to the summit a mark may stand; a world may keep its way straighter)
        for (let k = 0; k < 1000; k++) {
          const lax = k >= 400 ? 1 : 0, t = r.range(0.05, 0.95), w = side * r.range(0, (this.markWide || 45) + 20 * lax) + r.range(-15, 15);
          const x = px + dx * t - uz * w, z = pz + dz * t + ux * w, g = this.heightG(x, z);
          if (Math.abs(g[0] - want) > 25 + 20 * lax || g[0] < py + 15 || g[5] < this.markDrop || Math.hypot(g[1], g[2]) > 0.6 + 0.4 * lax || this.nearPad(x, z, 16)) continue;
          // room on the bench: the riser above well back, the edge below a few steps off
          const f = g[4] - Math.floor(g[4]), gu = Math.max(1e-3, g[6]), above = (1 - f) / gu, below = f / gu;
          if (above < 5.5 - lax || below < 3.5 || below > 10 + 8 * lax) continue;
          if (this.crevasseAt(x, z).hw > 0 || out.some((m) => Math.hypot(m.x - x, m.z - z) < 40)) continue;
          if (this.markFits && !this.markFits(x, z)) continue;
          // how far it stands out over what is round it, as seen from below
          let ring = 0;
          for (let q = 0; q < 8; q++) ring += this.height(x + Math.cos(q * 0.785) * 22, z + Math.sin(q * 0.785) * 22);
          const score = g[0] - ring / 8 - Math.abs(g[0] - want) * 0.3 - below * 0.4 - 10 * lax;
          found.push({ x, z, y: g[0], score });
          if (score > bs) { bs = score; best = { x, z }; }
        }
        if (!best) continue;
        // the best of those whose top can be seen from the last mark, or from a few steps below it (or from the shore)
        found.sort((p, q) => q.score - p.score);
        const pg = this.heightG(px, pz), pl = Math.hypot(pg[1], pg[2]) || 1, eyes = [[px, pz]];
        for (const d of [3, 6]) eyes.push([px - (pg[1] / pl) * d, pz - (pg[2] / pl) * d]);
        for (let q = 0; q < Math.min(60, found.length); q++) {
          const c = found[q];
          if (c.score < bs - 30) break;
          if (eyes.some(([ex, ez]) => this.sees(ex, this.height(ex, ez) + 1.6, ez, c.x, c.y + 12, c.z))) { best = c; break; }
        }
        const x = Math.round(best.x / XZ) * XZ, z = Math.round(best.z / XZ) * XZ;
        out.push({ x, z, y: this.height(x, z), kind: KINDS[out.length % KINDS.length], n: out.length, tone: r.int(0, 7) });
        px = x; pz = z; py = out[out.length - 1].y;
      }
      this.marks = out;
    }
    // whether nothing of the mountain stands between two points (the coarse height, sampled every few metres)
    sees(ax, ay, az, bx, by, bz) {
      const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 4);
      for (let i = 1; i < n; i++) {
        const t = i / n;
        if (this.height(ax + (bx - ax) * t, az + (bz - az) * t) > ay + (by - ay) * t - 0.5) return false;
      }
      return true;
    }
    // the way the marks set out, from the shore up through each of them to the summit: [[x, z], ...]
    route() {
      if (!this._route) this._route = [[this.start.x, this.start.z], ...this.marks.map((m) => [m.x, m.z]), [this.summit.x, this.summit.z]];
      // (W.wayVia: a world whose way is not straight from mark to mark puts the points between)
      if (!this._viaDone && this.W && this.W.wayVia) this._route = this.W.wayVia(this, this._route);
      this._viaDone = true;
      return this._route;
    }
    // how far (x, z) is from that way
    offRoute(x, z) {
      const rt = this.route();
      let near = 1e9;
      for (let i = 0; i + 1 < rt.length; i++) {
        const [ax, az] = rt[i], [bx, bz] = rt[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        near = Math.min(near, Math.hypot(x - ax - dx * t, z - az - dz * t));
      }
      return near;
    }
    // the ground at (x, z) as it lies under the boulders strewn on it (and under anything else laid over it)
    bed(x, z, out) {
      const was = this._inBlk;
      this._inBlk = true;
      try { return this.heightG(x, z, out || this._gb || (this._gb = new Float64Array(this._g.length))); } finally { this._inBlk = was; }
    }

    // ------------------------------------------------------------ places
    placeAt(x, y, z) {
      const S = this.summit;
      if (y > S.y - 10 && Math.hypot(x - S.x, z - S.z) < 40) return 'summit';
      const f = y / this.top;
      let tier = TIERS[0];
      for (const t of TIERS) if (f >= t[0]) tier = t;
      return tier.length > 2 && this.farSide(x, z) ? tier[2] : tier[1];
    }
    // whether (x, z) is on the far side of the island from the start (see FAR_SIDE)
    farSide(x, z) { const S = this.summit; return Math.sin(Math.atan2(z - S.z, x - S.x) - this.start.a) > FAR_SIDE; }

    // ------------------------------------------------------------ far terrain (heights only, coarse)
    farGrid(step, half) {
      const S = this.summit, n = Math.floor((2 * half) / step) + 1, x0 = S.x - half, z0 = S.z - half;
      const h = new Float32Array(n * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = this.height(x0 + i * step, z0 + j * step);
      return { x0, z0, step, n, h };
    }

    // ------------------------------------------------------------ one tile, as voxels
    // A generator: yields now and then so a tile can be grown over several frames. Its return value is the tile:
    // { tx, tz, x0, z0, boxes: [box specs], mesh: {pos, nrm, shade, mat, earth}, tops, props, y0, y1 }
    *tile(tx, tz) {
      const T = this, M = this.M;
      const X0 = tx * TILE, Z0 = tz * TILE;
      // the ground on a grid of cell centres, with a margin: the terraced height (H), and what the risers are cut
      // from: the height before terracing (H0), the band coordinate (UU), the riser's height (DR), the band's
      // steepness (GU: bands per metre)
      const GN = TN + 2 * PAD, gx0 = X0 - PAD * XZ + XZ / 2, gz0 = Z0 - PAD * XZ + XZ / 2, GG = GN * GN;
      const H = new Float32Array(GG), H0 = new Float32Array(GG), UU = new Float64Array(GG), DR = new Float32Array(GG), GU = new Float32Array(GG), BB = new Float32Array(GG);
      const CV = new Float32Array(GG), CW = new Float32Array(GG); // crevasse depth and half width
      const NX = new Float32Array(GG), NZ = new Float32Array(GG); // which way the bands face (downhill)
      // the shape of the cliffs (SHAPES): lean, roughness, blocks, flutes, and how uneven the ground is
      const SL = new Float32Array(GG), SR = new Float32Array(GG), SJ = new Float32Array(GG), SF = new Float32Array(GG), SB = new Float32Array(GG);
      const HC = new Float32Array(GG); // the height with no crevasse cut in it
      let KEEP = null; // (bluntTops: the columns of a crossing's ground, left as laid)
      const BL = this.W && this.W.bluntTops ? new Float32Array(GG).fill(NaN) : null; // (bluntTops: what a pointed top is taken down to)
      const LD = new Uint8Array(GG); // where the top of the rock was laid exactly (1), or narrow tops kept (2)
      const BR = new Float32Array(GG); // how much of the top is bare rock, by what is laid there
      // which of the world's stretches each column is painted as, one more than its place in the palette (0: by its height)
      const PZ = new Uint8Array(GG);
      // (what the land lays out over more than a tile, worked out first a piece at a time: the Fells' crossings)
      if (this.warmCrossings) yield* this.warmCrossings(gx0, gz0, gx0 + GN * XZ, gz0 + GN * XZ);
      // where a world has risers that lean back as they rise (slab: TerrainD), how the nearest one does, per column
      const SLB = this.slabs ? new Float64Array(GG * 7) : null;
      // (a slice at most about 8 ms: high on a rescaled island each column costs more)
      let tq = Date.now();
      for (let j = 0; j < GN; j++) {
        for (let i = 0; i < GN; i++) {
          if (Date.now() - tq > 8) { yield; tq = Date.now(); }
          const g = j * GN + i, x = gx0 + i * XZ, z = gz0 + j * XZ, o = this.heightG(x, z);
          H0[g] = o[3]; UU[g] = o[4]; DR[g] = o[5]; GU[g] = Math.max(1e-3, o[6]); BB[g] = o[7];
          SL[g] = o[8 + SH.lean]; SR[g] = o[8 + SH.rough]; SJ[g] = o[8 + SH.joint]; SF[g] = o[8 + SH.flute]; SB[g] = o[8 + SH.bump];
          const gl = Math.hypot(o[1], o[2]) || 1; NX[g] = -o[1] / gl; NZ[g] = -o[2] / gl;
          LD[g] = o[LAID]; BR[g] = Math.min(1, o[BARE]); if (this.paintAt) PZ[g] = this.paintAt(x, z, o) + 1;
          if (LD[g] === 1) { CW[g] = 0; CV[g] = 0; HC[g] = H[g] = o[0]; continue; }
          this.crevasse(x, z, o, CW, CV, g);
          if (SLB) this.slab(x, z, o, SLB, g * 7);
          const f = UU[g] - Math.floor(UU[g]);
          HC[g] = H0[g] - DR[g] * f;
          H[g] = HC[g] - (Math.abs(f - 0.5) < CW[g] * GU[g] ? CV[g] : 0);
        }
      }
      // (bluntTops: no pointed tops. A column of ground standing a metre or more over the columns on both sides of it,
      // along x or along z, with nothing standing over it beside it, is under a metre across: it is taken down to the
      // higher of those two. The thin shelf against a wall is left: the wall stands over it.)
      if (this.W && this.W.bluntTops) {
        const q = (v) => Math.floor(v / YL + 1e-6) * YL;
        // (all of a crossing's ground is left as it was laid, and two metres round it: its fins, shelf, lips and landing)
        const keep = (KEEP = new Uint8Array(GG));
        const TEETH = this.W.bluntTeeth;
        for (const C of this.crossingsIn ? this.crossingsIn(gx0 - 3, gz0 - 3, gx0 + GN * XZ + 3, gz0 + GN * XZ + 3) : []) {
          const b = C.box, i0 = Math.max(0, Math.floor((b.x0 - 2 - gx0) / XZ)), i1 = Math.min(GN - 1, Math.ceil((b.x1 + 2 - gx0) / XZ)), j0 = Math.max(0, Math.floor((b.z0 - 2 - gz0) / XZ)), j1 = Math.min(GN - 1, Math.ceil((b.z1 + 2 - gz0) / XZ));
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) keep[j * GN + i] = 1;
        }
        for (let pass = 0; pass < 3; pass++) {
          let cut = 0;
          for (let j = 1 + pass; j < GN - 1 - pass; j++) for (let i = 1 + pass; i < GN - 1 - pass; i++) {
            if (keep[j * GN + i] && !TEETH) continue;
            const g = j * GN + i, y = q(H[g]), a = q(H[g - 1]), b = q(H[g + 1]), c = q(H[g - GN]), d = q(H[g + GN]);
            if (a > y + YL || b > y + YL || c > y + YL || d > y + YL) continue;
            const sx = a <= y - 1 && b <= y - 1, sz = c <= y - 1 && d <= y - 1;
            if (!sx && !sz) continue;
            // (bluntTeeth: on a crossing's ground two things are taken down. A tooth: one column standing out of a
            // straight edge, the ground behind it whole on both sides (a fin's end looks the same but for that: the
            // column behind it is the fin, a ridge itself). And anything that stands three metres or less over what is
            // beside it: a tread, a rib; a fin or a dyke stands four.)
            // (and with bluntFins, where no fin is one column across, everything: nothing there is left to spare)
            if (keep[g] && !this.W.bluntFins) {
              const low = y - (sx && sz ? Math.max(a, b, c, d) : sx ? Math.max(a, b) : Math.max(c, d)) <= 3;
              if (!low) {
                if (sx === sz) continue;
                const n = sz ? (a >= y - YL && b <= y - 1 ? g - 1 : b >= y - YL && a <= y - 1 ? g + 1 : -1) : c >= y - YL && d <= y - 1 ? g - GN : d >= y - YL && c <= y - 1 ? g + GN : -1, st = sz ? GN : 1;
                if (n < st || n >= GG - st || q(H[n - st]) < y - YL || q(H[n + st]) < y - YL) continue;
              }
            }
            const to = sx && sz ? Math.max(a, b, c, d) : sx ? Math.max(a, b) : Math.max(c, d);
            BL[g] = to; cut++;
          }
          if (!cut) break;
          for (let g = 0; g < GG; g++) if (BL[g] === BL[g]) { H[g] = BL[g]; if (HC[g] > BL[g]) HC[g] = BL[g]; BL[g] = NaN; }
        }
      }
      const G = (ci, cj) => (cj + PAD) * GN + (ci + PAD);
      // (what was built here is worked out a piece at a time, so as not to hold up a frame)
      if (this.ruins) yield* this.ruins.warm(X0 - XZ, Z0 - XZ, X0 + TILE + XZ, Z0 + TILE + XZ);
      // (a broken ledge goes in last, over anything built that strays into it, so it can always be crossed)
      const C = this.C, rz = this.ruinsIn(X0 - XZ, Z0 - XZ, X0 + TILE + XZ, Z0 + TILE + XZ).sort((a, b) => (a.kind === 'ledge') - (b.kind === 'ledge'));
      const CP = this.spires(H, HC, GN, LD);
      yield;
      const PL = this.plateaus(H, CW, GN, LD);
      yield;

      // the rock as a density, positive inside. Near a riser the face is moved in or out (disp, in metres, outward
      // positive) by shifting where along the band the point reads itself to be: so the face leans out as it rises and
      // has pockets and seams cut back into it, but nothing ever sticks out of it to stand on.
      // (W.hillsBump: the share of the rock's bumps kept on open ground away from the risers; they scatter single
      // blocks and zig-zag edges over a hillside)
      // ([share, up to]: only below that share of the summit's height, eased off over the next twentieth)
      const HBW = this.W && this.W.hillsBump, HBk = HBW ? HBW[0] : 1, HBu = HBW ? HBW[1] : 1, TOP = this.top;
      const HB = (h) => (HBW ? lerp(HBk, 1, smoothstep(HBu, HBu + 0.05, h / TOP)) : 1);
      const density = (ci, k, cj) => {
        const g = G(ci, cj), x = X0 + (ci + 0.5) * XZ, y = (k + 0.5) * YL, z = Z0 + (cj + 0.5) * XZ;
        // (a top laid exactly is flat, its sides sheer)
        if (LD[g] === 1) return H[g] - y;
        const h0 = H0[g], U = UU[g], dr = DR[g], gu = GU[g], f = U - Math.floor(U);
        const pl = PL[g], cp = CP[g];
        // what was too narrow to stand on a top is gone
        if (cp === cp && y > cp) return Math.min(-0.5, cp - y);
        // the flat top of a pillar: open above it, solid for a little way below it
        if (pl === pl) {
          if (y > pl) return Math.min(-0.5, pl - y);
          if (y > Math.max(H[g] - 0.5, pl - 2.5)) return 0.5;
        }
        const w = (0.8 * M.n3(x / 6.5, y / 4.5, z / 6.5) + 0.3 * M.n3(x / 2.2, y / 1.6, z / 2.2)) * SB[g];
        if (dr < 3.2) return H[g] - y + 0.3 * HB(H[g]) * w;
        const dBelow = f / gu, dAbove = (1 - f) / gu, near = Math.min(dBelow, dAbove);
        let disp = 0, wr = 0;
        // (a slab reaches as far in from the riser's line as its top stands back)
        const sw = SLB ? SLB[g * 7] : 0, sb = sw > 0 ? SLB[g * 7 + 5] : 0;
        if (near < 2.4 + sb) {
          wr = smoothstep(2.4 + sb, 1.3 + sb, near);
          const base = dAbove < dBelow ? h0 - dr * f : h0 - dr * f - dr, r = (y - base) / dr;
          if (r > -0.05 && r < 1.05) {
            disp = wr * (1 - sw) * C.face(x, y, z, r, base, NX[g], NZ[g], SL[g], SR[g], SJ[g], SF[g]);
            if (sw > 0) disp -= wr * sw * this.slabBack(SLB, g * 7, y - base, dr);
          }
        }
        // a crevasse's walls get pockets too, by widening it there
        let hw = CW[g];
        if (hw > 0) hw += C.pocket(x, y, z, NX[g], NZ[g]) * 0.55;
        // the point reads itself as lying disp further up the band, where the ground before terracing is higher too
        const Us = U + disp * gu, fs = Us - Math.floor(Us);
        let hT = h0 + disp * gu * BB[g] - dr * fs;
        if (hw > 0 && Math.abs(f - 0.5) < hw * gu) hT -= CV[g];
        return hT - y + 0.3 * w * (1 - wr);
      };

      // per column (the tile and a ring around it): the band of layers in which the surface can lie
      const CN = TN + 2, NC = CN * CN;
      const lo = new Float32Array(GG), hi = new Float32Array(GG), tmpLo = new Float32Array(GG), tmpHi = new Float32Array(GG);
      for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
        let a = 1e9, b = -1e9;
        for (let k = Math.max(0, i - WIN); k <= Math.min(GN - 1, i + WIN); k++) { const v = H[j * GN + k]; if (v < a) a = v; if (v > b) b = v; }
        tmpLo[j * GN + i] = a; tmpHi[j * GN + i] = b;
      }
      for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
        let a = 1e9, b = -1e9;
        for (let k = Math.max(0, j - WIN); k <= Math.min(GN - 1, j + WIN); k++) { const v = tmpLo[k * GN + i], w = tmpHi[k * GN + i]; if (v < a) a = v; if (w > b) b = w; }
        lo[j * GN + i] = a; hi[j * GN + i] = b;
      }
      const klo = new Int32Array(NC), khi = new Int32Array(NC);
      let kmin = 1e9, kmax = -1e9;
      for (let cj = -1; cj <= TN; cj++) for (let ci = -1; ci <= TN; ci++) {
        const g = (cj + PAD) * GN + (ci + PAD), c = (cj + 1) * CN + (ci + 1);
        klo[c] = Math.max(Math.floor(BOTTOM / YL), Math.floor((lo[g] - 0.7) / YL));
        khi[c] = Math.max(klo[c], Math.ceil((hi[g] + 0.7) / YL)); // (sea floor deeper than the rock is kept)
      }
      // what people built reaches above and below the ground it stands on
      const gi0 = tx * TN, gj0 = tz * TN;
      for (const R of rz) {
        const b = R.bb;
        if (!b) continue;
        for (let cj = Math.max(-1, b.j0 - gj0); cj <= Math.min(TN, b.j1 - gj0); cj++) for (let ci = Math.max(-1, b.i0 - gi0); ci <= Math.min(TN, b.i1 - gi0); ci++) {
          const c = (cj + 1) * CN + (ci + 1);
          if (b.k1 + 1 > khi[c]) khi[c] = b.k1 + 1;
          if (b.k0 - 1 < klo[c]) klo[c] = Math.max(Math.floor(BOTTOM / YL), b.k0 - 1);
        }
      }
      // Each column is drawn from klo - 2 to khi + 2 and taken as solid below that. Wherever pockets, a leaning face or a
      // cut take the surface deeper, its band goes down until its lowest cell is rock, and a neighbour's band goes down
      // to the cell under the lowest open cell beside it (or on a diagonal), since open air trims the rock beside it and
      // bares the top of what is under that: rock taken as solid never shows a face to open air. This
      // is worked out over a margin round the tile as well, so that two tiles agree on the columns along their seam.
      const E = 8, EN = CN + 2 * E, ENC = EN * EN, eA = -1 - E, eB = TN + E;
      if (this.ruins) yield* this.ruins.warm(X0 - (E + 1) * XZ, Z0 - (E + 1) * XZ, X0 + TILE + (E + 1) * XZ, Z0 + TILE + (E + 1) * XZ);
      const rzE = this.ruinsIn(X0 - (E + 1) * XZ, Z0 - (E + 1) * XZ, X0 + TILE + (E + 1) * XZ, Z0 + TILE + (E + 1) * XZ).sort((a, b) => (a.kind === 'ledge') - (b.kind === 'ledge'));
      // which ruins reach each column, in order (RI from RX[e] to RX[e + 1])
      const RX = new Int32Array(ENC + 1), RS = [];
      for (let q = 0; q < rzE.length; q++) {
        const b = rzE[q].bb;
        if (!b) continue;
        const a0 = Math.max(eA, b.i0 - gi0), a1 = Math.min(eB, b.i1 - gi0), c0 = Math.max(eA, b.j0 - gj0), c1 = Math.min(eB, b.j1 - gj0);
        if (a0 > a1 || c0 > c1) continue;
        RS.push(q, a0, a1, c0, c1);
        for (let cj = c0; cj <= c1; cj++) for (let ci = a0; ci <= a1; ci++) RX[(cj - eA) * EN + (ci - eA) + 1]++;
      }
      yield;
      for (let e = 0; e < ENC; e++) RX[e + 1] += RX[e];
      const RI = new Int32Array(RX[ENC]), RF = RX.slice(0, ENC);
      for (let n = 0; n < RS.length; n += 5) for (let cj = RS[n + 3]; cj <= RS[n + 4]; cj++) for (let ci = RS[n + 1]; ci <= RS[n + 2]; ci++) RI[RF[(cj - eA) * EN + (ci - eA)]++] = RS[n];
      // (a cell as dv below reads it, with what the courses and ruins lay or keep open)
      const roAt = (ci, k, cj) => {
        const gi = ci + gi0, gj = cj + gj0, e = (cj - eA) * EN + (ci - eA);
        let v = 0;
        for (let n = RX[e], n1 = RX[e + 1]; n < n1; n++) {
          const R = rzE[RI[n]], b = R.bb;
          if (k < b.k0 || k > b.k1) continue;
          const o = R.occ[((k - b.k0) * (b.j1 - b.j0 + 1) + gj - b.j0) * (b.i1 - b.i0 + 1) + gi - b.i0];
          if (o) v = o;
        }
        return v;
      };
      const DC = new Map(), dens = (ci, k, cj, e) => {
        const key = e * 65536 + k + 32768;
        let v = DC.get(key);
        if (v === undefined) {
          const ro = rzE.length ? roAt(ci, k, cj) : 0;
          DC.set(key, (v = ro >= 4 || ro === 1 ? 1 : ro === 2 ? -1 : density(ci, k, cj)));
        }
        return v;
      };
      {
        const kb = Math.floor(BOTTOM / YL) + 2, todo = new Uint8Array(ENC).fill(1), NB4 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
        const elo = new Int32Array(ENC);
        for (let cj = eA; cj <= eB; cj++) for (let ci = eA; ci <= eB; ci++) {
          const e = (cj - eA) * EN + (ci - eA);
          let v = Math.max(Math.floor(BOTTOM / YL), Math.floor((lo[(cj + PAD) * GN + ci + PAD] - 0.7) / YL));
          for (let n = RX[e], n1 = RX[e + 1]; n < n1; n++) v = Math.min(v, Math.max(Math.floor(BOTTOM / YL), rzE[RI[n]].bb.k0 - 1));
          elo[e] = v;
        }
        for (let more = true, pass = 0; more && pass < 200; pass++) {
          more = false;
          for (let cj = eA; cj <= eB; cj++) for (let ci = eA; ci <= eB; ci++) {
            if (ci === eA) if (Date.now() - tq > 8) { yield; tq = Date.now(); }
            const e = (cj - eA) * EN + (ci - eA);
            if (!todo[e]) continue;
            todo[e] = 0;
            while (elo[e] > kb && dens(ci, elo[e] - 2, cj, e) <= 0) elo[e]--;
            let top = -1e9;
            for (const [dx, dz] of NB4) {
              const ni = ci + dx, nj = cj + dz;
              if (ni >= eA && nj >= eA && ni <= eB && nj <= eB) top = Math.max(top, elo[(nj - eA) * EN + ni - eA] - 2);
            }
            let open = Infinity;
            for (let k = elo[e] - 1; k <= top; k++) if (dens(ci, k, cj, e) <= 0) { open = k; break; }
            if (open === Infinity) continue;
            for (const [dx, dz] of NB4) {
              const ni = ci + dx, nj = cj + dz;
              if (ni < eA || nj < eA || ni > eB || nj > eB) continue;
              const n = (nj - eA) * EN + (ni - eA);
              if (elo[n] > open + 1) { elo[n] = open + 1; todo[n] = 1; more = true; }
            }
          }
        }
        for (let cj = -1; cj <= TN; cj++) for (let ci = -1; ci <= TN; ci++) {
          const c = (cj + 1) * CN + (ci + 1), v = elo[(cj - eA) * EN + (ci - eA)];
          if (v < klo[c]) klo[c] = v;
        }
      }
      for (let c = 0; c < NC; c++) { if (klo[c] < kmin) kmin = klo[c]; if (khi[c] > kmax) kmax = khi[c]; }
      kmin -= 3; kmax += 3;
      const NL = kmax - kmin + 1, D = scratch('D', NC * NL).fill(NaN);
      // the ruins, as cells: 1 the mountain's own rock (a broken ledge's face), 2 kept open, 3 lining, 4 + tone stone
      // (and where a built top is a slab's: BS, the way it slides, out of BV)
      const RO = new Uint8Array(NC * NL), BV = [], BS = rz.some((R) => R.sl) ? new Uint16Array(NC * NL) : null;
      let anyRuin = false;
      for (const R of rz) {
        if (!R.bb) continue;
        const b = R.bb, ni = b.i1 - b.i0 + 1, nj = b.j1 - b.j0 + 1, s0 = BV.length;
        if (R.sl) BV.push(...R.slabs);
        for (let cj = Math.max(-1, b.j0 - gj0); cj <= Math.min(TN, b.j1 - gj0); cj++) for (let ci = Math.max(-1, b.i0 - gi0); ci <= Math.min(TN, b.i1 - gi0); ci++) {
          const c = (cj + 1) * CN + (ci + 1), ii = ci + gi0 - b.i0, jj = cj + gj0 - b.j0;
          for (let k = Math.max(kmin, b.k0); k <= Math.min(kmax, b.k1); k++) {
            const q = ((k - b.k0) * nj + jj) * ni + ii, v = R.occ[q];
            if (v) { RO[c * NL + (k - kmin)] = v; anyRuin = true; if (BS) BS[c * NL + (k - kmin)] = R.sl && R.sl[q] ? s0 + R.sl[q] : 0; }
          }
        }
      }
      for (const [key, v] of DC) {
        const e = Math.floor(key / 65536), k = key - e * 65536 - 32768, ci = (e % EN) + eA, cj = Math.floor(e / EN) + eA;
        if (ci < -1 || cj < -1 || ci > TN || cj > TN || k < kmin || k > kmax) continue;
        D[((cj + 1) * CN + (ci + 1)) * NL + (k - kmin)] = v;
      }
      const dv = (ci, k, cj) => {
        const c = (cj + 1) * CN + (ci + 1);
        if (k < klo[c] - 2) return 50;
        if (k > khi[c] + 2) return -50;
        const idx = c * NL + (k - kmin);
        let v = D[idx];
        if (v !== v) {
          const ro = anyRuin ? RO[idx] : 0;
          v = D[idx] = ro >= 4 || ro === 1 ? 1 : ro === 2 ? -1 : density(ci, k, cj);
        }
        return v;
      };
      const solid = (ci, k, cj) => dv(ci, k, cj) > 0;
      // (bluntTops, in the rock itself: the teeth the shaping of a face leaves on a cliff's lip or a terrace's top. A
      // column whose highest rock stands a metre or more over the highest rock of the columns on both sides of it,
      // along x or along z, with none of the four beside it standing over it, loses what stands over the higher of the
      // two. Worked out from the rock as first shaped, one column out beyond the ring, so that two tiles say the same
      // of the columns they share; nothing within a column of what was built, or of a crossing's ground, is touched.)
      if (BL) {
        const TW = TN + 4, TT = new Int32Array(TW * TW), nearR = new Uint8Array(TW * TW);
        for (const R of this.ruinsIn(X0 - 4 * XZ, Z0 - 4 * XZ, X0 + TILE + 4 * XZ, Z0 + TILE + 4 * XZ)) {
          if (!R.bb) continue;
          const b = R.bb;
          for (let cj = Math.max(-2, b.j0 - gj0 - 1); cj <= Math.min(TN + 1, b.j1 - gj0 + 1); cj++) for (let ci = Math.max(-2, b.i0 - gi0 - 1); ci <= Math.min(TN + 1, b.i1 - gi0 + 1); ci++) nearR[(cj + 2) * TW + ci + 2] = 1;
        }
        for (let cj = -2; cj <= TN + 1; cj++) for (let ci = -2; ci <= TN + 1; ci++) {
          const g = G(ci, cj), k0 = Math.floor((lo[g] - 0.7) / YL) - 2;
          let k = Math.ceil((hi[g] + 0.7) / YL) + 2;
          while (k >= k0 && !(density(ci, k, cj) > 0)) k--;
          TT[(cj + 2) * TW + ci + 2] = k;
        }
        const KM = Math.round(1 / YL);
        for (let cj = -1; cj <= TN; cj++) for (let ci = -1; ci <= TN; ci++) {
          const t = (cj + 2) * TW + ci + 2;
          const kp = KEEP && KEEP[G(ci, cj)];
          if (nearR[t] || nearR[t - 1] || nearR[t + 1] || nearR[t - TW] || nearR[t + TW] || (kp && !this.W.bluntTeeth)) continue;
          const y = TT[t], a = TT[t - 1], b = TT[t + 1], c2 = TT[t - TW], d = TT[t + TW];
          if (a > y || b > y || c2 > y || d > y) continue;
          const sx = a <= y - KM && b <= y - KM, sz = c2 <= y - KM && d <= y - KM;
          if (!sx && !sz) continue;
          // (bluntTeeth, as above: on a crossing's ground a tooth on a straight edge, and whatever stands three metres or less)
          if (kp && !this.W.bluntFins && y - (sx && sz ? Math.max(a, b, c2, d) : sx ? Math.max(a, b) : Math.max(c2, d)) > 3 * KM) {
            if (sx === sz) continue;
            const n = sz ? (a >= y - 1 && b <= y - KM ? t - 1 : b >= y - 1 && a <= y - KM ? t + 1 : -1) : c2 >= y - 1 && d <= y - KM ? t - TW : d >= y - 1 && c2 <= y - KM ? t + TW : -1, st = sz ? TW : 1;
            if (n < st || n >= TW * TW - st || TT[n - st] < y - 1 || TT[n + st] < y - 1) continue;
          }
          const to = sx && sz ? Math.max(a, b, c2, d) : sx ? Math.max(a, b) : Math.max(c2, d), c = (cj + 1) * CN + (ci + 1);
          for (let k = Math.max(kmin, to + 1); k <= Math.min(kmax, y); k++) D[c * NL + (k - kmin)] = -1;
        }
      }
      // which cells are cut stone (and which tone): 0 for the mountain's own rock
      const ruinV = (ci, k, cj) => (!anyRuin || k < kmin || k > kmax ? 0 : RO[((cj + 1) * CN + (ci + 1)) * NL + (k - kmin)]);
      const ruin = (ci, k, cj) => ruinV(ci, k, cj) >= 4;
      const matOf = (ci, k, cj) => { const v = ruinV(ci, k, cj); return v >= MAT0 ? v : v >= 4 ? v - 2 : v === 3 ? 1 : 0; };
      // A cell of a slab's face: { w, s: how far it is in from the riser's line, back: how far in the face stands at
      // its height } (null: not one). Only the face between a riser's foot and its lip: the ground at either is ground.
      const SC = { w: 0, s: 0, back: 0 };
      const slabCell = (ci, k, cj) => {
        if (!SLB) return null;
        const g = G(ci, cj), sw = SLB[g * 7];
        if (sw < 0.3 || DR[g] < 3.2) return null;
        const f = UU[g] - Math.floor(UU[g]), gu = GU[g], dr = DR[g];
        if ((1 - f) / gu < f / gu) return null;
        const base = H0[g] - dr * f - dr, y = (k + 0.5) * YL;
        if (y < base + YL || y > base + dr - YL) return null;
        SC.w = sw; SC.s = f / gu; SC.back = sw * this.slabBack(SLB, g * 7, y - base, dr); SC.top = base + dr;
        return SC;
      };
      // insets: a cell of riser face with a slot cut into its open side, just deep enough for fingertips, half a pad
      // or a hand. The edge it leaves is the top of the cell below.
      const NT = new Map();
      const notchAt = (ci, k, cj) => {
        if (ci < 0 || ci >= TN || cj < 0 || cj >= TN || k <= kmin || k >= kmax) return null;
        const c = (cj + 1) * CN + (ci + 1), key = c * NL + (k - kmin);
        let nt = NT.get(key);
        if (nt !== undefined) return nt;
        nt = null;
        const g = G(ci, cj);
        if (DR[g] >= 3.2 && CW[g] === 0 && !ruinV(ci, k, cj) && !slabCell(ci, k, cj) && solid(ci, k, cj) && solid(ci, k - 1, cj) && solid(ci, k + 1, cj)) {
          // the open side that looks most nearly the way the face does
          let side = -1, n = 0, bd = -2;
          for (let q = 0; q < 4; q++) {
            const dx = q === 0 ? -1 : q === 1 ? 1 : 0, dz = q === 2 ? -1 : q === 3 ? 1 : 0;
            if (solid(ci + dx, k, cj + dz) || solid(ci + dx, k - 1, cj + dz)) continue;
            n++;
            const dot = dx * NX[g] + dz * NZ[g];
            if (dot > bd) { bd = dot; side = q; }
          }
          const x = X0 + (ci + 0.5) * XZ, y = (k + 0.5) * YL, z = Z0 + (cj + 0.5) * XZ, f = UU[g] - Math.floor(UU[g]);
          const base = (1 - f) / GU[g] < f / GU[g] ? H0[g] - DR[g] * f : H0[g] - DR[g] * f - DR[g], r = (y - base) / DR[g];
          const near = Math.min(f, 1 - f) / GU[g];
          if (n >= 1 && n <= 2 && near < 1.6 && r > 0.03 && r < 0.96 && !(y - base < 2.7 && C.blankFoot(x, z))) {
            const sh = C.inset(x, y, z, NX[g], NZ[g]);
            if (sh) nt = { s: side, dd: sh.dd, w: sh.w, u: 0.5 - sh.off };
          }
        }
        NT.set(key, nt);
        return nt;
      };
      // where along a face [lo, hi] the slot lies (NaN: it does not fit)
      const slotAt = (nt, lo, hi) => { const a = clamp(lo + nt.u * (hi - lo) - nt.w / 2, lo + 0.03, hi - 0.03 - nt.w); return a >= lo + 0.029 ? a : NaN; };
      // nubs: a knob standing out of a cell in the middle of a face (rock above and below it, open air in front for a
      // body's height), on a riser, a crevasse wall or hillside steep enough to show a face. Never under, over or in
      // an inset, never on or in front of anything built, never where a riser's foot is kept blank, and never just
      // under or over an edge the face already has, where it would be in the way of the fingers on that edge.
      const NB = new Map(), NE = [new Float64Array(4), new Float64Array(4), new Float64Array(4)];
      const nubAt = (ci, k, cj) => {
        if (ci < 0 || ci >= TN || cj < 0 || cj >= TN || k <= kmin + 1 || k >= kmax - 1) return null;
        const c = (cj + 1) * CN + (ci + 1), key = c * NL + (k - kmin);
        let nb = NB.get(key);
        if (nb !== undefined) return nb;
        nb = null;
        const g = G(ci, cj);
        let rock = true;
        for (let kk = k - 1; kk <= k + 2 && rock; kk++) if (!solid(ci, kk, cj) || ruinV(ci, kk, cj)) rock = false;
        if (rock && !slabCell(ci, k, cj) && !notchAt(ci, k, cj) && !notchAt(ci, k + 1, cj) && !notchAt(ci, k - 1, cj)) {
          let side = -1, bd = -0.3;
          for (let q = 0; q < 4; q++) {
            const dx = q === 0 ? -1 : q === 1 ? 1 : 0, dz = q === 2 ? -1 : q === 3 ? 1 : 0;
            let open = true;
            for (let kk = k - 1; kk <= k + 2 && open; kk++) if (solid(ci + dx, kk, cj + dz) || ruinV(ci + dx, kk, cj + dz)) open = false;
            if (!open) continue;
            const dot = dx * NX[g] + dz * NZ[g];
            if (dot > bd) { bd = dot; side = q; }
          }
          if (side >= 0) {
            // the rock below, at and above the cell: an edge is wherever the rock over it stands further back
            ext(ci, k - 1, cj, NE[0]); ext(ci, k, cj, NE[1]); ext(ci, k + 1, cj, NE[2]);
            const back = (lo, hi) => hi[0] > lo[0] + 0.005 || hi[1] < lo[1] - 0.005 || hi[2] > lo[2] + 0.005 || hi[3] < lo[3] - 0.005;
            if (back(NE[0], NE[1]) || back(NE[1], NE[2])) side = -1;
          }
          if (side >= 0) {
            const x = X0 + (ci + 0.5) * XZ, y = (k + 0.5) * YL, z = Z0 + (cj + 0.5) * XZ;
            let ok = true;
            if (DR[g] >= 3.2) {
              const f = UU[g] - Math.floor(UU[g]), base = (1 - f) / GU[g] < f / GU[g] ? H0[g] - DR[g] * f : H0[g] - DR[g] * f - DR[g];
              if (y - base < 2.7 && C.blankFoot(x, z)) ok = false;
            }
            const dx = side === 0 ? -1 : side === 1 ? 1 : 0, dz = side === 2 ? -1 : side === 3 ? 1 : 0;
            const sh = ok ? C.nub(x, y, z, dx, dz) : null;
            if (sh) nb = { s: side, dd: sh.dd, w: sh.w, h: sh.h, top: sh.top, u: 0.5 - sh.off };
          }
        }
        NB.set(key, nb);
        return nb;
      };
      // the nub on a cell whose footprint is e, as a box { x0, x1, z0, z1, y0, y1 } (null: it does not fit)
      const nubBox = (nb, k, e) => {
        const lat = nb.s < 2, lo = lat ? e[2] : e[0], hi = lat ? e[3] : e[1];
        const a0 = clamp(lo + nb.u * (hi - lo) - nb.w / 2, lo + 0.03, hi - 0.03 - nb.w);
        if (a0 < lo + 0.029) return null;
        const sg = nb.s & 1 ? 1 : -1, pl = e[nb.s], d0 = Math.min(pl, pl + sg * nb.dd), d1 = Math.max(pl, pl + sg * nb.dd);
        const y1 = (k + nb.top) * YL, y0 = y1 - nb.h;
        return lat ? { x0: d0, x1: d1, z0: a0, z1: a0 + nb.w, y0, y1 } : { x0: a0, x1: a0 + nb.w, z0: d0, z1: d1, y0, y1 };
      };

      // a solid cell's footprint: its open sides trimmed back to where the surface crosses, and never wider on an open
      // side than the cell above it (so a face can stand straight or lean out, but has no lip to stand on). Worked out
      // a whole column at a time, top down, and kept.
      const EC = scratch('E', NC * NL * 4).fill(NaN), RAW = new Float64Array(4);
      const rawExt = (ci, k, cj, out) => {
        const d0 = dv(ci, k, cj), xc = X0 + (ci + 0.5) * XZ, zc = Z0 + (cj + 0.5) * XZ, h = XZ / 2;
        const rv = d0 >= 1 ? ruinV(ci, k, cj) : 0;
        if (rv >= 4 || rv === 1) { out[0] = xc - h; out[1] = xc + h; out[2] = zc - h; out[3] = zc + h; return out; }
        const off = (d1) => clamp((d0 / (d0 - d1)) * XZ, 0.06, h);
        let d;
        out[0] = (d = dv(ci - 1, k, cj)) > 0 ? xc - h : xc - off(d);
        out[1] = (d = dv(ci + 1, k, cj)) > 0 ? xc + h : xc + off(d);
        out[2] = (d = dv(ci, k, cj - 1)) > 0 ? zc - h : zc - off(d);
        out[3] = (d = dv(ci, k, cj + 1)) > 0 ? zc + h : zc + off(d);
        // on a slab, a side facing out of the hill stands where the step's face is, to the centimetre: the density
        // only knows the face to the cell
        const sc = ruinV(ci, k, cj) ? null : slabCell(ci, k, cj);
        if (sc) {
          const g = G(ci, cj);
          for (let q = 0; q < 4; q++) {
            const dx = q === 0 ? -1 : q === 1 ? 1 : 0, dz = q === 2 ? -1 : q === 3 ? 1 : 0, aN = dx * NX[g] + dz * NZ[g];
            if (aN < 0.25 || dv(ci + dx, k, cj + dz) > 0) continue;
            const tau = clamp((sc.s - sc.back) / aN, 0.04, h);
            out[q] = q === 0 ? xc - tau : q === 1 ? xc + tau : q === 2 ? zc - tau : zc + tau;
          }
        }
        return out;
      };
      const colDone = new Uint8Array(NC);
      // a body standing against the face touches the outermost rock within its height above any edge: an edge that
      // reaches no further than that can be held but never stood on
      const REACH = 8, CAP = new Float64Array(REACH * 4);
      const column = (ci, cj) => {
        const c = (cj + 1) * CN + (ci + 1);
        colDone[c] = 1;
        const ka = Math.max(kmin, klo[c] - 2), kb = Math.min(kmax, khi[c] + 2);
        CAP.fill(NaN);
        for (let k = kb; k >= ka; k--) {
          const slot = ((k % REACH) + REACH) % REACH;
          if (!solid(ci, k, cj)) { CAP[slot * 4] = NaN; continue; }
          rawExt(ci, k, cj, RAW);
          let cx0 = 1e9, cx1 = -1e9, cz0 = 1e9, cz1 = -1e9, any = false;
          for (let q = 1; q < REACH; q++) {
            const o = (((k + q) % REACH) + REACH) % REACH * 4;
            if (CAP[o] !== CAP[o]) continue;
            any = true;
            if (CAP[o] < cx0) cx0 = CAP[o];
            if (CAP[o + 1] > cx1) cx1 = CAP[o + 1];
            if (CAP[o + 2] < cz0) cz0 = CAP[o + 2];
            if (CAP[o + 3] > cz1) cz1 = CAP[o + 3];
          }
          // (a broken ledge's face is laid flat on purpose, and keeps to its plane)
          if (any && ruinV(ci, k, cj) !== 1 && !slabCell(ci, k, cj)) {
            if (!solid(ci - 1, k, cj)) RAW[0] = Math.max(RAW[0], cx0);
            if (!solid(ci + 1, k, cj)) RAW[1] = Math.min(RAW[1], cx1);
            if (!solid(ci, k, cj - 1)) RAW[2] = Math.max(RAW[2], cz0);
            if (!solid(ci, k, cj + 1)) RAW[3] = Math.min(RAW[3], cz1);
          }
          // under an inset, the edge comes flush with the face the inset is cut into
          const nb = k + 1 <= kmax ? notchAt(ci, k + 1, cj) : null;
          if (nb) { const v = EC[(c * NL + (k + 1 - kmin)) * 4 + nb.s]; if (v === v) RAW[nb.s] = v; }
          CAP[slot * 4] = RAW[0]; CAP[slot * 4 + 1] = RAW[1]; CAP[slot * 4 + 2] = RAW[2]; CAP[slot * 4 + 3] = RAW[3];
          const ix = (c * NL + (k - kmin)) * 4;
          EC[ix] = RAW[0]; EC[ix + 1] = RAW[1]; EC[ix + 2] = RAW[2]; EC[ix + 3] = RAW[3];
        }
      };
      const ext = (ci, k, cj, out) => {
        if (k < kmin || k > kmax) return rawExt(ci, k, cj, out);
        const c = (cj + 1) * CN + (ci + 1);
        if (!colDone[c]) column(ci, cj);
        const ix = (c * NL + (k - kmin)) * 4;
        if (EC[ix] !== EC[ix]) return rawExt(ci, k, cj, out);
        out[0] = EC[ix]; out[1] = EC[ix + 1]; out[2] = EC[ix + 2]; out[3] = EC[ix + 3];
        return out;
      };
      yield;

      // ---- rock that hangs in the air is no rock: keep only what joins the ground (the ring round the tile is
      // trusted, since its rock may join the ground in the next tile)
      {
        const seen = new Uint8Array(NC * NL), Q = new Int32Array(NC * NL);
        let qh = 0, qt = 0;
        const push = (ci, k, cj) => {
          if (ci < -1 || ci > TN || cj < -1 || cj > TN || k < kmin || k > kmax) return;
          const c = (cj + 1) * CN + (ci + 1), idx = c * NL + (k - kmin);
          if (seen[idx] || !solid(ci, k, cj)) return;
          seen[idx] = 1; Q[qt++] = idx;
        };
        for (let cj = -1; cj <= TN; cj++) for (let ci = -1; ci <= TN; ci++) {
          const c = (cj + 1) * CN + (ci + 1), ring = ci < 0 || cj < 0 || ci >= TN || cj >= TN;
          push(ci, klo[c] - 2, cj);
          if (ring) for (let k = klo[c] - 1; k <= khi[c] + 2; k++) push(ci, k, cj);
        }
        while (qh < qt) {
          if ((qh & 255) === 0) if (Date.now() - tq > 8) { yield; tq = Date.now(); }
          const idx = Q[qh++], c = Math.floor(idx / NL), k = idx - c * NL + kmin, ci = (c % CN) - 1, cj = Math.floor(c / CN) - 1;
          push(ci + 1, k, cj); push(ci - 1, k, cj); push(ci, k + 1, cj); push(ci, k - 1, cj); push(ci, k, cj + 1); push(ci, k, cj - 1);
        }
        for (let cj = 0; cj < TN; cj++) for (let ci = 0; ci < TN; ci++) {
          const c = (cj + 1) * CN + (ci + 1);
          for (let k = klo[c] - 1; k <= khi[c] + 2; k++) { const idx = c * NL + (k - kmin); if (!seen[idx] && solid(ci, k, cj)) D[idx] = -1e-3; }
        }
      }
      yield;

      // e minus a, as up to four rectangles (x0, x1, z0, z1)
      const cutRect = (e, a, emit) => {
        if (a[0] >= e[1] || a[1] <= e[0] || a[2] >= e[3] || a[3] <= e[2]) { emit(e[0], e[1], e[2], e[3]); return; }
        if (a[0] > e[0]) emit(e[0], a[0], e[2], e[3]);
        if (a[1] < e[1]) emit(a[1], e[1], e[2], e[3]);
        const mx0 = Math.max(e[0], a[0]), mx1 = Math.min(e[1], a[1]);
        if (a[2] > e[2]) emit(mx0, mx1, e[2], a[2]);
        if (a[3] < e[3]) emit(mx0, mx1, a[3], e[3]);
      };

      // ---- boxes: each column a stack of runs of cells that share a footprint
      const boxes = [], nubs = [], A = new Float64Array(4), B = new Float64Array(4);
      let y0 = 1e9, y1 = -1e9;
      for (let cj = 0; cj < TN; cj++) {
        for (let ci = 0; ci < TN; ci++) {
          const c = (cj + 1) * CN + (ci + 1), k0 = klo[c] - 2, k1 = khi[c] + 2;
          const xa = X0 + ci * XZ, za = Z0 + cj * XZ;
          let run = null;
          // a top can be held anywhere the rock above leaves room for fingers; the world measures where that is,
          // so a top is only passed over here when the cell above covers all of it
          const covered = (k, x0, x1, z0, z1) => {
            if (!solid(ci, k + 1, cj) || notchAt(ci, k + 1, cj)) return false;
            ext(ci, k + 1, cj, B);
            return B[0] <= x0 + 1e-6 && B[1] >= x1 - 1e-6 && B[2] <= z0 + 1e-6 && B[3] >= z1 - 1e-6;
          };
          const flush = (kTop) => {
            if (!run) return;
            run.y1 = (kTop + 1) * YL; run.noLedge = covered(kTop, run.x0, run.x1, run.z0, run.z1);
            // a step of a slab's face: to be held, never stood on (Player.slipping)
            // (and so is any top in the face of a riser with slab on it or near it, either side of its line)
            if (SLB) {
              const g = G(ci, cj), dr = DR[g], f = UU[g] - Math.floor(UU[g]), gu = GU[g], dB = f / gu, dA = (1 - f) / gu;
              const base = dA < dB ? H0[g] - dr * f : H0[g] - dr * f - dr;
              let sb = -1;
              if (dr >= 3.2 && run.y1 > base + 0.3 && run.y1 < base + dr - 0.6) for (let q = 0; q < 25; q++) { const gq = G(ci + (q % 5) - 2, cj + Math.floor(q / 5) - 2); if (SLB[gq * 7] >= 0.3) sb = Math.max(sb, SLB[gq * 7 + 5]); }
              if (sb >= 0 && Math.min(dA, dB) < 2.4 + sb + 1) run.slab = [NX[g], NZ[g]];
            }
            if (BS && kTop >= kmin && kTop <= kmax) { const sv = BS[c * NL + (kTop - kmin)]; if (sv) { run.slab = BV[sv - 1]; if (run.slab[2]) run.noLedge = true; } }
            boxes.push(run); run = null;
          };
          // the rock goes down for ever; only the last few metres of it, which anything could reach, are kept
          const yb = Math.max(BOTTOM, k0 * YL);
          if (k0 * YL > BOTTOM) run = { x0: xa, x1: xa + XZ, z0: za, z1: za + XZ, y0: Math.max(BOTTOM, yb - 3), y1: yb };
          let last = k0 - 1;
          for (let k = k0; k <= k1; k++) {
            if (!solid(ci, k, cj)) { if (run) flush(k - 1); continue; }
            ext(ci, k, cj, A);
            const nb = nubAt(ci, k, cj), nbb = nb && nubBox(nb, k, A);
            // hands and feet only: a body slides past it, so there is no standing on it
            if (nbb) nubs.push(Object.assign(nbb, { kind: 'nub', thin: true, sides: 15 & ~(1 << nb.s) })); // held from the front or either side, never from the face it stands out of
            // a cell with an inset: the rock either side of and behind the slot, as boxes of their own
            const nt = notchAt(ci, k, cj);
            if (nt) {
              const lat = nt.s < 2, lo = lat ? A[2] : A[0], hi = lat ? A[3] : A[1], a0 = slotAt(nt, lo, hi);
              if (a0 === a0) {
                if (run) flush(last);
                const sg = nt.s & 1 ? 1 : -1, pl = A[nt.s], d0 = Math.min(pl, pl - sg * nt.dd), d1 = Math.max(pl, pl - sg * nt.dd);
                const N = lat ? [d0, d1, a0, a0 + nt.w] : [a0, a0 + nt.w, d0, d1];
                cutRect(A, N, (x0, x1, z0, z1) => boxes.push({ x0, x1, z0, z1, y0: k * YL, y1: (k + 1) * YL, noLedge: covered(k, x0, x1, z0, z1) }));
                last = k;
                continue;
              }
            }
            if (run && run.x0 === A[0] && run.x1 === A[1] && run.z0 === A[2] && run.z1 === A[3] && last === k - 1) { last = k; continue; }
            if (run) flush(last);
            run = { x0: A[0], x1: A[1], z0: A[2], z1: A[3], y0: k * YL, y1: 0 };
            last = k;
          }
          if (run) flush(last);
          if (k0 * YL < y0) y0 = k0 * YL;
          if ((k1 + 1) * YL > y1) y1 = (k1 + 1) * YL;
        }
        if (Date.now() - tq > 8) { yield; tq = Date.now(); }
      }

      // ---- the surface: every open face, with corners darkened where rock closes in (ambient occlusion)
      // and with each face, how much it is earth rather than bare rock (0..255)
      let cap = 1 << 15, nv = 0, pos = new Float32Array(cap * 3), nrm = new Int8Array(cap * 3), shade = new Float32Array(cap), mt = new Uint8Array(cap), ea = new Uint8Array(cap), pz = new Uint8Array(cap), sf = new Uint8Array(cap), curMat = 0, curEarth = 0, curPaint = 0, curSoft = 0;
      const tops = [], nubRanges = [];
      const grow = () => {
        cap *= 2;
        const p = new Float32Array(cap * 3), n = new Int8Array(cap * 3), sh = new Float32Array(cap), m = new Uint8Array(cap), e = new Uint8Array(cap), z = new Uint8Array(cap), f = new Uint8Array(cap);
        p.set(pos); n.set(nrm); sh.set(shade); m.set(mt); e.set(ea); z.set(pz); f.set(sf); pos = p; nrm = n; shade = sh; mt = m; ea = e; pz = z; sf = f;
      };
      // per column, how much it is earth: a bench or gentle hillside is, steep hillside and a crevasse's walls are not,
      // and the face of a riser (wherever it has been pushed in or out to) is rock even where it steps back cell by cell
      const ET = new Float32Array(CN * CN), ES = new Float32Array(CN * CN);
      for (let cj = -1; cj <= TN; cj++) for (let ci = -1; ci <= TN; ci++) {
        const g = G(ci, cj), f = UU[g] - Math.floor(UU[g]), near = Math.min(f, 1 - f) / GU[g];
        const sl = Math.hypot(H[g + 2] - H[g - 2], H[g + 2 * GN] - H[g - 2 * GN]) / (4 * XZ);
        const crev = CW[g] > 0 && Math.abs(f - 0.5) < (CW[g] + 0.6) * GU[g] ? 1 : 0;
        const c = (cj + 1) * CN + ci + 1;
        ET[c] = (1 - smoothstep(0.9, 1.8, sl)) * (1 - crev) * (1 - BR[g]);
        ES[c] = ET[c] * (DR[g] >= 3.2 ? smoothstep(1.2, 2.8, near) : 1);
      }
      // a riser no taller than a step or two is a bank of earth, a tall one is rock
      const sideEarth = (ci, k, cj, dx, dz) => {
        if (ES[(cj + 1) * CN + ci + 1] < 0.004) return 0;
        let n = 1;
        for (let u = 1; u < 8 && solid(ci, k + u, cj) && !solid(ci + dx, k + u, cj + dz); u++) n++;
        for (let u = 1; u < 8 && solid(ci, k - u, cj) && !solid(ci + dx, k - u, cj + dz); u++) n++;
        return Math.round(255 * Math.min(ES[(cj + 1) * CN + ci + 1], 1 - smoothstep(2.5, 6.5, n)));
      };
      // a top among neighbours within a step of it is ground; a narrow ledge on a face is rock
      const topEarth = (ci, k, cj) => {
        let n = 0;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && solid(ci + a, k - 1, cj + b) && !solid(ci + a, k + 2, cj + b)) n++;
        return Math.round(255 * Math.min(ET[(cj + 1) * CN + ci + 1], smoothstep(3.5, 7.5, n)));
      };
      // (W.hillsInk: whether faces of earth one layer high are marked soft; lvl1: the column at (ci, cj) tops out within
      // one layer of k, a top at k)
      const INK = !!(this.W && this.W.hillsInk), lvl1 = (ci, k, cj) => (solid(ci, k + 1, cj) || solid(ci, k, cj) || solid(ci, k - 1, cj)) && !solid(ci, k + 2, cj);
      const QV = new Float64Array(12), QS = new Float64Array(4), ORD = [[0, 1, 2, 0, 2, 3], [0, 2, 1, 0, 3, 2]];
      // A soft bank drawn as a slope (W.hillsSlope): from the top's edge at yb down to the far side of the cell below at
      // ya, along a0..a1, with a cheek at each end; the cell's own top left under it. Its normal is drawn as up (the
      // normals are whole numbers); it faces up. (Seen only: the body stands on the boxes, and body.js puts the feet on it)
      const SLOPE = INK && !!this.W.hillsSlope;
      const rampP = (ax, a, d, y) => (ax === 0 ? [d, y, a] : [a, y, d]);
      // (wound to face nx, ny, nz; drawn with the normal up when up is set)
      const triN = (p0, p1, p2, nx, ny, nz, sh, up) => {
        if (nv + 3 > cap) grow();
        const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
        const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, o = cx * nx + cy * ny + cz * nz >= 0 ? [p0, p1, p2] : [p0, p2, p1];
        for (const q of o) { const i3 = nv * 3; pos[i3] = q[0]; pos[i3 + 1] = q[1]; pos[i3 + 2] = q[2]; nrm[i3] = up ? 0 : nx; nrm[i3 + 1] = up ? 1 : ny; nrm[i3 + 2] = up ? 0 : nz; mt[nv] = curMat; ea[nv] = curEarth; pz[nv] = curPaint; sf[nv] = curSoft; shade[nv++] = sh; }
      };
      const RAMPS = [];
      const ramp = (ax, sg, plane, a0, a1, ya, yb, tint) => {
        // (and kept, so the feet are put on it: world.js rampAt)
        RAMPS.push(ax, sg, plane, a0, a1, ya);
        const far = plane + sg * XZ, A = rampP(ax, a0, plane, yb), B = rampP(ax, a1, plane, yb), C = rampP(ax, a1, far, ya), D = rampP(ax, a0, far, ya);
        triN(A, B, C, 0, 1, 0, tint); triN(A, C, D, 0, 1, 0, tint);
        // (the cheeks, under the slope at each end; where the next bank along has its own slope they are hidden)
        const lat = ax === 0 ? [0, 0, 1] : [1, 0, 0];
        // (lit as the slope is, so where a bank turns its end reads as the same ground, not a wall)
        triN(A, rampP(ax, a0, plane, ya), D, -lat[0], 0, -lat[2], tint, true);
        triN(B, rampP(ax, a1, plane, ya), C, lat[0], 0, lat[2], tint, true);
      };
      // one open face. ax: 0 = x (a: z, b: y), 1 = y (a: x, b: z), 2 = z (a: x, b: y); sg: which way it faces
      const quad = (ax, sg, plane, a0, a1, b0, b1, ci, k, cj, tint) => {
        if (a1 - a0 < 1e-4 || b1 - b0 < 1e-4) return;
        const cA = ax === 0 ? Z0 + (cj + 0.5) * XZ : X0 + (ci + 0.5) * XZ;
        const cB = ax === 1 ? Z0 + (cj + 0.5) * XZ : (k + 0.5) * YL;
        const oi = ci + (ax === 0 ? sg : 0), ok = k + (ax === 1 ? sg : 0), oj = cj + (ax === 2 ? sg : 0);
        for (let q = 0; q < 4; q++) {
          const a = q === 1 || q === 2 ? a1 : a0, b = q >= 2 ? b1 : b0;
          const sa = a > cA ? 1 : -1, sb = b > cB ? 1 : -1;
          // a steps along z for x faces, x otherwise; b steps along y, except on y faces where it is z
          const ai = ax === 0 ? 0 : sa, aj = ax === 0 ? sa : 0, bk = ax === 1 ? 0 : sb, bj = ax === 1 ? sb : 0;
          const s1 = solid(oi + ai, ok, oj + aj) ? 1 : 0, s2 = solid(oi, ok + bk, oj + bj) ? 1 : 0, s3 = solid(oi + ai, ok + bk, oj + aj + bj) ? 1 : 0;
          const ao = s1 && s2 ? 0 : 3 - s1 - s2 - s3;
          if (ax === 0) { QV[q * 3] = plane; QV[q * 3 + 1] = b; QV[q * 3 + 2] = a; }
          else if (ax === 1) { QV[q * 3] = a; QV[q * 3 + 1] = plane; QV[q * 3 + 2] = b; }
          else { QV[q * 3] = a; QV[q * 3 + 1] = b; QV[q * 3 + 2] = plane; }
          QS[q] = (0.42 + 0.58 * (ao / 3)) * tint;
        }
        // corners run a then b: a x b is -x for x faces (a = z, b = y), -y for y faces, +z for z faces
        const flip = ax === 2 ? sg < 0 : sg > 0;
        const ord = ORD[flip ? 1 : 0];
        if (nv + 6 > cap) grow();
        for (let t = 0; t < 6; t++) {
          const q = ord[t], i3 = nv * 3;
          pos[i3] = QV[q * 3]; pos[i3 + 1] = QV[q * 3 + 1]; pos[i3 + 2] = QV[q * 3 + 2];
          nrm[i3] = ax === 0 ? sg : 0; nrm[i3 + 1] = ax === 1 ? sg : 0; nrm[i3 + 2] = ax === 2 ? sg : 0;
          mt[nv] = curMat; ea[nv] = curEarth; pz[nv] = curPaint; sf[nv] = curSoft; shade[nv++] = QS[q];
        }
      };
      // a triangle on a face's plane (ax, sg as quad), its corners [a, b] three pairs; wound to face the way sg does
      const tri = (ax, sg, plane, A, tint) => {
        if (nv + 3 > cap) grow();
        const P = (i) => ax === 0 ? [plane, A[i * 2 + 1], A[i * 2]] : [A[i * 2], A[i * 2 + 1], plane];
        const p0 = P(0), p1 = P(1), p2 = P(2);
        const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
        const c = ax === 0 ? uy * vz - uz * vy : ux * vy - uy * vx, o = c * sg > 0 ? [p0, p1, p2] : [p0, p2, p1];
        for (const q of o) {
          const i3 = nv * 3; pos[i3] = q[0]; pos[i3 + 1] = q[1]; pos[i3 + 2] = q[2];
          nrm[i3] = ax === 0 ? sg : 0; nrm[i3 + 1] = 0; nrm[i3 + 2] = ax === 2 ? sg : 0;
          mt[nv] = curMat; ea[nv] = curEarth; pz[nv] = curPaint; sf[nv] = curSoft; shade[nv++] = tint;
        }
      };
      // The mouth of a slot not cut square: each of its corners eaten away along a curve, by its own amount, on the
      // face's plane (what is drawn only: the slot a body holds is as it was). The top corners by much, the bottom ones,
      // either end of the edge a hand takes, by little, so that edge is drawn true across most of its width.
      const MA = new Float64Array(6);
      const mouth = (ax, sg, plane, a0, a1, ya, yb, ci, k, cj, tint) => {
        const w = a1 - a0, h = yb - ya, hs = (i) => (PA.hashInt((ci + tx * TN) * 7 + i * 131, (cj + tz * TN) * 13 + k * 29) & 1023) / 1023;
        for (let c = 0; c < 4; c++) {
          const top = c >= 2, left = (c & 1) === 0;
          const ra = w * (top ? 0.18 + 0.32 * hs(c) : 0.06 + 0.12 * hs(c)), rb = h * (top ? 0.3 + 0.45 * hs(c + 4) : 0.2 + 0.35 * hs(c + 4));
          const ka = left ? a0 : a1, kb = top ? yb : ya, sa = left ? 1 : -1, sb = top ? -1 : 1, ca = ka + sa * ra, cb = kb + sb * rb;
          // the fan from the corner across the quarter of an ellipse about (ca, cb), from the side to the top or floor,
          // the curve wavering in and out as broken rock does (its ends on the sides, where they meet the next piece, true)
          const wob = (i) => (i === 0 || i === 5 ? 1 : 0.7 + 0.6 * hs(c * 8 + i + 16));
          for (let i = 0; i < 5; i++) {
            const t0 = (i / 5) * Math.PI / 2, t1 = ((i + 1) / 5) * Math.PI / 2, w0 = wob(i), w1 = wob(i + 1);
            MA[0] = ka; MA[1] = kb;
            MA[2] = ka + sa * ra * (1 - Math.cos(t0)) * w0; MA[3] = kb + sb * rb * (1 - Math.sin(t0)) * w0;
            MA[4] = ka + sa * ra * (1 - Math.cos(t1)) * w1; MA[5] = kb + sb * rb * (1 - Math.sin(t1)) * w1;
            tri(ax, sg, plane, MA, tint);
          }
        }
        // a bite out of the roof somewhere along it, and a bulge from one cheek, each its own size
        for (let r = 0; r < 2; r++) {
          const u = r ? 0.55 + 0.3 * hs(49) : 0.15 + 0.3 * hs(40), bw = w * (0.1 + 0.15 * hs(41 + r * 10)), bd = h * (0.06 + 0.16 * hs(42 + r * 10));
          MA[0] = a0 + u * w - bw; MA[1] = yb; MA[2] = a0 + u * w + bw; MA[3] = yb; MA[4] = a0 + u * w + (hs(43 + r * 10) - 0.5) * bw; MA[5] = yb - bd; tri(ax, sg, plane, MA, tint);
        }
        for (let r = 0; r < 2; r++) {
          const cl = r === 0, cx = cl ? a0 : a1, cv = ya + h * (0.35 + 0.4 * hs(45 + r * 10)), ch = h * (0.15 + 0.2 * hs(46 + r * 10)), cw = w * (0.03 + 0.1 * hs(47 + r * 10));
          MA[0] = cx; MA[1] = cv - ch; MA[2] = cx; MA[3] = cv + ch; MA[4] = cx + (cl ? cw : -cw); MA[5] = cv + (hs(48 + r * 10) - 0.5) * ch; tri(ax, sg, plane, MA, tint);
        }
      };
      // A knob (W.roundNubs) drawn not as a box but as a prism of broken outline: its top edge, where the hand takes it,
      // level and true across most of its width, its top corners nicked a little, its lower corners rounded away by
      // their own amounts along wavering curves; its sides run straight back to the face. What is drawn only: the knob
      // a body holds is the box it was. (The sides take the nearest axis's normal: the stone's edge blunting assumes it.)
      const KO = [];
      const knob = (ax, sg, front, back, a0, a1, y0, y1, ci, k, cj, tint) => {
        const w = a1 - a0, h = y1 - y0, hs = (i) => (PA.hashInt((ci + tx * TN) * 11 + i * 97 + Math.round(a0 * 400), (cj + tz * TN) * 5 + k * 37 + Math.round(y1 * 400)) & 1023) / 1023;
        const P = (a, y) => ax === 0 ? [0, y, a] : [a, y, 0];
        KO.length = 0;
        const tc0 = w * 0.1 * hs(1), tc1 = w * 0.1 * hs(2);
        // (the outline, going round: top left, top right, down the right side, along the bottom, up the left)
        KO.push([a0 + tc0, y1], [a1 - tc1, y1], [a1, y1 - Math.min(tc1, h * 0.3)]);
        const corner = (ka, kb, sa, sb, i) => {
          const ra = Math.min(w * (0.2 + 0.3 * hs(i)), h * 2), rb = h * (0.3 + 0.4 * hs(i + 1));
          for (let j = 0; j <= 4; j++) {
            const t = (j / 4) * Math.PI / 2, f = j === 0 || j === 4 ? 1 : 0.75 + 0.5 * hs(i + 2 + j);
            // from the side (j 0) to the bottom (j 4) of a corner at (ka, kb), eaten toward the knob's middle
            KO.push([ka + sa * ra * (1 - Math.cos(t)) * f, kb + sb * rb * (1 - Math.sin(t)) * f]);
          }
        };
        corner(a1, y0, -1, 1, 10);
        const n0 = KO.length;
        corner(a0, y0, 1, 1, 20);
        // (the left corner's points run from its side to its bottom; along the outline we need bottom to side)
        const lc = KO.splice(n0); lc.reverse(); for (const q of lc) KO.push(q);
        KO.push([a0, y1 - Math.min(tc0, h * 0.3)]);
        let ca = 0, cy = 0;
        for (const q of KO) { ca += q[0]; cy += q[1]; }
        ca /= KO.length; cy /= KO.length;
        const put = (p3, nx, ny, nz, sh) => { const i3 = nv * 3; pos[i3] = p3[0]; pos[i3 + 1] = p3[1]; pos[i3 + 2] = p3[2]; nrm[i3] = nx; nrm[i3 + 1] = ny; nrm[i3 + 2] = nz; mt[nv] = curMat; ea[nv] = curEarth; pz[nv] = curPaint; sf[nv] = curSoft; shade[nv++] = sh; };
        const at = (a, y, d) => { const q = P(a, y); if (ax === 0) q[0] = d; else q[2] = d; return q; };
        // the face: a fan from the middle, wound to face sg
        const fn = [ax === 0 ? sg : 0, 0, ax === 2 ? sg : 0];
        for (let i = 0; i < KO.length; i++) {
          const p = KO[i], q = KO[(i + 1) % KO.length];
          if (nv + 3 > cap) grow();
          const tri3 = [at(ca, cy, front), at(p[0], p[1], front), at(q[0], q[1], front)];
          // (the outline runs clockwise in (a, y) seen from +a x +y; flip as quad's ORD does)
          const cr = (p[0] - ca) * (q[1] - cy) - (p[1] - cy) * (q[0] - ca), want = ax === 2 ? sg : -sg;
          const o = cr * want > 0 ? [0, 1, 2] : [0, 2, 1];
          for (const t of o) put(tri3[t], fn[0], fn[1], fn[2], tint * 1.05);
          // the side from this edge back to the face: its normal the edge's outward one, rounded to an axis
          let ea_ = q[1] - p[1], ey = -(q[0] - p[0]);
          if (ea_ * (p[0] + q[0] - 2 * ca) + ey * (p[1] + q[1] - 2 * cy) < 0) { ea_ = -ea_; ey = -ey; }
          const up = Math.abs(ey) >= Math.abs(ea_), ny = up ? Math.sign(ey) : 0, na = up ? 0 : Math.sign(ea_);
          const nx = ax === 0 ? 0 : na, nz = ax === 0 ? na : 0, st = up ? (ny > 0 ? 1.1 : 0.6) : 0.85;
          const S = [at(p[0], p[1], front), at(q[0], q[1], front), at(q[0], q[1], back), at(p[0], p[1], back)];
          // winding: the side's outward normal (in world) against the triangle's own
          const nW = ax === 0 ? [0, ey, ea_] : [ea_, ey, 0];
          const ux = S[1][0] - S[0][0], uy = S[1][1] - S[0][1], uz = S[1][2] - S[0][2], vx = S[2][0] - S[0][0], vy = S[2][1] - S[0][1], vz = S[2][2] - S[0][2];
          const cw = (uy * vz - uz * vy) * nW[0] + (uz * vx - ux * vz) * nW[1] + (ux * vy - uy * vx) * nW[2];
          const ord = cw > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
          if (nv + 6 > cap) grow();
          for (const t of ord) put(S[t], nx, ny, nz, tint * st);
        }
      };
      const rectDiff = cutRect;
      const N2 = new Float64Array(4), EE = new Float64Array(4);
      // rock with rock all round it shows no face, so long as none of that rock is cut back anywhere (an open side
      // trims a cell, and an inset trims the cell under it)
      const full = (ci, k, cj) => solid(ci, k, cj) && solid(ci - 1, k, cj) && solid(ci + 1, k, cj) && solid(ci, k, cj - 1) && solid(ci, k, cj + 1) && !notchAt(ci, k + 1, cj);
      const buried = (ci, k, cj) => full(ci, k, cj) && full(ci, k + 1, cj) && full(ci, k - 1, cj) && full(ci - 1, k, cj) && full(ci + 1, k, cj) && full(ci, k, cj - 1) && full(ci, k, cj + 1);
      for (let cj = 0; cj < TN; cj++) {
        for (let ci = 0; ci < TN; ci++) {
          const c = (cj + 1) * CN + (ci + 1);
          for (let k = klo[c] - 2; k <= khi[c] + 2; k++) {
            if (!solid(ci, k, cj) || buried(ci, k, cj)) continue;
            ext(ci, k, cj, EE);
            const ya = k * YL, yb = ya + YL;
            const xc = X0 + (ci + 0.5) * XZ, zc = Z0 + (cj + 0.5) * XZ;
            // beds read as bands of slightly different stone
            const bed = Math.floor(yb * 0.95 + 1.6 * M.n2(xc / 23, zc / 23) + 0.25 * M.n2(xc / 4.1, zc / 4.1));
            curMat = matOf(ci, k, cj); curPaint = PZ[G(ci, cj)];
            // cut stone in courses, each block a little different
            const tint = curMat >= MAT0 ? 1 : curMat >= 1 ? 0.86 + 0.22 * ((PA.hashInt(k * 31 + ((ci + tx * TN + ((k & 1) ? 1 : 0)) >> 1) * 7, (cj + tz * TN) >> 1) & 255) / 255) : 0.9 + 0.2 * ((PA.hashInt(bed, 911) & 255) / 255);
            const nt = notchAt(ci, k, cj);
            // sides
            for (let s = 0; s < 4; s++) {
              const dx = s === 0 ? -1 : s === 1 ? 1 : 0, dz = s === 2 ? -1 : s === 3 ? 1 : 0;
              const ax = dx ? 0 : 2, sg = dx || dz, plane = EE[s];
              curEarth = curMat ? 0 : sideEarth(ci, k, cj, dx, dz);
              // (W.hillsInk: a bank of earth one layer high, between two tops, is soft: the ink leaves it be)
              curSoft = INK && curEarth >= 128 && !solid(ci, k + 1, cj) && !solid(ci + dx, k, cj + dz) && solid(ci + dx, k - 1, cj + dz) ? 1 : 0;
              const lo0 = dx ? EE[2] : EE[0], hi0 = dx ? EE[3] : EE[1];
              if (nt && nt.s === s) {
                const a0 = slotAt(nt, lo0, hi0);
                if (a0 === a0) {
                  // the face either side of the slot, its back, its two cheeks, its floor (the edge) and its roof
                  const a1 = a0 + nt.w, back = plane - sg * nt.dd, d0 = Math.min(plane, back), d1 = Math.max(plane, back), wax = dx ? 2 : 0;
                  curSoft = 0;
                  quad(ax, sg, plane, lo0, a0, ya, yb, ci, k, cj, tint); quad(ax, sg, plane, a1, hi0, ya, yb, ci, k, cj, tint);
                  quad(ax, sg, back, a0, a1, ya, yb, ci, k, cj, tint * 0.6);
                  if (this.W && this.W.roundMouths) mouth(ax, sg, plane, a0, a1, ya, yb, ci, k, cj, tint);
                  quad(wax, 1, a0, d0, d1, ya, yb, ci, k, cj, tint * 0.75); quad(wax, -1, a1, d0, d1, ya, yb, ci, k, cj, tint * 0.75);
                  const fx0 = dx ? d0 : a0, fx1 = dx ? d1 : a1, fz0 = dx ? a0 : d0, fz1 = dx ? a1 : d1;
                  quad(1, 1, ya, fx0, fx1, fz0, fz1, ci, k, cj, tint); quad(1, -1, yb, fx0, fx1, fz0, fz1, ci, k, cj, tint * 0.6);
                  continue;
                }
              }
              if (!solid(ci + dx, k, cj + dz)) {
                // (W.hillsSlope: a soft bank is drawn as a slope down across the cell below it, not a sheer face)
                if (curSoft && SLOPE) { ramp(ax, sg, plane, lo0, hi0, ya, yb, tint); continue; }
                quad(ax, sg, plane, lo0, hi0, ya, yb, ci, k, cj, tint); continue;
              }
              ext(ci + dx, k, cj + dz, N2);
              const nlo = dx ? N2[2] : N2[0], nhi = dx ? N2[3] : N2[1];
              if (nlo > lo0) quad(ax, sg, plane, lo0, Math.min(nlo, hi0), ya, yb, ci, k, cj, tint);
              if (nhi < hi0) quad(ax, sg, plane, Math.max(nhi, lo0), hi0, ya, yb, ci, k, cj, tint);
            }
            // a nub: its face, top, underside and cheeks
            const nb = nubAt(ci, k, cj), nbx = nb && nubBox(nb, k, EE);
            curEarth = 0; curSoft = 0;
            if (nbx) {
              const start = nv;
              const lat = nb.s < 2, sg = nb.s & 1 ? 1 : -1, ax = lat ? 0 : 2, wax = lat ? 2 : 0;
              const d0 = lat ? nbx.x0 : nbx.z0, d1 = lat ? nbx.x1 : nbx.z1, a0 = lat ? nbx.z0 : nbx.x0, a1 = lat ? nbx.z1 : nbx.x1;
              if (this.W && this.W.roundNubs) knob(ax, sg, sg > 0 ? d1 : d0, sg > 0 ? d0 : d1, a0, a1, nbx.y0, nbx.y1, ci, k, cj, tint);
              else {
              quad(ax, sg, sg > 0 ? d1 : d0, a0, a1, nbx.y0, nbx.y1, ci, k, cj, tint * 1.05);
              quad(wax, -1, a0, d0, d1, nbx.y0, nbx.y1, ci, k, cj, tint * 0.85); quad(wax, 1, a1, d0, d1, nbx.y0, nbx.y1, ci, k, cj, tint * 0.85);
              const fx0 = lat ? d0 : a0, fx1 = lat ? d1 : a1, fz0 = lat ? a0 : d0, fz1 = lat ? a1 : d1;
              quad(1, 1, nbx.y1, fx0, fx1, fz0, fz1, ci, k, cj, tint * 1.1); quad(1, -1, nbx.y0, fx0, fx1, fz0, fz1, ci, k, cj, tint * 0.6);
              }
              nubRanges.push(start, nv);
            }
            // top
            curEarth = curMat ? 0 : topEarth(ci, k, cj);
            // (a top of earth whose four neighbours are each within one layer of it, and none of them over a nub's)
            curSoft = INK && curEarth >= 128 && !nbx && !solid(ci, k + 1, cj) && lvl1(ci - 1, k, cj) && lvl1(ci + 1, k, cj) && lvl1(ci, k, cj - 1) && lvl1(ci, k, cj + 1) ? 1 : 0;
            const emitTop = (x0, x1, z0, z1) => {
              quad(1, 1, yb, x0, x1, z0, z1, ci, k, cj, tint);
              tops.push((x0 + x1) / 2, yb, (z0 + z1) / 2, curMat >= MAT0 && (curMat - MAT0) >> 3 !== 5 ? 0 : (x1 - x0) * (z1 - z0)); // (nothing grows on what was built, but turf)
            };
            if (!solid(ci, k + 1, cj)) emitTop(EE[0], EE[1], EE[2], EE[3]);
            else rectDiff(EE, ext(ci, k + 1, cj, N2), emitTop);
            // underside
            if (ya > BOTTOM + 1e-6) {
              curEarth = 0; curSoft = 0;
              const emitBot = (x0, x1, z0, z1) => quad(1, -1, ya, x0, x1, z0, z1, ci, k, cj, tint * 0.9);
              if (!solid(ci, k - 1, cj)) emitBot(EE[0], EE[1], EE[2], EE[3]);
              else rectDiff(EE, ext(ci, k - 1, cj, N2), emitBot);
            }
          }
        }
        if (Date.now() - tq > 8) { yield; tq = Date.now(); }
      }

      // ---- what grows here: trees on gentle ground, never in the sea
      const props = [], r = new PA.RNG(PA.hashInt(this.seed ^ 0x7ee5, tx * 4099 + tz));
      for (let n = 0; n < 26; n++) {
        const ci = r.int(1, TN - 2), cj = r.int(1, TN - 2), c = (cj + 1) * CN + (ci + 1);
        const x = X0 + (ci + 0.5) * XZ, z = Z0 + (cj + 0.5) * XZ;
        const g = (cj + PAD) * GN + (ci + PAD);
        if (Math.hypot(H[g + 1] - H[g - 1], H[g + GN] - H[g - GN]) / (2 * XZ) > 0.55) continue;
        let k = khi[c];
        while (k >= klo[c] && !solid(ci, k, cj)) k--;
        const y = (k + 1) * YL;
        if (y < 1.5 || this.nearPad(x, z, 6)) continue;
        const P = PA.PLACES[this.placeAt(x, y, z)], L = P.look;
        if (!L.veg || L.veg === 'none') continue;
        const forest = smoothstep(-0.2, 0.5, this.N.fbm2(x / 70 + 3, z / 70 - 8, 2));
        if (!r.chance(L.vegN * (0.15 + 0.85 * forest))) continue;
        props.push({ type: 'tree', veg: L.veg, x, y, z, s: r.range(0.8, 1.5) });
      }

      // what the ruins bring besides cut stone: bars, rungs, trunks and branches, crowns, and where to say how
      const extras = nubs, hints = [], mine = (x, z) => x >= X0 && x < X0 + TILE && z >= Z0 && z < Z0 + TILE;
      for (const R of rz) {
        for (const e of R.extras) if (mine((e.x0 + e.x1) / 2, (e.z0 + e.z1) / 2)) extras.push(e);
        for (const p of R.props) if (mine(p.x, p.z)) props.push(p);
        for (const h of R.hints) if (mine(h.x, h.z)) hints.push(h);
      }
      // (and where the land itself asks for a move: the Fells' crossings)
      if (this.hintsIn) for (const h of this.hintsIn(X0, Z0, X0 + TILE, Z0 + TILE)) hints.push(h);
      return {
        tx, tz, x0: X0, z0: Z0, x1: X0 + TILE, z1: Z0 + TILE, y0, y1, boxes, props, ramps: RAMPS.length ? new Float32Array(RAMPS) : null,
        mesh: { pos: pos.slice(0, nv * 3), nrm: nrm.slice(0, nv * 3), shade: shade.slice(0, nv), mat: mt.slice(0, nv), earth: ea.slice(0, nv), soft: INK ? sf.slice(0, nv) : null, paint: this.paintAt ? pz.slice(0, nv) : null, nubRanges },
        extras, hints, ruins: rz.map((R) => R.kind),
        tops: new Float32Array(tops),
      };
    }

    // Spires: whatever stands up out of a top narrower than four and a half metres (a needle, a fin, a tower at the
    // end of a spur, the frayed crest of a ridge) is taken down to the ground round it: the heights are opened (the
    // lowest within a square that wide, then the highest of those), which leaves any broader shape as it was. A riser is a
    // step, not a spire, and keeps its height; crevasses are left out of it, so the strip between one and a lip is
    // not taken for a fin. For the tile's grid of heights H (and HC, without crevasses): per cell, the height the
    // rock is cut down to, or NaN; H is lowered to match.
    spires(H, HC, GN, LD) {
      const R = 4, A = new Float32Array(GN * GN), B = new Float32Array(GN * GN), CP = new Float32Array(GN * GN).fill(NaN);
      const pass = (src, dst, fn, init, dx) => {
        for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
          let v = init;
          for (let d = -R; d <= R; d++) {
            const ii = dx ? i + d : i, jj = dx ? j : j + d;
            if (ii < 0 || jj < 0 || ii >= GN || jj >= GN) continue;
            v = fn(v, src[jj * GN + ii]);
          }
          dst[j * GN + i] = v;
        }
      };
      pass(HC, A, Math.min, 1e9, true); pass(A, B, Math.min, 1e9, false);
      pass(B, A, Math.max, -1e9, true); pass(A, B, Math.max, -1e9, false);
      // only where there is a wall near by: the rounded top of a hill is not a spire, however narrow
      const W = new Float32Array(GN * GN), W2 = new Float32Array(GN * GN);
      for (let j = 1; j < GN - 1; j++) for (let i = 1; i < GN - 1; i++) {
        const g = j * GN + i, h = HC[g];
        W[g] = Math.max(Math.abs(HC[g + 1] - h), Math.abs(HC[g - 1] - h), Math.abs(HC[g + GN] - h), Math.abs(HC[g - GN] - h));
      }
      pass(W, W2, Math.max, 0, true); pass(W2, W, Math.max, 0, false);
      for (let g = 0; g < GN * GN; g++) {
        if ((LD && LD[g]) || HC[g] - B[g] < 0.6 || W[g] < 2) continue;
        const c = Math.ceil(B[g] / YL) * YL;
        CP[g] = c; if (H[g] > c) H[g] = c;
      }
      return CP;
    }

    // Narrow tops: a pillar, the crest of a fin or the tip of a spur, where the ground falls away on most sides within
    // a couple of metres. Erosion leaves these as needles, which nothing could stand on. Each one is given a flat top
    // at its highest point, as wide as the ground within a metre of that height, and a pillar that stands clear of most
    // of what is round it is never narrower than three cells, so a climber who gets there has somewhere to stand. For the tile's grid of terraced heights H: per cell, the
    // height of the flat top over it, or NaN.
    plateaus(H, CW, GN, LD) {
      const PL = new Float32Array(GN * GN).fill(NaN), R = 4, TOP = 2, SPREAD = 3, lo = PAD - 1 - SPREAD, hi = PAD + TN + SPREAD;
      for (let j = lo; j <= hi; j++) for (let i = lo; i <= hi; i++) {
        const g = j * GN + i, h = H[g];
        if (CW[g] > 0 || h < 3 || (LD && LD[g])) continue;
        let top = true, low = 0, n = 0;
        for (let b = -R; b <= R && top; b++) for (let a = -R; a <= R; a++) {
          const d2 = a * a + b * b;
          if (d2 > R * R + 1) continue;
          const v = H[(j + b) * GN + i + a];
          // the highest within a metre (ties go to the first in the grid, the same from whichever tile it is seen)
          if (d2 <= TOP * TOP + 1 && (v > h || (v === h && (b < 0 || (b === 0 && a < 0))))) { top = false; break; }
          n++;
          if (v < h - 2.5) low++;
        }
        if (!top || low < 0.5 * n) continue;
        // a pillar, standing clear of most of what is round it, is made wider; a point on the edge of a bench only level
        const P = Math.floor(h / YL) * YL, pillar = low >= 0.7 * n;
        for (let b = -SPREAD; b <= SPREAD; b++) for (let a = -SPREAD; a <= SPREAD; a++) {
          if (a * a + b * b > SPREAD * SPREAD + 1) continue;
          const q = (j + b) * GN + i + a;
          if (CW[q] > 0 || (LD && LD[q]) || !(H[q] >= P - 1 || (pillar && Math.abs(a) <= 1 && Math.abs(b) <= 1))) continue;
          if (!(PL[q] >= P)) PL[q] = P;
        }
      }
      return PL;
    }

    // crevasses: a slot sunk into the middle of a wide bench, running along it. Narrow ones can be jumped; the wide
    // ones mean a drop and a roll, a way round, or whatever was built across them. Writes half width and depth.
    crevasse(x, z, o, CW, CV, g) {
      CW[g] = 0; CV[g] = 0;
      const dr = o[5], gU = o[6];
      if (dr < 4) return;
      // up on the ridge the benches are narrow and split more often, by cracks a body can jump
      const hi = this.summit ? smoothstep(0.72, 0.86, o[0] / this.summit.y) : 0, g0 = -0.02 - 0.3 * hi;
      const gate = this.M.n2(x / 52 + 11.5, z / 52 - 23.5);
      if (gate < g0 + 0.45 * (1 - o[8 + SH.crev])) return;
      const wn = this.M.n2(x / 90 - 4.5, z / 90 + 9.5);
      let hw = wn > 0.2 ? 2.8 + 0.9 * smoothstep(0.2, 0.6, wn) : 0.8 + 1.3 * smoothstep(-0.6, 0.2, wn);
      hw += (0.8 + 0.5 * smoothstep(-0.4, 0.4, wn) - hw) * hi;
      if (1 / gU < 2 * hw + 3 - 1.2 * hi || this.nearPad(x, z, 10)) return;
      CW[g] = hw; CV[g] = 11 * smoothstep(g0, g0 + 0.18, gate);
    }
    crevasseAt(x, z) {
      const o = this.heightG(x, z), CW = this._cw || (this._cw = new Float32Array(1)), CV = this._cv || (this._cv = new Float32Array(1));
      this.crevasse(x, z, o, CW, CV, 0);
      const f = o[4] - Math.floor(o[4]);
      return { hw: CW[0], depth: CV[0], off: (f - 0.5) / o[6], inside: CW[0] > 0 && Math.abs(f - 0.5) < CW[0] * o[6], gU: o[6], U: o[4], gx: o[1], gz: o[2] };
    }
    ruinsIn(x0, z0, x1, z1) { return this.ruins ? this.ruins.inRect(x0, z0, x1, z1) : []; }

    nearPad(x, z, more) { for (const P of this.pads) if (Math.hypot(x - P.x, z - P.z) < P.r + (more || 0)) return true; return false; }

    // the height a body standing at (x, z) would stand at: the top of the rock in that column
    standY(x, z) {
      const it = this.tile(Math.floor(x / TILE), Math.floor(z / TILE));
      let res; while (!(res = it.next()).done);
      const t = res.value;
      let best = -1e9;
      for (const b of t.boxes) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && b.y1 > best) best = b.y1;
      return best;
    }
  }

  // how deep the coarsest gullies cut (m), and how the cliffs of each stretch are shaped: a kind of mountain made after
  // this one may change either
  Terrain.prototype.erode = 7.5;
  // (a waymark stands on a bench under a riser at least this tall)
  Terrain.prototype.markDrop = 3.5;
  // which stretch (x, z) is for what is laid out on it: where a world names its stretches otherwise (TerrainD), the
  // stretch of the mountain it stands for
  Terrain.prototype.stretchAt = function (x, y, z) { return this.placeAt(x, y, z); };
  Terrain.prototype.shapeV = SHAPE_V;
  // how much of a face is sparse (pockets, insets and nubs far apart, to throw for) and how much of a riser's foot is
  // kept blank (jump for the first hold, or kick off the wall): the lower sparseCut and blankCut, the more of each
  Terrain.prototype.sparseCut = -0.22;
  Terrain.prototype.blankCut = 0.42;
  // how far round the start the risers are kind (easy): holds close together, none blank at the foot, leaning out
  // less; all of it within easyR[0] metres of the start, fading to none by easyR[1]. None on the mountain.
  Terrain.prototype.easyR = null;
  Terrain.prototype.easy = function (x, z) {
    const E = this.easyR, S = this._start0 || this.start; // (_start0: where the start was found, TerrainC hillsShore)
    if (!E || !S) return 0;
    const d = Math.hypot(x - S.x, z - S.z);
    return d <= E[0] ? 1 : d >= E[1] ? 0 : (E[1] - d) / (E[1] - E[0]);
  };
  Terrain.shapeVector = (o) => SHAPE_KEYS.map((q) => o[q]);
  Object.assign(Terrain, { XZ, YL, TILE, TN, BOTTOM, TIERS, ORDER, FAR_SIDE, SHAPES, BLK, LAID, UDIR, BARE });
  PA.Terrain = Terrain;
})(typeof globalThis !== 'undefined' ? globalThis : this);
