/* Inkisar: cameras. x to the right, y up on the wall (or away on the water), z towards the viewer. */
(function () {
  'use strict';
  const INK = window.INK, M = INK.M;

  INK.camera = function (pos, at, fovDeg, w, h, shift) {
    const f = (fovDeg * Math.PI) / 180, view = M.lookAt(pos, at, [0, 1, 0]), proj = M.perspective(f, w / h, 0.02, 200);
    if (shift) { proj[8] = -shift[0]; proj[9] = -shift[1]; } // lens shift: moves the picture, keeps the perspective
    const vp = M.mul4(proj, view);
    return { pos, at, fov: fovDeg, vp, ivp: M.inv4(vp), pxS: h / (2 * Math.tan(f / 2)), w, h, fw: M.norm(M.sub(at, pos)) };
  };
  // the ray under a point of the screen, given in -1..1
  INK.rayAt = function (cam, nx, ny) { const a = M.xform(cam.ivp, [nx, ny, -1]), b = M.xform(cam.ivp, [nx, ny, 1]); return M.norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); };
  INK.hitZ = function (cam, nx, ny, z) { const d = INK.rayAt(cam, nx, ny), k = (z - cam.pos[2]) / d[2]; return k > 0 ? [cam.pos[0] + d[0] * k, cam.pos[1] + d[1] * k] : null; };

  /* A path of numbers through keys {c, name: value or list}, eased with monotone cubics so that it never overshoots. */
  INK.Path = class {
    constructor(keys) { this.k = keys; }
    at(c) {
      const K = this.k, n = K.length, o = {};
      let i = 0; while (i < n - 2 && K[i + 1].c < c) i++;
      const A = K[i], Z = K[Math.min(n - 1, i + 1)], h = Z.c - A.c || 1, t = M.sat((c - A.c) / h), t2 = t * t, t3 = t2 * t;
      const f = (get) => {
        const y0 = get(A), y1 = get(Z), d = (y1 - y0) / h;
        const m = (j) => { if (j <= 0 || j >= n - 1) return 0; const a = (get(K[j]) - get(K[j - 1])) / (K[j].c - K[j - 1].c), b = (get(K[j + 1]) - get(K[j])) / (K[j + 1].c - K[j].c); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
        const l = Math.abs(3 * d), m0 = M.clamp(m(i), -l, l), m1 = M.clamp(m(i + 1), -l, l);
        return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * m1;
      };
      for (const k in A) if (k !== 'c') o[k] = Array.isArray(A[k]) ? A[k].map((_, j) => f((q) => q[k][j])) : f((q) => q[k]);
      return o;
    }
  };

  const base = { exposure: 1, bloom: 0.08, vignette: 0.28, grain: 0.012, fade: 1, sat: 1.04, ab: 0.0006, lift: [0.004, 0.005, 0.008], gain: [1, 1, 1], veil: [0, 0, 0], white: 0 };
  INK.grade = (o) => Object.assign({}, base, o);
  INK.mixGrade = function (a, b, t) { const o = {}; for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => v + (b[k][i] - v) * t) : a[k] + (b[k] - a[k]) * t; return o; };
})();
