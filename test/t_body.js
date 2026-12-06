// The skeleton holds on every link: bones keep length, grips and planted feet stay put.
'use strict';
const path = require('path');
const { check, done } = require('./harness');
const { Bot, runLink, PA } = require('./bot');
require(path.join(__dirname, '..', 'src', 'body.js'));
const B = PA.BODY, DT = 1 / 120;

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const S = { frames: 0, bone: 0, wrist: 0, lean: 0, shoulder: 0, slid: 0, off: 0, lostFor: 0, nan: 0, hangFrames: 0, footed: 0, ledgeFrames: 0, onTop: 0, steps: 0, sunk: 0, kneeLow: 0, where: {} };
const worst = (k, v, tag) => { if (v > S[k]) { S[k] = v; S.where[k] = tag; } };

class BodyBot extends Bot {
  constructor(level, tag) {
    super(level, { aimTime: 0.3 });
    this.body = new PA.Body(); this.tag = tag; this.n = 0;
    this.wr = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }]; this.V = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }]; this.pinned = [false, false];
    this.was = [null, null]; this.lostFor = [0, 0];
  }
  tick() {
    super.tick();
    if (++this.n & 1) return; // the body is solved once a rendered frame
    const pl = this.pl, b = this.body, s = { player: pl, eye: pl.eye, yaw: pl.yaw, pitch: pl.pitch, time: pl.time };
    b.placeTrunk(2 * DT, s);
    for (let i = 0; i < 2; i++) {
      const h = pl.hands[i], r = b.shoulderRest[i], w = this.wr[i];
      this.pinned[i] = h.state === 'grip';
      if (h.state !== 'free' && h.hold) {
        // the wrist hangs a hand's length off the hold, toward the shoulder
        const o = h.hold, d = Math.max(gap(r, o), 1e-6), k = 0.1 / d;
        w.x = o.x + (r.x - o.x) * k; w.y = o.y + (r.y - o.y) * k; w.z = o.z + (r.z - o.z) * k;
      } else { w.x = r.x + b.F.x * 0.3; w.y = r.y - 0.25; w.z = r.z + b.F.z * 0.3; }
    }
    const pin = this.wr.map((w, i) => (this.pinned[i] ? { x: w.x, y: w.y, z: w.z } : null));
    b.settleLimbs(2 * DT, s, this.wr, this.pinned, this.V);
    S.frames++;
    const tag = this.tag + ' ' + pl.mode + ' t=' + this.t.toFixed(2);
    for (const p of [b.neck, b.pelvis, b.head, ...b.shoulder, ...b.elbow, ...b.hip, ...b.knee, ...b.ankle, ...b.toe, ...b.sole]) if (!(isFinite(p.x) && isFinite(p.y) && isFinite(p.z))) { S.nan++; S.where.nan = tag; }
    for (let i = 0; i < 2; i++) {
      worst('bone', Math.abs(gap(b.shoulder[i], b.elbow[i]) - B.upper), tag); worst('bone', Math.abs(gap(b.elbow[i], this.wr[i]) - B.fore), tag);
      worst('bone', Math.abs(gap(b.hip[i], b.knee[i]) - B.thigh), tag); worst('bone', Math.abs(gap(b.knee[i], b.ankle[i]) - B.shin), tag);
      if (pin[i]) worst('wrist', gap(pin[i], this.wr[i]), tag);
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
      if (f.u < 1 && f.u <= (2 * DT) / f.dur + 1e-9 && !f.paced) S.steps++;
      // nor does one planted on a top sink into it
      if (f.on && f.kind === 'top' && pl.mode === 'hang' && this.W.blocked(f.x - 0.005, f.y + 0.02, f.z - 0.005, f.x + 0.005, f.y + 0.04, f.z + 0.005)) S.sunk++;
    }
    worst('lean', Math.hypot(b.lean.x, b.lean.y, b.lean.z), tag);
    if (pl.mode === 'hang' && pl.feet !== 'none') { S.hangFrames++; if (b.feet[0].kind || b.feet[1].kind) S.footed++; }
    if (pl.mode === 'hang' && pl.feet === 'ledge') { S.ledgeFrames++; if (b.feet[0].kind === 'top' || b.feet[1].kind === 'top') S.onTop++; }
  }
}

const t0 = Date.now();
let links = 0, played = 0;
for (const id of ['cistern', 'galleries', 'foundry', 'crown']) for (const seed of [7717, 15434]) {
  const level = PA.genLevel(id, seed);
  level.route.forEach((L, i) => { links++; if (runLink(level, L, null, new BodyBot(level, id + '/' + seed + '#' + i + ' ' + L.type)).ok) played++; });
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
check('shoulders stay near the chest', S.shoulder < B.shrug + 0.05, S.shoulder.toFixed(3) + ' m  ' + (S.where.shoulder || ''));
check('the trunk leans to its hands by no more than 0.2 m', S.lean < 0.2 + 1e-9, S.lean.toFixed(3) + ' m  ' + (S.where.lean || ''));
check('with footing to be had, a foot is on it', S.footed / Math.max(1, S.hangFrames) > 0.9, ((100 * S.footed) / Math.max(1, S.hangFrames)).toFixed(1) + '% of ' + S.hangFrames + ' frames');
check('where the simulation has a foothold, a foot is on one', S.onTop / Math.max(1, S.ledgeFrames) > 0.8, ((100 * S.onTop) / Math.max(1, S.ledgeFrames)).toFixed(1) + '% of ' + S.ledgeFrames + ' frames');
console.log('steps taken ' + S.steps);
done();
