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
  /* 강제 가로 회전은 '세로 화면 + force-land 클래스'일 때만.
     진짜 가로(전체화면·가로 잠금)에서는 CSS도 안 돌고 좌표도 그대로다 */
  function isForceLand() {
    return document.documentElement.classList.contains('force-land') && window.innerHeight > window.innerWidth;
  }
  function isPortrait() { return window.innerHeight > window.innerWidth; }
  function net() { return window.SDRoom || null; }
  function serverNow() { var n = net(); return n ? n.serverNow() : Date.now(); }

  var S = {
    mode: 'solo',
    order: [], idx: 0, lives: LIVES, found: [], bad: [],
    busy: true, over: false, t0: 0, base: 0, cleared: 0, best: 0,
    cur: null, curAr: 1.5,
    hints: 2, hint: null,
    pid: '', room: null, isHost: false, started: false, myDone: false,
    rival: { stage: 0, lives: LIVES, cleared: 0, done: false },
    startAt: 0, state: null, resultShown: false, spectating: false
  };
  var HINT_START = 2, HINT_MAX = 3;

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

  /* ───────── 배치: 두 그림이 남는 자리 없이 패널을 꽉 채운다 ─────────
     그림은 CSS(object-fit:fill)로 패널을 그대로 채우므로 여기서는
     정보 패널 폭과 가로/세로 배치만 정한다. */
  function isLandscapeLayout() {
    if (isForceLand()) return true;
    var board = $('board');
    var w = board ? board.clientWidth : 0, h = board ? board.clientHeight : 0;
    return w >= h;
  }

  function layout() {
    var board = $('board');
    if (!board) return;
    var bw = board.clientWidth, bh = board.clientHeight;
    if (!bw || !bh) return;
    var land = isLandscapeLayout();
    board.setAttribute('data-o', land ? 'land' : 'port');
    if (land) {
      /* 가운데 띠는 얇게 — 줄인 만큼 그림이 커진다 */
      var pw = Math.round(Math.min(58, Math.max(40, bw * 0.056)));
      document.documentElement.style.setProperty('--pw', pw + 'px');
    }
    ['a', 'b'].forEach(function (k) { clampZoom(k); applyZoom(k); });
    paintMarks();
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
    paintHint();
  }
  function paintTime() { $('pTime').textContent = mmss(elapsed()); }

  function paintHint() {
    var b = $('btnHint');
    if (!b) return;
    $('hintNum').textContent = S.hints > 0 ? S.hints : 0;
    b.disabled = S.hints <= 0 || !!S.hint || !S.cur || S.busy || S.over || S.myDone || S.spectating;
    b.title = S.hint ? '이번 판 힌트를 보는 중이에요'
      : (S.hints > 0 ? '힌트 ' + S.hints + '개 남음 (한 판에 ' + HINT_MAX + '개까지)' : '힌트를 다 썼어요');
  }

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

  /* ───────── 그림 그리기 ─────────
     그림을 패널에 맞춰 늘리므로(object-fit:fill) 좌표는 화면 픽셀 기준으로 그린다.
     x 는 그림 너비 비율, y 는 그림 너비 기준 비율(0~1/ar)이라
     화면에서는 cx = x*W, cy = y*ar*H 가 된다. 동그라미는 화면에서 정원으로 보이게 그린다. */
  function frameSize() {
    var fr = $('frB');
    var w = fr ? fr.clientWidth : 0, h = fr ? fr.clientHeight : 0;
    if (!w || !h) { var im = $('imgB'); w = im ? im.offsetWidth : 0; h = im ? im.offsetHeight : 0; }
    return { w: w || 1000, h: h || 667 };
  }

  /* 힌트 링은 양쪽 그림에 같이 그린다 — 어디가 다른지 바로 비교되게 */
  function hintSvg() {
    if (!S.hint || !S.cur) return '';
    var hs = S.cur.spots.filter(function (sp) { return sp.id === S.hint; })[0];
    if (!hs) return '';
    if ((S.found || []).some(function (f) { return f.id === S.hint; })) return '';
    var ar = S.curAr || 1.5, sz = frameSize(), W = sz.w, H = sz.h;
    var k = Math.min(W, H * ar) / 640;
    var hx = hs.x * W, hy = hs.y * ar * H;
    var hr = Math.max(hs.r * W * 1.45, 26 * k);
    return '<circle class="hintglow" cx="' + hx.toFixed(1) + '" cy="' + hy.toFixed(1) + '" r="' + (hr * 1.18).toFixed(1) + '" ' +
      'fill="#FFD24B" fill-opacity=".22" stroke="none"/>' +
      '<circle class="hintring" cx="' + hx.toFixed(1) + '" cy="' + hy.toFixed(1) + '" r="' + hr.toFixed(1) + '" ' +
      'fill="none" stroke="#FFD24B" stroke-width="' + (4.5 * k).toFixed(1) + '" ' +
      'stroke-dasharray="' + (9 * k).toFixed(1) + ' ' + (7 * k).toFixed(1) + '" stroke-linecap="round"/>';
  }

  function marksSvg(found, bad) {
    var ar = S.curAr || 1.5;
    var sz = frameSize();
    var W = sz.w, H = sz.h;
    var k = Math.min(W, H * ar) / 640;          /* 화면 크기에 따라 표식 굵기 조절 */
    var out = '';
    (found || []).forEach(function (sp, i) {
      var cx = sp.x * W, cy = sp.y * ar * H, r = Math.max(sp.r * W, 16 * k);
      out += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + r.toFixed(1) + '" ' +
        'fill="#49E3D0" fill-opacity=".14" stroke="#49E3D0" stroke-width="' + (4 * k).toFixed(1) + '"/>' +
        '<text x="' + cx.toFixed(1) + '" y="' + (cy + 7 * k).toFixed(1) + '" text-anchor="middle" ' +
        'font-size="' + (26 * k).toFixed(1) + '" font-weight="800" fill="#DFFFFA">' + (i + 1) + '</text>';
    });
    (bad || []).forEach(function (b) {
      var x = b.x * W, y = b.y * ar * H, d = 14 * k;
      out += '<path d="M' + (x - d).toFixed(1) + ' ' + (y - d).toFixed(1) + ' L' + (x + d).toFixed(1) + ' ' + (y + d).toFixed(1) +
        ' M' + (x + d).toFixed(1) + ' ' + (y - d).toFixed(1) + ' L' + (x - d).toFixed(1) + ' ' + (y + d).toFixed(1) + '" ' +
        'stroke="#FF5B5B" stroke-width="' + (7 * k).toFixed(1) + '" stroke-linecap="round" opacity=".95"/>';
    });
    return out;
  }

  function paintMarks() {
    var ring = hintSvg();
    var svg = marksSvg(S.found, S.bad);
    var sz = frameSize();
    var vb = '0 0 ' + sz.w + ' ' + sz.h;
    $('markA').setAttribute('viewBox', vb);
    $('markB').setAttribute('viewBox', vb);
    $('markA').innerHTML = ring;
    $('markB').innerHTML = ring + svg;
    var dots = '';
    for (var i = 0; i < NEED; i++) dots += '<i class="' + (i < S.found.length ? 'on' : '') + '"></i>';
    $('pDots').innerHTML = dots;
    paintHint();
  }

  /* ───────── 판 시작 ───────── */
  function startStage() {
    var scene = BY[S.order[S.idx]];
    if (!scene) { finishRun(true); return; }
    S.cur = scene;
    S.curAr = scene.ar || 1.5;
    S.found = [];
    S.bad = [];
    S.hint = null;
    S.busy = true;
    resetZoom('a'); resetZoom('b');
    S.t0 = 0;
    S.spectating = false;
    $('spectate').hidden = true;

    $('imgA').src = scene.src;
    $('imgB').src = scene.alt;
    $('imgA').alt = scene.name + ' 원본';
    $('imgB').alt = scene.name + ' 틀린 그림';
    $('markA').innerHTML = '';
    $('markB').innerHTML = '';
    $('flash').hidden = true;
    $('flash').classList.remove('flash--huge');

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
      paint();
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

  /* ───────── 확대 / 이동 (사진첩처럼) ─────────
     틀(.frame)은 그대로 두고 안쪽 .zoombox 만 translate+scale 한다.
     그림과 정답 마커가 같은 그룹이라 같이 움직이고, 좌표도 이 변환을 되돌려 계산한다. */
  var MAXS = 3.5;
  var Z = { a: { s: 1, tx: 0, ty: 0 }, b: { s: 1, tx: 0, ty: 0 } };

  function zoomBox(k) { return $(k === 'a' ? 'zbA' : 'zbB'); }
  function frameEl(k) { return $(k === 'a' ? 'frA' : 'frB'); }

  function applyZoom(k) {
    var z = Z[k], el = zoomBox(k);
    if (!el) return;
    var on = z.s > 1.0005 || z.tx || z.ty;
    el.style.transform = on
      ? 'translate(' + z.tx.toFixed(2) + 'px,' + z.ty.toFixed(2) + 'px) scale(' + z.s.toFixed(4) + ')'
      : '';
  }

  function clampZoom(k) {
    var z = Z[k], fr = frameEl(k);
    if (!fr) return;
    var W = fr.clientWidth || 1, H = fr.clientHeight || 1;
    z.s = Math.min(MAXS, Math.max(1, z.s));
    if (z.s <= 1.0005) { z.s = 1; z.tx = 0; z.ty = 0; return; }
    z.tx = Math.min(0, Math.max(W * (1 - z.s), z.tx));
    z.ty = Math.min(0, Math.max(H * (1 - z.s), z.ty));
  }

  function resetZoom(k) { Z[k].s = 1; Z[k].tx = 0; Z[k].ty = 0; applyZoom(k); }

  /* 화면 좌표 → 틀 안 좌표(변환 전 픽셀). 강제 회전 중이면 90° 되돌린다 */
  function toFrame(k, cx, cy) {
    var fr = frameEl(k);
    var r = fr.getBoundingClientRect();
    var W = fr.clientWidth || 1, H = fr.clientHeight || 1;
    var dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2);
    var lx = dx, ly = dy;
    if (isForceLand()) { lx = dy; ly = -dx; }
    return { x: lx + W / 2, y: ly + H / 2, W: W, H: H };
  }

  /* 화면 좌표 → 그림 좌표(x 는 너비 비율, y 는 너비 기준 비율 0~1/ar) */
  function paneLocal(k, cx, cy) {
    var f = toFrame(k, cx, cy), z = Z[k];
    var ix = (f.x - z.tx) / z.s, iy = (f.y - z.ty) / z.s;
    var ar = S.curAr || 1.5;
    return { x: ix / f.W, y: (iy / f.H) / ar };
  }

  /* 그림이 늘어나 있어도 좌표가 어긋나지 않게, y 는 그림 높이 기준으로 잡고
     그림 비율(ar)을 나눠 '그림 너비 기준' 좌표로 바꾼다. */
  function localPoint(img, cx, cy) { return paneLocal('b', cx, cy); }

  function bindPane(paneId, k, isHit) {
    var pane = $(paneId);
    if (!pane) return;
    var ptrs = {}, pinch = null, tap = null;

    function ids() { return Object.keys(ptrs); }

    function startPinch() {
      var p = ids().map(function (id) { return ptrs[id]; });
      var a = p[0], b = p[1];
      var d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      var mid = toFrame(k, (a.x + b.x) / 2, (a.y + b.y) / 2);
      pinch = { d: d, mid: { x: mid.x, y: mid.y } };
    }

    pane.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button) return;
      if (e.cancelable) e.preventDefault();
      try { pane.setPointerCapture(e.pointerId); } catch (err) { }
      ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
      var n = ids().length;
      if (n === 1) { tap = { x: e.clientX, y: e.clientY, moved: false }; pinch = null; }
      else { tap = null; if (n === 2) startPinch(); }
    });

    pane.addEventListener('pointermove', function (e) {
      var p = ptrs[e.pointerId];
      if (!p) return;
      var dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      var z = Z[k];
      var n = ids().length;

      if (n >= 2 && pinch) {
        var q = ids().map(function (id) { return ptrs[id]; });
        var a = q[0], b = q[1];
        var d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        var mid = toFrame(k, (a.x + b.x) / 2, (a.y + b.y) / 2);
        var s0 = z.s;
        z.s = Math.max(1, Math.min(MAXS, s0 * (d / pinch.d)));
        var ratio = z.s / s0;
        z.tx = mid.x - ratio * (pinch.mid.x - z.tx);
        z.ty = mid.y - ratio * (pinch.mid.y - z.ty);
        clampZoom(k); applyZoom(k);
        pinch.d = d; pinch.mid = { x: mid.x, y: mid.y };
        return;
      }

      if (n === 1 && tap) {
        if (Math.abs(e.clientX - tap.x) > 8 || Math.abs(e.clientY - tap.y) > 8) tap.moved = true;
        if (tap.moved && z.s > 1.0005) {
          var lx = dx, ly = dy;
          if (isForceLand()) { lx = dy; ly = -dx; }
          z.tx += lx; z.ty += ly;
          clampZoom(k); applyZoom(k);
        }
      }
    });

    function endPointer(e) {
      var had = ptrs[e.pointerId];
      delete ptrs[e.pointerId];
      try { pane.releasePointerCapture(e.pointerId); } catch (err) { }
      if (ids().length < 2) pinch = null;
      var t = tap;
      if (ids().length === 0) tap = null;
      return { had: !!had, tap: t };
    }

    pane.addEventListener('pointerup', function (e) {
      var r = endPointer(e);
      if (!r.had || ids().length) return;
      if (!r.tap || r.tap.moved) return;          /* 끌었거나 확대·이동 중이면 판정 안 함 */
      if (isHit) judge(paneLocal(k, e.clientX, e.clientY));
    });

    pane.addEventListener('pointercancel', function (e) { endPointer(e); });
    pane.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    pane.addEventListener('dragstart', function (e) { e.preventDefault(); });

    /* 마우스 휠로도 확대(데스크톱) */
    pane.addEventListener('wheel', function (e) {
      if (!e.ctrlKey && Math.abs(e.deltaY) < 2) return;
      e.preventDefault();
      var z = Z[k];
      var m = toFrame(k, e.clientX, e.clientY);
      var s0 = z.s;
      z.s = Math.max(1, Math.min(MAXS, s0 * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
      var ratio = z.s / s0;
      z.tx = m.x - ratio * (m.x - z.tx);
      z.ty = m.y - ratio * (m.y - z.ty);
      clampZoom(k); applyZoom(k);
    }, { passive: false });
  }

  function useHint() {
    if (!S.cur || S.busy || S.over || S.myDone || S.spectating) return false;
    if (S.hints <= 0) { toast('힌트를 다 썼어요'); return false; }
    if (S.hint) { toast('이번 판 힌트를 보고 있어요'); return false; }
    var left = S.cur.spots.filter(function (sp) {
      return !S.found.some(function (f) { return f.id === sp.id; });
    });
    if (!left.length) return false;
    var pick = left[Math.floor(Math.random() * left.length)];
    S.hints -= 1;
    S.hint = pick.id;
    buzz(14);
    paintMarks();
    paint();
    toast('힌트! 노란 링을 봐요 · ' + S.hints + '개 남았어요');
    return true;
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
      if (S.hint === hit.id) S.hint = null;
      buzz(18);
      paintMarks();
      paint();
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
      if (S.mode === 'solo') {
        if (window.TosiliParty) {
          window.TosiliParty.celebrate(TOTAL, {
            unit: '단계',
            note: '틀린 그림 ' + TOTAL + '판을 모두 통과했어요! 마지막 그림까지 완벽해요.',
            onNext: function () { finishRun(true); }
          });
        } else finishRun(true);
        return;
      }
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
    var advance = function () {
      S.idx += 1;
      /* 5판을 넘길 때마다 힌트 1개 (최대 3개) */
      if (S.idx > 0 && S.idx % 5 === 0 && S.hints < HINT_MAX) {
        S.hints = Math.min(HINT_MAX, S.hints + 1);
        toast('힌트 +1 💡');
        var hb = $('btnHint');
        if (hb) { hb.classList.remove('used'); void hb.offsetWidth; hb.classList.add('used'); }
      }
      startStage();
    };
    /* 혼자 하는 오락실 — 판을 깰 때마다 토실이 축하 파티 */
    if (S.mode !== 'multi' && window.TosiliParty) {
      window.TosiliParty.celebrate(S.idx + 1, {
        unit: '단계',
        note: '틀린 그림 ' + (S.idx + 1) + '판을 모두 찾았어요! 생명 ♥' + Math.max(0, S.lives) + ' 남았어요.',
        onNext: advance
      });
    } else {
      flash('STAGE ' + (S.idx + 1) + ' CLEAR', '다음 판…', 700, advance);
    }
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
    S.hints = HINT_START;
    S.hint = null;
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
    S.hints = HINT_START;
    S.hint = null;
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

  /* ───────── 세로 / 전체화면 ─────────
     세로로 들어도 위/아래로 그림을 쌓아 꽉 차게 보여 주므로 회전 안내는 띄우지 않는다 */
  function maybeRotateHint() {
    $('rotateHint').hidden = true;
  }

  function setForceLand(on) {
    document.documentElement.classList.toggle('force-land', !!on);
    $('rotateHint').hidden = true;
    setTimeout(layout, 40);
  }

  function onResize() {
    if (window.innerWidth > window.innerHeight) document.documentElement.classList.remove('force-land');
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
    setTimeout(function () {
      /* 실제로 가로가 됐으면 CSS 회전은 꺼 둔다(이중 회전 방지) */
      if (window.innerWidth > window.innerHeight) document.documentElement.classList.remove('force-land');
      layout();
    }, 250);
    setTimeout(layout, 600);
  }

  /* ───────── 이벤트 ───────── */
  function bindHit() {
    bindPane('paneA', 'a', false);
    bindPane('paneB', 'b', true);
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
    $('btnHint').addEventListener('click', function (e) { e.preventDefault(); useHint(); });

    /* 메인·게임존 바로가기 — 전체화면이면 먼저 벗어난다 */
    Array.prototype.forEach.call(document.querySelectorAll('[data-nav]'), function (a) {
      a.addEventListener('click', function () {
        var d = document;
        var fs = d.fullscreenElement || d.webkitFullscreenElement;
        if (fs && (d.exitFullscreen || d.webkitExitFullscreen)) {
          try { (d.exitFullscreen || d.webkitExitFullscreen).call(d); } catch (err) { }
        }
      });
    });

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
        rival: S.rival, pid: S.pid, room: S.state && S.state.code, phase: S.state && S.state.phase,
        hints: S.hints, hint: S.hint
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
    hints: function () { return { left: S.hints, showing: S.hint }; },
    setHints: function (n) { S.hints = n | 0; paint(); },
    useHint: useHint,
    zoom: function () {
      return {
        a: { s: Z.a.s, tx: Z.a.tx, ty: Z.a.ty },
        b: { s: Z.b.s, tx: Z.b.tx, ty: Z.b.ty }
      };
    },
    zoomTo: function (k, s, tx, ty) {
      Z[k].s = s; Z[k].tx = tx || 0; Z[k].ty = ty || 0;
      clampZoom(k); applyZoom(k);
      return Z[k];
    },
    paneLocal: function (k, cx, cy) { return paneLocal(k, cx, cy); },
    /* 지금 변환 상태에서 그 정답이 화면 어디에 있는지 (검증용) */
    spotScreen: function (k, idx) {
      var sp = S.cur && S.cur.spots[idx];
      if (!sp) return null;
      var fr = frameEl(k), r = fr.getBoundingClientRect();
      var W = fr.clientWidth || 1, H = fr.clientHeight || 1, ar = S.curAr || 1.5;
      var z = Z[k];
      var lx = z.tx + z.s * sp.x * W - W / 2;
      var ly = z.ty + z.s * sp.y * ar * H - H / 2;
      var sx = lx, sy = ly;
      if (isForceLand()) { sx = -ly; sy = lx; }
      return { x: r.left + r.width / 2 + sx, y: r.top + r.height / 2 + sy };
    },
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
