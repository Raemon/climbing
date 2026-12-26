// build.js — fold the sources into one page, and write the worlds page beside it.
'use strict';
const fs = require('fs'), path = require('path');
const src = (f) => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const zs = fs.readdirSync(path.join(__dirname, 'src')).filter((f) => /^zones_.+\.js$/.test(f)).sort().map((f) => f.slice(0, -3));
const order = ['core', 'noise', 'world', 'player', 'places', 'ruins', 'eras', 'prims', 'zcheck', 'grammar', 'claim', 'wfc', 'growth', 'cave', 'kit_iron', 'kit_ruin', 'kit_sail', 'zones', ...zs, 'tower', 'haar_graph', 'land', 'courses', 'harbour', 'terrain', 'terrain_c', 'fell_land', 'terrain_d', 'worlds', 'drafts', 'judged', 'rock', 'stream', 'region', 'ledge', 'climberHead', 'emberHead', 'joints', 'hands', 'body', 'climberPaint', 'emberKit', 'climbers', 'selection', 'feel', 'snap', 'stall', 'life', 'ghostlight', 'render', 'audio', 'music', 'loadmarks', 'game'];
// recorded sounds (src/samples): one file beside the page, the mp3s end to end (sounds-<hash>.bin), fetched and decoded
// when sound starts (audio.js); the page carries where each one lies in it, PA.SAMPLES { name: [from, length] }
const sdir = path.join(__dirname, 'src', 'samples');
const sfiles = fs.existsSync(sdir) ? fs.readdirSync(sdir).filter((f) => f.endsWith('.mp3')).sort() : [];
const sbufs = sfiles.map((f) => fs.readFileSync(path.join(sdir, f)));
let sat = 0;
const samples = sfiles.map((f, i) => { const s = JSON.stringify(f.slice(0, -4)) + ':[' + sat + ',' + sbufs[i].length + ']'; sat += sbufs[i].length; return s; });
const sbin = Buffer.concat(sbufs), sname = 'sounds-' + require('crypto').createHash('sha1').update(sbin).digest('hex').slice(0, 10) + '.bin';
// (what comes before GEN_END is the generator, pure: the page keeps its text to start its workers from, stream.js)
const GEN = "\n/*GEN_END*/\nglobalThis.PA.GEN = globalThis.document && document.currentScript ? document.currentScript.textContent.split('/*GEN' + '_END*/')[0] : null;\n";
// `node build.js` writes index.html here; `node build.js dist` writes it into dist/ (what gets deployed)
const outDir = path.join(__dirname, process.argv[2] || '.');
fs.mkdirSync(outDir, { recursive: true });
for (const f of fs.readdirSync(outDir)) if (/^sounds-[0-9a-f]+\.bin$/.test(f)) fs.unlinkSync(path.join(outDir, f));
if (sfiles.length) fs.writeFileSync(path.join(outDir, sname), sbin);
// The worlds there are (src/worlds.js, src/drafts.js), read by loading the generator here as tools/bake.js does.
const { bake, load } = require('./tools/bake.js'), GEN_ORDER = order.slice(0, order.indexOf('hands')), Worlds = load(GEN_ORDER).Worlds;
// The start the page opens on the first time it is ever opened, baked now (tools/bake.js) for one seed of each world
// whose record asks for it (bake: [seed, metres]) and put beside the page, gzipped: the page is told its name and
// seed (PA.BAKE). NOBAKE=1 leaves it out (the page then starts a first visit as it always did).
const BAKES = {}, baked = {};
for (const w of Worlds.list) if (w.bake) BAKES[w.id] = w.bake;
for (const f of fs.readdirSync(outDir)) if (/^open-\w+-[0-9a-f]+\.bin$/.test(f)) fs.unlinkSync(path.join(outDir, f));
if (!process.env.NOBAKE) {
  const zlib = require('zlib'), crypto = require('crypto');
  for (const w in BAKES) {
    const raw = bake(GEN_ORDER, w, BAKES[w][0], BAKES[w][1]), gz = zlib.gzipSync(raw, { level: 9 });
    const name = 'open-' + w + '-' + crypto.createHash('sha1').update(gz).digest('hex').slice(0, 10) + '.bin';
    fs.writeFileSync(path.join(outDir, name), gz);
    baked[w] = { url: name, seed: BAKES[w][0] };
    console.log(name, (gz.length / 1024).toFixed(0) + ' KiB (' + (raw.length / 1048576).toFixed(1) + ' MiB unpacked)');
  }
}
const js = order.map((f) => (f === 'hands' ? GEN : '') + (f === 'snap' ? 'globalThis.PA.BAKE = ' + JSON.stringify(baked) + ';\n' : '') + (f === 'music' ? '(globalThis.PA || (globalThis.PA = {})).SAMPLES = {' + samples.join(',') + '}; globalThis.PA.SOUNDS = ' + JSON.stringify(sfiles.length ? sname : null) + ';\n' : '') + src(f + '.js')).join('\n');
if (js.includes('</script')) throw new Error('script terminator inside source');
// (three.js goes in the page too, from vendor/: one file to fetch, and nothing to wait on from another host)
const three = fs.readFileSync(path.join(__dirname, 'vendor', 'three.min.js'), 'utf8'), TAG = '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.min.js"></script>';
if (three.includes('</script') || !src('shell.html').includes(TAG)) throw new Error('three.js cannot be put in the page');
// The still the title shows at once (src/poster.webp, tools/poster.js), beside the page under a name of its contents
for (const f of fs.readdirSync(outDir)) if (/^poster-[0-9a-f]+\.webp$/.test(f)) fs.unlinkSync(path.join(outDir, f));
let shell = src('shell.html');
if (fs.existsSync(path.join(__dirname, 'src', 'poster.webp'))) {
  const jpg = fs.readFileSync(path.join(__dirname, 'src', 'poster.webp')), name = 'poster-' + require('crypto').createHash('sha1').update(jpg).digest('hex').slice(0, 10) + '.webp';
  fs.writeFileSync(path.join(outDir, name), jpg);
  shell = shell.split('__POSTER__').join(name);
} else shell = shell.replace(/<link rel="preload" as="image" href="__POSTER__"[^>]*>\n/, '').replace(/<img id="poster"[^>]*>\n/, '');
// (on a first visit, nothing kept on this machine and no world asked for, the baked start of the world the title opens on
// is asked for from the head, with the page: game.js baked() then has it the sooner)
const B0 = baked[Worlds.default];
if (B0) shell = shell.replace('<title>Onsight</title>\n', () => '<title>Onsight</title>\n<script>try { if (!localStorage.getItem(\'onsight/1\') && !localStorage.getItem(\'onsight/run\') && !/[?&]world=/.test(location.search) && window.fetch && window.DecompressionStream) { const l = document.createElement(\'link\'); l.rel = \'preload\'; l.as = \'fetch\'; l.crossOrigin = \'anonymous\'; l.href = ' + JSON.stringify(B0.url) + '; document.head.appendChild(l); } } catch (e) { /* no storage: as without */ }</script>\n');
const html = shell.replace(TAG, () => '<script>\n' + three + '\n</script>').replace('/*__JS__*/', () => js);
const out = path.join(outDir, 'index.html');
fs.writeFileSync(out, html);
console.log(path.relative(__dirname, out), (html.length / 1024).toFixed(1) + ' KiB');
// The worlds page (src/worlds_page.html): every world of the registry, with what its maker says of it, and its
// pictures where the survey tools have made them (docs/worlds/<id>.png and <id>-sheet.png, copied to worlds/), its
// numbers (docs/worlds/<id>.json: the summit, the way's length, and the fastest way up it) and, where there is one, the
// board of what each world passes and fails (docs/worlds/board.json).
const pics = path.join(__dirname, 'docs', 'worlds'), wout = path.join(outDir, 'worlds');
// (only those of worlds there are; each world's numbers go beside its pictures, so a later build whose survey fails
// can fall back on what is published: publish.yml)
const mineOf = (f) => Worlds.get(f.replace(/(-sheet)?\.(png|json)$/, ''));
const have = fs.existsSync(pics) ? fs.readdirSync(pics).filter((f) => /\.(png|json)$/.test(f) && mineOf(f)) : [];
// (a picture's size, from its header, for the page to keep its place before it has come)
const sizeOf = (f) => { try { const b = fs.readFileSync(path.join(pics, f)); return b.length > 24 && b.toString('latin1', 12, 16) === 'IHDR' ? [b.readUInt32BE(16), b.readUInt32BE(20)] : true; } catch (e) { return true; } };
if (path.resolve(wout) !== path.resolve(pics)) {
  if (fs.existsSync(wout)) for (const f of fs.readdirSync(wout)) if (/\.(png|json)$/.test(f)) fs.unlinkSync(path.join(wout, f));
  if (have.length) fs.mkdirSync(wout, { recursive: true });
  for (const f of have) fs.copyFileSync(path.join(pics, f), path.join(wout, f));
}
const json = (f) => { try { return JSON.parse(fs.readFileSync(path.join(pics, f), 'utf8')); } catch (e) { return undefined; } };
const facts = (id) => { const j = json(id + '.json'); return j && typeof j === 'object' ? { summit: j.summit, length: j.length, way: j.way } : undefined; };
const reg = { default: Worlds.default, board: json('board.json'), worlds: Worlds.list.map((w) => ({ id: w.id, name: w.name, status: w.status, seed: w.seed, guess: w.guess, notes: w.notes, blurb: w.blurb, premise: w.premise, facts: facts(w.id), pic: have.includes(w.id + '.png') && sizeOf(w.id + '.png'), sheet: have.includes(w.id + '-sheet.png') })) };
const wpage = src('worlds_page.html').replace('/*__WORLDS__*/', () => JSON.stringify(reg).replace(/</g, '\\u003c'));
fs.writeFileSync(path.join(outDir, 'worlds.html'), wpage);
console.log(path.relative(__dirname, path.join(outDir, 'worlds.html')), (wpage.length / 1024).toFixed(1) + ' KiB', reg.worlds.length + ' worlds');
