// The registry of worlds (src/worlds.js): each id once, the Fells finished and the usual one, the Haar retired, and
// each of the two making a terrain with a start and a summit.
'use strict';
const path = require('path'), fs = require('fs');
const { load } = require('../tools/bake.js');
const order = eval(/const order = (\[[^\]]*\]);/.exec(fs.readFileSync(path.join(__dirname, '..', 'build.js'), 'utf8').replace('...zs', "'zones_cave','zones_high','zones_hill','zones_mid','zones_mine','zones_sea','zones_town'"))[1]);
const PA = load(order.slice(0, order.indexOf('hands'))), W = PA.Worlds;
let fails = 0;
const ok = (c, what) => { if (!c) { fails++; console.log('FAIL ' + what); } };
const ids = W.ids();
ok(new Set(ids).size === ids.length, 'each id once: ' + ids.join(' '));
for (const w of W.list) {
  ok(/^[a-z][a-z0-9_]*$/.test(w.id), w.id + ': an id the address and a file name can carry');
  ok(w.name && w.blurb && w.gen !== undefined, w.id + ': a name, a blurb and a generator version');
  ok(['finished', 'draft', 'retired'].includes(w.status), w.id + ': status ' + w.status);
  ok(w.guess === undefined || (w.guess >= 0 && w.guess <= 10), w.id + ': guess ' + w.guess);
  ok(!w.bake || (w.bake.length === 2 && w.bake.every(Number.isFinite)), w.id + ': bake is [seed, metres]');
}
ok(W.default === 'fells' && W.get('fells') && W.get('fells').status === 'finished', 'the Fells are finished, and the usual world');
ok(W.get('haar') && W.get('haar').status === 'retired', 'the Haar is retired');
ok(W.get('nowhere') === null, 'a world not known is null');
for (const id of ['fells', 'haar']) {
  const T = W.make(id, 7), fin = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.z);
  ok(fin(T.start) && fin(T.summit) && Number.isFinite(T.summit.y), id + ' makes a terrain with a start and a summit');
  ok(T.route().length >= 2, id + ' has a way up');
}
// (a world not known is made as the usual one, and so is a region of it)
ok(W.make('nowhere', 7).constructor === W.make('fells', 7).constructor, 'an unknown world is made as the usual one');
require('../src/region.js');
ok(new PA.Region(7, 'nowhere').kind === 'fells' && new PA.Region(7).kind === 'fells', 'a region of an unknown world is of the usual one');
console.log(fails ? fails + ' failed' : 'worlds: ok (' + ids.join(', ') + ')');
process.exit(fails ? 1 : 0);
