// music.js — the score. It plays itself all the time, and how much of it plays is how hard the climber is driving up
// and on: standing about, only a held chord in the mist; walking up, a pulse under it; running, leaping, climbing fast,
// drums and a bass that rolls, an arpeggio thrown back and forth across the air, at the top of it a tune. Below the
// cloud it is in a minor key and muffled; through the cloud it breaks into the relative major. A move made on the beat
// (a jump, a catch, a wallrun, a grab) is answered with a stab of the chord, and a run of them builds a streak that
// opens the music further; a move off the beat still sounds, put on the next sixteenth.
//
// One clock, looked ahead of: every sixteenth is laid down on the audio clock a little before it plays, so the beat
// holds however the frames fall. Everything is made here from oscillators and noise, but for a few recordings carried
// in the page (PA.SAMPLES, decoded by audio.js): a taiko, a riser, an impact.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const R = Math.random, rr = (a, b) => a + (b - a) * R();
  const BPM = 112, STEP = 60 / BPM / 4, BAR = STEP * 16, AHEAD = 0.25;
  // the moves that can land on the beat
  const MOVES = { jump: 1, wallrunStart: 1, wallJump: 1, mantle: 0.7, grab: 0.6, kick: 1, dyno: 1.2, vault: 0.8 };
  // chords: semitones over the key's root, the bass note first. Below: i VI III VII and i iv VI v; above: I V vi IV
  // and IV I V vi (in the relative major)
  const PROGS = {
    below: [[[0, 3, 7, 10], [8, 12, 15, 19], [3, 7, 10, 14], [10, 14, 17, 21]], [[0, 3, 7, 14], [5, 8, 12, 15], [8, 12, 15, 19], [7, 10, 14, 17]]],
    above: [[[0, 4, 7, 11], [7, 11, 14, 18], [9, 12, 16, 19], [5, 9, 12, 16]], [[5, 9, 12, 16], [0, 4, 7, 14], [7, 11, 14, 17], [9, 12, 16, 21]]],
  };
  // the scale the tune and arpeggio walk (semitones over the key)
  const SCALE = { below: [0, 2, 3, 5, 7, 8, 10], above: [0, 2, 4, 5, 7, 9, 11] };
  // drum patterns by sixteenth: [kick, snare, hat, open hat, shaker accent]
  const KICK = ['x...x...x...x...', 'x.....x...x.....', 'x...x...x...x.x.'];
  const SNARE = ['....x.......x...', '........x.......', '....x.......x..x'];
  const HAT = '..x...x...x...x.', HAT16 = 'xxxxxxxxxxxxxxxx';
  const BASS = ['x...............', 'x.......x.......', 'x..x..x.x..x..x.', '..x...x...x...x.'];

  class Music {
    constructor(snd) {
      this.snd = snd; this.ctx = snd.ctx;
      this.level = 0; this.drive = 0; this.bonus = 0; this.combo = 0; this.lastHit = -9; this.beat = 0; this.hitGlow = 0;
      this.above = false; this.mode = 'below'; this.prog = 0; this.key = 45;
      this.on = false; this.t0 = 0; this.i = 0; this.dead = false; this.peak = 0; this.motif = null;
      this.build();
      // (laid down from a timer of its own as well as each frame, so a slow frame does not leave a gap in the beat)
      this.timer = root.setInterval ? root.setInterval(() => { try { this.pump(); } catch (err) { this.snd.err = err; } }, 30) : null;
    }

    // ---------------------------------------------------------------- graph
    build() {
      const ctx = this.ctx, s = this.snd;
      // bus: soft saturation, a master low-pass that opens with the drive, then out; with sends to a hall and a delay
      this.bus = s.amp(1);
      const sh = ctx.createWaveShaper(), curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(1.6 * x) / Math.tanh(1.6); }
      sh.curve = curve; sh.oversample = '2x';
      this.lp = s.filt('lowpass', 1200, 0.5);
      this.out = s.amp(0);
      this.bus.connect(sh); sh.connect(this.lp); this.lp.connect(this.out); this.out.connect(s.master);
      // the parts that duck under the kick
      this.duck = s.amp(1); this.duck.connect(this.bus);
      // a hall: a stereo tail of noise dying away, darker as it goes
      const sr = ctx.sampleRate, n = Math.floor(sr * 3.2), ir = ctx.createBuffer(2, n, sr);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c);
        let lp = 0;
        for (let i = 0; i < n; i++) { const t = i / sr, k = 0.55 - 0.45 * Math.min(1, t / 2.5); lp += (R() * 2 - 1 - lp) * k; d[i] = lp * Math.exp(-t * 2.1) * Math.min(1, t / 0.02) * 0.5; }
      }
      const conv = ctx.createConvolver(); conv.buffer = ir;
      this.rev = s.amp(1); const rhp = s.filt('highpass', 220, 0), rg = s.amp(0.55);
      this.rev.connect(rhp); rhp.connect(conv); conv.connect(rg); rg.connect(this.lp);
      // a delay thrown back and forth, a dotted eighth each way, darkening
      this.dly = s.amp(1);
      const dL = ctx.createDelay(2), dR = ctx.createDelay(2), fb = s.amp(0.42), dlp = s.filt('lowpass', 2600, 0), dhp = s.filt('highpass', 300, 0);
      dL.delayTime.value = STEP * 3; dR.delayTime.value = STEP * 3;
      const pL = ctx.createStereoPanner ? ctx.createStereoPanner() : s.amp(1), pR = ctx.createStereoPanner ? ctx.createStereoPanner() : s.amp(1);
      if (pL.pan) { pL.pan.value = -0.85; pR.pan.value = 0.85; }
      this.dly.connect(dhp); dhp.connect(dL); dL.connect(pL); dL.connect(dR); dR.connect(pR); dR.connect(dlp); dlp.connect(fb); fb.connect(dL);
      const dg = s.amp(0.5); pL.connect(dg); pR.connect(dg); dg.connect(this.bus);
      this.dfb = fb;
      // the layers, each a gain the drive turns up
      const L = (this.L = {});
      for (const k of ['pad', 'bass', 'drums', 'perc', 'arp', 'lead', 'fx']) { L[k] = s.amp(0); L[k].connect(k === 'pad' || k === 'bass' || k === 'arp' ? this.duck : this.bus); }
      this.noise = s.white;
    }
    // send a node to the layer, the hall and the delay
    send(node, layer, rv, dl, pan) {
      const s = this.snd;
      let n = node;
      if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); node.connect(p); n = p; }
      n.connect(this.L[layer]);
      if (rv > 0) { const g = s.amp(rv); n.connect(g); g.connect(this.rev); }
      if (dl > 0) { const g = s.amp(dl); n.connect(g); g.connect(this.dly); }
    }

    // ---------------------------------------------------------------- instruments (t: when, on the audio clock)
    env(p, t, a, v, hold, rel) {
      p.setValueAtTime(0, t); p.linearRampToValueAtTime(v, t + a);
      if (hold > 0) p.setValueAtTime(v, t + a + hold);
      p.setTargetAtTime(0, t + a + Math.max(0, hold), rel / 3);
    }
    // a pad chord: three detuned saws a voice, through a slowly opening filter
    pad(notes, t, dur, v) {
      const s = this.snd, lp = s.filt('lowpass', lerp(500, 2600, this.level) * (this.above ? 1.4 : 1), 0.7), g = s.amp(0);
      lp.frequency.setValueAtTime(lp.frequency.value * 0.6, t); lp.frequency.linearRampToValueAtTime(lp.frequency.value, t + dur * 0.5);
      for (const m of notes) for (const det of [-11, 0, 9]) {
        const o = s.osc('sawtooth', mtof(m)); o.detune.value = det + rr(-3, 3);
        const og = s.amp(0.05); o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 2);
      }
      lp.connect(g); this.env(g.gain, t, Math.min(0.9, dur * 0.3), v, dur - 0.9, 1.6);
      this.send(g, 'pad', 0.6, 0.05);
    }
    // the bass: a sine and a square an octave apart, the square filtered, plucked by an envelope on the filter
    bass(m, t, dur, v) {
      const s = this.snd, f = mtof(m), o = s.osc('sine', f), q = s.osc('square', f * 2), lp = s.filt('lowpass', 300, 4), g = s.amp(0), qg = s.amp(0.22);
      lp.frequency.setValueAtTime(lerp(500, 1800, this.level), t); lp.frequency.setTargetAtTime(220, t + 0.01, 0.06 + 0.1 * dur);
      o.connect(g); q.connect(qg); qg.connect(lp); lp.connect(g);
      this.env(g.gain, t, 0.006, v, dur * 0.6, 0.08);
      o.start(t); q.start(t); o.stop(t + dur + 0.4); q.stop(t + dur + 0.4);
      this.send(g, 'bass', 0, 0);
    }
    kick(t, v) {
      const s = this.snd, o = s.osc('sine', 150), g = s.amp(0), c = s.osc('triangle', 2400), cg = s.amp(0);
      o.frequency.setValueAtTime(155, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      cg.gain.setValueAtTime(v * 0.3, t); cg.gain.exponentialRampToValueAtTime(0.001, t + 0.012);
      o.connect(g); c.connect(cg); cg.connect(g); o.start(t); o.stop(t + 0.45); c.start(t); c.stop(t + 0.02);
      this.send(g, 'drums', 0.05, 0);
      // everything held ducks under it
      const d = this.duck.gain; d.cancelScheduledValues(t); d.setValueAtTime(d.value, t); d.linearRampToValueAtTime(0.35, t + 0.008); d.setTargetAtTime(1, t + 0.03, 0.09);
    }
    hit(t, buf, band, q, v, d, pan, rv, layer) {
      const s = this.snd, n = this.ctx.createBufferSource(), f = s.filt(band[0], band[1], q), g = s.amp(0);
      n.buffer = this.noise; n.playbackRate.value = rr(0.9, 1.1);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      n.connect(f); f.connect(g); n.start(t, rr(0, 2)); n.stop(t + d + 0.05);
      this.send(g, layer || 'drums', rv, 0, pan);
      return g;
    }
    snare(t, v) {
      this.hit(t, 0, ['bandpass', 1900], 0.8, v, 0.2, 0, 0.35);
      const s = this.snd, o = s.osc('triangle', 190), g = s.amp(0);
      o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
      g.gain.setValueAtTime(v * 0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      o.connect(g); o.start(t); o.stop(t + 0.14); this.send(g, 'drums', 0.2, 0);
    }
    clap(t, v) { for (let k = 0; k < 3; k++) this.hit(t + k * 0.011, 0, ['bandpass', 1300], 1.4, v * (k === 2 ? 1 : 0.6), k === 2 ? 0.22 : 0.02, 0, 0.5); }
    hat(t, v, open, pan) { this.hit(t, 0, ['highpass', 7500], 0.7, v, open ? 0.32 : 0.045, pan || 0.15, 0.08, 'perc'); }
    shaker(t, v) { this.hit(t, 0, ['bandpass', 5200], 2, v, 0.07, -0.3, 0.05, 'perc'); }
    tom(t, m, v) {
      const s = this.snd, o = s.osc('sine', mtof(m)), g = s.amp(0);
      o.frequency.setValueAtTime(mtof(m) * 1.5, t); o.frequency.exponentialRampToValueAtTime(mtof(m), t + 0.05);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      o.connect(g); o.start(t); o.stop(t + 0.4); this.send(g, 'perc', 0.3, 0, rr(-0.5, 0.5));
    }
    // an FM pluck: a sine bent by another at a ratio, the bend dying faster than the note
    pluck(m, t, v, ratio, layer, pan, bright) {
      const s = this.snd, f = mtof(m), c = s.osc('sine', f), mo = s.osc('sine', f * (ratio || 2)), mg = s.amp(0), g = s.amp(0);
      mg.gain.setValueAtTime(f * (bright || 2.2), t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.25);
      mo.connect(mg); mg.connect(c.frequency); c.connect(g);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
      c.start(t); mo.start(t); c.stop(t + 0.75); mo.stop(t + 0.75);
      this.send(g, layer || 'arp', 0.3, 0.45, pan);
    }
    // the tune: two saws a few cents apart, gliding, with vibrato coming in late
    lead(m, t, dur, v, from) {
      const s = this.snd, f = mtof(m), lp = s.filt('lowpass', 2400, 2), g = s.amp(0), vib = s.osc('sine', 5.5), vg = s.amp(0);
      vib.connect(vg); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.012, t + Math.min(dur, 0.6));
      for (const det of [-7, 7]) {
        const o = s.osc('sawtooth', from ? mtof(from) : f); o.detune.value = det;
        if (from) o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
        vg.connect(o.frequency); o.connect(lp); o.start(t); o.stop(t + dur + 0.5);
      }
      lp.frequency.setValueAtTime(1200, t); lp.frequency.linearRampToValueAtTime(lerp(2400, 4200, this.level), t + 0.08);
      vib.start(t); vib.stop(t + dur + 0.5);
      lp.connect(g); this.env(g.gain, t, 0.02, v, dur - 0.05, 0.25);
      this.send(g, 'lead', 0.4, 0.3, 0.1);
    }
    // a stab of the chord, brassy: answers a move made on the beat
    stab(notes, t, v) {
      const s = this.snd, lp = s.filt('lowpass', 900, 3), g = s.amp(0);
      lp.frequency.setValueAtTime(4500, t); lp.frequency.exponentialRampToValueAtTime(700, t + 0.25);
      for (const m of notes) for (const det of [-8, 8]) { const o = s.osc('sawtooth', mtof(m)); o.detune.value = det; const og = s.amp(0.07); o.connect(og); og.connect(lp); o.start(t); o.stop(t + 0.6); }
      lp.connect(g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      this.send(g, 'fx', 0.5, 0.35);
    }
    // a white-noise sweep up into the bar
    sweep(t, dur, v) {
      const s = this.snd, n = this.ctx.createBufferSource(), f = s.filt('bandpass', 400, 2), g = s.amp(0);
      n.buffer = this.noise; n.loop = true;
      f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(9000, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur * 0.95); g.gain.linearRampToValueAtTime(0, t + dur);
      n.connect(f); f.connect(g); n.start(t); n.stop(t + dur + 0.05);
      this.send(g, 'fx', 0.4, 0.2, 0);
    }
    // a recording, if it came (else null)
    rec(k, t, v, rate, layer) {
      const b = this.snd.buf && this.snd.buf[k];
      if (!b) return null;
      const n = this.ctx.createBufferSource(), g = this.snd.amp(v);
      n.buffer = b; n.playbackRate.value = rate || 1; n.connect(g); n.start(t);
      this.send(g, layer || 'fx', 0.3, 0);
      return n;
    }

    // ---------------------------------------------------------------- the clock
    // the chord under sixteenth i, as notes; and the key
    chord(i) {
      const P = PROGS[this.mode][this.prog], c = P[Math.floor(i / 16) % 4], k = this.key + (this.mode === 'above' ? 3 : 0);
      return { root: k + c[0], notes: c.map((x) => k + x), k };
    }
    scale(deg, oct) {
      const S = SCALE[this.mode], n = S.length, k = this.key + (this.mode === 'above' ? 3 : 0);
      return k + 12 * (oct + Math.floor(deg / n)) + S[((deg % n) + n) % n];
    }
    // a tune for the next eight bars: a shape of steps drawn once and played with variations
    mkMotif() {
      const r = new PA.RNG((R() * 1e9) | 0), notes = [];
      let deg = r.pick([0, 2, 4]), pos = 0;
      while (pos < 32) {
        const len = r.pick([2, 2, 4, 4, 6, 8]);
        notes.push({ at: pos, len: Math.min(len, 32 - pos), deg, rest: r.chance(0.18) });
        pos += len; deg = clamp(deg + r.pick([-2, -1, -1, 1, 1, 2, 3]), -2, 9);
      }
      return notes;
    }

    step(i, t) {
      const lv = this.level, bar = Math.floor(i / 16), s16 = i % 16, ch = this.chord(i), above = this.above;
      // a new chord: the pad, and on a phrase's first bar perhaps a new progression and tune
      if (s16 === 0) {
        if (bar % 8 === 0) { this.prog = R() < 0.6 ? this.prog : 1 - this.prog; this.motif = this.mkMotif(); if (lv > 0.55) { if (!this.rec('taiko', t, 0.5 * lv, 0.95, 'drums')) this.tom(t, 33, 0.5 * lv); } }
        this.pad(ch.notes.map((m, j) => m + (j === 0 ? 0 : 12)), t, BAR, 0.16 + 0.08 * lv);
        this.peak = lv > 0.82 ? this.peak + 1 : 0;
      }
      // the bass: a held note, then a pulse, then rolling
      const bp = BASS[lv < 0.22 ? 0 : lv < 0.45 ? 1 : lv < 0.75 ? 3 : 2];
      if (bp[s16] === 'x' && this.lv.bass > 0.01) this.bass(ch.root - 12 + (lv > 0.75 && s16 % 8 === 6 ? 12 : 0), t, bp === BASS[0] ? BAR * 0.9 : STEP * 1.6, 0.42);
      // drums: half time, then four on the floor, then with pushes
      if (this.lv.drums > 0.01) {
        const kp = KICK[lv < 0.5 ? 1 : lv < 0.85 ? 0 : 2], sp = SNARE[lv < 0.5 ? 1 : lv < 0.85 ? 0 : 2];
        if (kp[s16] === 'x') this.kick(t, 0.9);
        if (sp[s16] === 'x') { if (lv > 0.62) this.clap(t, 0.32); this.snare(t, 0.3); }
        // a fill into the next phrase
        if (bar % 8 === 7 && s16 >= 12 && lv > 0.6) this.tom(t, 43 - (s16 - 12) * 3, 0.35);
      }
      if (this.lv.perc > 0.01) {
        if ((lv > 0.7 ? HAT16 : HAT)[s16] === 'x') this.hat(t, s16 % 4 === 2 ? 0.16 : 0.08, false, s16 % 2 ? 0.25 : -0.1);
        if (s16 === 14 && lv > 0.55) this.hat(t, 0.1, true);
        if (s16 % 2 === 1) this.shaker(t, s16 % 4 === 3 ? 0.07 : 0.04);
      }
      // the arpeggio: up through the chord, two octaves, every sixteenth (every eighth while the drive is low)
      if (this.lv.arp > 0.01 && (lv > 0.6 || s16 % 2 === 0)) {
        const n = ch.notes, seq = [0, 1, 2, 3, 2, 1, 2, 3], j = seq[s16 % 8], oct = s16 >= 8 && lv > 0.7 ? 24 : 12;
        this.pluck(n[j % n.length] + oct, t, 0.11, above ? 3 : 2, 'arp', s16 % 2 ? 0.4 : -0.4, above ? 3 : 2);
      }
      // the tune
      if (this.lv.lead > 0.01 && this.motif) {
        const pos = i % 32, note = this.motif.find((q) => q.at === pos);
        if (note && !note.rest) {
          const prev = this.motif[this.motif.indexOf(note) - 1];
          this.lead(this.scale(note.deg, 1), t, note.len * STEP, 0.12, prev && !prev.rest && R() < 0.35 ? this.scale(prev.deg, 1) : 0);
        }
      }
      // a sweep up into a phrase when the drive is climbing
      if (bar % 4 === 3 && s16 === 0 && lv > 0.4 && this.rising) this.sweep(t, BAR, 0.06 * lv);
    }

    // ---------------------------------------------------------------- per frame
    // s: { drive (0..1: how hard the climber is going up and on), above (above the cloud), dead, paused }
    tick(t, dt, s) {
      const ctx = this.ctx;
      if (s.dead) { if (!this.dead) this.die(); return; }
      if (this.dead) { this.dead = false; this.on = false; }
      // how hard: quick to rise, slow to fall, and lifted by a streak of moves on the beat
      const d = clamp(+s.drive || 0, 0, 1);
      this.drive += (d - this.drive) * (1 - Math.exp(-dt / (d > this.drive ? 1.2 : 4.5)));
      this.bonus *= Math.exp(-dt / 6);
      if (ctx.currentTime - this.lastHit > BAR * 2) this.combo = 0;
      const lvNew = clamp(0.06 + 0.94 * this.drive + this.bonus, 0, 1);
      this.rising = lvNew > this.level + 0.002;
      this.level = lvNew;
      // through the cloud: a riser, an impact, the major key from the next bar
      if (!!s.above !== this.above) {
        this.above = !!s.above;
        if (this.on) { const tb = this.nextBar(); if (this.above) { this.rec('riser', Math.max(ctx.currentTime, tb - 2.3), 0.5) || this.sweep(Math.max(ctx.currentTime, tb - BAR), BAR, 0.1); this.rec('impact', tb, 0.6) || this.kick(tb, 1); } }
      }
      if (!this.on) { this.on = true; this.t0 = ctx.currentTime + 0.1; this.i = 0; this.out.gain.setTargetAtTime(0.5, ctx.currentTime, 1.5); }
      // the layers
      const lv = this.level, L = this.L, T = ctx.currentTime, set = (g, v) => g.gain.setTargetAtTime(v, T, 0.4);
      this.lv = { pad: 1, bass: smoothstep(0.12, 0.3, lv), drums: smoothstep(0.3, 0.42, lv), perc: smoothstep(0.38, 0.52, lv), arp: smoothstep(0.45, 0.6, lv), lead: smoothstep(0.72, 0.85, lv), fx: 1 };
      for (const k in L) set(L[k], this.lv[k] * (k === 'pad' ? lerp(1, 0.55, lv) : 1));
      this.lp.frequency.setTargetAtTime(lerp(this.above ? 2200 : 900, 16000, Math.pow(lv, 1.4)), T, 0.5);
      this.dfb.gain.setTargetAtTime(lerp(0.3, 0.5, lv), T, 1);
      this.pump();
      // the beat, for whatever wants to pulse with it: 1 on each beat, dying away
      const ph = ((T - this.t0) / (STEP * 4)) % 1;
      this.beat = Math.exp(-ph * 6);
      this.hitGlow *= Math.exp(-dt / 0.25);
    }
    // lay down what plays in the next little while (a sixteenth come due a moment ago still plays, now)
    pump() {
      if (!this.on || this.dead || !this.lv) return;
      const T = this.ctx.currentTime;
      while (this.t0 + this.i * STEP < T + AHEAD) {
        const ts = this.t0 + this.i * STEP;
        if (ts > T - 0.1) {
          // (the key turns only at a bar)
          if (this.i % 16 === 0) this.mode = this.above ? 'above' : 'below';
          this.step(this.i, Math.max(ts, T + 0.005));
        }
        this.i++;
      }
    }
    nextBar() { const T = this.ctx.currentTime, n = Math.ceil((T - this.t0) / BAR + 1e-6); return this.t0 + n * BAR; }

    // a move: on the beat (within a hair of an eighth), a stab and the streak goes on; off it, a note on the next
    // sixteenth
    event(e) {
      if (!this.on || this.dead || !e || !MOVES[e.type]) return;
      if (e.type === 'grab' && e.quiet) return;
      const T = this.ctx.currentTime, q = STEP * 2, ph = (T - this.t0) % q, err = Math.min(ph, q - ph), ch = this.chord(Math.floor((T - this.t0) / STEP));
      if (err < 0.085) {
        this.combo++; this.lastHit = T; this.hitGlow = 1;
        this.bonus = Math.min(0.45, this.bonus + 0.06 * MOVES[e.type] + 0.01 * Math.min(this.combo, 8));
        const t = T + 0.005, top = ch.notes.map((m) => m + 12);
        this.stab(top, t, 0.18 + 0.03 * Math.min(this.combo, 6));
        // a streak: a sparkle up the chord, louder and higher as it goes; every fourth, a crash
        for (let k = 0; k < Math.min(this.combo, 5); k++) this.pluck(top[k % top.length] + 12 + 12 * Math.floor(k / top.length), t + k * STEP * 0.5, 0.06, 3.5, 'fx', rr(-0.7, 0.7), 3);
        if (this.combo % 4 === 0) { if (!this.rec('impact', t, 0.35, 1.1)) this.hit(t, 0, ['highpass', 3000], 0.5, 0.2, 1.4, 0, 0.6, 'fx'); }
      } else {
        this.combo = Math.max(0, this.combo - 1);
        const tn = this.t0 + Math.ceil((T - this.t0) / STEP) * STEP;
        this.pluck(ch.notes[Math.floor(R() * ch.notes.length)] + 12, tn, 0.07, 2, 'fx', rr(-0.4, 0.4), 1.5);
      }
    }

    // death: the music falls away, the tape run down
    die() {
      this.dead = true; this.combo = 0; this.bonus = 0;
      const T = this.ctx.currentTime;
      this.lp.frequency.cancelScheduledValues(T); this.lp.frequency.setValueAtTime(this.lp.frequency.value, T); this.lp.frequency.exponentialRampToValueAtTime(120, T + 1.1);
      this.out.gain.cancelScheduledValues(T); this.out.gain.setValueAtTime(this.out.gain.value, T); this.out.gain.linearRampToValueAtTime(0, T + 1.3);
    }
    // the fire lit: one last chord, all of it, held
    finale() {
      const T = this.ctx.currentTime + 0.05, k = this.key + 3;
      this.dead = true;
      this.rec('impact', T, 0.6) || this.kick(T, 1);
      for (const l in this.L) this.L[l].gain.setTargetAtTime(l === 'pad' || l === 'fx' ? 1 : 0, T, 0.3);
      this.lp.frequency.setTargetAtTime(9000, T, 0.5);
      this.pad([k - 12, k, k + 4, k + 7, k + 11, k + 14], T, 7, 0.3);
      [0, 4, 7, 11, 14, 19, 23, 26].forEach((x, j) => this.pluck(k + 12 + x, T + j * STEP, 0.08, 3.5, 'fx', j % 2 ? 0.5 : -0.5, 3));
      this.out.gain.setTargetAtTime(0, T + 6, 1.5);
    }
  }

  PA.Music = Music;
  Music.BPM = BPM; Music.STEP = STEP;
})(typeof globalThis !== 'undefined' ? globalThis : this);
