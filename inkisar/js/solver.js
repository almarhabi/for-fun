/* Inkisar: the shape of the glass.
   Light enters a pane evenly and must leave it as a picture. Follow the light backwards: the ray that lands on point y of
   the picture entered the glass at x = y + grad v(y), and the light of the picture is how much glass each point is given:
   det(I + D2v) = picture. This is a Monge-Ampere equation. It is solved with the fixed point of Benamou, Froese and Oberman,
   lap u = sqrt(|D2u|^2 + 2 picture), one Poisson solve per step, from a coarse grid to a fine one.
   The file runs in a page, in a worker and in Node. */
(function (root) {
  'use strict';

  /* Two real rows of length n at a time, as one complex transform (radix 4 and 2, in place, decimation in time). */
  class FFT {
    constructor(n) {
      this.n = n; this.re = new Float64Array(n); this.im = new Float64Array(n);
      this.c = new Float64Array(n); this.s = new Float64Array(n);
      for (let i = 0; i < n; i++) { this.c[i] = Math.cos((-2 * Math.PI * i) / n); this.s[i] = Math.sin((-2 * Math.PI * i) / n); }
      const bits = Math.log2(n); this.rev = new Uint32Array(n);
      for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); this.rev[i] = r; }
    }
    run() { // re, im already in bit-reversed order
      const { n, re, im, c, s } = this;
      for (let i = 0; i < n; i += 4) { // the first two stages have no multiplications
        const ar = re[i] + re[i + 1], ai = im[i] + im[i + 1], br = re[i] - re[i + 1], bi = im[i] - im[i + 1];
        const cr = re[i + 2] + re[i + 3], ci = im[i + 2] + im[i + 3], dr = re[i + 2] - re[i + 3], di = im[i + 2] - im[i + 3];
        re[i] = ar + cr; im[i] = ai + ci; re[i + 2] = ar - cr; im[i + 2] = ai - ci;
        re[i + 1] = br + di; im[i + 1] = bi - dr; re[i + 3] = br - di; im[i + 3] = bi + dr;
      }
      for (let h = 4; h < n; h <<= 1) {
        const st = n / (2 * h);
        for (let k = 0, t = 0; k < h; k++, t += st) {
          const wr = c[t], wi = s[t];
          for (let i = k; i < n; i += 2 * h) {
            const j = i + h, xr = re[j] * wr - im[j] * wi, xi = re[j] * wi + im[j] * wr;
            re[j] = re[i] - xr; im[j] = im[i] - xi; re[i] += xr; im[i] += xi;
          }
        }
      }
    }
  }

  /* Cosine transforms of rows, type II and its inverse (type III), without normalisation other than 1/n on the way back. */
  class DCT {
    constructor(n) {
      this.f = new FFT(n); this.n = n; this.tc = new Float64Array(n); this.ts = new Float64Array(n); this.at = new Uint32Array(n);
      for (let k = 0; k < n; k++) { this.tc[k] = Math.cos((Math.PI * k) / (2 * n)); this.ts[k] = Math.sin((Math.PI * k) / (2 * n)); }
      for (let i = 0; i < n; i++) this.at[i] = i < n / 2 ? 2 * i : 2 * n - 1 - 2 * i; // even samples up, odd samples back down
    }
    fwd(a, p, q) { // rows starting at p and q
      const { n, f, tc, ts, at } = this, { re, im, rev } = f;
      for (let i = 0; i < n; i++) { const j = at[rev[i]]; re[i] = a[p + j]; im[i] = a[q + j]; }
      f.run();
      a[p] = re[0]; a[q] = im[0];
      for (let k = 1; k < n; k++) {
        const m = n - k, xr = 0.5 * (re[k] + re[m]), xi = 0.5 * (im[k] - im[m]), yr = 0.5 * (im[k] + im[m]), yi = -0.5 * (re[k] - re[m]);
        a[p + k] = xr * tc[k] + xi * ts[k]; a[q + k] = yr * tc[k] + yi * ts[k];
      }
    }
    inv(a, p, q) {
      const { n, f, tc, ts, at } = this, { re, im, rev } = f, s = 1 / n;
      // rebuild the spectrum of row p + i * row q, conjugated so that a forward transform inverts it
      re[0] = a[p] * s; im[0] = -a[q] * s;
      for (let i = 1; i < n; i++) {
        const k = rev[i], m = n - k, xr = a[p + k] * tc[k] + a[p + m] * ts[k], xi = a[p + k] * ts[k] - a[p + m] * tc[k], yr = a[q + k] * tc[k] + a[q + m] * ts[k], yi = a[q + k] * ts[k] - a[q + m] * tc[k];
        re[i] = (xr - yi) * s; im[i] = -(xi + yr) * s;
      }
      f.run();
      for (let i = 0; i < n; i++) { const j = at[i]; a[p + j] = re[i]; a[q + j] = -im[i]; }
    }
  }

  function transpose(a, b, w, h) { // a: h rows of w, b: w rows of h
    const B = 16;
    for (let y = 0; y < h; y += B) for (let x = 0; x < w; x += B) { const ye = Math.min(h, y + B), xe = Math.min(w, x + B); for (let j = y; j < ye; j++) for (let i = x; i < xe; i++) b[i * h + j] = a[j * w + i]; }
  }

  const plans = {}; // one set of tables per size
  const dct = (n) => plans[n] || (plans[n] = new DCT(n));

  class Glass {
    /* w by h cells, both powers of two; a cell is a square of side 1/h, so the pane is w/h wide and 1 high */
    constructor(w, h) {
      this.w = w; this.h = h; const n = w * h;
      this.v = new Float64Array(n); this.r = new Float64Array(n); this.t = new Float64Array(n); this.I = new Float64Array(n).fill(1);
      this.X = dct(w); this.Y = dct(h); this.kx = new Float64Array(w); this.ky = new Float64Array(h);
      for (let i = 0; i < w; i++) this.kx[i] = 2 - 2 * Math.cos((Math.PI * i) / w);
      for (let j = 0; j < h; j++) this.ky[j] = 2 - 2 * Math.cos((Math.PI * j) / h);
    }
    /* light wanted in every cell; it is scaled so that none is lost */
    want(p) { let s = 0; const n = this.w * this.h; for (let i = 0; i < n; i++) s += p[i]; s = n / s; for (let i = 0; i < n; i++) this.I[i] = p[i] * s; return this; }
    step(times) {
      const { w, h, v, r, t, I, X, Y, kx, ky } = this, k = h * h; // 1 / cell^2
      for (let q = 0; q < times; q++) {
        let sum = 0;
        for (let j = 0; j < h; j++) {
          const c = j * w, u = j ? c - w : c, d = j < h - 1 ? c + w : c;
          for (let i = 0; i < w; i++) {
            const l = i ? i - 1 : 0, e = i < w - 1 ? i + 1 : i, m = 2 * v[c + i];
            const xx = 1 + (v[c + e] - m + v[c + l]) * k, yy = 1 + (v[d + i] - m + v[u + i]) * k, xy = (v[d + e] - v[d + l] - v[u + e] + v[u + l]) * 0.25 * k;
            sum += r[c + i] = Math.sqrt(xx * xx + yy * yy + 2 * xy * xy + 2 * I[c + i]);
          }
        }
        this.poisson(sum / (w * h));
      }
      return this;
    }
    poisson(mean) { // lap v = r - mean, mirrored at the edges
      const { w, h, v, r, t, X, Y, kx, ky } = this, k = 1 / (h * h);
      for (let j = 0; j < h; j += 2) X.fwd(r, j * w, (j + 1) * w);
      transpose(r, t, w, h);
      for (let i = 0; i < w; i += 2) {
        const a = i * h, b = a + h; Y.fwd(t, a, b);
        for (let j = 0; j < h; j++) { const p = kx[i] + ky[j]; t[a + j] *= p > 0 ? -k / p : 0; t[b + j] *= -k / (kx[i + 1] + ky[j]); }
        Y.inv(t, a, b);
      }
      transpose(t, v, h, w);
      for (let j = 0; j < h; j += 2) X.inv(v, j * w, (j + 1) * w);
    }
    /* root mean square difference between the light it gives and the light wanted (1 = even light) */
    error() {
      const { w, h, v, I } = this, k = h * h; let s = 0;
      for (let j = 0; j < h; j++) { const c = j * w, u = j ? c - w : c, d = j < h - 1 ? c + w : c; for (let i = 0; i < w; i++) { const l = i ? i - 1 : 0, e = i < w - 1 ? i + 1 : i, m = 2 * v[c + i], xx = 1 + (v[c + e] - m + v[c + l]) * k, yy = 1 + (v[d + i] - m + v[u + i]) * k, xy = (v[d + e] - v[d + l] - v[u + e] + v[u + l]) * 0.25 * k, q = xx * yy - xy * xy - I[c + i]; s += q * q; } }
      return Math.sqrt(s / (w * h));
    }
    /* start from a solution on a grid half as fine */
    from(g) {
      const { w, h, v } = this, W = g.w, H = g.h, a = g.v;
      for (let j = 0; j < h; j++) {
        const y = j >> 1, y2 = Math.min(H - 1, Math.max(0, j & 1 ? y + 1 : y - 1));
        for (let i = 0; i < w; i++) { const x = i >> 1, x2 = Math.min(W - 1, Math.max(0, i & 1 ? x + 1 : x - 1)); v[j * w + i] = 0.5625 * a[y * W + x] + 0.1875 * (a[y2 * W + x] + a[y * W + x2]) + 0.0625 * a[y2 * W + x2]; }
      }
      return this;
    }
    /* grad v at the corners of the cells, (w+1) x (h+1) pairs: how far each ray was moved, in pane heights */
    moves(out) {
      const { w, h, v } = this, k = 0.5 * h, W = w + 1; out = out || new Float32Array(W * (h + 1) * 2);
      for (let j = 0; j <= h; j++) {
        const u = Math.max(0, j - 1) * w, d = Math.min(h - 1, j) * w;
        for (let i = 0; i <= w; i++) { const l = Math.max(0, i - 1), e = Math.min(w - 1, i), o = (j * W + i) * 2; out[o] = (v[d + e] - v[d + l] + v[u + e] - v[u + l]) * k; out[o + 1] = (v[d + e] - v[u + e] + v[d + l] - v[u + l]) * k; }
      }
      return out;
    }
  }

  function half(p, w, h) { const W = w >> 1, H = h >> 1, o = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = 2 * j * w + 2 * i; o[j * W + i] = 0.25 * (p[a] + p[a + 1] + p[a + w] + p[a + w + 1]); } return o; }

  /* Coarse to fine. plan: steps per level, finest last. each(glass, level) is called after every level. */
  function solve(p, w, h, plan, each) {
    plan = plan || [30, 40, 40, 60]; const lv = [{ p, w, h }];
    while (lv.length < plan.length && Math.min(w, h) >> lv.length >= 16) { const l = lv[lv.length - 1]; lv.push({ p: half(l.p, l.w, l.h), w: l.w >> 1, h: l.h >> 1 }); }
    let g = null;
    for (let i = lv.length - 1; i >= 0; i--) { const l = lv[i], n = new Glass(l.w, l.h).want(l.p); if (g) n.from(g); n.step(plan[plan.length - 1 - i]); g = n; if (each) each(g, i); }
    return g;
  }

  const api = { Glass, solve, half };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.INK = root.INK || {}; root.INK.solver = api;

  /* As a worker: {id, p, w, h, plan} in, {id, moves, w, h, last, err, ms} out after every level. */
  if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope) {
    root.onmessage = (e) => {
      const d = e.data, t = performance.now();
      solve(d.p, d.w, d.h, d.plan, (g, left) => { if (left > (d.show || 0)) return; const moves = g.moves(); root.postMessage({ id: d.id, moves, w: g.w, h: g.h, last: left === 0, err: left === 0 ? g.error() : 0, ms: performance.now() - t }, [moves.buffer]); });
    };
  }
})(typeof self !== 'undefined' ? self : globalThis);
