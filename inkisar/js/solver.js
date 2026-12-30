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

  /* The same pane as a solid object. The light has to leave the exit face at an angle whose tangent is move / focus, and Snell's law
     fixes the slope that does it: tan a = sin t / (n - cos t). Slopes are laid on a regular grid and summed into a height by one more Poisson solve.
     Returns heights of the n x n cells, in pane widths, rows from the bottom up. o: focus in pane widths, index of the material */
  function relief(g, o) {
    const n = g.w, N = n + 1, m = g.moves(), D = new Float32Array(n * n * 2), seen = new Uint8Array(n * n), P = (i, j) => { const k = (j * N + i) * 2; return [i / n + m[k], j / n + m[k + 1], -m[k], -m[k + 1]]; };
    const tri = (a, b, c) => { // fill the cells whose centres lie in this triangle of glass
      const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) * n - 0.5)), x1 = Math.min(n - 1, Math.floor(Math.max(a[0], b[0], c[0]) * n - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) * n - 0.5)), y1 = Math.min(n - 1, Math.floor(Math.max(a[1], b[1], c[1]) * n - 0.5));
      const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(d) < 1e-14) return;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = (x + 0.5) / n - a[0], py = (y + 0.5) / n - a[1], u = (px * (c[1] - a[1]) - (c[0] - a[0]) * py) / d, v = ((b[0] - a[0]) * py - px * (b[1] - a[1])) / d; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue; const k = y * n + x; for (let q = 0; q < 2; q++) D[k * 2 + q] = a[2 + q] + (b[2 + q] - a[2 + q]) * u + (c[2 + q] - a[2 + q]) * v; seen[k] = 1; }
    };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = P(i, j), b = P(i + 1, j), c = P(i, j + 1), d = P(i + 1, j + 1); tri(a, b, d); tri(a, d, c); }
    for (let pass = 0; pass < 8; pass++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (seen[k]) continue; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < n && y < n && seen[y * n + x]) { D[k * 2] = D[(y * n + x) * 2]; D[k * 2 + 1] = D[(y * n + x) * 2 + 1]; seen[k] = 1; break; } } }
    const S = new Float32Array(n * n * 2); for (let k = 0; k < n * n; k++) { const x = D[k * 2], y = D[k * 2 + 1], l = Math.hypot(x, y); if (l < 1e-9) continue; const t = Math.atan(l / o.focus), s = Math.sin(t) / (o.index - Math.cos(t)) / l; S[k * 2] = x * s; S[k * 2 + 1] = y * s; }
    const q = new Glass(n, n); let sum = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, X = (a) => (a < 0 || a >= n - 1 ? 0 : 0.5 * (S[(j * n + a) * 2] + S[(j * n + a + 1) * 2])), Y = (a) => (a < 0 || a >= n - 1 ? 0 : 0.5 * (S[(a * n + i) * 2 + 1] + S[((a + 1) * n + i) * 2 + 1])); sum += q.r[k] = (X(i) - X(i - 1) + Y(j) - Y(j - 1)) * n; }
    q.poisson(sum / (n * n)); let lo = Infinity, hi = -Infinity; for (let k = 0; k < n * n; k++) { lo = Math.min(lo, q.v[k]); hi = Math.max(hi, q.v[k]); }
    const h = new Float32Array(n * n); for (let k = 0; k < n * n; k++) h[k] = q.v[k] - lo; h.tall = hi - lo; return h;
  }
  /* Binary STL, millimetres. The relief faces the wall, so in the file, seen from above the relief, left and right are exchanged. */
  function stl(h, n, o) {
    const mm = o.size, base = o.base, T = 2 * (n - 1) * (n - 1) + 4 * (n - 1) * 3, buf = new ArrayBuffer(84 + 50 * T), d = new DataView(buf); let p = 84;
    'Inkisar: a pane that gathers light'.split('').forEach((c, i) => d.setUint8(i, c.charCodeAt(0))); d.setUint32(80, T, true);
    const V = (i, j, z) => [mm * (1 - i / (n - 1)), mm * (j / (n - 1)), z], A = (i, j) => V(i, j, base + h[j * n + i] * mm), Z = (i, j) => V(i, j, 0);
    const f = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0], l = Math.hypot(x, y, z) || 1; [x / l, y / l, z / l, ...a, ...b, ...c].forEach((q, i) => d.setFloat32(p + i * 4, q, true)); p += 50; };
    const m = n - 1, c = [mm / 2, mm / 2, 0];
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { f(A(i, j), A(i, j + 1), A(i + 1, j + 1)); f(A(i, j), A(i + 1, j + 1), A(i + 1, j)); }
    for (let i = 0; i < m; i++) {
      f(Z(i, 0), A(i, 0), A(i + 1, 0)); f(Z(i, 0), A(i + 1, 0), Z(i + 1, 0)); f(Z(i, m), A(i + 1, m), A(i, m)); f(Z(i, m), Z(i + 1, m), A(i + 1, m));
      f(Z(0, i), A(0, i + 1), A(0, i)); f(Z(0, i), Z(0, i + 1), A(0, i + 1)); f(Z(m, i), A(m, i), A(m, i + 1)); f(Z(m, i), A(m, i + 1), Z(m, i + 1));
      f(c, Z(i, 0), Z(i + 1, 0)); f(c, Z(i + 1, m), Z(i, m)); f(c, Z(0, i + 1), Z(0, i)); f(c, Z(m, i), Z(m, i + 1));
    }
    return buf;
  }

  /* a table of moves on a finer grid, by straight lines */
  function finer(m, n, N) { const o = new Float32Array((N + 1) * (N + 1) * 2), k = n / N, W = n + 1; for (let j = 0; j <= N; j++) { const y = Math.min(n - 1, (j * k) | 0), v = j * k - y; for (let i = 0; i <= N; i++) { const x = Math.min(n - 1, (i * k) | 0), u = i * k - x, a = (y * W + x) * 2, c = a + W * 2, q = (j * (N + 1) + i) * 2; for (let e = 0; e < 2; e++) o[q + e] = (m[a + e] * (1 - u) + m[a + 2 + e] * u) * (1 - v) + (m[c + e] * (1 - u) + m[c + 2 + e] * u) * v; } } return o; }

  /* One request, {id, p, w, h, plan, show, up, stl}; answers {id, moves, light, w, h, last, err, ms} after every level that was asked for, or {id, stl, tall, last}. */
  const live = {}; // panes that are never finished: the next wish starts from the last shape
  function answer(d, say) {
    const t = performance.now();
    if (d.live) {
      let g = live[d.live]; if (d.plan || !g || g.w !== d.w) g = live[d.live] = solve(d.p, d.w, d.h, d.plan || [40, 60]); else g.want(d.p).step(d.steps);
      const moves = g.moves(); say({ id: d.id, moves, w: g.w, h: g.h, last: true, ms: performance.now() - t }, [moves.buffer]); return;
    }
    if (d.stl) { const g = solve(d.p, d.w, d.h, d.plan), h = relief(g, d.stl), b = stl(h, d.w, d.stl); say({ id: d.id, stl: b, tall: h.tall * d.stl.size, last: true }, [b]); return; }
    solve(d.p, d.w, d.h, d.plan, (g, left) => {
      if (left > (d.show || 0)) return; let moves = g.moves(), w = g.w; if (d.up && d.up > w) { moves = finer(moves, w, d.up); w = d.up; } const light = new Float32Array(g.I);
      say({ id: d.id, moves, light, ln: g.w, w, h: g.h, last: left === 0, err: left === 0 ? g.error() : 0, ms: performance.now() - t }, [moves.buffer, light.buffer]);
    });
  }

  const api = { Glass, solve, half, relief, stl, answer };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.INK = root.INK || {}; root.INK.solver = api;
  if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope) root.onmessage = (e) => answer(e.data, (d, t) => root.postMessage(d, t));
})(typeof self !== 'undefined' ? self : globalThis);
