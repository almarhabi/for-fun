/* Azif: the rosette as a wave field. One source for the plate, the desert and the poster. */
(function () {
  'use strict';
  const AZ = window.AZ, G = AZ.G;

  // u is a sum of N-fold standing waves; its gradient is exact, so lines keep one width.
  G.rosette = `
uniform vec4 uW[14];uniform int uC;uniform float uN;
vec3 star(vec2 p,float k,float ph){vec3 s=vec3(0.);int h=int(uN*.5+.5);
  for(int j=0;j<8;j++){if(j>=h)break;float a=ph+float(j)*6.2831853/uN;vec2 d=vec2(cos(a),sin(a));float q=k*dot(p,d);s+=vec3(cos(q),-sin(q)*k*d);}
  return s/float(h);}
vec3 field(vec2 p){vec3 u=vec3(0.);for(int i=0;i<14;i++){if(i>=uC)break;u+=uW[i].y*star(p,uW[i].x,uW[i].z);}return u;}
float nodal(vec2 p){vec3 u=field(p);return abs(u.x)/sqrt(dot(u.yz,u.yz)+2.2);}
`;

  // R: field, G: distance to the nearest nodal line (disc units), B: |u| softened toward the rim.
  const FIELD_FS = G.noise + G.rosette + `
in vec2 vUv;out vec4 o;uniform float uHalf;
void main(){vec2 p=(vUv*2.-1.)*uHalf;float r=length(p);vec3 u=field(p);
  float d=abs(u.x)/sqrt(dot(u.yz,u.yz)+2.2);
  float rim=abs(r-.965);d=mix(d,9.,smoothstep(.925,.94,r));d=min(d,rim);
  o=vec4(u.x,d,min(1.,abs(u.x)*1.2+.02),r);}`;

  // Ridges heaped along the nodal lines, then taken away again by the wind.
  const HEAP_FS = G.noise + G.rosette + `
in vec2 vUv;out vec4 o;uniform float uHalf,uWidth,uGone,uGrow,uTime;uniform vec2 uWind;
void main(){vec2 p=(vUv*2.-1.)*uHalf;float r=length(p);vec3 u=field(p);
  float d=abs(u.x)/sqrt(dot(u.yz,u.yz)+2.2);
  d=mix(d,9.,smoothstep(.925,.94,r));d=min(d,abs(r-.965));
  // a ring of rays outside the rim, as on an illuminated page
  float a=atan(p.y,p.x),m=uN*2.;float ca=abs(fract(a*m/6.2831853+.5)-.5)*6.2831853/m*r;
  float ray=max(ca,max(1.012-r,r-(1.085+.045*cos(a*uN))));d=min(d,max(ray,0.)+.35*step(r,1.0));
  float n=vn(p*9.+3.)*.6+vn(p*23.)*.3+vn(p*51.)*.1;
  float w=uWidth*(.90+.25*n);
  float front=dot(p,uWind)*.42+n*.95+.05;                    // the windward side goes first
  float g=smoothstep(0.,.42,uGone*1.75-front);
  float t=d/(w*(1.+g*2.6));
  float h=.5*((1.-t)+sqrt((1.-t)*(1.-t)+.045))-.5*(sqrt((1.-2.4)*(1.-2.4)+.045)+(1.-2.4))*smoothstep(1.,2.4,t);
  h=max(h,0.)*smoothstep(3.2,1.3,t);
  h*=(1.-g)*(.86+.28*n)*smoothstep(0.,.25,uGrow-r*.55+n*.12);
  o=vec4(h,0.,g,1.);}`;

  class Rosette {
    constructor(q) {
      this.q = q;
      this.pf = AZ.program('field', null, FIELD_FS);
      this.ph = AZ.program('heap', null, HEAP_FS);
      this.half = 1.0;
      this.fieldT = AZ.target(512, 512, 'rgba16f');
    }
    uniforms(s) {
      const w = new Float32Array(56);
      s.waves.forEach((v, i) => w.set(v, i * 4));
      return { uW: w, uC: s.waves.length, uN: s.n };
    }
    bakeField(s, half) {
      this.half = half;
      AZ.pass(this.pf, Object.assign(this.uniforms(s), { uHalf: half }), this.fieldT);
      return this.fieldT;
    }
    bakeHeap(s, half, o, target) {
      AZ.pass(this.ph, Object.assign(this.uniforms(s), { uHalf: half, uWidth: o.width, uGone: o.gone || 0, uGrow: o.grow == null ? 9 : o.grow, uTime: o.time || 0, uWind: o.wind || [0.7, 0.7] }), target);
    }
  }
  AZ.Rosette = Rosette;
})();
