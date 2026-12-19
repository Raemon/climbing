// build.js — fold the sources into one page.
'use strict';
const fs = require('fs'), path = require('path');
const src = (f) => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const zs = fs.readdirSync(path.join(__dirname, 'src')).filter((f) => /^zones_.+\.js$/.test(f)).sort().map((f) => f.slice(0, -3));
const order = ['core', 'noise', 'world', 'player', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'wfc', 'growth', 'cave', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', ...zs, 'tower', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'rock', 'stream', 'region', 'hands', 'body', 'feel', 'snap', 'stall', 'life', 'ghostlight', 'render', 'audio', 'music', 'game'];
// recorded sounds (src/samples): carried in the page as base64, decoded by the music (music.js) when sound starts
const sdir = path.join(__dirname, 'src', 'samples');
const samples = fs.existsSync(sdir) ? fs.readdirSync(sdir).filter((f) => f.endsWith('.mp3')).sort().map((f) => JSON.stringify(f.slice(0, -4)) + ':' + JSON.stringify(fs.readFileSync(path.join(sdir, f)).toString('base64'))) : [];
// (what comes before GEN_END is the generator, pure: the page keeps its text to start its workers from, stream.js)
const GEN = "\n/*GEN_END*/\nglobalThis.PA.GEN = globalThis.document && document.currentScript ? document.currentScript.textContent.split('/*GEN' + '_END*/')[0] : null;\n";
// `node build.js` writes index.html here; `node build.js dist` writes it into dist/ (what gets deployed)
const outDir = path.join(__dirname, process.argv[2] || '.');
fs.mkdirSync(outDir, { recursive: true });
// The start the page opens on the first time it is ever opened, baked now (tools/bake.js) for one seed of each island
// and put beside the page, gzipped: the page is told its name and seed (PA.BAKE). NOBAKE=1 leaves it out (the page then
// starts a first visit as it always did).
const BAKES = { haar: [2026, 40], fells: [1013, 30] }, baked = {};
for (const f of fs.readdirSync(outDir)) if (/^open-\w+-[0-9a-f]+\.bin$/.test(f)) fs.unlinkSync(path.join(outDir, f));
if (!process.env.NOBAKE) {
  const zlib = require('zlib'), crypto = require('crypto'), { bake } = require('./tools/bake.js');
  for (const w in BAKES) {
    const raw = bake(order.slice(0, order.indexOf('hands')), w, BAKES[w][0], BAKES[w][1]), gz = zlib.gzipSync(raw, { level: 9 });
    const name = 'open-' + w + '-' + crypto.createHash('sha1').update(gz).digest('hex').slice(0, 10) + '.bin';
    fs.writeFileSync(path.join(outDir, name), gz);
    baked[w] = { url: name, seed: BAKES[w][0] };
    console.log(name, (gz.length / 1024).toFixed(0) + ' KiB (' + (raw.length / 1048576).toFixed(1) + ' MiB unpacked)');
  }
}
const js = order.map((f) => (f === 'hands' ? GEN : '') + (f === 'snap' ? 'globalThis.PA.BAKE = ' + JSON.stringify(baked) + ';\n' : '') + (f === 'music' ? '(globalThis.PA || (globalThis.PA = {})).SAMPLES = {' + samples.join(',') + '};\n' : '') + src(f + '.js')).join('\n');
if (js.includes('</script')) throw new Error('script terminator inside source');
// (three.js goes in the page too, from vendor/: one file to fetch, and nothing to wait on from another host)
const three = fs.readFileSync(path.join(__dirname, 'vendor', 'three.min.js'), 'utf8'), TAG = '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.min.js"></script>';
if (three.includes('</script') || !src('shell.html').includes(TAG)) throw new Error('three.js cannot be put in the page');
const html = src('shell.html').replace(TAG, () => '<script>\n' + three + '\n</script>').replace('/*__JS__*/', () => js);
const out = path.join(outDir, 'index.html');
fs.writeFileSync(out, html);
console.log(path.relative(__dirname, out), (html.length / 1024).toFixed(1) + ' KiB');
