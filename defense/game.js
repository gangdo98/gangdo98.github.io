/* 토실이 디펜스 — 별빛 텃밭을 지켜라
   ─ 캔버스 타워 디펜스 ─
   · 9×12 격자 텃밭, 구불구불한 흙길로 몬스터가 몰려온다 (8웨이브부터 옆길도 열림)
   · 다섯 성격의 토실이 타워(민트·스피드·파워·범위·지원) + 젖병·쪽쪽이·딸랑이·이유식 투사체
   · 5웨이브마다 보너스 슬롯, 2%/1% 확률 쌍둥이 지원 출격, 피버·콤보, 업적 도감
   · 방 코드로 둘이 같은 시드·난이도에서 함께 지키고 점수를 겨룬다
   화면 위 HUD 는 스타크래프트식 초상화 패널(왼쪽 선택 유닛, 오른쪽 웨이브·기지·재화·스탯·피버). */
(function () {
  'use strict';

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  var TAU = Math.PI * 2;
  function mulberry(seed) {
    var t = seed >>> 0;
    return function () {
      t += 0x6D2B79F5;
      var r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ══════════════════ 격자·길 ══════════════════ */
  var COLS = 9, ROWS = 12, WAVE_MAX = 20;
  /* 길은 격자 칸 목록. 첫 칸은 화면 밖에서 들어온다. 마지막 칸이 기지. */
  var MAIN = [
    [-1, 1], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1],
    [6, 2], [6, 3], [6, 4],
    [5, 4], [4, 4], [3, 4], [2, 4], [1, 4],
    [1, 5], [1, 6], [1, 7],
    [2, 7], [3, 7], [4, 7], [5, 7], [6, 7],
    [6, 8], [6, 9],
    [5, 9], [4, 9], [3, 9], [2, 9],
    [2, 10], [2, 11],
    [3, 11], [4, 11], [5, 11], [6, 11], [7, 11], [8, 11]
  ];
  var MERGE_IDX = 10;                        /* [6,4] — 옆길이 합쳐지는 칸 */
  var SIDE_HEAD = [[8, -1], [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [7, 4]];
  var BASE_CELL = [8, 11];

  var ROUTES = { main: null, side: null };
  var PATH_KEY = {};

  function key(c, r) { return c + ',' + r; }
  function buildPathIndex() {
    PATH_KEY = {};
    MAIN.forEach(function (p) { PATH_KEY[key(p[0], p[1])] = 1; });
    SIDE_HEAD.forEach(function (p) { PATH_KEY[key(p[0], p[1])] = 1; });
  }
  function makeRoute(cells) { return { cells: cells, len: cells.length - 1 }; }
  function buildRoutes() {
    ROUTES.main = makeRoute(MAIN);
    ROUTES.side = makeRoute(SIDE_HEAD.concat(MAIN.slice(MERGE_IDX)));
  }
  buildPathIndex();
  buildRoutes();

  /* ══════════════════ 타워 정의 — 아기용품 5단계 ══════════════════
     같은 단계 타워 두 개를 합성하면 다음 단계로 진화한다.
     1 쪽쪽이 → 2 젖병 → 3 딸랑이 → 4 카시트 → 5 유모차 */
  var TOWERS = {
    paci: {
      stage: 1, name: '쪽쪽이', role: '1단계', cue: '빠른 연사', ico: '🍼', cost: 50, dmg: 7, interval: 0.58, range: 1.9,
      proj: 'pacifier', color: '#4FD9C6', color2: '#177F79', pale: '#DEFFF9',
      desc: '빠른 연사 · 두 개를 모아 젖병으로'
    },
    bottle: {
      stage: 2, name: '젖병', role: '2단계', cue: '묵직한 한 방', ico: '🍼', cost: 0, value: 150, dmg: 19, interval: 0.7, range: 2.15,
      proj: 'bottle', color: '#5FB8EE', color2: '#1F6390', pale: '#E4F5FF',
      desc: '묵직한 한 방 · 두 개를 모아 딸랑이로'
    },
    rattle: {
      stage: 3, name: '딸랑이', role: '3단계', cue: '작은 폭발', ico: '🪇', cost: 0, value: 380, dmg: 34, interval: 0.86, range: 2.45,
      proj: 'rattle', color: '#FF8FA0', color2: '#AF2C42', pale: '#FFE6EC', splash: 0.55,
      desc: '작은 폭발 · 두 개를 모아 카시트로'
    },
    carseat: {
      stage: 4, name: '카시트', role: '4단계', cue: '광역 강타', ico: '🪑', cost: 0, value: 760, dmg: 88, interval: 1.45, range: 2.8,
      proj: 'seat', color: '#7FA9E8', color2: '#25457E', pale: '#E8F1FF', splash: 1.05,
      desc: '광역 강타 · 두 개를 모아 유모차로'
    },
    stroller: {
      stage: 5, name: '유모차', role: '5단계 · 최강', cue: '다연발·주변 강화', ico: '👶', cost: 0, value: 1520, dmg: 54, interval: 0.5, range: 3.05,
      proj: 'stroller', color: '#A98BF5', color2: '#54389F', pale: '#F0E9FF', splash: 0.8,
      aura: true, desc: '압도적 다연발 · 주변 타워 강화'
    }
  };
  var ORDER = ['paci', 'bottle', 'rattle', 'carseat', 'stroller'];
  var STAGE_MAX = 5;
  function stageOf(type) { var d = TOWERS[type]; return d ? d.stage : 1; }
  function nextType(type) { var s = stageOf(type); return s >= STAGE_MAX ? null : ORDER[s]; }
  function canMerge(a, b) {
    return !!a && !!b && a !== b && stageOf(a.type) < STAGE_MAX && stageOf(a.type) === stageOf(b.type);
  }

  var DIFFS = {
    easy: { name: '쉬움', hp: 0.78, spd: 0.9, jelly: 1.25, hpBase: 25, start: 150 },
    normal: { name: '보통', hp: 1, spd: 1, jelly: 1, hpBase: 20, start: 120 },
    hard: { name: '어려움', hp: 1.34, spd: 1.1, jelly: 0.85, hpBase: 15, start: 100 }
  };

  var KIND = {
    normal: { hp: 1, spd: 1, r: 0.3, dmg: 1, reward: 1, score: 1, color: '#FF7A59', color2: '#C43A11' },
    fast: { hp: 0.62, spd: 1.72, r: 0.24, dmg: 1, reward: 1, score: 1.2, color: '#55E36A', color2: '#12892A' },
    tank: { hp: 2.6, spd: 0.72, r: 0.38, dmg: 2, reward: 1.9, score: 2.2, color: '#9A87F2', color2: '#4B36A8' },
    boss: { hp: 30, spd: 0.46, r: 0.62, dmg: 6, reward: 14, score: 12, color: '#FF3D57', color2: '#820A1F' }
  };

  /* ══════════════════ 업적 도감 ══════════════════ */
  var CODEX = [
    { id: 'k1', ico: '🐣', name: '첫 방어', title: '첫 삽', reward: 30, desc: '몬스터를 처음으로 물리치기', test: function () { return SAVE.stats.kills >= 1; } },
    { id: 'w5', ico: '🌱', name: '5웨이브', title: '텃밭지기', reward: 60, desc: '5웨이브를 막아내기', test: function () { return SAVE.stats.bestWave >= 5; } },
    { id: 'w10', ico: '🌙', name: '10웨이브', title: '밤샘 파수꾼', reward: 100, desc: '10웨이브를 막아내기', test: function () { return SAVE.stats.bestWave >= 10; } },
    { id: 'w15', ico: '🔥', name: '15웨이브', title: '텃밭의 방패', reward: 150, desc: '15웨이브를 막아내기', test: function () { return SAVE.stats.bestWave >= 15; } },
    { id: 'w20', ico: '👑', name: '20웨이브 완주', title: '별빛 수호자', reward: 300, desc: '마지막 20웨이브를 지켜내기', test: function () { return SAVE.stats.wins >= 1; } },
    { id: 't10', ico: '🏡', name: '타워 10개', title: '텃밭 건축가', reward: 70, desc: '한 판에 아기용품 타워 10개 세우기', test: function () { return SAVE.stats.maxTowers >= 10; } },
    { id: 'm10', ico: '✨', name: '합성 10번', title: '합성 장인', reward: 80, desc: '아기용품 타워를 10번 합성하기', test: function () { return (SAVE.stats.merges || 0) >= 10; } },
    { id: 'st3', ico: '🪇', name: '딸랑이 완성', title: '텃밭 진화왕', reward: 90, desc: '3단계 딸랑이 타워 만들기', test: function () { return (SAVE.stats.maxStage || 1) >= 3; } },
    { id: 'st5', ico: '👶', name: '유모차 완성', title: '텃밭의 자랑', reward: 150, desc: '5단계 유모차 타워 만들기', test: function () { return (SAVE.stats.maxStage || 1) >= 5; } },
    { id: 'jack', ico: '🎰', name: '슬롯 잭팟', title: '행운의 텃밭', reward: 120, desc: '보너스 슬롯 세 칸을 맞추기', test: function () { return SAVE.stats.jackpots >= 1; } },
    { id: 'twin', ico: '🐥', name: '쌍둥이 출격', title: '쌍둥이의 은혜', reward: 110, desc: '토실 1호·2호 지원 출격을 보기', test: function () { return SAVE.stats.twins >= 1; } },
    { id: 'combo', ico: '💫', name: '콤보 25', title: '손맛 장인', reward: 80, desc: '콤보 25를 달성하기', test: function () { return SAVE.stats.maxCombo >= 25; } },
    { id: 'fever', ico: '🎇', name: '피버 3번', title: '피버 메이커', reward: 80, desc: '한 판에 피버를 3번 터뜨리기', test: function () { return SAVE.stats.fever3 >= 1; } },
    { id: 'full', ico: '❤️', name: '무결점 10', title: '철벽 텃밭', reward: 140, desc: '기지 체력을 하나도 잃지 않고 10웨이브까지', test: function () { return SAVE.stats.perfect10 >= 1; } },
    { id: 'hard', ico: '💀', name: '어려움 10', title: '겁 없는 파수꾼', reward: 160, desc: '어려움 난이도에서 10웨이브 통과', test: function () { return SAVE.stats.hard10 >= 1; } },
    { id: 'duo', ico: '💞', name: '둘이 5웨이브', title: '우리 둘 텃밭', reward: 130, desc: '온라인 둘이서 5웨이브를 함께 지키기', test: function () { return SAVE.stats.onlineWaves >= 5; } },
  ];

  /* ══════════════════ 저장 ══════════════════ */
  var SAVE_KEY = 'defense.save.v1';
  var SAVE = {
    jelly: 0, best: { wave: 0, score: 0 }, badges: {}, title: '', sound: true, diff: 'normal',
    stats: {
      totalJelly: 0, kills: 0, twins: 0, jackpots: 0, bestWave: 0, wins: 0, onlineWaves: 0,
      maxTowers: 0, maxLv: 0, maxCombo: 0, fever3: 0, perfect10: 0, hard10: 0, perfect3: 0,
      merges: 0, maxStage: 1
    }
  };
  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o) return;
      if (typeof o.jelly === 'number') SAVE.jelly = o.jelly;
      if (o.best) SAVE.best = { wave: o.best.wave || 0, score: o.best.score || 0 };
      if (o.badges) SAVE.badges = o.badges;
      if (o.title) SAVE.title = o.title;
      if (typeof o.sound === 'boolean') SAVE.sound = o.sound;
      if (o.diff && DIFFS[o.diff]) SAVE.diff = o.diff;
      if (o.stats) Object.keys(SAVE.stats).forEach(function (k) {
        if (typeof o.stats[k] === 'number') SAVE.stats[k] = o.stats[k];
      });
    } catch (e) { }
  }
  function writeSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) { }
  }
  var cloudT = 0;
  function queueCloud() {
    if (!window.DFNet) return;
    clearTimeout(cloudT);
    cloudT = setTimeout(function () {
      window.DFNet.saveSave({ jelly: SAVE.jelly, badges: SAVE.badges, best: SAVE.best });
    }, 900);
  }
  function currentTitle() { return SAVE.title || '아직 없음'; }

  /* ══════════════════ 소리 ══════════════════ */
  var AC = null, soundOn = true, lastShoot = 0;
  function ac() {
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
    if (AC && AC.state === 'suspended') { try { AC.resume(); } catch (e) { } }
    return AC;
  }
  function tone(type, f0, f1, dur, vol, delay) {
    if (!soundOn) return;
    var a = ac();
    if (!a) return;
    var t0 = a.currentTime + (delay || 0);
    var o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(30, f0), t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(a.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  var SFX = {
    shoot: function () { var n = performance.now(); if (n - lastShoot < 95) return; lastShoot = n; tone('triangle', 640, 860, 0.045, 0.012); },
    hit: function () { tone('square', 420, 300, 0.04, 0.01); },
    kill: function () { tone('sine', 620, 950, 0.1, 0.035); tone('triangle', 900, 1180, 0.08, 0.02, 0.03); },
    build: function () { tone('sine', 520, 700, 0.08, 0.04); tone('triangle', 780, 1040, 0.1, 0.03, 0.06); },
    up: function () { [660, 880, 1180].forEach(function (f, i) { tone('sine', f, f * 1.02, 0.12, 0.04, i * 0.06); }); },
    hurt: function () { tone('sawtooth', 240, 90, 0.28, 0.06); },
    leak: function () { tone('square', 180, 120, 0.18, 0.04); },
    wave: function () { [392, 523].forEach(function (f, i) { tone('triangle', f, f, 0.2, 0.04, i * 0.1); }); },
    clear: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone('sine', f, f, 0.2, 0.045, i * 0.085); }); },
    fever: function () { [392, 523, 659, 784, 1046].forEach(function (f, i) { tone('square', f, f * 1.01, 0.16, 0.03, i * 0.06); }); },
    twin: function () { [784, 1046, 1318, 1568].forEach(function (f, i) { tone('triangle', f, f * 1.02, 0.16, 0.045, i * 0.07); }); },
    nova: function () { tone('sawtooth', 380, 70, 0.5, 0.06); tone('sine', 1200, 240, 0.4, 0.03); },
    heal: function () { [523, 784].forEach(function (f, i) { tone('sine', f, f * 1.5, 0.25, 0.04, i * 0.09); }); },
    rush: function () { tone('square', 300, 900, 0.3, 0.035); },
    ui: function () { tone('sine', 660, 880, 0.07, 0.028); },
    slot: function () { tone('square', 520, 520, 0.05, 0.028); },
    win: function () { [659, 784, 988, 1318, 1568].forEach(function (f, i) { tone('triangle', f, f, 0.2, 0.04, i * 0.1); }); },
    over: function () { [523, 440, 349, 262].forEach(function (f, i) { tone('sine', f, f * 0.98, 0.3, 0.045, i * 0.12); }); },
    unlock: function () { [784, 988, 1318].forEach(function (f, i) { tone('sine', f, f, 0.2, 0.04, i * 0.09); }); }
  };

  /* ══════════════════ 화면·좌표 ══════════════════ */
  var canvas = $('#game'), ctx = canvas.getContext('2d');
  var wrap = $('#stageWrap');
  var V = { w: 400, h: 533, tile: 44, dpr: 1 };
  var bg = document.createElement('canvas'), bctx = bg.getContext('2d');

  /* ── 공식 토실이 그림 (크레용 질감 원본을 그대로 살린 2D 스프라이트) ── */
  var IMG = {};
  function loadImg(key, file) {
    var im = new Image();
    im.decoding = 'async';
    im.onload = function () { IMG[key] = im; repaintChips(); if (!G.running) draw(); };
    im.onerror = function () { console.warn('[defense] 그림을 못 읽었어요', file); };
    im.src = 'img/' + file + '.webp';
    IMG[key] = im;
    return im;
  }
  function spriteReady(key) { var im = IMG[key]; return im && im.complete && im.naturalWidth > 0; }
  /* 그림 가운데 아래(발)를 기준으로 서게 */
  function drawSprite(key, x, y, h, opt) {
    if (!spriteReady(key)) return false;
    var w = h;
    ctx.save();
    if (opt && opt.alpha !== undefined) ctx.globalAlpha = opt.alpha;
    if (opt && opt.rot) {
      ctx.translate(x, y);
      ctx.rotate(opt.rot);
      ctx.drawImage(IMG[key], -w / 2, -h / 2, w, h);
    } else {
      ctx.drawImage(IMG[key], x - w / 2, y - h / 2, w, h);
    }
    ctx.restore();
    return true;
  }
  /* 얼굴만 크게 (초상화·칩) */
  function drawSpriteFace(c, key, size) {
    var im = IMG[key];
    if (!im || !im.complete || !im.naturalWidth) return false;
    c.drawImage(im, 0, 0, im.naturalWidth, im.naturalHeight, -size * 0.02, -size * 0.02, size * 1.04, size * 1.04);
    return true;
  }

  function cellXY(c) { return { x: (c[0] + 0.5) * V.tile, y: (c[1] + 0.5) * V.tile }; }
  function cellOf(x, y) { return { c: Math.floor(x / V.tile), r: Math.floor(y / V.tile) }; }
  function distCells(a, b) { return Math.hypot(a.x - b.x, a.y - b.y) / V.tile; }

  function resize() {
    var cw = Math.max(220, wrap.clientWidth), ch = Math.max(260, wrap.clientHeight);
    var w = Math.min(cw, ch * COLS / ROWS);
    V.w = w; V.h = w * ROWS / COLS; V.tile = V.w / COLS;
    var dpr = Math.min(2.4, window.devicePixelRatio || 1);
    V.dpr = dpr;
    canvas.style.width = V.w + 'px';
    canvas.style.height = V.h + 'px';
    canvas.width = Math.round(V.w * dpr);
    canvas.height = Math.round(V.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bg.width = canvas.width;
    bg.height = canvas.height;
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintBackdrop();
    if (!G.running) draw();
  }
  window.addEventListener('resize', function () { resize(); });
  window.addEventListener('orientationchange', function () { setTimeout(resize, 200); });

  /* ══════════════════ 게임 상태 ══════════════════ */
  var G = {
    running: false, paused: false, over: false, won: false, mode: 'solo',
    seed: 1, diff: 'normal', wave: 0, cleared: 0, waveMax: WAVE_MAX, sideOpen: false,
    hp: 20, maxHp: 20, jelly: 0, earned: 0, score: 0, kills: 0, time: 0,
    phase: 'prep', prepT: 0, queue: [], waveT: 0, spawnI: 0,
    towers: [], enemies: [], shots: [], parts: [], pops: [], rings: [], twins: [], marks: [],
    combo: 0, comboT: 0, maxCombo: 0, fever: 0, feverOn: false, feverT: 0, feverCount: 0,
    buffs: { atk: 0, spd: 1, rushT: 0 },
    skills: { nova: 0, heal: 2, rush: 0 },
    sel: null, build: null, hover: null,
    maxStage: 0, novaFx: 0, mergeHinted: false,
    shake: 0, flash: 0, flashColor: '255,90,90',
    slotOpen: false, slotDone: false, slotReward: null,
    built: 0, maxLv: 0, twinSeen: 0, noDamage: true, newBadges: [],
    online: null, room: null, partner: null, sentAt: 0, lastStartAt: 0,
    rainT: 0
  };

  function diff() { return DIFFS[G.diff] || DIFFS.normal; }

  /* ══════════════════ 배경 그리기(정적) ══════════════════ */
  function paintBackdrop() {
    var T = V.tile, W = V.w, H = V.h;
    var c = bctx;
    c.clearRect(0, 0, W, H);
    /* 잔디 */
    var g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#4BD489');
    g.addColorStop(0.55, '#33B76F');
    g.addColorStop(1, '#1E8A54');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    /* 체크 무늬 */
    for (var r = 0; r < ROWS; r += 1) {
      for (var col = 0; col < COLS; col += 1) {
        if ((r + col) % 2 === 0) {
          c.fillStyle = 'rgba(255,255,255,.045)';
          c.fillRect(col * T, r * T, T, T);
        }
      }
    }
    /* 풀 포기 몇 개 */
    var rng = mulberry(20261201);
    for (var i = 0; i < 120; i += 1) {
      var x = rng() * W, y = rng() * H;
      c.strokeStyle = 'rgba(8,80,45,' + (0.12 + rng() * 0.16).toFixed(2) + ')';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 2, y - 4, x + (rng() * 6 - 3), y - 7);
      c.stroke();
    }

    /* 꽃밭 장식 — 길이 아닌 칸에만 */
    var fr = mulberry(777123);
    var free = [];
    for (var rr = 0; rr < ROWS; rr += 1) {
      for (var cc = 0; cc < COLS; cc += 1) {
        if (!PATH_KEY[key(cc, rr)]) free.push([cc, rr]);
      }
    }
    var FC = ['#FF8FA8', '#FFD86B', '#FFFFFF', '#C9A6FF', '#8FE9D0'];
    for (var f = 0; f < 24; f += 1) {
      if (!free.length) break;
      var sp = free[Math.floor(fr() * free.length)];
      var fx = (sp[0] + 0.5 + fr() * 0.62 - 0.31) * T;
      var fy = (sp[1] + 0.5 + fr() * 0.62 - 0.31) * T;
      var col = FC[Math.floor(fr() * FC.length)];
      var pr = T * (0.05 + fr() * 0.03);
      c.save();
      c.translate(fx, fy);
      c.fillStyle = 'rgba(10,80,45,.18)';
      c.beginPath(); c.ellipse(0, pr * 1.6, pr * 1.5, pr * 0.7, 0, 0, TAU); c.fill();
      c.fillStyle = col;
      for (var pt = 0; pt < 5; pt += 1) {
        var pa = pt / 5 * TAU;
        c.beginPath(); c.arc(Math.cos(pa) * pr, Math.sin(pa) * pr, pr * 0.78, 0, TAU); c.fill();
      }
      c.fillStyle = '#FFC53D';
      c.beginPath(); c.arc(0, 0, pr * 0.62, 0, TAU); c.fill();
      c.restore();
    }

    /* 길 — 옆길을 먼저 깔고 본길을 덮어 합류부가 자연스럽게 */
    if (G.sideOpen) drawRoad(c, makeRoute(SIDE_HEAD.concat([MAIN[MERGE_IDX]])), false);
    drawRoad(c, ROUTES.main, true);

    /* 기지 둥지 */
    var b = cellXY(BASE_CELL);
    c.save();
    c.translate(b.x, b.y);
    c.fillStyle = 'rgba(0,0,0,.22)';
    c.beginPath(); c.ellipse(0, T * 0.26, T * 0.42, T * 0.16, 0, 0, TAU); c.fill();
    c.fillStyle = '#C98B3C';
    c.beginPath(); c.ellipse(0, T * 0.1, T * 0.46, T * 0.3, 0, 0, TAU); c.fill();
    c.strokeStyle = '#8B5A1E';
    c.lineWidth = Math.max(1.4, T * 0.03);
    for (var s = 0; s < 10; s += 1) {
      var a0 = s / 10 * TAU;
      c.beginPath();
      c.moveTo(Math.cos(a0) * T * 0.16, T * 0.1 + Math.sin(a0) * T * 0.1);
      c.lineTo(Math.cos(a0) * T * 0.46, T * 0.1 + Math.sin(a0) * T * 0.3);
      c.stroke();
    }
    c.restore();

    /* 가장자리 살짝 어둡게 */
    var vg = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(4,40,26,0)');
    vg.addColorStop(1, 'rgba(4,36,24,.28)');
    c.fillStyle = vg;
    c.fillRect(0, 0, W, H);

    /* 입구 문 */
    var en = cellXY(MAIN[1]);
    c.save();
    c.translate(en.x - T * 0.42, en.y);
    c.fillStyle = '#3B2A5C';
    c.beginPath();
    c.moveTo(T * 0.5, -T * 0.52);
    c.quadraticCurveTo(T * 0.86, 0, T * 0.5, T * 0.52);
    c.quadraticCurveTo(0, T * 0.36, 0, 0);
    c.quadraticCurveTo(0, -T * 0.36, T * 0.5, -T * 0.52);
    c.fill();
    c.fillStyle = 'rgba(160,110,255,.5)';
    c.beginPath(); c.ellipse(T * 0.34, 0, T * 0.2, T * 0.34, 0, 0, TAU); c.fill();
    c.restore();

    /* 옆길 입구 표시 */
    if (G.sideOpen) {
      var s0 = cellXY(SIDE_HEAD[2]);
      c.save();
      c.fillStyle = 'rgba(255,95,109,.85)';
      c.beginPath(); c.arc(s0.x, s0.y - T * 0.42, T * 0.14, 0, TAU); c.fill();
      c.fillStyle = '#FFF';
      c.font = 'bold ' + Math.round(T * 0.22) + 'px sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('!', s0.x, s0.y - T * 0.42);
      c.restore();
    }
  }

  function drawRoad(c, route, isMain) {
    var T = V.tile;
    var pts = route.cells.map(function (p) { return cellXY(p); });
    c.save();
    c.lineJoin = 'round';
    c.lineCap = 'round';
    /* 테두리 */
    c.strokeStyle = isMain ? '#6B4A1E' : '#8A3A32';
    c.lineWidth = T * 0.94;
    c.beginPath();
    pts.forEach(function (p, i) { if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); });
    c.stroke();
    /* 흙 */
    c.strokeStyle = isMain ? '#EFE0BE' : '#F3D3C8';
    c.lineWidth = T * 0.78;
    c.stroke();
    /* 가운데 밝은 길 */
    c.strokeStyle = isMain ? 'rgba(255,255,255,.5)' : 'rgba(255,255,255,.42)';
    c.lineWidth = T * 0.1;
    c.setLineDash([T * 0.18, T * 0.26]);
    c.stroke();
    c.setLineDash([]);
    c.restore();
  }

  /* ══════════════════ 타워 ══════════════════ */
  function towerAt(c, r) {
    for (var i = 0; i < G.towers.length; i += 1) {
      var t = G.towers[i];
      if (t.c === c && t.r === r) return t;
    }
    return null;
  }
  function canBuild(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return false;
    if (PATH_KEY[key(c, r)]) return false;
    if (towerAt(c, r)) return false;
    return true;
  }
  function towerValue(t) { var d = TOWERS[t.type]; return d.value || Math.round((d.cost || 50) * 1.5); }
  function auraBonus(t) {
    var n = 0;
    for (var i = 0; i < G.towers.length; i += 1) {
      var o = G.towers[i];
      if (o === t || o.type !== 'stroller') continue;
      if (Math.hypot(o.x1 - t.x1, o.y1 - t.y1) <= TOWERS.stroller.range) { n += 1; if (n >= 2) break; }
    }
    return { dmg: 0.16 * n, rate: 0.1 * n, n: n };
  }
  function towerStat(t) {
    var def = TOWERS[t.type];
    var dmg = def.dmg, interval = def.interval, range = def.range;
    if (def.dmg > 0) {
      var ab = auraBonus(t);
      dmg *= (1 + ab.dmg + G.buffs.atk);
      interval *= (1 - Math.min(0.4, ab.rate));
      interval /= G.buffs.spd;
      if (G.feverOn) dmg *= 2;
    }
    return { dmg: dmg, interval: interval, range: range, dps: interval > 0 ? dmg / interval : 0 };
  }

  function placeTower(type, c, r) {
    var def = TOWERS[type];
    if (!def || def.stage !== 1) return false;
    if (!canBuild(c, r)) return false;
    if (G.jelly < def.cost) { SFX.ui(); banner('별젤리가 모자라요'); return false; }
    G.jelly -= def.cost;
    var p = cellXY([c, r]);
    var t = {
      type: type, c: c, r: r, x: p.x, y: p.y, x1: c, y1: r, cd: 0.2,
      angle: -Math.PI / 2, spent: def.cost, kills: 0, pop: 0
    };
    G.towers.push(t);
    G.built += 1;
    SAVE.stats.maxTowers = Math.max(SAVE.stats.maxTowers, G.built);
    SAVE.stats.maxStage = Math.max(SAVE.stats.maxStage || 1, 1);
    SFX.build();
    ring(p.x, p.y, def.color, 0.45);
    G.sel = t; G.build = null;
    if (window.navigator.vibrate) { try { window.navigator.vibrate(12); } catch (e) { } }
    if (stageOf(t.type) === 1 && !G.mergeHinted) {
      G.mergeHinted = true;
      setTimeout(function () { banner('같은 쪽쪽이 두 개를 탭해서 합성해요!'); }, 900);
    }
    checkCodex();
    renderDock();
    updateHud(true);
    return true;
  }

  /* 같은 단계 타워 두 개를 하나로 — 다음 단계로 진화 */
  function mergeTowers(a, b) {
    if (!canMerge(a, b)) return false;
    var next = nextType(a.type);
    var def = TOWERS[next];
    var keep = b;
    var t = {
      type: next, c: keep.c, r: keep.r, x: keep.x, y: keep.y, x1: keep.c, y1: keep.r,
      cd: 0.12, angle: keep.angle, spent: (a.spent || 0) + (b.spent || 0),
      kills: (a.kills || 0) + (b.kills || 0), pop: 0.45
    };
    G.towers = G.towers.filter(function (x) { return x !== a && x !== b; });
    G.towers.push(t);
    G.jelly += 6 * def.stage;
    G.earned += 6 * def.stage;
    SAVE.stats.merges = (SAVE.stats.merges || 0) + 1;
    SAVE.stats.maxStage = Math.max(SAVE.stats.maxStage || 1, def.stage);
    G.maxStage = Math.max(G.maxStage || 1, def.stage);
    G.score += 60 * def.stage;
    G.sel = t;
    SFX.up(); SFX.twin();
    ring(t.x, t.y, def.color, 0.55);
    ring(t.x, t.y, '#FFE066', 0.9, V.tile * 1.25);
    popup(t.x, t.y - V.tile * 0.5, def.name + ' 완성!', '#FFF3B0', 1.2);
    boom(t.x, t.y, 10, def.color);
    banner(def.name + ' 완성! ' + (def.stage === 5 ? '🎉 최강 유모차!' : ''));
    if (def.stage >= 4) flashScreen('255,220,120', 0.3);
    if (window.navigator.vibrate) { try { window.navigator.vibrate([10, 26, 16]); } catch (e) { } }
    checkCodex(); writeSave(); queueCloud();
    showInspect(t); updateHud(true); renderDock(); drawPortrait(true);
    return true;
  }

  function nearestMergePartner(t) {
    if (!t || stageOf(t.type) >= STAGE_MAX) return null;
    var best = null, bd = Infinity;
    for (var i = 0; i < G.towers.length; i += 1) {
      var o = G.towers[i];
      if (!canMerge(t, o)) continue;
      var d = Math.hypot(o.x - t.x, o.y - t.y);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  function mergeSelected() {
    if (!G.sel || G.towers.indexOf(G.sel) === -1) { SFX.ui(); banner('합성할 타워를 먼저 탭해 주세요'); return false; }
    if (stageOf(G.sel.type) >= STAGE_MAX) { SFX.ui(); banner('유모차는 최고 단계예요!'); return false; }
    var p = nearestMergePartner(G.sel);
    if (!p) {
      SFX.ui();
      banner(TOWERS[G.sel.type].name + '를 하나 더 세워야 ' + TOWERS[nextType(G.sel.type)].name + '로 합성돼요');
      return false;
    }
    return mergeTowers(G.sel, p);
  }

  function sellTower(t) {
    if (!t) return;
    var back = Math.round(t.spent * 0.6);
    G.jelly += back;
    G.towers = G.towers.filter(function (x) { return x !== t; });
    G.sel = null;
    hideInspect();
    SFX.ui();
    popup(t.x, t.y, '+' + back + ' ★', '#FFDD6B');
    updateHud(true);
    renderDock();
  }

  /* ══════════════════ 적 ══════════════════ */
  function waveCount(w) { return Math.round(6 + w * 1.7); }
  function buildQueue(w) {
    var rng = mulberry((G.seed + w * 7919) >>> 0);
    var q = [], t = 0.4;
    var count = waveCount(w);
    var gap = Math.max(0.32, 1.15 - w * 0.042);
    for (var i = 0; i < count; i += 1) {
      var roll = rng();
      var kind = 'normal';
      if (w >= 5 && roll > 0.82) kind = 'tank';
      else if (w >= 3 && roll > 0.64) kind = 'fast';
      var lane = (w >= 8 && rng() < 0.3) ? 'side' : 'main';
      q.push({ kind: kind, lane: lane, t: t });
      t += gap * (0.72 + rng() * 0.6);
    }
    if (w === 10 || w === 20) {
      q.push({ kind: 'boss', lane: 'main', t: Math.max(3, t * 0.42) });
    }
    q.sort(function (a, b) { return a.t - b.t; });
    return q;
  }

  function spawnEnemy(kind, lane) {
    var k = KIND[kind], D = diff();
    var scale = Math.pow(1.155, G.wave - 1);
    var hp = Math.round(20 * scale * k.hp * D.hp);
    var spd = (1.02 + G.wave * 0.022) * k.spd * D.spd;
    var route = lane === 'side' ? ROUTES.side : ROUTES.main;
    var e = {
      kind: kind, route: lane, d: 0, hp: hp, maxHp: hp, spd: spd,
      r: k.r * (lane === 'side' ? 1 : 1), x: 0, y: 0, slowT: 0, hitT: 0,
      color: k.color, color2: k.color2, wob: Math.random() * TAU, alive: true,
      dmg: k.dmg, reward: Math.round((4 + G.wave * 1.15) * k.reward * D.jelly), boss: kind === 'boss'
    };
    var p = posAt(route, 0);
    e.x = p.x; e.y = p.y;
    G.enemies.push(e);
    if (e.boss) { banner('👑 밤샘 대장 등장!'); SFX.wave(); }
    return e;
  }

  function posAt(route, d) {
    var cells = route.cells, n = cells.length;
    if (d <= 0) return cellXY(cells[0]);
    if (d >= n - 1) return cellXY(cells[n - 1]);
    var i = Math.floor(d), f = d - i;
    var a = cellXY(cells[i]), b = cellXY(cells[i + 1]);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  }

  function findTarget(t, range) {
    var best = null, bd = -1;
    for (var i = 0; i < G.enemies.length; i += 1) {
      var e = G.enemies[i];
      if (!e.alive) continue;
      var d = Math.hypot(e.x - t.x, e.y - t.y) / V.tile;
      if (d > range) continue;
      if (e.d > bd) { bd = e.d; best = e; }
    }
    return best;
  }

  function fire(t, st, target) {
    var def = TOWERS[t.type];
    var ang = Math.atan2(target.y - t.y, target.x - t.x);
    t.angle = ang;
    t.pop = 0.16;
    G.shots.push({
      x: t.x + Math.cos(ang) * V.tile * 0.18,
      y: t.y + Math.sin(ang) * V.tile * 0.18,
      target: target, ang: ang, spd: 9.5, dmg: st.dmg, type: def.proj,
      splash: def.splash || 0, slow: def.slow || 0, color: def.color,
      tx: target.x, ty: target.y, life: 2.4, owner: t, rot: ang
    });
    SFX.shoot();
  }

  function hitEnemy(e, dmg, opts) {
    if (!e.alive) return;
    e.hp -= dmg;
    e.hitT = 0.12;
    popup(e.x, e.y - V.tile * 0.3, Math.round(dmg), opts && opts.crit ? '#FFE066' : '#FFFFFF', 0.5);
    if (opts && opts.slow) e.slowT = Math.max(e.slowT, 1.1);
    if (e.hp <= 0) killEnemy(e);
    else if (Math.random() < 0.35) SFX.hit();
  }

  function comboMult() { return 1 + Math.min(G.combo, 30) * 0.03; }

  function killEnemy(e) {
    if (!e.alive) return;
    e.alive = false;
    G.kills += 1;
    SAVE.stats.kills += 1;
    var jelly = Math.round(e.reward * comboMult());
    G.jelly += jelly;
    G.earned += jelly;
    SAVE.stats.totalJelly += jelly;
    G.score += Math.round(e.maxHp * 0.3 + KIND[e.kind].score * 3);
    popup(e.x, e.y - V.tile * 0.12, '+' + jelly, '#FFDD6B', 0.75);
    boom(e.x, e.y, e.boss ? 26 : 8, e.color);
    G.combo += 1;
    G.comboT = 2.6;
    if (G.combo > G.maxCombo) G.maxCombo = G.combo;
    SAVE.stats.maxCombo = Math.max(SAVE.stats.maxCombo, G.maxCombo);
    if (G.combo > 0 && G.combo % 10 === 0) {
      comboFx('COMBO ×' + G.combo);
      SFX.fever();
    }
    if (!G.feverOn) {
      G.fever = Math.min(100, G.fever + (e.boss ? 40 : 8));
      if (G.fever >= 100) startFever();
    }
    SFX.kill();
    /* 쌍둥이 지원 출격: 2% 1기, 1% 2기 */
    var roll = Math.random();
    if (roll < 0.02) spawnTwin(1);
    else if (roll < 0.03) spawnTwin(2);
    checkCodex();
  }

  function startFever() {
    G.feverOn = true;
    G.feverT = 7;
    G.fever = 0;
    G.feverCount += 1;
    if (G.feverCount >= 3) { SAVE.stats.fever3 = 1; }
    SFX.fever();
    var el = $('#feverFx');
    if (el) { el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; setTimeout(function () { el.hidden = true; }, 1500); }
    flashScreen('255,200,60', 0.25);
  }

  function spawnTwin(count) {
    var spots = [];
    for (var r = 0; r < ROWS; r += 1) {
      for (var c = 0; c < COLS; c += 1) {
        if (!canBuild(c, r)) continue;
        var p = cellXY([c, r]);
        if (distPathCellsSort(p) > 2.6) continue;
        spots.push([c, r]);
      }
    }
    if (!spots.length) return;
    for (var i = 0; i < count; i += 1) {
      var s = spots[Math.floor(Math.random() * spots.length)];
      var p2 = cellXY(s);
      G.twins.push({ x: p2.x, y: p2.y, c: s[0], r: s[1], life: 13, cd: 0.15, angle: 0, pop: 0 });
    }
    G.twinSeen += count;
    SAVE.stats.twins += count;
    banner(count > 1 ? '🐥🐥 토실 1호·2호 지원 출격!' : '🐥 토실 지원 출격!');
    SFX.twin();
    flashScreen('120,255,220', 0.3);
    ring(V.w * 0.5, V.h * 0.5, '#8BFFE0', 0.9);
    checkCodex();
  }
  function distPathCellsSort(p) {
    var best = 99;
    for (var i = 0; i < MAIN.length; i += 1) {
      var q = cellXY(MAIN[i]);
      var d = Math.hypot(q.x - p.x, q.y - p.y) / V.tile;
      if (d < best) best = d;
    }
    return best;
  }

  /* ══════════════════ 웨이브 진행 ══════════════════ */
  function beginGame(seed, online) {
    G.running = true; G.over = false; G.won = false; G.paused = false;
    G.seed = seed || 1; G.mode = online ? 'online' : 'solo'; G.online = online || null;
    G.wave = 0; G.cleared = 0; G.hp = diff().hpBase; G.maxHp = diff().hpBase;
    G.jelly = diff().start; G.earned = 0; G.score = 0; G.kills = 0; G.time = 0;
    G.phase = 'prep'; G.prepT = 14;
    G.towers = []; G.enemies = []; G.shots = []; G.parts = []; G.pops = []; G.rings = []; G.twins = [];
    G.combo = 0; G.comboT = 0; G.maxCombo = 0; G.fever = 0; G.feverOn = false; G.feverT = 0; G.feverCount = 0;
    G.buffs = { atk: 0, spd: 1, rushT: 0 };
    G.skills = { nova: 0, heal: 2, rush: 0 };
    G.sel = null; G.build = null; G.hover = null;
    G.built = 0; G.maxStage = 0; G.novaFx = 0; G.mergeHinted = false; G.twinSeen = 0; G.noDamage = true; G.newBadges = [];
    G.sideOpen = false; G.slotOpen = false; G.slotDone = false;
    G.partner = null; G.sentAt = 0;
    SAVE.stats.bestWave = Math.max(SAVE.stats.bestWave, G.cleared);
    hideOverlays();
    $('#splash').classList.remove('is-on');
    $('#hud').hidden = false;
    $('#dock').hidden = false;
    $('#hudWaveMax').textContent = WAVE_MAX;
    $('#hudMini').hidden = !online;
    hideInspect();
    paintBackdrop();
    renderDock();
    updateSkills(true);
    updateHud(true);
    drawPortrait(true);
    banner('쪽쪽이를 세우고 두 개씩 합성해요!');
    say('게임을 시작했어요. 아래 쪽쪽이 소환을 눌러 텃밭에 세우고, 같은 단계 두 개를 합성해 진화시켜요.');
    if (window.DFNet) window.DFNet.ready();
  }

  function startWave(early) {
    if (!G.running || G.phase !== 'prep') return;
    var bonus = early ? Math.max(0, Math.ceil(G.prepT)) * 3 : 0;
    if (bonus > 0) { G.jelly += bonus; popup(V.w * 0.5, V.h * 0.5, '빠른 호출 +' + bonus, '#FFDD6B'); }
    G.wave += 1;
    G.queue = buildQueue(G.wave);
    G.spawnI = 0; G.waveT = 0; G.phase = 'wave';
    if (G.wave >= 8 && !G.sideOpen) {
      G.sideOpen = true;
      paintBackdrop();
      banner('옆길이 열렸어요! 두 갈래로 몰려와요');
    } else {
      banner('WAVE ' + G.wave + (G.wave === 10 || G.wave === 20 ? ' · 보스!' : ''));
    }
    SFX.wave();
    updateHud(true);
  }

  function waveClear() {
    G.cleared = G.wave;
    SAVE.stats.bestWave = Math.max(SAVE.stats.bestWave, G.cleared);
    var bonus = Math.round((24 + G.wave * 7) * diff().jelly);
    G.jelly += bonus; G.earned += bonus; SAVE.stats.totalJelly += bonus;
    G.score += 70 + G.wave * 25;
    popup(V.w * 0.5, V.h * 0.42, '웨이브 클리어 +' + bonus + ' ★', '#8BFFD8', 1.3);
    SFX.clear();
    if (G.wave >= 10 && G.diff === 'hard') SAVE.stats.hard10 = 1;
    if (G.wave >= 10 && G.noDamage) SAVE.stats.perfect10 = 1;
    if (G.wave >= 3 && G.noDamage) SAVE.stats.perfect3 = 1;
    if (G.online) SAVE.stats.onlineWaves = Math.max(SAVE.stats.onlineWaves, G.cleared);
    checkCodex();
    if (G.wave >= WAVE_MAX) { victory(); return; }
    if (G.wave % 5 === 0) { openSlot(G.wave); return; }
    G.phase = 'prep';
    G.prepT = G.wave >= 12 ? 12 : 10;
    updateHud(true);
  }

  function victory() {
    G.won = true;
    endRun(false);
    /* 혼자 하는 텃밭 — 마지막 웨이브까지 지켜내면 토실이 축하 파티 */
    if (!G.online && window.TosiliParty) {
      window.TosiliParty.celebrate(WAVE_MAX, {
        unit: '웨이브',
        note: '텃밭을 끝까지 지켰어요! ' + WAVE_MAX + '웨이브를 모두 막아냈어요.',
        nextLabel: '결과 보기',
        onNext: function () {}
      });
    }
  }

  function gameOver() {
    endRun(false);
  }

  /* ══════════════════ 필살기 ══════════════════ */
  function useNova() {
    if (!G.running || G.paused || G.skills.nova > 0) return;
    G.skills.nova = 45;
    var dmg = 60 + G.wave * 10;
    G.enemies.forEach(function (e) { if (e.alive) hitEnemy(e, dmg, { crit: true }); });
    ring(V.w * 0.5, V.h * 0.5, '#FFE066', 1.0);
    ring(V.w * 0.5, V.h * 0.5, '#8BFFD8', 0.7);
    flashScreen('255,230,120', 0.45);
    G.shake = 0.4;
    G.novaFx = 0.9;
    banner('🌟 별똥별 세례!');
    SFX.nova();
    updateSkills(true);
  }
  function useHeal() {
    if (!G.running || G.paused || G.skills.heal <= 0) return;
    G.skills.heal -= 1;
    G.hp = Math.min(G.maxHp, G.hp + 4);
    var b = cellXY(BASE_CELL);
    ring(b.x, b.y, '#5CF3B0', 0.8);
    popup(b.x, b.y - V.tile * 0.6, '+4 기지', '#8BFFD8', 1);
    banner('🍼 기지 체력 회복 +4');
    SFX.heal();
    updateSkills(true);
    updateHud(true);
  }
  function useRush() {
    if (!G.running || G.paused || G.skills.rush > 0) return;
    G.skills.rush = 50;
    G.buffs.spd = 1.6;
    G.buffs.atk += 0.25;
    G.buffs.rushT = 10;
    G.towers.forEach(function (t) { ring(t.x, t.y, '#FFD23F', 0.4); });
    banner('⚡ 가속 버프! 10초');
    SFX.rush();
    updateSkills(true);
  }

  /* ══════════════════ 업적 ══════════════════ */
  function checkCodex() {
    var newly = [];
    CODEX.forEach(function (a) {
      if (SAVE.badges[a.id]) return;
      var ok = false;
      try { ok = !!a.test(); } catch (e) { ok = false; }
      if (ok) {
        SAVE.badges[a.id] = 1;
        SAVE.jelly += a.reward;
        G.jelly += a.reward;
        SAVE.stats.totalJelly += a.reward;
        SAVE.title = a.title;
        newly.push(a);
      }
    });
    if (!newly.length) return;
    newly.forEach(function (a) { G.newBadges.push(a); });
    writeSave(); queueCloud();
    SFX.unlock();
    banner('🏅 ' + newly.map(function (a) { return a.name; }).join(' · '));
    renderSplashStats();
    renderCodex();
  }

  /* ══════════════════ 슬롯머신 ══════════════════ */
  var SLOT_ITEMS = [
    { k: 'jelly', ico: '🍬', name: '별젤리 +160', w: 22 },
    { k: 'atk', ico: '💪', name: '공격력 +12%', w: 17 },
    { k: 'spd', ico: '⚡', name: '공속 +12%', w: 17 },
    { k: 'heal', ico: '❤️', name: '기지 +5', w: 14 },
    { k: 'nova', ico: '🌟', name: '별똥별 즉시', w: 12 },
    { k: 'twin', ico: '🐥', name: '쌍둥이 1회', w: 10 },
    { k: 'gem', ico: '💎', name: '보너스 +260', w: 8 }
  ];
  function pickSlot() {
    var tot = 0;
    SLOT_ITEMS.forEach(function (i) { tot += i.w; });
    var r = Math.random() * tot;
    for (var i = 0; i < SLOT_ITEMS.length; i += 1) {
      r -= SLOT_ITEMS[i].w;
      if (r <= 0) return SLOT_ITEMS[i];
    }
    return SLOT_ITEMS[0];
  }

  function openSlot(w) {
    G.paused = true;
    G.slotOpen = true; G.slotDone = false;
    $('#slotLead').textContent = w + '웨이브를 막았어요! 세 칸이 맞으면 보상이 커져요.';
    $('#slotResult').textContent = '돌려서 보너스를 받아요';
    ['#reel0', '#reel1', '#reel2'].forEach(function (sel, i) {
      var el = $(sel);
      if (!el) return;
      el.classList.remove('is-hit', 'is-spin');
      el.firstElementChild.textContent = SLOT_ITEMS[(i + 2) % SLOT_ITEMS.length].ico;
    });
    var btn = $('#slotTake');
    btn.textContent = '돌리기';
    btn.disabled = false;
    G.slotReward = null;
    $('#slot').hidden = false;
  }

  function spinSlot() {
    if (G.slotDone) { closeSlot(); return; }
    var btn = $('#slotTake');
    btn.disabled = true;
    var results = [pickSlot(), pickSlot(), pickSlot()];
    var stopped = [false, false, false];
    var sels = ['#reel0', '#reel1', '#reel2'];
    sels.forEach(function (s) { $(s).classList.add('is-spin'); });
    var tick = setInterval(function () {
      sels.forEach(function (s, i) {
        if (stopped[i]) return;
        $(s).firstElementChild.textContent = SLOT_ITEMS[Math.floor(Math.random() * SLOT_ITEMS.length)].ico;
      });
    }, 70);
    sels.forEach(function (s, i) {
      setTimeout(function () {
        stopped[i] = true;
        var el = $(s);
        el.classList.remove('is-spin');
        el.classList.add('is-hit');
        el.firstElementChild.textContent = results[i].ico;
        SFX.slot();
        if (i === 2) {
          clearInterval(tick);
          finishSlot(results);
        }
      }, 700 + i * 380);
    });
  }

  function finishSlot(results) {
    var same = 0;
    if (results[0].k === results[1].k) same += 1;
    if (results[1].k === results[2].k) same += 1;
    if (results[0].k === results[2].k) same += 1;
    var jackpot = results[0].k === results[1].k && results[1].k === results[2].k;
    var mult = jackpot ? 3 : (same >= 1 ? 1.5 : 1);
    var msg = [];
    var seen = {};
    results.forEach(function (r) {
      if (seen[r.k]) return;
      seen[r.k] = 1;
      applySlotReward(r, mult);
      msg.push(r.final || r.name);
    });
    if (jackpot) {
      SAVE.stats.jackpots += 1;
      G.score += 400;
      msg.push('🎉 잭팟! 보너스 세 배');
      SFX.win();
      for (var i = 0; i < 4; i += 1) ring(V.w * 0.5, V.h * 0.5, '#FFE066', 0.8 + i * 0.15);
      flashScreen('255,220,110', 0.4);
      checkCodex();
    } else if (same >= 1) {
      msg.push('두 칸 일치! 보상 1.5배');
      SFX.clear();
    } else {
      SFX.ui();
    }
    G.slotDone = true;
    $('#slotResult').innerHTML = msg.join('<br>');
    var btn = $('#slotTake');
    btn.textContent = '계속 지키기';
    btn.disabled = false;
    updateHud(true);
  }

  function applySlotReward(r, mult) {
    if (r.k === 'jelly' || r.k === 'gem') {
      var n = Math.round((r.k === 'gem' ? 260 : 160) * mult);
      G.jelly += n; G.earned += n; SAVE.stats.totalJelly += n;
      popup(V.w * 0.5, V.h * 0.55, '+' + n + ' ★', '#FFDD6B', 1.4);
      r.final = '별젤리 +' + n;
    } else if (r.k === 'atk') {
      G.buffs.atk += 0.12 * mult;
      r.final = '공격력 +' + Math.round(12 * mult) + '%';
    } else if (r.k === 'spd') {
      G.buffs.spd = Math.min(1.8, G.buffs.spd + 0.12 * mult);
      r.final = '공속 +' + Math.round(12 * mult) + '%';
    } else if (r.k === 'heal') {
      var hv = Math.round(5 * mult);
      G.hp = Math.min(G.maxHp, G.hp + hv);
      r.final = '기지 +' + hv;
    } else if (r.k === 'nova') {
      G.skills.nova = 0;
      r.final = '별똥별 준비 완료';
    } else if (r.k === 'twin') {
      var tn = mult >= 3 ? 2 : 1;
      spawnTwin(tn);
      r.final = '쌍둥이 ' + tn + '기 출격';
    }
    updateSkills(true);
  }

  function closeSlot() {
    $('#slot').hidden = true;
    G.slotOpen = false;
    G.slotDone = false;
    G.paused = false;
    G.lastFrame = performance.now();
    G.phase = 'prep';
    G.prepT = 10;
    updateHud(true);
  }

  /* ══════════════════ 진행 ══════════════════ */
  function update(dt) {
    G.time += dt;
    if (G.buffs.rushT > 0) {
      G.buffs.rushT -= dt;
      if (G.buffs.rushT <= 0) {
        G.buffs.rushT = 0;
        G.buffs.spd = 1;
        G.buffs.atk = Math.max(0, G.buffs.atk - 0.25);
      }
    }
    if (G.skills.nova > 0) G.skills.nova = Math.max(0, G.skills.nova - dt);
    if (G.skills.rush > 0) G.skills.rush = Math.max(0, G.skills.rush - dt);

    if (G.feverOn) {
      G.feverT -= dt;
      if (G.feverT <= 0) { G.feverOn = false; G.fever = 0; }
    }
    if (G.comboT > 0) {
      G.comboT -= dt;
      if (G.comboT <= 0) { G.combo = 0; }
    }
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt);
    if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 2.4);
    if (G.novaFx > 0) G.novaFx = Math.max(0, G.novaFx - dt);

    /* 웨이브 */
    if (G.phase === 'prep') {
      G.prepT -= dt;
      if (G.prepT <= 0) startWave(false);
    } else if (G.phase === 'wave') {
      G.waveT += dt;
      while (G.spawnI < G.queue.length && G.queue[G.spawnI].t <= G.waveT) {
        var s = G.queue[G.spawnI];
        spawnEnemy(s.kind, s.lane);
        G.spawnI += 1;
      }
      if (G.spawnI >= G.queue.length && G.enemies.length === 0) waveClear();
    }

    /* 적 */
    for (var i = G.enemies.length - 1; i >= 0; i -= 1) {
      var e = G.enemies[i];
      if (!e.alive) { G.enemies.splice(i, 1); continue; }
      if (e.slowT > 0) e.slowT -= dt;
      if (e.hitT > 0) e.hitT -= dt;
      var sp = e.spd * (e.slowT > 0 ? 0.55 : 1);
      e.d += sp * dt;
      var route = e.route === 'side' ? ROUTES.side : ROUTES.main;
      if (e.d >= route.len) {
        leak(e);
        G.enemies.splice(i, 1);
        continue;
      }
      var p = posAt(route, e.d);
      e.x = p.x; e.y = p.y;
    }

    /* 타워 */
    for (var j = 0; j < G.towers.length; j += 1) {
      var t = G.towers[j];
      if (t.pop > 0) t.pop = Math.max(0, t.pop - dt);
      var st = towerStat(t);
      if (!TOWERS[t.type].proj) { t.angle += dt * 0.9; continue; }
      t.cd -= dt;
      if (t.cd > 0) continue;
      var target = findTarget(t, st.range);
      if (!target) continue;
      t.cd = Math.max(0.12, st.interval);
      fire(t, st, target);
    }

    /* 쌍둥이 지원 */
    for (var k = G.twins.length - 1; k >= 0; k -= 1) {
      var tw = G.twins[k];
      tw.life -= dt;
      if (tw.life <= 0) { G.twins.splice(k, 1); continue; }
      tw.cd -= dt;
      if (tw.pop > 0) tw.pop = Math.max(0, tw.pop - dt);
      if (tw.cd > 0) continue;
      var tfake = { x: tw.x, y: tw.y };
      var tt = findTarget(tfake, 3.1);
      if (!tt) continue;
      tw.cd = 0.32;
      tw.angle = Math.atan2(tt.y - tw.y, tt.x - tw.x);
      tw.pop = 0.18;
      G.shots.push({
        x: tw.x, y: tw.y, target: tt, ang: tw.angle, spd: 12, dmg: 34 + G.wave * 2,
        type: 'bottle', splash: 0.4, slow: 0, color: '#8BFFE0', tx: tt.x, ty: tt.y,
        life: 2.2, owner: null, rot: tw.angle
      });
    }

    /* 투사체 */
    for (var m = G.shots.length - 1; m >= 0; m -= 1) {
      var sh = G.shots[m];
      sh.life -= dt;
      if (sh.life <= 0) { G.shots.splice(m, 1); continue; }
      var tx = sh.target && sh.target.alive ? sh.target.x : sh.tx;
      var ty = sh.target && sh.target.alive ? sh.target.y : sh.ty;
      sh.tx = tx; sh.ty = ty;
      var dx = tx - sh.x, dy = ty - sh.y;
      var dd = Math.hypot(dx, dy);
      var step = sh.spd * V.tile * dt;
      if (dd <= step || dd < V.tile * 0.12) {
        impact(sh, tx, ty);
        G.shots.splice(m, 1);
        continue;
      }
      sh.x += dx / dd * step;
      sh.y += dy / dd * step;
      sh.rot = Math.atan2(dy, dx);
    }

    /* 파티클 */
    for (var pi = G.parts.length - 1; pi >= 0; pi -= 1) {
      var pa = G.parts[pi];
      pa.life -= dt;
      if (pa.life <= 0) { G.parts.splice(pi, 1); continue; }
      pa.x += pa.vx * dt;
      pa.y += pa.vy * dt;
      pa.vy += 420 * dt;
    }
    for (var qi = G.pops.length - 1; qi >= 0; qi -= 1) {
      var po = G.pops[qi];
      po.life -= dt;
      if (po.life <= 0) { G.pops.splice(qi, 1); continue; }
      po.y -= 26 * dt;
    }
    for (var ri = G.rings.length - 1; ri >= 0; ri -= 1) {
      var rg = G.rings[ri];
      rg.life -= dt;
      if (rg.life <= 0) G.rings.splice(ri, 1);
    }
  }

  function impact(sh, x, y) {
    if (sh.splash > 0) {
      ring(x, y, sh.color, 0.28, sh.splash * V.tile);
      for (var i = 0; i < G.enemies.length; i += 1) {
        var e = G.enemies[i];
        if (!e.alive) continue;
        var d = Math.hypot(e.x - x, e.y - y) / V.tile;
        if (d <= sh.splash) hitEnemy(e, sh.dmg * (d < 0.4 ? 1 : 0.62), { slow: sh.slow, crit: false });
      }
      boom(x, y, 6, sh.color);
    } else {
      if (sh.target && sh.target.alive) hitEnemy(sh.target, sh.dmg, {});
    }
  }

  function leak(e) {
    G.hp -= e.dmg;
    G.noDamage = false;
    G.shake = 0.5;
    flashScreen('255,70,80', 0.5);
    SFX.leak(); SFX.hurt();
    var b = cellXY(BASE_CELL);
    popup(b.x, b.y - V.tile * 0.4, '-' + e.dmg, '#FF9AA2', 1);
    if (window.navigator.vibrate) { try { window.navigator.vibrate([30, 40, 30]); } catch (err) { } }
    updateHud(true);
    if (G.hp <= 0) { G.hp = 0; gameOver(); }
  }

  function boom(x, y, n, color) {
    for (var i = 0; i < n; i += 1) {
      var a = Math.random() * TAU, s = 40 + Math.random() * 160;
      G.parts.push({
        x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40,
        life: 0.35 + Math.random() * 0.45, r: 1.6 + Math.random() * 3, color: color
      });
    }
  }
  function popup(x, y, text, color, life) {
    G.pops.push({ x: x, y: y, text: String(text), color: color || '#FFF', life: life || 0.7, max: life || 0.7 });
  }
  function ring(x, y, color, life, radius) {
    G.rings.push({ x: x, y: y, color: color, life: life, max: life, r: radius || V.tile * 0.5 });
  }
  function flashScreen(rgb, amt) { G.flashColor = rgb; G.flash = amt; }

  /* ══════════════════ 그리기 ══════════════════ */
  function draw() {
    var T = V.tile;
    ctx.save();
    if (G.shake > 0) {
      var s = G.shake * 8;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
    ctx.clearRect(-20, -20, V.w + 40, V.h + 40);
    ctx.drawImage(bg, 0, 0, V.w, V.h);

    /* 건설 모드 칸 안내 */
    if (G.build) {
      ctx.save();
      for (var r = 0; r < ROWS; r += 1) {
        for (var c = 0; c < COLS; c += 1) {
          if (!canBuild(c, r)) continue;
          var p = cellXY([c, r]);
          ctx.fillStyle = 'rgba(255,255,255,.10)';
          ctx.strokeStyle = 'rgba(255,255,255,.35)';
          ctx.lineWidth = 1;
          roundRect(ctx, p.x - T * 0.42, p.y - T * 0.42, T * 0.84, T * 0.84, T * 0.14);
          ctx.fill(); ctx.stroke();
        }
      }
      ctx.restore();
      var hv = G.hover;
      if (hv && canBuild(hv.c, hv.r)) {
        var hp = cellXY([hv.c, hv.r]);
        var def = TOWERS[G.build];
        var rr = def.range * T;
        ctx.fillStyle = 'rgba(255,255,255,.14)';
        ctx.beginPath(); ctx.arc(hp.x, hp.y, rr, 0, TAU); ctx.fill();
        ctx.strokeStyle = def.color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(hp.x, hp.y, rr, 0, TAU); ctx.stroke();
        /* 실제 타워와 같은 스프라이트를 반투명으로 — 코드 도형은 쓰지 않는다 */
        ctx.globalAlpha = 0.62;
        if (!drawSprite(G.build, hp.x, hp.y + T * 0.02, T * 1.02)) {
          ctx.globalAlpha = 0.3;
          ctx.fillStyle = def.color;
          ctx.beginPath(); ctx.arc(hp.x, hp.y, T * 0.4, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(255,255,255,.9)';
        ctx.strokeStyle = def.color2;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(hp.x, hp.y, T * 0.46, 0, TAU); ctx.stroke();
      }
    }

    /* 선택 타워 사거리 */
    if (G.sel) {
      var st = towerStat(G.sel);
      ctx.fillStyle = 'rgba(255,220,120,.10)';
      ctx.beginPath(); ctx.arc(G.sel.x, G.sel.y, st.range * T, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,120,.75)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.arc(G.sel.x, G.sel.y, st.range * T, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#FFE066';
      roundRect(ctx, G.sel.x - T * 0.46, G.sel.y - T * 0.46, T * 0.92, T * 0.92, T * 0.16);
      ctx.stroke();
    }

    /* 기지 */
    drawBase();

    /* 타워 */
    for (var i = 0; i < G.towers.length; i += 1) drawTower(G.towers[i]);

    /* 합성 짝 하이라이트 — 같은 단계 타워 위에 뜬다 */
    if (G.sel && stageOf(G.sel.type) < STAGE_MAX) {
      var pulse = 0.5 + 0.5 * Math.sin(G.time * 5);
      for (var hi = 0; hi < G.towers.length; hi += 1) {
        var ht = G.towers[hi];
        if (!canMerge(G.sel, ht)) continue;
        ctx.save();
        ctx.strokeStyle = 'rgba(255,226,120,' + (0.5 + 0.4 * pulse).toFixed(3) + ')';
        ctx.lineWidth = Math.max(2, T * 0.065);
        ctx.setLineDash([T * 0.16, T * 0.12]);
        ctx.beginPath(); ctx.arc(ht.x, ht.y, T * (0.45 + 0.05 * pulse), 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.55 + 0.4 * pulse;
        ctx.fillStyle = '#FFE066';
        ctx.font = '900 ' + Math.round(T * 0.26) + "px 'Pretendard Variable',sans-serif";
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('+', ht.x, ht.y - T * 0.5 - pulse * T * 0.05);
        ctx.restore();
      }
    }

    /* 끌어서 합성 중인 타워 */
    if (drag && drag.active && drag.t && G.towers.indexOf(drag.t) !== -1) {
      var dc = cellOf(drag.x, drag.y);
      var over = towerAt(dc.c, dc.r);
      var okDrop = over && canMerge(drag.t, over);
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = okDrop ? 'rgba(255,226,120,.35)' : 'rgba(0,0,0,.18)';
      roundRect(ctx, (dc.c + 0.06) * T, (dc.r + 0.06) * T, T * 0.88, T * 0.88, T * 0.16);
      ctx.fill();
      ctx.globalAlpha = 0.9;
      drawSprite(drag.t.type, drag.x, drag.y, T * 1.04);
      ctx.restore();
    }

    /* 별똥별 — 크레용 토실이가 크게 내려앉는 연출 */
    if (G.novaFx > 0) {
      var nk = 1 - G.novaFx / 0.9;
      ctx.save();
      ctx.globalAlpha = clamp(G.novaFx / 0.9, 0, 1) * 0.95;
      drawSprite('tosili', V.w * 0.5, V.h * 0.42 - nk * V.h * 0.06, V.tile * (2.2 + nk * 1.6));
      ctx.restore();
    }

    /* 쌍둥이 지원 */
    for (var k = 0; k < G.twins.length; k += 1) drawTwin(G.twins[k]);

    /* 적 */
    for (var e = 0; e < G.enemies.length; e += 1) drawEnemy(G.enemies[e]);

    /* 투사체 */
    for (var sh = 0; sh < G.shots.length; sh += 1) drawShot(G.shots[sh]);

    /* 링 */
    for (var rr2 = 0; rr2 < G.rings.length; rr2 += 1) {
      var g = G.rings[rr2];
      var k2 = 1 - g.life / g.max;
      ctx.strokeStyle = g.color;
      ctx.globalAlpha = (1 - k2) * 0.9;
      ctx.lineWidth = Math.max(1.5, T * 0.07 * (1 - k2));
      ctx.beginPath(); ctx.arc(g.x, g.y, g.r * (0.6 + k2 * 1.6), 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    /* 파티클 */
    for (var pi = 0; pi < G.parts.length; pi += 1) {
      var pa = G.parts[pi];
      ctx.globalAlpha = clamp(pa.life / 0.6, 0, 1);
      ctx.fillStyle = pa.color;
      ctx.beginPath(); ctx.arc(pa.x, pa.y, pa.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* 숫자 팝업 */
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var qi = 0; qi < G.pops.length; qi += 1) {
      var po = G.pops[qi];
      var al = clamp(po.life / po.max, 0, 1);
      ctx.globalAlpha = al;
      ctx.font = '900 ' + Math.round(T * 0.26) + 'px ' + "'Pretendard Variable',sans-serif";
      ctx.lineWidth = Math.max(2, T * 0.06);
      ctx.strokeStyle = 'rgba(0,0,0,.55)';
      ctx.strokeText(po.text, po.x, po.y);
      ctx.fillStyle = po.color;
      ctx.fillText(po.text, po.x, po.y);
    }
    ctx.globalAlpha = 1;

    /* 피버 연출 */
    if (G.feverOn) {
      var fg = ctx.createRadialGradient(V.w / 2, V.h / 2, V.w * 0.2, V.w / 2, V.h / 2, V.w * 0.85);
      fg.addColorStop(0, 'rgba(255,190,60,0)');
      fg.addColorStop(1, 'rgba(255,140,30,' + (0.22 + 0.06 * Math.sin(G.time * 9)).toFixed(3) + ')');
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, V.w, V.h);
    }
    if (G.flash > 0) {
      ctx.fillStyle = 'rgba(' + G.flashColor + ',' + (G.flash * 0.45).toFixed(3) + ')';
      ctx.fillRect(0, 0, V.w, V.h);
    }

    /* 웨이브 예고 */
    if (G.phase === 'prep' && G.running) {
      ctx.save();
      ctx.globalAlpha = 0.92;
      var txt = 'WAVE ' + (G.wave + 1) + ' 준비 · ' + Math.ceil(G.prepT) + '초';
      ctx.font = '900 ' + Math.round(T * 0.28) + 'px ' + "'Pretendard Variable',sans-serif";
      var tw = ctx.measureText(txt).width;
      ctx.fillStyle = 'rgba(8,26,36,.72)';
      roundRect(ctx, V.w / 2 - tw / 2 - 12, V.h * 0.5 - T * 0.36, tw + 24, T * 0.52, T * 0.26);
      ctx.fill();
      ctx.fillStyle = '#FFF3D2';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, V.w / 2, V.h * 0.5 - T * 0.1);
      ctx.restore();
    }

    ctx.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function drawBase() {
    var T = V.tile;
    var b = cellXY(BASE_CELL);
    var hpPct = G.running ? clamp(G.hp / G.maxHp, 0, 1) : 1;
    var bob = Math.sin(G.time * 2.2) * T * 0.02;
    var hurt = G.hp <= G.maxHp * 0.3;
    var heroY = b.y - T * 0.04 + bob;
    var heroH = T * 1.16;
    ctx.save();
    ctx.translate(b.x, b.y);
    /* 체력 고리 */
    ctx.beginPath();
    ctx.arc(0, T * 0.04, T * 0.5, -Math.PI / 2, -Math.PI / 2 + TAU * hpPct);
    ctx.strokeStyle = hpPct > 0.5 ? '#5CF3B0' : (hpPct > 0.25 ? '#FFD23F' : '#FF5F6D');
    ctx.lineWidth = Math.max(2.5, T * 0.07);
    ctx.stroke();
    /* 영웅 자리 빛 */
    var gb = ctx.createRadialGradient(0, 0, T * 0.1, 0, 0, T * 0.62);
    gb.addColorStop(0, 'rgba(255,240,180,.34)');
    gb.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = gb;
    ctx.beginPath(); ctx.arc(0, 0, T * 0.62, 0, TAU); ctx.fill();
    /* 그림자 */
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.beginPath(); ctx.ellipse(0, T * 0.34, T * 0.33, T * 0.11, 0, 0, TAU); ctx.fill();
    ctx.restore();

    /* 크레용 손그림 원본 토실이 — 기지를 지키는 메인 영웅 */
    ctx.save();
    if (hurt) ctx.globalAlpha = 0.82 + 0.18 * Math.abs(Math.sin(G.time * 3));
    if (!drawSprite('tosili', b.x, heroY, heroH)) {
      drawFaceOn(ctx, b.x, b.y, T * 0.34, {
        color: '#FFF2C9', color2: '#E8C97A', pale: '#FFFFFF'
      }, hurt ? 'hurt' : 'normal', G.time, true);
    }
    ctx.restore();

    /* 왕관 */
    ctx.save();
    ctx.translate(b.x, heroY - heroH * 0.47);
    ctx.fillStyle = '#FFD23F';
    ctx.strokeStyle = '#8A5E00';
    ctx.lineWidth = Math.max(1.2, T * 0.023);
    ctx.beginPath();
    ctx.moveTo(-T * 0.15, 0);
    ctx.lineTo(-T * 0.1, -T * 0.12);
    ctx.lineTo(-T * 0.01, -T * 0.05);
    ctx.lineTo(T * 0.06, -T * 0.13);
    ctx.lineTo(T * 0.14, -T * 0.01);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawTower(t) {
    var T = V.tile;
    var def = TOWERS[t.type];
    var pop = t.pop > 0 ? 1 - t.pop / 0.16 * 0.08 : 1;
    /* 그림자·받침 */
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.24)';
    ctx.beginPath(); ctx.ellipse(t.x, t.y + T * 0.24, T * 0.34, T * 0.13, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(20,60,45,.55)';
    roundRect(ctx, t.x - T * 0.32, t.y + T * 0.14, T * 0.64, T * 0.16, T * 0.08);
    ctx.fill();
    ctx.restore();

    var bob = Math.sin(G.time * 2 + (t.c + t.r)) * T * 0.012;
    if (!drawSprite(t.type, t.x, t.y + T * 0.03 + bob, T * 1.04 * pop)) {
      drawTowerBody(t.x, t.y + bob, T * 0.33 * pop, def, stageOf(t.type), t.angle, t.pop, true);
    }
    /* 사격 방향 점 */
    if (def.proj && t.pop > 0) {
      var mx = t.x + Math.cos(t.angle) * T * 0.34;
      var my = t.y + Math.sin(t.angle) * T * 0.34;
      ctx.fillStyle = 'rgba(255,240,170,.9)';
      ctx.beginPath(); ctx.arc(mx, my, T * 0.07 * (t.pop / 0.16), 0, TAU); ctx.fill();
    }

    /* 단계 핍 (1~5) */
    var stage = stageOf(t.type);
    var w = stage * T * 0.085;
    for (var si = 0; si < stage; si += 1) {
      ctx.fillStyle = stage >= 5 ? '#FFDD6B' : (si + 1 === stage ? '#FFD23F' : 'rgba(255,255,255,.55)');
      ctx.beginPath();
      ctx.arc(t.x - w / 2 + si * T * 0.085 + T * 0.042, t.y + T * 0.36, T * 0.03, 0, TAU);
      ctx.fill();
    }
    if (TOWERS[t.type].aura) {
      ctx.save();
      ctx.globalAlpha = 0.22 + 0.12 * Math.sin(G.time * 3 + t.c);
      ctx.strokeStyle = '#FFD23F';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(t.x, t.y, T * 2.2, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  }

  /* 토실이 몸통 (게임판용) */
  function drawTowerBody(x, y, r, def, lv, angle, pop, animate) {
    var ctx2 = ctx;
    ctx2.save();
    ctx2.translate(x, y);
    /* 몸통 */
    var g = ctx2.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.1, 0, 0, r * 1.25);
    g.addColorStop(0, def.pale || '#FFFFFF');
    g.addColorStop(0.32, def.color);
    g.addColorStop(1, def.color2);
    ctx2.fillStyle = g;
    ctx2.beginPath(); ctx2.arc(0, 0, r, 0, TAU); ctx2.fill();
    ctx2.lineWidth = Math.max(1.4, r * 0.14);
    ctx2.strokeStyle = 'rgba(10,40,30,.55)';
    ctx2.stroke();
    /* 날개 */
    ctx2.fillStyle = def.color2;
    var fl = Math.sin(G.time * 6 + x * 0.05) * 0.14;
    ctx2.beginPath(); ctx2.ellipse(-r * 0.86, r * 0.12, r * 0.2, r * 0.32, -0.35 - fl, 0, TAU); ctx2.fill();
    ctx2.beginPath(); ctx2.ellipse(r * 0.86, r * 0.12, r * 0.2, r * 0.32, 0.35 + fl, 0, TAU); ctx2.fill();
    /* 눈 */
    ctx2.fillStyle = '#20202A';
    ctx2.beginPath(); ctx2.arc(-r * 0.32, -r * 0.1, r * 0.15, 0, TAU); ctx2.arc(r * 0.32, -r * 0.1, r * 0.15, 0, TAU); ctx2.fill();
    ctx2.fillStyle = '#FFFFFF';
    ctx2.beginPath(); ctx2.arc(-r * 0.36, -r * 0.16, r * 0.055, 0, TAU); ctx2.arc(r * 0.28, -r * 0.16, r * 0.055, 0, TAU); ctx2.fill();
    /* 부리 */
    ctx2.fillStyle = '#FFA62B';
    ctx2.beginPath();
    ctx2.moveTo(-r * 0.13, r * 0.2);
    ctx2.lineTo(r * 0.13, r * 0.2);
    ctx2.lineTo(0, r * 0.42);
    ctx2.closePath(); ctx2.fill();
    /* 볼 */
    ctx2.fillStyle = 'rgba(255,110,140,.35)';
    ctx2.beginPath(); ctx2.arc(-r * 0.56, r * 0.24, r * 0.15, 0, TAU); ctx2.arc(r * 0.56, r * 0.24, r * 0.15, 0, TAU); ctx2.fill();
    /* 타입별 장식 */
    if (def.role === '균형') {
      ctx2.fillStyle = '#7CF7C0';
      ctx2.beginPath();
      ctx2.ellipse(r * 0.1, -r * 0.95, r * 0.16, r * 0.3, 0.5, 0, TAU);
      ctx2.fill();
    } else if (def.role === '스피드') {
      ctx2.strokeStyle = 'rgba(180,240,255,.9)';
      ctx2.lineWidth = Math.max(1, r * 0.1);
      ctx2.beginPath(); ctx2.moveTo(-r * 0.2, -r * 1.05); ctx2.quadraticCurveTo(0, -r * 1.35, r * 0.3, -r * 1.02); ctx2.stroke();
    } else if (def.role === '파워') {
      ctx2.strokeStyle = '#7A1020';
      ctx2.lineWidth = Math.max(1.2, r * 0.11);
      ctx2.beginPath(); ctx2.moveTo(-r * 0.5, -r * 0.4); ctx2.lineTo(-r * 0.16, -r * 0.22); ctx2.stroke();
      ctx2.beginPath(); ctx2.moveTo(r * 0.5, -r * 0.4); ctx2.lineTo(r * 0.16, -r * 0.22); ctx2.stroke();
    } else if (def.role === '범위') {
      for (var i = 0; i < 5; i += 1) {
        var a = i / 5 * TAU + G.time * 0.4;
        ctx2.fillStyle = '#FFE9FF';
        ctx2.beginPath();
        ctx2.arc(Math.cos(a) * r * 0.5, -r * 0.95 + Math.sin(a) * r * 0.14, r * 0.1, 0, TAU);
        ctx2.fill();
      }
    } else if (def.role === '지원') {
      ctx2.fillStyle = '#FFF3B0';
      ctx2.beginPath();
      ctx2.arc(0, -r * 1.05, r * 0.12, 0, TAU);
      ctx2.fill();
      ctx2.strokeStyle = '#FFF3B0';
      ctx2.lineWidth = Math.max(1, r * 0.07);
      ctx2.beginPath(); ctx2.arc(0, -r * 1.05, r * 0.26, 0, TAU); ctx2.stroke();
    }
    /* 사격 방향 표시 */
    if (animate && def.proj) {
      ctx2.save();
      ctx2.rotate(angle);
      ctx2.fillStyle = 'rgba(255,255,255,.75)';
      ctx2.beginPath();
      ctx2.moveTo(r * 0.9, 0);
      ctx2.lineTo(r * 1.02, -r * 0.12);
      ctx2.lineTo(r * 1.02, r * 0.12);
      ctx2.closePath();
      ctx2.fill();
      ctx2.restore();
    }
    ctx2.restore();
  }

  function drawTwin(tw) {
    var T = V.tile;
    ctx.save();
    var alpha = tw.life < 3 ? (0.45 + 0.55 * Math.abs(Math.sin(G.time * 6))) : 1;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = 'rgba(140,255,225,.9)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.advance ? 0 : 0;
    ctx.arc(tw.x, tw.y, T * 0.4 + Math.sin(G.time * 5) * 2, 0, TAU);
    ctx.stroke();
    drawSprite('tosili', tw.x - T * 0.1, tw.y + T * 0.02, T * 0.66, { alpha: alpha });
    drawSprite('tosili2', tw.x + T * 0.18, tw.y + T * 0.12, T * 0.56, { alpha: alpha });
    ctx.restore();
  }

  function drawEnemy(e) {
    var T = V.tile;
    var r = e.r * T;
    var bob = Math.sin(G.time * 7 + e.wob) * r * 0.1;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.beginPath(); ctx.ellipse(e.x, e.y + r * 0.85, r * 0.8, r * 0.26, 0, 0, TAU); ctx.fill();
    var mobKey = 'mob-' + e.kind;
    if (spriteReady(mobKey)) {
      var hh = e.r * T * (e.boss ? 1.95 : 2.3) * (e.hitT > 0 ? 1.06 : 1);
      ctx.save();
      ctx.drawImage(IMG[mobKey], e.x - hh / 2, e.y + bob - hh / 2, hh, hh);
      if (e.slowT > 0) {
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = '#8BDFFF';
        ctx.beginPath(); ctx.ellipse(e.x, e.y + bob, hh * 0.34, hh * 0.34, 0, 0, TAU); ctx.fill();
      }
      ctx.restore();
    } else {
      ctx.translate(e.x, e.y + bob);
      /* 몸통 */
      var g = ctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r * 1.3);
      g.addColorStop(0, '#FFFFFF');
      g.addColorStop(0.28, e.color);
      g.addColorStop(1, e.color2);
      ctx.fillStyle = e.hitT > 0 ? '#FFFFFF' : g;
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.94, 0, 0, TAU);
      ctx.fill();
      ctx.lineWidth = Math.max(1.2, r * 0.12);
      ctx.strokeStyle = 'rgba(40,0,10,.5)';
      ctx.stroke();
      /* 눈 */
      ctx.fillStyle = '#1B1020';
      ctx.beginPath();
      ctx.ellipse(-r * 0.32, -r * 0.08, r * 0.16, r * 0.2, 0, 0, TAU);
      ctx.ellipse(r * 0.32, -r * 0.08, r * 0.16, r * 0.2, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    /* 체력 바 */
    if (e.hp < e.maxHp) {
      var bw = r * 1.9, bh = Math.max(3, r * 0.16);
      var bx = e.x - bw / 2, by = e.y - r * 1.5;
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      roundRect(ctx, bx - 1, by - 1, bw + 2, bh + 2, bh);
      ctx.fill();
      ctx.fillStyle = e.boss ? '#FF5F6D' : '#5CF3B0';
      roundRect(ctx, bx, by, bw * clamp(e.hp / e.maxHp, 0, 1), bh, bh);
      ctx.fill();
    }
  }

  function drawShot(sh) {
    var T = V.tile;
    ctx.save();
    ctx.translate(sh.x, sh.y);
    ctx.rotate(sh.rot || 0);
    if (sh.type === 'bottle') drawBottle(ctx, T * 0.13);
    else if (sh.type === 'pacifier') drawPacifier(ctx, T * 0.12);
    else if (sh.type === 'rattle') drawRattle(ctx, T * 0.14);
    else if (sh.type === 'seat') drawSeat(ctx, T * 0.16);
    else if (sh.type === 'stroller') drawStrollerShot(ctx, T * 0.15);
    else drawSpoon(ctx, T * 0.14);
    ctx.restore();
  }
  function drawBottle(c, s) {
    c.fillStyle = '#FFE9B0';
    c.strokeStyle = '#C99A3A';
    c.lineWidth = Math.max(1, s * 0.16);
    c.beginPath();
    c.moveTo(-s * 0.7, -s * 0.55);
    c.lineTo(s * 0.9, 0);
    c.lineTo(-s * 0.7, s * 0.55);
    c.closePath();
    c.fill(); c.stroke();
    c.fillStyle = '#FFFFFF';
    c.beginPath(); c.arc(s * 0.75, 0, s * 0.3, 0, TAU); c.fill();
  }
  function drawPacifier(c, s) {
    c.fillStyle = '#D6EEFF';
    c.strokeStyle = '#2E8BD8';
    c.lineWidth = Math.max(1, s * 0.16);
    c.beginPath(); c.arc(0, 0, s * 0.6, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#7CD0FF';
    c.beginPath(); c.arc(s * 0.35, 0, s * 0.42, 0, TAU); c.fill();
  }
  function drawRattle(c, s) {
    c.fillStyle = '#FFB3BB';
    c.strokeStyle = '#C22B3C';
    c.lineWidth = Math.max(1, s * 0.16);
    c.beginPath(); c.arc(0, 0, s * 0.66, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#FFFFFF';
    c.beginPath(); c.arc(-s * 0.2, -s * 0.2, s * 0.2, 0, TAU); c.fill();
  }
  function drawSeat(c, s) {
    c.fillStyle = '#CFE1FF';
    c.strokeStyle = '#2A4C88';
    c.lineWidth = Math.max(1, s * 0.16);
    roundRect(c, -s * 0.75, -s * 0.55, s * 1.5, s * 1.1, s * 0.35);
    c.fill(); c.stroke();
    c.fillStyle = '#FFE066';
    c.beginPath(); c.arc(-s * 0.35, s * 0.4, s * 0.24, 0, TAU); c.arc(s * 0.35, s * 0.4, s * 0.24, 0, TAU); c.fill();
  }
  function drawStrollerShot(c, s) {
    c.fillStyle = '#E6D9FF';
    c.strokeStyle = '#54389F';
    c.lineWidth = Math.max(1, s * 0.16);
    c.beginPath(); c.arc(0, -s * 0.1, s * 0.62, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#FFE066';
    c.beginPath(); c.arc(-s * 0.4, s * 0.5, s * 0.2, 0, TAU); c.arc(s * 0.4, s * 0.5, s * 0.2, 0, TAU); c.fill();
  }
  function drawSpoon(c, s) {
    c.fillStyle = '#E9D6FF';
    c.strokeStyle = '#6E2FC9';
    c.lineWidth = Math.max(1, s * 0.16);
    c.beginPath(); c.ellipse(s * 0.5, 0, s * 0.55, s * 0.4, 0, 0, TAU); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-s * 0.9, 0); c.lineTo(-s * 0.1, 0); c.stroke();
  }

  /* 토실이 얼굴 (초상화·로비 카드 공용) */
  function drawFaceOn(c, cx, cy, r, ch, mood, t, base) {
    var g = c.createRadialGradient(cx - r * 0.35, cy - r * 0.45, r * 0.1, cx, cy, r * 1.25);
    g.addColorStop(0, ch.pale || '#FFFFFF');
    g.addColorStop(0.3, ch.color);
    g.addColorStop(1, ch.color2);
    c.fillStyle = g;
    c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(8,40,30,.5)';
    c.lineWidth = Math.max(1.2, r * 0.1);
    c.stroke();
    /* 뺨 */
    c.fillStyle = 'rgba(255,110,140,.35)';
    c.beginPath(); c.arc(cx - r * 0.56, cy + r * 0.28, r * 0.18, 0, TAU); c.fill();
    c.beginPath(); c.arc(cx + r * 0.56, cy + r * 0.28, r * 0.18, 0, TAU); c.fill();
    /* 눈 */
    if (mood === 'hurt') {
      c.strokeStyle = '#2A2233';
      c.lineWidth = Math.max(1.6, r * 0.1);
      c.lineCap = 'round';
      [-1, 1].forEach(function (s) {
        c.beginPath();
        c.moveTo(cx + s * r * 0.34 - r * 0.11, cy - r * 0.2);
        c.lineTo(cx + s * r * 0.34 + r * 0.11, cy + r * 0.02);
        c.moveTo(cx + s * r * 0.34 + r * 0.11, cy - r * 0.2);
        c.lineTo(cx + s * r * 0.34 - r * 0.11, cy + r * 0.02);
        c.stroke();
      });
    } else {
      c.fillStyle = '#20202A';
      c.beginPath();
      c.ellipse(cx - r * 0.34, cy - r * 0.08, r * 0.15, r * 0.19, 0, 0, TAU);
      c.ellipse(cx + r * 0.34, cy - r * 0.08, r * 0.15, r * 0.19, 0, 0, TAU);
      c.fill();
      c.fillStyle = '#FFFFFF';
      c.beginPath();
      c.arc(cx - r * 0.38, cy - r * 0.15, r * 0.05, 0, TAU);
      c.arc(cx + r * 0.3, cy - r * 0.15, r * 0.05, 0, TAU);
      c.fill();
    }
    /* 부리 */
    c.fillStyle = '#FFA62B';
    c.beginPath();
    c.moveTo(cx - r * 0.12, cy + r * 0.2);
    c.lineTo(cx + r * 0.12, cy + r * 0.2);
    c.lineTo(cx, cy + r * 0.4);
    c.closePath(); c.fill();
    /* 입 */
    c.strokeStyle = 'rgba(60,30,20,.6)';
    c.lineWidth = Math.max(1, r * 0.05);
    c.beginPath();
    if (mood === 'hurt') c.arc(cx, cy + r * 0.46, r * 0.11, Math.PI + 0.25, TAU - 0.25);
    else c.arc(cx, cy + r * 0.44, r * 0.16, 0.35, Math.PI - 0.35);
    c.stroke();
  }

  /* ══════════════════ HUD ══════════════════ */
  var hudCache = {};
  function say(text) { var el = $('#say'); if (el) el.textContent = text; }

  function selectedInfo() {
    if (G.sel && G.towers.indexOf(G.sel) !== -1) {
      var def = TOWERS[G.sel.type];
      var st = towerStat(G.sel);
      return {
        kind: 'tower', name: def.name + ' 타워', role: def.role + ' · ' + (def.cue || ''), lv: stageOf(G.sel.type),
        atk: Math.round(st.dmg), spd: st.interval > 0 ? (1 / st.interval) : '-', rng: st.range,
        labels: ['공격', '속도', '사거리'],
        color: def.color, color2: def.color2, pale: def.pale, kills: G.sel.kills
      };
    }
    return {
      kind: 'base', name: '토실이 기지', role: '아기방 요새 · 우리 집 본진', lv: 0,
      atk: '♥' + Math.max(0, G.hp), spd: G.wave + '/' + WAVE_MAX, rng: G.towers.length + '개',
      labels: ['체력', '웨이브', '타워'],
      color: '#FFF2C9', color2: '#E8C97A', pale: '#FFFFFF'
    };
  }

  function updateHud(force) {
    if (!G.running && !force) return;
    var info = selectedInfo();
    if (force || hudCache.name !== info.name) {
      hudCache.name = info.name;
      $('#hudName').textContent = info.name;
      $('#hudRole').textContent = info.role;
    }
    if (force || hudCache.lv !== info.lv) {
      hudCache.lv = info.lv;
      $('#hudLv').textContent = info.lv ? info.lv + '단계' : '기지';
      var pips = $('#hudPips');
      if (pips) {
        Array.prototype.forEach.call(pips.children, function (el, i) {
          el.classList.toggle('is-on', i < (info.lv || 0));
        });
      }
    }
    if (force || hudCache.atk !== info.atk) {
      hudCache.atk = info.atk;
      var lb = info.labels || ['공격', '속도', '사거리'];
      $('#hudL1').textContent = lb[0];
      $('#hudL2').textContent = lb[1];
      $('#hudL3').textContent = lb[2];
      $('#hudAtk').textContent = info.atk === '-' ? '-' : info.atk;
      $('#hudSpd').textContent = info.spd === '-' ? '-' : (typeof info.spd === 'number' ? info.spd.toFixed(1) + '/s' : info.spd);
      $('#hudRng').textContent = info.rng === '-' ? '-' : (typeof info.rng === 'number' ? info.rng.toFixed(1) : info.rng);
    }
    if (force || hudCache.wave !== G.wave) {
      hudCache.wave = G.wave;
      $('#hudWave').textContent = G.wave;
    }
    var jl = Math.floor(G.jelly);
    if (force || hudCache.jelly !== jl) { hudCache.jelly = jl; $('#hudJelly').textContent = jl; }
    if (force || hudCache.hp !== G.hp) {
      hudCache.hp = G.hp;
      $('#hudHpFill').style.width = clamp(G.hp / G.maxHp * 100, 0, 100) + '%';
      $('#hudHpTxt').textContent = Math.max(0, G.hp) + ' / ' + G.maxHp;
      $('#hudHpBox').classList.toggle('is-low', G.hp <= G.maxHp * 0.3);
      $('#hudFrame').classList.toggle('is-hurt', G.hp <= G.maxHp * 0.3);
    }
    if (force || hudCache.combo !== G.combo) {
      hudCache.combo = G.combo;
      $('#hudCombo').textContent = G.combo;
    }
    var fv = Math.round(G.fever);
    if (force || hudCache.fever !== fv || hudCache.feverOn !== G.feverOn) {
      hudCache.fever = fv; hudCache.feverOn = G.feverOn;
      $('#hudFever').textContent = G.feverOn ? 'ON' : fv + '%';
      $('#hudFeverFill').style.width = (G.feverOn ? 100 : fv) + '%';
      $('#hudFeverChip').classList.toggle('is-live', G.feverOn);
      $('#hudFrame').classList.toggle('is-fever', G.feverOn);
    }
    var wlbl = $('#waveBtn .sbtn__n');
    if (wlbl) {
      if (G.phase === 'prep') wlbl.textContent = 'W' + (G.wave + 1) + ' ' + Math.ceil(Math.max(0, G.prepT)) + '초';
      else wlbl.textContent = '남은 적 ' + (G.enemies.length + (G.queue.length - G.spawnI));
    }
  }

  var portCv = $('#portrait'), pctx = portCv ? portCv.getContext('2d') : null;
  var portLast = 0, portKey = '';
  function drawPortrait(force) {
    if (!pctx) return;
    var info = selectedInfo();
    var now = performance.now();
    var keyStr = info.name + info.lv + (G.feverOn ? 'F' : '') + (G.hp <= G.maxHp * 0.3 ? 'H' : '');
    if (!force && keyStr === portKey && now - portLast < 140) return;
    portKey = keyStr; portLast = now;
    var w = portCv.width, h = portCv.height;
    pctx.clearRect(0, 0, w, h);
    var bgG = pctx.createRadialGradient(w / 2, h * 0.38, 4, w / 2, h * 0.5, w * 0.8);
    bgG.addColorStop(0, G.feverOn ? 'rgba(255,150,60,.55)' : 'rgba(60,140,190,.5)');
    bgG.addColorStop(1, 'rgba(6,20,28,0)');
    pctx.fillStyle = bgG;
    pctx.fillRect(0, 0, w, h);
    var mood = G.hp <= G.maxHp * 0.3 ? 'hurt' : 'normal';
    if (info.kind === 'base') {
      if (!drawSpriteFace(pctx, 'tosili', w)) drawFaceOn(pctx, w / 2, h * 0.56, h * 0.3, { color: '#FFF2C9', color2: '#E8C97A', pale: '#FFFFFF' }, mood, G.time, true);
    } else {
      if (!drawSpriteFace(pctx, G.sel ? G.sel.type : 'tosili', w)) {
        drawFaceOn(pctx, w / 2, h * 0.56, h * 0.3, info, mood, G.time, false);
      }
    }
  }

  function banner(text) {
    var el = $('#stageFx');
    if (!el) return;
    el.hidden = false;
    el.textContent = text;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    clearTimeout(banner._t);
    banner._t = setTimeout(function () { el.hidden = true; }, 1700);
  }
  function comboFx(text) {
    var el = $('#comboFx');
    if (!el) return;
    el.hidden = false;
    el.textContent = text;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    clearTimeout(comboFx._t);
    comboFx._t = setTimeout(function () { el.hidden = true; }, 950);
  }

  /* ══════════════════ 하단 독 ══════════════════ */
  function repaintChips() {
    $$('#towerDock canvas').forEach(function (cv) {
      var id = cv.getAttribute('data-face');
      var c2 = cv.getContext('2d');
      c2.clearRect(0, 0, cv.width, cv.height);
      var im = IMG[id];
      if (im && im.complete && im.naturalWidth) c2.drawImage(im, 0, 0, cv.width, cv.height);
      else drawFaceOn(c2, cv.width / 2, cv.height * 0.55, cv.width * 0.3, TOWERS[id], 'normal', 0, false);
    });
    $$('#roster canvas').forEach(function (cv) {
      var id = cv.getAttribute('data-rface');
      var c2 = cv.getContext('2d');
      c2.clearRect(0, 0, cv.width, cv.height);
      var im = IMG[id];
      if (im && im.complete && im.naturalWidth) c2.drawImage(im, 0, 0, cv.width, cv.height);
      else drawFaceOn(c2, cv.width / 2, cv.height * 0.55, cv.width * 0.3, TOWERS[id], 'normal', 0, false);
    });
  }

  function renderDock() {
    var host = $('#towerDock');
    if (!host) return;
    if (!host.children.length) {
      var d0 = TOWERS.paci;
      host.innerHTML =
        '<button class="tchip tchip--summon" type="button" data-tower="paci" aria-label="쪽쪽이 소환 ' + d0.cost + '별젤리">' +
        '<span class="tchip__key">1</span>' +
        '<canvas width="60" height="60" data-face="paci" aria-hidden="true"></canvas>' +
        '<span class="tchip__n">쪽쪽이 소환</span>' +
        '<span class="tchip__c" data-cost="paci">★' + d0.cost + '</span>' +
        '</button>' +
        '<button class="tchip tchip--merge" type="button" id="mergeBtn" aria-label="같은 단계 타워 두 개 합성">' +
        '<span class="tchip__ico" aria-hidden="true">✨</span>' +
        '<span class="tchip__n" id="mergeName">합성</span>' +
        '<span class="tchip__c" id="mergeHint">타워 탭</span>' +
        '</button>';
      var cv = host.querySelector('canvas[data-face="paci"]');
      if (cv) {
        var c2 = cv.getContext('2d');
        c2.clearRect(0, 0, cv.width, cv.height);
        var im2 = IMG.paci;
        if (im2 && im2.complete && im2.naturalWidth) c2.drawImage(im2, 0, 0, cv.width, cv.height);
        else drawFaceOn(c2, cv.width / 2, cv.height * 0.55, cv.width * 0.3, TOWERS.paci, 'normal', 0, false);
      }
      host.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('button') : null;
        if (!btn) return;
        ac();
        if (btn.id === 'mergeBtn') { mergeSelected(); return; }
        var id = btn.getAttribute('data-tower');
        if (!id) return;
        G.build = (G.build === id) ? null : id;
        G.sel = null;
        hideInspect();
        renderDock();
        SFX.ui();
      });
    }
    var sumBtn = host.querySelector('[data-tower="paci"]');
    if (sumBtn) {
      sumBtn.classList.toggle('is-on', G.build === 'paci');
      sumBtn.classList.toggle('is-poor', G.jelly < TOWERS.paci.cost);
    }
    var mBtn = host.querySelector('#mergeBtn');
    if (mBtn) {
      var nm = host.querySelector('#mergeName');
      var nh = host.querySelector('#mergeHint');
      var ready = false, txt = '합성', hint = '타워 탭';
      if (G.sel && G.towers.indexOf(G.sel) !== -1) {
        var st = stageOf(G.sel.type);
        if (st >= STAGE_MAX) { txt = '최고 단계'; hint = TOWERS[G.sel.type].name; }
        else {
          var partner = nearestMergePartner(G.sel);
          txt = '합성 → ' + TOWERS[nextType(G.sel.type)].name;
          hint = partner ? TOWERS[G.sel.type].name + ' 2개' : '짝 필요';
          ready = !!partner;
        }
      }
      if (nm) nm.textContent = txt;
      if (nh) nh.textContent = hint;
      mBtn.classList.toggle('is-on', ready);
      mBtn.classList.toggle('is-poor', !ready);
    }
  }

  function showInspect(t) {
    G.sel = t;
    var el = $('#inspect');
    if (!el || !t) return;
    var def = TOWERS[t.type], st = towerStat(t);
    var stage = stageOf(t.type);
    $('#insName').textContent = def.name + ' 타워';
    $('#insRole').textContent = def.role + ' · ' + def.desc;
    $('#insLv').textContent = stage + '단계 / ' + STAGE_MAX;
    $('#insAtk').textContent = Math.round(st.dmg);
    $('#insSpd').textContent = st.interval > 0 ? (1 / st.interval).toFixed(1) + '/s' : '-';
    $('#insRng').textContent = st.range.toFixed(1);
    $('#insKill').textContent = t.kills;
    var up = $('#insUp');
    if (stage >= STAGE_MAX) { up.textContent = '최고 단계'; up.disabled = true; }
    else if (nearestMergePartner(t)) { up.textContent = '합성 → ' + TOWERS[nextType(t.type)].name; up.disabled = false; }
    else { up.textContent = '합성 (짝 필요)'; up.disabled = false; }
    $('#insSell').textContent = '팔기 +' + Math.round(t.spent * 0.6);
    el.hidden = false;
    drawPortrait(true);
    updateHud(true);
  }
  function hideInspect() {
    var el = $('#inspect');
    if (el) el.hidden = true;
  }

  function updateSkills(force) {
    var nov = $('#skNovaCd'), hl = $('#skHealCd'), ru = $('#skRushCd');
    if (!nov) return;
    if (G.skills.nova > 0) { nov.hidden = false; nov.textContent = Math.ceil(G.skills.nova); $('#skNova').classList.remove('is-ready'); }
    else { nov.hidden = true; $('#skNova').classList.add('is-ready'); }
    if (G.skills.heal <= 0) { hl.hidden = false; hl.textContent = '×0'; $('#skHeal').classList.remove('is-ready'); }
    else { hl.hidden = true; $('#skHeal').classList.add('is-ready'); }
    if (G.skills.rush > 0) { ru.hidden = false; ru.textContent = Math.ceil(G.skills.rush); $('#skRush').classList.remove('is-ready'); }
    else { ru.hidden = true; $('#skRush').classList.add('is-ready'); }
  }

  /* ══════════════════ 결과 ══════════════════ */
  function endRun(quit) {
    if (!G.running || G.over) return;
    G.over = true;
    G.running = false;
    G.paused = false;
    var jl = G.earned;
    /* 이번 판에 남은 별젤리는 보관함으로 (다음 판 시작 자금은 난이도가 정한다) */
    var kept = Math.max(0, Math.floor(G.jelly));
    SAVE.jelly += kept;
    var bestNew = false;
    if (G.cleared > SAVE.best.wave || (G.cleared === SAVE.best.wave && G.score > SAVE.best.score)) {
      SAVE.best.wave = G.cleared;
      SAVE.best.score = Math.max(G.score, SAVE.best.score);
      bestNew = true;
    }
    if (G.won) SAVE.stats.wins += 1;
    checkCodex();
    writeSave(); queueCloud();
    if (window.DFNet && G.cleared > 0) window.DFNet.submitBest({ wave: G.cleared, score: G.score });
    /* 결과 카드 */
    $('#resKicker').textContent = G.won ? '별빛 텃밭 · 20웨이브 완주' : (quit ? '잠시 쉬어 가요' : '오늘의 텃밭');
    $('#resTitle').textContent = G.won ? '텃밭을 지켰어요!' : (quit ? '여기까지 지켰어요' : '기지가 무너졌어요');
    $('#resWave').textContent = G.cleared;
    $('#resStats').innerHTML =
      '처치 <b>' + G.kills + '</b>마리 · 최고 콤보 <b>' + G.maxCombo + '</b> · 피버 <b>' + G.feverCount + '</b>번<br>' +
      '기지 체력 <b>' + Math.max(0, G.hp) + '/' + G.maxHp + '</b> · 점수 <b>' + G.score + '</b>';
    var bd = $('#resBadge');
    if (G.newBadges.length) {
      bd.hidden = false;
      bd.innerHTML = '🏅 새 배지 · ' + G.newBadges.map(function (a) { return a.ico + ' ' + a.name; }).join(' · ');
    } else bd.hidden = true;
    $('#resBest').hidden = !bestNew;
    if (bestNew) $('#resBest').textContent = '🎉 내 최고 기록! 웨이브 ' + SAVE.best.wave;
    $('#resWallet').textContent = '이번 판에 모은 별젤리 ★' + jl + ' · 남은 ★' + kept + '은 보관함으로 (합계 ★' + SAVE.jelly + ')';
    $('#resDuel').hidden = !G.online;
    if (G.online) renderDuel();
    $('#hud').hidden = false;
    $('#dock').hidden = true;
    hideInspect();
    $('#result').hidden = false;
    SFX[G.won ? 'win' : 'over']();
    if (G.won) confetti();
    if (G.online) {
      window.DFNet.sendResult(G.online.code, {
        wave: G.cleared, score: G.score, hp: Math.max(0, G.hp), maxHp: G.maxHp,
        kills: G.kills, won: G.won, at: window.DFNet.now()
      });
      if (G.online.seat !== 0) {
        $('#againBtn').textContent = '방장이 다시 시작하길 기다려요';
      } else {
        $('#againBtn').textContent = '재대결';
      }
    } else {
      $('#againBtn').textContent = '한 번 더';
    }
    updateHud(true);
  }

  function renderDuel() {
    var host = $('#resDuel');
    if (!host) return;
    var me = { wave: G.cleared, score: G.score, hp: Math.max(0, G.hp) };
    var p = G.partner && G.partner.result ? G.partner.result : null;
    var name = (G.partner && G.partner.name) || '짝꿍';
    var h = '<table><tr><th></th><th>나</th><th>' + name + '</th></tr>' +
      '<tr><td>웨이브</td><td><b>' + me.wave + '</b></td><td>' + (p ? p.wave : '-') + '</td></tr>' +
      '<tr><td>점수</td><td><b>' + me.score + '</b></td><td>' + (p ? p.score : '-') + '</td></tr>' +
      '<tr><td>기지</td><td>' + me.hp + '</td><td>' + (p ? p.hp : '-') + '</td></tr></table>';
    if (p) {
      var verdict;
      if (p.wave > me.wave) verdict = '<span class="lose">' + name + ' 승</span>';
      else if (p.wave < me.wave) verdict = '<span class="win">내 승</span>';
      else if (p.score > me.score) verdict = '<span class="lose">' + name + ' 승</span>';
      else if (p.score < me.score) verdict = '<span class="win">내 승</span>';
      else verdict = '무승부';
      h += '<p style="margin:5px 0 0;text-align:center">' + verdict + '</p>';
    } else {
      h += '<p style="margin:5px 0 0;text-align:center;color:#8FB8C4">' + name + ' 님이 아직 지키는 중이에요…</p>';
    }
    host.innerHTML = h;
  }

  function confetti() {
    var host = $('#confetti');
    if (!host) return;
    host.innerHTML = '';
    var colors = ['#FFD23F', '#2FE0AE', '#4FB0FF', '#FF5F6D', '#BE8CFF'];
    for (var i = 0; i < 34; i += 1) {
      var s = document.createElement('i');
      s.style.left = (Math.random() * 100) + '%';
      s.style.background = colors[i % colors.length];
      s.style.animationDuration = (1.4 + Math.random() * 1.6) + 's';
      s.style.animationDelay = (Math.random() * 0.7) + 's';
      host.appendChild(s);
    }
  }

  /* ══════════════════ 화면 전환 ══════════════════ */
  function hideOverlays() {
    ['codex', 'slot', 'room', 'pause', 'result'].forEach(function (id) {
      var el = $('#' + id);
      if (el) el.hidden = true;
    });
  }

  function renderSplashStats() {
    $('#spJelly').textContent = SAVE.jelly;
    $('#spBest').textContent = SAVE.best.wave;
    $('#spTitle').textContent = currentTitle();
    var un = 0;
    CODEX.forEach(function (a) { if (SAVE.badges[a.id]) un += 1; });
    $('#dexCount').textContent = un;
  }

  function renderCodex() {
    var html = '', un = 0;
    CODEX.forEach(function (a) {
      var on = !!SAVE.badges[a.id];
      if (on) un += 1;
      html += '<div class="badge ' + (on ? 'is-on' : '') + '">' +
        '<span class="badge__ico">' + (on ? a.ico : '🔒') + '</span>' +
        '<span class="badge__name">' + a.name + '</span>' +
        '<span class="badge__t">' + (on ? a.title : a.desc) + '</span>' +
        '<span class="badge__r">★' + a.reward + '</span></div>';
    });
    $('#codexGrid').innerHTML = html;
    $('#codexTitle').textContent = currentTitle();
    $('#dexCount').textContent = un;
  }

  /* ══════════════════ 온라인 방 ══════════════════ */
  var O = null, unsub = null;
  function openRoom() {
    $('#room').hidden = false;
    $('#roomJoin').hidden = false;
    $('#roomLobby').hidden = true;
    $('#roomMsg').innerHTML = '방을 만들면 4자리 코드가 나와요.<br>짝꿍은 코드나 초대 링크로 들어와요.';
    var m = /[?&]room=([A-Za-z0-9]{4})/.exec(location.search || '');
    if (m && window.DFNet) {
      var c = window.DFNet.safeCode(m[1]);
      if (c) doJoin(c, true);
    }
  }

  function roomView(code) {
    $('#roomJoin').hidden = true;
    $('#roomLobby').hidden = false;
    $('#roomCodeBig').textContent = code;
  }

  function createRoomNow() {
    if (!window.DFNet) { $('#roomMsg').textContent = '지금은 연결이 안 되네요. 혼자 지켜 볼까요?'; return; }
    $('#roomMsg').textContent = '방을 만드는 중…';
    window.DFNet.createRoom(G.diff).then(function (r) {
      O = { code: r.code, seat: 0, host: true };
      G.online = O;
      roomView(r.code);
      $('#roomMsg').innerHTML = '방이 열렸어요! 코드를 짝꿍에게 알려 주세요.';
      watchRoom(r.code);
      SFX.ui();
    }).catch(function (e) {
      $('#roomMsg').textContent = '방을 만들지 못했어요. 잠시 뒤 다시 해 보세요.';
      console.warn(e);
    });
  }

  function doJoin(code, silent) {
    if (!window.DFNet) return;
    $('#roomMsg').textContent = '방에 들어가는 중…';
    window.DFNet.joinRoom(code).then(function (r) {
      if (!r.ok) { $('#roomMsg').textContent = r.reason || '들어가지 못했어요'; return; }
      O = { code: r.code, seat: r.seat, host: r.seat === 0 };
      G.online = O;
      if (r.meta && r.meta.diff && DIFFS[r.meta.diff]) { G.diff = r.meta.diff; SAVE.diff = r.meta.diff; paintDiff(); }
      roomView(r.code);
      $('#roomMsg').innerHTML = r.seat === 0 ? '방이 열렸어요! 코드를 짝꿍에게 알려 주세요.' : '방에 들어왔어요. 방장이 시작하면 같이 지켜요.';
      watchRoom(r.code);
      SFX.ui();
    });
  }

  function watchRoom(code) {
    if (unsub) { unsub(); unsub = null; }
    if (!window.DFNet) return;
    window.DFNet.armPresence(code);
    unsub = window.DFNet.watchRoom(code, function (room) {
      if (!room) return;
      G.room = room;
      var me = window.DFNet.uid();
      var players = room.players || {};
      var other = null;
      Object.keys(players).forEach(function (k) { if (k !== me) other = players[k]; });
      G.partner = other ? {
        wave: other.wave || 0, hp: other.hp || 0, maxHp: other.maxHp || 20,
        score: other.score || 0, towers: typeof other.towers === 'string' ? other.towers : '',
        result: other.result || null, name: other.name || (other.seat === 0 ? '토실빠' : '토실맘'),
        alive: other.alive !== false
      } : null;

      if (!$('#roomLobby').hidden || !$('#room').hidden) {
        $$('#roomPlayers .room__p').forEach(function (li) {
          var seat = Number(li.getAttribute('data-seat'));
          var who = null;
          Object.keys(players).forEach(function (k) { if (players[k] && players[k].seat === seat) who = k; });
          li.classList.toggle('is-me', who === me);
          li.classList.toggle('is-ready', !!who && who !== me);
          var em = li.querySelector('em');
          if (em) em.textContent = who ? (who === me ? '나' : '준비됨') : '기다리는 중';
        });
        var full = Object.keys(players).length >= 2;
        var startBtn = $('#roomStart');
        if (startBtn) {
          startBtn.disabled = !(full && room.meta && room.meta.host === me);
          startBtn.textContent = full ? (room.meta && room.meta.host === me ? '같이 지키기!' : '방장이 시작하길 기다려요') : '짝꿍을 기다리는 중';
        }
        $('#roomWait').hidden = !(full && !(room.meta && room.meta.host === me));
      }

      if (room.meta && room.meta.status === 'play' && room.meta.startedAt && room.meta.startedAt !== G.lastStartAt) {
        G.lastStartAt = room.meta.startedAt;
        if (O) {
          if (room.meta.diff && DIFFS[room.meta.diff]) { G.diff = room.meta.diff; SAVE.diff = room.meta.diff; }
          $('#room').hidden = true;
          beginGame(room.meta.seed || 1, { code: O.code, seat: O.seat, host: O.seat === 0 });
        }
      }

      if (G.running) updatePartnerHud();
      if (!$('#result').hidden) renderDuel();
    });
  }

  function updatePartnerHud() {
    var p = G.partner;
    if (!p) { $('#hudMini').hidden = true; return; }
    $('#hudMini').hidden = false;
    $('#partnerName').textContent = p.name || '짝꿍';
    $('#partnerWave').textContent = 'W' + p.wave;
    var hpEl = $('#partnerHp');
    hpEl.textContent = '♥' + p.hp;
    hpEl.className = p.hp <= p.maxHp * 0.3 ? 'off' : '';
    drawMiniMap(p);
  }

  function drawMiniMap(p) {
    var cv = $('#miniMap');
    if (!cv) return;
    var c = cv.getContext('2d');
    var w = cv.width, h = cv.height;
    var sx = w / COLS, sy = h / ROWS;
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(20,60,40,.55)';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(255,210,140,.55)';
    c.lineWidth = Math.max(1.4, sx * 0.55);
    c.beginPath();
    MAIN.forEach(function (cell, i) {
      var x = (cell[0] + 0.5) * sx, y = (cell[1] + 0.5) * sy;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    });
    c.stroke();
    if (p.towers) {
      p.towers.split(';').forEach(function (item) {
        var bits = item.split(',');
        if (bits.length < 3) return;
        var d0 = TOWERS[bits[0]];
        var col = d0 ? d0.color : '#FFF';
        var rs = d0 ? 1.2 + d0.stage * 0.7 : 1.5;
        c.fillStyle = col;
        c.fillRect((Number(bits[1]) + 0.5) * sx - rs / 2, (Number(bits[2]) + 0.5) * sy - rs / 2, rs, rs);
      });
    }
    c.fillStyle = '#FF7A59';
    c.fillRect((BASE_CELL[0] + 0.5) * sx - 1, (BASE_CELL[1] + 0.5) * sy - 1, 2, 2);
  }

  function sendState(force) {
    if (!G.online || !window.DFNet || !G.running) return;
    var now = performance.now();
    if (!force && now - G.sentAt < 600) return;
    G.sentAt = now;
    var tl = G.towers.map(function (t) { return t.type + ',' + t.c + ',' + t.r; }).join(';');
    window.DFNet.sendPlayer(G.online.code, {
      wave: G.cleared, hp: Math.max(0, G.hp), maxHp: G.maxHp, score: G.score,
      towers: tl, alive: true, at: window.DFNet.now(),
      /* 연결이 끊겼다 돌아오면 내 자리가 새로 생기므로 이름·자리도 함께 다시 적는다 */
      name: G.online.seat === 0 ? '토실빠' : '토실맘', seat: G.online.seat
    });
  }

  function leaveRoom() {
    if (unsub) { unsub(); unsub = null; }
    if (O && window.DFNet) window.DFNet.leave(O.code);
    O = null; G.online = null; G.room = null; G.partner = null;
    $('#hudMini').hidden = true;
  }

  /* ══════════════════ 입력 ══════════════════ */
  function pointFrom(e) {
    var rect = canvas.getBoundingClientRect();
    var cx = (e.clientX - rect.left) / rect.width * V.w;
    var cy = (e.clientY - rect.top) / rect.height * V.h;
    return { x: cx, y: cy };
  }

  var drag = null;

  function onDown(e) {
    if (!G.running || G.paused || G.over) return;
    var p = pointFrom(e);
    var cell = cellOf(p.x, p.y);
    ac();
    if (G.build) {
      if (placeTower(G.build, cell.c, cell.r)) {
        G.build = null;
        G.hover = null;
        renderDock();
        hideInspect();
        drawPortrait(true);
        updateHud(true);
      } else {
        G.hover = cell;
        updateHud(true);
      }
      e.preventDefault();
      return;
    }
    var t = towerAt(cell.c, cell.r);
    if (t) {
      /* 이미 한 타워를 고른 상태에서 같은 단계를 탭하면 바로 합성 */
      if (G.sel && G.sel !== t && canMerge(G.sel, t)) {
        mergeTowers(G.sel, t);
        e.preventDefault();
        return;
      }
      showInspect(t);
      drag = { t: t, x0: p.x, y0: p.y, x: p.x, y: p.y, active: false };
      try { if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId); } catch (err) { }
      SFX.ui();
    } else {
      G.sel = null;
      drag = null;
      hideInspect();
      drawPortrait(true);
      updateHud(true);
      renderDock();
    }
    e.preventDefault();
  }

  function onMove(e) {
    var p = pointFrom(e);
    if (drag) {
      drag.x = p.x; drag.y = p.y;
      if (!drag.active && Math.hypot(p.x - drag.x0, p.y - drag.y0) > V.tile * 0.3) drag.active = true;
      return;
    }
    if (!G.build) return;
    var cell = cellOf(p.x, p.y);
    if (!G.hover || G.hover.c !== cell.c || G.hover.r !== cell.r) {
      G.hover = cell;
    }
  }

  function onUp(e) {
    if (!drag) return;
    var d = drag;
    drag = null;
    if (!d.active) return;
    var p = pointFrom(e);
    var cell = cellOf(p.x, p.y);
    var over = towerAt(cell.c, cell.r);
    if (over && canMerge(d.t, over)) mergeTowers(d.t, over);
    else if (G.sel !== d.t) showInspect(d.t);
    else { renderDock(); updateHud(true); }
    e.preventDefault();
  }

  function bind() {
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', function () { drag = null; });
    canvas.addEventListener('pointerleave', function () { G.hover = null; });

    $$('#diffPick button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        G.diff = btn.getAttribute('data-diff') || 'normal';
        SAVE.diff = G.diff; writeSave();
        paintDiff();
        SFX.ui();
      });
    });
    $$('#modePick .mode').forEach(function (btn) {
      btn.addEventListener('click', function () {
        $$('#modePick .mode').forEach(function (b) { b.classList.remove('is-on'); });
        btn.classList.add('is-on');
        SFX.ui();
      });
    });
    $('#startBtn').addEventListener('click', function () {
      ac();
      var mode = 'solo';
      var on = $('#modePick .mode.is-on');
      if (on) mode = on.getAttribute('data-mode') || 'solo';
      if (mode === 'online') { openRoom(); return; }
      beginGame(Math.floor(Math.random() * 2147483646) + 1, null);
    });
    $('#openCodex').addEventListener('click', function () { SFX.ui(); renderCodex(); $('#codex').hidden = false; });
    $('#codexClose').addEventListener('click', function () { $('#codex').hidden = true; });
    $('#resCodex').addEventListener('click', function () { SFX.ui(); renderCodex(); $('#codex').hidden = false; });
    $('#soundBtn').addEventListener('click', function () {
      SAVE.sound = !SAVE.sound; soundOn = SAVE.sound; writeSave();
      this.setAttribute('aria-pressed', SAVE.sound ? 'true' : 'false');
      this.textContent = SAVE.sound ? '🔊' : '🔇';
      if (SAVE.sound) SFX.ui();
    });
    $('#pauseBtn').addEventListener('click', function () {
      if (!G.running || G.over) return;
      G.paused = true; $('#pause').hidden = false; SFX.ui();
    });
    $('#resumeBtn').addEventListener('click', function () { $('#pause').hidden = true; G.paused = false; G.lastFrame = performance.now(); });
    $('#quitBtn').addEventListener('click', function () {
      $('#pause').hidden = true;
      G.paused = false;
      endRun(true);
      if (O) leaveRoom();
    });
    $('#skNova').addEventListener('click', function () { ac(); useNova(); });
    $('#skHeal').addEventListener('click', function () { ac(); useHeal(); });
    $('#skRush').addEventListener('click', function () { ac(); useRush(); });
    $('#waveBtn').addEventListener('click', function () {
      ac();
      if (G.phase === 'prep' && !G.paused) startWave(true);
    });
    $('#insUp').addEventListener('click', function () { ac(); mergeSelected(); });
    $('#insSell').addEventListener('click', function () { sellTower(G.sel); });
    $('#insClose').addEventListener('click', function () { G.sel = null; hideInspect(); drawPortrait(true); updateHud(true); });
    $('#slotTake').addEventListener('click', function () { ac(); spinSlot(); });
    $('#againBtn').addEventListener('click', function () {
      SFX.ui();
      if (G.online) {
        if (G.online.seat === 0 && window.DFNet) {
          var patch = {
            'meta/seed': window.DFNet.newSeed(), 'meta/status': 'play', 'meta/startedAt': window.DFNet.now(),
            'meta/diff': G.diff
          };
          Object.keys((G.room && G.room.players) || {}).forEach(function (k) { patch['players/' + k + '/result'] = null; });
          window.DFNet.patch(G.online.code, patch);
          $('#result').hidden = true;
        } else {
          banner('방장이 다시 시작하길 기다려요');
        }
        return;
      }
      $('#result').hidden = true;
      beginGame(Math.floor(Math.random() * 2147483646) + 1, null);
    });
    $('#homeBtn').addEventListener('click', function () {
      SFX.ui();
      if (O) leaveRoom();
      G.running = false; G.over = false; G.paused = false;
      hideOverlays();
      $('#hud').hidden = true;
      $('#dock').hidden = true;
      hideInspect();
      $('#splash').classList.add('is-on');
      renderSplashStats();
      draw();
    });
    $('#roomCreate').addEventListener('click', function () { ac(); createRoomNow(); });
    $('#roomJoinBtn').addEventListener('click', function () {
      var v = $('#roomCode').value;
      var c = window.DFNet ? window.DFNet.safeCode(v) : null;
      if (!c) { $('#roomMsg').textContent = '방 코드 4자리를 확인해 주세요'; return; }
      doJoin(c);
    });
    $('#roomCode').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#roomJoinBtn').click(); });
    $('#roomCopy').addEventListener('click', function () {
      var code = O ? O.code : $('#roomCodeBig').textContent;
      var url = location.origin + location.pathname + '?room=' + code;
      copyText(url).then(function () {
        $('#roomMsg').textContent = '초대 링크를 복사했어요! 짝꿍에게 붙여 넣어 주세요.';
        SFX.ui();
      }).catch(function () { $('#roomMsg').textContent = '링크: ' + url; });
    });
    $('#roomStart').addEventListener('click', function () {
      if (!O || !window.DFNet) return;
      if (G.room && Object.keys(G.room.players || {}).length < 2) { $('#roomMsg').textContent = '짝꿍이 들어오길 기다리는 중이에요'; return; }
      window.DFNet.patch(O.code, {
        'meta/status': 'play', 'meta/seed': window.DFNet.newSeed(), 'meta/startedAt': window.DFNet.now(),
        'meta/diff': G.diff
      });
      SFX.ui();
    });
    $('#roomLeave').addEventListener('click', function () {
      leaveRoom();
      $('#roomJoin').hidden = false; $('#roomLobby').hidden = true;
      $('#roomMsg').textContent = '방에서 나왔어요.';
    });
    $('#roomClose').addEventListener('click', function () { $('#room').hidden = true; if (!G.running) leaveRoom(); });
    $('#roomSolo').addEventListener('click', function () { leaveRoom(); $('#room').hidden = true; beginGame(Math.floor(Math.random() * 2147483646) + 1, null); });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && G.running && !G.paused && !G.over) {
        G.paused = true;
        $('#pause').hidden = false;
      }
    });
    window.addEventListener('keydown', function (e) {
      if (!G.running || G.over) return;
      if (e.key === '1') { G.build = G.build === 'paci' ? null : 'paci'; renderDock(); }
      else if (e.key === '2') { mergeSelected(); }
      else if (e.key === ' ') { e.preventDefault(); if (G.phase === 'prep') startWave(true); }
      else if (e.key === 'q') useNova();
      else if (e.key === 'w') useHeal();
      else if (e.key === 'e') useRush();
      else if (e.key === 'Escape') { G.build = null; G.sel = null; hideInspect(); renderDock(); updateHud(true); }
    });
  }

  function paintDiff() {
    $$('#diffPick button').forEach(function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-diff') === G.diff);
    });
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (res, rej) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); document.body.removeChild(ta); res();
      } catch (e) { rej(e); }
    });
  }

  /* ══════════════════ 메인 루프 ══════════════════ */
  var lastFrame = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016);
    lastFrame = now;
    G.lastFrame = now;
    if (G.running && !G.paused && !G.over) {
      update(dt);
      updateHud(false);
      drawPortrait(false);
      updateSkills(false);
      sendState(false);
      draw();
    } else if (!G.running && !G.over) {
      /* 시작 화면 뒤에서도 잔디가 반짝이도록 한 번씩 */
      drawIdle();
    }
  }
  var idleT = 0;
  function drawIdle() {
    idleT += 0.016;
    if (idleT < 0.12) return;
    idleT = 0;
    draw();
  }

  /* ══════════════════ 시작 ══════════════════ */
  function init() {
    loadSave();
    ['tosili', 'tosili2', 'paci', 'bottle', 'rattle', 'carseat', 'stroller',
      'mob-normal', 'mob-fast', 'mob-tank', 'mob-boss'].forEach(function (n) {
      loadImg(n, n);
    });
    soundOn = SAVE.sound;
    G.diff = SAVE.diff;
    $('#soundBtn').setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    $('#soundBtn').textContent = soundOn ? '🔊' : '🔇';
    paintDiff();
    buildRoster();
    resize();
    renderSplashStats();
    renderDock();
    renderCodex();
    bind();
    /* 무대가 커지거나 줄면 다시 */
    if (window.ResizeObserver) {
      try { new ResizeObserver(function () { resize(); }).observe(wrap); } catch (e) { }
    }
    if (window.DFNet) {
      window.DFNet.ready();
      window.DFNet.loadSave().then(function (remote) {
        if (!remote) return;
        var changed = false;
        if (typeof remote.jelly === 'number' && remote.jelly > SAVE.jelly) { SAVE.jelly = remote.jelly; changed = true; }
        if (remote.badges) Object.keys(remote.badges).forEach(function (k) {
          if (!SAVE.badges[k]) { SAVE.badges[k] = 1; changed = true; }
        });
        if (remote.best && remote.best.wave > SAVE.best.wave) {
          SAVE.best.wave = remote.best.wave;
          SAVE.best.score = Math.max(SAVE.best.score, remote.best.score || 0);
          changed = true;
        }
        if (changed) { writeSave(); renderSplashStats(); renderCodex(); }
      });
      window.DFNet.familyBest().then(function (b) {
        if (!b) return;
        var el = $('#famBest');
        if (!el) return;
        el.hidden = false;
        el.textContent = '가족 최고 기록 · 웨이브 ' + b.wave + ' (★' + b.score + ')';
      });
    }
    requestAnimationFrame(frame);

    /* 초대 링크(?room=CODE)로 들어오면 바로 그 방에 참가 신청 */
    var rm = /[?&]room=([A-Za-z0-9]{4})/.exec(location.search || '');
    if (rm && window.DFNet) {
      var c0 = window.DFNet.safeCode(rm[1]);
      if (c0) {
        $$('#modePick .mode').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-mode') === 'online'); });
        openRoom();
      }
    }

    /* QA 확인용 (주소에 ?qa= 가 있을 때만) */
    if (/[?&]qa=/.test(location.search || '')) {
      window.DFQA = {
        G: G, SAVE: SAVE, TOWERS: TOWERS,
        start: function (seed) { beginGame(seed || 12345, null); },
        begin: beginGame,
        stop: function () { G.paused = true; },
        setJelly: function (n) { G.jelly = n; updateHud(true); renderDock(); },
        place: function (type, c, r) { return placeTower(type, c, r); },
        towers: function () { return G.towers.map(function (t) { return { type: t.type, c: t.c, r: t.r, stage: stageOf(t.type) }; }); },
        select: function (c, r) { var t = towerAt(c, r); if (t) showInspect(t); else { G.sel = null; hideInspect(); } renderDock(); return t ? t.type : null; },
        merge: function (a, b) { return mergeTowers(a, b); },
        mergeAt: function (c1, r1, c2, r2) { return mergeTowers(towerAt(c1, r1), towerAt(c2, r2)); },
        mergeSelected: mergeSelected,
        cellOf: function (x, y) { return cellOf(x, y); },
        toScreen: function (c, r) { var p = cellXY([c, r]); var rect = canvas.getBoundingClientRect(); return { x: rect.left + p.x / V.w * rect.width, y: rect.top + p.y / V.h * rect.height }; },
        killAll: function () { G.enemies.forEach(function (e) { if (e.alive) killEnemy(e); }); },
        spawn: function (n, kind) { for (var i = 0; i < (n || 1); i += 1) spawnEnemy(kind || 'normal', 'main'); },
        skipWave: function () {
          if (G.phase === 'wave') { G.queue = []; G.spawnI = 0; G.enemies = []; waveClear(); }
          else { G.prepT = 0.01; }
        },
        wave: function () { if (G.phase === 'prep') startWave(true); },
        openSlot: function () { openSlot(G.wave); },
        spinSlot: spinSlot,
        finishSlot: function () { finishSlot([SLOT_ITEMS[0], SLOT_ITEMS[0], SLOT_ITEMS[0]]); },
        closeSlot: closeSlot,
        upgrade: function () { /* 합성 체계로 바뀌어 업그레이드는 없습니다 */ return false; },
        twins: function (n) { spawnTwin(n || 2); },
        nova: useNova, heal: useHeal, rush: useRush,
        hurt: function (n) { G.hp = Math.max(1, G.hp - (n || 1)); updateHud(true); },
        end: function () { endRun(false); },
        codex: function () { renderCodex(); $('#codex').hidden = false; },
        closeCodex: function () { $('#codex').hidden = true; },
        setBadge: function (id) { SAVE.badges[id] = 1; checkCodex(); renderCodex(); },
        room: function () { return { O: O, online: G.online, partner: G.partner }; },
        setPartner: function (p) { G.partner = p; updatePartnerHud(); },
        createRoom: createRoomNow,
        joinRoom: doJoin,
        state: function () {
          return {
            running: G.running, paused: G.paused, over: G.over, won: G.won,
            wave: G.wave, cleared: G.cleared, phase: G.phase, hp: G.hp, maxHp: G.maxHp,
            jelly: G.jelly, score: G.score, kills: G.kills, towers: G.towers.length,
            enemies: G.enemies.length, combo: G.combo, fever: G.fever, feverOn: G.feverOn,
            sideOpen: G.sideOpen, twins: G.twins.length, diff: G.diff, build: G.build,
            sel: G.sel ? G.sel.type : null, skills: G.skills, badges: Object.keys(SAVE.badges).length
          };
        }
      };
    }
  }

  function buildRoster() {
    var host = $('#roster');
    if (!host) return;
    host.innerHTML = ORDER.map(function (id, i) {
      var d = TOWERS[id];
      return '<div class="rcard"><canvas width="80" height="80" data-rface="' + id + '" aria-hidden="true"></canvas>' +
        '<b>' + d.name + '</b><span>' + d.stage + '단계' + (i === 0 ? ' · ★' + d.cost : ' · 합성') + '</span></div>';
    }).join('');
    $$('#roster canvas').forEach(function () { });
    repaintChips();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
