'use strict';
// No class in src/ gives two of its methods the same name: the later one silently takes the earlier one's place, and
// whoever calls the earlier gets the later (the score's clock tick was once named tick, as its per-frame turn is, and
// calling it ran the score inside itself without end from the fourth tier on).
// usage: node test/t_dupes.js
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'src');
let fails = 0;
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js')).sort()) {
  let cls = null, seen = null;
  fs.readFileSync(path.join(dir, f), 'utf8').split('\n').forEach((l, i) => {
    const c = /^  class (\w+)/.exec(l);
    if (c) { cls = c[1]; seen = new Map(); return; }
    if (/^  \}/.test(l)) cls = null;
    if (!cls) return;
    const m = /^    ((?:static |async |get |set |\*)*)(\w+)\(.*\) \{/.exec(l);
    if (!m || ['if', 'for', 'while', 'switch', 'return', 'catch'].includes(m[2])) return;
    const k = m[1].replace(/async |\*/g, '') + m[2];
    if (seen.has(k)) { fails++; console.log('FAIL ' + f + ': class ' + cls + ' has ' + k + ' twice, at lines ' + seen.get(k) + ' and ' + (i + 1)); }
    seen.set(k, i + 1);
  });
}
console.log(fails ? fails + ' FAILED' : 'all ok');
process.exit(fails ? 1 : 0);
