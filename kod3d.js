/* Kod Atölyesi – özgün izometrik 3B dünya (three.js). Tüm modeller, dokular ve karakter kodla üretilir. */
import * as T from './three-lite.js';
import * as FX from './kodfx.js';

const SLAB_TOP = .4, MAXWIN = 9, EL = 36 * Math.PI / 180, AZ = Math.PI / 4, RING = 10, HZ = 2;

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function cv(n) { const c = document.createElement('canvas'); c.width = c.height = n; return c; }
function tex(c) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; }
function wrap(g, fn) { for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) { g.save(); g.translate(dx, dy); fn(); g.restore() } }
function mkGlow(col) { const c = cv(64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, col); gr.addColorStop(.4, col.replace(/[\d.]+\)$/, '.3)')); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t }

/* ---- Dokular ---- */
function mkHazard(kind, seed) {
  const c = cv(256), g = c.getContext('2d'), r = rng(seed);
  const B = { lava: '#e2480d', water: '#16b3dc', ice: '#2fd0ea', goo: '#19d96e', choc: '#6a3720' }[kind];
  g.fillStyle = B; g.fillRect(0, 0, 256, 256);
  if (kind == 'lava') {
    for (let k = 0; k < 16; k++) { const x = r() * 256, y = r() * 256, rr = 18 + r() * 34, col = r() < .5 ? 'rgba(255,200,40,.55)' : 'rgba(150,20,0,.45)'; wrap(g, () => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rr, rr * .6, r() * 3, 0, 7); g.fill() }) }
    g.lineCap = 'round'; for (let k = 0; k < 9; k++) { const x = r() * 256, y = r() * 256, dx = (r() - .5) * 120, dy = (r() - .5) * 120; wrap(g, () => { g.strokeStyle = 'rgba(255,235,120,.9)'; g.lineWidth = 3 + r() * 3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + dx * .3, y + dy * .9, x + dx, y + dy); g.stroke() }) }
  } else if (kind == 'choc') {
    for (let k = 0; k < 14; k++) { const x = r() * 256, y = r() * 256, rr = 20 + r() * 30; wrap(g, () => { g.fillStyle = r() < .5 ? 'rgba(210,140,70,.5)' : 'rgba(40,15,8,.4)'; g.beginPath(); g.ellipse(x, y, rr, rr * .5, r() * 3, 0, 7); g.fill() }) }
    for (let k = 0; k < 7; k++) { const y = r() * 256; wrap(g, () => { g.strokeStyle = 'rgba(255,220,170,.55)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= 256; x += 32) g.lineTo(x, y + Math.sin(x * .05 + k) * 8); g.stroke() }) }
  } else {
    const hi = { water: 'rgba(255,255,255,.55)', ice: 'rgba(255,255,255,.7)', goo: 'rgba(200,255,140,.6)' }[kind];
    for (let k = 0; k < 12; k++) { const x = r() * 256, y = r() * 256, rr = 24 + r() * 30; wrap(g, () => { g.fillStyle = 'rgba(0,40,90,.18)'; g.beginPath(); g.ellipse(x, y, rr, rr * .5, 0, 0, 7); g.fill() }) }
    for (let k = 0; k < 8; k++) { const y = r() * 256, ph = r() * 6; wrap(g, () => { g.strokeStyle = hi; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); for (let x = 0; x <= 256; x += 16) { const yy = y + Math.sin(x * .06 + ph) * 6; x ? g.lineTo(x, yy) : g.moveTo(x, yy) } g.stroke() }) }
    if (kind == 'goo') for (let k = 0; k < 14; k++) { const x = r() * 256, y = r() * 256, rr = 3 + r() * 9; wrap(g, () => { g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, rr, 0, 7); g.stroke() }) }
    if (kind == 'ice') for (let k = 0; k < 20; k++) { const x = r() * 256, y = r() * 256; wrap(g, () => { g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(x, y, 3, 3) }) }
  }
  return tex(c);
}
function mkLand(kind, seed) {
  const c = cv(256), g = c.getContext('2d'), r = rng(seed);
  const B = { ash: '#4b2022', sand: '#efcf7a', snow: '#2c5566', mush: '#6a2a86', candy: '#ff9fc8' }[kind];
  g.fillStyle = B; g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 70; k++) { const x = r() * 256, y = r() * 256, s = 8 + r() * 26; wrap(g, () => { g.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '255,255,255'},${.05 + r() * .1})`; g.beginPath(); g.ellipse(x, y, s, s * .6, r() * 3, 0, 7); g.fill() }) }
  if (kind == 'sand') for (let k = 0; k < 8; k++) { const y = r() * 256; wrap(g, () => { g.strokeStyle = 'rgba(160,110,40,.3)'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= 256; x += 16) { const yy = y + Math.sin(x * .05 + k) * 4; x ? g.lineTo(x, yy) : g.moveTo(x, yy) } g.stroke() }) }
  if (kind == 'ash') for (let k = 0; k < 6; k++) { const x = r() * 256, y = r() * 256; wrap(g, () => { g.strokeStyle = 'rgba(255,110,30,.65)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 50, y + (r() - .5) * 50); g.stroke() }) }
  if (kind == 'snow') for (let k = 0; k < 40; k++) { const x = r() * 256, y = r() * 256; wrap(g, () => { g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(x, y, 5 + r() * 9, 3 + r() * 4, 0, 0, 7); g.fill() }) }
  if (kind == 'mush') for (let k = 0; k < 40; k++) { const x = r() * 256, y = r() * 256; wrap(g, () => { g.fillStyle = ['#ff7ad0', '#7affd8', '#ffd24a'][k % 3]; g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill() }) }
  if (kind == 'candy') for (let k = 0; k < 40; k++) { const x = r() * 256, y = r() * 256, a = r() * 3; wrap(g, () => { g.strokeStyle = ['#fff', '#6fd3ff', '#ffe14a', '#8a5bff'][k % 4]; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 10, y + Math.sin(a) * 10); g.stroke() }) }
  return tex(c);
}
function mkSlab(seed) {
  const c = cv(256), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = '#6b7088'; g.fillRect(0, 0, 256, 256);
  const gr = g.createLinearGradient(0, 0, 256, 256); gr.addColorStop(0, '#b4bad0'); gr.addColorStop(1, '#7a8098'); g.fillStyle = gr; g.beginPath(); g.roundRect(8, 8, 240, 240, 22); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 6; g.beginPath(); g.moveTo(16, 230); g.lineTo(16, 16); g.lineTo(230, 16); g.stroke();
  g.strokeStyle = 'rgba(30,30,60,.45)'; g.beginPath(); g.moveTo(240, 24); g.lineTo(240, 240); g.lineTo(24, 240); g.stroke();
  for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(${r() < .5 ? '0,0,20' : '255,255,255'},${r() * .08})`; g.fillRect(20 + r() * 210, 20 + r() * 210, 2 + r() * 10, 2 + r() * 6) }
  g.strokeStyle = 'rgba(40,40,70,.5)'; g.lineWidth = 2; for (let k = 0; k < 2; k++) { g.beginPath(); let x = 40 + r() * 170, y = 40 + r() * 170; g.moveTo(x, y); for (let s = 0; s < 4; s++) { x += (r() - .5) * 50; y += (r() - .5) * 50; g.lineTo(x, y) } g.stroke() }
  return tex(c);
}

/* ---- Bölgeler ---- */
const THEMES = [
  { ad: 'Lav Vadisi', bg: 0x3a1010, haz: 'lava', land: 'ash', side: 0x3a1612, hazSide: 0x7a1d08, sky: 0xffd2a8, gnd: 0x7a2a1a, hi: 1.25, sun: 0xffe0b0, si: 2.4, part: 'ember', hemi: 1, emis: .55, gem: 0x39e6ff },
  { ad: 'Çöl Vahası', bg: 0x2a6f8a, haz: 'water', land: 'sand', side: 0xb98a3a, hazSide: 0x0d7a9a, sky: 0xfff0cc, gnd: 0xc9a060, hi: 1.55, sun: 0xfff1c8, si: 2.8, part: 'spark', hemi: 1, emis: 0, gem: 0xff4fa0 },
  { ad: 'Buz Adası', bg: 0x123a52, haz: 'ice', land: 'snow', side: 0x183848, hazSide: 0x1b8ca8, sky: 0xd6f0ff, gnd: 0x3a6a80, hi: 1.5, sun: 0xeaf6ff, si: 2.3, part: 'snow', hemi: 1, emis: 0, gem: 0xb6ff3a },
  { ad: 'Mantar Ormanı', bg: 0x25104a, haz: 'goo', land: 'mush', side: 0x3a1858, hazSide: 0x0a7a40, sky: 0xe6d0ff, gnd: 0x502a78, hi: 1.4, sun: 0xffe6ff, si: 2.2, part: 'spore', hemi: 1, emis: .35, gem: 0xffd23a },
  { ad: 'Şeker Vadisi', bg: 0x6a2a52, haz: 'choc', land: 'candy', side: 0xd0608e, hazSide: 0x3d1d10, sky: 0xffe6f4, gnd: 0xd070a0, hi: 1.6, sun: 0xfff0f6, si: 2.6, part: 'sprinkle', hemi: 1, emis: .15, gem: 0x3ad8ff }
];

export function create(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  const small = Math.min(innerWidth, innerHeight) < 700;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.75 : 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
  const camera = new T.OrthographicCamera(-5, 5, 5, -5, .1, 200), rcam = new T.OrthographicCamera(-5, 5, 5, -5, .1, 200);
  let hemiL = null, post = null, reflRT = null, fire = null, envs = {}, clouds = [], shafts = [], vapors = [], flash = 0, nextFlash = 5, fN = 0, hm = null, baseM = null, lastPuff = 0, treeMats = [];
  try { post = new FX.Post(renderer); reflRT = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, format: T.RGBAFormat, depthBuffer: true }) } catch (e) { post = null; reflRT = null }
  const U = { uTime: { value: 0 }, tRefl: { value: reflRT ? reflRT.texture : null }, uRes: { value: new T.Vector2(2, 2) }, uRefl: { value: .5 }, uChop: { value: 1 }, uFoam: { value: 1 }, uOn: { value: 0 } };
  const WIND = { value: 0 };
  const slabT = mkSlab(9), gGem = mkGlow('rgba(120,220,255,.95)'), gGoal = mkGlow('rgba(60,255,160,.85)'), gFire = mkGlow('rgba(255,170,60,.95)');
  const slabTop = new T.MeshStandardMaterial({ map: slabT, roughness: .75, emissive: 0x4a423a, emissiveIntensity: .3, color: 0xfff0e2 }), slabSide = new T.MeshStandardMaterial({ color: 0x6a5242, roughness: .95 });
  slabTop._sh = slabSide._sh = true;

  let theme = THEMES[0], scene = null, L = null, W = 0, H = 0, ox = 0, oz = 0, aspect = 1, camS = 5;
  let hero, heroBody, heroMats = [], heroLight, gems = new Map(), anim = [], decos = [], parts = null, hazTex = null, landTex = null, lavaMat = null, goalLight, banner, bannerBase, runeMat, trapMats = [];
  let bursts = [], st = { x: 0, y: 0, d: 1, olu: false, gems: new Set() }, ang = 0, dead = 0, lastMove = -9, lastPos = null, tgt = new T.Vector3(), t0 = performance.now(), raf = 0, disposed = false, snap = true;
  const gw = (i, j) => [i + .5 + ox, j + .5 + oz];
  const dir = new T.Vector3(Math.sin(AZ) * Math.cos(EL), Math.sin(EL), Math.cos(AZ) * Math.cos(EL));

  function dispose(s) { s && s.traverse(o => { if (o.geometry) o.geometry.dispose(); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => { if (!x._sh) x.dispose() }) }) }

  function fit() {
    camera.position.copy(dir).multiplyScalar(40); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    const sw = Math.min(W, MAXWIN) + 1.4, sh = Math.min(H, MAXWIN) + 1.4; let mx = 0, my = 0;
    for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [-.3, 1.65]) { const v = new T.Vector3(x * sw / 2, y, z * sh / 2).applyMatrix4(camera.matrixWorldInverse); mx = Math.max(mx, Math.abs(v.x)); my = Math.max(my, Math.abs(v.y)) }
    camS = Math.max(my, mx / aspect) * (aspect > 1.4 ? .86 : 1.04);
    camera.left = -camS * aspect; camera.right = camS * aspect; camera.top = camS; camera.bottom = -camS; camera.updateProjectionMatrix();
  }

  const M = (c, o) => { const phys = o && (o.clearcoat || o.metalness > .5), x = new (phys ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)(Object.assign({ color: c, roughness: .8, flatShading: true, emissive: c, emissiveIntensity: phys && o.metalness > .5 ? 0 : .12 }, o || {})); return x };
  const P = (g, geo, mat, x, y, z, sx, sy, sz, cast) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); if (sx) m.scale.set(sx, sy ?? sx, sz ?? sx); m.castShadow = cast !== false; g.add(m); return m };
  const outline = (m, k = 1.08) => { const o = new T.Mesh(m.geometry, new T.MeshBasicMaterial({ color: 0x140a10, side: T.BackSide })); o.scale.setScalar(k); o.castShadow = false; m.add(o); return m };

  /* ---------- Kodi: özgün tilki kâşif ---------- */
  function buildHero() {
    hero = new T.Group(); heroBody = new T.Group(); hero.add(heroBody); heroMats = [];
    const H_ = (c, o) => { const x = M(c, o); x._c = new T.Color(c); heroMats.push(x); return x };
    const fur = H_(0xff8a2b), cream = H_(0xfff0d6), vest = H_(0x2fbf72, { clearcoat: 1, clearcoatRoughness: .22, roughness: .45 }), scarf = H_(0xe2314d, { clearcoat: .8, clearcoatRoughness: .3, roughness: .5 }), dark = H_(0x1a1020, { emissiveIntensity: 0 }), brown = H_(0x7a4a2a), pink = H_(0xff9fb0), lens = H_(0x6fe8ff, { emissive: 0x2ab8d8, emissiveIntensity: .9, clearcoat: 1, roughness: .1 });
    const legs = [], arms = [];
    [-1, 1].forEach(s => { const lg = new T.Group(); lg.position.set(0, .2, s * .11); heroBody.add(lg); P(lg, new T.CylinderGeometry(.065, .07, .16, 8), fur, 0, -.07, 0); outline(P(lg, new T.SphereGeometry(.09, 10, 8), brown, .03, -.15, 0, 1.3, .7, 1), 1.12); legs.push(lg) });
    const torso = outline(P(heroBody, new T.SphereGeometry(.24, 14, 12), vest, 0, .38, 0, .95, 1.1, .95), 1.07);
    P(heroBody, new T.CylinderGeometry(.21, .21, .05, 14), brown, 0, .3, 0, 1, 1, 1);
    const sc = P(heroBody, new T.TorusGeometry(.17, .055, 8, 16), scarf, 0, .58, 0, 1, 1, 1); sc.rotation.x = Math.PI / 2; outline(sc, 1.12);
    P(heroBody, new T.BoxGeometry(.06, .2, .09), scarf, -.2, .45, 0);
    const bp = outline(P(heroBody, new T.BoxGeometry(.15, .24, .26), brown, -.24, .4, 0), 1.08); P(heroBody, new T.CylinderGeometry(.06, .06, .3, 8), H_(0xd9b36a, { metalness: 1, roughness: .3 }), -.27, .56, 0, 1, 1, 1).rotation.x = Math.PI / 2;
    [-1, 1].forEach(s => { const a = new T.Group(); a.position.set(0, .5, s * .25); heroBody.add(a); outline(P(a, new T.CapsuleGeometry(.055, .12, 4, 8), fur, 0, -.1, 0), 1.12); P(a, new T.SphereGeometry(.07, 8, 8), cream, 0, -.21, 0); arms.push(a) });
    const head = new T.Group(); head.position.set(0, .86, 0); heroBody.add(head);
    outline(P(head, new T.SphereGeometry(.3, 18, 14), fur, 0, 0, 0, 1.02, .94, 1.12), 1.06);
    P(head, new T.SphereGeometry(.17, 12, 10), cream, .2, -.07, 0, 1.05, .72, 1.18);
    P(head, new T.SphereGeometry(.04, 8, 8), dark, .36, -.02, 0, 1.2, 1, 1.3);
    [-1, 1].forEach(s => {
      P(head, new T.SphereGeometry(.052, 8, 8), dark, .27, .04, s * .12, 1, 1.25, 1); P(head, new T.SphereGeometry(.016, 6, 6), cream, .31, .075, s * .12 - s * .008, 1, 1, 1);
      const ear = new T.Group(); ear.position.set(-.04, .24, s * .17); ear.rotation.x = s * .3; head.add(ear); outline(P(ear, new T.ConeGeometry(.12, .3, 6), fur, 0, .1, 0), 1.1); P(ear, new T.ConeGeometry(.07, .2, 6), pink, .03, .07, 0); ear.userData.s = s;
      const lz = P(head, new T.CylinderGeometry(.075, .075, .05, 12), lens, .09, .27, s * .1); lz.rotation.z = Math.PI / 2 - .35;
      const rim = P(head, new T.TorusGeometry(.078, .018, 6, 12), H_(0xd9a63a, { metalness: 1, roughness: .22 }), .1, .275, s * .1); rim.rotation.y = Math.PI / 2; rim.rotation.x = .35;
      P(head, new T.SphereGeometry(.035, 6, 6), pink, .24, -.03, s * .22, 1, .6, .4);
    });
    heroBody.userData.head = head;
    const tail = new T.Group(); tail.position.set(-.26, .26, 0); heroBody.add(tail); heroBody.userData.tail = tail;
    [[.0, .0, .11], [-.1, .06, .1], [-.2, .15, .09], [-.28, .27, .09]].forEach((p, i) => outline(P(tail, new T.SphereGeometry(p[2] + .02, 10, 8), i == 3 ? cream : fur, p[0], p[1], 0), 1.1));
    heroBody.userData.legs = legs; heroBody.userData.arms = arms;
    const sh = new T.Mesh(new T.CircleGeometry(.3, 20), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .45, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = .01; hero.add(sh);
    const stars = new T.Group(); stars.position.y = 1.4; stars.visible = false; for (let k = 0; k < 3; k++) { const s = new T.Mesh(new T.OctahedronGeometry(.07), new T.MeshBasicMaterial({ color: 0xffe14a })); s.position.set(Math.cos(k * 2.1) * .28, 0, Math.sin(k * 2.1) * .28); stars.add(s) } hero.add(stars); heroBody.userData.stars = stars;
    const halo = new T.Mesh(new T.TorusGeometry(.46, .04, 8, 40), new T.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: .8, depthWrite: false, blending: T.AdditiveBlending })); halo.rotation.x = Math.PI / 2; halo.position.y = .03; hero.add(halo); heroBody.userData.halo = halo; hero.scale.setScalar(1.18);
    heroLight = new T.PointLight(0xffe0b0, 3, 4, 2); heroLight.position.set(0, 1.2, 0); hero.add(heroLight);
  }

  /* ---------- Dekor modelleri ---------- */
  const B = {
    volcano(g, r) { P(g, new T.ConeGeometry(.85, 1.2, 8), M(0x6a2e26), 0, .6, 0); P(g, new T.CylinderGeometry(.3, .38, .12, 8), M(0xffa21c, { emissive: 0xff7a10, emissiveIntensity: 1.2 }), 0, 1.16, 0); const s = new T.Sprite(new T.SpriteMaterial({ map: gFire, blending: T.AdditiveBlending, transparent: true, depthWrite: false })); s.scale.set(.55, .55, 1); s.position.y = 1.25; g.add(s); g.userData.fire = [0, 1.2, 0, 1.5]; for (let k = 0; k < 3; k++) { const a = k * 2.1 + r(); P(g, new T.BoxGeometry(.08, .7, .08), M(0xff8a1c, { emissive: 0xff6a00, emissiveIntensity: 1 }), Math.cos(a) * .35, .75, Math.sin(a) * .35).rotation.set(Math.sin(a) * .5, 0, -Math.cos(a) * .5) } },
    twisted(g, r, c1 = 0xe0306a, c2 = 0xff6fa0) { const t = M(0x2a1a2e); P(g, new T.CylinderGeometry(.1, .16, .5, 6), t, 0, .25, 0); const u = P(g, new T.CylinderGeometry(.07, .1, .5, 6), t, .1, .68, 0); u.rotation.z = -.35; const v = P(g, new T.CylinderGeometry(.05, .07, .4, 6), t, .22, 1.05, .05); v.rotation.z = .3; [[.3, 1.3, 0, .34, c1], [.1, 1.2, .2, .26, c2], [.45, 1.15, -.15, .24, c2], [.25, 1.5, .1, .22, c1]].forEach(p => P(g, new T.IcosahedronGeometry(p[3], 0), M(p[4], { emissiveIntensity: .3 }), p[0], p[1], p[2])) },
    rocks(g, r, c = 0x6e5a5a) { for (let k = 0; k < 3; k++) P(g, new T.DodecahedronGeometry(.28 - k * .05, 0), M(c), (r() - .5) * .3, .2 + k * .28, (r() - .5) * .3).rotation.y = r() * 3 },
    brazier(g) { const m = M(0x39343f, { metalness: .6 }); for (let k = 0; k < 3; k++) { const a = k * 2.09; P(g, new T.CylinderGeometry(.03, .04, .5, 5), m, Math.cos(a) * .12, .25, Math.sin(a) * .12) } P(g, new T.CylinderGeometry(.2, .12, .15, 8), m, 0, .55, 0); const f = P(g, new T.ConeGeometry(.12, .35, 6), new T.MeshBasicMaterial({ color: 0xffb040 }), 0, .78, 0, 1, 1, 1, false); const s = new T.Sprite(new T.SpriteMaterial({ map: gFire, blending: T.AdditiveBlending, transparent: true, depthWrite: false })); s.scale.set(.4, .4, 1); s.position.y = .8; g.add(s); g.userData.fire = [0, .7, 0, .7]; anim.push({ f, k: 'flame' }) },
    palm(g, r) { const tr = M(0x9a6a3a); let x = 0, y = 0; for (let k = 0; k < 5; k++) { const s = P(g, new T.CylinderGeometry(.075 - k * .006, .09 - k * .006, .28, 6), tr, x, y + .14, 0); s.rotation.z = -.08 * k; x += Math.sin(.08 * k) * .26 * .5; y += .26 } const top = new T.Group(); top.position.set(x, y + .1, 0); g.add(top); for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283, l = P(top, new T.ConeGeometry(.12, .8, 4), M(0x2fc25a), Math.cos(a) * .35, -.05, Math.sin(a) * .35, 1, 1, .35); l.rotation.set(0, -a, Math.PI / 2 + .5) } P(top, new T.SphereGeometry(.07, 6, 6), M(0x6a3d1a), .05, -.08, .05); P(top, new T.SphereGeometry(.07, 6, 6), M(0x6a3d1a), -.05, -.1, -.03); anim.push({ f: top, k: 'sway' }) },
    cactus(g) { const c = M(0x35b04a); P(g, new T.CapsuleGeometry(.13, .7, 4, 8), c, 0, .5, 0); [[-1, .5], [1, .65]].forEach(([s, y]) => { P(g, new T.CapsuleGeometry(.07, .22, 4, 6), c, s * .22, y, 0).rotation.z = 0; P(g, new T.CapsuleGeometry(.07, .2, 4, 6), c, s * .3, y + .18, 0) }); P(g, new T.SphereGeometry(.05, 6, 6), M(0xff5a8a), 0, .97, 0) },
    totem(g) { const c = M(0x8a5a38), d = M(0x2a160c); for (let k = 0; k < 3; k++) { P(g, new T.BoxGeometry(.55 - k * .06, .38, .55 - k * .06), k % 2 ? M(0x9a6a44) : c, 0, .19 + k * .38, 0); P(g, new T.BoxGeometry(.1, .08, .02), d, -.1, .22 + k * .38, .29 - k * .03); P(g, new T.BoxGeometry(.1, .08, .02), d, .1, .22 + k * .38, .29 - k * .03); P(g, new T.BoxGeometry(.2, .05, .02), d, 0, .1 + k * .38, .29 - k * .03) } },
    succ(g, r) { const c = M(0xd8284a); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; P(g, new T.ConeGeometry(.06, .45, 4), c, Math.cos(a) * .14, .2, Math.sin(a) * .14, 1, 1, .5).rotation.set(Math.sin(a) * .9, 0, -Math.cos(a) * .9) } P(g, new T.ConeGeometry(.05, .35, 4), M(0xff6a8a), 0, .28, 0) },
    icetree(g) { P(g, new T.CylinderGeometry(.07, .1, .35, 6), M(0x3a2a2a), 0, .17, 0); [[.34, .45, 0x1c4252], [.28, .8, 0x23566a], [.2, 1.1, 0x2c6a82]].forEach(p => { P(g, new T.IcosahedronGeometry(p[0], 0), M(p[2]), 0, p[1], 0); P(g, new T.SphereGeometry(p[0] * .8, 8, 6, 0, 6.283, 0, 1), M(0xf2fbff), 0, p[1] + p[0] * .35, 0) }) },
    icecrystal(g, r) { for (let k = 0; k < 3; k++) { const c = P(g, new T.OctahedronGeometry(.2 + r() * .12, 0), M(0x4fe0ff, { emissive: 0x2ab8e0, emissiveIntensity: .8, roughness: .2 }), (r() - .5) * .45, .35, (r() - .5) * .45, 1, 2.1, 1); c.rotation.set(0, r() * 3, (r() - .5) * .4); anim.push({ f: c, k: 'pulse' }) } },
    igloo(g) { P(g, new T.SphereGeometry(.55, 14, 10, 0, 6.283, 0, 1.5708), M(0xf0f8ff), 0, 0, 0); const e = P(g, new T.BoxGeometry(.3, .3, .35), M(0xdde9f5), .5, .15, 0); P(g, new T.BoxGeometry(.1, .2, .22), M(0x1a2a3a), .64, .1, 0); P(g, new T.TorusGeometry(.5, .02, 4, 20, 3.14), M(0x9ab8d0), 0, .25, 0) },
    mush(g, r) { const cols = [0xff4f8a, 0x8a5bff, 0x2ad0ff, 0xffa02a], c = cols[Math.floor(r() * 4)], h = .35 + r() * .5; P(g, new T.CylinderGeometry(.09, .13, h, 8), M(0xfff0e0), 0, h / 2, 0); const cap = P(g, new T.SphereGeometry(.38 + r() * .2, 12, 8, 0, 6.283, 0, 1.6), M(c, { emissiveIntensity: .3 }), 0, h, 0, 1, .8, 1); for (let k = 0; k < 5; k++) { const a = r() * 6.28, rr = .15 + r() * .2; P(cap, new T.SphereGeometry(.05, 6, 6), M(0xffffff, { emissive: 0xffffff, emissiveIntensity: .5 }), Math.cos(a) * rr * 1.1, .28 - rr * .2, Math.sin(a) * rr * 1.1, 1, .5, 1) } },
    glow(g, r) { const col = [0x5af0ff, 0xff5af0, 0x6aff7a][Math.floor(r() * 3)]; for (let k = 0; k < 3; k++) { const c = P(g, new T.OctahedronGeometry(.18 + r() * .1, 0), M(col, { emissive: col, emissiveIntensity: 1, roughness: .2 }), (r() - .5) * .4, .3, (r() - .5) * .4, 1, 2.2, 1); anim.push({ f: c, k: 'pulse' }) } },
    lolli(g, r) { P(g, new T.CylinderGeometry(.03, .03, .8, 6), M(0xfff0f0), 0, .4, 0); const d = P(g, new T.CylinderGeometry(.3, .3, .07, 20), M([0xff4f8a, 0x4fb8ff, 0xffd02a, 0x8a5bff][Math.floor(r() * 4)], { emissiveIntensity: .3 }), 0, .95, 0); d.rotation.x = Math.PI / 2; P(d, new T.TorusGeometry(.16, .035, 6, 16), M(0xffffff), 0, .04, 0).rotation.x = Math.PI / 2 },
    cane(g) { const w = M(0xffffff), r_ = M(0xe2314d); for (let k = 0; k < 4; k++) P(g, new T.CylinderGeometry(.07, .07, .2, 8), k % 2 ? w : r_, 0, .1 + k * .2, 0); const t = P(g, new T.TorusGeometry(.17, .07, 6, 12, 3.14), r_, .17, .8, 0); },
    cupcake(g, r) { P(g, new T.CylinderGeometry(.26, .19, .26, 10), M(0xe8b878), 0, .13, 0); P(g, new T.ConeGeometry(.28, .4, 10), M([0xff8ab8, 0xb88aff, 0x8affc8][Math.floor(r() * 3)]), 0, .45, 0); P(g, new T.SphereGeometry(.07, 8, 6), M(0xe2314d), 0, .7, 0) },
    gum(g, r) { P(g, new T.SphereGeometry(.28, 10, 8, 0, 6.283, 0, 1.6), M([0xff4f8a, 0x4fb8ff, 0xffd02a, 0x4fffa0][Math.floor(r() * 4)], { emissiveIntensity: .3 }), 0, 0, 0, 1, 1.1, 1) }
  };
  const DECO = {
    lava: [['volcano', 2], ['twisted', 5], ['rocks', 3], ['brazier', 1]],
    water: [['palm', 4], ['cactus', 3], ['totem', 2], ['succ', 3], ['rocks', 2]],
    ice: [['icetree', 6], ['icecrystal', 3], ['igloo', 1], ['rocks', 1]],
    goo: [['mush', 7], ['glow', 3], ['twisted', 2]],
    choc: [['lolli', 4], ['cane', 2], ['cupcake', 3], ['gum', 4]]
  };

  function setLevel(lv, idx) {
    if (scene) { dispose(scene); scene.clear() }
    scene = new T.Scene(); L = lv; W = L.w; H = L.g; ox = -W / 2; oz = -H / 2; anim = []; decos = []; gems = new Map(); trapMats = []; bursts = []; banner = null; runeMat = null; clouds = []; shafts = []; vapors = []; treeMats = []; fire = new FX.Fire(scene, 700); flash = 0;
    const th = THEMES[Math.min(4, Math.floor((idx || 0) / 5))]; theme = th; const r = rng(77 + (idx || 0) * 13 + W);
    renderer.setClearColor(th.bg, 1);
    hazTex && hazTex.dispose(); landTex && landTex.dispose(); hazTex = mkHazard(th.haz, 3 + (idx || 0)); landTex = mkLand(th.land, 5 + (idx || 0));
    const lava = th.haz == 'lava';
    const hazMat = new T.MeshStandardMaterial({ map: hazTex, roughness: th.haz == 'water' || th.haz == 'ice' ? .25 : th.haz == 'choc' ? .35 : .7, metalness: th.haz == 'water' ? .1 : 0, emissive: lava ? 0xffffff : th.haz == 'goo' ? 0x66ff99 : 0x000000, emissiveMap: lava || th.haz == 'goo' ? hazTex : null, emissiveIntensity: lava ? .26 : th.haz == 'goo' ? .35 : 0 });
    const hazSide = new T.MeshStandardMaterial({ color: th.hazSide, roughness: .8 }), landTop = new T.MeshStandardMaterial({ map: landTex, roughness: .9 }), landSide = new T.MeshStandardMaterial({ color: th.side, roughness: .95 });
    lavaMat = hazMat;
    if (!lava && post && reflRT) { FX.patchWater(hazMat, U); U.uChop.value = { water: 1, ice: .3, goo: .55, choc: .3 }[th.haz]; U.uFoam.value = th.haz == 'water' ? 1 : 0; U.uRefl.value = { water: .6, ice: .65, goo: .32, choc: .5 }[th.haz]; U.uOn.value = 1 } else U.uOn.value = 0;
    const cell = (i, j) => (L.harita[j] || '')[i] || '#', inb = (i, j) => i >= 0 && j >= 0 && i < W && j < H, isP = (i, j) => inb(i, j) && cell(i, j) != '#';
    const slabs = [], haz = [], land = [];
    for (let j = -RING; j < H + RING; j++) for (let i = -RING; i < W + RING; i++) {
      const dx = Math.max(-i, i - (W - 1), 0), dz = Math.max(-j, j - (H - 1), 0), d = Math.max(dx, dz);
      if (isP(i, j)) slabs.push([i, j]); else if (d <= HZ) haz.push([i, j]); else land.push([i, j, d]);
    }
    const base = baseM = new T.Mesh(new T.PlaneGeometry(120, 120), new T.MeshStandardMaterial({ color: lava ? 0x6a1204 : 0x10101a, roughness: 1, emissive: lava ? 0xff3a08 : 0x000000, emissiveIntensity: lava ? .5 : 0 })); base.rotation.x = -Math.PI / 2; base.position.y = -.4; scene.add(base);
    const o = new T.Object3D(), col = new T.Color();
    hm = new T.Mesh(new T.PlaneGeometry(W + 2 * RING, H + 2 * RING), hazMat); hm.rotation.x = -Math.PI / 2; hazTex.repeat.set((W + 2 * RING) / 4, (H + 2 * RING) / 4);
    const lm = new T.InstancedMesh(new T.BoxGeometry(1, .9, 1), [landSide, landSide, landTop, landSide, landSide, landSide], land.length);
    land.forEach(([i, j, d], k) => { const [x, z] = gw(i, j), h = .42 + (d > 4 ? Math.floor(r() * 3) * .1 : 0); land[k][3] = h; o.position.set(x, h - .45, z); o.scale.set(1, 1, 1); o.updateMatrix(); lm.setMatrixAt(k, o.matrix); const v = .88 + r() * .2; col.setRGB(v, v, v); lm.setColorAt(k, col) });
    const sm = new T.InstancedMesh(new T.BoxGeometry(.96, .56, .96), [slabSide, slabSide, slabTop, slabSide, slabSide, slabSide], slabs.length);
    slabs.forEach(([i, j], k) => { const [x, z] = gw(i, j); o.position.set(x, SLAB_TOP - .28, z); o.scale.set(1, 1, 1); o.updateMatrix(); sm.setMatrixAt(k, o.matrix); const v = .9 + r() * .15; col.setRGB(v, v, v * 1.02); sm.setColorAt(k, col) });
    const fm = new T.MeshStandardMaterial({ color: 0x1c0f08, roughness: 1 }), so = new T.InstancedMesh(new T.BoxGeometry(1.05, .09, 1.05), fm, slabs.length), sb = new T.InstancedMesh(new T.BoxGeometry(1.05, .14, 1.05), fm, slabs.length); slabs.forEach(([i, j], k) => { const [x, z] = gw(i, j); o.scale.set(1, 1, 1); o.position.set(x, SLAB_TOP - .05, z); o.updateMatrix(); so.setMatrixAt(k, o.matrix); o.position.set(x, .02, z); o.updateMatrix(); sb.setMatrixAt(k, o.matrix) }); so.receiveShadow = sb.receiveShadow = true; scene.add(so, sb);
    hm.receiveShadow = true; lm.receiveShadow = true; lm.castShadow = true; sm.receiveShadow = true; sm.castShadow = true; scene.add(hm, lm, sm);
    // ışık
    hemiL = new T.HemisphereLight(th.sky, th.gnd, th.hi * .62); scene.add(hemiL);
    const sun = new T.DirectionalLight(th.sun, th.si); sun.position.set(-7, 11, 6); sun.castShadow = true;
    const ext = Math.min(18, Math.max(W, H) * .75 + 5); Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 50 });
    sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .03; scene.add(sun, sun.target);
    const fill = new T.DirectionalLight(th.sky, .6); fill.position.set(8, 5, 9); scene.add(fill);
    if (lava) for (let k = 0; k < 3; k++) { const pl = new T.PointLight(0xff5a14, 8, 10, 2); pl.position.set((r() - .5) * W, .6, (r() - .5) * H); scene.add(pl) }
    // özel hücreler
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const c = cell(i, j), [x, z] = gw(i, j), y0 = SLAB_TOP;
      if (c == 'S') { runeMat = new T.MeshBasicMaterial({ color: 0x5ee8ff, transparent: true, opacity: .85, blending: T.AdditiveBlending, depthWrite: false }); [.34, .2].forEach(rr => { const ring = new T.Mesh(new T.TorusGeometry(rr, .02, 6, 40), runeMat); ring.rotation.x = Math.PI / 2; ring.position.set(x, y0 + .01, z); scene.add(ring) }) }
      if (c == 'F') {
        const pl = P(scene, new T.CylinderGeometry(.4, .44, .12, 24), M(0xe8d9a8, { roughness: .5 }), x, y0 + .06, z); const gl = new T.Mesh(new T.TorusGeometry(.38, .055, 8, 40), new T.MeshBasicMaterial({ color: 0x34ffa0, blending: T.AdditiveBlending, transparent: true, opacity: .9, depthWrite: false })); gl.rotation.x = Math.PI / 2; gl.position.set(x, y0 + .13, z); scene.add(gl); anim.push({ f: gl, k: 'spin' });
        P(scene, new T.CylinderGeometry(.03, .03, 1.2, 8), M(0xf4f6ff, { metalness: .6 }), x - .1, y0 + .6, z); P(scene, new T.SphereGeometry(.06, 8, 8), M(0xffd24a, { metalness: .8 }), x - .1, y0 + 1.22, z);
        const bg = new T.PlaneGeometry(.6, .36, 10, 4); bannerBase = bg.attributes.position.array.slice(); banner = new T.Mesh(bg, new T.MeshStandardMaterial({ color: 0x1fd18b, emissive: 0x0b8a5a, emissiveIntensity: .8, side: T.DoubleSide, roughness: .6 })); banner.position.set(x - .1 + .3, y0 + .98, z); banner.castShadow = true; scene.add(banner);
        goalLight = new T.PointLight(0x34ffa0, 2.5, 4, 2); goalLight.position.set(x, y0 + .9, z); scene.add(goalLight); const gs = new T.Sprite(new T.SpriteMaterial({ map: gGoal, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); gs.scale.set(1.3, 1.3, 1); gs.position.set(x, y0 + .35, z); scene.add(gs);
        const vp = FX.vaporCone(0xe6fff2, 2.2, .24, .62); vp.position.set(x, y0 + .12, z); 
      }
      if (c == '^') {
        const sm_ = M(0xff5a68, { metalness: .6, roughness: .3, emissive: 0xff1236, emissiveIntensity: .8 }); trapMats.push(sm_);
        P(scene, new T.BoxGeometry(.8, .06, .8), M(0x2c2f3a, { metalness: .8, roughness: .4 }), x, y0 + .03, z); const td = new T.Mesh(new T.CircleGeometry(.5, 28), new T.MeshBasicMaterial({ color: 0xff2a3a, transparent: true, opacity: .4, depthWrite: false, blending: T.AdditiveBlending })); td.rotation.x = -Math.PI / 2; td.position.set(x, y0 + .012, z); scene.add(td); anim.push({ f: td, k: 'tpulse' });
        for (let a = 0; a < 3; a++)for (let b = 0; b < 3; b++) P(scene, new T.ConeGeometry(.095, .42, 8), sm_, x - .23 + a * .23, y0 + .27, z - .23 + b * .23)
      }
      if (c == '*') {
        const g = new T.Group(); g.position.set(x, y0 + .5, z);
        const m = new T.Mesh(new T.OctahedronGeometry(.24, 0), new T.MeshPhysicalMaterial({ color: th.gem, emissive: th.gem, emissiveIntensity: .9, metalness: .1, roughness: .1, clearcoat: 1 })); m.scale.set(.85, 1.4, .85); m.castShadow = true; g.add(m);
        const s = new T.Sprite(new T.SpriteMaterial({ map: gGem, color: th.gem, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.set(1.1, 1.1, 1); g.add(s);
        const ring = new T.Mesh(new T.TorusGeometry(.3, .015, 6, 28), new T.MeshBasicMaterial({ color: th.gem, transparent: true, opacity: .5, blending: T.AdditiveBlending, depthWrite: false })); ring.rotation.x = Math.PI / 2; ring.position.y = -.4; g.add(ring);
        scene.add(g); gems.set(i + ',' + j, { g, m, s, ph: r() * 6, vis: 1, on: true })
      }
    }
    // köy + orman (önce köy: dekor bu hücreleri atlar)
    const occ = buildCabins(th, land, r);
    // dekor (arazi halkası)
    const pool = []; DECO[th.haz].forEach(([n, w]) => { for (let k = 0; k < w; k++) pool.push(n) });
    land.forEach(([i, j, d, hT]) => {
      if (occ.has(i + ',' + j)) return; const prob = d <= 4 ? .1 : .07; if (r() > prob) return; const [x, z] = gw(i, j), name = pool[Math.floor(r() * pool.length)], g = new T.Group(); B[name](g, r);
      g.position.set(x + (r() - .5) * .3, hT, z + (r() - .5) * .3); g.scale.setScalar(.9 + r() * .5); g.rotation.y = r() * 6.28; scene.add(g); addFire(g); decos.push({ m: g, k: /palm|twisted|icetree/.test(name) ? 'sway' : 'none', ph: r() * 6 })
    });
    // tehlike bölgesindeki küçük süsler
    haz.forEach(([i, j]) => { if (inb(i, j) && r() < .03) { const [x, z] = gw(i, j), g = new T.Group(); if (lava) { B.volcano(g, r); g.scale.setScalar(.45) } else if (th.haz == 'goo') { P(g, new T.SphereGeometry(.18, 8, 8), M(0xc8ffd8, { transparent: true, opacity: .6 }), 0, .15, 0) } else if (th.haz == 'choc') { P(g, new T.CylinderGeometry(.2, .2, .22, 10), M(0xfff0f6), 0, .11, 0) } else { P(g, new T.CylinderGeometry(.26, .28, .05, 12), M(th.haz == 'ice' ? 0xeaf8ff : 0x39b84a), 0, .03, 0); if (th.haz == 'water') P(g, new T.SphereGeometry(.07, 6, 6), M(0xff7ac0), .06, .1, 0) } g.position.set(x, 0, z); scene.add(g); addFire(g) } });
    buildFX(th, land, r, occ);
    buildParts(th);
    if (hero) dispose(hero); buildHero(); scene.add(hero);
    aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight) || 1.3;
    const sw = Math.min(W, MAXWIN) + 1.4, shh = Math.min(H, MAXWIN) + 1.4, ex = (sw + shh) * .7071; { const ar = (small ? 1.05 : 1.75).toFixed(3); canvas.style.aspectRatio = ar; canvas.style.setProperty('--ar', ar) }
    fit(); lastPos = null; dead = 0; snap = true;
  }

  /* ---------- Efektler: ateş, köy, orman, bulut, ışık huzmesi ---------- */
  function addFire(g) { const f = g.userData.fire; if (!f || fire.em.length >= 14) return; const k = g.scale.x; fire.emitter(g.position.x + f[0] * k, g.position.y + f[1] * k, g.position.z + f[2] * k, f[3] * k * .55, 22, .5) }

  /* ---------- Ahşap kulübeler ---------- */
  let woodT = null;
  function woodTex() { if (woodT) return woodT; const c = cv(128), g = c.getContext('2d'); g.fillStyle = '#9a6a3c'; g.fillRect(0, 0, 128, 128); for (let y = 0; y < 128; y += 16) { g.fillStyle = y % 32 ? '#a8743f' : '#8a5a30'; g.fillRect(0, y, 128, 14); g.fillStyle = '#3e220f'; g.fillRect(0, y + 14, 128, 2); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect((y * 7) % 100, y + 4, 22, 2) } woodT = new T.CanvasTexture(c); woodT.colorSpace = T.SRGBColorSpace; woodT.wrapS = woodT.wrapT = T.RepeatWrapping; return woodT }
  const GABLE = new T.CylinderGeometry(1, 1, 1, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
  const CAB = [[0xffffff, 0x6a3a22], [0xf0d8a8, 0xd9a84a], [0xdfe8ff, 0xf2f8ff], [0xe8d0ff, 0x8a4fd8], [0xfff0e0, 0xe2314d]];
  function buildCabins(th, land, r) {
    const occ = new Set(), hi = THEMES.indexOf(th), [wc, rc] = CAB[hi], cand = land.filter(c => c[2] >= 3 && c[2] <= 9).sort(() => r() - .5), pick = [];
    for (const c of cand) { if (pick.length >= 8) break; if (pick.every(p => Math.max(Math.abs(p[0] - c[0]), Math.abs(p[1] - c[1])) >= 3)) pick.push(c) }
    const wallM = new T.MeshStandardMaterial({ map: woodTex(), color: wc, roughness: .85 }), roofM = M(rc, { roughness: .8 }), doorM = M(0x3a2010), winM = new T.MeshStandardMaterial({ color: 0xffd46a, emissive: 0xffb830, emissiveIntensity: 1.4 }), chM = M(0x5a4a44);
    pick.forEach(([i, j, d, hT], n) => {
      const [x, z] = gw(i, j), w = .95 + r() * .35, dp = .95 + r() * .3, hh = .5 + r() * .12, g = new T.Group();
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) occ.add((i + a) + ',' + (j + b));
      P(g, new T.BoxGeometry(w, hh, dp), wallM, 0, hh / 2, 0);
      const roof = new T.Mesh(GABLE, roofM); const rh = .5, sy = rh / 1.5; roof.scale.set(w * 1.18, rh / 1.5 * 1.5, dp * .66 * 1.18 / .866 * .866); roof.scale.set(w * 1.18, sy, (dp / 2) / .866 * 1.2); roof.position.y = hh + .5 * sy; roof.castShadow = true; g.add(roof);
      P(g, new T.BoxGeometry(.2, .32, .04), doorM, -w * .2, .16, dp / 2 + .01); P(g, new T.BoxGeometry(.15, .15, .04), winM, w * .22, hh * .58, dp / 2 + .01); P(g, new T.BoxGeometry(.04, .15, .15), winM, w / 2 + .01, hh * .58, 0);
      P(g, new T.BoxGeometry(.14, .34, .14), chM, w * .25, hh + .3, -dp * .15);
      g.position.set(x, hT, z); g.rotation.y = (n % 2) * Math.PI / 2 + (r() - .5) * .3; scene.add(g);
      fire.emitter(x + Math.cos(g.rotation.y) * w * .25, hT + hh + .55, z - Math.sin(g.rotation.y) * w * .25, .5, 5, 1, false);
    });
    return occ;
  }

  const VIL = [[0x4a3a40, 0x8a2a1a], [0xe8cfa0, 0xc2563a], [0xdfeaf2, 0x4a7a9a], [0x6a4a8a, 0x2fbf72], [0xfff0d6, 0xe2314d]];
  function buildVillage(th, land, r) {
    const occ = new Set(), hi = THEMES.indexOf(th), [wc, rc] = VIL[hi], cand = land.filter(c => c[2] >= 3 && c[2] <= 8).sort(() => r() - .5), pick = [];
    for (const c of cand) { if (pick.length >= 6) break; if (pick.every(p => Math.max(Math.abs(p[0] - c[0]), Math.abs(p[1] - c[1])) >= 3)) pick.push(c) }
    pick.forEach(([i, j, d, hT], n) => {
      const [x, z] = gw(i, j), w = .82 + r() * .3, dp = .82 + r() * .3, fl = 2 + Math.floor(r() * 3), h = fl * .58 + .45;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) occ.add((i + a) + ',' + (j + b));
      const geo = new T.BoxGeometry(w, h, dp); geo.translate(0, h / 2, 0);
      const mat = FX.buildingMat(new T.Color(wc).offsetHSL((r() - .5) * .04, 0, (r() - .5) * .1), rc, r() * 40, .45 + r() * .3); mat.uniforms.uSize.value.set(w, h, dp); mat.uniforms.uDir.value.copy(dir).negate();
      const b = new T.Mesh(geo, mat); b.position.set(x, hT, z); b.castShadow = true; scene.add(b);
      const roof = new T.Mesh(new T.ConeGeometry(Math.max(w, dp) * .78, .6, 4), M(rc, { roughness: .55, clearcoat: .5, clearcoatRoughness: .4 })); roof.rotation.y = Math.PI / 4; roof.position.set(x, hT + h + .3, z); roof.castShadow = true; scene.add(roof);
      if (n % 2 == 0) { const ch = P(scene, new T.BoxGeometry(.12, .36, .12), M(0x4a3a36), x + w * .22, hT + h + .26, z); fire.emitter(x + w * .22, hT + h + .5, z, .5, 5, 1, false) }
    });
    return occ;
  }

  const TREE = [
    [[new T.CylinderGeometry(.06, .11, .5, 6), 0x3a2216, .25, 1, 1, 1], [new T.ConeGeometry(.5, .8, 8), 0xffffff, .7, 1, 1, 1, 1], [new T.ConeGeometry(.4, .72, 8), 0xffffff, 1.1, 1, 1, 1, 1], [new T.ConeGeometry(.28, .6, 8), 0xffffff, 1.5, 1, 1, 1, 1]],
    [[new T.CylinderGeometry(.05, .09, 1.0, 6), 0x9a6a3a, .5, 1, 1, 1], [new T.SphereGeometry(.4, 9, 6), 0x2fc25a, 1.08, 1.45, .38, 1.45], [new T.SphereGeometry(.3, 8, 6), 0x46dc78, 1.2, 1.2, .34, 1.2]],
    [[new T.CylinderGeometry(.05, .08, .45, 6), 0x3a2a2a, .22, 1, 1, 1], [new T.ConeGeometry(.46, .85, 7), 0x2c6a82, .8, 1, 1, 1], [new T.ConeGeometry(.34, .7, 7), 0xeaf8ff, 1.25, 1, 1, 1], [new T.ConeGeometry(.22, .5, 7), 0xffffff, 1.65, 1, 1, 1]],
    [[new T.CylinderGeometry(.1, .15, .7, 8), 0xfff0e0, .35, 1, 1, 1], [new T.SphereGeometry(.52, 12, 8, 0, 6.283, 0, 1.6), 0xffffff, .7, 1, .75, 1, 1]],
    [[new T.CylinderGeometry(.045, .06, .8, 6), 0xfff0f0, .4, 1, 1, 1], [new T.SphereGeometry(.4, 10, 8), 0xffffff, 1.05, 1, 1, 1, 1]]
  ];
  const TCOL = [[0xd8561a, 0xf08a22, 0xb2381c, 0x9a2e18], null, null, [0xff4f8a, 0x8a5bff, 0x2ad0ff, 0xffa02a], [0xff8ab8, 0x8ad0ff, 0xffd02a, 0xb88aff]];
  function windMat(c, vary) {
    const m = new T.MeshStandardMaterial({ color: vary ? 0xffffff : c, roughness: .8, flatShading: true, emissive: vary ? 0x000000 : c, emissiveIntensity: .1 });
    m.onBeforeCompile = sh => { sh.uniforms.uWind = WIND; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n float hg = instanceMatrix[3].y + position.y * .5; transformed.x += sin(uWind * 1.7 + instanceMatrix[3].x * .9 + instanceMatrix[3].z * .7) * .035 * hg; transformed.z += cos(uWind * 1.3 + instanceMatrix[3].z * .8) * .025 * hg;\n#endif') };
    m.customProgramCacheKey = () => 'kodwind'; return m;
  }
  function buildFX(th, land, r, occ0) {
    const hi = THEMES.indexOf(th);
    if (envs[hi] === undefined) { try { envs[hi] = FX.makeEnv(renderer, th) } catch (e) { envs[hi] = null } }
    scene.environment = envs[hi]; scene.environmentIntensity = .6;
    // orman: örnekli (instanced), rüzgârla sallanan ağaçlar
    const trees = [];
    land.forEach(([i, j, d, hT]) => { if (d < 4 || trees.length > 560) return; if (nearVillage(i, j)) return; const p = d <= 4 ? .5 : .72; if (r() > p) return; const n = 1 + (r() < .45 ? 1 : 0); for (let k = 0; k < n; k++) { const [x, z] = gw(i, j); trees.push([x + (r() - .5) * .8, hT, z + (r() - .5) * .8, (.7 + r() * .6) * (1 + Math.min(.45, (d - 4) * .07)), r() * 6.28]) } });
    const parts = TREE[hi], o = new T.Object3D(), col = new T.Color();
    parts.forEach(([geo, c, y, sx, sy, sz, vary]) => {
      const mat = windMat(c, vary), im = new T.InstancedMesh(geo, mat, Math.max(1, trees.length)); im.count = trees.length;
      trees.forEach(([x, hT, z, s, ry], k) => { o.position.set(x, hT + y * s, z); o.rotation.set(0, ry, 0); o.scale.set(s * sx, s * sy, s * sz); o.updateMatrix(); im.setMatrixAt(k, o.matrix); if (vary) { const pal = TCOL[hi]; col.setHex(pal[(k * 7 + Math.abs(Math.floor(x * 3))) % 4]); im.setColorAt(k, col) } else { const v = .86 + ((k * 37) % 17) / 17 * .28; col.setRGB(v, v, v); im.setColorAt(k, col) } });
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
    });
    // hacimli bulutlar (ekran kenarlarında) + fırtına
    const storm = th.haz == 'lava', A = [[-.88, .98], [.12, 1.08], [.92, .86], [-1.08, .02], [1.1, -.18], [-.82, -1.05], [.92, -1.02]];
    A.slice(0, 0).forEach(([ax, ay]) => { const c = FX.cloudPuff(storm); c.userData = { ax, ay, sz: .5 + r() * .35, ph: r() * 6 }; c.material.uniforms.uLight.value.set(storm ? 0x9a6a68 : th.sun); scene.add(c); clouds.push(c) });
    // ışık huzmeleri
    const sd = new T.Vector3(-7, 11, 6).normalize();
    for (let k = 0; k < 0; k++) { const sh = FX.lightShaft(th.sun, 8, 1.3 + r() * .8); sh.userData.mat.uniforms.uInt.value = storm ? .22 : .42; sh.position.set((r() - .5) * (W + 6), 0, (r() - .5) * (H + 6)); sh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), sd); scene.add(sh); shafts.push(sh) }
    function nearVillage(i, j) { return occ0.has(i + ',' + j) }
  }

  function buildParts(th) {
    const n = 120, pos = new Float32Array(n * 3), geo = new T.BufferGeometry(); for (let k = 0; k < n; k++) pos.set([(Math.random() - .5) * 20, Math.random() * 5, (Math.random() - .5) * 20], k * 3);
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    const C = { ember: [0xff8a2a, .1], spark: [0xfff2a0, .08], snow: [0xffffff, .1], spore: [0xaaffd0, .1], sprinkle: [0xfff06a, .09] }[th.part];
    const pt = new T.Points(geo, new T.PointsMaterial({ color: C[0], size: C[1], transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: .9 }));
    pt.frustumCulled = false; scene.add(pt); parts = { pt, kind: th.part, n, ph: Array.from({ length: n }, () => Math.random() * 6) };
  }
  function burst(x, y, z, color, n = 16, up = 1) {
    const geo = new T.BufferGeometry(), pos = new Float32Array(n * 3), vel = []; for (let k = 0; k < n; k++) { pos.set([x, y, z], k * 3); const a = Math.random() * 6.283, sp = .8 + Math.random() * 1.6; vel.push([Math.cos(a) * sp, (1 + Math.random() * 2) * up, Math.sin(a) * sp]) }
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); const p = new T.Points(geo, new T.PointsMaterial({ color, size: .11, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); scene.add(p); bursts.push({ p, vel, t: 0 });
  }

  function resize() {
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300; aspect = w / h; renderer.setSize(w, h, false);
    const pr = renderer.getPixelRatio(), bw = Math.max(2, Math.floor(w * pr)), bh = Math.max(2, Math.floor(h * pr));
    if (post) { post.resize(bw, bh); U.uRes.value.set(bw, bh) } if (reflRT) reflRT.setSize(Math.max(2, bw >> 1), Math.max(2, bh >> 1));
    if (L) fit()
  }
  const CLIP = new T.Plane(new T.Vector3(0, 1, 0), 0);
  function reflect() {
    if (!reflRT || !U.uOn.value || !hm) return;
    const vis = [hm, baseM, ...clouds, ...shafts, ...vapors]; vis.forEach(o => o.visible = false);
    rcam.left = camera.left; rcam.right = camera.right; rcam.top = camera.top; rcam.bottom = camera.bottom; rcam.updateProjectionMatrix();
    rcam.position.set(camera.position.x, -camera.position.y, camera.position.z); rcam.up.set(0, -1, 0); rcam.lookAt(tgt.x, 0, tgt.z); rcam.updateMatrixWorld();
    const sa = renderer.shadowMap.autoUpdate, prev = renderer.getRenderTarget(); renderer.shadowMap.autoUpdate = false; renderer.clippingPlanes = [CLIP];
    renderer.setRenderTarget(reflRT); renderer.clear(); renderer.render(scene, rcam); renderer.setRenderTarget(prev); renderer.clippingPlanes = []; renderer.shadowMap.autoUpdate = sa;
    vis.forEach(o => o.visible = true);
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas);

  function frame(ts) {
    if (disposed) return; raf = requestAnimationFrame(frame);
    if (!scene || !canvas.isConnected || canvas.clientWidth == 0) return;
    const t = (ts - t0) / 1000, dt = Math.min(.05, (ts - (frame._l || ts)) / 1000); frame._l = ts;
    const [hx, hz] = gw(st.x, st.y); hero.position.set(hx, SLAB_TOP, hz);
    if (lastPos && (Math.abs(lastPos[0] - st.x) > 1e-4 || Math.abs(lastPos[1] - st.y) > 1e-4)) lastMove = t; lastPos = [st.x, st.y];
    const want = -(st.d - 1) * Math.PI / 2; if (snap) ang = want; let df = ((want - ang + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; ang += df * Math.min(1, dt * 16); hero.rotation.y = ang;
    const walking = (t - lastMove) < .12, ph = t * 14, ud = heroBody.userData, [lg0, lg1] = ud.legs, [a0, a1] = ud.arms, sw = walking ? Math.sin(ph) * .8 : 0;
    lg0.rotation.z = sw; lg1.rotation.z = -sw; a0.rotation.z = -sw * .8; a1.rotation.z = sw * .8;
    heroBody.position.y = walking ? Math.abs(Math.sin(ph)) * .07 : Math.sin(t * 2.2) * .012;
    ud.tail.rotation.y = Math.sin(t * (walking ? 9 : 3)) * (walking ? .45 : .25); ud.head.rotation.z = Math.sin(t * 2) * .03 + (walking ? Math.sin(ph) * .04 : 0);
    ud.head.children.forEach(c => { if (c.userData.s) c.rotation.z = Math.sin(t * 3 + c.userData.s) * .08 });
    const dT = st.olu ? 1 : 0; dead += (dT - dead) * Math.min(1, dt * 7); if (snap) dead = dT;
    heroBody.rotation.z = -dead * Math.PI / 2; heroBody.position.x = -dead * .22; if (dead > .02) heroBody.position.y += dead * .2;
    heroMats.forEach(m => { m.color.copy(m._c).lerp(new T.Color(0x666672), dead * .7) }); ud.halo.material.opacity = (.5 + Math.sin(t * 3) * .3) * (1 - dead); ud.stars.visible = dead > .6; ud.stars.rotation.y = t * 4;
    heroLight.intensity = 3 * (1 - dead * .8);
    if (st.olu && !ud.boom) { ud.boom = 1; burst(hx, SLAB_TOP + .3, hz, 0xff3a5c, 26, 1.3) } if (!st.olu) ud.boom = 0;
    gems.forEach((o, k) => { const on = st.gems.has(k); if (on && !o.on) { o.on = true; o.vis = 1 } if (!on && o.on) { o.on = false; const [i, j] = k.split(',').map(Number), [x, z] = gw(i, j); burst(x, SLAB_TOP + .5, z, theme.gem, 20) } o.vis += ((o.on ? 1 : 0) - o.vis) * Math.min(1, dt * 14); o.g.visible = o.vis > .02; o.g.scale.setScalar((o.on ? 1 : o.vis) * 1.35); o.g.position.y = SLAB_TOP + .5 + Math.sin(t * 2.2 + o.ph) * .07; o.m.rotation.y = t * 1.6 + o.ph; o.s.material.opacity = .75 + Math.sin(t * 3 + o.ph) * .25 });
    anim.forEach(a => { if (a.k == 'flame') a.f.scale.setScalar(1 + Math.sin(t * 12) * .1); else if (a.k == 'sway') a.f.rotation.z = Math.sin(t * 1.4) * .05; else if (a.k == 'pulse') a.f.material.emissiveIntensity = .7 + Math.sin(t * 2 + a.f.position.x * 5) * .4; else if (a.k == 'spin') a.f.rotation.z = t; else if (a.k == 'tpulse') a.f.material.opacity = .2 + Math.abs(Math.sin(t * 3)) * .42 });
    decos.forEach(d => { if (d.k == 'sway') { d.m.rotation.z = Math.sin(t * 1.3 + d.ph) * .03; d.m.rotation.x = Math.cos(t * 1.1 + d.ph) * .025 } });
    if (banner) { const p = banner.geometry.attributes.position; for (let n = 0; n < p.count; n++) { const x = bannerBase[n * 3], u = (x + .3) / .6; p.array[n * 3 + 2] = Math.sin(t * 4 - u * 5) * .07 * u } p.needsUpdate = true; banner.geometry.computeVertexNormals(); goalLight.intensity = 2.5 + Math.sin(t * 3) * .6 }
    trapMats.forEach(m => m.emissiveIntensity = .4 + Math.sin(t * 3) * .25); if (runeMat) runeMat.opacity = .6 + Math.sin(t * 2.4) * .25;
    if (hazTex) { hazTex.offset.set(t * (theme.haz == 'lava' || theme.haz == 'choc' ? .01 : .02), t * (theme.haz == 'lava' ? .015 : .008)) }
    if (parts) { const a = parts.pt.geometry.attributes.position, k = parts.kind; for (let i = 0; i < parts.n; i++) { const ph2 = parts.ph[i]; let x = a.array[i * 3], y = a.array[i * 3 + 1], z = a.array[i * 3 + 2];
      if (k == 'snow' || k == 'sprinkle') { y -= dt * .8; x += Math.sin(t + ph2) * dt * .3; if (y < 0) y = 5 } else if (k == 'ember') { y += dt * (.5 + ph2 % 1); x += Math.sin(t * 2 + ph2) * dt * .4; if (y > 5) y = 0 } else { x += Math.sin(t * .8 + ph2) * dt * .3; y += Math.cos(t * 1.1 + ph2) * dt * .25; z += Math.cos(t * .6 + ph2) * dt * .3; y = Math.max(.3, Math.min(4.5, y)) }
      a.array[i * 3] = x; a.array[i * 3 + 1] = y; a.array[i * 3 + 2] = z } a.needsUpdate = true; parts.pt.position.set(tgt.x, 0, tgt.z) }
    for (let b = bursts.length - 1; b >= 0; b--) { const o = bursts[b]; o.t += dt; const a = o.p.geometry.attributes.position; for (let k = 0; k < o.vel.length; k++) { const v = o.vel[k]; v[1] -= 5 * dt; a.array[k * 3] += v[0] * dt; a.array[k * 3 + 1] = Math.max(.05, a.array[k * 3 + 1] + v[1] * dt); a.array[k * 3 + 2] += v[2] * dt } a.needsUpdate = true; o.p.material.opacity = Math.max(0, 1 - o.t / .8); if (o.t > .8) { scene.remove(o.p); o.p.geometry.dispose(); o.p.material.dispose(); bursts.splice(b, 1) } }
    const hw = Math.min(W, MAXWIN) / 2, hh = Math.min(H, MAXWIN) / 2, cx = Math.max(-W / 2 + hw, Math.min(W / 2 - hw, hx)), cz = Math.max(-H / 2 + hh, Math.min(H / 2 - hh, hz));
    if (snap) tgt.set(cx, 0, cz); else { tgt.x += (cx - tgt.x) * Math.min(1, dt * 4); tgt.z += (cz - tgt.z) * Math.min(1, dt * 4) }
    camera.position.set(tgt.x + dir.x * 40, dir.y * 40, tgt.z + dir.z * 40); camera.lookAt(tgt.x, 0, tgt.z); snap = false;
    // --- efektler ---
    camera.updateMatrixWorld(); U.uTime.value = t; WIND.value = t; fire.update(dt, canvas.height / (2 * camS));
    if (walking && t - lastPuff > .17) { lastPuff = t; fire.puff(hx, SLAB_TOP + .03, hz, .9) }
    if (st.olu && ud.boom == 1) { ud.boom = 2; for (let q = 0; q < 6; q++) fire.puff(hx + (Math.random() - .5) * .3, SLAB_TOP + .2, hz + (Math.random() - .5) * .3, 2.2) }
    vapors.forEach(v => v.material.uniforms.uTime.value = t); shafts.forEach(s => s.userData.mat.uniforms.uTime.value = t);
    if (theme.haz == 'lava') { if (t > nextFlash) { flash = 1; nextFlash = t + 5 + Math.random() * 7 } } flash = Math.max(0, flash - dt * 2.6); if (hemiL) hemiL.intensity = theme.hi * .62 * (1 + flash * .7);
    { const rv = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), uv = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), fw = camera.getWorldDirection(new T.Vector3()), base = camera.position.clone().addScaledVector(fw, 30);
      clouds.forEach(c => { const u = c.userData, sz = camS * u.sz * 1.15; c.position.copy(base).addScaledVector(rv, (u.ax + Math.sin(t * .07 + u.ph) * .05) * camS * aspect).addScaledVector(uv, (u.ay + Math.cos(t * .05 + u.ph) * .03) * camS); c.quaternion.copy(camera.quaternion); c.scale.set(sz, sz * .8, 1); const m = c.material.uniforms; m.uTime.value = t; m.uFlash.value = flash }) }
    if (((fN++) & 1) === 0) reflect();
    if (post && post.main) post.render(scene, camera); else renderer.render(scene, camera);
  }
  resize(); raf = requestAnimationFrame(frame);
  return {
    show(lv, s, fx, fy, idx) { if (lv !== L) setLevel(lv, idx); st = { x: fx, y: fy, d: s.d, olu: s.olu, gems: new Set(s.gems) } },
    screen(x, y) { const [wx, wz] = gw(x, y), v = new T.Vector3(wx, SLAB_TOP + .6, wz).project(camera), r = canvas.getBoundingClientRect(); return [(v.x * .5 + .5) * r.width, (1 - (v.y * .5 + .5)) * r.height] },
    snap() { snap = true }, resize, theme: () => theme.ad,
    destroy() { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); dispose(scene); post && post.dispose(); reflRT && reflRT.dispose(); renderer.dispose() }
  };
}
