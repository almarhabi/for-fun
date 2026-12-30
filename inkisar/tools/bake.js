/* Draws the title and the eye once, in a browser, and saves them for data/ as grey PNG files. The bird comes from bird.py.
   Needs Playwright and any static server at the root of the repository:  node inkisar/tools/bake.js http://localhost:8000/inkisar/ */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), zlib = require('zlib'), out = path.join(__dirname, '..', 'data');

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length, 0); b.copy(o, 4); o.writeUInt32BE(crc(b), b.length + 4); return o; };
function png(a, w) { // a: rows from the bottom up
  const h = a.length / w, rows = [], at = (i, j) => (i < 0 || j < 0 ? 0 : a[(h - 1 - j) * w + i]);
  for (let j = 0; j < h; j++) {
    let best = null;
    for (let f = 0; f < 5; f++) { // the filter that leaves the smallest numbers
      const r = Buffer.alloc(w + 1); r[0] = f; let s = 0;
      for (let i = 0; i < w; i++) { const l = at(i - 1, j), u = at(i, j - 1), c = i ? at(i - 1, j - 1) : 0, x = Math.abs(u - c), y = Math.abs(l - c), z = Math.abs(l + u - 2 * c), v = (at(i, j) - [0, l, u, (l + u) >> 1, x <= y && x <= z ? l : y <= z ? u : c][f]) & 255; r[i + 1] = v; s += v < 128 ? v : 256 - v; }
      if (!best || s < best.s) best = { r, s };
    }
    rows.push(best.r);
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(Buffer.concat(rows), { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

(async () => {
  const b = await chromium.launch(), p = await b.newPage(), save = (n, w, a) => { const d = png(a, w); fs.writeFileSync(path.join(out, n), d); console.log(n, w + 'x' + a.length / w, d.length); };
  await p.goto(process.argv[2] + 'tools/bake.html'); await p.waitForFunction(() => window.ready);
  save('title.png', 512, await p.evaluate(() => Array.from(title(512), (v) => Math.round(v * 255))));
  save('eye.png', 256, await p.evaluate(() => Array.from(eyes(256), (v) => Math.round(v * 255))));
  await b.close();
})();
