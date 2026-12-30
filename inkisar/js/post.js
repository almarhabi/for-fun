/* Inkisar: what happens to the light after the scene: bloom, the eye's exposure, film response, and the eyelids. */
(function () {
  'use strict';
  const INK = window.INK;

  /* Shared noise. */
  const NOISE = (INK.NOISE = `
float sat(float x){return clamp(x,0.,1.);}
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 h23(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=mat2(.8,.6,-.6,.8)*p*2.03+17.3;a*=.5;}return s;}
`);

  const DOWN_FS = `
in vec2 vUv;out vec4 o;uniform sampler2D uT;uniform vec2 uPx;uniform float uFirst;
vec3 s(vec2 d){return min(texture(uT,vUv+d*uPx).rgb,vec3(40.));}
float kw(vec3 c){return 1./(1.+max(c.r,max(c.g,c.b))*.30);}
void main(){
  vec3 a=s(vec2(-2,2)),b=s(vec2(0,2)),c=s(vec2(2,2)),d=s(vec2(-2,0)),e=s(vec2(0)),f=s(vec2(2,0)),g=s(vec2(-2,-2)),h=s(vec2(0,-2)),i=s(vec2(2,-2));
  vec3 j=s(vec2(-1,1)),k=s(vec2(1,1)),l=s(vec2(-1,-1)),m=s(vec2(1,-1));
  if(uFirst>.5){
    vec3 A=(j+k+l+m)*.25,B=(a+b+d+e)*.25,C=(b+c+e+f)*.25,D=(d+e+g+h)*.25,E=(e+f+h+i)*.25;
    float wa=kw(A)*.5,wb=kw(B)*.125,wc=kw(C)*.125,wd=kw(D)*.125,we=kw(E)*.125;
    o=vec4((A*wa+B*wb+C*wc+D*wd+E*we)/(wa+wb+wc+wd+we),1.);
  }else o=vec4(e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125,1.);
}`;
  const UP_FS = `
in vec2 vUv;out vec4 o;uniform sampler2D uT,uB;uniform vec2 uPx;uniform float uR,uMixK;
void main(){vec3 s=vec3(0.);
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){float w=(2.-abs(float(x)))*(2.-abs(float(y)))/16.;s+=texture(uT,vUv+vec2(x,y)*uPx*uR).rgb*w;}
  o=vec4(mix(texture(uB,vUv).rgb,s,uMixK),1.);}`;

  const MIX_FS = `
in vec2 vUv;out vec4 o;uniform sampler2D uT,uB;uniform float uQ;uniform vec2 uE;
void main(){o=vec4(mix(texture(uT,vUv).rgb*uE.x,texture(uB,vUv).rgb*uE.y,uQ),1.);}`; // each scene keeps its own exposure

  /* The last step is an eye: lids that glow red when they are closed before the sun, and a pupil that needs a moment. */
  const FINAL_FS = NOISE + `
in vec2 vUv;out vec4 o;uniform sampler2D uT,uBloom;uniform vec2 uRes;
uniform float uTime,uExp,uBloomK,uVig,uGrain,uFade,uSatK,uAb,uWhite,uLid,uGlow;uniform vec3 uLift,uGain,uVeil;uniform vec2 uSun;
const mat3 AI=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777);
const mat3 AO=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
vec3 film(vec3 v){v=AI*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081;return clamp(AO*(a/b),0.,1.);}
vec3 lids(vec2 p,float edge){ // daylight through skin: blood lets only red through
  vec2 d=p-uSun;float g=exp(-dot(d,d)*vec2(.55,.85).x)+.55*exp(-dot(d,d)*3.2);
  float drift=fbm(p*1.15+vec2(uTime*.035,-uTime*.02))*.75+fbm(p*2.6-vec2(uTime*.05,uTime*.03)+9.)*.35;
  float veins=fbm(p*vec2(5.,9.)+fbm(p*3.)*2.2);veins=smoothstep(.46,.66,veins)*.16;
  float l=(.10+.95*g)*(.55+.75*drift)*(1.-veins)+edge*.55;
  return mix(vec3(.30,.012,.018),vec3(1.25,.16,.055),sat(l*.85))*l*uGlow;
}
void main(){
  float as=uRes.x/uRes.y;vec2 c=vUv-.5;vec2 p=c*2.*vec2(as,1.);float r2=dot(c*vec2(as,1.)*.9,c*vec2(as,1.)*.9);
  vec3 h=texture(uT,vUv).rgb;
  if(uAb>0.){vec2 d=c*r2*uAb;h.r=texture(uT,vUv+d).r;h.b=texture(uT,vUv-d).b;}
  vec3 b=texture(uBloom,vUv).rgb;
  h=mix(h,b,uBloomK)+b*uBloomK*.35;
  h=(h+uVeil)*uExp*(1.+uWhite*uWhite*14.);h*=1.-uVig*smoothstep(.10,1.05,r2);
  h=max(h*uGain,0.);
  if(uLid<.999){
    float k=uLid*uLid*(3.-2.*uLid),w=max(as,.9)*1.35,ar=1.-pow(abs(p.x)/w,2.);
    float lash=(h11(floor(p.x*26.))*.5+.5*vn(vec2(p.x*34.,3.)))*.10*ar;
    float up=-.16-.10*ar+k*(4.4*ar+.35),lo=-.16-.10*ar-k*(3.4*ar+.25);
    float soft=.012+.42*k,a=smoothstep(lo-soft*.6,lo+soft*.6,p.y)*(1.-smoothstep(up-soft-lash*(.4+k),up+soft*.7,p.y))*smoothstep(0.,.02,uLid);
    float e=exp(-abs(p.y-(p.y>(up+lo)*.5?up:lo))*7.)*sat(uLid*6.);
    h=mix(lids(p,e),h+vec3(1.,.55,.32)*e*.12*(1.-k),a);
  }
  vec3 l=film(h);
  float y=dot(l,vec3(.2126,.7152,.0722));l=max(mix(vec3(y),l,uSatK),0.);
  l=mix(l+uLift*(1.-l)*(1.-l),vec3(1.),smoothstep(.55,1.,uWhite));
  l=mix(l*12.92,1.055*pow(max(l,0.),vec3(1./2.4))-.055,step(.0031308,l));
  vec2 g=gl_FragCoord.xy+fract(uTime*vec2(7.13,3.77))*vec2(311.,173.);
  float n=h21(g)+h21(g+57.)-1.;
  l+=n*(uGrain*(1.-.6*y)+1./255.);
  o=vec4(l*uFade,1.);
}`;

  INK.Post = class {
    constructor(q) {
      const P = INK.program;
      this.q = q;
      this.pr = { down: P('down', null, DOWN_FS), up: P('up', null, UP_FS), mix: P('mix', null, MIX_FS), fin: P('final', null, FINAL_FS) };
    }
    resize(w, h) {
      if (this.w === w && this.h === h) return;
      this.w = w; this.h = h;
      ['ms', 'a', 'b', 'c'].forEach((k) => this[k] && this[k].free());
      (this.levels || []).forEach((l) => { l.d.free(); l.u.free(); });
      this.ms = INK.msaa(w, h, 'rgba16f', this.q.samples);
      if (!this.ms.ok) this.ms = INK.msaa(w, h, 'rgba8', this.q.samples);
      this.a = INK.target(w, h, 'rgba16f');
      this.b = INK.target(w, h, 'rgba16f');
      this.c = INK.target(w, h, 'rgba16f');
      this.levels = [];
      let lw = w, lh = h;
      for (let i = 0; i < 6; i++) {
        lw = Math.max(2, lw >> 1); lh = Math.max(2, lh >> 1);
        this.levels.push({ w: lw, h: lh, d: INK.target(lw, lh, 'rgba16f'), u: INK.target(lw, lh, 'rgba16f') });
        if (Math.min(lw, lh) < 10) break;
      }
    }
    mix(a, b, q, dst, ea, eb) { INK.pass(this.pr.mix, { uT: a, uB: b, uQ: q, uE: [ea == null ? 1 : ea, eb == null ? 1 : eb] }, dst); }
    bloom(src) {
      let from = src, pw = this.w, ph = this.h;
      this.levels.forEach((l, i) => { INK.pass(this.pr.down, { uT: from, uPx: [1 / pw, 1 / ph], uFirst: i === 0 ? 1 : 0 }, l.d); from = l.d; pw = l.w; ph = l.h; });
      const n = this.levels.length; let up = this.levels[n - 1].d;
      for (let i = n - 2; i >= 0; i--) { const l = this.levels[i], s = this.levels[i + 1]; INK.pass(this.pr.up, { uT: up, uB: l.d, uPx: [1 / s.w, 1 / s.h], uR: 1, uMixK: 0.62 }, l.u); up = l.u; }
      return up;
    }
    final(src, g, time, target) {
      const gl = INK.gl, b = this.bloom(src);
      if (target) target.bind(); else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); }
      const w = target ? target.w : gl.drawingBufferWidth, h = target ? target.h : gl.drawingBufferHeight;
      INK.pass(this.pr.fin, {
        uT: src, uBloom: b, uRes: [w, h], uTime: time % 1000, uExp: g.exposure, uBloomK: g.bloom, uVig: g.vignette, uGrain: g.grain, uFade: g.fade, uSatK: g.sat, uAb: g.ab, uWhite: g.white || 0,
        uLid: g.lid == null ? 1 : g.lid, uGlow: g.glow == null ? 1 : g.glow, uSun: g.sun || [0.1, 0.45], uLift: g.lift, uGain: g.gain, uVeil: g.veil,
      });
    }
  };
})();
