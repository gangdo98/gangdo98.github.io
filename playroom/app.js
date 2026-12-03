/* 토실이 놀이방 — 게임존
   · 게임 목록은 data.js(window.PLAYROOM.games), 순서 바꾸기는 gameorder.js
   · '오늘은 누가 할까?' 뽑기 결과와 직접 추가한 할 일은 Firebase `tosil_story/playroom` (두 폰 실시간)
   연결이 안 되면 이 폰(localStorage)에만 저장하고 나중에 다시 맞춰요.
   이모티콘 갤러리는 단독 페이지(/emoticon/)로 옮겼습니다. */
(function () {
  'use strict';

  const FB_CONFIG = {
    apiKey: 'AIzaSyCvKMCwlJ-C0hgNQU_9mdWckhWciYa49js',
    authDomain: 'tosil-family.firebaseapp.com',
    databaseURL: 'https://tosil-family-default-rtdb.asia-southeast1.firebasedatabase.app',
    projectId: 'tosil-family',
    storageBucket: 'tosil-family.firebasestorage.app',
    messagingSenderId: '1017568368990',
    appId: '1:1017568368990:web:f6a30f86556847b01957cf'
  };
  const PATH = 'tosil_story/playroom';
  const STORE = 'tosil.playroom.v2';

  const DATA = window.PLAYROOM || { games: [] };

  /* ───────── 상태 ───────── */
  const state = {
    roulette: {      // 할 일 고르고 토실빠/토실맘 뽑기
      task: null,    // 고른 할 일 id
      custom: {},    // 직접 추가한 할 일 { id: {label, at} }
      result: null,  // { date, task, winner, at }
      spinning: false
    },
    sync: { state: 'wait', text: '연결 중' }
  };

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ───────── 저장 (이 폰) ───────── */
  function loadLocal() {
    try {
      const raw = localStorage.getItem(STORE);
      if (!raw) {
        /* 앞 버전(이모티콘까지 있던 시절) 저장값에서 뽑기 상태만 물려받는다 */
        const old = localStorage.getItem('tosil.playroom.v1');
        if (!old) return;
        const v = JSON.parse(old);
        const r = (v && v.roulette) || {};
        state.roulette.task = r.task || null;
        state.roulette.custom = r.custom || {};
        const res = r.result;
        state.roulette.result = res && res.task && res.winner ? {
          date: String(res.date || ''), task: String(res.task), winner: String(res.winner), at: Number(res.at || 0)
        } : null;
        saveLocal();
        return;
      }
      const v = JSON.parse(raw);
      if (v && typeof v === 'object') {
        const r = v.roulette || {};
        state.roulette.task = r.task || null;
        state.roulette.custom = r.custom || {};
        const res = r.result;
        state.roulette.result = res && res.task && res.winner ? {
          date: String(res.date || ''), task: String(res.task), winner: String(res.winner), at: Number(res.at || 0)
        } : null;
      }
    } catch (e) {}
  }
  function saveLocal() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        roulette: {
          task: state.roulette.task,
          custom: state.roulette.custom,
          result: state.roulette.result
        }
      }));
    } catch (e) {}
  }

  /* ───────── 동기화 표시 ───────── */
  function setSync(name, text) {
    state.sync = { state: name, text: text };
    const el = $('#syncChip');
    if (!el) return;
    el.dataset.state = name;
    const t = $('.synchip__text', el);
    if (t) t.textContent = text;
  }

  /* ───────── Firebase ───────── */
  let db = null;
  const refs = {};
  let firstResult = true;

  function initSync() {
    if (!window.firebase || typeof window.firebase.database !== 'function') {
      setSync('off', '이 폰에만 저장');
      return;
    }
    try {
      const app = firebase.apps && firebase.apps.length ? firebase.app() : firebase.initializeApp(FB_CONFIG);
      db = firebase.database(app);

      db.ref('.info/connected').on('value', (snap) => {
        const on = snap.val() === true;
        setSync(on ? 'on' : 'wait', on ? '부부 실시간 동기화 중' : '연결 대기 · 이 폰에 저장');
      });

      /* 룰렛 결과 (오늘 누가 할까) */
      refs.roulette = db.ref(PATH + '/roulette');
      refs.roulette.on('value', (snap) => {
        const v = snap.val();
        if (!v || typeof v !== 'object' || !v.winner || !v.task) return;
        const remote = { date: String(v.date || ''), task: String(v.task), winner: String(v.winner), at: Number(v.at || 0) };
        const cur = state.roulette.result;
        if (firstResult) {
          firstResult = false;
          if (cur && (cur.at || 0) > remote.at) { refs.roulette.set(cur).catch(() => {}); }
        }
        if (!cur || remote.at >= (cur.at || 0)) state.roulette.result = remote;
        saveLocal();
        paintRoulette();
      });

      /* 룰렛에 직접 추가한 할 일 — 두 폰 공용 목록(지운 건 지워진 채로) */
      refs.rouletteCustom = db.ref(PATH + '/rouletteCustom');
      refs.rouletteCustom.on('value', (snap) => {
        const val = snap.val() || {};
        const next = {};
        Object.keys(val).forEach((k) => {
          const it = val[k];
          if (it && typeof it === 'object' && it.label) next[k] = { label: String(it.label), at: Number(it.at || 0) };
        });
        state.roulette.custom = next;
        if (state.roulette.task && !taskById(state.roulette.task)) state.roulette.task = null;
        saveLocal();
        const box = $('#rTasks');
        if (box) box.innerHTML = chipsHtml();
        paintRoulette();
      });
    } catch (e) {
      setSync('off', '이 폰에만 저장');
    }
  }

  /* ───────── 계산 ───────── */
  function paintCounts() {
    const g = $('#gameNum');
    if (g) g.textContent = DATA.games.filter((x) => x.live).length;
  }

  /* ───────── 화면: 게임존 ───────── */
  /* 룰렛: 할 일을 먼저 고르고 → 토실빠 / 토실맘 중에 뽑기 */
  const TASKS = [
    { id: 'dish', emoji: '🍽️', label: '설거지' },
    { id: 'night', emoji: '🍜', label: '야식 사기' },
    { id: 'massage', emoji: '💆', label: '안마 10분' },
    { id: 'foot', emoji: '🦶', label: '발 마사지' },
    { id: 'coffee', emoji: '☕', label: '커피 사기' },
    { id: 'drink', emoji: '🥤', label: '음료 심부름' }
  ];
  const WHO = [
    { id: 'appa', name: '토실빠', emoji: '🧔' },
    { id: 'umma', name: '토실맘', emoji: '🤰' }
  ];

  function todayKey() {
    const d = new Date();
    const p = (n) => (n < 10 ? '0' + n : '' + n);
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function whoByName(name) { return WHO.filter((w) => w.name === name)[0] || null; }

  function taskList() {
    const list = TASKS.slice();
    Object.keys(state.roulette.custom)
      .sort((a, b) => (state.roulette.custom[a].at || 0) - (state.roulette.custom[b].at || 0))
      .forEach((id) => {
        const v = state.roulette.custom[id];
        if (v && v.label) list.push({ id: id, emoji: '✨', label: v.label, custom: true });
      });
    return list;
  }
  function taskById(id) {
    if (!id) return null;
    const found = taskList().filter((t) => t.id === id)[0];
    return found || null;
  }

  function chipsHtml() {
    const picked = taskById(state.roulette.task);
    return taskList().map((t) =>
      '<button class="rtask' + (picked && picked.id === t.id ? ' is-on' : '') + '" type="button" data-act="pick" data-id="' + esc(t.id) + '">' +
        '<span class="rtask__emoji" aria-hidden="true">' + esc(t.emoji) + '</span>' + esc(t.label) +
        (t.custom ? '<span class="rtask__x" data-act="deltask" data-id="' + esc(t.id) + '" aria-hidden="true">✕</span>' : '') +
      '</button>'
    ).join('');
  }

  function paintRoulette() {
    const box = $('#roulette');
    if (!box) return;
    const picked = taskById(state.roulette.task);
    const r = state.roulette.result;
    const live = r && r.date === todayKey() ? r : null;

    $$('.rtask', box).forEach((el) => el.classList.toggle('is-on', !!picked && el.dataset.id === picked.id));

    const emojiEl = $('#rEmoji'), textEl = $('#rText'), hintEl = $('#rHint');
    if (emojiEl && textEl && hintEl && !state.roulette.spinning) {
      if (picked && (!live || live.task !== picked.label)) {
        emojiEl.textContent = picked.emoji;
        textEl.textContent = picked.label;
        hintEl.textContent = '토실빠 vs 토실맘, 누가 할까요?';
      } else if (live) {
        const w = whoByName(live.winner);
        emojiEl.textContent = w ? w.emoji : '🎲';
        textEl.textContent = live.winner;
        hintEl.textContent = live.task + ' · 오늘은 ' + live.winner;
      } else {
        emojiEl.textContent = '🎲';
        textEl.textContent = '할 일을 먼저 골라 주세요';
        hintEl.textContent = '아래에서 하나 누르면 바로 뽑아요';
      }
    }

    const sayEl = $('#rSay');
    if (sayEl) {
      if (live) {
        sayEl.textContent = live.winner === '토실맘'
          ? '토실맘, 오늘 「' + live.task + '」 부탁해요 🙏'
          : '토실빠, 오늘 「' + live.task + '」 부탁해요 💪';
        sayEl.hidden = false;
      } else {
        sayEl.textContent = '';
        sayEl.hidden = true;
      }
    }

    const btn = $('#spinBtn');
    if (btn && !state.roulette.spinning) {
      btn.disabled = !picked;
      btn.textContent = picked ? (live ? '🎲 다시 뽑기' : '🎲 토실빠 vs 토실맘 뽑기') : '먼저 할 일을 골라 주세요';
    }

    const last = $('#rLast');
    if (last) {
      if (live) {
        last.textContent = '오늘 결과: ' + live.winner + ' · ' + live.task;
        last.hidden = false;
      } else if (r && r.winner) {
        last.textContent = '최근 결과: ' + r.winner + ' · ' + r.task + (r.date ? ' (' + r.date.slice(5).replace('-', '/') + ')' : '');
        last.hidden = false;
      } else {
        last.textContent = '';
        last.hidden = true;
      }
    }

    const share = $('#shareBtn');
    if (share) share.hidden = !live;
  }

  function rouletteHtml() {
    return '<section class="roulette" id="roulette">' +
      '<div class="roulette__head"><h3 class="roulette__title">오늘은 누가 할까?</h3><span class="roulette__note">할 일 고르고 뽑기</span></div>' +
      '<div class="roulette__face" id="rFace">' +
        '<span class="roulette__emoji" id="rEmoji" aria-hidden="true">🎲</span>' +
        '<span class="roulette__result" id="rText">할 일을 먼저 골라 주세요</span>' +
        '<span class="roulette__hint" id="rHint">아래에서 하나 누르면 바로 뽑아요</span>' +
      '</div>' +
      '<p class="roulette__say" id="rSay" hidden></p>' +
      '<p class="roulette__step"><i>1</i>오늘 할 일을 먼저 골라 주세요</p>' +
      '<div class="rtasks" id="rTasks">' + chipsHtml() + '</div>' +
      '<form class="rtask-add" id="rAddForm" autocomplete="off">' +
        '<input id="rAddText" type="text" maxlength="20" placeholder="다른 할 일 직접 추가 (예: 빨래 개기)" aria-label="할 일 직접 추가">' +
        '<button type="submit" aria-label="할 일 추가"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>' +
      '</form>' +
      '<p class="roulette__step"><i>2</i>토실빠 · 토실맘 중에 누가 할지 뽑아요</p>' +
      '<button class="spinbtn" id="spinBtn" type="button">먼저 할 일을 골라 주세요</button>' +
      '<button class="sharebtn" id="shareBtn" type="button" hidden>📤 결과 공유하기</button>' +
      '<p class="roulette__last" id="rLast" hidden></p>' +
      '</section>';
  }

  /* 게임 앱 — 게임만 모아 여는 앱(games.html)을 홈 화면에 추가하는 안내 카드 */
  function isStandalone() {
    try {
      return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        window.navigator.standalone === true;
    } catch (e) { return false; }
  }
  function installCardHtml() {
    const on = isStandalone();
    return '<a class="installcard' + (on ? ' is-on' : '') + '" href="./games.html' + (on ? '' : '?install=1') + '">' +
      '<span class="installcard__ico" aria-hidden="true">📲</span>' +
      '<span class="installcard__body">' +
        '<span class="installcard__title">게임 앱으로 홈 화면에 추가</span>' +
        '<span class="installcard__desc">' + (on
          ? '지금 앱으로 열고 있어요 · 게임 모음 보기'
          : '게임만 모아 여는 앱 · 한 번 설치하면 전체화면으로 바로 열려요') + '</span>' +
      '</span>' +
      '<span class="installcard__cta">' + (on ? '열기' : '설치 안내') + '</span>' +
      '</a>';
  }

  function renderGames() {
    let h = '<div class="intro">같이 놀 거리를 모아 두는 곳이에요. 배너를 누르면 바로 시작되고, <b>배너를 꾹 누르면 순서를 바꿀 수 있어요.</b> 바꾼 순서는 두 폰에 함께 저장됩니다. ' +
      '<button class="orderlink" type="button" data-ord-open="1">순서 바꾸기</button></div>';

    h += installCardHtml();

    const games = window.TosiliGameOrder ? window.TosiliGameOrder.ordered(DATA.games) : DATA.games;
    games.forEach((g) => {
      h += '<a class="gamecard" data-id="' + esc(g.id) + '" href="' + esc(g.url) + '">' +
        '<img class="gamecard__art" src="./assets/game-' + esc(g.id) + '.webp" alt="" width="58" height="58" decoding="async">' +
        '<span class="gamecard__body">' +
          '<span class="gamecard__tag">' + esc(g.tag) + '</span>' +
          '<span class="gamecard__name">' + esc(g.name) + '</span>' +
          '<span class="gamecard__desc">' + esc(g.desc) + '</span>' +
        '</span>' +
        '<span class="gamecard__cta">' + esc(g.cta) +
          '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>' +
        '</span></a>';
    });

    h += '<div class="slots" aria-hidden="true">' +
      '<div class="slot"><span class="slot__plus">＋</span><span class="slot__label">다음 게임 자리</span><span class="slot__sub">곧 추가</span></div>' +
      '<div class="slot"><span class="slot__plus">＋</span><span class="slot__label">다음 게임 자리</span><span class="slot__sub">곧 추가</span></div>' +
      '</div>';

    h += rouletteHtml();
    return h;
  }

  function spin() {
    if (state.roulette.spinning) return;
    const picked = taskById(state.roulette.task);
    if (!picked) { toast('할 일을 먼저 골라 주세요'); return; }
    const box = $('#roulette'), emojiEl = $('#rEmoji'), textEl = $('#rText'), hintEl = $('#rHint'), sayEl = $('#rSay'), btn = $('#spinBtn');
    if (!box || !emojiEl || !textEl || !hintEl) return;

    state.roulette.spinning = true;
    if (btn) { btn.disabled = true; btn.textContent = '뽑는 중…'; }
    box.classList.remove('is-spin');
    if (sayEl) { sayEl.hidden = true; sayEl.textContent = ''; }
    hintEl.textContent = picked.emoji + ' ' + picked.label;

    const winner = WHO[Math.random() < 0.5 ? 0 : 1];
    let i = 0;
    const total = 15;
    const step = () => {
      const cur = WHO[i % 2];
      emojiEl.textContent = cur.emoji;
      textEl.textContent = cur.name;
      i += 1;
      if (i < total) {
        setTimeout(step, 42 + i * i * 1.4);
        return;
      }
      emojiEl.textContent = winner.emoji;
      textEl.textContent = winner.name;
      hintEl.textContent = picked.emoji + ' ' + picked.label + ' · 오늘은 ' + winner.name;
      void box.offsetWidth;
      box.classList.add('is-spin');
      state.roulette.spinning = false;

      const result = { date: todayKey(), task: picked.label, winner: winner.name, at: Date.now() };
      state.roulette.result = result;
      saveLocal();
      paintRoulette();
      if (db) db.ref(PATH + '/roulette').set(result).catch(() => {});
      if (navigator.vibrate) { try { navigator.vibrate(28); } catch (e) {} }

      const face = $('#rFace');
      if (face) {
        const rect = face.getBoundingClientRect();
        if (rect.top < 70 || rect.bottom > window.innerHeight - 20) {
          try { face.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
        }
      }
      toast(winner.name === '토실맘'
        ? '토실맘 · ' + picked.label + ' 당첨! 공유해서 알려 주세요'
        : '토실빠 · ' + picked.label + ' 당첨!');
    };
    step();
  }

  function pickTask(id) {
    if (state.roulette.spinning) return;
    state.roulette.task = id;
    saveLocal();
    paintRoulette();
    spin();
  }

  function addRouletteTask(text) {
    const label = String(text || '').trim().slice(0, 20);
    if (!label) return false;
    const dup = taskList().filter((t) => t.label === label)[0];
    if (dup) { state.roulette.task = dup.id; paintRoulette(); toast('「' + label + '」 이미 있어요'); return false; }
    const id = 'rt' + Date.now().toString(36);
    const at = Date.now();
    state.roulette.custom[id] = { label: label, at: at };
    state.roulette.task = id;
    saveLocal();
    const box = $('#rTasks');
    if (box) box.innerHTML = chipsHtml();
    paintRoulette();
    if (db) db.ref(PATH + '/rouletteCustom/' + id).set({ label: label, at: at }).catch(() => {});
    toast('「' + label + '」 추가했어요 · 눌러서 뽑아요');
    return true;
  }

  function deleteRouletteTask(id) {
    const t = state.roulette.custom[id];
    if (!t) return;
    if (!window.confirm('「' + t.label + '」 지울까요?')) return;
    delete state.roulette.custom[id];
    if (state.roulette.task === id) state.roulette.task = null;
    saveLocal();
    const box = $('#rTasks');
    if (box) box.innerHTML = chipsHtml();
    paintRoulette();
    if (db) db.ref(PATH + '/rouletteCustom/' + id).remove().catch(() => {});
  }

  function shareResult() {
    const r = state.roulette.result;
    if (!r || !r.winner) return;
    const text = '오늘 [' + r.task + '] 당첨: ' + r.winner + '! 🎲';
    const copied = () => toast('결과를 복사했어요 · 붙여넣어 알려 주세요');

    if (navigator.share) {
      navigator.share({ title: '토실이 놀이방', text: text }).then(function () {}).catch(function (e) {
        if (e && e.name === 'AbortError') return;
        copyText(text, copied);
      });
      return;
    }
    copyText(text, copied);
  }

  function copyText(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { legacyCopy(text, done); });
      return;
    }
    legacyCopy(text, done);
  }

  function legacyCopy(text, done) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok) done(); else toast(text);
    } catch (e) { toast(text); }
  }

  /* ───────── 렌더 ───────── */
  function render() {
    const board = $('#board');
    if (!board) return;
    board.innerHTML = renderGames();
    if (window.TosiliGameOrder) window.TosiliGameOrder.mount(board);
    paintRoulette();
    paintCounts();
  }

  /* ───────── 토스트 ───────── */
  let toastTimer = null;
  function toast(text) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    void el.offsetWidth;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('is-on');
      setTimeout(() => { el.hidden = true; }, 220);
    }, 1700);
  }

  /* ───────── 이벤트 ───────── */
  function wire() {
    document.addEventListener('click', (e) => {
      const rtask = e.target.closest('.rtask');
      if (rtask) {
        if (e.target.closest('.rtask__x')) { deleteRouletteTask(rtask.dataset.id); return; }
        pickTask(rtask.dataset.id);
        return;
      }

      const spinBtn = e.target.closest('#spinBtn');
      if (spinBtn) { spin(); return; }

      const shareBtn = e.target.closest('#shareBtn');
      if (shareBtn) { shareResult(); return; }
    });

    document.addEventListener('submit', (e) => {
      const rform = e.target.closest('#rAddForm');
      if (!rform) return;
      e.preventDefault();
      const input = $('#rAddText');
      if (!input) return;
      const ok = addRouletteTask(input.value);
      input.value = '';
      if (ok) input.blur();
      else input.focus();
    });

    /* 맨 위로 버튼 */
    const fabTop = $('#fabTop');
    const onScroll = () => {
      if (!fabTop) return;
      fabTop.classList.toggle('is-on', window.scrollY > 260 ||
        (document.documentElement.scrollTop || 0) > 260);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ───────── 시작 ───────── */
  function start() {
    loadLocal();
    render();
    wire();
    initSync();
    if (window.TosiliGameOrder) {
      window.TosiliGameOrder.init(DATA.games, {
        el: $('#board'),
        onOrderChange: function () { window.TosiliGameOrder.apply(); }
      });
    }
    paintCounts();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
