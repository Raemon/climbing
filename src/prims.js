// prims.js — the moves a Haar zone is made of (design v4 §1): for each verb its bands (what a generator may draw, what
// zcheck proves a way with, and the furthest a strong player gets), and a template that builds one move of it in a
// frame, with the volumes it keeps for itself and where its misses fall. Pure.
//
// A frame is a line on a grid axis: s along it from the take-off edge (s = 0), t across it (to the right). A template is
// (params, frame, cursor) -> { verb, band, p, boxes, extras, takeoff, landing, keepout, nohold, footprints, exits, mv,
// cur }, where boxes are role boxes { a: [x0, y0, z0, x1, y1, z1], kind: 'solid' | 'thin' | 'recess', role } (extras:
// the thin ones again, as the world takes them), mv is the move as test/drive.js drives it, and cur is where the next
// move takes off.
(function (root) {
  'use strict';
  const PA = root.PA;
  const PITCH = 0.7, HW = 0.28, BASE = -3, HANG = 1.1, RUNG = [0.02, 0.12];

  // the furthest gap a driven body clears (test/drive.js on built frames, edges 0.05 apart) for a rise of the landing:
  // a standing jump, a hop (a jog, about 4.2 m/s) and a long jump (a full run). A landing just under the take-off is
  // the worst: the body drops past its lip too little to vault onto it.
  const REACH = {
    S: [[-2, 1.85], [-1.5, 1.7], [-1.25, 1.65], [-1, 1.55], [-0.75, 1.45], [-0.5, 1.35], [-0.25, 1.25], [0, 1.85], [1.5, 1.85]],
    H: [[-2, 3.15], [-1.5, 2.95], [-1.25, 2.8], [-1, 2.7], [-0.75, 2.55], [-0.5, 2.4], [-0.25, 2.25], [0, 2.9], [1.5, 2.9]],
    LJ: [[-2, 4.45], [-1.5, 4.1], [-1.25, 3.9], [-1, 3.75], [-0.75, 3.55], [-0.5, 3.35], [-0.25, 3.1], [0, 3.85], [1.5, 3.85]],
  };
  // (the reach at a rise, read safe: the less of the two measures either side for a proof, the more for a bypass)
  const reach = (v, r, most) => {
    const tab = REACH[v];
    if (r <= tab[0][0]) return tab[0][1];
    for (let i = 1; i < tab.length; i++) if (Math.abs(r - tab[i][0]) < 1e-6) return tab[i][1]; else if (r < tab[i][0]) return (most ? Math.max : Math.min)(tab[i - 1][1], tab[i][1]);
    return tab[tab.length - 1][1];
  };
  const OUT = 1.05;

  // Each verb: its parameter, three bands (easy for teaching, mid, hard for lethal cruxes), inner (what zcheck proves
  // a way with), outer (the measured limit + 5%: what zcheck looks for bypasses with) and the weaker verb a move of it
  // must be out of reach of. Ranges are [lo, hi]; numbers are metres.
  const BANDS = {
    H: { p: 'gap', easy: [1.5, 2.0], mid: [2.0, 2.4], hard: [2.4, 2.6], rise: [-1.25, 0.5], run: 1, weaker: 'S' },
    LJ: { p: 'gap', easy: [2.9, 3.1], mid: [3.1, 3.3], hard: [3.3, 3.5], rise: [-1, 0.5], run: 4, weaker: 'H' },
    V: { p: 'h', easy: [0.75, 1.25], mid: [0.75, 1.25], hard: [0.75, 1.25], inner: [0.6, 1.25], outer: 1.37, weaker: 'walk' },
    C: { p: 'h', easy: [1.75, 2.25], mid: [2.25, 2.6], hard: [2.6, 2.9], inner: [1.3, 2.9], outer: 3.31, weaker: 'V' },
    K: { p: 'h', easy: [3.4, 3.5], mid: [3.5, 3.65], hard: [3.65, 3.75], inner: [2.9, 3.75], outer: 4.2, run: 3, weaker: 'C' },
    WR: { p: 'gap', easy: [5.0, 5.5], mid: [5.5, 7.0], hard: [7.0, 8.5], inner: [4.5, 8.5], outer: 11.8, rise: [-0.25, 0.25], run: 4, wall: [4.5, 5.0], off: [0.55, 0.85], weaker: 'LJ' },
    WJ: { p: 'apart', easy: [3.5, 3.7], mid: [3.7, 3.9], hard: [3.9, 4.0], outer: 4.7, rise: [1.5, 1.8], run: 4, at: 5 },
    F: { p: 'h', easy: [4.5, 6], mid: [6, 8], hard: [8, 10], cls: { easy: 2, mid: 1, hard: 0 }, outer: 0.86, weaker: 'K' },
    Ba: { p: 'len', easy: [4.5, 6], mid: [6, 8], hard: [8, 10], weaker: 'LJ' },
    Dy: { p: 'dv', easy: [1.2, 1.4], mid: [1.4, 1.6], hard: [1.6, 1.75], outer: 1.95, side: { easy: [2.0, 2.4], mid: [2.4, 2.9], hard: [2.9, 3.3], outer: 3.7 }, weaker: 'F' },
    Lo: { p: 'deep', easy: [1.0, 1.0], mid: [0.75, 0.75], hard: [0.5, 0.5], below: [0.5, 1.0], weaker: 'walk' },
    Ro: { p: 'h', easy: [5, 8], mid: [10.6, 11.5], hard: [11.5, 13], outer: 14, weaker: 'walk' },
    Sb: { p: 'h', easy: [4.5, 6], mid: [6, 8], hard: [8, 10], weaker: 'K' },
    Cr: { p: 'clear', easy: [1.0, 1.25], mid: [1.0, 1.25], hard: [1.0, 1.25], outer: 1.0, len: [1.5, 3], weaker: 'stand' },
    Sw: { p: 'gap', easy: [5, 6], mid: [6, 7], hard: [7, 8], weaker: 'LJ' },
  };
  const VERBS = Object.keys(BANDS);
  // what a verb's weaker one reaches, past which a move of it is needed (for a jump, at the rise r)
  function weakerOuter(v, r) {
    const w = BANDS[v].weaker;
    if (REACH[w]) return reach(w, r, true) * OUT;
    if (w === 'walk') return PA.TUNE.stepH;
    if (w === 'stand') return PA.TUNE.standH;
    return BANDS[w] && BANDS[w].outer;
  }
  // a band's range of the verb's parameter, for a jump at rise r (scaled to the reach there, and clear of the weaker
  // verb's): null where there is none
  function range(v, band, r) {
    const B = BANDS[v], [lo, hi] = B[band];
    if (!REACH[v]) return [lo, hi];
    const k = Math.min(1, reach(v, r || 0) / reach(v, 0)), a = Math.max(lo * k, weakerOuter(v, r || 0) + 0.05), b = hi * k;
    return a < b ? [a, b] : null;
  }

  // ------------------------------------------------------------------ frames
  // a frame on a grid axis: o on the line at s = 0, d along it; t is to the right of d
  function frame(o, d) {
    const [ox, oz] = o, [dx, dz] = d, nx = -dz, nz = dx;
    const at = (s, t) => [ox + dx * s + nx * t, oz + dz * s + nz * t];
    return {
      o, d, n: [nx, nz], at,
      s: (x, z) => (x - ox) * dx + (z - oz) * dz,
      t: (x, z) => (x - ox) * nx + (z - oz) * nz,
      // the box between s0..s1, t0..t1, y0..y1
      box(s0, s1, t0, t1, y0, y1) { const [x0, z0] = at(s0, t0), [x1, z1] = at(s1, t1); return [Math.min(x0, x1), y0, Math.min(z0, z1), Math.max(x0, x1), y1, Math.max(z0, z1)]; },
    };
  }

  // ------------------------------------------------------------------ templates
  // one move being built: its boxes, reservations and misses
  class Move {
    constructor(v, band, p, F, cur) {
      Object.assign(this, { verb: v, band, p, F, boxes: [], extras: [], keepout: [], nohold: [], footprints: [], exits: [] });
      this.y0 = cur.y; this.base = cur.base === undefined ? BASE : cur.base;
    }
    solid(s0, s1, t0, t1, y0, y1, role) { this.boxes.push({ a: this.F.box(s0, s1, t0, t1, y0, y1), kind: 'solid', role: role || 'top' }); }
    // a hold or a bar: hands only
    thin(s0, s1, t0, t1, y0, y1, role) { const a = this.F.box(s0, s1, t0, t1, y0, y1); this.boxes.push({ a, kind: 'thin', role: role || 'hold' }); this.extras.push({ x0: a[0], y0: a[1], z0: a[2], x1: a[3], y1: a[4], z1: a[5], kind: role === 'bar' ? 'bar' : 'rung', thin: true }); }
    // a top standing on its own from the sea floor
    top(s0, s1, t0, t1, y, role) { this.solid(s0, s1, t0, t1, this.base, y, role || 'top'); }
    // the body's path: from take-off to landing, two metres over its head and a metre either side
    sweep(s0, s1, y0, y1, w) { w = w || 1; this.keepout.push(this.F.box(s0, s1, -w - HW, w + HW, Math.min(y0, y1) + 0.05, Math.max(y0, y1) + PA.TUNE.standH + 2)); }
    noHold(s0, s1, t0, t1, y0, y1) { this.nohold.push(this.F.box(s0, s1, t0, t1, y0, y1)); }
    // a miss: where a body that comes off the move falls from (it lands on whatever is under that point; a hanging body's
    // feet are HANG under its hands)
    miss(kind, s, t, y) { const [x, z] = this.F.at(s, t); this.footprints.push({ kind, x, z, y }); }
    done(mv, landing, cur) {
      this.mv = Object.assign({ verb: this.verb, o: this.F.o, d: this.F.d, y0: this.y0 }, mv);
      this.takeoff = { s: 0, y: this.y0 };
      this.landing = landing;
      this.cur = cur;
      return this;
    }
  }
  // the take-off top (a long enough run-up behind the edge): built by the move before, or by rest()
  const T = {};
  // H, LJ: a gap to a top at a rise
  const gapJump = (v) => (p, F, cur) => {
    const m = new Move(v, p.band, p, F, cur), y1 = m.y0 + p.rise, L = p.len || 4, w = p.w || 2;
    m.top(p.gap, p.gap + L, -w / 2, w / 2, y1, 'landing');
    m.sweep(-1, p.gap + 1, m.y0, y1 + 1.2);
    m.noHold(-1, p.gap + 1, -1 - w / 2, 1 + w / 2, Math.min(m.y0, y1) - 3, Math.max(m.y0, y1) + 2.5);
    m.miss('short', p.gap / 2, 0, m.y0); m.miss('long', p.gap + L + 1, 0, y1); m.miss('left', p.gap + L / 2, w / 2 + 0.6, y1); m.miss('right', p.gap + L / 2, -w / 2 - 0.6, y1);
    return m.done({ y1, s1: p.gap, s2: p.gap + L, run: BANDS[v].run }, { s0: p.gap, s1: p.gap + L, y: y1, w }, { s: p.gap + L, y: y1 });
  };
  T.H = gapJump('H');
  T.LJ = gapJump('LJ');
  // V, C, K: a face rising from the take-off top's edge to a top h higher
  const face = (v) => (p, F, cur) => {
    const m = new Move(v, p.band, p, F, cur), y1 = m.y0 + p.h, L = p.len || 4, w = p.w || 3;
    m.top(0, L, -w / 2, w / 2, y1, 'landing');
    m.sweep(-1.5, 1, m.y0, y1);
    m.noHold(-1.5, 0, -1.5 - w / 2, 1.5 + w / 2, m.y0, y1 - 0.05);
    m.miss('short', -0.6, 0, y1);
    return m.done({ y1, s1: 0, s2: L, run: BANDS[v].run || 2 }, { s0: 0, s1: L, y: y1, w }, { s: L, y: y1 });
  };
  T.V = face('V');
  T.C = face('C');
  T.K = face('K');
  // WR: a gap with a wall along one side, from 4 m before it to 3 m past it
  T.WR = (p, F, cur) => {
    const m = new Move('WR', p.band, p, F, cur), y1 = m.y0 + (p.rise || 0), L = p.len || 5, side = p.side || 1, off = p.off || 0.6, top = m.y0 + (p.wall || 4.5);
    m.top(p.gap, p.gap + L, -1, 1, y1, 'landing');
    const t0 = side > 0 ? off : -off - 1, t1 = t0 + 1;
    m.solid(-4, p.gap + 3, t0, t1, m.base, top, 'wall');
    m.sweep(-1, p.gap + 1, m.y0, y1 + 1.4);
    m.noHold(-4, p.gap + 3, -1.5, 1.5, Math.min(m.y0, y1) - 3, top + 1);
    m.miss('short', p.gap / 2, 0, m.y0); m.miss('long', p.gap + L + 1, 0, y1); m.miss('off', p.gap / 2, -side * 1.5, m.y0 + 1);
    return m.done({ y1, s1: p.gap, s2: p.gap + L, run: 4, wall: { t: side * off, top } }, { s0: p.gap, s1: p.gap + L, y: y1, w: 2 }, { s: p.gap + L, y: y1 });
  };
  // WJ: a fin to run along on one side over the drop, and across from it a ledge (on a fin of its own) to jump to
  T.WJ = (p, F, cur) => {
    const m = new Move('WJ', p.band, p, F, cur), side = p.side || 1, off = 0.6, y1 = m.y0 + p.rise, L = p.len || 5, at = p.at || BANDS.WJ.at;
    m.solid(-4, at + L, side > 0 ? off : -off - 1, side > 0 ? off + 1 : -off, m.base, m.y0 + 4.5, 'wall');
    const near = side * (off - p.apart), t0 = side > 0 ? near - 1.5 : near, t1 = t0 + 1.5;
    m.top(at, at + L, t0, t1, y1, 'landing');
    m.sweep(-1, at + L, m.y0, y1 + 1);
    m.noHold(-4, at + L, Math.min(t0, -side * off) - 1, Math.max(t1, side * off) + 1, m.y0 - 4, y1 + 2);
    m.miss('short', at / 2, side * (off - p.apart / 2), m.y0); m.miss('long', at + L + 1, near - side * 0.75, y1);
    // (the driver's record: the landing is across, at t0..t1, from s = at)
    return m.done({ y1, s1: at, s2: at + L, run: 4, wall: { t: side * off, top: m.y0 + 4.5 }, tland: [t0, t1] }, { s0: at, s1: at + L, y: y1, w: 1.5, t: (t0 + t1) / 2 }, { s: at + L, y: y1, t: (t0 + t1) / 2 });
  };
  // the holds of a face at s = 0 rising from y0 to y1: two columns at t = +-c, a hold every PITCH from y0 + 2 up to
  // within a PITCH of the top; depth by class (tips, half, full)
  const DEPTH = [0.028, 0.06, 0.12];
  function holdsUp(m, y0, y1, c, cls, from) {
    const pts = [], d = DEPTH[cls];
    for (let y = from === undefined ? y0 + 2.0 : from, k = 0; y < y1 - 0.05; y += PITCH, k++) {
      for (const t of [-c, c]) { m.thin(-d, 0, t - 0.15, t + 0.15, y - 0.08, y, 'hold'); pts.push([...m.F.at(-0.01, t), y]); }
    }
    return pts.map(([x, z, y]) => [x, y, z]);
  }
  // F, Sb: a face (slab: steps that cannot be stood on) from the take-off top up h to a top; holds in two columns
  T.F = (p, F, cur) => {
    const m = new Move('F', p.band, p, F, cur), y1 = m.y0 + p.h, L = p.len || 3, w = p.w || 3, cls = p.cls === undefined ? 2 : p.cls;
    m.top(0, L, -w / 2, w / 2, y1, 'landing');
    const holds = holdsUp(m, m.y0, y1, 0.4, cls);
    m.noHold(-1, 0, -1.9, 1.9, m.y0, y1 + 0.1);
    for (const q of holds) m.miss('drop', -0.6, F.t(q[0], q[2]), q[1] - HANG);
    return m.done({ y1, s1: 0, s2: L, holds: holds.sort((a, b) => a[1] - b[1]), run: 4 }, { s0: 0, s1: L, y: y1, w }, { s: L, y: y1 });
  };
  T.Sb = (p, F, cur) => {
    const m = new Move('Sb', p.band, p, F, cur), y1 = m.y0 + p.h, L = p.len || 3, w = p.w || 3, n = Math.round(p.h / 0.5), back = 0.15, holds = [];
    // steps 0.5 tall, each 0.15 further back, the last a full top; the take-off top runs under them
    for (let k = 0; k < n; k++) {
      const s = k * back, y = m.y0 + (k + 1) * (p.h / n);
      if (k === n - 1) m.solid(s, s + L, -w / 2, w / 2, m.base, y, 'landing');
      else { m.boxes.push({ a: F.box(s, s + back, -w / 2, w / 2, m.base, y), kind: 'solid', role: 'slab' }); if (y > m.y0 + 1.3) for (const t of [-0.4, 0.4]) holds.push([...F.at(s + back - 0.01, t), y]); }
    }
    m.noHold(-1, 0, -1.9, 1.9, m.y0, y1 + 0.1);
    for (const q of holds) m.miss('drop', -0.6, F.t(q[0], q[1]), q[2] - HANG);
    return m.done({ y1, s1: (n - 1) * back, s2: (n - 1) * back + L, face: 0, holds: holds.map(([x, z, y]) => [x, y, z]), run: 4 }, { s0: (n - 1) * back, s1: (n - 1) * back + L, y: y1, w }, { s: (n - 1) * back + L, y: y1 });
  };
  // Ba: a bar along the way over a gap, two metres over the take-off top, from just behind the edge to past the landing
  T.Ba = (p, F, cur) => {
    const m = new Move('Ba', p.band, p, F, cur), y1 = m.y0, L = p.landLen || 4, by = m.y0 + 2.0;
    m.top(p.len, p.len + L, -1, 1, y1, 'landing');
    m.thin(-1, p.len + 1.5, -0.03, 0.03, by - 0.08, by, 'bar');
    m.sweep(-1, p.len + 1, m.y0, y1, 0.6);
    m.noHold(-1, p.len + 1.5, -1.5, 1.5, m.y0 - 3, by + 1.5);
    m.miss('drop', p.len / 2, -0.35, by - HANG);
    const [x, z] = F.at(-0.6, -0.03);
    return m.done({ y1, s1: p.len, s2: p.len + L, holds: [[x, by, z, -F.n[0], -F.n[1]]] }, { s0: p.len, s1: p.len + L, y: y1, w: 2 }, { s: p.len + L, y: y1 });
  };
  // Dy: a blank face with a hold under the top (up), or a rail to the side of the column of holds under the top (side)
  T.Dy = (p, F, cur) => {
    const m = new Move('Dy', p.band, p, F, cur), L = p.len || 3, w = p.w || 4, side = !!p.dh;
    // (the hold thrown from is high enough that nothing from the take-off top reaches the top)
    const a = m.y0 + (p.at !== undefined ? p.at : 2.0 + PITCH * Math.max(0, Math.ceil((4.6 - 2.0 - (side ? 1.5 : p.dv)) / PITCH))), y1 = side ? a + 1.5 : a + p.dv, d = DEPTH[2];
    m.top(0, L, -w / 2 - (side ? p.dh : 0), w / 2 + (side ? p.dh : 0), y1, 'landing');
    const col = holdsUp(m, m.y0, a - 0.1, 0.4, 2), rw = side ? 0.3 : 0.6;
    m.thin(-d, 0, -rw, rw, a - 0.08, a, 'hold');
    let b;
    if (side) {
      m.thin(-d, 0, p.dh - 0.3, p.dh + 0.3, a - 0.08, a, 'hold');
      b = [...F.at(-0.01, p.dh), a];
      for (let y = a + PITCH; y < y1 - 0.05; y += PITCH) m.thin(-d, 0, p.dh - 0.3, p.dh + 0.3, y - 0.08, y, 'hold');
    } else b = [...F.at(-0.01, 0), y1];
    m.noHold(-1, 0, -2 - (side ? p.dh : 0), 2 + (side ? p.dh : 0), a + 0.1, y1 - 0.05);
    m.miss('drop', -0.6, side ? p.dh / 2 : 0, a - HANG);
    const [ax, az] = F.at(-0.01, 0);
    return m.done({ y1, s1: 0, s2: L, holds: [[ax, a, az, -F.d[0], -F.d[1]], [b[0], b[2], b[1]]], ladder: col }, { s0: 0, s1: L, y: y1, w }, { s: L, y: y1 });
  };
  // Lo: the take-off top's edge with a sheer face under it, and a ledge sticking out of it a hang and a drop below
  T.Lo = (p, F, cur) => {
    const m = new Move('Lo', p.band, p, F, cur), y1 = m.y0 - HANG - p.below, w = p.w || 3;
    m.solid(-1, 0, -w / 2, w / 2, m.base, m.y0, 'lip');
    m.solid(0, p.deep, -w / 2, w / 2, m.base, y1, 'landing');
    m.noHold(0, p.deep + 1, -w / 2, w / 2, y1 + 0.05, m.y0 - 0.05);
    m.miss('walk', 1.6, 0, m.y0);
    return m.done({ y1, s1: 0, s2: p.deep }, { s0: 0, s1: p.deep, y: y1, w }, { s: p.deep, y: y1 });
  };
  // Ro: a drop off the edge onto open ground 4 x 4 or more
  T.Ro = (p, F, cur) => {
    const m = new Move('Ro', p.band, p, F, cur), y1 = m.y0 - p.h, L = p.len || 5;
    m.top(0, L, -2.5, 2.5, y1, 'landing');
    m.sweep(-1, 3, y1, m.y0);
    return m.done({ y1, s1: 0, s2: L }, { s0: 0, s1: L, y: y1, w: 5 }, { s: L, y: y1 });
  };
  // Cr: a passage clear only crouched, through a block too tall to get over
  T.Cr = (p, F, cur) => {
    const m = new Move('Cr', p.band, p, F, cur), L = p.len || 2, y1 = m.y0;
    m.top(0, L + 3, -1.5, 1.5, m.y0, 'landing');
    m.solid(0, L, -1.5, 1.5, m.y0 + p.clear, m.y0 + 5, 'roof');
    m.solid(0, L, -2.5, -0.75, m.y0, m.y0 + 5, 'wall'); m.solid(0, L, 0.75, 2.5, m.y0, m.y0 + 5, 'wall');
    m.keepout.push(F.box(-1, L + 1, -0.75, 0.75, m.y0 + 0.05, m.y0 + p.clear - 0.05));
    return m.done({ y1, s1: L, s2: L + 3 }, { s0: L, s1: L + 3, y: y1, w: 1.5 }, { s: L + 3, y: y1 });
  };
  // the way out of the sea: rungs up a face at s from the water to the top (a ladder), a ramp of steps up out of it
  // (a slipway), or a top just over it (a haul-out)
  function ladder(m, s, y1, t) {
    const pts = [], wy = m.water === undefined ? 0 : m.water;
    for (let y = y1 - PITCH; y >= wy - 0.3 - 1e-6; y -= PITCH) { m.thin(s - RUNG[1], s - RUNG[0], t - 0.3, t + 0.3, y - 0.05, y, 'rung'); pts.unshift([...m.F.at(s - 0.07, t), y]); }
    m.exits.push({ kind: 'ladder', a: m.F.box(s - 0.5, s, t - 0.5, t + 0.5, wy - 1.3, y1) });
    return pts.map(([x, z, y]) => [x, y, z]);
  }
  T.exitLadder = (p, F, cur) => { const m = new Move('exit', p.band, p, F, cur), y1 = p.top; m.water = p.water || 0; m.top(0, p.len || 3, -1, 1, y1, 'landing'); const holds = ladder(m, 0, y1, 0); return m.done({ y1, s1: 0, s2: p.len || 3, holds }, { s0: 0, s1: p.len || 3, y: y1, w: 2 }, { s: p.len || 3, y: y1 }); };
  T.exitSlipway = (p, F, cur) => {
    const m = new Move('exit', p.band, p, F, cur), wy = p.water || 0, y1 = p.top;
    let s = 0;
    for (let y = wy - 1.0; y < y1; y += 0.25, s += 0.5) m.top(s, s + 0.5, -1, 1, Math.min(y, y1), 'slip');
    m.top(s, s + 3, -1, 1, y1, 'landing');
    m.exits.push({ kind: 'slipway', a: F.box(-0.5, 2, -1, 1, wy - 1.3, wy + 0.5) });
    return m.done({ y1, s1: s, s2: s + 3 }, { s0: s, s1: s + 3, y: y1, w: 2 }, { s: s + 3, y: y1 });
  };
  T.exitHaulout = (p, F, cur) => {
    const m = new Move('exit', p.band, p, F, cur), y1 = (p.water || 0) + (p.h || 0.6), L = p.len || 4;
    m.top(0, L, -1.5, 1.5, y1, 'landing');
    m.exits.push({ kind: 'haulout', a: F.box(-0.5, 0.5, -1.5, 1.5, y1 - 1.3, y1) });
    return m.done({ y1, s1: 0, s2: L }, { s0: 0, s1: L, y: y1, w: 3 }, { s: L, y: y1 });
  };
  // Sw: off the take-off top into the sea, across to a ladder up the landing's face
  T.Sw = (p, F, cur) => {
    const m = new Move('Sw', p.band, p, F, cur), y1 = p.top === undefined ? m.y0 : p.top, L = p.len || 4;
    m.water = p.water || 0;
    m.top(p.gap, p.gap + L, -1.5, 1.5, y1, 'landing');
    const holds = ladder(m, p.gap, y1, 0);
    m.miss('in', 1, 0, m.y0);
    return m.done({ y1, s1: p.gap, s2: p.gap + L, holds, run: 4 }, { s0: p.gap, s1: p.gap + L, y: y1, w: 3 }, { s: p.gap + L, y: y1 });
  };
  // a top to stand on (a rest, the patch before a crux, a start): s0..s1 back from the cursor, w wide
  T.rest = (p, F, cur) => {
    const m = new Move('rest', p.band, p, F, cur), L = p.len || 4, w = p.w || 4;
    m.top(-L, 0, -w / 2, w / 2, m.y0, p.role || 'rest');
    return m.done({ y1: m.y0, s1: -L, s2: 0 }, { s0: -L, s1: 0, y: m.y0, w }, { s: 0, y: m.y0 });
  };
  T.commit = (p, F, cur) => T.rest(Object.assign({ len: 2, w: 2, role: 'commit' }, p), F, cur);
  // a catch under a move: a floor at y over s0..s1, t0..t1
  T.catch = (p, F, cur) => { const m = new Move('catch', p.band, p, F, cur); m.top(p.s0, p.s1, p.t0, p.t1, p.y, 'catch'); return m.done({ y1: p.y, s1: p.s0, s2: p.s1 }, { s0: p.s0, s1: p.s1, y: p.y }, cur); };

  // a line of moves on frame F from a start top (opts.len long, at opts.y), each taking off where the one before landed
  // (steps: [{ verb, p }]); as an instance zcheck can check, with its in-port on the start and its out-port at the end
  function chain(F, steps, opts) {
    opts = opts || {};
    let s = 0, t = 0, y = opts.y === undefined ? 2 : opts.y;
    const moves = [T.rest({ len: opts.len || 6, w: opts.w || 4 }, F, { y, base: opts.base })];
    for (const st of steps) {
      const fr = frame(F.at(s, t), F.d), m = T[st.verb](Object.assign({ band: 'mid' }, st.p), fr, { y, base: opts.base });
      m.at = { s, t };
      moves.push(m);
      s += m.cur.s; t += m.cur.t || 0; y = m.cur.y;
    }
    const L = moves[moves.length - 1].landing, last = moves[moves.length - 1], inP = [...F.at(-(opts.len || 6) / 2, 0), moves[0].y0], out = [...frame(F.at(last.at ? last.at.s : 0, last.at ? last.at.t : 0), F.d).at((L.s0 + L.s1) / 2, L.t || 0), L.y];
    const inst = {
      moves, F, boxes: moves.flatMap((m) => m.boxes), extras: [], water: opts.water === undefined ? 0 : opts.water,
      ports: { in: [inP[0], inP[2], inP[1]], outs: [[out[0], out[2], out[1]]] }, exits: moves.flatMap((m) => m.exits.map((x) => Object.assign({ mark: 'fender' }, x))),
    };
    return inst;
  }
  // the crux record of a move in a chain: its take-off and landing points and the boxes of its holds
  function crux(inst, k) {
    const m = inst.moves[k], fr = frame(inst.F.at(m.at.s, m.at.t), inst.F.d), L = m.landing;
    const from = fr.at(-0.75, 0), to = fr.at(Math.min(L.s1 - 0.5, L.s0 + 1), L.t || 0);
    return { verb: m.verb, move: k, from: [from[0], m.y0, from[1]], to: [to[0], L.y, to[1]], holds: m.boxes.filter((b) => b.kind === 'thin').map((b) => b.a) };
  }

  // ------------------------------------------------------------------ drawing
  // a move's parameters from one band (r: an RNG)
  function sample(v, band, r, opts) {
    opts = opts || {};
    const B = BANDS[v], u = (a) => a[0] + (a[1] - a[0]) * r.next(), p = { band };
    if (B.rise && REACH[v]) {
      let g = null;
      for (let i = 0; i < 20 && !g; i++) { p.rise = Math.round(u(B.rise) * 4) / 4; g = range(v, band, p.rise); }
      if (!g) { p.rise = 0; g = range(v, band, 0); }
      p.gap = u(g);
    } else if (v === 'Dy' && opts.side) p.dh = u(B.side[band]);
    else p[B.p] = u(B[band]);
    if (v === 'WR') { p.rise = Math.round(u(B.rise) * 4) / 4; p.wall = u(B.wall); p.off = u(B.off); p.side = r.next() < 0.5 ? 1 : -1; }
    if (v === 'WJ') { p.rise = u(B.rise); p.side = r.next() < 0.5 ? 1 : -1; }
    if (v === 'F') p.cls = B.cls[band];
    if (v === 'Lo') p.below = u(B.below);
    if (v === 'Cr') p.len = u(B.len);
    return p;
  }

  // ------------------------------------------------------------------ reservations
  // a sparse grid of 0.5 m cells: what each template keeps clear of bodies (keepout) and of new holds (nohold)
  const CELL = 0.5, key = (i, j, k) => (i + 4096) * 67108864 + (k + 4096) * 8192 + (j + 4096);
  class Grid {
    constructor() { this.cells = new Map(); }
    *of(a) {
      const i0 = Math.floor(a[0] / CELL + 1e-6), i1 = Math.ceil(a[3] / CELL - 1e-6), j0 = Math.floor(a[1] / CELL + 1e-6), j1 = Math.ceil(a[4] / CELL - 1e-6), k0 = Math.floor(a[2] / CELL + 1e-6), k1 = Math.ceil(a[5] / CELL - 1e-6);
      for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) for (let k = k0; k < k1; k++) yield key(i, j, k);
    }
    reserve(owner, a, flag) {
      const C = this.cells, i0 = Math.floor(a[0] / CELL + 1e-6), i1 = Math.ceil(a[3] / CELL - 1e-6), j0 = Math.floor(a[1] / CELL + 1e-6), j1 = Math.ceil(a[4] / CELL - 1e-6), k0 = Math.floor(a[2] / CELL + 1e-6), k1 = Math.ceil(a[5] / CELL - 1e-6);
      for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) for (let k = k0; k < k1; k++) { const c = key(i, j, k); let e = C.get(c); if (!e) C.set(c, (e = {})); if (e[flag] === undefined) e[flag] = owner; }
    }
    // whose reservation (of flag) a box touches, other than the owners given
    hit(a, flag, except) {
      const C = this.cells, i0 = Math.floor(a[0] / CELL + 1e-6), i1 = Math.ceil(a[3] / CELL - 1e-6), j0 = Math.floor(a[1] / CELL + 1e-6), j1 = Math.ceil(a[4] / CELL - 1e-6), k0 = Math.floor(a[2] / CELL + 1e-6), k1 = Math.ceil(a[5] / CELL - 1e-6);
      for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) for (let k = k0; k < k1; k++) { const e = C.get(key(i, j, k)); if (e && e[flag] !== undefined && (!except || !except.includes(e[flag]))) return e[flag]; }
      return null;
    }
    // keep a move's volumes; a move whose volumes or boxes run into another's is refused (null), anything else kept
    take(m, id) {
      for (const a of m.keepout) if (this.hit(a, 'ko', [id]) !== null) return null;
      for (const b of m.boxes) if (this.hit(b.a, 'ko', [id]) !== null || (b.role !== 'landing' && this.hit(b.a, 'nh', [id]) !== null)) return null;
      for (const a of m.keepout) this.reserve(id, a, 'ko');
      for (const a of m.nohold) this.reserve(id, a, 'nh');
      return m;
    }
  }

  PA.Prims = { PITCH, RUNG, HANG, BANDS, VERBS, REACH, reach, OUT, range, weakerOuter, frame, T, sample, Grid, Move, chain, crux };
})(typeof globalThis !== 'undefined' ? globalThis : this);
