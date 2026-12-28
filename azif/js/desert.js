/* Azif: the desert. Dune ridges as swept surfaces, a scattering sky, real stars,
   and a granular avalanche simulation living on one slip face. */
(function () {
  'use strict';
  const AZ = window.AZ, G = AZ.G, M = AZ.M;
  const TAN_R = 0.637, COS_R = 1 / Math.hypot(1, TAN_R), SIN_R = TAN_R * COS_R;

  /* ------------------------------------------------------------- shaders */
  const RIPPLE_FS = G.noise + `
in vec2 vUv;out vec4 o;uniform vec2 uPx;
// periodic value noise so the tile repeats seamlessly
float pn(vec2 p,float per){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);
  #define H(a) h21(mod(i+a,per)+per*1.7)
  return mix(mix(H(vec2(0)),H(vec2(1,0)),f.x),mix(H(vec2(0,1)),H(vec2(1,1)),f.x),f.y);}
float ridge(float ph){float s=sin(ph+.42*sin(ph+.6));return pow(.5+.5*s,1.25);}
float hgt(vec2 u){
  float w=(pn(u*3.,3.)-.5)*1.9+(pn(u*7.+2.3,7.)-.5)*.72+(pn(u*19.+5.1,19.)-.5)*.20;
  float w2=(pn(u*4.+9.,4.)-.5)*1.7+(pn(u*9.+1.7,9.)-.5)*.6+(pn(u*17.+3.1,17.)-.5)*.22;
  float a=ridge(6.2831853*(u.y*25.+w)),b=ridge(6.2831853*(u.y*28.+w2+.3));
  float m=smoothstep(.40,.60,pn(u*5.+4.,5.)*.65+pn(u*11.+8.,11.)*.35);
  float amp=.55+.75*pn(u*6.+1.,6.);
  return mix(a,b,m)*amp+(pn(u*90.,90.)-.5)*.05;
}
void main(){
  float e=uPx.x;float c=hgt(vUv),r=hgt(vUv+vec2(e,0)),t=hgt(vUv+vec2(0,e));
  o=vec4(.5+(r-c)*3.2,.5+(t-c)*3.2,c*.8,pn(vUv*64.,64.));
}`;

  const NOISE_FS = G.noise + `
in vec2 vUv;out vec4 o;
float pn(vec2 p,float per,float sd){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);
  #define H(a) h21(mod(i+a,per)+sd)
  return mix(mix(H(vec2(0)),H(vec2(1,0)),f.x),mix(H(vec2(0,1)),H(vec2(1,1)),f.x),f.y);}
float pf(vec2 u,float b,float sd){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*pn(u*b,b,sd+float(i)*17.);b*=2.;a*=.5;}return s/.97;}
void main(){vec2 c=floor(gl_FragCoord.xy);o=vec4(h21(c+3.7),h21(c+91.3),pf(vUv,4.,11.),pf(vUv,9.,57.));}`;

  // Galactic band, baked once: rows are latitude, columns longitude.
  const MILKY_FS = G.noise + `
in vec2 vUv;out vec4 o;
vec3 g3(vec3 i){vec3 q=fract(i*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yxx)*q.zyx)*2.-1.;}
float gn(vec3 p){vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);
  #define D(a) dot(g3(i+a),f-a)
  return mix(mix(mix(D(vec3(0)),D(vec3(1,0,0)),u.x),mix(D(vec3(0,1,0)),D(vec3(1,1,0)),u.x),u.y),
             mix(mix(D(vec3(0,0,1)),D(vec3(1,0,1)),u.x),mix(D(vec3(0,1,1)),D(vec3(1,1,1)),u.x),u.y),u.z);}
const mat3 R=mat3(0.,.8,.6,-.8,.36,-.48,-.6,-.48,.64);
float f7(vec3 p){float a=.5,s=0.;for(int i=0;i<7;i++){s+=a*gn(p);p=R*p*2.03+3.7;a*=.55;}return s;}
void main(){
  float l=(vUv.x-.5)*6.2831853,b=(vUv.y-.5)*1.4;
  vec3 d=vec3(cos(b)*cos(l),cos(b)*sin(l),sin(b));
  vec3 q=d*4.;vec3 wv=vec3(f7(q),f7(q+5.2),f7(q+9.7));
  float n1=f7(d*5.+wv*.9),n2=f7(d*13.+wv*1.6+4.);
  float bb=b+.05*wv.x;
  float w=.12+.07*exp(-l*l*1.2);
  float band=exp(-bb*bb/(w*w))*.55+exp(-bb*bb/(w*w*.16))*.45;
  float lane=smoothstep(-.02,.34,n1*.8+n2*.45+.20-abs(bb)*3.2);
  float v=band*(1.+1.3*n1+.8*n2);
  v*=1.-.80*lane;v=max(v,0.)*(.62+.8*exp(-l*l*.6)+.25*exp(-pow(abs(l)-1.4,2.)*1.4));
  vec3 col=mix(vec3(.72,.82,1.),vec3(1.,.86,.72),clamp(.30+.6*exp(-l*l)+.5*lane+.4*n2,0.,1.));
  o=vec4(sqrt(col*v*.9),1.);
}`;

  const MOON_FS = G.noise + `
in vec2 vUv;out vec4 o;
float cr(vec2 p,float s,float r){vec2 i=floor(p*s),m=vec2(0);float v=0.;
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y),h=h22(i+g+r*31.);float R=(.10+.32*h21(i+g+r*7.))/s,d=length((i+g+h)/s-p);
    v+=smoothstep(R,R*.86,d)*-.10+smoothstep(R*.35,0.,abs(d-R))*.12;}return v;}
void main(){
  vec2 p=(vUv*2.-1.)*1.02;float r=dot(p,p),z=sqrt(max(0.,1.-r));vec2 q=p/(1.+z*.35);
  float m=smoothstep(.42,.60,fbm(q*2.1+vec2(4.2,1.3))*.7+fbm(q*4.6+9.)*.3);
  m*=smoothstep(1.,.35,length(q-vec2(-.18,.16)));
  float h=.92-.42*m+(fbm(q*11.)-.5)*.20+cr(q,3.2,1.)+cr(q,7.,2.)*.8+cr(q,15.,3.)*.6;
  o=vec4(vec3(h*(.62+.38*pow(z,.45))),smoothstep(1.,.965,sqrt(r)));
}`;

  const SKYLUT_FS = G.noise + G.atmosphere + `
in vec2 vUv;out vec4 o;uniform vec3 uSunD,uMoonD;uniform vec3 uSunI,uMoonI,uGlowA,uGlowB;uniform float uDustM;
void main(){
  vec3 d=lut2dir(vUv),c=vec3(0.);
  vec3 s=normalize(vec3(d.x,max(d.y,-.02),d.z));
  if(uSunI.r>0.)c+=scatter(s,uSunD,uDustM)*uSunI;
  if(uMoonI.r>0.)c+=scatter(s,uMoonD,uDustM*.8)*uMoonI;
  float h=exp(-max(d.y,0.)*5.5);
  c+=mix(uGlowA,uGlowB,h);
  o=vec4(c,1.);
}`;

  const TERRAIN_VS = G.noise + G.ridge + `
layout(location=0) in vec2 aUv;
uniform mat4 uVP;uniform int uKind;uniform vec4 uGrid,uRel,uDens;uniform sampler2D uReliefH;uniform float uReliefAmp;
out vec3 vP;out vec3 vN;out vec2 vR;out vec2 vSW;out vec3 vT;out vec3 vB;
float dens(float u){float t=u*2.-1.;return uDens.x+uDens.y*(t*uDens.z+(1.-uDens.z)*t*t*t);}
void main(){
  vec3 P,A,B;vR=vec2(-1.);vSW=vec2(0.);vT=vec3(1,0,0);vB=vec3(0,0,1);
  if(uKind==0){
    float r=aUv.y<=0.?0.:uGrid.z*pow(uGrid.w/uGrid.z,aUv.y),a=aUv.x*6.2831853;
    vec2 p=uGrid.xy+r*vec2(sin(a),-cos(a));float e=.05+r*.004;
    P=vec3(p.x,groundH(p),p.y);
    vN=normalize(vec3(P.y-groundH(p+vec2(e,0)),e,P.y-groundH(p+vec2(0,e))));
    vR=(p-uRel.xy)/uRel.z*.5+.5;
  }else if(uKind==3){
    vec2 p=uRel.xy+(aUv*2.-1.)*uRel.z;float e=.4;
    P=vec3(p.x,groundH(p),p.y);
    vN=normalize(vec3(P.y-groundH(p+vec2(e,0)),e,P.y-groundH(p+vec2(0,e))));
    vR=aUv;P.y+=(textureLod(uReliefH,aUv,0.).r)*uReliefAmp;
  }else{
    float s=dens(aUv.x),v=aUv.y,H,c;crest(s,H,c);
    float side=uKind==1?1.:-1.;
    float w=uKind==1?v*(max(H,0.)/TAN_R+5.5):uB.z*v*v*(1.4-.4*v);
    float e=.12;
    if(uKind==1){P=slipP(s,w);A=slipP(s+e,w);B=slipP(s,w+e);vN=normalize(cross(B-P,A-P));}
    else{P=stossP(s,w);A=stossP(s+e,w);B=stossP(s,w+e);vN=normalize(cross(A-P,B-P));}
    vSW=vec2(s,w*side);
    vR=vec2((s-uRel.x)/(uRel.y-uRel.x),(w-uRel.z)/(uRel.w-uRel.z));
    if(uKind==2)vR=vec2(-1.);
    vT=vec3(uA.z,0.,uA.w);vB=normalize(vec3(-uA.w,-TAN_R,uA.z));
  }
  vP=P;gl_Position=uVP*vec4(P,1.);
}`;

  const TERRAIN_FS = G.noise + G.lut + G.shadow + `
in vec3 vP;in vec3 vN;in vec2 vR;in vec2 vSW;in vec3 vT;in vec3 vB;out vec4 o;
uniform sampler2D uRip,uNoise,uRelief,uReliefH;
uniform vec3 uCam,uL,uKey,uAmbS,uAmbG,uAlb,uAlb2,uGlow,uGlowD;uniform vec2 uWind;uniform vec4 uPulse[3];
uniform float uTime,uFogD,uFogH,uFogGain,uRipAmt,uGlit,uDust,uReliefOn,uNightDesat,uHeapA;uniform int uKind;uniform vec4 uRel;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float glint(vec2 q,vec3 N,vec3 V,vec3 L){vec2 c=floor(q);vec3 r=h32(c);vec3 n=normalize(N+(r-.5)*1.5);
  float s=max(dot(reflect(-L,n),V),0.);vec2 f=fract(q)-.5;return pow(smoothstep(.94,1.,s),3.)*smoothstep(.5,.0,length(f))*step(.86,h21(c+7.));}
float glitter(vec2 p,float px,vec3 N,vec3 V,vec3 L){
  float l=max(log2(px*1.25/.004),0.),a=floor(l),f=l-a;
  return mix(glint(p/(.004*exp2(a)),N,V,L),glint(p/(.004*exp2(a+1.))+.37,N,V,L),f);}
// The light map up close: a cubic B-spline in four taps, blended into ordinary mipmaps further away.
vec4 reliefAt(vec2 u,vec2 fw){vec2 s=vec2(textureSize(uRelief,0));float e=max(fw.x*s.x,fw.y*s.y),k=smoothstep(1.5,.75,e);
  vec4 a=textureLod(uRelief,u,max(log2(max(e,1e-4)),0.));if(k<=0.)return a;
  vec2 p=u*s-.5,f=fract(p);p-=f;vec2 q=1.-f,w0=q*q*q/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w3=f*f*f/6.,w2=1.-w0-w1-w3;
  vec2 g0=w0+w1,g1=w2+w3,h0=(p-.5+w1/g0)/s,h1=(p+1.5+w3/g1)/s;
  vec4 b=g0.y*(g0.x*textureLod(uRelief,h0,0.)+g1.x*textureLod(uRelief,vec2(h1.x,h0.y),0.))+g1.y*(g0.x*textureLod(uRelief,vec2(h0.x,h1.y),0.)+g1.x*textureLod(uRelief,h1,0.));
  return mix(a,b,k);}
void main(){
  vec2 fR=fwidth(vR);
  if(uKind==0&&uReliefOn>.5&&all(greaterThan(vR,vec2(.012)))&&all(lessThan(vR,vec2(.988))))discard;
  vec3 V=uCam-vP;float dist=length(V);V/=dist;
  vec3 Ng=normalize(vN),N=Ng;
  float steep=1.-N.y,flatn=1.-smoothstep(.045,.135,steep);
  vec2 q=vP.xz;float px=min(length(dFdx(q)),length(dFdy(q)));
  // wind ripples: texture rows run across the wind
  vec2 wd=uWind,wp=vec2(-wd.y,wd.x);
  vec2 rq=vec2(dot(q,wp),dot(q,wd));
  vec4 r1=texture(uRip,rq/10.),r2=texture(uRip,rq/73.+.31);
  float heap=uKind==3?texture(uReliefH,vR).r:0.;flatn*=1.-.88*smoothstep(.02,.35,heap);
  vec2 s=(r1.xy-.5)*uRipAmt*flatn+(r2.xy-.5)*uRipAmt*.65*(.35+.65*flatn);
  // slip faces carry long downslope streaks instead of ripples
  float str=texture(uNoise,vec2(vSW.x*.045,vSW.y*.006)).b+.5*texture(uNoise,vec2(vSW.x*.16,vSW.y*.015)).a;
  float str2=texture(uNoise,vec2(vSW.x*.045+.004,vSW.y*.006)).b+.5*texture(uNoise,vec2(vSW.x*.16+.012,vSW.y*.015)).a;
  float slip=uKind==1?smoothstep(.10,.15,steep):0.;
  vec2 qr=mat2(.834,.552,-.552,.834)*q;vec4 g1=texture(uNoise,qr*.92),g2=texture(uNoise,qr.yx*.137+.4);
  vec2 gj=(g1.rg-.5)*.26+(g2.rg-.5)*.10;
  vec2 sw=wp*s.x+wd*s.y;
  N=normalize(N-vec3(sw.x+gj.x,0.,sw.y+gj.y)-vT*(str2-str)*slip*.42);
  float sh=1.,cav=1.,fresh=0.;
  if(uReliefOn>.5&&vR.x>0.&&vR.y>0.&&vR.x<1.&&vR.y<1.){
    vec4 r=reliefAt(vR,fR);vec2 ed=smoothstep(vec2(0.),vec2(.03),vR)*smoothstep(vec2(1.),vec2(.97),vR);float e=ed.x*ed.y;
    N=normalize(N-(vT*r.x+vB*r.y)*e);sh*=mix(1.,r.z,e);cav=mix(1.,clamp(1.+r.w*1.1,.45,1.25),e);
  }
  float rnd=ign(gl_FragCoord.xy);
  float sm=shadowAt(vP,Ng,rnd);sh*=sm;
  float nl=dot(N,uL),gl=dot(Ng,uL);
  float diff=sat(nl*1.04+.02)*smoothstep(-.10,.06,gl);
  float var=.86+.28*(.5*g1.b+.5*texture(uNoise,q*.013).b);
  vec3 alb=mix(uAlb,uAlb2,smoothstep(.35,.7,texture(uNoise,q*.0045+.2).b))*var*(.90+.2*r1.z*flatn);
  alb*=.93+.14*(g1.r-.5)+.10*(g2.g-.5);
  alb*=1.+uHeapA*smoothstep(.05,.7,heap);
  float up=N.y*.5+.5;
  vec3 amb=(mix(uAmbG,uAmbS,up)+uGlow*pow(sat((dot(N,uGlowD)+.35)/1.35),1.6))*cav*(.80+.20*r1.z*flatn);
  // sand scatters forward: crests glow when they stand between us and the light
  float fw=pow(sat(dot(-V,uL)),5.),rim=pow(1.-sat(dot(N,V)),3.5);
  vec3 col=alb*(uKey*diff*sh+amb)+uKey*alb*rim*fw*.9*mix(.35,1.,sm);
  float spec=pow(sat(dot(N,normalize(uL+V))),38.)*.10;
  col+=uKey*spec*sh;
  float pls=0.;
  for(int i=0;i<3;i++){float d=length(q-uPulse[i].xy)-uPulse[i].z;pls+=uPulse[i].w*exp(-d*d/(2.+uPulse[i].z*uPulse[i].z*.004));}
  float gt=glitter(q,max(px,.0005),N,V,uL)*(1.-smoothstep(60.,260.,dist));
  float toward=.12+.88*pow(sat(dot(-V,normalize(vec3(uL.x,.0,uL.z)))),3.);
  col+=uKey*gt*uGlit*(.06+sh*.94)*(toward+pls*4.);
  col+=alb*uKey*pls*.35;
  // sand snakes streaming over the ground
  if(uDust>.001){
    float al=dot(q,wd),ac=dot(q,wp);
    float a=texture(uNoise,vec2(ac*.020+.05*sin(al*.08+uTime*.3),al*.0042-uTime*.085)).b;
    float b=texture(uNoise,vec2(ac*.075,al*.011-uTime*.21)).a;
    float d=smoothstep(.47,.80,a*.62+b*.42)*uDust*(1.-.75*slip)*smoothstep(2.,14.,dist);
    col=mix(col,(uKey*(.30+.9*fw)*(.25+.75*sm)+uAmbS*1.1)*alb*1.15,sat(d*.62));
  }
  // night vision: colour drains out of the dark
  float lum=dot(col,vec3(.2126,.7152,.0722));
  col=mix(col,lum*vec3(.78,.93,1.22),uNightDesat*(1.-smoothstep(.0,.55,lum)*.55));
  // haze takes its colour from the sky behind it
  vec3 rd=-V;float ry=abs(rd.y)<1e-4?1e-4:rd.y;
  float fa=uFogD*exp(-max(uCam.y,0.)/uFogH)*(1.-exp(-dist*ry/uFogH))/(ry/uFogH);
  float f=1.-exp(-max(fa,0.));
  vec3 fc=skyLut(normalize(vec3(rd.x,max(rd.y,.0)*.6+.012,rd.z)))*uFogGain;
  col=mix(col,fc,f);
  o=vec4(max(col,0.),dist);
}`;

  const DEPTH_FS = 'void main(){}';

  const SKY_FS = G.noise + G.lut + `
in vec2 vUv;out vec4 o;uniform mat4 uIVP;uniform sampler2D uMilky,uMoonT,uNoise;uniform mat4 uGal;
uniform vec3 uMoonD,uMoonR,uMoonU,uSunD;uniform vec3 uMoonC,uSunC;uniform float uMoonS,uMilkyI,uCloud,uTime;uniform vec3 uCloudLit,uCloudAmb;
void main(){
  vec4 h=uIVP*vec4(vUv*2.-1.,1.,1.);vec4 n=uIVP*vec4(vUv*2.-1.,-1.,1.);vec3 rd=normalize(h.xyz/h.w-n.xyz/n.w);
  vec3 c=skyLut(rd);
  float ext=smoothstep(-.01,.22,rd.y);
  if(uMilkyI>0.){vec3 g=(uGal*vec4(rd,0.)).xyz;float b=asin(clamp(g.z,-1.,1.));
    if(abs(b)<.7){vec3 m=texture(uMilky,vec2(atan(g.y,g.x)/6.2831853+.5,b/1.4+.5)).rgb;c+=m*m*uMilkyI*ext;}}
  float md=dot(rd,uMoonD);
  if(uMoonS>0.){float a=acos(clamp(md,-1.,1.));c+=uMoonC*vec3(.75,.88,1.1)*(.0085*exp(-a*7.)+.016*exp(-a*34.))*smoothstep(-.05,.05,rd.y);}
  if(uMoonS>0.&&md>.98){
    vec2 q=vec2(dot(rd,uMoonR),dot(rd,uMoonU))/uMoonS;
    if(dot(q,q)<1.1){vec4 t=texture(uMoonT,q*.5+.5);float a=t.a*smoothstep(-.02,.0,rd.y);c=mix(c,uMoonC*t.r*t.r+c*.3,a);}
  }
  if(uCloud>0.&&rd.y>.0){
    vec2 p=rd.xz/(rd.y+.07);
    float a=texture(uNoise,p*vec2(.016,.050)+vec2(uTime*.0007,.13)).b,b=texture(uNoise,p*vec2(.052,.150)+vec2(uTime*.0012,.57)).a,d=texture(uNoise,p*vec2(.15,.46)+a*.05).b;
    float k=smoothstep(.50,.80,a*.62+b*.30+d*.14)*smoothstep(.0,.12,rd.y)*(1.-smoothstep(.45,.95,rd.y));
    float s=pow(sat(dot(rd,uSunD)*.5+.5),6.);
    c=mix(c,uCloudAmb+uCloudLit*(.25+1.6*s)*(.5+.8*d),k*uCloud);
  }
  float sd=dot(rd,uSunD);
  if(uSunC.r>0.&&rd.y>-.02){float a=acos(clamp(sd,-1.,1.));c+=uSunC*(smoothstep(.0118,.0096,a)+.018*exp(-a*26.));}
  o=vec4(c+(h21(gl_FragCoord.xy)-.5)*.0016,1e5);
}`;

  const STAR_VS = G.noise + `
layout(location=0) in vec4 aS;uniform mat4 uVP,uEq;uniform vec3 uCam;uniform float uTime,uPxS,uGain;out vec3 vC;out float vK;
void main(){
  float ra=aS.x*6.2831853,de=aS.y*1.5707963,m=aS.z*8.-1.6,bv=aS.w*2.6-.4;
  vec3 e=vec3(cos(de)*cos(ra),cos(de)*sin(ra),sin(de)),d=(uEq*vec4(e,0.)).xyz;
  gl_Position=uVP*vec4(uCam+d*4000.,1.);gl_Position.z=gl_Position.w*.99999;
  float ext=smoothstep(-.005,.20,d.y);
  float fl=pow(2.512,-m)*mix(.25,1.,ext)*step(-.005,d.y);
  float tw=1.+(vn(vec2(uTime*(3.+4.*h21(aS.xy*911.)),h21(aS.yx*317.)*99.))-.5)*mix(1.5,.35,ext);
  float s=1.15+1.9*pow(fl,.30);
  gl_PointSize=s*uPxS*2.;vK=s;
  vec3 hot=vec3(.62,.75,1.),mid=vec3(1.,.96,.90),cool=vec3(1.,.66,.40);
  vC=mix(mix(hot,mid,sat((bv+.2)/.8)),cool,sat((bv-.6)/1.1))*pow(fl,.58)*tw*uGain;
  if(d.y<-.005||uGain<=.001)gl_Position=vec4(2.,2.,2.,1.);
}`;
  const STAR_FS = `
in vec3 vC;in float vK;out vec4 o;
void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;o=vec4(vC*(exp(-r*7.)*1.5+exp(-r*2.6)*.10*(1.-r)),0.);}`;

  // Sand lifting off the brink, lit from behind.
  const PLUME_VS = G.noise + G.ridge + `
layout(location=0) in vec2 aUv;uniform mat4 uVP;uniform vec4 uPl;uniform float uTime;out vec3 vP;out vec2 vU;out float vE;
void main(){
  float s=mix(uPl.x,uPl.y,aUv.x),v=aUv.y;vec3 p=slipP(s,.0);
  float H,c;crest(s,H,c);
  vec2 wd=vec2(-uA.w,uA.z);float L=uPl.z*(.7+.6*vn(vec2(s*.12,uTime*.23)));
  p.xz+=(wd*.42-vec2(uA.z,uA.w)*1.15)*L*v;
  p.y+=.05+L*(uPl.w*v-.10*v*v)*.55+(vn(vec2(s*.10,v*1.6-uTime*.7))-.35)*v*1.7;
  vP=p;vU=vec2(s,v*L);vE=v;gl_Position=uVP*vec4(p,1.);
}`;
  const PLUME_FS = G.noise + `
in vec3 vP;in vec2 vU;in float vE;out vec4 o;uniform sampler2D uNoise;uniform vec3 uCam,uL,uKey,uAmbS;uniform float uTime,uAmt;uniform vec4 uPl;
void main(){
  float a=texture(uNoise,vec2(vU.x*.021,vU.y*.026-uTime*.16)).b;float b=texture(uNoise,vec2(vU.x*.048+a*.10,vU.y*.060-uTime*.30)).a;
  float g=texture(uNoise,vec2(vU.x*.012+uTime*.010,uTime*.021)).b;
  float d=smoothstep(.22,.95,a*.55+b*.55)*smoothstep(.38,.72,g)*pow(1.-vE,2.6)*smoothstep(0.,.03,vE);
  float ed=smoothstep(uPl.x,uPl.x+14.,vU.x)*smoothstep(uPl.y,uPl.y-14.,vU.x);
  vec3 V=normalize(vP-uCam);float mu=dot(V,uL),ph=.35+2.6*pow(max(mu,0.),5.);
  float al=sat(d*ed*uAmt);
  o=vec4((uKey*ph*.55+uAmbS)*al*.75,al*.55);
}`;

  const MOTE_VS = G.noise + `
uniform mat4 uVP;uniform vec3 uCam;uniform float uTime,uPxS,uAmt;uniform vec3 uBox;uniform vec2 uWind;out float vA;out float vB;
void main(){
  float i=float(gl_VertexID);vec3 b=vec3(h11(i*1.17+.3),h11(i*2.31+4.),h11(i*3.7+9.));
  float sp=.6+.9*h11(i*5.1);
  vec3 p=b*uBox+vec3(uWind.x*uTime*1.5*sp,sin(uTime*(.3+b.x)+b.z*20.)*.35,uWind.y*uTime*1.5*sp);
  vec3 c=uCam-uBox*vec3(.5,.35,.5);p=mod(p-c,uBox)+c;
  vec4 q=uVP*vec4(p,1.);gl_Position=q;
  float r=.0022+.0045*b.y;float px=r*uPxS/max(q.w,.05),blur=clamp(4./max(q.w,.2)-1.2,0.,5.)*uPxS/900.;
  float s=max(px+blur,1.1);gl_PointSize=min(s*2.,64.);
  vA=uAmt*min(1.,px*px/(s*s)*2.4+.02)*(.4+.6*h11(i*7.7))*smoothstep(.25,1.,q.w)*smoothstep(uBox.x*.5,uBox.x*.3,q.w);vB=blur/max(s,.01);
  if(vA<.002)gl_Position=vec4(2.,2.,2.,1.);
}`;
  const MOTE_FS = `
in float vA;in float vB;out vec4 o;uniform vec3 uCol;
void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p);if(r>1.)discard;float a=mix(exp(-r*r*3.5),smoothstep(1.,.86,r)*(.7+.3*r),clamp(vB,0.,1.));o=vec4(uCol*vA*a,0.);}`;

  /* The avalanche. h: bed displacement, r: rolling layer. A two-layer model
     (Bouchaud, Cates, Prakash and Edwards): rolling grains dig where the bed is
     steeper than the angle of repose and settle where it is gentler. */
  const SIM_FS = G.noise + `
in vec2 vUv;out vec4 o;uniform sampler2D uS,uCarve;uniform vec2 uPx,uCell,uSize,uOrg;
uniform float uDt,uMargin,uVel,uSeed,uHeal;uniform vec4 uBrush,uBrushP,uCarveP,uKick;
float H(vec2 u){return texture(uS,u).r;}
void main(){
  vec4 c=texture(uS,vUv);float h=c.r,fr=c.b;
  vec2 dx=vec2(uPx.x,0.),dy=vec2(0.,uPx.y);
  float hu=H(vUv-dy),hd=H(vUv+dy),hl=H(vUv-dx),hr=H(vUv+dx);
  float lat=(hr-hl)/(2.*uCell.x);
  // advect the rolling layer: down the face, bending into side slopes
  float vv=uVel*(.55+.45*smoothstep(0.,.05,c.g));
  vec2 back=vec2(-lat*.9,1.)*vv*uDt/uSize;
  vec2 b=vUv-back;
  float r=texture(uS,b).g*.64+(texture(uS,b-dx*1.3).g+texture(uS,b+dx*1.3).g)*.18;
  float dev=(hu-hd)/(2.*uCell.y);
  float ex=5.2*r*(dev-uMargin);
  ex=clamp(ex*uDt,-r*.35,.010);
  h-=ex;r+=ex;
  // walls steeper than sand can hold give way
  float st=dev-.62;if(st>0.){float t=min(st*.05,.012);h-=t;r+=t*.9;}
  float cv=(hu+hd-2.*h),cw=(hl+hr-2.*h);
  h+=cw*.22*smoothstep(.45,.95,abs(lat))+cv*.16*smoothstep(.55,1.1,abs(dev))+(cv+cw)*.012*smoothstep(.0,.03,r);
  vec2 p=uOrg+vUv*uSize;
  if(uBrushP.w>0.){
    vec2 a=uBrush.xy,d=uBrush.zw-a;float t=clamp(dot(p-a,d)/max(dot(d,d),1e-5),0.,1.);
    float q=length((p-a-d*t)*vec2(1.,1.12))/uBrushP.x;q+=(vn(p*2.3)-.5)*.30;
    float g=exp(-q*q*1.25),rm=exp(-pow((q-1.35)/.42,2.));
    h+=(-uBrushP.y*g+uBrushP.y*.33*rm)*uBrushP.w*(1.-smoothstep(.0,1.1,-h*g));
    r+=uBrushP.z*(g*.8+rm*.45)*uBrushP.w*(.55+.9*h21(floor(p*7.)+uSeed));
    fr=max(fr,g);
  }
  if(uKick.w>0.){vec2 d=(p-uKick.xy)/vec2(uKick.z,uKick.z*.6);r+=uKick.w*exp(-dot(d,d))*(.4+1.2*vn(p*1.7+uSeed));}
  if(uCarveP.w>0.){
    vec4 k=texture(uCarve,vUv);float a=smoothstep(.02,.0,abs(k.g-uCarveP.x+.012)-.012)*step(.001,k.a);
    float tg=(k.r-.5)*2.*uCarveP.y;
    h=mix(h,tg,a*.34);r+=a*.012*step(k.r,.47)*h21(floor(p*9.)+uSeed);
  }
  h*=1.-uHeal;
  r=max(r-.00035*uDt*60.*.35,0.);r*=1.-.10*uDt;
  float e=min(min(vUv.x,1.-vUv.x),min(vUv.y*4.,1.-vUv.y));r*=smoothstep(0.,.02,e);h*=mix(.9,1.,smoothstep(0.,.02,e));
  fr=mix(fr,1.,smoothstep(.002,.02,r)*.25);fr*=1.-.02*uDt;
  o=vec4(clamp(h,-1.6,1.2),min(r,.35),fr,1.);
}`;

  // Slopes, cavity and short-range shadows of the relief, for the lighting pass.
  const RELIEF_FS = G.noise + `
in vec2 vUv;out vec4 o;uniform sampler2D uS;uniform vec2 uPx,uCell;uniform vec3 uLoc;uniform float uAmp,uTime,uRoll,uReach,uNear;
float H(vec2 u){vec4 t=texture(uS,u);return (t.r+t.g*uRoll)*uAmp;}
void main(){
  // each slope is averaged across its own direction, so single-texel teeth cancel out
  vec2 a=uPx*vec2(1.,.5),b=uPx*vec2(.5,1.);vec2 m1=vec2(1.,-1.);float c=H(vUv);
  vec2 g=vec2(H(vUv+a)+H(vUv+a*m1)-H(vUv-a)-H(vUv-a*m1),H(vUv+b)+H(vUv-b*m1)-H(vUv-b)-H(vUv+b*m1))/(4.*uCell);
  float av=0.;for(int i=0;i<8;i++){float a=float(i)*.785398;av+=H(vUv+vec2(cos(a),sin(a))*uPx*uNear*(i%2==0?6.:13.));}
  float cav=c-av/8.;
  vec2 dir=uLoc.xy/max(length(uLoc.xy),1e-4);float tn=uLoc.z/max(length(uLoc.xy),1e-4);
  float s=1.,st=uPx.x*uReach;float jit=h21(gl_FragCoord.xy)*.7+.3;float t=0.;
  for(int i=0;i<18;i++){t+=st*(1.+float(i)*.22)*(i==0?jit:1.);vec2 q=vUv+dir*t*vec2(1.,uPx.y*uCell.x/(uPx.x*uCell.y));
    float dm=t/uPx.x*uCell.x;float hh=H(q)-c-tn*dm;s=min(s,1.-hh/(.03+dm*.05));if(s<=0.)break;}
  float roll=texture(uS,vUv).g*uRoll;
  if(roll>.001){vec2 m=vUv/uPx*vec2(1.,uCell.y/uCell.x)-vec2(0.,uTime*58.);g+=(vec2(vn(m*.62),vn(m*.62+31.))-.5+(vec2(vn(m*.21+7.),vn(m*.21+53.))-.5)*.8)*min(roll*9.,.62);}
  o=vec4(g,clamp(s,0.,1.),cav*3.);
}`;

  const CARVE_FS = G.noise + G.ridge + `
in vec2 vUv;out vec4 o;uniform sampler2D uText;uniform mat4 uTextVP;uniform vec2 uSize,uOrg;uniform vec4 uBox;
void main(){
  vec2 p=uOrg+vUv*uSize;vec4 q=uTextVP*vec4(slipP(p.x,p.y),1.);vec2 n=q.xy/q.w;
  vec2 u=(n-uBox.xy)/uBox.zw*.5+.5;u.y=1.-u.y;
  if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.)))||q.w<0.){o=vec4(.5,9.,0.,0.);return;}
  vec4 t=texture(uText,u);float sd=(t.r-.5)*2.; // signed distance, + inside
  float dig=smoothstep(-.04,.34,sd),rim=exp(-pow((sd+.13)/.10,2.));
  float v=-dig*(1.+.10*vn(p*3.))+rim*.42;
  o=vec4(.5+.5*v,t.g,0.,step(.004,abs(v)));
}`;

  /* --------------------------------------------------------------- class */
  class Desert {
    constructor(q) {
      this.q = q;
      const P = AZ.program;
      this.pr = {
        ripple: P('ripple', null, RIPPLE_FS), noise: P('noise', null, NOISE_FS), milky: P('milky', null, MILKY_FS), moon: P('moon', null, MOON_FS),
        lut: P('skylut', null, SKYLUT_FS), terrain: P('terrain', TERRAIN_VS, TERRAIN_FS), depth: P('depth', TERRAIN_VS, DEPTH_FS),
        sky: P('sky', null, SKY_FS), star: P('star', STAR_VS, STAR_FS), plume: P('plume', PLUME_VS, PLUME_FS), mote: P('mote', MOTE_VS, MOTE_FS),
        sim: P('sim', null, SIM_FS), relief: P('relief', null, RELIEF_FS), carve: P('carve', null, CARVE_FS),
      };
      // Hero dune first. a: origin and heading; b: half length, height, back width, seed;
      // c/d: crest meanders; e: height variation along the crest.
      const R = (x, z, deg, L, H, W, seed, A1, l1, p1, A2, l2, p2, hv, hl, hp, tp, lump) => {
        const a = (deg * Math.PI) / 180, T = Math.PI * 2;
        return { a: [x, z, Math.cos(a), Math.sin(a)], b: [L, H, W, seed], c: [A1, T / l1, p1, tp || 0.9], d: [A2, T / l2, p2, lump || 0.1], e: [hv, T / hl, hp, 0] };
      };
      this.R = R;
      this.night = [
        R(3, -56, 33, 190, 23, 100, 1, 7.0, 124, 0.9, 1.25, 41, 1.8, 0.22, 150, 2.15, 1.1, 0.10),
        R(-128, -150, 25, 150, 22, 90, 2, 11, 120, 2.0, 4, 46, 0.4, 0.22, 170, 1.0),
        R(-40, -236, 20, 210, 34, 130, 3, 14, 150, 0.2, 5, 60, 1.4, 0.25, 210, 0.4),
        R(150, -250, 30, 200, 44, 150, 4, 15, 160, 1.4, 6, 70, 2.4, 0.20, 230, 1.8),
        R(-260, -330, 16, 260, 40, 150, 5, 18, 190, 0.9, 7, 80, 0.4, 0.25, 260, 2.6),
        R(40, -470, 14, 380, 58, 210, 6, 24, 260, 2.2, 9, 110, 1.1, 0.26, 330, 0.8),
        R(-420, -640, 10, 460, 70, 260, 7, 30, 320, 0.4, 11, 130, 2.9, 0.26, 420, 1.9),
        R(420, -700, 18, 460, 84, 280, 8, 32, 340, 1.9, 12, 140, 0.2, 0.24, 430, 0.1),
        R(-60, -980, 9, 760, 96, 340, 9, 40, 460, 1.0, 14, 190, 1.6, 0.30, 560, 2.4),
        R(-900, -1300, 6, 800, 120, 420, 10, 50, 560, 2.7, 16, 230, 0.8, 0.28, 700, 1.2),
        R(820, -1500, 12, 900, 140, 460, 11, 52, 600, 0.6, 18, 250, 2.2, 0.28, 760, 0.3),
        R(0, -2100, 5, 1700, 165, 560, 12, 60, 800, 1.5, 20, 330, 0.5, 0.32, 980, 1.7),
      ];
      this.dawn = [
        R(-96, -118, 24, 130, 19, 80, 21, 10, 110, 0.8, 3.5, 42, 1.2, 0.22, 150, 0.9),
        R(104, -132, 18, 120, 22, 90, 22, 10, 120, 2.2, 4, 48, 0.3, 0.24, 160, 2.3),
        R(6, -232, 15, 230, 33, 130, 23, 14, 170, 1.1, 5, 62, 2.0, 0.26, 220, 0.2),
        R(-250, -300, 13, 230, 42, 150, 24, 17, 190, 0.2, 6, 74, 1.3, 0.25, 260, 1.4),
        R(270, -350, 20, 260, 50, 170, 25, 18, 210, 2.6, 7, 82, 0.7, 0.25, 280, 2.8),
        R(-30, -520, 10, 420, 62, 230, 26, 26, 290, 1.7, 9, 118, 2.3, 0.28, 360, 0.7),
        R(-520, -760, 8, 520, 80, 280, 27, 32, 360, 0.5, 12, 145, 1.0, 0.26, 460, 2.0),
        R(520, -820, 14, 520, 92, 300, 28, 34, 380, 2.0, 13, 150, 0.4, 0.26, 480, 0.6),
        R(0, -1200, 6, 1000, 118, 420, 29, 44, 540, 1.2, 15, 220, 1.9, 0.30, 640, 2.2),
        R(-900, -1700, 5, 1000, 140, 500, 30, 54, 640, 2.4, 18, 270, 0.7, 0.28, 820, 1.0),
        R(900, -1800, 9, 1100, 150, 520, 31, 56, 680, 0.8, 19, 280, 2.5, 0.28, 860, 2.7),
        R(-190, 60, 80, 170, 24, 90, 32, 10, 120, 0.3, 4, 50, 1.9, 0.2, 170, 1.1),
        R(190, 40, -66, 170, 26, 90, 33, 10, 130, 1.3, 4, 52, 0.9, 0.2, 180, 2.0),
      ];
      const hi = q.tier > 1, mid = q.tier === 1;
      this.meshHero = AZ.grid(hi ? 560 : 380, hi ? 90 : 60);
      this.meshRidge = AZ.grid(hi ? 260 : 170, hi ? 34 : 22);
      this.meshGround = AZ.grid(hi ? 220 : 150, hi ? 200 : 130);
      this.meshPatch = AZ.grid(hi ? 460 : 280, hi ? 460 : 280);
      this.meshPlume = AZ.grid(160, 10);
      this.shadow = AZ.depthMap(hi ? 2048 : 1536);
      this.lut = AZ.target(hi ? 256 : 192, hi ? 144 : 108, 'rgba16f');
      // relief on the hero slip face
      this.org = [-34, 0.6];
      this.size = [66, 33];
      this.simW = hi ? 1024 : mid ? 768 : 560;
      this.simH = hi ? 640 : mid ? 480 : 352;
      this.sim = AZ.pair(this.simW, this.simH, 'rgba16f');
      this.relief = AZ.target(this.simW, this.simH, 'rgba16f', { mip: true });
      this.carveT = AZ.target(this.simW, this.simH, 'rgba16f');
      this.kicks = [];
      this.carve = { t: -1, on: false, depth: 0.62 };
      this.margin = 0.045; // how far below the angle of repose sand keeps rolling
      this.energy = 0;
      this.pulses = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
      this.lutKey = '';
    }

    bake() {
      const gl = AZ.gl, p = this.pr;
      const once = (prog, size, h, o, fmt) => {
        const t = AZ.target(size, h || size, fmt || 'rgba8', Object.assign({ repeat: true, mip: true }, o));
        AZ.pass(prog, { uPx: [1 / size, 1 / (h || size)] }, t);
        t.mips();
        return t;
      };
      this.rip = once(p.ripple, 1024, 1024, { aniso: true });
      this.noise = once(p.noise, 256, 256, {});
      this.milky = once(p.milky, 2048, 512, { mip: false });
      this.moonT = once(p.moon, 256, 256, { repeat: false });
      // stars
      const raw = atob(AZ.STARS), n = raw.length / 6, bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      const extra = this.q.tier > 1 ? 7000 : 3500;
      this.starN = n + extra;
      this.starVao = gl.createVertexArray();
      gl.bindVertexArray(this.starVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      const f = new Float32Array(this.starN * 4), dv = new DataView(bytes.buffer);
      for (let i = 0; i < n; i++) {
        f[i * 4] = dv.getUint16(i * 6, true) / 65535;
        f[i * 4 + 1] = dv.getInt16(i * 6 + 2, true) / 32767;
        f[i * 4 + 2] = bytes[i * 6 + 4] / 255;
        f[i * 4 + 3] = bytes[i * 6 + 5] / 255;
      }
      // Below naked-eye brightness the catalogue ends; a seeded field, denser along the Milky Way, carries on.
      for (let i = 0, k = 0; i < extra; k++) {
        const h = (j) => M.hash(k * 3.17 + j * 91.7);
        const ra = h(1), sd = h(2) * 2 - 1, cd = Math.sqrt(1 - sd * sd), a = ra * 2 * Math.PI;
        const gb = Math.abs(-0.867666149 * cd * Math.cos(a) - 0.1980763734 * cd * Math.sin(a) + 0.4559837762 * sd);
        if (h(3) > 0.22 + 0.9 * Math.exp(-gb * gb * 22)) continue;
        const j = (n + i) * 4;
        f[j] = ra; f[j + 1] = Math.asin(sd) / (Math.PI / 2); f[j + 2] = (5.5 + 1.5 * Math.sqrt(h(4)) + 1.6) / 8; f[j + 3] = 0.2 + 0.5 * h(5);
        i++;
      }
      gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
    }

    /* Hero slip face on the CPU, mirroring the shader, for pointer picking. */
    slip(s, w, r) {
      r = r || this.night[0];
      const e = s / r.b[0];
      const H = r.b[1] * Math.pow(Math.max(1 - e * e, 0), r.c[3]) * (1 + r.e[0] * Math.sin(r.e[1] * s + r.e[2]));
      const c = r.c[0] * Math.sin(r.c[1] * s + r.c[2]) + r.d[0] * Math.sin(r.d[1] * s + r.d[2]);
      const a = H - w * TAN_R, y = 0.5 * (a + Math.sqrt(a * a + 1.3));
      return [r.a[0] + r.a[2] * s - r.a[3] * (c + w), y - 0.3, r.a[1] + r.a[3] * s + r.a[2] * (c + w)];
    }
    pick(ro, rd) {
      // Newton on the two ray-perpendicular residuals.
      const u = M.norm(M.cross(rd, [0, 1, 0])), v = M.cross(u, rd);
      const res = (s, w) => { const d = M.sub(this.slip(s, w), ro); return [M.dot(d, u), M.dot(d, v), M.dot(d, rd)]; };
      let best = null;
      for (const [s0, w0] of [[0, 12], [-18, 14], [18, 10]]) {
        let s = s0, w = w0;
        for (let i = 0; i < 14; i++) {
          const f = res(s, w), e = 0.05, fs = res(s + e, w), fw = res(s, w + e);
          const a = (fs[0] - f[0]) / e, b = (fw[0] - f[0]) / e, c = (fs[1] - f[1]) / e, d = (fw[1] - f[1]) / e, det = a * d - b * c;
          if (Math.abs(det) < 1e-6) break;
          s -= M.clamp((d * f[0] - b * f[1]) / det, -12, 12);
          w -= M.clamp((a * f[1] - c * f[0]) / det, -12, 12);
        }
        const f = res(s, w);
        if (Math.hypot(f[0], f[1]) < 0.05 && f[2] > 0 && w > -0.2 && (!best || f[2] < best[2])) best = [s, w, f[2]];
      }
      return best;
    }

    /* Text as signed distance (R) and writing order (G). */
    setText(canvas) {
      if (this.text) this.text.free();
      this.text = AZ.texture(canvas.w, canvas.h, 'rgba8', { data: canvas.data });
    }
    bakeCarve(vp, box) {
      const h = this.night[0];
      AZ.pass(this.pr.carve, { uText: this.text, uTextVP: vp, uSize: this.size, uOrg: this.org, uBox: box, uA: h.a, uB: h.b, uC: h.c, uD: h.d, uE: h.e, uGround: [0, 0, 0] }, this.carveT);
    }
    clearSim() {
      const gl = AZ.gl;
      gl.clearColor(0, 0, 0, 0);
      for (const t of [this.sim.read, this.sim.write]) { t.bind(); gl.clear(gl.COLOR_BUFFER_BIT); }
      this.lit = null;
    }
    stepSim(dt, o) {
      o = o || {};
      const b = o.brush, k = o.kick, c = this.carve;
      AZ.pass(this.pr.sim, {
        uS: this.sim.read, uCarve: this.carveT, uPx: [1 / this.simW, 1 / this.simH], uSize: this.size, uOrg: this.org,
        uCell: [this.size[0] / this.simW, this.size[1] / this.simH / COS_R],
        uDt: dt, uMargin: this.margin, uVel: 6.2, uSeed: (this.seed = ((this.seed || 0) + 1.37) % 97), uHeal: o.heal || 0,
        uBrush: b ? b.seg : [0, 0, 0, 0], uBrushP: b ? [b.r, b.depth, b.push, b.amt] : [1, 0, 0, 0],
        uKick: k || [0, 0, 1, 0], uCarveP: [c.t, c.depth, 0, c.on ? 1 : 0],
      }, this.sim.write);
      this.sim.swap(); this.lit = null;
    }
    // Old avalanche scars, so the face has a past.
    weather(n, seedStart) {
      for (let i = 0; i < n; i++) {
        const j = (seedStart || 0) + i;
        const kick = i % 5 === 0 && i < n * 0.7 ? [M.mix(-32, 30, M.hash(j * 1.3)), 0.8 + 6 * M.hash(j * 2.1), 0.7 + 1.6 * M.hash(j * 3.7), 0.05 + 0.05 * M.hash(j)] : null;
        this.stepSim(1 / 45, { kick });
      }
    }
    bakeRelief(env, time) {
      const h = this.night[0], T = [h.a[2], 0, h.a[3]], D = M.norm([-h.a[3], -TAN_R, h.a[2]]), N = M.norm([-h.a[3] * SIN_R, COS_R, h.a[2] * SIN_R]);
      const L = env.keyDir;
      if (this.lit && M.len(M.sub(L, this.lit)) < 4e-4) return; // nothing moved, neither sand nor moon
      this.lit = L.slice();
      AZ.pass(this.pr.relief, {
        uS: this.sim.read, uPx: [1 / this.simW, 1 / this.simH], uCell: [this.size[0] / this.simW, this.size[1] / this.simH / COS_R],
        uLoc: [M.dot(L, T), M.dot(L, D), Math.max(M.dot(L, N), 0.05)], uAmp: 1, uTime: time, uRoll: 1.9, uReach: 1.5 * this.simW / 1024, uNear: this.simW / 896,
      }, this.relief);
      this.relief.mips();
    }

    bakePatchRelief(heap, half, amp, env, target) {
      const L = env.keyDir, c = (2 * half) / heap.w;
      AZ.pass(this.pr.relief, { uS: heap, uPx: [1 / heap.w, 1 / heap.h], uCell: [c, c], uLoc: [L[0], L[2], Math.max(L[1], 0.012)], uAmp: amp, uTime: 0, uRoll: 0, uReach: 2.6 * heap.w / 1024, uNear: heap.w / 896 }, target);
      target.mips();
    }

    /* ------------------------------------------------------------ frame */
    updateSky(env) {
      const k = [env.moonDir, env.sunDir, env.sunI, env.moonI, env.glowA, env.glowB, env.dustM].map((v) => [].concat(v).map((x) => x.toFixed(4)).join()).join('|');
      if (k === this.lutKey) return;
      this.lutKey = k;
      AZ.pass(this.pr.lut, { uSunD: env.sunDir, uMoonD: env.moonDir, uSunI: env.sunI, uMoonI: env.moonI, uGlowA: env.glowA, uGlowB: env.glowB, uDustM: env.dustM }, this.lut);
    }
    ridgeU(r) { return { uA: r.a, uB: r.b, uC: r.c, uD: r.d, uE: r.e, uDens: r === this.night[0] ? [-2, r.b[0] * 0.98, 0.42, 0] : [0, r.b[0] * 0.995, 0.8, 0] }; }
    drawTerrain(prog, common, set, o) {
      const gl = AZ.gl;
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.enable(gl.CULL_FACE);
      prog.use(common);
      const base = prog.unit;
      gl.disable(gl.CULL_FACE);
      set.forEach((r, i) => {
        if (o.max && i >= o.max) return;
        const hero = r === this.night[0], mesh = hero ? this.meshHero : this.meshRidge;
        prog.unit = base;
        prog.set(this.ridgeU(r));
        prog.set({ uKind: 1, uReliefOn: hero && o.relief ? 1 : 0, uRel: [this.org[0], this.org[0] + this.size[0], this.org[1], this.org[1] + this.size[1]] });
        mesh.draw();
        prog.set({ uKind: 2, uReliefOn: 0 });
        mesh.draw();
      });
      if (!o.noGround) {
        prog.set({ uKind: 0, uReliefOn: o.patch ? 1 : 0, uRel: o.patch ? o.patch : [1e5, 1e5, 1, 0] });
        this.meshGround.draw();
        if (o.patch) { prog.set({ uKind: 3 }); this.meshPatch.draw(); }
      }
    }
    lightVP(env, focus, ext) {
      const L = env.keyDir, eye = M.add(focus, M.mul(L, 260));
      const v = M.lookAt(eye, focus, [0, 1, 0]);
      // The frustum hugs the ground: wide across the light, shallow along it.
      const hv = Math.max(ext * L[1] + 34, 40);
      return M.mul4(M.ortho(-ext, ext, -hv * 0.62, hv, 1, 620), v);
    }
    render(cam, env, time, o) {
      const gl = AZ.gl, set = o.scene === 'dawn' ? this.dawn : this.night, patch = o.patch || null;
      this.updateSky(env);
      const focus = o.scene === 'dawn' ? [0, 0, -30] : [-4, 4, -44], ext = o.scene === 'dawn' ? 150 : 118;
      const lvp = this.lightVP(env, focus, ext), gnd = o.scene === 'dawn' ? [0.5, 30, 0] : [0.95, 46, 0.12];
      // shadow map: the dunes stand still, so it is redrawn only when the light turns
      const cast = this.cast && this.cast.scene === o.scene && M.len(M.sub(env.keyDir, this.cast.L)) < 2e-4;
      if (!cast) {
        this.cast = { scene: o.scene, L: env.keyDir.slice(), vp: lvp };
        this.shadow.bind();
        gl.colorMask(false, false, false, false);
        gl.clearDepth(1);
        gl.depthMask(true);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(2.2, 3);
        this.drawTerrain(this.pr.depth, { uVP: lvp, uGrid: [0, -20, 1.2, 2600], uGround: gnd, uReliefH: this.noise, uReliefAmp: 0 }, set, { max: o.scene === 'dawn' ? 4 : 3, noGround: true });
        gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.colorMask(true, true, true, true);
      }

      o.target.bind();
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const wd = env.wind;
      const common = {
        uVP: cam.vp, uCam: cam.pos, uGrid: [0, o.scene === 'dawn' ? 0 : -20, 1.2, 2600], uGround: gnd, uL: env.keyDir, uKey: env.key, uAmbS: env.ambS, uAmbG: env.ambG,
        uAlb: env.alb, uAlb2: env.alb2, uGlow: env.glow, uGlowD: env.glowD, uWind: wd, uTime: time, uFogD: env.fogD, uFogH: env.fogH, uFogGain: env.fogGain, uRipAmt: env.ripple, uGlit: env.glitter,
        uDust: env.dust, uNightDesat: env.desat, uHeapA: env.heap, uSky: this.lut, uRip: this.rip, uNoise: this.noise, uRelief: patch ? patch.relief : this.relief, uReliefH: patch ? patch.height : this.noise,
        uReliefAmp: patch ? patch.amp : 0, uShadow: this.shadow, uLightVP: this.cast.vp, uShadowSoft: env.shadowSoft, uPulse: [].concat(...this.pulses),
      };
      this.drawTerrain(this.pr.terrain, common, set, { relief: o.scene !== 'dawn', patch: patch ? patch.rect : null });

      // sky behind everything
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(false);
      this.drawSky(cam, env, time);
      // spindrift and airborne dust
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (env.plume > 0.01) {
        const list = o.scene === 'dawn' ? [set[0], set[1], set[2]] : [set[0], set[1], set[2], set[3]];
        list.forEach((r, i) => {
          for (let k = 0; k < (i ? 1 : 3); k++) {
            const span = Math.min(r.b[0] * 0.75, 110);
            this.pr.plume.use(Object.assign(this.ridgeU(r), { uVP: cam.vp, uGround: gnd, uTime: time + k * 13.7, uPl: [-span, span, (i ? 13 : 6.5) + k * 2.5, 0.35 + k * 0.5], uNoise: this.noise, uCam: cam.pos, uL: env.keyDir, uKey: env.key, uAmbS: env.ambS, uAmt: env.plume * (i ? 0.8 : 0.72) }));
            this.meshPlume.draw();
          }
        });
      }
      if (env.motes > 0.01) {
        gl.blendFunc(gl.ONE, gl.ONE);
        this.pr.mote.use({ uVP: cam.vp, uCam: cam.pos, uTime: time, uPxS: cam.pxS, uAmt: env.motes, uBox: [26, 12, 26], uWind: wd, uCol: M.add(M.mul(env.key, 0.5), env.ambS) });
        gl.bindVertexArray(AZ.vao0);
        gl.drawArrays(gl.POINTS, 0, this.q.tier > 1 ? 900 : 450);
      }
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.depthFunc(gl.LESS);
    }
    drawSky(cam, env, time) {
      const gl = AZ.gl;
      const mr = M.norm(M.cross(env.moonDir, [0, 1, 0])), mu = M.cross(mr, env.moonDir);
      const S = AZ.skyMatrices(env.lst, 20, env.facing);
      // the triangle sits on the far plane
      gl.depthRange(1, 1);
      this.pr.sky.use({
        uIVP: cam.ivp, uSky: this.lut, uMilky: this.milky, uMoonT: this.moonT, uNoise: this.noise, uGal: S.gal, uMoonD: env.moonDir, uMoonR: mr, uMoonU: mu,
        uSunD: env.sunDir, uMoonC: env.moonC, uSunC: env.sunC, uMoonS: env.moonSize, uMilkyI: env.milky, uCloud: env.cloud, uTime: time, uCloudLit: env.cloudLit, uCloudAmb: env.cloudAmb,
      });
      AZ.quad();
      if (env.stars > 0.01) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        this.pr.star.use({ uVP: cam.vp, uEq: S.eq, uCam: cam.pos, uTime: time, uPxS: cam.pxS / 1500, uGain: env.stars });
        gl.bindVertexArray(this.starVao);
        gl.drawArrays(gl.POINTS, 0, this.starN);
        gl.disable(gl.BLEND);
      }
      gl.depthRange(0, 1);
    }
  }
  AZ.Desert = Desert;

  /* Equatorial and galactic frames for a site latitude, sidereal time (hours)
     and compass bearing of the view (degrees). */
  AZ.skyMatrices = function (lst, lat, facing) {
    const t = (lst * Math.PI) / 12, p = (lat * Math.PI) / 180, a = (facing * Math.PI) / 180;
    // equatorial unit vector -> east, north, up
    const E = [-Math.sin(t), Math.cos(t), 0];
    const N = [-Math.sin(p) * Math.cos(t), -Math.sin(p) * Math.sin(t), Math.cos(p)];
    const U = [Math.cos(p) * Math.cos(t), Math.cos(p) * Math.sin(t), Math.sin(p)];
    const row = (i) => [E[i] * Math.cos(a) - N[i] * Math.sin(a), U[i], -(E[i] * Math.sin(a) + N[i] * Math.cos(a))];
    const c0 = row(0), c1 = row(1), c2 = row(2);
    const eq = new Float32Array([c0[0], c0[1], c0[2], 0, c1[0], c1[1], c1[2], 0, c2[0], c2[1], c2[2], 0, 0, 0, 0, 1]);
    // J2000 equatorial -> galactic rows
    const g = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.44482963, 0.7469822445], [-0.867666149, -0.1980763734, 0.4559837762]];
    const gal = new Float32Array(16);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) gal[c * 4 + r] = g[r][0] * eq[c] + g[r][1] * eq[4 + c] + g[r][2] * eq[8 + c];
    gal[15] = 1;
    return { eq, gal };
  };
})();
