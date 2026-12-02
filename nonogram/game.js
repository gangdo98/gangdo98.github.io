/* 토실이 네모네모 — 게임 로직
   퍼즐 도안은 puzzles-data.js (tools/build-puzzles.py 로 생성).
   저장: 폰 localStorage + 가족 Firebase(RTDB) — net.js */
(function () {
  'use strict';

  var DATA = window.TOSIL_NONOGRAM || { puzzles: [], levels: [] };
  var NET = window.TOSIL_NONOGRAM_NET || null;
  var LS = 'tosil-nonogram-v1';

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var pad2 = function (v) { return (v < 10 ? '0' : '') + v; };

  var LEVELS = DATA.levels || [];
  var LEVEL = {};
  LEVELS.forEach(function (l) { LEVEL[l.id] = l; });
  var PUZZLES = (DATA.puzzles || []).map(function (p, i) {
    p._i = i;
    return p;
  });
  var BY_ID = {};
  PUZZLES.forEach(function (p) { BY_ID[p.id] = p; });
  var BY_LEVEL = {};
  LEVELS.forEach(function (l) {
    BY_LEVEL[l.id] = PUZZLES.filter(function (p) { return p.level === l.id; });
  });
  /* 도감 — 같은 그림을 쓰는 퍼즐은 한 칸으로 */
  var ARTS = [];
  var ART_INDEX = {};
  PUZZLES.forEach(function (p) {
    if (!p.art) return;
    if (!ART_INDEX[p.art]) {
      ART_INDEX[p.art] = { path: p.art, name: p.tag || p.name, ids: [] };
      ARTS.push(ART_INDEX[p.art]);
    }
    ART_INDEX[p.art].ids.push(p.id);
  });

  /* ─────────────── 저장 ─────────────── */
  var S = {
    done: {},      /* id -> {ms, hearts, t} */
    daily: {},     /* 'YYYY-MM-DD' -> {id, ms} */
    seen: {},      /* art path -> 1 */
    settings: { autoX: true, sound: true, vibe: true },
    hearts: 3,
    last: '',
    lastDaily: ''
  };

  function loadLocal() {
    try {
      var raw = localStorage.getItem(LS);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (o && typeof o === 'object') {
        S.done = o.done || {};
        S.daily = o.daily || {};
        S.seen = o.seen || {};
        S.settings = Object.assign({ autoX: true, sound: true, vibe: true }, o.settings || {});
        S.hearts = typeof o.hearts === 'number' ? o.hearts : 3;
        S.last = o.last || '';
        S.lastDaily = o.lastDaily || '';
      }
    } catch (e) { }
  }

  var saveTimer = null;
  function saveLocal() {
    try {
      localStorage.setItem(LS, JSON.stringify({
        done: S.done, daily: S.daily, seen: S.seen, settings: S.settings,
        hearts: S.hearts, last: S.last, lastDaily: S.lastDaily
      }));
    } catch (e) { }
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(cloudSave, 1200);
  }

  function cloudSave() {
    if (!NET) return;
    NET.saveWrite({ done: S.done, daily: S.daily, seen: S.seen }).catch(function () { });
  }

  function cloudLoad() {
    if (!NET) return;
    NET.saveRead().then(function (o) {
      if (!o) return;
      var changed = false;
      Object.keys(o.done || {}).forEach(function (k) {
        if (!S.done[k]) { S.done[k] = o.done[k]; changed = true; }
      });
      Object.keys(o.daily || {}).forEach(function (k) {
        if (!S.daily[k]) { S.daily[k] = o.daily[k]; changed = true; }
      });
      Object.keys(o.seen || {}).forEach(function (k) {
        if (!S.seen[k]) { S.seen[k] = 1; changed = true; }
      });
      if (changed) { saveLocal(); paintLobby(); }
    }).catch(function () { });
  }

  /* ─────────────── 소리·진동 ─────────────── */
  var actx = null;
  function beep(freq, dur, vol, type) {
    if (!S.settings.sound) return;
    try {
      if (!actx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        actx = new AC();
      }
      if (actx.state === 'suspended') actx.resume();
      var o = actx.createOscillator();
      var g = actx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.value = vol == null ? 0.05 : vol;
      o.connect(g).connect(actx.destination);
      var t = actx.currentTime;
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { }
  }
  function buzz(ms) {
    if (!S.settings.vibe) return;
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { }
  }
  function toast(msg, ms) {
    var t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(t._tm);
    t._tm = setTimeout(function () { t.hidden = true; }, ms || 1800);
  }

  /* ─────────────── 화면 전환 ─────────────── */
  var SCREENS = ['lobby', 'levels', 'game'];
  function show(name) {
    SCREENS.forEach(function (s) { var el = $(s); if (el) el.hidden = (s !== name); });
    if (name !== 'game') stopTimer();
    window.scrollTo(0, 0);
  }
  function sheetOpen(id) { var el = $(id); if (el) el.hidden = false; }
  function sheetClose(id) { var el = $(id); if (el) el.hidden = true; }

  /* ─────────────── 로비 ─────────────── */
  function levelDoneCount(lv) {
    return BY_LEVEL[lv].filter(function (p) { return S.done[p.id]; }).length;
  }

  function nextPuzzle() {
    /* 이어서: 마지막으로 푼 판의 다음 판 → 없으면 그 난이도의 첫 미완 */
    if (S.last && BY_ID[S.last]) {
      var lv = BY_ID[S.last].level;
      var list = BY_LEVEL[lv];
      var i = list.indexOf(BY_ID[S.last]);
      for (var k = i + 1; k < list.length; k++) {
        if (!S.done[list[k].id]) return list[k];
      }
      for (var j = 0; j < list.length; j++) {
        if (!S.done[list[j].id]) return list[j];
      }
    }
    for (var a = 0; a < LEVELS.length; a++) {
      var l = BY_LEVEL[LEVELS[a].id];
      for (var b = 0; b < l.length; b++) {
        if (!S.done[l[b].id]) return l[b];
      }
    }
    return PUZZLES[0];
  }

  function paintLobby() {
    var p = nextPuzzle();
    if (p) {
      var doneAll = !!S.done[p.id];
      $('playLabel').textContent = doneAll ? '다시 풀기' : (Object.keys(S.done).length ? '이어서 하기' : '첫 퍼즐 시작');
      $('playSub').textContent = (LEVEL[p.level] ? LEVEL[p.level].name : '') + ' · ' + p.size + '×' + p.size +
        ' · ' + p.name;
    }
    var total = 0, done = 0;
    LEVELS.forEach(function (l) { total += BY_LEVEL[l.id].length; done += levelDoneCount(l.id); });
    var h = '';
    LEVELS.forEach(function (l) {
      var n = BY_LEVEL[l.id].length, d = levelDoneCount(l.id);
      var pct = n ? Math.round(d / n * 100) : 0;
      h += '<button class="pack" data-lv="' + l.id + '" type="button">' +
        '<span class="pack__badge" style="background:' + esc(l.color) + '">' + l.size + '×' + l.size + '</span>' +
        '<span class="pack__mid"><span class="pack__name">' + esc(l.name) + '</span>' +
        '<span class="pack__sub">' + completionWord(d, n) + '</span>' +
        '<span class="pack__prog"><i style="width:' + pct + '%;background:' + esc(l.color) + '"></i></span></span>' +
        '<span class="pack__num">' + d + '/' + n + '</span></button>';
    });
    $('packs').innerHTML = h;
    $('lobbyStat').textContent = '전체 ' + total + '판 중 ' + done + '판 완성 · 도감 ' +
      Object.keys(S.seen).length + '/' + ARTS.length;
    $('collCount').textContent = Object.keys(S.seen).length + '/' + ARTS.length;
    paintHearts(3);
    var dk = todayKey();
    $('dailySub').textContent = S.daily[dk] ? '오늘 완료 · 지난 퍼즐도 풀 수 있어요' : '매일 자정 새 퍼즐';
  }

  function completionWord(d, n) {
    if (d === 0) return '아직 시작 전 · ' + n + '판';
    if (d >= n) return '모두 완성! ' + n + '판';
    return d + '판 완성 · ' + (n - d) + '판 남았어요';
  }

  function todayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function paintHearts(n) {
    var v = typeof n === 'number' ? n : 3;
    ['lobbyHearts', 'gameHearts'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      var hs = el.querySelectorAll('.hea');
      for (var i = 0; i < hs.length; i++) hs[i].classList.toggle('off', i >= v);
    });
  }

  /* ─────────────── 레벨 목록 ─────────────── */
  var curLevel = 'normal';
  function paintLevels(lv) {
    curLevel = lv || curLevel;
    var l = LEVEL[curLevel];
    $('levelsTitle').textContent = l.name + ' · ' + l.size + '×' + l.size;
    var segs = '';
    LEVELS.forEach(function (x) {
      segs += '<button type="button" data-lv="' + x.id + '" aria-pressed="' +
        (x.id === curLevel ? 'true' : 'false') + '">' + esc(x.name) + '</button>';
    });
    $('lvSegs').innerHTML = segs;
    var d = levelDoneCount(curLevel), n = BY_LEVEL[curLevel].length;
    $('lvNote').textContent = l.size + '×' + l.size + ' · ' + n + '판 · ' + d + '판 완성';
    var h = '';
    BY_LEVEL[curLevel].forEach(function (p, i) {
      var done = !!S.done[p.id];
      var now = S.last === p.id;
      h += '<button class="lv' + (done ? ' done' : '') + (now ? ' now' : '') + '" type="button" data-id="' +
        esc(p.id) + '" aria-label="' + esc((i + 1) + '번 ' + p.name) + '">' +
        '<b>' + (i + 1) + '</b><small>' + esc(p.name) + '</small></button>';
    });
    $('lvGrid').innerHTML = h;
  }

  /* ─────────────── 게임 상태 ─────────────── */
  var g = null;
  var timerId = null;

  function clueOf(line) {
    var out = [], c = 0;
    for (var i = 0; i < line.length; i++) {
      if (line[i]) { c++; }
      else if (c) { out.push(c); c = 0; }
    }
    if (c) out.push(c);
    return out.length ? out : [0];
  }

  function ensureClues(p) {
    if (p._clue) return p._clue;
    var n = p.size;
    var sol = [];
    for (var i = 0; i < n; i++) {
      var row = [];
      for (var j = 0; j < n; j++) row.push(p.grid[i].charAt(j) === '#' ? 1 : 0);
      sol.push(row);
    }
    var rows = [], cols = [];
    for (var r = 0; r < n; r++) rows.push(clueOf(sol[r]));
    for (var c2 = 0; c2 < n; c2++) {
      var col = [];
      for (var r2 = 0; r2 < n; r2++) col.push(sol[r2][c2]);
      cols.push(clueOf(col));
    }
    p._sol = sol;
    p._clue = { rows: rows, cols: cols };
    return p._clue;
  }

  function startGame(p, opts) {
    opts = opts || {};
    ensureClues(p);
    var n = p.size;
    g = {
      p: p, n: n, sol: p._sol, clue: p._clue,
      fill: new Array(n * n).fill(0),   /* 0 빈칸, 1 칠함, 2 엑스 */
      mode: 1,
      hearts: 3,
      hints: 3,
      undo: [],
      t0: Date.now(),
      done: false,
      duel: opts.duel || null,
      daily: opts.daily || '',
      fit: 1
    };
    $('hudLevel').textContent = opts.daily ? '데일리' : ('레벨 ' + (BY_LEVEL[p.level].indexOf(p) + 1));
    $('hudDiff').textContent = (LEVEL[p.level] ? LEVEL[p.level].name : '') + ' · ' + n + '×' + n;
    $('hintNum').textContent = g.hints;
    setMode(1);
    $('duelBar').hidden = !opts.duel;
    show('game');
    buildBoard();
    paintHearts(3);
    startTimer();
    updateTip();
  }

  function startTimer() {
    stopTimer();
    timerId = setInterval(updateTip, 1000);
  }
  function stopTimer() {
    if (timerId) { clearInterval(timerId); timerId = null; }
  }
  function elapsed() { return g ? Math.floor((Date.now() - g.t0) / 1000) : 0; }
  function mmss(s) { return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60); }

  function updateTip() {
    if (!g) return;
    var target = 0, got = 0;
    for (var i = 0; i < g.fill.length; i++) {
      if (g.sol[Math.floor(i / g.n)][i % g.n]) { target++; if (g.fill[i] === 1) got++; }
    }
    $('tip').textContent = '남은 칸 ' + (target - got) + ' · ' + mmss(elapsed());
  }

  /* ─────────────── 판 그리기 ─────────────── */
  function buildBoard() {
    var n = g.n;
    var board = $('board');
    board.style.setProperty('--n', n);
    var hc = '';
    for (var c = 0; c < n; c++) {
      hc += '<div class="chint" data-c="' + c + '">' +
        g.clue.cols[c].map(function (v) { return '<span>' + (v || '') + '</span>'; }).join('') + '</div>';
    }
    $('colHints').innerHTML = hc;
    var hr = '';
    for (var r = 0; r < n; r++) {
      hr += '<div class="rhint" data-r="' + r + '">' +
        g.clue.rows[r].map(function (v) { return '<span>' + (v || '') + '</span>'; }).join('') + '</div>';
    }
    $('rowHints').innerHTML = hr;
    var cells = '';
    for (var i = 0; i < n; i++) {
      for (var j = 0; j < n; j++) {
        cells += '<div class="cell" data-i="' + i + '" data-j="' + j + '"></div>';
      }
    }
    $('cells').innerHTML = cells;
    cellEls = null;
    layout();
    paintCells();
  }

  function layout() {
    var n = g.n;
    var wrap = $('boardWrap');
    var availW = (wrap.clientWidth || 374) - 6;
    var availH = (wrap.clientHeight || 520) - 6;
    var rh = n <= 5 ? 44 : n <= 10 ? 54 : n <= 15 ? 64 : 76;
    var ch = rh;
    var cell = Math.min((availW - rh) / n, (availH - ch) / n);
    cell = Math.max(cell, n > 15 ? 13 : 15);
    cell = Math.min(cell, n <= 5 ? 52 : 40);
    cell = cell * g.fit;
    var hf = n >= 15 ? Math.max(9, Math.min(12, cell * 0.74)) : Math.max(8.5, Math.min(15, cell * 0.55));
    var b = $('board');
    b.style.setProperty('--cell', cell.toFixed(2) + 'px');
    b.style.setProperty('--rh', (rh * Math.min(g.fit, 1.15)).toFixed(1) + 'px');
    b.style.setProperty('--ch', (ch * Math.min(g.fit, 1.15)).toFixed(1) + 'px');
    b.style.setProperty('--bw', (cell * n).toFixed(1) + 'px');
    b.style.setProperty('--bh', (cell * n).toFixed(1) + 'px');
    b.style.setProperty('--hfont', hf.toFixed(1) + 'px');
    b.style.margin = 'auto';
    fitHints();
  }

  /* 숫자가 많은 줄은 글자를 조금 줄여 힌트 칸 안에 넣는다 */
  function fitHints() {
    var rh = $('rowHints').children;
    for (var r = 0; r < rh.length; r++) {
      var el = rh[r];
      var fs = parseFloat(getComputedStyle(el).fontSize) || 9;
      var guard = 0;
      while (el.scrollWidth > el.clientWidth + 1 && fs > 5.5 && guard < 10) {
        fs -= 0.6; guard++;
        el.style.fontSize = fs.toFixed(2) + 'px';
      }
    }
  }

  var cellEls = null;
  function paintCells() {
    if (!cellEls) cellEls = $('cells').children;
    var n = g.n;
    for (var i = 0; i < n; i++) {
      for (var j = 0; j < n; j++) {
        var el = cellEls[i * n + j];
        var v = g.fill[i * n + j];
        el.className = 'cell' + (v === 1 ? ' on' : v === 2 ? ' x' : '');
      }
    }
    paintHintsDone();
  }

  function lineFillRuns(arr) {
    var out = [], c = 0;
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] === 1) c++;
      else if (c) { out.push(c); c = 0; }
    }
    if (c) out.push(c);
    return out.length ? out : [0];
  }

  function sameClue(a, b) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  function rowDone(r) {
    var arr = [];
    for (var j = 0; j < g.n; j++) arr.push(g.fill[r * g.n + j]);
    return sameClue(lineFillRuns(arr), g.clue.rows[r]);
  }
  function colDone(c) {
    var arr = [];
    for (var i = 0; i < g.n; i++) arr.push(g.fill[i * g.n + c]);
    return sameClue(lineFillRuns(arr), g.clue.cols[c]);
  }

  function paintHintsDone() {
    var rh = $('rowHints').children, ch = $('colHints').children;
    for (var r = 0; r < g.n; r++) rh[r].classList.toggle('done', rowDone(r));
    for (var c = 0; c < g.n; c++) ch[c].classList.toggle('done', colDone(c));
  }

  /* ─────────────── 조작 ─────────────── */
  function setMode(m) {
    g.mode = m;
    $('modeFill').setAttribute('aria-pressed', m === 1 ? 'true' : 'false');
    $('modeX').setAttribute('aria-pressed', m === 2 ? 'true' : 'false');
  }

  function idxOf(el) {
    if (!el || !el.dataset || el.dataset.i == null) return -1;
    return (+el.dataset.i) * g.n + (+el.dataset.j);
  }

  function applyAt(el, drag) {
    if (!g || g.done) return;
    var k = idxOf(el);
    if (k < 0) return;
    var i = Math.floor(k / g.n), j = k % g.n;
    var want = g.mode;
    var cur = g.fill[k];
    if (cur === want) return;

    if (want === 1) {
      if (g.sol[i][j] === 0) {
        /* 틀린 칸 */
        g.fill[k] = 2;
        el.className = 'cell x';
        el.classList.add('bad');
        var e = el;
        setTimeout(function () { if (e) e.classList.remove('bad'); }, 460);
        g.hearts--;
        paintHearts(g.hearts);
        beep(180, 0.16, 0.06, 'square');
        buzz(28);
        if (g.hearts <= 0) { failLevel(); return; }
        if (g.duel) netPush();
        return;
      }
      pushUndo(k, cur);
      g.fill[k] = 1;
      el.className = 'cell on';
      beep(drag ? 520 : 620, 0.05, 0.035);
    } else {
      pushUndo(k, cur);
      g.fill[k] = 2;
      el.className = 'cell x';
    }
    afterChange();
  }

  function pushUndo(k, was) {
    g.undo.push({ k: k, was: was });
    if (g.undo.length > 400) g.undo.shift();
  }

  var lastChange = 0;
  function afterChange() {
    paintHintsDone();
    if (S.settings.autoX) autoCross();
    updateTip();
    if (g.duel) netPush();
    checkWin();
  }

  function autoCross() {
    var n = g.n, changed = false;
    for (var r = 0; r < n; r++) {
      if (!rowDone(r)) continue;
      for (var j = 0; j < n; j++) {
        var k = r * n + j;
        if (g.fill[k] === 0) { g.fill[k] = 2; changed = true; }
      }
    }
    for (var c = 0; c < n; c++) {
      if (!colDone(c)) continue;
      for (var i = 0; i < n; i++) {
        var kk = i * n + c;
        if (g.fill[kk] === 0) { g.fill[kk] = 2; changed = true; }
      }
    }
    if (changed) {
      for (var m = 0; m < g.fill.length; m++) {
        var el = cellEls[m];
        var v = g.fill[m];
        var cls = 'cell' + (v === 1 ? ' on' : v === 2 ? ' x' : '');
        if (el.className.indexOf('bad') >= 0) cls += ' bad';
        el.className = cls;
      }
    }
  }

  function checkWin() {
    if (!g || g.done) return;
    var n = g.n;
    for (var r = 0; r < n; r++) if (!rowDone(r)) return;
    for (var c = 0; c < n; c++) if (!colDone(c)) return;
    winLevel();
  }

  /* 드래그 채우기 */
  var dragging = false, dragMoved = false;
  function cellFromPoint(x, y) {
    var el = document.elementFromPoint(x, y);
    while (el && el !== document.body && !(el.dataset && el.dataset.i != null)) el = el.parentElement;
    return el && el.dataset && el.dataset.i != null ? el : null;
  }
  function bindBoard() {
    var cells = $('cells');
    cells.addEventListener('pointerdown', function (e) {
      if (!g || g.done) return;
      var el = cellFromPoint(e.clientX, e.clientY);
      if (!el) return;
      dragging = true; dragMoved = false;
      try { cells.setPointerCapture(e.pointerId); } catch (err) { }
      applyAt(el, false);
      e.preventDefault();
    });
    cells.addEventListener('pointermove', function (e) {
      if (!dragging || !g || g.done) return;
      if (e.buttons === 0 && e.pointerType === 'mouse') { dragging = false; return; }
      var el = cellFromPoint(e.clientX, e.clientY);
      if (!el) return;
      dragMoved = true;
      applyAt(el, true);
      e.preventDefault();
    });
    function end() { dragging = false; }
    cells.addEventListener('pointerup', end);
    cells.addEventListener('pointercancel', end);
    cells.addEventListener('pointerleave', end);
    window.addEventListener('pointerup', end);
  }

  function undo() {
    if (!g || !g.undo.length) { toast('되돌릴 게 없어요'); return; }
    var a = g.undo.pop();
    g.fill[a.k] = a.was;
    var el = cellEls[a.k];
    el.className = 'cell' + (a.was === 1 ? ' on' : a.was === 2 ? ' x' : '');
    paintHintsDone();
    updateTip();
    beep(360, 0.05, 0.03);
  }

  function useHint() {
    if (!g || g.done) return;
    if (g.hints <= 0) { toast('힌트를 다 썼어요'); return; }
    /* 아직 칠하지 않은 정답 칸 중 하나 */
    var cand = [];
    for (var i = 0; i < g.n; i++) {
      for (var j = 0; j < g.n; j++) {
        var k = i * g.n + j;
        if (g.sol[i][j] === 1 && g.fill[k] !== 1) cand.push(k);
      }
    }
    if (!cand.length) { toast('칠할 칸이 없어요'); return; }
    var k = cand[Math.floor(Math.random() * cand.length)];
    g.hints--;
    $('hintNum').textContent = g.hints;
    g.undo.push({ k: k, was: g.fill[k] });
    g.fill[k] = 1;
    var el = cellEls[k];
    el.className = 'cell on hint';
    beep(880, 0.1, 0.05, 'triangle');
    afterChange();
  }

  /* ─────────────── 완료 ─────────────── */
  function winLevel() {
    g.done = true;
    stopTimer();
    var p = g.p;
    var ms = elapsed();
    var first = !S.done[p.id];
    var prev = S.done[p.id];
    S.done[p.id] = {
      ms: prev ? Math.min(prev.ms || ms, ms) : ms,
      hearts: g.hearts,
      t: Date.now()
    };
    if (p.art) S.seen[p.art] = 1;
    S.last = p.id;
    if (g.daily) {
      S.daily[g.daily] = { id: p.id, ms: ms };
      S.lastDaily = g.daily;
    }
    saveLocal();
    beep(660, 0.12, 0.06, 'sine');
    setTimeout(function () { beep(880, 0.16, 0.06, 'sine'); }, 130);
    buzz([18, 60, 24]);

    /* 완료 화면 */
    $('winKicker').textContent = first ? '레벨 완료!' : '다시 완료!';
    $('winTitle').textContent = first ? '축하합니다!' : '통과하셨습니다!';
    $('winArt').src = p.big || p.art || 'img/hero.webp';
    $('winArt').alt = p.name + ' 토실이 그림';
    $('winTag').textContent = p.tag || p.name;
    $('winAdded').hidden = !first;

    var next = nextAfter(p, g.daily);
    $('winNext').dataset.id = next ? next.id : '';
    $('winNextSub').textContent = next
      ? ((LEVEL[next.level] ? LEVEL[next.level].name : '') + ' · ' + next.size + '×' + next.size + ' · ' + next.name)
      : '모든 퍼즐을 다 풀었어요!';
    $('winNext').firstChild.nodeValue = next ? '다음 레벨 ' : '홈으로 ';

    /* 목표 카드 */
    var goals = [
      { t: '이 판 완성', v: mmss(ms), on: true },
      { t: '힌트 남은 수', v: g.hints + '/3', on: g.hints > 0 },
      { t: '하트 남은 수', v: g.hearts + '/3', on: g.hearts === 3 },
      { t: '도감', v: Object.keys(S.seen).length + '/' + ARTS.length, on: true }
    ];
    $('winGoals').innerHTML = goals.map(function (x) {
      return '<span class="goal' + (x.on ? ' goal--on' : '') + '">' + esc(x.t) + '<b>' + esc(x.v) + '</b></span>';
    }).join('');

    confetti();
    sheetOpen('sheetWin');
    var artSrc = p.big || p.art || 'img/hero.webp';
    $('winArt').removeAttribute('src');
    $('winArt').src = artSrc;
    if (g.duel) duelFinish();

    /* 혼자 푸는 네모네모 — 그림을 완성할 때마다 토실이 축하 파티 */
    if (!g.duel && window.TosiliParty) {
      var lvNo = 0;
      for (var q = 0; q < LEVELS.length; q++) if (LEVELS[q].id === p.level) lvNo = q + 1;
      setTimeout(function () {
        if (!g.done) return;
        window.TosiliParty.celebrate(lvNo, {
          unit: '단계',
          note: '“' + (p.name || '토실이') + '” 그림을 완성했어요! 힌트 ' + g.hints + '개 · 하트 ' + g.hearts + '개 남았어요.',
          onNext: function () {
            var nx = $('winNext');
            if (nx && nx.dataset.id) nx.click();
          }
        });
      }, 620);
    }
  }

  function nextAfter(p, isDaily) {
    if (isDaily) return null;
    var list = BY_LEVEL[p.level];
    var i = list.indexOf(p);
    for (var k = i + 1; k < list.length; k++) if (!S.done[list[k].id]) return list[k];
    for (var l = 0; l < LEVELS.length; l++) {
      if (LEVELS[l].id === p.level) continue;
      var nl = BY_LEVEL[LEVELS[l].id];
      for (var m = 0; m < nl.length; m++) if (!S.done[nl[m].id]) return nl[m];
    }
    for (var a = 0; a < list.length; a++) if (!S.done[list[a].id]) return list[a];
    return null;
  }

  function confetti() {
    var box = $('confetti');
    box.innerHTML = '';
    var cols = ['#FFD166', '#8CF0B3', '#FFFFFF', '#B8CCFF', '#FFB4C8', '#F5B524'];
    for (var i = 0; i < 46; i++) {
      var s = document.createElement('i');
      s.style.left = (Math.random() * 100) + '%';
      s.style.background = cols[i % cols.length];
      s.style.animationDuration = (1.9 + Math.random() * 1.8) + 's';
      s.style.animationDelay = (Math.random() * 0.7) + 's';
      s.style.width = (4 + Math.random() * 6) + 'px';
      s.style.height = (8 + Math.random() * 8) + 'px';
      box.appendChild(s);
    }
  }

  function failLevel() {
    if (!g) return;
    g.done = true;
    stopTimer();
    sheetOpen('sheetFail');
  }

  /* ─────────────── 도감 ─────────────── */
  function paintCollection() {
    var seen = Object.keys(S.seen).length;
    $('collTitleCount').textContent = seen + '/' + ARTS.length;
    $('collLead').textContent = seen
      ? '완성한 토실이 그림이에요. 그림을 누르면 크게 볼 수 있어요.'
      : '퍼즐을 풀면 토실이 그림이 한 장씩 쌓여요.';
    var h = '';
    ARTS.forEach(function (a, i) {
      var on = !!S.seen[a.path];
      h += '<button class="art' + (on ? '' : ' locked') + '" type="button" data-art="' + i + '"' +
        (on ? '' : ' aria-label="아직 못 만난 그림"') + '>' +
        (on ? '<img src="' + esc(thumbOf(a.path)) + '" alt="' + esc(a.name) + '" decoding="async" fetchpriority="low">' : '') +
        '<span>' + esc(on ? a.name : '???') + '</span></button>';
    });
    $('collGrid').innerHTML = h;
    layoutColl();
  }

  /* 도감 칸을 정사각으로 — 줄 높이를 폭에서 계산해 준다 */
  function layoutColl() {
    var g = $('collGrid');
    if (!g || !g.children.length) return;
    var w = g.clientWidth || 300;
    var cols = w > 420 ? 5 : 4;
    var gap = 7;
    var size = Math.max(52, Math.floor((w - (cols - 1) * gap) / cols));
    g.style.gridTemplateColumns = 'repeat(' + cols + ', ' + size + 'px)';
    g.style.gridAutoRows = size + 'px';
    for (var i = 0; i < g.children.length; i++) {
      g.children[i].style.height = size + 'px';
      g.children[i].style.width = size + 'px';
    }
  }
  function thumbOf(path) {
    var a = ART_INDEX[path];
    var p0 = a && BY_ID[a.ids[0]];
    return (p0 && p0.thumb) ? p0.thumb : path;
  }

  function openArt(i) {
    var a = ARTS[i];
    if (!a || !S.seen[a.path]) return;
    var p0 = BY_ID[a.ids[0]];
    sheetOpen('sheetArt');
    $('artImg').src = (p0 && p0.big) ? p0.big : a.path;
    $('artImg').alt = a.name;
    $('artTag').textContent = a.name;
    var cnt = a.ids.filter(function (id) { return S.done[id]; }).length;
    $('artMeta').textContent = cnt + '판에서 완성했어요 · ' + a.ids.length + '가지 도안';
  }

  /* ─────────────── 데일리 ─────────────── */
  var calY, calM;   /* 0-based month */
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = (h * 16777619) >>> 0;
    }
    return h >>> 0;
  }
  function dailyPuzzle(key) {
    var list = BY_LEVEL.hard || BY_LEVEL.normal || PUZZLES;
    return list[hashStr(key) % list.length];
  }
  function paintCal() {
    var now = new Date();
    if (calY == null) { calY = now.getFullYear(); calM = now.getMonth(); }
    $('calMonth').textContent = calY + '년 ' + (calM + 1) + '월';
    var first = new Date(calY, calM, 1);
    var startDow = first.getDay();
    var days = new Date(calY, calM + 1, 0).getDate();
    var dow = ['일', '월', '화', '수', '목', '금', '토'];
    var h = '';
    dow.forEach(function (d) { h += '<div class="cal__dow">' + d + '</div>'; });
    for (var i = 0; i < startDow; i++) h += '<div class="cal__day off"></div>';
    var tk = todayKey();
    for (var d = 1; d <= days; d++) {
      var key = calY + '-' + pad2(calM + 1) + '-' + pad2(d);
      var done = !!S.daily[key];
      var cls = 'cal__day' + (done ? ' done' : '') + (key === tk ? ' today' : '') +
        (key < tk ? ' past' : '') + (key > tk ? ' future' : '');
      h += '<button class="' + cls + '" type="button" data-day="' + key + '">' + d + '</button>';
    }
    $('cal').innerHTML = h;
    var todayDone = !!S.daily[tk];
    $('calNote').textContent = todayDone
      ? '오늘 퍼즐을 풀었어요! 지난 날짜를 눌러 못 푼 퍼즐도 풀 수 있어요.'
      : '오늘의 퍼즐은 15×15 한 판이에요.';
    $('dailyPlay').textContent = todayDone ? '오늘 퍼즐 다시 보기' : '오늘 퍼즐 풀기';
  }

  /* ─────────────── 2인 대전 ─────────────── */
  var duel = null;  /* {code, p, role, started} */

  function makeCode() {
    var cs = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var s = '';
    for (var i = 0; i < 4; i++) s += cs.charAt(Math.floor(Math.random() * cs.length));
    return s;
  }

  function paintDuelOptions() {
    var sel = $('duelLv');
    var h = '';
    ['normal', 'hard', 'expert'].forEach(function (lv) {
      var list = BY_LEVEL[lv];
      list.slice(0, 40).forEach(function (p, i) {
        h += '<option value="' + esc(p.id) + '">' + esc(LEVEL[lv].name + ' · ' + p.name) + '</option>';
      });
    });
    sel.innerHTML = h;
  }

  function duelCreate() {
    if (!NET) { toast('대전은 인터넷 연결이 필요해요'); return; }
    var p = BY_ID[$('duelLv').value] || BY_LEVEL.normal[0];
    var code = makeCode();
    $('duelCreate').disabled = true;
    NET.createRoom(code, { lv: p.id, size: p.size, total: totalFilled(p) }).then(function () {
      duel = { code: code, p: p, started: false };
      enterDuelRoom();
    }).catch(function () {
      $('duelCreate').disabled = false;
      toast('방을 못 만들었어요 · 인터넷을 확인해 주세요');
    });
  }

  function totalFilled(p) {
    var c = 0;
    ensureClues(p);
    for (var i = 0; i < p.size; i++) for (var j = 0; j < p.size; j++) if (p._sol[i][j]) c++;
    return c;
  }

  function duelJoin(code) {
    if (!NET) { toast('대전은 인터넷 연결이 필요해요'); return; }
    code = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (code.length !== 4) { toast('방 코드 4자리를 넣어 주세요'); return; }
    NET.getRoom(code).then(function (room) {
      if (!room || !room.meta) { toast('그런 방이 없어요'); return; }
      var p = BY_ID[room.meta.lv] || BY_LEVEL.normal[0];
      return NET.joinRoom(code, { lv: p.id, size: p.size, total: totalFilled(p) }).then(function () {
        duel = { code: code, p: p, started: room.meta.status === 'play' };
        enterDuelRoom();
      });
    }).catch(function () { toast('참가하지 못했어요'); });
  }

  function enterDuelRoom() {
    $('duelIntro').hidden = true;
    $('duelRoom').hidden = false;
    $('roomCode').textContent = duel.code;
    $('roomState').textContent = '짝꿍을 기다리는 중…';
    $('roomStart').hidden = false;
    $('roomStart').disabled = false;
    NET.onRoom(duel.code, onRoom);
  }

  function onRoom(val) {
    if (!duel || !val) return;
    var meta = val.meta || {};
    var players = val.players || {};
    var me = NET.uid();
    var ids = Object.keys(players);
    var others = ids.filter(function (k) { return k !== me; });
    var who = '';
    ids.forEach(function (k, i) {
      var pl = players[k];
      who += '<span>' + (k === me ? '🐣 나' : '🐥 짝꿍') + ' · ' + (pl.done ? '완료' : (pl.filled | 0) + '/' + (pl.total | 0)) + '</span>';
    });
    $('roomWho').innerHTML = who;
    if (meta.status === 'waiting') {
      $('roomState').textContent = others.length ? '짝꿍이 들어왔어요! 시작을 눌러 주세요.' : '짝꿍을 기다리는 중…';
    }
    if (meta.status === 'play' && !duel.started) {
      duel.started = true;
      duel.p = BY_ID[meta.lv] || duel.p;
      sheetClose('sheetDuel');
      startGame(duel.p, { duel: duel });
      toast('대전 시작! 먼저 완성하는 사람이 이겨요');
    }
    if (duel.started && g && g.duel) {
      var op = others.length ? players[others[0]] : null;
      if (op) {
        var tot = op.total || g.total || 1;
        var pct = Math.min(100, Math.round((op.filled | 0) / tot * 100));
        $('pYou').style.width = pct + '%';
        $('dYou').textContent = pct + '%';
        if (op.done && !g.done) duelLose(op);
      }
    }
  }

  function netPush() {
    if (!duel || !g || !NET) return;
    var filled = 0;
    for (var i = 0; i < g.fill.length; i++) if (g.fill[i] === 1) filled++;
    g.filled = filled;
    g.total = totalFilled(g.p);
    var tot = g.total || 1;
    var pct = Math.min(100, Math.round(filled / tot * 100));
    $('pMe').style.width = pct + '%';
    $('dMe').textContent = pct + '%';
    NET.playerSet(duel.code, { filled: filled, total: tot, hearts: g.hearts, ms: elapsed(), done: !!g.done });
  }

  function duelFinish() {
    if (!duel || !g || !NET) return;
    NET.playerSet(duel.code, { filled: g.filled || 0, total: totalFilled(g.p), done: true, ms: elapsed(), hearts: g.hearts });
  }

  function duelLose(op) {
    if (!g || g.done) return;
    g.done = true;
    stopTimer();
    sheetClose('sheetWin');
    $('duelEndTitle').textContent = '짝꿍이 먼저 완성했어요';
    $('duelEndStat').textContent = '짝꿍 기록 ' + mmss(Math.floor((op.ms || 0) / 1000)) + ' · 내 기록 ' + mmss(elapsed());
    sheetOpen('sheetDuelEnd');
  }

  function duelLeave() {
    if (duel && NET) NET.leaveRoom(duel.code);
    duel = null;
    $('duelIntro').hidden = false;
    $('duelRoom').hidden = true;
    sheetClose('sheetDuel');
    sheetClose('sheetDuelEnd');
  }

  /* ─────────────── 이벤트 연결 ─────────────── */
  function bindUI() {
    /* 로비 */
    $('playBtn').addEventListener('click', function () {
      startGame(nextPuzzle());
    });
    $('packs').addEventListener('click', function (e) {
      var b = e.target.closest('.pack');
      if (!b) return;
      paintLevels(b.getAttribute('data-lv'));
      show('levels');
    });
    $('dailyBtn').addEventListener('click', function () {
      calY = null;
      paintCal();
      sheetOpen('sheetDaily');
    });
    $('duelBtn').addEventListener('click', function () {
      paintDuelOptions();
      $('duelIntro').hidden = false;
      $('duelRoom').hidden = true;
      sheetOpen('sheetDuel');
    });
    $('collectionBtn').addEventListener('click', function () {
      sheetOpen('sheetColl');
      paintCollection();
    });
    $('howBtn').addEventListener('click', function () { sheetOpen('sheetRules'); });
    $('lobbyHearts').addEventListener('click', function () { sheetOpen('sheetSettings'); });

    /* 레벨 */
    $('levelsBack').addEventListener('click', function () { show('lobby'); paintLobby(); });
    $('lvSegs').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-lv]');
      if (!b) return;
      paintLevels(b.getAttribute('data-lv'));
    });
    $('lvGrid').addEventListener('click', function (e) {
      var b = e.target.closest('.lv');
      if (!b) return;
      var p = BY_ID[b.getAttribute('data-id')];
      if (p) startGame(p);
    });

    /* 게임 */
    bindBoard();
    $('gameBack').addEventListener('click', function () {
      if (!g) { show('lobby'); return; }
      $('menuLead').textContent = '지금까지 ' + mmss(elapsed()) + ' · 남은 칸 ' +
        g.fill.filter(function (v) { return v !== 1; }).length;
      sheetOpen('sheetMenu');
    });
    $('gameHearts').addEventListener('click', function () { sheetOpen('sheetSettings'); });
    $('modeFill').addEventListener('click', function () { setMode(1); });
    $('modeX').addEventListener('click', function () { setMode(2); });
    $('undoBtn').addEventListener('click', undo);
    $('hintBtn').addEventListener('click', useHint);
    $('zoomBtn').addEventListener('click', function () {
      if (!g) return;
      g.fit = g.fit >= 1.6 ? 1 : g.fit + 0.3;
      layout();
      toast(g.fit === 1 ? '원래 크기' : '확대 ' + Math.round(g.fit * 100) + '%');
    });

    /* 완료 */
    $('winNext').addEventListener('click', function () {
      sheetClose('sheetWin');
      var id = $('winNext').dataset.id;
      if (id && BY_ID[id]) startGame(BY_ID[id]);
      else { show('lobby'); paintLobby(); }
    });
    $('winAgain').addEventListener('click', function () {
      var p = g.p;
      sheetClose('sheetWin');
      startGame(p, { daily: g.daily });
    });
    $('winColl').addEventListener('click', function () {
      sheetClose('sheetWin');
      sheetOpen('sheetColl');
      paintCollection();
    });
    $('winList').addEventListener('click', function () {
      sheetClose('sheetWin');
      show('levels');
      paintLevels(g.p.level);
    });
    $('failRetry').addEventListener('click', function () {
      sheetClose('sheetFail');
      startGame(g.p, { daily: g.daily, duel: g.duel });
    });
    $('failQuit').addEventListener('click', function () {
      sheetClose('sheetFail');
      if (duel) duelLeave();
      show('levels');
      paintLevels(g.p.level);
    });

    /* 시트 공통 닫기 */
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (t.hasAttribute && t.hasAttribute('data-close')) {
        var sh = t.closest('.sheet');
        if (sh) sh.hidden = true;
      }
      if (t.classList && t.classList.contains('sheet')) {
        if (!t.classList.contains('sheet--win')) t.hidden = true;
      }
    });

    /* 메뉴 */
    $('menuRestart').addEventListener('click', function () {
      sheetClose('sheetMenu');
      startGame(g.p, { daily: g.daily, duel: g.duel });
    });
    $('menuRules').addEventListener('click', function () { sheetOpen('sheetRules'); });
    $('menuQuit').addEventListener('click', function () {
      sheetClose('sheetMenu');
      if (duel) duelLeave();
      show('lobby');
      paintLobby();
    });

    /* 설정 */
    function toggleBtn(id, key) {
      var el = $(id);
      el.setAttribute('aria-pressed', S.settings[key] ? 'true' : 'false');
      el.addEventListener('click', function () {
        S.settings[key] = !S.settings[key];
        el.setAttribute('aria-pressed', S.settings[key] ? 'true' : 'false');
        saveLocal();
      });
    }
    toggleBtn('setAutoX', 'autoX');
    toggleBtn('setSound', 'sound');
    toggleBtn('setVibe', 'vibe');

    /* 도감 */
    $('collGrid').addEventListener('click', function (e) {
      var b = e.target.closest('.art');
      if (!b) return;
      openArt(+b.getAttribute('data-art'));
    });

    /* 달력 */
    $('calPrev').addEventListener('click', function () { calM--; if (calM < 0) { calM = 11; calY--; } paintCal(); });
    $('calNext').addEventListener('click', function () { calM++; if (calM > 11) { calM = 0; calY++; } paintCal(); });
    $('cal').addEventListener('click', function (e) {
      var b = e.target.closest('.cal__day[data-day]');
      if (!b) return;
      var key = b.getAttribute('data-day');
      if (key > todayKey()) { toast('아직 열리지 않았어요'); return; }
      var p = dailyPuzzle(key);
      sheetClose('sheetDaily');
      startGame(p, { daily: key });
    });
    $('dailyPlay').addEventListener('click', function () {
      var key = todayKey();
      sheetClose('sheetDaily');
      startGame(dailyPuzzle(key), { daily: key });
    });

    /* 대전 */
    $('duelCreate').addEventListener('click', duelCreate);
    $('duelJoin').addEventListener('click', function () { duelJoin($('duelCode').value); });
    $('duelCode').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') duelJoin($('duelCode').value);
    });
    $('roomCopy').addEventListener('click', function () {
      if (!duel) return;
      var url = location.origin + location.pathname + '?room=' + duel.code;
      var done = function () { toast('초대 링크를 복사했어요'); };
      try {
        if (navigator.share) {
          navigator.share({ title: '토실이 네모네모 대전', text: '같이 풀자! 방 코드 ' + duel.code, url: url })
            .catch(function () { });
        } else if (navigator.clipboard) {
          navigator.clipboard.writeText(url).then(done).catch(function () { toast(url, 4000); });
        } else { toast(url, 4000); }
      } catch (err) { toast(url, 4000); }
    });
    $('roomLeave').addEventListener('click', duelLeave);
    $('roomStart').addEventListener('click', function () {
      if (!duel || !NET) return;
      NET.startRoom(duel.code, duel.p.id).then(function () { });
    });
    $('duelEndExit').addEventListener('click', duelLeave);
    $('duelEndAgain').addEventListener('click', function () {
      sheetClose('sheetDuelEnd');
      show('lobby');
      paintLobby();
    });

    window.addEventListener('resize', function () {
      if (g && !g.done) layout();
      if (!$('sheetColl').hidden) layoutColl();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) saveLocal();
    });
  }

  /* ─────────────── 시작 ─────────────── */
  loadLocal();
  bindUI();
  paintLobby();
  show('lobby');
  paintLevels('normal');

  /* 초대 링크 ?room=CODE */
  try {
    var m = /[?&]room=([A-Za-z0-9]{4})/.exec(location.search || '');
    if (m) {
      setTimeout(function () {
        paintDuelOptions();
        $('duelIntro').hidden = false;
        $('duelRoom').hidden = true;
        sheetOpen('sheetDuel');
        $('duelCode').value = m[1].toUpperCase();
        toast('초대 링크로 들어왔어요 · 참가를 눌러 주세요', 2600);
      }, 400);
    }
  } catch (e) { }

  cloudLoad();

  window.TOSIL_NONOGRAM_APP = {
    state: function () { return { S: S, g: g, duel: duel }; }
  };
})();
