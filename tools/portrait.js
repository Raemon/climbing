// portrait.js — the title screen's climber alone, photographed in seconds rather than the minutes the whole page takes:
// the real Selection pass (src/selection.js) on a plain backdrop, with only the files the climber needs loaded.
//   node tools/portrait.js [ids] [times] [out]      e.g. node tools/portrait.js ember,rook 0.5,3,8.5
// Writes test/out/portrait/<id>-<t>.png (the whole frame) and <id>-<t>-face.png (the head, close).
// STRIP=n also writes n frames a tenth of a second apart from each time, side by side, to read the motion.
// SIZE=WxH sets the frame (default 1280x720). LAND=<png> puts that picture behind instead of the plain backdrop.
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const [ids = 'ember,rook', times = '0.5,3,8.5', out = path.join(ROOT, 'test', 'out', 'portrait')] = process.argv.slice(2);
const [W, H] = (process.env.SIZE || '1280x720').split('x').map(Number);
const FILES = ['core', 'noise', 'world', 'player', 'hands', 'body', 'climberPaint', 'climberHead', 'climbers', 'climberModel', 'selection'];

const page = (land) => `<!doctype html><html><head><style>html,body{margin:0;background:#000;overflow:hidden}</style></head><body>
<div id="turn"></div><strong id="player-name"></strong>
<script src="file://${path.join(ROOT, 'vendor', 'three.min.js')}"></script>
<script src="file://${path.join(ROOT, 'vendor', 'three-gltf.min.js')}"></script>
${FILES.map((f) => `<script src="file://${path.join(ROOT, 'src', f + '.js')}"></script>`).join('\n')}
<script>
(() => {
  const T = THREE, W = ${W}, H = ${H};
  const r = new T.WebGLRenderer({ antialias: false });
  r.setSize(W, H); r.setPixelRatio(1); r.setClearColor(0x000000, 0);
  r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = T.NoToneMapping;
  document.body.appendChild(r.domElement);
  const pscene = new T.Scene(), pcam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2));
  quad.frustumCulled = false; pscene.add(quad);
  const R = { r, W, H, camera: { aspect: W / H }, quad, U: { uGhost: { value: 0 } }, frame() {}, pump() {},
    pass(mat, target) { quad.material = mat; r.setRenderTarget(target); r.render(pscene, pcam); } };
  const sel = (window.SEL = new PA.Selection(R));
  // the haze of the Fells' opening view, darker toward the ground, as the land target holds it
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#b9b0a3'); grad.addColorStop(0.55, '#cdc2b2'); grad.addColorStop(0.72, '#8d8679'); grad.addColorStop(1, '#3d3b37');
  g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
  const tex = new T.CanvasTexture(c);
  sel.view = { ready: true, age: 0, next: 0, region: { spawn: { x: 0, z: 0 }, settled: true, pending: () => false }, remember: false };
  sel.draw({ dt: 0.016 });
  sel.mix.uniforms.land.value = tex;
  ${land ? `const img = new Image(); img.onload = () => { const t = new T.Texture(img); t.needsUpdate = true; sel.mix.uniforms.land.value = t; window.LAND_OK = true; }; img.src = ${JSON.stringify('file://' + land)};` : 'window.LAND_OK = true;'}
  // stand the climber at time t and draw (the idle's springs are run up to it at 60 frames a second)
  window.shoot = (id, t, turn) => {
    sel.choose(id);
    if (sel.portrait.model && !window.DRIVE_BESIDE) sel.portrait.scene.traverse((q) => { if (q.isMesh && q.name && (q.name.startsWith('ember/') || q.name.startsWith('rook/'))) q.layers.set(31); });
    sel.target = turn || 0; sel.turn = turn || 0;
    const dt = 1 / 60, from = Math.max(0, t - 4);
    sel.time = from;
    for (let s = from; s < t - 1e-6; s += dt) sel.portrait.pose((sel.time += dt), dt);
    sel.time = t - dt;
    sel.draw({ dt }, false);
    // where the head is on the screen, for the close crop
    const cam = sel.portrait.camera, p = sel.portrait.body.head.getWorldPosition(new T.Vector3()).project(cam);
    const hx = (p.x * 0.5 + 0.5) * W, hy = (0.5 - p.y * 0.5) * H, s = H * 0.11;
    window.__head = { x: Math.max(0, Math.round(hx - s)), y: Math.max(0, Math.round(hy - s * 1.1)), width: Math.round(2 * s), height: Math.round(2 * s) };
    const f = sel.portrait.body.pelvis.getWorldPosition(new T.Vector3()).project(cam);
    const fx = (f.x * 0.5 + 0.5) * W, fy = (0.5 - f.y * 0.5) * H, b = H * 0.36;
    window.__body = { x: Math.max(0, Math.round(fx - b * 0.75)), y: Math.max(0, Math.round(fy - b * 1.05)), width: Math.round(b * 1.5), height: Math.min(H - Math.max(0, Math.round(fy - b * 1.05)), Math.round(b * 2.1)) };
    return true;
  };
  // the head alone, close, from straight on (yaw 0) or turned: the sculpt and the paint, through the same curve
  window.closeup = (yaw, dist) => {
    const P = sel.portrait, head = P.body.head.getWorldPosition(new T.Vector3());
    const q = P.body.head.getWorldQuaternion(new T.Quaternion()), fwd = new T.Vector3(0, 0, -1).applyQuaternion(q);
    fwd.y = 0; fwd.normalize().applyAxisAngle(new T.Vector3(0, 1, 0), yaw || 0);
    const cam = new T.PerspectiveCamera(22, W / H, 0.05, 10);
    cam.position.copy(head).addScaledVector(fwd, dist || 0.75); cam.position.y += 0.02;
    cam.lookAt(head.x, head.y - 0.03, head.z);
    r.setRenderTarget(sel.rt); r.clear(); r.render(P.scene, cam); R.pass(sel.mix, null);
    return true;
  };
  // GLB=<file>: a model stood beside the climber under the same light (bytes passed in, so no file fetch)
  window.addModel = (b64, x, turn) => new Promise((done, fail) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;
    const L = new T.GLTFLoader();
    L.setMeshoptDecoder && T.MeshoptDecoder && L.setMeshoptDecoder(T.MeshoptDecoder);
    L.parse(bin, '', (g) => {
      const m = g.scene;
      if (!window.DRIVE) { m.position.set(x, 0, 0); m.rotation.y = turn; }
      const only = window.MODEL_ONLY ? new RegExp(window.MODEL_ONLY) : null;
      m.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; if (only && !only.test(o.name)) o.visible = false; } });
      window.MODEL = g;
      if (window.DRIVE) {
        // in the climber's place: the rig's own meshes hidden, the model driven by the rig
        const P = sel.portrait, model = (P.model = new PA.ClimberModel(g));
        sel.actor.add(model.group);
        if (window.BESIDE) { model.offset = new T.Vector3(-0.85, 0, 0.1); window.DRIVE_BESIDE = true; return done({ driven: true, beside: true }); }
        for (const o of [P.body.root, P.hands.root]) o.traverse((q) => { if (q.isMesh) q.layers.set(31); });
        P.scene.traverse((q) => { if (q.isMesh && q.name && (q.name.startsWith('ember/') || q.name.startsWith('rook/'))) q.layers.set(31); });
        return done({ driven: true });
      }
      sel.portrait.scene.add(m);
      const box = new T.Box3().setFromObject(m);
      done({ min: box.min.toArray(), max: box.max.toArray() });
    }, fail);
  });
  // the model alone, close: from in front (yaw 0, the way it faces) or turned, framed by its skeleton (a skinned
  // mesh's own bounds are of its bind pose, and quantized)
  window.modelShot = (yaw, part) => {
    const m = window.MODEL.scene;
    m.updateMatrixWorld(true);
    const at = (n) => { const b = m.getObjectByName(n); return b ? b.getWorldPosition(new T.Vector3()) : null; };
    const head = at('head') || new T.Vector3(m.position.x, 1.5, m.position.z), foot = at('foot_l') || new T.Vector3(head.x, 0.07, head.z);
    const c = head.clone().lerp(foot, 0.5);
    const look = part === 'head' ? head.clone().add(new T.Vector3(0, 0.06, 0)) : part === 'chest' ? head.clone().add(new T.Vector3(0, -0.25, 0)) : c, h = part === 'head' ? 0.32 : part === 'chest' ? 0.75 : (head.y - foot.y + 0.3) * 1.08;
    const cam = new T.PerspectiveCamera(24, W / H, 0.05, 30), d = h / 2 / Math.tan((12 * Math.PI) / 180);
    const dir = new T.Vector3(0, 0, 1).applyAxisAngle(new T.Vector3(0, 1, 0), m.rotation.y + (yaw || 0));
    cam.position.copy(look).addScaledVector(dir, d); cam.lookAt(look);
    const hidden = []; sel.portrait.scene.traverse((o) => { if (o.isMesh && !isIn(o, m) && o.visible && part !== 'scene') { o.visible = false; hidden.push(o); } });
    r.setRenderTarget(sel.rt); r.clear(); r.render(sel.portrait.scene, cam); R.pass(sel.mix, null);
    for (const o of hidden) o.visible = true;
    return true;
  };
  const isIn = (o, root) => { for (let p = o; p; p = p.parent) if (p === root) return true; return false; };
  window.ready = true;
})();
</script></body></html>`;

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const html = path.join(out, '_portrait.html');
  fs.writeFileSync(html, page(process.env.LAND && path.resolve(process.env.LAND)));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
  const pg = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  pg.on('pageerror', (e) => console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(0, 3).join(' | ')));
  pg.on('console', (m) => { if (m.type() === 'error') console.log('[page]', m.text().slice(0, 400)); });
  await pg.goto('file://' + html);
  await pg.waitForFunction(() => window.ready && window.LAND_OK, null, { timeout: 60000 });
  if (process.env.GLB) {
    const b64 = fs.readFileSync(process.env.GLB).toString('base64');
    if (process.env.MODEL_ONLY) await pg.evaluate((r) => { window.MODEL_ONLY = r; }, process.env.MODEL_ONLY);
    if (process.env.DRIVE) await pg.evaluate((b) => { window.DRIVE = true; window.BESIDE = b; }, !!process.env.BESIDE);
    const box = await pg.evaluate(([b, x, turn]) => window.addModel(b, x, turn), [b64, +(process.env.GLB_X || -0.9), +(process.env.GLB_TURN || Math.PI + 0.42)]);
    console.log('model box', JSON.stringify(box));
    if (process.env.MODEL_SHOTS) {
      await pg.evaluate(() => window.shoot('ember', 1, 0));
      for (const [k, yaw, part] of process.env.MODEL_SHOTS.split(',').map((x) => x.split(':')).map(([y, p]) => [y + (p || ''), +y, p])) {
        await pg.evaluate(([yaw, part]) => window.modelShot(yaw, part), [yaw, part]);
        await pg.screenshot({ path: path.join(out, 'model-' + k + '.png') });
      }
      console.log('model shots', process.env.MODEL_SHOTS);
    }
  }
  const strip = +process.env.STRIP || 0, turn = +process.env.TURN || 0;
  // VIDEO=seconds: each climber's idle played from the start at 30 frames a second, to <id>.mp4 (ffmpeg)
  if (process.env.VIDEO) {
    const { execFileSync } = require('child_process'), fps = 30, n = Math.round(+process.env.VIDEO * fps);
    for (const id of ids.split(',')) {
      const dir = path.join(out, id + '-frames');
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      await pg.evaluate((id) => window.shoot(id, 0, 0), id);
      for (let k = 0; k < n; k++) {
        await pg.evaluate((dt) => { window.SEL.draw({ dt }, false); return true; }, 1 / fps);
        await pg.screenshot({ path: path.join(dir, String(k).padStart(4, '0') + '.png') });
      }
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(dir, '%04d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', path.join(out, id + '.mp4')]);
      console.log(path.join(out, id + '.mp4'));
    }
    await browser.close();
    return;
  }
  for (const id of ids.split(',')) {
    for (const t of times.split(',').map(Number)) {
      await pg.evaluate(([id, t, turn]) => window.shoot(id, t, turn), [id, t, turn]);
      const file = path.join(out, `${id}-${t}.png`);
      await pg.screenshot({ path: file });
      // the head, close: where the climber stands on the left of the frame
      const [head, body] = await pg.evaluate(() => [window.__head, window.__body]);
      await pg.screenshot({ path: path.join(out, `${id}-${t}-face.png`), clip: head });
      await pg.screenshot({ path: path.join(out, `${id}-${t}-body.png`), clip: body });
      if (process.env.CLOSE) for (const yaw of process.env.CLOSE.split(',').map(Number)) {
        await pg.evaluate((yaw) => window.closeup(yaw), yaw);
        await pg.screenshot({ path: path.join(out, `${id}-${t}-close${yaw}.png`) });
      }
      console.log(file);
      for (let k = 1; k < strip; k++) {
        await pg.evaluate(([id, t, turn]) => window.shoot(id, t, turn), [id, t + k * 0.1, turn]);
        await pg.screenshot({ path: path.join(out, `${id}-${t}-s${k}.png`) });
      }
    }
  }
  await browser.close();
})().catch((e) => { console.error(String(e).slice(0, 800)); process.exit(1); });
