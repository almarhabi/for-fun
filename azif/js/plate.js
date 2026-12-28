/* Azif: the vibrating plate. Real modes of a free square plate, a finger that can
   pin any point, and a few hundred thousand grains bouncing toward the still lines. */
(function () {
  'use strict';
  const AZ = window.AZ, G = AZ.G, M = AZ.M;

  /* ------------------------------------------------- plate physics (CPU) */
  // Hz per unit of the frequency parameter: brass, 27.7 cm wide, 1 mm thick.
  const HZ = 2.2, Q = 42;
  class PlateModel {
    constructor(res) {
      const P = AZ.PLATE, raw = atob(P.data), b = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i);
      const n = (this.n = P.n), h = n / 2, c = (this.count = P.count);
      const lam = new Float32Array(b.buffer.slice(0, c * 4)), cls = b.slice(c * 4, c * 5);
      let off = c * 5; if (off % 2) off++;
      const co = new Int16Array(b.buffer.slice(off));
      this.modes = [];
      for (let k = 0; k < c; k++) {
        const v = new Float32Array(h * h);
        let s = 0;
        for (let i = 0; i < h * h; i++) { v[i] = co[k * h * h + i]; s += v[i] * v[i]; }
        s = 1 / Math.sqrt(s);
        for (let i = 0; i < h * h; i++) v[i] *= s;
        const a = cls[k] === 1 ? 1 : 0, d = cls[k] === 0 ? 0 : 1;
        this.modes.push({ f: lam[k] * HZ, v, a, d, t: false });
        if (cls[k] === 2) this.modes.push({ f: lam[k] * HZ, v, a, d, t: true }); // its mirror twin
      }
      this.res = res;
      this.B = new Float32Array(res * n);
      for (let i = 0; i < res; i++) this.B.set(this.basis(((i + 0.5) / res) * 2 - 1), i * n);
      this.C = new Float32Array(n * n);
      this.out = new Float32Array(res * res);
      this.tmp = new Float32Array(res * n);
      this.c0 = this.modes.map((m) => this.at(m, 0, 0));
    }
    basis(x) {
      const n = this.n, p = new Float32Array(n);
      let a = 1, b = x;
      for (let i = 0; i < n; i++) {
        const v = i === 0 ? 1 : i === 1 ? x : ((2 * i - 1) * x * b - (i - 1) * a) / i;
        if (i > 1) { a = b; b = v; }
        p[i] = v * Math.sqrt((2 * i + 1) / 2);
      }
      return p;
    }
    at(m, x, y) {
      const h = this.n / 2, X = this.basis(m.t ? y : x), Y = this.basis(m.t ? x : y);
      let s = 0;
      for (let i = 0; i < h; i++) for (let j = 0; j < h; j++) s += m.v[i * h + j] * X[2 * i + m.a] * Y[2 * j + m.d];
      return s;
    }
    gain(m, f) { const d = m.f * m.f - f * f, g = (m.f * f) / Q; return (d >= 0 ? 1 : -1) / Math.sqrt(d * d + g * g); }
    // Loudness of the plate at a frequency, driven at its centre.
    response(f) {
      let s = 0;
      this.modes.forEach((m, k) => { const g = this.gain(m, f) * this.c0[k]; s += g * g; });
      return Math.sqrt(s) * f * f;
    }
    // Displacement field for a drive at the centre and an optional finger held at (x, y).
    solve(f, pin) {
      const n = this.n, h = n / 2, C = this.C, R = this.res;
      C.fill(0);
      const g = this.modes.map((m) => this.gain(m, f));
      let w = this.modes.map((m, k) => g[k] * this.c0[k]);
      if (pin) {
        const ct = this.modes.map((m) => this.at(m, pin[0], pin[1]));
        let a = 0, b = 0, e = 0;
        ct.forEach((c, k) => { a += g[k] * c * this.c0[k]; b += g[k] * c * c; e += Math.abs(g[k]) * c * c; });
        const lam = (a / (b + Math.sign(b || 1) * e * 0.12)) * pin[2];
        w = w.map((v, k) => v - lam * g[k] * ct[k]);
      }
      let e2 = 0;
      w.forEach((v) => (e2 += v * v));
      const s = 1 / Math.sqrt(e2 || 1);
      this.modes.forEach((m, k) => {
        const q = w[k] * s;
        if (Math.abs(q) < 0.004) return;
        for (let i = 0; i < h; i++) for (let j = 0; j < h; j++) { const x = 2 * i + m.a, y = 2 * j + m.d; C[m.t ? y * n + x : x * n + y] += q * m.v[i * h + j]; }
      });
      this.level = Math.sqrt(e2) * f * f;
      return C;
    }
    // Evaluate sum C_ij P_i(x) P_j(y) on the grid (separable).
    field(C) {
      const n = this.n, R = this.res, B = this.B, T = this.tmp, o = this.out;
      for (let x = 0; x < R; x++) for (let j = 0; j < n; j++) { let s = 0; for (let i = 0; i < n; i++) s += C[i * n + j] * B[x * n + i]; T[x * n + j] = s; }
      for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) { let s = 0; const a = x * n, b = y * n; for (let j = 0; j < n; j++) s += T[a + j] * B[b + j]; o[y * R + x] = s; }
      return o;
    }
  }

  /* ------------------------------------------------------------- shaders */
  const SHAPE = `
uniform float uShape; // 0 square .. 1 disc
float shape(vec2 p){float e=mix(26.,2.,pow(uShape,.35));vec2 a=abs(p)+1e-4;float m=max(a.x,a.y);a/=m;return m*pow(pow(a.x,e)+pow(a.y,e),1./e);}
`;
  const FIELD = `
uniform sampler2D uFa,uFb;uniform float uFm; // plate field, rosette field, blend
float F(vec2 p){vec2 u=p*.5+.5;return mix(texture(uFa,u).r,texture(uFb,u).r,uFm);}
`;

  const STEP_FS = G.noise + SHAPE + FIELD + `
in vec2 vUv;layout(location=0) out vec4 oA;layout(location=1) out vec4 oB;
uniform sampler2D uA,uB,uDens;uniform float uDt,uDrive,uTime,uSeed,uSettle,uPour;uniform vec4 uTouch;
void main(){
  ivec2 c=ivec2(gl_FragCoord.xy);vec4 a=texelFetch(uA,c,0),b=texelFetch(uB,c,0);
  vec2 id=vec2(c);vec3 r=h32(id+fract(uSeed)*917.3),r2=h32(id*1.7+fract(uSeed*1.31)*533.1);
  vec2 p=a.xy;float z=a.z,vz=a.w;vec2 v=b.xy;const float g=26.;
  float sd=shape(p);bool on=sd<.985;
  if(uPour>0.){ // pour fresh sand from above
    vec2 q=h22(id+3.1)*2.-1.;p=q*.97;if(shape(p)>.97)p*=.70;z=.35+3.6*h21(id+9.4)*(.45+.55*h21(id*.13));vz=-.4;v=vec2(0.);
    oA=vec4(p,z,vz);oB=vec4(v,0.,1.);return;
  }
  if(z>0.||!on){
    vz-=g*uDt;z+=vz*uDt;p+=v*uDt;v*=1.-.6*uDt;
    sd=shape(p);on=sd<.985;
    if(z<=0.&&on&&z>-.16){z=0.;vz=0.;v*=.2;}
    if(z<-1.6){vec2 q=h22(id+r.xy*91.)*2.-1.;p=q*.9;if(shape(p)>.95)p*=.66;z=.5+1.4*r.z;vz=-.2;v=vec2(0.);}
  }
  if(z<=0.&&on){
    float u=F(p)*uDrive,am=abs(u),e=.012;
    vec2 gr=vec2(abs(F(p+vec2(e,0.)))-abs(F(p-vec2(e,0.))),abs(F(p+vec2(0.,e)))-abs(F(p-vec2(0.,e))));
    vec2 dg=vec2(texture(uDens,(p+vec2(.008,0.))*.5+.5).r-texture(uDens,(p-vec2(.008,0.))*.5+.5).r,texture(uDens,(p+vec2(0.,.008))*.5+.5).r-texture(uDens,(p-vec2(0.,.008))*.5+.5).r);
    float th=.055+.05*r2.z;
    if(am>th&&r2.x<.92){
      float k=min(am,1.5);float an=r.x*6.2831853;
      vz=(.35+1.05*r.y)*sqrt(k)*1.15;
      v=vec2(cos(an),sin(an))*(.12+.95*r.z)*sqrt(k)*.62-gr/(length(gr)+.03)*(.20+.50*k)*uSettle;
      v-=p*smoothstep(.90,.985,sd)*.55;z=1e-4;
    }else{
      v=vec2(0.);
      float dl=length(dg);p-=dg/(dl+.35)*min(dl,.9)*.0016*(.3+r.z);                 // heaps slump
      p-=gr*uSettle*.0035*uDrive*r.x;
      if(uDrive>.02&&r2.y<.012)p+=(r.xy-.5)*.004;
    }
    if(uTouch.w>0.){vec2 d=p-uTouch.xy;float l=length(d);if(l<uTouch.z){v+=d/(l+.004)*(uTouch.z-l)*9.*uTouch.w*(.5+r.x);vz=.25+.5*r.y;z=1e-4;}}
  }
  oA=vec4(p,z,vz);oB=vec4(v,0.,1.);
}`;

  const DENS_VS = `
uniform sampler2D uA;uniform int uW;
void main(){vec4 a=texelFetch(uA,ivec2(gl_VertexID%uW,gl_VertexID/uW),0);
  gl_Position=a.z>.02||a.z<-.01?vec4(3.,3.,0.,1.):vec4(a.xy,0.,1.);gl_PointSize=1.;}`;
  const DENS_FS = 'out vec4 o;uniform float uK;void main(){o=vec4(uK);}';
  const BLUR_FS = `
in vec2 vUv;out vec4 o;uniform sampler2D uT;uniform vec2 uD;
void main(){float s=texture(uT,vUv).r*.2270270;s+=(texture(uT,vUv+uD*1.3846).r+texture(uT,vUv-uD*1.3846).r)*.3162162;s+=(texture(uT,vUv+uD*3.2308).r+texture(uT,vUv-uD*3.2308).r)*.0702703;o=vec4(s,0.,0.,1.);}`;

  const GRAIN_VS = G.noise + `
uniform sampler2D uA,uDens;uniform int uW;uniform mat4 uVP;uniform vec3 uCam,uL,uKey,uAmb;uniform float uPxS,uPile,uSize,uAlpha;
out vec3 vC;
float pile(vec2 p){return min(textureLod(uDens,p*.5+.5,0.).r*uPile,.075);}
void main(){
  ivec2 tc=ivec2(gl_VertexID%uW,gl_VertexID/uW);vec4 a=texelFetch(uA,tc,0);vec3 r=h32(vec2(tc)+.5),q=h32(vec2(tc)*1.3+71.);
  float h=pile(a.xy),e=.0075;bool rest=a.z<=.0015;
  float y=rest?h*r.x:max(a.z,0.)+h*.6;if(a.z<-.01)y=a.z;
  vec2 g=vec2(pile(a.xy+vec2(e,0.))-pile(a.xy-vec2(e,0.)),pile(a.xy+vec2(0.,e))-pile(a.xy-vec2(0.,e)))/(2.*e);
  vec3 P=vec3(a.x,y+.002,a.y),V=normalize(uCam-P);
  vec3 N=normalize(vec3(-g.x*1.5,1.,-g.y*1.5)+(q-.5)*.95);
  float top=rest?mix(.42,1.,smoothstep(.0,1.,r.x)):1.;
  float sh=1.;if(rest)for(int i=1;i<5;i++){float t=float(i)*.013;sh=min(sh,1.-smoothstep(0.,.012,pile(a.xy+uL.xz*t)-y-uL.y*t));}
  float df=sat(dot(N,uL));
  vec3 c=mix(vec3(.80,.50,.26),vec3(.95,.74,.48),r.y);
  c=mix(c,vec3(.70,.33,.15),smoothstep(.80,.98,q.x));c=mix(c,vec3(.16,.12,.11),step(.968,q.y));c=mix(c,vec3(1.,.97,.92),step(.93,q.z));
  vC=c*(uKey*df*mix(.18,1.,sh)+uAmb*(.55+.45*N.y))*top;
  float gl=pow(sat(dot(reflect(-uL,normalize(N+(r-.5)*1.1)),V)),28.);
  vC+=uKey*gl*.85*sh*(.35+1.4*step(.86,q.z));
  vC*=uAlpha*smoothstep(-1.5,-.2,a.z);
  gl_Position=uVP*vec4(P,1.);
  gl_PointSize=clamp(uSize*(.75+.6*r.z)*uPxS/gl_Position.w,1.,24.);
  if(uAlpha<.003)gl_Position=vec4(3.,3.,3.,1.);
}`;
  const GRAIN_FS = `
in vec3 vC;out vec4 o;
void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;o=vec4(vC*(1.12-.42*r-.22*p.y),1.);}`;

  const BODY_FS = G.noise + SHAPE + FIELD + `
in vec2 vUv;out vec4 o;uniform mat4 uIVP;uniform vec3 uCam,uL,uKey,uAmb;uniform sampler2D uDens,uNoise;uniform float uPile,uTime,uDrive,uDiscA;uniform vec4 uTouch;uniform vec3 uBg;
const float TH=.026;uniform float uGloss;uniform vec3 uL2;uniform sampler2D uRip;
vec3 room(vec3 d){float u=sat(d.y);vec3 c=mix(vec3(.034,.046,.072),vec3(.010,.016,.034),u);
  c+=vec3(.05,.075,.13)*pow(sat(dot(d,normalize(vec3(.55,.35,.75)))),7.)*.5;return c;}
void main(){
  vec4 h=uIVP*vec4(vUv*2.-1.,1.,1.),n=uIVP*vec4(vUv*2.-1.,-1.,1.);vec3 rd=normalize(h.xyz/h.w-n.xyz/n.w),ro=uCam;
  // sand far below, out of focus
  float tg=(-1.55-ro.y)/min(rd.y,-1e-3);vec3 g=ro+rd*tg;vec2 q=g.xz;
  vec2 rs=textureLod(uRip,(q.yx+q*.18)*.060+.13,4.2).xy-.5;float dune=texture(uNoise,q*.021+.2).b;
  vec2 pc=q-vec2(.4,-.9);float pool=exp(-dot(pc,pc)*.075);
  vec3 col=uBg*(.62+.55*dune+dot(rs,vec2(-.8,-1.))*1.0)*(.10+1.35*pool);
  float ss=shape((q+uL.xz/uL.y*1.55)*.96);col*=mix(.46,1.,smoothstep(.30,2.3,ss));
  col=rd.y>-.01?uBg*.2:col;
  float t0=-ro.y/rd.y,t1=(-TH-ro.y)/rd.y;vec3 p=ro+rd*t0,p1=ro+rd*t1;
  float s=shape(p.xz),aa=fwidth(s)*1.2,s1=shape(p1.xz);
  float in0=smoothstep(1.+aa,1.-aa,s),in1=smoothstep(1.+aa,1.-aa,s1);
  if(t0>0.&&in0+in1>0.){
    // edge of the metal, polished brass
    vec2 en=normalize(p1.xz);vec3 eN=normalize(vec3(en.x,.25,en.y));
    vec3 ec=vec3(.95,.66,.34)*(.05+.95*pow(sat(dot(eN,normalize(uL+vec3(0.,.1,0.)))),1.4))*uKey*.40+vec3(.95,.66,.34)*uAmb*.35;
    col=mix(col,ec,in1);
    // the face: dark metal, finely brushed
    vec2 b=p.xz;float r=length(b);
    float br=texture(uNoise,vec2(b.x*.55,b.y*9.)).r+texture(uNoise,vec2(b.x*1.3+.3,b.y*21.)).g-1.;
    float cr=texture(uNoise,vec2(atan(b.y,b.x)*.25,r*14.)).r+texture(uNoise,vec2(atan(b.y,b.x)*.6,r*31.)).g-1.;
    float sc=mix(br,cr,smoothstep(.3,.8,uShape));
    vec2 along=mix(vec2(0.,1.),b/max(r,.02),smoothstep(.3,.8,uShape));
    vec3 N=normalize(vec3(along.x*sc*.045,1.,along.y*sc*.045));
    float u=F(b);vec2 uv=b*.5+.5;
    vec3 R=reflect(rd,N);float fr=.55+.45*pow(1.-sat(-dot(rd,N)),4.);
    vec3 fc=vec3(.010,.011,.015)+room(R)*vec3(.95,.86,.76)*fr;
    vec3 Hv=normalize(normalize(uL2)-rd);vec2 ac=vec2(-along.y,along.x);
    float w1=dot(Hv.xz,along)/Hv.y,w2=dot(Hv.xz,ac)/Hv.y;
    float an=exp(-(w1*w1/.20+w2*w2/.0075))*.50+exp(-(w1*w1/.55+w2*w2/.060))*.17;
    fc+=uKey*vec3(.98,.80,.60)*an*(.42+.55*(sc+1.)*.5)*uGloss;
    // still lines stay dark; the moving bellies catch a breath of light
    fc+=vec3(.020,.030,.052)*smoothstep(.0,1.1,abs(u))*uDrive*.8;
    // sand: contact shade, cast shade, and its own mirror image
    float d0=textureLod(uDens,uv,0.).r*uPile,ds=0.;
    for(int i=1;i<9;i++){float t=float(i)*.011;ds=max(ds,smoothstep(0.,.016,min(textureLod(uDens,(b+uL.xz*t)*.5+.5,0.).r*uPile,.075)-uL.y*t*.9));}
    vec2 rf=R.xz/max(R.y,.15);float mr=0.;
    for(int i=1;i<5;i++){float t=float(i)*.012;mr=max(mr,smoothstep(0.,.014,min(textureLod(uDens,(b+rf*t)*.5+.5,0.).r*uPile,.075)-t));}
    fc*=1.-.62*ds;fc=mix(fc,vec3(.30,.215,.135)*(uKey*.30+uAmb),mr*.30);
    fc*=1.-.5*smoothstep(.0,.02,d0);
    float film=texture(uNoise,b*3.1).b*texture(uNoise,b*11.).a;fc+=vec3(.55,.40,.25)*(uKey*uL.y*.4+uAmb)*film*.020;
    float bev=smoothstep(.978,.992,s);vec3 bc=vec3(.95,.68,.38)*(uKey*pow(sat(dot(normalize(vec3(en.x,1.1,en.y)),uL)),3.)*.8+uAmb*.3);
    fc=mix(fc,bc,bev*.85);
    if(uTouch.w>0.){float l=length(b-uTouch.xy);fc+=uKey*vec3(1.,.72,.42)*(exp(-pow((l-uTouch.z*1.05)/.006,2.))*.20)*uTouch.w;}
    col=mix(col,fc,in0);
  }
  o=vec4(max(col,0.),1.);
}`;

  /* --------------------------------------------------------------- class */
  class Plate {
    constructor(q) {
      const P = AZ.program;
      this.q = q;
      this.pr = { step: P('pstep', null, STEP_FS), dens: P('pdens', DENS_VS, DENS_FS), blur: P('pblur', null, BLUR_FS), grain: P('pgrain', GRAIN_VS, GRAIN_FS), body: P('pbody', null, BODY_FS) };
      this.model = new PlateModel(q.tier > 1 ? 176 : 144);
      this.W = q.tier > 1 ? 640 : q.tier === 1 ? 448 : 320;
      this.H = q.tier > 1 ? 512 : q.tier === 1 ? 384 : 288;
      this.count = this.W * this.H;
      const f = AZ.caps.full ? 'rgba32f' : 'rgba16f';
      this.st = AZ.pair(this.W, this.H, [f, 'rgba16f'], { nearest: true });
      this.densN = q.tier > 1 ? 640 : 448;
      this.d0 = AZ.target(this.densN, this.densN, 'r16f');
      this.d1 = AZ.target(this.densN, this.densN, 'r16f');
      this.fieldTex = AZ.texture(this.model.res, this.model.res, 'r16f', { type: AZ.gl.FLOAT, data: new Float32Array(this.model.res * this.model.res) });
      this.coef = new Float32Array(this.model.n * this.model.n);
      this.freq = 369; this.drive = 0; this.level = 0; this.pin = null;
      this.dirty = true;
    }
    pour() { this.pourNext = true; }
    // Ease the coefficients so patterns melt into each other instead of snapping.
    updateField(dt, force) {
      const key = this.freq.toFixed(2) + (this.pin ? this.pin.map((v) => v.toFixed(3)).join() : '');
      if (key !== this.key) { this.key = key; this.goal = Float32Array.from(this.model.solve(this.freq, this.pin)); this.level = this.model.level; this.dirty = true; }
      if (!this.dirty && !force) return;
      const k = force ? 1 : M.damp(14, dt), c = this.coef, g = this.goal;
      let dl = 0, dot = 0;
      for (let i = 0; i < c.length; i++) dot += c[i] * g[i];
      const sg = dot < 0 ? -1 : 1; // sign of a standing wave is arbitrary: take the nearer one
      for (let i = 0; i < c.length; i++) { const d = g[i] * sg - c[i]; c[i] += d * k; dl += d * d; }
      if (dl < 1e-6) this.dirty = false;
      const f = this.model.field(c), gl = AZ.gl, r = this.model.res;
      let mx = 0;
      for (let i = 0; i < f.length; i += 7) mx += f[i] * f[i];
      const s = 0.52 / Math.sqrt(mx / (f.length / 7) || 1);
      for (let i = 0; i < f.length; i++) f[i] *= s;
      gl.bindTexture(gl.TEXTURE_2D, this.fieldTex.tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, r, r, gl.RED, gl.FLOAT, f);
    }
    fieldU(o) { return { uFa: this.fieldTex, uFb: o.rosette || this.fieldTex, uFm: o.blend || 0, uShape: o.shape || 0 }; }
    step(dt, o) {
      const gl = AZ.gl;
      this.seed = ((this.seed || 0.123) + 0.61803) % 1;
      AZ.pass(this.pr.step, Object.assign(this.fieldU(o), { uA: this.st.read.texs[0], uB: this.st.read.texs[1], uDens: this.d0, uDt: Math.min(dt, 1 / 40), uDrive: this.drive, uTime: o.time, uSeed: this.seed, uSettle: 1, uPour: this.pourNext ? 1 : 0, uTouch: o.touch || [0, 0, 0, 0] }), this.st.write);
      this.pourNext = false;
      this.st.swap();
      // density of resting grains: gives heaps their height, light and shadow
      this.d1.bind();
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.DEPTH_TEST);
      this.pr.dens.use({ uA: this.st.read.texs[0], uW: this.W, uK: (this.densN * this.densN) / this.count / 6 });
      gl.bindVertexArray(AZ.vao0); gl.drawArrays(gl.POINTS, 0, this.count);
      gl.disable(gl.BLEND);
      const px = 1 / this.densN;
      this.tmpB = this.tmpB || AZ.target(this.densN, this.densN, 'r16f');
      AZ.pass(this.pr.blur, { uT: this.d1, uD: [px, 0] }, this.tmpB);
      AZ.pass(this.pr.blur, { uT: this.tmpB, uD: [0, px] }, this.d0);
    }
    render(cam, o) {
      const gl = AZ.gl, L = M.norm(o.light || [-0.52, 0.50, -0.70]);
      o.target.bind();
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      const lit = { uCam: cam.pos, uL: L, uL2: o.light2 || [-0.16, 0.66, -0.74], uRip: o.ripples, uKey: o.key || [2.7, 2.35, 1.95], uAmb: o.amb || [0.085, 0.11, 0.17], uDens: this.d0, uPile: 0.0105, uGloss: o.gloss == null ? 0.34 : o.gloss };
      this.pr.body.use(Object.assign(this.fieldU(o), lit, { uIVP: cam.ivp, uNoise: o.noise, uTime: o.time, uDrive: this.drive, uTouch: o.touch || [0, 0, 0, 0], uBg: o.bg || [0.075, 0.080, 0.110] }));
      AZ.quad();
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS);
      this.pr.grain.use(Object.assign(lit, { uA: this.st.read.texs[0], uW: this.W, uVP: cam.vp, uPxS: cam.pxS, uSize: this.q.tier > 1 ? 0.0040 : this.q.tier === 1 ? 0.0050 : 0.0060, uAlpha: o.sand == null ? 1 : o.sand }));
      gl.bindVertexArray(AZ.vao0);
      gl.drawArrays(gl.POINTS, 0, this.count);
      gl.disable(gl.DEPTH_TEST);
    }
    // Pointer ray against the plate face, in plate units.
    pick(ro, rd) { if (rd[1] > -1e-3) return null; const t = -ro[1] / rd[1]; return [ro[0] + rd[0] * t, ro[2] + rd[2] * t]; }
  }
  AZ.Plate = Plate;
  AZ.PlateModel = PlateModel;
})();
