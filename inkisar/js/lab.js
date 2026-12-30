/* Inkisar: a dark room with one ray in it. Glass seen from the side, light seen as what it is: many straight lines.
   Nothing here is painted. Every column of the mesh is a narrow bundle of rays traced through the surface in the vertex shader,
   and its brightness is the light it carries divided by the width it has left. */
(function () {
  'use strict';
  const INK = window.INK, M = INK.M, NOISE = INK.NOISE, HN = 256, LAM = 9;

  /* Nine colours of daylight that add up to white. x: -1 violet .. 1 red */
  const SPECTRUM = (INK.SPECTRUM = `
vec3 hue(float x){ // x from -1 (deep red) to 1 (violet)
  vec3 c=vec3(exp(-pow((x+.62)/.44,2.))+.24*exp(-pow((x-.98)/.22,2.)),exp(-pow((x+.02)/.42,2.)),exp(-pow((x-.66)/.40,2.)));
  return c*vec3(1.98,2.36,2.42);}
uniform int uLamN;float lamOf(int i){return float(i)/float(uLamN-1)*2.-1.;}
`);

  const TRACE = `
uniform sampler2D uH;uniform float uX,uTilt,uDisp,uWall,uNg;uniform vec2 uSunI;uniform vec3 uDrop;
// height and slope of the surface, as a cubic spline through the samples: its curvature is smooth, so the light is too
vec2 hs(float x){
  float n=float(textureSize(uH,0).x),p=clamp((x/uX*.5+.5)*n-.5,1.,n-3.001),i=floor(p),f=p-i,g=f*f,k=g*f;
  vec4 a=vec4(texelFetch(uH,ivec2(int(i)-1,0),0).r,texelFetch(uH,ivec2(int(i),0),0).r,texelFetch(uH,ivec2(int(i)+1,0),0).r,texelFetch(uH,ivec2(int(i)+2,0),0).r);
  return vec2(dot(a,vec4(1.-3.*f+3.*g-k,4.-6.*g+3.*k,1.+3.*f+3.*g-3.*k,k))/6.,dot(a,vec4(-1.+2.*f-g,-4.*f+3.*g,1.+2.*f-3.*g,g))*.5*n/(2.*uX));
}
float cr(vec2 a,vec2 b){return a.x*b.y-a.y*b.x;}
/* one straight piece of a ray: where it begins, where it goes, how far, how much light it carries.
   part 0: inside the glass, 1: below it. 2: towards the drop, 3: across it, 4: back from its far side, 5: out again, 6: straight through */
void ray(int part,float u,float lam,out vec2 A,out vec2 D,out float L,out float F){
  if(part<2){
    float n=uNg+uDisp*lam;vec2 h=hs(u),I=vec2(sin(uTilt),-cos(uTilt)),N=normalize(vec2(-h.y,1.));A=vec2(u,h.x);
    F=abs(cr(I,vec2(1.,h.y)));
    if(part==0){D=-I;L=4.;return;}
    D=refract(I,N,n);float t=-dot(D,N);F*=smoothstep(0.,.30,t);if(dot(D,D)<.5){D=reflect(I,N);F=0.;}
    L=D.y<-.02?min((A.y-uWall)/-D.y,7.):7.;return;
  }
  float n=1.3355+uDisp*lam;vec2 I=uSunI,J=vec2(I.y,-I.x);float b=clamp(u,-.9995,.9995);                       // J: across the light, up is positive
  vec2 P=J*b-I*sqrt(1.-b*b),T=refract(I,P,1./n);float t=-2.*dot(P,T);vec2 Q=P+T*t,R=reflect(T,Q);float t2=-2.*dot(Q,R);vec2 S=Q+R*t2,O=refract(R,-S,n);
  float ci=sqrt(1.-b*b),fr=1.-.98*pow(1.-ci,4.);F=1.;
  if(part==2){A=P;D=-I;L=9.;}
  else if(part==3){A=P;D=T;L=t;F=fr;}
  else if(part==4){A=Q;D=R;L=t2;F=fr*smoothstep(0.,.45,b);}
  else if(part==5){A=S;D=O;L=9.;F=fr*smoothstep(0.,.45,b);}
  else {A=Q;D=refract(T,-Q,n);L=9.;F=fr;}
  A=uDrop.xy+A*uDrop.z;L*=part==3||part==4?uDrop.z:1.;F*=uDrop.z;
}
`;

  /* sheets of light */
  const SHEET_VS = SPECTRUM + TRACE + `
uniform vec4 uView;uniform vec2 uN,uSpan;uniform int uPart,uMono;out vec4 vC;out vec2 vW;
void main(){
  int rows=int(uN.y),li=gl_InstanceID/rows,row=gl_InstanceID%rows+(gl_VertexID&1);float c=float(gl_VertexID>>1)/uN.x,u=mix(uSpan.x,uSpan.y,c),lam=uMono>0?0.:lamOf(li);
  vec2 A,D,A1,D1;float L,F,L1,F1,e=(uSpan.y-uSpan.x)*(c<.5?.0015:-.0015);ray(uPart,u,lam,A,D,L,F);ray(uPart,u+e,lam,A1,D1,L1,F1);
  float s=float(row)/float(rows);s=L*(uPart==1?s:pow(s,1.6));vec2 p=A+D*s;
  vW=vec2(cr(A1-A,D)/e+s*cr(D1-D,D)/e,.0030*s+.0012);
  vec3 h=uMono>0?vec3(1.):hue(lam)/float(uLamN);vC=vec4(h*F,c);
  gl_Position=vec4((p-uView.xy)*uView.zw,0.,1.);
}`;
  const SHEET_FS = `
in vec4 vC;in vec2 vW;out vec4 o;uniform float uK,uSoft;
void main(){float w=1./sqrt(vW.x*vW.x+vW.y*vW.y);float e=uSoft>0.?smoothstep(0.,uSoft,vC.w)*smoothstep(1.,1.-uSoft,vC.w):1.;o=vec4(vC.rgb*min(w,90.)*uK*e,1.);}`;

  /* single rays, drawn over the sheets */
  const LINE_VS = SPECTRUM + TRACE + `
uniform vec4 uView;uniform vec2 uSpan,uRes;uniform float uW;uniform int uPart,uMono,uCount;out float vE;flat out vec3 vC;out float vS;
void main(){
  int li=gl_InstanceID/uCount,i=gl_InstanceID%uCount;float u=mix(uSpan.x,uSpan.y,(float(i)+.5)/float(uCount)),lam=uMono>0?0.:lamOf(li);
  vec2 A,D;float L,F;ray(uPart,u,lam,A,D,L,F);vec2 a=(A-uView.xy)*uView.zw,b=(A+D*L-uView.xy)*uView.zw,d=normalize((b-a)*uRes+1e-6),n=vec2(-d.y,d.x)/uRes;
  float k=float(gl_VertexID>>1),e=(gl_VertexID&1)==0?-1.:1.;vE=e;vS=k*L;vC=(uMono>0?vec3(1.):hue(lam)/float(uLamN))*(uPart<2?smoothstep(.45,.95,F):min(F/uDrop.z,1.));
  gl_Position=vec4(mix(a,b,k)+n*e*(uW+1.),0.,1.);
}`;
  const LINE_FS = `in float vE,vS;flat in vec3 vC;out vec4 o;uniform float uW,uK;void main(){o=vec4(vC*uK*min(1.,(uW+1.)*(1.-abs(vE))),1.);}`;

  /* the room, the glass, the drop, and the wall the light falls on */
  const DARK_FS = NOISE + TRACE + `
in vec2 vUv;out vec4 o;uniform sampler2D uL;uniform vec4 uView;uniform vec2 uRes;uniform float uTime,uGlass,uDropK,uWallK,uHaze;
void main(){
  vec2 p=(vUv*2.-1.)/uView.zw+uView.xy;float px=2./(uRes.y*uView.w);
  float mist=fbm(p*1.7+vec2(uTime*.02,-uTime*.013))*.7+fbm(p*5.-vec2(uTime*.03,0.))*.3;
  vec3 c=vec3(.0042,.0060,.0100)*(1.4-.5*length(vUv-.5)),L=texture(uL,vUv).rgb;
  float inside=0.,edge=0.;vec3 rim=vec3(0.);
  if(uGlass>0.){
    vec2 h=hs(p.x);float d=(p.y-h.x)/sqrt(1.+h.y*h.y);inside=smoothstep(-px,px,d)*uGlass;
    c+=inside*vec3(.0040,.0130,.0140)*(1.+1.6*exp(-d*3.));
    vec3 near=texture(uL,vUv+vec2(0.,6./uRes.y)).rgb;
    rim+=(vec3(.10,.22,.22)+near*.9)*exp(-pow(d/(1.3*px),2.))*uGlass;rim+=vec3(.020,.050,.050)*exp(-max(d,0.)*46.)*step(0.,d)*uGlass;
  }
  if(uDropK>0.){
    vec2 q=(p-uDrop.xy)/uDrop.z;float r=length(q),d=(r-1.)*uDrop.z,in_=smoothstep(px,-px,d)*uDropK;
    c+=in_*vec3(.0030,.0090,.0130)*(1.+3.*pow(r,6.));rim+=(vec3(.10,.17,.22)+L*.6)*exp(-pow(d/(1.4*px),2.))*uDropK;rim+=in_*vec3(.03,.06,.085)*pow(r,22.);
    vec2 g=q-vec2(.42,.62);rim+=in_*vec3(.35)*exp(-dot(g*mat2(.83,.56,-.56,.83)*vec2(1.,2.6),g*mat2(.83,.56,-.56,.83)*vec2(1.,2.6))*70.)*.5;
    inside=max(inside,in_);
  }
  c+=L*mix(1.,.62+.76*mist,uHaze)*mix(1.,.55,inside)+rim;
  if(uWallK>0.&&p.y<uWall){
    float d=uWall-p.y;vec3 s=vec3(0.);float t=((uWall-uView.y)*uView.w)*.5+.5+2.5/uRes.y;
    for(int i=-2;i<3;i++)s+=texture(uL,vec2(vUv.x+float(i)*d*.030*uView.z,t)).rgb*(3.-abs(float(i)))/9.;
    c=vec3(.0055,.0070,.0095)+s*(exp(-d*7.)*.62+.9*exp(-d*90.))*uWallK+vec3(.012,.014,.018)*exp(-d*160.);
  }
  o=vec4(min(c,vec3(60.)),1.);
}`;

  /* Two figures drawn over the light: the triangles of Ibn Sahl, and the angle at which a drop gives the light back. */
  INK.LabFigure = class {
    constructor(svg) {
      this.svg = svg; const el = (n, a, p) => { const e = document.createElementNS('http://www.w3.org/2000/svg', n); for (const k in a) e.setAttribute(k, a[k]); (p || svg).appendChild(e); return e; };
      const g = (this.gA = el('g', { class: 'sahl' })), h = (this.gC = el('g', { class: 'bow' }));
      this.e = { up: el('path', { class: 'fine' }, g), long: el('path', { class: 'dash' }, g), short: el('path', { class: 'solid' }, g), arc: el('path', { class: 'fine' }, g), dots: el('path', { class: 'dots' }, g), n3: el('text', {}, g), n2: el('text', { class: 'on' }, g), back: el('path', { class: 'fine' }, h), ang: el('path', { class: 'solid' }, h), deg: el('text', { class: 'on' }, h) };
      this.e.n3.textContent = '٣'; this.e.n2.textContent = '٢';
    }
    size(w, h) { this.w = w; this.h = h; this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`); }
    /* world to pixels */
    at(v, x, y) { return [((x - v[0]) * v[2] * 0.5 + 0.5) * this.w, (0.5 - (y - v[1]) * v[3] * 0.5) * this.h]; }
    show(s, a, c) {
      const E = this.e, p = (q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1); this.gA.style.opacity = a; this.gC.style.opacity = c;
      if (a > 0.004) {
        const i1 = Math.abs(s.tilt), sg = Math.sign(s.tilt) || 1, i2 = Math.asin(Math.min(0.9999, 1.5 * Math.sin(i1))), g = s.foot, C = [s.beam[0], 0], H = [C[0] + sg * g, -g / Math.tan(i1)], F = [C[0] + sg * g, -g / Math.tan(i2)], P = (q) => this.at(s.view, q[0], q[1]), mid = (t, q) => [C[0] + (q[0] - C[0]) * t, C[1] + (q[1] - C[1]) * t];
        const c0 = P(C), h0 = P(H), e0 = P(F), I = P(mid(2 / 3, H)), R = Math.hypot(e0[0] - c0[0], e0[1] - c0[1]);
        E.up.setAttribute('d', `M${p(P([H[0], 0]))}L${p(P([H[0], H[1] - 0.10]))}M${p(P([H[0] - sg * 0.035, 0]))}v${(0.035 * s.view[3] * 0.5 * this.h).toFixed(1)}h${(sg * 0.035 * s.view[2] * 0.5 * this.w).toFixed(1)}`);
        E.long.setAttribute('d', `M${p(c0)}L${p(h0)}`); E.short.setAttribute('d', `M${p(c0)}L${p(e0)}`);
        E.arc.setAttribute('d', `M${p(e0)}A${R.toFixed(1)} ${R.toFixed(1)} 0 0 ${sg > 0 ? 1 : 0} ${p(I)}`);
        const dot = (q) => `M${p(q)}h.01`; E.dots.setAttribute('d', dot(c0) + dot(P(mid(1 / 3, H))) + dot(I) + dot(h0) + dot(P(mid(0.5, F))) + dot(e0));
        const put = (e, q, r, k) => { const d = [r[0] - c0[0], r[1] - c0[1]], l = Math.hypot(...d) || 1, n = [-d[1] / l, d[0] / l]; e.setAttribute('x', (q[0] + n[0] * k).toFixed(1)); e.setAttribute('y', (q[1] + n[1] * k + 8).toFixed(1)); };
        put(E.n3, P(mid(0.55, H)), h0, sg * 20); put(E.n2, P(mid(0.55, F)), e0, sg * -22);
      }
      if (c > 0.004 && s.ray != null) {
        const b = s.ray, n = 1.3355, z = Math.sqrt(1 - b * b), I = s.sun, J = [I[1], -I[0]], D = s.drop, o2 = INK.Lab.bow(b), i = Math.asin(b), r = Math.asin(b / n), turn = (Math.PI - 2 * r) * 2; // the exit point is the entry point turned by twice the chord angle
        const P0 = [J[0] * b - I[0] * z, J[1] * b - I[1] * z], S = [P0[0] * Math.cos(turn) - P0[1] * Math.sin(turn), P0[0] * Math.sin(turn) + P0[1] * Math.cos(turn)], sw = [D[0] + S[0] * D[2], D[1] + S[1] * D[2]], L = s.arm || 0.7, a0 = Math.atan2(-I[1], -I[0]), a1 = a0 - o2;
        const A = this.at(s.view, ...sw), B = this.at(s.view, sw[0] + Math.cos(a0) * L, sw[1] + Math.sin(a0) * L), q = L * 0.62, u = this.at(s.view, sw[0] + Math.cos(a0) * q, sw[1] + Math.sin(a0) * q), v = this.at(s.view, sw[0] + Math.cos(a1) * q, sw[1] + Math.sin(a1) * q), R = Math.hypot(u[0] - A[0], u[1] - A[1]);
        E.back.setAttribute('d', `M${p(A)}L${p(B)}`); E.ang.setAttribute('d', o2 > 0.01 ? `M${p(u)}A${R.toFixed(1)} ${R.toFixed(1)} 0 0 1 ${p(v)}` : '');
        const m = this.at(s.view, sw[0] + Math.cos((a0 + a1) / 2) * (q + 0.13), sw[1] + Math.sin((a0 + a1) / 2) * (q + 0.13)); E.deg.setAttribute('x', M.clamp(m[0], 26, this.w - 26).toFixed(1)); E.deg.setAttribute('y', (m[1] + 9).toFixed(1));
        const t = Math.round((o2 * 180) / Math.PI) + '°', ar = t.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]); if (E.deg.textContent !== ar) E.deg.textContent = ar;
      }
    }
  };

  INK.Lab = class {
    constructor(q) {
      this.q = q; const P = INK.program; INK.glassPrograms();
      this.pr = { sheet: P('sheet', SHEET_VS, SHEET_FS), line: P('line', LINE_VS, LINE_FS), dark: P('dark', null, DARK_FS) };
      this.h = new Float32Array(HN); this.push_ = new Float32Array(HN); this.X = 2.6; this.time = 0; this.ghost = 0;
      this.tex = INK.texture(HN, 1, 'r32f', { nearest: true, data: this.h });
    }
    resize(w, h) { const k = this.q.tier > 1 ? 1 : this.q.tier ? 0.7 : 0.5, W = Math.max(8, Math.round(w * k)), H = Math.max(8, Math.round(h * k)); if (this.light && this.light.w === W && this.light.h === H) return; ['light', 'fine', 'tmp'].forEach((n) => this[n] && this[n].free()); this.light = INK.target(W, H, 'rgba16f'); this.tmp = INK.target(W, H, 'rgba16f'); this.fine = INK.msaa(W, H, 'rgba16f', this.q.tier ? 4 : 2); }
    /* the surface: a slow swell of its own, and whatever a finger has done to it. calm: 0 flat .. 1 moving; hand: [x, y, strength] or null */
    step(dt, calm, hand) {
      this.time += dt; const h = this.h, b = this.push_, X = this.X, t = this.time;
      if (hand) for (let i = 0; i < HN; i++) { const x = ((i + 0.5) / HN) * 2 * X - X, d = (x - hand[0]) / 0.24, w = Math.exp(-d * d); b[i] += (M.clamp(hand[1], -0.30, 0.30) * w - h[i]) * Math.sqrt(w) * M.damp(hand[2] || 7, dt); }
      const k = Math.exp(-dt / (hand ? 30 : 7)); let p = b[0];
      for (let i = 1; i < HN - 1; i++) { const c = b[i]; b[i] = (c + (p + b[i + 1] - 2 * c) * Math.min(0.24, dt * 9)) * k; p = c; }
      for (let i = 0; i < HN; i++) { const x = ((i + 0.5) / HN) * 2 * X - X; h[i] = calm * (0.036 * Math.sin(x * 4.4 + t * 0.42) + 0.026 * Math.sin(x * 7.9 - t * 0.55 + 1.3) + 0.011 * Math.sin(x * 14.3 + t * 0.71 + 4)) + b[i]; }
      const gl = INK.gl; gl.bindTexture(gl.TEXTURE_2D, this.tex.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, HN, 1, gl.RED, gl.FLOAT, h);
    }
    flatten() { this.push_.fill(0); }
    /* s: view [cx, cy, sx, sy]; beam [middle, half width] on the surface; tilt; glass, lens (whole field) and drop amounts; ray (0..1 where the bright ray enters the drop) */
    render(s, post, dst) {
      const P = this.pr, T = this.fine, tier = this.q.tier, W = post.w, H = post.h, X = s.half;
      const u = { uH: this.tex, uX: this.X, uTilt: s.tilt, uDisp: s.disp, uNg: 1.5, uWall: s.wall, uSunI: s.sun, uDrop: s.drop, uView: s.view, uRes: [W, H] };
      const N = [220, 420, 700][tier], R = [10, 18, 26][tier], G = INK.gl; T.bind(); G.clearColor(0, 0, 0, 0); G.clear(G.COLOR_BUFFER_BIT);
      const sheet = (part, span, k, o) => { o = o || {}; const mono = o.mono ? 1 : 0, n = o.n || N, r = o.rows || R, c = o.lam || LAM; INK.draw(P.sheet, Object.assign({}, u, { uLamN: c, uPart: part, uMono: mono, uN: [n, r], uSpan: span, uK: k, uSoft: o.soft || 0 }), { mode: 'TRIANGLE_STRIP', count: 2 * (n + 1), instances: r * (mono ? 1 : c), target: T, blend: 'add' }); };
      if (s.one > 0) { const a = [s.beam[0] - s.beam[1], s.beam[0] + s.beam[1]]; sheet(0, a, 0.9 * s.one, { mono: 1, n: 24, rows: 2, soft: 0.5 }); sheet(1, a, 1.5 * s.one, { n: 24, rows: 4, soft: 0.5, lam: 21 }); }
      if (s.field > 0) { sheet(0, [-X, X], 0.050 * s.field, { mono: 1, n: 64, rows: 2 }); sheet(1, [-X, X], 0.115 * s.field); }
      if (s.dropK > 0) { const k = s.dropK; sheet(2, [-0.998, 0.998], 0.10 * k, { mono: 1, n: 32, rows: 2 }); sheet(3, [-0.999, 0.999], 0.10 * k, { rows: 6 }); sheet(4, [0.02, 0.999], 0.060 * k, { rows: 6 }); sheet(5, [0.02, 0.999], 0.17 * k, { rows: 8, n: [140, 200, 320][tier], lam: [18, 27, 36][tier] }); sheet(6, [-0.999, 0.999], 0.030 * k, { rows: 16 }); }
      T.resolve(this.light); INK.blur(this.light, this.tmp, 0.75);
      INK.pass(P.dark, Object.assign({}, u, { uL: this.light, uTime: this.time % 900, uGlass: s.glass, uDropK: s.dropK, uWallK: s.wallK, uHaze: 0.8 }), dst);
      const line = (part, span, n, k, w, mono, c) => INK.draw(P.line, Object.assign({}, u, { uLamN: c || LAM, uPart: part, uMono: mono ? 1 : 0, uCount: n, uSpan: span, uK: k, uW: w * Math.max(0.5, H / 1000) }), { mode: 'TRIANGLE_STRIP', count: 4, instances: n * (mono ? 1 : c || LAM), target: dst, blend: 'add' });
      if (s.field > 0) { const n = Math.round(X * 30); line(0, [-X, X], n, 0.07 * s.field, 0.3, 1); line(1, [-X, X], n, 0.50 * s.field, 0.3); }
      if (s.dropK > 0 && s.ray != null) { const b = s.ray, e = 0.004, k = s.dropK * (s.rayK == null ? 1 : s.rayK); line(2, [b - e, b + e], 1, 2.2 * k, 1.3, 1); for (const [p, v] of [[3, 5], [4, 5], [5, 8]]) line(p, [b - e, b + e], 1, v * k, 1.1, 0, 21); }
    }
    /* the same arithmetic for the figures that are drawn over the light */
    static bow(b, n) { const i = Math.asin(b), r = Math.asin(b / (n || 1.3355)); return 4 * r - 2 * i; } // angle between the ray that comes back and the sun's own line
    height(x) { const p = M.clamp(((x / this.X) * 0.5 + 0.5) * HN - 0.5, 0, HN - 1.001), i = p | 0, f = p - i; return this.h[i] * (1 - f) + this.h[i + 1] * f; }
  };
})();
