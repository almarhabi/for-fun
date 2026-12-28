/* Azif: the keepsake. The rosette once more at sunrise, untouched by the wind, with the name's number beneath it. */
(function () {
  'use strict';
  const AZ = window.AZ, M = AZ.M, W = 1080, H = 1350;
  const ar = (v) => String(v).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);

  // A dawn belongs to a day: weekday and Hijri date where the browser knows them.
  function day() {
    try { return 'فجر ' + new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-arab', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()).replace(/\s*هـ$/, '') + ' هـ'; } catch (e) { return 'عند الفجر'; }
  }

  function render(o) {
    const { desert, post, ros, dawn, shamsa } = o, gl = AZ.gl, env = AZ.envDawn(4.1, -32), D = dawn;
    env.dust = 0; env.motes = 0; env.glitter = 3.2;
    const own = !D.sheet || D.sheet.size < 1536, S = own ? ros.sheet(1536, D.HALF / D.R) : D.sheet;
    ros.draw(S, shamsa); ros.blow(S, 0, env.wind); D.gone = -1; D.lit = null; // the page draws its own again afterwards
    desert.bakePatchRelief(S.heap, D.HALF, 0.70, env, S.rel);
    post.resize(W, H);
    const fov = 30, dist = 45.5 / (Math.tan((fov * Math.PI) / 360) * (W / H)), el = (78 * Math.PI) / 180;
    const cam = AZ.camera([0, Math.sin(el) * dist, Math.cos(el) * dist], [0, 0, 0], fov, W, H, 0, [0, 0.135]);
    desert.render(cam, env, 0, { scene: 'dawn', target: post.ms, patch: { rect: [0, 0, D.HALF, 0], relief: S.rel, height: S.heap, amp: 0.70 } });
    post.ms.resolve(post.a);
    const out = AZ.target(W, H, 'rgba8'), px = new Uint8Array(W * H * 4);
    post.final(post.a, Object.assign({}, AZ.GRADE.dawn, { vignette: 0.30, grain: 0.012, exposure: 1.08 }), 0, out);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    out.free(); if (own) S.free();
    return px;
  }

  AZ.poster = async function (o) {
    const px = render(o), c = document.createElement('canvas'), x = c.getContext('2d'), im = x.createImageData(W, H), s = o.shamsa;
    c.width = W; c.height = H;
    for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255;
    x.putImageData(im, 0, 0);
    const g = x.createLinearGradient(0, H * 0.74, 0, H);
    g.addColorStop(0, 'rgba(26,12,6,0)'); g.addColorStop(0.55, 'rgba(26,12,6,.62)'); g.addColorStop(1, 'rgba(18,8,4,.88)');
    x.fillStyle = g; x.fillRect(0, H * 0.74, W, H * 0.26);
    await Promise.all(['700 80px "Aref Ruqaa Azif"', '400 30px "Azif Sans"', '300 30px "Azif Sans"'].map((f) => document.fonts.load(f, 'شمسة').catch(() => {})));
    x.direction = 'rtl'; x.textBaseline = 'alphabetic'; x.shadowColor = 'rgba(12,5,2,.55)'; x.shadowBlur = 18;
    const L = 78, R = W - 78, put = (t, px0, y, font, col, al, max) => { x.font = font; x.fillStyle = col; x.textAlign = al; let k = parseInt(font.match(/(\d+)px/)[1], 10); while (max && x.measureText(t).width > max && k > 20) { k -= 2; x.font = font.replace(/\d+px/, k + 'px'); } x.fillText(t, px0, y); };
    put(/^[\x00-\u02ff]+$/.test(o.name) ? o.name : 'شمسة ' + o.name, R, H - 138, '700 78px "Aref Ruqaa Azif","Reem Kufi Azif",serif', '#f6ead8', 'right', 720);
    put(`مجموع الاسم ${ar(s.total)}   •   ${ar(s.n)} ${s.n > 10 ? 'ضلعًا' : 'أضلاع'}   •   مقام ${s.maqam.name}`, R, H - 78, '400 29px "Azif Sans",sans-serif', '#ecc58d', 'right', 620);
    put('عزيف', L, H - 138, '700 50px "Aref Ruqaa Azif",serif', '#f6ead8', 'left');
    put(day(), L, H - 78, '300 24px "Azif Sans",sans-serif', 'rgba(246,234,216,.82)', 'left', 360);
    return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('poster'))), 'image/jpeg', 0.93));
  };
})();
