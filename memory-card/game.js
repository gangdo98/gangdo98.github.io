/* 토실이 메모리 카드 — 판 짜기·뒤집기·기록·온라인 대결
   · 1인용: 시간·뒤집기 횟수로 별점, 최고 기록은 localStorage + 가족 기록(Firebase)
   · 2인용(한 폰): 번갈아 뒤집기. 짝을 맞추면 한 번 더, 많이 찾은 사람이 이긴다
   · 2인용(온라인): 4자리 방 코드·초대 링크. 방장이 고른 난이도와 셔플 시드로 두 폰이
     같은 판을 받고, 내 차례에만 뒤집을 수 있다. 상대가 뒤집는 카드도 실시간으로 보인다. */
(function () {
  'use strict';

  var D = window.MEMORYCARD;
  var LEVELS = D.levels;
  var PLAYERS = D.players;

  var BEST_KEY = 'mc.best.v1';
  var SOUND_KEY = 'mc.sound.v1';
  var LAST_KEY = 'mc.last.v1';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var S = {
    level: 'easy',
    mode: 'solo',           /* solo | duo | online */
    pairs: 6,
    deck: [],
    open: [],
    matched: 0,
    moves: 0,
    turn: 0,
    score: [0, 0],
    startAt: 0,
    elapsed: 0,
    timer: null,
    locked: false,
    playing: false,
    ended: false,
    sound: true,
    gen: 0
  };

  var O = {
    code: null,
    seat: null,
    room: null,
    seed: null,
    startedAt: 0,
    unsub: null,
    shown: false,
    busy: false
  };

  /* ───────── 작은 도구들 ───────── */
  function shuffleWith(arr, rand) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i -= 1) {
      var j = Math.floor(rand() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  /* 같은 시드 → 같은 순서 (온라인 두 폰이 같은 판을 받도록) */
  function rngFrom(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function fmt(sec) {
    var s = Math.max(0, Math.round(sec));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
  }
  function readJSON(key, fallback) {
    try {
      var v = JSON.parse(localStorage.getItem(key) || 'null');
      return v && typeof v === 'object' ? v : fallback;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }
  function say(text) {
    var el = $('#say');
    if (el) el.textContent = text;
  }
  var flashTimer = null;
  function flash(text) {
    var tip = $('#tip');
    if (!tip) return;
    tip.textContent = text;
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(function () { flashTimer = null; updateTip(); }, 2600);
  }

  /* ───────── 소리 ───────── */
  var ac = null;
  function audio() {
    if (!S.sound) return null;
    if (ac) return ac;
    try {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ac = new C();
    } catch (e) { ac = null; }
    return ac;
  }
  function tone(freq, dur, type, gain, delay) {
    var ctx = audio();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') ctx.resume();
      var t0 = ctx.currentTime + (delay || 0);
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = type || 'triangle';
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain || 0.06, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) {}
  }
  var SFX = {
    flip: function () { tone(560, 0.09, 'triangle', 0.05); },
    match: function () { tone(660, 0.1, 'sine', 0.06); tone(880, 0.16, 'sine', 0.05, 0.09); },
    miss: function () { tone(240, 0.16, 'sine', 0.045); },
    win: function () {
      [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.24, 'sine', 0.055, i * 0.11); });
    }
  };
  function buzz(ms) {
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
  }

  /* ───────── 기록 ───────── */
  function bests() { return readJSON(BEST_KEY, {}); }
  function bestOf(level) { return bests()[level] || null; }
  function isBetter(a, b) {
    if (!b) return true;
    if (a.moves !== b.moves) return a.moves < b.moves;
    return a.time < b.time;
  }
  function saveBest(level, rec) {
    var all = bests();
    all[level] = rec;
    writeJSON(BEST_KEY, all);
  }
  function bestText(level) {
    var b = bestOf(level);
    if (!b) return '첫 도전';
    return '최고 ' + b.moves + '번 · ' + fmt(b.time);
  }
  function starsFor(moves, pairs) {
    if (moves <= Math.ceil(pairs * 1.45)) return 3;
    if (moves <= Math.ceil(pairs * 2.2)) return 2;
    return 1;
  }

  /* ───────── 판 만들기 ───────── */
  function pickPairs(level, rand) {
    var r = rand || Math.random;
    var mix = LEVELS[level].mix;
    var items = shuffleWith(D.cards.items, r).slice(0, mix.items);
    var tosil = shuffleWith(D.cards.tosil, r).slice(0, mix.tosil);
    return items.concat(tosil);
  }
  function buildDeck(level, seed) {
    var rand = (seed == null) ? Math.random : rngFrom(seed);
    var picked = pickPairs(level, rand);
    var deck = [];
    picked.forEach(function (c, i) {
      deck.push({ key: c.id, name: c.name, img: c.img, pair: i });
      deck.push({ key: c.id, name: c.name, img: c.img, pair: i });
    });
    return shuffleWith(deck, rand);
  }

  function gridFor() {
    var n = S.deck.length;
    var land = window.innerWidth > window.innerHeight * 1.15;
    if (n === 12) return land ? { c: 6, r: 2 } : { c: 3, r: 4 };
    if (n === 16) return land ? { c: 8, r: 2 } : { c: 4, r: 4 };
    return land ? { c: 8, r: 3 } : { c: 4, r: 6 };
  }
  function applyGrid() {
    var g = gridFor();
    var board = $('#board');
    if (!board) return;
    board.style.setProperty('--cols', g.c);
    board.style.setProperty('--rows', g.r);
  }

  function renderBoard() {
    var board = $('#board');
    if (!board) return;
    var frag = document.createDocumentFragment();
    S.deck.forEach(function (card, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'card';
      btn.dataset.i = String(i);
      btn.setAttribute('aria-label', '카드 ' + (i + 1) + ', 뒤집기');
      btn.innerHTML =
        '<span class="card__inner">' +
          '<span class="card__face card__face--back"><img src="img/t00-smile.webp" alt="" aria-hidden="true" width="120" height="120"></span>' +
          '<span class="card__face card__face--front"><img class="cardImg" data-base="' + card.img + '" src="' + card.img + '" alt="" aria-hidden="true" width="256" height="256" loading="eager" decoding="async"></span>' +
        '</span>';
      var im = btn.querySelector('.cardImg');
      if (im) im.addEventListener('error', function () { retryImg(this); });
      frag.appendChild(btn);
    });
    board.innerHTML = '';
    board.appendChild(frag);
    applyGrid();
  }

  /* 느린 회선에서 서비스 워커가 잠시 비운 자리 — 같은 그림을 몇 번 더 부른다 */
  function retryImg(img) {
    var n = Number(img.dataset.retry || 0);
    if (n >= 4) return;
    img.dataset.retry = n + 1;
    var base = img.dataset.base || img.getAttribute('src');
    setTimeout(function () {
      img.src = base + '?r=' + (n + 1);
    }, 400 * Math.pow(2, n));
  }

  /* ───────── 화면 갱신 ───────── */
  function twoMode() { return S.mode === 'duo' || S.mode === 'online'; }

  function updateHud() {
    var t = $('#hudTime'), m = $('#hudMoves'), p = $('#hudPairs'), tot = $('#hudTotal');
    if (t) t.textContent = fmt(S.elapsed);
    if (m) m.textContent = String(S.moves);
    if (p) p.textContent = String(S.matched);
    if (tot) tot.textContent = String(S.pairs);

    var duo = $('#hudDuo');
    if (duo) duo.hidden = !twoMode();
    if (twoMode()) {
      [0, 1].forEach(function (k) {
        var chip = $('#p' + k);
        if (!chip) return;
        var em = chip.querySelector('em');
        if (em) em.textContent = String(S.score[k]);
        chip.classList.toggle('is-turn', k === S.turn && !S.ended);
        var b = chip.querySelector('b');
        if (b) b.textContent = PLAYERS[k].name + (S.mode === 'online' && k === O.seat ? ' (나)' : '');
      });
    }
  }
  function updateTip() {
    var tip = $('#tip');
    if (!tip) return;
    if (flashTimer) return;
    if (S.ended) { tip.textContent = '끝! 한 번 더 하거나 난이도를 바꿔요'; return; }
    if (S.mode === 'online') {
      if (!O.room || !O.room.meta) { tip.textContent = '방을 준비하는 중이에요'; return; }
      if (!O.room.state) { tip.textContent = '방 ' + O.code + ' · 시작! 첫 카드를 뒤집어 주세요'; return; }
      tip.textContent = '방 ' + O.code + ' · ' + PLAYERS[S.turn].emoji + ' ' + PLAYERS[S.turn].name +
        ' 차례' + (S.turn === O.seat ? ' · 내 차례예요!' : '');
      return;
    }
    if (S.mode === 'duo') {
      tip.textContent = PLAYERS[S.turn].emoji + ' ' + PLAYERS[S.turn].name + ' 차례 · 짝을 맞추면 한 번 더!';
    } else {
      tip.textContent = '카드를 눌러 같은 그림 두 장을 찾아요';
    }
  }
  function paintSegs() {
    $$('#levelSeg button').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.level === S.level ? 'true' : 'false');
    });
    $$('#modeSeg button').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.mode === S.mode ? 'true' : 'false');
    });
    $$('#levelPick .lvl').forEach(function (b) {
      b.classList.toggle('is-on', b.dataset.level === S.level);
    });
    $$('#modePick .mode').forEach(function (b) {
      b.classList.toggle('is-on', b.dataset.mode === S.mode);
    });
    var start = $('#startBtn');
    if (start) start.textContent = S.mode === 'online' ? '온라인 방 열기' : '시작하기';
  }
  function paintBests() {
    $$('#levelPick [data-best]').forEach(function (el) {
      el.textContent = bestText(el.dataset.best);
    });
  }

  /* ───────── 타이머 ───────── */
  function startTimer(from) {
    S.startAt = from || Date.now();
    stopTimer();
    S.timer = setInterval(function () {
      S.elapsed = (Date.now() - S.startAt) / 1000;
      var t = $('#hudTime');
      if (t) t.textContent = fmt(S.elapsed);
    }, 250);
  }
  function stopTimer() {
    if (S.timer) { clearInterval(S.timer); S.timer = null; }
  }

  /* ───────── 1인·한 폰 2인 시작 ───────── */
  function startGame(level, mode) {
    S.gen = (S.gen || 0) + 1;
    if (S.mode === 'online' && mode !== 'online') leaveRoom(true);
    S.level = level || S.level;
    S.mode = mode || S.mode;
    S.pairs = LEVELS[S.level].pairs;
    S.deck = buildDeck(S.level, null);
    S.open = [];
    S.matched = 0;
    S.moves = 0;
    S.turn = 0;
    S.score = [0, 0];
    S.elapsed = 0;
    S.locked = false;
    S.playing = false;
    S.ended = false;
    stopTimer();

    renderBoard();
    updateHud();
    paintSegs();
    updateTip();
    hideResult();
    hideSplash();
    hideRoom();
    writeJSON(LAST_KEY, { level: S.level, mode: S.mode });
    preload();
    say(LEVELS[S.level].name + ' 시작 · ' + S.pairs + '쌍');
    refreshFamilyBest(S.level);
  }

  var preloaded = false;
  function preload() {
    if (preloaded) return;
    preloaded = true;
    D.cards.items.concat(D.cards.tosil).forEach(function (c) {
      var img = new Image();
      img.src = c.img;
    });
  }

  /* ───────── 뒤집기 (1인·한 폰 2인) ───────── */
  function cardEl(i) { return $('#board .card[data-i="' + i + '"]'); }

  function flip(i) {
    if (S.locked || S.ended) return;
    if (S.open.indexOf(i) !== -1) return;
    var el = cardEl(i);
    if (!el || el.classList.contains('is-done')) return;
    if (!S.playing) { S.playing = true; startTimer(); }

    el.classList.add('is-open');
    var card = S.deck[i];
    el.setAttribute('aria-label', '카드 ' + (i + 1) + ', ' + card.name);
    S.open.push(i);
    SFX.flip();

    if (S.open.length < 2) return;

    S.moves += 1;
    updateHud();
    var a = S.open[0], b = S.open[1];
    var ca = S.deck[a], cb = S.deck[b];

    if (ca.key === cb.key) {
      S.open = [];
      S.matched += 1;
      S.score[S.mode === 'duo' ? S.turn : 0] += 1;
      [a, b].forEach(function (idx) {
        var e = cardEl(idx);
        if (!e) return;
        e.classList.add('is-done');
        e.setAttribute('aria-label', '카드 ' + (idx + 1) + ', ' + ca.name + ', 짝 맞춤');
        sparks(e);
      });
      SFX.match();
      buzz(14);
      updateHud();
      say(ca.name + ' 짝을 찾았어요');
      if (S.matched >= S.pairs) { finish(); return; }
      return;
    }

    S.locked = true;
    SFX.miss();
    buzz(24);
    [a, b].forEach(function (idx) {
      var e = cardEl(idx);
      if (e) e.classList.add('is-bad');
    });
    var winner = S.turn;
    setTimeout(function () {
      [a, b].forEach(function (idx) {
        var e = cardEl(idx);
        if (!e) return;
        e.classList.remove('is-open', 'is-bad');
        e.setAttribute('aria-label', '카드 ' + (idx + 1) + ', 뒤집기');
      });
      S.open = [];
      S.locked = false;
      if (S.mode === 'duo' && !S.ended) {
        S.turn = 1 - winner;
        updateHud();
        updateTip();
      }
    }, 820);
  }

  function sparks(el) {
    var marks = ['✨', '⭐', '💫'];
    for (var k = 0; k < 3; k += 1) {
      var s = document.createElement('span');
      s.className = 'spark';
      s.textContent = marks[Math.floor(Math.random() * marks.length)];
      s.style.setProperty('--dx', (Math.random() * 44 - 22).toFixed(0) + 'px');
      s.style.setProperty('--dy', (-18 - Math.random() * 26).toFixed(0) + 'px');
      s.style.animationDelay = (k * 40) + 'ms';
      el.appendChild(s);
      setTimeout(function (node) {
        return function () { if (node.parentNode) node.parentNode.removeChild(node); };
      }(s), 900);
    }
  }

  /* ───────── 끝 (1인·한 폰 2인) ───────── */
  function finish() {
    S.ended = true;
    S.playing = false;
    stopTimer();
    S.elapsed = (Date.now() - S.startAt) / 1000;
    updateHud();
    updateTip();
    SFX.win();
    buzz([16, 40, 16]);

    var stars = starsFor(S.moves, S.pairs);
    var best = bestOf(S.level);
    var rec = { moves: S.moves, time: Math.round(S.elapsed * 10) / 10, stars: stars, at: Date.now() };
    var newBest = isBetter(rec, best);

    var kicker = $('#resKicker');
    var title = $('#resTitle');
    var statsEl = $('#resStats');
    var bestEl = $('#resBest');
    var again = $('#againBtn');

    if (S.mode === 'duo') {
      var diff = S.score[0] - S.score[1];
      var w = diff > 0 ? PLAYERS[0] : diff < 0 ? PLAYERS[1] : null;
      if (kicker) kicker.textContent = '둘이서 다 찾았어요!';
      if (title) title.textContent = w ? w.emoji + ' ' + w.name + ' 승리!' : '🤝 무승부!';
      if (statsEl) {
        statsEl.innerHTML = PLAYERS[0].emoji + ' ' + PLAYERS[0].name + ' <b>' + S.score[0] + '</b> &nbsp;·&nbsp; ' +
          PLAYERS[1].emoji + ' ' + PLAYERS[1].name + ' <b>' + S.score[1] + '</b><br>' +
          '함께 ' + fmt(S.elapsed) + ' · 뒤집기 <b>' + S.moves + '</b>번';
      }
      if (bestEl) bestEl.hidden = true;
    } else {
      if (kicker) kicker.textContent = '짝을 다 찾았어요!';
      if (title) title.textContent = LEVELS[S.level].name + ' 클리어';
      if (statsEl) {
        statsEl.innerHTML = '시간 <b>' + fmt(S.elapsed) + '</b> · 뒤집기 <b>' + S.moves + '</b>번<br>' +
          '최소 ' + S.pairs + '번이면 다 찾을 수 있어요';
      }
      if (bestEl) {
        if (newBest) {
          saveBest(S.level, rec);
          bestEl.hidden = false;
          bestEl.textContent = '내 최고 기록! (이전 ' + (best ? best.moves + '번' : '없음') + ')';
        } else {
          bestEl.hidden = false;
          bestEl.textContent = '내 최고 ' + best.moves + '번 · ' + fmt(best.time);
        }
      }
      if (newBest && window.MCNet) {
        window.MCNet.submit(S.level, { moves: rec.moves, time: rec.time, stars: rec.stars }).then(function (ok) {
          if (ok && bestEl) {
            bestEl.textContent = '우리 집 최고 기록! 🎉';
            refreshFamilyBest(S.level);
          }
        });
      }
    }
    if (again) again.textContent = S.mode === 'duo' ? '다시 대결' : '한 번 더';
    paintStars(S.mode === 'duo' ? -1 : stars);
    paintBests();
    var gen = S.gen;
    setTimeout(function () {
      if (S.gen !== gen) return;
      showResult();
      confetti();
      /* 혼자 하는 카드 — 한 판을 다 찾을 때마다 토실이 축하 파티 */
      if (S.mode === 'solo' && window.TosiliParty) {
        var lvNo = Object.keys(LEVELS).indexOf(S.level) + 1;
        setTimeout(function () {
          if (S.gen !== gen || !S.ended) return;
          window.TosiliParty.celebrate(lvNo, {
            unit: '라운드',
            note: LEVELS[S.level].name + ' · ' + S.pairs + '쌍을 모두 찾았어요! 뒤집기 ' + S.moves + '번',
            onNext: function () { startGame(S.level, 'solo'); }
          });
        }, 460);
      }
    }, 640);
  }

  function paintStars(n) {
    var box = $('#resStars');
    if (!box) return;
    box.innerHTML = '';
    box.style.display = n < 0 ? 'none' : '';
    for (var k = 0; k < 3; k += 1) {
      var sp = document.createElement('span');
      sp.textContent = '⭐';
      if (n >= 0 && k < n) sp.className = 'on';
      box.appendChild(sp);
    }
    box.setAttribute('aria-label', n < 0 ? '별점 없음' : ('별 ' + n + '개'));
  }

  function confetti() {
    var box = $('#confetti');
    if (!box) return;
    box.innerHTML = '';
    var marks = ['✨', '⭐', '🌟', '💫', '🍼', '🐣', '💜'];
    for (var k = 0; k < 26; k += 1) {
      var p = document.createElement('i');
      p.textContent = marks[Math.floor(Math.random() * marks.length)];
      p.style.left = (Math.random() * 96).toFixed(1) + '%';
      p.style.animationDuration = (1.6 + Math.random() * 1.6).toFixed(2) + 's';
      p.style.animationDelay = (Math.random() * 0.5).toFixed(2) + 's';
      p.style.fontSize = (12 + Math.random() * 9).toFixed(0) + 'px';
      box.appendChild(p);
    }
    setTimeout(function () { if (box) box.innerHTML = ''; }, 4200);
  }

  /* ───────── 화면 열고 닫기 ───────── */
  function showSplash() {
    var sp = $('#splash');
    if (!sp) return;
    paintSegs();
    paintBests();
    sp.classList.add('is-on');
    if (S.mode !== 'online') refreshFamilyBest(S.level);
  }
  function hideSplash() {
    var sp = $('#splash');
    if (sp) sp.classList.remove('is-on');
  }
  function showResult() {
    var r = $('#result');
    if (r) { r.hidden = false; r.classList.add('is-on'); }
  }
  function hideResult() {
    var r = $('#result');
    if (r) { r.classList.remove('is-on'); r.hidden = true; }
  }
  function showRoom() {
    var r = $('#room');
    if (r) r.hidden = false;
    hideSplash();
  }
  function hideRoom() {
    var r = $('#room');
    if (r) r.hidden = true;
  }

  var famToken = 0;
  function refreshFamilyBest(level) {
    var el = $('#famBest');
    if (!el || !window.MCNet) return;
    var token = ++famToken;
    el.hidden = true;
    el.textContent = '';
    window.MCNet.familyBest(level).then(function (b) {
      if (!b || token !== famToken) return;
      el.hidden = false;
      el.textContent = '우리 집 최고 기록 · ' + b.moves + '번 뒤집기 · ' + fmt(b.time);
    });
  }

  /* ═════════════════ 온라인 대결 ═════════════════ */
  function onlineInvite() {
    var u = location.origin + location.pathname + '?room=' + O.code;
    var m = /[?&]qa=([a-z0-9]{1,8})/i.exec(location.search || '');
    if (m) u += '&qa=' + m[1].toLowerCase();
    return u;
  }

  function openRoomScreen() {
    S.mode = 'online';
    paintSegs();
    hideResult();
    showRoom();
    var join = $('#roomJoin'), lobby = $('#roomLobby');
    var msg = $('#roomMsg');
    if (O.code) {
      if (join) join.hidden = true;
      if (lobby) lobby.hidden = false;
      paintRoom();
    } else {
      if (join) join.hidden = false;
      if (lobby) lobby.hidden = true;
      if (msg) msg.innerHTML = '방을 만들면 4자리 코드가 나와요.<br>상대는 코드나 초대 링크로 들어와요.';
    }
  }

  function paintRoom() {
    var room = O.room;
    if (!room || !room.meta || !O.code) return;
    var meta = room.meta;
    var players = room.players || {};
    var seats = [null, null];
    Object.keys(players).forEach(function (k) {
      var s = players[k] && players[k].seat;
      if (s === 0 || s === 1) seats[s] = k;
    });

    var big = $('#roomCodeBig');
    if (big) big.textContent = O.code;
    var playersEl = $('#roomPlayers');
    if (playersEl) {
      $$('.room__p', playersEl).forEach(function (li) {
        var seat = Number(li.dataset.seat);
        var who = seats[seat];
        var em = li.querySelector('em');
        li.classList.toggle('is-on', !!who);
        li.classList.toggle('is-me', who && who === window.MCNet.uid());
        if (em) em.textContent = who ? (who === window.MCNet.uid() ? '나' : '준비됨') : '기다리는 중';
      });
    }

    var seg = $('#roomLevelSeg');
    if (seg) {
      $$('button', seg).forEach(function (b) {
        b.setAttribute('aria-pressed', b.dataset.level === meta.level ? 'true' : 'false');
        b.disabled = O.seat !== 0;
      });
    }

    var both = seats[0] && seats[1];
    var isHost = O.seat === 0;
    var start = $('#roomStart');
    if (start) {
      start.hidden = !isHost;
      start.disabled = !both;
      start.textContent = both ? '대결 시작' : '상대를 기다리는 중…';
    }
    var wait = $('#roomWait');
    if (wait) wait.hidden = isHost || !both;
    var msg = $('#roomMsg');
    if (msg) {
      msg.innerHTML = both
        ? '두 사람 모두 들어왔어요.' + (isHost ? ' 난이도를 고르고 시작해요.' : ' 방장이 시작하면 바로 이어져요.')
        : '초대 링크를 보내거나, 상대에게 방 코드 <b>' + O.code + '</b> 를 알려 주세요.';
    }
  }

  function startWatch() {
    if (O.unsub) { O.unsub(); O.unsub = null; }
    if (!window.MCNet || !O.code) return;
    window.MCNet.armPresence(O.code);
    O.unsub = window.MCNet.watchRoom(O.code, function (room) {
      applyRoom(room);
    });
  }

  function applyRoom(room) {
    O.room = room;
    if (!room || !room.meta) {
      if (O.code) {
        flash('방이 닫혔어요. 새로 만들어 주세요');
        leaveRoom(true);
        openRoomScreen();
      }
      return;
    }
    if (room.meta.level && LEVELS[room.meta.level]) S.level = room.meta.level;
    paintRoom();

    if (room.meta.status === 'play') {
      if (room.meta.seed !== O.seed) {
        startOnlineBoard(room.meta);
      }
      syncBoard(room.state);
    } else if (O.seed) {
      /* 방장이 판을 닫고 대기로 돌아감 */
      O.seed = null;
      stopTimer();
      hideResult();
      if (S.mode === 'online') openRoomScreen();
    }
  }

  function startOnlineBoard(meta) {
    O.seed = meta.seed;
    O.startedAt = meta.startedAt || Date.now();
    O.shown = false;
    S.gen = (S.gen || 0) + 1;
    S.mode = 'online';
    S.level = LEVELS[meta.level] ? meta.level : S.level;
    S.pairs = LEVELS[S.level].pairs;
    S.deck = buildDeck(S.level, meta.seed);
    S.open = [];
    S.matched = 0;
    S.moves = 0;
    S.turn = 0;
    S.score = [0, 0];
    S.ended = false;
    S.locked = false;
    S.playing = true;
    S.elapsed = 0;
    renderBoard();
    paintSegs();
    hideSplash();
    hideRoom();
    hideResult();
    startTimer(meta.startedAt || Date.now());
    updateHud();
    updateTip();
    say('온라인 대결 시작 · ' + LEVELS[S.level].name);
  }

  function isMatched(st, i) { return !!(st && st.matched && st.matched[i]); }
  function matchedCount(st) {
    if (!st || !st.matched) return 0;
    var n = 0;
    Object.keys(st.matched).forEach(function (k) { if (st.matched[k]) n += 1; });
    return n / 2;
  }
  function openIdx(st) {
    if (!st) return [];
    var out = [];
    if (st.open1 != null) out.push(st.open1);
    if (st.open2 != null) out.push(st.open2);
    return out;
  }

  function syncBoard(st) {
    var board = $('#board');
    if (!board || !O.seed) return;
    st = st || {};
    var open = openIdx(st);
    [].forEach.call(board.children, function (el, i) {
      var m = isMatched(st, i);
      var o = open.indexOf(i) !== -1;
      if (m) {
        el.classList.add('is-done');
        el.classList.remove('is-bad');
        if (!o && !el.dataset.sparked) { el.dataset.sparked = '1'; sparks(el); }
      } else {
        el.classList.remove('is-done');
        delete el.dataset.sparked;
        if (!o) el.classList.remove('is-bad');
      }
      el.classList.toggle('is-open', m || o);
      var lbl = '카드 ' + (i + 1) + ', ' + (m || o ? S.deck[i].name + (m ? ', 짝 맞춤' : '') : '뒤집기');
      el.setAttribute('aria-label', lbl);
    });
    S.matched = matchedCount(st);
    S.moves = st.moves || 0;
    S.score = [st.s0 || 0, st.s1 || 0];
    S.turn = Number(st.turn || 0);
    S.ended = !!st.ended;
    updateHud();
    updateTip();
    if (S.ended && !O.shown) finishOnline(st);
  }

  var flipping = false;
  function flipOnline(i) {
    if (!O.room) return;
    var st = O.room.state || (O.room.state = {});   /* 첫 수 전에는 state 가 아직 없다 */
    if (st.ended || S.ended) return;
    if (Number(st.turn || 0) !== O.seat) { flash('지금은 ' + PLAYERS[Number(st.turn || 0)].name + ' 차례예요'); return; }
    if (isMatched(st, i) || openIdx(st).indexOf(i) !== -1) return;
    if (flipping) return;

    var first = (st.open1 == null) ? null : st.open1;
    var el = cardEl(i);
    if (el) el.classList.add('is-open');
    SFX.flip();

    if (first === null) {
      st.open1 = i;                        /* 다음 클릭이 바로 보도록 화면 안에서도 기억 */
      window.MCNet.patch(O.code, { 'state/open1': i, 'state/open2': null });
      return;
    }

    var a = first, b = i;
    var same = S.deck[a] && S.deck[b] && S.deck[a].key === S.deck[b].key;
    var moves = (st.moves || 0) + 1;
    var s0 = st.s0 || 0, s1 = st.s1 || 0;

    if (same) {
      if (O.seat === 0) s0 += 1; else s1 += 1;
      var total = matchedCount(st) + 1;
      var obj = {
        'state/open1': null, 'state/open2': null, 'state/moves': moves,
        'state/s0': s0, 'state/s1': s1
      };
      obj['state/matched/' + a] = true;
      obj['state/matched/' + b] = true;
      if (total >= S.pairs) {
        obj['state/ended'] = true;
        obj['state/winner'] = s0 === s1 ? 'tie' : (s0 > s1 ? 0 : 1);
        obj['meta/finishedAt'] = window.MCNet.now ? window.MCNet.now() : Date.now();
      }
      st.open1 = null; st.open2 = null;
      st.matched = st.matched || {};
      st.matched[a] = true; st.matched[b] = true;
      st.moves = moves; st.s0 = s0; st.s1 = s1;
      if (total >= S.pairs) { st.ended = true; st.winner = s0 === s1 ? 'tie' : (s0 > s1 ? 0 : 1); }
      window.MCNet.patch(O.code, obj);
      SFX.match();
      buzz(14);
      say(S.deck[a].name + ' 짝을 찾았어요');
      return;
    }

    /* 틀림 — 두 장을 잠깐 보여 주고 나서 덮고 턴을 넘긴다 */
    st.open2 = b; st.moves = moves;
    window.MCNet.patch(O.code, { 'state/open2': b, 'state/moves': moves });
    SFX.miss();
    buzz(24);
    flipping = true;
    setTimeout(function () {
      flipping = false;
      if (!O.room || !O.room.state) return;
      window.MCNet.patch(O.code, { 'state/open1': null, 'state/open2': null, 'state/turn': 1 - O.seat });
    }, 900);
  }

  function finishOnline(st) {
    O.shown = true;
    S.ended = true;
    stopTimer();
    S.score = [st.s0 || 0, st.s1 || 0];
    S.moves = st.moves || 0;
    S.elapsed = O.startedAt ? (Date.now() - O.startedAt) / 1000 : 0;
    updateHud();
    updateTip();
    SFX.win();
    buzz([16, 40, 16]);

    var w = st.winner;
    var kicker = $('#resKicker');
    var title = $('#resTitle');
    var statsEl = $('#resStats');
    var bestEl = $('#resBest');
    var again = $('#againBtn');

    if (kicker) kicker.textContent = '온라인 대결 · 다 찾았어요!';
    if (title) {
      title.textContent = w === 'tie' ? '🤝 무승부!' :
        (PLAYERS[w] ? PLAYERS[w].emoji + ' ' + PLAYERS[w].name + ' 승리!' : '끝!');
    }
    if (statsEl) {
      statsEl.innerHTML = PLAYERS[0].emoji + ' ' + PLAYERS[0].name + ' <b>' + S.score[0] + '</b> &nbsp;·&nbsp; ' +
        PLAYERS[1].emoji + ' ' + PLAYERS[1].name + ' <b>' + S.score[1] + '</b><br>' +
        '함께 ' + fmt(S.elapsed) + ' · 뒤집기 <b>' + S.moves + '</b>번';
    }
    if (bestEl) bestEl.hidden = true;
    if (again) again.textContent = O.seat === 0 ? '재대결' : '방장이 다시 섞어요';
    paintStars(-1);
    setTimeout(function () { showResult(); confetti(); }, 700);
  }

  function onlineRematch() {
    if (O.seat !== 0) { flash('방장이 다시 섞을 수 있어요'); return; }
    hideResult();
    O.shown = false;
    window.MCNet.patch(O.code, {
      'meta/seed': window.MCNet.newSeed(),
      'meta/startedAt': window.MCNet.now ? window.MCNet.now() : Date.now(),
      'meta/status': 'play',
      'state': null
    });
  }

  function createRoomNow() {
    var msg = $('#roomMsg');
    var btn = $('#roomCreate');
    if (btn) btn.disabled = true;
    if (msg) msg.textContent = '방을 만드는 중…';
    window.MCNet.createRoom(S.level).then(function (r) {
      if (btn) btn.disabled = false;
      O.code = r.code; O.seat = 0; O.seed = null; O.room = null;
      startWatch();
      openRoomScreen();
      flash('방 ' + r.code + ' 를 만들었어요 · 초대 링크를 보내 주세요');
    }).catch(function (e) {
      if (btn) btn.disabled = false;
      if (msg) msg.textContent = (e && e.message) ? e.message : '방을 만들지 못했어요';
    });
  }

  function joinByCode(code) {
    var msg = $('#roomMsg');
    if (msg) msg.textContent = '방에 들어가는 중…';
    window.MCNet.joinRoom(code).then(function (r) {
      if (!r || !r.ok) {
        if (msg) msg.textContent = (r && r.reason) || '들어가지 못했어요';
        return;
      }
      O.code = r.code; O.seat = r.seat; O.seed = null; O.room = null;
      S.mode = 'online';
      startWatch();
      openRoomScreen();
      flash('방 ' + r.code + ' 에 들어왔어요');
    });
  }

  function leaveRoom(silent) {
    if (O.unsub) { O.unsub(); O.unsub = null; }
    if (O.code && window.MCNet) window.MCNet.leave(O.code);
    O.code = null; O.seat = null; O.room = null; O.seed = null; O.shown = false;
    stopTimer();
    if (!silent) {
      S.mode = 'solo';
      hideRoom();
      showSplash();
      paintSegs();
    }
  }

  /* ───────── 입력 ───────── */
  function onCardTap(el) {
    var i = Number(el.dataset.i);
    if (S.mode === 'online') flipOnline(i); else flip(i);
  }

  function bind() {
    var board = $('#board');
    if (board) {
      board.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('.card') : null;
        if (!btn) return;
        onCardTap(btn);
      });
    }

    $$('#levelSeg button').forEach(function (b) {
      b.addEventListener('click', function () {
        if (S.mode === 'online') {
          if (O.seat !== 0) { flash('난이도는 방장이 고를 수 있어요'); return; }
          S.level = b.dataset.level;
          window.MCNet.patch(O.code, {
            'meta/level': S.level, 'meta/seed': window.MCNet.newSeed(),
            'meta/startedAt': window.MCNet.now ? window.MCNet.now() : Date.now(),
            'meta/status': 'play', 'state': null
          });
          return;
        }
        if (b.dataset.level === S.level && !S.ended) return;
        startGame(b.dataset.level, S.mode);
      });
    });
    $$('#modeSeg button').forEach(function (b) {
      b.addEventListener('click', function () {
        var m = b.dataset.mode;
        if (m === 'online') {
          if (S.mode === 'online') { openRoomScreen(); return; }
          S.mode = 'online';
          paintSegs();
          openRoomScreen();
          return;
        }
        if (S.mode === 'online') leaveRoom(true);
        if (m === S.mode && !S.ended) return;
        startGame(S.level, m);
      });
    });
    var rs = $('#restartBtn');
    if (rs) rs.addEventListener('click', function () {
      if (S.mode === 'online') { onlineRematch(); return; }
      startGame(S.level, S.mode);
    });

    $$('#levelPick .lvl').forEach(function (b) {
      b.addEventListener('click', function () {
        S.level = b.dataset.level;
        paintSegs();
        if (S.mode !== 'online') refreshFamilyBest(S.level);
      });
    });
    $$('#modePick .mode').forEach(function (b) {
      b.addEventListener('click', function () {
        S.mode = b.dataset.mode;
        paintSegs();
      });
    });

    var start = $('#startBtn');
    if (start) start.addEventListener('click', function () {
      if (S.mode === 'online') { openRoomScreen(); return; }
      startGame(S.level, S.mode);
    });

    /* 돌아가기 — 같은 사이트에서 들어왔으면 뒤로, 아니면 놀이방 게임존으로 */
    var back = $('#backBtn');
    if (back) back.addEventListener('click', function (e) {
      var sameSite = false;
      try {
        var ref = document.referrer || '';
        sameSite = !!ref && new URL(ref).origin === location.origin;
      } catch (err) { sameSite = false; }
      if (!sameSite || window.history.length <= 1) return;   /* href(../playroom/#g) 로 이동 */
      e.preventDefault();
      history.back();
    });

    var again = $('#againBtn');
    if (again) again.addEventListener('click', function () {
      if (S.mode === 'online') { onlineRematch(); hideResult(); return; }
      startGame(S.level, S.mode);
    });
    var change = $('#changeBtn');
    if (change) change.addEventListener('click', function () {
      hideResult();
      if (S.mode === 'online') { openRoomScreen(); return; }
      showSplash();
    });

    /* 방 화면 */
    var rc = $('#roomCreate');
    if (rc) rc.addEventListener('click', createRoomNow);
    var rj = $('#roomJoinBtn');
    if (rj) rj.addEventListener('click', function () {
      var input = $('#roomCode');
      var code = window.MCNet.safeCode(input ? input.value : '');
      if (!code) { flash('방 코드 4자리를 확인해 주세요'); return; }
      joinByCode(code);
    });
    var rcode = $('#roomCode');
    if (rcode) {
      rcode.addEventListener('input', function () {
        rcode.value = rcode.value.toUpperCase().replace(/[^0-9A-Z]/g, '');
      });
      rcode.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); if (rj) rj.click(); }
      });
    }
    var copy = $('#roomCopy');
    if (copy) copy.addEventListener('click', function () {
      var url = onlineInvite();
      var done = function () { copy.textContent = '복사했어요!'; setTimeout(function () { copy.textContent = '초대 링크 복사'; }, 1800); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(function () { window.prompt('초대 링크', url); });
      } else {
        window.prompt('초대 링크', url);
      }
    });
    var rstart = $('#roomStart');
    if (rstart) rstart.addEventListener('click', function () {
      if (O.seat !== 0) return;
      window.MCNet.patch(O.code, {
        'meta/level': S.level,
        'meta/seed': window.MCNet.newSeed(),
        'meta/startedAt': window.MCNet.now ? window.MCNet.now() : Date.now(),
        'meta/status': 'play',
        'state': null
      });
    });
    var rseg = $('#roomLevelSeg');
    if (rseg) {
      $$('button', rseg).forEach(function (b) {
        b.addEventListener('click', function () {
          if (O.seat !== 0) { flash('난이도는 방장이 고를 수 있어요'); return; }
          S.level = b.dataset.level;
          paintSegs();
          window.MCNet.patch(O.code, { 'meta/level': S.level });
        });
      });
    }
    var rleave = $('#roomLeave');
    if (rleave) rleave.addEventListener('click', function () { leaveRoom(false); });
    var rclose = $('#roomClose');
    if (rclose) rclose.addEventListener('click', function () {
      leaveRoom(true);
      S.mode = 'solo';
      paintSegs();
      hideRoom();
      showSplash();
    });

    var snd = $('#soundBtn');
    if (snd) {
      snd.addEventListener('click', function () {
        S.sound = !S.sound;
        writeJSON(SOUND_KEY, S.sound);
        snd.setAttribute('aria-pressed', S.sound ? 'true' : 'false');
        snd.setAttribute('aria-label', S.sound ? '소리 끄기' : '소리 켜기');
        snd.textContent = S.sound ? '🔊' : '🔇';
        if (S.sound) SFX.flip();
      });
    }

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { applyGrid(); }, 120);
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { applyGrid(); }, 260);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if ($('#result') && $('#result').classList.contains('is-on')) hideResult();
        else if ($('#room') && !$('#room').hidden && O.code) openRoomScreen();
      }
    });
  }

  /* ───────── 처음 ───────── */
  function roomFromUrl() {
    var m = /[?&]room=([A-Za-z0-9]{4})/.exec(location.search || '');
    return m ? window.MCNet.safeCode(m[1]) : null;
  }

  function boot() {
    var last = readJSON(LAST_KEY, {});
    if (last.level && LEVELS[last.level]) S.level = last.level;
    if (last.mode === 'duo' || last.mode === 'solo') S.mode = last.mode;
    var snd = localStorage.getItem(SOUND_KEY);
    S.sound = snd === null ? true : snd === 'true';
    var sndBtn = $('#soundBtn');
    if (sndBtn) {
      sndBtn.setAttribute('aria-pressed', S.sound ? 'true' : 'false');
      sndBtn.setAttribute('aria-label', S.sound ? '소리 끄기' : '소리 켜기');
      sndBtn.textContent = S.sound ? '🔊' : '🔇';
    }
    S.pairs = LEVELS[S.level].pairs;
    S.deck = buildDeck(S.level, null);
    renderBoard();
    paintSegs();
    paintBests();
    updateHud();
    bind();
    showSplash();
    if (window.MCNet) window.MCNet.ready();

    var invite = roomFromUrl();
    if (invite) {
      S.mode = 'online';
      paintSegs();
      openRoomScreen();
      joinByCode(invite);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
