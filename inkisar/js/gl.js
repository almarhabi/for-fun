/* Inkisar: a thin WebGL2 layer. No libraries: programs, textures, targets, matrices. */
(function () {
  'use strict';
  const INK = (window.INK = window.INK || {});

  /* ------------------------------------------------------------------ math */
  const M = (INK.M = {
    clamp: (x, a, b) => (x < a ? a : x > b ? b : x),
    sat: (x) => (x < 0 ? 0 : x > 1 ? 1 : x),
    mix: (a, b, t) => a + (b - a) * t,
    smooth: (a, b, x) => {
      const t = M.sat((x - a) / (b - a));
      return t * t * (3 - 2 * t);
    },
    smoother: (a, b, x) => {
      const t = M.sat((x - a) / (b - a));
      return t * t * t * (t * (t * 6 - 15) + 10);
    },
    // Frame-rate independent approach: fraction to move this frame.
    damp: (rate, dt) => 1 - Math.exp(-rate * dt),
    hash: (n) => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return s - Math.floor(s);
    },
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: (a) => Math.hypot(a[0], a[1], a[2]),
    norm: (a) => {
      const l = Math.hypot(a[0], a[1], a[2]) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    },
    mix3: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
    // Direction from azimuth (0 = -z, positive to the right) and elevation, degrees.
    dir: (az, el) => {
      const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
      return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
    },
    perspective: (fovy, aspect, near, far) => {
      const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
      return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
    },
    ortho: (l, r, b, t, n, f) =>
      new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]),
    lookAt: (eye, at, up) => {
      const z = M.norm(M.sub(eye, at)), x = M.norm(M.cross(up, z)), y = M.cross(z, x);
      return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -M.dot(x, eye), -M.dot(y, eye), -M.dot(z, eye), 1]);
    },
    mul4: (a, b) => {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++)
        for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      return o;
    },
    inv4: (m) => {
      const o = new Float32Array(16), a = m;
      const b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4];
      const b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6];
      const b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12];
      const b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
      let d = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
      d = 1 / d;
      o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d;
      o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d;
      o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d;
      o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d;
      o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d;
      o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d;
      o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d;
      o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d;
      return o;
    },
    xform: (m, p) => {
      const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
      return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, (m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]) / w, w];
    },
  });

  /* -------------------------------------------------------------- context */
  INK.initGL = function (canvas) {
    const gl = canvas.getContext('webgl2', {
      alpha: false, antialias: false, depth: false, stencil: false,
      powerPreference: 'high-performance', preserveDrawingBuffer: false,
    });
    if (!gl) return null;
    const cbf = gl.getExtension('EXT_color_buffer_float');
    const chf = gl.getExtension('EXT_color_buffer_half_float');
    if (!cbf && !chf) return null;
    gl.getExtension('OES_texture_float_linear');
    gl.getExtension('EXT_float_blend');
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const psc = gl.getExtension('KHR_parallel_shader_compile');
    INK.gl = gl;
    INK.caps = {
      full: !!cbf,
      aniso: aniso ? Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 0,
      anisoExt: aniso,
      samples: gl.getParameter(gl.MAX_SAMPLES),
      psc,
    };
    // One empty VAO drives every full-screen triangle and every gl_VertexID draw.
    INK.vao0 = gl.createVertexArray();
    return gl;
  };

  /* ------------------------------------------------------------- programs */
  const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp sampler2DShadow;\n';
  const FS_VERT = HEAD + 'out vec2 vUv;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vUv=p*.5+.5;gl_Position=vec4(p,0.,1.);}';

  class Program {
    constructor(name, vs, fs) {
      const gl = INK.gl;
      this.name = name;
      this.ready = false;
      const mk = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        return s;
      };
      this.vs = mk(gl.VERTEX_SHADER, vs ? HEAD + vs : FS_VERT);
      this.fs = mk(gl.FRAGMENT_SHADER, HEAD + fs);
      this.p = gl.createProgram();
      gl.attachShader(this.p, this.vs);
      gl.attachShader(this.p, this.fs);
      gl.linkProgram(this.p);
      INK.programs.push(this);
    }
    get compiled() {
      return this.ready || !INK.caps.psc || INK.gl.getProgramParameter(this.p, INK.caps.psc.COMPLETION_STATUS_KHR);
    }
    finish() {
      if (this.ready) return;
      const gl = INK.gl;
      if (!gl.getProgramParameter(this.p, gl.LINK_STATUS) && !gl.isContextLost()) {
        const log = [this.vs, this.fs].map((s) => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(this.p);
        throw new Error('shader ' + this.name + ': ' + log);
      }
      this.u = {};
      const n = gl.getProgramParameter(this.p, gl.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < n; i++) {
        const a = gl.getActiveUniform(this.p, i), key = a.name.replace(/\[0\]$/, '');
        this.u[key] = { loc: gl.getUniformLocation(this.p, a.name), type: a.type, size: a.size };
      }
      this.ready = true;
    }
    // Bind the program and set uniforms by name; unknown names are ignored on purpose.
    use(vals) {
      this.finish();
      const gl = INK.gl;
      gl.useProgram(this.p);
      this.unit = 0;
      if (vals) this.set(vals);
      return this;
    }
    set(vals) {
      const gl = INK.gl;
      for (const k in vals) {
        const u = this.u[k];
        if (!u) continue;
        const v = vals[k], l = u.loc;
        switch (u.type) {
          case gl.FLOAT: u.size > 1 ? gl.uniform1fv(l, v) : gl.uniform1f(l, v); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(l, v); break;
          case gl.FLOAT_VEC3: gl.uniform3fv(l, v); break;
          case gl.FLOAT_VEC4: gl.uniform4fv(l, v); break;
          case gl.INT: case gl.BOOL: gl.uniform1i(l, v); break;
          case gl.FLOAT_MAT2: gl.uniformMatrix2fv(l, false, v); break;
          case gl.FLOAT_MAT4: gl.uniformMatrix4fv(l, false, v); break;
          case gl.SAMPLER_2D: case gl.SAMPLER_2D_SHADOW: {
            const t = v.tex || v;
            gl.activeTexture(gl.TEXTURE0 + this.unit);
            gl.bindTexture(gl.TEXTURE_2D, t);
            gl.uniform1i(l, this.unit++);
            break;
          }
        }
      }
      return this;
    }
  }
  INK.programs = [];
  INK.program = (name, vs, fs) => new Program(name, vs, fs);

  /* ------------------------------------------------- textures and targets */
  const FMT = () => {
    const g = INK.gl;
    return {
      rgba8: [g.RGBA8, g.RGBA, g.UNSIGNED_BYTE],
      r8: [g.R8, g.RED, g.UNSIGNED_BYTE],
      rg8: [g.RG8, g.RG, g.UNSIGNED_BYTE],
      rgba16f: [g.RGBA16F, g.RGBA, g.HALF_FLOAT],
      rg16f: [g.RG16F, g.RG, g.HALF_FLOAT],
      r16f: [g.R16F, g.RED, g.HALF_FLOAT],
      rgba32f: [g.RGBA32F, g.RGBA, g.FLOAT],
      r32f: [g.R32F, g.RED, g.FLOAT],
      rg32f: [g.RG32F, g.RG, g.FLOAT],
    };
  };

  INK.texture = function (w, h, fmt, o) {
    o = o || {};
    const gl = INK.gl, f = FMT()[fmt], t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!o.flip);
    if (o.source) gl.texImage2D(gl.TEXTURE_2D, 0, f[0], f[1], f[2], o.source);
    else gl.texImage2D(gl.TEXTURE_2D, 0, f[0], w, h, 0, f[1], o.type || f[2], o.data || null);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    const lin = o.nearest ? gl.NEAREST : gl.LINEAR, wrap = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, lin);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : lin);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (o.mip) {
      gl.generateMipmap(gl.TEXTURE_2D);
      if (o.aniso && INK.caps.aniso) gl.texParameterf(gl.TEXTURE_2D, INK.caps.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, INK.caps.aniso);
    }
    return { tex: t, w, h, fmt, mip: !!o.mip, free() { gl.deleteTexture(t); } };
  };

  INK.target = function (w, h, fmts, o) {
    o = o || {};
    const gl = INK.gl, list = [].concat(fmts), texs = list.map((f) => INK.texture(w, h, f, o)), fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    texs.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.tex, 0));
    if (texs.length > 1) gl.drawBuffers(texs.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    let rb = null;
    if (o.depth) {
      rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return {
      w, h, fbo, ok, tex: texs[0].tex, texs, t: texs[0],
      bind() { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, w, h); return this; },
      mips() { gl.bindTexture(gl.TEXTURE_2D, texs[0].tex); gl.generateMipmap(gl.TEXTURE_2D); },
      free() { texs.forEach((t) => t.free()); if (rb) gl.deleteRenderbuffer(rb); gl.deleteFramebuffer(fbo); },
    };
  };

  // Ping-pong pair.
  INK.pair = function (w, h, fmts, o) {
    const a = INK.target(w, h, fmts, o), b = INK.target(w, h, fmts, o);
    return { w, h, read: a, write: b, ok: a.ok, swap() { const t = this.read; this.read = this.write; this.write = t; }, free() { a.free(); b.free(); } };
  };

  // Multisampled colour + depth, resolved into a plain target.
  INK.msaa = function (w, h, fmt, samples) {
    const gl = INK.gl, f = FMT()[fmt];
    const max = gl.getInternalformatParameter(gl.RENDERBUFFER, f[0], gl.SAMPLES);
    samples = Math.min(samples, max && max.length ? max[0] : 0);
    const fbo = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.bindRenderbuffer(gl.RENDERBUFFER, c);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, f[0], w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
    gl.bindRenderbuffer(gl.RENDERBUFFER, d);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return {
      w, h, ok, samples,
      bind() { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, w, h); return this; },
      resolve(dst) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst.fbo);
        gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo);
        gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      },
      free() { gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); gl.deleteFramebuffer(fbo); },
    };
  };

  /* --------------------------------------------------------------- draws */
  INK.quad = function () {
    const gl = INK.gl;
    gl.bindVertexArray(INK.vao0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  // Run a full-screen program into a target.
  INK.pass = function (prog, vals, target) {
    const gl = INK.gl;
    if (target) target.bind();
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    prog.use(vals);
    INK.quad();
  };
  /* Geometry without buffers: the vertex shader builds everything from gl_VertexID and gl_InstanceID. */
  INK.draw = function (prog, vals, o) {
    const gl = INK.gl;
    if (o.target) o.target.bind();
    if (o.clear) { gl.clearColor(...o.clear); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.disable(gl.DEPTH_TEST);
    if (o.blend) { gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); o.blend === 'add' ? gl.blendFunc(gl.ONE, gl.ONE) : gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND);
    prog.use(vals);
    gl.bindVertexArray(INK.vao0);
    gl.drawArraysInstanced(gl[o.mode || 'TRIANGLES'], 0, o.count, o.instances || 1);
    gl.disable(gl.BLEND);
  };
})();
