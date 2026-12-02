/* 토실도쿠 — 게임 본체
   · 퍼즐 데이터(levels.js)에서 판을 읽어 격자를 그리고
   · 한 번 누르면 ✕, 두 번 누르면 토실이 (끌면 ✕ 긋기)
   · 하트 3개, 스마트 힌트(이유 설명), 되돌리기, 자동 ✕, 별젤리
   · 오늘의 퍼즐(한국 시간 자정 기준) · 2인 온라인 대전(net.js)
*/
(function () {
  'use strict';

  var D = window.TOSILDOKU_DATA || { base: {}, daily: {}, plan: [], total: 0 };
  var NET = window.TOSIL_DOKU_NET || null;

  /* ───────── 기본 도우미 ───────── */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
  }
  var toastTimer = null;
  function toast(msg, bad) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle('is-bad', !!bad);
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2100);
  }
  function buzz(ms) {
    try { if (navigator.vibrate && save.sound) navigator.vibrate(ms || 12); } catch (e) { }
  }
  /* 아주 작은 삑 소리 (오디오 파일 없이) */
  var actx = null;
  function beep(freq, dur, type, gain) {
    if (!save.sound) return;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      var o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.value = gain == null ? 0.05 : gain;
      o.connect(g); g.connect(actx.destination);
      var t = actx.currentTime;
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { }
  }

  /* ───────── 저장 ───────── */
  var KEY = 'tosil.dokku.v1';
  var save = {
    jelly: 0, lv: 1, done: {}, best: {}, daily: { last: '', streak: 0, best: 0 },
    sound: true, autoX: true, t: 0
  };
  var saveDirty = false;
  function loadSave() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          save.jelly = Math.max(0, o.jelly | 0);
          save.lv = Math.max(1, o.lv | 0);
          save.done = o.done || {};
          save.best = o.best || {};
          save.daily = o.daily || save.daily;
          save.sound = o.sound !== false;
          save.autoX = o.autoX !== false;
          save.t = o.t || 0;
        }
      }
    } catch (e) { }
  }
  function writeSave(sync) {
    save.t = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { }
    paintJelly();
    if (sync !== false && NET) NET.saveWrite(save).catch(function () { });
  }
  function mergeRemote(remote) {
    if (!remote || typeof remote !== 'object') return;
    var changed = false;
    if ((remote.jelly | 0) > save.jelly) { save.jelly = remote.jelly | 0; changed = true; }
    if ((remote.lv | 0) > save.lv) { save.lv = remote.lv | 0; changed = true; }
    var k;
    for (k in (remote.done || {})) {
      if (!save.done[k]) { save.done[k] = remote.done[k]; changed = true; }
    }
    for (k in (remote.best || {})) {
      if (!save.best[k] || remote.best[k] < save.best[k]) { save.best[k] = remote.best[k]; changed = true; }
    }
    var rd = remote.daily || {};
    if (rd.last && (!save.daily.last || rd.last > save.daily.last)) {
      save.daily.last = rd.last;
      save.daily.streak = Math.max(rd.streak | 0, save.daily.streak | 0);
      save.daily.best = Math.max(rd.best | 0, save.daily.best | 0);
      changed = true;
    } else if (rd.streak | 0) {
      if ((rd.streak | 0) > (save.daily.streak | 0) && (rd.last || '') >= (save.daily.last || '')) {
        save.daily.streak = rd.streak | 0;
        changed = true;
      }
    }
    if (changed) writeSave(false);
  }
  function paintJelly() {
    var n = $('#jellyNum');
    if (n) n.textContent = save.jelly;
  }

  /* ───────── 퍼즐 데이터 ───────── */
  function bitsFor(n) { return n <= 4 ? 2 : (n <= 8 ? 3 : 4); }

  function hexToBytes(hex) {
    var out = new Uint8Array(hex.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }
  function unpack(n, hex) {
    var bytes = hexToBytes(hex), bits = bitsFor(n);
    var region = new Uint8Array(n * n), acc = 0, nb = 0, bi = 0;
    for (var i = 0; i < n * n; i++) {
      while (nb < bits) { acc = (acc << 8) | bytes[bi++]; nb += 8; }
      nb -= bits;
      region[i] = (acc >> nb) & ((1 << bits) - 1);
    }
    return region;
  }
  /* D4 대칭 8가지 — 규칙과 유일해를 그대로 보존한다 */
  var TF = [
    function (r, c, n) { return r * n + c; },
    function (r, c, n) { return r * n + (n - 1 - c); },
    function (r, c, n) { return (n - 1 - r) * n + c; },
    function (r, c, n) { return (n - 1 - r) * n + (n - 1 - c); },
    function (r, c, n) { return c * n + r; },
    function (r, c, n) { return c * n + (n - 1 - r); },
    function (r, c, n) { return (n - 1 - c) * n + r; },
    function (r, c, n) { return (n - 1 - c) * n + (n - 1 - r); }
  ];
  function transform(n, region, givens, t) {
    if (!t) return { region: region, givens: givens };
    var f = TF[t], out = new Uint8Array(n * n), g = [], i, r, c;
    for (r = 0; r < n; r++) {
      for (c = 0; c < n; c++) out[f(r, c, n)] = region[r * n + c];
    }
    for (i = 0; i < givens.length; i++) {
      var p = f(givens[i][0], givens[i][1], n);
      g.push([Math.floor(p / n), p % n]);
    }
    return { region: out, givens: g };
  }

  function planBand(lv) {
    var plan = D.plan || [];
    for (var i = 0; i < plan.length; i++) {
      if (lv >= plan[i][1] && lv <= plan[i][2]) return plan[i];
    }
    return plan[plan.length - 1];
  }
  function sizeOf(lv) { return planBand(lv)[0]; }
  function totalLevels() { return D.total || 5500; }

  function baseList(n, daily) {
    var pool = daily ? (D.daily || {}) : (D.base || {});
    return pool[String(n)] || [];
  }

  function buildPuzzle(n, item, t) {
    var base = unpack(n, item.p);
    var givens = item.g || [];
    var tr = transform(n, base, givens, t);
    var sol = solve(n, tr.region, tr.givens);
    return { n: n, region: tr.region, givens: tr.givens, solution: sol };
  }

  function levelPuzzle(lv) {
    var band = planBand(lv), n = band[0];
    var list = baseList(n, false);
    if (!list.length) return null;
    var k = lv - band[1];
    var bi = k % list.length;
    var t = Math.floor(k / list.length) % 8;
    return buildPuzzle(n, list[bi], t);
  }

  /* 오늘의 퍼즐 — 한국 시간 날짜 기준 */
  function kstDate(d) {
    var base = d ? new Date(d.getTime()) : new Date();
    var kst = new Date(base.getTime() + (9 * 60 + base.getTimezoneOffset()) * 60000);
    return kst.getFullYear() + '-' + pad2(kst.getMonth() + 1) + '-' + pad2(kst.getDate());
  }
  function hash32(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }
  function dailyInfo(dateStr) {
    var ds = dateStr || kstDate();
    var ymd = ds.split('-');
    var wd = new Date(Date.UTC(+ymd[0], +ymd[1] - 1, +ymd[2])).getUTCDay();  // 0=일 (한국 날짜 기준)
    var n = (wd === 1 || wd === 2) ? 7 : (wd === 0 || wd === 6 ? 9 : 8);
    var list = baseList(n, true);
    if (!list.length) { n = 8; list = baseList(8, true); }
    var h = hash32('tosil-dokku-' + ds + '-' + n);
    var bi = h % list.length;
    var t = Math.floor(h / list.length) % 8;
    return { date: ds, n: n, weekday: wd, item: list[bi], t: t };
  }

  /* ───────── 해답 구하기 (백트래킹) ───────── */
  function solve(n, region, givens) {
    var fixed = {}, i;
    for (i = 0; i < givens.length; i++) fixed[givens[i][0]] = givens[i][1];
    var usedCol = [], usedReg = [], cols = new Array(n);
    for (i = 0; i < n; i++) { usedCol[i] = false; usedReg[i] = false; cols[i] = -1; }
    for (var r0 in fixed) {
      var c0 = fixed[r0];
      usedCol[c0] = true;
      usedReg[region[(+r0) * n + c0]] = true;
      cols[+r0] = c0;
    }
    function rec(row) {
      if (row === n) return true;
      if (fixed[row] != null) return rec(row + 1);
      for (var c = 0; c < n; c++) {
        if (usedCol[c] || usedReg[region[row * n + c]]) continue;
        if (row > 0 && Math.abs(c - cols[row - 1]) < 2) continue;
        if (row + 1 < n && fixed[row + 1] != null && Math.abs(c - fixed[row + 1]) < 2) continue;
        cols[row] = c;
        usedCol[c] = true;
        usedReg[region[row * n + c]] = true;
        if (rec(row + 1)) return true;
        usedCol[c] = false;
        usedReg[region[row * n + c]] = false;
        cols[row] = -1;
      }
      return false;
    }
    return rec(0) ? cols.slice() : null;
  }

  /* ───────── 판 색칠 (구역끼리 색이 겹치지 않게) ───────── */
  var PALETTE = [
    '#D9F2E4', '#DCE9FB', '#E8E0FB', '#FDE5D6', '#FBF2C9',
    '#FBDFE8', '#E5F0D4', '#D5EEF2', '#F2E7D8', '#E2E4FC'
  ];
  function colorize(n, region) {
    var nb = [], i, r, c;
    for (i = 0; i < n; i++) nb.push({});
    for (r = 0; r < n; r++) {
      for (c = 0; c < n; c++) {
        var a = region[r * n + c];
        if (r + 1 < n) { var b = region[(r + 1) * n + c]; if (b !== a) { nb[a][b] = 1; nb[b][a] = 1; } }
        if (c + 1 < n) { var d = region[r * n + c + 1]; if (d !== a) { nb[a][d] = 1; nb[d][a] = 1; } }
      }
    }
    var order = [], deg = [];
    for (i = 0; i < n; i++) { deg.push(Object.keys(nb[i]).length); order.push(i); }
    order.sort(function (x, y) { return deg[y] - deg[x]; });
    var col = new Array(n);
    for (i = 0; i < n; i++) col[i] = -1;
    for (var oi = 0; oi < order.length; oi++) {
      var v = order[oi], used = {};
      for (var w in nb[v]) if (col[w] >= 0) used[col[w]] = 1;
      var pick = 0;
      while (used[pick]) pick++;
      col[v] = pick % PALETTE.length;
    }
    var out = new Array(n);
    for (i = 0; i < n; i++) out[i] = PALETTE[col[i]];
    return out;
  }

  /* ───────── 게임 상태 ───────── */
  var G = {
    on: false, mode: 'level', lv: 0, n: 0, region: null, givens: null, solution: null,
    cells: null, hearts: 3, hintLeft: 3, hist: [], won: false, lost: false,
    startAt: 0, timer: null, drag: null, xmode: false, zoneCells: null, duel: null,
    dailyDate: '', given: null
  };

  function newGame(opts) {
    var n, region, givens, solution, mode = opts.mode, lv = opts.lv || 0;
    if (mode === 'daily') {
      var di = dailyInfo();
      var pz = buildPuzzle(di.n, di.item, di.t);
      n = di.n; region = pz.region; givens = pz.givens; solution = pz.solution;
      G.dailyDate = di.date;
    } else {
      var band = planBand(lv), list = baseList(band[0], false);
      if (!list.length) { toast('퍼즐을 불러오지 못했어요'); return; }
      var k = lv - band[1];
      var pz2 = buildPuzzle(band[0], list[k % list.length], Math.floor(k / list.length) % 8);
      n = band[0]; region = pz2.region; givens = pz2.givens; solution = pz2.solution;
    }
    if (!solution) { toast('이 판을 준비하지 못했어요'); return; }

    G.on = true;
    G.mode = mode;
    G.lv = lv;
    G.n = n;
    G.region = region;
    G.givens = givens;
    G.solution = solution;
    G.cells = new Uint8Array(n * n);
    G.given = {};
    G.hearts = 3;
    G.hintLeft = 3;
    G.hist = [];
    G.won = false;
    G.lost = false;
    G.zoneCells = null;
    G.startAt = Date.now();
    for (var i = 0; i < givens.length; i++) {
      var idx = givens[i][0] * n + givens[i][1];
      G.cells[idx] = 2;
      G.given[idx] = 1;
    }
    $('#lobby').hidden = true;
    $('#game').hidden = false;
    renderBoard();
    paintHud();
    startTimer();
    $('#tip').textContent = n >= 8 ? '칸을 두 번 누르면 토실이 · 끌면 ✕' : '두 번 누르면 토실이가 앉아요 · 끌면 ✕';
    if (G.duel) pushDuelState(false);
  }

  function startTimer() {
    stopTimer();
    G.timer = setInterval(function () {
      if (G.won || G.lost) return;
      $('#hudTime').textContent = fmtTime(Date.now() - G.startAt);
    }, 500);
    $('#hudTime').textContent = '00:00';
  }
  function stopTimer() { if (G.timer) { clearInterval(G.timer); G.timer = null; } }

  function solutionSet() {
    var s = {};
    if (!G.solution) return s;
    for (var r = 0; r < G.n; r++) s[r * G.n + G.solution[r]] = 1;
    return s;
  }

  function renderBoard() {
    var n = G.n, board = $('#board');
    var colors = colorize(n, G.region);
    board.innerHTML = '';
    board.style.gridTemplateColumns = 'repeat(' + n + ',1fr)';
    board.style.gridTemplateRows = 'repeat(' + n + ',1fr)';
    var frag = document.createDocumentFragment();
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        var i = r * n + c;
        var d = document.createElement('div');
        d.className = 'cell';
        d.dataset.i = i;
        var bg = colors[G.region[i]];
        d.style.background = bg;
        var sh = [];
        var B = '2.5px';
        if (r === 0 || G.region[i - n] !== G.region[i]) sh.push('inset 0 ' + B + ' 0 0 var(--bline)');
        if (r === n - 1 || G.region[i + n] !== G.region[i]) sh.push('inset 0 -' + B + ' 0 0 var(--bline)');
        if (c === 0 || G.region[i - 1] !== G.region[i]) sh.push('inset ' + B + ' 0 0 0 var(--bline)');
        if (c === n - 1 || G.region[i + 1] !== G.region[i]) sh.push('inset -' + B + ' 0 0 0 var(--bline)');
        if (sh.length) d.style.boxShadow = sh.join(',');
        d.setAttribute('role', 'gridcell');
        frag.appendChild(d);
      }
    }
    board.appendChild(frag);
    refreshCells();
  }

  function cellEl(i) { return $('#board').children[i]; }

  function refreshCells() {
    var n = G.n, cells = G.cells;
    for (var i = 0; i < n * n; i++) {
      var el = cellEl(i);
      if (!el) continue;
      var v = cells[i];
      var has = el.querySelector('.cell__star');
      el.classList.toggle('is-x', v === 1);
      if (v === 2 && !has) {
        var img = document.createElement('img');
        img.className = 'cell__star';
        img.src = 'img/tosili-cell.webp';
        img.alt = '';
        el.appendChild(img);
      } else if (v !== 2 && has) {
        has.parentNode.removeChild(has);
      }
      if (G.given[i]) el.classList.add('is-given');
    }
  }

  function paintHud() {
    var n = G.n, stars = 0, i;
    for (i = 0; i < n * n; i++) if (G.cells[i] === 2) stars++;
    $('#hudLv').textContent = G.mode === 'daily' ? '오늘' : (G.mode === 'duel' ? '대전' : G.lv);
    var h = '';
    for (i = 0; i < 3; i++) h += '<span class="' + (i < G.hearts ? '' : 'off') + '">♥</span>';
    $('#hudHearts').innerHTML = h;
    $('#hudLeft').textContent = Math.max(0, n - stars);
    $('#hudTotal').textContent = n;
    $('#hintNum').textContent = G.hintLeft;
    $('#autoXBtn').setAttribute('aria-pressed', save.autoX ? 'true' : 'false');
    $('#xModeBtn').setAttribute('aria-pressed', G.xmode ? 'true' : 'false');
  }

  /* ───────── 두기 ───────── */
  function pushHist(list) { G.hist.push(list); if (G.hist.length > 200) G.hist.shift(); }

  function setCell(i, v) {
    var prev = G.cells[i];
    if (prev === v) return null;
    G.cells[i] = v;
    return { i: i, prev: prev };
  }

  function autoCross(i) {
    var n = G.n, r = Math.floor(i / n), c = i % n, out = [];
    var reg = G.region[i];
    for (var rr = 0; rr < n; rr++) {
      for (var cc = 0; cc < n; cc++) {
        var j = rr * n + cc;
        if (j === i || G.cells[j] !== 0) continue;
        var near = Math.abs(rr - r) <= 1 && Math.abs(cc - c) <= 1;
        if (rr === r || cc === c || G.region[j] === reg || near) {
          var rec = setCell(j, 1);
          if (rec) {
            var el = cellEl(j);
            if (el) el.classList.add('is-auto');
            out.push(rec);
          }
        }
      }
    }
    return out;
  }

  function placeStar(i, silent) {
    if (G.won || G.lost) return;
    if (G.given[i]) return;
    var n = G.n, r = Math.floor(i / n), c = i % n;
    var good = G.solution[r] === c;
    if (!good) {
      var hEl = $('#hudHearts');
      hEl.classList.remove('pulse');
      void hEl.offsetWidth;
      G.hearts -= 1;
      if (G.hearts < 0) G.hearts = 0;
      hEl.classList.add('pulse');
      var el = cellEl(i);
      if (el) { el.classList.remove('is-wrong'); void el.offsetWidth; el.classList.add('is-wrong'); }
      buzz(45);
      beep(196, 0.18, 'triangle', 0.06);
      paintHud();
      toast(G.hearts > 0 ? '여긴 토실이가 못 앉아요 · 하트 -1' : '하트를 다 썼어요', true);
      if (G.duel) pushDuelState(false);
      if (G.hearts <= 0) { G.lost = true; stopTimer(); showSheet('#sheetFail'); if (G.duel) pushDuelState(true); }
      return;
    }
    var move = [];
    var rec = setCell(i, 2);
    if (rec) move.push(rec);
    if (save.autoX) move = move.concat(autoCross(i));
    pushHist(move);
    refreshCells();
    beep(660, 0.1, 'sine', 0.05);
    buzz(8);
    paintHud();
    if (G.duel) pushDuelState(false);
    checkWin();
  }

  function cycleCell(i) {
    if (G.won || G.lost) return;
    if (G.given[i]) { toast('처음부터 놓여 있던 토실이예요'); return; }
    var cur = G.cells[i];
    if (cur === 0) {
      var rec = setCell(i, 1);
      if (rec) pushHist([rec]);
      refreshCells();
      buzz(5);
      beep(420, 0.05, 'square', 0.03);
    } else if (cur === 1) {
      placeStar(i);
    } else {
      var rec2 = setCell(i, 0);
      if (rec2) pushHist([rec2]);
      refreshCells();
      paintHud();
    }
    paintHud();
  }

  function paintCross(i, noHist) {
    if (G.won || G.lost) return null;
    if (G.given[i]) return null;
    if (G.cells[i] !== 0) return null;
    var rec = setCell(i, 1);
    if (!rec) return null;
    if (!noHist) pushHist([rec]);
    refreshCells();
    buzz(4);
    return rec;
  }

  function checkWin() {
    var n = G.n, stars = 0;
    for (var i = 0; i < n * n; i++) if (G.cells[i] === 2) stars++;
    if (stars < n) return;
    G.won = true;
    stopTimer();
    var ms = Date.now() - G.startAt;
    beep(740, 0.12, 'sine', 0.06);
    setTimeout(function () { beep(988, 0.16, 'sine', 0.06); }, 120);
    buzz([12, 40, 18]);
    var reward = 0;
    if (G.mode === 'daily') {
      reward = 20;
      var ds = G.dailyDate || kstDate();
      var d = save.daily || { last: '', streak: 0, best: 0 };
      if (d.last !== ds) {
        var y = new Date(new Date(ds + 'T00:00:00+09:00').getTime() - 86400000);
        var yStr = kstDate(y);
        d.streak = (d.last === yStr) ? (d.streak | 0) + 1 : 1;
        d.last = ds;
        d.best = Math.max(d.best | 0, d.streak);
      }
      save.daily = d;
    } else if (G.mode === 'level' || G.mode === 'duel') {
      var band = planBand(G.lv);
      reward = [0, 6, 8, 10, 12, 14, 16][band[0] - 3] || 8;
      var key = String(G.lv);
      var first = !save.done[key];
      if (first) { save.done[key] = 1; reward += 4; }
      if (!save.best[key] || ms < save.best[key]) save.best[key] = ms;
      if (G.lv >= save.lv) save.lv = Math.min(totalLevels(), G.lv + 1);
    }
    save.jelly += reward;
    writeSave(true);
    if (G.duel) pushDuelState(true);
    showWin(ms, reward);
  }

  function showWin(ms, reward) {
    $('#winTitle').textContent = G.mode === 'daily' ? '오늘의 퍼즐 성공!'
      : (G.mode === 'duel' ? '판을 다 풀었어요!' : G.lv + '단계 달성!');
    if (G.mode !== 'duel' && window.TosiliParty) window.TosiliParty.poseIn($('#winArt'));
    var extra = '';
    if (G.mode === 'daily') {
      extra = '연속 ' + (save.daily.streak | 0) + '일 · 최고 ' + (save.daily.best | 0) + '일<br>';
    } else {
      var key = String(G.lv);
      extra = '이 판 최고 기록 ' + fmtTime(save.best[key] || ms) + '<br>';
    }
    $('#winStat').innerHTML = extra + '이번 판 ' + fmtTime(ms) + ' · 실수 ' + (3 - G.hearts) + '번';
    $('#winJelly').textContent = '🍬 별젤리 +' + reward + '  (모두 ' + save.jelly + ')';
    $('#winNext').textContent = G.mode === 'level' ? '다음 판 (Lv.' + Math.min(totalLevels(), G.lv + 1) + ')' : '한 판 더';
    showSheet('#sheetWin');
  }

  /* ───────── 되돌리기 ───────── */
  function undo() {
    if (!G.hist.length) { toast('되돌릴 수가 없어요'); return; }
    var last = G.hist.pop();
    for (var i = last.length - 1; i >= 0; i--) {
      G.cells[last[i].i] = last[i].prev;
      var el = cellEl(last[i].i);
      if (el) el.classList.remove('is-auto');
    }
    G.won = false;
    refreshCells();
    paintHud();
    buzz(6);
  }

  /* ───────── 스마트 힌트 ───────── */
  function unitsOf(n, region) {
    var rows = [], cols = [], regs = [], i, r, c;
    for (i = 0; i < n; i++) { rows.push([]); cols.push([]); regs.push([]); }
    for (r = 0; r < n; r++) {
      for (c = 0; c < n; c++) {
        var idx = r * n + c;
        rows[r].push(idx);
        cols[c].push(idx);
        regs[region[idx]].push(idx);
      }
    }
    return { rows: rows, cols: cols, regs: regs };
  }
  function adjacentIdx(n, i) {
    var r = Math.floor(i / n), c = i % n, out = [];
    for (var dr = -1; dr <= 1; dr++) {
      for (var dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        var rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < n && cc >= 0 && cc < n) out.push(rr * n + cc);
      }
    }
    return out;
  }
  function regionName(v) {
    var names = ['민트', '하늘', '보라', '살구', '노랑', '분홍', '연두', '물빛', '모래', '라일락'];
    return names[v % names.length];
  }

  /* 현재 판 상태에서 해답 개수 (limit까지) — 확정 칸 증명에 쓴다 */
  function countSolutions(n, region, cells, limit) {
    var fixed = {}, usedCol = [], usedReg = [], cols = new Array(n), cnt = 0, i;
    for (i = 0; i < n; i++) { usedCol[i] = false; usedReg[i] = false; cols[i] = -1; }
    var starRows = [];
    for (i = 0; i < n * n; i++) {
      if (cells[i] === 2) {
        var r = Math.floor(i / n), c = i % n;
        if (fixed[r] != null) return 0;
        fixed[r] = c;
        usedCol[c] = true;
        usedReg[region[i]] = true;
        cols[r] = c;
        starRows.push(r);
      }
    }
    for (var a = 0; a < starRows.length; a++) {
      var r2 = starRows[a], c2 = fixed[r2];
      if (r2 > 0 && cols[r2 - 1] >= 0 && Math.abs(c2 - cols[r2 - 1]) < 2) return 0;
      if (r2 + 1 < n && cols[r2 + 1] >= 0 && Math.abs(c2 - cols[r2 + 1]) < 2) return 0;
      if (r2 > 0 && fixed[r2 - 1] != null && Math.abs(c2 - cols[r2 - 1]) < 2) return 0;
      if (r2 + 1 < n && fixed[r2 + 1] != null && Math.abs(c2 - cols[r2 + 1]) < 2) return 0;
    }
    function rec(row) {
      if (cnt >= limit) return;
      if (row === n) { cnt += 1; return; }
      if (fixed[row] != null) { rec(row + 1); return; }
      for (var c = 0; c < n; c++) {
        var idx = row * n + c;
        if (cells[idx] === 1) continue;          /* ✕ 표시는 못 씀 */
        if (usedCol[c] || usedReg[region[idx]]) continue;
        if (row > 0 && Math.abs(c - cols[row - 1]) < 2) continue;
        if (row + 1 < n && fixed[row + 1] != null && Math.abs(c - fixed[row + 1]) < 2) continue;
        cols[row] = c;
        usedCol[c] = true;
        usedReg[region[idx]] = true;
        rec(row + 1);
        usedCol[c] = false;
        usedReg[region[idx]] = false;
        cols[row] = -1;
        if (cnt >= limit) return;
      }
    }
    rec(0);
    return cnt;
  }

  /* 지금 판에서 '이 칸은 반드시 토실이' 또는 '이 칸은 반드시 ✕'를 증명해서 알려 준다 */
  function proveCell(n, region, cells) {
    var i, empties = [], starCells = [];
    for (i = 0; i < n * n; i++) { if (cells[i] === 0) empties.push(i); else if (cells[i] === 2) starCells.push(i); }
    if (!empties.length) return null;
    var base = countSolutions(n, region, cells, 2);
    if (base === 0) {
      /* 지금 ✕ 중에 정답 칸이 있다 → 그 칸을 알려 준다 */
      for (var e = 0; e < n * n; e++) {
        if (cells[e] !== 1) continue;
        var t = cells.slice();
        t[e] = 0;
        if (countSolutions(n, region, t, 1) === 1) {
          return {
            kind: 'cross', target: e, zone: [e], crossCells: [], unmark: [e],
            title: '✕ 표시 중에 정답 칸이 있어요',
            text: '지금 상태로는 답이 나오지 않아요. <b>' + (Math.floor(e / n) + 1) + '번째 줄 ' + (e % n + 1) +
              '번째 칸</b>의 ✕를 지우면 다시 풀려요.'
          };
        }
      }
      return null;
    }
    /* 반드시 토실이인 칸 */
    for (var k = 0; k < empties.length; k++) {
      var j = empties[k], trial = cells.slice();
      trial[j] = 2;
      if (countSolutions(n, region, trial, 2) === 1) {
        return {
          kind: 'place', target: j, zone: [j],
          title: '여기밖에 답이 없어요',
          text: '이 칸을 비워 두면 이 판은 답이 나오지 않아요.<br>그래서 <b>' +
            (Math.floor(j / n) + 1) + '번째 줄 ' + (j % n + 1) + '번째 칸</b>에 토실이가 와요.'
        };
      }
    }
    /* 반드시 ✕인 칸 */
    for (var k2 = 0; k2 < empties.length; k2++) {
      var j2 = empties[k2], trial2 = cells.slice();
      trial2[j2] = 1;
      if (countSolutions(n, region, trial2, 2) === 0) {
        return {
          kind: 'cross', target: j2, zone: [j2], crossCells: [j2],
          title: '여기엔 못 놓아요',
          text: '이 칸에 토실이를 놓으면 이 판은 답이 나오지 않아요.<br>그래서 <b>' +
            (Math.floor(j2 / n) + 1) + '번째 줄 ' + (j2 % n + 1) + '번째 칸</b>은 ✕로 지워도 돼요.'
        };
      }
    }
    return null;
  }

  /* 지금 판에서 논리로 확실한 것 하나를 찾는다 (이유 설명 포함) */
  function findHint() {
    var n = G.n, cells = G.cells, region = G.region, u = unitsOf(n, region);
    var i, stars = [], empties = 0;
    for (i = 0; i < n * n; i++) { if (cells[i] === 2) stars.push(i); else if (cells[i] === 0) empties++; }
    if (!empties) return null;

    function freeOf(list) {
      var out = [];
      for (var k = 0; k < list.length; k++) if (cells[list[k]] === 0) out.push(list[k]);
      return out;
    }
    function hasStar(list) {
      for (var k = 0; k < list.length; k++) if (cells[list[k]] === 2) return true;
      return false;
    }
    function lineName(r, c, kind) {
      if (kind === 'rows') return (r + 1) + '번째 가로줄';
      return (c + 1) + '번째 세로줄';
    }

    /* 1) 남은 칸이 딱 하나뿐인 줄/구역 → 여기에 토실이 */
    var order = [['regs', '구역'], ['rows', '가로줄'], ['cols', '세로줄']];
    for (var oi = 0; oi < order.length; oi++) {
      var kind = order[oi][0], arr = u[kind];
      for (var k = 0; k < arr.length; k++) {
        if (hasStar(arr[k])) continue;
        var free = freeOf(arr[k]);
        if (free.length === 1) {
          var cell = free[0], rr = Math.floor(cell / n), cc = cell % n;
          var where = kind === 'regs' ? ' ' + regionName(k) + '색 구역' : (kind === 'rows' ? ' 가로줄' : ' 세로줄');
          return {
            kind: 'place', target: cell, zone: arr[k],
            title: '여기밖에 없어요',
            text: '이' + where + '에는 아직 토실이가 없는데 남은 칸이 <b>딱 1칸</b>이에요.<br>' +
              '그래서 <b>' + (rr + 1) + '번째 줄 ' + (cc + 1) + '번째 칸</b>에 토실이가 와요.'
          };
        }
      }
    }

    /* 2) 구역의 남은 칸이 모두 한 줄에 몰려 있음 → 그 줄의 토실이는 이 구역 것, 줄의 다른 칸은 ✕ */
    for (var v = 0; v < n; v++) {
      var regCells = u.regs[v];
      if (hasStar(regCells)) continue;
      var rf = freeOf(regCells);
      if (rf.length < 2 || rf.length === regCells.length) continue;
      var rowsSet = {}, colsSet = {}, oneRow = true, oneCol = true, r0 = -1, c0 = -1;
      for (var q = 0; q < rf.length; q++) {
        var qr = Math.floor(rf[q] / n), qc = rf[q] % n;
        rowsSet[qr] = 1; colsSet[qc] = 1;
        if (r0 < 0) { r0 = qr; c0 = qc; } else { if (qr !== r0) oneRow = false; if (qc !== c0) oneCol = false; }
      }
      if (oneRow) {
        var cross = [];
        for (var cc2 = 0; cc2 < n; cc2++) {
          var j = r0 * n + cc2;
          if (region[j] !== v && cells[j] === 0) cross.push(j);
        }
        if (cross.length) return {
          kind: 'cross', target: cross[0], zone: regCells, crossCells: cross,
          title: '구역이 줄을 정했어요',
          text: '이 <b>' + regionName(v) + '색 구역</b>에 남은 칸이 모두 <b>' + (r0 + 1) + '번째 가로줄</b>에 있어요.<br>' +
            '구역마다 토실이는 한 마리니까, 그 가로줄의 토실이는 이 구역에서 나와요.<br>그래서 줄의 다른 칸 ' + cross.length + '개는 ✕로 지워도 돼요.'
        };
      }
      if (oneCol) {
        var cross2 = [];
        for (var rr2 = 0; rr2 < n; rr2++) {
          var j2 = rr2 * n + c0;
          if (region[j2] !== v && cells[j2] === 0) cross2.push(j2);
        }
        if (cross2.length) return {
          kind: 'cross', target: cross2[0], zone: regCells, crossCells: cross2,
          title: '구역이 줄을 정했어요',
          text: '이 <b>' + regionName(v) + '색 구역</b>에 남은 칸이 모두 <b>' + (c0 + 1) + '번째 세로줄</b>에 있어요.<br>' +
            '구역마다 토실이는 한 마리니까, 그 세로줄의 토실이는 이 구역에서 나와요.<br>그래서 줄의 다른 칸 ' + cross2.length + '개는 ✕로 지워도 돼요.'
        };
      }
    }

    /* 3) 한 줄의 남은 칸이 모두 한 구역에 몰려 있음 → 그 구역의 다른 칸은 ✕ */
    var pairs = [['rows', '가로줄'], ['cols', '세로줄']];
    for (var pi = 0; pi < pairs.length; pi++) {
      var pk = pairs[pi][0], parr = u[pk];
      for (var k3 = 0; k3 < parr.length; k3++) {
        if (hasStar(parr[k3])) continue;
        var f3 = freeOf(parr[k3]);
        if (f3.length < 2 || f3.length === parr[k3].length) continue;
        var rv = region[f3[0]], same = true;
        for (var q3 = 1; q3 < f3.length; q3++) if (region[f3[q3]] !== rv) { same = false; break; }
        if (!same) continue;
        var zone = u.regs[rv].slice();
        var cross3 = [];
        for (var z = 0; z < zone.length; z++) if (cells[zone[z]] === 0 && f3.indexOf(zone[z]) < 0) cross3.push(zone[z]);
        if (!cross3.length) continue;
        var lineIdx = Math.floor(parr[k3][0] / n);
        return {
          kind: 'cross', target: cross3[0], zone: zone, crossCells: cross3,
          title: '이 줄은 이 구역 것이에요',
          text: '이 ' + (pk === 'rows' ? '가로줄' : '세로줄') + '에서 토실이가 들어갈 수 있는 칸이 모두 <b>' +
            regionName(rv) + '색 구역</b>에 있어요.<br>그래서 <b>' + regionName(rv) + '색 구역의 토실이는 이 ' +
            (pk === 'rows' ? '가로줄' : '세로줄') + '</b>에 있고, 구역의 다른 칸 ' + cross3.length + '개는 ✕로 지워도 돼요.'
        };
      }
    }

    /* 3.5) '이 칸을 비우면 답이 없다' 증명으로 확정 칸 찾기 */
    var proof = proveCell(n, region, cells);
    if (proof) return proof;

    /* 4) 판이 거의 다 찼을 때: 이미 놓인 토실이가 지워 주는 칸 */
    if (empties <= Math.max(3, n)) {
      for (var s = 0; s < stars.length; s++) {
        var si = stars[s], sr = Math.floor(si / n), sc = si % n;
        var cand = [];
        for (var cc3 = 0; cc3 < n; cc3++) { var a1 = sr * n + cc3; if (cells[a1] === 0) cand.push(a1); }
        for (var rr3 = 0; rr3 < n; rr3++) { var a2 = rr3 * n + sc; if (cells[a2] === 0) cand.push(a2); }
        var regC = u.regs[region[si]];
        for (var rc = 0; rc < regC.length; rc++) { if (cells[regC[rc]] === 0) cand.push(regC[rc]); }
        var adj = adjacentIdx(n, si);
        for (var ad = 0; ad < adj.length; ad++) if (cells[adj[ad]] === 0) cand.push(adj[ad]);
        if (cand.length) {
          return {
            kind: 'cross', target: cand[0], zone: [cand[0]], crossCells: cand,
            title: '이미 놓인 토실이 때문에',
            text: '토실이는 같은 줄·같은 색 구역에 한 마리뿐이고, 서로 닿을 수 없어요.<br>' +
              '그래서 지금 비어 있는 <b>' + cand.length + '칸</b>은 ✕로 지워도 돼요.'
          };
        }
      }
    }

    /* 5) 마지막: 정답 칸을 살짝 */
    for (var r5 = 0; r5 < n; r5++) {
      var hasRow = false;
      for (var c5 = 0; c5 < n; c5++) if (cells[r5 * n + c5] === 2) hasRow = true;
      if (hasRow) continue;
      var tgt = r5 * n + G.solution[r5];
      if (cells[tgt] !== 0) continue;
      return {
        kind: 'place', target: tgt, zone: u.rows[r5].concat(u.regs[region[tgt]]),
        title: '정답을 살짝 보여 드릴게요',
        text: '지금 판에서 바로 풀리는 칸을 찾지 못해서 정답을 하나 알려 드려요.<br>' +
          '<b>' + (r5 + 1) + '번째 줄 ' + (G.solution[r5] + 1) + '번째 칸</b>에 토실이가 와요.'
      };
    }
    return null;
  }

  function markHint(h) {
    clearZone();
    var zone = h.zone || [], i;
    G.zoneCells = zone;
    for (i = 0; i < zone.length; i++) {
      var el = cellEl(zone[i]);
      if (el) el.classList.add('is-zone');
    }
    var t = cellEl(h.target);
    if (t) {
      t.classList.remove('is-hint');
      void t.offsetWidth;
      t.classList.add('is-hint');
    }
  }
  function clearZone() {
    var z = G.zoneCells || [];
    for (var i = 0; i < z.length; i++) {
      var el = cellEl(z[i]);
      if (el) el.classList.remove('is-zone');
    }
    $$('#board .is-hint').forEach(function (e) { e.classList.remove('is-hint'); });
    G.zoneCells = null;
  }

  var pendingHint = null;
  function openHint() {
    if (G.won || G.lost) return;
    if (G.hintLeft <= 0) {
      pendingHint = null;
      $('#hintTitle').textContent = '힌트를 다 썼어요';
      $('#hintWhy').innerHTML = '이 판에서 쓸 수 있는 힌트 3개를 모두 썼어요.<br>별젤리 <b>8개</b>로 3개를 더 받을까요?';
      $('#hintApply').textContent = '🍬 8로 3개 충전';
      $('#hintApply').dataset.mode = 'buy';
      showSheet('#sheetHint');
      return;
    }
    var h = findHint();
    if (!h) { toast('지금은 알려 줄 칸이 없어요'); return; }
    pendingHint = h;
    $('#hintTitle').textContent = h.title;
    $('#hintWhy').innerHTML = h.text;
    $('#hintApply').textContent = h.kind === 'place' ? '그 칸 표시하고 바로 놓기' : '표시하고 한 번에 ✕ 긋기';
    $('#hintApply').dataset.mode = h.kind;
    showSheet('#sheetHint');
  }

  /* ───────── 시트/화면 ───────── */
  function showSheet(sel) {
    var el = $(sel);
    if (!el) return;
    el.hidden = false;
  }
  function closeSheets() {
    $$('.sheet').forEach(function (s) { s.hidden = true; });
  }

  /* ───────── 온라인 대전 ───────── */
  function duelPush() { pushDuelState(false); }
  function pushDuelState(done) {
    if (!G.duel || !NET) return;
    var n = G.n, stars = 0;
    for (var i = 0; i < n * n; i++) if (G.cells[i] === 2) stars++;
    NET.playerSet(G.duel.code, {
      stars: stars, hearts: G.hearts, done: !!done, seat: G.duel.seat,
      ms: done ? Math.max(0, Date.now() - G.startAt) : 0
    });
  }
  function paintVersus(room) {
    if (!room || !G.duel) return;
    var me = G.duel.uid, players = room.players || {};
    var mine = players[me] || {};
    var other = null;
    for (var k in players) if (k !== me) other = players[k];
    $('#vsMe').textContent = mine.done ? ('완료 ' + fmtTime(mine.ms | 0)) : ((mine.stars | 0) + '/' + G.n);
    $('#vsYou').textContent = !other ? '—'
      : (other.done ? ('완료 ' + fmtTime(other.ms | 0)) : ((other.stars | 0) + '/' + G.n));
    $('#vsMeHearts').textContent = heartsStr(mine.hearts);
    $('#vsYouHearts').textContent = other ? heartsStr(other.hearts) : '♥♥♥';
    if (other && other.done && !G.won && !G.lost) {
      toast('짝꿍이 먼저 다 풀었어요!', true);
    }
  }
  function heartsStr(h) {
    var v = h == null ? 3 : h | 0, s = '';
    for (var i = 0; i < 3; i++) s += (i < v ? '♥' : '♡');
    return s;
  }
  function roomCodeNew() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '';
    for (var i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  function createRoom(lv) {
    if (!NET) { toast('온라인 기능을 쓰려면 인터넷이 필요해요'); return; }
    NET.ready().then(function (uid) {
      if (!uid) { toast('온라인 연결에 실패했어요'); return; }
      var code = roomCodeNew();
      NET.createRoom(code, { lv: lv, host: uid }).then(function () {
        enterRoom(code, lv, 0, uid, true);
      }).catch(function () { toast('방을 만들지 못했어요'); });
    });
  }
  function joinRoom(code) {
    if (!NET) { toast('온라인 기능을 쓰려면 인터넷이 필요해요'); return; }
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (code.length !== 4) { toast('방 코드 4자리를 넣어 주세요'); return; }
    NET.ready().then(function (uid) {
      if (!uid) { toast('온라인 연결에 실패했어요'); return; }
      NET.getRoom(code).then(function (room) {
        if (!room || !room.meta) { toast('그런 방이 없어요', true); return; }
        enterRoom(code, room.meta.lv || 1, 1, uid, false);
      }).catch(function () { toast('방을 찾지 못했어요'); });
    });
  }
  function enterRoom(code, lv, seat, uid, isHost) {
    G.duel = { code: code, lv: lv, seat: seat, uid: uid, host: isHost };
    $('#duelIntro').hidden = true;
    $('#duelRoom').hidden = false;
    $('#roomCode').textContent = code;
    $('#roomState').textContent = '짝꿍을 기다리는 중…';
    $('#roomStart').hidden = !isHost;
    if (!isHost) $('#roomStart').textContent = '짝꿍이 시작하길 기다리는 중…';
    NET.playerSet(code, { stars: 0, hearts: 3, done: false, seat: seat, t: Date.now(), lv: lv });
    NET.onRoom(code, function (room) { onRoomUpdate(room, code); });
  }
  var lastRoom = null;
  function onRoomUpdate(room, code) {
    if (!room) return;
    lastRoom = room;
    var players = room.players || {};
    var count = Object.keys(players).length;
    var meta = room.meta || {};
    if (G.duel && G.duel.code === code) {
      if (meta.status === 'waiting' && count >= 2) {
        $('#roomState').textContent = (G.duel && G.duel.host)
          ? '짝꿍이 들어왔어요! 시작을 눌러 주세요.'
          : '짝꿍이 시작하길 기다리는 중…';
      }
      if (meta.status === 'play') {
        $('#roomState').textContent = '지금 대전 중이에요.';
        if (!G.on && !G.won) {
          closeSheets();
          startDuelGame(code, meta.lv || G.duel.lv, meta.round | 0);
        }
      }
      if (G.duel && G.on && G.mode === 'duel') paintVersus(room);
      checkDuelEnd(room, meta);
    }
  }
  function startDuelGame(code, lv, round) {
    G.duel.round = round || 0;
    $('#versus').hidden = false;
    newGame({ mode: 'duel', lv: lv });
    G.duel = G.duel;
    $('#versus').hidden = false;
    pushDuelState(false);
  }
  function checkDuelEnd(room, meta) {
    if (!G.duel || !G.on || G.mode !== 'duel') return;
    var players = room.players || {};
    var ids = Object.keys(players);
    if (ids.length < 2) return;
    var doneIds = ids.filter(function (k) { return players[k] && players[k].done; });
    if (doneIds.length === 2 || (G.won && doneIds.length >= 2)) {
      doneIds.sort(function (a, b) { return (players[a].t | 0) - (players[b].t | 0); });
      var winner = doneIds[0];
      var iWon = winner === G.duel.uid;
      $('#duelEndTitle').textContent = iWon ? '이겼어요! 🎉' : '아쉬워요…';
      var mt = players[G.duel.uid] || {}, ot = players[ids.filter(function (k) { return k !== G.duel.uid; })[0]] || {};
      var myTime = mt.done ? fmtTime(mt.ms | 0) : '미완주';
      var otTime = ot.done ? fmtTime(ot.ms | 0) : '미완주';
      $('#duelEndStat').innerHTML = '내 기록 <b>' + myTime + '</b> · ' + ((mt.stars | 0) + '/' + G.n) + ' · 하트 ' + heartsStr(mt.hearts) +
        '<br>짝꿍 <b>' + otTime + '</b> · ' + ((ot.stars | 0) + '/' + G.n) + ' · 하트 ' + heartsStr(ot.hearts);
      showSheet('#sheetDuelEnd');
      G.on = false;
      stopTimer();
    }
  }

  /* ───────── 레벨 고르기 ───────── */
  var lvState = { size: 0, page: 0 };
  function openLevels() {
    var band = planBand(save.lv);
    lvState.size = band[0];
    lvState.page = Math.floor((save.lv - band[1]) / 100);
    paintLevels();
    showSheet('#sheetLevels');
  }
  function paintLevels() {
    var plan = D.plan || [];
    var seg = $('#lvSegs'), i;
    seg.innerHTML = '';
    for (i = 0; i < plan.length; i++) {
      (function (b) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = b[0] + '×' + b[0];
        btn.setAttribute('aria-pressed', String(b[0] === lvState.size));
        btn.onclick = function () { lvState.size = b[0]; lvState.page = 0; paintLevels(); };
        seg.appendChild(btn);
      })(plan[i]);
    }
    var band = plan.filter(function (b) { return b[0] === lvState.size; })[0] || plan[0];
    var start = band[1] + lvState.page * 100;
    var end = Math.min(band[2], start + 99);
    $('#lvNote').textContent = 'Lv.' + band[1] + '–' + band[2] + ' · ' + band[0] + '×' + band[0] +
      ' · 지금 ' + save.lv + '판까지 열려 있어요';
    var grid = $('#lvGrid');
    grid.innerHTML = '';
    for (var lv = start; lv <= end; lv++) {
      (function (lv) {
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = lv;
        var done = !!save.done[String(lv)];
        var open = lv <= save.lv;
        if (done) b.classList.add('is-done');
        if (lv === save.lv) b.classList.add('is-now');
        if (done) {
          var dot = document.createElement('i');
          dot.className = 'dot';
          dot.textContent = '★';
          b.appendChild(dot);
        }
        b.disabled = !open;
        b.onclick = function () { closeSheets(); newGame({ mode: 'level', lv: lv }); };
        grid.appendChild(b);
      })(lv);
    }
    $('#lvPrev').disabled = lvState.page <= 0;
    $('#lvNext').disabled = end >= band[2];
  }

  /* ───────── 이벤트 연결 ───────── */
  function bind() {
    /* 보드: 탭 = ✕ → 토실이 → 빈칸, 끌기 = ✕ */
    var board = $('#board');
    var drawn = null;
    function paintDrag(i) {
      if (!drawn || drawn.seen[i]) return;
      drawn.seen[i] = 1;
      var rec = paintCross(i, true);
      if (rec) drawn.moves.push(rec);
    }
    board.addEventListener('pointerdown', function (e) {
      var cell = e.target.closest ? e.target.closest('.cell') : null;
      if (!cell) return;
      e.preventDefault();
      var i = +cell.dataset.i;
      drawn = { start: i, moved: false, seen: {}, moves: [] };
      try { board.setPointerCapture(e.pointerId); } catch (err) { }
      if (G.xmode) { drawn.painting = true; paintDrag(i); }
    });
    board.addEventListener('pointermove', function (e) {
      if (!drawn) return;
      var el = document.elementFromPoint(e.clientX, e.clientY);
      var cell = el && el.closest ? el.closest('.cell') : null;
      if (!cell || !board.contains(cell)) return;
      var i = +cell.dataset.i;
      if (i === drawn.start) return;
      if (!drawn.painting) { drawn.painting = true; paintDrag(drawn.start); }
      paintDrag(i);
      drawn.moved = true;
    });
    board.addEventListener('pointerup', function (e) {
      if (!drawn) return;
      if (drawn.moves.length) pushHist(drawn.moves);       /* 끌어 그은 ✕는 한 번에 되돌린다 */
      else if (!drawn.moved && !drawn.painting) cycleCell(drawn.start);
      drawn = null;
    });
    board.addEventListener('pointercancel', function () {
      if (drawn && drawn.moves.length) pushHist(drawn.moves);
      drawn = null;
    });

    $('#playBtn').onclick = function () { newGame({ mode: 'level', lv: save.lv }); };
    $('#dailyBtn').onclick = function () {
      var di = dailyInfo();
      if (save.daily && save.daily.last === di.date) {
        toast('오늘 퍼즐은 이미 풀었어요 · 연속 ' + (save.daily.streak | 0) + '일');
      }
      newGame({ mode: 'daily' });
    };
    $('#levelsBtn').onclick = openLevels;
    $('#howBtn').onclick = function () { showSheet('#sheetRules'); };
    $('#undoBtn').onclick = undo;
    $('#xModeBtn').onclick = function () { G.xmode = !G.xmode; paintHud(); toast(G.xmode ? '소거 붓: 칸을 끌어 ✕를 그어요' : '소거 붓을 껐어요'); };
    $('#autoXBtn').onclick = function () {
      save.autoX = !save.autoX;
      writeSave(false);
      paintHud();
      toast(save.autoX ? '자동 ✕ 켜짐' : '자동 ✕ 꺼짐');
    };
    $('#hintBtn').onclick = openHint;
    $('#menuBtn').onclick = function () {
      $('#menuLead').textContent = G.mode === 'daily' ? '오늘의 퍼즐을 그만둘까요?' : 'Lv.' + G.lv + ' 판을 그만둘까요?';
      showSheet('#sheetMenu');
    };
    $('#hintApply').onclick = function () {
      var mode = this.dataset.mode;
      if (mode === 'buy') {
        if (save.jelly < 8) { toast('별젤리가 모자라요 (8개 필요)', true); return; }
        save.jelly -= 8;
        G.hintLeft += 3;
        writeSave(true);
        closeSheets();
        paintHud();
        toast('힌트 3개를 채웠어요');
        return;
      }
      if (!pendingHint) { closeSheets(); return; }
      var h = pendingHint;
      G.hintLeft -= 1;
      paintHud();
      closeSheets();
      markHint(h);
      if (h.kind === 'place') {
        setTimeout(function () { if (!G.given[h.target] && G.cells[h.target] !== 2) { G.cells[h.target] = 0; placeStar(h.target); } }, 120);
      } else if (h.unmark && h.unmark.length) {
        setTimeout(function () {
          var mv = [];
          for (var u2 = 0; u2 < h.unmark.length; u2++) {
            var ju = h.unmark[u2];
            if (G.cells[ju] === 1) { G.cells[ju] = 0; mv.push({ i: ju, prev: 1 }); }
          }
          if (mv.length) { pushHist(mv); refreshCells(); }
        }, 140);
      } else if (h.kind === 'cross' && h.crossCells && h.crossCells.length) {
        setTimeout(function () {
          var move = [];
          for (var k = 0; k < h.crossCells.length; k++) {
            var j = h.crossCells[k];
            if (G.cells[j] === 0) {
              G.cells[j] = 1;
              var el = cellEl(j);
              if (el) { el.classList.add('is-auto'); }
              move.push({ i: j, prev: 0 });
            }
          }
          if (move.length) { pushHist(move); refreshCells(); buzz(8); }
        }, 140);
      }
      setTimeout(clearZone, 3200);
    };
    $$('[data-close]').forEach(function (b) { b.onclick = closeSheets; });
    $$('.sheet').forEach(function (s) {
      s.addEventListener('click', function (e) { if (e.target === s) closeSheets(); });
    });

    $('#winNext').onclick = function () {
      closeSheets();
      if (G.mode === 'level') { newGame({ mode: 'level', lv: Math.min(totalLevels(), G.lv + 1) }); }
      else if (G.mode === 'daily') { goLobby(); }
      else { goLobby(); }
    };
    $('#winLobby').onclick = function () { closeSheets(); goLobby(); };
    $('#failRetry').onclick = function () { closeSheets(); newGame({ mode: G.mode, lv: G.lv }); };
    $('#failRevive').onclick = function () {
      if (save.jelly < 20) { toast('별젤리가 모자라요 (20개 필요)', true); return; }
      save.jelly -= 20;
      writeSave(true);
      G.hearts = 3;
      G.lost = false;
      paintHud();
      closeSheets();
      toast('하트를 채웠어요');
    };
    $('#failQuit').onclick = function () { closeSheets(); goLobby(); };
    $('#menuRestart').onclick = function () { closeSheets(); newGame({ mode: G.mode, lv: G.lv }); };
    $('#menuQuit').onclick = function () { closeSheets(); goLobby(); };
    $('#jellyChip').onclick = function () { toast('별젤리 ' + save.jelly + '개 · 판을 풀면 쌓여요'); };

    /* 레벨 시트 페이지 */
    $('#lvPrev').onclick = function () { if (lvState.page > 0) { lvState.page--; paintLevels(); } };
    $('#lvNext').onclick = function () { lvState.page++; paintLevels(); };

    /* 대전 */
    $('#duelBtn').onclick = function () {
      $('#duelIntro').hidden = false;
      $('#duelRoom').hidden = true;
      var sel = $('#duelLv');
      if (!sel.options.length) {
        var opts = [];
        for (var s = 4; s <= 10; s++) {
          var band = (D.plan || []).filter(function (b) { return b[0] === s; })[0];
          if (band) opts.push([s, 'Lv.' + band[1] + '부터 · ' + s + '×' + s]);
        }
        opts.forEach(function (o, idx) {
          var op = document.createElement('option');
          op.value = o[0];
          op.textContent = o[1];
          sel.appendChild(op);
        });
        sel.value = String(sizeOf(save.lv));
      }
      showSheet('#sheetDuel');
    };
    $('#duelCreate').onclick = function () {
      var size = +$('#duelLv').value || sizeOf(save.lv);
      var band = (D.plan || []).filter(function (b) { return b[0] === size; })[0] || planBand(save.lv);
      var lv = band[1] + Math.floor(Math.random() * Math.min(60, band[2] - band[1]));
      createRoom(lv);
    };
    $('#duelJoin').onclick = function () { joinRoom($('#duelCode').value); };
    $('#duelCode').addEventListener('input', function () {
      this.value = this.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    });
    $('#roomCopy').onclick = function () {
      var url = location.origin + location.pathname + '?room=' + $('#roomCode').textContent;
      var done = function () { toast('초대 링크를 복사했어요'); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(function () { prompt('링크를 복사하세요', url); });
      } else { prompt('링크를 복사하세요', url); }
    };
    $('#roomLeave').onclick = function () {
      if (G.duel && NET) NET.leaveRoom(G.duel.code, G.duel.uid);
      G.duel = null;
      $('#versus').hidden = true;
      closeSheets();
      goLobby();
    };
    $('#roomStart').onclick = function () {
      if (!G.duel) return;
      NET.startRoom(G.duel.code, G.duel.lv);
      startDuelGame(G.duel.code, G.duel.lv, 0);
    };
    $('#duelEndAgain').onclick = function () {
      if (!G.duel) { closeSheets(); goLobby(); return; }
      NET.startRoom(G.duel.code, G.duel.lv);
      closeSheets();
      startDuelGame(G.duel.code, G.duel.lv, (G.duel.round | 0) + 1);
    };
    $('#duelEndExit').onclick = function () { closeSheets(); goLobby(); };
  }

  function goLobby() {
    stopTimer();
    G.on = false;
    G.won = false;
    G.lost = false;
    $('#game').hidden = true;
    $('#lobby').hidden = false;
    $('#versus').hidden = !G.duel;
    paintLobby();
  }

  function paintLobby() {
    var lv = Math.min(totalLevels(), save.lv);
    var band = planBand(lv);
    var doneCount = Object.keys(save.done || {}).length;
    var first = doneCount === 0 && !save.daily.last;
    $('#playLabel').textContent = first ? '첫 판 시작' : '이어서 하기';
    $('#playSub').textContent = 'Lv.' + lv + ' · ' + band[0] + '×' + band[0];
    var di = dailyInfo();
    $('#dailySub').textContent = (save.daily && save.daily.last === di.date)
      ? '오늘 완료 · 연속 ' + (save.daily.streak | 0) + '일'
      : '오늘의 ' + di.n + '×' + di.n + ' 퍼즐';
    var stat = '푼 판 ' + doneCount + ' · 별젤리 ' + save.jelly;
    if (save.daily && save.daily.streak) stat += ' · 데일리 연속 ' + save.daily.streak + '일';
    $('#lobbyStat').textContent = stat;
  }

  /* ───────── 시작 ───────── */
  function boot() {
    loadSave();
    paintJelly();
    bind();
    paintLobby();
    if (NET) {
      NET.ready().then(function () {
        return NET.saveRead();
      }).then(function (remote) {
        mergeRemote(remote);
        paintLobby();
        paintJelly();
      }).catch(function () { });
    }
    /* ?room=CODE 로 들어오면 자동 참가 */
    var m = /[?&]room=([A-Za-z0-9]{4})/.exec(location.search || '');
    if (m) {
      setTimeout(function () {
        $('#duelBtn').click();
        joinRoom(m[1]);
      }, 200);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) writeSave(true);
    });
  }
  boot();
})();
