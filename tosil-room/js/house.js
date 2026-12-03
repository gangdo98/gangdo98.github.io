/* 우리 집 59㎡ 4-Bay — 평면도(표시 사진) 기준 3D 집 구조 (방·벽·창문·문·붙박이)
   ─ 평면 좌표는 미터. X는 왼쪽(서) 0 → 오른쪽(동), Y는 아래(남) 0 → 위(북).
   ─ 87.3㎡ 공급 / 59.87㎡ 전용 도면을 153px = 1m 로 환산해 비율을 그대로 옮겼다.
   ─ 북쪽은 계단식: 안방·욕실 7.22 / 주방 8.05 / 현관·발코니 7.44 */
import * as THREE from 'three';

/* 평면 좌표(X 오른쪽, Y 위=북쪽) → 3D 좌표(x, z) */
export const HOUSE = { W: 13.0, D: 8.15 };
export function to3D(X, Y) { return [X - HOUSE.W / 2, HOUSE.D / 2 - Y]; }
export function toPlan(x, z) { return [x + HOUSE.W / 2, HOUSE.D / 2 - z]; }

/* 방: 평면 좌표 사각형 */
export const ROOMS = [
  { id: 'master-balcony', name: '안방 발코니', type: 'balcony', floor: 'tile', rects: [[0.15, 0.15, 3.60, 1.42]] },
  { id: 'master', name: '안방', type: 'bedroom', floor: 'wood', rects: [[0.15, 1.48, 3.60, 4.66]] },
  { id: 'bath1', name: '부부욕실', type: 'bath', floor: 'tile', rects: [[0.15, 4.72, 1.70, 7.16]] },
  { id: 'dress', name: '드레스룸', type: 'dress', floor: 'wood', rects: [[1.73, 4.72, 3.62, 7.16]] },
  { id: 'living', name: '거실', type: 'living', floor: 'wood', rects: [[3.74, 0.15, 7.44, 3.72]] },
  { id: 'kitchen', name: '주방·식당', type: 'kitchen', floor: 'wood', rects: [[3.74, 3.72, 7.13, 8.00]] },
  { id: 'corridor', name: '복도', type: 'corridor', floor: 'wood', rects: [[7.13, 3.76, 11.16, 4.92]] },
  { id: 'bath2', name: '공용욕실', type: 'bath', floor: 'tile', rects: [[7.13, 4.95, 9.55, 6.66]] },
  { id: 'storage', name: '수납', type: 'storage', floor: 'tile', rects: [[7.18, 6.70, 8.98, 8.00]] },
  { id: 'entrance', name: '현관', type: 'hall', floor: 'checker', rects: [[9.58, 4.98, 11.16, 6.64], [9.10, 6.64, 11.16, 7.40]] },
  { id: 'utility', name: '다용도 발코니', type: 'balcony', floor: 'tile', rects: [[11.22, 3.80, 12.84, 7.40]] },
  { id: 'nursery', name: '토실이 방', type: 'bedroom', floor: 'wood', accent: '#eaf5ee', rects: [[7.50, 0.15, 10.08, 3.70]] },
  { id: 'small2', name: '작은방 2', type: 'bedroom', floor: 'wood', accent: '#f4effa', rects: [[10.14, 0.15, 12.84, 3.70]] },
];

export const AREAS = [
  { id: 'all', name: '전체', focus: { X: 6.5, Y: 4.05, r: 8.4, pad: 0.97 } },
  { id: 'nursery', name: '토실이 방', focus: { X: 8.79, Y: 1.92, r: 1.9, pad: 1.5 } },
  { id: 'living', name: '거실', focus: { X: 5.59, Y: 1.92, r: 2.15, pad: 1.45 } },
  { id: 'master', name: '안방', focus: { X: 1.88, Y: 3.05, r: 2.1, pad: 1.45 } },
  { id: 'kitchen', name: '주방', focus: { X: 5.41, Y: 5.85, r: 2.2, pad: 1.45 } },
  { id: 'small2', name: '작은방 2', focus: { X: 11.49, Y: 1.92, r: 1.95, pad: 1.45 } },
];

/* 벽: 평면 선분 + 두께 + 높이 + 개구부(문/창) */
export const WALLS = [
  /* ── 외벽: 남 · 서 · 북(계단식) · 동 ── */
  { x1: 0.1, y1: 0.1, x2: 12.9, y2: 0.1, t: 0.18, h: 1.15, kind: 'ext', face: 'south', openings: [
    { a: 0.50, b: 3.40, type: 'window', sill: 0.24, top: 1.06 },   // 안방 발코니 창
    { a: 4.30, b: 6.95, type: 'window', sill: 0.28, top: 1.10 },   // 거실 창
    { a: 8.05, b: 9.70, type: 'window', sill: 0.34, top: 1.10 },   // 토실이 방 창
    { a: 10.60, b: 12.28, type: 'window', sill: 0.34, top: 1.10 }, // 작은방 2 창
  ] },
  { x1: 0.1, y1: 0.1, x2: 0.1, y2: 7.22, t: 0.18, h: 2.35, kind: 'ext', face: 'west' },
  /* 북쪽 1단 — 안방 욕실·드레스룸 */
  { x1: 0.1, y1: 7.22, x2: 3.66, y2: 7.22, t: 0.18, h: 2.35, kind: 'ext', face: 'north', openings: [
    { a: 0.66, b: 1.54, type: 'window', sill: 0.95, top: 1.95 },
  ] },
  /* 북쪽 2단 — 주방(가장 튀어나온 베이) */
  { x1: 3.66, y1: 7.22, x2: 3.66, y2: 8.06, t: 0.18, h: 2.35, kind: 'ext', face: 'north' },
  { x1: 3.66, y1: 8.05, x2: 9.04, y2: 8.05, t: 0.18, h: 2.35, kind: 'ext', face: 'north' },
  { x1: 9.04, y1: 7.44, x2: 9.04, y2: 8.05, t: 0.18, h: 2.35, kind: 'ext', face: 'north' },
  /* 북쪽 3단 — 현관·다용도 발코니 */
  { x1: 9.04, y1: 7.44, x2: 12.9, y2: 7.44, t: 0.18, h: 2.35, kind: 'ext', face: 'north', openings: [
    { a: 10.20, b: 11.05, type: 'door', door: true },              // 현관문
    { a: 11.58, b: 12.60, type: 'window', sill: 0.40, top: 1.70 },  // 다용도 발코니 창
  ] },
  { x1: 12.9, y1: 0.1, x2: 12.9, y2: 7.44, t: 0.18, h: 1.15, kind: 'ext', face: 'east', openings: [
    { a: 4.06, b: 5.10, type: 'window', sill: 0.34, top: 1.10 },    // 다용도 발코니 옆창
  ] },

  /* ── 내벽 ── */
  /* 안방·드레스룸 ↔ 거실·주방 (세로 한 줄) — 안방 여닫이문 */
  { x1: 3.68, y1: 0.2, x2: 3.68, y2: 7.16, t: 0.12, h: 1.5, openings: [
    { a: 3.92, b: 4.72, type: 'door' },
  ] },
  /* 안방 ↔ 안방 발코니 (슬라이딩) */
  { x1: 0.2, y1: 1.45, x2: 3.62, y2: 1.45, t: 0.1, h: 1.5, openings: [
    { a: 0.52, b: 3.42, type: 'open' },
  ] },
  /* 부부욕실 남벽 — 안방에서 들어가는 여닫이문 (민트 동그라미) */
  { x1: 0.2, y1: 4.70, x2: 1.73, y2: 4.70, t: 0.1, h: 1.5, openings: [
    { a: 0.84, b: 1.63, type: 'door' },
  ] },
  /* 드레스룸 남벽 — 안방 쪽으로 트인 통로 (문 없이 열린 개구부) */
  { x1: 1.73, y1: 4.70, x2: 3.68, y2: 4.70, t: 0.1, h: 1.5, openings: [
    { a: 1.76, b: 2.84, type: 'open' },
  ] },
  /* 부부욕실 ↔ 드레스룸 세로 경계 벽 (파란 선) */
  { x1: 1.73, y1: 4.70, x2: 1.73, y2: 7.22, t: 0.1, h: 1.5 },
  /* 주방 ↔ 공용욕실 세로 경계 벽 (파란 선) */
  { x1: 7.13, y1: 4.92, x2: 7.13, y2: 8.05, t: 0.1, h: 1.5 },
  /* 공용욕실 북벽(수납 앞) */
  { x1: 7.13, y1: 6.66, x2: 9.58, y2: 6.66, t: 0.1, h: 1.5 },
  /* 공용욕실 남벽 — 복도에서 들어가는 문 */
  { x1: 7.13, y1: 4.95, x2: 9.58, y2: 4.95, t: 0.1, h: 1.5, openings: [
    { a: 9.02, b: 9.48, type: 'door' },
  ] },
  /* 공용욕실 동벽 = 현관 서벽 */
  { x1: 9.55, y1: 4.95, x2: 9.55, y2: 7.44, t: 0.1, h: 1.5 },
  /* 수납 ↔ 현관(북쪽 넓은 쪽) */
  { x1: 9.04, y1: 6.66, x2: 9.04, y2: 7.44, t: 0.1, h: 1.5 },
  /* 거실 ↔ 토실이 방 */
  { x1: 7.48, y1: 0.2, x2: 7.48, y2: 3.76, t: 0.12, h: 1.5 },
  /* 토실이 방 ↔ 작은방 2 */
  { x1: 10.11, y1: 0.2, x2: 10.11, y2: 3.76, t: 0.1, h: 1.5 },
  /* 복도 남벽 — 두 방 여닫이문 */
  { x1: 7.48, y1: 3.74, x2: 12.9, y2: 3.74, t: 0.1, h: 1.5, openings: [
    { a: 7.62, b: 8.50, type: 'door' },
    { a: 10.34, b: 11.16, type: 'door' },
  ] },
  /* 다용도 발코니 서벽 — 복도 끝 여닫이문 */
  { x1: 11.19, y1: 3.76, x2: 11.19, y2: 7.44, t: 0.1, h: 1.5, openings: [
    { a: 4.02, b: 4.84, type: 'door' },
  ] },
];

/* 바닥 텍스처 */
function makeTex(draw, size) {
  const c = document.createElement('canvas');
  const S = size || 512;
  c.width = c.height = S;
  draw(c.getContext('2d'), S);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const TEXTURES = {};
function tex(kind) {
  if (TEXTURES[kind]) return TEXTURES[kind];
  if (kind === 'wood') {
    TEXTURES[kind] = makeTex((x, S) => {
      x.fillStyle = '#c9b092'; x.fillRect(0, 0, S, S);
      const rows = 5, h = S / rows;
      for (let r = 0; r < rows; r += 1) {
        const k = 176 + ((r * 37) % 20);
        x.fillStyle = 'rgb(' + (k + 9) + ',' + (k - 8) + ',' + (k - 40) + ')';
        x.fillRect(0, r * h, S, h - 2);
        x.strokeStyle = 'rgba(133,109,80,.28)';
        x.lineWidth = 2;
        x.beginPath(); x.moveTo(0, r * h + 0.5); x.lineTo(S, r * h + 0.5); x.stroke();
        x.strokeStyle = 'rgba(255,255,255,.16)';
        x.beginPath(); x.moveTo(0, r * h + (r % 2 ? 6 : S / 2)); x.lineTo(S, r * h + (r % 2 ? 6 : S / 2)); x.stroke();
        for (let g = 0; g < 5; g += 1) {
          x.strokeStyle = 'rgba(140,114,82,' + (0.05 + g * 0.013) + ')';
          x.lineWidth = 1;
          const yy = r * h + 4 + g * (h / 5);
          x.beginPath(); x.moveTo(0, yy);
          x.bezierCurveTo(S * 0.3, yy + 3, S * 0.6, yy - 4, S, yy + 1);
          x.stroke();
        }
      }
    });
  } else if (kind === 'tile') {
    TEXTURES[kind] = makeTex((x, S) => {
      x.fillStyle = '#f2efe9'; x.fillRect(0, 0, S, S);
      const n = 4, t = S / n;
      for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
          x.fillStyle = (i + j) % 2 ? '#f7f4ee' : '#eeeae2';
          x.fillRect(i * t + 2, j * t + 2, t - 4, t - 4);
          x.strokeStyle = 'rgba(200,192,180,.5)';
          x.strokeRect(i * t + 2, j * t + 2, t - 4, t - 4);
        }
      }
    });
  } else if (kind === 'checker') {
    TEXTURES[kind] = makeTex((x, S) => {
      x.fillStyle = '#fbf8f2'; x.fillRect(0, 0, S, S);
      const n = 4, t = S / n;
      for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
          if ((i + j) % 2 === 0) {
            x.fillStyle = '#dcdfe6';
            x.fillRect(i * t, j * t, t, t);
          }
        }
      }
      x.strokeStyle = 'rgba(190,196,206,.5)';
      for (let i = 0; i <= n; i += 1) {
        x.beginPath(); x.moveTo(i * t, 0); x.lineTo(i * t, S); x.stroke();
        x.beginPath(); x.moveTo(0, i * t); x.lineTo(S, i * t); x.stroke();
      }
    });
  }
  return TEXTURES[kind];
}

const MAT = {
  wall: (tr, alpha) => new THREE.MeshStandardMaterial({
    color: 0xf7f1e6, roughness: 0.96, metalness: 0, side: THREE.DoubleSide,
    transparent: !!tr, opacity: tr ? (alpha == null ? 0.5 : alpha) : 1, depthWrite: !tr,
  }),
  ext: (tr, alpha) => new THREE.MeshStandardMaterial({
    color: 0xefe5d6, roughness: 0.95, metalness: 0, side: THREE.DoubleSide,
    transparent: !!tr, opacity: tr ? (alpha == null ? 0.5 : alpha) : 1, depthWrite: !tr,
  }),
  trim: () => new THREE.MeshStandardMaterial({ color: 0xfdfaf3, roughness: 0.8 }),
  glass: () => new THREE.MeshStandardMaterial({
    color: 0xd9eef7, roughness: 0.15, metalness: 0.05, transparent: true, opacity: 0.28,
    side: THREE.DoubleSide, depthWrite: false,
  }),
  slab: () => new THREE.MeshStandardMaterial({ color: 0xefe2cf, roughness: 0.95 }),
  wood: () => new THREE.MeshStandardMaterial({ color: 0xdcbb92, roughness: 0.82 }),
  woodDark: () => new THREE.MeshStandardMaterial({ color: 0xb98f63, roughness: 0.8 }),
  white: () => new THREE.MeshStandardMaterial({ color: 0xfdfbf5, roughness: 0.55 }),
  stone: () => new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.5 }),
  metal: () => new THREE.MeshStandardMaterial({ color: 0xb9bec6, roughness: 0.35, metalness: 0.7 }),
  door: (tr, alpha) => new THREE.MeshStandardMaterial({
    color: 0xe2c6a0, roughness: 0.82, metalness: 0, side: THREE.DoubleSide,
    transparent: !!tr, opacity: tr ? Math.min(1, (alpha == null ? 0.5 : alpha) + 0.22) : 1, depthWrite: !tr,
  }),
  doorPanel: (tr, alpha) => new THREE.MeshStandardMaterial({
    color: 0xd2b184, roughness: 0.85, metalness: 0, side: THREE.DoubleSide,
    transparent: !!tr, opacity: tr ? Math.min(1, (alpha == null ? 0.5 : alpha) + 0.22) : 1, depthWrite: !tr,
  }),
  dark: () => new THREE.MeshStandardMaterial({ color: 0x3d3a42, roughness: 0.5 }),
  water: () => new THREE.MeshStandardMaterial({ color: 0xcfeaf4, roughness: 0.2, transparent: true, opacity: 0.7 }),
  fabric: () => new THREE.MeshStandardMaterial({ color: 0xf3e6d5, roughness: 0.95 }),
  green: () => new THREE.MeshStandardMaterial({ color: 0x9fc99a, roughness: 0.9 }),
};

function mesh(geo, mat, x, y, z, ry) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (ry) m.rotation.y = ry;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function boxAt(group, w, h, d, mat, x, y, z, ry) {
  const m = mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, ry);
  group.add(m);
  return m;
}

/* 평면 사각형(중심 X,Y / 크기 w,d)으로 박스 놓기 */
function planBox(group, X, Y, w, d, h, mat, y0) {
  const [px, pz] = to3D(X, Y);
  return boxAt(group, w, h, d, mat, px, (y0 || 0) + h / 2, pz);
}

/* 벽 + 개구부 */
function buildWall(group, spec, opts) {
  const full = !!(opts && opts.fullWalls);
  const { x1, y1, x2, y2, t } = spec;
  const h = full && spec.kind !== 'low' ? 2.35 : spec.h;
  const horizontal = Math.abs(y2 - y1) < 1e-6;
  const start = horizontal ? Math.min(x1, x2) : Math.min(y1, y2);
  const len = horizontal ? Math.abs(x2 - x1) : Math.abs(y2 - y1);
  const fixed = horizontal ? y1 : x1;
  const isExt = spec.kind === 'ext';
  const tr = !!(opts && opts.translucent);
  const alpha = opts && opts.wallAlpha;
  const mat = isExt ? MAT.ext(tr, alpha) : MAT.wall(tr, alpha);
  const glassMat = MAT.glass();
  const trimMat = MAT.trim();
  const doorMat = MAT.door(tr, alpha);
  const doorPanelMat = MAT.doorPanel(tr, alpha);

  const openings = (spec.openings || []).slice().sort((a, b) => a.a - b.a);
  const segs = [];
  let cursor = start;
  openings.forEach((o) => {
    if (o.a > cursor + 0.001) segs.push({ a: cursor, b: o.a, type: 'solid' });
    segs.push({ a: o.a, b: o.b, type: o.type, o });
    cursor = o.b;
  });
  if (cursor < start + len - 0.001) segs.push({ a: cursor, b: start + len, type: 'solid' });

  segs.forEach((s) => {
    const w = s.b - s.a;
    if (w <= 0.002) return;
    const mid = (s.a + s.b) / 2;
    const [px, pz] = horizontal ? to3D(mid, fixed) : to3D(fixed, mid);
    const ry = horizontal ? 0 : Math.PI / 2;
    if (s.type === 'solid') {
      boxAt(group, w, h, t, mat, px, h / 2, pz, ry);
      return;
    }
    if (s.type === 'door' || s.type === 'open') {
      /* 문 높이 — 단면 보기(벽 1.5m)에서도 문틀이 벽 위로 튀어나오지 않게 벽높이에 맞춤 */
      const dh = Math.min(2.05, h - 0.02);
      // 문 위 상인방 (벽 높이가 충분할 때)
      if (s.type === 'door' && h - dh > 0.02) {
        boxAt(group, w, h - dh, t, mat, px, dh + (h - dh) / 2, pz, ry);
      }
      // 문틀 좌우 기둥
      const jw = 0.05;
      [s.a, s.b].forEach((edge) => {
        const [jx, jz] = horizontal ? to3D(edge, fixed) : to3D(fixed, edge);
        boxAt(group, jw, dh, t + 0.03, trimMat, jx, dh / 2, jz, ry);
      });
      // 문틀 윗대
      boxAt(group, w + 0.02, 0.055, t + 0.03, trimMat, px, dh + 0.027, pz, ry);
      // 문턱
      boxAt(group, w, 0.02, t + 0.05, s.type === 'door' ? MAT.woodDark() : trimMat, px, 0.011, pz, ry);
      if (s.type === 'door') {
        /* 문짝 — 닫힌 채 벽 두께 안에 밀착시켜 3D·도면에서 문으로 읽히고
           가구가 문 앞에 붙어도 부딪히지 않는다 */
        const leafW = Math.max(0.28, w - 0.06);
        const leafT = Math.max(0.028, t * 0.46);
        const leafH = dh - 0.055;
        boxAt(group, leafW, leafH, leafT, doorMat, px, leafH / 2 + 0.012, pz, ry);
        // 문판 홈 (양면)
        const faceOff = leafT / 2 + 0.003;
        [-1, 1].forEach((sd) => {
          const gx = horizontal ? 0 : sd * faceOff;
          const gz = horizontal ? sd * faceOff : 0;
          boxAt(group, leafW - 0.1, leafH - 0.28, 0.005, doorPanelMat, px + gx, leafH / 2 + 0.012, pz + gz, ry);
        });
        // 손잡이 — 양면, 경첩 반대쪽
        const hAlong = s.b - Math.min(0.11, w * 0.18);
        const [kx, kz] = horizontal ? to3D(hAlong, fixed) : to3D(fixed, hAlong);
        const kOff = t / 2 + 0.026;
        [-1, 1].forEach((sd) => {
          const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.05, 12), MAT.metal());
          knob.position.set(horizontal ? kx : kx + sd * kOff, Math.min(1.02, leafH * 0.55), horizontal ? kz + sd * kOff : kz);
          if (horizontal) knob.rotation.x = Math.PI / 2; else knob.rotation.z = Math.PI / 2;
          knob.castShadow = true;
          knob.receiveShadow = true;
          group.add(knob);
        });
      }
      return;
    }
    if (s.type === 'window') {
      const sill = full ? 0.9 : (s.o.sill == null ? 0.32 : s.o.sill);
      const top = Math.min(full ? 1.92 : (s.o.top == null ? h - 0.05 : s.o.top), h - 0.03);
      // 아래 벽
      if (sill > 0.01) boxAt(group, w, sill, t, mat, px, sill / 2, pz, ry);
      // 위 벽
      if (h - top > 0.02) boxAt(group, w, h - top, t, mat, px, top + (h - top) / 2, pz, ry);
      // 유리
      const gh = top - sill;
      const glass = mesh(new THREE.BoxGeometry(w - 0.04, gh - 0.04, 0.03), glassMat, px, sill + gh / 2, pz, ry);
      glass.castShadow = false;
      group.add(glass);
      // 창틀
      boxAt(group, w, 0.05, t + 0.02, trimMat, px, sill, pz, ry);
      boxAt(group, w, 0.05, t + 0.02, trimMat, px, top, pz, ry);
      const cols = Math.max(1, Math.round(w / 0.9));
      for (let i = 0; i <= cols; i += 1) {
        const [vx, vz] = horizontal ? to3D(s.a + (w / cols) * i, fixed) : to3D(fixed, s.a + (w / cols) * i);
        boxAt(group, 0.05, gh, t + 0.02, trimMat, vx, sill + gh / 2, vz, ry);
      }
      // 창턱 선반
      boxAt(group, w + 0.08, 0.04, t + 0.12, trimMat, px, sill + 0.02, pz, ry);
    }
  });
}

/* ── 붙박이 가구 ── */

/* 주방: ㄱ자 싱크대 (상단 가로 개수대 + 우측 세로 날개 가스레인지)
   좌측(냉장고·수납장 자리)은 비워 둔다 — 사용자가 카탈로그에서 직접 배치 */
function kitchenBuiltins(group) {
  const white = MAT.white();
  const stone = MAT.stone();
  const dark = MAT.dark();
  const metal = MAT.metal();

  const cH = 0.9, cD = 0.6;
  const backY = 8.02;                    // 북벽 안쪽 면
  const nx0 = 4.62, nx1 = 7.08;          // 상단 가로(개수대) 구간
  const wingX0 = 6.48, wingX1 = 7.08;    // 우측 세로 날개
  const wingY0 = 6.28, wingY1 = backY - cD;

  // 상단 가로 상판
  planBox(group, (nx0 + nx1) / 2, backY - cD / 2, nx1 - nx0, cD, cH, white);
  planBox(group, (nx0 + nx1) / 2, backY - cD / 2, nx1 - nx0 + 0.02, cD + 0.04, 0.05, stone, cH);
  // 하부 수납장 앞문선
  for (let i = 0; i < 4; i += 1) {
    const x = nx0 + 0.22 + i * 0.2;
    if (x > nx1 - 0.15) break;
    planBox(group, x, backY - cD - 0.005, 0.02, 0.02, 0.72, MAT.woodDark(), 0.1);
  }
  // 우측 세로 날개 상판
  planBox(group, (wingX0 + wingX1) / 2, (wingY0 + wingY1) / 2, wingX1 - wingX0, wingY1 - wingY0, cH, white);
  planBox(group, (wingX0 + wingX1) / 2, (wingY0 + wingY1) / 2, wingX1 - wingX0 + 0.04, wingY1 - wingY0 + 0.02, 0.05, stone, cH);

  // 개수대 (상단 가로)
  const sinkX = 5.34, sinkY = backY - cD / 2;
  planBox(group, sinkX, sinkY, 0.74, 0.44, 0.03, MAT.metal(), cH + 0.03);
  planBox(group, sinkX, sinkY, 0.62, 0.34, 0.02, MAT.water(), cH + 0.025);
  planBox(group, sinkX, sinkY - 0.17, 0.03, 0.03, 0.2, metal, cH + 0.1);
  planBox(group, sinkX, sinkY - 0.10, 0.03, 0.13, 0.03, metal, cH + 0.28);
  // 수전 손잡이
  planBox(group, sinkX + 0.16, sinkY - 0.17, 0.02, 0.02, 0.12, metal, cH + 0.18);

  // 가스레인지 (우측 세로 날개) — 화구 2개
  const cookX = (wingX0 + wingX1) / 2, cookY = 6.86;
  planBox(group, cookX, cookY, 0.56, 0.78, 0.03, dark, cH + 0.03);
  [-0.2, 0.2].forEach((dy) => {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 20),
      new THREE.MeshStandardMaterial({ color: 0x2a2830, roughness: 0.35 }));
    const [bx, bz] = to3D(cookX, cookY + dy);
    ring.position.set(bx, cH + 0.055, bz);
    group.add(ring);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 16), metal);
    const [kx, kz] = to3D(cookX - 0.22, cookY + dy);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(kx, cH + 0.05, kz);
    group.add(knob);
  });
  // 후드 (날개 위 · 동벽에 붙은 얄은 형태로 두어 위에서 볼 때 화구가 가려지지 않게)
  planBox(group, 6.96, 6.86, 0.3, 1.06, 0.3, metal, 1.72);
  planBox(group, 6.96, 6.86, 0.34, 0.5, 0.4, metal, 2.02);

  // 상부장 (상단 가로, 개수대 위)
  planBox(group, (nx0 + wingX0) / 2, backY - 0.18, wingX0 - nx0, 0.36, 0.62, white, 1.6);
  for (let i = 0; i < 3; i += 1) {
    planBox(group, nx0 + 0.42 + i * 0.55, backY - 0.37, 0.02, 0.02, 0.14, metal, 1.62);
  }
  // 개수대 위 창가 선반
  planBox(group, (nx0 + wingX0) / 2, backY - 0.12, wingX0 - nx0, 0.22, 0.03, MAT.wood(), 1.42);
}

function bath1Builtins(group) {
  const white = MAT.white();
  // 세면대 (서벽)
  const [vx, vz] = to3D(0.44, 5.62);
  boxAt(group, 0.52, 0.78, 0.86, MAT.wood(), vx, 0.39, vz);
  boxAt(group, 0.56, 0.05, 0.9, white, vx, 0.8, vz);
  boxAt(group, 0.36, 0.07, 0.5, MAT.water(), vx + 0.02, 0.83, vz);
  boxAt(group, 0.03, 0.18, 0.03, MAT.metal(), vx + 0.2, 0.9, vz);
  // 거울
  boxAt(group, 0.03, 0.66, 0.78, MAT.glass(), vx - 0.27, 1.46, vz);

  // 변기 (서벽 아래)
  const [tx, tz] = to3D(0.36, 5.06);
  boxAt(group, 0.34, 0.4, 0.36, white, tx, 0.2, tz);
  boxAt(group, 0.3, 0.14, 0.34, white, tx, 0.47, tz + 0.02);
  boxAt(group, 0.16, 0.52, 0.42, white, tx - 0.16, 0.66, tz);

  // 샤워부스 (북동 코너)
  const [sx, sz] = to3D(1.24, 6.68);
  boxAt(group, 0.94, 0.05, 0.84, MAT.stone(), sx, 0.03, sz);
  boxAt(group, 0.02, 1.9, 0.84, MAT.glass(), sx - 0.47, 1.0, sz);
  boxAt(group, 0.94, 1.9, 0.02, MAT.glass(), sx, 1.0, sz - 0.42);
  boxAt(group, 0.03, 0.22, 0.03, MAT.metal(), sx, 1.7, sz + 0.32);
  boxAt(group, 0.16, 0.03, 0.16, MAT.metal(), sx, 1.82, sz + 0.26);

  // 북서 수납장 (평면 X자)
  planBox(group, 0.4, 6.9, 0.5, 0.5, 2.0, MAT.white());
}

function bath2Builtins(group) {
  const white = MAT.white();
  // 욕조 (서쪽)
  const [bx, bz] = to3D(7.55, 5.72);
  boxAt(group, 0.72, 0.55, 1.5, white, bx, 0.275, bz);
  boxAt(group, 0.58, 0.3, 1.32, MAT.water(), bx, 0.45, bz);
  boxAt(group, 0.03, 0.16, 0.03, MAT.metal(), bx + 0.3, 0.62, bz + 0.6);
  // 세면대 (북벽)
  const [vx, vz] = to3D(8.34, 6.28);
  boxAt(group, 0.56, 0.76, 0.44, MAT.wood(), vx, 0.38, vz);
  boxAt(group, 0.6, 0.05, 0.48, white, vx, 0.79, vz);
  boxAt(group, 0.4, 0.07, 0.3, MAT.water(), vx, 0.82, vz);
  boxAt(group, 0.66, 0.6, 0.03, MAT.glass(), vx, 1.4, vz + 0.21);
  // 변기 (북벽 오른쪽)
  const [tx, tz] = to3D(9.06, 6.26);
  boxAt(group, 0.34, 0.4, 0.36, white, tx, 0.2, tz);
  boxAt(group, 0.3, 0.14, 0.34, white, tx, 0.47, tz - 0.02);
  boxAt(group, 0.4, 0.5, 0.16, white, tx, 0.65, tz + 0.2);
}

function dressBuiltins(group) {
  const white = MAT.white();
  // 북쪽 붙박이장 (평면 위쪽 X자 코너)
  planBox(group, 2.72, 6.83, 1.78, 0.6, 2.32, white);
  for (let i = 0; i < 3; i += 1) {
    planBox(group, 2.02 + i * 0.59, 6.52, 0.02, 0.02, 0.22, MAT.metal(), 1.15);
  }
  // 동쪽 붙박이장
  planBox(group, 3.32, 5.42, 0.56, 1.36, 2.32, white);
  planBox(group, 3.03, 5.42, 0.02, 0.02, 0.22, MAT.metal(), 1.15);
}

function entranceBuiltins(group) {
  // 신발장 (현관 서쪽 벽면)
  planBox(group, 9.83, 6.12, 0.44, 1.9, 2.2, MAT.wood());
  for (let i = 0; i < 3; i += 1) {
    planBox(group, 10.06, 5.5 + i * 0.62, 0.02, 0.02, 0.14, MAT.woodDark(), 1.3);
  }
  // 현관문 손잡이 쪽 마감
  planBox(group, 10.62, 7.40, 0.9, 0.06, 2.05, MAT.woodDark(), 0);
}

function storageBuiltins(group) {
  // 공용욕실 앞 수납 (평면 X자 두 칸)
  planBox(group, 7.62, 7.34, 0.78, 1.2, 2.3, MAT.white());
  planBox(group, 8.42, 7.34, 0.78, 1.2, 2.3, MAT.white());
}

function balconyDetails(group) {
  // 안방 발코니 유리 난간
  const [bx, bz] = to3D(1.9, 0.32);
  boxAt(group, 3.2, 0.85, 0.05, MAT.glass(), bx, 0.45, bz);
  boxAt(group, 3.2, 0.04, 0.08, MAT.trim(), bx, 0.88, bz);
  // 다용도 발코니 빨래건조대 + 세탁 볼
  const [ux, uz] = to3D(12.0, 6.4);
  boxAt(group, 0.03, 0.03, 1.5, MAT.metal(), ux, 1.55, uz);
  boxAt(group, 0.03, 1.55, 0.03, MAT.metal(), ux, 0.78, uz - 0.75);
  boxAt(group, 0.03, 1.55, 0.03, MAT.metal(), ux, 0.78, uz + 0.75);
  boxAt(group, 0.5, 0.02, 0.02, MAT.metal(), ux, 1.5, uz);
  // 배수구
  const [dx, dz] = to3D(11.9, 4.4);
  boxAt(group, 0.16, 0.01, 0.16, MAT.metal(), dx, 0.02, dz);
}

/* ── 집 전체 만들기 ── */
export function buildHouse(opts) {
  const o = opts || {};
  const group = new THREE.Group();
  group.userData.walls = [];

  // 바닥 받침
  const [ox, oz] = to3D(HOUSE.W / 2, HOUSE.D / 2);
  boxAt(group, HOUSE.W + 0.3, 0.2, HOUSE.D + 0.3, MAT.slab(), ox, -0.11, oz);
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xe4d3bb, roughness: 0.9 });
  boxAt(group, HOUSE.W + 0.42, 0.05, HOUSE.D + 0.42, trimMat, ox, -0.225, oz);

  // 방별 바닥
  ROOMS.forEach((room) => {
    room.rects.forEach((r) => {
      const w = r[2] - r[0], d = r[3] - r[1];
      const [cx, cz] = to3D((r[0] + r[2]) / 2, (r[1] + r[3]) / 2);
      const t = tex(room.floor).clone();
      t.needsUpdate = true;
      t.repeat.set(Math.max(1, w / 1.8), Math.max(1, d / 1.8));
      const tint = room.floor !== 'wood' ? 0xffffff
        : (room.type === 'bedroom' ? 0xf6efe4 : (room.type === 'living' ? 0xf9f3e9 : 0xf7f0e5));
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshStandardMaterial({ map: t, color: tint, roughness: 0.85, metalness: 0 })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(cx, 0.004, cz);
      m.receiveShadow = true;
      group.add(m);
    });
    // 방 이름 라벨 (바닥에 옅게)
    if (!o.noLabels) {
      const r = room.rects[0];
      const [lx, lz] = to3D((r[0] + r[2]) / 2, (r[1] + r[3]) / 2);
      const c = document.createElement('canvas');
      c.width = 512; c.height = 128;
      const x = c.getContext('2d');
      x.clearRect(0, 0, 512, 128);
      x.font = '700 58px "Pretendard Variable","Noto Sans KR",sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillStyle = 'rgba(116,100,80,0.42)';
      x.fillText(room.name, 256, 68);
      const lt = new THREE.CanvasTexture(c);
      lt.colorSpace = THREE.SRGBColorSpace;
      const lm = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 0.375),
        new THREE.MeshBasicMaterial({ map: lt, transparent: true, depthWrite: false, opacity: 0.85 })
      );
      lm.rotation.x = -Math.PI / 2;
      lm.position.set(lx, 0.02, lz);
      lm.renderOrder = 2;
      group.add(lm);
    }
  });

  // 벽
  WALLS.forEach((w) => buildWall(group, w, o));

  // 방별 포인트 벽 (안쪽 면)
  const wallA = o.translucent ? Math.max(0.3, (o.wallAlpha == null ? 0.5 : o.wallAlpha) - 0.08) : 1;
  ROOMS.forEach((room) => {
    if (!room.accent) return;
    const r = room.rects[0];
    const [cx, cz] = to3D((r[0] + r[2]) / 2, r[3] - 0.07);
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(r[2] - r[0] - 0.08, o.fullWalls ? 2.2 : 1.42, 0.02),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(room.accent), roughness: 0.95,
        transparent: !!o.translucent, opacity: wallA, depthWrite: !o.translucent,
      })
    );
    panel.position.set(cx, (o.fullWalls ? 2.2 : 1.42) / 2, cz);
    panel.receiveShadow = true;
    group.add(panel);
  });

  // 붙박이
  kitchenBuiltins(group);
  bath1Builtins(group);
  bath2Builtins(group);
  dressBuiltins(group);
  entranceBuiltins(group);
  storageBuiltins(group);
  balconyDetails(group);

  return group;
}
