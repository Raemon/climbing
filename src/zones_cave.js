// zones_cave.js — caves (design v4 §8.6a, M-E): the Sea Cave under the town, the yard's cable tunnel. From the sea a
// brick tunnel runs in under the lanes, flooded at its mouth (a swim), to where the rock is deep enough to hold a cave;
// the network (cave.js) climbs from there through chambers, crawls and shafts to a hatch on the lip of the Town Cliff.
// Lamps along the true way, daylight down a shaft near the way out, the dead ends dark. Pure.
(function (root) {
  'use strict';
  const PA = root.PA, Cv = PA.Cave;
  const XZ = 0.5, YL = 0.25, PITCH = PA.Prims ? PA.Prims.PITCH : 0.7;
  const sn = (v) => Math.round(v / XZ) * XZ, qy = (v) => Math.round(v / YL) * YL;
  const AIR = 2, cell = (m, t) => PA.cell(m, t || 0);

  // the Sea Cave of a lane: { ok, report, net, vol, tunnel, mouth, out, build(B) } (null where the shore will not take one)
  function seaCave(H, lane0, seed) {
    let last = null;
    for (let k = 0; k < 24; k++) {
      const c = attempt(H, lane0 + [0, 4, -4, 8, -8, 12, -12, 16][k % 8], PA.hashInt(seed, k));
      if (c && c.ok) return Object.assign(c, { attempts: k + 1 });
      last = c || last;
    }
    return last;
  }
  function attempt(H, lane, seed) {
    const F = H.F, T = H.T, ground = PA.ZonesTown.groundOf(T);
    // (the mouth: where the lane meets the sea; the tunnel in to where the rock over it is six metres deep)
    let s0 = -4;
    while (s0 < 40 && ground(...F.at(s0, lane)) < 0.5) s0 += 0.5;
    let s1 = s0 + 8;
    while (s1 < H.cliffAt(lane).s - 25 && Math.min(...[-1.5, 0, 1.5].map((d) => ground(...F.at(s1, lane + d)))) < 7.5) s1 += 1;
    // (where the cliff stands far inland, the tunnel runs on under the lanes to within reach of it)
    s1 = Math.max(s1, Math.floor(H.cliffAt(lane).s - 45));
    const c = H.cliffAt(lane), sx = sn(c.s + 9), lip = Math.max(...[-2, 0, 2].map((d) => ground(...F.at(sx, lane + d))));
    const [ex, ez] = F.at(s1, lane), [xx, xz] = F.at(sx, lane);
    const q = { entry: { x: ex, y: 0.5, z: ez, dir: F.a.slice() }, exit: { x: xx, y: qy(lip), z: xz, up: true }, surface: (x, z) => ground(x, z), junctions: [2, 3] };
    const made = Cv.make(q, seed);
    if (!made.net) return null;
    const { net, vol } = made, rep = made.report;
    // the crux: a shaft or a chasm, lit; a chasm too wide to jump is crossed on a rail
    const crux = net.edges[net.crux], climbs = net.edges.filter((e) => e.shaft), spans = net.edges.filter((e) => e.gap);
    const res = {
      ok: rep.ok, report: rep, net, vol, lane, mouth: [F.at(s0, lane), s0], tunnel: { s0, s1 }, out: [xx, lip, xz],
      crux: { kind: crux.type, edge: crux.id, fall: crux.gap ? crux.gap.depth : crux.shaft ? crux.shaft.y1 - crux.shaft.y0 : 0 },
      climbs: climbs.length, spans: spans.length, swims: net.edges.filter((e) => e.type === 'swim').length + 1, lamps: net.lamps.length, shafts: net.shafts.length,
      build: (B) => build(B, H, res),
    };
    return res;
  }

  function build(B, H, res) {
    const F = H.F, T = H.T, ground = PA.ZonesTown.groundOf(T), { net, vol, lane } = res, { s0, s1 } = res.tunnel;
    // the tunnel: brick walls and a vault where the ground over it is thin, air inside, the sea in its mouth; a rail
    // along it at hand height, the far end a step up onto the cave's floor
    for (let s = s0 - 2; s < s1 + 1; s += 1) {
      const g = Math.min(...[-2, 0, 2].map((d) => ground(...F.at(s + 0.5, lane + d)))), floor = s < s0 + 7 ? -2 : 0.5, roof = Math.max(floor + 3.25, 3.25);
      const box = (ta, tb, ya, yb) => { const R = F.rect(s, s + 1, lane + ta, lane + tb); return [R.x0, ya, R.z0, R.x1, yb, R.z1]; };
      if (g < roof + 1.5) { B.put(box(-2, 2, roof, roof + 0.75), cell('brick', 1)); B.put(box(-2, -1.5, floor - 0.5, roof), cell('brick', 1)); B.put(box(1.5, 2, floor - 0.5, roof), cell('brick', 1)); }
      B.put(box(-1.5, 1.5, floor - 0.5, floor), s < s0 + 7 ? cell('brick', 3) : cell('plate', 4));
      B.put(box(-1.5, 1.5, floor, roof), AIR);
    }
    // (out of the swim: rungs up the step where the flooded mouth ends)
    const [lx, lz] = F.at(s0 + 7, lane);
    for (let y = -0.3; y < 0.5 + PITCH; y += PITCH) { const R = F.rect(s0 + 6.88, s0 + 6.98, lane - 0.3, lane + 0.3); B.thin([R.x0, qy(y) - 0.05, R.z0, R.x1, qy(y), R.z1], 'rung'); }
    B.prop({ type: 'lamp', x: lx, y: 2.6, z: lz, s: 1.6 });
    for (let s = s0 + 23; s < s1 - 4; s += 16) { const [x, z] = F.at(s, lane); B.prop({ type: 'lamp', x, y: 2.6, z, s: 1.2 }); }
    // the cave as carved: every open cell air (its pools are dry above the sea; at the sea's level they are the sea)
    const { x0, y0, z0, nx, ny, nz, data } = vol;
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      let j = 0;
      while (j < ny) {
        if (!data[(k * nx + i) * ny + j]) { j++; continue; }
        let e = j;
        while (e < ny && data[(k * nx + i) * ny + e]) e++;
        B.put([x0 + i * XZ, y0 + j * YL, z0 + k * XZ, x0 + (i + 1) * XZ, y0 + e * YL, z0 + (k + 1) * XZ], AIR);
        j = e;
      }
    }
    // ladders up every shaft (iron rungs on its wall), rails over every chasm and pool, lamps, the daylight shafts kerbed
    for (const e of net.edges) {
      if (e.shaft) {
        const sh = e.shaft, nxr = 1, wx = sh.x + (sh.r - 0.05) * nxr;
        for (let y = sh.y0 + PITCH; y <= sh.y1 + 0.75; y += PITCH) B.thin([wx - 0.1, qy(y) - 0.05, sh.z - 0.3, wx, qy(y), sh.z + 0.3], 'rung');
      }
      if (e.gap) {
        const [a, b] = [e.gap.from, e.gap.to], y = a[1] + 2.0, minx = Math.min(a[0], b[0]) - 0.03, maxx = Math.max(a[0], b[0]) + 0.03, minz = Math.min(a[2], b[2]) - 0.03, maxz = Math.max(a[2], b[2]) + 0.03;
        B.thin([minx, y - 0.08, minz, Math.max(maxx, minx + 0.06), y, Math.max(maxz, minz + 0.06)], 'bar');
      }
    }
    for (const L of net.lamps) B.prop({ type: 'lamp', x: L.x, y: L.y, z: L.z, s: L.crux ? 2.2 : 1.4 });
    for (const sh of net.shafts) {
      const g = ground(sh.x, sh.z), R = sh.r + 0.75;
      for (const [dx, dz, w, d] of [[-R, -R, 2 * R, 0.5], [-R, R - 0.5, 2 * R, 0.5], [-R, -R, 0.5, 2 * R], [R - 0.5, -R, 0.5, 2 * R]]) B.put([sn(sh.x + dx), qy(g), sn(sh.z + dz), sn(sh.x + dx) + Math.max(0.5, sn(w)), qy(g) + 1.5, sn(sh.z + dz) + Math.max(0.5, sn(d))], cell('brick', 2));
    }
    // the hatch on the lip: an iron coaming round the way out
    const [ox, oy, oz] = res.out;
    for (const [dx, dz, w, d] of [[-1.5, -1.5, 3, 0.5], [-1.5, 1, 3, 0.5], [-1.5, -1.5, 0.5, 3], [1, -1.5, 0.5, 3]]) B.put([sn(ox + dx), qy(oy), sn(oz + dz), sn(ox + dx) + w, qy(oy) + 0.5, sn(oz + dz) + d], cell('iron', 0));
  }

  PA.ZonesCave = { seaCave, build };
})(typeof globalThis !== 'undefined' ? globalThis : this);
