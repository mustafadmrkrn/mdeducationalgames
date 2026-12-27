/* Kod Atölyesi – görsel efekt modülü (three.js üstüne, tamamen kodla üretilir)
   PBR ortam haritası · su dalga spektrumu + düzlemsel yansıma · ateş/duman parçacıkları ·
   ray-march buhar sütunu · hacimli bulutlar · ışık huzmeleri · pencere içi görünen bina shader'ı ·
   anamorfik lens (streak) son-işlem */
import * as T from './three-lite.js';

export const NOISE = `
float h31(vec3 p){p=fract(p*0.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vnoise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vnoise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
float fbm3(vec3 p){float a=.5,s=0.;for(int i=0;i<3;i++){s+=a*vnoise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
`;
const OUT = `#include <tonemapping_fragment>\n#include <colorspace_fragment>`;

/* ---------- 2B değer gürültüsü + ridged fraktal (kanyon kayaları) ---------- */
function hash2(x, y) { let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h) }
function vn2(x, y) { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy); const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1); return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy }
export function ridged(x, y) { let a = .5, f = 1, s = 0; for (let o = 0; o < 5; o++) { let n = 1 - Math.abs(vn2(x * f, y * f) * 2 - 1); n *= n; s += n * a; a *= .5; f *= 2.07 } return s / .97 }
export { vn2 };

/* ---------- PBR ortam haritası (her bölge için ayrı gökyüzü + yumuşak ışık kutuları) ---------- */
const hex = n => '#' + n.toString(16).padStart(6, '0');
export function makeEnv(renderer, th) {
  const pm = new T.PMREMGenerator(renderer), es = new T.Scene(), c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, hex(th.sky)); gr.addColorStop(.46, '#ffffff'); gr.addColorStop(.5, hex(th.gnd)); gr.addColorStop(1, '#08060c');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
  const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace;
  es.add(new T.Mesh(new T.SphereGeometry(50, 24, 16), new T.MeshBasicMaterial({ map: tx, side: T.BackSide })));
  [[-9, 12, 7, 12, 7, 7], [10, 8, -8, 8, 4, 3], [0, 14, 0, 14, 14, 2.5]].forEach(([x, y, z, w, h, k]) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(th.sun).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m) });
  const rt = pm.fromScene(es, .03); pm.dispose(); tx.dispose(); return rt.texture;
}

/* ---------- Su: dalga spektrumu + düzlemsel yansıma (ekran uzayında örnekleme) ---------- */
export function patchWater(mat, U) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', `#include <begin_vertex>
 vec4 wp4 = vec4(transformed, 1.0);
 #ifdef USE_INSTANCING
 wp4 = instanceMatrix * wp4;
 #endif
 vWP = (modelMatrix * wp4).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uTime; uniform sampler2D tRefl; uniform vec2 uRes; uniform float uRefl, uChop, uFoam, uOn; varying vec3 vWP;
vec3 waveS(vec2 p,float t){ vec2 g=vec2(0.); float h=0.;
 for(int i=0;i<7;i++){ float fi=float(i); float ang=.55*fi+.4*sin(fi*2.1); vec2 d=vec2(cos(ang),sin(ang)); float k=1.5*pow(1.5,fi); float w=sqrt(9.8*k)*.32; float a=.20/pow(k,1.15)*uChop; float ph=dot(d,p)*k-w*t+fi*1.7; g+=d*a*k*cos(ph); h+=a*sin(ph);} return vec3(g,h);}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 vec3 wv = waveS(vWP.xz, uTime); vec3 wnW = normalize(vec3(-wv.x, 1.0, -wv.y));
 normal = normalize(normal + (viewMatrix * vec4(wnW.x, 0.0, wnW.z, 0.0)).xyz * 1.1);`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
 if (uOn > .5) {
  vec2 ruv = vec2(1. - gl_FragCoord.x / uRes.x, gl_FragCoord.y / uRes.y) + wv.xy * .035;
  vec3 refl = texture2D(tRefl, clamp(ruv, .001, .999)).rgb;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, refl, uRefl);
 }
 float crest = smoothstep(.16, .3, wv.z * uFoam);
 gl_FragColor.rgb += crest * vec3(.55, .62, .7) * (.5 + .5 * vnoiseF(vWP * 3.0));`)
      .replace('void main()', 'float vnoiseF(vec3 p){return fract(sin(dot(floor(p), vec3(12.9898,78.233,37.719)))*43758.5453);}\nvoid main()');
  };
  mat.customProgramCacheKey = () => 'kodwater';
}

/* ---------- Ateş + duman parçacık simülasyonu ---------- */
export class Fire {
  constructor(scene, max = 380) {
    this.max = max; this.em = []; this.uPx = { value: 1 }; this.t = 0;
    const mk = (add) => {
      const geo = new T.BufferGeometry(), pos = new Float32Array(max * 3), sz = new Float32Array(max), col = new Float32Array(max * 4);
      geo.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage)); geo.setAttribute('aSize', new T.BufferAttribute(sz, 1).setUsage(T.DynamicDrawUsage)); geo.setAttribute('aCol', new T.BufferAttribute(col, 4).setUsage(T.DynamicDrawUsage));
      const mat = new T.ShaderMaterial({ uniforms: { uPx: this.uPx }, transparent: true, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending,
        vertexShader: 'attribute float aSize; attribute vec4 aCol; varying vec4 vC; uniform float uPx; void main(){vC=aCol; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=aSize*uPx; gl_Position=projectionMatrix*mv;}',
        fragmentShader: 'varying vec4 vC; void main(){ vec2 p=gl_PointCoord-.5; float d=length(p)*2.; float a=(1.-smoothstep(.1,1.,d))*vC.a; if(a<.004) discard; gl_FragColor=vec4(vC.rgb,a);\n' + OUT + '\n}' });
      const pts = new T.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = add ? 6 : 5; scene.add(pts);
      return { pts, geo, pos, sz, col, age: new Float32Array(max).fill(9), life: new Float32Array(max).fill(1), v: new Float32Array(max * 3), s0: new Float32Array(max), k: new Uint8Array(max), i: 0 };
    };
    this.fire = mk(true); this.smoke = mk(false);
  }
  spawn(P, x, y, z, vx, vy, vz, life, s0, kind) { const i = P.i; P.i = (P.i + 1) % this.max; P.age[i] = 0; P.life[i] = life; P.s0[i] = s0; P.k[i] = kind; P.pos[i * 3] = x; P.pos[i * 3 + 1] = y; P.pos[i * 3 + 2] = z; P.v[i * 3] = vx; P.v[i * 3 + 1] = vy; P.v[i * 3 + 2] = vz }
  emitter(x, y, z, s = 1, rate = 24, smoke = .5, fireOn = true) { this.em.push({ x, y, z, s, rate, smoke, fireOn, a: 0, b: 0 }) }
  puff(x, y, z, k = 1) { this.spawn(this.smoke, x + (Math.random() - .5) * .1, y, z + (Math.random() - .5) * .1, (Math.random() - .5) * .3, .25 + Math.random() * .2, (Math.random() - .5) * .3, .5 + Math.random() * .3, .12 * k, 2) }
  update(dt, px) {
    this.uPx.value = px; this.t += dt; const R = Math.random;
    this.em.forEach(e => {
      e.a += e.fireOn ? dt * e.rate : 0; while (e.a > 1) { e.a -= 1; this.spawn(this.fire, e.x + (R() - .5) * .14 * e.s, e.y, e.z + (R() - .5) * .14 * e.s, (R() - .5) * .18 * e.s, (.7 + R() * .6) * e.s, (R() - .5) * .18 * e.s, .6 + R() * .5, .42 * e.s * (.8 + R() * .5), 0) }
      e.b += dt * e.rate * e.smoke; while (e.b > 1) { e.b -= 1; this.spawn(this.smoke, e.x + (R() - .5) * .1, e.y + .35 * e.s, e.z + (R() - .5) * .1, .28 + R() * .15, (.5 + R() * .3) * e.s, (R() - .5) * .12, 2.4 + R() * 1.2, .26 * e.s, 1) }
    });
    for (const [P, add] of [[this.fire, 1], [this.smoke, 0]]) {
      for (let i = 0; i < this.max; i++) {
        let a = P.age[i] += dt; const L = P.life[i];
        if (a >= L) { P.sz[i] = 0; P.col[i * 4 + 3] = 0; continue }
        const t = a / L, k = P.k[i];
        P.pos[i * 3] += P.v[i * 3] * dt; P.pos[i * 3 + 1] += P.v[i * 3 + 1] * dt; P.pos[i * 3 + 2] += P.v[i * 3 + 2] * dt;
        if (add) { P.v[i * 3 + 1] += dt * .6; P.sz[i] = P.s0[i] * (1 - t * .7); P.col[i * 4] = 1; P.col[i * 4 + 1] = .86 - .74 * t; P.col[i * 4 + 2] = .34 - .3 * t; P.col[i * 4 + 3] = Math.pow(1 - t, 1.3) * .85 }
        else { const g = k == 2 ? .78 : .2 + .18 * t; P.sz[i] = P.s0[i] * (1 + t * (k == 2 ? 3 : 4.2)); P.col[i * 4] = g; P.col[i * 4 + 1] = k == 2 ? .74 : g; P.col[i * 4 + 2] = k == 2 ? .62 : g * 1.05; P.col[i * 4 + 3] = (k == 2 ? .35 : .4) * (1 - t) * Math.min(1, t * 9) }
      }
      P.geo.attributes.position.needsUpdate = P.geo.attributes.aSize.needsUpdate = P.geo.attributes.aCol.needsUpdate = true;
    }
  }
}

/* ---------- Ray-march buhar sütunu (koni) ---------- */
export function vaporCone(col, H = 2.4, r0 = .3, r1 = .85) {
  const geo = new T.CylinderGeometry(r1, r0, H, 28, 1, false); geo.translate(0, H / 2, 0);
  const mat = new T.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uDir: { value: new T.Vector3(0, -1, 0) }, uC: { value: new T.Vector3() }, uCol: { value: new T.Color(col) }, uH: { value: H }, uR0: { value: r0 }, uR1: { value: r1 } }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vWP; void main(){ vWP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vWP,1.);}',
    fragmentShader: NOISE + `varying vec3 vWP; uniform float uTime,uH,uR0,uR1; uniform vec3 uDir,uC,uCol;
float dens(vec3 p){ vec3 r=p-uC; float y=r.y; if(y<0.||y>uH) return 0.; float rad=mix(uR0,uR1,y/uH); float q=length(r.xz)/rad; float core=(1.-smoothstep(.2,1.,q));
 float n=fbm(vec3(r.xz*2.1, y*1.4-uTime*.8)+vec3(0.,uTime*.05,0.)); return core*smoothstep(.28,.78,n+.12)*pow(1.-y/uH,.55); }
void main(){ vec3 rd=normalize(uDir); float L=2.*uR1; float st=L/22.; float T=1.; vec3 acc=vec3(0.);
 for(int i=0;i<22;i++){ vec3 p=vWP+rd*(float(i)+.5)*st; float d=dens(p); float a=d*st*3.2; vec3 c=mix(uCol*1.15,vec3(1.),clamp((p.y-uC.y)/uH,0.,1.)*.7); acc+=c*a*T; T*=exp(-a*1.3); if(T<.04)break; }
 float al=1.-T; if(al<.01) discard; gl_FragColor=vec4(acc/max(al,.001),al*.85);\n${OUT}\n}`
  });
  const m = new T.Mesh(geo, mat); m.renderOrder = 4; return m;
}

/* ---------- Hacimli bulutlar (ray-march edilen küre içi yoğunluk) ---------- */
export function cloudPuff(storm) {
  const mat = new T.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSeed: { value: Math.random() * 20 }, uSun: { value: new T.Vector3(-.4, .8, .45) }, uAlpha: { value: storm ? .9 : .78 }, uStorm: { value: storm ? 1 : 0 }, uFlash: { value: 0 }, uLight: { value: new T.Color(0xffffff) } }, transparent: true, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: NOISE + `varying vec2 vUv; uniform float uTime,uSeed,uAlpha,uStorm,uFlash; uniform vec3 uSun,uLight;
float dn(vec3 p){ float r=length(p); float d=fbm3(p*1.7+vec3(uTime*.03,0.,uSeed)); d*=(1.-smoothstep(.25,1.,r)); return max(0.,d-.2)*3.2; }
void main(){ vec2 q=vUv*2.; float r2=dot(q,q); if(r2>1.) discard; float zs=sqrt(1.-r2);
 float T=1.; vec3 col=vec3(0.); const int N=11; float st=2.*zs/float(N);
 vec3 sh=mix(vec3(.55,.62,.78),vec3(.09,.09,.14),uStorm), lit=mix(uLight,vec3(.9,.92,1.),uStorm*.6);
 for(int i=0;i<N;i++){ vec3 p=vec3(q,-zs+(float(i)+.5)*st); float d=dn(p); if(d<=.002) continue;
  float ld=dn(p+uSun*.28)+dn(p+uSun*.6); vec3 c=mix(sh,lit,exp(-ld*1.6))+uFlash*vec3(.7,.75,1.)*(1.-exp(-d)); float a=1.-exp(-d*st*3.2); col+=c*a*T; T*=1.-a; if(T<.03)break; }
 float al=(1.-T)*uAlpha*(1.-smoothstep(.78,1.,sqrt(r2))); if(al<.01) discard; gl_FragColor=vec4(col/max(1.-T,.001),al);\n${OUT}\n}`
  });
  const m = new T.Mesh(new T.PlaneGeometry(1, 1), mat); m.renderOrder = 8; m.frustumCulled = false; return m;
}

/* ---------- Işık huzmeleri (god rays) ---------- */
export function lightShaft(col, len = 9, w = 1.5) {
  const mat = new T.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uCol: { value: new T.Color(col) }, uSeed: { value: Math.random() * 30 }, uInt: { value: .5 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: NOISE + `varying vec2 vUv; uniform float uTime,uSeed,uInt; uniform vec3 uCol;
void main(){ float ac=1.-abs(vUv.x-.5)*2.; float fade=smoothstep(0.,.12,vUv.y)*(1.-smoothstep(.35,1.,vUv.y)); float n=fbm3(vec3(vUv.x*5.+uSeed, vUv.y*.7-uTime*.05, uTime*.03)); float a=pow(max(ac,0.),1.6)*fade*(.25+.9*n)*uInt; if(!(a>.002)) discard; gl_FragColor=vec4(uCol*a,a);\n${OUT}\n}` });
  const g = new T.Group(), geo = new T.PlaneGeometry(w, len); geo.translate(0, len / 2, 0);
  const a = new T.Mesh(geo, mat), b = new T.Mesh(geo, mat); b.rotation.y = Math.PI / 2; g.add(a, b); g.userData.mat = mat; g.renderOrder = 3; return g;
}

/* ---------- Pencere içi görünen bina (interior mapping) ---------- */
export function buildingMat(wall, roof, seed, lit = .6) {
  return new T.ShaderMaterial({
    uniforms: { uDir: { value: new T.Vector3(0, -1, 0) }, uWall: { value: new T.Color(wall) }, uRoof: { value: new T.Color(roof) }, uSun: { value: new T.Vector3(-.5, .8, .4).normalize() }, uSeed: { value: seed }, uSize: { value: new T.Vector3(1, 1, 1) }, uLit: { value: lit }, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vOP,vON,vWN,vRD; uniform vec3 uDir; void main(){ vOP=position; vON=normal; vWN=normalize(mat3(modelMatrix)*normal); vRD=normalize(transpose(mat3(modelMatrix))*uDir); gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}',
    fragmentShader: NOISE + `varying vec3 vOP,vON,vWN,vRD; uniform vec3 uWall,uRoof,uSun,uSize; uniform float uSeed,uLit,uTime;
float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7))+uSeed)*43758.5453); }
vec3 roomCol(vec2 id, vec3 ro, vec3 rd, float D){
 vec3 inv=1./(rd+vec3(1e-5)); float tx=((rd.x>0.?1.:0.)-ro.x)*inv.x, ty=((rd.y>0.?1.:0.)-ro.y)*inv.y, tz=(D-ro.z)*inv.z; float t=min(min(tx,ty),tz); vec3 h=ro+rd*t;
 float r1=h21(id+3.1), r2=h21(id+7.7), r3=h21(id+11.3); bool lit=r1<uLit; vec3 base=mix(vec3(.55,.35,.25),vec3(.35,.5,.6),r2); if(r3>.66) base=vec3(.6,.55,.3); vec3 col;
 if(t==tz){ col=base; vec2 fp=abs(h.xy-vec2(.5,.62)); if(fp.x<.2&&fp.y<.14&&r2>.35) col=mix(vec3(.9,.8,.5),vec3(.3,.5,.8),r1); if(fp.x<.22&&fp.y<.16&&fp.x>.19) col=vec3(.25,.15,.08); }
 else if(t==ty){ col=rd.y<0.?vec3(.42,.28,.18)*(.8+.2*sin(h.x*30.)):vec3(.88,.86,.82); }
 else { col=base*.85; if(h.z<.22) col=mix(col,vec3(.7,.2,.25),step(.5,r2)); }
 float lamp=exp(-length(h-vec3(.5,.7,.35))*2.2); vec3 L=lit?vec3(1.,.82,.5)*(.55+1.3*lamp):vec3(.09,.12,.2); col*=L; if(!lit) col+=.02; return col*1.1; }
void main(){ vec3 n=normalize(vON); vec3 an=abs(n); float li=.55+.45*max(0.,dot(normalize(vWN),uSun)); vec3 col;
 if(an.y>.5){ col=uRoof*(.75+.25*vnoise(vOP*4.))*li; if(n.y<0.) col*=.4; }
 else { float sg=an.x>an.z?sign(n.x):sign(n.z); vec2 uv=vec2((an.x>an.z? vOP.z*sg : -vOP.x*sg), vOP.y); vec3 rdl=an.x>an.z? vec3(vRD.z*sg, vRD.y, -vRD.x*sg*sg): vec3(-vRD.x*sg, vRD.y, -vRD.z*sg);
  if(an.x>an.z) rdl=vec3(vRD.z*sg, vRD.y, -vRD.x*sg); else rdl=vec3(-vRD.x*sg, vRD.y, -vRD.z*sg);
  vec2 cs=vec2(.52,.58); vec2 cu=uv/cs; vec2 id=floor(cu), f=fract(cu); float flo=step(uSize.y-.45,uv.y);
  float wm=step(.17,f.x)*step(f.x,.83)*step(.2,f.y)*step(f.y,.8)*step(.5,uv.y)*(1.-flo);
  vec3 wallc=uWall*(.82+.2*fbm3(vOP*5.))*li;
  if(wm>.5){ vec3 rdc=vec3(rdl.x/cs.x, rdl.y/cs.y, max(rdl.z,.05)/cs.x); vec3 ro=vec3(f,0.); vec3 rc=roomCol(id+floor(uSeed), ro, rdc, 1.3);
   float edge=min(min(f.x-.17,.83-f.x),min(f.y-.2,.8-f.y)); float frame=(1.-smoothstep(.0,.05,edge)); vec3 glass=mix(rc, vec3(.55,.7,.9), .12+.12*(1.-f.y)); col=mix(glass, uWall*.55, frame); }
  else { col=wallc; if(id.y<.5 && f.x>.32 && f.x<.68 && f.y<.6) col=vec3(.32,.2,.1)*li; } }
 gl_FragColor=vec4(col,1.);\n${OUT}\n}` });
}

/* ---------- Son işlem: anamorfik lens streak + hafif parıltı ---------- */
export class Post {
  constructor(renderer) {
    this.r = renderer; this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scn = new T.Scene(); this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), null); this.quad.frustumCulled = false; this.scn.add(this.quad);
    const vs = 'varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}';
    this.bright = new T.ShaderMaterial({ uniforms: { tMain: { value: null }, uThr: { value: 1.9 } }, vertexShader: vs, depthTest: false, depthWrite: false, fragmentShader: 'varying vec2 vUv; uniform sampler2D tMain; uniform float uThr; void main(){ vec3 c=texture2D(tMain,vUv).rgb; float l=max(max(c.r,c.g),c.b); float k=smoothstep(uThr,uThr+.9,l); gl_FragColor=vec4(min(c,vec3(6.))*k,1.); }' });
    this.blur = new T.ShaderMaterial({ uniforms: { tIn: { value: null }, uStep: { value: new T.Vector2(1, 0) } }, vertexShader: vs, depthTest: false, depthWrite: false, fragmentShader: 'varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uStep; void main(){ vec3 s=vec3(0.); float w[5]; w[0]=.2270; w[1]=.1946; w[2]=.1216; w[3]=.0540; w[4]=.0162; s+=texture2D(tIn,vUv).rgb*w[0]; for(int i=1;i<5;i++){ s+=texture2D(tIn,vUv+uStep*float(i)).rgb*w[i]; s+=texture2D(tIn,vUv-uStep*float(i)).rgb*w[i]; } gl_FragColor=vec4(s,1.); }' });
    this.comp = new T.ShaderMaterial({ uniforms: { tMain: { value: null }, tStreak: { value: null }, tGlow: { value: null }, tDepth: { value: null }, uTexel: { value: new T.Vector2(1, 1) }, uEdge: { value: 1 }, uStreak: { value: .5 }, uGlow: { value: 0 } }, vertexShader: vs, depthTest: false, depthWrite: false, fragmentShader: 'varying vec2 vUv; uniform sampler2D tMain,tStreak,tGlow,tDepth; uniform vec2 uTexel; uniform float uStreak,uGlow,uEdge; void main(){ vec3 c=texture2D(tMain,vUv).rgb; vec3 s=texture2D(tStreak,vUv).rgb; vec3 g=texture2D(tGlow,vUv).rgb; c+=s*vec3(.55,.8,1.)*uStreak+g*uGlow;\n float d0=texture2D(tDepth,vUv).r; vec2 o=uTexel*1.5; float m=max(max(abs(texture2D(tDepth,vUv+vec2(o.x,0.)).r-d0),abs(texture2D(tDepth,vUv-vec2(o.x,0.)).r-d0)),max(abs(texture2D(tDepth,vUv+vec2(0.,o.y)).r-d0),abs(texture2D(tDepth,vUv-vec2(0.,o.y)).r-d0))); float e=smoothstep(.0005,.0018,m)*uEdge; c=mix(c,vec3(.03,.012,.008),e*.92); gl_FragColor=vec4(c,1.);\n' + OUT + '\n}' });
    this.main = this.A = this.B = this.C = null; this.size = new T.Vector2();
  }
  resize(w, h) {
    [this.main, this.A, this.B, this.C].forEach(t => t && t.dispose());
    const o = { type: T.HalfFloatType, format: T.RGBAFormat, depthBuffer: false, generateMipmaps: false };
    this.main = new T.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples: 4, depthTexture: new T.DepthTexture(w, h) }); this.comp.uniforms.uTexel.value.set(1 / w, 1 / h);
    const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1);
    this.A = new T.WebGLRenderTarget(hw, hh, o); this.B = new T.WebGLRenderTarget(hw, hh, o); this.C = new T.WebGLRenderTarget(hw >> 1, hh >> 1, o); this.hw = hw; this.hh = hh;
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scn, this.cam) }
  render(scene, camera) {
    const r = this.r; r.setRenderTarget(this.main); r.clear(); r.render(scene, camera);
    this.bright.uniforms.tMain.value = this.main.texture; this.pass(this.bright, this.A);
    let src = this.A, dst = this.B;
    for (const stp of [1, 3.2, 10]) { this.blur.uniforms.tIn.value = src.texture; this.blur.uniforms.uStep.value.set(stp / this.hw, 0); this.pass(this.blur, dst); [src, dst] = [dst, src] }
    const streak = src; // yatay uzun ışık çizgisi
    this.blur.uniforms.tIn.value = this.A.texture; this.blur.uniforms.uStep.value.set(2.2 / this.hw, 0); this.pass(this.blur, this.C === src ? this.B : this.C);
    // küçük parıltı: A'yı 1/4 çözünürlüğe indirip iki yönde bulanıklaştır
    this.blur.uniforms.tIn.value = this.A.texture; this.blur.uniforms.uStep.value.set(0, 2.2 / this.hh); this.pass(this.blur, this.C);
    this.comp.uniforms.tMain.value = this.main.texture; this.comp.uniforms.tDepth.value = this.main.depthTexture; this.comp.uniforms.tStreak.value = streak.texture; this.comp.uniforms.tGlow.value = this.C.texture;
    this.pass(this.comp, null);
  }
  dispose() { [this.main, this.A, this.B, this.C].forEach(t => t && t.dispose()) }
}
