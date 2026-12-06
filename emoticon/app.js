/* 토실이 이모티콘 — 단독 갤러리
   assets/tosili/manifest.json 의 파일 목록에서 이모티콘만 골라 보여 줍니다.
   · 칩으로 전체 · 카톡최종(사이즈축소) · 카톡최종(원본) · 크레용 · Muse · 카톡 샘플 · 카톡(사이즈축소) · 카톡(원본) · 3D 를 골라 보고
   · 그림을 누르면 크게 보기 모달, 칸 오른쪽 아래 ↓ 로 한 장 저장
   · 전체 저장을 누르면 ZIP 하나로 받아요 (압축 없이 담기)
   서버·계정 없이 정적 파일만으로 동작합니다. */
(function () {
  'use strict';

  const EMO_MANIFEST = '../assets/tosili/manifest.json';
  const EMO_BASE = '../assets/tosili/';
  const EMO_STORE = 'tosil.emoticon.v1';
  const EMO_USED = 'tosil.emoticon.used.v1';  // 임티 제작 여부 (그림 경로 -> true / false)
  /* 두 폰이 같은 '임티 제작 여부'를 보도록 tosil-family RTDB 에 함께 둡니다.
     · budget/ · assets/order.js 와 같은 DB, 읽기·쓰기가 열린 tosil_story/home 아래 경로
     · 이 페이지 몫인 muse_emoticon_used 만 쓰고, 다른 데이터는 건드리지 않습니다 */
  const EMO_FB = 'https://tosil-family-default-rtdb.asia-southeast1.firebasedatabase.app/tosil_story/home/muse_emoticon_used';
  /* 관리 메뉴(카테고리 추가·직접 등록·삭제)는 GitHub Contents API 로 저장소에 직접 씁니다.
     토큰은 이 기기의 localStorage 에만 두고 저장소에는 절대 올리지 않습니다. */
  const EMO_GH_API = 'https://api.github.com/repos/gangdo98/gangdo98.github.io/contents/';
  const EMO_GH_TOKEN_KEY = 'tosil.emoticon.gh_token.v1';
  /* 테두리 설정(그림 경로 -> 색상 / 'none')은 임티 제작 여부와 같은 방식으로 RTDB 에 둡니다 */
  const EMO_BORDER_FB = 'https://tosil-family-default-rtdb.asia-southeast1.firebasedatabase.app/tosil_story/home/muse_emoticon_border';
  const EMO_BORDER = 'tosil.emoticon.border.v1';

  let EMO_CATS = [
    { id: 'all', name: '전체' },
    { id: 'kakao-final-submit', name: '카톡최종(사이즈축소)' },
    { id: 'kakao-final-orig', name: '카톡최종(원본)' },
    { id: 'kakao-submit', name: '카톡(사이즈축소)' },
    { id: 'kakao-orig', name: '카톡(원본)' },
    { id: 'crayon', name: '크레용' },
    { id: 'muse', name: 'Muse' },
    { id: 'kakao', name: '카톡 샘플' },
    { id: '3d', name: '3D' }
  ];

  const state = {
    list: [],
    filter: 'all',
    loading: true,
    error: false,
    only: ''      // 주소 해시로 들어온 칩 (예: #3d)
  };

  /* manifest 에 있는 카테고리 중 관리 메뉴로 추가된 것은 칩으로 올려줍니다.
     알려진 키(base·banners·stickers·poses_100·poses_muse·3d_poses_100·poses_kakao·
     poses_kakao_submit·poses_kakao_orig·poses_kakao_final_submit·poses_kakao_final_orig)는
     기존 칩(전체·카톡최종·카톡·크레용·Muse·카톡 샘플·3D)에 이미 들어 있으니 건드리지 않습니다. */
  let manifestCats = {};
  const KNOWN_MANIFEST_KEYS = { base: 1, banners: 1, stickers: 1, poses_100: 1, poses_muse: 1, '3d_poses_100': 1, poses_kakao: 1, poses_kakao_submit: 1, poses_kakao_orig: 1, poses_kakao_final_submit: 1, poses_kakao_final_orig: 1 };
  function catIdFromKey(key) { return String(key || '').replace(/^poses_/, '').replace(/_/g, '-'); }
  function syncCatsFromManifest(cats) {
    manifestCats = cats || {};
    Object.keys(manifestCats).forEach(function (key) {
      if (KNOWN_MANIFEST_KEYS[key]) return;
      const id = catIdFromKey(key);
      if (EMO_CATS.some(function (c) { return c.id === id; })) return;
      const label = manifestCats[key].label || String(key).replace(/^poses_/, '').replace(/_/g, ' ');
      EMO_CATS.push({ id: id, name: label });
    });
  }

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ───────── manifest → 이모티콘 목록 ───────── */
  /* 미리보기·탭 아이콘·3D 보관 시트·배너는 뺀다.
     poses-muse/ 는 Muse, poses-kakao/ 는 카톡 샘플, poses-kakao-submit/ 은 카톡(사이즈축소),
     poses-kakao-orig/ 은 카톡(원본), poses-kakao-final-submit/ 은 카톡최종(사이즈축소),
     poses-kakao-final-orig/ 은 카톡최종(원본), 3d-poses-100/ 은 3D 로 모은다. */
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
      } else if (c === 'poses_kakao_final_submit' || p.indexOf('poses-kakao-final-submit/') === 0) {
        if (/preview|manifest/i.test(p)) return;
        cat = 'kakao-final-submit';
      } else if (c === 'poses_kakao_final_orig' || p.indexOf('poses-kakao-final-orig/') === 0) {
        if (/preview|manifest/i.test(p)) return;
        cat = 'kakao-final-orig';
      } else if (c === 'poses_kakao_submit' || p.indexOf('poses-kakao-submit/') === 0) {
        if (/preview|manifest/i.test(p)) return;
        cat = 'kakao-submit';
      } else if (c === 'poses_kakao_orig' || p.indexOf('poses-kakao-orig/') === 0) {
        if (/preview|manifest/i.test(p)) return;
        cat = 'kakao-orig';
      } else if (manifestCats[c]) {
        /* 관리 메뉴로 추가된 카테고리: manifest 키에서 화면용 id를 만듭니다 */
        if (/preview|manifest/i.test(p)) return;
        cat = catIdFromKey(c);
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
        url: EMO_BASE + p,
        title: String(f.title || ''),
        cat: cat,
        bytes: Number(f.bytes || 0),
        file: p.split('/').pop()
      });
    });
    const rank = { 'kakao-final-submit': -2, 'kakao-final-orig': -1, 'kakao-submit': 0, 'kakao-orig': 1, poses_100: 2, muse: 3, kakao: 4, sticker: 5, base: 6, '3d': 7 };
    out.sort(function (a, b) {
      const ra = rank[a.cat] === undefined ? 9 : rank[a.cat];
      const rb = rank[b.cat] === undefined ? 9 : rank[b.cat];
      if (ra !== rb) return ra - rb;
      return a.path.localeCompare(b.path, 'en', { numeric: true });
    });
    return out;
  }

  function readCache() {
    try {
      const raw = localStorage.getItem(EMO_STORE);
      if (!raw) return null;
      const v = JSON.parse(raw);
      if (!v || !Array.isArray(v.list) || !v.list.length) return null;
      return v.list;
    } catch (e) { return null; }
  }
  function writeCache(list) {
    try { localStorage.setItem(EMO_STORE, JSON.stringify({ at: Date.now(), list: list })); } catch (e) {}
  }

  /* ───────── 임티 제작 여부 : 이 기기 저장 + 두 폰 실시간 동기화 ─────────
     used[그림경로] = true  → 임티로 만들었어요 (회색 테두리)
     used[그림경로] = false → 다른 폰에서 해제한 표시(tombstone). 지우지 않고 false 로 남겨
                              다시 켜지 않은 항목이 되살아나지 않게 합니다.
     서버에는 RTDB 키 규칙(., /, #, $, [, ] 사용 불가)에 맞춰 경로를 인코딩해 둡니다. */
  let used = {};
  const usedPending = {};   // 아직 서버에 못 올린 항목 (경로 -> true / false)
  let usedFlushing = false, usedFlushTimer = null;
  let usedEs = null, usedEsRetry = 0, usedEsTimer = null, usedPollTimer = null;

  function usedKey(path) {
    return encodeURIComponent(String(path)).replace(/\./g, '%2E');
  }
  function usedPathOf(key) {
    try { return decodeURIComponent(String(key)); } catch (e) { return ''; }
  }

  function readUsed() { return used; }
  function writeUsed() {
    try { localStorage.setItem(EMO_USED, JSON.stringify(used)); } catch (e) {}
  }
  /* 기존에 이 폰에만 쌓여 있던 체크(true)를 그대로 이어받습니다 */
  function loadUsedLocal() {
    try {
      const v = JSON.parse(localStorage.getItem(EMO_USED) || '{}');
      if (v && typeof v === 'object') {
        Object.keys(v).forEach(function (p) {
          if (v[p] === true) used[p] = true;
          else if (v[p] === false) used[p] = false;
        });
      }
    } catch (e) {}
  }
  function isUsed(path) {
    return used[path] === true;
  }

  /* 목록 회색 테두리와 열린 모달 체크박스를 지금 상태로 맞춥니다 (다시 그리지 않음) */
  function paintUsedState() {
    const grid = $('#emoGrid');
    if (grid) {
      $$('figure.emo', grid).forEach(function (fig) {
        const hit = fig.querySelector('.emo__hit');
        const i = parseInt(fig.dataset.i != null ? fig.dataset.i : (hit ? hit.dataset.i : ''), 10) || 0;
        const it = state.list[i];
        if (it) fig.classList.toggle('emo--used', isUsed(it.path));
      });
    }
    const cb = $('.emodal__usedcheck');
    if (cb) {
      const it = state.list[parseInt(cb.dataset.i, 10) || 0];
      if (it) cb.checked = isUsed(it.path);
    }
  }

  /* 회색 테두리(임티로 만든 것)를 목록 맨 위로 모읍니다.
     innerHTML 로 다시 그리면 그림 383장을 새로 받아 깜빡이므로, 이미 있는 칸 노드를
     옮기기만 합니다. 그룹 안에서는 원래 순서(data-i: 카톡(사이즈축소) → 카톡(원본) → 크레용 → …)를 지킵니다. */
  function sortGrid() {
    const grid = $('#emoGrid');
    if (!grid) return;
    const figs = $$('figure.emo', grid);
    if (figs.length < 2) return;
    const want = figs.slice().sort(function (a, b) {
      const ua = a.classList.contains('emo--used') ? 0 : 1;
      const ub = b.classList.contains('emo--used') ? 0 : 1;
      if (ua !== ub) return ua - ub;
      return (parseInt(a.dataset.i, 10) || 0) - (parseInt(b.dataset.i, 10) || 0);
    });
    let same = true;
    for (let i = 0; i < figs.length; i++) { if (want[i] !== figs[i]) { same = false; break; } }
    if (same) return;
    const frag = document.createDocumentFragment();
    want.forEach(function (fig) { frag.appendChild(fig); });
    grid.appendChild(frag);
  }

  function refreshUsedView() { paintUsedState(); paintBorderState(); sortGrid(); }

  /* ── Firebase 쓰기 : 바뀐 한 항목만 PATCH (다른 폰 항목을 덮지 않음) ── */
  function queueUsed(path, on) {
    usedPending[path] = !!on;
    flushUsed();
  }
  function flushUsed() {
    if (usedFlushing) return;
    const paths = Object.keys(usedPending);
    if (!paths.length) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const body = {};
    paths.forEach(function (p) { body[usedKey(p)] = usedPending[p]; });
    usedFlushing = true;
    fetch(EMO_FB + '.json', {
      method: 'PATCH', cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      paths.forEach(function (p) {
        if (usedPending[p] === body[usedKey(p)]) delete usedPending[p];
      });
      usedFlushing = false;
      if (Object.keys(usedPending).length) flushUsed();
    }).catch(function () {
      usedFlushing = false;
      if (usedFlushTimer) clearTimeout(usedFlushTimer);
      usedFlushTimer = setTimeout(flushUsed, 6000);
    });
  }

  function setUsed(path, on) {
    used[path] = !!on;
    writeUsed();
    queueUsed(path, !!on);
    refreshUsedView();
  }

  /* ── 서버 값 반영 ──
     Firebase 는 바뀐 항목만 patch(path "/", data:{바뀐 키만}) 로 보냅니다. 그것을 전체 상태로
     착각해 갈아치우면 다른 체크가 통째로 사라집니다(예전 깜빡임의 원인).
     그래서 언제나 '병합'만 합니다.  · 서버에 없는 항목은 지우지 않음(이 폰에서 켠 체크 보존)
                                  · 아직 못 올린 이 폰 변경(usedPending)이 항상 이김 */
  function applyUsedRemote(data) {
    if (!data || typeof data !== 'object') return;
    const next = {};
    Object.keys(used).forEach(function (p) { next[p] = used[p]; });
    let changed = false;
    Object.keys(data).forEach(function (k) {
      const p = usedPathOf(k);
      if (!p) return;
      const v = data[k];
      if (v !== true && v !== false) return;
      if (next[p] !== v) { next[p] = v; changed = true; }
    });
    Object.keys(usedPending).forEach(function (p) {
      if (next[p] !== usedPending[p]) { next[p] = usedPending[p]; changed = true; }
    });
    if (!changed) return;          /* 바뀐 게 없으면 다시 그리지 않음 → 깜빡임 없음 */
    used = next;
    writeUsed();
    refreshUsedView();
  }

  /* 먼저 한 번 받아 오고, 비어 있으면 이 폰에 있던 체크를 올립니다 (기존 사용자 데이터 보존) */
  function syncUsed() {
    fetch(EMO_FB + '.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then(function (data) {
      if (data && typeof data === 'object') {
        applyUsedRemote(data);
        const up = {};
        Object.keys(used).forEach(function (p) {
          if (used[p] === true && !(usedKey(p) in data)) up[usedKey(p)] = true;
        });
        if (Object.keys(up).length) {
          fetch(EMO_FB + '.json', {
            method: 'PATCH', cache: 'no-store',
            headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(up)
          }).catch(function () {});
        }
      } else {
        /* 서버에 아직 아무것도 없음 → 이 폰에 체크된 항목을 올린다 */
        const first = {};
        Object.keys(used).forEach(function (p) { if (used[p] === true) first[usedKey(p)] = true; });
        if (!Object.keys(first).length) return;
        return fetch(EMO_FB + '.json', {
          method: 'PATCH', cache: 'no-store',
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(first)
        }).catch(function () {});
      }
    }).catch(function () {}).then(connectUsed);
  }

  /* ── 실시간 구독 (REST 스트리밍) + 25초 폴링 안전망 ── */
  function onUsedEvent(kind, ev) {
    let msg;
    try { msg = JSON.parse(ev.data); } catch (e) { return; }
    const p = String(msg.path == null ? '/' : msg.path);
    if (p === '/' || p === '') {
      /* put(전체 상태)이든 patch(바뀐 항목만)이든 병합으로 반영합니다 */
      if (kind === 'put' || kind === 'patch') applyUsedRemote(msg.data);
      return;
    }
    const key = p.replace(/^\//, '');
    const path = usedPathOf(key);
    if (!path) return;
    if (msg.data === true) used[path] = true;
    else if (msg.data === false) used[path] = false;
    else return;                    /* null 은 무시 — 체크가 잠깐 풀리는 일을 막습니다 */
    if (usedPending[path] !== undefined) used[path] = usedPending[path];
    writeUsed();
    refreshUsedView();
  }

  function startUsedPoll() {
    if (usedPollTimer) return;
    usedPollTimer = setInterval(function () {
      if (document.hidden) return;
      fetch(EMO_FB + '.json', { cache: 'no-store' }).then(function (r) {
        return r.ok ? r.json() : null;
      }).then(function (d) { if (d && typeof d === 'object') applyUsedRemote(d); }).catch(function () {});
    }, 25000);
  }
  function stopUsedPoll() {
    if (usedPollTimer) { clearInterval(usedPollTimer); usedPollTimer = null; }
  }

  function connectUsed() {
    if (usedEsTimer) { clearTimeout(usedEsTimer); usedEsTimer = null; }
    if (typeof EventSource === 'undefined') { startUsedPoll(); return; }
    if (usedEs) { try { usedEs.close(); } catch (e) {} usedEs = null; }
    try { usedEs = new EventSource(EMO_FB + '.json'); } catch (e) { startUsedPoll(); return; }
    usedEs.onopen = function () { usedEsRetry = 0; stopUsedPoll(); };
    usedEs.addEventListener('put', function (e) { onUsedEvent('put', e); });
    usedEs.addEventListener('patch', function (e) { onUsedEvent('patch', e); });
    usedEs.addEventListener('keep-alive', function () {});
    usedEs.addEventListener('cancel', function () { startUsedPoll(); });
    usedEs.onerror = function () {
      try { usedEs.close(); } catch (e) {}
      usedEs = null;
      startUsedPoll();
      usedEsRetry = Math.min(usedEsRetry + 1, 6);
      usedEsTimer = setTimeout(connectUsed, 1500 * Math.pow(1.7, usedEsRetry));
    };
  }

  /* ───────── 테두리 설정 : 그림별 테두리 여부·색상 (임티 제작 여부와 같은 방식) ─────────
     border[그림경로] = '#F5C518' 같은 색상 → 그 색 테두리
     border[그림경로] = 'none'    → 테두리 없음 (카테고리 노란 테두리도 가림)
     없으면 기본 동작 (카톡(사이즈축소)는 노란 테두리, 나머지는 테두리 없음) */
  let border = {};
  const borderPending = {};
  let borderFlushing = false, borderFlushTimer = null;
  let borderEs = null, borderEsRetry = 0, borderEsTimer = null, borderPollTimer = null;

  function borderKey(path) { return usedKey(path); }
  function borderPathOf(key) { return usedPathOf(key); }
  function borderVal(path) {
    const v = border[path];
    if (v === 'none' || (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v))) return v;
    return null;
  }
  function writeBorder() {
    try { localStorage.setItem(EMO_BORDER, JSON.stringify(border)); } catch (e) {}
  }
  function loadBorderLocal() {
    try {
      const v = JSON.parse(localStorage.getItem(EMO_BORDER) || '{}');
      if (v && typeof v === 'object') {
        Object.keys(v).forEach(function (p) {
          if (v[p] === 'none' || (typeof v[p] === 'string' && /^#[0-9a-fA-F]{6}$/.test(v[p]))) border[p] = v[p];
        });
      }
    } catch (e) {}
  }
  /* 목록 칸에 테두리 설정을 입힙니다 (다시 그리지 않음) */
  function paintBorderState() {
    const grid = $('#emoGrid');
    if (!grid) return;
    $$('figure.emo', grid).forEach(function (fig) {
      const hit = fig.querySelector('.emo__hit');
      const i = parseInt(fig.dataset.i != null ? fig.dataset.i : (hit ? hit.dataset.i : ''), 10) || 0;
      const it = state.list[i];
      if (!it) return;
      const v = borderVal(it.path);
      fig.classList.toggle('emo--border-custom', !!v && v !== 'none');
      fig.classList.toggle('emo--border-none', v === 'none');
      if (v && v !== 'none') fig.style.borderColor = v;
      else fig.style.borderColor = '';
    });
  }
  function refreshBorderView() { paintBorderState(); }

  function queueBorder(path, value) {
    borderPending[path] = value;
    flushBorder();
  }
  function flushBorder() {
    if (borderFlushing) return;
    const paths = Object.keys(borderPending);
    if (!paths.length) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const body = {};
    paths.forEach(function (p) { body[borderKey(p)] = borderPending[p]; });
    borderFlushing = true;
    fetch(EMO_BORDER_FB + '.json', {
      method: 'PATCH', cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      paths.forEach(function (p) {
        if (borderPending[p] === body[borderKey(p)]) delete borderPending[p];
      });
      borderFlushing = false;
      if (Object.keys(borderPending).length) flushBorder();
    }).catch(function () {
      borderFlushing = false;
      if (borderFlushTimer) clearTimeout(borderFlushTimer);
      borderFlushTimer = setTimeout(flushBorder, 6000);
    });
  }
  function setBorder(path, value) {
    if (value === null || value === undefined || value === '') delete border[path];
    else border[path] = value;
    writeBorder();
    queueBorder(path, value === null || value === undefined || value === '' ? null : value);
    refreshBorderView();
  }
  function applyBorderRemote(data) {
    if (!data || typeof data !== 'object') return;
    const next = {};
    Object.keys(border).forEach(function (p) { next[p] = border[p]; });
    let changed = false;
    Object.keys(data).forEach(function (k) {
      const p = borderPathOf(k);
      if (!p) return;
      const v = data[k];
      if (v === null) { if (next[p] !== undefined) { delete next[p]; changed = true; } return; }
      if (v !== 'none' && !(typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v))) return;
      if (next[p] !== v) { next[p] = v; changed = true; }
    });
    Object.keys(borderPending).forEach(function (p) {
      const pv = borderPending[p];
      if (pv === null || pv === undefined || pv === '') { if (next[p] !== undefined) { delete next[p]; changed = true; } }
      else if (next[p] !== pv) { next[p] = pv; changed = true; }
    });
    if (!changed) return;
    border = next;
    writeBorder();
    refreshBorderView();
  }
  function syncBorder() {
    fetch(EMO_BORDER_FB + '.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then(function (data) {
      if (data && typeof data === 'object') {
        applyBorderRemote(data);
        const up = {};
        Object.keys(border).forEach(function (p) {
          if (!(borderKey(p) in data)) up[borderKey(p)] = border[p];
        });
        if (Object.keys(up).length) {
          fetch(EMO_BORDER_FB + '.json', {
            method: 'PATCH', cache: 'no-store',
            headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(up)
          }).catch(function () {});
        }
      }
    }).catch(function () {}).then(connectBorder);
  }
  function onBorderEvent(kind, ev) {
    let msg;
    try { msg = JSON.parse(ev.data); } catch (e) { return; }
    const p = String(msg.path == null ? '/' : msg.path);
    if (p === '/' || p === '') {
      if (kind === 'put' || kind === 'patch') applyBorderRemote(msg.data);
      return;
    }
    const key = p.replace(/^\//, '');
    const path = borderPathOf(key);
    if (!path) return;
    if (msg.data === null) delete border[path];
    else if (msg.data === 'none' || (typeof msg.data === 'string' && /^#[0-9a-fA-F]{6}$/.test(msg.data))) border[path] = msg.data;
    else return;
    if (borderPending[path] !== undefined) {
      const pv = borderPending[path];
      if (pv === null || pv === undefined || pv === '') delete border[path];
      else border[path] = pv;
    }
    writeBorder();
    refreshBorderView();
  }
  function startBorderPoll() {
    if (borderPollTimer) return;
    borderPollTimer = setInterval(function () {
      if (document.hidden) return;
      fetch(EMO_BORDER_FB + '.json', { cache: 'no-store' }).then(function (r) {
        return r.ok ? r.json() : null;
      }).then(function (d) { if (d && typeof d === 'object') applyBorderRemote(d); }).catch(function () {});
    }, 25000);
  }
  function connectBorder() {
    if (borderEsTimer) { clearTimeout(borderEsTimer); borderEsTimer = null; }
    if (typeof EventSource === 'undefined') { startBorderPoll(); return; }
    if (borderEs) { try { borderEs.close(); } catch (e) {} borderEs = null; }
    try { borderEs = new EventSource(EMO_BORDER_FB + '.json'); } catch (e) { startBorderPoll(); return; }
    borderEs.onopen = function () { borderEsRetry = 0; };
    borderEs.addEventListener('put', function (e) { onBorderEvent('put', e); });
    borderEs.addEventListener('patch', function (e) { onBorderEvent('patch', e); });
    borderEs.addEventListener('keep-alive', function () {});
    borderEs.addEventListener('cancel', function () { startBorderPoll(); });
    borderEs.onerror = function () {
      try { borderEs.close(); } catch (e) {}
      borderEs = null;
      startBorderPoll();
      borderEsRetry = Math.min(borderEsRetry + 1, 6);
      borderEsTimer = setTimeout(connectBorder, 1500 * Math.pow(1.7, borderEsRetry));
    };
  }

  /* 삭제 모드: 켜져 있으면 목록 칸마다 삭제 선택(×) 버튼이 뜹니다 */
  let adminDelMode = false;
  const delSel = new Set();

  let loadingPromise = null;
  function loadEmoticons() {
    if (loadingPromise) return loadingPromise;
    loadingPromise = (async function () {
      try {
        const res = await fetch(EMO_MANIFEST, { cache: 'no-cache' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const json = await res.json();
        syncCatsFromManifest(json.categories);
        const list = pickEmoticons(json.files);
        if (!list.length) throw new Error('empty');
        state.list = list;
        state.error = false;
        writeCache(list);
      } catch (e) {
        if (!state.list.length) state.error = true;
      }
      state.loading = false;
      paint(true);
      return state.list;
    })();
    return loadingPromise;
  }

  /* ───────── 세기 ───────── */
  /* 크레용은 따로 칩이 없는 묶음(poses_100·sticker·base)이라, 어느 전용 칩에도 안 속한 것을 셉니다.
     관리 메뉴로 추가된 카테고리는 화면용 id와 정확히 일치하는 것만 셉니다. */
  function isSpecialCat(c) {
    return c === '3d' || c === 'muse' || c === 'kakao' || c === 'kakao-submit' || c === 'kakao-orig' || c === 'kakao-final-submit' || c === 'kakao-final-orig';
  }
  function emoCount(cat) {
    const l = state.list;
    if (cat === 'all') return l.length;
    if (cat === 'crayon') return l.filter(function (it) { return !isSpecialCat(it.cat); }).length;
    return l.filter(function (it) { return it.cat === cat; }).length;
  }

  function emoMatch(it, f) {
    if (!f || f === 'all') return true;
    if (f === 'crayon') return !isSpecialCat(it.cat);
    return it.cat === f;
  }

  function paintStats() {
    const all = $('#emoNum'), crayon = $('#crayonNum'), d3 = $('#d3Num');
    if (!state.list.length) return;
    if (all) all.textContent = state.list.length;
    if (crayon) crayon.textContent = emoCount('crayon');
    if (d3) d3.textContent = emoCount('3d');
  }

  /* ───────── 화면 ───────── */
  /* 그리는 순서: 임티로 만든 것(회색 테두리)이 먼저, 그 안에서는 기존 순서 그대로
     (카톡최종(사이즈축소) → 카톡최종(원본) → 카톡(사이즈축소) → 카톡(원본) → 크레용 → Muse → 카톡 샘플 → 3D, 그리고 경로 숫자 순) */
  function shownIndexes() {
    const f = state.filter;
    const idx = [];
    state.list.forEach(function (it, i) { if (emoMatch(it, f)) idx.push(i); });
    idx.sort(function (a, b) {
      const ua = isUsed(state.list[a].path) ? 0 : 1;
      const ub = isUsed(state.list[b].path) ? 0 : 1;
      if (ua !== ub) return ua - ub;
      return a - b;
    });
    return idx;
  }

  function emoGridHtml() {
    const f = state.filter;
    const order = shownIndexes();
    if (!order.length) {
      return '<p class="empty">' + (f === '3d'
        ? '3D 이모티콘은 아직 준비 중이에요.<br>올라오면 여기에 바로 나타나요.'
        : '보여 줄 이모티콘이 없어요.') + '</p>';
    }
    let h = '<div class="emogrid" id="emoGrid">';
    order.forEach(function (i) {
      const it = state.list[i];
      const label = it.title || it.file;
      const bv = borderVal(it.path);
      const bCls = bv ? (bv === 'none' ? ' emo--border-none' : ' emo--border-custom') : '';
      const bStyle = (bv && bv !== 'none') ? ' style="border-color:' + bv + '"' : '';
      h += '<figure class="emo' + (it.cat === 'kakao-submit' ? ' emo--kakao-submit' : '') + (isUsed(it.path) ? ' emo--used' : '') + bCls + (adminDelMode && delSel.has(it.path) ? ' emo--del-sel' : '') + '" data-i="' + i + '"' + bStyle + '">' +
        '<button class="emo__hit" type="button" data-act="emobig" data-i="' + i + '" aria-label="' + esc(label) + ' 크게 보기">' +
          '<img class="emo__img" src="' + esc(it.url) + '" alt="' + esc(label) + '" width="256" height="256" loading="lazy" decoding="async">' +
        '</button>' +
        (adminDelMode ? '<button class="emo__del" type="button" data-act="emodelsel" data-i="' + i + '" aria-label="' + esc(label) + ' 삭제 선택">' + (delSel.has(it.path) ? '✓' : '×') + '</button>' : '') +
        '<button class="emo__save" type="button" data-act="emosave" data-i="' + i + '" aria-label="' + esc(label) + ' 저장">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v10M8 10.5l4 4 4-4"/><path d="M5 18.5h14"/></svg>' +
        '</button>' +
      '</figure>';
    });
    h += '</div>';
    return h;
  }

  function render() {
    let h = '<div class="intro">토실이 이모티콘 <b>' + (state.list.length || '498') + '개</b>를 한곳에 모았어요. ' +
      '그림을 누르면 크게 볼 수 있고, 칸 오른쪽 아래 <b>↓</b>로 바로 저장됩니다. ' +
      '위의 <b>저장</b> 버튼을 누르면 지금 보이는 종류만 ZIP 파일 하나로 받아요.</div>';

    if (state.loading && !state.list.length) return h + '<p class="empty">이모티콘 목록을 불러오는 중…</p>';

    if (state.error || !state.list.length) {
      return h + '<p class="empty">이모티콘 목록을 불러오지 못했어요.<br>인터넷 연결을 확인하고 다시 시도해 주세요.</p>' +
        '<button class="emozip" type="button" data-act="emoreload">다시 불러오기</button>';
    }

    const shown = shownIndexes();
    const catName = (state.filter === 'all') ? '' : ((EMO_CATS.filter(function (c) { return c.id === state.filter; })[0] || {}).name || '');
    const zipLabel = (state.filter === 'all') ? '전체 저장' : catName + ' 저장';
    const mb = Math.round(shown.reduce(function (s, i) { return s + (state.list[i].bytes || 0); }, 0) / 1048576);
    h += '<div class="emotools">' +
      '<button class="emozip" type="button" data-act="emozip" id="emoZipBtn">' +
        '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v11M7 9.5l5 5 5-5"/><path d="M4.5 17.5v2.2h15v-2.2"/></svg>' +
        esc(zipLabel) + ' <span class="emozip__n">' + shown.length + '</span></button>' +
      '<button class="emozip emozip--admin" type="button" data-act="emoadmin">⚙️ 관리</button>' +
      '<span class="emozip__size">ZIP 하나로<br>약 ' + (mb || 1) + 'MB</span>' +
    '</div>';

    h += '<div class="emoprog" id="emoProg" hidden><span class="emoprog__bar"><i class="emoprog__fill" id="emoProgFill"></i></span>' +
      '<span class="emoprog__txt" id="emoProgTxt"></span></div>';

    h += '<div class="groupnav emochips" role="group" aria-label="이모티콘 종류">' + EMO_CATS.map(function (c) {
      const n = emoCount(c.id);
      const off = (c.id === '3d' && !n);
      return '<button class="echip' + (state.filter === c.id ? ' is-on' : '') + '" type="button" data-efilter="' + c.id + '"' +
        (off ? ' disabled aria-disabled="true"' : '') + '>' + esc(c.name) + ' ' + n + '</button>';
    }).join('') + '</div>';

    h += emoGridHtml();
    h += '<p class="foot__note">토실이는 강도완 님 가족의 개인 캐릭터예요. 가족 사이트·스티커·게임에 자유롭게 써 주세요.</p>';
    return h;
  }

  /* 같은 내용이면 다시 그리지 않습니다 — 시작할 때 manifest 를 새로 받은 뒤 보드를 통째로
     다시 그려 그림이 잠깐 비는 일(깜빡임)을 막습니다. */
  let lastRenderKey = '';
  function renderKey() {
    return state.filter + '|' + state.list.length + '|' +
      (state.error ? 'E' : '') + (state.loading ? 'L' : '') + '|' +
      (state.list[0] ? state.list[0].path : '') + '|' +
      (state.list[state.list.length - 1] ? state.list[state.list.length - 1].path : '');
  }

  function paint(keepScroll, force) {
    const board = $('#board');
    if (!board) return;
    const key = renderKey();
    if (!force && key === lastRenderKey && $('#emoGrid', board)) {
      refreshUsedView();
      return;
    }
    const y = window.scrollY;
    board.innerHTML = render();
    lastRenderKey = key;
    paintStats();
    if (keepScroll) window.scrollTo({ top: y, behavior: 'auto' });
  }

  /* ───────── 크게 보기 + 저장 모달 ───────── */
  function openEmo(i) {
    const it = state.list[i];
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
      '<label class="emodal__used"><input class="emodal__usedcheck" type="checkbox" data-used-check data-i="' + i + '"' + (isUsed(it.path) ? ' checked' : '') + '> <span>임티로 만들었어요</span></label>' +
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
    const it = state.list[i];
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

  /* ───────── ZIP 만들기 (압축 없이 담기) ───────── */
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
    const shown = shownIndexes();
    if (!shown.length) return;
    const list = shown.map(function (i) { return state.list[i]; });
    const catName = (state.filter === 'all') ? '이모티콘' : ((EMO_CATS.filter(function (c) { return c.id === state.filter; })[0] || {}).name || '이모티콘');
    const zipLabel = (state.filter === 'all') ? '전체 저장' : catName + ' 저장';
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
      triggerDownload(blob, '토실이-' + catName + '-' + got.length + '개.zip');
      if (txt) txt.textContent = 'ZIP 저장 완료 · ' + got.length + '개' + (failed ? ' · ' + failed + '개 실패' : '');
      toast(catName + ' ' + got.length + '개를 ZIP 하나로 저장했어요');
      setTimeout(function () { const p = $('#emoProg'); if (p) p.hidden = true; }, 4200);
    } catch (e) {
      if (txt) txt.textContent = zipLabel + '에 실패했어요 · 잠시 뒤 다시 시도해 주세요';
      toast(zipLabel + '에 실패했어요 · 잠시 뒤 다시 시도해 주세요');
    }

    zipBusy = false;
    const b2 = $('#emoZipBtn');
    if (b2) b2.disabled = false;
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

  /* ───────── 관리 메뉴 : 카테고리 추가 · 직접 등록·삭제 · 테두리 설정 ───────── */
  function ghToken() {
    try { return (localStorage.getItem(EMO_GH_TOKEN_KEY) || '').trim(); } catch (e) { return ''; }
  }
  function ghSaveToken(t) {
    try { localStorage.setItem(EMO_GH_TOKEN_KEY, t); } catch (e) {}
  }
  function ghClearToken() {
    try { localStorage.removeItem(EMO_GH_TOKEN_KEY); } catch (e) {}
  }
  async function ghReq(method, path, body) {
    const token = ghToken();
    if (!token) throw new Error('no-token');
    const res = await fetch(EMO_GH_API + encodeURIComponent(path).replace(/%2F/g, '/'), {
      method: method,
      headers: { 'Authorization': 'Bearer ' + token, 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      let msg = 'HTTP ' + res.status;
      try { const j = await res.json(); if (j && j.message) msg = j.message; } catch (e) {}
      throw new Error(msg);
    }
    return res.json();
  }
  function fileToBase64(file) {
    return new Promise(function (resolve, reject) {
      const r = new FileReader();
      r.onload = function () { resolve(String(r.result).split(',')[1] || ''); };
      r.onerror = function () { reject(new Error('read-fail')); };
      r.readAsDataURL(file);
    });
  }
  function imgSize(file) {
    return new Promise(function (resolve) {
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = function () { const s = { w: im.naturalWidth || 0, h: im.naturalHeight || 0 }; URL.revokeObjectURL(url); resolve(s); };
      im.onerror = function () { URL.revokeObjectURL(url); resolve({ w: 0, h: 0 }); };
      im.src = url;
    });
  }
  async function getManifestForEdit() {
    const m = await ghReq('GET', 'assets/tosili/manifest.json');
    if (!m || !m.content) throw new Error('manifest-missing');
    const text = decodeURIComponent(escape(atob(String(m.content).replace(/\n/g, ''))));
    return { sha: m.sha, json: JSON.parse(text) };
  }
  function b64encode(str) {
    return btoa(unescape(encodeURIComponent(str)));
  }
  async function putManifest(json, sha) {
    const body = { message: '이모티콘 관리: manifest 업데이트', content: b64encode(JSON.stringify(json, null, 3) + '\n') };
    if (sha) body.sha = sha;
    return ghReq('PUT', 'assets/tosili/manifest.json', body);
  }
  function reloadAfterAdmin(note) {
    try { localStorage.removeItem(EMO_STORE); } catch (e) {}
    state.loading = true;
    loadingPromise = null;
    paint(true, true);
    loadEmoticons();
    if (note) toast(note);
  }
  function adminCatFolder(catId) {
    /* 화면용 id(예: kakao-final2) → manifest 폴더(예: poses-kakao-final2/) */
    const entry = Object.keys(manifestCats).filter(function (k) { return catIdFromKey(k) === catId; })[0];
    if (entry && manifestCats[entry] && manifestCats[entry].path) return String(manifestCats[entry].path).replace(/\/$/, '');
    const map = { 'kakao-final-submit': 'poses-kakao-final-submit', 'kakao-final-orig': 'poses-kakao-final-orig', 'kakao-submit': 'poses-kakao-submit', 'kakao-orig': 'poses-kakao-orig', 'kakao': 'poses-kakao', 'muse': 'poses-muse', '3d': '3d-poses-100', 'crayon': 'poses-100' };
    return map[catId] || ('poses-' + catId);
  }
  function adminCatKey(catId) {
    const entry = Object.keys(manifestCats).filter(function (k) { return catIdFromKey(k) === catId; })[0];
    if (entry) return entry;
    const map = { 'kakao-final-submit': 'poses_kakao_final_submit', 'kakao-final-orig': 'poses_kakao_final_orig', 'kakao-submit': 'poses_kakao_submit', 'kakao-orig': 'poses_kakao_orig', 'kakao': 'poses_kakao', 'muse': 'poses_muse', '3d': '3d_poses_100', 'crayon': 'poses_100' };
    return map[catId] || ('poses_' + catId.replace(/-/g, '_'));
  }
  function nextNumberForCat(catId) {
    const folder = adminCatFolder(catId);
    let max = 0;
    state.list.forEach(function (it) {
      if (it.cat !== catId) return;
      const m = String(it.file || '').match(/^(\d+)\./);
      if (m) max = Math.max(max, parseInt(m[1], 10) || 0);
    });
    /* manifest 에만 있고 목록에 아직 안 뜬 번호도 피합니다 */
    Object.keys(manifestCats).forEach(function () {});
    return max + 1;
  }
  function adminStatus(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text || '';
  }

  async function adminAddCategory() {
    const nameEl = document.getElementById('adminCatName');
    const folderEl = document.getElementById('adminCatFolder');
    const name = nameEl ? nameEl.value.trim() : '';
    const folder = folderEl ? folderEl.value.trim().replace(/\/+$/, '') : '';
    if (!name) { adminStatus('adminCatStatus', '카테고리 이름을 적어 주세요'); return; }
    if (!/^[a-z0-9][a-z0-9-]*$/.test(folder)) { adminStatus('adminCatStatus', '폴더는 영문 소문자·숫자·- 로 적어 주세요 (예: poses-kakao-final2)'); return; }
    if (!ghToken()) { adminStatus('adminCatStatus', '먼저 위에서 GitHub 토큰을 저장해 주세요'); return; }
    adminStatus('adminCatStatus', '추가하는 중…');
    try {
      const key = 'poses_' + folder.replace(/^poses-/, '').replace(/-/g, '_');
      const { sha, json } = await getManifestForEdit();
      if (json.categories[key]) { adminStatus('adminCatStatus', '이미 있는 카테고리예요'); return; }
      json.categories[key] = { path: folder + '/', count: 0, description: name + ' (관리 메뉴에서 추가)', label: name };
      json.version = (Number(json.version) || 0) + 1;
      json.updated = new Date().toISOString().slice(0, 10);
      await putManifest(json, sha);
      /* 빈 폴더는 GitHub 에 안 남으니 .gitkeep 을 둡니다 */
      await ghReq('PUT', 'assets/tosili/' + folder + '/.gitkeep', { message: '이모티콘 관리: 카테고리 ' + name + ' 추가', content: b64encode('') });
      manifestCats[key] = json.categories[key];
      syncCatsFromManifest(json.categories);
      adminStatus('adminCatStatus', '‘' + name + '’ 카테고리를 만들었어요 · 칩이 생겼어요');
      reloadAfterAdmin('카테고리 ‘' + name + '’를 추가했어요');
    } catch (e) {
      adminStatus('adminCatStatus', '실패했어요 · ' + (e && e.message ? e.message : '다시 시도해 주세요'));
    }
  }

  async function adminUpload() {
    const catEl = document.getElementById('adminUpCat');
    const fileEl = document.getElementById('adminUpFiles');
    const catId = catEl ? catEl.value : '';
    const files = fileEl && fileEl.files ? Array.prototype.slice.call(fileEl.files) : [];
    if (!catId) { adminStatus('adminUpStatus', '카테고리를 골라 주세요'); return; }
    if (!files.length) { adminStatus('adminUpStatus', '올릴 그림 파일을 골라 주세요'); return; }
    if (!ghToken()) { adminStatus('adminUpStatus', '먼저 위에서 GitHub 토큰을 저장해 주세요'); return; }
    adminStatus('adminUpStatus', '올리는 중… 0 / ' + files.length);
    try {
      const folder = adminCatFolder(catId);
      const key = adminCatKey(catId);
      let num = nextNumberForCat(catId);
      const entries = [];
      for (let idx = 0; idx < files.length; idx++) {
        const f = files[idx];
        adminStatus('adminUpStatus', '올리는 중… ' + (idx + 1) + ' / ' + files.length + ' · ' + f.name);
        const b64 = await fileToBase64(f);
        const sz = await imgSize(f);
        const n = String(num).padStart(3, '0');
        const fname = n + '.png';
        await ghReq('PUT', 'assets/tosili/' + folder + '/' + fname, { message: '이모티콘 관리: ' + catId + ' ' + fname + ' 등록', content: b64 });
        const title = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || fname;
        entries.push({
          path: folder + '/' + fname,
          category: key,
          title: title,
          description: '관리 메뉴에서 등록',
          url: 'https://gangdo98.github.io/assets/tosili/' + folder + '/' + fname,
          width: sz.w || 360,
          height: sz.h || 360,
          bytes: f.size
        });
        num++;
      }
      adminStatus('adminUpStatus', '목록(manifest)에 적는 중…');
      const { sha, json } = await getManifestForEdit();
      json.files = json.files.concat(entries);
      if (json.categories[key]) json.categories[key].count = (Number(json.categories[key].count) || 0) + entries.length;
      json.count = (Number(json.count) || 0) + entries.length;
      json.version = (Number(json.version) || 0) + 1;
      json.updated = new Date().toISOString().slice(0, 10);
      await putManifest(json, sha);
      adminStatus('adminUpStatus', entries.length + '장을 등록했어요 · 목록을 새로고침합니다');
      if (fileEl) fileEl.value = '';
      const listEl = document.getElementById('adminUpList');
      if (listEl) listEl.textContent = '';
      reloadAfterAdmin(entries.length + '장을 등록했어요');
    } catch (e) {
      adminStatus('adminUpStatus', '실패했어요 · ' + (e && e.message ? e.message : '다시 시도해 주세요'));
    }
  }

  function toggleDelSel(i) {
    const it = state.list[i];
    if (!it) return;
    if (delSel.has(it.path)) delSel.delete(it.path);
    else delSel.add(it.path);
    paint(true, true);
    adminStatus('adminDelStatus', '선택 ' + delSel.size + '개');
  }
  function setDelMode(on) {
    adminDelMode = !!on;
    if (!adminDelMode) delSel.clear();
    paint(true, true);
    adminStatus('adminDelStatus', adminDelMode ? '삭제 모드 켜짐 · 칸의 ×를 눌러 고르세요 (선택 ' + delSel.size + '개)' : '삭제 모드 꺼짐');
  }

  async function adminDeleteSelected() {
    if (!delSel.size) { adminStatus('adminDelStatus', '지울 그림을 먼저 고르세요'); return; }
    if (!ghToken()) { adminStatus('adminDelStatus', '먼저 위에서 GitHub 토큰을 저장해 주세요'); return; }
    const paths = Array.prototype.slice.call(delSel);
    if (!window.confirm('선택한 ' + paths.length + '장을 저장소에서 지울까요? 되돌릴 수 없어요.')) return;
    adminStatus('adminDelStatus', '지우는 중… 0 / ' + paths.length);
    try {
      const byFolder = {};
      paths.forEach(function (p) { const f = p.split('/')[0]; (byFolder[f] = byFolder[f] || []).push(p); });
      const shaByPath = {};
      const folders = Object.keys(byFolder);
      for (let fi = 0; fi < folders.length; fi++) {
        const listing = await ghReq('GET', 'assets/tosili/' + folders[fi]);
        if (Array.isArray(listing)) listing.forEach(function (e) { if (e && e.path) shaByPath[e.path.replace(/^assets\/tosili\//, '')] = e.sha; });
      }
      for (let idx = 0; idx < paths.length; idx++) {
        const p = paths[idx];
        adminStatus('adminDelStatus', '지우는 중… ' + (idx + 1) + ' / ' + paths.length);
        const sha = shaByPath[p];
        if (sha) await ghReq('DELETE', 'assets/tosili/' + p, { message: '이모티콘 관리: ' + p + ' 삭제', sha: sha });
      }
      adminStatus('adminDelStatus', '목록(manifest)에서 빼는 중…');
      const { sha, json } = await getManifestForEdit();
      const removedCats = {};
      json.files = json.files.filter(function (f) {
        if (paths.indexOf(f.path) !== -1) { removedCats[f.category] = (removedCats[f.category] || 0) + 1; return false; }
        return true;
      });
      Object.keys(removedCats).forEach(function (k) {
        if (json.categories[k]) json.categories[k].count = Math.max(0, (Number(json.categories[k].count) || 0) - removedCats[k]);
      });
      json.count = Math.max(0, (Number(json.count) || 0) - paths.length);
      json.version = (Number(json.version) || 0) + 1;
      json.updated = new Date().toISOString().slice(0, 10);
      await putManifest(json, sha);
      const n = paths.length;
      delSel.clear();
      setDelMode(false);
      adminStatus('adminDelStatus', n + '장을 지웠어요 · 목록을 새로고침합니다');
      reloadAfterAdmin(n + '장을 지웠어요');
    } catch (e) {
      adminStatus('adminDelStatus', '실패했어요 · ' + (e && e.message ? e.message : '다시 시도해 주세요'));
    }
  }

  function adminApplyBorder() {
    const itemEl = document.getElementById('adminBorderItem');
    const colorEl = document.getElementById('adminBorderColor');
    const allCatEl = document.getElementById('adminBorderAllCat');
    const modeEl = document.querySelector('input[name="adminBorderMode"]:checked');
    const mode = modeEl ? modeEl.value : 'color';
    const color = colorEl ? colorEl.value : '#F5C518';
    const path = itemEl ? itemEl.value : '';
    if (!path) { adminStatus('adminBorderStatus', '그림을 먼저 골라 주세요'); return; }
    const it = state.list.filter(function (x) { return x.path === path; })[0];
    if (!it) { adminStatus('adminBorderStatus', '그림을 찾을 수 없어요'); return; }
    let value = null;
    if (mode === 'color') value = color;
    else if (mode === 'none') value = 'none';
    else value = null; /* 기본으로 되돌리기 */
    let targets = [it];
    if (allCatEl && allCatEl.checked) targets = state.list.filter(function (x) { return x.cat === it.cat; });
    targets.forEach(function (t) { setBorder(t.path, value); });
    const label = mode === 'color' ? color + ' 테두리' : (mode === 'none' ? '테두리 없음' : '기본 테두리');
    adminStatus('adminBorderStatus', targets.length + '장에 ' + label + '을 적용했어요 · 다른 폰에도 바로 보여요');
    toast(targets.length + '장에 테두리를 적용했어요');
  }

  function openAdmin() {
    closeAdmin();
    const el = document.createElement('div');
    el.className = 'emodal emodal--admin';
    el.id = 'adminModal';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', '이모티콘 관리');
    const catOpts = EMO_CATS.filter(function (c) { return c.id !== 'all' && c.id !== 'crayon'; }).map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.name) + ' (' + emoCount(c.id) + ')</option>';
    }).join('');
    const itemOpts = shownIndexes().map(function (i) {
      const it = state.list[i];
      return '<option value="' + esc(it.path) + '">' + esc((it.title || it.file) + ' · ' + it.path) + '</option>';
    }).join('');
    const swatches = ['#F5C518', '#9CA3AF', '#5BEEC8', '#F5B8BA', '#C8402F', '#7C3AED', '#2C2A24', '#FFFFFF'].map(function (c) {
      return '<button class="admin__swatch" type="button" data-swatch="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>';
    }).join('');
    el.innerHTML = '<div class="emodal__panel emodal__panel--admin">' +
      '<h2 class="admin__title">⚙️ 이모티콘 관리</h2>' +
      '<p class="admin__note">카테고리를 추가하고, 그림을 직접 등록·삭제하고, 테두리를 정합니다. 저장소에 쓰는 작업(1~4번)은 GitHub 토큰이 필요해요. 토큰은 이 기기에만 저장되고, 저장소에는 절대 올라가지 않아요.</p>' +

      '<section class="admin__sec"><h3>1 · GitHub 토큰</h3>' +
      '<p class="admin__desc">GitHub에서 토큰을 만들고 여기에 붙여넣으세요. <a href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noopener">토큰 만들기 (Fine-grained)</a> → 저장소 gangdo98.github.io 선택 → Contents: Read and write. 또는 <a href="https://github.com/settings/tokens" target="_blank" rel="noopener">Classic 토큰</a>은 public_repo 권한이면 됩니다.</p>' +
      '<input type="password" id="adminToken" class="admin__input" placeholder="ghp_... 또는 github_pat_..." autocomplete="off" value="' + esc(ghToken()) + '">' +
      '<div class="admin__row"><button class="admin__btn" type="button" data-admin="tokensave">토큰 저장</button>' +
      '<button class="admin__btn admin__btn--ghost" type="button" data-admin="tokenclear">토큰 지우기</button>' +
      '<span class="admin__status" id="adminTokenStatus">' + (ghToken() ? '토큰이 저장돼 있어요' : '토큰이 없어요') + '</span></div></section>' +

      '<section class="admin__sec"><h3>2 · 카테고리 추가</h3>' +
      '<label class="admin__label">이름<input id="adminCatName" class="admin__input" placeholder="예: 카톡최종2"></label>' +
      '<label class="admin__label">폴더<input id="adminCatFolder" class="admin__input" placeholder="예: poses-kakao-final2"></label>' +
      '<div class="admin__row"><button class="admin__btn" type="button" data-admin="catadd">카테고리 추가</button>' +
      '<span class="admin__status" id="adminCatStatus"></span></div></section>' +

      '<section class="admin__sec"><h3>3 · 이모티콘 등록</h3>' +
      '<label class="admin__label">카테고리<select id="adminUpCat" class="admin__select">' + catOpts + '</select></label>' +
      '<label class="admin__label">그림 파일 (PNG 여러 장)<input type="file" id="adminUpFiles" accept="image/png" multiple class="admin__input"></label>' +
      '<div class="admin__filelist" id="adminUpList"></div>' +
      '<div class="admin__row"><button class="admin__btn" type="button" data-admin="upload">선택한 그림 등록하기</button>' +
      '<span class="admin__status" id="adminUpStatus"></span></div>' +
      '<p class="admin__desc">파일은 카테고리 폴더에 001.png, 002.png… 순서로 이어서 붙습니다. 360×360 투명 PNG를 올리세요.</p></section>' +

      '<section class="admin__sec"><h3>4 · 이모티콘 삭제</h3>' +
      '<p class="admin__desc">삭제 모드를 켜면 목록 칸마다 × 버튼이 뜹니다. 고른 그림을 한 번에 지웁니다. 되돌릴 수 없어요.</p>' +
      '<div class="admin__row"><button class="admin__btn" type="button" data-admin="delmode">' + (adminDelMode ? '삭제 모드 끄기' : '삭제 모드 켜기') + '</button>' +
      '<span class="admin__status" id="adminDelStatus">선택 ' + delSel.size + '개</span>' +
      '<button class="admin__btn admin__btn--danger" type="button" data-admin="delete">선택한 그림 삭제</button></div></section>' +

      '<section class="admin__sec"><h3>5 · 테두리 설정</h3>' +
      '<p class="admin__desc">지금 목록에 보이는 노란 테두리(카톡 제출용)·회색 테두리(임티로 만든 것)처럼, 그림마다 테두리 여부와 색을 정합니다. 토큰 없이도 되고, 두 폰에 바로 동기화돼요.</p>' +
      '<label class="admin__label">그림<select id="adminBorderItem" class="admin__select">' + itemOpts + '</select></label>' +
      '<div class="admin__row">' +
      '<label class="admin__radio"><input type="radio" name="adminBorderMode" value="color" checked> 테두리 있음</label>' +
      '<label class="admin__radio"><input type="radio" name="adminBorderMode" value="none"> 테두리 없음</label>' +
      '<label class="admin__radio"><input type="radio" name="adminBorderMode" value="default"> 기본으로 되돌리기</label></div>' +
      '<div class="admin__row"><input type="color" id="adminBorderColor" value="#F5C518" class="admin__color">' + swatches + '</div>' +
      '<label class="admin__check"><input type="checkbox" id="adminBorderAllCat"> 이 카테고리 전체에 적용</label>' +
      '<div class="admin__row"><button class="admin__btn" type="button" data-admin="borderapply">테두리 적용</button>' +
      '<span class="admin__status" id="adminBorderStatus"></span></div></section>' +

      '<div class="emodal__acts"><button class="emodal__btn emodal__btn--close" type="button" data-admin="close">닫기</button></div>' +
    '</div>';
    el.addEventListener('click', function (e) {
      if (e.target === el) closeAdmin();
      const sw = e.target.closest('[data-swatch]');
      if (sw) {
        const c = document.getElementById('adminBorderColor');
        if (c) c.value = sw.dataset.swatch;
      }
      const btn = e.target.closest('[data-admin]');
      if (!btn) return;
      const a = btn.dataset.admin;
      if (a === 'close') closeAdmin();
      else if (a === 'tokensave') {
        const t = document.getElementById('adminToken');
        const v = t ? t.value.trim() : '';
        if (!v) { adminStatus('adminTokenStatus', '토큰을 붙여넣어 주세요'); return; }
        ghSaveToken(v);
        adminStatus('adminTokenStatus', '토큰을 저장했어요 · 이 기기에만 있어요');
        toast('토큰을 저장했어요');
      } else if (a === 'tokenclear') {
        ghClearToken();
        const t = document.getElementById('adminToken');
        if (t) t.value = '';
        adminStatus('adminTokenStatus', '토큰을 지웠어요');
      } else if (a === 'catadd') adminAddCategory();
      else if (a === 'upload') adminUpload();
      else if (a === 'delmode') { setDelMode(!adminDelMode); closeAdmin(); openAdmin(); }
      else if (a === 'delete') adminDeleteSelected();
      else if (a === 'borderapply') adminApplyBorder();
    });
    el.addEventListener('change', function (e) {
      const t = e.target;
      if (t && t.id === 'adminUpFiles') {
        const listEl = document.getElementById('adminUpList');
        if (!listEl) return;
        const files = t.files ? Array.prototype.slice.call(t.files) : [];
        const catEl = document.getElementById('adminUpCat');
        const catId = catEl ? catEl.value : '';
        let n = nextNumberForCat(catId);
        listEl.innerHTML = files.map(function (f) {
          return '<div class="admin__file">' + esc(f.name) + ' → ' + String(n++).padStart(3, '0') + '.png · ' + Math.round(f.size / 1024) + 'KB</div>';
        }).join('');
      }
    });
    document.body.appendChild(el);
    document.body.style.overflow = 'hidden';
  }
  function closeAdmin() {
    const el = $('#adminModal');
    if (el && el.parentNode) el.parentNode.removeChild(el);
    document.body.style.overflow = '';
  }

  /* ───────── 이벤트 ───────── */
  function wire() {
    /* 그림이 한 번에 안 받아지면(느린 회선·서비스 워커 첫 설치) 두 번까지 다시 받아요 */
    document.addEventListener('error', function (e) {
      const img = e.target;
      if (!img || img.tagName !== 'IMG' || !img.classList || !img.classList.contains('emo__img')) return;
      const tries = Number(img.dataset.retry || 0);
      if (tries >= 2) return;
      img.dataset.retry = String(tries + 1);
      const base = String(img.src || '').split('?')[0];
      if (!base) return;
      setTimeout(function () { img.src = base + '?r=' + (tries + 1); }, 400 * (tries + 1));
    }, true);

    document.addEventListener('click', function (e) {
      const chip = e.target.closest('.echip');
      if (chip) {
        if (chip.disabled) return;
        state.filter = chip.dataset.efilter || 'all';
        try { history.replaceState(null, '', state.filter === 'all' ? location.pathname + location.search : '#' + state.filter); } catch (err) {}
        paint(true);
        return;
      }

      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;

      if (act === 'emobig') { openEmo(parseInt(btn.dataset.i, 10) || 0); return; }
      if (act === 'emosave') { saveEmoticon(parseInt(btn.dataset.i, 10) || 0, btn); return; }
      if (act === 'emozip') { saveAllEmoticons(); return; }
      if (act === 'emoclose') { closeEmo(); return; }
      if (act === 'emoadmin') { openAdmin(); return; }
      if (act === 'emodelsel') { toggleDelSel(parseInt(btn.dataset.i, 10) || 0); return; }
      if (act === 'emoreload') {
        state.loading = true;
        state.error = false;
        loadingPromise = null;
        paint(true, true);
        loadEmoticons();
        return;
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' || e.key === 'Esc') { closeEmo(); closeAdmin(); }
    });

    /* 임티 제작 여부 체크박스 — 바꾸면 바로 저장하고 목록 테두리에 반영 */
    document.addEventListener('change', function (e) {
      const input = e.target;
      if (!input || input.type !== 'checkbox' || !input.hasAttribute('data-used-check')) return;
      const it = state.list[parseInt(input.dataset.i, 10) || 0];
      if (!it) return;
      setUsed(it.path, input.checked);
      toast(input.checked ? '사용 표시했어요 · 다른 폰에도 바로 보여요' : '사용 표시를 해제했어요');
    });

    window.addEventListener('online', function () { flushUsed(); connectUsed(); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      flushUsed();
      if (!usedEs) connectUsed();        /* 폰이 잠갔다 깬 뒤 스트림이 끊겨 있으면 다시 */
      refreshUsedView();
    });
    /* 뒤로 가기로 되살아난 화면(bfcache)에서도 체크 상태를 다시 맞춥니다 */
    window.addEventListener('pageshow', function (e) {
      if (!e.persisted) return;
      flushUsed();
      if (!usedEs) connectUsed();
      refreshUsedView();
    });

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
    const hash = (location.hash || '').replace('#', '').toLowerCase();
    state.filter = EMO_CATS.some(function (c) { return c.id === hash; }) ? hash : 'all';

    loadUsedLocal();
    loadBorderLocal();
    const cached = readCache();
    if (cached) { state.list = cached; state.loading = false; }

    paint(false);
    paintUsedState();
    paintBorderState();
    wire();
    loadEmoticons();
    syncUsed();
    syncBorder();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
