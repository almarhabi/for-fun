/* Azif: every sound is computed here, nothing is recorded.
   The dune, the wind, the grains, the plate and the strings share one tonic: 98 Hz,
   inside the band where singing dunes are measured (70 to 110 Hz). */
(function () {
  'use strict';
  const AZ = window.AZ, M = AZ.M, TAU = Math.PI * 2, F0 = 98;

  // Small deterministic noise source, so every visit hears the same desert.
  const rng = (s) => () => ((s = (s * 48271) % 2147483647) / 2147483647) * 2 - 1;

  /* ------------------------------------------------------ raw material */
  const make = {
    // Pink-to-brown noise, looped without a seam by crossfading its own tail.
    noise(sr, sec, seed, brown) {
      const n = (sec * sr) | 0, x = (0.5 * sr) | 0, r = rng(seed), a = new Float32Array(n + x);
      let b0 = 0, b1 = 0, b2 = 0, br = 0;
      for (let i = 0; i < n + x; i++) {
        const w = r();
        b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
        br = 0.996 * br + w * 0.06;
        a[i] = brown ? br * 1.7 : (b0 + b1 + b2 + w * 0.1848) * 0.16;
      }
      const o = a.slice(0, n);
      for (let i = 0; i < x; i++) { const k = i / x; o[i] = a[i] * Math.sqrt(k) + a[n + i] * Math.sqrt(1 - k); }
      return o;
    },
    // A wide valley: a few late walls, then a tail that darkens as it dies.
    room(sr, sec, seed) {
      const n = (sec * sr) | 0, r = rng(seed), o = new Float32Array(n);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, k = 0.65 * Math.exp(-t * 1.6) + 0.035;
        lp += (r() - lp) * k;
        o[i] = lp * Math.exp(-t * 1.75) * Math.min(1, t / 0.035) * (0.5 / Math.sqrt(k));
      }
      for (const [t, g] of [[0.071, 0.5], [0.113, -0.38], [0.187, 0.34], [0.291, -0.22], [0.43, 0.16]]) {
        const p = ((t + 0.006 * (seed % 5)) * sr) | 0;
        for (let i = 0; i < 90; i++) o[p + i] += g * Math.exp(-i / 16) * (0.6 + 0.4 * r());
      }
      return o;
    },
    /* The experiment itself. The same grains strike at the same average rate in every
       version; only their timing changes, from anywhere in the period to all together. */
    grains(sr, sec, sync, seed) {
      const T = sr / F0, periods = Math.round((sec * sr) / T), n = Math.round(periods * T), o = new Float32Array(n), r = rng(seed), M_ = 13;
      const spread = (1 - sync) * 0.5 + 0.018, clicks = [];
      for (let k = 0; k < 40; k++) {
        const f = 900 + 2600 * Math.pow(Math.abs(r()), 1.3), g = 0.35 + 0.65 * Math.abs(r()), w = (TAU * f) / sr, d = 1 / (sr * (0.0009 + 0.0016 * Math.abs(r()))), c = new Float32Array(Math.min(420, (5 / d) | 0)), low = (TAU * 310) / sr;
        for (let i = 0; i < c.length; i++) c[i] = g * Math.exp(-i * d) * (Math.sin(w * i) * 0.75 + Math.sin(low * i) * 0.7);
        clicks.push(c);
      }
      for (let p = 0; p < periods; p++)
        for (let m = 0; m < M_; m++) {
          const at = (Math.round((p + 0.5 + r() * spread) * T) + n) % n, c = clicks[(Math.abs(r()) * 39.99) | 0];
          for (let i = 0; i < c.length; i++) o[(at + i) % n] += c[i];
        }
      // equal loudness for every version, so only the character changes
      let e = 0; for (let i = 0; i < n; i++) e += o[i] * o[i];
      const k = 0.16 / Math.sqrt(e / n);
      for (let i = 0; i < n; i++) o[i] *= k;
      return o;
    },
    // Plucked double course, after Karplus and Strong, with a wooden body.
    pluck(sr, f, sec, seed) {
      const n = (sec * sr) | 0, o = new Float32Array(n), r = rng(seed);
      for (const cents of [-2.2, 2.6]) {
        const L = sr / (f * Math.pow(2, cents / 1200)) - 0.5, N = Math.floor(L), fr = L - N, d = new Float32Array(N + 1);
        let lp = 0;
        for (let i = 0; i <= N; i++) { lp += (r() - lp) * 0.34; d[i] = lp; }
        const pick = Math.max(1, Math.round(N * 0.16)), e = d.slice();
        for (let i = 0; i <= N; i++) d[i] = e[i] - e[(i + pick) % (N + 1)] * 0.92;
        const loss = Math.pow(0.001, 1 / (f * M.mix(3.4, 1.9, M.sat((f - 150) / 600))));
        let p = 0, last = 0;
        for (let i = 0; i < n; i++) {
          const q = (p + 1) % (N + 1), v = d[p] * (1 - fr) + d[q] * fr, y = loss * (0.60 * v + 0.40 * last);
          last = v; o[i] += d[p]; d[p] = y; p = q;
        }
      }
      // body: three soft resonances
      for (const [bf, q, g] of [[118, 6, 0.55], [214, 7, 0.45], [430, 8, 0.25]]) {
        const w = (TAU * bf) / sr, R = 1 - w / (2 * q), a1 = 2 * R * Math.cos(w), a2 = -R * R;
        let y1 = 0, y2 = 0;
        for (let i = 0; i < n; i++) { const y = o[i] * (1 - R) + a1 * y1 + a2 * y2; y2 = y1; y1 = y; o[i] += y * g; }
      }
      let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, Math.abs(o[i]));
      for (let i = 0; i < n; i++) o[i] *= (0.8 / mx) * Math.min(1, i / 30) * Math.min(1, (n - i) / 2000);
      return o;
    },
    // Drums under the hill.
    drum(sr, seed) {
      const n = (6 * sr) | 0, o = new Float32Array(n), r = rng(seed);
      for (const [t, g] of [[0, 1], [0.74, 0.62], [1.12, 0.8], [1.86, 0.55], [2.6, 1], [3.34, 0.5], [3.72, 0.66]]) {
        const s = ((t + r() * 0.012) * sr) | 0; let ph = 0, lp = 0;
        for (let i = 0; i < sr * 1.5 && s + i < n; i++) {
          const u = i / sr, f = 74 + 62 * Math.exp(-u * 26); ph += (TAU * f) / sr; lp += (r() - lp) * 0.09;
          if (s + i >= 0) o[s + i] += g * (Math.sin(ph) * Math.exp(-u * 4.2) + 0.35 * Math.sin(ph * 1.59) * Math.exp(-u * 8) + 0.22 * Math.sin(ph * 2.14) * Math.exp(-u * 11) + lp * 1.6 * Math.exp(-u * 42)) * Math.min(1, i / 60) * 0.55;
        }
      }
      return o;
    },
    // A struck beam of metal, heard from far away.
    bell(sr) {
      const n = (8 * sr) | 0, o = new Float32Array(n), P = [[0.5, 0.30, 0.55], [1, 1, 0.85], [1.183, 0.62, 1.1], [1.506, 0.5, 1.3], [2, 0.62, 1.5], [2.514, 0.26, 2.2], [2.662, 0.22, 2.4], [3.011, 0.20, 3], [4.166, 0.12, 4.2], [5.433, 0.07, 6]];
      for (const [t, g] of [[0, 1], [2.55, 0.72], [4.6, 0.5]]) {
        const s = (t * sr) | 0;
        P.forEach(([k, a, d], j) => { for (const dt of [-0.35, 0.35]) { const w = (TAU * (294 * k + dt * (1 + j * 0.3))) / sr, q = Math.exp(-d / sr), c1 = 2 * q * Math.cos(w), c2 = -q * q; let y0 = 0, y1 = g * a * 0.11 * q * Math.sin(w); for (let i = 0; s + i < n; i++) { o[s + i] += y0 * Math.min(1, i / 40); const y = c1 * y1 + c2 * y0; y0 = y1; y1 = y; } } });
      }
      return o;
    },
    // The one that moans: a voice that rises, hangs, and lets go.
    moan(sr, seed) {
      const n = (6.4 * sr) | 0, o = new Float32Array(n), r = rng(seed), form = [[330, 90, 1], [720, 130, 0.42], [1350, 220, 0.12]];
      const env = (t, a, b, c, d) => M.smooth(a, b, t) * (1 - M.smooth(c, d, t));
      const sine = new Float32Array(4097), amp = new Float32Array(13);
      for (let i = 0; i < 4097; i++) sine[i] = Math.sin((TAU * i) / 4096);
      let ph = 0, jit = 0, nz = 0, f = 116, e = 0;
      for (let i = 0; i < n; i++) {
        jit += (r() - jit) * 0.0009; nz += (r() - nz) * 0.2;
        if (i % 64 === 0) {
          const t = i / sr;
          f = (116 + 40 * M.smoother(0.2, 1.9, t) - 58 * M.smoother(2.6, 5.6, t)) * (1 + jit * 0.5 + 0.007 * Math.sin(TAU * 4.6 * t) * M.sat(t - 0.8));
          for (let h = 1; h < 13; h++) { let g = 0; for (const [c, bw, a] of form) g += a / (1 + ((f * h - c) / bw) ** 2); amp[h] = (g + 0.10 / h) / Math.sqrt(h); }
          e = env(t, 0, 1.1, 3.4, 6.2) * 0.8;
        }
        ph += f / sr; if (ph >= 1) ph -= 1;
        let s = 0;
        for (let h = 1; h < 13; h++) s += sine[((ph * h) % 1 * 4096) | 0] * amp[h];
        o[i] = (s * 0.42 + nz * 0.05) * e;
      }
      return o;
    },
  };

  /* -------------------------------------------------------------- mixer */
  class Sound {
    constructor() {
      this.on = false; this.ready = false; this.cache = {}; this.raw = null;
      this.st = {}; this.wave = new Float32Array(1024);
    }
    // Heavy lifting before the visitor presses anything, in slices. Asked twice, done once.
    prepare(sr) { return (this.job = this.job || this.cook(sr || 44100)); }
    async cook(sr) {
      this.sr = sr;
      const R = {}, tick = () => new Promise((r) => setTimeout(r, 0)), J = [
        ['nL', () => make.noise(sr, 9, 11, false)], ['nR', () => make.noise(sr, 9.7, 29, false)], ['bL', () => make.noise(sr, 11, 41, true)], ['bR', () => make.noise(sr, 10.3, 67, true)],
        ['irL', () => make.room(sr, 3.6, 71)], ['irR', () => make.room(sr, 3.6, 97)],
        ...[0, 0.45, 0.72, 0.89, 1].map((s, i) => ['g' + i, () => make.grains(sr, 2.6, s, 300 + i * 17)]),
        ['drum', () => make.drum(sr, 5)], ['bell', () => make.bell(sr)], ['moan', () => make.moan(sr, 13)],
      ];
      for (const [k, f] of J) { R[k] = f(); await tick(); }
      return (this.raw = R);
    }
    buf(...ch) {
      const b = this.ctx.createBuffer(ch.length, ch[0].length, this.sr);
      ch.forEach((c, i) => b.copyToChannel(c.length === ch[0].length ? c : c.subarray(0, ch[0].length), i));
      return b;
    }
    async start(ctx) {
      this.on = true;
      if (this.ctx) { this.wake(); this.enable(true); return; }
      if (!ctx) {
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older browsers */ }
        const C = window.AudioContext || window.webkitAudioContext;
        ctx = new C({ latencyHint: 'interactive' });
        if (ctx.resume) ctx.resume(); // inside the click
      }
      this.ctx = ctx;
      await this.prepare(ctx.sampleRate);
      this.build();
      this.enable(this.on); // it may have been switched off again while it was being made
    }
    gain(v, to) { const g = this.ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
    filt(type, f, q, to, g) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (g != null) b.gain.value = g; if (to) b.connect(to); return b; }
    loop(buffer, to, rate) { const s = this.ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate || 1; s.connect(to); s.start(0, Math.random() * buffer.duration * (this.fixed ? 0 : 1)); return s; }
    osc(type, f, to) { const o = this.ctx.createOscillator(); if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type); o.frequency.value = f; o.connect(to); o.start(); return o; }

    build() {
      const c = this.ctx, R = this.raw, N = (this.n = {});
      N.master = this.gain(0);
      const lim = c.createDynamicsCompressor();
      lim.threshold.value = -13; lim.knee.value = 9; lim.ratio.value = 7; lim.attack.value = 0.004; lim.release.value = 0.22;
      const trim = this.gain(0.86);
      N.master.connect(this.filt('highpass', 34, 0.7, lim)); lim.connect(trim); trim.connect(c.destination);
      N.scope = c.createAnalyser(); N.scope.fftSize = 2048; N.scope.smoothingTimeConstant = 0.7; trim.connect(N.scope);
      // valley
      // A convolver accepts nothing but the device's own sample rate; the rest is resampled as it plays.
      const ir = c.sampleRate === this.sr ? [R.irL, R.irR] : [71, 97].map((s) => make.room(c.sampleRate, 3.6, s)), irB = c.createBuffer(2, ir[0].length, c.sampleRate);
      ir.forEach((d, i) => irB.copyToChannel(d, i));
      N.wet = c.createConvolver(); N.wet.normalize = true; N.wet.buffer = irB;
      N.wet.connect(this.filt('highpass', 90, 0.6, this.gain(0.9, N.master)));
      const wet = N.wet, out = N.master;

      // wind: a body, a whistle around the crest, and a skin of moving sand
      const pink = this.buf(R.nL, R.nR), brown = this.buf(R.bL, R.bR);
      N.wBody = this.gain(0, out); this.loop(brown, this.filt('lowpass', 280, 0.5, this.filt('highpass', 62, 0.5, N.wBody)));
      N.wMidF = this.filt('bandpass', 420, 0.9, (N.wMid = this.gain(0, out))); N.wMid.connect(this.gain(0.35, wet)); this.loop(pink, N.wMidF, 0.93);
      N.wHowlF = this.filt('bandpass', 640, 11, (N.wHowl = this.gain(0, out))); N.wHowl.connect(this.gain(0.9, wet)); this.loop(pink, N.wHowlF, 1.07);
      N.wSand = this.gain(0, out); this.loop(pink, this.filt('highpass', 3800, 0.5, this.filt('peaking', 6200, 0.8, N.wSand, 5)), 1.21);
      // sliding sand under the hand
      N.hissF = this.filt('bandpass', 2100, 0.55, (N.hiss = this.gain(0, out))); N.hiss.connect(this.gain(0.25, wet)); this.loop(pink, N.hissF, 1.37);

      /* The song: three detuned bowed waves plus noise ringing in a 98 Hz comb,
         both shaken by slow randomness, like a sheet of sand that almost agrees. */
      const im = new Float32Array([0, 1, 0.66, 0.60, 0.42, 0.36, 0.22, 0.17, 0.12, 0.085, 0.06, 0.045, 0.03, 0.02, 0.012]), re = new Float32Array(im.length), wv = c.createPeriodicWave(re, im);
      N.song = this.gain(0); N.songF = this.filt('lowpass', 700, 0.4, N.song); N.song.connect(out); N.song.connect(this.gain(0.55, wet));
      const eq = this.filt('peaking', 205, 1.1, this.filt('peaking', 405, 1.6, this.filt('peaking', 640, 2.2, N.songF, 4), 5), 4), sh = c.createWaveShaper(), cv = new Float32Array(1025);
      for (let i = 0; i < 1025; i++) cv[i] = Math.tanh(((i / 512) - 1) * 1.5) / Math.tanh(1.5);
      sh.curve = cv; sh.connect(eq);
      N.am = this.gain(0.62, sh); this.loop(brown, this.filt('lowpass', 17, 0.5, this.gain(1.5, N.am.gain)), 1.6);
      N.songO = [0, 4.5, -5.5].map((d, i) => { const o = this.osc(wv, F0, this.gain(0.21, N.am)); o.detune.value = d; const lf = this.osc('sine', 0.071 + i * 0.043, this.gain(5, o.detune)); return [o, lf]; });
      const comb = c.createDelay(0.05), fb = this.gain(0.945); comb.delayTime.value = Math.max(1 / F0 - 128 / c.sampleRate, 0.003); // one render block sits in the loop
      const cin = this.gain(0.22, comb); this.loop(pink, this.filt('bandpass', 420, 0.35, cin), 0.88);
      comb.connect(this.filt('lowpass', 2300, -4, fb)); // no resonance allowed inside a loop
       fb.connect(comb); comb.connect(this.gain(0.75, sh));

      // the grains: five timings of one collision record
      N.grain = this.gain(0); N.grain.connect(out); N.grain.connect(this.gain(0.16, wet));
      const gEq = this.filt('peaking', 300, 0.9, N.grain, 3);
      N.g = [0, 1, 2, 3, 4].map((i) => { const g = this.gain(i ? 0 : 1, gEq); this.loop(this.buf(R['g' + i]), g); return g; });

      // the plate and the sand hopping on it
      N.plate = this.gain(0); N.plate.connect(out); N.plate.connect(this.gain(0.4, wet));
      N.p1 = this.osc('sine', 369, this.gain(1, N.plate)); N.p2 = this.osc('sine', 370, this.gain(0.33, N.plate)); N.p3 = this.osc('sine', 738, this.gain(0.13, N.plate));
      N.hop = this.gain(0, out); const hm = this.gain(0.45, N.hop); this.loop(pink, this.filt('bandpass', 5600, 0.6, hm), 1.13); N.hopO = this.osc('sine', 369, this.gain(0.5, hm.gain));

      // first light: a held chord in the visitor's own mode
      N.pad = this.gain(0); N.padF = this.filt('lowpass', 620, 0.5, N.pad); N.pad.connect(out); N.pad.connect(this.gain(0.8, wet));
      N.padV = [0, 1, 2, 3, 4].map((i) => { const g = this.gain([0.30, 0.22, 0.19, 0.13, 0.10][i], N.padF); return [this.osc('sawtooth', F0, g), this.osc('triangle', F0, g)]; });
      this.setMode(AZ.MAQAMS[0]);

      N.str = this.filt('lowpass', 4600, -2, (N.strG = this.gain(1.05))); N.strG.connect(out); N.strG.connect(this.gain(0.5, wet));
      N.far = this.filt('lowpass', 1500, 0.4, this.gain(0.85, out)); N.far.connect(this.gain(1.15, wet));
      this.ready = true;
    }
    setMode(m) {
      this.mode = m;
      if (!this.n || !this.n.padV) return;
      const third = m.cents[2], f = [0, 702, 1200, 1200 + third, 1902], t = this.ctx.currentTime;
      this.n.padV.forEach(([a, b], i) => { const h = F0 * Math.pow(2, f[i] / 1200); a.frequency.setTargetAtTime(h * 1.0016, t, 0.4); b.frequency.setTargetAtTime(h * 0.9985, t, 0.4); });
    }
    enable(v) {
      this.on = v;
      if (!this.ctx || !this.n) return;
      const t = this.ctx.currentTime;
      this.n.master.gain.cancelScheduledValues(t);
      this.n.master.gain.setTargetAtTime(v ? 1 : 0, t, v ? 0.5 : 0.12);
    }
    // A call, an assistant or another app can take the sound away; the next touch brings it back.
    wake() { const c = this.ctx; if (this.on && c && c.state !== 'running' && c.state !== 'closed') c.resume().catch(() => {}); }
    suspend(v) { if (this.ctx && this.ctx.state !== 'closed') (v ? this.ctx.suspend() : this.ctx.resume()).catch(() => {}); }

    /* One call per frame with the state of the story. */
    set(s, time) {
      if (!this.ready) return;
      const N = this.n, t = this.ctx.currentTime, to = (p, v, tau) => p.setTargetAtTime(v, t, tau || 0.12);
      const g = 0.55 + 0.45 * Math.sin(time * 0.31 + 1.3 * Math.sin(time * 0.117)) * Math.sin(time * 0.083 + 2), w = s.wind * (0.45 + 0.75 * g + (s.gust || 0));
      to(N.wBody.gain, 0.21 * w, 0.5); to(N.wMid.gain, 0.22 * w * w, 0.4); to(N.wMidF.frequency, 300 + 420 * g + 500 * (s.gust || 0), 0.6);
      to(N.wHowl.gain, 0.42 * Math.pow(w, 2.2) * (s.howl == null ? 1 : s.howl), 0.7); to(N.wHowlF.frequency, 470 + 330 * g + 90 * Math.sin(time * 0.53), 0.8);
      to(N.wSand.gain, 0.10 * w * w + 0.25 * (s.gust || 0) * s.wind, 0.35);
      to(N.hiss.gain, 0.62 * s.hiss, s.hiss > (this.st.hiss || 0) ? 0.03 : 0.35); to(N.hissF.frequency, 1500 + 1700 * s.hiss, 0.1);
      to(N.song.gain, 0.58 * Math.pow(s.song, 1.15), s.song > (this.st.song || 0) ? 0.35 : 0.8); to(N.songF.frequency, 330 + 2100 * s.song, 0.4);
      N.songO.forEach(([o]) => to(o.frequency, F0 * (1 + 0.012 * (s.song - 0.5)), 0.6));
      const x = M.clamp(s.sync, 0, 1) * 4;
      N.g.forEach((q, i) => to(q.gain, Math.abs(x - i) < 1 ? Math.cos((Math.abs(x - i) * Math.PI) / 2) : 0, 0.08));
      to(N.grain.gain, 0.72 * s.grains, 0.15);
      const f = s.freq || 369, eq = M.clamp(Math.pow(380 / f, 0.62), 0.30, 1.25);
      for (const [o, k] of [[N.p1, 1], [N.p2, 1.0028], [N.p3, 2], [N.hopO, 1]]) to(o.frequency, f * k, 0.035);
      to(N.plate.gain, 0.105 * eq * s.plate, 0.09); to(N.hop.gain, 0.30 * s.hop, 0.06);
      to(N.pad.gain, 0.20 * s.pad, 1.2); to(N.padF.frequency, 260 + 1500 * s.pad * (0.75 + 0.25 * Math.sin(time * 0.21)), 0.8);
      this.st = Object.assign({}, s);
    }

    note(f, when, vol, pan) {
      if (!this.ready || !this.on) return;
      const c = this.ctx, k = f.toFixed(1);
      if (!this.cache[k]) this.cache[k] = this.buf(make.pluck(this.sr, f, 3.2, 700 + Math.round(f)));
      const s = c.createBufferSource(), g = this.gain(vol == null ? 0.8 : vol);
      s.buffer = this.cache[k]; s.connect(g);
      if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan || 0; g.connect(p); p.connect(this.n.str); } else g.connect(this.n.str);
      s.start(Math.max(when || 0, c.currentTime));
    }
    // A letter's place in the abjad order is its step in the mode.
    letterHz(l, mode, oct) { const r = l.rank, st = r % 7, o = Math.floor(r / 7) % 2; return F0 * 2 * Math.pow(2, o + (oct || 0) + mode.cents[st] / 1200); }
    playName(sh, o) {
      if (!this.ready || !this.on || !sh.letters.length) return 0;
      o = o || {};
      const beat = o.beat || 0.36, t0 = this.ctx.currentTime + (o.delay || 0.05), L = sh.letters.slice(0, 14);
      let t = t0;
      L.forEach((l, i) => { this.note(this.letterHz(l, sh.maqam, o.oct), t, (i % 3 ? 0.62 : 0.85) * (o.vol || 1), M.mix(0.45, -0.45, L.length > 1 ? i / (L.length - 1) : 0.5)); t += beat * (i % 4 === 3 ? 1.5 : 1); });
      this.note(F0 * 2 * Math.pow(2, o.oct || 0), t + beat * 0.4, 0.8 * (o.vol || 1), 0);
      this.note(F0, t + beat * 0.4, 0.55 * (o.vol || 1), 0);
      return t + beat - t0;
    }
    // Voices of the named places.
    place(kind, pan) {
      if (!this.ready || !this.on) return;
      const c = this.ctx, s = c.createBufferSource(), p = c.createStereoPanner ? c.createStereoPanner() : null;
      if (!this.raw[kind]) return;
      s.buffer = this.cache[kind] || (this.cache[kind] = this.buf(this.raw[kind]));
      const g = this.gain({ drum: 0.95, bell: 0.95, moan: 0.5 }[kind] || 0.7);
      s.connect(g);
      if (p) { p.pan.value = pan || 0; g.connect(p); p.connect(this.n.far); } else g.connect(this.n.far);
      if (this.voice) { try { this.voice.g.gain.setTargetAtTime(0, c.currentTime, 0.25); this.voice.s.stop(c.currentTime + 1.6); } catch (e) { /* already over */ } }
      this.voice = { s, g };
      s.start();
    }
    scope() { if (this.ready) this.n.scope.getFloatTimeDomainData(this.wave); return this.wave; }
  }
  AZ.Sound = Sound;
  AZ.F0 = F0;
})();
