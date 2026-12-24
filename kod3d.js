/* Kod Atölyesi – özgün 3B zindan çizicisi (three.js). Tüm modeller ve dokular kodla üretilir. */
import * as T from './three-lite.js';

const WALL_H = 1.15, MAXWIN = 11, EL = 56 * Math.PI / 180;

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function cv(n) { const c = document.createElement('canvas'); c.width = c.height = n; return c; }
function tex(c, rep) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; if (rep) t.repeat.set(rep, rep); return t; }

function mkBrick(seed) {
  const c = cv(256), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = '#2b2236'; g.fillRect(0, 0, 256, 256);
  const rows = 6, bh = 256 / rows;
  for (let j = 0; j < rows; j++) {
    const n = 3, bw = 256 / n, off = (j % 2) * bw / 2;
    for (let i = -1; i < n + 1; i++) {
      const x = i * bw + off, y = j * bh, l = 38 + r() * 14, h = 262 + r() * 18;
      g.fillStyle = `hsl(${h},${14 + r() * 10}%,${l}%)`; g.fillRect(x + 2.5, y + 2.5, bw - 5, bh - 5);
      const gr = g.createLinearGradient(0, y, 0, y + bh); gr.addColorStop(0, 'rgba(255,255,255,.16)'); gr.addColorStop(.25, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.28)');
      g.fillStyle = gr; g.fillRect(x + 2.5, y + 2.5, bw - 5, bh - 5);
      for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '255,255,255'},${r() * .07})`; g.fillRect(x + r() * bw, y + r() * bh, 2 + r() * 5, 1 + r() * 2); }
    }
  }
  return tex(c);
}
function mkTop(seed) {
  const c = cv(128), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = '#5b4c70'; g.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 260; k++) { g.fillStyle = `rgba(${r() < .5 ? '20,10,35' : '230,220,255'},${r() * .09})`; g.fillRect(r() * 128, r() * 128, 2 + r() * 9, 2 + r() * 9); }
  g.strokeStyle = 'rgba(20,10,35,.45)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, 125, 125);
  return tex(c);
}
function mkFloor(seed) {
  const c = cv(256), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = '#1b1624'; g.fillRect(0, 0, 256, 256);
  const n = 4, s = 256 / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * s + 3 + r() * 3, y = j * s + 3 + r() * 3, w = s - 8 - r() * 4, h = s - 8 - r() * 4, l = 30 + r() * 10;
    g.fillStyle = `hsl(${255 + r() * 25},${12 + r() * 10}%,${l}%)`;
    g.beginPath(); g.roundRect(x, y, w, h, 14); g.fill();
    const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(0,0,0,.25)'); g.fillStyle = gr; g.fill();
    for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '255,255,255'},${r() * .06})`; g.fillRect(x + r() * w, y + r() * h, 2 + r() * 6, 1 + r() * 3); }
    if (r() < .18) { g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1.4; g.beginPath(); const a = x + w * r(), b = y + h * r(); g.moveTo(a, b); g.lineTo(a + (r() - .5) * 40, b + (r() - .5) * 40); g.stroke() }
    if (r() < .14) { g.fillStyle = 'rgba(60,150,90,.32)'; g.beginPath(); g.ellipse(x + w * r(), y + h * r(), 10 + r() * 12, 6 + r() * 8, r() * 3, 0, 7); g.fill() }
  }
  return tex(c);
}
function mkGlow(col) {
  const c = cv(64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, col); gr.addColorStop(.35, col.replace(/[\d.]+\)$/, '.35)')); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}

export function create(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  const small = Math.min(innerWidth, innerHeight) < 700;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.75 : 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.3;
  renderer.setClearColor(0x090713, 1);

  const brick = mkBrick(7), top = mkTop(11), floorT = mkFloor(3);
  const gGem = mkGlow('rgba(80,190,255,.9)'), gTorch = mkGlow('rgba(255,160,60,.95)'), gGoal = mkGlow('rgba(60,255,160,.8)');
  const camera = new T.PerspectiveCamera(34, 1, .1, 200);
  const matBrick = new T.MeshStandardMaterial({ map: brick, roughness: .92, metalness: 0 });
  const matTop = new T.MeshStandardMaterial({ map: top, color: 0x8b8197, roughness: .85 });
  const matFloor = new T.MeshStandardMaterial({ map: floorT, roughness: .8, metalness: .02 });
  const matFloorSide = new T.MeshStandardMaterial({ color: 0x120e1a, roughness: 1 });

  let scene = null, L = null, W = 0, H = 0, ox = 0, oz = 0, dist = 10, aspect = 1;
  let hero, heroBody, heroMats = [], heroLight, gems = new Map(), flames = [], banner, bannerBase, goalLight, trapMats = [], runeMat;
  let bursts = [], st = { x: 0, y: 0, d: 1, olu: false, gems: new Set() }, ang = 0, dead = 0, lastMove = -9, lastPos = null, tgt = new T.Vector3(), t0 = performance.now(), raf = 0, disposed = false, flashT = -9;

  const gw = (i, j) => [i + .5 + ox, j + .5 + oz];
  function dispose(s) { s && s.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && !o.material._shared) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (!m._shared) m.dispose() }) } }); }
  [matBrick, matTop, matFloor, matFloorSide].forEach(m => m._shared = true);

  function fit() {
    const sw = Math.min(W, MAXWIN) + 1.2, sh = Math.min(H, MAXWIN) + 1.2;
    const cs = [[-1, 0, -1], [1, 0, -1], [-1, 0, 1], [1, 0, 1], [-1, WALL_H, -1], [1, WALL_H, -1]].map(p => new T.Vector3(p[0] * sw / 2, p[1], p[2] * sh / 2));
    let lo = 3, hi = 90;
    for (let it = 0; it < 22; it++) {
      const m = (lo + hi) / 2; camera.position.set(0, Math.sin(EL) * m, Math.cos(EL) * m); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      const ok = cs.every(v => { const p = v.clone().project(camera); return Math.abs(p.x) <= .96 && Math.abs(p.y) <= .94 });
      if (ok) hi = m; else lo = m;
    } dist = hi;
  }

  function buildHero() {
    hero = new T.Group(); heroBody = new T.Group(); hero.add(heroBody); heroMats = [];
    const M = (c, m = .5, r = .45, e) => { const x = new T.MeshStandardMaterial({ color: c, metalness: m, roughness: r, emissive: e || 0x000000 }); x._c = new T.Color(c); heroMats.push(x); return x };
    const steel = M(0xc9d3e6, .85, .28), blue = M(0x2b63e0, .65, .32), gold = M(0xe8b43a, .9, .3), red = M(0xd3173f, .05, .7), dark = M(0x151826, .3, .5), skin = M(0x1a1030, .4, .4), leather = M(0x5b3a22, 0, .8);
    const add = (geo, mat, x, y, z, p) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = false; (p || heroBody).add(m); return m };
    const legL = new T.Group(), legR = new T.Group(); legL.position.set(0, .26, -.1); legR.position.set(0, .26, .1); heroBody.add(legL, legR);
    add(new T.BoxGeometry(.14, .26, .14), leather, 0, -.13, 0, legL); add(new T.BoxGeometry(.2, .08, .16), dark, .03, -.24, 0, legL);
    add(new T.BoxGeometry(.14, .26, .14), leather, 0, -.13, 0, legR); add(new T.BoxGeometry(.2, .08, .16), dark, .03, -.24, 0, legR);
    heroBody.userData.legs = [legL, legR];
    add(new T.BoxGeometry(.25, .3, .36), blue, 0, .44, 0);
    add(new T.BoxGeometry(.27, .06, .38), gold, 0, .3, 0);
    add(new T.BoxGeometry(.02, .16, .12), gold, .13, .46, 0);
    add(new T.SphereGeometry(.1, 16, 12), steel, 0, .6, -.23); add(new T.SphereGeometry(.1, 16, 12), steel, 0, .6, .23);
    const armL = new T.Group(), armR = new T.Group(); armL.position.set(0, .56, -.24); armR.position.set(0, .56, .24); heroBody.add(armL, armR);
    add(new T.BoxGeometry(.1, .26, .1), steel, 0, -.12, 0, armL); add(new T.BoxGeometry(.1, .26, .1), steel, 0, -.12, 0, armR);
    heroBody.userData.arms = [armL, armR];
    const sw = new T.Group(); sw.position.set(.06, -.24, 0); armR.add(sw);
    add(new T.BoxGeometry(.52, .035, .075), steel, .3, 0, 0, sw); add(new T.BoxGeometry(.04, .05, .2), gold, .03, 0, 0, sw); add(new T.BoxGeometry(.12, .05, .05), leather, -.06, 0, 0, sw);
    const sh = new T.Group(); sh.position.set(.04, -.12, -.1); armL.add(sh);
    const shd = add(new T.CylinderGeometry(.19, .19, .04, 20), red, 0, 0, 0, sh); shd.rotation.x = Math.PI / 2;
    const rim = add(new T.TorusGeometry(.19, .018, 8, 24), gold, 0, 0, .02, sh); const bs = add(new T.SphereGeometry(.05, 12, 8), gold, 0, 0, -.03, sh); bs.position.set(0, 0, -.04);
    add(new T.SphereGeometry(.15, 20, 16), steel, 0, .77, 0);
    add(new T.BoxGeometry(.06, .05, .2), skin, .12, .78, 0);
    add(new T.BoxGeometry(.3, .07, .035), red, 0, .93, 0); add(new T.BoxGeometry(.05, .13, .035), red, -.14, .88, 0);
    const cape = add(new T.BoxGeometry(.03, .42, .32), red, -.14, .42, 0); cape.rotation.z = .1;
    heroBody.userData.cape = cape;
    heroLight = new T.PointLight(0xffd9a0, 5, 5.5, 2); heroLight.position.set(0, 1.1, 0); hero.add(heroLight);
  }

  function addTorch(sc, x, z, dx, dz, light) {
    const g = new T.Group(); g.position.set(x + dx * .5, .74, z + dz * .5);
    const br = new T.Mesh(new T.BoxGeometry(.07, .26, .07), new T.MeshStandardMaterial({ color: 0x2a1c12, roughness: .9 })); br.position.set(dx * .03, -.04, dz * .03); br.castShadow = true; g.add(br);
    const cup = new T.Mesh(new T.CylinderGeometry(.07, .04, .08, 8), new T.MeshStandardMaterial({ color: 0x555a66, metalness: .8, roughness: .4 })); cup.position.set(dx * .06, .1, dz * .06); g.add(cup);
    const fl = new T.Mesh(new T.SphereGeometry(.07, 10, 8), new T.MeshBasicMaterial({ color: 0xffb040 })); fl.scale.set(1, 1.7, 1); fl.position.set(dx * .06, .2, dz * .06); g.add(fl);
    const sp = new T.Sprite(new T.SpriteMaterial({ map: gTorch, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); sp.scale.set(.9, .9, 1); sp.position.copy(fl.position); g.add(sp);
    let pl = null; if (light) { pl = new T.PointLight(0xff9a3c, 7, 6.5, 2); pl.position.set(dx * .3, .22, dz * .3); g.add(pl) }
    flames.push({ fl, sp, pl, ph: Math.random() * 9 }); sc.add(g);
  }

  function setLevel(lv) {
    if (scene) { dispose(scene); scene.clear() }
    scene = new T.Scene(); L = lv; W = L.w; H = L.g; ox = -W / 2; oz = -H / 2; flames = []; gems = new Map(); trapMats = []; bursts = [];
    const cell = (i, j) => (L.harita[j] || '')[i] || '#', isW = (i, j) => cell(i, j) == '#';
    canvas.style.aspectRatio = Math.max(1.0, Math.min(1.9, (Math.min(W, MAXWIN) + 1.2) / ((Math.min(H, MAXWIN) + 1.2) * .86 + .8))).toFixed(3);
    const floors = [], walls = [];
    for (let j = -3; j < H + 3; j++) for (let i = -3; i < W + 3; i++) {
      const inb = i >= 0 && j >= 0 && i < W && j < H;
      if (inb && !isW(i, j)) floors.push([i, j]); else walls.push([i, j]);
    }
    const r = rng(L.harita.join('').length * 31 + W);
    // zemin
    const base = new T.Mesh(new T.PlaneGeometry(W + 8, H + 8), new T.MeshStandardMaterial({ color: 0x07050d, roughness: 1 })); base.rotation.x = -Math.PI / 2; base.position.y = -.31; base.receiveShadow = true; scene.add(base);
    const fm = new T.InstancedMesh(new T.BoxGeometry(.985, .3, .985), [matFloorSide, matFloorSide, matFloor, matFloorSide, matFloorSide, matFloorSide], floors.length);
    const wm = new T.InstancedMesh(new T.BoxGeometry(1, WALL_H, 1), [matBrick, matBrick, matTop, matBrick, matBrick, matBrick], walls.length);
    const o = new T.Object3D(), col = new T.Color();
    floors.forEach(([i, j], k) => { const [x, z] = gw(i, j); o.position.set(x, -.15 - r() * .012, z); o.rotation.set(0, 0, 0); o.updateMatrix(); fm.setMatrixAt(k, o.matrix); const v = .82 + r() * .3; col.setRGB(v, v * (.97 + r() * .05), v); fm.setColorAt(k, col) });
    walls.forEach(([i, j], k) => { const [x, z] = gw(i, j); o.position.set(x, WALL_H / 2, z); o.updateMatrix(); wm.setMatrixAt(k, o.matrix); const v = .78 + r() * .35; col.setRGB(v, v, v * (1 + r() * .08)); wm.setColorAt(k, col) });
    fm.receiveShadow = true; wm.castShadow = true; wm.receiveShadow = true; scene.add(fm, wm);
    // ışık
    scene.add(new T.HemisphereLight(0xa6a2f0, 0x3a2442, 1.5));
    const sun = new T.DirectionalLight(0xffe7c4, 2.6); sun.position.set(-5, 9, 6); sun.castShadow = true;
    const ext = Math.max(W, H) * .75 + 4; Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 40 });
    sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.target.position.set(0, 0, 0); scene.add(sun, sun.target);
    const fill = new T.DirectionalLight(0xb8b4ff, .9); fill.position.set(2, 4, 12); scene.add(fill);
    // meşaleler
    const cands = [];
    walls.forEach(([i, j]) => { [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => { if (!isW(i + dx, j + dz) && i + dx >= 0 && j + dz >= 0 && i + dx < W && j + dz < H) cands.push([i, j, dx, dz]) }) });
    const pick = []; cands.forEach(c => { if (((c[0] * 7 + c[1] * 13 + c[2] * 3) % 11) == 0 && pick.length < 7) pick.push(c) });
    while (pick.length < 3 && cands.length) pick.push(cands[Math.floor(r() * cands.length)]);
    pick.forEach((c, k) => { const [x, z] = gw(c[0], c[1]); addTorch(scene, x, z, c[2], c[3], k < 4) });
    // başlangıç, bayrak, tuzak, kristal
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const c = cell(i, j), [x, z] = gw(i, j);
      if (c == 'S') {
        runeMat = new T.MeshBasicMaterial({ color: 0x5ee8ff, transparent: true, opacity: .8, blending: T.AdditiveBlending, depthWrite: false });
        const ring = new T.Mesh(new T.TorusGeometry(.34, .018, 6, 40), runeMat); ring.rotation.x = Math.PI / 2; ring.position.set(x, .02, z); scene.add(ring);
        const r2 = new T.Mesh(new T.TorusGeometry(.22, .012, 6, 32), runeMat); r2.rotation.x = Math.PI / 2; r2.position.set(x, .02, z); scene.add(r2);
      }
      if (c == 'F') {
        const pl = new T.Mesh(new T.CylinderGeometry(.44, .48, .14, 24), new T.MeshStandardMaterial({ color: 0x6b6478, roughness: .7 })); pl.position.set(x, .07, z); pl.castShadow = pl.receiveShadow = true; scene.add(pl);
        const gl = new T.Mesh(new T.TorusGeometry(.4, .025, 8, 40), new T.MeshBasicMaterial({ color: 0x34d399, blending: T.AdditiveBlending, transparent: true, opacity: .9, depthWrite: false })); gl.rotation.x = Math.PI / 2; gl.position.set(x, .15, z); scene.add(gl);
        const pole = new T.Mesh(new T.CylinderGeometry(.03, .03, 1.15, 8), new T.MeshStandardMaterial({ color: 0xdfe3ee, metalness: .8, roughness: .3 })); pole.position.set(x - .12, .14 + .575, z); pole.castShadow = true; scene.add(pole);
        const ball = new T.Mesh(new T.SphereGeometry(.055, 10, 8), new T.MeshStandardMaterial({ color: 0xffd24a, metalness: .9, roughness: .2 })); ball.position.set(x - .12, 1.33, z); scene.add(ball);
        const bg = new T.PlaneGeometry(.55, .34, 10, 4); bannerBase = bg.attributes.position.array.slice();
        banner = new T.Mesh(bg, new T.MeshStandardMaterial({ color: 0x1fd18b, emissive: 0x0b6b48, emissiveIntensity: .8, side: T.DoubleSide, roughness: .6 })); banner.position.set(x - .12 + .3, 1.08, z); banner.castShadow = true; scene.add(banner); banner.userData.bx = x - .12 + .3;
        goalLight = new T.PointLight(0x34ffa0, 2.4, 4, 2); goalLight.position.set(x, .9, z); scene.add(goalLight);
        const gs = new T.Sprite(new T.SpriteMaterial({ map: gGoal, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); gs.scale.set(1.15, 1.15, 1); gs.position.set(x, .3, z); scene.add(gs);
      }
      if (c == '^') {
        const pl = new T.Mesh(new T.BoxGeometry(.82, .07, .82), new T.MeshStandardMaterial({ color: 0x2c2f3a, metalness: .85, roughness: .38 })); pl.position.set(x, .035, z); pl.receiveShadow = true; scene.add(pl);
        const sm = new T.MeshStandardMaterial({ color: 0xc9ced8, metalness: .9, roughness: .25, emissive: 0x7a0a1c, emissiveIntensity: .5 }); trapMats.push(sm);
        for (let a = 0; a < 3; a++)for (let b = 0; b < 3; b++) { const sp = new T.Mesh(new T.ConeGeometry(.07, .3, 8), sm); sp.position.set(x - .24 + a * .24, .2, z - .24 + b * .24); sp.castShadow = true; scene.add(sp) }
      }
      if (c == '*') {
        const g = new T.Group(); g.position.set(x, .55, z);
        const m = new T.Mesh(new T.OctahedronGeometry(.25, 0), new T.MeshPhysicalMaterial({ color: 0x4cc4ff, emissive: 0x1a78ff, emissiveIntensity: 1.1, metalness: .1, roughness: .12, clearcoat: 1 })); m.scale.set(.85, 1.35, .85); m.castShadow = true; g.add(m);
        const s = new T.Sprite(new T.SpriteMaterial({ map: gGem, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.set(.9, .9, 1); g.add(s);
        scene.add(g); gems.set(i + ',' + j, { g, m, s, ph: r() * 6, vis: 1, on: true });
      }
    }
    if (hero) { dispose(hero) } buildHero(); hero.scale.setScalar(1.45); scene.add(hero); dead = 0;
    fit(); lastPos = null; snap = true;
  }
  let snap = true;

  function burst(x, z, color, n = 16, up = 1) {
    const geo = new T.BufferGeometry(), pos = new Float32Array(n * 3), vel = []; for (let k = 0; k < n; k++) { pos.set([x, .5, z], k * 3); const a = Math.random() * 6.283, sp = .8 + Math.random() * 1.6; vel.push([Math.cos(a) * sp, (1 + Math.random() * 2) * up, Math.sin(a) * sp]) }
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    const p = new T.Points(geo, new T.PointsMaterial({ color, size: .09, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); scene.add(p); bursts.push({ p, vel, t: 0 });
  }

  function resize() {
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300; aspect = w / h;
    renderer.setSize(w, h, false); camera.aspect = aspect; camera.updateProjectionMatrix(); if (L) fit();
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas);

  function frame(ts) {
    if (disposed) return; raf = requestAnimationFrame(frame);
    if (!scene || !canvas.isConnected || canvas.clientWidth == 0) return;
    const t = (ts - t0) / 1000, dt = Math.min(.05, (ts - (frame._l || ts)) / 1000); frame._l = ts;
    // kahraman
    const [hx, hz] = gw(st.x, st.y); hero.position.set(hx, 0, hz);
    if (lastPos && (Math.abs(lastPos[0] - st.x) > 1e-4 || Math.abs(lastPos[1] - st.y) > 1e-4)) lastMove = t; lastPos = [st.x, st.y];
    const want = -(st.d - 1) * Math.PI / 2; if (snap) { ang = want }
    let df = ((want - ang + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; ang += df * Math.min(1, dt * 16); hero.rotation.y = ang;
    const walking = (t - lastMove) < .12, ph = t * 14;
    const [lg0, lg1] = heroBody.userData.legs, [a0, a1] = heroBody.userData.arms;
    const sw = walking ? Math.sin(ph) * .7 : 0; lg0.rotation.z = sw; lg1.rotation.z = -sw; a0.rotation.z = -sw * .6; a1.rotation.z = sw * .6;
    heroBody.position.y = walking ? Math.abs(Math.sin(ph)) * .05 : Math.sin(t * 2) * .008;
    heroBody.userData.cape.rotation.z = .1 + (walking ? .12 + Math.sin(ph * .5) * .06 : Math.sin(t * 2) * .02);
    const dTarget = st.olu ? 1 : 0; dead += (dTarget - dead) * Math.min(1, dt * 7); if (snap) dead = dTarget;
    heroBody.rotation.z = -dead * Math.PI / 2; heroBody.position.y -= dead * -.0; heroBody.position.x = -dead * .2; if (dead > .02) heroBody.position.y += dead * .16;
    heroMats.forEach(m => { m.color.copy(m._c).lerp(new T.Color(0x555560), dead) });
    heroLight.intensity = 5 * (1 - dead * .8) * (.95 + Math.sin(t * 9) * .05);
    if (st.olu && !heroBody.userData.boom) { heroBody.userData.boom = 1; burst(hx, hz, 0xff3a5c, 26, 1.3); flashT = t }
    if (!st.olu) heroBody.userData.boom = 0;
    // kristaller
    gems.forEach((o, k) => {
      const on = st.gems.has(k);
      if (on && !o.on) { o.on = true; o.vis = 1 } if (!on && o.on) { o.on = false; const [i, j] = k.split(',').map(Number), [x, z] = gw(i, j); burst(x, z, 0x6fd6ff, 18) }
      o.vis += ((o.on ? 1 : 0) - o.vis) * Math.min(1, dt * 14); o.g.visible = o.vis > .02; o.g.scale.setScalar(o.on ? 1 : o.vis);
      o.g.position.y = .55 + Math.sin(t * 2.2 + o.ph) * .07; o.m.rotation.y = t * 1.6 + o.ph; o.s.material.opacity = .8 + Math.sin(t * 3 + o.ph) * .2;
    });
    // meşale, bayrak, tuzak
    flames.forEach(f => { const k = 1 + Math.sin(t * 13 + f.ph) * .12 + Math.sin(t * 7.3 + f.ph * 2) * .1; f.fl.scale.set(k * .95, 1.7 * k, k * .95); f.sp.scale.setScalar(.85 * k + .1); if (f.pl) f.pl.intensity = 7 * (.88 + (k - 1) * 1.4) });
    if (banner) { const p = banner.geometry.attributes.position; for (let n = 0; n < p.count; n++) { const x = bannerBase[n * 3], u = (x + .275) / .55; p.array[n * 3 + 2] = Math.sin(t * 4 - u * 5) * .06 * u } p.needsUpdate = true; banner.geometry.computeVertexNormals(); goalLight.intensity = 2.4 + Math.sin(t * 3) * .6 }
    trapMats.forEach(m => m.emissiveIntensity = .45 + Math.sin(t * 3) * .25);
    if (runeMat) runeMat.opacity = .55 + Math.sin(t * 2.4) * .25;
    for (let b = bursts.length - 1; b >= 0; b--) { const o = bursts[b]; o.t += dt; const a = o.p.geometry.attributes.position; for (let k = 0; k < o.vel.length; k++) { const v = o.vel[k]; v[1] -= 5 * dt; a.array[k * 3] += v[0] * dt; a.array[k * 3 + 1] = Math.max(.02, a.array[k * 3 + 1] + v[1] * dt); a.array[k * 3 + 2] += v[2] * dt } a.needsUpdate = true; o.p.material.opacity = Math.max(0, 1 - o.t / .8); if (o.t > .8) { scene.remove(o.p); o.p.geometry.dispose(); o.p.material.dispose(); bursts.splice(b, 1) } }
    // kamera: büyük haritalarda kahramanı izler
    const hw = Math.min(W, MAXWIN) / 2, hh = Math.min(H, MAXWIN) / 2, cx = Math.max(-W / 2 + hw, Math.min(W / 2 - hw, hx)), cz = Math.max(-H / 2 + hh, Math.min(H / 2 - hh, hz));
    if (snap) tgt.set(cx, 0, cz); else tgt.x += (cx - tgt.x) * Math.min(1, dt * 4), tgt.z += (cz - tgt.z) * Math.min(1, dt * 4);
    const sx = Math.sin(t * .35) * .22, sz = Math.cos(t * .27) * .1;
    camera.position.set(tgt.x + sx, tgt.y + Math.sin(EL) * dist, tgt.z + Math.cos(EL) * dist + sz); camera.lookAt(tgt.x, .15, tgt.z);
    snap = false;
    renderer.render(scene, camera);
  }
  resize(); raf = requestAnimationFrame(frame);

  return {
    show(lv, s, fx, fy) { if (lv !== L) setLevel(lv); st = { x: fx, y: fy, d: s.d, olu: s.olu, gems: new Set(s.gems) } },
    snap() { snap = true }, resize,
    destroy() { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); dispose(scene); renderer.dispose() }
  };
}
