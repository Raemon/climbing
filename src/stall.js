// stall.js — what the page was doing when it stopped. The page says where it is as it goes (crumb: the simulation, the
// tiles, each pass of the drawing, idle between frames) to a small worker of its own, which keeps running when the
// page's thread does not; a silence of a second and a half while the page is in view is a stall, and the worker writes
// down the last word it had, how long the silence lasted and what the page said of itself (IndexedDB, snap.js's
// database). The next time the page is opened the last stalls are read back: last(). Fails quietly.
(function (root) {
  'use strict';
  const PA = root.PA;
  function workerMain() {
    let last = null, info = null, seen = true, open = null;
    const put = (v) => { try { const rq = indexedDB.open('onsight', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('snap'); rq.onsuccess = () => { try { const d = rq.result, tx = d.transaction('snap', 'readwrite'), st = tx.objectStore('snap'), g = st.get('stalls'); g.onsuccess = () => { const a = (g.result || []).filter((x) => x.id !== v.id); a.push(v); st.put(a.slice(-12), 'stalls'); }; tx.oncomplete = () => d.close(); } catch (e) { /* no store */ } }; } catch (e) { /* no database */ } };
    self.onmessage = (e) => {
      const m = e.data;
      if (m.info) { info = m.info; return; }
      if (m.seen !== undefined) { seen = m.seen; last = null; open = null; return; }
      // (the page is back: how long it was gone)
      if (open) { open.ms = Date.now() - open.at; open.back = m.c; put(open); open = null; }
      last = { c: m.c, at: Date.now() };
    };
    setInterval(() => {
      if (!seen || !last) return;
      const gone = Date.now() - last.at;
      if (gone < 1500) return;
      if (!open) open = { id: last.at, at: last.at, during: last.c, info };
      open.ms = gone;
      put(open);
    }, 500);
  }
  let w = null;
  function start() {
    if (w || !root.Worker || !root.Blob || !root.URL || !root.indexedDB) return;
    try {
      const url = root.URL.createObjectURL(new root.Blob(['(' + workerMain.toString() + ')();'], { type: 'text/javascript' }));
      w = new root.Worker(url);
      w.onerror = () => { w = null; };
      const doc = root.document;
      if (doc) doc.addEventListener('visibilitychange', () => { if (w) w.postMessage({ seen: doc.visibilityState !== 'hidden' }); });
    } catch (e) { w = null; }
  }
  const crumb = (c) => { if (w) w.postMessage({ c }); };
  const say = (info) => { if (w) w.postMessage({ info }); };
  const quiet = (on) => { if (w) w.postMessage({ seen: !on }); };
  // the stalls written down so far, the latest last
  const last = () => new Promise((res) => {
    try {
      const rq = root.indexedDB.open('onsight', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('snap');
      rq.onsuccess = () => { try { const d = rq.result, g = d.transaction('snap').objectStore('snap').get('stalls'); g.onsuccess = () => { res(g.result || []); d.close(); }; g.onerror = () => res([]); } catch (e) { res([]); } };
      rq.onerror = () => res([]);
    } catch (e) { res([]); }
  });
  const line = (s) => 'stopped ' + (s.ms / 1000).toFixed(1) + ' s during "' + s.during + '"' + (s.info ? ' | ' + s.info : '');
  PA.Stall = { start, crumb, say, quiet, last, line };
})(typeof globalThis !== 'undefined' ? globalThis : this);
