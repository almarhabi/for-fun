/* Inkisar: the page. Scrolling moves the story, the hand moves the light. */
(function () {
  'use strict';
  const INK = window.INK, M = INK.M, D = document, W = window, B = D.body;
  const $ = (s, r) => (r || D).querySelector(s), $$ = (s, r) => Array.from((r || D).querySelectorAll(s));
  const calm = W.matchMedia('(prefers-reduced-motion: reduce)'), Q = new URLSearchParams(W.location.search);
  const store = { get(k) { try { return W.localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { W.localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
  const app = (INK.app = { C: 0, goal: 0, time: 0, entered: false, ready: false, scale: 1, sound: new INK.Sound() });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // Inside claude.ai a page may save files only through its host.
  const inside = !!(W.claude && typeof W.claude.use === 'function'), host = inside ? (k) => W.claude.use(k).catch(() => null) : () => Promise.resolve(null);
  // The place to return to after a reload that the visitor did not ask for.
  let back = 0;
  { const [c, t] = (store.get('inkisar.back') || '').split(' ').map(Number); if (Date.now() - t < 180000) back = c || 0; store.set('inkisar.back', ''); }
  const remember = () => store.set('inkisar.back', app.C.toFixed(3) + ' ' + Date.now());
  try {
    const hot = (W.claude && W.claude.hot) || {};
    if (hot.ready) hot.ready((d) => { if (!d || app.entered) return; if (d.c > 0.3) back = +d.c; if (typeof d.word === 'string') $('#word').value = d.word.slice(0, 28); });
    if (hot.snapshot) hot.snapshot(() => ({ c: app.entered ? app.goal : back, word: $('#word').value }));
  } catch (e) { /* only a convenience */ }

  /* ------------------------------------------------------ the page as a path */
  const CH = $$('.ch'), N = CH.length, tops = [], highs = [], REST = [0.02, 0.07, 0.05, 0.10, 0.14, 0.5, 0.16];
  CH.forEach((s) => (s.style.height = s.dataset.h + 'svh'));
  // the last chapter is over when the notes come into sight, so that the eyes are closed by then
  function measure() { CH.forEach((s, i) => { tops[i] = s.offsetTop; highs[i] = s.offsetHeight; }); app.foot = $('#about').offsetTop; highs[N - 1] = app.foot - tops[N - 1] - W.innerHeight; }
  function readC() { const y = W.scrollY; for (let i = 0; i < N; i++) if (y < tops[i] + highs[i] || i === N - 1) return i + M.sat((y - tops[i]) / highs[i]); return 0; }
  function goTo(c, smooth) { const i = Math.min(N - 1, Math.floor(c)); W.scrollTo({ top: tops[i] + (c - i) * highs[i] + 1, behavior: smooth && !calm.matches ? 'smooth' : 'auto' }); }

  /* --------------------------------------------- the coloured window: chapters */
  const NS = 'http://www.w3.org/2000/svg', HUE = ['#27a9a3', '#86b4c6', '#cc4530', '#2a427f', '#5c9079', '#dd9a26', '#95152c'];
  const svg = (n, a, p) => { const e = D.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  function panes(w, h) { // three in the arch from right to left, then two rows of two
    const r = w / 2, P = (a) => `${(r + r * Math.cos(a)).toFixed(2)} ${(r - r * Math.sin(a)).toFixed(2)}`, o = [], m = (h - r) / 2;
    for (let i = 0; i < 3; i++) o.push([`M${r} ${r}L${P((i * Math.PI) / 3)}A${r} ${r} 0 0 0 ${P(((i + 1) * Math.PI) / 3)}Z`, r + r * 0.63 * Math.cos(((i + 0.5) * Math.PI) / 3), r - r * 0.63 * Math.sin(((i + 0.5) * Math.PI) / 3)]);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const x = i ? 0 : r, y = r + j * m; o.push([`M${x} ${y}h${r}v${m}h${-r}Z`, x + r / 2, y + m / 2]); }
    return o;
  }
  const small = $('#map svg'), big = $('#window svg'), lit = [], links = [];
  { const p = panes(60, 88); p.forEach((q, i) => lit.push(svg('path', { d: q[0], class: 'pane', fill: HUE[i] }, small))); p.forEach((q) => svg('path', { d: q[0], class: 'lead' }, small)); }
  {
    const p = panes(300, 440), defs = svg('defs', {}, big), g = svg('linearGradient', { id: 'sheen', x1: 0, y1: 0, x2: 1, y2: 1 }, defs); [[0, 0.42], [0.45, 0.04], [0.7, 0.20], [1, 0]].forEach(([o, a]) => svg('stop', { offset: o, 'stop-color': '#fff', 'stop-opacity': a }, g));
    const cast = svg('g', { class: 'cast', transform: 'translate(120 452) skewX(-24) scale(1 .30)', 'aria-hidden': 'true' }, big); p.forEach((q, i) => svg('path', { d: q[0], fill: HUE[i] }, cast));
    p.forEach((q, i) => {
      const a = svg('a', { href: '#' + CH[i].id, 'aria-label': CH[i].dataset.name }, big); svg('path', { d: q[0], fill: HUE[i] }, a); svg('path', { d: q[0], fill: 'url(#sheen)' }, a); links.push(a);
      a.addEventListener('click', (e) => { e.preventDefault(); openMap(false); map.focus({ preventScroll: true }); blink(i + REST[i]); });
    });
    p.forEach((q) => svg('path', { d: q[0], class: 'lead', 'pointer-events': 'none' }, big)); p.forEach((q, i) => (svg('text', { x: q[1].toFixed(1), y: (q[2] + 11).toFixed(1), 'aria-hidden': 'true' }, big).textContent = CH[i].dataset.name));
  }
  const map = $('#map'), nav = $('#window');
  function openMap(v) { nav.hidden = !v; map.setAttribute('aria-expanded', String(v)); if (v) { const a = links[Math.max(0, shown)]; a.focus({ preventScroll: true }); } }
  map.addEventListener('click', () => openMap(nav.hidden)); nav.addEventListener('click', (e) => { if (!e.target.closest('a')) openMap(false); });
  D.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !nav.hidden) { openMap(false); map.focus(); } });

  /* ------------------------------------------------------------------ words */
  let story, maker, yours, fig, gl, q;
  const flags = { written: () => story.w.age > 5.4, whole: () => story.br.T <= 0, free: () => story.br.T > 7.6 };
  const beats = $$('.beat').map((el) => ({ el, a: +el.dataset.a, b: +el.dataset.b, when: flags[el.dataset.when], live: false }));
  let shown = -1, hereT = 0;
  function pageState(c) {
    const late = W.scrollY > app.foot - W.innerHeight * 0.62;
    for (const b of beats) {
      const live = app.entered && c >= b.a && c < b.b && !(late && c > 6.99) && (!b.when || b.when());
      if (live !== b.live) { b.live = live; b.el.classList.toggle('live', live); b.el.dispatchEvent(new CustomEvent(live ? 'live' : 'gone')); }
    }
    const i = Math.min(N - 1, Math.floor(c + 0.02));
    if (i !== shown) {
      shown = i; lit.forEach((e, k) => e.classList.toggle('lit', k <= i)); links.forEach((a, k) => (k === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
      const h = $('#here'); h.classList.add('swap'); clearTimeout(hereT); hereT = setTimeout(() => { h.textContent = CH[i].dataset.name; h.classList.remove('swap'); }, 380);
    }
    B.classList.toggle('white', app.entered && ((c > 0.915 && c < 1.50) || (!story.wide && c > 5.02 && c < 5.97)));
    B.classList.toggle('late', late);
  }

  /* ----------------------------------------------------------------- frame */
  const cv = $('#scene'), view = { w: 0, h: 0 };
  const hud = $('#hud'); let veil = '1';
  let last = 0, raf = 0, slow = [], where = [0, 0, 0, 0];
  function frame(now) { raf = requestAnimationFrame(frame); const gap = now - last; last = now; adapt(gap); tick(M.clamp(gap / 1000, 0.001, 0.05)); } // a new size empties the canvas, so it comes before the drawing
  function tick(dt) {
    app.time += dt; if (wink.t >= 0) winking(dt); app.goal = readC(); const far = Math.abs(app.goal - app.C); app.C = calm.matches ? app.goal : app.C + (app.goal - app.C) * M.damp(far > 1.2 ? 9 : 5.2, dt); if (Math.abs(app.goal - app.C) < 0.0004) app.C = app.goal;
    const c = app.C; pageState(c); lids(dt, c); const m = story.mineBox; if (m && room) for (const k in room) m[k] += (room[k] - m[k]) * (calm.matches ? 1 : M.damp(9, dt)); // the picture makes room for the tools
    where = story.step(dt, c);
    if (W.scrollY < app.foot + 60) { story.draw(c, where); figures(c); }
    const v = ((where[0] !== where[1] && where[3] && !story.still ? Math.abs(where[2] * 2 - 1) : 1) * eyes.lid).toFixed(2); if (v !== veil) hud.style.setProperty('--veil', (veil = v)); // the shade behind the buttons goes when the screen is white or the eyes are closed
    sing(c, dt); show(dt);
  }
  /* From one chapter to another there is no road, only a blink: the eyes close, the page moves on, the eyes open. */
  const wink = { t: -1, k: 1, go: null };
  function blink(c, then) { const go = () => { goTo(c, false); app.C = app.goal = readC(); story.land(app.C); if (then) then(); }; if (calm.matches || !app.entered) { go(); return; } wink.t = 0; wink.go = go; }
  function winking(dt) {
    wink.t += dt; if (wink.go && wink.t > 0.17) { wink.go(); wink.go = null; wink.t = 0.17; }
    wink.k = wink.go ? 1 - M.smooth(0, 0.15, wink.t) : M.smoother(0.22, 0.62, wink.t); if (wink.t > 0.64) wink.t = -1;
  }
  /* The visitor's own eyelids: they open at the beginning, with a flutter, and close at the end. */
  const eyes = { t: -1, lid: 0 };
  function lids(dt, c) {
    if (eyes.t >= 0) eyes.t += dt; const t = eyes.t; let o = t < 0 ? 0 : 1;
    if (t >= 0 && t < 2.6 && !calm.matches) o = Math.max(0.30 * M.smooth(0.15, 0.55, t) * (1 - M.smooth(0.62, 0.95, t)), M.smoother(1.0, 2.4, t));
    const end = M.smooth(6.725, 6.845, c); story.lid = o * (1 - end) * wink.k; story.light = 1 + 5 * Math.exp(-Math.max(0, t - 0.9) * 1.5) * (t < 0 ? 0 : 1) * (calm.matches ? 0 : 1); story.glow = 1 - 0.45 * M.smooth(6.95, 7.0, c); eyes.lid = story.lid;
  }
  function figures(c) { const s = story.labS, on = s && (where[0] === 2 || where[1] === 2); if (on || app.figs) { fig.show(on ? s : { tilt: 0, view: [0, 0, 1, 1], beam: [0, 0], sun: [1, 0], drop: [0, 0, 1] }, on ? s.figA : 0, on ? s.figC : 0); app.figs = on; } pads(c); }

  /* Trade sharpness for smoothness when the device asks for it: first fewer pixels, then fewer rays of light. What does not help
     is given back, and that scene is left alone. Two measurements are compared only when they come from the same scene. */
  const pace = { at: -1, sum: 0, tried: null, calm: {} };
  function adapt(gap) {
    const at = where[0]; if (gap > 2000 || !app.entered || where[1] !== at || pace.calm[at] || W.scrollY > app.foot) { slow.length = pace.sum = 0; return; }
    if (at !== pace.at) { pace.at = at; pace.tried = null; slow.length = pace.sum = 0; }
    slow.push(gap); pace.sum += gap; if (slow.length < 40 && (pace.sum < 3000 || slow.length < 10)) return;
    const s = slow.slice(slow.length >> 2).sort((x, y) => x - y), med = s[s.length >> 1], was = pace.tried; slow = []; pace.sum = 0; pace.tried = null;
    const rays = () => { q.thin = 0.6; pace.tried = { med, rays: true }; };
    if (was && med > was.med * 0.94) { if (was.rays) q.thin = 1; else { app.scale = was.scale; size(true); if (med > 28 && q.thin === 1) { rays(); return; } } pace.calm[at] = true; return; }
    if (med > 22.5 && app.scale > 0.46) { pace.tried = { med, scale: app.scale }; app.scale = Math.max(0.45, app.scale * M.clamp(Math.sqrt(17 / med), 0.66, 0.9)); size(true); } else if (med > 28 && q.thin === 1) rays();
  }
  function run(v) { cancelAnimationFrame(raf); if (v) { last = performance.now(); raf = requestAnimationFrame((t) => { last = t; frame(t); }); } }
  function size(force) {
    const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(W.devicePixelRatio || 1, 2); if (!force && w === view.w && h === view.h && dpr === view.dpr) return;
    Object.assign(view, { w, h, dpr }); const k = Math.min(1, Math.sqrt(q.budget / (w * h * dpr * dpr))) * app.scale;
    cv.width = Math.max(64, Math.round(w * dpr * k)); cv.height = Math.max(64, Math.round(h * dpr * k)); story.cssW = w; story.cssH = h; story.words = { pool: ink('#maa .corner p', w, h), eye: ink('#ayn .mid p', w, h), rain: ink('#matar p', w, h) }; bench(true); story.mineBox = room && { ...room }; story.size(cv.width, cv.height); fig.size(w, h); bench();
  }

  /* the ground that some words cover together: left, top, right, in -1..1 with y up */
  function ink(sel, w, h) { let l = w, t = h, r = 0; for (const e of $$(sel)) { const b = e.getBoundingClientRect(); if (!b.width) continue; l = Math.min(l, b.left); t = Math.min(t, b.top); r = Math.max(r, b.right); } return t < h ? [(l / w) * 2 - 1, 1 - (t / h) * 2, (r / w) * 2 - 1] : null; }

  /* --------------------------------------------------------------- your pane */
  const ask = $('#ask'), box = $('#bench'); let room = null, kb = 0; // where the picture should stand on a tall screen, and the height of the on-screen keyboard
  /* wide: the tools stand on the pane itself. tall: the picture above, the tools below, and each leaves room for the other */
  function bench(first) {
    const w = view.w, h = view.h, vh = W.innerHeight - kb;
    if (first) {
      if (w / h >= 1.3) { room = null; return; }
      box.style.cssText = kb ? 'margin-bottom:' + kb + 'px' : ''; B.classList.toggle('typing', kb > 0); const need = ask.offsetHeight || 260, top = 62 + (parseFloat(getComputedStyle($('#hud')).paddingTop) || 0) * 0.6, bot = parseFloat(getComputedStyle(box).bottom) || 30, free = vh - top - need - bot - 14, s = Math.max(120, Math.min(w * 0.92, 620, free));
      room = { x: 0.5, y: (top + s / 2 + Math.max(0, free - s) * 0.42) / h, s: s / h }; return;
    }
    if (story.wide) { const [x, y, s] = story.square('pane'); box.style.cssText = `inset:auto;left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${s.toFixed(1)}px;height:${s.toFixed(1)}px;margin:0;translate:none;max-width:none`; ask.style.width = Math.min(Math.max(460, s * 0.70), s * 0.86) + 'px'; }
    else ask.style.width = '';
  }
  const word = $('#word'), said = $('#said'); let typeT = 0;
  const say = (t, ms) => { said.textContent = t; clearTimeout(say.t); if (ms) say.t = setTimeout(() => { said.textContent = ''; fit(); }, ms); fit(); };
  const fit = () => { if (app.ready && !story.wide) { bench(true); bench(); } }; // the panel grew or shrank
  const clean = (v) => v.replace(/\s+/g, ' ').trim();
  word.addEventListener('input', () => { clearTimeout(typeT); typeT = setTimeout(() => { const t = clean(word.value); store.set('inkisar.word', t); yours.write(t, true); }, 320); });
  ask.addEventListener('submit', (e) => { e.preventDefault(); word.blur(); });
  function mode(how) {
    $$('.how').forEach((e) => (e.hidden = e.dataset.how !== how)); $$('.tabs input').forEach((e) => (e.checked = e.value === how)); app.how = how; fit();
    if (how === 'write') yours.write(clean(word.value)); else if (how === 'draw') { if (yours.any) { yours.how = 'draw'; yours.show(1.2); } else yours.wipe(); } else if (yours.photo) { yours.how = 'photo'; yours.show(); }
  }
  $$('.tabs input').forEach((e) => e.addEventListener('change', () => e.checked && mode(e.value)));
  $('#wipe').addEventListener('click', () => yours.wipe());
  $('#photo').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; say('يُحسب السطح…'); const ok = await yours.load(f); if (ok) { say('', 0); yours.show(2.2); } else say('تعذّر فتح هذه الصورة. جرّب غيرها.', 4000); });
  box.addEventListener('live', () => { if (yours.met) return; yours.met = true; if (yours.blind) say('متصفحك يمنع قراءة الرسوم، وقد لا تظهر الكلمة كما كتبتها.'); yours.write(clean(word.value)); });

  /* saving */
  const files = host('downloads'), card = $('#card'), shot = $('#shot'), note = $('#note'), coarse = () => W.matchMedia('(pointer: coarse)').matches; let dls = null, pic = null;
  const byHand = () => (coarse() ? 'اضغط على الصورة مطوّلًا لحفظها.' : 'اضغط على الصورة بالزر الأيمن لحفظها.');
  files.then((d) => { dls = d; if (inside && !d) $('#mould').hidden = $('#dl').hidden = true; }); // this view cannot save
  /* tell(words, saved): no words at all means that nothing can be saved from here */
  async function give(file, tell) {
    if (inside) {
      const d = dls || (await Promise.race([files, wait(2500)])); if (!d) { tell(null, false); return; }
      try { await d.save({ filename: file.name, data: file.blob }); tell('حُفظ.', true); }
      catch (e) { const c = e && e.code; tell(c === 'declined' ? '' : c === 'rate_limited' ? 'انتظر لحظة ثم أعد المحاولة.' : null, false); }
      return;
    }
    const u = file.url || URL.createObjectURL(file.blob), a = D.createElement('a'); a.href = u; a.download = file.name; a.click(); if (!file.url) setTimeout(() => URL.revokeObjectURL(u), 60000); tell('', true);
  }
  const busy = async (b, t, f) => { if (!app.ready || b.disabled) return; const w = b.textContent; b.disabled = true; b.textContent = t; await wait(40); try { await f(); } catch (e) { console.error(e); say('لم ينجح الحفظ. أعد المحاولة.', 4000); } b.disabled = false; b.textContent = w; };
  $('#keep').addEventListener('click', (e) => busy(e.currentTarget, 'لحظة…', async () => {
    run(false); let blob; try { blob = await yours.snap(); } finally { size(true); run(true); }
    if (pic) URL.revokeObjectURL(pic.url); pic = { blob, url: URL.createObjectURL(blob), name: 'inkisar.jpg' }; shot.src = pic.url; shot.alt = yours.how === 'write' ? 'كلمة «' + (yours.text || 'أنت') + '» بالضوء على جدار أبيض' : 'صورة بالضوء على جدار أبيض'; note.textContent = $('#dl').hidden ? byHand() : ''; card.showModal();
  }));
  $('#dl').addEventListener('click', () => pic && give(pic, (t, ok) => (note.textContent = t === null ? 'لا يمكن التنزيل من هنا. ' + byHand() : t || (ok ? 'إن لم يبدأ التنزيل، ' + byHand() : ''))));
  $('#shut').addEventListener('click', () => card.close());
  $('#mould').addEventListener('click', (e) => busy(e.currentTarget, 'يُحسب اللوح…', async () => { const f = await yours.mould(); await give(f, (t, ok) => say(ok ? 'ملف STL: لوح عرضه ١٠ سم، يلقي صورته على بعد ٢٥ سم.' : t === null ? 'لا يمكن الحفظ من هنا. افتح الصفحة في متصفح على الكمبيوتر.' : t, 9000)); }));

  /* --------------------------------------------------------------- the hand */
  const pad = $('#pad'), touch = $('#touch'); let start = null;
  function pads(c) { // places where a finger must not scroll the page: the drop, and the sheet you draw on
    let r = null, round = false;
    if (app.entered && c > 3.76 && c < 3.92) { const s = story.labS, a = fig.at(s.view, s.drop[0], s.drop[1]), b = fig.at(s.view, s.drop[0] + s.drop[2] * 1.12, s.drop[1]); r = [a[0] - (b[0] - a[0]), a[1] - (b[0] - a[0]), 2 * (b[0] - a[0])]; round = true; }
    else if (app.entered && app.how === 'draw' && c > 5.06 && c < 5.94) r = story.square('wall');
    if (!r) { if (pad.style.display !== 'none') pad.style.display = 'none'; return; }
    pad.style.cssText = `display:block;left:${r[0].toFixed(1)}px;top:${r[1].toFixed(1)}px;width:${r[2].toFixed(1)}px;height:${r[2].toFixed(1)}px`; pad.className = round ? 'round' : 'pen';
  }
  const onWall = (e) => { const [x, y, s] = story.square('wall'); return [M.clamp((e.clientX - x) / s, 0.01, 0.99), M.clamp(1 - (e.clientY - y) / s, 0.01, 0.99)]; };
  for (const el of [touch, pad]) {
    const at = (e) => { const h = story.hand; h.x = (e.clientX / view.w) * 2 - 1; h.y = 1 - (e.clientY / view.h) * 2; h.on = true; h.idle = 0; story.touch = e.pointerType !== 'mouse'; };
    el.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || !app.entered) return; at(e); const h = story.hand, c = app.C; h.down = h.used = true; h.tap = true; start = [e.clientX, e.clientY, performance.now()]; story.w.last = null;
      if (c > 4.02 && c < 4.97) story.rn.hold = true; if (el === pad && c > 5) yours.pen(onWall(e), true); if (e.pointerType === 'mouse') blow(h);
      try { el.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ }
    });
    el.addEventListener('pointermove', (e) => { if (!story) return; at(e); if (el === pad && app.C > 5 && story.hand.down) for (const p of e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) yours.pen(onWall(p), false); });
    const up = (e) => { if (!story) return; const h = story.hand; if (e.type === 'pointerup' && e.pointerType !== 'mouse' && start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 14 && performance.now() - start[2] < 600) blow(h); story.rn.hold = false; start = null; h.off = e.pointerType !== 'mouse' || e.type !== 'pointerup' ? 2 : 1; if (!h.tap) story.letGo(); }; // a tap shorter than a frame still counts
    ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture'].forEach((t) => el.addEventListener(t, up)); el.addEventListener('contextmenu', (e) => { if (story && story.touch) e.preventDefault(); });
  }
  W.addEventListener('pointermove', (e) => { if (story && e.pointerType === 'mouse' && e.target !== touch && e.target !== pad) { const h = story.hand; h.x = (e.clientX / view.w) * 2 - 1; h.y = 1 - (e.clientY / view.h) * 2; h.on = false; h.idle = 0; if (app.C > 6 || app.C < 0.02) h.on = true; } }, { passive: true });
  /* a touch on the pane, once it is hanging in front of us */
  function blow(h) { const c = app.C; if (c < 1.985 || c > 2.3 || story.br.T > 0) return; const p = story.paneAt(h.x, h.y); if (p) story.strike(p, c); }
  $('#hit').addEventListener('click', () => story.strike([0.08, 0.10], app.C));
  const hold = $('#hold'), press = (v) => (e) => { if (e.type.startsWith('key')) { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); } if (story) story.rn.hold = v || (story.hand.down && app.C > 4 && app.C < 5); }; // leaving the button does not let go of the scene
  ['pointerdown', 'keydown'].forEach((t) => hold.addEventListener(t, press(true))); ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur'].forEach((t) => hold.addEventListener(t, press(false))); hold.addEventListener('contextmenu', (e) => e.preventDefault());

  /* ----------------------------------------------------------------- sound */
  function sing(c, dt) { const s = app.sound; if (s.ready) s.set(story, c, dt, { lid: eyes.lid, foot: M.sat((W.scrollY + W.innerHeight - app.foot) / W.innerHeight), entered: app.entered }); }
  const snd = $('#snd'), bars = $('#snd path'); let barT = 0;
  function show(dt) {
    barT -= dt; if (barT > 0) return; barT = 0.07; const S = app.sound, a = S.ready && S.on ? S.scope() : null; let d = '';
    for (let i = 0; i < 5; i++) { let v = 0; if (a) for (let k = 0; k < 60; k++) v = Math.max(v, Math.abs(a[i * 190 + k * 3])); const l = a ? Math.min(9, 1 + v * 26) : 0; d += `M${3 + i * 5.5} ${14 - l}v${l * 2}`; }
    bars.setAttribute('d', a ? d : 'M4 14h20');
  }
  async function sound(v) {
    const t = (on) => { snd.setAttribute('aria-pressed', String(on)); $('span', snd).textContent = on ? 'الصوت' : 'الصوت مطفأ'; }; t(v);
    try { if (v) await app.sound.start(); else app.sound.enable(false); } catch (e) { console.error(e); app.sound.enable(false); t(false); }
  }
  snd.addEventListener('click', () => sound(snd.getAttribute('aria-pressed') !== 'true'));
  for (const t of ['pointerup', 'touchend', 'keydown']) W.addEventListener(t, () => app.sound.wake(), { passive: true, capture: true });

  $('#again').addEventListener('click', () => { mode('write'); blink(5.5, () => setTimeout(() => { word.focus({ preventScroll: true }); word.select(); }, 700)); });
  $('#replay').addEventListener('click', () => { eyes.t = -1; story.w.age = 0; story.w.t = 0; goTo(0, false); app.C = 0; story.br.T = 0; setTimeout(() => (eyes.t = 0), 900); });
  // Tabbing into something that belongs to another moment brings that moment with it.
  D.addEventListener('focusin', (e) => { const b = e.target.closest && e.target.closest('.beat'); if (b && !b.classList.contains('live')) goTo((+b.dataset.a + Math.min(+b.dataset.b, 7)) / 2, false); });
  if (W.visualViewport) W.visualViewport.addEventListener('resize', () => { const v = W.visualViewport, k = Math.max(0, W.innerHeight - v.height - v.offsetTop), n = v.scale > 1.05 || k < 120 || (story && story.wide) ? 0 : Math.round(k); if (n !== kb) { kb = n; fit(); } });

  /* ----------------------------------------------------------------- start */
  function tierOf(g) {
    const x = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)), touch = W.matchMedia('(pointer: coarse)').matches; let t;
    if (/swiftshader|llvmpipe|software|basic render/i.test(n)) t = -1;
    else if (touch) t = /apple|adreno[^\d]*[78]\d\d|mali-g(7[1-9]|[67]\d\d)|xclipse|immortalis/i.test(n) ? 1 : 0;
    else t = /nvidia|geforce|rtx|radeon (rx|pro)|apple|arc/i.test(n) ? 2 : 1;
    if (Q.has('q')) t = +Q.get('q');
    return { tier: Math.max(t, 0), thin: 1, samples: t > 0 ? 4 : t === 0 ? 2 : 0, budget: [0.32e6, 0.62e6, touch ? 1.0e6 : 1.7e6, 2.9e6][t + 1] };
  }
  const behind = ['#hud', '#main', '#about'].map((s) => $(s)), shut = (v) => behind.forEach((e) => (e.inert = v)); // nothing behind the gate takes focus
  shut(true); $('#gate').classList.add('dark');
  const load = $('#load'), bar = $('#load i'), prog = (v) => bar.style.setProperty('--p', (v * 100).toFixed(0) + '%');
  function flat() { D.documentElement.classList.add('flat'); B.classList.remove('shut'); shut(false); if ($('#gate')) $('#gate').remove(); const h = $('#main h1'); h.className = 'plain'; h.textContent = 'انكسار'; h.insertAdjacentHTML('afterend', '<p class="plain">هذا الموقع يُرسم بالضوء، ومتصفحك أو جهازك لا يسمح بذلك الآن. هذه كلماته وحدها.</p>'); }

  const bytes = async (f) => { const r = await fetch('data/' + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r.arrayBuffer(); }, P = INK.pictures;
  const fit2 = (p, n) => { for (let k = 512; k > n; k >>= 1) p = INK.solver.half(p, k, k); return p; }, plan = (n) => (n > 256 ? [30, 40, 40, 60] : [40, 40, 60]);
  /* After the title: the bird, once for the room and once for the visitor's wall, and then the eye. */
  async function rest() {
    const n = story.n, raw = await P.png(await bytes('bird.png')), look = { floor: 0.06, reach: 0.09, edge: 0, full: 1 };
    let d = await maker.ask({ p: P.cast(fit2(raw, n), n, look), w: n, h: n, plan: plan(n) }); story.bird.put('a', d.moves, n); story.bird.picture('a', d.light, n); story.bird.ok = true;
    d = await maker.ask({ p: P.cast(fit2(raw, 256), 256, look), w: 256, h: 256, plan: plan(256) }); if (!yours.met) story.mine.set(d.moves, 256, d.light, 256);
    story.eye.prepare(await P.png(await bytes('eye.png')), 256, maker);
  }
  async function boot() {
    gl = INK.initGL(cv); if (!gl) { flat(); return; } q = app.q = tierOf(gl);
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); run(false); }); cv.addEventListener('webglcontextrestored', () => { if (app.entered) remember(); W.location.reload(); });
    prog(0.05); maker = app.maker = new INK.Maker('js/solver.js'); await wait(20);
    const tn = q.tier > 1 ? 512 : 256, title = bytes('title.png').then(P.png).then((a) => maker.ask({ p: P.cast(fit2(a, tn), tn, { floor: 0.10, reach: 0.085 }), w: tn, h: tn, plan: plan(tn) }));
    story = app.story = new INK.Story(q); story.still = calm.matches; fig = new INK.LabFigure($('#fig')); yours = app.yours = new INK.Yours(story, maker); yours.sing = (y, v) => app.sound.bow(y, v);
    const all = INK.programs, t0 = performance.now(); for (;;) { const n = all.filter((p) => p.compiled).length; prog(0.08 + (0.5 * n) / all.length); if (n === all.length || performance.now() - t0 > 25000) break; await wait(40); } // shaders compile off the main thread where the browser allows it
    await Promise.race([Promise.all([['400 40px "Inkisar Pen"', 'ضوء'], ['300 20px "Inkisar Sans"', 'ضوء'], ['400 20px "Inkisar Sans"', 'ضوء']].map(([f, t]) => D.fonts.load(f, t).catch(() => {}))), wait(4000)]);
    story.bake(); prog(0.66); await wait(0); measure(); size(true); prog(0.72);
    const d = await title; story.title.set(d.moves, tn, d.light, tn); prog(0.8); await wait(0);
    // draw every scene once behind closed lids, so that nothing stutters later
    if (!Q.has('fast')) { story.lid = 1; for (const [c, T] of [[0.3], [0.9], [1.6], [2.5, 3], [3.2], [3.56], [3.85], [4.3], [5.5], [6.3]]) { if (T) story.br.T = T; const w = story.step(1 / 60, c); story.draw(c, w); story.br.T = 0; prog(0.8 + c * 0.03); await wait(0); } story.w.age = 0; story.pool.calmDown && story.pool.calmDown(); }
    story.lid = 0; prog(1); app.ready = true; load.classList.add('ok'); $('#gate').classList.remove('dark'); app.C = 0; W.scrollTo(0, 0); run(true);
    word.value = word.value || store.get('inkisar.word') || ''; app.how = 'write'; app.sound.prepare().catch(() => {}); rest().catch((e) => console.error(e));
  }
  const ready = () => new Promise((r) => { const f = () => (app.ready ? r() : setTimeout(f, 60)); f(); });
  async function enter(withSound) {
    if (app.entering) return; app.entering = true; sound(!!withSound); $$('#gate button').forEach((b) => (b.disabled = true)); await ready();
    $('#gate').classList.add('open'); B.classList.remove('shut'); shut(false); app.C = 0; W.scrollTo(0, 0); measure(); if (back > 0.3) { goTo(back, false); app.C = readC(); story.w.age = 9; } back = 0;
    await wait(300); measure(); eyes.t = 0; story.awake = true; await wait(calm.matches ? 50 : 700); app.entered = true;
  }
  $('#go').addEventListener('click', () => enter(true)); $('#hush').addEventListener('click', () => enter(false));
  W.addEventListener('resize', () => { if (!app.ready) return; measure(); size(false); });
  D.addEventListener('visibilitychange', () => { if (!app.ready) return; run(!D.hidden); app.sound.suspend(D.hidden); });
  if ('scrollRestoration' in W.history) W.history.scrollRestoration = 'manual';
  Object.assign(app, { goTo, blink, tick, run, size, enter, measure, view, eyes, mode });
  boot().catch((e) => { console.error(e); flat(); });
})();
