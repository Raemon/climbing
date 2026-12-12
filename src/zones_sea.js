// zones_sea.js — the Iron sea (design v4 §8.2): Pier Head, the Long Line, the Guard, Crane Basin, the Graving Docks and
// Fish Quay, laid on the shore frame (s in toward the quay's face, t across), each zone a place spec with a derivation
// of its own, embedded and proven by zones.js, generated a slice at a time in the order a climber meets them. Pure.
(function (root) {
  'use strict';
  const PA = root.PA, Zs = PA.Zones, KI = PA.KitIron;
  const E = (v, band) => ({ k: 'e', v, band: band || 'easy' });
  const q2 = (v) => Math.round(v * 2) / 2, qy = (v) => Math.round(v * 4) / 4;
  // the first of a list of fixed derivations that embeds (a place's canonical instance)
  const fixedAny = (spec, inputs, lists) => { for (const ns of lists) { try { return Zs.fixed(spec, inputs, ns); } catch (e) { if (root.SEADBG) console.log(e.message); } } throw new Error('zones_sea: no canonical instance for ' + spec.id); };
  const pickW = (r, W) => { let s = 0; for (const k in W) s += W[k]; let u = r.next() * s; for (const k in W) if ((u -= W[k]) < 0) return k; return Object.keys(W)[0]; };
  // where things stand along the frame: the pier head's back, the Guard's approach, the quay's face; the quay's top
  const AT = { pier: -252, guard: -112, quay: -6, quayTop: 2.25, water: 0 };

  // ------------------------------------------------------------------ the Long Line
  // legs of four to seven moves between moored hulls, straight in along the line; one leg parts into the hatch line
  // (long jumps over hatch covers) and the chain line (a monkey along a mooring chain, then a hop); one holds the
  // punishing crux, a hard move with a patch before it; the last ends on the Guard's approach
  const LINE_W = { H: 0.3, LJ: 0.3, V: 0.15, C: 0.1, Hd: 0.1 }, DY = { H: 0, LJ: -0.9, V: 1, C: 2.1, Ba: 0 };
  function chain(r, n, est) {
    const out = [];
    let prev = null;
    est = est || 0;
    for (let k = 0; k < n; k++) {
      let v = prev === 'V' ? 'H' : est < -0.6 ? r.pick(['C', 'V', 'V']) : pickW(r, est > 1.2 ? { H: 0.3, LJ: 0.4 } : LINE_W);
      if (v === 'Hd') v = 'H';
      est += DY[v];
      out.push(E(v, r.next() < 0.7 ? 'easy' : 'mid'));
      prev = v;
    }
    return out;
  }
  function legSpec(leg) {
    const s = {
      id: 'line.' + leg.i, place: 'line', tier: 'sea', catch: 'water', gen: 'line', difficulty: 1, keepRest: true,
      crux: leg.crux ? { type: 'P', options: leg.cruxOpts, count: 1 } : { type: 'P', options: [], count: 0 },
      grammar: { turn: 0, sep: 12 }, time: [12, 150], rest: false,
      derive: (r) => {
        const n = leg.n ? Math.max(1, leg.n + r.int(-1, 1) - (leg.split ? 2 : 0) - (leg.crux ? 1 : 0)) : leg.split ? r.int(2, 4) : leg.crux ? r.int(3, 5) : r.int(4, 6), nodes = chain(r, n);
        if (leg.split) {
          const at = r.int(Math.min(1, nodes.length), nodes.length), hatch = Array.from({ length: r.int(2, 3) }, () => E('LJ', 'mid')), lines = [E('Ba', 'easy'), E('H', 'mid')];
          nodes.splice(at, 0, { k: 'split', arms: r.next() < 0.5 ? [hatch, lines] : [lines, hatch] });
        }
        if (leg.crux) {
          const v = r.pick(leg.cruxOpts), at = r.int(Math.min(1, nodes.length), nodes.length);
          nodes.splice(at, 0, { k: 'commit' }, { k: 'crux', v, band: r.next() < 0.5 ? 'mid' : 'hard' });
          if (v === 'Ba') nodes.splice(at + 2, 0, E('H'));
        }
        return nodes;
      },
    };
    s.canonical = (inputs) => {
      const n = leg.n || 5, lists = [];
      for (const base of [['H', 'C', 'LJ', 'H', 'V', 'LJ'], ['LJ', 'H', 'V', 'H', 'LJ', 'H'], ['H', 'LJ', 'H', 'H']]) for (const m of [n, n - 1, n + 1, n - 2, n + 2, n - 3, n + 3, n + 4]) if (m >= 1) lists.push(Array.from({ length: m }, (_, k) => E(base[k % base.length])).concat(leg.crux ? [{ k: 'commit' }, { k: 'crux', v: 'LJ', band: 'mid' }, E('H')] : []));
      return fixedAny(s, inputs, lists);
    };
    return s;
  }

  // ------------------------------------------------------------------ the Guard
  // a hulk moored across the end of the line, its deck a climb up from the approach: up its welded rungs, a kick onto
  // its deckhouse, or a catch and a catch up its sides; the deck a rest the sea's ways leave from
  function guardSpec() {
    const s = {
      id: 'guard', place: 'guard', tier: 'sea', catch: 'water', gen: 'hub', difficulty: 1, keepRest: true, crux: { type: 'P', options: [], count: 0 },
      grammar: { turn: 0 }, time: [3, 90], rest: false,
      derive: (r) => r.pick([[E('K', 'easy')], [E('C'), E('C')], [E('F', 'easy')]]),
    };
    s.canonical = (inputs) => Zs.fixed(s, inputs, [E('C'), E('C')]);
    return s;
  }

  // ------------------------------------------------------------------ the sea's options
  // Each leaves the Guard's deck sideways by a way down of its own, turns in toward the quay, climbs a face out of
  // reach of the water, crosses its crux high over the sea, and comes down to the quay. side: which way off the deck.
  //   Crane Basin: hops down onto the Ship's deck; low moves among moored hulls, parting round a stack (a catch) or
  //   along a derrick (a monkey); up the crane tower; the crux off the jib (a long jump, a throw along the trolley
  //   rails, or a run along the Ship's funnel plating); down the Ship's tiers and onto the quay.
  //   The Graving Docks: a drop onto the floating dock's deck; a crawl under the hull between keel blocks or a monkey
  //   along the staging; up the wing wall's rungs; a long jump between the wing walls' ends over the dock's deck; down
  //   the far wing and onto the quay.
  const OPT = {
    crane: { after: [1, 1, 0, 1], high: 15.5, low: [1.5, 11.5], lowEnd: [4.5, 10.25], first: () => E('H', 'mid'), cruxOpts: ['LJ'], W: { H: 3, LJ: 3, C: 2, V: 1, K: 1 }, arms: [[E('C'), E('H')], [E('Ba'), E('C')], [E('K'), E('LJ', 'mid'), E('H')]] },
    graving: { lift: true, after: [1, 1, 0, 1], high: 14.5, low: [0.75, 10], lowEnd: [4.5, 9.25], first: () => ({ k: 'e', v: 'Ro', band: 'easy' }), cruxOpts: ['Ro'], W: { H: 3, LJ: 2, V: 2, C: 2, Cr: 1 }, arms: [[E('Cr'), E('C')], [E('Ba'), E('C')], [E('V'), E('H'), E('C')]] },
  };
  function optSpec(place, side, cruxOpts) {
    const O = OPT[place], opts = (cruxOpts || O.cruxOpts).filter((v) => O.cruxOpts.includes(v));
    const s = {
      id: place, place, tier: 'sea', catch: 'water', gen: 'yard', difficulty: 2, keepRest: true, commitSame: true, high: O.high, low: O.low, lowEnd: O.lowEnd,
      crux: { type: 'L', options: opts.length ? opts : O.cruxOpts, count: 1 }, grammar: { turn: 0, sep: 11 }, time: [30, 300], rest: false,
      derive: (r) => {
        const lowE = (n) => Array.from({ length: n }, () => E(pickW(r, O.W), r.next() < 0.6 ? 'easy' : 'mid'));
        const fix = (ns) => { for (let k = 1; k < ns.length; k++) if (ns[k - 1].v === 'V' && ns[k].k === 'e' && ns[k].v !== 'H') ns[k] = E('H'); return ns; };
        const arms = r.pick([[0, 1], [0, 2], [1, 2]]).map((i) => JSON.parse(JSON.stringify(O.arms[i])));
        const v = r.pick(s.crux.options), wr = v === 'WR' ? [E('WR', 'easy')] : [];
        return fix([O.first(), ...(O.lift ? [E('C')] : []), ...lowE(r.int(O.lift ? 0 : 1, O.lift ? 1 : 2)), { k: 'turn', side: -side }, ...lowE(r.int(O.after[0], O.after[1])), { k: 'split', arms }, ...lowE(r.int(O.after[2], O.after[3])), ...wr, { k: 'climb' }, ...(v === 'Ro' ? [{ k: 'turn', side }] : []), { k: 'commit' }, { k: 'crux', v, band: 'hard', len: v === 'Ro' ? 10 : undefined }, ...(v === 'Ro' ? [{ k: 'turn', side: -side }] : [E('C'), { k: 'e', v: 'Ro', band: 'easy' }, { k: 'e', v: 'Ro', band: 'easy' }]), { k: 'fill', min: 12 }]);
      },
    };
    s.canonical = (inputs) => {
      const lists = [];
      for (const j of [1, 2, 0, 3]) for (const i of [1, 2, 0, 3]) lists.push([O.first(), ...Array.from({ length: i }, () => E('H')), { k: 'turn', side: -side }, E('C'), E('V'), E('H'), ...Array.from({ length: j }, () => E('H')), { k: 'rest' }, { k: 'climb' }, { k: 'commit' }, { k: 'crux', v: 'LJ', band: 'hard' }, E('C'), { k: 'e', v: 'Ro', band: 'easy' }, { k: 'e', v: 'Ro', band: 'easy' }, { k: 'fill', min: 12 }]);
      return fixedAny(s, inputs, lists);
    };
    return s;
  }

  // ------------------------------------------------------------------ the anchors
  // the landmark object each option is announced by, standing beyond its route at the basin's outer side: a hammerhead
  // crane over Crane Basin, the floating dock with its flood-light towers over the Graving Docks
  const ANCHOR = {
    crane: { kind: 'hammerhead', cls: 'arm-horizontal', s: -44, t: 50, P: (r) => ({ H: qy(r.range(20, 24)), J: q2(r.range(18, 24)) }) },
    graving: { kind: 'floatdock', cls: 'wide-low', s: -58, t: 56, P: () => ({ L: 34, W: 16, wh: 10, ship: true }) },
  };
  // an object's solids: its cells as boxes of a metre and more, the biggest 40, in the world (for the far layer)
  function solidsOf(o, Fo) {
    const bs = o.boxes.filter((b) => b.k === 'c').map((b) => { const R = Fo.rect(b.s0, b.s1, b.t0, b.t1); return [R.x0, Fo.y + b.y0, R.z0, R.x1, Fo.y + b.y1, R.z1, b.m]; });
    const vol = (a) => (a[3] - a[0]) * (a[4] - a[1]) * (a[5] - a[2]);
    const cut = (a, b, t) => { const o = [a]; for (let v = Math.floor(a / t) * t + t; v < b - 1e-6; v += t) if (v > a + 1e-6) o.push(v); o.push(b); return o; };
    const split = (a) => { const xs = cut(a[0], a[3], 16), zs = cut(a[2], a[5], 16), o = []; for (let i = 0; i + 1 < xs.length; i++) for (let k = 0; k + 1 < zs.length; k++) o.push([xs[i], a[1], zs[k], xs[i + 1], a[4], zs[k + 1], a[6]]); return o; };
    return bs.flatMap(split).filter((a) => a[4] > 0 && Math.max(a[3] - a[0], a[5] - a[2]) >= 1 && a[4] - Math.max(0, a[1]) >= 0.5).sort((a, b) => vol(b) - vol(a)).slice(0, 40).map((a) => ({ a: [a[0], Math.max(0, a[1]), a[2], a[3], a[4], a[5]], m: a[6] === 'stone' ? 'soot' : a[6] === 'oxide' ? 'plate' : 'iron', tone: 0 }));
  }

  // ------------------------------------------------------------------ the sea
  // F: the shore frame ({ at(s, t), a, b, s(x, z), t(x, z) }); opts: { era, mirror, options: [{ place, side }], cruxes:
  // { place: [verbs] } }
  class Sea {
    constructor(F, seed, opts) {
      opts = opts || {};
      this.F = F; this.seed = seed >>> 0; this.era = opts.era || 'I';
      const r = new PA.RNG(PA.hashInt(seed, 0x5ea)), m = opts.mirror || (r.next() < 0.5 ? 1 : -1);
      this.options = opts.options || [{ place: 'crane', side: -m }, { place: 'graving', side: m }];
      this.cruxes = opts.cruxes || {};
      this.lineCrux = this.cruxes.line || ['H', 'LJ', 'Ba'];
      this.legs = []; this.zones = {}; this.done = false; this.it = null;
      // the crux and the split in legs of their own (the crux never the first)
      this.cruxLeg = r.int(1, 2); this.splitLeg = r.pick([0, 1, 2].filter((k) => k !== this.cruxLeg));
      // the anchors: where they stand and what they are
      this.anchors = this.options.map((o) => {
        const A = ANCHOR[o.place], ar = new PA.RNG(PA.hashInt(seed, PA.hashStr(o.place) ^ 0xa1c)), [x, z] = F.at(A.s, o.side * A.t);
        const a = [F.a[0], F.a[1]], obj = KI.build(A.kind, PA.hashInt(seed, 0xa2 + PA.hashStr(o.place)), A.P(ar)), bb = obj.bbox;
        const [ox, oz] = F.at(A.s - (bb.s0 + bb.s1) / 2, o.side * A.t - (bb.t0 + bb.t1) / 2);
        const Fo = KI.frame(ox, oz, 0, a);
        return { place: o.place, side: o.side, kind: A.kind, cls: A.cls, obj, F: Fo, x, z, solids: solidsOf(obj, Fo) };
      });
    }
    dir(sign) { return [sign * this.F.a[0], sign * this.F.a[1]]; }
    across(sign) { return [sign * this.F.b[0], sign * this.F.b[1]]; }
    get pierStart() { const [x, z] = this.F.at(AT.pier + 2, 0); return { x, z, y: 2.5 }; }

    // the whole sea, a slice at a time, in the order it is met
    *gen() {
      yield* this.line();
      if (!this.zones.guard) yield* this.guard();
      for (const o of this.options) yield* this.option(o);
      this.done = true;
    }
    // drive it on for up to ms milliseconds (true when it is done)
    step(ms) {
      const now = () => (root.performance ? root.performance.now() : Date.now()), t0 = now();
      if (!this.it) this.it = this.gen();
      while (!this.done && now() - t0 < ms) this.it.next();
      return this.done;
    }
    finish() { while (!this.step(1e9)); return this; }

    *line() {
      const F = this.F, q = F.s.bind(F);
      let o = F.at(AT.pier, 0), y = 2.5, inPad = [5, 5];
      for (let i = 0; ; i++) {
        const left = AT.guard - q(...o), last = left < 95 || i >= 4;
        const leg = { i, crux: i === this.cruxLeg || (last && this.cruxLeg > i), split: i === this.splitLeg || (last && this.splitLeg > i), cruxOpts: this.lineCrux, n: last ? Math.max(1, Math.round((left - inPad[0] - 10) / 9)) : 0 };
        if (leg.crux) this.cruxLeg = i;
        if (leg.split) this.splitLeg = i;
        const outPad = last ? (tu, r) => { const at = q(...tu.o); return at >= AT.guard - 22 && at <= AT.guard + 8 ? [q2(r.range(5, 7)), 5] : null; } : (tu, r) => (q(...tu.o) < AT.guard - 35 ? [q2(r.range(5, 7)), 5] : null);
        const inputs = { o, d: this.dir(1), y, water: AT.water, embed: { yRange: [1.5, 5], yEnd: last ? [2.5, 3.5] : [2, 4.5], inPad, outPad } };
        const res = yield* Zs.generate(legSpec(leg), inputs, { seed: this.seed, era: this.era });
        this.legs.push(res);
        const op = res.route.parts.find((p) => p.role === 'out');
        o = F.at(q(...op.m.F.o) - op.len, 0); y = op.m.y0; inPad = [op.len, op.w];
        if (last) break;
      }
      this.approach = { o, y, len: inPad[0] };
    }
    *guard() {
      const A = this.approach || { o: this.F.at(AT.guard - 6, 0), y: 3, len: 6 }, F = this.F;
      const inputs = { o: A.o, d: this.dir(1), y: A.y, water: AT.water, embed: { yRange: [1.5, 9], yEnd: [6, 8.5], inPad: [A.len, 5], outPad: () => [8, 8] } };
      const res = yield* Zs.generate(guardSpec(), inputs, { seed: this.seed, era: this.era });
      this.zones.guard = res;
      const dk = res.route.parts.find((p) => p.role === 'out'), s1 = F.s(...dk.m.F.o);
      this.deck = { s0: s1 - 8, s1, t0: -4, t1: 4, y: dk.m.y0, c: F.at(s1 - 4, 0) };
    }
    *option(o) {
      const D = this.deck, F = this.F, spec = optSpec(o.place, o.side, this.cruxes[o.place]), q = F.s.bind(F), an = this.anchors.find((a) => a.place === o.place);
      const outPad = (tu) => { const len = q2(AT.quay + 4 - q(...tu.o)); return len >= 4.5 && len <= 18 && Math.abs(tu.d[0] - F.a[0]) + Math.abs(tu.d[1] - F.a[1]) < 1e-6 ? [len, 5] : null; };
      const inputs = { o: D.c, d: this.across(o.side), y: D.y, water: AT.water, anchor: { solids: an.solids.map((s) => s.a), boxes: an.solids.map((s) => s.a) }, embed: { yEnd: [AT.quayTop, AT.quayTop], yLow: 1, inPad: [4, 8], outPad, fillTo: (tu) => AT.quay - q(...tu.o) } };
      this.zones[o.place] = yield* Zs.generate(spec, inputs, { seed: this.seed, era: this.era });
    }
    // every zone made, in order
    all() { return [...this.legs, ...['guard', ...this.options.map((o) => o.place)].map((k) => this.zones[k]).filter(Boolean)]; }
  }

  PA.SeaZones = { AT, LINE_W, legSpec, guardSpec, optSpec, solidsOf, Sea, ANCHOR, OPT };
})(typeof globalThis !== 'undefined' ? globalThis : this);
