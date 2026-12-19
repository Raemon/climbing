'use strict';
// Saved mountains for the tests that climb on whatever rock is there (t_arm, t_chain, t_room, t_mantle, t_gen): the
// tiles of today's Haar each of them uses, kept as they were grown, so that a change to the island does not change
// what those tests climb on. region(name) stands a Region on a saved set (tiles not kept are empty sea).
// node test/fixtures/make.js [name,...]   grows them again from the live island (each ≤200 KB)
const path = require('path'), fs = require('fs'), zlib = require('zlib');
const { PA } = require('../harness');
for (const f of ['noise', 'places', 'ruins', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'region']) require(path.join(__dirname, '..', '..', 'src', f + '.js'));
const Q = 1024, TILE = PA.Terrain.TILE;
const file = (name) => path.join(__dirname, name + '.json.gz');
const along = (T, f, o) => { o = o || T.start; return [o.x + (T.summit.x - o.x) * f, o.z + (T.summit.z - o.z) * f]; };
const near = (t, x, z, r) => Math.hypot(Math.max(t.x0 - x, 0, x - t.x1), Math.max(t.z0 - z, 0, z - t.z1)) < r;

// what each test does on the live island, and which of the tiles grown it keeps
const RECIPES = {
  chain: { seed: 977, run(R) { const T = R.T; R.begin(true); for (let f = 0.05; f <= 0.25 + 1e-4; f += 0.05) R.update(...along(T, f), Infinity); }, keep: () => true },
  room: { seed: 1013, run(R) { R.begin(true); R.update(...along(R.T, 0.2), Infinity); }, keep: (t, T) => near(t, ...along(T, 0.2), 44) },
  gen: {
    seed: 1013,
    run(R) { R.begin(true); for (const f of [0.35, 0.55]) R.update(...along(R.T, f, R.T.shore), Infinity, 24); },
    keep: (t, T) => near(t, T.start.x, T.start.z, 8) || [0.35, 0.55].some((f) => near(t, ...along(T, f, T.shore), 24)),
  },
  mantle: { seed: 977, run(R) { for (const f of [0.1, 0.3]) R.update(...along(R.T, f), Infinity); }, keep: (t, T) => [0.1, 0.3].some((f) => near(t, ...along(T, f), 30)) },
  arm: {
    seed: 7,
    run(R, out) { out.hang = require('../spot').findHangSpot(7); R.update(out.hang.x, out.hang.z, Infinity, 20); },
    keep: (t, T, out) => near(t, out.hang.x, out.hang.z, 20),
  },
};

function make(name) {
  const rc = RECIPES[name], R = new PA.Region(rc.seed, 'haar'), T = R.T, grown = new Map(), out = {}, tile = T.tile.bind(T);
  T.tile = function* (tx, tz) { const r = yield* tile(tx, tz); grown.set(tx + ',' + tz, r); return r; };
  rc.run(R, out);
  const q = (v) => Math.round(v * Q), pt = (p) => p && { x: p.x, y: p.y, z: p.z };
  const tiles = [];
  for (const t of grown.values()) {
    if (!rc.keep(t, T, out)) continue;
    const b = [];
    let px = 0, py = 0, pz = 0;
    for (const s of t.boxes) {
      const x = q(s.x0 - t.x0), y = q(s.y0), z = q(s.z0 - t.z0);
      b.push(x - px, y - py, z - pz, q(s.x1) - q(s.x0), q(s.y1) - q(s.y0), q(s.z1) - q(s.z0), (s.noLedge ? 1 : 0) | (s.slab ? 2 : 0));
      px = x; py = y; pz = z;
    }
    const e = (t.extras || []).map((s) => [s.kind, q(s.x0), q(s.y0), q(s.z0), q(s.x1), q(s.y1), q(s.z1), s.thin ? 1 : 0, s.sides === undefined ? -1 : s.sides]);
    tiles.push({ tx: t.tx, tz: t.tz, y0: t.y0, y1: t.y1, b, e });
  }
  const data = { name, seed: rc.seed, start: pt(T.start), summit: pt(T.summit), shore: pt(T.shore), swim: !!T.swim, place: T.placeAt(T.start.x, T.start.y, T.start.z), out, tiles };
  const gz = zlib.gzipSync(JSON.stringify(data), { level: 9 });
  fs.writeFileSync(file(name), gz);
  console.log(name, tiles.length, 'tiles', tiles.reduce((n, t) => n + t.b.length / 7, 0), 'boxes', (gz.length / 1024).toFixed(0) + ' KB');
  if (gz.length > 200 * 1024) throw new Error(name + ' is over 200 KB');
}

const loaded = {};
function load(name) { return loaded[name] || (loaded[name] = JSON.parse(zlib.gunzipSync(fs.readFileSync(file(name))).toString())); }

// a terrain that grows nothing: it hands back the saved tiles
class Saved {
  constructor(d) {
    Object.assign(this, { start: d.start, summit: d.summit, shore: d.shore, swim: d.swim, marks: [], place: d.place });
    this.saved = new Map(d.tiles.map((t) => [t.tx + ',' + t.tz, t]));
  }
  placeAt() { return this.place; }
  height() { return 0; }
  *tile(tx, tz) {
    const s = this.saved.get(tx + ',' + tz), x0 = tx * TILE, z0 = tz * TILE, boxes = [], extras = [];
    if (s) {
      let x = 0, y = 0, z = 0;
      for (let i = 0; i < s.b.length; i += 7) {
        const a = s.b;
        x += a[i]; y += a[i + 1]; z += a[i + 2];
        const b = { x0: x0 + x / Q, y0: y / Q, z0: z0 + z / Q, x1: x0 + (x + a[i + 3]) / Q, y1: (y + a[i + 4]) / Q, z1: z0 + (z + a[i + 5]) / Q };
        if (a[i + 6] & 1) b.noLedge = true;
        if (a[i + 6] & 2) b.slab = true;
        boxes.push(b);
      }
      for (const e of s.e) extras.push({ kind: e[0], x0: e[1] / Q, y0: e[2] / Q, z0: e[3] / Q, x1: e[4] / Q, y1: e[5] / Q, z1: e[6] / Q, thin: !!e[7], sides: e[8] < 0 ? undefined : e[8] });
    }
    return { tx, tz, x0, x1: x0 + TILE, z0, z1: z0 + TILE, y0: s ? s.y0 : -10, y1: s ? s.y1 : 10, boxes, extras, props: [], hints: [], ruins: [], mesh: null, tops: null };
  }
}

function region(name) { const d = load(name); return new PA.Region(d.seed, 'haar', { T: new Saved(d) }); }

module.exports = { region, load, RECIPES };
if (require.main === module) for (const n of process.argv[2] ? process.argv[2].split(',') : Object.keys(RECIPES)) make(n);
