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
  // (what is written and what is let go of go one after the other, in the order asked: a drop asked for while a save
  // is half written lands after it)
  let chain = Promise.resolve();
  const seq = (f) => (chain = chain.then(f, f));
  function save(kind, meta, S, near) {
    const n = S.tiles.filter((t) => t.d <= near).length;
    const head = Object.assign({ ver: VER(), kind }, meta, { tiles: S.tiles.slice(0, n), rings: S.rings, plan: S.plan, tape: S.tape, known: S.known, far16: S.far16, whole: S.whole });
    const rest = { ver: VER(), seed: meta.seed, whole: S.whole, tiles: S.tiles.slice(n) };
    return seq(() => put(kind + ':rest', rest).then(() => put(kind, head)));
  }
  const load = (kind) => get(kind).then((h) => (h && h.ver === VER() ? h : null));
  const rest = (kind, seed) => get(kind + ':rest').then((r) => (r && r.ver === VER() && r.seed === seed ? r : null));
  const drop = (kind) => seq(() => put(kind, null));
  // The same as one file (the start the build bakes for a first visit, tools/bake.js): the object as JSON, its arrays
  // of numbers taken out and laid after it, each on a boundary of eight bytes. decode() makes them views of the file.
  const KINDS = { Float64Array, Float32Array, Uint8Array, Uint16Array, Int32Array, Uint32Array, Int16Array, Int8Array };
  function encode(obj) {
    const parts = []; let at = 0;
    const json = JSON.stringify(obj, (k, v) => {
      if (!ArrayBuffer.isView(v)) return v;
      const o = at; parts.push(v); at += Math.ceil(v.byteLength / 8) * 8;
      return { $a: v.constructor.name, o, n: v.length };
    });
    const head = new TextEncoder().encode(json), h8 = Math.ceil(head.length / 8) * 8, out = new Uint8Array(16 + h8 + at);
    new DataView(out.buffer).setUint32(0, head.length, true); new DataView(out.buffer).setUint32(4, h8, true);
    out.set(head, 16);
    let o = 16 + h8;
    for (const v of parts) { out.set(new Uint8Array(v.buffer, v.byteOffset, v.byteLength), o); o += Math.ceil(v.byteLength / 8) * 8; }
    return out;
  }
  function decode(buf) {
    const dv = new DataView(buf), n = dv.getUint32(0, true), base = 16 + dv.getUint32(4, true);
    return JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 16, n)), (k, v) => (v && v.$a && KINDS[v.$a] ? new KINDS[v.$a](buf, base + v.o, v.n) : v));
  }
  const saveVista = (key, data) => put(key, { ...data, ver: VER() });
  PA.Snap = { saveVista, save, load, rest, drop, encode, decode, ok: !!root.indexedDB };
})(typeof globalThis !== 'undefined' ? globalThis : this);
