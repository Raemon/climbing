// music.js — the score, played by a small orchestra recorded for real (src/samples/m_*: VSCO 2, CC0; tools/score.py).
// It is in C minor at 84 bpm, and it builds slowly. Standing about, it is a double bass bowed without vibrato in the
// fog, a choir breathing, an old upright piano picking out the chord high up as if winding down, and now and then a
// bell. What plays beyond that is earned: the score keeps a heat, which rises only while the climber keeps going, so
// the more of it comes the longer the climb has been kept up. A few seconds on, the cellos come in under the piano and
// a heartbeat. Kept up for twenty, a spiccato ostinato starts in eighths and a solo violin sings the lament. Then the
// timpani, the violins trembling, a clock and a rising tone that never arrives; then the ostinato in sixteenths, the
// horns, the choir in full and the anvil; and at the top, the braam. Every step up is announced: a reversed cymbal
// through the bar before it and a hit on the downbeat. Stopping lets it cool, one layer at a time.
//
// Above the cloud the chords open (Ab maj7♯11, Eb, Bb, C major). A move made on the beat (a jump, a catch, a wallrun,
// a grab) is answered with a hit and the piano, adds a little heat, and a run of them brings the braam; a move off the
// beat still sounds, as a quiet note on the next sixteenth. One clock, looked ahead of: every sixteenth is laid down on
// the audio clock a little before it plays, from a timer of its own as well as each frame, so slow frames do not break it.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;
  const R = Math.random, rr = (a, b) => a + (b - a) * R();
  const BPM = 84, STEP = 60 / BPM / 4, BAR = STEP * 16, AHEAD = 0.25;
  const KEY = 48; // C3
  // the moves that can land on the beat, and how much each one counts
  const MOVES = { jump: 1, wallrunStart: 1, wallJump: 1, mantle: 0.7, grab: 0.6, kick: 1, dyno: 1.2, vault: 0.8 };
  // the heat at which each tier comes in (0 is always there); a tier goes again only when the heat is well under it
  const TIER = [0, 0.08, 0.25, 0.45, 0.65, 0.85], HYST = 0.06;
  // seconds of steady going to take the heat from nothing to the top (going hard toward the summit gets there sooner),
  // and how fast it cools once the climber stops, after a moment's grace
  const RAMP = 80, COOL = 45, GRACE = 4;
  // how far along the climb it is changes both: the heat it may reach (through the first third, on the Haar the
  // shoals and the town, no more than the ostinato and the lament; the drums from a third of the way, the horns from
  // two thirds, the top only near the summit) and how much each second of going counts (under half as much at the
  // start, half as much again at the summit)
  const CAP = [0.3, 1.05], GAIN = [0.4, 1.6];
  const cap = (p) => lerp(CAP[0], CAP[1], Math.pow(p, 1.5));

  // chords, two bars each: b the bass (semitones over C2), v the voicing (over C3). Below: Cm Ab/C Fm/C G/B, over a
  // pedal; the lament bass, Cm Cm/Bb Ab G; the dread, Cm Db Cm B°7; and the long view, Cm Ab Eb Bb.
  // Above: Ab maj7♯11, Eb/G, Bb, C; and Ab, Eb, Fm/C, C.
  const C = (b, ...v) => ({ b, v });
  const PROGS = {
    below: [
      [C(0, 0, 7, 12, 15), C(0, 0, 8, 12, 15), C(0, 0, 5, 8, 12), C(-1, -1, 7, 11, 14)],
      [C(0, 0, 7, 12, 15), C(-2, -2, 7, 12, 15), C(-4, -4, 3, 8, 12), C(-5, -1, 2, 7, 11)],
      [C(0, 0, 7, 12, 15), C(1, 1, 5, 8, 13), C(0, 0, 7, 12, 15), C(-1, -1, 2, 5, 8)],
      [C(0, 0, 7, 12, 15), C(-4, -4, 3, 8, 12), C(3, 3, 7, 10, 15), C(-2, -2, 5, 10, 14)],
    ],
    above: [
      [C(-4, -4, 3, 7, 14), C(-5, -5, 3, 7, 10), C(-2, -2, 5, 10, 14), C(0, 0, 7, 12, 16)],
      [C(-4, -4, 3, 8, 12), C(3, 3, 7, 10, 15), C(-7, 0, 5, 8, 12), C(0, 0, 7, 12, 16)],
    ],
  };
  // the lament for the solo violin, one to a progression: [sixteenth in eight bars, length, semitones over C5]
  const MEL = {
    below: [
      [[0, 12, 7], [12, 4, 3], [16, 16, 2], [32, 8, 3], [40, 8, 0], [48, 16, -5], [64, 12, 0], [76, 4, -1], [80, 16, -4], [96, 8, -1], [104, 8, 2], [112, 16, 5]],
      [[0, 8, 12], [8, 8, 10], [16, 16, 7], [32, 12, 3], [44, 4, 2], [48, 16, 0], [64, 8, 0], [72, 8, 3], [80, 16, 8], [96, 16, 7], [112, 8, 5], [120, 8, 2]],
      [[0, 16, 0], [16, 8, 1], [24, 8, 0], [32, 16, 5], [48, 16, 8], [64, 8, 7], [72, 8, 3], [80, 16, 0], [96, 16, -1], [112, 16, 2]],
      [[0, 8, 7], [8, 8, 8], [16, 16, 7], [32, 12, 3], [44, 4, 5], [48, 16, 0], [64, 8, 3], [72, 8, 5], [80, 16, 7], [96, 8, 5], [104, 8, 2], [112, 16, -2]],
    ],
    above: [
      [[0, 16, 7], [16, 16, 2], [32, 16, 3], [48, 16, 10], [64, 16, 5], [80, 16, 2], [96, 32, 4]],
      [[0, 16, 0], [16, 16, 3], [32, 16, 7], [48, 16, 10], [64, 16, 8], [80, 16, 5], [96, 32, 7]],
    ],
  };
  // the piano's figure, by eighth: which of the chord's notes (low to high), a music box winding down
  const FIG = [3, 1, 2, 0, 3, 1, 2, 1];
  // the ostinato by sixteenth: 'X' an accent, 'x' a note, 'o' the octave, '5' the fifth
  const OST = { 2: 'X.x.x.X.x.x.X.x.', 3: 'X.x.o.X.x.o.X.5.', 4: 'XxoXxoXxXxoXxoXx', 5: 'XxoXxoXoXxoXxoXo' };
  // the drums by sixteenth: d a great drum, t the low timpano, h the high one, a the anvil
  const DRUMS = { 3: 'd.....h.........', 4: 'd..t..h...d.h...', 5: 'd..t..h.a.d.h.t.' };

  class Music {
    constructor(snd) {
      this.snd = snd; this.ctx = snd.ctx;
      this.level = 0; this.drive = 0; this.progress = 0; this.heat = 0; this.idle = 0; this.tier = 0; this.next = 0; this.combo = 0; this.lastHit = -9; this.beat = 0; this.hitGlow = 0;
      this.above = false; this.mode = 'below'; this.prog = 0; this.key = KEY;
      this.on = false; this.t0 = 0; this.i = 0; this.dead = false; this.shep = null;
      this.lead0 = new Map();
      // the instruments: every sample named m_<instrument>_<midi>, by instrument
      this.inst = {};
      for (const k of Object.keys(PA.SAMPLES || {})) {
        const m = /^m_([a-z]+)_(\d+)$/.exec(k);
        if (m) (this.inst[m[1]] || (this.inst[m[1]] = [])).push({ k, m: +m[2] });
      }
      this.build();
      this.timer = root.setInterval ? root.setInterval(() => { try { this.pump(); } catch (err) { this.snd.err = err; } }, 30) : null;
    }

    // ---------------------------------------------------------------- graph
    build() {
      const ctx = this.ctx, s = this.snd;
      // bus: a touch of saturation, a master low-pass that opens as the score builds, then out; sends to a hall and a delay
      this.bus = s.amp(1);
      const sh = ctx.createWaveShaper(), curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(1.3 * x) / Math.tanh(1.3); }
      sh.curve = curve; sh.oversample = '2x';
      this.lp = s.filt('lowpass', 1800, 0.5);
      this.out = s.amp(0);
      const hp = s.filt('highpass', 30, 0.7);
      this.bus.connect(sh); sh.connect(this.lp); this.lp.connect(hp); hp.connect(this.out); this.out.connect(s.master);
      // what ducks under the drums
      this.duck = s.amp(1); this.duck.connect(this.bus);
      // a great dark hall: a long stereo tail of noise, darker as it dies
      const sr = ctx.sampleRate, n = Math.floor(sr * 5.5), ir = ctx.createBuffer(2, n, sr);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c);
        let lp = 0;
        for (let i = 0; i < n; i++) { const t = i / sr, k = 0.45 - 0.4 * Math.min(1, t / 4); lp += (R() * 2 - 1 - lp) * k; d[i] = lp * Math.exp(-t * 1.1) * Math.min(1, t / 0.03) * 0.5; }
      }
      const conv = ctx.createConvolver(); conv.buffer = ir;
      this.rev = s.amp(1); const rhp = s.filt('highpass', 140, 0), rg = s.amp(0.48);
      this.rev.connect(rhp); rhp.connect(conv); conv.connect(rg); rg.connect(this.lp);
      // a delay thrown from side to side, a dotted eighth each way, darkening
      this.dly = s.amp(1);
      const dL = ctx.createDelay(2), dR = ctx.createDelay(2), fb = s.amp(0.4), dlp = s.filt('lowpass', 2200, 0), dhp = s.filt('highpass', 350, 0);
      dL.delayTime.value = STEP * 3; dR.delayTime.value = STEP * 3;
      const pL = ctx.createStereoPanner ? ctx.createStereoPanner() : s.amp(1), pR = ctx.createStereoPanner ? ctx.createStereoPanner() : s.amp(1);
      if (pL.pan) { pL.pan.value = -0.8; pR.pan.value = 0.8; }
      this.dly.connect(dhp); dhp.connect(dL); dL.connect(pL); dL.connect(dR); dR.connect(pR); dR.connect(dlp); dlp.connect(fb); fb.connect(dL);
      const dg = s.amp(0.4); pL.connect(dg); pR.connect(dg); dg.connect(this.bus);
      // the sections, each a gain of its own: bed (basses, cellos, choir, trembling violins) and brass duck under the drums
      const L = (this.L = {});
      for (const k of ['bed', 'keys', 'ost', 'lead', 'brass', 'drums', 'fx']) { L[k] = s.amp(0); L[k].connect(k === 'bed' || k === 'brass' ? this.duck : this.bus); }
      this.noise = s.white;
    }
    send(node, layer, rv, dl, pan) {
      const s = this.snd;
      let n = node;
      if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); node.connect(p); n = p; }
      n.connect(this.L[layer]);
      if (rv > 0) { const g = s.amp(rv); n.connect(g); g.connect(this.rev); }
      if (dl > 0) { const g = s.amp(dl); n.connect(g); g.connect(this.dly); }
    }
    ducked(t, depth, back) {
      const d = this.duck.gain; d.cancelScheduledValues(t); d.setValueAtTime(d.value, t); d.linearRampToValueAtTime(depth, t + 0.01); d.setTargetAtTime(1, t + 0.04, back);
    }

    // ---------------------------------------------------------------- playing a recording
    // where the sound starts in a decoded buffer (an mp3 may carry a little silence ahead of it)
    lead(b) {
      let x = this.lead0.get(b);
      if (x === undefined) {
        const d = b.getChannelData(0), n = Math.min(d.length, Math.floor(b.sampleRate * 0.1));
        let i = 0;
        while (i < n && Math.abs(d[i]) < 1e-4) i++;
        x = i < n ? i / b.sampleRate : 0;
        this.lead0.set(b, x);
      }
      return x;
    }
    // a note on an instrument, from its nearest sample. o: a attack, dur held for, r release, lp/hp filter, pan, rv, dl,
    // layer, det (cents)
    play(inst, m, t, v, o) {
      o = o || {};
      const S = this.inst[inst];
      if (!S || !this.snd.buf) return null;
      let best = null;
      for (const q of S) if (this.snd.buf[q.k] && (!best || Math.abs(q.m - m) < Math.abs(best.m - m))) best = q;
      if (!best) return null;
      const ctx = this.ctx, s = this.snd, b = this.snd.buf[best.k], src = ctx.createBufferSource(), g = s.amp(0);
      const rate = Math.pow(2, (m - best.m + (o.det || 0) / 100) / 12);
      src.buffer = b; src.playbackRate.value = rate;
      let n = src;
      if (o.lp) { const f = s.filt('lowpass', o.lp, o.q || 0.7); n.connect(f); n = f; }
      if (o.hp) { const f = s.filt('highpass', o.hp, 0.7); n.connect(f); n = f; }
      n.connect(g);
      const a = o.a || 0.004, len = (b.duration - this.lead(b)) / rate;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a);
      let end = t + len;
      if (o.dur) { const r = o.r || 0.4, h = Math.max(t + a, t + o.dur); g.gain.setValueAtTime(v, h); g.gain.setTargetAtTime(0, h, r / 3); end = Math.min(end, h + r * 2); }
      src.start(t, this.lead(b)); src.stop(end + 0.05);
      this.send(g, o.layer || 'fx', o.rv === undefined ? 0.3 : o.rv, o.dl || 0, o.pan);
      return g;
    }
    // a recording that is not an instrument (m_<name>)
    fx(k, t, v, o) {
      o = o || {};
      const b = this.snd.buf && this.snd.buf['m_' + k];
      if (!b) return null;
      const src = this.ctx.createBufferSource(), g = this.snd.amp(v);
      src.buffer = b; src.playbackRate.value = o.rate || 1;
      let n = src;
      if (o.lp) { const f = this.snd.filt('lowpass', o.lp, 0.7); n.connect(f); n = f; }
      n.connect(g); src.start(t, this.lead(b) + (o.off || 0));
      this.send(g, o.layer || 'fx', o.rv === undefined ? 0.3 : o.rv, o.dl || 0, o.pan);
      return src;
    }

    // ---------------------------------------------------------------- the parts
    // a clock ticking: a click and a tiny ping, left and right
    clock(t, v, pan) {
      const s = this.snd, n = this.ctx.createBufferSource(), f = s.filt('highpass', 5000, 0.7), g = s.amp(0);
      n.buffer = this.noise; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.02);
      n.connect(f); f.connect(g); n.start(t, rr(0, 2)); n.stop(t + 0.04);
      const o = s.osc('sine', pan > 0 ? 3300 : 2800), og = s.amp(0);
      og.gain.setValueAtTime(v * 0.3, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      o.connect(og); o.start(t); o.stop(t + 0.05);
      this.send(g, 'drums', 0.15, 0.1, pan); this.send(og, 'drums', 0.2, 0.15, pan);
    }
    // the rising tone: a loop that climbs an octave every four bars and never arrives
    shepard(on, t) {
      const want = on ? 1 : 0;
      if (on && !this.shep) {
        const b = this.snd.buf && this.snd.buf.m_shepard;
        if (!b) return;
        const src = this.ctx.createBufferSource(), g = this.snd.amp(0), x = this.lead(b);
        src.buffer = b; src.loop = true; src.loopStart = x; src.loopEnd = x + BAR * 4;
        src.connect(g); src.start(t, x + ((t - this.t0) % (BAR * 4)));
        this.send(g, 'fx', 0.4, 0.1);
        this.shep = { src, g };
      }
      if (!this.shep) return;
      const v = want * lerp(0.1, 0.22, smoothstep(3, 5, this.tier));
      this.shep.g.gain.setTargetAtTime(v, t, on ? BAR * 0.6 : BAR * 0.4);
      if (!on) { const sh = this.shep; this.shep = null; sh.src.stop(t + BAR * 3); }
    }

    // a timpano on the bass (the low drum is tuned to G1, the high to C2), and the braam on it (C2), each from the nearer
    timp(m, t, v) { const lo = m < 34; this.fx(lo ? 'tlo' : 'thi', t, v, { layer: 'drums', rv: 0.35, rate: Math.pow(2, (m - (lo ? 31 : 36)) / 12) }); }
    braam(m, t, v) { const x = ((((m - 36) % 12) + 18) % 12) - 6; this.fx('braam', t, v, { rv: 0.4, rate: Math.pow(2, x / 12) }); }

    // ---------------------------------------------------------------- the clock
    chord(i) {
      const P = PROGS[this.mode], p = P[this.prog % P.length], c = p[Math.floor((i % 128) / 32)];
      return { b: c.b, bass: KEY - 12 + c.b, notes: c.v.map((x) => KEY + x) };
    }

    step(i, t) {
      const T = this.tier, bar = Math.floor(i / 16), s16 = i % 16, s128 = i % 128, ch = this.chord(i), above = this.above;
      const head = s128 % 32 === 0; // a chord's first sixteenth
      if (s16 === 0) this.barTop(bar, t, ch);
      // ---- the bed: the bass bowed on each chord; the choir; the cellos from tier 1; the violins trembling from 3
      if (head) {
        const d = BAR * 2;
        this.play('cb', ch.bass + (ch.bass > 40 ? -12 : 0), t, 0.5, { a: 1.2, dur: d - 0.6, r: 1.5, lp: 900, layer: 'bed', rv: 0.35 });
        const top = ch.notes.slice(1).map((m) => m + 12);
        for (const [j, m] of top.entries()) this.play('ch', m, t + j * 0.08, lerp(0.16, 0.3, smoothstep(2, 5, T)) / top.length * 2.2, { a: 1.8, dur: d - 0.8, r: 2, lp: T >= 4 ? 5000 : 2400, layer: 'bed', rv: 0.8, pan: (j - 1) * 0.5 });
        if (T >= 1) for (const [j, m] of ch.notes.entries()) this.play('vc', m, t, 0.22 + 0.05 * T, { a: T >= 3 ? 0.4 : 1.4, dur: d - 0.4, r: 1.2, layer: 'bed', rv: 0.5, pan: (j - 1.5) * 0.35, det: rr(-5, 5) });
        if (T >= 4) for (const [j, m] of ch.notes.slice(1).entries()) this.play('hn', m + 12 * (m < 53 ? 1 : 0), t + 0.02 * j, 0.28 + 0.08 * (T - 4), { a: 0.9, dur: d - 0.5, r: 1, lp: 2400 + 1600 * (T - 4), layer: 'brass', rv: 0.55, pan: (j - 1) * 0.4 });
      }
      // the violins trembling high, on the chord's fifth and its top, swelling through each bar
      if (T >= 3 && s16 === 0) for (const [j, m] of [ch.notes[2] + 12, ch.notes[3] + 12].entries()) this.play('tr', m + (T >= 5 ? 12 : 0), t, 0.18 + 0.04 * (T - 3), { a: BAR * 0.8, dur: BAR * 0.9, r: 0.3, hp: 600, layer: 'bed', rv: 0.6, pan: j ? 0.55 : -0.55 });
      // standing still, the violins only shimmer: a harmonic held high, now and then
      if (T < 3 && bar % 4 === 2 && s16 === 0) this.play('tr', ch.notes[2] + 24, t, 0.06, { a: 1.5, dur: BAR * 1.3, r: 1.5, hp: 1800, layer: 'bed', rv: 0.9, pan: rr(-0.6, 0.6) });
      // ---- the piano: the figure in quarters while it is quiet, every other bar; in eighths once the ostinato is in
      const pianoOn = T >= 1 || bar % 2 === 0;
      if (pianoOn && s16 % 2 === 0 && (T >= 2 || s16 % 4 === 0) && T < 5) {
        const tones = ch.notes.map((m) => m + 24).sort((a, b) => a - b), f = FIG[(s16 / 2) % 8], m = tones[f];
        const v = (s16 % 8 === 0 ? 0.5 : 0.36) * (T >= 3 ? 0.7 : 1);
        this.play('pn', m, t + rr(0, 0.012), v, { dur: STEP * 6, r: 1.6, lp: 3800, det: rr(-9, 9), layer: 'keys', rv: 0.7, dl: 0.35, pan: (f - 1.5) * 0.3 });
      }
      // ---- the heartbeat: a muffled drum and the piano's lowest C, lub-dub, from tier 1 until the drums come in
      if (T >= 1 && T < 3 && (s16 === 0 || s16 === 3 || (T >= 2 && (s16 === 8 || s16 === 11)))) {
        const lub = s16 % 8 === 0;
        this.fx('bdm', t, lub ? 0.6 : 0.4, { layer: 'drums', rv: 0.15, lp: 900 });
        if (lub) this.play('pn', ch.bass, t, 0.22, { dur: STEP * 4, r: 0.8, lp: 600, layer: 'keys', rv: 0.25 });
        this.ducked(t, 0.75, 0.15);
      }
      // ---- the ostinato: cellos spiccato on the bass, 3+3+2
      if (T >= 2) {
        const pat = OST[Math.min(5, T)], c = pat[s16];
        if (c !== '.') {
          const r = ch.bass + 12 * (ch.bass < 36 ? 1 : 0), m = r + (c === 'o' ? 12 : c === '5' ? 7 : 0), acc = c === 'X';
          const v = (acc ? 0.55 : 0.34) * (0.85 + lerp(0.1, 0.45, this.progress || 0) * this.drive);
          this.play('sp', m, t, v, { lp: lerp(1600, 7000, smoothstep(2, 5, T)) * (acc ? 1.3 : 1), layer: 'ost', rv: 0.25, pan: rr(-0.15, 0.15), det: rr(-6, 6) });
          if (T >= 5 && acc) this.play('sp', m + 12, t, v * 0.6, { lp: 7000, layer: 'ost', rv: 0.25, pan: 0.3 });
        }
      }
      // ---- the drums
      if (T >= 3) {
        const c = DRUMS[Math.min(5, T)][s16];
        if (c === 'd') { this.fx('bd', t, s16 === 0 ? 0.95 : 0.7, { layer: 'drums', rv: 0.3 }); this.ducked(t, 0.5, 0.18); }
        if (c === 't') this.timp(ch.bass, t, 0.65);
        if (c === 'h') this.fx('thi', t, 0.6, { layer: 'drums', rv: 0.35 });
        if (c === 'a' || (T >= 4 && s16 === 8) || (T >= 5 && (s16 === 4 || s16 === 12))) this.fx('anvil', t, T >= 5 ? 0.32 : 0.24, { layer: 'drums', rv: 0.55, pan: rr(-0.25, 0.25) });
        // a roll of drums into the next phrase
        if (T >= 4 && bar % 8 === 7 && s16 >= 8 && s16 % 2 === 0) this.fx(s16 % 4 ? 'thi' : 'tlo', t, 0.3 + 0.05 * (s16 - 8), { layer: 'drums', rv: 0.3 });
      }
      // ---- the clock
      // (clock, not tick: tick is the score's own turn each frame, and calling it here ran the score inside itself
      // without end from the fourth tier on)
      if (T >= 3 && (T >= 4 || s16 % 2 === 0)) this.clock(t, s16 % 4 === 0 ? 0.1 : 0.05, s16 % 4 < 2 ? -0.4 : 0.4);
      // ---- the lament, on the solo violin
      if (T >= 2) {
        const M = MEL[this.mode], mel = M[this.prog % M.length], note = mel.find((q) => q[0] === s128);
        if (note) {
          const m = KEY + 24 + note[2], o = { a: 0.12, dur: note[1] * STEP - 0.05, r: 0.6, layer: 'lead', rv: 0.75, dl: 0.2, pan: -0.1 };
          this.play('vl', m, t, lerp(0.5, 0.9, smoothstep(2, 4, T)), o);
          // (at the top, the violins take it an octave down with the soloist)
          if (T >= 5 || (T >= 4 && above)) this.play('vc', m - 12, t, 0.18, Object.assign({}, o, { pan: 0.2 }));
        }
      }
    }
    // what happens at the top of a bar: perhaps a new progression; the tier moving; a bell; the braam
    barTop(bar, t, ch) {
      if (bar % 8 === 0) {
        const n = PROGS[this.mode].length;
        // (the long view comes more often the hotter it is)
        this.prog = this.mode === 'below' && this.tier >= 3 && R() < 0.4 ? 3 : R() < 0.5 ? this.prog % n : Math.floor(R() * n);
      }
      // the tier steps up only every other bar, announced through the bar before; it steps down at any bar
      const T = this.tier;
      let want = 0;
      for (let k = 1; k < TIER.length; k++) if (this.heat >= TIER[k] || (k <= T && this.heat >= TIER[k] - HYST)) want = k;
      if (this.next > T && bar % 2 === 0) { this.setTier(this.next, t, ch); }
      else if (want < T) { this.next = want; this.setTier(want, t, ch); }
      else if (want > T && bar % 2 === 1 && this.next === T) {
        this.next = T + 1;
        if (this.next >= 2) this.fx('rise', t, 0.25 + 0.06 * this.next, { rv: 0.4 });
        else this.fx('roll', t, 0.3, { rv: 0.6, off: 0.2 });
      }
      // a bell somewhere out in the fog
      if (this.tier < 3 && bar % 4 === 1 && R() < 0.6) this.fx(R() < 0.5 ? 'bell1' : 'bell2', t + STEP * Math.floor(rr(0, 8)), 0.16, { rv: 0.9, dl: 0.3, pan: rr(-0.8, 0.8), rate: Math.pow(2, Math.floor(rr(0, 3)) * 7 / 12) * (R() < 0.5 ? 0.5 : 1) });
      // a gong at the head of each phrase once the drums are in, and at the top the braam on each four bars
      if (this.tier >= 4 && bar % 8 === 0) this.fx('gong', t, 0.3, { rv: 0.6, lp: 3000 });
      if (this.tier >= 5 && bar % 4 === 0) this.braam(ch.bass, t, 0.42);
    }
    setTier(k, t, ch) {
      const up = k > this.tier;
      this.tier = this.next = k;
      if (up) {
        if (k >= 4) this.fx('impact', t, 0.4 + 0.05 * (k - 4), { rv: 0.5 });
        else if (k === 3) { this.fx('bd', t, 0.9, { layer: 'fx', rv: 0.5 }); this.fx('tlo', t, 0.7, { rv: 0.5 }); }
        else if (k === 2) this.fx('thi', t, 0.5, { rv: 0.6 });
        else this.fx('gong', t, 0.12, { rv: 0.8, lp: 1500 });
        if (k === 5) this.braam(ch.bass, t, 0.36);
      }
      this.shepard(k >= 3, t);
      this.mix(t);
    }
    // each section's level for the tier
    mix(t) {
      const T = this.tier, L = this.L, set = (k, v, tc) => L[k].gain.setTargetAtTime(v, t, tc || 0.3);
      set('bed', lerp(1, 0.8, T / 5)); set('keys', T >= 4 ? 0.6 : 1); set('ost', T >= 2 ? 1 : 0, T >= 2 ? 0.05 : 0.8);
      set('lead', T >= 2 ? 1 : 0, 0.8); set('brass', T >= 4 ? 1 : 0, 0.5); set('drums', 1); set('fx', 1);
      this.lp.frequency.setTargetAtTime([1800, 2600, 4200, 7000, 11000, 16000][T] * (this.above ? 1.3 : 1), t, 1.2);
    }

    // ---------------------------------------------------------------- per frame
    // s: { drive (0..1: how hard the climber is going up and on), progress (0 at the start, 1 at the summit), above, dead }
    warm(dt, s) {
      // the heat: it rises while the climber keeps going (climbing counts), faster the harder; it holds a moment when
      // they stop, then cools
      const d = clamp(+s.drive || 0, 0, 1), go = smoothstep(0.005, 0.06, d), p = (this.progress = clamp(+s.progress || 0, 0, 1));
      const top = cap(p), gain = lerp(GAIN[0], GAIN[1], p);
      this.drive += (d - this.drive) * (1 - Math.exp(-dt / 0.8));
      if (go > 0.3) { this.idle = 0; if (this.heat < top) this.heat = Math.min(top, this.heat + dt * go * (0.75 + 0.5 * d) * gain / RAMP); }
      else { this.idle += dt; if (this.idle > GRACE) this.heat -= dt / COOL; }
      // (back down the hill, a heat over what is allowed here eases down to it)
      if (this.heat > top) this.heat = Math.max(top, this.heat - dt / COOL);
      this.heat = clamp(this.heat, 0, 1);
      this.level = clamp((this.tier + smoothstep(TIER[this.tier], TIER[Math.min(5, this.tier + 1)] || 1, this.heat)) / 5, 0, 1);
    }
    tick(t, dt, s) {
      const ctx = this.ctx;
      if (s.dead) { if (!this.dead) this.die(); return; }
      if (this.dead) { this.dead = false; this.on = false; }
      this.warm(dt, s);
      if (ctx.currentTime - this.lastHit > BAR * 2) this.combo = 0;
      // through the cloud: a riser, an impact and a braam, the open chords from the next bar
      if (!!s.above !== this.above) {
        this.above = !!s.above;
        if (this.on && this.above) {
          const tb = this.nextBar();
          this.fx('rise', Math.max(ctx.currentTime, tb - BAR), 0.5, { rv: 0.4 });
          this.fx('impact', tb, 0.6, { rv: 0.5 });
          this.fx('braam', tb, 0.5, { rv: 0.5, rate: Math.pow(2, -4 / 12) });
        }
      }
      if (!this.on) {
        this.on = true; this.t0 = ctx.currentTime + 0.1; this.i = 0; this.heat = 0; this.tier = this.next = 0; this.idle = 0;
        if (this.shep) { this.shep.src.stop(); this.shep = null; }
        this.mix(ctx.currentTime);
        this.out.gain.setTargetAtTime(0.55, ctx.currentTime, 1.5);
      }
      this.pump();
      // the beat, for whatever wants to pulse with it: 1 on each beat, dying away
      const ph = ((ctx.currentTime - this.t0) / (STEP * 4)) % 1;
      this.beat = Math.exp(-ph * 6);
      this.hitGlow *= Math.exp(-dt / 0.25);
    }
    // lay down what plays in the next little while (a sixteenth come due a moment ago still plays, now)
    pump() {
      if (!this.on || this.dead) return;
      if (this.pumping) return;
      this.pumping = true;
      const T = this.ctx.currentTime;
      try {
        while (this.t0 + this.i * STEP < T + AHEAD) {
          // (counted before it is played: a step that throws is passed over, not come back to every frame)
          const i = this.i++, ts = this.t0 + i * STEP;
          if (ts > T - 0.1) {
            // (the key turns only at a phrase)
            if (i % 16 === 0) this.mode = this.above ? 'above' : 'below';
            this.step(i, Math.max(ts, T + 0.005));
          }
        }
      } finally { this.pumping = false; }
    }
    nextBar() { const T = this.ctx.currentTime, n = Math.ceil((T - this.t0) / BAR + 1e-6); return this.t0 + n * BAR; }

    // a move: on the beat (within a hair of an eighth), a hit and the piano up the chord, and the streak goes on; off it,
    // a quiet note on the next sixteenth
    event(e) {
      if (!this.on || this.dead || !e || !MOVES[e.type]) return;
      if (e.type === 'grab' && e.quiet) return;
      const T = this.ctx.currentTime, q = STEP * 2, ph = (T - this.t0) % q, err = Math.min(ph, q - ph), ch = this.chord(Math.floor((T - this.t0) / STEP));
      const tones = ch.notes.map((m) => m + 24).sort((a, b) => a - b);
      if (err < 0.085) {
        this.combo++; this.lastHit = T; this.hitGlow = 1;
        this.heat = Math.min(Math.max(this.heat, cap(this.progress)), this.heat + 0.008 * MOVES[e.type]);
        const t = T + 0.005;
        this.fx('bd', t, 0.35 + 0.05 * Math.min(this.combo, 6), { layer: 'fx', rv: 0.35 });
        this.play('sp', ch.bass + 12, t, 0.5, { lp: 5000, rv: 0.3 });
        for (let k = 0; k < Math.min(this.combo, 4); k++) this.play('pn', tones[k % 4] + 12 * Math.floor(k / 4), t + k * STEP, 0.16, { dur: STEP * 4, r: 1.2, det: rr(-8, 8), rv: 0.7, dl: 0.3, pan: rr(-0.6, 0.6) });
        if (this.combo % 4 === 0) { if (this.tier >= 3) this.braam(ch.bass, t, 0.4); else this.fx('gong', t, 0.2, { rv: 0.5 }); }
      } else {
        this.combo = Math.max(0, this.combo - 1);
        const tn = this.t0 + Math.ceil((T - this.t0) / STEP) * STEP;
        this.play('pn', tones[Math.floor(R() * 4)] + 12, tn, 0.1, { dur: STEP * 3, r: 1, det: rr(-8, 8), rv: 0.7, dl: 0.3, pan: rr(-0.5, 0.5) });
      }
    }

    // death: the music falls away
    die() {
      this.dead = true; this.combo = 0; this.heat = 0;
      const T = this.ctx.currentTime;
      if (this.shep) { this.shep.g.gain.setTargetAtTime(0, T, 0.3); this.shep.src.stop(T + 2); this.shep = null; }
      this.lp.frequency.cancelScheduledValues(T); this.lp.frequency.setValueAtTime(this.lp.frequency.value, T); this.lp.frequency.exponentialRampToValueAtTime(120, T + 1.1);
      this.out.gain.cancelScheduledValues(T); this.out.gain.setValueAtTime(this.out.gain.value, T); this.out.gain.linearRampToValueAtTime(0, T + 1.3);
    }
    // the fire lit: one last chord, C major, held by everyone
    finale() {
      const T = this.ctx.currentTime + 0.05, k = KEY;
      this.dead = true;
      if (this.shep) { this.shep.g.gain.setTargetAtTime(0, T, 0.2); this.shep.src.stop(T + 2); this.shep = null; }
      for (const l in this.L) this.L[l].gain.setTargetAtTime(l === 'drums' || l === 'ost' ? 0 : 1, T, 0.3);
      this.lp.frequency.setTargetAtTime(14000, T, 0.5);
      this.fx('impact', T, 0.6, { rv: 0.6 });
      this.fx('gong', T, 0.35, { rv: 0.8 });
      this.play('cb', k - 12, T, 0.6, { a: 0.3, dur: 6, r: 2, layer: 'bed', rv: 0.4 });
      for (const [j, m] of [k, k + 7, k + 12, k + 16].entries()) this.play('vc', m, T, 0.3, { a: 0.4, dur: 6, r: 2, layer: 'bed', rv: 0.6, pan: (j - 1.5) * 0.4 });
      for (const [j, m] of [k + 7, k + 12, k + 16].entries()) this.play('hn', m + 12, T + 0.05, 0.3, { a: 0.6, dur: 5.5, r: 2, layer: 'brass', rv: 0.6, pan: (j - 1) * 0.5 });
      for (const [j, m] of [k + 19, k + 24, k + 28].entries()) this.play('ch', m, T + 0.1, 0.25, { a: 1, dur: 5, r: 2.5, layer: 'bed', rv: 0.9, pan: (j - 1) * 0.5 });
      this.play('vl', k + 28, T + 0.3, 0.35, { a: 0.6, dur: 4.5, r: 2, layer: 'lead', rv: 0.8 });
      [0, 7, 12, 16, 19, 24].forEach((x, j) => this.play('pn', k + 24 + x, T + j * STEP * 2, 0.2, { dur: 2, r: 2, rv: 0.8, dl: 0.3, pan: j % 2 ? 0.5 : -0.5 }));
      this.out.gain.setTargetAtTime(0, T + 6.5, 1.5);
    }
  }

  PA.Music = Music;
  Music.BPM = BPM; Music.STEP = STEP; Music.TIER = TIER;
})(typeof globalThis !== 'undefined' ? globalThis : this);
