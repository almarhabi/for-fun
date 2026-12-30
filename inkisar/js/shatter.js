/* Inkisar: the pane breaks. Every shard is a rigid piece of the same surface, so it goes on bending its own part of the light,
   and wherever it turns, its part of the picture turns with it. For a while the pieces hold the bird up like a puppet; then it leaves. */
(function () {
  'use strict';
  const INK = window.INK, M = INK.M, NOISE = INK.NOISE, MAX = 96;

  /* Six texels per shard: [centre, gathered, -] [beam of its centre, way to the wall, -] [how it is seen from the sun] [place] [axis x] [axis y] */
  const SHARD = `
uniform sampler2D uSh,uId;uniform vec4 uBird,uFlap,uPose;
vec4 sh(int id,int k){return texelFetch(uSh,ivec2(id,k),0);}
int idAt(vec2 x){ivec2 s=textureSize(uId,0);return int(texelFetch(uId,clamp(ivec2(x*vec2(s)),ivec2(0),s-1),0).r*255.+.5);}
// the bird itself: a place in the picture, in the living bird's posture. uBird: centre, size, tilt. uFlap: phase, strength, fold, tail. uPose: place, turn, size
vec2 alive(vec2 y){
  vec2 d=y-uBird.xy;float c=cos(uBird.w),s=sin(uBird.w);vec2 b=vec2(d.x*c-d.y*s,d.x*s+d.y*c)/uBird.z;
  float g=b.x<0.?-1.:1.,a=abs(b.x),w=max(a-.045,0.),f=uFlap.y*sin(uFlap.x-3.2*w)+uFlap.y*.22,cf=cos(f),sf=sin(f);
  float up=smoothstep(.2,-1.,cos(uFlap.x-3.2*w))*uFlap.z;                // on the way up the hand half closes
  b.x=g*(min(a,.045)+w*cf*(1.-.20*up));b.y+=w*sf*.42-w*w*(1.15*up)+.012*uFlap.y*sin(uFlap.x+2.6);
  float t=smoothstep(-.12,-.36,b.y);b.x*=1.+t*uFlap.w*(.22*sin(uFlap.x+.6)-.10);
  d=vec2(b.x*c+b.y*s,-b.x*s+b.y*c)*uBird.z+uBird.xy-.5;                  // back into the picture
  float e=uPose.z,q=uPose.w;return uPose.xy+q*vec2(d.x*cos(e)-d.y*sin(e),d.x*sin(e)+d.y*cos(e));
}
// where the light that crossed the glass at x, bound for y, meets the white wall
vec2 land(int id,vec2 x,vec2 y,float F,out float k,out float seen){
  vec4 a=sh(id,0),b=sh(id,1),m=sh(id,2);vec2 l=x-.5-a.xy+(y-x)*b.z/F;k=a.z;seen=mix(b.w,1.,k);
  vec2 p=b.xy+vec2(m.x*l.x+m.z*l.y,m.y*l.x+m.w*l.y);return k>0.?mix(p,alive(y),k):p;
}
`;
  const LIGHT_VS = INK.MOVES + SHARD + `
uniform vec2 uN,uAim;uniform float uF,uSide;out vec2 vX,vD,vY;flat out float vA,vK;
void main(){
  int q=gl_InstanceID,c=int(uN.x);vec2 o=vec2(float(q%c),float(q/c)),e=vec2(gl_VertexID==1||gl_VertexID==3?1.:0.,gl_VertexID>1?1.:0.);
  vec2 mid=(o+.5)/uN,y=(o+e)/uN,x=y+moves(y);int id=idAt(mid+moves(mid));float k,s;vec2 p=land(id,x,y,uF,k,s);
  vX=x;vY=y;vA=s;vK=k;vD=(p-uPose.xy)*.35+(y-x);gl_Position=vec4((p-uAim)/uSide*2.,0.,1.);
}`;
  const LIGHT_FS = INK.SHARP + `in vec2 vX,vD,vY;flat in float vA,vK;out vec4 o;uniform vec2 uPx;uniform float uGain;void main(){float l=gather(vX,vY,uPx)*vA;float b=smoothstep(.45,1.6,texture(uPic,vY).r);l*=mix(1.,b*uGain,vK);o=vec4(l,l*vD,0.);}`;

  // the shadow of every shard: plain sunlight that no longer reaches the wall
  const COVER_VS = SHARD + `layout(location=0) in vec4 aP;layout(location=1) in vec4 aN;uniform vec2 uAim;uniform float uSide;void main(){int id=int(aP.w+.5);vec4 b=sh(id,1),m=sh(id,2);vec2 l=aP.xy,p=b.xy+vec2(m.x*l.x+m.z*l.y,m.y*l.x+m.w*l.y);gl_Position=aN.w>.5?vec4(2.,2.,0.,1.):vec4((p-uAim)/uSide*2.,0.,1.);}`;
  const COVER_FS = `out vec4 o;void main(){o=vec4(0.,0.,0.,1.);}`;
  const ID_VS = SHARD + `layout(location=0) in vec4 aP;layout(location=1) in vec4 aN;flat out float vI;void main(){int id=int(aP.w+.5);vI=aP.w;gl_Position=aN.w>.5?vec4(2.,2.,0.,1.):vec4((aP.xy+sh(id,0).xy)*2.,0.,1.);}`;
  const ID_FS = `flat in float vI;out vec4 o;void main(){o=vec4(vI/255.,0.,0.,1.);}`;

  /* a piece of glass, seen */
  const PIECE_VS = SHARD + `
layout(location=0) in vec4 aP;layout(location=1) in vec4 aN;uniform mat4 uVP;uniform float uThick;out vec3 vP;out vec4 vL;flat out vec3 vN,vU,vV;flat out float vI;
void main(){int id=int(aP.w+.5);vI=aP.w;vec3 T=sh(id,3).xyz,U=sh(id,4).xyz,V=sh(id,5).xyz,W=cross(U,V);vU=U;vV=V;
  vP=T+U*aP.x+V*aP.y+W*(aP.z-.5)*uThick;vN=aN.w>.5?U*aN.x+V*aN.y:W*(aP.z>.5?1.:-1.);vL=vec4(aP.xy+sh(id,0).xy,aN.z,aN.w);gl_Position=uVP*vec4(vP,1.);}`;
  const PIECE_FS = INK.ROOM + `
in vec3 vP;in vec4 vL;flat in vec3 vN,vU,vV;flat in float vI;out vec4 o;uniform vec3 uEye;uniform float uF,uThick,uCrack;uniform vec2 uHit;uniform sampler2D uFlat;
vec3 env(vec3 r){float d=dot(r,uSun);vec3 u=normalize(cross(vec3(0,1,0),uSun)),v=cross(uSun,u);vec2 w=vec2(dot(r,u),dot(r,v))/max(d,.05);
  float win=d>0.?smoothstep(.02,-.02,max(abs(w.x)-.22,abs(w.y+.02)-.36)):0.;return uSkyC*(.32+.35*max(r.y,0.))*uAmb+uSunC*win*2.6*uOpen;}
void main(){
  vec3 rd=normalize(vP-uEye);if(dot(vN,rd)>0.)discard;vec3 c;
  float near=smoothstep(uCrack,uCrack-.05,length(vL.xy-uHit));
  if(vL.w<.5){
    vec2 m=texture(uFlat,vL.xy+.5).rg;vec3 dv=(vU*m.x+vV*m.y)/uF,N=normalize(vN+dv*(dot(vN,cross(vU,vV)))/.49);
    float ct=max(-dot(rd,N),0.),F=.040+.96*pow(1.-ct,5.);vec3 d=normalize(rd+dv*max(ct,.25));
    c=room(vP+rd*uThick,d)*vec3(.95,.985,.972)*(1.-F)+env(reflect(rd,N))*F*1.2;
    float w=fwidth(vL.z),line=(1.-smoothstep(0.,w*1.6+.0014,vL.z))*near,halo=exp(-vL.z*90.)*near;
    c=mix(c,(uSkyC*.9*uAmb+uSunC*(.55+.5*h11(vI+3.)))*uOpen,line*.85)+uSunC*halo*.05*uOpen;
  }else{ // a broken face: curved like a shell, and full of light
    float r=vn(vL.xy*38.+vI),t=vn(vL.xy*90.);c=vec3(.42,.80,.73)*(uSkyC*.8*uAmb+uSunC*(.25+.75*r)*uOpen)*(.7+.5*t)+uSunC*smoothstep(.72,.95,r*.6+t*.45)*1.6*uOpen;
  }
  o=vec4(min(c,vec3(60.)),1.);
}`;

  const RAYS_VS = NOISE + SHARD + `
uniform sampler2D uFlat;uniform mat4 uVP;uniform vec3 uSun;uniform vec2 uRes;uniform float uW,uX0,uF,uPull;uniform int uNt;out float vE,vS;flat out float vK,vG;
void main(){
  int i=gl_InstanceID;vec2 g=vec2(float(i%uNt),float(i/uNt));vec3 h=h23(g+3.);vec2 x=(g+.15+.7*h.xy)/float(uNt),m=textureLod(uFlat,x,0.).rg;int id=idAt(x);
  float kk,seen;vec2 q=land(id,x,x+m,uF,kk,seen);vec2 l=x-.5-sh(id,0).xy;vec3 A=sh(id,3).xyz+sh(id,4).xyz*l.x+sh(id,5).xyz*l.y;
  vec3 B=vec3(q,0.);if(q.x<uX0){float z=(uX0-q.x)*uSun.z/uSun.x;B=vec3(uX0,q.y+uSun.y/uSun.z*z,z);}
  vec4 a=uVP*vec4(A,1.),b=uVP*vec4(B,1.);float k=float(gl_VertexID>>1)/8.;vec4 p=mix(a,b,k);vec2 d=normalize((b.xy/b.w-a.xy/a.w)*uRes+1e-5),n=vec2(-d.y,d.x)/uRes;
  float e=(gl_VertexID&1)==0?-1.:1.;vE=e;vS=k;vK=(.35+1.3*h.z*h.z)*seen*mix(1.,uPull,kk)*step(.05,min(a.w,b.w));vG=h.x*91.;p.xy+=n*e*(uW+1.)*p.w;gl_Position=p;
}`;

  /* ------------------------------------------------------------ how it cracks */
  function crack(hit, seed) {
    let s = seed || 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), n = 13, rings = [0, 0.060, 0.150, 0.275, 0.440, 0.70, 3];
    const P = []; // [ray][ring]
    for (let k = 0; k < n; k++) { const a0 = ((k + 0.7 * (rnd() - 0.5)) / n) * 6.2832 + 0.2; let a = a0; P.push(rings.map((r, j) => { if (j > 1 && j < 6) a += (rnd() - 0.5) * 0.16; const q = j === 0 ? 0 : j === 6 ? 3 : r * (1 + 0.42 * (rnd() - 0.5)); return [hit[0] + Math.cos(a) * q, hit[1] + Math.sin(a) * q]; })); }
    const cut = (poly, ax, sg) => { const o = []; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], a = 0.5 - sg * p[ax], b = 0.5 - sg * q[ax]; if (a >= 0) o.push(p); if (a * b < 0) { const t = a / (a - b); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return o; };
    const out = [];
    for (let k = 0; k < n; k++) { let j = 0; while (j < 6) { let e = j + 1; if (j > 0 && e < 6 && rnd() < 0.26) e++; const A = P[k], B = P[(k + 1) % n]; let poly = []; for (let i = j; i <= e; i++) poly.push(A[i]); for (let i = e; i >= j; i--) if (!(i === 0)) poly.push(B[i]); for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1]]) poly = poly.length ? cut(poly, ax, sg) : poly; let ar = 0, cx = 0, cy = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], w = p[0] * q[1] - q[0] * p[1]; ar += w / 2; cx += ((p[0] + q[0]) * w) / 6; cy += ((p[1] + q[1]) * w) / 6; } if (ar > 2e-5) out.push({ poly, c: [cx / ar, cy / ar], area: ar, h: [rnd(), rnd(), rnd(), rnd()] }); j = e; } }
    return out.slice(0, MAX);
  }

  // rotation by angle a around a unit axis, as the two columns that matter
  function turn(ax, a) { const [x, y, z] = ax, c = Math.cos(a), s = Math.sin(a), t = 1 - c; return [[t * x * x + c, t * x * y + s * z, t * x * z - s * y], [t * x * y - s * z, t * y * y + c, t * y * z + s * x]]; }

  INK.Shatter = class {
    constructor(q) {
      this.q = q; const P = INK.program, gl = INK.gl;
      this.pr = { light: P('shardlight', LIGHT_VS, LIGHT_FS), cover: P('cover', COVER_VS, COVER_FS), id: P('shardid', ID_VS, ID_FS), piece: P('piece', PIECE_VS, PIECE_FS), rays: P('shardrays', RAYS_VS, INK.RAYS_FS) };
      this.data = new Float32Array(MAX * 6 * 4); this.tex = INK.texture(MAX, 6, 'rgba32f', { nearest: true, data: this.data });
      this.ids = INK.target(512, 512, 'rgba8', { nearest: true }); const s = [900, 1200, 1600][q.tier]; this.map = INK.target(s, s, 'rgba16f'); this.tmp = INK.target(s, s, 'rgba16f');
      this.vao = gl.createVertexArray(); this.vbo = gl.createBuffer(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); } gl.bindVertexArray(null);
      this.T = 0; this.hit = null; this.free = 0; this.wires = 1; this.aim = [0, 0]; this.side = 2; this.bird = [0.517, 0.465, 0.775, (-7 * Math.PI) / 180];
    }
    /* hit: where the pane was struck, -0.5..0.5 */
    strike(hit, seed) {
      const gl = INK.gl, S = (this.S = crack(hit, seed)), V = []; this.hit = hit;
      S.forEach((q, i) => {
        q.at = V.length / 8; const L = q.poly.map((p) => [p[0] - q.c[0], p[1] - q.c[1]]), n = L.length, reach = Math.sqrt(q.area) * 0.5;
        for (const z of [1, 0]) for (let k = 0; k < n; k++) { const a = L[k], b = L[(k + 1) % n], d = Math.hypot(b[0] - a[0], b[1] - a[1]), hgt = d > 1e-6 ? Math.abs(a[0] * b[1] - b[0] * a[1]) / d : reach; V.push(0, 0, z, i, 0, 0, hgt, 0, a[0], a[1], z, i, 0, 0, 0, 0, b[0], b[1], z, i, 0, 0, 0, 0); }
        for (let k = 0; k < n; k++) { const a = L[k], b = L[(k + 1) % n], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / d, ny = -(b[0] - a[0]) / d, v = (p, z) => V.push(p[0], p[1], z, i, nx, ny, 0, 1); v(a, 0); v(b, 0); v(a, 1); v(b, 0); v(b, 1); v(a, 1); }
        q.n = V.length / 8 - q.at;
      });
      this.count = V.length / 8; gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW);
      S.forEach((q, i) => this.data.set([q.c[0], q.c[1], 0, 0], i * 4)); this.upload(); this.idsDrawn = false;
    }
    upload() { const gl = INK.gl; gl.bindTexture(gl.TEXTURE_2D, this.tex.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, MAX, 6, gl.RGBA, gl.FLOAT, this.data); }
    geometry(prog, vals, o, from, n) { const gl = INK.gl; if (o.target) o.target.bind(); if (o.clear) { gl.clearColor(...o.clear); gl.clear(gl.COLOR_BUFFER_BIT); } gl.disable(gl.DEPTH_TEST); if (o.add) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); } else gl.disable(gl.BLEND); prog.use(vals); gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, from || 0, n || this.count); gl.disable(gl.BLEND); }

    /* Everything is a function of T, seconds since the blow, so time can also run back. at: beam of the pane's centre, d: its distance */
    pose(T, s, lean) {
      this.T = T; const sm = M.smooth, D = this.data, S = this.S, hit = this.hit, C = [s.at[0] + lean[0] * s.d, s.at[1] + lean[1] * s.d, s.d];
      const fall = Math.max(0, T - 6.1), ord = [];
      this.crack = T < 0.9 ? 1.5 * Math.pow(T / 0.85, 1.6) : 9; this.wires = 1 - sm(0.9, 1.2, T);
      S.forEach((q, i) => {
        const [h0, h1, h2, h3] = q.h, dx = q.c[0] - hit[0], dy = q.c[1] - hit[1], r = Math.hypot(dx, dy) + 1e-4, on = Math.max(0, T - 0.95 - r * 0.35), g = 1 - Math.exp(-on * 1.15), small = 1 / (1 + 26 * q.area);
        const nick = sm(0.12 + r * 0.9, 0.5 + r * 0.9, T), out = (0.10 + 0.30 * h0) * (0.6 + small) * g + 0.020 * on, f = Math.max(0, fall - 0.9 * h1 - 0.5 * M.sat(0.5 + dy)), dn = 1.35 * f * f;
        const ax = M.norm([dy / r + 0.7 * (h1 - 0.5), -dx / r + 0.7 * (h2 - 0.5), 0.9 * (h3 - 0.5)]), a = nick * 0.030 * (h0 - 0.5) * 2 + (0.35 + 1.5 * h2 * small) * g * (h3 > 0.5 ? 1 : -1) + 0.10 * (h1 - 0.5) * on + f * (h0 - 0.5) * 3.2, [U, V] = turn(ax, a);
        const T3 = [C[0] + q.c[0] + (dx / r) * out, C[1] + q.c[1] + (dy / r) * out * 0.9 - 0.012 * on - dn, C[2] + (h1 - 0.38) * 0.62 * g * (0.5 + small) + 0.02 * Math.sin(T * 0.9 + h0 * 6) * g];
        const k = sm(0, 1, M.sat((T - 2.5 - 0.9 * h3 - 0.5 * r) / 1.5)), z = T3[2]; ord.push([z, i]);
        const A = [U[0] - lean[0] * U[2], U[1] - lean[1] * U[2], V[0] - lean[0] * V[2], V[1] - lean[1] * V[2]];
        D.set([q.c[0], q.c[1], k, 0], i * 4); D.set([T3[0] - lean[0] * z, T3[1] - lean[1] * z, Math.max(z, 0.02), Math.abs(A[0] * A[3] - A[1] * A[2])], (MAX + i) * 4); D.set(A, (2 * MAX + i) * 4); D.set([...T3, 0], (3 * MAX + i) * 4); D.set([...U, 0], (4 * MAX + i) * 4); D.set([...V, 0], (5 * MAX + i) * 4);
      });
      this.order = ord.sort((a, b) => a[0] - b[0]).map((o) => o[1]); this.upload();
      // the bird: first it only breathes, then it beats, then it goes
      const go = Math.max(0, T - 5.6), beat = sm(3.4, 4.6, T), ph = 5.4 * Math.max(0, T - 3.4) + 0.5 * go, p = this.path(go, s);
      this.flap = [ph, 1.02 * beat, 0.9 * beat, beat]; this.posey = p; this.gone = T > 9.6 ? 1 : 0;
      const wide = M.mix(2.3, 1.95 * p[3] / 1, sm(2.6, 4.4, T)); this.side = Math.max(1.5, wide); const f = sm(2.6, 4.4, T); this.aim = [M.mix(s.at[0], p[0], f), M.mix(s.at[1], p[1], f)];
      this.free = sm(4.6, 6.2, T); this.pull = 1 - sm(5.6, 7.2, T); this.gain = M.mix(M.mix(1, 0.34, sm(3.0, 5.2, T)), 0.72, sm(8.1, 9.2, T)); this.dim = (1 - 0.80 * sm(3.6, 6.4, T)) * (1 - 0.97 * sm(8.3, 10.2, T));
    }
    path(t, s) { // up and to the left, over the corner and along the coral wall
      const u = t * 0.66, x = -0.10 * u - 0.36 * u * u * (1 + 0.02 * u), y = 0.05 * Math.sin(t * 5.4 + 1) * M.sat(t) * 0.35 + 0.20 * u + 0.085 * u * u; return [s.at[0] + x, s.at[1] + y, 0.62 * M.smooth(0, 2.4, t), 1.06 + 0.16 * u];
    }
    prepare(u, glass, s, room) {
      const c = this.map, gl = INK.gl, n = Math.round((this.q.tier > 1 ? 384 : 256) * this.q.thin);
      this.pose(this.T, s, room.lean);
      const b = (this.u = Object.assign({ uSh: this.tex, uId: this.ids, uBird: this.bird, uFlap: this.flap, uPose: this.posey, uF: s.focus, uPull: this.pull, uGain: this.gain }, glass.u));
      if (!this.idsDrawn) { this.geometry(this.pr.id, b, { target: this.ids, clear: [0, 0, 0, 1] }); this.idsDrawn = true; }
      gl.colorMask(false, false, false, true); this.geometry(this.pr.cover, Object.assign({ uAim: this.aim, uSide: this.side }, b), { target: c, clear: [0, 0, 0, 0] });
      gl.colorMask(true, true, true, false); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      INK.draw(this.pr.light, Object.assign({ uN: [n, n], uAim: this.aim, uSide: this.side, uPx: [this.side / c.w, this.side / c.h] }, b), { mode: 'TRIANGLE_STRIP', count: 4, instances: n * n, target: c, blend: 'add' });
      gl.colorMask(true, true, true, true); INK.blur(c, this.tmp, Math.max(0.7, 0.0016 * c.w / this.side));
    }
    draw(u, target) {
      const v = Object.assign({}, u, this.u, { uCrack: this.crack, uHit: this.hit }), P = this.pr.piece; if (this.gone >= 1) return;
      target.bind(); for (const i of this.order) { const q = this.S[i]; this.geometry(P, i === this.order[0] ? v : null, {}, q.at, q.n); }
    }
  };
})();
