// audio.js — everything you hear is made here: wind and water, birds and bells, chalked hands on rock, a flute somewhere far off.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp } = PA;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const unit = (v) => clamp(num(v, 0), 0, 1);
  const R = Math.random, rr = (a, b) => a + (b - a) * R(), pick = (arr) => arr[Math.floor(R() * arr.length)];
  const SURFS = ['rock', 'gravel', 'grass', 'wood', 'stone', 'snow', 'ice'];
  const BEDS = ['wind', 'gust', 'water', 'insects', 'bells', 'chant', 'rumble', 'ice', 'echo', 'hiss', 'sea', 'horn', 'hammer', 'rust', 'creak', 'tools'];
  const BIRDS = ['swift', 'song', 'swallow', 'crow', 'gull'];
  const DEF = { root: 45, scale: [0, 2, 4, 7, 9, 12, 14], tone: 'flute', tempo: 0.7, wind: 0.4, gust: 0.4, echo: 0.3, birds: 'none' };
  const REST = { speed: 0, vy: 0, air: false, wallrun: false, sliding: false, stamina: 1, hanging: false, coil: 0, dead: false, alt: 0, water: 0, fire: 0, music: 0, musicPan: 0, flags: 0, bells: 0, exposed: 0.3, gate: 0 };
  // sliding: [band centre, skin/cloth noise, grit]
  const SCRAPE = { rock: [650, 1, 0.35], gravel: [1300, 0.3, 1.3], grass: [2600, 1, 0.15], wood: [850, 1, 0.3], stone: [950, 1, 0.5], snow: [1000, 0.4, 1], ice: [3200, 1, 0.1] };
  // partials: [ratio, level, share of the decay]
  const BELL = {
    temple: [[0.5, 0.6, 1], [0.503, 0.35, 0.9], [1, 1, 0.75], [1.19, 0.5, 0.55], [1.5, 0.3, 0.45], [2, 0.4, 0.35], [2.52, 0.2, 0.25], [2.66, 0.16, 0.2], [3.01, 0.1, 0.15], [4.17, 0.05, 0.1]],
    small: [[1, 1, 1], [2, 0.3, 0.5], [2.76, 0.28, 0.35], [3.9, 0.1, 0.2], [5.4, 0.08, 0.12]],
    chime: [[1, 1, 1], [2.76, 0.32, 0.45], [5.4, 0.12, 0.25], [8.93, 0.04, 0.12]],
    soft: [[1, 1, 1], [2.01, 0.2, 0.5], [3, 0.05, 0.3], [4.1, 0.025, 0.15]],
  };
  const VOWEL = [[450, 800, 2830], [700, 1100, 2450], [320, 800, 2250], [290, 900, 2200]]; // o a u m
  const OCT = { flute: 2, string: 1, horn: 1, bell: 2 };

  // a noise loop whose end runs into its start; gen fills n + fade samples (left, and right if stereo)
  function loopBuf(ctx, sec, ch, gen) {
    const sr = ctx.sampleRate, n = Math.floor(sr * sec), x = Math.floor(sr * 0.05), b = ctx.createBuffer(ch, n, sr), raw = [];
    for (let c = 0; c < ch; c++) raw.push(new Float32Array(n + x));
    gen(raw[0], sr, raw[1]);
    for (let c = 0; c < ch; c++) { const d = b.getChannelData(c), r = raw[c]; for (let i = 0; i < n; i++) d[i] = i < x ? r[i] * (i / x) + r[n + i] * (1 - i / x) : r[i]; }
    return b;
  }
  const fit = (d, rms) => { let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; const k = rms / Math.sqrt(s / d.length || 1e-12); for (let i = 0; i < d.length; i++) d[i] *= k; };
  const lr = (p, c) => (c ? Math.sin((p + 1) * Math.PI / 4) : Math.cos((p + 1) * Math.PI / 4));
  const GEN = {
    white: (d) => { for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; },
    pink: (d) => {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < d.length; i++) {
        const w = R() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
      }
      fit(d, 0.3);
    },
    // leaky-integrated, then high-passed twice at ~40 Hz so it carries no DC or sub-sonic weight
    brown: (d, sr) => {
      const k = 1 / (1 + (2 * Math.PI * 40) / sr);
      let x = 0, px = 0, y = 0, py = 0, z = 0;
      for (let i = 0; i < d.length; i++) { x = (x + 0.02 * (R() * 2 - 1)) / 1.02; y = k * (y + x - px); px = x; z = k * (z + y - py); py = y; d[i] = z; }
      fit(d, 0.3);
    },
    // loose grains: gravel, snow, skin dragging
    grit: (d, sr) => {
      for (let i = 0; i < d.length; i += 1 + Math.floor(R() * sr * 0.003)) {
        const a = Math.pow(R(), 2.2) * (R() < 0.5 ? -1 : 1), L = 2 + Math.floor(R() * 10);
        for (let k = 0; k < L && i + k < d.length; k++) d[i + k] += a * (R() * 2 - 1) * Math.exp(-3 * k / L);
      }
      fit(d, 0.2);
    },
    crackle: (d, sr) => {
      for (let i = 0; i < d.length; i++) d[i] = (R() * 2 - 1) * 0.004;
      for (let i = 0; i < d.length; ) {
        i += 1 + Math.floor(-Math.log(1 - R() * 0.999) * sr / 10);
        const big = R() < 0.1, a = (big ? 0.8 : 0.2) * (0.3 + R()), L = Math.floor(sr * (big ? 0.003 : 0.0012) * (0.5 + R()));
        for (let s = 0, n = big ? 1 + Math.floor(R() * 3) : 1; s < n; s++) {
          const o = i + Math.floor(s * sr * 0.004 * R());
          for (let k = 0; k < L && o + k < d.length; k++) d[o + k] += a * (R() * 2 - 1) * Math.exp(-4 * k / L);
        }
      }
      let pk = 0;
      for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i]));
      for (let i = 0; i < d.length; i++) d[i] *= 0.9 / pk;
    },
    // two strips of cloth snapping in the wind
    flutter: (d, sr) => {
      let f = 7, p1 = 0, p2 = 0.3, e = 0;
      for (let i = 0; i < d.length; i++) {
        if ((i & 15) === 0) {
          if ((i & 255) === 0) f = clamp(f + (R() - 0.5) * 0.8, 4, 12);
          p1 += (16 * f) / sr; p2 += (16 * f * 1.37) / sr;
          const a = Math.sin(Math.PI * p1), b = Math.sin(Math.PI * p2), a2 = a * a, b2 = b * b, b4 = b2 * b2;
          e = 0.12 + a2 * a2 * a2 + 0.6 * b4 * b4;
        }
        d[i] = (R() * 2 - 1) * e;
      }
      fit(d, 0.3);
    },
    // field crickets chirping on their own clocks, and one tree cricket trilling
    crickets: (d, sr, d2) => {
      const r = new PA.RNG(11), L = d.length;
      for (let k = 0; k < 6; k++) {
        const trill = k === 5, f = trill ? r.range(2700, 3100) : r.range(3900, 5300), pr = trill ? 52 : r.range(26, 42), np = r.int(3, 5), cp = r.range(0.3, 0.7);
        const amp = r.range(0.3, 1) * (trill ? 0.35 : 1) * 0.2, p = r.range(-0.9, 0.9), al = amp * lr(p, 0), ar = amp * lr(p, 1), pl = Math.floor((0.55 / pr) * sr), cw = Math.cos((2 * Math.PI * f) / sr), sw = Math.sin((2 * Math.PI * f) / sr), env = new Float32Array(pl);
        for (let j = 0; j < pl; j++) { const e = Math.sin((Math.PI * j) / pl); env[j] = e * e; }
        for (let t0 = r.range(0, 1); t0 * sr < L; ) {
          const n = trill ? r.int(50, 120) : np;
          for (let q = 0; q < n; q++) {
            const s0 = Math.floor((t0 + q / pr) * sr);
            let c = 1, sn = 0; // a phasor: cheaper than sin per sample
            for (let j = 0; j < pl && s0 + j < L; j++) { const v = sn * env[j], c1 = c * cw - sn * sw; sn = sn * cw + c * sw; c = c1; d[s0 + j] += v * al; d2[s0 + j] += v * ar; }
          }
          t0 += trill ? n / pr + r.range(1.5, 4) : cp * r.range(0.85, 1.15) + (r.chance(0.08) ? r.range(0.5, 2) : 0);
        }
      }
    },
    // cicadas: a resonated hiss buzzing at ~150 Hz, swelling and falling away
    cicadas: (d, sr, d2) => {
      const r = new PA.RNG(23), L = d.length;
      for (let k = 0; k < 2; k++) {
        const fc = r.range(4800, 6800), wb = (2 * Math.PI * r.range(120, 190)) / sr, ph = r.range(0, 6), ws = (2 * Math.PI * r.int(1, 2)) / L, amp = (k ? 0.7 : 1) * 0.9, gl = amp * lr(k ? 0.6 : -0.5, 0), gr = amp * lr(k ? 0.6 : -0.5, 1);
        const w0 = (2 * Math.PI * fc) / sr, al = Math.sin(w0) / 6, a0 = 1 + al, b0 = al / a0, a1 = (-2 * Math.cos(w0)) / a0, a2 = (1 - al) / a0;
        const cw = Math.cos(wb), snw = Math.sin(wb);
        let x1 = 0, x2 = 0, y1 = 0, y2 = 0, sw = 0, c = 1, sn = 0;
        for (let i = 0; i < L; i++) {
          const x = R() * 2 - 1, y = b0 * x - b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y;
          if ((i & 63) === 0) { const h = 0.5 - 0.5 * Math.cos(ws * i + ph); sw = 0.2 + 0.8 * h * h; const k = 1 / Math.hypot(c, sn); c *= k; sn *= k; }
          const b = 0.5 + 0.5 * sn, v = y * b * b * b * sw, c1 = c * cw - sn * snw; sn = sn * cw + c * snw; c = c1;
          d[i] += v * gl; d2[i] += v * gr;
        }
      }
    },
  };

  // a songbird's phrase, built once per singer and repeated with small changes, as they do
  function motif(r) {
    const base = r.range(2300, 4000), syl = [];
    let t = 0;
    for (let i = 0, n = r.int(3, 7); i < n; i++) {
      const f = base * r.range(0.75, 1.4), k = r.int(0, 5);
      if (k === 3) for (let j = 0, m = r.int(4, 9); j < m; j++, t += 0.036) syl.push([t, 0.022, f * 1.12, f * 0.9, 0.7]);
      else {
        const d = [0.09, 0.07, 0.06, 0, 0.03, 0.14][k], reps = k === 0 || k === 4 ? r.int(1, 3) : 1;
        for (let j = 0; j < reps; j++) { syl.push([t, d, f * [1, 0.7, 1.4, 1, 1.7, 1][k], f * [1.02, 1.3, 0.75, 1, 0.9, r.range(0.6, 1.4)][k], [1, 0.9, 1, 1, 0.8, 0.8][k]]); t += d + 0.04; }
      }
      t += r.range(0.03, 0.09);
    }
    return syl;
  }

  function targets(a) {
    const o = {};
    for (const k of BEDS) o[k] = clamp(num(a[k], k === 'echo' ? 0.3 : 0), 0, 1);
    for (const b of BIRDS) o[b] = a.birds === b ? 1 : 0;
    return o;
  }

  class Sound {
    constructor() {
      this.ctx = null; this.vol = 0.8; this.place = null;
      this.mix = null; this.tgt = null; this.fade = 3.5; this.paused = false; this.st = Object.assign({}, REST); this.dead = null;
      this.nx = {}; this.ends = []; this.ksc = {}; this.kq = []; this.singers = null; this.tune = null; this.tuneAt = 0; this.tuneI = 0; this.nextMus = 0;
      this.acc = 0; this.side = 1; this.exert = 0; this.brT = 0; this.hb = 0; this.coilP = 0; this.gateP = 0; this.gripN = 0; this.surf = 'rock'; this.flT = 0; this.flN = 0;
      this.rng = new PA.RNG(9); this.voiceF = rr(105, 140);
      this.voicedUntil = 0; this.pulling = false; this.falling = false;
    }

    // must be called from a click; ctx may be passed in (an OfflineAudioContext, for tests)
    start(ctx) {
      if (this.ctx) { this.wake(); return; }
      let made = false;
      try {
        if (!ctx) { const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return; ctx = new AC({ latencyHint: 'interactive' }); made = true; }
        this.ctx = ctx; this.build(ctx);
      } catch (err) {
        this.err = err; this.ctx = null;
        if (made && ctx && ctx.close) try { ctx.close(); } catch (e) { /* gone already */ }
        return;
      }
      this.wake();
      if (this.place) this.setPlace(this.place, true);
    }

    wake() { const c = this.ctx; if (c && c.state === 'suspended' && !c.startRendering && c.resume) { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } }

    setVolume(v) { this.vol = clamp(num(v, this.vol), 0, 1); if (this.ctx) this.master.gain.setTargetAtTime(this.vol * (this.paused ? 0.25 : 1), this.ctx.currentTime, 0.05); }
    suspend(on) { this.paused = !!on; if (this.ctx) this.master.gain.setTargetAtTime(this.vol * (on ? 0.25 : 1), this.ctx.currentTime, 0.2); }

    // ---------------------------------------------------------------- graph
    amp(v) { const g = this.ctx.createGain(); g.gain.value = v || 0; return g; }
    osc(type, f) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; }
    filt(type, f, q) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q === undefined ? 1 : q; return b; }
    loop(buf, rate, off) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(0, (off || 0) % buf.duration); return s; }
    grp() { const g = { d: this.amp(1), r: this.amp(1), e: this.amp(1) }; g.d.connect(this.master); g.r.connect(this.refl); g.e.connect(this.echoIn); return g; }
    lvl(g, v, t, tc) { g.d.gain.setTargetAtTime(v, t, tc); g.r.gain.setTargetAtTime(v, t, tc); g.e.gain.setTargetAtTime(v, t, tc); }

    // pan, then dry + nearby rock + the far wall
    out(node, grp, pan, rv, ec, force) {
      const ctx = this.ctx;
      let n = node, p = null;
      if ((pan || force) && ctx.createStereoPanner) { p = ctx.createStereoPanner(); p.pan.value = clamp(num(pan, 0), -1, 1); n.connect(p); n = p; }
      n.connect(grp.d);
      if (rv > 0) { const g = this.amp(rv); n.connect(g); g.connect(grp.r); }
      if (ec > 0) { const g = this.amp(ec); n.connect(g); g.connect(grp.e); }
      return p;
    }

    bed(src, chain, grp, pan, rv, ec) {
      const g = this.amp(0);
      let n = src;
      for (const f of chain) { n.connect(f); n = f; }
      n.connect(g);
      return { s: src, f: chain[0], fs: chain, g, p: this.out(g, grp, pan, rv, ec, pan !== null) };
    }

    build(ctx) {
      const sr = ctx.sampleRate;
      const master = (this.master = ctx.createGain()); master.gain.value = this.vol * (this.paused ? 0.25 : 1);
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.knee.value = 10; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.25;
      master.connect(comp); comp.connect(ctx.destination);
      this.white = loopBuf(ctx, 3, 1, GEN.white); this.pink = loopBuf(ctx, 7.3, 1, GEN.pink); this.brown = loopBuf(ctx, 6.1, 1, GEN.brown);
      this.grit = loopBuf(ctx, 3, 1, GEN.grit); this.crackle = loopBuf(ctx, 5.3, 1, GEN.crackle); this.flutter = loopBuf(ctx, 4.7, 1, GEN.flutter);
      this.crickBuf = loopBuf(ctx, 7, 2, GEN.crickets); this.cicadaBuf = loopBuf(ctx, 7.7, 2, GEN.cicadas);
      // the recorded sounds, in one file beside the page (PA.SOUNDS; where each lies in it, PA.SAMPLES), fetched now
      // and decoded as they come; until then (or without them) what they stand for is made here
      this.buf = {};
      const S = PA.SAMPLES || {}, decode = (k, ab) => {
        try {
          const p = ctx.decodeAudioData(ab, (b) => { this.buf[k] = b; this.sampled(k); }, () => {});
          if (p && p.catch) p.catch(() => {});
        } catch (err) { /* no sample: the synthesised stand-in it is */ }
      };
      if (PA.SOUNDS && root.fetch && Object.keys(S).length) {
        root.fetch(PA.SOUNDS).then((r) => (r.ok ? r.arrayBuffer() : null)).then((all) => {
          if (all) for (const k in S) decode(k, all.slice(S[k][0], S[k][0] + S[k][1]));
        }).catch(() => {});
      }

      // outdoors: a few hard reflections off nearby rock, no hall
      const n = Math.floor(sr * 0.6), ir = ctx.createBuffer(2, n, sr);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c), r = new PA.RNG(31 + c);
        for (let k = 0; k < 22; k++) { const tt = 0.006 + Math.pow(r.next(), 1.4) * 0.45; d[Math.floor(tt * sr)] += r.sign() * Math.exp(-tt * 6) * r.range(0.25, 0.7); }
        let lp = 0;
        for (let i = 0; i < n; i++) { const tt = i / sr; lp += (Math.random() * 2 - 1 - lp) * 0.3; d[i] += lp * 0.05 * Math.exp(-tt * 8) * Math.min(1, tt / 0.01); }
      }
      const conv = ctx.createConvolver(); conv.normalize = false; conv.buffer = ir;
      this.refl = this.amp(1); this.reflOut = this.amp(0.3);
      const rhp = this.filt('highpass', 160, 0), rlp = this.filt('lowpass', 5000, 0);
      this.refl.connect(rhp); rhp.connect(rlp); rlp.connect(conv); conv.connect(this.reflOut); this.reflOut.connect(master);
      // the far wall: darkening taps, the last one fed back
      this.echoIn = this.amp(0);
      const ehp = this.filt('highpass', 280, 0), elp = this.filt('lowpass', 2600, 0), efb = this.amp(0.3), eout = this.amp(1);
      this.echoIn.connect(ehp); ehp.connect(elp); eout.connect(master);
      this.taps = [[0.27, -0.6, 0.55], [0.41, 0.55, 0.42], [0.66, 0.05, 0.32]].map(([dt, pn, gv], i) => {
        const dl = ctx.createDelay(2), g = this.amp(gv); dl.delayTime.value = dt;
        elp.connect(dl); dl.connect(g);
        if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pn; g.connect(p); p.connect(eout); } else g.connect(eout);
        if (i === 2) { dl.connect(efb); efb.connect(ehp); }
        return dl;
      });
      this.g = { wind: this.grp(), world: this.grp(), body: this.grp(), mus: this.grp() };

      // beds: built once, levels follow the place and the moment
      const W = (this.W = {}), A = (this.A = {}), wg = this.g.wind, lg = this.g.world;
      W.low = this.bed(this.loop(this.brown, 1, 0), [this.filt('lowpass', 170, 0)], wg, -0.1, 0, 0);
      W.a = this.bed(this.loop(this.pink, 0.83, 1.1), [this.filt('bandpass', 380, 0.6)], wg, -0.5, 0.15, 0);
      W.b = this.bed(this.loop(this.pink, 1.21, 3.7), [this.filt('bandpass', 760, 0.8)], wg, 0.5, 0.15, 0);
      W.air = this.bed(this.loop(this.white, 1, 0.5), [this.filt('bandpass', 2800, 0.8)], wg, 0.05, 0.1, 0);
      W.wh = this.bed(this.loop(this.white, 0.9, 1.7), [this.filt('bandpass', 900, 22), this.filt('bandpass', 900, 6)], wg, 0.3, 0.3, 0.25);
      W.rush = this.bed(this.loop(this.pink, 1.6, 2.2), [this.filt('bandpass', 600, 0.7)], wg, 0, 0, 0);
      A.far = this.bed(this.loop(this.brown, 0.8, 2), [this.filt('lowpass', 240, 0)], lg, 0.15, 0.3, 0);
      A.roar = this.bed(this.loop(this.pink, 1, 4.4), [this.filt('bandpass', 650, 0.5)], lg, -0.25, 0.3, 0.1);
      A.spray = this.bed(this.loop(this.white, 1, 2.2), [this.filt('highpass', 2400, 0), this.filt('lowpass', 8000, 0)], lg, 0.1, 0.2, 0);
      A.bab = this.bed(this.loop(this.grit, 0.45, 0.3), [this.filt('bandpass', 700, 1.8)], lg, 0.3, 0.3, 0.2);
      A.crick = this.bed(this.loop(this.crickBuf, 1, 0), [this.filt('highpass', 1800, 0)], lg, null, 0.2, 0.15);
      A.cicada = this.bed(this.loop(this.cicadaBuf, 1, 0), [], lg, null, 0.2, 0.1);
      A.rum = this.bed(this.loop(this.brown, 0.75, 1), [this.filt('lowpass', 90, 0)], lg, 0, 0.2, 0);
      A.rum2 = this.bed(this.loop(this.brown, 0.9, 3), [this.filt('bandpass', 170, 1.1)], lg, 0.2, 0.3, 0.1);
      A.hiss = this.bed(this.loop(this.white, 1, 1), [this.filt('highpass', 2800, 0), this.filt('lowpass', 9000, 0)], lg, -0.3, 0.3, 0);
      A.flag = this.bed(this.loop(this.flutter, 1, 0), [this.filt('bandpass', 1300, 0.6), this.filt('highpass', 350, 0)], lg, 0.25, 0.15, 0);
      A.fire = this.bed(this.loop(this.crackle, 1, 0), [this.filt('highpass', 900, 0)], lg, 0.1, 0.2, 0.15);
      A.flame = this.bed(this.loop(this.brown, 1.3, 2), [this.filt('lowpass', 300, 0)], lg, 0, 0.1, 0);
      // the sea: a swell drawn in and let go on the stones, and the wash of it
      A.sea = this.bed(this.loop(this.brown, 0.7, 1.4), [this.filt('lowpass', 420, 0.3)], lg, -0.2, 0.2, 0.2);
      A.surf = this.bed(this.loop(this.pink, 0.9, 5.1), [this.filt('bandpass', 1400, 0.4)], lg, 0.25, 0.2, 0.1);
      A.wave = null;
      // body loops: a slide or a wallrun dragging, and a held breath
      const sf = this.filt('bandpass', 1500, 1.2), sa = this.amp(1), sb = this.amp(0), sg = this.amp(0);
      this.loop(this.white, 1.3, 0).connect(sa); this.loop(this.grit, 1, 0.7).connect(sb); sa.connect(sf); sb.connect(sf); sf.connect(sg);
      this.out(sg, this.g.body, 0, 0.2, 0.15);
      this.scr = { f: sf, a: sa, b: sb, g: sg };
      this.held = this.bed(this.loop(this.white, 1, 0.2), [this.filt('bandpass', 500, 4)], this.g.body, null, 0.05, 0);
      // monks: three sawtooth throats through slowly turning vowels
      const ch = (this.ch = { o: [], F: [], g: this.amp(0), lv: this.amp(0), on: false, next: 0 }), sum = this.amp(1), clp = this.filt('lowpass', 1700, 0);
      const vib = this.osc('sine', 4.7), vg = this.amp(6); vib.connect(vg); vib.start();
      for (const [det, l] of [[0, 0.5], [8, 0.4], [-1200, 0.4]]) { const o = this.osc('sawtooth', 110), g = this.amp(l); o.detune.value = det; vg.connect(o.detune); o.connect(g); g.connect(sum); o.start(); ch.o.push(o); }
      VOWEL[0].forEach((f, i) => { const b = this.filt('bandpass', f, [6, 9, 14][i]), g = this.amp([1, 0.55, 0.2][i]); sum.connect(b); b.connect(g); g.connect(clp); ch.F.push(b); });
      clp.connect(ch.g); ch.g.connect(ch.lv); this.out(ch.lv, lg, 0.15, 0.9, 0.5, true);
      // the score (music.js), where there is one
      this.music = PA.Music && !ctx.startRendering ? new PA.Music(this) : null;
    }

    // a recorded sound has come: the sea is the recording from now on
    sampled(k) {
      if (k !== 'waves' || !this.ctx) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.buf.waves; src.loop = true; src.loopStart = 0.06; src.loopEnd = this.buf.waves.duration - 0.06;
      const g = this.amp(0);
      src.connect(g); this.out(g, this.g.world, 0, 0.15, 0.2, true); src.start(0, 0.06);
      this.A.wave = { s: src, g };
    }
    // a recording played once (rate: its pitch; null when it has not come)
    sample(k, t, v, pan, rate, far, grp) {
      const b = this.buf && this.buf[k];
      if (!b) return null;
      const s = this.ctx.createBufferSource(), g = this.amp(v);
      s.buffer = b; s.playbackRate.value = rate || 1;
      const lp = this.filt('lowpass', lerp(16000, 1800, far || 0), 0);
      s.connect(lp); lp.connect(g); this.out(g, grp || this.g.world, pan || 0, 0.2 + 0.5 * (far || 0), 0.2 + 0.6 * (far || 0), true);
      s.start(t); this.busy(t + b.duration / (rate || 1));
      return s;
    }

    // ---------------------------------------------------------------- places
    au() { const a = (this.place && this.place.audio) || DEF; return Array.isArray(a.scale) && a.scale.length ? a : Object.assign({}, a, { scale: DEF.scale }); }
    mid(deg, oct) { const a = this.au(), s = a.scale, n = s.length, d = Math.round(num(deg, 0)); return num(a.root, 45) + 12 * (oct + Math.floor(d / n)) + num(s[((d % n) + n) % n], 0); }
    tempo() { return clamp(num(this.au().tempo, 0.7), 0.3, 2); }

    setPlace(place, now) {
      if (!place) return;
      const moved = place !== this.place;
      this.place = place; this.tgt = targets(this.au());
      if (moved) { this.gripN = 0; this.tune = null; this.tuneI = 0; this.kq = []; for (let d = -1; d < this.au().scale.length + 3; d++) this.kq.push(this.mid(d, 1)); }
      if (!this.mix || now) this.mix = Object.assign({}, this.tgt);
      this.fade = now ? 0.1 : 3.5;
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (now) { this.nx = {}; this.beds(t, 0.08); }
      if (moved || now) this.nextMus = t + rr(25, 50) / this.tempo();
    }

    // ---------------------------------------------------------------- per frame
    update(dt, s) {
      if (!this.ctx) return;
      try { this.tick(clamp(num(dt, 0), 0, 0.25), s || {}); } catch (err) { this.err = err; }
    }

    tick(dt, s) {
      const t = this.ctx.currentTime, st = this.st;
      if (!this.mix) { this.tgt = targets(this.au()); this.mix = Object.assign({}, this.tgt); }
      const m = this.mix, T = this.tgt, k = 1 - Math.exp(-dt / this.fade);
      for (const key in T) m[key] += (T[key] - m[key]) * k;
      st.speed = Math.max(0, num(s.speed, 0)); st.vy = num(s.vy, 0); st.air = !!s.air; st.wallrun = !!s.wallrun; st.sliding = !!s.sliding;
      st.stamina = clamp(num(s.stamina, 1), 0, 1); st.hanging = !!s.hanging; st.coil = unit(s.coil); st.wind = unit(s.wind); st.bph = s.bph === undefined ? -1 : unit(s.bph); st.dead = !!s.dead; st.alt = Math.max(0, num(s.alt, 0));
      st.water = unit(s.water); st.fire = unit(s.fire); st.music = unit(s.music); st.musicPan = clamp(num(s.musicPan, 0), -1, 1);
      st.flags = unit(s.flags); st.bells = unit(s.bells); st.exposed = clamp(num(s.exposed, 0.3), 0, 1); st.gate = unit(s.gate);
      if (this.dead && !st.dead && t - this.dead.t > 1) this.dead = null;
      if (this.music) try { this.music.tick(t, dt, { drive: s.drive, progress: s.progress, above: s.above, dead: st.dead || !!this.dead }); } catch (err) { this.err = err; }
      this.acc += dt;
      if (this.acc >= 0.05) { this.acc = 0; this.beds(t); }
      const dead = st.dead || !!this.dead;
      if (st.coil > 0 && this.coilP <= 0 && !dead) this.breath('in', 0.12, 0.28);
      this.coilP = st.coil;
      this.exert = Math.min(1.2, this.exert) * Math.exp(-dt / 7);
      if (this.kq.length) this.ks(mtof(this.kq.pop()));
      if (dead) return;
      if (!this.paused) this.effort(t, st, s.heave);
      this.lungs(t, dt); this.heart(dt); this.wild(t); this.tunes(t);
    }

    beds(t, tc) {
      const m = this.mix, st = this.st, W = this.W, A = this.A, c = tc || 0.15;
      const set = (p, v, k) => p.setTargetAtTime(v, t, tc || k || c);
      const open = st.exposed, hi = clamp(st.alt / 250, 0, 1), n1 = PA.noise1(t * 0.09 + 3), n2 = PA.noise1(t * 0.31 + 17), n3 = PA.noise1(t * 0.83 + 41);
      // wind: slow swells and quicker buffets, stronger and brighter the higher and more open you are
      const gust = clamp(1 + m.gust * (0.6 * n1 + 0.3 * n2 + 0.12 * n3), 0.3, 1.8), str = m.wind * (0.55 + 0.35 * open + 0.25 * hi), w = str * gust;
      set(W.low.g.gain, 0.06 * w);
      set(W.a.g.gain, 0.07 * w); set(W.a.f.frequency, 240 + 180 * gust + 260 * open);
      set(W.b.g.gain, 0.05 * w * gust); set(W.b.f.frequency, 520 + 360 * gust + 420 * hi);
      set(W.air.g.gain, 0.03 * str * (0.15 + 0.85 * open + 0.3 * hi) * Math.pow(gust, 1.5)); set(W.air.f.frequency, 2000 + 1500 * open + 600 * n2);
      if (W.a.p) { set(W.a.p.pan, -0.55 + 0.35 * n2, 0.5); set(W.b.p.pan, 0.55 + 0.35 * n1, 0.5); }
      const rush = clamp((Math.abs(st.vy) - 7) / 15, 0, 1) * (st.air ? 1 : 0) + clamp((st.speed - 6) / 12, 0, 0.25);
      set(W.rush.g.gain, 0.5 * Math.pow(rush, 1.5) * (0.85 + 0.15 * n3), 0.06); set(W.rush.f.frequency, 450 + 2400 * rush, 0.08);
      // the river is always somewhere below; the falls are where they are
      const near = m.water * st.water, far = m.water * (0.25 + 0.75 * st.water);
      set(A.far.g.gain, 0.12 * far); set(A.roar.g.gain, 0.08 * (0.15 * m.water + near)); set(A.spray.g.gain, 0.03 * near);
      set(A.bab.g.gain, 0.06 * near * (0.7 + 0.3 * n3)); set(A.bab.f.frequency, rr(450, 1300), 0.03);
      const ins = m.insects * (1 - 0.4 * open) * (1 - 0.5 * hi), cic = clamp((m.insects - 0.35) / 0.3, 0, 1);
      set(A.crick.g.gain, 0.5 * ins * (1 - 0.7 * cic)); set(A.cicada.g.gain, 0.3 * ins * cic * (0.75 + 0.25 * n1));
      set(A.rum.g.gain, 0.09 * m.rumble * (0.75 + 0.35 * n1)); set(A.rum2.g.gain, 0.035 * m.rumble * (0.5 + 0.6 * Math.max(0, n2))); set(A.hiss.g.gain, 0.008 * m.hiss);
      const fl = Math.max(st.flags, st.gate * 0.8);
      set(A.flag.g.gain, 0.1 * fl * clamp(0.3 + 0.7 * gust, 0.3, 1.6)); set(A.flag.s.playbackRate, 0.75 + 0.3 * gust, 0.5);
      set(A.fire.g.gain, 0.08 * st.fire); set(A.flame.g.gain, 0.07 * st.fire * (0.8 + 0.2 * n3));
      // the sea: loud at the water and gone a little way up
      const sea = m.sea * clamp(1 - st.alt / 45, 0, 1), swell = 0.55 + 0.45 * Math.sin(t * 0.86 + 0.6 * Math.sin(t * 0.21)), wash = Math.max(0, Math.sin(t * 0.86 - 1.1));
      if (A.wave) { set(A.wave.g.gain, 0.5 * sea); set(A.sea.g.gain, 0.03 * sea * swell); set(A.surf.g.gain, 0); }
      else { set(A.sea.g.gain, 0.16 * sea * swell, 0.3); set(A.sea.f.frequency, 260 + 320 * swell, 0.3); set(A.surf.g.gain, 0.05 * sea * wash * wash, 0.2); }
      set(this.ch.lv.gain, 0.25 * m.chant * (0.65 + 0.35 * n1), 0.8);
      // how much comes back off the far wall, and from how far
      set(this.echoIn.gain, 0.8 * m.echo, 0.5);
      this.taps.forEach((d, i) => set(d.delayTime, [0.18, 0.3, 0.45][i] + [0.12, 0.16, 0.38][i] * m.echo, 1.5));
      set(this.reflOut.gain, 0.2 + 0.15 * (1 - open), 1);
      const sc = SCRAPE[this.surf] || SCRAPE.rock, sl = st.sliding ? 1 : st.wallrun ? 0.55 : 0;
      set(this.scr.g.gain, sl * 0.035 * clamp(0.4 + st.speed / 10, 0.4, 1.2), 0.04); set(this.scr.f.frequency, st.wallrun && !st.sliding ? 1600 : sc[0], 0.05);
      set(this.scr.a.gain, sc[1], 0.05); set(this.scr.b.gain, sc[2], 0.05);
      set(this.held.g.gain, st.coil > 0 && !st.dead ? 0.01 + 0.05 * st.coil * st.coil : 0, 0.05); set(this.held.f.frequency, 300 + 700 * st.coil, 0.05);
      // after a death the world goes on without you, or doesn't
      const d = this.dead || (st.dead ? { cause: 'fall', t } : null), since = d ? t - d.t : 0;
      const life = !d ? 1 : d.cause === 'abyss' || d.cause === 'cold' ? (since > 0.5 ? 0 : 1) : d.cause === 'gave' ? 0.4 : 0.15;
      const air = !d ? 1 : d.cause === 'abyss' ? (since > 0.9 ? 0 : 1) : d.cause === 'gave' ? 0.75 : 1;
      this.lvl(this.g.world, life, t, tc || (d ? 1.2 : 1.5)); this.lvl(this.g.wind, air, t, tc || 1.5);
    }

    // effort breathing: quicker and louder as the grip runs out, or after hard moves
    // (given the breath the body is seen to take, a breath in each time it starts: hill, run or wall)
    lungs(t) {
      const st = this.st, hang = st.hanging ? clamp((0.85 - st.stamina) / 0.7, 0, 1) : 0, e = Math.max(hang, Math.min(1, this.exert), st.wind);
      const ph = st.bph, wrap = ph >= 0 && this.bphP !== undefined && ph < this.bphP - 0.5;
      this.bphP = ph;
      if (e < 0.15 || st.coil > 0) { this.brT = Math.max(this.brT, t + 0.4); return; }
      if (ph >= 0 ? !wrap || t < this.brT - 0.6 : t < this.brT) return;
      const P = ph >= 0 ? 1 / lerp(0.24, 0.85, st.wind) : lerp(3.6, 1.1, e), v = 0.02 + 0.08 * e * e;
      this.breath('in', v * 0.7, P * 0.34, t + 0.01); this.breath('out', v, P * 0.48, t + P * 0.4);
      this.brT = t + P * rr(0.95, 1.08);
    }

    heart(dt) {
      const st = this.st, low = clamp((0.34 - st.stamina) / 0.34, 0, 1);
      if (!(low > 0 && st.hanging)) { this.hb = 0.2; return; }
      if ((this.hb -= dt) > 0) return;
      this.hb = lerp(0.82, 0.36, low);
      const v = 0.05 + 0.06 * low, t = this.now();
      this.thump(58, v, 0.1, 0.7, t, this.g.body, 0); this.thump(50, v * 0.6, 0.12, 0.7, t + 0.17, this.g.body, 0);
    }

    // everything that happens now and then, at its own density
    due(k, t, a, b, lv) {
      const n = this.nx[k];
      if (n !== undefined && t < n) return false;
      this.nx[k] = t + rr(a, b);
      return n !== undefined && lv > 0.02 && R() < lv && this.room(t);
    }
    room(t) { if (this.ends.length > 6) this.ends = this.ends.filter((e) => e > t); return this.ends.length < 10; }
    busy(end) { this.ends.push(end); if (this.ends.length > 40) this.ends.shift(); }

    wild(t) {
      const m = this.mix, st = this.st, a = this.au(), hi = clamp(st.alt / 250, 0, 1), open = st.exposed, fewer = 1 - 0.3 * hi;
      if (this.due('swift', t, 6, 16, m.swift * fewer)) this.swifts();
      if (this.due('song', t, 2.5, 7, m.song * fewer)) this.song();
      if (this.due('swallow', t, 1.8, 5, m.swallow)) this.swallows();
      if (this.due('crow', t, 8, 22, m.crow)) this.caws(R() < 0.4);
      if (this.due('raptor', t, 25, 60, Math.min(1, m.swift + m.song + m.swallow + m.crow) * (0.3 + 0.7 * open))) this.raptor();
      if (this.due('bell', t, 14, 32, m.bells)) this.bell(mtof(num(a.root, 45) + pick([0, 0, -5, 7])), 0.025, rr(-0.6, 0.6), rr(9, 14), 'temple', 0, this.g.world, rr(0.5, 0.85));
      if (this.due('handbell', t, 4, 11, m.bells > 0.5 ? m.bells : 0)) this.bell(mtof(this.mid(this.rng.int(0, 6), 2)), 0.02, rr(-0.8, 0.8), rr(2.5, 4), 'small', 0, this.g.world, rr(0.4, 0.8));
      const near = Math.max(st.bells, st.gate * 0.6);
      if (this.due('chime', t, 0.4, 2.2, near)) this.chime(0.015 + 0.02 * near);
      if (st.gate > 0.3 && this.gateP <= 0.3) for (let i = 0; i < 3; i++) this.chime(0.03, this.now() + 0.1 + i * rr(0.15, 0.35));
      this.gateP = st.gate;
      if (this.due('creak', t, 3, 9, m.ice)) this.iceCreak();
      if (this.due('crack', t, 12, 30, m.ice)) this.crack();
      if (this.due('steam', t, 4, 11, m.hiss)) this.steam();
      if (this.due('rivet', t, 3, 10, m.hammer)) this.rivets();
      if (this.due('groan', t, 4, 12, m.rust)) this.groan();
      if (this.due('creak', t, 2.5, 8, m.creak)) this.creak();
      if (this.due('tools', t, 3, 9, m.tools)) this.tools();
      if (this.due('boom', t, 9, 22, m.rumble)) this.boom();
      if (this.due('whistle', t, 6, 16, m.wind * (0.2 + 0.8 * open))) this.whistle();
      if (m.chant > 0.02) this.chant(t);
      if (this.due('horn', t, 24, 50, m.horn)) this.foghorn(rr(0.3, 0.8));
      if (this.due('gull', t, 5, 15, m.gull * clamp(1 - st.alt / 70, 0.15, 1))) this.gulls();
      if (this.due('buoy', t, 9, 20, m.sea * m.bells * 2)) { if (!this.sample('bell', this.now(), 0.12, rr(-0.8, 0.8), rr(0.85, 1.05), rr(0.4, 0.9))) this.bell(mtof(num(a.root, 45) + 12), 0.02, rr(-0.8, 0.8), 3, 'small', 0, this.g.world, 0.7); }
    }

    tunes(t) {
      const st = this.st, a = this.au(), tempo = this.tempo();
      if (!this.nextMus) this.nextMus = t + rr(20, 40) / tempo;
      if (t >= this.nextMus) { this.nextMus = t + rr(25, 60) / tempo; if (st.music < 0.15 && (!this.music || this.music.level < 0.2) && this.room(t)) this.phrase(); }
      // a traveler nearby, playing for no one in particular
      if (st.music < 0.01) { this.tuneAt = 0; return; }
      if (!this.tune) this.tune = this.mkTune();
      const beat = 0.34 / tempo, tone = a.tone === 'flute' ? 'flute' : 'string';
      if (this.tuneAt < t) this.tuneAt = t + 0.05;
      while (this.tuneAt < t + 0.15) {
        const nt = this.tune[this.tuneI++ % this.tune.length], d = nt[1] * beat;
        if (nt[0] !== null) this.play(tone, this.mid(nt[0], OCT[tone]), this.tuneAt, d * 0.92, 0.055 * st.music, st.musicPan, 0.1 + 0.6 * (1 - st.music), this.g.world);
        this.tuneAt += d;
      }
    }

    mkTune() {
      const r = new PA.RNG(PA.hashStr(String((this.place && this.place.id) || 'road')) + 77), n = this.au().scale.length, tune = [];
      let deg = r.pick([0, 2, 4]);
      for (let i = 0; i < 7; i++) { tune.push([deg, r.pick([1, 1, 1, 2, 0.5])]); deg = clamp(deg + r.pick([-2, -1, -1, 1, 1, 2]), 0, n + 2); }
      const answer = tune.slice(0, 4).concat([[r.pick([1, 2]), 1], [0, 3]]);
      return tune.concat([[null, 1]], tune, [[null, 1]], answer, [[null, 4]]);
    }

    // ---------------------------------------------------------------- one-shot voices
    now() { return this.ctx.currentTime + 0.01; }
    env(p, t, a, v, d) { v = clamp(num(v, 0), 0.0002, 4); p.setValueAtTime(0.0001, t); p.exponentialRampToValueAtTime(v, t + a); p.exponentialRampToValueAtTime(0.0001, t + a + d); }

    // filtered noise burst: o = { t, buf, type, f, q, v, a, d, sw, rate, pan, grp, rv, ec }
    nz(o) {
      const ctx = this.ctx, t = o.t || this.now(), a = o.a || 0.003, d = Math.max(0.005, o.d || 0.05), buf = o.buf || this.white, type = o.type || 'bandpass';
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = o.rate || rr(0.85, 1.15);
      const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = o.q === undefined ? 1 : type === 'bandpass' ? Math.max(0.3, o.q) : o.q;
      f.frequency.setValueAtTime(clamp(o.f || 1000, 20, 18000), t);
      if (o.sw) f.frequency.exponentialRampToValueAtTime(clamp((o.f || 1000) * o.sw, 20, 18000), t + a + d);
      const g = ctx.createGain(); this.env(g.gain, t, a, o.v, d);
      s.connect(f); f.connect(g);
      this.out(g, o.grp || this.g.body, o.pan, o.rv === undefined ? 0.25 : o.rv, o.ec === undefined ? 0.3 : o.ec);
      s.start(t, R() * buf.duration * 0.9); s.stop(t + a + d + 0.05);
    }

    ping(f, v, d, pan, t, grp, rv) {
      t = t || this.now();
      const o = this.osc('sine', f), g = this.amp(0);
      this.env(g.gain, t, 0.0015, v, d); o.connect(g); this.out(g, grp || this.g.body, pan, rv === undefined ? 0.3 : rv, 0.3);
      o.start(t); o.stop(t + d + 0.05);
    }

    thump(f, v, d, drop, t, grp, rv) {
      t = t || this.now();
      const o = this.osc('sine', f), g = this.amp(0);
      o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (drop || 0.5), t + d);
      this.env(g.gain, t, 0.004, v, d); o.connect(g); this.out(g, grp || this.g.body, 0, rv === undefined ? 0.1 : rv, 0);
      o.start(t); o.stop(t + d + 0.05);
    }

    // into the sea: the slap on the water, the plunge under it, and the spray coming down after
    splash(v, t) {
      this.thump(70, 0.25 * v, 0.25, 0.4, t);
      this.nz({ t, buf: this.brown, type: 'lowpass', f: 700, q: 0.3, v: 0.4 * v, a: 0.01, d: 0.5 + 0.4 * v, sw: 0.4, rv: 0.3, ec: 0.3 });
      this.nz({ t: t + 0.02, buf: this.pink, f: 2400, q: 0.5, v: 0.25 * v, a: 0.02, d: 0.6 + 0.5 * v, sw: 0.6, rv: 0.4, ec: 0.4 });
    }

    knock(t, f, v, pan) { this.ping(f, v, 0.09, pan, t); this.ping(f * 2.43, v * 0.5, 0.05, pan, t); this.ping(f * 3.9, v * 0.2, 0.03, pan, t); }
    whoosh(t, v, sw, pan) { this.nz({ t, buf: this.pink, f: 500, q: 0.6, v, a: 0.04, d: 0.18, sw, pan, rv: 0.1, ec: 0.1 }); }

    // a small stone ticking away down the slope, each bounce farther and fainter
    pebble(t, v, pan, far) {
      const s = this.ctx.createBufferSource(), f0 = rr(2200, 5000) * (1 - 0.35 * far), b = this.filt('bandpass', f0, rr(5, 10)), g = this.amp(0);
      s.buffer = this.white; s.loop = true;
      let tt = t, a = 0.8 * v, gap = rr(0.06, 0.16);
      for (let i = 0, n = 2 + Math.floor(R() * 3); i < n; i++) {
        g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, a), tt + 0.0015); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.03);
        tt += gap; gap *= rr(1.1, 1.7); a *= rr(0.35, 0.7);
      }
      b.frequency.setValueAtTime(f0, t); b.frequency.linearRampToValueAtTime(f0 * 0.7, tt);
      s.connect(b); b.connect(g); this.out(g, this.g.body, pan, 0.4, 0.5 + 0.5 * far);
      s.start(t, R() * 2); s.stop(tt + 0.05);
    }

    // One onset per loaded stroke, and one per long fall. Ordinary steps off a
    // ledge and the descent from a standing jump stay below the fall threshold.
    get pitch() { return this.climber === 'ember' ? 197 : this.climber === 'rook' ? 113 : this.voiceF; }
    effort(t, st, heave) {
      const pulling = st.hanging && heave > .27;
      if (pulling && !this.pulling) this.call('pull', t, 1 - st.stamina);
      this.pulling = pulling;
      if (!st.air) this.falling = false;
      if (st.air && !this.falling && st.vy < -12) {
        this.falling = true; this.call('fall', t, 1);
      }
    }
    // A voiced exhalation. Pitch and mouth shape move independently, with
    // a little jitter per utterance. Route it like the other close body sounds.
    call(kind, t, strain = 0) {
      if (t < this.voicedUntil && kind !== 'fall') return;
      const pull = kind === 'pull', fall = kind === 'fall', jump = kind === 'jump';
      const d = (jump ? .19 : fall ? .51 : pull ? .43 + .19 * strain : .33) * rr(.89, 1.1);
      this.voicedUntil = t + d + (pull ? .45 : .16);
      const f = this.pitch * rr(.93, 1.05) * (1 + strain * .09);
      const peak = (fall ? 1.62 : jump ? 1.32 : 1.19) * f;
      const volume = (fall ? .22 : jump ? .12 : .15 + .035 * strain) * rr(.82, 1);
      const o = this.osc('sawtooth', f), level = this.amp(0), bus = this.amp(1);
      o.frequency.setValueAtTime(f * (fall ? 1.1 : .91), t);
      o.frequency.exponentialRampToValueAtTime(peak, t + d * (jump ? .21 : .46));
      o.frequency.exponentialRampToValueAtTime(f * (fall ? 1.25 : .77), t + d);
      const wobble = this.osc('sine', rr(16, 26)), rough = this.amp(f * (pull ? .054 : .028));
      wobble.connect(rough); rough.connect(o.frequency);
      level.gain.setValueAtTime(0, t);
      level.gain.linearRampToValueAtTime(volume, t + d * (jump ? .13 : .29));
      level.gain.linearRampToValueAtTime(volume * (pull ? .89 : .53), t + d * .64);
      level.gain.linearRampToValueAtTime(0, t + d);
      o.connect(level);
      const scale = this.climber === 'ember' ? 1.14 : 1;
      for (const [hz, end, strength] of [[pull ? 320 : 505, fall ? 801 : 431, .55], [1130, 980, .28], [2730, 2310, .16]]) {
        const b = this.filt('bandpass', hz * scale, 3.5), gain = this.amp(strength);
        b.frequency.setValueAtTime(hz * scale,t);
        b.frequency.linearRampToValueAtTime(end * scale,t + d);
        level.connect(b); b.connect(gain); gain.connect(bus);
      }
      this.out(bus, this.g.body, 0, .12, fall ? .22 : .06);
      for (const source of [o, wobble]) { source.start(t); source.stop(t+d+.01); }
      this.breath(fall ? 'in' : 'out', volume * 1.24, d * 1.18, t);
    }

    // breath through the mouth: noise through two formants; a grunt or a 'hah' carries a little voice
    breath(kind, v, d, t) {
      t = t || this.now(); d = Math.max(0.05, d);
      const F = kind === 'in' ? [1600, 2900] : kind === 'out' ? [900, 1700] : [700, 1350];
      const s = this.ctx.createBufferSource(), g = this.amp(0), b1 = this.filt('bandpass', F[0], 1.3), b2 = this.filt('bandpass', F[1], 1.8), h = this.amp(0.6), bus = this.amp(1);
      s.buffer = this.white; s.loop = true; s.connect(b1); s.connect(b2); b1.connect(g); b2.connect(h); h.connect(g); g.connect(bus);
      b1.frequency.setValueAtTime(F[0], t); b1.frequency.linearRampToValueAtTime(F[0] * (kind === 'in' ? 1.12 : 0.85), t + d);
      if (kind === 'in') { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * 0.7); g.gain.linearRampToValueAtTime(0, t + d); }
      else this.env(g.gain, t, Math.min(0.05, d * 0.2), v, d);
      if (kind === 'grunt' || kind === 'hah') {
        const f = this.pitch * (kind === 'hah' ? 1.15 : 1), o = this.osc('sawtooth', f), vb = this.filt('bandpass', 560, 2.2), vg = this.amp(0);
        o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.82, t + d);
        this.env(vg.gain, t, 0.03, v * 0.25, d * 0.8); o.connect(vb); vb.connect(vg); vg.connect(bus); o.start(t); o.stop(t + d + 0.05);
      }
      this.out(bus, this.g.body, 0, 0.12, 0.08);
      s.start(t, R() * 2); s.stop(t + d + 0.05);
    }

    // one voice walked through syllables [start, dur, f0, f1, amp]: birds, whistles, hums
    voice(syl, o) {
      const t = o.t || this.now(), osc = this.osc(o.type || 'sine', syl[0][2]), g = this.amp(0), far = o.far || 0, lp = this.filt('lowpass', o.lp || lerp(10000, 2400, far), 0);
      let end = t;
      for (const s of syl) {
        const a = t + s[0], d = Math.max(0.008, s[1]);
        osc.frequency.setValueAtTime(clamp(s[2], 30, 12000), a); osc.frequency.exponentialRampToValueAtTime(clamp(s[3], 30, 12000), a + d);
        g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(Math.max(0, s[4]), a + Math.min(0.012, d * 0.3)); g.gain.linearRampToValueAtTime(0, a + d);
        end = Math.max(end, a + d);
      }
      if (o.vib) { const l = this.osc('sine', o.vib[0]), vg = this.amp(o.vib[1] * syl[0][2]); l.connect(vg); vg.connect(osc.frequency); l.start(t); l.stop(end + 0.05); }
      osc.connect(g); g.connect(lp);
      const p = this.out(lp, o.grp || this.g.world, o.pan, 0.3 + 0.5 * far, 0.2 + 0.6 * far, o.pan1 !== undefined);
      if (p && o.pan1 !== undefined) { p.pan.setValueAtTime(clamp(o.pan, -1, 1), t); p.pan.linearRampToValueAtTime(clamp(o.pan1, -1, 1), end); }
      osc.start(t); osc.stop(end + 0.05);
      if (o.track !== false) this.busy(end + 0.3);
    }

    // ---------------------------------------------------------------- the living world
    swifts() {
      const n = R() < 0.3 ? 1 : 2 + Math.floor(R() * 5), dir = R() < 0.5 ? -1 : 1, far = rr(0.15, 0.75), t0 = this.now();
      for (let i = 0; i < n; i++) this.scream(t0 + i * rr(0.05, 0.3), dir, clamp(far + rr(-0.15, 0.15), 0, 1));
    }

    // a screaming swift tearing past: buzzy trill, doppler drop, swept across
    scream(t, dir, far) {
      const d = rr(0.45, 1.1), f = rr(2500, 3400), o = this.osc('sawtooth', f), l = this.osc('triangle', rr(26, 40)), fm = this.amp(f * rr(0.08, 0.14)), am = this.amp(0.5), tr = this.amp(0.5), env = this.amp(0);
      const bp = this.filt('bandpass', rr(4500, 6000), 1.3), lp = this.filt('lowpass', lerp(11000, 3500, far), 0), v = 0.08 * (1 - 0.6 * far);
      o.frequency.setValueAtTime(f * 1.07, t); o.frequency.linearRampToValueAtTime(f * 0.93, t + d);
      l.connect(fm); fm.connect(o.frequency); l.connect(am); am.connect(tr.gain);
      env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(v, t + d * 0.45); env.gain.linearRampToValueAtTime(0, t + d);
      o.connect(tr); tr.connect(bp); bp.connect(env); env.connect(lp);
      const p = this.out(lp, this.g.world, -dir * 0.8, 0.3 + 0.4 * far, 0.3 + 0.5 * far, true);
      if (p) { p.pan.setValueAtTime(-dir * 0.8, t); p.pan.linearRampToValueAtTime(dir * 0.8, t + d); }
      o.start(t); l.start(t); o.stop(t + d + 0.05); l.stop(t + d + 0.05);
      this.busy(t + d + 0.3);
    }

    song() {
      if (!this.singers) { const r = new PA.RNG(5150); this.singers = [0, 1, 2].map(() => ({ syl: motif(r), pan: r.range(-0.85, 0.85), far: r.range(0.2, 0.8) })); }
      const s = pick(this.singers), k = rr(0.97, 1.03), v = 0.05 * (1 - 0.5 * s.far), cut = R() < 0.25 ? Math.max(2, s.syl.length - 2) : s.syl.length;
      this.voice(s.syl.slice(0, cut).map((x) => [x[0], x[1], x[2] * k, x[3] * k, x[4] * v]), { pan: s.pan + rr(-0.05, 0.05), far: s.far });
    }

    swallows() {
      const t0 = this.now();
      for (let b = 0, n = 1 + Math.floor(R() * 3); b < n; b++) {
        const syl = [], far = rr(0.1, 0.6), pan = rr(-0.9, 0.9), v = 0.04 * (1 - 0.5 * far);
        let tt = 0;
        for (let i = 0, c = 6 + Math.floor(R() * 12); i < c; i++) {
          const f = rr(2600, 6200), k = R();
          if (k < 0.6) { const d = rr(0.02, 0.05); syl.push([tt, d, f, f * rr(0.7, 1.35), rr(0.5, 1) * v]); tt += d; }
          else if (k < 0.8) for (let j = 0, m = 5 + Math.floor(R() * 6); j < m; j++, tt += 0.016) syl.push([tt, 0.012, j % 2 ? f * 0.82 : f, j % 2 ? f * 0.8 : f * 0.97, 0.6 * v]);
          else { syl.push([tt, 0.045, f * 0.6, f * 1.15, 0.8 * v]); tt += 0.045; }
          tt += rr(0.025, 0.1);
        }
        this.voice(syl, { t: t0 + b * rr(0.1, 0.8), pan, pan1: R() < 0.4 ? -pan : undefined, far });
      }
    }

    // crows and ravens: a sawtooth throat, ring-modulated with noise for the rasp, through beak formants
    caws(raven) {
      const t = this.now(), n = 1 + Math.floor(R() * (raven ? 2 : 4)), f0 = raven ? rr(280, 380) : rr(480, 650), far = rr(0.3, 0.9), pan = rr(-0.9, 0.9);
      const o = this.osc('sawtooth', f0), nz = this.ctx.createBufferSource(), rm = this.amp(0), mv = this.amp(0.55), env = this.amp(0), lp = this.filt('lowpass', lerp(6000, 2200, far), 0);
      nz.buffer = this.white; nz.loop = true; o.connect(rm.gain); nz.connect(rm); o.connect(mv);
      (raven ? [750, 1350, 2300] : [1150, 1750, 2700]).forEach((f, i) => { const b = this.filt('bandpass', f, 5 + i * 2); rm.connect(b); mv.connect(b); b.connect(env); });
      let tt = t;
      for (let i = 0; i < n; i++) {
        const d = raven ? rr(0.28, 0.45) : rr(0.2, 0.34), v = 0.15 * (1 - 0.5 * far) * (i ? rr(0.7, 1) : 1);
        o.frequency.setValueAtTime(f0, tt); o.frequency.linearRampToValueAtTime(f0 * 1.12, tt + d * 0.3); o.frequency.linearRampToValueAtTime(f0 * 0.8, tt + d);
        env.gain.setValueAtTime(0, tt); env.gain.linearRampToValueAtTime(v, tt + 0.025); env.gain.setValueAtTime(v, tt + d * 0.6); env.gain.linearRampToValueAtTime(0, tt + d);
        tt += d + rr(0.18, 0.4);
      }
      env.connect(lp); this.out(lp, this.g.world, pan, 0.4 + 0.4 * far, 0.35 + 0.5 * far);
      o.start(t); nz.start(t, R()); o.stop(tt); nz.stop(tt);
      this.busy(tt + 0.5);
    }

    raptor() {
      const far = rr(0.6, 1), syl = [];
      let tt = 0;
      for (let i = 0, n = 1 + Math.floor(R() * 3); i < n; i++) { const f = rr(2500, 3200), d = rr(0.6, 1); syl.push([tt, 0.06, f * 0.8, f, 0.015], [tt + 0.07, d, f, f * rr(0.6, 0.72), 0.018]); tt += 0.07 + d + rr(0.5, 1.2); }
      this.voice(syl, { pan: rr(-1, 1), far, type: 'triangle', vib: [rr(6, 9), 0.015] });
    }

    chime(v, t) { this.bell(mtof(this.mid(this.rng.int(0, 7), 3)), v, rr(-0.5, 0.5), rr(2.5, 4), 'chime', t || this.now(), this.g.world, rr(0.05, 0.3)); }

    // wind finding a hole in the rock
    whistle() {
      const t = this.now(), W = this.W.wh, d = rr(2, 5), f0 = rr(450, 1300), f1 = clamp(f0 * rr(0.6, 1.6), 300, 2200), v = rr(0.5, 1) * this.mix.wind;
      for (const f of W.fs) { f.frequency.cancelScheduledValues(t); f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); }
      const g = W.g.gain; g.cancelScheduledValues(t); g.setValueAtTime(0, t); g.linearRampToValueAtTime(v * 0.6, t + d * rr(0.3, 0.6)); g.linearRampToValueAtTime(0, t + d);
      if (W.p) W.p.pan.setTargetAtTime(rr(-0.7, 0.7), t, 0.5);
    }

    // the monks: a reciting tone, now and then a step away and back, vowels turning; phrases with breaths between
    chant(t) {
      const c = this.ch;
      if (t < c.next) return;
      if (c.on) { c.on = false; c.next = t + rr(2.5, 7); c.g.gain.setTargetAtTime(0, t, 0.7); return; }
      const dur = rr(7, 14);
      c.on = true; c.next = t + dur; c.g.gain.setTargetAtTime(1, t, 0.9);
      for (let tt = t, deg = 0; tt < t + dur; tt += rr(1.1, 2.6), deg = R() < 0.65 ? 0 : pick([1, 2, -1])) {
        const f = mtof(this.mid(deg, 0)), V = pick(VOWEL);
        for (const o of c.o) o.frequency.setTargetAtTime(f, tt, 0.07);
        c.F.forEach((b, i) => b.frequency.setTargetAtTime(V[i], tt, 0.3));
      }
    }

    // ice under strain: a stick-slip pulse train through narrow resonances
    // (iceCreak, not creak: the timber's creak below has that name, and took this one's place)
    iceCreak() {
      const t = this.now(), d = rr(0.5, 1.7), far = rr(0.2, 0.9), f = rr(16, 40), fc = rr(500, 1400), o = this.osc('sawtooth', f), env = this.amp(0), lp = this.filt('lowpass', lerp(5000, 1800, far), 0);
      o.frequency.setValueAtTime(f, t);
      for (let k = 1; k <= 6; k++) o.frequency.linearRampToValueAtTime(f * rr(0.55, 1.7), t + (d * k) / 6);
      [[fc, 9, 1], [fc * 2.3, 5, 0.5]].forEach(([fr, q, l]) => { const b = this.filt('bandpass', fr, q), g = this.amp(l); o.connect(b); b.connect(g); g.connect(env); });
      const v = 0.25 * (1 - 0.5 * far);
      env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(v, t + d * 0.25); env.gain.setValueAtTime(v, t + d * 0.7); env.gain.linearRampToValueAtTime(0, t + d);
      env.connect(lp); this.out(lp, this.g.world, rr(-0.9, 0.9), 0.4, 0.4 + 0.4 * far);
      o.start(t); o.stop(t + d + 0.05); this.busy(t + d + 0.5);
    }

    // rusted iron working in the wind: a long low groan off some hulk or fallen jib, now and then a loose plate's clank
    groan() {
      const t = this.now(), d = rr(1.5, 3.5), far = rr(0.4, 1), f = rr(7, 16), fc = rr(240, 650), o = this.osc('sawtooth', f), env = this.amp(0), lp = this.filt('lowpass', lerp(2600, 900, far), 0);
      o.frequency.setValueAtTime(f, t);
      for (let k = 1; k <= 4; k++) o.frequency.linearRampToValueAtTime(f * rr(0.7, 1.4), t + (d * k) / 4);
      [[fc, 7, 1], [fc * 1.7, 4, 0.4]].forEach(([fr, q, l]) => { const b = this.filt('bandpass', fr, q), g = this.amp(l); o.connect(b); b.connect(g); g.connect(env); });
      const v = 0.2 * (1 - 0.5 * far);
      env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(v, t + d * 0.4); env.gain.linearRampToValueAtTime(0, t + d);
      env.connect(lp); this.out(lp, this.g.world, rr(-0.9, 0.9), 0.5, 0.5 + 0.4 * far);
      o.start(t); o.stop(t + d + 0.05);
      if (R() < 0.35) { const tc = t + d * rr(0.6, 1.1); this.ping(rr(180, 320), 0.02 * (1 - 0.5 * far), 0.6, rr(-0.8, 0.8), tc, this.g.world, 0.5 + 0.4 * far); this.thump(rr(70, 110), 0.03 * (1 - 0.5 * far), 0.3, 0.6, tc, this.g.world, 0.5); }
      this.busy(t + d + 0.5);
    }

    // timber working on the swell: a hull's frames or a block in the rigging, a short dry creak rising and falling
    creak() {
      const t = this.now(), far = rr(0.3, 1), pan = rr(-0.9, 0.9), v = 1 - 0.5 * far, n = 1 + Math.floor(R() * 3), W = this.g.world;
      for (let i = 0; i < n; i++) {
        const ti = t + i * rr(0.5, 1.1), d = rr(0.25, 0.7), f = rr(320, 900), o = this.osc('sawtooth', rr(18, 34)), b = this.filt('bandpass', f, 9), g = this.amp(0), lp = this.filt('lowpass', lerp(5000, 1600, far), 0);
        o.frequency.setValueAtTime(rr(18, 34), ti); o.frequency.linearRampToValueAtTime(rr(26, 60), ti + d);
        b.frequency.setValueAtTime(f, ti); b.frequency.linearRampToValueAtTime(f * rr(0.8, 1.3), ti + d);
        g.gain.setValueAtTime(0, ti); g.gain.linearRampToValueAtTime(0.09 * v, ti + d * 0.3); g.gain.linearRampToValueAtTime(0, ti + d);
        o.connect(b); b.connect(g); g.connect(lp); this.out(lp, W, pan, 0.4, 0.4 + 0.4 * far);
        o.start(ti); o.stop(ti + d + 0.05);
      }
      this.busy(t + n * 0.8);
    }
    // hand tools at work somewhere: a mallet on a chisel, an adze on a keel, a caulking iron, each blow a woody knock
    tools() {
      const t = this.now(), far = rr(0.35, 0.95), pan = rr(-0.9, 0.9), v = 1 - 0.6 * far, W = this.g.world, adze = R() < 0.5, n = 3 + Math.floor(R() * 6), gap = adze ? rr(0.7, 1.1) : rr(0.35, 0.55);
      for (let i = 0; i < n; i++) {
        const ti = t + i * gap * rr(0.9, 1.12);
        this.nz({ t: ti, type: 'bandpass', f: adze ? rr(600, 900) : rr(1400, 2200), q: 2, v: 0.05 * v, a: 0.001, d: 0.06, pan, grp: W, rv: 0.4 + 0.4 * far, ec: 0.5 });
        this.thump(adze ? rr(110, 150) : rr(200, 260), 0.035 * v, 0.08, 0.6, ti, W, 0.3 + 0.4 * far);
        if (!adze && R() < 0.5) this.ping(rr(2400, 3200), 0.006 * v, 0.12, pan, ti + 0.005, W, 0.4 + 0.4 * far);
      }
      this.busy(t + n * gap);
    }

    crack() {
      const t = this.now(), far = rr(0.3, 1), pan = rr(-0.9, 0.9), v = 1 - 0.5 * far, W = this.g.world;
      this.nz({ t, type: 'highpass', f: 1400, q: 0, v: 0.3 * v, a: 0.001, d: 0.02, pan, grp: W, rv: 0.6, ec: 1 });
      this.nz({ t, buf: this.brown, type: 'lowpass', f: 220, q: 0, v: 0.3 * v, a: 0.005, d: 0.6, pan, grp: W, rv: 0.5, ec: 0.6 });
      this.voice([[0.005, 0.14, 2600, 300, 0.02 * v]], { t, pan, far: far * 0.5, track: false }); // the sheet sings as the crack runs
      if (R() < 0.5) for (let i = 0, n = 3 + Math.floor(R() * 6); i < n; i++) this.ping(rr(2400, 6000), rr(0.006, 0.016) * v, rr(0.04, 0.1), clamp(pan + rr(-0.3, 0.3), -1, 1), t + 0.3 + rr(0, 1.6), W, 0.5);
      this.busy(t + 2);
    }

    steam() {
      const t = this.now(), d = rr(1.2, 3.5), far = rr(0.2, 0.8), pan = rr(-0.8, 0.8), v = 1 - 0.5 * far, W = this.g.world;
      this.nz({ t, type: 'highpass', f: 2000, q: 0, v: 0.07 * v, a: rr(0.08, 0.3), d, sw: 1.5, pan, grp: W, rv: 0.35, ec: 0.25 });
      this.nz({ t, f: 700, q: 0.6, v: 0.05 * v, a: 0.2, d: d * 0.8, pan, grp: W, rv: 0.3, ec: 0.2 });
      this.busy(t + d);
    }

    // a yard at work across the water: a riveter's burst, or a sledge on plate, a ring and a dull knock each
    rivets() {
      const t = this.now(), far = rr(0.35, 0.9), pan = rr(-0.9, 0.9), v = 1 - 0.6 * far, W = this.g.world, gun = R() < 0.6;
      const n = gun ? 6 + Math.floor(R() * 12) : 2 + Math.floor(R() * 4), gap = gun ? rr(0.06, 0.08) : rr(0.55, 0.8), f = rr(900, 1500);
      for (let i = 0; i < n; i++) {
        const ti = t + i * gap * rr(0.9, 1.1);
        this.ping(f * rr(0.97, 1.03), (gun ? 0.012 : 0.03) * v, gun ? 0.05 : 0.35, pan, ti, W, 0.4 + 0.4 * far);
        this.thump(gun ? rr(180, 220) : rr(90, 120), (gun ? 0.015 : 0.04) * v, gun ? 0.04 : 0.12, 0.6, ti, W, 0.3 + 0.4 * far);
      }
      this.busy(t + n * gap);
    }

    boom() {
      const t = this.now(), d = rr(1.5, 3);
      this.nz({ t, buf: this.brown, type: 'lowpass', f: 140, q: 0, v: 0.14, a: 0.35, d, rate: 0.6, pan: rr(-0.5, 0.5), grp: this.g.world, rv: 0.4, ec: 0.3 });
      this.thump(rr(34, 44), 0.07, d, 0.75, t, this.g.world, 0.2);
    }

    // struck metal: temple bells far off, hand bells, chimes; and the soft bell of the music
    // a lighthouse's horn far out in the fog: two low reeds a fifth apart, swelling and dying
    foghorn(far) {
      const t = this.now();
      if (this.sample('foghorn', t, 0.35 * (1 - 0.5 * far), rr(-0.7, 0.7), rr(0.9, 1.0), far)) return;
      const lp = this.filt('lowpass', 380, 0.7), g = this.amp(0);
      for (const f of [55, 82.4]) { const o = this.osc('sawtooth', f); o.connect(lp); o.start(t); o.stop(t + 4); }
      lp.connect(g); this.out(g, this.g.world, rr(-0.6, 0.6), 0.5, 0.7);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06 * (1 - 0.5 * far), t + 0.5); g.gain.setTargetAtTime(0.0001, t + 2.8, 0.35);
      this.busy(t + 4);
    }
    // gulls wheeling over: the recording, or cries made of a falling whistle with a rasp in it
    gulls() {
      const t = this.now(), pan = rr(-0.9, 0.9);
      if (this.sample('gulls', t, rr(0.12, 0.25), pan, rr(0.9, 1.12), rr(0.2, 0.8))) return;
      for (let i = 0, n = this.rng.int(2, 5); i < n; i++) {
        const t0 = t + i * rr(0.25, 0.5), o = this.osc('sawtooth', 1500), bp = this.filt('bandpass', 1800, 3), g = this.amp(0);
        o.frequency.setValueAtTime(rr(1300, 1700), t0); o.frequency.exponentialRampToValueAtTime(rr(800, 1000), t0 + 0.3);
        o.connect(bp); bp.connect(g); this.out(g, this.g.world, pan, 0.3, 0.4);
        this.env(g.gain, t0, 0.03, 0.012, 0.3); o.start(t0); o.stop(t0 + 0.4);
      }
      this.busy(t + 2);
    }

    bell(f, v, pan, dur, kind, t, grp, far) {
      t = t || this.now(); far = far || 0;
      const bus = this.amp(1), atk = kind === 'temple' ? 0.012 : 0.003;
      for (const [r, a, d] of BELL[kind] || BELL.soft) {
        const fr = f * r * rr(0.998, 1.002);
        if (fr > 12000 || fr < 25) continue;
        const o = this.osc('sine', fr), g = this.amp(0), dd = dur * d;
        this.env(g.gain, t, atk, a * v, dd); o.connect(g); g.connect(bus); o.start(t); o.stop(t + atk + dd + 0.05);
      }
      this.mout(bus, pan, far, grp);
      if (kind === 'temple') this.nz({ t, buf: this.brown, type: 'lowpass', f: 300, q: 0, v: v * 0.5, d: 0.15, grp: grp || this.g.mus, rv: 0.4, ec: 0.6 });
      this.busy(t + dur * 0.5);
    }

    // ---------------------------------------------------------------- music
    mout(node, pan, far, grp) { const lp = this.filt('lowpass', lerp(9000, 1700, far || 0), 0); node.connect(lp); return this.out(lp, grp || this.g.mus, pan, 0.3 + 0.5 * far, 0.25 + 0.65 * far); }

    play(tone, m, t, dur, v, pan, far, grp) {
      const f = mtof(m);
      if (tone === 'flute') this.flute(f, t, dur, v * 0.5, pan, far, grp);
      else if (tone === 'string') this.pluck(f, t, v * 1.4, pan, far, grp);
      else if (tone === 'horn') this.horn(f, t, dur, v * 0.85, pan, far, grp);
      else this.bell(f, v * 0.6, pan, Math.max(2.5, dur * 2.5), 'soft', t, grp || this.g.mus, far);
    }

    // a breathy flute: sine and a little overtone, scooped up into the note, vibrato arriving late, breath noise on top
    flute(f, t, dur, v, pan, far, grp) {
      const end = t + Math.max(0.1, dur), rel = 0.25, o = this.osc('sine', f), o2 = this.osc('sine', f * 2), vib = this.osc('sine', rr(4.4, 5.4)), vg = this.amp(0), g = this.amp(0), h = this.amp(0.14), bus = this.amp(1);
      vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(12, t + Math.min(0.6, dur * 0.7));
      vib.connect(vg); vg.connect(o.detune); vg.connect(o2.detune);
      o.detune.setValueAtTime(-30, t); o.detune.linearRampToValueAtTime(0, t + 0.07);
      o.connect(g); o2.connect(h); h.connect(g); g.connect(bus);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.09); g.gain.linearRampToValueAtTime(v * 0.82, end); g.gain.linearRampToValueAtTime(0, end + rel);
      const n = this.ctx.createBufferSource(), nb = this.filt('bandpass', f * 2, 1.2), ng = this.amp(0);
      n.buffer = this.white; n.loop = true; n.connect(nb); nb.connect(ng); ng.connect(bus);
      ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(v * 1.6, t + 0.03); ng.gain.linearRampToValueAtTime(v * 0.45, t + 0.15); ng.gain.setValueAtTime(v * 0.45, end); ng.gain.linearRampToValueAtTime(0, end + rel);
      this.mout(bus, pan, far, grp);
      for (const s of [o, o2, vib]) { s.start(t); s.stop(end + rel + 0.05); }
      n.start(t, R() * 2); n.stop(end + rel + 0.05);
    }

    // a long horn far away: two saws through a slowly opening filter
    horn(f, t, dur, v, pan, far, grp) {
      const end = t + Math.max(0.3, dur), rel = 0.6, lp = this.filt('lowpass', 200, 2), g = this.amp(0), os = [0, 5].map((c) => { const o = this.osc('sawtooth', f); o.detune.value = c; return o; });
      const sub = this.osc('sine', f / 2), sg = this.amp(0.3);
      for (const o of os) { o.detune.setValueAtTime(o.detune.value - 50, t); o.detune.linearRampToValueAtTime(o.detune.value, t + 0.18); o.connect(lp); }
      sub.connect(sg); sg.connect(lp); lp.connect(g);
      lp.frequency.setValueAtTime(200, t); lp.frequency.exponentialRampToValueAtTime(1100, t + 0.35); lp.frequency.exponentialRampToValueAtTime(500, end + rel);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.5, t + 0.22); g.gain.linearRampToValueAtTime(v * 0.42, end); g.gain.linearRampToValueAtTime(0, end + rel);
      this.mout(g, pan, far, grp);
      for (const o of os.concat(sub)) { o.start(t); o.stop(end + rel + 0.05); }
    }

    pluck(f, t, v, pan, far, grp) {
      const s = this.ctx.createBufferSource(), g = this.amp(v);
      s.buffer = this.ks(f); s.connect(g); this.mout(g, pan, far, grp); s.start(t);
    }

    // Karplus–Strong, rendered once per pitch
    ks(f) {
      const key = Math.round(f * 2);
      if (this.ksc[key]) return this.ksc[key];
      const sr = this.ctx.sampleRate, t60 = lerp(3.2, 1.1, clamp((f - 110) / 900, 0, 1)), n = Math.floor(sr * (t60 * 0.8 + 0.2)), b = this.ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
      const P = sr / f, Pi = Math.max(2, Math.floor(P - 0.5)), fr = P - 0.5 - Pi, rho = Math.pow(0.001, 1 / (f * t60));
      let lp = 0, mean = 0;
      for (let i = 0; i <= Pi + 1; i++) { lp += (R() * 2 - 1 - lp) * 0.5; d[i] = lp; mean += lp; }
      mean /= Pi + 2;
      for (let i = 0; i <= Pi + 1; i++) d[i] -= mean;
      for (let i = Pi + 2; i < n; i++) d[i] = rho * 0.5 * ((1 - fr) * (d[i - Pi] + d[i - Pi - 1]) + fr * (d[i - Pi - 1] + d[i - Pi - 2]));
      let pk = 0;
      for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(d[i]));
      const k = 0.8 / (pk || 1), fade = Math.floor(sr * 0.05);
      for (let i = 0; i < n; i++) d[i] *= k * (i > n - fade ? (n - i) / fade : 1);
      return (this.ksc[key] = b);
    }

    // a few notes from far away, every so often
    phrase(t) {
      const a = this.au(), tone = a.tone, beat = 0.62 / this.tempo(), r = this.rng, n = a.scale.length, pan = rr(-0.75, 0.75), far = rr(0.6, 0.9);
      let tt = t || this.now() + 0.1, deg = r.pick([0, 2, 4, n - 1]);
      for (let i = 0, cnt = r.int(3, 6); i < cnt; i++) {
        const d = beat * (i === cnt - 1 ? 3 : r.pick([1, 1, 1.5, 2]));
        this.play(tone, this.mid(deg, OCT[tone] || 2), tt, d, 0.05, pan, far);
        tt += d; deg = clamp(deg + r.pick([-2, -1, -1, 1, 2]), -1, n + 2);
      }
      this.busy(tt + 2);
    }

    pad(ms, t, dur, v) {
      const lp = this.filt('lowpass', 220, 0), g = this.amp(0);
      lp.frequency.setValueAtTime(220, t); lp.frequency.exponentialRampToValueAtTime(1800, t + dur * 0.4); lp.frequency.exponentialRampToValueAtTime(500, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + dur * 0.35); g.gain.setTargetAtTime(0, t + dur * 0.55, dur * 0.1);
      for (const m of ms) for (const c of [-6, 6]) { const o = this.osc('sawtooth', mtof(m)), og = this.amp(v); o.detune.value = c + rr(-3, 3); o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 0.5); }
      lp.connect(g); this.out(g, this.g.mus, 0, 0.6, 0.35);
    }

    arrive() {
      if (!this.ctx) return;
      try {
        const a = this.au(), tone = a.tone, beat = 0.5 / this.tempo(), oct = OCT[tone] || 2, pan = rr(-0.3, 0.3);
        const sh = [[0, 2, 4], [0, 4, 2, 5], [4, 2, 0], [0, 1, 4, 2]][PA.hashStr(String((this.place && this.place.id) || '')) % 4];
        let t = this.now() + 0.2;
        sh.forEach((deg, i) => { const d = beat * (i === sh.length - 1 ? 3 : 1); this.play(tone, this.mid(deg, oct), t, d, 0.065, pan + (i % 2 ? 0.15 : -0.15), 0.35); t += d; });
        this.nextMus = this.ctx.currentTime + rr(30, 55) / this.tempo();
      } catch (err) { this.err = err; }
    }

    // the beacon catches; a warm chord swells under it, a deep bell answers from below, a line climbs over it
    finale() {
      if (!this.ctx) return;
      try {
        const t = this.now() + 0.05, r = num(this.au().root, 45), M = this.g.mus;
        this.nz({ t, buf: this.brown, type: 'lowpass', f: 380, q: 0, v: 0.2, a: 1.2, d: 7, rate: 0.8, grp: M, rv: 0.3, ec: 0.2 });
        this.nz({ t: t + 0.4, buf: this.crackle, type: 'highpass', f: 1000, q: 0, v: 0.2, a: 1.5, d: 9, rate: 1, grp: M, rv: 0.3, ec: 0.3 });
        this.pad([r - 12, r - 5, r, r + 4, r + 7, r + 14], t + 0.3, 13, 0.03);
        this.bell(mtof(r), 0.08, -0.3, 13, 'temple', t + 0.2, M, 0.55);
        this.bell(mtof(r + 7), 0.06, 0.35, 11, 'temple', t + 6.8, M, 0.6);
        for (let i = 0; i < 8; i++) this.pluck(mtof(this.mid(i, 1)), t + 2.2 + i * 0.26, 0.11, i % 2 ? 0.3 : -0.3, 0.3, M);
        this.flute(mtof(this.mid(4, 1)), t + 4.6, 3.2, 0.06, 0.1, 0.35, M); this.flute(mtof(this.mid(5, 1)), t + 7.9, 0.9, 0.05, 0.1, 0.35, M); this.flute(mtof(this.mid(4, 1)), t + 8.9, 3.5, 0.05, 0.1, 0.4, M);
        this.horn(mtof(this.mid(0, 1)), t + 9.6, 3, 0.08, -0.6, 0.8, M);
        this.nextMus = this.ctx.currentTime + 60;
        if (this.music) this.music.finale();
      } catch (err) { this.err = err; }
    }

    // a fellow traveler: a whistled call, or a hummed phrase
    greet(pan, dist) {
      if (!this.ctx) return;
      try {
        const d = clamp(num(dist, 10), 1, 60), far = clamp((d - 3) / 37, 0, 1), v = 1 / (1 + Math.max(0, d - 3) / 6), p = clamp(num(pan, 0), -1, 1), syl = [];
        let tt = 0;
        if (R() < 0.65) {
          const degs = pick([[4, 2], [2, 4, 2], [0, 4], [4, 5, 2]]), oct = num(this.au().root, 45) > 38 ? 3 : 4; // keep it in a whistler's range
          degs.forEach((g, i) => { const f = mtof(this.mid(g, oct)), du = i === degs.length - 1 ? rr(0.3, 0.45) : rr(0.14, 0.24); syl.push([tt, du, f * (i ? 0.96 : 0.92), f, 0.07 * v]); tt += du + rr(0.03, 0.08); });
          this.voice(syl, { pan: p, far, vib: [5.5, 0.012] });
        } else {
          const degs = pick([[0, 2, 0], [2, 4, 2, 0], [4, 2, 0]]);
          degs.forEach((g, i) => { const f = mtof(this.mid(g, 1)), du = i === degs.length - 1 ? rr(0.5, 0.7) : rr(0.25, 0.4); syl.push([tt, du, f * 0.99, f, 0.12 * v]); tt += du + 0.02; });
          this.voice(syl, { pan: p, far, type: 'triangle', lp: lerp(900, 600, far), vib: [4.5, 0.006] });
        }
      } catch (err) { this.err = err; }
    }

    // ---------------------------------------------------------------- the body
    event(e, pl) {
      if (!this.ctx || !e) return;
      try { this.hit(e); if (this.music) this.music.event(e); } catch (err) { this.err = err; }
    }

    hit(e) {
      const t = this.now(), sf = SURFS.indexOf(e.surface) >= 0 ? e.surface : 'rock', side = num(e.hand, num(e.side, 1)) < 0 ? -1 : 1;
      if (t - this.flT > 0.1) { this.flT = t; this.flN = 0; }
      if (++this.flN > 14 && e.type !== 'die') return;
      switch (e.type) {
        case 'step': {
          const sp = Math.max(0, num(e.speed, 3));
          this.side = -this.side; this.surf = sf;
          this.foot(sf, clamp(0.3 + sp * 0.08, 0.3, 1) * (this.side > 0 ? 1 : 0.88), this.side * 0.12, !!e.wall, t);
          break; }
        case 'jump': this.foot(sf, 0.8, 0, false, t); this.whoosh(t, 0.04, 2); this.call('jump', t); this.exert += 0.03; break;
        case 'kick': this.foot(sf, 1, 0, true, t); this.thump(130, 0.18, 0.08, 0.5, t); break;
        case 'wallrunStart': this.foot(sf, 0.75, 0, true, t); this.whoosh(t, 0.05, 1.6); break;
        case 'wallJump': { const p = -side * 0.4; this.foot(sf, 1, p, true, t); this.whoosh(t, 0.08, 2.4, p); this.call('jump', t + .02, .6); this.exert += 0.05; break; }
        case 'mantle': {
          const fast = e.kind === 'vault', deep = e.kind === 'catch';
          this.surf = sf;
          if (fast) this.whoosh(t, 0.045, 1.8, side * 0.2);
          else this.call(deep ? 'pull' : 'mantle', t + .04, deep ? .8 : .25);
          if (e.brace && e.auto) {
            const touch = t + (deep ? 0.105 : 0.075);
            this.grab({ cls: 2, hand: side }, touch, sf, true);
            if (e.both) this.grab({ cls: 2, hand: -side }, touch + 0.035, sf, true);
          }
          this.exert += fast ? 0.08 : 0.2;
          break; }
        case 'mantlePlant': this.foot(this.surf, e.kind === 'vault' ? 0.8 : 0.6, side * 0.15, false, t); break;
        case 'mantleEnd': if (e.kind !== 'vault') this.breath('out', 0.12, 0.6, t + 0.05); break;
        case 'slideStart': { this.surf = sf; const sc = SCRAPE[sf]; this.nz({ t, buf: sc[2] > 0.9 ? this.grit : this.white, f: sc[0], q: 0.8, v: sc[2] > 0.9 ? 0.6 : 0.4, a: 0.01, d: 0.15, sw: 0.8, rv: 0.25, ec: 0.35 }); break; }
        case 'land': this.land(e, t, sf); break;
        case 'grab': this.grab(e, t, sf); break;
        case 'reach': this.nz({ t, f: 1500, q: 0.6, v: 0.04, a: 0.03, d: 0.08, sw: 1.6, pan: side * 0.4, rv: 0.05, ec: 0 }); break;
        case 'crossAsk': this.knock(t, 900, 0.05, side * 0.3); this.knock(t + 0.09, 900, 0.035, side * 0.3); break; // (a hold across the other hand: again to take it)
        case 'release': if (!e.quiet) this.nz({ t, type: 'highpass', f: 3200, q: 0, v: 0.05, d: 0.02, pan: side * 0.3, rv: 0.1, ec: 0.2 }); break;
        case 'slip': this.slip(side * 0.35, t, sf); break;
        case 'dyno': { const c = unit(num(e.charge, 0.5)); this.breath('hah', 0.2 + 0.2 * c, 0.22 + 0.1 * c, t); this.whoosh(t, 0.06 + 0.1 * c, 4); this.foot(this.surf, 0.8, 0, true, t); this.exert += 0.2 + 0.2 * c; break; }
        case 'exhaust': this.breath('grunt', 0.08, 0.55, t); this.nz({ t: t + 0.05, f: 2400, q: 1.4, v: 0.15, a: 0.02, d: 0.25, sw: 0.5, rv: 0.2, ec: 0.4 }); this.exert = 1; break;
        case 'die': this.die(e.cause, t); break;
        case 'splash': this.splash(clamp(num(e.v, 4) / 14, 0.25, 1.2), t); break;
        case 'stroke': this.nz({ t, buf: this.pink, type: 'lowpass', f: 900, q: 0.3, v: 0.07, a: 0.1, d: 0.35, rv: 0.2, ec: 0.1 }); break;
        case 'lunge': this.splash(0.3, t); this.breath('hah', 0.15, 0.2, t); break;
      }
    }

    // a foot meeting the ground (or a wall); v 0..1
    foot(sf, v, pan, wall, t) {
      const j = rr(0.9, 1.1);
      if (wall) {
        this.nz({ t, f: 1500 * j, q: 1.2, v: 0.55 * v, d: 0.05, pan, rv: 0.3, ec: 0.45 }); this.thump(150 * j, 0.16 * v, 0.05, 0.6, t);
        if (sf === 'wood') this.knock(t, rr(200, 260), 0.1 * v, pan);
        else if (sf === 'ice') this.ping(rr(3000, 4000), 0.015 * v, 0.04, pan, t);
        return;
      }
      switch (sf) {
        case 'gravel':
          this.nz({ t, buf: this.grit, f: 2400 * j, q: 0.6, v: 0.8 * v, a: 0.008, d: rr(0.13, 0.18), pan, rv: 0.25, ec: 0.35 });
          this.nz({ t, f: 800 * j, q: 0.8, v: 0.3 * v, d: 0.05, pan }); this.thump(95 * j, 0.1 * v, 0.06, 0.6, t);
          break;
        case 'grass':
          this.nz({ t, type: 'highpass', f: 2600, q: 0, v: 0.17 * v, a: 0.03, d: 0.14, pan, rv: 0.15, ec: 0.1 });
          this.nz({ t, type: 'lowpass', f: 320, q: 0, v: 0.85 * v, a: 0.01, d: 0.08, pan, rv: 0.1, ec: 0 });
          break;
        case 'wood': this.knock(t, rr(170, 230), 0.28 * v, pan); this.nz({ t, f: 2200, q: 1.5, v: 0.3 * v, d: 0.012, pan }); break;
        case 'stone':
          this.nz({ t, f: 1600 * j, q: 1.4, v: 0.9 * v, d: 0.035, pan, rv: 0.35, ec: 0.5 }); this.thump(120 * j, 0.3 * v, 0.05, 0.55, t);
          if (R() < 0.4) this.nz({ t: t + 0.01, buf: this.grit, f: 3500, q: 1, v: 0.7 * v, d: 0.04, pan });
          break;
        case 'snow':
          this.nz({ t, buf: this.grit, f: 1300 * j, q: 0.8, v: 0.7 * v, a: 0.035, d: 0.2, rate: rr(0.5, 0.7), pan, rv: 0.1, ec: 0.15 });
          if (R() < 0.5) this.voice([[0, 0.05, rr(900, 1300), rr(1300, 1700), 0.012 * v]], { t: t + 0.04, pan, type: 'triangle', grp: this.g.body, lp: 4000, track: false }); // the squeak of cold snow
          this.thump(90, 0.06 * v, 0.07, 0.6, t);
          break;
        case 'ice':
          this.nz({ t, type: 'highpass', f: 3800, q: 0, v: 0.5 * v, d: 0.02, pan, rv: 0.3, ec: 0.5 }); this.ping(rr(2800, 4200), 0.035 * v, 0.05, pan, t); this.thump(130, 0.14 * v, 0.04, 0.6, t);
          break;
        default:
          this.nz({ t, f: 650 * j, q: 0.9, v: 0.75 * v, d: 0.06, pan, rv: 0.3, ec: 0.45 }); this.nz({ t, buf: this.grit, f: 3000, q: 0.9, v: 0.7 * v, d: 0.05, pan });
          this.thump(105 * j, 0.22 * v, 0.06, 0.55, t);
      }
    }

    // skin and chalk on rock: a tight scratch on fingertips, a dry scuff on a pad, a soft slap on a full edge
    grab(e, t, sf, quiet) {
      const cls = clamp(Math.round(num(e.cls, 1)), 0, 2), two = !!e.two, hard = clamp(Math.max(0, num(e.speed, 0)) / 7, 0, 1), pan = (num(e.hand, 1) < 0 ? -1 : 1) * 0.3;
      const v = (0.75 + 0.5 * hard) * (two ? 0.85 : 1) * (quiet ? 0.6 : 1), j = rr(0.92, 1.08) * (two ? 1.12 : 1), rv = 0.3, ec = 0.55;
      if (sf === 'ice') { this.nz({ t, type: 'highpass', f: 4200, q: 0, v: 0.25 * v, d: 0.012, pan, rv, ec }); this.ping(rr(3000, 4200), 0.02 * v, 0.06, pan, t); this.nz({ t, type: 'lowpass', f: 900, q: 0, v: 0.3 * v, d: 0.03, pan, rv, ec }); }
      else if (sf === 'snow') { this.nz({ t, buf: this.grit, f: 1200 * j, q: 0.8, v: 1.1 * v, a: 0.01, d: 0.09, pan, rv, ec }); this.nz({ t, type: 'lowpass', f: 600, q: 0, v: 0.4 * v, d: 0.04, pan, rv, ec }); }
      else if (cls === 0) { this.nz({ t, f: 3400 * j, q: 1.6, v: 0.85 * v, a: 0.002, d: 0.03, sw: 0.8, pan, rv, ec }); this.nz({ t, type: 'highpass', f: 5500, q: 0, v: 0.15 * v, a: 0.001, d: 0.006, pan, rv: 0.1, ec: 0.2 }); }
      else if (cls === 1) { this.nz({ t, f: 2000 * j, q: 1, v: 0.7 * v, d: 0.045, sw: 0.75, pan, rv, ec }); this.nz({ t, type: 'lowpass', f: 1000 * j, q: 0, v: 0.8 * v, a: 0.002, d: 0.03, pan, rv, ec }); }
      else { this.nz({ t, type: 'lowpass', f: 1400 * j, q: 0, v: 0.8 * v, a: 0.0015, d: 0.05, pan, rv, ec }); this.nz({ t, f: 2600 * j, q: 1, v: 0.18 * v, d: 0.025, pan, rv, ec }); this.thump(140 * j, 0.05 + 0.1 * hard, 0.05, 0.6, t); }
      if (sf === 'wood') this.knock(t, rr(240, 300), 0.08 * v, pan);
      else if (sf === 'stone') this.nz({ t, f: 2900, q: 2.5, v: 0.3 * v, d: 0.015, pan, rv, ec });
      else if (sf === 'gravel') this.nz({ t: t + 0.01, buf: this.grit, f: 3000, q: 1, v: 0.6 * v, d: 0.09, pan, rv, ec });
      else if (sf === 'grass') this.nz({ t, type: 'highpass', f: 3000, q: 0, v: 0.08 * v, a: 0.02, d: 0.09, pan, rv, ec });
      if (hard > 0.5) this.thump(85, 0.4 * hard, 0.09, 0.6, t); // the arms take the weight
      if (quiet) return;
      if (R() < 0.18) this.nz({ t: t + 0.02, f: 1200, q: 0.5, v: 0.05, a: 0.025, d: 0.14, pan, rv: 0.1, ec: 0.1 }); // chalk
      if ((sf === 'rock' || sf === 'stone' || sf === 'gravel') && R() < (sf === 'gravel' ? 0.3 : 0.1)) this.pebble(t + rr(0.08, 0.3), 0.5, pan + rr(-0.2, 0.2), 0.3);
      if (this.au().sing) { this.bell(mtof(this.mid(this.gripN % 12, 1)), 0.05, pan, 3.2, 'small', t, this.g.mus, 0.2); this.gripN++; }
    }

    slip(pan, t, sf) {
      this.nz({ t, buf: this.grit, f: 2600, q: 1.6, v: 0.7, a: 0.008, d: 0.22, sw: 0.45, pan, rv: 0.3, ec: 0.55 });
      this.nz({ t, f: 1900, q: 2.2, v: 0.2, a: 0.01, d: 0.17, sw: 0.6, pan, rv: 0.2, ec: 0.3 });
      this.breath('in', 0.16, 0.16, t + 0.03);
      if (sf === 'snow') this.nz({ t: t + 0.15, buf: this.grit, type: 'lowpass', f: 900, q: 0, v: 0.6, a: 0.05, d: 0.4, pan, rv: 0.3, ec: 0.5 });
      else if (sf === 'ice') for (let i = 0; i < 3; i++) this.ping(rr(2500, 5000), 0.012, 0.06, pan, t + 0.1 + i * rr(0.08, 0.25));
      else if (sf !== 'grass' && sf !== 'wood') for (let i = 0, n = 1 + Math.floor(R() * 3); i < n; i++) this.pebble(t + 0.1 + i * rr(0.08, 0.3), 0.7, pan + rr(-0.3, 0.3), 0.2 + 0.2 * i);
    }

    land(e, t, sf) {
      const k = clamp((Math.max(0, num(e.v, 4)) - 2) / 12, 0, 1);
      this.surf = sf;
      this.thump(lerp(95, 60, k), 0.1 + 0.32 * k, 0.1 + 0.15 * k, 0.5, t);
      this.nz({ t, buf: this.brown, type: 'lowpass', f: 450 + 400 * k, q: 0, v: 0.2 + 0.35 * k, d: 0.08 + 0.12 * k, rv: 0.3, ec: 0.35 + 0.3 * k });
      this.foot(sf, 0.6 + 0.4 * k, -0.12, false, t); this.foot(sf, 0.5 + 0.4 * k, 0.12, false, t + rr(0.012, 0.035));
      if (e.roll) {
        [0.06, 0.2, 0.36, 0.5].forEach((d, i) => this.nz({ t: t + d, f: rr(280, 460), q: 0.8, v: 0.3 * (1 - 0.18 * i), a: 0.012, d: 0.1, rv: 0.15, ec: 0.2 }));
        this.whoosh(t + 0.05, 0.05, 0.6); this.foot(sf, 0.7, 0, false, t + 0.62);
      }
      if (e.hard) {
        this.breath('grunt', 0.3, 0.26, t + 0.015); this.thump(46, 0.3, 0.3, 0.6, t);
        for (let i = 0, n = 3 + Math.floor(R() * 3); i < n; i++) this.pebble(t + rr(0.05, 0.6), rr(0.4, 0.8), rr(-0.6, 0.6), rr(0, 0.5));
        this.exert += 0.35;
      }
    }

    die(cause, t) {
      cause = cause === 'abyss' || cause === 'gave' || cause === 'cold' ? cause : 'fall';
      this.dead = { cause, t }; this.tuneAt = 0;
      const tone = this.au().tone, oct = OCT[tone] || 2;
      if (cause === 'fall') {
        this.thump(50, 0.4, 0.5, 0.5, t); this.thump(85, 0.25, 0.22, 0.5, t);
        this.nz({ t, buf: this.brown, type: 'lowpass', f: 650, q: 0, v: 0.35, d: 0.35, rv: 0.4, ec: 0.6 });
        this.nz({ t, buf: this.grit, f: 1800, q: 0.6, v: 0.5, d: 0.3, rv: 0.3, ec: 0.6 });
        this.breath('grunt', 0.25, 0.2, t);
        // the stones you dislodged keep going
        for (let i = 0; i < 12; i++) { const d = Math.pow(R(), 1.5) * 2.8; this.pebble(t + 0.1 + d, 0.9 * (1 - d / 3.5), rr(-0.8, 0.8), clamp(d / 2.8, 0, 1)); }
        this.play(tone, this.mid(0, oct), t + 3.2, 1.6, 0.05, -0.2, 0.5); this.play(tone, this.mid(R() < 0.5 ? 2 : -1, oct), t + 5.2, 2.4, 0.04, 0.2, 0.6);
      } else if (cause === 'abyss') {
        // the air rushing up past you, then nothing
        this.nz({ t, buf: this.pink, f: 400, q: 0.5, v: 0.35, a: 0.7, d: 3.4, sw: 6, rv: 0.1, ec: 0.1 });
        this.nz({ t, f: 1500, q: 0.7, v: 0.12, a: 0.9, d: 2.8, sw: 3.5, pan: 0.2, rv: 0.1, ec: 0 });
      } else if (cause === 'cold') {
        // the last breath let go, and the sea closing over
        this.breath('out', 0.1, 1.8, t);
        this.nz({ t: t + 0.3, buf: this.brown, type: 'lowpass', f: 380, q: 0.3, v: 0.3, a: 1.2, d: 2.5, sw: 0.5, rv: 0.4, ec: 0.3 });
      } else {
        this.breath('out', 0.12, 1.5, t);
        this.play(tone, this.mid(0, tone === 'horn' ? 0 : oct - 1), t + 1.1, 2.6, 0.06, 0, 0.35);
      }
    }
  }

  PA.Sound = Sound;
})(typeof globalThis !== 'undefined' ? globalThis : this);
