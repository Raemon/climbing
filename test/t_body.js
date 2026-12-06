// The skeleton holds on every link, with the wrists hands.js gives it: bones keep length, grips and planted feet stay put.
'use strict';
const path = require('path');
const { DT, check, done } = require('./harness');
const { Bot, runLink, PA } = require('./bot');
const warn = console.warn; console.warn = () => {}; // three's build says it would rather be a module
const THREE = (globalThis.THREE = require(path.join(__dirname, '..', 'vendor', 'three.min.js'))); // no canvas needed: only its maths and meshes
console.warn = warn;
for (const f of ['body', 'hands']) require(path.join(__dirname, '..', 'src', f + '.js'));
const B = PA.BODY, { gap } = PA;

const S = { frames: 0, bone: 0, wrist: 0, lean: 0, shoulder: 0, slid: 0, off: 0, lostFor: 0, nan: 0, hangFrames: 0, footed: 0, ledgeFrames: 0, onTop: 0, steps: 0, sunk: 0, kneeLow: 0, kneeBack: 0, leap: 0, where: {} };
const worst = (k, v, tag) => { if (v > S[k]) { S[k] = v; S.where[k] = tag; } };

// keeps the wrists as hands.js left them, before the body had its say
class Hands extends PA.Hands {
  update(dt, s, body) { super.update(dt, s, body); this.asked = this.hands.map((h) => h.pos.clone()); }
}

class BodyBot extends Bot {
  // every: the body is solved once a drawn frame, which is every so many ticks
  constructor(level, tag, every) {
    super(level, { aimTime: 0.3 });
    this.every = every; this.dt = every * DT; this.tag = tag; this.n = 0;
    this.body = new PA.Body(); this.hands = new Hands({ uGlow: { value: 0 } });
    this.eye = new THREE.Vector3(); this.fwd = new THREE.Vector3();
    this.was = [null, null]; this.lostFor = [0, 0]; this.footWas = [null, null]; this.eyeWas = null;
  }
  tick() {
    super.tick();
    if (++this.n % this.every) return;
    const pl = this.pl, b = this.body, H = this.hands, wr = H.hands.map((h) => h.pos);
    b.solve(this.dt, { player: pl, eye: this.eye.copy(pl.eye), fwd: this.fwd.copy(pl.look), yaw: pl.yaw, pitch: pl.pitch, time: pl.time, alpha: 1 }, H);
    const pin = H.asked.map((w, i) => (H.hands[i].pinned ? w : null));
    S.frames++;
    const tag = this.tag + ' ' + pl.mode + ' t=' + this.t.toFixed(2);
    for (const p of [b.neck, b.pelvis, b.head, ...wr, ...b.shoulder, ...b.elbow, ...b.hip, ...b.knee, ...b.ankle, ...b.toe, ...b.sole]) if (!(isFinite(p.x) && isFinite(p.y) && isFinite(p.z))) { S.nan++; S.where.nan = tag; }
    for (let i = 0; i < 2; i++) {
      worst('bone', Math.abs(gap(b.shoulder[i], b.elbow[i]) - B.upper), tag); worst('bone', Math.abs(gap(b.elbow[i], wr[i]) - B.fore), tag);
      worst('bone', Math.abs(gap(b.hip[i], b.knee[i]) - B.thigh), tag); worst('bone', Math.abs(gap(b.knee[i], b.ankle[i]) - B.shin), tag);
      if (pin[i]) worst('wrist', gap(pin[i], wr[i]), tag);
      worst('shoulder', gap(b.shoulder[i], b.shoulderRest[i]), tag);
      // a planted foot does not move
      const f = b.feet[i], was = this.was[i], planted = f.on && f.u >= 1, t = b.toe[i], n = b.sole[i];
      if (planted && was) worst('slid', gap(f, was), tag);
      this.was[i] = planted ? { x: f.x, y: f.y, z: f.z } : null;
      // and the leg ends at it, unless it is about to step
      const drawn = { x: f.x - t.x * B.ball + n.x * B.ankle, y: f.y - t.y * B.ball + n.y * B.ankle, z: f.z - t.z * B.ball + n.z * B.ankle };
      if (planted && !f.lost) worst('off', gap(b.ankle[i], drawn), tag);
      this.lostFor[i] = planted && f.lost ? this.lostFor[i] + 1 : 0;
      worst('lostFor', this.lostFor[i], tag);
      if (b.stance === 'ground' && b.knee[i].y < pl.pos.y + 0.02) { S.kneeLow++; S.where.kneeLow = tag; }
      const K = b.knee[i], H = b.hip[i], A = b.ankle[i], ahead = (K.x - (H.x + A.x) / 2) * b.faceX + (K.z - (H.z + A.z) / 2) * b.faceZ;
      if (b.stance === 'ground' && ahead < -0.05) { S.kneeBack++; S.where.kneeBack = tag; }
      if (f.u < 1 && f.u <= this.dt / f.dur + 1e-9 && !f.paced) S.steps++;
      // a foot in the air travels with the body, give or take a stride: it is not suddenly somewhere else
      const fw = this.footWas[i], ew = this.eyeWas;
      if (fw && pl.mode === 'loco' && pl.onGround) worst('leap', Math.hypot(f.x - fw.x - (pl.eye.x - ew.x), f.y - fw.y - (pl.eye.y - ew.y), f.z - fw.z - (pl.eye.z - ew.z)), tag);
      this.footWas[i] = { x: f.x, y: f.y, z: f.z };
      // nor does one planted on a top sink into it
      if (f.on && f.kind === 'top' && pl.mode === 'hang' && this.W.blocked(f.x - 0.005, f.y + 0.02, f.z - 0.005, f.x + 0.005, f.y + 0.04, f.z + 0.005)) S.sunk++;
    }
    worst('lean', Math.hypot(b.lean.x, b.lean.y, b.lean.z), tag);
    this.eyeWas = { x: pl.eye.x, y: pl.eye.y, z: pl.eye.z };
    if (pl.mode === 'hang' && pl.feet !== 'none') { S.hangFrames++; if (b.feet[0].kind || b.feet[1].kind) S.footed++; }
    if (pl.mode === 'hang' && pl.feet === 'ledge') { S.ledgeFrames++; if (b.feet[0].kind === 'top' || b.feet[1].kind === 'top') S.onTop++; }
  }
}

const t0 = Date.now();
let links = 0, played = 0;
for (const every of [2, 1, 5]) for (const id of ['cistern', 'galleries', 'foundry', 'crown']) for (const seed of [7717, 15434]) { // at 60, 120 and 24 frames a second
  const level = PA.genLevel(id, seed);
  level.route.forEach((L, i) => { links++; if (runLink(new BodyBot(level, id + '/' + seed + '#' + i + ' ' + L.type + ' @' + 120 / every, every), L).ok) played++; });
}
console.log(links + ' links (' + played + ' completed), ' + S.frames + ' frames, ' + (Date.now() - t0) + ' ms');
check('every joint is a number', S.nan === 0, S.where.nan);
check('arms and legs keep their length', S.bone < 1e-6, S.bone.toExponential(1) + ' m  ' + (S.where.bone || ''));
check('a gripping hand stays on its hold', S.wrist < 1e-9, S.wrist.toExponential(1) + ' m  ' + (S.where.wrist || ''));
check('a planted foot stays where it is', S.slid < 1e-9, S.slid.toExponential(1) + ' m  ' + (S.where.slid || ''));
check('the leg ends at a planted foot', S.off < 1e-9, S.off.toExponential(1) + ' m  ' + (S.where.off || ''));
check('a foot out of the leg\'s reach steps at once', S.lostFor <= 1, S.lostFor + ' frames  ' + (S.where.lostFor || ''));
check('feet on footholds are on top of them', S.sunk === 0, S.sunk + ' frames');
check('knees stay above the floor', S.kneeLow === 0, S.kneeLow + ' frames  ' + (S.where.kneeLow || ''));
check('a foot on the ground does not leap', S.leap < 1, S.leap.toFixed(2) + ' m in a frame  ' + (S.where.leap || ''));
check('knees never bend backward', S.kneeBack === 0, S.kneeBack + ' frames  ' + (S.where.kneeBack || ''));
check('shoulders stay near the chest', S.shoulder < B.shrug + 0.05, S.shoulder.toFixed(3) + ' m  ' + (S.where.shoulder || ''));
check('the trunk leans to its hands by no more than 0.2 m', S.lean < 0.2 + 1e-9, S.lean.toFixed(3) + ' m  ' + (S.where.lean || ''));
check('with footing to be had, a foot is on it', S.footed / Math.max(1, S.hangFrames) > 0.9, ((100 * S.footed) / Math.max(1, S.hangFrames)).toFixed(1) + '% of ' + S.hangFrames + ' frames');
check('where the simulation has a foothold, a foot is on one', S.onTop / Math.max(1, S.ledgeFrames) > 0.8, ((100 * S.onTop) / Math.max(1, S.ledgeFrames)).toFixed(1) + '% of ' + S.ledgeFrames + ' frames');
console.log('steps taken ' + S.steps);
done();
