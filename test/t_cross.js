'use strict';
// Hands never end up crossed by themselves, and seldom at all. A climber on walls of scattered holds aims at random
// (often across the hand that holds), misclicks the only holding hand, shuffles along rails and throws for holds.
// Every placement is checked as it starts: one the game made by itself (a misclick rescue, a shuffle) must never
// put the hand past the other along the face, and one the player asked for only when they insist on it: a press
// for a hold across the other hand takes nothing, and only a second press soon after, aimed at the same spot,
// takes it. The drawn wrists keep the order of the holds.
const { Rig, wallWorld, PA } = require('./rig');
PA.TUNE.misCatch = true; // (the misclick rescue is off in the game for now; it is still checked here)
// (enough climbers that a couple of insisted-on crossings, or a slow one, do not swing the shares below)
const N = +process.argv[2] || 20, SECS = +process.argv[3] || 40;
const CROSS = 0.02; // a hand this far past the other along the face is crossed
// (the player clicks as fast as the climber moves: as often as ever, at the speed the climbing had when this was tuned)
const PACE = 1.05 / PA.TUNE.climbUp;

let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got ' + JSON.stringify(got))); if (!ok) fails++; };
const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// how far hand h's hold c is past the other hand's hold o, along the face between them (body-right for the right
// hand; for a hold on the side of a nub, the face is the one between that side and the other hold's)
const past = (h, c, o) => {
  let fx = o.nx + c.nx, fz = o.nz + c.nz;
  const l = Math.hypot(fx, fz);
  if (l < 0.3) { fx = o.nx; fz = o.nz; } else { fx /= l; fz /= l; }
  return -h.side * ((c.x - o.x) * fz - (c.z - o.z) * fx);
};

const tot = { auto: 0, autoX: 0, asked: 0, askedX: 0, insisted: 0, across: 0, acrossX: 0, drawn: 0, drawnX: 0, grips: 0 };
const eg = [];
for (let s = 1; s <= N; s++) {
  const R = rng(s * 7919);
  const holds = [];
  for (let i = 0; i < 70; i++) holds.push({ x: (R() - 0.5) * 5, y: 1.3 + R() * 7, w: 0.06 + R() * R() * 0.7, d: [0.028, 0.06, 0.12][(R() * 3) | 0] });
  for (let y = 1.8; y < 8; y += 1.6 + R()) holds.push({ x: (R() - 0.5) * 2, y, w: 2 + R() * 2, d: 0.12 }); // rails
  const w = wallWorld(holds, { top: 12 });
  const rig = new Rig(w, { x: 0, y: 0.05, z: 0.45, yaw: 0 }, { gripMode: 'toggle', first: R() < 0.7 });
  const pl = rig.pl;
  let source = null, aimAcross = false;
  // what started each reach: the player's armed hand, or the game by itself
  const orig = pl.startReach;
  pl.startReach = function (h, c, dur) {
    const o = this.hands[h.side < 0 ? 1 : 0], ps = presses[h.side < 0 ? 0 : 1];
    if (o.state !== 'free' && o.hold) {
      const st = new Error().stack, auto = /autoShuffle|updateArming/.test(st);
      const x = past(h, c, o.hold) > CROSS;
      if (auto) { tot.auto++; if (x) { tot.autoX++; if (eg.length < 6) eg.push({ seed: s, t: +rig.time.toFixed(2), by: /autoShuffle/.test(st) ? 'shuffle' : 'misclick', past: +past(h, c, o.hold).toFixed(3) }); } }
      else {
        tot.asked++;
        // insisted: the press before this one, for this hand and just now, took nothing (it was refused the hold, which
        // was marked; where exactly each press was aimed is the player's business: t_click checks that a second press
        // aimed elsewhere does not take it)
        const a = ps[ps.length - 1], b = ps[ps.length - 2];
        const ins = !!(a && b && !b.took && a.t - b.t < 1.5);
        if (x) { tot.askedX++; if (ins) tot.insisted++; }
        if (aimAcross) { tot.across++; if (x) tot.acrossX++; }
      }
    }
    if (ps.length) ps[ps.length - 1].took = true;
    return orig.call(this, h, c, dur);
  };
  let next = 0, act = null, until = 0, last = null;
  const presses = [[], []];
  const tgt = { x: 0, y: 2, z: 0.1 };
  rig.run(SECS, (t, want, p) => {
    if (p.mode === 'dead') p.reset({ x: (R() - 0.5) * 2, y: 0.05, z: 0.45, yaw: 0 });
    want.grab[0] = want.grab[1] = false; want.jump = false;
    if (t >= until) { want.mx = 0; want.mz = 0; }
    if (t >= next) {
      const r = R(), hs = p.hands, g = hs.filter((h) => h.state === 'grip');
      aimAcross = false;
      let k = R() < 0.5 ? 0 : 1;
      if (g.length === 1 && R() < 0.75) k = hs[0].state === 'grip' ? 1 : 0; // mostly the free hand
      const o = hs[1 - k];
      // something in reach to aim at: often across the other hand
      const near = holds.filter((q) => Math.abs(q.y - p.eye.y - 0.1) < 1.2 && Math.abs(q.x - p.eye.x) < 1.2 + q.w / 2);
      const q = near.length ? near[(R() * near.length) | 0] : holds[(R() * holds.length) | 0];
      tgt.x = q.x + (R() - 0.5) * q.w; tgt.y = q.y; tgt.z = q.d;
      if (o.state === 'grip' && R() < 0.45) {
        tgt.x = o.hold.x - hs[k].side * (0.05 + R() * 0.6); tgt.y = o.hold.y + (R() - 0.4) * 0.8; tgt.z = 0.06;
        aimAcross = true;
      }
      if (r < 0.5) act = 'click';
      else if (r < 0.62) { act = 'misclick'; k = g.length === 1 ? (hs[0].state === 'grip' ? 0 : 1) : k; }
      else if (r < 0.8) { act = 'shuffle'; want.mx = R() < 0.5 ? -1 : 1; until = t + 0.3 + R() * 0.9; }
      else if (r < 0.9) { act = 'up'; want.mz = R() < 0.7 ? 1 : -1; until = t + 0.3 + R() * 0.5; }
      else if (r < 0.93) act = 'wait';
      else if (r < 0.97 && last) { act = 'click'; k = last.k; tgt.x = last.x; tgt.y = last.y; tgt.z = last.z; aimAcross = last.across; } // again, the same
      else act = 'dyno';
      if (act === 'click' || act === 'misclick') last = { k, x: tgt.x, y: tgt.y, z: tgt.z, across: aimAcross };
      act = { kind: act, k, t0: t };
      next = t + (0.25 + R() * 0.6) * PACE;
    }
    if (act) {
      const dt = t - act.t0;
      if (act.kind !== 'shuffle' && act.kind !== 'up') rig.lookAt(tgt.x, tgt.y, tgt.z);
      if ((act.kind === 'click' || act.kind === 'misclick') && dt > 0.08 && dt < 0.13) {
        if (!act.pressed) { act.pressed = true; presses[act.k].push({ t, x: tgt.x, y: tgt.y, took: false }); }
        want.grab[act.k] = true;
      }
      if (act.kind === 'dyno') { want.jump = dt < 0.25; if (dt > 0.3 && dt < 0.35) want.grab[0] = want.grab[1] = true; }
    }
  }, (m) => {
    // the drawn wrists keep the order of the holds
    const hs = pl.hands;
    if (hs[0].state !== 'grip' || hs[1].state !== 'grip') return;
    const a = hs[0].hold, b = hs[1].hold;
    if (past(hs[1], b, a) > -0.05) return; // (only holds well apart)
    tot.drawn++;
    // (along the face between the two holds, as past() has it)
    let fx = a.nx + b.nx, fz = a.nz + b.nz;
    const fl = Math.hypot(fx, fz);
    if (fl < 0.3) { fx = a.nx; fz = a.nz; } else { fx /= fl; fz /= fl; }
    const tx = fz, tz = -fx, lw = m[0].W, rw = m[1].W;
    if ((rw.x - lw.x) * tx + (rw.z - lw.z) * tz < -0.01) tot.drawnX++;
  });
  tot.grips += pl.stats.grips;
}
const pc = (a, b) => (b ? ((100 * a) / b).toFixed(1) + '%' : '-');
console.log('grips', tot.grips, '| automatic placements', tot.auto, 'crossed', tot.autoX, '| asked for', tot.asked, 'crossed', tot.askedX, pc(tot.askedX, tot.asked), '(insisted on', tot.insisted + ')',
  '| aimed across the other hand', tot.across, 'crossed', tot.acrossX, pc(tot.acrossX, tot.across), '| frames drawn', tot.drawn, 'arms crossed', tot.drawnX);
if (eg.length) console.log('   e.g.', JSON.stringify(eg));
// (as many grips as the clicks allow: fewer, the slower the climbing)
const K = Math.min(1, 1.4 / PACE);
check('cross: (the climber gets about)', tot.grips > N * 12 * K && tot.auto > N * 3 * K && tot.across > N * K, tot);
check('cross: nothing the game does by itself crosses the hands', tot.autoX === 0, tot.autoX);
check('cross: what the player asks for seldom does (under 3%)', tot.askedX <= 0.03 * tot.asked, pc(tot.askedX, tot.asked));
check('cross: and only when they insist on it', tot.askedX === tot.insisted, tot);
check('cross: even aimed across the other hand, a hand seldom goes past it (under 5%)', tot.acrossX <= 0.05 * tot.across, pc(tot.acrossX, tot.across));
check('cross: the drawn arms keep the order of the holds', tot.drawnX === 0, tot.drawnX);
console.log('fails', fails);
process.exit(fails ? 1 : 0);
