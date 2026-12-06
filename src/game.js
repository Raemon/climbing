// game.js — input, the loop, the camera, the run, and the little that is drawn over the view.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;
  const DT = 1 / 120;
  const $ = (id) => document.getElementById(id);
  const KEY = 'onsight/1';
  // over the shoulder (m): where the camera goes from the eye, the gap it keeps, and how near behind is too near to look from
  // meet: the crosshair's line meets the eye's no nearer the eye than this, or the head would be in its way
  const OTS = { side: 0.55, up: 0.18, back: 3.0, margin: 0.22, minBack: 0.9, meet: 2 };
  const VIEW_PROBES = [[0, 0], [0.16, -0.1], [-0.16, 0.1], [0.16, 0.1], [-0.16, -0.1]]; // the view's centre, then toward its corners
  // Prompts are glyphs, not sentences: keys, a mouse with a button filled in, and a chevron for "then".
  const K = (k, cls) => '<kbd' + (cls ? ' class="' + cls + '"' : '') + '>' + k + '</kbd>';
  const MS = (b) => '<svg class="ms ' + b + '" viewBox="0 0 16 24" aria-hidden="true"><rect class="body" x="1" y="1" width="14" height="22" rx="7"/><path class="L" d="M8 1.6A6.4 6.4 0 0 0 1.6 8v2H8z"/><path class="R" d="M8 1.6A6.4 6.4 0 0 1 14.4 8v2H8z"/><path class="split" d="M8 1v9M1 10h14"/></svg>';
  const THEN = '<i class="then"></i>', GAP = '<i class="gap"></i>';
  const WASD = K('W') + K('A') + K('S') + K('D');
  const HINT = {
    move: WASD + MS(''),
    leap: K('W') + K('Space'),
    grip: K('Space') + THEN + MS('lr') + THEN + K('W'),
    holds: MS('l') + MS('r') + THEN + K('W'),
    shuffle: MS('lr') + THEN + K('A') + K('D'),
    wallrun: K('W') + K('Space') + THEN + K('Space'),
    crouch: K('Shift'),
    roll: K('Shift'),
    catch: K('Space') + THEN + MS('lr'),
    kick: K('W') + K('Space') + THEN + MS('lr'),
    throw: K('Space', 'hold') + THEN + MS('lr'),
    bar: K('Space') + THEN + MS('lr') + THEN + K('W'),
  };
  const TEACH = { leap: 'jump', grip: 'grab', holds: 'grab', shuffle: 'grab', wallrun: 'wallrunStart', crouch: 'slideStart', roll: 'roll', catch: 'grab', kick: 'kick', throw: 'dyno', bar: 'grab' };
  const KEYS = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', Space: 'jump', ShiftLeft: 'crouch', ShiftRight: 'crouch', KeyC: 'crouch', KeyQ: 'hl', KeyE: 'hr' };

  const NODES = { cistern: [200, 430], galleries: [108, 352], aviary: [292, 352], foundry: [108, 268], choir: [292, 268], glass: [200, 190], crown: [200, 112], summit: [200, 36] };

  function loadSave() { try { return JSON.parse(root.localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function writeSave(o) { try { root.localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* storage is a convenience */ } }
  const fmtTime = (s) => { const m = Math.floor(s / 60); return m + ':' + String(Math.floor(s % 60)).padStart(2, '0'); };
  const spring = (s, target, omega, zeta, dt) => PA.spring(s, target, omega, zeta, dt);

  class Game {
    constructor() {
      const saved = loadSave();
      const calm = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.set = Object.assign({ sens: 1, invert: 0, fov: 74, vol: 0.8, grip: 'hold', quality: 'high', calm: calm ? 1 : 0, marks: 1, view: 'fp' }, saved.set || {});
      this.meta = Object.assign({ attempts: 0, lit: 0, seen: {}, hidden: {}, learned: {}, best: 0 }, saved.meta || {});
      this.canvas = $('view');
      this.R = new PA.Renderer(this.canvas, { quality: this.set.quality });
      this.snd = new PA.Sound(); this.snd.vol = this.set.vol;
      this.state = 'title';
      this.held = {}; this.latch = {};
      this.eye = new root.THREE.Vector3(); this.fwd = new root.THREE.Vector3(0, 0, -1);
      this.viewK = 0; // 0 in the eye … 1 over the shoulder
      // the share of each camera move there is room for, and where that leaves it right of, above and behind the eye
      this.boom = { up: 1, side: 1, shoulder: 1, back: 1, sloped: 1, roomToSee: true, toe: 0, r: 0, u: 0, b: 0 };
      this.camOff = new root.THREE.Vector3(); this._aim = new root.THREE.Vector3();
      this._right = new root.THREE.Vector3(); this._up = new root.THREE.Vector3(); this._hit = {}; this._stop = { axis: -1 };
      this.inp = { mx: 0, mz: 0, jump: false, jumpPressed: false, crouch: false, crouchPressed: false, grab: [false, false], grabPressed: [false, false], yaw: 0, pitch: 0, camR: 0, camU: 0, camB: 0, camToe: 0 };
      this.yaw = 0; this.pitch = 0;
      this.locked = false; this.everLocked = false; this.free = false; this.wantPlay = false;
      this.clock = 0; this.acc = 0; this.last = 0;
      this.fx = { dip: { x: 0, v: 0 }, roll: { x: 0, v: 0 }, fov: { x: 0, v: 0 }, pit: { x: 0, v: 0 }, ground: 0, shake: 0, ab: 0, pulse: 0 };
      this.hintId = null; this.hintUntil = 0; this.hintMin = 0; this.shown = {};
      this.marks = [null, null]; this.cand = [null, null];
      this.slow = 0; this.slowN = 0;
      this.trans = null; this.fade = 1; this.fadeCol = [0, 0, 0];
      this.ui();
      this.bind();
      this.resize();
      this.newRun();
      this.fadeTo = 0;
      this.frame = this.frame.bind(this);
      root.requestAnimationFrame(this.frame);
    }

    save() { writeSave({ set: this.set, meta: this.meta }); }

    // ---------------------------------------------------------------- run
    newRun(seed) {
      this.run = { seed: seed !== undefined ? seed : (Math.random() * 0x7fffffff) | 0, n: this.meta.attempts + 1, path: [], t: 0 };
      this.trans = null; this.fresh = true;
      if (this.state !== 'title') this.state = 'ready';
      this.loadPlace('cistern');
    }

    loadPlace(id) {
      const lvl = PA.genLevel(id, PA.hashInt(this.run.seed, PA.hashStr(id)));
      if (lvl.place.look.water) { lvl.waterY = lvl.bounds.y0 - 11; lvl.world.killY = lvl.waterY - 1.3; }
      this.level = lvl;
      const pl = (this.player = new PA.Player(lvl.world));
      pl.gripMode = this.set.grip;
      pl.reset(lvl.spawn);
      this.yaw = lvl.spawn.yaw; this.pitch = 0.04;
      this.camPY = this.camY = pl.eye.y;
      this.R.setLevel(lvl);
      this.snd.setPlace(lvl.place);
      this.run.path.push(id);
      this.meta.seen[id] = 1; this.save();
      this.shown = {}; this.hintId = null;
      this.baseY = pl.pos.y;
      for (const k in this.held) this.held[k] = false;
      this.R.warm();
    }

    // ---------------------------------------------------------------- ui wiring
    ui() {
      const S = this.set;
      const sw = (id, key, on, off, apply) => {
        const el = $(id), sync = () => el.setAttribute('aria-checked', String(S[key] === on));
        el.addEventListener('click', () => { S[key] = S[key] === on ? off : on; sync(); if (apply) apply(); this.save(); });
        sync();
      };
      const range = (id, key, apply) => {
        const el = $('o-' + id);
        el.value = S[key];
        el.addEventListener('input', () => { S[key] = +el.value; if (apply) apply(); this.save(); });
      };
      range('sens', 'sens'); range('fov', 'fov'); range('vol', 'vol', () => this.snd.setVolume(S.vol));
      const Q = ['low', 'medium', 'high', 'ultra'], q = $('o-quality');
      q.value = Math.max(0, Q.indexOf(S.quality));
      q.addEventListener('input', () => { S.quality = Q[+q.value]; this.R.dyn = 1; this.R.setQuality(S.quality); this.save(); });
      sw('o-grip', 'grip', 'toggle', 'hold', () => { if (this.player) this.player.gripMode = S.grip; });
      sw('o-invert', 'invert', 1, 0); sw('o-calm', 'calm', 0, 1); sw('o-marks', 'marks', 1, 0);
      $('keys').innerHTML = WASD + GAP + K('Space') + GAP + K('Shift') + GAP + MS('l') + MS('r') + GAP + K('Tab') + GAP + K('V');
      $('keys').setAttribute('aria-label', 'Controls: W A S D move, Space jump, Shift crouch, mouse buttons are the hands, Tab map, V view');
      $('title-cue').innerHTML = MS('l');
      $('s-title').addEventListener('click', () => this.begin());
      $('b-resume').addEventListener('click', () => this.begin());
      $('b-abandon').addEventListener('click', () => { if (this.state === 'pause') { this.state = 'play'; this.player.die('fall', 0); this.player.events.length = 0; this.snd.suspend(false); this.onDeath({ cause: 'gave' }); } });
      // anywhere on the end screen starts the next attempt, once it has had a moment to be seen
      $('s-over').addEventListener('click', () => this.again());
    }

    again() {
      if (this.state !== 'over' || this.clock - this.overAt < 0.6) return;
      this.newRun(); this.begin();
    }

    show(id) {
      for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id);
      $('hud').classList.toggle('on', !id);
      if (id) { const b = $(id).querySelector('.btn.prime') || $(id); setTimeout(() => b.focus({ preventScroll: true }), 30); }
    }

    begin() {
      this.snd.start(); this.snd.suspend(false);
      this.wantPlay = true;
      if (this.free) { this.play(); return; }
      this.lock();
    }

    lock() {
      const c = this.canvas, fail = () => this.lockFailed();
      const plain = () => { try { const q = c.requestPointerLock(); if (q && q.catch) q.catch(fail); } catch (e) { fail(); } };
      if (this.noRaw) { plain(); return; }
      // raw mouse input is not offered everywhere: where it is refused, ask without it and remember
      try {
        const p = c.requestPointerLock({ unadjustedMovement: true });
        if (p && p.catch) p.catch(() => { this.noRaw = true; plain(); });
      } catch (e) { this.noRaw = true; plain(); }
    }

    // the browser will not re-capture the mouse for a moment after Esc: hold the resume button back instead of explaining
    holdResume(ms) { const b = $('b-resume'); b.classList.add('wait'); clearTimeout(this.waitT); this.waitT = setTimeout(() => b.classList.remove('wait'), ms); }

    lockFailed() {
      if (this.locked) return;
      if (this.everLocked) { this.holdResume(900); return; }
      // no pointer capture here: fall back to free mouse look
      this.free = true;
      if (this.wantPlay) this.play();
    }

    play() {
      this.wantPlay = false;
      if (this.state === 'over' || this.state === 'won') return;
      const first = this.state === 'title' || this.state === 'ready';
      this.state = this.player.mode === 'dead' ? 'dead' : this.trans ? 'transition' : 'play';
      this.show(null);
      this.canvas.focus({ preventScroll: true });
      if (first || this.fresh) { this.fresh = false; this.fade = 1; this.fadeTo = 0; this.fadeRate = 0.9; this.fadeCol = [0, 0, 0]; if (!this.meta.learned.move) this.hint('move', 9); }
    }

    pause() {
      if (this.state !== 'play' && this.state !== 'transition') return;
      this.state = 'pause';
      for (const k in this.held) this.held[k] = false;
      this.snd.suspend(true);
      this.show('s-pause');
    }

    bind() {
      const doc = document;
      root.addEventListener('resize', () => this.resize());
      doc.addEventListener('pointerlockchange', () => {
        this.locked = doc.pointerLockElement === this.canvas;
        // a capture that arrives after a refused first request ends the free-mouse fallback
        if (this.locked) { this.everLocked = true; this.free = false; if (this.wantPlay || this.state === 'pause') this.play(); }
        else if (this.state === 'play' || this.state === 'transition') { this.pause(); this.holdResume(1300); }
        else if (this.state === 'dead') { /* stay; the death card will come */ }
      });
      doc.addEventListener('pointerlockerror', () => this.lockFailed());
      doc.addEventListener('keydown', (e) => {
        const k = KEYS[e.code], playing = this.state === 'play' || this.state === 'transition' || this.state === 'dead';
        if (e.code === 'Tab' || e.code === 'KeyM') { if (playing || this.state === 'pause') { e.preventDefault(); if (!e.repeat) this.map(e.code === 'KeyM' ? !this.mapOn : true); } return; }
        if (e.code === 'Escape' && this.free && playing) { this.pause(); return; }
        if (e.code === 'KeyV' && (playing || this.state === 'pause')) { if (!e.repeat) { this.set.view = this.set.view === 'ots' ? 'fp' : 'ots'; this.save(); } return; }
        // a fall should cost seconds, not a trip to the mouse: R or Enter starts the next attempt
        const go = !e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === (this.state === 'title' ? 'Space' : 'KeyR'));
        if (go && this.state === 'over') { e.preventDefault(); this.again(); return; }
        if (go && this.state === 'title') { e.preventDefault(); this.begin(); return; }
        if (!playing) return;
        if (k) { e.preventDefault(); if (!e.repeat) { this.held[k] = true; this.latch[k] = true; } }
      });
      doc.addEventListener('keyup', (e) => {
        if (e.code === 'Tab') { this.map(false); return; }
        const k = KEYS[e.code]; if (k) this.held[k] = false;
      });
      root.addEventListener('blur', () => { for (const k in this.held) this.held[k] = false; this.map(false); });
      doc.addEventListener('mousedown', (e) => {
        if (this.state !== 'play' || !(this.locked || this.free)) return;
        if (this.free && e.target !== this.canvas) return;
        const k = e.button === 0 ? 'hl' : e.button === 2 ? 'hr' : null;
        if (k) { this.held[k] = true; this.latch[k] = true; e.preventDefault(); }
      });
      doc.addEventListener('mouseup', (e) => { const k = e.button === 0 ? 'hl' : e.button === 2 ? 'hr' : null; if (k) this.held[k] = false; });
      doc.addEventListener('contextmenu', (e) => e.preventDefault());
      let lastBig = 0;
      doc.addEventListener('mousemove', (e) => {
        if (!(this.locked || (this.free && (this.state === 'play' || this.state === 'transition')))) return;
        if (this.state === 'pause' || this.state === 'over' || this.state === 'won') return;
        let mx = e.movementX || 0, my = e.movementY || 0;
        // some browsers emit one huge bogus delta when the lock re-centres
        const big = Math.abs(mx) + Math.abs(my);
        if (big > 500 && lastBig < 120) { lastBig = big; return; }
        lastBig = big;
        const k = 0.0021 * this.set.sens;
        this.yaw -= mx * k;
        this.pitch = clamp(this.pitch - my * k * (this.set.invert ? -1 : 1), -1.52, 1.52);
      });
    }

    resize() {
      const w = root.innerWidth || 2, h = root.innerHeight || 2;
      this.R.resize(w, h, root.devicePixelRatio || 1);
      this.vw = w; this.vh = h;
    }

    // ---------------------------------------------------------------- hints
    hint(id, secs) {
      if (!HINT[id]) return;
      if (this.hintId === id) { this.hintUntil = Math.max(this.hintUntil, this.clock + (secs || 5)); return; }
      const el = $('hint');
      el.innerHTML = HINT[id]; el.classList.add('on');
      this.hintId = id; this.hintUntil = this.clock + (secs || 5); this.hintMin = this.clock + 2.5;
    }
    unhint() { if (this.hintId) { $('hint').classList.remove('on'); this.hintId = null; } }
    learn(what) {
      const L = this.meta.learned;
      for (const id in TEACH) if (TEACH[id] === what && (this.hintId === id || this.shown[id])) { L[id] = (L[id] || 0) + 1; if (this.hintId === id && this.clock > this.hintMin) this.hintUntil = Math.min(this.hintUntil, this.clock + 1.2); }
    }

    // ---------------------------------------------------------------- sim
    tick() {
      const pl = this.player, inp = this.inp, h = this.held, la = this.latch;
      if (this.state === 'play') {
        inp.mx = (h.r ? 1 : 0) - (h.l ? 1 : 0); inp.mz = (h.f ? 1 : 0) - (h.b ? 1 : 0);
        inp.jumpPressed = !!la.jump; inp.jump = !!(h.jump || la.jump);
        inp.crouchPressed = !!la.crouch; inp.crouch = !!(h.crouch || la.crouch);
        inp.grabPressed[0] = !!la.hl; inp.grab[0] = !!(h.hl || la.hl);
        inp.grabPressed[1] = !!la.hr; inp.grab[1] = !!(h.hr || la.hr);
      } else {
        inp.mx = 0; inp.mz = this.state === 'transition' && this.trans && this.trans.phase === 0 ? 1 : 0; inp.jump = inp.jumpPressed = inp.crouch = inp.crouchPressed = false;
        inp.grab[0] = inp.grab[1] = inp.grabPressed[0] = inp.grabPressed[1] = false;
      }
      for (const k in la) la[k] = false;
      inp.yaw = this.yaw; inp.pitch = this.pitch; inp.camR = this.boom.r; inp.camU = this.boom.u; inp.camB = this.boom.b; inp.camToe = this.boom.toe;
      this.camPY = pl.eye.y + pl.stepOff;
      pl.tick(DT, inp);
      this.camY = pl.eye.y + pl.stepOff;
      for (const e of pl.events) this.onEvent(e);
      pl.events.length = 0;
      // the knee spring steps with the sim and is interpolated with the eye, so an impact and its give land on the same frame
      this.dipP = this.fx.dip.x; spring(this.fx.dip, 0, 13, 0.6, DT);
      if (this.state === 'play') {
        this.run.t += DT;
        if (!this.meta.learned.move && (inp.mx || inp.mz) && this.run.t > 3) { this.meta.learned.move = 1; }
        this.checkGates();
      }
    }

    onEvent(e) {
      const fx = this.fx, pl = this.player;
      this.snd.event(e, pl);
      switch (e.type) {
        case 'jump': fx.dip.v -= 1.1; this.learn('jump'); break;
        case 'land': {
          // carry a third of the fall into the knees, so the eye decelerates instead of stopping dead
          fx.dip.v -= clamp(e.v * 0.34, 0.2, 4.6) * (e.roll ? 1.15 : 1);
          if (e.roll) { fx.pit.v -= 3.2; this.learn('roll'); }
          if (e.hard) { fx.shake = 0.6; fx.ab = 0.8; fx.pulse = 1; }
          break; }
        case 'kick': fx.dip.v += 0.55; fx.pit.v += 0.6; this.learn('kick'); break;
        case 'wallrunStart': this.learn('wallrunStart'); break;
        case 'wallJump': fx.fov.v += 26; fx.dip.v -= 1.1; break;
        case 'slideStart': this.learn('slideStart'); fx.dip.v -= 0.3; break;
        case 'grab': {
          const sp = e.speed || 0;
          if (sp > 2.5) { fx.dip.v -= Math.min(sp * 0.075, 1.3); fx.roll.v += e.hand * Math.min(sp * 0.03, 0.5); if (sp > 9) { fx.shake = 0.3; fx.ab = 0.4; } }
          else fx.dip.v -= 0.06;
          this.learn('grab');
          break; }
        case 'slip': fx.shake = 0.4; fx.pulse = 0.8; break;
        case 'dyno': fx.fov.v += 22 + 26 * e.charge; fx.dip.v -= 1.5; this.learn('dyno'); break;
        case 'mantleEnd': fx.dip.v -= 0.25; break;
        case 'exhaust': fx.pulse = 1; break;
        case 'die': this.onDeath(e); break;
      }
    }

    checkGates() {
      const pl = this.player, p = pl.pos;
      for (const g of this.level.gates) {
        const dx = p.x - g.x, dz = p.z - g.z;
        if (g.lamp) { if (Math.hypot(dx, dz) < g.hw && p.y > g.y - 0.5 && p.y < g.y + g.h) this.win(); continue; }
        const along = dx * g.fx + dz * g.fz, lat = dx * g.fz - dz * g.fx;
        if (Math.abs(along) < 0.4 && Math.abs(lat) < g.hw && p.y > g.y - 0.4 && p.y < g.y + g.h) { this.enter(g); return; }
      }
    }

    enter(g) {
      if (this.trans) return;
      const c = PA.EXIT[g.road].color;
      this.trans = { g, phase: 0, t: 0 };
      this.state = 'transition';
      this.fadeCol = [lerp(c[0], 1, 0.55), lerp(c[1], 1, 0.55), lerp(c[2], 1, 0.55)]; this.fadeTo = 1; this.fadeRate = 2.2;
      if (g.road === 'hidden') { this.meta.hidden[this.level.place.id] = 1; }
      this.snd.swell(true);
      this.unhint();
    }

    win() {
      if (this.state !== 'play') return;
      this.state = 'won';
      this.fadeCol = [1, 0.93, 0.8]; this.fadeTo = 1; this.fadeRate = 0.5;
      this.snd.finale();
      this.meta.lit++; this.meta.attempts++;
      const n = this.run.path.length;
      if (!this.meta.best || n < this.meta.best) this.meta.best = n;
      this.save();
      this.endT = this.clock + 3.2;
    }

    onDeath(e) {
      if (this.state === 'dead' || this.state === 'over') return;
      this.state = 'dead';
      this.deathCause = e.cause; this.deadY = this.camY;
      this.meta.attempts++; this.save();
      this.fx.shake = e.cause === 'abyss' ? 0 : 1; this.fx.ab = 1.5;
      this.endT = this.clock + (e.cause === 'gave' ? 0.6 : 2.5);
      this.unhint();
      if (e.cause === 'gave') this.snd.shatter('fall');
    }

    // one end screen: how high (or how long, if you topped out), the map, and a way to go again
    showOver(won) {
      this.state = 'over'; this.overAt = this.clock;
      const el = $('over-score'), pl = this.player;
      el.classList.toggle('won', won);
      $('s-over').classList.toggle('won', won);
      el.innerHTML = won ? fmtTime(this.run.t) : Math.round(this.level.place.alt + pl.stats.maxY - this.baseY) + '<small>m</small>';
      $('over-map').innerHTML = this.mapSvg(!won);
      if (document.pointerLockElement) document.exitPointerLock();
      this.show('s-over');
    }

    // ---------------------------------------------------------------- map
    mapSvg(fell) {
      const m = this.meta, here = this.level.place.id, path = this.run.path;
      let edges = '', nodes = '';
      const seenNode = {};
      for (const id in PA.PLACES) {
        const P = PA.PLACES[id]; if (!m.seen[id]) continue;
        seenNode[id] = 1;
        for (const kind of ['low', 'high', 'hidden']) {
          const ex = P[kind]; if (!ex || !ex.to) continue;
          if (kind === 'hidden' && !m.hidden[id]) continue;
          seenNode[ex.to] = seenNode[ex.to] || 2;
          const a = NODES[id], b = NODES[ex.to];
          const col = kind === 'low' ? '#f0a650' : kind === 'high' ? '#a8d4ff' : '#b99aff';
          const walked = path.some((p, i) => p === id && path[i + 1] === ex.to);
          const bow = Math.abs(a[0] - b[0]) < 1 && a[1] - b[1] > 100 ? 70 : 0;
          const d = bow ? 'M' + a[0] + ' ' + a[1] + ' Q' + (a[0] + bow) + ' ' + (a[1] + b[1]) / 2 + ' ' + b[0] + ' ' + b[1] : 'M' + a[0] + ' ' + a[1] + ' L' + b[0] + ' ' + b[1];
          edges += '<path class="edge" d="' + d + '" stroke="' + col + '" stroke-opacity="' + (walked ? 1 : 0.5) + '"' + (kind === 'hidden' ? ' stroke-dasharray="1.5 5" stroke-linecap="round"' : kind === 'high' ? ' stroke-dasharray="7 4"' : '') + (walked ? ' stroke-width="2.2"' : '') + '/>';
        }
      }
      for (const id in NODES) {
        const n = NODES[id], s = seenNode[id], r = id === 'summit' ? 7 : 5;
        // a level you have stood in takes its own colour; one you have only seen a door to is a ring; the rest are specks
        const c = PA.PLACES[id].look.horizon, col = 'rgb(' + c.map((v) => Math.round(lerp(v, 1, 0.3) * 255)).join(',') + ')';
        const style = s === 1 ? 'stroke:' + col + (path.indexOf(id) >= 0 || (id === 'summit' && m.lit) ? ';fill:' + col : '') : s ? 'stroke:var(--dim)' : '';
        nodes += '<circle class="node" cx="' + n[0] + '" cy="' + n[1] + '" r="' + (s ? r : 2) + '" style="' + style + '"/>';
        if (id === here) nodes += '<circle class="halo' + (fell ? ' fell' : '') + '" cx="' + n[0] + '" cy="' + n[1] + '" r="' + (r + 5) + '"/>';
      }
      return '<svg class="mapsvg" viewBox="60 10 280 440" role="img" aria-label="Map of the building">' + edges + nodes + '</svg>';
    }

    map(on) {
      if (on === this.mapOn) return;
      this.mapOn = on;
      if (on) $('map-svg').innerHTML = this.mapSvg();
      $('map').classList.toggle('on', !!on); $('hud').classList.toggle('under', !!on);
    }

    // ---------------------------------------------------------------- frame
    frame(now) {
      root.requestAnimationFrame(this.frame);
      if (this.manual) return;
      const t = now / 1000;
      let dt = t - this.last; this.last = t;
      if (!(dt > 0)) return;
      const raw = dt;
      dt = Math.min(dt, 0.1);
      this.advance(dt);
      // drop resolution if this machine is struggling (never while paused or loading)
      if (this.state === 'play' && raw < 0.2) {
        this.slow += (raw - this.slow) * 0.03; this.slowN++;
        if (this.slowN > 150 && this.slow > 1 / 48 && this.R.dyn > 0.5) { this.R.dyn = Math.max(0.5, this.R.dyn * 0.82); this.slowN = 0; this.resize(); }
      } else this.slowN = 0;
    }

    advance(dt) {
      this.clock += dt;
      const st = this.state, sim = st === 'play' || st === 'dead' || st === 'transition' || st === 'won';
      if (sim) {
        this.acc += dt; let n = 0;
        while (this.acc >= DT && n < 14) { this.tick(); this.acc -= DT; n++; }
        if (n === 14) this.acc = 0;
      }
      // transitions
      if (this.trans) {
        const tr = this.trans; tr.t += dt;
        if (tr.phase === 0 && this.fade > 0.985) {
          this.loadPlace(tr.g.dest);
          tr.phase = 1; this.fadeTo = 0; this.fadeRate = 0.75; this.acc = 0;
          this.state = this.state === 'pause' ? 'pause' : 'play'; this.trans = null;
          this.snd.swell(false);
          this.last = root.performance.now() / 1000;
        }
      }
      if ((st === 'dead' || st === 'won') && this.clock > this.endT) { this.showOver(st === 'won'); }
      this.draw(dt, sim ? this.acc / DT : 1);
    }

    draw(dt, alpha) {
      const pl = this.player, fx = this.fx, R = this.R, cam = R.camera, st = this.state, calm = this.set.calm ? 0.25 : 1;
      const playing = st === 'play' || st === 'transition';
      // eye
      let ex = lerp(pl.prevEye.x, pl.eye.x, alpha), ey = lerp(this.camPY, this.camY, alpha), ez = lerp(pl.prevEye.z, pl.eye.z, alpha);
      let yaw = this.yaw, pitch = this.pitch;
      if (st === 'title') { yaw = this.level.spawn.yaw + Math.sin(this.clock * 0.07) * 0.5; pitch = 0.16 + 0.05 * Math.sin(this.clock * 0.11); ey += 0.2; }
      const sp = Math.hypot(pl.vel.x, pl.vel.z), grounded = pl.onGround && pl.mode === 'loco';
      // springs
      spring(fx.pit, 0, 11, 0.75, dt);
      const dip = lerp(this.dipP || 0, fx.dip.x, alpha);
      let rollT = 0;
      if (pl.mode === 'wallrun' && pl.wr) rollT = pl.wr.side * 0.15;
      else if (grounded) rollT = -this.inp.mx * 0.014 * (sp / 7) + (pl.sliding ? 0.05 : 0);
      spring(fx.roll, rollT * calm, 9, 0.85, dt);
      const fovT = (6.5 * smoothstep(0, 1, pl.momentum) + (pl.mode === 'wallrun' ? 4 : 0) + clamp((-pl.vel.y - 9) / 14, 0, 1) * 8 + (pl.sliding ? 3 : 0) - (pl.charging ? 3 * pl.charge : 0)) * calm;
      spring(fx.fov, fovT, 6.5, 1, dt);
      fx.ground += ((grounded && !pl.sliding ? 1 : 0) - fx.ground) * (1 - Math.exp(-10 * dt));
      // the eye bobs with the legs: lowest, and nearest the standing foot, at mid-stance
      const bob = Math.PI * (R.body.gait - R.body.duty), run = clamp(sp / PA.TUNE.sprintSpeed, 0, 1) * fx.ground * calm;
      const bobY = -Math.cos(bob * 2) * 0.016 * run, bobX = -Math.cos(bob) * 0.011 * run;
      fx.shake = Math.max(0, fx.shake - dt * 2.6); fx.ab = Math.max(0, fx.ab - dt * 2.2); fx.pulse = Math.max(0, fx.pulse - dt * 1.5);
      const shk = fx.shake * fx.shake * 0.05 * calm;
      // out of the eye, or back into it
      this.viewK = st === 'title' ? 0 : clamp(this.viewK + (this.set.view === 'ots' ? dt : -dt) * 3.4, 0, 1);
      const outside = smoothstep(0, 1, this.viewK), inside = 1 - outside;
      let roll = (fx.roll.x + PA.noise1(this.clock * 31) * shk) * (1 - 0.6 * outside), dy = dip * (this.set.calm ? 0.5 : 1) + bobY + PA.noise1(this.clock * 37 + 5) * shk;
      // the fall: from inside, the eye goes down with the body; from outside it stays to watch
      const shattered = pl.mode === 'dead' && this.deathCause !== 'abyss';
      if (shattered) {
        const k = PA.easeOutCubic(clamp(pl.deadT / 0.55, 0, 1)) * inside;
        ey = lerp(ey, this.deadY, outside); dy -= k * (pl.eyeOff - 0.22); roll += k * 1.25; pitch = lerp(pitch, -0.2, k);
      }
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), spt = Math.sin(pitch);
      this.eye.set(ex + cy * bobX, ey + dy, ez - sy * bobX);
      this.fwd.set(-sy * cp, spt, -cy * cp); this._right.set(cy, 0, -sy); this._up.set(sy * spt, cp, cy * spt);
      this.shoulderCamera(outside, dt);
      cam.position.set(ex + cy * bobX * inside, ey + dy - bobY * outside, ez - sy * bobX * inside).add(this.camOff); // only the eye bobs
      const aim = this._aim.copy(this.fwd).addScaledVector(this.camOff, -this.boom.toe), turned = this.boom.toe > 0;
      cam.rotation.set((turned ? Math.atan2(aim.y, Math.hypot(aim.x, aim.z)) : pitch) + fx.pit.x * 0.08, turned ? Math.atan2(-aim.x, -aim.z) : yaw, roll);
      const fov = this.set.fov + fx.fov.x;
      if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
      cam.updateMatrixWorld();

      // where would each hand land?
      if (playing && this.set.marks) {
        for (let i = 0; i < 2; i++) {
          const h = pl.hands[i]; let c = null;
          if (pl.mode !== 'mantle' && pl.mode !== 'dead' && h.state !== 'reach' && !pl.exhausted) {
            c = pl.findGrip(h, true, true);
            if (c && h.state === 'grip' && h.hold && Math.hypot(c.x - h.hold.x, c.y - h.hold.y, c.z - h.hold.z) < 0.3) c = null;
          }
          this.cand[i] = c;
          this.marks[i] = c && h.state === 'free' ? c : null;
        }
      } else { this.marks[0] = this.marks[1] = this.cand[0] = this.cand[1] = null; }

      // fades
      const fr = this.fadeRate || 1;
      this.fade += clamp(this.fadeTo - this.fade, -fr * dt, fr * dt);
      let fade = this.fade, fadeCol = this.fadeCol, crack = 0;
      if (pl.mode === 'dead') {
        if (this.deathCause === 'abyss') { fade = Math.max(fade, smoothstep(0.0, 1.1, pl.deadT)); const a = this.level.place.look.abyss; fadeCol = [a[0] * 0.5, a[1] * 0.5, a[2] * 0.5]; }
        else { crack = smoothstep(0, 0.12, pl.deadT) * inside; fade = Math.max(fade, smoothstep(0.9, 2.3, pl.deadT) * 0.94); fadeCol = [0, 0, 0]; }
      }
      const low = pl.mode === 'dead' ? 0 : clamp((0.32 - pl.stamina) / 0.32, 0, 1);
      const beat = low > 0 ? 0.5 + 0.5 * Math.sin(this.clock * lerp(5, 11, low)) : 0;
      R.frame(this.lastS = {
        dt, time: this.clock, player: pl, eye: this.eye, yaw, pitch, alpha, fwd: this.fwd, bodyVisible: st !== 'title' && (outside > 0 || (pl.mode !== 'dead' && st !== 'won')), shattered,
        distress: low * 0.8, pulse: fx.pulse * 0.6 + low * beat * 0.5, fade, fadeCol, ab: fx.ab * 0.05, crack, marks: this.marks,
        flame: pl.mode === 'dead' ? 0 : 0.15 + 0.85 * pl.stamina,
      });
      this.hud(dt, low);
      this.snd.update(dt, { speed: sp, vy: pl.vel.y, air: !pl.onGround && pl.mode === 'loco', wallrun: playing && pl.mode === 'wallrun', sliding: playing && pl.sliding, stamina: pl.stamina, hanging: pl.mode === 'hang', coil: pl.charging ? pl.charge : 0, gate: this.gateNear || 0, dead: pl.mode === 'dead' || st === 'over' });
    }

    // the share (0…1) of a camera move that is clear, keeping OTS.margin. stop.axis: the way whatever stopped it faces
    roomFor(x, y, z, dx, dy, dz, stop) {
      const w = this.level.world, len = Math.hypot(dx, dy, dz), r = this._right, u = this._up, hit = this._hit, k = (len + OTS.margin) / len;
      let best = 1;
      if (stop) stop.axis = -1;
      if (len < 1e-3) return 1;
      for (const [a, b] of VIEW_PROBES) {
        const t = w.raycast(x + r.x * a + u.x * b, y + u.y * b, z + r.z * a + u.z * b, dx * k, dy * k, dz * k, hit);
        if (t > 1 || t <= 0) continue; // nothing in the way, or a corner already inside something, which says nothing of the way
        const share = Math.max(0, t * (len + OTS.margin) - OTS.margin) / len;
        if (share < best) { best = share; if (stop) stop.axis = hit.axis; }
      }
      return best;
    }

    // sets this.camOff (eye → camera): up, to one side, then back, as far as there is room for each
    shoulderCamera(outside, dt) {
      const bm = this.boom, e = this.eye, r = this._right, ease = 1 - Math.exp(-5 * dt);
      this.camOff.set(0, 0, 0); bm.r = bm.u = bm.b = 0;
      if (outside <= 0) { bm.up = bm.back = bm.sloped = 1; bm.side = bm.shoulder; bm.roomToSee = true; bm.toe = 0; return; }
      const up = OTS.up * this.roomAbove(e, ease);
      this.pickShoulder(e.x, e.y + up, e.z, ease);
      const side = OTS.side * bm.side;
      const sloped = this.roomBehind(e.x + r.x * side, e.y + up, e.z + r.z * side, ease, 1 - Math.exp(-16 * dt));
      this.swingBoomOut(outside, up, side, sloped);
      this.lookInAtWhatTheEyeSees(1 - Math.exp(-8 * dt));
    }

    // the crosshair's line meets the eye's where the eye's meets the world, so the crosshair is on what the climber looks at
    lookInAtWhatTheEyeSees(ease) {
      const bm = this.boom, e = this.eye, f = this.fwd, far = 60;
      const t = this.level.world.raycast(e.x, e.y, e.z, f.x * far, f.y * far, f.z * far);
      const toe = t > 0 && t <= 1 ? 1 / Math.max(OTS.meet, t * far) : 0;
      bm.toe += (toe - bm.toe) * ease;
    }

    roomAbove(e, ease) {
      const bm = this.boom, above = this.roomFor(e.x, e.y, e.z, 0, OTS.up, 0);
      return (bm.up = Math.min(above, bm.up + (above - bm.up) * ease)); // room is given up at once and taken back slowly
    }

    // it steps out to the side in its first 0.35 m behind the eye, so the head enters and leaves by the frame's edge
    swingBoomOut(outside, up, side, sloped) {
      const bm = this.boom, f = this.fwd, r = this._right, off = this.camOff;
      const back = OTS.back * outside * bm.back, ax = -f.x * back, ay = -f.y * OTS.back * outside * Math.min(bm.back, sloped), az = -f.z * back;
      const away = smoothstep(0, 0.35, Math.hypot(ax, ay, az));
      off.set(r.x * side * away + ax, up * away + ay, r.z * side * away + az);
      bm.r = off.dot(r); bm.u = off.dot(this._up); bm.b = -off.dot(f);
    }

    // the right shoulder, or the left when a wall takes the right's room (and back the same way)
    pickShoulder(x, y, z, ease) {
      const bm = this.boom, dx = this._right.x * OTS.side, dz = this._right.z * OTS.side;
      const right = this.roomFor(x, y, z, dx, 0, dz), left = this.roomFor(x, y, z, -dx, 0, -dz);
      if (bm.shoulder > 0 ? right < 0.6 && left > right + 0.3 : left < 0.6 && right > left + 0.3) bm.shoulder = -bm.shoulder;
      bm.side = clamp(bm.side + ((bm.shoulder > 0 ? right : -left) - bm.side) * ease, -left, right);
    }

    // how far back there is room for: along the look, and where a floor or ceiling stops that, on along it, level. Returns the share along the look
    roomBehind(x, y, z, ease, fast) {
      const bm = this.boom, f = this.fwd, stop = this._stop, bx = -f.x * OTS.back, by = -f.y * OTS.back, bz = -f.z * OTS.back;
      const k = this.roomFor(x, y, z, bx, by, bz, stop), rest = 1 - k;
      const total = k < 1 && stop.axis === 1 ? k + rest * this.roomFor(x + bx * k, y + by * k, z + bz * k, bx * rest, 0, bz * rest) : k;
      // too near behind to see the climber from: it stays in the eye
      bm.roomToSee = total * OTS.back >= OTS.minBack + (bm.roomToSee ? 0 : 0.25);
      bm.back = Math.min(total, bm.back + ((bm.roomToSee ? total : 0) - bm.back) * (bm.roomToSee ? ease : fast));
      return (bm.sloped = Math.min(k, bm.sloped + (k - bm.sloped) * ease));
    }

    hud(dt, low) {
      const pl = this.player, st = this.state;
      if (st !== 'play' && st !== 'transition') return;
      // stamina ring
      const C = 2 * Math.PI * 21, ring = $('st-ring');
      ring.style.strokeDasharray = C.toFixed(1); ring.style.strokeDashoffset = (C * (1 - pl.stamina)).toFixed(1);
      ring.style.stroke = pl.exhausted ? '#e8694c' : pl.stamina > 0.5 ? '#ece5d6' : pl.stamina > 0.25 ? '#f0a650' : '#e8694c';
      $('st-wrap').style.opacity = pl.stamina < 0.995 || pl.mode === 'hang' ? 1 : 0;
      const C2 = 2 * Math.PI * 26.5, coil = $('coil');
      coil.style.strokeDasharray = (pl.charging ? C2 * pl.charge * 0.999 : 0).toFixed(1) + ' ' + C2.toFixed(1);
      // hands
      for (let i = 0; i < 2; i++) {
        const h = pl.hands[i], g = $(i ? 'pips-r' : 'pips-l'), c = this.cand[i];
        let n = 0, lit = false, cls = 2, two = false;
        if (h.state === 'grip' && h.hold) { n = h.hold.cls + 1; lit = true; cls = h.hold.cls; two = h.hold.two; }
        else if (h.state === 'reach' && h.hold) { n = h.hold.cls + 1; cls = h.hold.cls; two = h.hold.two; }
        else if (c) { n = c.cls + 1; cls = c.cls; two = c.two; }
        g.setAttribute('color', cls === 2 ? '#ece5d6' : cls === 1 ? '#f0a650' : '#e8694c');
        for (let k = 0; k < 3; k++) {
          const p = g.children[k];
          p.setAttribute('class', 'pip' + (k < n ? (lit ? ' lit' : ' ghost') : ''));
          const w = two ? 3.5 : 7; if (+p.getAttribute('width') !== w) { p.setAttribute('width', w); p.setAttribute('x', i ? 31 : -38 + (7 - w)); }
        }
      }
      const feet = $('feet');
      if (pl.mode === 'hang' && pl.feet !== 'none' && pl.feet !== 'ground') { feet.style.opacity = pl.feet === 'ledge' ? 0.95 : 0.55; feet.style.strokeDasharray = pl.feet === 'ledge' ? 'none' : '2 4'; feet.style.stroke = pl.feet === 'ledge' ? (pl.feetCls === 2 ? '#ece5d6' : pl.feetCls === 1 ? '#f0a650' : '#e8694c') : '#ece5d6'; }
      else feet.style.opacity = 0;

      // slow UI work at ~8 Hz
      this.uiT = (this.uiT || 0) - dt;
      if (this.uiT <= 0) {
        this.uiT = 0.12;
        // position hints
        if (pl.mode === 'loco' && this.clock > this.hintUntil - 0.5) {
          for (const hn of this.level.hints) {
            if (this.shown[hn.id] || (this.meta.learned[hn.id] || 0) >= 3) continue;
            if (Math.hypot(pl.pos.x - hn.x, pl.pos.z - hn.z) < hn.r && Math.abs(pl.pos.y + 1 - hn.y) < 1.6) { this.shown[hn.id] = 1; this.hint(hn.id, 8); break; }
          }
        }
        if (this.hintId && this.clock > this.hintUntil) this.unhint();
      }

      // how close the nearest door is (the sound leans on it)
      let near = 0;
      for (const g of this.level.gates) if (!g.lamp) near = Math.max(near, 1 - smoothstep(4, 30, Math.hypot(g.x - pl.pos.x, g.y - pl.pos.y, g.z - pl.pos.z)));
      this.gateNear = near;
    }
  }

  function boot() {
    if (!root.THREE) { const f = $('fatal'); f.style.display = 'flex'; f.textContent = 'The renderer could not be loaded. Check your connection and reload.'; $('screens').style.display = 'none'; return; }
    try {
      const g = new Game();
      PA.game = g;
      // hooks for automated checks
      PA.debug = {
        begin() { g.manual = true; g.free = true; g.wantPlay = true; g.play(); },
        step(n, dtRender) { for (let i = 0; i < n; i++) g.advance(dtRender || 1 / 60); },
        key(k, down) { g.held[k] = !!down; if (down) g.latch[k] = true; },
        look(yaw, pitch) { g.yaw = yaw; g.pitch = pitch; },
        tp(x, y, z) { const p = g.player; p.pos.x = x; p.pos.y = y; p.pos.z = z; p.vel.x = p.vel.y = p.vel.z = 0; p.syncEye(); p.prevEye.x = p.eye.x; p.prevEye.y = p.eye.y; p.prevEye.z = p.eye.z; g.camPY = g.camY = p.eye.y; },
        place(id) { g.loadPlace(id); g.fade = 0; g.fadeTo = 0; },
        // re-render the last frame from outside the body
        view(px, py, pz, tx, ty, tz, fov) { const c = g.R.camera; c.position.set(px, py, pz); c.lookAt(tx, ty, tz); c.fov = fov || 40; c.updateProjectionMatrix(); c.updateMatrixWorld(); const s = Object.assign({}, g.lastS, { dt: 0, marks: [null, null], distress: 0, pulse: 0 }); g.R.frame(s); c.rotation.order = 'YXZ'; },
        hand(i) { const h = g.R.hands.hands[i]; return [h.pos.x, h.pos.y, h.pos.z]; },
        run(seed) { g.manual = true; g.newRun(seed); g.free = true; g.wantPlay = true; g.play(); g.fade = 0; g.fadeTo = 0; },
        info() { const p = g.player; return { state: g.state, mode: p.mode, pos: [p.pos.x, p.pos.y, p.pos.z], stamina: p.stamina, ground: p.onGround, hands: p.hands.map((h) => h.state), place: g.level.place.id }; },
      };
    } catch (e) {
      const f = $('fatal'); f.style.display = 'flex'; f.textContent = 'This browser could not start the renderer (WebGL 2 is required).'; $('screens').style.display = 'none';
      if (root.console) root.console.error(e);
    }
  }
  // three.js normally arrives with the page; if that host is unreachable, try the mirrors before giving up
  function withThree(cb) {
    const urls = ['https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js', 'https://unpkg.com/three@0.160.0/build/three.min.js'];
    const next = () => {
      if (root.THREE || !urls.length) return cb();
      const el = document.createElement('script'); el.src = urls.shift(); el.onload = next; el.onerror = next; document.head.appendChild(el);
    };
    next();
  }
  if (root.document) { const go = () => withThree(boot); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go(); }
})(typeof globalThis !== 'undefined' ? globalThis : this);
