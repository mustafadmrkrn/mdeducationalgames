/* mBot simülasyon motoru: fizik, sensörler, çizgi / engel / sumo sahaları, rakip yapay zekâ */
(function (root) {
  'use strict';
  var DEG = Math.PI / 180, TAU = Math.PI * 2;
  var BOT = { R: 6.2, W: 9.6, speed: 0.32, senF: 5.2, senS: 1.0, usF: 5.6 };
  var DT = 1 / 120;

  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function segDist(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t; var cx = ax + t * dx, cy = ay + t * dy; return Math.hypot(px - cx, py - cy);
  }
  function normA(a) { a = a % TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; }

  /* ---------- ray casting ---------- */
  function rayRect(ox, oy, dx, dy, r) {
    var tmin = 0, tmax = 1e9;
    if (Math.abs(dx) < 1e-9) { if (ox < r.x || ox > r.x + r.w) return Infinity; }
    else { var t1 = (r.x - ox) / dx, t2 = (r.x + r.w - ox) / dx; if (t1 > t2) { var s = t1; t1 = t2; t2 = s; } tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); }
    if (Math.abs(dy) < 1e-9) { if (oy < r.y || oy > r.y + r.h) return Infinity; }
    else { var u1 = (r.y - oy) / dy, u2 = (r.y + r.h - oy) / dy; if (u1 > u2) { var s2 = u1; u1 = u2; u2 = s2; } tmin = Math.max(tmin, u1); tmax = Math.min(tmax, u2); }
    return tmin <= tmax ? tmin : Infinity;
  }
  function rayCircle(ox, oy, dx, dy, cx, cy, r) {
    var fx = ox - cx, fy = oy - cy, b = fx * dx + fy * dy, c = fx * fx + fy * fy - r * r, d = b * b - c;
    if (d < 0) return Infinity; var t = -b - Math.sqrt(d); return t >= 0 ? t : Infinity;
  }

  /* ---------- pist üretimi ---------- */
  function catmull(P, per) {
    var out = [], n = P.length;
    for (var i = 0; i < n; i++) {
      var p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
      for (var k = 0; k < per; k++) {
        var t = k / per, t2 = t * t, t3 = t2 * t;
        out.push([0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]);
      }
    }
    return out;
  }
  function roundedPoly(V, r) {
    var out = [], n = V.length;
    for (var i = 0; i < n; i++) {
      var A = V[(i - 1 + n) % n], B = V[i], C = V[(i + 1) % n];
      var ux = A[0] - B[0], uy = A[1] - B[1], ul = Math.hypot(ux, uy), vx = C[0] - B[0], vy = C[1] - B[1], vl = Math.hypot(vx, vy);
      ux /= ul; uy /= ul; vx /= vl; vy /= vl;
      var s = [B[0] + ux * r, B[1] + uy * r], e = [B[0] + vx * r, B[1] + vy * r];
      for (var k = 0; k <= 10; k++) {
        var t = k / 10, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t;
        out.push([a * s[0] + b * B[0] + c * e[0], a * s[1] + b * B[1] + c * e[1]]);
      }
    }
    return out;
  }
  function resample(P, step) {
    var pts = P.concat([P[0]]), L = [0], i;
    for (i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    var total = L[L.length - 1], n = Math.round(total / step), out = [], j = 1;
    for (i = 0; i < n; i++) {
      var d = i * total / n; while (j < L.length - 1 && L[j] < d) j++;
      var f = (d - L[j - 1]) / (L[j] - L[j - 1] || 1);
      out.push([pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * f, pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * f]);
    }
    return out;
  }
  function ellipsePts(cx, cy, a, b, n) { var o = []; for (var i = 0; i < n; i++) { var t = i / n * TAU; o.push([cx + a * Math.cos(t), cy + b * Math.sin(t)]); } return o; }

  /* ---------- BÖLÜMLER ---------- */
  var REF_LINE = "import mbot\n\nson = 1\nwhile True:\n    sol = mbot.line_left()\n    sag = mbot.line_right()\n    if sol and sag:\n        mbot.forward(%S%)\n    elif sol:\n        mbot.drive(%A%, %B%)\n        son = -1\n    elif sag:\n        mbot.drive(%B%, %A%)\n        son = 1\n    else:\n        if son > 0:\n            mbot.drive(%B%, -%A%)\n        else:\n            mbot.drive(-%A%, %B%)\n";
  function refLine(s, a, b) { return REF_LINE.replace(/%S%/g, s).replace(/%A%/g, a).replace(/%B%/g, b); }
  var REF_SUMO = "import mbot\n\nwhile True:\n    if (not mbot.line_left()) or (not mbot.line_right()):\n        mbot.backward(70, 350)\n        mbot.turn_right(60, 300)\n    elif mbot.distance() < 50:\n        mbot.forward(100)\n    else:\n        mbot.turn_right(35)\n";

  var LEVELS = {
    line: [
      { id: 'c1', name: 'Oval Pist', task: 'Çizgiyi takip ederek <b>bir tam tur</b> at. Çizgi sensörleri çizgiyi (siyah) görünce motorları ayarla.', tl: 70, t3: 40, t2: 55,
        track: function () { return resample(catmull(ellipsePts(100, 65, 72, 36, 16), 14), 1); }, hw: 1.25, size: [200, 130],
        hints: ['İki sensör de siyahı görüyorsa <b>düz</b> git.', 'Sadece sol sensör siyahı görüyorsa çizgi soldadır: <b>sola</b> dön (sol motoru yavaşlat).', 'İkisi de çizgiyi göremiyorsa son gördüğün yöne doğru dön.'],
        ref: refLine(32, 6, 38), gain: 'Sensör okuma ve koşul (if)' },
      { id: 'c2', name: 'Fasulye Pist', task: 'Bu pistte virajlar daha dar. Hız ve dönüş miktarını dengele!', tl: 80, t3: 48, t2: 65,
        track: function () { return resample(catmull([[30, 66], [45, 100], [85, 108], [118, 90], [160, 100], [176, 66], [150, 36], [112, 50], [80, 26], [44, 30]], 14), 1); }, hw: 1.25, size: [200, 130],
        hints: ['Dar virajda yavaşla: düz giderken hızlı, dönerken yavaş.', 'Dönüşte bir motoru durdurmak yerine ters çevirmek daha keskin döndürür.', 'Çizgiyi kaybedersen son gördüğün tarafa dön.'],
        ref: refLine(30, 4, 36), gain: 'Hız ve dönüş dengesi' },
      { id: 'c3', name: 'S Virajı', task: 'Ard arda sağ-sol virajlar. Çizgiyi kaybetmeden turu tamamla.', tl: 90, t3: 55, t2: 75,
        track: function () { return resample(catmull([[28, 40], [68, 22], [108, 42], [148, 22], [180, 52], [150, 96], [110, 108], [70, 90], [38, 108], [18, 78]], 14), 1); }, hw: 1.25, size: [200, 130],
        hints: ['Bir önceki dönüş yönünü bir değişkende sakla.', 'Çizgiyi kaybettiğinde saklanan yöne dön.', 'Düz giderken hızı artırırsan süre kısalır.'],
        ref: refLine(30, 4, 36), gain: 'Değişken ve durum hatırlama' },
      { id: 'c4', name: 'Keskin Dönüşler', task: 'Dik köşeler! Sensörler çizgiyi kaybedince robot yerinde dönerek çizgiyi aramalı.', tl: 110, t3: 70, t2: 90,
        track: function () { return resample(roundedPoly([[28, 24], [172, 24], [172, 62], [118, 62], [118, 104], [60, 104], [60, 62], [28, 62]], 10), 1); }, hw: 1.25, size: [200, 130],
        hints: ['Dik köşede iki sensör de beyazı görür: arama dönüşü başlat.', 'Aramada son gördüğün çizgi tarafına doğru yerinde dön.', 'Köşede yavaşla; hızlı gelirsen çizgiyi aşarsın.'],
        ref: refLine(24, 0, 30), gain: 'Arama algoritması (hata kurtarma)' }
    ],
    obstacle: [
      { id: 'o1', name: 'Tek Engel', task: 'Önünde bir kutu var. Ultrasonik sensörle kutuyu fark et, çarpmadan çevresinden dolaşıp <b>yeşil alana</b> ulaş.', tl: 40, t3: 16, t2: 26, size: [200, 120],
        start: [16, 60, 0], goal: { x: 150, y: 0, w: 50, h: 120 }, obs: [{ x: 80, y: 40, w: 20, h: 40 }],
        hints: ['mbot.distance() ile önündeki uzaklığı ölç (cm).', 'Uzaklık 28’den küçükse sola 90° dön (mbot.turn_angle(-90)), biraz ilerle, sağa 90° dön.', 'Kutu yanında kalmasın: yeterince ilerlemeden geri dönme!'],
        ref: "import mbot\n\nwhile True:\n    if mbot.distance() < 28:\n        mbot.turn_angle(-90)\n        mbot.forward(50, 2300)\n        mbot.turn_angle(90)\n        mbot.forward(50, 3500)\n    else:\n        mbot.forward(50)\n", gain: 'Ultrasonik sensör ve koşul' },
      { id: 'o2', name: 'Slalom', task: 'Sırayla duran üç engelin arasından kıvrıl ve yeşil alana ulaş.', tl: 50, t3: 22, t2: 35, size: [200, 120],
        start: [14, 60, 0], goal: { x: 176, y: 0, w: 24, h: 120 }, obs: [{ x: 52, y: 30, w: 14, h: 90 }, { x: 96, y: 0, w: 14, h: 90 }, { x: 140, y: 30, w: 14, h: 90 }],
        hints: ['Her engelde farklı yöne dönmen gerekecek.', 'Sol-sağ dönüşü sırayla yapmak için bir sayaç değişkeni kullan.', 'Ya da açıyla dönüş: mbot.turn_angle(45).'],
        ref: "import mbot\n\ndef gec(yon, uzun):\n    while mbot.distance() > 20:\n        mbot.forward(50)\n    mbot.turn_angle(90 * yon)\n    mbot.forward(50, uzun)\n    mbot.turn_angle(-90 * yon)\n    mbot.forward(50, 3000)\n\ngec(1, 3000)\ngec(-1, 5500)\ngec(1, 5000)\nmbot.forward(50, 4000)\n", gain: 'Değişken ile yön değiştirme' },
      { id: 'o3', name: 'Dar Geçit', task: 'Duvarda sadece dar bir geçit var. Robot açıyla dönüp süreyle ilerleyerek geçide girip yeşil alana ulaşmalı.', tl: 60, t3: 28, t2: 42, size: [200, 120],
        start: [16, 92, 0], goal: { x: 172, y: 0, w: 28, h: 120 }, obs: [{ x: 90, y: 0, w: 10, h: 26 }, { x: 90, y: 56, w: 10, h: 64 }],
        hints: ['Geçit aşağıda: önce sağa 90° dön (güneye).', 'Hız 50 iken yaklaşık 16 cm/sn gidersin: 50 cm için ~3 sn.', 'Geçide hizalan, sola 90° dön ve ilerle.'],
        ref: "import mbot\n\nmbot.turn_angle(90)\nmbot.forward(50, 3200)\nmbot.turn_angle(-90)\nmbot.forward(50, 10000)\n", gain: 'Açı ve süre hesabı' },
      { id: 'o4', name: 'Labirent', task: 'Uzun duvarların uçlarından dolaş: yukarı, aşağı, yukarı… Sonunda yeşil alana ulaş.', tl: 90, t3: 52, t2: 70, size: [200, 120],
        start: [14, 40, 0], goal: { x: 182, y: 0, w: 18, h: 120 }, obs: [{ x: 50, y: 0, w: 8, h: 80 }, { x: 110, y: 40, w: 8, h: 80 }, { x: 160, y: 0, w: 8, h: 80 }],
        hints: ['Önce duvara kadar ilerle (mbot.distance() ile).', 'Her duvarın ucuna kadar dön-ilerle-dön adımlarını sıralı yap.', 'Tekrar eden adımları fonksiyon (def) yap.'],
        ref: "import mbot\n\ndef git(ms):\n    mbot.forward(50, ms)\n\nwhile mbot.distance() > 16:\n    mbot.forward(50)\nmbot.stop()\nmbot.turn_angle(-90)\ngit(3300)\nmbot.turn_angle(90)\ngit(4100)\nmbot.turn_angle(90)\ngit(4000)\nmbot.turn_angle(-90)\ngit(2900)\nmbot.turn_angle(-90)\ngit(4000)\nmbot.turn_angle(90)\ngit(4000)\n", gain: 'Fonksiyon ve dizi (sıralı) program' }
    ],
    sumo: [
      { id: 's1', name: 'Çırak', task: 'Rakibi <b>ringin dışına it</b>! Siyah ringin beyaz kenarına sen çıkmamalısın. Çizgi sensörü beyazı görürse geri dön.', tl: 60, t3: 20, t2: 40, size: [110, 110], R: 42,
        opp: { name: 'Çırak', speed: 28, detect: 0, spin: 0, charge: 0 }, seed: 11,
        hints: ['Sensörler siyah ringde <b>siyah</b> okur. Beyaz görürsen kenardasın!', 'Rakibi bulana kadar yerinde dön, bulunca tam hızla it.', 'Kenar kontrolü her zaman en üstte (önce) olsun.'],
        ref: REF_SUMO, gain: 'Öncelikli koşullar (kenar > saldırı)' },
      { id: 's2', name: 'Savaşçı', task: 'Bu rakip seni arar ve üstüne gelir. Sakin dur, kenarı kolla ve onu yana kaydır.', tl: 60, t3: 25, t2: 45, size: [110, 110], R: 42,
        opp: { name: 'Savaşçı', speed: 70, detect: 45, spin: 35, charge: 70 }, seed: 5,
        hints: ['Geri kaçmak yerine açıyla yana çekilip rakibin kendi kendine çıkmasını bekle.', 'Rakibi gördüğünde tam gaz it.', 'Kenar algılayınca yön değiştirirken rastgele sayı kullanabilirsin.'],
        ref: REF_SUMO, gain: 'Strateji ve savunma' },
      { id: 's3', name: 'Usta', task: 'Hızlı ve güçlü bir rakip. Kenar sensörünü ve hızını iyi kullan!', tl: 60, t3: 30, t2: 50, size: [110, 110], R: 42,
        opp: { name: 'Usta', speed: 100, detect: 60, spin: 55, charge: 86 }, seed: 3,
        hints: ['Daha önce görmek için daha uzak mesafe algıla (distance < 60).', 'Çarpışmadan önce yönünü rakibe çevir.', 'Kenardan geri dönerken rakibin yönüne bak.'],
        ref: REF_SUMO, gain: 'Hızlı karar verme' },
      { id: 's4', name: 'Matador', task: 'Bu rakip saldırını savuşturup yana çekilir. Sabırlı ol, kenara itmeden önce hizalan!', tl: 70, t3: 35, t2: 55, size: [110, 110], R: 42,
        opp: { name: 'Matador', speed: 100, detect: 60, spin: 60, charge: 92, dodge: true }, seed: 9,
        hints: ['Rakip son anda yana kayıyor: ona doğru hızlı ama kontrollü ilerle.', 'Çarpışmadan önce 15 cm kala yavaşla, sonra tam gaz it.', 'Kendini kenara taşımamak için sürekli kenar kontrolü yap.'],
        ref: REF_SUMO, gain: 'Gelişmiş rakip stratejisi' }
    ]
  };

  /* ---------- DÜNYA ---------- */
  function World(def, mode) {
    var W = this;
    W.mode = mode; W.def = def; W.t = 0; W.steps = 0; W.status = 'ready'; W.reason = ''; W.endT = 0;
    W.size = def.size; W.rand = rng(def.seed || 1); W.events = [];
    W.bot = { x: 0, y: 0, th: 0, vl: 0, vr: 0, tl: 0, tr: 0, led: [0, 0, 0], trail: [], fall: 0, alive: true };
    W.opp = null; W.obs = def.obs || []; W.goal = def.goal || null; W.track = null; W.ring = null;
    W.countdown = 0; W.off = 0; W.progress = 0; W.prevIdx = 0; W.cache = { step: -1 };
    W.beep = null; W.stats = { maxOff: 0 };
    if (mode === 'line' && def.bmp) {
      W.bmp = def.bmp; W.fin = def.fin; W.bot.x = def.start[0]; W.bot.y = def.start[1]; W.bot.th = def.start[2] * DEG;
      W.armed = false; W.trip = 0; W.px = W.bot.x; W.py = W.bot.y; W.nearD = 0;
    } else if (mode === 'line') {
      var P = def.track(); W.track = { pts: P, n: P.length, hw: def.hw };
      var a = P[0], b = P[1]; W.bot.x = a[0]; W.bot.y = a[1]; W.bot.th = Math.atan2(b[1] - a[1], b[0] - a[0]);
    } else if (mode === 'obstacle') {
      W.bot.x = def.start[0]; W.bot.y = def.start[1]; W.bot.th = def.start[2] * DEG;
    } else {
      var cx = def.size[0] / 2, cy = def.size[1] / 2; W.ring = { cx: cx, cy: cy, R: def.R, band: 3.2 };
      W.bot.x = cx - 24; W.bot.y = cy; W.bot.th = 0;
      W.opp = { x: cx + 24, y: cy, th: Math.PI, vl: 0, vr: 0, tl: 0, tr: 0, fall: 0, alive: true, trail: [], ai: new OppAI(def.opp, W) };
      W.countdown = 2.0;
    }
    W.progMax = W.track ? W.track.n : 0;
  }
  World.prototype.floorBlack = function (x, y) {
    var W = this;
    if (W.bmp) { var B = W.bmp, c = Math.floor(x * B.res), r = Math.floor((W.size[1] - y) * B.res); return c >= 0 && r >= 0 && c < B.w && r < B.h && B.d[r * B.w + c] === 1; }
    if (W.mode === 'line') {
      var P = W.track.pts, n = W.track.n, hw = W.track.hw, i, a, b;
      // hızlı ön eleme
      for (i = 0; i < n; i++) { a = P[i]; b = P[(i + 1) % n]; if (Math.abs(a[0] - x) > 3 || Math.abs(a[1] - y) > 3) continue; if (segDist(x, y, a[0], a[1], b[0], b[1]) <= hw) return true; }
      return false;
    }
    if (W.mode === 'sumo') { var r = Math.hypot(x - W.ring.cx, y - W.ring.cy); return r < W.ring.R - W.ring.band; }
    return false;
  };
  World.prototype.senPos = function (b, side) {
    var c = Math.cos(b.th), s = Math.sin(b.th);
    return [b.x + c * BOT.senF - s * side, b.y + s * BOT.senF + c * side];
  };
  World.prototype.lineSense = function (b, side) { var p = this.senPos(b, side); return this.floorBlack(p[0], p[1]); };
  World.prototype.rayDist = function (b, other) {
    var W = this, best = 400, angs = [-12, -6, 0, 6, 12];
    var ox = b.x + Math.cos(b.th) * BOT.usF, oy = b.y + Math.sin(b.th) * BOT.usF;
    for (var k = 0; k < angs.length; k++) {
      var a = b.th + angs[k] * DEG, dx = Math.cos(a), dy = Math.sin(a), d = best;
      if (W.mode !== 'sumo') {
        var walls = [{ x: -1, y: -1, w: 1, h: W.size[1] + 2 }, { x: W.size[0], y: -1, w: 1, h: W.size[1] + 2 }, { x: -1, y: -1, w: W.size[0] + 2, h: 1 }, { x: -1, y: W.size[1], w: W.size[0] + 2, h: 1 }];
        for (var i = 0; i < walls.length; i++) d = Math.min(d, rayRect(ox, oy, dx, dy, walls[i]));
        for (var j = 0; j < W.obs.length; j++) d = Math.min(d, rayRect(ox, oy, dx, dy, W.obs[j]));
      }
      if (other && other.alive) d = Math.min(d, rayCircle(ox, oy, dx, dy, other.x, other.y, BOT.R));
      if (d < best) best = d;
    }
    return best;
  };
  World.prototype.sense = function () {
    var W = this, c = W.cache; if (c.step === W.steps) return c;
    c.step = W.steps; var b = W.bot;
    c.l = W.lineSense(b, BOT.senS); c.r = W.lineSense(b, -BOT.senS);
    var d = W.rayDist(b, W.opp); c.d = d >= 400 ? 400 : Math.max(3, Math.round(d * 10) / 10);
    return c;
  };
  World.prototype.setMotors = function (b, l, r) { b.tl = clamp(l, -100, 100); b.tr = clamp(r, -100, 100); };

  World.prototype.nearestTrack = function () {
    var W = this, P = W.track.pts, n = W.track.n, b = W.bot, best = 1e9, bi = 0, i, d;
    for (i = 0; i < n; i++) {
      var a = P[i]; if (Math.abs(a[0] - b.x) > 40 || Math.abs(a[1] - b.y) > 40) continue;
      d = Math.hypot(a[0] - b.x, a[1] - b.y); if (d < best) { best = d; bi = i; }
    }
    return { i: bi, d: best };
  };

  function stepBody(b, dt) {
    var k = Math.min(1, dt / 0.07), K = BOT.speed;
    b.vl += (b.tl * K - b.vl) * k; b.vr += (b.tr * K - b.vr) * k;
    var v = (b.vl + b.vr) / 2, w = (b.vr - b.vl) / BOT.W;
    b.th += w * dt; b.x += Math.cos(b.th) * v * dt; b.y += Math.sin(b.th) * v * dt;
  }

  World.prototype.finish = function (status, reason) {
    if (this.status === 'running' || this.status === 'ready') { this.status = status; this.reason = reason; this.endT = this.t; this.bot.tl = this.bot.tr = 0; if (this.opp) this.opp.tl = this.opp.tr = 0; }
  };

  World.prototype.step = function (dt) {
    var W = this, b = W.bot, def = W.def;
    if (W.status !== 'running') return;
    W.t += dt; W.steps++;
    if (W.countdown > 0) { W.countdown -= dt; b.tl = b.tr = 0; }
    var locked = W.countdown > 0;
    if (locked) { b.vl = b.vr = 0; }
    else if (b.alive) stepBody(b, dt);
    if (W.steps % 12 === 0) { var tr = b.trail; tr.push([b.x, b.y]); if (tr.length > 900) tr.shift(); }
    if (W.mode === 'line') {
      var bw = BOT.R; if (b.x < bw) b.x = bw; if (b.y < bw) b.y = bw; if (b.x > W.size[0] - bw) b.x = W.size[0] - bw; if (b.y > W.size[1] - bw) b.y = W.size[1] - bw;
      if (W.bmp) {
        if (W.steps % 6 === 0) { var near = 99, q, ang, rr; for (rr = 0; rr <= 8 && near === 99; rr += 2) for (q = 0; q < (rr ? 12 : 1); q++) { ang = q * TAU / 12; if (W.floorBlack(b.x + Math.cos(ang) * rr, b.y + Math.sin(ang) * rr)) { near = rr; break; } } W.nearD = near; }
        if (W.nearD > 8) W.off += dt; else W.off = 0;
        W.trip += Math.hypot(b.x - W.px, b.y - W.py); W.px = b.x; W.py = b.y;
        var df = Math.hypot(b.x - W.fin[0], b.y - W.fin[1]); W.dFin = df;
        if (df > Math.max(40, W.fin[2] * 3)) W.armed = true;
        if (W.armed && df <= W.fin[2]) W.finish('won', 'Bitiş çizgisine ulaştın!');
        else if (W.off > 2.5) W.finish('lost', 'Çizgiyi kaybettin.');
        else if (W.t > def.tl) W.finish('lost', 'Süre doldu.');
        return;
      }
      var nn = W.nearestTrack(), N = W.track.n;
      if (nn.d < 9) { var dl = nn.i - W.prevIdx; if (dl > N / 2) dl -= N; if (dl < -N / 2) dl += N; if (Math.abs(dl) < 30) { W.progress += dl; W.prevIdx = nn.i; } else W.prevIdx = nn.i; }
      if (nn.d > 8) W.off += dt; else W.off = 0;
      W.stats.maxOff = Math.max(W.stats.maxOff, nn.d); W.nearD = nn.d;
      if (W.progress >= N - 4) W.finish('won', 'Tur tamamlandı!');
      else if (W.off > 2.5) W.finish('lost', 'Çizgiyi kaybettin.');
      else if (W.t > def.tl) W.finish('lost', 'Süre doldu.');
    } else if (W.mode === 'obstacle') {
      var r = BOT.R, hit = false, rects = W.obs.concat([{ x: -50, y: -50, w: 50, h: W.size[1] + 100 }, { x: W.size[0], y: -50, w: 50, h: W.size[1] + 100 }, { x: -50, y: -50, w: W.size[0] + 100, h: 50 }, { x: -50, y: W.size[1], w: W.size[0] + 100, h: 50 }]);
      for (var i = 0; i < rects.length; i++) {
        var q = rects[i], cx = clamp(b.x, q.x, q.x + q.w), cy = clamp(b.y, q.y, q.y + q.h);
        if (Math.hypot(b.x - cx, b.y - cy) < r - 0.4) { hit = true; W.hitAt = [cx, cy]; break; }
      }
      if (W.goal && b.x >= W.goal.x && b.x <= W.goal.x + W.goal.w && b.y >= W.goal.y && b.y <= W.goal.y + W.goal.h) W.finish('won', 'Hedefe ulaştın!');
      else if (hit) W.finish('lost', 'Bir engele çarptın!');
      else if (W.t > def.tl) W.finish('lost', 'Süre doldu.');
    } else {
      var o = W.opp, ring = W.ring;
      if (!locked && o.alive) { o.ai.update(dt); stepBody(o, dt); }
      if (W.steps % 12 === 0) { o.trail.push([o.x, o.y]); if (o.trail.length > 900) o.trail.shift(); }
      // temas
      if (b.alive && o.alive) {
        var dx = o.x - b.x, dy = o.y - b.y, d = Math.hypot(dx, dy), min = 2 * BOT.R;
        if (d < min && d > 1e-6) {
          var nx = dx / d, ny = dy / d, pen = min - d;
          var tb = Math.max(0, (Math.cos(b.th) * (b.vl + b.vr) / 2) * nx + (Math.sin(b.th) * (b.vl + b.vr) / 2) * ny);
          var to = Math.max(0, -((Math.cos(o.th) * (o.vl + o.vr) / 2) * nx + (Math.sin(o.th) * (o.vl + o.vr) / 2) * ny));
          var wb = (to + 0.8) / (tb + to + 1.6), wo = 1 - wb;
          b.x -= nx * pen * wb; b.y -= ny * pen * wb; o.x += nx * pen * wo; o.y += ny * pen * wo;
          // yana itilme: dönme
          var cb = Math.cos(b.th) * ny - Math.sin(b.th) * nx, co = Math.cos(o.th) * (-ny) - Math.sin(o.th) * (-nx);
          b.th += cb * to * 0.004 * pen; o.th += co * tb * 0.004 * pen;
          W.contact = W.t;
        }
      }
      var db = Math.hypot(b.x - ring.cx, b.y - ring.cy), dO = Math.hypot(o.x - ring.cx, o.y - ring.cy);
      if (b.alive && db > ring.R) { b.alive = false; b.fall = W.t; }
      if (o.alive && dO > ring.R) { o.alive = false; o.fall = W.t; }
      if (!b.alive) W.finish('lost', 'Ringden düştün!');
      else if (!o.alive) W.finish('won', 'Rakip ringden düştü!');
      else if (W.t > def.tl) W.finish('draw', 'Süre doldu: berabere.');
    }
  };

  /* ---------- RAKİP YAPAY ZEKÂ ---------- */
  function OppAI(cfg, world) { this.cfg = cfg; this.w = world; this.mode = 'search'; this.until = 0; this.dir = 1; this.r = rng(cfg.speed * 7 + 3); }
  OppAI.prototype.update = function (dt) {
    var W = this.w, o = W.opp, c = this.cfg, t = W.t, self = this;
    var l = W.lineSense(o, BOT.senS), r = W.lineSense(o, -BOT.senS);
    var dist = c.detect ? W.rayDist(o, W.bot) : 400;
    var sp = c.speed;
    if (this.mode === 'back' && t < this.until) { W.setMotors(o, -sp * 0.7, -sp * 0.7); return; }
    if (this.mode === 'back') { this.mode = 'turn'; this.until = t + 0.35 + this.r() * 0.3; this.dir = this.r() < 0.5 ? 1 : -1; }
    if (this.mode === 'turn' && t < this.until) { W.setMotors(o, sp * 0.5 * this.dir, -sp * 0.5 * this.dir); return; }
    if (this.mode === 'turn') this.mode = 'search';
    if (this.mode === 'dodge' && t < this.until) { W.setMotors(o, this.dodgeL, this.dodgeR); return; }
    if (this.mode === 'dodge') { this.mode = 'search'; }
    if (!l || !r) { this.mode = 'back'; this.until = t + 0.45; return; }
    if (c.detect && dist < c.detect) {
      if (c.dodge && dist < 17 && dist > 9 && t > (this.nextDodge || 0) && this.r() < 0.5) {
        this.mode = 'dodge'; this.until = t + 0.55; var s = this.r() < 0.5 ? 1 : -1;
        this.dodgeL = s > 0 ? 100 : -20; this.dodgeR = s > 0 ? -20 : 100; this.nextDodge = t + 2.2; return;
      }
      W.setMotors(o, c.charge, c.charge); return;
    }
    if (c.spin) { W.setMotors(o, c.spin * this.dir, -c.spin * this.dir); if (this.r() < 0.003) this.dir = -this.dir; return; }
    W.setMotors(o, sp, sp);
  };

  /* ---------- Python API ---------- */
  function makeAPI(world, hooks) {
    hooks = hooks || {};
    var b = world.bot;
    function sp(v, name) { if (typeof v !== 'number') throw new root.PyRun.PyError('Tür hatası', name + '() hız olarak sayı ister'); return clamp(v, -100, 100); }
    function* timed(ms) { if (typeof ms === 'number' && ms > 0) { yield { sleep: ms }; b.tl = b.tr = 0; } }
    function drive(l, r, ms) { world.setMotors(b, l, r); return ms === undefined ? null : timed(ms); }
    var M = { __mod: 'mbot' };
    M.forward = function (s, ms) { s = sp(s, 'forward'); return drive(s, s, ms); };
    M.backward = function (s, ms) { s = sp(s, 'backward'); return drive(-s, -s, ms); };
    M.turn_left = function (s, ms) { s = sp(s, 'turn_left'); return drive(-s, s, ms); };
    M.turn_right = function (s, ms) { s = sp(s, 'turn_right'); return drive(s, -s, ms); };
    M.drive = function (l, r, ms) { return drive(sp(l, 'drive'), sp(r, 'drive'), ms); };
    M.stop = function () { world.setMotors(b, 0, 0); return null; };
    M.distance = function () { return world.sense().d; };
    M.line_left = function () { return world.sense().l; };
    M.line_right = function () { return world.sense().r; };
    M.time = function () { return Math.round(world.t * 1000); };
    M.wait = function* (ms) { yield { sleep: Math.max(0, ms) }; };
    M.led = function (r, g, bl) {
      if (typeof r === 'string') { var cmap = { red: [255, 40, 40], green: [40, 220, 90], blue: [60, 120, 255], yellow: [255, 220, 40], white: [255, 255, 255], off: [0, 0, 0], purple: [180, 80, 255], orange: [255, 140, 30] }; var c = cmap[r.toLowerCase()] || [0, 0, 0]; r = c[0]; g = c[1]; bl = c[2]; }
      b.led = [clamp(r | 0, 0, 255), clamp(g | 0, 0, 255), clamp(bl | 0, 0, 255)]; return null;
    };
    M.beep = function* (freq, ms) { ms = ms === undefined ? 200 : ms; if (hooks.beep) hooks.beep(freq || 440, ms); yield { sleep: ms }; };
    M.turn_angle = function* (deg) {
      if (typeof deg !== 'number') throw new root.PyRun.PyError('Tür hatası', 'turn_angle() açı olarak sayı ister');
      var target = b.th - deg * DEG;
      for (var round = 0; round < 4; round++) {
        var guard = 0;
        for (;;) {
          var err = normA(target - b.th), a = Math.abs(err);
          if (a < 0.02) break;
          var m = clamp(7 + a * 70, 7, 55);
          if (err > 0) world.setMotors(b, -m, m); else world.setMotors(b, m, -m);
          yield { tick: 1 };
          if (++guard > 120 * 15) break;
        }
        world.setMotors(b, 0, 0);
        yield { sleep: 140 };
        if (Math.abs(normA(target - b.th)) < 0.03) break;
      }
    };
    var T = { __mod: 'time' };
    T.sleep = function* (s) { yield { sleep: Math.max(0, s * 1000) }; };
    T.time = function () { return world.t; };
    T.ticks_ms = function () { return Math.round(world.t * 1000); };
    var Mth = { __mod: 'math', pi: Math.PI, e: Math.E, sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2, log: Math.log, log10: Math.log10, exp: Math.exp, pow: Math.pow, fabs: Math.abs, floor: Math.floor, ceil: Math.ceil, radians: function (x) { return x * DEG; }, degrees: function (x) { return x / DEG; } };
    var R = {
      __mod: 'random', random: Math.random,
      randint: function (a, bb) { a = Math.ceil(a); bb = Math.floor(bb); return a + Math.floor(Math.random() * (bb - a + 1)); },
      choice: function (arr) { return arr[Math.floor(Math.random() * arr.length)]; },
      uniform: function (a, bb) { return a + Math.random() * (bb - a); }
    };
    /* ---------- mBot2 / CyberPi uyumluluğu (cyberpi, mbot2, mbuild) ---------- */
    var QL = ['L2', 'L1', 'R1', 'R2'], QS = [2.0, 0.7, -0.7, -2.0], QO = [60, 20, -20, -60], qc = { step: -1, q: [false, false, false, false] };
    function quad() {
      world.quadUsed = true;
      if (qc.step !== world.steps) { qc.step = world.steps; for (var i = 0; i < 4; i++) qc.q[i] = world.lineSense(b, QS[i]); }
      return qc.q;
    }
    function noop() { return null; } noop.__fn = 1;
    function loose(name) { /* bilinmeyen her komut sessizce yok sayılır (ekran, LED, ses…) */
      var o = { __mod: name };
      return new Proxy(o, { get: function (t, k) { if (k in t) return t[k]; if (typeof k !== 'string') return undefined; return noop; } });
    }
    var mb2 = { __mod: 'mbot2' };
    var pw = function (name, v) { if (typeof v !== 'number') throw new root.PyRun.PyError('Tür hatası', name + '() sayı ister'); return clamp(v, -100, 100); };
    mb2.drive_power = function (l, r) { return drive(pw('drive_power', l), -pw('drive_power', r)); };
    mb2.drive_speed = function (l, r) { return drive(clamp(l / 2, -100, 100), clamp(-r / 2, -100, 100)); };
    mb2.forward = function (s, t) { s = pw('forward', s === undefined ? 50 : s); return drive(s, s, t === undefined ? undefined : t * 1000); };
    mb2.backward = function (s, t) { s = pw('backward', s === undefined ? 50 : s); return drive(-s, -s, t === undefined ? undefined : t * 1000); };
    mb2.turn_left = function (s, t) { s = pw('turn_left', s === undefined ? 50 : s); return drive(-s, s, t === undefined ? undefined : t * 1000); };
    mb2.turn_right = function (s, t) { s = pw('turn_right', s === undefined ? 50 : s); return drive(s, -s, t === undefined ? undefined : t * 1000); };
    mb2.turn = function (a) { return M.turn_angle(a); };
    mb2.straight = function (cm, s) { s = Math.abs(pw('straight', s === undefined ? 50 : s)) || 50; var dir = cm < 0 ? -1 : 1; return drive(dir * s, dir * s, Math.abs(cm) / (s * BOT.speed) * 1000); };
    mb2.EM_stop = mb2.motor_stop = mb2.stop = function () { world.setMotors(b, 0, 0); return null; };
    var qs = { __mod: 'mbuild.quad_rgb_sensor' };
    qs.get_line_sta = function () { var q = quad(); return (q[0] ? 8 : 0) + (q[1] ? 4 : 0) + (q[2] ? 2 : 0) + (q[3] ? 1 : 0); };
    qs.get_offset_track = function () { var q = quad(), n = 0, sum = 0; for (var i = 0; i < 4; i++) if (q[i]) { n++; sum += QO[i]; } return n && n < 4 ? sum / n : 0; };
    qs.is_line = function (name) { var i = QL.indexOf(String(name).toUpperCase()); if (i < 0) throw new root.PyRun.PyError('Değer hatası', "Sensör adı 'L2', 'L1', 'R1' ya da 'R2' olmalı"); return quad()[i]; };
    var us2 = { __mod: 'mbuild.ultrasonic2' }; us2.get = function () { return world.sense().d; };
    var mbd = { __mod: 'mbuild', quad_rgb_sensor: qs, ultrasonic2: us2 };
    var ctl = { __mod: 'cyberpi.controller' }; ctl.is_press = function (n) { return String(n).toLowerCase() === 'b'; }; ctl.get_count = function () { return 0; };
    var cons = { __mod: 'cyberpi.console' }; cons.print = cons.println = function () { var a = [].slice.call(arguments).map(function (x) { return String(x); }); if (hooks.print) hooks.print(a.join(' ')); return null; }; cons.clear = noop;
    var tm = { __mod: 'cyberpi.timer' }; tm.get = function () { return world.t; }; tm.reset = noop;
    var cp = { __mod: 'cyberpi', display: loose('cyberpi.display'), led: loose('cyberpi.led'), audio: loose('cyberpi.audio'), controller: ctl, console: cons, timer: tm, quad_rgb_sensor: qs, ultrasonic2: us2 };
    cp.get_battery = function () { return 100; }; cp.reset_time = noop;
    [M, T, Mth, R, mb2, qs, us2, ctl, cons, tm, cp, mbd].forEach(function (m) { for (var k in m) if (typeof m[k] === 'function') m[k].__fn = 1; });
    return { mbot: M, time: T, math: Mth, random: R, mbot2: mb2, mbuild: mbd, cyberpi: cp };
  }

  /* ---------- Başsız çalıştırma (test için) ---------- */
  function runHeadless(def, mode, src, maxT, hooks) {
    var W = new World(def, mode), out = [], r;
    var mods = makeAPI(W, hooks);
    r = new root.PyRun.Runner(src, {}, { modules: mods, print: function (s) { out.push(s); } });
    W.status = 'running';
    var tmax = maxT || def.tl + 2;
    while (W.status === 'running' && W.t < tmax) {
      if (W.countdown <= 0) r.step(W.t * 1000);
      if (r.done && r.error) { W.error = r.error; break; }
      W.step(DT);
    }
    return { world: W, status: W.status, reason: W.reason, t: W.t, error: r.error, out: out, runner: r };
  }

  /* ---------- ÖZEL HARİTA -> def ---------- */
  var OPPS = { cirak: { name: 'Çırak', speed: 28, detect: 0, spin: 0, charge: 0 }, savasci: { name: 'Savaşçı', speed: 70, detect: 45, spin: 35, charge: 70 }, usta: { name: 'Usta', speed: 100, detect: 60, spin: 55, charge: 86 }, matador: { name: 'Matador', speed: 100, detect: 60, spin: 60, charge: 92, dodge: true } };
  function customDef(m, bmp) {
    var d = { id: 'u' + m.id, name: m.name, tl: m.tl || 120, t3: 0, t2: 0, hints: [], custom: true, type: m.type, seed: 7 };
    if (m.type === 'line') {
      d.size = [200, 130]; d.bmp = bmp; d.start = m.start; d.fin = m.fin; d.hw = 1.25;
      d.task = 'Kendi çizdiğin parkur: çizgiyi takip ederek <b>bitiş bölgesine</b> ulaş.'; d.gain = 'Kendi parkurunda algoritma testi'; d.ref = refLine(30, 4, 36);
    } else if (m.type === 'obstacle') {
      d.size = [200, 120]; d.start = m.start; d.goal = m.goal; d.obs = m.obs;
      d.task = 'Kendi hazırladığın engel parkuru: engellere çarpmadan <b>yeşil alana</b> ulaş.'; d.gain = 'Kendi parkurunda algoritma testi'; d.ref = null;
    } else {
      d.size = [110, 110]; d.R = m.R; d.opp = OPPS[m.opp] || OPPS.savasci; d.ref = REF_SUMO;
      d.task = 'Kendi ringin: rakibi <b>ringin dışına it</b>.'; d.gain = 'Kendi parkurunda algoritma testi';
    }
    return d;
  }
  var API = { customDef: customDef, OPPS: OPPS, World: World, LEVELS: LEVELS, makeAPI: makeAPI, runHeadless: runHeadless, BOT: BOT, DT: DT, rng: rng, clamp: clamp };
  if (typeof module === 'object' && module.exports) module.exports = API; else root.MBSim = API;
})(typeof window !== 'undefined' ? window : globalThis);
