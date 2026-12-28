/* Azif: any Arabic word -> signed distance (R) + the order a hand would write it (G). */
(function () {
  'use strict';
  const AZ = window.AZ;

  // Exact squared Euclidean distance transform (Felzenszwalb and Huttenlocher), one axis at a time.
  function edt1(f, n, d, v, z) {
    let k = 0;
    v[0] = 0; z[0] = -1e20; z[1] = 1e20;
    for (let q = 1; q < n; q++) {
      let s;
      do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1);
      k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
    }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = (q - r) * (q - r) + f[r]; }
  }
  function edt(grid, w, h) {
    const n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = grid[y * w + x]; edt1(f, h, d, v, z); for (let y = 0; y < h; y++) grid[y * w + x] = d[y]; }
    for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = grid[y * w + x]; edt1(f, w, d, v, z); for (let x = 0; x < w; x++) grid[y * w + x] = Math.sqrt(d[x]); }
    return grid;
  }

  AZ.wordField = function (word, o) {
    o = Object.assign({ w: 768, h: 384, font: '"Aref Ruqaa Azif"', weight: 700, fill: 0.86, spread: 26, order: true }, o);
    const W = o.w, H = o.h, cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.direction = 'rtl'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const face = (s) => `${o.weight} ${s}px ${o.font}, serif`, N = W * H;
    c.font = face(200); c.fillStyle = '#fff';
    const m = c.measureText(word), L = m.actualBoundingBoxLeft, R = m.actualBoundingBoxRight, A = m.actualBoundingBoxAscent, B = m.actualBoundingBoxDescent;
    let k = Math.min((W * o.fill) / (L + R), (H * o.fill) / (A + B)), size = 200 * k, x = W / 2 + ((L - R) / 2) * k, y = H / 2 + ((A - B) / 2) * k, px, ink;
    // Browsers do not agree about the box of a joined script, so the ink itself has the last word.
    for (let n = 0; n < 6; n++) {
      c.clearRect(0, 0, W, H); c.font = face(size); c.fillText(word, x, y);
      px = c.getImageData(0, 0, W, H).data;
      let x0 = W, x1 = 0, y0 = H, y1 = 0;
      for (let i = 0; i < N; i++) if (px[i * 4 + 3] > 127) { const u = i % W, v = (i / W) | 0; if (u < x0) x0 = u; if (u >= x1) x1 = u + 1; if (v < y0) y0 = v; if (v >= y1) y1 = v + 1; }
      ink = [Math.max(1, x1 - x0), Math.max(1, y1 - y0)];
      const cut = x0 < 1 || y0 < 1 || x1 >= W || y1 >= H, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      k = cut ? 0.7 : Math.min((W * o.fill) / ink[0], (H * o.fill) / ink[1]);
      if (x1 <= x0 || (!cut && Math.abs(k - 1) < 0.015 && Math.hypot(mx - W / 2, my - H / 2) < 2.5)) break;
      size *= k; x = W / 2 + (x - mx) * k; y = H / 2 + (y - my) * k;
    }
    const inside = new Uint8Array(N), out = new Float64Array(N), inn = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const a = px[i * 4 + 3] / 255;
      inside[i] = a > 0.5 ? 1 : 0;
      out[i] = a >= 1 ? 0 : a <= 0 ? 1e20 : Math.pow(Math.max(0, 0.5 - a), 2);
      inn[i] = a <= 0 ? 0 : a >= 1 ? 1e20 : Math.pow(Math.max(0, a - 0.5), 2);
    }
    edt(out, W, H); edt(inn, W, H);

    if (!o.order) {
      // R: near distance, fine; G: far distance, coarse. No writing order needed.
      const d = new Uint8Array(N * 4), q = (v) => Math.max(0, Math.min(255, Math.round((v * 0.5 + 0.5) * 255)));
      for (let i = 0; i < N; i++) { const sd = inside[i] ? inn[i] : -out[i]; d[i * 4] = q(sd / o.spread); d[i * 4 + 1] = q(sd / (o.spread * 8)); d[i * 4 + 3] = 255; }
      return { w: W, h: H, data: d, aspect: W / H, ink };
    }

    // Connected pieces, then a flood from where the pen would land: right first, dots after bodies.
    const lab = new Int32Array(N).fill(-1), pieces = [], st = new Int32Array(N);
    for (let i = 0; i < N; i++) {
      if (!inside[i] || lab[i] >= 0) continue;
      const id = pieces.length, p = { id, n: 0, x0: W, x1: 0, y0: H, y1: 0, px: [] };
      let sp = 0; st[sp++] = i; lab[i] = id;
      while (sp) {
        const j = st[--sp], jx = j % W, jy = (j / W) | 0;
        p.n++; p.px.push(j);
        if (jx < p.x0) p.x0 = jx; if (jx > p.x1) p.x1 = jx; if (jy < p.y0) p.y0 = jy; if (jy > p.y1) p.y1 = jy;
        for (const k of [j - 1, j + 1, j - W, j + W]) if (k >= 0 && k < N && inside[k] && lab[k] < 0 && Math.abs((k % W) - jx) < 2) { lab[k] = id; st[sp++] = k; }
      }
      pieces.push(p);
    }
    const big = Math.max(1, ...pieces.map((p) => p.n)), body = pieces.filter((p) => p.n > big * 0.16).sort((a, b) => b.x1 - a.x1), dots = pieces.filter((p) => p.n <= big * 0.16).sort((a, b) => b.x1 - a.x1);
    const time = new Float32Array(N).fill(-1);
    let clock = 0;
    const run = (p) => {
      let seed = p.px[0], best = -1e9;
      for (const j of p.px) { const v = (j % W) - 0.55 * ((j / W) | 0); if (v > best) { best = v; seed = j; } }
      // Two buckets approximate Euclidean fronts well enough for a pen.
      const dist = new Float32Array(N).fill(1e9), q = [seed];
      dist[seed] = 0;
      let far = 0, head = 0;
      while (head < q.length) {
        const j = q[head++], jx = j % W, d = dist[j];
        if (d > far) far = d;
        for (const [k, s] of [[j - 1, 1], [j + 1, 1], [j - W, 1], [j + W, 1], [j - W - 1, 1.414], [j - W + 1, 1.414], [j + W - 1, 1.414], [j + W + 1, 1.414]]) {
          if (k < 0 || k >= N || !inside[k] || Math.abs((k % W) - jx) > 1) continue;
          if (d + s < dist[k] - 1e-3) { dist[k] = d + s; q.push(k); }
        }
      }
      for (const j of p.px) time[j] = clock + dist[j];
      clock += far;
    };
    body.forEach((p) => { run(p); clock += 14; });
    dots.forEach((p) => { clock += 30; run(p); });
    const total = Math.max(clock, 1);
    // Rims take the time of the nearest inked pixel.
    const near = new Int32Array(N).fill(-1);
    let front = [];
    for (let i = 0; i < N; i++) if (inside[i]) { near[i] = i; front.push(i); }
    for (let step = 0; step < o.spread && front.length; step++) {
      const next = [];
      for (const j of front) for (const k of [j - 1, j + 1, j - W, j + W]) if (k >= 0 && k < N && near[k] < 0) { near[k] = near[j]; next.push(k); }
      front = next;
    }
    const data = new Uint8Array(N * 4);
    for (let i = 0; i < N; i++) {
      const sd = (inside[i] ? inn[i] : -out[i]) / o.spread;
      data[i * 4] = Math.max(0, Math.min(255, Math.round((sd * 0.5 + 0.5) * 255)));
      data[i * 4 + 1] = near[i] >= 0 ? Math.round((time[near[i]] / total) * 250) : 255;
      data[i * 4 + 3] = 255;
    }
    return { w: W, h: H, data, aspect: W / H };
  };
})();
