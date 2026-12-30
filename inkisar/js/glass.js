/* Inkisar: a pane on the graphics card. Its shape is a table of small moves (see solver.js); light is drawn as a mesh:
   every cell of the picture is a small bundle of rays, and where the mesh is squeezed the light is stronger. */
(function () {
  'use strict';
  const INK = window.INK;

  /* Table lookups with their own interpolation, because 32-bit textures cannot be filtered everywhere.
     g: place in the picture, 0..1, y up. moves(g): from the picture back to the place on the glass. */
  const MOVES = (INK.MOVES = `
uniform sampler2D uM0,uM1;uniform float uMk;
vec2 mvT(sampler2D t,vec2 g){
  vec2 s=vec2(textureSize(t,0)-1),p=clamp(g,0.,1.)*s,i=min(floor(p),s-1.),f=p-i;ivec2 a=ivec2(i);
  vec2 q=texelFetch(t,a,0).rg;if(f.x+f.y<1e-4)return q;
  return mix(mix(q,texelFetch(t,a+ivec2(1,0),0).rg,f.x),mix(texelFetch(t,a+ivec2(0,1),0).rg,texelFetch(t,a+ivec2(1,1),0).rg,f.x),f.y);
}
vec2 moves(vec2 g){vec2 m=mvT(uM0,g);if(uMk>0.)m=mix(m,mvT(uM1,g),uMk);return m;}
// a grid of cells drawn as strips, one strip per instance
vec2 strip(vec2 n){return vec2(float(gl_VertexID>>1),float(gl_InstanceID+(gl_VertexID&1)))/n;}
`);

  /* Light at a pixel: the glass it was gathered from, divided by the space it lands on. While the pane is at rest the
     picture it was made for is known exactly, and the finer table is used instead of the slope between two vertices. */
  const SHARP = (INK.SHARP = `
uniform sampler2D uPic;uniform float uSharp;
float gather(vec2 x,vec2 y,vec2 px){
  vec2 a=dFdx(x),b=dFdy(x),c=dFdx(y),d=dFdy(y);float l=abs(a.x*b.y-a.y*b.x);
  if(uSharp>0.)l=mix(l,abs(c.x*d.y-c.y*d.x)*texture(uPic,y).r,uSharp);
  return min(l/(px.x*px.y),60.);
}
`);

  /* Light of the pane at a fraction uT of the way to its picture, drawn into the square of side uS around the pane. */
  const LIGHT_VS = MOVES + `
uniform vec2 uN;uniform float uT,uS;uniform vec4 uBox;out vec2 vX;out vec2 vD;out vec2 vY;
void main(){vec2 y=strip(uN),m=moves(y);vY=y;vX=y+m;vD=-m*uT;vec2 p=y+m*(1.-uT);
  vec2 q=(p-.5)/uS;gl_Position=vec4(uBox.xy+q*uBox.zw,0.,1.);}`;
  const LIGHT_FS = SHARP + `
in vec2 vX;in vec2 vD;in vec2 vY;out vec4 o;uniform vec2 uPx;uniform vec4 uClip;
void main(){
  if(gl_FragCoord.x<uClip.x||gl_FragCoord.y<uClip.y||gl_FragCoord.x>uClip.z||gl_FragCoord.y>uClip.w)discard;
  float l=gather(vX,vY,uPx);o=vec4(l,l*vD,1.);}`;

  /* The same mesh laid flat on the glass gives the way from the glass to the picture, which is also the slope of its surface. */
  const FLAT_VS = MOVES + `uniform vec2 uN;out vec2 vM;void main(){vec2 y=strip(uN),m=moves(y);vM=-m;gl_Position=vec4((y+m)*2.-1.,0.,1.);}`;
  const FLAT_FS = `in vec2 vM;out vec4 o;void main(){o=vec4(vM,0.,1.);}`;

  /* Light on its way from one picture to another. Here the mesh lies on the glass: every bundle of rays keeps the place where it
     enters, and the place where it lands travels in a straight line from the old picture to the new one. Bundles never cross. */
  const FLOW_VS = `
uniform sampler2D uF0,uF1;uniform float uMk,uT,uS;uniform vec2 uN;uniform vec4 uBox;out vec2 vX;out vec2 vD;out vec2 vY;
vec2 wayT(sampler2D t,vec2 x){vec2 s=vec2(textureSize(t,0)),p=clamp(x*s-.5,vec2(0.),s-1.),i=min(floor(p),s-2.),f=p-i;ivec2 a=ivec2(i);
  return mix(mix(texelFetch(t,a,0).rg,texelFetch(t,a+ivec2(1,0),0).rg,f.x),mix(texelFetch(t,a+ivec2(0,1),0).rg,texelFetch(t,a+ivec2(1,1),0).rg,f.x),f.y);}
void main(){vec2 x=vec2(float(gl_VertexID>>1),float(gl_InstanceID+(gl_VertexID&1)))/uN,d=mix(wayT(uF0,x),wayT(uF1,x),uMk);
  d*=step(.0005,x)*step(x,vec2(.9995));vX=x;vY=x+d;vD=d*uT;vec2 p=x+vD;gl_Position=vec4(uBox.xy+(p-.5)/uS*uBox.zw,0.,1.);}`;
  const WAY_FS = `in vec2 vUv;out vec4 o;uniform sampler2D uF0,uF1;uniform float uMk;void main(){o=vec4(mix(texture(uF0,vUv).rg,texture(uF1,vUv).rg,uMk),0.,1.);}`;

  /* The sun is a disc, not a point: a small soft blur whose width grows with the distance. */
  const BLUR_FS = `
in vec2 vUv;out vec4 o;uniform sampler2D uT;uniform vec2 uD;
void main(){vec4 s=texture(uT,vUv)*.2270270270;vec2 a=uD*1.3846153846,b=uD*3.2307692308;
  s+=(texture(uT,vUv+a)+texture(uT,vUv-a))*.3162162162+(texture(uT,vUv+b)+texture(uT,vUv-b))*.0702702703;o=s;}`;

  let pr = null;
  const progs = () => pr || (pr = { light: INK.program('light', LIGHT_VS, LIGHT_FS), flat: INK.program('flat', FLAT_VS, FLAT_FS), blur: INK.program('blur', null, BLUR_FS), flow: INK.program('flow', FLOW_VS, LIGHT_FS), way: INK.program('way', null, WAY_FS) });
  INK.glassPrograms = progs;

  INK.blur = function (t, tmp, px) { // px: standard deviation-ish width in pixels, both ways
    const p = progs().blur;
    INK.pass(p, { uT: t, uD: [px / t.w / 1.6, 0] }, tmp);
    INK.pass(p, { uT: tmp, uD: [0, px / t.h / 1.6] }, t);
  };

  let made = 0;
  INK.Glass = class {
    /* n: cells per side of the table; draw: cells per side of the mesh that is drawn */
    constructor(n) {
      this.n = n; this.k = 0; this.id = ++made; const z = new Float32Array((n + 1) * (n + 1) * 2);
      this.a = INK.texture(n + 1, n + 1, 'rg32f', { nearest: true, data: z }); this.b = INK.texture(n + 1, n + 1, 'rg32f', { nearest: true, data: z });
      this.pic = { a: INK.texture(1, 1, 'r16f', { data: new Uint16Array([0x3c00]) }), b: INK.texture(1, 1, 'r16f', { data: new Uint16Array([0x3c00]) }) };
      this.rev = 0; progs();
    }
    /* moves: Float32Array of (w+1)(w+1) pairs, rows from the bottom up */
    put(which, moves, w) {
      const gl = INK.gl; let t = this[which];
      if (t.w !== w + 1) { t.free(); this[which] = t = INK.texture(w + 1, w + 1, 'rg32f', { nearest: true, data: moves }); }
      else { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w + 1, w + 1, gl.RG, gl.FLOAT, moves); }
      this.rev++;
    }
    picture(which, p, n) { this.pic[which].free(); this.pic[which] = INK.texture(n, n, 'r16f', { type: INK.gl.FLOAT, data: p }); }
    /* moves and the picture they were made for (n x n, mean 1) */
    set(moves, w, p, n) { this.put('a', moves, w); this.picture('a', p, n); this.k = 0; }
    toward(moves, w, p, n) { this.put('b', moves, w); this.picture('b', p, n); this.k = 0; } // then raise k from 0 to 1 and call settle()
    /* the same, but the light travels instead of fading over: both panes are first turned round, from the picture's side to the glass side */
    flowTo(moves, w, p, n) {
      const f = INK.caps.full ? 'rgba32f' : 'rgba16f', N = this.n; if (!this.fa) { this.fa = INK.target(N, N, f, { nearest: true }); this.fb = INK.target(N, N, f, { nearest: true }); }
      if (this.k > 0 && this.way) { INK.pass(progs().way, { uF0: this.fa, uF1: this.fb, uMk: this.k }, (this.fc = this.fc || INK.target(N, N, f, { nearest: true }))); const t = this.fa; this.fa = this.fc; this.fc = t; } // caught half way
      else this.turn(this.a, this.fa);
      this.put('b', moves, w); if (p) this.picture('b', p, n); this.turn(this.b, this.fb); this.k = 0; this.way = true; this.rev++;
    }
    turn(m, target) { const n = this.n; INK.draw(progs().flat, { uN: [n, n], uM0: m, uM1: m, uMk: 0 }, { mode: 'TRIANGLE_STRIP', count: 2 * (n + 1), instances: n, target, clear: [0, 0, 0, 0] }); }
    settle() { this.way = false; const t = this.a, p = this.pic; this.a = this.b; this.b = t; this.pic = { a: p.b, b: p.a }; this.k = 0; this.rev++; }
    get u() { return { uM0: this.a, uM1: this.b, uMk: this.k, uPic: this.k > 0.5 ? this.pic.b : this.pic.a, uSharp: this.loose || (this.k > 0 && this.k < 1) ? 0 : this.crisp == null ? 1 : this.crisp }; }
    /* t: how far along (1 = in focus); side: how many pane widths the target spans; box: part of the target, in pixels */
    light(target, t, side, o) {
      o = o || {}; const n = o.n || this.n, b = o.box || [0, 0, target.w, target.h], cx = ((b[0] + b[2] / 2) / target.w) * 2 - 1, cy = ((b[1] + b[3] / 2) / target.h) * 2 - 1;
      INK.draw(this.way ? progs().flow : progs().light, Object.assign({ uN: [n, n], uT: t, uS: side, uBox: [cx, cy, (2 * b[2]) / target.w, (2 * b[3]) / target.h], uPx: [side / b[2], side / b[3]], uClip: [b[0], b[1], b[0] + b[2], b[1] + b[3]] }, this.u, this.way ? { uF0: this.fa, uF1: this.fb, uSharp: 0 } : null),
        { mode: 'TRIANGLE_STRIP', count: 2 * (n + 1), instances: n, target, blend: 'add', clear: o.keep ? null : [0, 0, 0, 0] });
    }
    flat(target) { if (this.way) { INK.pass(progs().way, { uF0: this.fa, uF1: this.fb, uMk: this.k }, target); return; } const n = this.n; INK.draw(progs().flat, Object.assign({ uN: [n, n] }, this.u), { mode: 'TRIANGLE_STRIP', count: 2 * (n + 1), instances: n, target, clear: [0, 0, 0, 0] }); }
  };
})();
