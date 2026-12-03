(function () {
  'use strict';

  /* ── 기본 정보 ─────────────────────────────── */
  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  var QUARTERS = [
    { id: '26-4Q', name: '2026년 4분기', months: [[2026, 10], [2026, 11], [2026, 12]] },
    { id: '27-1Q', name: '2027년 1분기', months: [[2027, 1], [2027, 2], [2027, 3]] },
    { id: '27-2Q', name: '2027년 2분기', months: [[2027, 4], [2027, 5], [2027, 6]] },
    { id: '27-3Q', name: '2027년 3분기', months: [[2027, 7], [2027, 8], [2027, 9]] },
    { id: '27-4Q', name: '2027년 4분기', months: [[2027, 10], [2027, 11], [2027, 12]] }
  ];
  var MONTHS = [];
  QUARTERS.forEach(function (q) {
    q.months.forEach(function (m) { MONTHS.push({ y: m[0], m: m[1], q: q.id }); });
  });

  /* 연·월 탭 (2026.10 ~ 2027.12 범위) */
  var YEARS = [2026, 2027];
  var MONTH_LIST = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  var RANGE = { y1: 2026, m1: 10, y2: 2027, m2: 12 };
  function inRange(y, m) {
    if (y < RANGE.y1 || y > RANGE.y2) return false;
    if (y === RANGE.y1 && m < RANGE.m1) return false;
    if (y === RANGE.y2 && m > RANGE.m2) return false;
    return true;
  }
  function firstMonthOf(y) { return y === RANGE.y1 ? RANGE.m1 : 1; }
  function clampYearMonth(y, m) {
    if (y < RANGE.y1) { y = RANGE.y1; m = RANGE.m1; }
    if (y > RANGE.y2) { y = RANGE.y2; m = RANGE.m2; }
    if (inRange(y, m)) return { y: y, m: m };
    return y === RANGE.y1 ? { y: y, m: RANGE.m1 } : { y: y, m: RANGE.m2 };
  }
  var NOW = new Date();
  var CUR = clampYearMonth(NOW.getFullYear(), NOW.getMonth() + 1);

  var state = { view: 'calendar', year: CUR.y, month: CUR.m, theme: 'all', status: 'all', date: null };
  var DATA = null, THEMES = [], ITEMS = [], BASE_ITEMS = [], USER_ITEMS = [];
  var TODAY = isoOf(new Date());

  /* ── 가족 Firebase (tosil-family) ─────────────
     다른 가족 사이트(놀이방 게임들)와 같은 DB를 씁니다. 보안 규칙이 로그인을
     요구하고 `tosil_story/playroom/...` 아래만 열어 주기 때문에, 타임라인에 직접
     남긴 기록도 그 아래(`tosil_story/playroom/timeline/events`)에 익명 인증으로
     저장합니다. 저장이 안 되면 화면은 기존 고정 기록만으로 그대로 돌아갑니다. */
  var FB_CONFIG = {
    apiKey: 'AIzaSyCvKMCwlJ-C0hgNQU_9mdWckhWciYa49js',
    authDomain: 'tosil-family.firebaseapp.com',
    databaseURL: 'https://tosil-family-default-rtdb.asia-southeast1.firebasedatabase.app',
    projectId: 'tosil-family',
    storageBucket: 'tosil-family.firebasestorage.app',
    messagingSenderId: '1017568368990',
    appId: '1:1017568368990:web:f6a30f86556847b01957cf'
  };
  var FB_PATH = 'tosil_story/playroom/timeline/events';
  var LS_THEME = 'tosil.timeline.lastTheme.v1';
  var fb = { booted: false, db: null, ref: null, auth: null, uid: null, ready: null, offset: 0, sync: 'init' };

  /* ── 작은 도구들 ───────────────────────────── */
  function $(sel) { return document.querySelector(sel); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function isoOf(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseISO(s) { var a = s.split('-').map(Number); return new Date(a[0], a[1] - 1, a[2]); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function themeOf(id) {
    for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === id) return THEMES[i];
    return { id: id, label: id, emoji: '', color: '#8A8377', deep: '#6B6456', soft: '#F3EEE4' };
  }
  function fmtShort(iso) { var d = parseISO(iso); return (d.getMonth() + 1) + '.' + pad(d.getDate()); }
  function fmtFull(iso) { var d = parseISO(iso); return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()); }
  function monthKey(y, m) { return y + '-' + pad(m); }
  function weekOf(iso) { return WEEK[parseISO(iso).getDay()]; }
  function daysBetween(fromISO, toISO) {
    var a = parseISO(fromISO), b = parseISO(toISO);
    return Math.round((b - a) / 86400000);
  }
  function truncate(s, n) { return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function nowMs() { return Date.now() + (fb.offset || 0); }
  function isValidISO(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }

  function quarterOf(iso) {
    var y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7));
    for (var i = 0; i < QUARTERS.length; i++) {
      var ms = QUARTERS[i].months;
      for (var j = 0; j < ms.length; j++) if (ms[j][0] === y && ms[j][1] === m) return QUARTERS[i].id;
    }
    return null;
  }
  function quarterById(id) {
    for (var i = 0; i < QUARTERS.length; i++) if (QUARTERS[i].id === id) return QUARTERS[i];
    return QUARTERS[0];
  }

  /* ── 필터 · 조회 ───────────────────────────── */
  function passes(item) {
    if (state.theme !== 'all' && item.theme !== state.theme) return false;
    if (state.status === 'done' && item.status !== 'done') return false;
    if (state.status === 'planned' && item.status !== 'planned') return false;
    return true;
  }
  function covers(item, iso) {
    var end = item.endDate || item.date;
    return iso >= item.date && iso <= end;
  }
  function itemsOn(iso) {
    return ITEMS.filter(function (it) { return passes(it) && covers(it, iso); });
  }
  /* 날짜 시트는 필터와 상관없이 그 날의 기록을 모두 보여 줍니다 */
  function itemsOnAll(iso) {
    return ITEMS.filter(function (it) { return covers(it, iso); });
  }
  function itemsInMonth(y, m) {
    var key = monthKey(y, m);
    return ITEMS.filter(function (it) { return passes(it) && it.date.slice(0, 7) === key; });
  }
  function itemsInQuarter(q) {
    var keys = q.months.map(function (mm) { return monthKey(mm[0], mm[1]); });
    return ITEMS.filter(function (it) { return passes(it) && keys.indexOf(it.date.slice(0, 7)) !== -1; });
  }
  function byId(id) {
    for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].id === id) return ITEMS[i];
    return null;
  }
  function cmpItems(a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (!!a.important !== !!b.important) return a.important ? -1 : 1;
    var aa = a.at || 0, bb = b.at || 0;
    if (aa !== bb) return aa - bb;
    return 0;
  }

  /* ── 카드 ─────────────────────────────────── */
  function dateLabel(item) {
    if (item.precision === 'month') {
      var d = parseISO(item.date);
      return d.getFullYear() + '.' + pad(d.getMonth() + 1) + ' · 날짜 미정';
    }
    if (item.endDate) return fmtShort(item.date) + ' – ' + fmtShort(item.endDate);
    return fmtShort(item.date);
  }

  function ddayLabel(item) {
    if (item.status !== 'planned') return '';
    if (item.precision === 'month') return (Number(item.date.slice(5, 7))) + '월 중';
    var n = daysBetween(TODAY, item.date);
    if (n < 0 || n > 400) return '';
    if (n === 0) return '오늘';
    if (n === 1) return '내일';
    return 'D-' + n;
  }

  function followHTML(item) {
    if (!item.follow || !item.follow.length) return '';
    var rows = item.follow.map(function (f) {
      var when = '일정 미정';
      if (f.date) {
        var fd = parseISO(f.date);
        when = f.precision === 'month' ? fd.getFullYear() + '.' + pad(fd.getMonth() + 1) : fmtShort(f.date);
      } else if (f.when) {
        when = f.when;
      }
      return '<li class="follow__item">' +
        '<span class="follow__arrow" aria-hidden="true">↳</span>' +
        '<span class="follow__when">' + esc(when) + '</span>' +
        '<span class="follow__text">' + esc(f.text) + '</span>' +
        '</li>';
    }).join('');
    return '<div class="follow"><p class="follow__label">후속 예정</p><ul>' + rows + '</ul></div>';
  }

  function actsHTML(item) {
    if (!item._user) return '';
    return '<div class="card__acts">' +
      '<button class="act" type="button" data-edit="' + esc(item.id) + '" aria-label="' + esc(item.title) + ' 수정">수정</button>' +
      '<button class="act act--del" type="button" data-del="' + esc(item.id) + '" aria-label="' + esc(item.title) + ' 삭제">삭제</button>' +
      '</div>';
  }

  function cardHTML(item, opts) {
    opts = opts || {};
    var t = themeOf(item.theme);
    var done = item.status === 'done';
    var dd = ddayLabel(item);
    var detail = item.detail
      ? '<details class="more"><summary>자세히 보기</summary><p>' + esc(item.detail) + '</p></details>'
      : '';
    return '<article class="card' + (item._user ? ' card--user' : '') + '" data-theme="' + item.theme + '" style="--tc:' + t.deep + ';--ts:' + t.soft + '">' +
      '<div class="card__top">' +
        '<span class="badge ' + (done ? 'badge--done' : 'badge--plan') + '">' + (done ? '기록 완료' : '예정') + '</span>' +
        (item.important ? '<span class="badge badge--imp">★ 중요</span>' : '') +
        '<span class="tag"><span aria-hidden="true">' + t.emoji + '</span>' + esc(t.label) + '</span>' +
        (dd ? '<span class="dday">' + dd + '</span>' : '') +
        (opts.hideDate ? '' : '<span class="card__date">' + esc(dateLabel(item)) + '</span>') +
      '</div>' +
      '<h3 class="card__title">' + esc(item.title) + '</h3>' +
      (item.memo ? '<p class="card__memo">' + esc(item.memo) + '</p>' : '') +
      detail + followHTML(item) + actsHTML(item) +
      '</article>';
  }

  /* ── 필터 칩 ──────────────────────────────── */
  function renderChips() {
    var themeHTML = '<button class="chip chip--all' + (state.theme === 'all' ? ' is-active' : '') +
      '" type="button" data-filter-theme="all" aria-pressed="' + (state.theme === 'all') + '">전체</button>';
    themeHTML += THEMES.map(function (t) {
      var on = state.theme === t.id;
      return '<button class="chip chip--theme' + (on ? ' is-active' : '') + '" type="button" data-filter-theme="' + t.id +
        '" aria-pressed="' + on + '" style="--tc:' + t.deep + '">' +
        '<span aria-hidden="true">' + t.emoji + '</span>' + esc(t.label) + '</button>';
    }).join('');
    $('#themeChips').innerHTML = themeHTML;

    var statuses = [['all', '전체'], ['done', '기록'], ['planned', '예정']];
    $('#statusChips').innerHTML = statuses.map(function (s) {
      var on = state.status === s[0];
      return '<button class="chip chip--status' + (on ? ' is-active' : '') + '" type="button" data-filter-status="' + s[0] +
        '" aria-pressed="' + on + '">' + s[1] + '</button>';
    }).join('');
  }

  /* ── 통계 ─────────────────────────────────── */
  function renderStats() {
    var done = ITEMS.filter(function (i) { return i.status === 'done'; }).length;
    var planned = ITEMS.filter(function (i) { return i.status === 'planned'; }).length;
    $('#statDone').textContent = done;
    $('#statPlanned').textContent = planned;

    var upcoming = ITEMS.filter(function (i) { return i.status === 'planned' && i.date >= TODAY; })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    var next = upcoming[0];
    if (!next) {
      $('#statNext').textContent = '—';
      $('#statNextMeta').textContent = '예정된 일정 없음';
    } else {
      var n = daysBetween(TODAY, next.date);
      $('#statNext').textContent = next.precision === 'month' ? (Number(next.date.slice(5, 7)) + '월') : fmtShort(next.date);
      $('#statNextMeta').textContent = truncate(next.title, 13) + ' · ' + (n === 0 ? '오늘' : n + '일 뒤');
    }
    $('#footUpdated').textContent = '마지막 정리 ' + fmtFull(DATA.updated) + ' · 기록은 계속 쌓이는 중';
  }

  /* ── 분기 탭 ──────────────────────────────── */
  function renderTabs() {
    var yt = $('#yearTabs');
    if (yt) {
      yt.innerHTML = YEARS.map(function (y) {
        var on = state.year === y;
        var n = ITEMS.filter(function (it) { return passes(it) && it.date.slice(0, 4) === String(y); }).length;
        return '<button class="ytab' + (on ? ' is-active' : '') + '" type="button" role="tab" aria-selected="' + on +
          '" data-year="' + y + '" aria-label="' + y + '년, ' + n + '건">' +
          '<span class="ytab__label">' + String(y).slice(2) + '년</span>' +
          '<span class="ytab__n">' + n + '</span></button>';
      }).join('');
    }
    var mt = $('#monthTabs');
    if (mt) {
      mt.innerHTML = MONTH_LIST.map(function (m) {
        var on = state.year === state.year && state.month === m;
        var live = inRange(state.year, m);
        var n = live ? itemsInMonth(state.year, m).length : 0;
        return '<button class="mtab' + (on ? ' is-active' : '') + '" type="button" role="tab" aria-selected="' + on +
          '" data-month="' + m + '"' + (live ? '' : ' disabled aria-disabled="true"') +
          ' aria-label="' + state.year + '년 ' + m + '월' + (live ? (n ? ', ' + n + '건' : ', 일정 없음') : ', 기록 범위 밖') + '">' +
          '<span class="mtab__label">' + m + '월</span>' +
          (live && n ? '<i class="mtab__dot" aria-hidden="true"></i>' : '') + '</button>';
      }).join('');
    }
  }

  function setYear(y) {
    if (state.year === y) return;
    var mm = clampYearMonth(y, state.month);
    state.year = mm.y; state.month = mm.m; state.date = null;
    render();
  }

  function setMonth(m) {
    if (!inRange(state.year, m)) return;
    if (state.month === m) return;
    state.month = m; state.date = null;
    render();
  }

  /* ── 달력 ─────────────────────────────────── */
  function calendarHTML(y, m) {
    var first = new Date(y, m - 1, 1);
    var startDow = first.getDay();
    var days = new Date(y, m, 0).getDate();
    var monthItems = itemsInMonth(y, m);
    var cells = '';

    for (var b = 0; b < startDow; b++) cells += '<span class="cal__blank" aria-hidden="true"></span>';

    for (var d = 1; d <= days; d++) {
      var iso = y + '-' + pad(m) + '-' + pad(d);
      var list = itemsOn(iso);
      var dow = (startDow + d - 1) % 7;
      var cls = 'cal__day';
      if (dow === 0) cls += ' is-sun';
      if (dow === 6) cls += ' is-sat';
      if (list.length) cls += ' has-items';
      if (iso === TODAY) cls += ' is-today';
      if (iso === state.date) cls += ' is-selected';

      var seen = {}, dots = '', hasImp = false;
      list.forEach(function (it) {
        if (it.important) hasImp = true;
        if (!seen[it.theme]) { seen[it.theme] = 1; dots += '<i style="--c:' + themeOf(it.theme).color + '"></i>'; }
      });

      var label = m + '월 ' + d + '일 ' + WEEK[dow] + '요일' + (list.length ? ', ' + list.length + '건' : '') +
        (hasImp ? ', 중요 기록 있음' : '') + ' — 눌러서 기록 보기·남기기';

      /* 날짜가 있는 칸은 모두 눌러서 그 날 기록을 보고 새로 남길 수 있습니다 */
      cells += '<button class="' + cls + '" type="button" data-date="' + iso + '" aria-label="' + label +
        '" aria-pressed="' + (iso === state.date) + '">' +
        '<span class="cal__num">' + d + '</span>' +
        (hasImp ? '<span class="cal__imp" aria-hidden="true">★</span>' : '') +
        (dots ? '<span class="cal__dots" aria-hidden="true">' + dots + '</span>' : '') +
        '</button>';
    }

    return '<section class="calcard">' +
      '<div class="calcard__head">' +
        '<h2 class="calcard__title">' + y + '. ' + pad(m) + '</h2>' +
        '<span class="calcard__count">' + monthItems.length + '건</span>' +
      '</div>' +
      '<div class="cal" role="grid" aria-label="' + y + '년 ' + m + '월 달력">' +
        ['일', '월', '화', '수', '목', '금', '토'].map(function (w, i) {
          return '<span class="cal__dow' + (i === 0 ? ' cal__dow--sun' : i === 6 ? ' cal__dow--sat' : '') +
            '" role="columnheader">' + w + '</span>';
        }).join('') +
        cells +
      '</div>' +
      '</section>';
  }

  /* ── 분기 목록 ────────────────────────────── */
  function groupedHTML(list, emptyText) {
    if (!list.length) return '<p class="empty">' + emptyText + '</p>';
    var groups = {};
    list.forEach(function (it) { (groups[it.date] = groups[it.date] || []).push(it); });
    return Object.keys(groups).sort().map(function (iso) {
      var d = parseISO(iso);
      var items = groups[iso];
      return '<div class="daygroup">' +
        '<div class="daygroup__head">' +
          '<span class="daygroup__date">' + (d.getMonth() + 1) + '.' + pad(d.getDate()) + ' (' + WEEK[d.getDay()] + ')</span>' +
          '<i class="daygroup__line" aria-hidden="true"></i>' +
          '<span class="daygroup__n">' + items.length + '건</span>' +
        '</div>' +
        items.map(function (it) { return cardHTML(it, { hideDate: true }); }).join('') +
        '</div>';
    }).join('');
  }

  function renderCalendarView() {
    $('#calendars').innerHTML = calendarHTML(state.year, state.month);

    var list = itemsInMonth(state.year, state.month);
    $('#quarterListTitle').textContent = state.year + '. ' + pad(state.month) + ' 기록';
    $('#quarterListCount').textContent = list.length + '건';
    var filtered = state.theme !== 'all' || state.status !== 'all';
    $('#quarterList').innerHTML = groupedHTML(list.sort(cmpItems), filtered
      ? '이 달에는 선택한 필터에 맞는 기록이 없어요.'
      : '이 달에는 아직 기록이 없어요. 날짜를 눌러 남겨 보세요.');
  }

  function renderMonthView() {
    var total = ITEMS.filter(passes).length;
    $('#monthListCount').textContent = total + '건';
    $('#monthList').innerHTML = MONTHS.map(function (mm) {
      var list = itemsInMonth(mm.y, mm.m);
      var head = '<div class="month__head">' +
        '<h3 class="month__title">' + mm.y + '. ' + pad(mm.m) + '</h3>' +
        '<span class="month__count">' + (list.length ? list.length + '건' : '기록 없음') + '</span>' +
        '</div>';
      if (!list.length) return '<section class="month month--empty">' + head + '</section>';
      list.sort(cmpItems);
      return '<section class="month">' + head +
        list.map(function (it) { return cardHTML(it, { hideDate: false }); }).join('') +
        '</section>';
    }).join('');
  }

  /* ── 렌더 ─────────────────────────────────── */
  function render() {
    var cal = state.view === 'calendar';
    $('#panel-quarter').hidden = !cal;
    $('#panel-month').hidden = cal;
    document.querySelectorAll('.viewswitch__btn').forEach(function (b) {
      var on = b.dataset.view === state.view;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on);
    });
    renderChips();
    if (cal) {
      renderTabs();
      renderCalendarView();
    } else {
      renderMonthView();
    }
  }

  function setView(view) {
    if (state.view === view) return;
    state.view = view;
    render();
    /* 스티키 바에 가리지 않게 히어로 아래(필터 바의 원래 자리)로 이동 */
    var jump = function () {
      var hero = document.querySelector('.hero');
      if (!hero) return;
      var html = document.documentElement, prev = html.style.scrollBehavior;
      html.style.scrollBehavior = 'auto';
      window.scrollTo(0, hero.offsetTop + hero.offsetHeight);
      html.style.scrollBehavior = prev;
    };
    requestAnimationFrame(jump);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(jump);
  }

  /* (예전 분기 선택 — 지금은 연·월 탭을 씁니다) */

  /* ────────────── 날짜 시트 (그 날 기록 + 등록/수정 폼) ────────────── */
  var F = { id: null, theme: 'family', status: 'planned' };

  function lastTheme() {
    try {
      var v = localStorage.getItem(LS_THEME);
      if (v) return v;
    } catch (e) {}
    return 'family';
  }
  function saveLastTheme(t) { try { localStorage.setItem(LS_THEME, t); } catch (e) {} }

  function setSync(status) {
    fb.sync = status;
    var el = $('#sheetSync');
    if (!el) return;
    el.innerHTML = status === 'ok'
      ? '가족 모두와 함께 보는 기록 · 저장하면 다른 폰에도 보여요'
      : status === 'fail'
        ? '지금은 가족 기록 서버에 연결하지 못했어요 · 저장이 안 될 수 있어요'
        : '가족 기록 서버에 연결하는 중…';
  }

  function sheetHeader(iso) {
    var d = parseISO(iso);
    $('#sheetDate').textContent = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + WEEK[d.getDay()] + '요일';
    var list = itemsOnAll(iso);
    var mine = list.filter(function (it) { return it._user; }).length;
    $('#sheetSub').textContent = list.length
      ? '이 날 기록 ' + list.length + '건' + (mine ? ' · 직접 남긴 ' + mine + '건은 고치거나 지울 수 있어요' : '')
      : '아직 남긴 기록이 없어요';
    return list;
  }

  function hideForm() {
    var f = $('#evForm');
    if (f) f.hidden = true;
    var b = $('#evAddBtn');
    if (b) b.hidden = false;
  }
  function showForm() {
    var f = $('#evForm');
    if (f) f.hidden = false;
    var b = $('#evAddBtn');
    if (b) b.hidden = true;
  }

  function renderSheetList() {
    if (!state.date) return;
    var list = sheetHeader(state.date);
    $('#sheetList').innerHTML = list.length
      ? list.map(function (it) { return cardHTML(it, { hideDate: true }); }).join('')
      : '<p class="sheet__empty"><b>일정 없음</b>아래 <b>등록하기</b>를 누르면 이 날 기록을 남길 수 있어요.</p>';
  }

  /* 필터·원격 갱신 뒤 시트 내용만 다시 그립니다 (입력 중인 폼은 건드리지 않음) */
  function refreshSheet() {
    var s = $('#sheet');
    if (!s || s.hidden || !state.date) return;
    renderSheetList();
  }

  function openSheet(iso, opts) {
    opts = opts || {};
    if (!isValidISO(iso)) return;
    var d = parseISO(iso);
    if (inRange(d.getFullYear(), d.getMonth() + 1)) { state.year = d.getFullYear(); state.month = d.getMonth() + 1; }
    state.date = iso;
    render();
    sheetHeader(iso);
    renderSheetList();
    if (opts.editId) {
      var it = byId(opts.editId);
      if (it) fillForm(it); else resetForm(iso);
      showForm();
    } else {
      resetForm(iso);
      if (opts.add) showForm(); else hideForm();
    }
    $('#sheet').hidden = false;
    document.documentElement.style.overflow = 'hidden';
    var body = $('#sheetBody');
    if (body) body.scrollTop = 0;
    var panel = $('.sheet__panel');
    if (panel) { try { panel.focus({ preventScroll: true }); } catch (e) {} }
    setSync(fb.sync);
    if (opts.editId) scrollFormIntoView();
  }

  function closeSheet() {
    var s = $('#sheet');
    if (!s || s.hidden) return;
    s.hidden = true;
    document.documentElement.style.overflow = '';
    state.date = null;
    resetForm(null);
    hideForm();
    render();
  }

  function scrollFormIntoView() {
    var form = $('#evForm');
    if (!form) return;
    requestAnimationFrame(function () {
      try { form.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {}
    });
  }

  /* ── 폼 ─────────────────────────────── */
  function renderFormChips() {
    var box = $('#evThemes');
    if (!box) return;
    box.innerHTML = THEMES.map(function (t) {
      return '<button class="evchip' + (F.theme === t.id ? ' is-on' : '') + '" type="button" data-ev-theme="' + t.id +
        '" aria-pressed="' + (F.theme === t.id) + '" style="--tc:' + t.deep + ';--ts:' + t.soft + '">' +
        '<span aria-hidden="true">' + t.emoji + '</span>' + esc(t.label) + '</button>';
    }).join('');
  }

  function setTheme(t) {
    F.theme = t;
    if (!THEMES.length) return;
    var box = $('#evThemes');
    if (!box) return;
    Array.prototype.forEach.call(box.querySelectorAll('[data-ev-theme]'), function (b) {
      var on = b.getAttribute('data-ev-theme') === t;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on);
    });
  }

  function setStatus(s) {
    F.status = s === 'done' ? 'done' : 'planned';
    var box = $('#evStatus');
    if (!box) return;
    Array.prototype.forEach.call(box.querySelectorAll('[data-ev-status]'), function (b) {
      var on = b.getAttribute('data-ev-status') === F.status;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on);
    });
  }

  function syncFormButtons() {
    var editing = !!F.id;
    $('#evFormTitle').textContent = editing ? '남긴 기록 고치기' : '이 날에 남기기';
    $('#evSave').textContent = editing ? '수정 저장' : '등록';
    $('#evDel').hidden = !editing;
    $('#evForm').classList.toggle('is-editing', editing);
    var cancel = $('[data-action="form-cancel"]');
    if (cancel) cancel.hidden = !editing;
  }

  function setMsg(text, kind) {
    var el = $('#evMsg');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('is-ok', kind === 'ok');
  }

  function resetForm(iso) {
    F.id = null;
    if (!$('#evForm')) return;
    $('#evId').value = '';
    $('#evTitle').value = '';
    $('#evMemo').value = '';
    $('#evImportant').checked = false;
    $('#evDate').value = iso || state.date || TODAY;
    setTheme(lastTheme());
    setStatus((iso || state.date || TODAY) >= TODAY ? 'planned' : 'done');
    syncFormButtons();
    setMsg('');
  }

  function fillForm(item) {
    F.id = item.id;
    $('#evId').value = item.id;
    $('#evTitle').value = item.title || '';
    $('#evMemo').value = item.memo || '';
    $('#evImportant').checked = !!item.important;
    $('#evDate').value = item.date;
    setTheme(item.theme || 'family');
    setStatus(item.status === 'done' ? 'done' : 'planned');
    syncFormButtons();
    setMsg('');
  }

  /* ── 저장 · 수정 · 삭제 ─────────────────── */
  function ensureAuth() {
    if (!fb.ref) return Promise.reject(new Error('no-db'));
    if (fb.uid) return Promise.resolve(fb.uid);
    return fb.ready.then(function (uid) {
      if (!uid) throw new Error('no-auth');
      fb.uid = uid;
      return uid;
    });
  }

  function readForm() {
    var title = ($('#evTitle').value || '').trim();
    var date = $('#evDate').value;
    if (!title) { setMsg('제목을 적어 주세요.'); $('#evTitle').focus(); return null; }
    if (!isValidISO(date)) { setMsg('날짜를 다시 골라 주세요.'); return null; }
    if (quarterOf(date) === null) { setMsg('날짜는 지금 타임라인 범위(2026.10 – 2027.12) 안에서 골라 주세요.'); return null; }
    return {
      date: date,
      theme: F.theme,
      status: F.status,
      title: title.slice(0, 60),
      memo: ($('#evMemo').value || '').trim().slice(0, 200),
      important: !!$('#evImportant').checked
    };
  }

  function submitForm(e) {
    e.preventDefault();
    setMsg('');
    var data = readForm();
    if (!data) return;

    var btn = $('#evSave');
    var editingId = F.id;
    btn.disabled = true;
    btn.textContent = '저장 중…';

    var job = editingId ? updateEvent(editingId, data) : createEvent(data);
    job.then(function () {
      saveLastTheme(data.theme);
      var dd = parseISO(data.date);
      if (inRange(dd.getFullYear(), dd.getMonth() + 1)) { state.year = dd.getFullYear(); state.month = dd.getMonth() + 1; }
      state.date = data.date;
      render();
      resetForm(data.date);
      hideForm();
      renderSheetList();
      setMsg(editingId ? '고친 내용을 저장했어요.' : '이 날 기록으로 남겼어요.', 'ok');
      toast(editingId ? '고쳐서 저장했어요' : '저장했어요');
    }).catch(function (err) {
      console.error('[timeline] 저장 실패', err);
      setMsg(err && err.code === 'PERMISSION_DENIED'
        ? '저장 권한이 없어요. 잠시 뒤 다시 시도해 주세요.'
        : '저장하지 못했어요. 연결을 확인하고 다시 시도해 주세요.');
    }).then(function () {
      btn.disabled = false;
      syncFormButtons();
    });
  }

  function createEvent(data) {
    var rec = {
      date: data.date, theme: data.theme, status: data.status, title: data.title,
      memo: data.memo, important: data.important, at: nowMs(), updatedAt: nowMs()
    };
    var id = 'u' + nowMs().toString(36) + Math.random().toString(36).slice(2, 5);
    return ensureAuth().then(function (uid) {
      rec.by = uid;
      return fb.ref.child(id).set(rec);
    });
  }

  function updateEvent(id, data) {
    var rec = {
      date: data.date, theme: data.theme, status: data.status, title: data.title,
      memo: data.memo, important: data.important, updatedAt: nowMs()
    };
    return ensureAuth().then(function (uid) {
      rec.by = uid;
      return fb.ref.child(id).update(rec);
    });
  }

  function deleteEvent(id) {
    var it = byId(id);
    if (!it || !it._user) return;
    if (!window.confirm('"' + it.title + '" 기록을 지울까요?\n지우면 되돌릴 수 없어요.')) return;
    ensureAuth().then(function () { return fb.ref.child(id).remove(); }).then(function () {
      if (F.id === id) resetForm(state.date);
      setMsg('기록을 지웠어요.', 'ok');
      toast('삭제했어요');
    }).catch(function (err) {
      console.error('[timeline] 삭제 실패', err);
      setMsg('지우지 못했어요. 연결을 확인하고 다시 시도해 주세요.');
      toast('지우지 못했어요');
    });
  }

  var toastTimer = null;
  function toast(text) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = text;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 1900);
  }

  /* ── Firebase 연결 ─────────────────────── */
  function fbBoot() {
    if (fb.booted) return;
    fb.booted = true;
    if (!window.firebase || typeof window.firebase.database !== 'function') { setSync('fail'); return; }
    try {
      var app = window.firebase.apps && window.firebase.apps.length
        ? window.firebase.app() : window.firebase.initializeApp(FB_CONFIG);
      fb.db = window.firebase.database(app);
      try {
        fb.db.ref('.info/serverTimeOffset').on('value', function (s) { fb.offset = s.val() || 0; });
      } catch (e) { fb.offset = 0; }

      fb.ready = Promise.resolve(null);
      if (window.firebase.auth) {
        fb.auth = window.firebase.auth(app);
        fb.ready = (fb.auth.currentUser && fb.auth.currentUser.uid)
          ? Promise.resolve(fb.auth.currentUser.uid)
          : fb.auth.signInAnonymously().then(function (cred) {
              return (cred && cred.user && cred.user.uid) || null;
            }).catch(function (err) {
              console.warn('[timeline] 익명 로그인 실패', err && err.code);
              return null;
            });
      }

      fb.ref = fb.db.ref(FB_PATH);
      fb.ready.then(function (uid) {
        fb.uid = uid;
        if (!uid) { setSync('fail'); return; }
        fb.ref.on('value', function (snap) {
          var v = snap.val() || {};
          USER_ITEMS = Object.keys(v).map(function (k) { return normalizeEvent(k, v[k]); })
            .filter(function (x) { return !!x; });
          mergeItems();
          setSync('ok');
        }, function (err) {
          console.warn('[timeline] 가족 기록 읽기 실패', err && err.code);
          setSync('fail');
        });
      });
      setSync('init');
    } catch (e) {
      console.warn('[timeline] Firebase 연결 실패', e);
      setSync('fail');
    }
  }

  function normalizeEvent(id, v) {
    if (!v || typeof v !== 'object') return null;
    var date = String(v.date || '');
    if (!isValidISO(date)) return null;
    return {
      id: id,
      date: date,
      theme: v.theme || 'family',
      status: v.status === 'done' ? 'done' : 'planned',
      title: String(v.title || '').slice(0, 80) || '(제목 없음)',
      memo: v.memo ? String(v.memo).slice(0, 400) : '',
      important: !!v.important,
      at: Number(v.at) || 0,
      updatedAt: Number(v.updatedAt) || 0,
      _user: true
    };
  }

  function mergeItems() {
    ITEMS = BASE_ITEMS.concat(USER_ITEMS).sort(cmpItems);
    if (DATA) renderStats();
    render();
    refreshSheet();
  }

  /* ── 이벤트 ───────────────────────────────── */
  document.addEventListener('click', function (e) {
    var el;
    if ((el = e.target.closest('[data-view]'))) { setView(el.dataset.view); return; }
    if ((el = e.target.closest('[data-year]'))) { setYear(parseInt(el.dataset.year, 10)); return; }
    if ((el = e.target.closest('[data-month]'))) { setMonth(parseInt(el.dataset.month, 10)); return; }
    if ((el = e.target.closest('[data-add-event]'))) {
      if (!state.date) return;
      resetForm(state.date);
      showForm();
      scrollFormIntoView();
      var t = $('#evTitle');
      if (t) setTimeout(function () { try { t.focus({ preventScroll: true }); } catch (err) {} }, 260);
      return;
    }
    if ((el = e.target.closest('[data-filter-theme]'))) {
      state.theme = el.dataset.filterTheme;
      render();
      return;
    }
    if ((el = e.target.closest('[data-filter-status]'))) {
      state.status = el.dataset.filterStatus;
      render();
      return;
    }
    if ((el = e.target.closest('[data-date]'))) { openSheet(el.dataset.date); return; }
    if ((el = e.target.closest('[data-action="sheet-close"]'))) { closeSheet(); return; }
    if ((el = e.target.closest('[data-action="form-cancel"]'))) { resetForm(state.date); return; }
    if ((el = e.target.closest('[data-ev-theme]'))) { setTheme(el.dataset.evTheme); return; }
    if ((el = e.target.closest('[data-ev-status]'))) { setStatus(el.dataset.evStatus); return; }
    if ((el = e.target.closest('[data-edit]'))) {
      var ed = byId(el.dataset.edit);
      if (ed) openSheet(ed.date, { editId: ed.id });
      return;
    }
    if ((el = e.target.closest('[data-del]'))) { deleteEvent(el.dataset.del); return; }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeSheet();
  });

  /* ── 시작 ─────────────────────────────────── */
  function showError() {
    $('#calendars').innerHTML = '<p class="empty">기록을 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</p>';
    $('#statNextMeta').textContent = '불러오기 실패';
  }

  function init() {
    fetch('data/timeline.json?v=20261202a', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (json) {
        DATA = json;
        THEMES = json.themes;
        BASE_ITEMS = json.items.map(function (it) { return Object.assign({}, it); });
        ITEMS = BASE_ITEMS.slice().sort(cmpItems);
        var t = new Date();
        $('#todayLabel').textContent = t.getFullYear() + '년 ' + (t.getMonth() + 1) + '월 ' + t.getDate() + '일 ' + WEEK[t.getDay()] + '요일';
        var cm = clampYearMonth(NOW.getFullYear(), NOW.getMonth() + 1);
        state.year = cm.y; state.month = cm.m;
        renderStats();
        render();
        renderFormChips();
        resetForm(TODAY);
        syncFormButtons();
        setSync('init');
        fbBoot();
      })
      .catch(function (err) {
        console.error(err);
        showError();
      });
  }

  /* ── 하단 ↑ 버튼 · 일정 추가 버튼 ─────────── */
  function bindToTop() {
    var btn = $('#toTop');
    if (!btn) return;
    var sync = function () { btn.classList.toggle('is-on', window.scrollY > 260); };
    window.addEventListener('scroll', sync, { passive: true });
    sync();
    btn.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
  }

  function bindAdd() {
    var btn = $('#addBtn');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var d = parseISO(TODAY);
      if (inRange(d.getFullYear(), d.getMonth() + 1)) { state.year = d.getFullYear(); state.month = d.getMonth() + 1; }
      state.view = 'calendar';
      openSheet(TODAY, { add: true });
    });
  }

  function bindForm() {
    var form = $('#evForm');
    if (form) form.addEventListener('submit', submitForm);
    var date = $('#evDate');
    if (date) date.addEventListener('change', function () {
      if (isValidISO(date.value)) { state.date = date.value; }
    });
    ['#evTitle', '#evMemo'].forEach(function (sel) {
      var input = $(sel);
      if (!input) return;
      input.addEventListener('focus', function () {
        setTimeout(function () {
          try { input.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
        }, 260);
      });
    });
  }

  init();
  bindToTop();
  bindAdd();
  bindForm();
})();
