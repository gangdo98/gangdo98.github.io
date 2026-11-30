/* 그냥 틀린그림찾기 — 원본/틀린 그림을 나란히 놓고 다른 5곳 찾기
   · 50장을 한 번 섞은 순서(seq)로 진행하고, 통과한 그림은 done 에 남겨 다음에 이어서 한다.
   · 진행은 localStorage + Firebase(tosil_story/spotdiff/progress/family) 두 곳에 저장한다. */
(function () {
  'use strict';

  var SCENES = window.FD_SCENES || [];
  var BY = {};
  SCENES.forEach(function (s) { BY[s.id] = s; });
  var KEY = 'sd.progress.v1';
  var LIMIT = 5;

  function $(id) { return document.getElementById(id); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function mmss(sec) { sec = Math.max(0, Math.round(sec)); return pad2(Math.floor(sec / 60)) + ':' + pad2(sec % 60); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; }
  }

  var App = {
    P: { v: 1, seq: [], done: {}, updatedAt: 0 },
    cur: null,
    tick: null,
    toastT: null,
    syncOn: false
  };

  /* ───────── 진행 데이터 ───────── */
  function allIds() { return SCENES.map(function (s) { return s.id; }); }

  function sanitize(p) {
    var out = { v: 1, seq: [], done: {}, updatedAt: 0 };
    if (!p || typeof p !== 'object') return out;
    var ids = allIds();
    var seen = {};
    (Array.isArray(p.seq) ? p.seq : []).forEach(function (id) {
      if (BY[id] && !seen[id]) { out.seq.push(id); seen[id] = 1; }
    });
    ids.forEach(function (id) { if (!seen[id]) { out.seq.push(id); seen[id] = 1; } });   /* 새 그림은 뒤에 */
    if (!Array.isArray(p.seq)) out.seq = shuffle(out.seq);
    var done = p.done && typeof p.done === 'object' ? p.done : {};
    Object.keys(done).forEach(function (id) {
      if (!BY[id]) return;
      var d = done[id] || {};
      out.done[id] = { t: Math.max(1, Math.round(+d.t || 0)), m: Math.max(0, Math.round(+d.m || 0)),
                       s: Math.min(3, Math.max(1, Math.round(+d.s || 1))), at: +d.at || 0 };
    });
    out.updatedAt = +p.updatedAt || 0;
    return out;
  }

  function countDone(p) { return Object.keys(p.done || {}).length; }
  function sumStars(p) {
    return Object.keys(p.done || {}).reduce(function (a, k) { return a + (p.done[k].s || 1); }, 0);
  }

  function load() {
    var raw = store(KEY);
    var p = null;
    try { p = raw ? JSON.parse(raw) : null; } catch (e) { p = null; }
    App.P = sanitize(p);
    if (!p || !Array.isArray(p.seq)) {
      App.P.seq = shuffle(allIds());
      App.P.updatedAt = Date.now();
      save(false);
    }
  }

  function save(push) {
    App.P.updatedAt = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(App.P)); } catch (e) { }
    if (push !== false) pushRemote();
  }

  var pushT = null;
  function pushRemote() {
    if (!window.SDNet || !window.SDNet.available()) return;
    clearTimeout(pushT);
    pushT = setTimeout(function () {
      window.SDNet.push(App.P).then(function (ok) {
        if (!ok) setSync('이 폰에만 저장 중이에요');
      });
    }, 400);
  }

  /* 더 많이 통과한 쪽을 남긴다 */
  function mergeRemote(remote) {
    if (!remote) { pushRemote(); return false; }
    var r = sanitize(remote);
    var mine = countDone(App.P), theirs = countDone(r);
    if (theirs > mine || (theirs === mine && r.updatedAt > App.P.updatedAt)) {
      App.P = r;
      try { localStorage.setItem(KEY, JSON.stringify(App.P)); } catch (e) { }
      return true;
    }
    if (mine > theirs) pushRemote();
    return false;
  }

  function setSync(txt) { if ($('syncLine')) $('syncLine').textContent = txt; }

  /* ───────── 화면 ───────── */
  function show(id) {
    ['scrHome', 'scrPlay', 'scrClear', 'scrAll'].forEach(function (s) {
      $(s).classList.toggle('is-on', s === id);
    });
  }

  function stars(n) { return '★★★☆☆☆'.slice(3 - n, 6 - n); }

  function renderHome() {
    var p = App.P, n = countDone(p), total = SCENES.length;
    $('progNum').textContent = n + ' / ' + total;
    $('progPct').textContent = Math.round(n / total * 100) + '%';
    $('progFill').style.width = (n / total * 100) + '%';
    var nextId = nextSceneId();
    $('progDots').innerHTML = p.seq.map(function (id) {
      var cls = p.done[id] ? 'on' : (id === nextId ? 'now' : '');
      return '<span class="' + cls + '"></span>';
    }).join('');
    $('btnResume').textContent = n === 0 ? '첫 그림 시작' : (n >= total ? '다시 보기' : '이어서 하기 · ' + (n + 1) + '번째');
    $('btnRestart').hidden = n === 0;
    $('starLine').textContent = n ? ('별 ' + sumStars(p) + ' / ' + (total * 3) + '개') : '';
    setSync(App.syncOn ? '두 폰 진행이 함께 저장돼요' : '이 폰에 저장돼요');
  }

  function nextSceneId() {
    var p = App.P;
    for (var i = 0; i < p.seq.length; i++) if (!p.done[p.seq[i]]) return p.seq[i];
    return null;
  }

  /* ───────── 라운드 ───────── */
  function startRound(id) {
    var scene = BY[id];
    if (!scene) return;
    id = id || nextSceneId();
    scene = BY[id];
    if (!scene) { renderAll(); return; }
    var roundNo = App.P.seq.indexOf(id) + 1;

    App.cur = { id: id, scene: scene, found: [], bad: [], mistakes: 0, t0: 0, done: false, roundNo: roundNo };
    $('hdRound').textContent = roundNo + '번째 그림';
    $('hdScene').textContent = scene.name;
    $('hdTimer').textContent = '00:00';
    $('hdFound').textContent = '0/5';
    $('hdHint').textContent = '두 그림을 비교해 다른 5곳을 눌러요';
    [$('inA'), $('inB')].forEach(function (el) { el.style.setProperty('--ar', scene.ar); });
    var vb = '0 0 1000 ' + (1000 / scene.ar).toFixed(1);
    $('markA').setAttribute('viewBox', vb); $('markB').setAttribute('viewBox', vb);
    $('markA').innerHTML = ''; $('markB').innerHTML = '';
    $('imgA').src = scene.src; $('imgB').src = scene.alt;
    $('imgA').alt = scene.name + ' 원본';
    $('imgB').alt = scene.name + ' 틀린 그림';
    paintDots();
    show('scrPlay');
    layoutStage();

    /* 두 장이 다 뜬 뒤에 시작 */
    var left = 2, t0 = 0;
    function ready() {
      if (--left > 0) return;
      App.cur.t0 = performance.now();
      layoutStage();
    }
    [$('imgA'), $('imgB')].forEach(function (im) {
      if (im.complete && im.naturalWidth) { ready(); return; }
      im.onload = ready;
      im.onerror = ready;
    });

    maybeRotateHint();
  }

  function paintDots() {
    var found = App.cur ? App.cur.found.length : 0;
    $('findDots').innerHTML = Array.apply(null, Array(LIMIT)).map(function (_, i) {
      return '<span class="' + (i < found ? 'on' : '') + '"></span>';
    }).join('');
  }

  function marksSvg(found, bad) {
    var out = '';
    (found || []).forEach(function (sp, i) {
      var cx = sp.x * 1000, cy = sp.y * 1000, r = Math.max(sp.r * 1000, 26);
      out += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + r.toFixed(1) + '" ' +
        'fill="#2F7F68" fill-opacity=".16" stroke="#1F6B57" stroke-width="6"/>' +
        '<text x="' + cx.toFixed(1) + '" y="' + (cy + 10).toFixed(1) + '" text-anchor="middle" ' +
        'font-size="30" font-weight="800" fill="#14503F">' + (i + 1) + '</text>';
    });
    (bad || []).forEach(function (b) {
      var x = b.x * 1000, y = b.y * 1000;
      out += '<path d="M' + (x - 16) + ' ' + (y - 16) + ' L' + (x + 16) + ' ' + (y + 16) +
        ' M' + (x + 16) + ' ' + (y - 16) + ' L' + (x - 16) + ' ' + (y + 16) + '" ' +
        'stroke="#C9553F" stroke-width="8" stroke-linecap="round" opacity=".92"/>';
    });
    return out;
  }

  function paintMarks() {
    if (!App.cur) return;
    var svg = marksSvg(App.cur.found, App.cur.bad);
    $('markA').innerHTML = svg;
    $('markB').innerHTML = svg;
    $('hdFound').textContent = App.cur.found.length + '/5';
    paintDots();
  }

  /* 화면에 실제로 그려진 그림 크기에 맞춘다 (탭 좌표 계산에도 씀) */
  function layoutStage() {
    var scene = App.cur && App.cur.scene;
    var ar = scene ? scene.ar : 1.5;
    [$('inA'), $('inB')].forEach(function (el) {
      var pane = el.parentElement;
      var pw = pane.clientWidth - 2, ph = pane.clientHeight - 2;
      if (pw <= 0 || ph <= 0) return;
      var w = Math.min(pw, ph * ar), h = w / ar;
      if (h > ph) { h = ph; w = h * ar; }
      el.style.width = Math.round(w) + 'px';
      el.style.height = Math.round(h) + 'px';
    });
  }

  /* 탭 지점 → 그림 안 좌표 (그림 너비 기준 0~1). 강제 가로 회전도 풀어서 계산 */
  function localPoint(img, clientX, clientY) {
    var r = img.getBoundingClientRect();
    var W = img.offsetWidth || 1, H = img.offsetHeight || 1;
    var dx = clientX - (r.left + r.width / 2);
    var dy = clientY - (r.top + r.height / 2);
    var lx = dx, ly = dy;
    if (document.documentElement.classList.contains('force-land')) { lx = dy; ly = -dx; }
    return { x: (lx + W / 2) / W, y: (ly + H / 2) / W };
  }

  function onTap(paneImg, clientX, clientY) {
    var cur = App.cur;
    if (!cur || cur.done || !cur.t0) return;
    var p = localPoint(paneImg, clientX, clientY);
    if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1 / cur.scene.ar) return;
    var hit = null;
    cur.scene.spots.forEach(function (sp) {
      if (cur.found.some(function (f) { return f.id === sp.id; })) return;
      if (Math.hypot(p.x - sp.x, p.y - sp.y) <= sp.r * 1.15) hit = sp;
    });
    if (hit) {
      cur.found.push(hit);
      if (navigator.vibrate) { try { navigator.vibrate(18); } catch (e) { } }
      paintMarks();
      if (cur.found.length >= LIMIT) finish(true);
    } else {
      cur.mistakes += 1;
      var mark = { x: p.x, y: p.y };
      cur.bad.push(mark);
      paintMarks();
      if (navigator.vibrate) { try { navigator.vibrate([6, 30, 6]); } catch (e) { } }
      setTimeout(function () {
        if (!App.cur) return;
        App.cur.bad = App.cur.bad.filter(function (b) { return b !== mark; });
        if (App.cur === cur) paintMarks();
      }, 900);
    }
  }

  function starsFor(t, m) {
    if (t <= 75 && m <= 2) return 3;
    if (t <= 150 && m <= 5) return 2;
    return 1;
  }

  function finish(cleared) {
    var cur = App.cur;
    if (!cur || cur.done) return;
    cur.done = true;
    var t = (performance.now() - cur.t0) / 1000;
    var st = starsFor(t, cur.mistakes);
    App.P.done[cur.id] = { t: Math.round(t), m: cur.mistakes, s: st, at: Date.now() };
    save(true);

    $('clKicker').textContent = cur.roundNo + '번째 그림 통과!';
    $('clStars').textContent = stars(st);
    $('clMeta').textContent = mmss(t) + ' · 실수 ' + cur.mistakes + '번 · ' +
      cur.scene.name + ' · 통과 ' + countDone(App.P) + '/' + SCENES.length;
    $('clAnswers').innerHTML = cur.scene.spots.map(function (sp, i) {
      return '<p><b>' + (i + 1) + '. ' + esc(sp.name) + '</b> — ' + esc(sp.desc) + '</p>';
    }).join('');
    $('btnNext').textContent = nextSceneId() ? '다음 그림' : '결과 보기';
    show('scrClear');
  }

  function renderAll() {
    var n = countDone(App.P);
    var totalT = Object.keys(App.P.done).reduce(function (a, k) { return a + App.P.done[k].t; }, 0);
    $('allMeta').textContent = '통과 ' + n + ' / ' + SCENES.length + ' · 별 ' + sumStars(App.P) + ' / ' + (SCENES.length * 3) +
      ' · 걸린 시간 ' + mmss(totalT);
    show('scrAll');
  }

  /* ───────── 세로 → 가로 안내 ───────── */
  function isPortrait() { return window.innerHeight > window.innerWidth; }

  function applyOrientation() {
    var force = document.documentElement.classList.contains('force-land');
    var portrait = isPortrait() && !force;
    document.body.classList.toggle('portrait', portrait);
    var playing = $('scrPlay').classList.contains('is-on');
    if (playing) layoutStage();
    if (!playing) $('rotateHint').hidden = true;
    $('rotBtn').style.opacity = (isPortrait() || force) ? '1' : '.45';
  }

  function maybeRotateHint() {
    var dismissed = false;
    try { dismissed = sessionStorage.getItem('sd.portraitOk') === '1'; } catch (e) { }
    if (isPortrait() && !document.documentElement.classList.contains('force-land') && !dismissed) {
      $('rotateHint').hidden = false;
    } else {
      $('rotateHint').hidden = true;
    }
  }

  function setForceLand(on) {
    document.documentElement.classList.toggle('force-land', !!on);
    $('rotateHint').hidden = true;
    applyOrientation();
    setTimeout(layoutStage, 30);
  }

  function toast(msg) {
    var el = $('toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(App.toastT);
    App.toastT = setTimeout(function () { el.hidden = true; }, 1700);
  }

  /* ───────── 이벤트 ───────── */
  function bindPane(paneId, imgId) {
    var pane = $(paneId), img = $(imgId), down = null, moved = false;
    pane.addEventListener('pointerdown', function (e) { down = { x: e.clientX, y: e.clientY }; moved = false; });
    pane.addEventListener('pointermove', function (e) {
      if (!down) return;
      if (Math.abs(e.clientX - down.x) > 12 || Math.abs(e.clientY - down.y) > 12) moved = true;
    });
    pane.addEventListener('pointerup', function (e) {
      var d = down; down = null;
      if (!d || moved) return;
      onTap(img, e.clientX, e.clientY);
    });
    pane.addEventListener('pointercancel', function () { down = null; });
    pane.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  function bind() {
    bindPane('paneA', 'imgA');
    bindPane('paneB', 'imgB');

    $('btnResume').addEventListener('click', function () {
      var id = nextSceneId();
      if (!id) { renderAll(); return; }
      startRound(id);
    });
    $('btnRestart').addEventListener('click', function () {
      if (!confirm('통과 기록을 지우고 처음부터 다시 할까요?' + (App.syncOn ? '\n(두 폰 기록이 함께 지워져요)' : ''))) return;
      reset();
      toast('처음부터 다시 시작해요');
    });
    $('btnAllReset').addEventListener('click', function () {
      if (!confirm('통과 기록을 지우고 처음부터 다시 할까요?')) return;
      reset(); renderHome(); show('scrHome');
    });
    $('btnNext').addEventListener('click', function () {
      var id = nextSceneId();
      if (!id) { renderAll(); return; }
      startRound(id);
    });
    $('btnHome').addEventListener('click', function () { App.cur = null; renderHome(); show('scrHome'); });
    $('btnAllHome').addEventListener('click', function () { renderHome(); show('scrHome'); });
    $('btnSkip').addEventListener('click', function () {
      if (!App.cur) return;
      var id = App.cur.id;
      App.P.seq = App.P.seq.filter(function (x) { return x !== id; }).concat([id]);
      save(true);
      App.cur = null;
      var next = nextSceneId();
      if (!next) { renderAll(); return; }
      startRound(next);
      toast('이 그림은 맨 뒤로 미뤄 뒀어요');
    });

    $('btnForceLand').addEventListener('click', function () { setForceLand(true); });
    $('btnPortraitOk').addEventListener('click', function () {
      try { sessionStorage.setItem('sd.portraitOk', '1'); } catch (e) { }
      $('rotateHint').hidden = true;
      applyOrientation();
    });
    $('rotBtn').addEventListener('click', function () {
      var on = document.documentElement.classList.contains('force-land');
      if (!on && !isPortrait()) { toast('이미 가로 화면이에요'); return; }
      setForceLand(!on);
    });

    $('guideBtn').addEventListener('click', function () { $('guideModal').hidden = false; });
    $('guideClose').addEventListener('click', function () { $('guideModal').hidden = true; });
    $('guideModal').addEventListener('click', function (e) { if (e.target === $('guideModal')) $('guideModal').hidden = true; });

    window.addEventListener('resize', function () { applyOrientation(); });
    window.addEventListener('orientationchange', function () { setTimeout(applyOrientation, 120); });
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });

    setInterval(function () {
      var cur = App.cur;
      if (!cur || cur.done || !cur.t0) return;
      $('hdTimer').textContent = mmss((performance.now() - cur.t0) / 1000);
    }, 250);
  }

  function reset() {
    App.P = { v: 1, seq: shuffle(allIds()), done: {}, updatedAt: Date.now() };
    App.cur = null;
    save(true);
    renderHome();
  }

  /* ───────── 시작 ───────── */
  load();
  bind();
  renderHome();
  show('scrHome');
  applyOrientation();

  if (window.SDNet && window.SDNet.available()) {
    App.syncOn = true;
    window.SDNet.pull().then(function (remote) {
      if (mergeRemote(remote)) { renderHome(); }
      setSync('두 폰 진행이 함께 저장돼요');
    });
    window.SDNet.watch(function (remote) {
      if (!remote) return;
      if (countDone(remote) > countDone(App.P) && !$('scrPlay').classList.contains('is-on')) {
        if (mergeRemote(remote)) { renderHome(); toast('다른 폰에서 이어서 했어요'); }
      }
    });
  }

  /* 테스트용 (브라우저 점검) */
  window.SD = {
    state: function () { return App.P; },
    cur: function () { return App.cur && { id: App.cur.id, found: App.cur.found.length, scene: App.cur.scene.name }; },
    spots: function () { return App.cur ? App.cur.scene.spots : []; },
    start: startRound,
    next: nextSceneId,
    home: function () { renderHome(); show('scrHome'); },
    tap: function (nx, ny) {
      if (!App.cur) return null;
      var hit = null;
      App.cur.scene.spots.forEach(function (sp) {
        if (App.cur.found.some(function (f) { return f.id === sp.id; })) return;
        if (Math.hypot(nx - sp.x, ny - sp.y) <= sp.r * 1.15) hit = sp;
      });
      if (hit) { App.cur.found.push(hit); paintMarks(); if (App.cur.found.length >= LIMIT) finish(true); }
      else { App.cur.mistakes += 1; paintMarks(); }
      return hit ? hit.name : null;
    },
    solve: function () {
      if (!App.cur) return;
      App.cur.scene.spots.forEach(function (sp) { if (!App.cur.found.some(function (f) { return f.id === sp.id; })) App.cur.found.push(sp); });
      paintMarks(); finish(true);
    },
    reset: reset,
    layout: layoutStage,
    forceLand: setForceLand
  };
})();
