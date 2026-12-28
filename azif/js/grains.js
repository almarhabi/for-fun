/* Azif: sand under a lens. Every grain is a traced quartz pebble (two refractions and
   absorption), and all of them are coupled oscillators that can fall into step. */
(function () {
  'use strict';
  const AZ = window.AZ, G = AZ.G, M = AZ.M;

  const VS = G.noise + `
layout(location=0) in vec4 aP;layout(location=1) in vec4 aQ;layout(location=2) in vec4 aS;
uniform mat4 uVP;uniform vec3 uCam;
out vec3 vW;flat out vec3 vC;flat out mat3 vRot;flat out vec3 vRad;flat out vec4 vS;
void main(){
  vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  vec3 c=aP.xyz;float R=aP.w*1.22;vec3 f=c-uCam;float d=length(f);f/=d;
  vec3 r=normalize(cross(f,vec3(0.,1.,0.))),u=cross(r,f);
  float k=R*d/sqrt(max(d*d-R*R,.01));
  vW=c+(r*q.x+u*q.y)*k;vC=c;vS=aS;
  vec4 z=aQ;vRot=mat3(1.-2.*(z.y*z.y+z.z*z.z),2.*(z.x*z.y+z.w*z.z),2.*(z.x*z.z-z.w*z.y),2.*(z.x*z.y-z.w*z.z),1.-2.*(z.x*z.x+z.z*z.z),2.*(z.y*z.z+z.w*z.x),2.*(z.x*z.z+z.w*z.y),2.*(z.y*z.z-z.w*z.x),1.-2.*(z.x*z.x+z.y*z.y));
  vec3 h=h32(vec2(aS.x*917.,3.));vRad=aP.w*vec3(.86+.30*h.x,.80+.24*h.y,.88+.28*h.z);
  gl_Position=uVP*vec4(vW,1.);
}`;

  const FS = G.noise + `
in vec3 vW;flat in vec3 vC;flat in mat3 vRot;flat in vec3 vRad;flat in vec4 vS;
layout(location=0) out vec4 o;layout(location=1) out vec4 oC;
uniform vec3 uCam,uL,uKey,uSkyC,uWarm;uniform vec4 uFocus;uniform float uSync,uTime,uGlow,uEdge;uniform mat4 uVP;
vec3 Fc[5];float Fh[5];
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float rho(vec3 n){float r=1.03;for(int i=0;i<5;i++){float d=dot(n,Fc[i]);if(d>.2)r=smin(r,Fh[i]/d,.10);}
  return r+(vn3(n*2.1+vS.x*40.)-.5)*.13+(vn3(n*6.+vS.x*70.)-.5)*.035;}
vec3 env(vec3 d,float ro){
  float m=sat(dot(d,uL)),up=smoothstep(-.30,.45,d.y);
  vec3 c=mix(uWarm,uSkyC,up);
  c+=uKey*(pow(m,mix(420.,16.,ro))*mix(6.,.75,ro)+pow(m,5.)*.10);
  float b=sat(dot(d,normalize(vec3(.75,.25,-.35))));c+=vec3(.30,.42,.70)*pow(b,mix(60.,10.,ro))*mix(.9,.22,ro);
  return c;}
void main(){
  for(int i=0;i<5;i++){vec3 h=h32(vec2(vS.x*331.+float(i)*7.7,float(i)*3.1+1.));float z=h.x*2.-1.,a=h.y*6.2831853;Fc[i]=vec3(sqrt(1.-z*z)*vec2(cos(a),sin(a)),z);Fh[i]=.70+.24*h.z;}
  vec3 rdw=normalize(vW-uCam);
  vec3 ro=(uCam-vC)*vRot/vRad,rd=rdw*vRot/vRad; // unit-sphere space, t stays in world units
  float A=dot(rd,rd),B=dot(ro,rd),C0=dot(ro,ro),R=1.,t=0.,D=0.;vec3 n=vec3(0.);
  float tm=-B/A,ml=length(ro+rd*tm);
  for(int k=0;k<4;k++){D=B*B-A*(C0-R*R);t=D>0.?(-B-sqrt(D))/A:tm;n=normalize(ro+rd*t);R=rho(n);}
  float ed=(R-ml),aa=fwidth(ml)*1.1;float cov=smoothstep(-aa,aa,ed);
  if(uEdge>.5?(cov<.01||cov>=.995):cov<.995)discard; // solid interior first, soft rims after
  vec3 p=ro+rd*t;
  // surface normal from the radius function, then back to world space
  vec3 T=normalize(cross(n,abs(n.y)<.9?vec3(0,1,0):vec3(1,0,0))),Bt=cross(n,T);float e=.05;
  float r0=rho(n),ra=rho(normalize(n+T*e)),rb=rho(normalize(n+Bt*e));
  vec3 nl=normalize(n*r0-T*(ra-r0)/e-Bt*(rb-r0)/e);
  float pit=vn3(p*17.+vS.x*9.),pt2=vn3(p*41.+3.);
  nl=normalize(nl+(vec3(vn3(p*23.),vn3(p*23.+7.),vn3(p*23.+13.))-.5)*mix(.10,.42,vS.z));
  vec3 N=normalize(vRot*(nl/vRad));float nv=sat(-dot(N,rdw));
  // kinds of sand
  float kd=vS.y;vec3 ab;float milk=.10;
  if(kd<.46){ab=mix(vec3(.10,.42,1.15),vec3(.16,.62,1.75),vS.w);}          // iron-stained quartz: honey to ember
  else if(kd<.70){ab=vec3(.10,.13,.17);milk=.05;}                            // clear quartz
  else if(kd<.80){ab=vec3(.10,.46,.42);}                                     // rose
  else if(kd<.89){ab=vec3(.16,.20,.27);milk=.75;}                            // milky
  else if(kd<.94){ab=vec3(1.9,1.8,1.6);}                                     // heavy dark minerals
  else if(kd<.975){ab=vec3(.35,1.9,2.1);}                                    // garnet
  else{ab=vec3(1.05,.25,.95);}                                               // olivine
  float rough=mix(.25,.85,vS.z);
  float F=.045+.955*pow(1.-nv,5.);
  vec3 refl=env(reflect(rdw,N),rough);
  // in through the front, out through the back
  vec3 Ti=refract(rdw,N,.649);vec3 li=Ti*vRot/vRad;
  float a2=dot(li,li),b2=dot(p,li),c2=dot(p,p)-R*R*1.0;float tt=max((-b2+sqrt(max(b2*b2-a2*c2,0.)))/a2,.02);
  vec3 q=p+li*tt,qn=normalize(q);vec3 Nq=normalize(vRot*(qn/vRad));
  vec3 To=refract(Ti,-Nq,1.54);float path=tt/max(vRad.x,.001);
  if(dot(To,To)<.01){vec3 Tr=reflect(Ti,-Nq);To=normalize(Tr+Nq*.25);path*=1.7;}
  float veil=0.;vec3 m1=mix(p,q,.33),m2=mix(p,q,.66);
  veil=smoothstep(.50,.78,vn3(m1*3.1+vS.x*50.))*.6+smoothstep(.52,.80,vn3(m2*5.+vS.x*20.))*.5;
  float speck=smoothstep(.80,.90,vn3(m2*9.+vS.x*33.));
  vec3 ex=exp(-ab*path*1.25);
  vec3 trans=env(To,rough*.55+.12)*ex;
  float back=pow(sat(dot(rdw,uL)*.5+.5),3.);
  vec3 sc=(uKey*(.10+.42*back)*sat(.45+.55*dot(N,uL))+uWarm*1.5+uSkyC*.8)*sqrt(ex);
  vec3 body=mix(trans,sc*.85,sat(milk+veil*.55+(1.-nv)*.12*vS.z));
  body*=1.-.75*speck;
  // frosted skin catches light diffusely
  float df=sat(dot(N,uL));
  vec3 skin=(uKey*df*.34+uSkyC*(.5+.5*N.y)*1.1)*mix(vec3(1.),ex,.55)*(.55+.9*pit*pt2);
  vec3 c=mix(body+skin*mix(.25,.8,vS.z),refl,F);
  float spg=pow(sat(dot(reflect(rdw,normalize(N+(vec3(pit,pt2,vn3(p*31.))-.5)*.9)),uL)),70.);c+=uKey*spg*.9;
  // neighbours hide the light below the surface
  float ao=smoothstep(-1.9,.55,vC.y+N.y*vRad.x*.75);c*=mix(.05,1.,ao*ao);
  // the note: light that belongs to the vibration itself
  vec3 emb=mix(vec3(1.,.62,.28),vec3(1.,.80,.55),vS.w)*sqrt(ex);
  c+=emb*uGlow*pow(max(0.,sin(vS.x*0.+aPh()))*1.,3.)*(.35+.9*(1.-nv)+.9*veil)*ao;
  float z=dot(vC+0.*N-uCam,uFocus.xyz);float coc=(1.-uFocus.w/max(z,.2));
  float fg=smoothstep(26.,70.,z);c=mix(c,uSkyC*.35+uWarm*.10,fg);
  o=vec4(max(c,0.),cov);oC=vec4(coc,0.,0.,cov);
}`;

  const BG_FS = G.noise + `
in vec2 vUv;layout(location=0) out vec4 o;layout(location=1) out vec4 oC;uniform mat4 uIVP;uniform vec3 uL,uKey,uSkyC,uWarm;
void main(){vec4 h=uIVP*vec4(vUv*2.-1.,1.,1.),n=uIVP*vec4(vUv*2.-1.,-1.,1.);vec3 d=normalize(h.xyz/h.w-n.xyz/n.w);
  float m=sat(dot(d,uL));vec3 c=mix(uSkyC*.42+uWarm*.10,uSkyC*.22,smoothstep(-.05,.6,d.y));c+=uKey*(smoothstep(.9925,.9965,m)*1.1+pow(m,26.)*.05+pow(m,5.)*.016);
  o=vec4(c,1.);oC=vec4(.93,0.,0.,1.);}`;

  class Grains {
    constructor(q) {
      this.q = q;
      this.bg = AZ.program('gbg', null, BG_FS);
      this.pr = AZ.program('grain', VS.replace('void main(){', 'flat out float vPh;layout(location=3) in float aPhase;\nvoid main(){vPh=aPhase;'), FS.replace('vec3 Fc[5];', 'flat in float vPh;float aPh(){return vPh;}\nvec3 Fc[5];'));
      this.build(q.tier > 1 ? 1500 : q.tier === 1 ? 1050 : 760);
    }
    build(n) {
      const rnd = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(20231);
      // strewn along the view, denser near the eye, then relaxed so nothing overlaps much
      const p = [];
      const depth = 58, w0 = 9, w1 = 40;
      for (let i = 0; i < n; i++) {
        const u = Math.pow(rnd(), 1.35), z = 7 - depth * u, hw = M.mix(w0, w1, u), r = 0.78 + 0.5 * Math.pow(rnd(), 1.6);
        p.push([(rnd() * 2 - 1) * hw, -1.6 * rnd(), z, r]);
      }
      const bump = (x, z) => 0.7 * Math.sin(x * 0.21 + 1) * Math.cos(z * 0.17) + 0.35 * Math.sin(z * 0.43 + x * 0.3);
      for (let it = 0; it < 46; it++) {
        const cell = new Map(), key = (x, z) => Math.floor(x / 2.7) + ',' + Math.floor(z / 2.7);
        p.forEach((a, i) => { const k = key(a[0], a[2]); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i); });
        for (let i = 0; i < p.length; i++) {
          const a = p[i], cx = Math.floor(a[0] / 2.7), cz = Math.floor(a[2] / 2.7);
          for (let dx = -1; dx < 2; dx++) for (let dz = -1; dz < 2; dz++) {
            const l = cell.get(cx + dx + ',' + (cz + dz));
            if (l) for (const j of l) {
              if (j <= i) continue;
              const b = p[j], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], d = Math.hypot(x, y, z) || 0.01, m = (a[3] + b[3]) * 0.93 - d;
              if (m > 0) { const k = (m / d) * 0.42; a[0] -= x * k; a[1] -= y * k; a[2] -= z * k; b[0] += x * k; b[1] += y * k; b[2] += z * k; }
            }
          }
          const g = bump(a[0], a[2]);
          a[1] += (g - 0.35 - a[1]) * (a[1] > g ? 0.25 : 0.05);
          if (a[1] < g - 2.3) a[1] = g - 2.3;
        }
      }
      this.N = n;
      this.g = p.map((a, i) => {
        const q = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], l = Math.hypot(...q) || 1;
        return { p: a, q: q.map((v) => v / l), s: [rnd(), rnd(), rnd(), rnd()], ph: rnd() * 6.283, w: 1 + (rnd() - 0.5) * 0.9, i };
      });
      const gl = AZ.gl;
      this.buf = new Float32Array(n * 26);
      this.vao = gl.createVertexArray();
      gl.bindVertexArray(this.vao);
      this.vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.buf.byteLength, gl.DYNAMIC_DRAW);
      [0, 1, 2, 3].forEach((l) => { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); });
      gl.bindVertexArray(null);
      this.order = 0; this.clock = 0;
    }
    point(first) {
      const gl = AZ.gl, b = first * 52;
      gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      [[0, 4, 0], [1, 4, 16], [2, 4, 32], [3, 1, 48]].forEach(([l, c, o]) => gl.vertexAttribPointer(l, c, gl.FLOAT, false, 52, b + o));
    }
    /* Kuramoto: each grain keeps its own pace until the pull of the crowd wins. */
    step(dt, pull) {
      let x = 0, y = 0;
      const W = 2 * Math.PI * 0.62;
      this.clock += W * dt;
      for (const g of this.g) { const f = g.ph + g.p[2] * 0.11 + g.p[0] * 0.05; x += Math.cos(f); y += Math.sin(f); }
      x /= this.N; y /= this.N;
      this.order = Math.hypot(x, y);
      const psi = Math.atan2(y, x), K = pull * 5.2;
      for (const g of this.g) {
        const f = g.ph + g.p[2] * 0.11 + g.p[0] * 0.05; // a wave runs across the field once they agree
        g.ph += dt * (W * (1 + (g.w - 1) * (1 - 0.85 * pull)) + K * Math.max(this.order, 0.25 * pull) * Math.sin(psi - f) + (1 - pull) * 2.2 * (M.hash(g.i + Math.floor(this.clock * 3)) - 0.5));
      }
    }
    render(cam, o) {
      const gl = AZ.gl, b = this.buf, c = cam.pos, amp = o.amp;
      this.g.forEach((g) => (g.d = (g.p[0] - c[0]) ** 2 + (g.p[1] - c[1]) ** 2 + (g.p[2] - c[2]) ** 2));
      this.g.sort((a, b2) => b2.d - a.d);
      let k = this.N * 13, n = 0;
      for (const g of this.g) {
        if (M.dot(M.sub(g.p, c), cam.fw) < 0.4 || g.d < 2.6) continue;
        const lift = amp * Math.max(0, Math.sin(g.ph)), m = k;
        b[k++] = g.p[0]; b[k++] = g.p[1] + lift; b[k++] = g.p[2]; b[k++] = g.p[3];
        b[k++] = g.q[0]; b[k++] = g.q[1]; b[k++] = g.q[2]; b[k++] = g.q[3];
        b[k++] = g.s[0]; b[k++] = g.s[1]; b[k++] = g.s[2]; b[k++] = g.s[3];
        b[k++] = g.ph; n++;
        b.copyWithin((this.N - n) * 13, m, k);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, b);
      const u = { uCam: cam.pos, uVP: cam.vp, uIVP: cam.ivp, uL: M.norm(o.light || [-0.42, 0.42, -0.80]), uKey: o.key || [2.6, 2.75, 3.0], uSkyC: o.sky || [0.050, 0.082, 0.150], uWarm: o.warm || [0.135, 0.062, 0.022], uFocus: [cam.fw[0], cam.fw[1], cam.fw[2], o.focus], uSync: this.order, uTime: o.time, uGlow: o.glow };
      o.target.bind();
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      this.bg.use(u); AZ.quad();
      gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
      // Interiors front to back, so hidden grains cost nothing; then blended rims back to front.
      this.pr.use(u);
      this.point(this.N - n); this.pr.set({ uEdge: 0 });
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      gl.enable(gl.BLEND); gl.depthMask(false);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.point(this.N); this.pr.set({ uEdge: 1 });
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(null);
    }
  }
  AZ.Grains = Grains;
})();
