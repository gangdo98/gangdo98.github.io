/* 토실이 클래식 스도쿠 — 화면과 진행
   · 홈(난이도 3 · 데일리 · 대전) → 판 → 설정/일시정지/힌트/우승
   · 모든 진행은 localStorage 에 자동 저장되고, 대전은 Firebase rooms 로 주고받는다. */
(function () {
  'use strict';

  var E = window.SUDOKU_ENGINE;
  var NET = window.SUDOKU_NET;
  var D = window.SUDOKU_DATA;
  var $ = function (id) { return document.getElementById(id); };

  var PER = (D && D.per) || 1800;
  var LV = { easy: '쉬움', medium: '보통', hard: '어려움' };
  var LVN = { easy: 1, medium: 2, hard: 3 };
  var CLUES = { easy: 38, medium: 32, hard: 27 };
  var K_SAVE = 'tosil_sudoku_save_v1';
  var K_PROG = 'tosil_sudoku_prog_v1';
  var K_SET = 'tosil_sudoku_set_v1';

  /* ───────── 저장 ───────── */
  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var v = JSON.parse(raw);
      return v && typeof v === 'object' ? v : fallback;
    } catch (e) { return fallback; }
  }
  function write(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { }
  }

  var SET = Object.assign({ timer: true, mistakes: 3, same: true, autoNotes: true, sound: true, theme: 'light' }, read(K_SET, {}));
  var PROG = Object.assign({ done: { easy: [], medium: [], hard: [] }, trophy: {}, plays: 0, wins: 0, ms: 0 }, read(K_PROG, {}));
  ['easy', 'medium', 'hard'].forEach(function (lv) { if (!Array.isArray(PROG.done[lv])) PROG.done[lv] = []; });
  if (!PROG.trophy || typeof PROG.trophy !== 'object') PROG.trophy = {};
  var SAVE = read(K_SAVE, null);

  var S = null;            // 진행 중인 판
  var hint = null;         // 대기 중인 힌트
  var duel = null;         // 대전 상태
  var timer = null;
  var toastTimer = null;
  var calCursor = null;    // 데일리 달력에서 보고 있는 달
  var lvLevel = 'medium';
  var lvCursor = 0;

  /* ───────── 작은 도구들 ───────── */
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtTime(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return h ? h + ':' + pad2(m) + ':' + pad2(sec) : pad2(m) + ':' + pad2(sec);
  }
  function dayKey(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function parseDay(k) { var p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function daysBetween(a, b) { return Math.round((b - a) / 86400000); }

  function dailyLevel(key) {
    var d = parseDay(key);
    var n = Math.floor(d.getTime() / 86400000);
    return ['easy', 'medium', 'hard'][((n % 3) + 3) % 3];
  }
  function dailyIndex(key) {
    /* 날마다 37씩 건너뛰어 1,800일(약 5년) 동안 같은 판이 다시 나오지 않는다 */
    var d = parseDay(key);
    var n = Math.floor(d.getTime() / 86400000);
    return ((n * 37) % PER + PER) % PER;
  }

  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 1700);
  }

  function vibrate(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { } }

  function setCheer(text) {
    var el = $('cheerText');
    if (el) el.textContent = text;
  }
  var CHEERS = [
    '토실이: 한 칸씩 천천히, 같이 풀어요',
    '토실이: 메모를 켜면 후보 숫자를 적을 수 있어요',
    '토실이: 같은 숫자를 길게 누르면 빠른 입력이 켜져요'
  ];

  /* ───────── 효과음 ───────── */
  var AC = null;
  function sfx(kind) {
    if (!SET.sound) return;
    try {
      if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === 'suspended') AC.resume();
      var t0 = AC.currentTime;
      var seq = kind === 'win' ? [[523, 0], [659, .1], [784, .2], [1047, .32]]
        : kind === 'bad' ? [[196, 0], [147, .09]]
          : kind === 'note' ? [[880, 0]] : [[720, 0]];
      seq.forEach(function (p) {
        var o = AC.createOscillator(), g = AC.createGain();
        o.type = kind === 'bad' ? 'triangle' : 'sine';
        o.frequency.value = p[0];
        g.gain.setValueAtTime(0.0001, t0 + p[1]);
        g.gain.exponentialRampToValueAtTime(kind === 'bad' ? 0.05 : 0.07, t0 + p[1] + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + p[1] + 0.16);
        o.connect(g); g.connect(AC.destination);
        o.start(t0 + p[1]); o.stop(t0 + p[1] + 0.18);
      });
    } catch (e) { }
  }

  /* ───────── 테마 ───────── */
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', SET.theme);
    var color = SET.theme === 'dark' ? '#0F141D' : SET.theme === 'cream' ? '#FAF3E6' : '#F1F4FA';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', color);
  }

  /* ───────── 홈 ───────── */
  function doneCount(lv) { return PROG.done[lv].length; }
  function nextIndex(lv) {
    var done = {};
    PROG.done[lv].forEach(function (i) { done[i] = 1; });
    for (var i = 0; i < PER; i += 1) if (!done[i]) return i;
    return 0;
  }

  function renderHome() {
    var totalDone = doneCount('easy') + doneCount('medium') + doneCount('hard');
    ['easy', 'medium', 'hard'].forEach(function (lv) {
      var meta = $('meta' + lv.charAt(0).toUpperCase() + lv.slice(1));
      var bar = $('bar' + lv.charAt(0).toUpperCase() + lv.slice(1));
      if (meta) meta.textContent = PER.toLocaleString('ko-KR') + '판 · 푼 판 ' + doneCount(lv).toLocaleString('ko-KR');
      if (bar) bar.style.width = Math.min(100, doneCount(lv) / PER * 100).toFixed(2) + '%';
    });

    var resumeOn = !!(SAVE && SAVE.level && !SAVE.done);
    $('resumeBtn').hidden = !resumeOn;
    if (resumeOn) {
      $('resumeTitle').textContent = '이어하기 · ' + LV[SAVE.level] + ' ' + ((SAVE.idx | 0) + 1) + '번';
      $('resumeSub').textContent = fmtTime(SAVE.ms | 0) + ' · 실수 ' + (SAVE.mistakes | 0) + '/' +
        (SET.mistakes ? SET.mistakes : '∞') + (SAVE.daily ? ' · 데일리' : '');
    }

    var trophies = Object.keys(PROG.trophy).length;
    $('trophyCount').textContent = trophies;
    var todayDone = !!PROG.trophy[dayKey(new Date())];
    $('dailySub').textContent = todayDone ? '오늘 완료! · 트로피 ' + trophies + '개' : '매일 새 퍼즐 · 토실이 트로피';

    $('homeStat').textContent = totalDone
      ? '푼 판 ' + totalDone.toLocaleString('ko-KR') + ' · 평균 ' + (PROG.wins ? fmtTime(Math.round(PROG.ms / PROG.wins)) : '—') + ' · 트로피 ' + trophies
      : '아직 푼 판이 없어요 · 첫 판을 시작해 보세요';
  }

  function saveProgress() { write(K_PROG, PROG); }
  function saveGame(now) {
    if (!S || S.done || S.duel) return;
    if (!now && S.savedAt && Date.now() - S.savedAt < 350) return;
    S.savedAt = Date.now();
    var data = {
      level: S.level, idx: S.idx,
      grid: Array.prototype.slice.call(S.grid),
      notes: Array.prototype.slice.call(S.notes),
      mistakes: S.mistakes, hints: S.hints, score: S.score, ms: Math.round(S.ms),
      daily: S.daily || null, ts: Date.now(), done: false
    };
    write(K_SAVE, data);
    SAVE = data;   /* 홈의 이어하기 카드가 바로 최신 저장을 보게 */
  }
  function clearSave() { try { localStorage.removeItem(K_SAVE); } catch (e) { } SAVE = null; }

  /* ───────── 판 시작 ───────── */
  var boardEl, padEl;
  var cellEls = [];

  function startGame(level, idx, opts) {
    opts = opts || {};
    var P = E.getPuzzle(level, idx);
    if (!P) { toast('퍼즐을 불러오지 못했어요'); return; }

    S = {
      level: level, idx: idx,
      givens: P.givens, solution: P.solution,
      grid: Uint8Array.from(P.givens),
      notes: new Uint16Array(81),
      given: new Uint8Array(81),
      sel: -1, arm: 0, notesMode: false, fast: false,
      mistakes: 0, hints: 3, score: 0, ms: 0,
      running: true, lastTick: Date.now(), done: false, failed: false,
      stack: [], redo: [],
      daily: opts.daily || null,
      duel: opts.duel || null,
      blank: 0, savedAt: 0
    };
    for (var i = 0; i < 81; i += 1) {
      S.given[i] = P.givens[i] ? 1 : 0;
      if (!P.givens[i]) S.blank += 1;
    }

    if (opts.restore) {
      var r = opts.restore;
      for (var k = 0; k < 81; k += 1) {
        if (!S.given[k] && r.grid && r.grid[k]) S.grid[k] = r.grid[k];
        if (!S.given[k] && r.notes) S.notes[k] = r.notes[k] | 0;
      }
      S.mistakes = r.mistakes | 0;
      S.hints = r.hints == null ? 3 : r.hints | 0;
      S.score = r.score | 0;
      S.ms = r.ms | 0;
    }

    $('home').hidden = true;
    $('play').hidden = false;
    $('hudLv').textContent = LV[level] + (S.daily ? ' · 데일리' : '');
    buildBoard();
    buildPad();
    render();
    startTimer();
    if (S.duel) {
      $('duelBar').hidden = false;
      syncDuel(true);
    } else {
      $('duelBar').hidden = true;
    }
    saveGame(true);
    setCheer(CHEERS[(idx + (level === 'hard' ? 1 : 0)) % CHEERS.length]);
    if (!opts.restore) {
      if (S.daily) toast('데일리 퍼즐 · ' + LV[level]);
    }
  }

  function backHome() {
    stopTimer();
    $('play').hidden = true;
    $('home').hidden = false;
    $('play').classList.remove('paused');
    S = null;
    duel = null;
    $('duelBar').hidden = true;
    renderHome();
  }

  /* ───────── 타이머 ───────── */
  function startTimer() {
    stopTimer();
    if (S) S.lastTick = Date.now();
    timer = setInterval(function () {
      if (!S || S.done || !S.running) return;
      var now = Date.now();
      S.ms += now - S.lastTick;
      S.lastTick = now;
      updateHud();
      if (Math.round(S.ms / 1000) % 5 === 0) saveGame();
    }, 250);
  }
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }

  /* ───────── 판 그리기 ───────── */
  function buildBoard() {
    boardEl = $('board');
    boardEl.innerHTML = '';
    cellEls = [];
    var frag = document.createDocumentFragment();
    for (var i = 0; i < 81; i += 1) {
      var r = Math.floor(i / 9), c = i % 9;
      var d = document.createElement('div');
      d.className = 'cell';
      if (c === 8) d.classList.add('cR');
      if (r === 8) d.classList.add('cB');
      if (c % 3 === 2 && c !== 8) d.classList.add('bR');
      if (r % 3 === 2 && r !== 8) d.classList.add('bB');
      d.dataset.i = i;
      var span = document.createElement('span');
      span.className = 'num';
      d.appendChild(span);
      var notes = document.createElement('span');
      notes.className = 'notes';
      for (var n = 1; n <= 9; n += 1) {
        var ns = document.createElement('span');
        ns.textContent = '';
        notes.appendChild(ns);
      }
      d.appendChild(notes);
      frag.appendChild(d);
      cellEls.push({ el: d, num: span, notes: notes, noteSpans: notes.children });
    }
    boardEl.appendChild(frag);
  }

  function buildPad() {
    padEl = $('pad');
    padEl.innerHTML = '';
    for (var n = 1; n <= 9; n += 1) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'key';
      b.dataset.d = n;
      b.setAttribute('aria-label', n + ' 넣기');
      var big = document.createElement('b');
      big.textContent = n;
      var small = document.createElement('small');
      small.textContent = '9';
      b.appendChild(big);
      b.appendChild(small);
      padEl.appendChild(b);
    }
  }

  function digitCount(d) {
    var n = 0;
    for (var i = 0; i < 81; i += 1) if (S.grid[i] === d) n += 1;
    return n;
  }

  function render() {
    if (!S) return;
    var sel = S.sel;
    var selDigit = sel >= 0 ? S.grid[sel] : 0;
    var focusDigit = selDigit || S.arm || 0;
    var bad = E.conflicts(S.grid);
    var selR = sel >= 0 ? Math.floor(sel / 9) : -1;
    var selC = sel >= 0 ? sel % 9 : -1;
    var selB = sel >= 0 ? Math.floor(selR / 3) * 3 + Math.floor(selC / 3) : -1;

    for (var i = 0; i < 81; i += 1) {
      var cell = cellEls[i];
      var v = S.grid[i];
      var r = Math.floor(i / 9), c = i % 9, b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
      var cls = 'cell';
      if (c === 8) cls += ' cR';
      if (r === 8) cls += ' cB';
      if (c % 3 === 2 && c !== 8) cls += ' bR';
      if (r % 3 === 2 && r !== 8) cls += ' bB';

      if (sel >= 0 && i !== sel) {
        if (r === selR || c === selC || b === selB) cls += ' peer';
      }
      if (SET.same && focusDigit && v === focusDigit && i !== sel) cls += ' same';
      if (v) {
        cls += S.given[i] ? ' is-given' : ' is-user';
        if (!S.given[i] && v !== S.solution[i]) cls += ' err';
        else if (bad[i]) cls += ' err';
      }
      if (i === sel) cls += ' sel';
      cell.el.className = cls;

      if (v) {
        cell.num.textContent = v;
        cell.notes.hidden = true;
      } else {
        cell.num.textContent = '';
        var mask = S.notes[i];
        if (mask) {
          cell.notes.hidden = false;
          for (var n = 1; n <= 9; n += 1) {
            var on = !!(mask & (1 << (n - 1)));
            var sp = cell.noteSpans[n - 1];
            sp.textContent = on ? n : '';
            sp.className = on ? 'on' : '';
          }
        } else {
          cell.notes.hidden = true;
        }
      }
    }

    /* 숫자 패드 */
    for (var d = 1; d <= 9; d += 1) {
      var key = padEl.children[d - 1];
      var left = 9 - digitCount(d);
      key.querySelector('small').textContent = left;
      key.classList.toggle('done', left <= 0);
      key.classList.toggle('armed', S.arm === d || (S.fast && S.arm === d));
      key.disabled = left <= 0;
    }

    $('notesBtn').setAttribute('aria-pressed', S.notesMode ? 'true' : 'false');
    $('fastBtn').setAttribute('aria-pressed', S.fast ? 'true' : 'false');
    $('undoBtn').disabled = !S.stack.length;
    $('redoBtn').disabled = !S.redo.length;
    $('hintBadge').textContent = S.hints;
    $('hintBadge').hidden = S.hints <= 0;
    updateHud();
  }

  function updateHud() {
    if (!S) return;
    $('hudScore').textContent = '점수 ' + S.score;
    var limit = SET.mistakes ? SET.mistakes : '∞';
    var mist = $('hudMist');
    mist.textContent = '실수 ' + S.mistakes + '/' + limit;
    mist.classList.toggle('warn', SET.mistakes && S.mistakes >= SET.mistakes - 1 && !S.done);
    $('hudTime').textContent = SET.timer ? fmtTime(S.ms) : '—';
    if (S.duel && duel) {
      var mine = 0;
      for (var i = 0; i < 81; i += 1) if (!S.given[i] && S.grid[i]) mine += 1;
      $('duelMe').textContent = mine;
      if (duel.opp != null) $('duelYou').textContent = duel.opp;
    }
  }

  /* ───────── 되돌리기 ───────── */
  function snapshot() {
    return {
      grid: Array.prototype.slice.call(S.grid),
      notes: Array.prototype.slice.call(S.notes),
      sel: S.sel, score: S.score
    };
  }
  function pushUndo() {
    S.stack.push(snapshot());
    if (S.stack.length > 300) S.stack.shift();
    S.redo.length = 0;
  }
  function undo() {
    if (!S || !S.stack.length) return;
    var st = S.stack.pop();
    S.redo.push(snapshot());
    S.grid = Uint8Array.from(st.grid);
    S.notes = Uint16Array.from(st.notes);
    S.sel = st.sel;
    S.score = st.score;
    render(); saveGame(true); sfx('note'); syncDuel();
  }
  function redo() {
    if (!S || !S.redo.length) return;
    var st = S.redo.pop();
    S.stack.push(snapshot());
    S.grid = Uint8Array.from(st.grid);
    S.notes = Uint16Array.from(st.notes);
    S.sel = st.sel;
    S.score = st.score;
    render(); saveGame(true); sfx('note'); syncDuel();
  }

  /* ───────── 입력 ───────── */
  function removePeerNotes(i, d) {
    if (!SET.autoNotes) return;
    var bit = 1 << (d - 1);
    var peers = E.PEERS[i];
    for (var k = 0; k < peers.length; k += 1) S.notes[peers[k]] &= ~bit;
  }

  function place(i, d) {
    if (!S || S.done || S.failed) return;
    if (i < 0 || S.given[i]) return;
    pushUndo();
    var wasEmpty = !S.grid[i];
    S.grid[i] = d;
    S.notes[i] = 0;
    var right = d === S.solution[i];
    if (right) {
      S.score += 10;
      removePeerNotes(i, d);
      sfx('ok');
    } else {
      S.mistakes += 1;
      S.score = Math.max(0, S.score - 25);
      sfx('bad');
      vibrate(40);
      setCheer('토실이: 괜찮아요, 지우개로 지우고 다시 골라요');
    }
    S.arm = d;
    render();
    saveGame(true);
    syncDuel();

    if (!right && SET.mistakes && S.mistakes >= SET.mistakes) {
      setTimeout(failGame, 220);
      return;
    }
    if (isSolved()) finish();
  }

  function toggleNote(i, d) {
    if (!S || S.done || S.failed || S.given[i] || S.grid[i]) return;
    pushUndo();
    S.notes[i] ^= (1 << (d - 1));
    sfx('note');
    render(); saveGame(true);
  }

  function eraseCell(i) {
    if (!S || S.done || S.failed || i < 0 || S.given[i]) return;
    if (!S.grid[i] && !S.notes[i]) return;
    pushUndo();
    S.grid[i] = 0;
    S.notes[i] = 0;
    render(); saveGame(true); syncDuel();
  }

  function isSolved() {
    for (var i = 0; i < 81; i += 1) if (S.grid[i] !== S.solution[i]) return false;
    return true;
  }

  /* ───────── 끝 ───────── */
  function finish() {
    if (!S || S.done) return;
    S.done = true;
    S.running = false;
    stopTimer();
    sfx('win');
    vibrate([20, 40, 20]);

    var lv = S.level;
    var firstTime = false;
    if (S.daily) {
      if (!PROG.trophy[S.daily]) { PROG.trophy[S.daily] = { lv: lv, idx: S.idx, ms: Math.round(S.ms) }; firstTime = true; }
    } else if (!S.duel) {
      if (PROG.done[lv].indexOf(S.idx) < 0) { PROG.done[lv].push(S.idx); firstTime = true; }
      PROG.wins += 1;
      PROG.ms += Math.round(S.ms);
    }
    if (!S.duel) PROG.plays += 1;
    saveProgress();

    if (!S.duel) { clearSave(); }

    $('winTitle').textContent = S.daily ? '데일리 라운드 성공!'
      : S.duel ? '판을 다 풀었어요!'
      : (PROG.wins + '라운드 성공!');
    $('winLead').textContent = S.duel ? '짝꿍과의 기록을 확인해요.' : '토실이가 파닥파닥 기뻐해요. 다음 판도 가요!';
    if (!S.duel && window.TosiliParty) window.TosiliParty.poseIn($('winArt'));
    $('winTime').textContent = fmtTime(S.ms);
    $('winMist').textContent = S.mistakes;
    $('winHint').textContent = 3 - S.hints;
    $('winScore').textContent = '점수 ' + S.score;
    $('winTrophy').hidden = !(S.daily && firstTime);
    $('winNext').textContent = S.daily ? '다른 판 풀기' : '다음 판';
    openSheet('sheetWin');
    renderHome();

    if (S.duel) {
      NET.playerSet(S.duel, { filled: S.blank, mistakes: S.mistakes, done: true, ms: Math.round(S.ms) });
      duel.myDone = true;
      duel.myMs = Math.round(S.ms);
      maybeDuelEnd();
    }
  }

  function failGame() {
    if (!S || S.done || S.failed) return;
    S.failed = true;
    S.running = false;
    $('play').classList.add('paused');
    openSheet('sheetFail');
  }

  /* ───────── 시트 열고 닫기 ───────── */
  var openSheets = [];
  function openSheet(id) {
    var el = $(id);
    if (!el) return;
    el.hidden = false;
    if (openSheets.indexOf(id) < 0) openSheets.push(id);
  }
  function closeSheet(id) {
    var el = $(id);
    if (el) el.hidden = true;
    openSheets = openSheets.filter(function (x) { return x !== id; });
  }
  function closeAll() { openSheets.slice().forEach(closeSheet); }

  /* ───────── 일시정지 ───────── */
  function pauseGame() {
    if (!S || S.done) return;
    if (S.running) {
      S.ms += Date.now() - S.lastTick;
      S.running = false;
    }
    $('play').classList.add('paused');
    $('pauseLead').textContent = '시간이 멈췄어요 · ' + fmtTime(S.ms) + '까지 풀었어요.';
    openSheet('sheetPause');
    saveGame(true);
  }
  function resumeGame() {
    closeSheet('sheetPause');
    $('play').classList.remove('paused');
    if (S && !S.done && !S.failed) { S.running = true; S.lastTick = Date.now(); startTimer(); }
  }

  /* ───────── 힌트 ───────── */
  function askHint() {
    if (!S || S.done || S.failed) return;
    if (S.hints <= 0) { toast('이 판의 힌트를 다 썼어요'); return; }
    var h = E.findHint(S.grid, S.solution);
    if (!h) { toast('지금은 알려 줄 빈 칸이 없어요'); return; }
    hint = h;
    setCheer('토실이: 이유를 읽어 보면 다음 칸이 보여요');
    var r = Math.floor(h.cell / 9) + 1, c = (h.cell % 9) + 1;
    $('hintWhy').innerHTML = '<span>' + h.why + '</span>';
    $('hintCell').innerHTML = '<i>' + r + '행 ' + c + '열</i> 에 <i>' + h.digit + '</i> 을(를) 넣으면 돼요.';
    $('hintApply').textContent = '여기에 ' + h.digit + ' 넣기';
    openSheet('sheetHint');
  }
  function applyHint() {
    if (!hint || !S) return;
    var i = hint.cell, d = hint.digit;
    S.hints -= 1;
    S.score = Math.max(0, S.score - 20);
    S.sel = i;
    closeSheet('sheetHint');
    pushUndo();
    S.grid[i] = d;
    S.notes[i] = 0;
    removePeerNotes(i, d);
    S.arm = d;
    render(); saveGame(true); sfx('ok'); syncDuel();
    var el = cellEls[i].el;
    el.classList.add('fixed');
    setTimeout(function () { el.classList.remove('fixed'); }, 1900);
    if (isSolved()) finish();
    hint = null;
  }

  /* ───────── 대전 ───────── */
  function syncDuel(force) {
    if (!S || !S.duel || !duel) return;
    var now = Date.now();
    if (!force && duel.lastSync && now - duel.lastSync < 1200) return;
    duel.lastSync = now;
    var mine = 0;
    for (var i = 0; i < 81; i += 1) if (!S.given[i] && S.grid[i]) mine += 1;
    NET.playerSet(S.duel, { filled: mine, mistakes: S.mistakes, done: false, ms: Math.round(S.ms) });
  }

  function roomCode4() {
    return String(1000 + Math.floor(Math.random() * 9000));
  }

  function openDuel() {
    $('duelIntro').hidden = false;
    $('duelRoom').hidden = true;
    $('duelCode').value = '';
    openSheet('sheetDuel');
  }

  function createRoom() {
    var lv = $('duelLv').value;
    var idx = nextIndex(lv);
    var code = roomCode4();
    NET.createRoom(code, { lv: lv, idx: idx }).then(function () {
      duel = { code: code, host: true, lv: lv, idx: idx, started: false, round: 0, opp: null, lastSync: 0 };
      $('roomCode').textContent = code;
      $('duelIntro').hidden = true;
      $('duelRoom').hidden = false;
      $('roomState').textContent = '짝꿍을 기다리는 중…';
      $('roomYou').textContent = '기다리는 중';
      $('roomStart').disabled = true;
      watchRoom();
    }).catch(function () {
      toast('대전 방을 열 수 없어요 · 인터넷을 확인해 주세요');
    });
  }

  function joinDuel(rawCode) {
    var code = String(rawCode || '').trim().replace(/[^0-9]/g, '').slice(0, 4);
    if (code.length !== 4) { toast('방 코드 4자리를 넣어 주세요'); return; }
    NET.getRoom(code).then(function (room) {
      if (!room || !room.meta) { toast('그런 방이 없어요 · 코드를 확인해 주세요'); return; }
      var players = room.players || {};
      var ids = Object.keys(players);
      var isHost = room.meta.host === NET.uid();
      var seat = isHost ? 0 : (ids.length >= 2 && !players[NET.uid()] ? -1 : 1);
      if (seat < 0) { toast('이 방은 이미 두 명이에요'); return; }
      NET.joinRoom(code, seat).then(function () {
        duel = {
          code: code, host: isHost, lv: room.meta.lv, idx: room.meta.idx | 0,
          started: false, round: room.meta.round | 0, opp: null, lastSync: 0
        };
        $('roomCode').textContent = code;
        $('duelIntro').hidden = true;
        $('duelRoom').hidden = false;
        watchRoom();
        if (room.meta.status === 'play') startDuelGame(room.meta.lv, room.meta.idx | 0, room.meta.round | 0);
      });
    }).catch(function () { toast('방에 들어가지 못했어요'); });
  }

  function watchRoom() {
    if (!duel) return;
    NET.onRoom(duel.code, function (snap) {
      if (!snap || !duel) return;
      var meta = snap.meta || {};
      var players = snap.players || {};
      var ids = Object.keys(players);
      var myId = NET.uid();
      var other = ids.filter(function (id) { return id !== myId; })[0];
      var opp = other ? players[other] : null;
      duel.opp = opp && opp.filled != null ? opp.filled : null;
      duel.oppDone = !!(opp && opp.done);
      duel.oppMs = opp && opp.ms ? opp.ms : 0;

      if ($('duelRoom') && !$('sheetDuel').hidden) {
        $('roomYou').textContent = opp ? (duel.oppDone ? '다 풀었어요' : '들어옴') : '기다리는 중';
        $('roomState').textContent = opp
          ? (duel.host ? '둘 다 준비됐어요 · 시작을 눌러 주세요' : '짝꿍이 시작하기를 기다리는 중…')
          : '짝꿍을 기다리는 중…';
        $('roomStart').disabled = !(duel.host && !!opp);
        if (!duel.host) $('roomStart').hidden = true;
      }

      if (meta.status === 'play' && meta.round !== duel.round) {
        startDuelGame(meta.lv, meta.idx | 0, meta.round | 0);
      }
      if (S && S.duel) {
        updateHud();
        if (duel.oppDone && !duel.myDone) toast('짝꿍이 먼저 다 풀었어요 · 끝까지 풀어 보세요');
        maybeDuelEnd();
      }
    });
  }

  function startDuelGame(lv, idx, round) {
    duel.round = round;
    duel.started = true;
    duel.myDone = false;
    duel.oppDone = false;
    duel.ended = false;
    duel.opp = null;
    duel.oppMs = 0;
    closeSheet('sheetDuel');
    closeAll();
    startGame(lv, idx, { duel: duel.code });
    toast('대전 시작! 같은 판을 풀어요');
  }

  function maybeDuelEnd() {
    if (!duel || !duel.myDone || !duel.oppDone) return;
    if (duel.ended) return;
    duel.ended = true;
    var my = duel.myMs || 0, op = duel.oppMs || 0;
    var win = my <= op;
    $('duelEndTitle').textContent = win ? '내가 먼저 풀었어요!' : '짝꿍이 먼저 풀었어요';
    $('duelEndStat').innerHTML = '나 <b>' + fmtTime(my) + '</b><br>짝꿍 <b>' + fmtTime(op) + '</b>';
    setTimeout(function () { openSheet('sheetDuelEnd'); }, 500);
  }

  function duelAgain() {
    closeSheet('sheetDuelEnd');
    if (!duel) { openDuel(); return; }
    if (duel.host) {
      var lv = S ? S.level : duel.lv;
      var idx = nextIndex(lv);
      NET.startRoom(duel.code, (duel.round + 1) | 0);
      duel.round += 1;
      startDuelGame(lv, idx, duel.round);
      if (S) S.level = lv;
    } else {
      toast('짝꿍이 다시 시작하기를 기다려요');
    }
  }

  /* ───────── 데일리 달력 ───────── */
  function openDaily() {
    calCursor = new Date();
    calCursor.setDate(1);
    renderCalendar();
    openSheet('sheetDaily');
  }

  function renderCalendar() {
    var today = new Date();
    var cur = new Date(calCursor);
    $('calMon').textContent = cur.getFullYear() + '년 ' + (cur.getMonth() + 1) + '월';
    var first = new Date(cur.getFullYear(), cur.getMonth(), 1);
    var days = new Date(cur.getFullYear(), cur.getMonth() + 1, 0).getDate();
    var lead = first.getDay();
    var grid = $('calGrid');
    grid.innerHTML = '';
    for (var b = 0; b < lead; b += 1) {
      var blank = document.createElement('span');
      blank.className = 'cal__day blank';
      grid.appendChild(blank);
    }
    var todayKey = dayKey(today);
    for (var d = 1; d <= days; d += 1) {
      var date = new Date(cur.getFullYear(), cur.getMonth(), d);
      var key = dayKey(date);
      var el = document.createElement('button');
      el.type = 'button';
      el.className = 'cal__day';
      el.dataset.day = key;
      if (key > todayKey) el.classList.add('future');
      if (key === todayKey) el.classList.add('today');
      var tr = PROG.trophy[key];
      if (tr) {
        el.classList.add('done');
        var img = document.createElement('img');
        img.src = 'img/tosili-cell.webp';
        img.alt = '토실이 트로피';
        el.appendChild(img);
        var lab = document.createElement('span');
        lab.textContent = d;
        el.appendChild(lab);
      } else {
        el.textContent = d;
      }
      el.setAttribute('aria-label', (cur.getMonth() + 1) + '월 ' + d + '일' + (tr ? ' · 트로피 받음' : ''));
      grid.appendChild(el);
    }
    var thisMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    $('calNext').disabled = cur >= thisMonth;
    var oldest = new Date(today.getFullYear() - 2, today.getMonth(), 1);
    $('calPrev').disabled = cur <= oldest;
    var todayLv = dailyLevel(todayKey);
    $('dailyToday').textContent = PROG.trophy[todayKey]
      ? '오늘의 퍼즐 다시 풀기 · ' + LV[todayLv]
      : '오늘의 퍼즐 풀기 · ' + LV[todayLv];
  }

  function startDaily(key) {
    var todayKey = dayKey(new Date());
    if (key > todayKey) { toast('아직 열리지 않은 날이에요'); return; }
    closeAll();
    startGame(dailyLevel(key), dailyIndex(key), { daily: key });
    if (key !== todayKey) toast(key.replace(/-/g, '.') + ' 퍼즐');
  }

  /* ───────── 번호 고르기 ───────── */
  function openLevels(lv, page) {
    lvLevel = lv;
    lvCursor = page || 0;
    renderLevels();
    openSheet('sheetLevels');
  }
  function renderLevels() {
    var perPage = 60;
    var pages = Math.ceil(PER / perPage);
    lvCursor = Math.max(0, Math.min(pages - 1, lvCursor));
    $('lvTitle').textContent = LV[lvLevel] + ' · 판 고르기';
    $('lvPage').textContent = (lvCursor + 1) + ' / ' + pages;
    var start = lvCursor * perPage;
    $('lvRange').textContent = (start + 1) + ' – ' + Math.min(PER, start + perPage);
    var done = {};
    PROG.done[lvLevel].forEach(function (i) { done[i] = 1; });
    var grid = $('lvGrid');
    grid.innerHTML = '';
    for (var i = 0; i < perPage; i += 1) {
      var idx = start + i;
      if (idx >= PER) break;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'numcell' + (done[idx] ? ' done' : '') + (SAVE && SAVE.level === lvLevel && SAVE.idx === idx ? ' cur' : '');
      b.textContent = idx + 1;
      b.dataset.idx = idx;
      grid.appendChild(b);
    }
  }

  /* ───────── 이벤트 묶기 ───────── */
  function on(id, fn) {
    var el = $(id);
    if (el) el.addEventListener('click', fn);
  }

  function bind() {
    /* 홈 */
    $('resumeBtn').addEventListener('click', function () {
      if (!SAVE) return;
      startGame(SAVE.level, SAVE.idx, { restore: SAVE, daily: SAVE.daily || null });
    });
    Array.prototype.forEach.call(document.querySelectorAll('.lvcard'), function (card) {
      card.addEventListener('click', function () {
        if (card.dataset.long === '1') { card.dataset.long = ''; return; }
        var lv = card.dataset.lv;
        var idx = nextIndex(lv);
        if (PROG.done[lv].length >= PER) { openLevels(lv, 0); return; }
        startGame(lv, idx);
      });
      var longTimer = null;
      card.addEventListener('pointerdown', function () {
        clearTimeout(longTimer);
        longTimer = setTimeout(function () {
          card.dataset.long = '1';
          openLevels(card.dataset.lv, 0);
        }, 520);
      });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
        card.addEventListener(ev, function () { clearTimeout(longTimer); });
      });
    });
    on('dailyBtn', openDaily);
    on('duelBtn', openDuel);
    on('rulesBtn', function () { openSheet('sheetRules'); });
    on('homeSettings', function () { syncSettingsUi(); openSheet('sheetSettings'); });
    on('playSettings', function () { syncSettingsUi(); openSheet('sheetSettings'); });

    /* 판 */
    on('backBtn', function () { if (S && !S.done) pauseGame(); else backHome(); });
    on('pauseBtn', function () { pauseGame(); });
    on('undoBtn', undo);
    on('redoBtn', redo);
    on('eraseBtn', function () {
      if (!S) return;
      if (S.sel < 0) { toast('지울 칸을 먼저 눌러 주세요'); return; }
      eraseCell(S.sel);
    });
    on('notesBtn', function () {
      if (!S) return;
      S.notesMode = !S.notesMode;
      render();
      toast(S.notesMode ? '메모 켜짐 · 숫자를 누르면 후보로 적혀요' : '메모 꺼짐');
    });
    on('fastBtn', function () {
      if (!S) return;
      S.fast = !S.fast;
      if (!S.fast) S.arm = 0;
      render();
      toast(S.fast ? '빠른 입력 · 숫자를 고르고 칸만 누르세요' : '빠른 입력 꺼짐');
    });
    on('hintBtn', askHint);
    on('hintApply', applyHint);

    boardEl = $('board');
    boardEl.addEventListener('click', function (ev) {
      var el = ev.target.closest ? ev.target.closest('.cell') : null;
      if (!el || !S || S.done || S.failed) return;
      var i = Number(el.dataset.i);
      if (S.fast && S.arm) {
        S.sel = i;
        if (!S.grid[i]) place(i, S.arm);
        else render();
        return;
      }
      S.sel = (S.sel === i) ? -1 : i;
      if (S.sel >= 0 && S.grid[S.sel]) S.arm = S.grid[S.sel];
      render();
    });

    /* 숫자 패드 */
    padEl = $('pad');
    var pressTimer = null, longPressed = false;
    function padDown(ev) {
      var key = ev.target.closest ? ev.target.closest('.key') : null;
      if (!key || !S || S.done || S.failed) return;
      longPressed = false;
      var d = Number(key.dataset.d);
      clearTimeout(pressTimer);
      pressTimer = setTimeout(function () {
        longPressed = true;
        S.fast = true;
        S.arm = d;
        render();
        vibrate(15);
        toast('빠른 입력 · ' + d + '을(를) 칸마다 누르세요');
      }, 450);
    }
    function padUp(ev) {
      clearTimeout(pressTimer);
      var key = ev.target.closest ? ev.target.closest('.key') : null;
      if (!key || !S || S.done || S.failed) return;
      if (longPressed) { longPressed = false; return; }
      var d = Number(key.dataset.d);
      if (S.fast) {
        S.arm = (S.arm === d) ? 0 : d;
        render();
        return;
      }
      if (S.sel < 0) {
        S.arm = (S.arm === d) ? 0 : d;
        render();
        return;
      }
      if (S.notesMode) { toggleNote(S.sel, d); S.arm = d; render(); return; }
      if (S.grid[S.sel] === d) { eraseCell(S.sel); return; }
      place(S.sel, d);
    }
    padEl.addEventListener('pointerdown', padDown);
    padEl.addEventListener('pointerup', padUp);
    padEl.addEventListener('pointercancel', function () { clearTimeout(pressTimer); });
    padEl.addEventListener('pointerleave', function () { clearTimeout(pressTimer); });

    /* 설정 */
    function toggleSwitch(id, key) {
      var el = $(id);
      el.addEventListener('click', function () {
        SET[key] = !SET[key];
        el.setAttribute('aria-checked', SET[key] ? 'true' : 'false');
        write(K_SET, SET);
        if (S) render();
        if (key === 'timer' && S) updateHud();
      });
    }
    toggleSwitch('setTimer', 'timer');
    toggleSwitch('setSame', 'same');
    toggleSwitch('setAutoNotes', 'autoNotes');
    toggleSwitch('setSound', 'sound');
    $('setMistakes').addEventListener('click', function (ev) {
      var b = ev.target.closest('button');
      if (!b) return;
      SET.mistakes = Number(b.dataset.v);
      syncSettingsUi(); write(K_SET, SET);
      if (!$('home').hidden) renderHome();
    });
    $('setTheme').addEventListener('click', function (ev) {
      var b = ev.target.closest('button');
      if (!b) return;
      SET.theme = b.dataset.v;
      applyTheme(); syncSettingsUi(); write(K_SET, SET);
      if (!$('home').hidden) renderHome();
    });

    /* 시트 공통 닫기 */
    Array.prototype.forEach.call(document.querySelectorAll('.sheet'), function (sheet) {
      sheet.addEventListener('click', function (ev) {
        if (ev.target === sheet) closeSheet(sheet.id);
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-close]'), function (b) {
      b.addEventListener('click', function () { closeSheet(b.closest('.sheet').id); });
    });

    /* 일시정지 */
    on('pauseResume', resumeGame);
    on('pauseRestart', function () {
      closeSheet('sheetPause');
      $('play').classList.remove('paused');
      if (S) { var keep = S; startGame(keep.level, keep.idx, { daily: keep.daily, duel: keep.duel }); }
    });
    on('pauseQuit', function () {
      closeSheet('sheetPause');
      $('play').classList.remove('paused');
      if (S) saveGame(true);
      backHome();
    });

    /* 우승/실패 */
    on('winNext', function () {
      closeSheet('sheetWin');
      if (!S) { backHome(); return; }
      if (S.daily) { openDaily(); return; }
      var lv = S.level;
      startGame(lv, nextIndex(lv));
    });
    on('winHome', function () { closeSheet('sheetWin'); backHome(); });
    on('failRetry', function () {
      closeSheet('sheetFail');
      $('play').classList.remove('paused');
      if (S) startGame(S.level, S.idx, { daily: S.daily });
    });
    on('failUnlimited', function () {
      closeSheet('sheetFail');
      $('play').classList.remove('paused');
      SET.mistakes = 0; write(K_SET, SET); syncSettingsUi();
      if (S) { S.failed = false; S.running = true; S.lastTick = Date.now(); startTimer(); render(); }
    });
    on('failHome', function () { closeSheet('sheetFail'); $('play').classList.remove('paused'); backHome(); });

    /* 데일리 */
    on('calPrev', function () { calCursor.setMonth(calCursor.getMonth() - 1); renderCalendar(); });
    on('calNext', function () { calCursor.setMonth(calCursor.getMonth() + 1); renderCalendar(); });
    on('dailyToday', function () { startDaily(dayKey(new Date())); });
    $('calGrid').addEventListener('click', function (ev) {
      var b = ev.target.closest('.cal__day');
      if (!b || !b.dataset.day || b.classList.contains('future')) return;
      startDaily(b.dataset.day);
    });

    /* 번호 고르기 */
    on('lvPrev', function () { lvCursor -= 1; renderLevels(); });
    on('lvNext', function () { lvCursor += 1; renderLevels(); });
    $('lvGrid').addEventListener('click', function (ev) {
      var b = ev.target.closest('.numcell');
      if (!b) return;
      closeSheet('sheetLevels');
      startGame(lvLevel, Number(b.dataset.idx));
    });

    /* 대전 */
    on('duelCreate', createRoom);
    on('duelJoin', function () { joinDuel($('duelCode').value); });
    on('roomStart', function () {
      if (!duel) return;
      NET.startRoom(duel.code, (duel.round + 1) | 0);
      startDuelGame(duel.lv, duel.idx, duel.round + 1);
    });
    on('roomCopy', function () {
      if (!duel) return;
      var url = location.origin + location.pathname + '?room=' + duel.code;
      var done = function () { toast('초대 링크를 복사했어요'); };
      if (navigator.share) {
        navigator.share({ title: '토실이 클래식 스도쿠 대전', text: '같은 판을 둘이서!', url: url }).catch(function () { });
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(done).catch(function () { toast(url); });
      } else { toast(url); }
    });
    on('roomLeave', function () {
      if (duel) NET.leaveRoom(duel.code);
      duel = null;
      closeSheet('sheetDuel');
      if (S && S.duel) backHome();
    });
    on('duelEndExit', function () { closeSheet('sheetDuelEnd'); if (duel) NET.leaveRoom(duel.code); backHome(); });
    on('duelEndAgain', duelAgain);

    /* 앱이 가려지면 자동 일시정지 */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && S && S.running && !S.done) pauseGame();
      else if (!document.hidden) { /* 사용자가 직접 재개 */ }
    });
    window.addEventListener('pagehide', function () { if (S) saveGame(true); });
  }

  function syncSettingsUi() {
    $('setTimer').setAttribute('aria-checked', SET.timer ? 'true' : 'false');
    $('setSame').setAttribute('aria-checked', SET.same ? 'true' : 'false');
    $('setAutoNotes').setAttribute('aria-checked', SET.autoNotes ? 'true' : 'false');
    $('setSound').setAttribute('aria-checked', SET.sound ? 'true' : 'false');
    Array.prototype.forEach.call($('setMistakes').children, function (b) {
      b.setAttribute('aria-pressed', Number(b.dataset.v) === Number(SET.mistakes) ? 'true' : 'false');
    });
    Array.prototype.forEach.call($('setTheme').children, function (b) {
      b.setAttribute('aria-pressed', b.dataset.v === SET.theme ? 'true' : 'false');
    });
  }

  /* ───────── 시작 ───────── */
  function boot() {
    applyTheme();
    bind();
    syncSettingsUi();
    renderHome();

    var q = /[?&]room=(\d{4})/.exec(location.search || '');
    if (q) {
      openSheet('sheetDuel');
      setTimeout(function () { joinDuel(q[1]); }, 300);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
