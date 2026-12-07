'use strict';
const { PA, DT, run, smooth, aimAt } = require('./harness');
const T = PA.TUNE;
const f = (x) => (+x).toFixed(2);

function flat() {
  const w = new PA.World();
  w.add(-50, -1, -200, 50, 0, 50);
  return w;
}

// A. acceleration / stop / sprint build
{
  const w = flat(); w.buildLedges();
  const pl = new PA.Player(w); pl.reset({ x: 0, y: 0.5, z: 0, yaw: 0 });
  run(pl, 0.5);
  const r = run(pl, 2.0, (t, want) => { want.mz = 1; want.run = t > 1.0; });
  const sp = (i) => Math.hypot(pl.vel.x, pl.vel.z);
  const at = (t) => { const i = Math.round(t / DT); const a = r.log[i], b = r.log[i - 1]; return Math.hypot(a.x - b.x, a.z - b.z) / DT; };
  console.log('A speed (walk, then Shift from 1.0) @0.05,0.1,0.2,0.5,1.0,1.9:', [0.05, 0.1, 0.2, 0.5, 1.0, 1.9].map((t) => f(at(t))).join(' '));
  const r2 = run(pl, 0.5, (t, want) => { want.mz = 0; });
  console.log('A stop dist', f(r2.log[r2.log.length - 1].z - r2.log[0].z), 'smooth', smooth(r.log.concat(r2.log), r.events.concat(r2.events)));
}

// B. jump distance: sprint off an edge and measure where feet reach the same height
{
  for (const mode of ['sprint', 'walk']) {
    const w = new PA.World();
    w.add(-5, -1, -20, 5, 0, 0); // platform, edge at z=-20 (we run toward -z since yaw 0 looks -z)
    w.add(-5, -1, -80, 5, -0.0, -40); // far landing for reference
    w.killY = -50; w.buildLedges();
    const pl = new PA.Player(w); pl.reset({ x: 0, y: 0.1, z: mode === 'sprint' ? -6 : -18.6, yaw: 0 });
    let jumpedAt = null, landZ = null, apex = 0;
    const r = run(pl, 5, (t, want, p) => {
      want.mz = 1; want.run = mode === 'sprint';
      if (p.onGround && p.pos.z < -19.9 && jumpedAt === null) { want.jump = true; jumpedAt = p.pos.z; }
      if (jumpedAt !== null) { apex = Math.max(apex, p.pos.y); if (p.pos.y < 0 && landZ === null) { landZ = p.pos.z; return 'stop'; } }
    });
    console.log('B', mode, 'jump from z', f(jumpedAt), 'crosses y=0 at', f(landZ), 'distance', f(jumpedAt - landZ), 'apex', f(apex), 'speed', f(Math.hypot(pl.vel.x, pl.vel.z)));
  }
}

// C. step up stairs smoothly
{
  const w = flat();
  for (let i = 0; i < 8; i++) w.add(-2, 0, -4 - i * 0.6 - 0.6, 2, (i + 1) * 0.3, -4 - i * 0.6);
  w.add(-2, 0, -30, 2, 2.4, -4 - 8 * 0.6);
  w.buildLedges();
  const pl = new PA.Player(w); pl.reset({ x: 0, y: 0.1, z: 0, yaw: 0 });
  const r = run(pl, 3, (t, want) => { want.mz = 1; });
  console.log('C stairs end y', f(pl.pos.y), 'z', f(pl.pos.z), 'smooth', smooth(r.log, r.events));
}

// D. wallrun across a gap: wall on the right (x = 1), running toward -z
{
  for (const gap of [5, 7, 9, 11]) {
    const w = new PA.World();
    w.add(-3, -1, 0, 1, 0, 12);
    w.add(-3, -1, -gap - 12, 1, 0, -gap);
    w.add(1, -30, -gap - 14, 4, 12, 14); // wall, face at x=1
    w.killY = -40; w.buildLedges();
    const pl = new PA.Player(w); pl.reset({ x: 0.6, y: 0.1, z: 10, yaw: 0 });
    let ev = [], maxY = 0, minY = 9;
    const r = run(pl, 6, (t, want, p) => {
      want.mz = 1; want.run = true; want.yaw = -0.12; // lean slightly into the wall
      want.jump = p.onGround && p.pos.z < 0.35 && p.pos.z > -1;
      if (p.mode === 'wallrun') { maxY = Math.max(maxY, p.pos.y); minY = Math.min(minY, p.pos.y); }
      if (p.pos.z < -gap - 3 || p.pos.y < -5) return 'stop';
    });
    const types = r.events.map((e) => e.type).filter((t) => t !== 'step').join(',');
    console.log('D gap', gap, 'end z', f(pl.pos.z), 'y', f(pl.pos.y), 'wr y range', f(minY), f(maxY), 'ok', pl.pos.y > -0.5, types, smooth(r.log, r.events));
  }
}

// D2. wallrun then wall-jump to a far platform on the left
{
  const w = new PA.World();
  w.add(-3, -1, 0, 1, 0, 12);
  w.add(1, -30, -30, 4, 12, 14);
  w.add(-9, -1, -16, -1.5, 0, -6);
  w.killY = -40; w.buildLedges();
  const pl = new PA.Player(w); pl.reset({ x: 0.6, y: 0.1, z: 10, yaw: 0 });
  let wrT = 0;
  const r = run(pl, 5, (t, want, p) => {
    want.mz = 1; want.run = true; if (p.mode === 'wallrun') wrT = 1; want.yaw = wrT ? 0.5 : -0.12;
    want.jump = (p.onGround && p.pos.z < 0.35 && p.pos.z > -1) || (p.mode === 'wallrun' && p.wr.t > 0.7 && p.wr.t < 0.75);
    if (p.onGround && p.pos.z < -2) return 'stop';
    if (p.pos.y < -5) return 'stop';
  });
  console.log('D2 walljump landed at', f(pl.pos.x), f(pl.pos.y), f(pl.pos.z), r.events.map((e) => e.type).filter((t) => t !== 'step').join(','));
}

// E. kick-up height: run at a tall wall and jump
{
  const w = flat();
  w.add(-5, 0, -30, 5, 30, -10);
  w.buildLedges();
  const pl = new PA.Player(w); pl.reset({ x: 0, y: 0.1, z: 0, yaw: 0 });
  let top = 0;
  const r = run(pl, 3, (t, want, p) => { want.mz = 1; want.run = true; if (p.onGround && p.pos.z < -8.6) want.jump = true; if (t > 2.2) want.jump = false; top = Math.max(top, p.pos.y); });
  console.log('E kick-up apex feet', f(top), r.events.map((e) => e.type).filter((t) => t !== 'step').join(','));
}

// F. vault a 1.0 m block; and fall heights
{
  const w = flat();
  w.add(-5, 0, -14, 5, 1.0, -10);
  w.buildLedges();
  const pl = new PA.Player(w); pl.reset({ x: 0, y: 0.1, z: 0, yaw: 0 });
  const r = run(pl, 3, (t, want, p) => { want.mz = 1; want.run = true; want.jump = p.onGround && p.pos.z < -8.6 && p.pos.z > -9.6 && p.pos.y < 0.5; });
  console.log('F vault: y', f(pl.pos.y), 'z', f(pl.pos.z), r.events.map((e) => e.type).filter((t) => t !== 'step').join(','), smooth(r.log, r.events));
  for (const h of [3, 5, 8, 9.5, 11, 14]) {
    const p2 = new PA.Player(flat()); p2.reset({ x: 0, y: h, z: 0, yaw: 0 });
    const r2 = run(p2, 3, (t, want, p) => { want.crouch = false; });
    const p3 = new PA.Player(flat()); p3.reset({ x: 0, y: h, z: 0, yaw: 0 });
    const r3 = run(p3, 3, (t, want, p) => { want.crouch = p.vel.y < -3 && p.pos.y < 1.2; });
    const land = (r) => { const e = r.events.find((e) => e.type === 'land' || e.type === 'die'); return e ? e.type + (e.hard ? ':hard' : '') + (e.roll ? ':roll' : '') : 'none'; };
    console.log('F fall', h, 'm ->', land(r2), '| with roll ->', land(r3));
  }
}

// G. slide under a low gap
{
  const w = flat();
  w.add(-5, 1.15, -16, 5, 4, -12);
  w.buildLedges();
  const pl = new PA.Player(w); pl.reset({ x: 0, y: 0.1, z: 0, yaw: 0 });
  const r = run(pl, 3.2, (t, want, p) => { want.mz = 1; want.run = true; want.crouch = p.pos.z < -10.6 && p.pos.z > -16.6; });
  console.log('G slide: z', f(pl.pos.z), 'crouched', pl.crouched, r.events.map((e) => e.type).filter((t) => t !== 'step').join(','), smooth(r.log, r.events));
}
