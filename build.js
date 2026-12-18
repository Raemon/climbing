// build.js — fold the sources into one page.
'use strict';
const fs = require('fs'), path = require('path');
const src = (f) => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const zs = fs.readdirSync(path.join(__dirname, 'src')).filter((f) => /^zones_.+\.js$/.test(f)).sort().map((f) => f.slice(0, -3));
const order = ['core', 'noise', 'world', 'player', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'wfc', 'growth', 'cave', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', ...zs, 'tower', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'terrain_d', 'rock', 'stream', 'region', 'hands', 'body', 'feel', 'snap', 'life', 'ghostlight', 'render', 'audio', 'music', 'game'];
// recorded sounds (src/samples): carried in the page as base64, decoded by the music (music.js) when sound starts
const sdir = path.join(__dirname, 'src', 'samples');
const samples = fs.existsSync(sdir) ? fs.readdirSync(sdir).filter((f) => f.endsWith('.mp3')).sort().map((f) => JSON.stringify(f.slice(0, -4)) + ':' + JSON.stringify(fs.readFileSync(path.join(sdir, f)).toString('base64'))) : [];
// (what comes before GEN_END is the generator, pure: the page keeps its text to start its workers from, stream.js)
const GEN = "\n/*GEN_END*/\nglobalThis.PA.GEN = globalThis.document && document.currentScript ? document.currentScript.textContent.split('/*GEN' + '_END*/')[0] : null;\n";
const js = order.map((f) => (f === 'hands' ? GEN : '') + (f === 'music' ? '(globalThis.PA || (globalThis.PA = {})).SAMPLES = {' + samples.join(',') + '};\n' : '') + src(f + '.js')).join('\n');
if (js.includes('</script')) throw new Error('script terminator inside source');
// (three.js goes in the page too, from vendor/: one file to fetch, and nothing to wait on from another host)
const three = fs.readFileSync(path.join(__dirname, 'vendor', 'three.min.js'), 'utf8'), TAG = '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.min.js"></script>';
if (three.includes('</script') || !src('shell.html').includes(TAG)) throw new Error('three.js cannot be put in the page');
const html = src('shell.html').replace(TAG, () => '<script>\n' + three + '\n</script>').replace('/*__JS__*/', () => js);
// `node build.js` writes index.html here; `node build.js dist` writes it into dist/ (what gets deployed)
const out = path.join(__dirname, process.argv[2] || '.', 'index.html');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(path.relative(__dirname, out), (html.length / 1024).toFixed(1) + ' KiB');
