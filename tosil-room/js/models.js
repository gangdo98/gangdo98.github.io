/* 토실이 방 꾸미기 — 3D 로우폴리 미니어처 가구·가전·장난감 모델 */
import * as THREE from 'three';

export const COL = {
  wood: '#dcbb92', woodDark: '#bd9668', cream: '#fff7ea', white: '#fdfbf6',
  mint: '#bfe4d2', mintDeep: '#8ec9ae', pink: '#f7c9d3', pinkDeep: '#eaa9b9',
  butter: '#f8e6ac', butterDeep: '#eed48b', lav: '#ded2f2', lavDeep: '#c3b1e6',
  sky: '#cfe7f4', skyDeep: '#a9d3e8', gray: '#e2ddd3', grayDeep: '#c3bcb0',
  charcoal: '#4a4650', ink: '#3b3742', metal: '#c8ccd2', glass: '#dceef5',
  leaf: '#a8cf9e', leafDeep: '#7fb478', soil: '#8a6a52', warm: '#ffe6bd',
  black: '#39353c', screen: '#2c3340', orange: '#f3b98a', brown: '#a97c56',
};

/* 색상 테마 14종 — 우드(3) · 모노톤(5) · 파스텔·포인트(6) */
export const TONES = [
  { id: 'natural', name: '내추럴', swatch: '#dcbb92', wood: '#dcbb92', accent: '#e9c9a6', soft: '#f6e9d8' },
  { id: 'oak', name: '오크', swatch: '#c9a678', wood: '#c9a678', accent: '#b8935f', soft: '#f1e5d3' },
  { id: 'walnut', name: '월넛', swatch: '#a97c56', wood: '#b08660', accent: '#966a48', soft: '#ece0d2' },
  { id: 'white', name: '화이트', swatch: '#f7f2e8', wood: '#f6efe2', accent: '#eae1d2', soft: '#fdf8f0' },
  { id: 'ivory', name: '아이보리', swatch: '#f2e8d5', wood: '#f0e6d1', accent: '#e3d6bd', soft: '#faf4e8' },
  { id: 'gray', name: '그레이', swatch: '#cfcabf', wood: '#c9c4b9', accent: '#bab4a8', soft: '#ece9e2' },
  { id: 'charcoal', name: '차콜', swatch: '#5a5560', wood: '#57525c', accent: '#4a4650', soft: '#d8d5da' },
  { id: 'black', name: '블랙', swatch: '#3a363d', wood: '#3a363d', accent: '#2f2b32', soft: '#cfccd2' },
  { id: 'mint', name: '민트', swatch: '#bfe4d2', wood: '#cbe9da', accent: '#a9d8c2', soft: '#eaf7f0' },
  { id: 'pink', name: '베이비핑크', swatch: '#f7c9d3', wood: '#f9d8df', accent: '#f0b6c5', soft: '#fdeef2' },
  { id: 'butter', name: '버터옐로우', swatch: '#f8e6ac', wood: '#f8e7b1', accent: '#efd691', soft: '#fbf4dc' },
  { id: 'sky', name: '스카이블루', swatch: '#cfe7f4', wood: '#d5ebf6', accent: '#a9d3e8', soft: '#eef7fc' },
  { id: 'lav', name: '라벤더', swatch: '#ded2f2', wood: '#e2d7f4', accent: '#c3b1e6', soft: '#f3eefc' },
  { id: 'sage', name: '세이지그린', swatch: '#b6c9b0', wood: '#bccdb4', accent: '#9fb69a', soft: '#eef4ec' },
];

function toneOf(id) {
  for (let i = 0; i < TONES.length; i += 1) if (TONES[i].id === id) return TONES[i];
  return TONES[0];
}

function darker(hex, amt) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, -amt);
  return '#' + c.getHexString();
}
function lighter(hex, amt) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, amt);
  return '#' + c.getHexString();
}

const geoCache = new Map();
function geo(key, make) {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
}
const matCache = new Map();
export function mat(color, opts) {
  const o = opts || {};
  const key = color + '|' + (o.roughness ?? 0.86) + '|' + (o.metalness ?? 0.02) + '|' +
    (o.transparent ? (o.opacity ?? 0.5) : 1) + '|' + (o.emissive || '') + '|' + (o.emissiveIntensity || 0);
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      roughness: o.roughness ?? 0.86,
      metalness: o.metalness ?? 0.02,
      side: THREE.DoubleSide,
      transparent: !!o.transparent,
      opacity: o.transparent ? (o.opacity ?? 0.5) : 1,
      emissive: o.emissive ? new THREE.Color(o.emissive) : 0x000000,
      emissiveIntensity: o.emissiveIntensity ?? 1,
      depthWrite: !o.transparent,
    });
    matCache.set(key, m);
  }
  return m;
}

class Kit {
  constructor(group, tone) {
    this.g = group;
    this.tone = tone;
  }
  c(v) {
    if (v === 'wood') return this.tone.wood;
    if (v === 'accent') return this.tone.accent;
    if (v === 'soft') return this.tone.soft;
    if (v === 'woodDark') return darker(this.tone.wood, 0.09);
    return COL[v] || v;
  }
  add(mesh, opts) {
    const o = opts || {};
    mesh.position.set(o.x || 0, o.y || 0, o.z || 0);
    if (o.rx) mesh.rotation.x = o.rx;
    if (o.ry) mesh.rotation.y = o.ry;
    if (o.rz) mesh.rotation.z = o.rz;
    if (o.sx) mesh.scale.x = o.sx;
    if (o.sy) mesh.scale.y = o.sy;
    if (o.sz) mesh.scale.z = o.sz;
    mesh.castShadow = o.cast !== false;
    mesh.receiveShadow = o.recv !== false;
    this.g.add(mesh);
    return mesh;
  }
  box(w, h, d, color, o) {
    const g = geo('b' + w + '_' + h + '_' + d, () => new THREE.BoxGeometry(w, h, d));
    return this.add(new THREE.Mesh(g, mat(this.c(color), o && o.matOpts)), o);
  }
  cyl(rt, rb, h, color, o) {
    const seg = (o && o.seg) || 18;
    const g = geo('c' + rt + '_' + rb + '_' + h + '_' + seg,
      () => new THREE.CylinderGeometry(rt, rb, h, seg));
    return this.add(new THREE.Mesh(g, mat(this.c(color), o && o.matOpts)), o);
  }
  sph(r, color, o) {
    const seg = (o && o.seg) || 14;
    const g = geo('s' + r + '_' + seg, () => new THREE.SphereGeometry(r, seg, Math.max(8, seg - 2)));
    return this.add(new THREE.Mesh(g, mat(this.c(color), o && o.matOpts)), o);
  }
  tor(r, tube, color, o) {
    const seg = (o && o.seg) || 16;
    const arc = (o && o.arc) || Math.PI * 2;
    const g = geo('t' + r + '_' + tube + '_' + seg + '_' + arc.toFixed(3),
      () => new THREE.TorusGeometry(r, tube, 8, seg, arc));
    return this.add(new THREE.Mesh(g, mat(this.c(color), o && o.matOpts)), o);
  }
  cone(r, h, color, o) {
    const seg = (o && o.seg) || 16;
    const g = geo('k' + r + '_' + h + '_' + seg, () => new THREE.ConeGeometry(r, h, seg));
    return this.add(new THREE.Mesh(g, mat(this.c(color), o && o.matOpts)), o);
  }
  plane(w, h, color, o) {
    const g = geo('p' + w + '_' + h, () => new THREE.PlaneGeometry(w, h));
    const m = o && o.texture ? new THREE.MeshStandardMaterial({
      map: o.texture, side: THREE.DoubleSide, roughness: 0.9, metalness: 0,
    }) : mat(this.c(color), o && o.matOpts);
    return this.add(new THREE.Mesh(g, m), o);
  }
}

/* ───────────── 공용 조각 ───────────── */
function legs(K, w, d, h, color, t) {
  const r = t || 0.022;
  [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]].forEach((p) => {
    K.cyl(r, r * 0.82, h, color, { x: p[0], y: h / 2, z: p[1] });
  });
}
function knob(K, x, y, z, color) {
  K.sph(0.022, color, { x, y, z, seg: 10 });
}
function books(K, x, y, z, count, ry, colors) {
  let cx = 0;
  for (let i = 0; i < count; i += 1) {
    const w = 0.028 + (i % 3) * 0.006;
    const h = 0.13 + ((i * 7) % 5) * 0.012;
    K.box(w, h, 0.11, colors[(i + count) % colors.length], {
      x: x + cx, y: y + h / 2, z, ry: ry || 0,
    });
    cx += w + 0.009;
  }
}

/* ───────────── 침대·수면 ───────────── */
function crib(K) {
  const W = 1.42, D = 0.74, H = 0.94;
  ['-1', '1'].forEach((sx) => {
    ['-1', '1'].forEach((sz) => {
      K.cyl(0.036, 0.04, H, 'wood', { x: +sx * W / 2, y: H / 2, z: +sz * D / 2 });
    });
  });
  // 긴 쪽 창살
  for (let i = 0; i < 11; i += 1) {
    const z = -D / 2 + 0.08 + i * ((D - 0.16) / 10);
    [-1, 1].forEach((s) => K.box(0.026, 0.4, 0.026, 'wood', { x: s * W / 2, y: 0.64, z }));
  }
  // 짧은 쪽 창살
  for (let i = 0; i < 5; i += 1) {
    const x = -W / 2 + 0.22 + i * ((W - 0.44) / 4);
    [-1, 1].forEach((s) => K.box(0.026, 0.4, 0.026, 'wood', { x, y: 0.64, z: s * D / 2 }));
  }
  // 상단 레일
  [-1, 1].forEach((s) => {
    K.box(0.05, 0.055, D, 'wood', { x: s * W / 2, y: 0.9, z: 0 });
    K.box(W, 0.055, 0.05, 'wood', { x: 0, y: 0.9, z: s * D / 2 });
    K.box(0.05, 0.04, D, 'wood', { x: s * W / 2, y: 0.4, z: 0 });
  });
  // 매트리스 + 침구
  K.box(W - 0.14, 0.12, D - 0.14, 'cream', { y: 0.47 });
  K.box(W - 0.2, 0.03, D - 0.24, 'soft', { y: 0.545 });
  K.box(0.42, 0.085, 0.24, 'white', { x: -W / 2 + 0.36, y: 0.585, z: 0, ry: 0.05 });
  K.box(0.66, 0.055, D - 0.2, 'accent', { x: 0.22, y: 0.575, z: 0 });
  // 밑 프레임
  K.box(W - 0.1, 0.05, D - 0.1, 'woodDark', { y: 0.36 });
}

function bumperBed(K) {
  const W = 1.84, D = 0.88;
  K.box(W, 0.2, D, 'wood', { y: 0.14 });
  legs(K, W - 0.14, D - 0.1, 0.12, 'woodDark', 0.03);
  K.box(W - 0.12, 0.16, D - 0.12, 'soft', { y: 0.32 });
  K.box(W - 0.2, 0.07, D - 0.2, 'cream', { y: 0.44 });
  // 범퍼(레일)
  const b = 0.1;
  K.cyl(b, b, W - 0.1, 'accent', { y: 0.5, z: -D / 2 + 0.07, rz: Math.PI / 2, seg: 12 });
  [-1, 1].forEach((s) => K.cyl(b, b, D - 0.12, 'accent', { y: 0.5, x: s * (W / 2 - 0.07), rx: Math.PI / 2, seg: 12 }));
  K.box(0.38, 0.12, 0.22, 'white', { x: -W / 2 + 0.36, y: 0.55, z: 0.02, ry: 0.06 });
  K.box(0.6, 0.09, D - 0.22, 'pink', { x: 0.36, y: 0.53, z: 0.01 });
}

function daybed(K) {
  const W = 1.92, D = 0.94;
  K.box(W, 0.22, D, 'wood', { y: 0.2 });
  legs(K, W - 0.12, D - 0.12, 0.16, 'woodDark', 0.028);
  K.box(W - 0.1, 0.16, D - 0.1, 'soft', { y: 0.39 });
  K.box(W - 0.16, 0.06, D - 0.16, 'cream', { y: 0.5 });
  // 등받이
  K.box(W, 0.5, 0.09, 'wood', { y: 0.62, z: -D / 2 + 0.05 });
  K.box(W - 0.24, 0.36, 0.12, 'soft', { y: 0.66, z: -D / 2 + 0.13 });
  K.box(0.5, 0.13, 0.28, 'white', { x: -0.52, y: 0.6, z: -0.16, ry: 0.08 });
  K.box(0.5, 0.13, 0.28, 'white', { x: 0.04, y: 0.6, z: -0.16, ry: -0.06 });
  K.box(0.66, 0.08, D - 0.2, 'accent', { x: 0.6, y: 0.57, z: 0.02 });
}

function babySofa(K) {
  const W = 0.86, D = 0.6;
  K.box(W, 0.16, D, 'soft', { y: 0.22 });
  [-1, 1].forEach((s) => {
    K.box(0.14, 0.3, D, 'soft', { x: s * (W / 2 - 0.07), y: 0.34, z: 0 });
  });
  K.box(W, 0.36, 0.12, 'soft', { y: 0.4, z: -D / 2 + 0.06 });
  K.box(W - 0.3, 0.1, D - 0.16, 'accent', { y: 0.34, z: 0.02 });
  K.box(0.2, 0.18, 0.08, 'pink', { x: -0.2, y: 0.42, z: -D / 2 + 0.14, ry: 0.3 });
  legs(K, W - 0.12, D - 0.12, 0.14, 'wood', 0.02);
}

/* ───────────── 수유·케어 ───────────── */
function changingTable(K) {
  const W = 1.0, D = 0.56;
  K.box(W, 0.52, D, 'wood', { y: 0.6 });
  K.box(W + 0.04, 0.05, D + 0.04, 'woodDark', { y: 0.86 });
  K.box(W - 0.08, 0.3, 0.02, 'accent', { y: 0.55, z: D / 2 });
  knob(K, -0.15, 0.6, D / 2 + 0.02, 'woodDark');
  knob(K, 0.15, 0.6, D / 2 + 0.02, 'woodDark');
  legs(K, W - 0.1, D - 0.1, 0.32, 'woodDark', 0.03);
  // 교환 매트
  K.box(W - 0.1, 0.09, D - 0.12, 'soft', { y: 0.93 });
  K.box(W - 0.14, 0.05, 0.03, 'accent', { y: 0.99, z: -D / 2 + 0.1 });
  K.box(W - 0.14, 0.05, 0.03, 'accent', { y: 0.99, z: D / 2 - 0.1 });
  // 옆 수납
  K.box(0.16, 0.22, D - 0.16, 'cream', { x: W / 2 - 0.02, y: 0.72, z: 0.02 });
  K.box(0.16, 0.16, D - 0.16, 'pink', { x: W / 2 - 0.02, y: 0.5, z: 0.02 });
  // 아래 바구니
  K.box(0.34, 0.16, D - 0.16, 'butter', { x: -0.24, y: 0.42, z: 0 });
}

function glider(K) {
  const W = 0.8, D = 0.78;
  // 바닥 받침 + 흔들 곡선
  K.box(W - 0.1, 0.06, D - 0.18, 'woodDark', { y: 0.12 });
  [-1, 1].forEach((s) => {
    K.tor(0.42, 0.028, 'wood', { x: s * (W / 2 - 0.08), y: 0.42, rx: Math.PI / 2, arc: Math.PI * 0.42, rz: Math.PI / 2, ry: 0, seg: 12 });
  });
  K.box(W - 0.16, 0.16, D - 0.28, 'soft', { y: 0.34, z: 0.05 });
  K.box(W - 0.16, 0.62, 0.16, 'soft', { y: 0.6, z: -D / 2 + 0.16, rx: -0.12 });
  K.box(W - 0.1, 0.08, 0.2, 'soft', { y: 0.92, z: -D / 2 + 0.2, rx: -0.12 });
  [-1, 1].forEach((s) => {
    K.box(0.12, 0.2, D - 0.24, 'soft', { x: s * (W / 2 - 0.06), y: 0.5, z: 0.05 });
  });
  K.box(0.24, 0.3, 0.08, 'accent', { x: 0.06, y: 0.56, z: -D / 2 + 0.3, rx: -0.12 });
  // 발받침
  K.box(0.46, 0.1, 0.34, 'soft', { y: 0.3, z: D / 2 + 0.18 });
  K.box(0.46, 0.06, 0.34, 'wood', { y: 0.18, z: D / 2 + 0.18 });
  legs(K, 0.34, 0.24, 0.16, 'woodDark', 0.024);
}

function nightstand(K) {
  const W = 0.44, D = 0.4;
  K.box(W, 0.42, D, 'wood', { y: 0.28 });
  K.box(W + 0.03, 0.04, D + 0.03, 'woodDark', { y: 0.51 });
  [-1, 1].forEach((s) => K.box(W - 0.06, 0.13, 0.02, 'accent', { x: 0, y: 0.34 + s * 0.14, z: D / 2 }));
  knob(K, 0, 0.44, D / 2 + 0.02, 'woodDark');
  legs(K, W - 0.08, D - 0.08, 0.16, 'woodDark', 0.022);
}

/* ───────────── 수납·정리 ───────────── */
function drawer(K, n) {
  const W = 0.9, D = 0.46;
  const H = n === 5 ? 1.22 : 0.78;
  K.box(W, H, D, 'wood', { y: 0.12 + H / 2 });
  K.box(W + 0.03, 0.04, D + 0.03, 'woodDark', { y: 0.12 + H });
  const g = (H - 0.08) / n;
  for (let i = 0; i < n; i += 1) {
    const y = 0.12 + 0.04 + g / 2 + i * g;
    K.box(W - 0.08, g - 0.05, 0.03, 'accent', { y, z: D / 2 });
    knob(K, 0, y, D / 2 + 0.02, 'woodDark');
  }
  legs(K, W - 0.1, D - 0.1, 0.14, 'woodDark', 0.026);
}

function wardrobe(K) {
  const W = 1.06, D = 0.54, H = 1.86;
  K.box(W, H, D, 'wood', { y: 0.1 + H / 2 });
  K.box(W + 0.05, 0.06, D + 0.05, 'woodDark', { y: 0.1 + H });
  K.box(W - 0.08, H - 0.12, 0.02, 'accent', { y: 0.1 + H / 2, z: D / 2 - 0.01 });
  K.box(0.02, H - 0.12, 0.03, 'woodDark', { y: 0.1 + H / 2, z: D / 2 });
  [-1, 1].forEach((s) => K.cyl(0.012, 0.012, 0.14, 'woodDark', { x: s * 0.06, y: 1.0, z: D / 2 + 0.02 }));
  // 옆 손잡이 수납
  K.box(0.02, 0.3, D - 0.2, 'accent', { x: -W / 2 - 0.01, y: 0.7, z: 0 });
  legs(K, W - 0.12, D - 0.12, 0.1, 'woodDark', 0.03);
}

function frontShelf(K) {
  const W = 0.9, D = 0.36, H = 1.0;
  [-1, 1].forEach((s) => K.box(0.04, H, D, 'wood', { x: s * (W / 2 - 0.02), y: H / 2 }));
  K.box(W, H, 0.03, 'woodDark', { y: H / 2, z: -D / 2 + 0.02 });
  K.box(W, 0.05, D, 'wood', { y: H });
  K.box(W, 0.04, D, 'wood', { y: 0.05 });
  const bookColors = ['pink', 'mint', 'butter', 'lav', 'sky', 'orange'];
  for (let s = 0; s < 3; s += 1) {
    const y = 0.2 + s * 0.28;
    K.box(W - 0.1, 0.035, D - 0.04, 'wood', { y: y - 0.02, z: 0.02 });
    for (let i = 0; i < 5; i += 1) {
      const x = -W / 2 + 0.14 + i * 0.155;
      K.box(0.12, 0.18, 0.02, bookColors[(i + s * 2) % bookColors.length], { x, y: y + 0.09, z: D / 2 - 0.04, rx: -0.16 });
    }
  }
}

function rotateShelf(K) {
  const R = 0.27;
  K.cyl(R, R + 0.02, 0.04, 'woodDark', { y: 0.02 });
  K.cyl(0.03, 0.03, 1.38, 'wood', { y: 0.7 });
  const bookColors = ['pink', 'mint', 'butter', 'lav', 'sky'];
  for (let t = 0; t < 4; t += 1) {
    const y = 0.28 + t * 0.32;
    K.cyl(R, R, 0.035, 'wood', { y });
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + t * 0.4;
      K.box(0.05, 0.2, 0.12, bookColors[(i + t) % bookColors.length], {
        x: Math.cos(a) * (R - 0.08), y: y + 0.11, z: Math.sin(a) * (R - 0.08), ry: -a + Math.PI / 2,
      });
    }
  }
  K.sph(0.05, 'wood', { y: 1.42 });
}

function toyBox(K) {
  const W = 0.76, D = 0.46;
  K.box(W, 0.4, D, 'wood', { y: 0.22 });
  K.box(W - 0.06, 0.06, D - 0.06, 'accent', { y: 0.45 });
  K.box(W, 0.07, D, 'woodDark', { y: 0.5, z: -0.02, rx: -0.16 });
  K.sph(0.09, 'pink', { x: -0.18, y: 0.55, z: 0.02 });
  K.sph(0.07, 'mint', { x: 0.05, y: 0.56, z: 0.04 });
  K.box(0.12, 0.12, 0.12, 'butter', { x: 0.24, y: 0.55, z: 0.02, ry: 0.3 });
  K.box(W - 0.12, 0.02, 0.02, 'woodDark', { y: 0.32, z: D / 2 });
  legs(K, W - 0.12, D - 0.12, 0.1, 'woodDark', 0.024);
}

function diaperTrolley(K) {
  const W = 0.5, D = 0.38;
  ['-1', '1'].forEach((sx) => ['-1', '1'].forEach((sz) => {
    K.cyl(0.016, 0.016, 0.92, 'metal', { x: +sx * W / 2, y: 0.5, z: +sz * D / 2 });
  }));
  for (let t = 0; t < 3; t += 1) {
    const y = 0.3 + t * 0.3;
    K.box(W, 0.035, D, 'accent', { y });
    K.box(W, 0.05, 0.02, 'accent', { y: y + 0.03, z: D / 2 - 0.01 });
    K.box(W, 0.05, 0.02, 'accent', { y: y + 0.03, z: -D / 2 + 0.01 });
  }
  K.box(W + 0.02, 0.03, 0.03, 'woodDark', { y: 1.0, z: -D / 2 });
  // 내용물
  K.box(0.26, 0.14, 0.16, 'white', { y: 0.38, x: -0.06 });
  K.box(0.12, 0.16, 0.1, 'mint', { y: 0.7, x: 0.12 });
  K.cyl(0.05, 0.05, 0.16, 'sky', { y: 0.69, x: -0.15 });
  ['-1', '1'].forEach((sx) => ['-1', '1'].forEach((sz) => {
    K.cyl(0.035, 0.035, 0.03, 'charcoal', { x: +sx * W / 2, y: 0.035, z: +sz * D / 2, rx: Math.PI / 2 });
  }));
}

/* ───────────── 거실 가구 ───────────── */
function sofa3(K) {
  const W = 2.06, D = 0.9;
  K.box(W, 0.3, D, 'soft', { y: 0.28 });
  K.box(W, 0.28, 0.18, 'soft', { y: 0.56, z: -D / 2 + 0.09 });
  K.box(W, 0.1, D - 0.1, 'accent', { y: 0.42, z: 0.03 });
  for (let i = 0; i < 3; i += 1) {
    const x = -W / 3 + i * (W / 3);
    K.box(W / 3 - 0.06, 0.14, D - 0.2, 'accent', { x, y: 0.48, z: 0.04 });
    K.box(W / 3 - 0.08, 0.26, 0.14, 'soft', { x, y: 0.62, z: -D / 2 + 0.18 });
  }
  [-1, 1].forEach((s) => {
    K.box(0.16, 0.42, D, 'soft', { x: s * (W / 2 - 0.08), y: 0.4, z: 0 });
    K.box(0.16, 0.08, D, 'accent', { x: s * (W / 2 - 0.08), y: 0.62, z: 0 });
  });
  K.box(0.28, 0.24, 0.09, 'mint', { x: -0.6, y: 0.56, z: -D / 2 + 0.3, ry: 0.2 });
  K.box(0.28, 0.24, 0.09, 'butter', { x: 0.6, y: 0.56, z: -D / 2 + 0.3, ry: -0.2 });
  legs(K, W - 0.16, D - 0.16, 0.14, 'woodDark', 0.028);
}

function lowTable(K) {
  const W = 1.16, D = 0.68;
  K.box(W, 0.05, D, 'wood', { y: 0.33 });
  K.box(W - 0.12, 0.03, D - 0.12, 'woodDark', { y: 0.16 });
  legs(K, W - 0.16, D - 0.16, 0.32, 'wood', 0.026);
  // 다과
  K.cyl(0.07, 0.06, 0.02, 'white', { x: 0.1, y: 0.36, z: 0.02 });
  K.cyl(0.05, 0.045, 0.07, 'mint', { x: -0.2, y: 0.39, z: 0.05 });
  K.box(0.16, 0.02, 0.12, 'pink', { x: 0.34, y: 0.36, z: -0.04 });
}

function sideTable(K) {
  const R = 0.24;
  K.cyl(R, R, 0.04, 'wood', { y: 0.46 });
  K.cyl(R - 0.04, R - 0.04, 0.03, 'woodDark', { y: 0.2 });
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    K.cyl(0.018, 0.016, 0.46, 'wood', { x: Math.cos(a) * (R - 0.03), y: 0.23, z: Math.sin(a) * (R - 0.03) });
  }
  K.box(0.18, 0.04, 0.12, 'lav', { x: 0.02, y: 0.5, z: 0 });
}

function tvConsole(K) {
  const W = 1.62, D = 0.42;
  K.box(W, 0.42, D, 'wood', { y: 0.3 });
  K.box(W + 0.03, 0.04, D + 0.03, 'woodDark', { y: 0.52 });
  [-1, 1].forEach((s) => {
    K.box(W / 2 - 0.06, 0.32, 0.02, 'accent', { x: s * (W / 4), y: 0.3, z: D / 2 });
    K.cyl(0.01, 0.01, 0.1, 'woodDark', { x: s * (W / 4) + 0.18, y: 0.3, z: D / 2 + 0.02 });
  });
  K.box(W / 2 - 0.2, 0.2, 0.24, 'cream', { x: -W / 4, y: 0.32, z: 0.02 });
  K.box(0.16, 0.06, 0.14, 'charcoal', { x: W / 4 - 0.1, y: 0.58, z: 0 });
  legs(K, W - 0.14, D - 0.14, 0.1, 'woodDark', 0.024);
}

function babyFence(K) {
  const W = 1.54, D = 1.14, H = 0.66;
  const post = (x, z) => K.cyl(0.032, 0.032, H, 'wood', { x, y: H / 2, z });
  const sides = [
    { x: 0, z: -D / 2, w: W, d: 0.06 },
    { x: 0, z: D / 2, w: W, d: 0.06 },
    { x: -W / 2, z: 0, w: 0.06, d: D },
    { x: W / 2, z: 0, w: 0.06, d: D },
  ];
  sides.forEach((s) => {
    K.box(s.w, 0.05, s.d, 'wood', { x: s.x, y: H, z: s.z });
    K.box(s.w, 0.04, s.d, 'wood', { x: s.x, y: 0.1, z: s.z });
    // 패널 메시
    K.box(s.w - 0.02, H - 0.2, s.d * 0.4, 'white', {
      x: s.x, y: H / 2, z: s.z, matOpts: { transparent: true, opacity: 0.55 },
    });
    for (let i = -1; i <= 1; i += 1) {
      K.box(s.w > s.d ? 0.03 : 0.07, H - 0.16, s.w > s.d ? 0.07 : 0.03, 'wood', {
        x: s.x + (s.w > s.d ? i * (W / 3.4) : 0), y: H / 2, z: s.z + (s.w > s.d ? 0 : i * (D / 3.4)),
      });
    }
  });
  post(-W / 2, -D / 2); post(W / 2, -D / 2); post(-W / 2, D / 2); post(W / 2, D / 2);
  post(0, -D / 2); post(0, D / 2); post(-W / 2, 0); post(W / 2, 0);
  // 문 손잡이
  K.cyl(0.02, 0.02, 0.12, 'mintDeep', { x: 0.18, y: 0.5, z: D / 2 + 0.05 });
  K.sph(0.03, 'mint', { x: 0.18, y: 0.57, z: D / 2 + 0.05 });
}

/* ───────────── 가전 ───────────── */
function sterilizer(K) {
  const W = 0.34, D = 0.3, H = 0.4;
  K.box(W, H, D, 'white', { y: H / 2 + 0.05 });
  K.box(W - 0.08, H - 0.12, 0.02, 'glass', { y: H / 2 + 0.06, z: D / 2, matOpts: { transparent: true, opacity: 0.45 } });
  K.box(W - 0.02, 0.05, D - 0.02, 'mint', { y: 0.02 });
  K.box(W - 0.06, 0.03, 0.02, 'mintDeep', { y: 0.12, z: D / 2 });
  K.box(0.06, 0.02, 0.02, 'butter', { x: -0.08, y: 0.38, z: D / 2 + 0.01, matOpts: { emissive: '#f6c86a', emissiveIntensity: 0.6 } });
  K.cyl(0.02, 0.03, 0.03, 'metal', { x: 0.1, y: 0.44, z: 0.06 });
  K.cyl(0.02, 0.03, 0.03, 'metal', { x: 0.02, y: 0.44, z: 0.06 });
}

function bottleWarmer(K) {
  K.cyl(0.11, 0.12, 0.05, 'white', { y: 0.03 });
  K.cyl(0.085, 0.1, 0.2, 'white', { y: 0.16 });
  K.cyl(0.075, 0.075, 0.2, 'sky', { y: 0.16, matOpts: { transparent: true, opacity: 0.4 } });
  K.cyl(0.04, 0.045, 0.05, 'white', { y: 0.28 });
  K.cyl(0.012, 0.012, 0.03, 'metal', { x: 0.09, y: 0.26, z: 0.02, rz: -0.6 });
  K.tor(0.06, 0.012, 'white', { x: 0.1, y: 0.18, arc: Math.PI * 1.2, ry: Math.PI / 2, seg: 12 });
  K.cyl(0.02, 0.02, 0.015, 'mint', { x: 0.05, y: 0.09, z: 0.09, rx: Math.PI / 2 });
}

function airPurifier(K) {
  const H = 0.98;
  K.cyl(0.15, 0.16, 0.04, 'white', { y: 0.02 });
  K.cyl(0.14, 0.15, H, 'white', { y: 0.05 + H / 2 });
  for (let i = 0; i < 7; i += 1) {
    K.tor(0.145, 0.004, 'gray', { y: 0.3 + i * 0.07, rx: Math.PI / 2, seg: 20 });
  }
  K.tor(0.15, 0.012, 'mint', { y: 0.05 + H, rx: Math.PI / 2, seg: 22 });
  K.cyl(0.1, 0.1, 0.012, 'mintDeep', { y: 0.06 + H });
  K.sph(0.012, 'mint', { y: 0.06 + H, x: 0.06, matOpts: { emissive: '#8ec9ae', emissiveIntensity: 1.4 } });
}

function humidifier(K) {
  K.cyl(0.15, 0.16, 0.06, 'white', { y: 0.03 });
  K.cyl(0.125, 0.135, 0.3, 'sky', { y: 0.21, matOpts: { transparent: true, opacity: 0.55 } });
  K.cyl(0.135, 0.135, 0.05, 'white', { y: 0.38 });
  K.cyl(0.05, 0.06, 0.06, 'white', { y: 0.43 });
  K.cyl(0.03, 0.05, 0.05, 'white', { y: 0.48 });
  K.cyl(0.04, 0.04, 0.02, 'mint', { y: 0.31, x: 0.06, z: 0.11, rx: Math.PI / 2 });
  K.box(0.03, 0.015, 0.01, 'butter', { x: -0.05, y: 0.14, z: 0.13, matOpts: { emissive: '#f6c86a', emissiveIntensity: 0.8 } });
}

function moodLight(K) {
  K.cyl(0.09, 0.11, 0.03, 'wood', { y: 0.015 });
  K.cyl(0.02, 0.025, 0.2, 'wood', { y: 0.13 });
  K.sph(0.13, 'warm', { y: 0.26, sy: 0.72, matOpts: { emissive: '#ffd9a0', emissiveIntensity: 0.55 } });
  K.cyl(0.13, 0.11, 0.04, 'butter', { y: 0.22 });
}

function babyCam(K) {
  K.cyl(0.05, 0.06, 0.02, 'white', { y: 0.01 });
  K.cyl(0.012, 0.012, 0.26, 'white', { y: 0.14 });
  K.cyl(0.012, 0.012, 0.12, 'white', { y: 0.34, rz: -0.5, x: 0.05 });
  K.sph(0.06, 'white', { x: 0.1, y: 0.38, z: 0.02 });
  K.cyl(0.035, 0.035, 0.03, 'charcoal', { x: 0.13, y: 0.38, z: 0.05, rz: Math.PI / 2 });
  K.cyl(0.022, 0.022, 0.005, 'screen', { x: 0.16, y: 0.38, z: 0.05, rz: Math.PI / 2 });
  K.sph(0.008, 'pinkDeep', { x: 0.12, y: 0.43, z: 0.03, matOpts: { emissive: '#ff6b81', emissiveIntensity: 1.6 } });
}

function robotVac(K) {
  K.cyl(0.17, 0.17, 0.075, 'white', { y: 0.04 });
  K.tor(0.168, 0.012, 'grayDeep', { y: 0.045, rx: Math.PI / 2, seg: 24 });
  K.cyl(0.05, 0.05, 0.02, 'charcoal', { y: 0.085 });
  K.sph(0.012, 'mint', { y: 0.09, x: 0.04, matOpts: { emissive: '#8ec9ae', emissiveIntensity: 1.2 } });
  // 충전독
  K.box(0.22, 0.1, 0.13, 'white', { x: 0, y: 0.05, z: -0.28 });
  K.box(0.1, 0.06, 0.04, 'gray', { x: 0, y: 0.06, z: -0.22 });
  K.box(0.02, 0.02, 0.02, 'mint', { x: 0.09, y: 0.11, z: -0.28, matOpts: { emissive: '#8ec9ae', emissiveIntensity: 1 } });
}

function aircon(K) {
  const W = 0.38, D = 0.32, H = 1.5;
  K.box(W, 0.06, D, 'white', { y: 0.03 });
  K.box(W, H, D, 'white', { y: 0.06 + H / 2 });
  K.box(W - 0.04, H - 0.3, 0.02, 'gray', { y: 0.06 + H / 2 + 0.1, z: D / 2 });
  for (let i = 0; i < 9; i += 1) {
    K.box(W - 0.08, 0.012, 0.02, 'white', { y: 0.4 + i * 0.07, z: D / 2 + 0.005 });
  }
  K.box(0.16, 0.08, 0.01, 'screen', { x: 0, y: 1.36, z: D / 2 + 0.01 });
  K.box(0.05, 0.012, 0.01, 'sky', { x: 0.02, y: 1.36, z: D / 2 + 0.02, matOpts: { emissive: '#8ec9f0', emissiveIntensity: 1 } });
  K.box(W - 0.06, 0.03, D - 0.04, 'gray', { y: 0.08, z: 0 });
  K.box(0.1, 0.03, 0.14, 'white', { y: 0.06, z: -D / 2 - 0.06 });
}

function tvWall(K, opts) {
  const W = 1.24, H = 0.72;
  K.box(W, H, 0.05, 'charcoal', { y: 0 });
  K.box(W + 0.03, H + 0.03, 0.03, 'black', { z: -0.03 });
  K.plane(W - 0.06, H - 0.06, 'screen', {
    y: 0, z: 0.03, texture: opts && opts.screenTex,
  });
  K.box(0.5, 0.06, 0.08, 'charcoal', { y: -H / 2 - 0.08, z: 0.02 });
  K.sph(0.01, 'mint', { x: W / 2 - 0.05, y: -H / 2 + 0.04, z: 0.03, matOpts: { emissive: '#8ec9ae', emissiveIntensity: 1 } });
}

function tvStand(K, opts) {
  const W = 0.88, H = 0.5;
  K.box(W, H, 0.05, 'charcoal', { y: 0.6 + H / 2 });
  K.plane(W - 0.05, H - 0.05, 'screen', { y: 0.6 + H / 2, z: 0.03, texture: opts && opts.screenTex });
  K.box(W + 0.02, 0.03, 0.04, 'black', { y: 0.6 + H + 0.01, z: 0.01 });
  K.box(0.06, 0.36, 0.05, 'black', { y: 0.42, z: -0.01 });
  K.box(0.5, 0.035, 0.22, 'black', { y: 0.22, z: -0.01 });
}

/* ───────────── 장난감 ───────────── */
function playGym(K) {
  K.box(1.0, 0.04, 0.8, 'soft', { y: 0.02 });
  const arc = (ry) => {
    K.tor(0.4, 0.018, 'wood', { y: 0.02, ry, rx: 0, arc: Math.PI, rz: 0, rotZ: 0 });
  };
  // 두 개의 아치
  [-1, 1].forEach((s) => {
    K.tor(0.36, 0.016, 'mint', { x: s * 0.36, y: 0.02, ry: Math.PI / 2, arc: Math.PI, seg: 14 });
  });
  K.tor(0.36, 0.016, 'pink', { y: 0.02, arc: Math.PI, seg: 14 });
  const toys = [[-0.25, 'butter'], [0, 'pink'], [0.25, 'sky']];
  toys.forEach((t, i) => {
    K.cyl(0.004, 0.004, 0.18, 'grayDeep', { x: t[0], y: 0.66, z: Math.abs(t[0]) * -0.4 });
    K.sph(0.055, t[1], { x: t[0], y: 0.55, z: Math.abs(t[0]) * -0.4 });
    K.tor(0.04, 0.012, 'lav', { x: t[0], y: 0.55, z: Math.abs(t[0]) * -0.4, rx: i * 0.6 });
  });
  K.box(0.3, 0.02, 0.3, 'lav', { x: 0, y: 0.05, z: 0.05 });
}

function jumperoo(K) {
  const R = 0.34;
  K.tor(R, 0.03, 'metal', { y: 0.1, rx: Math.PI / 2, seg: 24 });
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    K.cyl(0.022, 0.022, 0.5, 'white', { x: Math.cos(a) * R, y: 0.3, z: Math.sin(a) * R, rz: Math.cos(a) * 0.05 });
  }
  K.cyl(0.26, 0.24, 0.1, 'accent', { y: 0.56 });
  K.cyl(0.2, 0.2, 0.03, 'soft', { y: 0.52 });
  K.tor(0.26, 0.025, 'pink', { y: 0.62, rx: Math.PI / 2, seg: 24 });
  K.box(0.12, 0.14, 0.06, 'soft', { y: 0.62, z: -0.2 });
  // 머리 위 장난감 아치
  K.tor(0.3, 0.02, 'mint', { y: 0.95, arc: Math.PI, seg: 16 });
  ['butter', 'sky', 'pink'].forEach((c, i) => {
    K.sph(0.045, c, { x: -0.18 + i * 0.18, y: 0.86, z: -0.08 });
    K.cyl(0.004, 0.004, 0.1, 'grayDeep', { x: -0.18 + i * 0.18, y: 0.93, z: -0.08 });
  });
  K.box(0.18, 0.02, 0.1, 'butter', { y: 0.63, z: 0.2 });
}

function bouncer(K) {
  K.cyl(0.02, 0.02, 0.5, 'metal', { x: -0.22, y: 0.26, rz: 0.25 });
  K.cyl(0.02, 0.02, 0.5, 'metal', { x: 0.22, y: 0.26, rz: -0.25 });
  K.box(0.44, 0.04, 0.42, 'woodDark', { y: 0.02 });
  K.box(0.42, 0.05, 0.5, 'soft', { y: 0.38, z: 0.02, rx: -0.28 });
  K.box(0.36, 0.03, 0.4, 'accent', { y: 0.42, z: 0.04, rx: -0.28 });
  K.box(0.34, 0.16, 0.05, 'soft', { y: 0.52, z: -0.18, rx: -0.1 });
  K.tor(0.22, 0.015, 'mint', { y: 0.62, z: -0.1, arc: Math.PI * 0.8, seg: 14 });
  ['butter', 'pink'].forEach((c, i) => K.sph(0.04, c, { x: -0.08 + i * 0.16, y: 0.58, z: 0 }));
}

function walker(K) {
  K.tor(0.26, 0.035, 'accent', { y: 0.24, rx: Math.PI / 2, seg: 24 });
  K.cyl(0.25, 0.23, 0.05, 'soft', { y: 0.3 });
  K.cyl(0.26, 0.26, 0.05, 'pink', { y: 0.36 });
  K.cyl(0.16, 0.16, 0.04, 'white', { y: 0.38 });
  ['mint', 'butter', 'sky', 'pink'].forEach((c, i) => {
    const a = (i / 4) * Math.PI * 2;
    K.cyl(0.03, 0.03, 0.02, c, { x: Math.cos(a) * 0.19, y: 0.4, z: Math.sin(a) * 0.19 });
  });
  ['-1', '1'].forEach((sx) => ['-1', '1'].forEach((sz) => {
    K.cyl(0.045, 0.045, 0.03, 'charcoal', { x: +sx * 0.2, y: 0.045, z: +sz * 0.2, rx: Math.PI / 2 });
  }));
}

function tent(K) {
  K.cyl(0.03, 0.62, 1.12, 'soft', { y: 0.56, seg: 7, matOpts: { transparent: true, opacity: 0.96 } });
  K.cyl(0.6, 0.6, 0.02, 'accent', { y: 0.01 });
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    K.cyl(0.018, 0.018, 1.2, 'woodDark', { x: Math.cos(a) * 0.28, y: 0.58, z: Math.sin(a) * 0.28, rz: Math.cos(a) * 0.24, rx: -Math.sin(a) * 0.24 });
  }
  // 문(열린 천)
  K.box(0.3, 0.7, 0.03, 'accent', { x: -0.14, y: 0.45, z: 0.32, ry: 0.3, rx: 0 });
  K.box(0.3, 0.7, 0.03, 'accent', { x: 0.16, y: 0.45, z: 0.3, ry: -0.25 });
  // 깃발 장식
  for (let i = 0; i < 5; i += 1) {
    K.box(0.02, 0.06, 0.02, ['pink', 'mint', 'butter', 'lav', 'sky'][i], { x: -0.4 + i * 0.2, y: 0.9 - Math.abs(i - 2) * 0.06, z: 0.3 });
  }
  K.sph(0.1, 'white', { x: 0.2, y: 0.22, z: 0.12 });
}

function ballPool(K) {
  const R = 0.44;
  K.cyl(R, R * 0.9, 0.06, 'white', { y: 0.03 });
  K.cyl(R, R, 0.26, 'sky', { y: 0.19, matOpts: { transparent: true, opacity: 0.5, side: THREE.DoubleSide } });
  K.tor(R, 0.035, 'sky', { y: 0.33, rx: Math.PI / 2, seg: 26 });
  const cols = ['pink', 'mint', 'butter', 'lav', 'sky', 'orange'];
  for (let i = 0; i < 26; i += 1) {
    const a = i * 2.39996;
    const r = R * 0.72 * Math.sqrt((i + 0.6) / 26);
    K.sph(0.075, cols[i % cols.length], {
      x: Math.cos(a) * r, y: 0.12 + (i % 3) * 0.055, z: Math.sin(a) * r,
    });
  }
}

function kitchenPlay(K) {
  const W = 0.8, D = 0.4;
  K.box(W, 0.7, D, 'wood', { y: 0.45 });
  K.box(W + 0.04, 0.05, D + 0.04, 'white', { y: 0.83 });
  K.box(W, 0.5, 0.04, 'woodDark', { y: 0.6, z: -D / 2 + 0.02 });
  // 화구
  K.cyl(0.06, 0.06, 0.012, 'charcoal', { x: -0.18, y: 0.86, z: 0.02 });
  K.cyl(0.05, 0.05, 0.012, 'charcoal', { x: 0.1, y: 0.86, z: 0.02 });
  K.cyl(0.035, 0.04, 0.03, 'metal', { x: -0.18, y: 0.88, z: 0.02 });
  // 오븐
  K.box(0.34, 0.22, 0.02, 'screen', { x: -0.16, y: 0.36, z: D / 2 });
  K.box(0.03, 0.03, 0.03, 'metal', { x: -0.16, y: 0.48, z: D / 2 + 0.03 });
  // 손잡이/수납
  K.box(0.3, 0.16, 0.02, 'accent', { x: 0.2, y: 0.4, z: D / 2 });
  ['mint', 'pink', 'butter'].forEach((c, i) => K.sph(0.022, c, { x: 0.12 + i * 0.08, y: 0.62, z: D / 2 }));
  // 냄비/그릇
  K.cyl(0.055, 0.05, 0.07, 'pinkDeep', { x: 0.2, y: 0.89, z: 0.05 });
  K.cyl(0.07, 0.06, 0.03, 'white', { x: 0.02, y: 0.87, z: -0.06 });
  legs(K, W - 0.12, D - 0.12, 0.1, 'woodDark', 0.026);
}

function slide(K) {
  // 계단
  K.box(0.44, 0.06, 0.44, 'wood', { x: -0.42, y: 0.5 });
  for (let i = 0; i < 3; i += 1) {
    K.box(0.4, 0.04, 0.09, 'accent', { x: -0.42, y: 0.16 + i * 0.16, z: 0.2 - i * 0.08 });
  }
  ['-1', '1'].forEach((s) => K.cyl(0.026, 0.026, 0.62, 'wood', { x: -0.42 + s * 0.2, y: 0.35, z: -0.2 }));
  // 플랫폼
  K.box(0.44, 0.05, 0.34, 'mint', { x: -0.18, y: 0.64 });
  ['-1', '1'].forEach((s) => K.cyl(0.026, 0.026, 0.62, 'wood', { x: 0.02, y: 0.35, z: -0.18 + s * 0.16 }));
  K.box(0.44, 0.03, 0.02, 'mint', { x: -0.18, y: 0.84, z: 0.15 });
  // 미끄럼판
  K.box(0.9, 0.05, 0.42, 'butter', { x: 0.42, y: 0.36, z: 0.02, rz: 0.4 });
  ['-1', '1'].forEach((s) => K.box(0.9, 0.1, 0.03, 'pink', { x: 0.42, y: 0.42, z: s * 0.21, rz: 0.4 }));
  K.box(0.08, 0.04, 0.44, 'white', { x: 0.86, y: 0.08, z: 0.02 });
}

function rideOn(K) {
  K.box(0.42, 0.16, 0.34, 'mint', { y: 0.22 });
  K.box(0.3, 0.1, 0.2, 'butter', { y: 0.31, x: -0.02, z: 0 });
  K.box(0.14, 0.1, 0.06, 'pink', { y: 0.33, z: -0.16 });
  K.cyl(0.02, 0.02, 0.3, 'metal', { x: 0.15, y: 0.42, rz: 0.3 });
  K.cyl(0.02, 0.02, 0.22, 'metal', { x: 0.2, y: 0.5, ry: Math.PI / 2, rz: Math.PI / 2 });
  K.sph(0.03, 'pinkDeep', { x: 0.3, y: 0.2, z: 0 });
  ['-1', '1'].forEach((sx) => ['-1', '1'].forEach((sz) => {
    K.cyl(0.07, 0.07, 0.04, 'charcoal', { x: sx * 0.14, y: 0.07, z: sz * 0.18, rx: Math.PI / 2 });
    K.cyl(0.03, 0.03, 0.045, 'white', { x: sx * 0.14, y: 0.07, z: sz * 0.18, rx: Math.PI / 2 });
  }));
  K.sph(0.025, 'butter', { x: 0.21, y: 0.24, z: 0.12 });
}

function tosiliDoll(K) {
  // 세이지 민트 병아리 인형
  K.sph(0.12, 'mint', { y: 0.13, sy: 1.05, sz: 0.95 });
  K.sph(0.09, 'mint', { y: 0.27, z: 0.01 });
  K.sph(0.075, 'cream', { y: 0.12, z: 0.055, sz: 0.55 });
  K.cone(0.028, 0.06, 'butter', { y: 0.26, z: 0.1, rx: Math.PI / 2 });
  K.sph(0.012, 'charcoal', { x: 0.04, y: 0.31, z: 0.075 });
  K.sph(0.012, 'charcoal', { x: -0.04, y: 0.31, z: 0.075 });
  K.sph(0.014, 'pink', { x: 0.07, y: 0.275, z: 0.055 });
  K.sph(0.014, 'pink', { x: -0.07, y: 0.275, z: 0.055 });
  K.cone(0.03, 0.07, 'mintDeep', { y: 0.36, z: -0.01 });
  ['-1', '1'].forEach((s) => {
    K.cyl(0.02, 0.016, 0.04, 'butter', { x: s * 0.05, y: 0.02, z: 0.03 });
    K.sph(0.035, 'mintDeep', { x: s * 0.1, y: 0.13, z: 0, sz: 0.7 });
  });
}

/* ───────────── 소품 ───────────── */
function playMat(K) {
  const W = 1.78, D = 1.34;
  K.box(W, 0.05, D, 'soft', { y: 0.025 });
  const cols = ['mint', 'butter', 'pink', 'sky', 'lav', 'cream'];
  for (let i = 0; i < 4; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      K.box(W / 4 - 0.03, 0.02, D / 3 - 0.03, cols[(i + j * 2) % cols.length], {
        x: -W / 2 + W / 8 + i * (W / 4), y: 0.05, z: -D / 2 + D / 6 + j * (D / 3),
      });
    }
  }
  K.box(0.02, 0.055, D, 'gray', { x: 0, y: 0.03 });
}

function roundRug(K) {
  K.cyl(0.74, 0.74, 0.022, 'cream', { y: 0.011 });
  K.tor(0.74, 0.03, 'accent', { y: 0.012, rx: Math.PI / 2, seg: 40 });
  K.tor(0.52, 0.022, 'pink', { y: 0.025, rx: Math.PI / 2, seg: 40 });
  K.tor(0.3, 0.02, 'mint', { y: 0.028, rx: Math.PI / 2, seg: 32 });
  K.cyl(0.12, 0.12, 0.024, 'butter', { y: 0.026 });
}

function plant(K) {
  K.cyl(0.13, 0.1, 0.22, 'orange', { y: 0.11 });
  K.cyl(0.135, 0.135, 0.03, 'orange', { y: 0.22 });
  K.cyl(0.115, 0.115, 0.02, 'soil', { y: 0.235 });
  K.cyl(0.015, 0.015, 0.24, 'leafDeep', { y: 0.34 });
  const leaves = [[0, 0.5, 0, 0.16], [0.1, 0.44, 0.04, 0.12], [-0.1, 0.46, -0.04, 0.13], [0.05, 0.58, -0.05, 0.1], [-0.06, 0.6, 0.05, 0.09]];
  leaves.forEach((l, i) => {
    K.sph(l[3], 'leaf', { x: l[0], y: l[1], z: l[2], sy: 0.55, ry: i * 1.1 });
  });
  K.sph(0.06, 'leafDeep', { y: 0.62, sy: 0.7 });
}

function wallFrame(K, opts) {
  const W = 0.46, H = 0.38;
  K.box(W, H, 0.035, 'wood', { y: 0 });
  K.box(W - 0.05, H - 0.05, 0.02, 'white', { y: 0, z: 0.012 });
  K.plane(W - 0.09, H - 0.09, 'cream', { y: 0, z: 0.026, texture: opts && opts.frameTex });
}

function mobile(K) {
  K.cyl(0.16, 0.18, 0.03, 'wood', { y: 0.015 });
  K.cyl(0.02, 0.02, 1.5, 'wood', { y: 0.77 });
  K.cyl(0.016, 0.016, 0.44, 'wood', { y: 1.5, x: 0.2, rz: Math.PI / 2 });
  K.tor(0.18, 0.014, 'wood', { y: 1.5, x: 0.42, rz: Math.PI / 2, arc: Math.PI, seg: 12 });
  const items = [
    { x: 0.12, c: 'white', kind: 'cloud' },
    { x: 0.42, c: 'mint', kind: 'tosili' },
    { x: 0.68, c: 'butter', kind: 'star' },
  ];
  items.forEach((it, i) => {
    K.cyl(0.004, 0.004, 0.34, 'grayDeep', { x: it.x, y: 1.33, z: 0 });
    if (it.kind === 'cloud') {
      K.sph(0.07, it.c, { x: it.x, y: 1.12, z: 0 });
      K.sph(0.05, it.c, { x: it.x + 0.06, y: 1.13, z: 0 });
      K.sph(0.045, it.c, { x: it.x - 0.06, y: 1.13, z: 0 });
    } else if (it.kind === 'tosili') {
      K.sph(0.075, 'mint', { x: it.x, y: 1.1, z: 0 });
      K.cone(0.022, 0.05, 'butter', { x: it.x, y: 1.09, z: 0.07, rx: Math.PI / 2 });
      K.sph(0.025, 'cream', { x: it.x, y: 1.07, z: 0.04, sz: 0.5 });
    } else {
      K.cone(0.075, 0.13, it.c, { x: it.x, y: 1.1, z: 0, seg: 5 });
    }
  });
}

/* ───────────── 일반 가구(실규격 파라메트릭) ───────────── */
function adultBed(K, o) {
  const W = o.w || 1.5, D = o.d || 2.0;
  legs(K, W - 0.14, D - 0.14, 0.12, 'woodDark', 0.03);
  K.box(W, 0.26, D, 'wood', { y: 0.2 });
  K.box(W - 0.06, 0.05, D - 0.06, 'woodDark', { y: 0.34 });
  // 헤드보드
  K.box(W, 0.66, 0.09, 'wood', { y: 0.52, z: -D / 2 + 0.045 });
  K.box(W - 0.14, 0.42, 0.02, 'accent', { y: 0.56, z: -D / 2 + 0.095 });
  // 매트리스·이불·베개
  K.box(W - 0.1, 0.24, D - 0.12, 'cream', { y: 0.47 });
  K.box(W - 0.06, 0.08, D * 0.6, 'accent', { y: 0.62, z: D * 0.13 });
  K.box(W * 0.3, 0.13, 0.4, 'white', { x: -W * 0.22, y: 0.65, z: -D / 2 + 0.34, ry: 0.04 });
  K.box(W * 0.3, 0.13, 0.4, 'white', { x: W * 0.22, y: 0.65, z: -D / 2 + 0.34, ry: -0.04 });
  K.box(W - 0.1, 0.05, 0.42, 'soft', { y: 0.67, z: D / 2 - 0.36 });
}

function wardrobeM(K, o) {
  const W = o.w || 1.8, D = o.d || 0.6, H = o.h || 2.35;
  K.box(W, H, D, 'wood', { y: H / 2 });
  K.box(W + 0.04, 0.06, D + 0.02, 'woodDark', { y: H + 0.01 });
  const n = Math.max(2, Math.round(W / 0.6));
  const pw = W / n;
  for (let i = 0; i < n; i += 1) {
    K.box(pw - 0.02, H - 0.16, 0.02, 'accent', { x: -W / 2 + pw / 2 + i * pw, y: H / 2, z: D / 2 + 0.005 });
    K.cyl(0.01, 0.01, 0.16, 'woodDark', {
      x: -W / 2 + pw / 2 + i * pw + (i % 2 ? -0.04 : 0.04), y: H * 0.55, z: D / 2 + 0.03,
    });
  }
  K.box(W - 0.06, 0.06, 0.02, 'woodDark', { y: 0.06, z: D / 2 + 0.01 });
}

function builtinCloset(K, o) {
  const W = o.w || 1.8, D = o.d || 0.6, H = o.h || 2.3;
  K.box(W, H, D, 'white', { y: H / 2 });
  const n = Math.max(2, Math.round(W / 0.7));
  const pw = W / n;
  for (let i = 0; i < n; i += 1) {
    K.box(pw - 0.02, H - 0.1, 0.025, 'soft', {
      x: -W / 2 + pw / 2 + i * pw, y: H / 2 + 0.02, z: D / 2 + 0.008,
    });
    K.box(0.02, 0.26, 0.03, 'metal', {
      x: -W / 2 + pw / 2 + i * pw + (i % 2 ? -0.05 : 0.05), y: H * 0.52, z: D / 2 + 0.03,
    });
  }
  K.box(W, 0.08, D + 0.02, 'white', { y: H - 0.02 });
}

function deskM(K, o) {
  const W = o.w || 1.2, D = o.d || 0.6, H = o.h || 0.75;
  K.box(W, 0.05, D, 'wood', { y: H });
  [-1, 1].forEach((s) => K.box(0.05, H - 0.05, D - 0.04, 'woodDark', { x: s * (W / 2 - 0.04), y: (H - 0.05) / 2, z: 0 }));
  K.box(W - 0.14, 0.03, D - 0.1, 'woodDark', { y: H * 0.42, z: 0 });
  // 서랍장
  K.box(0.4, 0.46, D - 0.08, 'accent', { x: W / 2 - 0.24, y: H - 0.28, z: 0 });
  [0, 1].forEach((i) => K.cyl(0.018, 0.018, 0.12, 'woodDark', { x: W / 2 - 0.24, y: H - 0.16 - i * 0.2, z: D / 2 - 0.02, rz: Math.PI / 2 }));
  // 노트북·스탠드
  K.box(0.32, 0.02, 0.24, 'metal', { x: -W * 0.16, y: H + 0.02, z: 0.02 });
  K.box(0.32, 0.22, 0.02, 'metal', { x: -W * 0.16, y: H + 0.12, z: -0.11, rx: -0.18 });
  K.cyl(0.08, 0.09, 0.02, 'white', { x: W * 0.34, y: H + 0.02, z: -0.14 });
  K.cyl(0.012, 0.012, 0.3, 'metal', { x: W * 0.34, y: H + 0.17, z: -0.14 });
  K.cone(0.09, 0.12, 'butter', { x: W * 0.34, y: H + 0.36, z: -0.14 });
  // 의자
  K.box(0.42, 0.05, 0.42, 'soft', { x: 0, y: 0.45, z: D / 2 + 0.3 });
  K.box(0.42, 0.4, 0.05, 'soft', { x: 0, y: 0.66, z: D / 2 + 0.52 });
  ['-1', '1'].forEach((sx) => ['-1', '1'].forEach((sz) => K.cyl(0.016, 0.016, 0.45, 'woodDark', {
    x: +sx * 0.17, y: 0.22, z: D / 2 + 0.3 + (+sz * 0.17),
  })));
}

function sofaM(K, o) {
  const W = o.w || 2.1, D = o.d || 0.9;
  const seats = Math.max(2, Math.round(W / 0.72));
  const H = 0.82;
  K.box(W, 0.3, D, 'soft', { y: 0.3 });
  K.box(W, 0.34, 0.16, 'soft', { y: 0.62, z: -D / 2 + 0.08 });
  [-1, 1].forEach((s) => K.box(0.16, 0.44, D, 'soft', { x: s * (W / 2 - 0.08), y: 0.42, z: 0 }));
  for (let i = 0; i < seats; i += 1) {
    const x = -W / 2 + W / seats / 2 + i * (W / seats);
    K.box(W / seats - 0.06, 0.14, D - 0.2, 'accent', { x, y: 0.5, z: 0.04 });
    K.box(W / seats - 0.1, 0.3, 0.13, 'soft', { x, y: 0.68, z: -D / 2 + 0.2 });
  }
  K.box(0.26, 0.22, 0.08, 'mint', { x: -W / 2 + 0.35, y: 0.6, z: -D / 2 + 0.32, ry: 0.2 });
  K.box(0.26, 0.22, 0.08, 'butter', { x: W / 2 - 0.35, y: 0.6, z: -D / 2 + 0.32, ry: -0.2 });
  legs(K, W - 0.2, D - 0.16, 0.14, 'woodDark', isFinite(0) ? 0.025 : 0.025);
}

function sofaCouch(K, o) {
  const W = o.w || 2.9, D = 1.6;
  sofaM(K, { w: W, d: 0.92 });
  // 카우치 확장
  const cw = W * 0.34;
  K.box(cw, 0.34, D - 0.9, 'soft', { x: W / 2 - cw / 2, y: 0.28, z: D / 2 - (D - 0.9) / 2 });
  K.box(cw - 0.05, 0.14, D - 0.98, 'accent', { x: W / 2 - cw / 2, y: 0.47, z: D / 2 - (D - 0.9) / 2 });
}

function diningTable(K, o) {
  const W = o.w || 1.4, D = o.d || 0.8, H = o.h || 0.75;
  K.box(W, 0.05, D, 'wood', { y: H });
  legs(K, W - 0.16, D - 0.16, H - 0.05, 'woodDark', 0.03);
  K.box(W - 0.2, 0.03, D - 0.2, 'woodDark', { y: H * 0.55 });
  // 상차림
  K.cyl(0.12, 0.12, 0.02, 'white', { y: H + 0.02 });
  K.cyl(0.05, 0.05, 0.12, 'mint', { x: W * 0.22, y: H + 0.07 });
  // 의자
  const chairs = W > 1.6 ? 6 : 4;
  const chair = (x, z, ry) => {
    K.box(0.38, 0.04, 0.38, 'soft', { x, y: 0.44, z, ry });
    K.box(0.38, 0.36, 0.04, 'accent', { x, y: 0.62, z: z + (z > 0 ? 0.17 : -0.17), ry });
    ['-1', '1'].forEach((sx) => ['-1', '1'].forEach((sz) => K.cyl(0.014, 0.014, 0.44, 'woodDark', {
      x: x + (+sx * 0.15), y: 0.22, z: z + (+sz * 0.15),
    })));
  };
  if (chairs === 4) {
    chair(-W / 4, D / 2 + 0.28, 0);
    chair(W / 4, D / 2 + 0.28, 0);
    chair(-W / 4, -D / 2 - 0.28, 0);
    chair(W / 4, -D / 2 - 0.28, 0);
  } else {
    [-W / 3, 0, W / 3].forEach((x) => { chair(x, D / 2 + 0.28, 0); chair(x, -D / 2 - 0.28, 0); });
  }
}

function vanity(K, o) {
  const W = o.w || 1.0, D = o.d || 0.45, H = 0.78;
  K.box(W, 0.5, D, 'wood', { y: H - 0.25 });
  K.box(W + 0.03, 0.04, D + 0.03, 'white', { y: H + 0.02 });
  [-1, 1].forEach((s) => K.box(W / 2 - 0.06, 0.16, 0.02, 'accent', { x: s * W / 4, y: H - 0.2, z: D / 2 }));
  [-1, 1].forEach((s) => K.cyl(0.012, 0.012, 0.08, 'woodDark', { x: s * W / 4, y: H - 0.2, z: D / 2 + 0.02, rz: Math.PI / 2 }));
  legs(K, W - 0.1, D - 0.08, H - 0.5, 'woodDark', 0.022);
  // 거울
  K.box(W * 0.7, 0.7, 0.03, 'wood', { y: H + 0.5, z: -D / 2 + 0.04 });
  K.box(W * 0.62, 0.62, 0.01, 'glass', { y: H + 0.5, z: -D / 2 + 0.06, matOpts: { roughness: 0.1, metalness: 0.2 } });
  // 화장품
  K.cyl(0.035, 0.03, 0.12, 'pink', { x: -W * 0.25, y: H + 0.09, z: 0.04 });
  K.cyl(0.03, 0.03, 0.08, 'butter', { x: -W * 0.12, y: H + 0.07, z: 0.02 });
  // 스툴
  K.cyl(0.16, 0.17, 0.1, 'soft', { y: 0.42, z: D / 2 + 0.35 });
  K.cyl(0.06, 0.09, 0.36, 'woodDark', { y: 0.2, z: D / 2 + 0.35 });
}

function fridgeM(K, o) {
  const W = o.w || 0.91, D = o.d || 0.68, H = o.h || 1.82;
  /* 본촐·도어를 톤(door/accent)으로 — 14색 테마를 고르면 냉장고 색이 실제로 바뀢다 */
  K.box(W, H, D, 'accent', { y: H / 2 });
  K.box(W - 0.04, H - 0.1, 0.02, 'wood', { y: H / 2 + 0.02, z: D / 2 + 0.005 });
  K.box(0.02, H - 0.14, 0.03, 'woodDark', { y: H / 2, z: D / 2 + 0.02 });
  [-1, 1].forEach((s) => K.cyl(0.014, 0.014, 0.6, 'metal', { x: s * 0.05, y: H * 0.55, z: D / 2 + 0.035 }));
  K.box(W - 0.1, 0.28, 0.01, 'screen', { x: 0, y: 1.42, z: D / 2 + 0.02 });
  K.box(0.05, 0.01, 0.01, 'sky', { x: 0.1, y: 1.42, z: D / 2 + 0.03, matOpts: { emissive: '#8ec9f0', emissiveIntensity: 1 } });
  K.box(W + 0.02, 0.04, D + 0.02, 'woodDark', { y: 0.02 });
}

function laundry(K, o) {
  const W = o.w || 0.69, D = o.d || 0.77, H = o.h || 1.9;
  if (W > 1.05) {
    // 병렬형
    const each = W / 2 - 0.02;
    [-1, 1].forEach((s) => {
      K.box(each, 0.85, D, 'white', { x: s * (W / 4), y: 0.45 });
      K.cyl(each * 0.32, each * 0.32, 0.03, 'screen', { x: s * (W / 4), y: 0.48, z: D / 2 + 0.01, rx: Math.PI / 2 });
      K.cyl(each * 0.26, each * 0.26, 0.02, 'glass', { x: s * (W / 4), y: 0.48, z: D / 2 + 0.03, rx: Math.PI / 2 });
    });
    K.box(W, 0.05, D, 'stone', { y: 0.9 });
    return;
  }
  const unit = H / 2 - 0.03;
  [0, 1].forEach((i) => {
    const y = 0.05 + unit / 2 + i * (unit + 0.03);
    K.box(W, unit, D, 'white', { y });
    K.cyl(W * 0.3, W * 0.3, 0.03, 'screen', { y: y + 0.04, z: D / 2 + 0.012, rx: Math.PI / 2 });
    K.cyl(W * 0.24, W * 0.24, 0.02, 'glass', { y: y + 0.04, z: D / 2 + 0.03, rx: Math.PI / 2 });
    K.box(W - 0.08, 0.06, 0.02, 'gray', { y: y + unit / 2 - 0.07, z: D / 2 + 0.012 });
  });
  K.box(W + 0.02, 0.04, D + 0.02, 'grayDeep', { y: 0.02 });
}

function shelves(K, o) {
  const W = o.w || 0.8, D = o.d || 0.3, H = o.h || 1.8;
  [-1, 1].forEach((s) => K.box(0.04, H, D, 'wood', { x: s * (W / 2 - 0.02), y: H / 2 }));
  K.box(W, H, 0.02, 'woodDark', { y: H / 2, z: -D / 2 + 0.01 });
  const tiers = Math.max(3, Math.round(H / 0.38));
  const colors = ['pink', 'mint', 'butter', 'lav', 'sky', 'orange'];
  for (let i = 0; i < tiers; i += 1) {
    const y = 0.06 + i * ((H - 0.12) / (tiers - 1));
    K.box(W - 0.06, 0.03, D - 0.02, 'wood', { y });
    if (i < tiers - 1) {
      let cx = -W / 2 + 0.1;
      for (let b = 0; b < 3; b += 1) {
        const bw = 0.08 + ((i + b) % 3) * 0.02;
        K.box(bw, 0.2, D - 0.1, colors[(i * 3 + b) % colors.length], { x: cx + bw / 2, y: y + 0.12, z: 0 });
        cx += bw + 0.02;
      }
    }
  }
}

/* ───────────── 추가 아이템 (2026-12-03) ───────────── */

/* 모듈형 정사각 소파 95×95×72 */
function sofaSquare(K, o) {
  const W = o.w || 0.95, D = o.d || 0.95, H = o.h || 0.72;
  legs(K, W - 0.14, D - 0.14, 0.12, 'woodDark', 0.024);
  K.box(W, 0.24, D, 'soft', { y: 0.24 });
  K.box(W - 0.04, 0.1, D - 0.14, 'accent', { y: 0.4, z: 0.05 });
  K.box(W - 0.02, 0.32, 0.16, 'soft', { y: 0.56, z: -D / 2 + 0.08 });
  K.box(W - 0.14, 0.24, 0.12, 'accent', { y: 0.54, z: -D / 2 + 0.17 });
  [-1, 1].forEach((s) => {
    K.box(0.14, 0.34, D, 'soft', { x: s * (W / 2 - 0.07), y: 0.42 });
    K.box(0.14, 0.06, D, 'accent', { x: s * (W / 2 - 0.07), y: 0.59 });
  });
  K.box(0.26, 0.2, 0.08, 'butter', { x: -W / 2 + 0.26, y: 0.5, z: -D / 2 + 0.28, ry: 0.2 });
  K.box(0.2, 0.16, 0.07, 'mint', { x: W / 2 - 0.24, y: 0.48, z: -D / 2 + 0.28, ry: -0.2 });
  if (H > 0.8) K.box(W - 0.2, 0.06, D - 0.3, 'soft', { y: H - 0.09, z: 0.02 });
}

/* 모듈 소파 (팔걸이 없음) 95×95×72 — 좌방석 + 등받이만. 좌우 팔걸이가 없어
   정사각형 소파 옆에 나란히 붙여 긴 소파처럼 이어 쓸 수 있다 */
function sofaArmless(K, o) {
  const W = o.w || 0.95, D = o.d || 0.95;
  legs(K, W - 0.14, D - 0.14, 0.12, 'woodDark', 0.024);
  K.box(W, 0.22, D, 'soft', { y: 0.24 });                            // 하부 베이스
  K.box(W - 0.03, 0.1, D - 0.14, 'accent', { y: 0.4, z: 0.05 });     // 좌방석
  K.box(W - 0.02, 0.02, D - 0.34, 'accent', { y: 0.458, z: 0.06 });  // 방석 이음선
  K.box(W, 0.34, 0.16, 'soft', { y: 0.56, z: -D / 2 + 0.08 });       // 등받이
  K.box(W - 0.12, 0.26, 0.12, 'accent', { y: 0.55, z: -D / 2 + 0.17 }); // 등쿠션
  K.box(0.26, 0.2, 0.08, 'butter', { x: -W / 2 + 0.24, y: 0.5, z: -D / 2 + 0.3, ry: 0.2 });
  K.box(0.2, 0.16, 0.07, 'mint', { x: W / 2 - 0.22, y: 0.48, z: -D / 2 + 0.3, ry: -0.2 });
}

/* 1도어 키친핏 냉장고·변온고 60×68×185 */
function fridge1(K, o) {
  const W = o.w || 0.6, D = o.d || 0.68, H = o.h || 1.85;
  K.box(W, H, D, 'accent', { y: H / 2 });
  K.box(W - 0.03, H - 0.06, 0.015, 'wood', { y: H / 2, z: D / 2 + 0.005 });
  K.box(W - 0.03, 0.012, 0.018, 'woodDark', { y: H * 0.64, z: D / 2 + 0.008 });
  K.cyl(0.015, 0.015, H * 0.34, 'metal', { x: W / 2 - 0.07, y: H * 0.63, z: D / 2 + 0.05 });
  K.box(0.2, 0.045, 0.008, 'screen', { y: H - 0.14, z: D / 2 + 0.014 });
  K.box(0.05, 0.008, 0.006, 'sky', { x: 0.05, y: H - 0.14, z: D / 2 + 0.018, matOpts: { emissive: '#8ec9f0', emissiveIntensity: 1 } });
  K.box(W + 0.01, 0.05, D + 0.01, 'woodDark', { y: 0.025 });
  ['-1', '1'].forEach((sx) => ['-1', '1'].forEach((sz) => K.box(0.04, 0.02, 0.04, 'charcoal', {
    x: sx * (W / 2 - 0.06), y: 0.01, z: sz * (D / 2 - 0.07),
  })));
}

/* 의자 없는 식탁 */
function diningTableOnly(K, o) {
  const W = o.w || 1.4, D = o.d || 0.8, H = o.h || 0.75;
  K.box(W, 0.06, D, 'wood', { y: H });
  K.box(W - 0.02, 0.02, D - 0.02, 'woodDark', { y: H - 0.045 });
  legs(K, W - 0.16, D - 0.16, H - 0.05, 'woodDark', 0.03);
  if (W > 1.2) K.box(W - 0.26, 0.04, 0.06, 'woodDark', { y: H * 0.62, z: D / 2 - 0.1 });
  K.cyl(0.055, 0.045, 0.14, 'white', { x: W * 0.26, y: H + 0.1 });
  K.sph(0.06, 'leaf', { x: W * 0.26, y: H + 0.22, sy: 0.8 });
  K.box(W * 0.24, 0.02, D * 0.3, 'mint', { x: -W * 0.18, y: H + 0.04, z: 0.04 });
}

/* 의자 없는 책상 */
function deskOnly(K, o) {
  const W = o.w || 1.2, D = o.d || 0.6, H = o.h || 0.75;
  K.box(W, 0.05, D, 'wood', { y: H });
  [-1, 1].forEach((s) => K.box(0.05, H - 0.05, D - 0.04, 'woodDark', { x: s * (W / 2 - 0.04), y: (H - 0.05) / 2 }));
  K.box(W - 0.16, 0.03, 0.05, 'woodDark', { y: H * 0.42, z: -D / 2 + 0.06 });
  const dw = Math.min(0.38, W * 0.34);
  K.box(dw, 0.42, D - 0.1, 'accent', { x: W / 2 - dw / 2 - 0.04, y: H - 0.23 });
  [0, 1].forEach((i) => K.cyl(0.014, 0.014, Math.min(0.14, dw * 0.4), 'woodDark', {
    x: W / 2 - dw / 2 - 0.04, y: H - 0.14 - i * 0.19, z: D / 2 - 0.04, rz: Math.PI / 2,
  }));
  K.box(Math.min(0.3, W * 0.3), 0.02, 0.22, 'metal', { x: -W * 0.16, y: H + 0.02, z: 0.04 });
}

/* 단독 의자 */
function chairOnly(K, o) {
  const W = o.w || 0.46, D = o.d || 0.52, H = o.h || 0.82;
  K.box(W, 0.05, D, 'soft', { y: H - 0.37 });
  K.box(W - 0.02, 0.04, D - 0.06, 'accent', { y: H - 0.33 });
  K.box(W, 0.36, 0.05, 'accent', { y: H - 0.16, z: -D / 2 + 0.04, rx: -0.06 });
  legs(K, W - 0.08, D - 0.08, H - 0.38, 'woodDark', 0.018);
}

/* 기본 네모 칸 — 카탈로그에 없는 가구·수납장을 대신하는 자유 블록 */
function basicBlock(K, o) {
  const W = o.w || 1.0, D = o.d || 1.0, H = o.h || 0.5;
  /* 본치·테두리·상단 바가 같은 높이에서 겹치면 Z-fighting으로 깜번이므로
     높이를 0.5mm 단위로 분리해 어떤 각도에서도 겹치지 않게 한다 */
  const base = 0.024, cap = 0.02;
  const bodyH = Math.max(0.02, H - base - cap);
  K.box(W, bodyH, D, 'wood', { y: base + bodyH / 2 });
  K.box(W + 0.006, base, D + 0.006, 'woodDark', { y: base / 2 });
  K.box(W + 0.004, cap, D + 0.004, 'woodDark', { y: H - cap / 2 });
  K.box(W - 0.06, 0.004, 0.02, 'accent', { y: H + 0.0025, z: -D / 2 + 0.05 });
  K.box(0.02, 0.004, D - 0.06, 'accent', { y: H + 0.0075, x: W / 2 - 0.05 });
}

/* ───────────── 생활 가구·가전·소품 (2026-12-03 추가) ───────────── */

/* 시스템 행거 — 옷걸이 봉 + 상단 선반 */
function systemHanger(K, o) {
  const W = o.w || 1.6, D = o.d || 0.5, H = o.h || 1.9;
  [-1, 1].forEach((s) => {
    K.box(0.05, H, 0.05, 'metal', { x: s * (W / 2 - 0.025), y: H / 2 });
    K.box(0.05, 0.05, D, 'metal', { x: s * (W / 2 - 0.025), y: 0.03 });
  });
  K.box(W - 0.04, 0.03, 0.06, 'metal', { y: H - 0.03, z: -D / 2 + 0.04 });
  K.box(W - 0.04, 0.035, D - 0.06, 'wood', { y: H - 0.06 });
  K.cyl(0.014, 0.014, W - 0.14, 'metal', { y: H - 0.22, rz: Math.PI / 2 });
  const cols = ['pink', 'sky', 'butter', 'mint', 'lav'];
  for (let i = 0; i < 5; i += 1) {
    const x = -W / 2 + 0.26 + i * ((W - 0.5) / 4);
    K.box(0.05, 0.02, 0.03, 'metal', { x, y: H - 0.22, z: 0 });
    K.box(0.24, 0.6 + (i % 3) * 0.06, 0.03, cols[i % 5], { x, y: H - 0.55, z: 0.02 });
  }
  K.box(W - 0.1, 0.03, D - 0.12, 'wood', { y: 0.26 });
  K.box(0.26, 0.13, 0.24, 'gray', { x: -W / 2 + 0.24, y: 0.34, z: 0 });
  K.box(0.26, 0.13, 0.24, 'grayDeep', { x: -W / 2 + 0.54, y: 0.34, z: 0 });
}

/* 빨래 건조대 — A자 스탠드형 날개 건조대 */
function dryingRack(K, o) {
  const W = o.w || 1.4, D = o.d || 0.62, H = o.h || 1.25;
  [-1, 1].forEach((s) => {
    K.cyl(0.018, 0.018, H * 0.98, 'metal', { x: s * (W / 2 - 0.03), y: H * 0.47, z: -D / 2 + 0.07, rx: 0.2 });
    K.cyl(0.018, 0.018, H * 0.98, 'metal', { x: s * (W / 2 - 0.03), y: H * 0.47, z: D / 2 - 0.07, rx: -0.2 });
  });
  for (let i = 0; i < 3; i += 1) {
    const y = 0.4 + i * 0.22;
    K.box(W, 0.022, 0.03, 'metal', { y, z: -D / 2 + 0.12 });
    K.box(W, 0.022, 0.03, 'metal', { y, z: D / 2 - 0.12 });
    for (let b = 0; b < 7; b += 1) {
      const x = -W / 2 + 0.1 + b * ((W - 0.2) / 6);
      K.box(0.014, 0.012, D - 0.3, 'metal', { x, y: y + 0.014 });
    }
  }
  K.box(0.3, 0.26, 0.02, 'sky', { x: -W / 2 + 0.34, y: 0.74, z: -D / 2 + 0.13 });
  K.box(0.24, 0.3, 0.02, 'pink', { x: W / 2 - 0.36, y: 0.76, z: -D / 2 + 0.13 });
  K.box(0.2, 0.2, 0.02, 'butter', { x: 0.02, y: 0.94, z: D / 2 - 0.13 });
}

/* 의류관리기(스타일러) — 슬림 세로형 미러 도어 */
function styler(K, o) {
  const W = o.w || 0.6, D = o.d || 0.66, H = o.h || 1.85;
  K.box(W, H, D, 'metal', { y: H / 2 });
  K.box(W - 0.05, H - 0.26, 0.02, 'glass', { y: H / 2 + 0.05, z: D / 2 + 0.006, matOpts: { roughness: 0.08, metalness: 0.45 } });
  K.box(W - 0.02, 0.07, D - 0.02, 'charcoal', { y: H - 0.035 });
  K.box(0.15, 0.04, 0.006, 'screen', { x: -W / 2 + 0.16, y: H - 0.2, z: D / 2 + 0.02 });
  K.cyl(0.012, 0.012, H * 0.42, 'charcoal', { x: W / 2 - 0.05, y: H * 0.5, z: D / 2 + 0.05 });
  K.box(W + 0.01, 0.05, D + 0.01, 'charcoal', { y: 0.025 });
}

/* 팬트리·철제 수납 선반 (다단 오픈) */
function pantryShelf(K, o) {
  const W = o.w || 0.9, D = o.d || 0.45, H = o.h || 1.8;
  [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach((p) => {
    K.cyl(0.015, 0.015, H, 'metal', { x: p[0] * (W / 2 - 0.02), y: H / 2, z: p[1] * (D / 2 - 0.02) });
  });
  const tiers = 5;
  const cols = ['butter', 'mint', 'pink', 'sky'];
  for (let i = 0; i < tiers; i += 1) {
    const y = 0.12 + i * ((H - 0.24) / (tiers - 1));
    K.box(W - 0.02, 0.02, D - 0.02, 'white', { y });
    if (i < tiers - 1) {
      K.box(0.2, 0.17, 0.2, cols[i % 4], { x: -W / 2 + 0.2, y: y + 0.095 });
      K.box(0.16, 0.21, 0.16, cols[(i + 1) % 4], { x: 0.02, y: y + 0.12 });
      K.box(0.14, 0.13, 0.14, cols[(i + 2) % 4], { x: W / 2 - 0.16, y: y + 0.075 });
    }
  }
}

/* 전신거울 — 스탠드형 */
function fullMirror(K, o) {
  const W = o.w || 0.55, D = o.d || 0.4, H = o.h || 1.65;
  K.box(W + 0.06, H, 0.045, 'wood', { y: H / 2, z: -0.03, rx: -0.05 });
  K.box(W - 0.04, H - 0.1, 0.02, 'glass', { y: H / 2, z: 0.0, rx: -0.05, matOpts: { roughness: 0.06, metalness: 0.45 } });
  K.box(0.18, 0.04, D - 0.06, 'wood', { y: 0.02, z: 0.04 });
  [-1, 1].forEach((s) => K.cyl(0.016, 0.016, H * 0.55, 'wood', { x: s * (W / 2 - 0.02), y: H * 0.27, z: D / 2 - 0.08, rx: 0.18 }));
}

/* 안마의자 — 리클라이닝 */
function massageChair(K, o) {
  const W = o.w || 0.78, D = o.d || 1.15;
  K.box(W, 0.32, D * 0.66, 'soft', { y: 0.34, z: D * 0.07 });
  K.box(W * 0.88, 0.13, D * 0.56, 'accent', { y: 0.5, z: D * 0.1 });
  K.box(W, 0.95, 0.24, 'soft', { y: 0.74, z: -D / 2 + 0.16, rx: -0.13 });
  K.box(W * 0.78, 0.66, 0.13, 'accent', { y: 0.74, z: -D / 2 + 0.29, rx: -0.13 });
  [-1, 1].forEach((s) => {
    K.box(0.14, 0.28, 0.52, 'soft', { x: s * (W / 2 - 0.07), y: 0.54, z: D * 0.02 });
    K.cyl(0.03, 0.03, 0.06, 'charcoal', { x: s * (W / 2 - 0.1), y: 0.05, z: -D * 0.2, rz: Math.PI / 2 });
    K.cyl(0.03, 0.03, 0.06, 'charcoal', { x: s * (W / 2 - 0.1), y: 0.05, z: D * 0.28, rz: Math.PI / 2 });
  });
  K.box(0.34, 0.16, 0.4, 'soft', { y: 0.28, z: D / 2 - 0.1 });
  K.box(0.16, 0.05, 0.1, 'charcoal', { x: W / 2 - 0.16, y: 0.6, z: D * 0.12 });
  K.box(0.04, 0.03, 0.02, 'screen', { x: W / 2 - 0.16, y: 0.63, z: D * 0.12, rx: 0.3 });
}

/* 스탠드 조명 (장스탠드) */
function floorLamp(K, o) {
  const H = o.h || 1.65;
  K.cyl(0.17, 0.19, 0.03, 'charcoal', { y: 0.015 });
  K.cyl(0.018, 0.018, H - 0.32, 'metal', { y: (H - 0.32) / 2 + 0.03 });
  K.cyl(0.16, 0.12, 0.3, 'butter', { y: H - 0.16, matOpts: { emissive: '#ffe6bd', emissiveIntensity: 0.45 } });
  K.sph(0.055, 'warm', { y: H - 0.3, matOpts: { emissive: '#ffd9a0', emissiveIntensity: 1.2 } });
}

/* 거실 폴더매트 — 넓은 바닥 매트 (최대 400cm) */
function foldingMat(K, o) {
  const W = o.w || 2.0, D = o.d || 1.4;
  const H = Math.max(0.02, Math.min(0.09, o.h || 0.04));
  const n = 4, seg = D / n;
  for (let i = 0; i < n; i += 1) {
    K.box(W - 0.02, H, seg - 0.012, i % 2 ? 'accent' : 'soft', { y: H / 2, z: -D / 2 + seg / 2 + i * seg });
    if (i > 0) K.box(W - 0.04, 0.004, 0.012, 'grayDeep', { y: H + 0.0015, z: -D / 2 + i * seg });
  }
}

/* 주솔 수납장·홈바 트롤리 */
function kitchenCart(K, o) {
  const W = o.w || 0.8, D = o.d || 0.45, H = o.h || 0.85;
  K.box(W, 0.05, D, 'wood', { y: H });
  K.box(W - 0.04, H - 0.32, D - 0.04, 'white', { y: (H - 0.32) / 2 + 0.14 });
  K.box(W - 0.08, 0.2, D - 0.05, 'accent', { y: H - 0.18, z: 0.006 });
  K.cyl(0.012, 0.012, 0.13, 'metal', { y: H - 0.18, z: D / 2 - 0.015, rz: Math.PI / 2 });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((p) => {
    K.cyl(0.03, 0.03, 0.028, 'charcoal', { x: p[0] * (W / 2 - 0.07), y: 0.05, z: p[1] * (D / 2 - 0.07), rz: Math.PI / 2 });
  });
  K.cyl(0.035, 0.035, 0.24, 'mint', { x: -W / 2 + 0.18, y: H + 0.14 });
  K.cyl(0.03, 0.03, 0.2, 'sky', { x: -W / 2 + 0.28, y: H + 0.12 });
  K.box(0.2, 0.16, 0.14, 'butter', { x: W / 2 - 0.2, y: H + 0.1 });
}

/* 분리수거함 — 3칸 */
function recycleBin(K, o) {
  const W = o.w || 0.75, D = o.d || 0.4, H = o.h || 0.85;
  const cols = ['sky', 'butter', 'mint'];
  const cw = W / 3;
  K.box(W, 0.03, D, 'gray', { y: 0.015 });
  for (let i = 0; i < 3; i += 1) {
    const x = -W / 2 + cw / 2 + i * cw;
    K.box(cw - 0.018, H - 0.08, D - 0.02, 'white', { x, y: (H - 0.08) / 2 + 0.03 });
    K.box(cw - 0.07, 0.035, D + 0.006, cols[i], { x, y: H - 0.05 });
    K.box(cw - 0.06, 0.018, 0.02, 'charcoal', { x, y: H - 0.015, z: D / 2 + 0.004 });
    K.box(cw - 0.1, 0.06, 0.004, 'grayDeep', { x, y: H * 0.55, z: D / 2 - 0.008 });
  }
}

/* ───────────── 실생활 가구·가전 2차 (2026-12-03) ───────────── */

/* 컴퓨터용 바퀴 의자 — 5발 바퀴 + 가스 기둥 + 메시 등받이 + 팔걸이 */
function officeChair(K, o) {
  const W = o.w || 0.66, D = o.d || 0.66, H = o.h || 1.15;
  const seatY = H * 0.44;
  const R = Math.min(W, D) / 2 - 0.05;
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    K.box(0.055, 0.03, R, 'charcoal', { x: Math.cos(a) * (R / 2), y: 0.055, z: Math.sin(a) * (R / 2), ry: Math.PI / 2 - a });
    K.sph(0.032, 'black', { x: Math.cos(a) * R, y: 0.033, z: Math.sin(a) * R, seg: 10 });
  }
  K.cyl(0.048, 0.058, 0.05, 'charcoal', { y: 0.085 });
  const liftY = Math.max(0.12, seatY - 0.2);
  K.cyl(0.03, 0.03, liftY, 'metal', { y: 0.1 + liftY / 2 });
  // 좌판
  K.box(W * 0.66, 0.07, D * 0.64, 'accent', { y: seatY });
  K.box(W * 0.6, 0.035, D * 0.58, 'soft', { y: seatY + 0.05 });
  // 등받이 + 메시 안감
  const backH = (H - seatY) * 0.58;
  const backY = seatY + 0.08 + backH / 2;
  K.box(W * 0.6, backH, 0.055, 'accent', { y: backY, z: -D * 0.29, rx: -0.09 });
  K.box(W * 0.48, backH * 0.72, 0.02, 'charcoal', { y: backY, z: -D * 0.29 + 0.036, rx: -0.09, matOpts: { transparent: true, opacity: 0.42 } });
  // 팔걸이
  [-1, 1].forEach((s) => {
    K.box(0.045, 0.04, 0.05, 'charcoal', { x: s * W * 0.3, y: seatY + 0.04, z: -0.01 });
    K.box(0.042, 0.17, 0.042, 'charcoal', { x: s * W * 0.3, y: seatY + 0.13, z: -0.03 });
    K.box(0.06, 0.042, 0.24, 'charcoal', { x: s * W * 0.3, y: seatY + 0.22, z: -D * 0.05 });
  });
  // 머리받침
  const headY = Math.min(H - 0.055, backY + backH * 0.62);
  K.box(W * 0.34, 0.085, 0.05, 'accent', { y: headY, z: -D * 0.31, rx: -0.09 });
}

/* 세탁기 단독 — 드럼형, 원형 도어 + 컨트롤 패널 */
function washerOnly(K, o) {
  const W = o.w || 0.6, D = o.d || 0.65, H = o.h || 0.85;
  const bodyH = H - 0.06;
  K.box(W * 0.96, 0.06, D * 0.92, 'charcoal', { y: 0.03 });
  K.box(W, bodyH, D, 'soft', { y: 0.06 + bodyH / 2 });
  K.box(W + 0.008, 0.05, D + 0.008, 'accent', { y: H - 0.025 });          // 상판
  K.box(W - 0.02, 0.1, D * 0.24, 'accent', { y: H - 0.13, z: -D * 0.3 });  // 컨트롤 패널
  K.cyl(0.032, 0.032, 0.022, 'charcoal', { x: -W * 0.3, y: H - 0.13, z: -D * 0.3 + D * 0.13, rx: Math.PI / 2, seg: 16 });
  K.box(0.13, 0.035, 0.008, 'screen', { x: W * 0.06, y: H - 0.13, z: -D * 0.3 + D * 0.13 });
  K.box(0.05, 0.008, 0.006, 'mint', { x: W * 0.06, y: H - 0.13, z: -D * 0.3 + D * 0.13 + 0.006, matOpts: { emissive: '#8ec9ae', emissiveIntensity: 1.1 } });
  K.box(W * 0.28, 0.028, 0.02, 'gray', { x: W * 0.28, y: H - 0.035, z: D * 0.28 }); // 세제함
  // 도어
  const dr = Math.min(W * 0.6, (H - 0.3) * 0.66) / 2;
  K.cyl(dr * 1.08, dr * 1.08, 0.026, 'gray', { y: H * 0.44, z: D / 2 + 0.002, rx: Math.PI / 2, seg: 26 });
  K.cyl(dr * 0.88, dr * 0.88, 0.022, 'screen', { y: H * 0.44, z: D / 2 + 0.018, rx: Math.PI / 2, seg: 26 });
  K.cyl(dr * 0.78, dr * 0.78, 0.018, 'glass', { y: H * 0.44, z: D / 2 + 0.028, rx: Math.PI / 2, seg: 26, matOpts: { transparent: true, opacity: 0.5 } });
  K.box(0.055, 0.022, 0.024, 'metal', { x: dr + 0.05, y: H * 0.44, z: D / 2 + 0.026 });
  K.box(W - 0.16, 0.03, 0.016, 'grayDeep', { y: 0.2, z: D / 2 + 0.004 });
  [-1, 1].forEach((s) => K.box(0.05, 0.05, 0.04, 'charcoal', { x: s * (W / 2 - 0.06), y: 0.03, z: D / 2 - 0.06 }));
}

/* 건조기 단독 — 사각 도어 + 둥근 창, 상단 열풍구 */
function dryerOnly(K, o) {
  const W = o.w || 0.6, D = o.d || 0.7, H = o.h || 0.85;
  const bodyH = H - 0.06;
  K.box(W * 0.96, 0.06, D * 0.92, 'charcoal', { y: 0.03 });
  K.box(W, bodyH, D, 'soft', { y: 0.06 + bodyH / 2 });
  K.box(W + 0.008, 0.05, D + 0.008, 'accent', { y: H - 0.025 });
  K.box(W - 0.02, 0.1, D * 0.24, 'accent', { y: H - 0.13, z: -D * 0.3 });
  K.cyl(0.036, 0.036, 0.022, 'charcoal', { x: W * 0.28, y: H - 0.13, z: -D * 0.3 + D * 0.13, rx: Math.PI / 2, seg: 16 });
  K.box(0.12, 0.03, 0.008, 'screen', { x: -W * 0.08, y: H - 0.13, z: -D * 0.3 + D * 0.13 });
  K.box(0.045, 0.008, 0.006, 'sky', { x: -W * 0.08, y: H - 0.13, z: -D * 0.3 + D * 0.13 + 0.006, matOpts: { emissive: '#8ec9f0', emissiveIntensity: 1.1 } });
  // 사각 도어 + 둥근 창
  const dw = W * 0.74, dh = (H - 0.34) * 0.9;
  K.box(dw, dh, 0.03, 'accent', { y: H * 0.45, z: D / 2 + 0.006 });
  const wr = Math.min(dw, dh) * 0.34;
  K.cyl(wr, wr, 0.016, 'screen', { y: H * 0.45, z: D / 2 + 0.024, rx: Math.PI / 2, seg: 24 });
  K.cyl(wr * 0.84, wr * 0.84, 0.014, 'glass', { y: H * 0.45, z: D / 2 + 0.032, rx: Math.PI / 2, seg: 24, matOpts: { transparent: true, opacity: 0.5 } });
  K.box(0.05, 0.02, 0.022, 'metal', { x: dw / 2 - 0.05, y: H * 0.45, z: D / 2 + 0.03 });
  // 상단 열풍구 줄
  for (let i = 0; i < 5; i += 1) {
    K.box(W * 0.5, 0.008, 0.012, 'grayDeep', { y: H - 0.1 - i * 0.016, z: D / 2 + 0.002 });
  }
  K.box(W - 0.18, 0.03, 0.016, 'grayDeep', { y: 0.18, z: D / 2 + 0.004 }); // 필터 커버
  [-1, 1].forEach((s) => K.box(0.05, 0.05, 0.04, 'charcoal', { x: s * (W / 2 - 0.06), y: 0.03, z: D / 2 - 0.06 }));
}

/* 무선 청소기 (거치대형) — 스탠드 충전 거치대 + 슬림 무선 청소기 */
function vacuumStick(K, o) {
  const W = o.w || 0.34, D = o.d || 0.3, H = o.h || 1.25;
  const baseZ = -D * 0.3;
  K.box(W * 0.9, 0.045, D * 0.66, 'charcoal', { y: 0.022, z: baseZ });
  K.box(0.05, H - 0.12, 0.05, 'metal', { y: (H - 0.12) / 2 + 0.045, z: baseZ });
  K.box(W * 0.64, 0.13, D * 0.4, 'white', { y: H * 0.3, z: baseZ + D * 0.12 });          // 충전 크래들
  K.box(0.028, 0.01, 0.02, 'mint', { x: W * 0.2, y: H * 0.3, z: baseZ + D * 0.32, matOpts: { emissive: '#8ec9ae', emissiveIntensity: 1.1 } });
  // 청소기 본체 (거치대에 세워 둔 모습)
  const cz = D * 0.08;
  K.box(W * 0.44, 0.26, D * 0.34, 'accent', { y: H * 0.8, z: cz });                       // 모터 하우징
  K.box(W * 0.3, 0.15, D * 0.22, 'soft', { y: H * 0.8, z: cz + D * 0.2 });               // 손잡이
  K.cyl(0.045, 0.045, Math.max(0.16, H * 0.24), 'glass', { y: H * 0.55, z: cz, matOpts: { transparent: true, opacity: 0.55 } });
  K.cyl(0.02, 0.02, Math.max(0.2, H * 0.4), 'metal', { y: H * 0.3, z: cz });             // 연장관
  K.box(W * 0.58, 0.075, D * 0.6, 'charcoal', { y: 0.08, z: cz + D * 0.14 });            // 바닥 흡입구
  K.box(W * 0.5, 0.02, D * 0.46, 'black', { y: 0.045, z: cz + D * 0.18 });
  K.box(0.035, 0.05, 0.02, 'screen', { y: H * 0.86, z: cz + D * 0.18 });                 // 상태 표시
}

/* 로봇청소기 (스테이션) — 먼지 비움 타워 + 도킹된 로봇 */
function robotVacStation(K, o) {
  const W = o.w || 0.45, D = o.d || 0.5, H = o.h || 0.62;
  const stD = Math.max(0.16, D * 0.42);
  const stZ = -D / 2 + stD / 2;
  K.box(W, H, stD, 'soft', { y: H / 2, z: stZ });
  K.box(W + 0.008, 0.04, stD + 0.008, 'accent', { y: H - 0.02, z: stZ });
  K.box(W * 0.7, H * 0.42, 0.02, 'accent', { y: H * 0.66, z: -D / 2 + stD + 0.008 });
  K.box(0.05, 0.012, 0.024, 'screen', { x: W * 0.24, y: H * 0.88, z: -D / 2 + stD + 0.014 });
  K.box(0.05, 0.01, 0.006, 'mint', { x: W * 0.24, y: H * 0.88, z: -D / 2 + stD + 0.028, matOpts: { emissive: '#8ec9ae', emissiveIntensity: 1.1 } });
  // 도킹된 로봇
  const rr = Math.min(W, D * 0.55) * 0.42;
  const rz = D * 0.16;
  K.cyl(rr, rr, 0.075, 'accent', { y: 0.048, z: rz, seg: 26 });
  K.cyl(rr * 0.92, rr * 0.96, 0.02, 'soft', { y: 0.09, z: rz, seg: 26 });
  K.tor(rr * 0.96, 0.012, 'grayDeep', { y: 0.05, z: rz, rx: Math.PI / 2, seg: 26 });
  K.cyl(rr * 0.28, rr * 0.28, 0.016, 'charcoal', { y: 0.098, z: rz - rr * 0.34, seg: 18 });
  K.sph(0.011, 'mint', { x: rr * 0.4, y: 0.1, z: rz, matOpts: { emissive: '#8ec9ae', emissiveIntensity: 1.2 } });
}

/* 공기청정기 (컴팩트) — 사각 타워 + 전면 그릴 */
function airPurifierCompact(K, o) {
  const W = o.w || 0.3, D = o.d || 0.3, H = o.h || 0.62;
  K.box(W, 0.04, D, 'gray', { y: 0.02 });
  K.box(W * 0.94, Math.max(0.1, H - 0.09), D * 0.94, 'soft', { y: 0.04 + Math.max(0.1, H - 0.09) / 2 });
  const gh = Math.max(0.12, H - 0.26);
  for (let i = 0; i < 7; i += 1) {
    K.box(W * 0.84, 0.01, 0.008, 'grayDeep', { y: 0.1 + i * (gh / 6), z: D / 2 - 0.001 });
  }
  K.cyl(W * 0.42, W * 0.4, 0.04, 'accent', { y: H - 0.03 });
  K.tor(W * 0.4, 0.01, 'gray', { y: H - 0.008, rx: Math.PI / 2, seg: 22 });
  K.box(0.06, 0.028, 0.006, 'screen', { y: Math.max(0.12, H * 0.2), z: D / 2 - 0.001 });
  K.sph(0.01, 'mint', { x: 0, y: H - 0.001, z: D * 0.16, matOpts: { emissive: '#8ec9ae', emissiveIntensity: 1.4 } });
}

/* ───────────── 텍스처 ───────────── */
export function tosiliTexture(index) {
  const loader = new THREE.TextureLoader();
  const tex = loader.load('../assets/tosili/3d-poses-100/' + String(index).padStart(3, '0') + '.png');
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function screenTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 288;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 288);
  g.addColorStop(0, '#2b3444');
  g.addColorStop(1, '#4a5568');
  x.fillStyle = g; x.fillRect(0, 0, 512, 288);
  x.fillStyle = 'rgba(255,255,255,0.08)';
  for (let i = 0; i < 3; i += 1) x.fillRect(40, 60 + i * 60, 300 - i * 60, 10);
  x.fillStyle = 'rgba(191,228,210,0.55)';
  x.beginPath(); x.arc(400, 90, 46, 0, Math.PI * 2); x.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ───────────── 빌더 등록 ───────────── */
const BUILDERS = {
  'crib': crib,
  'bumper-bed': bumperBed,
  'daybed': daybed,
  'baby-sofa': babySofa,
  'changing-table': changingTable,
  'glider': glider,
  'nightstand': nightstand,
  'drawer3': (K) => drawer(K, 3),
  'drawer5': (K) => drawer(K, 5),
  'wardrobe': wardrobeM,
  'builtin-closet': builtinCloset,
  'front-shelf': frontShelf,
  'rotate-shelf': rotateShelf,
  'toy-box': toyBox,
  'diaper-trolley': diaperTrolley,
  'sofa': sofaM,
  'sofa-square': sofaSquare,
  'sofa-armless': sofaArmless,
  'sofa-couch': sofaCouch,
  'low-table': lowTable,
  'side-table': sideTable,
  'dining-table': diningTable,
  'dining-table-only': diningTableOnly,
  'desk-only': deskOnly,
  'chair-only': chairOnly,
  'block-basic': basicBlock,
  'system-hanger': systemHanger,
  'pantry-shelf': pantryShelf,
  'massage-chair': massageChair,
  'kitchen-cart': kitchenCart,
  'styler': styler,
  'drying-rack': dryingRack,
  'full-mirror': fullMirror,
  'floor-lamp': floorLamp,
  'folding-mat': foldingMat,
  'recycle-bin': recycleBin,
  'office-chair': officeChair,
  'washer-only': washerOnly,
  'dryer-only': dryerOnly,
  'vacuum-stick': vacuumStick,
  'robot-vac-station': robotVacStation,
  'air-purifier-compact': airPurifierCompact,
  'tv-console': tvConsole,
  'adult-bed': adultBed,
  'desk': deskM,
  'shelves': shelves,
  'vanity': vanity,
  'baby-fence': babyFence,
  'fridge': fridgeM,
  'fridge-1door': fridge1,
  'laundry': laundry,
  'sterilizer': sterilizer,
  'bottle-warmer': bottleWarmer,
  'air-purifier': airPurifier,
  'humidifier': humidifier,
  'mood-light': moodLight,
  'baby-cam': babyCam,
  'robot-vac': robotVac,
  'aircon': aircon,
  'tv-wall': tvWall,
  'tv-stand': tvStand,
  'play-gym': playGym,
  'jumperoo': jumperoo,
  'bouncer': bouncer,
  'walker': walker,
  'tent': tent,
  'ball-pool': ballPool,
  'kitchen-play': kitchenPlay,
  'slide': slide,
  'ride-on': rideOn,
  'tosili-doll': tosiliDoll,
  'play-mat': playMat,
  'round-rug': roundRug,
  'plant': plant,
  'wall-frame': wallFrame,
  'mobile': mobile,
};

export function buildModel(type, toneId, opts) {
  const g = new THREE.Group();
  const K = new Kit(g, toneOf(toneId));
  const fn = BUILDERS[type];
  if (fn) fn(K, opts || {});
  g.traverse((o) => { if (o.isMesh) o.userData.isPart = true; });
  return g;
}

export function disposeObject(root) {
  root.traverse((o) => {
    if (o.isMesh) {
      // geometry와 material은 공유 캐시라 지우지 않고 참조만 해제
      o.geometry = null;
      o.material = null;
    }
  });
}
