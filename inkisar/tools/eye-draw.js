/* The eye as strokes, before the light is asked to draw it. Used once, by bake.js: five positions of the lid, what each leaves open, and the iris. */
(function () {
  'use strict';
  const INK = window.INK, M = INK.M, L = -0.385, R = 0.385, OPEN = [1, 0.72, 0.42, 0.18, 0];
  const base = (t) => 0.040 - 0.055 * t;
  const up = (o) => (t) => [M.mix(L, R, t), base(t) + M.mix(0.105, -0.215, o) * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.86)), 0.80)];
  const lo = (t) => [M.mix(L, R, t), base(t) + 0.128 * Math.pow(Math.sin(Math.PI * Math.pow(t, 1.12)), 0.9)];

  function sheet(n) { const s = 2 * n, c = INK.pictures.canvas(s, s), x = c.getContext('2d', { willReadFrequently: true }); x.scale(s, s); x.translate(0.5, 0.52); x.lineCap = 'round'; x.lineJoin = 'round'; x.fillStyle = x.strokeStyle = '#fff'; return [c, x]; }
  // a line that is thick here and thin there, like one drawn with a reed pen
  function taper(x, f, a, b, w) {
    const m = 110, A = [], B = [];
    for (let i = 0; i <= m; i++) { const t = a + ((b - a) * i) / m, p = f(t), q = f(t + 0.004), d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, k = w(t) / 2, nx = -(q[1] - p[1]) / d, ny = (q[0] - p[0]) / d; A.push([p[0] + nx * k, p[1] + ny * k]); B.unshift([p[0] - nx * k, p[1] - ny * k]); }
    x.beginPath(); A.concat(B).forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.fill();
  }
  function lids(n, o) {
    const [c, x] = sheet(n), h = M.hash, U = up(o);
    x.globalAlpha = 0.42 * M.smooth(0.1, 0.9, o); taper(x, (t) => { const p = U(M.sat(t)); return [p[0] * 1.02, p[1] - 0.050 - 0.020 * Math.sin(Math.PI * t)]; }, 0.12, 0.97, (t) => 0.0085 * Math.sin(Math.PI * M.sat((t - 0.12) / 0.85)));
    x.globalAlpha = 0.62; taper(x, (t) => lo(M.sat(t)), 0.04, 0.985, (t) => 0.004 + 0.008 * t);
    for (let i = 0; i < 13; i++) { const t = 0.40 + (0.53 * i) / 12, p = lo(t), l = 0.024 + 0.014 * h(i + 60); x.globalAlpha = 0.62; x.lineWidth = 0.0042; x.beginPath(); x.moveTo(p[0], p[1]); x.quadraticCurveTo(p[0] + 0.4 * l * (t - 0.4), p[1] + 0.6 * l, p[0] + l * (t - 0.30) * 1.3, p[1] + l); x.stroke(); }
    // kohl: the line of the upper lid, drawn out past the corner
    x.globalAlpha = 1; const wing = (t) => { if (t <= 1) return U(t); const p = U(1), k = t - 1; return [p[0] + k * 0.42, p[1] - k * M.mix(0.10, 0.36, o) - k * k * 0.7]; }; taper(x, wing, 0, 1.17, (t) => (t < 1 ? 0.007 + 0.027 * Math.pow(t, 1.3) : 0.034 * (1.17 - t) / 0.17));
    // lashes: up when the eye is open, towards us half way, down when it is closed
    const m = 23, side = M.clamp((o - 0.36) * 3.2, -1, 1), up1 = side > 0, k = 0.25 + 0.75 * Math.abs(side);
    for (let i = 0; i < m; i++) {
      const t = 0.12 + (0.88 * i) / (m - 1), p = U(t), l = k * (0.052 + 0.056 * Math.pow(t, 0.8)) * (0.86 + 0.28 * h(i + 400)), a = up1 ? M.mix(-1.95, -0.80, Math.pow(t, 0.9)) : M.mix(2.0, 0.72, t), b = a + (up1 ? 0.55 : -0.42) * (t - 0.12), e = [p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l], q = [p[0] + Math.cos(b) * l * 0.55, p[1] + Math.sin(b) * l * 0.55];
      taper(x, (s) => { const u = 1 - s; return [u * u * p[0] + 2 * u * s * q[0] + s * s * e[0], u * u * p[1] + 2 * u * s * q[1] + s * s * e[1]]; }, 0, 1, (s) => 0.0088 * (1 - 0.72 * s));
    }
    return INK.pictures.read(c, n);
  }
  // what the lids leave open; the upper lid throws a little shade on the ball
  function open(n, o) {
    const [c, x] = sheet(n), U = up(o); if (o < 0.02) return new Float32Array(n * n);
    x.beginPath(); for (let i = 0; i <= 80; i++) i ? x.lineTo(...U(i / 80)) : x.moveTo(...U(0)); for (let i = 80; i >= 0; i--) x.lineTo(...lo(i / 80)); x.closePath(); x.clip(); x.fillRect(-0.5, -0.5, 1, 1);
    x.globalCompositeOperation = 'destination-out'; x.lineWidth = 0.012; for (const [w, a] of [[0.075, 0.16], [0.050, 0.22], [0.028, 0.30]]) { x.globalAlpha = a; x.lineWidth = w; x.beginPath(); for (let i = 0; i <= 80; i++) i ? x.lineTo(...U(i / 80)) : x.moveTo(...U(0)); x.stroke(); }
    return INK.pictures.read(c, n);
  }
  // alone in the middle of the sheet; r1 is its rim
  function iris(n) {
    const [c, x] = sheet(n), h = M.hash, r0 = 0.056, r1 = 0.150; x.translate(0, -0.02);
    x.globalAlpha = 0.10; x.beginPath(); x.arc(0, 0, r1, 0, 7); x.arc(0, 0, r0, 0, 7, true); x.fill();
    const N = 88; for (let i = 0; i < N; i++) {
      const a = (i / N) * 6.2832 + 0.03 * (h(i) - 0.5), u = r0 + 0.005 + 0.020 * h(i + 9), v = r1 - 0.010 - 0.040 * h(i + 77) * h(i + 5), w = 0.07 * (h(i + 31) - 0.5), P = (r, b) => [Math.cos(b) * r, Math.sin(b) * r], p = P(u, a), q = P((u + v) * 0.5, a + w), e = P(v, a);
      x.globalAlpha = 0.35 + 0.65 * h(i + 200); taper(x, (s) => { const k = 1 - s; return [k * k * p[0] + 2 * k * s * q[0] + s * s * e[0], k * k * p[1] + 2 * k * s * q[1] + s * s * e[1]]; }, 0, 1, (s) => (0.0022 + 0.0042 * h(i + 300)) * (0.5 + 0.9 * s));
    }
    x.globalAlpha = 0.85; x.lineWidth = 0.0052; x.beginPath(); for (let i = 0; i <= 96; i++) { const a = (i / 96) * 6.2832, r = r0 + 0.024 + 0.007 * Math.sin(i * 1.9) * h(i % 96); i ? x.lineTo(Math.cos(a) * r, Math.sin(a) * r) : x.moveTo(r, 0); } x.stroke();
    x.globalAlpha = 1; x.lineWidth = 0.0105; x.beginPath(); x.arc(0, 0, r1 - 0.005, 0, 7); x.stroke();
    x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(0, 0, r0, 0, 7); x.fill(); x.globalCompositeOperation = 'source-over';
    return INK.pictures.read(c, n);
  }
  INK.eyeLayers = function (n) { const o = new Float32Array(11 * n * n); OPEN.forEach((k, i) => { o.set(lids(n, k), i * n * n); o.set(open(n, k), (5 + i) * n * n); }); o.set(iris(n), 10 * n * n); return o; };
})();
