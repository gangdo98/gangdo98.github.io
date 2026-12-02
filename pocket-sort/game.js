/* 토실이 포켓 정렬 — 게임 본체
   흐름: 코인 든 포켓 누르기(TAKE) → 옮길 포켓 누르기(MOVE) → 같은 색 10개면 자동 병합 → 목표 게이지
   DEAL 로 빈 포켓마다 새 코인 한 개. 막히면 되돌리기·섞기·처음부터. */
(function () {
  'use strict';

  var LV = window.POCKET_LEVELS;
  var NET = window.POCKET_NET;
  var COLS = LV.COLS, CELLS = LV.CELLS, CAP = LV.CAP, MERGE = LV.MERGE;
  var $ = function (s) { return document.querySelector(s); };

  var SAVE_KEY = 'tosil.pocketsort.v1';
  var GEM_SLOT = 30;      /* 슬롯 하나 여는 값 */
  var GEM_SHUFFLE = 10;   /* 무료 섞기를 다 쓴 뒤 */

  /* ── 저장 ─────────────────────────────────────────── */
  function blankSave() {
    return { v: 1, jelly: 0, lv: 1, done: {}, best: {}, daily: {}, sfx: true, bgm: false };
  }
  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return blankSave();
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return blankSave();
      var s = blankSave();
      s.jelly = Math.max(0, o.jelly | 0);
      s.lv = Math.max(1, o.lv | 0);
      s.done = o.done && typeof o.done === 'object' ? o.done : {};
      s.best = o.best && typeof o.best === 'object' ? o.best : {};
      s.daily = o.daily && typeof o.daily === 'object' ? o.daily : {};
      s.sfx = o.sfx !== false;
      s.bgm = o.bgm === true;
      return s;
    } catch (e) { return blankSave(); }
  }
  var save = loadSave();
  var cloudPushTimer = null;

  function saveLocal() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { }
  }
  function pushCloud() {
    if (cloudPushTimer) clearTimeout(cloudPushTimer);
    cloudPushTimer = setTimeout(function () {
      try { NET.saveWrite(save); } catch (e) { }
    }, 1200);
  }
  function pullCloud() {
    if (!NET) return;
    NET.saveRead().then(function (cloud) {
      if (!cloud) return;
      var changed = false;
      if ((cloud.lv | 0) > save.lv) { save.lv = cloud.lv | 0; changed = true; }
      Object.keys(cloud.done || {}).forEach(function (k) {
        if ((cloud.done[k] | 0) > (save.done[k] | 0)) { save.done[k] = cloud.done[k] | 0; changed = true; }
      });
      Object.keys(cloud.daily || {}).forEach(function (k) {
        if (!save.daily[k]) { save.daily[k] = cloud.daily[k]; changed = true; }
      });
      Object.keys(cloud.best || {}).forEach(function (k) {
        if (!save.best[k] || cloud.best[k] < save.best[k]) { save.best[k] = cloud.best[k]; changed = true; }
      });
      if ((cloud.jelly | 0) > save.jelly) { save.jelly = cloud.jelly | 0; changed = true; }
      if (changed) { saveLocal(); paintLobby(); }
    }).catch(function () { });
  }

  /* ── 효과음 · 배경음악 ─────────────────────────────── */
  var AC = null, bgmTimer = null, bgmStep = 0;
  function ac() {
    if (!AC) {
      try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; }
    }
    if (AC && AC.state === 'suspended') { try { AC.resume(); } catch (e) { } }
    return AC;
  }
  function tone(freq, dur, type, vol, delay) {
    var a = ac(); if (!a) return;
    var t0 = a.currentTime + (delay || 0);
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol == null ? 0.08 : vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function sfx(kind) {
    if (!save.sfx) return;
    try {
      if (kind === 'take') { tone(660, 0.09, 'sine', 0.07); }
      else if (kind === 'place') { tone(430, 0.11, 'sine', 0.07); }
      else if (kind === 'bad') { tone(180, 0.14, 'triangle', 0.06); }
      else if (kind === 'deal') { tone(330, 0.1, 'triangle', 0.06); tone(440, 0.1, 'triangle', 0.05, 0.07); }
      else if (kind === 'merge') { tone(660, 0.12, 'sine', 0.07); tone(830, 0.12, 'sine', 0.06, 0.08); tone(990, 0.16, 'sine', 0.05, 0.16); }
      else if (kind === 'win') { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.24, 'sine', 0.075, i * 0.13); }); }
    } catch (e) { }
  }
  function startBgm() {
    stopBgm();
    if (!save.bgm) return;
    var notes = [523, 587, 659, 784, 880, 784, 659, 587];
    bgmStep = 0;
    bgmTimer = setInterval(function () {
      if (!save.bgm) { stopBgm(); return; }
      var a = ac(); if (!a) return;
      if (a.state === 'suspended') return;
      var f = notes[bgmStep % notes.length];
      tone(f, 1.1, 'sine', 0.028);
      if (bgmStep % 4 === 0) tone(f / 2, 1.6, 'sine', 0.022);
      bgmStep += 1;
    }, 700);
  }
  function stopBgm() { if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; } }

  /* ── 화면 상태 ─────────────────────────────────────── */
  var G = {
    mode: 'level', lv: 1, spec: null, cells: [], stacks: [], supply: [], si: 0,
    collected: 0, target: 0, sel: null, hist: [], anim: {}, done: {},
    merges: 0, deals: 0, shuffles: 0, undos: 0, slotUses: 0,
    freeShuffle: 2, startedAt: 0, ended: false, stuckShown: false, lastMerge: null,
    room: null, duel: null, duelPublished: 0
  };

  function total() { return G.title || ''; }

  /* ── 판 시작 ───────────────────────────────────────── */
  function startSpec(spec, mode, opts) {
    G.mode = mode || 'level';
    G.spec = spec;
    G.lv = spec.n;
    G.cells = spec.cells.slice();
    G.stacks = spec.stacks.map(function (st) { return st.map(function (c) { return cloneCoin(c); }); });
    G.supply = spec.supply.map(cloneCoin);
    G.si = 0;
    G.collected = 0;
    G.target = spec.target;
    G.merges = 0; G.deals = 0; G.shuffles = 0; G.undos = 0; G.slotUses = 0;
    G.hist = []; G.sel = null; G.anim = {}; G.done = {};
    G.ended = false; G.stuckShown = false; G.lastMerge = null;
    G.freeShuffle = 2;
    G.startedAt = Date.now();
    G.title = mode === 'daily' ? '데일리' : mode === 'duel' ? '대전' : '';
    G.duelPublished = 0;

    $('#lobby').hidden = true;
    $('#game').hidden = false;
    $('#topTitle').textContent = mode === 'daily' ? '데일리 챌린지' : mode === 'duel' ? '2인 대전' : '포켓 정렬';
    $('#versus').hidden = mode !== 'duel';
    hideSheets();
    pickClearPose();
    revealTops();
    render();
    setTimeout(fitBoard, 120);   /* 글꼴·이미지가 늦게 앉아도 판 크기를 한 번 더 맞춘다 */
    startBgm();
  }
  function cloneCoin(c) {
    return { c: c.c, v: c.v, h: !!c.h, f: !!c.f, l: c.l || null };
  }

  function startLevel(n) {
    var spec = LV.level(n);
    startSpec(spec, 'level');
  }
  function startDaily(dateStr) {
    var spec = LV.daily(dateStr);
    startSpec(spec, 'daily');
    G.dailyKey = dateStr;
  }

  /* ── 그리기 ────────────────────────────────────────── */
  var board = null;
  function render() {
    renderHud();
    renderBoard();
    fitBoard();
  }

  /* ── 한 화면 맞춤 ────────────────────────────────────
     .app 이 100dvh 고정 flex 기둥이라 판(boardWrap)이 남는 높이를 모두 가져간다.
     칸 크기가 정해지면 코인·동전 옆면 두께를 그 칸에 맞춰 다시 계산해
     빈 공간 없이 꽉 차고, 화면이 작으면 코인도 같이 작아진다. */
  function fitBoard() {
    var bd = board || (board = $('#board'));
    if (!bd || !bd.clientWidth || !bd.clientHeight) return;
    var gap = bd.clientWidth < 330 ? 4 : 5;
    var cw = (bd.clientWidth - gap * 4) / 5;
    var ch = (bd.clientHeight - gap * 2) / 3;
    /* 칸 안쪽 폭(테두리·여백 제외)을 넘지 않게 — 넘치면 overflow:hidden 에 잘린다 */
    var coin = Math.min((cw - 5) * 0.99, ch * 0.46);
    coin = Math.max(24, Math.min(coin, 100));
    var faceH = coin * 0.80;                 /* 동전 앞면(비스듬히 본 타원)의 높이 — 원작과 비슷한 비례로 */
    /* 동전 원판 두께 — 한 장이 보이는 높이(step)는 얇게, 원판 높이는 그 두 배 */
    var step = Math.max(4, Math.round(coin * 0.12));
    /* 10장까지 쌓인 더미(+얼굴 아래 두께·그림자)가 칸 안에 들어오도록 필요하면 층을 줄인다 */
    var room = ch - 12;
    if (faceH + step * 9 > room) step = Math.max(3, Math.floor((room - faceH) / 9));
    bd.style.setProperty('--gap', gap + 'px');
    bd.style.setProperty('--coin', coin.toFixed(1) + 'px');
    bd.style.setProperty('--coin-h', faceH.toFixed(1) + 'px');
    bd.style.setProperty('--coin-drop', Math.max(3, coin * 0.07).toFixed(1) + 'px');
    bd.style.setProperty('--band-step', step + 'px');
    /* 한 층(얇은 타원 원판)의 높이 — 보이는 띠보다 조금 높아야 윗호가 완만해져 납작한 동전으로 보인다 */
    bd.style.setProperty('--band-h', Math.round(step * 2.15 + 2) + 'px');
    bd.style.setProperty('--cell-fs', Math.round(cw * 0.34) + 'px');
  }
  var fitTimer = null;
  function scheduleFit() {
    if (fitTimer) clearTimeout(fitTimer);
    fitTimer = setTimeout(fitBoard, 50);
  }
  function renderHud() {
    $('#hudLv').textContent = G.mode === 'daily' ? '데일리' : G.mode === 'duel' ? '대전' : ('Lv.' + G.lv);
    var pct = G.target ? Math.min(100, Math.round(G.collected / G.target * 100)) : 0;
    $('#goalFill').style.width = pct + '%';
    $('#goalPct').textContent = pct + '%';
    $('#shuffleNum').textContent = G.freeShuffle > 0 ? G.freeShuffle : '별';
    var anyGem = G.cells.indexOf('gem') >= 0;
    $('#slotBtn').disabled = !anyGem;
    var empty = 0, left = G.supply.length - G.si;
    for (var i = 0; i < CELLS; i += 1) if (isPocket(i) && !G.stacks[i].length) empty += 1;
    $('#dealBtn').disabled = left <= 0 || empty === 0;
    $('#dealLabel').textContent = left <= 0 ? 'DEAL' : 'DEAL';
    $('#jellyNum').textContent = save.jelly;
    if (G.duel && G.duel.me) {
      $('#vsMe').textContent = pct + '%';
      $('#vsMeBar').style.width = pct + '%';
    }
  }
  function isPocket(i) {
    var t = G.cells[i];
    return t === 'open' || t === 'free' || t === 'timer';
  }
  function colorOf(ci) { return LV.COLORS[G.spec.colors[ci]] || LV.COLORS[0]; }

  function renderBoard() {
    if (!board) board = $('#board');
    if (!board) return;
    var html = '';
    for (var i = 0; i < CELLS; i += 1) html += cellHtml(i);
    board.innerHTML = html;
    if (Object.keys(G.anim).length) {
      var anim = G.anim; G.anim = {};
      setTimeout(function () {
        Object.keys(anim).forEach(function (k) {
          var el = board.querySelector('[data-i="' + k + '"]');
          if (el) el.classList.remove('is-merged', 'is-justfilled');
        });
      }, 620);
    }
  }

  function cellHtml(i) {
    var t = G.cells[i];
    var r = Math.floor(i / COLS) + 1, c = i % COLS + 1;
    var pos = 'R' + r + 'C' + c;
    if (t === 'goal') return goalHtml(i);
    if (t === 'lock') {
      return '<div class="cell cell--lock" data-i="' + i + '" role="gridcell" aria-label="' + pos + ' 잠긴 포켓">' +
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="10.5" width="14" height="9" rx="2.2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>' +
        '<span class="cell__lab">잠김</span></div>';
    }
    if (t === 'gem') {
      var afford = save.jelly >= GEM_SLOT;
      return '<button class="cell cell--gem" data-i="' + i + '" type="button" role="gridcell" aria-label="' + pos + ' 잠긴 포켓, 별젤리 ' + GEM_SLOT + '개로 열기">' +
        '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .8-4.4 4.1 1.1 6-5.3-3-5.3 3 1.1-6L3.4 9.5l6-.8z" fill="' + (afford ? '#F7C25A' : '#E2D6C4') + '" stroke="' + (afford ? '#C4831A' : '#B7AB99') + '" stroke-width="1.5" stroke-linejoin="round"/></svg>' +
        '<span class="cell__lab">' + GEM_SLOT + ' 열기</span></button>';
    }
    var st = G.stacks[i] || [];
    var liftN = (G.sel && G.sel.cell === i) ? G.sel.n : 0;
    var cls = 'cell';
    if (!st.length) cls += ' cell--empty';
    if (!st.length && G.done[i]) cls += ' is-done-slot';
    if (t === 'free') cls += ' cell--free';
    if (t === 'timer') cls += ' cell--timer';
    if (G.sel && G.sel.cell === i) cls += ' is-source';
    if (G.sel && G.sel.cell !== i && canPlace(i)) cls += ' is-drop';
    if (G.anim[i] === 'merged') cls += ' is-merged';
    if (G.anim[i] === 'fill') cls += ' is-justfilled';

    var inner = '';
    if (t === 'free') inner += '<span class="badge">FREE</span>';
    if (t === 'timer') inner += '<span class="badge badge--timer">60</span>';

    if (!st.length) {
      inner += '<span class="pile pile--empty"></span>';
      if (G.done[i]) inner += doneTickHtml();
    } else {
      /* 원작처럼: 맨 앞(바닥) 코인이 얼굴을 보이고, 그 위로 코인 옆면이 층층이 쌓인다.
         DOM 순서 [얼굴 코인, 옆면…] + column-reverse = 얼굴이 바닥, 옆면이 위로. */
      var top = st[st.length - 1];
      inner += '<span class="pile">';
      inner += coinHtml(top, liftN > 0);
      /* k=0 이 top 바로 뒤, k 가 커질수록 오래된 코인이 맨 뒤 — 그래서 가장 최근 코인부터 거꾸로 넘긴다.
         들고 있는 묶음(k < liftN - 1)은 함께 들려 보이게 표시한다. */
      for (var k = 0; k < st.length - 1; k += 1) inner += bandHtml(st[st.length - 2 - k], k, k < liftN - 1, k === st.length - 2);
      inner += '</span>';
      if (st.length > 1) inner += countBadge(st.length, top);
      if (liftN > 1) inner += '<span class="liftn" aria-hidden="true">×' + liftN + '</span>';
    }
    var alabel = pos + ', ' + (st.length ? ('코인 ' + st.length + '개') : '빈 포켓') +
      (liftN > 1 ? ' · ' + liftN + '개 들기' : '') +
      (t === 'free' ? ' (FREE)' : t === 'timer' ? ' (60초)' : '');
    return '<button class="' + cls + '" data-i="' + i + '" type="button" role="gridcell" aria-label="' + alabel + '">' + inner + '</button>';
  }

  /* 동전 원판 한 층 — 얼굴 코인 뒤로 쌓인 코인의 옆면이다.
     모든 층이 같은 폭의 띄 모양이라 옆선이 곧게 서고(원기둥), 맨 위 층만 둥근 돔으로 덮인다. */
  function bandHtml(c, k, lift, isTop) {
    var col = colorOf(c.c);
    var z = '--i:' + k + ';z-index:' + (40 - k) + ';';
    var lc = lift ? ' is-lift' : '';
    var tc = isTop ? ' band--top' : '';
    if (c.f) return '<i class="band band--ice' + lc + tc + '" style="' + z + '"></i>';
    if (c.h) return '<i class="band band--hidden' + lc + tc + '" style="' + z + '"></i>';
    return '<i class="band' + lc + tc + '" style="' + z + '--face:' + col.face + ';--rim:' + col.rim + '"></i>';
  }

  /* 코인 얼굴 — 원작 스타일: 단색 바탕 + 진한 테두리 + 가운데 큼직한 숫자 (캐릭터 없음) */
  function coinHtml(c, sel) {
    var col = colorOf(c.c);
    var cls = 'coin';
    if (sel) cls += ' is-sel';
    if (c.h) cls += ' is-mystery';
    if (c.f) cls += ' is-ice';
    if (c.l) cls += ' is-link';
    if (String(c.v).length > 2) cls += ' coin--big';
    var label = c.h ? '?' : String(c.v);
    return '<span class="' + cls + '" style="--face:' + col.face + ';--rim:' + col.rim + ';--deep:' + col.deep + '">' +
      '<b>' + label + '</b></span>';
  }

  /* 완료된 슬롯 — 가운데 초록색 원형 체크 */
  function doneTickHtml() {
    return '<span class="doneTick" aria-hidden="true"><i>' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M5 12.7l4.4 4.4L19 7.3"/></svg></i></span>';
  }

  /* 포켓 오른쪽 위 작은 개수 배지 — 몇 개 쌓였는지 숫자로 바로 */
  function countBadge(n, top) {
    var col = colorOf(top.c);
    var rim = top.f ? '#7FB6D4' : top.h ? '#B9A787' : col.rim;
    var deep = top.f ? '#2C6480' : top.h ? '#7A6A52' : col.deep;
    return '<span class="cnt' + (n >= CAP ? ' cnt--full' : '') + '" style="--rim:' + rim + ';--deep:' + deep + '" aria-hidden="true">' + n + '</span>';
  }

  function goalHtml(i) {
    var pct = G.target ? Math.min(100, G.collected / G.target) : 0;
    var C = 2 * Math.PI * 15.5;
    var off = C * (1 - pct);
    return '<div class="cell cell--goal" data-i="' + i + '" role="gridcell" aria-label="목표 ' + Math.round(pct * 100) + '%">' +
      '<span class="ring"><svg viewBox="0 0 36 36" aria-hidden="true">' +
      '<circle class="bg" cx="18" cy="18" r="15.5"></circle>' +
      '<circle class="fg" cx="18" cy="18" r="15.5" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"></circle>' +
      '</svg><em>' + Math.round(pct * 100) + '%</em></span>' +
      '<span class="cell__sub">목표</span></div>';
  }

  /* 하단 안내 줄을 없앤 뒤로는, 같은 순간의 피드백(합쳐짐·나눔·막힘)을 토스트로 잠깐 띄운다 */
  function tipText(s) {
    if (!s) return;
    toast(s);
  }

  /* ── 판 조작 ───────────────────────────────────────── */
  function topOf(i) { var st = G.stacks[i]; return st.length ? st[st.length - 1] : null; }

  /* 맨 앞(top)부터 같은 색이 이어지는 묶음 길이.
     ?로 가려진 코인과 얼음 코인은 들 수 없으니 거기서 끊기고, 연결(l)된 짝은 같은 색이라 그대로 함께 들어온다. */
  function liftCount(i) {
    var st = G.stacks[i];
    if (!st || !st.length) return 0;
    var top = st[st.length - 1];
    if (top.f) return 0;                       /* 얼음 코인은 바로 못 든다 */
    var c = top.c, n = 1;
    for (var k = st.length - 2; k >= 0; k -= 1) {
      var co = st[k];
      if (co.c !== c || co.f || co.h) break;   /* 다른 색 · 얼음 · 가려진 코인에서 끊긴다 */
      n += 1;
    }
    return n;
  }

  function selectCell(i) {
    var st = G.stacks[i];
    if (!st.length) return false;
    var top = st[st.length - 1];
    if (top.f) {
      sfx('bad');
      tipText('얼음 코인이에요 · 같은 색 코인을 위에 얹으면 풀려요');
      return false;
    }
    var n = Math.max(1, liftCount(i));
    G.sel = { cell: i, n: n };
    sfx('take');
    renderBoard();
    return true;
  }
  function cancelSel() { G.sel = null; renderBoard(); }

  function liftedColor() {
    if (!G.sel) return -1;
    var st = G.stacks[G.sel.cell];
    var top = st[st.length - 1];
    return top ? top.c : -1;
  }

  function liftedValue() {
    if (!G.sel) return -1;
    var st = G.stacks[G.sel.cell];
    var top = st[st.length - 1];
    return top ? top.v : -1;
  }

  /* 놓을 수 있는 칸인가 — ① 빈 포켓 ② 맨 앞(top) 코인이 같은 색·같은 숫자인 포켓뿐이다.
     FREE·60초 칸도 예외가 아니다. 그 칸에 이미 다른 색 코인이 있으면 절대 얹히지 않는다.
     (예전에는 '임시 보관 칸은 아무 색이나' 예외 때문에 다른 색 코인이 그대로 올라갔다.) */
  function canPlace(i) {
    if (!G.sel || G.sel.cell === i) return false;
    if (!isPocket(i)) return false;
    var st = G.stacks[i];
    if (st.length + G.sel.n > CAP) return false;               /* 자리가 없으면 놓을 수 없다 (10개가 한계) */
    if (!st.length) return true;
    var top = st[st.length - 1];
    return top.c === liftedColor() || top.v === liftedValue();
  }

  function snapshot() {
    G.hist.push({
      stacks: G.stacks.map(function (s) { return s.map(function (c) { return { c: c.c, v: c.v, h: c.h, f: c.f, l: c.l }; }); }),
      cells: G.cells.slice(), done: Object.assign({}, G.done),
      si: G.si, collected: G.collected, merges: G.merges,
      jelly: save.jelly
    });
    if (G.hist.length > 40) G.hist.shift();
  }

  function onCellClick(i) {
    if (G.ended) return;
    var t = G.cells[i];
    if (t === 'goal') { tipText('목표 칸이에요 · 같은 색 10개가 모이면 여기로 들어와요'); return; }
    if (t === 'gem') { askOpenSlot(i); return; }
    if (t === 'lock') { sfx('bad'); tipText('레벨이 오르면 열리는 포켓이에요'); return; }

    if (!G.sel) {
      selectCell(i);
      return;
    }
    if (G.sel.cell === i) { cancelSel(); return; }
    if (canPlace(i)) { doPlace(i); return; }
    var tst = G.stacks[i];
    if (tst.length) {
      /* 같은 색인데 자리가 없을 때만 '가득 참'을 알린다 — 그 외에는 그 포켓을 고르는 것으로 이어진다 */
      if (tst.length >= CAP && tst[tst.length - 1].c === liftedColor()) {
        sfx('bad');
        tipText('이 포켓은 가득 찼어요 · ' + CAP + '개까지 들어가요');
        return;
      }
      /* FREE·60초 칸이라고 아무 색이나 얹히지 않는다 — 다른 색이면 이유를 알려 준다 */
      if ((t === 'free' || t === 'timer') && tst[tst.length - 1].c !== liftedColor()) {
        sfx('bad');
        tipText('FREE 칸이라도 같은 색 코인 위에만 놓을 수 있어요');
      }
      selectCell(i); return;
    }
    sfx('bad');
    tipText('빈 포켓이나 같은 색 코인 위에만 놓을 수 있어요');
  }

  function doPlace(dst) {
    var src = G.sel.cell, want = G.sel.n;
    var to = G.stacks[dst];
    var room = CAP - to.length;
    var n = Math.min(want, Math.max(0, room));    /* 남은 자리만큼만 — 10개를 넘는 일은 없다 */
    if (n <= 0) return;
    snapshot();
    var from = G.stacks[src];
    var lifted = from.splice(from.length - n, n);
    delete G.done[dst];                    /* 다시 코인이 들어오면 체크는 사라진다 */
    var destTop = to.length ? to[to.length - 1] : null;
    if (destTop && destTop.f) destTop.f = false;      /* 얼음 풀림 */
    lifted.forEach(function (c) { to.push(c); });
    if (n < want && from.length) {
      G.sel = { cell: src, n: Math.max(1, liftCount(src)) };   /* 남은 묶음은 그대로 들고 있다 */
      tipText('자리가 모자라 ' + n + '개만 놓았어요 · ' + (want - n) + '개는 들고 있어요');
    } else {
      G.sel = null;
    }
    G.anim[dst] = 'fill';
    sfx('place');
    revealTops();
    render();
    settle();
    afterAction();
  }

  function revealTops() {
    for (var i = 0; i < CELLS; i += 1) {
      var st = G.stacks[i];
      if (st.length && st[st.length - 1].h) st[st.length - 1].h = false;
    }
  }

  function settle() {
    var changed = false, guard = 0;
    for (var i = 0; i < CELLS; i += 1) {
      while (guard < 60) {
        var got = mergeAt(i);
        if (!got) break;
        changed = true; guard += 1;
      }
    }
    if (changed) {
      sfx('merge');
      render();
      var lm = G.lastMerge;
      if (lm) tipText('합쳐졌어요! ' + lm.v + ' 만큼 목표가 찼어요');
      if (G.mode === 'duel') publishDuel();
      setTimeout(function () { renderBoard(); }, 340);
    }
    return changed;
  }

  function mergeAt(i) {
    var st = G.stacks[i];
    if (st.length < MERGE) return false;
    var top = st[st.length - 1], c = top.c, run = 0;
    for (var k = st.length - 1; k >= 0; k -= 1) {
      if (st[k].c === c) run += 1; else break;
    }
    if (run < MERGE) return false;
    var group = st.splice(st.length - MERGE, MERGE);
    var sum = 0;
    group.forEach(function (x) { sum += x.v; });
    G.collected += sum;
    G.merges += 1;
    if (!st.length) G.done[i] = true;      /* 다 합쳐져 비워진 슬롯은 체크 표시 */
    G.lastMerge = { c: c, v: sum };
    G.anim[i] = 'merged';
    return true;
  }

  function afterAction() {
    if (G.ended) return;
    var pct = G.target ? G.collected / G.target : 0;
    if (pct >= 1 || (G.si >= G.supply.length && boardEmpty())) { winLevel(); return; }
    if (G.mode === 'duel') publishDuel();
    var left = G.supply.length - G.si;
    if (!hasMove() && !(left > 0 && boardEmpty()) && !G.stuckShown) {
      G.stuckShown = true;
      openSheet('sheetStuck');
    }
  }

  function boardEmpty() {
    for (var i = 0; i < CELLS; i += 1) if (G.stacks[i].length) return false;
    return true;
  }

  function hasMove() {
    var i, j;
    for (i = 0; i < CELLS; i += 1) {
      if (!isPocket(i) || !G.stacks[i].length) continue;
      var top = topOf(i);
      if (top && top.f) continue;
      for (j = 0; j < CELLS; j += 1) {
        if (i === j || !isPocket(j)) continue;
        var st = G.stacks[j];
        if (!st.length) return true;
        if (st.length + liftCount(i) > CAP) continue;
        /* FREE·60초 칸이라도 다른 색 위로는 못 놓는다 — canPlace 와 같은 규칙 */
        if (st[st.length - 1].c === top.c) return true;
      }
    }
    return false;
  }

  /* ── DEAL ──────────────────────────────────────────── */
  function doDeal(quiet) {
    if (G.ended) return;
    var left = G.supply.length - G.si;
    if (left <= 0) { sfx('bad'); tipText('더 나눠 줄 코인이 없어요'); return; }
    var targets = [];
    for (var i = 0; i < CELLS; i += 1) if (isPocket(i) && !G.stacks[i].length) targets.push(i);
    if (!targets.length) {
      sfx('bad');
      tipText('빈 포켓이 없어서 나눠 줄 수 없어요');
      return;
    }
    if (!quiet) snapshot();
    var k = 0, pass = 0, gave = 0;
    while (G.si < G.supply.length && pass < 2) {
      for (k = 0; k < targets.length && G.si < G.supply.length; k += 1) {
        G.stacks[targets[k]].push(cloneCoin(G.supply[G.si]));
        delete G.done[targets[k]];
        G.anim[targets[k]] = 'fill';
        G.si += 1; gave += 1;
      }
      pass += 1;
    }
    G.deals += 1;
    sfx('deal');
    revealTops();
    render();
    settle();
    afterAction();
    if (!G.ended) tipText('새 코인 ' + gave + '개를 나눠 줬어요');
  }

  /* ── 아이템 ────────────────────────────────────────── */
  function doUndo() {
    if (!G.hist.length) { sfx('bad'); tipText('되돌릴 수가 없어요'); return; }
    var s = G.hist.pop();
    G.stacks = s.stacks; G.cells = s.cells; G.si = s.si;
    G.done = Object.assign({}, s.done || {});
    G.collected = s.collected; G.merges = s.merges;
    if (typeof s.jelly === 'number') save.jelly = s.jelly;
    G.sel = null; G.ended = false; G.stuckShown = false; G.undos += 1;
    hideSheets();
    render();
    sfx('take');
    tipText('한 수 되돌렸어요');
  }

  function doShuffle() {
    var coins = [];
    var pockets = [];
    for (var i = 0; i < CELLS; i += 1) {
      if (!isPocket(i)) continue;
      pockets.push(i);
      G.stacks[i].forEach(function (c) { coins.push(c); });
    }
    if (coins.length < 2) { sfx('bad'); tipText('섞을 코인이 없어요'); return; }
    if (G.freeShuffle <= 0) {
      if (save.jelly < GEM_SHUFFLE) {
        sfx('bad');
        tipText('무료 섞기를 다 썼어요 · 별젤리가 ' + GEM_SHUFFLE + '개 필요해요');
        return;
      }
      askPay(GEM_SHUFFLE, '판을 섞을까요?', '섞기는 코인을 하나도 지우지 않고 판만 다시 깔아요. 무료 섞기를 다 써서 별젤리 ' + GEM_SHUFFLE + '개를 씁니다. (지금 ' + save.jelly + '개)', function () {
        save.jelly -= GEM_SHUFFLE;
        reallyShuffle(coins, pockets);
      });
      return;
    }
    reallyShuffle(coins, pockets);
  }
  function reallyShuffle(coins, pockets) {
    snapshot();
    pockets.forEach(function (p) { G.stacks[p] = []; });
    if (G.freeShuffle > 0) G.freeShuffle -= 1;
    /* 색이 몰리지 않게 색 단위로 고르게 섞는다 */
    var byColor = {};
    coins.forEach(function (c) { (byColor[c.c] = byColor[c.c] || []).push(c); });
    var order = Object.keys(byColor).map(function (k) { return byColor[k]; });
    order.forEach(function (arr) {
      for (var i = arr.length - 1; i > 0; i -= 1) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
    });
    var bag = [];
    var maxLen = 0;
    order.forEach(function (arr) { if (arr.length > maxLen) maxLen = arr.length; });
    for (var r = 0; r < maxLen; r += 1) {
      var idx = order.map(function (_, k) { return k; });
      for (var k = idx.length - 1; k > 0; k -= 1) {
        var j2 = Math.floor(Math.random() * (k + 1));
        var t2 = idx[k]; idx[k] = idx[j2]; idx[j2] = t2;
      }
      idx.forEach(function (k) { if (order[k][r]) bag.push(order[k][r]); });
    }
    var per = Math.ceil(bag.length / pockets.length);
    var bi = 0;
    pockets.forEach(function (p) {
      var take = Math.min(per, bag.length - bi);
      G.stacks[p] = bag.slice(bi, bi + take);
      bi += take;
      G.anim[p] = 'fill';
    });
    G.shuffles += 1;
    G.done = {};
    G.stuckShown = false;
    G.sel = null;
    sfx('deal');
    revealTops();
    hideSheets();
    render();
    settle();
    afterAction();
    tipText('판을 다시 깔았어요 · 코인은 그대로예요');
  }

  function askOpenSlot(i) {
    if (save.jelly < GEM_SLOT) {
      sfx('bad');
      tipText('별젤리가 모자라요 · 레벨을 깨면 ' + GEM_SLOT + '개씩 모여요');
      return;
    }
    askPay(GEM_SLOT, '포켓을 열까요?', '별젤리 ' + GEM_SLOT + '개를 써서 이 포켓을 엽니다. (지금 ' + save.jelly + '개) 별젤리는 레벨을 깨서 모은 것만 써요.', function () {
      snapshot();
      save.jelly -= GEM_SLOT;
      G.cells[i] = 'open';
      G.slotUses += 1;
      G.stuckShown = false;
      sfx('merge');
      render();
      saveLocal(); pushCloud();
      tipText('포켓을 열었어요!');
    });
  }

  /* ── 클리어 ────────────────────────────────────────── */
  function winLevel() {
    if (G.ended) return;
    G.ended = true;
    var secs = Math.max(1, Math.round((Date.now() - G.startedAt) / 1000));
    var stars = 3;
    if (G.undos || G.shuffles || G.slotUses) stars -= 1;
    if (G.deals > G.spec.parDeals + 2) stars -= 1;
    stars = Math.max(1, stars);
    var reward = G.mode === 'daily' ? 25 : (10 + (stars === 3 ? 5 : 0));
    save.jelly += reward;

    if (G.mode === 'daily') {
      var key = G.dailyKey || LV.todayKey();
      save.daily[key] = { s: stars, t: secs };
    } else if (G.mode === 'level') {
      if (G.lv + 1 > save.lv) save.lv = Math.min(99999, G.lv + 1);
      var prev = save.done[G.lv] | 0;
      if (stars > prev) save.done[G.lv] = stars;
      if (!save.best[G.lv] || secs < save.best[G.lv]) save.best[G.lv] = secs;
    }
    saveLocal(); pushCloud();
    sfx('win');

    /* 판 통과 — 큰 글씨는 'N판 통과', 그 위 작은 줄에 무슨 판이었는지 */
    $('#winTitle').textContent = G.mode === 'daily' ? '데일리 라운드 성공!' : G.mode === 'duel' ? '내가 먼저 통과!' : (G.lv + '라운드 돌파!');
    if (G.mode !== 'duel' && window.TosiliParty) window.TosiliParty.poseIn($('#winPose'));
    $('#winKicker').textContent = G.mode === 'daily' ? '데일리 챌린지 · 한 판 통과'
      : G.mode === 'duel' ? '2인 대전 · 한 판 통과' : ('Lv.' + G.lv + ' · 레벨 클리어');
    $('#winStat').innerHTML = (G.mode === 'daily' ? '데일리 챌린지 · ' : 'Lv.' + G.lv + ' · ') +
      G.spec.colors.length + '색 · 병합 ' + G.merges + '번 · ' + fmtTime(secs) + ' · 별 ' +
      '★'.repeat(stars) + '☆'.repeat(3 - stars);
    $('#winJelly').textContent = '별젤리 +' + reward + ' (모두 ' + save.jelly + '개)';
    if (G.mode === 'duel') {
      publishDuel(true, secs);
    } else {
      openSheet('sheetWin');
    }
    paintLobby();
  }
  /* 판을 시작할 때 크레용 토실이 포즈 한 장(100종 중 랜덤)을 미리 골라 두고
     (작은 WebP 라 그새 로딩된다) 통과 화면에서 보여 준다 */
  var lastPose = 0;
  function pickClearPose() {
    var el = $('#winPose');
    if (!el) return;
    var n = 1 + Math.floor(Math.random() * 100);
    if (n === lastPose) n = (n % 100) + 1;
    lastPose = n;
    el.src = 'img/pose/' + ('00' + n).slice(-3) + '.webp';
  }

  function fmtTime(s) {
    var m = Math.floor(s / 60), r = s % 60;
    return (m ? m + '분 ' : '') + r + '초';
  }

  /* ── 시트 ──────────────────────────────────────────── */
  function openSheet(id) {
    var el = document.getElementById(id);
    if (el) el.hidden = false;
  }
  function hideSheets() {
    ['sheetWin', 'sheetStuck', 'sheetMenu', 'sheetRules', 'sheetLevels', 'sheetDaily', 'sheetDuel', 'sheetDuelEnd', 'sheetSettings', 'sheetConfirm']
      .forEach(function (id) { var el = document.getElementById(id); if (el) el.hidden = true; });
  }

  var confirmRes = null;
  function askPay(cost, title, body, onYes) {
    $('#confirmTitle').textContent = title;
    $('#confirmBody').textContent = body;
    $('#confirmYes').textContent = '별젤리 ' + cost + ' 쓰기';
    openSheet('sheetConfirm');
    confirmRes = onYes || null;
  }
  function closeConfirm(ok) {
    var fn = confirmRes; confirmRes = null;
    document.getElementById('sheetConfirm').hidden = true;
    if (ok && fn) { fn(); saveLocal(); pushCloud(); }
  }

  function toast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.hidden = true; }, 1900);
  }

  /* ── 로비 ──────────────────────────────────────────── */
  function paintLobby() {
    var lv = Math.max(1, save.lv | 0);
    var started = Object.keys(save.done).length > 0;
    $('#playLabel').textContent = started ? '이어서 하기' : '첫 판 시작';
    var spec = LV.level(lv);
    $('#playSub').textContent = 'Lv.' + lv + ' · ' + spec.colors.length + '색 포켓';
    $('#jellyNum').textContent = save.jelly;
    var doneCount = Object.keys(save.done).length;
    var stars = 0;
    Object.keys(save.done).forEach(function (k) { stars += save.done[k] | 0; });
    var dk = LV.todayKey();
    $('#lobbyStat').textContent = doneCount
      ? ('Lv.' + lv + ' 까지 · 클리어 ' + doneCount + '판 · 별 ' + stars + '개')
      : '첫 판이에요 · 2색 코인부터 천천히';
    $('#dailySub').textContent = save.daily[dk] ? '오늘 완료 · 지난 날도 다시' : '매일 새 판';
    $('#levelTotal').textContent = (LV.MAX_LEVEL).toLocaleString('ko-KR');
  }

  /* ── 레벨 고르기 ───────────────────────────────────── */
  var lvPage = 0;
  function openLevels() {
    lvPage = Math.floor((Math.max(1, save.lv) - 1) / 50);
    paintLevels();
    openSheet('sheetLevels');
  }
  function paintLevels() {
    var per = 50;
    var start = lvPage * per + 1;
    $('#lvNote').textContent = 'Lv.' + start + ' ~ Lv.' + Math.min(LV.MAX_LEVEL, start + per - 1) + ' · 원하는 판을 바로 열 수 있어요';
    var h = '';
    for (var i = 0; i < per; i += 1) {
      var n = start + i;
      if (n > LV.MAX_LEVEL) break;
      var cls = 'lvcell';
      var st = save.done[n] | 0;
      if (st) cls += ' is-done';
      if (n === save.lv) cls += ' is-now';
      h += '<button class="' + cls + '" data-lv="' + n + '" type="button">' + n + (st ? '<i>★' + st + '</i>' : '') + '</button>';
    }
    $('#lvGrid').innerHTML = h;
    $('#lvPrev').disabled = lvPage <= 0;
    $('#lvNext').disabled = (lvPage + 1) * per >= LV.MAX_LEVEL;
  }

  /* ── 데일리 ────────────────────────────────────────── */
  var calY = null, calM = null, dailyPick = null;
  function openDaily() {
    var t = new Date();
    if (calY == null) { calY = t.getFullYear(); calM = t.getMonth(); }
    dailyPick = LV.todayKey();
    paintCal();
    openSheet('sheetDaily');
  }
  function paintCal() {
    var t = new Date();
    var todayKey = LV.todayKey(t);
    var first = new Date(calY, calM, 1);
    var daysIn = new Date(calY, calM + 1, 0).getDate();
    var lead = first.getDay();
    $('#dailyTitle').textContent = calY + '년 ' + (calM + 1) + '월 데일리';
    var doneMonth = 0;
    for (var d = 1; d <= daysIn; d += 1) {
      var key = calY + '-' + pad2(calM + 1) + '-' + pad2(d);
      if (save.daily[key]) doneMonth += 1;
    }
    $('#dailyLead').innerHTML = '하루에 한 판씩, 날짜마다 다른 판이에요. 이번 달 <b>' + doneMonth + '일</b> 완료 · 지난 날짜도 다시 풀 수 있어요.';
    var h = '';
    ['일', '월', '화', '수', '목', '금', '토'].forEach(function (w) { h += '<span class="cal__h">' + w + '</span>'; });
    for (var i = 0; i < lead; i += 1) h += '<span class="cal__d is-off"></span>';
    for (var d2 = 1; d2 <= daysIn; d2 += 1) {
      var k2 = calY + '-' + pad2(calM + 1) + '-' + pad2(d2);
      var cls = 'cal__d';
      var rec = save.daily[k2];
      var isFuture = k2 > todayKey;
      if (isFuture) cls += ' is-future';
      if (k2 === todayKey) cls += ' is-today';
      if (rec) cls += ' is-done';
      h += '<button class="' + cls + '" data-day="' + k2 + '" type="button"' + (isFuture ? ' disabled' : '') + '>' + d2 +
        (rec ? '<u>★' + (rec.s | 0) + '</u>' : '') + '</button>';
    }
    $('#cal').innerHTML = h;
    var todayRec = save.daily[todayKey];
    $('#dailyPlay').textContent = todayRec ? '오늘의 판 다시 풀기' : '오늘의 판 시작';
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* ── 2인 대전 ──────────────────────────────────────── */
  function otherPlayer() {
    if (!G.room || !G.room.players) return null;
    var uid = NET && NET.uid ? NET.uid() : null;
    var keys = Object.keys(G.room.players);
    for (var i = 0; i < keys.length; i += 1) if (keys[i] !== uid) return G.room.players[keys[i]];
    return null;
  }
  function mySeat() {
    if (!G.room || !G.room.players) return 0;
    var uid = NET && NET.uid ? NET.uid() : null;
    var me = G.room.players[uid];
    return me ? (me.seat | 0) : 0;
  }
  function roomUrl(code) {
    var qa = /[?&]qa=([a-z0-9]{1,8})/i.exec(location.search || '');
    return location.pathname + '?room=' + code + (qa ? '&qa=' + qa[1].toLowerCase() : '');
  }
  function makeCode() {
    var abc = 'ACDEFGHJKLMNPQRTUVWXY34679';
    var s = '';
    for (var i = 0; i < 4; i += 1) s += abc[Math.floor(Math.random() * abc.length)];
    return s;
  }

  function openDuel() {
    var sel = $('#duelLv');
    if (sel && !sel.options.length) {
      var maxN = Math.min(LV.MAX_LEVEL, Math.max(20, (save.lv | 0) + 10));
      var h = '';
      for (var n = 1; n <= maxN; n += 1) h += '<option value="' + n + '"' + (n === save.lv ? ' selected' : '') + '>Lv.' + n + '</option>';
      sel.innerHTML = h;
    }
    $('#duelIntro').hidden = false;
    $('#duelRoom').hidden = true;
    openSheet('sheetDuel');
  }

  function createRoom() {
    var lv = parseInt($('#duelLv').value, 10) || 1;
    var code = makeCode();
    $('#roomCode').textContent = code;
    NET.createRoom(code, { lv: lv }).then(function () {
      $('#duelIntro').hidden = true;
      $('#duelRoom').hidden = false;
      $('#roomState').textContent = '짝꿍을 기다리는 중…';
      wireRoom(code);
      history.replaceState(null, '', roomUrl(code));
    }).catch(function () {
      toast('방을 만들지 못했어요 · 인터넷을 확인해 주세요');
    });
  }

  function joinRoom(code) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (code.length !== 4) { toast('방 코드 4자리를 넣어 주세요'); return; }
    NET.getRoom(code).then(function (room) {
      if (!room || !room.meta) { toast('그런 방이 없어요 · 코드를 확인해 주세요'); return; }
      var players = room.players || {};
      var uid = NET.uid();
      if (players[uid]) {
        /* 이미 들어와 있음 */
      } else if (Object.keys(players).length >= 2) {
        toast('방이 이미 가득 찼어요'); return;
      } else {
        NET.playerSet(code, { seat: 1, pct: 0, merges: 0, done: false, ms: 0, lv: room.meta.lv | 0 });
      }
      $('#roomCode').textContent = code;
      $('#duelIntro').hidden = true;
      $('#duelRoom').hidden = false;
      wireRoom(code);
      history.replaceState(null, '', roomUrl(code));
    }).catch(function () { toast('방을 찾지 못했어요'); });
  }

  function wireRoom(code) {
    G.room = { code: code, players: {}, meta: null };
    NET.onRoom(code, function (room) {
      if (!room) { $('#roomState').textContent = '방이 닫혔어요'; return; }
      var prev = G.room || {};
      G.room = { code: code, players: room.players || {}, meta: room.meta || {} };
      onRoomUpdate(prev, room);
    });
  }

  function onRoomUpdate(prev, room) {
    var meta = room.meta || {};
    var players = room.players || {};
    var n = Object.keys(players).length;
    var opp = otherPlayer();
    var meSeat = mySeat();
    var inRoom = !$('#sheetDuel').hidden && !$('#duelRoom').hidden;

    if (inRoom) {
      if (n < 2) {
        $('#roomState').textContent = '짝꿍을 기다리는 중… 코드 ' + G.room.code;
      } else {
        $('#roomState').textContent = meSeat === 0 ? '짝꿍이 들어왔어요 · 시작을 누르면 둘 다 같은 판이 열려요'
          : '짝꿍이 시작하기를 기다리는 중…';
      }
      $('#roomStart').hidden = !(meSeat === 0 && n >= 2);
    }

    if (G.duel) {
      /* 진행 중 — 상대 진행률 표시 */
      var oppPct = opp ? (opp.pct | 0) : 0;
      $('#vsYou').textContent = opp && opp.done ? '완료' : oppPct + '%';
      $('#vsYouBar').style.width = (opp && opp.done ? 100 : oppPct) + '%';
      if (opp && opp.done && !G.ended) tipText('짝꿍이 먼저 채웠어요 · 끝까지 해 보세요');
    }

    /* 시작 신호 */
    if (meta.status === 'play' && meta.round !== (G.duel ? G.duel.round : null)) {
      var lv = meta.lv | 0 || 1;
      G.duel = { code: G.room.code, round: meta.round, lv: lv };
      startSpec(LV.level(lv), 'duel');
      publishDuel();
      toast('대전 시작! Lv.' + lv);
    }
  }

  function publishDuel(done, secs) {
    if (!G.duel || !G.room) return;
    var now = Date.now();
    if (!done && now - G.duelPublished < 900) return;
    G.duelPublished = now;
    var pct = G.target ? Math.min(100, Math.round(G.collected / G.target * 100)) : 0;
    NET.playerSet(G.room.code, { pct: pct, merges: G.merges, done: !!done, ms: done ? (secs || 0) * 1000 : 0, lv: G.lv });
    if (done) {
      var opp = otherPlayer();
      setTimeout(function () {
        var my = secs || 0;
        var title, body;
        if (opp && opp.done) {
          var oms = Math.round((opp.ms | 0) / 1000);
          if (oms <= my) { title = '짝꿍이 먼저 채웠어요'; body = '짝꿍 ' + fmtTime(oms) + ' · 나 ' + fmtTime(my); }
          else { title = '내가 먼저 채웠어요!'; body = '나 ' + fmtTime(my) + ' · 짝꿍 ' + fmtTime(oms); }
        } else {
          title = '내가 먼저 채웠어요!';
          body = fmtTime(my) + ' 만에 목표를 다 채웠어요';
        }
        $('#duelEndTitle').textContent = title;
        $('#duelEndStat').textContent = body;
        openSheet('sheetDuelEnd');
      }, 900);
    }
  }

  /* ── 이벤트 연결 ───────────────────────────────────── */
  function wire() {
    $('#playBtn').addEventListener('click', function () { startLevel(Math.max(1, save.lv | 0)); });
    $('#dailyBtn').addEventListener('click', openDaily);
    $('#duelBtn').addEventListener('click', function () { openDuel(); });
    $('#levelsBtn').addEventListener('click', openLevels);
    $('#howBtn').addEventListener('click', function () { openSheet('sheetRules'); });
    $('#settingsBtn').addEventListener('click', function () { paintSettings(); openSheet('sheetSettings'); });
    $('#jellyChip').addEventListener('click', function () { toast('별젤리 ' + save.jelly + '개 · 레벨을 깨면 모여요'); });

    $('#hudLv').addEventListener('click', openLevels);
    $('#menuBtn').addEventListener('click', function () {
      $('#menuLead').textContent = (G.mode === 'daily' ? '데일리 챌린지' : 'Lv.' + G.lv) + ' · 지금까지 ' +
        (G.target ? Math.round(G.collected / G.target * 100) : 0) + '%';
      openSheet('sheetMenu');
    });
    $('#undoBtn').addEventListener('click', doUndo);
    $('#shuffleBtn').addEventListener('click', function () { doShuffle(); });
    $('#slotBtn').addEventListener('click', function () {
      var idx = G.cells.indexOf('gem');
      if (idx < 0) { tipText('이 판엔 열 수 있는 포켓이 없어요'); return; }
      askOpenSlot(idx);
    });
    $('#dealBtn').addEventListener('click', function () { doDeal(false); });

    var bd = $('#board');
    if (bd) bd.addEventListener('click', function (e) {
      var el = e.target.closest ? e.target.closest('[data-i]') : null;
      if (!el) return;
      onCellClick(parseInt(el.getAttribute('data-i'), 10));
    });

    /* 시트 공통 닫기 */
    document.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () {
        var sh = b.closest('.sheet'); if (sh) sh.hidden = true;
      });
    });
    document.querySelectorAll('.sheet').forEach(function (sh) {
      sh.addEventListener('click', function (e) {
        if (e.target === sh && sh.id !== 'sheetConfirm') sh.hidden = true;
      });
    });

    $('#winLobby').addEventListener('click', backToLobby);
    $('#winNext').addEventListener('click', function () {
      hideSheets();
      if (G.mode === 'daily') { openDaily(); return; }
      if (G.mode === 'duel') { backToLobby(); return; }
      startLevel(Math.min(LV.MAX_LEVEL, G.lv + 1));
    });
    $('#menuResume').addEventListener('click', function () { document.getElementById('sheetMenu').hidden = true; });
    $('#menuRestart').addEventListener('click', function () { hideSheets(); restart(); });
    $('#menuQuit').addEventListener('click', backToLobby);

    $('#stuckShuffle').addEventListener('click', function () { doShuffle(); });
    $('#stuckUndo').addEventListener('click', function () { doUndo(); });
    $('#stuckRetry').addEventListener('click', function () { hideSheets(); restart(); });
    $('#stuckQuit').addEventListener('click', backToLobby);

    $('#lvGrid').addEventListener('click', function (e) {
      var el = e.target.closest('[data-lv]');
      if (!el) return;
      var n = parseInt(el.getAttribute('data-lv'), 10);
      if (!n) return;
      hideSheets();
      startLevel(n);
    });
    $('#lvPrev').addEventListener('click', function () { if (lvPage > 0) { lvPage -= 1; paintLevels(); } });
    $('#lvNext').addEventListener('click', function () { lvPage += 1; paintLevels(); });

    $('#cal').addEventListener('click', function (e) {
      var el = e.target.closest('[data-day]');
      if (!el) return;
      dailyPick = el.getAttribute('data-day');
      $('#dailyPlay').textContent = (save.daily[dailyPick] ? '이 날 다시 풀기 · ' : '이 날 풀기 · ') + dailyPick.slice(5).replace('-', '월 ') + '일';
    });
    $('#dailyPlay').addEventListener('click', function () {
      hideSheets();
      startDaily(dailyPick || LV.todayKey());
    });
    $('#dailyPrevMonth').addEventListener('click', function () {
      calM -= 1; if (calM < 0) { calM = 11; calY -= 1; } paintCal();
    });
    $('#dailyNextMonth').addEventListener('click', function () {
      calM += 1; if (calM > 11) { calM = 0; calY += 1; } paintCal();
    });

    $('#duelCreate').addEventListener('click', createRoom);
    $('#duelJoin').addEventListener('click', function () { joinRoom($('#duelCode').value); });
    $('#roomCopy').addEventListener('click', function () {
      var url = location.origin + location.pathname + '?room=' + (G.room ? G.room.code : '');
      copyText(url).then(function () { toast('초대 링크를 복사했어요'); }).catch(function () { toast(url); });
    });
    $('#roomLeave').addEventListener('click', leaveDuel);
    $('#roomStart').addEventListener('click', function () {
      if (!G.room) return;
      var lv = (G.room.meta && G.room.meta.lv) || parseInt($('#duelLv').value, 10) || 1;
      NET.startRoom(G.room.code, lv);
    });
    $('#duelEndExit').addEventListener('click', backToLobby);
    $('#duelEndAgain').addEventListener('click', function () {
      if (!G.room) { backToLobby(); return; }
      hideSheets();
      if (mySeat() === 0) {
        NET.startRoom(G.room.code, (G.duel ? G.duel.lv : 1));
      } else {
        $('#sheetDuel').hidden = false; $('#duelIntro').hidden = true; $('#duelRoom').hidden = false;
        $('#roomStart').hidden = true;
        $('#roomState').textContent = '짝꿍이 재대결을 시작하기를 기다리는 중…';
      }
    });

    $('#confirmYes').addEventListener('click', function () { closeConfirm(true); });
    $('#confirmNo').addEventListener('click', function () { closeConfirm(false); });

    $('#sfxToggle').addEventListener('click', function () {
      save.sfx = !save.sfx; paintSettings(); saveLocal(); pushCloud();
      if (save.sfx) sfx('take');
    });
    $('#bgmToggle').addEventListener('click', function () {
      save.bgm = !save.bgm; paintSettings(); saveLocal(); pushCloud();
      if (save.bgm) startBgm(); else stopBgm();
    });

    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { G.sel = null; renderBoard(); }
    });

    /* 판 통과 화면의 토실이 그림 — 느린 회선에서 한 번 실패하면 한 번 더 시도하고,
       그래도 안 되면(오프라인 등) 기본 그림으로 */
    var wp = $('#winPose'), poseRetry = 0;
    if (wp) wp.addEventListener('error', function () {
      var src = wp.getAttribute('src') || '';
      if (src.indexOf('img/pose/') === 0 && poseRetry < 2) {
        poseRetry += 1;
        (function (s, r) { setTimeout(function () { wp.src = s + '?r=' + r; }, 400 * r); }(src.split('?')[0], poseRetry));
        return;
      }
      if (src !== 'img/tosili.webp') wp.src = 'img/tosili.webp';
    });

    /* 화면 크기가 바뀌면 판·코인을 다시 맞춘다 (주소창 접힘·회전 포함) */
    window.addEventListener('resize', scheduleFit);
    window.addEventListener('orientationchange', scheduleFit);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', scheduleFit);
  }

  function paintSettings() {
    $('#sfxToggle').setAttribute('aria-checked', save.sfx ? 'true' : 'false');
    $('#bgmToggle').setAttribute('aria-checked', save.bgm ? 'true' : 'false');
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (res, rej) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); document.body.removeChild(ta); res();
      } catch (e) { rej(e); }
    });
  }

  function restart() {
    var mode = G.mode, lv = G.lv, dk = G.dailyKey;
    if (mode === 'daily') startDaily(dk || LV.todayKey());
    else if (mode === 'duel') { if (G.duel) startSpec(LV.level(G.duel.lv), 'duel'); }
    else startLevel(lv);
  }

  function leaveDuel() {
    if (G.room) NET.leaveRoom(G.room.code);
    G.room = null; G.duel = null;
    history.replaceState(null, '', location.pathname);
    $('#duelIntro').hidden = false; $('#duelRoom').hidden = true;
  }

  function backToLobby() {
    if (G.mode === 'duel') leaveDuel();
    hideSheets();
    G.ended = true;
    G.duel = null;
    $('#game').hidden = true;
    $('#lobby').hidden = false;
    $('#topTitle').textContent = '포켓 정렬';
    stopBgm();
    paintLobby();
    window.scrollTo(0, 0);
  }

  /* ── 시작 ──────────────────────────────────────────── */
  function boot() {
    wire();
    paintLobby();
    pullCloud();
    if (NET && NET.ready) NET.ready().catch(function () { });

    var room = /[?&]room=([A-Za-z0-9]{4})/.exec(location.search || '');
    if (room) {
      var code = room[1].toUpperCase();
      setTimeout(function () {
        openDuel();
        $('#duelCode').value = code;
        var go = function () { joinRoom(code); };
        if (NET && NET.ready) NET.ready().then(go).catch(go); else go();
      }, 320);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* 테스트용 손잡이 (배포 화면에서는 그대로 둬도 무해) */
  window.POCKETSORT = { G: G, save: save, startLevel: startLevel, doDeal: doDeal, doUndo: doUndo, doShuffle: doShuffle };
})();
