// poses_stage.js — runs inside the page tools/poses.js builds: the climber (sim, body, arms, and a kit from
// climbers.js) on a plain test wall, stepped a frame at a time as the game steps it (as test/rig.js does), and drawn
// from cameras that stand off round it. A shot is one row of views of a moment, or a strip of frames of a motion
// (one row per view); each comes back as a PNG data URL with its labels drawn on.
(function () {
  'use strict';
  const PA = window.PA, THREE = window.THREE, DT = 1 / 120;
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const mkInput = () => ({ mx: 0, mz: 0, run: false, jump: false, jumpPressed: false, crouch: false, crouchPressed: false, grab: [false, false], grabPressed: [false, false], yaw: 0, pitch: 0 });

  const canvas = document.createElement('canvas');
  document.body.appendChild(canvas);
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  R.setPixelRatio(1); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.outputColorSpace = THREE.SRGBColorSpace;
  const ink = document.createElement('canvas'), ctx = ink.getContext('2d');

  class Stage {
    constructor(climber, opts) {
      opts = opts || {};
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0xc9d3da);
      this.U = { uGlow: { value: 1 }, uTime: { value: 0 } };
      const hemi = new THREE.HemisphereLight(0xdfe8f0, 0x5a5046, 1.1); this.scene.add(hemi);
      const sun = (this.sun = new THREE.DirectionalLight(0xfff1dc, 2.4));
      sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
      const sc = sun.shadow.camera; sc.left = sc.bottom = -3; sc.right = sc.top = 3; sc.near = 0.5; sc.far = 30; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
      this.scene.add(sun); this.scene.add(sun.target);
      this.hands = new PA.Hands(this.scene, this.U);
      this.body = new PA.Body(this.scene, this.U);
      this.climbers = new PA.Climbers(this.body, this.hands, this.U);
      this.climbers.select(climber || 'classic');
      this.climber = climber || 'classic';
      this.feel = new PA.Feel();
      this.inp = mkInput();
      this.want = { mx: 0, mz: 0, run: false, jump: false, crouch: false, grab: [false, false], yaw: 0, pitch: 0 };
      this.eye = V(); this.fwd = V(0, 0, -1); this.aim = V();
      this.cam = new THREE.PerspectiveCamera(74, 16 / 9, 0.05, 100); this.cam.rotation.order = 'YXZ';
      this.view = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
      this.time = 0; this.first = !!opts.first; this.events = []; this.shots = []; this.wallMeshes = [];
    }

    // a wall facing +z at z = 0 (top `top`), a floor at y = 0, and holds on the wall: [{x, y, w, d}]; plus any boxes
    // [x0, y0, z0, x1, y1, z1, opts]
    wall(holds, o) {
      o = o || {};
      const w = new PA.World();
      w.add(-20, -1, -6, 20, 0, 20, { kind: 'ground' });
      if (o.top !== 0) w.add(-20, 0, -6, 20, o.top || 12, 0, { kind: 'wall' });
      for (const b of o.boxes || []) w.add(b[0], b[1], b[2], b[3], b[4], b[5], b[6]);
      for (const q of holds) w.add(q.x - q.w / 2, q.y - 0.08, q.z0 || 0, q.x + q.w / 2, q.y, (q.z0 || 0) + (q.d || 0.12), { thin: true, kind: 'hold' });
      w.killY = -30; w.buildLedges();
      this.setWorld(w);
      return w;
    }
    setWorld(w) {
      this.w = w;
      for (const m of this.wallMeshes) { this.scene.remove(m); m.geometry.dispose(); }
      this.wallMeshes = [];
      const mats = { ground: new THREE.MeshStandardMaterial({ color: 0x7c8466, roughness: 0.95 }), wall: new THREE.MeshStandardMaterial({ color: 0x9a948c, roughness: 0.92 }), hold: new THREE.MeshStandardMaterial({ color: 0xd9c08e, roughness: 0.8 }) };
      for (const b of w.boxes) {
        const g = new THREE.BoxGeometry(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0);
        const m = new THREE.Mesh(g, mats[b.kind] || mats.wall);
        m.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
        m.castShadow = b.kind !== 'ground'; m.receiveShadow = true;
        this.scene.add(m); this.wallMeshes.push(m);
      }
    }
    // the body stood at (x, y, z) facing yaw
    spawn(x, y, z, yaw) {
      const pl = (this.pl = new PA.Player(this.w));
      pl.gripMode = 'toggle';
      pl.reset({ x, y, z, yaw: yaw || 0 });
      this.want.yaw = yaw || 0; this.want.pitch = 0;
      return pl;
    }
    // the body hanging with its eye at (x, ey, z) and each hand on the edge at the given point ([x, y] or null)
    hangAt(x, ey, z, L, Rr) {
      const pl = this.spawn(x, ey - PA.TUNE.hangEye, z, 0);
      pl.eye.x = x; pl.eye.y = ey; pl.eye.z = z;
      pl.mode = 'loco'; pl.enterHang();
      pl.hn.x = 0; pl.hn.z = 1;
      [L, Rr].forEach((q, i) => { if (q) this.put(i, q[0], q[1]); });
      return pl;
    }
    // a hand put straight onto the edge at (x, y) (facing +z)
    put(i, x, y) {
      const pl = this.pl, h = pl.hands[i];
      const L = this.w.ledges.find((l) => l.nz === 1 && Math.abs(l.y - y) < 0.01 && x >= l.lo - 1e-6 && x <= l.hi + 1e-6);
      if (!L) throw new Error('no edge at ' + x + ', ' + y);
      h.hold = pl.makeHold(L, x); h.state = 'grip'; h.seq++; h.gripT = 0; h.armed = false;
      return h.hold;
    }

    // one drawn frame: two ticks of the sim, then the body and the arms (test/rig.js)
    frame() {
      const pl = this.pl, inp = this.inp, want = this.want;
      for (let k = 0; k < 2; k++) {
        inp.mx = want.mx; inp.mz = want.mz; inp.run = !!want.run; inp.yaw = want.yaw; inp.pitch = want.pitch;
        inp.jumpPressed = want.jump && !inp.jump; inp.jump = want.jump;
        inp.crouchPressed = want.crouch && !inp.crouch; inp.crouch = want.crouch;
        for (let i = 0; i < 2; i++) { inp.grabPressed[i] = want.grab[i] && !inp.grab[i]; inp.grab[i] = want.grab[i]; }
        pl.aim.on = false;
        pl.tick(DT, inp);
        for (const e of pl.events) { e.t = pl.time; this.events.push(e); }
        pl.events.length = 0;
      }
      const dt = 1 / 60;
      this.time += dt; this.U.uTime.value = this.time;
      const yaw = want.yaw, pitch = want.pitch, cp = Math.cos(pitch);
      const F = this.feel.update(dt, pl, this.body, this.time, 1);
      this.eye.set(pl.eye.x + F.x, pl.eye.y + pl.stepOff + F.y, pl.eye.z + F.z);
      this.fwd.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
      if (this.first) this.aim.copy(this.eye);
      else this.aim.set(this.eye.x - F.x * 0.8, this.eye.y - F.y * 0.8, this.eye.z - F.z * 0.8).addScaledVector(this.fwd, -2).add(V(Math.cos(yaw) * 0.36, 0.3, -Math.sin(yaw) * 0.36));
      this.cam.position.copy(this.aim); this.cam.rotation.set(pitch, yaw, 0); this.cam.updateMatrixWorld();
      const c = { player: pl, eye: this.eye, yaw, pitch, bodyYaw: pl.bodyYaw, alpha: 1, time: this.time, fwd: this.fwd, visible: true, first: false, hideHead: false, aim: this.aim, body: this.body, feel: this.feel, cam: this.cam };
      this.body.update(dt, c);
      this.hands.update(dt, c);
      this.climbers.update(dt, this.time, pl.vel.y, pl.heave || 0);
    }
    // run for a while; ctrl(t, want, pl) may return 'stop'
    run(seconds, ctrl) {
      const n = Math.round(seconds * 60);
      for (let i = 0; i < n; i++) { if (ctrl && ctrl(i / 60, this.want, this.pl) === 'stop') return i / 60; this.frame(); }
      return seconds;
    }
    // turn the view to look at (x, y, z) from the eye. (The holds a hand goes for are found along the eye's line of
    // sight here, as through the eye; the camera the arms keep an empty hand in sight of stands behind, as in play)
    lookAt(x, y, z) {
      const e = this.pl.eye, dx = x - e.x, dy = y - e.y - this.pl.stepOff, dz = z - e.z;
      this.want.yaw = Math.atan2(-dx, -dz); this.want.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    }
    // a click of a hand (pressed for a frame or two)
    click(i, ctrl) { this.run(0.05, (t, w, p) => { w.grab[i] = true; if (ctrl) ctrl(t, w, p); }); this.want.grab[i] = false; }

    // ---- cameras. Round the middle of the body: the wall's normal n (out of the rock), along it t (the body's right)
    centre(out) { return out.copy(this.body.P).lerp(this.body.N, 0.35); }
    place(kind, C, fit) {
      const pl = this.pl, nx = pl.mode === 'hang' ? pl.hn.x : Math.sin(pl.bodyYaw), nz = pl.mode === 'hang' ? pl.hn.z : Math.cos(pl.bodyYaw), tx = nz, tz = -nx;
      const v = this.view, D = (fit || 1) * 4.2;
      let dx, dy, dz;
      if (kind === 'side') { dx = tx + nx * 0.06; dz = tz + nz * 0.06; dy = 0.02; } // from the climber's right, in profile
      else if (kind === 'left') { dx = -tx + nx * 0.06; dz = -tz + nz * 0.06; dy = 0.02; }
      else if (kind === 'front') { dx = -nx; dz = -nz; dy = 0.05; } // from inside the rock (the wall is not drawn)
      else if (kind === 'back34') { dx = nx * 0.75 + tx * 0.62; dz = nz * 0.75 + tz * 0.62; dy = 0.32; } // three-quarter behind, high
      else if (kind === 'back') { dx = nx; dz = nz; dy = 0.18; } // square behind, as the game's camera
      else if (kind === 'below') { dx = nx * 0.8 - tx * 0.45; dz = nz * 0.8 - tz * 0.45; dy = -0.55; } // under and behind, to the left
      else if (kind === 'front34') { dx = -nx * 0.8 + tx * 0.6; dz = -nz * 0.8 + tz * 0.6; dy = 0.12; }
      else { dx = nx; dz = nz; dy = 0; }
      const l = Math.hypot(dx, dy, dz);
      v.position.set(C.x + (dx / l) * D, C.y + (dy / l) * D, C.z + (dz / l) * D);
      v.lookAt(C);
    }
    // render the current moment into cell (x, y, w, h) of the sheet, from kind
    cell(kind, x, y, w, h, H, fit, C) {
      C = C || this.centre(V());
      this.place(kind, C, fit);
      this.view.aspect = w / h; this.view.fov = 30; this.view.updateProjectionMatrix();
      this.sun.position.set(C.x + 3, C.y + 6, C.z + 5); this.sun.target.position.copy(C); this.sun.target.updateMatrixWorld();
      R.setViewport(x, H - y - h, w, h); R.setScissor(x, H - y - h, w, h); R.setScissorTest(true);
      const hide = kind === 'front' ? this.wallMeshes.filter((m) => m.material.color.getHex() !== 0xd9c08e) : [];
      for (const m of hide) m.visible = false;
      R.render(this.scene, this.view);
      for (const m of hide) m.visible = true;
    }
    // the sheet: a canvas W x H, cleared; labels drawn after
    begin(W, H) { R.setSize(W, H, false); canvas.width = W; canvas.height = H; R.setClearColor(0xc9d3da, 1); R.setScissorTest(false); R.clear(); this.labels = []; this.W = W; this.H = H; }
    label(x, y, text) { this.labels.push([x, y, text]); }
    end(name) {
      ink.width = this.W; ink.height = this.H;
      ctx.drawImage(canvas, 0, 0);
      ctx.font = '13px sans-serif'; ctx.textBaseline = 'top';
      for (const [x, y, t] of this.labels) { const m = ctx.measureText(t).width; ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x + 3, y + 3, m + 8, 18); ctx.fillStyle = '#fff'; ctx.fillText(t, x + 7, y + 5); }
      this.shots.push({ name: name + '_' + this.climber, url: ink.toDataURL('image/png') });
    }
    // a row of views of this moment
    pose(name, views, o) {
      o = o || {};
      views = views || ['side', 'back34', 'back', 'below', 'front'];
      const w = o.w || 360, h = o.h || 470, C = this.centre(V());
      this.begin(w * views.length, h);
      views.forEach((k, i) => { this.cell(k, i * w, 0, w, h, h, o.fit, C); this.label(i * w, 0, k); });
      this.label(0, h - 24, name + ' · ' + this.state());
      console.log(name + '_' + this.climber + ': ' + this.state());
      this.end(name);
    }
    // a strip of n frames over `seconds` of a motion driven by ctrl, a row for each view
    strip(name, seconds, n, ctrl, views, o) {
      o = o || {};
      views = views || ['side', 'back34'];
      const w = o.w || 230, h = o.h || 330, W = w * n, H = h * views.length;
      this.begin(W, H);
      // (the cameras stay where the first frame put them, so the motion reads against the wall)
      let C = null, t = 0;
      for (let k = 0; k < n; k++) {
        const t1 = (seconds * k) / Math.max(1, n - 1);
        if (k > 0) { const t0 = t; this.run(t1 - t0, (tt, w_, p) => (ctrl ? ctrl(t0 + tt, w_, p) : undefined)); t = t1; }
        else if (ctrl) ctrl(0, this.want, this.pl);
        if (!C || o.follow) { C = this.centre(V()); if (o.dy) C.y += o.dy; }
        views.forEach((v, j) => { this.cell(v, k * w, j * h, w, h, H, o.fit, C); });
        this.label(k * w, 0, t1.toFixed(2) + 's ' + this.pl.mode + (this.pl.mt ? ':' + this.pl.mt.kind : ''));
      }
      this.label(0, H - 24, name);
      this.end(name);
    }
    state() {
      const pl = this.pl, hs = pl.hands.map((h) => h.state[0]).join('');
      return pl.mode + ' hands ' + hs + ' feet ' + pl.feet + ' legs ' + this.body.legs.map((g) => (g.at ? g.at.kind : '-')).join('/') + ' · ' + this.metrics();
    }
    // the numbers an eye would check: how far the hips and the chest stand out from the rock (z = 0 here), the knees'
    // angles (180 straight), and how far each elbow is below its shoulder
    metrics() {
      const B = this.body, H = this.hands.hands, deg = (a) => Math.round((a * 180) / Math.PI);
      const knee = (g) => { const a = g.hip.clone().sub(g.knee).normalize(), b = g.foot.position.clone().sub(g.knee).normalize(); return deg(Math.acos(Math.max(-1, Math.min(1, a.dot(b))))); };
      return 'yaw ' + this.pl.bodyYaw.toFixed(2) + ' hip ' + B.P.z.toFixed(2) + ' neck ' + B.N.z.toFixed(2) + ' knee ' + B.legs.map(knee).join('/') + ' elbow-below ' + H.map((h) => (h.upper.position.y - h.E.y).toFixed(2)).join('/') + ' elbow-out ' + H.map((h) => (h.side * (h.E.clone().sub(h.upper.position).dot(B.right))).toFixed(2)).join('/');
    }
  }

  // ---- the situations
  const SC = {};
  // on flat ground, away from any wall: at rest; at a walk; at a run; and off a high ledge at a run, Ctrl at the
  // landing, over the shoulder and up. (`Cam` is where the cameras look: with the body as it goes)
  SC.stand = (S) => {
    S.wall([], { top: 0 }); S.spawn(0, 0.02, 8, 0.3);
    S.run(2);
    S.pose('stand', ['side', 'front34', 'front', 'back34', 'left']);
  };
  SC.walk = (S) => {
    S.wall([], { top: 0 }); S.spawn(0, 0.02, 18, 0);
    S.run(1.2, (t, w) => { w.mz = 1; });
    S.strip('walk', 0.9, 10, (t, w) => { w.mz = 1; }, ['side', 'front34'], { follow: true });
  };
  SC.jog = (S) => {
    S.wall([], { top: 0 }); S.spawn(0, 0.02, 18, 0);
    S.run(1.5, (t, w) => { w.mz = 1; w.run = true; });
    S.strip('run', 0.66, 10, (t, w) => { w.mz = 1; w.run = true; }, ['side', 'front34'], { follow: true });
  };
  SC.roll = (S) => {
    S.wall([], { top: 0, boxes: [[-3, 0, 6, 3, 5.5, 20, { kind: 'wall' }]] }); S.spawn(0, 5.52, 11, 0);
    const pl = S.pl;
    const ctl = (t, w) => { w.mz = 1; w.run = true; w.crouch = !pl.onGround && pl.vel.y < -11.5; };
    S.run(4, (t, w) => { ctl(t, w); return pl.vel.y < -11.5 ? 'stop' : undefined; });
    S.strip('roll', 1.3, 14, ctl, ['side', 'front34'], { follow: true });
  };
  // a wall of edges for hands and feet, in a lattice
  const lattice = (rows, cols, dx, dy, y0, d, w) => { const a = []; for (let r = 0; r < rows; r++) for (let c = -cols; c <= cols; c++) a.push({ x: c * dx + (r % 2) * dx / 2, y: y0 + r * dy, w: w || 0.22, d: typeof d === 'function' ? d(r, c) : d }); return a; };

  // hanging on two edges a little above the head, feet on small edges below
  SC.hang = (S) => {
    const holds = [{ x: -0.26, y: 2.3, w: 0.24, d: 0.12 }, { x: 0.26, y: 2.3, w: 0.24, d: 0.12 }];
    for (const [x, y] of [[-0.3, 0.75], [0.25, 0.6], [-0.2, 1.05], [0.32, 1.1], [0, 0.35]]) holds.push({ x, y, w: 0.18, d: 0.07 });
    S.wall(holds);
    S.hangAt(0, 2.2, 0.43, [-0.26, 2.3], [0.26, 2.3]);
    S.run(1.5, (t, w) => { S.lookAt(0, 2.6, 0); });
    S.pose('hang_feet');
    // one hand let go: the weight goes over to the other
    S.strip('let_go', 0.7, 8, (t, w) => { S.lookAt(0.1, 2.5, 0); w.grab[1] = t < 0.04; }, ['back', 'front']);
    S.run(1.0, () => { S.lookAt(0.1, 2.5, 0); });
    S.pose('hang_onearm');
  };
  // two edges, nothing for the feet but the bare face (smears)
  SC.smear = (S) => {
    S.wall([{ x: -0.26, y: 2.3, w: 0.24, d: 0.12 }, { x: 0.26, y: 2.3, w: 0.24, d: 0.12 }]);
    S.hangAt(0, 2.2, 0.43, [-0.26, 2.3], [0.26, 2.3]);
    S.run(1.8, () => { S.lookAt(0, 2.6, 0); });
    S.pose('hang_smear');
  };
  // a roof's lip: nothing under the feet at all
  SC.dangle = (S) => {
    S.wall([], { top: 0, boxes: [[-20, 0, -6, 20, 2.3, -0.9, { kind: 'wall' }], [-20, 2.0, -6, 20, 2.3, 0, { kind: 'wall' }]] });
    S.w.buildLedges();
    S.hangAt(0, 2.15, 0.31, [-0.22, 2.3], [0.22, 2.3]);
    S.run(1.8, () => { S.lookAt(0, 2.6, 0); });
    S.pose('hang_dangle');
    // across the lip and stopping: the legs swing with the body and settle
    S.strip('dangle_move', 2.4, 10, (t, w) => { w.mx = t < 0.9 ? 1 : 0; S.lookAt(S.pl.eye.x + 0.4, 2.6, 0); }, ['back', 'side'], { follow: true });
    S.want.mx = 0;
  };
  // pulling up between edges: a strip of the heave
  SC.heave = (S) => {
    const holds = lattice(7, 3, 0.5, 0.42, 1.0, (r, c) => (r < 3 ? 0.06 : 0.12)).filter((q) => !(q.y > 2.0 && q.y < 2.5));
    holds.push({ x: -0.25, y: 2.26, w: 0.24, d: 0.12 }, { x: 0.25, y: 2.26, w: 0.24, d: 0.12 });
    S.wall(holds);
    S.hangAt(0, 2.15, 0.43, [-0.25, 2.26], [0.25, 2.26]);
    S.run(1.2, () => { S.lookAt(0, 2.7, 0); });
    S.strip('heave', 1.6, 8, (t, w) => { w.mz = 1; S.lookAt(0, 2.9, 0); });
    S.want.mz = 0;
  };
  // reaching wide: let go with the left, and take an edge well out to the left and up
  SC.reach = (S) => {
    const holds = [{ x: -0.26, y: 2.3, w: 0.24, d: 0.12 }, { x: 0.26, y: 2.3, w: 0.24, d: 0.12 }, { x: -0.85, y: 2.5, w: 0.2, d: 0.12 }];
    for (const [x, y] of [[-0.3, 0.75], [0.25, 0.6], [-0.2, 1.05], [0.32, 1.1], [-0.65, 0.9], [0, 0.35]]) holds.push({ x, y, w: 0.18, d: 0.07 });
    S.wall(holds);
    S.hangAt(0, 2.2, 0.43, [-0.26, 2.3], [0.26, 2.3]);
    S.run(1.2, () => { S.lookAt(0, 2.6, 0); });
    S.click(0); S.run(0.5, () => S.lookAt(-0.85, 2.52, 0.06));
    S.strip('reach_wide', 1.2, 8, (t, w) => { S.lookAt(-0.85, 2.52, 0.06); w.grab[0] = t < 0.04; }, ['side', 'back34', 'back']);
    S.pose('reach_wide_end');
  };
  // sent for something far past its reach: out to it, short of it, and down; and onto a hold low across the body, that
  // the arm cannot keep
  SC.miss = (S) => {
    const holds = [{ x: -0.2, y: 2.3, w: 0.24, d: 0.12 }, { x: 1.3, y: 3.3, w: 0.2, d: 0.12 }, { x: -0.62, y: 1.72, w: 0.16, d: 0.12 }];
    for (const [x, y] of [[-0.3, 0.75], [0.25, 0.6], [-0.2, 1.05], [0.32, 1.1]]) holds.push({ x, y, w: 0.18, d: 0.07 });
    S.wall(holds);
    S.hangAt(0, 2.2, 0.43, [-0.2, 2.3], null);
    S.run(1.2, () => S.lookAt(1.3, 3.3, 0.06));
    S.strip('miss_far', 1.8, 9, (t, w) => { S.lookAt(1.3, 3.3, 0.06); w.grab[1] = t < 0.04; }, ['back', 'side']);
    S.want.grab[1] = false; S.run(0.1); S.click(1); S.run(0.9, () => S.lookAt(-0.62, 1.74, 0.06));
    S.strip('miss_across', 1.8, 9, (t, w) => { S.lookAt(-0.62, 1.74, 0.06); w.grab[1] = t < 0.04; }, ['back', 'side']);
  };
  // across a rail: D held
  SC.traverse = (S) => {
    const holds = [];
    for (let x = -3; x <= 3; x += 0.36) holds.push({ x, y: 2.3, w: 0.26, d: 0.12 });
    for (let x = -3; x <= 3; x += 0.45) holds.push({ x: x + 0.1, y: 0.95, w: 0.2, d: 0.07 }, { x: x + 0.3, y: 0.55, w: 0.2, d: 0.07 });
    S.wall(holds);
    S.hangAt(-1.08, 2.2, 0.43, [-1.08 - 0.18, 2.3], [-1.08 + 0.18, 2.3]);
    S.run(1.0, () => { S.lookAt(-1.08, 2.6, 0); });
    S.strip('traverse', 2.4, 8, (t, w) => { w.mx = 1; S.lookAt(S.pl.eye.x + 0.6, 2.5, 0); }, ['back', 'side'], { follow: true });
    S.want.mx = 0;
  };
  // up a wall of edges, a hand at a time: the feet step up high under the body
  SC.climb = (S) => {
    const holds = lattice(12, 3, 0.48, 0.38, 0.45, (r, c) => [0.12, 0.07, 0.05][(r + c + 9) % 3]);
    S.wall(holds);
    S.hangAt(0, 2.05, 0.43, null, null);
    // the two nearest edges over the head
    const near = (x, y) => holds.slice().sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    const a = near(-0.25, 2.2), b = near(0.25, 2.2);
    S.put(0, a.x, a.y); S.put(1, b.x, b.y);
    S.run(1.2, () => S.lookAt(0, 2.6, 0));
    S.pose('climb_start');
    // moves up the wall: pull up, let go with one hand and take the next edge up on its side, the other hand next
    const pl = S.pl;
    const moves = (n, shoot) => {
      let k = 0, seq = [];
      for (let m = 0; m < n; m++) {
        const i = m % 2, o = pl.hands[1 - i].hold || pl.hands[i].hold;
        seq.push(i);
      }
      let m = 0, tm = 0, tgt = null;
      return (t, w) => {
        const i = m % 2, h = pl.hands[i], o = pl.hands[1 - i];
        if (!tgt) { const oh = o.hold || h.hold; tgt = near(oh.x + (i ? 0.28 : -0.28), oh.y + 0.42); tm = t; }
        const u = t - tm;
        w.grab[i] = false; w.mz = 0;
        if (u < 0.55) { w.mz = 1; S.lookAt(tgt.x, tgt.y, 0.06); }
        else if (u < 0.6) { if (h.state === 'grip') w.grab[i] = true; }
        else if (u < 0.7) S.lookAt(tgt.x, tgt.y + 0.02, 0.06);
        else if (u < 0.75) w.grab[i] = true;
        else if (u > 1.25) { m++; tgt = null; }
      };
    };
    const ctl = moves(4);
    S.strip('climb_move', 2.4, 10, ctl, ['side', 'back34', 'back'], { follow: true });
    S.run(1.2, ctl);
    S.pose('climb_after');
  };
  // edges for the feet a little under the hips and nothing for them lower but the bare face: a frog squat, unless one
  // foot goes low; then a long reach out to the right from there
  SC.frog = (S) => {
    const holds = [{ x: -0.25, y: 2.3, w: 0.24, d: 0.12 }, { x: 0.25, y: 2.3, w: 0.24, d: 0.12 }, { x: 0.95, y: 2.4, w: 0.22, d: 0.12 }];
    for (const x of [-0.4, -0.15, 0.15, 0.4]) holds.push({ x, y: 1.12, w: 0.2, d: 0.07 });
    S.wall(holds);
    S.hangAt(0, 2.2, 0.43, [-0.25, 2.3], [0.25, 2.3]);
    S.run(1.6, () => S.lookAt(0.3, 2.7, 0));
    S.pose('frog');
    S.click(1); S.run(0.4, () => S.lookAt(0.95, 2.42, 0.06));
    S.strip('flag_reach', 1.2, 8, (t, w) => { S.lookAt(0.95, 2.42, 0.06); w.grab[1] = t < 0.04; }, ['back', 'side', 'front']);
    S.pose('flag_end');
  };
  // over the top of the wall: hands on its lip, W held
  SC.mantle = (S) => {
    const holds = [];
    for (const [x, y] of [[-0.3, 0.55], [0.25, 0.45], [-0.2, 0.9], [0.32, 0.95]]) holds.push({ x, y, w: 0.18, d: 0.07 });
    S.wall(holds, { top: 2.0 });
    S.hangAt(0, 1.92, 0.31, [-0.25, 2.0], [0.25, 2.0]);
    S.run(1.0, () => S.lookAt(0, 2.3, -0.6));
    S.pose('mantle_hang');
    S.strip('mantle', 3.6, 10, (t, w) => { w.mz = 1; S.lookAt(0, 2.25, -0.8); }, ['side', 'back34'], { follow: true });
  };
  // the same, the going over in fine steps
  SC.mantle_over = (S) => {
    S.wall([[-0.3, 0.55], [0.25, 0.45], [-0.2, 0.9], [0.32, 0.95]].map(([x, y]) => ({ x, y, w: 0.18, d: 0.07 })), { top: 2.0 });
    S.hangAt(0, 1.92, 0.31, [-0.25, 2.0], [0.25, 2.0]);
    S.run(1.0, () => S.lookAt(0, 2.3, -0.6));
    let t0 = -1;
    S.run(4, (t, w, p) => { w.mz = 1; S.lookAt(0, 2.25, -0.8); if (p.mode === 'mantle') return 'stop'; });
    S.strip('mantle_over', 0.9, 10, (t, w) => { w.mz = 1; S.lookAt(0, 2.25, -0.8); }, ['side', 'back34', 'left'], { follow: true });
  };
  // from the ground onto the wall: take two edges at reach, then pull on
  SC.start = (S) => {
    const holds = [{ x: -0.25, y: 2.0, w: 0.24, d: 0.12 }, { x: 0.25, y: 2.0, w: 0.24, d: 0.12 }, { x: -0.2, y: 2.45, w: 0.24, d: 0.12 }, { x: 0.3, y: 2.55, w: 0.24, d: 0.12 }];
    for (const [x, y] of [[-0.25, 0.45], [0.25, 0.6], [-0.2, 0.95], [0.32, 1.05]]) holds.push({ x, y, w: 0.18, d: 0.07 });
    S.wall(holds);
    S.spawn(0, 0.02, 0.45, 0);
    S.run(0.6, () => S.lookAt(-0.25, 2.0, 0.06));
    S.pose('start_stand');
    S.strip('start_on', 2.4, 10, (t, w) => {
      if (t < 0.5) { S.lookAt(-0.25, 2.02, 0.06); w.grab[0] = t > 0.05 && t < 0.1; }
      else if (t < 1.0) { S.lookAt(0.25, 2.02, 0.06); w.grab[1] = t > 0.55 && t < 0.6; }
      else { w.mz = 1; S.lookAt(0, 2.6, 0); }
    }, ['side', 'back34'], { follow: true });
  };
  // a running jump at a wall too high to vault: caught at the top, and pulled over
  SC.catch = (S) => {
    S.wall([], { top: 1.95 });
    S.spawn(0, 0.02, 6, 0);
    let jump = -1;
    S.run(0.9, (t, w, p) => { w.run = true; w.mz = 1; w.yaw = 0; w.pitch = 0; if (jump < 0 && p.pos.z < 1.25) jump = t; w.jump = jump >= 0 && t - jump < 0.18; if (jump >= 0) return 'stop'; });
    let t0 = S.time;
    S.strip('catch', 1.5, 10, (t, w, p) => { w.run = true; w.mz = 1; w.jump = t < 0.18; }, ['side', 'back34'], { follow: true });
  };
  // a wall-run: a run along a high wall, a jump, and the run on its face
  SC.wallrun = (S) => {
    S.wall([], { top: 0, boxes: [[-20, 0, -6, 20, 4, 0, { kind: 'wall' }]] });
    S.w.buildLedges();
    S.spawn(-9, 0.02, 0.9, -Math.PI / 2 + 0.25);
    let jump = -1;
    S.run(2.5, (t, w, p) => { w.run = true; w.mz = 1; w.yaw = -Math.PI / 2 + 0.25; if (jump < 0 && p.pos.x > -4.5) jump = t; w.jump = jump >= 0 && t - jump < 0.15; if (jump >= 0 && t - jump > 0.1) return 'stop'; });
    S.strip('wallrun', 1.4, 8, (t, w) => { w.run = true; w.mz = 1; w.jump = false; }, ['back', 'side'], { follow: true });
  };

  // a motion as film: every frame of it at 30 a second, from the side and from before, side by side (tools/poses.js FILM=1)
  const FILM = {
    walk: [4, (t, w) => { w.mz = 1; }], jog: [4, (t, w) => { w.mz = 1; w.run = true; }],
    all: [9, (t, w) => { w.mz = t > 0.8 && t < 7.6 ? 1 : 0; w.run = t > 2.4; w.crouch = t > 4 && t < 4.08; w.jump = t > 6 && t < 6.2; }],
  };
  function film(name, climber) {
    const [secs, ctl] = FILM[name], S = new Stage(climber), out = [];
    S.wall([], { top: 0, boxes: [[-20, -1, -70, 20, 0, -6, { kind: 'ground' }]] }); S.spawn(0, 0.02, 18, 0);
    for (let k = 0; k < secs * 30; k++) {
      S.run(1 / 30, (t, w) => ctl(k / 30 + t, w));
      S.begin(960, 540); const C = S.centre(V()); C.y = 0.95;
      S.cell('side', 0, 0, 480, 540, 540, 1.05, C); S.cell('front34', 480, 0, 480, 540, 540, 1.05, C);
      ink.width = 960; ink.height = 540; ctx.drawImage(canvas, 0, 0); out.push(ink.toDataURL('image/jpeg', 0.85));
    }
    return out;
  }
  window.POSES = {
    film,
    names: Object.keys(SC),
    run(name, climber) {
      const S = new Stage(climber);
      SC[name](S);
      return S.shots;
    },
  };
})();
