/* Inkisar: every sound is computed here, nothing is recorded.
   It follows the idea of the page. A blurred picture is light that has not come together yet; here the tones of a chord stand
   apart in the same way, and drift together as the light does. When the pane breaks there is no chord any more. */
(function () {
  'use strict';
  const INK = window.INK, M = INK.M, sm = M.smooth, sat = M.sat, TAU = Math.PI * 2, D3 = 146.832, LONG = 11.8;

  /* Every note is D times a ratio of small numbers. The 3:2 that Ibn Sahl's two lines never lose is the fifth all of it stands on. */
  const CHORD = {
    day: [3 / 2, 2, 5 / 2, 3, 15 / 4, 9 / 2, 6], pane: [5 / 6, 5 / 4, 5 / 3, 2, 5 / 2, 15 / 4, 5], fly: [2 / 3, 1, 2, 5 / 2, 10 / 3, 15 / 4, 5],
    law: [1, 3 / 2, 9 / 4, 27 / 8, 81 / 16, 243 / 32, 729 / 64], rain: [9 / 8, 27 / 16, 9 / 4, 8 / 3, 27 / 8, 4, 81 / 16], halt: [9 / 4, 27 / 8, 4, 81 / 16, 6, 243 / 32, 9],
    mine: [1, 3 / 2, 2, 5 / 2, 3, 10 / 3, 9 / 2], eye: [1, 3 / 2, 2, 9 / 4, 3, 5, 6],
  };
  const APART = [-215, 135, -100, 185, -160, 235, -130], LEVEL = [0.95, 0.9, 0.85, 0.66, 0.5, 0.34, 0.24]; // cents, when nothing is gathered
  const STEPS = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3]; // where a pen may sing

  // Deterministic, so that every visit hears the same water. 0..1
  const rng = (s) => () => (s = (s * 48271) % 2147483647) / 2147483647;

  /* ------------------------------------------------------------ small things */
  /* A bubble closing under water: a short tone that climbs as it shrinks (Minnaert 1933, van den Doel 2005). The buffer is a loop. */
  function bubble(o, sr, at, f, a, rise) {
    const n = o.length, d = 0.043 * f + 0.0014 * Math.pow(f, 1.5), len = Math.min(n, ((6.5 / d) * sr) | 0), q = Math.exp(-d / sr); let p = 0, e = a, k = at | 0;
    for (let i = 0; i < len; i++) { p += (TAU * f * (1 + (rise * d * i) / sr)) / sr; o[k] += e * Math.sin(p) * (i < 20 ? i / 20 : 1); e *= q; if (++k >= n) k = 0; }
  }
  /* A piece of glass, struck: a few tones that do not agree with each other. */
  const GLASS = [1, 1.59, 2.31, 3.07, 4.43, 5.62];
  function tink(out, sr, t, f, a, dec, pan, r, loop) {
    const [L, R] = out, n = L.length, s = (t * sr) | 0, gl = a * Math.cos(((pan + 1) * Math.PI) / 4), gr = a * Math.sin(((pan + 1) * Math.PI) / 4);
    for (let j = 0; j < 6; j++) {
      const w = (TAU * f * GLASS[j] * (0.97 + 0.06 * r())) / sr, q = Math.exp(-(1 + 0.8 * j) / (dec * sr)), c1 = 2 * q * Math.cos(w), c2 = -q * q, g = (0.5 + 0.5 * r()) / (1 + 0.55 * j); if (w > 2.5) break;
      let m = ((7 * dec * sr) / (1 + 0.8 * j)) | 0, y0 = 0, y1 = g * q * Math.sin(w); if (!loop) m = Math.min(m, n - s);
      for (let i = 0; i < m; i++) { const v = i < 12 ? (y0 * i) / 12 : y0, k = loop ? (s + i) % n : s + i; L[k] += v * gl; R[k] += v * gr; const y = c1 * y1 + c2 * y0; y0 = y1; y1 = y; }
    }
  }
  /* Moving air: noise between two edges that travel from f0 to f1 */
  function puff(out, sr, t, len, f0, f1, a, p0, p1, r, shape) {
    const [L, R] = out, s = (t * sr) | 0, m = Math.min(L.length - s, (len * sr) | 0); let l1 = 0, l2 = 0, l3 = 0, k1 = 0, k2 = 0, e = 0, to = 0, gl = 0.7, gr = 0.7;
    for (let i = 0; i < m; i++) {
      if (!(i & 31)) { const u = i / m, f = f0 * Math.pow(f1 / f0, u), p = p0 + (p1 - p0) * u; k1 = 1 - Math.exp((-TAU * f) / sr); k2 = 1 - Math.exp((-TAU * f * 0.33) / sr); to = a * shape(u); gl = Math.cos(((p + 1) * Math.PI) / 4); gr = Math.sin(((p + 1) * Math.PI) / 4); }
      e += (to - e) * 0.02; const w = r() * 2 - 1; l1 += (w - l1) * k1; l2 += (l1 - l2) * k1; l3 += (l2 - l3) * k2; const v = (l2 - l3) * e; L[s + i] += v * gl; R[s + i] += v * gr;
    }
  }
  /* A soft body: a low tone that sinks */
  function thud(out, sr, t, f0, f1, a, dec) {
    const [L, R] = out, s = (t * sr) | 0, m = Math.min(L.length - s, (dec * 6 * sr) | 0); let p = 0;
    for (let i = 0; i < m; i++) { const u = i / sr; p += (TAU * (f1 + (f0 - f1) * Math.exp((-u * 5) / dec))) / sr; const v = a * Math.exp(-u / dec) * (Math.sin(p) + 0.25 * Math.sin(2 * p)) * Math.min(1, i / 40); L[s + i] += v; R[s + i] += v; }
  }

  /* ----------------------------------------------------------- longer things */
  const make = {
    pink(sr, sec, seed) { // loops without a seam: its tail is folded into its beginning
      const n = (sec * sr) | 0, x = (0.5 * sr) | 0, r = rng(seed), a = new Float32Array(n + x); let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < n + x; i++) { const w = r() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; a[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16; }
      const o = a.slice(0, n); for (let i = 0; i < x; i++) { const k = i / x; o[i] = a[i] * Math.sqrt(k) + a[n + i] * Math.sqrt(1 - k); } return o;
    },
    hall(sr, sec, seed) { // plaster and tiles: close walls first, then a tail that loses its brightness
      const n = (sec * sr) | 0, r = rng(seed), o = new Float32Array(n); let lp = 0;
      for (let i = 0; i < n; i++) { const t = i / sr, k = 0.85 * Math.exp(-t * 1.9) + 0.06; lp += (r() * 2 - 1 - lp) * k; o[i] = lp * Math.exp(-t * 2.3) * Math.min(1, t / 0.018) * (0.5 / Math.sqrt(k)); }
      for (const [t, g] of [[0.011, 0.55], [0.017, -0.42], [0.029, 0.40], [0.041, -0.30], [0.067, 0.22]]) { const p = ((t + 0.0021 * (seed % 5)) * sr) | 0; for (let i = 0; i < 40; i++) o[p + i] += g * Math.exp(-i / 7) * r(); }
      return o;
    },
    water(sr, sec, seed) { // a pool, lapping against its edge
      const n = (sec * sr) | 0, o = new Float32Array(n), r = rng(seed), W = [1, 2, 3, 5].map((k) => [k, r() * TAU]);
      for (let k = 0; k < sec * 60; k++) { const u = r(); let s = 0; for (const [q, p] of W) s += Math.sin(TAU * q * u + p); if (r() > 0.32 + 0.20 * s) continue; const b = r(); bubble(o, sr, u * n, 360 * Math.pow(8, 0.5 * b + 0.5 * b * r()), 0.03 + 0.40 * Math.pow(r(), 4), 0.02 + 0.16 * r()); }
      return o;
    },
    rain(sr, sec, seed) { // a curtain of noise, and in front of it the drops you can tell apart
      const n = (sec * sr) | 0, x = (0.4 * sr) | 0, r = rng(seed), a = new Float32Array(n + x), hp = 1 - Math.exp((-TAU * 500) / sr), k = 1 - Math.exp((-TAU * 5200) / sr); let lo = 0, l = 0;
      for (let i = 0; i < n + x; i++) { const w = r() * 2 - 1; l += (w - l) * k; lo += (l - lo) * hp; a[i] = (l - lo) * 0.16; }
      const o = a.slice(0, n); for (let i = 0; i < x; i++) { const q = i / x; o[i] = a[i] * Math.sqrt(q) + a[n + i] * Math.sqrt(1 - q); }
      for (let i = 0; i < sec * 170; i++) bubble(o, sr, r() * n, 1500 * Math.pow(5, r()), 0.015 + 0.13 * Math.pow(r(), 5), 0.05);
      for (let i = 0; i < sec * 7; i++) bubble(o, sr, r() * n, 520 * Math.pow(4, r()), 0.04 + 0.16 * r() * r(), 0.10 + 0.1 * r());
      return o;
    },
    spark(sr, sec, seed) { // points of light: a few very high tones, far apart
      const n = (sec * sr) | 0, out = [new Float32Array(n), new Float32Array(n)], r = rng(seed), S = [6, 27 / 4, 8, 9, 10, 12, 27 / 2, 15, 18];
      for (let i = 0; i < sec * 3.4; i++) { const f = D3 * 2 * S[(r() * 8.99) | 0], w = (TAU * f) / sr, s = (r() * n) | 0, d = 0.10 + 0.34 * r(), a = 0.05 + 0.15 * r() * r(), p = r() * 1.5, gl = Math.cos(p), gr = Math.sin(p), m = (d * 6 * sr) | 0; for (let k = 0; k < m; k++) { const v = a * Math.exp(-k / (d * sr)) * Math.sin(w * k) * Math.min(1, k / 90), q = (s + k) % n; out[0][q] += v * gl; out[1][q] += v * gr; } }
      return out;
    },
    heart(sr) { // behind closed lids
      const n = (1.16 * sr) | 0, out = [new Float32Array(n), new Float32Array(n)], r = rng(77);
      thud(out, sr, 0.01, 92, 54, 0.75, 0.075); puff(out, sr, 0.005, 0.10, 300, 190, 0.8, 0, 0, r, (u) => Math.sin(Math.PI * Math.sqrt(u))); thud(out, sr, 0.33, 112, 66, 0.44, 0.055); puff(out, sr, 0.325, 0.08, 380, 240, 0.55, 0, 0, r, (u) => Math.sin(Math.PI * Math.sqrt(u)));
      return out;
    },
    bump(sr) { // a bird against a window, long ago
      const n = (3 * sr) | 0, out = [new Float32Array(n), new Float32Array(n)], r = rng(5); thud(out, sr, 0.0, 190, 84, 0.5, 0.075); puff(out, sr, 0, 0.16, 900, 260, 0.9, 0, 0, r, (u) => (1 - u) * (1 - u)); tink(out, sr, 0.002, 587, 0.09, 0.55, -0.15, r); tink(out, sr, 0.004, 941, 0.05, 0.42, 0.2, r);
      for (let i = 0; i < 5; i++) puff(out, sr, 0.10 + 0.085 * i, 0.08, 1600, 900, 0.20 * (1 - i / 6), 0.1, 0.4, r, (u) => Math.sin(Math.PI * u)); return out;
    },
    /* The breaking, from the blow to the empty room, on the clock of the picture: cracks until 0.95, then the pieces drift and sing,
       wings from 3.4, glass on the floor from 7.2, silence at 10.8 */
    *breaking(sr) {
      const n = (LONG * sr) | 0, out = [new Float32Array(n), new Float32Array(n)], r = rng(2026), arc = (u) => Math.sin(Math.PI * u), hit = (u) => Math.pow(1 - u, 3);
      thud(out, sr, 0, 240, 92, 0.55, 0.05); puff(out, sr, 0, 0.05, 7000, 2500, 1.3, 0, 0, r, hit); for (let i = 0; i < 6; i++) tink(out, sr, 0.002 + 0.004 * i, 1300 + 2700 * r(), 0.13, 0.05 + 0.16 * r(), r() - 0.5, r); yield;
      for (let i = 0; i < 90; i++) { const u = r(), t = 0.03 + 0.86 * Math.pow(u, 0.72); tink(out, sr, t, 2400 + 4600 * r(), 0.03 + 0.11 * r() * r(), 0.008 + 0.028 * r(), (r() * 2 - 1) * (0.2 + 0.6 * u), r); if (r() < 0.4) puff(out, sr, t, 0.012, 8000, 3000, 0.45, 0, 0, r, hit); } yield;
      thud(out, sr, 0.94, 96, 40, 0.55, 0.30); puff(out, sr, 0.93, 1.5, 420, 2600, 0.34, 0, 0, r, (u) => sm(0, 0.12, u) * Math.pow(1 - u, 1.6)); puff(out, sr, 0.945, 0.35, 9000, 2600, 0.75, 0, 0, r, hit); yield;
      for (let i = 0; i < 100; i++) { const u = r(), t = 0.95 + 1.5 * u * u, f = 620 * Math.pow(6.5, r()); tink(out, sr, t, f, (0.03 + 0.11 * r() * r()) * (1 - 0.55 * u), 0.06 + (420 / f) * (0.2 + 0.7 * r()), (r() * 2 - 1) * 0.9, r); if (i % 34 === 33) yield; }
      for (let i = 0; i < 22; i++) { // turning in the air, each piece catches the sun and sings
        const t = 1.3 + 4.0 * r(), len = 1.3 + 1.5 * r(), f = D3 * [4, 5, 20 / 3, 15 / 2, 8, 10, 40 / 3][(r() * 6.99) | 0], w = (TAU * f) / sr, w2 = (TAU * (2.2 + 4 * r())) / sr, a = 0.020 + 0.024 * r(), p = r() * 1.5, gl = Math.cos(p), gr = Math.sin(p), s = (t * sr) | 0, m = Math.min(n - s, (len * sr) | 0);
        for (let k = 0; k < m; k++) { const e = Math.sin((Math.PI * k) / m), v = a * e * e * (0.6 + 0.4 * Math.sin(w2 * k)) * (Math.sin(w * k) + 0.18 * Math.sin(2.003 * w * k)); out[0][s + k] += v * gl; out[1][s + k] += v * gr; }
      } yield;
      for (let i = 0; i < 44; i++) tink(out, sr, 2.5 + 1.8 * Math.pow(i / 44, 0.8) + 0.05 * r(), D3 * 4 * Math.pow(2, (i / 44) * 1.9), 0.012 + 0.018 * r(), 0.09, (r() * 2 - 1) * 0.6 * (1 - i / 50), r); yield; // the light finds its place again
      // the downward strokes come when the picture's wings do: 5.4 (T - 3.4) + 0.5 (T - 5.6) passes a half turn
      for (let k = 0; k < 7; k++) {
        const h = Math.PI + TAU * k, t = h < 11.88 ? 3.4 + h / 5.4 : (h + 18.36 + 2.8) / 5.9, a = [0.16, 0.5, 0.95, 1.1, 0.95, 0.6, 0.22][k], p = [0, -0.04, -0.12, -0.3, -0.55, -0.78, -0.9][k];
        puff(out, sr, t - 0.24, 0.50, 210, 780, 1.05 * a, p, p - 0.08, r, (u) => arc(u) * arc(u)); for (let i = 0; i < 5; i++) puff(out, sr, t - 0.12 + 0.035 * i, 0.06, 2600, 1500, 0.24 * a, p - 0.2, p + 0.2, r, arc); puff(out, sr, t + 0.30, 0.30, 700, 1500, 0.26 * a, p, p, r, arc);
      } yield;
      for (let i = 0; i < 60; i++) { // on the floor
        const h1 = r(), cy = r() - 0.5, t = 6.1 + 0.9 * h1 + 0.5 * sat(0.5 + cy) + Math.sqrt((1.72 + cy) / 1.35) - 0.35, big = Math.pow(r(), 2), f = 3600 / (1 + 3.2 * big), p = (r() * 2 - 1) * 0.8;
        tink(out, sr, t, f * (0.9 + 0.2 * r()), 0.05 + 0.15 * big, 0.03 + 0.12 * big + 0.03 * r(), p, r); puff(out, sr, t, 0.03 + 0.05 * big, 6500, 2400, 0.22 + 0.4 * big, p, p, r, hit);
        for (let b = 0, u = t; b < 3 + 4 * big; b++) { u += 0.03 + 0.10 * r(); if (u < LONG - 0.4) tink(out, sr, u, f * (1.3 + 1.6 * r()), 0.04 * (1 - b / 9) * (0.4 + r()), 0.02 + 0.05 * r(), p + 0.4 * (r() - 0.5), r); } if (i % 20 === 19) yield;
      }
      thud(out, sr, 8.3, 70, 44, 0.16, 0.6); let top = 0; for (const c of out) for (let i = 0; i < n; i++) { const v = (c[i] = 0.92 * Math.tanh(c[i] * 1.25)), a = v < 0 ? -v : v; if (a > top) top = a; }
      for (const c of out) { const e = (0.35 * sr) | 0; for (let i = 0; i < e; i++) c[n - 1 - i] *= i / e; } return out;
    },
  };

  /* ------------------------------------------------------------------- mixer */
  INK.Sound = class {
    constructor() { this.on = false; this.ready = false; this.wave = new Float32Array(1024); this.wait = 0; this.v = 0; this.lastT = 0; this.run = null; this.pen = null; this.beat = 0; this.k = 0; this.was = 0; this.phase = 0; }
    // The slow part is done before anyone presses anything, a slice at a time. Asked twice, done once.
    prepare(sr) { return (this.job = this.job || this.cook(sr || 44100)); }
    async cook(sr) {
      this.sr = sr; const R = {}, rest = () => new Promise((r) => setTimeout(r, 0));
      for (const [k, f] of [['pL', () => make.pink(sr, 8.3, 11)], ['pR', () => make.pink(sr, 9.1, 29)], ['wL', () => make.water(sr, 10.7, 5)], ['wR', () => make.water(sr, 11.9, 13)], ['rL', () => make.rain(sr, 7.3, 17)], ['rR', () => make.rain(sr, 8.1, 23)], ['iL', () => make.hall(sr, 2.6, 71)], ['iR', () => make.hall(sr, 2.6, 97)], ['spark', () => make.spark(sr, 9.7, 41)], ['heart', () => make.heart(sr)], ['bump', () => make.bump(sr)]]) { R[k] = f(); await rest(); }
      for (const g = make.breaking(sr); ;) { const s = g.next(); await rest(); if (s.done) { R.tape = s.value; break; } }
      R.back = R.tape.map((c) => c.slice().reverse()); return (this.raw = R);
    }
    buf(...ch) { const n = Math.min(...ch.map((c) => c.length)), b = this.ctx.createBuffer(ch.length, n, this.sr); ch.forEach((c, i) => b.copyToChannel(c.length === n ? c : c.subarray(0, n), i)); return b; }
    async start(ctx) {
      this.on = true; if (this.ctx) { this.wake(); this.enable(true); return; }
      if (!ctx) {
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older browsers */ }
        const C = window.AudioContext || window.webkitAudioContext; ctx = new C({ latencyHint: 'interactive' }); if (ctx.resume) ctx.resume(); // inside the click
      }
      this.ctx = ctx; await this.prepare(ctx.sampleRate); this.build(); this.enable(this.on); // it may have been switched off again meanwhile
    }
    gain(v, to) { const g = this.ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
    filt(type, f, q, to, g) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (g != null) b.gain.value = g; if (to) b.connect(to); return b; }
    pan(v, to) { const c = this.ctx; if (!c.createStereoPanner) return this.gain(1, to); const p = c.createStereoPanner(); p.pan.value = v; p.connect(to); return p; }
    loop(b, to, rate) { const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate || 1; s.connect(to); s.start(0, this.fixed ? 0 : Math.random() * b.duration); return s; }
    osc(wave, f, to) { const o = this.ctx.createOscillator(); if (wave) o.setPeriodicWave(wave); o.frequency.value = f; o.connect(to); o.start(); return o; }
    play(b, to, rate, when) { const s = this.ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate || 1; s.connect(to); s.start(when || 0); return s; }

    build() {
      const c = this.ctx, R = this.raw, N = (this.n = {}), wave = (h) => c.createPeriodicWave(new Float32Array(h.length), new Float32Array(h));
      N.master = this.gain(0); const lim = c.createDynamicsCompressor(); lim.threshold.value = -12; lim.knee.value = 8; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.20;
      const trim = this.gain(0.88); N.master.connect(this.filt('highpass', 32, 0.7, lim)); lim.connect(trim); trim.connect(c.destination); N.scope = c.createAnalyser(); N.scope.fftSize = 2048; trim.connect(N.scope);
      // the visitor's lids: closed, they keep out the light and the treble; only the heart is on this side of them
      N.lids = this.filt('lowpass', 300, 0.5, N.master); N.heart = this.gain(0, N.master); this.loop(this.buf(...R.heart), N.heart);
      const out = N.lids, same = c.sampleRate === this.sr, ir = same ? [R.iL, R.iR] : [71, 97].map((s) => make.hall(c.sampleRate, 2.6, s)), irB = c.createBuffer(2, ir[0].length, c.sampleRate); ir.forEach((d, i) => irB.copyToChannel(d, i)); // a convolver takes only the device's own rate
      N.wet = c.createConvolver(); N.wet.buffer = irB; N.wet.connect(this.filt('highpass', 120, 0.6, this.gain(0.9, out))); const wet = N.wet, pink = this.buf(R.pL, R.pR);

      // water: bubbles, the slap at the edge, and the wake of a hand
      N.water = this.gain(0, out); N.water.connect(this.gain(0.35, wet)); N.waterS = [this.loop(this.buf(R.wL, R.wR), this.filt('peaking', 900, 0.6, N.water, 2))];
      N.lapG = this.gain(0.27, N.water); const lap = this.filt('lowpass', 520, 0.5, this.filt('highpass', 120, 0.5, N.lapG)); N.waterS.push(this.loop(pink, lap, 0.8)); for (const [f, g] of [[0.13, 0.12], [0.21, 0.09], [0.34, 0.055]]) this.osc(null, f, this.gain(g, N.lapG.gain));
      N.wake = this.gain(0, out); N.wakeF = this.filt('bandpass', 900, 0.7, N.wake); this.loop(pink, N.wakeF, 1.2); N.wakeB = this.gain(1.3, N.wake); this.loop(this.buf(R.wR, R.wL), N.wakeB, 1.6);
      N.drops = this.gain(0.9, out); N.drops.connect(this.gain(0.5, wet));

      // rain
      N.rain = this.gain(0); N.rainF = this.filt('lowpass', 9000, 0.4, out); N.rain.connect(N.rainF); N.rain.connect(this.gain(0.12, wet)); N.rainS = [this.loop(this.buf(R.rL, R.rR), N.rain), this.loop(this.buf(R.rR, R.rL), this.gain(0.6, N.rain), 0.71)];
      N.air = this.gain(0, out); this.loop(pink, this.filt('lowpass', 340, 0.4, N.air), 0.6);
      N.spark = this.gain(0, out); N.spark.connect(this.gain(0.9, wet)); this.loop(this.buf(...R.spark), N.spark);

      /* seven wet fingers on the rims of seven glasses */
      const rim = wave([0, 1, 0.085, 0.05, 0.012, 0.008]); N.chord = this.gain(1, out); N.chord.connect(this.gain(0.95, wet)); N.inner = this.gain(0, N.master); N.chord.connect(N.inner);
      N.tone = APART.map((a, i) => { const g = this.gain(0, this.pan([-0.35, 0.3, -0.1, 0.55, -0.6, 0.2, -0.3][i], N.chord)), f = D3 * CHORD.day[i]; return { g, a: this.osc(rim, f, g), b: this.osc(rim, f, g) }; });
      N.rub = this.gain(0, N.chord); this.loop(pink, this.filt('bandpass', 2300, 1.4, N.rub), 1.1);
      N.flow = this.gain(0, out); N.flow.connect(this.gain(0.5, wet)); N.flowF = this.filt('bandpass', 5200, 0.9, N.flow); this.loop(pink, N.flowF, 1.5); // light on its way somewhere

      // two strings, as long as Ibn Sahl's two lines
      const gut = wave([0, 1, 0.62, 0.40, 0.23, 0.15, 0.085, 0.05, 0.03, 0.018, 0.01]); N.two = this.gain(0, out); N.two.connect(this.gain(0.5, wet));
      N.str = [-0.3, 0.3].map((p) => { const g = this.gain(0.22, this.pan(p, N.two)), f = this.filt('lowpass', 900, 0.3, g); return { g, f, o: this.osc(gut, 220, f), q: this.osc(gut, 220, f) }; });
      // the angle at which a ray leaves the drop
      N.ray = this.gain(0, out); N.ray.connect(this.gain(0.7, wet)); N.rayO = [this.osc(rim, 440, N.ray), this.osc(rim, 440, N.ray)];
      // a pen of light
      N.pen = this.gain(0, out); N.pen.connect(this.gain(0.8, wet)); N.penO = [this.osc(rim, 440, N.pen), this.osc(rim, 440, N.pen)];
      // the breaking
      N.tape = this.gain(1.0, out); N.tape.connect(this.gain(0.55, wet)); this.tapes = [this.buf(...R.tape), this.buf(...R.back)]; this.bumpB = this.buf(...R.bump); this.ready = true;
    }
    enable(v) { this.on = v; if (!this.ctx || !this.n) return; const t = this.ctx.currentTime, g = this.n.master.gain; g.cancelScheduledValues(t); g.setTargetAtTime(v ? 1 : 0, t, v ? 0.35 : 0.12); }
    // A call, an assistant or another app can take the sound away; the next touch brings it back.
    wake() { const c = this.ctx; if (this.on && c && c.state !== 'running' && c.state !== 'closed') c.resume().catch(() => {}); }
    suspend(v) { if (this.ctx && this.ctx.state !== 'closed') (v ? this.ctx.suspend() : this.ctx.resume()).catch(() => {}); }
    scope() { if (this.ready) this.n.scope.getFloatTimeDomainData(this.wave); return this.wave; }

    /* ------------------------------------------------------ one call per frame */
    set(st, c, dt, o) {
      if (!this.ready) return; this.phase += dt; this.wait += dt; const w = st.w; if (w.drop) { this.drop(w.drop); w.drop = null; } if (this.wait < 0.03) return; dt = this.wait; this.wait = 0;
      const N = this.n, t = this.ctx.currentTime, to = (p, v, tau) => p.setTargetAtTime(v, t, tau || 0.1), T = st.br.T, time = this.phase, lid = o.lid, between = (a, b, d, e) => sm(a, b, c) * (1 - sm(d, e, c));
      const pool = 1 - sm(0.93, 1.0, c), room = between(0.95, 1.03, 2.95, 3.03), lab = between(2.97, 3.06, 3.93, 4.02), rain = between(3.93, 4.05, 4.94, 5.02), mine = between(4.98, 5.06, 5.94, 6.0), eye = sm(5.98, 6.08, c), wet = Math.max(pool, eye), rate = c < 3 ? w.rate == null ? 1 : w.rate : 1;
      to(N.lids.frequency, 260 * Math.pow(76, lid), 0.09); to(N.heart.gain, 0.85 * Math.pow(1 - lid, 2) * (1 - 0.6 * o.foot), 0.25); to(N.inner.gain, 0.42 * (1 - lid) * sm(6.6, 6.9, c), 0.4); // the light goes on writing behind them

      // water; when it is told to stop, it runs down like a record
      to(N.water.gain, 0.78 * wet * Math.sqrt(rate) * (1 - 0.4 * o.foot), 0.25); for (const s of N.waterS) to(s.playbackRate, Math.max(0.05, rate) * (s === N.waterS[1] ? 0.8 : 1), 0.22);
      to(N.wake.gain, 0.42 * w.stir * wet * rate, 0.08); to(N.wakeF.frequency, 500 + 1500 * w.stir, 0.1);
      const stop = st.rn.stop; to(N.rain.gain, 0.52 * rain * Math.pow(1 - stop, 0.7), 0.12); N.rainS.forEach((s, i) => to(s.playbackRate, M.mix(1, 0.06, stop) * (i ? 0.71 : 1), 0.1)); to(N.rainF.frequency, M.mix(9500, 1500, stop), 0.15);
      to(N.air.gain, 0.10 * Math.max(room, mine, 0.5 * lab, rain), 0.4); to(N.spark.gain, 0.05 + 0.10 * wet * rate + 0.10 * room * (T > 0 ? 0 : 1) + 0.75 * rain * stop + 0.10 * mine, 0.4);

      /* the chord: which one, how loud, and how far its light has gathered */
      let name = 'day', level = 0, focus = 1, bend = 0; const L = st.lb;
      if (c < 1.0) { level = sm(0.02, 0.5, w.t) * (0.62 + 0.38 * (1 - rate)) * (1 - 0.35 * sm(0.75, 0.95, c)); focus = w.t * (1 - 0.8 * w.stir); }
      else if (c < 3.0) {
        if (T <= 0) { const f = c < 1.2 ? 0 : sat(st.br.d / 1.8); name = 'pane'; focus = f * f * (3 - 2 * f); level = 0.20 + 0.70 * focus; bend = 55 * st.sw.a; }
        else { name = 'fly'; level = 0.85 * sm(4.4, 6.6, T) * (1 - sm(9.3, 10.7, T)); focus = sm(4.2, 6.4, T); }
      } else if (c < 3.985) { const B = between(3.39, 3.47, 3.68, 3.73), C = sm(3.70, 3.77, c); name = 'law'; level = 0.72 * B + 0.34 * C * (1 - sm(3.90, 3.96, c)); focus = Math.max(C, 0.30 + 0.45 * sm(3.55, 3.62, c) + 0.35 * L.push * (0.7 + 0.3 * Math.cos(L.handX * 3))); }
      else if (c < 5.0) { name = stop > 0.5 ? 'halt' : 'rain'; level = 0.45 + 0.35 * stop; focus = 0.75 + 0.25 * stop; }
      else if (c < 6.0) { const F = st.follow, u = F && F.moving ? sm(0.35, 1, F.age / F.dur) : 1; name = 'mine'; focus = u; level = 0.42 + 0.30 * u; }
      else { name = 'eye'; level = 0.62 * (1 - 0.45 * o.foot); focus = 1 - 0.5 * st.eye.shut; bend = 38 * st.eye.g[0] + 22 * st.eye.g[1]; }
      if (!o.entered && lid < 0.02) level = 0;
      const notes = CHORD[name], x = 1 - focus;
      N.tone.forEach((v, i) => {
        const f = D3 * notes[i] * Math.pow(2, (APART[i] * x * (0.85 + 0.3 * Math.sin(time * (0.31 + 0.07 * i) + i)) + bend) / 1200), g = 0.078 * LEVEL[i] * level * (0.62 + 0.38 * Math.sin(time * (0.23 + 0.061 * i) + 2.1 * i)); // each finger presses and lets go
        to(v.a.frequency, f * 0.9991, 0.16); to(v.b.frequency, f * 1.0012, 0.16); to(v.g.gain, g, T > 0 && T < 1 ? 0.05 : 0.30);
      });
      to(N.rub.gain, 0.030 * level * (0.5 + 0.5 * Math.sin(time * 1.9)), 0.2); const F = st.follow, m = F && F.moving ? Math.sin(Math.PI * sat(F.age / F.dur)) : 0; to(N.flow.gain, 0.16 * mine * m, 0.08); to(N.flowF.frequency, 3200 + 3600 * m, 0.1);

      // Ibn Sahl's lines. However the ray is tilted, one string stays a fifth above the other
      const A = between(3.05, 3.10, 3.37, 3.41), low = 540 * Math.sin(Math.max(0.14, Math.abs(L.tilt))); to(N.two.gain, 0.20 * A, 0.15);
      N.str.forEach((s, i) => { const f = low * (i ? 1.5 : 1); to(s.o.frequency, f * 1.0007, 0.03); to(s.q.frequency, f * 0.9991, 0.03); });
      if (A > 0.4) { this.beat -= dt; if (this.beat < 0) { this.beat = [0.62, 0.62, 1.9][this.k]; if (this.k !== 1) this.pluck(0); if (this.k !== 0) this.pluck(1); this.k = (this.k + 1) % 3; } } else { this.beat = 0.25; this.k = 0; }

      // the ray that leaves the drop climbs with its angle, and cannot climb past 42 degrees
      const C = between(3.765, 3.80, 3.915, 3.94), b = L.ray, turn = ((4 * Math.asin(b / 1.333) - 2 * Math.asin(b)) * 180) / Math.PI, near = Math.exp(-Math.pow((42 - turn) / 3.2, 2)), rf = D3 * 2 * Math.pow(2, (turn / 42) * 1.585);
      N.rayO.forEach((q, i) => to(q.frequency, rf * (i ? 1.0016 : 0.9988), 0.05)); to(N.ray.gain, 0.085 * C, 0.12); if (C > 0) to(N.spark.gain, 0.05 + 0.85 * near * C, 0.15);

      const P = this.pen, live = P && time - P.t < 0.09 ? 1 : 0; if (P) { const q = sat(P.y) * 12.99, f = D3 * 2 * STEPS[(q | 0) % 5] * Math.pow(2, Math.floor((q | 0) / 5)); N.penO.forEach((z, i) => to(z.frequency, f * (i ? 1.0014 : 0.9989), 0.03)); } to(N.pen.gain, live * (0.035 + 0.05 * sat(P ? P.v / 2 : 0)), live ? 0.05 : 0.22);
      if (c >= 1.548 && this.was < 1.548 && this.was > 1.2 && T <= 0) { const g = this.gain(0.62, out(this)); g.connect(this.gain(1.1, N.wet)); this.play(this.bumpB, g); } this.was = c; // it happened one morning
      this.spin(c > 0.98 && c < 3.02 ? T : 0, t);
    }
    /* The tape runs with the picture: faster when the page is pushed on, backwards when it is pulled back */
    spin(T, t) {
      const el = t - (this.lastAt || t); if (el > 0) this.v += ((T - this.lastT) / el - this.v) * 0.45; this.lastAt = t; this.lastT = T; let r = this.run;
      if (r && T >= INK.Story.END - 0.02) { this.run = null; return; } // let the room ring
      const on = T > 0.0005 && T < INK.Story.END - 0.02, dir = this.v < -0.05 ? -1 : 1, rate = M.clamp(Math.abs(this.v), 0.35, 6), pos = r ? r.at + r.dir * r.rate * (t - r.t) : 0;
      if (r && (!on || r.dir !== dir || Math.abs(pos - T) > 0.35)) { r.g.gain.setTargetAtTime(0, t, 0.025); r.s.stop(t + 0.2); r = this.run = null; if (!on) this.v = 0; }
      if (!on) return;
      if (!r) { const g = this.gain(0, this.n.tape), b = this.tapes[dir < 0 ? 1 : 0], s = this.ctx.createBufferSource(), k = T < 0.12 ? 1 : rate; s.buffer = b; s.playbackRate.value = k; s.connect(g); g.gain.setTargetAtTime(1, t, 0.003); s.start(t, dir > 0 ? T : Math.max(0, b.duration - T)); this.run = { s, g, dir, rate: k, at: T, t }; return; }
      r.at = pos; r.t = t; r.rate = rate * (1 + M.clamp((T - pos) * r.dir * 1.5, -0.15, 0.15)); r.s.playbackRate.setTargetAtTime(r.rate, t, 0.02);
    }
    pluck(i) { const s = this.n.str[i], t = this.ctx.currentTime, g = s.g.gain, f = s.f.frequency; g.cancelScheduledValues(t); g.setTargetAtTime(1, t, 0.004); g.setTargetAtTime(0.22, t + 0.03, 0.62); f.cancelScheduledValues(t); f.setTargetAtTime(4200, t, 0.003); f.setTargetAtTime(700, t + 0.02, 0.30); }
    /* a finger into the water, at a place on its surface */
    drop(p) {
      if (!this.ready || !this.on) return; const c = this.ctx, sr = this.sr; if (!this.plops) this.plops = [0, 1, 2, 3].map((k) => { const r = rng(300 + 7 * k), o = new Float32Array((0.5 * sr) | 0); bubble(o, sr, 0.012 * sr, 430 + 90 * k, 0.55, 0.42); bubble(o, sr, (0.05 + 0.02 * k) * sr, 820 + 160 * k, 0.24, 0.3); for (let i = 0; i < 7; i++) bubble(o, sr, (0.03 + 0.2 * r()) * sr, 900 + 2400 * r(), 0.05 + 0.08 * r(), 0.12); for (let i = 0; i < 0.03 * sr; i++) o[i] += (r() - 0.5) * 0.10 * Math.exp(-i / (0.006 * sr)); return this.buf(o); });
      this.play(this.plops[(Math.random() * 4) | 0], this.pan(M.clamp(p[0] * 0.9, -0.8, 0.8), this.n.drops), 0.85 + 0.35 * Math.random() + 0.2 * M.clamp(p[1], -0.5, 0.8));
    }
    /* the pen draws: y 0..1, v its speed */
    bow(y, v) { this.pen = { y, v, t: this.phase }; }
  };
  const out = (s) => s.n.lids;
  INK.Sound.make = make; INK.Sound.CHORD = CHORD;
})();
