/* mBot blok tanımları (Blockly), Python üreteçleri, araç kutusu ve örnek programlar */
(function (root) {
  'use strict';
  var COL = { move: '#f59e0b', sensor: '#84cc16', control: '#fb7a2c', logic: '#38bdf8', math: '#3b82f6', vars: '#a78bfa', func: '#c084fc', text: '#eab308', fx: '#ec4899' };

  function num(n) { return { shadow: { type: 'math_number', fields: { NUM: n } } }; }

  var DEFS = [
    { type: 'mbot_forever', message0: 'sonsuza kadar tekrarla %1 %2', args0: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], previousStatement: null, colour: COL.control, tooltip: 'İçindeki bloklar durmadan tekrar eder.' },
    { type: 'mbot_move', message0: 'sür %1 hız %2', args0: [{ type: 'field_dropdown', name: 'DIR', options: [['ileri', 'F'], ['geri', 'B']] }, { type: 'input_value', name: 'SPEED', check: 'Number' }], previousStatement: null, nextStatement: null, colour: COL.move, inputsInline: true, tooltip: 'Robot sürekli sürer (başka komut gelene kadar). Hız: 0–100.' },
    { type: 'mbot_move_time', message0: 'sür %1 hız %2 süre %3 ms', args0: [{ type: 'field_dropdown', name: 'DIR', options: [['ileri', 'F'], ['geri', 'B']] }, { type: 'input_value', name: 'SPEED', check: 'Number' }, { type: 'input_value', name: 'MS', check: 'Number' }], previousStatement: null, nextStatement: null, colour: COL.move, inputsInline: true, tooltip: 'Belirtilen süre kadar sürer, sonra durur.' },
    { type: 'mbot_turn', message0: 'yerinde dön %1 hız %2', args0: [{ type: 'field_dropdown', name: 'DIR', options: [['sağa', 'R'], ['sola', 'L']] }, { type: 'input_value', name: 'SPEED', check: 'Number' }], previousStatement: null, nextStatement: null, colour: COL.move, inputsInline: true, tooltip: 'Robot yerinde dönmeye başlar.' },
    { type: 'mbot_turn_time', message0: 'yerinde dön %1 hız %2 süre %3 ms', args0: [{ type: 'field_dropdown', name: 'DIR', options: [['sağa', 'R'], ['sola', 'L']] }, { type: 'input_value', name: 'SPEED', check: 'Number' }, { type: 'input_value', name: 'MS', check: 'Number' }], previousStatement: null, nextStatement: null, colour: COL.move, inputsInline: true, tooltip: 'Belirtilen süre kadar döner, sonra durur.' },
    { type: 'mbot_turn_angle', message0: 'dön %1 %2 derece', args0: [{ type: 'field_dropdown', name: 'DIR', options: [['sağa', 'R'], ['sola', 'L']] }, { type: 'input_value', name: 'ANGLE', check: 'Number' }], previousStatement: null, nextStatement: null, colour: COL.move, inputsInline: true, tooltip: 'Robot verilen açı kadar döner ve durur (90° = dik açı).' },
    { type: 'mbot_drive', message0: 'sol motor %1 sağ motor %2', args0: [{ type: 'input_value', name: 'L', check: 'Number' }, { type: 'input_value', name: 'R', check: 'Number' }], previousStatement: null, nextStatement: null, colour: COL.move, inputsInline: true, tooltip: 'İki motoru ayrı hızlarda çalıştırır (−100…100). Fark ne kadar büyükse o kadar keskin döner.' },
    { type: 'mbot_stop', message0: 'dur', previousStatement: null, nextStatement: null, colour: COL.move, tooltip: 'Motorları durdurur.' },
    { type: 'mbot_wait', message0: 'bekle %1 ms', args0: [{ type: 'input_value', name: 'MS', check: 'Number' }], previousStatement: null, nextStatement: null, colour: COL.control, inputsInline: true, tooltip: 'Verilen süre bekler (1000 ms = 1 saniye).' },
    { type: 'mbot_distance', message0: 'ultrasonik uzaklık (cm)', output: 'Number', colour: COL.sensor, tooltip: 'Robotun önündeki en yakın nesneye uzaklık (cm). Hiçbir şey yoksa 400.' },
    { type: 'mbot_line', message0: '%1 çizgi sensörü %2 görüyor', args0: [{ type: 'field_dropdown', name: 'SIDE', options: [['sol', 'L'], ['sağ', 'R']] }, { type: 'field_dropdown', name: 'STATE', options: [['siyah', 'B'], ['beyaz', 'W']] }], output: 'Boolean', colour: COL.sensor, inputsInline: true, tooltip: 'Sensörün altındaki zemin siyah mı, beyaz mı?' },
    { type: 'mbot_time', message0: 'geçen süre (ms)', output: 'Number', colour: COL.sensor, tooltip: 'Program başladığından beri geçen süre (milisaniye).' },
    { type: 'mbot_led', message0: 'LED rengi %1', args0: [{ type: 'field_dropdown', name: 'COLOR', options: [['kırmızı', 'red'], ['yeşil', 'green'], ['mavi', 'blue'], ['sarı', 'yellow'], ['turuncu', 'orange'], ['mor', 'purple'], ['beyaz', 'white'], ['kapalı', 'off']] }], previousStatement: null, nextStatement: null, colour: COL.fx, tooltip: 'Robotun üstündeki LED’i yakar.' },
    { type: 'mbot_beep', message0: 'ses çal %1 Hz süre %2 ms', args0: [{ type: 'input_value', name: 'F', check: 'Number' }, { type: 'input_value', name: 'MS', check: 'Number' }], previousStatement: null, nextStatement: null, colour: COL.fx, inputsInline: true, tooltip: 'Buzzer ile ses çalar.' }
  ];

  function register(Blockly) {
    Blockly.common.defineBlocksWithJsonArray(DEFS);
    (function () { var o = Blockly.Blocks.controls_if.init; Blockly.Blocks.controls_if.init = function () { o.call(this); this.setStyle('loop_blocks'); }; })();
    var G = Blockly.Python, N = G.ORDER_NONE, FC = G.ORDER_FUNCTION_CALL, AT = G.ORDER_ATOMIC;
    var F = G.forBlock;
    function v(block, g, name, dflt) { return g.valueToCode(block, name, N) || dflt; }
    F.mbot_forever = function (b, g) { return 'while True:\n' + (g.statementToCode(b, 'DO') || g.PASS); };
    F.mbot_move = function (b, g) { return 'mbot.' + (b.getFieldValue('DIR') === 'F' ? 'forward' : 'backward') + '(' + v(b, g, 'SPEED', '0') + ')\n'; };
    F.mbot_move_time = function (b, g) { return 'mbot.' + (b.getFieldValue('DIR') === 'F' ? 'forward' : 'backward') + '(' + v(b, g, 'SPEED', '0') + ', ' + v(b, g, 'MS', '0') + ')\n'; };
    F.mbot_turn = function (b, g) { return 'mbot.' + (b.getFieldValue('DIR') === 'R' ? 'turn_right' : 'turn_left') + '(' + v(b, g, 'SPEED', '0') + ')\n'; };
    F.mbot_turn_time = function (b, g) { return 'mbot.' + (b.getFieldValue('DIR') === 'R' ? 'turn_right' : 'turn_left') + '(' + v(b, g, 'SPEED', '0') + ', ' + v(b, g, 'MS', '0') + ')\n'; };
    F.mbot_turn_angle = function (b, g) {
      var a = v(b, g, 'ANGLE', '0');
      if (b.getFieldValue('DIR') === 'L') a = /^\d+(\.\d+)?$/.test(a) ? '-' + a : '-(' + a + ')';
      return 'mbot.turn_angle(' + a + ')\n';
    };
    F.mbot_drive = function (b, g) { return 'mbot.drive(' + v(b, g, 'L', '0') + ', ' + v(b, g, 'R', '0') + ')\n'; };
    F.mbot_stop = function () { return 'mbot.stop()\n'; };
    F.mbot_wait = function (b, g) { return 'mbot.wait(' + v(b, g, 'MS', '0') + ')\n'; };
    F.mbot_distance = function () { return ['mbot.distance()', FC]; };
    F.mbot_time = function () { return ['mbot.time()', FC]; };
    F.mbot_line = function (b) {
      var call = 'mbot.line_' + (b.getFieldValue('SIDE') === 'L' ? 'left' : 'right') + '()';
      return b.getFieldValue('STATE') === 'B' ? [call, FC] : ['(not ' + call + ')', AT];
    };
    F.mbot_led = function (b) { return "mbot.led('" + b.getFieldValue('COLOR') + "')\n"; };
    F.mbot_beep = function (b, g) { return 'mbot.beep(' + v(b, g, 'F', '440') + ', ' + v(b, g, 'MS', '200') + ')\n'; };
  }

  var TOOLBOX = {
    kind: 'categoryToolbox', contents: [
      { kind: 'category', name: 'Hareket', colour: COL.move, contents: [
        { kind: 'block', type: 'mbot_move', fields: { DIR: 'F' }, inputs: { SPEED: num(50) } },
        { kind: 'block', type: 'mbot_move_time', fields: { DIR: 'F' }, inputs: { SPEED: num(50), MS: num(1000) } },
        { kind: 'block', type: 'mbot_turn', fields: { DIR: 'R' }, inputs: { SPEED: num(40) } },
        { kind: 'block', type: 'mbot_turn_time', fields: { DIR: 'R' }, inputs: { SPEED: num(40), MS: num(500) } },
        { kind: 'block', type: 'mbot_turn_angle', fields: { DIR: 'R' }, inputs: { ANGLE: num(90) } },
        { kind: 'block', type: 'mbot_drive', inputs: { L: num(30), R: num(30) } },
        { kind: 'block', type: 'mbot_stop' }] },
      { kind: 'category', name: 'Sensörler', colour: COL.sensor, contents: [
        { kind: 'block', type: 'mbot_distance' },
        { kind: 'block', type: 'mbot_line', fields: { SIDE: 'L', STATE: 'B' } },
        { kind: 'block', type: 'mbot_line', fields: { SIDE: 'R', STATE: 'B' } },
        { kind: 'block', type: 'mbot_time' }] },
      { kind: 'category', name: 'Kontrol', colour: COL.control, contents: [
        { kind: 'block', type: 'mbot_forever' },
        { kind: 'block', type: 'controls_if' },
        { kind: 'block', type: 'controls_if', extraState: { hasElse: true } },
        { kind: 'block', type: 'controls_repeat_ext', inputs: { TIMES: num(4) } },
        { kind: 'block', type: 'controls_whileUntil' },
        { kind: 'block', type: 'controls_flow_statements' },
        { kind: 'block', type: 'mbot_wait', inputs: { MS: num(500) } }] },
      { kind: 'category', name: 'Mantık', colour: COL.logic, contents: [
        { kind: 'block', type: 'logic_compare' }, { kind: 'block', type: 'logic_operation', fields: { OP: 'AND' } },
        { kind: 'block', type: 'logic_operation', fields: { OP: 'OR' } }, { kind: 'block', type: 'logic_negate' }, { kind: 'block', type: 'logic_boolean' }] },
      { kind: 'category', name: 'Matematik', colour: COL.math, contents: [
        { kind: 'block', type: 'math_number', fields: { NUM: 0 } }, { kind: 'block', type: 'math_arithmetic' },
        { kind: 'block', type: 'math_random_int', inputs: { FROM: num(1), TO: num(100) } },
        { kind: 'block', type: 'math_modulo' }, { kind: 'block', type: 'math_round' }] },
      { kind: 'category', name: 'Değişkenler', colour: COL.vars, custom: 'VARIABLE' },
      { kind: 'category', name: 'Fonksiyonlar', colour: COL.func, custom: 'PROCEDURE' },
      { kind: 'category', name: 'LED & Ses', colour: COL.fx, contents: [
        { kind: 'block', type: 'mbot_led', fields: { COLOR: 'green' } },
        { kind: 'block', type: 'mbot_beep', inputs: { F: num(880), MS: num(200) } },
        { kind: 'block', type: 'text_print', inputs: { TEXT: { shadow: { type: 'text', fields: { TEXT: 'Merhaba' } } } } },
        { kind: 'block', type: 'text' }] }
    ]
  };

  /* --- JSON durum oluşturucuları (örnek programlar için) --- */
  var uid = 0;
  function blk(type, o) { o = o || {}; var b = { type: type, id: 'st' + (uid++) }; if (o.f) b.fields = o.f; if (o.i) b.inputs = o.i; if (o.x) b.extraState = o.x; if (o.next) b.next = { block: o.next }; return b; }
  function N(n) { return { shadow: { type: 'math_number', id: 'sn' + (uid++), fields: { NUM: n } } }; }
  function bl(b) { return { block: b }; }
  function chain(list) { for (var i = list.length - 2; i >= 0; i--) list[i].next = { block: list[i + 1] }; return list[0]; }
  function line(side, state) { return blk('mbot_line', { f: { SIDE: side, STATE: state || 'B' } }); }
  function and(a, b) { return blk('logic_operation', { f: { OP: 'AND' }, i: { A: bl(a), B: bl(b) } }); }
  function not(a) { return blk('logic_negate', { i: { BOOL: bl(a) } }); }
  function or(a, b) { return blk('logic_operation', { f: { OP: 'OR' }, i: { A: bl(a), B: bl(b) } }); }
  function cmpLt(a, n) { return blk('logic_compare', { f: { OP: 'LT' }, i: { A: bl(a), B: N(n) } }); }
  function fwd(s) { return blk('mbot_move', { f: { DIR: 'F' }, i: { SPEED: N(s) } }); }
  function drive(l, r) { return blk('mbot_drive', { i: { L: N(l), R: N(r) } }); }

  var starters = {
    line: function () {
      uid = 0;
      var top = blk('mbot_forever', { i: { DO: bl(blk('controls_if', { x: { elseIfCount: 2, hasElse: true }, i: {
        IF0: bl(and(line('L'), line('R'))), DO0: bl(fwd(30)),
        IF1: bl(line('L')), DO1: bl(drive(5, 35)),
        IF2: bl(line('R')), DO2: bl(drive(35, 5)),
        ELSE: bl(blk('mbot_move', { f: { DIR: 'B' }, i: { SPEED: N(15) } })) } })) } });
      top.x = 30; top.y = 30; return { blocks: { languageVersion: 0, blocks: [top] } };
    },
    obstacle: function () {
      uid = 0;
      var top = blk('mbot_forever', { i: { DO: bl(blk('controls_if', { x: { hasElse: true }, i: {
        IF0: bl(cmpLt(blk('mbot_distance'), 28)),
        DO0: bl(chain([blk('mbot_turn_angle', { f: { DIR: 'L' }, i: { ANGLE: N(90) } }), blk('mbot_move_time', { f: { DIR: 'F' }, i: { SPEED: N(50), MS: N(2300) } }), blk('mbot_turn_angle', { f: { DIR: 'R' }, i: { ANGLE: N(90) } }), blk('mbot_move_time', { f: { DIR: 'F' }, i: { SPEED: N(50), MS: N(3500) } })])),
        ELSE: bl(fwd(50)) } })) } });
      top.x = 30; top.y = 30; return { blocks: { languageVersion: 0, blocks: [top] } };
    },
    sumo: function () {
      uid = 0;
      var edge = or(not(line('L')), not(line('R')));
      var top = blk('mbot_forever', { i: { DO: bl(blk('controls_if', { x: { elseIfCount: 1, hasElse: true }, i: {
        IF0: bl(blk('logic_operation', { f: { OP: 'OR' }, i: { A: bl(blk('mbot_line', { f: { SIDE: 'L', STATE: 'W' } })), B: bl(blk('mbot_line', { f: { SIDE: 'R', STATE: 'W' } })) } })),
        DO0: bl(chain([blk('mbot_move_time', { f: { DIR: 'B' }, i: { SPEED: N(70), MS: N(350) } }), blk('mbot_turn_time', { f: { DIR: 'R' }, i: { SPEED: N(60), MS: N(300) } })])),
        IF1: bl(cmpLt(blk('mbot_distance'), 50)), DO1: bl(fwd(100)),
        ELSE: bl(blk('mbot_turn', { f: { DIR: 'R' }, i: { SPEED: N(35) } })) } })) } });
      void edge; top.x = 30; top.y = 30; return { blocks: { languageVersion: 0, blocks: [top] } };
    }
  };
  var pyStarters = {
    line: "import mbot\n\nwhile True:\n    sol = mbot.line_left()     # True: sensör siyah çizgiyi görüyor\n    sag = mbot.line_right()\n\n    if sol and sag:\n        mbot.forward(30)\n    # TODO: sadece sol ya da sadece sağ sensör çizgiyi görürse ne yapmalı?\n    # TODO: ikisi de göremezse ne yapmalı?\n",
    obstacle: "import mbot\n\nwhile True:\n    uzaklik = mbot.distance()      # önündeki nesneye cm\n\n    if uzaklik < 28:\n        # TODO: engelin etrafından dolaş (mbot.turn_angle, mbot.forward(hiz, ms)...)\n        mbot.stop()\n    else:\n        mbot.forward(50)\n",
    sumo: "import mbot\n\nwhile True:\n    # Sensörler siyah ringde TRUE verir, beyaz kenarda FALSE\n    if (not mbot.line_left()) or (not mbot.line_right()):\n        mbot.backward(70, 350)     # kenardan geri dön\n        mbot.turn_right(60, 300)\n    elif mbot.distance() < 50:\n        mbot.forward(100)          # rakibi gördün: it!\n    else:\n        mbot.turn_right(35)        # rakibi ara\n"
  };

  var theme = function (Blockly) {
    var base = Blockly.Themes.Classic;
    return Blockly.Theme.defineTheme('mbotdark', {
      base: base,
      blockStyles: {
        logic_blocks: { colourPrimary: COL.logic }, loop_blocks: { colourPrimary: COL.control }, math_blocks: { colourPrimary: COL.math },
        text_blocks: { colourPrimary: COL.text }, variable_blocks: { colourPrimary: COL.vars }, variable_dynamic_blocks: { colourPrimary: COL.vars },
        procedure_blocks: { colourPrimary: COL.func }, list_blocks: { colourPrimary: '#14b8a6' }, colour_blocks: { colourPrimary: '#f43f5e' }
      },
      componentStyles: {
        workspaceBackgroundColour: '#0f1226', toolboxBackgroundColour: '#171a33', toolboxForegroundColour: '#e8e9f5',
        flyoutBackgroundColour: '#1c2040', flyoutForegroundColour: '#e8e9f5', flyoutOpacity: 0.97,
        scrollbarColour: '#6d71a8', scrollbarOpacity: 0.5, insertionMarkerColour: '#ffffff', insertionMarkerOpacity: 0.35,
        cursorColour: '#ff2a70'
      },
      fontStyle: { family: 'Nunito Sans, system-ui, sans-serif', weight: '800', size: 12 }
    });
  };

  var API = { register: register, TOOLBOX: TOOLBOX, starters: starters, pyStarters: pyStarters, theme: theme, COL: COL };
  if (typeof module === 'object' && module.exports) module.exports = API; else root.MBBlocks = API;
})(typeof window !== 'undefined' ? window : globalThis);
