/* 토실이네 — 배너 순서 바꾸기 (메인 포털 + 세부 그룹 페이지 공용)
   ─ 배너를 450ms 동안 꾹 누르거나 머리의 '순서' 버튼을 누르면 순서 편집 모드
   ─ 편집 모드: 손가락으로 끌어 옮기기 + ▲/▼ 버튼, 아래 편집 바에서 '기본 순서' / '완료'
   ─ 바뀐 순서는 Firebase RTDB `tosil_story/home/portalOrder/<key>` 에 익명 인증으로 저장하고,
     REST 스트리밍(text/event-stream)으로 두 폰이 실시간으로 같은 순서를 봅니다.
   ─ 저장이 안 되면 이 폰(localStorage)에만 남기고 나중에 다시 맞춥니다.
   ─ 편집 중에는 하단 ↑ / 🏠 버튼을 숨겨 편집 바와 절대 겹치지 않게 합니다. */
(function () {
  'use strict';

  var FB_KEY = 'AIzaSyCvKMCwlJ-C0hgNQU_9mdWckhWciYa49js';
  var FB_BASE = 'https://tosil-family-default-rtdb.asia-southeast1.firebasedatabase.app';
  var ROOT = 'tosil_story/home/portalOrder/';
  var HOLD_MS = 450;

  var token = null;
  var tokenAt = 0;

  function getToken() {
    var now = Date.now();
    if (token && now - tokenAt < 50 * 60 * 1000) return Promise.resolve(token);
    return fetch('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + FB_KEY, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}'
    }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.idToken) return null;
        token = j.idToken; tokenAt = Date.now();
        return token;
      }).catch(function () { return null; });
  }

  function readOrder(key) {
    return getToken().then(function (t) {
      if (!t) return null;
      return fetch(FB_BASE + '/' + ROOT + key + '.json?auth=' + encodeURIComponent(t), { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (v) {
          if (!v) return null;
          if (Array.isArray(v)) return v;
          if (Array.isArray(v.ids)) return v.ids;
          return null;
        });
    }).catch(function () { return null; });
  }

  function writeOrder(key, ids) {
    return getToken().then(function (t) {
      if (!t) return false;
      return fetch(FB_BASE + '/' + ROOT + key + '.json?auth=' + encodeURIComponent(t), {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: ids, at: Date.now() })
      }).then(function (r) { return r.ok; });
    }).catch(function () { return false; });
  }

  /* 실시간 구독 — REST 스트리밍. 끊기면 조용히 폴링으로 대체 */
  function subscribe(key, onChange) {
    var stopped = false;
    var ctl = null;
    function poll() {
      if (stopped) return;
      readOrder(key).then(function (ids) { if (ids) onChange(ids); });
      setTimeout(poll, 20000);
    }
    getToken().then(function (t) {
      if (!t) { poll(); return; }
      ctl = (typeof AbortController === 'function') ? new AbortController() : null;
      fetch(FB_BASE + '/' + ROOT + key + '.json?auth=' + encodeURIComponent(t), {
        headers: { Accept: 'text/event-stream' }, cache: 'no-cache',
        signal: ctl ? ctl.signal : undefined
      }).then(function (res) {
        if (!res.ok || !res.body) throw new Error('stream ' + res.status);
        var reader = res.body.getReader();
        var dec = new TextDecoder();
        var buf = '';
        function pump() {
          return reader.read().then(function (r) {
            if (r.done || stopped) return;
            buf += dec.decode(r.value, { stream: true });
            var lines = buf.split('\n');
            buf = lines.pop();
            lines.forEach(function (line) {
              if (line.indexOf('data:') !== 0) return;
              var payload = line.slice(5).trim();
              if (!payload || payload === 'null') return;
              try {
                var msg = JSON.parse(payload);
                var v = msg && msg.data;
                if (v && Array.isArray(v.ids)) onChange(v.ids);
              } catch (e) {}
            });
            return pump();
          });
        }
        return pump();
      }).catch(function () { if (!stopped) poll(); });
    });
  }

  function normalize(list, ids) {
    var out = [], seen = {};
    (Array.isArray(list) ? list : []).forEach(function (id) {
      id = String(id || '');
      if (!id || seen[id] || ids.indexOf(id) < 0) return;
      seen[id] = 1; out.push(id);
    });
    ids.forEach(function (id) { if (!seen[id]) out.push(id); });
    return out;
  }

  function start(opts) {
    var key = opts.key;
    var container = typeof opts.container === 'string' ? document.querySelector(opts.container) : opts.container;
    if (!container) return null;
    var selector = opts.selector || '[data-pid]';
    var cards = function () { return Array.prototype.slice.call(container.querySelectorAll(selector)); };
    var defaultIds = cards().map(function (el) { return el.getAttribute('data-pid'); });
    var LS = 'tosil.portal.order.' + key;
    var order = defaultIds.slice();
    var editing = false, drag = null, hold = null, down = null, suppressUntil = 0, pendingRemote = null, localTouched = false;
    var bar = null;

    /* 이 폰에 저장된 순서 */
    try {
      var raw = localStorage.getItem(LS);
      if (raw) {
        var v = JSON.parse(raw);
        var saved = Array.isArray(v) ? v : (v && v.ids);
        if (Array.isArray(saved) && saved.length) order = normalize(saved, defaultIds);
      }
    } catch (e) {}

    function saveLocal() { try { localStorage.setItem(LS, JSON.stringify(order)); } catch (e) {} }

    function apply() {
      var list = cards();
      if (!list.length) return;
      var map = {};
      list.forEach(function (el) { map[el.getAttribute('data-pid')] = el; });
      var slot = document.createComment('order');
      list[0].parentNode.insertBefore(slot, list[0]);
      order.forEach(function (id) { if (map[id]) { slot.parentNode.insertBefore(map[id], slot); delete map[id]; } });
      Object.keys(map).forEach(function (id) { slot.parentNode.insertBefore(map[id], slot); });
      slot.remove();
      refreshControls();
    }

    function refreshControls() {
      cards().forEach(function (el, i) {
        var ctl = el.querySelector(':scope > .ordctl');
        if (!editing) { if (ctl) ctl.remove(); return; }
        if (!ctl) {
          ctl = document.createElement('span');
          ctl.className = 'ordctl';
          ctl.innerHTML =
            '<button type="button" class="ordctl__b" data-ord="up" aria-label="앞으로">▲</button>' +
            '<button type="button" class="ordctl__b" data-ord="down" aria-label="뒤로">▼</button>';
          el.appendChild(ctl);
        }
        var up = ctl.querySelector('[data-ord="up"]');
        var dn = ctl.querySelector('[data-ord="down"]');
        if (up) up.disabled = i === 0;
        if (dn) dn.disabled = i === cards().length - 1;
      });
    }

    function showBar() {
      if (bar) { bar.hidden = false; return; }
      bar = document.createElement('div');
      bar.className = 'ordbar';
      bar.innerHTML =
        '<div class="ordbar__in">' +
          '<span class="ordbar__txt"><b>순서 편집 중</b>배너를 끌거나 ▲▼로 옮겨요</span>' +
          '<button class="ordbar__reset" type="button" data-ord-reset="1">기본 순서</button>' +
          '<button class="ordbar__done" type="button" data-ord-done="1">완료</button>' +
        '</div>';
      document.body.appendChild(bar);
    }

    function enter() {
      if (editing) return;
      editing = true; localTouched = false; pendingRemote = null;
      document.documentElement.classList.add('go-editing');
      container.classList.add('is-ordering');
      showBar();
      refreshControls();
      try { if (navigator.vibrate) navigator.vibrate(16); } catch (e) {}
    }

    function exit() {
      if (!editing) return;
      editing = false;
      document.documentElement.classList.remove('go-editing');
      container.classList.remove('is-ordering');
      if (bar) bar.hidden = true;
      refreshControls();
      saveLocal();
      writeOrder(key, order.slice());
      if (pendingRemote && !localTouched) {
        var norm = normalize(pendingRemote, defaultIds);
        pendingRemote = null;
        if (norm.join('|') !== order.join('|')) { order = norm; saveLocal(); apply(); }
      }
      pendingRemote = null;
    }

    function move(id, dir) {
      var i = order.indexOf(id), j = i + dir;
      if (i < 0 || j < 0 || j >= order.length) return;
      order.splice(j, 0, order.splice(i, 1)[0]);
      localTouched = true;
      apply(); saveLocal();
      writeOrder(key, order.slice());
    }

    /* 끌어 옮기기 */
    function startDrag(card, ev) {
      var r = card.getBoundingClientRect();
      var ph = document.createElement('div');
      ph.className = 'ordph';
      ph.style.height = r.height + 'px';
      card.parentNode.insertBefore(ph, card);
      card.classList.add('ord-drag');
      card.style.position = 'fixed';
      card.style.left = r.left + 'px';
      card.style.top = r.top + 'px';
      card.style.width = r.width + 'px';
      card.style.height = r.height + 'px';
      card.style.margin = '0';
      card.style.pointerEvents = 'none';
      card.style.zIndex = '95';
      drag = { card: card, ph: ph, dx: ev.clientX - r.left, dy: ev.clientY - r.top };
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
      d.card.classList.remove('ord-drag');
      d.card.style.cssText = '';
      if (d.ph.parentNode) { d.ph.parentNode.insertBefore(d.card, d.ph); d.ph.remove(); }
      var next = cards().map(function (el) { return el.getAttribute('data-pid'); });
      if (next.join('|') !== order.join('|')) {
        order = next; localTouched = true;
        apply(); saveLocal(); writeOrder(key, order.slice());
        try { if (navigator.vibrate) navigator.vibrate(10); } catch (e) {}
      }
      pendingRemote = null;
    }

    function onDown(e) {
      if (e.button != null && e.button !== 0) return;
      var t = e.target;
      if (t.closest && t.closest('.ordctl, .ordbar, [data-ord-open]')) return;
      var card = t.closest ? t.closest(selector) : null;
      if (!card || !container.contains(card)) return;
      clearTimeout(hold);
      down = { card: card, x: e.clientX, y: e.clientY, at: Date.now() };
      hold = setTimeout(function () {
        hold = null;
        suppressUntil = Date.now() + 900;
        if (!editing) enter();
        if (e.pointerId != null && card.setPointerCapture) { try { card.setPointerCapture(e.pointerId); } catch (err) {} }
      }, HOLD_MS);
    }
    function onMove(e) {
      if (!down) return;
      var dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!drag && Math.abs(dx) + Math.abs(dy) > 9) {
        var held = hold === null;
        if (!editing) {
          clearTimeout(hold); hold = null;
          if (!held) { down = null; return; }
        }
        if (editing && !drag) startDrag(down.card, { clientX: e.clientX, clientY: e.clientY });
      }
      if (drag) { e.preventDefault(); moveDrag(e); }
    }
    function onUp() {
      var wasHold = hold === null;
      clearTimeout(hold); hold = null;
      if (drag) endDrag();
      if (down && (Date.now() - down.at) > 420) suppressUntil = Date.now() + 600;
      down = null;
      if (editing && wasHold) suppressUntil = Date.now() + 600;
    }
    function onClickCapture(e) {
      if (!container.contains(e.target)) return;
      if (e.target.closest && e.target.closest('.ordctl')) {
        var b = e.target.closest('.ordctl__b');
        if (b) {
          e.preventDefault(); e.stopPropagation();
          var card = b.closest(selector);
          if (card) move(card.getAttribute('data-pid'), b.getAttribute('data-ord') === 'up' ? -1 : 1);
        }
        return;
      }
      if (editing || Date.now() < suppressUntil) { e.preventDefault(); e.stopPropagation(); }
    }

    container.addEventListener('pointerdown', onDown, true);
    container.addEventListener('click', onClickCapture, true);
    container.addEventListener('contextmenu', function (e) { if (editing || Date.now() < suppressUntil) e.preventDefault(); });
    document.addEventListener('pointermove', onMove, { passive: false });
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-ord-open]')) { e.preventDefault(); enter(); return; }
      if (e.target.closest && e.target.closest('[data-ord-done]')) { exit(); return; }
      if (e.target.closest && e.target.closest('[data-ord-reset]')) {
        order = defaultIds.slice(); apply(); saveLocal(); writeOrder(key, order.slice()); return;
      }
      if (editing && bar && !bar.contains(e.target) && !container.contains(e.target)) exit();
    });
    document.addEventListener('keydown', function (e) { if (editing && e.key === 'Escape') exit(); });

    apply();

    /* 서버 순서 받아오기 */
    readOrder(key).then(function (v) {
      if (!v) { writeOrder(key, order.slice()); return; }
      var norm = normalize(v, defaultIds);
      if (editing || drag) { pendingRemote = norm; return; }
      if (norm.join('|') !== order.join('|')) { order = norm; saveLocal(); apply(); }
    }).catch(function () {});
    subscribe(key, function (v) {
      var norm = normalize(v, defaultIds);
      if (norm.join('|') === order.join('|')) return;
      if (editing || drag) { pendingRemote = norm; return; }
      order = norm; saveLocal(); apply();
    });

    return { enter: enter, exit: exit, isEditing: function () { return editing; } };
  }

  window.TosiliPortalOrder = { start: start };
})();
