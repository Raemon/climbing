// The body under the scripted climber: over every link of some generated levels, at every rendered frame,
// the skeleton must hold together — bones keep their length, gripping hands stay on their holds, planted feet stay put.
'use strict';
const path = require('path');
const { Bot, CTL, PA } = require('./bot');
require(path.join(__dirname, '..', 'src', 'body.js'));
const B = PA.BODY, DT = 1 / 120;
class Fail extends Error {}

let fails = 0;
const check = (name, ok, extra) => { console.log((ok ? 'ok  ' : 'FAIL') + ' ' + name + (extra ? '  ' + extra : '')); if (!ok) fails++; };
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const S = { frames: 0, bone: 0, wrist: 0, give: 0, shoulder: 0, slid: 0, nan: 0, hangFrames: 0, footed: 0, steps: 0, sunk: 0, where: {} };
const worst = (k, v, tag) => { if (v > S[k]) { S[k] = v; S.where[k] = tag; } };

class BodyBot extends Bot {
  constructor(level, tag) {
    super(level, { aimTime: 0.3 });
    this.body = new PA.Body(); this.tag = tag; this.n = 0;
    this.wr = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }]; this.V = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }]; this.pinned = [false, false];
    this.was = [null, null];
  }
  tick() {
    super.tick();
    if (++this.n & 1) return; // the body is solved once a rendered frame
    const pl = this.pl, b = this.body, c = { player: pl, eye: pl.eye, yaw: pl.yaw, pitch: pl.pitch, bodyYaw: pl.bodyYaw, time: pl.time };
    b.begin(2 * DT, c);
    for (let i = 0; i < 2; i++) {
      const h = pl.hands[i], r = b.rest[i], w = this.wr[i];
      this.pinned[i] = h.state === 'grip';
      if (h.state !== 'free' && h.hold) {
        // the wrist hangs a hand's length off the hold, toward the shoulder
        const o = h.hold, d = Math.max(gap(r, o), 1e-6), k = 0.1 / d;
        w.x = o.x + (r.x - o.x) * k; w.y = o.y + (r.y - o.y) * k; w.z = o.z + (r.z - o.z) * k;
      } else { w.x = r.x + b.F.x * 0.3; w.y = r.y - 0.25; w.z = r.z + b.F.z * 0.3; }
    }
    const pin = this.wr.map((w, i) => (this.pinned[i] ? { x: w.x, y: w.y, z: w.z } : null));
    b.finish(2 * DT, c, this.wr, this.pinned, this.V);
    S.frames++;
    const tag = this.tag + ' ' + pl.mode + ' t=' + this.t.toFixed(2);
    for (const p of [b.neck, b.pelvis, b.head, ...b.sh, ...b.el, ...b.hip, ...b.knee, ...b.ank, ...b.toe, ...b.sole]) if (!(isFinite(p.x) && isFinite(p.y) && isFinite(p.z))) { S.nan++; S.where.nan = tag; }
    for (let i = 0; i < 2; i++) {
      worst('bone', Math.abs(gap(b.sh[i], b.el[i]) - B.upper), tag); worst('bone', Math.abs(gap(b.el[i], this.wr[i]) - B.fore), tag);
      worst('bone', Math.abs(gap(b.hip[i], b.knee[i]) - B.thigh), tag); worst('bone', Math.abs(gap(b.knee[i], b.ank[i]) - B.shin), tag);
      if (pin[i]) worst('wrist', gap(pin[i], this.wr[i]), tag);
      worst('shoulder', gap(b.sh[i], b.rest[i]), tag);
      // a planted foot does not move
      const f = b.feet[i], was = this.was[i];
      if (f.on && f.u >= 1 && was) worst('slid', gap(f, was), tag);
      this.was[i] = f.on && f.u >= 1 ? { x: f.x, y: f.y, z: f.z } : null;
      if (f.u < 1 && f.u <= (2 * DT) / f.dur + 1e-9 && !f.paced) S.steps++;
      // nor does one planted on a top sink into it
      if (f.on && f.kind === 'top' && pl.mode === 'hang' && this.W.blocked(f.x - 0.005, f.y + 0.02, f.z - 0.005, f.x + 0.005, f.y + 0.04, f.z + 0.005)) S.sunk++;
    }
    worst('give', Math.hypot(b.give.x, b.give.y, b.give.z), tag);
    if (pl.mode === 'hang' && pl.feet !== 'none') { S.hangFrames++; if (b.feet[0].kind || b.feet[1].kind) S.footed++; }
  }
}

const t0 = Date.now();
let links = 0, played = 0;
for (const id of ['cistern', 'galleries', 'foundry', 'crown']) for (const seed of [7717, 15434]) {
  const level = PA.genLevel(id, seed);
  for (let i = 0; i < level.route.length; i++) {
    const L = level.route[i], b = new BodyBot(level, id + '/' + seed + '#' + i + ' ' + L.type);
    links++;
    try { const it = CTL[L.type](b, L); for (;;) { const q = it.next(); if (q.done) break; b.tick(); if (b.t > 60) throw new Fail('timeout'); } for (let k = 0; k < 30; k++) b.tick(); played++; }
    catch (e) { if (!(e instanceof Fail) && e.constructor.name !== 'Fail') throw e; }
  }
}
console.log(links + ' links (' + played + ' completed), ' + S.frames + ' frames, ' + (Date.now() - t0) + ' ms');
check('every joint is a number', S.nan === 0, S.where.nan);
check('arms and legs keep their length', S.bone < 1e-6, S.bone.toExponential(1) + ' m  ' + (S.where.bone || ''));
check('a gripping hand stays on its hold', S.wrist < 1e-9, S.wrist.toExponential(1) + ' m  ' + (S.where.wrist || ''));
check('a planted foot stays where it is', S.slid < 1e-9, S.slid.toExponential(1) + ' m  ' + (S.where.slid || ''));
check('feet on footholds are on top of them', S.sunk === 0, S.sunk + ' frames');
check('shoulders stay near the chest', S.shoulder < B.shrug + 0.05, S.shoulder.toFixed(3) + ' m  ' + (S.where.shoulder || ''));
check('the body gives to its hands by less than an arm', S.give < 0.6, S.give.toFixed(3) + ' m  ' + (S.where.give || ''));
check('with footing to be had, a foot is on it', S.footed / Math.max(1, S.hangFrames) > 0.9, ((100 * S.footed) / Math.max(1, S.hangFrames)).toFixed(1) + '% of ' + S.hangFrames + ' frames');
console.log('steps taken ' + S.steps + ', fails ' + fails);
process.exit(fails ? 1 : 0);
