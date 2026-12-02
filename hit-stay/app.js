/* HIT, STAY — 화면 · 진행 (로비 / 대기실 / 테이블) */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var SVG_GO = '';

  var App = {
    me: { id: '', name: '' },
    mode: '',            // solo | host | guest
    engine: null,
    room: null,
    pub: null,
    priv: null,
    screen: 'entry',
    raiseAmt: null,
    shownResult: null,
    lastTurnKey: '',
    sheetKind: '',
    joinCode: ''
  };

  /* ───────── 저장 / 신원 ───────── */
  function storeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function storeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function sessionGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function sessionSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }

  function myPid() {
    var k = 'hitstay.pid';
    var v = sessionGet(k);
    if (!v) {
      v = 'p' + Math.random().toString(36).slice(2, 10);
      sessionSet(k, v);
    }
    return v;
  }

  App.me.id = myPid();
  App.me.name = storeGet('hitstay.nick') || '';

  /* 보안 규칙이 익명 로그인을 요구합니다 — 플레이어 id로 쓸 익명 uid를 먼저 받아 옵니다 */
  function withUid(cb) {
    var net = window.HitStayNet;
    if (!net || typeof net.ready !== 'function') { cb(null); return; }
    net.ready().then(function (uid) {
      if (uid) App.me.id = uid;
      cb(uid || null);
    }).catch(function () { cb(null); });
  }

  function nickname() {
    var el = $('#nickInput');
    var v = (el && el.value || '').trim().slice(0, 8);
    if (!v) v = App.me.name || '플레이어';
    App.me.name = v;
    storeSet('hitstay.nick', v);
    return v;
  }

  /* ───────── 화면 전환 ───────── */
  function showScreen(name) {
    if (App.screen === name) return;
    App.screen = name;
    $('#screenEntry').classList.toggle('hidden', name !== 'entry');
    $('#screenWait').classList.toggle('hidden', name !== 'wait');
    $('#screenGame').classList.toggle('hidden', name !== 'game');
  }

  function toast(text, ms) {
    var t = $('#toast');
    t.textContent = text;
    t.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.add('hidden'); }, ms || 2200);
  }

  /* ───────── 시트 ───────── */
  function openSheet(html, kind) {
    App.sheetKind = kind || 'plain';
    $('#sheetPanel').innerHTML = html;
    $('#sheet').classList.remove('hidden');
  }
  function closeSheet() {
    App.sheetKind = '';
    $('#sheet').classList.add('hidden');
  }
  $('#sheet').addEventListener('click', function (e) {
    if (e.target.id === 'sheet' || e.target.dataset.close === '1') closeSheet();
  });

  /* ───────── 게임 방법 ───────── */
  var RULES_HTML = '' +
    '<h3 class="sheet__title">HIT, STAY</h3>' +
    '<p class="sheet__sub">데블스 플랜 시즌3 6일차 메인매치 · 2~5명</p>' +
    '<div class="rules">' +
    '<h4>카드 35장</h4>' +
    '<p><b>7</b>×1 · <b>6</b>×2 · <b>5</b>×3 · <b>4</b>×4 · <b>3</b>×5 · <b>2</b>×6 · <b>1</b>×7 · <b>-1</b>×7 — 라운드마다 새로 섞습니다.</p>' +
    '<h4>라운드 순서</h4>' +
    '<ul>' +
    '<li><b>기본 베팅</b> — 전원 같은 칩을 냅니다. 최소 보유자의 칩을 넘지 않습니다.</li>' +
    '<li><b>한계 숫자</b> — 8면체 주사위(5~12)를 굴립니다.</li>' +
    '<li><b>카드 3장</b> — 1장은 모두에게 공개, 2장은 나만 봅니다.</li>' +
    '<li><b>1차 베팅</b> — 선부터 체크·콜·레이즈·폴드. 총 베팅 상한은 라운드 시작 시 가장 적은 사람의 칩.</li>' +
    '<li><b>HIT / STAY</b> — HIT은 카드 1장 추가(전체 공개), STAY는 멈춤. 모두 STAY하거나 덱이 떨어지면 끝.</li>' +
    '<li><b>2차 베팅</b> — 1차와 같습니다. 한 명만 남으면 팟을 바로 가져갑니다.</li>' +
    '</ul>' +
    '<h4>승리</h4>' +
    '<ul>' +
    '<li>한계 이하 중 <b>한계에 가장 가까운 사람</b></li>' +
    '<li>합이 같으면 <b>카드 장수가 많은 사람</b></li>' +
    '<li>전원이 한계를 넘었으면 <b>가장 적게 넘은 사람</b></li>' +
    '<li>합·장수까지 같으면 <b>팟 균등 분배</b> (나머지 칩은 선부터 시계 방향)</li>' +
    '</ul>' +
    '<h4>탈락</h4>' +
    '<p>라운드가 끝날 때 칩이 0개 이하인 사람은 탈락. 마지막 한 명이 우승합니다. 모두 칩 30개로 시작합니다.</p>' +
    '</div>' +
    '<button class="btn btn--line btn--wide" data-guide="1" style="margin-top:12px" type="button">📖 용어 · 승패 예시 가이드</button>' +
    '<button class="btn btn--primary btn--wide" data-close="1" style="margin-top:8px" type="button">알겠어요</button>';

  /* ───────── 초보자 게임 가이드 (용어 · 승패 예시) ───────── */
  function gl(ko, en, desc) {
    return '<div class="gloss__row"><span class="gloss__t">' + ko +
      (en ? '<em>' + en + '</em>' : '') + '</span><span>' + desc + '</span></div>';
  }
  function ex(q, a) {
    return '<div class="ex"><span class="ex__q">' + q + '</span>' + a + '</div>';
  }

  var GUIDE_HTML = '' +
    '<h3 class="sheet__title">게임 가이드</h3>' +
    '<p class="sheet__sub">처음이라면 이것만 보면 돼요 · 용어와 승패 예시</p>' +
    '<div class="rules">' +
    '<h4>한 줄 요약</h4>' +
    '<p><b>한계 숫자</b>에 가장 가까운 사람이 이깁니다. 넘으면 최하위예요. 카드를 더 받을지(<b>HIT</b>), 여기서 멈출지(<b>STAY</b>)를 고르는 눈치 싸움입니다.</p>' +
    '<h4>한 판 흐름</h4>' +
    '<ul>' +
    '<li>전원 <b>기본 베팅</b>으로 칩을 냅니다.</li>' +
    '<li><b>한계 숫자</b>가 주사위로 공개됩니다.</li>' +
    '<li>카드 3장 중 1장을 공개하고 <b>1차 베팅</b>.</li>' +
    '<li><b>선</b>부터 HIT / STAY — HIT으로 받은 카드는 모두에게 공개됩니다.</li>' +
    '<li><b>2차 베팅</b> 뒤 판정 — 팟은 이긴 사람이 가져갑니다.</li>' +
    '</ul>' +
    '<h4>용어</h4>' +
    '<div class="gloss">' +
    gl('한계 숫자', 'Limit', '매 라운드 8면체 주사위로 정해지는 목표 합(5~12). 이 숫자에 가장 가까운 사람이 이기고, 넘으면 최하위가 됩니다.') +
    gl('팟', 'Pot', '이번 라운드에 모두가 낸 칩이 모인 곳. 이긴 사람이 전부 가져갑니다.') +
    gl('기본 베팅', 'Ante', '카드를 받기 전에 전원이 의무로 내는 칩. 스피드는 2라운드마다 1칩씩, 원작은 10라운드마다 1칩씩 오르고, 가장 칩이 적은 사람을 넘지 않습니다.') +
    gl('체크', 'Check', '아직 아무도 올리지 않았을 때, 칩을 더 내지 않고 차례를 넘깁니다.') +
    gl('콜', 'Call', '앞 사람이 올린 만큼 똑같이 맞춰 냅니다.') +
    gl('레이즈', 'Raise', '앞 사람보다 더 올려서 겁니다. 뒤 사람들은 그만큼 맞추거나 폴드해야 합니다.') +
    gl('폴드', 'Fold / 포기', '이번 라운드를 포기합니다. 이미 낸 칩은 돌려받지 못합니다.') +
    gl('베팅 상한', 'Cap', '이번 라운드에서 한 사람이 낼 수 있는 총 칩의 최대치. 라운드 시작 때 칩이 가장 적은 사람을 기준으로 정해집니다.') +
    gl('HIT', '', '카드 1장을 더 받습니다. 받은 카드는 모두에게 공개되고 합이 그만큼 커집니다. 한계를 넘으면 곤란해집니다.') +
    gl('STAY', '', '여기서 멈춥니다. 합을 그대로 두고 승부합니다.') +
    gl('선', 'First', '베팅과 HIT / STAY를 가장 먼저 하는 사람(‘선’ 배지). 다음 라운드에는 다음 사람에게 넘어가고, 팟을 나눌 때 남는 칩도 선부터 받습니다.') +
    '</div>' +
    '<h4>승패 예시</h4>' +
    ex('한계를 넘으면', '한계가 <b>13</b>이라고 가정할 때 <b>12 vs 14</b> → <span class="ex__win">12 승리!</span><br>' +
      '14는 한계를 넘어서 아무리 커도 최하위입니다. <em>(실제 한계는 주사위로 5~12가 나옵니다. 쉽게 보려고 13으로 잡은 예시예요.)</em>') +
    ex('둘 다 안 넘었을 때', '한계 <b>10</b>일 때 <b>9 vs 7</b> → <span class="ex__win">9 승리</span><br>' +
      '넘지 않은 사람 중에서 한계에 더 가까운 쪽이 이깁니다.') +
    ex('합이 같을 때', '한계 <b>9</b>일 때 둘 다 합 <b>8</b> → <span class="ex__win">카드 장수가 많은 쪽 승리</span><br>' +
      '3장 vs 4장이면 4장이 이깁니다. 장수까지 같으면 팟을 똑같이 나눕니다.') +
    ex('남은 사람이 전부 넘었을 때', '한계 <b>8</b>일 때 <b>9 vs 10</b> → <span class="ex__win">9 승리</span><br>' +
      '가장 적게 넘은 사람이 이깁니다.') +
    '<h4>-1 카드 활용 팁</h4>' +
    '<p><b>-1</b>은 합을 1 줄이면서 카드 장수는 1장 늘려 줍니다. 그래서 <b>한계를 살짝 넘었을 때</b> HIT으로 -1이 나오면 딱 한계에 맞출 수 있고, 합이 같을 때 장수 우위도 챙깁니다. 반대로 합이 한참 모자랄 때 받으면 한계에서 더 멀어지니, 넘친 판을 되돌리는 카드로 기억해 두세요.</p>' +
    '</div>' +
    '<button class="btn btn--line btn--wide" data-rules="1" style="margin-top:12px" type="button">게임 방법 전체 보기</button>' +
    '<button class="btn btn--primary btn--wide" data-close="1" style="margin-top:8px" type="button">닫기</button>';

  function openRules() {
    openSheet(RULES_HTML, 'rules');
    $('#sheetPanel').scrollTop = 0;
  }
  function openGuide() {
    openSheet(GUIDE_HTML, 'guide');
    $('#sheetPanel').scrollTop = 0;
  }

  $('#btnRules').addEventListener('click', openRules);
  $('#btnGuideLobby').addEventListener('click', openGuide);
  $('#btnGuide').addEventListener('click', openGuide);

  /* ───────── 덱 분포 ───────── */
  function deckLeftCounts(pub) {
    var left = { '7': 1, '6': 2, '5': 3, '4': 4, '3': 5, '2': 6, '1': 7, '-1': 7 };
    (pub.players || []).forEach(function (p) {
      (p.revealed || []).forEach(function (v) { if (left[v] != null) left[v] -= 1; });
    });
    var hand = (App.priv && App.priv.hand) || [];
    hand.forEach(function (h) { if (!h.rev && left[h.v] != null) left[h.v] -= 1; });
    return left;
  }

  function openDeckSheet() {
    var pub = App.pub;
    if (!pub) return;
    var left = deckLeftCounts(pub);
    var order = ['7', '6', '5', '4', '3', '2', '1', '-1'];
    var total = 0;
    order.forEach(function (v) { total += Math.max(0, left[v]); });
    var html = '<h3 class="sheet__title">남은 카드</h3>' +
      '<p class="sheet__sub">공개된 카드와 내 패를 뺀 나머지 · 합 ' + total + '장 / 덱 ' + pub.deckLeft + '장</p><div class="deckgrid">';
    order.forEach(function (v) {
      var n = Math.max(0, left[v]);
      var maxN = ({ '7': 1, '6': 2, '5': 3, '4': 4, '3': 5, '2': 6, '1': 7, '-1': 7 })[v];
      html += '<div class="deckrow"><span class="deckrow__v">' + (v === '-1' ? '-1' : '+' + v) + '</span>' +
        '<span class="deckrow__bar"><i style="width:' + (n / maxN * 100) + '%"></i></span>' +
        '<span class="deckrow__n">' + n + ' / ' + maxN + '</span></div>';
    });
    html += '</div><button class="btn btn--dark btn--wide" data-close="1" style="margin-top:14px" type="button">닫기</button>';
    openSheet(html, 'deck');
  }

  /* ───────── 로비 버튼 ───────── */
  $('#nickInput').value = App.me.name;
  $('#btnDeck').addEventListener('click', openDeckSheet);

  $('#btnCreate').addEventListener('click', function () {
    if (!window.HitStayNet || !window.HitStayNet.available()) {
      toast('실시간 연결을 불러오지 못했어요. 잠시 뒤 다시 시도하거나 혼자 AI 대전을 해 주세요.');
      return;
    }
    var name = nickname();
    withUid(function (uid) {
      if (!uid) { toast('실시간 로그인에 실패했어요. 네트워크를 확인한 뒤 다시 시도해 주세요.'); return; }
      createHostRoom(name);
    });
  });

  $('#btnSolo').addEventListener('click', function () {
    var name = nickname();
    startSolo(name);
  });

  $('#btnJoin').addEventListener('click', function () {
    if (!window.HitStayNet || !window.HitStayNet.available()) {
      toast('실시간 연결을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.');
      return;
    }
    var code = ($('#codeInput').value || '').trim().toUpperCase();
    if (code.length !== 4) { toast('4자리 방 코드를 입력해 주세요.'); return; }
    var name = nickname();
    withUid(function (uid) {
      if (!uid) { toast('실시간 로그인에 실패했어요. 네트워크를 확인한 뒤 다시 시도해 주세요.'); return; }
      joinRoom(code, name);
    });
  });

  $('#codeInput').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); $('#btnJoin').click(); }
  });
  $('#codeInput').addEventListener('input', function () {
    this.value = this.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  });
  $('#nickInput').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); $('#btnCreate').click(); }
  });

  /* ───────── 방 만들기 / 참가 ───────── */
  function attachLocal(engine) {
    engine.onState = function (pub) { routeState(pub); };
    engine.onPrivate = function (pid, priv) {
      if (pid === App.me.id) { App.priv = priv; if (App.screen === 'game') renderMine(); }
    };
  }

  function startSolo(name) {
    App.mode = 'solo';
    App.engine = new window.HitStayEngine({ hostId: App.me.id });
    attachLocal(App.engine);
    App.engine.addPlayer(App.me.id, name, false);
    for (var i = 0; i < 3; i++) App.engine.addBot();
    App.engine.startGame();
  }

  function createHostRoom(name) {
    App.mode = 'host';
    var engine = new window.HitStayEngine({ hostId: App.me.id });
    App.engine = engine;
    attachLocal(engine);
    var room = new window.HitStayNet.HostRoom(engine, App.me.id, name);
    room.onLocal = function (pub) { routeState(pub); };
    room.onLocalPrivate = function (pid, priv) {
      if (pid === App.me.id) { App.priv = priv; if (App.screen === 'game') renderMine(); }
    };
    App.room = room;
    engine.addPlayer(App.me.id, name, false);
    showScreen('wait');
    renderWait(engine.publicState());
    room.open().then(function (code) {
      App.joinCode = code;
      toast('방이 열렸어요. 코드 ' + code);
    }).catch(function (err) {
      console.warn('[hitstay] host open', err);
      toast('방을 열지 못했어요. 네트워크를 확인해 주세요.');
      App.room = null;
      App.engine = null;
      showScreen('entry');
    });
  }

  function joinRoom(code, name) {
    App.mode = 'guest';
    App.joinCode = code;
    var room = new window.HitStayNet.GuestRoom(code, App.me.id, name, {
      onState: function (pub) { routeState(pub); },
      onPrivate: function (priv) { App.priv = priv; if (App.screen === 'game') renderMine(); },
      onHostGone: function () { toast('방장 연결이 끊겼어요.'); },
      onDenied: function () {
        toast('이미 게임이 시작된 방이에요. 끝나면 다시 들어와 주세요.', 3600);
        if (App.room) { App.room.leave(); App.room = null; }
        App.pub = null; App.priv = null;
        showScreen('entry');
      }
    });
    App.room = room;
    showScreen('wait');
    $('#roomCode').textContent = code;
    $('#seatList').innerHTML = '<li class="seat seat--empty"><span class="seat__no">·</span><span class="seat__name">방에 들어가는 중…</span></li>';
    room.join().then(function () {
      toast('방 ' + code + '에 들어왔어요');
    }).catch(function (err) {
      console.warn('[hitstay] join', err);
      toast(err && err.message === 'room-not-found' ? '그 코드의 방을 찾지 못했어요.' : '방에 들어가지 못했어요.');
      App.room = null;
      showScreen('entry');
    });
  }

  /* ───────── 상태 라우팅 ───────── */
  function toArr(v) {
    if (!v) return [];
    if (Array.isArray(v)) return v;
    if (typeof v === 'object') return Object.keys(v).map(function (k) { return v[k]; });
    return [v];
  }

  /* Firebase는 빈 배열을 지우고 객체로 돌려주기도 해서 모양을 맞춰 둡니다 */
  function normalize(pub) {
    pub.players = toArr(pub.players).map(function (p) {
      return Object.assign({ chips: 0, cardCount: 0, revealed: [], committed: 0, streetBet: 0 }, p, {
        revealed: toArr(p.revealed),
        cardCount: p.cardCount == null ? 0 : p.cardCount
      });
    });
    pub.log = toArr(pub.log);
    if (pub.results) {
      pub.results.rows = toArr(pub.results.rows).map(function (r) {
        return Object.assign({}, r, { hand: toArr(r.hand) });
      });
      pub.results.winnerIds = toArr(pub.results.winnerIds);
      pub.results.eliminated = toArr(pub.results.eliminated);
      if (pub.results.gameover) pub.results.gameover.ranking = toArr(pub.results.gameover.ranking);
    }
    if (pub.deckLeft == null) pub.deckLeft = 0;
    if (pub.pot == null) pub.pot = 0;
    return pub;
  }

  function routeState(pub) {
    if (!pub) return;
    pub = normalize(pub);
    App.pub = pub;
    if (pub.phase === 'lobby') {
      if (App.screen !== 'wait') showScreen('wait');
      renderWait(pub);
      return;
    }
    if (App.screen !== 'game') showScreen('game');
    renderGame(pub);
    maybeSheet(pub);
  }

  /* ───────── 대기실 ───────── */
  function renderWait(pub) {
    var host = pub.hostId === App.me.id;
    $('#roomCode').textContent = pub.code || '····';
    $('#hostOpts').classList.toggle('hidden', !host);
    $('#btnStart').classList.toggle('hidden', !host);

    var bots = pub.players.filter(function (p) { return p.bot; }).length;
    $('#botCount').textContent = bots;
    var seg = $('#modeSeg');
    Array.prototype.forEach.call(seg.querySelectorAll('button'), function (b) {
      b.classList.toggle('on', b.dataset.mode === pub.mode);
    });

    var list = $('#seatList');
    var html = '';
    pub.players.forEach(function (p, i) {
      html += '<li class="seat' + (p.bot ? ' seat--bot' : '') + '">' +
        '<span class="seat__no">' + (i + 1) + '</span>' +
        '<span class="seat__name">' + esc(p.name) + (p.id === App.me.id ? ' (나)' : '') + '</span>' +
        (p.bot ? '<span class="seat__tag">AI</span>' : '') +
        (p.id === pub.hostId ? '<span class="seat__tag">방장</span>' : '') +
        '</li>';
    });
    for (var i = pub.players.length; i < 5; i++) {
      html += '<li class="seat seat--empty"><span class="seat__no">' + (i + 1) + '</span><span class="seat__name">빈 자리</span></li>';
    }
    list.innerHTML = html;

    var n = pub.players.length;
    var hint = $('#waitHint');
    if (host) {
      hint.textContent = n < 2
        ? '2명 이상 모이면 시작할 수 있어요 (AI를 추가해도 됩니다)'
        : n + '명으로 시작할 수 있어요 · 최대 5명';
      $('#btnStart').disabled = n < 2;
    } else {
      hint.textContent = '방장이 시작하기를 기다리는 중… (' + n + '/5)';
    }
  }

  $('#btnCopy').addEventListener('click', function () {
    var code = (App.pub && App.pub.code) || App.joinCode;
    if (!code) return;
    var base = location.origin + location.pathname.replace(/index\.html$/, '');
    var url = base + '?room=' + code;
    copyText(url).then(function () { toast('초대 링크를 복사했어요 · ' + code); })
      .catch(function () { toast('링크: ' + url, 5000); });
  });

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (res, rej) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        ok ? res() : rej(new Error('copy-failed'));
      } catch (e) { rej(e); }
    });
  }

  $('#hostOpts').addEventListener('click', function (e) {
    var b = e.target.closest('[data-bot]');
    if (b) {
      var d = Number(b.dataset.bot);
      if (!App.engine) return;
      if (d > 0) {
        if (App.pub.players.length >= 5) return toast('5명까지만 들어갈 수 있어요');
        App.engine.addBot();
      } else {
        App.engine.removeLastBot();
      }
      return;
    }
    var m = e.target.closest('[data-mode]');
    if (m && App.engine) App.engine.setMode(m.dataset.mode);
  });

  $('#btnStart').addEventListener('click', function () {
    if (!App.engine) return;
    if (App.pub && App.pub.players.length < 2) return toast('2명 이상 필요해요');
    App.engine.startGame();
  });

  $('#btnLeave').addEventListener('click', leaveAll);

  function leaveAll() {
    if (App.engine) { App.engine.destroy(); App.engine = null; }
    if (App.room) {
      if (App.room.leave) App.room.leave();
      if (App.room.close) App.room.close();
      App.room = null;
    }
    App.pub = null; App.priv = null; App.mode = ''; App.shownResult = null;
    closeSheet();
    showScreen('entry');
  }

  /* ───────── 게임 화면 ───────── */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function mePub() {
    var pub = App.pub;
    if (!pub) return null;
    return pub.players.filter(function (p) { return p.id === App.me.id; })[0] || null;
  }

  function cardHTML(v, cls) {
    var neg = v < 0;
    return '<i class="card' + (neg ? ' card--neg' : '') + (cls ? ' ' + cls : '') + '">' + (neg ? v : '+' + v) + '</i>';
  }
  function hideHTML(n, cls) {
    var s = '';
    for (var i = 0; i < n; i++) s += '<i class="card card--hide' + (cls ? ' ' + cls : '') + '">?</i>';
    return s;
  }

  function renderGame(pub) {
    var me = mePub();
    $('#roundTag').textContent = 'R' + pub.round;
    $('#metaTag').textContent = '기본 ' + pub.ante + '칩 · 덱 ' + pub.deckLeft + '장' +
      (pub.mode === 'original' ? ' · 원작' : ' · 스피드');
    $('#limitNum').textContent = pub.limit || '–';
    $('#potNum').textContent = pub.pot;
    $('#capNum').textContent = pub.cap;

    renderTurn(pub, me);
    renderOpps(pub);
    renderMine();
    renderActions(pub, me);

    /* 내 차례 알림 */
    var key = pub.phase + ':' + pub.turnSeat + ':' + pub.round + ':' + (pub.results ? 'r' : '');
    var myTurn = me && pub.turnSeat === me.seat &&
      (pub.phase === 'bet1' || pub.phase === 'bet2' || pub.phase === 'hitstay');
    if (myTurn && App.lastTurnKey !== key) {
      try { if (navigator.vibrate) navigator.vibrate([28, 40, 28]); } catch (e) {}
      document.title = '내 차례 · HIT, STAY';
    } else if (!myTurn) {
      document.title = 'HIT, STAY';
    }
    if (myTurn) App.lastTurnKey = key;
  }

  function renderTurn(pub, me) {
    var bar = $('#turnBar');
    var txt = $('#turnText');
    var timer = $('#turnTimer');
    var turnP = pub.players.filter(function (p) { return p.seat === pub.turnSeat; })[0];
    var myTurn = me && turnP && turnP.id === me.id;
    bar.classList.toggle('is-me', !!myTurn);

    if (pub.phase === 'reveal') {
      txt.textContent = me && !me.revealReady ? '공개할 카드 1장을 고르세요' : '모두 카드를 고르는 중…';
    } else if (pub.phase === 'bet1') {
      txt.textContent = myTurn ? '내 차례 · 1차 베팅' : (turnP ? turnP.name + ' 베팅 중…' : '1차 베팅');
    } else if (pub.phase === 'bet2') {
      txt.textContent = myTurn ? '내 차례 · 2차 베팅' : (turnP ? turnP.name + ' 베팅 중…' : '2차 베팅');
    } else if (pub.phase === 'hitstay') {
      txt.textContent = myTurn ? '내 차례 · HIT or STAY' : (turnP ? turnP.name + ' 선택 중…' : 'HIT / STAY');
    } else if (pub.phase === 'showdown') {
      txt.textContent = '판정';
    } else {
      txt.textContent = '게임 종료';
    }
    if (pub.turnEndsAt && turnP && !turnP.bot && (pub.phase === 'bet1' || pub.phase === 'bet2' || pub.phase === 'hitstay')) {
      var left = Math.max(0, Math.round((pub.turnEndsAt - Date.now()) / 1000));
      timer.textContent = left <= 45 ? left + '초' : '';
    } else {
      timer.textContent = '';
    }
  }

  function renderOpps(pub) {
    var box = $('#opps');
    var others = pub.players.filter(function (p) { return p.id !== App.me.id; });
    var html = '';
    others.forEach(function (p) {
      var hidden = Math.max(0, p.cardCount - p.revealed.length);
      var cls = 'opp';
      if (p.id === (pub.players.filter(function (x) { return x.seat === pub.turnSeat; })[0] || {}).id) cls += ' opp--turn';
      if (p.folded) cls += ' opp--fold';
      if (p.out) cls += ' opp--out';

      var cards = '';
      p.revealed.forEach(function (v) { cards += cardHTML(v); });
      cards += hideHTML(hidden);

      var badges = '';
      if (pub.firstSeat === p.seat && pub.phase !== 'lobby') badges += '<span class="badge badge--first">선</span>';
      if (p.folded) badges += '<span class="badge">폴드</span>';
      else if (p.out) badges += '<span class="badge">탈락</span>';
      else if (p.stayed) badges += '<span class="badge badge--stay">STAY</span>';
      if (p.streetBet > 0) badges += '<span class="badge badge--bet">' + p.streetBet + '</span>';
      if (!p.online) badges += '<span class="badge">끊김</span>';
      if (!badges) badges = '<span class="badge">' + (p.cardCount ? p.cardCount + '장' : '대기') + '</span>';

      html += '<div class="' + cls + '">' +
        '<div class="opp__head"><span class="opp__name">' + esc(p.name) + '</span>' +
        '<span class="opp__chips">' + p.chips + '</span></div>' +
        '<div class="opp__cards">' + cards + '</div>' +
        '<div class="opp__foot">' + badges + '</div>' +
        '</div>';
    });
    box.innerHTML = html;
  }

  function renderMine() {
    var pub = App.pub;
    var me = mePub();
    var box = $('#mine');
    if (!pub || !me) { box.innerHTML = ''; return; }
    var priv = App.priv || { hand: [], total: 0 };
    var hand = priv.hand || [];
    var total = priv.total || 0;
    var diff = (pub.limit || 0) - total;
    var pickable = pub.phase === 'reveal' && !me.revealReady;

    var cards = '';
    hand.forEach(function (h, i) {
      if (h.rev) cards += cardHTML(h.v, 'card--self');
      else if (pickable) cards += '<i class="card card--self card--hide card--pickable" data-pick="' + i + '">' + (h.v < 0 ? h.v : '+' + h.v) + '</i>';
      else cards += '<i class="card card--self card--hide">' + (h.v < 0 ? h.v : '+' + h.v) + '</i>';
    });
    if (!hand.length) cards = '<span class="mine__hint">카드를 기다리는 중…</span>';

    var sumTxt = '합 <b>' + total + '</b> <em>' +
      (diff > 0 ? '한계까지 ' + diff : diff === 0 ? '딱 한계' : Math.abs(diff) + ' 초과') + '</em>';

    var isTurn = pub.turnSeat === me.seat && (pub.phase === 'bet1' || pub.phase === 'bet2' || pub.phase === 'hitstay');
    box.className = 'mine' + (isTurn ? ' mine--turn' : '');
    box.innerHTML =
      '<div class="mine__head">' +
      '<span class="mine__name">' + esc(me.name) + '</span>' +
      '<span class="mine__chips">◈ ' + me.chips + '</span>' +
      '<span class="mine__sum">' + sumTxt + '</span>' +
      '</div>' +
      '<div class="mine__cards">' + cards + '</div>';
  }

  $('#mine').addEventListener('click', function (e) {
    var c = e.target.closest('[data-pick]');
    if (!c) return;
    var i = Number(c.dataset.pick);
    act('reveal', i);
  });

  /* ───────── 액션 바 ───────── */
  function renderActions(pub, me) {
    var bar = $('#actionBar');
    if (!me) { bar.innerHTML = '<div class="waitmsg">관전 중</div>'; return; }

    if (pub.phase === 'reveal') {
      if (!me.revealReady) {
        bar.innerHTML = '<div class="waitmsg">공개할 카드를 하나 탭하세요</div>';
      } else {
        bar.innerHTML = '<div class="waitmsg">공개 완료 · 다른 사람을 기다리는 중…</div>';
      }
      return;
    }

    if (pub.phase === 'bet1' || pub.phase === 'bet2') {
      if (me.folded) { bar.innerHTML = '<div class="waitmsg">폴드했어요 · 다음 라운드를 기다립니다</div>'; return; }
      if (pub.turnSeat !== me.seat) {
        App._raising = false;
        App.raiseAmt = null;
        var turnP = pub.players.filter(function (p) { return p.seat === pub.turnSeat; })[0];
        bar.innerHTML = '<div class="waitmsg">' + (turnP ? esc(turnP.name) + ' 님 차례를 기다리는 중…' : '베팅 진행 중…') + '</div>';
        return;
      }
      /* 내 차례 */
      var call = pub.currentBet - me.streetBet;
      var room = pub.maxBet - pub.currentBet;
      if (App.raiseAmt == null) {
        App.raiseAmt = Math.min(pub.maxBet, pub.currentBet + Math.max(1, Math.round(pub.pot * 0.4)));
      }
      var minRaise = pub.currentBet + 1;
      if (App.raiseAmt < minRaise) App.raiseAmt = minRaise;
      if (App.raiseAmt > pub.maxBet) App.raiseAmt = pub.maxBet;

      var html = '';
      if (App.raiseAmt > 0 && App.raiseAmt !== null && App._raising) {
        html = '<div class="raisebox">' +
          '<button class="raisebox__btn" data-raise="-1" type="button">−</button>' +
          '<span class="raisebox__amt">' + App.raiseAmt + '</span>' +
          '<button class="raisebox__btn" data-raise="1" type="button">+</button>' +
          '<button class="alt" data-confirm-raise="1" type="button">레이즈</button>' +
          '<button class="alt alt--dim" data-cancel-raise="1" type="button">취소</button>' +
          '</div>';
        bar.innerHTML = html;
        return;
      }

      html = '<div class="acts">';
      if (call <= 0) {
        html += '<button class="act" data-act="check" type="button">체크<small>베팅 없이 넘기기</small></button>';
      } else {
        html += '<button class="act" data-act="call" type="button">콜 ' + call + '<small>' + call + '칩 더 내기</small></button>';
      }
      if (room > 0 && pub.maxBet > pub.currentBet) {
        html += '<button class="act act--primary" data-act="raise" type="button">레이즈<small>최대 ' + pub.maxBet + '칩</small></button>';
      } else {
        html += '<button class="act" type="button" disabled>레이즈<small>상한 도달</small></button>';
      }
      html += '<button class="act act--wide act--fold" data-act="fold" type="button">폴드</button>';
      html += '</div>';
      bar.innerHTML = html;
      return;
    }

    if (pub.phase === 'hitstay') {
      if (me.folded) { bar.innerHTML = '<div class="waitmsg">폴드했어요</div>'; return; }
      if (pub.turnSeat !== me.seat) {
        var tp = pub.players.filter(function (p) { return p.seat === pub.turnSeat; })[0];
        bar.innerHTML = '<div class="waitmsg">' + (tp ? esc(tp.name) + ' 님 선택을 기다리는 중…' : 'HIT / STAY 진행 중…') + '</div>';
        return;
      }
      bar.innerHTML = '<div class="acts">' +
        '<button class="act act--hit" data-hit="1" type="button">HIT<small>카드 1장 더 (공개)</small></button>' +
        '<button class="act act--stay" data-hit="0" type="button">STAY<small>여기서 멈추기</small></button>' +
        '</div>';
      return;
    }

    if (pub.phase === 'showdown') {
      var host = pub.hostId === App.me.id;
      bar.innerHTML = (host
        ? '<button class="act act--primary act--wide" data-next="1" type="button">다음 라운드<small>결과를 확인했어요</small></button>'
        : '<div class="waitmsg">결과 확인 중…</div>');
      return;
    }

    if (pub.phase === 'gameover') {
      var host2 = pub.hostId === App.me.id;
      bar.innerHTML = (host2
        ? '<div class="acts"><button class="act act--primary" data-rematch="1" type="button">다시 하기</button>' +
          '<button class="act act--fold" data-leave="1" type="button">나가기</button></div>'
        : '<button class="act act--fold act--wide" data-leave="1" type="button">나가기</button>');
      return;
    }

    bar.innerHTML = '';
  }

  $('#actionBar').addEventListener('click', function (e) {
    var t = e.target.closest('button');
    if (!t) return;

    if (t.dataset.act === 'check' || t.dataset.act === 'call' || t.dataset.act === 'fold') {
      App.raiseAmt = null;
      act('bet', { action: t.dataset.act });
      return;
    }
    if (t.dataset.act === 'raise') {
      App._raising = true;
      App.raiseAmt = null;
      renderActions(App.pub, mePub());
      return;
    }
    if (t.dataset.raise) {
      var d = Number(t.dataset.raise);
      var pub = App.pub;
      var min = pub.currentBet + 1;
      App.raiseAmt = Math.max(min, Math.min(pub.maxBet, (App.raiseAmt || min) + d));
      renderActions(pub, mePub());
      return;
    }
    if (t.dataset.confirmRaise) {
      var amt = App.raiseAmt;
      App._raising = false;
      App.raiseAmt = null;
      act('bet', { action: 'raise', amount: amt });
      return;
    }
    if (t.dataset.cancelRaise) {
      App._raising = false;
      App.raiseAmt = null;
      renderActions(App.pub, mePub());
      return;
    }
    if (t.dataset.hit) {
      act('hitstay', t.dataset.hit === '1' ? 'hit' : 'stay');
      return;
    }
    if (t.dataset.next) { act('next'); return; }
    if (t.dataset.rematch) { act('rematch'); return; }
    if (t.dataset.leave) { leaveAll(); return; }
  });

  /* ───────── 결과 시트 ───────── */
  function maybeSheet(pub) {
    /* 새 게임은 라운드가 1부터 다시 시작 — 축하 기록도 리셋 */
    if (pub.round < (App.celebrated || 0)) App.celebrated = 0;
    if (pub.results && pub.phase === 'showdown') {
      var key = 'r' + pub.round + ':' + (pub.results.kind || '');
      if (App.shownResult !== key) {
        App.shownResult = key;
        openResultSheet(pub);
      }
      return;
    }
    if (pub.phase === 'gameover') {
      if (App.shownResult !== 'over') {
        App.shownResult = 'over';
        openGameOverSheet(pub);
      }
      return;
    }
    if (pub.phase === 'reveal' && App.sheetKind === 'result') closeSheet();
  }

  function miniCards(hand) {
    var s = '';
    (hand || []).forEach(function (v) {
      s += '<i class="card mini' + (v < 0 ? ' card--neg' : '') + '">' + (v > 0 ? '+' + v : v) + '</i>';
    });
    return s;
  }

  function openResultSheet(pub) {
    var r = pub.results || {};
    var host = pub.hostId === App.me.id;
    var html = '<h3 class="sheet__title">' + pub.round + '라운드 결과</h3>';

    if (r.kind === 'walkover') {
      html += '<p class="sheet__sub">모두 폴드 — 팟 ' + r.pot + '칩을 그대로 가져갑니다.</p>';
    } else {
      html += '<p class="sheet__sub">한계 ' + r.limit + ' · 팟 ' + r.pot + '칩' +
        (r.mode === 'over' ? ' · 전원 초과라 가장 적게 넘은 사람이 승리' : '') +
        (r.split ? ' · 합과 장수가 같아 균등 분배' : '') + '</p>';
    }

    var rows = (r.rows || []).slice().sort(function (a, b) {
      var aw = r.winnerIds && r.winnerIds.indexOf(a.id) >= 0;
      var bw = r.winnerIds && r.winnerIds.indexOf(b.id) >= 0;
      if (aw !== bw) return aw ? -1 : 1;
      return (b.sum || 0) - (a.sum || 0);
    });

    /* 폴드로 끝난 판은 남은 사람의 패를 공개하지 않습니다 */
    if (r.kind !== 'walkover') {
      html += '<div class="sheet__rows">';
      rows.forEach(function (row) {
        var win = r.winnerIds && r.winnerIds.indexOf(row.id) >= 0;
        var d = r.limit != null ? r.limit - row.sum : 0;
        html += '<div class="srow' + (win ? ' srow--win' : '') + '">' +
          '<span class="srow__name">' + esc(row.name) + (win ? ' 👑' : '') + '</span>' +
          '<span class="srow__cards">' + miniCards(row.hand) + '</span>' +
          '<span class="srow__sum">' + row.sum + '<em>' + (d >= 0 ? d + ' 남음' : Math.abs(d) + ' 초과') + '</em></span>' +
          '</div>';
      });
      html += '</div>';
    }

    var elim = (r.eliminated || []).map(function (id) {
      var p = pub.players.filter(function (x) { return x.id === id; })[0];
      return p ? p.name : '';
    }).filter(Boolean);
    if (elim.length) html += '<p class="sheet__sub">탈락: ' + esc(elim.join(', ')) + '</p>';

    html += host
      ? '<button class="btn btn--primary btn--wide" data-sheet-next="1" type="button">다음 라운드</button>'
      : '<button class="btn btn--dark btn--wide" data-close="1" type="button">닫기</button>';

    openSheet(html, 'result');

    /* 혼자 AI와 하는 판 — 내가 라운드를 이길 때마다 토실이 축하 파티 */
    var iWon = r.winnerIds && App.me && r.winnerIds.indexOf(App.me.id) >= 0;
    if (App.mode === 'solo' && iWon && window.TosiliParty && App.celebrated !== pub.round) {
      App.celebrated = pub.round;
      setTimeout(function () {
        window.TosiliParty.celebrate(pub.round, {
          unit: '라운드',
          note: '한계 ' + (r.limit == null ? '-' : r.limit) + '에 가장 가까웠어요! 팟 ' + (r.pot || 0) + '칩을 가져갔어요.',
          onNext: function () { closeSheet(); act('next'); }
        });
      }, 380);
    }
  }

  function openGameOverSheet(pub) {
    var g = (pub.results && pub.results.gameover) || {};
    var rank = g.ranking || [];
    var winner = rank.filter(function (p) { return p.id === g.winnerId; })[0];
    var host = pub.hostId === App.me.id;
    var html = '<h3 class="sheet__title">게임 종료</h3>' +
      '<p class="sheet__sub">' + (winner ? '🏆 우승 — ' + esc(winner.name) : '우승자 없음') + ' · ' + pub.round + '라운드</p>' +
      '<div class="sheet__rows">';
    rank.forEach(function (p, i) {
      html += '<div class="srow' + (p.id === g.winnerId ? ' srow--win' : '') + '">' +
        '<span class="srow__name">' + (i + 1) + '. ' + esc(p.name) + '</span>' +
        '<span class="srow__cards"></span>' +
        '<span class="srow__sum">' + p.chips + '<em>칩</em></span></div>';
    });
    html += '</div>';
    html += host
      ? '<div style="display:flex;gap:8px"><button class="btn btn--primary" style="flex:1" data-sheet-rematch="1" type="button">다시 하기</button>' +
        '<button class="btn btn--dark" style="flex:1" data-leave="1" type="button">나가기</button></div>'
      : '<button class="btn btn--dark btn--wide" data-leave="1" type="button">나가기</button>';
    openSheet(html, 'over');
  }

  $('#sheetPanel').addEventListener('click', function (e) {
    var t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.sheetNext) { closeSheet(); act('next'); return; }
    if (t.dataset.sheetRematch) { closeSheet(); act('rematch'); return; }
    if (t.dataset.leave) { leaveAll(); return; }
    if (t.dataset.guide) { openGuide(); return; }
    if (t.dataset.rules) { openRules(); return; }
  });

  /* ───────── 서버 액션 ───────── */
  function act(type, payload) {
    if (App.engine) {
      App.engine.act(App.me.id, type, payload);
      return;
    }
    if (App.room && App.room.send) App.room.send(type, payload);
  }

  /* ───────── 초대 링크 ───────── */
  (function initFromUrl() {
    var m = /[?&]room=([A-Za-z0-9]{4})/.exec(location.search);
    if (!m) return;
    var code = m[1].toUpperCase();
    App.joinCode = code;
    $('#codeInput').value = code;
    setTimeout(function () {
      toast('초대 링크로 들어왔어요 · 코드 ' + code + ' (닉네임 확인 후 참가)', 3200);
    }, 400);
  })();

  /* ───────── 타이머 갱신 ───────── */
  setInterval(function () {
    if (App.screen !== 'game' || !App.pub) return;
    renderTurn(App.pub, mePub());
  }, 500);

  /* ───────── 시작 ───────── */
  $('#nickInput').value = App.me.name;
  if (!App.me.name) setTimeout(function () { try { $('#nickInput').focus(); } catch (e) {} }, 200);

  window.HitStayApp = App;
})();
