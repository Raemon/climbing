// snap.js — what was standing, kept on this machine (IndexedDB) to be shown at once the next time the page is opened:
// the rock round the start of the island the page will open on (or round where a climb was left), the far ground, and
// what the planner brought. Each is kept under the generator it was made by (VER), so a new build never shows an old
// island's rock on a new one's terrain. Everything here fails quietly: with nothing kept, the page starts as it does
// without.
(function (root) {
  'use strict';
  const PA = root.PA;
  let ver = null;
  const VER = () => ver || (ver = (PA.GEN ? PA.GEN.length + ':' + PA.hashStr(PA.GEN) : 'x') + ':' + (PA.GEN_VERSION || 0));
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((res) => {
    try {
      const rq = root.indexedDB.open('onsight', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('snap');
      rq.onsuccess = () => res(rq.result);
      rq.onerror = rq.onblocked = () => res(null);
    } catch (err) { res(null); }
  }));
  const get = (key) => db().then((d) => d && new Promise((res) => { try { const rq = d.transaction('snap').objectStore('snap').get(key); rq.onsuccess = () => res(rq.result || null); rq.onerror = () => res(null); } catch (err) { res(null); } }));
  const put = (key, v) => db().then((d) => d && new Promise((res) => { try { const tx = d.transaction('snap', 'readwrite'); tx.objectStore('snap').put(v, key); tx.oncomplete = () => res(true); tx.onerror = tx.onabort = () => res(false); } catch (err) { res(false); } }));
  // kind: 'open' (the island a fresh page opens on) or 'resume' (round where a climb was left). The head is what the
  // first frame wants (the nearest tiles, the far ground, the plan); the rest of the tiles come after it.
  // (near: how far out the tiles of the head reach, in metres: what a start has to have standing)
  function save(kind, meta, S, near) {
    const n = S.tiles.filter((t) => t.d <= near).length;
    const head = Object.assign({ ver: VER(), kind }, meta, { tiles: S.tiles.slice(0, n), rings: S.rings, plan: S.plan, tape: S.tape });
    return put(kind + ':rest', { ver: VER(), seed: meta.seed, tiles: S.tiles.slice(n) }).then(() => put(kind, head));
  }
  const load = (kind) => get(kind).then((h) => (h && h.ver === VER() ? h : null));
  const rest = (kind, seed) => get(kind + ':rest').then((r) => (r && r.ver === VER() && r.seed === seed ? r : null));
  const drop = (kind) => put(kind, null);
  PA.Snap = { save, load, rest, drop, ok: !!root.indexedDB };
})(typeof globalThis !== 'undefined' ? globalThis : this);
