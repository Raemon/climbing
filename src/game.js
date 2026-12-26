// game.js — input, the loop, the camera, the climb, and the little that is drawn over the view. The mountain streams
// in around the climber: each stretch is raised beyond the last one's way on, and the light and the sound drift
// from one stretch's to the next's as you cross between them.
(function (root) {
  'use strict';
  const PA = root.PA;
  const { clamp, lerp, smoothstep } = PA;
  const DT = 1 / 120;
  const $ = (id) => document.getElementById(id);
  const KEY = 'onsight/1', RUN = 'onsight/run';
  // how far back the camera stands from the climber, as a share of its usual distance: the wheel steps it
  const ZOOM_MIN = 0.5, ZOOM_STEP = 0.25, ZOOM_MAX = 3;
  // Prompts are glyphs, not sentences: keys, a mouse with a button filled in, and a chevron for "then".
  const K = (k, cls) => '<kbd' + (cls ? ' class="' + cls + '"' : '') + '>' + k + '</kbd>';
  const MS = (b) => '<svg class="ms ' + b + '" viewBox="0 0 16 24" aria-hidden="true"><rect class="body" x="1" y="1" width="14" height="22" rx="7"/><path class="L" d="M8 1.6A6.4 6.4 0 0 0 1.6 8v2H8z"/><path class="R" d="M8 1.6A6.4 6.4 0 0 1 14.4 8v2H8z"/><path class="split" d="M8 1v9M1 10h14"/></svg>';
  const THEN = '<i class="then"></i>', GAP = '<i class="gap"></i>';
  const WASD = K('W') + K('A') + K('S') + K('D');
  const HINT = {
    move: WASD + MS(''),
    leap: K('Shift') + K('W') + THEN + K('Space'),
    grip: K('Space') + THEN + MS('lr') + THEN + K('W'),
    holds: MS('l') + MS('r') + THEN + K('W'),
    shuffle: MS('lr') + THEN + K('A') + K('D'),
    wallrun: K('Shift') + K('W') + THEN + K('Space') + THEN + K('W', 'hold'),
    walljump: K('Shift') + K('W') + THEN + K('Space') + THEN + MS('') + THEN + K('Space'), // (onto the wall; look across; off it)
    crouch: K('Shift') + K('W') + THEN + K('Ctrl'),
    roll: K('Ctrl'),
    catch: K('Space') + THEN + MS('lr'),
    kick: K('W') + K('Space') + THEN + MS('lr'),
    throw: K('Space', 'hold') + THEN + MS('lr'),
    bar: K('Space') + THEN + MS('lr') + THEN + K('A') + K('D'),
    drop: K('Ctrl'), // (a click will not let go of the last hand holding on)
    crossL: MS('l') + MS('l'), crossR: MS('r') + MS('r'), // (a hold across the other hand: the same button again takes it)
  };
  const TEACH = { leap: 'jump', grip: 'grab', holds: 'grab', shuffle: 'grab', wallrun: 'wallrunStart', walljump: 'wallJump', crouch: 'slideStart', roll: 'roll', catch: 'grab', kick: 'kick', throw: 'dyno', bar: 'grab' };
  // (the hints that come back at every crossing until the move is made: see the position hints)
  const AGAIN = { wallrun: 1, walljump: 1 };
  // (set once the island the build baked for a first visit has been climbed: it is not opened on again)
  const BAKED_KEY = 'onsight/baked/';
  // how far out the rock is shown in full, by the quality asked for (metres)
  const REACH = { low: 44, medium: 56, high: 68, ultra: 88 };
  const KEYS = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', Space: 'jump', ShiftLeft: 'run', ShiftRight: 'run', ControlLeft: 'crouch', ControlRight: 'crouch', KeyC: 'crouch', KeyQ: 'hl', KeyE: 'hr' };

  // the map: where each stretch sits on it, for each world
  const HNODES = { shoals: [200, 438], harbour: [200, 384], h_I_shoals: [200, 438], h_I_harbour: [200, 384], h_I_town: [200, 360], h_hollows: [200, 318], h_I_hollows: [200, 318], h_shrouds: [200, 250], h_crest: [200, 180], h_heights: [200, 108], h_summit: [200, 36] };
  const NODES_F = { f_skerries: [200, 430], f_causeway: [108, 352], f_tors: [292, 352], f_rift: [108, 268], f_clints: [292, 268], f_slabs: [200, 190], f_blocks: [200, 112], f_summit: [200, 36] };

  function loadSave() { try { return JSON.parse(root.localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function writeSave(o) { try { root.localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* storage is a convenience */ } }
  // the run under way, kept as it goes (null: none)
  // (a run made by an older version of its world's generator is not taken up again: its world would not be the same)
  const genOf = (world) => (PA.Worlds.get(world) || {}).gen;
  // what the owner has said of each world on the worlds page (worlds.html): { [id]: { status, rating, note, t } }.
  // A world is finished or a draft as said there, else as its record says (worlds.js); the title marks drafts and skips retired worlds.
  const VERDICTS = 'onsight/worlds';
  function statusOf(id) {
    let v = null;
    try { v = (JSON.parse(root.localStorage.getItem(VERDICTS)) || {})[id]; } catch (e) { /* none said */ }
    const w = PA.Worlds.get(id);
    // (a world that is gone has no status, whatever was once said of it)
    if (!w) return null;
    return v && (v.status === 'finished' || v.status === 'draft') ? v.status : w.status;
  }
  // (what the address asks for: ?world=<id>&seed=<n>&at=<0..1>, a run of that world for trying it, worlds.html)
  function asked() {
    try {
      const q = new root.URLSearchParams(root.location.search), w = q.get('world');
      if (!w || !PA.Worlds.get(w)) return null;
      const s = q.get('seed'), at = q.get('at');
      return { world: w, seed: s !== null && s !== '' && isFinite(+s) ? Math.floor(+s) >>> 0 : (Math.random() * 0x7fffffff) | 0, at: at !== null && at !== '' && isFinite(+at) ? Math.max(0, Math.min(1, +at)) : null };
    } catch (e) { return null; }
  }
  const eraFor = (world, seed) => ((PA.Worlds.get(world) || {}).eras && PA.eraOf ? PA.eraOf(seed) : null);
  function loadRun() { try { const r = JSON.parse(root.localStorage.getItem(RUN)); return r && r.player && PA.Worlds.get(r.world) && r.gen === genOf(r.world) ? r : null; } catch (e) { return null; } }
  function writeRun(o) { try { if (o) root.localStorage.setItem(RUN, JSON.stringify(o)); else root.localStorage.removeItem(RUN); } catch (e) { /* as above */ } }
  const fmtTime = (s) => { const m = Math.floor(s / 60); return m + ':' + String(Math.floor(s % 60)).padStart(2, '0'); };
  const spring = (s, target, omega, zeta, dt) => PA.spring(s, target, omega, zeta, dt);

  class Game {
    constructor(snap) {
      this.snap = snap || null;
      const saved = loadSave();
      const calm = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.perfOn = !!(root.location && /[?&]perf\b/.test(root.location.search || ''));
      this.set = Object.assign({ sens: 1, invert: 0, fov: 74, vol: 0.8, quality: 'high', style: 'ink', calm: calm ? 1 : 0, marks: 1, view: 'first', world: PA.Worlds.default }, saved.set || {});
      // (a climber who last chose a world that is gone, or no longer finished, comes to the usual one)
      if (statusOf(this.set.world) !== 'finished') this.set.world = PA.Worlds.default;
      // (and one who last chose a style that is gone draws in Ink, or from plain Ghostlight in its finer pixels)
      if (!PA.STYLES[this.set.style]) this.set.style = this.set.style === 'ghostlight' ? 'ghostlightFine' : 'ink';
      // (a run asked for by the address is its own: the run kept from another day is left as it was, and so is this one)
      this.asked = asked();
      this.saved = this.asked ? null : loadRun();
      this.meta = Object.assign({ attempts: 0, lit: 0, seen: {}, hidden: {}, learned: {}, best: 0 }, saved.meta || {});
      this.canvas = $('view');
      this.posterEl = $('poster');
      // (tools/poster.js takes the still of the live title itself)
      if (this.posterEl && /[?&]noposter\b/.test((root.location && root.location.search) || '')) this.unposter(true);
      this.R = new PA.Renderer(this.canvas, { quality: this.set.quality, style: this.set.style, climber: 'classic' });
      // (the renderer told the canvas is covered by the poster, where it can be: render.js R.covered)
      if (this.posterEl && 'covered' in this.R) this.R.covered = true;
      // (the climber on the title and the ledge they stand on are made once the title has been drawn: portrait())
      this.selection = null; this.selWanted = true;
      this.snd = new PA.Sound(); this.snd.vol = this.set.vol;
      this.state = 'title';
      this.held = {}; this.latch = {};
      this.inp = { mx: 0, mz: 0, jump: false, jumpPressed: false, crouch: false, crouchPressed: false, letGo: false, run: false, grab: [false, false], grabPressed: [false, false], yaw: 0, pitch: 0 };
      this.cam3 = { d: 2.6, po: 0, init: false, pos: new root.THREE.Vector3(), near: false };
      this.yaw = 0; this.pitch = 0;
      this.locked = false; this.everLocked = false; this.free = false; this.wantPlay = false;
      this.clock = 0; this.acc = 0; this.last = 0;
      this.fx = { dip: { x: 0, v: 0 }, roll: { x: 0, v: 0 }, fov: { x: 0, v: 0 }, pit: { x: 0, v: 0 }, shake: 0, ab: 0, pulse: 0 };
      this.eye = new root.THREE.Vector3(); this.fwd = new root.THREE.Vector3(0, 0, -1); this.camEye = new root.THREE.Vector3();
      this.feel = new PA.Feel();
      this.hintId = null; this.hintUntil = 0; this.hintMin = 0; this.shown = {}; this.hintAgain = {};
      this.marks = [null, null]; this.cand = [null, null];
      this.slow = 0; this.slowN = 0;
      this.fade = 1; this.fadeCol = [0, 0, 0];
      // a run left part way up is taken up again where it was, unless a new one is asked for
      this.ui();
      this.bind();
      this.resize();
      if (this.asked) this.newRun(this.asked.seed, undefined, this.asked.world);
      else if (this.saved) this.newRun(this.saved.seed, undefined, this.saved.world, this.saved); else this.newRun();
      this.syncWorld();
      this.fadeTo = 0;
      this.frame = this.frame.bind(this);
      // (the watcher of stalls, stall.js; and what it wrote down the last times the page stopped, shown for a while)
      try {
        const gl = this.R.r.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
        // (asked for when first said: asking waits on the GPU, here for the programs it has just been given to build)
        let gpu = null;
        Object.defineProperty(this, 'gpu', { configurable: true, get: () => { if (gpu === null) { try { gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)).slice(0, 120) : 'gpu unknown'; } catch (e) { gpu = 'gpu unknown'; } } return gpu; } });
        this.canvas.addEventListener('webglcontextlost', () => { PA.Stall.crumb('WEBGL CONTEXT LOST'); this.perf && this.perf.log.push('onsight: the WebGL context was lost'); if (root.console) root.console.error('onsight: the WebGL context was lost'); });
      } catch (e) { this.gpu = 'gpu unknown'; }
      PA.Stall.start();
      PA.Stall.last().then((a) => {
        this.stalls = a.map(PA.Stall.line);
        for (const l of this.stalls.slice(-4)) if (root.console) root.console.warn('onsight, an earlier stall: ' + l);
        if (a.length) { this.stallNote = this.clock + 25; }
      });
      root.requestAnimationFrame(this.frame);
    }

    // The climber shown on the title, on their ledge (selection.js): made after the title's first frame, when the page
    // has a moment, so the title is not held for it; till then the title shows the land alone.
    portrait() {
      this.selAsked = true;
      const make = (made) => {
        if (!this.selWanted || this.selection) return;
        const S = (this.selection = new PA.Selection(this.R, made));
        S.choose(this.set.climber);
        // (while the poster covers the canvas the renderer draws nothing and builds programs one at a time, R.covered;
        // once the portrait's are built it draws again, under the poster, which goes once the live title is drawn)
        if (this.R.covered && this.R.prepare) this.R.prepare(S.portrait.scene, S.portrait.camera, S.rt).then(() => { this.R.covered = false; }, () => { this.R.covered = false; });
        if (this.region) this.selection.world(this.run, this.region, !this.resume && !(this.asked && this.asked.at !== null));
      };
      // (its ledge made meanwhile by a worker, where there is one: ledgeAway)
      (LEDGE || Promise.resolve(null)).then((made) => { if (root.requestIdleCallback) root.requestIdleCallback(() => make(made), { timeout: 300 }); else root.setTimeout(() => make(made), 50); });
    }

    save() { writeSave({ set: this.set, meta: this.meta }); }

    // the run as it stands, to go on with after the page is closed: the climber exactly, and the rest of the run
    keep() {
      if (!(this.state === 'play' || this.state === 'pause') || this.player.mode === 'dead' || !this.region.settled || this.resume || this.asked) return null;
      const r = this.run, o = { seed: r.seed, world: r.world, gen: genOf(r.world), n: r.n, path: r.path, t: r.t, alt: r.alt, yaw: this.yaw, pitch: this.pitch, shown: this.shown, player: this.player.snapshot() };
      writeRun(o);
      return o;
    }
    forget() { if (!this.asked) writeRun(null); this.saved = null; this.syncRuns(); }

    // ---------------------------------------------------------------- run
    // world: which kind of mountain (the one chosen on the title screen unless named)
    // resume: a kept run to take up again (see keep)
    // (the world chosen on the title; or, on a page whose address asked for one, that one, climb after climb)
    worldNow() { return this.asked ? this.asked.world : this.set.world; }
    newRun(seed, from, world, resume) {
      // (the island made ready while the last climb's end was on the screen, prepare(), if this is the climb it was for)
      let pre = this.next; this.next = null;
      if (pre && (seed !== undefined || resume || (world || this.worldNow()) !== pre.world || this.forceEra)) { if (pre.reg.pool) pre.reg.pool.drop(); pre = null; }
      // (or what was kept from another day of the island the page opens on, or of where a climb was left: snap.js)
      let snap = this.snap; this.snap = null;
      if (snap && (pre || this.forceEra || snap.world !== (world || this.worldNow()) || (resume ? snap.kind !== 'resume' || snap.seed !== resume.seed : snap.kind !== 'open' || seed !== undefined))) snap = null;
      this.run = { seed: pre ? pre.seed : snap ? snap.seed : seed !== undefined ? seed : (Math.random() * 0x7fffffff) | 0, world: world || this.worldNow(), n: this.meta.attempts + 1, path: [], t: 0, alt: 0 };
      if (resume) Object.assign(this.run, { n: resume.n, path: resume.path.slice(), t: resume.t, alt: resume.alt });
      // (the Haar's run is in one era, rolled from its seed, shown on the title screen)
      this.run.era = eraFor(this.run.world, this.run.seed) ? this.forceEra || PA.eraOf(this.run.seed) : null;
      const te = root.document && root.document.getElementById('title-era');
      if (te) te.textContent = this.run.era ? PA.Worlds.get(this.run.world).name + ' · ' + PA.era(this.run.era).name : '';
      this.resume = resume || null;
      this.fresh = true;
      if (this.state !== 'title') this.state = 'ready';
      this.R.reset();
      // (the last run's workers let go; this run's rock is grown by its own, from the page's generator source)
      if (this.region && this.region.pool) this.region.pool.drop();
      const reg = (this.region = pre ? pre.reg : new PA.Region(this.run.seed, this.run.world, { era: this.run.era || undefined, remote: PA.GEN, tape: snap && snap.tape, known: snap && snap.known, far16: snap && snap.far16, planned: !!(snap && snap.plan) }));
      // (8 ms a frame for the tiles while out over the sea's zones)
      if (reg.T.harbour && reg.T.harbour.sea) reg.zoneAt = (x, z) => reg.T.harbour.offshore(x, z);
      // (taken up again, the climb starts where it was left: the ground there is grown first)
      if (resume) { const p = resume.player.pos; Object.assign(reg.spawn, { x: p.x, z: p.z, yaw: resume.yaw }); reg.here.place = reg.placeAt(p.x, p.y, p.z); }
      // (or part of the way up, where the address asked: that far along the way from the start through the waymarks
      // to the summit, facing on up it)
      const A = this.asked;
      if (!resume && !pre && A && A.at !== null && A.seed === this.run.seed && A.world === this.run.world && reg.T.route) {
        const rt = reg.T.route(), len = rt.slice(1).map((b, i) => Math.hypot(b[0] - rt[i][0], b[1] - rt[i][1]));
        let d = A.at * len.reduce((a, b) => a + b, 0), i = 0;
        while (i < len.length - 1 && d > len[i]) d -= len[i++];
        const a = rt[i], b = rt[i + 1], k = len[i] ? Math.min(1, d / len[i]) : 0, x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k;
        Object.assign(reg.spawn, { x, z }); if (len[i]) reg.spawn.yaw = Math.atan2(-(b[0] - a[0]), -(b[1] - a[1]));
        reg.here.place = reg.placeAt(x, reg.T.height(x, z), z);
      }
      // (how far out the rock is shown in full, by the quality asked for)
      reg.reach = REACH[this.set.quality] || 64;
      this.R.setTerrain(reg.T); this.R.tower = reg.tower;
      this.R.setTower(reg.tower);
      // nothing is grown before the first frame: the coarse mountain stands in until the start's ground is there
      const c = pre ? reg.here : reg.begin(false, true);
      if (snap && snap.kind === 'open') this.openSeed = snap.seed;
      if (snap) { reg.eager = true; reg.restore(snap); PA.Snap.rest(snap.kind, snap.seed).then((r) => { if (r && this.region === reg) reg.restore(r); }); }
      // (the island a fresh page shows is kept for the next time, once its start stands: keepOpen)
      // (not one opened from what this machine had kept of it: that is kept already)
      reg.keepAs = pre || resume || this.asked || (snap && !snap.baked) ? null : { kind: 'open', seed: this.run.seed, world: this.run.world };
      this.chunk = c;
      const pl = (this.player = new PA.Player(reg.world));
      // a click takes a hold and keeps it; another click lets go or moves the hand on
      pl.gripMode = 'toggle';
      pl.reset(c.spawn); this.prevEye = null;
      this.yaw = c.spawn.yaw; this.pitch = 0.04;
      if (resume) this.shown = Object.assign({}, resume.shown);
      this.camPY = this.camY = pl.eye.y;
      this.feel.reset();
      // (what an island made ready already has standing is built a little a frame, not all before the next one)
      this.drain(!pre);
      this.R.setWater(reg.waterY);
      this.R.setLook(c.place, this.lookOpts(), true);
      this.snd.setPlace(c.place, true);
      this.arrived(c);
      if (!resume) this.shown = {};
      this.hintId = null; this.surface = 'rock';
      for (const k in this.held) this.held[k] = false;
      this.R.warm();
      if (this.selection) this.selection.world(this.run, reg, !resume && !(this.asked && this.asked.at !== null));
    }

    // the start's ground has grown: put the climber on it
    placeAtStart() {
      const pl = this.player, sp = this.region.spawn, k = this.resume;
      pl.reset(sp); this.prevEye = null;
      if (k) { pl.restore(k.player); this.yaw = k.yaw; this.pitch = k.pitch; this.resume = null; }
      this.camPY = this.camY = pl.eye.y;
    }

    // what the region raised and let go of since last asked, handed to the renderer
    drain(now) {
      const reg = this.region;
      for (const e of reg.log) { if (e.raised) this.R.addChunk(e.raised, now); else if (e.ring) this.R.addRing(e.ring); else if (e.unring) this.R.removeRing(e.unring); else this.R.removeChunk(e.dropped); }
      reg.log.length = 0;
      for (const c of reg.chunks) if (c.dirty) { c.dirty = false; this.R.refreshChunk(c, now); }
    }

    arrived(c) {
      const id = c.place.id, path = this.run.path, prev = path[path.length - 1];
      if (prev !== id) {
        path.push(id);
        this.meta.seen[id] = 1; this.save();
        if (prev) { this.snd.arrive(); this.where(c.place.name); }
      }
    }

    surfaceOf(L) {
      if (L.ice && L.snow > 0.5) return 'ice';
      if (L.snow > 0.5) return 'snow';
      if (L.rock === 'basalt' || L.rock === 'sandstone') return 'gravel';
      if (L.moss > 0.5) return 'grass';
      return 'rock';
    }

    // the mountain changes with height: when the climber crosses into another stretch, the light and sound follow
    stream() {
      const pl = this.player, c = this.chunk, P = this.region.placeAt(pl.pos.x, pl.pos.y, pl.pos.z);
      if (P === c.place || !(pl.onGround || pl.mode === 'hang')) return;
      c.place = P;
      this.surface = this.surfaceOf(P.look);
      this.R.setLook(P, this.lookOpts());
      this.snd.setPlace(P);
      this.arrived(c);
    }

    // a fictional height: how far up the mountain this stretch sits, plus how far up it you are
    altitude() { return Math.max(0, this.player.pos.y); }

    where(name) {
      const el = $('where');
      if (!el) return;
      el.textContent = name; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
      clearTimeout(this.whereT); this.whereT = setTimeout(() => el.classList.remove('on'), 4200);
    }

    // ---------------------------------------------------------------- ui wiring
    ui() {
      const S = this.set;
      const sw = (id, key, on, off, apply) => {
        const el = $(id), sync = () => el.setAttribute('aria-checked', String(S[key] === on));
        el.addEventListener('click', () => { S[key] = S[key] === on ? off : on; sync(); if (apply) apply(); this.save(); });
        sync();
        return sync;
      };
      const range = (id, key, apply) => {
        const el = $('o-' + id);
        el.value = S[key];
        el.addEventListener('input', () => { S[key] = +el.value; if (apply) apply(); this.save(); });
      };
      range('sens', 'sens'); range('fov', 'fov'); range('vol', 'vol', () => this.snd.setVolume(S.vol));
      const Q = ['low', 'medium', 'high', 'ultra'], q = $('o-quality');
      q.value = Math.max(0, Q.indexOf(S.quality));
      q.addEventListener('input', () => { S.quality = Q[+q.value]; this.R.dyn = 1; this.R.setQuality(S.quality); if (this.region) this.region.reach = REACH[S.quality] || 64; this.save(); });
      // how the mountain is drawn: the name of the style shows beside its slider
      const ST = PA.STYLE_ORDER, st = $('o-style'), stName = $('o-style-name'), syncStyle = () => { stName.textContent = PA.STYLES[S.style] ? PA.STYLES[S.style].name : ''; };
      st.max = ST.length - 1;
      st.value = Math.max(0, ST.indexOf(S.style));
      st.addEventListener('input', () => { S.style = ST[+st.value]; this.R.setStyle(S.style); syncStyle(); this.save(); });
      syncStyle();
      sw('o-invert', 'invert', 1, 0); sw('o-calm', 'calm', 0, 1); sw('o-marks', 'marks', 1, 0);
      this.syncView = sw('o-view', 'view', 'third', 'first');
      $('keys').innerHTML = WASD + K('Shift') + GAP + K('Space') + GAP + K('Ctrl') + GAP + MS('l') + MS('r') + GAP + K('Esc') + GAP + K('P') + GAP + K('V') + GAP + K('Tab');
      $('cue').innerHTML = MS('l');
      const choose = id => {
        S.climber = PA.CLIMBERS.includes(id) ? id : PA.CLIMBERS[0];
        if (this.selection) this.selection.choose(S.climber);
        this.snd.climber = S.climber;
      };
      choose(S.climber);
      const worlds = PA.Worlds.list.filter(w => statusOf(w.id) !== 'retired').map(w => w.id);
      const cycle = (list, current, step) => {
        const i = list.indexOf(current);
        if (i < 0) return step < 0 ? list[list.length-1] : list[0];
        return list[(i + list.length + step) % list.length];
      };
      const syncWorld = this.syncWorld = () => {
        const w = PA.Worlds.get(this.run.world), status = statusOf(w.id);
        $('worlds').textContent = w.name;
        $('world-label').textContent = status === 'finished' ? 'World' : 'World · ' + status;
      };
      const seeds = new Map();
      const switchWorld = step => {
        const id = cycle(worlds, this.run.world, step);
        if (id === this.run.world || !id) return;
        if (!this.asked && !this.saved) seeds.set(this.run.world, this.run.seed);
        // Drafts play like a direct link. They cannot consume a kept climb or promote a world.
        if (statusOf(id) !== 'finished') {
          const seed = PA.Worlds.get(id).seed || 1;
          this.asked = { world:id, seed, at:null };
          this.saved = null; this.newRun(seed, undefined, id);
        } else {
          this.asked = null; S.world = id; this.save();
          const saved = loadRun();
          this.saved = saved && saved.world === id ? saved : null;
          if (this.saved) this.newRun(this.saved.seed, undefined, id, this.saved);
          else this.newRun(seeds.get(id));
        }
        syncWorld(); this.syncRuns();
      };
      for (const [prefix,step] of [['prev',-1],['next',1]]) {
        $(prefix+'-player').addEventListener('click', () => { choose(cycle(PA.CLIMBERS,S.climber,step)); this.save(); });
        $(prefix+'-world').addEventListener('click', () => switchWorld(step));
      }
      $('b-start').addEventListener('click', () => this.begin());
      $('b-continue').addEventListener('click', () => this.begin());
      $('b-new').addEventListener('click', () => { this.forget(); this.newRun(undefined, undefined, this.run.world); this.begin(); });
      this.syncRuns();
      $('s-cue').addEventListener('click', () => this.begin());
      $('b-resume').addEventListener('click', () => this.begin());
      $('b-abandon').addEventListener('click', () => { if (this.state === 'pause') { this.state = 'play'; this.player.die('fall', 0); this.player.events.length = 0; this.snd.suspend(false); this.onDeath({ cause: 'gave' }); this.snd.event({ type: 'die', cause: 'gave' }); } });
      // anywhere on the end screen starts the next attempt, once it has had a moment to be seen
      $('s-over').addEventListener('click', () => this.again());
    }

    syncRuns() { $('runs').hidden = !this.saved; $('b-start').hidden = !!this.saved; }

    again() {
      if (this.state !== 'over' || this.clock - this.overAt < 0.6) return;
      this.newRun(); this.begin();
    }

    show(id) {
      for (const s of document.querySelectorAll('.screen')) { s.classList.toggle('on', s.id === id); if (s.id !== id) s.classList.remove('now'); }
      $('hud').classList.toggle('on', !id);
      if (id) { const b = $(id).querySelector('.btn.prime') || $(id); setTimeout(() => b.focus({ preventScroll: true }), 30); }
    }

    begin() {
      if (PA.Marks) PA.Marks.note('climb');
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

    // Esc on the pause screen goes back to the climb. The browser gives the mouse back only for a click (or Enter),
    // never for Esc, so where it is held what is left on the screen is a cue to click
    unpause() {
      if (this.free) { this.begin(); return; }
      this.show('s-cue');
    }

    // through the eye, or from behind the shoulder
    toggleView() {
      this.set.view = this.set.view === 'third' ? 'first' : 'third';
      this.cam3.init = false;
      if (this.set.view === 'third' && !(this.set.zoom >= ZOOM_MIN)) this.set.zoom = 1;
      if (this.syncView) this.syncView();
      this.save();
    }

    // the wheel: out of the eyes to behind the climber, and further back; in again, and back into the eyes
    wheel(notches) {
      const z = this.set.view === 'third' ? (this.set.zoom >= ZOOM_MIN ? this.set.zoom : 1) : 0;
      let n = z + notches * ZOOM_STEP;
      if (z === 0 && notches > 0) n = ZOOM_MIN; // the first notch out leaves the eyes
      if (n < ZOOM_MIN) n = 0;
      n = Math.min(ZOOM_MAX, n);
      this.set.zoom = n || 1; // (V brings back the usual distance after the wheel has gone into the eyes)
      if ((n > 0) !== (this.set.view === 'third')) this.toggleView(); else this.save();
    }

    // the still the title was shown as till it was drawn live (shell.html #poster): faded, then taken away
    unposter(now) {
      const el = this.posterEl;
      if (!el) return;
      this.posterEl = null;
      if (this.R && this.R.covered) this.R.covered = false;
      if (now) { el.remove(); return; }
      // (when the live title took over: loadmarks.js, tools/loadtitle.js)
      if (root.performance && root.performance.mark) root.performance.mark('onsight:live');
      if (PA.Marks) PA.Marks.note('live');
      el.classList.add('gone');
      root.setTimeout(() => el.remove(), 1000);
    }

    play() {
      this.wantPlay = false;
      this.unposter(true);
      if (this.state === 'over' || this.state === 'won') return;
      this.selWanted = false;
      if (this.selection) {
        this.R.climbers.select(this.set.climber, this.selection.portrait.models);
        this.selection.dispose();
        this.selection = null;
      } else this.R.climbers.select(this.set.climber);
      // (Climb pressed before the title's portrait was made: the climber chosen is made here)
      if (this.saved) { this.saved = null; this.syncRuns(); }
      const first = this.state === 'title' || this.state === 'ready';
      this.state = this.player.mode === 'dead' ? 'dead' : 'play';
      this.show(null);
      this.canvas.focus({ preventScroll: true });
      // (an island that is being climbed is not the one the page opens on next time: each climb has its own)
      if (first && this.region && PA.BAKE && PA.BAKE[this.run.world] && PA.BAKE[this.run.world].seed === this.run.seed) { try { root.localStorage.setItem(BAKED_KEY + this.run.world, '1'); } catch (e) { /* no storage */ } }
      if (first && this.region) { this.region.keepAs = null; if (this.openSeed === this.run.seed && PA.Snap && PA.Snap.ok) { PA.Snap.drop('open'); this.openSeed = null; } }
      if (first || this.fresh) { this.fresh = false; this.fade = 1; this.fadeTo = 0; this.fadeRate = 0.9; this.fadeCol = [0, 0, 0]; if (!this.meta.learned.move) this.hint('move', 9); }
    }

    pause() {
      if (this.state !== 'play') return;
      this.state = 'pause'; this.pausedAt = root.performance.now();
      this.keepRock();
      if (this.locked) document.exitPointerLock();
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
        // the browser frees the mouse on Esc, and Esc is let go: the climb goes on, and a click takes the mouse back
        else if (this.state === 'play') {
          if (!doc.hasFocus()) { this.pause(); this.holdResume(1300); return; }
          this.latch.letgo = true; this.show('s-cue');
        }
        else if (this.state === 'dead') { /* stay; the death card will come */ }
      });
      doc.addEventListener('pointerlockerror', () => this.lockFailed());
      doc.addEventListener('keydown', (e) => {
        const k = KEYS[e.code], playing = this.state === 'play' || this.state === 'dead';
        if (e.code === 'Tab' || e.code === 'KeyM') { if (playing || this.state === 'pause') { e.preventDefault(); if (!e.repeat) this.map(e.code === 'KeyM' ? !this.mapOn : true); } return; }
        if (e.code === 'Escape') {
          if (playing) { e.preventDefault(); if (!e.repeat) this.latch.letgo = true; return; }
          // the Esc that let the mouse go can arrive just after the pause it caused: not that one
          if (this.state === 'pause' && !e.repeat && root.performance.now() - (this.pausedAt || 0) > 350) {
            if ($('s-cue').classList.contains('on')) this.show('s-pause'); else this.unpause();
            return;
          }
        }
        if (e.code === 'KeyP' && !e.repeat && (this.state === 'play' || this.state === 'pause')) {
          e.preventDefault();
          if (this.state === 'play') this.pause(); else if (root.performance.now() - (this.pausedAt || 0) > 200) this.begin();
          return;
        }
        if (e.code === 'KeyV' && !e.repeat && (playing || this.state === 'pause')) { e.preventDefault(); this.toggleView(); return; }
        // a fall should cost seconds, not a trip to the mouse: R or Enter starts the next attempt
        const go = !e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === (this.state === 'title' ? 'Space' : 'KeyR'));
        if (go && this.state === 'over') { e.preventDefault(); this.again(); return; }
        if (go && this.state === 'title') { if (e.target.closest && e.target.closest('button,a')) return; e.preventDefault(); this.begin(); return; }
        if (go && (this.state === 'pause' || this.state === 'play') && $('s-cue').classList.contains('on')) { e.preventDefault(); this.begin(); return; }
        if (!playing) return;
        if (e.code === 'F3') { e.preventDefault(); this.perfOn = !this.perfOn; }
        if (k) { e.preventDefault(); if (!e.repeat) { this.held[k] = true; this.latch[k] = true; } }
      });
      doc.addEventListener('keyup', (e) => {
        if (e.code === 'Tab') { this.map(false); return; }
        const k = KEYS[e.code]; if (k) this.held[k] = false;
      });
      root.addEventListener('blur', () => { for (const k in this.held) this.held[k] = false; this.map(false); if (this.state === 'play') this.pause(); });
      // Ctrl is crouch, and Ctrl+W closes the tab before a page can stop it: ask first, rather than lose the climb
      root.addEventListener('pagehide', () => this.keepRock());
      doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'hidden') this.keepRock(); });
      root.addEventListener('beforeunload', (e) => { this.keep(); if (!this.manual && (this.state === 'play' || this.state === 'pause' || this.state === 'dead')) { e.preventDefault(); e.returnValue = ''; } });
      doc.addEventListener('wheel', (e) => {
        if (!(this.state === 'play' || this.state === 'dead') || !(this.locked || (this.free && e.target === this.canvas))) return;
        e.preventDefault();
        if (this.mapOn) return;
        const px = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 600 : e.deltaY, now = e.timeStamp;
        // a mouse wheel's notch is one step; a touchpad's many small deltas add up to one (what is left of a gesture
        // that turned back or stopped is dropped)
        if (Math.sign(px) !== Math.sign(this.wheelAcc || 0) || now - (this.wheelT || 0) > 400) this.wheelAcc = 0;
        this.wheelT = now;
        this.wheelAcc += px;
        while (Math.abs(this.wheelAcc) >= 60) { const s = Math.sign(this.wheelAcc); this.wheelAcc -= s * 60; this.wheel(s); }
      }, { passive: false });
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
        if (!(this.locked || (this.free && this.state === 'play'))) return;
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
      for (const id in TEACH) if (TEACH[id] === what && (this.hintId === id || this.shown[id])) { L[id] = (L[id] || 0) + 1; if (AGAIN[id]) this.shown[id] = 2; if (this.hintId === id && this.clock > this.hintMin) this.hintUntil = Math.min(this.hintUntil, this.clock + 1.2); }
    }

    // ---------------------------------------------------------------- sim
    tick() {
      const pl = this.player, inp = this.inp, h = this.held, la = this.latch;
      if (this.state === 'play') {
        inp.mx = (h.r ? 1 : 0) - (h.l ? 1 : 0); inp.mz = (h.f ? 1 : 0) - (h.b ? 1 : 0);
        inp.jumpPressed = !!la.jump; inp.jump = !!(h.jump || la.jump);
        inp.crouchPressed = !!la.crouch; inp.crouch = !!(h.crouch || la.crouch); inp.run = !!h.run; inp.letGo = !!la.letgo;
        inp.grabPressed[0] = !!la.hl; inp.grab[0] = !!(h.hl || la.hl);
        inp.grabPressed[1] = !!la.hr; inp.grab[1] = !!(h.hr || la.hr);
      } else {
        inp.mx = 0; inp.mz = 0; inp.jump = inp.jumpPressed = inp.crouch = inp.crouchPressed = inp.letGo = inp.run = false;
        inp.grab[0] = inp.grab[1] = inp.grabPressed[0] = inp.grabPressed[1] = false;
      }
      for (const k in la) la[k] = false;
      inp.yaw = this.yaw; inp.pitch = this.pitch;
      // seen from behind, what you aim at is along the ray from the camera, not from the eye
      const a = pl.aim, C = this.cam3;
      a.on = this.set.view === 'third' && C.init;
      if (a.on) { const cp = Math.cos(this.pitch); this.aimFrom(C.pos, -Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp, a); }
      this.camPY = pl.eye.y + pl.camStep;
      pl.tick(DT, inp);
      this.camY = pl.eye.y + pl.camStep;
      for (const e of pl.events) { if (!e.surface) e.surface = this.surface; this.onEvent(e); }
      pl.events.length = 0;
      // the knee spring steps with the sim and is interpolated with the eye, so an impact and its give land on the same frame
      this.dipP = this.fx.dip.x; spring(this.fx.dip, 0, 13, 0.6, DT);
      if (this.state === 'play') {
        this.run.t += DT;
        if (!this.meta.learned.move && (inp.mx || inp.mz) && this.run.t > 3) { this.meta.learned.move = 1; }
        this.run.alt = Math.max(this.run.alt, this.altitude());
        this.checkLamp();
      }
    }

    // where the line of sight starts, seen from behind: the camera, or from far back a point along the ray nearer the
    // climber, so the few metres a hand looks along still reach the rock
    aimFrom(c, lx, ly, lz, out) {
      const e = this.player.eye, k = Math.max(0, (e.x - c.x) * lx + (e.y - c.y) * ly + (e.z - c.z) * lz - 2.5);
      out.x = c.x + lx * k; out.y = c.y + ly * k; out.z = c.z + lz * k;
      return out;
    }

    onEvent(e) {
      const fx = this.fx, pl = this.player;
      // (footsteps on the ground are heard as the feet are seen to land: see draw)
      if (!(e.type === 'step' && !e.wall && this.R.body && !this.noDraw)) this.snd.event(e, pl);
      switch (e.type) {
        case 'jump': fx.dip.v -= 1.1; this.learn('jump'); break;
        case 'land': {
          // carry a third of the fall into the knees, so the eye decelerates instead of stopping dead
          fx.dip.v -= clamp(e.v * 0.34, 0.2, 4.6) * (e.roll ? 1.15 : 1);
          if (!e.roll && e.v > 4) this.feel.kick('land', 0, e.v);
          if (e.roll) { fx.pit.v -= 3.2; this.learn('roll'); }
          if (e.hard) { fx.shake = 0.6; fx.ab = 0.8; fx.pulse = 1; }
          break; }
        case 'roll': fx.dip.v -= 1.6; fx.pit.v -= 2.4; this.learn('roll'); break;
        case 'kick': fx.dip.v += 0.55; fx.pit.v += 0.6; this.learn('kick'); break;
        case 'wallrunStart': this.learn('wallrunStart'); break;
        case 'wallJump': fx.fov.v += 26; fx.dip.v -= 1.1; break;
        case 'slideStart': this.learn('slideStart'); fx.dip.v -= 0.3; break;
        case 'grab': {
          const sp = e.speed || 0;
          if (sp > 2.5) { fx.dip.v -= Math.min(sp * 0.075, 1.3); this.feel.kick('catch', e.hand || 0, Math.min(1, sp / 9)); fx.roll.v += e.hand * Math.min(sp * 0.03, 0.5); if (sp > 9) { fx.shake = 0.3; fx.ab = 0.4; } }
          else fx.dip.v -= 0.06;
          this.learn('grab');
          break; }
        case 'slip': fx.shake = 0.4; fx.pulse = 0.8; break;
        case 'dyno': fx.fov.v += 22 + 26 * e.charge; fx.dip.v -= 1.5; this.learn('dyno'); break;
        case 'mantlePlant': fx.dip.v -= e.kind === 'vault' ? 0.44 : 0.29; break;
        case 'splash': fx.dip.v -= clamp(e.v * 0.12, 0.3, 2.2); if (e.v > PA.TUNE.hardV) { fx.shake = 0.4; fx.ab = 0.6; } break;
        case 'lunge': fx.dip.v += 0.5; break;
        case 'lastHand': this.hint('drop', 2); break;
        case 'crossAsk': { const L = this.meta.learned; if ((L.cross || 0) < 4) { L.cross = (L.cross || 0) + 1; this.hint(e.hand < 0 ? 'crossL' : 'crossR', 2); } break; }
        case 'exhaust': fx.pulse = 1; break;
        case 'die': this.onDeath(e); break;
      }
    }

    // the fire at the top (where there is a tower, the lamp at the head of its pier)
    checkLamp() { if (this.region.won(this.player.pos)) this.win(); }

    win() {
      if (this.state !== 'play') return;
      this.state = 'won';
      this.fadeCol = [1, 0.93, 0.8]; this.fadeTo = 1; this.fadeRate = 0.5;
      this.snd.finale();
      this.meta.lit++; this.meta.attempts++; this.forget();
      const n = this.run.path.length;
      if (!this.meta.best || n < this.meta.best) this.meta.best = n;
      this.save();
      this.endT = this.clock + 3.2;
    }

    onDeath(e) {
      if (this.state === 'dead' || this.state === 'over') return;
      this.state = 'dead';
      this.deathCause = e.cause;
      this.meta.attempts++; this.save(); this.forget();
      this.fx.shake = e.cause === 'abyss' || e.cause === 'cold' ? 0 : 1; this.fx.ab = 1.5;
      this.endT = this.clock + (e.cause === 'gave' ? 0.6 : 2.5);
      this.unhint();
    }

    // one end screen: how high (or how long, if you topped out), the map, and a way to go again
    showOver(won) {
      this.state = 'over'; this.overAt = this.clock;
      const el = $('over-score'), pl = this.player;
      el.classList.toggle('won', won);
      $('s-over').classList.toggle('won', won);
      el.innerHTML = won ? fmtTime(this.run.t) : Math.round(this.run.alt) + '<small>m</small>';
      $('over-map').innerHTML = this.mapSvg(!won);
      if (document.pointerLockElement) document.exitPointerLock();
      this.show('s-over');
      root.setTimeout(() => this.prepare(), 300);
    }

    // While the end of a climb is on the screen, the island of the next is made ready: its terrain, its workers, and
    // the rock round its start, so that going again starts at once. (This climb's workers are let go of: nothing more
    // of it is grown.)
    prepare() {
      if (this.next || this.state !== 'over' || !PA.GEN || !root.Worker) return;
      if (this.region.pool) this.region.pool.drop();
      const seed = (Math.random() * 0x7fffffff) | 0, world = this.worldNow(), era = eraFor(world, seed);
      const reg = new PA.Region(seed, world, { era: era || undefined, remote: PA.GEN });
      if (!(reg.pool && reg.pool.live)) return;
      reg.reach = REACH[this.set.quality] || 64;
      reg.begin(false, true);
      reg.keepAs = this.asked ? null : { kind: 'open', seed, world };
      this.next = { seed, world, reg };
    }
    // An island's start kept (snap.js) once it stands out to 44 m, or ten seconds after it could first be stood on: the
    // island the page will open on the next time. And where a climb is left, the rock round the climber: keepRock.
    keepOpen(reg) {
      const K = reg.keepAs, sp = reg.spawn;
      if (!K || !reg.settled || !(PA.Snap && PA.Snap.ok)) return;
      K.t = K.t || this.clock;
      if (reg.pending(sp.x, sp.z, 44) && this.clock - K.t < 10) return;
      reg.keepAs = null;
      this.openSeed = K.seed;
      PA.Snap.save(K.kind, { seed: K.seed, world: K.world }, reg.snapshot(sp.x, sp.z, 46), 14);
    }
    keepRock() {
      if (!this.keep() || !(PA.Snap && PA.Snap.ok)) return;
      const p = this.player.pos, L = this.rockAt;
      // (not again within twenty seconds from within a few strides of the last: leaving a page asks several times)
      if (L && L.seed === this.run.seed && this.clock - L.t < 20 && Math.hypot(p.x - L.x, p.z - L.z) < 8) return;
      this.rockAt = { seed: this.run.seed, t: this.clock, x: p.x, z: p.z };
      PA.Snap.save('resume', { seed: this.run.seed, world: this.run.world }, this.region.snapshot(p.x, p.z, 46), 14);
    }

    // the sea of cloud: where this world has one, at its height (otherwise far below the shore, out of sight)
    lookOpts() { const T = this.region && this.region.T; return { cloudY: T && T.cloud ? T.cloud.y : -60, cloud: T && T.cloud ? T.cloud : null }; }

    // ---------------------------------------------------------------- map
    mapSvg(fell) {
      const m = this.meta, here = this.chunk.place.id, path = this.run.path, NODES = this.region && this.region.T.cloud ? HNODES : NODES_F;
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
          if (!a || !b) continue;
          const col = kind === 'low' ? '#f0a650' : kind === 'high' ? '#a8d4ff' : '#b99aff';
          const walked = path.some((p, i) => p === id && path[i + 1] === ex.to);
          const bow = Math.abs(a[0] - b[0]) < 1 && a[1] - b[1] > 100 ? 70 : 0;
          const d = bow ? 'M' + a[0] + ' ' + a[1] + ' Q' + (a[0] + bow) + ' ' + (a[1] + b[1]) / 2 + ' ' + b[0] + ' ' + b[1] : 'M' + a[0] + ' ' + a[1] + ' L' + b[0] + ' ' + b[1];
          edges += '<path class="edge" d="' + d + '" stroke="' + col + '" stroke-opacity="' + (walked ? 1 : 0.5) + '"' + (kind === 'hidden' ? ' stroke-dasharray="1.5 5" stroke-linecap="round"' : kind === 'high' ? ' stroke-dasharray="7 4"' : '') + (walked ? ' stroke-width="2.2"' : '') + '/>';
        }
      }
      for (const id in NODES) {
        const n = NODES[id], s = seenNode[id], r = PA.PLACES[id].final ? 7 : 5;
        // a stretch you have stood in takes its own colour; one you have only seen a way on to is a ring; the rest are specks
        const c = PA.PLACES[id].look.horizon, col = 'rgb(' + c.map((v) => Math.round(lerp(v, 1, 0.3) * 255)).join(',') + ')';
        const style = s === 1 ? 'stroke:' + col + (path.indexOf(id) >= 0 || (PA.PLACES[id].final && m.lit) ? ';fill:' + col : '') : s ? 'stroke:var(--dim)' : '';
        nodes += '<circle class="node" cx="' + n[0] + '" cy="' + n[1] + '" r="' + (s ? r : 2) + '" style="' + style + '"/>';
        if (id === here) nodes += '<circle class="halo' + (fell ? ' fell' : '') + '" cx="' + n[0] + '" cy="' + n[1] + '" r="' + (r + 5) + '"/>';
      }
      return '<svg class="mapsvg" viewBox="60 10 280 440" role="img" aria-label="Map of the mountain">' + edges + nodes + '</svg>';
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
      // (a frame whose own work ran long is logged with where the time went, so a stall on a real machine can be named)
      const P = (this.perf = this.perf || { t: {}, log: [] }), f0 = root.performance.now();
      for (const k in P.t) P.t[k] = 0;
      this.advance(dt);
      if (PA.Marks) PA.Marks.note(this.state === 'play' ? 'play' : 'frame');
      if (this.selWanted && !this.selection && !this.selAsked) this.portrait();
      const took = root.performance.now() - f0;
      // (and a long wait between frames that the page's own work does not account for: the browser's, or the GPU's)
      if (raw > 0.3 && raw < 30 && took < raw * 500 && this.state === 'play' && this.perfGap !== undefined && t - (this.perfGapT || -10) > 5) {
        this.perfGapT = t;
        const line = 'onsight: ' + (raw * 1000).toFixed(0) + ' ms between frames, of which the page\'s script ' + this.perfGap.toFixed(0) + ' ms: the rest is the browser or the GPU';
        P.log.push(line); if (P.log.length > 200) P.log.shift();
        if (root.console) root.console.warn(line);
      }
      // (what the sound caught of its own, said once: it is kept from stopping the frame, audio.js)
      if (this.snd && this.snd.err && this.snd.err !== this.sndErr) { this.sndErr = this.snd.err; const line = 'onsight: the sound threw: ' + String((this.snd.err && this.snd.err.stack) || this.snd.err).split('\n').slice(0, 3).join(' < '); P.log.push(line); if (root.console) root.console.error(line); }
      PA.Stall.crumb('idle between frames');
      this.stallSay();
      this.perfGap = took;
      this.perfHud(raw, took);
      if (took > 80 && this.state === 'play') {
        const pool = this.region.pool, line = 'onsight: slow frame ' + took.toFixed(0) + ' ms (' + Object.keys(P.t).filter((k) => P.t[k] > 4).map((k) => k + ' ' + P.t[k].toFixed(0)).join(', ') + '); workers ' + (pool && pool.live ? 'on' : 'OFF') + ', tiles ' + this.region.tiles.size;
        P.log.push(line); if (P.log.length > 200) P.log.shift();
        if (root.console) root.console.warn(line);
      }
      // drop resolution if this machine is struggling (never while paused or loading)
      if (this.state === 'play' && raw < 0.2) {
        this.slow += (raw - this.slow) * 0.03; this.slowN++;
        // (and the rock is shown in full less far out, down to what a body needs)
        if (this.slowN > 150 && this.slow > 1 / 48 && (this.R.dyn > 0.5 || this.region.reach > 44)) {
          this.region.reach = Math.max(44, this.region.reach - 8); this.slowN = 0;
          if (this.R.dyn > 0.5) { this.R.dyn = Math.max(0.5, this.R.dyn * 0.82); this.resize(); }
        }
      } else this.slowN = 0;
    }

    // F3 (or ?perf in the address): frames a second, what the page's script costs a frame, the workers, and the last
    // slow frames, on the screen
    perfHud(raw, took) {
      const doc = root.document;
      const note = !this.perfOn && this.stalls && this.stalls.length && this.clock < (this.stallNote || 0);
      if (!doc || !(this.perfOn || note)) { if (this.perfEl) this.perfEl.style.display = 'none'; return; }
      const el = this.perfEl || (this.perfEl = (() => { const d = doc.createElement('div'); d.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99;font:11px/1.35 monospace;color:#fff;background:rgba(0,0,0,.6);padding:6px 8px;white-space:pre;pointer-events:none;max-width:90vw;overflow:hidden'; doc.body.appendChild(d); return d; })());
      el.style.display = 'block';
      const A = (this.perfAvg = this.perfAvg || { dt: raw, js: took, max: 0, n: 0 });
      A.dt += (raw - A.dt) * 0.05; A.js += (took - A.js) * 0.05; A.max = Math.max(A.max * 0.995, raw * 1000);
      if (++A.n % 15) return;
      if (note) { el.textContent = 'The last time, the page ' + this.stalls[this.stalls.length - 1] + '\n(F3 for more)'; return; }
      const reg = this.region, pool = reg.pool, mem = root.performance.memory;
      el.textContent = (1 / A.dt).toFixed(0) + ' fps   script ' + A.js.toFixed(1) + ' ms/frame   worst gap ' + A.max.toFixed(0) + ' ms\n'
        + 'workers ' + (pool && pool.live ? pool.ws.filter((w) => w.ready).length + ' ready, ' + pool.flying.size + ' in hand, ' + pool.blocked.size + ' waiting on the plan, ' + pool.restarts + ' restarted, ' + pool.failed.size + ' failed' : 'OFF (the page is growing the rock itself)') + '\n'
        + 'tiles ' + reg.tiles.size + '  to take in ' + reg.inbox.length + '  boxes ' + reg.world.boxes.length + (mem ? '  heap ' + (mem.usedJSHeapSize / 1e6).toFixed(0) + ' MB' : '') + '\n'
        + this.perf.log.slice(-5).join('\n') + (this.stalls && this.stalls.length ? '\nearlier stalls:\n' + this.stalls.slice(-4).join('\n') : '');
    }
    // (what the page says of itself to the watcher, stall.js, a few times a second: written down with a stall)
    stallSay() {
      if ((this.sayN = (this.sayN || 0) + 1) % 20) return;
      const reg = this.region, pool = reg.pool, p = this.player.pos, i = this.R.r.info, mem = root.performance.memory;
      PA.Stall.say(this.state + ' at ' + ((reg.placeAt(p.x, p.y, p.z) || {}).id || '?') + ' (' + p.x.toFixed(0) + ', ' + p.y.toFixed(0) + ', ' + p.z.toFixed(0) + '), seed ' + this.run.seed + ' ' + this.run.world
        + '; tiles ' + reg.tiles.size + ', boxes ' + reg.world.boxes.length + ', renderer building ' + this.R.jobs.length
        + '; workers ' + (pool && pool.live ? pool.ws.filter((w) => w.ready).length + ' ready ' + pool.flying.size + ' in hand ' + pool.restarts + ' restarted' : 'OFF')
        + '; drawn ' + i.render.calls + ' calls ' + Math.round(i.render.triangles / 1000) + 'k tris, ' + i.memory.geometries + ' geometries ' + i.memory.textures + ' textures, ' + (i.programs ? i.programs.length : '?') + ' programs'
        + (mem ? '; heap ' + (mem.usedJSHeapSize / 1e6).toFixed(0) + ' MB' : '') + '; ' + (this.gpu || '') + '; quality ' + this.set.quality + ' ' + this.set.style + ', scale ' + this.R.dyn.toFixed(2));
    }
    lap(k, q0) { const P = this.perf; if (P) P.t[k] = (P.t[k] || 0) + root.performance.now() - q0; }

    advance(dt) {
      this.clock += dt;
      const st = this.state, pp = this.player.pos;
      // (the climber waits where the ground under them, or a stride on, has not come yet: nothing else stops)
      const sim = (st === 'play' || st === 'dead' || st === 'won') && this.region.settled && this.region.standing(pp.x, pp.z);
      this.heldT = st === 'play' && this.region.settled && !sim ? (this.heldT || 0) + dt : 0;
      if (sim) {
        this.acc += dt; let n = 0;
        { const q0 = root.performance.now(); PA.Stall.crumb('physics'); while (this.acc >= DT && n < 14) { this.tick(); this.acc -= DT; n++; } this.lap('sim', q0); }
        if (n === 14) this.acc = 0;
      }
      // the mountain ahead: one stretch raised per frame at most, drawn a little each frame
      if (st === 'play') { this.keepT = (this.keepT || 0) - dt; if (this.keepT <= 0) { this.keepT = 4; this.keep(); } }
      if (st === 'play' || st === 'won') {
        this.streamT = (this.streamT || 0) - dt;
        if (this.streamT <= 0) { this.streamT = 0.1; this.stream(); }
      }
      // the rock around the climber, grown a few milliseconds a frame
      if (st !== 'over') {
        const p = this.player.pos;
        // rock about to be within a stride or two is grown before anything else, whatever it costs the frame
        const near = this.region.pending(p.x, p.z, 12);
        // (the tiles under the way on ahead first)
        const H = this.region.T.harbour;
        if (H && H.ahead && (this.frameN = (this.frameN || 0) + 1) % 15 === 0) this.region.lookAhead(H.ahead(p.x, p.z));
        // (with the workers growing the rock, this is only what taking finished tiles in may cost a frame)
        const piped = this.region.pool && this.region.pool.live;
        { const q0 = root.performance.now(); PA.Stall.crumb('taking tiles in'); this.region.update(p.x, p.z, !this.region.settled ? 60 : piped ? (near ? 8 : 3) : near ? 24 : st === 'title' ? 10 : 5); this.lap('tiles', q0); }
        { const q0 = root.performance.now(); PA.Stall.crumb('far mountain'); if (!near) this.R.tickFar(st === 'title' ? 6 : 2); this.lap('far', q0); }
        // (the landmarks and the tower, as a worker brought them: drawn from now on)
        if (this.region.fresh) { this.region.fresh = false; this.R.tower = this.region.tower; this.R.setTower(this.region.tower); this.R.setLands(this.region.T); }
        if (this.region.tower) { this.region.tower.update(p.x, p.y, p.z, 4); this.R.showTower(this.region.tower, p.y + 1.6); }
        if (this.region.settle()) this.placeAtStart();
      }
      { const q0 = root.performance.now(); PA.Stall.crumb('handing tiles to the renderer'); this.drain(false); this.lap('drain', q0); }
      // (the next island's start, taken in as it comes)
      if (this.next) { const n = this.next.reg, sp = n.spawn; n.update(sp.x, sp.z, 3); n.settle(); this.keepOpen(n); }
      else if (this.region.keepAs) { const sp = this.region.spawn, q = this.player.pos; if (Math.hypot(q.x - sp.x, q.z - sp.z) < 30) this.keepOpen(this.region); else this.region.keepAs = null; }
      if ((st === 'dead' || st === 'won') && this.clock > this.endT) { this.showOver(st === 'won'); }
      { const q0 = root.performance.now(); PA.Stall.crumb('draw: before the renderer'); if (!this.noDraw) this.draw(dt, sim ? this.acc / DT : 1); this.lap('draw', q0); }
    }

    // where the camera stands for a look (yaw, pitch), a boom D long that rises by up: from a pivot over the eye, out
    // along the boom until rock gets in the way. The pivot keeps with the body (the eye less the knees' give) wherever it
    // goes, so the crosshair stays on what it was on as the body moves; what eases is only how far it stands above it
    // (how high the rise takes it, how much of the knees' give it shares, and how far rock overhead lets it go). po0 and
    // k0 are that height and how much of the boom was out, as they were, brought on by dt toward what they would be now:
    // the boom comes in at once when rock is in the way and goes out again slowly. (sx, sz) is the way the pivot leans
    // as it rises. Into st: x, y, z, po, k, d (how far out the camera is).
    place(dt, yaw, pitch, D, up, po0, k0, sx, sz, st) {
      const e = this.camEye, w = this.region.world, base = e.y - (this.eyeDip || 0);
      // how far the pivot may rise above the eye before it meets rock
      const lift = 0.62 * up, tl = up > 0.01 ? w.raycast(e.x, e.y + 0.14, e.z, sx * 0.25 * up, lift, sz * 0.25 * up) : 2;
      const lk = tl <= 1 ? Math.max(0, tl - 0.15) : 1;
      const px = e.x + sx * 0.25 * up * lk, pz = e.z + sz * 0.25 * up * lk, po = e.y - base + 0.14 + lift * lk;
      const poN = po0 === undefined ? po : po0 + (po - po0) * (1 - Math.exp(-16 * dt)), pyN = base + poN;
      const cy = Math.cos(yaw), sy = Math.sin(yaw), c = Math.cos(pitch), cp = Math.max(0.2, Math.abs(c));
      // the boom keeps its length along the ground as the eye tips up, and swings under the head far less
      const hz = lerp(1, 1 / cp, up * 0.8);
      const bx = sy * c * D * hz + cy * 0.36, by = -Math.sin(pitch) * D * (1 - 0.85 * up) + 0.16 + 0.1 * up, bz = cy * c * D * hz - sy * 0.36, len = Math.hypot(bx, by, bz);
      const t = w.raycast(px, pyN, pz, bx, by, bz);
      const kt = t <= 1 ? Math.max(0.12, t * len - 0.22) / len : 1;
      const k = k0 === undefined || kt < k0 ? kt : k0 + (kt - k0) * (1 - Math.exp(-3 * dt));
      st.x = px + bx * k; st.y = pyN + by * k; st.z = pz + bz * k; st.po = poN; st.k = k; st.d = k * len;
      return st;
    }

    // from behind and over the right shoulder (always the same one: a boom that swung across with the free hand moved
    // the crosshair off what it was on), pulled in by the rock behind. Grabbing or letting go never moves what is under
    // the crosshair: the boom's length changes with the climber's mode and with the wheel, and it rises as you look up,
    // and as each eases in the view turns just enough to keep the crosshair on the point it was on
    thirdPerson(dt, yaw, pitch, roll) {
      const pl = this.player, C = this.cam3, cam = this.R.camera, f = this.fwd;
      const zoom0 = C.zoom, boom0 = C.boom, look0 = C.look, sx0 = C.sx, sz0 = C.sz;
      C.zoom = C.init && C.zoom ? C.zoom + ((this.set.zoom || 1) - C.zoom) * (1 - Math.exp(-8 * dt)) : this.set.zoom || 1;
      const ease = (v, to, r) => (C.init && v !== undefined ? v + (to - v) * (1 - Math.exp(-r * dt)) : to);
      C.boom = ease(C.boom, pl.mode === 'hang' ? 1.95 : pl.crouched ? 1.9 : 2.25, 2);
      // looking up: the camera rises over the head and stands off (from the rock on the wall, back off it), so what is
      // above (where the hands go next) is in view, not the climber's own back. The same on the ground as on the wall
      C.look = ease(C.look, smoothstep(-0.05, 0.75, pitch), 5);
      C.wall = ease(C.wall, pl.mode === 'hang' || pl.mode === 'mantle' ? 1 : 0, 3);
      {
        const bx = lerp(Math.sin(yaw), pl.hn.x, C.wall), bz = lerp(Math.cos(yaw), pl.hn.z, C.wall), bl = Math.hypot(bx, bz) || 1;
        C.sx = bx / bl; C.sz = bz / bl;
      }
      const D = C.boom * C.zoom, st = this._cs || (this._cs = { x: 0, y: 0, z: 0, po: 0, d: 0 });
      const a = C.init && this.state === 'play' && pl.mode !== 'dead' ? this.place(dt, yaw, pitch, boom0 * zoom0, look0, C.po, C.k, sx0, sz0, this._co || (this._co = {})) : null;
      const n = a && this.place(dt, yaw, pitch, D, C.look, C.po, C.k, C.sx, C.sz, st);
      if (a && Math.hypot(n.x - a.x, n.y - a.y, n.z - a.z) > 1e-5) {
        // where the crosshair would be had the boom kept its length and rise, along the line of sight
        const w = this.region.world, L = 40, t = w.raycast(a.x, a.y, a.z, f.x * L, f.y * L, f.z * L), k = Math.min(t, 1) * L;
        const P = this._cp || (this._cp = { x: 0, y: 0, z: 0 });
        P.x = a.x + f.x * k; P.y = a.y + f.y * k; P.z = a.z + f.z * k;
        // and the look that keeps it there from where the camera goes now (Newton's method on yaw and pitch)
        const r = (y, p, o) => {
          this.place(dt, y, p, D, C.look, C.po, C.k, C.sx, C.sz, st);
          const dx = P.x - st.x, dy = P.y - st.y, dz = P.z - st.z;
          o[0] = PA.angDiff(y, Math.atan2(-dx, -dz)); o[1] = Math.atan2(dy, Math.hypot(dx, dz)) - p;
        };
        const r0 = [0, 0], r1 = [0, 0], r2 = [0, 0], h = 1e-3;
        let y = yaw, p = pitch;
        for (let it = 0; it < 4; it++) {
          r(y, p, r0);
          if (Math.abs(r0[0]) + Math.abs(r0[1]) < 1e-6) break;
          r(y + h, p, r1); r(y, p + h, r2);
          const j00 = (r1[0] - r0[0]) / h, j01 = (r2[0] - r0[0]) / h, j10 = (r1[1] - r0[1]) / h, j11 = (r2[1] - r0[1]) / h, det = j00 * j11 - j01 * j10;
          if (Math.abs(det) < 1e-6) { y = yaw; p = pitch; break; }
          y -= (j11 * r0[0] - j01 * r0[1]) / det; p -= (j00 * r0[1] - j10 * r0[0]) / det;
        }
        r(y, p, r0);
        const dY = PA.angDiff(yaw, y), dP = p - pitch;
        if (Math.abs(r0[0]) + Math.abs(r0[1]) < 1e-3 && Math.abs(dY) < 0.15 && Math.abs(dP) < 0.15 && (Math.abs(dY) > 1e-7 || Math.abs(dP) > 1e-7)) {
          this.yaw += dY; this.pitch = clamp(this.pitch + dP, -1.52, 1.52); yaw += dY; pitch += dP;
          const cp = Math.cos(pitch);
          f.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
        }
      }
      this.place(dt, yaw, pitch, D, C.look, C.init ? C.po : undefined, C.init ? C.k : undefined, C.sx, C.sz, st);
      C.po = st.po; C.k = st.k; C.d = st.d; C.up = C.look; C.init = true;
      C.pos.set(st.x, st.y, st.z);
      C.near = C.d < 0.65;
      cam.position.copy(C.pos);
      cam.rotation.set(pitch, yaw, roll * 0.4);
    }

    draw(dt, alpha) {
      const pl = this.player, fx = this.fx, R = this.R, cam = R.camera, st = this.state, calm = this.set.calm ? 0.25 : 1;
      const playing = st === 'play', third = this.set.view === 'third' && st !== 'title';
      // eye
      let ex = lerp(pl.prevEye.x, pl.eye.x, alpha), ey = lerp(this.camPY, this.camY, alpha), ez = lerp(pl.prevEye.z, pl.eye.z, alpha);
      let yaw = this.yaw, pitch = this.pitch;
      const opening = st === 'title' && PA.opening(this.region.T, this.region.spawn, cam.aspect);
      if (opening) { ({ x:ex, y:ey, z:ez, yaw, pitch } = opening); }
      else if (R.body && R.body.scramble > 0.001) {
        // scrambling up rock you go bent low, the head out over the hands
        const k = R.body.scramble, by = pl.bodyYaw;
        ey -= 0.38 * k; ex -= Math.sin(by) * 0.2 * k; ez -= Math.cos(by) * 0.2 * k;
      }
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
      // the body's effort in the eye: footfalls, the slope, breath, the swing and shake of the wall (feel.js)
      const F = this.feel.update(st === 'title' ? 0 : dt, pl, R.body, this.clock, st === 'title' ? 0 : calm);
      fx.shake = Math.max(0, fx.shake - dt * 2.6); fx.ab = Math.max(0, fx.ab - dt * 2.2); fx.pulse = Math.max(0, fx.pulse - dt * 1.5);
      const shk = fx.shake * fx.shake * 0.05 * calm;
      let roll = fx.roll.x + PA.noise1(this.clock * 31) * shk, dy = dip * (this.set.calm ? 0.5 : 1) + PA.noise1(this.clock * 37 + 5) * shk;
      // the cold in the eye: a shiver, quick and small, that grows as it takes hold
      const chill = pl.mode === 'dead' ? 0 : pl.chill || 0, shv = chill * (0.004 + 0.024 * chill) * calm;
      const shP = PA.noise1(this.clock * 11 + 3) * shv, shY = PA.noise1(this.clock * 13 + 9) * shv * 0.7;
      roll += PA.noise1(this.clock * 9 + 17) * shv * 0.6;
      // the fall
      if (pl.mode === 'dead' && this.deathCause !== 'abyss' && this.deathCause !== 'cold' && !third) { const k = PA.easeOutCubic(clamp(pl.deadT / 0.55, 0, 1)); dy -= k * (pl.eyeOff - 0.22); roll += k * 1.25; pitch = lerp(pitch, -0.2, k); }
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const cp = Math.cos(pitch);
      this.fwd.set(-sy * cp, Math.sin(pitch), -cy * cp);
      if (third) {
        // the body carries the knees' give and the feel of its effort; the camera only a little of the feel
        this.eyeDip = dip * (this.set.calm ? 0.5 : 1);
        this.camEye.set(ex + F.x * 0.2, ey + this.eyeDip + F.y * 0.2, ez + F.z * 0.2);
        // (and goes down after a roll, so that the climber stays in view)
        if (R.body && R.body.tuck > 0) this.camEye.y -= 0.62 * R.body.tuck;
        this.eye.set(ex + F.x, ey + this.eyeDip + F.y, ez + F.z);
        this.thirdPerson(dt, yaw, pitch + fx.pit.x * 0.04, roll + F.roll * 0.6);
        cam.rotation.x += shP; cam.rotation.y += shY;
      } else {
        this.eye.set(ex + F.x, ey + dy + F.y, ez + F.z);
        this.camEye.copy(this.eye);
        cam.position.copy(this.eye);
        cam.rotation.set(pitch + fx.pit.x * 0.08 + F.pitch + shP, yaw + shY, roll + F.roll);
        this.cam3.init = false;
      }
      const fov = opening ? opening.fov : this.set.fov + fx.fov.x + F.fov;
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
          // a hold across the other hand that a press was refused: marked, blinking, until a second press would take it.
          // So long as the crosshair is still on it (the next press would take it) it is the mark, not the next best hold
          const cw = h.crossWant;
          if (h.state === 'free' && cw && pl.time - cw.t < PA.TUNE.crossAgain) {
            const o = pl.aim.on ? pl.aim : this.eye, f = this.fwd, dx = cw.x - o.x, dy = cw.y - o.y, dz = cw.z - o.z;
            const on = (dx * f.x + dy * f.y + dz * f.z) / (Math.hypot(dx, dy, dz) || 1) > Math.cos(PA.TUNE.crossSnap * 1.5);
            if (!this.marks[i] || on) { this.marks[i] = c = cw; cw.ask = true; }
          }
          // a mark on an edge that rock stands in front of (seen from behind, past a bulge) is drawn faint
          if (this.marks[i]) { const P = cam.position, dx = c.x + c.nx * 0.03 - P.x, dy = c.y + 0.03 - P.y, dz = c.z + c.nz * 0.03 - P.z; c.hid = this.region.world.raycast(P.x, P.y, P.z, dx, dy, dz) < 0.97; }
        }
      } else { this.marks[0] = this.marks[1] = this.cand[0] = this.cand[1] = null; }

      // fades
      const fr = this.fadeRate || 1;
      // the mountain is kept dark until the ground at the start has grown, then comes up out of it
      // (waiting on ground that has not come yet: the view dims a little after a moment, so the wait reads as one)
      // (behind the title the island is shown as it comes: the far mountain at once, then the rock round the start)
      const to = !this.region.settled && this.state !== 'title' ? Math.max(this.fadeTo, 1) : Math.max(this.fadeTo, this.heldT > 0.3 ? 0.45 : 0);
      this.fade += clamp(to - this.fade, -fr * dt, fr * dt);
      let fade = this.fade, fadeCol = this.fadeCol;
      if (pl.mode === 'dead') {
        if (this.deathCause === 'abyss') { fade = Math.max(fade, smoothstep(0.0, 1.1, pl.deadT)); const a = this.chunk.place.look.abyss; fadeCol = [a[0] * 0.5, a[1] * 0.5, a[2] * 0.5]; }
        else if (this.deathCause === 'cold') { fade = Math.max(fade, smoothstep(0.0, 1.5, pl.deadT) * 0.96); fadeCol = [0.86, 0.92, 0.97]; }
        else { fade = Math.max(fade, smoothstep(0.5, 2.3, pl.deadT) * 0.94); fadeCol = [0, 0, 0]; }
      }
      const low = pl.mode === 'dead' ? 0 : clamp((0.32 - pl.stamina) / 0.32, 0, 1);
      const beat = low > 0 ? 0.5 + 0.5 * Math.sin(this.clock * lerp(5, 11, low)) : 0;
      this.lastS = {
        dt, time: this.clock, player: pl, eye: this.eye, feel: this.feel, yaw, pitch, alpha, fwd: this.fwd, handsVisible: st !== 'title' && st !== 'won' && (third || pl.mode !== 'dead'),
        first: !third, hideHead: third && this.cam3.near, aim: third ? this.aimFrom(this.cam3.pos, this.fwd.x, this.fwd.y, this.fwd.z, this.aimV || (this.aimV = this.eye.clone())) : this.eye,
        distress: low * 0.8, pulse: fx.pulse * 0.6 + low * beat * 0.5, fade, fadeCol, ab: fx.ab * 0.05, marks: this.marks, budget: st === 'title' ? 12 : 5,
        flame: pl.mode === 'dead' ? 0 : 0.15 + 0.85 * pl.stamina, cold: pl.mode === 'dead' ? (this.deathCause === 'cold' ? 1 : 0) : pl.chill || 0,
      };
      // (load speed, render.js prepare: the programs made one a frame, before what draws with them; the title's climber's
      // first. While the still of the title covers the canvas and the climber's programs are not made, nothing of the 3D
      // is drawn; a climb begun before the scene's programs are made is dark till they are, then faded in. Not when
      // driven by hand, as the tests and tools are.)
      if (this.selection && !this.selPrep) { this.selPrep = true; const P = this.selection.portrait; R.prepare(P.scene, P.camera, this.selection.rt, true).then(() => { this.selReady = true; }); }
      R.covered = !this.manual && !!this.posterEl && !this.selReady;
      if (st !== 'title') R.sceneOnly();
      // (dark at the start of a climb only where the GPU builds the programs alongside the page, R.par: elsewhere waiting
      // spares nothing, the first frame builds them as soon)
      if (!this.manual && (R.covered || (st !== 'title' && R.compiling && R.par))) { R.tick(); if (!R.covered) { R.blank(); this.fade = 1; } }
      else {
        if (opening && this.selection) {
          this.selection.draw(this.lastS, this.set.calm);
          // (the still of the title let go once the live one, the climber and the land behind, has been drawn twice)
          const V = this.selection.view;
          if (this.posterEl && V && (V.ready || V.cached) && (this.posterN = (this.posterN || 0) + 1) > 2) this.unposter();
        }
        else R.frame(this.lastS);
        R.tick();
      }
      this.hud(dt, low);
      // footfalls as the legs land them: harder down a slope, heavier up one
      const falls = R.body ? R.body.falls : null;
      if (falls && falls.length) {
        if (playing) for (const f of falls) this.snd.event({ type: 'step', speed: f.sp + 4 * f.dn + 1.5 * f.up, surface: this.surface }, pl);
        falls.length = 0;
      }
      const A = this.near || {};
      // how hard the climber is driving up and on (for the score): the eye's speed toward the summit, and upward
      // counted twice over, as a share of a good run
      {
        const e = pl.eye, S = this.region.T.summit, pe = this.prevEye || (this.prevEye = { x: e.x, y: e.y, z: e.z });
        const k = dt > 0 ? 1 / dt : 0, vx = (e.x - pe.x) * k, vy = (e.y - pe.y) * k, vz = (e.z - pe.z) * k, dl = Math.hypot(S.x - e.x, S.z - e.z) || 1;
        pe.x = e.x; pe.y = e.y; pe.z = e.z;
        const on = clamp((vx * (S.x - e.x) + vz * (S.z - e.z)) / dl, -8, 9) + 2 * clamp(vy, -3, 6);
        this.driveR = lerp(this.driveR || 0, playing && pl.mode !== 'dead' ? on : 0, 1 - Math.exp(-dt / 0.35));
      }
      // how far along the climb is (for the score): 0 at the start, 1 at the summit, by straight-line distance
      const progress = (() => {
        const S = this.region.T.summit, o = this.region.T.start, e = pl.eye;
        return o ? clamp(1 - Math.hypot(S.x - e.x, S.y - e.y, S.z - e.z) / (Math.hypot(S.x - o.x, S.y - (o.y || 0), S.z - o.z) || 1), 0, 1) : 0;
      })();
      const cl = this.region.T.cloud;
      this.snd.update(dt, {
        drive: clamp((this.driveR - 0.6) / 6.5, 0, 1), progress, above: !!cl && this.camEye && this.camEye.y > cl.hi,
        speed: sp, vy: pl.vel.y, air: !pl.onGround && pl.mode === 'loco', cold: pl.chill || 0, swim: pl.mode === 'swim', wallrun: playing && pl.mode === 'wallrun', sliding: playing && pl.sliding, stamina: pl.stamina, hanging: pl.mode === 'hang', heave: pl.heave,
        coil: pl.charging ? pl.charge : 0, wind: this.feel.wind, bph: this.feel.bph, dead: pl.mode === 'dead' || st === 'over', alt: this.altitude(),
        water: A.water || 0, fire: A.fire || 0, music: A.music || 0, musicPan: A.musicPan || 0, flags: A.flags || 0, bells: A.bells || 0, exposed: A.exposed === undefined ? 0.3 : A.exposed, gate: A.gate || 0,
      });
    }

    hud(dt, low) {
      const pl = this.player, st = this.state;
      if (st !== 'play') return;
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
        // (a press refused, the hold being across the other hand: the hold it asked for, lit amber, shaking its head)
        const cw = h.crossWant, no = h.state === 'free' && cw && pl.time - cw.t < PA.TUNE.crossAgain;
        if (no) { n = cw.cls + 1; lit = true; two = cw.two; }
        else if (h.state === 'grip' && h.hold) { n = h.hold.cls + 1; lit = true; cls = h.hold.cls; two = h.hold.two; }
        else if (h.state === 'reach' && h.hold) { n = h.hold.cls + 1; cls = h.hold.cls; two = h.hold.two; }
        else if (c) { n = c.cls + 1; cls = c.cls; two = c.two; }
        g.setAttribute('color', no ? '#ff9a3c' : cls === 2 ? '#ece5d6' : cls === 1 ? '#f0a650' : '#e8694c');
        if (no && g.noT !== h.pressT) { g.noT = h.pressT; g.classList.remove('no'); g.getBoundingClientRect(); g.classList.add('no'); }
        else if (!no && g.noT !== undefined) { g.noT = undefined; g.classList.remove('no'); }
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
          for (const hn of this.chunk.hints) {
            // (a hint is shown once a run; but the two that teach a crossing come back at each crossing, a quarter
            // minute apart at the least, until the move they teach has been made this run: shown[id] 2)
            const again = AGAIN[hn.id] && this.shown[hn.id] === 1 && this.clock > (this.hintAgain[hn.id] || 0);
            if ((this.shown[hn.id] && !again) || (this.meta.learned[hn.id] || 0) >= 3) continue;
            if (Math.hypot(pl.pos.x - hn.x, pl.pos.z - hn.z) < hn.r && Math.abs(pl.pos.y + 1 - hn.y) < 1.6) { this.shown[hn.id] = 1; this.hintAgain[hn.id] = this.clock + 15; this.hint(hn.id, 8); break; }
          }
        }
        if (this.hintId && this.clock > this.hintUntil) this.unhint();
        this.surroundings();
      }
    }

    // what is near enough to hear, and anyone near enough to greet
    surroundings() {
      const pl = this.player, p = pl.pos, A = (this.near = { water: 0, fire: 0, music: 0, musicPan: 0, flags: 0, bells: 0, gate: 0, exposed: 0.3 });
      const fy = this.fwd, fl = Math.hypot(fy.x, fy.z) || 1, rx = -fy.z / fl, rz = fy.x / fl;
      const near = (x, y, z, r) => 1 - smoothstep(r * 0.15, r, Math.hypot(x - p.x, y - p.y, z - p.z));
      const panOf = (x, z) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1; return clamp((dx * rx + dz * rz) / d, -1, 1); };
      for (const c of this.region.chunks) {
        const b = c.bounds;
        if (Math.max(b.x0 - p.x, p.x - b.x1, b.z0 - p.z, p.z - b.z1) > 120) continue;
        for (const g of c.gates) if (g.beacon && !g.lamp && g.dest && g.road !== 'hidden') { A.gate = Math.max(A.gate, near(g.beacon.x, g.beacon.y, g.beacon.z, 30)); A.fire = Math.max(A.fire, near(g.beacon.x, g.beacon.y, g.beacon.z, 9)); }
        if (c.lamp) A.fire = Math.max(A.fire, near(c.lamp.x, c.lamp.y, c.lamp.z, 22));
        const props = c.props.slice();
        for (const pc of c.pieces) if (pc.alive) for (const q of pc.props) props.push(q);
        for (const q of props) {
          switch (q.type) {
            case 'fall': A.water = Math.max(A.water, near(q.x, clamp(p.y, q.y0, q.y1), q.z, 45)); break;
            case 'camp': A.fire = Math.max(A.fire, near(q.x, q.y, q.z, 14)); break;
            case 'flags': A.flags = Math.max(A.flags, near((q.ax + q.bx) / 2, (q.ay + q.by) / 2, (q.az + q.bz) / 2, 14)); break;
            case 'traveler': {
              const x = q.pose === 'walk' ? (q.ax + q.bx) / 2 : q.x, y = q.pose === 'walk' ? q.ay : q.y, z = q.pose === 'walk' ? (q.az + q.bz) / 2 : q.z;
              const d = Math.hypot(x - p.x, y + 1 - p.y, z - p.z);
              if (q.music) { const m = near(x, y, z, 60); if (m > A.music) { A.music = m; A.musicPan = panOf(x, z); } }
              if (!q.greeted && (d < (q.greet ? 6 : 24))) { q.greeted = true; this.R.wave(q); this.snd.greet(panOf(x, z), d); }
              break; }
          }
        }
      }
      if (this.chunk.place.look.flags > 0.8) A.bells = 0.5;
      // how open the air is: high above the stretch's lowest landing, and little rock close by
      const q = this._eq || (this._eq = []);
      const solid = this.region.world.query(p.x - 3, p.y - 1, p.z - 3, p.x + 3, p.y + 2.5, p.z + 3, q).filter((o) => !o.thin).length;
      A.exposed = clamp(0.25 + p.y / 120 - Math.min(1, solid / 90) * 0.6, 0, 1);
    }
  }

  // The title's ledge (ledge.js), and the heads of the climbers (climberHead.js meshes), made by a worker of its own from
  // the page's generator text while the page makes the game and draws the title: the head of the climber chosen first,
  // then the ledge, then the other head. The ledge as this machine kept it (selection.js keep) where it was. A promise
  // of the ledge ({ rock, step }, or null where it cannot be had, when the page makes it itself), once the chosen
  // climber's head has come too (it is handed to climberHead.js, prime). Asked for as soon as the page is ready.
  let LEDGE = null;
  function ledgeAway() {
    const kept = root.document && PA.Snap && PA.Snap.ok && PA.Selection && PA.Selection.keep ? PA.Selection.keep() : Promise.resolve(null);
    const W = away();
    return Promise.all([kept.then((v) => v || W.ledge, () => W.ledge), W.head]).then(([v]) => v);
  }
  function away() {
    const none = { ledge: Promise.resolve(null), head: Promise.resolve(null) };
    if (!PA.GEN || !root.Worker || !root.Blob || !root.URL || !PA.ClimberHead || !PA.ClimberHead.prime) return none;
    try {
      const id = (loadSave().set || {}).climber, red = (PA.CLIMBERS.includes(id) ? id : PA.CLIMBERS[0]) !== 'rook';
      const main = (red) => {
        const P = self.PA, bufs = (o) => Object.values(o).map((v) => v.buffer);
        const head = (r) => {
          const m = P.ClimberHead.meshes(r), t = (x) => ({ P: Float64Array.from(x.P), I: Uint32Array.from(x.I) });
          m.skin = t(m.skin); m.cap = t(m.cap);
          self.postMessage({ head: m }, [m.skin.P.buffer, m.skin.I.buffer, m.cap.P.buffer, m.cap.I.buffer]);
        };
        head(red);
        const L = P.Ledge, a = L.rock(false, L.Color), b = L.rock(true, L.Color);
        self.postMessage({ rock: a, step: b }, bufs(a).concat(bufs(b)));
        head(!red);
        self.postMessage({ end: true });
      };
      const url = root.URL.createObjectURL(new root.Blob([PA.GEN, '\n;(' + main.toString() + ')(' + JSON.stringify(red) + ');'], { type: 'text/javascript' })), w = new root.Worker(url);
      let okL, okH, timer = 0;
      const out = { ledge: new Promise((ok) => (okL = ok)), head: new Promise((ok) => (okH = ok)) };
      const end = () => { root.clearTimeout(timer); w.terminate(); root.URL.revokeObjectURL(url); okL(null); okH(null); };
      w.onmessage = (e) => {
        const d = e.data || {};
        if (d.head) { try { PA.ClimberHead.prime(d.head); } catch (err) { /* made here then */ } if (d.head.red === red) okH(true); }
        if (d.rock && d.step) okL(d);
        if (d.end) end();
      };
      w.onerror = end;
      timer = root.setTimeout(end, 30000);
      return out;
    } catch (e) { return none; }
  }
  // (what was kept of the island the page is to open on, snap.js, is asked for first: with it the start is shown at once)
  function boot() {
    LEDGE = ledgeAway();
    let done = false, timer = 0;
    // (the title is painted before the game is made: a frame is let through first, or a moment where none comes, as
    // in a tab not shown)
    // (with the names it will have, as ui() and syncWorld() will put them)
    try {
      const set = loadSave().set || {}, c = PA.CLIMBERS.includes(set.climber) ? set.climber : PA.CLIMBERS[0], A = asked(), r = A ? null : loadRun();
      const w = PA.Worlds.get(A ? A.world : r ? r.world : statusOf(set.world) === 'finished' ? set.world : PA.Worlds.default), st = statusOf(w.id);
      $('player-name').textContent = c[0].toUpperCase() + c.slice(1);
      $('worlds').textContent = w.name;
      $('world-label').textContent = st === 'finished' ? 'World' : 'World · ' + st;
    } catch (e) { /* named when the game is made */ }
    const painted = new Promise((ok) => { root.requestAnimationFrame(() => root.setTimeout(ok, 0)); root.setTimeout(ok, 250); });
    const go = (s) => { if (!done) { done = true; root.clearTimeout(timer); painted.then(() => start(s)); } };
    // (what this machine kept comes first; only with none, the start the build baked: fetched then, and given three
    // seconds to come)
    const bk = () => { const b = baked(); if (!b) return go(null); root.clearTimeout(timer); timer = root.setTimeout(() => go(null), 3000); b.then(go, () => go(null)); };
    timer = root.setTimeout(() => go(null), 1500);
    if (EARLY) EARLY.then((s) => (s ? go(s) : bk()), bk); else bk();
  }
  // (asked for as soon as this script is read, before the page is ready)
  const EARLY = root.document && PA.Snap && PA.Snap.ok ? PA.Snap.load(loadRun() ? 'resume' : 'open') : null;
  // (the baked start, snap.js decode: for a page with no climb to take up, whose baked island has not been climbed
  // already)
  const baked = () => {
    try {
      let w = (loadSave().set || {}).world;
      if (statusOf(w) !== 'finished') w = PA.Worlds.default;
      const B = PA.BAKE && PA.BAKE[w];
      if (!root.document || !B || asked() || loadRun() || !root.fetch || !root.DecompressionStream || root.localStorage.getItem(BAKED_KEY + w)) return null;
      return root.fetch(B.url).then((r) => { if (!r.ok) throw new Error('no baked start'); return new root.Response(r.body.pipeThrough(new root.DecompressionStream('gzip'))).arrayBuffer(); }).then((buf) => PA.Snap.decode(buf)).catch(() => null);
    } catch (e) { return null; }
  };
  function start(snap) {
    if (!root.THREE) { const f = $('fatal'); f.style.display = 'flex'; f.textContent = 'The renderer could not be loaded. Check your connection and reload.'; $('screens').style.display = 'none'; return; }
    try {
      const g = new Game(snap);
      PA.game = g;
      if (PA.Marks) PA.Marks.note('game');
      // hooks for automated checks
      PA.debug = {
        begin() { g.manual = true; g.free = true; g.wantPlay = true; g.play(); },
        step(n, dtRender) { for (let i = 0; i < n; i++) g.advance(dtRender || 1 / 60); },
        // the same without drawing each frame (the last few are drawn, so what moves with the frames catches up)
        sim(n) { g.noDraw = true; for (let i = 0; i < n - 12; i++) g.advance(1 / 60); g.noDraw = false; for (let i = 0; i < Math.min(n, 12); i++) g.advance(1 / 60); },
        key(k, down) { g.held[k] = !!down; if (down) g.latch[k] = true; },
        look(yaw, pitch) { g.yaw = yaw; g.pitch = pitch; },
        tp(x, y, z) { const p = g.player; p.pos.x = x; p.pos.y = y; p.pos.z = z; p.vel.x = p.vel.y = p.vel.z = 0; p.syncEye(); p.camS.x = p.camS.v = 0; p.camStep = 0; p.prevEye.x = p.eye.x; p.prevEye.y = p.eye.y; p.prevEye.z = p.eye.z; g.camPY = g.camY = p.eye.y; },
        // stand somewhere else on the mountain (x, z): the rock there is grown first
        go(x, z, yaw) { g.region.update(x, z, Infinity); g.drain(true); const y = g.region.groundAt(x, z); this.tp(x, y + 0.02, z); if (yaw !== undefined) g.yaw = yaw; return y; },
        // re-render the last frame from outside the body (to look at the hands)
        view(px, py, pz, tx, ty, tz, fov) { const c = g.R.camera; c.position.set(px, py, pz); c.lookAt(tx, ty, tz); c.fov = fov || 40; c.updateProjectionMatrix(); c.updateMatrixWorld(); const s = Object.assign({}, g.lastS, { dt: 0, marks: [null, null], distress: 0, pulse: 0, first: false, hideHead: false }); g.R.frame(s); c.rotation.order = 'YXZ'; },
        hand(i) { const h = g.R.hands.hands[i]; return [h.pos.x, h.pos.y, h.pos.z]; },
        third(on) { if ((g.set.view === 'third') !== !!on) g.toggleView(); },
        run(seed, world, era) { g.manual = true; g.forceEra = era || null; g.newRun(seed, undefined, world); const sp = g.region.spawn; g.region.update(sp.x, sp.z, Infinity, 5); g.region.settle(); g.placeAtStart(); g.drain(true); g.free = true; g.wantPlay = true; g.play(); g.fade = 0; g.fadeTo = 0; },
        info() { const p = g.player; return { state: g.state, mode: p.mode, pos: [p.pos.x, p.pos.y, p.pos.z], stamina: p.stamina, cold: p.cold, ground: p.onGround, hands: p.hands.map((h) => h.state), place: g.chunk.place.id, alt: g.altitude(), chunks: g.region.chunks.length, building: g.R.jobs.length }; },
        chunk() { return g.chunk; },
        keep() { return g.keep(); },
        region() { return g.region; },
        settle() { while (g.R.busy) g.R.pump(1000); },
      };
    } catch (e) {
      if (root.console) root.console.error(e);
      // (what was kept may be what broke it: it is let go of, and the page opened once more without)
      let again = false;
      try { if (snap && !root.sessionStorage.getItem('onsight/retried')) { root.sessionStorage.setItem('onsight/retried', '1'); if (snap.baked) root.localStorage.setItem(BAKED_KEY + snap.world, '1'); again = true; } } catch (err) { /* no storage */ }
      if (again) { Promise.all([PA.Snap.drop('open'), PA.Snap.drop('resume')]).then(() => root.location.reload(), () => root.location.reload()); return; }
      const f = $('fatal'); f.style.display = 'flex'; f.textContent = 'This browser could not start the renderer (WebGL 2 is required).'; $('screens').style.display = 'none';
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
