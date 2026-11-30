/* 유배지 달라진 그림 찾기 — 게임 진행
   3분 관찰 → 10초 암전 → 2분 마킹(5번) → 3라운드 합산 15점 */
(function () {
  'use strict';

  var SCENES = window.FD.scenes;
  var T = { observe: 180, dark: 10, play: 120 };
  var LIMIT = 5;

  function $(id) { return document.getElementById(id); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function mmss(sec) { return pad(Math.floor(sec / 60)) + ':' + pad(sec % 60); }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  var state = {
    mode: 'solo',
    names: ['토실빠', '토실맘'],
    turn: 0,
    runs: [],
    log: [[], []],
    phase: 'idle'
  };

  var cur = {
    scene: null, spots: [], variant: {}, marks: [], found: 0,
    deadline: 0, timer: null, left: 0, downX: null, downY: null, moved: false, busy: false
  };

  /* ───────── 그림 ───────── */
  function artSvg(scene, variant, extra, label) {
    return '<svg viewBox="0 0 1200 750" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' +
      label + '">' + scene.draw(variant || {}) + (extra || '') + '</svg>';
  }

  function markIcon(x, y, num, kind) {
    if (kind === 'wrong') {
      return '<g class="mk"><circle cx="' + x + '" cy="' + y + '" r="19" fill="#C9553F" fill-opacity=".16" stroke="#C9553F" stroke-width="5"/>' +
        '<path d="M' + (x - 8) + ' ' + (y - 8) + ' L' + (x + 8) + ' ' + (y + 8) + ' M' + (x + 8) + ' ' + (y - 8) + ' L' + (x - 8) + ' ' + (y + 8) + '" stroke="#C9553F" stroke-width="5" stroke-linecap="round"/></g>';
    }
    var miss = kind === 'miss';
    return '<g class="mk"><circle cx="' + x + '" cy="' + y + '" r="29" fill="' + (miss ? '#FFFDF8' : '#2F7F68') + '" fill-opacity="' + (miss ? '.35' : '.18') + '"' +
      ' stroke="' + (miss ? '#8A8377' : '#1F6B57') + '" stroke-width="5.5"' + (miss ? ' stroke-dasharray="7 6"' : '') + '/>' +
      '<text x="' + x + '" y="' + (y + 8) + '" text-anchor="middle" font-size="26" fill="' + (miss ? '#6B6455' : '#1F6B57') + '">' + num + '</text></g>';
  }

  function localMarks() {
    var out = '';
    var n = 0;
    cur.marks.forEach(function (m) {
      if (m.ok) { n++; out += markIcon(m.x, m.y, n, 'ok'); }
      else out += markIcon(m.x, m.y, 0, 'wrong');
    });
    return out;
  }

  /* ───────── 화면 ───────── */
  function show(id) {
    ['scrIntro', 'scrPlay', 'scrRound', 'scrPass', 'scrFinal'].forEach(function (s) {
      $(s).classList.toggle('is-on', s === id);
    });
    window.scrollTo(0, 0);
  }

  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.hidden = true; }, 1600);
  }

  /* ───────── 준비 ───────── */
  function makeRun() {
    return shuffle(SCENES).map(function (scene) {
      var spots = shuffle(scene.spots).slice(0, LIMIT);
      return { scene: scene, spots: spots };
    });
  }

  function startGame() {
    state.turn = 0;
    state.log = [[], []];
    state.runs = [makeRun(), makeRun()];
    state.idx = 0;
    beginRound();
  }

  function beginRound() {
    var run = state.runs[state.turn];
    var r = run[state.idx];
    cur.scene = r.scene;
    cur.spots = r.spots;
    cur.variant = {};
    cur.marks = [];
    cur.found = 0;
    cur.busy = false;
    r.spots.forEach(function (sp) { cur.variant[sp.id] = true; });

    $('hdRound').textContent = (state.idx + 1) + '라운드';
    $('hdWho').textContent = state.mode === 'duo' ? state.names[state.turn] : '혼자 하기';
    $('hdWho').hidden = state.mode !== 'duo';
    $('hdHint').textContent = r.scene.name + ' — 원본을 3분 동안 꼼꼼히 외워 주세요';
    $('hdDots').innerHTML = '';
    $('barPlay').hidden = true;
    $('bar').hidden = false;
    $('skipBtn').textContent = '바로 문제 풀기';
    $('scrPlay').classList.remove('is-zoom');
    $('zoomBtn').textContent = '🔍 크게 보기';
    setZoom(false);
    show('scrPlay');
    paintStageOriginal();
    startObserve();
  }

  function paintStageOriginal() {
    $('stageFrame').innerHTML = artSvg(cur.scene, null, '', cur.scene.name + ' 원본 그림');
  }

  function paintStageProblem() {
    $('stageFrame').innerHTML = artSvg(cur.scene, cur.variant, '<g id="mkLayer"></g>', cur.scene.name + ' 문제 그림');
    repaintMarks();
  }

  function repaintMarks() {
    var layer = $('mkLayer');
    if (layer) layer.innerHTML = localMarks();
    paintMarksUI();
  }

  /* ───────── 타이머 ───────── */
  function stopTimer() {
    if (cur.timer) { clearInterval(cur.timer); cur.timer = null; }
  }
  function startTimer(sec, onEnd, onTick) {
    stopTimer();
    cur.deadline = Date.now() + sec * 1000;
    cur.left = sec;
    (onTick || paintTimer)(sec);
    cur.timer = setInterval(function () {
      var left = Math.max(0, Math.ceil((cur.deadline - Date.now()) / 1000));
      cur.left = left;
      (onTick || paintTimer)(left);
      if (left <= 0) { stopTimer(); onEnd(); }
    }, 200);
  }
  function paintTimer(left) {
    var el = $('hdTimer');
    el.textContent = mmss(left);
    el.classList.toggle('is-warn', left <= 30 && left > 10);
    el.classList.toggle('is-danger', left <= 10);
  }

  /* ───────── 1) 관찰 ───────── */
  function startObserve() {
    state.phase = 'observe';
    $('barPlay').hidden = true;
    $('bar').hidden = false;
    $('hdHint').textContent = cur.scene.name + ' — 원본을 3분 동안 꼼꼼히 외워 주세요';
    startTimer(T.observe, function () { startDark(); });
  }

  function startDark() {
    state.phase = 'dark';
    stopTimer();
    $('bar').hidden = true;
    $('barPlay').hidden = true;
    $('hdTimer').textContent = '00:10';
    $('hdTimer').className = 'hd__timer is-danger';
    $('hdHint').textContent = '화면이 잠깐 꺼져요. 곧 다른 그림이 나옵니다';
    var cover = $('stageCover');
    cover.hidden = false;
    var onTick = function (left) {
      $('coverNum').textContent = left > 0 ? left : 1;
      $('coverNum').style.animation = 'none';
      void $('coverNum').offsetWidth;
      $('coverNum').style.animation = '';
      $('hdTimer').textContent = mmss(left);
      if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { } }
    };
    startTimer(T.dark, function () {
      cover.hidden = true;
      startMark();
    }, onTick);
  }

  /* ───────── 2) 마킹 ───────── */
  function startMark() {
    state.phase = 'mark';
    $('stageCover').hidden = true;
    paintStageProblem();
    $('bar').hidden = true;
    $('barPlay').hidden = false;
    $('hdHint').textContent = '달라진 5곳을 눌러 표시하세요 · 마킹은 5번까지';
    $('undoBtn').disabled = true;
    paintMarksUI();
    startTimer(T.play, function () { endRound('time'); });
    if (navigator.vibrate) { try { navigator.vibrate([12, 60, 12]); } catch (e) { } }
  }

  function paintMarksUI() {
    var foundN = cur.found;
    var wrongN = cur.marks.length - cur.found;
    var empty = LIMIT - cur.marks.length;
    var h = '';
    for (var i = 0; i < foundN; i++) h += '<i class="on"></i>';
    for (var j = 0; j < wrongN; j++) h += '<i class="used"></i>';
    for (var k = 0; k < empty; k++) h += '<i></i>';
    $('hdDots').innerHTML = h;
    var left = LIMIT - cur.marks.length;
    var el = $('barMarks');
    el.textContent = foundN + '곳 찾음 · ' + left + '번 남음';
    el.classList.toggle('is-done', foundN >= LIMIT);
    $('undoBtn').disabled = cur.marks.length === 0;
  }

  function svgPoint(ev) {
    var svg = $('stageFrame').querySelector('svg');
    if (!svg || !svg.getScreenCTM) return null;
    var pt = svg.createSVGPoint();
    pt.x = ev.clientX; pt.y = ev.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  }

  function handleTap(x, y) {
    if (state.phase !== 'mark' || cur.busy) return;
    if (cur.marks.length >= LIMIT) return;

    /* 이미 찾은 곳을 다시 누르면 알려 주기만 */
    for (var i = 0; i < cur.marks.length; i++) {
      var m = cur.marks[i];
      if (m.ok && Math.hypot(x - m.spot.x, y - m.spot.y) <= m.spot.r + 6) {
        toast('이미 찾은 곳이에요');
        return;
      }
    }

    var hit = null, best = 1e9;
    cur.spots.forEach(function (sp) {
      var d = Math.hypot(x - sp.x, y - sp.y);
      if (d <= sp.r && d < best) { best = d; hit = sp; }
    });

    if (hit) {
      cur.found += 1;
      cur.marks.push({ x: x, y: y, ok: true, spot: hit });
      if (navigator.vibrate) { try { navigator.vibrate(22); } catch (e) { } }
      toast(hit.name + ' 발견!');
    } else {
      cur.marks.push({ x: x, y: y, ok: false });
      if (navigator.vibrate) { try { navigator.vibrate([8, 40, 8]); } catch (e) { } }
      toast('여기가 아니에요');
    }
    repaintMarks();

    if (cur.found >= LIMIT) {
      cur.busy = true;
      stopTimer();
      setTimeout(function () { endRound('clear'); }, 700);
    } else if (cur.marks.length >= LIMIT) {
      cur.busy = true;
      stopTimer();
      setTimeout(function () { endRound('full'); }, 650);
    }
  }

  function bindStage() {
    var frame = $('stageFrame');
    frame.addEventListener('pointerdown', function (e) {
      if (state.phase !== 'mark') return;
      cur.downX = e.clientX; cur.downY = e.clientY; cur.moved = false;
    });
    frame.addEventListener('pointermove', function (e) {
      if (cur.downX == null) return;
      if (Math.abs(e.clientX - cur.downX) > 10 || Math.abs(e.clientY - cur.downY) > 10) cur.moved = true;
    });
    frame.addEventListener('pointerup', function (e) {
      if (state.phase !== 'mark') { cur.downX = null; return; }
      var moved = cur.moved;
      cur.downX = null;
      if (moved) return;
      var p = svgPoint(e);
      if (p) handleTap(p.x, p.y);
    });
    frame.addEventListener('pointercancel', function () { cur.downX = null; });
    frame.addEventListener('click', function (e) {
      if (state.phase === 'mark') e.preventDefault();
    });
  }

  /* ───────── 라운드 끝 ───────── */
  function endRound(reason) {
    if (state.phase === 'end') return;
    state.phase = 'end';
    cur.busy = true;
    stopTimer();

    var used = T.play - cur.left;
    var rec = {
      scene: cur.scene,
      spots: cur.spots,
      score: cur.found,
      time: Math.max(0, used),
      reason: reason,
      foundIds: cur.marks.filter(function (m) { return m.ok; }).map(function (m) { return m.spot.id; })
    };
    state.log[state.turn][state.idx] = rec;

    $('rkKicker').textContent = (state.idx + 1) + '라운드 · ' + cur.scene.name;
    $('rkScore').textContent = cur.found;
    $('rkSay').textContent = reason === 'clear'
      ? '5곳을 모두 찾았어요! 🎉'
      : (reason === 'full' ? '마킹 5번을 다 썼어요' : '시간이 다 됐어요');
    $('rkNote').textContent = reason === 'clear'
      ? '남은 시간 ' + mmss(Math.max(0, cur.left))
      : '정답은 결과 화면에서 원본과 나란히 볼 수 있어요';
    paintChips($('rkChips'), state.log[state.turn], state.idx);
    var last = state.idx === 2;
    $('nextBtn').textContent = !last
      ? (state.idx + 2) + '라운드 시작'
      : (state.mode === 'duo' && state.turn === 0 ? state.names[1] + ' 차례' : '결과 보기');
    show('scrRound');
  }

  function paintChips(box, recs, now) {
    var h = '';
    for (var i = 0; i < 3; i++) {
      var r = recs[i];
      h += '<span class="' + (i === now ? 'is-now' : '') + '">' + (i + 1) + 'R<b>' + (r ? r.score : '-') + '</b></span>';
    }
    box.innerHTML = h;
  }

  function nextStep() {
    if (state.idx < 2) {
      state.idx += 1;
      beginRound();
      return;
    }
    if (state.mode === 'duo' && state.turn === 0) {
      state.turn = 1;
      state.idx = 0;
      $('scrPass').querySelector('.pass__title').textContent = '이제 ' + state.names[1] + ' 차례예요';
      $('passBtn').textContent = state.names[1] + ' 1라운드 시작';
      show('scrPass');
      return;
    }
    showFinal();
  }

  /* ───────── 최종 결과 ───────── */
  function total(recs) {
    return recs.reduce(function (a, r) { return a + (r ? r.score : 0); }, 0);
  }

  function sayFor(score) {
    if (score >= 15) return '완벽해요! 유배지에서 살아남았습니다 🎉';
    if (score >= 12) return '눈썰미가 대단해요. 거의 다 봤어요!';
    if (score >= 8) return '좋아요. 조금만 더 꼼꼼히 보면 만점이에요.';
    if (score >= 4) return '다음 판엔 더 잘할 수 있어요. 할 수 있어요!';
    return '괜찮아요. 3분을 조금 더 천천히 써 보세요.';
  }

  function showFinal() {
    var solo = state.mode !== 'duo';
    var mine = solo ? state.log[0] : state.log[state.turn];
    var sc = total(mine);

    $('fsScore').textContent = sc;
    $('fsSay').textContent = solo ? sayFor(sc)
      : (total(state.log[0]) === total(state.log[1]) ? '무승부예요! 다시 한 판?' :
        (total(state.log[0]) > total(state.log[1]) ? state.names[0] + ' 승리! 🏆' : state.names[1] + ' 승리! 🏆'));
    paintChips($('fsChips'), mine, -1);
    $('fsChips').hidden = !solo;
    $('fsBig').hidden = !solo;

    var duoBox = $('duoBox');
    duoBox.hidden = solo;
    if (!solo) {
      var a = total(state.log[0]), b = total(state.log[1]);
      $('duoRow').innerHTML = [0, 1].map(function (i) {
        var t = total(state.log[i]);
        var win = t === Math.max(a, b);
        return '<div class="duo__card' + (win ? ' is-win' : '') + '">' +
          '<p class="duo__name">' + state.names[i] + '</p>' +
          '<p class="duo__score">' + t + '<small> / 15</small></p>' +
          '<p class="duo__r">' + state.log[i].map(function (r, k) { return (k + 1) + 'R ' + (r ? r.score : '-'); }).join(' · ') + '</p>' +
          (a === b ? '<p class="duo__win">무승부</p>' : (win ? '<p class="duo__win">우승 🏆</p>' : '')) +
          '</div>';
      }).join('');
    }

    buildReview(solo);
    saveBest(solo ? sc : Math.max(total(state.log[0]), total(state.log[1])));
    show('scrFinal');
  }

  function buildReview(solo) {
    var box = $('review');
    var h = '';
    var players = solo ? [0] : [0, 1];
    players.forEach(function (p) {
      if (!solo) h += '<h3 class="sec" style="font-size:16px;margin:4px 0 6px">' + state.names[p] + ' · ' + total(state.log[p]) + '/15</h3>';
      state.log[p].forEach(function (rec, i) {
        if (!rec) return;
        var variant = {};
        rec.spots.forEach(function (sp) { variant[sp.id] = true; });
        var foundIds = rec.foundIds || [];
        var foundMarks = '', ansMarks = '';
        rec.spots.forEach(function (sp, k) {
          var n = k + 1;
          var got = foundIds.indexOf(sp.id) !== -1;
          foundMarks += markIcon(sp.x, sp.y, n, got ? 'ok' : 'miss');
          ansMarks += '<g>' + markIcon(sp.x, sp.y, n, got ? 'ok' : 'miss') + '</g>';
        });

        h += '<article class="rcard">' +
          '<div class="rcard__head"><p class="rcard__title">' + (i + 1) + '라운드<small>' + rec.scene.name + '</small></p>' +
          '<p class="rcard__score">' + rec.score + ' / 5</p></div>' +
          '<div class="cmp">' +
          '<figure data-zoom="' + p + ':' + i + ':orig"><figcaption>원본</figcaption>' +
          artSvg(rec.scene, null, foundMarks, rec.scene.name + ' 원본') + '</figure>' +
          '<figure data-zoom="' + p + ':' + i + ':prob"><figcaption>문제</figcaption>' +
          artSvg(rec.scene, variant, ansMarks, rec.scene.name + ' 문제') + '</figure>' +
          '</div>' +
          '<ol class="rcard__list">' + rec.spots.map(function (sp, k) {
            var got = foundIds.indexOf(sp.id) !== -1;
            return '<li class="' + (got ? '' : 'is-miss') + '"><b>' + (k + 1) + '</b><span>' + sp.desc + '</span></li>';
          }).join('') + '</ol></article>';
      });
    });
    box.innerHTML = h;

    box.querySelectorAll('figure[data-zoom]').forEach(function (fig) {
      fig.addEventListener('click', function () {
        var parts = fig.dataset.zoom.split(':');
        var rec = state.log[+parts[0]][+parts[1]];
        openZoom(rec, parts[2] === 'prob');
      });
    });
  }

  /* ───────── 크게 보기 ───────── */
  function openZoom(rec, isProblem) {
    var variant = {};
    if (isProblem) rec.spots.forEach(function (sp) { variant[sp.id] = true; });
    var foundIds = rec.foundIds || [];
    var marks = '';
    rec.spots.forEach(function (sp, k) {
      marks += markIcon(sp.x, sp.y, k + 1, foundIds.indexOf(sp.id) !== -1 ? 'ok' : 'miss');
    });
    $('zoomLabel').textContent = rec.scene.name + ' · ' + (isProblem ? '문제 그림' : '원본 그림');
    $('zoomScroll').innerHTML = artSvg(rec.scene, variant, marks, rec.scene.name);
    $('zoomModal').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeZoom() {
    $('zoomModal').hidden = true;
    $('zoomScroll').innerHTML = '';
    document.body.style.overflow = '';
  }

  /* ───────── 확대 토글 ───────── */
  function setZoom(on) {
    var stage = $('stage');
    var h = Math.min(Math.max(window.innerHeight * 0.62, 300), 620);
    stage.style.setProperty('--zh', h + 'px');
    stage.classList.toggle('is-zoom', on);
    $('zoomBtn').textContent = on ? '⤢ 전체 보기' : '🔍 크게 보기';
    if (!on) $('stageScroll').scrollLeft = 0;
  }

  /* ───────── 최고 기록 ───────── */
  function bestKey() { return 'fd.best.' + state.mode; }
  function loadBest() {
    try { return JSON.parse(localStorage.getItem(bestKey()) || 'null'); } catch (e) { return null; }
  }
  function saveBest(score) {
    var b = loadBest();
    if (b && b.score >= score) { paintBest(); return; }
    try { localStorage.setItem(bestKey(), JSON.stringify({ score: score, at: Date.now() })); } catch (e) { }
    paintBest();
  }
  function paintBest() {
    var b = loadBest();
    var el = $('bestLine');
    if (!b) { el.textContent = ''; return; }
    var d = new Date(b.at);
    el.textContent = '최고 기록 ' + b.score + ' / 15 · ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  }

  /* ───────── 이벤트 ───────── */
  function bind() {
    document.querySelectorAll('.mode').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('.mode').forEach(function (b) {
          var on = b === btn;
          b.classList.toggle('is-on', on);
          b.setAttribute('aria-checked', on ? 'true' : 'false');
        });
        state.mode = btn.dataset.mode;
        paintBest();
      });
    });

    $('startBtn').addEventListener('click', function () {
      state.idx = 0;
      startGame();
    });

    $('skipBtn').addEventListener('click', function () {
      if (state.phase === 'observe') startDark();
    });

    $('undoBtn').addEventListener('click', function () {
      if (state.phase !== 'mark') return;
      var m = cur.marks.pop();
      if (!m) return;
      if (m.ok) cur.found = Math.max(0, cur.found - 1);
      repaintMarks();
      toast('마지막 마킹을 되돌렸어요');
    });

    $('quitBtn').addEventListener('click', function () {
      if (state.phase !== 'mark') return;
      endRound('quit');
    });

    $('nextBtn').addEventListener('click', nextStep);
    $('passBtn').addEventListener('click', function () {
      state.idx = 0;
      beginRound();
    });

    $('againBtn').addEventListener('click', function () {
      state.idx = 0;
      startGame();
    });

    $('shareBtn').addEventListener('click', function () {
      var sc = state.mode === 'duo'
        ? state.names[0] + ' ' + total(state.log[0]) + '점 vs ' + state.names[1] + ' ' + total(state.log[1]) + '점'
        : '나 ' + total(state.log[0]) + '점 / 15';
      var text = '달라진 그림 찾기 — ' + sc + ' (3라운드 합산)';
      if (navigator.share) {
        navigator.share({ title: '달라진 그림 찾기', text: text, url: location.href }).catch(function () { });
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(text + ' ' + location.href).then(function () { toast('결과를 복사했어요'); },
          function () { toast(text); });
      } else { toast(text); }
    });

    $('zoomBtn').addEventListener('click', function () {
      setZoom(!$('stage').classList.contains('is-zoom'));
    });

    $('guideBtn').addEventListener('click', function () {
      $('guideModal').hidden = false;
    });
    $('guideClose').addEventListener('click', function () {
      $('guideModal').hidden = true;
    });
    $('guideModal').addEventListener('click', function (e) {
      if (e.target === $('guideModal')) $('guideModal').hidden = true;
    });
    $('zoomClose').addEventListener('click', closeZoom);

    window.addEventListener('resize', function () {
      if ($('stage').classList.contains('is-zoom')) setZoom(true);
    });

    bindStage();
  }

  bind();
  paintBest();

  /* 점검용 손잡이 (?qa=1) — 게임 화면에는 영향 없음 */
  if (location.search.indexOf('qa=1') >= 0) {
    window.FD.qa = { state: state, cur: cur, tap: handleTap, end: endRound, next: nextStep };
  }
})();
