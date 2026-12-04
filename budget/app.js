/* 실구매 · 예산 보드 — 토실이네
   ─ 기록은 tosil-family RTDB `tosil_story/home/muse_budget` 에 두고 두 폰이 실시간으로 함께 봅니다.
     · budgetGoal : 목표 예산(원, 없으면 null)
     · jpyRate    : 100엔당 원화 (기본 843.9 — 후쿠오카 여행 계산기와 같은 기준)
     · items/{id} : { name, amount, currency, category, date, qty, memo, createdAt, updatedAt }
   ─ 쓰기는 REST(PUT/DELETE), 읽기는 REST 스트리밍(SSE) + 30초 폴링 안전망.
   ─ 연결이 끊겨도 이 폰(localStorage)에 먼저 저장하고, 다시 연결되면 올려서 맞춥니다.
   ─ 삭제는 항목 노드를 지우므로(DELETE) 양쪽 폰에서 그대로 사라집니다. */
(function () {
  'use strict';

  var FB = 'https://tosil-family-default-rtdb.asia-southeast1.firebasedatabase.app/tosil_story/home/muse_budget';
  /* 출산가방(토실이 스토리) — 부부가 직접 추가·지운 항목을 그대로 읽어 옵니다. 읽기만 해요. */
  var BAG_FB = 'https://tosil-family-default-rtdb.asia-southeast1.firebasedatabase.app/tosil_story/home/story/';
  var BAG_LS = 'tosil.budget.bag.v1';
  var LS = 'tosil.budget.v1';
  var DEFAULT_RATE = 843.9;   /* 100엔 = 843.9원 · 후쿠오카 여행 계산기 기본값(2026-11-26 시세) */
  var TOMB_MS = 5000;

  var CATS = [
    { id: 'fukuoka',  label: '후쿠오카',   c: '#C8402F', ink: '#8E3022', soft: '#FDF0E7', line: '#F6D9C8' },
    { id: 'fair',     label: '베이비페어', c: '#D97706', ink: '#8A5208', soft: '#FEF4E2', line: '#F2DCB4' },
    { id: 'online',   label: '국내/온라인', c: '#2F7F68', ink: '#245C4C', soft: '#EDF8F2', line: '#CFE9DB' },
    { id: 'hospital', label: '병원·조리원', c: '#7C3AED', ink: '#4B3577', soft: '#F5EFFE', line: '#DCCFF8' },
    { id: 'etc',      label: '기타',       c: '#64748B', ink: '#40506B', soft: '#EFF3F8', line: '#D9E2EC' }
  ];
  var CAT = {};
  CATS.forEach(function (c) { CAT[c.id] = c; });

  /* ── 살 것에서 불러오기 : 출산 준비·후쿠오카 쇼핑 대표 품목 ── */
  var QUICK = [
    { group: '후쿠오카 · 2027. 1. 7~10', items: [
      { n: '스토케 트립트랩 5-in-1 뉴본 세트', cat: 'fukuoka', cur: 'JPY', a: 68900 },
      { n: '부가부 드래곤플라이 플러스 유모차', cat: 'fukuoka', cur: 'JPY', a: 126000 },
      { n: '싸이벡스 시로나 Si 카시트 + 베이스S + 신생아 인레이', cat: 'fukuoka', cur: 'JPY', a: 82500 },
      { n: '아티포페 아기띠 (호텔 배송)', cat: 'fukuoka', cur: 'JPY', a: 51300 },
      { n: '피죤 슈폿 전동 콧물흡입기', cat: 'fukuoka', cur: 'JPY', a: 14300 },
      { n: '스키나베브 아기 입욕제 3병', cat: 'fukuoka', cur: 'JPY', a: 5874 },
      { n: '베이비뵨 턱받이 2매', cat: 'fukuoka', cur: 'JPY', a: 2970 },
      { n: '카시트 보호매트', cat: 'fukuoka', cur: 'JPY', a: 2612 },
      { n: '릿첼 온도감지 스푼', cat: 'fukuoka', cur: 'JPY', a: 2310 },
      { n: '앙젤레트 과즙망', cat: 'fukuoka', cur: 'JPY', a: 1210 },
      { n: '네츠사마 해열시트 (아기용)', cat: 'fukuoka', cur: 'JPY', a: 547 },
      { n: '기저귀 소량 (무니 · 메리즈)', cat: 'fukuoka', cur: 'JPY', a: 0 }
    ] },
    { group: '베이비페어', items: [
      { n: '젖병 세트 (헤겐 PPSU)', cat: 'fair' },
      { n: '젖병 소독기', cat: 'fair' },
      { n: '기저귀 신생아 1팩', cat: 'fair' },
      { n: '아기 물티슈 10팩', cat: 'fair' },
      { n: '아기 세제 · 섬유유연제 세트', cat: 'fair' },
      { n: '아기 수건 세트', cat: 'fair' },
      { n: '수유브라 2~3개', cat: 'fair' }
    ] },
    { group: '국내/온라인', items: [
      { n: '아기 침대 (범퍼침대)', cat: 'online' },
      { n: '속싸개 3~4장', cat: 'online' },
      { n: '슬리핑백', cat: 'online' },
      { n: '아기 이불 · 요 세트', cat: 'online' },
      { n: '놀이 매트', cat: 'online' },
      { n: '기저귀가방', cat: 'online' },
      { n: '가열식 가습기', cat: 'online' },
      { n: '온습도계', cat: 'online' },
      { n: '백색소음기', cat: 'online' },
      { n: '전동 유축기', cat: 'online' },
      { n: '배냇저고리 5장', cat: 'online' },
      { n: '내복(우주복) 5장', cat: 'online' },
      { n: '아기 욕조 · 목욕 타월', cat: 'online' }
    ] },
    { group: '병원 · 조리원', items: [
      { n: '헤겐 PPSU 젖병 트윈 세트 4P', cat: 'hospital' },
      { n: '솔리디아 압박스타킹', cat: 'hospital', cur: 'KRW', a: 94250 },
      { n: '산모패드 (대형)', cat: 'hospital' },
      { n: '회음부 냉찜질 패드', cat: 'hospital' },
      { n: '수유잠옷 2벌', cat: 'hospital' },
      { n: '유두보호크림 · 양배추팩', cat: 'hospital' }
    ] },
    { group: '기타 · 회사 선물 후보', items: [
      { n: '브라운 체온계 (IRT-6030)', cat: 'etc' },
      { n: '코넘 휴대용 분유포트 500ml', cat: 'etc' },
      { n: '매직캔 크롬히포 휴지통 21L', cat: 'etc' },
      { n: '콘센트 안전커버 · 모서리 보호대', cat: 'etc' }
    ] }
  ];

  /* ── 출산가방 : 토실이 스토리 「출산 가방」 탭과 같은 목록 (repos/tosil-story/app.js BAG) ──
     · 부부가 스토리에서 직접 추가·삭제한 항목은 라이브 경로(bagCustom·bagDeleted)에서 함께 읽어 합칩니다.
     · 이름 끝에 '94,250원'처럼 금액이 적힌 항목은 불러올 때 이름과 금액을 나눠 채워요. */
  var BAG = [
    { id: 'bag-birth', title: '출산 직후 바로 쓸 것', short: '출산 직후', icon: '🩹', cat: 'hospital', items: [
      { id: 'b-x1', t: '헤겐 PPSU 애착 젖병 트윈 세트 4P', note: '150ml 2P + 240ml 2P' },
      { id: 'b-x2', t: '솔리디아 압박스타킹 94,250원', note: '발등 덮고 무릎 위 · 제왕절개 대비', star: 1 },
      { id: 'b-x3', t: 'Mom+ 제왕절개 복대', note: '이중 고정' },
      { id: 'b-x4', t: '제왕 흉터 관리용품 (겔시트 · 연고)', note: '제왕절개 시' }
    ] },
    { id: 'bag-luanne', title: '루안느 입실 준비물', short: '루안느', icon: '🏨', cat: 'hospital', items: [
      { id: 'b-l1', t: '산모 오로패드' },
      { id: 'b-l2', t: '수유패드' },
      { id: 'b-l3', t: '아기 물티슈 2개' },
      { id: 'b-l4', t: '마스크' },
      { id: 'b-l5', t: '모유보관팩' },
      { id: 'b-l6', t: '텀블러' },
      { id: 'b-l7', t: '양말 · 손수건' },
      { id: 'b-l8', t: '개인 세면도구' }
    ] },
    { id: 'bag-mom', title: '산모용', short: '산모용', icon: '🤍', cat: 'online', items: [
      { id: 'b-m1', t: '산모패드 (대형)' },
      { id: 'b-m2', t: '수유브라 · 수유패드' },
      { id: 'b-m3', t: '회음부 냉찜질 패드' },
      { id: 'b-m4', t: '넉넉한 파자마 2벌 · 양말' },
      { id: 'b-m5', t: '세면도구 · 스킨케어' },
      { id: 'b-m6', t: '수건 3장 · 슬리퍼' },
      { id: 'b-m7', t: '물병 · 빨대 (누워서 마시기)' },
      { id: 'b-m8', t: '속옷 여유분' },
      { id: 'b-m9', t: '수면양말 · 보호자 침구' },
      { id: 'b-m10', t: '롤휴지 · 핸드워시' },
      { id: 'b-m11', t: '휴대폰 충전기 · 보조배터리 · 멀티탭' },
      { id: 'b-m12', t: '손목보호대 · 마스크', star: 1 },
      { id: 'b-m13', t: '산모용 영양제 · 붓기차' },
      { id: 'b-m14', t: '아이패드 · 에어팟', star: 1 },
      { id: 'b-m15', t: '맘스안심팬티' },
      { id: 'b-m16', t: '생리대 (오버나이트 · 대형/중형)' },
      { id: 'b-m17', t: '무압박 양말' },
      { id: 'b-m18', t: '레깅스 · 잠옷 바지', note: '원피스 병원복 안에 입기 좋아요', cat: 'hospital' },
      { id: 'b-m19', t: '가그린 · 튼살크림 · 립밤' },
      { id: 'b-m20', t: '마이비데 · 바디샤워티슈' },
      { id: 'b-m21', t: '가슴 냉온찜질팩' },
      { id: 'b-m22', t: '양배추 가슴팩', note: '개인 선택' },
      { id: 'b-m23', t: '일회용 수세미' },
      { id: 'b-m24', t: '가습기', note: '병실 건조 대비' },
      { id: 'b-m25', t: '풀리오 다리 마사지기', note: '있다면 챙기면 좋아요', star: 1 },
      { id: 'b-m26', t: '세탁 캡슐세제', note: '조리원 세탁기 이용 시' },
      { id: 'b-m27', t: '퇴원복' },
      { id: 'b-m28', t: '도넛방석', note: '자연분만 · 병원/조리원 제공 확인', cat: 'hospital' },
      { id: 'b-m29', t: '좌욕판 · 좌욕젤', note: '자연분만 · 보통 병원 구매', cat: 'hospital' },
      { id: 'b-m30', t: '지노베니탄 질세정제', note: '자연분만 · 보통 병원 구매', cat: 'hospital' },
      { id: 'b-m31', t: '마데카솔 분말', note: '자연분만 · 보통 병원 구매', cat: 'hospital' }
    ] },
    { id: 'bag-baby', title: '아기용', short: '아기용', icon: '🍼', cat: 'online', items: [
      { id: 'b-b1', t: '배냇저고리 2~3장' },
      { id: 'b-b2', t: '내복(우주복) 2장' },
      { id: 'b-b3', t: '기저귀 신생아용 · 물티슈' },
      { id: 'b-b4', t: '속싸개 · 겉싸개' },
      { id: 'b-b5', t: '아기 수건 3장' },
      { id: 'b-b6', t: '손싸개 · 양말 · 모자' },
      { id: 'b-b7', t: '젖병 · 분유 (병원 지시 시)' },
      { id: 'b-b8', t: '로션 · 크림' },
      { id: 'b-b9', t: '초점책 · 장난감' },
      { id: 'b-b10', t: '디데이 달력' },
      { id: 'b-b11', t: 'D판테놀' },
      { id: 'b-b12', t: '아기 영양제 (비타민D · 유산균)', note: '병원 지정 여부 확인 후 미리 구매 추천' },
      { id: 'b-b13', t: '가제손수건 10장 · 천기저귀 2장' },
      { id: 'b-b14', t: '쪽쪽이' },
      { id: 'b-b15', t: '온습도계' },
      { id: 'b-b16', t: '스와들파우치 / 스와들업', note: '모자동실 시 유용' }
    ] },
    { id: 'bag-dad', title: '아빠용', short: '아빠용', icon: '🧢', cat: 'etc', items: [
      { id: 'b-d1', t: '여벌 옷 1벌' },
      { id: 'b-d2', t: '충전기 · 보조배터리' },
      { id: 'b-d3', t: '간식 · 물' },
      { id: 'b-d4', t: '현금 · 카드' },
      { id: 'b-d5', t: '카시트 (퇴원길)' },
      { id: 'b-d6', t: '가족 연락처 메모' },
      { id: 'b-d7', t: '보호자 개인수건' },
      { id: 'b-d8', t: '보호자 세면도구' },
      { id: 'b-d9', t: '보호자 슬리퍼' }
    ] },
    { id: 'bag-doc', title: '서류', short: '서류', icon: '📄', cat: 'etc', items: [
      { id: 'b-s1', t: '신분증 (부부 모두)', star: 1 },
      { id: 'b-s2', t: '산모수첩', star: 1 },
      { id: 'b-s3', t: '건강보험증 · 국민행복카드' },
      { id: 'b-s4', t: '출생신고서 (병원 작성분)' },
      { id: 'b-s5', t: '가족관계증명서 (필요 시)' },
      { id: 'b-s6', t: '보호자 연락처' },
      { id: 'b-s7', t: '병원 분만 안내서' }
    ] }
  ];

  /* ───────── 상태 ───────── */
  var state = { budgetGoal: null, jpyRate: DEFAULT_RATE, items: {}, filter: 'all', q: '', sort: 'recent' };
  var pickState = { tab: 'quick', bagCat: 'all' };   /* 불러오기 시트 : 살 것 / 출산가방 */
  var bagLive = { custom: {}, deleted: {}, t: 0 };   /* 스토리에서 추가·삭제한 출산가방 상태 */
  var remote = { budgetGoal: null, jpyRate: null, items: {} };
  var pending = [];          /* { path, method, value } */
  var recent = {};           /* id → { t, del } — 방금 쓴 값이 되살아나지 않게 */
  var tombstones = {};       /* 내가 지운 id — 서버에 반영되기 전 옛 값이 되살아나지 않게 */
  var recentScalar = {};     /* '/budgetGoal' | '/jpyRate' → t */
  var syncState = 'checking';
  var editingId = null;
  var formCat = 'online';
  var es = null, esRetry = 0, esTimer = null;
  var flushing = false, retryTimer = null;
  var toastTimer = null;
  var guardedTimer = null;
  var armTimer = null, armedId = null;

  /* ───────── 작은 도우미 ───────── */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }
  function won(n) { return Math.round(n || 0).toLocaleString('ko-KR'); }
  function shortWon(n) {
    n = Math.round(n || 0);
    if (n >= 100000000) return (n / 100000000).toFixed(1).replace(/\.0$/, '') + '억';
    if (n >= 10000) return (n / 10000).toFixed(n >= 1000000 ? 0 : 1).replace(/\.0$/, '') + '만';
    return won(n);
  }
  function digits(s) { return String(s == null ? '' : s).replace(/[^\d]/g, ''); }
  function numOrNull(v) {
    var n = (typeof v === 'number') ? v : parseFloat(String(v == null ? '' : v).replace(/,/g, ''));
    return (isFinite(n) && n > 0) ? n : null;
  }
  function rate() { return (state.jpyRate && state.jpyRate > 0) ? state.jpyRate : DEFAULT_RATE; }
  function krwOf(it) {
    if (!it) return 0;
    var a = Number(it.amount) || 0;
    return it.currency === 'JPY' ? Math.round(a * rate() / 100) : Math.round(a);
  }
  function todayStr() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function dateLabel(s) {
    if (!s) return '';
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (!m) return s;
    return Number(m[1]) + '. ' + Number(m[2]) + '. ' + Number(m[3]) + '.';
  }
  function byId(id) { return state.items[id] || null; }
  function list() { return Object.keys(state.items).map(function (k) { return state.items[k]; }); }
  function sortItems(arr) {
    if (state.sort === 'amount') {
      return arr.sort(function (a, b) { return krwOf(b) - krwOf(a) || (b.createdAt || 0) - (a.createdAt || 0); });
    }
    if (state.sort === 'name') {
      return arr.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ko'); });
    }
    return arr.sort(function (a, b) {
      return String(b.date || '').localeCompare(String(a.date || '')) || (b.createdAt || 0) - (a.createdAt || 0);
    });
  }
  function uid() {
    return 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function catOf(id) { return CAT[id] || CAT.etc; }
  function normItem(id, v) {
    var o = {
      id: id,
      name: String(v.name || v.n || ''),
      amount: Number(v.amount != null ? v.amount : v.a) || 0,
      currency: (v.currency === 'JPY' || v.c === 'JPY') ? 'JPY' : 'KRW',
      category: CAT[v.category || v.cat] ? (v.category || v.cat) : 'etc',
      date: String(v.date || v.d || ''),
      qty: v.qty != null ? String(v.qty) : '',
      memo: String(v.memo || v.m || ''),
      createdAt: Number(v.createdAt || v.t) || 0,
      updatedAt: Number(v.updatedAt || v.u) || 0
    };
    return o;
  }

  /* ───────── 이 폰 저장 ───────── */
  function persist() {
    try {
      localStorage.setItem(LS, JSON.stringify({
        budgetGoal: state.budgetGoal,
        jpyRate: state.jpyRate,
        items: state.items,
        pending: pending
      }));
    } catch (e) {}
  }
  function loadLocal() {
    try {
      var raw = localStorage.getItem(LS);
      if (!raw) return;
      var v = JSON.parse(raw);
      if (!v) return;
      if (v.budgetGoal != null) state.budgetGoal = numOrNull(v.budgetGoal);
      var r = parseFloat(v.jpyRate);
      if (isFinite(r) && r > 0) state.jpyRate = r;
      var its = v.items || {};
      if (Array.isArray(its)) {
        var m = {};
        its.forEach(function (x) { if (x && x.id) m[x.id] = normItem(x.id, x); });
        its = m;
      }
      state.items = {};
      Object.keys(its).forEach(function (id) { state.items[id] = normItem(id, its[id]); });
      if (Array.isArray(v.pending)) pending = v.pending.filter(function (op) { return op && op.path; });
    } catch (e) {}
  }

  /* ───────── 동기화 표시 ───────── */
  function setSync(s) {
    syncState = s;
    var b = $('syncBadge'), t = $('syncText');
    if (!b || !t) return;
    b.setAttribute('data-s', s);
    if (s === 'ok') t.textContent = '두 폰 실시간 동기화 중';
    else if (s === 'local') t.textContent = '이 폰에만 저장 중 · 연결되면 올라가요';
    else t.textContent = '연결하는 중…';
    var foot = $('footState');
    if (foot) foot.textContent = (s === 'ok') ? ' · 지금 두 폰이 같은 기록을 보고 있어요' : ' · 연결되면 자동으로 맞춰져요';
  }

  /* ───────── Firebase 쓰기 ───────── */
  function hasPending(path) {
    for (var i = 0; i < pending.length; i += 1) if (pending[i].path === path) return true;
    return false;
  }
  function queue(op) {
    pending.push(op);
    persist();
    flush();
  }
  function send(op) {
    var opt = { method: op.method, cache: 'no-store' };
    if (op.method !== 'DELETE') {
      opt.headers = { 'Content-Type': 'application/json' };
      opt.body = JSON.stringify(op.value == null ? null : op.value);
    }
    return fetch(FB + op.path + '.json', opt).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r;
    });
  }
  function flush() {
    if (flushing || !pending.length) return;
    if (navigator.onLine === false) { setSync('local'); return; }
    flushing = true;
    var op = pending[0];
    send(op).then(function () {
      pending.shift();
      flushing = false;
      persist();
      setSync('ok');
      if (pending.length) flush();
    }).catch(function () {
      flushing = false;
      setSync('local');
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = setTimeout(flush, 6000);
    });
  }

  /* ───────── Firebase 읽기 (SSE) ───────── */
  function deepSet(obj, path, val) {
    var segs = String(path || '').split('/').filter(function (s) { return s !== ''; });
    if (!segs.length) return obj;
    var cur = obj;
    for (var i = 0; i < segs.length - 1; i += 1) {
      var k = segs[i];
      if (!cur[k] || typeof cur[k] !== 'object') cur[k] = {};
      cur = cur[k];
    }
    var last = segs[segs.length - 1];
    if (val === null || val === undefined) delete cur[last];
    else cur[last] = val;
    return obj;
  }
  function remoteModel(data) {
    if (!data || typeof data !== 'object') data = {};
    var items = (data.items && typeof data.items === 'object') ? data.items : {};
    delete items._probe;
    return { budgetGoal: data.budgetGoal, jpyRate: data.jpyRate, items: items };
  }
  function onPut(msg) {
    var path = msg.path || '/';
    if (path === '/') remote = remoteModel(msg.data);
    else deepSet(remote, path, msg.data);
    applyRemote();
  }
  function onPatch(msg) {
    var data = msg.data || {};
    Object.keys(data).forEach(function (p) { deepSet(remote, p, data[p]); });
    applyRemote();
  }
  function applyRemote() {
    if (!hasPending('/budgetGoal') && !(recentScalar['/budgetGoal'] && Date.now() - recentScalar['/budgetGoal'] < TOMB_MS)) {
      state.budgetGoal = numOrNull(remote.budgetGoal);
    }
    if (!hasPending('/jpyRate') && !(recentScalar['/jpyRate'] && Date.now() - recentScalar['/jpyRate'] < TOMB_MS)) {
      var r = numOrNull(remote.jpyRate);
      if (r) state.jpyRate = r;
    }
    var incoming = {};
    var ri = remote.items || {};
    Object.keys(ri).forEach(function (id) {
      var v = ri[id];
      if (!v || typeof v !== 'object') return;
      var rec = recent[id];
      if (rec && rec.del && Date.now() - rec.t < TOMB_MS) return;
      if (tombstones[id]) return;
      incoming[id] = normItem(id, v);
    });
    Object.keys(tombstones).forEach(function (id) { if (!ri[id]) delete tombstones[id]; });
    var now = Date.now();
    var guarded = false;
    Object.keys(state.items).forEach(function (id) {
      if (incoming[id] || tombstones[id]) return;
      var rec = recent[id];
      if (rec && rec.del) return;
      if (hasPending('/items/' + id)) { incoming[id] = state.items[id]; guarded = true; return; }
      if (rec && now - rec.t < TOMB_MS) { incoming[id] = state.items[id]; guarded = true; }
    });
    state.items = incoming;
    persist();
    renderAll();
    /* 방금 쓴 항목을 잠시 지켜 준 뒤, 그 사이 다른 폰이 지웠다면 그때 반영한다 */
    if (guarded && !guardedTimer) {
      guardedTimer = setTimeout(function () {
        guardedTimer = null;
        if (!pending.length) applyRemote();
      }, TOMB_MS + 400);
    }
  }

  function connect() {
    if (esTimer) { clearTimeout(esTimer); esTimer = null; }
    if (typeof EventSource === 'undefined') { setSync('local'); return; }
    if (es) { try { es.close(); } catch (e) {} es = null; }
    try { es = new EventSource(FB + '.json'); } catch (e) { setSync('local'); return; }
    es.onopen = function () { esRetry = 0; setSync(pending.length ? 'local' : 'ok'); flush(); };
    es.addEventListener('put', function (e) {
      try { onPut(JSON.parse(e.data)); } catch (err) {}
    });
    es.addEventListener('patch', function (e) {
      try { onPatch(JSON.parse(e.data)); } catch (err) {}
    });
    es.addEventListener('keep-alive', function () {});
    es.addEventListener('cancel', function () { setSync('local'); });
    es.onerror = function () {
      setSync(pending.length ? 'local' : 'checking');
      try { es.close(); } catch (e) {}
      es = null;
      esRetry = Math.min(esRetry + 1, 6);
      esTimer = setTimeout(connect, 1200 * Math.pow(1.7, esRetry));
    };
  }

  function fetchAll() {
    return fetch(FB + '.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then(function (data) {
      remote = remoteModel(data);
      applyRemote();
      setSync(pending.length ? 'local' : 'ok');
      flush();
    }).catch(function () { setSync('local'); });
  }

  /* ───────── 렌더 : 요약 ───────── */
  function renderSummary() {
    var arr = list();
    var total = 0, sums = {};
    CATS.forEach(function (c) { sums[c.id] = 0; });
    arr.forEach(function (it) {
      var v = krwOf(it);
      total += v;
      sums[it.category] = (sums[it.category] || 0) + v;
    });
    $('sumTotal').textContent = won(total);
    $('sumCount').textContent = arr.length;

    var present = CATS.filter(function (c) { return sums[c.id] > 0; })
      .sort(function (a, b) { return sums[b.id] - sums[a.id]; });
    var meta = $('sumCats');
    if (!present.length) meta.textContent = '아직 기록 없음';
    else if (present.length === 1) meta.textContent = present[0].label;
    else meta.textContent = present[0].label + ' 외 ' + (present.length - 1) + '곳';

    var bar = $('sumBar');
    bar.innerHTML = '';
    if (!total) {
      bar.style.background = '#F3EAD8';
    } else {
      bar.style.background = 'transparent';
      present.forEach(function (c) {
        var s = document.createElement('span');
        s.style.width = (sums[c.id] / total * 100) + '%';
        s.style.background = c.c;
        s.title = c.label + ' ' + won(sums[c.id]) + '원';
        bar.appendChild(s);
      });
    }

    var lg = $('sumLegend');
    lg.innerHTML = CATS.map(function (c) {
      var v = sums[c.id] || 0;
      var pct = total ? Math.round(v / total * 100) : 0;
      return '<li' + (v ? '' : ' class="is-zero"') + '>' +
        '<span class="legend__dot" style="background:' + c.c + '"></span>' +
        '<span class="legend__n">' + c.label + '</span>' +
        '<span class="legend__v">' + (v ? shortWon(v) + '원' + (pct ? ' · ' + pct + '%' : '') : '—') + '</span>' +
        '</li>';
    }).join('');
  }

  /* ───────── 렌더 : 목표 예산 ───────── */
  function renderGoal() {
    var box = $('goalBox');
    var total = list().reduce(function (s, it) { return s + krwOf(it); }, 0);
    var goal = state.budgetGoal;
    if (!goal) {
      box.innerHTML =
        '<button class="goal__empty" type="button" id="goalOpen">' +
          '<span class="plus" aria-hidden="true">+</span>' +
          '<span>목표 예산 <b>눌러서 입력</b> — 비워 두어도 괜찮아요</span>' +
        '</button>';
      return;
    }
    var pctRaw = goal > 0 ? (total / goal * 100) : 0;
    var pct = Math.round(pctRaw * 10) / 10;
    var over = total > goal;
    var left = goal - total;
    box.innerHTML =
      '<div class="goalcard' + (over ? ' is-over' : '') + '">' +
        '<div class="goalcard__top">' +
          '<div><p class="goalcard__lab">목표 예산</p>' +
          '<p class="goalcard__goal">' + won(goal) + '원</p></div>' +
          '<button class="goalcard__edit" type="button" id="goalOpen">수정</button>' +
        '</div>' +
        '<div class="goalcard__row">' +
          '<span class="goalcard__left">' + (over ? '예산 초과 ' : '남은 예산 ') +
            '<b>' + won(Math.abs(left)) + '원</b></span>' +
          '<span class="goalcard__pct">' + (pct % 1 === 0 ? pct.toFixed(0) : pct.toFixed(1)) + '% 사용</span>' +
        '</div>' +
        '<div class="track"><div class="track__fill" style="width:' + Math.min(100, Math.max(0, pctRaw)).toFixed(1) + '%"></div></div>' +
        (over
          ? '<p class="goalcard__note">목표를 ' + won(total - goal) + '원 넘었어요. 예산을 다시 잡아 볼까요?</p>'
          : '<p class="goalcard__note">' + (pct >= 80 ? '예산의 ' + Math.round(pctRaw) + '%를 썼어요 — 남은 금액을 확인해 보세요.' : '아직 ' + won(left) + '원 쓸 수 있어요.') + '</p>') +
      '</div>';
  }

  /* ───────── 렌더 : 구매처 칩 ───────── */
  function renderChips() {
    var arr = list(), sums = {};
    CATS.forEach(function (c) { sums[c.id] = 0; });
    var total = 0;
    arr.forEach(function (it) { var v = krwOf(it); sums[it.category] += v; total += v; });
    var html = '<button class="chip' + (state.filter === 'all' ? ' is-on' : '') + '" type="button" data-cat="all">전체 <span class="chip__sum">' + (total ? shortWon(total) : '0') + '</span></button>';
    CATS.forEach(function (c) {
      html += '<button class="chip' + (state.filter === c.id ? ' is-on' : '') + '" type="button" data-cat="' + c.id + '">' +
        c.label + ' <span class="chip__sum">' + (sums[c.id] ? shortWon(sums[c.id]) : '0') + '</span></button>';
    });
    $('catChips').innerHTML = html;
  }

  /* ───────── 렌더 : 목록 ───────── */
  function visibleItems() {
    var q = state.q.trim().toLowerCase();
    var arr = list().filter(function (it) {
      if (state.filter !== 'all' && it.category !== state.filter) return false;
      if (!q) return true;
      return (it.name + ' ' + it.memo).toLowerCase().indexOf(q) >= 0;
    });
    return sortItems(arr);
  }

  function renderList() {
    var arr = visibleItems();
    var box = $('list');
    var empty = $('empty');
    var sum = arr.reduce(function (s, it) { return s + krwOf(it); }, 0);
    $('listTitle').textContent = state.filter === 'all' ? '구매 내역' : catOf(state.filter).label + ' 구매 내역';
    $('listSum').textContent = arr.length ? arr.length + '건 · ' + won(sum) + '원' : '';

    if (!arr.length) {
      box.innerHTML = '';
      empty.hidden = false;
      var any = list().length > 0;
      empty.querySelector('.empty__t').textContent = any ? '조건에 맞는 기록이 없어요' : '아직 기록이 없어요';
      empty.querySelector('.empty__s').innerHTML = any
        ? '검색어를 지우거나 <b>전체</b> 칩을 눌러 보세요.'
        : '산 물건부터 하나씩 적어 보세요.<br><b>+ 구매 내역 추가</b>로 금액만 넣으면 돼요.';
      return;
    }
    empty.hidden = true;
    box.innerHTML = arr.map(itemCard).join('');
  }

  function itemCard(it) {
    var c = catOf(it.category);
    var krw = krwOf(it);
    var meta = '<span class="tag tag--cat">' + c.label + '</span>';
    if (it.date) meta += '<span class="tag">' + esc(dateLabel(it.date)) + '</span>';
    if (it.currency === 'JPY') meta += '<span class="tag tag--jpy">¥' + won(it.amount) + '</span>';
    if (it.qty && String(it.qty) !== '1') meta += '<span class="tag tag--qty">' + esc(it.qty) + '개</span>';
    return '<article class="it" data-id="' + esc(it.id) + '" style="--cc:' + c.c + ';--cc-ink:' + c.ink + ';--cc-soft:' + c.soft + ';--cc-line:' + c.line + '">' +
      '<div class="it__top">' +
        '<h3 class="it__name">' + esc(it.name) + '</h3>' +
        '<p class="it__amt">' + won(krw) + '<em>원</em></p>' +
      '</div>' +
      '<div class="it__meta">' + meta + '</div>' +
      (it.memo ? '<p class="it__memo">' + esc(it.memo) + '</p>' : '') +
      '<div class="it__act">' +
        '<button class="it__btn" type="button" data-act="edit" aria-label="' + esc(it.name) + ' 수정">수정</button>' +
        '<button class="it__btn it__btn--del" type="button" data-act="del" aria-label="' + esc(it.name) + ' 삭제">삭제</button>' +
      '</div>' +
    '</article>';
  }

  function renderRate() {
    var r = rate();
    $('rateView').textContent = (Math.round(r * 10) / 10).toLocaleString('ko-KR');
  }

  function renderAll() {
    renderSummary();
    renderGoal();
    renderChips();
    renderList();
    renderRate();
  }

  /* ───────── 시트 열고 닫기 ───────── */
  function openSheet(id) {
    var s = $(id);
    if (!s) return;
    s.hidden = false;
    requestAnimationFrame(function () { s.classList.add('is-open'); });
    var first = s.querySelector('input:not([type="hidden"]), textarea, select');
    if (first && id === 'formSheet') setTimeout(function () { try { first.focus({ preventScroll: true }); } catch (e) {} }, 260);
  }
  function closeSheet(s) {
    if (!s) return;
    s.classList.remove('is-open');
    setTimeout(function () {
      s.hidden = true;
      if (s.id === 'formSheet') { editingId = null; $('formErr').hidden = true; }
    }, 220);
  }
  function closeAllSheets() {
    Array.prototype.forEach.call(document.querySelectorAll('.sheet'), function (s) {
      if (!s.hidden) closeSheet(s);
    });
  }

  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    requestAnimationFrame(function () { t.classList.add('is-on'); });
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      t.classList.remove('is-on');
      setTimeout(function () { t.hidden = true; }, 220);
    }, 2200);
  }

  /* ───────── 입력 폼 ───────── */
  function renderCatSeg() {
    $('fCat').innerHTML = CATS.map(function (c) {
      return '<button class="seg__b' + (formCat === c.id ? ' is-on' : '') + '" type="button" role="radio" aria-checked="' + (formCat === c.id) + '" data-fcat="' + c.id + '">' + c.label + '</button>';
    }).join('');
  }
  function convertHint() {
    var cur = $('fCurrency').value;
    var a = Number(digits($('fAmount').value)) || 0;
    var hint = $('fConvert');
    if (cur === 'JPY') {
      var krw = Math.round(a * rate() / 100);
      hint.innerHTML = a
        ? '¥' + won(a) + ' × ' + (Math.round(rate() * 10) / 10) + '원/100엔 ≈ <b>' + won(krw) + '원</b>'
        : '엔화 금액을 넣으면 <b>' + (Math.round(rate() * 10) / 10) + '원/100엔</b>으로 원화를 함께 계산해요';
    } else {
      hint.innerHTML = '원화 그대로 합산돼요 · 엔화는 통화를 <b>엔 JPY</b>로 바꿔 주세요';
    }
  }
  function openForm(pre, editItem) {
    editingId = editItem ? editItem.id : null;
    $('formTitle').textContent = editItem ? '구매 내역 수정' : '구매 내역 추가';
    $('btnSave').textContent = editItem ? '수정 저장' : '저장';
    $('fName').value = editItem ? editItem.name : (pre && pre.name) || '';
    var amt = editItem ? editItem.amount : (pre && pre.amount);
    $('fAmount').value = amt ? won(amt) : '';
    $('fCurrency').value = (editItem ? editItem.currency : (pre && pre.currency)) || 'KRW';
    formCat = (editItem ? editItem.category : (pre && pre.category)) || 'online';
    $('fDate').value = editItem ? (editItem.date || todayStr()) : todayStr();
    $('fQty').value = editItem ? (editItem.qty || '') : '';
    $('fMemo').value = editItem ? (editItem.memo || '') : ((pre && pre.memo) || '');
    $('formErr').hidden = true;
    renderCatSeg();
    convertHint();
    openSheet('formSheet');
  }

  function saveForm(e) {
    e.preventDefault();
    var name = $('fName').value.trim();
    var amount = Number(digits($('fAmount').value));
    var err = $('formErr');
    if (!name) { err.textContent = '물품명을 적어 주세요.'; err.hidden = false; $('fName').focus(); return; }
    if (!amount) { err.textContent = '금액을 숫자로 적어 주세요.'; err.hidden = false; $('fAmount').focus(); return; }
    var now = Date.now();
    var id = editingId || uid();
    var old = editingId ? byId(editingId) : null;
    var it = {
      name: name,
      amount: amount,
      currency: $('fCurrency').value === 'JPY' ? 'JPY' : 'KRW',
      category: CAT[formCat] ? formCat : 'etc',
      date: $('fDate').value || todayStr(),
      qty: digits($('fQty').value) || '',
      memo: $('fMemo').value.trim(),
      createdAt: old ? old.createdAt : now,
      updatedAt: now
    };
    state.items[id] = normItem(id, it);
    recent[id] = { t: now, del: false };
    persist();
    queue({ path: '/items/' + id, method: 'PUT', value: state.items[id] });
    renderAll();
    closeSheet($('formSheet'));
    var card = document.querySelector('.it[data-id="' + id + '"]');
    if (card) card.classList.add('is-new');
    toast(editingId ? '수정했어요' : '저장했어요 · ' + won(krwOf(state.items[id])) + '원');
    editingId = null;
  }

  /* ───────── 살 것에서 불러오기 · 출산가방 ───────── */
  var pickIndex = {};        /* 지금 그린 목록의 key → 입력창에 채울 값 */
  var bagFetching = false;

  /* '솔리디아 압박스타킹 94,250원' → 이름과 금액으로 나눠요 */
  function splitPrice(text) {
    var raw = String(text == null ? '' : text);
    var m = /^(.*?)\s*([\d,]{2,})\s*원\s*$/.exec(raw);
    if (!m) return { name: raw.trim(), amount: 0 };
    var a = Number(digits(m[2]));
    if (!a) return { name: raw.trim(), amount: 0 };
    return { name: m[1].trim(), amount: a };
  }

  /* 스토리 화면과 같은 목록 — 기본 항목에서 지운 것 빼고, 직접 추가한 것을 담은 순서로 붙여요 */
  function bagGroups() {
    var custom = (bagLive && bagLive.custom) || {};
    var deleted = (bagLive && bagLive.deleted) || {};
    return BAG.map(function (g) {
      var base = g.items.filter(function (it) {
        var d = deleted[it.id];
        return !(d && d.d);
      }).map(function (it) {
        var p = splitPrice(it.t);
        return {
          key: 'bag:' + it.id, name: p.name, amount: p.amount,
          note: it.note || '', star: !!it.star, custom: false,
          currency: 'KRW', cat: CAT[it.cat] ? it.cat : g.cat
        };
      });
      var mine = Object.keys(custom).filter(function (id) {
        var c = custom[id];
        return c && !c.d && c.g === g.id && c.x;
      }).sort(function (a, b) {
        return (Number(custom[b].t) || 0) - (Number(custom[a].t) || 0);
      }).map(function (id) {
        var c = custom[id];
        return {
          key: 'bag:' + id, name: String(c.x), amount: 0,
          note: String(c.n || ''), star: false, custom: true,
          currency: 'KRW', cat: CAT[g.cat] ? g.cat : 'online'
        };
      });
      return { g: g, items: base.concat(mine) };
    });
  }
  function bagTotal() {
    return bagGroups().reduce(function (s, grp) { return s + grp.items.length; }, 0);
  }

  function pickRow(x, hadNames) {
    pickIndex[x.key] = x;
    var c = catOf(x.cat);
    var price = x.amount
      ? (x.currency === 'JPY' ? '¥' + won(x.amount) : won(x.amount) + '원')
      : (x.hint ? '금액은 나중에' : '');
    var had = hadNames[x.name] ? '<span class="pick__had">기록 있음</span>' : '';
    return '<button class="pick" type="button" data-pick="' + esc(x.key) + '" style="--cc:' + c.c + '">' +
      '<span class="pick__dot" aria-hidden="true"></span>' +
      '<span class="pick__n">' + esc(x.name) +
        (x.star ? ' <span class="pick__star" aria-hidden="true">⭐</span>' : '') +
        (x.note ? '<em class="pick__note">' + esc(x.note) + '</em>' : '') +
      '</span>' + had +
      (price ? '<span class="pick__p">' + esc(price) + '</span>' : '') +
      '<span class="pick__go" aria-hidden="true">›</span>' +
    '</button>';
  }

  function renderPick(q) {
    q = (q || '').trim().toLowerCase();
    pickIndex = {};
    var hadNames = {};
    list().forEach(function (it) { hadNames[it.name] = 1; });
    var html = '';

    if (pickState.tab === 'bag') {
      bagGroups().forEach(function (grp) {
        if (pickState.bagCat !== 'all' && grp.g.id !== pickState.bagCat) return;
        var hits = grp.items.filter(function (x) {
          return !q || (x.name + ' ' + x.note).toLowerCase().indexOf(q) >= 0;
        });
        if (!hits.length) return;
        html += '<p class="pickgroup">' + grp.g.icon + ' ' + esc(grp.g.title) + ' <b>' + hits.length + '</b></p>';
        hits.forEach(function (x) { html += pickRow(x, hadNames); });
      });
      $('pickList').innerHTML = html || '<p class="pickgroup">찾는 품목이 없어요</p>';
      return;
    }

    var n = 0;
    QUICK.forEach(function (g) {
      var hits = g.items.filter(function (x) { return !q || x.n.toLowerCase().indexOf(q) >= 0; });
      if (!hits.length) return;
      html += '<p class="pickgroup">' + esc(g.group) + '</p>';
      hits.forEach(function (x) {
        html += pickRow({
          key: 'quick:' + (n++), name: x.n, amount: x.a || 0,
          currency: x.cur || 'KRW', note: '', star: false, cat: x.cat, hint: !x.a
        }, hadNames);
      });
    });
    $('pickList').innerHTML = html || '<p class="pickgroup">찾는 품목이 없어요</p>';
  }

  function renderBagChips() {
    var box = $('bagChips');
    if (!box) return;
    if (pickState.tab !== 'bag') { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    var groups = bagGroups();
    var total = 0;
    groups.forEach(function (grp) { total += grp.items.length; });
    var html = '<button class="bagchip' + (pickState.bagCat === 'all' ? ' is-on' : '') + '" type="button" data-bagcat="all">전체 ' + total + '</button>';
    groups.forEach(function (grp) {
      html += '<button class="bagchip' + (pickState.bagCat === grp.g.id ? ' is-on' : '') + '" type="button" data-bagcat="' + grp.g.id + '">' +
        grp.g.icon + ' ' + esc(grp.g.short) + ' ' + grp.items.length + '</button>';
    });
    box.innerHTML = html;
  }

  function renderPickTabs() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-ptab]'), function (b) {
      var on = b.getAttribute('data-ptab') === pickState.tab;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var cnt = $('pickCount');
    if (cnt) cnt.textContent = bagTotal();
    renderBagChips();
    var note = $('pickNote');
    if (note) {
      note.textContent = pickState.tab === 'bag'
        ? (bagLive.t ? '토실이 스토리 출산가방과 같은 목록이에요 · 직접 추가하거나 지운 것도 함께 반영돼요' : '출산가방 기본 목록이에요 · 불러온 뒤 구매처와 금액은 입력창에서 고칠 수 있어요')
        : '가격이 적힌 품목은 금액도 함께 채워 둬요 — 영수증 보고 고치면 돼요.';
    }
  }

  function pickItem(key) {
    var x = pickIndex[key];
    if (!x) return;
    closeAllSheets();
    setTimeout(function () {
      openForm({
        name: x.name, category: x.cat, currency: x.currency || 'KRW',
        amount: x.amount || 0, memo: x.note || ''
      });
    }, 180);
  }

  /* ── 출산가방 라이브 상태 (읽기 전용) ── */
  function bagFetch(name) {
    return fetch(BAG_FB + name + '.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    });
  }
  function applyBagState(custom, deleted) {
    bagLive = {
      custom: (custom && typeof custom === 'object') ? custom : {},
      deleted: (deleted && typeof deleted === 'object') ? deleted : {},
      t: Date.now()
    };
    try {
      localStorage.setItem(BAG_LS, JSON.stringify({ custom: bagLive.custom, deleted: bagLive.deleted, t: bagLive.t }));
    } catch (e) {}
    var sheet = $('pickSheet');
    if (sheet && !sheet.hidden) {
      renderPickTabs();
      if (pickState.tab === 'bag') renderPick($('pickQ').value);
    }
  }
  function loadBagCache() {
    try {
      var raw = localStorage.getItem(BAG_LS);
      if (!raw) return;
      var v = JSON.parse(raw);
      if (!v) return;
      bagLive = {
        custom: (v.custom && typeof v.custom === 'object') ? v.custom : {},
        deleted: (v.deleted && typeof v.deleted === 'object') ? v.deleted : {},
        t: Number(v.t) || 0
      };
    } catch (e) {}
  }
  function fetchBagState() {
    if (bagFetching) return;
    bagFetching = true;
    Promise.all([bagFetch('bagCustom'), bagFetch('bagDeleted')]).then(function (res) {
      bagFetching = false;
      applyBagState(res[0], res[1]);
    }).catch(function () {
      /* 권한·연결이 막히면 이 폰에 남은 상태 → 기본 75개로 그대로 동작 */
      bagFetching = false;
    });
  }

  /* ───────── 삭제(2회 탭) ───────── */
  function deleteItem(id) {
    var it = byId(id);
    if (!it) return;
    delete state.items[id];
    recent[id] = { t: Date.now(), del: true };
    tombstones[id] = 1;
    persist();
    queue({ path: '/items/' + id, method: 'DELETE' });
    renderAll();
    toast('삭제했어요 · 두 폰에서도 사라져요');
  }

  /* ───────── 목표·환율 시트 ───────── */
  function openGoal() {
    $('gAmount').value = state.budgetGoal ? won(state.budgetGoal) : '';
    openSheet('goalSheet');
    setTimeout(function () { try { $('gAmount').focus({ preventScroll: true }); } catch (e) {} }, 260);
  }
  function saveGoal(e) {
    e.preventDefault();
    var raw = digits($('gAmount').value);
    var val = raw ? Number(raw) : null;
    state.budgetGoal = val && val > 0 ? val : null;
    recentScalar['/budgetGoal'] = Date.now();
    persist();
    if (state.budgetGoal) queue({ path: '/budgetGoal', method: 'PUT', value: state.budgetGoal });
    else queue({ path: '/budgetGoal', method: 'DELETE' });
    renderAll();
    closeSheet($('goalSheet'));
    toast(state.budgetGoal ? '목표 예산 ' + won(state.budgetGoal) + '원' : '목표 예산을 비웠어요');
  }
  function openRate() {
    $('rAmount').value = (Math.round(rate() * 10) / 10).toString();
    openSheet('rateSheet');
  }
  function saveRate(e) {
    e.preventDefault();
    var v = parseFloat(String($('rAmount').value).replace(/[^\d.]/g, ''));
    if (!isFinite(v) || v <= 0 || v > 10000) { $('rAmount').focus(); return; }
    state.jpyRate = Math.round(v * 100) / 100;
    recentScalar['/jpyRate'] = Date.now();
    persist();
    queue({ path: '/jpyRate', method: 'PUT', value: state.jpyRate });
    renderAll();
    closeSheet($('rateSheet'));
    toast('환율 100엔 = ' + (Math.round(state.jpyRate * 10) / 10) + '원');
  }

  /* ───────── 이벤트 연결 ───────── */
  function bind() {
    $('btnAdd').addEventListener('click', function () { openForm(null, null); });
    $('btnPick').addEventListener('click', function () {
      $('pickQ').value = '';
      pickState.tab = 'quick';
      pickState.bagCat = 'all';
      renderPickTabs();
      renderPick('');
      openSheet('pickSheet');
      fetchBagState();
    });
    $('pickQ').addEventListener('input', function (e) { renderPick(e.target.value); });
    $('pickTabs').addEventListener('click', function (e) {
      var b = e.target.closest('[data-ptab]');
      if (!b) return;
      var tab = b.getAttribute('data-ptab');
      if (tab === pickState.tab) return;
      pickState.tab = tab;
      pickState.bagCat = 'all';
      $('pickQ').value = '';
      renderPickTabs();
      renderPick('');
      if (tab === 'bag') fetchBagState();
    });
    $('bagChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-bagcat]');
      if (!b) return;
      pickState.bagCat = b.getAttribute('data-bagcat');
      renderBagChips();
      renderPick($('pickQ').value);
    });
    $('pickList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-pick]');
      if (b) pickItem(b.getAttribute('data-pick'));
    });

    $('catChips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-cat]');
      if (!b) return;
      state.filter = b.getAttribute('data-cat');
      renderChips();
      renderList();
    });

    $('q').addEventListener('input', function (e) { state.q = e.target.value; renderList(); });
    $('sort').addEventListener('change', function (e) { state.sort = e.target.value; renderList(); });

    $('list').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var card = b.closest('.it');
      if (!card) return;
      var id = card.getAttribute('data-id');
      if (b.getAttribute('data-act') === 'edit') { var it = byId(id); if (it) openForm(null, it); return; }
      if (armedId === id) {
        if (armTimer) clearTimeout(armTimer);
        armedId = null;
        deleteItem(id);
        return;
      }
      if (armTimer) clearTimeout(armTimer);
      Array.prototype.forEach.call(document.querySelectorAll('.it__btn--del.is-armed'), function (x) {
        x.classList.remove('is-armed'); x.textContent = '삭제';
      });
      armedId = id;
      b.classList.add('is-armed');
      b.textContent = '정말 삭제?';
      armTimer = setTimeout(function () {
        b.classList.remove('is-armed'); b.textContent = '삭제'; armedId = null;
      }, 3200);
    });

    $('itemForm').addEventListener('submit', saveForm);
    $('goalForm').addEventListener('submit', saveGoal);
    $('rateForm').addEventListener('submit', saveRate);

    $('fCat').addEventListener('click', function (e) {
      var b = e.target.closest('[data-fcat]');
      if (!b) return;
      formCat = b.getAttribute('data-fcat');
      renderCatSeg();
    });
    $('fAmount').addEventListener('input', function (e) {
      var d = digits(e.target.value);
      var caretEnd = e.target.selectionStart === e.target.value.length;
      e.target.value = d ? Number(d).toLocaleString('ko-KR') : '';
      if (caretEnd) { try { e.target.setSelectionRange(e.target.value.length, e.target.value.length); } catch (err) {} }
      convertHint();
    });
    $('fCurrency').addEventListener('change', convertHint);

    document.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) {
        var s = e.target.closest('.sheet');
        if (s) closeSheet(s);
      }
      if (e.target.closest('#goalOpen')) openGoal();
      if (e.target.closest('#rateEdit')) openRate();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        var open = document.querySelector('.sheet.is-open');
        if (open) closeSheet(open);
      }
    });

    $('fabTop').addEventListener('click', function (e) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    window.addEventListener('scroll', function () {
      var b = $('fabTop');
      if (b) b.classList.toggle('is-on', window.scrollY > 200);
    }, { passive: true });

    window.addEventListener('online', function () { setSync(pending.length ? 'local' : 'checking'); flush(); fetchAll(); });
    window.addEventListener('offline', function () { setSync('local'); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') { fetchAll(); if (!es) connect(); }
    });
  }

  /* ───────── 시작 ───────── */
  loadLocal();
  loadBagCache();
  bind();
  renderAll();
  setSync('checking');
  fetchAll().then(function () { connect(); flush(); });
  setInterval(function () {
    if (document.visibilityState === 'visible') fetchAll();
  }, 30000);
})();
