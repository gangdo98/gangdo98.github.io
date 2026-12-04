/* 토실이네 집 3D 꾸미기 — 평면도 기반 룸플래너 (3D 조감 · 2D 도면 · 아이레벨 · 줄자) */
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { buildModel, TONES, tosiliTexture, screenTexture } from './models.js';
import { CATALOG, ITEM_BY_ID } from './catalog.js';
import { buildHouse, ROOMS, AREAS, HOUSE, WALLS, to3D, toPlan } from './house.js';
import { createLayoutSync } from './sync.js';

const SAVE_KEY = 'tosil-house-v1';
const SAVED_KEY = 'tosil-house-saved-v1';
const BACK_HREF = 'https://gangdo98.github.io/tosil-home/';
const MAX_SIZE = 4.0;          // 편집 바 크기 조절 최대 400cm
const SNAP_DIST = 0.16;        // 자석 스냅 거리(m)
const isTouch = matchMedia('(hover: none)').matches;
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

/* ══════════════ 상태 ══════════════ */
let uidSeq = 1;
const uid = () => 'i' + (uidSeq++);

/* 첫 진입(로컬·Firebase 데이터 없음) 기본 배치 — 추천 배치 없이 최소한만 */
const K = Math.PI / 2;
const DEFAULT_ITEMS = [
  ['sofa', 6.9, 1.5, -K, 'soft'],
  ['low-table', 5.25, 1.45, 0, 'natural'],
  ['tv-wall', 3.82, 1.4, K, 'natural'],
  ['adult-bed', 1.78, 3.58, 0, 'natural'],
  ['crib', 9.66, 1.0, -K, 'natural'],
];

function entryFromTuple(t) {
  const def = ITEM_BY_ID[t[0]];
  if (!def) return null;
  const [x, z] = to3D(t[1], t[2]);
  const e = {
    uid: uid(), type: t[0], x, z, rot: t[3] || 0,
    tone: t[4] || 'natural', mirror: false, locked: false,
    w: def.w, d: def.d, h: def.h,
  };
  if (def.wall) e.y = def.mountY;
  if (t[5]) { if (t[5].w) e.w = t[5].w; if (t[5].d) e.d = t[5].d; if (t[5].h) e.h = t[5].h; }
  return e;
}

function defaultState() {
  return {
    v: 1, snap: false, wallMode: 'cut', view: '3d', area: 'all', mode: 'edit',
    items: DEFAULT_ITEMS.map(entryFromTuple).filter(Boolean),
  };
}

function normalizeItems(arr) {
  return (arr || []).filter((it) => it && ITEM_BY_ID[it.type]).map((it) => {
    const def = ITEM_BY_ID[it.type];
    const e = Object.assign({}, it);
    if (!e.uid) e.uid = uid();
    if (!e.tone) e.tone = 'natural';
    if (!e.w) e.w = def.w;
    if (!e.d) e.d = def.d;
    if (!e.h) e.h = def.h;
    if (e.rot == null) e.rot = 0;
    e.mirror = !!e.mirror;
    e.locked = !!e.locked;
    return e;
  });
}

const r3 = (v) => Math.round((v || 0) * 1000) / 1000;

/* 동기화용 압축 형식 {t,x,z,r,tn,m,w,d,h,y} — 페이로드를 작게 유지 */
function packItems() {
  return state.items.map((it) => {
    const p = {
      t: it.type, x: r3(it.x), z: r3(it.z), r: r3(it.rot), tn: it.tone || 'natural',
      w: r3(it.w), d: r3(it.d), h: r3(it.h),
    };
    if (it.mirror) p.m = 1;
    if (it.locked) p.lk = 1;
    if (it.y != null) p.y = r3(it.y);
    return p;
  });
}

function unpackItems(arr) {
  return normalizeItems((arr || []).map((p) => ({
    type: p.t, x: p.x, z: p.z, rot: p.r, tone: p.tn, mirror: !!p.m,
    w: p.w, d: p.d, h: p.h, y: p.y, locked: !!p.lk,
  })));
}

function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultState();
    const s = JSON.parse(raw);
    if (!s || !Array.isArray(s.items)) return defaultState();
    s.items = normalizeItems(s.items);
    s.view = ['3d', '2d', 'eye'].includes(s.view) ? s.view : '3d';
    s.area = AREAS.some((a) => a.id === s.area) ? s.area : 'all';
    s.wallMode = s.wallMode === 'full' ? 'full' : 'cut';
    s.mode = s.mode === 'lock' ? 'lock' : 'edit';
    return s;
  } catch (e) {
    return defaultState();
  }
}

const state = loadState();
let saveTimer = null;
let leaving = false;

function saveLocalNow() {
  if (leaving) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveLocalNow();
    if (layoutSync) layoutSync.markChanged();
  }, 300);
}

/* ══════════════ 배치 동기화 (가족 Firebase · 이 폰 폴백) ══════════════ */
function setSyncStatus(st, text) {
  const el = $('#syncChip');
  if (!el) return;
  el.dataset.state = st;
  const t = el.querySelector('.synctext');
  if (t) t.textContent = text;
}

function readLocalSaved() {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}
function writeLocalSaved(arr) {
  try { localStorage.setItem(SAVED_KEY, JSON.stringify(arr.slice(0, 40))); } catch (e) { /* ignore */ }
}

const layoutSync = createLayoutSync({
  pack: packItems,
  onStatus: setSyncStatus,
  onRemoteItems(items, meta) {
    if (!Array.isArray(items) || !items.length) return;
    state.items = unpackItems(items);
    normalizeAll();
    rebuildItems();
    saveLocalNow();
    toast('다른 기기의 배치를 불러왔어요', '', null);
  },
});

/* ══════════════ 씬 ══════════════ */
const stage = $('#stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#efe7da');
scene.fog = new THREE.Fog('#efe7da', 34, 70);

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
const orthoCam = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 200);
orthoCam.position.set(0, 40, 0.001);
orthoCam.up.set(0, 0, -1);
orthoCam.lookAt(0, 0, 0);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 1.6;
controls.maxDistance = 60;
controls.maxPolarAngle = Math.PI * 0.492;
controls.minPolarAngle = 0.08;
controls.target.set(0, 0.8, 0);
controls.screenSpacePanning = false;
controls.enablePan = true;
/* 3D: 한 손가락·좌클릭은 회전, 우클릭·두 손가락은 이동(팬) */
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
controls.rotateSpeed = isTouch ? 0.7 : 0.85;
controls.panSpeed = 0.75;

const controls2D = new OrbitControls(orthoCam, renderer.domElement);
controls2D.enableRotate = false;
controls2D.enablePan = true;
/* 2D 도면: 빈 공간을 한 손가락·좌클릭으로 끌면 화면 이동(팬) */
controls2D.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
controls2D.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
controls2D.enableDamping = true;
controls2D.dampingFactor = 0.1;
controls2D.screenSpacePanning = true;
controls2D.minZoom = 0.5;
controls2D.maxZoom = 6;
controls2D.enabled = false;

const hemi = new THREE.HemisphereLight(0xfff8ee, 0xcfc2ae, 0.72);
scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff1da, 2.45);
key.position.set(7, 13, 9);
key.castShadow = true;
key.shadow.mapSize.set(isTouch ? 2048 : 2048, isTouch ? 2048 : 2048);
key.shadow.camera.near = 2;
key.shadow.camera.far = 45;
key.shadow.camera.left = -9;
key.shadow.camera.right = 9;
key.shadow.camera.top = 9;
key.shadow.camera.bottom = -9;
key.shadow.bias = -0.0005;
key.shadow.normalBias = 0.025;
scene.add(key);
const fill = new THREE.DirectionalLight(0xdceaf6, 0.75);
fill.position.set(-9, 7, -7);
scene.add(fill);
const fill2 = new THREE.DirectionalLight(0xffe8cf, 0.4);
fill2.position.set(4, 3, -9);
scene.add(fill2);

let houseGroup = new THREE.Group();
scene.add(houseGroup);
const itemLayer = new THREE.Group();
scene.add(itemLayer);

const SCREEN = screenTexture();
const frameTexCache = {};
const POSES = [1, 5, 9, 14, 21, 28, 33, 40, 47, 55, 62, 71, 80, 88, 96];
function frameTexture(pose) {
  if (!frameTexCache[pose]) frameTexCache[pose] = tosiliTexture(pose);
  return frameTexCache[pose];
}

let tempFullWalls = false;
let houseEye = false;      // 지금 집 벽이 아이레벨용 반투명으로 지어졌는지
let houseAlpha = 1;        // 지금 벽 불투명도 (2D 1 · 3D 0.55 · 아이레벨 0.42)
function wallAlphaFor(view) {
  if (view === '2d') return 1;
  if (view === 'eye') return 0.42;
  return 0.55;
}
function rebuildHouse() {
  scene.remove(houseGroup);
  houseGroup.traverse((o) => { if (o.isMesh) { o.geometry = null; o.material = null; } });
  const eye = state.view === 'eye';
  const alpha = wallAlphaFor(state.view);
  houseGroup = buildHouse({ fullWalls: state.wallMode === 'full' || tempFullWalls, translucent: alpha < 1, wallAlpha: alpha });
  houseEye = eye;
  houseAlpha = alpha;
  scene.add(houseGroup);
}

/* ══════════════ 방 경계 ══════════════ */
function roomHit(x, z) {
  const [X, Y] = toPlan(x, z);
  for (let i = 0; i < ROOMS.length; i += 1) {
    const r = ROOMS[i];
    for (let j = 0; j < r.rects.length; j += 1) {
      const q = r.rects[j];
      if (X >= q[0] - 0.02 && X <= q[2] + 0.02 && Y >= q[1] - 0.02 && Y <= q[3] + 0.02) {
        return { room: r, rect: q };
      }
    }
  }
  return null;
}

function nearestRoom(x, z) {
  const [X, Y] = toPlan(x, z);
  let best = null, bd = 1e9;
  ROOMS.forEach((r) => r.rects.forEach((q) => {
    const cx = Math.max(q[0], Math.min(X, q[2]));
    const cy = Math.max(q[1], Math.min(Y, q[3]));
    const d = (cx - X) ** 2 + (cy - Y) ** 2;
    if (d < bd) { bd = d; best = { room: r, rect: q }; }
  }));
  return best;
}

function itemDims(def, entry) {
  return {
    w: entry.w || def.w, d: entry.d || def.d, h: entry.h || def.h,
  };
}

/* ══════════════ 실제 벽면 — 방마다 존재하는 벽 (벽걸이 가구가 붙는 면) ══════════════
   ─ ROOMS의 방 사각형 네 변 중 WALLS에 실제 벽이 있는 변만 벽면으로 인정한다.
     거실의 북쪽처럼 주방과 트인 경계는 벽이 없으므로 빠진다.
   ─ face: 벽 안쪽 면의 평면 좌표. rot: 가구 정면(+z)이 방 안쪽을 보는 회전각. */
const FACE_CACHE = {};
const FACE_ROT = { south: Math.PI, north: 0, west: Math.PI / 2, east: -Math.PI / 2 };

function edgeWall(q, side) {
  const horiz = side === 'south' || side === 'north';
  const edge = horiz ? (side === 'south' ? q[1] : q[3]) : (side === 'west' ? q[0] : q[2]);
  const lo = horiz ? q[0] : q[1];
  const hi = horiz ? q[2] : q[3];
  const cen = horiz ? (q[1] + q[3]) / 2 : (q[0] + q[2]) / 2;
  let best = null;
  WALLS.forEach((w) => {
    const wh = Math.abs(w.y2 - w.y1) < 1e-6;
    if (wh !== horiz) return;
    const wc = wh ? w.y1 : w.x1;
    if (Math.abs(wc - edge) > 0.14) return;
    const wlo = wh ? Math.min(w.x1, w.x2) : Math.min(w.y1, w.y2);
    const whi = wh ? Math.max(w.x1, w.x2) : Math.max(w.y1, w.y2);
    const ov = Math.min(hi, whi) - Math.max(lo, wlo);
    if (ov < 0.35) return;
    if (!best || ov > best.ov) best = { w, ov };
  });
  if (!best) return null;
  const t = best.w.t || 0.1;
  const face = horiz
    ? (cen > best.w.y1 ? best.w.y1 + t / 2 : best.w.y1 - t / 2)
    : (cen > best.w.x1 ? best.w.x1 + t / 2 : best.w.x1 - t / 2);
  return { side, horiz, face, rot: FACE_ROT[side], lo, hi, rect: q };
}

function roomFaces(room) {
  if (!room) return [];
  if (FACE_CACHE[room.id]) return FACE_CACHE[room.id];
  const out = [];
  room.rects.forEach((q) => {
    ['south', 'north', 'west', 'east'].forEach((side) => {
      const f = edgeWall(q, side);
      if (f) out.push(f);
    });
  });
  FACE_CACHE[room.id] = out;
  return out;
}

function faceDistance(f, X, Y) {
  const along = f.horiz ? X : Y;
  const a = Math.max(f.lo, Math.min(f.hi, along));
  const across = (f.horiz ? Y : X) - f.face;
  return Math.hypot(across, along - a);
}

function nearestFace(faces, X, Y) {
  let best = null;
  faces.forEach((f) => {
    const d = faceDistance(f, X, Y);
    if (!best || d < best.d) best = { f, d, along: f.horiz ? X : Y };
  });
  return best;
}

/* 벽면에 붙이기 — 벽을 따라 along(평면 좌표) 위치에, 가구 등면이 벽에 닿도록 */
function placeOnFace(entry, f, along) {
  const def = ITEM_BY_ID[entry.type];
  if (!def) return;
  const w = entry.w || def.w, d = entry.d || def.d;
  const half = w / 2 + 0.04;
  const span = f.hi - f.lo;
  const a = span > half * 2 ? Math.max(f.lo + half, Math.min(f.hi - half, along)) : (f.lo + f.hi) / 2;
  const inward = d / 2 + 0.01;
  let X, Y;
  if (f.horiz) {
    X = a; Y = f.side === 'south' ? f.face + inward : f.face - inward;
  } else {
    Y = a; X = f.side === 'west' ? f.face + inward : f.face - inward;
  }
  const [nx, nz] = to3D(X, Y);
  entry.x = nx; entry.z = nz; entry.rot = f.rot;
  entry.y = Math.min(def.mountY || 1.1, state.wallMode === 'full' ? 1.9 : 1.15);
}

/* 벽걸이 가구를 같은 방의 다음(±1) 벽면으로 옮긴다 — rotate 버튼으로 방향 확인 */
function cycleWallFace(entry, dir) {
  const hit = roomHit(entry.x, entry.z) || nearestRoom(entry.x, entry.z);
  const faces = hit ? roomFaces(hit.room) : [];
  if (faces.length < 2) return false;
  const norm = (a) => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const order = faces.slice().sort((a, b) => norm(a.rot) - norm(b.rot));
  let cur = order.findIndex((f) => Math.abs(norm(f.rot) - norm(entry.rot || 0)) < 0.05);
  if (cur < 0) cur = 0;
  const nf = order[(cur + dir + order.length) % order.length];
  const [X, Y] = toPlan(entry.x, entry.z);
  placeOnFace(entry, nf, nf.horiz ? X : Y);
  return true;
}

function facingName(rot) {
  const n = ((rot || 0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  const a = Math.round(n / (Math.PI / 2)) % 4;
  return ['남쪽', '동쪽', '북쪽', '서쪽'][a];
}

function halfExtents(def, entry) {
  const { w, d } = itemDims(def, entry);
  const c = Math.abs(Math.cos(entry.rot || 0)), s = Math.abs(Math.sin(entry.rot || 0));
  return { hx: (w * c + d * s) / 2, hz: (w * s + d * c) / 2 };
}

/* ── 작은 아이템 가구 위 배치 ──
   소품·가전·장난감 중 가로·세로 50cm 이하, 높이 80cm 이하인 것은
   가구(cat=furniture) 상판 위에 올릴 수 있다. 상판 높이는 가구의 실제 높이(h).
   받침 가구가 옮겨지거나 치워지면 위에 있던 아이템은 그 자리에서 바닥으로 내려온다. */
function isSmallItem(entry) {
  const def = ITEM_BY_ID[entry.type];
  if (!def || def.wall) return false;
  if (def.cat !== 'prop' && def.cat !== 'appliance' && def.cat !== 'toy') return false;
  const d = itemDims(def, entry);
  return d.w <= 0.5 && d.d <= 0.5 && d.h <= 0.8;
}

/* 작은 아이템 아래를 받쳐 주는 가구의 상판 높이. 없으면 0(바닥) */
function supportTopAt(entry) {
  const def = ITEM_BY_ID[entry.type];
  if (!def) return 0;
  const se = halfExtents(def, entry);
  let best = 0;
  for (let i = 0; i < state.items.length; i += 1) {
    const o = state.items[i];
    if (o.uid === entry.uid) continue;
    const od = ITEM_BY_ID[o.type];
    if (!od || od.wall || od.cat !== 'furniture') continue;
    const oh = halfExtents(od, o);
    if (Math.abs(entry.x - o.x) + se.hx > oh.hx + 0.01) continue;
    if (Math.abs(entry.z - o.z) + se.hz > oh.hz + 0.01) continue;
    const top = (o.y || 0) + (o.h || od.h);
    if (top > best) best = top;
  }
  return best;
}

/* 모든 작은 아이템의 받침 높이를 다시 계산하고 화면에도 반영한다 */
function refreshSupports() {
  state.items.forEach((it) => {
    if (!isSmallItem(it)) return;
    const y = supportTopAt(it);
    if ((it.y || 0) !== y) it.y = y;
    const o = objects.get(it.uid);
    if (o) o.root.position.y = y;
  });
}

function clampEntry(entry) {
  const def = ITEM_BY_ID[entry.type];
  if (!def) return;
  let hit = roomHit(entry.x, entry.z);
  if (!hit) hit = nearestRoom(entry.x, entry.z);
  if (!hit) return;
  const rect = hit.rect;
  if (def.wall) {
    const [X, Y] = toPlan(entry.x, entry.z);
    const faces = roomFaces(hit.room);
    const pf = faces.length ? nearestFace(faces, X, Y) : null;
    if (pf) { placeOnFace(entry, pf.f, pf.along); return; }
    /* 실제 벽면을 못 찾은 경우(방 사각형만 있는 예외) 옛 방식대로 경계에 붙인다 */
    const dists = [
      { side: 'south', d: Math.abs(Y - rect[1]), pos: [X, rect[1]] },
      { side: 'north', d: Math.abs(rect[3] - Y), pos: [X, rect[3]] },
      { side: 'west', d: Math.abs(X - rect[0]), pos: [rect[0], Y] },
      { side: 'east', d: Math.abs(rect[2] - X), pos: [rect[2], Y] },
    ].sort((a, b) => a.d - b.d);
    const pick = dists[0];
    const hw = (entry.w || def.w) / 2;
    if (pick.side === 'south' || pick.side === 'north') {
      const y = pick.side === 'south' ? rect[1] + 0.12 : rect[3] - 0.12;
      const x = hw * 2 > rect[2] - rect[0] - 0.05
        ? (rect[0] + rect[2]) / 2
        : Math.max(rect[0] + hw, Math.min(rect[2] - hw, pick.pos[0]));
      const [nx, nz] = to3D(x, y);
      entry.x = nx; entry.z = nz;
      entry.rot = pick.side === 'south' ? Math.PI : 0;
    } else {
      const x = pick.side === 'west' ? rect[0] + 0.12 : rect[2] - 0.12;
      const y = hw * 2 > rect[3] - rect[1] - 0.05
        ? (rect[1] + rect[3]) / 2
        : Math.max(rect[1] + hw, Math.min(rect[3] - hw, pick.pos[1]));
      const [nx, nz] = to3D(x, y);
      entry.x = nx; entry.z = nz;
      entry.rot = pick.side === 'west' ? Math.PI / 2 : -Math.PI / 2;
    }
    entry.y = Math.min(def.mountY || 1.1, state.wallMode === 'full' ? 1.9 : 1.15);
    return;
  }
  const h = halfExtents(def, entry);
  const minX = rect[0] + h.hx + 0.04, maxX = rect[2] - h.hx - 0.04;
  const minY = rect[1] + h.hz + 0.04, maxY = rect[3] - h.hz - 0.04;
  let [X, Y] = toPlan(entry.x, entry.z);
  X = minX <= maxX ? Math.max(minX, Math.min(maxX, X)) : (rect[0] + rect[2]) / 2;
  Y = minY <= maxY ? Math.max(minY, Math.min(maxY, Y)) : (rect[1] + rect[3]) / 2;
  const [nx, nz] = to3D(X, Y);
  entry.x = nx; entry.z = nz;
  entry.y = isSmallItem(entry) ? supportTopAt(entry) : 0;
}

function normalizeAll() {
  state.items.forEach(clampEntry);
}

/* ══════════════ 아이템 ══════════════ */
const objects = new Map();
let selectedUid = null;

/* ══════════════ 보기(잠김) / 편집 모드 ══════════════
   잠김 모드는 보기 전용 — 가구 선택·이동·크기·삭제·배치를 막고,
   개별 잠금 배지와 잠금 안내는 편집 모드에서만 보인다. */
function isLockMode() { return state.mode === 'lock'; }

function updateLockBadges() {
  const show = !isLockMode();
  objects.forEach((o) => {
    o.root.children.forEach((c) => {
      if (c.userData && c.userData.lockBadge) c.visible = show;
    });
  });
}

function syncModeUI() {
  const lock = isLockMode();
  document.body.classList.toggle('mode-locked', lock);
  $$('#modeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === state.mode));
  const note = $('#modeNote');
  if (note) { note.hidden = !lock; note.classList.remove('nudge'); }
  const m = $('#modeSeg button[data-mode="' + state.mode + '"]');
  if (m) m.setAttribute('aria-pressed', 'true');
  $$('#modeSeg button').forEach((b) => {
    if (b.dataset.mode !== state.mode) b.removeAttribute('aria-pressed');
  });
  if (lock) deselect();
  updateLockBadges();
  if (typeof updateUndoBtn === 'function') updateUndoBtn();
}

/* 보기 모드에서 카탈로그를 눌렀을 때 — 토스트 대신 안내 배너를 잠깐 밝힘 */
function nudgeModeHint() {
  const note = $('#modeNote');
  if (!note) return;
  note.hidden = false;
  note.classList.remove('nudge');
  void note.offsetWidth;
  note.classList.add('nudge');
  setTimeout(() => { if (note) note.classList.remove('nudge'); }, 900);
}

function setMode(mode, silent) {
  const next = mode === 'lock' ? 'lock' : 'edit';
  if (state.mode === next && silent !== 'force') { syncModeUI(); return; }
  state.mode = next;
  syncModeUI();
  save();
  if (!silent) {
    toast(next === 'lock'
      ? '👀 보기 모드 — 이제 가구가 움직이지 않아요'
      : '✏️ 편집 모드 — 가구를 놓고 옮길 수 있어요', '', null);
  }
}

function modelOpts(entry) {
  const def = ITEM_BY_ID[entry.type];
  const dims = itemDims(def, entry);
  const opts = { w: dims.w, d: dims.d, h: dims.h, screenTex: SCREEN };
  if (def.wall) {
    const idx = (entry.uid || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0) % POSES.length;
    opts.frameTex = frameTexture(POSES[idx]);
  }
  return opts;
}

/* 잠금 배지 텍스처 (이모지 대신 직접 그린 자물쇠) */
let lockTex = null;
function lockMarkerTexture() {
  if (lockTex) return lockTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 128, 128);
  x.fillStyle = 'rgba(255,251,242,.95)';
  x.beginPath(); x.arc(64, 64, 57, 0, Math.PI * 2); x.fill();
  x.strokeStyle = '#c98a2e'; x.lineWidth = 6; x.stroke();
  x.strokeStyle = '#e0a13c'; x.lineWidth = 11; x.lineCap = 'round';
  x.beginPath(); x.arc(64, 58, 19, Math.PI, 0); x.stroke();
  const rr = 11, bx = 34, by = 60, bw = 60, bh = 46;
  x.fillStyle = '#e0a13c';
  x.beginPath();
  x.moveTo(bx + rr, by);
  x.arcTo(bx + bw, by, bx + bw, by + bh, rr);
  x.arcTo(bx + bw, by + bh, bx, by + bh, rr);
  x.arcTo(bx, by + bh, bx, by, rr);
  x.arcTo(bx, by, bx + bw, by, rr);
  x.closePath(); x.fill();
  x.fillStyle = 'rgba(96,60,12,.55)';
  x.beginPath(); x.arc(64, 78, 6, 0, Math.PI * 2); x.fill();
  x.fillRect(61, 82, 6, 13);
  lockTex = new THREE.CanvasTexture(c);
  lockTex.colorSpace = THREE.SRGBColorSpace;
  return lockTex;
}

function addItemObject(entry) {
  const def = ITEM_BY_ID[entry.type];
  if (!def) return null;
  const root = new THREE.Group();
  const model = buildModel(entry.type, entry.tone || 'natural', modelOpts(entry));
  const dims = itemDims(def, entry);
  if (!def.param) model.scale.set(dims.w / def.w, dims.h / def.h, dims.d / def.d);
  if (entry.mirror) model.scale.x *= -1;
  root.add(model);
  /* 잠금 표시 — 가구 위에 작은 자물쇠 배지 (편집 모드에서만) */
  if (entry.locked && !isLockMode()) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: lockMarkerTexture(), transparent: true, depthTest: false, depthWrite: false,
    }));
    const top = def.wall ? dims.h / 2 + 0.24 : dims.h + 0.24;
    sp.position.set(0, top, 0);
    sp.scale.set(0.3, 0.3, 1);
    sp.renderOrder = 24;
    sp.userData.lockBadge = true;
    root.add(sp);
  }
  root.position.set(entry.x, def.wall ? (entry.y == null ? def.mountY : entry.y) : (entry.y || 0), entry.z);
  root.rotation.y = entry.rot || 0;
  root.userData.uid = entry.uid;
  root.traverse((o) => { if (o.isMesh) o.userData.uid = entry.uid; });
  itemLayer.add(root);
  objects.set(entry.uid, { entry, root, model });
  return root;
}

function rebuildItems() {
  while (itemLayer.children.length) itemLayer.remove(itemLayer.children[0]);
  objects.clear();
  selectedUid = null;
  state.items.forEach(addItemObject);
  updateSelectionVisual();
  updateToolbar();
}

function refreshItem(uidStr) {
  const o = objects.get(uidStr);
  if (!o) return;
  itemLayer.remove(o.root);
  objects.delete(uidStr);
  addItemObject(o.entry);
  updateSelectionVisual();
}

function findEntry(uidStr) { return state.items.find((i) => i.uid === uidStr); }

function findFreeSpot(roomId, def) {
  const room = ROOMS.find((r) => r.id === roomId) || ROOMS[4];
  const rect = room.rects[0];
  const others = state.items.filter((i) => !ITEM_BY_ID[i.type].wall);
  const r1 = Math.max(def.w, def.d) * 0.42;
  const inside = (X, Y) => X > rect[0] + def.w / 2 && X < rect[2] - def.w / 2 &&
    Y > rect[1] + def.d / 2 && Y < rect[3] - def.d / 2;
  const free = (X, Y) => {
    if (!inside(X, Y)) return false;
    for (let i = 0; i < others.length; i += 1) {
      const o = others[i];
      const od = ITEM_BY_ID[o.type];
      const r2 = Math.max(od.w, od.d) * 0.45;
      const [ox, oz] = [o.x, o.z];
      const [px, pz] = to3D(X, Y);
      if (Math.hypot(px - ox, pz - oz) < (r1 + r2) * 0.8) return false;
    }
    return true;
  };
  const cx = (rect[0] + rect[2]) / 2, cy = (rect[1] + rect[3]) / 2;
  if (free(cx, cy)) return [cx, cy];
  for (let ring = 1; ring <= 8; ring += 1) {
    const rad = ring * 0.3;
    for (let k = 0; k < 16; k += 1) {
      const a = (k / 16) * Math.PI * 2 + ring * 0.5;
      const X = cx + Math.cos(a) * rad, Y = cy + Math.sin(a) * rad;
      if (free(X, Y)) return [X, Y];
    }
  }
  return [cx, cy];
}

/* ══════════════ 아이레벨 보기 전용 ══════════════ */
let eyeHintAt = 0;
function eyeReadOnly() {
  if (state.view !== 'eye') return false;
  const now = performance.now();
  if (now - eyeHintAt > 1500) {
    eyeHintAt = now;
    toast('👁 아이레벨 — 앞쪽 바닥을 누르면 한 걸음, 가구 꾸미기는 3D에서 해 주세요', '', null);
  }
  return true;
}

/* ── 아이레벨 전진: 짧게 탭(끌지 않음)하면 바라보는 앞쪽으로 한 걸음 ── */
let eyeTap = null;
let eyePointers = 0;

function beginEyeTap(ev) {
  eyePointers += 1;
  if (eyePointers > 1) { if (eyeTap) eyeTap.moved = true; return; }
  eyeTap = {
    id: ev.pointerId, x: ev.clientX, y: ev.clientY, t: performance.now(), moved: false,
  };
}

function moveEyeTap(ev) {
  if (!eyeTap || !ev || ev.pointerId !== eyeTap.id) return;
  if (Math.hypot(ev.clientX - eyeTap.x, ev.clientY - eyeTap.y) > 9) eyeTap.moved = true;
}

function endEyeTap(ev) {
  eyePointers = Math.max(0, eyePointers - 1);
  if (!eyeTap) return;
  const tap = eyeTap;
  eyeTap = null;
  if (tap.moved || (ev && ev.type === 'pointercancel')) return;
  if (ev && ev.pointerId !== undefined && ev.pointerId !== tap.id) return;
  if (performance.now() - tap.t > 1200) return;
  eyeStepForward();
}

/* 벽을 통과하지 않는지 — 문 개구부는 지나갈 수 있다 */
function wallBlockedAt(px, pz) {
  const [X, Y] = toPlan(px, pz);
  if (X < 0.30 || X > HOUSE.W - 0.30 || Y < 0.30 || Y > HOUSE.D - 0.30) return true;
  for (let i = 0; i < WALLS.length; i += 1) {
    const w = WALLS[i];
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
    const L2 = dx * dx + dy * dy || 1;
    let t = ((X - w.x1) * dx + (Y - w.y1) * dy) / L2;
    t = Math.max(0, Math.min(1, t));
    const cx = w.x1 + dx * t, cy = w.y1 + dy * t;
    if (Math.hypot(X - cx, Y - cy) > (w.t || 0.1) / 2 + 0.24) continue;
    const horiz = Math.abs(w.y2 - w.y1) < 1e-6;
    let open = false;
    (w.openings || []).forEach((o) => {
      const along = horiz ? X : Y;
      if (along > o.a + 0.06 && along < o.b - 0.06) open = true;
    });
    if (!open) return true;
  }
  return false;
}

function eyeStepForward(maxStep) {
  if (state.view !== 'eye') return false;
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  fwd.y = 0;
  if (fwd.lengthSq() < 1e-6) return false;
  fwd.normalize();
  const pos = camera.position.clone();
  const tgt = controls.target.clone();
  let dir = fwd.clone();
  let cap = maxStep || 0.7;
  /* 누른 바닥 지점이 앞쪽이면 그쪽을 향해, 아니면 바라보는 방향으로 */
  const gp = groundPoint();
  if (gp) {
    const to = new THREE.Vector3(gp.x - pos.x, 0, gp.z - pos.z);
    const d = to.length();
    if (d > 0.35 && to.clone().normalize().dot(fwd) > 0.1) {
      dir = to.normalize();
      cap = Math.min(cap, Math.max(0.3, d * 0.8));
    }
  }
  let step = 0;
  for (let s = cap; s >= 0.12; s -= 0.1) {
    if (wallBlockedAt(pos.x + dir.x * s, pos.z + dir.z * s)) continue;
    step = s;
    break;
  }
  if (!step) return false;
  tween = null;
  camera.position.set(pos.x + dir.x * step, pos.y, pos.z + dir.z * step);
  controls.target.set(tgt.x + dir.x * step, tgt.y, tgt.z + dir.z * step);
  controls.update();
  return true;
}

function currentRoomId() {
  const a = AREAS.find((x) => x.id === state.area);
  if (!a || a.id === 'all') return 'living';
  return a.id === 'kitchen' ? 'kitchen' : a.id;
}

function placeItem(type) {
  const def = ITEM_BY_ID[type];
  if (!def) return null;
  if (isLockMode()) { nudgeModeHint(); return null; }
  if (eyeReadOnly()) return null;
  pushUndo();
  const entry = {
    uid: uid(), type, x: 0, z: 0, rot: 0, tone: 'natural', mirror: false, locked: false,
    w: def.w, d: def.d, h: def.h,
  };
  const roomId = currentRoomId();
  const spot = findFreeSpot(roomId, def);
  const [x, z] = to3D(spot[0], spot[1]);
  entry.x = x; entry.z = z;
  clampEntry(entry);
  state.items.push(entry);
  addItemObject(entry);
  select(entry.uid);
  save();
  toast(def.name.replace(/·/g, ' ') + ' 놓았어요', '', null);
  return entry;
}

function deleteSelected() {
  if (!selectedUid) return;
  pushUndo();
  const idx = state.items.findIndex((i) => i.uid === selectedUid);
  if (idx < 0) return;
  const o = objects.get(selectedUid);
  if (o) { itemLayer.remove(o.root); objects.delete(selectedUid); }
  state.items.splice(idx, 1);
  refreshSupports();
  selectedUid = null;
  updateSelectionVisual();
  updateToolbar();
  save();
  toast('가구를 치웠어요', '', null);
}

function duplicateSelected() {
  if (!selectedUid) return;
  const src = findEntry(selectedUid);
  if (!src) return;
  pushUndo();
  const copy = { ...src, uid: uid() };
  const [X, Y] = toPlan(src.x, src.z);
  const [nx, nz] = to3D(X + 0.35, Y - 0.35);
  copy.x = nx; copy.z = nz;
  clampEntry(copy);
  state.items.push(copy);
  addItemObject(copy);
  refreshSupports();
  select(copy.uid);
  save();
  toast(ITEM_BY_ID[src.type].name + ' 복제했어요', '', null);
}

function rotateSelected(delta) {
  if (!selectedUid) return;
  const e = findEntry(selectedUid);
  if (!e) return;
  pushUndo();
  if (ITEM_BY_ID[e.type].wall) {
    /* 벽걸이: rotate 버튼으로 같은 방의 다음 벽면으로 옮겨 방향을 확인한다 */
    if (!cycleWallFace(e, delta > 0 ? 1 : -1)) { toast('벽걸이 가구는 벽에 고정돼요', '', null); return; }
    const o = objects.get(e.uid);
    if (o) {
      o.root.rotation.y = e.rot;
      o.root.position.set(e.x, e.y, e.z);
    }
    updateSelectionVisual();
    save();
    toast('벽면을 옮겼어요 · 화면이 ' + facingName(e.rot) + '을 봐요', '', null);
    return;
  }
  e.rot = (e.rot || 0) + delta;
  clampEntry(e);
  const o = objects.get(e.uid);
  if (o) {
    o.root.rotation.y = e.rot;
    o.root.position.set(e.x, e.y || 0, e.z);
  }
  refreshSupports();
  updateSelectionVisual();
  save();
}

function toggleLock() {
  if (!selectedUid) return;
  const e = findEntry(selectedUid);
  if (!e) return;
  pushUndo();
  e.locked = !e.locked;
  refreshItem(e.uid);
  select(e.uid);
  save();
  toast(e.locked ? '🔒 위치를 잠갔어요 · 이제 끌어도 움직이지 않아요' : '🔓 잠금을 풀었어요', '', null);
}

function mirrorSelected() {
  if (!selectedUid) return;
  const e = findEntry(selectedUid);
  if (!e) return;
  if (ITEM_BY_ID[e.type].wall) return;
  pushUndo();
  e.mirror = !e.mirror;
  refreshItem(e.uid);
  select(e.uid);
  save();
}

function setTone(toneId) {
  if (!selectedUid) return;
  const e = findEntry(selectedUid);
  if (!e) return;
  if (e.tone === toneId) return;
  pushUndo();
  e.tone = toneId;
  refreshItem(e.uid);
  select(e.uid);
  save();
  const t = TONES.find((x) => x.id === toneId);
  toast(t ? t.name + ' 톤으로 바꿨어요' : '색상을 바꿨어요', '', null);
}

function applySize(width, depth, snap) {
  if (!selectedUid) return;
  const e = findEntry(selectedUid);
  if (!e) return;
  if (snap) pushUndo();
  const def = ITEM_BY_ID[e.type];
  const rng = def.range || { w: [def.w * 0.7, def.w * 1.3], d: [def.d * 0.7, def.d * 1.3] };
  e.w = Math.max(rng.w[0], Math.min(MAX_SIZE, width));
  e.d = Math.max(rng.d[0], Math.min(MAX_SIZE, depth));
  clampEntry(e);
  const o = objects.get(e.uid);
  if (o) {
    itemLayer.remove(o.root);
    objects.delete(e.uid);
    addItemObject(e);
  }
  refreshSupports();
  updateSelectionVisual();
  renderSizePanel(e);
  updateToolbar();
  save();
}

/* ══════════════ 선택 표시 ══════════════ */
const selGroup = new THREE.Group();
selGroup.visible = false;
scene.add(selGroup);
const selRing = new THREE.Mesh(
  new THREE.RingGeometry(0.46, 0.54, 48),
  new THREE.MeshBasicMaterial({ color: 0x5aa886, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
);
selRing.rotation.x = -Math.PI / 2;
selGroup.add(selRing);
const selBox = new THREE.Box3Helper(new THREE.Box3(), 0x5aa886);
selBox.material.transparent = true;
selBox.material.opacity = 0.55;
selGroup.add(selBox);
const tmpBox = new THREE.Box3();

function updateSelectionVisual() {
  if (!selectedUid || !objects.has(selectedUid)) { selGroup.visible = false; return; }
  const o = objects.get(selectedUid);
  o.root.updateWorldMatrix(true, true);
  tmpBox.setFromObject(o.root);
  if (tmpBox.isEmpty()) { selGroup.visible = false; return; }
  selBox.box.copy(tmpBox).expandByScalar(0.02);
  selBox.updateMatrixWorld(true);
  const def = ITEM_BY_ID[o.entry.type];
  const locked = !!o.entry.locked;
  selBox.material.color.set(locked ? 0xd79a35 : 0x5aa886);
  selRing.material.color.set(locked ? 0xd79a35 : 0x5aa886);
  const { w, d } = itemDims(def, o.entry);
  const r = Math.max(w, d) * 0.62;
  selRing.scale.set(r / 0.5, r / 0.5, 1);
  selRing.position.set(o.entry.x, (o.entry.y || 0) + 0.02, o.entry.z);
  selGroup.visible = true;
  selBox.visible = !def.wall;
  selRing.visible = !def.wall;
}

function select(uidStr) {
  selectedUid = uidStr;
  updateSelectionVisual();
  updateToolbar();
}
function deselect() {
  selectedUid = null;
  updateSelectionVisual();
  updateToolbar();
}

/* ══════════════ 툴바 ══════════════ */
const toolbar = $('#toolbar');
const selname = $('#selname');
const seldim = $('#seldim');
const tonesEl = $('#tones');
const sizepanel = $('#sizepanel');
let tonesOpen = false;
let sizeOpen = false;

function fmtCm(v) { return Math.round(v * 100); }

function updateToolbar() {
  if (isLockMode()) {
    toolbar.hidden = true; tonesOpen = false; sizeOpen = false;
    tonesEl.hidden = true; sizepanel.hidden = true;
    return;
  }
  if (!selectedUid) {
    toolbar.hidden = true; tonesOpen = false; sizeOpen = false;
    tonesEl.hidden = true; sizepanel.hidden = true;
    return;
  }
  const e = findEntry(selectedUid);
  if (!e) { toolbar.hidden = true; return; }
  const def = ITEM_BY_ID[e.type];
  const dims = itemDims(def, e);
  toolbar.hidden = false;
  selname.textContent = (e.locked ? '🔒 ' : '') + def.name;
  seldim.textContent = fmtCm(dims.w) + ' × ' + fmtCm(dims.d) + ' × ' + fmtCm(dims.h) + ' cm';
  const lockBtn = toolbar.querySelector('[data-act="lock"]');
  if (lockBtn) {
    lockBtn.classList.toggle('on', !!e.locked);
    lockBtn.setAttribute('aria-pressed', e.locked ? 'true' : 'false');
    lockBtn.title = e.locked ? '잠금 풀기 (지금은 이동 잠김)' : '위치 잠금';
  }
  tonesEl.hidden = !tonesOpen;
  sizepanel.hidden = !sizeOpen;
  if (tonesOpen) renderTones(e);
  if (sizeOpen) renderSizePanel(e);
}

function renderTones(entry) {
  tonesEl.innerHTML = '';
  TONES.forEach((t) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = entry.tone === t.id ? 'on' : '';
    b.innerHTML = '<i style="background:' + t.swatch + '"></i>' + t.name;
    b.onclick = () => setTone(t.id);
    tonesEl.appendChild(b);
  });
}

function renderSizePanel(entry) {
  const def = ITEM_BY_ID[entry.type];
  const dims = itemDims(def, entry);
  const rng = def.range || { w: [def.w * 0.7, def.w * 1.3], d: [def.d * 0.7, def.d * 1.3] };
  const presets = $('#sizePresets');
  presets.innerHTML = '';
  (def.sizes || []).forEach((s) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = s.label;
    b.className = Math.abs(dims.w - s.w) < 0.006 && Math.abs(dims.d - s.d) < 0.006 ? 'on' : '';
    b.onclick = () => {
      const e = findEntry(selectedUid);
      if (!e) return;
      pushUndo();
      e.w = s.w; e.d = s.d; if (s.h) e.h = s.h;
      clampEntry(e);
      const o = objects.get(e.uid);
      if (o) { itemLayer.remove(o.root); objects.delete(e.uid); addItemObject(e); }
      updateSelectionVisual(); renderSizePanel(e); updateToolbar(); save();
    };
    presets.appendChild(b);
  });
  const sw = $('#sizeW'), sd = $('#sizeD');
  sw.min = Math.round(rng.w[0] * 100);
  sw.max = MAX_SIZE * 100;
  sd.min = Math.round(rng.d[0] * 100);
  sd.max = MAX_SIZE * 100;
  sw.value = fmtCm(dims.w);
  sd.value = fmtCm(dims.d);
  $('#sizeWv').textContent = fmtCm(dims.w) + ' cm';
  $('#sizeDv').textContent = fmtCm(dims.d) + ' cm';
  sw.onpointerdown = () => pushUndo();
  sd.onpointerdown = () => pushUndo();
  sw.oninput = () => {
    $('#sizeWv').textContent = sw.value + ' cm';
    applySize(+sw.value / 100, (findEntry(selectedUid) || {}).d || dims.d);
  };
  sd.oninput = () => {
    $('#sizeDv').textContent = sd.value + ' cm';
    applySize((findEntry(selectedUid) || {}).w || dims.w, +sd.value / 100);
  };
}

toolbar.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  if (act === 'rot-45') rotateSelected(-Math.PI / 4);
  else if (act === 'rot+45') rotateSelected(Math.PI / 4);
  else if (act === 'mirror') mirrorSelected();
  else if (act === 'lock') toggleLock();
  else if (act === 'tone') { tonesOpen = !tonesOpen; sizeOpen = false; updateToolbar(); }
  else if (act === 'size') { sizeOpen = !sizeOpen; tonesOpen = false; updateToolbar(); }
  else if (act === 'dup') duplicateSelected();
  else if (act === 'del') deleteSelected();
  else if (act === 'close') deselect();
});

/* ── 미세 이동(5cm) ──
   자석/스냅 때문에 드래그로 원하는 자리에 안 놓일 때 쓰는 버튼.
   키보드 방향키와 같은 동작(←→ = x, ↑↓ = z, 한 번에 5cm).
   길게 누르면 계속 이동한다(undo는 누른 한 번만 쌓는다).
   clampEntry + refreshSupports를 거쳐 가구 위 아이템은 가장자리 밖으로
   밀리면 바닥으로 떨어진다. */
const NUDGE_STEP = 0.05;
function nudgeSelected(dx, dz) {
  if (!selectedUid) return;
  if (state.view === 'eye') return;
  if (isLockMode()) return;
  const e = findEntry(selectedUid);
  if (!e) return;
  if (e.locked) { toast('🔒 잠긴 가구예요 · 잠금을 풀고 이동하세요', '', null); return; }
  e.x += dx; e.z += dz;
  clampEntry(e);
  const o = objects.get(e.uid);
  if (o) o.root.position.set(e.x, ITEM_BY_ID[e.type].wall ? e.y : (e.y || 0), e.z);
  refreshSupports();
  updateSelectionVisual();
  save();
}
const nudgeHold = { timer: null, dx: 0, dz: 0 };
function nudgeStop() {
  if (nudgeHold.timer) { clearInterval(nudgeHold.timer); nudgeHold.timer = null; }
  nudgeHold.dx = 0; nudgeHold.dz = 0;
}
function nudgeStart(btn) {
  nudgeStop();
  if (!selectedUid || state.view === 'eye' || isLockMode()) return;
  const e = findEntry(selectedUid);
  if (!e) return;
  if (e.locked) { toast('🔒 잠긴 가구예요 · 잠금을 풀고 이동하세요', '', null); return; }
  const dir = btn.dataset.nudge;
  const dx = dir === 'left' ? -NUDGE_STEP : (dir === 'right' ? NUDGE_STEP : 0);
  const dz = dir === 'up' ? -NUDGE_STEP : (dir === 'down' ? NUDGE_STEP : 0);
  pushUndo();
  nudgeHold.dx = dx; nudgeHold.dz = dz;
  nudgeSelected(dx, dz);
  nudgeHold.timer = setInterval(() => nudgeSelected(nudgeHold.dx, nudgeHold.dz), 150);
}
$$('#toolbar [data-nudge]').forEach((b) => {
  b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); nudgeStart(b); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => b.addEventListener(t, nudgeStop));
});
window.addEventListener('blur', nudgeStop);

/* ══════════════ 카메라 뷰 ══════════════ */
const aspect = () => window.innerWidth / Math.max(1, window.innerHeight);

/* 화면에서 UI(패널·상단바)에 가리지 않는 영역 */
function freeRect() {
  const w = window.innerWidth, h = window.innerHeight;
  let l = 0, t = 0, r = w, b = h;
  if (w >= 980) {
    l = 418;
    t = 64;
  } else {
    t = 100;
    const panel = document.getElementById('panel');
    const ph = panel ? panel.getBoundingClientRect().height : h * 0.36;
    b = h - ph - 8;
  }
  return { l, t, r, b, w: Math.max(80, r - l), h: Math.max(80, b - t) };
}

const viewShift = { x: 0, y: 0 };
function computeShift() {
  const fr = freeRect();
  const w = window.innerWidth, h = window.innerHeight;
  viewShift.x = ((fr.l + fr.r) / 2 - w / 2) / (w / 2);
  viewShift.y = -((fr.t + fr.b) / 2 - h / 2) / (h / 2);
}
function applyProjection() {
  activeCamera().updateProjectionMatrix();
}

/* 카메라와 타깃을 함께 옮겨 장면을 화면의 빈 영역 가운데로 */
function shiftPosTgt(pos, tgt, up0, halfW, halfH) {
  const f = new THREE.Vector3().subVectors(tgt, pos).normalize();
  const r = new THREE.Vector3().crossVectors(f, up0).normalize();
  const u = new THREE.Vector3().crossVectors(r, f).normalize();
  const off = r.multiplyScalar(-viewShift.x * halfW).add(u.multiplyScalar(-viewShift.y * halfH));
  pos.add(off);
  tgt.add(off);
}

function activeCamera() { return state.view === '2d' ? orthoCam : camera; }

function areaFocus(areaId) {
  const a = AREAS.find((x) => x.id === areaId) || AREAS[0];
  return a.focus;
}

function areaCorners() {
  if (state.area === 'all') {
    const [x0, z0] = to3D(-0.05, HOUSE.D + 0.05);
    const [x1, z1] = to3D(HOUSE.W + 0.1, -0.05);
    return [x0, x1, z0, z1];
  }
  const room = ROOMS.find((r) => r.id === state.area) || ROOMS[4];
  const q = room.rects[0];
  const [x0, z0] = to3D(q[0], q[3]);
  const [x1, z1] = to3D(q[2], q[1]);
  return [x0, x1, z0, z1];
}

function projBounds(x0, x1, z0, z1) {
  const pts = [];
  [0, 2.35].forEach((y) => {
    [x0, x1].forEach((x) => [z0, z1].forEach((z) => pts.push(new THREE.Vector3(x, y, z))));
  });
  let minX = 9, maxX = -9, minY = 9, maxY = -9;
  pts.forEach((p) => {
    const v = p.clone().project(camera);
    minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
    minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
  });
  return { minX, maxX, minY, maxY };
}

function frameArea(baseDist, az, el) {
  const f = areaFocus(state.area);
  const [tx, tz] = to3D(f.X, f.Y);
  const fr = freeRect();
  const W = window.innerWidth, H = window.innerHeight;
  const free = {
    x0: (fr.l / W) * 2 - 1, x1: (fr.r / W) * 2 - 1,
    y0: 1 - (fr.b / H) * 2, y1: 1 - (fr.t / H) * 2,
  };
  const [x0, x1, z0, z1] = areaCorners();
  const up = new THREE.Vector3(0, 1, 0);
  let dist = baseDist;
  const pos = new THREE.Vector3();
  const tgt = new THREE.Vector3();
  for (let i = 0; i < 7; i += 1) {
    pos.set(tx + Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist + 0.3, tz + Math.cos(az) * Math.cos(el) * dist);
    tgt.set(tx, 0.7, tz);
    const halfH = Math.tan((camera.fov * Math.PI) / 360) * dist;
    const halfW = halfH * (W / H);
    shiftPosTgt(pos, tgt, up, halfW, halfH);
    camera.position.copy(pos);
    camera.lookAt(tgt);
    camera.updateMatrixWorld(true);
    const b = projBounds(x0, x1, z0, z1);
    const need = Math.max(
      (b.maxX - b.minX) / Math.max(0.001, free.x1 - free.x0),
      (b.maxY - b.minY) / Math.max(0.001, free.y1 - free.y0)
    );
    const offX = ((b.minX + b.maxX) / 2 - (free.x0 + free.x1) / 2) * halfW;
    const offY = ((b.minY + b.maxY) / 2 - (free.y0 + free.y1) / 2) * halfH;
    const fwd = new THREE.Vector3().subVectors(tgt, pos).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, up).normalize();
    const upv = new THREE.Vector3().crossVectors(right, fwd).normalize();
    if (need > 0.96) { dist *= need * 1.04; continue; }
    pos.addScaledVector(right, offX).addScaledVector(upv, offY);
    tgt.addScaledVector(right, offX).addScaledVector(upv, offY);
    if (Math.abs(offX) < 0.02 && Math.abs(offY) < 0.02) break;
  }
  return { pos, tgt, dist };
}

function view3D(instant) {
  const f = areaFocus(state.area);
  const aspectV = aspect();
  const vFov = (camera.fov * Math.PI) / 180;
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspectV);
  const base = Math.max(3.0, (f.r * (f.pad || 1.1)) / Math.sin(Math.min(vFov, hFov) / 2));
  const az = 0.62, el = 0.94;
  const out = frameArea(base, az, el);
  const d = out.dist;
  controls.minDistance = Math.max(1.2, d * 0.2);
  controls.maxDistance = Math.max(16, d * 2.2);
  controls.minPolarAngle = 0.08;
  controls.maxPolarAngle = Math.PI * 0.492;
  movePersp(out.pos, out.tgt, instant);
}

function resetView() {
  if (state.view === '2d') { fitOrtho(); return; }
  if (state.view === 'eye') viewEye(false); else view3D(false);
}

function viewEye(instant) {
  const a = state.area === 'all' ? 'living' : state.area;
  const room = ROOMS.find((r) => r.id === a) || ROOMS[4];
  const q = room.rects[0];
  camera.fov = 64;
  camera.updateProjectionMatrix();
  const corners = [
    [q[0] + 0.5, q[1] + 0.5, q[2] - 0.5, q[3] - 0.5],
    [q[2] - 0.5, q[1] + 0.5, q[0] + 0.5, q[3] - 0.5],
    [q[0] + 0.5, q[3] - 0.5, q[2] - 0.5, q[1] + 0.5],
    [q[2] - 0.5, q[3] - 0.5, q[0] + 0.5, q[1] + 0.5],
  ];
  const inRoom = state.items.filter((it) => {
    const [X, Y] = toPlan(it.x, it.z);
    return X > q[0] && X < q[2] && Y > q[1] && Y < q[3];
  });
  let best = corners[0], bestScore = -1;
  corners.forEach((c) => {
    let m = 99;
    inRoom.forEach((it) => {
      const [X, Y] = toPlan(it.x, it.z);
      m = Math.min(m, Math.hypot(X - c[0], Y - c[1]));
    });
    if (m > bestScore) { bestScore = m; best = c; }
  });
  const [cx, cz] = to3D(best[0], best[1]);
  const [tx, tz] = to3D((q[0] + q[2]) / 2, (q[1] + q[3]) / 2);
  const pos = new THREE.Vector3(cx, 1.58, cz);
  const tgt = new THREE.Vector3(tx, 0.95, tz);
  const dEye = pos.distanceTo(tgt);
  const halfHE = Math.tan((camera.fov * Math.PI) / 360) * dEye;
  computeShift();
  shiftPosTgt(pos, tgt, new THREE.Vector3(0, 1, 0), halfHE * (window.innerWidth / window.innerHeight), halfHE);
  controls.minDistance = 0.4;
  controls.maxDistance = 12;
  controls.minPolarAngle = Math.PI * 0.30;
  controls.maxPolarAngle = Math.PI * 0.62;
  movePersp(pos, tgt, instant);
}

let tween = null;
function movePersp(pos, tgt, instant) {
  if (instant) {
    camera.position.copy(pos);
    controls.target.copy(tgt);
    controls.update();
    tween = null;
    return;
  }
  tween = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: tgt };
}
function tickTween(dt) {
  if (!tween) return;
  tween.t = Math.min(1, tween.t + dt * 2.2);
  const k = 1 - Math.pow(1 - tween.t, 3);
  camera.position.lerpVectors(tween.p0, tween.p1, k);
  controls.target.lerpVectors(tween.t0, tween.t1, k);
  if (tween.t >= 1) tween = null;
}

function fitOrtho() {
  planRoll = 0;
  const a = aspect();
  const fr = freeRect();
  const W = window.innerWidth, H = window.innerHeight;
  const halfH = Math.max(HOUSE.D * 0.56 * (H / fr.h), HOUSE.W * 0.56 * (H / fr.w));
  orthoCam.left = -halfH * a;
  orthoCam.right = halfH * a;
  orthoCam.top = halfH;
  orthoCam.bottom = -halfH;
  orthoCam.zoom = 1;
  orthoCam.up.set(0, 0, -1);
  const pos = new THREE.Vector3(0, 30, 0.001);
  const tgt = new THREE.Vector3(0, 0, 0);
  const fitHalfW = (orthoCam.right - orthoCam.left) / 2;
  const fitHalfH = (orthoCam.top - orthoCam.bottom) / 2;
  shiftPosTgt(pos, tgt, new THREE.Vector3(0, 0, -1), fitHalfW, fitHalfH);
  orthoCam.position.copy(pos);
  orthoCam.lookAt(tgt);
  orthoCam.updateProjectionMatrix();
  controls2D.target.copy(tgt);
  controls2D.update();
}

function setView(mode, instant) {
  state.view = mode;
  if (mode === 'eye') { deselect(); clearSnapGuides(); }
  /* 2D 도면에서는 빛을 머리 위에서 비춰 그림자가 도면을 가리지 않게 */
  if (mode === '2d') key.position.set(0.15, 22, 0.3);
  else key.position.set(7, 13, 9);
  $$('#viewbar [data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === mode));
  const is2d = mode === '2d';
  controls.enabled = !is2d;
  controls2D.enabled = is2d;
  if (mode !== 'eye' && camera.fov !== 42) { camera.fov = 42; camera.updateProjectionMatrix(); }
  const wantFull = mode === 'eye';
  const wantEye = mode === 'eye';
  const wantAlpha = wallAlphaFor(mode);
  if (wantFull !== tempFullWalls || wantEye !== houseEye || wantAlpha !== houseAlpha) {
    tempFullWalls = wantFull;
    rebuildHouse();
  }
  const panelEl = document.getElementById('panel');
  const panelGone = panelEl.classList.contains('gone');
  if (mode === 'eye') {
    if (!panelGone) {
      panelEl.dataset.prevCollapsed = panelEl.classList.contains('collapsed') ? '1' : '';
      panelEl.classList.add('collapsed');
      document.getElementById('panelToggle').textContent = '숨기기 ⌄';
    }
  } else if (panelEl.dataset.prevCollapsed !== undefined) {
    if (panelEl.dataset.prevCollapsed !== '1') panelEl.classList.remove('collapsed');
    document.getElementById('panelToggle').textContent = '숨기기 ⌄';
    delete panelEl.dataset.prevCollapsed;
  }
  if (is2d) {
    fitOrtho();
    tween = null;
    if (tapePts.length) clearTape();
  } else if (mode === 'eye') {
    viewEye(instant);
  } else {
    view3D(instant);
  }
  computeShift();
  applyProjection();
  save();
}

function focusArea(id) {
  state.area = id;
  $$('#areaTabs button').forEach((b) => b.classList.toggle('on', b.dataset.area === id));
  if (state.view === '2d') {
    // 2D에서는 해당 구역으로 확대
    const f = areaFocus(id);
    const [tx, tz] = to3D(f.X, f.Y);
    const a = aspect();
    const halfH = Math.max(f.r * 1.25, (f.r * 1.25) / a);
    orthoCam.left = -halfH * a;
    orthoCam.right = halfH * a;
    orthoCam.top = halfH;
    orthoCam.bottom = -halfH;
    orthoCam.up.set(0, 0, -1);
    const pos2 = new THREE.Vector3(tx, 30, tz);
    const tgt2 = new THREE.Vector3(tx, 0, tz);
    const hw2 = (orthoCam.right - orthoCam.left) / 2;
    const hh2 = (orthoCam.top - orthoCam.bottom) / 2;
    computeShift();
    shiftPosTgt(pos2, tgt2, new THREE.Vector3(0, 0, -1), hw2, hh2);
    orthoCam.position.copy(pos2);
    orthoCam.lookAt(tgt2);
    orthoCam.updateProjectionMatrix();
    controls2D.target.copy(tgt2);
    controls2D.update();
  } else if (state.view === 'eye') {
    viewEye(false);
  } else {
    view3D(false);
  }
  save();
}

$$('#areaTabs button').forEach((b) => { b.onclick = () => focusArea(b.dataset.area); });
$$('#viewbar [data-view]').forEach((b) => { b.onclick = () => setView(b.dataset.view, false); });
$('#btnResetView').onclick = () => resetView();
$$('#modeSeg button').forEach((b) => { b.onclick = () => setMode(b.dataset.mode); });

/* ══════════════ 한 손 카메라 패드 — 상하좌우 이동·회전 ══════════════ */
var planRoll = 0;
const padHold = { x: 0, y: 0, rot: 0, timer: null };

function camPan(dx, dy) {
  const cam = activeCamera();
  const ctl = state.view === '2d' ? controls2D : controls;
  cam.updateMatrixWorld();
  const dist = cam.position.distanceTo(ctl.target);
  const k = state.view === '2d'
    ? ((orthoCam.top - orthoCam.bottom) / Math.max(0.5, orthoCam.zoom)) * 0.05
    : Math.max(0.1, dist * 0.05);
  const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
  /* ◀를 누르면 카메라가 왼쪽으로 → 화면 속 집은 오른쪽으로 밀린다 */
  const move = new THREE.Vector3().addScaledVector(right, dx * k).addScaledVector(up, dy * k);
  cam.position.add(move);
  ctl.target.add(move);
  ctl.update();
}
function applyPlanRoll() {
  const t = controls2D.target;
  orthoCam.up.set(Math.sin(planRoll), 0, -Math.cos(planRoll));
  orthoCam.position.set(t.x, 30, t.z + 0.001);
  orthoCam.lookAt(t);
  controls2D.update();
}
function camRotate(dir) {
  if (state.view === '2d') {
    /* 2D 도면: ⟳(오른쪽) = 도면이 화면에서 시계방향으로 돌아간다 */
    planRoll = (planRoll - dir * (Math.PI / 8)) % (Math.PI * 2);
    applyPlanRoll();
    return;
  }
  const cam = activeCamera();
  tween = null;
  const off = cam.position.clone().sub(controls.target);
  const r = Math.hypot(off.x, off.z) || 0.001;
  const a = Math.atan2(off.x, off.z) + dir * 0.045;
  off.x = Math.sin(a) * r;
  off.z = Math.cos(a) * r;
  cam.position.copy(controls.target).add(off);
  cam.lookAt(controls.target);
  controls.update();
}
function padStep(mul) {
  if (padHold.x || padHold.y) camPan(padHold.x * mul, padHold.y * mul);
  /* 2D는 탭할 때만 22.5°씩, 3D·아이레벨은 길게 누를 때만 계속 돌린다 */
  if (padHold.rot && (mul >= 1 || state.view !== '2d')) camRotate(padHold.rot * (mul < 1 ? 1.6 : 1));
}
function padStop() {
  if (padHold.timer) { clearInterval(padHold.timer); padHold.timer = null; }
  padHold.x = 0; padHold.y = 0; padHold.rot = 0;
}
function padStart(btn) {
  padStop();
  const pan = btn.dataset.pan;
  padHold.x = pan === 'left' ? -1 : (pan === 'right' ? 1 : 0);
  padHold.y = pan === 'up' ? 1 : (pan === 'down' ? -1 : 0);
  padHold.rot = Number(btn.dataset.rot) || 0;
  padStep(1);             /* 짧게 탭해도 한 칸씩 움직이게 */
  padHold.timer = setInterval(() => padStep(0.42), 60);   /* 길게 누르면 부드럽게 계속 */
}
$$('#campad button').forEach((b) => {
  if (b.dataset.cam === 'reset') { b.onclick = () => resetView(); return; }
  b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); padStart(b); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => b.addEventListener(t, padStop));
});
window.addEventListener('blur', padStop);

/* ══════════════ 자석(스냅) — 벽·다른 가구 옆면에 딱 붙기 ══════════════ */
const snapGroup = new THREE.Group();
scene.add(snapGroup);
const snapLineMat = new THREE.LineBasicMaterial({
  color: 0x4f9c7b, transparent: true, opacity: 0.92, depthTest: false,
});

function clearSnapGuides() {
  while (snapGroup.children.length) {
    const c = snapGroup.children.pop();
    if (c.geometry) c.geometry.dispose();
    snapGroup.remove(c);
  }
}

/* 평면 좌표 두 점을 바닥 위 가이드 선으로 */
function addSnapGuide(X1, Y1, X2, Y2) {
  const [x1, z1] = to3D(X1, Y1);
  const [x2, z2] = to3D(X2, Y2);
  if (Math.hypot(x2 - x1, z2 - z1) < 0.02) return;
  const g = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(x1, 0.06, z1), new THREE.Vector3(x2, 0.06, z2),
  ]);
  const line = new THREE.Line(g, snapLineMat);
  line.renderOrder = 18;
  snapGroup.add(line);
}

/* 벽걸이 가구가 붙은 벽면을 가구 높이에 가이드로 */
function addWallGuide(entry, f) {
  const def = ITEM_BY_ID[entry.type];
  if (!def) return;
  const half = (entry.w || def.w) / 2;
  const [X, Y] = toPlan(entry.x, entry.z);
  const a = f.horiz ? X : Y;
  const y = entry.y || 0;
  let p1, p2;
  if (f.horiz) { p1 = to3D(a - half, f.face); p2 = to3D(a + half, f.face); }
  else { p1 = to3D(f.face, a - half); p2 = to3D(f.face, a + half); }
  const g = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(p1[0], y, p1[1]), new THREE.Vector3(p2[0], y, p2[1]),
  ]);
  const line = new THREE.Line(g, snapLineMat);
  line.renderOrder = 18;
  snapGroup.add(line);
}

/* 움직이는 가구를 평면 좌표 (X,Y)에 놓을 때, 방 경계·다른 가구 AABB에 맞춰 당긴다.
   · 방 경계는 clamp 가능 범위(벽면) 안에서만, 다른 가구는 실제 모서리 기준
   · 회전된 가구는 AABB(halfExtents) 기준이라 45°도 자연스럽게 붙는다 */
function magnetSnap(entry, X, Y) {
  const def = ITEM_BY_ID[entry.type];
  const he = halfExtents(def, entry);
  const [wx, wz] = to3D(X, Y);
  const hit = roomHit(wx, wz) || nearestRoom(wx, wz);
  const rect = hit ? hit.rect : null;

  let minX = X, maxX = X, minY = Y, maxY = Y;
  const candX = [], candY = [];
  if (rect) {
    minX = rect[0] + he.hx + 0.04;
    maxX = rect[2] - he.hx - 0.04;
    minY = rect[1] + he.hz + 0.04;
    maxY = rect[3] - he.hz - 0.04;
    if (minX > maxX) {       // 방보다 큰 가구 → 가운데
      const c = (rect[0] + rect[2]) / 2;
      minX = c; maxX = c;
    }
    if (minY > maxY) {
      const c = (rect[1] + rect[3]) / 2;
      minY = c; maxY = c;
    }
    candX.push({ v: minX, wall: 'w' }, { v: maxX, wall: 'e' });
    candY.push({ v: minY, wall: 'n' }, { v: maxY, wall: 's' });
  }

  state.items.forEach((o) => {
    if (o.uid === entry.uid) return;
    const od = ITEM_BY_ID[o.type];
    if (!od || od.wall) return;
    const [oX, oY] = toPlan(o.x, o.z);
    const oh = halfExtents(od, o);
    const gapY = Math.max(oY - oh.hz, Y - he.hz) - Math.min(oY + oh.hz, Y + he.hz);
    const gapX = Math.max(oX - oh.hx, X - he.hx) - Math.min(oX + oh.hx, X + he.hx);
    if (gapY <= 0.34) {
      candX.push({ v: oX + oh.hx + he.hx, other: o, side: 'e' });
      candX.push({ v: oX - oh.hx - he.hx, other: o, side: 'w' });
    }
    if (gapX <= 0.34) {
      candY.push({ v: oY + oh.hz + he.hz, other: o, side: 's' });
      candY.push({ v: oY - oh.hz - he.hz, other: o, side: 'n' });
    }
  });

  X = Math.max(minX, Math.min(maxX, X));
  Y = Math.max(minY, Math.min(maxY, Y));

  let bx = null, by = null;
  candX.forEach((c) => {
    if (c.v < minX - 1e-6 || c.v > maxX + 1e-6) return;
    const d = Math.abs(c.v - X);
    if (d <= SNAP_DIST && (!bx || d < bx.d)) bx = { c, d, v: c.v };
  });
  candY.forEach((c) => {
    if (c.v < minY - 1e-6 || c.v > maxY + 1e-6) return;
    const d = Math.abs(c.v - Y);
    if (d <= SNAP_DIST && (!by || d < by.d)) by = { c, d, v: c.v };
  });
  if (bx) X = bx.v;
  if (by) Y = by.v;

  /* 스냅 가이드 선 */
  if (bx) {
    const c = bx.c;
    if (c.other) {
      const [oX, oY] = toPlan(c.other.x, c.other.z);
      const oh = halfExtents(ITEM_BY_ID[c.other.type], c.other);
      const y0 = Math.max(Y - he.hz, oY - oh.hz);
      const y1 = Math.min(Y + he.hz, oY + oh.hz);
      const cx = c.side === 'e' ? oX + oh.hx : oX - oh.hx;
      addSnapGuide(cx, y0, cx, y1);
    } else if (rect) {
      const cx = c.wall === 'w' ? rect[0] + 0.02 : rect[2] - 0.02;
      addSnapGuide(cx, Y - he.hz, cx, Y + he.hz);
    }
  }
  if (by) {
    const c = by.c;
    if (c.other) {
      const [oX, oY] = toPlan(c.other.x, c.other.z);
      const oh = halfExtents(ITEM_BY_ID[c.other.type], c.other);
      const x0 = Math.max(X - he.hx, oX - oh.hx);
      const x1 = Math.min(X + he.hx, oX + oh.hx);
      const cy = c.side === 's' ? oY + oh.hz : oY - oh.hz;
      addSnapGuide(x0, cy, x1, cy);
    } else if (rect) {
      const cy = c.wall === 'n' ? rect[1] + 0.02 : rect[3] - 0.02;
      addSnapGuide(X - he.hx, cy, X + he.hx, cy);
    }
  }
  return { X, Y, snapped: !!(bx || by) };
}

/* ══════════════ 줄자 ══════════════ */
let tapeMode = false;
let tapePts = [];
const tapeGroup = new THREE.Group();
scene.add(tapeGroup);
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function setPointer(ev) {
  const r = renderer.domElement.getBoundingClientRect();
  pointer.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
  pointer.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
}

function setTape(on) {
  tapeMode = on;
  $('#btnTape').classList.toggle('on', on);
  $('#tapemeter').hidden = !on;
  if (!on) clearTape();
}

function clearTape() {
  tapePts = [];
  while (tapeGroup.children.length) {
    const c = tapeGroup.children.pop();
    if (c.geometry) c.geometry.dispose();
    if (c.material) { if (c.material.map) c.material.map.dispose(); c.material.dispose(); }
    tapeGroup.remove(c);
  }
}

function tapeLabel(text, pos) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 160;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 512, 160);
  x.fillStyle = 'rgba(51,47,40,.92)';
  const w = 320, h = 100, rx = 22;
  x.beginPath();
  x.moveTo(96 + rx, 24);
  x.arcTo(96 + w, 24, 96 + w, 24 + h, rx);
  x.arcTo(96 + w, 24 + h, 96, 24 + h, rx);
  x.arcTo(96, 24 + h, 96, 24, rx);
  x.arcTo(96, 24, 96 + w, 24, rx);
  x.closePath(); x.fill();
  x.font = '700 54px "Pretendard Variable","Noto Sans KR",sans-serif';
  x.fillStyle = '#fff8ec';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, 96 + w / 2, 24 + h / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(1.35, 0.42, 1);
  sp.position.copy(pos);
  sp.position.y += 0.26;
  sp.renderOrder = 20;
  tapeGroup.add(sp);
}

function addTapePoint(p) {
  tapePts.push(p.clone());
  if (tapePts.length === 1) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xe4798f }));
    dot.position.copy(p);
    dot.position.y += 0.03;
    tapeGroup.add(dot);
    return;
  }
  const a = tapePts[0], b = tapePts[1];
  const geo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(a.x, 0.035, a.z), new THREE.Vector3(b.x, 0.035, b.z),
  ]);
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xe4798f, depthTest: false }));
  line.renderOrder = 19;
  tapeGroup.add(line);
  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xe4798f }));
  b2.position.copy(b);
  b2.position.y += 0.03;
  tapeGroup.add(b2);
  const dist = Math.hypot(a.x - b.x, a.z - b.z);
  tapeLabel(Math.round(dist * 100) + ' cm', new THREE.Vector3((a.x + b.x) / 2, 0.05, (a.z + b.z) / 2));
  tapePts = [];
}
$('#btnTape').onclick = () => setTape(!tapeMode);
$('#tapeClear').onclick = () => clearTape();

/* ══════════════ 조작 ══════════════ */
let drag = null;

function pickItem() {
  raycaster.setFromCamera(pointer, activeCamera());
  const roots = [];
  objects.forEach((o) => roots.push(o.root));
  const hits = raycaster.intersectObjects(roots, true);
  for (let i = 0; i < hits.length; i += 1) {
    const u = hits[i].object.userData.uid;
    if (u) return u;
  }
  return null;
}

function groundPoint() {
  raycaster.setFromCamera(pointer, activeCamera());
  const p = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(groundPlane, p)) return p;
  return null;
}

renderer.domElement.addEventListener('pointerdown', (ev) => {
  if (ev.button !== undefined && ev.button !== 0) return;
  setPointer(ev);
  if (tapeMode) {
    const p = groundPoint();
    if (p) addTapePoint(p);
    return;
  }
  /* 아이레벨 — 짧게 탭하면 앞쪽으로 한 걸음, 끌면 둘러보기(회전) */
  if (state.view === 'eye') {
    if (selectedUid) deselect();
    beginEyeTap(ev);
    return;
  }
  /* 보기(잠김) 모드 — 가구 선택·이동·편집을 받지 않는다 */
  if (isLockMode()) {
    if (selectedUid) deselect();
    return;
  }
  const hitUid = pickItem();
  if (!hitUid) {
    if (selectedUid) deselect();
    return;
  }
  const entry = findEntry(hitUid);
  if (!entry) return;
  const def = ITEM_BY_ID[entry.type];
  select(hitUid);
  if (entry.locked) {
    toast('🔒 잠긴 가구예요 · 잠금을 풀고 이동하세요', '', null);
    return;
  }
  if (state.view === '2d') controls2D.enabled = false; else controls.enabled = false;
  const plane = groundPlane;
  raycaster.setFromCamera(pointer, activeCamera());
  const p = new THREE.Vector3();
  raycaster.ray.intersectPlane(plane, p);
  const home = roomHit(entry.x, entry.z) || nearestRoom(entry.x, entry.z);
  drag = {
    uid: hitUid, mode: def.wall ? 'wall' : 'floor',
    roomId: home ? home.room.id : null,
    offset: p ? new THREE.Vector3(entry.x - p.x, (entry.y || 0) - p.y, entry.z - p.z) : new THREE.Vector3(),
    moved: false, snap: snapshotItems(),
  };
  renderer.domElement.style.cursor = 'grabbing';
});

function onPointerMove(ev) {
  moveEyeTap(ev);
  if (drag) {
    setPointer(ev);
    raycaster.setFromCamera(pointer, activeCamera());
    const entry = findEntry(drag.uid);
    if (!entry) return;
    const def = ITEM_BY_ID[entry.type];
    const p = new THREE.Vector3();
    if (drag.mode === 'floor') {
      if (!raycaster.ray.intersectPlane(groundPlane, p)) return;
      let nx = p.x + drag.offset.x, nz = p.z + drag.offset.z;
      if (state.snap) { nx = Math.round(nx / 0.1) * 0.1; nz = Math.round(nz / 0.1) * 0.1; }
      /* 벽면·다른 가구 옆면에 자석처럼 딱 붙기 */
      const [pX, pY] = toPlan(nx, nz);
      clearSnapGuides();
      const sn = magnetSnap(entry, pX, pY);
      const [sx, sz] = to3D(sn.X, sn.Y);
      entry.x = sx; entry.z = sz;
      clampEntry(entry);
      const o = objects.get(drag.uid);
      if (o) o.root.position.set(entry.x, entry.y || 0, entry.z);
      refreshSupports();
    } else {
      // 벽걸이: 바닥 평면(XZ)을 따라 끌고, 지금 방의 실제 벽면 중 가장 가까운 벽에 스냅
      if (!raycaster.ray.intersectPlane(groundPlane, p)) return;
      const [pX, pY] = toPlan(p.x, p.z);
      const hitRoom = roomHit(p.x, p.z) || nearestRoom(p.x, p.z);
      const ids = [];
      if (drag.roomId) ids.push(drag.roomId);
      if (hitRoom && hitRoom.room.id !== drag.roomId) ids.push(hitRoom.room.id);
      let best = null;
      ids.forEach((id) => {
        const r = ROOMS.find((x) => x.id === id);
        const f = nearestFace(roomFaces(r), pX, pY);
        if (f && (!best || f.d < best.d)) best = f;
      });
      clearSnapGuides();
      if (best) {
        placeOnFace(entry, best.f, best.along);
        addWallGuide(entry, best.f);
      } else {
        const alongX = Math.abs(Math.cos(entry.rot)) > 0.5;
        if (alongX) {
          let nx = p.x + drag.offset.x;
          if (state.snap) nx = Math.round(nx / 0.1) * 0.1;
          entry.x = nx;
        } else {
          let nz = p.z + drag.offset.z;
          if (state.snap) nz = Math.round(nz / 0.1) * 0.1;
          entry.z = nz;
        }
        clampEntry(entry);
      }
      const o = objects.get(drag.uid);
      if (o) o.root.position.set(entry.x, entry.y, entry.z);
    }
    drag.moved = true;
    updateSelectionVisual();
    return;
  }
  if (ev.pointerType === 'mouse') {
    setPointer(ev);
    renderer.domElement.style.cursor = tapeMode ? 'crosshair' : (pickItem() ? 'grab' : 'default');
  }
}
window.addEventListener('pointermove', onPointerMove);

function onPointerUp(ev) {
  endEyeTap(ev);
  if (drag) {
    clearSnapGuides();
    if (drag.moved) { clampEntry(findEntry(drag.uid) || {}); refreshSupports(); save(); pushUndo(drag.snap); }
    drag = null;
    controls.enabled = state.view !== '2d';
    controls2D.enabled = state.view === '2d';
    renderer.domElement.style.cursor = 'default';
  }
}
window.addEventListener('pointerup', onPointerUp);
window.addEventListener('pointercancel', onPointerUp);

/* ══════════════ UI: 카탈로그 ══════════════ */
const grid = $('#grid');
let curCat = 'all';
const thumbs = {};

function thumbHTML(def) {
  if (thumbs[def.id]) return '<img src="' + thumbs[def.id] + '" alt="">';
  return '<span class="em">' + def.emoji + '</span>';
}

function renderGrid() {
  grid.innerHTML = '';
  CATALOG.filter((c) => curCat === 'all' || c.cat === curCat).forEach((def) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'card';
    b.dataset.type = def.id;
    b.innerHTML = '<span class="thumb">' + thumbHTML(def) + '</span><span class="nm">' + def.name + '</span>' +
      '<span class="dim">' + fmtCm(def.w) + '×' + fmtCm(def.d) + '</span>';
    b.onclick = () => placeItem(def.id);
    grid.appendChild(b);
  });
}

$$('#cats [data-cat]').forEach((b) => {
  b.onclick = () => {
    curCat = b.dataset.cat;
    $$('#cats [data-cat]').forEach((x) => x.classList.toggle('on', x === b));
    renderGrid();
  };
});
/* 하단 패널 전체(저장 바 + 카테고리 + 카탈로그) 숨기기 / 보이기 */
function setPanelHidden(hidden) {
  const p = $('#panel');
  p.classList.toggle('gone', hidden);
  p.classList.remove('collapsed');
  document.body.classList.toggle('panel-gone', hidden);
  $('#panelShow').hidden = !hidden;
  $('#panelToggle').textContent = '숨기기 ⌄';
  setTimeout(() => {
    computeShift();
    if (state.view === '2d') fitOrtho();
    else if (state.view === 'eye') viewEye(false);
    else view3D(false);
    applyProjection();
  }, 80);
}
$('#panelToggle').onclick = () => setPanelHidden(true);
$('#panelShow').onclick = () => setPanelHidden(false);

function generateThumbnails() {
  let tr;
  try {
    tr = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch (e) { return; }
  tr.setSize(160, 160);
  tr.setPixelRatio(1);
  tr.outputColorSpace = THREE.SRGBColorSpace;
  tr.toneMapping = THREE.ACESFilmicToneMapping;
  tr.toneMappingExposure = 1.15;
  const ts = new THREE.Scene();
  ts.add(new THREE.HemisphereLight(0xfff8ee, 0xd9cdbb, 1.5));
  const dl = new THREE.DirectionalLight(0xffffff, 1.9);
  dl.position.set(3, 5, 4);
  ts.add(dl);
  const dl2 = new THREE.DirectionalLight(0xffffff, 0.7);
  dl2.position.set(-4, 2, -3);
  ts.add(dl2);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 60);
  CATALOG.forEach((def) => {
    try {
      const g = buildModel(def.id, 'natural', {
        w: def.w, d: def.d, h: def.h, screenTex: SCREEN, frameTex: frameTexture(POSES[0]),
      });
      ts.add(g);
      const box = new THREE.Box3().setFromObject(g);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const radius = Math.max(size.x, size.y, size.z) * 0.5;
      const dist = radius / Math.tan((cam.fov * Math.PI / 180) / 2) * 1.5;
      cam.position.set(center.x + dist * 0.85, center.y + dist * 0.6, center.z + dist * 1.05);
      cam.lookAt(center);
      tr.render(ts, cam);
      thumbs[def.id] = tr.domElement.toDataURL('image/png');
      ts.remove(g);
    } catch (e) { /* 이모지 유지 */ }
  });
  tr.dispose();
  if (tr.forceContextLoss) tr.forceContextLoss();
}

/* ══════════════ UI: 설정 ══════════════ */
function syncSettings() {
  $$('#wallChips button').forEach((b) => b.classList.toggle('on', b.dataset.wall === state.wallMode));
  $('#snapSwitch').checked = !!state.snap;
  $('#btnSnap').classList.toggle('on', !!state.snap);
}

$('#btnSnap').onclick = () => {
  state.snap = !state.snap;
  syncSettings();
  save();
  toast(state.snap ? '격자 스냅 켜짐 (10cm)' : '격자 스냅 꺼짐', '', null);
};
$('#snapSwitch').onchange = (e) => { state.snap = e.target.checked; syncSettings(); save(); };
$$('#wallChips button').forEach((b) => {
  b.onclick = () => {
    state.wallMode = b.dataset.wall;
    syncSettings();
    rebuildHouse();
    rebuildItems();
    if (state.view === '2d') fitOrtho(); else if (state.view === 'eye') viewEye(false); else view3D(false);
    save();
    toast(state.wallMode === 'full' ? '벽을 실제 높이(2.4m)로 세웠어요' : '단면 보기로 바꿨어요', '', null);
  };
});

$('#btnSettings').onclick = () => { syncSettings(); $('#settings').hidden = false; };
$('#closeSettings').onclick = () => { $('#settings').hidden = true; };
$('#settings').addEventListener('click', (e) => { if (e.target.id === 'settings') $('#settings').hidden = true; });
$('#btnClear').onclick = () => {
  pushUndo();
  state.items = [];
  rebuildItems();
  $('#settings').hidden = true;
  save();
  toast('가구를 모두 치웠어요', '되돌리기', undo);
};

/* ══════════════ 이전 페이지 · 저장화면 ══════════════ */
/* 「이전 페이지 가기(저장 안 함)」 — 지금 화면 상태를 저장하지 않고 나간다 */
function goBackNoSave(ev) {
  if (ev) ev.preventDefault();
  leaving = true;
  clearTimeout(saveTimer);
  if (layoutSync && layoutSync.cancelPending) layoutSync.cancelPending();
  deselect();
  window.location.href = BACK_HREF;
}

function defaultLayoutName() {
  const d = new Date();
  const wd = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + wd + '요일 ' + hh + ':' + mm + ' 배치';
}

function openSaveModal() {
  const input = $('#saveName');
  input.value = defaultLayoutName();
  $('#saveNote').textContent = (layoutSync.status === 'on')
    ? '저장하면 두 폰에서 「저장화면 불러오기」로 다시 불러올 수 있어요.'
    : '지금은 연결이 없어 이 폰에 저장돼요. 두 폰이 연결되면 저장 목록도 함께 맞춰집니다.';
  $('#saveModal').hidden = false;
  setTimeout(() => { try { input.focus(); input.select(); } catch (e) { /* ignore */ } }, 60);
}

function saveToLocalList(name) {
  const arr = readLocalSaved();
  arr.unshift({ id: 'l' + Date.now().toString(36), name, at: Date.now(), items: packItems(), local: true });
  writeLocalSaved(arr);
}

async function confirmSaveLayout() {
  const name = ($('#saveName').value || '').trim().slice(0, 40) || defaultLayoutName();
  $('#saveModal').hidden = true;
  let done = false;
  if (layoutSync.ready && layoutSync.status !== 'fail') {
    try {
      await layoutSync.saveAs(name);
      done = true;
    } catch (e) {
      console.warn('[tosil-room] 저장 실패', e && e.message);
    }
  }
  if (!done) {
    saveToLocalList(name);
    toast('이 폰에 저장했어요 — ' + name, '', null);
  } else {
    toast('「' + name + '」 저장했어요', '', null);
  }
  renderSavedList();
}

function savedEntries() {
  const remote = layoutSync.list().map((r) => ({ id: r.id, name: r.name, at: r.at, items: r.items }));
  const local = readLocalSaved()
    .filter((l) => !remote.some((r) => r.id === l.id))
    .map((l) => ({ id: l.id, name: l.name, at: l.at, items: l.items, local: true }));
  return remote.concat(local).sort((a, b) => (b.at || 0) - (a.at || 0));
}

function fmtWhen(at) {
  if (!at) return '';
  const d = new Date(at);
  return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

function applySavedLayout(rec) {
  if (eyeReadOnly()) return;
  pushUndo();
  state.items = unpackItems(rec.items);
  normalizeAll();
  rebuildItems();
  $('#savedModal').hidden = true;
  save();
  toast('「' + rec.name + '」을 불러왔어요', '되돌리기', undo);
}

function deleteSavedLayout(rec) {
  if (!window.confirm('「' + rec.name + '」 저장화면을 지울까요? 지우면 되돌릴 수 없어요.')) return;
  if (rec.local) {
    writeLocalSaved(readLocalSaved().filter((l) => l.id !== rec.id));
    renderSavedList();
    toast('이 폰의 저장화면을 지웠어요', '', null);
    return;
  }
  layoutSync.remove(rec.id).then(() => {
    toast('저장화면을 지웠어요', '', null);
    renderSavedList();
  }).catch(() => {
    toast('지우지 못했어요 — 연결을 확인해 주세요', '', null);
  });
}

function renderSavedList() {
  const listEl = $('#savedList');
  const emptyEl = $('#savedEmpty');
  if (!listEl) return;
  const rows = savedEntries();
  listEl.innerHTML = '';
  emptyEl.hidden = rows.length > 0;
  rows.forEach((rec) => {
    const li = document.createElement('li');
    li.className = 'saveditem';
    const n = (rec.items || []).length;
    li.innerHTML = '<div class="si-main"><b></b><small>' + fmtWhen(rec.at) + ' · 가구 ' + n + '개'
      + (rec.local ? ' · 이 폰' : '') + '</small><div class="si-acts"></div></div>';
    li.querySelector('b').textContent = rec.name;
    const acts = li.querySelector('.si-acts');
    const load = document.createElement('button');
    load.type = 'button';
    load.className = 'si-load';
    load.textContent = '불러오기';
    load.onclick = () => applySavedLayout(rec);
    const tagB = document.createElement('button');
    tagB.type = 'button';
    tagB.className = 'si-tag' + (compare.before && compare.before.id === rec.id ? ' on' : '');
    tagB.textContent = '변경전';
    tagB.title = '이 배치를 변경 전으로 지정';
    tagB.onclick = () => setSlot('before', rec);
    const tagA = document.createElement('button');
    tagA.type = 'button';
    tagA.className = 'si-tag' + (compare.after && compare.after.id === rec.id ? ' on' : '');
    tagA.textContent = '변경후';
    tagA.title = '이 배치를 변경 후로 지정';
    tagA.onclick = () => setSlot('after', rec);
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'si-del';
    del.setAttribute('aria-label', rec.name + ' 지우기');
    del.textContent = '✕';
    del.onclick = () => deleteSavedLayout(rec);
    acts.appendChild(load);
    acts.appendChild(tagB);
    acts.appendChild(tagA);
    acts.appendChild(del);
    listEl.appendChild(li);
  });
}

function openSavedModal() {
  renderSavedList();
  $('#savedModal').hidden = false;
}

/* ══════════════ 변경 전 / 변경 후 / 비교 ══════════════
   저장해 둔 배치 두 개를 슬롯에 지정해 두고, 누르면 불러오거나
   2D 도면 스냅샷 두 장을 위아래로 놓고 비교한다. 슬롯은 이 폰에 저장된다. */
const CMP_KEY = 'tosil-house-compare-v1';
function loadCompare() {
  try {
    const o = JSON.parse(localStorage.getItem(CMP_KEY) || '{}');
    return {
      before: o && o.before && Array.isArray(o.before.items) ? o.before : null,
      after: o && o.after && Array.isArray(o.after.items) ? o.after : null,
    };
  } catch (e) { return { before: null, after: null }; }
}
const compare = loadCompare();
let pickSlot = 'before';
let pickedAt = 0;

function saveCompare() {
  try { localStorage.setItem(CMP_KEY, JSON.stringify(compare)); } catch (e) { /* ignore */ }
}

function updateCompareBar() {
  [['before', '변경 전'], ['after', '변경 후']].forEach((p) => {
    const b = $('#comparebar [data-cmp="' + p[0] + '"]');
    if (!b) return;
    const rec = compare[p[0]];
    b.classList.toggle('on', !!rec);
    b.title = rec
      ? p[1] + ': ' + rec.name + ' (' + fmtWhen(rec.at) + ') · 길게 눌러 다시 지정'
      : p[1] + ' 배치 지정 — 눌러서 골라 주세요';
  });
  const cb = $('#comparebar [data-cmp="compare"]');
  if (cb) {
    const ready = !!(compare.before && compare.after);
    cb.classList.toggle('on', ready);
    cb.title = ready ? '변경 전·후 2D 도면 비교' : '변경 전·후 배치를 먼저 지정해 주세요';
  }
}

function setSlot(slot, rec) {
  if (!slot || (slot !== 'before' && slot !== 'after')) return;
  compare[slot] = rec
    ? { id: rec.id || 'cur', name: rec.name || '배치', at: rec.at || Date.now(), items: rec.items || [] }
    : null;
  saveCompare();
  updateCompareBar();
  const label = slot === 'before' ? '변경 전' : '변경 후';
  if (rec) toast(label + ' 배치를 「' + compare[slot].name + '」로 지정했어요', '', null);
  else toast(label + ' 배치 지정을 지울었어요', '', null);
  renderSavedList();
  if (!$('#pickModal').hidden) $('#pickModal').hidden = true;
}

function renderPickList() {
  const listEl = $('#pickList');
  const emptyEl = $('#pickEmpty');
  if (!listEl) return;
  const rows = savedEntries();
  listEl.innerHTML = '';
  emptyEl.hidden = rows.length > 0;
  rows.forEach((rec) => {
    const li = document.createElement('li');
    li.className = 'saveditem';
    li.innerHTML = '<div class="si-main"><b></b><small>' + fmtWhen(rec.at) + ' · 가구 '
      + (rec.items || []).length + '개' + (rec.local ? ' · 이 폰' : '') + '</small><div class="si-acts"></div></div>';
    li.querySelector('b').textContent = rec.name;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'si-load';
    b.textContent = '이 배치로 지정';
    b.onclick = () => setSlot(pickSlot, rec);
    li.querySelector('.si-acts').appendChild(b);
    listEl.appendChild(li);
  });
}

function openPick(slot) {
  pickSlot = slot === 'after' ? 'after' : 'before';
  $('#pickTitle').textContent = (pickSlot === 'before' ? '변경 전' : '변경 후') + ' 배치 지정';
  renderPickList();
  pickedAt = performance.now();
  $('#pickModal').hidden = false;
}

function loadSlot(slot) {
  const rec = compare[slot];
  const label = slot === 'before' ? '변경 전' : '변경 후';
  if (!rec) {
    toast(label + ' 배치가 아직 없어요 · 지정할 배치를 골라 주세요', '', null);
    openPick(slot);
    return;
  }
  if (eyeReadOnly()) return;
  applySavedLayout(rec);
}

/* 저장 배치 하나를 전체(포트) 2D 도면으로 렌더해 이미지로 — 끝나면 화면 상태를 되돌린다 */
function capturePlan(rec) {
  const prev = {
    items: snapshotItems(), view: state.view, area: state.area, wall: state.wallMode,
    sel: selectedUid, temp: tempFullWalls, roll: planRoll,
  };
  let url = '';
  try {
    state.items = unpackItems(rec.items || []);
    normalizeAll();
    state.area = 'all';
    state.wallMode = 'cut';
    state.view = '2d';
    tempFullWalls = false;
    rebuildHouse();
    rebuildItems();
    fitOrtho();
    renderer.render(scene, orthoCam);
    const src = renderer.domElement;
    /* 집 전체가 화면에 꽉 차도록 2D 카메라 기준 프로젝션 경계로 잘라 낸다 */
    const [ax0, ax1, az0, az1] = areaCorners();
    const bs = [];
    [0, 2.35].forEach((y) => {
      [ax0, ax1].forEach((x) => {
        [az0, az1].forEach((z) => bs.push(new THREE.Vector3(x, y, z).project(orthoCam)));
      });
    });
    const b = { minX: 9, maxX: -9, minY: 9, maxY: -9 };
    bs.forEach((v) => {
      b.minX = Math.min(b.minX, v.x); b.maxX = Math.max(b.maxX, v.x);
      b.minY = Math.min(b.minY, v.y); b.maxY = Math.max(b.maxY, v.y);
    });
    const px = (nx, ny) => [((nx + 1) / 2) * src.width, ((1 - ny) / 2) * src.height];
    const q0 = px(b.minX, b.maxY);
    const q1 = px(b.maxX, b.minY);
    const mx = (q1[0] - q0[0]) * 0.035, my = (q1[1] - q0[1]) * 0.035;
    const cropX = Math.max(0, q0[0] - mx), cropY = Math.max(0, q0[1] - my);
    const cropW = Math.max(120, Math.min(src.width, q1[0] + mx) - cropX);
    const cropH = Math.max(120, Math.min(src.height, q1[1] + my) - cropY);
    const outW = Math.min(1000, Math.max(520, Math.round(cropW)));
    const outH = Math.max(240, Math.round(outW * (cropH / cropW)));
    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const x = c.getContext('2d');
    x.fillStyle = '#f3ead9';
    x.fillRect(0, 0, outW, outH);
    x.drawImage(src, cropX, cropY, cropW, cropH, 0, 0, outW, outH);
    url = c.toDataURL('image/png');
  } catch (e) {
    url = '';
  }
  /* 원래 화면으로 복원 */
  state.items = JSON.parse(prev.items);
  state.view = prev.view;
  state.area = prev.area;
  state.wallMode = prev.wall;
  tempFullWalls = prev.temp;
  planRoll = prev.roll;
  rebuildHouse();
  rebuildItems();
  $$('#areaTabs button').forEach((b) => b.classList.toggle('on', b.dataset.area === state.area));
  $$('#viewbar [data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === state.view));
  controls.enabled = state.view !== '2d';
  controls2D.enabled = state.view === '2d';
  if (state.view === '2d') { fitOrtho(); if (planRoll) applyPlanRoll(); }
  else if (state.view === 'eye') viewEye(true);
  else view3D(true);
  if (prev.sel && objects.has(prev.sel)) select(prev.sel);
  saveLocalNow();
  return url;
}

function openCompare() {
  if (!compare.before || !compare.after) {
    const missing = !compare.before ? 'before' : 'after';
    toast((missing === 'before' ? '변경 전' : '변경 후') + ' 배치를 먼저 지정해 주세요', '', null);
    openPick(missing);
    return;
  }
  const b = compare.before, a = compare.after;
  $('#cmpBeforeName').textContent = b.name;
  $('#cmpBeforeAt').textContent = fmtWhen(b.at);
  $('#cmpAfterName').textContent = a.name;
  $('#cmpAfterAt').textContent = fmtWhen(a.at);
  const ib = $('#cmpBeforeImg'), ia = $('#cmpAfterImg');
  ib.removeAttribute('src');
  ia.removeAttribute('src');
  $('#cmpModal').hidden = false;
  const ub = capturePlan(b);
  const ua = capturePlan(a);
  if (ub) ib.src = ub;
  if (ua) ia.src = ua;
  if (!ub || !ua) toast('2D 이미지를 만들지 못했어요 · 다시 시도해 주세요', '', null);
}

$$('#comparebar button').forEach((btn) => {
  const slot = btn.dataset.cmp;
  let timer = null, longFired = false;
  btn.addEventListener('pointerdown', () => {
    longFired = false;
    if (slot === 'compare') return;
    clearTimeout(timer);
    timer = setTimeout(() => { longFired = true; openPick(slot); }, 600);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => {
    btn.addEventListener(t, () => { clearTimeout(timer); });
  });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  btn.addEventListener('click', () => {
    if (longFired) { longFired = false; return; }
    if (slot === 'compare') openCompare(); else loadSlot(slot);
  });
});
if ($('#pickCurrent')) {
  $('#pickCurrent').onclick = () => {
    setSlot(pickSlot, { id: 'cur', name: '지금 화면', at: Date.now(), items: packItems() });
  };
}
if ($('#closePick')) $('#closePick').onclick = () => { $('#pickModal').hidden = true; };
if ($('#closeCmp')) $('#closeCmp').onclick = () => { $('#cmpModal').hidden = true; };
['pickModal', 'cmpModal'].forEach((id) => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('click', (e) => {
    if (e.target.id !== id) return;
    /* 길게 눌러 연 직후의 손가락 떼기(cllick)가 바로 닫지 않게 */
    if (id === 'pickModal' && performance.now() - pickedAt < 500) return;
    el.hidden = true;
  });
});
$$('#cmpModal .cmpedit').forEach((b) => {
  b.onclick = () => { $('#cmpModal').hidden = true; openPick(b.dataset.cmp); };
});

if ($('#btnBack')) $('#btnBack').addEventListener('click', goBackNoSave);
if ($('#btnUndo')) $('#btnUndo').onclick = () => undo();
if ($('#btnSaveLayout')) $('#btnSaveLayout').onclick = openSaveModal;
if ($('#btnOpenSaved')) $('#btnOpenSaved').onclick = openSavedModal;
if ($('#confirmSave')) $('#confirmSave').onclick = confirmSaveLayout;
if ($('#cancelSave')) $('#cancelSave').onclick = () => { $('#saveModal').hidden = true; };
if ($('#closeSave')) $('#closeSave').onclick = () => { $('#saveModal').hidden = true; };
if ($('#closeSaved')) $('#closeSaved').onclick = () => { $('#savedModal').hidden = true; };
['saveModal', 'savedModal'].forEach((id) => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('click', (e) => { if (e.target.id === id) el.hidden = true; });
});
if ($('#saveName')) {
  $('#saveName').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); confirmSaveLayout(); }
  });
}

/* ══════════════ 되돌리기·토스트 ══════════════ */
const undoStack = [];
function snapshotItems() { return JSON.stringify(state.items); }
/* snap을 넘기면 그 시점 스냅샷을 쌓는다(끌기 시작 시점 등) */
function pushUndo(snap) {
  undoStack.push(snap || snapshotItems());
  if (undoStack.length > 40) undoStack.shift();
  updateUndoBtn();
}
function updateUndoBtn() {
  const b = $('#btnUndo');
  if (!b) return;
  b.disabled = undoStack.length === 0 || isLockMode();
}
function undo() {
  if (isLockMode()) return;
  const s = undoStack.pop();
  updateUndoBtn();
  if (!s) { toast('되돌릴 작업이 없어요', '', null); return; }
  state.items = JSON.parse(s);
  selectedUid = null;
  rebuildItems();
  save();
  toast('↶ 실행취소 — 한 단계 되돌렸어요', '', null);
}

const toastEl = $('#toast');
const toastMsg = $('#toastMsg');
const toastAct = $('#toastAct');
let toastTimer = null;
function toast(msg, actionLabel, action) {
  toastMsg.textContent = msg;
  if (actionLabel && action) {
    toastAct.hidden = false;
    toastAct.textContent = actionLabel;
    toastAct.onclick = () => { toastEl.hidden = true; action(); };
  } else {
    toastAct.hidden = true;
  }
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, actionLabel ? 6000 : 2200);
}

/* ══════════════ PNG 저장 ══════════════ */
function snapshotCanvas() {
  const cam = activeCamera();
  renderer.render(scene, cam);
  const src = renderer.domElement;
  const [ax0, ax1, az0, az1] = areaCorners();
  const b = projBounds(ax0, ax1, az0, az1);
  const px = (nx, ny) => [((nx + 1) / 2) * src.width, ((1 - ny) / 2) * src.height];
  const p0 = px(b.minX, b.maxY);
  const p1 = px(b.maxX, b.minY);
  const mX = (p1[0] - p0[0]) * 0.06;
  const mY = (p1[1] - p0[1]) * 0.07;
  const cx0 = Math.max(0, p0[0] - mX), cy0 = Math.max(0, p0[1] - mY);
  const cx1 = Math.min(src.width, p1[0] + mX), cy1 = Math.min(src.height, p1[1] + mY);
  const crop = { x: cx0, y: cy0, w: Math.max(120, cx1 - cx0), h: Math.max(120, cy1 - cy0) };
  const outW = 1400;
  const imgH = Math.max(500, Math.round(outW * (crop.h / crop.w)));
  const pad = 40;
  const capH = 132;
  const W = outW + pad * 2;
  const H = imgH + capH + pad * 2;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#fdf7ec');
  g.addColorStop(1, '#efe3d2');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.save();
  const r = 26;
  x.beginPath();
  x.moveTo(pad + r, pad);
  x.arcTo(pad + outW, pad, pad + outW, pad + imgH, r);
  x.arcTo(pad + outW, pad + imgH, pad, pad + imgH, r);
  x.arcTo(pad, pad + imgH, pad, pad, r);
  x.arcTo(pad, pad, pad + outW, pad, r);
  x.closePath();
  x.clip();
  x.drawImage(src, crop.x, crop.y, crop.w, crop.h, pad, pad, outW, imgH);
  x.restore();
  x.strokeStyle = 'rgba(190,165,130,.35)';
  x.lineWidth = 2;
  x.strokeRect(pad + 1, pad + 1, outW - 2, imgH - 2);

  const d = new Date();
  x.fillStyle = '#3b362e';
  x.font = '700 40px "Pretendard Variable","Noto Sans KR",sans-serif';
  x.fillText('토실이네 집 3D 꾸미기 · 우리 집 59㎡', pad + 4, pad + imgH + 56);
  x.fillStyle = '#8b8376';
  x.font = '500 26px "Pretendard Variable","Noto Sans KR",sans-serif';
  x.fillText(d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + ' · 토실이네', pad + 4, pad + imgH + 100);
  return c;
}

function downloadSnapshot() {
  const c = snapshotCanvas();
  c.toBlob((blob) => {
    if (!blob) { toast('이미지를 만들지 못했어요', '', null); return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tosil-house-' + Date.now() + '.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('PNG로 저장했어요 📷', '', null);
  }, 'image/png');
}
$('#btnShot').onclick = downloadSnapshot;

/* ══════════════ 리사이즈·루프 ══════════════ */
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  computeShift();
  if (state.view === '2d') fitOrtho();
  applyProjection();
}
window.addEventListener('resize', resize);

const clock = new THREE.Clock();
function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, clock.getDelta());
  if (state.view === '2d') {
    controls2D.update();
  } else {
    tickTween(dt);
    controls.update();
  }
  if (selectedUid) updateSelectionVisual();
  renderer.render(scene, activeCamera());
}

/* ══════════════ 키보드 ══════════════ */
window.addEventListener('keydown', (e) => {
  if (e.target && /input|textarea/i.test(e.target.tagName)) return;
  if (e.key === 'Escape') {
    deselect();
    $('#settings').hidden = true;
    const sm = document.getElementById('saveModal');
    const vm = document.getElementById('savedModal');
    if (sm) sm.hidden = true;
    if (vm) vm.hidden = true;
    if (tapeMode) setTape(false);
    return;
  }
  if (!selectedUid) return;
  if (state.view === 'eye') return;
  if (isLockMode()) return;
  const e2 = findEntry(selectedUid);
  if (!e2) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); }
  else if (e.key === 'r' || e.key === 'R') rotateSelected(Math.PI / 2);
  else if (e.key === 'd' || e.key === 'D') duplicateSelected();
  else if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    if (e2.locked) { toast('🔒 잠긴 가구예요 · 잠금을 풀고 이동하세요', '', null); return; }
    pushUndo();
    const step = e.shiftKey ? 0.1 : 0.02;
    if (e.key === 'ArrowLeft') e2.x -= step;
    if (e.key === 'ArrowRight') e2.x += step;
    if (e.key === 'ArrowUp') e2.z -= step;
    if (e.key === 'ArrowDown') e2.z += step;
    clampEntry(e2);
    const o = objects.get(selectedUid);
    if (o) o.root.position.set(e2.x, ITEM_BY_ID[e2.type].wall ? e2.y : (e2.y || 0), e2.z);
    refreshSupports();
    updateSelectionVisual();
    save();
  }
});

window.addEventListener('pagehide', () => {
  if (leaving) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
});

/* ══════════════ 시작 ══════════════ */
function boot() {
  resize();
  rebuildHouse();
  normalizeAll();
  rebuildItems();
  renderGrid();
  syncSettings();
  syncModeUI();
  updateCompareBar();
  updateUndoBtn();
  $$('#areaTabs button').forEach((b) => b.classList.toggle('on', b.dataset.area === state.area));
  $$('#viewbar [data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === state.view));
  controls.enabled = state.view !== '2d';
  controls2D.enabled = state.view === '2d';
  computeShift();
  if (state.view === '2d') fitOrtho(); else if (state.view === 'eye') viewEye(true); else view3D(true);
  tick();
  setTimeout(() => { generateThumbnails(); renderGrid(); }, 80);

  // 배치 실시간 동기화 (실패해도 이 폰에만 저장하며 계속 동작)
  layoutSync.onSaved(() => { if (!$('#savedModal').hidden) renderSavedList(); });
  layoutSync.start();
}

boot();

/* 테스트·디버그 */
window.TOSIL = {
  state, scene, camera, orthoCam, renderer, controls, controls2D,
  placeItem, select, deselect, deleteSelected, rotateSelected, mirrorSelected, setTone, applySize, toggleLock,
  focusArea, setView, snapshotCanvas, rebuildItems, rebuildHouse, clampEntry,
  to3D, toPlan, ROOMS, AREAS, WALLS,
  roomFaces: (id) => roomFaces(ROOMS.find((r) => r.id === id)),
  nearestFace, placeOnFace, cycleWallFace, facingName,
  items: () => state.items,
  objects,
  undo,
  undoDepth: () => undoStack.length,
  compare: () => compare,
  setSlot, openPick, openCompare, loadSlot, capturePlan, updateCompareBar,
  layoutSync,
  savedEntries: () => savedEntries(),
  applySavedLayout,
  openSaveModal,
  openSavedModal,
  goBackNoSave,
  get selected() { return selectedUid; },
  selectedEntry: () => (selectedUid ? findEntry(selectedUid) : null),
  isLockMode, setMode, eyeStepForward, wallBlockedAt, camPan, camRotate: (d) => camRotate(d),
  planRoll: () => planRoll,
  padState: () => ({ x: padHold.x, y: padHold.y, rot: padHold.rot, timer: !!padHold.timer, eyePointers, eyeTap: !!eyeTap, drag: !!drag }),
  project: (x, y, z) => { const v = new THREE.Vector3(x, y, z).project(activeCamera()); return [v.x, v.y]; },
  doorMeshes: () => {
    const out = [];
    houseGroup.traverse((o) => {
      if (!o.isMesh || !o.material || !o.material.color) return;
      const h = o.material.color.getHexString();
      if (h !== 'e2c6a0' && h !== 'd2b184') return;
      const b = new THREE.Box3().setFromObject(o);
      out.push({ c: h, min: [b.min.x, b.min.y, b.min.z], max: [b.max.x, b.max.y, b.max.z] });
    });
    return out;
  },
  doorCount: () => WALLS.reduce((n, w) => n + (w.openings || []).filter((o) => o.type === 'door').length, 0),
  meshColors: (uid) => { 
    const o = objects.get(uid); if (!o) return [];
    const set = new Set();
    o.root.traverse((m) => { if (m.isMesh && m.material && m.material.color) set.add(m.material.color.getHexString()); });
    return Array.from(set);
  },
  setTape, addTapePoint, tapePts: () => tapePts,
  TONES, MAX_SIZE, magnetSnap, snapGuideCount: () => snapGroup.children.length, clearSnapGuides,
  houseMeshes: () => {
    const out = [];
    houseGroup.traverse((o) => {
      if (o.isMesh && o.material) out.push({ tr: !!o.material.transparent, op: o.material.opacity });
    });
    return out;
  },
  rendererInfo: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
  wallAlpha: () => houseAlpha,
  setPanelHidden,
  CATALOG, testBuild: (id) => { const d = ITEM_BY_ID[id]; const g = buildModel(id, 'natural', { w: d.w, d: d.d, h: d.h, screenTex: SCREEN, frameTex: frameTexture(POSES[0]) }); return !!g; },
  ready: true,
};
