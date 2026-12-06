// audio.js — everything you hear is made here: a long room, a drone, far bells, porcelain on stone.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp } = PA;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  class Sound {
    constructor() { this.ctx = null; this.vol = 0.8; this.place = null; this.next = 0; this.beat = 0; this.gripN = 0; this.rng = new PA.RNG(9); }

    // must be called from a click
    start() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      let ctx;
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { return; }
      this.ctx = ctx;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const master = (this.master = ctx.createGain()); master.gain.value = this.vol;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.3;
      master.connect(comp); comp.connect(ctx.destination);
      this.dry = ctx.createGain(); this.dry.connect(master);
      // the room
      const len = Math.floor(ctx.sampleRate * 5.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c); let lp = 0;
        for (let i = 0; i < len; i++) {
          const t = i / len, env = Math.pow(1 - t, 2.6) * (i < 700 ? i / 700 : 1);
          const n = Math.random() * 2 - 1; lp += (n - lp) * (0.55 - 0.42 * t); // the tail darkens
          d[i] = lp * env * (1 + 0.5 * Math.sin(i * 0.0007 + c));
        }
      }
      const conv = ctx.createConvolver(); conv.buffer = ir;
      this.wet = ctx.createGain(); this.wet.gain.value = 0.9; this.wet.connect(conv);
      const wetOut = ctx.createGain(); wetOut.gain.value = 0.55; conv.connect(wetOut); wetOut.connect(master);
      // noise
      const nb = (this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)), nd = nb.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

      // drone: three voices and a slow filter
      this.droneG = ctx.createGain(); this.droneG.gain.value = 0;
      this.droneF = ctx.createBiquadFilter(); this.droneF.type = 'lowpass'; this.droneF.frequency.value = 420; this.droneF.Q.value = 0.7;
      this.droneF.connect(this.droneG); this.droneG.connect(this.dry); this.droneG.connect(this.wet);
      this.drone = [];
      for (let i = 0; i < 4; i++) {
        const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        o.type = i < 2 ? 'sawtooth' : 'triangle'; o.frequency.value = 60; g.gain.value = 0.0;
        o.connect(g); if (p) { p.pan.value = [-0.5, 0.5, -0.2, 0.2][i]; g.connect(p); p.connect(this.droneF); } else g.connect(this.droneF);
        o.start(); this.drone.push({ o, g });
      }
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 140; lfo.connect(lg); lg.connect(this.droneF.frequency); lfo.start();

      // wind: two bands of noise
      this.wind = [];
      for (let i = 0; i < 2; i++) {
        const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; s.playbackRate.value = 0.7 + i * 0.37;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 300; f.Q.value = 0.8;
        const g = ctx.createGain(); g.gain.value = 0;
        const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        s.connect(f); f.connect(g); if (p) { p.pan.value = i ? 0.6 : -0.6; g.connect(p); p.connect(this.dry); } else g.connect(this.dry);
        s.start(); this.wind.push({ f, g });
      }
      // continuous scrape (wallrun, slide) and breath (coil)
      const loop = (type, freq, q) => { const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; s.playbackRate.value = 1.3; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.dry); g.connect(this.wet); s.start(); return { f, g }; };
      this.scrape = loop('bandpass', 1500, 1.4);
      this.breath = loop('bandpass', 500, 2.5);
      // strain: two beating glass tones
      this.strainG = ctx.createGain(); this.strainG.gain.value = 0; this.strainG.connect(this.dry); this.strainG.connect(this.wet);
      this.strain = [1870, 1883, 2805].map((f) => { const o = ctx.createOscillator(); o.frequency.value = f; const g = ctx.createGain(); g.gain.value = f > 2000 ? 0.3 : 1; o.connect(g); g.connect(this.strainG); o.start(); return o; });
      // gate shimmer
      this.gateG = ctx.createGain(); this.gateG.gain.value = 0; this.gateG.connect(this.wet);
      this.gateO = [0, 7, 12].map((st) => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 440; const g = ctx.createGain(); g.gain.value = 0.3; const tr = ctx.createOscillator(), tg = ctx.createGain(); tr.frequency.value = 3 + st * 0.31; tg.gain.value = 0.25; tr.connect(tg); tg.connect(g.gain); tr.start(); o.connect(g); g.connect(this.gateG); o.start(); return { o, st }; });
      if (this.place) this.setPlace(this.place, true);
    }

    setVolume(v) { this.vol = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
    suspend(on) { if (!this.ctx) return; this.master.gain.setTargetAtTime(on ? this.vol * 0.25 : this.vol, this.ctx.currentTime, 0.2); }

    setPlace(place, now) {
      this.place = place; this.gripN = 0;
      if (!this.ctx) return;
      const a = place.audio, t = this.ctx.currentTime, tc = now ? 0.3 : 1.8;
      const f0 = mtof(a.root);
      const ratios = [1, 1.004, 1.4983, 2.002];
      const gains = { glass: [0.05, 0.05, 0.1, 0.09], bell: [0.07, 0.07, 0.09, 0.06], flute: [0.03, 0.03, 0.12, 0.1], iron: [0.12, 0.12, 0.06, 0.03] }[a.tone] || [0.07, 0.07, 0.08, 0.05];
      this.drone.forEach((d, i) => { d.o.frequency.setTargetAtTime(f0 * ratios[i], t, tc); d.g.gain.setTargetAtTime(gains[i], t, tc); });
      this.droneF.frequency.setTargetAtTime(a.tone === 'iron' ? 260 : a.tone === 'glass' ? 620 : 460, t, tc);
      this.droneG.gain.setTargetAtTime(0.5, t, tc);
      this.gateO.forEach((g) => g.o.frequency.setTargetAtTime(mtof(a.root + 36 + g.st), t, 0.5));
      this.next = t + 2.5;
    }

    env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }

    out(node, pan, dry, wet) {
      const ctx = this.ctx; let n = node;
      if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); n.connect(p); n = p; }
      if (dry > 0) { const g = ctx.createGain(); g.gain.value = dry; n.connect(g); g.connect(this.dry); }
      if (wet > 0) { const g = ctx.createGain(); g.gain.value = wet; n.connect(g); g.connect(this.wet); }
    }

    // struck voice with inharmonic partials
    bell(freq, vel, pan, dur, tone, when) {
      if (!this.ctx) return;
      const ctx = this.ctx, t = (when || ctx.currentTime) + 0.002;
      const sets = {
        bell: [[1, 1, 1], [2.0, 0.45, 0.6], [2.76, 0.32, 0.4], [5.4, 0.16, 0.22], [8.93, 0.07, 0.12]],
        glass: [[1, 1, 1], [2.76, 0.4, 0.5], [5.4, 0.2, 0.25], [9.1, 0.06, 0.1]],
        flute: [[1, 1, 1], [2.0, 0.18, 0.7], [3.0, 0.06, 0.5]],
        iron: [[1, 1, 0.8], [1.48, 0.6, 0.6], [2.09, 0.45, 0.45], [2.92, 0.3, 0.3], [4.3, 0.15, 0.2]],
      };
      const ps = sets[tone] || sets.bell, bus = ctx.createGain(); bus.gain.value = vel;
      const atk = tone === 'flute' ? 0.12 : 0.004;
      for (const [r, g, d] of ps) {
        const f = freq * r; if (f > 15000) continue;
        const o = ctx.createOscillator(), e = ctx.createGain(); o.frequency.value = f; o.type = 'sine';
        this.env(e, t, atk, g * 0.5, dur * d); o.connect(e); e.connect(bus); o.start(t); o.stop(t + atk + dur * d + 0.05);
      }
      this.out(bus, pan, 0.25, 1.0);
    }

    burst(freq, q, vel, dur, pan, type, wet, sweep) {
      if (!this.ctx) return;
      const ctx = this.ctx, t = ctx.currentTime + 0.001;
      const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 0.8 + Math.random() * 0.5;
      const f = ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
      if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(30, freq * sweep), t + dur);
      const g = ctx.createGain(); this.env(g, t, 0.003, vel, dur);
      s.connect(f); f.connect(g); this.out(g, pan, 1, wet === undefined ? 0.35 : wet);
      s.start(t, Math.random() * 2); s.stop(t + dur + 0.05);
    }

    thump(freq, vel, dur, drop) {
      if (!this.ctx) return;
      const ctx = this.ctx, t = ctx.currentTime + 0.001;
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * (drop || 0.5), t + dur);
      this.env(g, t, 0.004, vel, dur); o.connect(g); this.out(g, 0, 1, 0.25); o.start(t); o.stop(t + dur + 0.05);
    }

    ping(freq, vel, dur, pan, wet) {
      if (!this.ctx) return;
      const ctx = this.ctx, t = ctx.currentTime + 0.001;
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = freq;
      this.env(g, t, 0.0015, vel, dur); o.connect(g); this.out(g, pan, 1, wet === undefined ? 0.6 : wet); o.start(t); o.stop(t + dur + 0.03);
    }

    // porcelain touching stone
    clink(cls, two, speed, pan) {
      const base = [3350, 2650, 2050][cls] * (two ? 1.18 : 1) * (0.96 + Math.random() * 0.08);
      const v = clamp(0.05 + speed * 0.012, 0.05, 0.2);
      this.ping(base, v, 0.07, pan, 0.8); this.ping(base * 1.52, v * 0.55, 0.045, pan, 0.8); this.ping(base * 2.31, v * 0.3, 0.03, pan, 0.6);
      this.burst(4200, 0.8, v * 0.7, 0.03, pan, 'highpass', 0.3);
      if (speed > 4) this.thump(90, clamp(speed * 0.03, 0, 0.5), 0.12, 0.6);
    }

    note(deg, oct) { const a = this.place.audio, s = a.scale; const n = s.length; return mtof(a.root + 12 * (oct + Math.floor(deg / n)) + s[((deg % n) + n) % n]); }

    event(e, pl) {
      if (!this.ctx || !this.place) return;
      const a = this.place.audio;
      switch (e.type) {
        case 'step': {
          const v = clamp(0.035 + e.speed * 0.011, 0, 0.14), pan = (this.beat++ % 2 ? 0.18 : -0.18);
          if (e.wall) { this.burst(1900, 1.2, v * 1.3, 0.06, pan * 2, 'bandpass', 0.4); this.ping(2400 + Math.random() * 500, v * 0.35, 0.03, pan, 0.6); }
          else { this.burst(this.place.look.ice ? 2600 : 900, 0.9, v, 0.05, pan, 'bandpass', 0.25); this.thump(110 + Math.random() * 20, v * 1.3, 0.07, 0.55); this.ping(2900 + Math.random() * 900, v * 0.16, 0.02, pan, 0.5); }
          break; }
        case 'jump': this.burst(500, 0.7, 0.07, 0.16, 0, 'bandpass', 0.2, 2.2); this.thump(130, 0.1, 0.07, 0.6); break;
        case 'wallJump': this.burst(700, 0.8, 0.12, 0.18, e.side * -0.4, 'bandpass', 0.3, 2.4); this.thump(120, 0.22, 0.1, 0.5); this.ping(2600, 0.06, 0.04, e.side * 0.5); break;
        case 'kick': this.thump(140, 0.25, 0.09, 0.5); this.burst(1500, 1, 0.1, 0.05, 0, 'bandpass', 0.4); this.ping(2500, 0.05, 0.03, 0); break;
        case 'land': {
          const k = clamp(e.v / 14, 0.1, 1.2);
          this.thump(lerp(120, 70, k), 0.18 + 0.5 * k, 0.1 + 0.12 * k, 0.45); this.burst(700, 0.7, 0.05 + 0.2 * k, 0.07 + 0.08 * k, 0, 'lowpass', 0.35);
          if (e.roll) this.burst(400, 0.6, 0.15, 0.4, 0, 'bandpass', 0.3, 0.5);
          if (e.hard) { for (let i = 0; i < 4; i++) this.ping(2200 + Math.random() * 3000, 0.08, 0.05 + Math.random() * 0.08, Math.random() - 0.5, 0.9); this.burst(3000, 0.6, 0.2, 0.09, 0, 'highpass', 0.5); }
          break; }
        case 'grab': {
          const pan = e.hand * 0.35;
          this.clink(e.cls, e.two, e.speed || 0, pan);
          if (a.sing) { this.bell(this.note(this.gripN % 12, 1), 0.2, pan, 3.2, 'bell'); this.gripN++; }
          break; }
        case 'reach': this.burst(1200, 0.6, 0.012, 0.07, e.hand * 0.4, 'bandpass', 0.1, 1.6); break;
        case 'release': if (!e.quiet) this.burst(2400, 0.7, 0.02, 0.03, e.hand * 0.35, 'highpass', 0.2); break;
        case 'slip': this.burst(2800, 1.5, 0.16, 0.12, e.hand * 0.4, 'bandpass', 0.6, 0.5); this.ping(3900, 0.07, 0.05, e.hand * 0.4); break;
        case 'mantle': this.burst(600, 0.7, 0.07, 0.25, 0, 'bandpass', 0.3, 0.6); this.thump(100, 0.1, 0.1, 0.6); break;
        case 'mantleEnd': this.thump(105, 0.1, 0.07, 0.55); break;
        case 'slideStart': this.burst(900, 0.6, 0.12, 0.12, 0, 'bandpass', 0.3); break;
        case 'dyno': this.burst(420, 0.6, 0.18 + 0.2 * e.charge, 0.35, 0, 'bandpass', 0.4, 3.0); this.thump(95, 0.2, 0.12, 0.5); break;
        case 'exhaust': this.bell(this.note(0, 3), 0.18, 0, 1.2, 'glass'); this.bell(this.note(0, 3) * 1.06, 0.14, 0, 1.2, 'glass'); break;
        case 'wallrunStart': this.thump(125, 0.14, 0.07, 0.55); break;
        case 'die': this.shatter(e.cause); break;
      }
    }

    shatter(cause) {
      if (!this.ctx) return;
      const t0 = this.ctx.currentTime;
      if (cause !== 'abyss') {
        this.thump(80, 0.9, 0.3, 0.35); this.burst(2500, 0.4, 0.5, 0.35, 0, 'highpass', 0.8);
        for (let i = 0; i < 26; i++) { const f = 1500 + Math.pow(Math.random(), 1.5) * 7000; this.bell(f, 0.035 + Math.random() * 0.05, Math.random() * 1.6 - 0.8, 0.12 + Math.random() * 0.5, 'glass', t0 + Math.random() * Math.random() * 0.7); }
      } else this.burst(300, 0.5, 0.25, 1.6, 0, 'lowpass', 0.9, 0.3);
      this.droneG.gain.setTargetAtTime(0.08, t0, 0.4);
      this.bell(this.note(0, 1), 0.3, 0, 7, 'bell', t0 + 0.9);
      this.bell(this.note(2, 1), 0.2, 0.2, 7, 'bell', t0 + 2.3);
    }

    swell(up) {
      if (!this.ctx || !this.place) return;
      const t0 = this.ctx.currentTime;
      const degs = up ? [0, 2, 4, 7, 9] : [0, 4, 2];
      degs.forEach((d, i) => this.bell(this.note(d, 2), 0.16, (i % 2 ? 0.4 : -0.4), 5, this.place.audio.tone === 'iron' ? 'bell' : this.place.audio.tone, t0 + i * 0.16));
      this.burst(300, 0.4, 0.12, 1.4, 0, 'bandpass', 0.8, 5);
    }

    finale() {
      if (!this.ctx) return;
      const t0 = this.ctx.currentTime;
      [0, 4, 7, 12, 16, 19, 24, 28].forEach((st, i) => { this.bell(mtof(45 + st), 0.24, (i % 3 - 1) * 0.5, 9, 'bell', t0 + i * 0.22); this.bell(mtof(57 + st) * 1.003, 0.1, (1 - i % 3) * 0.5, 9, 'glass', t0 + 1.5 + i * 0.3); });
      this.droneG.gain.setTargetAtTime(0.9, t0, 2);
    }

    // per frame. s: { speed, vy, air, wallrun, sliding, stamina, hanging, coil, gate (0..1), paused, dead, alt }
    update(dt, s) {
      if (!this.ctx || !this.place) return;
      const ctx = this.ctx, t = ctx.currentTime, a = this.place.audio;
      const rush = clamp((Math.abs(s.vy) - 6) / 16, 0, 1) * (s.air ? 1 : 0) + clamp((s.speed - 5) / 10, 0, 0.35);
      const gust = 0.6 + 0.4 * PA.noise1(t * 0.23) + 0.25 * PA.noise1(t * 0.71 + 5);
      const w = a.wind * 0.055 * gust + rush * 0.22;
      this.wind[0].g.gain.setTargetAtTime(s.dead ? 0.01 : w, t, 0.12); this.wind[1].g.gain.setTargetAtTime(s.dead ? 0.01 : w * 0.7, t, 0.12);
      this.wind[0].f.frequency.setTargetAtTime(240 + 260 * gust + rush * 900, t, 0.15); this.wind[1].f.frequency.setTargetAtTime(520 + 300 * PA.noise1(t * 0.31 + 9) + rush * 1400, t, 0.15);
      this.scrape.g.gain.setTargetAtTime(s.wallrun ? 0.05 : s.sliding ? 0.07 : 0, t, 0.04);
      this.scrape.f.frequency.setTargetAtTime(s.sliding ? 700 : 1700, t, 0.05);
      this.breath.g.gain.setTargetAtTime(s.coil > 0 ? 0.03 + 0.09 * s.coil : 0, t, 0.05);
      this.breath.f.frequency.setTargetAtTime(350 + 900 * (s.coil || 0), t, 0.05);
      const low = s.dead ? 0 : clamp((0.34 - s.stamina) / 0.34, 0, 1);
      this.strainG.gain.setTargetAtTime(low * low * 0.02, t, 0.2);
      this.gateG.gain.setTargetAtTime((s.gate || 0) * 0.035, t, 0.3);
      // the clockwork heart: quickens as the flame gutters
      if (low > 0 && s.hanging) {
        this.heart = (this.heart || 0) - dt;
        if (this.heart <= 0) { this.heart = lerp(0.78, 0.3, low); this.thump(58, 0.25 + 0.3 * low, 0.09, 0.7); this.ping(1250, 0.012 + 0.02 * low, 0.02, 0, 0.3); }
      } else this.heart = 0.2;
      // far bells
      if (!s.dead && t > this.next) {
        const rng = this.rng, n = a.scale.length;
        const deg = rng.int(0, n + 2), oct = rng.chance(0.3) ? 2 : 1, pan = rng.range(-0.8, 0.8), v = rng.range(0.05, 0.11);
        this.bell(this.note(deg, oct), v, pan, rng.range(4, 7), a.tone);
        if (rng.chance(0.45)) this.bell(this.note(deg + rng.pick([2, 4, -1, -3]), oct), v * 0.8, -pan, 5, a.tone, t + rng.range(0.35, 0.9) / a.tempo);
        if (a.drip && rng.chance(0.5)) this.ping(1800 + rng.range(0, 1400), 0.035, 0.05, rng.range(-1, 1), 1.0);
        if (a.rumble && rng.chance(0.35)) this.thump(44, 0.22, 1.6, 0.8);
        this.next = t + rng.range(2.2, 6.5) / a.tempo;
      }
    }
  }

  PA.Sound = Sound;
})(typeof globalThis !== 'undefined' ? globalThis : this);
