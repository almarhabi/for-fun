/* Draws the title and the eye once, in a browser, and packs them for data/. The bird comes from bird.py.
   Needs Playwright and any static server at the root of the repository:  node inkisar/tools/bake.js http://localhost:8000/inkisar/ */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), out = path.join(__dirname, '..', 'data');
function pack(a) { const o = []; for (let i = 0; i < a.length;) { if (a[i]) { o.push(a[i++]); continue; } let r = 1; while (i + r < a.length && r < 256 && !a[i + r]) r++; o.push(0, r - 1); i += r; } return Buffer.from(o); }
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), save = (n, a) => { const d = pack(a); fs.writeFileSync(path.join(out, n), d); console.log(n, a.length, '->', d.length); };
  await p.goto(process.argv[2] + 'tools/bake.html'); await p.waitForFunction(() => window.ready);
  save('title.bin', await p.evaluate(() => Array.from(title(512), (v) => Math.round(v * 255))));
  save('eye.bin', await p.evaluate(() => Array.from(eyes(256), (v) => Math.round(v * 255))));
  await b.close();
})();
