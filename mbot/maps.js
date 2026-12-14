/* mBot Simülatör — Harita Editörü ve özel harita deposu */
(function (root) {
  'use strict';
  var KEY = 'mdg_mbot_maps_v1', S = root.MBSim;
  var PXC = 2, FW = 200, FH = 130; // piksel/cm, saha

  function $(s, r) { return (r || document).querySelector(s); }
  function el(t, c, h) { var e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; }
  function uid() { return Math.random().toString(36).slice(2, 8); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  var list = [];
  function load() { try { list = JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (e) { list = []; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch (e) { alert('Harita kaydedilemedi (depolama dolu olabilir).'); return false; } }
  load();

  function blank(type) {
    var m = { v: 1, id: uid(), name: 'Haritam', type: type, tl: 120 };
    if (type === 'line') { m.png = ''; m.start = [20, 100, 0]; m.fin = [180, 30, 8]; }
    else if (type === 'obstacle') { m.start = [16, 60, 0]; m.goal = { x: 170, y: 0, w: 30, h: 120 }; m.obs = [{ x: 80, y: 30, w: 16, h: 60 }]; }
    else { m.R = 42; m.opp = 'savasci'; m.tl = 60; }
    return m;
  }

  /* PNG dataURL -> {w,h,res,d} */
  function decodePng(url) {
    return new Promise(function (ok) {
      if (!url) { ok({ w: FW * PXC, h: FH * PXC, res: PXC, d: new Uint8Array(FW * PXC * FH * PXC) }); return; }
      var im = new Image();
      im.onload = function () {
        var c = document.createElement('canvas'); c.width = FW * PXC; c.height = FH * PXC; var x = c.getContext('2d', { willReadFrequently: true });
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
        var id = x.getImageData(0, 0, c.width, c.height).data, d = new Uint8Array(c.width * c.height);
        for (var i = 0; i < d.length; i++) d[i] = id[i * 4] < 128 ? 1 : 0;
        ok({ w: c.width, h: c.height, res: PXC, d: d, img: im });
      };
      im.onerror = function () { ok({ w: FW * PXC, h: FH * PXC, res: PXC, d: new Uint8Array(FW * PXC * FH * PXC) }); };
      im.src = url;
    });
  }
  /* Haritadan çalıştırılabilir def üret (async) */
  function prepare(m) {
    if (m.type !== 'line') return Promise.resolve(S.customDef(m));
    return decodePng(m.png).then(function (b) { var d = S.customDef(m, b); d.img = b.img || null; return d; });
  }

  /* ---- PDF / görsel kaynağı ---- */
  var pdfLoading = null;
  function loadPdfLib() {
    if (root.pdfjsLib) return Promise.resolve();
    if (!pdfLoading) pdfLoading = new Promise(function (ok, no) { var sc = document.createElement('script'); sc.src = 'vendor/pdfjs/pdf.min.js'; sc.onload = function () { root.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdfjs/pdf.worker.min.js'; ok(); }; sc.onerror = function () { pdfLoading = null; no(new Error('PDF kütüphanesi yüklenemedi')); }; document.head.appendChild(sc); });
    return pdfLoading;
  }
  function renderPdfPage(doc, n) {
    return doc.getPage(n).then(function (pg) {
      var v1 = pg.getViewport({ scale: 1 }), k = Math.min(1600 / v1.width, 1600 / v1.height), v = pg.getViewport({ scale: k });
      var c = document.createElement('canvas'); c.width = Math.ceil(v.width); c.height = Math.ceil(v.height); var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      return pg.render({ canvasContext: x, viewport: v }).promise.then(function () { return c; });
    });
  }
  /* dosya -> {src: Image|Canvas, pdf: doc|null} */
  function fileSource(file) {
    return new Promise(function (ok, no) {
      var isPdf = /pdf/i.test(file.type) || /\.pdf$/i.test(file.name || '');
      var r = new FileReader();
      r.onerror = function () { no(new Error('Dosya okunamadı')); };
      if (isPdf) {
        r.onload = function () { loadPdfLib().then(function () { return root.pdfjsLib.getDocument({ data: new Uint8Array(r.result) }).promise; }).then(function (doc) { return renderPdfPage(doc, 1).then(function (c) { ok({ src: c, pdf: doc }); }); }).catch(function (e) { no(e); }); };
        r.readAsArrayBuffer(file);
      } else {
        r.onload = function () { var im = new Image(); im.onload = function () { ok({ src: im, pdf: null }); }; im.onerror = function () { no(new Error('Görsel açılamadı')); }; im.src = r.result; };
        r.readAsDataURL(file);
      }
    });
  }

  /* ------------------------------------------------ EDİTÖR */
  function edit(m0, done) {
    var m = JSON.parse(JSON.stringify(m0)), type = m.type;
    var tool = type === 'line' ? 'pen' : type === 'obstacle' ? 'box' : 'none';
    var brush = 2.5, srcImg = null, pdfDoc = null, pdfPage = 1, thr = 128, sel = -1, drag = null;
    var base = document.createElement('canvas'), strokes = document.createElement('canvas'), fin = document.createElement('canvas');
    [base, strokes, fin].forEach(function (c) { c.width = FW * PXC; c.height = FH * PXC; });
    var bx = base.getContext('2d'), sx = strokes.getContext('2d'), fx = fin.getContext('2d');
    var W = type === 'sumo' ? 110 : FW, H = type === 'sumo' ? 110 : type === 'obstacle' ? 120 : FH;

    var o = el('div', 'ov');
    var tools = {
      line: [['pen', '✏️ Çiz'], ['seg', '📏 Düz çizgi'], ['erase', '🧽 Sil'], ['start', '🤖 Başlangıç'], ['fin', '🏁 Bitiş']],
      obstacle: [['box', '📦 Engel çiz'], ['move', '✋ Seç/taşı'], ['start', '🤖 Başlangıç'], ['goal', '🎯 Hedef']],
      sumo: []
    }[type];
    o.innerHTML = '<div class="mcard ed"><h2>🗺️ Harita Editörü <small id="edT"></small></h2>' +
      '<div class="row" style="margin-top:6px"><input id="edName" class="inp" maxlength="30" placeholder="Harita adı" style="flex:2"><label class="lab">Süre <input id="edTl" class="inp" type="number" min="10" max="600" style="width:76px"> sn</label></div>' +
      '<div class="row tb" id="edTools" style="margin-top:8px"></div>' +
      '<div class="row tb" id="edOpt" style="margin-top:6px"></div>' +
      '<div class="edcv"><canvas id="edCv"></canvas></div><p id="edHelp" class="hlp"></p>' +
      '<div class="row"><button class="btn" id="edCancel">İptal</button><button class="btn" id="edExport">⬇ Dışa aktar</button><button class="btn pri" id="edSave">💾 Kaydet ve dene</button></div></div>';
    document.body.appendChild(o);
    var cv = $('#edCv', o), c = cv.getContext('2d');
    $('#edT', o).textContent = type === 'line' ? '· Çizgi Takibi' : type === 'obstacle' ? '· Engelden Kaçış' : '· Sumo';
    $('#edName', o).value = m.name; $('#edTl', o).value = m.tl;
    $('#edName', o).oninput = function () { m.name = this.value; }; $('#edTl', o).oninput = function () { m.tl = clamp(+this.value || 60, 10, 600); };

    var HELP = { pen: 'Parmağınla ya da fareyle siyah çizgi çiz. Gerçek parkurdaki siyah bant gibi düşün.', seg: 'Başlangıç noktasına bas, sürükle, bırak: düz çizgi çizer.', erase: 'Çizgileri silmek için üzerinden geç.',
      start: 'Robotun başlayacağı yere dokun. Yönü aşağıdaki düğmeler ya da kaydırıcıyla seç; kırmızı ok robotun bakacağı yönü gösterir. (Sürükleyerek de çevirebilirsin.)', fin: 'Bitiş bölgesini yerleştirmek için dokun. Tur parkurlarında başlangıca yakın da koyabilirsin; robot uzaklaşıp dönünce biter.',
      box: 'Sürükleyerek dikdörtgen engel çiz.', move: 'Engele dokun: seç, sürükle, taşı. Seçiliyken “Sil” ile kaldır.', goal: 'Sürükleyerek yeşil hedef alanını çiz.', none: 'Ring boyutunu ve rakibi seç.' };

    function rebuildFinal() { fx.fillStyle = '#fff'; fx.fillRect(0, 0, fin.width, fin.height); fx.drawImage(base, 0, 0); fx.drawImage(strokes, 0, 0); }
    function applyImg() {
      bx.clearRect(0, 0, base.width, base.height); if (!srcImg) return;
      var t = document.createElement('canvas'); t.width = base.width; t.height = base.height; var tx = t.getContext('2d', { willReadFrequently: true });
      tx.fillStyle = '#fff'; tx.fillRect(0, 0, t.width, t.height);
      var r = Math.min(t.width / srcImg.width, t.height / srcImg.height), w = srcImg.width * r, h = srcImg.height * r; tx.drawImage(srcImg, (t.width - w) / 2, (t.height - h) / 2, w, h);
      var id = tx.getImageData(0, 0, t.width, t.height), d = id.data;
      for (var i = 0; i < d.length; i += 4) { var l = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11, v = l < thr ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
      bx.putImageData(id, 0, 0);
    }
    function init() {
      if (type === 'line' && m.png) { var im = new Image(); im.onload = function () { sx.drawImage(im, 0, 0); // eski çizimi çizim katmanına al, beyazı şeffaf yap
        var id = sx.getImageData(0, 0, strokes.width, strokes.height), d = id.data; for (var i = 0; i < d.length; i += 4) { if (d[i] > 128) d[i + 3] = 0; else { d[i] = d[i + 1] = d[i + 2] = 0; d[i + 3] = 255; } } sx.putImageData(id, 0, 0); draw(); }; im.src = m.png; }
      layout(); draw();
    }
    function layout() { var avail = Math.min(window.innerWidth - 56, 900); var vh = window.innerHeight * 0.46; var w = Math.min(avail, vh * W / H); cv.style.width = w + 'px'; cv.style.height = (w * H / W) + 'px'; cv.width = W * 3; cv.height = H * 3; }
    var K = 3; // canvas px / cm
    function X(x) { return x * K; } function Y(y) { return (H - y) * K; }
    function pt(e) { var r = cv.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width * W, 0, W), clamp(H - (e.clientY - r.top) / r.height * H, 0, H)]; }

    function drawBot(x, y, deg, col) {
      c.save(); c.translate(X(x), Y(y)); c.rotate(-deg * Math.PI / 180); c.fillStyle = col || '#3b82f6'; c.strokeStyle = '#fff'; c.lineWidth = 2;
      c.beginPath(); c.roundRect(-5.5 * K, -4.8 * K, 11 * K, 9.6 * K, 2 * K); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(7.5 * K, 0); c.lineTo(3 * K, -3 * K); c.lineTo(3 * K, 3 * K); c.fill();
      if (tool === 'start' && col === undefined) { c.strokeStyle = '#ff2a70'; c.lineWidth = 4; c.beginPath(); c.moveTo(6 * K, 0); c.lineTo(20 * K, 0); c.stroke(); c.fillStyle = '#ff2a70'; c.beginPath(); c.moveTo(24 * K, 0); c.lineTo(17 * K, -4 * K); c.lineTo(17 * K, 4 * K); c.fill(); }
      c.restore();
    }
    function draw() {
      c.fillStyle = type === 'sumo' ? '#c3c8d6' : '#f2f4f9'; c.fillRect(0, 0, cv.width, cv.height);
      if (type === 'line') { rebuildFinal(); c.drawImage(fin, 0, 0, cv.width, cv.height); }
      c.strokeStyle = 'rgba(40,50,90,.12)'; c.lineWidth = 1; for (var g = 0; g <= W; g += 10) { c.beginPath(); c.moveTo(X(g), 0); c.lineTo(X(g), cv.height); c.stroke(); } for (g = 0; g <= H; g += 10) { c.beginPath(); c.moveTo(0, Y(g)); c.lineTo(cv.width, Y(g)); c.stroke(); }
      if (type === 'line') {
        c.strokeStyle = '#10b981'; c.fillStyle = 'rgba(16,185,129,.28)'; c.lineWidth = 3; c.beginPath(); c.arc(X(m.fin[0]), Y(m.fin[1]), m.fin[2] * K, 0, 7); c.fill(); c.stroke();
        c.fillStyle = '#065f46'; c.font = '900 ' + 4 * K + 'px sans-serif'; c.textAlign = 'center'; c.fillText('🏁', X(m.fin[0]), Y(m.fin[1]) + 1.5 * K); drawBot(m.start[0], m.start[1], m.start[2]);
      } else if (type === 'obstacle') {
        var gl = m.goal; c.fillStyle = '#bbf7d0'; c.fillRect(X(gl.x), Y(gl.y + gl.h), gl.w * K, gl.h * K); c.fillStyle = '#047857'; c.font = '900 ' + 4 * K + 'px sans-serif'; c.textAlign = 'center'; c.fillText('HEDEF', X(gl.x + gl.w / 2), Y(gl.y + gl.h / 2));
        m.obs.forEach(function (b, i) { c.fillStyle = '#d9a066'; c.strokeStyle = i === sel ? '#ff2a70' : '#c08552'; c.lineWidth = i === sel ? 4 : 2; c.fillRect(X(b.x), Y(b.y + b.h), b.w * K, b.h * K); c.strokeRect(X(b.x), Y(b.y + b.h), b.w * K, b.h * K); });
        drawBot(m.start[0], m.start[1], m.start[2]);
      } else {
        c.fillStyle = '#fff'; c.beginPath(); c.arc(X(55), Y(55), m.R * K, 0, 7); c.fill(); c.fillStyle = '#15151c'; c.beginPath(); c.arc(X(55), Y(55), (m.R - 3.2) * K, 0, 7); c.fill();
        drawBot(31, 55, 0); drawBot(79, 55, 180, '#ef4444');
      }
      if (drag && drag.preview) { c.strokeStyle = '#ff2a70'; c.lineWidth = 3; c.setLineDash([8, 6]); var p = drag.preview; if (p.rect) c.strokeRect(X(p.rect.x), Y(p.rect.y + p.rect.h), p.rect.w * K, p.rect.h * K); if (p.seg) { c.beginPath(); c.moveTo(X(p.seg[0]), Y(p.seg[1])); c.lineTo(X(p.seg[2]), Y(p.seg[3])); c.stroke(); } c.setLineDash([]); }
    }
    function stroke(a, b, erase) { var s = sx; s.save(); s.lineCap = 'round'; s.lineJoin = 'round'; s.lineWidth = (erase ? brush * 2.2 : brush) * PXC; s.strokeStyle = erase ? '#fff' : '#000'; s.beginPath(); s.moveTo(a[0] * PXC, (FH - a[1]) * PXC); s.lineTo(b[0] * PXC, (FH - b[1]) * PXC); s.stroke(); s.restore(); }

    cv.addEventListener('pointerdown', function (e) {
      e.preventDefault(); cv.setPointerCapture(e.pointerId); var p = pt(e); drag = { p0: p, last: p };
      if (tool === 'pen') { stroke(p, p); } else if (tool === 'erase') { stroke(p, p, true); }
      else if (tool === 'start') { m.start = [p[0], p[1], m.start[2]]; drag.orient = true; }
      else if (tool === 'fin') { m.fin = [p[0], p[1], m.fin[2]]; }
      else if (tool === 'move') {
        sel = -1; for (var i = m.obs.length - 1; i >= 0; i--) { var b = m.obs[i]; if (p[0] >= b.x && p[0] <= b.x + b.w && p[1] >= b.y && p[1] <= b.y + b.h) { sel = i; drag.off = [p[0] - b.x, p[1] - b.y]; break; } }
        opts();
      }
      draw();
    });
    cv.addEventListener('pointermove', function (e) {
      if (!drag) return; var p = pt(e);
      if (tool === 'pen' || tool === 'erase') { stroke(drag.last, p, tool === 'erase'); drag.last = p; }
      else if (tool === 'seg') drag.preview = { seg: [drag.p0[0], drag.p0[1], p[0], p[1]] };
      else if (tool === 'start' && drag.orient) { if (Math.hypot(p[0] - m.start[0], p[1] - m.start[1]) > 2) { m.start[2] = (Math.round(Math.atan2(p[1] - m.start[1], p[0] - m.start[0]) * 180 / Math.PI / 5) * 5 + 360) % 360; var ss = $('#edOpt input[type=range]', o), dg = $('#edOpt .dg', o); if (ss) ss.value = m.start[2]; if (dg) dg.textContent = m.start[2] + '°'; } }
      else if (tool === 'fin') { m.fin[0] = p[0]; m.fin[1] = p[1]; }
      else if (tool === 'box' || tool === 'goal') drag.preview = { rect: { x: Math.min(drag.p0[0], p[0]), y: Math.min(drag.p0[1], p[1]), w: Math.abs(p[0] - drag.p0[0]), h: Math.abs(p[1] - drag.p0[1]) } };
      else if (tool === 'move' && sel >= 0 && drag.off) { var b = m.obs[sel]; b.x = clamp(p[0] - drag.off[0], 0, W - b.w); b.y = clamp(p[1] - drag.off[1], 0, H - b.h); }
      draw();
    });
    function end(e) {
      if (!drag) return; var p = pt(e), pv = drag.preview;
      if (tool === 'seg') stroke(drag.p0, p);
      if ((tool === 'box') && pv && pv.rect && pv.rect.w > 3 && pv.rect.h > 3) { m.obs.push(pv.rect); sel = m.obs.length - 1; }
      if (tool === 'goal' && pv && pv.rect && pv.rect.w > 6 && pv.rect.h > 6) m.goal = pv.rect;
      drag = null; draw();
    }
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', function () { drag = null; draw(); });

    function setTool(t) { tool = t; $('#edHelp', o).textContent = HELP[t] || ''; Array.prototype.forEach.call($('#edTools', o).children, function (b) { b.classList.toggle('on', b.dataset.t === t); }); opts(); }
    tools.forEach(function (t) { var b = el('button', 'btn tl', t[1]); b.dataset.t = t[0]; b.onclick = function () { setTool(t[0]); }; $('#edTools', o).appendChild(b); });
    function opts() {
      var box = $('#edOpt', o); box.innerHTML = '';
      function add(h, fn) { var b = el('button', 'btn', h); b.onclick = fn; box.appendChild(b); return b; }
      if (tool === 'start') {
        var setDir = function (d) { m.start[2] = ((Math.round(d) % 360) + 360) % 360; var sl = box.querySelector('input[type=range]'); if (sl) sl.value = m.start[2]; var lb = box.querySelector('.dg'); if (lb) lb.textContent = m.start[2] + '°'; draw(); };
        box.appendChild(el('span', 'lab', 'Yön:'));
        [['→ Sağ', 0], ['↑ Yukarı', 90], ['← Sol', 180], ['↓ Aşağı', 270]].forEach(function (d) { var b = el('button', 'btn', d[0]); b.onclick = function () { setDir(d[1]); }; box.appendChild(b); });
        var r1 = el('button', 'btn', '⟲ 15°'); r1.onclick = function () { setDir(m.start[2] + 15); }; box.appendChild(r1);
        var r2 = el('button', 'btn', '⟳ 15°'); r2.onclick = function () { setDir(m.start[2] - 15); }; box.appendChild(r2);
        var sl = el('label', 'lab', '<input type="range" min="0" max="359" step="5" value="' + (((Math.round(m.start[2]) % 360) + 360) % 360) + '"> <b class="dg">' + (((Math.round(m.start[2]) % 360) + 360) % 360) + '°</b>');
        sl.querySelector('input').oninput = function () { setDir(+this.value); }; box.appendChild(sl);
        return;
      }
      if (type === 'line') {
        var sz = el('label', 'lab', 'Kalınlık <input type="range" min="1.5" max="5" step=".5" value="' + brush + '">'); sz.querySelector('input').oninput = function () { brush = +this.value; }; box.appendChild(sz);
        if (tool === 'fin') { var fr = el('label', 'lab', 'Bitiş boyutu <input type="range" min="4" max="14" step="1" value="' + m.fin[2] + '">'); fr.querySelector('input').oninput = function () { m.fin[2] = +this.value; draw(); }; box.appendChild(fr); }
        var up = el('label', 'btn', '📄 PDF / görsel yükle<input type="file" accept="application/pdf,.pdf,image/*" hidden>'); up.querySelector('input').onchange = function () {
          var f = this.files[0]; if (!f) return; $('#edHelp', o).textContent = 'Dosya okunuyor…';
          fileSource(f).then(function (r) { srcImg = r.src; pdfDoc = r.pdf; pdfPage = 1; applyImg(); draw(); opts(); $('#edHelp', o).textContent = 'Yüklendi. Çizgiler koyu görünmüyorsa “Eşik” kaydırıcısını oynat.'; }).catch(function (e) { $('#edHelp', o).textContent = '⚠️ ' + e.message; }); };
        box.appendChild(up);
        if (pdfDoc && pdfDoc.numPages > 1) { var pg = el('label', 'lab', 'Sayfa <input class="inp" type="number" min="1" max="' + pdfDoc.numPages + '" value="' + pdfPage + '" style="width:64px"> / ' + pdfDoc.numPages); pg.querySelector('input').onchange = function () { var n = clamp(+this.value || 1, 1, pdfDoc.numPages); pdfPage = n; renderPdfPage(pdfDoc, n).then(function (c) { srcImg = c; applyImg(); draw(); }); }; box.appendChild(pg); }
        if (srcImg) { var th = el('label', 'lab', 'Eşik <input type="range" min="40" max="220" value="' + thr + '">'); th.querySelector('input').oninput = function () { thr = +this.value; applyImg(); draw(); }; box.appendChild(th); add('🗑 Görseli kaldır', function () { srcImg = null; pdfDoc = null; applyImg(); draw(); opts(); }); }
        add('↺ Hepsini temizle', function () { if (!confirm('Tüm çizgiler silinsin mi?')) return; sx.clearRect(0, 0, strokes.width, strokes.height); srcImg = null; applyImg(); draw(); opts(); });
      } else if (type === 'obstacle') {
        if (tool === 'move' && sel >= 0) add('🗑 Seçili engeli sil', function () { m.obs.splice(sel, 1); sel = -1; opts(); draw(); });
        add('↺ Engelleri temizle', function () { m.obs = []; sel = -1; draw(); });
      } else {
        var rr = el('label', 'lab', 'Ring yarıçapı <input type="range" min="30" max="52" value="' + m.R + '"> <b>' + m.R + '</b> cm'); rr.querySelector('input').oninput = function () { m.R = +this.value; rr.querySelector('b').textContent = m.R; draw(); }; box.appendChild(rr);
        var os = el('label', 'lab', 'Rakip <select class="inp">' + Object.keys(S.OPPS).map(function (k) { return '<option value="' + k + '"' + (m.opp === k ? ' selected' : '') + '>' + S.OPPS[k].name + '</option>'; }).join('') + '</select>'); os.querySelector('select').onchange = function () { m.opp = this.value; }; box.appendChild(os);
      }
    }
    function finalize() {
      if (type === 'line') { rebuildFinal(); m.png = fin.toDataURL('image/png'); }
      m.name = (m.name || 'Haritam').trim() || 'Haritam'; return m;
    }
    $('#edCancel', o).onclick = function () { o.remove(); };
    $('#edSave', o).onclick = function () { var r = finalize(); o.remove(); done(r, true); };
    $('#edExport', o).onclick = function () { exportMap(finalize()); };
    window.addEventListener('resize', function rz() { if (!document.body.contains(o)) { window.removeEventListener('resize', rz); return; } layout(); draw(); });
    setTool(tool); init();
  }

  function exportMap(m) {
    var blob = new Blob([JSON.stringify(m)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = (m.name || 'harita').replace(/[^\w\-ğüşöçıİĞÜŞÖÇ ]/g, '_') + '.mbotmap.json'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function validate(m) {
    if (!m || m.v !== 1 || ['line', 'obstacle', 'sumo'].indexOf(m.type) < 0) return null;
    m.id = uid(); m.name = String(m.name || 'İçe aktarılan').slice(0, 30); m.tl = clamp(+m.tl || 120, 10, 600);
    if (m.type === 'obstacle') { if (!m.start || !m.goal || !Array.isArray(m.obs)) return null; }
    if (m.type === 'line') { if (!m.start || !m.fin) return null; if (typeof m.png !== 'string' || m.png.indexOf('data:image/') !== 0) m.png = ''; }
    if (m.type === 'sumo') { m.R = clamp(+m.R || 42, 30, 52); if (!S.OPPS[m.opp]) m.opp = 'savasci'; }
    return m;
  }
  /* PDF/görselden doğrudan çizgi haritası */
  function fromImage(file, cb, fail) {
    fileSource(file).then(function (r) {
      var im = r.src, c = document.createElement('canvas'); c.width = FW * PXC; c.height = FH * PXC; var x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      var k = Math.min(c.width / im.width, c.height / im.height), w = im.width * k, h = im.height * k; x.drawImage(im, (c.width - w) / 2, (c.height - h) / 2, w, h);
      var id = x.getImageData(0, 0, c.width, c.height), d = id.data; for (var i = 0; i < d.length; i += 4) { var l = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11, v = l < 128 ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; } x.putImageData(id, 0, 0);
      var m = blank('line'); m.name = (file.name || 'Parkur').replace(/\.[^.]+$/, '').slice(0, 30); m.png = c.toDataURL('image/png'); cb(m);
    }).catch(function (e) { if (fail) fail(e); });
  }

  root.MBMaps = {
    list: function () { return list; }, blank: blank, prepare: prepare, edit: edit, exportMap: exportMap, validate: validate, fromImage: fromImage,
    add: function (m) { var i = list.findIndex(function (x) { return x.id === m.id; }); if (i >= 0) list[i] = m; else list.push(m); save(); },
    remove: function (id) { list = list.filter(function (x) { return x.id !== id; }); save(); },
    get: function (id) { return list.filter(function (x) { return x.id === id; })[0]; }
  };
})(window);
