/* 카탈로그 · 규격 프리셋 · 추천 배치(평면 좌표 X,Y 기준) */

export const CAT_LABEL = {
  all: '전체', furniture: '가구', appliance: '가전', toy: '장난감', prop: '소품',
};

const K = Math.PI / 2;

export const CATALOG = [
  /* ── 가구: 아기방 ── */
  { id: 'crib', name: '아기 원목 침대', cat: 'furniture', w: 1.44, d: 0.78, h: 0.96, emoji: '🛏️', range: { w: [0.9, 1.7], d: [0.6, 0.9] } },
  { id: 'bumper-bed', name: '범퍼 침대', cat: 'furniture', w: 1.86, d: 0.92, h: 0.62, emoji: '🛏️', range: { w: [1.4, 2.1], d: [0.8, 1.1] } },
  { id: 'daybed', name: '보호자 데이베드', cat: 'furniture', w: 1.94, d: 0.98, h: 0.9, emoji: '🛌', range: { w: [1.5, 2.1], d: [0.85, 1.2] } },
  { id: 'baby-sofa', name: '아기 소파', cat: 'furniture', w: 0.88, d: 0.62, h: 0.62, emoji: '🪑', range: { w: [0.6, 1.2], d: [0.5, 0.8] } },
  { id: 'changing-table', name: '기저귀 교환대', cat: 'furniture', w: 1.04, d: 0.58, h: 1.0, emoji: '🧷', range: { w: [0.8, 1.3], d: [0.45, 0.7] } },
  { id: 'glider', name: '수유 흔들의자', cat: 'furniture', w: 0.84, d: 1.32, h: 1.0, emoji: '🪑', range: { w: [0.7, 1.05], d: [1.0, 1.6] } },
  { id: 'nightstand', name: '협탁', cat: 'furniture', w: 0.46, d: 0.42, h: 0.55, emoji: '🪵', range: { w: [0.35, 0.6], d: [0.32, 0.55] } },
  { id: 'drawer3', name: '원목 3단 서랍장', cat: 'furniture', w: 0.92, d: 0.48, h: 0.82, emoji: '🗄️', range: { w: [0.6, 1.3], d: [0.4, 0.6] } },
  { id: 'drawer5', name: '5단 서랍장', cat: 'furniture', w: 0.92, d: 0.48, h: 1.26, emoji: '🗄️', range: { w: [0.6, 1.3], d: [0.4, 0.6] } },
  { id: 'wardrobe', name: '아기 옷장', cat: 'furniture', w: 1.08, d: 0.56, h: 1.96, emoji: '🚪', param: true, sizes: [
    { id: 'w1200', label: '1200', w: 1.2, d: 0.56, h: 1.96 },
    { id: 'w1800', label: '1800', w: 1.8, d: 0.6, h: 1.96 },
  ], range: { w: [0.6, 2.0], d: [0.45, 0.7], h: [1.4, 2.35] } },
  { id: 'builtin-closet', name: '붙박이장', cat: 'furniture', w: 1.8, d: 0.6, h: 2.3, emoji: '🚪', param: true, sizes: [
    { id: 'c1200', label: '1200', w: 1.2, d: 0.6, h: 2.3 },
    { id: 'c1800', label: '1800', w: 1.8, d: 0.6, h: 2.3 },
    { id: 'c2400', label: '2400', w: 2.4, d: 0.6, h: 2.3 },
    { id: 'c3000', label: '3000', w: 3.0, d: 0.6, h: 2.3 },
  ], range: { w: [0.8, 3.2], d: [0.5, 0.7], h: [1.8, 2.4] } },
  { id: 'front-shelf', name: '전면 책장', cat: 'furniture', w: 0.92, d: 0.38, h: 1.02, emoji: '📚', range: { w: [0.6, 1.2], d: [0.3, 0.5] } },
  { id: 'rotate-shelf', name: '회전 책장', cat: 'furniture', w: 0.56, d: 0.56, h: 1.46, emoji: '📖', range: { w: [0.45, 0.7], d: [0.45, 0.7] } },
  { id: 'toy-box', name: '장난감 수납함', cat: 'furniture', w: 0.78, d: 0.48, h: 0.56, emoji: '🧸', range: { w: [0.5, 1.1], d: [0.4, 0.6] } },
  { id: 'diaper-trolley', name: '이동식 기저귀 트롤리', cat: 'furniture', w: 0.54, d: 0.42, h: 1.02, emoji: '🛒', range: { w: [0.45, 0.7], d: [0.35, 0.55] } },

  /* ── 가구: 거실·방 ── */
  { id: 'sofa', name: '소파', cat: 'furniture', w: 2.1, d: 0.9, h: 0.85, emoji: '🛋️', param: true, sizes: [
    { id: 's3', label: '3인 210', w: 2.1, d: 0.9, h: 0.85 },
    { id: 's4', label: '4인 270', w: 2.7, d: 0.95, h: 0.85 },
  ], range: { w: [1.5, 3.0], d: [0.8, 1.1], h: [0.7, 1.0] } },
  { id: 'sofa-couch', name: '카우치 소파', cat: 'furniture', w: 2.9, d: 1.6, h: 0.85, emoji: '🛋️', param: true, range: { w: [2.2, 3.2], d: [1.3, 1.9] } },
  { id: 'low-table', name: '거실 좌식 테이블', cat: 'furniture', w: 1.18, d: 0.7, h: 0.38, emoji: '🪵', range: { w: [0.8, 1.6], d: [0.5, 0.9] } },
  { id: 'side-table', name: '사이드 테이블', cat: 'furniture', w: 0.48, d: 0.48, h: 0.5, emoji: '🪑', range: { w: [0.35, 0.65], d: [0.35, 0.65] } },
  { id: 'dining-table', name: '식탁', cat: 'furniture', w: 1.4, d: 0.8, h: 0.75, emoji: '🍽️', param: true, sizes: [
    { id: 'd4', label: '4인 140×80', w: 1.4, d: 0.8, h: 0.75 },
    { id: 'd6', label: '6인 180×85', w: 1.8, d: 0.85, h: 0.75 },
  ], range: { w: [1.0, 2.0], d: [0.7, 1.0], h: [0.7, 0.78] } },
  { id: 'tv-console', name: '거실 TV장', cat: 'furniture', w: 1.6, d: 0.42, h: 0.5, emoji: '📺', range: { w: [1.0, 2.4], d: [0.35, 0.5] } },
  { id: 'adult-bed', name: '성인 침대', cat: 'furniture', w: 1.5, d: 2.0, h: 0.95, emoji: '🛏️', param: true, sizes: [
    { id: 'S', label: 'S 100×200', w: 1.0, d: 2.0, h: 0.95 },
    { id: 'SS', label: 'SS 110×200', w: 1.1, d: 2.0, h: 0.95 },
    { id: 'Q', label: 'Q 150×200', w: 1.5, d: 2.0, h: 0.95 },
    { id: 'K', label: 'K 160×200', w: 1.6, d: 2.0, h: 0.95 },
    { id: 'F', label: '패밀리 260×200', w: 2.6, d: 2.0, h: 0.95 },
  ], range: { w: [0.9, 2.8], d: [1.9, 2.2], h: [0.8, 1.1] } },
  { id: 'desk', name: '책상', cat: 'furniture', w: 1.2, d: 0.6, h: 0.75, emoji: '🖥️', param: true, sizes: [
    { id: 'd1200', label: '1200×600', w: 1.2, d: 0.6, h: 0.75 },
    { id: 'd1400', label: '1400×700', w: 1.4, d: 0.7, h: 0.75 },
    { id: 'd1600', label: '1600×800', w: 1.6, d: 0.8, h: 0.75 },
  ], range: { w: [0.9, 1.8], d: [0.5, 0.9], h: [0.7, 0.8] } },
  { id: 'shelves', name: '책장', cat: 'furniture', w: 0.8, d: 0.3, h: 1.8, emoji: '📚', param: true, range: { w: [0.5, 1.6], d: [0.25, 0.45], h: [0.8, 2.3] } },
  { id: 'vanity', name: '화장대', cat: 'furniture', w: 1.0, d: 0.45, h: 0.78, emoji: '🪞', param: true, range: { w: [0.7, 1.3], d: [0.35, 0.55], h: [0.72, 0.85] } },
  { id: 'baby-fence', name: '베이비룸 안전 울타리', cat: 'furniture', w: 1.56, d: 1.16, h: 0.68, emoji: '🚧', range: { w: [1.2, 2.4], d: [1.0, 1.8] } },

  /* ── 가구: 추가 요청 (2026-12-03) ── */
  { id: 'sofa-square', name: '정사각형 소파', cat: 'furniture', w: 0.95, d: 0.95, h: 0.72, emoji: '🛋️', param: true, range: { w: [0.6, 4.0], d: [0.6, 4.0], h: [0.6, 0.95] } },
  { id: 'dining-table-only', name: '식탁 (단독)', cat: 'furniture', w: 1.4, d: 0.8, h: 0.75, emoji: '🍽️', param: true, sizes: [
    { id: 't4', label: '4인 140×80', w: 1.4, d: 0.8, h: 0.75 },
    { id: 't6', label: '6인 180×85', w: 1.8, d: 0.85, h: 0.75 },
    { id: 't2', label: '2인 100×70', w: 1.0, d: 0.7, h: 0.75 },
  ], range: { w: [0.6, 4.0], d: [0.5, 2.2], h: [0.7, 0.78] } },
  { id: 'desk-only', name: '책상 (단독)', cat: 'furniture', w: 1.2, d: 0.6, h: 0.75, emoji: '🖥️', param: true, sizes: [
    { id: 'k1200', label: '1200×600', w: 1.2, d: 0.6, h: 0.75 },
    { id: 'k1400', label: '1400×700', w: 1.4, d: 0.7, h: 0.75 },
    { id: 'k1600', label: '1600×800', w: 1.6, d: 0.8, h: 0.75 },
  ], range: { w: [0.8, 4.0], d: [0.4, 1.2], h: [0.7, 0.8] } },
  { id: 'chair-only', name: '의자 (단독)', cat: 'furniture', w: 0.46, d: 0.52, h: 0.82, emoji: '🪑', param: true, range: { w: [0.36, 0.9], d: [0.4, 1.0], h: [0.7, 1.0] } },
  { id: 'block-basic', name: '기본 네모 칸', cat: 'furniture', w: 1.0, d: 1.0, h: 0.5, emoji: '🧱', param: true, sizes: [
    { id: 'blk-low', label: '낮은 칸 50', w: 1.0, d: 1.0, h: 0.5 },
    { id: 'blk-mid', label: '수납 90', w: 1.0, d: 0.6, h: 0.9 },
    { id: 'blk-tall', label: '높은 칸 200', w: 1.0, d: 0.6, h: 2.0 },
  ], range: { w: [0.2, 4.0], d: [0.2, 4.0], h: [0.2, 2.35] } },

  /* ── 가전 ── */
  { id: 'fridge', name: '냉장고', cat: 'appliance', w: 0.91, d: 0.68, h: 1.82, emoji: '🧊', param: true, sizes: [
    { id: 'kitchenfit', label: '키친핏 623L 91×68', w: 0.91, d: 0.68, h: 1.82 },
    { id: 'double', label: '양문형 90×72', w: 0.9, d: 0.72, h: 1.78 },
  ], range: { w: [0.6, 1.1], d: [0.6, 0.8], h: [1.6, 1.9] } },
  { id: 'fridge-1door', name: '1단 냉장고', cat: 'appliance', w: 0.6, d: 0.68, h: 1.85, emoji: '🧊', param: true, sizes: [
    { id: 'f600', label: '600×680', w: 0.6, d: 0.68, h: 1.85 },
    { id: 'f550', label: '550×640', w: 0.55, d: 0.64, h: 1.72 },
    { id: 'f700', label: '700×700', w: 0.7, d: 0.7, h: 1.85 },
  ], range: { w: [0.45, 1.1], d: [0.55, 0.85], h: [1.2, 2.0] } },
  { id: 'laundry', name: '세탁기·건조기', cat: 'appliance', w: 0.69, d: 0.77, h: 1.9, emoji: '🧺', param: true, sizes: [
    { id: 'tower', label: '타워형 69×77', w: 0.69, d: 0.77, h: 1.9 },
    { id: 'side', label: '병렬형 140×70', w: 1.4, d: 0.7, h: 1.0 },
  ], range: { w: [0.6, 1.6], d: [0.6, 0.85], h: [0.9, 1.95] } },
  { id: 'sterilizer', name: '젖병 소독기', cat: 'appliance', w: 0.36, d: 0.32, h: 0.46, emoji: '🍼', range: { w: [0.3, 0.45], d: [0.28, 0.4] } },
  { id: 'bottle-warmer', name: '분유포트·보틀워머', cat: 'appliance', w: 0.26, d: 0.26, h: 0.34, emoji: '☕', range: { w: [0.2, 0.32], d: [0.2, 0.32] } },
  { id: 'air-purifier', name: '타워형 공기청정기', cat: 'appliance', w: 0.32, d: 0.32, h: 1.06, emoji: '💨', range: { w: [0.26, 0.42], d: [0.26, 0.42] } },
  { id: 'humidifier', name: '가습기', cat: 'appliance', w: 0.32, d: 0.32, h: 0.52, emoji: '💧', range: { w: [0.25, 0.4], d: [0.25, 0.4] } },
  { id: 'mood-light', name: '수유 무드등', cat: 'appliance', w: 0.26, d: 0.26, h: 0.36, emoji: '💡', range: { w: [0.18, 0.35], d: [0.18, 0.35] } },
  { id: 'baby-cam', name: '베이비캠', cat: 'appliance', w: 0.24, d: 0.24, h: 0.46, emoji: '📹', range: { w: [0.18, 0.3], d: [0.18, 0.3] } },
  { id: 'robot-vac', name: '로봇청소기', cat: 'appliance', w: 0.38, d: 0.42, h: 0.12, emoji: '🤖', range: { w: [0.32, 0.45], d: [0.35, 0.5] } },
  { id: 'aircon', name: '스탠드 에어컨', cat: 'appliance', w: 0.4, d: 0.34, h: 1.56, emoji: '❄️', range: { w: [0.33, 0.5], d: [0.28, 0.4] } },
  { id: 'tv-wall', name: '벽걸이 TV', cat: 'appliance', w: 1.3, d: 0.1, h: 0.75, emoji: '📺', wall: true, mountY: 1.25 },
  { id: 'tv-stand', name: '스탠드 TV', cat: 'appliance', w: 0.94, d: 0.34, h: 1.14, emoji: '📺', range: { w: [0.7, 1.5], d: [0.3, 0.4] } },

  /* ── 장난감 ── */
  { id: 'play-gym', name: '아기 체육관', cat: 'toy', w: 1.02, d: 0.82, h: 0.78, emoji: '🎪', range: { w: [0.8, 1.3], d: [0.65, 1.0] } },
  { id: 'jumperoo', name: '쏘서·점퍼루', cat: 'toy', w: 0.74, d: 0.74, h: 1.0, emoji: '🤸', range: { w: [0.62, 0.9], d: [0.62, 0.9] } },
  { id: 'bouncer', name: '바운서', cat: 'toy', w: 0.52, d: 0.64, h: 0.66, emoji: '🪑', range: { w: [0.45, 0.65], d: [0.55, 0.8] } },
  { id: 'walker', name: '걸음마 보조기', cat: 'toy', w: 0.56, d: 0.56, h: 0.42, emoji: '🛞', range: { w: [0.45, 0.7], d: [0.45, 0.7] } },
  { id: 'tent', name: '인디언 텐트', cat: 'toy', w: 1.26, d: 1.26, h: 1.16, emoji: '⛺', range: { w: [0.9, 1.5], d: [0.9, 1.5] } },
  { id: 'ball-pool', name: '파스텔 볼풀장', cat: 'toy', w: 0.9, d: 0.9, h: 0.38, emoji: '🎈', range: { w: [0.7, 1.2], d: [0.7, 1.2] } },
  { id: 'kitchen-play', name: '원목 주방놀이', cat: 'toy', w: 0.84, d: 0.44, h: 0.92, emoji: '🍳', range: { w: [0.65, 1.1], d: [0.35, 0.55] } },
  { id: 'slide', name: '실내 미끄럼틀', cat: 'toy', w: 1.5, d: 0.6, h: 0.9, emoji: '🛝', range: { w: [1.1, 1.8], d: [0.5, 0.75] } },
  { id: 'ride-on', name: '붕붕카', cat: 'toy', w: 0.64, d: 0.42, h: 0.52, emoji: '🚗', range: { w: [0.5, 0.8], d: [0.35, 0.55] } },
  { id: 'tosili-doll', name: '토실이 인형', cat: 'toy', w: 0.28, d: 0.28, h: 0.42, emoji: '🐤', range: { w: [0.2, 0.45], d: [0.2, 0.45] } },

  /* ── 소품 ── */
  { id: 'play-mat', name: '폴더형 놀이매트', cat: 'prop', w: 1.8, d: 1.36, h: 0.08, emoji: '🧩', range: { w: [1.2, 2.2], d: [1.0, 1.8] } },
  { id: 'round-rug', name: '원형 러그', cat: 'prop', w: 1.5, d: 1.5, h: 0.05, emoji: '⭕', range: { w: [0.8, 2.0], d: [0.8, 2.0] } },
  { id: 'plant', name: '화분', cat: 'prop', w: 0.34, d: 0.34, h: 0.72, emoji: '🪴', range: { w: [0.24, 0.55], d: [0.24, 0.55] } },
  { id: 'mobile', name: '아기 모빌', cat: 'prop', w: 0.92, d: 0.5, h: 1.6, emoji: '🎠', range: { w: [0.7, 1.1], d: [0.4, 0.6] } },
  { id: 'wall-frame', name: '토실이 액자', cat: 'prop', w: 0.5, d: 0.08, h: 0.42, emoji: '🖼️', wall: true, mountY: 1.15 },
];

export const ITEM_BY_ID = {};
CATALOG.forEach((c) => { ITEM_BY_ID[c.id] = c; });

export const WALL_COLORS = [
  { id: 'cream', name: '크림', color: '#f7ecdf' },
  { id: 'pink', name: '파스텔핑크', color: '#f9e2e6' },
  { id: 'mint', name: '민트', color: '#e4f1e8' },
  { id: 'lav', name: '라벤더', color: '#ede8f7' },
  { id: 'butter', name: '버터옐로우', color: '#fbf1d9' },
  { id: 'sky', name: '스카이', color: '#e5f0f7' },
];

/* 추천 배치: [type, X(평면 m), Y(평면 m), 회전(rad), 톤]
   ─ 평면은 표시 사진 기준. 주방 왼쪽(냉장고·수납장 자리, X 3.74~4.61)은 비워 두고
     프리셋에서 냉장고를 그 자리에 놓아 사용자가 그대로 쓰거나 치워서 직접 배치할 수 있게 했다. */
export const PRESETS = [
  {
    id: 'full', name: '토실이 신생아 풀세팅', desc: '아기방·거실·안방·주방까지 한 번에',
    items: [
      // 아기방
      ['crib', 9.66, 1.0, -K, 'natural'],
      ['changing-table', 7.86, 2.62, K, 'natural'],
      ['glider', 8.62, 1.58, K, 'natural'],
      ['drawer3', 9.55, 3.36, 0, 'natural'],
      ['nightstand', 7.78, 0.92, K, 'natural'],
      ['round-rug', 8.62, 2.6, 0, 'mint'],
      ['air-purifier', 7.80, 0.45, 0, 'white'],
      ['wall-frame', 7.55, 1.35, K, 'natural'],
      ['tosili-doll', 8.4, 3.3, 0.4, 'natural'],
      // 거실
      ['sofa', 6.9, 1.5, -K, 'soft'],
      ['tv-console', 3.98, 1.4, K, 'natural'],
      ['tv-wall', 3.82, 1.4, K, 'natural'],
      ['low-table', 5.25, 1.45, 0, 'natural'],
      ['play-mat', 5.0, 2.92, 0, 'mint'],
      ['air-purifier', 7.1, 3.5, 0, 'white'],
      ['plant', 4.2, 3.25, 0, 'natural'],
      // 안방
      ['adult-bed', 1.78, 3.58, 0, 'natural'],
      ['nightstand', 0.66, 4.34, 0, 'natural'],
      ['nightstand', 2.9, 4.34, 0, 'natural'],
      ['builtin-closet', 0.55, 2.95, K, 'white'],
      ['vanity', 3.26, 2.1, -K, 'natural'],
      // 작은방 2
      ['adult-bed', 11.55, 1.5, -K, 'natural', { w: 1.0, d: 2.0 }],
      ['desk', 10.95, 0.62, Math.PI, 'natural'],
      ['shelves', 10.4, 2.3, K, 'natural'],
      // 주방 — 냉장고 자리(비워 둔 곳)에 냉장고
      ['fridge', 4.17, 6.55, 0, 'white'],
      ['dining-table', 5.55, 5.35, 0, 'natural'],
      // 다용도 발코니
      ['laundry', 12.15, 6.6, 0, 'white'],
      ['plant', 12.4, 4.35, 0, 'natural'],
    ],
  },
  {
    id: 'babyzone', name: '거실 베이비룸+놀이존형', desc: '거실 한쪽에 울타리 놀이존, 아기방은 풀세팅',
    items: [
      ['crib', 9.66, 1.0, -K, 'natural'],
      ['changing-table', 7.86, 2.62, K, 'natural'],
      ['glider', 8.62, 1.58, K, 'natural'],
      ['drawer3', 9.55, 3.36, 0, 'natural'],
      ['round-rug', 8.62, 2.6, 0, 'pink'],
      ['air-purifier', 7.80, 0.45, 0, 'white'],
      ['wall-frame', 7.55, 1.35, K, 'natural'],
      ['tosili-doll', 8.4, 3.3, 0.4, 'natural'],
      // 거실 놀이존
      ['play-mat', 5.35, 2.6, 0, 'pink'],
      ['baby-fence', 5.35, 2.6, 0, 'natural'],
      ['jumperoo', 5.35, 2.55, 0, 'mint'],
      ['sofa', 6.9, 1.2, -K, 'soft'],
      ['tv-console', 3.98, 1.4, K, 'natural'],
      ['tv-wall', 3.82, 1.4, K, 'natural'],
      ['low-table', 5.2, 1.1, 0, 'natural'],
      ['air-purifier', 7.1, 3.5, 0, 'white'],
      // 안방
      ['adult-bed', 1.78, 3.58, 0, 'butter'],
      ['nightstand', 0.66, 4.34, 0, 'natural'],
      ['builtin-closet', 0.55, 2.95, K, 'white'],
      // 주방
      ['fridge', 4.17, 6.55, 0, 'white'],
      ['dining-table', 5.55, 5.35, 0, 'natural'],
      ['laundry', 12.15, 6.6, 0, 'white'],
    ],
  },
  {
    id: 'minimal', name: '미니멀 원목 하우스', desc: '필요한 것만, 월넛 톤으로 차분하게',
    items: [
      ['crib', 9.66, 1.0, -K, 'walnut'],
      ['drawer5', 9.55, 3.3, 0, 'walnut'],
      ['glider', 8.62, 1.58, K, 'walnut'],
      ['round-rug', 8.62, 2.6, 0, 'natural'],
      ['sofa', 6.9, 1.5, -K, 'natural'],
      ['tv-console', 3.98, 1.4, K, 'walnut'],
      ['tv-wall', 3.82, 1.4, K, 'walnut'],
      ['low-table', 5.25, 1.45, 0, 'walnut'],
      ['adult-bed', 1.78, 3.58, 0, 'walnut'],
      ['nightstand', 0.66, 4.34, 0, 'walnut'],
      ['builtin-closet', 0.55, 2.95, K, 'walnut'],
      ['adult-bed', 11.55, 1.5, -K, 'walnut', { w: 1.0, d: 2.0 }],
      ['desk', 10.95, 0.62, Math.PI, 'walnut'],
      ['fridge', 4.17, 6.55, 0, 'white'],
      ['dining-table', 5.55, 5.35, 0, 'walnut'],
      ['plant', 4.2, 3.25, 0, 'natural'],
    ],
  },
];
