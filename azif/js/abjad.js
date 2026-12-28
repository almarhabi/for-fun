/* Azif: a name becomes numbers (hisab al-jummal), the numbers become waves. */
(function () {
  'use strict';
  const AZ = window.AZ;
  const ORDER = 'ابجدهوزحطيكلمنسعفصقرشتثخذضظغ';
  const VALUE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000];
  // Written forms fold onto the letter they are counted as.
  const FOLD = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ء': 'ا', 'ى': 'ي', 'ئ': 'ي', 'ؤ': 'و', 'ة': 'ه', 'پ': 'ب', 'چ': 'ج', 'ژ': 'ز', 'گ': 'ك', 'ک': 'ك', 'ی': 'ي', 'ڤ': 'ف' };
  const LATIN = { a: 'ا', b: 'ب', c: 'ك', d: 'د', e: 'ا', f: 'ف', g: 'ج', h: 'ه', i: 'ي', j: 'ج', k: 'ك', l: 'ل', m: 'م', n: 'ن', o: 'و', p: 'ب', q: 'ق', r: 'ر', s: 'س', t: 'ت', u: 'و', v: 'ف', w: 'و', x: 'خ', y: 'ي', z: 'ز' };

  AZ.abjad = function (text) {
    const out = [];
    for (const ch of (text || '').normalize('NFC').toLowerCase()) {
      const c = FOLD[ch] || LATIN[ch] || ch, i = ORDER.indexOf(c);
      if (i >= 0) out.push({ ch: LATIN[ch] ? ch.toUpperCase() : ch, base: c, rank: i, value: VALUE[i] });
    }
    return { letters: out, total: out.reduce((s, l) => s + l.value, 0) };
  };

  // Four modes on one tonic (the pitch of the singing dune), in cents.
  AZ.MAQAMS = [
    { name: 'الراست', cents: [0, 200, 350, 500, 700, 900, 1050] },
    { name: 'البيات', cents: [0, 150, 300, 500, 700, 800, 1000] },
    { name: 'الحجاز', cents: [0, 100, 400, 500, 700, 800, 1000] },
    { name: 'النهاوند', cents: [0, 200, 300, 500, 700, 800, 1100] },
  ];

  /* The rosette. The total picks the symmetry; every letter adds one standing wave
     whose wavelength follows its place in the abjad order. */
  AZ.shamsa = function (text) {
    const a = AZ.abjad(text), L = a.letters.slice(0, 14), folds = [8, 10, 12, 16];
    const n = folds[a.total % folds.length], waves = [];
    L.forEach((l, i) => {
      const k = 2 * Math.PI * (1.55 + 5.1 * Math.pow(l.rank / 27, 0.85));
      const w = (i % 2 ? -1 : 1) * (1 / (1 + i * 0.16));
      waves.push([k, w, (i % 3 === 1 ? Math.PI / n : 0), 0]);
    });
    const e = Math.sqrt(waves.reduce((s, w) => s + w[1] * w[1], 0)) || 1;
    waves.forEach((w) => (w[1] /= e));
    return { text, letters: a.letters, total: a.total, n, waves, maqam: AZ.MAQAMS[(a.total + a.letters.length) % 4] };
  };
})();
