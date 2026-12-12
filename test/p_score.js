// the score over a whole climb, in real time: standing, climbing steadily, running hard, stopping. Prints how hot the
// score has got and which tier it is on every few seconds, how loud each section is, and records what it played to
// test/out/score.webm (OUT=path to put it elsewhere).
// usage: node test/probe.js test/p_score.js   (PLAN="0:10:0,0.15:60:0.2" as drive:seconds:progress, ABOVE=seconds in)
const fs = require('fs'), path = require('path');
module.exports = async (page) => {
  const plan = (process.env.PLAN || '0:12:0,0.15:70:0.1,0.7:35:0.2,0:30:0.2').split(',').map((p) => p.split(':').map(Number));
  const res = await page.evaluate(async ([plan, above]) => {
    PA.debug.run(1013); PA.debug.settle(); PA.debug.step(5); PA.game.snd.start();
    const s = PA.game.snd, ctx = s.ctx;
    while (Object.keys(s.buf).filter((k) => k.startsWith('m_')).length < Object.keys(PA.SAMPLES).filter((k) => k.startsWith('m_')).length) await new Promise((r) => setTimeout(r, 100));
    const m = s.music;
    // (the frames' own calls into the score are held off: this drives it alone)
    const tick = m.tick.bind(m);
    let drive = 0, prog = 0, ab = false;
    m.tick = () => {};
    const rec = ctx.createMediaStreamDestination(); m.out.connect(rec);
    const mr = new MediaRecorder(rec.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 128000 }), chunks = [];
    mr.ondataavailable = (e) => chunks.push(e.data); mr.start(1000);
    const an = {};
    for (const k in m.L) { const a = ctx.createAnalyser(); a.fftSize = 2048; m.L[k].connect(a); an[k] = { a, d: new Float32Array(2048), sum: 0, n: 0 }; }
    const out = { a: ctx.createAnalyser(), d: new Float32Array(2048), pk: 0, sum: 0, n: 0 }; m.out.connect(out.a); out.a.fftSize = 2048;
    const log = [];
    const T0 = performance.now();
    let last = performance.now(), nextLog = 0;
    for (const [d, sec, p] of plan) {
      drive = d; prog = p || 0;
      const end = (performance.now() - T0) / 1000 + sec;
      while ((performance.now() - T0) / 1000 < end) {
        const now = performance.now(), el = (now - T0) / 1000;
        ab = above >= 0 && el >= above;
        tick(ctx.currentTime, (now - last) / 1000, { drive, progress: prog, above: ab, dead: false }); last = now;
        for (const k in an) { const q = an[k]; q.a.getFloatTimeDomainData(q.d); let ss = 0; for (const v of q.d) ss += v * v; q.sum += ss / q.d.length; q.n++; }
        out.a.getFloatTimeDomainData(out.d); { let ss = 0; for (const v of out.d) { ss += v * v; out.pk = Math.max(out.pk, Math.abs(v)); } out.sum += ss / out.d.length; out.n++; }
        if (el >= nextLog) {
          const db = (x) => (x.n ? +(10 * Math.log10(x.sum / x.n + 1e-12)).toFixed(1) : null);
          log.push({ t: +el.toFixed(1), drive, prog, heat: +m.heat.toFixed(3), tier: m.tier, out: db(out), pk: +out.pk.toFixed(2), sec: Object.fromEntries(Object.entries(an).map(([k, q]) => [k, db(q)])) });
          for (const k in an) { an[k].sum = 0; an[k].n = 0; } out.sum = 0; out.n = 0; out.pk = 0;
          nextLog += 5;
        }
        await new Promise((r) => setTimeout(r, 40));
      }
    }
    mr.stop(); await new Promise((r) => (mr.onstop = r));
    const blob = new Blob(chunks, { type: 'audio/webm' }), buf = new Uint8Array(await blob.arrayBuffer());
    let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return { log, err: s.err ? String(s.err) : null, audio: btoa(bin) };
  }, [plan, process.env.ABOVE !== undefined ? +process.env.ABOVE : -1]);
  for (const l of res.log) console.log(JSON.stringify(l));
  if (res.err) console.log('error', res.err);
  const out = process.env.OUT || path.join(__dirname, 'out', 'score.webm');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(res.audio, 'base64'));
  console.log('wrote', out);
};
