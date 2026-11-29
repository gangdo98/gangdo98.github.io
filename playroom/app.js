/* 토실이 태교·놀이방
   동화 읽음 체크 · 위시리스트 : Firebase `tosil_story/playroom` (두 폰 실시간)
   연결이 안 되면 이 폰(localStorage)에만 저장하고 나중에 다시 맞춰요.          */
(function () {
  'use strict';

  const FB_CONFIG = {
    apiKey: 'AIzaSyCgZ6AYYIxzbEe135USUhTX_pB684zita8',
    authDomain: 'tosil-story.firebaseapp.com',
    databaseURL: 'https://tosil-story-default-rtdb.firebaseio.com',
    projectId: 'tosil-story',
    storageBucket: 'tosil-story.firebasestorage.app',
    messagingSenderId: '407302916302',
    appId: '1:407302916302:web:f62c3acaea531fae18689f'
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
    tab: 'stories',
    filter: 'all',
    stories: {},     // { storyId: true }
    wishChecks: {},  // { wishId: true }
    wishCustom: {},  // { id: {text, kind, at} }
    wishGone: {},    // { defaultId: true }
    sync: { state: 'wait', text: '연결 중' }
  };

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
      }
    } catch (e) {}
  }
  function saveLocal() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        stories: state.stories,
        wishChecks: state.wishChecks,
        wishCustom: state.wishCustom,
        wishGone: state.wishGone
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
  let firstStories = true, firstChecks = true, firstCustom = true, firstGone = true;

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
  const ROULETTE = [
    { emoji: '🍽️', text: '오늘 설거지' },
    { emoji: '🍜', text: '야식 사기' },
    { emoji: '💆', text: '안마 10분' },
    { emoji: '🦶', text: '발 마사지 15분' },
    { emoji: '☕', text: '커피 사기' },
    { emoji: '🥤', text: '음료 심부름' }
  ];

  function renderGames() {
    let h = '<div class="intro">같이 놀 거리를 모아 두는 곳이에요. 배너를 누르면 바로 시작되고, 새 게임은 아래 빈 자리에 하나씩 늘어납니다.</div>';

    DATA.games.forEach((g) => {
      h += '<a class="gamecard" href="' + esc(g.url) + '">' +
        '<span class="gamecard__emoji" aria-hidden="true">' + esc(g.emoji) + '</span>' +
        '<span class="gamecard__tag">' + esc(g.tag) + '</span>' +
        '<span class="gamecard__name">' + esc(g.name) + '</span>' +
        '<span class="gamecard__desc">' + esc(g.desc) + '</span>' +
        '<span class="gamecard__cta">' + esc(g.cta) +
          '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>' +
        '</span></a>';
    });

    h += '<div class="slots" aria-hidden="true">' +
      '<div class="slot"><span class="slot__plus">＋</span><span class="slot__label">다음 게임 자리</span><span class="slot__sub">곧 추가</span></div>' +
      '<div class="slot"><span class="slot__plus">＋</span><span class="slot__label">다음 게임 자리</span><span class="slot__sub">곧 추가</span></div>' +
      '</div>';

    h += '<section class="roulette" id="roulette">' +
      '<div class="roulette__head"><h3 class="roulette__title">오늘은 누가 할까?</h3><span class="roulette__note">설거지·야식·안마 내기</span></div>' +
      '<div class="roulette__face"><span class="roulette__emoji" id="rEmoji" aria-hidden="true">🎡</span>' +
        '<span class="roulette__result" id="rText">돌려 볼까요?</span>' +
        '<span class="roulette__hint" id="rHint">버튼을 누르면 정해져요</span></div>' +
      '<div class="roulette__list">' + ROULETTE.map((r) => '<span class="rtag">' + r.emoji + ' ' + esc(r.text) + '</span>').join('') + '</div>' +
      '<button class="spinbtn" id="spinBtn" type="button">🎡 룰렛 돌리기</button>' +
      '</section>';
    return h;
  }

  function spin() {
    const btn = $('#spinBtn');
    const box = $('#roulette');
    const emojiEl = $('#rEmoji');
    const textEl = $('#rText');
    const hintEl = $('#rHint');
    if (!btn || btn.disabled) return;
    btn.disabled = true;
    box.classList.remove('is-spin');
    hintEl.textContent = '띠로리…';

    let i = 0;
    const total = 22;
    const tick = () => {
      const pick = ROULETTE[i % ROULETTE.length];
      emojiEl.textContent = pick.emoji;
      textEl.textContent = pick.text;
      i += 1;
      if (i < total) {
        setTimeout(tick, 55 + i * 7);
      } else {
        const final = ROULETTE[Math.floor(Math.random() * ROULETTE.length)];
        emojiEl.textContent = final.emoji;
        textEl.textContent = final.text;
        hintEl.textContent = '오늘은 이걸로!';
        void box.offsetWidth;
        box.classList.add('is-spin');
        btn.disabled = false;
        if (navigator.vibrate) { try { navigator.vibrate(24); } catch (e) {} }
      }
    };
    tick();
  }

  /* ───────── 화면: 태교 음악 ───────── */
  function renderMusic() {
    let h = '<div class="intro">테마를 누르면 유튜브에서 그 분위기의 재생 목록이 열려요. 영상 하나가 사라져도 검색으로 계속 이어집니다.</div>';
    DATA.playlists.forEach((p) => {
      const url = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(p.q);
      h += '<a class="plist" href="' + esc(url) + '" target="_blank" rel="noopener">' +
        '<span class="plist__icon" aria-hidden="true">' + esc(p.emoji) + '</span>' +
        '<span class="plist__body"><span class="plist__name">' + esc(p.name) + '</span>' +
        '<span class="plist__desc">' + esc(p.desc) + '</span></span>' +
        '<span class="plist__go" aria-hidden="true"><svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg></span>' +
        '</a>';
    });
    h += '<div class="intro">배 속 아기에게는 소리가 조금 작게, 오래 듣는 게 좋아요. 잠들기 전엔 <b>자장가·빗소리</b>부터 천천히.</div>';
    return h;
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
    if (state.tab === 'stories') board.innerHTML = renderStories();
    else if (state.tab === 'games') board.innerHTML = renderGames();
    else if (state.tab === 'music') board.innerHTML = renderMusic();
    else board.innerHTML = renderWish();

    $$('.tab').forEach((t) => t.setAttribute('aria-selected', t.dataset.tab === state.tab ? 'true' : 'false'));
    paintCounts();
  }

  function setTab(tab, push) {
    if (['stories', 'games', 'music', 'wish'].indexOf(tab) === -1) tab = 'stories';
    state.tab = tab;
    state.filter = 'all';
    render();
    if (push) {
      try { history.replaceState(null, '', '#' + tab); } catch (e) {}
    }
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
      const chip = e.target.closest('.gchip');
      if (chip) {
        state.filter = chip.dataset.filter;
        render();
        return;
      }

      const spinBtn = e.target.closest('#spinBtn');
      if (spinBtn) { spin(); return; }

      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      const id = btn.dataset.id;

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
  }

  function renderWishInto() {
    if (state.tab !== 'wish') return;
    const board = $('#board');
    const scrollY = window.scrollY;
    board.innerHTML = renderWish();
    window.scrollTo({ top: scrollY, behavior: 'auto' });
  }

  /* ───────── 시작 ───────── */
  function start() {
    loadLocal();
    const hash = (location.hash || '').replace('#', '');
    state.tab = ['stories', 'games', 'music', 'wish'].indexOf(hash) !== -1 ? hash : 'stories';
    render();
    wire();
    initSync();
    paintCounts();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
