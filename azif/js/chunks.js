/* Azif: GLSL shared by every scene. */
(function () {
  'use strict';
  const AZ = window.AZ;
  const G = (AZ.G = {});

  G.noise = `
const float PI=3.14159265;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 h32(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float vn3(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
float sat(float x){return clamp(x,0.,1.);}
vec3 sat(vec3 x){return clamp(x,0.,1.);}
`;

  // Single scattering atmosphere (Rayleigh + dusty Mie + ozone), used to bake the sky table.
  G.atmosphere = `
const float Re=6371.,Ra=6461.;
const vec3 bR=vec3(5.802,13.558,33.1)*1e-3,bO=vec3(.650,1.881,.085)*1e-3;
vec2 rsi(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,q=b*b-c;if(q<0.)return vec2(1e6,-1e6);q=sqrt(q);return vec2(-b-q,-b+q);}
vec3 dens(float h){return vec3(exp(-h/8.),exp(-h/1.3),max(0.,1.-abs(h-25.)/15.));}
vec3 scatter(vec3 rd,vec3 sun,float bM){
  vec3 ro=vec3(0.,Re+.35,0.);
  float tm=rsi(ro,rd,Ra).y;vec2 g=rsi(ro,rd,Re);if(g.x>0.)tm=min(tm,g.x);
  float mu=dot(rd,sun),gg=.76;
  float pR=.0596831*(1.+mu*mu),pM=.1193662*((1.-gg*gg)*(1.+mu*mu))/((2.+gg*gg)*pow(1.+gg*gg-2.*gg*mu,1.5));
  vec3 od=vec3(0.),sR=vec3(0.),sM=vec3(0.);float t0=0.;const int N=26;
  for(int i=0;i<N;i++){
    float t1=tm*pow((float(i)+1.)/float(N),2.2),dt=t1-t0,t=.5*(t0+t1);t0=t1;
    vec3 p=ro+rd*t,d=dens(length(p)-Re)*dt;od+=d*.5;
    float b=dot(p,sun),pr=sqrt(max(dot(p,p)-b*b,0.));
    float lit=b>0.?1.:smoothstep(Re-9.,Re+9.,pr);
    if(lit>0.){
      float ts=rsi(p,sun,Ra).y;vec3 ol=vec3(0.);float s0=0.;
      for(int j=0;j<7;j++){float s1=ts*pow((float(j)+1.)/7.,1.5);ol+=dens(max(length(p+sun*.5*(s0+s1))-Re,0.))*(s1-s0);s0=s1;}
      vec3 q=od+ol,a=exp(-(bR*q.x+vec3(bM*1.11)*q.y+bO*q.z))*lit;
      sR+=d.x*a;sM+=d.y*a;
    }
    od+=d*.5;
  }
  return sR*bR*pR+sM*bM*pM;
}
// Direction <-> table coordinates, denser near the horizon.
vec2 dir2lut(vec3 d){float e=asin(clamp(d.y,-1.,1.))/1.5707963;return vec2(atan(d.x,-d.z)/6.2831853+.5,.5+.5*sign(e)*sqrt(abs(e)));}
vec3 lut2dir(vec2 u){float v=u.y*2.-1.,e=sign(v)*v*v*1.5707963,a=(u.x-.5)*6.2831853;return vec3(sin(a)*cos(e),sin(e),-cos(a)*cos(e));}
`;

  G.lut = `
uniform sampler2D uSky;
vec3 skyLut(vec3 d){float e=asin(clamp(d.y,-1.,1.))/1.5707963;return texture(uSky,vec2(atan(d.x,-d.z)/6.2831853+.5,.5+.5*sign(e)*sqrt(abs(e)))).rgb;}
`;

  // Dune ridge: a sinuous crest, a slip face at the angle of repose, a long windward back.
  G.ridge = `
const float TAN_R=.637; // tan(32.5 deg)
uniform vec4 uA,uB,uC,uD,uE;
uniform vec3 uGround; // amplitude near, amplitude far, offset
float groundH(vec2 p){
  float d=length(p-vec2(0.,-20.));
  float h=(vn(p*.043)-.5)*uGround.x+(vn(p*.12+7.)-.5)*uGround.x*.35;
  h+=(vn(p*.0052+3.)-.45)*uGround.y*smoothstep(120.,900.,d);
  return h+uGround.z;
}
void crest(float s,out float H,out float c){
  float e=s/uB.x;
  H=uB.y*pow(max(1.-e*e,0.),uC.w)*(1.+uE.x*sin(uE.y*s+uE.z));
  c=uC.x*sin(uC.y*s+uC.z)+uD.x*sin(uD.y*s+uD.z);
}
vec3 slipP(float s,float w){
  float H,c;crest(s,H,c);
  float a=H-w*TAN_R,y=.5*(a+sqrt(a*a+1.3));
  vec2 b=uA.xy+uA.zw*s+vec2(-uA.w,uA.z)*(c+w);
  return vec3(b.x,y-.30,b.y);
}
vec3 stossP(float s,float w){
  float H,c;crest(s,H,c);
  float t=clamp(w/uB.z,0.,1.),q=1.-t;
  vec2 b=uA.xy+uA.zw*s+vec2(-uA.w,uA.z)*(c*q*q-w);
  float y=H*pow(q,1.5)*(1.+.42*t);
  y+=uD.w*H*(vn(b*.045+uB.w)-.5)*t*q*3.;
  return vec3(b.x,y-.35*t-.25,b.y);
}
`;

  G.shadow = `
uniform sampler2DShadow uShadow;uniform mat4 uLightVP;uniform float uShadowSoft;
float shadowAt(vec3 P,vec3 N,float rnd){
  vec4 q=uLightVP*vec4(P+N*.22,1.);vec3 c=q.xyz*.5+.5;
  if(any(lessThan(c.xy,vec2(.002)))||any(greaterThan(c.xy,vec2(.998)))||c.z>1.)return 1.;
  float a=rnd*6.2831853,s=0.;
  for(int i=0;i<8;i++){float f=(float(i)+.5)/8.,r=sqrt(f)*uShadowSoft,t=a+float(i)*2.3999632;
    s+=texture(uShadow,vec3(c.xy+vec2(cos(t),sin(t))*r,c.z-.0006));}
  vec2 e=smoothstep(.5,.42,abs(c.xy-.5));
  return mix(1.,s/8.,e.x*e.y);
}
`;
})();
