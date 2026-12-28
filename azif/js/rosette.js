/* Azif: the rosette as a wave field, with the visitor's name at its heart.
   One source for the plate, the desert and the poster. */
(function () {
  'use strict';
  const AZ = window.AZ, G = AZ.G;

  // u is a sum of N-fold standing waves; its gradient is exact, so lines keep one width.
  G.rosette = `
uniform vec4 uW[14];uniform int uC;uniform float uN;
uniform sampler2D uText;uniform vec4 uTb; // medallion radius, half width, half height, distance per texture unit
const float RIM=.958;
vec3 star(vec2 p,float k,float ph){vec3 s=vec3(0.);int h=int(uN*.5+.5);
  for(int j=0;j<8;j++){if(j>=h)break;float a=ph+float(j)*6.2831853/uN;vec2 d=vec2(cos(a),sin(a));float q=k*dot(p,d);s+=vec3(cos(q),-sin(q)*k*d);}
  return s/float(h);}
vec3 field(vec2 p){vec3 u=vec3(0.);for(int i=0;i<14;i++){if(i>=uC)break;u+=uW[i].y*star(p,uW[i].x,uW[i].z);}return u;}
// Signed distance to the written name, positive inside a stroke.
float nameSd(vec2 p){vec2 u=p/uTb.yz*.5+.5,m=max(-u,u-1.);float o=max(max(m.x,m.y),0.);vec2 t=(texture(uText,clamp(u,0.,1.)).rg-.5)*2.*uTb.w;
  return mix(t.x,t.y*8.,smoothstep(.75,.95,abs(t.x)/uTb.w))-o*uTb.y*2.;}
// Distance to the nearest line of the drawing: standing waves, rim and medallion ring. The waves
// live between the two rings and run up to their crests, so every line lands on a ring.
float lines(vec2 p,float r,vec3 u){
  float d=abs(u.x)/sqrt(dot(u.yz,u.yz)+2.2);
  if(r>RIM||(uTb.x>0.&&r<uTb.x))d=9.;
  if(uTb.x>0.)d=min(d,abs(r-uTb.x));
  return min(d,abs(r-RIM));}
`;

  // R: the displacement the plate feels.
  const FIELD_FS = G.noise + G.rosette + `
in vec2 vUv;out vec4 o;
void main(){vec2 p=vUv*2.-1.;float r=length(p);vec3 u=field(p);
  float v=u.x*mix(1.,clamp((RIM-r)*22.,-1.,1.),smoothstep(RIM-.07,RIM-.03,r));
  if(uTb.x>0.){float k=clamp((r-uTb.x)*18.,-1.,1.);
    v=r>uTb.x?v*k:(1.-exp(-max(-nameSd(p)-.001,0.)*13.))*-k*1.25;}
  o=vec4(v,0.,0.,1.);}`;

  // What stays the same for one name. R: distance to the drawing, G: into the letters, B: the grain of the sand.
  const LINES_FS = G.noise + G.rosette + `
in vec2 vUv;out vec4 o;uniform float uHalf;
void main(){vec2 p=(vUv*2.-1.)*uHalf;float r=length(p),d=lines(p,r,field(p));
  // a ring of rays outside the rim, as on an illuminated page
  float a=atan(p.y,p.x),m=uN*2.;float ca=abs(fract(a*m/6.2831853+.5)-.5)*6.2831853/m*r;
  d=min(d,length(vec2(ca,max(max(1.018-r,r-(1.080+.045*cos(a*uN))),0.))));
  float n=vn(p*9.+3.)*.6+vn(p*23.)*.3+vn(p*51.)*.1;
  o=vec4(d,uTb.x>0.&&r<uTb.x?nameSd(p):-1.,n,1.);}`;

  // Ridges heaped along the lines, then taken away again by the wind.
  const HEAP_FS = G.noise + `
in vec2 vUv;out vec4 o;uniform sampler2D uLines;uniform float uHalf,uWidth,uGone;uniform vec2 uWind;
void main(){vec3 k=texture(uLines,vUv).rgb;float n=k.b;
  float front=dot((vUv*2.-1.)*uHalf,uWind)*.42+n*.95+.05;    // the windward side goes first
  float g=smoothstep(0.,.42,uGone*1.75-front);
  float t=k.r/(uWidth*(.90+.25*n)*(1.+g*2.6));
  float h=.5*((1.-t)+sqrt((1.-t)*(1.-t)+.045))-.5*(sqrt((1.-2.4)*(1.-2.4)+.045)+(1.-2.4))*smoothstep(1.,2.4,t);
  h=max(h,0.)*smoothstep(3.2,1.3,t);
  if(k.g>-.9){float s=k.g+(n-.5)*.004,q=sat((s+.004+g*.01)/(.020+g*.05));h=max(h,(1.-(1.-q)*(1.-q))*1.22);}
  h*=(1.-g)*(.86+.28*n);
  o=vec4(h,0.,g,1.);}`;

  class Rosette {
    constructor(q) {
      this.q = q;
      this.pf = AZ.program('field', null, FIELD_FS);
      this.pl = AZ.program('lines', null, LINES_FS);
      this.ph = AZ.program('heap', null, HEAP_FS);
      this.fieldT = AZ.target(q.tier > 1 ? 640 : 512, q.tier > 1 ? 640 : 512, 'rgba16f');
      this.blank = AZ.texture(1, 1, 'rgba8', { data: new Uint8Array([0, 0, 0, 255]) });
    }
    // The name as handwriting for the medallion; null keeps the centre open.
    setName(word) {
      if (this.nameT) { this.nameT.free(); this.nameT = null; }
      if (!word) return;
      const f = AZ.wordField(word, { w: 512, h: 256, font: '"Reem Kufi Azif"', fill: 0.86, spread: 16, order: false });
      this.nameT = AZ.texture(f.w, f.h, 'rgba8', { data: f.data });
      const u = 0.82 / Math.hypot(f.ink[0], f.ink[1]); // the ink box touches a circle just inside the ring
      this.box = [0.475, (f.w * u) / 2, (f.h * u) / 2, 16 * u];
    }
    uniforms(s) {
      const w = new Float32Array(56);
      s.waves.forEach((v, i) => w.set(v, i * 4));
      return { uW: w, uC: s.waves.length, uN: s.n, uText: this.nameT || this.blank, uTb: this.nameT ? this.box : [0, 1, 1, 1] };
    }
    bakeField(s) {
      AZ.pass(this.pf, this.uniforms(s), this.fieldT);
      return this.fieldT;
    }
    /* The drawing as a patch of desert: draw() once for a name, blow() whenever the wind has moved.
       half is the half width of the patch, in units of the rosette's radius. */
    sheet(size, half) {
      const t = (o) => AZ.target(size, size, 'rgba16f', o), lines = t(), heap = t(), rel = t({ mip: true });
      return { size, half, lines, heap, rel, free() { lines.free(); heap.free(); rel.free(); } };
    }
    draw(sheet, s) { AZ.pass(this.pl, Object.assign(this.uniforms(s), { uHalf: sheet.half }), sheet.lines); }
    blow(sheet, gone, wind) { AZ.pass(this.ph, { uLines: sheet.lines, uHalf: sheet.half, uWidth: 0.0235, uGone: gone, uWind: wind }, sheet.heap); }
  }
  AZ.Rosette = Rosette;
})();
