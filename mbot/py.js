/* Mini Python (alt küme) yorumlayıcısı — jeneratör tabanlı, sanal zamanlı.
   Robot programları için: if/elif/else, while, for..range, def, return, break/continue,
   global, import, listeler, temel yerleşik fonksiyonlar. */
(function (root) {
  'use strict';
  function PyError(type, msg, line) { this.type = type; this.msg = msg; this.line = line || 0; this.name = 'PyError'; }
  PyError.prototype = Object.create(Error.prototype);
  PyError.prototype.toString = function () { return this.type + (this.line ? ' (satır ' + this.line + ')' : '') + ': ' + this.msg; };

  /* ------------------------------------------------------------------ TOKENIZER */
  var OPS3 = ['**=', '//=', '...'];
  var OPS2 = ['==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '%=', '//', '**'];
  function tokenize(src) {
    src = src.replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
    var toks = [], i = 0, n = src.length, line = 1, depth = 0, indents = [0], atLine = true;
    function push(t, v) { toks.push({ t: t, v: v, line: line }); }
    while (i < n) {
      if (atLine && depth === 0) {
        var sp = 0;
        while (i < n && src[i] === ' ') { sp++; i++; }
        if (i >= n) break;
        if (src[i] === '\n') { i++; line++; continue; }
        if (src[i] === '#') { while (i < n && src[i] !== '\n') i++; continue; }
        if (sp > indents[indents.length - 1]) { indents.push(sp); push('indent'); }
        else {
          while (sp < indents[indents.length - 1]) { indents.pop(); push('dedent'); }
          if (sp !== indents[indents.length - 1]) throw new PyError('Girinti hatası', 'Girintiler birbirini tutmuyor', line);
        }
        atLine = false;
      }
      var c = src[i];
      if (c === ' ') { i++; continue; }
      if (c === '#') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '\\' && src[i + 1] === '\n') { i += 2; line++; continue; }
      if (c === '\n') {
        i++;
        if (depth === 0) { if (toks.length && toks[toks.length - 1].t !== 'nl') push('nl'); atLine = true; }
        line++; continue;
      }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
        var m = /^(\d+\.?\d*([eE][+-]?\d+)?|\.\d+([eE][+-]?\d+)?)/.exec(src.slice(i));
        push('num', parseFloat(m[0])); i += m[0].length; continue;
      }
      if (/[A-Za-z_À-￿]/.test(c)) {
        var j = i + 1; while (j < n && /[A-Za-z0-9_À-￿]/.test(src[j])) j++;
        push('name', src.slice(i, j)); i = j; continue;
      }
      if (c === '"' || c === "'") {
        var q = c, triple = src.substr(i, 3) === q + q + q, s = '';
        i += triple ? 3 : 1;
        for (;;) {
          if (i >= n) throw new PyError('Sözdizimi hatası', 'Metin kapatılmamış', line);
          var d = src[i];
          if (triple ? src.substr(i, 3) === q + q + q : d === q) { i += triple ? 3 : 1; break; }
          if (d === '\n') { if (!triple) throw new PyError('Sözdizimi hatası', 'Metin kapatılmamış', line); line++; }
          if (d === '\\') {
            var e = src[i + 1]; i += 2;
            s += e === 'n' ? '\n' : e === 't' ? '\t' : e === '\\' ? '\\' : e === "'" ? "'" : e === '"' ? '"' : '\\' + e; continue;
          }
          s += d; i++;
        }
        push('str', s); continue;
      }
      var three = src.substr(i, 3), two = src.substr(i, 2);
      if (OPS3.indexOf(three) >= 0) { push('op', three); i += 3; continue; }
      if (OPS2.indexOf(two) >= 0) { push('op', two); i += 2; continue; }
      if ('+-*/%<>=()[],:.;{}'.indexOf(c) >= 0) {
        if (c === '(' || c === '[' || c === '{') depth++;
        if (c === ')' || c === ']' || c === '}') depth = Math.max(0, depth - 1);
        push('op', c); i++; continue;
      }
      throw new PyError('Sözdizimi hatası', "Tanınmayan karakter: '" + c + "'", line);
    }
    if (toks.length && toks[toks.length - 1].t !== 'nl') push('nl');
    while (indents.length > 1) { indents.pop(); push('dedent'); }
    push('eof');
    return toks;
  }

  /* ------------------------------------------------------------------ PARSER */
  var KW = { 'if': 1, 'elif': 1, 'else': 1, 'while': 1, 'for': 1, 'in': 1, 'def': 1, 'return': 1, 'pass': 1, 'break': 1, 'continue': 1, 'and': 1, 'or': 1, 'not': 1, 'import': 1, 'from': 1, 'global': 1, 'is': 1, 'as': 1, 'True': 1, 'False': 1, 'None': 1, 'lambda': 1, 'class': 1, 'try': 1, 'except': 1, 'finally': 1, 'with': 1, 'del': 1, 'nonlocal': 1 };
  function parse(src) {
    var T = tokenize(src), p = 0;
    function pk() { return T[p]; }
    function isOp(v) { var t = T[p]; return t.t === 'op' && t.v === v; }
    function isKw(v) { var t = T[p]; return t.t === 'name' && t.v === v; }
    function err(msg, tk) { throw new PyError('Sözdizimi hatası', msg, (tk || T[p]).line); }
    function eatOp(v) { if (!isOp(v)) err("'" + v + "' bekleniyordu"); return T[p++]; }
    function eatKw(v) { if (!isKw(v)) err("'" + v + "' bekleniyordu"); return T[p++]; }
    function name() { var t = T[p]; if (t.t !== 'name' || KW[t.v]) err('Bir isim bekleniyordu'); p++; return t.v; }
    function skipNl() { while (T[p].t === 'nl') p++; }

    function block() {
      eatOp(':');
      if (T[p].t === 'nl') {
        p++;
        if (T[p].t !== 'indent') throw new PyError('Girinti hatası', 'Bu satırdan sonra girintili bir blok bekleniyordu', T[p].line);
        p++;
        var body = [];
        while (T[p].t !== 'dedent' && T[p].t !== 'eof') { skipNl(); if (T[p].t === 'dedent' || T[p].t === 'eof') break; body.push(stmt()); }
        if (T[p].t === 'dedent') p++;
        return body;
      }
      var s = simpleStmt(); return [s];
    }
    function stmt() {
      var t = T[p];
      if (t.t === 'indent') throw new PyError('Girinti hatası', 'Beklenmeyen girinti', t.line);
      if (t.t === 'name') {
        switch (t.v) {
          case 'if': return ifStmt();
          case 'while': { p++; var c = expr(); return { k: 'while', c: c, body: block(), line: t.line }; }
          case 'for': {
            p++; var names = [name()]; while (isOp(',')) { p++; names.push(name()); }
            eatKw('in'); var it = expr(); return { k: 'for', names: names, it: it, body: block(), line: t.line };
          }
          case 'def': {
            p++; var nm = name(); eatOp('('); var params = [];
            while (!isOp(')')) { var pn = name(), df = null; if (isOp('=')) { p++; df = expr(); } params.push({ n: pn, d: df }); if (isOp(',')) p++; else break; }
            eatOp(')'); return { k: 'def', name: nm, params: params, body: block(), line: t.line };
          }
          case 'try': {
            p++; var tbody = block(), handlers = [], orelse = null, fin = null;
            for (;;) {
              skipNl();
              if (isKw('except')) {
                p++; var asn = null;
                if (!isOp(':')) { if (isOp('(')) { while (!isOp(')')) p++; p++; } else { name(); while (isOp('.')) { p++; name(); } } if (isKw('as')) { p++; asn = name(); } }
                handlers.push({ as: asn, body: block() });
              } else if (isKw('else')) { p++; orelse = block(); }
              else if (isKw('finally')) { p++; fin = block(); }
              else break;
            }
            if (!handlers.length && !fin) err("'try' için 'except' ya da 'finally' gerekli");
            return { k: 'try', body: tbody, handlers: handlers, orelse: orelse, fin: fin, line: t.line };
          }
          case 'class': case 'with': case 'lambda': err("'" + t.v + "' bu simülatörde desteklenmiyor");
        }
      }
      return simpleStmt(true);
    }
    function ifStmt() {
      var t = T[p], tests = [];
      p++; var c = expr(); tests.push({ c: c, body: block() });
      var orelse = null;
      for (;;) {
        skipNl();
        if (isKw('elif')) { p++; var c2 = expr(); tests.push({ c: c2, body: block() }); }
        else if (isKw('else')) { p++; orelse = block(); break; }
        else break;
      }
      return { k: 'if', tests: tests, orelse: orelse, line: t.line };
    }
    function endStmt() {
      if (isOp(';')) { p++; return; }
      if (T[p].t === 'nl') { p++; return; }
      if (T[p].t === 'eof' || T[p].t === 'dedent') return;
      err('Satırın sonunda beklenmeyen bir şey var');
    }
    function simpleStmt(needEnd) {
      var t = T[p], s;
      if (t.t === 'name') {
        switch (t.v) {
          case 'pass': p++; s = { k: 'pass', line: t.line }; endStmt(); return s;
          case 'break': p++; s = { k: 'break', line: t.line }; endStmt(); return s;
          case 'continue': p++; s = { k: 'continue', line: t.line }; endStmt(); return s;
          case 'return': { p++; var e = null; if (T[p].t !== 'nl' && !isOp(';') && T[p].t !== 'eof') e = exprList(); s = { k: 'return', e: e, line: t.line }; endStmt(); return s; }
          case 'global': { p++; var ns = [name()]; while (isOp(',')) { p++; ns.push(name()); } s = { k: 'global', names: ns, line: t.line }; endStmt(); return s; }
          case 'import': {
            p++; var mods = []; do { if (isOp(',')) p++; var mn = name(), as = null; while (isOp('.')) { p++; mn += '.' + name(); } if (isKw('as')) { p++; as = name(); } mods.push({ n: mn, as: as }); } while (isOp(','));
            s = { k: 'import', mods: mods, line: t.line }; endStmt(); return s;
          }
          case 'from': {
            p++; var mod = name(); while (isOp('.')) { p++; mod += '.' + name(); } eatKw('import'); var names;
            if (isOp('*')) { p++; names = '*'; } else { names = []; do { if (isOp(',')) p++; var nn = name(), as2 = null; if (isKw('as')) { p++; as2 = name(); } names.push({ n: nn, as: as2 }); } while (isOp(',')); }
            s = { k: 'from', mod: mod, names: names, line: t.line }; endStmt(); return s;
          }
        }
      }
      var e1 = exprList();
      if (isOp('=')) {
        var targets = [e1], val;
        while (isOp('=')) { p++; val = exprList(); if (isOp('=')) targets.push(val); }
        targets.forEach(function (x) { if (x.k !== 'name' && x.k !== 'index' && x.k !== 'tuple') err('Bu ifadeye değer atanamaz', t); });
        s = { k: 'assign', targets: targets, e: val, line: t.line };
      } else if (T[p].t === 'op' && /^(\+|-|\*|\/|%|\/\/|\*\*)=$/.test(T[p].v)) {
        var op = T[p].v.slice(0, -1); p++;
        if (e1.k !== 'name' && e1.k !== 'index') err('Bu ifadeye değer atanamaz', t);
        s = { k: 'aug', op: op, target: e1, e: exprList(), line: t.line };
      } else s = { k: 'expr', e: e1, line: t.line };
      endStmt(); return s;
    }
    function exprList() {
      var e = expr();
      if (isOp(',')) { var items = [e]; while (isOp(',')) { p++; if (T[p].t === 'nl' || isOp('=') || isOp(')')) break; items.push(expr()); } return { k: 'tuple', items: items, line: e.line }; }
      return e;
    }
    function expr() {
      var a = orExpr();
      if (isKw('if')) { p++; var c = orExpr(); eatKw('else'); var b = expr(); return { k: 'ifexp', c: c, a: a, b: b, line: a.line }; }
      return a;
    }
    function orExpr() { var l = andExpr(); while (isKw('or')) { var t = T[p++]; l = { k: 'or', l: l, r: andExpr(), line: t.line }; } return l; }
    function andExpr() { var l = notExpr(); while (isKw('and')) { var t = T[p++]; l = { k: 'and', l: l, r: notExpr(), line: t.line }; } return l; }
    function notExpr() { if (isKw('not')) { var t = T[p++]; return { k: 'not', e: notExpr(), line: t.line }; } return cmpExpr(); }
    function cmpExpr() {
      var l = arith(), ops = [], rest = [], line = l.line;
      for (;;) {
        var t = T[p], op = null;
        if (t.t === 'op' && (t.v === '==' || t.v === '!=' || t.v === '<' || t.v === '>' || t.v === '<=' || t.v === '>=')) { op = t.v; p++; }
        else if (isKw('in')) { op = 'in'; p++; }
        else if (isKw('not') && T[p + 1].t === 'name' && T[p + 1].v === 'in') { op = 'not in'; p += 2; }
        else if (isKw('is')) { p++; if (isKw('not')) { p++; op = 'is not'; } else op = 'is'; }
        if (!op) break;
        ops.push(op); rest.push(arith());
      }
      return ops.length ? { k: 'cmp', first: l, ops: ops, rest: rest, line: line } : l;
    }
    function arith() {
      var l = term();
      while (T[p].t === 'op' && (T[p].v === '+' || T[p].v === '-')) { var t = T[p++]; l = { k: 'bin', op: t.v, l: l, r: term(), line: t.line }; }
      return l;
    }
    function term() {
      var l = unary();
      while (T[p].t === 'op' && (T[p].v === '*' || T[p].v === '/' || T[p].v === '//' || T[p].v === '%')) { var t = T[p++]; l = { k: 'bin', op: t.v, l: l, r: unary(), line: t.line }; }
      return l;
    }
    function unary() {
      if (T[p].t === 'op' && (T[p].v === '-' || T[p].v === '+')) { var t = T[p++]; return { k: 'un', op: t.v, e: unary(), line: t.line }; }
      return power();
    }
    function power() {
      var b = postfix();
      if (isOp('**')) { var t = T[p++]; return { k: 'bin', op: '**', l: b, r: unary(), line: t.line }; }
      return b;
    }
    function postfix() {
      var e = atom();
      for (;;) {
        var t = T[p];
        if (isOp('(')) {
          p++; var args = [], kw = {};
          while (!isOp(')')) {
            if (T[p].t === 'name' && T[p + 1].t === 'op' && T[p + 1].v === '=' && !(T[p + 2].t === 'op' && T[p + 2].v === '=')) { var kn = T[p].v; p += 2; kw[kn] = expr(); }
            else args.push(expr());
            if (isOp(',')) p++; else break;
          }
          eatOp(')'); e = { k: 'call', f: e, args: args, kw: kw, line: t.line };
        } else if (isOp('.')) { p++; e = { k: 'attr', o: e, n: name(), line: t.line }; }
        else if (isOp('[')) {
          p++; var a = null, b2 = null, slice = false;
          if (!isOp(':')) a = expr();
          if (isOp(':')) { slice = true; p++; if (!isOp(']')) b2 = expr(); }
          eatOp(']'); e = slice ? { k: 'slice', o: e, a: a, b: b2, line: t.line } : { k: 'index', o: e, i: a, line: t.line };
        } else break;
      }
      return e;
    }
    function atom() {
      var t = T[p];
      if (t.t === 'num') { p++; return { k: 'num', v: t.v, line: t.line }; }
      if (t.t === 'str') { p++; var s = t.v; while (T[p].t === 'str') s += T[p++].v; return { k: 'str', v: s, line: t.line }; }
      if (t.t === 'name') {
        if (t.v === 'True') { p++; return { k: 'const', v: true, line: t.line }; }
        if (t.v === 'False') { p++; return { k: 'const', v: false, line: t.line }; }
        if (t.v === 'None') { p++; return { k: 'const', v: null, line: t.line }; }
        if (KW[t.v]) err("Burada '" + t.v + "' kullanılamaz");
        p++; return { k: 'name', n: t.v, line: t.line };
      }
      if (isOp('(')) {
        p++; if (isOp(')')) { p++; return { k: 'tuple', items: [], line: t.line }; }
        var e = expr();
        if (isOp(',')) { var items = [e]; while (isOp(',')) { p++; if (isOp(')')) break; items.push(expr()); } eatOp(')'); return { k: 'tuple', items: items, line: t.line }; }
        eatOp(')'); return e;
      }
      if (isOp('[')) {
        p++; var its = []; while (!isOp(']')) { its.push(expr()); if (isOp(',')) p++; else break; } eatOp(']');
        return { k: 'list', items: its, line: t.line };
      }
      if (t.t === 'nl' || t.t === 'eof') err('İfade yarım kaldı');
      err("Beklenmeyen '" + (t.v == null ? t.t : t.v) + "'");
    }
    var body = [];
    skipNl();
    while (T[p].t !== 'eof') { skipNl(); if (T[p].t === 'eof') break; body.push(stmt()); }
    return body;
  }

  /* ------------------------------------------------------------------ DEĞER YARDIMCILARI */
  function Range(a, b, c) { this.a = a; this.b = b; this.c = c; this.len = Math.max(0, Math.ceil((b - a) / c)); }
  function truthy(v) { return !(v === null || v === false || v === 0 || v === '' || (Array.isArray(v) && !v.length) || (v instanceof Range && !v.len)); }
  function typeName(v) { return v === null ? 'NoneType' : typeof v === 'number' ? (Number.isInteger(v) ? 'int' : 'float') : typeof v === 'string' ? 'str' : typeof v === 'boolean' ? 'bool' : Array.isArray(v) ? 'list' : (v instanceof Range) ? 'range' : (v && v.__fn) ? 'function' : 'object'; }
  function fmtNum(x) { if (Number.isInteger(x)) return String(x); if (!isFinite(x)) return x > 0 ? 'inf' : x < 0 ? '-inf' : 'nan'; return String(parseFloat(x.toPrecision(12))); }
  function repr(v) { if (typeof v === 'string') return "'" + v.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'"; return str(v); }
  function str(v) {
    if (v === null) return 'None'; if (v === true) return 'True'; if (v === false) return 'False';
    if (typeof v === 'number') return fmtNum(v); if (typeof v === 'string') return v;
    if (Array.isArray(v)) return '[' + v.map(repr).join(', ') + ']';
    if (v instanceof Range) return 'range(' + v.a + ', ' + v.b + (v.c !== 1 ? ', ' + v.c : '') + ')';
    if (v && v.__mod) return '<module ' + v.__mod + '>';
    if (v && v.__fn) return '<function ' + (v.name || '?') + '>';
    return '<object>';
  }
  function eq(a, b) {
    if (Array.isArray(a) && Array.isArray(b)) { if (a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (!eq(a[i], b[i])) return false; return true; }
    return a === b;
  }
  function pyMod(a, b) { var r = a % b; if (r !== 0 && (r < 0) !== (b < 0)) r += b; return r; }
  function iterOf(v, line) {
    if (v instanceof Range) return v;
    if (Array.isArray(v)) return v;
    if (typeof v === 'string') return v.split('');
    throw new PyError('Tür hatası', "'" + typeName(v) + "' üzerinde döngü kurulamaz", line);
  }
  function roundHalfEven(x, nd) {
    var m = Math.pow(10, nd || 0), y = x * m, f = Math.floor(y), d = y - f, r;
    if (Math.abs(d - 0.5) < 1e-9) r = (f % 2 === 0) ? f : f + 1; else r = Math.round(y);
    return r / m;
  }
  var TICK = { tick: 1 };

  /* ------------------------------------------------------------------ RUNNER */
  function Runner(src, api, opts) {
    opts = opts || {};
    var R = this;
    R.ast = parse(src);
    R.api = api || {};
    R.line = 0; R.done = false; R.error = null; R.wakeAt = 0; R.maxBudget = opts.budget || 300; R.budget = R.maxBudget;
    R.out = opts.print || function () { };
    R.depth = 0;
    var G = { vars: Object.create(null), decl: null }, builtins = Object.create(null);
    R.globals = G;
    function B(name, fn) { fn.__fn = 1; fn.pyname = name; builtins[name] = fn; }
    B('print', function () { var a = [].slice.call(arguments); R.out(a.map(str).join(' ')); return null; });
    B('range', function (a, b, c) {
      var args = [].slice.call(arguments);
      if (args.some(function (x) { return typeof x !== 'number'; })) throw new PyError('Tür hatası', "range() sayı ister");
      if (args.length === 1) return new Range(0, a, 1);
      if (args.length === 2) return new Range(a, b, 1);
      if (c === 0) throw new PyError('Değer hatası', 'range() adımı 0 olamaz');
      return new Range(a, b, c);
    });
    B('len', function (v) { if (typeof v === 'string' || Array.isArray(v)) return v.length; if (v instanceof Range) return v.len; throw new PyError('Tür hatası', "'" + typeName(v) + "' için len() yok"); });
    B('abs', function (x) { return Math.abs(x); });
    B('min', function () { var a = arguments.length === 1 ? iterOf(arguments[0]) : [].slice.call(arguments); if (a instanceof Range) a = toArr(a); return Math.min.apply(null, a); });
    B('max', function () { var a = arguments.length === 1 ? iterOf(arguments[0]) : [].slice.call(arguments); if (a instanceof Range) a = toArr(a); return Math.max.apply(null, a); });
    B('round', function (x, nd) { return roundHalfEven(x, nd || 0); });
    B('int', function (x) {
      if (typeof x === 'string') { var v = parseInt(x, 10); if (isNaN(v)) throw new PyError('Değer hatası', "'" + x + "' tam sayıya çevrilemez"); return v; }
      if (typeof x === 'boolean') return x ? 1 : 0; if (x === undefined) return 0; return x < 0 ? Math.ceil(x) : Math.floor(x);
    });
    B('float', function (x) { if (typeof x === 'string') { var v = parseFloat(x); if (isNaN(v)) throw new PyError('Değer hatası', "'" + x + "' sayıya çevrilemez"); return v; } return x === undefined ? 0 : +x; });
    B('str', function (x) { return x === undefined ? '' : str(x); });
    B('bool', function (x) { return truthy(x); });
    B('sum', function (a) { var s = 0; var arr = a instanceof Range ? toArr(a) : a; for (var i = 0; i < arr.length; i++) s += arr[i]; return s; });
    B('list', function (a) { return a === undefined ? [] : (a instanceof Range ? toArr(a) : iterOf(a).slice()); });
    function toArr(r) { var o = []; for (var i = 0; i < r.len; i++) o.push(r.a + i * r.c); return o; }
    R.builtins = builtins;

    var modules = opts.modules || {};
    R.modules = modules;
    function mod(name) { var m = modules[name]; if (!m) throw new PyError('Modül hatası', "'" + name + "' diye bir modül yok", R.line); return m; }

    function lookup(n, env, line) {
      if (env !== G && env.vars[n] !== undefined && !(env.decl && env.decl[n])) return env.vars[n];
      var v = G.vars[n]; if (v !== undefined) return v;
      v = builtins[n]; if (v !== undefined) return v;
      if (modules[n] && (n === 'mbot' || n === 'time' || n === 'math' || n === 'random')) return modules[n];
      throw new PyError('İsim hatası', "'" + n + "' diye bir değişken ya da komut tanımlı değil", line);
    }
    function assign(n, val, env) {
      if (env === G || (env.decl && env.decl[n])) G.vars[n] = val; else env.vars[n] = val;
    }
    function binop(op, a, b, line) {
      var ta = typeof a, tb = typeof b;
      if (ta === 'boolean') { a = a ? 1 : 0; ta = 'number'; } if (tb === 'boolean') { b = b ? 1 : 0; tb = 'number'; }
      if (ta === 'number' && tb === 'number') {
        switch (op) {
          case '+': return a + b; case '-': return a - b; case '*': return a * b;
          case '/': if (b === 0) throw new PyError('Sıfıra bölme hatası', 'Bir sayı 0’a bölünemez', line); return a / b;
          case '//': if (b === 0) throw new PyError('Sıfıra bölme hatası', 'Bir sayı 0’a bölünemez', line); return Math.floor(a / b);
          case '%': if (b === 0) throw new PyError('Sıfıra bölme hatası', 'Bir sayı 0’a bölünemez', line); return pyMod(a, b);
          case '**': return Math.pow(a, b);
        }
      }
      if (op === '+' && ta === 'string' && tb === 'string') return a + b;
      if (op === '+' && Array.isArray(a) && Array.isArray(b)) return a.concat(b);
      if (op === '*' && ta === 'string' && tb === 'number') return Array(Math.max(0, b) + 1).join(a);
      if (op === '*' && ta === 'number' && tb === 'string') return Array(Math.max(0, a) + 1).join(b);
      if (op === '*' && Array.isArray(a) && tb === 'number') { var r = []; for (var i = 0; i < b; i++) r = r.concat(a); return r; }
      throw new PyError('Tür hatası', "'" + typeName(a) + "' ile '" + typeName(b) + "' arasında '" + op + "' işlemi yapılamaz" + (op === '+' && (ta === 'string' || tb === 'string') ? ' (str() ile metne çevir)' : '') + (a === null || b === null ? ' — değişkene henüz değer atamadın (None)' : ''), line);
    }
    function compare(op, a, b, line) {
      switch (op) {
        case '==': return eq(a, b); case '!=': return !eq(a, b);
        case 'is': return a === b; case 'is not': return a !== b;
        case 'in': case 'not in': {
          var res = typeof b === 'string' ? (typeof a === 'string' && b.indexOf(a) >= 0) : b instanceof Range ? (typeof a === 'number' && a >= b.a && a < b.b && (a - b.a) % b.c === 0) : Array.isArray(b) ? b.some(function (x) { return eq(x, a); }) : (function () { throw new PyError('Tür hatası', "'in' bu değerde kullanılamaz", line); })();
          return op === 'in' ? res : !res;
        }
      }
      if (typeof a === 'boolean') a = a ? 1 : 0; if (typeof b === 'boolean') b = b ? 1 : 0;
      if ((typeof a === 'number' && typeof b === 'number') || (typeof a === 'string' && typeof b === 'string')) {
        switch (op) { case '<': return a < b; case '>': return a > b; case '<=': return a <= b; case '>=': return a >= b; }
      }
      throw new PyError('Tür hatası', "'" + typeName(a) + "' ile '" + typeName(b) + "' '" + op + "' ile karşılaştırılamaz" + (a === null || b === null ? ' — değişkene henüz değer atamadın (None)' : ''), line);
    }
    function getAttr(o, n, line) {
      if (o && o.__mod !== undefined) {
        var v = o[n]; if (v === undefined || n === '__mod') throw new PyError('Özellik hatası', "'" + o.__mod + "' içinde '" + n + "' diye bir komut yok", line);
        return v;
      }
      if (Array.isArray(o)) {
        switch (n) {
          case 'append': return mk(function (x) { o.push(x); return null; });
          case 'pop': return mk(function (i) { if (!o.length) throw new PyError('İndeks hatası', 'Boş listeden pop()', line); return i === undefined ? o.pop() : o.splice(i < 0 ? o.length + i : i, 1)[0]; });
          case 'insert': return mk(function (i, x) { o.splice(i, 0, x); return null; });
          case 'reverse': return mk(function () { o.reverse(); return null; });
          case 'sort': return mk(function () { o.sort(function (a, b) { return a < b ? -1 : a > b ? 1 : 0; }); return null; });
          case 'index': return mk(function (x) { for (var i = 0; i < o.length; i++) if (eq(o[i], x)) return i; throw new PyError('Değer hatası', 'Listede yok', line); });
          case 'count': return mk(function (x) { return o.filter(function (y) { return eq(y, x); }).length; });
        }
      }
      if (typeof o === 'string') {
        switch (n) {
          case 'upper': return mk(function () { return o.toUpperCase(); }); case 'lower': return mk(function () { return o.toLowerCase(); });
          case 'strip': return mk(function () { return o.trim(); });
          case 'join': return mk(function (a) { return iterOf(a).map(str).join(o); });
        }
      }
      throw new PyError('Özellik hatası', "'" + typeName(o) + "' değerinde '" + n + "' yok", line);
    }
    function mk(f) { f.__fn = 1; return f; }
    function toIndex(o, i, line) {
      if (typeof i !== 'number' || !Number.isInteger(i)) throw new PyError('Tür hatası', 'İndeks tam sayı olmalı', line);
      var len = typeof o === 'string' || Array.isArray(o) ? o.length : o instanceof Range ? o.len : -1;
      if (len < 0) throw new PyError('Tür hatası', "'" + typeName(o) + "' indekslenemez", line);
      var k = i < 0 ? len + i : i; if (k < 0 || k >= len) throw new PyError('İndeks hatası', 'Liste indeksi sınırın dışında', line);
      return k;
    }
    function* callFn(f, args, kw, line) {
      if (f && f.__user) {
        if (++R.depth > 120) { R.depth = 0; throw new PyError('Özyineleme hatası', 'Fonksiyon kendini çok fazla çağırdı', line); }
        var env = { vars: Object.create(null), decl: null }, d = f.def, i;
        for (i = 0; i < d.params.length; i++) {
          var pn = d.params[i].n;
          if (i < args.length) env.vars[pn] = args[i];
          else if (kw && kw[pn] !== undefined) env.vars[pn] = kw[pn];
          else if (f.defaults[i] !== undefined) env.vars[pn] = f.defaults[i];
          else throw new PyError('Tür hatası', d.name + '() için "' + pn + '" değeri eksik', line);
        }
        if (args.length > d.params.length) throw new PyError('Tür hatası', d.name + '() en fazla ' + d.params.length + ' değer alır', line);
        var fl = yield* execBlock(d.body, env);
        R.depth--;
        return fl && fl.ret !== undefined ? fl.ret : null;
      }
      if (typeof f !== 'function') throw new PyError('Tür hatası', "'" + typeName(f) + "' çağrılamaz", line);
      var r;
      try { r = f.apply(null, args); } catch (e) { if (e instanceof PyError && !e.line) e.line = line; throw e; }
      if (r && typeof r.next === 'function' && typeof r[Symbol.iterator] === 'function') r = yield* r;
      return r === undefined ? null : r;
    }
    function* ev(n, env) {
      switch (n.k) {
        case 'num': case 'str': case 'const': return n.v;
        case 'name': return lookup(n.n, env, n.line);
        case 'bin': { var a = yield* ev(n.l, env), b = yield* ev(n.r, env); return binop(n.op, a, b, n.line); }
        case 'un': { var v = yield* ev(n.e, env); if (typeof v === 'boolean') v = v ? 1 : 0; if (typeof v !== 'number') throw new PyError('Tür hatası', "'" + n.op + "' bu değere uygulanamaz", n.line); return n.op === '-' ? -v : v; }
        case 'and': { var l = yield* ev(n.l, env); return truthy(l) ? yield* ev(n.r, env) : l; }
        case 'or': { var l2 = yield* ev(n.l, env); return truthy(l2) ? l2 : yield* ev(n.r, env); }
        case 'not': return !truthy(yield* ev(n.e, env));
        case 'cmp': {
          var left = yield* ev(n.first, env);
          for (var i = 0; i < n.ops.length; i++) { var right = yield* ev(n.rest[i], env); if (!compare(n.ops[i], left, right, n.line)) return false; left = right; }
          return true;
        }
        case 'ifexp': return truthy(yield* ev(n.c, env)) ? yield* ev(n.a, env) : yield* ev(n.b, env);
        case 'list': { var o = []; for (var j = 0; j < n.items.length; j++) o.push(yield* ev(n.items[j], env)); return o; }
        case 'tuple': { var o2 = []; for (var j2 = 0; j2 < n.items.length; j2++) o2.push(yield* ev(n.items[j2], env)); return o2; }
        case 'attr': return getAttr(yield* ev(n.o, env), n.n, n.line);
        case 'index': { var ob = yield* ev(n.o, env), ix = yield* ev(n.i, env); var k = toIndex(ob, ix, n.line); return ob instanceof Range ? ob.a + k * ob.c : ob[k]; }
        case 'slice': { var ob2 = yield* ev(n.o, env), s0 = n.a ? yield* ev(n.a, env) : 0, s1 = n.b ? yield* ev(n.b, env) : undefined; return ob2.slice(s0, s1); }
        case 'call': {
          var f = yield* ev(n.f, env), args = [];
          for (var q = 0; q < n.args.length; q++) args.push(yield* ev(n.args[q], env));
          var kw = null; for (var key in n.kw) { kw = kw || {}; kw[key] = yield* ev(n.kw[key], env); }
          return yield* callFn(f, args, kw, n.line);
        }
      }
      throw new PyError('Hata', 'Bilinmeyen ifade', n.line);
    }
    function* setTarget(t, val, env) {
      if (t.k === 'name') { assign(t.n, val, env); return; }
      if (t.k === 'tuple') {
        var arr = iterOf(val, t.line); if (arr instanceof Range) arr = toArr(arr);
        if (arr.length !== t.items.length) throw new PyError('Değer hatası', 'Değer sayısı uyuşmuyor', t.line);
        for (var i = 0; i < t.items.length; i++) yield* setTarget(t.items[i], arr[i], env); return;
      }
      if (t.k === 'index') {
        var ob = yield* ev(t.o, env), ix = yield* ev(t.i, env);
        if (!Array.isArray(ob)) throw new PyError('Tür hatası', 'Bu değere öğe atanamaz', t.line);
        ob[toIndex(ob, ix, t.line)] = val;
      }
    }
    function* execBlock(body, env) {
      for (var i = 0; i < body.length; i++) {
        var s = body[i];
        R.line = s.line;
        if (--R.budget < 0) { R.budget = R.maxBudget; yield TICK; }
        switch (s.k) {
          case 'expr': yield* ev(s.e, env); break;
          case 'pass': break;
          case 'assign': { var val = yield* ev(s.e, env); for (var t = 0; t < s.targets.length; t++) yield* setTarget(s.targets[t], val, env); break; }
          case 'aug': {
            var cur = yield* ev(s.target, env), rv = yield* ev(s.e, env);
            yield* setTarget(s.target, binop(s.op, cur, rv, s.line), env); break;
          }
          case 'if': {
            var hit = false;
            for (var ti = 0; ti < s.tests.length; ti++) {
              if (truthy(yield* ev(s.tests[ti].c, env))) { hit = true; var f1 = yield* execBlock(s.tests[ti].body, env); if (f1) return f1; break; }
            }
            if (!hit && s.orelse) { var f2 = yield* execBlock(s.orelse, env); if (f2) return f2; }
            break;
          }
          case 'while': {
            while (truthy(yield* ev(s.c, env))) {
              var f3 = yield* execBlock(s.body, env);
              if (f3) { if (f3.brk) break; if (f3.cnt) continue; return f3; }
              if (--R.budget < 0) { R.budget = R.maxBudget; yield TICK; }
            }
            break;
          }
          case 'for': {
            var itv = iterOf(yield* ev(s.it, env), s.line), len = itv instanceof Range ? itv.len : itv.length;
            for (var ix = 0; ix < len; ix++) {
              var item = itv instanceof Range ? itv.a + ix * itv.c : itv[ix];
              if (s.names.length === 1) assign(s.names[0], item, env);
              else { var parts = iterOf(item, s.line); for (var pi = 0; pi < s.names.length; pi++) assign(s.names[pi], parts[pi], env); }
              var f4 = yield* execBlock(s.body, env);
              if (f4) { if (f4.brk) break; if (f4.cnt) continue; return f4; }
              if (--R.budget < 0) { R.budget = R.maxBudget; yield TICK; }
            }
            break;
          }
          case 'try': {
            var tf;
            try {
              try {
                tf = yield* execBlock(s.body, env);
                if (!tf && s.orelse) tf = yield* execBlock(s.orelse, env);
              } catch (ex) {
                if (!(ex instanceof PyError) || !s.handlers.length) throw ex;
                if (s.handlers[0].as) assign(s.handlers[0].as, ex.msg, env);
                tf = yield* execBlock(s.handlers[0].body, env);
              }
            } finally { if (s.fin) yield* execBlock(s.fin, env); }
            if (tf) return tf;
            break;
          }
          case 'def': {
            var fn = { __fn: 1, __user: 1, def: s, name: s.name, defaults: [] };
            for (var di = 0; di < s.params.length; di++) fn.defaults[di] = s.params[di].d ? yield* ev(s.params[di].d, env) : undefined;
            assign(s.name, fn, env); break;
          }
          case 'return': return { ret: s.e ? yield* ev(s.e, env) : null };
          case 'break': return { brk: 1 };
          case 'continue': return { cnt: 1 };
          case 'global': { env.decl = env.decl || {}; s.names.forEach(function (nm) { env.decl[nm] = 1; }); break; }
          case 'import': s.mods.forEach(function (m) { var mm = mod(m.n); G.vars[m.as || m.n] = mm; }); break;
          case 'from': {
            var mo = mod(s.mod);
            if (s.names === '*') { for (var kk in mo) if (kk !== '__mod') G.vars[kk] = mo[kk]; }
            else s.names.forEach(function (x) { if (mo[x.n] === undefined) throw new PyError('Modül hatası', "'" + s.mod + "' içinde '" + x.n + "' yok", s.line); G.vars[x.as || x.n] = mo[x.n]; });
            break;
          }
        }
      }
      return undefined;
    }
    R.gen = (function* () { yield* execBlock(R.ast, G); })();
  }
  Runner.prototype.step = function (now) {
    if (this.done) return;
    if (now < this.wakeAt) return;
    this.budget = this.maxBudget;
    var r;
    try { r = this.gen.next(); }
    catch (e) {
      this.done = true;
      if (e instanceof PyError) { this.error = e; if (!e.line) e.line = this.line; }
      else { this.error = new PyError('Hata', String(e && e.message || e), this.line); }
      return;
    }
    if (r.done) { this.done = true; return; }
    var y = r.value;
    this.wakeAt = (y && y.sleep !== undefined) ? now + y.sleep : now;
  };
  function check(src) {
    try { parse(src); return null; } catch (e) { return e instanceof PyError ? e : new PyError('Hata', String(e && e.message || e), 0); }
  }
  var API = { Runner: Runner, check: check, parse: parse, PyError: PyError, str: str, truthy: truthy, TICK: TICK };
  if (typeof module === 'object' && module.exports) module.exports = API; else root.PyRun = API;
})(typeof window !== 'undefined' ? window : globalThis);
