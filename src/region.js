// region.js — the mountain as it is loaded: one shared world, the stretch you are in, the one you came from, and the
// ones ahead. Stretches are raised at the end of a way on before you can see it and taken away once well behind. Pure.
(function (root) {
  'use strict';
  const PA = root.PA;

  class Region {
    constructor(seed) {
      this.seed = seed >>> 0; this.world = new PA.World(); this.chunks = []; this.n = 0; this.current = null;
      this.log = []; // { raised | dropped: chunk }, for whoever draws the mountain
      this.world.killY = -80;
    }

    clears() { const out = []; for (const c of this.chunks) for (const v of c.clear) out.push(v); return out; }

    raise(id, gate, parent) {
      const key = parent ? parent.key + '/' + gate.road : id;
      const o = { world: this.world, clears: this.clears(), group0: ++this.n * 100000 };
      if (gate) Object.assign(o, { origin: { x: gate.next.x, y: gate.next.y, z: gate.next.z }, heading: gate.next.heading, stitched: true });
      let lvl;
      try { lvl = PA.genLevel(id, PA.hashInt(this.seed, PA.hashStr(key)), o); } catch (e) { return null; }
      Object.assign(lvl, { key, parent, gate, children: [], alive: true, dirty: false, n: this.n });
      if (gate) gate.child = lvl;
      if (parent) parent.children.push(lvl);
      for (const p of lvl.culled) if (p.owner && p.owner !== lvl) p.owner.dirty = true;
      this.chunks.push(lvl);
      this.log.push({ raised: lvl });
      this.updateKill();
      return lvl;
    }

    begin(id) { const c = this.raise(id, null, null); this.current = c; return c; }

    // the stretches worth keeping while standing in c
    keep(c) {
      const k = new Set([c]);
      for (const ch of c.children) k.add(ch);
      if (c.parent) { k.add(c.parent); for (const s of c.parent.children) k.add(s); }
      return k;
    }

    // every way on out of c that has nothing beyond it yet. Returns the stretches raised.
    raiseAhead(c) {
      const out = [];
      let ch;
      while ((ch = this.raiseNext(c)) !== undefined) if (ch) out.push(ch);
      return out;
    }
    // one way on out of c: the stretch raised beyond it (null if there was no room), or undefined when none is left to raise
    raiseNext(c) {
      for (const g of c.gates) {
        if (!g.dest || g.child || g.blocked) continue;
        let ch = this.raise(g.dest, g, c);
        if (!ch) {
          // no room: let go of whatever is out of sight and try once more
          this.dropAllBut(new Set([c, c.parent].filter(Boolean)));
          ch = this.raise(g.dest, g, c);
        }
        if (!ch) g.blocked = true;
        return ch;
      }
      return undefined;
    }
    pending(c) { return c.gates.some((g) => g.dest && !g.child && !g.blocked); }

    // the climber now stands in c. Returns { dropped, raised }. lazy: leave the raising to raiseNext.
    enter(c, lazy) {
      if (c === this.current) return { dropped: [], raised: [] };
      this.current = c;
      const dropped = this.dropAllBut(this.keep(c));
      const raised = lazy ? [] : this.raiseAhead(c);
      return { dropped, raised };
    }

    dropAllBut(keep) {
      const gone = this.chunks.filter((c) => !keep.has(c));
      if (!gone.length) return gone;
      const W = this.world, touched = [];
      for (const c of gone) {
        c.alive = false;
        this.log.push({ dropped: c });
        for (const b of c.boxes) if (!b.dead) touched.push(b);
        if (c.gate) c.gate.child = null;
        if (c.parent) c.parent.children = c.parent.children.filter((x) => x !== c);
        for (const ch of c.children) ch.parent = null;
      }
      W.removeBoxes(touched);
      W.refreshLedges(touched);
      W.compact();
      this.chunks = this.chunks.filter((c) => c.alive);
      for (const c of this.chunks) c.boxes = c.boxes.filter((b) => !b.dead);
      this.updateKill();
      return gone;
    }

    // the void starts well below the lowest stretch still standing (and at the water, where there is water)
    updateKill() {
      let y = Infinity;
      for (const c of this.chunks) y = Math.min(y, c.bounds.y0 - 42);
      if (this.waterY !== undefined) y = Math.max(y, this.waterY - 1.3);
      this.world.killY = isFinite(y) ? y : -80;
    }

    chunkAt(box) { return box && box.chunk && box.chunk.alive ? box.chunk : null; }
  }

  PA.Region = Region;
})(typeof globalThis !== 'undefined' ? globalThis : this);
