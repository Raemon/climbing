// build.js — fold the sources into one page.
'use strict';
const fs = require('fs'), path = require('path');
const src = (f) => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const order = ['core', 'noise', 'world', 'player', 'places', 'ruins', 'courses', 'terrain', 'terrain_b', 'terrain_c', 'region', 'hands', 'body', 'feel', 'rock', 'life', 'render', 'audio', 'game'];
const js = order.map((f) => src(f + '.js')).join('\n');
if (js.includes('</script')) throw new Error('script terminator inside source');
const html = src('shell.html').replace('/*__JS__*/', () => js);
// `node build.js` writes index.html here; `node build.js dist` writes it into dist/ (what gets deployed)
const out = path.join(__dirname, process.argv[2] || '.', 'index.html');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(path.relative(__dirname, out), (html.length / 1024).toFixed(1) + ' KiB');
