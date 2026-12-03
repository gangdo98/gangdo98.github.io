/* 우리 집 59㎡ 4-Bay — 평면도 기반 3D 집 구조 (방·벽·창문·문·붙박이) */
import * as THREE from 'three';

/* 평면 좌표(X 오른쪽, Y 위=북쪽) → 3D 좌표(x, z) */
export const HOUSE = { W: 13.0, D: 7.3 };
export function to3D(X, Y) { return [X - HOUSE.W / 2, HOUSE.D / 2 - Y]; }
export function toPlan(x, z) { return [x + HOUSE.W / 2, HOUSE.D / 2 - z]; }

/* 방: 평면 좌표 사각형 */
export const ROOMS = [
  { id: 'master-balcony', name: '안방 발코니', type: 'balcony', floor: 'tile', rects: [[0.2, 0.2, 3.5, 1.45]] },
  { id: 'master', name: '안방', type: 'bedroom', floor: 'wood', rects: [[0.2, 1.45, 3.5, 5.05]] },
  { id: 'dress', name: '드레스룸', type: 'dress', floor: 'wood', rects: [[2.2, 5.05, 3.5, 6.3]] },
  { id: 'bath1', name: '부부욕실', type: 'bath', floor: 'tile', rects: [[0.2, 5.05, 2.2, 7.1]] },
  { id: 'living', name: '거실', type: 'living', floor: 'wood', rects: [[3.7, 0.2, 7.4, 3.8]] },
  { id: 'kitchen', name: '주방·식당', type: 'kitchen', floor: 'wood', rects: [[3.7, 3.8, 7.4, 7.1]] },
  { id: 'corridor', name: '복도', type: 'corridor', floor: 'wood', rects: [[7.4, 3.6, 12.8, 4.9]] },
  { id: 'bath2', name: '공용욕실', type: 'bath', floor: 'tile', rects: [[7.4, 4.9, 8.9, 7.1]] },
  { id: 'entrance', name: '현관', type: 'hall', floor: 'checker', rects: [[8.9, 4.9, 10.4, 7.1]] },
  { id: 'utility', name: '다용도 발코니', type: 'balcony', floor: 'tile', rects: [[10.4, 4.9, 12.8, 7.1]] },
  { id: 'nursery', name: '토실이 방', type: 'bedroom', floor: 'wood', accent: '#eaf5ee', rects: [[7.4, 0.2, 10.1, 3.6]] },
  { id: 'small2', name: '작은방 2', type: 'bedroom', floor: 'wood', accent: '#f4effa', rects: [[10.1, 0.2, 12.8, 3.6]] },
];

export const AREAS = [
  { id: 'all', name: '전체', focus: { X: 6.5, Y: 3.65, r: 7.6, pad: 0.97 } },
  { id: 'nursery', name: '토실이 방', focus: { X: 8.75, Y: 1.9, r: 1.85, pad: 1.5 } },
  { id: 'living', name: '거실', focus: { X: 5.55, Y: 2.0, r: 2.15, pad: 1.45 } },
  { id: 'master', name: '안방', focus: { X: 1.85, Y: 3.25, r: 2.1, pad: 1.45 } },
  { id: 'kitchen', name: '주방', focus: { X: 5.55, Y: 5.45, r: 2.1, pad: 1.45 } },
];

/* 벽: 평면 선분 + 두께 + 높이 + 개구부(문/창) */
export const WALLS = [
  /* ── 외벽 ── */
  { x1: 0.1, y1: 0.1, x2: 12.9, y2: 0.1, t: 0.18, h: 1.15, kind: 'ext', face: 'south', openings: [
    { a: 0.55, b: 3.15, type: 'window', sill: 0.32, top: 1.1 },
    { a: 3.95, b: 6.9, type: 'window', sill: 0.28, top: 1.12 },
    { a: 7.75, b: 9.75, type: 'window', sill: 0.32, top: 1.1 },
    { a: 10.45, b: 12.45, type: 'window', sill: 0.32, top: 1.1 },
  ] },
  { x1: 0.1, y1: 0.1, x2: 0.1, y2: 7.2, t: 0.18, h: 2.35, kind: 'ext', face: 'west' },
  { x1: 12.9, y1: 0.1, x2: 12.9, y2: 7.2, t: 0.18, h: 1.15, kind: 'ext', face: 'east', openings: [
    { a: 5.35, b: 6.65, type: 'window', sill: 0.32, top: 1.1 },
  ] },
  { x1: 0.1, y1: 7.2, x2: 12.9, y2: 7.2, t: 0.18, h: 2.35, kind: 'ext', face: 'north', openings: [
    { a: 0.75, b: 1.7, type: 'window', sill: 0.95, top: 1.95 },
    { a: 4.6, b: 6.4, type: 'window', sill: 0.95, top: 1.95 },
    { a: 9.35, b: 10.25, type: 'door', door: true },
  ] },

  /* ── 내벽 ── */
  { x1: 3.6, y1: 0.2, x2: 3.6, y2: 7.1, t: 0.1, h: 1.5, openings: [
    { a: 2.95, b: 3.85, type: 'door' },
  ] },
  { x1: 0.2, y1: 5.05, x2: 3.5, y2: 5.05, t: 0.1, h: 1.5, openings: [
    { a: 2.55, b: 3.35, type: 'door' },
  ] },
  { x1: 2.2, y1: 5.05, x2: 2.2, y2: 7.1, t: 0.1, h: 1.5, openings: [
    { a: 5.6, b: 6.4, type: 'door' },
  ] },
  { x1: 7.4, y1: 0.2, x2: 7.4, y2: 3.6, t: 0.1, h: 1.5 },
  { x1: 7.4, y1: 3.6, x2: 12.8, y2: 3.6, t: 0.1, h: 1.5, openings: [
    { a: 7.65, b: 8.45, type: 'door' },
    { a: 10.3, b: 11.1, type: 'door' },
  ] },
  { x1: 10.1, y1: 0.2, x2: 10.1, y2: 3.6, t: 0.1, h: 1.5 },
  { x1: 7.4, y1: 4.9, x2: 12.8, y2: 4.9, t: 0.1, h: 1.5, openings: [
    { a: 7.7, b: 8.45, type: 'door' },
    { a: 8.95, b: 10.35, type: 'open' },
    { a: 10.7, b: 11.5, type: 'door' },
  ] },
  { x1: 8.9, y1: 4.9, x2: 8.9, y2: 7.1, t: 0.1, h: 1.5 },
  { x1: 10.4, y1: 4.9, x2: 10.4, y2: 7.1, t: 0.1, h: 1.5 },
  /* 거실·주방 사이 낮은 가벽 */
  { x1: 3.7, y1: 3.8, x2: 4.6, y2: 3.8, t: 0.12, h: 1.05, kind: 'low' },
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
      x.fillStyle = '#dfc4a0'; x.fillRect(0, 0, S, S);
      const rows = 5, h = S / rows;
      for (let r = 0; r < rows; r += 1) {
        const k = 198 + ((r * 37) % 22);
        x.fillStyle = 'rgb(' + (k + 16) + ',' + (k - 12) + ',' + (k - 52) + ')';
        x.fillRect(0, r * h, S, h - 2);
        x.strokeStyle = 'rgba(150,118,78,.24)';
        x.lineWidth = 2;
        x.beginPath(); x.moveTo(0, r * h + 0.5); x.lineTo(S, r * h + 0.5); x.stroke();
        x.strokeStyle = 'rgba(255,255,255,.25)';
        x.beginPath(); x.moveTo(0, r * h + (r % 2 ? 6 : S / 2)); x.lineTo(S, r * h + (r % 2 ? 6 : S / 2)); x.stroke();
        for (let g = 0; g < 5; g += 1) {
          x.strokeStyle = 'rgba(160,126,86,' + (0.05 + g * 0.012) + ')';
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
  wall: () => new THREE.MeshStandardMaterial({ color: 0xf7f1e6, roughness: 0.96, metalness: 0, side: THREE.DoubleSide }),
  ext: () => new THREE.MeshStandardMaterial({ color: 0xefe5d6, roughness: 0.95, metalness: 0, side: THREE.DoubleSide }),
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
  const mat = isExt ? MAT.ext() : MAT.wall();
  const glassMat = MAT.glass();
  const trimMat = MAT.trim();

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
      // 문 위 상인방 (벽 높이가 충분할 때)
      if (s.type === 'door' && h > 2.0) {
        boxAt(group, w, h - 2.05, t, mat, px, 2.05 + (h - 2.05) / 2, pz, ry);
      }
      // 문틀
      const jw = 0.05;
      [s.a, s.b].forEach((edge) => {
        const [jx, jz] = horizontal ? to3D(edge, fixed) : to3D(fixed, edge);
        boxAt(group, jw, s.type === 'door' ? 2.05 : h, t + 0.03, trimMat, jx, (s.type === 'door' ? 2.05 : h) / 2, jz, ry);
      });
      // 문턱
      boxAt(group, w, 0.02, t + 0.05, s.type === 'door' ? MAT.woodDark() : trimMat, px, 0.011, pz, ry);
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
function kitchenBuiltins(group) {
  const white = MAT.white();
  const wood = MAT.wood();
  const woodDark = MAT.woodDark();
  const stone = MAT.stone();
  const dark = MAT.dark();
  const metal = MAT.metal();

  // ㄱ자 상판 (북쪽 벽 + 서쪽 벽)
  const northY = 7.1, wX0 = 3.7, wX1 = 6.35;
  const counterH = 0.9, counterD = 0.6;
  const [cx, cz] = to3D((wX0 + wX1) / 2, northY - counterD / 2);
  boxAt(group, wX1 - wX0, counterH, counterD, white, cx, counterH / 2, cz);
  boxAt(group, wX1 - wX0 + 0.02, 0.05, counterD + 0.04, stone, cx, counterH + 0.02, cz);
  // 서쪽 벽면 카운터
  const sy0 = 5.0, sy1 = northY - counterD;
  const [sx, sz] = to3D(wX0 + counterD / 2, (sy0 + sy1) / 2);
  boxAt(group, counterD, counterH, sy1 - sy0, white, sx, counterH / 2, sz);
  boxAt(group, counterD + 0.04, 0.05, sy1 - sy0 + 0.02, stone, sx, counterH + 0.02, sz);

  // 상부장 (북쪽)
  const [ux, uz] = to3D((wX0 + wX1) / 2, northY - 0.18);
  boxAt(group, wX1 - wX0, 0.62, 0.36, white, ux, 1.95, uz);
  for (let i = 0; i < 3; i += 1) {
    const [hx, hz] = to3D(wX0 + 0.45 + i * (wX1 - wX0 - 0.9) / 2, northY - 0.38);
    boxAt(group, 0.02, 0.16, 0.02, metal, hx, 1.78, hz);
  }

  // 싱크대
  const [kx, kz] = to3D(5.05, northY - counterD / 2);
  boxAt(group, 0.72, 0.03, 0.44, MAT.metal(), kx, counterH + 0.045, kz);
  boxAt(group, 0.6, 0.02, 0.34, MAT.water(), kx, counterH + 0.035, kz);
  boxAt(group, 0.03, 0.2, 0.03, metal, kx, counterH + 0.14, kz - 0.16);
  boxAt(group, 0.03, 0.03, 0.14, metal, kx, counterH + 0.23, kz - 0.09);

  // 인덕션
  const [ix, iz] = to3D(6.0, northY - counterD / 2);
  boxAt(group, 0.58, 0.02, 0.44, dark, ix, counterH + 0.045, iz);
  [-0.14, 0.14].forEach((dx) => [-0.1, 0.1].forEach((dz) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.008, 18),
      new THREE.MeshStandardMaterial({ color: 0x2a2830, roughness: 0.35 }));
    const [bx, bz] = to3D(6.0 + dx, northY - counterD / 2 + dz);
    m.position.set(bx, counterH + 0.055, bz);
    group.add(m);
  }));
  // 후드
  const [kx2, kz2] = to3D(6.0, northY - 0.3);
  boxAt(group, 0.62, 0.3, 0.5, MAT.metal(), kx2, 1.78, kz2);

  // 냉장고 자리 표시용 라인
  const [fx, fz] = to3D(6.85, northY - 0.42);
  boxAt(group, 0.95, 0.02, 0.7, stone, fx, counterH + 0.01, fz);
}

function bath1Builtins(group) {
  // 부부욕실: 변기·세면대·샤워부스
  const white = MAT.white();
  const [tx, tz] = to3D(0.62, 5.45);
  boxAt(group, 0.4, 0.42, 0.6, white, tx, 0.21, tz);
  boxAt(group, 0.36, 0.16, 0.44, white, tx, 0.5, tz - 0.02);
  boxAt(group, 0.4, 0.5, 0.18, white, tx, 0.65, tz - 0.28);

  const [vx, vz] = to3D(1.95, 5.25);
  boxAt(group, 0.9, 0.8, 0.48, MAT.wood(), vx, 0.4, vz);
  boxAt(group, 0.94, 0.05, 0.52, white, vx, 0.83, vz);
  boxAt(group, 0.5, 0.06, 0.34, MAT.water(), vx, 0.86, vz);
  boxAt(group, 0.03, 0.18, 0.03, MAT.metal(), vx, 0.97, vz - 0.16);
  // 거울
  boxAt(group, 0.8, 0.7, 0.03, MAT.glass(), vx, 1.45, vz - 0.24);

  // 샤워부스 (북서 코너)
  const [sx, sz] = to3D(0.85, 6.55);
  boxAt(group, 1.2, 0.06, 0.9, MAT.stone(), sx, 0.03, sz);
  boxAt(group, 1.2, 1.0, 0.02, MAT.glass(), sx, 1.0, sz + 0.44);
  boxAt(group, 0.02, 1.0, 0.9, MAT.glass(), sx + 0.59, 1.0, sz);
  boxAt(group, 0.02, 0.25, 0.02, MAT.metal(), sx, 1.6, sz - 0.3);
}

function bath2Builtins(group) {
  const white = MAT.white();
  // 욕조
  const [bx, bz] = to3D(7.95, 6.55);
  boxAt(group, 1.5, 0.55, 0.8, white, bx, 0.275, bz);
  boxAt(group, 1.32, 0.28, 0.62, MAT.water(), bx, 0.45, bz);
  boxAt(group, 0.03, 0.16, 0.03, MAT.metal(), bx, 0.62, bz - 0.32);
  // 변기
  const [tx, tz] = to3D(7.7, 5.3);
  boxAt(group, 0.4, 0.42, 0.6, white, tx, 0.21, tz);
  boxAt(group, 0.36, 0.16, 0.44, white, tx, 0.5, tz - 0.02);
  boxAt(group, 0.4, 0.5, 0.18, white, tx, 0.65, tz - 0.28);
  // 세면대
  const [vx, vz] = to3D(8.55, 5.1);
  boxAt(group, 0.5, 0.78, 0.42, MAT.wood(), vx, 0.39, vz);
  boxAt(group, 0.54, 0.05, 0.46, white, vx, 0.8, vz);
  boxAt(group, 0.34, 0.06, 0.28, MAT.water(), vx, 0.83, vz);
  boxAt(group, 0.6, 0.6, 0.03, MAT.glass(), vx, 1.4, vz - 0.21);
}

function entranceBuiltins(group) {
  // 신발장
  const wood = MAT.wood();
  const [sx, sz] = to3D(9.15, 6.0);
  boxAt(group, 0.36, 2.1, 1.7, wood, sx, 1.05, sz);
  for (let i = 0; i < 3; i += 1) {
    boxAt(group, 0.02, 0.02, 0.4, MAT.woodDark(), sx + 0.19, 0.6 + i * 0.5, sz - 0.5 + i * 0.5);
  }
  // 현관문
  const [dx, dz] = to3D(9.8, 7.18);
  boxAt(group, 0.95, 2.05, 0.08, MAT.woodDark(), dx, 1.03, dz);
  boxAt(group, 0.06, 0.06, 0.12, MAT.metal(), dx + 0.36, 1.0, dz - 0.06);
}

function small2Closet(group) {
  // 작은방 2 우상단 붙박이장
  const [cx, cz] = to3D(11.95, 3.12);
  boxAt(group, 1.5, 2.3, 0.6, MAT.white(), cx, 1.15, cz);
  for (let i = 0; i < 2; i += 1) {
    boxAt(group, 0.72, 2.1, 0.02, MAT.trim(), cx - 0.37 + i * 0.74, 1.12, cz - 0.31);
    boxAt(group, 0.02, 0.2, 0.03, MAT.metal(), cx - 0.03 + i * 0.05, 1.2, cz - 0.33);
  }
}

function balconyDetails(group) {
  // 안방 발코니 난간 + 화분
  const [bx, bz] = to3D(1.85, 0.32);
  boxAt(group, 3.0, 0.9, 0.05, MAT.glass(), bx, 0.45, bz);
  boxAt(group, 3.0, 0.04, 0.08, MAT.trim(), bx, 0.9, bz);
  // 다용도 발코니 빨래건조대
  const [ux, uz] = to3D(11.6, 6.2);
  boxAt(group, 1.6, 0.03, 0.03, MAT.metal(), ux, 1.5, uz);
  boxAt(group, 0.03, 1.5, 0.03, MAT.metal(), ux - 0.8, 0.75, uz);
  boxAt(group, 0.03, 1.5, 0.03, MAT.metal(), ux + 0.8, 0.75, uz);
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
        : (room.type === 'bedroom' ? 0xfff2e2 : (room.type === 'living' ? 0xfffaf2 : 0xfff6ea));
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
  ROOMS.forEach((room) => {
    if (!room.accent) return;
    const r = room.rects[0];
    const [cx, cz] = to3D((r[0] + r[2]) / 2, r[3] - 0.07);
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(r[2] - r[0] - 0.08, o.fullWalls ? 2.2 : 1.42, 0.02),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(room.accent), roughness: 0.95 })
    );
    panel.position.set(cx, (o.fullWalls ? 2.2 : 1.42) / 2, cz);
    panel.receiveShadow = true;
    group.add(panel);
  });

  // 붙박이
  kitchenBuiltins(group);
  bath1Builtins(group);
  bath2Builtins(group);
  entranceBuiltins(group);
  small2Closet(group);
  balconyDetails(group);

  return group;
}
