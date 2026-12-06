/* 토실이 이모티콘 — 단독 갤러리
   assets/tosili/manifest.json 의 파일 목록에서 이모티콘만 골라 보여 줍니다.
   · 칩으로 전체 · 카톡최종(사이즈축소) · 카톡최종(원본) · 크레용 · Muse · 카톡 샘플 · 카톡(사이즈축소) · 카톡(원본) · 3D 를 골라 보고
   · 그림을 누르면 크게 보기 모달, 칸 오른쪽 아래 ↓ 로 한 장 저장
   · 전체 저장을 누르면 ZIP 하나로 받아요 (압축 없이 담기)
   · ✍️ 글쓰기 — 내 그림을 여러 장 골라 카테고리·테두리 색을 정해 한 번에 등록
   · ＋ 카테고리 — 이름만 적으면 새 카테고리
   · ✏️ 편집 — 고른 이모티콘 삭제, 내가 만든 카테고리 삭제
   서버·계정 없이 정적 파일 + Firebase RTDB 만으로 동작합니다. */
(function () {
  'use strict';

  const EMO_MANIFEST = '../assets/tosili/manifest.json';
  const EMO_BASE = '../assets/tosili/';
  const EMO_STORE = 'tosil.emoticon.v1';
  const EMO_USED = 'tosil.emoticon.used.v1';  // 임티 제작 여부 (그림 경로 -> true / false)

  /* 두 폰이 같은 상태를 보도록 tosil-family RTDB 를 함께 씁니다.
     · budget/ · assets/order.js 와 같은 DB, 읽기·쓰기가 열린 tosil_story/home 아래 경로
     · 이 페이지 몫인 muse_emoticon_* 노드만 쓰고, 다른 데이터는 건드리지 않습니다
     · GitHub 토큰 없이 바로 반영됩니다 */
  const RTDB = 'https://tosil-family-default-rtdb.asia-southeast1.firebasedatabase.app/tosil_story/home/';
  const EMO_FB = RTDB + 'muse_emoticon_used';
  const EMO_CATS_FB = RTDB + 'muse_emoticon_cats';        // 내가 만든 카테고리  { label, createdAt } / 삭제 { d:1 }
  const EMO_CUSTOM_FB = RTDB + 'muse_emoticon_custom';    // 글쓰기로 올린 이모티콘 { cat, title, dataUrl, borderColor, createdAt } / 삭제 { d:1 }
  const EMO_DELETED_FB = RTDB + 'muse_emoticon_deleted';  // 지운 이모티콘 ID (정적 manifest 항목 경로 포함)

  const EMO_CATS_STORE = 'tosil.emoticon.cats.v1';
  const EMO_CUSTOM_STORE = 'tosil.emoticon.custom.v1';
  const EMO_DELETED_STORE = 'tosil.emoticon.deleted.v1';

  const BASE_CATS = [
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
  let EMO_CATS = BASE_CATS.slice();

  /* 글쓰기 모달의 테두리 색 — 없음 / 노랑 / 회색 / 민트 / 핑크 / 보라 (+ 직접 고르기) */
  const BORDER_COLORS = [
    { v: '', label: '없음', css: 'w__sw--none' },
    { v: '#F5C518', label: '노랑' },
    { v: '#9CA3AF', label: '회색' },
    { v: '#5BEEC8', label: '민트' },
    { v: '#F5B8BA', label: '핑크' },
    { v: '#7C3AED', label: '보라' }
  ];

  const state = {
    list: [],       // 화면에 보이는 전체 목록 (내가 올린 것 + manifest)
    staticItems: [],// manifest 에서 읽은 기본 목록
    filter: 'all',
    loading: true,
    error: false
  };

  /* 편집 모드 */
  let editMode = false;
  const editSel = new Set();     // 이모티콘 key (정적: 경로, 커스텀: c:<id>)

  /* 글쓰기 모달 상태 */
  let writeFiles = [];
  let writeThumbs = [];
  let writeBorder = '';
  let writeBusy = false;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ───────── RTDB 노드 공통 도구 (읽기·PATCH 쓰기·실시간 구독·폴링) ─────────
     값은 객체이고, 삭제는 키를 지우지 않고 { d: 1 } 로 남깁니다(다른 폰이 되살리지 않게). */
  function rtdbKey(path) {
    return encodeURIComponent(String(path)).replace(/\./g, '%2E');
  }

  function makeNode(url, storeKey) {
    return {
      url: url, storeKey: storeKey,
      data: {}, pending: {},
      flushing: false, flushTimer: null,
      es: null, retry: 0, esTimer: null, pollTimer: null,
      onChange: null
    };
  }

  const catsNode = makeNode(EMO_CATS_FB, EMO_CATS_STORE);
  const customNode = makeNode(EMO_CUSTOM_FB, EMO_CUSTOM_STORE);
  const deletedNode = makeNode(EMO_DELETED_FB, EMO_DELETED_STORE);

  function nodeLoadLocal(node) {
    try {
      const v = JSON.parse(localStorage.getItem(node.storeKey) || 'null');
      if (!v || typeof v !== 'object') return;
      Object.keys(v).forEach(function (k) {
        const it = v[k];
        if (it === true) node.data[k] = true;
        else if (it && typeof it === 'object') node.data[k] = it;
      });
    } catch (e) {}
  }
  function nodeSaveLocal(node) {
    try { localStorage.setItem(node.storeKey, JSON.stringify(node.data)); } catch (e) {}
  }
  function nodeVal(node, key) {
    const v = node.data[key];
    if (!v) return null;
    if (typeof v === 'object' && v.d === 1) return null;
    return v;
  }
  function sameVal(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    if ((a.d || 0) !== (b.d || 0)) return false;
    if (String(a.createdAt || '') !== String(b.createdAt || '')) return false;
    if (String(a.label || '') !== String(b.label || '')) return false;
    if (String(a.title || '') !== String(b.title || '')) return false;
    if (String(a.cat || '') !== String(b.cat || '')) return false;
    if (String(a.borderColor || '') !== String(b.borderColor || '')) return false;
    if (String(a.dataUrl || '').length !== String(b.dataUrl || '').length) return false;
    if (String(a.dataUrl || '') !== String(b.dataUrl || '')) return false;
    return true;
  }

  function nodeSet(node, key, val, opts) {
    const o = opts || {};
    node.data[key] = val;
    node.pending[key] = val;
    nodeSaveLocal(node);
    if (o.flush !== false) nodeFlush(node);
    if (o.notify !== false && typeof node.onChange === 'function') node.onChange();
  }

  function nodeFlush(node) {
    if (node.flushing) return;
    const keys = Object.keys(node.pending);
    if (!keys.length) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const body = {};
    keys.forEach(function (k) { body[k] = node.pending[k]; });
    node.flushing = true;
    fetch(node.url + '.json', {
      method: 'PATCH', cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      keys.forEach(function (k) { if (sameVal(node.pending[k], body[k])) delete node.pending[k]; });
      node.flushing = false;
      if (Object.keys(node.pending).length) nodeFlush(node);
    }).catch(function () {
      node.flushing = false;
      if (node.flushTimer) clearTimeout(node.flushTimer);
      node.flushTimer = setTimeout(function () { nodeFlush(node); }, 6000);
    });
  }

  function nodeApply(node, data) {
    if (!data || typeof data !== 'object') return;
    let changed = false;
    Object.keys(data).forEach(function (k) {
      const v = data[k];
      if (v === null) {
        if (node.data[k] !== undefined && !(node.data[k] && node.data[k].d === 1)) { node.data[k] = { d: 1 }; changed = true; }
        return;
      }
      if (v === true) {
        if (node.data[k] !== true) { node.data[k] = true; changed = true; }
        return;
      }
      if (typeof v !== 'object') return;
      if (sameVal(node.data[k], v)) return;
      node.data[k] = v; changed = true;
    });
    Object.keys(node.pending).forEach(function (k) {
      const pv = node.pending[k];
      if (!sameVal(node.data[k], pv)) { node.data[k] = pv; changed = true; }
    });
    if (!changed) return;
    nodeSaveLocal(node);
    if (typeof node.onChange === 'function') node.onChange();
  }

  function nodePollStart(node) {
    if (node.pollTimer) return;
    node.pollTimer = setInterval(function () {
      if (document.hidden) return;
      fetch(node.url + '.json', { cache: 'no-store' }).then(function (r) {
        return r.ok ? r.json() : null;
      }).then(function (d) { if (d && typeof d === 'object') nodeApply(node, d); }).catch(function () {});
    }, 25000);
  }
  function nodeConnect(node) {
    if (node.esTimer) { clearTimeout(node.esTimer); node.esTimer = null; }
    if (typeof EventSource === 'undefined') { nodePollStart(node); return; }
    if (node.es) { try { node.es.close(); } catch (e) {} node.es = null; }
    try { node.es = new EventSource(node.url + '.json'); } catch (e) { nodePollStart(node); return; }
    node.es.onopen = function () { node.retry = 0; };
    const onEvent = function (kind, ev) {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      const p = String(msg.path == null ? '/' : msg.path);
      if (p === '/' || p === '') { nodeApply(node, msg.data); return; }
      const key = p.replace(/^\//, '');
      const one = {};
      one[key] = msg.data;
      nodeApply(node, one);
    };
    node.es.addEventListener('put', function (e) { onEvent('put', e); });
    node.es.addEventListener('patch', function (e) { onEvent('patch', e); });
    node.es.addEventListener('keep-alive', function () {});
    node.es.addEventListener('cancel', function () { nodePollStart(node); });
    node.es.onerror = function () {
      try { node.es.close(); } catch (e) {}
      node.es = null;
      nodePollStart(node);
      node.retry = Math.min(node.retry + 1, 6);
      node.esTimer = setTimeout(function () { nodeConnect(node); }, 1500 * Math.pow(1.7, node.retry));
    };
  }
  function nodeSync(node) {
    fetch(node.url + '.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then(function (data) {
      if (data && typeof data === 'object') {
        nodeApply(node, data);
        /* 이 폰에만 있고 서버에는 없는 항목은 올려 둡니다 (기존 데이터 보존) */
        const up = {};
        Object.keys(node.data).forEach(function (k) {
          const v = node.data[k];
          if (v && typeof v === 'object' && v.d === 1) return;
          if (!(k in data)) up[k] = v;
        });
        if (Object.keys(up).length) {
          node.pending = Object.assign({}, node.pending, up);
          nodeFlush(node);
        }
      } else {
        const first = {};
        Object.keys(node.data).forEach(function (k) {
          const v = node.data[k];
          if (v && typeof v === 'object' && v.d === 1) return;
          first[k] = v;
        });
        if (Object.keys(first).length) {
          node.pending = Object.assign({}, node.pending, first);
          nodeFlush(node);
        }
      }
    }).catch(function () {}).then(function () { nodeConnect(node); });
  }

  /* ───────── 카테고리 · 커스텀 이모티콘 목록 ───────── */
  function catIsCustom(id) {
    const c = nodeVal(catsNode, id);
    return !!(c && c.label);
  }

  function rebuildCats() {
    const list = BASE_CATS.slice();
    Object.keys(catsNode.data).forEach(function (id) {
      const c = nodeVal(catsNode, id);
      if (!c || !c.label) return;
      list.push({ id: id, name: String(c.label), custom: true });
    });
    EMO_CATS = list;
    if (!EMO_CATS.some(function (c) { return c.id === state.filter; })) state.filter = 'all';
  }

  function catExists(id) {
    return EMO_CATS.some(function (c) { return c.id === id; });
  }

  function bytesOfDataUrl(d) {
    const s = String(d || '');
    const i = s.indexOf(',');
    if (i < 0) return 0;
    return Math.round((s.length - i - 1) * 0.75);
  }

  function safeTitle(s) {
    return String(s || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || '내 이모티콘';
  }

  function rebuildList() {
    const out = [];
    const zipUsed = {};

    /* 내가 올린 이모티콘 — 최근 것이 먼저 */
    const ids = Object.keys(customNode.data).filter(function (id) {
      const v = nodeVal(customNode, id);
      return !!(v && v.dataUrl);
    });
    ids.sort(function (a, b) {
      return (Number(nodeVal(customNode, b).createdAt) || 0) - (Number(nodeVal(customNode, a).createdAt) || 0);
    });
    ids.forEach(function (id) {
      const v = nodeVal(customNode, id);
      const cat = String(v.cat || 'poses_100');
      if (!catExists(cat)) return;                 // 카테고리가 지워졌으면 함께 숨김
      const title = safeTitle(v.title);
      let name = '글쓰기/' + title + '.png';
      let n = 2;
      while (zipUsed[name]) { name = '글쓰기/' + title + ' (' + (n++) + ').png'; }
      zipUsed[name] = 1;
      out.push({
        key: 'c:' + id,
        id: id,
        custom: true,
        path: name,
        zipName: name,
        url: String(v.dataUrl),
        title: title,
        cat: cat,
        bytes: bytesOfDataUrl(v.dataUrl),
        file: title + '.png',
        borderColor: String(v.borderColor || '') || null
      });
    });

    /* manifest 기본 목록 — 지운 것은 숨김 */
    state.staticItems.forEach(function (it) {
      /* 지운 항목은 {d:1} 자국으로 남으므로 '값이 있으면 지운 것'으로 봅니다 */
      if (deletedNode.data[rtdbKey(it.path)]) return;
      out.push(it);
    });
    state.list = out;
  }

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
        key: p,
        path: p,
        zipName: p,
        url: EMO_BASE + p,
        title: String(f.title || ''),
        cat: cat,
        bytes: Number(f.bytes || 0),
        file: p.split('/').pop(),
        custom: false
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
        if (it) fig.classList.toggle('emo--used', isUsed(it.key));
      });
    }
    const cb = $('.emodal__usedcheck');
    if (cb) {
      const it = state.list[parseInt(cb.dataset.i, 10) || 0];
      if (it) cb.checked = isUsed(it.key);
    }
  }

  /* 회색 테두리(임티로 만든 것)를 목록 맨 위로 모읍니다.
     innerHTML 로 다시 그리면 그림 수백 장을 새로 받아 깜빡이므로, 이미 있는 칸 노드를
     옮기기만 합니다. 그룹 안에서는 원래 순서(data-i)를 지킵니다. */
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

  function refreshUsedView() { paintUsedState(); sortGrid(); }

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
     착각해 갈아치우면 다른 체크가 통째로 사라집니다. 그래서 언제나 '병합'만 합니다.
     · 서버에 없는 항목은 지우지 않음(이 폰에서 켠 체크 보존)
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

  let loadingPromise = null;
  function loadEmoticons() {
    if (loadingPromise) return loadingPromise;
    loadingPromise = (async function () {
      try {
        const res = await fetch(EMO_MANIFEST, { cache: 'no-cache' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const json = await res.json();
        const list = pickEmoticons(json.files);
        if (!list.length) throw new Error('empty');
        state.staticItems = list;
        state.error = false;
        writeCache(list);
      } catch (e) {
        if (!state.staticItems.length) state.error = true;
      }
      rebuildList();
      state.loading = false;
      paint(true, true);
      return state.list;
    })();
    return loadingPromise;
  }

  /* ───────── 세기 ───────── */
  function isSpecialCat(c) {
    return c === '3d' || c === 'muse' || c === 'kakao' || c === 'kakao-submit' || c === 'kakao-orig' || c === 'kakao-final-submit' || c === 'kakao-final-orig';
  }
  function isCrayonCat(c) {
    return !isSpecialCat(c) && !catIsCustom(c);
  }
  function emoCount(cat) {
    const l = state.list;
    if (cat === 'all') return l.length;
    if (cat === 'crayon') return l.filter(function (it) { return isCrayonCat(it.cat); }).length;
    return l.filter(function (it) { return it.cat === cat; }).length;
  }

  function emoMatch(it, f) {
    if (!f || f === 'all') return true;
    if (f === 'crayon') return isCrayonCat(it.cat);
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
     (카톡최종(사이즈축소) → … → 3D, 그리고 경로 숫자 순) */
  function shownIndexes() {
    const f = state.filter;
    const idx = [];
    state.list.forEach(function (it, i) { if (emoMatch(it, f)) idx.push(i); });
    idx.sort(function (a, b) {
      const ua = isUsed(state.list[a].key) ? 0 : 1;
      const ub = isUsed(state.list[b].key) ? 0 : 1;
      if (ua !== ub) return ua - ub;
      return a - b;
    });
    return idx;
  }

  function emoGridHtml() {
    const f = state.filter;
    const order = shownIndexes();
    if (!order.length) {
      const emptyMsg = editMode ? '이 카테고리에 지울 이모티콘이 없어요.'
        : (f === '3d' ? '3D 이모티콘은 아직 준비 중이에요.<br>올라오면 여기에 바로 나타나요.'
        : '보여 줄 이모티콘이 없어요.<br>✍️ 글쓰기로 내 그림을 올려 보세요.');
      return '<p class="empty">' + emptyMsg + '</p>';
    }
    let h = '<div class="emogrid" id="emoGrid">';
    order.forEach(function (i) {
      const it = state.list[i];
      const label = it.title || it.file;
      const bv = it.borderColor;
      const sel = editMode && editSel.has(it.key);
      const cls = 'emo' +
        (it.cat === 'kakao-submit' ? ' emo--kakao-submit' : '') +
        (isUsed(it.key) ? ' emo--used' : '') +
        (bv ? ' emo--border-custom' : '') +
        (editMode ? ' emo--pickable' : '') +
        (sel ? ' emo--del-sel' : '');
      const style = bv ? ' style="border-color:' + esc(bv) + '"' : '';
      const act = editMode ? 'editpick' : 'emobig';
      h += '<figure class="' + cls + '" data-i="' + i + '" data-key="' + esc(it.key) + '"' + style + '>' +
        '<button class="emo__hit" type="button" data-act="' + act + '" data-i="' + i + '" aria-label="' +
          esc(label) + (editMode ? ' 선택' : ' 크게 보기') + '">' +
          '<img class="emo__img" src="' + esc(it.url) + '" alt="' + esc(label) + '" width="256" height="256" loading="lazy" decoding="async">' +
        '</button>' +
        (editMode ? '<span class="emo__pick" aria-hidden="true">' + (sel ? '✓' : '') + '</span>' : '') +
        (editMode ? '' : '<button class="emo__save" type="button" data-act="emosave" data-i="' + i + '" aria-label="' + esc(label) + ' 저장">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v10M8 10.5l4 4 4-4"/><path d="M5 18.5h14"/></svg>' +
        '</button>') +
      '</figure>';
    });
    h += '</div>';
    return h;
  }

  function render() {
    let h = '<div class="intro">토실이 이모티콘 <b>' + (state.list.length || '512') + '개</b>를 한곳에 모았어요. ' +
      '그림을 누르면 크게 볼 수 있고, 칸 오른쪽 아래 <b>↓</b>로 바로 저장됩니다. ' +
      '<b>✍️ 글쓰기</b>로 내 그림을 올리고, <b>✏️ 편집</b>으로 지울 수 있어요.</div>';

    if (state.loading && !state.list.length) return h + '<p class="empty">이모티콘 목록을 불러오는 중…</p>';

    if (state.error && !state.list.length) {
      return h + '<p class="empty">이모티콘 목록을 불러오지 못했어요.<br>인터넷 연결을 확인하고 다시 시도해 주세요.</p>' +
        '<button class="emozip" type="button" data-act="emoreload">다시 불러오기</button>';
    }

    const shown = shownIndexes();
    const catObj = EMO_CATS.filter(function (c) { return c.id === state.filter; })[0] || {};
    const catName = (state.filter === 'all') ? '' : (catObj.name || '');
    const zipLabel = (state.filter === 'all') ? '전체 저장' : catName + ' 저장';
    const mb = Math.round(shown.reduce(function (s, i) { return s + (state.list[i].bytes || 0); }, 0) / 1048576);
    h += '<div class="emotools">' +
      '<button class="emozip" type="button" data-act="emozip" id="emoZipBtn">' +
        '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v11M7 9.5l5 5 5-5"/><path d="M4.5 17.5v2.2h15v-2.2"/></svg>' +
        esc(zipLabel) + ' <span class="emozip__n">' + shown.length + '</span></button>' +
      '<button class="emozip emozip--write" type="button" data-act="emowrite" id="emoWriteBtn"><span aria-hidden="true">✍️</span> 글쓰기</button>' +
    '</div>' +
    '<p class="emotools__note">ZIP 하나로 약 ' + (mb || 1) + 'MB · 두 폰에 바로 반영돼요</p>';

    h += '<div class="emoprog" id="emoProg" hidden><span class="emoprog__bar"><i class="emoprog__fill" id="emoProgFill"></i></span>' +
      '<span class="emoprog__txt" id="emoProgTxt"></span></div>';

    h += '<div class="groupnav emochips" role="group" aria-label="이모티콘 종류">' + EMO_CATS.map(function (c) {
      const n = emoCount(c.id);
      const off = (c.id === '3d' && !n);
      return '<button class="echip' + (state.filter === c.id ? ' is-on' : '') + (c.custom ? ' echip--custom' : '') + '" type="button" data-efilter="' + esc(c.id) + '"' +
        (off ? ' disabled aria-disabled="true"' : '') + '>' + esc(c.name) + ' ' + n + '</button>';
    }).join('') +
      '<button class="echip echip--add" type="button" data-act="catadd">＋ 카테고리</button>' +
    '</div>';

    /* 편집 바 — 평소엔 ✏️ 편집, 편집 중에는 선택 삭제·카테고리 삭제·완료 */
    h += '<div class="editbar" id="editBar">';
    if (!editMode) {
      h += '<button class="editbar__btn" type="button" data-act="editmode">✏️ 편집</button>' +
        '<span class="editbar__hint">고른 이모티콘을 지울 수 있어요</span>';
    } else {
      h += '<button class="editbar__btn editbar__btn--done" type="button" data-act="editdone">✓ 완료</button>' +
        '<span class="editbar__count" id="editCount">선택 ' + editSel.size + '개</span>' +
        '<button class="editbar__btn editbar__btn--danger" type="button" data-act="editdel" id="editDelBtn"' + (editSel.size ? '' : ' disabled') + '>선택 삭제</button>' +
        (catObj.custom ? '<button class="editbar__btn editbar__btn--ghost" type="button" data-act="catdel">이 카테고리 삭제</button>' : '');
    }
    h += '</div>';

    h += emoGridHtml();
    h += '<p class="foot__note">토실이는 강도완 님 가족의 개인 캐릭터예요. 가족 사이트·스티커·게임에 자유롭게 써 주세요.</p>';
    return h;
  }

  /* 같은 내용이면 다시 그리지 않습니다 — 시작할 때 manifest 를 새로 받은 뒤 보드를 통째로
     다시 그려 그림이 잠깐 비는 일(깜빡임)을 막습니다. */
  let lastRenderKey = '';
  let dataRev = 0;
  function renderKey() {
    return state.filter + '|' + state.list.length + '|' +
      (state.error ? 'E' : '') + (state.loading ? 'L' : '') + '|' +
      (state.list[0] ? state.list[0].key : '') + '|' +
      (state.list[state.list.length - 1] ? state.list[state.list.length - 1].key : '') + '|' +
      dataRev + '|' + (editMode ? 'D' + editSel.size : 'N');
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

  function refreshAll(keepScroll) {
    dataRev += 1;
    rebuildList();
    paint(!!keepScroll, true);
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
      '<span class="emodal__meta">' + esc(it.custom ? '내가 올린 이모티콘 · ' + it.path : it.path) + '</span>' +
      '<label class="emodal__used"><input class="emodal__usedcheck" type="checkbox" data-used-check data-i="' + i + '"' + (isUsed(it.key) ? ' checked' : '') + '> <span>임티로 만들었어요</span></label>' +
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
          got.push({ i: job.i, name: 'tosili-emoticons/' + (job.it.zipName || job.it.path), data: buf });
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

  /* ───────── ✍️ 글쓰기 ───────── */
  function newId() {
    return 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function readAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      const r = new FileReader();
      r.onload = function () { resolve(String(r.result || '')); };
      r.onerror = function () { reject(new Error('read-fail')); };
      r.readAsDataURL(file);
    });
  }

  function loadImageFile(file) {
    return new Promise(function (resolve, reject) {
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = function () { resolve({ img: im, url: url }); };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error('image-fail')); };
      im.src = url;
    });
  }

  /* PNG 는 알파(투명 배경)를 그대로 살려 dataURL 로. 1080px 이 넘는 사진만 줄입니다. */
  async function fileToPngDataUrl(file) {
    const loaded = await loadImageFile(file);
    try {
      const img = loaded.img;
      const w = img.naturalWidth || 0, hgt = img.naturalHeight || 0;
      const maxSide = Math.max(w, hgt);
      if (maxSide <= 1080 && /^image\/png$/i.test(file.type)) {
        return await readAsDataUrl(file);
      }
      const scale = maxSide > 1080 ? 1080 / maxSide : 1;
      const cw = Math.max(1, Math.round(w * scale));
      const ch = Math.max(1, Math.round(hgt * scale));
      const cv = document.createElement('canvas');
      cv.width = cw; cv.height = ch;
      const ctx = cv.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, cw, ch);
      }
      return cv.toDataURL('image/png');
    } finally {
      URL.revokeObjectURL(loaded.url);
    }
  }

  function writeCatOptions() {
    return EMO_CATS.filter(function (c) { return c.id !== 'all'; }).map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.name) + ' (' + emoCount(c.id) + ')</option>';
    }).join('');
  }

  function defaultWriteCat() {
    if (state.filter !== 'all' && catExists(state.filter)) return state.filter;
    const first = EMO_CATS.filter(function (c) { return c.id !== 'all'; })[0];
    return first ? first.id : 'poses_100';
  }

  function swatchesHtml() {
    return BORDER_COLORS.map(function (b) {
      const on = (writeBorder || '') === b.v ? ' is-on' : '';
      if (!b.v) {
        return '<button class="w__sw w__sw--none' + on + '" type="button" data-bc="" aria-label="테두리 없음">✕</button>';
      }
      return '<button class="w__sw' + on + '" type="button" data-bc="' + b.v + '" style="background:' + b.v + '" aria-label="' + b.label + ' 테두리"></button>';
    }).join('') +
      '<label class="w__custom" title="직접 색 고르기">' +
        '<input type="color" id="wColor" class="w__color" value="' + esc(writeBorder || '#F5C518') + '" aria-label="직접 색 고르기">' +
      '</label>';
  }

  function openWrite() {
    closeEmo();
    closeWrite();
    closeCat();
    writeFiles = [];
    writeBorder = '';
    writeThumbs.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
    writeThumbs = [];
    const el = document.createElement('div');
    el.className = 'emodal';
    el.id = 'writeModal';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', '이모티콘 글쓰기');
    el.innerHTML = '<div class="emodal__panel emodal__panel--write">' +
      '<h2 class="w__title">✍️ 글쓰기</h2>' +
      '<p class="w__note">그림을 여러 장 골라 한 번에 올릴 수 있어요. 투명 배경 PNG는 그대로 살아나고, 1080px보다 큰 사진만 줄여서 올라갑니다. 올린 그림은 두 폰에 바로 보여요.</p>' +
      '<label class="w__label" for="wCat">카테고리' +
        '<select id="wCat" class="w__select">' + writeCatOptions() + '</select>' +
      '</label>' +
      '<label class="w__label" for="wFiles">그림 (여러 장 선택 가능)' +
        '<input type="file" id="wFiles" class="w__file" accept="image/*" multiple>' +
      '</label>' +
      '<div class="w__preview" id="wPreview"></div>' +
      '<label class="w__label" for="wTitle">이름 (비우면 파일 이름)' +
        '<input type="text" id="wTitle" class="w__input" placeholder="예: 안녕 토실이" autocomplete="off" enterkeyhint="done">' +
      '</label>' +
      '<div class="w__label">테두리 색' +
        '<div class="w__swatches" id="wSwatches">' + swatchesHtml() + '</div>' +
      '</div>' +
      '<p class="w__status" id="wStatus"></p>' +
      '<div class="emodal__acts">' +
        '<button class="emodal__btn emodal__btn--save" type="button" data-w="submit" id="wSubmit">올리기</button>' +
        '<button class="emodal__btn emodal__btn--close" type="button" data-w="close">닫기</button>' +
      '</div>' +
    '</div>';
    el.addEventListener('click', function (e) { if (e.target === el) closeWrite(); });
    document.body.appendChild(el);
    document.body.style.overflow = 'hidden';
    const sel = $('#wCat');
    if (sel) sel.value = defaultWriteCat();
  }

  function closeWrite() {
    const el = $('#writeModal');
    if (el && el.parentNode) el.parentNode.removeChild(el);
    writeThumbs.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
    writeThumbs = [];
    writeFiles = [];
    if (!$('#emoModal') && !$('#catModal')) document.body.style.overflow = '';
  }

  function wStatus(text) {
    const el = $('#wStatus');
    if (el) el.textContent = text || '';
  }

  function renderWritePreview() {
    const box = $('#wPreview');
    const btn = $('#wSubmit');
    if (!box) return;
    writeThumbs.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
    writeThumbs = writeFiles.map(function (f) {
      try { return URL.createObjectURL(f); } catch (e) { return ''; }
    });
    if (!writeFiles.length) {
      box.innerHTML = '';
      if (btn) btn.textContent = '올리기';
      return;
    }
    box.innerHTML = writeFiles.map(function (f, i) {
      const src = writeThumbs[i] || '';
      return '<figure class="wprev">' +
        (src ? '<img src="' + esc(src) + '" alt="' + esc(f.name) + '">' : '') +
        '<figcaption>' + esc(f.name.replace(/\.[^.]+$/, '')) + '</figcaption>' +
      '</figure>';
    }).join('');
    if (btn) btn.textContent = '올리기 (' + writeFiles.length + '장)';
  }

  async function submitWrite() {
    if (writeBusy) return;
    const catEl = $('#wCat');
    const titleEl = $('#wTitle');
    const cat = catEl ? catEl.value : defaultWriteCat();
    const titleInput = titleEl ? String(titleEl.value || '').trim() : '';
    const files = writeFiles.slice();
    if (!files.length) { wStatus('올릴 그림을 먼저 골라 주세요'); return; }
    if (!catExists(cat)) { wStatus('카테고리를 다시 골라 주세요'); return; }

    writeBusy = true;
    const btn = $('#wSubmit');
    if (btn) btn.disabled = true;
    let ok = 0, fail = 0;

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      wStatus('올리는 중… ' + (i + 1) + ' / ' + files.length + ' · ' + f.name);
      try {
        if (!/^image\//i.test(f.type)) throw new Error('not-image');
        const dataUrl = await fileToPngDataUrl(f);
        const baseName = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        let title;
        if (titleInput) title = files.length > 1 ? (titleInput + ' ' + (i + 1)) : titleInput;
        else title = baseName;
        title = safeTitle(title);
        const id = newId();
        nodeSet(customNode, id, {
          cat: cat,
          title: title,
          dataUrl: dataUrl,
          borderColor: writeBorder || '',
          createdAt: Date.now(),
          bytes: bytesOfDataUrl(dataUrl)
        }, { flush: false, notify: false });
        ok += 1;
      } catch (e) {
        fail += 1;
      }
    }

    nodeFlush(customNode);
    writeBusy = false;
    if (btn) btn.disabled = false;

    if (!ok) {
      wStatus('올리지 못했어요 · 그림 파일인지 확인해 주세요');
      return;
    }
    /* 올린 곳으로 화면을 옮겨 바로 보이게 */
    state.filter = cat;
    editMode = false;
    editSel.clear();
    closeWrite();
    refreshAll(false);
    try { history.replaceState(null, '', cat === 'all' ? location.pathname + location.search : '#' + cat); } catch (err) {}
    const b = $('#board');
    if (b) window.scrollTo({ top: b.getBoundingClientRect().top + window.scrollY - 8, behavior: 'auto' });
    toast(ok + '장을 등록했어요 · 두 폰에 바로 보여요' + (fail ? ' (' + fail + '장 실패)' : ''));
  }

  /* ───────── ＋ 카테고리 ───────── */
  function openCat() {
    closeEmo();
    closeWrite();
    closeCat();
    const el = document.createElement('div');
    el.className = 'emodal';
    el.id = 'catModal';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', '카테고리 만들기');
    el.innerHTML = '<div class="emodal__panel emodal__panel--write">' +
      '<h2 class="w__title">＋ 카테고리 만들기</h2>' +
      '<p class="w__note">이름만 적으면 바로 만들어져요. 두 폰에 함께 생깁니다.</p>' +
      '<label class="w__label" for="cName">이름' +
        '<input type="text" id="cName" class="w__input" placeholder="예: 우리 둘 이모티콘" autocomplete="off" enterkeyhint="done" maxlength="24">' +
      '</label>' +
      '<p class="w__status" id="cStatus"></p>' +
      '<div class="emodal__acts">' +
        '<button class="emodal__btn emodal__btn--save" type="button" data-c="submit" id="cSubmit">만들기</button>' +
        '<button class="emodal__btn emodal__btn--close" type="button" data-c="close">닫기</button>' +
      '</div>' +
    '</div>';
    el.addEventListener('click', function (e) { if (e.target === el) closeCat(); });
    document.body.appendChild(el);
    document.body.style.overflow = 'hidden';
    setTimeout(function () { const i = $('#cName'); if (i) i.focus(); }, 60);
  }

  function closeCat() {
    const el = $('#catModal');
    if (el && el.parentNode) el.parentNode.removeChild(el);
    if (!$('#emoModal') && !$('#writeModal')) document.body.style.overflow = '';
  }

  function submitCat() {
    const nameEl = $('#cName');
    const name = nameEl ? String(nameEl.value || '').trim() : '';
    const st = $('#cStatus');
    if (!name) { if (st) st.textContent = '카테고리 이름을 적어 주세요'; return; }
    if (EMO_CATS.some(function (c) { return c.name === name; })) {
      if (st) st.textContent = '같은 이름의 카테고리가 이미 있어요';
      return;
    }
    const id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    nodeSet(catsNode, id, { label: name, createdAt: Date.now() }, { flush: false });
    nodeFlush(catsNode);
    rebuildCats();
    state.filter = id;
    closeCat();
    refreshAll(false);
    try { history.replaceState(null, '', '#' + id); } catch (err) {}
    const b = $('#board');
    if (b) window.scrollTo({ top: b.getBoundingClientRect().top + window.scrollY - 8, behavior: 'auto' });
    toast('‘' + name + '’ 카테고리를 만들었어요');
  }

  /* ───────── ✏️ 편집 (선택 삭제 · 카테고리 삭제) ───────── */
  function setEditMode(on) {
    editMode = !!on;
    if (!editMode) editSel.clear();
    paint(true, true);
  }

  function paintEditSel() {
    const grid = $('#emoGrid');
    if (grid) {
      $$('figure.emo', grid).forEach(function (fig) {
        const i = parseInt(fig.dataset.i, 10) || 0;
        const it = state.list[i];
        if (!it) return;
        const on = editSel.has(it.key);
        fig.classList.toggle('emo--del-sel', on);
        const pick = fig.querySelector('.emo__pick');
        if (pick) pick.textContent = on ? '✓' : '';
      });
    }
    const cnt = $('#editCount');
    if (cnt) cnt.textContent = '선택 ' + editSel.size + '개';
    const del = $('#editDelBtn');
    if (del) del.disabled = !editSel.size;
  }

  function toggleEditSel(i) {
    const it = state.list[i];
    if (!it) return;
    if (editSel.has(it.key)) editSel.delete(it.key);
    else editSel.add(it.key);
    paintEditSel();
  }

  function deleteSelected() {
    const items = state.list.filter(function (it) { return editSel.has(it.key); });
    if (!items.length) { toast('지울 이모티콘을 먼저 골라 주세요'); return; }
    if (!window.confirm('선택한 ' + items.length + '개를 지울까요?\n되돌릴 수 없어요.')) return;
    items.forEach(function (it) {
      if (it.custom) nodeSet(customNode, it.id, { d: 1 }, { flush: false, notify: false });
      else nodeSet(deletedNode, rtdbKey(it.path), { d: 1 }, { flush: false, notify: false });
    });
    nodeFlush(customNode);
    nodeFlush(deletedNode);
    const n = items.length;
    editSel.clear();
    editMode = false;
    refreshAll(true);
    toast(n + '개를 지웠어요 · 두 폰에서 사라져요');
  }

  function deleteCategory() {
    const id = state.filter;
    const c = nodeVal(catsNode, id);
    if (!c || !c.label) return;
    const n = state.list.filter(function (it) { return it.cat === id; }).length;
    const msg = '‘' + c.label + '’ 카테고리를 지울까요?' +
      (n ? '\n이 카테고리의 이모티콘 ' + n + '개도 함께 지워져요.' : '') +
      '\n되돌릴 수 없어요.';
    if (!window.confirm(msg)) return;
    Object.keys(customNode.data).forEach(function (k) {
      const v = nodeVal(customNode, k);
      if (v && v.cat === id) nodeSet(customNode, k, { d: 1 }, { flush: false, notify: false });
    });
    nodeSet(catsNode, id, { d: 1 }, { flush: false, notify: false });
    nodeFlush(customNode);
    nodeFlush(catsNode);
    editSel.clear();
    editMode = false;
    state.filter = 'all';
    rebuildCats();
    refreshAll(true);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (err) {}
    toast('‘' + c.label + '’ 카테고리를 지웠어요');
  }

  /* ───────── 이벤트 ───────── */
  function wire() {
    /* 그림이 한 번에 안 받아지면(느린 회선·서비스 워커 첫 설치) 두 번까지 다시 받아요 */
    document.addEventListener('error', function (e) {
      const img = e.target;
      if (!img || img.tagName !== 'IMG' || !img.classList || !img.classList.contains('emo__img')) return;
      if (/^data:/i.test(img.src || '')) return;
      const tries = Number(img.dataset.retry || 0);
      if (tries >= 2) return;
      img.dataset.retry = String(tries + 1);
      const base = String(img.src || '').split('?')[0];
      if (!base) return;
      setTimeout(function () { img.src = base + '?r=' + (tries + 1); }, 400 * (tries + 1));
    }, true);

    document.addEventListener('click', function (e) {
      const chip = e.target.closest('.echip');
      if (chip && !chip.dataset.act) {
        if (chip.disabled) return;
        state.filter = chip.dataset.efilter || 'all';
        editSel.clear();
        try { history.replaceState(null, '', state.filter === 'all' ? location.pathname + location.search : '#' + state.filter); } catch (err) {}
        paint(true, true);
        return;
      }

      /* 글쓰기 모달 테두리 색 고르기 */
      const sw = e.target.closest('[data-bc]');
      if (sw) {
        writeBorder = sw.dataset.bc || '';
        const box = $('#wSwatches');
        if (box) box.innerHTML = swatchesHtml();
        return;
      }

      const wbtn = e.target.closest('[data-w]');
      if (wbtn) {
        if (wbtn.dataset.w === 'close') { closeWrite(); return; }
        if (wbtn.dataset.w === 'submit') { submitWrite(); return; }
      }
      const cbtn = e.target.closest('[data-c]');
      if (cbtn) {
        if (cbtn.dataset.c === 'close') { closeCat(); return; }
        if (cbtn.dataset.c === 'submit') { submitCat(); return; }
      }

      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;

      if (act === 'emobig') { openEmo(parseInt(btn.dataset.i, 10) || 0); return; }
      if (act === 'emosave') { saveEmoticon(parseInt(btn.dataset.i, 10) || 0, btn); return; }
      if (act === 'emozip') { saveAllEmoticons(); return; }
      if (act === 'emoclose') { closeEmo(); return; }
      if (act === 'emowrite') { openWrite(); return; }
      if (act === 'catadd') { openCat(); return; }
      if (act === 'editmode') { setEditMode(true); return; }
      if (act === 'editdone') { setEditMode(false); return; }
      if (act === 'editpick') { toggleEditSel(parseInt(btn.dataset.i, 10) || 0); return; }
      if (act === 'editdel') { deleteSelected(); return; }
      if (act === 'catdel') { deleteCategory(); return; }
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
      if (e.key === 'Escape' || e.key === 'Esc') { closeEmo(); closeWrite(); closeCat(); }
      if (e.key === 'Enter' && document.activeElement && document.activeElement.id === 'cName') {
        e.preventDefault();
        submitCat();
      }
    });

    /* 파일을 고르면 미리보기 (여러 장이면 전부) */
    document.addEventListener('change', function (e) {
      const t = e.target;
      if (t && t.id === 'wFiles') {
        writeFiles = t.files ? Array.prototype.slice.call(t.files) : [];
        renderWritePreview();
        wStatus(writeFiles.length ? writeFiles.length + '장을 골랐어요 · 올리기를 누르면 한 번에 등록돼요' : '');
        return;
      }
      const input = t;
      if (!input || input.type !== 'checkbox' || !input.hasAttribute('data-used-check')) return;
      const it = state.list[parseInt(input.dataset.i, 10) || 0];
      if (!it) return;
      setUsed(it.key, input.checked);
      toast(input.checked ? '사용 표시했어요 · 다른 폰에도 바로 보여요' : '사용 표시를 해제했어요');
    });

    /* 직접 색 고르기 — 고른 색이 테두리로 바로 쓰입니다 */
    document.addEventListener('input', function (e) {
      const t = e.target;
      if (!t || t.id !== 'wColor') return;
      writeBorder = String(t.value || '');
      const box = $('#wSwatches');
      if (box) {
        $$('.w__sw', box).forEach(function (b) { b.classList.toggle('is-on', (b.dataset.bc || '') === writeBorder); });
      }
    });

    window.addEventListener('online', function () {
      flushUsed(); connectUsed();
      flushAllNodes(); connectAllNodes();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      flushUsed();
      if (!usedEs) connectUsed();
      flushAllNodes();
      connectAllNodes();
      refreshUsedView();
    });
    /* 뒤로 가기로 되살아난 화면(bfcache)에서도 다시 맞춥니다 */
    window.addEventListener('pageshow', function (e) {
      if (!e.persisted) return;
      flushUsed();
      flushAllNodes();
      if (!usedEs) connectUsed();
      connectAllNodes();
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

  function flushAllNodes() {
    nodeFlush(catsNode); nodeFlush(customNode); nodeFlush(deletedNode);
  }
  function connectAllNodes() {
    if (!catsNode.es) nodeConnect(catsNode);
    if (!customNode.es) nodeConnect(customNode);
    if (!deletedNode.es) nodeConnect(deletedNode);
  }

  function onNodeChange(kind) {
    dataRev += 1;
    if (kind === 'cats') rebuildCats();
    rebuildList();
    paint(true, false);
  }

  /* ───────── 시작 ───────── */
  function start() {
    nodeLoadLocal(catsNode);
    nodeLoadLocal(customNode);
    nodeLoadLocal(deletedNode);
    rebuildCats();

    catsNode.onChange = function () { onNodeChange('cats'); };
    customNode.onChange = function () { onNodeChange('custom'); };
    deletedNode.onChange = function () { onNodeChange('deleted'); };

    const hash = (location.hash || '').replace('#', '');
    state.filter = EMO_CATS.some(function (c) { return c.id === hash; }) ? hash : 'all';

    loadUsedLocal();
    const cached = readCache();
    if (cached) { state.staticItems = cached; state.loading = false; }

    rebuildList();
    paint(false);
    wire();
    loadEmoticons();
    syncUsed();
    nodeSync(catsNode);
    nodeSync(customNode);
    nodeSync(deletedNode);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
