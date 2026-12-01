/* 그냥 틀린그림찾기 · 오락실
   ─ 좌: 원본(보기 전용) / 가운데: 정보 패널 / 우: 틀린 그림(터치 판정)
   ─ 생명 5개 누적, 라운드를 통과해도 회복 없음, 다 잃으면 GAME OVER + 도달 판 수 기록
   ─ 1인용 오락실 + 2인용 온라인 멀티(방 코드, 같은 50장 순서로 동시에 시작) */
(function () {
  'use strict';

  var SCENES = window.FD_SCENES || [];
  var BY = {};
  SCENES.forEach(function (s) { BY[s.id] = s; });
  var TOTAL = SCENES.length || 50;
  var LIVES = 5;
  var NEED = 5;
  var BEST_KEY = 'sd.arcade.best.v1';

  function $(id) { return document.getElementById(id); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function mmss(sec) { sec = Math.max(0, Math.round(sec)); return pad2(Math.floor(sec / 60)) + ':' + pad2(sec % 60); }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function buzz(p) { if (navigator.vibrate) { try { navigator.vibrate(p); } catch (e) { } } }
  function isForceLand() { return document.documentElement.classList.contains('force-land'); }
  function isPortrait() { return window.innerHeight > window.innerWidth; }
  function net() { return window.SDRoom || null; }
  function serverNow() { var n = net(); return n ? n.serverNow() : Date.now(); }

  var S = {
    mode: 'solo',
    order: [], idx: 0, lives: LIVES, found: [], bad: [],
    busy: true, over: false, t0: 0, base: 0, cleared: 0, best: 0,
    cur: null, curAr: 1.5,
    pid: '', room: null, isHost: false, started: false, myDone: false,
    rival: { stage: 0, lives: LIVES, cleared: 0, done: false },
    startAt: 0, state: null, resultShown: false, spectating: false
  };

  /* ───────── 화면 / 공통 UI ───────── */
  function show(id) {
    ['scrHome', 'scrMulti', 'scrPlay', 'scrOver'].forEach(function (s) {
      $(s).classList.toggle('is-on', s === id);
    });
  }

  var toastT = null;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(function () { el.hidden = true; }, 1900);
  }

  var flashT = null;
  function flash(big, sub, ms, cb) {
    var box = $('flash');
    $('flashBig').textContent = big || '';
    $('flashSub').textContent = sub || '';
    box.hidden = false;
    clearTimeout(flashT);
    flashT = setTimeout(function () {
      box.hidden = true;
      $('flashBig').textContent = '';
      $('flashSub').textContent = '';
      if (cb) cb();
    }, ms == null ? 750 : ms);
  }

  /* ───────── 배치: 두 그림을 화면 끝까지 크게 ───────── */
  function layout() {
    var board = $('board');
    if (!board) return;
    var bw = board.clientWidth, bh = board.clientHeight;
    if (!bw || !bh) return;
    var pw = Math.round(Math.min(96, Math.max(68, bw * 0.095)));
    if (isPortrait() && !isForceLand()) pw = Math.round(Math.min(84, Math.max(56, bw * 0.16)));
    document.documentElement.style.setProperty('--pw', pw + 'px');

    var ar = S.curAr || 1.5;
    [['paneA', 'frA'], ['paneB', 'frB']].forEach(function (pair) {
      var pane = $(pair[0]), frame = $(pair[1]);
      var w = pane.clientWidth, h = pane.clientHeight;
      if (!w || !h) return;
      var iw = Math.min(w, h * ar), ih = iw / ar;
      frame.style.width = Math.floor(iw) + 'px';
      frame.style.height = Math.floor(ih) + 'px';
    });
  }

  /* ───────── 패널 ───────── */
  function stageNo() { return Math.max(1, Math.min(TOTAL, S.idx + 1)); }
  function elapsed() { return (S.base + (S.t0 ? performance.now() - S.t0 : 0)) / 1000; }
  function heartsHtml(n) {
    var out = '';
    for (var i = 0; i < LIVES; i++) out += '<i class="' + (i < n ? '' : 'off') + '">♥</i>';
    return out;
  }

  function paint() {
    $('pBest').textContent = S.best || 0;
    $('pStage').textContent = stageNo();
    $('pTotal').textContent = '/' + TOTAL;
    var dots = '';
    for (var i = 0; i < NEED; i++) dots += '<i class="' + (i < S.found.length ? 'on' : '') + '"></i>';
    $('pDots').innerHTML = dots;
    $('pHearts').innerHTML = heartsHtml(S.lives);
    if (S.mode === 'multi') {
      $('pRival').hidden = false;
      $('rStage').textContent = S.rival.stage || 0;
      $('rHearts').innerHTML = heartsHtml(S.rival.lives || 0);
    } else {
      $('pRival').hidden = true;
    }
    paintTime();
  }
  function paintTime() { $('pTime').textContent = mmss(elapsed()); }

  function renderBest() {
    $('bestNum').textContent = S.best || 0;
    $('bestSub').textContent = S.best
      ? ('최고 ' + S.best + '판까지 갔어요')
      : '아직 기록이 없어요 · 첫 도전!';
  }

  /* ───────── 최고 기록 ───────── */
  function loadBest() {
    try {
      var b = JSON.parse(localStorage.getItem(BEST_KEY) || 'null');
      if (b && b.stage) S.best = b.stage | 0;
    } catch (e) { }
    if (net() && net().available()) {
      net().pullBest().then(function (remote) {
        var remoteStage = remote && remote.stage ? (remote.stage | 0) : 0;
        if (remoteStage > S.best) {
          S.best = remoteStage;
          try { localStorage.setItem(BEST_KEY, JSON.stringify({ stage: S.best, at: Date.now() })); } catch (e) { }
          renderBest(); paint();
        } else if (S.best > remoteStage) {
          net().pushBest(S.best);
        }
      });
    }
  }

  function saveBest(stage) {
    try { localStorage.setItem(BEST_KEY, JSON.stringify({ stage: stage, at: Date.now() })); } catch (e) { }
    if (net() && net().available()) net().pushBest(stage);
  }

  /* ───────── 그림 그리기 ───────── */
  function marksSvg(found, bad) {
    var out = '';
    (found || []).forEach(function (sp, i) {
      var cx = sp.x * 1000, cy = sp.y * 1000, r = Math.max(sp.r * 1000, 24);
      out += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + r.toFixed(1) + '" ' +
        'fill="#49E3D0" fill-opacity=".14" stroke="#49E3D0" stroke-width="5"/>' +
        '<text x="' + cx.toFixed(1) + '" y="' + (cy + 9).toFixed(1) + '" text-anchor="middle" ' +
        'font-size="28" font-weight="800" fill="#DFFFFA">' + (i + 1) + '</text>';
    });
    (bad || []).forEach(function (b) {
      var x = b.x * 1000, y = b.y * 1000;
      out += '<path d="M' + (x - 15) + ' ' + (y - 15) + ' L' + (x + 15) + ' ' + (y + 15) +
        ' M' + (x + 15) + ' ' + (y - 15) + ' L' + (x - 15) + ' ' + (y + 15) + '" ' +
        'stroke="#FF5B5B" stroke-width="8" stroke-linecap="round" opacity=".95"/>';
    });
    return out;
  }

  function paintMarks() {
    var svg = marksSvg(S.found, S.bad);
    $('markB').innerHTML = svg;
    $('markA').innerHTML = '';
    var dots = '';
    for (var i = 0; i < NEED; i++) dots += '<i class="' + (i < S.found.length ? 'on' : '') + '"></i>';
    $('pDots').innerHTML = dots;
  }

  /* ───────── 판 시작 ───────── */
  function startStage() {
    var scene = BY[S.order[S.idx]];
    if (!scene) { finishRun(true); return; }
    S.cur = scene;
    S.curAr = scene.ar || 1.5;
    S.found = [];
    S.bad = [];
    S.busy = true;
    S.t0 = 0;
    S.spectating = false;
    $('spectate').hidden = true;

    $('imgA').src = scene.src;
    $('imgB').src = scene.alt;
    $('imgA').alt = scene.name + ' 원본';
    $('imgB').alt = scene.name + ' 틀린 그림';
    var vb = '0 0 1000 ' + (1000 / S.curAr).toFixed(1);
    $('markA').setAttribute('viewBox', vb);
    $('markB').setAttribute('viewBox', vb);
    $('markA').innerHTML = '';
    $('markB').innerHTML = '';
    $('flash').hidden = true;
    $('flash').classList.remove('flash--huge');

    $('bgA').style.backgroundImage = 'url("' + scene.src + '")';
    $('bgB').style.backgroundImage = 'url("' + scene.alt + '")';

    show('scrPlay');
    layout();
    paint();
    if (S.mode === 'multi') publishLive();

    /* 두 장이 다 뜨면 시작. 느린 회선(서비스 워커 2.5초 제한 → 504)에서도
       그림이 비지 않게 한 번씩 다시 시도하고, 3초가 지나면 그냥 시작한다 */
    var okA = false, okB = false, started = false;
    function begin() {
      if (started) return;
      started = true;
      layout();
      S.t0 = performance.now();
      S.busy = false;
    }
    function loaded(which) {
      if (which === 'a') okA = true; else okB = true;
      if (okA && okB) begin();
    }
    function loadImage(im, url, which) {
      var tries = 0;
      function go(u) {
        var done = false;
        im.onload = function () { if (done) return; done = true; loaded(which); };
        im.onerror = function () {
          if (done) return;
          done = true;
          if (tries >= 4) return;
          tries += 1;
          /* 주소를 바꾸지 않고 같은 주소로 다시 시도한다 —
             서비스 워커가 뒤에서 받아 둔 사본을 두 번째 요청부터 쓸 수 있다 */
          setTimeout(function () { go(url); }, 1200);
        };
        im.src = u;
      }
      go(url);
    }
    loadImage($('imgA'), scene.src, 'a');
    loadImage($('imgB'), scene.alt, 'b');
    setTimeout(begin, 3000);

    maybeRotateHint();
  }

  /* ───────── 터치 판정 ───────── */
  function localPoint(img, cx, cy) {
    var r = img.getBoundingClientRect();
    var W = img.offsetWidth || 1, H = img.offsetHeight || 1;
    var dx = cx - (r.left + r.width / 2);
    var dy = cy - (r.top + r.height / 2);
    var lx = dx, ly = dy;
    if (isForceLand()) { lx = dy; ly = -dx; }
    return { x: (lx + W / 2) / W, y: (ly + H / 2) / W };
  }

  function judge(p) {
    if (!S.cur || S.busy || S.over || S.myDone) return null;
    var ar = S.cur.ar || 1.5;
    if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1 / ar) return null;

    var hit = null, bestD = 1e9;
    S.cur.spots.forEach(function (sp) {
      if (S.found.some(function (f) { return f.id === sp.id; })) return;
      var d = Math.hypot(p.x - sp.x, p.y - sp.y);
      var rad = Math.max(sp.r * 1.15, 0.045);
      if (d <= rad && d < bestD) { hit = sp; bestD = d; }
    });
    if (hit) {
      S.found.push(hit);
      S.bad = [];
      buzz(18);
      paintMarks();
      if (S.found.length >= NEED) stageClear();
      return 'ok';
    }
    wrong(p);
    return 'miss';
  }

  function wrong(p) {
    S.lives = Math.max(0, S.lives - 1);
    var mark = { x: p.x, y: p.y };
    S.bad.push(mark);
    paintMarks();
    paint();
    var board = $('board');
    board.classList.add('shake');
    setTimeout(function () { board.classList.remove('shake'); }, 340);
    buzz([8, 30, 8]);
    setTimeout(function () {
      S.bad = S.bad.filter(function (b) { return b !== mark; });
      paintMarks();
    }, 900);
    if (S.lives <= 0) dead();
    else if (S.mode === 'multi') publishLive();
  }

  function dead() {
    S.busy = true;
    S.myDone = true;
    S.base += S.t0 ? (performance.now() - S.t0) : 0;
    S.t0 = 0;
    buzz([40, 60, 40, 60, 90]);
    if (S.mode === 'solo') {
      setTimeout(function () { finishRun(false); }, 480);
    } else {
      publishLive();
      S.spectating = true;
      $('spectate').hidden = false;
      updateSpectate();
      paint();
    }
  }

  function updateSpectate() {
    var r = S.rival || {};
    $('spectate').textContent = '탈락 · 상대 STAGE ' + (r.stage || 0) + ' 관전 중';
  }

  /* ───────── 판 통과 / 끝 ───────── */
  function stageClear() {
    S.busy = true;
    S.base += S.t0 ? (performance.now() - S.t0) : 0;
    S.t0 = 0;
    S.cleared = S.idx + 1;
    buzz(22);

    if (S.idx + 1 >= TOTAL) {
      S.idx = TOTAL;
      if (S.mode === 'solo') { finishRun(true); return; }
      S.myDone = true;
      publishLive();
      flash('ALL CLEAR', TOTAL + '판을 모두 통과했어요', 1600);
      S.spectating = true;
      $('spectate').hidden = false;
      $('spectate').textContent = '완주 · 상대를 기다리는 중';
      paint();
      return;
    }

    if (S.mode === 'multi') publishLive();
    paint();
    flash('STAGE ' + (S.idx + 1) + ' CLEAR', '다음 판…', 700, function () {
      S.idx += 1;
      startStage();
    });
  }

  function finishRun(allClear) {
    S.over = true;
    S.busy = true;
    var reach = Math.min(stageNo(), TOTAL);
    var isNew = reach > (S.best || 0);
    if (isNew) { S.best = reach; saveBest(reach); }
    var t = elapsed();

    $('ovKick').textContent = allClear ? 'ALL CLEAR' : 'GAME OVER';
    $('ovBig').textContent = 'STAGE ' + reach;
    $('ovNew').hidden = !isNew;
    $('ovMeta').innerHTML = (allClear
      ? '그림 ' + TOTAL + '판을 모두 통과했어요!'
      : (reach - 1) + '판 통과') +
      ' · ' + mmss(t) + '<br>최고 기록 STAGE ' + (S.best || 0);
    $('ovRows').innerHTML = '';
    $('btnRetry').textContent = '다시 도전';
    $('btnOverHome').textContent = '처음 화면';
    show('scrOver');
    renderBest();
  }

  function rowHtml(label, r) {
    return '<div class="over__row"><b>' + label + '</b>' +
      '<span>STAGE ' + (r.stage || 1) + '</span>' +
      '<span>♥' + (r.lives || 0) + '</span>' +
      '<span>' + (r.cleared || 0) + '판 통과</span>' +
      '<span>' + mmss((r.ms || 0) / 1000) + '</span>' +
      '</div>';
  }

  function showMultiOver(res) {
    if (!res || !res.rows) return;
    S.over = true;
    S.busy = true;
    S.spectating = false;
    $('spectate').hidden = true;
    S.resultShown = true;

    var me = res.rows[S.pid] || { stage: 1, lives: 0, cleared: 0, ms: 0 };
    var other = null;
    Object.keys(res.rows).forEach(function (k) { if (k !== S.pid) other = res.rows[k]; });

    $('ovKick').textContent = res.winner ? (res.winner === S.pid ? 'WIN!' : 'LOSE') : 'DRAW';
    $('ovBig').textContent = 'STAGE ' + (me.stage || 1);
    $('ovNew').hidden = true;
    $('ovMeta').innerHTML = (res.winner
      ? (res.winner === S.pid ? '내가 이겼어요!' : '상대가 이겼어요')
      : '무승부') +
      (me.done ? '' : '<br>내 생명은 ' + (me.lives || 0) + '개 남았어요');
    $('ovRows').innerHTML = rowHtml('나', me) + (other ? rowHtml('상대', other) : '');
    $('btnRetry').textContent = '재대결';
    $('btnOverHome').textContent = '나가기';
    show('scrOver');
  }

  /* ───────── 1인용 ───────── */
  function startSolo() {
    leaveRoom(true);
    S.mode = 'solo';
    S.order = shuffle(SCENES.map(function (s) { return s.id; }));
    S.idx = 0;
    S.lives = LIVES;
    S.cleared = 0;
    S.base = 0;
    S.t0 = 0;
    S.over = false;
    S.myDone = false;
    S.resultShown = false;
    S.found = [];
    S.bad = [];
    paint();
    startStage();
  }

  /* ───────── 2인용 ───────── */
  /* 보안 규칙이 익명 로그인을 요구합니다 — 플레이어 id로 쓸 익명 uid를 먼저 받아 옵니다 */
  function withUid(cb) {
    var n = net();
    var called = false;
    function once(uid, err) {
      if (called) return;
      called = true;
      if (uid) S.pid = uid;
      cb(uid || null, err);
    }
    if (!n || typeof n.ready !== 'function') { once(null, new Error('no-net-' + (n ? typeof n.ready : 'null'))); return; }
    n.ready().then(function (uid) { once(uid); }, function (e) { once(null, e); });
  }

  function setMsg(txt, bad) {
    var el = $('mMsg');
    el.textContent = txt || '';
    el.classList.toggle('msg--bad', !!bad);
  }

  function enterMulti() {
    show('scrMulti');
    $('mMenu').hidden = false;
    $('mRoom').hidden = true;
    setMsg('');
    $('mCode').value = '';
    if (!net() || !net().available()) {
      setMsg('인터넷이 연결되면 멀티를 할 수 있어요. (1인용은 지금도 돼요)', true);
    }
  }

  function renderPlayers(st) {
    var ul = $('mPlayers');
    if (!ul || !st || !st.players) return;
    var keys = Object.keys(st.players);
    ul.innerHTML = keys.map(function (k) {
      var p = st.players[k] || {};
      return '<li><span class="dot"></span><b>' + (k === S.pid ? '나' : (p.name || '상대')) + '</b>' +
        (p.isHost ? '<i class="tag">방장</i>' : '') + '</li>';
    }).join('') +
      (keys.length < 2 ? '<li><span class="dot" style="background:#3D3462;box-shadow:none"></span><b>상대 기다리는 중…</b></li>' : '');
    $('mStart').disabled = keys.length < 2;
  }

  function showRoomScreen(code) {
    $('mMenu').hidden = true;
    $('mRoom').hidden = false;
    $('mCodeBig').textContent = code || '';
    $('mStart').hidden = !S.isHost;
    $('mWait').hidden = !!S.isHost;
    setMsg('');
  }

  function createRoom() {
    if (!net() || !net().available()) { setMsg('지금은 연결이 안 돼 방을 만들 수 없어요', true); return; }
    leaveRoom(true);
    setMsg('방을 만드는 중…');
    withUid(function (uid) {
      if (!uid) { setMsg('실시간 로그인에 실패했어요. 연결을 확인하고 다시 해요.', true); return; }
      var HostRoom = net().HostRoom;
      var r = new HostRoom({
        pid: uid, name: '방장',
        onState: onRoomState,
        onLive: onLive
      });
      r.open().then(function (code) {
        S.room = r;
        S.isHost = true;
        S.pid = r.pid;
        showRoomScreen(code);
        renderPlayers(r.room);
        try { history.replaceState(null, '', '?room=' + code); } catch (e) { }
      }).catch(function (err) {
        var m = err && err.message;
        setMsg(m === 'firebase-unavailable' ? '지금은 멀티를 열 수 없어요 (연결 확인)'
          : m === 'auth-unavailable' ? '실시간 로그인에 실패했어요. 다시 해볼게요.'
            : '방을 만들지 못했어요. 다시 해볼게요.', true);
      });
    });
  }

  function joinRoom(code) {
    if (!net() || !net().available()) { setMsg('지금은 연결이 안 돼 참가할 수 없어요', true); return; }
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (code.length < 4) { setMsg('방 코드 4자리를 넣어 주세요', true); return; }
    leaveRoom(true);
    setMsg('방에 들어가는 중…');
    withUid(function (uid) {
      if (!uid) { setMsg('실시간 로그인에 실패했어요. 연결을 확인하고 다시 해요.', true); return; }
      var GuestRoom = net().GuestRoom;
      var g = new GuestRoom({
        pid: uid, name: '도전자', code: code,
        onState: onRoomState,
        onLive: onLive,
        onDenied: function () { setMsg('이미 게임이 시작된 방이에요', true); },
        onHostGone: function () {
          if (!S.started) toast('방장과 연결이 끊겼어요');
        }
      });
      g.join().then(function () {
        S.room = g;
        S.isHost = false;
        S.pid = g.pid;
        showRoomScreen(code);
        if (S.started && !S.over) publishLive();
      }).catch(function (err) {
        var m = err && err.message;
        setMsg(m === 'room-full' ? '이 방은 이미 두 명이에요'
          : m === 'room-not-found' ? '방을 찾지 못했어요. 코드를 확인해 주세요'
            : m === 'auth-unavailable' ? '실시간 로그인에 실패했어요. 다시 해볼게요.'
              : '들어가지 못했어요. 다시 해볼게요.', true);
      });
    });
  }

  function onRoomState(st) {
    if (!st) return;
    S.state = st;
    if (st.phase === 'closed') {
      toast('방장이 나갔어요');
      leaveRoom(true);
      show('scrHome');
      return;
    }
    if (st.phase === 'lobby') {
      renderPlayers(st);
      if (S.started) {
        S.started = false;
        S.myDone = false;
        S.over = false;
        S.resultShown = false;
        show('scrMulti');
        $('mRoom').hidden = false;
        $('mMenu').hidden = true;
        $('mCodeBig').textContent = st.code || '';
        $('mStart').hidden = !S.isHost;
        $('mWait').hidden = !!S.isHost;
        renderPlayers(st);
      }
      return;
    }
    if (st.phase === 'playing') {
      renderPlayers(st);
      if (!S.started) beginMatch(st);
      return;
    }
    if (st.phase === 'over' && st.result) {
      if (!S.resultShown) showMultiOver(st.result);
    }
  }

  function onLive(live) {
    live = live || {};
    var other = null;
    Object.keys(live).forEach(function (pid) { if (pid !== S.pid) other = live[pid]; });
    if (other) {
      S.rival = {
        stage: Math.max(1, other.stage || 1),
        lives: Math.max(0, other.lives == null ? LIVES : other.lives),
        cleared: other.cleared || 0,
        done: !!other.done
      };
    }
    if (S.mode === 'multi') {
      paint();
      if (S.spectating) updateSpectate();
    }
  }

  function beginMatch(st) {
    S.mode = 'multi';
    S.started = true;
    S.resultShown = false;
    S.over = false;
    S.myDone = false;
    S.spectating = false;
    S.order = (st.plan || []).map(function (p) { return p && p.id ? p.id : p; });
    S.idx = 0;
    S.lives = LIVES;
    S.cleared = 0;
    S.base = 0;
    S.t0 = 0;
    S.found = [];
    S.bad = [];
    S.busy = true;
    S.startAt = st.startAt || 0;
    show('scrPlay');
    paint();
    countdown(S.startAt);
  }

  function countdown(startAt) {
    var box = $('flash'), big = $('flashBig'), sub = $('flashSub');
    box.hidden = false;
    box.classList.add('flash--huge');
    sub.textContent = '같은 그림으로 동시에 시작해요';
    function tick() {
      var left = (startAt || serverNow()) - serverNow();
      if (left <= 0) {
        box.hidden = true;
        box.classList.remove('flash--huge');
        big.textContent = '';
        startStage();
        return;
      }
      var n = Math.ceil(left / 1000);
      big.textContent = n > 3 ? 'READY' : String(n);
      setTimeout(tick, 100);
    }
    tick();
  }

  function publishLive() {
    if (S.mode !== 'multi' || !S.room) return;
    S.room.setLive({
      stage: stageNo(),
      lives: S.lives,
      cleared: S.cleared,
      done: !!S.myDone,
      ms: Math.round(elapsed() * 1000),
      ts: Date.now()
    });
  }

  function hostStart() {
    if (!S.room || !S.isHost) return;
    var st = S.state || {};
    var players = st.players ? Object.keys(st.players) : [];
    if (players.length < 2) { setMsg('상대가 들어와야 시작할 수 있어요', true); return; }
    var plan = shuffle(SCENES.map(function (s) { return s.id; })).map(function (id) { return { id: id }; });
    S.room.start({ plan: plan });
  }

  function leaveRoom(silent) {
    if (S.room) {
      try {
        if (S.isHost) S.room.close(); else S.room.leave();
      } catch (e) { }
    }
    S.room = null;
    S.isHost = false;
    S.started = false;
    S.state = null;
    S.resultShown = false;
    S.mode = 'solo';
    if (!silent) {
      try { history.replaceState(null, '', location.pathname); } catch (e) { }
    }
  }

  function copyInvite() {
    var code = (S.state && S.state.code) || $('mCodeBig').textContent || '';
    var url = location.origin + location.pathname + '?room=' + code;
    function done() { toast('초대 링크를 복사했어요'); }
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = url;
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        done();
      } catch (e) { toast('링크: ' + url); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, fallback);
    } else fallback();
  }

  /* ───────── 세로 / 전체화면 ───────── */
  function maybeRotateHint() {
    var dismissed = false;
    try { dismissed = sessionStorage.getItem('sd.portraitOk') === '1'; } catch (e) { }
    var playing = $('scrPlay').classList.contains('is-on');
    $('rotateHint').hidden = !(playing && isPortrait() && !isForceLand() && !dismissed);
  }

  function setForceLand(on) {
    document.documentElement.classList.toggle('force-land', !!on);
    $('rotateHint').hidden = true;
    setTimeout(layout, 40);
  }

  function onResize() {
    layout();
    if ($('scrPlay').classList.contains('is-on')) maybeRotateHint();
  }

  function fsSupported() {
    var el = document.documentElement;
    return !!(el.requestFullscreen || el.webkitRequestFullscreen);
  }

  function toggleFs() {
    var d = document;
    var inFs = d.fullscreenElement || d.webkitFullscreenElement;
    if (inFs) {
      (d.exitFullscreen || d.webkitExitFullscreen || function () { }).call(d);
      return;
    }
    if (!fsSupported()) { toast('이 브라우저는 전체화면을 지원하지 않아요'); return; }
    var el = d.documentElement;
    try {
      var p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen();
      if (p && p.then) p.catch(function () { });
    } catch (e) { }
    try {
      if (screen.orientation && screen.orientation.lock) {
        var lp = screen.orientation.lock('landscape');
        if (lp && lp.catch) lp.catch(function () { });
      }
    } catch (e) { }
    setTimeout(layout, 250);
  }

  /* ───────── 이벤트 ───────── */
  function bindHit() {
    var pane = $('paneB'), down = null, moved = false;
    pane.addEventListener('pointerdown', function (e) {
      if (e.button && e.button !== 0) return;
      down = { x: e.clientX, y: e.clientY };
      moved = false;
    });
    pane.addEventListener('pointermove', function (e) {
      if (!down) return;
      if (Math.abs(e.clientX - down.x) > 12 || Math.abs(e.clientY - down.y) > 12) moved = true;
    });
    pane.addEventListener('pointerup', function (e) {
      var d = down;
      down = null;
      if (!d || moved) return;
      judge(localPoint($('imgB'), e.clientX, e.clientY));
    });
    pane.addEventListener('pointercancel', function () { down = null; });
    pane.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    $('paneA').addEventListener('contextmenu', function (e) { e.preventDefault(); });
    $('paneA').addEventListener('pointerdown', function (e) { e.preventDefault(); });
  }

  function exitPlay() {
    if (S.mode === 'multi') {
      if (!S.over && !confirm('지금 나가면 상대가 이긴 걸로 돼요. 나갈까요?')) return;
      leaveRoom();
      show('scrHome');
      renderBest();
      return;
    }
    if (!S.over && !confirm('지금 나가면 이번 도전은 끝나요. 나갈까요?')) return;
    S.over = true;
    S.busy = true;
    S.t0 = 0;
    show('scrHome');
    renderBest();
  }

  function bind() {
    bindHit();

    $('btnSolo').addEventListener('click', startSolo);
    $('btnMulti').addEventListener('click', enterMulti);
    $('fsHome').addEventListener('click', toggleFs);
    $('btnFs').addEventListener('click', toggleFs);
    $('btnExit').addEventListener('click', exitPlay);

    $('mBack').addEventListener('click', function () {
      leaveRoom();
      show('scrHome');
    });
    $('mCreate').addEventListener('click', createRoom);
    $('mJoin').addEventListener('click', function () { joinRoom($('mCode').value); });
    $('mCode').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') joinRoom($('mCode').value);
    });
    $('mCode').addEventListener('input', function () {
      this.value = this.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    });
    $('mCopy').addEventListener('click', copyInvite);
    $('mStart').addEventListener('click', hostStart);
    $('mLeave').addEventListener('click', function () {
      leaveRoom();
      show('scrMulti');
      $('mMenu').hidden = false;
      $('mRoom').hidden = true;
      setMsg('');
    });

    $('btnRetry').addEventListener('click', function () {
      if (S.mode === 'multi' && S.room) {
        if (S.isHost) S.room.rematch(); else S.room.send('rematch');
        S.resultShown = false;
        show('scrMulti');
        $('mRoom').hidden = false;
        $('mMenu').hidden = true;
        $('mCodeBig').textContent = (S.state && S.state.code) || '';
        $('mStart').hidden = !S.isHost;
        $('mWait').hidden = !!S.isHost;
        return;
      }
      startSolo();
    });
    $('btnOverHome').addEventListener('click', function () {
      if (S.mode === 'multi') {
        leaveRoom();
        show('scrHome');
      } else {
        show('scrHome');
        renderBest();
      }
    });

    $('btnForceLand').addEventListener('click', function () { setForceLand(true); });
    $('btnPortraitOk').addEventListener('click', function () {
      try { sessionStorage.setItem('sd.portraitOk', '1'); } catch (e) { }
      $('rotateHint').hidden = true;
      layout();
    });

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', function () { setTimeout(onResize, 140); });
    document.addEventListener('fullscreenchange', function () { setTimeout(layout, 120); });
    document.addEventListener('webkitfullscreenchange', function () { setTimeout(layout, 120); });
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });

    if (window.ResizeObserver) {
      try { new ResizeObserver(function () { layout(); }).observe($('board')); } catch (e) { }
    }

    setInterval(function () {
      if ($('scrPlay').classList.contains('is-on') && !S.over && S.t0) paintTime();
    }, 500);
  }

  /* ───────── 시작 ───────── */
  loadBest();
  if (net()) {
    net().ready().then(function (uid) { if (uid) { S.pid = uid; } }).catch(function () { });
  }
  bind();
  renderBest();
  show('scrHome');

  try {
    var q = new URLSearchParams(location.search).get('room');
    if (q && q.length === 4) {
      enterMulti();
      $('mCode').value = q.toUpperCase();
      joinRoom(q);
    }
  } catch (e) { }

  /* 테스트용 훅 */
  window.SD = {
    state: function () {
      return {
        mode: S.mode, stage: stageNo(), idx: S.idx, lives: S.lives, found: S.found.length,
        cleared: S.cleared, best: S.best, over: S.over, busy: S.busy, myDone: S.myDone,
        order: S.order.slice(0, 6), elapsed: Math.round(elapsed() * 10) / 10,
        rival: S.rival, pid: S.pid, room: S.state && S.state.code, phase: S.state && S.state.phase
      };
    },
    scene: function () {
      if (!S.cur) return null;
      return {
        id: S.cur.id, name: S.cur.name, ar: S.cur.ar,
        src: S.cur.src, alt: S.cur.alt,
        spots: S.cur.spots.map(function (s) { return { id: s.id, name: s.name, x: s.x, y: s.y, r: s.r }; })
      };
    },
    rects: function () {
      var r = function (el) { var b = el.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; };
      return {
        viewport: { w: window.innerWidth, h: window.innerHeight },
        dpr: window.devicePixelRatio,
        board: r($('board')), panel: r($('panel')),
        left: r($('frA')), right: r($('frB')),
        paneA: r($('paneA')), paneB: r($('paneB'))
      };
    },
    startSolo: startSolo,
    jump: function (n) {
      S.idx = Math.max(0, Math.min(TOTAL - 1, n | 0));
      S.found = []; S.bad = []; S.busy = true;
      startStage();
    },
    judge: judge,
    miss: function () { return judge({ x: 0.5, y: 0.02 }); },
    solve: function () {
      if (!S.cur || S.busy || S.over) return 0;
      var n = 0;
      S.cur.spots.forEach(function (sp) {
        if (S.found.some(function (f) { return f.id === sp.id; })) return;
        S.found.push(sp); n++;
      });
      paintMarks();
      if (S.found.length >= NEED) stageClear();
      return n;
    },
    hitSpot: function (i) {
      var sp = S.cur && S.cur.spots[i];
      return sp ? judge({ x: sp.x, y: sp.y }) : null;
    },
    setBest: function (n) { S.best = n | 0; saveBest(S.best); renderBest(); paint(); },
    layout: layout,
    forceLand: setForceLand,
    home: function () { show('scrHome'); renderBest(); },
    multi: {
      create: createRoom,
      join: joinRoom,
      start: hostStart,
      leave: function () { leaveRoom(); },
      code: function () { return (S.state && S.state.code) || ''; },
      state: function () { return S.state; }
    },
    mock: null
  };
})();
