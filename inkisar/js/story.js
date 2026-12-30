/* Inkisar: the story. One number, c, says where we are; every scene is a function of c, of time and of the visitor's hand.
   0 water, 1 glass, 2 the breaking, 3 the lab, 4 rain, 5 your own pane, 6 the eye. */
(function () {
  'use strict';
  const INK = window.INK, M = INK.M, sm = M.smooth, mix = M.mix, sat = M.sat, rad = Math.PI / 180;

  // from, to, 0 dissolve or 1 through white
  const CUT = [[0.965, 1.02, 0], [2.955, 3.04, 0], [3.95, 4.05, 0], [4.94, 5.06, 1], [5.94, 6.06, 1]];
  const NOON = { sunC: [3.3, 2.9, 2.35], skyC: [0.44, 0.53, 0.70] }, LATE = { sunC: [3.5, 2.75, 1.95], skyC: [0.46, 0.52, 0.70] };
  const END = 10.8; // seconds from the blow to the empty room

  INK.Story = class {
    constructor(q) {
      this.q = q; this.post = new INK.Post(q); this.pool = new INK.Pool(q); this.room = new INK.Room(q); this.sh = new INK.Shatter(q); this.lab = new INK.Lab(q); this.rain = new INK.Rain(q);
      const n = (this.n = q.tier > 1 ? 512 : 256); this.title = new INK.Glass(n); this.bird = new INK.Glass(n); this.mine = new INK.Glass(256); this.eye = new INK.Eye(q.tier > 1 ? 256 : 128);
      this.time = 0; this.still = false; this.awake = false; this.lid = 0; this.light = 1; this.birdK = 0;
      this.hand = { x: 0, y: 0, on: false, down: false, vx: 0, vy: 0, px: 0, py: 0, idle: 9 }; // -1..1, y up; px, py follow slowly
      this.w = { age: 0, t: 0, last: null, stir: 0 };
      this.br = { T: 0, hit: null, speed: 0, from: 2.16, was: 0 };
      this.sw = { x: 0, v: 0, a: 0, w: 0, y: 0 };
      this.lb = { tilt: -0.42, ray: 0.861, ghost: 0, told: false, push: 0, bell: 0 };
      this.rn = { hold: false, stop: 0 };
      this.gaze = { x: 0, y: 0, t: 0 };
    }
    bake() { this.pool.bake(); this.room.bake(); this.rain.bake(); this.pool.plaster = this.room.plaster; this.sh.strike([0.08, 0.1], 11); this.br.hit = [0.08, 0.1]; }

    /* ------------------------------------------------ the shape of the screen */
    size(w, h) {
      const asp = (this.asp = w / h), wide = (this.wide = asp >= 1.3), post = this.post; post.resize(w, h); this.lab.resize(w, h); this.W = w; this.H = h;
      const f0 = 33, tn = (f) => Math.tan((f * rad) / 2), B = (this.box = wide ? { x: asp < 1.5 ? -0.32 : -0.27, y: 0, w: asp < 1.5 ? 0.52 : 0.60, h: 0.84 } : { x: 0, y: 0.25, w: 0.92, h: 0.62 }), near = Math.max(0.5 / (tn(f0) * B.h), 0.5 / (tn(f0) * asp * B.w));
      const S = [-this.pool.shift[0], -this.pool.shift[1]], sh = [B.x, B.y], P = INK.Path;
      // the pool: from the edge of the water to straight above it
      const tall = asp < 0.85, fp = wide ? 33 : 38, L = Math.max(wide ? 1.79 : 1.6, 0.936 / (2 * tn(fp) * asp)), dir = M.norm(tall ? [0, -0.36, 0.93] : [0, -0.76, 1.62]), at = [0, wide ? -0.02 : tall ? -0.06 : -0.04, 0], up = (k) => [at[0] + dir[0] * L * k, at[1] + dir[1] * L * k, dir[2] * L * k];
      this.pPool = new P([
        { c: -1, pos: up(1), at, fov: fp, sh: [0, tall ? 0.10 : 0] }, { c: 0.60, pos: up(1), at, fov: fp, sh: [0, tall ? 0.10 : 0] }, { c: 0.72, pos: up(1.03), at, fov: fp, sh: [0, tall ? 0.10 : 0] },
        { c: 0.93, pos: [S[0], S[1], near], at: [S[0], S[1], 0], fov: f0, sh }, { c: 1.1, pos: [S[0], S[1], near], at: [S[0], S[1], 0], fov: f0, sh },
      ]);
      /* The words tell the scene where they stand (left, top, right, -1..1, y up): the shade of a wall lies under them, and the eye takes the room above */
      const words = this.words || {}, wp = words.pool || (wide ? [0.45, -0.42, 0.9] : [-0.9, -0.44, 0.9]), we = words.eye || [-0.5, -0.5, 0.5], k2 = 2 * tn(fp), zone = (0.86 - we[1]) / 2, S2 = Math.max(0.38 / (0.66 * zone), 0.66 / (0.80 * asp)) / k2;
      this.pEye = { pos: [dir[0] * S2, 0.01 + dir[1] * S2, dir[2] * S2], at: [0, 0.01, 0], fov: fp, sh: [0, (0.86 + we[1]) / 2 + 0.02] };
      const under = (p, n, r, m) => { // where the sun enters the water that lights the tile seen behind the words
        const cam = INK.camera(p.pos, p.at, p.fov, w, h, p.sh), D = this.pool.depth, s = this.pool.shift;
        return Math.min(...[r[0], r[2]].map((x) => { const q = INK.hitZ(cam, x, r[1], 0) || [0, -2], v = INK.rayAt(cam, x, r[1]), a = v[0] / 1.333, b = v[1] / 1.333, k = D / Math.sqrt(1 - a * a - b * b); return (q[0] + a * k - s[0]) * n[0] + (q[1] + b * k - s[1]) * n[1]; })) - m;
      };
      const np = wide ? [0.42, -0.907] : tall ? [0.16, -0.987] : [0.30, -0.954]; this.shadeP = [...np, under(this.pPool.at(0), np, wp, 0.042), 0.05]; this.shadeE = [0, -1, under(this.pEye, [0, -1], we, 0.03), 0.05];
      this.pool.cover([-1, 0.72, 0.76, 0.80, 0.84, 0.88, 0.93].map((c) => { const p = this.pPool.at(c); return INK.camera(p.pos, p.at, p.fov, w, h, p.sh); }));
      // the rain: on a tall screen the shore stands above the words
      const wr = words.rain; this.dip = wide ? 13 * rad : M.clamp(-Math.atan(((wr ? wr[1] : -1) + 0.17) * tn(76)), 6 * rad, 17 * rad);
      // the room
      const nar = wide ? Math.max(0, 1.72 - asp) * 0.42 : 0, A = (this.at0 = [-0.1, -0.12]), l = this.room.lean, d0 = 0.035, c0 = [A[0] + l[0] * d0, A[1] + l[1] * d0, d0], z = [0, 0];
      this.pRoom = new P(wide ? [
        { c: 0.9, d: d0, rays: 0, pos: [c0[0], c0[1], d0 + near], at: c0, fov: f0, sh, ex: 0.42 }, { c: 1.24, d: d0, rays: 0, pos: [c0[0], c0[1], d0 + near], at: c0, fov: f0, sh, ex: 0.42 },
        { c: 1.56, d: 1.8, rays: 0.15, pos: [-0.50, 0.12, 4.30], at: [0.62, 0.06, 0], fov: 36, sh: [-0.22, 0], ex: 0.42 }, { c: 1.76, d: 1.8, rays: 0.25, pos: [-0.38, 0.14, 4.18], at: [0.60, 0.06, 0], fov: 36, sh: [-0.22, 0], ex: 0.42 },
        { c: 1.88, d: 1.8, rays: 1, pos: [3.05, 0.50, 2.60], at: [-0.05, 0.10, 0.72], fov: 38, sh: [nar, 0], ex: 0.28 }, { c: 1.97, d: 1.8, rays: 1, pos: [2.95, 0.52, 2.72], at: [-0.05, 0.10, 0.70], fov: 38, sh: [nar, 0], ex: 0.28 },
        { c: 2.08, d: 1.8, rays: 1, pos: [1.75, 0.42, 3.45], at: [-0.45, 0.12, 0.30], fov: 41, sh: z, ex: 0.30 }, { c: 3.2, d: 1.8, rays: 1, pos: [1.75, 0.42, 3.45], at: [-0.45, 0.12, 0.30], fov: 41, sh: z, ex: 0.30 },
      ] : [
        { c: 0.9, d: d0, rays: 0, pos: [c0[0], c0[1], d0 + near], at: c0, fov: f0, sh, ex: 0.42 }, { c: 1.24, d: d0, rays: 0, pos: [c0[0], c0[1], d0 + near], at: c0, fov: f0, sh, ex: 0.42 },
        { c: 1.56, d: 1.8, rays: 0.15, pos: [-0.42, 0.10, 5.2], at: [0.06, 0.0, 0], fov: 44, sh: [0, 0.18], ex: 0.42 }, { c: 1.76, d: 1.8, rays: 0.25, pos: [-0.38, 0.10, 5.1], at: [0.06, 0.0, 0], fov: 44, sh: [0, 0.18], ex: 0.42 },
        { c: 1.88, d: 1.8, rays: 1, pos: [3.55, 0.70, 2.85], at: [0.26, 0.08, 0.86], fov: 62, sh: [0, 0.18], ex: 0.29 }, { c: 1.97, d: 1.8, rays: 1, pos: [3.45, 0.73, 2.97], at: [0.26, 0.08, 0.86], fov: 62, sh: [0, 0.18], ex: 0.29 },
        { c: 2.08, d: 1.8, rays: 1, pos: [1.98, 0.54, 4.45], at: [0.40, 0.15, 0.90], fov: 56, sh: [0, 0.12], ex: 0.30 }, { c: 3.2, d: 1.8, rays: 1, pos: [1.98, 0.54, 4.45], at: [0.40, 0.15, 0.90], fov: 56, sh: [0, 0.12], ex: 0.30 },
      ]);
    }
    /* a slow handheld drift, and a little parallax from the hand */
    sway(k) { if (this.still) return [0, 0]; const t = this.time, h = this.hand; return [(Math.sin(t * 0.21) * 0.5 + Math.sin(t * 0.13 + 2) * 0.5 + h.px * 1.2) * k, (Math.sin(t * 0.17 + 1) * 0.4 + h.py * 0.7) * k]; }
    cameraOf(p, k) { const s = this.sway(k); return (this.cam = INK.camera([p.pos[0] + s[0], p.pos[1] + s[1], p.pos[2]], p.at, p.fov, this.W, this.H, p.sh)); }

    /* ---------------------------------------------------------------- water */
    stepPool(dt, c) {
      const w = this.w, P = this.pool, h = this.hand, rate = c < 3 ? 1 - sm(0.665, 0.70, c) : 1; w.rate = rate;
      if (this.awake) w.age += dt * Math.max(rate, 0.0); w.t = M.smoother(0.5, 6.4, w.age); w.stir *= Math.exp(-dt * 0.7);
      const p = h.on && rate > 0.4 && this.cam ? INK.hitZ(this.cam, h.x, h.y, 0) : null;
      if (p && h.tap) { P.touch(p[0], p[1], p[0], p[1], -0.22, 0.046); w.stir = Math.min(1, w.stir + 0.35); w.drop = p; }
      if (p && w.last) {
        const dx = p[0] - w.last[0], dy = p[1] - w.last[1], d = Math.hypot(dx, dy), k = h.down ? 1 : 0.40;
        if (d > 0.003 && d < 0.7) { P.touch(w.last[0], w.last[1], p[0], p[1], -0.062 * k * Math.min(1, d * 16), 0.031); P.push(p[0], p[1], M.clamp(dx / dt, -1, 1), M.clamp(dy / dt, -1, 1), 0.13); w.stir = Math.min(1, w.stir + d * k * 1.2); }
      }
      if (!p || !w.last || Math.hypot(p[0] - w.last[0], p[1] - w.last[1]) > 0.003) w.last = p;
      P.step(dt, rate);
    }
    drawPool(c, dst) {
      const p = this.pPool.at(c), cam = this.cameraOf(p, 0.012 * (1 - sm(0.70, 0.80, c))), out = sm(0.725, 0.845, c), w = this.w;
      this.pool.render(cam, this.title, { target: dst, t: w.t * (1 - 0.985 * sm(0.835, 0.90, c)), amp: mix(1.55, 1, sm(0, 6, w.age)), calm: 1, wall: this.wall(sm(3.8, 5.6, w.age) * (1 - sm(0.90, 0.955, c))), glint: 1 - sm(0.80, 0.85, c), petals: 1 - sm(0.80, 0.92, c), keep: out > 0 ? [mix(1.5, -0.35, out), 0.02, sm(0.80, 0.86, c), sm(0.875, 0.95, c)] : null });
      return INK.grade({ exposure: mix(1, 0.60, sm(0.88, 0.96, c)) });
    }
    // the shade of a wall across one corner, where the words stand
    wall(k) { const s = this.shadeP; return [s[0], s[1], s[2] + 1.2 * (1 - k), s[3]]; }

    /* ---------------------------------------------------------------- glass */
    base() { return Object.assign({ at: this.at0.slice(), d: 1.8, focus: 1.8, ang: 0, win: [0.05, 0.10, 1.12, 1.42], open: 1, amb: 1, dim: 1, rays: 1, motes: 1, pane: 1, x0: -2.05, y0: -1.55, time: this.time }, NOON); }
    stepRoom(dt, c) {
      const b = this.br, h = this.hand, S = this.sw, up = c < b.was - 1e-5 ? -1 : c > b.was + 1e-5 ? 1 : 0; b.was = c;
      // the hand pushes the pane; two threads bring it back
      const p = h.on && this.cam && c > 1.5 && b.T <= 0 ? INK.hitZ(this.cam, h.x, h.y, 1.8) : null, C = [this.at0[0] + this.room.lean[0] * 1.8 + S.x, this.at0[1] + this.room.lean[1] * 1.8];
      if (p && S.p) { const x = p[0] - C[0], y = p[1] - C[1], vx = M.clamp((p[0] - S.p[0]) / dt, -4, 4); if (Math.abs(x) < 0.55 && Math.abs(y) < 0.55 && !this.still) { S.v += vx * dt * 0.55; S.w += -vx * y * dt * 0.42; S.y = Math.min(1, S.y + Math.abs(vx) * dt * 0.5); } } S.p = p;
      S.v += (-S.x * 4.6 - S.v * 0.55) * dt; S.x += S.v * dt; S.w += (-S.a * 9.5 - S.w * 0.7) * dt; S.a += S.w * dt; S.y *= Math.exp(-dt * 0.8);
      this.birdK += ((this.bird.ok ? 1 : 0) - this.birdK) * M.damp(1.6, dt);
      /* The blow. It comes by itself a little way into the chapter, or earlier from a finger. Afterwards time is free to run,
         but never falls behind the scroll; scrolling back winds it up again. */
      if (b.T <= 0 && c >= 2.16 && c < 2.97) this.strike(null, c);
      if (b.T > 0) {
        const low = c >= 2.95 ? END : END * sat((c - 2.28) / 0.60), high = up < 0 || c < b.from - 0.03 ? END * sm(b.from - 0.02, 2.80, c) : END, T = b.T;
        if (c < b.from - 0.03) b.T = Math.max(0, b.T - dt * 4.2); else if (up < 0 && T > high) b.T = Math.max(high, T - dt * 5); else b.T = Math.min(END, Math.max(T + dt, Math.min(low, T + dt * 6)));
        b.speed = (b.T - T) / dt;
      } else b.speed = 0;
    }
    /* arriving somewhere without having walked there */
    land(c) { const b = this.br; b.T = c > 2.9 ? END : 0; b.was = c; this.w.last = null; }
    strike(hit, c) { const b = this.br; if (b.T > 0) return; b.from = Math.min(2.16, c); b.T = 1e-3; if (hit) { b.hit = hit; this.sh.strike(hit, 5 + ((Math.random() * 1000) | 0)); } b.blow = (b.blow || 0) + 1; }
    paneAt(nx, ny) { if (!this.cam) return null; const d = this.br.d || 1.8, p = INK.hitZ(this.cam, nx, ny, d); if (!p) return null; const x = p[0] - (this.at0[0] + this.room.lean[0] * d + this.sw.x), y = p[1] - (this.at0[1] + this.room.lean[1] * d); return Math.abs(x) < 0.5 && Math.abs(y) < 0.5 ? [M.clamp(x, -0.40, 0.40), M.clamp(y, -0.40, 0.40)] : null; }
    drawRoom(c, dst) {
      const p = this.pRoom.at(c), s = this.base(), b = this.br, T = b.T, S = this.sw, hush = 1 - sm(0, 0.5, T); s.d = b.d = p.d; s.rays = p.rays; s.motes = sm(1.5, 1.8, c); s.win[0] = mix(0.62, 0.05, sm(1.24, 1.56, c)); s.at[0] += S.x * hush; s.ang = S.a * hush; this.bird.k = 1 - this.birdK;
      let ex = p.ex, q = p;
      if (T > 0) {
        const sh = this.sh, k = sm(0, 2.6, T), m = (a, e) => a.map((v, i) => mix(v, e[i], k)); sh.T = T; s.fly = sh; sh.pose(T, s, this.room.lean); s.dim = sh.dim; s.amb = mix(0.55 + 0.45 * Math.min(1, sh.dim), 0.035, sm(8.5, 10.4, T)); s.rays *= 1 - sm(8.6, 9.8, T); s.motes *= 1 - sm(5, 8, T);
        const w = this.wide; q = { pos: m(p.pos, w ? [1.75 - 0.06 * T, 0.42 + 0.01 * T, 3.45] : [1.98 - 0.11 * T, 0.54 - 0.006 * T, 4.45 + 0.02 * T]), at: m(p.at, w ? [-0.45 - 0.01575 * T * T, 0.12 + 0.045 * T, 0.3 + 0.06 * T] : [0.0 - 0.0165 * T * T, 0.16 + 0.05 * T, 0.4 + 0.05 * T]), fov: mix(p.fov, w ? 41 : 56, k), sh: m(p.sh, w ? [0, 0] : [0, 0.12]) }; ex = mix(p.ex, 0.30 + 0.016 * T, k);
      }
      const cam = this.cameraOf(q, 0.035 * sm(1.3, 1.6, c)); this.room.render(cam, this.bird, s, this.post, dst);
      return INK.grade({ exposure: ex });
    }

    /* ------------------------------------------------------------------ lab */
    stepLab(dt, c) {
      const L = this.lb, h = this.hand, v = this.view, B = c > 3.42 && c < 3.72, w = h.on && v ? [v[0] + h.x / v[2], v[1] + h.y / v[3]] : null; let hand = null;
      // one ray: the hand carries the lamp
      if (c < 3.42) { let a = -0.42 + 0.10 * Math.sin(this.time * 0.5); if (w && h.used) { const x = w[0] - 0.3, y = Math.max(0.10, w[1]); a = Math.atan2(x, y); } else if (w && !this.touch) a = Math.atan2(w[0] - 0.3, Math.max(0.10, w[1])); const g = a < 0 ? -1 : 1; a = g * M.clamp(Math.abs(a), 12 * rad, 39.5 * rad); L.tilt += (a - L.tilt) * M.damp(6, dt); }
      // many rays: the hand presses the surface; before that, a ghost shows how
      if (B) {
        L.ghost += dt; const press = w && (this.touch ? h.down : true) && Math.abs(w[1]) < 0.62;
        if (press) { hand = [w[0], w[1], 8]; L.told = true; L.ghost = 0; }
        else if (!L.told && L.ghost > 1.2) { const u = (L.ghost - 1.2) * 0.55; hand = [0.55 * Math.sin(u) * (this.wide ? 1 : 0.6), -0.24 * sat(u) * (0.7 + 0.3 * Math.cos(u * 1.7)), 5]; }
        else if (L.ghost > 7) L.told = false;
      } else { L.ghost = 0; L.told = false; }
      L.push += ((hand ? 1 : 0) - L.push) * M.damp(5, dt); L.handX = hand ? hand[0] : 0;
      if (c > 3.70) { let b = 0.861 + 0.10 * Math.sin(this.time * 0.6) - 0.06; if (w && (h.used || !this.touch)) { const s = this.sunIn(), D = this.drop(c), x = (w[0] - D[0]) / D[2], y = (w[1] - D[1]) / D[2]; b = x * s[1] - y * s[0]; } L.ray += (M.clamp(b, 0.10, 0.985) - L.ray) * M.damp(7, dt); }
      this.lab.step(dt, sm(3.40, 3.50, c), hand);
    }
    sunIn() { return [-Math.cos(20 * rad), -Math.sin(20 * rad)]; }
    drop(c) { const f = 1 - sm(3.70, 3.765, c); return [this.wide ? -0.30 : -0.05, 0.10 + 2.6 * f * f, 0.42]; }
    labState(c) {
      const a = this.asp, w = this.wide, L = this.lb, A = 1 - sm(3.38, 3.45, c), C = sm(3.70, 3.735, c), B = sm(3.39, 3.47, c) * (1 - sm(3.66, 3.72, c)), out = sm(3.915, 4.05, c), far = Math.pow(16, out * out);
      const hh = (w ? 1 : mix(0.62, 0.66, C) / a) * far, vA = w ? [0.3 + 0.27 * a, -0.02] : [0.3, -0.27 * hh], vB = w ? [0, -0.10] : [0, -0.24 * hh], vC = w ? [-0.10, -0.20] : [0.11, -0.20 * hh], k = sm(3.38, 3.46, c), z = sm(3.67, 3.72, c);
      const cx = mix(mix(vA[0], vB[0], k), vC[0], z), cy = mix(mix(vA[1], vB[1], k), vC[1], z), D = this.drop(c), fx = mix(cx, D[0], out), fy = mix(cy, D[1], out);
      return { view: (this.view = [fx, fy, 1 / (hh * a), 1 / hh]), half: 1.12 * hh * a, beam: [0.3, mix(0.010, 0.030, B)], tilt: L.tilt * A, disp: C > 0 ? 0.013 : mix(0.03, 0.05, B), one: A, field: B, glass: 1 - z, wall: mix(mix(-3.2, -0.86, k), -9, z), wallK: B, dropK: C, drop: D, sun: this.sunIn(), ray: L.ray, rayK: sm(3.76, 3.80, c) * (1 - sm(3.92, 3.96, c)), foot: 0.26, arm: w ? 0.7 : 0.46, figA: sm(3.055, 3.10, c) * (1 - sm(3.36, 3.385, c)), figC: sm(3.79, 3.82, c) * (1 - sm(3.905, 3.925, c)) };
    }
    drawLab(c, dst) { const s = (this.labS = this.labState(c)); this.lab.render(s, this.post, dst); return INK.grade({ exposure: 1, bloom: 0.16, vignette: 0.20 }); }

    /* ----------------------------------------------------------------- rain */
    stepRain(dt, c) { const h = this.hand, r = this.rn, stop = r.hold || (c > 4.47 && c < 4.80); r.stop += ((stop ? 1 : 0) - r.stop) * M.damp(4, dt); this.rain.step(dt, stop, h.px * (this.wide ? 17 : 9), -15 + h.py * 5); }
    drawRain(c, dst) {
      const w = this.wide, p = this.dip + 2.5 * (c - 4) * rad, far = 1 - sm(3.97, 4.12, c), cam = this.cameraOf({ pos: [0, 1.5, 0], at: [0, 1.5 + Math.sin(p), -Math.cos(p)], fov: (w ? 62 : 76) * (1 - 0.35 * far), sh: [0, 0] }, 0);
      this.rain.render(cam, { bow: sm(4.02, 4.16, c), drops: 1, wet: 1, house: w ? [0.16, 0.012] : [0.10, 0.012] }, dst); return INK.grade({ exposure: 1.7, sat: 1.06, bloom: 0.12 });
    }

    /* ----------------------------------------------------------- your own pane */
    mineState() { return Object.assign(this.base(), LATE, { at: [0, 0], d: 1.2, focus: 1.2, rays: 0.3, motes: 0.7, bare: !this.wide, clear: 0.86, win: this.wide ? [0, 0, 0.70, 0.80] : [0, 0.05, 1.12, 1.42], x0: -2.3 }); }
    /* wide: the picture on the left and the pane beside it, so that the pane can hold the page's tools. tall: the picture alone, the tools below */
    minePose() {
      const f = 16, t = Math.tan((f * rad) / 2), a = this.asp, d = 1.2;
      if (this.wide) {
        const H = Math.max(1.78, 2.74 / a), Z = Math.max(H / (2 * t), 3.0), k = Z / (Z - d), g = 0.60, l = this.room.lean, px = l[0] * d, py = l[1] * d, cx = (g - (px - 0.5) * k) / (1 - k), cy = (-py * k) / (1 - k), mid = (-0.5 + g + k) / 2, low = 0.02;
        return { pos: [cx, cy, Z], at: [cx, cy, 0], fov: 2 * Math.atan(H / 2 / Z) / rad, sh: [(cx - mid) / ((H * a) / 2), cy / (H / 2) - low] };
      }
      const b = this.mineBox || { x: 0.5, y: 0.30, s: 0.92 * a }, Z = 5.6, H = 1 / b.s; // centre and side of the picture, as fractions of the screen
      return { pos: [-2.0, 0.2, Z], at: [-2.0, 0.2, 0], fov: 2 * Math.atan(H / 2 / Z) / rad, sh: [b.x * 2 - 1 - 2.0 / ((H * a) / 2), 1 - 2 * b.y + 0.2 / (H / 2)] };
    }
    /* where a square of side 1 stands on the page: [left, top, side] in pixels. The picture on the wall, or the pane in front of it */
    square(what) {
      const p = this.minePose(), cam = INK.camera(p.pos, p.at, p.fov, this.W, this.H, p.sh), l = this.room.lean, d = what === 'pane' ? 1.2 : 0, x = l[0] * d, y = l[1] * d, a = M.xform(cam.vp, [x - 0.5, y + 0.5, d]), b = M.xform(cam.vp, [x + 0.5, y - 0.5, d]);
      return [(a[0] * 0.5 + 0.5) * this.cssW, (0.5 - a[1] * 0.5) * this.cssH, (b[0] - a[0]) * 0.5 * this.cssW];
    }
    drawMine(c, dst) {
      const p = this.minePose(), cam = INK.camera(p.pos, p.at, p.fov, this.W, this.H, p.sh); this.cam = cam; this.room.render(cam, this.mine, this.mineState(), this.post, dst);
      return INK.grade({ exposure: 0.42 });
    }

    /* ------------------------------------------------------------------ eye */
    stepEye(dt, c) {
      const h = this.hand, g = this.gaze; g.t -= dt; if (h.idle < 4 && h.on) { g.x = h.x * 1.25; g.y = (h.y + 0.05) * 1.25; } else if (g.t < 0) { g.t = 1.2 + 2.2 * Math.random(); g.x = (Math.random() - 0.5) * 1.5; g.y = (Math.random() - 0.5) * 1.1; }
      this.eye.step(dt, g.x, g.y);
    }
    drawEye(c, dst) { const cam = this.cameraOf(this.pEye, 0.012); this.pool.render(cam, this.eye.glass, { target: dst, t: this.eye.half ? 1 : 0, amp: 1, calm: 1, wall: this.shadeE }); return INK.grade({ exposure: 1 }); }

    /* ---------------------------------------------------------------- moments */
    where(c) { for (let i = 0; i < CUT.length; i++) { if (c < CUT[i][0]) return [i, i, 0, 0]; if (c < CUT[i][1]) return [i, i + 1, (c - CUT[i][0]) / (CUT[i][1] - CUT[i][0]), CUT[i][2]]; } return [5, 5, 0, 0]; }
    step(dt, c) {
      this.time += dt; const w = this.where(c), has = (i) => w[0] === i || w[1] === i, h = this.hand; h.px += (h.x - h.px) * M.damp(2.6, dt); h.py += (h.y - h.py) * M.damp(2.6, dt); h.idle += dt;
      if (has(0) || has(5)) this.stepPool(dt, c); else this.w.last = null;
      if (has(1)) this.stepRoom(dt, c); else if (c < 1) { this.br.T = 0; this.br.was = c; } else { this.br.T = c > 2.9 ? END : this.br.T; this.br.was = c; }
      if (has(2)) this.stepLab(dt, c); if (has(3)) this.stepRain(dt, c); if (has(4) && this.follow) this.follow.step(dt); if (has(5)) this.stepEye(dt, c);
      h.tap = false; this.letGo(); return w;
    }
    letGo() { const h = this.hand; if (h.off) { h.down = h.used = false; if (h.off > 1) h.on = false; h.off = 0; } }
    draw(c, w, target) {
      const D = [this.drawPool, this.drawRoom, this.drawLab, this.drawRain, this.drawMine, this.drawEye], P = this.post, shut = this.lid < 0.002; let g, src = P.a;
      if (shut) g = INK.grade({}); // behind closed lids there is nothing to draw
      else if (w[0] === w[1]) g = D[w[0]].call(this, c, P.a);
      else if (w[3] && !this.still) { const t = w[2], i = t < 0.5 ? 0 : 1; g = D[w[i]].call(this, c, P.a); g.white = 1 - Math.abs(t * 2 - 1); }
      else { const t = sm(0, 1, w[2]), a = D[w[0]].call(this, c, P.a), b = D[w[1]].call(this, c, P.b); P.mix(P.a, P.b, t, P.c, a.exposure, b.exposure); a.exposure = b.exposure = 1; g = INK.mixGrade(a, b, t); src = P.c; }
      const h = this.hand; g.exposure *= this.light; g.lid = this.lid; g.glow = this.glow == null ? 1 : this.glow; g.sun = [0.08 + 0.30 * h.px, 0.42 + 0.22 * h.py]; g.fade = this.fade == null ? 1 : this.fade; if (this.wash) g.white = Math.max(g.white || 0, this.wash);
      P.final(src, g, this.time, target || null);
    }
  };
  INK.Story.END = END; INK.Story.CUT = CUT;
})();
