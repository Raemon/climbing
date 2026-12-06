// filmstrips of the hands: node test/probe.js test/p_anim.js   (env W=640 H=360 SCN=a,b,..)
// each scene is a list of [frame, action]; one frame is 1/60 s; every EVERY-th frame is captured
const path = require('path'), fs = require('fs');
module.exports = async (page) => {
  const out = path.join(__dirname, 'out', 'anim');
  const want = (process.env.SCN || 'catch,one,hover,reach').split(',');
  const info = await page.evaluate(() => {
    const d = PA.debug, g = PA.game;
    d.run(4242); d.step(5);
    let render = true; const R = g.R, frame = R.frame.bind(R);
    // frames that are not captured still advance the hands, or their springs would run slow
    R.frame = (s) => { if (render) frame(s); else { g.lastS = s; R.hands.update(s.dt, { player: s.player, eye: s.eye, yaw: s.yaw, pitch: s.pitch, bodyYaw: s.player.bodyYaw, alpha: s.alpha, time: s.time, fwd: s.fwd, visible: s.handsVisible }); } };
    window.__render = (v) => { render = v; };
    const w = g.level.route.find((r) => r.type === 'wall');
    const F = [[0, 1], [1, 0], [0, -1], [-1, 0]][w.dir];
    window.__w = w; window.__F = F;
    window.__aim = (x, y, z) => { const e = g.player.eye, dx = x - e.x, dy = y - e.y, dz = z - e.z; d.look(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))); };
    window.__grip = (i) => w.grips[i];
    const g0 = w.grips[0];
    window.__keysUp = () => { for (const k of ['hl', 'hr', 'f', 'b', 'l', 'r', 'jump', 'crouch']) d.key(k, false); };
    window.__stance = () => { window.__keysUp(); window.__render(false); d.step(2); d.tp(g0.x - F[0] * 0.45, w.from.y + 0.02, g0.z - F[1] * 0.45); window.__aim(g0.x, g0.y, g0.z); g.player.stamina = 1; d.step(40); window.__aim(g0.x, g0.y, g0.z); };
    window.__spawn = () => { window.__keysUp(); window.__render(false); d.step(2); const sp = g.level.spawn; d.tp(sp.x, sp.y + 0.02, sp.z); d.look(sp.yaw, -0.12); g.player.stamina = 1; d.step(40); };
    d.tp(g0.x - F[0] * 0.45, w.from.y + 0.02, g0.z - F[1] * 0.45);
    window.__aim(g0.x, g0.y, g0.z);
    window.__render(false); d.step(30); window.__render(true);
    return { grips: w.grips.slice(0, 6).map((q) => [q.x, q.y, q.z, q.cls].map((v) => +(+v).toFixed(2))), dir: w.dir, eye: [g.player.eye.x, g.player.eye.y, g.player.eye.z].map((v) => +v.toFixed(2)) };
  });
  console.log(JSON.stringify(info));
  const run = async (name, frames, every, acts) => {
    let k = 0;
    for (let f = 0; f < frames; f++) {
      const a = acts.filter((q) => q[0] === f).map((q) => q[1]);
      const cap = f % every === every - 1 && want.includes(name);
      await page.evaluate(({ a, cap }) => { for (const s of a) (0, eval)(s); window.__render(cap); PA.debug.step(1); }, { a, cap });
      if (cap) await page.screenshot({ path: path.join(out, name + '_' + String(k++).padStart(2, '0') + '.png') });
    }
    const st = await page.evaluate(() => { const p = PA.game.player; return { hands: p.hands.map((h) => h.state + (h.hold ? ':' + h.hold.y.toFixed(2) + '/' + h.hold.cls : '')), eye: +p.eye.y.toFixed(2), st: +p.stamina.toFixed(2) }; });
    console.log(name, JSON.stringify(st));
  };
  const K = (k, v) => `PA.debug.key('${k}', ${v})`;
  // both hands take the first edge from the stance
  await run('catch', 24, 2, [[2, K('hl', true)], [2, K('hr', true)]]);
  // let go with the right: what does the free hand do?
  await run('one', 36, 3, [[1, K('hr', false)]]);
  // look up at the next hold with the right hand free
  await run('hover', 36, 3, [[1, '__aim(__grip(1).x, __grip(1).y, __grip(1).z)']]);
  // take it
  await run('reach', 24, 2, [[1, K('hr', true)]]);
  // climb on it, then bring the left through to the one above
  await run('pull', 48, 4, [[1, K('f', true)]]);
  await run('left', 36, 3, [[1, K('hl', false)], [2, '__aim(__grip(2).x, __grip(2).y, __grip(2).z)'], [18, K('hl', true)]]);
  if (!process.env.MORE) return;
  const L = (dy, p) => `PA.debug.look(PA.game.yaw + (${dy}), ${p})`;
  // one hand on, nothing to take: where does the other one wait as you look about?
  await run('rest', 60, 5, [[0, '__stance()'], [1, K('hl', true)], [20, L(0, 0.05)], [35, L(0.7, 0.1)], [48, L(-0.7, -0.5)]]);
  // asking for a hold that is not there
  await run('search', 48, 4, [[0, L(0, -1.0)], [1, K('hl', true)], [12, K('hr', true)]]);
  // tired hands
  await run('slip', 36, 3, [[0, '__stance()'], [1, K('hl', true)], [1, K('hr', true)], [14, 'PA.game.player.stamina = 0.16'], [26, 'PA.game.player.stamina = 0.05']]);
  // standing under an edge and looking at it, then jumping for it with the hands open
  await run('ready', 48, 4, [[0, '__stance()'], [1, L(0.9, -0.2)], [14, '__aim(__grip(0).x, __grip(0).y, __grip(0).z)'], [30, K('jump', true)], [34, K('jump', false)]]);
  // running, a jump, the landing
  await run('run', 96, 6, [[0, '__spawn()'], [1, K('f', true)], [50, K('jump', true)], [56, K('jump', false)]]);
  // sprint into a slide
  await run('slide', 96, 6, [[0, '__spawn()'], [1, K('f', true)], [60, K('crouch', true)]]);
  // on the wall with one hand, asking the other to take a hold that is not there
  await run('feel', 60, 5, [[0, '__stance()'], [1, K('hl', true)], [16, L(0.5, -0.9)], [30, K('hr', true)]]);
  // a drop onto flat ground
  await run('land', 60, 4, [[0, '__spawn()'], [1, 'PA.debug.tp(PA.game.player.pos.x, PA.game.player.pos.y + 2.6, PA.game.player.pos.z)']]);
};
