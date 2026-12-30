/* Inkisar: the visitor's pane. A word, a drawing or a photograph becomes a wish for light; the solver finds the glass. */
(function () {
  'use strict';
  const INK = window.INK, M = INK.M, P = INK.pictures, D = document, FONT = '$px "Inkisar Pen"', $ = (s) => D.querySelector(s);
  const LOOK = { floor: 0.07, reach: 0.09, edge: 0, full: 1 };

  /* Light is taken only as it is needed: a single dot must not drain the whole wall. */
  function thrifty(ink, n, o, most) { let a = 0; for (const v of ink) a += v; a /= n * n; const take = Math.min(1 - o.floor, (most * a) / Math.max(1e-6, 1 - a)); return P.cast(ink, n, Object.assign({}, o, { floor: 1 - take })); }

  /* A few words: the split into lines that lets the letters be largest. */
  function lines(t) {
    const w = t.split(' '); let best = [0, t];
    for (let k = 1; k <= Math.min(3, w.length); k++) {
      const goal = t.length / k, L = ['']; for (const x of w) { const c = L[L.length - 1]; if (c && L.length < k && c.length + x.length / 2 > goal) L.push(x); else L[L.length - 1] = c ? c + ' ' + x : x; }
      const s = Math.min(0.88 / (Math.max(...L.map((l) => l.length)) * 0.36), 0.80 / (L.length * 1.05)); if (s > best[0] * 1.06) best = [s, L.join('\n')];
    }
    return best[1];
  }

  INK.Yours = class {
    constructor(story, maker) {
      this.st = story; this.m = maker; this.n = story.mine.n; this.f = story.follow = new INK.Follow(story.mine, maker); this.how = 'write'; this.text = ''; this.ink = new Float32Array(this.n * this.n); this.any = false; this.photo = null; this.name = 'inkisar';
      const c = P.canvas(8, 8), x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, 4, 8); const d = x.getImageData(0, 0, 8, 8).data; this.blind = d[0] !== 255 || d[(7 * 8 + 7) * 4 + 3] !== 0 || d[(3 * 8 + 2) * 4 + 3] !== 255; // some browsers scramble what a page reads back from a canvas
    }
    /* the wish itself, n x n */
    wish(n) {
      if (this.how === 'photo' && this.photo) return this.tones(n);
      if (this.how === 'draw' && this.any) { let p = this.ink.slice(); for (let k = this.n; k > n; k >>= 1) p = INK.solver.half(p, k, k); return thrifty(p, n, LOOK, 13); }
      const t = lines(this.text || 'أنت'), long = t.replace(/\n/g, '').length; return P.word(t, FONT, n, Object.assign({ fill: 0.88, tall: 0.74, fat: long > 8 ? 0.004 : 0.001, lead: 1.02 }, LOOK));
    }
    async write(t, quick) { this.how = 'write'; this.text = t; await D.fonts.load('60px "Inkisar Pen"', t || 'أنت').catch(() => {}); this.f.want(this.wish(this.n), { sec: quick ? 1.1 : 1.7 }); }

    /* ------------------------------------------------------------- drawing */
    /* a: from, b: to, 0..1 with y up; r: half the width of the pen */
    line(a, b, r0, r1) {
      const n = this.n, I = this.ink, x0 = a[0] * n, y0 = a[1] * n, dx = b[0] * n - x0, dy = b[1] * n - y0, l = dx * dx + dy * dy, R = Math.max(r0, r1) * n + 1.5;
      const X0 = Math.max(0, Math.floor(Math.min(x0, x0 + dx) - R)), X1 = Math.min(n - 1, Math.ceil(Math.max(x0, x0 + dx) + R)), Y0 = Math.max(0, Math.floor(Math.min(y0, y0 + dy) - R)), Y1 = Math.min(n - 1, Math.ceil(Math.max(y0, y0 + dy) + R));
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const px = x + 0.5 - x0, py = y + 0.5 - y0, t = l > 0 ? M.sat((px * dx + py * dy) / l) : 0, d = Math.hypot(px - t * dx, py - t * dy), v = M.sat(M.mix(r0, r1, t) * n - d + 0.5), q = y * n + x; if (v > I[q]) I[q] = v; }
      this.any = true;
    }
    pen(p, first) { // a reed pen: slow is thick, quick is thin
      const now = performance.now(), L = this.last, r = (v) => M.clamp(0.0215 - 0.010 * v, 0.0105, 0.0215);
      if (first || !L) { this.last = { p, t: now, r: 0.017 }; this.line(p, p, 0.017, 0.017); }
      else { const d = Math.hypot(p[0] - L.p[0], p[1] - L.p[1]); if (d < 0.003) return; const v = d / Math.max(0.008, (now - L.t) / 1000), k = L.r + (r(v) - L.r) * 0.35; this.line(L.p, p, L.r, k); this.last = { p, t: now, r: k }; }
      this.how = 'draw'; this.f.want(this.wish(this.n), { live: true, fresh: !!first && !this.warm, rest: 10 }); this.warm = true;
    }
    wipe() { this.ink.fill(0); this.any = false; this.warm = false; this.last = null; this.how = 'draw'; this.f.want(new Float32Array(this.n * this.n).fill(1), { sec: 0.9 }); }

    /* ---------------------------------------------------------- photograph */
    async load(file) {
      const url = URL.createObjectURL(file), im = new Image(); im.decoding = 'async';
      try { im.src = url; await im.decode(); } catch (e) { URL.revokeObjectURL(url); return false; }
      const s = 512, c = P.canvas(s, s), x = c.getContext('2d', { willReadFrequently: true }), w = im.naturalWidth, h = im.naturalHeight, k = Math.min(w, h); x.fillStyle = '#000'; x.fillRect(0, 0, s, s); x.imageSmoothingQuality = 'high';
      x.drawImage(im, (w - k) / 2, h > w ? (h - k) * 0.35 : 0, k, k, 0, 0, s, s); URL.revokeObjectURL(url);
      this.photo = P.read(c, 256, (q, d) => (0.2126 * Math.pow(d[q] / 255, 2.2) + 0.7152 * Math.pow(d[q + 1] / 255, 2.2) + 0.0722 * Math.pow(d[q + 2] / 255, 2.2))); this.how = 'photo'; return true;
    }
    /* light where the photograph is light; its range is stretched, and details stand out a little from their surroundings */
    tones(n) {
      const m = 256; let p = Float32Array.from(this.photo, (v) => Math.pow(v, 1 / 2.2)); const wide = P.blur(p.slice(), m, 14, 3); for (let i = 0; i < p.length; i++) p[i] = p[i] + 0.55 * (p[i] - wide[i]);
      const s = Float32Array.from(p).sort(), lo = s[(s.length * 0.03) | 0], hi = s[(s.length * 0.985) | 0], o = new Float32Array(m * m);
      for (let i = 0; i < p.length; i++) o[i] = 0.045 + Math.pow(M.sat((p[i] - lo) / (hi - lo + 1e-4)), 1.9); let q = o; for (let k = m; k > n; k >>= 1) q = INK.solver.half(q, k, k);
      let a = 0; for (const v of q) a += v; a = q.length / a; for (let i = 0; i < q.length; i++) q[i] *= a; return q;
    }
    show(sec) { this.f.want(this.wish(this.n), { sec: sec || 1.7 }); }

    /* -------------------------------------------------------------- to keep */
    async mould() { const d = await this.m.ask({ p: this.wish(256), w: 256, h: 256, plan: [40, 40, 80], stl: { focus: 2.5, index: 1.49, size: 100, base: 4 } }); return { blob: new Blob([d.stl], { type: 'model/stl' }), name: 'inkisar-pane.stl', tall: d.tall }; }
    /* a photograph of the wall, taken with the same light as the page */
    async snap() {
      const st = this.st, gl = INK.gl, W = st.q.tier > 1 ? 1440 : 1080, H = Math.round(W * 1.25), w0 = st.W, h0 = st.H; st.follow.finish(); st.post.resize(W, H);
      const out = INK.target(W, H, 'rgba8'), s = Object.assign(st.mineState(), { win: [0.06, 0.04, 0.92, 1.24], rays: 0.55, motes: 0.8 }), cam = INK.camera([-0.78, 0.20, 5.4], [-0.78, 0.20, 0], 22, W, H, [-1.10, 0.02]);
      st.room.render(cam, st.mine, s, st.post, st.post.a); st.post.final(st.post.a, INK.grade({ exposure: 0.42, grain: 0.02 }), 1.7, out);
      const px = new Uint8Array(W * H * 4); out.bind(); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); out.free(); st.post.resize(w0, h0);
      const c = P.canvas(W, H), x = c.getContext('2d'), im = x.createImageData(W, H); for (let j = 0; j < H; j++) im.data.set(px.subarray((H - 1 - j) * W * 4, (H - j) * W * 4), j * W * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; x.putImageData(im, 0, 0);
      const u = W / 1080; await D.fonts.load('60px "Inkisar Pen"', 'انكسار').catch(() => {});
      x.direction = 'rtl'; x.textBaseline = 'alphabetic'; x.fillStyle = 'rgba(255,250,240,.94)'; x.shadowColor = 'rgba(30,30,44,.6)'; x.shadowBlur = 16 * u; x.textAlign = 'right'; x.font = `${68 * u}px "Inkisar Pen"`; x.fillText('انكسار', W - 64 * u, H - 74 * u); x.textAlign = 'left'; x.font = `${40 * u}px "Inkisar Pen"`; x.fillText('لم يُرسم. جمعه الضوء.', 64 * u, H - 78 * u);
      return new Promise((ok) => c.toBlob((b) => ok(b), 'image/jpeg', 0.93));
    }
  };
})();
