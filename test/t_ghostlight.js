// Exercise probe coverage and reuse with real Three cameras, without a GPU.
'use strict';
const assert = require('node:assert/strict');
const { PA, THREE } = require('./rig');
require('../src/rock');
require('../src/ghostlight');
require('../src/render');

assert.deepEqual(PA.STYLE_ORDER.slice(6, 8), ['ghostlight', 'ghostlightFine']);
const camera = new THREE.PerspectiveCamera(74, 16 / 9, .05, 3000);
const scene = new THREE.Scene(), marker = new THREE.Object3D();
let captures = 0, marks = 0, chalkDraws = 0, fail = false, target;
const r = {
  shadowMap: { autoUpdate: true }, autoClear: true,
  setRenderTarget(rt) { target = rt; },
  render(object, cam) {
    if (object === scene && cam !== camera) {
      assert.equal(r.shadowMap.autoUpdate, false);
      assert.equal(R.hands.root.visible, false);
      assert.equal(marker.visible, false);
      assert.ok(target.scissorTest && target.viewport.z > 0 && target.viewport.w > 0);
      if (fail) throw Error('capture failed');
      captures++;
    } else if (object === pixel.chalk.mesh) {
      assert.equal(r.autoClear, false);
      assert.equal(R.U.uPx.value, 500);
      chalkDraws++;
    } else if (object === marker) {
      assert.equal(marker.visible, true);
      marks++;
    }
  },
};
const R = {
  camera, scene, r, time: 0, H: 720, qName: 'high', mFinal: { vertexShader: '' }, pass() {},
  body: { root: new THREE.Object3D() }, hands: { root: new THREE.Object3D() }, marks: [marker],
  dome: new THREE.Object3D(), skyU: { uCam: { value: new THREE.Vector3() } },
  U: { uPx: { value: 500 }, uFogY: { value: 0 }, uJit: { value: .25 } },
};
R.body.root.visible = false;
// The two styles keep their relative pixel sizes at every Detail setting.
// The first-person view and the world captures must scale together.
for (const [qName, base] of Object.entries({ low: 192, medium: 256, high: 320, ultra: 416 })) {
  for (const [style, size] of [['ghostlight', base], ['ghostlightFine', base * 1.25]]) {
    const pass = new PA.Ghostlight({ ...R, qName }, PA.STYLES[style].pixelScale);
    assert.equal(pass.size, size);
    assert.equal(pass.eye.height, Math.round(size * .85));
    assert.equal(pass.eye.width, Math.round(size * .85 * camera.aspect));
    pass.dispose();
  }
}
const pixel = new PA.Ghostlight(R, PA.STYLES.ghostlightFine.pixelScale);
const world = new PA.World(), player = { world, eye: camera.position };
function frame() {
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  R.time += .016;
  pixel.render(R, player);
}

// A lip with a blocked middle, a two-finger nub, a half-pad rung and a
// grippable bar. Exclude the reverse side of the bar and ungrippable trim.
world.add(-1, -1, -2, 1, .3, -1, { sides: 4 });
world.add(-.25, .3, -2, .25, .6, -1, { noLedge: true });
world.add(1, 0, -.08, 1.03, .2, 0, { sides: 2, thin: true, kind: 'nub' });
world.add(-.3, .8, -.85, .3, .85, -.8, { sides: 4, thin: true, kind: 'rung' });
const bar = world.add(-.5, 1, -.95, .5, 1.1, -.9, { sides: 12, thin: true, kind: 'bar' });
world.buildLedges();
frame();
const { geometry, material } = pixel.chalk.mesh;
assert.ok(material.depthTest && !material.depthWrite);
assert.equal(geometry.instanceCount, 5);
const { span, face } = geometry.attributes;
const ranges = Array.from({ length: geometry.instanceCount }, (_, i) =>
  [span.getX(i), span.getY(i), face.getZ(i)].map(x => +x.toFixed(3)));
assert.deepEqual(ranges.sort(), [[-1,-.25,2], [.25,1,2], [-.08,0,0], [-.3,.3,1], [-.5,.5,2]].sort());
const count = captures, first = pixel.grid;
assert.ok(count > 0 && count < 6);
world.removeBoxes([bar]);
camera.rotation.y += .01;
camera.position.x = .05;
frame();
assert.equal(geometry.instanceCount, 4);
assert.equal(captures, count);
assert.equal(marks, 2);
assert.equal(pixel.grid, first);
camera.position.x = .18;
frame();
assert.equal(pixel.old, first);
assert.ok(pixel.uniforms.fraction.value < 1);
assert.equal(chalkDraws, 3);
camera.position.x = 100;
frame();
assert.equal(chalkDraws, 3); // no stale grips after leaving the area
assert.equal(pixel.uniforms.fraction.value, 1);

// Every sampled screen ray must land inside a captured rectangle, including
// across cube corners, at the poles and on a portrait display.
for (const [yaw, pitch, aspect] of [[.75,.64,2], [1.7,1.55,.6], [-2,-1.53,1], [3,.23,16/9]]) {
  camera.rotation.set(pitch, yaw, 0, 'YXZ'); camera.aspect = aspect;
  camera.position.x += 2;
  frame();
  for (let x = -1; x <= 1; x += .25) for (let y = -1; y <= 1; y += .25) {
    const ray = new THREE.Vector3(x,y,0).unproject(camera).sub(camera.position).normalize();
    assert.ok(pixel.faces.some(({ basis }, i) => {
      const p = ray.clone().applyMatrix3(basis.clone().transpose());
      const box = pixel.grid.faces[i].box;
      if (p.z >= 0 || !box) return false;
      const u = (1 - p.x / p.z) * pixel.size / 2, v = (1 - p.y / p.z) * pixel.size / 2;
      return u >= box[0] && v >= box[1] && u <= box[2] && v <= box[3];
    }));
  }
}

fail = true; R.time += 1;
assert.throws(frame, /capture failed/);
assert.ok(r.shadowMap.autoUpdate && r.autoClear && marker.visible && R.hands.root.visible);
assert.equal(R.body.root.visible, false);
assert.ok(R.dome.position.equals(camera.position) && R.skyU.uCam.value.equals(camera.position));
assert.equal(R.U.uPx.value, 500);
const targets = [geometry, material, pixel.eye, ...[pixel.grid, pixel.old].flatMap(p => p.faces.map(f => f.rt).filter(Boolean))];
let disposed = 0;
for (const t of targets) t.addEventListener('dispose', () => disposed++);
pixel.dispose();
assert.equal(disposed, targets.length);
console.log('Ghostlight grip edges, probes, transitions and cleanup ok');
