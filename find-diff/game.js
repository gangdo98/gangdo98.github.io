/* 달라진 그림 찾기 — 화면과 진행 */
(function () {
  'use strict';

  var SCENES = window.FD_SCENES || [];
  var BY = {};
  SCENES.forEach(function (s) { BY[s.id] = s; });
  var T = { observe: 180, dark: 10, mark: 120 };
  var LIMIT = 5;
  var ROOM_PENALTIES = ['설거지', '야식 사기', '안마 10분', '발 마사지', '커피 사기', '음료 심부름'];

  function $(id) { return document.getElementById(id); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function mmss(sec) { sec = Math.max(0, sec); return pad(Math.floor(sec / 60)) + ':' + pad(Math.floor(sec % 60)); }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; }
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var App = {
    me: { id: '', name: '' },
    role: null,
    room: null,
    solo: null,
    state: null,
    rounds: 3,
    penalty: null,
    penList: ROOM_PENALTIES.slice(),
    cur: { key: '', marks: [], found: 0, submitted: false, autoAt: 0 },
    lastPhase: '',
    toastT: null
  };

  (function initMe() {
    var pid = null;
    try { pid = sessionStorage.getItem('fd.pid'); } catch (e) { }
    if (!pid) {
      pid = 'p' + Math.random().toString(36).slice(2, 10);
      try { sessionStorage.setItem('fd.pid', pid); } catch (e) { }
    }
    App.me.id = pid;
    App.me.name = store('fd.nick') || '';
  })();

  function serverNow() {
    if (window.FDNet && window.FDNet.available && window.FDNet.available()) return window.FDNet.serverNow();
    return Date.now();
  }

  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(App.toastT);
    App.toastT = setTimeout(function () { el.hidden = true; }, 1800);
  }

  function show(id) {
    ['Entry', 'Wait', 'Play', 'Reveal', 'Final'].forEach(function (s) {
      $('scr' + s).classList.toggle('is-on', 'scr' + s === id);
    });
    window.scrollTo(0, 0);
  }

  /* ───────── 그림 ───────── */
  function sceneOf(st) { return BY[st.plan[st.round]]; }

  function markSvg(marks, answerSpots, opts) {
    var w = 1000, h = 1000;
    var out = '';
    (marks || []).forEach(function (m) {
      var x = m.x * w, y = m.y * w, r = 22;
      if (m.ok) {
        var n = 0;
        if (opts && opts.spots && m.spotId) {
          (opts.spots || answerSpots || []).forEach(function (sp, i) { if (sp.id === m.spotId) n = i + 1; });
        }
        out += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#2F7F68" fill-opacity=".25" stroke="#1F6B57" stroke-width="5"/>' +
          (n ? '<text x="' + x + '" y="' + (y + 7) + '" text-anchor="middle" font-size="22" font-weight="800" fill="#14503F">' + n + '</text>' : '');
      } else {
        out += '<circle cx="' + x + '" cy="' + y + '" r="' + (r * 0.8) + '" fill="#C9553F" fill-opacity=".18" stroke="#C9553F" stroke-width="5"/>' +
          '<path d="M' + (x - 11) + ' ' + (y - 11) + ' L' + (x + 11) + ' ' + (y + 11) + ' M' + (x + 11) + ' ' + (y - 11) + ' L' + (x - 11) + ' ' + (y + 11) + '" stroke="#C9553F" stroke-width="5" stroke-linecap="round"/>';
      }
    });
    if (opts && opts.answers) {
      (answerSpots || []).forEach(function (sp, i) {
        var x = sp.x * w, y = sp.y * w, r = Math.max(sp.r * w, 18);
        var got = opts.foundIds && opts.foundIds.indexOf(sp.id) !== -1;
        if (got) return;
        out += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#FFFDF8" fill-opacity=".45" stroke="#6B6455" stroke-width="4" stroke-dasharray="8 7"/>' +
          '<text x="' + x + '" y="' + (y + 7) + '" text-anchor="middle" font-size="22" font-weight="800" fill="#3B3226">' + (i + 1) + '</text>';
      });
    }
    return out;
  }

  /* ───────── 시작 화면 ───────── */
  function paintRounds() {
    var opts = [1, 3, 5, 7, 10];
    $('roundChips').innerHTML = opts.map(function (n) {
      return '<button type="button" class="chip' + (App.rounds === n ? ' is-on' : '') + '" data-rounds="' + n + '">' + n + '판</button>';
    }).join('');
  }

  function paintPenalty() {
    var b = $('penaltyBtn');
    b.textContent = App.penalty ? App.penalty : '고르기';
    b.classList.toggle('is-on', !!App.penalty);
  }

  function paintPenList() {
    $('penList').innerHTML = App.penList.map(function (p, i) {
      return '<button type="button" class="penchip' + (App.penalty === p ? ' is-on' : '') + '" data-pen="' + i + '">' + esc(p) + '</button>';
    }).join('');
  }

  function bestLine() {
    var v = store('fd.best');
    $('bestLine').textContent = v ? '최고 기록 ' + v + ' / 15' : '';
  }

  /* ───────── 대기실 ───────── */
  function renderWait(st) {
    show('scrWait');
    $('roomCode').textContent = st.code || '----';
    var players = Object.keys(st.players || {}).map(function (k) { return st.players[k]; });
    var me = st.players && st.players[App.me.id];
    var isHost = st.hostId === App.me.id;
    $('playerList').innerHTML = players.map(function (p) {
      return '<li class="player' + (p.online === false ? ' is-off' : '') + '">' +
        '<span class="player__name">' + esc(p.name) + (p.isHost ? ' <b>방장</b>' : '') + '</span>' +
        '<span class="player__state">' + (p.ready ? '준비 완료' : '대기') + '</span></li>';
    }).join('');
    var pen = st.penalty && st.penalty.label;
    $('penBox').hidden = !pen;
    if (pen) $('penLabel').textContent = pen;
    $('btnStart').hidden = !isHost;
    $('btnReady').hidden = isHost;
    if (me) $('btnReady').textContent = me.ready ? '준비 취소' : '준비 완료';
    $('btnStart').disabled = players.length < 2;
    $('waitNote').textContent = isHost
      ? (players.length < 2 ? '친구가 들어오면 시작할 수 있어요.' : players.length + '명 준비됐어요. 시작해 주세요.')
      : '방장이 시작하면 모두 함께 시작해요.';
  }

  /* ───────── 플레이 ───────── */
  var lastRoundKey = '';
  function renderPlay(st) {
    show('scrPlay');
    var scene = sceneOf(st);
    if (!scene) return;
    $('stage').style.setProperty('--ar', scene.ar);
    var me = st.players[App.me.id] || {};
    var key = st.round + ':' + st.phase;
    $('hdRound').textContent = (st.round + 1) + '라운드';
    $('hdScene').textContent = scene.name + ' · ' + (st.rounds) + '판 중';
    $('hdHint').textContent = st.phase === 'mark'
      ? '달라진 5곳을 눌러 표시하고 제출하세요 (5번까지)'
      : (st.phase === 'observe' ? '원본 그림을 3분 동안 외워 주세요' : '곧 문제 그림이 열려요');

    /* 그림 */
    if (st.phase === 'mark') {
      if ($('stageImg').getAttribute('src') !== scene.alt) $('stageImg').src = scene.alt;
    } else if ($('stageImg').getAttribute('src') !== scene.src) {
      $('stageImg').src = scene.src;
    }
    $('stageImg').alt = scene.name;

    /* 라운드/단계 진입 시 마킹 초기화 */
    if (key !== App.cur.key) {
      App.cur.key = key;
      if (st.phase === 'mark') {
        App.cur.marks = []; App.cur.found = 0; App.cur.submitted = false;
        App.cur.autoAt = st.phaseEnd;
      }
    }

    $('barObserve').hidden = st.phase !== 'observe';
    $('barMark').hidden = st.phase !== 'mark';
    $('btnSkip').hidden = st.phase !== 'observe';
    $('btnSkip').textContent = App.role === 'solo' ? '다 외웠어요 · 바로 문제 풀기'
      : (me.ready ? '✓ 준비 완료 (다른 사람 기다리는 중)' : '다 외웠어요 · 전원 준비되면 넘어가요');

    $('stageCover').hidden = st.phase !== 'dark';
    if (st.phase === 'dark' && !$('stageCover').hidden) {
      $('coverNum').textContent = Math.max(1, Math.ceil((st.phaseEnd - serverNow()) / 1000));
    }

    paintMarks();
    paintStrip(st);
  }

  function paintStrip(st) {
    var players = Object.keys(st.players || {}).map(function (k) { return st.players[k]; });
    var me = st.players[App.me.id] || {};
    var h = players.map(function (p) {
      var mine = p.id === App.me.id;
      var stat = '';
      if (st.phase === 'mark') stat = p.submitted ? '제출 완료' : '마킹 중';
      else if (st.phase === 'observe') stat = p.ready ? '준비 완료' : '관찰 중';
      else if (st.phase === 'dark') stat = p.submitted ? '제출 완료' : '암전';
      return '<span class="strip__p' + (mine ? ' is-me' : '') + '">' +
        esc(p.name) + ' <i>' + stat + '</i></span>';
    }).join('');
    $('strip').innerHTML = h;
  }

  function paintMarks() {
    var st = App.state;
    if (!st) return;
    var scene = sceneOf(st);
    if (!scene) return;
    var h = (1000 / scene.ar);
    $('markLayer').setAttribute('viewBox', '0 0 1000 ' + h.toFixed(1));
    $('markLayer').innerHTML = st.phase === 'mark' ? markSvg(App.cur.marks, null, {}) : '';
    var left = LIMIT - App.cur.marks.length;
    $('barMarks').textContent = App.cur.found + '곳 찾음 · ' + (left > 0 ? left + '번 남음' : '마킹 끝');
    $('btnUndo').disabled = App.cur.marks.length === 0 || App.cur.submitted;
    $('btnSubmit').textContent = App.cur.submitted ? '제출 완료' : '제출';
    $('btnSubmit').disabled = App.cur.submitted;
  }

  function findSpot(x, y) {
    var st = App.state;
    var scene = sceneOf(st);
    if (!scene) return null;
    var hit = null, best = 1e9;
    scene.spots.forEach(function (sp) {
      if (App.cur.marks.some(function (m) { return m.ok && m.spotId === sp.id; })) return;
      var d = Math.hypot(x - sp.x, y - sp.y);
      if (d <= sp.r && d < best) { best = d; hit = sp; }
    });
    return hit;
  }

  function onTap(nx, ny) {
    var st = App.state;
    if (!st || st.phase !== 'mark' || App.cur.submitted) return;
    if (App.cur.marks.length >= LIMIT) return;
    var hit = findSpot(nx, ny);
    if (hit) {
      App.cur.found++;
      App.cur.marks.push({ x: nx, y: ny, ok: true, spotId: hit.id, name: hit.name });
      if (navigator.vibrate) { try { navigator.vibrate(20); } catch (e) { } }
      toast(hit.name + ' 발견!');
    } else {
      App.cur.marks.push({ x: nx, y: ny, ok: false });
      if (navigator.vibrate) { try { navigator.vibrate([8, 40, 8]); } catch (e) { } }
      toast('여기가 아니에요');
    }
    paintMarks();
    if (App.cur.found >= LIMIT || App.cur.marks.length >= LIMIT) {
      setTimeout(submitNow, 450);
    }
  }

  function submitNow() {
    if (App.cur.submitted || App.state.phase !== 'mark') return;
    App.cur.submitted = true;
    paintMarks();
    var payload = {
      score: App.cur.found,
      marks: App.cur.marks.map(function (m) { return { x: +m.x.toFixed(4), y: +m.y.toFixed(4), ok: !!m.ok }; }),
      foundIds: App.cur.marks.filter(function (m) { return m.ok; }).map(function (m) { return m.spotId; }),
      time: Math.round(T.mark - Math.max(0, (App.state.phaseEnd - serverNow()) / 1000))
    };
    if (App.role === 'solo') App.solo.submit(payload);
    else App.room.submit(payload);
    toast('제출했어요! 다른 사람을 기다려요');
  }

  /* ───────── 라운드 결과 ───────── */
  function renderReveal(st) {
    show('scrReveal');
    var scene = sceneOf(st);
    var players = Object.keys(st.players).map(function (k) { return st.players[k]; });
    var isHost = App.role === 'solo' || st.hostId === App.me.id;
    $('rvKicker').textContent = (st.round + 1) + '라운드 결과 · ' + scene.name;

    $('rvDuel').innerHTML = players.map(function (p) {
      var s = (st.reveal && st.reveal[st.round] && st.reveal[st.round][p.id]) || {};
      return '<div class="duel__card' + (p.id === App.me.id ? ' is-me' : '') + '">' +
        '<p class="duel__name">' + esc(p.name) + '</p>' +
        '<p class="duel__score">' + (p.rounds[st.round] || 0) + '<small>/5</small></p>' +
        '<p class="duel__time">' + (s.time ? s.time + '초 만에' : '') + '</p></div>';
    }).join('');

    var rev = (st.reveal && st.reveal[st.round]) || {};
    $('rvAnswers').innerHTML = scene.spots.map(function (sp, i) {
      var who = players.map(function (p) {
        var s = rev[p.id] || {};
        var got = (s.foundIds || []).indexOf(sp.id) !== -1;
        return '<span class="who' + (got ? ' is-on' : '') + '">' + esc(p.name) + '</span>';
      }).join('');
      return '<div class="answer"><b>' + (i + 1) + '</b><span>' + esc(sp.desc) + '</span><i>' + who + '</i></div>';
    }).join('');

    $('rvCmp').classList.toggle('cmp--one', players.length === 1);
    $('rvCmp').innerHTML = players.map(function (p) {
      var s = rev[p.id] || {};
      var marks = (s.marks || []).map(function (m) { return { x: m.x, y: m.y, ok: m.ok }; });
      var h = (1000 / scene.ar).toFixed(1);
      return '<figure data-pid="' + p.id + '"><figcaption>' + esc(p.name) + ' · ' + (p.rounds[st.round] || 0) + '/5</figcaption>' +
        '<div class="figwrap"><img src="' + scene.alt + '" alt="">' +
        '<svg viewBox="0 0 1000 ' + h + '" preserveAspectRatio="none">' +
        markSvg(marks, scene.spots, { answers: true, foundIds: s.foundIds || [], spots: scene.spots }) + '</svg></div></figure>';
    }).join('');

    $('btnNext').hidden = !isHost;
    $('btnNext').disabled = false;
    $('rvNote').textContent = isHost ? '모두 확인했으면 다음으로 넘어가요.' : '방장이 다음 라운드를 시작하기를 기다리는 중…';

    /* 혼자 연습 — 라운드가 끝날 때마다 토실이 축하 파티 */
    if (App.role === 'solo' && window.TosiliParty && App.celebrated !== st.round) {
      App.celebrated = st.round;
      $('btnNext').disabled = true;
      var meSolo = st.players[App.me.id] || {};
      var got = (meSolo.rounds && meSolo.rounds[st.round]) || 0;
      setTimeout(function () {
        window.TosiliParty.celebrate(st.round + 1, {
          unit: '라운드',
          note: (got > 0
            ? '달라진 곳 5곳 중 ' + got + '곳을 찾았어요! '
            : '이번엔 0곳이었어요. 토실이랑 다음엔 더 찾아봐요! ') +
            (st.round + 1 >= st.rounds ? '마지막 라운드까지 달렸어요.' : '다음 라운드로 이어서 가요.'),
          onNext: function () { if (App.role === 'solo' && App.solo) App.solo.next(); }
        });
      }, 420);
    }
  }

  /* ───────── 최종 ───────── */
  function renderFinal(st) {
    show('scrFinal');
    var players = Object.keys(st.players).map(function (k) { return st.players[k]; })
      .sort(function (a, b) { return b.score - a.score; });
    var max = st.rounds * 5;
    $('rankList').innerHTML = players.map(function (p, i) {
      return '<div class="rank__row' + (i === 0 && players.length > 1 ? ' is-win' : '') + '">' +
        '<span class="rank__no">' + (i + 1) + '</span>' +
        '<span class="rank__name">' + esc(p.name) + (p.id === App.me.id ? ' <i>나</i>' : '') + '</span>' +
        '<span class="rank__r">' + (p.rounds || []).map(function (s, k) { return (k + 1) + 'R ' + (s == null ? '-' : s); }).join(' · ') + '</span>' +
        '<span class="rank__score">' + p.score + '<small>/' + max + '</small></span></div>';
    }).join('');

    var pen = st.penalty && st.penalty.label;
    var loser = players.length > 1 ? players[players.length - 1] : null;
    $('finalPen').hidden = !(pen && loser);
    if (pen && loser && players[0].score !== loser.score) {
      $('finalPenLabel').textContent = loser.name + ' → ' + pen;
    } else if (pen && loser) {
      $('finalPenLabel').textContent = (players.length > 1 ? '동점! ' : '') + pen;
    } else if (pen) {
      $('finalPen').hidden = false;
      $('finalPenLabel').textContent = pen;
    }

    if (App.role === 'solo') {
      var mine = st.players[App.me.id];
      var best = parseInt(store('fd.best') || '0', 10);
      if (mine && mine.score > best) store('fd.best', String(mine.score));
      bestLine();
    }

    var h = '';
    for (var r = 0; r < st.rounds; r++) {
      var scene = BY[st.plan[r]];
      if (!scene) continue;
      var rev = (st.reveal && st.reveal[r]) || {};
      h += '<article class="rcard"><div class="rcard__head"><p class="rcard__title">' + (r + 1) + '라운드<small>' + esc(scene.name) + '</small></p></div>' +
        '<div class="cmp cmp--two">' + players.map(function (p) {
          var s = rev[p.id] || {};
          var marks = (s.marks || []).map(function (m) { return { x: m.x, y: m.y, ok: m.ok }; });
          var hh = (1000 / scene.ar).toFixed(1);
          return '<figure><figcaption>' + esc(p.name) + ' · ' + (p.rounds[r] || 0) + '/5</figcaption>' +
            '<div class="figwrap"><img src="' + scene.alt + '" alt="" loading="lazy">' +
            '<svg viewBox="0 0 1000 ' + hh + '" preserveAspectRatio="none">' +
            markSvg(marks, scene.spots, { answers: true, foundIds: s.foundIds || [], spots: scene.spots }) + '</svg></div></figure>';
        }).join('') + '</div>' +
        '<ol class="rcard__list">' + scene.spots.map(function (sp, i) {
          return '<li><b>' + (i + 1) + '</b><span>' + esc(sp.desc) + '</span></li>';
        }).join('') + '</ol></article>';
    }
    $('finalReview').innerHTML = h;
    $('btnAgain').textContent = App.role === 'solo' ? '한 번 더 하기' : (st.hostId === App.me.id ? '같이 한 번 더' : '한 번 더 (방장이 시작)');
  }

  /* ───────── 방 ───────── */
  function pickNick() {
    var v = ($('nickInput').value || '').trim().slice(0, 8);
    if (!v) v = App.me.name || '플레이어';
    App.me.name = v;
    store('fd.nick', v);
    return v;
  }

  function startHost() {
    if (!window.FDNet.available()) { toast('실시간 연결을 불러오지 못했어요. 혼자 연습을 해 보세요.'); return; }
    var name = pickNick();
    App.role = 'host';
    var room = new window.FDNet.HostRoom({
      pid: App.me.id, name: name,
      penalty: App.penalty ? { label: App.penalty } : null,
      onState: function (st) { App.state = st; route(st); },
      onError: function () { }
    });
    App.room = room;
    show('scrWait');
    $('roomCode').textContent = '....';
    room.open().then(function (code) {
      toast('방이 열렸어요 · 코드 ' + code);
    }).catch(function (e) {
      console.warn(e);
      toast('방을 열지 못했어요. 네트워크를 확인해 주세요.');
      App.role = null; App.room = null;
      show('scrEntry');
    });
  }

  function startGuest(code) {
    if (!window.FDNet.available()) { toast('실시간 연결을 불러오지 못했어요.'); return; }
    var name = pickNick();
    App.role = 'guest';
    var room = new window.FDNet.GuestRoom({
      code: code, pid: App.me.id, name: name,
      onState: function (st) { App.state = st; route(st); },
      onDenied: function () { toast('이미 시작한 방이에요. 끝난 뒤 다시 들어와 주세요.'); },
      onHostGone: function () { toast('방장 연결이 끊겼어요.'); }
    });
    App.room = room;
    $('waitHint').textContent = '방에 들어가는 중…';
    show('scrWait');
    room.join().then(function () {
      $('waitHint').textContent = '친구에게 코드나 링크를 보내면 같이 할 수 있어요.';
    }).catch(function () {
      toast('방을 찾지 못했어요. 코드를 확인해 주세요.');
      App.role = null; App.room = null;
      show('scrEntry');
    });
  }

  function startSolo() {
    pickNick();
    App.role = 'solo';
    App.celebrated = -1;
    App.solo = makeSolo();
    $('btnCreate').disabled = false;
  }

  /* 혼자 연습 — 방장 로직의 로컬 판 */
  function makeSolo() {
    var rounds = Math.min(App.rounds, SCENES.length);
    var plan = shuffle(SCENES.map(function (s) { return s.id; })).slice(0, rounds);
    var room = {
      code: 'SOLO', hostId: App.me.id, phase: 'lobby', round: 0, rounds: rounds, plan: plan,
      penalty: App.penalty ? { label: App.penalty } : null, phaseEnd: 0, reveal: {},
      players: {}
    };
    room.players[App.me.id] = { id: App.me.id, name: App.me.name || '나', online: true, ready: false, isHost: true, score: 0, rounds: [], submitted: false };
    var timer = null;
    var api = {
      submit: function (p) { sub(p); },
      next: function () { if (room.phase !== 'reveal') return; api._turn(); },
      rematch: function () { startSolo(); }
    };
    function emit() { App.state = JSON.parse(JSON.stringify(room)); route(App.state); }
    function sub(p) {
      room.reveal[room.round] = room.reveal[room.round] || {};
      room.reveal[room.round][App.me.id] = p;
      var me = room.players[App.me.id];
      me.rounds[room.round] = p.score;
      me.score = me.rounds.reduce(function (a, b) { return a + (b || 0); }, 0);
      me.submitted = true;
      room.phase = 'reveal';
      room.phaseEnd = Date.now() + 45000;
      emit();
    }
    api._turn = function () {
      if (room.round + 1 >= room.rounds) {
        room.phase = 'final'; room.phaseEnd = 0; emit(); return;
      }
      room.round++; room.phase = 'observe'; room.phaseEnd = Date.now() + T.observe * 1000; emit();
    };
    api.tick = function () {
      var t = Date.now();
      if (room.phase === 'observe' && t >= room.phaseEnd) { room.phase = 'dark'; room.phaseEnd = t + T.dark * 1000; emit(); }
      else if (room.phase === 'dark' && t >= room.phaseEnd) { room.phase = 'mark'; room.phaseEnd = t + T.mark * 1000; emit(); }
      else if (room.phase === 'mark' && t >= room.phaseEnd) { sub({ score: App.cur.found, marks: App.cur.marks.map(function (m) { return { x: m.x, y: m.y, ok: !!m.ok }; }), foundIds: App.cur.marks.filter(function (m) { return m.ok; }).map(function (m) { return m.spotId; }), time: T.mark }); }
    };
    api.skipObserve = function () { if (room.phase === 'observe') { room.phase = 'dark'; room.phaseEnd = Date.now() + T.dark * 1000; emit(); } };
    setTimeout(function () {
      room.phase = 'observe'; room.phaseEnd = Date.now() + T.observe * 1000; emit();
    }, 30);
    return api;
  }

  /* ───────── 상태 → 화면 ───────── */
  function route(st) {
    if (!st) return;
    var ph = st.phase;
    if (ph === 'lobby') renderWait(st);
    else if (ph === 'observe' || ph === 'dark' || ph === 'mark') renderPlay(st);
    else if (ph === 'reveal') renderReveal(st);
    else if (ph === 'final') renderFinal(st);
  }

  /* ───────── 타이머 루프 ───────── */
  setInterval(function () {
    var st = App.state;
    if (!st) return;
    var t = serverNow();
    if (App.role === 'solo' && App.solo) App.solo.tick();
    if (st.phase === 'observe' || st.phase === 'dark' || st.phase === 'mark') {
      var left = Math.ceil((st.phaseEnd - t) / 1000);
      var el = $('hdTimer');
      el.textContent = mmss(left);
      el.classList.toggle('is-warn', left <= 30 && left > 10);
      el.classList.toggle('is-danger', left <= 10);
      if (st.phase === 'dark') $('coverNum').textContent = Math.max(1, Math.min(10, left));
      if (st.phase === 'mark' && !App.cur.submitted && left <= 1) submitNow();
    }
  }, 250);

  /* ───────── 이벤트 ───────── */
  function bindStage() {
    var frame = $('stageFrame');
    var down = null, moved = false;
    frame.addEventListener('pointerdown', function (e) {
      down = { x: e.clientX, y: e.clientY }; moved = false;
    });
    frame.addEventListener('pointermove', function (e) {
      if (!down) return;
      if (Math.abs(e.clientX - down.x) > 10 || Math.abs(e.clientY - down.y) > 10) moved = true;
    });
    frame.addEventListener('pointerup', function (e) {
      var d = down; down = null;
      if (!d || moved) return;
      var st = App.state;
      if (!st || st.phase !== 'mark') return;
      var r = $('stageImg').getBoundingClientRect();
      if (!r.width) return;
      var nx = (e.clientX - r.left) / r.width;
      var ny = (e.clientY - r.top) / r.width;
      if (nx < 0 || nx > 1 || ny < 0) return;
      onTap(nx, ny);
    });
    frame.addEventListener('pointercancel', function () { down = null; });
  }

  function setZoom(on) {
    var stage = $('stage');
    var h = Math.min(Math.max(window.innerHeight * 0.6, 280), 620);
    stage.style.setProperty('--zh', h + 'px');
    stage.classList.toggle('is-zoom', on);
    $('zoomBtn').textContent = on ? '⤢ 전체 보기' : '🔍 크게 보기';
    if (!on) $('stageScroll').scrollLeft = 0;
  }

  function bind() {
    paintRounds(); paintPenalty(); bestLine();
    $('nickInput').value = App.me.name;

    $('roundChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-rounds]');
      if (!b) return;
      App.rounds = +b.dataset.rounds;
      paintRounds();
    });

    $('penaltyBtn').addEventListener('click', function () {
      paintPenList();
      $('penaltySheet').hidden = false;
    });
    $('penClose').addEventListener('click', function () { $('penaltySheet').hidden = true; paintPenalty(); });
    $('penNone').addEventListener('click', function () { App.penalty = null; $('penaltySheet').hidden = true; paintPenalty(); });
    $('penRandom').addEventListener('click', function () {
      App.penalty = App.penList[Math.floor(Math.random() * App.penList.length)];
      paintPenList(); paintPenalty();
      toast('벌칙: ' + App.penalty);
    });
    $('penList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-pen]');
      if (!b) return;
      App.penalty = App.penList[+b.dataset.pen];
      paintPenList(); paintPenalty();
    });
    $('penAdd').addEventListener('click', function () {
      var v = ($('penInput').value || '').trim().slice(0, 20);
      if (!v) return;
      App.penList.push(v);
      App.penalty = v;
      $('penInput').value = '';
      paintPenList(); paintPenalty();
    });

    $('btnCreate').addEventListener('click', function () {
      App.rounds = Math.min(App.rounds, 10);
      startHost();
    });
    $('btnSolo').addEventListener('click', startSolo);
    $('btnJoin').addEventListener('click', function () {
      var code = ($('codeInput').value || '').trim().toUpperCase();
      if (code.length !== 4) { toast('4자리 방 코드를 입력해 주세요'); return; }
      startGuest(code);
    });
    $('codeInput').addEventListener('input', function () {
      this.value = this.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    });
    $('codeInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('btnJoin').click(); });
    $('nickInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('btnCreate').click(); });

    $('btnCopy').addEventListener('click', function () {
      var code = (App.state && App.state.code) || '';
      var base = location.origin + location.pathname.replace(/index\.html$/, '');
      var url = base + '?room=' + code;
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast('초대 링크를 복사했어요 · ' + code); }, function () { toast(url); });
      else toast(url);
    });
    $('btnStart').addEventListener('click', function () {
      if (!App.room || !App.room.start) return;
      var plan = shuffle(SCENES.map(function (s) { return s.id; })).slice(0, App.rounds);
      App.room.start({ rounds: App.rounds, penalty: App.penalty ? { label: App.penalty } : null, plan: plan });
    });
    $('btnReady').addEventListener('click', function () {
      if (!App.room) return;
      var me = App.state && App.state.players && App.state.players[App.me.id];
      var next = !(me && me.ready);
      if (App.room.ready) App.room.ready(next);
      if (me) me.ready = next;
      renderWait(App.state);
    });
    $('btnLeave').addEventListener('click', function () {
      if (App.room && App.room.leave) App.room.leave();
      App.room = null; App.role = null; App.state = null;
      show('scrEntry');
    });

    $('btnSkip').addEventListener('click', function () {
      if (App.role === 'solo') { App.solo.skipObserve(); return; }
      if (!App.room) return;
      if (App.role === 'guest' && App.room.ready) {
        App.room.ready(true);
        toast('준비 완료! 모두 준비되면 넘어가요');
      } else if (App.role === 'host') {
        var st = App.state;
        if (st && st.players && st.players[App.me.id]) {
          App.room.ref.child('ready/' + App.me.id).set(true).catch(function () { });
          toast('준비 완료! 모두 준비되면 넘어가요');
        }
      }
    });

    $('btnUndo').addEventListener('click', function () {
      if (App.cur.submitted) return;
      var m = App.cur.marks.pop();
      if (!m) return;
      if (m.ok) App.cur.found = Math.max(0, App.cur.found - 1);
      paintMarks();
    });
    $('btnSubmit').addEventListener('click', function () { submitNow(); });

    $('btnNext').addEventListener('click', function () {
      if (App.role === 'solo') App.solo.next();
      else if (App.room && App.room.next) App.room.next();
    });
    $('btnAgain').addEventListener('click', function () {
      if (App.role === 'solo') { startSolo(); return; }
      if (App.room && App.room.rematch) {
        if (App.role === 'host') App.room.rematch();
        else toast('방장이 다시 시작할 수 있어요');
      }
    });
    $('btnShare').addEventListener('click', function () {
      var st = App.state;
      var txt = '달라진 그림 찾기 · ' + (st ? st.rounds + '판 ' : '');
      if (st) {
        txt += Object.keys(st.players).map(function (k) { return st.players[k].name + ' ' + st.players[k].score; }).join(' vs ');
      }
      if (navigator.share) navigator.share({ title: '달라진 그림 찾기', text: txt, url: location.href }).catch(function () { });
      else if (navigator.clipboard) navigator.clipboard.writeText(txt + ' ' + location.href).then(function () { toast('결과를 복사했어요'); });
    });

    $('zoomBtn').addEventListener('click', function () {
      setZoom(!$('stage').classList.contains('is-zoom'));
    });

    $('guideBtn').addEventListener('click', function () { $('guideModal').hidden = false; });
    $('guideClose').addEventListener('click', function () { $('guideModal').hidden = true; });
    $('guideModal').addEventListener('click', function (e) { if (e.target === $('guideModal')) $('guideModal').hidden = true; });
    $('zoomClose').addEventListener('click', function () {
      $('zoomModal').hidden = true; $('zoomScroll').innerHTML = '';
      document.body.style.overflow = '';
    });

    $('rvCmp').addEventListener('click', function (e) {
      var fig = e.target.closest('figure[data-pid]');
      if (!fig) return;
      var st = App.state;
      var scene = sceneOf(st);
      var pid = fig.dataset.pid;
      var s = (st.reveal[st.round] || {})[pid] || {};
      var marks = (s.marks || []).map(function (m) { return { x: m.x, y: m.y, ok: m.ok }; });
      var h = (1000 / scene.ar).toFixed(1);
      $('zoomScroll').innerHTML = '<div class="figwrap"><img src="' + scene.alt + '"><svg viewBox="0 0 1000 ' + h + '" preserveAspectRatio="none">' +
        markSvg(marks, scene.spots, { answers: true, foundIds: s.foundIds || [], spots: scene.spots }) + '</svg></div>';
      $('zoomLabel').textContent = scene.name + ' · ' + (st.players[pid] || {}).name;
      $('zoomModal').hidden = false;
      document.body.style.overflow = 'hidden';
    });

    window.addEventListener('resize', function () {
      if ($('stage').classList.contains('is-zoom')) setZoom(true);
    });

    bindStage();

    /* 초대 링크 */
    var m = /[?&]room=([A-Za-z0-9]{4})/.exec(location.search);
    if (m) {
      $('codeInput').value = m[1].toUpperCase();
      setTimeout(function () { toast('초대 링크로 들어왔어요 · 코드 ' + m[1].toUpperCase()); }, 400);
    }

    /* 놀이방의 직접 추가한 벌칙도 가져오기 */
    try {
      if (window.firebase && window.firebase.database && window.FDNet.available()) {
        window.firebase.database().ref('tosil_story/playroom/rouletteCustom').once('value').then(function (s) {
          var v = s.val() || {};
          Object.keys(v).forEach(function (k) {
            var l = v[k] && v[k].label;
            if (l && App.penList.indexOf(l) === -1) App.penList.push(l);
          });
        }).catch(function () { });
      }
    } catch (e) { }
  }

  bind();
})();
