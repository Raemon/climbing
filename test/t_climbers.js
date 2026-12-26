'use strict';
const assert = require('node:assert/strict');
const { Rig, wallWorld, PA, THREE } = require('./rig');
require('../src/climberPaint');
require('../src/ledge');
require('../src/climberHead');
require('../src/emberHead');
require('../src/emberKit');
require('../src/climbers');
require('../src/selection');
require('../src/audio');
const vec = (...p) => new THREE.Vector3(...p);
const close = (a, b, msg) => assert.ok(a.distanceTo(b) < 1e-5, msg);
const origin = (o) => o.getWorldPosition(vec());

// Exercise the actual selection pass, including reorienting a previously rotated actor.
// No GPU or network is needed. Each mesh must reach its next joint on every turn.
const nodes = { turn: {}, 'player-name': {} };
globalThis.document = { getElementById: (id) => nodes[id], createElement: () => ({ getContext: () => ({ drawImage() {} }) }) };
const R = {
  quad: {},
  W: 960,
  H: 540,
  camera: { aspect: 16 / 9 },
  frame(s) {
    assert.equal(s.fade, 0);
    this.frames++;
  },
  frames: 0,
  pass() {},
  r: {
    domElement: { width: 960, height: 540 },
    setRenderTarget() {},
    clear() {},
    render(scene) {
      scene.updateMatrixWorld(true);
    },
  },
};
const select = new PA.Selection(R),
  p = select.portrait;
PA.Snap = { ok: false };
select.world({ world: 'fells', seed: 3 }, { spawn: { x: 0, z: 0 }, settled: true, pending: () => false }, true);
for (const id of [...PA.CLIMBERS, 'rook']) {
  select.choose(id);
  for (let i = 0; i < 320; i++) {
    select.target = i * 0.04;
    select.draw({ dt: 0.05, fade: 1 }, false);
    for (const h of p.hands.hands) {
      close(h.upper.localToWorld(vec(0, 0, -0.31)), origin(h.fore), 'sleeve must meet elbow');
      close(h.fore.localToWorld(vec(0, 0, -0.29)), origin(h.hand), 'bracer must meet glove');
    }
    for (const g of p.body.legs) {
      const raised = id === 'rook' && g.s < 0;
      assert.equal(select.step.visible, id === 'rook');
      assert.ok(Math.abs(g.foot.position.y - PA.BODY.ankle - (raised ? 0.21 : 0)) < 1e-6, 'foot drift');
      close(g.thigh.localToWorld(vec(0, 0, -PA.BODY.thigh)), origin(g.shin), 'trouser leg must meet knee');
      close(g.shin.localToWorld(vec(0, 0, -PA.BODY.shin)), origin(g.foot), 'shin must meet boot');
    }
  }
}
assert.equal(R.frames, 1, 'no need to rerender a settled world when turning or changing climbers');
// Cache misses still fill the GPU target. A stale decode must not displace
// the new landscape, even if both worlds happen to use the same seed.
async function checkCache() {
  const saved = new Map(),
    seed = 3,
    reg = select.view.region;
  const still = select.still;
  still.toBlob = (cb) => cb({ width: R.W, height: R.H });
  PA.Snap = { ok: true, load: async (key) => saved.get(key), saveVista: (key, data) => saved.set(key, data) };
  const step = () => select.draw({ dt: 0.25 }, false);
  select.world({ world: 'fells', seed }, reg, true);
  step();
  assert.ok(saved.has('vista:fells'));
  reg.settled = false;
  let release;
  globalThis.createImageBitmap = (image) =>
    new Promise((resolve) => {
      release = () => resolve({ ...image, close() {} });
    });
  select.world({ world: 'fells', seed }, reg, true);
  await Promise.resolve();
  select.world({ world: 'dykes', seed }, reg, true);
  release();
  await Promise.resolve();
  assert.ok(!select.view.cached);
  step();
  assert.equal(select.mix.uniforms.land.value, select.land.texture);
  select.world({ world: 'fells', seed }, reg, true);
  await Promise.resolve();
  release();
  await Promise.resolve();
  const frames = R.frames;
  step();
  assert.equal(R.frames, frames, 'show the saved image while the new run loads');
  assert.equal(select.mix.uniforms.land.value, select.tex);
  R.camera.aspect = 0.6;
  R.W = 324;
  step();
  assert.equal(R.frames, frames + 1, 'reframe after rotating the screen');
  // Starting a run takes ownership of the prepared buffers. Closing the
  // menu should dispose the other climber and leave the chosen jacket usable.
  const next = new PA.Portrait(),
    kit = p.models.active;
  let released = 0;
  for (const g of kit.parts.values()) g.addEventListener('dispose', () => released++);
  let otherReleased = 0;
  const unused = p.models.built.get('ember').parts;
  for (const g of unused.values()) g.addEventListener('dispose', () => otherReleased++);
  next.models.select('rook', p.models);
  select.dispose();
  assert.equal(released, 0);
  assert.equal(otherReleased, unused.size);
  assert.equal(next.models.active.parts, kit.parts);
  next.pose(2.5, 1 / 60);
  assert.ok(kit.jacket.geometry.attributes.position.array.every(Number.isFinite));
  delete globalThis.document;
  delete globalThis.createImageBitmap;
}

// The summit should land to the right of the portrait, above the selectors.
for (const aspect of [0.56, 1, 1.6, 2.33]) {
  const summit = vec(22, 126, 51),
    spawn = vec(324, 2.3, 70);
  const o = PA.opening({ summit }, spawn, aspect),
    c = new THREE.PerspectiveCamera(o.fov, aspect, 0.05, 3000);
  c.position.copy(o);
  c.rotation.set(o.pitch, o.yaw, 0, 'YXZ');
  c.updateMatrixWorld();
  const q = summit.clone().project(c);
  assert.ok(q.x > 0.26 && q.x < 0.52 && q.y > 0.15 && q.y < 0.65, JSON.stringify(q));
}

const rig = new Rig(wallWorld([]), { x: 0, y: 0, z: 7, yaw: 0 });
const models = new PA.Climbers(rig.body, rig.hands, rig.U);
for (const id of [...PA.CLIMBERS, 'ember']) {
  models.select(id);
  for (const hand of rig.hands.hands) {
    // Scaling the curl axis moves a planted finger off its hold.
    const scale = hand.inner.scale;
    assert.equal(scale.y, 1);
    assert.equal(scale.z, 1);
    assert.equal(Math.sign(scale.x), hand.side);
    if (id === 'classic') assert.equal(Math.abs(scale.x), 1);
  }
  if (models.active) {
    const boots = models.active.meshes.filter((m) => m.name === id + '/boot');
    assert.equal(boots.length, 2);
    assert.equal(boots[0].geometry, boots[1].geometry);
    for (const boot of boots) {
      boot.updateMatrix();
      const box = boot.geometry.boundingBox.clone().applyMatrix4(boot.matrix);
      assert.ok(Math.abs(box.min.y + PA.BODY.ankle) < 1e-6, 'sole stays planted');
      assert.ok(Math.abs(box.min.z + PA.Body.toeReach) < 1e-6, 'toe cap stays on smear');
    }
    for (const g of models.active.parts.values()) {
      const { position, rest, finish } = g.attributes;
      assert.equal(position.count, rest.count);
      assert.equal(position.count, finish.count);
      assert.ok(position.array.every(Number.isFinite));
    }
  }
  for (const first of [true, false]) {
    rig.first = first;
    rig.run(0.2);
    models.update(0.016, rig.time, 0);
    assert.equal(
      models.classic.every((m) => m.visible),
      id === 'classic',
    );
    for (const [name, a] of models.built) {
      assert.equal(
        a.meshes.every((m) => m.visible),
        id === name,
      );
      if (id === name) assert.ok(a.upper.every((m) => (m.material === rig.body.hiddenMat) === first));
    }
  }
}
assert.equal(models.built.size, 2);
// Exercise the shader hooks against the actual vendored Three.js version.
// Every include the paint hooks onto must be in the physical shader, and each hook must land.
const shader = { ...THREE.ShaderLib.physical, uniforms: {} };
for (const chunk of ['begin_vertex']) assert.ok(shader.vertexShader.includes('#include <' + chunk + '>'), chunk);
for (const chunk of ['color_fragment', 'normal_fragment_maps', 'roughnessmap_fragment', 'metalnessmap_fragment', 'lights_physical_fragment', 'lights_fragment_end', 'aomap_fragment'])
  assert.ok(shader.fragmentShader.includes('#include <' + chunk + '>'), chunk);
models.material.onBeforeCompile(shader);
assert.match(shader.vertexShader, /vRest = rest/);
assert.match(shader.fragmentShader, /float cloth = vFinish\.x/);
assert.match(shader.fragmentShader, /normal = paBump\(/);
assert.match(shader.fragmentShader, /metalnessFactor = metal;/);
assert.match(shader.fragmentShader, /material\.sheenColor = cloth/);
assert.match(shader.fragmentShader, /material\.clearcoat = clamp/);
assert.match(shader.fragmentShader, /reflectedLight\.directSpecular \+= hair \* hs/);
assert.match(shader.fragmentShader, /reflectedLight\.indirectDiffuse \*= aoK/);
// (the names the hooks read from three's own lighting code)
assert.match(THREE.ShaderChunk.lights_fragment_begin, /vec3 geometryNormal/);
assert.match(THREE.ShaderChunk.lights_physical_fragment, /material\.sheenColor/);
assert.match(THREE.ShaderChunk.lights_physical_fragment, /material\.clearcoat =/);
assert.ok(models.material.sheen > 0 && models.material.clearcoat > 0, 'sheen and clearcoat defined so their hooks compile in');
const sound = new PA.Sound(),
  calls = [];
sound.call = (kind) => calls.push(kind);
for (const heave of [0, 0.4, 0.8, 0.6, 0.2, 0, 0.65, 0.9]) sound.effort(1, { hanging: true, stamina: 0.7 }, heave);
for (const vy of [-5, -8, -12.2, -16, -20, 0, -13]) sound.effort(2, { air: vy < 0, vy }, 0);
assert.deepEqual(calls, ['pull', 'pull', 'fall', 'fall']);
checkCache()
  .then(() => console.log('Climbers, idle poses, opening composition, caching and exertion cues passed'))
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
