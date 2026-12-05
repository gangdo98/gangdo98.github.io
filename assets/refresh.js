/* 전체 새로고침 버튼 — 메인 포털 · 일상생활 · 출생 전 · 출생 후 공통
   오른쪽 아래에 상세페이지의 🏠 플로팅 버튼과 같은 크기(42px 원형)로 놓고,
   누르면 이 사이트의 캐시(서비스 워커 캐시 포함)를 모두 지우고 등록된 서비스 워커를
   갱신한 뒤, 주소에 값을 붙여(cache-busting) 최신 파일로 다시 엽니다.
   · caches·serviceWorker 가 없는 환경(일부 WebView·구형 브라우저)에서도 그대로 동작
   · 기존 플로팅 버튼(↑ · 🏠)과 겹치지 않도록 오른쪽 아래 한 곳에만 둡니다
   · 순서 바꾸기(go-editing) 중에는 숨깁니다. 잠금 화면(z-index 90)보다 아래에 놓습니다 */
(function () {
  'use strict';
  if (window.__tosilRefreshFab) return;
  window.__tosilRefreshFab = true;

  var STYLE_ID = 'tosilRefreshFabStyle';
  var CSS = [
    '.fab-reload{position:fixed;right:16px;bottom:calc(env(safe-area-inset-bottom) + 18px);z-index:60;',
    'display:inline-flex;align-items:center;justify-content:center;width:42px;height:42px;padding:0;',
    'border-radius:50%;background:rgba(255,253,248,.94);border:1px solid rgba(84,66,40,.16);',
    'color:#2F7F68;box-shadow:0 2px 4px rgba(60,44,30,.06),0 10px 20px -16px rgba(60,44,30,.65);',
    'cursor:pointer;-webkit-tap-highlight-color:transparent;',
    'transition:opacity .22s,transform .22s,visibility .22s}',
    '.fab-reload svg{display:block}',
    '.fab-reload:active{transform:scale(.94)}',
    '.fab-reload.is-busy svg{animation:tosilReloadSpin .9s linear infinite}',
    '@keyframes tosilReloadSpin{to{transform:rotate(360deg)}}',
    'html.go-editing .fab-reload{opacity:0;visibility:hidden;pointer-events:none}',
    '.tosil-toast{position:fixed;left:50%;transform:translateX(-50%) translateY(8px);',
    'bottom:calc(76px + env(safe-area-inset-bottom));z-index:130;max-width:calc(100% - 32px);',
    'padding:9px 14px;border-radius:999px;background:rgba(44,42,36,.94);color:#FFFDF8;',
    'font-size:11.5px;font-weight:600;line-height:1.45;text-align:center;',
    '-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);',
    'box-shadow:0 8px 24px -12px rgba(0,0,0,.5);opacity:0;pointer-events:none;',
    'transition:opacity .2s,transform .2s;word-break:keep-all}',
    '.tosil-toast.is-on{opacity:1;transform:translateX(-50%) translateY(0)}',
    '@media (prefers-reduced-motion:reduce){.fab-reload,.tosil-toast{transition:none}',
    '.fab-reload.is-busy svg{animation:none;opacity:.7}}'
  ].join('');

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  var toastEl = null, toastTimer = null, hideTimer = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('p');
      toastEl.className = 'tosil-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    void toastEl.offsetWidth;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    clearTimeout(hideTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 2600);
  }

  /* 지금 보고 있는 주소에 값 하나를 붙여, 브라우저·서비스 워커 캐시를 비껴 갑니다 */
  function freshUrl() {
    var stamp = Date.now().toString(36);
    try {
      var u = new URL(location.href);
      u.searchParams.set('_r', stamp);
      return u.toString();
    } catch (e) {
      var base = String(location.href).split('#')[0].split('?')[0];
      return base + '?_r=' + stamp + (location.hash || '');
    }
  }

  function reopen() {
    var url = freshUrl();
    try { location.replace(url); return; } catch (e) {}
    try { location.reload(); return; } catch (e2) {}
    try { location.href = url; } catch (e3) {}
  }

  var busy = false;
  function refreshNow(btn) {
    if (busy) return;
    busy = true;
    if (btn) {
      btn.classList.add('is-busy');
      btn.disabled = true;
      btn.setAttribute('aria-label', '새로고침 중');
    }
    toast('새로고침 중…');

    var finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      reopen();
    }
    /* 어떤 환경에서도 멈추지 않게 — 3초가 지나면 그냥 다시 엽니다 */
    setTimeout(finish, 3000);

    (async function () {
      /* 1) 이 사이트의 캐시 전부 삭제 (서비스 워커 캐시 포함) */
      try {
        if (window.caches && typeof caches.keys === 'function' && typeof caches.delete === 'function') {
          var keys = await caches.keys();
          await Promise.all(keys.map(function (k) {
            return caches.delete(k).then(function () {}, function () {});
          }));
        }
      } catch (e) {}

      /* 2) 등록된 서비스 워커 전부 갱신 */
      try {
        if (navigator.serviceWorker && typeof navigator.serviceWorker.getRegistrations === 'function') {
          var regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map(function (r) {
            try {
              var p = (r && typeof r.update === 'function') ? r.update() : null;
              return p && typeof p.then === 'function' ? p.then(function () {}, function () {}) : null;
            } catch (e) { return null; }
          }));
        }
      } catch (e) {}

      /* 3) 짧게 피드백을 보여 주고 최신 파일로 다시 열기 */
      setTimeout(finish, 320);
    })();
  }

  function mount() {
    if (document.querySelector('.fab-reload')) return;
    injectStyle();
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fab-reload';
    btn.id = 'fabReload';
    btn.setAttribute('aria-label', '전체 새로고침 — 모든 페이지를 새로 받아 옵니다');
    btn.title = '전체 새로고침';
    btn.innerHTML =
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M19.6 12a7.6 7.6 0 1 1-2.3-5.4"/><path d="M19.6 4.6V9H15.2"/></svg>';
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      refreshNow(btn);
    });
    /* 메인 포털은 오른쪽 아래에 '다시 잠그기' 버튼(.relock, 34px)이 있어 그 왼쪽에 나란히 놓습니다.
       (잠금 화면에서는 잠금 막이 위를 덮으므로 보이지 않습니다) */
    if (document.querySelector('.relock')) {
      btn.style.right = 'calc(env(safe-area-inset-right) + 54px)';
      btn.style.bottom = 'calc(env(safe-area-inset-bottom) + 12px)';
    }
    document.body.appendChild(btn);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
