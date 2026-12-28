/* Azif: resolve, depth of field, bloom, film response. */
(function () {
  'use strict';
  const AZ = window.AZ, G = AZ.G;

  const DOWN_FS = `
in vec2 vUv;out vec4 o;uniform sampler2D uT;uniform vec2 uPx;uniform float uFirst;
vec3 s(vec2 d){vec3 c=min(texture(uT,vUv+d*uPx).rgb,vec3(60.));return c;}
float kw(vec3 c){return 1./(1.+max(c.r,max(c.g,c.b))*.35);}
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

  // Golden-spiral gather at half size. uC holds the signed defocus (0 = in focus).
  const DOFPRE_FS = `
in vec2 vUv;layout(location=0) out vec4 o;uniform sampler2D uT,uC;uniform vec2 uPx;uniform float uMax;
void main(){vec3 s=vec3(0.);float w=0.,cm=0.,ca=0.;
  for(int i=0;i<4;i++){vec2 u=vUv+(vec2(i&1,i>>1)-.5)*uPx;vec3 t=min(texture(uT,u).rgb,vec3(30.));float c=texture(uC,u).r,k=1./(1.+max(t.r,max(t.g,t.b))*.25);s+=t*k;w+=k;if(abs(c)>abs(cm))cm=c;ca+=c*.25;}
  o=vec4(s/w,clamp(mix(ca,cm,.5)*uMax,-uMax,uMax));}`;
  const DOF_FS = G.noise + `
in vec2 vUv;out vec4 o;uniform sampler2D uT;uniform vec2 uPx;uniform float uMax;uniform int uN;
void main(){
  vec4 c=texture(uT,vUv);float cc=abs(c.a);vec3 s=c.rgb;float w=1.,mx=cc;
  for(int i=1;i<72;i++){
    if(i>=uN)break;
    float r=sqrt((float(i)+.35)/float(uN))*uMax,a=float(i)*2.3999632;vec2 u=vUv+vec2(cos(a),sin(a))*r*uPx;
    vec4 t=texture(uT,u);float ac=abs(t.a);
    if(t.a>c.a)ac=min(ac,cc*1.6+.5);
    float k=smoothstep(r-1.8,r+1.8,ac)*(1.+min(dot(t.rgb,vec3(.33)),8.)*.30);
    s+=t.rgb*k;w+=k;
  }
  o=vec4(s/w,cc);
}`;
  // Closes the gaps between samples: the width of the filter follows the blur itself.
  const DOFFILL_FS = `
in vec2 vUv;out vec4 o;uniform sampler2D uT;uniform vec2 uPx;uniform float uSp;
void main(){vec4 c=texture(uT,vUv);float r=min(c.a*uSp,3.2)+.35;vec4 s=c*.25;
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){if(x==0&&y==0)continue;float w=(2.-abs(float(x)))*(2.-abs(float(y)))/16.;s+=texture(uT,vUv+vec2(x,y)*uPx*r)*w;}
  o=s;}`;
  const DOFMIX_FS = `
in vec2 vUv;out vec4 o;uniform sampler2D uT,uB,uC;uniform float uMax;
void main(){vec4 b=texture(uB,vUv);float c=max(min(abs(texture(uC,vUv).r)*uMax,uMax),b.a*.85);o=vec4(mix(texture(uT,vUv).rgb,b.rgb,smoothstep(.7,2.8,c)),1.);}`;

  // Two scenes meet through a field of grains: each cell opens on its own time.
  const MIX_FS = G.noise + `
in vec2 vUv;out vec4 o;uniform sampler2D uT,uB;uniform vec2 uRes;uniform float uQ,uScale;uniform int uMode;
void main(){
  vec2 p=vUv*uRes/uRes.y;
  if(uMode==1){o=vec4(mix(texture(uT,vUv).rgb,texture(uB,vUv).rgb,uQ*uQ*(3.-2.*uQ)),1.);return;}
  float s=uScale;vec2 g=p*s,i=floor(g);float d1=9.,d2=9.;vec2 id=vec2(0.),ct=vec2(0.);
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 c=i+vec2(x,y),q=c+.5+(h22(c)-.5)*.9;float d=length(g-q);if(d<d1){d2=d1;d1=d;id=c;ct=q;}else if(d<d2)d2=d;}
  float delay=h21(id+3.)*.45+.30*vn(p*1.6)+.25*(uMode==2?1.-vUv.y:length((vUv-.5)*vec2(uRes.x/uRes.y,1.))*1.2);
  float t=sat((uQ*2.05-delay)/.95);t=t*t*(3.-2.*t);
  float R=t*1.25,edge=d2-d1;
  float in_=smoothstep(R,R-.10,d1)*step(.0001,t);
  vec2 n=(g-ct)/max(R,.001);float rim=smoothstep(.62,1.,length(n))*in_*(1.-t);
  vec3 A=texture(uT,vUv).rgb,B=texture(uB,vUv-n*rim*.02).rgb;
  vec3 c=mix(A,B,in_);
  c*=1.-rim*.35;c+=vec3(.95,.72,.45)*pow(rim,3.)*.35*smoothstep(-.2,.9,n.y)*(1.-uQ);
  o=vec4(c,1.);
}`;

  const FINAL_FS = G.noise + `
in vec2 vUv;out vec4 o;uniform sampler2D uT,uBloom;uniform vec2 uRes;
uniform float uTime,uExp,uBloomK,uVig,uGrain,uFade,uSatK,uAb;uniform vec3 uLift,uGain,uVeil;
const mat3 AI=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777);
const mat3 AO=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
vec3 film(vec3 v){v=AI*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081;return sat(AO*(a/b));}
void main(){
  vec2 c=vUv-.5;float r2=dot(c*vec2(uRes.x/uRes.y,1.)*.9,c*vec2(uRes.x/uRes.y,1.)*.9);
  vec3 h=texture(uT,vUv).rgb;
  if(uAb>0.){vec2 d=c*r2*uAb;h.r=texture(uT,vUv+d).r;h.b=texture(uT,vUv-d).b;}
  vec3 b=texture(uBloom,vUv).rgb;
  h=mix(h,b,uBloomK)+b*uBloomK*.35;
  h=(h+uVeil)*uExp;h*=1.-uVig*smoothstep(.10,1.05,r2);
  h=max(h*uGain,0.);
  vec3 l=film(h);
  float y=dot(l,vec3(.2126,.7152,.0722));l=mix(vec3(y),l,uSatK);
  l=l+uLift*(1.-l)*(1.-l);
  l=mix(l*12.92,1.055*pow(max(l,0.),vec3(1./2.4))-.055,step(.0031308,l));
  vec2 g=gl_FragCoord.xy+fract(uTime*vec2(7.13,3.77))*vec2(311.,173.);
  float n=h21(g)+h21(g+57.)-1.;
  l+=n*(uGrain*(1.-.6*y)+1./255.);
  o=vec4(l*uFade,1.);
}`;

  class Post {
    constructor(q) {
      const P = AZ.program;
      this.q = q;
      this.pr = { down: P('down', null, DOWN_FS), up: P('up', null, UP_FS), dofp: P('dofpre', null, DOFPRE_FS), dof: P('dof', null, DOF_FS), doff: P('doffill', null, DOFFILL_FS), dofm: P('dofmix', null, DOFMIX_FS), mix: P('mix', null, MIX_FS), fin: P('final', null, FINAL_FS) };
    }
    resize(w, h) {
      if (this.w === w && this.h === h) return;
      this.w = w; this.h = h;
      ['ms', 'a', 'b', 'c', 'gb', 'half', 'half2'].forEach((k) => this[k] && this[k].free());
      (this.levels || []).forEach((l) => { l.d.free(); l.u.free(); });
      this.ms = AZ.msaa(w, h, 'rgba16f', this.q.samples);
      if (!this.ms.ok) this.ms = AZ.msaa(w, h, 'rgba8', this.q.samples);
      this.a = AZ.target(w, h, 'rgba16f');
      this.b = AZ.target(w, h, 'rgba16f');
      this.c = AZ.target(w, h, 'rgba16f');
      this.gb = AZ.target(w, h, ['rgba16f', 'r16f'], { depth: true });
      this.half = AZ.target(w >> 1, h >> 1, 'rgba16f');
      this.half2 = AZ.target(w >> 1, h >> 1, 'rgba16f');
      this.levels = [];
      let lw = w, lh = h;
      for (let i = 0; i < 6; i++) {
        lw = Math.max(2, lw >> 1); lh = Math.max(2, lh >> 1);
        this.levels.push({ w: lw, h: lh, d: AZ.target(lw, lh, 'rgba16f'), u: AZ.target(lw, lh, 'rgba16f') });
        if (Math.min(lw, lh) < 10) break;
      }
    }
    // Scene drawn into this.gb (colour + defocus) -> dst
    dof(dst, maxPx, n) {
      const g = this.gb, h = this.half, k = this.half2, px = [1 / this.w, 1 / this.h], hp = [1 / h.w, 1 / h.h];
      AZ.pass(this.pr.dofp, { uT: g.texs[0], uC: g.texs[1], uPx: px, uMax: maxPx }, h);
      AZ.pass(this.pr.dof, { uT: h, uPx: px, uMax: maxPx, uN: n }, k);
      AZ.pass(this.pr.doff, { uT: k, uPx: hp, uSp: 0.95 / Math.sqrt(n) }, h);
      AZ.pass(this.pr.doff, { uT: h, uPx: hp, uSp: 0.55 / Math.sqrt(n) }, k);
      AZ.pass(this.pr.dofm, { uT: g.texs[0], uC: g.texs[1], uB: k, uMax: maxPx }, dst);
    }
    mix(a, b, q, mode, scale, dst) {
      AZ.pass(this.pr.mix, { uT: a, uB: b, uQ: q, uMode: mode, uScale: scale || 26, uRes: [this.w, this.h] }, dst);
    }
    bloom(src) {
      let from = src, pw = this.w, ph = this.h;
      this.levels.forEach((l, i) => {
        AZ.pass(this.pr.down, { uT: from, uPx: [1 / pw, 1 / ph], uFirst: i === 0 ? 1 : 0 }, l.d);
        from = l.d; pw = l.w; ph = l.h;
      });
      let up = this.levels[this.levels.length - 1].d;
      for (let i = this.levels.length - 2; i >= 0; i--) {
        const l = this.levels[i], c = this.levels[i + 1];
        AZ.pass(this.pr.up, { uT: up, uB: l.d, uPx: [1 / c.w, 1 / c.h], uR: 1.1, uMixK: i === 0 ? 0.62 : 0.7 }, l.u);
        up = l.u;
      }
      return up;
    }
    final(src, g, time, target) {
      const gl = AZ.gl, bl = this.bloom(src);
      if (target) target.bind();
      else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); }
      AZ.pass(this.pr.fin, { uT: src, uBloom: bl, uRes: [this.w, this.h], uTime: time, uExp: g.exposure, uBloomK: g.bloom, uVig: g.vignette, uGrain: g.grain, uFade: g.fade, uSatK: g.sat, uAb: g.ab, uLift: g.lift, uGain: g.gain, uVeil: g.veil });
    }
  }
  AZ.Post = Post;

  AZ.camera = function (pos, at, fovDeg, w, h, roll, shift) {
    const f = (fovDeg * Math.PI) / 180, M = AZ.M;
    const fw = M.norm(M.sub(at, pos)), r = roll || 0;
    let up = [0, 1, 0];
    if (Math.abs(fw[1]) > 0.999) up = [0, 0, -1];
    if (r) { const rt = M.norm(M.cross(fw, up)); up = M.add(M.mul(M.cross(rt, fw), Math.cos(r)), M.mul(rt, Math.sin(r))); }
    const view = M.lookAt(pos, at, up), proj = M.perspective(f, w / h, 0.08, 6000);
    if (shift) { proj[8] = -shift[0]; proj[9] = -shift[1]; } // lens shift: moves the picture, keeps the perspective
    const vp = M.mul4(proj, view);
    return { pos, at, fov: fovDeg, view, proj, vp, ivp: M.inv4(vp), pxS: h / (2 * Math.tan(f / 2)), w, h, fw };
  };
})();
