/* Inkisar: an eye made of light. Nine panes are worked out in advance, one for each direction of the gaze, and one for the closed lid.
   Any blend of such panes is again a pane that loses no light, so the look between them is only arithmetic. */
(function () {
  'use strict';
  const INK = window.INK, M = INK.M;

  /* gx, gy: -1..1, y up. open: 1 open, 0 closed. returns coverage, rows from the bottom up */
  function draw(n, gx, gy, open) {
    const s = 2 * n, c = INK.pictures.canvas(s, s), x = c.getContext('2d', { willReadFrequently: true }), h = M.hash, L = -0.375, R = 0.375;
    x.scale(s, s); x.translate(0.5, 0.52); x.lineCap = 'round'; x.lineJoin = 'round'; x.fillStyle = x.strokeStyle = '#fff';
    const up = (t) => { const k = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.86)), 0.80); return [M.mix(L, R, t), 0.045 - 0.055 * t - (open ? 0.215 : -0.105) * k]; }, lo = (t) => { const k = Math.pow(Math.sin(Math.PI * Math.pow(t, 1.12)), 0.9); return [M.mix(L, R, t), 0.045 - 0.055 * t + 0.128 * k]; };
    const path = (f, a, b, m) => { x.moveTo(...f(a)); for (let i = 1; i <= m; i++) x.lineTo(...f(a + ((b - a) * i) / m)); };
    const taper = (f, a, b, w) => { const m = 90, A = [], B = []; for (let i = 0; i <= m; i++) { const t = a + ((b - a) * i) / m, p = f(t), q = f(Math.min(1.2, t + 0.004)), d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, k = w(t) / 2, nx = -(q[1] - p[1]) / d, ny = (q[0] - p[0]) / d; A.push([p[0] + nx * k, p[1] + ny * k]); B.unshift([p[0] - nx * k, p[1] - ny * k]); } x.beginPath(); A.concat(B).forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.fill(); };
    if (open) {
      x.save(); x.beginPath(); path(up, 0, 1, 60); for (let i = 60; i >= 0; i--) x.lineTo(...lo(i / 60)); x.closePath(); x.clip();
      x.globalAlpha = 0.075; x.fillRect(-0.5, -0.5, 1, 1);
      const cx = 0.012 + gx * 0.105, cy = -0.028 - gy * 0.050, r0 = 0.062, r1 = 0.148; x.translate(cx, cy);
      x.globalCompositeOperation = 'destination-out'; x.globalAlpha = 1; x.beginPath(); x.arc(0, 0, r1 + 0.016, 0, 7); x.fill(); x.globalCompositeOperation = 'source-over';
      x.globalAlpha = 0.34; x.beginPath(); x.arc(0, 0, r1, 0, 7); x.arc(0, 0, r0, 0, 7, true); x.fill();
      for (let i = 0; i < 132; i++) { const a = (i / 132) * 6.2832 + 0.02 * (h(i) - 0.5), u = r0 + 0.004 + 0.016 * h(i + 9), v = r1 - 0.004 - 0.030 * h(i + 77) * h(i + 5), w = 0.05 * (h(i + 31) - 0.5); x.globalAlpha = 0.25 + 0.75 * h(i + 200); x.lineWidth = 0.0022 + 0.0030 * h(i + 300); x.beginPath(); x.moveTo(Math.cos(a) * u, Math.sin(a) * u); x.quadraticCurveTo(Math.cos(a + w) * (u + v) * 0.5, Math.sin(a + w) * (u + v) * 0.5, Math.cos(a) * v, Math.sin(a) * v); x.stroke(); }
      x.globalAlpha = 0.9; x.lineWidth = 0.0055; x.beginPath(); for (let i = 0; i <= 72; i++) { const a = (i / 72) * 6.2832, r = r0 + 0.020 + 0.005 * Math.sin(i * 1.9) * h(i); i ? x.lineTo(Math.cos(a) * r, Math.sin(a) * r) : x.moveTo(r, 0); } x.stroke();
      x.globalCompositeOperation = 'destination-out'; x.globalAlpha = 1; x.beginPath(); x.arc(0, 0, r0, 0, 7); x.fill(); x.globalCompositeOperation = 'source-over';
      x.beginPath(); x.ellipse(-0.046, -0.050, 0.021, 0.027, 0.5, 0, 7); x.fill(); x.globalAlpha = 0.6; x.beginPath(); x.ellipse(0.036, 0.044, 0.010, 0.007, 0.6, 0, 7); x.fill();
      x.restore();
      x.globalAlpha = 0.55; taper((t) => { const p = up(t); return [p[0] * 1.02, p[1] - 0.052 - 0.018 * Math.sin(Math.PI * t)]; }, 0.12, 0.97, (t) => 0.0075 * Math.sin(Math.PI * M.sat((t - 0.12) / 0.85)));
      x.globalAlpha = 0.75; taper(lo, 0.05, 0.985, (t) => 0.004 + 0.007 * t);
      for (let i = 0; i < 15; i++) { const t = 0.36 + (0.58 * i) / 14, p = lo(t), l = 0.024 + 0.016 * h(i + 60); x.globalAlpha = 0.8; x.lineWidth = 0.0036; x.beginPath(); x.moveTo(p[0], p[1]); x.quadraticCurveTo(p[0] + 0.4 * l * (t - 0.4), p[1] + 0.6 * l, p[0] + l * (t - 0.30) * 1.3, p[1] + l); x.stroke(); }
    }
    // kohl: the line of the upper lid, drawn out past the corner
    x.globalAlpha = 1; const wing = (t) => { if (t <= 1) return up(t); const p = up(1), k = t - 1; return [p[0] + k * 0.42, p[1] - k * (open ? 0.36 : 0.10) - k * k * 0.7]; }; taper(wing, 0, 1.17, (t) => (t < 1 ? 0.007 + 0.024 * Math.pow(t, 1.3) : 0.031 * (1.17 - t) / 0.17));
    const m = 25; for (let i = 0; i < m; i++) { const t = 0.10 + (0.90 * i) / (m - 1), p = up(t), l = (0.050 + 0.052 * Math.pow(t, 0.8)) * (0.86 + 0.28 * h(i + 400)), a = open ? M.mix(-1.95, -0.80, Math.pow(t, 0.9)) : M.mix(2.0, 0.72, t), b = a + (open ? 0.55 : -0.42) * (t - 0.12), dx = Math.cos(a) * l, dy = Math.sin(a) * l; x.beginPath(); x.lineWidth = 0.0050; x.moveTo(p[0], p[1]); x.quadraticCurveTo(p[0] + Math.cos(b) * l * 0.55, p[1] + Math.sin(b) * l * 0.55, p[0] + dx, p[1] + dy); x.stroke(); }
    return INK.pictures.read(c, n);
  }

  INK.Eye = class {
    constructor(n) { this.n = n; this.at = []; this.out = new Float32Array((n + 1) * (n + 1) * 2); this.glass = new INK.Glass(n); this.glass.loose = true; this.g = [0, 0]; this.blink = 0; this.next = 3; this.ready = false; }
    static picture(n, gx, gy, open) { return INK.pictures.cast(draw(n, gx, gy, open), n, { floor: 0.07, reach: 0.06, edge: 0.07 }); }
    /* ask(picture, n) -> promise of moves */
    async prepare(ask) {
      for (const [i, j] of [[1, 1], [0, 1], [2, 1], [1, 0], [1, 2], [0, 0], [2, 0], [0, 2], [2, 2]]) { this.at[j * 3 + i] = await ask(INK.Eye.picture(this.n, i - 1, j - 1, 1), this.n); if (i === 1 && j === 1) { this.glass.put('a', this.at[4], this.n); this.half = true; } }
      this.glass.put('b', await ask(INK.Eye.picture(this.n, 0, 0, 0), this.n), this.n); this.ready = true;
    }
    /* x, y: where to look, -1..1; shut: 0..1 held closed */
    step(dt, x, y, shut) {
      const k = M.damp(9, dt), g = this.g; g[0] += (M.clamp(x, -1, 1) - g[0]) * k; g[1] += (M.clamp(y, -1, 1) - g[1]) * k; if (!this.ready) return;
      const u = g[0] + 1, v = g[1] + 1, i = Math.min(1, u | 0), j = Math.min(1, v | 0), a = u - i, b = v - j, A = this.at[j * 3 + i], B = this.at[j * 3 + i + 1], C = this.at[(j + 1) * 3 + i], D = this.at[(j + 1) * 3 + i + 1], o = this.out, p = (1 - a) * (1 - b), q = a * (1 - b), r = (1 - a) * b, s = a * b;
      for (let z = 0; z < o.length; z++) o[z] = A[z] * p + B[z] * q + C[z] * r + D[z] * s;
      this.glass.put('a', o, this.n);
      this.next -= dt; if (this.next < -0.34) this.next = 2.4 + 4.2 * Math.random(); const t = -this.next / 0.34, f = this.next < 0 ? (t < 0.38 ? M.smooth(0, 0.38, t) : 1 - M.smooth(0.46, 1, t)) : 0;
      this.blink += (Math.max(f, shut || 0) - this.blink) * M.damp(shut ? 8 : 40, dt); this.glass.k = this.blink < 0.004 ? 0 : Math.min(0.999, this.blink);
    }
  };
  INK.Eye.draw = draw;
})();
