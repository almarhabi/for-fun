/* Inkisar: what the light is asked to draw. Everything ends as n x n numbers, rows from the bottom up: how much light goes where.
   Light can only be moved, never added, so what a stroke gains is taken from the shadow around it. */
(function () {
  'use strict';
  const INK = window.INK, M = INK.M;

  function blur(a, n, r, times) { // box blur, three times is close to a Gaussian
    const b = new Float32Array(n * n), w = 2 * r + 1;
    for (let q = 0; q < (times || 3) * 2; q++) { // rows, written transposed, twice per pass
      for (let j = 0; j < n; j++) {
        const o = j * n; let s = a[o] * (r + 1); for (let i = 0; i < r; i++) s += a[o + Math.min(i, n - 1)];
        for (let i = 0; i < n; i++) { s += a[o + Math.min(i + r, n - 1)]; b[i * n + j] = s / w; s -= a[o + Math.max(i - r, 0)]; }
      }
      a.set(b);
    }
    return a;
  }
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  /* Coverage of whatever was drawn on a square canvas twice as fine. */
  function read(c, n, get) {
    const s = 2 * n, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, s, s).data, o = new Float32Array(n * n);
    get = get || ((k) => d[k + 3] / 255);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let a = 0; for (let v = 0; v < 2; v++) for (let u = 0; u < 2; u++) a += get((((n - 1 - j) * 2 + v) * s + i * 2 + u) * 4, d); o[j * n + i] = a / 4; }
    return o;
  }

  /* strokes: 0..1 coverage. o: floor = light left in the shadow, reach = width of the shadow, edge = the rim that stays plain daylight */
  function cast(strokes, n, o) {
    o = Object.assign({ floor: 0.10, reach: 0.075, edge: 0.10, full: 0 }, o);
    const m = Math.max(1, Math.round(n / 128)), k = n / m, lo = new Float32Array(k * k), out = new Float32Array(n * n); // the shadow is soft, so it is worked out on a small grid
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) lo[((j / m) | 0) * k + ((i / m) | 0)] += strokes[j * n + i] / (m * m);
    blur(lo, k, Math.max(1, Math.round(o.reach * k)), 3);
    let top = 0; for (const v of lo) top = Math.max(top, v); top = top || 1;
    let g = 0, f = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = M.clamp((i + 0.5) / m - 0.5, 0, k - 1), y = M.clamp((j + 0.5) / m - 0.5, 0, k - 1), a = Math.min(k - 2, x | 0), b = Math.min(k - 2, y | 0), u = x - a, v = y - b;
      const s = (lo[b * k + a] * (1 - u) + lo[b * k + a + 1] * u) * (1 - v) + (lo[(b + 1) * k + a] * (1 - u) + lo[(b + 1) * k + a + 1] * u) * v;
      const X = Math.abs(((i + 0.5) / n) * 2 - 1), Y = Math.abs(((j + 0.5) / n) * 2 - 1), rim = o.edge > 0 ? 1 - M.smooth(1 - 2 * o.edge, 1, Math.pow(Math.pow(X, 6) + Math.pow(Y, 6), 1 / 6)) : 1;
      const dark = Math.max(o.full, M.smooth(0.02, 0.40, s / top)) * rim, q = j * n + i;
      out[q] = 1 - (1 - o.floor) * dark; f += out[q]; g += strokes[q] = strokes[q] * (0.02 + 0.98 * M.smooth(0, 0.5, rim));
    }
    const A = g > 1e-6 ? (n * n - f) / g : 0; for (let q = 0; q < n * n; q++) out[q] += A * strokes[q];
    out.peak = A; return out;
  }

  /* One word, or a few, set as large as fits. */
  function write(text, font, n, o) {
    o = Object.assign({ fill: 0.86, tall: 0.80, fat: 0, dy: 0 }, o);
    const s = 2 * n, c = canvas(s, s), x = c.getContext('2d', { willReadFrequently: true }), px = 200; x.direction = 'rtl'; x.textAlign = 'center'; x.lineJoin = 'round'; x.fillStyle = x.strokeStyle = '#fff';
    const lines = String(text).split('\n'), at = (p) => { x.font = font.replace('$', p.toFixed(2)); return lines.map((l) => x.measureText(l)); };
    let m = at(px); const W = Math.max(...m.map((q) => q.actualBoundingBoxLeft + q.actualBoundingBoxRight)), lead = 0.92 * px * (o.lead || 1.2), H = m[0].actualBoundingBoxAscent + m[m.length - 1].actualBoundingBoxDescent + lead * (lines.length - 1);
    const k = Math.min((s * o.fill) / (W || 1), (s * o.tall) / (H || 1), o.max || 9), p = px * k; m = at(p); x.lineWidth = o.fat * s;
    let y = s / 2 - (H * k) / 2 + m[0].actualBoundingBoxAscent - o.dy * s;
    lines.forEach((l, i) => { const X = s / 2 + (m[i].actualBoundingBoxLeft - m[i].actualBoundingBoxRight) / 2; x.fillText(l, X, y); if (o.fat) x.strokeText(l, X, y); y += lead * k; });
    return c;
  }

  /* The pictures that travel with the page are plain grey PNG files, read here byte by byte: a canvas is not trusted with them,
     because some browsers blur what it gives back. Rows are handed over from the bottom up. */
  async function png(buf) {
    const v = new DataView(buf), u = new Uint8Array(buf), parts = []; let at = 8, w = 0, h = 0;
    while (at < u.length) { const n = v.getUint32(at), t = v.getUint32(at + 4); if (t === 0x49484452) { w = v.getUint32(at + 8); h = v.getUint32(at + 12); } else if (t === 0x49444154) parts.push(u.subarray(at + 8, at + 8 + n)); at += n + 12; }
    const o = new Float32Array(w * h);
    if (!window.DecompressionStream) { // an older browser: through a canvas after all
      const url = URL.createObjectURL(new Blob([buf], { type: 'image/png' })), im = new Image(); im.src = url; await im.decode(); URL.revokeObjectURL(url);
      const c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, w, h).data;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) o[(h - 1 - j) * w + i] = d[(j * w + i) * 4] / 255;
      return o;
    }
    const raw = new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    let up = new Uint8Array(w), row = new Uint8Array(w);
    for (let j = 0, q = 0; j < h; j++) {
      const f = raw[q++], to = (h - 1 - j) * w;
      for (let i = 0; i < w; i++) {
        const a = i ? row[i - 1] : 0, b = up[i], c = i ? up[i - 1] : 0; let p = f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : 0;
        if (f === 4) { const x = Math.abs(b - c), y = Math.abs(a - c), z = Math.abs(a + b - 2 * c); p = x <= y && x <= z ? a : y <= z ? b : c; }
        row[i] = raw[q++] + p; o[to + i] = row[i] / 255; // the array keeps the sum within a byte
      }
      const t = up; up = row; row = t;
    }
    return o;
  }

  INK.pictures = { blur, canvas, read, cast, write, png, word: (t, f, n, o) => cast(read(write(t, f, n, o), n), n, o) };
})();
