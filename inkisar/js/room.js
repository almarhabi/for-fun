/* Inkisar: a white wall, a coral wall, a window we never see, and a pane of glass on two threads.
   Everything along one sunbeam shares one pair of coordinates q: where that beam would meet the white wall. */
(function () {
  'use strict';
  const INK = window.INK, M = INK.M, NOISE = INK.NOISE;

  /* -------------------------------------------------------- baked surfaces */
  const PLASTER_FS = NOISE + `
in vec2 vUv;out vec4 o;
float per(vec2 p,float n){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(h21(mod(i,n)),h21(mod(i+vec2(1,0),n)),f.x),mix(h21(mod(i+vec2(0,1),n)),h21(mod(i+vec2(1,1),n)),f.x),f.y);}
float strokes(vec2 p){ // long shallow sweeps of the trowel, laid over each other
  float h=0.;for(int k=0;k<3;k++){float n=5.+float(k)*2.;vec2 g=p*n,i0=floor(g);float best=0.;
    for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 c=i0+vec2(x,y),m=mod(c,n);vec3 r=h23(m+float(k)*31.);vec2 d=g-c-r.xy;float a=(r.z-.5)*2.4+1.2*float(k);d=mat2(cos(a),sin(a),-sin(a),cos(a))*d;float w=smoothstep(1.1,.2,length(d*vec2(.55,1.5)));best=max(best,w*(r.z*.6+.4)*(d.y*.9+.6));}
    h+=best*(.55-.14*float(k));}
  return h;}
float H(vec2 p){return strokes(p)*.9+(per(p*24.,24.)-.5)*.22+(per(p*64.,64.)-.5)*.10+(per(p*190.,190.)-.5)*.045;}
void main(){float e=1./512.,h=H(vUv);vec2 g=vec2(H(vUv+vec2(e,0))-h,H(vUv+vec2(0,e))-h)/e;o=vec4(clamp(g*.016+.5,0.,1.),h*.55,per(vUv*8.,8.)*.6+per(vUv*31.,31.)*.4);}`;

  // one palm frond: a bent rib and its leaflets
  const FROND_FS = NOISE + `
in vec2 vUv;out vec4 o;
float seg(vec2 p,vec2 a,vec2 b,float w0,float w1,float w2){vec2 d=b-a,q=p-a;float t=clamp(dot(q,d)/dot(d,d),0.,1.);float w=t<.35?mix(w0,w1,t/.35):mix(w1,w2,(t-.35)/.65);return length(q-d*t)-w;}
vec2 rib(float s){return vec2(.04+.90*s,.50+.16*sin(s*2.1)-.30*s*s);}
void main(){float d=9.;vec2 p=vUv;
  for(int i=0;i<24;i++){float s=float(i)/24.;d=min(d,seg(p,rib(s),rib(s+1./24.),.0055*(1.-s*.7),.0055*(1.-s*.7),.005*(1.-s*.7)));}
  for(int i=0;i<46;i++){float s=.10+.89*float(i)/45.;vec2 a=rib(s),t=normalize(rib(s+.01)-a),n=vec2(-t.y,t.x);float L=.30*pow(sin(3.0*pow(s,.72)+.12),.8)*(.9+.2*h11(float(i)));
    for(int k=0;k<2;k++){float g=k==0?1.:-1.,an=mix(1.02,.32,s)+(h11(float(i)*2.+float(k))-.5)*.16;vec2 b=a+(t*cos(an)+n*g*sin(an))*L+vec2(0.,-.035*L/.3);d=min(d,seg(p,a,b,.0025,.0085,.0006));}}
  o=vec4(1.-smoothstep(-.0015,.0015,d));}`;

  // its shadow at three distances from the wall, already as soft as the sun makes it
  const SOFT_FS = `in vec2 vUv;out vec4 o;uniform sampler2D uLeaf;
float soft(float s){float a=0.,w=0.;for(int y=-3;y<4;y++)for(int x=-3;x<4;x++){vec2 d=vec2(x,y)*.75;float g=exp(-.5*dot(d,d));a+=g*textureLod(uLeaf,vUv+d*s,1.5).r;w+=g;}return a/w;}
void main(){o=vec4(soft(.0078),soft(.0120),soft(.0096),1.);}`;

  /* ------------------------------------------------- light and walls, shared */
  const ROOM = (INK.ROOM = NOISE + `
uniform vec3 uSun,uSunC,uSkyC;uniform vec4 uPane,uWin,uMap;uniform float uOpen,uX0,uY0,uTime,uAmb,uDisp,uDim;uniform vec2 uAim;uniform sampler2D uCau,uLeaf,uPlas;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float frond(vec2 q,vec2 o,float a,float s,vec3 m){vec2 u=rot(-a)*(q-o)/s;u.y+=.5;return any(lessThan(min(u,1.-u),vec2(0.)))?0.:dot(textureLod(uLeaf,u,0.).rgb,m);}
float window(vec2 q){ // an arcade: tall arches, softened by the size of the sun, with palms moving in front of them
  vec2 p=q-uWin.xy;float side=p.x<-uWin.z*1.28?-1.:1.;if(side<0.){p.x+=uWin.z*2.56;}
  float r=uWin.z,top=uWin.w-r,d=p.y>top?length(vec2(p.x,p.y-top))-r:abs(p.x)-r;
  d=max(d,abs(p.x)-r*uOpen);float s=1.-smoothstep(-.026,.032,d);if(s<.002)return 0.;
  float w=uTime*.55,g=sin(w)+.5*sin(w*1.7+1.);p.x*=side;
  s*=1.-.90*frond(p,vec2(r*1.12,uWin.w*1.02),3.62+.030*g,1.55,vec3(1,0,0));
  s*=1.-.86*frond(p,vec2(r*1.25,uWin.w*.62),3.20+.040*sin(w*1.2+2.),1.25,vec3(0,1,0));
  s*=1.-.90*frond(p,vec2(-r*1.10,uWin.w*1.10),-.52+.035*sin(w*.9+4.),1.35,vec3(0,0,1));
  return s;}
// all the light that travels along the beam q
vec3 beam(vec2 q){
  float w=window(q);vec2 u=rot(-uMap.w)*(q-uAim)/uMap.x;
  if(uMap.y<.001||max(abs(u.x),abs(u.y))>.5)return vec3(w*uDim);
  u+=.5;vec4 c=texture(uCau,u);vec2 d=c.yz/max(c.x,.03)*uDisp;d*=min(1.,.035/max(length(d),1e-5));d/=uMap.x;
  float r=texture(uCau,u+d).x,s=texture(uCau,u+d*.5).x,g=texture(uCau,u-d*.5).x,v=texture(uCau,u-d).x;
  vec3 k=vec3(.50*r+.35*s+.15*c.x,.30*s+.45*c.x+.25*g,.15*c.x+.40*g+.45*v);
  return w*uDim*max(1.-c.a*uMap.y,0.)+k*uMap.y*mix(w*uDim,1.,uMap.z);}
vec3 lin(vec3 c){return c*c*(c*.305306011+.682171111)+c*.012522878;}
vec3 room(vec3 ro,vec3 rd){
  float t=1e9;int w=-1;float a=-ro.z/rd.z;if(rd.z<0.&&a>0.){t=a;w=0;}
  a=(uX0-ro.x)/rd.x;if(rd.x<0.&&a>0.&&a<t){t=a;w=1;}
  a=(uY0-ro.y)/rd.y;if(rd.y<0.&&a>0.&&a<t){t=a;w=2;}
  if(w<0)return uSkyC*.35*uAmb;
  vec3 p=ro+rd*t,n,alb;vec2 uv;
  if(w==0){n=vec3(0,0,1);uv=p.xy;alb=lin(vec3(.925,.915,.895));}
  else if(w==1){n=vec3(1,0,0);uv=p.zy;alb=lin(vec3(.960,.470,.400));}
  else {n=vec3(0,1,0);uv=p.xz;alb=lin(vec3(.86,.76,.68));}
  vec4 pl=texture(uPlas,uv*.42);vec2 g=(pl.rg-.5)*(w==2?.10:.26);
  vec3 N=normalize(w==0?vec3(-g,1.):w==1?vec3(1.,-g.y,-g.x):vec3(-g.x,1.,-g.y));
  alb*=.93+.10*pl.b+.05*(pl.a-.5);
  vec2 q=p.xy-uSun.xy/uSun.z*p.z;
  float nl=max(dot(N,uSun),0.);
  vec3 L=uSunC*beam(q)*nl;
  // the shade is not grey: sky from the window side, and colour carried over from the other walls
  float dx=p.x-uX0,dy=p.y-uY0,dz=p.z;
  float ao=1.;if(w!=1)ao*=1.-.42*exp(-dx*2.6);if(w!=2)ao*=1.-.40*exp(-dy*2.4);if(w!=0)ao*=1.-.42*exp(-dz*2.6);
  vec3 amb=uSkyC*(.72+.38*dot(N,normalize(vec3(.45,.55,.70))))*ao;
  if(w==0)amb+=lin(vec3(.955,.42,.34))*uSunC*.13*uOpen*exp(-dx*1.0);
  if(w!=2)amb+=vec3(.24,.17,.12)*uSunC*.24*uOpen*exp(-max(dy,0.)*.8);
  if(w!=0)amb+=uSunC*vec3(.105,.098,.088)*uOpen*ao;           // the lit wall lights the room
  amb+=uSunC*vec3(.052,.048,.042)*uOpen;
  return alb*(L+amb*uAmb);}
`);

  const FULL_VS = `uniform mat4 uIVP;uniform vec3 uEye;out vec3 vR;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vec4 f=uIVP*vec4(p,1.,1.);vR=f.xyz/f.w-uEye;gl_Position=vec4(p,0.,1.);}`;
  const WALL_FS = ROOM + `in vec3 vR;out vec4 o;uniform vec3 uEye;void main(){o=vec4(min(room(uEye,normalize(vR)),vec3(60.)),1.);}`;

  /* --------------------------------------------------------------- the pane */
  const PANE_VS = `
uniform mat4 uVP;uniform vec3 uAt;uniform float uAng,uThick;out vec3 vP;flat out int vF;out vec3 vL;
const vec3 C[8]=vec3[8](vec3(-.5,-.5,0),vec3(.5,-.5,0),vec3(-.5,.5,0),vec3(.5,.5,0),vec3(-.5,-.5,1),vec3(.5,-.5,1),vec3(-.5,.5,1),vec3(.5,.5,1));
const int I[30]=int[30](4,5,6,5,7,6, 1,3,5,3,7,5, 2,0,6,0,4,6, 3,2,7,2,6,7, 0,1,4,1,5,4);
void main(){int f=gl_VertexID/6;vF=f;vec3 l=C[I[gl_VertexID]];vL=l;l.z=(l.z-1.)*uThick;float c=cos(uAng),s=sin(uAng);vP=uAt+vec3(l.x*c-l.y*s,l.x*s+l.y*c,l.z);gl_Position=uVP*vec4(vP,1.);}`;
  const PANE_FS = ROOM + `
in vec3 vP,vL;flat in int vF;out vec4 o;uniform vec3 uEye,uAt;uniform float uAng,uThick,uF,uFace,uAlpha;uniform sampler2D uFlat;
vec3 env(vec3 r){ // what stands behind the viewer: a bright window and a dim room
  float d=dot(r,uSun);vec3 u=normalize(cross(vec3(0,1,0),uSun)),v=cross(uSun,u);vec2 w=vec2(dot(r,u),dot(r,v))/max(d,.05);
  float win=d>0.?smoothstep(.02,-.02,max(abs(w.x)-.20,abs(w.y+.02)-.34))*(.25+.75*step(.012,abs(w.x)))*uOpen:0.;
  return uSkyC*(.30+.35*max(r.y,0.))*uAmb+uSunC*win*2.2;}
void main(){
  vec3 rd=normalize(vP-uEye);mat2 R=rot(uAng),Ri=rot(-uAng);
  vec3 N=vF==0?vec3(0,0,1):vF==1?vec3(R*vec2(1,0),0.):vF==2?vec3(R*vec2(-1,0),0.):vF==3?vec3(R*vec2(0,1),0.):vec3(R*vec2(0,-1),0.);
  if(dot(N,rd)>0.)discard;
  vec3 c;float a=1.;
  if(vF==0){
    vec2 uv=vL.xy+.5;vec2 m=R*texture(uFlat,uv).rg,defl=m/uF,sl=defl/.49;
    vec3 Ns=normalize(vec3(sl*uFace,1.));float ct=-dot(rd,Ns),F=.040+.96*pow(1.-max(ct,0.),5.);
    vec3 T=refract(rd,normalize(vec3(sl*.5,1.)),1./1.49);vec2 lat=Ri*(T.xy/-T.z)*uThick;vec2 ex=vL.xy+lat;           // where the view leaves the slab
    vec3 bo=vP+T*(uThick/-T.z);vec3 d=normalize(vec3(rd.xy/-rd.z+defl,-1.));
    c=room(bo,d)*vec3(.955,.985,.975);
    float side=max(abs(ex.x),abs(ex.y))-.5;if(side>0.)c=mix(c,vec3(.30,.62,.56)*(uSkyC*.8*uAmb+uSunC*.30*uOpen)*(1.1-side*6.),.85);
    c=c*(1.-F)+env(reflect(rd,Ns))*F*1.15;
    float e=.5-max(abs(vL.x),abs(vL.y));c+=(uSkyC*.5*uAmb+uSunC*.35*uOpen)*exp(-e*230.);
  }else{ // the edge gathers light from the whole slab
    float g=vL.z;c=vec3(.34,.70,.64)*(uSkyC*.75*uAmb+uSunC*.42*uOpen)*(.55+.55*g)+uSunC*.5*uOpen*exp(-abs(g-.96)*40.);
    c=mix(c,room(vP,refract(rd,N,1./1.49)),.25);
  }
  o=vec4(min(c,vec3(60.))*uAlpha,uAlpha);
}`;

  /* The pane hangs on two threads; one small quad for each, a pixel or so wide. */
  const WIRE_VS = `uniform mat4 uVP;uniform vec3 uAt;uniform float uAng,uTop,uW;uniform vec2 uRes;out float vE;
void main(){float k=gl_InstanceID==0?-.40:.40,c=cos(uAng),s=sin(uAng);vec3 A=uAt+vec3(k*c-.5*s,k*s+.5*c,-.012),B=vec3(uAt.x+k,uTop,uAt.z-.012);
  vec4 a=uVP*vec4(A,1.),b=uVP*vec4(B,1.);vec2 d=normalize((b.xy/b.w-a.xy/a.w)*uRes),n=vec2(-d.y,d.x)/uRes;vec4 p=(gl_VertexID&2)==0?a:b;float e=(gl_VertexID&1)==0?-1.:1.;vE=e;p.xy+=n*e*(uW+1.)*p.w;gl_Position=p;}`;
  const WIRE_FS = `in float vE;out vec4 o;uniform vec3 uCol;uniform float uW,uAlpha;void main(){float a=min(1.,(uW+1.)*(1.-abs(vE)))*uAlpha;o=vec4(uCol*a,a);}`;

  /* ------------------------------------------------------- threads of light */
  const RAYS_VS = NOISE + `
uniform sampler2D uFlat;uniform mat4 uVP;uniform vec3 uAt,uSun;uniform vec4 uPane;uniform vec2 uRes;uniform float uAng,uT,uW,uCut;uniform int uNt;out float vE;out float vS;flat out float vK;flat out float vG;
void main(){
  int id=gl_InstanceID;vec2 g=vec2(float(id%uNt),float(id/uNt));vec3 h=h23(g+3.);vec2 x=(g+.15+.7*h.xy)/float(uNt),m=textureLod(uFlat,x,0.).rg;
  float c=cos(uAng),s=sin(uAng);vec2 u=x-.5,v=u+m*uT;
  vec3 A=vec3(uAt.xy+vec2(u.x*c-u.y*s,u.x*s+u.y*c),uAt.z-.02),B=vec3(uPane.xy+vec2(v.x*c-v.y*s,v.x*s+v.y*c),0.);
  vec4 a=uVP*vec4(A,1.),b=uVP*vec4(B,1.);
  float k=float(gl_VertexID>>1)/8.;vec4 p=mix(a,b,k);vec2 d=normalize((b.xy/b.w-a.xy/a.w)*uRes+1e-5),n=vec2(-d.y,d.x)/uRes;
  float e=(gl_VertexID&1)==0?-1.:1.;vE=e;vS=k;vK=.35+1.3*h.z*h.z;vG=h.x*91.;p.xy+=n*e*(uW+1.)*p.w;gl_Position=p;
}`;
  const RAYS_FS = NOISE + `
in float vE,vS;flat in float vK,vG;out vec4 o;uniform vec3 uCol;uniform float uW,uTime;
void main(){float a=min(1.,(uW+1.)*(1.-abs(vE)));float d=vn(vec2(vS*26.+uTime*.10,vG)),z=vn(vec2(vS*7.-uTime*.05,vG*.31));
  a*=vK*(.40+.75*z)*(.70+1.5*smoothstep(.80,.98,d))*smoothstep(0.,.05,vS)*mix(1.,.62,vS);o=vec4(uCol*a,1.);}`;

  const MOTE_VS = NOISE + `
uniform sampler2D uFlat;uniform mat4 uVP;uniform vec3 uAt;uniform vec4 uPane;uniform vec2 uRes;uniform float uAng,uT,uTime,uPx;out vec2 vQ;flat out float vK;
void main(){
  float i=float(gl_InstanceID);vec3 h=h23(vec2(i,7.)),r=h23(vec2(i,29.));float s=fract(h.z+uTime*.006*(r.x-.3)),c=cos(uAng),n=sin(uAng);
  vec2 x=fract(h.xy+vec2(sin(uTime*.07+r.y*6.),cos(uTime*.05+r.z*6.))*.02),m=textureLod(uFlat,x,0.).rg,u=x-.5+m*uT*s;
  vec2 at=mix(uAt.xy,uPane.xy,s);vec3 p=vec3(at+vec2(u.x*c-u.y*n,u.x*n+u.y*c),uAt.z*(1.-s));
  vec4 q=uVP*vec4(p,1.);float z=uPx*(.0016+.0030*r.x*r.x)/q.w,tw=.35+.65*pow(.5+.5*sin(uTime*(.6+r.y)+r.z*40.),3.);vK=tw*min(1.,z*z/2.2)*smoothstep(0.,.05,s)*smoothstep(1.,.95,s);z=max(z,1.5);
  vec2 e=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:-1.,gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.:-1.);vQ=e;gl_Position=q+vec4(e*z*2./uRes*q.w,0.,0.);
}`;
  const MOTE_FS = `in vec2 vQ;flat in float vK;out vec4 o;uniform vec3 uCol;void main(){float d=dot(vQ,vQ);o=vec4(uCol*vK*exp(-d*3.2)*step(d,1.),1.);}`;

  /* The square of the pane itself, so that the wall knows where plain sunlight is missing. */
  const SHADE_VS = `uniform float uS;out vec2 vP;void main(){vec2 p=vec2(gl_VertexID==1||gl_VertexID==3?1.:-1.,gl_VertexID>1?1.:-1.);vP=p*uS*.5;gl_Position=vec4(p,0.,1.);}`;
  const SHADE_FS = `in vec2 vP;out vec4 o;uniform float uPx;void main(){float d=max(abs(vP.x),abs(vP.y))-.507;o=vec4(0.,0.,0.,1.-smoothstep(-uPx,uPx,d));}`;

  Object.assign(INK, { RAYS_FS, FULL_VS });
  INK.Room = class {
    constructor(q) {
      this.q = q; const P = INK.program;
      this.pr = { plaster: P('plaster', null, PLASTER_FS), frond: P('frond', null, FROND_FS), soft: P('soft', null, SOFT_FS), wall: P('wall', FULL_VS, WALL_FS), pane: P('pane', PANE_VS, PANE_FS), wire: P('wire', WIRE_VS, WIRE_FS), rays: P('rays', RAYS_VS, RAYS_FS), mote: P('mote', MOTE_VS, MOTE_FS), shade: P('shade', SHADE_VS, SHADE_FS) };
      INK.glassPrograms();
      this.sun = M.norm([0.42, 0.19, 0.90]); this.lean = [this.sun[0] / this.sun[2], this.sun[1] / this.sun[2]];
    }
    bake() {
      const gl = INK.gl, s = this.q.tier ? 1024 : 512, mk = (n, p, rep) => { const t = INK.target(n, n, 'rgba8', { repeat: rep, mip: true, aniso: true }); INK.pass(p, {}, t); t.mips(); return t; };
      this.plaster = mk(s, this.pr.plaster, true); const leaf = mk(512, this.pr.frond, false); this.frond = INK.target(512, 512, 'rgba8'); INK.pass(this.pr.soft, { uLeaf: leaf }, this.frond); leaf.free();
      const c = [1024, 1280, 1536][this.q.tier];
      this.cau = INK.target(c, c, 'rgba16f'); this.tmp = INK.target(c, c, 'rgba16f'); this.flat = INK.target(256, 256, 'rgba16f'); this.key = '';
      gl.bindTexture(gl.TEXTURE_2D, this.cau.tex);
    }
    /* the light behind the pane, drawn only when something about it has changed */
    light(glass, t, soft) {
      const key = [glass.id, glass.rev, glass.k.toFixed(4), t.toFixed(4), soft.toFixed(3)].join(); if (key === this.key) return; this.key = key;
      const c = this.cau, side = 1.04, n = this.q.tier > 1 ? 512 : 256; this.side = side;
      INK.draw(this.pr.shade, { uS: side, uPx: side / c.w }, { mode: 'TRIANGLE_STRIP', count: 4, target: c, clear: [0, 0, 0, 0] });
      const gl = INK.gl; gl.colorMask(true, true, true, false); glass.light(c, t, side, { n, keep: true }); gl.colorMask(true, true, true, true);
      INK.blur(c, this.tmp, Math.max(0.7, soft * c.w / side));
      const fk = glass.id + ':' + glass.rev + ':' + glass.k; if (this.flatRev !== fk) { this.flatRev = fk; glass.flat(this.flat); }
    }
    /* s: everything about this moment. at: centre of the light on the wall, d: distance, focus, ang, win, open, amb, sunC, rays, motes, pane (0..1), bare: only its light is seen, clear: how little the palms may shade the picture */
    uniforms(cam, s) {
      const f = s.fly;
      const d = s.d, at = [s.at[0] + this.lean[0] * d, s.at[1] + this.lean[1] * d, d];
      return { uEye: cam.pos, uIVP: cam.ivp, uVP: cam.vp, uSun: this.sun, uSunC: s.sunC, uSkyC: s.skyC, uPane: [s.at[0], s.at[1], d, s.ang], uWin: s.win, uAim: f ? f.aim : s.at, uMap: f ? [f.side, 1, f.free, 0] : [this.side, s.pane, s.clear || 0, s.ang], uOpen: s.open, uX0: s.x0, uY0: s.y0, uTime: s.time % 2000, uAmb: s.amb, uDisp: s.disp == null ? 0.05 : s.disp, uDim: s.dim == null ? 1 : s.dim,
        uCau: f ? f.map : this.cau, uLeaf: this.frond, uPlas: this.plaster, uAt: at, uAng: s.ang, uThick: 0.034, uF: s.focus, uFace: 1, uFlat: this.flat, uRes: [cam.w, cam.h], uT: d / s.focus, uAlpha: 1 };
    }
    render(cam, glass, s, post, dst) {
      this.light(glass, s.d / s.focus, (s.soft == null ? 0.0016 : s.soft) * Math.max(0.35, s.d / s.focus));
      const u = this.uniforms(cam, s), P = this.pr, ms = post.ms, f = s.fly;
      if (f) { f.prepare(u, glass, s, this); u.uAim = f.aim; u.uMap = [f.side, 1, f.free, 0]; }
      INK.pass(P.wall, u, ms);
      const wires = f ? f.wires : s.bare ? 0 : s.pane;
      if (wires > 0) INK.draw(P.wire, Object.assign({}, u, { uTop: u.uAt[1] + 4, uCol: [0.10, 0.10, 0.11], uW: Math.max(0.35, cam.h / 1400), uAlpha: 0.75 * wires }), { mode: 'TRIANGLE_STRIP', count: 4, instances: 2, target: ms, blend: 'over' });
      if (f) f.draw(u, ms);
      else if (s.pane > 0 && !s.bare) INK.draw(P.pane, Object.assign({}, u, { uAlpha: s.pane }), { count: 30, target: ms, blend: 'over' });
      ms.resolve(dst);
      if (s.rays > 0) { const n = Math.round([72, 100, 150][this.q.tier] * this.q.thin), k = s.rays * (cam.h / 900) * Math.pow(100 / n, 2) * 0.055, o = { uNt: n, uW: Math.max(0.2, cam.h / 2600), uCol: M.mul(s.sunC, k) }; INK.draw(f ? f.pr.rays : P.rays, Object.assign({}, u, o, f ? f.u : null), { mode: 'TRIANGLE_STRIP', count: 18, instances: n * n, target: dst, blend: 'add' }); }
      if (s.motes > 0) INK.draw(P.mote, Object.assign({}, u, { uPx: cam.pxS, uCol: M.mul(s.sunC, 1.5 * s.motes) }), { count: 6, instances: [160, 260, 420][this.q.tier], target: dst, blend: 'add' });
    }
  };
})();
