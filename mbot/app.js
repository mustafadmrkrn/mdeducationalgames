/* mBot Simülatör — arayüz, çizim, editör bağlama */
(function () {
  'use strict';
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function el(t, c, h) { var e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; }
  var DEG = Math.PI / 180, S = window.MBSim, B = window.MBBlocks;
  var MODES = [
    { k: 'line', name: 'Çizgi Takibi', ic: '〰️', desc: 'Siyah çizgiyi izle' },
    { k: 'obstacle', name: 'Engelden Kaçış', ic: '🚧', desc: 'Engelleri aş' },
    { k: 'sumo', name: 'Sumo', ic: '🥋', desc: 'Rakibi ringden it' }
  ];
  var KEY = 'mdg_mbot_v1', save = { s: {}, b: {}, p: {}, mode: 'line', idx: 0, tab: 'blocks' };
  try { var raw = localStorage.getItem(KEY); if (raw) { var o = JSON.parse(raw); if (o && o.s) save = Object.assign(save, o); } } catch (e) { }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { } }
  var cust = null; /* özel harita def */
  function lvKey() { return cust ? cust.id : mode + (idx + 1); }
  function totalStars() { var t = 0; for (var k in save.s) t += save.s[k]; return t; }

  var mode = save.mode || 'line', idx = save.idx || 0, tab = 'blocks', ws = null, pyDirty = false;
  var world = null, runner = null, running = false, speedI = 0, SPEEDS = [1, 2, 4, 8], acc = 0, idleT = 0, attempts = 0, hintsShown = 0, lastErr = null;
  var mute = false, AC = null, lastDom = 0, endHandled = false;

  /* ============================== SES */
  function ac() { if (mute) return null; if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } } if (AC.state === 'suspended') AC.resume(); return AC; }
  function tone(f, d, type, v, delay, slide) {
    var a = ac(); if (!a) return; var o = a.createOscillator(), g = a.createGain(), t = a.currentTime + (delay || 0);
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v || .06, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + .02);
  }
  function sfx(k) {
    if (k === 'win') [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, .4, 'triangle', .07, i * .09); });
    else if (k === 'fail') tone(240, .35, 'sawtooth', .06, 0, 70);
    else if (k === 'go') tone(660, .12, 'square', .04, 0, 990);
    else if (k === 'click') tone(520, .05, 'square', .02);
  }
  function toast(t) { var e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { e.classList.remove('on'); }, 2200); }

  /* ============================== KONSOL */
  var conEl = $('#con');
  function log(text, cls) { var d = el('div', 'cl ' + (cls || '')); d.textContent = text; conEl.appendChild(d); conEl.scrollTop = conEl.scrollHeight; while (conEl.children.length > 120) conEl.removeChild(conEl.firstChild); }
  function clearLog() { conEl.innerHTML = ''; }

  /* ============================== BLOCKLY */
  function initBlockly() {
    if (!window.Blockly) { $('#blocklyDiv').innerHTML = '<div class="nob">Blok editörü yüklenemedi. Python sekmesini kullanabilirsin.</div>'; return; }
    B.register(Blockly);
    ws = Blockly.inject('blocklyDiv', {
      toolbox: B.TOOLBOX, theme: B.theme(Blockly), renderer: 'zelos', media: 'vendor/blockly/media/', sounds: false,
      grid: { spacing: 26, length: 2, colour: '#262a52', snap: true },
      zoom: { controls: false, wheel: true, startScale: window.innerWidth < 700 ? .75 : .9, minScale: .4, maxScale: 1.6 },
      move: { scrollbars: true, drag: true, wheel: false }, trashcan: true
    });
    ws.addChangeListener(function (e) {
      if (e.isUiEvent) return;
      if (!pyDirty) syncPyFromBlocks();
      saveProgram();
    });
    new ResizeObserver(function () { Blockly.svgResize(ws); }).observe($('#blocklyDiv'));
  }
  function blocksCode() { if (!ws) return ''; try { return 'import mbot\n' + Blockly.Python.workspaceToCode(ws).replace(/^\s+/, ''); } catch (e) { return '# Bloklardan kod üretilemedi: ' + e.message + '\n'; } }
  function syncPyFromBlocks() { var c = blocksCode(); $('#pyTa').value = c; pyRender(); }

  /* ============================== PYTHON EDİTÖR */
  var ta = $('#pyTa'), hlEl = $('#pyHl'), gut = $('#pyGut'), errEl = $('#pyErr');
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  var KWS = 'def|if|elif|else|while|for|in|return|import|from|and|or|not|True|False|None|break|continue|global|pass|is';
  var RX = new RegExp('(#[^\\n]*)|(\'[^\'\\n]*\'|"[^"\\n]*")|\\b(' + KWS + ')\\b|\\b(mbot|time|math|random|print|range|len|abs|min|max|int|float|str|round)\\b|(\\b\\d+(?:\\.\\d+)?\\b)|(\\.(?:forward|backward|turn_left|turn_right|turn_angle|drive|stop|distance|line_left|line_right|wait|led|beep|sleep|time|randint|sqrt))', 'g');
  function pyRender() {
    var src = ta.value;
    hlEl.innerHTML = esc(src).replace(RX, function (m, c, s, k, b, n, f) {
      if (c) return '<i class="c">' + c + '</i>'; if (s) return '<i class="s">' + s + '</i>'; if (k) return '<i class="k">' + k + '</i>';
      if (b) return '<i class="b">' + b + '</i>'; if (n) return '<i class="n">' + n + '</i>'; if (f) return '<i class="f">' + f + '</i>'; return m;
    }) + '\n';
    var n = src.split('\n').length, g = ''; for (var i = 1; i <= n; i++) g += i + '\n'; gut.textContent = g;
    syncScroll();
  }
  function syncScroll() { hlEl.scrollTop = ta.scrollTop; hlEl.scrollLeft = ta.scrollLeft; gut.scrollTop = ta.scrollTop; moveErr(); }
  function moveErr() { if (lastErr && lastErr.line) { errEl.style.display = 'block'; errEl.style.top = (12 + (lastErr.line - 1) * 21 - ta.scrollTop) + 'px'; } else errEl.style.display = 'none'; }
  ta.addEventListener('input', function () { pyDirty = true; lastErr = null; pyRender(); saveProgram(); $('#pyNote').hidden = false; });
  ta.addEventListener('scroll', syncScroll);
  ta.addEventListener('keydown', function (e) {
    if (e.key === 'Tab') { e.preventDefault(); var s = ta.selectionStart, en = ta.selectionEnd; ta.value = ta.value.slice(0, s) + '    ' + ta.value.slice(en); ta.selectionStart = ta.selectionEnd = s + 4; ta.dispatchEvent(new Event('input')); }
    else if (e.key === 'Enter') {
      var st = ta.selectionStart, before = ta.value.slice(0, st), ln = before.slice(before.lastIndexOf('\n') + 1), ind = /^ */.exec(ln)[0];
      if (/:\s*$/.test(ln)) ind += '    ';
      e.preventDefault(); ta.value = before + '\n' + ind + ta.value.slice(ta.selectionEnd); ta.selectionStart = ta.selectionEnd = st + 1 + ind.length; ta.dispatchEvent(new Event('input'));
    }
  });
  function setTab(t) {
    tab = t; save.tab = t; persist();
    $('#tabB').classList.toggle('on', t === 'blocks'); $('#tabP').classList.toggle('on', t === 'py');
    $('#blocklyWrap').hidden = t !== 'blocks'; $('#pyWrap').hidden = t !== 'py';
    if (t === 'py') { if (!pyDirty) syncPyFromBlocks(); pyRender(); ta.focus({ preventScroll: true }); }
    else if (ws) setTimeout(function () { Blockly.svgResize(ws); }, 30);
  }
  $('#tabB').onclick = function () { setTab('blocks'); };
  $('#tabP').onclick = function () { setTab('py'); };
  $('#pyRefresh').onclick = function () { if (confirm('Python kodunu bloklardan yeniden üretmek, yazdığın değişiklikleri silecek. Devam edilsin mi?')) { pyDirty = false; syncPyFromBlocks(); $('#pyNote').hidden = true; saveProgram(); } };

  function saveProgram() {
    var rec = { tab: tab, py: ta.value, dirty: pyDirty };
    if (ws) { try { rec.blocks = Blockly.serialization.workspaces.save(ws); } catch (e) { } }
    save.p[lvKey()] = rec; if (!cust) { save.mode = mode; save.idx = idx; } persist();
  }
  function loadProgram() {
    var rec = save.p[lvKey()]; lastErr = null;
    if (ws) {
      pyDirty = !!(rec && rec.dirty);
      Blockly.Events.disable();
      try { ws.clear(); Blockly.serialization.workspaces.load(rec && rec.blocks ? rec.blocks : B.starters[mode](), ws); } catch (e) { ws.clear(); }
      Blockly.Events.enable();
      ta.value = pyDirty && rec && rec.py ? rec.py : blocksCode();
    } else { pyDirty = true; ta.value = rec && rec.py ? rec.py : B.pyStarters[mode]; }
    $('#pyNote').hidden = !pyDirty; pyRender();
    setTab(ws ? (rec && rec.tab ? rec.tab : 'blocks') : 'py');
  }
  $('#exBtn').onclick = function () {
    if (!confirm('Bu bölümün örnek (başlangıç) programı yüklensin mi? Şu anki programın silinir.')) return;
    pyDirty = false; lastErr = null;
    if (ws) { Blockly.Events.disable(); ws.clear(); Blockly.serialization.workspaces.load(B.starters[mode](), ws); Blockly.Events.enable(); }
    if (tab === 'py') { if (ws) { syncPyFromBlocks(); $('#pyNote').hidden = true; } else { ta.value = B.pyStarters[mode]; pyDirty = true; pyRender(); } }
    else if (ws) syncPyFromBlocks();
    saveProgram(); toast('Örnek program yüklendi');
  };
  $('#pyStart').onclick = function () { if (!confirm('Python için başlangıç şablonu yüklensin mi? (Şu anki Python kodun silinir.)')) return; ta.value = B.pyStarters[mode]; pyDirty = true; lastErr = null; pyRender(); saveProgram(); $('#pyNote').hidden = false; };
  $('#clearBtn').onclick = function () {
    if (!confirm('Tüm program temizlensin mi?')) return;
    if (tab === 'blocks' && ws) { ws.clear(); } else { ta.value = 'import mbot\n\n'; pyDirty = true; pyRender(); }
    saveProgram();
  };

  /* ============================== BÖLÜM / DÜNYA */
  var def = null, cv = $('#cv'), cx = cv.getContext('2d'), stat = document.createElement('canvas'), sc = 1, ox = 0, oy = 0, dpr = 1, CWpx = 0, CHpx = 0;
  function curDef() { return cust || S.LEVELS[mode][idx]; }
  function newWorld() { def = curDef(); world = new S.World(def, mode); runner = null; running = false; acc = 0; idleT = 0; endHandled = false; setRunBtn(); fitCanvas(); }
  function loadLevel(m, i) {
    cust = null;
    mode = m; idx = i; save.mode = m; save.idx = i; persist();
    clearLog(); attempts = 0; hintsShown = 0; lastErr = null;
    var d = curDef();
    $('#lvTitle').innerHTML = cust ? '<b>🗺 HARİTA</b> · ' + esc(d.name) : '<b>' + MODES.filter(function (x) { return x.k === m; })[0].name.toUpperCase() + '</b> · Bölüm ' + (i + 1) + ': ' + d.name;
    $('#task').innerHTML = d.task;
    $('#gain').textContent = d.gain;
    renderHints(); renderChips(); loadProgram(); newWorld();
    log('Hazır. ▶ Çalıştır’a bas.', 'sys');
    closeOv();
  }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function loadCustom(d) {
    if (running) stopRun();
    cust = d; mode = d.type; idx = 0; clearLog(); attempts = 0; hintsShown = 0; lastErr = null;
    $('#lvTitle').innerHTML = '<b>🗺 HARİTA</b> · ' + esc(d.name); $('#task').innerHTML = d.task; $('#gain').textContent = d.gain;
    renderHints(); renderChips(); loadProgram(); newWorld(); log('Özel harita yüklendi. ▶ Çalıştır’a bas.', 'sys'); closeOv(); showPane('sim');
  }
  function renderChips() {
    $$('#modes button').forEach(function (b) { b.classList.toggle('on', cust ? b.dataset.k === 'custom' : b.dataset.k === mode); });
    var box = $('#chips'); box.innerHTML = '';
    if (cust) { var cb = el('button', 'chip on', '<b>🗺</b><small>' + esc(cust.name).slice(0, 8) + '</small>'); cb.onclick = openMaps; box.appendChild(cb); $('#stars').textContent = '★ ' + totalStars() + '/36'; return; }
    for (var i = 0; i < 4; i++) {
      var k = mode + (i + 1), s = save.s[k] || 0, b = el('button', 'chip' + (i === idx ? ' on' : ''), '<b>' + (i + 1) + '</b><small>' + (s ? '★★★'.slice(0, s) : '·') + '</small>');
      (function (ii) { b.onclick = function () { if (running) stopRun(); loadLevel(mode, ii); }; })(i); box.appendChild(b);
    }
    $('#stars').textContent = '★ ' + totalStars() + '/36';
  }
  function renderHints() {
    var d = curDef(), h = $('#hints'); h.innerHTML = '';
    if (d.custom) { h.appendChild(el('div', 'hint', 'Bu senin haritan. Programını yaz, ▶ ile dene; kazanamazsan haritayı ✏️ düzenleyip zorluğu ayarlayabilirsin. <b>Haritalarım</b> menüsünden düzenle/dışa aktar.')); var eb = el('div', 'hint lock', '<span>✏️ Haritayı düzenle</span><span>›</span>'); eb.onclick = function () { editMap(MBMaps.get(cust.id.slice(1))); }; h.appendChild(eb); return; }
    d.hints.forEach(function (t, i) {
      if (i < hintsShown) h.appendChild(el('div', 'hint', '<b>İpucu ' + (i + 1) + ':</b> ' + t));
      else { var b = el('div', 'hint lock', '<span>🔒 İpucu ' + (i + 1) + ' (aç)</span><span>›</span>'); b.onclick = function () { if (i === hintsShown) { hintsShown++; renderHints(); } else toast('Önce önceki ipucunu aç'); }; h.appendChild(b); }
    });
    if (hintsShown >= d.hints.length) {
      var s = el('div', 'hint lock', '<span>💡 Örnek çözümü göster</span><span>›</span>');
      s.onclick = function () { if (!confirm('Örnek çözüm Python sekmesine yüklenecek ve şu anki Python kodun silinecek. Emin misin?')) return; ta.value = d.ref; pyDirty = true; pyRender(); setTab('py'); saveProgram(); };
      h.appendChild(s);
    }
  }
  $('#modes').innerHTML = MODES.map(function (m) { return '<button data-k="' + m.k + '"><i>' + m.ic + '</i><span>' + m.name + '</span></button>'; }).join('');
  $('#modes').insertAdjacentHTML('beforeend', '<button data-k="custom"><i>🗺️</i><span>Haritalarım</span></button>');
  $$('#modes button').forEach(function (b) { b.onclick = function () { if (running) stopRun(); if (b.dataset.k === 'custom') openMaps(); else loadLevel(b.dataset.k, 0); }; });

  /* ============================== ÇALIŞTIR */
  function setRunBtn() { var b = $('#runBtn'); b.innerHTML = running ? '⏹ Durdur' : '▶ Çalıştır'; b.classList.toggle('stop', running); }
  function getCode() { return tab === 'py' || !ws ? ta.value : blocksCode(); }
  function startRun() {
    if (running) { stopRun(); return; }
    var code = getCode();
    lastErr = null; moveErr();
    var w = new S.World(curDef(), mode), mods = S.makeAPI(w, { beep: function (f, ms) { tone(f, ms / 1000, 'square', .04); }, print: function (t) { log(t, 'out'); } }), r;
    try { r = new PyRun.Runner(code, {}, { modules: mods, print: function (s) { log(s, 'out'); } }); }
    catch (e) { showError(e); return; }
    clearLog(); attempts++; world = w; runner = r; w.status = 'running'; running = true; acc = 0; idleT = 0; endHandled = false; setRunBtn(); sfx('go'); ac();
    log('Program başladı…', 'sys');
    if (innerWidth <= 980) showPane('sim');
  }
  function stopRun() { running = false; setRunBtn(); if (runner) log('Durduruldu.', 'sys'); newWorld(); }
  function showError(e) {
    lastErr = e; var msg = (e.type || 'Hata') + (e.line ? ' · satır ' + e.line : '') + ': ' + (e.msg || e.message);
    log('⚠ ' + msg, 'err'); moveErr(); sfx('fail');
    if (tab === 'py' && e.line) { var lines = ta.value.split('\n'), pos = 0; for (var i = 0; i < e.line - 1; i++) pos += lines[i].length + 1; ta.focus({ preventScroll: true }); ta.setSelectionRange(pos, pos + (lines[e.line - 1] || '').length); }
    else if (tab !== 'py' && e.line) log('İpucu: Python sekmesinde ' + e.line + '. satıra bak.', 'sys');
    banner('⚠ ' + msg, 'bad');
  }
  var bt = null;
  function banner(h, cls, ms) { var b = $('#banner'); b.innerHTML = h; b.className = 'on ' + (cls || ''); clearTimeout(bt); bt = setTimeout(function () { b.className = ''; }, ms || 4200); }
  $('#runBtn').onclick = startRun;
  $('#resetBtn').onclick = function () { if (running) running = false; setRunBtn(); newWorld(); clearLog(); log('Sıfırlandı.', 'sys'); };
  $('#speedBtn').onclick = function () { speedI = (speedI + 1) % SPEEDS.length; this.textContent = '⏩ ' + SPEEDS[speedI] + '×'; };
  $('#snd').onclick = function () { mute = !mute; this.textContent = mute ? '🔇' : '🔊'; };

  function starsFor(t) { return t <= def.t3 ? 3 : t <= def.t2 ? 2 : 1; }
  function onEnd() {
    endHandled = true; running = false; setRunBtn();
    var w = world, st = w.status;
    if (st === 'won') {
      var stars = cust ? 0 : starsFor(w.t), k = lvKey(); if (stars > (save.s[k] || 0)) save.s[k] = stars; if (!save.b[k] || w.t < save.b[k]) save.b[k] = Math.round(w.t * 10) / 10; persist(); renderChips();
      if (window.MDGAuth && !cust) MDGAuth.report({ level: lvKey(), ok: true, stars: stars, secs: w.t, score: stars });
      sfx('win'); log('🏆 ' + w.reason + ' (' + w.t.toFixed(1) + ' sn)', 'ok'); banner('🎉 ' + w.reason, 'ok', 1500);
      setTimeout(function () { showWin(stars); }, 1300);
    } else {
      if (window.MDGAuth && !cust) MDGAuth.report({ level: lvKey(), ok: false, stars: 0, secs: w.t });
      sfx('fail'); log('❌ ' + w.reason, 'err'); banner(failMsg(w), 'bad', 6000);
      if (attempts >= 2 && hintsShown < attempts - 1) { hintsShown++; renderHints(); }
    }
  }
  function failMsg(w) {
    var m = '❌ ' + w.reason;
    if (mode === 'line' && w.reason.indexOf('kaybettin') >= 0) m += ' Sensörler çizgiyi göremeyince robot ne yapmalı? Son gördüğü yöne dönmeli.';
    if (mode === 'obstacle' && w.reason.indexOf('çarptın') >= 0) m += ' Engele daha erken tepki ver ya da dönüşü büyüt.';
    if (mode === 'sumo' && w.reason.indexOf('düştün') >= 0) m += ' Beyaz kenarı gören sensörü en üstteki koşul yap.';
    if (w.reason.indexOf('Program bitti') >= 0) m += ' İpucu: sürekli tekrar için while True kullan.';
    return m;
  }
  function frame(now) {
    var dtReal = Math.min(.05, (now - frame.last) / 1000 || 0); frame.last = now;
    if (running && world && world.status === 'running') {
      acc += dtReal * SPEEDS[speedI]; var n = 0;
      while (acc >= S.DT && n < 2000) {
        if (world.countdown <= 0 && !runner.done) { runner.step(world.t * 1000); if (runner.done && runner.error) { running = false; setRunBtn(); showError(runner.error); world.finish('lost', 'Programda hata var.'); endHandled = true; break; } if (runner.done && !runner.error) { world.setMotors(world.bot, 0, 0); } }
        world.step(S.DT); acc -= S.DT; n++;
        if (world.status !== 'running') break;
      }
      if (runner && runner.done && !runner.error && world.status === 'running') {
        var b = world.bot; if (Math.abs(b.vl) + Math.abs(b.vr) < 0.3) idleT += dtReal; else idleT = 0;
        if (idleT > 1.2) world.finish('lost', 'Program bitti ama hedefe ulaşılamadı.');
      }
      if (world.status !== 'running' && !endHandled) onEnd();
    }
    draw(now); updDom(now);
    requestAnimationFrame(frame);
  }

  /* ============================== ÇİZİM */
  function fitCanvas() {
    var wrap = $('#cvwrap'); if (!def) return;
    var aspect = def.size[0] / def.size[1], w = wrap.parentNode.getBoundingClientRect().width;
    wrap.style.aspectRatio = (def.size[0] + 6) + '/' + (def.size[1] + 6);
    var r = wrap.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2.5); CWpx = r.width; CHpx = r.height;
    if (CWpx < 10) return;
    cv.width = Math.round(CWpx * dpr); cv.height = Math.round(CHpx * dpr);
    var pad = Math.max(8, CWpx * .015); sc = Math.min((CWpx - 2 * pad) / def.size[0], (CHpx - 2 * pad) / def.size[1]);
    ox = (CWpx - def.size[0] * sc) / 2; oy = (CHpx - def.size[1] * sc) / 2;
    stat.width = cv.width; stat.height = cv.height; buildStatic(); void aspect; void w;
  }
  function X(x) { return ox + x * sc; } function Y(y) { return oy + (def.size[1] - y) * sc; }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function buildStatic() {
    var c = stat.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#0c0f22'; c.fillRect(0, 0, CWpx, CHpx);
    var w = def.size[0] * sc, h = def.size[1] * sc;
    c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 24; c.fillStyle = mode === 'sumo' ? '#c3c8d6' : '#f2f4f9'; rr(c, ox, oy, w, h, 10); c.fill(); c.restore();
    c.save(); rr(c, ox, oy, w, h, 10); c.clip();
    c.strokeStyle = 'rgba(40,50,90,.09)'; c.lineWidth = 1;
    for (var gx = 0; gx <= def.size[0]; gx += 10) { c.beginPath(); c.moveTo(X(gx), oy); c.lineTo(X(gx), oy + h); c.stroke(); }
    for (var gy = 0; gy <= def.size[1]; gy += 10) { c.beginPath(); c.moveTo(ox, Y(gy)); c.lineTo(ox + w, Y(gy)); c.stroke(); }
    if (mode === 'line' && world.bmp) {
      var Bm = world.bmp, tc = document.createElement('canvas'); tc.width = Bm.w; tc.height = Bm.h; var tx = tc.getContext('2d'), im = tx.createImageData(Bm.w, Bm.h);
      for (var pi = 0; pi < Bm.d.length; pi++) { var vv = Bm.d[pi] ? 17 : 255; im.data[pi * 4] = im.data[pi * 4 + 1] = im.data[pi * 4 + 2] = vv; im.data[pi * 4 + 3] = Bm.d[pi] ? 255 : 0; } tx.putImageData(im, 0, 0);
      c.drawImage(tc, ox, oy, w, h);
      var F = world.fin; c.fillStyle = 'rgba(16,185,129,.3)'; c.strokeStyle = '#10b981'; c.lineWidth = 2; c.beginPath(); c.arc(X(F[0]), Y(F[1]), F[2] * sc, 0, 7); c.fill(); c.stroke();
      c.font = '900 ' + Math.max(12, sc * 5) + 'px sans-serif'; c.textAlign = 'center'; c.fillStyle = '#065f46'; c.fillText('🏁', X(F[0]), Y(F[1]) + sc * 1.8);
    } else if (mode === 'line') {
      var P = world.track.pts; c.strokeStyle = '#111'; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = world.track.hw * 2 * sc;
      c.beginPath(); P.forEach(function (p, i) { if (i) c.lineTo(X(p[0]), Y(p[1])); else c.moveTo(X(p[0]), Y(p[1])); }); c.closePath(); c.stroke();
      var a = P[0], b = P[1], ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      c.save(); c.translate(X(a[0]), Y(a[1])); c.rotate(-ang); c.fillStyle = '#34d399'; c.fillRect(-1.2 * sc, -6 * sc, 2.4 * sc, 12 * sc);
      c.fillStyle = '#fff'; for (var k = 0; k < 4; k++) c.fillRect(-1.2 * sc, (-6 + k * 3) * sc, 1.2 * sc, 1.5 * sc);
      c.restore();
      c.fillStyle = '#065f46'; c.font = '900 ' + Math.max(9, sc * 3.2) + 'px Nunito Sans,sans-serif'; c.textAlign = 'center'; c.fillText('BAŞLA', X(a[0]), Y(a[1]) + 12 * sc);
    } else if (mode === 'obstacle') {
      var g = world.goal; c.fillStyle = '#bbf7d0'; c.fillRect(X(g.x), Y(g.y + g.h), g.w * sc, g.h * sc);
      c.strokeStyle = 'rgba(16,160,90,.35)'; c.lineWidth = 2; for (var s = -g.h; s < g.w + g.h; s += 8) { c.beginPath(); c.moveTo(X(g.x + s), Y(g.y + g.h)); c.lineTo(X(g.x + s + g.h), Y(g.y)); c.stroke(); }
      c.fillStyle = '#047857'; c.font = '900 ' + Math.max(10, sc * 4) + 'px Nunito Sans,sans-serif'; c.textAlign = 'center'; c.save(); c.translate(X(g.x + g.w / 2), Y(g.y + g.h / 2)); c.rotate(-Math.PI / 2); c.fillText('HEDEF', 0, 4); c.restore();
      world.obs.forEach(function (o) {
        c.save(); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 8; c.shadowOffsetY = 3; c.fillStyle = '#c08552'; rr(c, X(o.x), Y(o.y + o.h), o.w * sc, o.h * sc, 4); c.fill(); c.restore();
        c.fillStyle = '#d9a066'; rr(c, X(o.x) + 3, Y(o.y + o.h) + 3, o.w * sc - 6, o.h * sc - 6, 3); c.fill();
        c.strokeStyle = 'rgba(90,50,20,.35)'; c.lineWidth = 1; for (var q = 1; q < 6; q++) { c.beginPath(); c.moveTo(X(o.x) + 4, Y(o.y + o.h) + 4 + q * (o.h * sc - 8) / 6); c.lineTo(X(o.x + o.w) - 4, Y(o.y + o.h) + 4 + q * (o.h * sc - 8) / 6); c.stroke(); }
      });
    } else {
      var R = world.ring; c.fillStyle = '#fff'; c.beginPath(); c.arc(X(R.cx), Y(R.cy), R.R * sc, 0, 7); c.fill();
      c.fillStyle = '#15151c'; c.beginPath(); c.arc(X(R.cx), Y(R.cy), (R.R - R.band) * sc, 0, 7); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 1.5; c.beginPath(); c.arc(X(R.cx), Y(R.cy), 14 * sc, 0, 7); c.stroke();
      c.beginPath(); c.moveTo(X(R.cx - 5), Y(R.cy)); c.lineTo(X(R.cx + 5), Y(R.cy)); c.moveTo(X(R.cx), Y(R.cy - 5)); c.lineTo(X(R.cx), Y(R.cy + 5)); c.stroke();
    }
    c.restore();
    c.strokeStyle = 'rgba(120,130,200,.5)'; c.lineWidth = 2; rr(c, ox, oy, w, h, 10); c.stroke();
  }
  function drawBot(c, b, pal, alive, fallT) {
    var s = sc, f = 1; if (!alive) { f = Math.max(0, 1 - (world.t - fallT) / 0.7); if (f <= 0) return; }
    c.save(); c.translate(X(b.x), Y(b.y)); c.rotate(-b.th); c.scale(f, f);
    // gölge
    c.fillStyle = 'rgba(0,0,0,.25)'; rr(c, -5.2 * s, -4.4 * s, 11 * s, 10 * s, 2 * s); c.fill();
    // tekerlekler
    c.fillStyle = '#16181f'; rr(c, -3.4 * s, -6.5 * s, 6.4 * s, 1.9 * s, .6 * s); c.fill(); rr(c, -3.4 * s, 4.6 * s, 6.4 * s, 1.9 * s, .6 * s); c.fill();
    c.strokeStyle = '#3a3e4d'; c.lineWidth = Math.max(.6, s * .25); for (var i = -2; i <= 2; i++) { c.beginPath(); c.moveTo((i * 1.2) * s, -6.5 * s); c.lineTo((i * 1.2) * s, -4.6 * s); c.moveTo((i * 1.2) * s, 4.6 * s); c.lineTo((i * 1.2) * s, 6.5 * s); c.stroke(); }
    // gövde
    var g = c.createLinearGradient(0, -5 * s, 0, 5 * s); g.addColorStop(0, pal[0]); g.addColorStop(1, pal[1]);
    c.fillStyle = g; rr(c, -5.4 * s, -4.8 * s, 10.8 * s, 9.6 * s, 1.8 * s); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = Math.max(.8, s * .2); c.stroke();
    // üst kart
    c.fillStyle = pal[2]; rr(c, -3.6 * s, -3.4 * s, 6.6 * s, 6.8 * s, 1 * s); c.fill();
    c.fillStyle = 'rgba(0,0,0,.18)'; for (var r = 0; r < 3; r++) for (var q = 0; q < 3; q++) { c.beginPath(); c.arc((-2 + q * 1.6) * s, (-1.6 + r * 1.6) * s, .35 * s, 0, 7); c.fill(); }
    // led
    var L = world.bot.led; if (pal === PAL_BOT && (L[0] || L[1] || L[2])) {
      var rg = c.createRadialGradient(0, 0, 0, 0, 0, 7 * s); rg.addColorStop(0, 'rgba(' + L[0] + ',' + L[1] + ',' + L[2] + ',.9)'); rg.addColorStop(1, 'rgba(' + L[0] + ',' + L[1] + ',' + L[2] + ',0)'); c.fillStyle = rg; c.beginPath(); c.arc(0, 0, 7 * s, 0, 7); c.fill();
      c.fillStyle = 'rgb(' + L + ')'; c.beginPath(); c.arc(0, 0, 1.2 * s, 0, 7); c.fill();
    }
    // ultrasonik gözler
    [-2.3, 2.3].forEach(function (yy) { c.fillStyle = '#d1d5db'; c.beginPath(); c.arc(5.3 * s, yy * s, 1.9 * s, 0, 7); c.fill(); c.fillStyle = '#374151'; c.beginPath(); c.arc(5.5 * s, yy * s, 1.1 * s, 0, 7); c.fill(); });
    // ön yön oku
    c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.moveTo(2.9 * s, 0); c.lineTo(.8 * s, -1.2 * s); c.lineTo(.8 * s, 1.2 * s); c.closePath(); c.fill();
    c.restore();
  }
  var PAL_BOT = ['#3b82f6', '#1e40af', '#e0e7ff'], PAL_OPP = ['#f43f5e', '#9f1239', '#ffe4e6'];
  function draw(now) {
    if (!world || !CWpx) return;
    var c = cx, b = world.bot, t = now / 1000; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.drawImage(stat, 0, 0, CWpx, CHpx);
    // iz
    [b].concat(world.opp ? [world.opp] : []).forEach(function (o, k) {
      if (!o.trail.length) return; c.strokeStyle = k ? 'rgba(244,63,94,.45)' : 'rgba(14,165,233,.55)'; c.lineWidth = Math.max(1.5, sc * .5); c.lineJoin = 'round'; c.beginPath();
      o.trail.forEach(function (p, i) { if (i) c.lineTo(X(p[0]), Y(p[1])); else c.moveTo(X(p[0]), Y(p[1])); }); c.lineTo(X(o.x), Y(o.y)); c.stroke();
    });
    // ultrasonik huzmesi
    if (b.alive) {
      var sn = world.sense(), d = Math.min(sn.d, 60), ox2 = b.x + Math.cos(b.th) * 5.6, oy2 = b.y + Math.sin(b.th) * 5.6, a0 = b.th - 12 * DEG, a1 = b.th + 12 * DEG;
      c.fillStyle = sn.d < 30 ? 'rgba(255,42,112,.20)' : 'rgba(34,211,238,.14)'; c.beginPath(); c.moveTo(X(ox2), Y(oy2));
      c.lineTo(X(ox2 + Math.cos(a0) * d), Y(oy2 + Math.sin(a0) * d)); c.lineTo(X(ox2 + Math.cos(a1) * d), Y(oy2 + Math.sin(a1) * d)); c.closePath(); c.fill();
      if (sn.d < 400) { c.fillStyle = '#ff2a70'; c.beginPath(); c.arc(X(ox2 + Math.cos(b.th) * d), Y(oy2 + Math.sin(b.th) * d), Math.max(2, sc * .6), 0, 7); c.fill(); }
    }
    if (world.opp) drawBot(c, world.opp, PAL_OPP, world.opp.alive, world.opp.fall);
    drawBot(c, b, PAL_BOT, b.alive, b.fall);
    if (world.quadUsed && b.alive) { var QSx = [2.0, 0.7, -0.7, -2.0]; QSx.forEach(function (sd) { var p = world.senPos(b, sd); c.fillStyle = world.floorBlack(p[0], p[1]) ? '#ff2a70' : '#34d399'; c.strokeStyle = '#fff'; c.lineWidth = 1; c.beginPath(); c.arc(X(p[0]), Y(p[1]), Math.max(1.6, sc * .55), 0, 7); c.fill(); c.stroke(); }); }
    // çizgi sensör noktaları
    if (b.alive) {
      var sn2 = world.sense(); [[1, sn2.l], [-1, sn2.r]].forEach(function (z) {
        var p = world.senPos(b, z[0] * 1.0); c.fillStyle = z[1] ? '#000' : '#fff'; c.strokeStyle = z[1] ? '#fff' : '#111'; c.lineWidth = 1.5; c.beginPath(); c.arc(X(p[0]), Y(p[1]), Math.max(2.6, sc * .8), 0, 7); c.fill(); c.stroke();
        c.strokeStyle = '#ffb020'; c.lineWidth = 1; c.beginPath(); c.arc(X(p[0]), Y(p[1]), Math.max(4, sc * 1.4), 0, 7); c.stroke();
      });
    }
    if (world.bot.hitFlash) { }
    if (world.hitAt && world.status === 'lost') { var hp = world.hitAt; c.strokeStyle = '#ff2a70'; c.lineWidth = 3; c.beginPath(); c.arc(X(hp[0]), Y(hp[1]), 10 + 4 * Math.sin(t * 12), 0, 7); c.stroke(); }
    // sumo geri sayım
    if (world.status === 'running' && world.countdown > 0) {
      var n = Math.ceil(world.countdown); c.fillStyle = 'rgba(12,15,34,.55)'; c.fillRect(0, 0, CWpx, CHpx);
      c.fillStyle = '#fff'; c.font = '900 ' + CWpx * .22 + 'px Nunito Sans,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), CWpx / 2, CHpx / 2); c.textBaseline = 'alphabetic';
    }
    if (world.status === 'ready' && !running) {
      c.fillStyle = 'rgba(12,15,34,.78)'; rr(c, CWpx / 2 - 110, CHpx - 44, 220, 28, 14); c.fill(); c.fillStyle = '#e8e9f5'; c.font = '800 12px Nunito Sans,sans-serif'; c.textAlign = 'center'; c.fillText('▶ Çalıştır’a bas, robot başlasın', CWpx / 2, CHpx - 25);
    }
    if (world.status === 'won') { c.fillStyle = 'rgba(52,211,153,.12)'; c.fillRect(0, 0, CWpx, CHpx); }
    if (world.status === 'lost') { c.fillStyle = 'rgba(255,42,112,.10)'; c.fillRect(0, 0, CWpx, CHpx); }
  }
  var dom = { time: $('#hTime'), d: $('#sD'), dBar: $('#sDbar'), l: $('#sL'), r: $('#sR'), ml: $('#mL'), mr: $('#mR'), led: $('#sLed'), st: $('#hSt') };
  function updDom(now) {
    if (now - lastDom < 80 || !world) return; lastDom = now;
    var w = world, b = w.bot, sn = w.sense();
    dom.time.textContent = w.t.toFixed(1) + ' / ' + w.def.tl + ' sn';
    dom.d.textContent = sn.d >= 400 ? '400+ cm' : sn.d.toFixed(1) + ' cm'; dom.dBar.style.width = Math.min(100, 100 - sn.d / 1.2) + '%';
    dom.l.className = 'dot ' + (sn.l ? 'blk' : 'wht'); dom.r.className = 'dot ' + (sn.r ? 'blk' : 'wht');
    dom.l.nextSibling.textContent = sn.l ? 'siyah' : 'beyaz'; dom.r.nextSibling.textContent = sn.r ? 'siyah' : 'beyaz';
    dom.ml.style.width = Math.abs(b.tl) / 2 + '%'; dom.ml.style.left = b.tl < 0 ? (50 - Math.abs(b.tl) / 2) + '%' : '50%'; dom.ml.className = b.tl < 0 ? 'neg' : '';
    dom.mr.style.width = Math.abs(b.tr) / 2 + '%'; dom.mr.style.left = b.tr < 0 ? (50 - Math.abs(b.tr) / 2) + '%' : '50%'; dom.mr.className = b.tr < 0 ? 'neg' : '';
    $('#mLv').textContent = Math.round(b.tl); $('#mRv').textContent = Math.round(b.tr);
    dom.led.style.background = (b.led[0] || b.led[1] || b.led[2]) ? 'rgb(' + b.led + ')' : '#2a2f55';
    var txt = w.status === 'running' ? (w.countdown > 0 ? 'Hazır…' : 'Çalışıyor') : w.status === 'won' ? 'Başardın!' : w.status === 'lost' ? 'Kaybettin' : w.status === 'draw' ? 'Berabere' : 'Hazır';
    dom.st.textContent = txt; dom.st.className = 'st ' + w.status;
    if (w.bmp) $('#hExtra').textContent = 'Bitişe: ' + Math.round(Math.max(0, (w.dFin || 0) - w.fin[2])) + ' cm';
    else if (w.mode === 'line') $('#hExtra').textContent = 'Tur: %' + Math.max(0, Math.min(100, Math.round(w.progress / w.progMax * 100)));
    else if (w.mode === 'sumo') $('#hExtra').textContent = 'Rakip: ' + w.def.opp.name; else $('#hExtra').textContent = 'Hedef: yeşil alan';
  }

  /* ============================== MODALLER */
  function closeOv() { $$('.ov').forEach(function (o) { o.remove(); }); }
  function ov(html) { closeOv(); var o = el('div', 'ov', html); document.body.appendChild(o); o.addEventListener('pointerdown', function (e) { if (e.target === o) closeOv(); }); return o; }
  function showWin(stars) {
    if (cust) return showWinCustom();
    var d = def, last = idx === 3 && mode === 'sumo', t = world.t;
    var o = ov('<div class="mcard"><h2>🏆 Bölüm ' + (idx + 1) + ' tamamlandı!</h2><div class="sbar"><i>★</i><i>★</i><i>★</i></div>' +
      '<p style="text-align:center;margin-top:0">' + world.reason + '<br><b style="color:#fff">Süre: ' + t.toFixed(1) + ' sn</b> · ★★★ için ' + d.t3 + ' sn’den kısa yap</p>' +
      '<span class="kz">🎓 Kazanım: ' + d.gain + '</span><p style="margin:10px 0 2px;font-size:12px;letter-spacing:.14em;font-weight:900">PROGRAMININ PYTHON KODU</p><pre class="code"></pre>' +
      '<div class="row"><button class="btn" id="mRetry">↺ Tekrar</button><button class="btn" id="mMenu">☰ Bölümler</button>' + (last ? '<button class="btn pri" id="mRep">📊 Karne</button>' : '<button class="btn pri" id="mNext">Sonraki ▶</button>') + '</div></div>');
    $('pre', o).textContent = getCode().trim();
    var ic = o.querySelectorAll('.sbar i'); for (var i = 0; i < stars; i++) (function (k) { setTimeout(function () { ic[k].classList.add('on'); tone(700 + k * 180, .25, 'triangle', .06); }, 250 + k * 260); })(i);
    $('#mRetry', o).onclick = function () { closeOv(); newWorld(); };
    $('#mMenu', o).onclick = showMenu;
    if (last) $('#mRep', o).onclick = showReport; else $('#mNext', o).onclick = function () { closeOv(); if (idx < 3) loadLevel(mode, idx + 1); else { var mi = MODES.map(function (m) { return m.k; }).indexOf(mode); loadLevel(MODES[(mi + 1) % 3].k, 0); } };
  }
  function showWinCustom() {
    var o = ov('<div class="mcard"><h2>🏆 Harita tamamlandı!</h2><p style="text-align:center;margin-top:0">' + world.reason + '<br><b style="color:#fff">Süre: ' + world.t.toFixed(1) + ' sn</b> · En iyi: ' + (save.b[lvKey()] || '–') + ' sn</p>' +
      '<p style="margin:10px 0 2px;font-size:12px;letter-spacing:.14em;font-weight:900">PROGRAMININ PYTHON KODU</p><pre class="code"></pre><div class="row"><button class="btn" id="mRetry">↺ Tekrar</button><button class="btn" id="mMaps">🗺 Haritalarım</button></div></div>');
    $('pre', o).textContent = getCode().trim(); $('#mRetry', o).onclick = function () { closeOv(); newWorld(); }; $('#mMaps', o).onclick = openMaps;
  }
  /* ---------- HARİTALARIM ---------- */
  function playMap(id) { var m = MBMaps.get(id); if (!m) return; MBMaps.prepare(m).then(loadCustom); }
  function editMap(m) { closeOv(); MBMaps.edit(m, function (r, test) { MBMaps.add(r); if (test) playMap(r.id); else openMaps(); }); }
  function openMaps() {
    var L = MBMaps.list(), tn = { line: '〰️ Çizgi', obstacle: '📦 Engel', sumo: '🥋 Sumo' };
    var h = '<div class="mcard"><h2>🗺️ Haritalarım</h2><p>Yarışma parkurunu kendin kur: çiz, engel yerleştir ya da parkurun fotoğrafını yükle; programını bu haritada test et. Haritaları dosya olarak paylaşabilirsin.</p>';
    h += L.length ? '<div class="mapl">' + L.map(function (m) { return '<div class="mi" data-id="' + m.id + '"><div><b>' + esc(m.name) + '</b><small>' + tn[m.type] + ' · ' + m.tl + ' sn' + (save.b['u' + m.id] ? ' · en iyi ' + save.b['u' + m.id] + ' sn' : '') + '</small></div><button class="btn pri" data-a="play">▶</button><button class="btn" data-a="edit">✏️</button><button class="btn" data-a="exp">⬇</button><button class="btn" data-a="del">🗑</button></div>'; }).join('') + '</div>' : '<p style="text-align:center;color:#c8cdf5">Henüz haritan yok. Aşağıdan yeni bir tane oluştur.</p>';
    h += '<div class="mrow"><b>➕ Yeni harita</b><div class="row" style="margin-top:6px"><button class="btn" data-n="line">〰️ Çizgi takibi</button><button class="btn" data-n="obstacle">📦 Engelden kaçış</button><button class="btn" data-n="sumo">🥋 Sumo ringi</button></div></div>' +
      '<div class="row"><label class="btn">📂 Dosyadan al<input id="mImp" type="file" accept=".json,application/json,application/pdf,.pdf,image/*" hidden></label><button class="btn pri" id="mClose">Kapat</button></div><p style="font-size:12px">İpucu: Siyah çizgili bir parkur PDF’i, fotoğrafı ya da görseli seçersen otomatik çizgi haritasına dönüşür (.json = paylaşılan harita).</p></div>';
    var o = ov(h);
    $$('.mi', o).forEach(function (r) { var id = r.dataset.id; $$('button', r).forEach(function (b) { b.onclick = function () { var a = b.dataset.a, m = MBMaps.get(id);
      if (a === 'play') playMap(id); else if (a === 'edit') editMap(m); else if (a === 'exp') MBMaps.exportMap(m); else if (confirm('“' + m.name + '” silinsin mi?')) { MBMaps.remove(id); openMaps(); } }; }); });
    $$('[data-n]', o).forEach(function (b) { b.onclick = function () { editMap(MBMaps.blank(b.dataset.n)); }; });
    $('#mClose', o).onclick = closeOv;
    $('#mImp', o).onchange = function () {
      var f = this.files[0]; if (!f) return;
      if (/^image\//.test(f.type) || /pdf/i.test(f.type) || /\.pdf$/i.test(f.name)) { toast('Dosya okunuyor…'); MBMaps.fromImage(f, function (m) { editMap(m); }, function (e) { toast('Açılamadı: ' + e.message); }); return; }
      var r = new FileReader(); r.onload = function () { try { var m = MBMaps.validate(JSON.parse(r.result)); if (!m) throw 0; MBMaps.add(m); toast('Harita eklendi'); openMaps(); } catch (e) { toast('Geçersiz harita dosyası'); } }; r.readAsText(f);
    };
  }
  function showMenu() {
    var h = '<div class="mcard"><h2>Bölümler</h2><p>Üç mod, her modda dört bölüm. Daha kısa sürede bitirirsen daha çok yıldız!</p>';
    MODES.forEach(function (m) {
      h += '<div class="mrow"><b>' + m.ic + ' ' + m.name + '</b><div class="lvg">';
      for (var i = 0; i < 4; i++) { var k = m.k + (i + 1), s = save.s[k] || 0; h += '<button class="lv' + (m.k === mode && i === idx ? ' cur' : '') + '" data-m="' + m.k + '" data-i="' + i + '"><b>' + (i + 1) + '</b><small>' + (s ? '★★★'.slice(0, s) : '') + '</small><em>' + (save.b[k] ? save.b[k] + ' sn' : '') + '</em></button>'; }
      h += '</div></div>';
    });
    h += '<div class="row"><button class="btn" id="mClose">Kapat</button><button class="btn pri" id="mRep">📊 Karne</button></div></div>';
    var o = ov(h); $$('.lv', o).forEach(function (b) { b.onclick = function () { if (running) stopRun(); loadLevel(b.dataset.m, +b.dataset.i); }; });
    $('#mClose', o).onclick = closeOv; $('#mRep', o).onclick = showReport;
  }
  function showReport() {
    var tot = totalStars(), done = 0, h = '<div class="mcard"><h2>📊 Karne</h2><p style="margin-top:0"><b style="color:#fff;font-size:18px">★ ' + tot + ' / 36</b> yıldız</p>', best = null, gains = [];
    MODES.forEach(function (m) {
      var g = 0; for (var i = 0; i < 4; i++) { var s = save.s[m.k + (i + 1)] || 0; g += s; if (s) { done++; gains.push(S.LEVELS[m.k][i].gain); } }
      var pc = Math.round(g / 12 * 100); h += '<div class="cr"><span>' + m.ic + ' ' + m.name + '</span><span>%' + pc + '</span></div><div class="bar"><i style="width:' + pc + '%"></i></div>';
      if (!best || pc < best.pc) best = { pc: pc, name: m.name };
    });
    var note = !done ? 'Henüz bir bölüm çözmedin. Çizgi Takibi 1’den başla: örnek program zaten yüklü, ▶ Çalıştır’a bas ve nasıl çalıştığını incele!' :
      tot >= 30 ? 'Harikasın! Sensör okumayı, koşulları ve fonksiyonları çok iyi kullanıyorsun. Şimdi kendi pistini ya da stratejini düşünüp programını daha da hızlandırabilirsin.' :
        'Güzel ilerliyorsun. En çok geliştirebileceğin alan: “' + best.name + '”. Hızını artırıp daha kısa sürede bitirerek yıldızlarını çoğaltabilirsin. Python sekmesinde kodunu okumayı da dene!';
    h += '<p style="margin-top:12px"><b style="color:#8ff3e0">🌱 Gelişim notu:</b> ' + note + '</p><div>' + gains.slice(0, 8).map(function (x) { return '<span class="kz">' + x + '</span>'; }).join('') + '</div>';
    h += '<div class="row"><button class="btn" id="mClose">Kapat</button><button class="btn pri" id="mMenu">☰ Bölümler</button></div></div>';
    var o = ov(h); $('#mClose', o).onclick = closeOv; $('#mMenu', o).onclick = showMenu;
  }
  function showHelp() {
    var rows = [
      ['mbot.forward(hız)', 'İleri sür (0–100). Sürekli çalışır.'], ['mbot.forward(hız, ms)', 'ms kadar ileri sür, sonra dur.'], ['mbot.backward(hız[, ms])', 'Geri sür.'],
      ['mbot.turn_left(hız[, ms])', 'Yerinde sola dön.'], ['mbot.turn_right(hız[, ms])', 'Yerinde sağa dön.'], ['mbot.turn_angle(açı)', 'Açı kadar dön: + sağa, − sola (90 = dik açı).'],
      ['mbot.drive(sol, sağ[, ms])', 'Motorları ayrı ayrı sür (−100…100).'], ['mbot.stop()', 'Motorları durdur.'],
      ['mbot.distance()', 'Ultrasonik: önündeki nesneye cm (yoksa 400).'], ['mbot.line_left()', 'Sol sensör siyah görüyor mu? (True/False)'], ['mbot.line_right()', 'Sağ sensör siyah görüyor mu?'],
      ['mbot.wait(ms)', 'ms kadar bekle (1000 = 1 sn).'], ['mbot.time()', 'Başlangıçtan beri geçen ms.'], ['mbot.led(r, g, b)', "LED: mbot.led(255,0,0) ya da mbot.led('green')."], ['mbot.beep(frekans, ms)', 'Buzzer sesi.'],
      ['print(değer)', 'Konsola yaz.'], ['random.randint(a, b)', 'a ile b arası rastgele sayı.'],
      ['try / except / finally', 'Hata yakalama desteklenir.'],
      ['mbot2.drive_power(sol, sağ)', 'mBot2: gerçek robot gibi — sağ motor ters bağlı, ileri için negatif değer verilir.'], ['mbot2.forward / turn / straight', 'mBot2 komutları (süre saniye cinsinden).'],
      ['mbuild.quad_rgb_sensor.get_line_sta(1)', '4’lü çizgi sensörü: 0–15 (hiçbiri / hepsi).'], ['…get_offset_track(1)', 'Çizginin ortaya göre sapması (−100…100, + sol).'], ['cyberpi.quad_rgb_sensor.is_line(\'L2\')', 'L2, L1, R1, R2 sensörleri.'],
      ['cyberpi.controller.is_press(\'b\')', 'B düğmesi: ▶ ile başlatınca basılı sayılır.'], ['cyberpi.display / led / audio', 'Ekran, LED ve ses komutları yok sayılır (hata vermez).']
    ];
    var h = '<div class="mcard"><h2>📘 Komut Rehberi</h2><p style="margin-top:0">Python sekmesinde bu komutları yazabilirsin. Bloklar da aynı komutları üretir. Gerçek mBot2 (<code>import cyberpi, mbot2, mbuild</code>) kodlarını da yapıştırıp deneyebilirsin.</p><div class="ref">' +
      rows.map(function (r) { return '<div><code>' + r[0] + '</code><span>' + r[1] + '</span></div>'; }).join('') + '</div>' +
      '<p><b style="color:#ffd166">Sensör rehberi:</b> Çizgi sensörü <b>siyah zeminde True</b>, beyazda False verir. Sumo’da zemin siyah, kenar beyazdır: kenarı görmek için <code>not mbot.line_left()</code> yaz.</p>' +
      '<div class="row"><button class="btn pri" id="mClose">Tamam</button></div></div>';
    var o = ov(h); $('#mClose', o).onclick = closeOv;
  }
  $('#menuBtn').onclick = showMenu; $('#helpBtn').onclick = showHelp;

  /* ============================== MOBİL PANELLER */
  function showPane(p) { document.body.classList.toggle('pane-sim', p === 'sim'); $$('#paneTabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.p === p); }); if (p === 'ed' && ws) setTimeout(function () { Blockly.svgResize(ws); }, 30); else setTimeout(fitCanvas, 30); }
  $$('#paneTabs button').forEach(function (b) { b.onclick = function () { showPane(b.dataset.p); }; });
  window.addEventListener('resize', function () { fitCanvas(); if (ws) Blockly.svgResize(ws); });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeOv(); });

  /* ============================== BAŞLAT */
  initBlockly();
  loadLevel(S.LEVELS[mode] ? mode : 'line', Math.min(3, idx));
  frame.last = performance.now(); requestAnimationFrame(frame);
  window.__mb = {
    S: S, state: function () { return { mode: mode, idx: idx, status: world.status, t: world.t, bot: world.bot, tab: tab }; },
    load: loadLevel, run: startRun, code: getCode, setPy: function (src) { ta.value = src; pyDirty = true; pyRender(); setTab('py'); }, world: function () { return world; },
    speed: function (i) { speedI = i; }
  };
})();
