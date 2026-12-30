/* Inkisar: rain with the sun behind us. The bow is not a thing in the sky: it is an angle, measured from the shadow of your own head.
   Far drops melt into the bow; near ones hang in front of it, each a small lens with the world upside down, each sending one colour. */
(function () {
  'use strict';
  const INK = window.INK, M = INK.M, NOISE = INK.NOISE;

  const WORLD = NOISE + INK.SPECTRUM + `
uniform vec3 uAnti;uniform float uBow,uTime,uWet,uDry;uniform vec2 uHouse;
vec3 lin(vec3 c){return c*c*(c*.305306011+.682171111)+c*.012522878;}
// light sent back by falling drops, by angle from the point opposite the sun, in degrees
vec3 bow(float g){
  float x=(g-40.35)/2.05;vec3 c=hue(mix(1.,-1.,x))*smoothstep(-.42,.06,x)*smoothstep(1.32,.94,x);
  float d=40.6-g;c+=vec3(1.,.97,.93)*.34*smoothstep(-.4,2.6,d)*(.42+.58*exp(-max(d,0.)*.085));
  c+=step(0.,d)*exp(-max(d,0.)*.75)*vec3(.20,.12,.22)*(.5+.5*cos(max(d,0.)*vec3(4.6,5.2,5.9)-.6));
  float y=(g-50.6)/2.9;c+=hue(mix(-1.,1.,y))*smoothstep(-.34,.10,y)*smoothstep(1.32,.90,y)*.135;
  return c;}
float ridge(float a,float k){float s=0.,w=.5;for(int i=0;i<4;i++){s+=w*(1.-abs(2.*vn(vec2(a,k))-1.));a=a*2.13+5.1;w*=.46;}return s;}
float seg(vec2 p,vec2 a,vec2 b){vec2 d=b-a;return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));}
float palm(vec2 q,float h,float lean,float px){ // one tree, root at 0, h tall
  q.x-=lean*q.y*q.y/h;if(abs(q.x)>1.5||q.y>h+1.1||q.y<-.1)return 0.;
  float d=max(abs(q.x)-mix(.10,.055,q.y/h),abs(q.y-h*.5)-h*.5);vec2 c=q-vec2(0.,h);
  for(int i=0;i<9;i++){float a=-.55+3.1416*1.35*float(i)/8.;vec2 t=vec2(cos(a-.02),sin(a))*vec2(1.08,.72);float x=c.x/t.x;if(abs(t.x)<.05)continue;x=clamp(x,0.,1.);float y=t.y*x-.62*x*x*abs(t.x);d=min(d,abs(c.y-y)*.8+max(0.,abs(c.x-t.x*x))-.085*(1.-x*.72));}
  return smoothstep(px,-px,d);}
vec3 sky(vec3 r){
  float e=max(r.y,0.),az=atan(r.x,-r.z);vec2 p=r.xz/(e+.22);
  float w=fbm(p*.55+vec2(uTime*.010,0.)),f=fbm(p*vec2(.9,1.25)+w*1.6+vec2(uTime*.016,4.)),k=fbm(p*2.6+w*2.+vec2(uTime*.02,9.));
  float v=f*.72+k*.28;
  vec3 dark=lin(vec3(.105,.150,.185)),mid=lin(vec3(.265,.345,.375)),pale=lin(vec3(.64,.68,.64));
  vec3 c=mix(dark,mid,smoothstep(.30,.66,v));c=mix(c,pale,smoothstep(.60,.82,v)*.50*smoothstep(.10,.5,e));
  c=mix(c,lin(vec3(.70,.70,.60)),.86*exp(-e*8.5));                                       // brighter under the edge of the cloud
  float shaft=fbm(vec2(az*7.+e*2.4,e*.9-uTime*.02));c*=1.-.34*smoothstep(.42,.72,shaft)*smoothstep(.55,.02,e);  // rain, far away
  return c;}
vec3 world(vec3 r,vec3 eye){
  float s=1.,ref=0.;vec3 d=r;vec2 rip=vec2(0.);float dist=0.;
  float az=atan(r.x,-r.z),el=atan(r.y,length(r.xz));
  if(r.y<0.){
    dist=eye.y/max(-r.y,.004);vec2 g=eye.xz+r.xz*dist;float far=exp(-dist*.055);
    vec2 q=g*vec2(1.4,2.6)+vec2(uTime*.25,uTime*.1);rip=vec2(vn(q+vec2(.3,0.))-vn(q-vec2(.3,0.)),vn(q+vec2(0.,.3))-vn(q-vec2(0.,.3)))*.030;
    q=g*6.-vec2(uTime*.7,0.);rip+=vec2(vn(q+vec2(.3,0.))-vn(q-vec2(.3,0.)),vn(q+vec2(0.,.3))-vn(q-vec2(0.,.3)))*.010;
    for(int k=0;k<3;k++){ // every drop that arrives draws a circle
      float sc=2.2+float(k)*1.9;vec2 u=g*sc+float(k)*7.3,i=floor(u),f=u-i;vec3 h=h23(i+float(k)*13.);float t=fract(uTime*.62+h.z),a=length(f-.5-(h.xy-.5)*.4),w=a-t*.42;
      rip+=(f-.5)/max(a,.02)*sin(w*62.)*exp(-w*w*420.)*(1.-t)*(1.-t)*.30*uWet*smoothstep(.5,.40,a);
    }
    rip*=far;d=normalize(vec3(r.x+rip.x,-r.y+rip.y*.5+.004,r.z+rip.y));ref=1.;az=atan(d.x,-d.z);el=atan(d.y,length(d.xz));
  }
  vec3 c=sky(d);
  float g=degrees(acos(clamp(dot(r,uAnti),-1.,1.)));if(ref>0.)g=degrees(acos(clamp(dot(normalize(vec3(d.x,d.y,d.z)),uAnti),-1.,1.)));
  float veil=(.50+.75*fbm(vec2(az*3.,el*4.-uTime*.03)+2.))*smoothstep(-.02,.05,el);
  c*=1.-.24*uBow*smoothstep(42.3,43.4,g)*smoothstep(50.6,49.2,g);
  c+=bow(g)*.165*veil*uBow*uDry;
  // land: ranges behind ranges, and on the shore one small house with its palms, lit by the sun behind us
  float px=fwidth(el)*.7+1e-4;
  for(int k=0;k<3;k++){float f=float(k),h=(.012+.050*pow(ridge(az*(1.3+f*1.1)+f*7.7,f+2.),2.)*(1.25-f*.42))*(f>1.5?.42:1.);float m=smoothstep(px,-px,el-h);if(m<=0.)continue;
    float s=fbm(vec2(az*(70.+f*60.),el*(420.+f*260.)-az*31.)),z=fbm(vec2(az*9.+f*4.,el*60.)),t=sat((h-el)/h);vec3 l=mix(lin(vec3(.74,.69,.43)),lin(vec3(.35,.42,.27)),smoothstep(.28,.72,s*.6+z*.5+.12*t));l=mix(l,lin(vec3(.58,.63,.61)),.78-f*.30)*(.66+.50*s);c=mix(c,l,m);}
  vec2 q=(vec2(az,el)-uHouse)/.0150;float w=px/.0150;
  if(abs(q.x)<9.&&q.y<5.){
    #define BOX(x0,x1,y1) (smoothstep(-w,w,q.x-(x0))*smoothstep(-w,w,(x1)-q.x)*smoothstep(-w,w,(y1)-q.y)*step(-1.2,q.y))
    vec3 leaf=lin(vec3(.30,.36,.17))*(.7+.7*vn(q*9.));c=mix(c,leaf,palm(q-vec2(-5.2,-.7),3.0,.10,w)+palm(q-vec2(2.7,-.7),3.6,-.08,w)*(1.-0.)+palm(q-vec2(4.1,-.7),2.3,.16,w));
    c=mix(c,lin(vec3(.95,.92,.85))*(.90+.10*vn(q*5.)),BOX(-1.7,1.5,1.95));c=mix(c,lin(vec3(.93,.40,.31))*.86,BOX(-3.5,-1.7,1.95));
    vec2 a=q-vec2(-.10,.45);float ar=a.y>.35?length(a-vec2(0.,.35))-.40:max(abs(a.x)-.40,-a.y-1.0);c=mix(c,lin(vec3(.13,.17,.21)),smoothstep(w,-w,ar));
  }
  if(ref>0.){float F=.030+.97*pow(1.-clamp(-r.y,0.,1.),5.);F=mix(F,1.,.30);vec3 bed=lin(vec3(.085,.130,.135))*(.8+.5*fbm((eye.xz+r.xz*dist)*.9));c=mix(bed,c*.92,sat(F*1.25));}
  return c;}
`;

  const VIEW_VS = `uniform mat4 uIVP;uniform vec3 uEye;out vec3 vR;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vec4 f=uIVP*vec4(p,1.,1.);vR=f.xyz/f.w-uEye;gl_Position=vec4(p,0.,1.);}`;
  const VIEW_FS = WORLD + `in vec3 vR;out vec4 o;uniform vec3 uEye;void main(){o=vec4(world(normalize(vR),uEye),1.);}`;
  /* the same world on one small round map, for the drops to look at */
  const PANO_FS = WORLD + `in vec2 vUv;out vec4 o;uniform vec3 uEye;void main(){vec2 p=(vUv*2.-1.)*1.25;float r=dot(p,p);o=vec4(world(normalize(vec3(2.*p,r-1.)),uEye),1.);}`;

  const DROP_VS = NOISE + `
uniform mat4 uVP;uniform vec3 uEye,uRt,uUp,uFw;uniform vec2 uHalf,uRes;uniform float uFall,uSpeed,uPx,uSize;uniform int uBig;out vec2 vQ;flat out vec3 vDir;flat out vec4 vK;
void main(){
  int i=gl_InstanceID;vec3 h=h23(vec2(float(i),3.)),g=h23(vec2(float(i),17.));bool hero=i<uBig;
  float z=hero?mix(.42,1.25,h.x):mix(1.1,15.,pow(h.x,1.35)),r=(hero?mix(.013,.026,g.x*g.x):mix(.0050,.0100,g.x))*uSize;
  float H=uHalf.y*z*1.25,y=fract(h.z-uFall*(.85+.3*g.y)/(2.*H))*2.-1.;                         // the visible column at that distance, wrapped
  float len=uSpeed*(.85+.3*g.y);vec3 v=normalize(vec3(.05,-1.,0.));
  vec3 c=uEye+uFw*z+uRt*((h.y*2.-1.)*uHalf.x*z*1.1)+vec3(0.,y*H+uFw.y*0.,0.)+uUp*0.;
  vec4 p=uVP*vec4(c,1.);float s=uPx/p.w,rp=r*s,lp=len*s*.5;vec4 b=uVP*vec4(c+v*.01,1.);vec2 d=normalize((b.xy/b.w-p.xy/p.w)*uRes+1e-6),n=vec2(-d.y,d.x);
  float show=min(1.,rp/.9),R=max(rp,.9)+1.;
  vec2 e=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:-1.,gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.:-1.);
  vQ=vec2(e.x*R,e.y*(R+lp));vK=vec4(max(rp,.9),lp,show*(hero?1.:mix(1.,.35,smoothstep(2.,15.,z))),g.z);vDir=normalize(c-uEye);
  gl_Position=c.y<.0?vec4(3.,3.,0.,1.):p+vec4((n*vQ.x+d*vQ.y)*2./uRes*p.w,0.,0.);
}`;
  const DROP_FS = NOISE + INK.SPECTRUM + `
in vec2 vQ;flat in vec3 vDir;flat in vec4 vK;out vec4 o;uniform float uStill;uniform vec2 uRes;uniform sampler2D uPano;uniform vec3 uAnti,uUp,uRt;uniform float uBow;
vec3 bow1(float g){float x=(g-40.0)/2.7;return hue(mix(1.,-1.,x))*smoothstep(-.28,.06,x)*smoothstep(1.28,.94,x);}
vec3 look(vec3 d){float k=1.-min(d.z,.6);vec2 p=d.xy/k;return textureLod(uPano,p/2.5+.5,0.).rgb;}
vec3 through(vec2 q,vec3 f,vec3 rt,vec3 up){ // the world as it is seen through this point of the drop
  float b=clamp(length(q),1e-4,.995),dv=2.*(asin(b)-asin(b/1.333));vec2 u=q/b;return look(normalize(f*cos(dv)-(rt*u.x-up*u.y)*sin(dv)));} // quad runs along the fall, so y points down
void main(){
  float R=vK.x,l=vK.y/R,ax=vQ.x/R,Y=vQ.y/R,y=max(abs(Y)-l,0.),r=length(vec2(ax,y)),a=smoothstep(R+.7,R-.7,r*R);if(a<.004)discard;
  float st=l/(l+1.),size=R*860./uRes.y,big=max(smoothstep(3.,8.,size),smoothstep(1.2,2.6,size)*smoothstep(.84,.58,st)); // st: 0 a bead, 1 a streak
  vec2 q=vec2(ax,sign(Y)*y);float b=min(length(q),.995);
  // axes of the screen as seen from this drop
  vec3 f=vDir,rt=normalize(cross(f,vec3(0.,1.,0.))),up=cross(rt,f),out_=rt*q.x-up*q.y;
  vec3 c=through(q,f,rt,up)*(1.-.75*pow(b,7.));float F=.02+.98*pow(1.-sqrt(1.-b*b),5.);c=mix(c,look(reflect(f,normalize(out_-f*sqrt(1.-b*b))))*1.2,F*.8);
  vec2 w=vec2(dot(uAnti,rt),-dot(uAnti,up));w/=max(length(w),1e-4);float g=degrees(acos(clamp(dot(f,uAnti),-1.,1.)));
  vec3 one=bow1(g)*uBow,sun=vec3(1.,.95,.86);float k=mix(16.,3.,smoothstep(7.,1.5,R)),sp=exp(-dot(q-w*.80,q-w*.80)*k);
  c+=one*mix(1.,2.6,uStill)*(sp*3.2+mix(.25,2.2,smoothstep(3.2,1.2,R)));
  float hi=exp(-dot(q-vec2(.10,-.42),q-vec2(.10,-.42))*60.);c+=sun*hi*1.6*smoothstep(3.,8.,R);
  if(l>.004){
    // small and falling: a line of its one colour
    float ln=1.-abs(Y)/(l+1.);vec3 cs=look(f)*1.5+vec3(.05)+one*.95;float as=.52*exp(-ax*ax*5.5)*smoothstep(0.,.45,ln);
    if(big>0.){ // near and falling: what a shutter gathers while the bead goes by, faint glass with the two glints drawn out into threads
      float h=sqrt(max(1.-ax*ax,0.)),cover=clamp(min(Y+h,l)-max(Y-h,-l),0.,2.*l)/(2.*l);
      vec3 glass=(through(vec2(ax,-.62*h),f,rt,up)+through(vec2(ax,0.),f,rt,up)+through(vec2(ax,.62*h),f,rt,up))/3.*(1.-.55*pow(abs(ax),4.));
      vec2 t0=vec2(.10,-.42),t1=w*.80;float e=.30+.35*l;
      vec3 threads=sun*exp(-(ax-t0.x)*(ax-t0.x)*90.)*smoothstep(l+e,l-e,abs(Y-t0.y))*.30+one*(exp(-(ax-t1.x)*(ax-t1.x)*22.)*1.5+.10)*smoothstep(l+e,l-e,abs(Y-t1.y));
      float ab=cover*mix(.97,.30,smoothstep(.0,.55,st));cs=mix(cs,glass+threads/max(l,.6)/max(ab/max(cover,1e-3),.05)*.55,big);as=mix(as,ab,big);
    }
    float m=mix(st,smoothstep(0.,.32,st),big);c=mix(c,cs,m);a=mix(a*.97,min(a,as),m);
  }else a*=.97;
  a*=vK.z;o=vec4(c*a,a);
}`;

  INK.Rain = class {
    constructor(q) {
      this.q = q; const P = INK.program;
      this.pr = { view: P('rainview', VIEW_VS, VIEW_FS), pano: P('pano', null, PANO_FS), drop: P('drop', DROP_VS, DROP_FS) };
      this.time = 0; this.fall = 0; this.rate = 1; this.az = 0; this.el = -15;
    }
    bake() { const n = this.q.tier ? 384 : 256; this.pano = INK.target(n, n, 'rgba16f'); }
    /* stop: 0 rain, 1 held still; az, el: where the shadow of your head falls, degrees */
    step(dt, stop, az, el) {
      this.rate += ((stop ? 0 : 1) - this.rate) * M.damp(stop ? 5.5 : 2.6, dt); if (this.rate < 0.0015) this.rate = 0;
      this.time += dt * this.rate; this.fall += dt * this.rate * 5.2; if (this.fall > 5000) this.fall -= 5000;
      const k = M.damp(3.2, dt); this.az += (az - this.az) * k; this.el += (el - this.el) * k;
    }
    render(cam, s, dst) {
      const P = this.pr, t = Math.tan((cam.fov * Math.PI) / 360), asp = cam.w / cam.h, fw = cam.fw, rt = M.norm(M.cross(fw, [0, 1, 0])), up = M.cross(rt, fw);
      const u = { uIVP: cam.ivp, uVP: cam.vp, uEye: cam.pos, uAnti: M.dir(this.az, this.el), uBow: s.bow, uTime: this.time % 3000, uWet: s.wet == null ? 1 : s.wet, uDry: M.mix(0.42, 1, this.rate), uStill: 1 - this.rate, uHouse: s.house || [0.16, 0.012], uRt: rt, uUp: up, uFw: fw, uHalf: [t * asp, t], uRes: [cam.w, cam.h], uFall: this.fall, uSpeed: 0.085 * this.rate, uPx: cam.pxS, uSize: s.size || 1, uPano: this.pano, uBig: s.big == null ? 26 : s.big };
      if (s.drops > 0) INK.pass(P.pano, u, this.pano);
      INK.pass(P.view, u, dst);
      if (s.drops > 0) INK.draw(P.drop, u, { count: 6, instances: Math.round([1800, 4200, 8000][this.q.tier] * s.drops), target: dst, blend: 'over' });
    }
  };
})();
