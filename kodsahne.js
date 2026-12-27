/* Kod Atölyesi – çizgi film tarzı izometrik sahne motoru.
   Katmanlar: sıvı (WebGL gölgelendirici) → zemin/orman/bloklar (bir kez çizilip saklanır) → eşyalar, tilki, parçacıklar (her kare).
   Çizim ölçüsü: a = karo yarım genişliği (px). Atlas ölçüsünde a = 160. */
import { SUS } from './kodsus.js';

const SP = {t1:[4,4,231,380],kulube:[239,4,275,325],t4:[518,4,197,296],t5:[719,4,190,293],blok1:[4,388,318,287,-159.0,-91.0],blok2:[326,388,318,287,-159.0,-91.0],blok3:[648,388,318,287,-159.0,-91.0],blok4:[4,679,318,287,-159.0,-91.0],blok5:[326,679,318,287,-159.0,-91.0],t2:[648,679,178,258],f_bas:[4,970,240,250,11.5,9.5],b_bas:[248,970,227,237,18.0,16.5],yanardag:[479,970,358,228],kaya:[4,1224,232,202],f_govde:[240,1224,179,175,51.0,217.5],b_kuyruk:[423,1224,204,174,114.0,221.5],f_kuyruk:[631,1224,182,170,146.5,200.0],b_govde:[817,1224,123,153,65.0,232.0],f_kolR:[944,1224,73,121,147.0,240.0],f_mutlu:[4,1430,139,118,47.0,127.0],f_sersem:[147,1430,139,118,47.0,127.0],f_botR:[290,1430,65,99,126.5,321.5],f_kolL:[359,1430,51,98,29.0,249.5],f_kirp:[414,1430,121,80,47.0,127.0],f_botL:[539,1430,62,79,62.5,330.0],b_botL:[605,1430,44,62,71.5,342.5],b_botR:[653,1430,44,62,134.0,352.5]};
const ART = 160, KY = .5625, BH = .66, GH = .37;      // karo basıklığı, blok yüksekliği, zeminin sıvıdan yüksekliği (a cinsinden)
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, sst = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x) };
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c };
function rng(s) { s = s >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const h2 = (x, y) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296 };
function noise(x, y) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v); return lerp(lerp(h2(i, j), h2(i + 1, j), s), lerp(h2(i, j + 1), h2(i + 1, j + 1), s), t) }
const hex = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255) };
const rgba = (h, a) => { const c = hex(h).map(v => Math.round(v * 255)); return `rgba(${c[0]},${c[1]},${c[2]},${a})` };

/* ---------- Atlas ---------- */
let atlasP = null;
function atlas() { return atlasP || (atlasP = new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => { atlasP = null; no(new Error('sahne görselleri yüklenemedi')) }; im.src = new URL('./kod-sahne.webp', import.meta.url).href })) }
/* küçültürken keskin kalması için yarım boy basamakları */
function mips(c) { const m = [c]; let k = c; while (k.width > 40 && k.height > 40 && m.length < 5) { const n = cv(k.width / 2, k.height / 2), g = n.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(k, 0, 0, n.width, n.height); m.push(n); k = n } return m }
function put(g, m, x, y, w, h, flip) { let i = 0; while (i < m.length - 1 && m[i + 1].width >= w) i++; if (flip) { g.save(); g.translate(x + w, y); g.scale(-1, 1); g.drawImage(m[i], 0, 0, w, h); g.restore() } else g.drawImage(m[i], x, y, w, h) }

/* ---------- Renk geçişi: çizimi başka bir bölgenin paletine taşır ---------- */
/* map: {a: soluk tonların rampası, b: doygun tonların rampası (yoksa a)}; kazanc: ışıklılık çarpanı; govde: ağaç gövdesi [açık, koyu] */
function rampa(st) { const S_ = st.map(([p, h]) => [p, hex(h).map(v => v * 255)]), o = new Float32Array(768); for (let i = 0; i < 256; i++) { const l = i / 255; let k = 0; while (k < S_.length - 2 && l > S_[k + 1][0]) k++; const [p0, a] = S_[k], [p1, b] = S_[k + 1], t = clamp((l - p0) / (p1 - p0), 0, 1); for (let q = 0; q < 3; q++) o[i * 3 + q] = a[q] + (b[q] - a[q]) * t } return o }
function recolor(src, map, kazanc = 1, govde) {
  const c = cv(src.width, src.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0); if (!map) return c;
  const im = g.getImageData(0, 0, c.width, c.height), d = im.data, A = rampa(map.a), B = map.b ? rampa(map.b) : A, G = govde ? rampa([[0, '#12080c'], [.1, '#12080c'], [.2, govde[1]], [.42, govde[0]], [1, '#ffffff']]) : null;
  for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; const r = d[i], y = d[i + 1], b = d[i + 2], l0 = r * .42 + y * .46 + b * .12, l = Math.min(255, Math.round(l0 * kazanc)) * 3; if (G && l0 > 26 && r > 0 && y / r > .45 && b / r > .17) { const q = Math.min(255, Math.round(l0)) * 3; d[i] = G[q]; d[i + 1] = G[q + 1]; d[i + 2] = G[q + 2]; continue } const mx = Math.max(r, y, b), sa = mx ? (mx - Math.min(r, y, b)) / mx : 0, t = B === A ? 0 : sst(.48, .62, sa); for (let q = 0; q < 3; q++) d[i + q] = A[l + q] + (B[l + q] - A[l + q]) * t }
  g.putImageData(im, 0, 0); return c;
}
function multiply(src, col) { const c = cv(src.width, src.height), g = c.getContext('2d'); g.drawImage(src, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(src, 0, 0); return c }

/* ---------- Bölgeler ---------- */
const TEMA = [
  { ad: 'Lav Vadisi', sivi: 'lava', zemin: ['#cf8026', '#b56a25', '#8a4b29', '#5d2f31'], leke: ['#7a3d1e', '#e09a3c'], kenar: '#e2973a', duvar: ['#5a211b', '#86361f'], cizgi: '#3b130c', isik: '#ffa62a', vin: '#2a0610', golge: '#4a1c10', ot: '#8a4a1c', tas: '#12e8ff', parca: 'kor',
    s: { a: '#ff5a0a', b: '#ff8412', c: '#ffb01e', d: '#d9430a', r: '#ffe036', r2: '#ffb51f', k: '#ffcf2e', cau: 0, akis: 1, kopuk: '#ffdb3a' } },
  { ad: 'Çöl Vahası', sivi: 'water', zemin: ['#f3cf83', '#e8bb68', '#d29a4e', '#a8713f'], leke: ['#c48d45', '#ffe3a6'], kenar: '#ffe6ac', duvar: ['#8a5a2e', '#b98446'], cizgi: '#5a3517', isik: '#fff0b8', vin: '#4a2410', golge: '#8a5a28', ot: '#8f9a3a', tas: '#ff4fb0', parca: 'pirilti',
    s: { a: '#0f8fc4', b: '#1fb2d8', c: '#45d0e4', d: '#0c78ad', r: '#f2fdff', r2: '#8ce9f0', k: '#d9f8fb', cau: .5, akis: .9, kopuk: '#eafcff' } },
  { ad: 'Buz Adası', sivi: 'ice', zemin: ['#f4fbff', '#e0effb', '#bcd6ec', '#86a9cc'], leke: ['#a9c8e4', '#ffffff'], kenar: '#ffffff', duvar: ['#4a7aa3', '#7fb0d3'], cizgi: '#27476b', isik: '#eaf8ff', vin: '#0e2444', golge: '#5f87ae', ot: '#7fa6c8', tas: '#c6ff3a', parca: 'kar',
    s: { a: '#0d5c95', b: '#1779b0', c: '#2f9cc9', d: '#0a4a7e', r: '#ffffff', r2: '#7fd0ee', k: '#dff5ff', cau: .28, akis: .5, kopuk: '#ffffff' } },
  { ad: 'Mantar Ormanı', sivi: 'goo', zemin: ['#6f4aa0', '#5a3a8c', '#432b72', '#2c1d52'], leke: ['#3a2566', '#8b62bd'], kenar: '#8f6ac8', duvar: ['#2a1746', '#46286c'], cizgi: '#1a0c30', isik: '#9affa0', vin: '#0c0420', golge: '#22123f', ot: '#46c08a', tas: '#ffd23a', parca: 'spor',
    s: { a: '#12a04a', b: '#27c75a', c: '#5fe66a', d: '#0c8240', r: '#e6ff6a', r2: '#9af55a', k: '#c9ff5e', cau: 0, akis: .8, kopuk: '#d8ff7a' } },
  { ad: 'Şeker Vadisi', sivi: 'choc', zemin: ['#ffc3e0', '#fba9d0', '#ee8abd', '#c561a0'], leke: ['#ea86ba', '#ffe0f0'], kenar: '#fff0f8', duvar: ['#a94a80', '#d873a8'], cizgi: '#6a2450', isik: '#fff0fa', vin: '#4a0f3a', golge: '#b14f8a', ot: '#ff6aa8', tas: '#35d8ff', parca: 'seker',
    s: { a: '#5a2a14', b: '#7a3e1e', c: '#99552c', d: '#46200f', r: '#e0a466', r2: '#a8683a', k: '#d2925a', cau: 0, akis: .6, kopuk: '#d79a60' } }
];

/* ---------- Sıvı: tek dörtgen + çizgi film gölgelendirici ---------- */
const VS = 'attribute vec2 q;varying vec2 v;void main(){v=vec2(q.x*.5+.5,.5-q.y*.5);gl_Position=vec4(q,0.,1.);}';
const FS = `precision highp float;varying vec2 v;uniform sampler2D S;uniform vec2 R;uniform float t,cau,akis,px;uniform vec3 A,B,C,D,K1,K2,K3;
float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return n(p)*.55+n(p*2.03+3.7)*.29+n(p*4.1+9.1)*.16;}
vec2 g2(vec2 p){return vec2(h(p),h(p+17.3));}
float wo(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=vec2(float(x),float(y)),o=g2(i+c);o=.5+.42*sin(t*.55+6.283*o);float d=length(c+o-f);if(d<a){b=a;a=d;}else if(d<b)b=d;}return b-a;}
void main(){vec4 s=texture2D(S,v);float dB=s.r*1.2,dK=s.g*1.2;vec2 p=v*R;p.y/=.5625;float T=t*akis;
 vec2 w=vec2(n(p*.45+T*.06),n(p*.45-T*.05+8.))-.5;vec2 q=p+w*1.6;
 float a=fb(q*.27+vec2(T*.02,-T*.015))+(.13-.30*smoothstep(.02,.42,abs(v.x-.5))),b=fb(q*.5+vec2(-T*.025,T*.02)+21.);
 vec3 c=mix(A,B,smoothstep(.22,.46,a));c=mix(c,C,smoothstep(.44,.74,a));
 float dk=smoothstep(.57,.62,b)*.3+smoothstep(.63,.74,b)*.3;c=mix(c,D,dk);
 float st=n(vec2(q.x*.75+T*.05,q.y*2.1)+40.);c=mix(c,K2,smoothstep(.885,.9,st)*.9*(1.-cau));
 if(cau>.01){float e=wo(q*.95);c=mix(c,K2,(1.-smoothstep(.035,.075,e))*cau*smoothstep(.3,.6,a+.12));}
 float wv=n(p*1.9+vec2(T*.16,-T*.12)),w1=.135+.2*wv*wv+.022*sin(T*1.1+p.x*.8);
 c=mix(c,K2,(1.-smoothstep(w1*1.1,w1*2.6,dB))*.7);c=mix(c,K1,1.-smoothstep(w1-px,w1+px,dB));
 float wk=n(p*1.5+vec2(-T*.13,T*.1)+5.),w2=.05+.15*wk*wk;
 c=mix(c,K2,(1.-smoothstep(w2*1.2,w2*3.2,dK))*.6);c=mix(c,K3,1.-smoothstep(w2-px,w2+px,dK));
 gl_FragColor=vec4(c,1.);}`;
class Sivi {
  constructor() { this.c = cv(4, 4); this.ok = false; try { const gl = this.gl = this.c.getContext('webgl', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'low-power' }); if (gl) this.init() } catch (e) { this.gl = null } this.c.addEventListener('webglcontextlost', e => { e.preventDefault(); this.ok = false }); this.c.addEventListener('webglcontextrestored', () => { try { this.init(); this.last && this.set(...this.last) } catch (e) { } }) }
  init() {
    const gl = this.gl, sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o }, p = this.p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('bağlanamadı'); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); const l = gl.getAttribLocation(p, 'q'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    this.u = {}; for (const k of ['S', 'R', 't', 'cau', 'akis', 'px', 'A', 'B', 'C', 'D', 'K1', 'K2', 'K3']) this.u[k] = gl.getUniformLocation(p, k); this.tx = gl.createTexture(); this.ok = true;
  }
  set(sdf, sw, sh, w, h, a, pal) {
    this.last = [sdf, sw, sh, w, h, a, pal]; if (!this.ok) return; const gl = this.gl, u = this.u, k = Math.min(1, 1100 / w); this.c.width = Math.round(w * k); this.c.height = Math.round(h * k); gl.viewport(0, 0, this.c.width, this.c.height);
    gl.bindTexture(gl.TEXTURE_2D, this.tx); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, sw, sh, 0, gl.RGBA, gl.UNSIGNED_BYTE, sdf); for (const [q, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, q, v);
    gl.uniform1i(u.S, 0); gl.uniform2f(u.R, w / a, h / a); gl.uniform1f(u.cau, pal.cau); gl.uniform1f(u.akis, pal.akis); gl.uniform1f(u.px, .9 / (a * k)); [['A', 'a'], ['B', 'b'], ['C', 'c'], ['D', 'd'], ['K1', 'r'], ['K2', 'r2'], ['K3', 'k']].forEach(([n, q]) => gl.uniform3fv(u[n], hex(pal[q])));
  }
  draw(t) { if (!this.ok) return; const gl = this.gl; gl.uniform1f(this.u.t, t % 3600 + 40); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) }
  destroy() { try { const e = this.gl && this.gl.getExtension('WEBGL_lose_context'); this.ok = false; e && e.loseContext() } catch (e) { } }
}

/* ---------- Uzaklık alanı (EDT) ---------- */
function edt(alpha, w, h, inside) {
  const INF = 1e20, f = new Float64Array(w * h), n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), q = new Float64Array(n);
  for (let i = 0; i < f.length; i++) { const a = inside ? 1 - alpha[i] : alpha[i]; f[i] = a >= 1 ? 0 : a <= 0 ? INF : Math.max(0, .5 - a) ** 2 }
  const pass = (o, s, len) => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let i = 0; i < len; i++) q[i] = f[o + i * s]; for (let i = 1; i < len; i++) { let r; do { const j = v[k]; r = (q[i] + i * i - q[j] - j * j) / (2 * (i - j)) } while (r <= z[k] && --k > -1); k++; v[k] = i; z[k] = r; z[k + 1] = INF } k = 0; for (let i = 0; i < len; i++) { while (z[k + 1] < i) k++; const j = v[k]; f[o + i * s] = q[j] + (i - j) * (i - j) } };
  for (let x = 0; x < w; x++) pass(x, w, h); for (let y = 0; y < h; y++) pass(y * w, 1, w); const r = new Float32Array(w * h); for (let i = 0; i < r.length; i++) r[i] = Math.sqrt(f[i]); return r;
}
/* ---------- Eş yükselti: kıyı çizgisi ---------- */
function contour(f, nx, ny) {
  const seg = new Map(), pt = (x0, y0, x1, y1) => { const a = f[y0 * nx + x0], b = f[y1 * nx + x1], t = a / (a - b); return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t] }, id = (x0, y0, x1, y1) => x0 + ',' + y0 + ',' + x1 + ',' + y1;
  for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const a = f[y * nx + x] < 0, b = f[y * nx + x + 1] < 0, c = f[(y + 1) * nx + x + 1] < 0, d = f[(y + 1) * nx + x] < 0, k = a | b << 1 | c << 2 | d << 3; if (!k || k == 15) continue;
    const E = [[x, y, x + 1, y], [x + 1, y, x + 1, y + 1], [x, y + 1, x + 1, y + 1], [x, y, x, y + 1]], L = { 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[2, 0]], 10: [[0, 1], [2, 3]], 11: [[2, 1]], 12: [[1, 3]], 13: [[1, 0]], 14: [[0, 3]] }[k];
    L.forEach(([p, q]) => seg.set(id(...E[p]), [id(...E[q]), pt(...E[p])]));
  }
  const out = []; while (seg.size) { const s = seg.keys().next().value; let k = s; const l = []; while (seg.has(k)) { const [n, p] = seg.get(k); seg.delete(k); l.push(p); k = n } if (l.length > 8) out.push(l) } return out;
}
const smooth = (l, n) => { for (let q = 0; q < n; q++) l = l.map((p, i) => { const a = l[(i + l.length - 1) % l.length], b = l[(i + 1) % l.length]; return [(a[0] + p[0] * 2 + b[0]) / 4, (a[1] + p[1] * 2 + b[1]) / 4] }); return l };
const area = l => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0) / 2;
function closed(l, fx, dy = 0) { const p = new Path2D(), P = l.map(fx), n = P.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let s = m(P[n - 1], P[0]); p.moveTo(s[0], s[1] + dy); for (let i = 0; i < n; i++) { const e = m(P[i], P[(i + 1) % n]); p.quadraticCurveTo(P[i][0], P[i][1] + dy, e[0], e[1] + dy) } p.closePath(); return p }

const BLK = new Path2D('M-40 -159C-16 -173 16 -173 40 -159L256 -35C292 -15 305 8 305 42V178C305 214 292 236 262 252L44 369C16 383 -16 383 -44 369L-262 252C-292 236 -305 214 -305 178V42C-305 8 -292 -15 -256 -35Z');
const UST = new Path2D('M-34 -152C-14 -164 14 -164 34 -152L262 -22C284 -10 284 6 262 18L34 146C14 158 -14 158 -34 146L-262 18C-284 6 -284 -10 -262 -22Z');
const BAZ = new Path2D('M-44 -157C-16 -172 16 -172 44 -157L264 -36C306 -12 306 12 264 36L44 157C16 172 -16 172 -44 157L-264 36C-306 12 -306 -12 -264 -36Z');

/* ---------- Küçük vektör çizimler (4x sanat ölçüsü: a = 320) ---------- */
const mix = (h1, h2_, t) => { const a = hex(h1), b = hex(h2_); return '#' + [0, 1, 2].map(i => Math.round(lerp(a[i], b[i], t) * 255).toString(16).padStart(2, '0')).join('') };
function cizTas(g, col) {
  const ink = mix(mix(col, '#00203a', .62), '#003040', .2), p = s => new Path2D(s), f = (s, c) => { g.fillStyle = c; g.fill(p(s)) };
  g.lineJoin = 'round'; f('M2 -127C30 -100 66 -50 86 -13C88 -6 86 2 83 10C74 52 44 98 1 128C-42 98 -70 54 -81 8C-84 0 -84 -8 -82 -15C-62 -52 -28 -100 2 -127Z', ink);
  const lg = g.createLinearGradient(-60, -80, 60, 100); lg.addColorStop(0, mix(col, '#ffffff', .25)); lg.addColorStop(.5, col); lg.addColorStop(1, mix(col, '#0060a0', .28)); f('M2 -112C30 -84 60 -40 75 -9C64 40 38 84 2 112C-36 80 -60 36 -71 -13C-50 -50 -24 -84 2 -112Z', lg);
  f('M39 7L70 -4C60 40 38 82 3 110L-8 62C16 58 30 40 39 7Z', rgba(mix(col, '#0060a0', .4), .75)); f('M2 -112C-24 -84 -50 -50 -71 -13L-30 3L3 -70Z', mix(col, '#ffffff', .8)); f('M2 -112C-10 -98 -22 -84 -34 -68L-14 -30L3 -70Z', '#ffffff');
  g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 5; g.lineCap = 'round'; g.stroke(p('M3 -70L39 7L70 -7M-30 3C-20 34 -4 70 1 106')); g.lineWidth = 3; g.stroke(p('M-68 -11L-30 3'));
}
function cizTuzak(g) {
  const p = s => new Path2D(s), I = '#3d0712'; g.lineJoin = 'round'; g.lineCap = 'round';
  g.fillStyle = '#7b1f2b'; g.fill(p('M0 -190C10 -190 16 -186 22 -182L262 -44C276 -34 276 -22 272 -10L272 8C268 18 262 24 252 30L16 158C6 164 -6 164 -16 158L-252 30C-262 24 -268 18 -272 8L-272 -10C-276 -22 -276 -34 -262 -44L-22 -182C-16 -186 -10 -190 0 -190Z')); g.strokeStyle = I; g.lineWidth = 15; g.stroke(p('M0 -190C10 -190 16 -186 22 -182L262 -44C276 -34 276 -22 272 -10L272 8C268 18 262 24 252 30L16 158C6 164 -6 164 -16 158L-252 30C-262 24 -268 18 -272 8L-272 -10C-276 -22 -276 -34 -262 -44L-22 -182C-16 -186 -10 -190 0 -190Z'));
  g.fillStyle = '#5a1420'; g.fill(p('M-262 -14L0 126L262 -14L262 12L10 146C4 150 -4 150 -10 146L-262 12Z'));
  const lg = g.createLinearGradient(-200, -120, 160, 110); lg.addColorStop(0, '#b0454c'); lg.addColorStop(.6, '#8e3641'); lg.addColorStop(1, '#74303c'); g.fillStyle = lg; g.fill(p('M0 -176L252 -28L0 118L-252 -28Z'));
  g.strokeStyle = '#f0c3bd'; g.lineWidth = 6; g.stroke(p('M-248 -26L0 116L248 -26'));
  for (let s = 0; s < 5; s++) for (let u = 0; u < 3; u++) { const v = s - u; if (v < 0 || v > 2) continue; const x = (u - v) * 88, y = -118 + (u + v) * 46; g.save(); g.translate(x, y); g.fillStyle = 'rgba(40,0,10,.35)'; g.beginPath(); g.ellipse(4, 8, 42, 17, 0, 0, TAU); g.fill(); const K = 'M-3 -104C2 -108 5 -106 8 -100C18 -66 30 -34 39 -4C38 10 20 18 0 18C-20 18 -38 10 -39 -4C-28 -36 -14 -72 -3 -104Z'; g.fillStyle = '#e81a22'; g.fill(p(K)); g.fillStyle = '#ff7a5c'; g.fill(p('M-1 -96C-12 -62 -24 -32 -33 -4C-30 4 -22 8 -12 11C-10 -26 -6 -62 -1 -96Z')); g.fillStyle = '#ff3a34'; g.fill(p('M-1 -96C-6 -62 -10 -26 -12 11C-4 13 2 13 8 12C6 -26 4 -64 -1 -96Z')); g.fillStyle = '#b30d1c'; g.fill(p('M8 -92C16 -62 27 -32 35 -5C32 4 26 8 20 10C20 -22 14 -60 8 -92Z')); g.strokeStyle = I; g.lineWidth = 10; g.stroke(p(K)); g.restore() }
}
function yumusak(w, h, col, st = [[0, 1], [.35, .62], [.7, .2], [1, 0]]) { const c = cv(w, h), g = c.getContext('2d'); g.scale(w / 2, h / 2); const r = g.createRadialGradient(1, 1, 0, 1, 1, 1); st.forEach(([p, a]) => r.addColorStop(p, rgba(col, a))); g.fillStyle = r; g.fillRect(0, 0, 2, 2); return c }

export const hazir = () => atlas();
export function create(canvas) {
  const ctx = canvas.getContext('2d'), sivi = new Sivi(), sakin = !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches);
  let img = null, L = null, idx = 0, th = TEMA[0], st = { x: 0, y: 0, d: 1, olu: false, gems: new Set() }, W = 0, H = 0, S = 1, kal = 1, a = 40, Ww = 0, Hw = 0, ox = 0, oy = 0, z0 = 1, cam = { x: 0, y: 0, z: 1 };
  let stat = null, vin = null, set = {}, sets = [], cells = [], cellAt = () => '#', salla = [], duman = [], kab = [], yuzen = [], noktalar = [], parca = [], pat = [], tilki = null, es = {}, snap = true, bitti = false, raf = 0, t0 = performance.now(), sonT = 0, fN = 0, yavas = 0, kareS = 0, kareN = 0;
  let yol = 0, sonXY = null, sonHar = -9, don = 0, sonD = 1, oluT = 0, oluP = false, yuru = 0, kirp = 2.5, perde = 0, gemSt = new Map(), kazT = 0, pufT = 0;
  const P = (i, j) => [ox + (i - j) * a, oy + (i + j) * a * KY];

  /* ----- görsel takımları ----- */
  const kes = n => { const [x, y, w, h] = SP[n], c = cv(w, h); c.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h); return c };
  function takim(ti) {
    if (sets[ti]) return sets[ti]; const T = TEMA[ti], X = SUS[T.sivi] || {}, o = { agac: [], blok: [] };
    const bl = ['blok1', 'blok2', 'blok3', 'blok4', 'blok5'].map(n => { const c = recolor(kes(n), X.blok); if (X.blokUst) { const g = c.getContext('2d'); g.save(); g.translate(159, 91); g.scale(.5, .5); X.blokUst(g, n); g.restore() } return c }); o.blok = bl.map(mips);
    const isikSag = { t1: 1, t2: 1, t4: 0, t5: 0 };
    if (X.cam !== false) for (const n of ['t1', 't2', 't4', 't5']) { const raw = kes(n), ton = X.agacRenk || [null, null, null]; ton.forEach((m, k) => { let c; if (m) c = recolor(raw, m, { t1: 1.08, t2: .96, t4: 1.52, t5: 1.08 }[n], X.govde); else c = k == 0 ? raw : multiply(raw, k == 1 ? '#d58a80' : '#8d4a58'); if (X.agacUst) { const g = c.getContext('2d'); X.agacUst(g, n, c.width, c.height, k) } o.agac.push({ m: mips(c), ton: k, sag: isikSag[n], w: raw.width / ART, h: raw.height / ART, dip: 1 }) }) }
    if (X.agaclar) X.agaclar.forEach(q => { const r = rng(q.t || 7), n = q.n || 1; for (let k = 0; k < n; k++) { const c = cv(q.w * ART, q.h * ART), g = c.getContext('2d'); g.scale(.5, .5); g.translate(q.w * 160, q.h * 320 - (q.alt || 14)); g.lineJoin = g.lineCap = 'round'; q.ciz(g, r, k); o.agac.push({ m: mips(c), ton: q.ton ?? k % 3, sag: 1, w: q.w, h: q.h, ozel: 1, yakin: q.yakin }) } });
    const vek = q => { if (!q) return null; const c = cv(q.w * ART, q.h * ART), g = c.getContext('2d'); g.scale(.5, .5); g.translate(q.w * 160, q.h * 320 - (q.alt || 14)); g.lineJoin = g.lineCap = 'round'; q.ciz(g, rng(5)); return { m: mips(c), w: q.w, h: q.h, duman: q.duman, dx: q.dx } };
    { const c = recolor(kes('kulube'), X.evRenk); if (X.evUst) { const g = c.getContext('2d'); g.save(); g.scale(.5, .5); g.translate(-4378, -2155); g.lineJoin = g.lineCap = 'round'; X.evUst(g); g.restore() } o.ev = X.ev ? vek(X.ev) : { m: mips(c), w: 275 / ART, h: 325 / ART, duman: [-.52, 1.86] } }
    { o.kaya = X.kaya === false ? [] : [{ m: mips(recolor(kes('kaya'), X.kayaRenk)), w: 232 / ART, h: 202 / ART }]; (X.kayalar || []).forEach(q => o.kaya.push(vek(q))) }
    o.dag = X.dag ? vek(X.dag) : X.dag === null ? null : { m: mips(kes('yanardag')), w: 358 / ART, h: 228 / ART, duman: [0, 1.36], lav: 1 };
    return sets[ti] = o;
  }

  /* ----- ölçü ----- */
  function olc() {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; cells.forEach(([i, j]) => { const cx = i - j, cy = (i + j + 1) * KY; x0 = Math.min(x0, cx - 1.05); x1 = Math.max(x1, cx + 1.05); y0 = Math.min(y0, cy - 2.42); y1 = Math.max(y1, cy + KY + BH) });
    const fit = Math.min(W * .88 / (x1 - x0), H * .925 / (y1 - y0), H * .152, W * .13), enAz = 21 * S; a = Math.max(fit, Math.min(enAz, H * .1)); z0 = fit / a; Ww = Math.round(W / z0); Hw = Math.round(H / z0);
    ox = Ww / 2 - (x0 + x1) / 2 * a; oy = Hw / 2 - (y0 + y1) / 2 * a;
  }

  /* ----- sahneyi kur: kıyı, uzaklık alanları, zemin, orman ----- */
  function kur() {
    if (!L || !img || W < 8) return; const T = th, r = rng(911 + idx * 131), X = SUS[T.sivi] || {}; set = takim(TEMA.indexOf(T)); olc();
    // kıyı çizgisi: yola uzaklık + gürültü
    const q = 5, pad = 4, i0 = Math.min(...cells.map(c => c[0])) - pad, j0 = Math.min(...cells.map(c => c[1])) - pad, i1 = Math.max(...cells.map(c => c[0])) + 1 + pad, j1 = Math.max(...cells.map(c => c[1])) + 1 + pad, nx = (i1 - i0) * q + 1, ny = (j1 - j0) * q + 1, f = new Float32Array(nx * ny), sd = idx * 7.3;
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const u = i0 + x / q - .24, v = j0 + y / q - .24; let d = 1e9; for (const [ci, cj] of cells) { const dx = Math.max(ci - u, u - ci - 1, 0), dy = Math.max(cj - v, v - cj - 1, 0), e = dx * dx + dy * dy; if (e < d) d = e } f[y * nx + x] = Math.sqrt(d) - 1.26 + (noise(u * .55 + sd, v * .55 + 9) - .5) * .62 + (noise(u * 1.5 + 31, v * 1.5 + sd) - .5) * .2 }
    const ls = contour(f, nx, ny).map(l => smooth(l, 3)); let big = ls.filter(l => Math.abs(area(l)) > q * q * 2); const sgn = big.length ? Math.sign(area(big.reduce((m, l) => Math.abs(area(l)) > Math.abs(area(m)) ? l : m))) : 1; big = big.filter(l => Math.sign(area(l)) == sgn);
    const g2s = ([x, y]) => { const u = i0 + x / q, v = j0 + y / q; return [ox + (u - v) * a, oy + (u + v) * a * KY + (BH - GH) * a] }, kiyi = dy => { const p = new Path2D(); big.forEach(l => p.addPath(closed(l, g2s, dy))); return p }, Cg = kiyi(0), Cl = kiyi(GH * a);
    // maskeler → uzaklık alanları
    const k = 1 / Math.max(1.5, Hw / 230), mw = Math.ceil(Ww * k), mh = Math.ceil(Hw * k), mask = fn => { const c = cv(mw, mh), g = c.getContext('2d', { willReadFrequently: true }); g.scale(k, k); g.fillStyle = '#fff'; fn(g); const d = g.getImageData(0, 0, mw, mh).data, o = new Float32Array(mw * mh); for (let i = 0; i < o.length; i++) o[i] = d[i * 4 + 3] / 255; return o };
    const her = (g, p, dy) => cells.forEach(([i, j]) => { const [x, y] = P(i + .5, j + .5); g.save(); g.translate(x, y + dy * a); g.scale(a / 320, a / 320); g.fill(p); g.restore() });
    const mB = mask(g => her(g, BAZ, BH)), mP = mask(g => her(g, BLK, 0)), mL = mask(g => g.fill(Cl)), mG = mask(g => g.fill(Cg)), dB = edt(mB, mw, mh), dP = edt(mP, mw, mh), dK = edt(mL, mw, mh, true), dG = edt(mG, mw, mh), ak = a * k;
    const tex = new Uint8Array(mw * mh * 4); for (let i = 0; i < mw * mh; i++) { tex[i * 4] = clamp(dB[i] / ak / 1.2, 0, 1) * 255; tex[i * 4 + 1] = clamp(dK[i] / ak / 1.2, 0, 1) * 255; tex[i * 4 + 3] = 255 } sivi.set(tex, mw, mh, Ww, Hw, a, T.s);
    const oku = (F, x, y) => { const X_ = clamp(Math.round(x * k), 0, mw - 1), Y_ = clamp(Math.round(y * k), 0, mh - 1); return F[Y_ * mw + X_] / ak };
    noktalar = []; for (let n = 0; n < 4000 && noktalar.length < 260; n++) { const x = r() * Ww, y = r() * Hw; if (oku(dK, x, y) > .3 && oku(dB, x, y) > .36 && oku(dP, x, y) > .12) noktalar.push([x, y, Math.min(oku(dK, x, y), oku(dP, x, y))]) }

    /* --- durağan katman --- */
    if (stat) stat.width = stat.height = 0; stat = cv(Ww, Hw); const g = stat.getContext('2d'); g.lineJoin = g.lineCap = 'round'; g.imageSmoothingQuality = 'high';
    const lx = Ww / 2, ly = Hw * .54, R0 = Math.hypot(Ww, Hw * 1.5) * .5; g.save(); g.translate(lx, ly); g.scale(1, .66); const zr = g.createRadialGradient(0, 0, R0 * .2, 0, 0, R0 * 1.08); [0, .4, .74, 1].forEach((p, i) => zr.addColorStop(p, T.zemin[i])); g.fillStyle = zr; g.fillRect(-Ww, -Hw * 1.6, Ww * 2, Hw * 3.2); g.restore();
    const leke = (x, y, s, col, al, sq = .5) => { const n = 11, ps = r() * 99; g.fillStyle = rgba(col, al); g.fill(closed(Array.from({ length: n }, (_, i) => { const w = i / n * TAU, rr = s * (.72 + noise(Math.cos(w) * 1.4 + ps, Math.sin(w) * 1.4 + ps) * .6); return [x + Math.cos(w) * rr, y + Math.sin(w) * rr * sq] }), p => p)) };
    for (let n = 0; n < 16; n++) leke(r() * Ww, r() * Hw, a * (1.2 + r() * 2.6), T.leke[n % 3 == 0 ? 1 : 0], .1 + r() * .1);
    X.zemin && X.zemin(g, { W: Ww, H: Hw, a, r, oku: (x, y) => oku(dG, x, y) });
    // gölün çevreye vuran ışığı
    [[2.6, .09], [1.7, .11], [1.0, .13]].forEach(([w, al]) => { g.strokeStyle = rgba(T.isik, al); g.lineWidth = w * a; g.stroke(Cg) });
    g.strokeStyle = T.kenar; g.lineWidth = .27 * a; g.stroke(Cg); g.strokeStyle = rgba(T.cizgi, .16); g.lineWidth = .06 * a; g.save(); g.translate(0, .02 * a); g.stroke(Cg); g.restore();
    // çukur + duvar
    g.save(); g.globalCompositeOperation = 'destination-out'; g.fill(Cg); g.restore();
    g.save(); g.clip(Cg); g.fillStyle = T.duvar[0]; g.fillRect(0, 0, Ww, Hw); g.fillStyle = T.duvar[1]; g.fill(kiyi(GH * a * .52)); g.globalCompositeOperation = 'destination-out'; g.fill(Cl); g.restore();
    g.strokeStyle = T.cizgi; g.lineWidth = Math.max(1.5, .042 * a); g.stroke(Cg);
    if (!sivi.ok) { g.save(); g.globalCompositeOperation = 'destination-over'; g.fillStyle = T.s.b; g.fillRect(0, 0, Ww, Hw); g.restore(); g.save(); g.clip(Cg); g.clip(Cl); g.strokeStyle = T.s.k; g.lineWidth = .2 * a; g.stroke(Cl); g.fillStyle = T.s.r; g.strokeStyle = T.s.r; cells.forEach(([i, j]) => { const [x, y] = P(i + .5, j + .5); g.save(); g.translate(x, y + BH * a); g.scale(a / 320, a / 320); g.lineWidth = 80; g.stroke(BAZ); g.restore() }); g.restore() }

    // --- eşya yerleşimi ---
    const da = a * (1 + .4 * clamp((42 * S - a) / (22 * S), 0, 1)), dolu = [], objs = [], bos = (x, y, w, h, pay = 0) => dolu.every(([X0, Y0, X1, Y1]) => x + w / 2 + pay < X0 || x - w / 2 - pay > X1 || y + pay * .5 < Y0 || y - h - pay * .5 > Y1), ekle = (o, x, y, w, h, flip, golge = 1) => objs.push({ o, x, y, w, h, flip, golge });
    const ustTemiz = (x, y, w, h, m) => [[-.36, .12], [.36, .12], [-.3, .4], [.3, .4], [0, .6], [-.14, .8], [.14, .8], [0, 1]].every(([u, v]) => oku(dP, x + u * w, y - v * h) > m); duman = []; salla = [];
    if (set.dag) { let en = null; const w = set.dag.w * da * 1.06, h = set.dag.h * da * 1.06; for (let n = 0; n < 500; n++) { const x = Ww * (.05 + r() * .9), y = h * .8 + r() * Hw * .4; if (oku(dG, x, y) < .55 || [[-.5, 0], [.5, 0], [-.5, .1], [.5, .1], [-.3, -.02], [.3, -.02]].some(([u, v]) => oku(dG, x + u * w, y - v * h) < .3)) continue; const p = -Math.abs(x - Ww * (idx % 2 ? .2 : .8)) / Ww * 2 - Math.max(0, h - y + 4) / h * 3 + Math.min(1.4, oku(dG, x, y)) * .3 - y / Hw * .4; if (!en || p > en[2]) en = [x, y, p] }
      if (en) { ekle(set.dag, en[0], en[1], w, h, idx % 2 == 1, 0); dolu.push([en[0] - w * .46, en[1] - h * .8, en[0] + w * .46, en[1] + a * .1]); if (set.dag.duman) duman.push({ x: en[0], y: en[1] - set.dag.duman[1] * da * 1.06, s: da * .5, k: 'dag' })
        let e2 = null; const w2 = w * .72, h2_ = h * .72; for (let n = 0; n < 400; n++) { const x = Ww * r(), y = h2_ * .7 + r() * Hw * .34; if (!bos(x, y, w2, h2_, a * .2) || Math.abs(x - en[0]) > w * 1.7 || oku(dG, x, y) < .7 || oku(dG, x - w2 * .5, y) < .35 || oku(dG, x + w2 * .5, y) < .35) continue; const p = -Math.abs(x - en[0]) / w - y / Hw; if (!e2 || p > e2[2]) e2 = [x, y, p] } if (e2) { ekle(set.dag, e2[0], e2[1], w2, h2_, idx % 2 == 0, 0); dolu.push([e2[0] - w2 * .46, e2[1] - h2_ * .8, e2[0] + w2 * .46, e2[1] + a * .08]); if (set.dag.duman) duman.push({ x: e2[0], y: e2[1] - set.dag.duman[1] * da * .76, s: da * .34, k: 'dag' }) } } }
    { const w = set.ev.w * da * 1.08, h = set.ev.h * da * 1.08; [[.0, .5, 0, .56], [.5, 1, 0, .56], [0, .5, .5, 1], [.5, 1, .5, 1]].forEach(([x0, x1, y0, y1]) => { let en = null; for (let n = 0; n < 420; n++) { const x = Ww * lerp(x0, x1, r()), y = Hw * lerp(y0, y1, r()); if (x < w * .56 || x > Ww - w * .56 || y < h * .96 || y > Hw - a * .12) continue; const d = oku(dG, x, y); if (d < .3 || oku(dG, x - w * .42, y - h * .12) < .24 || oku(dG, x + w * .42, y - h * .12) < .24 || !ustTemiz(x, y, w, h, .22) || !bos(x, y, w, h, a * .3)) continue; const p = -Math.abs(d - .75) - Math.max(0, .12 - oku(dG, x, y - h * .5)) * 3 + r() * .25; if (!en || p > en[2]) en = [x, y, p] } if (en) { const fl = set.ev.dx ? 0 : en[0] < Ww / 2; ekle(set.ev, en[0], en[1], w, h, fl); dolu.push([en[0] - w * .55, en[1] - h * .82, en[0] + w * .55, en[1] + a * .5]); if (set.ev.duman && !sakin) duman.push({ x: en[0] + set.ev.duman[0] * da * (fl ? -1 : 1), y: en[1] - set.ev.duman[1] * da, s: da * .2, k: 'ev' }) } }) }
    for (let n = 0, m = 0; n < 500 && m < 5; n++) { const x = Ww * r(), y = Hw * (.12 + r() * .86), d = oku(dG, x, y), o = set.kaya[Math.floor(r() * set.kaya.length)], s = da * (.42 + r() * .42), w = o.w * s, h = o.h * s; if (d < .2 || d > 1.1 || oku(dG, x - w * .4, y) < .16 || oku(dG, x + w * .4, y) < .16 || !bos(x, y, w, h, a * .12) || !ustTemiz(x, y, w, h, .1)) continue; ekle(o, x, y, w, h, r() < .5); dolu.push([x - w * .5, y - h * .7, x + w * .5, y + a * .1]); m++ }
    // ağaçlar: kümeler halinde, göle yakın aydınlık, uzakta koyu
    const sx = .78 * da, sy = .4 * da, duz = set.agac.filter(o => !o.ozel), oz = set.agac.filter(o => o.ozel), ag = [];
    for (let y = -sy; y < Hw + 1.9 * da; y += sy) for (let x = -sx + (Math.round(y / sy) % 2) * sx * .5; x < Ww + sx; x += sx) {
      const X_ = x + (r() - .5) * sx * .8, Y_ = y + (r() - .5) * sy * .8, ic = Y_ <= Hw, d = ic ? oku(dG, X_, Y_) : oku(dG, X_, Hw - 1) + (Y_ - Hw) / a, kume = noise(X_ / a * .42 + sd, Y_ / a * .75 + 3), uz = Math.hypot((X_ - lx) / Ww * 2, (Y_ - ly) / Hw * 2), p = sst(.42, 1.7, d) * (.1 + sst(.36, .6, kume) * .9) + sst(.95, 1.35, uz) * .55; const rs = r(), rk = r(), rt = r(), rh = r(); if (d < .42 || rs > p * .92) continue;
      const ton = clamp(Math.floor(sst(.62, 1.5, uz + (rt - .5) * 1.05) * 3), 0, 2), hav = oz.length && (!duz.length || rk < (X.ozelOran ?? .5)) ? oz.filter(o => !o.yakin || d < 1.6) : duz.filter(o => o.ton == ton), o = hav[Math.floor(rk * 997) % Math.max(1, hav.length)]; if (!o) continue;
      const on = sst(.6, 1.05, Y_ / Hw), s = da * (o.ozel ? .82 + rh * .3 : (.86 + rh * .3 + on * .2) * (2.62 / o.h) * (.9 + (o.h - 1.6) * .14)), w = o.w * s, h = o.h * s; if (!bos(X_, Y_, w * .7, h * .75, 0) || !ustTemiz(X_, Y_, w, h, .16)) continue;
      if (ag.some(q => Math.abs(q[0] - X_) < w * .34 && Math.abs(q[1] - Y_) < w * .16)) continue; ag.push([X_, Y_]); ekle(o, X_, Y_, w, h, o.ozel ? r() < .5 : (o.sag == 1) == (X_ > lx))
    }
    // otlar
    for (let n = 0, m = 0; n < 260 && m < 16; n++) { const x = Ww * r(), y = Hw * r(); if (oku(dG, x, y) < .3 || !bos(x, y, a * .4, a * .3) || ag.some(q => Math.abs(q[0] - x) < a * .5 && Math.abs(q[1] - y) < a * .3)) continue; m++; const s = a * (.09 + r() * .04); g.strokeStyle = T.ot; g.lineWidth = Math.max(1.2, a * .032); if (X.ot) { X.ot(g, x, y, s, r); continue } g.beginPath(); g.moveTo(x - s * 1.5, y); g.quadraticCurveTo(x - s * 1.7, y - s * 1.1, x - s * 1.1, y - s * 1.2); g.quadraticCurveTo(x - s * .7, y - s, x - s * .5, y - s * .3); g.quadraticCurveTo(x - s * .4, y - s * 1.9, x, y - s * 1.9); g.quadraticCurveTo(x + s * .5, y - s * 1.8, x + s * .5, y - s * .3); g.quadraticCurveTo(x + s * .8, y - s * 1.2, x + s * 1.2, y - s * 1.1); g.quadraticCurveTo(x + s * 1.7, y - s * .9, x + s * 1.4, y); g.stroke() }
    // bloklar (arkadan öne)
    cells.slice().sort((p, q_) => p[0] + p[1] - q_[0] - q_[1] || p[0] - q_[0]).forEach(([i, j]) => { const [x, y] = P(i + .5, j + .5), h = h2(i * 7 + idx * 3, j * 13 + 5), n = Math.floor(h * 5), fl = h2(i + 50, j + idx) < .5, s = a / ART; put(g, set.blok[n], x - 159 * s, y - 91 * s, 318 * s, 287 * s, fl) });
    // gölgeler + nesneler
    objs.sort((p, q_) => p.y - q_.y); objs.forEach(o => { if (!o.golge) return; g.fillStyle = rgba(T.golge, .42); g.beginPath(); const yon = o.x < lx ? 1 : -1; o.o === set.ev ? g.ellipse(o.x + yon * o.w * .14, o.y - o.w * .17, o.w * .56, o.w * .24, 0, 0, TAU) : g.ellipse(o.x + yon * o.w * .1, o.y - o.w * .03, o.w * .46, o.w * .17, 0, 0, TAU); g.fill() });
    const onde = sakin ? [] : objs.filter(o => o.o.ton !== undefined && o.y > Hw * .62).slice(-14), son = onde.length ? onde[0].y : 1e9; objs.forEach(o => { if (o.y >= son && o.o.ton !== undefined) salla.push(o); else if (o.y >= son) salla.push(Object.assign(o, { sabit: 1 })); else put(g, o.o.m, o.x - o.w / 2, o.y - o.h + (o.o.ton !== undefined ? o.w * .06 : 0), o.w, o.h, o.flip) });
    salla.forEach(o => { let i = 0; const m = o.o.m; while (i < m.length - 1 && m[i + 1].width >= o.w) i++; const c = cv(o.w, o.h), q_ = c.getContext('2d'); q_.imageSmoothingQuality = 'high'; if (o.flip) { q_.translate(c.width, 0); q_.scale(-1, 1) } q_.drawImage(m[i], 0, 0, c.width, c.height); o.c = c; o.ph = r() * 6 });
    // kenar karartması
    vin = cv(96, 56); { const q_ = vin.getContext('2d'); q_.scale(96, 56); const vr = q_.createRadialGradient(.5, .52, .34, .5, .52, .82); vr.addColorStop(0, rgba(T.vin, 0)); vr.addColorStop(.6, rgba(T.vin, .13)); vr.addColorStop(1, rgba(T.vin, .5)); q_.fillStyle = vr; q_.fillRect(0, 0, 1, 1) }
    // sıvı üstünde yüzenler
    yuzen = []; if (X.yuzen) { const nk = noktalar.filter(p => p[2] > .62); for (let n = 0; n < 60 && yuzen.length < (X.yuzenN || 6) && nk.length; n++) { const p = nk[Math.floor(r() * nk.length)]; if (yuzen.every(o => Math.hypot(o.x - p[0], (o.y - p[1]) * 1.6) > a * 1.5)) yuzen.push({ x: p[0], y: p[1], s: a * (.75 + r() * .4), ph: r() * 6, t: Math.floor(r() * 9) }) } }
    kab = Array.from({ length: Math.min(11, Math.ceil(noktalar.length / 16)) }, (_, n) => ({ t: r() * -5, n })); esyalar(); tilkiHazirla(); snap = true;
  }

  /* ----- eşya görselleri (ölçüye göre bir kez) ----- */
  function esyalar() {
    const s = a / 320, vek = (w, h, cx, cy, fn) => { const c = cv(w * s, h * s), g = c.getContext('2d'); g.scale(s, s); g.translate(cx, cy); fn(g); return { c, x: -cx * s, y: -cy * s } };
    es = { tas: vek(190, 280, 95, 140, g => cizTas(g, th.tas)), tuzak: vek(600, 400, 300, 210, cizTuzak), tasI: yumusak(a * 1.9, a * 1.9, th.tas, [[0, .85], [.3, .55], [.6, .18], [1, 0]]), kir: yumusak(a * 3, a * 2, '#ff1a1a', [[0, .95], [.45, .8], [.68, .35], [1, 0]]), yes: yumusak(a * 2.7, a * 1.8, '#3dff6a', [[0, .7], [.5, .55], [.75, .2], [1, 0]]), beyaz: yumusak(32, 32, '#ffffff'), golge: yumusak(64, 40, '#1a0a08', [[0, .75], [.55, .6], [.85, .18], [1, 0]]) };
    es.direk = vek(80, 440, 40, 410, g => { g.lineJoin = g.lineCap = 'round'; const I = '#1c3312'; g.strokeStyle = I; g.lineWidth = 46; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -350); g.stroke(); const lg = g.createLinearGradient(-14, 0, 14, 0); lg.addColorStop(0, '#a8703c'); lg.addColorStop(.35, '#d59a5c'); lg.addColorStop(1, '#6b3f1e'); g.strokeStyle = lg; g.lineWidth = 26; g.stroke(); g.fillStyle = I; g.beginPath(); g.arc(0, -368, 33, 0, TAU); g.fill(); const rg = g.createRadialGradient(-8, -378, 2, 0, -368, 24); rg.addColorStop(0, '#ffe3b8'); rg.addColorStop(.5, '#c98a50'); rg.addColorStop(1, '#8a5228'); g.fillStyle = rg; g.beginPath(); g.arc(0, -368, 22, 0, TAU); g.fill() });
    // blok üstü yüzeyine oturan yeşil halka
    es.halka = vek(700, 420, 350, 210, g => { g.save(); g.fillStyle = 'rgba(90,240,110,.5)'; g.fill(UST); g.restore(); const el = (rx, ry) => { g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU) }; g.lineWidth = 58; g.strokeStyle = 'rgba(150,255,90,.45)'; el(156, 92); g.stroke(); g.lineWidth = 40; g.strokeStyle = '#8cf04a'; el(156, 92); g.stroke(); g.lineWidth = 22; g.strokeStyle = '#d2ff6e'; el(156, 92); g.stroke(); g.strokeStyle = '#0b6b28'; g.lineWidth = 9; el(180, 112); g.stroke(); el(131, 72); g.stroke() });
  }

  /* ----- tilki ----- */
  function tilkiHazirla() { const k = a / ART * tK(); tilki = {}; for (const n of ['f_kuyruk', 'f_botL', 'f_botR', 'f_kolL', 'f_govde', 'f_kolR', 'f_bas', 'f_kirp', 'f_mutlu', 'f_sersem', 'b_bas', 'b_govde', 'b_kuyruk', 'b_botL', 'b_botR']) { const [, , w, h, x, y] = SP[n], c = cv(w * k, h * k); put(Object.assign(c.getContext('2d'), { imageSmoothingQuality: 'high' }), mips(kes(n)), 0, 0, c.width, c.height); tilki[n] = { c, x: x * k, y: y * k, w: w * k, h: h * k } } tilki.k = k }
  const tK = () => a < 34 * S ? 1.12 : 1;
  function par(n, dx = 0, dy = 0, ang = 0, px = 0, py = 0) { const p = tilki[n], k = tilki.k; if (!ang) { ctx.drawImage(p.c, p.x + dx * k, p.y + dy * k, p.w, p.h); return } ctx.save(); ctx.translate((px + dx) * k, (py + dy) * k); ctx.rotate(ang); ctx.drawImage(p.c, p.x - px * k, p.y - py * k, p.w, p.h); ctx.restore() }
  function tilkiCiz(x, y, d, t, dt, mutlu) {
    const k = tilki.k, on = mutlu || d == 1 || d == 2, ay = mutlu ? sonD == 1 || sonD == 0 : d == 0 || d == 1, f = yol * TAU, w = yuru, s1 = Math.sin(f), c1 = Math.cos(f), nef = Math.sin(t * 2.3), L1 = Math.max(0, s1) * 15 * w, L2 = Math.max(0, -s1) * 15 * w, sw = 12 * w, iy = on ? .5 : -.5;
    const zp = mutlu ? Math.abs(Math.sin(t * 5.4)) : 0, hop = zp * a * .42, bob = -Math.abs(s1) * 6 * w + (1 - w) * nef * .9, sq = 1 + (1 - w) * nef * .008 + (mutlu ? (zp < .2 ? -.07 * (1 - zp / .2) : .03) : 0) - oluT * .06, dn = 1 - Math.sin(clamp(don, 0, 1) * Math.PI) * .32;
    // yer gölgesi
    ctx.globalAlpha = .62 * (1 - zp * .35); ctx.drawImage(es.golge, x - a * .66 * (1 - zp * .2) + (ay ? -1 : 1) * a * .05, y - a * .25, a * 1.32 * (1 - zp * .2), a * .54); ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(x, y - hop); if (oluT > .01) { ctx.translate((ay ? 1 : -1) * -a * .35 * oluT, a * .02 * oluT); ctx.rotate((ay ? -1 : 1) * oluT * 1.32) } ctx.scale((ay ? -1 : 1) * dn / Math.sqrt(sq), sq); ctx.translate(-125 * k, -404 * k);
    const kw = Math.sin(t * (w > .3 ? 11 : mutlu ? 13 : 2.6)) * (w > .3 ? .13 : mutlu ? .16 : .07);
    if (on) {
      par('f_kuyruk', 0, bob, kw, 170, 320); par('f_botL', -c1 * sw * .87, -L1 - c1 * sw * .45); par('f_botR', c1 * sw * .87, -L2 + c1 * sw * .45); const kol = mutlu ? 1.9 + Math.sin(t * 16) * .16 : 0;
      par('f_kolL', 0, bob, mutlu ? kol : c1 * .3 * w, 64, 262); par('f_govde', 0, bob); par('f_kolR', 0, bob, mutlu ? -kol : c1 * .3 * w, 174, 258); const hb = bob * 1.35 + (1 - w) * Math.sin(t * 2.3 - .5) * .9, ha = (1 - w) * Math.sin(t * .9) * .018 + s1 * .03 * w; par('f_bas', 0, hb, ha, 130, 240);
      if (oluT > .3) par('f_sersem', 0, hb, ha, 130, 240); else if (mutlu) par('f_mutlu', 0, hb, ha, 130, 240); else { kirp -= dt; if (kirp < 0) { par('f_kirp', 0, hb, ha, 130, 240); if (kirp < -.13) kirp = 2 + Math.random() * 3.4 } }
    } else {
      par('b_botL', -c1 * sw * .87, -L1 + c1 * sw * .45); par('b_botR', c1 * sw * .87, -L2 - c1 * sw * .45); par('f_kolL', 0, bob, -c1 * .28 * w, 64, 262); par('b_govde', 0, bob); par('f_kolR', 0, bob, -c1 * .28 * w, 174, 258); par('b_bas', 0, bob * 1.35 + (1 - w) * Math.sin(t * 2.3 - .5) * .9, s1 * .03 * w, 130, 240); par('b_kuyruk', 0, bob - 7, kw * 1.1, 122, 348);
    }
    ctx.restore();
    if (oluT > .5) { const ys = y - a * .95; for (let q = 0; q < 3; q++) { const w2 = t * 4 + q * TAU / 3; yildiz(x + (ay ? -1 : 1) * a * .55 + Math.cos(w2) * a * .5, ys + Math.sin(w2) * a * .16, a * .13, '#ffe14a') } }
  }
  function yildiz(x, y, s, col) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const w = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? s * .45 : s; ctx.lineTo(x + Math.cos(w) * q, y + Math.sin(w) * q) } ctx.closePath(); ctx.lineJoin = 'round'; ctx.strokeStyle = '#5a3204'; ctx.lineWidth = s * .36; ctx.stroke(); ctx.fillStyle = col; ctx.fill() }
  function patla(x, y, col, n, g = 1) { for (let q = 0; q < n; q++) { const w = Math.random() * TAU, v = a * (1.2 + Math.random() * 2.4); pat.push({ x, y, vx: Math.cos(w) * v, vy: Math.sin(w) * v * .7 - a * 2.4 * g, t: 0, o: .55 + Math.random() * .35, s: a * (.05 + Math.random() * .06), c: col[q % col.length] }) } }

  /* ----- eşyalar ----- */
  function bayrak(x, y, t, yakin) {
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .3 + Math.sin(t * 2.4) * .08; ctx.drawImage(es.yes, x - a * 1.35, y - a * .9); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(es.halka.c, x + es.halka.x, y + es.halka.y);
    { const p = (t * .5) % 1; ctx.strokeStyle = `rgba(190,255,120,${(1 - p) * .6})`; ctx.lineWidth = a * .04; ctx.beginPath(); ctx.ellipse(x, y, a * (.5 + p * .34), a * (.3 + p * .2), 0, 0, TAU); ctx.stroke() }
    const ky = sst(0, 1, 1 - yakin); x += a * .54 * ky; y -= a * .1 * ky;
    return () => {
      ctx.drawImage(es.direk.c, x + es.direk.x, y + es.direk.y); const s = a / 320, bx = x + 16 * s, by = y - 336 * s, LN = 300 * s, N = 14, ust = [], alt = []; for (let i = 0; i <= N; i++) { const u = i / N, am = 30 * s * Math.min(1, u * 2.2), dl = Math.sin(u * 5.2 - t * 5) * am; ust.push([bx + u * LN, by + dl + u * 76 * s]); alt.push([bx + u * LN, by + dl + (1 - u) * 168 * s + u * 84 * s]) }
      const sek = (f0, f1) => { ctx.beginPath(); const i0 = f0 * N, i1 = f1 * N, al = (A, i) => { const j = Math.min(N - 1, Math.floor(i)), k = i - j; return [lerp(A[j][0], A[j + 1][0], k), lerp(A[j][1], A[j + 1][1], k)] }; for (let i = i0; i <= i1 + .01; i += .5) ctx.lineTo(...al(ust, Math.min(i, N))); for (let i = i1; i >= i0 - .01; i -= .5) ctx.lineTo(...al(alt, clamp(i, 0, N))); ctx.closePath() };
      ctx.lineJoin = 'round'; sek(0, 1); ctx.strokeStyle = '#0c4a1c'; ctx.lineWidth = 26 * s; ctx.stroke(); ctx.fillStyle = '#48e84e'; ctx.fill(); sek(0, .14); ctx.fillStyle = '#2fb43e'; ctx.fill(); sek(.36, .6); ctx.fillStyle = '#35bd44'; ctx.fill(); sek(.8, 1); ctx.fillStyle = '#9bff72'; ctx.fill();
    };
  }

  /* ----- her kare ----- */
  function sahne(t, dt) {
    const T = th, X = SUS[T.sivi] || {}, [hx, hy] = P(st.x + .5, st.y + .5);
    // yürüyüş
    if (sonXY) { const u = Math.hypot(st.x - sonXY[0], st.y - sonXY[1]); if (u > 1e-5 && u < 1.6 && !snap) { yol += u; sonHar = t } } sonXY = [st.x, st.y]; yuru += ((t - sonHar < .1 ? 1 : 0) - yuru) * Math.min(1, dt * 16); if (yuru < .02 && t - sonHar > .3) yol = 0; if (st.d != sonD) { don = snap ? 0 : 1; sonD = st.d } don = Math.max(0, don - dt * 7); oluT += ((st.olu ? 1 : 0) - oluT) * Math.min(1, dt * 9); if (snap) { oluT = st.olu ? 1 : 0; yuru = 0; oluP = st.olu }
    if (st.olu && !oluP) { oluP = true; patla(hx, hy - a * .5, ['#ff3a3a', '#ffb03a', '#ffffff'], 22) } if (!st.olu) oluP = false; const mut = !st.olu && !st.gems.size && cellAt(Math.round(st.x), Math.round(st.y)) == 'F' && t - sonHar > .25 && Math.abs(st.x - Math.round(st.x)) < .01 && Math.abs(st.y - Math.round(st.y)) < .01; if (mut && !kazT) { kazT = t; patla(hx, hy - a * 1.2, ['#ffe14a', '#6dff8a', '#5fe8ff', '#ff7ac0'], 26, 1.3) } if (!mut) kazT = 0;
    // kamera (yalnızca küçük ekranda yakınlaşır)
    if (z0 < .995) { const kos = t - sonHar < 1.6 || st.olu, hz = kos ? 1 : z0; cam.z = snap ? z0 : cam.z + (hz - cam.z) * Math.min(1, dt * 3.4); const vw = W / cam.z, vh = H / cam.z, cx = clamp(hx, vw / 2, Math.max(vw / 2, Ww - vw / 2)), cy = clamp(hy - a * .6, vh / 2, Math.max(vh / 2, Hw - vh / 2)); if (snap) { cam.x = cx; cam.y = cy } else { cam.x += (cx - cam.x) * Math.min(1, dt * 5); cam.y += (cy - cam.y) * Math.min(1, dt * 5) } cam.x = clamp(cam.x, vw / 2, Math.max(vw / 2, Ww - vw / 2)); cam.y = clamp(cam.y, vh / 2, Math.max(vh / 2, Hw - vh / 2)) } else { cam.z = 1; cam.x = Ww / 2; cam.y = Hw / 2 }
    snap = false; const tx = W / 2 - cam.x * cam.z, ty = H / 2 - cam.y * cam.z; ctx.setTransform(cam.z, 0, 0, cam.z, tx, ty); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'medium';
    // sıvı
    if (sivi.ok) { if (fN++ % 2 == 0 || fN < 4) sivi.draw(sakin ? 5 : t); ctx.drawImage(sivi.c, 0, 0, Ww, Hw) } else { ctx.fillStyle = T.s.b; ctx.fillRect(0, 0, Ww, Hw) }
    kabarcik(t, dt, T, X); yuzen.forEach(o => { ctx.save(); ctx.translate(o.x + Math.sin(t * .5 + o.ph) * a * .05, o.y + Math.sin(t * 1.1 + o.ph) * a * .03); ctx.rotate(Math.sin(t * .7 + o.ph) * .04); ctx.scale(o.s / 320, o.s / 320); ctx.lineJoin = ctx.lineCap = 'round'; X.yuzen(ctx, o.t); ctx.restore() });
    ctx.drawImage(stat, 0, 0);
    pat.forEach(p => { if (!p.toz) return; const q = 1 - p.t / p.o; ctx.globalAlpha = q * .55; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (1.7 - q * .7), 0, TAU); ctx.fill() }); ctx.globalAlpha = 1;
    // eşyalar + tilki (derinlik sırası)
    const list = []; for (const [i, j, c] of cells) { const [x, y] = P(i + .5, j + .5), dr = i + j; if (c == '^') { const p = .8 + Math.sin(t * 3 + i) * .16; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = p * .75; ctx.drawImage(es.kir, x - a * 1.5, y - a * .92); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = p * .72; ctx.drawImage(es.kir, x - a * 1.5, y - a * .92); ctx.globalAlpha = 1; list.push([dr, () => ctx.drawImage(es.tuzak.c, x + es.tuzak.x, y + es.tuzak.y)]) } if (c == 'F') { const q = bayrak(x, y, t, Math.hypot(st.x - i, st.y - j)); list.push([dr - .1, q]) } }
    gemSt.forEach((o, key) => { const v = st.gems.has(key), [i, j] = o.p, [x, y] = P(i + .5, j + .5); if (o.v && !v) { patla(x, y - a * .6, [th.tas, '#ffffff', mix(th.tas, '#ffffff', .5)], 18); o.u = t } o.v = v; if (!v && !(o.u && t - o.u < .35)) return; const up = v ? 0 : (t - o.u) / .35, by = Math.sin(t * 2.4 + o.ph) * a * .05; list.push([i + j + .02, () => { const gy = y - a * .62 + by - up * a * .9, k = v ? 1 : 1 - up * .5; ctx.globalAlpha = (1 - up) * (.5 - by / a); ctx.drawImage(es.golge, x - a * .28, y - a * .12, a * .56, a * .24); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (1 - up) * (.62 + Math.sin(t * 3 + o.ph) * .14); ctx.drawImage(es.tasI, x - a * .95, gy - a * .95); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1 - up; const c = es.tas; ctx.drawImage(c.c, x + c.x * k, gy + c.y * k, c.c.width * k, c.c.height * k); ctx.globalAlpha = 1; const tw = (t * .6 + o.ph) % 2.6; if (tw < .5 && v) parla(x + a * .1, gy - a * .22, a * .2 * Math.sin(tw / .5 * Math.PI)) }]) });
    list.push([st.x + st.y + .05, () => tilkiCiz(hx, hy, st.d, t, dt, mut)]); list.sort((p, q) => p[0] - q[0]).forEach(q => q[1]());
    if (yuru > .5 && t - pufT > .16) { pufT = t; pat.push({ toz: 1, x: hx + (Math.random() - .5) * a * .2, y: hy, vx: (Math.random() - .5) * a * .5, vy: -a * .25, t: 0, o: .45, s: a * .09, c: '#e9d8bf' }) }
    // ön ağaçlar (hafif salınım)
    salla.forEach(o => { const w = o.sabit ? 0 : Math.sin(t * 1.15 + o.ph) * .016 + Math.sin(t * 2.7 + o.ph * 2) * .005, dy = o.o.ton !== undefined ? o.w * .06 : 0; ctx.save(); ctx.transform(1, 0, w * -1, 1, o.x + w * 0, o.y + dy); ctx.drawImage(o.c, -o.w / 2, -o.h, o.w, o.h); ctx.restore() });
    if (!sakin) { dumanCiz(t); parcaCiz(t, dt, T) }
    for (let i = pat.length - 1; i >= 0; i--) { const p = pat[i]; p.t += dt; if (p.t > p.o) { pat.splice(i, 1); continue } if (!p.toz) p.vy += a * 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.toz) continue; const q = 1 - p.t / p.o; ctx.globalAlpha = Math.min(1, q * 2); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * q, 0, TAU); ctx.fill() } ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(vin, 0, 0, W, H);
    if (perde > 0) { perde = Math.max(0, perde - dt / .7); const u = 1 - perde, e = u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2, px = hx * cam.z + tx, py = (hy - a * .9) * cam.z + ty, R = a * .2 + e * Math.hypot(Math.max(px, W - px), Math.max(py, H - py)); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(px, py, R, 0, TAU, true); ctx.fillStyle = '#2a1509'; ctx.fill(); ctx.lineWidth = a * .12; ctx.strokeStyle = '#ffd266'; ctx.beginPath(); ctx.arc(px, py, R, 0, TAU); ctx.stroke() }
  }
  function parla(x, y, s) { if (s < .5) return; ctx.fillStyle = '#fff'; ctx.beginPath(); for (let i = 0; i < 8; i++) { const w = i * Math.PI / 4, q = i % 2 ? s * .22 : s; ctx.lineTo(x + Math.cos(w) * q, y + Math.sin(w) * q) } ctx.closePath(); ctx.fill() }
  function kabarcik(t, dt, T, X) {
    if (!noktalar.length) return; const kat = T.sivi == 'lava' || T.sivi == 'goo';
    kab.forEach(b => { b.t += dt; if (b.t > (b.o || 0)) { const p = noktalar[Math.floor(Math.random() * noktalar.length)]; b.x = p[0]; b.y = p[1]; b.s = a * Math.min(.1 + Math.random() * .16, p[2] * .4); b.o = 2.6 + Math.random() * 2.6; b.t = b.t > 50 ? 0 : b.o ? 0 : Math.random() * b.o; b.kat = kat && Math.random() < .75 } if (b.t < 0 || !b.x) return; const q = b.t / b.o, c = T.s.kopuk;
      if (b.kat) { if (q < .62) { const e = q < .5 ? 1 - Math.pow(1 - q / .5, 3) : 1 + Math.sin((q - .5) / .12 * Math.PI) * .12, rx = b.s * e; ctx.fillStyle = rgba(T.s.r2, .8); ctx.beginPath(); ctx.ellipse(b.x, b.y + rx * .1, rx * 1.12, rx * .66, 0, 0, TAU); ctx.fill(); ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(b.x, b.y - rx * .1, rx, rx * .62, 0, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.ellipse(b.x - rx * .34, b.y - rx * .34, rx * .24, rx * .12, -.4, 0, TAU); ctx.fill() } }
      const h0 = b.kat ? .56 : 0, u = (q - h0) / (1 - h0); if (u > 0 && u < 1) { ctx.strokeStyle = rgba(b.kat ? c : T.s.r, (1 - u) * (b.kat ? .95 : .7)); ctx.lineCap = 'round'; for (const m of b.kat ? [1.1, 1.7] : [1.4, 2.4]) { const rx = b.s * (m * .75 + u * m * .75); ctx.lineWidth = a * .034 * (1.2 - u); ctx.beginPath(); ctx.ellipse(b.x, b.y, rx, rx * .56, 0, .55, 2.0); ctx.stroke(); ctx.beginPath(); ctx.ellipse(b.x, b.y, rx, rx * .56, 0, 3.4 + m * .2, 5.0 + m * .2); ctx.stroke() } }
    });
  }
  function dumanCiz(t) {
    duman.forEach((d, n) => {
      const dag = d.k == 'dag', N = dag ? 7 : 4, boy = dag ? 4.6 : 5.2, L_ = [];
      for (let i = 0; i < N; i++) { const p = (t * (dag ? .085 : .16) + i / N + n * .37) % 1, s = d.s * (.26 + Math.sqrt(p) * .92) * (p > .7 ? 1 - (p - .7) / .3 : 1), x = d.x + Math.sin(p * 6.5 + n * 2) * d.s * .34 * p + p * p * d.s * 1.5, y = d.y - p * d.s * boy; L_.push([x, y, s]); if (p > .16) L_.push([x + s * .82 * (i % 2 ? 1 : -1), y + s * .3, s * .66]) }
      const yolu = (ek, dx = 0, dy = 0, k = 1) => { ctx.beginPath(); L_.forEach(([x, y, s]) => { const r = Math.max(0, s * k + ek); if (r > .4) { ctx.moveTo(x + dx * s + r, y + dy * s); ctx.arc(x + dx * s, y + dy * s, r, 0, TAU) } }); ctx.fill() }, D_ = th.duman || ['#241316', '#574046', '#745a5f'];
      if (dag) { ctx.fillStyle = D_[0]; yolu(a * .034); ctx.fillStyle = D_[1]; yolu(0); ctx.fillStyle = D_[2]; yolu(0, -.24, -.28, .46) } else { ctx.globalAlpha = .5; ctx.fillStyle = '#d9c6b4'; yolu(0); ctx.globalAlpha = 1 }
    });
  }
  function parcaCiz(t, dt, T) {
    const N = 26, k = T.parca; while (parca.length < N) parca.push({ x: Math.random(), y: Math.random(), v: .5 + Math.random(), ph: Math.random() * 6, s: .5 + Math.random() * .8, r: Math.random() * 3 });
    parca.forEach((p, i) => { let al = .9; if (k == 'kor') { p.y -= dt * .045 * p.v; p.x += Math.sin(t * 1.4 + p.ph) * dt * .012 } else if (k == 'kar' || k == 'seker') { p.y += dt * .05 * p.v; p.x += Math.sin(t + p.ph) * dt * .014 } else { p.x += Math.sin(t * .6 + p.ph) * dt * .014; p.y += Math.cos(t * .5 + p.ph * 2) * dt * .012 } if (p.y < -.03) p.y = 1.03; if (p.y > 1.03) p.y = -.03; p.x = (p.x + 1) % 1; const x = p.x * Ww, y = p.y * Hw, s = a * .035 * p.s;
      if (k == 'kor') { al = .45 + Math.sin(t * 5 + p.ph) * .4; ctx.globalAlpha = Math.max(0, al); ctx.fillStyle = i % 3 ? '#ffb43a' : '#ff6a1a'; ctx.beginPath(); ctx.ellipse(x, y, s * .8, s * 1.15, p.ph, 0, TAU); ctx.fill() }
      else if (k == 'kar') { ctx.globalAlpha = .85; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, s * 1.1, 0, TAU); ctx.fill() }
      else if (k == 'seker') { ctx.globalAlpha = .9; ctx.save(); ctx.translate(x, y); ctx.rotate(t * p.v + p.ph); ctx.fillStyle = ['#ffffff', '#ffe14a', '#6fd8ff', '#ff5aa0'][i % 4]; ctx.fillRect(-s * 1.4, -s * .5, s * 2.8, s); ctx.restore() }
      else { al = .25 + Math.abs(Math.sin(t * 1.3 + p.ph)) * .75; ctx.globalAlpha = al; if (k == 'spor') { ctx.fillStyle = i % 2 ? '#b8ff9a' : '#8af0ff'; ctx.beginPath(); ctx.arc(x, y, s * 1.2, 0, TAU); ctx.fill() } else parla(x, y, s * 2.6 * al) } }); ctx.globalAlpha = 1;
  }

  /* ----- boyut + döngü ----- */
  let sonAr = '';
  function boyut() {
    const kap = canvas.parentNode, kw = kap ? kap.clientWidth : innerWidth, dar = kw < 560, iki = innerWidth > 900, ar = Math.min(2.2, Math.max(dar ? 1.12 : 1.78, iki ? kw / Math.max(200, innerHeight - 330) : 0)).toFixed(3); if (sonAr !== ar) { sonAr = ar; canvas.style.aspectRatio = ar; canvas.style.setProperty('--ar', ar) }
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; S = Math.min(window.devicePixelRatio || 1, dar ? 2 : 2) * kal; S = Math.min(S, 2200 / w); const nw = Math.round(w * S), nh = Math.round(h * S); if (nw == W && nh == H && stat) return; W = nw; H = nh; canvas.width = W; canvas.height = H; kur()
  }
  let bz = 0; const gec = () => { clearTimeout(bz); bz = setTimeout(boyut, stat ? 90 : 0) }, ro = new ResizeObserver(gec); addEventListener('resize', gec); ro.observe(canvas); canvas.parentNode && ro.observe(canvas.parentNode);
  function kare(ts) {
    if (bitti) return; raf = requestAnimationFrame(kare); if (!stat || !tilki || !canvas.isConnected || !canvas.clientWidth) return; const t = (ts - t0) / 1000, dt = clamp(t - sonT, 0, .05); const ham = t - sonT; sonT = t; sahne(t, dt);
    // yavaş cihazda çözünürlüğü kademeli düşür
    if (ham > 0 && ham < .5) { kareS += ham; if (++kareN == 90) { const o = kareS / 90; kareS = kareN = 0; if (o > .036 && kal > .55) { if (++yavas >= 2) { yavas = 0; kal *= .75; W = 0; boyut() } } else yavas = 0 } }
  }
  atlas().then(im => { if (bitti) return; img = im; W = 0; boyut(); raf = requestAnimationFrame(kare) }).catch(e => console.warn(e));
  return {
    show(lv, s, fx, fy, n) { st = { x: fx, y: fy, d: s.d, olu: !!s.olu, gems: new Set(s.gems) }; if (lv !== L) { L = lv; idx = Math.max(0, n || 0); th = TEMA[Math.min(TEMA.length - 1, Math.floor(idx / 5))]; cells = []; cellAt = (i, j) => (L.harita[j] || '')[i] || '#'; gemSt = new Map(); for (let j = 0; j < L.g; j++) for (let i = 0; i < L.w; i++) { const c = cellAt(i, j); if (c != '#') cells.push([i, j, c]); if (c == '*') gemSt.set(i + ',' + j, { p: [i, j], v: st.gems.has(i + ',' + j), ph: (i * 1.7 + j * 2.3) % 6 }) } pat = []; parca = []; sonXY = null; snap = true; kazT = 0; perde = sakin ? 0 : 1; if (img && W) kur() } else if (sonXY && Math.hypot(fx - sonXY[0], fy - sonXY[1]) > 1.6) snap = true; },
    screen(x, y) { const [px, py] = P(x + .5, y + .5), z = cam.z; return [((px - cam.x) * z + W / 2) / S, ((py - a * .9 - cam.y) * z + H / 2) / S] },
    snap() { snap = true }, resize: boyut, theme: () => th.ad, kare: t => { sonT = t - .016; sahne(t, .016) },
    destroy() { bitti = true; cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('resize', gec); clearTimeout(bz); sivi.destroy() }
  };
}
