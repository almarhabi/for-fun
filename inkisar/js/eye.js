/* Inkisar: an eye made of light. It is a picture put together anew for every direction of the gaze, and the shape of the water
   is worked out anew to match, by a solver that never stops: each time it starts from the shape it has and takes a few steps on. */
(function () {
  'use strict';
  const INK = window.INK, M = INK.M, OPEN = [1, 0.72, 0.42, 0.18, 0];

  INK.Eye = class {
    constructor(n) { this.n = n; this.glass = new INK.Glass(n); this.glass.loose = true; this.g = [0, 0]; this.shut = 0; this.next = 2.5; this.busy = false; this.half = false; this.last = ''; this.calm = 0; }
    /* layers: 5 lids, 5 openings, the iris, each m x m */
    prepare(layers, m, maker) {
      const n = this.n; this.L = []; this.maker = maker;
      for (let i = 0; i < 11; i++) { let p = layers.subarray(i * m * m, (i + 1) * m * m); for (let k = m; k > n; k >>= 1) p = INK.solver.half(p, k, k); this.L.push(p); }
    }
    /* the strokes for a gaze (-1..1, y up) and a lid (0 open, 1 closed) */
    strokes(gx, gy, shut) {
      const n = this.n, o = new Float32Array(n * n), L = this.L, c = 1 - shut; let i = 0; while (i < 3 && OPEN[i + 1] > c) i++; const f = M.sat((OPEN[i] - c) / (OPEN[i] - OPEN[i + 1]));
      const A = L[i], B = L[i + 1], P = L[5 + i], Q = L[6 + i], I = L[10], cx = (0.012 + gx * 0.105) * n, cy = (0.008 + gy * 0.052) * n, h = n / 2, R = 0.166 * n, x0 = 0.512 * n - 0.5, y0 = 0.488 * n - 0.5;
      const gl = [[-0.052, 0.054, 0.030, 0.034], [0.044, -0.046, 0.013, 0.010]]; // the sky and a window, reflected in the cornea; they move less than the eye does
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const q = y * n + x, m = P[q] + (Q[q] - P[q]) * f; let s = A[q] + (B[q] - A[q]) * f;
        if (m > 0.003) {
          const dx = x + 0.5 - h - cx, dy = y + 0.5 - h - cy, r = Math.hypot(dx, dy); let e = 0.035;
          if (r < R) { const u = M.clamp(dx + h - 0.5, 0, n - 1.001), v = M.clamp(dy + h - 0.5, 0, n - 1.001), a = u | 0, b = v | 0, p = u - a, w = v - b, k = b * n + a; e = (I[k] * (1 - p) + I[k + 1] * p) * (1 - w) + (I[k + n] * (1 - p) + I[k + n + 1] * p) * w; }
          for (const z of gl) { const a = (dx / n - z[0] * (1 - 0.25 * Math.abs(gx))) / z[2], b = (dy / n - z[1]) / z[3], d = a * a + b * b; if (d < 1.4) e = Math.max(e, 1 - M.smooth(0.75, 1.1, d)); }
          s = Math.max(s, e * m);
        }
        o[q] = s;
      }
      return o;
    }
    picture(gx, gy, shut) { return INK.pictures.cast(this.strokes(gx, gy, shut), this.n, { floor: 0.055, reach: 0.085, edge: 0.05 }); }
    /* x, y: where to look; the solver is asked again as soon as it has answered */
    step(dt, x, y) {
      if (!this.L) return; const g = this.g, k = M.damp(11, dt), n = this.n; g[0] += (M.clamp(x, -1, 1) - g[0]) * k; g[1] += (M.clamp(y, -1, 1) - g[1]) * k;
      this.next -= dt; if (this.next < -0.42) this.next = 2.4 + 4.2 * Math.random(); const t = -this.next / 0.42, f = this.next < 0 ? (t < 0.36 ? M.smooth(0, 0.36, t) : 1 - M.smooth(0.48, 1, t)) : 0; this.shut = f;
      if (this.busy) return; const key = [g[0].toFixed(3), g[1].toFixed(3), f.toFixed(3)].join(); this.calm = key === this.last ? this.calm + 1 : 0; if (this.calm > 6) return; // it has settled
      this.last = key; this.busy = true; const p = this.picture(g[0], g[1], f);
      this.maker.ask({ live: 'eye', p, w: n, h: n, plan: this.half ? null : n > 128 ? [40, 40, 50] : [40, 50], steps: this.steps || 10 }).then((d) => { this.busy = false; this.glass.put('a', d.moves, n); this.half = true; this.ms = d.ms; if (d.ms) this.steps = M.clamp(Math.round((10 * 24) / Math.max(6, d.ms) * ((this.steps || 10) / 10)), 4, 16); });
    }
  };
})();
