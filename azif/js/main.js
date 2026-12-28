/* Azif: the night itself. Scrolling is time; the sand, the light and the sound answer to it. */
(function () {
  'use strict';
  const AZ = window.AZ, M = AZ.M, D = document, W = window, B = D.body;
  const $ = (s, r) => (r || D).querySelector(s), $$ = (s, r) => Array.from((r || D).querySelectorAll(s));
  const ar = (v) => String(v).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
  const calm = W.matchMedia('(prefers-reduced-motion: reduce)'), Q = new URLSearchParams(W.location.search);
  const store = { get(k) { try { return W.localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { W.localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
  const DEFAULT = 'عزيف';
  const app = (AZ.app = { C: 0, goal: 0, time: 0, entered: false, ready: false, scale: 1, name: DEFAULT, sound: new AZ.Sound() });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // The page may live inside claude.ai, which saves files and lends the microphone on its own terms.
  const host = W.claude && typeof W.claude.use === 'function' ? (k) => W.claude.use(k).catch(() => null) : () => Promise.resolve(null);
  // The hour to return to after a reload that the visitor did not ask for: a new version, or the microphone being allowed.
  let back = 0, toSing = false;
  { const [c, t, s] = (store.get('azif.back') || '').split(' ').map(Number); if (Date.now() - t < 180000) { back = c || 0; toSing = s === 1; } store.set('azif.back', ''); }
  const remember = (s) => store.set('azif.back', app.C.toFixed(3) + ' ' + Date.now() + ' ' + (s ? 1 : 0));
  try {
    const hot = (W.claude && W.claude.hot) || {};
    if (hot.ready) hot.ready((d) => { if (d && d.c > 0.3 && !app.entered) back = +d.c; });
    if (hot.snapshot) hot.snapshot(() => ({ c: app.entered ? app.goal : back }));
  } catch (e) { /* only a convenience */ }

  /* ------------------------------------------------------ the page as a clock */
  const CH = $$('.ch'), N = CH.length, tops = [], highs = [];
  CH.forEach((s) => (s.style.height = s.dataset.h + 'svh'));
  function measure() { CH.forEach((s, i) => { tops[i] = s.offsetTop; highs[i] = s.offsetHeight; }); app.foot = $('#about').offsetTop; }
  function readC() { const y = W.scrollY; for (let i = 0; i < N; i++) if (y < tops[i] + highs[i] || i === N - 1) return i + M.sat((y - tops[i]) / highs[i]); return 0; }
  function goTo(c, smooth) { const i = Math.min(N - 1, Math.floor(c)); W.scrollTo({ top: tops[i] + (c - i) * highs[i] + 1, behavior: smooth && !calm.matches ? 'smooth' : 'auto' }); }

  // twelve hours, eight of them stops
  const HOURS = ['الشفق', 'الغسق', 'العتمة', 'السُّدفة', 'الفحمة', 'الزُّلّة', 'الزُّلفة', 'البُهرة', 'السَّحَر', 'الفجر', 'الصبح', 'الصباح'], STOP = [null, 0, 1, null, 2, null, 3, 4, 5, 6, null, 7], REST = [0.02, 0.12, 0.10, 0.16, 0.42, 0.3, 0.6, 0.55];
  const navL = [];
  HOURS.forEach((h, k) => {
    const li = D.createElement('li'), i = STOP[k];
    if (i == null) li.appendChild(D.createElement('i'));
    else {
      const a = D.createElement('a'), s = D.createElement('span');
      a.href = '#' + CH[i].id; s.textContent = h; a.appendChild(s); li.appendChild(a); navL[i] = a;
      a.addEventListener('click', (e) => { e.preventDefault(); goTo(i + REST[i], true); });
    }
    $('#hours ol').appendChild(li);
  });

  const beats = $$('.beat').map((el) => ({ el, a: +el.dataset.a, b: +el.dataset.b, when: el.dataset.when, live: false }));
  let shownCh = -1, hourT = 0;
  function pageState(c) {
    for (const b of beats) {
      const live = app.entered && c >= b.a && c < b.b && (!b.when || night[b.when]);
      if (live !== b.live) { b.live = live; b.el.classList.toggle('live', live); b.el.dispatchEvent(new CustomEvent(live ? 'live' : 'gone')); }
    }
    const i = Math.min(N - 1, Math.floor(c + 0.02));
    if (i !== shownCh) {
      shownCh = i;
      navL.forEach((a, k) => (k === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
      $('#hour').classList.add('swap'); clearTimeout(hourT);
      hourT = setTimeout(() => { $('#hour b').textContent = CH[i].dataset.name; $('#hour span').textContent = 'الساعة ' + CH[i].dataset.nth + ' من الليل'; $('#hour').classList.remove('swap'); }, 420);
    }
    B.classList.toggle('day', c > 6.85);
    B.classList.toggle('late', W.scrollY > app.foot - W.innerHeight * 0.75);
  }

  /* ---------------------------------------------------------------- scenes */
  let gl, q, desert, post, ros, plate, grains, cam = null, view = {};
  const cv = $('#scene'), rig = {};

  // How much of the screen the words need, from the bottom edge up. The name form grows with a long
  // name and climbs above an on-screen keyboard; the plate glides out of its way (view.sign follows view.need).
  const room = (sel, min) => { const r = $(sel).getBoundingClientRect(); return Math.max(min, r.height ? (view.h || 720) - r.top + 40 : 0); };
  const formRoom = () => { view.need = room('#sahar .name', view.tall ? 290 : 270); };
  function rigs(asp, gliding) {
    const tall = asp < 0.85; view.tall = tall; view.asp = asp;
    if (!gliding) { formRoom(); view.sign = view.need; }
    view.box = tall ? [0.06, -0.06, 0.84, 0] : [0.07, -0.10, M.clamp(0.46 * (1.78 / asp), 0.40, 0.72), 0];
    rig.night = new AZ.Rig(tall ? [
      { c: 0, pos: [8, 7, 36], at: [-9, 12.5, -50], fov: 50 }, { c: 0.55, pos: [8, 7.1, 34], at: [-9, 12.7, -50], fov: 50 },
      { c: 1.02, pos: [16, 22, 52], at: [-20, 40, -90], fov: 54 }, { c: 1.34, pos: [18, 25, 54], at: [-22, 41, -90], fov: 54 },
      { c: 1.60, pos: [22, 48, 62], at: [-32, 6, -120], fov: 56, sh: 0.18 }, { c: 1.92, pos: [16, 50, 54], at: [-34, 4, -120], fov: 56, sh: 0.18 },
      { c: 2.12, pos: [-5, 8.6, 9.5], at: [-7, 12, -50], fov: 56, sh: 0.12 }, { c: 2.72, pos: [-6.5, 8.4, 6], at: [-7, 12, -50], fov: 56, sh: 0.12 },
      { c: 2.92, pos: [-7, 7, -22], at: [-7, 6.4, -46], fov: 48 }, { c: 3.08, pos: [-7, 5.6, -37], at: [-6.6, 4.4, -46], fov: 40 },
    ] : [
      { c: 0, pos: [10, 7, 32], at: [-9, 11.5, -50], fov: 35 }, { c: 0.55, pos: [9.4, 7.1, 30.4], at: [-9, 11.7, -50], fov: 35 },
      { c: 1.02, pos: [20, 23, 52], at: [-20, 41, -90], fov: 40 }, { c: 1.34, pos: [23, 26, 54], at: [-24, 43, -90], fov: 40 },
      { c: 1.60, pos: [30, 48, 62], at: [-36, 10, -130], fov: 42 }, { c: 1.92, pos: [22, 50, 54], at: [-38, 8, -130], fov: 42 },
      { c: 2.12, pos: [-4.6, 8.7, 5.5], at: [-9.2, 14.8, -50], fov: 36 }, { c: 2.72, pos: [-6.6, 8.4, 2.6], at: [-9.6, 14.8, -50], fov: 36 },
      { c: 2.92, pos: [-7, 7, -22], at: [-6.5, 6.6, -46], fov: 35 }, { c: 3.08, pos: [-7, 5.6, -37], at: [-6.4, 4.6, -46], fov: 32 },
    ]);
    rig.grains = new AZ.Rig(tall ? [
      { c: 2.94, pos: [0, 9.5, 17], at: [0, 0.4, -3], fov: 46, sh: -0.10 }, { c: 3.14, pos: [0, 6.0, 14.5], at: [0, 1.2, -4], fov: 44, sh: -0.22 }, { c: 3.75, pos: [0, 5.2, 12.4], at: [0, 1.2, -5], fov: 44, sh: -0.22 }, { c: 4.08, pos: [0, 10, 12], at: [0, 0, 0], fov: 46 },
    ] : [
      { c: 2.94, pos: [0, 8.5, 16.5], at: [0, 0.4, -3], fov: 32 }, { c: 3.14, pos: [0, 5.0, 14.2], at: [0, 1.3, -4], fov: 31, sh: -0.20 }, { c: 3.75, pos: [0.8, 4.4, 12.4], at: [0.2, 1.4, -5], fov: 31, sh: -0.20 }, { c: 4.08, pos: [0, 9, 12], at: [0, 0, 0], fov: 32 },
    ]);
    // The plate shares the screen with words: beside them when there is width, above them when there is not.
    const fov = tall ? 44 : 34, tn = Math.tan((fov * Math.PI) / 360), Dt = Math.max(1.16 / tn, 1.16 / (tn * asp)), px = view.h || 720, side = asp >= 1.45, low = px < 520;
    const inset = Math.max(0, parseFloat(getComputedStyle($('#hud')).paddingTop) - 18 || 0);
    const key = (c, el, o) => { // o: ui = pixels taken by text below, hw/hh = largest half width and height on screen
      const e = (el * Math.PI) / 180, top = (tall ? 84 : low ? 10 : 46) + inset, free = Math.max(0.14, (px - (o.ui || 0) - top) / px), hh = o.ui ? free * 0.95 : o.hh || 0.84;
      return { c, pos: [el, Math.max(1 / (tn * asp * o.hw) + 0.8 * Math.cos(e), (Math.sin(e) * 1.05) / (tn * hh)) * (o.k || 1), 0], at: [0, 0, 0], fov, sx: o.sx || 0, sh: o.ui ? 1 - (2 * top) / px - free : 0 };
    };
    const talk = side ? { hw: 0.5, sx: -0.28 } : { hw: 0.86, ui: room('#buhra .say', tall ? 250 : 220) }, play = { hw: tall ? 0.9 : 0.66, ui: room('#buhra .do', tall ? 326 : low ? 156 : 236) }, sign = side ? { hw: 0.5, sx: -0.27, hh: 0.88 } : { hw: 0.9, ui: view.sign };
    rig.plate = new AZ.Rig([
      key(3.95, 70, Object.assign({}, talk, { k: 1.3, sx: 0 })), key(4.14, side ? 46 : 50, talk), key(4.31, side ? 47 : 51, talk), key(4.40, 52, play), key(4.92, 56, play),
      key(5.08, 66, sign), key(5.83, 70, sign), { c: 5.95, pos: [90, Dt, 0], at: [0, 0, 0], fov },
    ]);
    const H = 34 * Dt;
    rig.dawn = new AZ.Rig(tall ? [
      { c: 5.9, pos: [0, H, 0.1], at: [0, 0, 0], fov }, { c: 6.10, pos: [0, H * 0.98, 0.1], at: [0, 0, 0], fov }, { c: 6.46, pos: [0, 112, 78], at: [0, 0, 2], fov: 56 },
      { c: 6.98, pos: [1, 78, 86], at: [0, 1, -8], fov: 57, sh: -0.04 }, { c: 7.44, pos: [4, 36, 76], at: [-3, 8, -28], fov: 56, sh: -0.12 }, { c: 8, pos: [4, 30, 72], at: [-5, 12, -40], fov: 56, sh: -0.12 },
    ] : [
      { c: 5.9, pos: [0, H, 0.1], at: [0, 0, 0], fov }, { c: 6.10, pos: [0, H * 0.97, 0.1], at: [0, 0, 0], fov }, { c: 6.46, pos: [1, 62, 56], at: [0, 0, 1], fov: 42 },
      { c: 7.0, pos: [5, 33, 57], at: [0, 0, -14], fov: 48 }, { c: 7.5, pos: [6, 24, 56], at: [-2, 4, -30], fov: 48 }, { c: 8, pos: [6, 20, 54], at: [-4, 7, -40], fov: 48 },
    ]);
  }

  // slow handheld drift plus a little parallax from the pointer
  function sway(k) {
    if (calm.matches) return [0, 0];
    const t = app.time;
    return [(Math.sin(t * 0.21) * 0.35 + Math.sin(t * 0.13 + 2) * 0.35 + ptr.px * 0.9) * k, (Math.sin(t * 0.17 + 1) * 0.3 + ptr.py * -0.45) * k];
  }
  function camOf(r, c, k, polar) {
    const p = r.at(c), s = sway(k), w = post.w, h = post.h;
    let pos = p.pos;
    if (polar) { const e = (pos[0] * Math.PI) / 180, d = pos[1]; pos = [0, Math.sin(e) * d, Math.cos(e) * d + 1e-4]; }
    return AZ.camera([pos[0] + s[0], pos[1] + s[1], pos[2]], p.at, p.fov, w, h, p.roll, p.sh || p.sx ? [p.sx, p.sh] : null);
  }

  /* --- night: the word, the hand, the slide */
  const night = (app.night = { word: 'none', written: false, energy: 0, song: 0, hiss: 0, busy: 0, heal: 0, acc: 0, last: null, idle: 0, ghost: -1, slide: -1, told: false });
  function bakeWord() {
    const p = rig.night.at(0), h = AZ.camera(p.pos, p.at, p.fov, post.w, post.h, 0, p.sh ? [0, p.sh] : null), b = view.box;
    desert.bakeCarve(h.vp, [b[0], b[1], b[2], (b[2] * view.asp) / app.word.aspect]);
  }
  function freshSlope() { desert.clearSim(); desert.weather(q.tier ? 110 : 60, 3); night.word = 'none'; night.written = false; desert.carve.on = false; }
  function nightStep(dt, c) {
    const n = night;
    if (app.entered && c < 1.2 && n.word === 'none' && n.heal <= 0) { n.word = 'writing'; desert.carve.t = -0.12; desert.carve.on = true; }
    if (n.word === 'writing') { desert.carve.t += dt / (calm.matches ? 1.2 : 5.4); n.busy = 1.4; n.hiss = Math.max(n.hiss, 0.22); if (desert.carve.t > 1.04) { desert.carve.on = false; n.word = 'done'; n.written = true; } }
    if (c > 1.37 && n.word !== 'none') { desert.carve.on = false; n.word = 'none'; n.written = false; n.heal = 2.4; }
    if (n.heal > 0) { n.heal -= dt; n.busy = 0.6; }
    let seg = null, amt = 0;
    const hand = c > 2.12 && c < 2.92;
    if (hand && cam && ptr.on && (ptr.kind === 'mouse' || ptr.down)) {
      const r = ray(ptr.x, ptr.y), hit = desert.pick(r[0], r[1]);
      if (hit && hit[0] > -33 && hit[0] < 31 && hit[1] > 0.7 && hit[1] < 32) {
        const l = n.last;
        if (l) { const d = Math.hypot(hit[0] - l[0], hit[1] - l[1]); if (d > 0.02 && d < 14) { seg = [l[0], l[1], hit[0], hit[1]]; amt = ptr.down ? 1 : 0.55; n.energy = Math.min(1, n.energy + Math.min(d, 3) * (ptr.down ? 0.085 : 0.05)); n.hiss = Math.min(1, n.hiss + d * 0.12); n.idle = 0; n.told = true; n.ghost = -1; } }
        n.last = hit;
      } else n.last = null;
    } else n.last = null;
    // the man who climbed the slope, and later a quiet invitation
    if (c > 2.27 && c < 2.44 && n.slide < 0) n.slide = 0;
    if (c < 2.1 || c > 2.95) { n.slide = -1; n.told = false; n.idle = 0; }
    let kick = null;
    if (n.slide >= 0 && n.slide < 1.6) { n.slide += dt; const u = n.slide / 1.6; kick = [M.mix(1, -7, u) + Math.sin(u * 9), M.mix(5, 15, u), 1.5, 0.10]; n.energy = Math.min(1, n.energy + dt * 0.75); n.hiss = Math.max(n.hiss, 0.75 * (1 - u)); n.busy = 5; }
    if (c > 2.46 && c < 2.72 && !n.told) {
      n.idle += dt;
      if (n.ghost < 0 && n.idle > 2.6) { n.ghost = 0; n.gp = null; }
      if (n.ghost >= 0) { n.ghost += dt / 1.7; const u = M.smooth(0, 1, n.ghost), p = view.tall ? [M.mix(3, -11, u), 9 + 4 * u + Math.sin(u * 6) * 1.2] : [M.mix(12, -11, u), 8 + 5 * u + Math.sin(u * 6) * 1.4]; if (n.gp) { seg = [n.gp[0], n.gp[1], p[0], p[1]]; amt = 0.9; n.energy = Math.min(0.8, n.energy + dt * 0.5); n.hiss = Math.max(n.hiss, 0.4); } n.gp = p; if (n.ghost >= 1) { n.ghost = -1; n.idle = -7; } }
    }
    if (seg || n.energy > 0.03) n.busy = 5.5;
    n.busy -= dt;
    desert.margin = c > 1.95 ? -0.015 : 0.045; // the visitor's slope is primed, the written one holds its shape
    if (n.busy > 0) {
      n.acc = Math.min(n.acc + dt, 0.05);
      let k = 0;
      while (n.acc >= 1 / 60 && k < 2) { desert.stepSim(1 / 60, { brush: seg && k === 0 ? { seg, r: 1.25, depth: 0.16, push: 0.10, amt } : null, kick, heal: n.heal > 0 ? 0.03 : 0 }); n.acc -= 1 / 60; k++; }
    }
    n.energy *= Math.exp(-dt / 2.4); n.hiss *= Math.exp(-dt / 0.32);
    const goal = M.smooth(0.10, 0.75, n.energy);
    n.song += (goal - n.song) * M.damp(goal > n.song ? 1.5 : 0.75, dt);
    desert.pulses.forEach((p) => { if (p[3] > 0.002) { p[2] += dt * (16 + p[2] * 0.22); p[3] *= Math.exp(-dt * 0.62); } else p[3] = 0; });
  }
  function drawNight(c, target) {
    const env = AZ.envNight(M.smooth(0.15, 1.15, c), view.tall);
    cam = camOf(rig.night, c, 1 - 0.6 * M.smooth(2.1, 2.3, c));
    desert.bakeRelief(env, app.time);
    desert.render(cam, env, app.time, { scene: 'night', target: post.ms });
    post.ms.resolve(target);
    view.env = env;
  }

  /* --- grains: many small clocks */
  const crowd = (app.crowd = { hold: false, pull: 0, level: 0, sync: 0 });
  function grainStep(dt, c) {
    const s = crowd, want = Math.max(s.hold ? 1 : 0, M.smooth(3.58, 3.70, c));
    s.pull += (want - s.pull) * M.damp(want > s.pull ? 1.1 : 0.9, dt);
    grains.step(Math.min(dt, 0.04), s.pull);
    s.sync += (M.smooth(0.12, 0.97, grains.order) - s.sync) * M.damp(5, dt);
  }
  function drawGrains(c, target) {
    cam = camOf(rig.grains, c, 0.35);
    const s = crowd.sync, d = M.len(M.sub(cam.pos, [0, 0.8, 1.2]));
    grains.render(cam, { target: post.gb, time: app.time, amp: 0.05 + 0.17 * s, glow: 0.28 + 1.5 * s, focus: d });
    post.dof(target, post.h * (view.tall ? 0.022 : 0.030), q.tier > 1 ? 58 : q.tier ? 40 : 26);
  }

  /* --- plate and rosette */
  const DEMO = [368, 756, 1024, 1588, 1316, 2020];
  const tone = (app.tone = { f: 368, goal: 368, mine: false, k: 0, t: 0, agit: 0, on: 0, pours: 0, touch: [0, 0, 0.13, 0], ang: 0, mic: null });
  const name = (app.shamsa = { s: null, blend: 0, kick: 0, heap: true });
  function plateStep(dt, c) {
    const t = tone, n = name;
    if (Math.abs(view.need - view.sign) > 0.5) { view.sign += (view.need - view.sign) * M.damp(6, dt); if (Math.abs(view.need - view.sign) < 1) view.sign = view.need; rigs(view.asp, true); }
    if (!t.pours) { plate.pour(); t.pours = 1; t.on = -1.0; }
    t.on += dt;
    if (!t.mine && !t.mic && c > 4.3 && c < 5) { t.t += dt; if (t.t > 6.5) { t.t = 0; t.k = (t.k + 1) % DEMO.length; t.goal = DEMO[t.k]; } }
    const pf = t.f; t.f *= Math.pow(t.goal / t.f, M.damp(t.mic ? 14 : 7, dt)); if (Math.abs(t.goal - t.f) < 0.3) t.f = t.goal;
    t.agit = Math.max(t.agit * Math.exp(-dt / 0.9), Math.min(1, Math.abs(t.f - pf) * 0.05));
    n.blend += (M.smooth(5.0, 5.1, c) - n.blend) * M.damp(4, dt);
    if (n.blend < 0.002) n.blend = 0; if (n.blend > 0.998) n.blend = 1;
    // a finger on the metal
    let pin = null;
    if (ptr.down && c > 4.12 && c < 4.95 && cam && ptr.pad) { const r = ray(ptr.x, ptr.y), p = plate.pick(r[0], r[1]); if (p && Math.max(Math.abs(p[0]), Math.abs(p[1])) < 0.98) pin = p; }
    t.touch[3] += ((pin ? 1 : 0) - t.touch[3]) * M.damp(12, dt); if (t.touch[3] < 0.01) t.touch[3] = 0;
    if (pin) { t.touch[0] = pin[0]; t.touch[1] = pin[1]; t.held = pin; }
    plate.freq = t.f;
    const had = plate.pin; plate.pin = pin ? [Math.round(pin[0] * 80) / 80, Math.round(pin[1] * 80) / 80, 1] : null;
    if (!!had !== !!plate.pin) t.agit = Math.max(t.agit, 0.8);
    if (n.blend < 1) plate.updateField(dt, false);
    n.kick = Math.max(0, n.kick - dt);
    const res = M.clamp(plate.level / 40, 0.45, 1.05), live = M.smooth(0, 0.6, t.on);
    plate.drive = live * M.mix(res, 1 + 0.5 * M.sat(n.kick), n.blend) * (1 - 0.5 * M.smooth(5.82, 5.92, c));
    const k = Math.max(1, Math.min(2, Math.round(dt * 60)));
    const o = plateO(); for (let i = 0; i < k; i++) plate.step(dt / k, o);
  }
  const plateO = () => ({ time: app.time, noise: desert.noise, ripples: desert.rip, shape: name.blend, rosette: ros.fieldT, blend: name.blend, touch: tone.touch });
  function drawPlate(c, target) {
    cam = camOf(rig.plate, c, 0.05 * (1 - M.smooth(5.7, 5.9, c)), true);
    plate.render(cam, Object.assign(plateO(), { target: post.ms }));
    post.ms.resolve(target);
  }

  /* --- dawn over the rosette */
  const dawn = (app.dawn = { gone: -1, HALF: 44, R: 34 });
  function drawDawn(c, target) {
    const d = dawn, sel = c < 6.5 ? M.mix(-5.5, 0.4, M.smooth(6.08, 6.5, c)) : c < 7 ? M.mix(0.4, 4.6, (c - 6.5) * 2) : M.mix(4.6, 9.5, M.smooth(7, 8, c) * 0.9 + 0.1 * (c - 7));
    const env = AZ.envDawn(sel, view.tall ? M.mix(-28, -10, M.smooth(6.75, 7.15, c)) : -26);
    const gone = M.smooth(7.06, 7.46, c), S = d.sheet || (d.sheet = ros.sheet(q.tier > 1 ? 2048 : q.tier ? 1280 : 768, d.HALF / d.R));
    if (name.heap) { ros.draw(S, name.s); name.heap = false; d.gone = -1; }
    if (Math.abs(gone - d.gone) > 0.0015) { ros.blow(S, gone, env.wind); d.gone = gone; d.lit = null; }
    if (!d.lit || M.len(M.sub(env.keyDir, d.lit)) > 4e-4) { desert.bakePatchRelief(S.heap, d.HALF, 0.62, env, S.rel); d.lit = env.keyDir.slice(); }
    env.dust = M.mix(0.25, 0.95, M.smooth(7.02, 7.2, c) * (1 - 0.55 * M.smooth(7.5, 7.8, c)));
    cam = camOf(rig.dawn, c, 0.9 * M.smooth(6.12, 6.5, c));
    desert.render(cam, env, app.time, { scene: 'dawn', target: post.ms, patch: { rect: [0, 0, d.HALF, 0], relief: S.rel, height: S.heap, amp: 0.62 } });
    post.ms.resolve(target);
    d.sel = sel;
  }

  /* ----------------------------------------------------------------- frame */
  const CUT = [[2.94, 3.08, 0], [3.95, 4.08, 2], [5.94, 6.05, 1]], DRAW = [drawNight, drawGrains, drawPlate, drawDawn], GR = ['night', 'grains', 'plate', 'dawn'];
  function where(c) { for (let i = 0; i < CUT.length; i++) { if (c < CUT[i][0]) return [i, i, 0, 1]; if (c < CUT[i][1]) return [i, i + 1, (c - CUT[i][0]) / (CUT[i][1] - CUT[i][0]), CUT[i][2]]; } return [3, 3, 0, 1]; }
  function simulate(dt, c) {
    const w = where(c), has = (i) => w[0] === i || w[1] === i;
    if (has(0)) nightStep(dt, c); else { night.song *= Math.exp(-dt * 2); night.hiss *= Math.exp(-dt * 4); }
    if (has(1)) grainStep(dt, c);
    if (has(2)) plateStep(dt, c); else { tone.pours = 0; }
    return w;
  }
  function draw(c, w, target) {
    let g = AZ.GRADE[GR[w[0]]];
    if (w[0] === w[1]) DRAW[w[0]](c, post.a);
    else {
      DRAW[w[0]](c, post.a); DRAW[w[1]](c, post.b);
      const t = M.smooth(0, 1, w[2]);
      post.mix(post.a, post.b, t, calm.matches ? 1 : w[3], view.tall ? 30 : 46, post.c);
      g = AZ.mixGrade(g, AZ.GRADE[GR[w[1]]], t);
    }
    g = Object.assign({}, g); g.fade = app.fade == null ? 1 : app.fade;
    post.final(w[0] === w[1] ? post.a : post.c, g, app.time, target || null);
    view.cam = cam;
  }

  let last = 0, raf = 0, slow = [], calmT = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const gap = now - last; last = now;
    const dt = M.clamp(gap / 1000, 0.001, 0.05);
    tick(dt); adapt(gap);
  }
  function tick(dt) {
    app.time += dt;
    app.goal = readC();
    app.C = calm.matches ? app.goal : app.C + (app.goal - app.C) * M.damp(Math.abs(app.goal - app.C) > 1.2 ? 9 : 5.2, dt);
    if (Math.abs(app.goal - app.C) < 0.0004) app.C = app.goal;
    const c = app.C;
    ptr.px += (ptr.nx - ptr.px) * M.damp(2.5, dt); ptr.py += (ptr.ny - ptr.py) * M.damp(2.5, dt);
    app.fade = app.fade == null ? 0 : Math.min(1, app.fade + dt / 1.6);
    pageState(c);
    const w = simulate(dt, c);
    if (W.scrollY < app.foot) draw(c, w); // nothing to draw once the notes cover the screen
    sing(c, dt); show(c, dt);
  }
  // Trade pixels for smoothness when the device asks for it. If fewer pixels do not help
  // (a screen capped at 30 Hz, a slow processor), give the sharpness back and stop asking.
  const pace = { med: 0, was: 1, done: false, sum: 0 };
  function adapt(gap) {
    if (gap > 2000 || !app.entered || pace.done) { slow.length = pace.sum = 0; return; }
    slow.push(gap); pace.sum += gap;
    if (slow.length < 40 && (pace.sum < 3000 || slow.length < 10)) return; // forty frames, or three seconds of fewer
    const s = slow.slice(slow.length >> 2).sort((x, y) => x - y), med = s[s.length >> 1]; slow = []; pace.sum = 0;
    if (pace.med && med > pace.med * 0.94) { app.scale = pace.was; pace.done = true; size(true); return; }
    pace.med = 0;
    if (med > 22.5 && app.scale > 0.46) { pace.med = med; pace.was = app.scale; app.scale = Math.max(0.45, app.scale * M.clamp(Math.sqrt(17 / med), 0.66, 0.9)); size(true); }
  }
  function run(v) { cancelAnimationFrame(raf); if (v) { last = performance.now(); raf = requestAnimationFrame((t) => { last = t; frame(t); }); } }

  let turnT = 0;
  function size(force) {
    const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(W.devicePixelRatio || 1, 2);
    if (!force && w === view.w && h === view.h && dpr === view.dpr) return;
    // a phone's address bar changes the height alone, and that must not wipe the slope
    const first = !view.asp, turned = !first && Math.abs(w / h - view.asp) > (w === view.w ? 0.3 * view.asp : 0.02);
    view.w = w; view.h = h; view.dpr = dpr;
    const k = Math.min(1, Math.sqrt(q.budget / (w * h * dpr * dpr))) * app.scale;
    cv.width = Math.max(64, Math.round(w * dpr * k)); cv.height = Math.max(64, Math.round(h * dpr * k));
    post.resize(cv.width, cv.height);
    if (first || turned || Math.abs(h - view.rh) > 24) { rigs(w / h); view.rh = h; }
    if (first) bakeWord();
    else if (turned) { clearTimeout(turnT); turnT = setTimeout(() => { bakeWord(); freshSlope(); }, 260); } // a new shape of screen: the hand writes again
  }

  /* ----------------------------------------------------------------- sound */
  function sing(c, dt) {
    const s = app.sound; if (!s.ready) return;
    const n = night, inN = 1 - M.smooth(2.92, 3.06, c), inG = M.smooth(2.96, 3.1, c) * (1 - M.smooth(3.93, 4.05, c)), inP = M.smooth(4.02, 4.14, c) * (1 - M.smooth(5.0, 5.12, c)), inR = M.smooth(5.0, 5.12, c) * (1 - M.smooth(5.88, 6.0, c)), inD = M.smooth(5.95, 6.2, c);
    const gust = M.smooth(7.04, 7.16, c) * (1 - M.smooth(7.44, 7.6, c)), foot = M.sat((W.scrollY + W.innerHeight - app.foot) / W.innerHeight);
    s.set({
      wind: (inN * M.mix(0.52, 0.34, M.smooth(1.9, 2.1, c)) + inD * (0.24 + 0.6 * gust)) * (1 - 0.8 * foot), gust, howl: 1.1 * inN + 0.6 * inD,
      hiss: inN * n.hiss, song: inN * n.song * 0.95 + inD * M.smooth(7.6, 7.9, c) * 0.24 * (1 - foot),
      grains: inG * (0.62 + 0.3 * crowd.sync), sync: crowd.sync,
      plate: inP * M.sat(tone.on) * M.clamp(plate.level / 55, 0.25, 1) * (tone.mic ? 0 : 1) * (1 - 0.35 * tone.touch[3]), freq: tone.f, hop: inP * M.sat(tone.on + 0.4) * (0.10 + 0.9 * tone.agit) + inR * M.sat(name.kick) * 0.5,
      pad: inR * 0.30 + inD * M.smooth(6.08, 6.6, c) * (1 - 0.65 * M.smooth(7.1, 7.5, c)) * (1 - foot),
    }, app.time);
    if (c > 6.42 && c < 7.05 && !name.sungAtDawn) { name.sungAtDawn = true; s.playName(name.s, { beat: 0.62, vol: 0.85, delay: 0.1 }); }
    if (c < 6) name.sungAtDawn = false;
  }

  /* -------------------------------------------------------- live read-outs */
  const sc = $('#scope'), sx = sc.getContext('2d'), hz = $('#hz'), arc = $('#hold .arc'), needle = $('.needle'), freq = $('#freq'), toneI = $('#tone'), star = $('#star'), pad = D.createElement('div');
  pad.id = 'pad'; pad.setAttribute('aria-hidden', 'true'); pad.style.cssText = 'position:fixed;touch-action:none;display:none;cursor:crosshair'; $('#touch').after(pad);
  const bars = $('#snd path'); let barT = 0, hzOn = null, fTxt = '';
  function show(c, dt) {
    if (c > 2.42 && c < 2.78) {
      const w = sc.width, h = sc.height, S = app.sound, a = S.ready && S.on ? S.scope() : null, E = night.song;
      sx.clearRect(0, 0, w, h); sx.beginPath(); sx.lineWidth = 2.4; sx.strokeStyle = 'rgba(236,197,141,.95)';
      for (let i = 0; i <= 160; i++) { const u = i / 160, t = app.time * 7 + u * 13, v = a ? a[(u * 900) | 0] * 1.5 : (Math.sin(t * 2.2) * 0.6 + Math.sin(t * 4.4 + 1) * 0.3 + Math.sin(t * 6.6) * 0.16) * E * 0.7 + (M.hash(i + app.time) - 0.5) * night.hiss * 0.5; const y = h / 2 - M.clamp(v, -1, 1) * h * 0.46; i ? sx.lineTo(u * w, y) : sx.moveTo(0, y); }
      sx.stroke();
      const on = E > 0.12; if (on !== hzOn) { hzOn = on; hz.textContent = on ? 'يعزف: ' + ar(98) + ' هرتز' : 'ساكن'; hz.classList.toggle('on', on); }
    }
    if (c > 3 && c < 4) arc.style.strokeDasharray = `${(crowd.sync * 100).toFixed(1)} 100`;
    if (c > 4.05 && c < 5.05) {
      const u = (tone.f - 110) / 2010, t = ar(Math.round(tone.f)) + ' هرتز';
      needle.style.left = (u * 100).toFixed(2) + '%';
      if (t !== fTxt) { fTxt = t; freq.textContent = t; if (!tone.drag) toneI.value = Math.round(tone.f); toneI.setAttribute('aria-valuetext', t); }
      const p = cam && M.xform(cam.vp, [0, 0, 0]), e = M.xform(cam.vp, [1, 0, 0]), b = M.xform(cam.vp, [0, 0, 1]), f = M.xform(cam.vp, [0, 0, -1]);
      const L = view.w, H = view.h, hw = (e[0] - p[0]) * 0.5 * L * 0.98; pad.style.display = c > 4.14 && c < 4.95 ? 'block' : 'none';
      pad.style.left = (p[0] * 0.5 + 0.5) * L - hw + 'px'; pad.style.width = hw * 2 + 'px'; pad.style.top = (0.5 - f[1] * 0.5) * H + 'px'; pad.style.height = ((f[1] - b[1]) * 0.5) * H + 'px';
    } else if (pad.style.display !== 'none') pad.style.display = 'none';
    // Suhail (Canopus), labelled where it really stands
    let so = 0;
    if (c > 0.86 && c < 1.4 && cam && view.env && app.entered) {
      const m = AZ.skyMatrices(view.env.lst, 20, view.env.facing).eq, r = 95.9879 * Math.PI / 180, d = -52.6957 * Math.PI / 180, e = [Math.cos(d) * Math.cos(r), Math.cos(d) * Math.sin(r), Math.sin(d)];
      const v = [0, 1, 2].map((i) => m[i] * e[0] + m[4 + i] * e[1] + m[8 + i] * e[2]), s = M.xform(cam.vp, M.add(cam.pos, M.mul(v, 3000)));
      if (s[3] > 0 && Math.abs(s[0]) < 0.94 && Math.abs(s[1]) < 0.9) { so = M.smooth(0.86, 0.96, c) * (1 - M.smooth(1.32, 1.4, c)); star.style.transform = `translate(${((s[0] * 0.5 + 0.5) * view.w + 0).toFixed(1)}px,${((0.5 - s[1] * 0.5) * view.h).toFixed(1)}px) translate(calc(-100% - 46px),-50%)`; }
    }
    star.style.opacity = so ? 0.9 : 0;
    // the sound button breathes with the signal
    barT -= dt;
    if (barT < 0) {
      barT = 0.07;
      const S = app.sound, a = S.ready && S.on ? S.scope() : null; let d = '';
      for (let i = 0; i < 5; i++) { let v = 0; if (a) for (let k = 0; k < 60; k++) v = Math.max(v, Math.abs(a[i * 190 + k * 3])); const l = a ? Math.min(9, 1 + v * 26) : 0; d += `M${3 + i * 5.5} ${14 - l}v${l * 2}`; }
      bars.setAttribute('d', a ? d : 'M4 14h20');
    }
  }

  /* --------------------------------------------------------------- pointer */
  const ptr = (app.ptr = { x: 0, y: 0, nx: 0, ny: 0, px: 0, py: 0, on: false, down: false, pad: false, kind: 'mouse' });
  function ray(x, y) { const nx = (x / view.w) * 2 - 1, ny = 1 - (y / view.h) * 2, a = M.xform(cam.ivp, [nx, ny, -1]), b = M.xform(cam.ivp, [nx, ny, 1]); return [cam.pos, M.norm(M.sub([b[0], b[1], b[2]], [a[0], a[1], a[2]]))]; }
  for (const el of [$('#touch'), pad]) {
    const at = (e) => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.kind = e.pointerType; ptr.on = true; };
    el.addEventListener('pointerdown', (e) => { if (e.button > 0) return; at(e); night.last = null; ptr.down = true; ptr.pad = el === pad; if (app.C > 3.05 && app.C < 3.95) crowd.hold = true; try { el.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ } });
    el.addEventListener('pointermove', at);
    const up = (e) => { ptr.down = false; ptr.pad = false; crowd.hold = false; if (e.pointerType !== 'mouse' || e.type !== 'pointerup') ptr.on = false; };
    ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture'].forEach((t) => el.addEventListener(t, up));
    el.addEventListener('contextmenu', (e) => { if (ptr.kind !== 'mouse') e.preventDefault(); });
  }
  W.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { ptr.nx = (e.clientX / W.innerWidth) * 2 - 1; ptr.ny = (e.clientY / W.innerHeight) * 2 - 1; } }, { passive: true });

  /* -------------------------------------------------------------- controls */
  const hold = $('#hold'), press = (v) => (e) => { if (e.type.startsWith('key')) { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); } crowd.hold = v; hold.classList.toggle('on', v); };
  ['pointerdown', 'keydown'].forEach((t) => hold.addEventListener(t, press(true)));
  ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur'].forEach((t) => hold.addEventListener(t, press(false)));
  hold.addEventListener('contextmenu', (e) => e.preventDefault());

  // resonances pull the needle a little, as they pull the plate
  let peaks = [];
  function ribbon() {
    const m = plate.model, P = [], n = 420; let mx = 0;
    for (let i = 0; i <= n; i++) { const v = Math.pow(m.response(110 + (i / n) * 2010), 0.8); P.push(v); mx = Math.max(mx, v); }
    for (let i = 1; i < n; i++) if (P[i] > P[i - 1] && P[i] >= P[i + 1]) peaks.push(110 + (i / n) * 2010);
    const d = P.map((v, i) => `${i ? 'L' : 'M'}${((i / n) * 1000).toFixed(1)} ${(118 - (v / mx) * 108).toFixed(1)}`).join('');
    $('#ribbon .line').setAttribute('d', d); $('#ribbon .area').setAttribute('d', d + 'L1000 120L0 120Z');
  }
  toneI.addEventListener('input', () => { let f = +toneI.value; for (const p of peaks) if (Math.abs(p - f) < 11) f = p + (f - p) * 0.25; tone.mine = true; tone.drag = true; tone.goal = f; if (tone.mic) micOff(); });
  toneI.addEventListener('change', () => { tone.drag = false; toneI.value = Math.round(tone.goal); });
  toneI.addEventListener('keydown', (e) => { // arrows jump between the figures
    const s = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!s) return;
    e.preventDefault(); const nx = s > 0 ? peaks.find((p) => p > tone.goal + 6) : peaks.slice().reverse().find((p) => p < tone.goal - 6);
    if (nx) { tone.mine = true; tone.goal = nx; }
  });

  /* The visitor's own voice. A sung note is a stack of harmonics, and the plate answers the one that
     falls nearest to a resonance of its own. A third of a second of memory keeps the figure steady
     while the voice wavers. */
  let heard = [], held = -1;
  function answer(f) {
    if (!heard.length) heard = peaks.map(() => 0);
    let top = 0, drift = 0;
    peaks.forEach((p, i) => {
      const h = Math.max(1, Math.round(p / f)), off = 12 * Math.log2((h * f) / p); // semitones from that harmonic to the resonance
      heard[i] += (Math.exp(-3 * off * off) * Math.pow(h, -0.7) * Math.sqrt(plate.model.response(p)) - heard[i]) * 0.16;
      if (heard[i] > heard[top]) top = i;
    });
    if (held < 0 || heard[top] > heard[held] * 1.35) held = top;
    { const p = peaks[held]; drift = M.clamp(12 * Math.log2((Math.max(1, Math.round(p / f)) * f) / p), -0.5, 0.5); }
    return peaks[held] * Math.pow(2, (drift * 0.2) / 12);
  }
  const mic = $('#mic'), audioMode = (t) => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch (e) { /* older browsers */ } }; // an iPhone set to playback refuses to listen
  function micOff() { if (!tone.mic) return; clearInterval(tone.mic.id); tone.mic.stream.getTracks().forEach((t) => t.stop()); if (tone.mic.own) tone.mic.ctx.close(); tone.mic = null; audioMode('playback'); mic.setAttribute('aria-pressed', 'false'); mic.textContent = 'أو غنِّ لها'; }
  mic.addEventListener('click', async () => {
    if (tone.mic) { micOff(); return; }
    mic.textContent = 'نطلب إذن الميكروفون…'; remember(true); audioMode('play-and-record');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true } });
      store.set('azif.back', '');
      const own = !app.sound.ctx, ctx = app.sound.ctx || new (W.AudioContext || W.webkitAudioContext)(), an = ctx.createAnalyser(), x = new Float32Array(2048);
      an.fftSize = 2048; ctx.createMediaStreamSource(stream).connect(an);
      const id = setInterval(() => { an.getFloatTimeDomainData(x); const f = pitch(x, ctx.sampleRate); if (!f) return; tone.goal = answer(f); tone.mine = true; }, 45);
      tone.mic = { stream, ctx, own, id }; mic.setAttribute('aria-pressed', 'true'); mic.textContent = 'نسمعك. أطِل النغمة. (إيقاف)';
    } catch (e) { audioMode('playback'); mic.textContent = 'تعذّر الوصول إلى الميكروفون'; setTimeout(() => { if (!tone.mic) mic.textContent = 'أو غنِّ لها'; }, 3200); }
  });
  host('permissions').then(async (p) => {
    const s = p && p.state ? String(await p.state('microphone')) : '';
    mic.hidden = s === 'unavailable';
    if (!toSing || !s || /unavailable|denied|prompt/.test(s) || app.entering) { toSing = false; return; }
    $('#gate-t').textContent = 'المايك جاهز.'; $('#gate .sub').textContent = 'ادخل، وغنِّ للصفيحة نغمةً طويلة.'; // it was allowed a moment ago, and the page came back for it
  }).catch(() => { toSing = false; });
  // McLeod's normalised difference, first strong peak
  function pitch(x, sr) {
    const n = 1024, lo = Math.floor(sr / 900), hi = Math.min(1000, Math.ceil(sr / 75)), r = new Float32Array(hi + 2);
    let e = 0; for (let i = 0; i < n; i++) e += x[i] * x[i]; if (e / n < 0.00006) return 0;
    let best = 0;
    for (let t = lo; t <= hi + 1; t++) { let a = 0, m = 0; for (let i = 0; i < n; i++) { const u = x[i], v = x[i + t]; a += u * v; m += u * u + v * v; } r[t] = (2 * a) / (m || 1); if (r[t] > best) best = r[t]; }
    if (best < 0.8) return 0;
    for (let t = lo + 1; t <= hi; t++) if (r[t] > best * 0.9 && r[t] >= r[t - 1] && r[t] >= r[t + 1]) { const d = (r[t - 1] - r[t + 1]) / (2 * (r[t - 1] - 2 * r[t] + r[t + 1]) || 1); return sr / (t + d); }
    return 0;
  }

  /* the places */
  const places = $$('.places button').map((el, i) => ({ el, i, voice: el.dataset.voice, at: el.dataset.at.split(',').map(Number) }));
  function ring(p, loud) {
    places.forEach((o) => o.el.classList.toggle('on', o === p));
    const s = desert.pulses.reduce((a, b) => (a[3] < b[3] ? a : b)); s[0] = p.at[0]; s[1] = p.at[1]; s[2] = 1; s[3] = 1.15;
    if (p.voice === 'song') night.energy = 0.95; else if (loud !== false) app.sound.place(p.voice, p.at[2]);
  }
  places.forEach((p) => p.el.addEventListener('click', () => ring(p)));
  let atPlace = -1;
  function visitPlaces(c) { const i = c > 1.47 && c < 1.93 ? Math.min(3, Math.floor((c - 1.47) / 0.115)) : -1; if (i !== atPlace) { if (i >= 0) ring(places[i]); else places.forEach((o) => o.el.classList.remove('on')); atPlace = i; } }

  /* the name */
  const who = $('#who'), letters = $('#letters'), sum = $('#sum'); let typeT = 0, singT = 0, hits = [];
  const clean = (v) => v.replace(/[\u064B-\u0652\u0640]/g, '').replace(/\s+/g, ' ').trim();
  function setName(v, quiet) {
    const nm = clean(v), s = AZ.shamsa(nm || DEFAULT);
    if (!s.letters.length) { sum.textContent = 'اكتبه بحروفٍ عربية أو لاتينية.'; letters.textContent = ''; return false; }
    app.name = nm || DEFAULT; name.s = s; name.heap = true;
    ros.setName(app.name); ros.bakeField(s); app.sound.setMode(s.maqam); name.kick = 1.1;
    letters.textContent = '';
    s.letters.forEach((l) => { const li = D.createElement('li'), b = D.createElement('b'); b.textContent = l.ch; li.append(b, ar(l.value)); letters.appendChild(li); });
    sum.innerHTML = `مجموعه <b>${ar(s.total)}</b>. شمسةٌ من ${ar(s.n)} ${s.n > 10 ? 'ضلعًا' : 'أضلاع'}، ولحنها من مقام <b>${s.maqam.name}</b>.`;
    $$('.nm').forEach((e) => (e.textContent = app.name));
    formRoom();
    if (!quiet) store.set('azif.name', app.name);
    return true;
  }
  function singName() {
    hits.forEach(clearTimeout); hits = [];
    const s = name.s, beat = 0.36, li = $$('li', letters); let t = 0.05;
    if (app.sound.on) app.sound.playName(s, { beat });
    s.letters.slice(0, 14).forEach((l, i) => { hits.push(setTimeout(() => { li[i] && li[i].classList.add('hit'); name.kick = Math.max(name.kick, 0.25); }, t * 1000), setTimeout(() => li[i] && li[i].classList.remove('hit'), t * 1000 + 260)); t += beat * (i % 4 === 3 ? 1.5 : 1); });
  }
  let prev = 0;
  who.addEventListener('input', () => {
    const a = AZ.abjad(clean(who.value)).letters;
    if (a.length > prev && app.sound.on && name.s) app.sound.note(app.sound.letterHz(a[a.length - 1], AZ.shamsa(clean(who.value)).maqam), 0, 0.8, 0);
    prev = a.length; clearTimeout(typeT); clearTimeout(singT);
    typeT = setTimeout(() => { if (setName(who.value)) singT = setTimeout(singName, 900); }, 240);
  });
  $('form.name').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(typeT); clearTimeout(singT); if (setName(who.value)) singName(); who.blur(); });
  $('form.name').addEventListener('live', () => { if (!name.sung) { name.sung = true; singT = setTimeout(singName, 1300); } });

  // keep the field above an on-screen keyboard
  if (W.visualViewport) W.visualViewport.addEventListener('resize', () => { const v = W.visualViewport, k = Math.max(0, W.innerHeight - v.height - v.offsetTop); D.documentElement.style.setProperty('--kb', (v.scale > 1.05 || k < 120 ? 0 : k) + 'px'); if (app.ready) formRoom(); });

  /* sound switch, endings */
  const snd = $('#snd');
  async function sound(v) {
    snd.setAttribute('aria-pressed', String(v)); $('span', snd).textContent = v ? 'الصوت' : 'الصوت مطفأ';
    try { if (v) { await app.sound.start(); if (name.s) app.sound.setMode(name.s.maqam); } else app.sound.enable(false); } catch (e) { console.error(e); app.sound.enable(false); snd.setAttribute('aria-pressed', 'false'); $('span', snd).textContent = 'الصوت مطفأ'; }
  }
  snd.addEventListener('click', () => sound(snd.getAttribute('aria-pressed') !== 'true'));
  for (const t of ['pointerup', 'touchend', 'keydown']) W.addEventListener(t, () => app.sound.wake(), { passive: true, capture: true });
  $('#again').addEventListener('click', () => {
    const f = $('form.name'), go = () => { who.focus({ preventScroll: true }); who.select(); };
    goTo(5.45, true); f.addEventListener('live', () => setTimeout(go, 80), { once: true });
  });
  $('#replay').addEventListener('click', () => goTo(0, false));
  // Tabbing into something that belongs to another hour brings that hour with it.
  D.addEventListener('focusin', (e) => { const b = e.target.closest && e.target.closest('.beat'); if (b && !b.classList.contains('live')) goTo((+b.dataset.a + Math.min(+b.dataset.b, 8)) / 2, false); });

  const card = $('#card'), shot = $('#shot'), note = $('#note'), save = $('#save'), files = host('downloads'); let file = null, dls = null; files.then((d) => (dls = d));
  save.addEventListener('click', async () => {
    if (!app.ready) return;
    save.disabled = true; const t = save.textContent; save.textContent = 'تُنقش الآن…'; await wait(40);
    try {
      run(false);
      const blob = await AZ.poster({ desert, post, ros, dawn, name: app.name, shamsa: name.s });
      size(true); run(true);
      if (file) URL.revokeObjectURL(file.url); file = { blob, url: URL.createObjectURL(blob), name: 'azif.jpg' };
      shot.src = file.url; shot.alt = 'شمسة ' + app.name + ' منقوشةً في الرمل عند الفجر'; note.textContent = ''; card.showModal();
    } catch (e) { console.error(e); size(true); run(true); }
    save.disabled = false; save.textContent = t;
  });
  $('#dl').addEventListener('click', async () => {
    if (!file) return;
    note.textContent = '';
    try {
      const d = dls || (await Promise.race([files, wait(2500)]));
      if (d) { await d.save({ filename: file.name, data: file.blob }); note.textContent = 'حُفظت.'; return; }
    } catch (e) {
      if (e && e.code === 'declined') return;
      if (e && e.code === 'rate_limited') { note.textContent = 'انتظر لحظة ثم أعد المحاولة.'; return; }
    }
    const a = D.createElement('a'); a.href = file.url; a.download = file.name; a.click();
    note.textContent = W.matchMedia('(pointer: coarse)').matches ? 'إن لم يبدأ التنزيل، اضغط على الصورة مطوّلًا لحفظها.' : 'إن لم يبدأ التنزيل، اضغط على الصورة بالزر الأيمن لحفظها.';
  });
  $('#shut').addEventListener('click', () => card.close());

  /* ----------------------------------------------------------------- start */
  function tierOf(g) {
    const x = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)), touch = W.matchMedia('(pointer: coarse)').matches;
    let t;
    if (/swiftshader|llvmpipe|software|basic render/i.test(n)) t = -1;
    else if (touch) t = /apple|adreno[^\d]*[78]\d\d|mali-g(7[1-9]|[67]\d\d)|xclipse|immortalis/i.test(n) ? 1 : 0;
    else t = /nvidia|geforce|rtx|radeon (rx|pro)|apple|arc/i.test(n) ? 2 : 1;
    if (Q.has('q')) t = +Q.get('q');
    return { tier: Math.max(t, 0), samples: t > 0 ? 4 : t === 0 ? 2 : 0, budget: [0.32e6, 0.62e6, touch ? 1.0e6 : 1.7e6, 2.9e6][t + 1] };
  }
  const behind = ['#hud', '#hours', '#main', '#about'].map((s) => $(s)), shut = (v) => behind.forEach((e) => (e.inert = v)); // nothing behind the gate takes focus
  shut(true);
  const load = $('#load'), bar = $('#load i'), prog = (v) => bar.style.setProperty('--p', (v * 100).toFixed(0) + '%');

  function flat() { D.documentElement.classList.add('flat'); B.classList.remove('shut'); shut(false); $('#gate').remove(); $$('.nm').forEach((e) => (e.textContent = 'شمسة اسمك')); $('#main h1').className = 'plain'; $('#main h1').insertAdjacentHTML('afterend', '<p class="plain">هذه نسخة الكلام وحده. المشهد يحتاج متصفّحًا يدعم WebGL2.</p>'); }

  async function boot() {
    $('#gate').classList.add('dark');
    gl = AZ.initGL(cv);
    if (!gl) { flat(); return; }
    q = tierOf(gl); app.q = q;
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); run(false); });
    cv.addEventListener('webglcontextrestored', () => { if (app.entered) remember(); W.location.reload(); });
    prog(0.06); await wait(30);
    desert = app.desert = new AZ.Desert(q); post = app.post = new AZ.Post(q); await wait(0);
    ros = app.ros = new AZ.Rosette(q); plate = app.plate = new AZ.Plate(q); await wait(0);
    grains = app.grains = new AZ.Grains(q);
    const fonts = [['700 80px "Aref Ruqaa Azif"', 'عزيف'], ['700 80px "Reem Kufi Azif"', 'عزيف Az'], ['400 40px "Amiri Azif"', 'عزيف'], ['300 20px "Azif Sans"', 'عزيف'], ['400 20px "Azif Sans"', 'عزيف'], ['500 20px "Azif Sans"', 'عزيف']].map(([f, t]) => D.fonts.load(f, t).catch(() => {}));
    // shaders compile off the main thread where the browser allows it
    const all = AZ.programs, t0 = performance.now();
    for (;;) { const n = all.filter((p) => p.compiled).length; prog(0.1 + (0.55 * n) / all.length); if (n === all.length || performance.now() - t0 > 25000) break; await wait(40); }
    await Promise.race([Promise.all(fonts), wait(5000)]);
    desert.bake(); prog(0.72); await wait(0);
    app.word = AZ.wordField('عزيف'); desert.setText(app.word);
    measure(); size(true); prog(0.8); await wait(0);
    freshSlope(); ribbon(); await wait(0);
    const saved = store.get('azif.name'); setName(saved || DEFAULT, true); who.value = saved || DEFAULT; prev = name.s.letters.length;
    plate.updateField(0, true);
    // draw every scene once while the curtain is down, so nothing stutters later
    if (!Q.has('fast')) for (const c of [6.4, 5.4, 4.4, 3.4, 2.4, 0]) { const w = simulate(1 / 60, c); draw(c, w); prog(0.98 - c * 0.02); await wait(0); }
    tone.pours = 0; night.energy = night.song = 0;
    prog(1); app.ready = true; load.classList.add('ok');
    $('#gate').classList.remove('dark'); app.C = 0; W.scrollTo(0, 0); app.fade = 0; run(true);
    app.sound.prepare().catch(() => {});
  }
  const ready = () => new Promise((r) => { const f = () => (app.ready ? r() : setTimeout(f, 60)); f(); });
  async function enter(withSound) {
    if (app.entering) return; app.entering = true;
    if (withSound) sound(true); else sound(false);
    $$('#gate button').forEach((b) => (b.disabled = true));
    await ready();
    $('#gate').classList.add('open'); B.classList.remove('shut'); shut(false); app.C = 0; W.scrollTo(0, 0);
    if (back > 0.3) { measure(); goTo(back, false); app.C = readC(); }
    await wait(calm.matches ? 50 : 900); measure(); app.entered = true;
    if (toSing && back > 4.3 && back < 4.9) { await wait(700); mic.click(); }
    toSing = false; back = 0;
  }
  $('#go').addEventListener('click', () => enter(true));
  $('#hush').addEventListener('click', () => enter(false));

  const tickPlaces = () => { if (app.entered) visitPlaces(app.C); };
  setInterval(tickPlaces, 90);
  W.addEventListener('resize', () => { if (!app.ready) return; measure(); size(false); });
  D.addEventListener('visibilitychange', () => { if (!app.ready) return; run(!D.hidden); app.sound.suspend(D.hidden); if (D.hidden) micOff(); });
  if ('scrollRestoration' in W.history) W.history.scrollRestoration = 'manual';
  Object.assign(app, { answer, goTo, tick, simulate, draw, run, size, setName, enter, measure, view });
  boot().catch((e) => { console.error(e); flat(); });
})();
