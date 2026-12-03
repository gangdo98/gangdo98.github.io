/* 토실이 태교 및 놀이방
   동화 읽음 체크 · 위시리스트 : Firebase `tosil_story/playroom` (두 폰 실시간)
   연결이 안 되면 이 폰(localStorage)에만 저장하고 나중에 다시 맞춰요.          */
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
  const STORE = 'tosil.playroom.v1';

  const DATA = window.PLAYROOM || { groups: [], stories: [], games: [], playlists: [], wishDefaults: [] };
  const STORIES = DATA.stories;
  const GROUPS = DATA.groups;
  const WISH_DEFAULT = DATA.wishDefaults;
  const KINDS = ['영화', '다큐', '산책', '전시', '나들이'];

  /* ───────── 상태 ───────── */
  const state = {
    tab: 'games',
    filter: 'all',
    stories: {},     // { storyId: true }
    wishChecks: {},  // { wishId: true }
    wishCustom: {},  // { id: {text, kind, at} }
    wishGone: {},    // { defaultId: true }
    music: {         // 태교 음악: 연 테마와 그 테마에서 몇 번째 영상인지
      id: null,
      idx: 0
    },
    yoga: {          // 산전요가: 연 구간과 그 구간에서 몇 번째 영상인지
      stage: null,
      idx: 0
    },
    emoticons: {     // 이모티콘 갤러리: manifest에서 불러온 목록
      list: [],
      filter: 'all',
      loading: true,
      error: false
    },
    roulette: {      // 할 일 고르고 토실빠/토실맘 뽑기
      task: null,    // 고른 할 일 id
      custom: {},    // 직접 추가한 할 일 { id: {label, at} }
      result: null,  // { date, task, winner, at }
      spinning: false
    },
    sync: { state: 'wait', text: '연결 중' }
  };

  /* 탭 해시 — #music 처럼, 짧게 #m 으로도 바로 열린다 */
  const TAB_ALIAS = { games: 'games', emoticon: 'emoticon', g: 'games', e: 'emoticon' };

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ───────── 저장 (이 폰) ───────── */
  function loadLocal() {
    try {
      const raw = localStorage.getItem(STORE);
      if (!raw) return;
      const v = JSON.parse(raw);
      if (v && typeof v === 'object') {
        state.stories = v.stories || {};
        state.wishChecks = v.wishChecks || {};
        state.wishCustom = v.wishCustom || {};
        state.wishGone = v.wishGone || {};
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
        stories: state.stories,
        wishChecks: state.wishChecks,
        wishCustom: state.wishCustom,
        wishGone: state.wishGone,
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
  let firstStories = true, firstChecks = true, firstCustom = true, firstGone = true, firstResult = true;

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

      /* 동화 읽음 */
      refs.stories = db.ref(PATH + '/stories');
      refs.stories.on('value', (snap) => {
        const val = snap.val() || {};
        if (firstStories) {
          firstStories = false;
          const patch = {};
          Object.keys(state.stories).forEach((k) => { if (state.stories[k] && !val[k]) patch[k] = true; });
          if (Object.keys(patch).length) { refs.stories.update(patch).catch(() => {}); }
        }
        const next = {};
        Object.keys(val).forEach((k) => { if (val[k] === true) next[k] = true; });
        Object.keys(state.stories).forEach((k) => { if (state.stories[k] && !(k in next)) next[k] = true; });
        state.stories = next;
        saveLocal();
        if (state.tab === 'stories') { paintCounts(); }
        refreshStories();
      });

      /* 위시 체크 */
      refs.checks = db.ref(PATH + '/wish/checks');
      refs.checks.on('value', (snap) => {
        const val = snap.val() || {};
        if (firstChecks) {
          firstChecks = false;
          const patch = {};
          Object.keys(state.wishChecks).forEach((k) => { if (state.wishChecks[k] && !val[k]) patch[k] = true; });
          if (Object.keys(patch).length) { refs.checks.update(patch).catch(() => {}); }
        }
        const next = {};
        Object.keys(val).forEach((k) => { if (val[k] === true) next[k] = true; });
        Object.keys(state.wishChecks).forEach((k) => { if (state.wishChecks[k] && !(k in next)) next[k] = true; });
        state.wishChecks = next;
        saveLocal();
        paintCounts();
        if (state.tab === 'wish') refreshWish();
      });

      /* 위시 직접 추가 */
      refs.custom = db.ref(PATH + '/wish/custom');
      refs.custom.on('value', (snap) => {
        const val = snap.val() || {};
        if (firstCustom) {
          firstCustom = false;
          const patch = {};
          Object.keys(state.wishCustom).forEach((k) => { if (!(k in val)) patch[k] = state.wishCustom[k]; });
          if (Object.keys(patch).length) { refs.custom.update(patch).catch(() => {}); }
        }
        const next = {};
        Object.keys(val).forEach((k) => {
          const v = val[k];
          if (v && typeof v === 'object' && v.text) next[k] = { text: v.text, kind: v.kind || '기타', at: v.at || 0 };
        });
        Object.keys(state.wishCustom).forEach((k) => { if (!(k in next)) next[k] = state.wishCustom[k]; });
        state.wishCustom = next;
        saveLocal();
        paintCounts();
        if (state.tab === 'wish') refreshWish();
      });

      /* 지운 기본 항목 */
      refs.gone = db.ref(PATH + '/wish/gone');
      refs.gone.on('value', (snap) => {
        const val = snap.val() || {};
        if (firstGone) {
          firstGone = false;
          const patch = {};
          Object.keys(state.wishGone).forEach((k) => { if (state.wishGone[k] && !val[k]) patch[k] = true; });
          if (Object.keys(patch).length) { refs.gone.update(patch).catch(() => {}); }
        }
        const next = {};
        Object.keys(val).forEach((k) => { if (val[k] === true) next[k] = true; });
        Object.keys(state.wishGone).forEach((k) => { if (state.wishGone[k] && !(k in next)) next[k] = true; });
        state.wishGone = next;
        saveLocal();
        if (state.tab === 'wish') refreshWish();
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
        if (state.tab === 'games') paintRoulette();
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
        if (state.tab === 'games') {
          const box = $('#rTasks');
          if (box) box.innerHTML = chipsHtml();
          paintRoulette();
        }
      });
    } catch (e) {
      setSync('off', '이 폰에만 저장');
    }
  }

  /* ───────── 계산 ───────── */
  function storyDone() { return STORIES.filter((s) => state.stories[s.id]).length; }

  function wishList() {
    const list = [];
    WISH_DEFAULT.forEach((w) => { if (!state.wishGone[w.id]) list.push({ id: w.id, kind: w.kind, text: w.text, def: true }); });
    Object.keys(state.wishCustom).sort((a, b) => (state.wishCustom[a].at || 0) - (state.wishCustom[b].at || 0))
      .forEach((id) => { const v = state.wishCustom[id]; list.push({ id: id, kind: v.kind || '기타', text: v.text, def: false }); });
    return list;
  }

  function paintCounts() {
    const n = storyDone(), total = STORIES.length;
    const stDone = $('#stDone'), stTotal = $('#stTotal'), stPct = $('#stPct');
    if (stDone) stDone.textContent = n;
    if (stTotal) stTotal.textContent = total;
    if (stPct) stPct.textContent = Math.round((n / total) * 100) + '%';

    const wl = wishList();
    const wd = wl.filter((w) => state.wishChecks[w.id]).length;
    const wD = $('#wishDone'), wT = $('#wishTotal');
    if (wD) wD.textContent = wd;
    if (wT) wT.textContent = wl.length;
    const g = $('#gameNum');
    if (g) g.textContent = DATA.games.filter((x) => x.live).length;
    const en = $('#emoNum');
    if (en && state.emoticons.list.length) {
      en.innerHTML = state.emoticons.list.length + '<span class="stat__of">개</span>';
    }
  }

  /* ───────── 화면: 동화책 ───────── */
  function storyCard(s) {
    const done = !!state.stories[s.id];
    return '' +
      '<article class="story' + (done ? ' is-done' : '') + '">' +
        '<button class="check" type="button" role="checkbox" aria-checked="' + (done ? 'true' : 'false') + '"' +
          ' data-act="story" data-id="' + esc(s.id) + '" aria-label="' + esc(s.title) + ' 읽었어요 표시">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.6l4.6 4.6L19.5 6.8"/></svg>' +
        '</button>' +
        '<div class="story__body">' +
          '<a class="story__title" href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.title) + '</a>' +
          '<p class="story__meta"><span>' + esc(s.author) + '</span><span aria-hidden="true">·</span>' +
            '<span class="minbadge">' + s.min + '분</span></p>' +
          (s.line ? '<p class="story__line">' + esc(s.line) + '</p>' : '') +
        '</div>' +
        '<a class="story__go" href="' + esc(s.url) + '" target="_blank" rel="noopener" aria-label="' + esc(s.title) + ' 읽으러 가기">' +
          '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 6l6 6-6 6"/></svg>' +
        '</a>' +
      '</article>';
  }

  function renderStories() {
    const n = storyDone(), total = STORIES.length;
    let h = '';
    h += '<div class="intro">한국어로 번역된 짧은 고전 동화 <b>' + total + '편</b>을 읽는 시간 순으로 모았어요. ' +
         '제목을 누르면 그 동화 페이지가 새 창에서 열립니다. 읽어 준 동화는 왼쪽 네모로 표시해 두세요. ' +
         '<a href="' + esc(DATA.fairyTalez) + '" target="_blank" rel="noopener">fairytalez 한국어 목록</a></div>';

    h += '<div class="groupnav" role="group" aria-label="읽는 시간">' +
      '<button class="gchip' + (state.filter === 'all' ? ' is-on' : '') + '" type="button" data-filter="all">전체 ' + total + '</button>';
    GROUPS.forEach((g) => {
      const c = STORIES.filter((s) => s.group === g.id).length;
      h += '<button class="gchip' + (state.filter === g.id ? ' is-on' : '') + '" type="button" data-filter="' + g.id + '">' + esc(g.name.replace('짜리 이야기', '').replace('누구나 아는 고전 10편', '고전')) + ' ' + c + '</button>';
    });
    h += '</div>';

    h += '<div class="donebar"><span>읽은 동화</span>' +
      '<span class="donebar__val">' + n + ' / ' + total + '</span>' +
      '<span class="donebar__bar"><span class="donebar__fill" id="doneFill" style="width:' + Math.round((n / total) * 100) + '%"></span></span></div>';

    GROUPS.forEach((g) => {
      if (state.filter !== 'all' && state.filter !== g.id) return;
      const list = STORIES.filter((s) => s.group === g.id);
      const d = list.filter((s) => state.stories[s.id]).length;
      h += '<section class="group" id="g-' + g.id + '">' +
        '<div class="group__head"><h3 class="group__name">' + esc(g.name) + '</h3>' +
        '<span class="group__note">' + esc(g.note) + '</span>' +
        '<span class="group__count">' + d + '/' + list.length + '</span></div>' +
        list.map(storyCard).join('') +
        '</section>';
    });

    const dd = DATA.daddyStory;
    if (dd) {
      h += '<a class="daddy" href="' + esc(dd.url) + '" target="_blank" rel="noopener">' +
        '<span class="daddy__emoji" aria-hidden="true">🌱</span>' +
        '<span class="daddy__badge">아빠 목소리로 읽어 주기</span>' +
        '<span class="daddy__name">' + esc(dd.name) + '</span>' +
        '<span class="daddy__note">' + esc(dd.note) + '</span>' +
        '<span class="daddy__desc">' + esc(dd.desc) + '</span>' +
        '<span class="daddy__cta">이야기 보따리 열기' +
          '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>' +
        '</span></a>';
    }
    return h;
  }

  function refreshStories() {
    /* 목록 전체를 다시 그리지 않고 바뀐 카드만 갱신 (스크롤 위치 유지) */
    if (state.tab !== 'stories') return;
    STORIES.forEach((s) => {
      const btn = document.querySelector('.check[data-id="' + s.id + '"]');
      if (!btn) return;
      const done = !!state.stories[s.id];
      btn.setAttribute('aria-checked', done ? 'true' : 'false');
      const card = btn.closest('.story');
      if (card) card.classList.toggle('is-done', done);
    });
    const fill = $('#doneFill');
    if (fill) fill.style.width = Math.round((storyDone() / STORIES.length) * 100) + '%';
    const dbv = document.querySelector('.donebar__val');
    if (dbv) dbv.textContent = storyDone() + ' / ' + STORIES.length;
    $$('.group').forEach((sec) => {
      const id = sec.id.replace('g-', '');
      const list = STORIES.filter((s) => s.group === id);
      const c = sec.querySelector('.group__count');
      if (c) c.textContent = list.filter((s) => state.stories[s.id]).length + '/' + list.length;
    });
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

  /* ───────── 화면: 태교 음악 ───────── */
  const PLAYLISTS = DATA.playlists || [];

  function musicTheme(id) {
    return PLAYLISTS.filter((p) => p.id === id)[0] || null;
  }

  function musicVideo(p) {
    const list = (p && p.videos) || [];
    if (!list.length) return null;
    return list[state.music.idx % list.length];
  }

  /* 임베드 주소는 youtube-nocookie (쿠키 적음). 재생은 사용자가 테마를 누른 제스처 안에서 시작 */
  function embedUrl(v) {
    return 'https://www.youtube-nocookie.com/embed/' + v.id +
      '?autoplay=1&playsinline=1&rel=0&hl=ko';
  }

  function searchUrl(p) {
    return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(p.q || p.name);
  }

  function musicPlayer(p) {
    const v = musicVideo(p);
    if (!v) return '';
    const many = ((p.videos || []).length > 1);
    return '<div class="mplayer" id="mplayer">' +
      '<div class="mplayer__frame">' +
        '<iframe src="' + esc(embedUrl(v)) + '" title="' + esc(v.title) + '" loading="lazy"' +
          ' allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"' +
          ' referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>' +
      '</div>' +
      '<div class="mplayer__bar">' +
        '<span class="mplayer__meta">' +
          '<span class="mplayer__title">' + esc(v.title) + '</span>' +
          '<span class="mplayer__sub">' + esc(v.ch) + ' · ' + esc(v.len) + '</span>' +
        '</span>' +
        (many ? '<button class="mplayer__btn" type="button" data-act="musicnext">다른 영상</button>' : '') +
        '<button class="mplayer__btn mplayer__btn--x" type="button" data-act="musicclose" aria-label="플레이어 닫기">' +
          '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
        '</button>' +
      '</div>' +
      '<p class="mplayer__fallback">소리가 안 나오면 플레이어의 ▶를 한 번 눌러 주세요 · ' +
        '<a href="https://www.youtube.com/watch?v=' + esc(v.id) + '" target="_blank" rel="noopener">유튜브에서 열기</a> · ' +
        '<a href="' + esc(searchUrl(p)) + '" target="_blank" rel="noopener">검색으로 더 보기</a></p>' +
    '</div>';
  }

  function renderMusic() {
    let h = '<div class="intro">테마를 누르면 화면을 나가지 않고 <b>바로 아래에 작은 유튜브 플레이어</b>가 열려요. 다른 테마를 누르면 그 자리에서 바뀌고, 같은 테마를 한 번 더 누르면 닫힙니다.</div>';
    PLAYLISTS.forEach((p) => {
      const on = state.music.id === p.id;
      h += '<button class="plist' + (on ? ' is-on' : '') + '" type="button" data-act="music" data-id="' + esc(p.id) + '"' +
        ' aria-expanded="' + (on ? 'true' : 'false') + '">' +
        '<span class="plist__icon" aria-hidden="true">' + esc(p.emoji) + '</span>' +
        '<span class="plist__body"><span class="plist__name">' + esc(p.name) + '</span>' +
        '<span class="plist__desc">' + esc(p.desc) + '</span></span>' +
        '<span class="plist__go" aria-hidden="true">' +
          (on
            ? '<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2.4"/></svg>'
            : '<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>') +
        '</span></button>';
      if (on) h += musicPlayer(p);
    });
    h += '<div class="intro">배 속 아기에게는 소리가 조금 작게, 오래 듣는 게 좋아요. 잠들기 전엔 <b>자장가·빗소리</b>부터 천천히.</div>';
    return h;
  }

  /* 테마를 열거나 닫을 때 — 스크롤을 유지하고, 플레이어가 화면 밖이면 그쪽으로만 살짝 옮긴다 */
  function renderMusicInto(showPlayer) {
    if (state.tab !== 'music') return;
    const board = $('#board');
    const scrollY = window.scrollY;
    board.innerHTML = renderMusic();
    if (showPlayer) {
      const pl = $('#mplayer');
      if (pl) {
        const r = pl.getBoundingClientRect();
        /* 아래 있으면 플로팅 버튼(≈100px)에 가리지 않게 조금만 올리고, 위로 잘렸으면 내린다 */
        const down = Math.max(0, r.bottom - (window.innerHeight - 100));
        if (down > 0) { window.scrollTo({ top: scrollY + down, behavior: 'smooth' }); return; }
        if (r.top < 12) { window.scrollTo({ top: Math.max(0, scrollY + r.top - 12), behavior: 'smooth' }); return; }
      }
    }
    window.scrollTo({ top: scrollY, behavior: 'auto' });
  }

  /* '다른 영상' — 플레이어만 갈아 끼워 스크롤이 튀지 않게 */
  function nextMusicVideo() {
    const p = musicTheme(state.music.id);
    const old = $('#mplayer');
    if (!p || !old) return;
    state.music.idx = (state.music.idx + 1) % Math.max(1, (p.videos || []).length);
    const box = document.createElement('div');
    box.innerHTML = musicPlayer(p);
    const fresh = box.firstElementChild;
    if (fresh) old.replaceWith(fresh);
  }

  /* ───────── 화면: 산전요가 ───────── */
  const YOGA = DATA.yogaStages || [];
  const YOGA_CH = DATA.yogaChannels || [];
  const YOGA_NOTE = '임신 중 운동은 주치의와 상의하고, 통증·출혈·어지럼이 있으면 바로 멈추세요.';

  function yogaStage(id) { return YOGA.filter((s) => s.id === id)[0] || null; }
  function yogaVideo(s) {
    const list = (s && s.videos) || [];
    if (!list.length) return null;
    return list[state.yoga.idx % list.length];
  }

  /* 임베드 주소는 태교 음악과 같은 youtube-nocookie. 카드를 누른 제스처 안에서 재생 시작 */
  function yogaPlayer(s) {
    const v = yogaVideo(s);
    if (!v) return '';
    const list = s.videos || [];
    const many = list.length > 1;
    const idx = state.yoga.idx % list.length;

    let picks = '';
    if (many) {
      picks = '<div class="ypicks" role="group" aria-label="이 구간 다른 영상">' + list.map(function (vv, i) {
        return '<button class="ypick' + (i === idx ? ' is-on' : '') + '" type="button" data-act="yogapick" data-i="' + i + '"' +
          ' aria-pressed="' + (i === idx ? 'true' : 'false') + '">' +
          '<span class="ypick__n" aria-hidden="true">' + (i + 1) + '</span>' + esc(vv.title) + '</button>';
      }).join('') + '</div>';
    }

    return '<div class="mplayer" id="yplayer">' +
      '<div class="mplayer__frame">' +
        '<iframe src="' + esc(embedUrl(v)) + '" title="' + esc(v.title) + '" loading="lazy"' +
          ' allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"' +
          ' referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>' +
      '</div>' +
      '<div class="mplayer__bar">' +
        '<span class="mplayer__meta">' +
          '<span class="mplayer__title">' + esc(v.title) + '</span>' +
          '<span class="mplayer__sub">' + esc(v.ch) + ' · ' + esc(v.len) + ' · 조회 ' + esc(v.views || '') + '</span>' +
        '</span>' +
        (many ? '<button class="mplayer__btn" type="button" data-act="yoganext">다른 영상</button>' : '') +
        '<button class="mplayer__btn mplayer__btn--x" type="button" data-act="yogaclose" aria-label="플레이어 닫기">' +
          '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
        '</button>' +
      '</div>' +
      picks +
      '<p class="mplayer__fallback">소리가 안 나오면 플레이어의 ▶를 한 번 눌러 주세요 · ' +
        '<a href="https://www.youtube.com/watch?v=' + esc(v.id) + '" target="_blank" rel="noopener">유튜브에서 열기</a></p>' +
    '</div>';
  }

  function yogaStageHtml(s) {
    const on = state.yoga.stage === s.id;
    const list = s.videos || [];
    const chs = [];
    list.forEach(function (v) { if (chs.indexOf(v.ch) === -1) chs.push(v.ch); });

    return '<section class="ystage' + (on ? ' is-on' : '') + '" data-stage="' + esc(s.id) + '">' +
      '<button class="ycard" type="button" data-act="yoga" data-id="' + esc(s.id) + '"' +
        ' aria-expanded="' + (on ? 'true' : 'false') + '">' +
        '<span class="ycard__top">' +
          '<span class="ycard__emoji" aria-hidden="true">' + esc(s.emoji) + '</span>' +
          '<span class="ycard__dday">D-' + esc(String(s.dday)) + '</span>' +
          '<span class="ycard__weeks">' + esc(s.weeks) + '</span>' +
          '<span class="ycard__go" aria-hidden="true">' + (on ? '■' : '▶') + '</span>' +
        '</span>' +
        '<span class="ycard__name">' + esc(s.name) + '</span>' +
        '<span class="ycard__desc">' + esc(s.desc) + '</span>' +
        '<span class="ycard__meta">🎬 ' + list.length + '편 · ' + esc(chs.join(' · ')) + '</span>' +
      '</button>' +
      (on ? yogaPlayer(s) : '') +
      '<a class="ygosearch" href="' + esc(searchUrl(s)) + '" target="_blank" rel="noopener">이 구간 영상 유튜브에서 더 보기' +
        '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg></a>' +
    '</section>';
  }

  function renderYoga() {
    if (!YOGA.length) return '<p class="empty">산전요가 목록을 아직 준비 중이에요.</p>';

    let h = '<div class="intro">몸이 달라지는 시기마다 맞는 요가가 달라서 출산까지 남은 날짜(<b>D-130 ~ D-10</b>)로 다섯 구간을 나눠 담았어요. ' +
      '카드를 누르면 화면을 나가지 않고 <b>바로 아래에 작은 유튜브 플레이어</b>가 열려요. 같은 카드를 한 번 더 누르면 닫힙니다.</div>';

    h += '<p class="yoganote"><span class="yoganote__i" aria-hidden="true">⚠️</span><span>' + esc(YOGA_NOTE) + '</span></p>';

    h += YOGA.map(yogaStageHtml).join('');

    if (YOGA_CH.length) {
      h += '<div class="sechead ysechead"><h3 class="sechead__title">국내 산전요가 채널</h3>' +
        '<span class="sechead__note">' + YOGA_CH.length + '곳 · 누르면<br>유튜브로 열려요</span></div>';
      h += YOGA_CH.map(function (c, i) {
        return '<a class="ych" href="' + esc(c.url) + '" target="_blank" rel="noopener">' +
          '<span class="ych__num" aria-hidden="true">' + (i + 1) + '</span>' +
          '<span class="ych__body"><span class="ych__name">' + esc(c.name) + '</span>' +
            '<span class="ych__desc">' + esc(c.desc) + '</span></span>' +
          '<span class="ych__subs">구독 ' + esc(c.subs) + '</span></a>';
      }).join('');
    }

    h += '<div class="intro">영상이 지워져도 구간마다 <b>유튜브 검색 링크</b>가 남아 있어요. 조회수는 2026-12-01 기준입니다.</div>';
    return h;
  }

  /* 구간을 열거나 닫을 때 — 스크롤을 크게 흔들지 않고 카드·플레이어가 보이게만 맞춘다 */
  function renderYogaInto(showPlayer) {
    if (state.tab !== 'yoga') return;
    const board = $('#board');
    const scrollY = window.scrollY;
    const openId = state.yoga.stage;
    board.innerHTML = renderYoga();
    if (openId) {
      const card = document.querySelector('.ystage[data-stage="' + openId + '"] .ycard');
      if (card) {
        const r = card.getBoundingClientRect();
        if (r.top < 10) { window.scrollTo({ top: Math.max(0, scrollY + r.top - 10), behavior: 'smooth' }); return; }
        if (showPlayer) {
          const pl = $('#yplayer');
          if (pl) {
            const pr = pl.getBoundingClientRect();
            const down = Math.max(0, pr.bottom - (window.innerHeight - 96));
            if (down > 0) { window.scrollTo({ top: scrollY + down, behavior: 'smooth' }); return; }
          }
        }
      }
    }
    window.scrollTo({ top: scrollY, behavior: 'auto' });
  }

  /* 영상 칩·'다른 영상' — 플레이어만 갈아 끼워 스크롤이 튀지 않게 */
  function refreshYogaPlayer() {
    const s = yogaStage(state.yoga.stage);
    const old = $('#yplayer');
    if (!s || !old) return;
    const box = document.createElement('div');
    box.innerHTML = yogaPlayer(s);
    const fresh = box.firstElementChild;
    if (fresh) old.replaceWith(fresh);
  }

  /* ───────── 화면: 위시 ───────── */
  function wishRow(w) {
    const done = !!state.wishChecks[w.id];
    return '<article class="wishrow' + (done ? ' is-done' : '') + '" data-wish="' + esc(w.id) + '">' +
      '<button class="check" type="button" role="checkbox" aria-checked="' + (done ? 'true' : 'false') + '"' +
        ' data-act="wish" data-id="' + esc(w.id) + '" aria-label="' + esc(w.text) + ' 다녀왔어요 표시">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.6l4.6 4.6L19.5 6.8"/></svg>' +
      '</button>' +
      '<div class="wishrow__body"><span class="wishrow__kind">' + esc(w.kind) + '</span>' +
        '<span class="wishrow__text">' + esc(w.text) + '</span></div>' +
      '<button class="delbtn" type="button" data-act="delwish" data-id="' + esc(w.id) + '" aria-label="' + esc(w.text) + ' 지우기">' +
        '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
      '</button></article>';
  }

  function renderWish() {
    const list = wishList();
    const done = list.filter((w) => state.wishChecks[w.id]).length;
    let h = '<div class="intro">출산 전에 같이 하고 싶은 것들. 다녀오면 네모를 눌러 두고, 새로 생각난 건 아래에 적어 두세요. 항목은 두 폰에 함께 저장돼요.</div>';

    h += '<form class="addwish" id="wishForm" autocomplete="off">' +
      '<select id="wishKind" aria-label="종류">' + KINDS.map((k) => '<option value="' + k + '">' + k + '</option>').join('') + '</select>' +
      '<input id="wishText" type="text" maxlength="60" placeholder="예: 해운대 영화 한 편" aria-label="하고 싶은 것">' +
      '<button type="submit" aria-label="추가"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>' +
      '</form>';

    h += '<div class="donebar"><span>다녀온 것</span><span class="donebar__val">' + done + ' / ' + list.length + '</span>' +
      '<span class="donebar__bar"><span class="donebar__fill" style="width:' + (list.length ? Math.round((done / list.length) * 100) : 0) + '%"></span></span></div>';

    if (!list.length) {
      h += '<p class="empty">아직 비어 있어요. 위에 한 줄 적어서 하나씩 채워 볼까요?</p>';
    } else {
      h += list.map(wishRow).join('');
    }
    return h;
  }

  function refreshWish() {
    if (state.tab !== 'wish') return;
    const list = wishList();
    const done = list.filter((w) => state.wishChecks[w.id]).length;
    $$('.wishrow').forEach((row) => {
      const id = row.dataset.wish;
      const on = !!state.wishChecks[id];
      row.classList.toggle('is-done', on);
      const btn = row.querySelector('.check');
      if (btn) btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    const bar = document.querySelector('.board .donebar');
    if (bar) {
      const val = bar.querySelector('.donebar__val');
      if (val) val.textContent = done + ' / ' + list.length;
      const fill = bar.querySelector('.donebar__fill');
      if (fill) fill.style.width = (list.length ? Math.round((done / list.length) * 100) : 0) + '%';
    }
  }

  /* ───────── 탭 · 렌더 ───────── */
  function render() {
    const board = $('#board');
    if (!board) return;
    if (state.tab === 'emoticon') board.innerHTML = renderEmoticon();
    else board.innerHTML = renderGames();

    $$('.tab').forEach((t) => t.setAttribute('aria-selected', t.dataset.tab === state.tab ? 'true' : 'false'));
    if (state.tab === 'games') {
      if (window.TosiliGameOrder) window.TosiliGameOrder.mount(board);
      paintRoulette();
    }
    paintCounts();
  }

  function setTab(tab, push) {
    tab = TAB_ALIAS[tab] || 'games';
    state.tab = tab;
    state.filter = 'all';
    render();
    if (push) {
      try { history.replaceState(null, '', '#' + tab); } catch (e) {}
    }
    if (tab === 'emoticon') loadEmoticons();
    window.scrollTo({ top: 0, behavior: 'auto' });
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
    $('#tabs').addEventListener('click', (e) => {
      const b = e.target.closest('.tab');
      if (!b) return;
      setTab(b.dataset.tab, true);
    });

    document.addEventListener('click', (e) => {
      const echip = e.target.closest('.echip');
      if (echip) {
        if (echip.disabled) return;
        state.emoticons.filter = echip.dataset.efilter || 'all';
        repaintEmoticon(true);
        return;
      }

      const chip = e.target.closest('.gchip');
      if (chip) {
        state.filter = chip.dataset.filter;
        render();
        return;
      }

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

      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      const id = btn.dataset.id;

      if (act === 'music') {
        const wasOpen = state.music.id === id;
        state.music.id = wasOpen ? null : id;
        state.music.idx = 0;
        renderMusicInto(!wasOpen);
        return;
      }

      if (act === 'musicnext') { nextMusicVideo(); return; }

      if (act === 'musicclose') {
        state.music.id = null;
        state.music.idx = 0;
        renderMusicInto(false);
        return;
      }

      if (act === 'yoga') {
        const wasOpen = state.yoga.stage === id;
        state.yoga.stage = wasOpen ? null : id;
        state.yoga.idx = 0;
        renderYogaInto(!wasOpen);
        return;
      }

      if (act === 'yoganext') {
        const s = yogaStage(state.yoga.stage);
        if (!s) return;
        state.yoga.idx = (state.yoga.idx + 1) % Math.max(1, (s.videos || []).length);
        refreshYogaPlayer();
        return;
      }

      if (act === 'yogapick') {
        state.yoga.idx = Math.abs(parseInt(btn.dataset.i, 10) || 0);
        refreshYogaPlayer();
        return;
      }

      if (act === 'yogaclose') {
        state.yoga.stage = null;
        state.yoga.idx = 0;
        renderYogaInto(false);
        return;
      }

      if (act === 'emobig') { openEmo(parseInt(btn.dataset.i, 10) || 0); return; }

      if (act === 'emosave') { saveEmoticon(parseInt(btn.dataset.i, 10) || 0, btn); return; }

      if (act === 'emozip') { saveAllEmoticons(); return; }

      if (act === 'emoclose') { closeEmo(); return; }

      if (act === 'emoreload') {
        state.emoticons.loading = true;
        state.emoticons.error = false;
        emoLoading = null;
        repaintEmoticon(true);
        loadEmoticons();
        return;
      }

      if (act === 'story') {
        const on = !state.stories[id];
        if (on) state.stories[id] = true; else delete state.stories[id];
        saveLocal();
        refreshStories();
        paintCounts();
        if (db) {
          const r = db.ref(PATH + '/stories/' + id);
          (on ? r.set(true) : r.remove()).catch(() => {});
        }
        const s = STORIES.find((x) => x.id === id);
        if (on && s) toast('「' + s.title + '」 읽음 · ' + storyDone() + '/' + STORIES.length);
        return;
      }

      if (act === 'wish') {
        const on = !state.wishChecks[id];
        if (on) state.wishChecks[id] = true; else delete state.wishChecks[id];
        saveLocal();
        refreshWish();
        paintCounts();
        if (db) {
          const r = db.ref(PATH + '/wish/checks/' + id);
          (on ? r.set(true) : r.remove()).catch(() => {});
        }
        if (on) {
          const w = wishList().find((x) => x.id === id);
          if (w) toast('「' + w.text + '」 다녀왔어요');
        }
        return;
      }

      if (act === 'delwish') {
        const w = wishList().find((x) => x.id === id);
        if (!w) return;
        if (!window.confirm('「' + w.text + '」 지울까요?')) return;
        delete state.wishChecks[id];
        if (w.def) state.wishGone[id] = true;
        else delete state.wishCustom[id];
        saveLocal();
        renderWishInto();
        paintCounts();
        if (db) {
          const root = PATH + '/wish/';
          db.ref(root + 'checks/' + id).remove().catch(() => {});
          if (w.def) db.ref(root + 'gone/' + id).set(true).catch(() => {});
          else db.ref(root + 'custom/' + id).remove().catch(() => {});
        }
        return;
      }
    });

    document.addEventListener('submit', (e) => {
      const rform = e.target.closest('#rAddForm');
      if (rform) {
        e.preventDefault();
        const input = $('#rAddText');
        if (!input) return;
        const ok = addRouletteTask(input.value);
        input.value = '';
        if (ok) input.blur();
        else input.focus();
        return;
      }

      const form = e.target.closest('#wishForm');
      if (!form) return;
      e.preventDefault();
      const input = $('#wishText');
      const sel = $('#wishKind');
      const text = (input.value || '').trim();
      if (!text) { input.focus(); return; }
      const id = 'c' + Date.now().toString(36);
      const kind = sel ? sel.value : '기타';
      state.wishCustom[id] = { text: text, kind: kind, at: Date.now() };
      saveLocal();
      input.value = '';
      renderWishInto();
      paintCounts();
      if (db) db.ref(PATH + '/wish/custom/' + id).set({ text: text, kind: kind, at: Date.now() }).catch(() => {});
      toast('「' + text + '」 담아 뒀어요');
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

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') closeEmo();
    });
  }

  function renderWishInto() {
    if (state.tab !== 'wish') return;
    const board = $('#board');
    const scrollY = window.scrollY;
    board.innerHTML = renderWish();
    window.scrollTo({ top: scrollY, behavior: 'auto' });
  }

  /* ───────── 화면: 이모티콘 갤러리 ───────── */
  const EMO_MANIFEST = '../assets/tosili/manifest.json';
  const EMO_STORE = 'tosil.playroom.emoticon.v1';
  const EMO_CATS = [
    { id: 'all', name: '전체' },
    { id: 'crayon', name: '크레용' },
    { id: 'muse', name: 'Muse' },
    { id: 'kakao', name: '카톡 샘플' },
    { id: '3d', name: '3D' }
  ];

  /* manifest의 파일 목록 → 이모티콘만 (미리보기·탭 아이콘·3D 보관 시트·배너는 제외)
     3d-poses-100/ 은 올라오는 대로 자동으로 3D 그룹에 들어가고,
     poses-muse/ 는 Muse 그룹으로 따로 모은다. */
  function pickEmoticons(files) {
    const out = [];
    (files || []).forEach(function (f) {
      if (!f || !f.path) return;
      const p = String(f.path);
      const c = String(f.category || '');
      let cat = null;
      if (c === '3d' || c === '3d_poses_100' || c === '3d_poses' || p.indexOf('3d-poses-100/') === 0) {
        if (/preview/i.test(p)) return;
        cat = '3d';
      } else if (c === 'poses_100') {
        if (/preview/i.test(p)) return;
        cat = 'poses_100';
      } else if (c === 'muse' || c === 'poses_muse' || p.indexOf('poses-muse/') === 0) {
        if (/preview/i.test(p)) return;
        cat = 'muse';
      } else if (c === 'poses_kakao' || p.indexOf('poses-kakao/') === 0) {
        if (/preview|manifest/i.test(p)) return;
        cat = 'kakao';
      } else if (c === 'sticker') {
        if (!/^stickers\/\d+\.png$/i.test(p)) return;
        cat = 'sticker';
      } else if (c === 'base') {
        if (/4views|3d/i.test(p)) return;
        cat = 'base';
      } else {
        return;
      }
      out.push({
        path: p,
        url: '../assets/tosili/' + p,
        title: String(f.title || ''),
        cat: cat,
        bytes: Number(f.bytes || 0),
        file: p.split('/').pop()
      });
    });
    const rank = { poses_100: 0, muse: 1, kakao: 2, sticker: 3, base: 4, '3d': 5 };
    out.sort(function (a, b) {
      const ra = rank[a.cat] === undefined ? 9 : rank[a.cat];
      const rb = rank[b.cat] === undefined ? 9 : rank[b.cat];
      if (ra !== rb) return ra - rb;
      return a.path.localeCompare(b.path, 'en', { numeric: true });
    });
    return out;
  }

  function readEmoCache() {
    try {
      const raw = localStorage.getItem(EMO_STORE);
      if (!raw) return null;
      const v = JSON.parse(raw);
      if (!v || !Array.isArray(v.list) || !v.list.length) return null;
      return v.list;
    } catch (e) { return null; }
  }

  let emoLoading = null;
  function loadEmoticons() {
    if (emoLoading) return emoLoading;
    emoLoading = (async function () {
      try {
        const res = await fetch(EMO_MANIFEST, { cache: 'no-cache' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const json = await res.json();
        const list = pickEmoticons(json.files);
        if (!list.length) throw new Error('empty');
        state.emoticons.list = list;
        state.emoticons.error = false;
        try { localStorage.setItem(EMO_STORE, JSON.stringify({ at: Date.now(), list: list })); } catch (e) {}
      } catch (e) {
        if (!state.emoticons.list.length) state.emoticons.error = true;
      }
      state.emoticons.loading = false;
      repaintEmoticon(true);
      return state.emoticons.list;
    })();
    return emoLoading;
  }

  function emoCount(cat) {
    const l = state.emoticons.list;
    if (cat === 'all') return l.length;
    if (cat === '3d') return l.filter(function (it) { return it.cat === '3d'; }).length;
    if (cat === 'muse') return l.filter(function (it) { return it.cat === 'muse'; }).length;
    if (cat === 'kakao') return l.filter(function (it) { return it.cat === 'kakao'; }).length;
    return l.filter(function (it) { return it.cat !== '3d' && it.cat !== 'muse' && it.cat !== 'kakao'; }).length;
  }

  function emoMatch(it, f) {
    if (!f || f === 'all') return true;
    if (f === '3d') return it.cat === '3d';
    if (f === 'muse') return it.cat === 'muse';
    if (f === 'kakao') return it.cat === 'kakao';
    return it.cat !== '3d' && it.cat !== 'muse' && it.cat !== 'kakao';
  }

  function emoGridHtml() {
    const f = state.emoticons.filter;
    const shown = state.emoticons.list.filter(function (it) { return emoMatch(it, f); });
    if (!shown.length) {
      return '<p class="empty">' + (f === '3d'
        ? '3D 이모티콘은 아직 준비 중이에요.<br>올라오면 여기에 바로 나타나요.'
        : '보여 줄 이모티콘이 없어요.') + '</p>';
    }
    let h = '<div class="emogrid" id="emoGrid">';
    state.emoticons.list.forEach(function (it, i) {
      if (!emoMatch(it, f)) return;
      const label = it.title || it.file;
      h += '<figure class="emo">' +
        '<button class="emo__hit" type="button" data-act="emobig" data-i="' + i + '" aria-label="' + esc(label) + ' 크게 보기">' +
          '<img class="emo__img" src="' + esc(it.url) + '" alt="' + esc(label) + '" width="256" height="256" loading="lazy" decoding="async">' +
        '</button>' +
        '<button class="emo__save" type="button" data-act="emosave" data-i="' + i + '" aria-label="' + esc(label) + ' 저장">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v10M8 10.5l4 4 4-4"/><path d="M5 18.5h14"/></svg>' +
        '</button>' +
      '</figure>';
    });
    h += '</div>';
    return h;
  }

  function renderEmoticon() {
    const E = state.emoticons;
    if (E.filter === '3d' && !emoCount('3d')) E.filter = 'all';
    let h = '<div class="intro">토실이 이모티콘 <b>' + (E.list.length || '130+') + '개</b>를 한곳에 모았어요. ' +
      '그림을 누르면 크게 볼 수 있고, 칸 오른쪽 아래 <b>↓</b>로 바로 저장됩니다. ' +
      '위의 <b>전체 저장</b>을 누르면 ZIP 파일 하나로 받아요.</div>';

    if (E.loading) return h + '<p class="empty">이모티콘 목록을 불러오는 중…</p>';

    if (E.error || !E.list.length) {
      return h + '<p class="empty">이모티콘 목록을 불러오지 못했어요.<br>인터넷 연결을 확인하고 다시 시도해 주세요.</p>' +
        '<button class="emozip" type="button" data-act="emoreload">다시 불러오기</button>';
    }

    const mb = Math.round(E.list.reduce(function (s, it) { return s + (it.bytes || 0); }, 0) / 1048576);
    h += '<div class="emotools">' +
      '<button class="emozip" type="button" data-act="emozip" id="emoZipBtn">' +
        '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v11M7 9.5l5 5 5-5"/><path d="M4.5 17.5v2.2h15v-2.2"/></svg>' +
        '전체 저장 <span class="emozip__n">' + E.list.length + '</span></button>' +
      '<span class="emozip__size">ZIP 하나로<br>약 ' + (mb || 24) + 'MB</span>' +
    '</div>';

    h += '<div class="emoprog" id="emoProg" hidden><span class="emoprog__bar"><i class="emoprog__fill" id="emoProgFill"></i></span>' +
      '<span class="emoprog__txt" id="emoProgTxt"></span></div>';

    h += '<div class="groupnav emochips" role="group" aria-label="이모티콘 종류">' + EMO_CATS.map(function (c) {
      const n = emoCount(c.id);
      const off = (c.id === '3d' && !n);
      return '<button class="echip' + (E.filter === c.id ? ' is-on' : '') + '" type="button" data-efilter="' + c.id + '"' +
        (off ? ' disabled aria-disabled="true"' : '') + '>' + esc(c.name) + ' ' + n + '</button>';
    }).join('') + '</div>';

    h += emoGridHtml();
    h += '<p class="foot__note">토실이는 강도완 님 가족의 개인 캐릭터예요. 가족 사이트·스티커·게임에 자유롭게 써 주세요.</p>';
    return h;
  }

  function repaintEmoticon(keepScroll) {
    if (state.tab !== 'emoticon') return;
    const board = $('#board');
    if (!board) return;
    const y = window.scrollY;
    board.innerHTML = renderEmoticon();
    if (keepScroll) window.scrollTo({ top: y, behavior: 'auto' });
  }

  /* 크게 보기 + 저장 모달 */
  function openEmo(i) {
    const it = state.emoticons.list[i];
    if (!it) return;
    closeEmo();
    const label = it.title || it.file;
    const el = document.createElement('div');
    el.className = 'emodal';
    el.id = 'emoModal';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', label + ' 크게 보기');
    el.innerHTML = '<div class="emodal__panel">' +
      '<div class="emodal__imgwrap"><img class="emodal__img" src="' + esc(it.url) + '" alt="' + esc(label) + '" width="512" height="512" decoding="async"></div>' +
      '<span class="emodal__title">' + esc(label) + '</span>' +
      '<span class="emodal__meta">' + esc(it.path) + '</span>' +
      '<div class="emodal__acts">' +
        '<button class="emodal__btn emodal__btn--save" type="button" data-act="emosave" data-i="' + i + '">' +
          '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v10M8 10.5l4 4 4-4"/><path d="M5 18.5h14"/></svg>저장하기</button>' +
        '<button class="emodal__btn emodal__btn--close" type="button" data-act="emoclose">닫기</button>' +
      '</div>' +
      '<p class="emodal__hint">저장이 안 되면 그림을 길게 눌러 ‘이미지 저장’을 골라 주세요.</p>' +
    '</div>';
    el.addEventListener('click', function (e) { if (e.target === el) closeEmo(); });
    document.body.appendChild(el);
    document.body.style.overflow = 'hidden';
  }

  function closeEmo() {
    const el = $('#emoModal');
    if (el && el.parentNode) el.parentNode.removeChild(el);
    document.body.style.overflow = '';
  }

  function triggerDownload(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(url);
    }, 20000);
  }

  async function saveEmoticon(i, btn) {
    const it = state.emoticons.list[i];
    if (!it) return;
    if (btn) { btn.classList.remove('is-done'); btn.disabled = true; }
    try {
      const res = await fetch(it.url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const blob = await res.blob();
      triggerDownload(blob, '토실이-' + (it.file || 'emoticon.png'));
      if (btn) {
        btn.classList.add('is-done');
        setTimeout(function () { btn.classList.remove('is-done'); }, 1400);
      }
      toast('저장했어요 · 다운로드 폴더를 확인해 주세요');
    } catch (e) {
      try { window.open(it.url, '_blank', 'noopener'); } catch (err) {}
      toast('그림을 새 창에서 열었어요 · 길게 눌러 저장해 주세요');
    }
    if (btn) btn.disabled = false;
  }

  /* ZIP 만들기 — 압축 없이 담기(store). PNG는 어차피 잘 안 줄어서 이게 가장 빠릅니다. */
  let crcTable = null;
  function crc32(u8) {
    if (!crcTable) {
      crcTable = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        crcTable[n] = c >>> 0;
      }
    }
    let c = 0xFFFFFFFF;
    for (let i = 0; i < u8.length; i++) c = crcTable[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function makeZipBlob(entries) {
    const enc = new TextEncoder();
    const parts = [];
    const central = [];
    let offset = 0;
    const d = new Date();
    const time = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF;
    const date = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;

    entries.forEach(function (e) {
      const name = enc.encode(e.name);
      const data = e.data;
      const crc = crc32(data);
      const size = data.length;

      const lh = new Uint8Array(30 + name.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, time, true);
      lv.setUint16(12, date, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, name.length, true);
      lv.setUint16(28, 0, true);
      lh.set(name, 30);
      parts.push(lh, data);

      const cd = new Uint8Array(46 + name.length);
      const cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, time, true);
      cv.setUint16(14, date, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, name.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cd.set(name, 46);
      central.push(cd);

      offset += lh.length + size;
    });

    let cdSize = 0;
    central.forEach(function (c) { cdSize += c.length; });

    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob(parts.concat(central, [eocd]), { type: 'application/zip' });
  }

  let zipBusy = false;
  async function saveAllEmoticons() {
    if (zipBusy) return;
    const list = state.emoticons.list;
    if (!list.length) return;
    zipBusy = true;
    const btn = $('#emoZipBtn');
    const prog = $('#emoProg'), fill = $('#emoProgFill'), txt = $('#emoProgTxt');
    if (btn) btn.disabled = true;
    if (prog) prog.hidden = false;
    const setProg = function (done, total, note) {
      const pct = total ? Math.round((done / total) * 100) : 0;
      if (fill) fill.style.width = pct + '%';
      if (txt) txt.textContent = note || ('이미지 받는 중 ' + done + ' / ' + total + ' · ' + pct + '%');
    };
    setProg(0, list.length);

    const queue = list.map(function (it, i) { return { it: it, i: i }; });
    const got = [];
    let done = 0, failed = 0;
    const CONC = 4;

    /* 한 장이 느리거나 끊겨도 전체를 멈추지 않게 — 한 번에 25초, 세 번까지 다시 */
    async function fetchBytes(url) {
      let lastErr = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const ctl = (typeof AbortController === 'function') ? new AbortController() : null;
        const timer = ctl ? setTimeout(function () { ctl.abort(); }, 25000) : null;
        try {
          const res = await fetch(url, ctl ? { signal: ctl.signal } : undefined);
          if (!res.ok) throw new Error('HTTP ' + res.status);
          const buf = new Uint8Array(await res.arrayBuffer());
          if (!buf.length) throw new Error('empty');
          return buf;
        } catch (e) {
          lastErr = e;
        } finally {
          if (timer) clearTimeout(timer);
        }
      }
      throw lastErr || new Error('fail');
    }

    async function worker() {
      while (queue.length) {
        const job = queue.shift();
        try {
          const buf = await fetchBytes(job.it.url);
          got.push({ i: job.i, name: 'tosili-emoticons/' + job.it.path, data: buf });
        } catch (e) {
          failed += 1;
        }
        done += 1;
        setProg(done, list.length);
      }
    }

    try {
      const workers = [];
      for (let k = 0; k < CONC; k++) workers.push(worker());
      await Promise.all(workers);
      if (!got.length) throw new Error('nothing');

      got.sort(function (a, b) { return a.i - b.i; });
      if (txt) txt.textContent = 'ZIP 만드는 중… (' + got.length + '개)';
      if (fill) fill.style.width = '100%';
      const blob = makeZipBlob(got);
      triggerDownload(blob, '토실이-이모티콘-' + got.length + '개.zip');
      if (txt) txt.textContent = 'ZIP 저장 완료 · ' + got.length + '개' + (failed ? ' · ' + failed + '개 실패' : '');
      toast('이모티콘 ' + got.length + '개를 ZIP 하나로 저장했어요');
      setTimeout(function () { const p = $('#emoProg'); if (p) p.hidden = true; }, 4200);
    } catch (e) {
      if (txt) txt.textContent = '전체 저장에 실패했어요 · 잠시 뒤 다시 시도해 주세요';
      toast('전체 저장에 실패했어요 · 잠시 뒤 다시 시도해 주세요');
    }

    zipBusy = false;
    const b2 = $('#emoZipBtn');
    if (b2) b2.disabled = false;
  }

  /* ───────── 시작 ───────── */
  function start() {
    loadLocal();
    const hash = (location.hash || '').replace('#', '').toLowerCase();
    state.tab = TAB_ALIAS[hash] || 'games';
    const cachedEmo = readEmoCache();
    if (cachedEmo) { state.emoticons.list = cachedEmo; state.emoticons.loading = false; }
    render();
    wire();
    initSync();
    if (window.TosiliGameOrder) {
      window.TosiliGameOrder.init(DATA.games, {
        el: $('#board'),
        onOrderChange: function () { if (state.tab === 'games') window.TosiliGameOrder.apply(); }
      });
    }
    paintCounts();
    if (state.tab === 'emoticon' || cachedEmo) loadEmoticons();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
