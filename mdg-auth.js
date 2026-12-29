/* MD Education Games — giriş, sınıf modülü kilidi ve ilerleme senkronu
   Her sayfanın <head> bölümünde, oyun kodlarından ÖNCE yüklenir.
   Konuk (girişsiz) kullanımda hiçbir şeyi değiştirmez. */
(function (root) {
  'use strict';
  var API = 'https://iykxfpnwvtpntnanaear.supabase.co';
  var KEY = 'sb_publishable_GzqfefaksFDxmIMfuR3nwA_KPSUwKpY';
  var SESS = 'stu_session', TCH = 'tch_auth', DIRTY = 'stu_dirty';
  var SYNC = /^(mdg_|b-)[A-Za-z0-9_\-]{1,60}$/;

  /* ---------------- modüller ---------------- */
  var MODS = [
    { id: 'mouse', t: 'Fare Oyunları', e: '🖱️', d: 'Renkli Kareler, Küçük Ressam, Balon Şenliği, Puzzle Bahçesi, Kum Saati…' },
    { id: 'klavye', t: 'Klavye Oyunları', e: '⌨️', d: 'Meyve Sepeti, Harf Yağmuru, Kayıp Semboller, Kelimelerin Gücü…' },
    { id: 'etk', t: 'Etkileşimli Oyunlar', e: '🧩', d: 'Blok Kodlama, Yılan Macerası, Bilim Kaşifleri, Uzay…' },
    { id: 'sinif9-1', t: 'Yazı Ustası', e: '✍️', d: 'Lise · on parmak klavye', lise: 1 },
    { id: 'puz-1', t: 'Bilgi Puzzle', e: '🧠', d: 'Lise · bilgi bulmacası', lise: 1 },
    { id: 'lab-1', t: 'Kod Labirenti', e: '🌀', d: 'Lise · algoritma, 25 bölüm', lise: 1 },
    { id: 'ang-1', t: 'Açı Kuşu', e: '🐦', d: 'Lise · açı ve döngü, 20 bölüm', lise: 1 },
    { id: 'kod-1', t: 'Kod Atölyesi', e: '🐍', d: 'Lise · gerçek Python, 25 seviye', lise: 1 },
    { id: 'mbot-1', t: 'mBot Simülatör', e: '🤖', d: 'Lise · blok + Python robotik', lise: 1 }
  ];
  var FILEKEY = {
    'aci-kusu.html': 'ang-1', 'balon-senligi.html': 'mouse-3', 'bilgi-puzzle.html': 'puz-1', 'blok-kodlama.html': 'etk-5',
    'harf-yagmuru.html': 'klavye-2', 'kayip-semboller.html': 'klavye-6', 'kod-atolyesi.html': 'kod-1', 'kod-labirenti.html': 'lab-1', 'kucuk-ressam.html': 'mouse-2',
    'kum-saati.html': 'mouse-7', 'mbot-simulator.html': 'mbot-1', 'meyve-sepeti.html': 'klavye-1', 'puzzle-bahcesi.html': 'mouse-4',
    'renkli-kareler.html': 'mouse-1', 'yazi-ustasi.html': 'sinif9-1', 'yilan-macerasi.html': 'yilan'
  };
  var HUBMOD = { 'mouse-oyunlari.html': 'mouse', 'klavye-oyunlari.html': 'klavye', 'etkilesimli-oyunlar.html': 'etk' };
  var HUBS = ['index.html', 'mouse-oyunlari.html', 'klavye-oyunlari.html', 'etkilesimli-oyunlar.html', 'lise-oyunlari.html'];
  var LISE = MODS.filter(function (m) { return m.lise; }).map(function (m) { return m.id; });

  function modOf(key) {
    if (!key) return null;
    if (/^mouse-/.test(key)) return 'mouse';
    if (/^klavye-/.test(key)) return 'klavye';
    if (/^etk-/.test(key) || key === 'yilan') return 'etk';
    return key;
  }
  function fileOf(p) { var s = (p || location.pathname).split('/').pop().toLowerCase(); return s || 'index.html'; }
  /* bir bağlantının hangi modüle ait olduğu (null = herkese açık) */
  function targetMod(href) {
    var m = /([a-z0-9\-]+\.html)(?:\?([^'"#]*))?/i.exec(href || '');
    if (!m) return null;
    var f = m[1].toLowerCase();
    if (f === 'oyun.html') { var g = /(?:^|&)g=([a-z0-9\-]+)/i.exec(m[2] || ''); return g ? modOf(g[1]) : null; }
    if (FILEKEY[f]) return modOf(FILEKEY[f]);
    if (HUBMOD[f]) return HUBMOD[f];
    if (f === 'lise-oyunlari.html') return '*lise';
    return null;
  }
  function pageKey() {
    var f = fileOf();
    if (f === 'oyun.html') return new URLSearchParams(location.search).get('g') || '';
    return FILEKEY[f] || '';
  }

  /* ---------------- depolama yardımcıları ---------------- */
  var _set = Storage.prototype.setItem, _rem = Storage.prototype.removeItem;
  function jget(st, k) { try { return JSON.parse(st.getItem(k) || 'null'); } catch (e) { return null; } }
  function wipe() {
    var ks = [], i; for (i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (SYNC.test(k)) ks.push(k); }
    ks.forEach(function (k) { _rem.call(localStorage, k); });
  }

  /* ---------------- ağ ---------------- */
  function http(method, path, body, jwt, keep) {
    var h = { apikey: KEY, 'Content-Type': 'application/json' };
    if (jwt) h.Authorization = 'Bearer ' + jwt;
    return fetch(API + path, { method: method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), keepalive: !!keep })
      .then(function (r) {
        return r.text().then(function (t) {
          var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
          if (!r.ok) { var m = (j && (j.message || j.msg || j.error_description || j.error)) || ('Sunucu hatası (' + r.status + ')'); var er = new Error(m); er.status = r.status; er.body = j; throw er; }
          return j;
        });
      });
  }
  function rpc(name, args, jwt, keep) { return http('POST', '/rest/v1/rpc/' + name, args || {}, jwt, keep); }

  /* ---------------- öğrenci oturumu ---------------- */
  var S = jget(sessionStorage, SESS);
  if (!S || !S.token) S = null;

  if (!S) {
    // Öğrenci sekmeyi kapatıp çıkış yapmadıysa, bilgisayarda kalan öğrenci verisini temizle.
    try { if (localStorage.getItem(DIRTY)) { wipe(); _rem.call(localStorage, DIRTY); } } catch (e) { }
  }

  var pending = {}, timer = null;
  function flush(keep) {
    if (!S) return;
    var ks = Object.keys(pending); clearTimeout(timer); timer = null;
    ks.forEach(function (k) {
      var v = pending[k]; delete pending[k];
      rpc('mdg_student_save', { p_token: S.token, p_key: k, p_val: v }, null, keep).catch(function () { });
    });
  }
  if (S) {
    Storage.prototype.setItem = function (k, v) {
      _set.call(this, k, v);
      if (this === localStorage && SYNC.test(String(k)) && S) { pending[k] = String(v); if (!timer) timer = setTimeout(function () { flush(false); }, 1500); }
    };
    root.addEventListener('pagehide', function () { flush(true); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(true); });
  }

  function allowed(modId) {
    if (!S) return true;
    if (modId === '*lise') return LISE.some(function (id) { return S.cls.modules.indexOf(id) >= 0; });
    if (!modId) return true;
    return S.cls.modules.indexOf(modId) >= 0;
  }

  function stuLogin(code, user, pass) {
    return rpc('mdg_student_login', { p_code: code, p_username: user, p_password: pass }).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.error) || 'Giriş başarısız');
      wipe();
      var sv = r.saves || {}; Object.keys(sv).forEach(function (k) { if (SYNC.test(k)) _set.call(localStorage, k, sv[k]); });
      _set.call(localStorage, DIRTY, '1');
      var s = { token: r.token, student: r.student, cls: { name: r['class'].name, modules: r['class'].modules || [] }, code: String((r['class'] && r['class'].code) || code || '').toUpperCase() };
      _set.call(sessionStorage, SESS, JSON.stringify(s));
      return s;
    });
  }
  function stuLogout(redirect) {
    var t = S && S.token;
    var done = function () {
      try { wipe(); _rem.call(localStorage, DIRTY); _rem.call(sessionStorage, SESS); } catch (e) { }
      S = null; if (redirect !== false) location.href = 'giris.html';
    };
    if (t) { flush(true); rpc('mdg_student_logout', { p_token: t }, null, true).then(done, done); setTimeout(done, 800); } else done();
  }
  function report(o) {
    if (!S) return;
    o = o || {};
    var game = o.game || pageKey() || (root.MDG && root.MDG.key) || '';
    if (!game) return;
    rpc('mdg_student_report', {
      p_token: S.token, p_game: String(game), p_level: o.level == null ? null : String(o.level), p_ok: o.ok !== false,
      p_stars: o.stars == null ? null : Math.round(o.stars), p_score: o.score == null ? null : +o.score,
      p_secs: o.secs == null ? null : +o.secs, p_blocks: o.blocks == null ? null : Math.round(o.blocks), p_payload: o.payload || null
    }, null, true).catch(function () { });
  }

  /* ---------------- arayüz: kilit, rozet ---------------- */
  var css = '.mdg-ov{position:fixed;inset:0;z-index:2147483000;background:radial-gradient(900px 500px at 20% 0,#ff2a7033,transparent 60%),#0a0d1f;display:grid;place-items:center;padding:20px;font-family:"Nunito Sans",system-ui,sans-serif;color:#eef0ff;text-align:center}' +
    '.mdg-ov .c{max-width:420px}.mdg-ov .e{font-size:64px}.mdg-ov h1{margin:10px 0 6px;font-size:26px}.mdg-ov p{color:#aab2e6;font-weight:700;line-height:1.5}' +
    '.mdg-ov a,.mdg-ov button{display:inline-block;margin-top:14px;border:0;border-radius:14px;padding:13px 22px;font:900 15px "Nunito Sans",sans-serif;background:linear-gradient(135deg,#ff2a70,#ff6a3d);color:#fff;text-decoration:none;cursor:pointer}' +
    '.mdg-pill{position:fixed;left:12px;bottom:12px;z-index:2147482000;display:flex;align-items:center;gap:8px;background:rgba(14,18,48,.92);border:1px solid rgba(150,165,255,.3);border-radius:999px;padding:7px 8px 7px 14px;color:#eef0ff;font:800 13px "Nunito Sans",system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.4);backdrop-filter:blur(6px)}' +
    '.mdg-pill button,.mdg-pill a{border:0;border-radius:999px;background:#2a3170;color:#fff;font:900 12px "Nunito Sans",sans-serif;padding:6px 12px;cursor:pointer;text-decoration:none}' +
    '.mdg-pill.g{left:auto;right:12px}.mdg-pill.g a{background:linear-gradient(135deg,#ff2a70,#ff6a3d)}' +
    '.mdg-locked{opacity:.42!important;filter:grayscale(.85);position:relative}.mdg-locked:after{content:"🔒";position:absolute;top:10px;right:12px;font-size:26px;filter:none}' +
    '.mdg-toast{position:fixed;left:50%;bottom:70px;transform:translateX(-50%);background:#fff;color:#11131e;padding:10px 18px;border-radius:999px;font:900 14px "Nunito Sans",sans-serif;z-index:2147483100;box-shadow:0 8px 24px rgba(0,0,0,.4)}';
  function addCss() { if (document.getElementById('mdg-auth-css')) return; var s = document.createElement('style'); s.id = 'mdg-auth-css'; s.textContent = css; (document.head || document.documentElement).appendChild(s); }
  function toast(t) { var d = document.createElement('div'); d.className = 'mdg-toast'; d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2400); }
  function block(title, text) {
    addCss();
    var d = document.createElement('div'); d.className = 'mdg-ov';
    d.innerHTML = '<div class="c"><div class="e">🔒</div><h1></h1><p></p><a href="index.html">Ana sayfaya dön</a></div>';
    d.querySelector('h1').textContent = title; d.querySelector('p').textContent = text;
    (document.body || document.documentElement).appendChild(d);
    var ready = function () { if (!d.isConnected) document.body.appendChild(d); };
    document.addEventListener('DOMContentLoaded', ready);
  }

  var F = fileOf(), isHub = HUBS.indexOf(F) >= 0, isLogin = F === 'giris.html' || F === 'ogretmen.html';
  var pm = F === 'oyun.html' || FILEKEY[F] ? modOf(pageKey()) : (HUBMOD[F] || (F === 'lise-oyunlari.html' ? '*lise' : null));
  if (S && !isLogin && pm && !allowed(pm)) {
    block('Bu bölüm sınıfında açık değil', 'Öğretmenin bu oyunu sınıfın için açmamış. Açık olan oyunlara ana sayfadan ulaşabilirsin.');
  }

  document.addEventListener('DOMContentLoaded', function () {
    addCss();
    if (S && !isLogin) {
      // kilitli kartları soluklaştır
      var els = document.querySelectorAll('[onclick],a[href]');
      Array.prototype.forEach.call(els, function (e) {
        var t = (e.getAttribute('onclick') || '') + ' ' + (e.getAttribute('href') || '');
        var m = targetMod(t);
        if (m && !allowed(m)) e.classList.add('mdg-locked');
      });
      document.addEventListener('click', function (ev) {
        var e = ev.target.closest && ev.target.closest('[onclick],a[href]'); if (!e) return;
        var t = (e.getAttribute('onclick') || '') + ' ' + (e.getAttribute('href') || '');
        var m = targetMod(t);
        if (m && !allowed(m)) { ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation(); toast('🔒 Bu oyun sınıfın için kapalı'); }
      }, true);
    }
    if (isHub) {
      var p = document.createElement('div');
      if (S) {
        p.className = 'mdg-pill'; p.innerHTML = '<span>👤 <b></b> · <span class="k"></span></span><button type="button">Çıkış</button>';
        p.querySelector('b').textContent = S.student.name; p.querySelector('.k').textContent = S.cls.name;
        p.querySelector('button').onclick = function () { stuLogout(true); };
      } else p = null;
      if (p) document.body.appendChild(p);
    }
  });

  // oturum hâlâ geçerli mi, sınıfın modülleri değişti mi?
  if (S && !isLogin) {
    rpc('mdg_student_me', { p_token: S.token }).then(function (r) {
      if (!r || !r.ok) {
        try { wipe(); _rem.call(localStorage, DIRTY); _rem.call(sessionStorage, SESS); } catch (e) { }
        location.href = 'giris.html?s=' + encodeURIComponent(S.code || '') + '&sure=1';
        return;
      }
      var mods = r['class'].modules || [];
      if (JSON.stringify(mods) !== JSON.stringify(S.cls.modules)) {
        S.cls.modules = mods; _set.call(sessionStorage, SESS, JSON.stringify(S));
        if (pm && !allowed(pm)) location.reload();
      }
    }).catch(function () { });
  }

  /* ---------------- öğretmen oturumu ---------------- */
  function tAuth() { return jget(localStorage, TCH); }
  function tStore(j) {
    var o = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (j.expires_in || 3600), user: j.user ? { id: j.user.id, email: j.user.email } : (tAuth() || {}).user };
    _set.call(localStorage, TCH, JSON.stringify(o)); return o;
  }
  function tJwt() {
    var a = tAuth(); if (!a) return Promise.reject(new Error('Giriş gerekli'));
    if (a.expires_at - 60 > Date.now() / 1000) return Promise.resolve(a.access_token);
    return http('POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: a.refresh_token }).then(function (j) { return tStore(j).access_token; }, function (e) { _rem.call(localStorage, TCH); throw new Error('Oturum süresi doldu, yeniden giriş yap'); });
  }
  var teacher = {
    session: tAuth,
    signUp: function (email, pw) { return http('POST', '/auth/v1/signup', { email: email, password: pw }).then(function (j) { if (j && j.access_token) { tStore(j); return { session: true }; } return { session: false }; }); },
    /* '@' yoksa kullanıcı adıdır; içeride sabit bir adrese çevrilir */
    signIn: function (email, pw) { if (email.indexOf('@') < 0) email = email.toLowerCase() + '@kullanici.mdeducationalgames.invalid'; return http('POST', '/auth/v1/token?grant_type=password', { email: email, password: pw }).then(function (j) { tStore(j); return true; }); },
    signOut: function () { _rem.call(localStorage, TCH); },
    setPassword: function (pw) { return tJwt().then(function (jwt) { return http('PUT', '/auth/v1/user', { password: pw }, jwt); }); },
    rpc: function (name, args) { return tJwt().then(function (jwt) { return rpc(name, args, jwt); }); },
    get: function (path) { return tJwt().then(function (jwt) { return http('GET', '/rest/v1/' + path, undefined, jwt); }); },
    patch: function (path, body) { return tJwt().then(function (jwt) { return http('PATCH', '/rest/v1/' + path, body, jwt); }); },
    del: function (path) { return tJwt().then(function (jwt) { return http('DELETE', '/rest/v1/' + path, undefined, jwt); }); }
  };

  /* ---------------- ziyaret sayacı ----------------
     Günlük toplamları artırır; ayrıca sekme açıkken dakikada bir "buradayım" der (çevrimiçi sayısı için).
     Oturum numarası rastgeledir ve sekmeyle birlikte silinir; ad, IP ya da cihaz kimliği göndermez.
     "Bugün geldi mi" bilgisi cihazın kendisinde durur. Öğretmen hesabı açık cihaz sayılmaz. */
  function visit() {
    if (location.protocol !== 'https:' || /^(localhost|127\.)/.test(location.hostname) || navigator.webdriver || tAuth()) return;
    var k = { 'index.html': 'ana', 'lise-oyunlari.html': 'lise', 'minik-oyunlar.html': 'minik' }[F] || HUBMOD[F] || pageKey();
    if (!k) return;
    var d = new Date(), g = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(), z = jget(localStorage, 'zy_gun'), ilk = !z || z.g !== g;
    if (ilk) z = { g: g, s: [] };
    var yeni = z.s.indexOf(k) < 0; if (yeni) z.s.push(k);
    try { _set.call(localStorage, 'zy_gun', JSON.stringify(z)); } catch (e) { }
    var kisa = Math.min(screen.width, screen.height), dok = root.matchMedia && matchMedia('(pointer:coarse)').matches;
    var cihaz = !dok || kisa > 1024 ? 'bilgisayar' : kisa < 600 ? 'telefon' : 'tablet', ot = null, kay = null;
    try { ot = sessionStorage.getItem('zy_ot'); } catch (e) { }
    if (!ot) {
      ot = 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, function () { return (crypto.getRandomValues(new Uint8Array(1))[0] & 15).toString(16); });
      try { sessionStorage.setItem('zy_ot', ot); } catch (e) { }
      try { var rf = new URL(document.referrer).hostname; if (rf !== location.hostname) kay = rf.replace(/^www\./, ''); } catch (e) { }
    }
    var ping = function () { if (document.visibilityState !== 'hidden') rpc('mdg_ping', { p_oturum: ot, p_sayfa: k, p_cihaz: cihaz, p_kaynak: kay }).catch(function () { }); };
    ping(); setInterval(ping, 60000);
    rpc('mdg_visit', { p_sayfa: k, p_cihaz: cihaz, p_yeni: ilk, p_yeni_sayfa: yeni }, null, true).catch(function () { });
  }
  visit();

  root.MDGAuth = {
    student: S, guest: !S, mods: MODS, modOf: modOf, targetMod: targetMod, allowed: allowed, pageKey: pageKey,
    report: report, login: stuLogin, logout: stuLogout, flush: flush, rpc: rpc, http: http, teacher: teacher, toast: toast
  };
})(window);
