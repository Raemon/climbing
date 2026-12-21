// gen.js — the generator, loaded in Node with no page: a world's terrain for a seed, and its tiles, kept as grown.
'use strict';
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..', '..');

// the generator's sources, in the order build.js folds them into the page (everything before the hands)
function sources() {
  const zs = fs.readdirSync(path.join(ROOT, 'src')).filter((f) => /^zones_.+\.js$/.test(f)).sort().map((f) => "'" + f.slice(0, -3) + "'").join(',');
  const order = eval(/const order = (\[[^\]]*\]);/.exec(fs.readFileSync(path.join(ROOT, 'build.js'), 'utf8').replace('...zs', zs))[1]);
  return order.slice(0, order.indexOf('hands'));
}
let PA = null;
function load() {
  if (!PA) { for (const f of sources()) require(path.join(ROOT, 'src', f + '.js')); PA = globalThis.PA; }
  return PA;
}
// the terrain of a world for a seed
function make(world, seed) {
  load();
  const W = PA.Worlds.get(world);
  if (!W) throw new Error('no world called ' + world + ' (there are: ' + PA.Worlds.ids().join(', ') + ')');
  // (SET='{"key": value, ...}' in the environment: the world tried with those sheet options changed, for this run alone)
  if (process.env.SET && !W._set) {
    const C = W.make(seed, W.eras && PA.eraOf ? PA.eraOf(seed) : undefined).constructor;
    C.prototype.W = Object.assign({}, C.prototype.W, JSON.parse(process.env.SET)); W._set = true;
  }
  return W.make(seed, W.eras && PA.eraOf ? PA.eraOf(seed) : undefined);
}

// a world's tiles, each grown once
class Tiles {
  constructor(T) { this.T = T; this.TILE = load().Terrain.TILE; this.map = new Map(); this.ms = 0; }
  get(tx, tz) {
    const k = tx + ',' + tz;
    let t = this.map.get(k);
    if (!t) {
      const t0 = Date.now(), it = this.T.tile(tx, tz);
      let s; while (!(s = it.next()).done);
      t = s.value; this.map.set(k, t); this.ms += Date.now() - t0;
    }
    return t;
  }
  // the tiles that touch a rectangle of ground
  rect(x0, z0, x1, z1) {
    const out = [], S = this.TILE;
    for (let tz = Math.floor(z0 / S); tz <= Math.floor((z1 - 1e-6) / S); tz++) for (let tx = Math.floor(x0 / S); tx <= Math.floor((x1 - 1e-6) / S); tx++) out.push(this.get(tx, tz));
    return out;
  }
  // the tiles within r of a line of points [[x, z], ...]
  along(pts, r) {
    const S = this.TILE, want = new Set();
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / (S / 2)) || 1;
      for (let k = 0; k <= n; k++) {
        const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
        for (let tz = Math.floor((z - r) / S); tz <= Math.floor((z + r) / S); tz++) for (let tx = Math.floor((x - r) / S); tx <= Math.floor((x + r) / S); tx++) want.add(tx + ',' + tz);
      }
    }
    return [...want].map((k) => this.get(...k.split(',').map(Number)));
  }
}

module.exports = { ROOT, load, make, Tiles, sources };
