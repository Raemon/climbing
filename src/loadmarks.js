// loadmarks.js — how this visit's load went, in milliseconds from navigation, for the owner to paste back: the poster
// painted, the title's text, the game made, its first frame, the live title taking over from the poster, each click's
// wait to the next frame, Climb pressed and the first frame of the climb, the long tasks, the GPU and whether it builds
// programs alongside the page (KHR_parallel_shader_compile), and the bytes fetched. Kept always (it costs nothing);
// shown under ?perf: said in the console when the live title has taken over and when the climb's first frame is drawn,
// and behind a button that copies it.
(function (root) {
  'use strict';
  const PA = root.PA;
  if (!root.document || !root.performance) { PA.Marks = { note() {}, report() { return null; } }; return; }
  const now = () => root.performance.now(), r0 = (x) => (x == null ? null : Math.round(x));
  const M = { clicks: [], long: [] };
  const ob = (type, fn) => { try { new root.PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({ type, buffered: true }); } catch (e) { /* not in this browser */ } };
  ob('paint', (e) => { if (e.name === 'first-contentful-paint') M.text = e.startTime; });
  ob('element', (e) => { if (e.identifier === 'poster' && M.poster == null) M.poster = e.renderTime || e.loadTime; });
  ob('longtask', (e) => M.long.push([e.startTime, e.duration]));
  // (a click: from the event to the frame after its handlers have run; the first ten)
  root.addEventListener('pointerdown', (e) => {
    if (M.clicks.length >= 10) return;
    const c = { at: e.timeStamp };
    M.clicks.push(c);
    root.requestAnimationFrame(() => root.setTimeout(() => (c.shown = now()), 0));
  }, true);
  const perf = /[?&]perf\b/.test(root.location.search || '');
  let said = {};
  function report() {
    const g = PA.game, gl = g && g.R && g.R.r && g.R.r.getContext && g.R.r.getContext();
    const res = root.performance.getEntriesByType('resource').concat(root.performance.getEntriesByType('navigation'));
    const bytes = {};
    for (const e of res) { const n = (e.name || '').replace(/[?#].*$/, '').replace(/^.*\//, '') || 'index.html'; bytes[n] = (bytes[n] || 0) + (e.transferSize || 0); }
    const t = (k) => r0(M[k]);
    return {
      page: root.location.pathname + root.location.search, when: new Date().toISOString(),
      ms: { poster: t('poster'), text: t('text'), game: t('game'), firstFrame: t('frame'), liveTitle: t('live'), climbPressed: t('climb'), climbFirstFrame: t('play'), climbWait: M.play != null && M.climb != null ? r0(M.play - M.climb) : null },
      clicks: M.clicks.map((c) => ({ at: r0(c.at), shownAfter: c.shown != null ? r0(c.shown - c.at) : null })),
      longTasks: { n: M.long.length, ms: r0(M.long.reduce((a, [, d]) => a + d, 0)), longest: r0(Math.max(0, ...M.long.map(([, d]) => d))), inFirst30s: r0(M.long.filter(([s]) => s < 30000).reduce((a, [, d]) => a + d, 0)) },
      gpu: g ? g.gpu : null, parallelCompile: gl ? !!gl.getExtension('KHR_parallel_shader_compile') : null,
      kb: Object.fromEntries(Object.entries(bytes).map(([k, v]) => [k, Math.round(v / 1024)])),
      cores: root.navigator.hardwareConcurrency || null, screen: root.innerWidth + 'x' + root.innerHeight + '@' + (root.devicePixelRatio || 1),
    };
  }
  function say(why) {
    if (!perf || said[why]) return;
    said[why] = true;
    const txt = JSON.stringify(report());
    if (root.console) root.console.log('onsight load (' + why + '): ' + txt);
    button();
  }
  // (a button that copies what is noted, for the owner to paste back)
  function button() {
    if (M.btn || !root.document.body) return;
    const b = (M.btn = root.document.createElement('button'));
    b.textContent = 'Copy load timings';
    b.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:50;font:500 12px var(--sans);padding:6px 10px;background:rgba(7,8,11,.8);color:#ece5d6;border:1px solid rgba(236,229,214,.5);border-radius:4px;cursor:pointer;pointer-events:auto';
    b.onclick = (e) => {
      e.stopPropagation();
      const txt = JSON.stringify(report(), null, 1);
      const done = () => { b.textContent = 'Copied'; root.setTimeout(() => (b.textContent = 'Copy load timings'), 1500); };
      if (root.navigator.clipboard) root.navigator.clipboard.writeText(txt).then(done, () => root.prompt('Copy:', txt)); else root.prompt('Copy:', txt);
    };
    root.document.body.appendChild(b);
  }
  // what the game notes as it goes: game, frame (each frame; the first kept), live, climb, play (a frame of the climb)
  function note(k) {
    if (k === 'frame' || k === 'play') { if (M[k] == null) { M[k] = now(); if (k === 'play') say('the climb'); } return; }
    if (k === 'climb') { if (M.climb == null) M.climb = now(); return; }
    M[k] = now();
    if (k === 'live') root.setTimeout(() => say('the live title'), 0);
    if (k === 'game' && perf) root.setTimeout(button, 0);
  }
  PA.Marks = { note, report };
})(typeof globalThis !== 'undefined' ? globalThis : this);
