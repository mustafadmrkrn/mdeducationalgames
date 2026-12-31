/* Oyununu Çiz: çocukların kâğıda çizdiği bölümleri oynatır.
   Çizimler ve adlar şifrelidir; anahtar yalnızca velilere gönderilen bağlantının # bölümündedir ve sunucuya gitmez. */
(function () {
'use strict';
var $ = function (s) { return document.querySelector(s); }, app = $('#app'), G = $('#g'), AL = $('#oy-al');
var RENK = { mavi: ['#2a6fe0', '#fff', '#cfe3fb'], mor: ['#7b4fd0', '#fff', '#e4d9f8'], sari: ['#ffc928', '#1e2a44', '#fdf0c2'] };
var LISTE = null, KEY = null, ANAHTAR = '', ACIK = '3OXqfklzt2VHGZpPRX98mw', PRE = '', /* ACIK: adsız, herkese açık sürüm */ az = matchMedia('(prefers-reduced-motion:reduce)').matches;
function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
var IK = {
  geri: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4l-8 8 8 8"/></svg>',
  ileri: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4l8 8-8 8"/></svg>',
  yukari: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V5M5 12l7-7 7 7"/></svg>',
  bas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11a8 8 0 1 1 2 6M4 4v7h7"/></svg>',
  ses: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5l5 4v-13l-5 4z" fill="currentColor"/><path d="M16.5 9a4.5 4.500 0 0 1 0 6"/></svg>',
  buyut: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  tik: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  sus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5l5 4v-13l-5 4z" fill="currentColor"/><path d="M17 9.5l4.500 5M21.5 9.500l-4.5 5"/></svg>'
};
function yildizSvg(dolu, i) { return '<svg viewBox="0 0 24 24"' + (dolu ? ' class="p" style="animation-delay:' + (i * .18) + 's"' : '') + '><path d="M12 2.2l3 6.3 6.900.9-5 4.8 1.200 6.9L12 17.8l-6.1 3.300 1.2-6.900-5-4.8 6.900-.9z" fill="' + (dolu ? '#ffc928' : '#e6ebf5') + '" stroke="' + (dolu ? '#c98f00' : '#cfd7e6') + '" stroke-width="1.2" stroke-linejoin="round"/></svg>'; }

/* ---------- şifre çözme ---------- */
function b64(s) { s = atob(s.replace(/-/g, '+').replace(/_/g, '/')); var a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
function hex(b) { return [].map.call(new Uint8Array(b), function (x) { return (x + 256).toString(16).slice(1); }).join(''); }
async function kimlik(ad) { var k = await crypto.subtle.importKey('raw', b64(ANAHTAR), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(ad))).slice(0, 12); }
async function indir(id) {
  var r = await fetch('minik/' + (ANAHTAR === ACIK ? 'acik/' : '') + id + '.bin'); if (!r.ok) throw new Error(r.status === 404 ? 'yok' : 'ag');
  var b = await r.arrayBuffer(), v = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, KEY, b.slice(12));
  var n = new DataView(v).getUint32(0, true), js = JSON.parse(new TextDecoder().decode(new Uint8Array(v, 4, n))), o = 4 + n;
  js.v = js.u.map(function (u) { var q = new Uint8Array(v, o, u); o += u; return q; }); return js;
}
function resim(b) { return new Promise(function (ok, no) { var u = URL.createObjectURL(new Blob([b], { type: 'image/webp' })), i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = u; }); }

/* ---------- tek sayfa: sınıf düğmeleri, öğrenci kutuları, ortada harita ---------- */
function depo(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } return null; }
function mesaj(b, p, tekrar) {
  AL.hidden = true; app.innerHTML = '<div class="msg"><h1>' + b + '</h1><p class="lead">' + p + '</p>' + (tekrar ? '<button class="bb">Yeniden dene</button>' : '<a class="bb" style="display:inline-grid;place-items:center" href="etkilesimli-oyunlar.html">Diğer oyunlara dön</a>') + '</div>';
  if (tekrar) app.querySelector('button').onclick = yol;
}
/* bağlantı yerine 6 haneli kod: akıllı tahtada dokunarak da yazılır */
var kodDinle = null;
function kodEkrani(not) {
  var kod = '', bekle = false; AL.hidden = true;
  app.innerHTML = '<div class="msg kod"><h1>Adlarla aç</h1><p class="lead" id="kd-y" role="status">' + (not || 'Çocukların adlarını görmek için öğretmenin verdiği 6 haneli kodu yazın.') + '</p><div class="hane" aria-hidden="true">' + '<span></span>'.repeat(6) + '</div><div class="tus">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, 'sil'].map(function (n) { return n === '' ? '<span></span>' : '<button data-n="' + n + '">' + (n === 'sil' ? 'Sil' : n) + '</button>'; }).join('') + '</div><button class="bb" id="kd-g">Kodsuz devam et</button></div>';
  $('#kd-g').onclick = function () { if (location.hash) location.hash = ''; else yol(); };
  var H = app.querySelectorAll('.hane span'), Y = $('#kd-y');
  function yaz() { [].forEach.call(H, function (h, i) { h.textContent = kod[i] || ''; h.className = i === kod.length ? 'sira' : ''; }); }
  function bas(n) {
    if (bekle) return; if (n === 'sil') kod = kod.slice(0, -1); else if (kod.length < 6) kod += n; yaz(); if (kod.length < 6 || n === 'sil') return;
    bekle = true; Y.textContent = 'Açılıyor…';
    MDGAuth.rpc('mdg_harita_ac', { p_kod: kod }).then(function (r) {
      if (r.d === 'ok') { var h = '#' + kod; if (location.hash === h) yol(); else location.hash = h; return; }
      bekle = false; kod = ''; yaz(); Y.textContent = r.d === 'bekle' ? 'Çok fazla yanlış deneme oldu. Biraz sonra yeniden deneyin.' : 'Kod yanlış. Yeniden yazın.';
    }).catch(function () { bekle = false; kod = ''; yaz(); Y.textContent = 'Bağlanılamadı. İnterneti kontrol edip yeniden yazın.'; });
  }
  function tus(e) { if (!app.contains(H[0])) return document.removeEventListener('keydown', tus); if (e.ctrlKey || e.metaKey) return; if (/^\d$/.test(e.key)) bas(e.key); else if (e.key === 'Backspace') bas('sil'); }
  document.addEventListener('keydown', tus); kodDinle = function () { document.removeEventListener('keydown', tus); }; [].forEach.call(app.querySelectorAll('[data-n]'), function (b) { b.onclick = function () { bas(b.dataset.n); }; }); yaz();
}
var SIN = '', SEC = -1, ilkKart = true, YZ = {}; try { YZ = JSON.parse(depo('minik_yildiz') || '{}'); } catch (e) { }
function adres() { history.replaceState(null, '', '#' + PRE + '.' + LISTE.l[SEC][0] + '.' + SEC); }
async function yol() {
  var h = location.hash.slice(1).split('.'), a = h[0], kayitli = false; if (kodDinle) { kodDinle(); kodDinle = null; } PRE = a;
  if (/^\d{6}$/.test(a)) {  // kısa bağlantı: ...#123456
    app.innerHTML = '<p class="lead">Haritalar geliyor…</p>'; AL.hidden = true;
    try { var kr = await MDGAuth.rpc('mdg_harita_ac', { p_kod: a }); } catch (e) { return mesaj('İnternet yok gibi', 'Haritalar indirilemedi. Bağlantınızı kontrol edin.', 1); }
    if (kr.d !== 'ok') return kodEkrani(kr.d === 'bekle' ? 'Çok fazla yanlış deneme oldu. Biraz sonra yeniden deneyin.' : 'Bağlantıdaki kod yanlış. Doğrusunu yazın.'); a = kr.k;
  } else if (!a) { a = depo('minik_k') || ACIK; kayitli = true; }
  if (!/^[\w-]{22}$/.test(a)) return kodEkrani();
  if (!window.crypto || !crypto.subtle) return mesaj('Tarayıcı eski', 'Bu oyunlar için telefonunuzun tarayıcısını güncelleyin.');
  try {
    if (a !== ANAHTAR || !LISTE) {
      app.innerHTML = '<p class="lead">Çizimler geliyor…</p>'; ANAHTAR = a; LISTE = null;
      KEY = await crypto.subtle.importKey('raw', b64(a), 'AES-GCM', false, ['decrypt']);
      var L = await indir(await kimlik('liste')); L.r = L.v.map(function (b) { return URL.createObjectURL(new Blob([b], { type: 'image/webp' })); }); LISTE = L; if (a !== ACIK) depo('minik_k', a);
    }
  } catch (e) { LISTE = null; if (e.message === 'yok' || e.name === 'OperationError') { if (kayitli) depo('minik_k', null); return kodEkrani(); } return mesaj('İnternet yok gibi', 'Çizimler indirilemedi. Bağlantınızı kontrol edin.', 1); }
  app.innerHTML = ''; AL.hidden = false; var acik = ANAHTAR === ACIK; $('#ac-y').textContent = acik ? 'Kutudan bir harita seçin ve oynayın. Hepsini anaokulu çocukları çizdi.' : 'Kutudan bir çocuk seçin, onun çizdiği harita açılsın.'; $('#ac-k').hidden = !acik; $('#ac-k').onclick = function () { if (oyun) { oyun.dur(); oyun = null; } kodEkrani(); };
  var i = h[2] && LISTE.l[+h[2]] ? +h[2] : -1, s = i >= 0 ? LISTE.l[i][0] : RENK[h[1]] ? h[1] : Object.keys(LISTE.s)[0];
  sinif(s); sec(i >= 0 ? i : sira(s)[0]);
}
function adi(x) { return esc(x[1]) + (x[2] ? ' ' + x[2] : ''); }
function sira(s) { return LISTE.l.map(function (x, i) { return i; }).filter(function (i) { return LISTE.l[i][0] === s; }).sort(function (a, b) { a = LISTE.l[a]; b = LISTE.l[b]; return a[1].localeCompare(b[1], 'tr', { numeric: true }) || a[2] - b[2]; }); }
function sinif(s) {
  SIN = s; AL.style.setProperty('--c', RENK[s][0]); AL.style.setProperty('--ci', RENK[s][1]);
  $('#sn').innerHTML = Object.keys(LISTE.s).map(function (q) { return '<button data-s="' + q + '" aria-pressed="' + (q === s) + '" style="--k:' + RENK[q][0] + ';--ki:' + RENK[q][1] + '">' + esc(LISTE.s[q]) + '<small>' + sira(q).length + ' oyun</small></button>'; }).join('');
  [].forEach.call($('#sn').children, function (b) { b.onclick = function () { if (b.dataset.s === SIN) return; sinif(b.dataset.s); $('#sn [aria-pressed=true]').focus({ preventScroll: true }); $('#kt').scrollTo(0, 0); }; });
  $('#kt').innerHTML = sira(s).map(function (i) { return '<button class="kid" data-i="' + i + '" aria-pressed="' + (i === SEC) + '"><img alt="" src="' + LISTE.r[i] + '"><i aria-hidden="true">' + IK.tik + '</i><em></em><b>' + adi(LISTE.l[i]) + '</b></button>'; }).join('');
  [].forEach.call($('#kt').children, function (b) { rozet(b); b.onclick = function () { b.blur(); sec(+b.dataset.i); }; });
}
function rozet(b) { var n = YZ[LISTE.l[b.dataset.i][3]] || 0, h = ''; while (n-- > 0) h += yildizSvg(0).replace('#e6ebf5', '#ffc928').replace('#cfd7e6', '#c98f00'); b.querySelector('em').innerHTML = h; }
function sec(i) {
  SEC = i; if (LISTE.l[i][0] !== SIN) sinif(LISTE.l[i][0]); adres();
  [].forEach.call($('#kt').children, function (b) {
    var on = +b.dataset.i === i; b.setAttribute('aria-pressed', on); if (!on) return; var k = $('#kt');
    k.scrollTo({ left: b.offsetLeft - k.offsetLeft - (k.clientWidth - b.offsetWidth) / 2, top: b.offsetTop - k.offsetTop - (k.clientHeight - b.offsetHeight) / 2, behavior: az ? 'auto' : 'smooth' });
  });
  if (oyun) goster(); ac(i);
}
function goster() { var r = G.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight + 4) scrollTo({ top: scrollY + r.top - 10, behavior: az ? 'auto' : 'smooth' }); }
function buyut(on) { document.body.classList.toggle('buyuk', on); dispatchEvent(new Event('resize')); var b = $('#by'); if (b) b.setAttribute('aria-label', on ? 'Küçült' : 'Tam ekran'); }
addEventListener('keydown', function (e) { if (e.key === 'Escape') buyut(false); });

/* ---------- ses ---------- */
var AC = null, sessiz = false, NOTA = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568]; try { sessiz = localStorage.getItem('minik_ses') === '0'; } catch (e) { }
function sesAc() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); AC.resume(); } catch (e) { } }
function ton(f, f2, t, s, tip, g) { if (!AC || sessiz) return; var o = AC.createOscillator(), k = AC.createGain(), n = AC.currentTime + (s || 0); o.type = tip || 'triangle'; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(f2, n + t); k.gain.setValueAtTime(g || .16, n); k.gain.exponentialRampToValueAtTime(.001, n + t); o.connect(k); k.connect(AC.destination); o.start(n); o.stop(n + t + .02); }
var SES = { zip: function () { ton(300, 560, .14); }, kanat: function () { ton(420, 620, .1, 0, 'sine', .12); }, al: function (n) { var f = NOTA[n % 9]; ton(f, f, .14); ton(f * 1.5, f * 1.5, .22, .07); }, yay: function () { ton(180, 900, .3, 0, 'sine', .2); }, ah: function () { ton(420, 150, .28, 0, 'sine', .2); }, bitti: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { ton(f, f, .3, i * .12); }); } };

/* ---------- oyun ---------- */
var oyun = null, PW = 17, PH = 26, EK = 60;
async function ac(i) {
  var x = LISTE.l[i]; G.classList.add('bek'); if (!oyun) G.innerHTML = '<p style="position:absolute;inset:0;display:grid;place-items:center;margin:0;font-weight:800">Çizim canlanıyor…</p>';
  try {
    var d = await indir(x[3]), r = await Promise.all([resim(d.v[0]), resim(d.v[1])]); if (SEC !== i) return;
    if (oyun) oyun.dur(); G.style.setProperty('--bg', RENK[x[0]][2]); G.classList.remove('bek'); oyun = new Oyun(d, r, i);
  } catch (e) {
    if (SEC !== i) return; if (oyun) { oyun.dur(); oyun = null; } G.classList.remove('bek');
    G.innerHTML = '<div class="perde" style="place-items:center;background:none"><div class="krt"><h2>Harita açılamadı</h2><p>İnternet bağlantınızı kontrol edin.</p><button class="bb">Yeniden dene</button></div></div>'; G.querySelector('button').onclick = function () { ac(i); };
  }
}
function coz(b, n) { var g = new Uint8Array(n), o = 0, i = 0; while (i < b.length) { var x = 0, c = 0, t; do { t = b[i++]; x += (t & 127) * Math.pow(2, c); c += 7; } while (t & 128); var a = Math.floor(x / 4); g.fill(x % 4, o, o + a); o += a; } return g; }
function toplam(g, w, h, v) { var s = new Int32Array((w + 1) * (h + 1)); for (var y = 0; y < h; y++) for (var x = 0, r = 0; x < w; x++) { r += g[y * w + x] === v ? 1 : 0; s[(y + 1) * (w + 1) + x + 1] = s[y * (w + 1) + x + 1] + r; } return s; }

function Oyun(d, r, i) {
  var me = this, x = LISTE.l[i], w = d.W >> 1, h = d.H >> 1, g1 = coz(d.v[2], w * h), g2 = coz(d.v[3], w * h);
  var KATI = toplam(g1, w, h, 1), KIR = toplam(g2, w, h, 2), YES = toplam(g2, w, h, 3);
  function say(S, a, b, c, e) { a = Math.max(0, a); b = Math.max(0, b); c = Math.min(w, c); e = Math.min(h, e); if (c <= a || e <= b) return 0; var q = w + 1; return S[e * q + c] - S[b * q + c] - S[e * q + a] + S[b * q + a]; }
  function dolu(a, b) { return a < 0 || a + PW > w || b < -EK || say(KATI, a, b, a + PW, b + PH) > 0; }
  me.dolu = dolu; me.w = w; me.h = h; me.d = d; me.yesil = function (a, b) { return say(YES, a, b, a + PW, b + PH) > 0; }; me.kirmizi = function (a, b, p) { return say(KIR, a - p, b - p, a + PW + p, b + PH + p) > 0; };
  var par = d.p.map(function (p) { return { r: p[0], x: p[1], y: p[2], w: p[3], h: p[4], ax: p[5], ay: p[6], t: 0, al: 0, f: Math.random() * 6 }; });
  var topla = par.filter(function (p) { return p.r === 4; }).concat(d.y.map(function (q) { return { r: 5, x: q[0] - 24, y: q[1] - 24, w: 48, h: 48, al: 0, t: 0, f: Math.random() * 6 }; }));
  var P = me.P = {}, T = { sol: 0, sag: 0, zip: 0 }, toz = [], bitti = false, basladi = false, sure = 0, kare = 0, tani = 0, alinan = 0; me.T = T; me.topla = topla; me.vurulma = 0;
  function sifirla() { Object.assign(P, { x: d.b[0], y: d.b[1], rx: 0, ry: 0, vx: 0, vy: 0, yer: 1, yon: 1, bek: 0, sik: 0, dok: 0, kal: 0, gx: d.b[0], gy: d.b[1], sg: 0, seri: 0, sonv: 0, kos: 0, hav: 9, tut: 0 }); topla.forEach(function (p) { p.al = 0; }); alinan = 0; bitti = false; toz.length = 0; sayac(); }

  /* arayüz */
  G.innerHTML = '<canvas aria-label="' + adi(x) + ' oyunu"></canvas><div class="hud"><div class="et ad"><span>' + adi(x) + '</span></div><div class="et" style="margin-left:auto"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#2a6fe0"/><circle cx="9" cy="9" r="2.6" fill="#fff"/></svg><span id="sy"></span></div><button class="rb" id="bs" aria-label="Baştan başla">' + IK.bas + '</button><button class="rb" id="ss"></button><button class="rb" id="by" aria-label="Tam ekran">' + IK.buyut + '</button></div>' +
    '<button class="pad" id="sol" aria-label="Sola">' + IK.geri + '</button><button class="pad" id="sag" aria-label="Sağa">' + IK.ileri + '</button><button class="pad" id="zip" aria-label="Zıpla">' + IK.yukari + '</button><div class="perde" id="pr"></div>';
  var C = G.querySelector('canvas'), K = C.getContext('2d'), pr = $('#pr');
  function sayac() { var e = $('#sy'); if (e) e.textContent = alinan + ' / ' + topla.length; }
  function sesIk() { $('#ss').innerHTML = sessiz ? IK.sus : IK.ses; $('#ss').setAttribute('aria-label', sessiz ? 'Sesi aç' : 'Sesi kapat'); }
  $('#by').onclick = function () { this.blur(); buyut(!document.body.classList.contains('buyuk')); }; $('#bs').onclick = function () { this.blur(); sesAc(); sifirla(); pr.hidden = true; basladi = true; };
  $('#ss').onclick = function () { sessiz = !sessiz; try { localStorage.setItem('minik_ses', sessiz ? '0' : '1'); } catch (e) { } sesIk(); sesAc(); }; sesIk(); sifirla();
  [['sol', 'sol'], ['sag', 'sag'], ['zip', 'zip']].forEach(function (q) {
    var b = $('#' + q[0]), ids = {}; function ayar(on) { T[q[1]] = on ? 1 : 0; b.classList.toggle('on', !!on); }
    b.onpointerdown = function (e) { e.preventDefault(); ids[e.pointerId] = 1; try { b.setPointerCapture(e.pointerId); } catch (z) { } if (q[1] === 'zip') P.iste = 7; ayar(1); };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = function (e) { delete ids[e.pointerId]; ayar(Object.keys(ids).length); }; b.oncontextmenu = function (e) { e.preventDefault(); };
  });
  C.onpointerdown = function (e) { if (e.pointerType !== 'mouse' && e.clientX - C.getBoundingClientRect().left > VW / 2 && basladi) P.iste = 7; };
  var TUS = { ArrowLeft: 'sol', a: 'sol', A: 'sol', ArrowRight: 'sag', d: 'sag', D: 'sag', ArrowUp: 'zip', w: 'zip', W: 'zip', ' ': 'zip' };
  function tus(e) { var t = TUS[e.key]; if (!t || !basladi || e.ctrlKey || e.metaKey) return; if (e.type === 'keydown' && e.target.closest && e.target.closest('#kt,#sn,header,.dg') && t === 'zip' && e.key === ' ') return; if (!pr.hidden) return; e.preventDefault(); if (e.type === 'keydown') { if (t === 'zip' && !e.repeat) P.iste = 7; T[t] = 1; } else T[t] = 0; }
  function birak() { T.sol = T.sag = T.zip = 0; }
  addEventListener('keydown', tus); addEventListener('keyup', tus); addEventListener('blur', birak);

  /* başlangıç kartı: yalnız bu çizimde olan renkler anlatılır */
  var var2 = {}; par.forEach(function (p) { var2[p.r] = 1; }); if (d.y.length && !(d.lt && /yıldız/.test(d.lt[1]))) var2[5] = 1; for (var q = 0; q < g2.length && !(var2[2] && var2[3]); q += 3) if (g2[q]) var2[g2[q]] = 1;
  var LG = [d.lt ? [4].concat(d.lt) : [4, '#2a6fe0', 'Mavileri topla'], [5, '#ffc928', 'Yıldızları topla'], [2, '#e8413c', 'Kırmızıya değme'], [3, '#3dae4e', 'Yeşil zıplatır']].filter(function (l) { return var2[l[0]]; });
  pr.innerHTML = '<div class="krt"><h2>' + adi(x) + '</h2><p>' + (ANAHTAR === ACIK ? 'Bu haritayı bir anaokulu öğrencisi çizdi.' : 'Bu oyunu kendi elleriyle çizdi.') + '</p><ul class="lg">' + LG.map(function (l) { return '<li><i style="background:' + l[1] + '"></i>' + l[2] + '</li>'; }).join('') + '<li><i style="background:' + RENK[x[0]][0] + ';display:grid;place-items:center;color:' + RENK[x[0]][1] + '"><svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M4 2v16M4 3h12l-3 4 3 4H4" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/></svg></i>Bayrağa ulaş</li></ul><button class="bb" id="oy">Oyna</button></div>';
  $('#oy').onclick = function () { sesAc(); pr.hidden = true; basladi = true; ilkKart = false; goster(); };
  if (!ilkKart) { pr.hidden = true; setTimeout(function () { if (oyun === me) basladi = true; }, az ? 0 : 1300); }

  /* fizik: hücre 2 piksel, saniyede 60 adım */
  function toza(n, X, Y, c) { if (az) return; for (var i = 0; i < n; i++) { var a = Math.random() * 6.283, v = 1 + Math.random() * 4; toz.push({ x: X, y: Y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, t: 40 + Math.random() * 20, c: c, r: 4 + Math.random() * 6 }); } }
  function don(ses) {
    me.vurulma++; if (ses) SES.ah(); toza(10, P.x * 2 + 17, P.y * 2 + 26, '#e8413c');
    if (P.sonv && kare - P.sonv < 900) P.seri++; else P.seri = 1; P.sonv = kare;
    P.x = P.gx; P.y = P.gy; P.vx = P.vy = P.rx = P.ry = 0; P.dok = 60; if (P.seri >= 3) { P.kal = 480; P.seri = 0; }
  }
  function adim() {
    kare++; var yurur = (T.sag ? 1 : 0) - (T.sol ? 1 : 0);
    if (P.dok) P.dok--; if (P.kal) P.kal--; if (P.bek) P.bek--; if (P.iste) P.iste--; P.sik *= .84;
    P.vx += (yurur * 5 - P.vx) * (P.yer ? .24 : .16); if (Math.abs(P.vx) < .05) P.vx = 0; if (yurur) P.yon = yurur;
    P.hav = P.yer ? 0 : P.hav + 1;
    if (P.iste && !P.bek) {
      if (P.hav < 7) { P.vy = -12.8; SES.zip(); P.sik = .3; toza(4, P.x * 2 + 17, P.y * 2 + 52, '#c9d3e4'); } else { P.vy = -9.4; SES.kanat(); P.kanat = 14; toza(3, P.x * 2 + 17, P.y * 2 + 52, '#ffffff'); }
      P.iste = 0; P.bek = 9; P.yer = 0; P.hav = 9;
    }
    if (P.kanat) P.kanat--;
    P.vy = Math.min(P.vy + .6, T.zip && P.vy > 0 ? 4 : 11);
    // yatay, rampa çıkışı ile
    P.rx += P.vx / 2; var yon = Math.sign(P.rx), n = Math.floor(Math.abs(P.rx)); P.rx -= yon * n;
    while (n > 0) {
      if (!dolu(P.x + yon, P.y)) { P.x += yon; n--; if (P.yer && P.vy >= 0) for (var a = 0; a < 5 && !dolu(P.x, P.y + 1) && P.y < h; a++) { P.y++; if (a === 4 && !dolu(P.x, P.y + 1)) { P.y -= 5; P.yer = 0; } } continue; }
      var c = 0, u; if (P.hav < 5) for (u = 1; u <= 8; u++) { if (dolu(P.x, P.y - u)) break; if (!dolu(P.x + yon, P.y - u) && (u <= 4 || !dolu(P.x + yon * 4, P.y - u - 1))) { c = u; break; } }
      if (!c) { P.vx = 0; P.rx = 0; break; }
      P.x += yon; P.y -= c; n -= 1 + c * .5;
    }
    // dikey
    P.ry += P.vy / 2; yon = Math.sign(P.ry); n = Math.floor(Math.abs(P.ry)); P.ry -= yon * n; var once = P.yer; if (P.vy !== 0) P.yer = 0;
    while (n-- > 0) {
      if (!dolu(P.x, P.y + yon)) { P.y += yon; continue; }
      if (yon < 0) { var k = 0; for (u = 1; u <= 4; u++) { if (P.vx >= 0 && !dolu(P.x + u, P.y - 1)) { k = u; break; } if (P.vx <= 0 && !dolu(P.x - u, P.y - 1)) { k = -u; break; } } if (k) { P.x += k; continue; } if (P.y > -EK) P.vy = 0; P.ry = 0; break; }
      if (!once && P.vy > 6) { P.sik = -.28; toza(4, P.x * 2 + 17, P.y * 2 + 52, '#c9d3e4'); } P.vy = 0; P.ry = 0; P.yer = 1; break;
    }
    if (!P.yer && dolu(P.x, P.y + 1) && P.vy >= 0) { P.yer = 1; P.vy = 0; }
    if (P.y > h + 40) { don(1); return; }
    // yeşil: ayak değince fırlatır
    if (P.vy >= 0 && say(YES, P.x + 3, P.y + PH - 8, P.x + PW - 3, P.y + PH + 2) > 3 && !dolu(P.x, P.y - 5)) {
      P.vy = -17.5; P.yer = 0; P.hav = 9; P.bek = 12; P.sik = .45; SES.yay(); var ax = P.x * 2 + 17, ay = P.y * 2 + 52;
      par.forEach(function (p) { if (p.r === 3 && ax > p.x - 22 && ax < p.x + p.w + 22 && ay > p.y - 16 && ay < p.y + p.h + 16) p.t = 1; }); toza(6, ax, ay, '#3dae4e');
    }
    // kırmızı
    if (say(KIR, P.x + 3, P.y + 4, P.x + PW - 3, P.y + PH - 1) > 2) { if (!P.dok && !P.kal) { don(1); return; } }
    if (P.yer && !me.kirmizi(P.x, P.y, 14)) { if (++P.sg > 10) { P.gx = P.x; P.gy = P.y; } } else P.sg = 0;
    // toplama
    var X = P.x * 2, Y = P.y * 2; topla.forEach(function (p) {
      if (p.al) return; var pay = Math.min(p.w, p.h) * .12; if (X + 34 > p.x + pay && X < p.x + p.w - pay && Y + 52 > p.y + pay && Y < p.y + p.h - pay) { p.al = 1; p.t = 0; SES.al(alinan++); sayac(); toza(14, p.x + p.w / 2, p.y + p.h / 2, p.r === 5 ? '#ffc928' : '#2a6fe0'); }
    });
    if (!bitti && Math.abs(P.x - d.h[0]) < 17 && Math.abs(P.y - d.h[1]) < 36) kazan();
    P.kos += Math.abs(P.vx);
  }
  me.adim = adim;
  function kazan() {
    bitti = me.bitti = true; birak(); SES.bitti(); ['#ffc928', '#e8413c', '#3dae4e', '#2a6fe0', '#7b4fd0'].forEach(function (c) { toza(16, d.h[0] * 2 + 17, d.h[1] * 2, c); });
    var o = topla.length ? alinan / topla.length : 1, y = o >= .85 ? 3 : o >= .4 ? 2 : 1, LS = sira(x[0]), sonraki = LS[(LS.indexOf(i) + 1) % LS.length];
    if (y > (YZ[x[3]] || 0)) { YZ[x[3]] = y; depo('minik_yildiz', JSON.stringify(YZ)); var kb = $('#kt [data-i="' + i + '"]'); if (kb) rozet(kb); }
    setTimeout(function () {
      if (oyun !== me || !bitti) return;
      pr.innerHTML = '<div class="krt"><div class="yz">' + [0, 1, 2].map(function (k) { return yildizSvg(k < y, k); }).join('') + '</div><h2>Bravo!</h2><p>' + (y === 3 ? 'Oyunu bitirdin, neredeyse her şeyi topladın.' : 'Oyunu bitirdin. ' + alinan + ' / ' + topla.length + ' topladın, hepsini bulabilir misin?') + '</p><button class="bb" id="ar">Sıradaki: ' + adi(LISTE.l[sonraki]) + '</button><button class="bb ik" id="ty">Yeniden oyna</button></div>';
      pr.hidden = false; $('#ty').onclick = function () { sifirla(); pr.hidden = true; }; 
      $('#ar').onclick = function () { sec(sonraki); }; $('#ar').focus({ preventScroll: true });
    }, 1300);
  }

  /* çizim */
  var VW = 0, VH = 0, OR = 1, cam = { x: d.W / 2, y: d.H / 2, z: 0 }, dokun = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
  if (window.ResizeObserver) { var ro = new ResizeObserver(function () { if (canli) boy(); }); ro.observe(G); }
  if (!dokun) ['sol', 'sag', 'zip'].forEach(function (q) { $('#' + q).hidden = true; });
  function boy() { VW = G.clientWidth; VH = G.clientHeight; OR = Math.min(2, devicePixelRatio || 1); C.width = Math.round(VW * OR); C.height = Math.round(VH * OR); }
  boy(); addEventListener('resize', boy);
  function sigdir() { return Math.min((VW - 24) / d.W, (VH - 80 - (pr.hidden || basladi ? 0 : Math.min(VH * .4, 150))) / d.H); }
  function kamera(ilk) {
    var tam = Math.max(.05, sigdir()), hz, hx, hy;
    if (!basladi) { hz = tam; hx = d.W / 2; hy = pr.hidden ? d.H / 2 - 24 / hz : (VH / 2 - 70) / hz; }
    else {
      hz = Math.max(tam, VW < 700 || VH < 500 ? .6 : .74); hx = P.x * 2 + 17 + P.yon * 60; hy = P.y * 2 + 26; var a = VW / 2 / hz, b = VH / 2 / hz, alt = dokun ? 120 / hz : 30 / hz;
      hx = d.W + 60 < 2 * a ? d.W / 2 : Math.max(a - 30, Math.min(d.W + 30 - a, hx)); hy = d.H + 100 + alt < 2 * b ? d.H / 2 - 24 / hz : Math.max(b - 100 / hz, Math.min(d.H + alt - b, hy + (dokun ? 40 / hz : 0)));
    }
    var k = ilk ? 1 : .09; cam.z += (hz - cam.z) * (ilk ? 1 : .06); cam.x += (hx - cam.x) * k; cam.y += (hy - cam.y) * k;
  }
  var ZR = RENK[x[0]][0];
  function yildiz(X, Y, R, a) { K.beginPath(); for (var i = 0; i < 10; i++) { var q = i % 2 ? R * .48 : R, b = a - 1.571 + i * .6283; K.lineTo(X + Math.cos(b) * q, Y + Math.sin(b) * q); } K.closePath(); K.fillStyle = '#ffc928'; K.fill(); K.lineWidth = 3.5; K.lineJoin = 'round'; K.strokeStyle = '#c98f00'; K.stroke(); }
  function kahraman() {
    var X = P.x * 2 + 17, Y = P.y * 2 + 53, s = 1 + P.sik, sx = 1 - P.sik * .7, yr = P.yer && Math.abs(P.vx) > .5, sal = yr ? Math.sin(P.kos * .16) : 0;
    if (P.dok && (P.dok >> 2) % 2) return; K.save(); K.translate(X, Y); K.scale(P.yon * sx, s);
    if (d.k) { var o = Math.min(78 / d.k[3], 88 / d.k[2]), a = d.k[2] * o, b = d.k[3] * o; K.rotate(sal * .13 + (P.yer ? 0 : P.vy * .012)); K.shadowColor = '#fff'; K.shadowBlur = 10 * OR; K.drawImage(r[1], d.k[0], d.k[1], d.k[2], d.k[3], -a / 2, -b + 2 - Math.abs(sal) * 4, a, b); K.shadowBlur = 0; }
    else {
      var z = Math.abs(sal) * 3; K.lineCap = 'round'; K.strokeStyle = '#1e2a44'; K.lineWidth = 5; var ay = P.yer ? sal * 8 : 5;
      K.beginPath(); K.moveTo(-8, -14); K.lineTo(-8 + ay, -2); K.moveTo(8, -14); K.lineTo(8 - ay, -2); K.stroke();
      K.lineWidth = 4.5; K.beginPath(); var kl = P.kanat ? -14 : P.yer ? 6 + sal * 4 : -4; K.moveTo(-17, -30 - z); K.lineTo(-27, -30 + kl - z); K.moveTo(17, -30 - z); K.lineTo(27, -30 + kl - z); K.stroke();
      K.beginPath(); K.moveTo(-19, -14 - z); K.bezierCurveTo(-24, -44 - z, -15, -60 - z, 1, -60 - z); K.bezierCurveTo(17, -60 - z, 24, -42 - z, 19, -14 - z); K.quadraticCurveTo(0, -7 - z, -19, -14 - z); K.fillStyle = '#ff8a2b'; K.fill(); K.lineWidth = 4; K.stroke();
      K.fillStyle = '#fff'; K.beginPath(); K.arc(-3, -40 - z, 7, 0, 7); K.arc(12, -40 - z, 7, 0, 7); K.fill(); K.fillStyle = '#1e2a44'; K.beginPath(); K.arc(0, -39 - z, 3.4, 0, 7); K.arc(14, -39 - z, 3.4, 0, 7); K.fill();
      K.lineWidth = 3; K.beginPath(); K.arc(6, -27 - z, 6, .25, 2.7); K.stroke();
    }
    K.restore();
    if (P.kal && (P.kal > 90 || (P.kal >> 3) % 2)) { K.beginPath(); K.arc(X, Y - 32, 50, 0, 7); K.fillStyle = '#8fd8ff44'; K.fill(); K.lineWidth = 4; K.strokeStyle = '#4bb4f0'; K.stroke(); }
  }
  function ciz(t) {
    K.setTransform(OR, 0, 0, OR, 0, 0); K.clearRect(0, 0, VW, VH); var z = cam.z; K.translate(VW / 2, VH / 2); K.scale(z, z); K.translate(-cam.x, -cam.y);
    K.fillStyle = '#1e2a4422'; K.fillRect(8, 12, d.W, d.H); K.fillStyle = '#fff'; K.fillRect(0, 0, d.W, d.H);
    K.drawImage(r[0], 0, 0);
    if (d.t) { K.fillStyle = '#e8b56a'; K.fillRect(0, d.H - 13, d.W, 34); K.strokeStyle = '#a8742c'; K.lineWidth = 3; K.beginPath(); for (var i = 20; i < d.W; i += 24) { K.moveTo(i, d.H - 13); K.lineTo(i, d.H - 13 + (i % 120 === 20 ? 16 : 9)); } K.stroke(); }
    d.bul.forEach(function (b) { var n = Math.max(2, Math.round((b[1] - b[0]) / 34)), q = (b[1] - b[0]) / n; K.fillStyle = '#d5ecfb'; K.strokeStyle = '#7db7de'; K.lineWidth = 4; K.beginPath(); K.moveTo(b[0], b[2]); K.lineTo(b[1], b[2]); for (var i = n - 1; i >= 0; i--) K.quadraticCurveTo(b[0] + (i + .5) * q, b[2] + 40, b[0] + i * q, b[2] + (i ? 14 : 0)); K.closePath(); K.fill(); K.stroke(); });
    // bayrak
    var bx = d.h[0] * 2 + 17, by = d.h[1] * 2 + 52, da = az ? 0 : Math.sin(t / 260) * 6; K.lineCap = K.lineJoin = 'round'; K.strokeStyle = '#1e2a44'; K.lineWidth = 6; K.beginPath(); K.moveTo(bx, by); K.lineTo(bx, by - 92); K.stroke(); K.beginPath(); K.moveTo(bx, by - 92); K.quadraticCurveTo(bx + 28, by - 98 + da, bx + 56, by - 88 + da); K.lineTo(bx + 46, by - 70 + da); K.lineTo(bx + 56, by - 50 + da); K.quadraticCurveTo(bx + 28, by - 58 + da, bx, by - 50); K.closePath(); K.fillStyle = ZR; K.fill(); K.lineWidth = 4; K.stroke();
    par.forEach(function (p, i) {
      var gir = az ? 1 : Math.min(1, Math.max(0, (tani - 14 - i * Math.min(3, 60 / par.length)) / 16)); if (!gir) return; var bu = gir < 1 ? 1 + Math.sin(gir * 3.14) * .25 : 1, dx = 0, dy = 0, sx = bu, sy = bu, a = 0;
      if (p.r === 4) { if (p.al) { if (p.t >= 1) return; p.t += .05; dy = -90 * p.t; sx = sy = 1 + p.t * .4; K.globalAlpha = 1 - p.t; } else if (!az && p.w < 260) { dy = Math.sin(t / 420 + p.f) * 4; a = Math.sin(t / 600 + p.f) * .04; } }
      else if (p.r === 3 && p.t > 0) { p.t = Math.max(0, p.t - .045); var e = Math.sin(p.t * 14) * p.t; sy *= 1 + e * .5; sx *= 1 - e * .12; }
      else if (p.r === 2 && !az && p.w < 260) { sx *= 1 + Math.sin(t / 150 + p.f) * .018; sy *= 1 + Math.cos(t / 170 + p.f) * .03; }
      var cy = p.r === 4 ? .5 : 1; K.save(); K.translate(p.x + p.w / 2 + dx, p.y + p.h * cy + dy); K.rotate(a); K.scale(sx, sy); K.drawImage(r[1], p.ax, p.ay, p.w, p.h, -p.w / 2, -p.h * cy, p.w, p.h); K.restore(); K.globalAlpha = 1;
    });
    topla.forEach(function (p) { if (p.r !== 5) return; if (p.al) { if (p.t >= 1) return; p.t += .05; K.globalAlpha = 1 - p.t; } yildiz(p.x + 24, p.y + 24 - p.t * 80 + (az ? 0 : Math.sin(t / 420 + p.f) * 4), 25 * (1 + p.t * .5), az ? 0 : Math.sin(t / 700 + p.f) * .2); K.globalAlpha = 1; });
    kahraman();
    toz = toz.filter(function (q) { q.x += q.vx; q.y += q.vy; q.vy += .18; q.t--; K.globalAlpha = Math.min(1, q.t / 20); K.fillStyle = q.c; K.beginPath(); K.arc(q.x, q.y, q.r, 0, 7); K.fill(); return q.t > 0; }); K.globalAlpha = 1;
  }
  var son = 0, bir = 0, raf, canli = true;
  function dongu(t) {
    if (!canli) return; raf = requestAnimationFrame(dongu); var f = Math.min(100, t - (son || t)); son = t; bir += f; if (!basladi || !pr.hidden) { if (!basladi) tani++; else tani = 999; bir = 0; }
    while (bir >= 16.6) { bir -= 16.667; if (!bitti) { adim(); } tani++; }
    kamera(); ciz(t);
  }
  kamera(1); raf = requestAnimationFrame(dongu);
  me.dur = function () { canli = false; cancelAnimationFrame(raf); removeEventListener('keydown', tus); removeEventListener('keyup', tus); removeEventListener('blur', birak); removeEventListener('resize', boy); G.innerHTML = ''; };
  if (navigator.webdriver) window.__o = me;
}
addEventListener('hashchange', yol); yol();
})();
