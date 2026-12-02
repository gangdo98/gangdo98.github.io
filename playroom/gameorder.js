/* 토실이 게임존 — 게임 배너 순서 바꾸기 (놀이방 · 게임 모음 공용)
   ─ 배너를 450ms 동안 꾹 누르면 순서 편집 모드 (일반 탭은 그대로 게임 열기)
   ─ 편집 모드: 손가락으로 끌어 옮기기 + ↑/↓ 버튼
   ─ 바뀐 순서는 Firebase RTDB `tosil_story/playroom/gameOrder` 에 익명 인증으로 저장,
     모든 방문자가 페이지를 열 때 · 실시간으로 같은 순서를 본다.
   ─ 저장이 안 되면 이 폰(localStorage)에만 남기고 나중에 다시 맞춘다. */
(function () {
  'use strict';

  var FB_CONFIG = {
    apiKey: 'AIzaSyCvKMCwlJ-C0hgNQU_9mdWckhWciYa49js',
    authDomain: 'tosil-family.firebaseapp.com',
    databaseURL: 'https://tosil-family-default-rtdb.asia-southeast1.firebasedatabase.app',
    projectId: 'tosil-family',
    storageBucket: 'tosil-family.firebasestorage.app',
    messagingSenderId: '1017568368990',
    appId: '1:1017568368990:web:f6a30f86556847b01957cf'
  };
  var PATH = 'tosil_story/playroom/gameOrder';
  var LS_KEY = 'tosil.playroom.gameOrder.v1';
  var HOLD_MS = 450;

  var games = [];          // [{id,...}] 기본(data.js) 순서
  var defaultIds = [];
  var order = [];          // 현재 순서 id 배열
  var container = null;
  var selector = '.gamecard';
  var db = null, ref = null, auth = null;
  var remoteReady = false;
  var saveTimer = null;
  var editing = false;
  var drag = null;
  var hold = null;
  var suppressClickUntil = 0;
  var bar = null;
  var onOrderChange = null;
  var pendingRemote = null;
  var localTouched = false;

  /* ── 순서 계산 ── */
  function normalize(list) {
    var out = [], seen = {};
    (Array.isArray(list) ? list : []).forEach(function (id) {
      id = String(id || '');
      if (!id || seen[id] || defaultIds.indexOf(id) < 0) return;
      seen[id] = 1; out.push(id);
    });
    defaultIds.forEach(function (id) { if (!seen[id]) out.push(id); });
    return out;
  }

  function readLocal() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return null;
      var v = JSON.parse(raw);
      return Array.isArray(v) ? v : (v && Array.isArray(v.ids) ? v.ids : null);
    } catch (e) { return null; }
  }
  function saveLocal() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(order)); } catch (e) {}
  }

  function ordered(list) {
    var src = list || games;
    var by = {};
    src.forEach(function (g) { by[g.id] = g; });
    var out = [];
    order.forEach(function (id) { if (by[id]) { out.push(by[id]); delete by[id]; } });
    src.forEach(function (g) { if (by[g.id]) out.push(g); });
    return out;
  }

  /* ── Firebase ── */
  function initSync() {
    if (!window.firebase || typeof window.firebase.database !== 'function') return;
    try {
      var app = window.firebase.apps && window.firebase.apps.length
        ? window.firebase.app() : window.firebase.initializeApp(FB_CONFIG);
      db = window.firebase.database(app);
      if (window.firebase.auth) auth = window.firebase.auth(app);

      ref = db.ref(PATH);
      ref.on('value', function (snap) {
        var val = snap.val();
        var next = null;
        if (Array.isArray(val)) next = val;
        else if (val && Array.isArray(val.ids)) next = val.ids;
        else if (val && typeof val === 'object') next = Object.keys(val).sort(function (a, b) {
          return Number(val[a] && val[a].i != null ? val[a].i : 0) - Number(val[b] && val[b].i != null ? val[b].i : 0);
        }).map(function (k) { return k; });
        if (!next) {
          /* 처음 한 번 — 이 폰의 순서(없으면 기본 순서)를 모두에게 심는다 */
          remoteReady = true;
          if (order.length) push();
          return;
        }
        remoteReady = true;
        var norm = normalize(next);
        if (norm.join('|') === order.join('|')) return;
        if (editing || drag) { pendingRemote = norm; return; }
        order = norm;
        saveLocal();
        apply();
        if (onOrderChange) onOrderChange(order.slice());
      }, function () { /* 읽기 실패 — 이 폰 순서로 계속 */ });
    } catch (e) { /* Firebase 없이도 동작 */ }
  }

  function push() {
    if (!db || !ref) return;
    var ids = order.slice();
    var go = function () {
      ref.set({ ids: ids, at: Date.now() }).catch(function () {});
    };
    if (auth && !auth.currentUser) {
      auth.signInAnonymously().then(go).catch(go);
    } else go();
  }

  function queueSave() {
    saveLocal();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(push, 260);
  }

  /* ── DOM 정렬 ── */
  function cards() {
    if (!container) return [];
    return Array.prototype.slice.call(container.querySelectorAll(selector));
  }

  function apply() {
    if (!container || !order.length) return;
    var list = cards();
    if (!list.length) return;
    var map = {};
    list.forEach(function (el) { map[el.getAttribute('data-id')] = el; });
    /* 카드 묶음이 있던 자리를 그대로 지킨다 (아래 슬롯·룰렛을 밀지 않게) */
    var slot = document.createComment('game-order');
    list[0].parentNode.insertBefore(slot, list[0]);
    order.forEach(function (id) {
      if (map[id]) { slot.parentNode.insertBefore(map[id], slot); delete map[id]; }
    });
    Object.keys(map).forEach(function (id) { slot.parentNode.insertBefore(map[id], slot); });
    slot.remove();
    refreshControls();
  }

  /* ── 편집 모드 ── */
  function refreshControls() {
    cards().forEach(function (el, i) {
      var ctl = el.querySelector(':scope > .ordctl');
      if (!editing) { if (ctl) ctl.remove(); return; }
      if (!ctl) {
        ctl = document.createElement('span');
        ctl.className = 'ordctl';
        ctl.setAttribute('aria-hidden', 'false');
        ctl.innerHTML =
          '<button type="button" class="ordctl__b" data-ord="up" aria-label="앞으로">▲</button>' +
          '<button type="button" class="ordctl__b" data-ord="down" aria-label="뒤로">▼</button>';
        el.appendChild(ctl);
      }
      var up = ctl.querySelector('[data-ord="up"]');
      var down = ctl.querySelector('[data-ord="down"]');
      if (up) up.disabled = i === 0;
      if (down) down.disabled = i === cards().length - 1;
    });
  }

  function showBar() {
    if (bar) { bar.hidden = false; return; }
    bar = document.createElement('div');
    bar.className = 'ordbar';
    bar.innerHTML =
      '<div class="ordbar__in">' +
        '<span class="ordbar__txt"><b>순서 편집 중</b> 배너를 끌거나 ▲▼로 옮겨요</span>' +
        '<button class="ordbar__reset" type="button" data-ord-reset="1">기본 순서</button>' +
        '<button class="ordbar__done" type="button" data-ord-done="1">완료</button>' +
      '</div>';
    document.body.appendChild(bar);
  }
  function hideBar() { if (bar) bar.hidden = true; }

  function enterEdit() {
    if (editing) return;
    editing = true;
    localTouched = false;
    pendingRemote = null;
    document.documentElement.classList.add('go-editing');
    if (container) container.classList.add('is-ordering');
    showBar();
    refreshControls();
    try { if (navigator.vibrate) navigator.vibrate(18); } catch (e) {}
  }

  function exitEdit() {
    if (!editing) return;
    editing = false;
    document.documentElement.classList.remove('go-editing');
    if (container) container.classList.remove('is-ordering');
    hideBar();
    refreshControls();
    queueSave();
    if (pendingRemote && !localTouched) {
      var norm = pendingRemote; pendingRemote = null;
      if (norm.join('|') !== order.join('|')) {
        order = norm; saveLocal(); apply();
        if (onOrderChange) onOrderChange(order.slice());
      }
    }
    pendingRemote = null;
  }

  function move(id, dir) {
    var i = order.indexOf(id);
    var j = i + dir;
    if (i < 0 || j < 0 || j >= order.length) return;
    order.splice(j, 0, order.splice(i, 1)[0]);
    localTouched = true;
    apply();
    queueSave();
  }

  /* ── 끌어 옮기기 ── */
  function startDrag(card, ev) {
    var rect = card.getBoundingClientRect();
    var ph = document.createElement('div');
    ph.className = 'ordph';
    ph.style.width = rect.width + 'px';
    ph.style.height = rect.height + 'px';
    card.parentNode.insertBefore(ph, card);
    card.classList.add('ord-drag');
    card.style.position = 'fixed';
    card.style.left = rect.left + 'px';
    card.style.top = rect.top + 'px';
    card.style.width = rect.width + 'px';
    card.style.height = rect.height + 'px';
    card.style.margin = '0';
    card.style.pointerEvents = 'none';
    card.style.zIndex = '90';
    drag = { card: card, ph: ph, id: card.getAttribute('data-id'), dx: ev.clientX - rect.left, dy: ev.clientY - rect.top };
  }

  function moveDrag(ev) {
    if (!drag) return;
    drag.card.style.left = (ev.clientX - drag.dx) + 'px';
    drag.card.style.top = (ev.clientY - drag.dy) + 'px';
    var list = cards().filter(function (el) { return el !== drag.card; });
    var best = null, bestD = Infinity, after = false;
    list.forEach(function (el) {
      var r = el.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var d = Math.pow(ev.clientX - cx, 2) + Math.pow(ev.clientY - cy, 2);
      if (d < bestD) { bestD = d; best = el; after = ev.clientY > cy; }
    });
    if (!best) return;
    var before = after ? best.nextSibling : best;
    if (before === drag.ph) return;
    if (before) best.parentNode.insertBefore(drag.ph, before);
    else best.parentNode.appendChild(drag.ph);
  }

  function endDrag() {
    if (!drag) return;
    var d = drag; drag = null;
    var ph = d.ph, card = d.card;
    card.classList.remove('ord-drag');
    card.style.cssText = '';
    if (ph.parentNode) {
      ph.parentNode.insertBefore(card, ph);
      ph.remove();
    }
    var next = cards().map(function (el) { return el.getAttribute('data-id'); });
    if (next.join('|') !== order.join('|')) {
      order = next;
      localTouched = true;
      apply();
      queueSave();
      try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) {}
    }
    pendingRemote = null;
  }

  /* ── 입력 ── */
  function onDown(e) {
    if (e.button != null && e.button !== 0) return;
    var target = e.target;
    if (target.closest && target.closest('.ordctl, .ordbar')) return;
    var card = target.closest ? target.closest(selector) : null;
    if (!card || !container || !container.contains(card)) return;

    clearTimeout(hold);
    var startX = e.clientX, startY = e.clientY;
    hold = setTimeout(function () {
      hold = null;
      suppressClickUntil = Date.now() + 900;
      if (!editing) enterEdit();
      if (e.pointerId != null && card.setPointerCapture) {
        try { card.setPointerCapture(e.pointerId); } catch (err) {}
      }
    }, HOLD_MS);
    down = { card: card, x: startX, y: startY, id: e.pointerId, startedAt: Date.now() };
  }
  var down = null;

  function onMove(e) {
    if (!down) return;
    var dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (!drag && Math.abs(dx) + Math.abs(dy) > 9) {
      var held = hold === null;   /* 롱프레스가 이미 발동했는지 */
      if (!editing) {
        /* 편집 전 손가락이 먼저 움직이면 스크롤로 본다 */
        clearTimeout(hold); hold = null;
        if (!held) { down = null; return; }
      }
      if (editing && !drag) {
        startDrag(down.card, { clientX: e.clientX, clientY: e.clientY });
      }
    }
    if (drag) {
      e.preventDefault();
      moveDrag(e);
    }
  }

  function onUp(e) {
    var wasHold = hold === null;
    clearTimeout(hold); hold = null;
    if (drag) endDrag();
    if (down && (Date.now() - down.startedAt) > 420) suppressClickUntil = Date.now() + 600;
    down = null;
    if (editing && wasHold) suppressClickUntil = Date.now() + 600;
  }

  function onClickCapture(e) {
    if (container && !container.contains(e.target)) return;
    if (e.target.closest && e.target.closest('.ordctl')) {
      var b = e.target.closest('.ordctl__b');
      if (b) {
        e.preventDefault(); e.stopPropagation();
        var card = b.closest(selector);
        if (card) move(card.getAttribute('data-id'), b.getAttribute('data-ord') === 'up' ? -1 : 1);
      }
      return;
    }
    if (editing || Date.now() < suppressClickUntil) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  function mount(el, opts) {
    opts = opts || {};
    if (el) container = el;
    if (opts.selector) selector = opts.selector;
    if (opts.onOrderChange !== undefined) onOrderChange = opts.onOrderChange;
    if (!container || container.__tosilOrderMounted) { apply(); return; }
    container.__tosilOrderMounted = true;
    container.addEventListener('pointerdown', onDown, true);
    container.addEventListener('click', onClickCapture, true);
    container.addEventListener('contextmenu', function (e) {
      if (editing || Date.now() < suppressClickUntil) e.preventDefault();
    });
    document.addEventListener('pointermove', onMove, { passive: false });
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-ord-open]')) { e.preventDefault(); enterEdit(); return; }
      if (e.target.closest && e.target.closest('[data-ord-done]')) { exitEdit(); return; }
      if (e.target.closest && e.target.closest('[data-ord-reset]')) {
        order = defaultIds.slice();
        apply();
        queueSave();
        return;
      }
      /* 편집 모드에서 바깥을 누르면 완료 */
      if (editing && bar && !bar.contains(e.target) && !(container && container.contains(e.target))) exitEdit();
    });
    document.addEventListener('keydown', function (e) { if (editing && e.key === 'Escape') exitEdit(); });
    apply();
  }

  function setGames(list) {
    games = Array.isArray(list) ? list : [];
    defaultIds = games.map(function (g) { return g.id; });
    var local = normalize(readLocal());
    order = local.length ? local : defaultIds.slice();
    if (!order.length) order = defaultIds.slice();
    return order;
  }

  window.TosiliGameOrder = {
    setGames: setGames,
    ordered: ordered,
    mount: mount,
    apply: apply,
    enterEdit: enterEdit,
    exitEdit: exitEdit,
    isEditing: function () { return editing; },
    init: function (list, opts) {
      setGames(list);
      initSync();
      if (opts && opts.el) mount(opts.el, opts);
    }
  };
})();
