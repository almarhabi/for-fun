/* Inkisar: a tiled pool in the sun. The surface is real water: slow waves, and a wave equation under the finger.
   Sunlight is bent by that surface and lands on the floor, and one piece of the surface carries a shape that bends it into writing. */
(function () {
  'use strict';
  const INK = window.INK, M = INK.M, NOISE = INK.NOISE;

  /* ------------------------------------------------ the floor: star and cross */
  const TILE_FS = NOISE + `
in vec2 vUv;layout(location=0) out vec4 o;layout(location=1) out vec4 n;uniform float uK;
float star(vec2 p){p=abs(p);return min((p.x+p.y-.5)*.7071,max(p.x,p.y)-.353553);} // two squares, one turned; negative inside
float octa(vec2 p,float r){p=abs(p);return max(max(p.x,p.y)-r,(p.x+p.y)*.7071-r);}
vec3 lin(vec3 c){return c*c*(c*.305306011+.682171111)+c*.012522878;}
// height of the glaze and colour at a point; q in lattice cells
float relief(vec2 q,out vec3 col,out float wet){
  vec2 w=vec2(uK),i=floor(q+.5),p=q-i;float s=star(p);bool in_=s<0.;
  vec2 id=in_?mod(i,w):mod(floor(q),w)+vec2(91.,37.),c=in_?p:fract(q)-.5;
  vec3 r=h23(id*1.37+4.),r2=h23(id*2.11+19.);
  float g=abs(s),chip=(vn(q*46.)-.5)*.010+(vn(q*17.)-.5)*.008;
  vec3 sea=mix(lin(vec3(.17,.46,.49)),lin(vec3(.24,.58,.58)),r.x),deep=mix(lin(vec3(.12,.25,.38)),lin(vec3(.15,.34,.45)),r.x),bone=lin(vec3(.74,.84,.80)),saf=mix(lin(vec3(.80,.50,.14)),lin(vec3(.88,.62,.24)),r.x);
  col=in_?deep:sea;
  if(in_){ // each star is cut again: a ring of eight pieces around a smaller star
    float b=star(p*2.05)/2.05;
    g=min(g,abs(b));
    vec2 far=abs(mod(id+4.,w)-4.);bool odd_=max(far.x,far.y)>3.5;               // bright stars stay clear of the writing
    if(b<0.)col=odd_&&r.y<.13?saf:odd_&&r.y<.24?bone:mix(sea,deep,.35);
    else {float seam=min(abs(p.x),abs(p.y));vec2 e=abs(vec2(p.x+p.y,p.x-p.y))*.7071;seam=min(seam,min(e.x,e.y));g=min(g,seam+.0020);}
  }else{ // the cross between four stars, four arms around a small square
    vec2 a=abs(c);g=min(g,abs((a.x+a.y-.1464)*.7071));
    if(a.x+a.y<.1464)col=mix(deep,mix(deep,sea,.6),step(.6,r.y));
  }
  float edge=smoothstep(.0045,.0105,g+chip*.45),fall=smoothstep(.004,.030,g+chip*.3);
  vec3 grout=lin(vec3(.36,.52,.52))*(.72+.35*vn(q*30.));
  vec2 tilt=(r2.xy-.5)*.030;                       // no two pieces lie quite level
  float bumps=(vn(q*7.+r.xy*9.)-.5)*.010+(vn(q*19.)-.5)*.0036;
  col*=.80+.34*r2.z+(vn(q*9.+r2.xy*7.)-.5)*.30;    // the glaze pools darker here and there
  col=mix(col,col*.72,smoothstep(.62,.80,vn(q*3.1+r.zx*5.))*.5);
  col=mix(grout,col,edge);wet=edge;
  return .030*fall+(dot(c,tilt)+bumps)*edge;
}
void main(){vec2 q=vUv*uK;vec3 c,z;float w,x,e=.004;float h=relief(q,c,w),a=relief(q+vec2(e,0),z,x),b=relief(q+vec2(0,e),z,x);
  o=vec4(sqrt(max(c,0.)),w);n=vec4(vec2(h-a,h-b)/e*.5+.5,h*8.,1.);}`;

  const WET = NOISE + `
uniform vec4 uKeep;uniform vec2 uSlabAt; // front, softness, slab, plaster
float outside(vec2 s){vec2 a=abs(s-uSlabAt)-.5;return length(max(a,0.))+min(max(a.x,a.y),0.);}
float wetAt(vec2 s){if(uKeep.x>8.)return 1.;float d=max(outside(s),-.12)+(fbm(s*3.2+7.)-.5)*.30+(vn(s*15.)-.5)*.030;return smoothstep(-uKeep.y,uKeep.y,uKeep.x-d);}
`;

  /* -------------------------------------------------------------- the water */
  const SIM_FS = `
in vec2 vUv;out vec4 o;uniform sampler2D uT;uniform vec2 uPx;uniform vec4 uR,uSeg;uniform vec3 uHit;uniform float uC,uDamp;
void main(){
  vec4 c=texture(uT,vUv);float l=texture(uT,vUv-vec2(uPx.x,0)).r+texture(uT,vUv+vec2(uPx.x,0)).r+texture(uT,vUv-vec2(0,uPx.y)).r+texture(uT,vUv+vec2(0,uPx.y)).r-4.*c.r;
  float v=(c.g+uC*l)*uDamp,h=c.r+v;
  vec2 p=mix(uR.xy,uR.zw,vUv);
  if(uHit.x!=0.){vec2 a=p-uSeg.xy,b=uSeg.zw-uSeg.xy;float t=clamp(dot(a,b)/max(dot(b,b),1e-7),0.,1.),d=length(a-b*t)/uHit.y;h+=uHit.x*exp(-d*d);}
  vec2 e=smoothstep(vec2(0.),vec2(.05),vUv)*smoothstep(vec2(0.),vec2(.05),1.-vUv);float k=mix(.90,1.,e.x*e.y);
  o=vec4(h*k*.9995,v*k,0.,1.);
}`;

  /* Slope of the whole surface: waves that never stop, waves that were made, and the skin of the water around each petal. */
  const GRAD_FS = NOISE + `
in vec2 vUv;out vec4 o;uniform sampler2D uT,uP;uniform vec2 uPx,uPp;uniform vec4 uR;uniform vec4 uW[18];uniform float uPh[18];uniform float uAmp,uSim,uCalm,uMen;
void main(){
  vec2 p=mix(uR.xy,uR.zw,vUv),g=vec2(0.);float h=0.;
  vec2 q=p+(vec2(vn(p*2.3+3.),vn(p*2.3+41.))-.5)*.22;     // the waves arrive from a real, uneven place
  for(int i=0;i<18;i++){float a=dot(uW[i].xy,q)+uPh[i],s=uW[i].w;g+=uW[i].xy*uW[i].z*cos(a)*s;h+=uW[i].z*sin(a)*s;}
  float quiet=mix(1.,.42,uCalm*(1.-smoothstep(.30,.62,length(p*vec2(1.,1.15)))));
  g*=uAmp*quiet;h*=uAmp*quiet;
  vec2 e=(uR.zw-uR.xy)*uPx*2.;
  float a=texture(uT,vUv-vec2(uPx.x,0)).r,b=texture(uT,vUv+vec2(uPx.x,0)).r,c=texture(uT,vUv-vec2(0,uPx.y)).r,d=texture(uT,vUv+vec2(0,uPx.y)).r;
  g+=vec2(b-a,d-c)/e*uSim;h+=texture(uT,vUv).r*uSim;
  vec2 f=(uR.zw-uR.xy)*uPp*2.;
  a=textureLod(uP,vUv-vec2(uPp.x,0),2.5).r;b=textureLod(uP,vUv+vec2(uPp.x,0),2.5).r;c=textureLod(uP,vUv-vec2(0,uPp.y),2.5).r;d=textureLod(uP,vUv+vec2(0,uPp.y),2.5).r;
  g-=vec2(b-a,d-c)*uMen;                                   // surface tension pulls the water into a small slope
  o=vec4(g,h,1.);
}`;

  /* Light on the floor. Each vertex is a ray: where it met the water, and where it lands. */
  const RAY_VS = WET + INK.MOVES + `
uniform vec2 uN,uShift;uniform vec4 uR;uniform float uT,uKap;uniform sampler2D uS;out vec2 vX,vD,vY;
void main(){
  vec2 y=mix(uR.xy,uR.zw,strip(uN)),x=y,p=y;
  float e=max(abs(y.x),abs(y.y));if(e<.5){vec2 m=moves(y+.5)*(1.-smoothstep(.40,.499,e));x=y+m;p=y+m*(1.-uT);} // at the rim the shape has melted into plain water
  vec2 s=(x-uShift-uR.xy)/(uR.zw-uR.xy),w=uKap*textureLod(uS,s,0.).rg*wetAt(x-uShift);p+=w; // light leans towards deeper water
  vX=x;vY=y;vD=p-x;gl_Position=vec4((p-uR.xy)/(uR.zw-uR.xy)*2.-1.,0.,1.);
}`;
  const RAY_FS = WET + INK.SHARP + `
in vec2 vX,vD,vY;out vec4 o;uniform vec2 uPx,uShift;uniform vec4 uR,uWall;uniform sampler2D uP;
void main(){
  float l=gather(vX,vY+.5,uPx);vec2 s=vX-uShift;
  l*=1.-smoothstep(-uWall.w,uWall.w,dot(s,uWall.xy)-uWall.z);
  l*=1.-.93*texture(uP,(s-uR.xy)/(uR.zw-uR.xy)).r*wetAt(s);
  o=vec4(l,l*vD,1.);
}`;

  /* ------------------------------------------------------------- the petals */
  const PETAL = NOISE + `
// a bract of bougainvillea; p in -1..1, tip at +x. returns distance-like value, negative inside
float bract(vec2 p){float u=p.x*.5+.5;float w=.60*pow(max(u,0.),.42)*pow(max(1.-u,0.),.62)*(1.+.25*(1.-u))*1.55;return max(abs(p.y)-w,abs(p.x)-1.);}
`;
  const PETAL_VS = WET + `
uniform float uDepth;uniform vec4 uA[24];uniform vec4 uB[24];uniform mat4 uVP;uniform vec4 uR;uniform float uFlat,uLift;out vec2 vP;flat out vec4 vI;out vec3 vW;
void main(){
  vec2 q=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:-1.,gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.:-1.);vP=q*1.12;
  vec4 a=uA[gl_InstanceID],b=uB[gl_InstanceID];vI=vec4(b.x,b.y,a.w,a.z);
  vec2 d=vec2(cos(a.w),sin(a.w)),w=a.xy+(d*vP.x+vec2(-d.y,d.x)*vP.y)*a.z;
  vW=vec3(w,uLift+a.z*.10-uDepth*(1.-wetAt(a.xy)));
  gl_Position=uFlat>.5?vec4((w-uR.xy)/(uR.zw-uR.xy)*2.-1.,0.,1.):uVP*vec4(vW,1.);
}`;
  const PMASK_FS = PETAL + `in vec2 vP;flat in vec4 vI;in vec3 vW;out vec4 o;void main(){float d=bract(vP);o=vec4(1.-smoothstep(-.05,.05,d));}`;
  const PETAL_FS = PETAL + `
in vec2 vP;flat in vec4 vI;in vec3 vW;out vec4 o;uniform vec3 uSunD,uSunC,uSkyC,uEye;uniform vec4 uWall;
vec3 lin(vec3 c){return c*c*(c*.305306011+.682171111)+c*.012522878;}
void main(){
  float d=bract(vP),e=fwidth(d);float a=1.-smoothstep(-e,e*.6,d);if(a<.003)discard;
  float u=vP.x*.5+.5,s=vP.y;vec3 c=mix(lin(vec3(.72,.10,.36)),lin(vec3(.86,.20,.46)),vI.x);c=mix(c,lin(vec3(.55,.08,.36)),.55*vI.y);
  c=mix(c,lin(vec3(.90,.62,.52)),.55*smoothstep(.24,.02,u));                       // pale where it was held
  float g=abs(fract((u*6.5-abs(s)*3.0)+.5)-.5)/6.5*2.2,m=exp(-pow(abs(s)/.018,2.)),side=exp(-pow(g/.013,2.))*smoothstep(.0,.10,abs(s))*smoothstep(0.,-.18,d);
  vec2 q=vec2(u*8.-abs(s)*3.,s*9.)+vI.xy*31.;float net=smoothstep(.10,.0,abs(vn(q*1.7)-.5)),cr=vn(q*.55)-.5,cr2=vn(q*.55+vec2(.35,0.))-.5,cr3=vn(q*.55+vec2(0.,.35))-.5;
  c*=1.-.30*m-.20*side-.07*net;
  // paper-thin and cupped, with creases
  vec2 dir=vec2(cos(vI.z),sin(vI.z)),sl=vec2(-(u-.42)*.75,s*1.05)+vec2(cr2-cr,cr3-cr)*1.5+vec2(0.,sign(s)*side*.25);
  vec3 N=normalize(vec3(-(dir*sl.x+vec2(-dir.y,dir.x)*sl.y),1.));
  float nl=max(dot(N,uSunD),0.),open=1.-smoothstep(-uWall.w,uWall.w,dot(vW.xy,uWall.xy)-uWall.z);vec3 S=uSunC*open;vec3 V=normalize(uEye-vW),H=normalize(uSunD+V);
  vec3 l=c*(S*nl*.95+uSkyC*(.45+.35*N.z))+c*sqrt(c)*S*.22*(1.-.5*m);      // some of the light passes through
  l+=S*pow(max(dot(N,H),0.),26.)*.035;
  l*=mix(.62,1.,smoothstep(.0,-.13,d));
  o=vec4(l*a,a);
}`;

  /* ------------------------------------------------------- what the eye sees */
  const SEE_VS = `uniform mat4 uIVP;uniform vec3 uEye;out vec3 vR;out vec2 vUv;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vUv=p*.5+.5;vec4 f=uIVP*vec4(p,1.,1.);vR=f.xyz/f.w-uEye;gl_Position=vec4(p,0.,1.);}`;
  const SEE_FS = WET + `
uniform sampler2D uPlas,uFlat;in vec3 vR;in vec2 vUv;out vec4 o;
uniform sampler2D uS,uC,uTile,uTileN,uPet;uniform vec4 uR;uniform vec3 uEye,uSunD,uSunC,uSkyC;uniform float uDepth,uScale,uTime,uDisp,uTurb,uFine,uGlint,uCauK;uniform vec2 uShift,uCpx;uniform vec4 uWall;
vec2 at(vec2 p){return (p-uR.xy)/(uR.zw-uR.xy);}
vec3 light(vec2 p){ // the picture in five colours, each bent a little differently
  vec4 c=texture(uC,at(p));vec2 d=c.yz/max(c.x,.02)*uDisp;d*=min(1.,.05/max(length(d),1e-5));
  float r=texture(uC,at(p+d)).x,s=texture(uC,at(p+d*.5)).x,u=texture(uC,at(p-d*.5)).x,v=texture(uC,at(p-d)).x;
  return vec3(.50*r+.35*s+.15*c.x,.30*s+.45*c.x+.25*u,.15*c.x+.40*u+.45*v);
}
vec3 sky(vec3 r){float e=max(r.z,0.);vec3 c=mix(vec3(.62,.80,1.02),vec3(.09,.27,.70),pow(e,.55));
  vec2 p=r.xy/(e+.25)*1.4+vec2(uTime*.006,0.);float f=smoothstep(.48,.80,fbm(p*1.7+4.));c=mix(c,vec3(1.9,1.85,1.8),f*.75);return c;}
void main(){
  vec3 rd=normalize(vR);vec2 s=uEye.xy+rd.xy*(-uEye.z/rd.z);
  vec4 w=texture(uS,at(s));vec2 g=w.rg;
  // the smallest ripples, seen only in reflection
  vec2 q=s*34.+vec2(uTime*.5,-uTime*.35);float e=.35;vec2 rp=vec2(vn(q+vec2(e,0))-vn(q-vec2(e,0)),vn(q+vec2(0,e))-vn(q-vec2(0,e)));
  q=s*71.-vec2(uTime*.8,uTime*.6);rp+=.5*vec2(vn(q+vec2(e,0))-vn(q-vec2(e,0)),vn(q+vec2(0,e))-vn(q-vec2(0,e)));
  vec3 N=normalize(vec3(-g*uFine,1.)),Ns=normalize(vec3(-g-rp*.10,1.));
  vec3 T=refract(rd,N,1./1.333);float k=uDepth/max(-T.z,.2);vec2 f=s+T.xy*k;
  vec2 tuv=f*uScale;vec4 t=texture(uTile,tuv);vec3 alb=t.rgb*t.rgb;vec2 tn=(texture(uTileN,tuv).rg-.5)*2.;
  vec3 TN=normalize(vec3(tn*1.6,1.));vec3 Sw=normalize(vec3(uSunD.xy/1.333,sqrt(1.-dot(uSunD.xy,uSunD.xy)/1.777)));
  float nl=max(dot(TN,Sw),0.)/Sw.z;
  float slab=1.;
  vec3 L=light(f);vec3 sun=uSunC*L*uCauK*nl;
  float path=k+uDepth/Sw.z;vec3 tr=exp(-vec3(1.05,.20,.16)*path*uTurb);
  float ao=mix(.62,1.,t.a);
  vec3 c=(alb+.014*t.a)*(sun+uSkyC*ao)*tr;
  vec3 Vv=-T,Hh=normalize(Sw+Vv);float gl=pow(max(dot(TN,Hh),0.),60.)*t.a;c+=uSunC*L*gl*.05*tr; // wet glaze
  c+=vec3(.006,.050,.060)*(1.-exp(-path*1.4*uTurb))*(1.6+.6*L.g);     // daylight scattered in the water itself
  float sh=textureLod(uPet,at(s),3.).r;c*=1.-.35*sh;
  float ct=max(dot(-rd,Ns),0.),F=.022+.978*pow(1.-ct,5.);
  vec3 R=reflect(rd,Ns);c=c*(1.-F)+sky(R)*F*1.5;
  float open=1.-smoothstep(-uWall.w,uWall.w,dot(s,uWall.xy)-uWall.z);
  float rs=max(dot(R,uSunD),0.);c+=open*uSunC*uGlint*(pow(rs,2600.)*90.+pow(rs,240.)*1.2)*F*8.;
  if(uKeep.x<8.){ // the water has stopped; it leaves, and one square of it stays, thin and clear
    float wet=wetAt(s),d=outside(s);vec2 e=s-uSlabAt;bool in_=d<0.;float kd=uDepth/-rd.z;vec2 f0=s+rd.xy*kd,g0=f0;
    if(in_&&uKeep.z>0.)f0+=texture(uFlat,e+.5).rg*uKeep.z*.35;
    vec4 t0=texture(uTile,f0*uScale);vec3 a0=t0.rgb*t0.rgb;vec2 n0=(texture(uTileN,f0*uScale).rg-.5)*2.;
    vec4 pl=texture(uPlas,f0*.42);vec2 pg=(pl.rg-.5)*.26;vec3 white=vec3(.838,.818,.780)*(.93+.10*pl.b);
    float b=smoothstep(0.,1.,uKeep.w*1.6-.6*fbm(f0*2.6+3.));a0=mix(a0*1.12+.02,white,b);n0=mix(n0*1.6,-pg,b);
    vec3 T0=normalize(vec3(n0,1.)),L0=light(f0);vec3 q0=a0*(uSunC*L0*max(dot(T0,uSunD),0.)+uSkyC*mix(mix(.55,1.,t0.a),1.,b));
    if(in_){float e0=.5-max(abs(e.x),abs(e.y)),F0=.04+.96*pow(1.-max(-rd.z,0.),5.);vec3 h=q0*vec3(.955,.985,.975)*(1.-F0)+sky(reflect(rd,vec3(0.,0.,1.)))*F0;h+=(uSkyC*.6+uSunC*.40)*(exp(-e0*170.)+.35*exp(-abs(e0-.016)*300.));q0=mix(q0,h,uKeep.z);}
    float rim=exp(-abs(wet-.5)*9.)*step(.02,wet)*step(wet,.98);c=mix(q0,c,wet)+rim*(uSkyC*.35+uSunC*.05);
  }
  o=vec4(min(c,vec3(60.)),1.);
}`;

  INK.Pool = class {
    constructor(q) {
      this.q = q; const P = INK.program;
      this.pr = { tile: P('tile', null, TILE_FS), sim: P('sim', null, SIM_FS), grad: P('grad', null, GRAD_FS), ray: P('ray', RAY_VS, RAY_FS), pm: P('petalmask', PETAL_VS, PMASK_FS), pet: P('petal', PETAL_VS, PETAL_FS), see: P('see', SEE_VS, SEE_FS) };
      INK.glassPrograms();
      this.depth = 0.36; this.time = 0; this.hits = []; this.sunD = M.norm([-0.36, 0.36, 0.86]);
      // refracted sun moves everything sideways between the surface and the floor
      const s = this.sunD, z = Math.sqrt(1 - (s[0] * s[0] + s[1] * s[1]) / 1.777); this.shift = [(-s[0] / 1.333 / z) * this.depth, (-s[1] / 1.333 / z) * this.depth];
      this.waves();
      this.drop();
    }
    waves() { // long, middle and short waves from around the compass; [kx, ky, amplitude, weight]
      const W = [], F = [], O = [], add = (l, slope, a) => { const k = 6.2831853 / l; W.push(Math.cos(a) * k, Math.sin(a) * k, slope / k, 1); F.push(M.hash(W.length) * 6.283); O.push(Math.sqrt(6.1 * k) * 0.42); };
      [[1.10, 0.030, 0.5], [0.83, 0.034, 2.2], [0.67, 0.036, 4.0], [0.52, 0.042, 5.4], [0.43, 0.046, 1.3], [0.36, 0.050, 3.1], [0.31, 0.052, 0.1], [0.27, 0.056, 4.6], [0.235, 0.058, 2.6], [0.205, 0.060, 5.9], [0.18, 0.058, 1.8], [0.158, 0.056, 3.7], [0.139, 0.052, 0.9], [0.122, 0.048, 5.0], [0.107, 0.042, 2.9], [0.095, 0.036, 4.3], [0.084, 0.030, 1.1], [0.075, 0.025, 6.1]].forEach((w) => add(...w));
      this.W = new Float32Array(W); this.F = F; this.O = O; this.ph = new Float32Array(18); this.phase = 0;
    }
    drop() { // petals: some fell alone, some still hold together in threes
      const P = (this.petals = []), h = M.hash;
      const at = [[-0.74, 0.31, 3], [0.80, -0.20, 3], [-0.62, -0.47, 1], [0.60, 0.47, 1], [-0.98, -0.08, 1], [0.36, -0.60, 1], [0.99, 0.30, 1], [-0.20, 0.62, 1], [-0.42, 0.52, 1], [0.12, -0.55, 1], [-0.34, -0.78, 3], [0.33, 0.83, 1], [-0.12, 0.98, 1], [0.24, -0.95, 1]];
      at.forEach(([x, y, n], i) => { const a = h(i + 3) * 6.28, s = 0.040 + 0.016 * h(i + 40); P.push({ x, y, a, s, n, vx: 0, vy: 0, va: 0, r: h(i + 80), r2: h(i + 120), hx: x, hy: y }); });
      this.pa = new Float32Array(96); this.pb = new Float32Array(96);
    }
    bake() {
      const s = this.q.tier > 1 ? 2048 : this.q.tier ? 2048 : 1024, gl = INK.gl; this.K = 8;
      const t = INK.target(s, s, ['rgba8', 'rgba8'], { repeat: true, mip: true, aniso: true });
      INK.pass(this.pr.tile, { uK: this.K }, t); t.texs.forEach((x) => { gl.bindTexture(gl.TEXTURE_2D, x.tex); gl.generateMipmap(gl.TEXTURE_2D); });
      this.tile = t; this.scale = 1 / (this.K * 0.185); this.flat = INK.target(256, 256, 'rgba16f');
    }
    /* the part of the water that any of these cameras can see, and textures that cover it */
    cover(cams) {
      let x = 0, y0 = 9, y1 = -9;
      for (const cam of cams) for (const z of [0, -this.depth]) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]]) { const p = INK.hitZ(cam, a, b, z); if (p) { x = Math.max(x, Math.abs(p[0])); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } }
      const m = 64, e = 0.04 + Math.max(Math.abs(this.shift[0]), Math.abs(this.shift[1])), up = (v) => Math.max(0.5 + 1 / m, 0.5 + Math.ceil((v + e - 0.5) * m) / m), X = up(x), Y0 = -up(-y0), Y1 = up(y1), R = [-X, Y0, X, Y1];
      if (this.R && R.every((v, i) => Math.abs(v - this.R[i]) < 1e-6)) return;
      this.R = R; const w = R[2] - R[0], h = R[3] - R[1], k = [900, 1300, 1900][this.q.tier] / Math.max(w, h), sz = (f) => [Math.max(8, Math.round((w * f) / 4) * 4), Math.max(8, Math.round((h * f) / 4) * 4)];
      ['cau', 'tmp', 'grad', 'pmask'].forEach((n) => this[n] && this[n].free()); if (this.sim) this.sim.free();
      this.cau = INK.target(...sz(k), 'rgba16f'); this.tmp = INK.target(...sz(k), 'rgba16f'); this.grad = INK.target(...sz(k * 0.5), 'rgba16f');
      this.pmask = INK.target(...sz(k * 0.5), 'rgba8', { mip: true });
      const s = [180, 240, 300][this.q.tier] / Math.max(w, h); this.sim = INK.pair(...sz(s), 'rgba16f'); this.dx = 1 / s; this.kc = k;
    }
    frame(cam) { this.cover([cam]); }
    /* a finger, a drop, a wing: strength and radius in pane widths */
    touch(x0, y0, x1, y1, amp, r) { if (this.hits.length < 6) this.hits.push([x0, y0, x1, y1, amp, r]); }
    push(x, y, vx, vy, r) { for (const p of this.petals) { const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy), k = Math.exp(-(d * d) / (r * r)); p.vx += (vx * 0.5 + (dx / (d + 0.02)) * 0.10) * k; p.vy += (vy * 0.5 + (dy / (d + 0.02)) * 0.10) * k; p.va += (M.hash(p.r * 9 + this.time) - 0.5) * k * 3; } }
    step(dt, rate) {
      this.time += dt * rate; this.phase += dt * rate;
      for (let i = 0; i < 18; i++) this.ph[i] = (this.F[i] - this.O[i] * this.phase) % 6.2831853;
      const R = this.R, n = rate > 0.02 ? 2 : 0, gl = INK.gl, c = 0.62, C = Math.min(0.45, Math.pow((c * rate * (1 / 120)) / this.dx, 2) * Math.pow(dt * 60, 2));
      for (let i = 0; i < Math.max(n, this.hits.length ? 1 : 0); i++) {
        const h = this.hits.shift(), s = this.sim;
        INK.pass(this.pr.sim, { uT: s.read, uPx: [1 / s.w, 1 / s.h], uR: R, uSeg: h ? h.slice(0, 4) : [0, 0, 0, 0], uHit: h ? [h[4], h[5], 0] : [0, 1, 0], uC: C, uDamp: Math.pow(0.988, dt * 60) }, s.write); s.swap();
      }
      const b = Math.min(1, this.R[2] / 1.05), t = this.time;
      this.petals.forEach((p, i) => { // a slow drift, held loosely to its place
        const hx = p.hx * (this.R[2] > 0.8 ? 1 : 0.52), hy = p.hy; p.vx += (Math.sin(t * 0.11 + i * 2.1) * 0.010 + (hx - p.x) * 0.10) * dt * rate; p.vy += (Math.cos(t * 0.13 + i * 1.3) * 0.010 + (hy - p.y) * 0.10) * dt * rate; p.va += (Math.sin(t * 0.17 + i) * 0.06 - p.va * 0.2) * dt * rate;
        const f = Math.exp(-dt * 0.9); p.vx *= f; p.vy *= f; p.va *= f; p.x += p.vx * dt * rate * 1.4; p.y += p.vy * dt * rate * 1.4; p.a += p.va * dt * rate;
      });
    }
    /* glass: the piece of water that writes. o: t focus, amp waves, calm, glint, petals */
    render(cam, glass, o) {
      if (!this.R) this.cover([cam]); const R = this.R, w = R[2] - R[0], h = R[3] - R[1], P = this.pr, A = this.pa, B = this.pb;
      let n = 0; const drift = o.wind || 0;
      if (o.petals !== 0) for (const p of this.petals) for (let j = 0; j < p.n && n < 24; j++, n++) { const a = p.a + (j * 6.2832) / 3 + (p.n > 1 ? (j - 1) * 0.12 : 0), k = p.s * (p.n > 1 ? 0.92 : 1), f = p.n > 1 ? k * 0.86 : 0, e = o.petals == null ? 1 : o.petals; A.set([p.x + Math.cos(a) * f + (1 - e) * (p.x > 0 ? 0.8 : -0.8), p.y + Math.sin(a) * f, k, a], n * 4); B.set([p.r * 0.8 + j * 0.1, p.r2, 0, 0], n * 4); }
      const keep = o.keep || [9, 0.02, 0, 0], ku = { uKeep: keep, uSlabAt: [-this.shift[0], -this.shift[1]], uDepth: this.depth };
      const pu = Object.assign({ uA: A, uB: B, uR: R, uVP: cam.vp, uLift: 0.004 }, ku);
      if (keep[0] < 8 && this.flatRev !== glass.id + ':' + glass.rev) { this.flatRev = glass.id + ':' + glass.rev; glass.flat(this.flat); }
      INK.draw(P.pm, Object.assign({ uFlat: 1 }, pu), { count: 6, instances: Math.max(1, n), target: this.pmask, blend: 'add', clear: [0, 0, 0, 0] }); this.pmask.mips();
      INK.pass(P.grad, { uT: this.sim.read, uP: this.pmask, uPx: [1 / this.sim.w, 1 / this.sim.h], uPp: [2 / this.pmask.w, 2 / this.pmask.h], uR: R, uW: this.W, uPh: this.ph, uAmp: o.amp, uSim: 1, uCalm: o.calm || 0, uMen: 0.32 }, this.grad);
      const wall = o.wall || [0, 0, 9, 1], c = this.cau, m = (this.q.tier ? 256 : 192) * this.q.thin, nx = Math.round(w * m), ny = Math.round(h * m);
      INK.draw(P.ray, Object.assign({ uN: [nx, ny], uR: R, uShift: this.shift, uKap: this.depth * 0.25, uS: this.grad, uP: this.pmask, uPx: [w / c.w, h / c.h], uT: o.t, uWall: wall }, ku, glass.u), { mode: 'TRIANGLE_STRIP', count: 2 * (nx + 1), instances: ny, target: c, blend: 'add', clear: [0, 0, 0, 0] });
      INK.blur(c, this.tmp, Math.max(0.6, this.kc * (o.blur || 0.0011)));
      const sun = o.sun || [4.7, 4.0, 3.0], sky = [0.42, 0.60, 0.82];
      INK.pass(P.see, Object.assign({ uPlas: this.plaster || this.tile.texs[1], uFlat: this.flat }, ku, { uIVP: cam.ivp, uEye: cam.pos, uS: this.grad, uC: c, uTile: this.tile.texs[0], uTileN: this.tile.texs[1], uPet: this.pmask, uR: R, uSunD: this.sunD, uSunC: sun, uSkyC: sky, uDepth: this.depth, uScale: this.scale, uTime: this.time % 600, uDisp: 0.05, uTurb: 1, uFine: 0.62, uGlint: o.glint == null ? 1 : o.glint, uCauK: 1, uShift: this.shift, uCpx: [1 / c.w, 1 / c.h], uWall: wall }), o.target);
      if (n) INK.draw(P.pet, Object.assign({ uFlat: 0, uSunD: this.sunD, uSunC: sun, uSkyC: sky, uEye: cam.pos, uWall: wall }, pu), { count: 6, instances: n, target: o.target, blend: 'over' });
    }
  };
})();
