/* Azif: light and lenses. What the sky, the sand and the camera do at every moment of the night. */
(function () {
  'use strict';
  const AZ = window.AZ, M = AZ.M;
  const lerp = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);

  /* Moonlit night. k = 0 last light of dusk, 1 deep night. */
  AZ.envNight = function (k, portrait) {
    const mz = portrait ? -13 : -24, me = portrait ? 20 : 17;
    return {
      moonDir: M.dir(mz, me), sunDir: [0, -1, 0], keyDir: M.dir(-64, 17), sunI: [0, 0, 0], moonI: [0.16, 0.25, 0.42],
      glowA: lerp([0.0100, 0.0170, 0.0400], [0.0045, 0.0100, 0.0250], k), glowB: lerp([0.150, 0.105, 0.125], [0.046, 0.078, 0.135], k), dustM: 0.012,
      key: lerp([2.9, 2.9, 3.1], [3.5, 3.65, 3.9], k), ambS: lerp([0.140, 0.190, 0.360], [0.105, 0.185, 0.360], k), ambG: lerp([0.090, 0.070, 0.095], [0.050, 0.065, 0.105], k),
      glow: lerp([0.120, 0.075, 0.080], [0.045, 0.075, 0.130], k), glowD: M.dir(mz, 15),
      alb: [0.60, 0.42, 0.275], alb2: [0.52, 0.33, 0.20], wind: [-0.545, 0.838],
      fogD: 0.0040, fogH: 55, fogGain: 1.1, ripple: 0.95, glitter: 4, dust: 0.45, desat: lerp(0.24, 0.38, k), shadowSoft: 0.0022,
      moonSize: 0.021, moonC: [5.2, 5.0, 4.6], sunC: [0, 0, 0], milky: lerp(0.25, 0.85, k), stars: lerp(3.6, 7, k), cloud: 0, cloudLit: [0, 0, 0], cloudAmb: [0, 0, 0],
      plume: 0.34, motes: 0.22, lst: 5.5, facing: 172, heap: 0.42,
    };
  };

  /* First light to full sun. sel is the sun's elevation in degrees. */
  AZ.envDawn = function (sel, saz) {
    const k = M.smooth(-2, 7, sel), keyI = M.smooth(-0.9, 2.4, sel), pre = 1 - M.smooth(-1.6, 1.7, sel); // pre: the blue hour, light without shadows
    return {
      moonDir: [0, -1, 0], sunDir: M.dir(saz, sel), keyDir: M.dir(saz - 21, Math.max(sel, -1) + 4.2), sunI: [9, 9, 9], moonI: [0, 0, 0],
      glowA: lerp([0.002, 0.004, 0.010], [0.014, 0.028, 0.066], pre), glowB: lerp([0.004, 0.006, 0.012], [0.060, 0.070, 0.120], pre), dustM: 0.010,
      key: M.add(M.mul(M.mix3([1.0, 0.36, 0.13], [1.0, 0.62, 0.36], M.smooth(0, 7, sel)), keyI * M.mix(2.6, 5.0, M.smooth(1, 7, sel))), M.mul([0.34, 0.30, 0.42], pre)),
      ambS: M.add(M.mix3([0.095, 0.125, 0.215], [0.20, 0.27, 0.42], k), M.mul([-0.012, 0.175, 0.560], pre)), ambG: M.mix3([0.024, 0.050, 0.120], [0.16, 0.10, 0.075], k),
      glow: M.add(M.mix3([0.24, 0.15, 0.13], [0.52, 0.26, 0.14], M.smooth(-2, 3, sel)), M.mul([1.12, 0.60, 0.55], pre)), glowD: M.dir(saz - 14 * pre, 12 - 4 * pre),
      alb: [0.66, 0.385, 0.215], alb2: [0.60, 0.30, 0.15], wind: [0.8, 0.6],
      fogD: 0.0022, fogH: 40, fogGain: 1, ripple: 0.8, glitter: 2.5, dust: 0.25, desat: 0.52 * pre, shadowSoft: 0.0016,
      moonSize: 0, moonC: [0, 0, 0], sunC: M.mul(M.mix3([1, 0.38, 0.12], [1, 0.72, 0.42], k), sel > -1 ? 60 : 0), milky: 0, stars: M.mix(2.5, 0, M.smooth(-6, -1, sel)),
      cloud: 0.8, cloudLit: M.mul([1.0, 0.42, 0.24], M.mix(0.12, 0.55, k)), cloudAmb: [0.05, 0.06, 0.10], plume: 0.35, motes: 0.3, lst: 12.6, facing: 115, heap: M.mix(0.42, 1.3, pre),
    };
  };

  AZ.GRADE = {
    night: { exposure: 1, bloom: 0.10, vignette: 0.55, grain: 0.018, fade: 1, sat: 1.02, ab: 0.0012, lift: [0.004, 0.006, 0.012], gain: [1, 1, 1], veil: [0, 0, 0] },
    grains: { exposure: 1.12, bloom: 0.12, vignette: 0.62, grain: 0.014, fade: 1, sat: 1.05, ab: 0.0008, lift: [0.004, 0.004, 0.008], gain: [1, 1, 1], veil: [0, 0, 0] },
    plate: { exposure: 1, bloom: 0.09, vignette: 0.60, grain: 0.014, fade: 1, sat: 1, ab: 0.0006, lift: [0.003, 0.004, 0.009], gain: [1, 1, 1], veil: [0, 0, 0] },
    dawn: { exposure: 1, bloom: 0.10, vignette: 0.40, grain: 0.016, fade: 1, sat: 1.04, ab: 0.0008, lift: [0.004, 0.005, 0.010], gain: [1, 1, 1], veil: [0, 0, 0] },
  };
  AZ.mixGrade = function (a, b, t) { const o = {}; for (const k in a) o[k] = lerp(a[k], b[k], t); return o; };

  /* A camera path: keys {c, pos, at, fov, hf?, sh?}, eased with monotone cubics so it never overshoots. */
  class Rig {
    constructor(keys) { this.k = keys.map((k) => Object.assign({ sh: 0, sx: 0, roll: 0 }, k)); }
    at(c) {
      const K = this.k, n = K.length;
      if (c <= K[0].c) return this.flat(K[0]);
      if (c >= K[n - 1].c) return this.flat(K[n - 1]);
      let i = 0;
      while (K[i + 1].c < c) i++;
      const h = K[i + 1].c - K[i].c, t = (c - K[i].c) / h, f = (get) => {
        const y0 = get(K[i]), y1 = get(K[i + 1]), d = (y1 - y0) / h;
        const m = (j) => { if (j <= 0 || j >= n - 1) return 0; const a = (get(K[j]) - get(K[j - 1])) / (K[j].c - K[j - 1].c), b = (get(K[j + 1]) - get(K[j])) / (K[j + 1].c - K[j].c); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
        const m0 = M.clamp(m(i), -Math.abs(3 * d), Math.abs(3 * d)), m1 = M.clamp(m(i + 1), -Math.abs(3 * d), Math.abs(3 * d)), t2 = t * t, t3 = t2 * t;
        return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * m1;
      };
      return { pos: [0, 1, 2].map((a) => f((k) => k.pos[a])), at: [0, 1, 2].map((a) => f((k) => k.at[a])), fov: f((k) => k.fov), sh: f((k) => k.sh), sx: f((k) => k.sx), roll: f((k) => k.roll) };
    }
    flat(k) { return { pos: k.pos.slice(), at: k.at.slice(), fov: k.fov, sh: k.sh, sx: k.sx, roll: k.roll }; }
  }
  AZ.Rig = Rig;
})();
