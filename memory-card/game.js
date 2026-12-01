/* 토실이 메모리 카드 — 판 짜기·뒤집기·기록
   · 1인용: 시간·뒤집기 횟수로 별점, 최고 기록은 localStorage + 가족 기록(Firebase)
   · 2인용: 한 폰에서 번갈아 뒤집기. 짝을 맞추면 한 번 더, 많이 찾은 사람이 이긴다 */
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
    mode: 'solo',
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
    sound: true
  };

  /* ───────── 작은 도구들 ───────── */
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i -= 1) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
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
  function pickPairs(level) {
    var mix = LEVELS[level].mix;
    var items = shuffle(D.cards.items).slice(0, mix.items);
    var tosil = shuffle(D.cards.tosil).slice(0, mix.tosil);
    return items.concat(tosil);
  }
  function buildDeck() {
    var picked = pickPairs(S.level);
    var deck = [];
    picked.forEach(function (c, i) {
      deck.push({ key: c.id, name: c.name, img: c.img, pair: i });
      deck.push({ key: c.id, name: c.name, img: c.img, pair: i });
    });
    return shuffle(deck);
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
  function updateHud() {
    var t = $('#hudTime'), m = $('#hudMoves'), p = $('#hudPairs'), tot = $('#hudTotal');
    if (t) t.textContent = fmt(S.elapsed);
    if (m) m.textContent = String(S.moves);
    if (p) p.textContent = String(S.matched);
    if (tot) tot.textContent = String(S.pairs);

    var duo = $('#hudDuo');
    if (duo) duo.hidden = S.mode !== 'duo';
    if (S.mode === 'duo') {
      [0, 1].forEach(function (k) {
        var chip = $('#p' + k);
        if (!chip) return;
        var em = chip.querySelector('em');
        if (em) em.textContent = String(S.score[k]);
        chip.classList.toggle('is-turn', k === S.turn && !S.ended);
      });
    }
  }
  function updateTip() {
    var tip = $('#tip');
    if (!tip) return;
    if (S.ended) { tip.textContent = '끝! 한 번 더 하거나 난이도를 바꿔요'; return; }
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
  }
  function paintBests() {
    $$('#levelPick [data-best]').forEach(function (el) {
      el.textContent = bestText(el.dataset.best);
    });
  }

  /* ───────── 타이머 ───────── */
  function startTimer() {
    S.startAt = Date.now();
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

  /* ───────── 게임 시작 ───────── */
  function startGame(level, mode) {
    S.gen = (S.gen || 0) + 1;
    S.level = level || S.level;
    S.mode = mode || S.mode;
    S.pairs = LEVELS[S.level].pairs;
    S.deck = buildDeck();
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
    writeJSON(LAST_KEY, { level: S.level, mode: S.mode });
    preload();
    say(LEVELS[S.level].name + ' 시작 · ' + S.pairs + '쌍');
    refreshFamilyBest(S.level);
  }

  function preload() {
    /* 판에 쓰는 그림과 다음 판에 쓸 그림을 미리 받아 둔다 (한 번만) */
    if (preload.done) return;
    preload.done = true;
    D.cards.items.concat(D.cards.tosil).forEach(function (c) {
      var img = new Image();
      img.src = c.img;
    });
  }

  /* ───────── 뒤집기 ───────── */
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

  /* ───────── 끝 ───────── */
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
      if (kicker) kicker.textContent = S.matched >= S.pairs ? '짝을 다 찾았어요!' : '끝!';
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

    var starsBox = $('#resStars');
    if (starsBox) {
      starsBox.innerHTML = '';
      for (var k = 0; k < 3; k += 1) {
        var sp = document.createElement('span');
        sp.textContent = '⭐';
        if (S.mode === 'solo' && k < stars) sp.className = 'on';
        if (S.mode === 'duo') sp.className = '';
        starsBox.appendChild(sp);
      }
      starsBox.setAttribute('aria-label', S.mode === 'solo' ? ('별 ' + stars + '개') : '별점 없음');
      starsBox.style.display = S.mode === 'duo' ? 'none' : '';
    }

    paintBests();
    /* 마지막 짝의 반짝임을 보고 나서 결과가 덮이도록 잠깐 기다린다 */
    var gen = S.gen;
    setTimeout(function () {
      if (S.gen !== gen) return;
      showResult();
      confetti();
    }, 640);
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
    refreshFamilyBest(S.level);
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

  /* ───────── 입력 ───────── */
  function bind() {
    var board = $('#board');
    if (board) {
      board.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('.card') : null;
        if (!btn) return;
        flip(Number(btn.dataset.i));
      });
    }

    $$('#levelSeg button').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.dataset.level === S.level && !S.ended) return;
        startGame(b.dataset.level, S.mode);
      });
    });
    $$('#modeSeg button').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.dataset.mode === S.mode && !S.ended) return;
        startGame(S.level, b.dataset.mode);
      });
    });
    var rs = $('#restartBtn');
    if (rs) rs.addEventListener('click', function () { startGame(S.level, S.mode); });

    $$('#levelPick .lvl').forEach(function (b) {
      b.addEventListener('click', function () {
        S.level = b.dataset.level;
        paintSegs();
        refreshFamilyBest(S.level);
      });
    });
    $$('#modePick .mode').forEach(function (b) {
      b.addEventListener('click', function () {
        S.mode = b.dataset.mode;
        paintSegs();
      });
    });

    var start = $('#startBtn');
    if (start) start.addEventListener('click', function () { startGame(S.level, S.mode); });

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
    if (again) again.addEventListener('click', function () { startGame(S.level, S.mode); });
    var change = $('#changeBtn');
    if (change) change.addEventListener('click', function () { hideResult(); showSplash(); });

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
        if ($('#result').classList.contains('is-on')) { hideResult(); }
      }
    });
  }

  /* ───────── 처음 ───────── */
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
    S.deck = buildDeck();
    renderBoard();
    paintSegs();
    paintBests();
    updateHud();
    bind();
    showSplash();

    /* 익명 로그인은 시작 화면에서 미리 (가족 기록 읽기) */
    if (window.MCNet) window.MCNet.ready();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
