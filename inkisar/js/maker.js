/* Inkisar: the bench where panes are ground. The solver runs in a worker, or here in small bites if there is none. */
(function () {
  'use strict';
  const INK = window.INK;

  INK.Maker = class {
    constructor(url) {
      this.jobs = new Map(); this.id = 0; this.w = null;
      try {
        this.w = new Worker(url);
        this.w.onmessage = (e) => { const d = e.data, j = this.jobs.get(d.id); if (!j) return; if (!d.last) { if (j.part) j.part(d); return; } this.jobs.delete(d.id); j.ok(d); };
        this.w.onerror = (e) => { if (e.preventDefault) e.preventDefault(); this.w = null; const all = [...this.jobs.values()]; this.jobs.clear(); all.forEach((j) => this.here(j)); };
      } catch (e) { this.w = null; }
    }
    /* q: {p, w, h, plan, show, stl}. Resolves with {moves, light, w, h, err} or {stl, tall} */
    ask(q, part) { return new Promise((ok) => { const j = { q, ok, part, id: ++this.id }; if (!this.w) { this.here(j); return; } this.jobs.set(j.id, j); this.w.postMessage(Object.assign({ id: j.id }, q)); }); }
    here(j) { setTimeout(() => INK.solver.answer(Object.assign({ id: j.id }, j.q), (d) => { if (d.last) j.ok(d); else if (j.part) j.part(d); }), 30); }
  };

  /* The visitor's own pane. A new word: the light travels there from wherever it is. A drawing: the solver never stops and the
     light follows the pen. */
  INK.Follow = class {
    constructor(glass, maker) { this.g = glass; this.m = maker; this.busy = false; this.next = null; this.moving = false; this.age = 0; this.sharp = 1; this.steps = 8; glass.crisp = 1; }
    /* p: the picture, n x n. o.live: follow the pen; o.sec: how long the light travels */
    want(p, o) { this.next = Object.assign({ p, sec: 1.5 }, o); if (!this.busy) this.go(); }
    async go() {
      const w = this.next, n = this.g.n; this.next = null; if (!w) return; this.busy = true; let d;
      if (w.live) d = await this.m.ask({ live: 'mine', p: w.p, w: n, h: n, plan: w.fresh ? [40, 60] : null, steps: this.steps });
      else d = await this.m.ask({ p: w.p, w: n, h: n, plan: n > 128 ? [40, 40, 60] : [40, 60] });
      this.busy = false; const g = this.g;
      if (w.live) { this.steps = INK.M.clamp(Math.round((this.steps * 22) / Math.max(8, d.ms)), 3, 14); g.way = false; g.k = 0; g.loose = true; g.put('a', d.moves, n); this.moving = false; if (!this.next && w.rest > 0) this.next = Object.assign({}, w, { fresh: false, rest: w.rest - 1 }); }
      else { g.loose = false; g.flowTo(d.moves, n, d.light, d.ln); this.age = 0; this.dur = w.sec; this.moving = true; if (this.start) this.start(w); }
      if (this.next) this.go();
    }
    finish() { if (this.moving) { this.g.settle(); this.moving = false; } this.sharp = this.g.loose ? 0 : 1; this.g.crisp = this.sharp; this.g.rev++; }
    step(dt) {
      const g = this.g; if (this.moving) { this.age += dt; const t = Math.min(1, this.age / this.dur); g.k = Math.min(0.9999, INK.M.smoother(0, 1, t)); if (t >= 1) { g.settle(); this.moving = false; this.sharp = 0; if (this.done) this.done(); } }
      else if (this.sharp < 1) { this.sharp = Math.min(1, this.sharp + dt * 3); g.crisp = this.sharp; g.rev++; }
      if (this.moving) g.crisp = 0;
    }
  };
})();
