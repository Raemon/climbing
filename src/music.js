// music.js — the score. It plays itself all the time, and how much of it plays is how hard the climber is driving up
// and on. Standing about, it is a low bowed drone in the fog, a bell tolling somewhere out on the water, a choir
// breathing, and now and then a voice singing a lament to itself. Walking up, a heartbeat comes in under it; going
// harder, taiko and a low string ostinato that gallops at the top, a clock ticking, high strings worrying at a
// semitone, and the lament sung out loud. Below the cloud it is in D minor, leaning on the flat second; through the
// cloud it opens into wide, strange chords and ends on D major, still cold. A move made on the beat (a jump, a catch, a
// wallrun, a grab) is answered with a dark hit and a bell, and a run of them builds a streak that opens the music
// further; a move off the beat still sounds, put on the next sixteenth.
//
// One clock, looked ahead of: every sixteenth is laid down on the audio clock a little before it plays, so the beat
// holds however the frames fall. Most of it is made here from oscillators and noise, but for a few recordings carried
// in the page (PA.SAMPLES, decoded by audio.js): a bowed drone, a choir, a braam, a taiko, a riser, an impact.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const R = Math.random, rr = (a, b) => a + (b - a) * R();
  const BPM = 92, STEP = 60 / BPM / 4, BAR = STEP * 16, AHEAD = 0.25;
  const KEY = 50; // D3
  // the recordings' own pitches (midi), to tune them to the chord
  const PITCH = { drone: 37, braam: 36, choir: 68 };
  // the moves that can land on the beat
  const MOVES = { jump: 1, wallrunStart: 1, wallJump: 1, mantle: 0.7, grab: 0.6, kick: 1, dyno: 1.2, vault: 0.8 };
  // chords, in semitones over the key: b the bass, v the voicing. Below: i VI iv V, the lament; i bII i bVII, the
  // dread; i VII/ VI/ V, the descending bass. Above: VI(maj7#11) III bVII I, and Isus2 VI III bVII
  const C = (b, ...v) => ({ b, v });
  const PROGS = {
    below: [
      [C(0, 0, 7, 12, 15), C(-4, -4, 3, 8, 12), C(-7, -7, 0, 5, 8), C(-5, -5, 2, 7, 11)],
      [C(0, 0, 7, 12, 15), C(1, -11, 5, 8, 13), C(0, 0, 7, 12, 15), C(-2, -2, 5, 10, 14)],
      [C(0, 0, 7, 12, 15), C(-2, -2, 3, 7, 10), C(-4, -4, 5, 8, 12), C(-5, -5, 2, 7, 11)],
    ],
    above: [
      [C(-4, -4, 3, 7, 14), C(3, -9, 3, 7, 12), C(-2, -2, 5, 10, 14), C(0, 0, 7, 14, 18)],
      [C(0, 0, 7, 12, 14), C(-4, -4, 3, 7, 14), C(3, -9, 3, 7, 12), C(-2, -2, 5, 10, 14)],
    ],
  };
  // the lament, one to a progression: [sixteenth in four bars, length, semitones over the key an octave up]
  const MEL = {
    below: [
      [[0, 6, 12], [6, 2, 10], [8, 8, 7], [16, 6, 8], [22, 2, 7], [24, 8, 5], [32, 6, 3], [38, 2, 2], [40, 8, 5], [48, 10, 2], [58, 6, -1]],
      [[0, 12, 3], [12, 4, 1], [16, 6, 5], [22, 2, 3], [24, 8, 1], [32, 8, 7], [40, 4, 8], [44, 4, 7], [48, 8, 5], [56, 4, 3], [60, 4, 2]],
      [[0, 4, 7], [4, 4, 8], [8, 8, 7], [16, 8, 10], [24, 8, 7], [32, 8, 5], [40, 4, 3], [44, 4, 2], [48, 6, 2], [56, 8, -1]],
    ],
    above: [
      [[0, 8, 14], [8, 8, 12], [16, 6, 15], [22, 2, 14], [24, 8, 12], [32, 12, 14], [44, 4, 17], [48, 16, 18]],
      [[0, 8, 14], [8, 8, 12], [16, 16, 10], [32, 8, 12], [40, 8, 15], [48, 8, 14], [56, 8, 12]],
    ],
  };
  // the notes the high strings may worry toward (semitones over the key)
  const SCALE = { below: [0, 1, 3, 5, 7, 8, 10], above: [0, 2, 5, 7, 10] };
  // patterns by sixteenth
  const HEART = ['x..x............', 'x..x....x..x....'];
  const TAIKO = ['x.........x.....', 'x..x..x...x.x...', 'x..x..x.x.x.xxxx'];
  const LOW = ['x.x.x.x.x.x.x.x.', 'x.xxx.xxx.xxx.xx'];
  // the choir's vowels: oo when it is quiet, ah when it is driven (three formants each)
  const OO = [320, 800, 2300], AH = [720, 1100, 2500];

  class Music {
    constructor(snd) {
      this.snd = snd; this.ctx = snd.ctx;
      this.level = 0; this.drive = 0; this.bonus = 0; this.combo = 0; this.lastHit = -9; this.beat = 0; this.hitGlow = 0;
      this.above = false; this.mode = 'below'; this.prog = 0; this.key = KEY;
      this.on = false; this.t0 = 0; this.i = 0; this.dead = false; this.peak = 0; this.lastLead = 0;
      this.build();
      // (laid down from a timer of its own as well as each frame, so a slow frame does not leave a gap in the beat)
      this.timer = root.setInterval ? root.setInterval(() => { try { this.pump(); } catch (err) { this.snd.err = err; } }, 30) : null;
    }

    // ---------------------------------------------------------------- graph
    build() {
      const ctx = this.ctx, s = this.snd;
      // bus: saturation, a master low-pass that opens with the drive, then out; with sends to a hall and a delay
      this.bus = s.amp(1);
      const sh = ctx.createWaveShaper(), curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(2 * x) / Math.tanh(2); }
      sh.curve = curve; sh.oversample = '2x';
      this.lp = s.filt('lowpass', 800, 0.6);
      this.out = s.amp(0);
      this.bus.connect(sh); sh.connect(this.lp); this.lp.connect(this.out); this.out.connect(s.master);
      // the parts that duck under the heartbeat and the drums
      this.duck = s.amp(1); this.duck.connect(this.bus);
      // a great dark hall: a long stereo tail of noise, darker as it dies
      const sr = ctx.sampleRate, n = Math.floor(sr * 5), ir = ctx.createBuffer(2, n, sr);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c);
        let lp = 0;
        for (let i = 0; i < n; i++) { const t = i / sr, k = 0.4 - 0.36 * Math.min(1, t / 3.5); lp += (R() * 2 - 1 - lp) * k; d[i] = lp * Math.exp(-t * 1.25) * Math.min(1, t / 0.04) * 0.5; }
      }
      const conv = ctx.createConvolver(); conv.buffer = ir;
      this.rev = s.amp(1); const rhp = s.filt('highpass', 160, 0), rg = s.amp(0.6);
      this.rev.connect(rhp); rhp.connect(conv); conv.connect(rg); rg.connect(this.lp);
      // a delay thrown back and forth, a dotted eighth each way, darkening
      this.dly = s.amp(1);
      const dL = ctx.createDelay(2), dR = ctx.createDelay(2), fb = s.amp(0.45), dlp = s.filt('lowpass', 1800, 0), dhp = s.filt('highpass', 300, 0);
      dL.delayTime.value = STEP * 3; dR.delayTime.value = STEP * 3;
      const pL = ctx.createStereoPanner ? ctx.createStereoPanner() : s.amp(1), pR = ctx.createStereoPanner ? ctx.createStereoPanner() : s.amp(1);
      if (pL.pan) { pL.pan.value = -0.85; pR.pan.value = 0.85; }
      this.dly.connect(dhp); dhp.connect(dL); dL.connect(pL); dL.connect(dR); dR.connect(pR); dR.connect(dlp); dlp.connect(fb); fb.connect(dL);
      const dg = s.amp(0.45); pL.connect(dg); pR.connect(dg); dg.connect(this.bus);
      this.dfb = fb;
      // the layers, each a gain the drive turns up
      const L = (this.L = {});
      for (const k of ['pad', 'bass', 'drums', 'perc', 'arp', 'lead', 'fx']) { L[k] = s.amp(0); L[k].connect(k === 'pad' || k === 'arp' || k === 'lead' ? this.duck : this.bus); }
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
    ducked(t, depth, back) {
      const d = this.duck.gain; d.cancelScheduledValues(t); d.setValueAtTime(d.value, t); d.linearRampToValueAtTime(depth, t + 0.01); d.setTargetAtTime(1, t + 0.04, back);
    }

    // ---------------------------------------------------------------- instruments (t: when, on the audio clock)
    env(p, t, a, v, hold, rel) {
      p.setValueAtTime(0, t); p.linearRampToValueAtTime(v, t + a);
      if (hold > 0) p.setValueAtTime(v, t + a + hold);
      p.setTargetAtTime(0, t + a + Math.max(0, hold), rel / 3);
    }
    // a recording, if it came (else null), tuned to midi note m if given
    rec(k, t, v, rate, layer, rv, pan) {
      const b = this.snd.buf && this.snd.buf[k];
      if (!b) return null;
      const n = this.ctx.createBufferSource(), g = this.snd.amp(v);
      n.buffer = b; n.playbackRate.value = rate || 1; n.connect(g); n.start(t);
      this.send(g, layer || 'fx', rv === undefined ? 0.3 : rv, 0, pan);
      return n;
    }
    tuned(k, m) { return Math.pow(2, (m - PITCH[k]) / 12); }
    // the drone under everything: the bowed recording on the key's root, or two saws and a sine
    drone(t, dur, v) {
      const m = this.key - 12;
      if (this.rec('drone', t, v * 0.9, this.tuned('drone', m), 'pad', 0.35)) return;
      const s = this.snd, lp = s.filt('lowpass', 260, 1.5), g = s.amp(0);
      for (const [type, f, l] of [['sawtooth', mtof(m), 0.12], ['sawtooth', mtof(m) * 1.004, 0.12], ['sine', mtof(m - 12), 0.4]]) { const o = s.osc(type, f), og = s.amp(l); o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 2); }
      lp.connect(g); this.env(g.gain, t, 1.2, v, dur - 1.2, 1.5);
      this.send(g, 'pad', 0.3, 0);
    }
    // the choir: saws through three formants, the vowel opening with the drive, slow to swell
    choir(notes, t, dur, v) {
      const s = this.snd, lv = this.level, sum = s.amp(1), g = s.amp(0), vib = s.osc('sine', 4.6), vg = s.amp(7);
      vib.connect(vg); vib.start(t); vib.stop(t + dur + 3);
      for (const m of notes) for (const det of [-9, 6]) {
        const o = s.osc('sawtooth', mtof(m)); o.detune.value = det + rr(-4, 4); vg.connect(o.detune);
        const og = s.amp(0.06); o.connect(og); og.connect(sum); o.start(t); o.stop(t + dur + 3);
      }
      const lpf = s.filt('lowpass', 3200, 0);
      for (let k = 0; k < 3; k++) {
        const b = s.filt('bandpass', lerp(OO[k], AH[k], lv), [5, 8, 12][k]), bg = s.amp([1.6, 0.9, 0.35][k]);
        b.frequency.setValueAtTime(lerp(OO[k], AH[k], lv) * 0.92, t); b.frequency.linearRampToValueAtTime(lerp(OO[k], AH[k], lv), t + dur * 0.6);
        sum.connect(b); b.connect(bg); bg.connect(lpf);
      }
      lpf.connect(g); this.env(g.gain, t, Math.min(1.6, dur * 0.4), v, dur - 1.6, 2.2);
      this.send(g, 'pad', 0.7, 0.05);
    }
    // a bell tolled out in the fog: a minor-third bell (hum, prime, tierce, quint, nominal), long to die
    bell(m, t, v, layer, pan, rv) {
      const s = this.snd, f = mtof(m), g = s.amp(1);
      [[0.5, 0.5, 4.5], [1, 1, 3.2], [1.2, 0.55, 2.6], [1.5, 0.3, 2], [2, 0.4, 1.6], [2.74, 0.18, 0.9], [4.1, 0.08, 0.5]].forEach(([r, a, d]) => {
        const o = s.osc('sine', f * r * (1 + rr(-0.002, 0.002))), og = s.amp(0);
        og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(a * v, t + 0.004); og.gain.exponentialRampToValueAtTime(0.0005, t + d);
        o.connect(og); og.connect(g); o.start(t); o.stop(t + d + 0.05);
      });
      this.send(g, layer || 'pad', rv === undefined ? 0.8 : rv, 0.25, pan);
    }
    // a heartbeat: lub-dub, felt more than heard
    heart(t, v) {
      const s = this.snd, o = s.osc('sine', 70), g = s.amp(0), lp = s.filt('lowpass', 180, 0.5);
      o.frequency.setValueAtTime(72, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.14);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      o.connect(lp); lp.connect(g); o.start(t); o.stop(t + 0.35);
      this.send(g, 'bass', 0.05, 0);
      this.ducked(t, 0.6, 0.12);
    }
    // a great drum: the taiko recording, or a sine falling with a thump of noise under it
    drum(t, v, rate) {
      this.ducked(t, 0.4, 0.14);
      if (this.rec('taiko', t, v * 1.3, rate || 1, 'drums', 0.25)) return;
      const s = this.snd, o = s.osc('sine', 110), g = s.amp(0);
      o.frequency.setValueAtTime(120 * (rate || 1), t); o.frequency.exponentialRampToValueAtTime(48 * (rate || 1), t + 0.2);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
      o.connect(g); o.start(t); o.stop(t + 0.75);
      this.send(g, 'drums', 0.3, 0);
      this.hit(t, ['lowpass', 500], 0.7, v * 0.8, 0.12, 0, 0.2, 'drums');
    }
    hit(t, band, q, v, d, pan, rv, layer) {
      const s = this.snd, n = this.ctx.createBufferSource(), f = s.filt(band[0], band[1], q), g = s.amp(0);
      n.buffer = this.noise; n.playbackRate.value = rr(0.9, 1.1);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      n.connect(f); f.connect(g); n.start(t, rr(0, 2)); n.stop(t + d + 0.05);
      this.send(g, layer || 'drums', rv, 0, pan);
      return g;
    }
    // a struck plate of iron, in place of a snare: a crack of noise and a clang that rings into the hall
    clang(t, v) {
      this.hit(t, ['bandpass', 1700], 0.9, v, 0.16, 0, 0.6);
      const s = this.snd, g = s.amp(0), base = rr(300, 330);
      g.gain.setValueAtTime(v * 0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      for (const r of [1, 1.47, 2.09, 2.56]) { const o = s.osc('sine', base * r), og = s.amp(0.25); o.connect(og); og.connect(g); o.start(t); o.stop(t + 0.65); }
      this.send(g, 'drums', 0.7, 0.1, rr(-0.3, 0.3));
    }
    // a clock ticking: a click and a tiny ping
    ticktock(t, v, pan) {
      this.hit(t, ['highpass', 6000], 0.7, v, 0.02, pan, 0.15, 'perc');
      const s = this.snd, o = s.osc('sine', pan > 0 ? 3400 : 2900), g = s.amp(0);
      g.gain.setValueAtTime(v * 0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      o.connect(g); o.start(t); o.stop(t + 0.05); this.send(g, 'perc', 0.2, 0.15, pan);
    }
    // the low strings, short and hard: two saws through a low-pass snapped shut
    low(m, t, v, accent) {
      const s = this.snd, lp = s.filt('lowpass', 300, 3), g = s.amp(0);
      lp.frequency.setValueAtTime(lerp(700, 2200, this.level) * (accent ? 1.5 : 1), t); lp.frequency.exponentialRampToValueAtTime(160, t + 0.14);
      for (const [det, k] of [[-8, 0.5], [8, 0.5], [0, 0.35]]) { const o = s.osc(k === 0.35 ? 'square' : 'sawtooth', mtof(m) * (k === 0.35 ? 0.5 : 1)); o.detune.value = det; const og = s.amp(k * 0.5); o.connect(og); og.connect(lp); o.start(t); o.stop(t + 0.3); }
      lp.connect(g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * (accent ? 1.3 : 1), t + 0.005); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      this.send(g, 'bass', 0.08, 0);
    }
    // the high strings: a bowed note, short, nervous
    fiddle(m, t, v, pan) {
      const s = this.snd, f = mtof(m), lp = s.filt('lowpass', 3000, 1), g = s.amp(0), vib = s.osc('sine', 6.5), vg = s.amp(f * 0.006);
      vib.connect(vg);
      for (const det of [-6, 6]) { const o = s.osc('sawtooth', f); o.detune.value = det; vg.connect(o.frequency); o.connect(lp); o.start(t); o.stop(t + 0.3); }
      vib.start(t); vib.stop(t + 0.3);
      lp.connect(g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.02); g.gain.setTargetAtTime(0, t + 0.08, 0.05);
      this.send(g, 'arp', 0.4, 0.25, pan);
    }
    // the voice that sings the lament: a sine and a triangle, gliding in from the last note, the vibrato late and wide
    voice(m, t, dur, v, from) {
      const s = this.snd, f = mtof(m), lp = s.filt('lowpass', 2200, 0.7), g = s.amp(0), vib = s.osc('sine', 5.2), vg = s.amp(0);
      vib.connect(vg); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.018, t + Math.min(dur, 0.8));
      for (const [type, r, l] of [['sine', 1, 0.7], ['triangle', 1, 0.35], ['sine', 2, 0.08]]) {
        const o = s.osc(type, (from ? mtof(from) : f) * r), og = s.amp(l);
        if (from) o.frequency.exponentialRampToValueAtTime(f * r, t + 0.16);
        vg.connect(o.frequency); o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 1.5);
      }
      vib.start(t); vib.stop(t + dur + 1.5);
      lp.connect(g); this.env(g.gain, t, 0.12, v, dur - 0.1, 0.9);
      this.send(g, 'lead', 0.85, 0.35, -0.1);
    }
    // a dark hit, answering a move on the beat: a cluster of saws slammed shut, a sub dropping away
    slam(root, t, v) {
      const s = this.snd, lp = s.filt('lowpass', 900, 4), g = s.amp(0);
      lp.frequency.setValueAtTime(2800, t); lp.frequency.exponentialRampToValueAtTime(200, t + 0.35);
      for (const x of [0, 7, 12, 13]) for (const det of [-10, 10]) { const o = s.osc('sawtooth', mtof(root + x)); o.detune.value = det; const og = s.amp(x === 13 ? 0.04 : 0.07); o.connect(og); og.connect(lp); o.start(t); o.stop(t + 0.7); }
      const sub = s.osc('sine', mtof(root - 12) * 2), sg = s.amp(0);
      sub.frequency.setValueAtTime(mtof(root - 12) * 2, t); sub.frequency.exponentialRampToValueAtTime(mtof(root - 12), t + 0.2);
      sg.gain.setValueAtTime(v * 1.2, t); sg.gain.exponentialRampToValueAtTime(0.001, t + 0.6); sub.connect(sg); sub.start(t); sub.stop(t + 0.65);
      lp.connect(g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      this.send(g, 'fx', 0.55, 0.2); this.send(sg, 'fx', 0, 0);
    }
    // a swell of noise up into the bar, like a cymbal played backwards
    swell(t, dur, v) {
      const s = this.snd, n = this.ctx.createBufferSource(), f = s.filt('highpass', 2000, 0.5), g = s.amp(0);
      n.buffer = this.noise; n.loop = true;
      f.frequency.setValueAtTime(5000, t); f.frequency.exponentialRampToValueAtTime(1200, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur * 0.97); g.gain.linearRampToValueAtTime(0, t + dur);
      n.connect(f); f.connect(g); n.start(t); n.stop(t + dur + 0.05);
      this.send(g, 'fx', 0.5, 0, 0);
    }

    // ---------------------------------------------------------------- the clock
    chord(i) {
      const P = PROGS[this.mode], p = P[this.prog % P.length], c = p[Math.floor(i / 16) % 4];
      return { root: this.key + c.b, notes: c.v.map((x) => this.key + x) };
    }
    // the next note above m in the mode's scale
    above1(m) {
      const S = SCALE[this.mode], k = (((m - this.key) % 12) + 12) % 12;
      for (const x of S) if (x > k) return m + x - k;
      return m + 12 - k;
    }

    step(i, t) {
      const lv = this.level, bar = Math.floor(i / 16), s16 = i % 16, ch = this.chord(i), above = this.above;
      // a new bar: the choir on the chord; on a phrase's first bar perhaps a new progression; the drone every other
      if (s16 === 0) {
        if (bar % 8 === 0) { const n = PROGS[this.mode].length; this.prog = R() < 0.5 ? this.prog % n : Math.floor(R() * n); }
        if (bar % 2 === 0) this.drone(t, BAR * 2, 0.35);
        this.choir(ch.notes.map((m) => m + 12), t, BAR, 0.11 + 0.07 * lv);
        // a breath of real voices at the head of each four bars, on the chord's note nearest them
        if (bar % 4 === 0) { const m = ch.notes.map((x) => x + 12).reduce((a, b) => (Math.abs(b - PITCH.choir) < Math.abs(a - PITCH.choir) ? b : a)); this.rec('choir', t, 0.35 + 0.2 * lv, this.tuned('choir', m), 'pad', 0.8, rr(-0.4, 0.4)); }
        // the bell: every other bar while standing, every bar when driven; a deep one at a phrase's head
        if (bar % (lv > 0.5 ? 1 : 2) === 0) this.bell(bar % 8 === 0 ? this.key - 12 : this.key, t, 0.22, 'pad', rr(-0.6, 0.6));
        if (bar % 8 === 0 && lv > 0.55) this.rec('braam', t, 0.45 * lv, this.tuned('braam', ch.root - 12), 'fx', 0.4);
        this.peak = lv > 0.82 ? this.peak + 1 : 0;
      }
      // the heartbeat, quickening; then the low strings, galloping at the top
      if (this.lv.bass > 0.01) {
        if (lv < 0.5) { if (HEART[lv < 0.32 ? 0 : 1][s16] === 'x') this.heart(t, s16 % 8 === 0 ? 0.7 : 0.5); }
        else {
          const lp = LOW[lv < 0.78 ? 0 : 1];
          if (lp[s16] === 'x') this.low(ch.root - 12 + (s16 === 14 && lv > 0.7 ? 12 : 0), t, 0.32, s16 === 0 || s16 === 6 || s16 === 12);
          if (s16 % 8 === 0) this.heart(t, 0.55);
        }
      }
      // the drums: a great drum, then the war beat, iron on two and four, a roll into the next phrase
      if (this.lv.drums > 0.01) {
        const tp = TAIKO[lv < 0.55 ? 0 : lv < 0.82 ? 1 : 2];
        if (tp[s16] === 'x') this.drum(t, s16 === 0 ? 0.9 : 0.6, s16 === 0 ? 0.9 : s16 % 4 === 0 ? 1 : 1.25);
        if (lv > 0.6 && (s16 === 4 || s16 === 12)) this.clang(t, 0.22);
        if (bar % 8 === 7 && s16 >= 8 && lv > 0.6 && s16 % 2 === 0) this.drum(t, 0.3 + 0.05 * (s16 - 8), 1.4 - (s16 - 8) * 0.04);
      }
      // the clock
      if (this.lv.perc > 0.01 && (lv > 0.75 || s16 % 2 === 0)) this.ticktock(t, s16 % 4 === 0 ? 0.14 : 0.07, s16 % 4 < 2 ? -0.4 : 0.4);
      // the high strings worrying at a semitone: the chord's middle note and the note above it, and its top
      if (this.lv.arp > 0.01 && (lv > 0.7 || s16 % 2 === 0)) {
        const a = ch.notes[2] + 12, seq = [a, this.above1(a), a, ch.notes[3] + 12], m = seq[(lv > 0.7 ? s16 : s16 / 2) % 4];
        this.fiddle(m + (s16 >= 8 && lv > 0.85 ? 12 : 0), t, 0.07, s16 % 2 ? 0.45 : -0.45);
      }
      // the lament: sung quietly while standing (every other four bars), out loud when driven
      if (this.lv.lead > 0.01 && (lv > 0.5 || bar % 8 < 4)) {
        const M = MEL[this.mode], mel = M[this.prog % M.length], pos = i % 64, note = mel.find((q) => q[0] === pos);
        if (note) {
          const m = this.key + 12 + note[2] + (lv > 0.92 && above ? 12 : 0);
          this.voice(m, t, note[1] * STEP, 0.13, this.lastLead && Math.abs(this.lastLead - m) <= 5 && R() < 0.5 ? this.lastLead : 0);
          this.lastLead = m;
        }
      }
      // a swell up into a phrase when the drive is climbing
      if (bar % 4 === 3 && s16 === 0 && lv > 0.4 && this.rising) this.swell(t, BAR, 0.08 * lv);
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
      // through the cloud: a riser, an impact and a braam, the open chords from the next bar
      if (!!s.above !== this.above) {
        this.above = !!s.above;
        if (this.on && this.above) {
          const tb = this.nextBar();
          this.rec('riser', Math.max(ctx.currentTime, tb - 2.3), 0.5) || this.swell(Math.max(ctx.currentTime, tb - BAR), BAR, 0.12);
          this.rec('impact', tb, 0.6) || this.drum(tb, 1, 0.8);
          this.rec('braam', tb, 0.5, this.tuned('braam', this.key - 16), 'fx', 0.5);
        }
      }
      if (!this.on) { this.on = true; this.t0 = ctx.currentTime + 0.1; this.i = 0; this.out.gain.setTargetAtTime(0.55, ctx.currentTime, 1.5); }
      // the layers: the singing voice is there, quiet, when standing, gives way to the heartbeat, and comes back driven
      const lv = this.level, L = this.L, T = ctx.currentTime, set = (g, v) => g.gain.setTargetAtTime(v, T, 0.4);
      this.lv = {
        pad: 1, bass: smoothstep(0.1, 0.25, lv), drums: smoothstep(0.3, 0.42, lv), perc: smoothstep(0.4, 0.55, lv), arp: smoothstep(0.5, 0.65, lv),
        lead: Math.max(0.45 * (1 - smoothstep(0.18, 0.38, lv)), smoothstep(0.66, 0.8, lv)), fx: 1,
      };
      for (const k in L) set(L[k], this.lv[k] * (k === 'pad' ? lerp(1, 0.6, lv) : 1));
      this.lp.frequency.setTargetAtTime(lerp(this.above ? 1600 : 700, 14000, Math.pow(lv, 1.5)), T, 0.5);
      this.dfb.gain.setTargetAtTime(lerp(0.4, 0.55, lv), T, 1);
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

    // a move: on the beat (within a hair of an eighth), a hit and a bell and the streak goes on; off it, a quiet bell
    // on the next sixteenth
    event(e) {
      if (!this.on || this.dead || !e || !MOVES[e.type]) return;
      if (e.type === 'grab' && e.quiet) return;
      const T = this.ctx.currentTime, q = STEP * 2, ph = (T - this.t0) % q, err = Math.min(ph, q - ph), ch = this.chord(Math.floor((T - this.t0) / STEP));
      if (err < 0.085) {
        this.combo++; this.lastHit = T; this.hitGlow = 1;
        this.bonus = Math.min(0.45, this.bonus + 0.06 * MOVES[e.type] + 0.01 * Math.min(this.combo, 8));
        const t = T + 0.005, top = ch.notes.map((m) => m + 24);
        this.slam(ch.root, t, 0.2 + 0.03 * Math.min(this.combo, 6));
        // a streak: bells up the chord, more and higher as it goes; every fourth, a braam
        for (let k = 0; k < Math.min(this.combo, 5); k++) this.bell(top[k % top.length] + 12 * Math.floor(k / top.length), t + k * STEP, 0.07, 'fx', rr(-0.7, 0.7), 0.6);
        if (this.combo % 4 === 0 && !this.rec('braam', t, 0.5, this.tuned('braam', ch.root - 12), 'fx', 0.4)) this.rec('impact', t, 0.35, 1.1) || this.drum(t, 0.8, 0.8);
      } else {
        this.combo = Math.max(0, this.combo - 1);
        const tn = this.t0 + Math.ceil((T - this.t0) / STEP) * STEP;
        this.bell(ch.notes[Math.floor(R() * ch.notes.length)] + 24, tn, 0.05, 'fx', rr(-0.5, 0.5), 0.6);
      }
    }

    // death: the music falls away, the tape run down
    die() {
      this.dead = true; this.combo = 0; this.bonus = 0;
      const T = this.ctx.currentTime;
      this.lp.frequency.cancelScheduledValues(T); this.lp.frequency.setValueAtTime(this.lp.frequency.value, T); this.lp.frequency.exponentialRampToValueAtTime(120, T + 1.1);
      this.out.gain.cancelScheduledValues(T); this.out.gain.setValueAtTime(this.out.gain.value, T); this.out.gain.linearRampToValueAtTime(0, T + 1.3);
    }
    // the fire lit: one last chord, D major, the choir and every bell, held
    finale() {
      const T = this.ctx.currentTime + 0.05, k = this.key;
      this.dead = true;
      this.rec('impact', T, 0.6) || this.drum(T, 1, 0.8);
      this.rec('braam', T, 0.5, this.tuned('braam', k - 12), 'fx', 0.6);
      for (const l in this.L) this.L[l].gain.setTargetAtTime(l === 'pad' || l === 'fx' ? 1 : 0, T, 0.3);
      this.lp.frequency.setTargetAtTime(9000, T, 0.5);
      this.drone(T, 7, 0.45);
      this.choir([k, k + 7, k + 12, k + 16, k + 19, k + 24], T, 7, 0.22);
      this.rec('choir', T + 0.2, 0.5, this.tuned('choir', k + 16), 'pad', 0.9);
      [0, 7, 12, 16, 19, 24].forEach((x, j) => this.bell(k + x, T + j * STEP * 2, 0.12, 'fx', j % 2 ? 0.5 : -0.5, 0.9));
      this.out.gain.setTargetAtTime(0, T + 6, 1.5);
    }
  }

  PA.Music = Music;
  Music.BPM = BPM; Music.STEP = STEP;
})(typeof globalThis !== 'undefined' ? globalThis : this);
