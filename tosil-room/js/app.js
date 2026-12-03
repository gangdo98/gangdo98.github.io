/* 토실이네 집 3D 꾸미기 — 평면도 기반 룸플래너 (3D 조감 · 2D 도면 · 아이레벨 · 줄자) */
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { buildModel, TONES, tosiliTexture, screenTexture } from './models.js';
import { CATALOG, ITEM_BY_ID, PRESETS } from './catalog.js';
import { buildHouse, ROOMS, AREAS, HOUSE, to3D, toPlan } from './house.js';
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

function entryFromTuple(t) {
  const def = ITEM_BY_ID[t[0]];
  if (!def) return null;
  const [x, z] = to3D(t[1], t[2]);
  const e = {
    uid: uid(), type: t[0], x, z, rot: t[3] || 0,
    tone: t[4] || 'natural', mirror: false,
    w: def.w, d: def.d, h: def.h,
  };
  if (def.wall) e.y = def.mountY;
  if (t[5]) { if (t[5].w) e.w = t[5].w; if (t[5].d) e.d = t[5].d; if (t[5].h) e.h = t[5].h; }
  return e;
}

function defaultState() {
  return {
    v: 1, preset: 'full', snap: false, wallMode: 'cut', view: '3d', area: 'all',
    items: PRESETS[0].items.map(entryFromTuple).filter(Boolean),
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
    if (it.y != null) p.y = r3(it.y);
    return p;
  });
}

function unpackItems(arr) {
  return normalizeItems((arr || []).map((p) => ({
    type: p.t, x: p.x, z: p.z, rot: p.r, tone: p.tn, mirror: !!p.m,
    w: p.w, d: p.d, h: p.h, y: p.y,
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
function rebuildHouse() {
  scene.remove(houseGroup);
  houseGroup.traverse((o) => { if (o.isMesh) { o.geometry = null; o.material = null; } });
  const eye = state.view === 'eye';
  houseGroup = buildHouse({ fullWalls: state.wallMode === 'full' || tempFullWalls, translucent: eye });
  houseEye = eye;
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

function halfExtents(def, entry) {
  const { w, d } = itemDims(def, entry);
  const c = Math.abs(Math.cos(entry.rot || 0)), s = Math.abs(Math.sin(entry.rot || 0));
  return { hx: (w * c + d * s) / 2, hz: (w * s + d * c) / 2 };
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
  entry.y = 0;
}

function normalizeAll() {
  state.items.forEach(clampEntry);
}

/* ══════════════ 아이템 ══════════════ */
const objects = new Map();
let selectedUid = null;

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

function addItemObject(entry) {
  const def = ITEM_BY_ID[entry.type];
  if (!def) return null;
  const root = new THREE.Group();
  const model = buildModel(entry.type, entry.tone || 'natural', modelOpts(entry));
  const dims = itemDims(def, entry);
  if (!def.param) model.scale.set(dims.w / def.w, dims.h / def.h, dims.d / def.d);
  if (entry.mirror) model.scale.x *= -1;
  root.add(model);
  root.position.set(entry.x, def.wall ? (entry.y == null ? def.mountY : entry.y) : 0, entry.z);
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
    toast('👁 아이레벨은 보기 전용이에요 · 편집은 3D에서 해 주세요', '', null);
  }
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
  if (eyeReadOnly()) return null;
  pushUndo();
  const entry = {
    uid: uid(), type, x: 0, z: 0, rot: 0, tone: 'natural', mirror: false,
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
  select(copy.uid);
  save();
  toast(ITEM_BY_ID[src.type].name + ' 복제했어요', '', null);
}

function rotateSelected(delta) {
  if (!selectedUid) return;
  const e = findEntry(selectedUid);
  if (!e) return;
  if (ITEM_BY_ID[e.type].wall) { toast('벽걸이 가구는 벽에 고정돼요', '', null); return; }
  e.rot = (e.rot || 0) + delta;
  clampEntry(e);
  const o = objects.get(e.uid);
  if (o) {
    o.root.rotation.y = e.rot;
    o.root.position.set(e.x, 0, e.z);
  }
  updateSelectionVisual();
  save();
}

function mirrorSelected() {
  if (!selectedUid) return;
  const e = findEntry(selectedUid);
  if (!e) return;
  if (ITEM_BY_ID[e.type].wall) return;
  e.mirror = !e.mirror;
  refreshItem(e.uid);
  select(e.uid);
  save();
}

function setTone(toneId) {
  if (!selectedUid) return;
  const e = findEntry(selectedUid);
  if (!e) return;
  e.tone = toneId;
  refreshItem(e.uid);
  select(e.uid);
  save();
  const t = TONES.find((x) => x.id === toneId);
  toast(t ? t.name + ' 톤으로 바꿨어요' : '색상을 바꿨어요', '', null);
}

function applySize(width, depth) {
  if (!selectedUid) return;
  const e = findEntry(selectedUid);
  if (!e) return;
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
  const { w, d } = itemDims(def, o.entry);
  const r = Math.max(w, d) * 0.62;
  selRing.scale.set(r / 0.5, r / 0.5, 1);
  selRing.position.set(o.entry.x, 0.02, o.entry.z);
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
  selname.textContent = def.name;
  seldim.textContent = fmtCm(dims.w) + ' × ' + fmtCm(dims.d) + ' × ' + fmtCm(dims.h) + ' cm';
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
  else if (act === 'tone') { tonesOpen = !tonesOpen; sizeOpen = false; updateToolbar(); }
  else if (act === 'size') { sizeOpen = !sizeOpen; tonesOpen = false; updateToolbar(); }
  else if (act === 'dup') duplicateSelected();
  else if (act === 'del') deleteSelected();
  else if (act === 'close') deselect();
});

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
  if (wantFull !== tempFullWalls || wantEye !== houseEye) {
    tempFullWalls = wantFull;
    rebuildHouse();
  }
  const panelEl = document.getElementById('panel');
  if (mode === 'eye') {
    panelEl.dataset.prevCollapsed = panelEl.classList.contains('collapsed') ? '1' : '';
    panelEl.classList.add('collapsed');
    document.getElementById('panelToggle').textContent = '⌃';
  } else if (panelEl.dataset.prevCollapsed !== undefined) {
    if (panelEl.dataset.prevCollapsed !== '1') panelEl.classList.remove('collapsed');
    document.getElementById('panelToggle').textContent = panelEl.classList.contains('collapsed') ? '⌃' : '⌄';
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
$('#btnResetView').onclick = () => {
  if (state.view === '2d') { fitOrtho(); return; }
  if (state.view === 'eye') viewEye(false); else view3D(false);
};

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
  /* 아이레벨은 보기 전용 — 선택·드래그·편집을 받지 않는다 */
  if (state.view === 'eye') {
    if (selectedUid) deselect();
    if (pickItem()) eyeReadOnly();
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
  if (state.view === '2d') controls2D.enabled = false; else controls.enabled = false;
  const plane = def.wall
    ? new THREE.Plane(new THREE.Vector3(0, 0, 1), -entry.z)
    : new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  raycaster.setFromCamera(pointer, activeCamera());
  const p = new THREE.Vector3();
  raycaster.ray.intersectPlane(plane, p);
  drag = {
    uid: hitUid, mode: def.wall ? 'wall' : 'floor',
    offset: p ? new THREE.Vector3(entry.x - p.x, (entry.y || 0) - p.y, entry.z - p.z) : new THREE.Vector3(),
    moved: false,
  };
  renderer.domElement.style.cursor = 'grabbing';
});

function onPointerMove(ev) {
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
      if (o) o.root.position.set(entry.x, 0, entry.z);
    } else {
      // 벽걸이: 벽을 따라 좌우로만 이동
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

function onPointerUp() {
  if (drag) {
    clearSnapGuides();
    if (drag.moved) { clampEntry(findEntry(drag.uid) || {}); save(); }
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
$('#panelToggle').onclick = () => {
  const p = $('#panel');
  p.classList.toggle('collapsed');
  $('#panelToggle').textContent = p.classList.contains('collapsed') ? '⌃' : '⌄';
  setTimeout(() => {
    computeShift();
    if (state.view === '2d') fitOrtho(); else if (state.view === '3d') view3D(false);
    applyProjection();
  }, 260);
};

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

/* ══════════════ UI: 프리셋·설정 ══════════════ */
const presetsEl = $('#presets');
function renderPresets() {
  presetsEl.innerHTML = '';
  PRESETS.forEach((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = p.name;
    b.title = p.desc;
    b.className = state.preset === p.id ? 'on' : '';
    b.onclick = () => loadPreset(p);
    presetsEl.appendChild(b);
  });
}

function loadPreset(p) {
  if (eyeReadOnly()) return;
  pushUndo();
  state.items = p.items.map(entryFromTuple).filter(Boolean);
  state.preset = p.id;
  normalizeAll();
  rebuildItems();
  renderPresets();
  save();
  toast('「' + p.name + '」을 불러왔어요', '되돌리기', undo);
}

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
      + (rec.local ? ' · 이 폰' : '') + '</small></div>';
    li.querySelector('b').textContent = rec.name;
    const load = document.createElement('button');
    load.type = 'button';
    load.className = 'si-load';
    load.textContent = '불러오기';
    load.onclick = () => applySavedLayout(rec);
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'si-del';
    del.setAttribute('aria-label', rec.name + ' 지우기');
    del.textContent = '✕';
    del.onclick = () => deleteSavedLayout(rec);
    li.appendChild(load);
    li.appendChild(del);
    listEl.appendChild(li);
  });
}

function openSavedModal() {
  renderSavedList();
  $('#savedModal').hidden = false;
}

if ($('#btnBack')) $('#btnBack').addEventListener('click', goBackNoSave);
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
function pushUndo() {
  undoStack.push(JSON.stringify(state.items));
  if (undoStack.length > 20) undoStack.shift();
}
function undo() {
  const s = undoStack.pop();
  if (!s) { toast('되돌릴 작업이 없어요', '', null); return; }
  state.items = JSON.parse(s);
  rebuildItems();
  save();
  toast('되돌렸어요', '', null);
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
  const e2 = findEntry(selectedUid);
  if (!e2) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); }
  else if (e.key === 'r' || e.key === 'R') rotateSelected(Math.PI / 2);
  else if (e.key === 'd' || e.key === 'D') duplicateSelected();
  else if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    const step = e.shiftKey ? 0.1 : 0.02;
    if (e.key === 'ArrowLeft') e2.x -= step;
    if (e.key === 'ArrowRight') e2.x += step;
    if (e.key === 'ArrowUp') e2.z -= step;
    if (e.key === 'ArrowDown') e2.z += step;
    clampEntry(e2);
    const o = objects.get(selectedUid);
    if (o) o.root.position.set(e2.x, ITEM_BY_ID[e2.type].wall ? e2.y : 0, e2.z);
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
  renderPresets();
  syncSettings();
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
window.__PRESETS = PRESETS;
window.TOSIL = {
  state, scene, camera, orthoCam, renderer, controls, controls2D,
  placeItem, select, deselect, deleteSelected, rotateSelected, mirrorSelected, setTone, applySize,
  loadPreset, focusArea, setView, snapshotCanvas, rebuildItems, rebuildHouse, clampEntry,
  to3D, toPlan, ROOMS, AREAS,
  items: () => state.items,
  objects,
  undo,
  layoutSync,
  savedEntries: () => savedEntries(),
  applySavedLayout,
  openSaveModal,
  openSavedModal,
  goBackNoSave,
  get selected() { return selectedUid; },
  selectedEntry: () => (selectedUid ? findEntry(selectedUid) : null),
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
  CATALOG, testBuild: (id) => { const d = ITEM_BY_ID[id]; const g = buildModel(id, 'natural', { w: d.w, d: d.d, h: d.h, screenTex: SCREEN, frameTex: frameTexture(POSES[0]) }); return !!g; },
  ready: true,
};
