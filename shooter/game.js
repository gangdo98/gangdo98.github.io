/* 토실이 비행기 슈팅 — 파스텔 들판 종스크롤 아케이드 (풀세트 개편)
   ────────────────────────────────────────────────────────────────
   · 위에서 내려다본 탑뷰 기체: 화면을 끌면 따라오고, 젖병 탄막은 알아서 나간다.
   · 3종 토실이(균형/스피드/파워) × 난이도(쉬움/보통/어려움).
   · 콤보 배수 · 피버(무적+5연발) · 필살 폭탄 · 쌍둥이 편대(토실 1호·2호).
   · 스테이지 5·10·15… 클리어마다 보너스 슬롯머신.
   · 비행 도감(배지·칭호·별젤리 보상).
   · 저장: localStorage + Firebase(tosil_story/playroom/shooter)
   · 둘이 온라인: 4자리 방 코드, 같은 시드의 하늘, 서로의 기체·하트·점수,
     함께 깎는 보스 체력, 결과 카드와 재대결. (기존 SHNet 그대로)
   좌표는 화면 비율과 무관한 논리 단위(가로 1000 기준)로 잡는다. */
(function () {
  'use strict';

  /* ══════════════════ 작은 도구들 ══════════════════ */
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  var rand = function (a, b) { return a + Math.random() * (b - a); };
  var TAU = Math.PI * 2;

  function mulberry(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  /* ══════════════════ 토실이 색 (downloads/tosili-2d-cute.png 그대로) ══════════════════ */
  var TOS = {
    mint: '#A9E2CB', mintL: '#D6F7E8', mintD: '#7ECBAF', mintDD: '#63B398',
    line: '#2C6558', cream: '#FFF8E9', creamD: '#EFDFC0',
    cheek: '#F9A9BA', cheekL: '#FFD6DE', beak: '#F7BA3D', beakD: '#BE7A19',
    foot: '#F3B33E', footD: '#C8842A'
  };

  /* ══════════════════ 기체 3종 (몸은 모두 민트 토실이, 파일럿 모자 색만 다름) ══════════════════ */
  var CHARS = {
    balance: {
      id: 'balance', name: '균형 토실이', badge: '균형', tag: '밸런스',
      desc: '하트·이동·화력 고루', perk: '어디에나 잘 맞는 기본 기체',
      hat: '#B9E76C', hatD: '#6C9A2B', hatL: '#E4F7B8', strap: '#8A6A48', glass: '#CDEBFF',
      hp: 0, speed: 1, fire: 1, dmg: 1
    },
    speed: {
      id: 'speed', name: '스피드 토실이', badge: '스피드', tag: '스피드',
      desc: '빠른 이동·연사', perk: '이동·연사가 빠르고 하트가 하나 적어요',
      hat: '#6CBDFF', hatD: '#1F6FB8', hatL: '#CFEBFF', strap: '#7C6344', glass: '#E4F6FF',
      hp: -1, speed: 1.34, fire: 1.28, dmg: 0.9
    },
    power: {
      id: 'power', name: '파워 토실이', badge: '파워', tag: '파워',
      desc: '강한 젖병탄·묵직', perk: '화력이 세고 하트가 하나 많지만 조금 묵직해요',
      hat: '#FF8098', hatD: '#C01F3C', hatL: '#FFD2DC', strap: '#8A5F46', glass: '#FFE7EC',
      hp: 1, speed: 0.84, fire: 0.9, dmg: 1.6
    }
  };
  function CH() { return CHARS[SAVE.char] || CHARS.balance; }

  /* ══════════════════ 난이도 ══════════════════ */
  var DIFFS = {
    easy: { id: 'easy', name: '쉬움', eHp: 0.72, eSpd: 0.84, eShoot: 1.4, rate: 0.78, score: 0.8 },
    normal: { id: 'normal', name: '보통', eHp: 1, eSpd: 1, eShoot: 1, rate: 1, score: 1 },
    hard: { id: 'hard', name: '어려움', eHp: 1.5, eSpd: 1.16, eShoot: 0.76, rate: 1.28, score: 1.4 }
  };
  function DF() { return DIFFS[SAVE.diff] || DIFFS.normal; }

  /* ══════════════════ 비행 도감(업적) ══════════════════ */
  var CODEX = [
    { id: 'first', ico: '🐣', name: '첫 비행', title: '하늘을 연 아빠', desc: '첫 비행을 마쳤어요', reward: 20, test: function () { return SAVE.runs >= 1; } },
    { id: 's3', ico: '☁️', name: '구름 넘기', title: '구름 넘는 토실이', desc: '스테이지 3 도달', reward: 30, test: function () { return SAVE.maxStage >= 3; } },
    { id: 's5', ico: '🌇', name: '노을 사냥꾼', title: '노을 사냥꾼', desc: '스테이지 5 도달', reward: 50, test: function () { return SAVE.maxStage >= 5; } },
    { id: 's8', ico: '⛅', name: '구름 언덕', title: '구름 언덕 아기새', desc: '스테이지 8 도달', reward: 70, test: function () { return SAVE.maxStage >= 8; } },
    { id: 's10', ico: '🌈', name: '무지개 너머', title: '무지개 산책자', desc: '스테이지 10 도달', reward: 90, test: function () { return SAVE.maxStage >= 10; } },
    { id: 's15', ico: '🕊️', name: '하늘 끝', title: '하늘 끝 비행', desc: '스테이지 15 도달', reward: 130, test: function () { return SAVE.maxStage >= 15; } },
    { id: 'boss3', ico: '👑', name: '보스 3번', title: '구름 대장 킬러', desc: '보스를 3번 눕혔어요', reward: 40, test: function () { return SAVE.bossKills >= 3; } },
    { id: 'boss10', ico: '🏆', name: '보스 10번', title: '졸음의 왕', desc: '보스를 10번 눕혔어요', reward: 100, test: function () { return SAVE.bossKills >= 10; } },
    { id: 'combo10', ico: '🔥', name: '콤보 10', title: '콤보 요정', desc: '한 판에 콤보 10', reward: 30, test: function () { return SAVE.bestCombo >= 10; } },
    { id: 'combo25', ico: '⚡', name: '콤보 25', title: '연쇄 젖병', desc: '한 판에 콤보 25', reward: 70, test: function () { return SAVE.bestCombo >= 25; } },
    { id: 'fever3', ico: '🌟', name: '피버 3번', title: '피버 스타', desc: '피버를 3번 터뜨렸어요', reward: 50, test: function () { return SAVE.fevers >= 3; } },
    { id: 'bomb5', ico: '💣', name: '폭탄 5번', title: '한 방의 아빠', desc: '필살 폭탄을 5번 썼어요', reward: 40, test: function () { return SAVE.bombsUsed >= 5; } },
    { id: 'twin', ico: '🐥', name: '쌍둥이 출격', title: '쌍둥이 편대장', desc: '토실 편대를 두 번 불렀어요', reward: 60, test: function () { return SAVE.twins >= 2; } },
    { id: 'slot', ico: '🎰', name: '슬롯 한 번', title: '행운의 토실이', desc: '보너스 슬롯을 돌렸어요', reward: 30, test: function () { return SAVE.slots >= 1; } },
    { id: 'hard5', ico: '💥', name: '어려움 S5', title: '하드코어 육아', desc: '어려움에서 스테이지 5', reward: 120, test: function () { return SAVE.hardMax >= 5; } },
    { id: 'jelly', ico: '🍓', name: '별젤리 1000', title: '별젤리 부자', desc: '별젤리를 1000개 모았어요', reward: 50, test: function () { return SAVE.totalJelly >= 1000; } }
  ];
  function currentTitle() { return SAVE.title || '아직 없음'; }

  /* ══════════════════ 저장 ══════════════════ */
  var SAVE_KEY = 'shooter.save.v2';
  var OLD_KEY = 'shooter.save.v1';
  var SAVE = {
    v: 2, points: 0, upg: { stroller: 0, carseat: 0, bottle: 0 },
    best: { score: 0, stage: 1 }, sound: true,
    char: 'balance', diff: 'normal',
    runs: 0, maxStage: 1, hardMax: 0, bossKills: 0, bestCombo: 0,
    fevers: 0, bombsUsed: 0, twins: 0, slots: 0, totalJelly: 0,
    codex: {}, title: ''
  };

  function loadSave() {
    var o = null;
    try {
      var raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem(OLD_KEY);
      if (raw) o = JSON.parse(raw);
    } catch (e) { o = null; }
    if (!o || typeof o !== 'object') return;
    SAVE.points = Math.max(0, Math.floor(o.points || 0));
    var u = o.upg || {};
    SAVE.upg.stroller = clamp(Math.floor(u.stroller || 0), 0, 5);
    SAVE.upg.carseat = clamp(Math.floor(u.carseat || 0), 0, 5);
    SAVE.upg.bottle = clamp(Math.floor(u.bottle || 0), 0, 5);
    SAVE.best.score = Math.max(0, Math.floor((o.best && o.best.score) || 0));
    SAVE.best.stage = Math.max(1, Math.floor((o.best && o.best.stage) || 1));
    SAVE.sound = o.sound !== false;
    SAVE.char = CHARS[o.char] ? o.char : 'balance';
    SAVE.diff = DIFFS[o.diff] ? o.diff : 'normal';
    SAVE.runs = Math.max(0, Math.floor(o.runs || 0));
    SAVE.maxStage = Math.max(1, Math.floor(o.maxStage || SAVE.best.stage || 1));
    SAVE.hardMax = Math.max(0, Math.floor(o.hardMax || 0));
    SAVE.bossKills = Math.max(0, Math.floor(o.bossKills || 0));
    SAVE.bestCombo = Math.max(0, Math.floor(o.bestCombo || 0));
    SAVE.fevers = Math.max(0, Math.floor(o.fevers || 0));
    SAVE.bombsUsed = Math.max(0, Math.floor(o.bombsUsed || 0));
    SAVE.twins = Math.max(0, Math.floor(o.twins || 0));
    SAVE.slots = Math.max(0, Math.floor(o.slots || 0));
    SAVE.totalJelly = Math.max(0, Math.floor(o.totalJelly || 0));
    SAVE.codex = (o.codex && typeof o.codex === 'object') ? o.codex : {};
    SAVE.title = typeof o.title === 'string' ? o.title : '';
  }
  function writeSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) { }
    queueCloudSave();
  }
  var cloudTimer = 0;
  function queueCloudSave() {
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(function () {
      if (window.SHNet) window.SHNet.saveSave({ points: SAVE.points, upg: SAVE.upg, best: SAVE.best });
    }, 1200);
  }

  /* ══════════════════ 장비 상점 ══════════════════ */
  var UP = {
    stroller: {
      name: '유모차', ico: '🍼', sub: '기체 · 부스터',
      costs: [60, 120, 200, 320, 460],
      now: function (lv) { return '이동 ' + Math.round(100 + 14 * lv) + '% · 연사 ' + (0.24 * (1 - 0.05 * lv)).toFixed(2) + '초'; },
      next: function (lv) { return '이동 ' + Math.round(114 + 14 * lv) + '% · 연사 ' + (0.24 * (1 - 0.05 * (lv + 1))).toFixed(2) + '초'; }
    },
    carseat: {
      name: '카시트', ico: '🧺', sub: '방어막 · 내구도',
      costs: [70, 130, 210, 330, 470],
      now: function (lv) { return '하트 ' + (3 + lv) + '개 · 실드 ' + Math.floor(lv / 2) + '개'; },
      next: function (lv) { return '하트 ' + (4 + lv) + '개 · 실드 ' + Math.floor((lv + 1) / 2) + '개'; }
    },
    bottle: {
      name: '젖병', ico: '✨', sub: '무기 · 탄막',
      costs: [80, 150, 240, 360, 520],
      now: function (lv) { return shotsFor(lv).length + '줄 탄 · 공격 ' + dmgFor(lv); },
      next: function (lv) { return shotsFor(lv + 1).length + '줄 탄 · 공격 ' + dmgFor(lv + 1); }
    }
  };
  function maxHearts() { return clamp(3 + SAVE.upg.carseat + CH().hp, 2, 9); }
  function startShield() { return Math.floor(SAVE.upg.carseat / 2); }
  function fireInterval() { return Math.max(0.1, (0.24 * (1 - 0.05 * SAVE.upg.stroller)) / CH().fire); }
  function moveSpeed() { return (0.64 + 0.09 * SAVE.upg.stroller) * CH().speed; }   /* 화면 폭/초 */
  function dmgFor(lv) { return (lv >= 4 ? 2 : 1) * CH().dmg; }
  function shotsFor(lv) {
    if (lv <= 0) return [{ dx: 0, ang: 0 }];
    if (lv === 1) return [{ dx: -0.012, ang: 0 }, { dx: 0.012, ang: 0 }];
    if (lv === 2) return [{ dx: -0.016, ang: -0.06 }, { dx: 0.016, ang: 0.06 }];
    if (lv === 3) return [{ dx: 0, ang: 0 }, { dx: -0.021, ang: -0.12 }, { dx: 0.021, ang: 0.12 }];
    if (lv === 4) return [{ dx: 0, ang: 0 }, { dx: -0.022, ang: -0.12 }, { dx: 0.022, ang: 0.12 }];
    return [{ dx: 0, ang: 0 }, { dx: -0.017, ang: -0.07 }, { dx: 0.017, ang: 0.07 }, { dx: -0.032, ang: -0.2 }, { dx: 0.032, ang: 0.2 }];
  }

  /* ══════════════════ 소리 ══════════════════ */
  var AC = null, soundOn = true, lastShootSfx = 0;
  function ac() {
    if (!AC) {
      try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; }
    }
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
    shoot: function () { var n = performance.now(); if (n - lastShootSfx < 110) return; lastShootSfx = n; tone('triangle', 780, 1020, 0.05, 0.015); },
    kill: function () { tone('sine', 660, 1020, 0.11, 0.045); tone('triangle', 980, 1280, 0.09, 0.028, 0.035); },
    pick: function () { tone('sine', 920, 1380, 0.13, 0.05); },
    hurt: function () { tone('sawtooth', 250, 110, 0.3, 0.06); },
    boss: function () { tone('triangle', 170, 290, 0.5, 0.05); tone('sine', 110, 80, 0.6, 0.05, 0.1); },
    clear: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone('sine', f, f, 0.22, 0.05, i * 0.09); }); },
    over: function () { [523, 440, 349, 262].forEach(function (f, i) { tone('sine', f, f * 0.98, 0.3, 0.05, i * 0.13); }); },
    ui: function () { tone('sine', 660, 880, 0.07, 0.03); },
    fever: function () { [392, 523, 659, 784, 1046].forEach(function (f, i) { tone('square', f, f * 1.01, 0.18, 0.035, i * 0.07); }); },
    bomb: function () { tone('sawtooth', 160, 40, 0.55, 0.09); tone('sine', 90, 35, 0.7, 0.08, 0.02); },
    combo: function (n) { tone('square', 700 + Math.min(n, 30) * 18, 1200, 0.1, 0.03); },
    warn: function () { tone('square', 300, 260, 0.14, 0.025); },
    unlock: function () { [784, 988, 1318].forEach(function (f, i) { tone('sine', f, f, 0.2, 0.045, i * 0.1); }); },
    slot: function () { tone('square', 500, 500, 0.06, 0.03); }
  };

  /* ══════════════════ 화면·좌표 ══════════════════ */
  var canvas = $('#game'), ctx = canvas.getContext('2d');
  var wrap = $('#stageWrap');
  var V = { w: 1000, h: 640, scale: 1, dpr: 1 };
  function VS() { return Math.min(V.w, V.h * 0.72); }

  function resize() {
    var cw = Math.max(200, wrap.clientWidth), ch = Math.max(200, wrap.clientHeight);
    var dpr = Math.min(2.5, window.devicePixelRatio || 1);
    var W = 1000, H = W * ch / cw;
    if (H < 640) { H = 640; W = H * cw / ch; }
    V.w = W; V.h = H; V.dpr = dpr; V.scale = cw / W;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    ctx.setTransform(dpr * V.scale, 0, 0, dpr * V.scale, 0, 0);
    if (P) {
      P.x = clamp(P.x, 0.07 * V.w, 0.93 * V.w);
      P.y = clamp(P.y, minY(), 0.93 * V.h);
    }
    buildStars();
    if (!G.running) drawIdle();
  }
  function minY() { return 0.145 * V.h; }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 180); });

  /* ══════════════════ 게임 상태 ══════════════════ */
  var G = {
    running: false, paused: false, over: false, mode: 'solo', online: null,
    seed: 1, stage: 1, stageT: 0, phase: 'wave', wave: null, waveIdx: 0,
    score: 0, kills: 0, time: 0, fireT: 0, clearT: 0,
    enemies: [], shots: [], ebullets: [], pickups: [], parts: [], pops: [], mates: [], stars: [],
    boss: null, bossDmgQ: 0, bossFlushT: 0, bossDone: false,
    combo: 0, comboT: 0, maxCombo: 0, feversRun: 0,
    fever: 0, feverT: 0, feverOn: false,
    bombs: 1, powerLv: 0, powerT: 0, magnetT: 0,
    hurtT: 0, shake: 0, flash: 0, flashColor: '255,90,90', lastFrame: 0,
    partner: null, partnerHeart: 0, room: null, sentAt: 0, lastStartAt: 0,
    slotStage: 0, slotOpen: false, slotSpun: false, slotReward: null, slotMult: 1, newBadges: [],
    storm: 0
  };
  var P = null;

  function newPlayer() {
    return {
      x: V.w * 0.5, y: V.h * 0.82, hp: maxHearts(), maxHp: maxHearts(), shield: startShield(),
      inv: 2.2, vx: 0, alive: true, lastX: V.w * 0.5
    };
  }

  /* ══════════════════ 들판 꽃·꽃잎 ══════════════════ */
  function buildStars() {
    var rng = mulberry(0x51ED);
    G.stars = [];
    var kinds = ['flower', 'flower', 'flower', 'grass', 'petal', 'bush'];
    for (var i = 0; i < 78; i += 1) {
      var kind = kinds[Math.floor(rng() * kinds.length)];
      G.stars.push({
        x: rng() * V.w, y: rng() * V.h,
        r: (kind === 'bush' ? 9 : kind === 'grass' ? 7 : 3) + rng() * (kind === 'bush' ? 7 : 3.6),
        a: 0.45 + rng() * 0.45, tw: rng() * TAU,
        sp: 22 + rng() * 58, kind: kind, tone: Math.floor(rng() * 3)
      });
    }
  }

  /* 스테이지 구간별 풍경: 1~2 아침 들판 → 3~4 노을 동산 → 5~6 벛꽃 언덕 → 그 뒤로 돌아가며 */
  function skyBand(stage) {
    var s = Math.max(1, stage);
    if (s <= 2) return 0;     /* 아침 들판 */
    if (s <= 4) return 1;     /* 노을 동산 */
    if (s <= 6) return 2;     /* 벛꽃 언덕 */
    return 3 + (s - 7) % 3;   /* 민들레·해질녘·벚꽃 돌아가며 */
  }

  /* 난이도 커브 — 초반은 짧고 경쾌하게, 뒤로 갈수록 길고 빽빽하게 */
  function stagePlan(stage) {
    var s = Math.max(1, stage);
    return {
      dur: Math.min(18 + (s - 1) * 3.6, 56),
      gap: Math.max(1.15, 2.05 - (s - 1) * 0.11),
      hp: 2 + Math.floor((s - 1) * 0.8),
      speed: Math.min(1.45, 0.86 + (s - 1) * 0.045),
      count: 1 + Math.min(3, Math.floor(s / 3)),
      drop: 1 + Math.min(0.5, (s - 1) * 0.03),
      bossHp: Math.round((26 + 16 * s) * (1 + Math.max(0, s - 8) * 0.06))
    };
  }
  function eSpdMul() { return stagePlan(G.stage).speed * DF().eSpd; }

  /* ══════════════════ 스테이지 만들기(같은 시드 = 같은 하늘) ══════════════════ */
  function buildStage(seed, stage, diff) {
    var rng = mulberry((seed ^ Math.imul(stage, 2654435761)) >>> 0);
    var plan = stagePlan(stage);
    var dur = plan.dur;
    var events = [];
    var t = stage <= 2 ? 1.6 : 1.2;
    while (t < dur - 2.4) {
      var r = rng();
      var bombP = stage <= 2 ? 0.05 : Math.min(0.16, 0.08 + stage * 0.012);
      var kind = r < bombP ? 'bomb' : (stage >= 3 && r < bombP + 0.2 ? 'dart' : 'cloud');
      var count = 1 + Math.floor(rng() * Math.min(4, 2 + Math.floor(stage / 3)));
      var pattern = Math.floor(rng() * 3);
      var x0 = 0.16 + rng() * 0.68;
      for (var i = 0; i < count; i += 1) {
        var x = x0;
        if (pattern === 1) x = x0 + (i - (count - 1) / 2) * 0.15;
        if (pattern === 2) x = 0.14 + (0.72 / Math.max(1, count)) * (i + rng() * 0.6);
        events.push({
          t: t + i * 0.2, kind: kind, x: clamp(x, 0.1, 0.9),
          phase: rng() * TAU, amp: (stage <= 2 ? 0.006 : 0.008) + rng() * (stage <= 2 ? 0.03 : 0.045),
          freq: 0.65 + rng() * (stage <= 2 ? 0.6 : 0.85),
          rank: i
        });
      }
      t += Math.max(1.15, plan.gap / diff.rate) + rng() * 0.6;
    }
    return { duration: dur, events: events };
  }

  /* ══════════════════ 시작·끝 ══════════════════ */
  function startSolo() {
    hideOverlays();
    beginGame(window.SHNet ? window.SHNet.newSeed() : Math.floor(Math.random() * 1e9), null);
  }

  function beginGame(seed, online) {
    hideOverlays();
    G.running = true; G.paused = false; G.over = false;
    G.mode = online ? 'online' : 'solo'; G.online = online || null;
    G.seed = seed; G.stage = 1; G.stageT = 0; G.phase = 'wave';
    G.score = 0; G.kills = 0; G.time = 0; G.fireT = 0; G.clearT = 0;
    G.enemies = []; G.shots = []; G.ebullets = []; G.pickups = []; G.parts = []; G.pops = []; G.mates = [];
    G.boss = null; G.bossDmgQ = 0; G.bossFlushT = 0; G.bossDone = false;
    G.combo = 0; G.comboT = 0; G.maxCombo = 0; G.feversRun = 0;
    G.fever = 0; G.feverT = 0; G.feverOn = false;
    G.bombs = 1 + (SAVE.upg.carseat >= 4 ? 1 : 0);
    G.powerLv = 0; G.powerT = 0; G.magnetT = 0; G.hurtT = 0;
    G.shake = 0; G.flash = 0; G.partner = null;
    G.slotStage = 0; G.slotOpen = false; G.slotReward = null; G.newBadges = [];
    P = newPlayer();
    startStage(1);
    $('#hud').hidden = false;
    $('#splash').classList.remove('is-on');
    $('#partner').hidden = !online;
    if (online) {
      $('#partnerName').textContent = online.seat === 0 ? '토실맘' : '토실빠';
      if (window.SHNet) { window.SHNet.armPresence(online.code); sendState(true); }
    }
    resize();
    G.lastFrame = performance.now();
    showHint();
    updateHud(true);
    drawPortrait(true);
    say('출발! 화면을 끌어서 토실이를 움직여요');
  }

  function startStage(n) {
    G.stage = n; G.stageT = 0; G.phase = 'wave';
    G.wave = buildStage(G.seed, n, DF());
    G.waveIdx = 0;
    G.boss = null; G.bossDone = false; G.bossDmgQ = 0;
    $('#bossWrap').hidden = true;
    if (n > SAVE.maxStage) SAVE.maxStage = n;
    if (SAVE.diff === 'hard' && n > SAVE.hardMax) SAVE.hardMax = n;
    writeSave();
    checkCodex(true);
    var bandName = SKY[skyBand(n)].name || '파스텔 들판';
    banner(n === 1 ? '스테이지 1\n' + bandName + '이 열렸어요' : (n % 5 === 0 ? '스테이지 ' + n + '\n보너스 슬롯이 기다려요!' : '스테이지 ' + n + '\n' + bandName));
    updateHud(true);
    updateBombBtn();
  }

  function enterBoss() {
    if (G.phase === 'boss') return;
    G.phase = 'boss';
    var d = DF();
    var hp = Math.round(stagePlan(G.stage).bossHp * d.eHp);
    if (G.online) hp = Math.round(hp * 1.7);
    G.boss = {
      x: V.w * 0.5, y: -0.15 * V.h, r: 0.2 * VS(), hp: hp, max: hp, t: 0, appear: 0,
      flash: 0, cool: 1.1, act: null, beamX: 0, chip: 0
    };
    G.bossDone = false;
    banner('보스 등장!\n' + bossName());
    SFX.boss();
    $('#bossWrap').hidden = false;
    $('#bossName').textContent = bossName();
    if (G.online && window.SHNet) {
      window.SHNet.ensureBoss(G.online.code, G.stage, hp).then(function (b) {
        if (b && G.boss && b.stage === G.stage) { G.boss.max = b.max || hp; G.boss.hp = typeof b.hp === 'number' ? b.hp : hp; }
      });
    }
  }
  function bossName() {
    var names = ['졸음 구름 대장', '뭉게뭉게 대왕', '하품 구름 군주', '별삼킨 구름', '몽글 대장', '잠꾸러기 구름왕', '은하 구름 여왕'];
    return names[(G.stage - 1) % names.length];
  }

  function bossDefeated() {
    if (G.bossDone) return;
    G.bossDone = true;
    if (!G.boss) return;
    var b = G.boss;
    var bonus = Math.round((20 + 15 * G.stage) * DF().score);
    boom(b.x, b.y, 30, '#FFE0A8');
    boom(b.x, b.y, 16, '#FF9FB2');
    G.boss = null;
    $('#bossWrap').hidden = true;
    G.phase = 'clear';
    G.clearT = 2.2;
    G.shake = 16; G.flash = 1; G.flashColor = '255,220,150';
    addScore(bonus, false);
    SAVE.bossKills += 1; writeSave(); checkCodex(true);
    banner('스테이지 ' + G.stage + ' 클리어!\n★ ' + bonus + ' 별젤리');
    SFX.clear();
    if (P && P.hp < P.maxHp && G.stage % 2 === 0) { P.hp += 1; }
    // 보스 확정 드랍
    dropItem(b.x, b.y, pick(['bomb', 'shield', 'heart']));
    dropItem(b.x + 0.05 * VS(), b.y, pick(['power', 'fever', 'magnet']));
    dropItem(b.x - 0.05 * VS(), b.y, 'jellyBig');
    if (G.stage % 5 === 0) G.slotStage = G.stage;
    updateHud(true);
  }

  function endRun(byQuit) {
    if (G.over) return;
    G.over = true; G.running = false;
    if (P) P.alive = false;
    $('#hud').hidden = true;
    SAVE.runs += 1;
    if (G.maxCombo > SAVE.bestCombo) SAVE.bestCombo = G.maxCombo;
    writeSave();
    checkCodex(true);
    var isBest = G.score > SAVE.best.score;
    if (isBest) {
      SAVE.best.score = G.score;
      SAVE.best.stage = Math.max(SAVE.best.stage, G.stage);
      writeSave();
      if (window.SHNet) window.SHNet.submitBest({ score: G.score, stage: G.stage });
    }
    renderResult(isBest, byQuit);
    if (G.online && window.SHNet) {
      window.SHNet.sendResult(G.online.code, { score: G.score, stage: G.stage, hp: 0, at: window.SHNet.now(), quit: !!byQuit });
    }
    if (!byQuit) SFX.over();
  }

  /* ══════════════════ 점수·콤보·피버 ══════════════════ */
  function comboMult() { return 1 + Math.min(G.combo, 40) * 0.05; }
  function addScore(n, popup) {
    if (!n) return;
    var amount = Math.round(n * comboMult() * DF().score);
    G.score += amount;
    SAVE.points += amount;
    SAVE.totalJelly += amount;
    if (popup && P) popupAt(P.x, P.y - 0.06 * V.h, '+' + amount);
    updateHud();
    writeSave();
  }
  function bumpCombo() {
    if (G.comboT > 0) G.combo += 1; else G.combo = 1;
    G.comboT = 1.9;
    if (G.combo > G.maxCombo) G.maxCombo = G.combo;
    if (G.combo > SAVE.bestCombo) SAVE.bestCombo = G.combo;
    if (G.combo === 5 || G.combo === 10 || G.combo === 15 || G.combo === 20 || (G.combo > 20 && G.combo % 10 === 0)) {
      comboFx('COMBO ×' + (Math.round(comboMult() * 100) / 100));
      SFX.combo(G.combo);
    }
    if (G.combo >= 10) checkCodex(true);
    updateHud(true);
  }
  var comboFxT = 0;
  function comboFx(text) {
    var el = $('#comboFx');
    if (!el) return;
    el.hidden = false; el.textContent = text;
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(comboFxT);
    comboFxT = setTimeout(function () { el.hidden = true; }, 700);
  }

  var FEVER_DUR = 6.5;
  function gainFever(n) {
    if (G.feverOn) return;
    G.fever = clamp(G.fever + n, 0, 100);
    if (G.fever >= 100) startFever();
    updateHud(true);
  }
  function startFever() {
    G.feverOn = true; G.feverT = FEVER_DUR; G.fever = 100;
    if (P) P.inv = Math.max(P.inv, FEVER_DUR + 0.2);
    SAVE.fevers += 1; G.feversRun += 1; writeSave(); checkCodex(true);
    $('#feverFx').hidden = false;
    var el = $('#feverFx');
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    setTimeout(function () { el.hidden = true; }, 1100);
    SFX.fever();
    if (window.navigator.vibrate) try { window.navigator.vibrate([30, 40, 30]); } catch (e) { }
    updateHud(true);
  }

  /* ══════════════════ 필살 폭탄 ══════════════════ */
  function useBomb() {
    if (!G.running || G.paused || G.over || !P || !P.alive) return;
    if (G.bombs <= 0) { toastFlash('폭탄이 없어요 · 슬롯이나 드랍으로 모아요'); return; }
    G.bombs -= 1;
    SAVE.bombsUsed += 1; writeSave(); checkCodex(true);
    G.flash = 1.2; G.flashColor = '255,240,200'; G.shake = 20;
    // 적 탄환 전부 제거
    for (var i = 0; i < G.ebullets.length; i += 1) spark(G.ebullets[i].x, G.ebullets[i].y, 2, '#FFD08A');
    G.ebullets = [];
    // 광역 데미지
    for (var j = G.enemies.length - 1; j >= 0; j -= 1) {
      var e = G.enemies[j];
      e.hp -= 12; e.flash = 0.2;
      if (e.hp <= 0) killEnemy(j, true);
    }
    if (G.boss) {
      var dmg = Math.max(24, Math.round(G.boss.max * 0.15));
      G.boss.flash = 0.2;
      if (G.online) { G.bossDmgQ += dmg; }
      else { G.boss.hp = Math.max(0, G.boss.hp - dmg); if (G.boss.hp <= 0) bossDefeated(); }
    }
    boom(P.x, P.y, 34, '#FFE9B0');
    boom(P.x, P.y, 18, '#FFB08A');
    var btn = $('#bombBtn');
    btn.classList.remove('is-boom'); void btn.offsetWidth; btn.classList.add('is-boom');
    SFX.bomb();
    if (window.navigator.vibrate) try { window.navigator.vibrate([60, 30, 80]); } catch (e) { }
    banner('필살 폭탄!');
    updateBombBtn();
    updateHud(true);
  }
  function updateBombBtn() {
    var btn = $('#bombBtn');
    if (!btn) return;
    $('#bombCount').textContent = G.bombs;
    btn.setAttribute('data-empty', G.bombs > 0 ? '0' : '1');
  }

  /* ══════════════════ 드랍 ══════════════════ */
  function dropItem(x, y, kind) {
    G.pickups.push({ kind: kind, x: x, y: y, vy: 0.085 * V.h, r: 0.028 * VS(), t: 0, vx: rand(-10, 10) });
  }
  function rollDrop(x, y) {
    var r = Math.random();
    if (r < 0.012) { dropItem(x, y, Math.random() < 0.5 ? 'bomb' : 'star'); return; }       /* 희귀 1% */
    if (r < 0.042) { dropItem(x, y, pick(['shield', 'heart', 'fever'])); return; }            /* 중급 3% */
    if (r < 0.115) { dropItem(x, y, pick(['jelly', 'power', 'magnet'])); }                    /* 일반 7% */
  }
  function rollMate(x, y) {
    if (G.mates.length >= 2) return;
    var r = Math.random();
    if (r < 0.01) { spawnMate(-1); spawnMate(1); }
    else if (r < 0.03) spawnMate(Math.random() < 0.5 ? -1 : 1);
  }
  function spawnMate(side) {
    if (G.mates.some(function (m) { return m.side === side; })) return;
    G.mates.push({ side: side, life: 7, t: 0, cool: 0.25, x: P.x + side * 0.1 * VS(), y: P.y + 0.03 * V.h });
    SAVE.twins += 1; writeSave(); checkCodex(true);
    banner(side < 0 ? '토실 1호 출격!' : '토실 2호 출격!');
    tone('sine', 700, 1100, 0.16, 0.045);
  }

  /* ══════════════════ 입력 ══════════════════ */
  var drag = null;
  function posFromEvent(e) {
    var r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) / r.width * V.w,
      y: (e.clientY - r.top) / r.height * V.h
    };
  }
  canvas.addEventListener('pointerdown', function (e) {
    if (!G.running || G.paused || !P) return;
    e.preventDefault();
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    var p = posFromEvent(e);
    drag = { px: p.x, py: p.y, ox: P.x, oy: P.y };
    hideHint();
    ac();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drag || !G.running || G.paused || !P) return;
    e.preventDefault();
    var p = posFromEvent(e);
    P.x = clamp(drag.ox + (p.x - drag.px) * 1.22, 0.07 * V.w, 0.93 * V.w);
    P.y = clamp(drag.oy + (p.y - drag.py) * 1.22, minY(), 0.93 * V.h);
  });
  function endDrag() { drag = null; }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  window.addEventListener('pointerup', endDrag);

  var keys = {};
  window.addEventListener('keydown', function (e) {
    keys[e.key] = true;
    if (e.key === ' ' && G.running) { e.preventDefault(); togglePause(); }
    if ((e.key === 'b' || e.key === 'B') && G.running) useBomb();
  });
  window.addEventListener('keyup', function (e) { keys[e.key] = false; });
  window.addEventListener('pagehide', function () { try { writeSave(); } catch (e) { } });

  var hintT = 0;
  function showHint() {
    var el = $('#dragHint');
    if (!el) return;
    el.classList.remove('is-off');
    clearTimeout(hintT);
    hintT = setTimeout(hideHint, 5200);
  }
  function hideHint() { var el = $('#dragHint'); if (el) el.classList.add('is-off'); }

  /* ══════════════════ 업데이트 ══════════════════ */
  function update(dt) {
    G.time += dt;
    G.stageT += dt;
    if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 2.6);
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 24);
    if (G.hurtT > 0) G.hurtT -= dt;
    if (G.magnetT > 0) G.magnetT -= dt;
    if (G.powerT > 0) { G.powerT -= dt; if (G.powerT <= 0) G.powerLv = 0; }

    if (G.feverOn) {
      G.feverT -= dt;
      G.fever = Math.max(0, 100 * (G.feverT / FEVER_DUR));
      if (G.feverT <= 0) { G.feverOn = false; G.fever = 0; updateHud(true); }
      updateHud();
    }
    if (G.comboT > 0) {
      G.comboT -= dt;
      if (G.comboT <= 0) { G.combo = 0; updateHud(true); }
    }

    /* 키보드(데스크톱 확인용) */
    if (P && P.alive) {
      var kx = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0);
      var ky = (keys.ArrowDown || keys.s ? 1 : 0) - (keys.ArrowUp || keys.w ? 1 : 0);
      if (kx || ky) {
        var len = Math.hypot(kx, ky) || 1;
        P.x = clamp(P.x + kx / len * moveSpeed() * V.w * dt, 0.07 * V.w, 0.93 * V.w);
        P.y = clamp(P.y + ky / len * moveSpeed() * V.h * 0.9 * dt, minY(), 0.93 * V.h);
      }
    }

    if (G.phase === 'wave') {
      while (G.waveIdx < G.wave.events.length && G.wave.events[G.waveIdx].t <= G.stageT) {
        spawnFromEvent(G.wave.events[G.waveIdx]);
        G.waveIdx += 1;
      }
      if (G.stageT >= G.wave.duration) enterBoss();
    } else if (G.phase === 'clear') {
      G.clearT -= dt;
      fadeEBullets(dt);
      if (G.clearT <= 0) {
        if (G.slotStage) { openSlot(G.slotStage); G.slotStage = 0; }
        else startStage(G.stage + 1);
      }
    } else if (G.phase === 'boss') {
      updateBoss(dt);
    }

    updatePlayer(dt);
    updateMates(dt);
    updateShots(dt);
    updateEnemies(dt);
    updateEBullets(dt);
    updatePickups(dt);
    updateParticles(dt);
    updateBossNet(dt);
  }

  function spawnFromEvent(ev) {
    var d = DF();
    var plan = stagePlan(G.stage);
    var baseR = (ev.kind === 'bomb' ? 0.046 : ev.kind === 'dart' ? 0.036 : 0.056) * VS();
    var hp = ev.kind === 'bomb' ? 2 + Math.floor(G.stage / 5) : ev.kind === 'dart' ? 2 + Math.floor(G.stage / 4) : plan.hp;
    hp = Math.max(1, Math.round(hp * d.eHp));
    G.enemies.push({
      kind: ev.kind,
      x: ev.x * V.w, y: -0.07 * V.h, baseX: ev.x * V.w,
      r: baseR, hp: hp, maxHp: hp,
      t: 0, phase: ev.phase, amp: ev.amp * V.w, freq: ev.freq,
      vy: (ev.kind === 'bomb' ? 0.1 : ev.kind === 'dart' ? 0.095 : 0.082 + 0.0052 * Math.min(G.stage, 14)) * V.h * d.eSpd * (G.stage <= 2 ? 0.92 : 1),
      vx: 0, flash: 0, dead: false, bubbleT: rand(1.6, 3.0),
      mode: 'in', warnX: 0
    });
  }

  /* 살짝 조준 보정 — 위쪽 가까운 적(또는 보스) 쪽으로 총이 기운다. */
  function aimAngle() {
    if (!P) return 0;
    var best = null, bd = 1e9;
    for (var i = 0; i < G.enemies.length; i += 1) {
      var e = G.enemies[i];
      if (e.y > P.y - 0.02 * V.h) continue;
      var dx = e.x - P.x;
      if (Math.abs(dx) > 0.3 * V.w) continue;
      var d = Math.hypot(dx, e.y - P.y);
      if (d < bd) { bd = d; best = e; }
    }
    if (!best && G.boss && G.phase === 'boss' && Math.abs(G.boss.x - P.x) < 0.36 * V.w) best = G.boss;
    if (!best) return 0;
    var bx = best.x, by = best.y;
    var fly = Math.max(0, P.y - by) / (1.05 * V.h);
    if (best === G.boss) bx += Math.cos(G.boss.t * 0.55) * 0.29 * V.w * 0.55 * fly;
    else bx += (best.vx || 0) * fly;
    return clamp(Math.atan2(bx - P.x, P.y - by), -0.34, 0.34);
  }

  function updatePlayer(dt) {
    if (!P) return;
    G.fireT -= dt;
    if (P.inv > 0) P.inv -= dt;
    if (!P.alive) return;
    if (G.fireT <= 0) {
      var base = fireInterval();
      G.fireT = G.feverOn ? base * 0.68 : base;
      var lv = SAVE.upg.bottle;
      var shots = shotsFor(lv);
      var aim = aimAngle();
      var dmg = dmgFor(lv) * (1 + 0.35 * G.powerLv) * (G.feverOn ? 1.3 : 1);
      for (var i = 0; i < shots.length; i += 1) {
        var s = shots[i];
        var a = clamp(aim + s.ang, -0.62, 0.62);
        pushShot(P.x + s.dx * VS(), P.y - 0.03 * V.h, a, dmg);
      }
      if (G.powerLv > 0) {
        pushShot(P.x - 0.03 * VS(), P.y - 0.02 * V.h, clamp(aim - 0.16, -0.62, 0.62), dmg * 0.7);
        pushShot(P.x + 0.03 * VS(), P.y - 0.02 * V.h, clamp(aim + 0.16, -0.62, 0.62), dmg * 0.7);
      }
      if (G.feverOn) {
        for (var k = -2; k <= 2; k += 1) {
          if (k === 0) continue;
          pushShot(P.x, P.y - 0.02 * V.h, clamp(aim + k * 0.17, -0.7, 0.7), dmg * 0.5, true);
        }
      }
      SFX.shoot();
    }
    // 엔진 반짝임
    if (Math.random() < 0.6) {
      G.parts.push({ x: P.x + rand(-0.02, 0.02) * VS(), y: P.y + 0.055 * VS(), vx: rand(-14, 14), vy: rand(60, 130), life: 0.35, max: 0.35, r: rand(1.4, 3), c: G.feverOn ? 'rgba(255,214,120,.9)' : 'rgba(180,235,255,.8)' });
    }
  }

  function pushShot(x, y, ang, dmg, small) {
    G.shots.push({
      x: x, y: y,
      vx: Math.sin(ang) * 1.15 * V.h, vy: -Math.cos(ang) * 1.15 * V.h,
      r: (small ? 0.013 : 0.018) * VS(), dmg: dmg, t: 0,
      rot: ang, big: (dmg >= 2 || G.powerLv > 0)
    });
  }

  function updateMates(dt) {
    for (var i = G.mates.length - 1; i >= 0; i -= 1) {
      var m = G.mates[i];
      m.life -= dt; m.t += dt;
      if (m.life <= 0) { G.mates.splice(i, 1); continue; }
      var tx = P.x + m.side * 0.165 * VS();
      var ty = P.y + 0.055 * V.h + Math.sin(m.t * 3 + m.side) * 0.008 * V.h;
      m.x += (tx - m.x) * Math.min(1, dt * 9);
      m.y += (ty - m.y) * Math.min(1, dt * 9);
      m.cool -= dt;
      if (m.cool <= 0 && P.alive) {
        m.cool = 0.28;
        var aim = aimAngle();
        G.shots.push({
          x: m.x, y: m.y - 0.02 * V.h,
          vx: Math.sin(aim) * 1.1 * V.h, vy: -Math.cos(aim) * 1.1 * V.h,
          r: 0.013 * VS(), dmg: 1 * CH().dmg, t: 0, rot: aim, small: true
        });
        if (Math.random() < 0.5) tone('triangle', 900, 1100, 0.04, 0.012);
      }
      if (Math.random() < 0.35) {
        G.parts.push({ x: m.x, y: m.y + 0.03 * VS(), vx: rand(-8, 8), vy: rand(40, 80), life: 0.3, max: 0.3, r: rand(1, 2.4), c: 'rgba(255,230,160,.8)' });
      }
    }
  }

  function updateShots(dt) {
    var i, j;
    for (i = G.shots.length - 1; i >= 0; i -= 1) {
      var s = G.shots[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.t += dt;
      if (s.y < -0.05 * V.h) { G.shots.splice(i, 1); continue; }
      var hit = false;
      for (j = G.enemies.length - 1; j >= 0; j -= 1) {
        var e = G.enemies[j];
        if (e.dead || e.y < 0.15 * V.h) continue;
        if (Math.hypot(s.x - e.x, s.y - e.y) < e.r * 0.92 + s.r) {
          e.hp -= s.dmg; e.flash = 0.16;
          spark(s.x, s.y, 3, '#CFF3FF');
          hit = true;
          if (e.hp <= 0) killEnemy(j, false);
          break;
        }
      }
      if (!hit && G.boss && G.phase === 'boss' && G.boss.appear > 0.45) {
        var b = G.boss;
        if (Math.hypot(s.x - b.x, s.y - b.y) < b.r * 0.86 + s.r) {
          b.flash = 0.14;
          spark(s.x, s.y, 3, '#FFE9B8');
          gainFever(0.5);
          hit = true;
          if (!G.online) {
            b.hp = Math.max(0, b.hp - s.dmg);
            if (b.hp <= 0) bossDefeated();
          } else {
            G.bossDmgQ += s.dmg;
          }
        }
      }
      if (hit) G.shots.splice(i, 1);
    }
  }

  function killEnemy(idx, byBomb) {
    var e = G.enemies[idx];
    if (!e) return;
    e.dead = true;
    G.enemies.splice(idx, 1);
    G.kills += 1;
    boom(e.x, e.y, e.kind === 'bomb' ? 12 : 9, e.kind === 'dart' ? '#FFB3A0' : (e.kind === 'bomb' ? '#E2C8FF' : '#FFC9D8'));
    var pts = e.kind === 'bomb' ? 4 : e.kind === 'dart' ? 3 : 2;
    addScore(pts, false);
    popupAt(e.x, e.y, '+' + Math.round(pts * comboMult()));
    bumpCombo();
    SFX.kill();
    if (!byBomb) gainFever(e.kind === 'bomb' ? 7 : 5);
    else gainFever(2);
    if (!byBomb) { rollDrop(e.x, e.y); rollMate(e.x, e.y); }
    else if (Math.random() < 0.3) rollDrop(e.x, e.y);
    if (G.shake < 4) G.shake = 4;
  }

  function updateEnemies(dt) {
    var d = DF();
    for (var i = G.enemies.length - 1; i >= 0; i -= 1) {
      var e = G.enemies[i];
      e.t += dt;
      if (e.flash > 0) e.flash -= dt;

      if (e.kind === 'dart') {
        if (e.mode === 'in') {
          e.y += e.vy * dt;
          if (e.y > 0.17 * V.h) { e.mode = 'hover'; e.t = 0; e.warnX = P ? P.x : V.w / 2; }
        } else if (e.mode === 'hover') {
          e.y += Math.sin(e.t * 3) * 0.3;
          if (e.t > 0.5) { e.mode = 'warn'; e.t = 0; e.warnX = P ? P.x : V.w / 2; SFX.warn(); }
        } else if (e.mode === 'warn') {
          if (e.t > 0.7) {
            e.mode = 'dash'; e.t = 0;
            var ang = Math.atan2((P ? P.y : V.h) - e.y, (P ? P.x : V.w / 2) - e.x);
            e.vx = Math.cos(ang) * 0.78 * V.h; e.vy = Math.sin(ang) * 0.78 * V.h;
            tone('sawtooth', 500, 200, 0.16, 0.035);
          }
        } else {
          e.x += e.vx * dt; e.y += e.vy * dt;
          if (Math.random() < 0.5) spark(e.x, e.y, 1, '#FF8A6A');
        }
      } else {
        e.y += e.vy * dt;
        var nx = e.baseX + Math.sin(e.t * e.freq + e.phase) * e.amp;
        e.vx = (nx - e.x) / Math.max(dt, 0.001);
        e.x = nx;
        if (e.kind === 'bomb') {
          e.bubbleT -= dt;
          if (e.bubbleT <= 0 && e.y > 0.1 * V.h) {
            e.bubbleT = rand(3.0, 4.6) / (d.eShoot * (0.85 + Math.min(0.6, G.stage * 0.05)));
            if (P) shootAim(e.x, e.y, 0.23 * V.h, d);
          }
        }
      }

      if (e.y > V.h + e.r * 2 || (e.kind === 'dart' && e.mode === 'dash' && e.t > 2.2)) { G.enemies.splice(i, 1); continue; }
      if (P && P.alive && P.inv <= 0) {
        if (Math.hypot(P.x - e.x, P.y - e.y) < e.r * 0.78 + 0.032 * VS()) {
          G.enemies.splice(i, 1);
          boom(e.x, e.y, 8, '#FFC9CF');
          hurt();
        }
      }
    }
  }

  function shootAim(x, y, speed, d) {
    if (!P) return;
    var ang = Math.atan2(P.y - y, P.x - x);
    var sp = speed * eSpdMul();
    eShot(x, y, Math.cos(ang) * sp, Math.sin(ang) * sp, 0.018);
  }
  function shootFan(x, y, speed, n, spread, d) {
    for (var i = 0; i < n; i += 1) {
      var a = Math.PI / 2 + (i - (n - 1) / 2) * spread;
      var sp = speed * eSpdMul();
      eShot(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.019);
    }
  }
  function eShot(x, y, vx, vy, r, kind) {
    G.ebullets.push({ x: x, y: y, vx: vx, vy: vy, r: r * VS(), t: 0, k: kind || 'orb' });
  }

  function updateEBullets(dt) {
    for (var i = G.ebullets.length - 1; i >= 0; i -= 1) {
      var b = G.ebullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.t += dt;
      if (b.y > V.h + 40 || b.y < -80 || b.x < -80 || b.x > V.w + 80) { G.ebullets.splice(i, 1); continue; }
      if (P && P.alive && P.inv <= 0 && Math.hypot(P.x - b.x, P.y - b.y) < b.r + 0.03 * VS()) {
        G.ebullets.splice(i, 1);
        hurt();
      }
    }
  }
  function fadeEBullets(dt) {
    for (var i = G.ebullets.length - 1; i >= 0; i -= 1) {
      G.ebullets[i].t += dt;
      if (G.ebullets[i].t > 0.5) G.ebullets.splice(i, 1);
    }
  }

  function updatePickups(dt) {
    for (var i = G.pickups.length - 1; i >= 0; i -= 1) {
      var k = G.pickups[i];
      k.t += dt;
      k.y += k.vy * dt;
      k.x += Math.sin(k.t * 3 + k.vx) * 0.5;
      if (G.magnetT > 0 && P && P.alive) {
        var dx = P.x - k.x, dy = P.y - k.y, dd = Math.hypot(dx, dy) || 1;
        if (dd < 0.62 * V.w) {
          k.x += dx / dd * 0.5 * V.h * dt;
          k.y += dy / dd * 0.5 * V.h * dt;
        }
      }
      if (k.t > 12 || k.y > V.h + 30) { G.pickups.splice(i, 1); continue; }
      if (P && P.alive && Math.hypot(P.x - k.x, P.y - k.y) < k.r + 0.075 * VS()) {
        applyPickup(k);
        spark(k.x, k.y, 7, '#FFE7A8');
        G.pickups.splice(i, 1);
        updateHud(true);
      }
    }
  }

  function applyPickup(k) {
    SFX.pick();
    if (window.navigator.vibrate) try { window.navigator.vibrate(16); } catch (e) { }
    switch (k.kind) {
      case 'jelly': addScore(8, true); popupAt(k.x, k.y - 20, '+별젤리', '#FFE7A3'); break;
      case 'jellyBig': addScore(40, true); popupAt(k.x, k.y - 20, '+40!', '#FFE7A3'); break;
      case 'heart':
        P.hp = Math.min(P.maxHp, P.hp + 1);
        popupAt(k.x, k.y - 20, '+하트', '#FF9FB2');
        break;
      case 'shield':
        P.shield = Math.min(5, P.shield + 1);
        popupAt(k.x, k.y - 20, '실드+1', '#8ADCFF');
        break;
      case 'power':
        G.powerLv = Math.min(3, G.powerLv + 1); G.powerT = 20;
        popupAt(k.x, k.y - 20, '파워업!', '#FFD08A');
        banner('젖병 파워업! ' + G.powerLv + '단계');
        break;
      case 'magnet':
        G.magnetT = 13;
        popupAt(k.x, k.y - 20, '자석!', '#B8A8FF');
        break;
      case 'fever':
        gainFever(40);
        popupAt(k.x, k.y - 20, '피버 +40', '#FFC08A');
        break;
      case 'bomb':
        G.bombs = Math.min(6, G.bombs + 1);
        popupAt(k.x, k.y - 20, '폭탄+1', '#FFB08A');
        updateBombBtn();
        break;
      case 'star':
        P.inv = Math.max(P.inv, 6);
        popupAt(k.x, k.y - 20, '무적 별!', '#FFF2B8');
        banner('무적의 별! 6초');
        break;
    }
  }

  function updateParticles(dt) {
    var i;
    for (i = G.parts.length - 1; i >= 0; i -= 1) {
      var p = G.parts[i];
      p.life -= dt;
      if (p.life <= 0) { G.parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += 40 * dt;
    }
    for (i = G.pops.length - 1; i >= 0; i -= 1) {
      var q = G.pops[i];
      q.life -= dt; q.y -= 0.07 * V.h * dt;
      if (q.life <= 0) G.pops.splice(i, 1);
    }
    if (G.parts.length > 260) G.parts.splice(0, G.parts.length - 260);
  }

  /* ══════════════════ 보스 ══════════════════ */
  function updateBoss(dt) {
    var b = G.boss;
    if (!b) return;
    b.t += dt;
    if (b.flash > 0) b.flash -= dt;
    if (b.appear < 1) {
      b.appear = Math.min(1, b.appear + dt * 1.6);
      b.y = -0.15 * V.h + (0.30 * V.h + 0.15 * V.h) * b.appear;
    } else if (!b.act || b.act.type !== 'dash' || b.act.phase !== 'go') {
      b.x = V.w * 0.5 + Math.sin(b.t * 0.5) * 0.26 * V.w;
      b.y = 0.30 * V.h + Math.sin(b.t * 1.1) * 0.02 * V.h;
    }

    if (b.appear >= 1) {
      if (b.act) stepBossAttack(b, dt);
      else {
        b.cool -= dt;
        if (b.cool <= 0) startBossAttack(b);
      }
    }

    if (P && P.alive && P.inv <= 0 && b.appear > 0.6) {
      if (Math.hypot(P.x - b.x, P.y - b.y) < b.r * 0.72 + 0.032 * VS()) hurt();
    }
    if (G.online && b.hp <= 0 && !G.bossDone) bossDefeated();
  }

  function startBossAttack(b) {
    var pool = ['fan', 'aim'];
    if (G.stage >= 3) pool.push('spiral');
    if (G.stage >= 4) pool.push('laser');
    if (G.stage >= 5) pool.push('dash');
    if (G.stage >= 8) { pool.push('fan', 'laser', 'spiral'); }
    if (G.stage >= 12) { pool.push('dash', 'laser'); }
    var type = pick(pool);
    b.act = { type: type, phase: 'warn', t: 0, dur: 0.55, fired: 0 };
    if (type === 'laser') { b.act.dur = 0.95; b.beamX = P ? P.x : V.w / 2; b.beamWarn = 0.95; SFX.warn(); }
    if (type === 'dash') { b.act.dur = 0.6; b.act.tx = P ? P.x : V.w / 2; SFX.warn(); }
    if(type==='spiral') b.act.dur = 0.35;
  }

  function stepBossAttack(b, dt) {
    var a = b.act;
    a.t += dt;
    var d = DF();

    if (a.type === 'laser') {
      if (a.phase === 'warn') {
        if (a.t >= a.dur) { a.phase = 'fire'; a.t = 0; SFX.warn(); }
      } else if (a.phase === 'fire') {
        // 빔 피해
        if (P && P.alive && P.inv <= 0 && Math.abs(P.x - b.beamX) < 0.045 * V.w) {
          if (Math.random() < 0.5) hurt();
        }
        if (Math.random() < 0.7) spark(b.beamX + rand(-0.02, 0.02) * V.w, rand(0.2, 0.9) * V.h, 1, '#FF9C8A');
        if (a.t > 0.45) { b.act = null; b.cool = 1.0; }
      }
      return;
    }

    if (a.type === 'dash') {
      if (a.phase === 'warn') {
        if (a.t >= a.dur) {
          a.phase = 'go'; a.t = 0;
          b.x = a.tx; b.y = 0.3 * V.h;
          tone('sawtooth', 420, 150, 0.3, 0.04);
        }
      } else if (a.phase === 'go') {
        b.y += (0.52 * V.h) * dt * 2.6;
        if (a.t > 0.42) { a.phase = 'back'; a.t = 0; }
      } else {
        b.y += (0.3 * V.h - b.y) * Math.min(1, dt * 6);
        if (a.t > 0.7) { b.act = null; b.cool = 1.0; }
      }
      return;
    }

    if (a.phase === 'warn') {
      if (a.t >= a.dur) {
        a.phase = 'fire'; a.t = 0;
        if (a.type === 'fan') {
          shootFan(b.x, b.y + b.r * 0.55, 0.25 * V.h, Math.min(3 + Math.floor(G.stage / 2), 8), 0.24, d);
        } else if (a.type === 'aim') {
          var arms = G.stage >= 6 ? 5 : 3;
          for (var i = -((arms - 1) / 2); i <= (arms - 1) / 2; i += 1) {
            if (!P) break;
            var ang = Math.atan2(P.y - b.y, P.x - b.x) + i * 0.11;
            eShot(b.x, b.y + b.r * 0.4, Math.cos(ang) * 0.29 * V.h * eSpdMul(), Math.sin(ang) * 0.29 * V.h * eSpdMul(), 0.02);
          }
        }
      }
    } else if (a.type === 'spiral') {
      if (a.t < 1.05) {
        if (a.t - a.fired > 0.09) {
          a.fired = a.t;
          var base = a.t * 6 + G.stage;
          var arms = G.stage >= 8 ? 4 : 3;
          for (var k = 0; k < arms; k += 1) {
            var aa = base + k * TAU / arms;
            eShot(b.x, b.y, Math.cos(aa) * 0.19 * V.h * eSpdMul(), Math.sin(aa) * 0.19 * V.h * eSpdMul(), 0.017);
          }
          tone('sine', 260, 220, 0.08, 0.018);
        }
      } else { b.act = null; b.cool = 1.1; }
      return;
    } else if (a.t > 0.35) {
      b.act = null; b.cool = Math.max(0.6, 1.3 - G.stage * 0.05) / d.eShoot;
    }
  }

  function updateBossNet(dt) {
    if (!G.online || !G.boss || !window.SHNet) return;
    G.bossFlushT -= dt;
    if (G.bossDmgQ > 0 && G.bossFlushT <= 0) {
      var dmg = Math.round(G.bossDmgQ);
      G.bossDmgQ = 0;
      G.bossFlushT = 0.3;
      if (dmg > 0) window.SHNet.damageBoss(G.online.code, G.stage, dmg);
    }
  }

  /* ══════════════════ 피격 ══════════════════ */
  function hurt() {
    if (!P || !P.alive) return;
    if (P.inv > 0) return;
    G.hurtT = 0.8;
    if (P.shield > 0) {
      P.shield -= 1;
      P.inv = 0.9;
      G.flash = 0.5; G.flashColor = '140,220,255';
      G.shake = 6;
      tone('sine', 520, 300, 0.18, 0.05);
      spark(P.x, P.y, 10, '#BFE4FF');
      popupAt(P.x, P.y - 0.05 * V.h, '실드!');
      updateHud(true);
      return;
    }
    P.hp -= 1;
    P.inv = 1.7;
    G.flash = 0.9; G.flashColor = '255,90,90';
    G.shake = 12;
    G.combo = 0; G.comboT = 0;
    SFX.hurt();
    boom(P.x, P.y, 12, '#FFC9CF');
    if (window.navigator.vibrate) try { window.navigator.vibrate(45); } catch (e) { }
    updateHud(true);
    drawPortrait(true);
    if (P.hp <= 0) {
      P.alive = false;
      boom(P.x, P.y, 24, '#FFE1D8');
      updateHud(true);
      setTimeout(function () { if (!G.over) endRun(false); }, 900);
    }
  }

  /* ══════════════════ 그리기 ══════════════════ */
  function drawIdle() {
    ctx.clearRect(0, 0, V.w, V.h);
    drawSky(0);
    drawBgClouds(0);
  }

  function draw() {
    var t = G.time;
    var sx = 0, sy = 0;
    if (G.shake > 0) { sx = rand(-1, 1) * G.shake * 0.008 * V.w; sy = rand(-1, 1) * G.shake * 0.008 * V.w; }
    ctx.save();
    ctx.translate(sx, sy);
    drawSky(t);
    drawBgClouds(t);

    drawPickups();
    drawEBullets();
    if (G.boss) drawBoss();
    drawEnemies();
    drawMates();
    drawShots();
    drawPartner();
    drawPlayer();
    drawParticles();
    drawPops();

    if (G.flash > 0) {
      ctx.fillStyle = 'rgba(' + G.flashColor + ',' + (0.2 * G.flash) + ')';
      ctx.fillRect(0, 0, V.w, V.h);
    }
    if (G.feverOn) {
      ctx.fillStyle = 'rgba(255,170,60,' + (0.05 + 0.02 * Math.sin(t * 8)) + ')';
      ctx.fillRect(0, 0, V.w, V.h);
    }
    ctx.restore();
  }

  /* 파스텔 들판 팔레트 — 우주 없음. 스테이지마다 아침 들판 / 노을 동산 / 벚꽃 언덕 … */
  var SKY = [
    { /* 0 아침 들판 */
      name: '아침 들판',
      top: '#D6F0FF', mid: '#E6F8FF', mid2: '#F1FBEA', bot: '#E7F6DA',
      sun: '#FFFDF0', sun2: 'rgba(255,250,205,.72)', sun3: 'rgba(255,250,205,0)',
      far: '#DBF2C8', mid3: '#C7EAB2', near: '#B0DD98', edge: 'rgba(112,172,96,.20)',
      cloud: 'rgba(255,255,255,.95)', shadow: 'rgba(120,180,140,.13)',
      flowers: ['#FFFFFF', '#FFF2AC', '#FFD2C2'], petal: 'rgba(255,226,240,.85)',
      haze: 'rgba(255,255,255,.55)'
    },
    { /* 1 노을 동산 */
      name: '노을 동산',
      top: '#FFDCC0', mid: '#FFE3CE', mid2: '#FDEBD5', bot: '#F6EAD0',
      sun: '#FFF0C6', sun2: 'rgba(255,182,120,.7)', sun3: 'rgba(255,182,120,0)',
      far: '#F2E6B4', mid3: '#E2DC9C', near: '#CECB84', edge: 'rgba(160,150,80,.18)',
      cloud: 'rgba(255,248,236,.95)', shadow: 'rgba(170,150,110,.11)',
      flowers: ['#FFD8A8', '#FFF3C0', '#FFC9C0'], petal: 'rgba(255,224,190,.9)',
      haze: 'rgba(255,248,236,.5)'
    },
    { /* 2 벚꽃 언덕 */
      name: '벚꽃 언덕',
      top: '#E6F0FF', mid: '#F4ECFF', mid2: '#FFEBF4', bot: '#FFF1F7',
      sun: '#FFFAFC', sun2: 'rgba(255,226,240,.8)', sun3: 'rgba(255,226,240,0)',
      far: '#E4EFD8', mid3: '#D2E6C2', near: '#BFDAAB', edge: 'rgba(120,170,110,.20)',
      cloud: 'rgba(255,255,255,.95)', shadow: 'rgba(160,150,190,.12)', blossom: 1,
      flowers: ['#FFC9DF', '#FFFFFF', '#FFDCE8'], petal: 'rgba(255,196,222,.9)',
      haze: 'rgba(255,252,255,.55)'
    },
    { /* 3 민들레 들판 */
      name: '민들레 들판',
      top: '#DCF2FF', mid: '#EDFBFF', mid2: '#FBFCE4', bot: '#F8F8D6',
      sun: '#FFFCE8', sun2: 'rgba(255,244,180,.7)', sun3: 'rgba(255,244,180,0)',
      far: '#E6F3BC', mid3: '#D5EAA0', near: '#C2DE88', edge: 'rgba(140,175,90,.20)',
      cloud: 'rgba(255,255,255,.95)', shadow: 'rgba(150,170,110,.12)',
      flowers: ['#FFE45C', '#FFFFFF', '#FFF3B0'], petal: 'rgba(255,240,170,.85)',
      haze: 'rgba(255,255,245,.55)'
    },
    { /* 4 해질녘 들판 */
      name: '해질녘 들판',
      top: '#D9E7FA', mid: '#E6F1FB', mid2: '#EAF7F4', bot: '#E4F5EC',
      sun: '#F2FBFF', sun2: 'rgba(198,232,248,.7)', sun3: 'rgba(198,232,248,0)',
      far: '#CDE6DA', mid3: '#B7D8CC', near: '#A2C8BA', edge: 'rgba(100,150,135,.18)',
      cloud: 'rgba(252,255,255,.95)', shadow: 'rgba(120,160,160,.12)',
      flowers: ['#D8F2FF', '#FFFFFF', '#FFE6EE'], petal: 'rgba(226,246,255,.85)',
      haze: 'rgba(250,254,255,.5)'
    },
    { /* 5 안개 들판 */
      name: '안개 들판',
      top: '#DEF5F0', mid: '#EAFAF6', mid2: '#F3FCF0', bot: '#E8F7E6',
      sun: '#F4FFFC', sun2: 'rgba(205,245,235,.7)', sun3: 'rgba(205,245,235,0)',
      far: '#D6EFDC', mid3: '#C3E7CD', near: '#AFD9BB', edge: 'rgba(110,165,135,.20)',
      cloud: 'rgba(255,255,255,.95)', shadow: 'rgba(130,175,160,.12)',
      flowers: ['#FFFFFF', '#D8F6FF', '#FFF0F4'], petal: 'rgba(255,255,255,.8)',
      haze: 'rgba(250,255,253,.55)'
    }
  ];

  /* 동산 능선 한 겹 — 부드러운 사인 곡선으로 채운다 */
  function ridge(y0, amp, wl, color, phase, edge) {
    var W = V.w, H = V.h, x, y;
    ctx.beginPath();
    ctx.moveTo(-12, H + 8);
    for (x = -12; x <= W + 12; x += Math.max(8, W / 26)) {
      y = y0 + Math.sin((x / wl) * TAU + phase) * amp + Math.sin((x / (wl * 0.43)) * TAU + phase * 1.7) * amp * 0.32;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W + 12, H + 8);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (edge) {
      ctx.save();
      ctx.beginPath();
      for (x = -12; x <= W + 12; x += Math.max(8, W / 26)) {
        y = y0 + Math.sin((x / wl) * TAU + phase) * amp + Math.sin((x / (wl * 0.43)) * TAU + phase * 1.7) * amp * 0.32;
        if (x === -12) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = edge;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }
  }

  /* 들풀·들꽃 — 아래로 흐르며 화면을 감싼다 */
  function drawMeadow(t, pal) {
    var W = V.w, H = V.h, i, d, y, x;
    for (i = 0; i < G.stars.length; i += 1) {
      d = G.stars[i];
      y = d.y + t * d.sp;
      y = y % (H + 40);
      x = d.x + Math.sin(t * 0.5 + d.tw) * 6;
      if (d.kind === 'flower') {
        var col = pal.flowers[d.tone % pal.flowers.length];
        ctx.globalAlpha = d.a * 0.95;
        ctx.fillStyle = col;
        for (var p = 0; p < 5; p += 1) {
          var ang = p * TAU / 5 + d.tw;
          ctx.beginPath();
          ctx.ellipse(x + Math.cos(ang) * d.r * 0.62, y + Math.sin(ang) * d.r * 0.62, d.r * 0.5, d.r * 0.36, ang, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = '#FFE07A';
        ctx.beginPath(); ctx.arc(x, y, d.r * 0.34, 0, TAU); ctx.fill();
      } else if (d.kind === 'petal') {
        ctx.globalAlpha = d.a * 0.75;
        ctx.fillStyle = pal.petal;
        ctx.beginPath();
        ctx.ellipse(x, y, d.r * 0.72, d.r * 0.34, d.tw + t * 0.6, 0, TAU);
        ctx.fill();
      } else if (d.kind === 'bush') {
        ctx.globalAlpha = d.a * (pal.blossom ? 0.8 : 0.55);
        ctx.fillStyle = pal.blossom ? '#F7BBD3' : pal.near;
        ctx.beginPath();
        ctx.arc(x - d.r * 0.5, y + d.r * 0.16, d.r * 0.6, 0, TAU);
        ctx.arc(x + d.r * 0.5, y + d.r * 0.2, d.r * 0.55, 0, TAU);
        ctx.arc(x, y - d.r * 0.12, d.r * 0.72, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = d.a * 0.4;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath(); ctx.arc(x - d.r * 0.2, y - d.r * 0.3, d.r * 0.3, 0, TAU); ctx.fill();
        if (pal.blossom) {
          ctx.globalAlpha = d.a * 0.55;
          ctx.fillStyle = '#9A7A62';
          ctx.fillRect(x - d.r * 0.08, y + d.r * 0.5, d.r * 0.16, d.r * 0.5);
        }
      } else {
        /* 풀잎 몇 가닥 */
        ctx.globalAlpha = d.a * 0.5;
        ctx.strokeStyle = pal.edge;
        ctx.lineWidth = Math.max(1.4, d.r * 0.5);
        ctx.lineCap = 'round';
        for (var k = -1; k <= 1; k += 1) {
          ctx.beginPath();
          ctx.moveTo(x + k * d.r * 0.9, y + d.r * 0.6);
          ctx.quadraticCurveTo(x + k * d.r * 1.2, y, x + k * d.r * 1.9, y - d.r * 0.9);
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = 'butt';
  }

  function drawSky(t) {
    var pal = SKY[skyBand(G.stage)];
    var W = V.w, H = V.h, i, x, y;

    /* 들판 바탕 */
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, pal.top);
    g.addColorStop(0.28, pal.mid);
    g.addColorStop(0.6, pal.mid2);
    g.addColorStop(1, pal.bot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    /* 해 — 위쪽에 살짝 은은하게 */
    var sx = W * 0.78 + Math.sin(t * 0.06) * 8, sy = H * 0.09;
    var sg = ctx.createRadialGradient(sx, sy, W * 0.01, sx, sy, W * 0.44);
    sg.addColorStop(0, pal.sun);
    sg.addColorStop(0.16, pal.sun2);
    sg.addColorStop(1, pal.sun3);
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(sx, sy, W * 0.44, 0, TAU); ctx.fill();

    /* 먼 들판 띠 세 겹 — 깊이감 */
    ridge(H * 0.20, H * 0.022, W * 1.15, pal.far, 0.4, null);
    ridge(H * 0.34, H * 0.026, W * 0.86, pal.mid3, 2.1, pal.edge);
    ridge(H * 0.52, H * 0.030, W * 0.66, pal.near, 4.0, pal.edge);

    /* 구름 그림자 — 들판 위를 천천히 지나간다 */
    for (i = 0; i < G.clouds.length; i += 1) {
      var c = G.clouds[i];
      if (i % 2) continue;
      var cy = (c.y * 0.7 + t * c.sp * 0.5) % (H * 1.2);
      ctx.globalAlpha = 0.5 * c.a;
      cloudShape(c.x + Math.sin(t * 0.16 + c.wob) * 14, cy, c.r * 1.5, pal.shadow);
    }
    ctx.globalAlpha = 1;

    /* 들꽃·풀잎 */
    drawMeadow(t, pal);

    /* 바람 결 */
    for (i = 0; i < 9; i += 1) {
      var lx = ((i * 0.113 + 0.04) % 1) * W;
      var ly = ((i * 0.21 + t * 0.16) % 1.15 - 0.08) * H;
      ctx.globalAlpha = 0.10 + 0.05 * ((i % 3) / 2);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2 + (i % 2);
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + 3, ly + H * 0.055);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    /* 위쪽 흰 김 — 기체가 패널 뒤에서 부드럽게 들어오게 */
    var vg = ctx.createLinearGradient(0, 0, 0, H * 0.2);
    vg.addColorStop(0, pal.haze);
    vg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H * 0.2);
  }

  function drawBgClouds(t) {
    var pal = SKY[skyBand(G.stage)];
    var H = V.h;
    for (var i = 0; i < G.clouds.length; i += 1) {
      var c = G.clouds[i];
      var y = (c.y * 0.46 + t * c.sp * 0.55) % (H * 0.5);
      ctx.globalAlpha = c.a * 1.1;
      cloudShape(c.x + Math.sin(t * 0.22 + c.wob) * 10, y, c.r, pal.cloud);
    }
    ctx.globalAlpha = 1;
  }

  function cloudShape(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x - r * 0.62, y + r * 0.16, r * 0.55, 0, TAU);
    ctx.arc(x, y - r * 0.18, r * 0.72, 0, TAU);
    ctx.arc(x + r * 0.66, y + r * 0.14, r * 0.52, 0, TAU);
    ctx.arc(x - r * 0.1, y + r * 0.34, r * 0.5, 0, TAU);
    ctx.arc(x + r * 0.4, y + r * 0.36, r * 0.45, 0, TAU);
    ctx.fill();
  }

  /* ── 내 기체: 살짝 위에서 내려다본 뒷모습 — 민트 토실이 + 파일럿 모자 + 스카프 ── */
  function drawShip(x, y, s, ch, tilt, thrust, alpha, shield, small) {
    var A = alpha === undefined ? 1 : alpha;
    var hat = ch.hat || '#7BD8AE', hatD = ch.hatD || '#33996F', hatL = ch.hatL || '#C8F5E1';
    var strap = ch.strap || '#8A6A48', glass = ch.glass || '#CDEBFF';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.globalAlpha = A;

    /* 들판 위 그림자 */
    if (!small) {
      ctx.save();
      ctx.globalAlpha = A * 0.12;
      ctx.fillStyle = '#3F7A5E';
      ctx.beginPath();
      ctx.ellipse(s * 0.02, s * 0.64, s * 0.54, s * 0.15, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    /* 발 */
    ctx.fillStyle = TOS.foot;
    ctx.strokeStyle = TOS.footD;
    ctx.lineWidth = Math.max(0.8, s * 0.013);
    [-1, 1].forEach(function (sd) {
      ctx.beginPath();
      ctx.ellipse(sd * s * 0.17, s * 0.54, s * 0.08, s * 0.05, sd * 0.25, 0, TAU);
      ctx.fill(); ctx.stroke();
    });

    /* 몸통 */
    var bg = ctx.createLinearGradient(-s * 0.3, -s * 0.3, s * 0.26, s * 0.45);
    bg.addColorStop(0, TOS.mintL);
    bg.addColorStop(0.42, TOS.mint);
    bg.addColorStop(1, TOS.mintD);
    ctx.fillStyle = bg;
    ctx.strokeStyle = TOS.line;
    ctx.lineWidth = Math.max(1, s * 0.026);
    ctx.beginPath();
    ctx.ellipse(0, s * 0.18, s * 0.34, s * 0.34, 0, 0, TAU);
    ctx.fill(); ctx.stroke();
    /* 배 — 크림빛 */
    var bl = ctx.createRadialGradient(0, s * 0.28, s * 0.03, 0, s * 0.32, s * 0.26);
    bl.addColorStop(0, '#FFFEF8');
    bl.addColorStop(1, TOS.cream);
    ctx.fillStyle = bl;
    ctx.beginPath();
    ctx.ellipse(0, s * 0.34, s * 0.22, s * 0.17, 0, 0, TAU);
    ctx.fill();

    /* 머리 — 몸 위에 얹힌 둥근 머리 */
    var hc = -s * 0.16, hr = s * 0.33;
    var hg = ctx.createRadialGradient(-s * 0.12, hc - s * 0.14, s * 0.04, 0, hc, hr * 1.2);
    hg.addColorStop(0, TOS.mintL);
    hg.addColorStop(0.42, TOS.mint);
    hg.addColorStop(1, TOS.mintD);
    ctx.fillStyle = hg;
    ctx.strokeStyle = TOS.line;
    ctx.lineWidth = Math.max(1, s * 0.026);
    ctx.beginPath(); ctx.arc(0, hc, hr, 0, TAU); ctx.fill(); ctx.stroke();

    /* 목 스카프 — 목에 두르고 한 갈래가 뒤로 펄럭인다 */
    if (!small) {
      var wav = Math.sin(G.time * 4.5) * s * 0.05;
      /* 목띠 */
      ctx.strokeStyle = '#FFB3C8';
      ctx.lineWidth = Math.max(2, s * 0.1);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-hr * 0.86, hc + hr * 0.78);
      ctx.quadraticCurveTo(0, hc + hr * 1.12, hr * 0.86, hc + hr * 0.78);
      ctx.stroke();
      ctx.lineCap = 'butt';
      /* 펄럭이는 갈래 */
      ctx.save();
      ctx.translate(-s * 0.2, s * 0.1);
      ctx.rotate(0.55 + Math.sin(G.time * 2.2) * 0.05);
      ctx.fillStyle = '#FFC4D5';
      ctx.strokeStyle = '#D9758F';
      ctx.lineWidth = Math.max(1, s * 0.016);
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.05);
      ctx.quadraticCurveTo(s * 0.1, s * 0.16 + wav, s * 0.0, s * 0.46);
      ctx.quadraticCurveTo(-s * 0.13, s * 0.3, -s * 0.11, s * 0.06);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.beginPath(); ctx.arc(-s * 0.03, s * 0.14, s * 0.02, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(s * 0.0, s * 0.3, s * 0.018, 0, TAU); ctx.fill();
      ctx.restore();
    }

    /* 날개 — 짧고 둥근 병아리 날개 (몸 옆) */
    [-1, 1].forEach(function (sd) {
      var wg = ctx.createLinearGradient(sd * s * 0.2, s * 0.1, sd * s * 0.66, s * 0.3);
      wg.addColorStop(0, TOS.mint);
      wg.addColorStop(0.55, TOS.mintD);
      wg.addColorStop(1, TOS.mintDD);
      ctx.fillStyle = wg;
      ctx.strokeStyle = TOS.line;
      ctx.lineWidth = Math.max(1, s * 0.022);
      ctx.beginPath();
      ctx.moveTo(sd * s * 0.2, s * 0.08);
      ctx.bezierCurveTo(sd * s * 0.46, -s * 0.02, sd * s * 0.66, s * 0.06, sd * s * 0.66, s * 0.2);
      ctx.bezierCurveTo(sd * s * 0.66, s * 0.32, sd * s * 0.5, s * 0.36, sd * s * 0.38, s * 0.32);
      ctx.bezierCurveTo(sd * s * 0.28, s * 0.28, sd * s * 0.22, s * 0.2, sd * s * 0.2, s * 0.14);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      if (!small) {
        ctx.strokeStyle = 'rgba(255,255,255,.45)';
        ctx.lineWidth = Math.max(1, s * 0.016);
        ctx.beginPath();
        ctx.moveTo(sd * s * 0.3, s * 0.12);
        ctx.quadraticCurveTo(sd * s * 0.48, s * 0.14, sd * s * 0.56, s * 0.22);
        ctx.stroke();
      }
    });

    /* 파일럿 모자 — 머리 위를 덮는 둥근 모자 + 크림 방석 */
    var capCX = 0, capCY = hc - hr * 0.34, capRX = hr * 0.96, capRY = hr * 0.72;
    var cg = ctx.createRadialGradient(-capRX * 0.32, capCY - capRY * 0.6, capRX * 0.1, 0, capCY, capRX * 1.25);
    cg.addColorStop(0, hatL);
    cg.addColorStop(0.5, hat);
    cg.addColorStop(1, hatD);
    ctx.fillStyle = cg;
    ctx.strokeStyle = hatD;
    ctx.lineWidth = Math.max(1.2, s * 0.024);
    ctx.beginPath();
    ctx.ellipse(capCX, capCY, capRX, capRY, 0, 0, TAU);
    ctx.fill(); ctx.stroke();
    /* 크림색 방석 테 — 모자 아랫단 */
    ctx.strokeStyle = '#FFF7E7';
    ctx.lineWidth = Math.max(1.8, s * 0.06);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(capCX - capRX * 0.92, capCY + capRY * 0.1);
    ctx.quadraticCurveTo(capCX, capCY + capRY * 0.95, capCX + capRX * 0.92, capCY + capRY * 0.1);
    ctx.stroke();
    ctx.lineCap = 'butt';
    if (!small) {
      /* 고글 끈 — 머리 양옆으로 도는 가죽 밴드 (위에서 보면 옆선만 보인다) */
      ctx.strokeStyle = strap;
      ctx.lineWidth = Math.max(1.6, s * 0.045);
      ctx.lineCap = 'round';
      [-1, 1].forEach(function (sd) {
        ctx.beginPath();
        ctx.arc(0, hc, hr * 0.99, sd > 0 ? -0.5 : Math.PI + 0.5, sd > 0 ? 0.5 : Math.PI - 0.5, sd < 0);
        ctx.stroke();
        /* 고글 렌즈 — 머리 옆으로 살짝 보이는 한 짝 */
        ctx.fillStyle = glass;
        ctx.beginPath();
        ctx.ellipse(sd * hr * 0.92, hc - hr * 0.16, s * 0.072, s * 0.085, sd * 0.3, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = strap;
        ctx.lineWidth = Math.max(1.2, s * 0.026);
        ctx.stroke();
        ctx.strokeStyle = strap;
        ctx.lineWidth = Math.max(1.6, s * 0.045);
      });
      ctx.lineCap = 'butt';
    }

    /* 오른날개에 든 젖병포 */
    drawBottle(s * 0.46, s * 0.16, s * 0.17, -0.28, false);

    if (shield > 0) {
      ctx.save();
      ctx.globalAlpha = 0.5 + 0.16 * Math.sin(G.time * 3.4);
      ctx.strokeStyle = '#7FDCFF';
      ctx.lineWidth = Math.max(2, s * 0.05);
      ctx.beginPath(); ctx.arc(0, 0, s * 0.88, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(120,210,255,.1)';
      ctx.fill();
      ctx.restore();
    }
    if (P && P.inv > 0 && P.alive && !small && P.inv > 1.8) {
      ctx.globalAlpha = A * (0.3 + 0.14 * Math.sin(G.time * 10));
      ctx.strokeStyle = '#FFF2B8';
      ctx.lineWidth = Math.max(2, s * 0.045);
      ctx.beginPath(); ctx.arc(0, 0, s * 0.86, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }

  /* ── 젖병 탄환 ── 파스텔 바탕에서도 또렷하게: 진한 남색 테두리 + 흰 우유 */
  function drawBottle(x, y, r, rot, bullet) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    if (bullet) {
      var gg = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.9);
      gg.addColorStop(0, 'rgba(255,255,255,.75)');
      gg.addColorStop(0.55, 'rgba(190,230,255,.28)');
      gg.addColorStop(1, 'rgba(190,230,255,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(0, 0, r * 1.9, 0, TAU); ctx.fill();
    }
    /* 병 몸통 — 굵은 남색 테두리 */
    ctx.fillStyle = '#EAF8FF';
    ctx.strokeStyle = '#123A6B';
    ctx.lineWidth = Math.max(1.6, r * 0.26);
    roundRect(-r * 0.55, -r * 0.5, r * 1.1, r * 1.5, r * 0.3);
    ctx.fill(); ctx.stroke();
    /* 우유 — 선명한 흰색 */
    ctx.fillStyle = '#FFFFFF';
    roundRect(-r * 0.42, r * 0.06, r * 0.84, r * 0.82, r * 0.22);
    ctx.fill();
    ctx.strokeStyle = '#5AA6D8';
    ctx.lineWidth = Math.max(0.7, r * 0.07);
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, r * 0.3); ctx.lineTo(-r * 0.1, r * 0.3);
    ctx.moveTo(-r * 0.3, r * 0.52); ctx.lineTo(-r * 0.1, r * 0.52);
    ctx.stroke();
    /* 목 + 뚜껑 */
    ctx.fillStyle = '#9FDCFF';
    ctx.strokeStyle = '#123A6B';
    ctx.lineWidth = Math.max(1.3, r * 0.18);
    roundRect(-r * 0.42, -r * 0.72, r * 0.84, r * 0.26, r * 0.08);
    ctx.fill(); ctx.stroke();
    /* 젖꼭지 */
    ctx.fillStyle = '#FFB347';
    ctx.strokeStyle = '#123A6B';
    ctx.lineWidth = Math.max(1.1, r * 0.16);
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, -r * 0.72);
    ctx.quadraticCurveTo(-r * 0.18, -r * 1.1, 0, -r * 1.14);
    ctx.quadraticCurveTo(r * 0.18, -r * 1.1, r * 0.3, -r * 0.72);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    /* 하늘색 윤슬 */
    ctx.fillStyle = '#BFE9FF';
    ctx.beginPath(); ctx.ellipse(-r * 0.28, r * 0.26, r * 0.08, r * 0.28, 0.1, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawShots() {
    for (var i = 0; i < G.shots.length; i += 1) {
      var s = G.shots[i];
      // 잔상
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = '#1C4F8A';
      ctx.lineWidth = s.r * 0.5;
      ctx.beginPath();
      ctx.moveTo(s.x - s.vx * 0.012, s.y - s.vy * 0.012);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      drawBottle(s.x, s.y, s.r * (s.big ? 1.3 : 1.05), s.rot, true);
    }
  }

  function drawEBullets() {
    for (var i = 0; i < G.ebullets.length; i += 1) {
      var b = G.ebullets[i];
      /* 바깥 광 */
      var g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * 2.5);
      g.addColorStop(0, 'rgba(255,120,150,.45)');
      g.addColorStop(0.5, 'rgba(200,20,70,.22)');
      g.addColorStop(1, 'rgba(200,20,70,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 2.5, 0, TAU); ctx.fill();
      /* 굵은 어두운 테두리 */
      ctx.fillStyle = '#2B020E';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 1.3, 0, TAU); ctx.fill();
      /* 자주·붉은 몸통 */
      ctx.fillStyle = '#C81048';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 1.02, 0, TAU); ctx.fill();
      ctx.fillStyle = '#8B0B33';
      ctx.beginPath(); ctx.arc(b.x, b.y + b.r * 0.22, b.r * 0.72, 0, TAU); ctx.fill();
      /* 밝은 심지 */
      ctx.fillStyle = '#FFE8A8';
      ctx.beginPath(); ctx.arc(b.x, b.y - b.r * 0.08, b.r * 0.4, 0, TAU); ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(b.x - b.r * 0.14, b.y - b.r * 0.2, b.r * 0.18, 0, TAU); ctx.fill();
    }
  }

  function drawEnemies() {
    for (var i = 0; i < G.enemies.length; i += 1) {
      var e = G.enemies[i];
      if (e.kind === 'bomb') drawBomb(e);
      else if (e.kind === 'dart') drawDart(e);
      else drawCloudMonster(e);
    }
  }

  /* 구름 몬스터 몸통 — 안쪽 선이 겹치지 않는 한 붓질 모양 */
  function cloudBody(r) {
    ctx.beginPath();
    ctx.moveTo(-r * 1.12, r * 0.34);
    ctx.bezierCurveTo(-r * 1.34, -r * 0.3, -r * 0.72, -r * 0.8, -r * 0.26, -r * 0.56);
    ctx.bezierCurveTo(-r * 0.14, -r * 1.18, r * 0.58, -r * 1.12, r * 0.72, -r * 0.54);
    ctx.bezierCurveTo(r * 1.22, -r * 0.62, r * 1.32, r * 0.08, r * 0.96, r * 0.4);
    ctx.bezierCurveTo(r * 0.76, r * 0.88, r * 0.18, r * 0.98, -r * 0.12, r * 0.8);
    ctx.bezierCurveTo(-r * 0.62, r * 1.02, -r * 1.08, r * 0.76, -r * 1.12, r * 0.34);
    ctx.closePath();
  }

  function drawCloudMonster(e) {
    var r = e.r;
    ctx.save();
    ctx.translate(e.x, e.y);
    // 뒤 광
    var halo = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.6);
    halo.addColorStop(0, 'rgba(255,110,150,.18)');
    halo.addColorStop(1, 'rgba(255,110,150,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(0, 0, r * 1.6, 0, TAU); ctx.fill();

    var body = ctx.createRadialGradient(-r * 0.22, -r * 0.36, r * 0.08, 0, 0, r * 1.2);
    body.addColorStop(0, '#C4608C');
    body.addColorStop(0.45, '#8E2E5C');
    body.addColorStop(1, '#3D0E29');
    ctx.fillStyle = body;
    ctx.strokeStyle = '#FFA6C4';
    ctx.lineWidth = Math.max(1.6, r * 0.07);
    cloudBody(r);
    ctx.fill(); ctx.stroke();

    // 뭉게 하이라이트
    ctx.fillStyle = 'rgba(255,190,215,.22)';
    ctx.beginPath(); ctx.arc(-r * 0.42, -r * 0.42, r * 0.3, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.2, -r * 0.52, r * 0.2, 0, TAU); ctx.fill();

    // 눈 (노을빛으로 빛남)
    ctx.fillStyle = '#FFF0C4';
    ctx.beginPath();
    ctx.ellipse(-r * 0.26, r * 0.02, r * 0.13, r * 0.16, 0.16, 0, TAU);
    ctx.ellipse(r * 0.26, r * 0.02, r * 0.13, r * 0.16, -0.16, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#3B0A1E';
    ctx.beginPath();
    ctx.arc(-r * 0.24, r * 0.04, r * 0.07, 0, TAU);
    ctx.arc(r * 0.28, r * 0.04, r * 0.07, 0, TAU);
    ctx.fill();
    // 화난 눈썹
    ctx.strokeStyle = '#2E0616';
    ctx.lineWidth = Math.max(1.8, r * 0.075);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 0.2); ctx.lineTo(-r * 0.14, -r * 0.06);
    ctx.moveTo(r * 0.42, -r * 0.2); ctx.lineTo(r * 0.14, -r * 0.06);
    ctx.stroke();
    // 입
    ctx.strokeStyle = '#FFC2D6';
    ctx.lineWidth = Math.max(1.4, r * 0.05);
    ctx.beginPath();
    ctx.arc(0, r * 0.28, r * 0.16, 0.25, Math.PI - 0.25);
    ctx.stroke();

    if (e.flash > 0) {
      ctx.globalAlpha = Math.min(0.8, e.flash * 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.92, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawBomb(e) {
    var r = e.r;
    ctx.save();
    ctx.translate(e.x, e.y);
    var g = ctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r * 1.15);
    g.addColorStop(0, '#D7C0FF');
    g.addColorStop(0.5, '#8455D8');
    g.addColorStop(1, '#37105F');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#C9A6FF';
    ctx.lineWidth = Math.max(1.6, r * 0.08);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.stroke();
    // 꼭지 + 불티
    ctx.strokeStyle = '#B79B7A'; ctx.lineWidth = Math.max(2, r * 0.12); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -r * 0.92); ctx.quadraticCurveTo(r * 0.35, -r * 1.3, r * 0.14, -r * 1.45); ctx.stroke();
    ctx.fillStyle = '#FFD86B';
    ctx.beginPath(); ctx.arc(r * 0.14, -r * 1.48, r * 0.14 + Math.sin(G.time * 12) * r * 0.03, 0, TAU); ctx.fill();
    // 졸린 얼굴
    ctx.strokeStyle = '#2B0F45'; ctx.lineWidth = Math.max(1.6, r * 0.07);
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.02, r * 0.16, 0.2, Math.PI - 0.2);
    ctx.arc(r * 0.3, -r * 0.02, r * 0.16, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,150,190,.28)';
    ctx.beginPath(); ctx.arc(-r * 0.45, r * 0.26, r * 0.12, 0, TAU); ctx.arc(r * 0.45, r * 0.26, r * 0.12, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#D9C0FF'; ctx.lineWidth = Math.max(1.4, r * 0.05);
    ctx.beginPath(); ctx.arc(0, r * 0.26, r * 0.13, Math.PI + 0.3, TAU - 0.3); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.font = '700 ' + Math.round(r * 0.6) + 'px Pretendard, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('z', r * 0.62, -r * 0.68);
    if (e.flash > 0) {
      ctx.globalAlpha = Math.min(0.8, e.flash * 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.95, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawDart(e) {
    var r = e.r;
    var ang = Math.atan2(e.vy || 1, e.vx || 0) + Math.PI / 2;
    ctx.save();
    ctx.translate(e.x, e.y);
    // 예고선
    if (e.mode === 'warn' && P) {
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.3 * Math.sin(G.time * 18);
      ctx.strokeStyle = '#FF6A5A';
      ctx.lineWidth = Math.max(1.5, r * 0.1);
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(0, r * 0.6);
      ctx.lineTo(e.warnX - e.x, (P.y - e.y));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    ctx.rotate(ang);
    // 광
    var g = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 2);
    g.addColorStop(0, 'rgba(255,120,90,.5)');
    g.addColorStop(1, 'rgba(255,90,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r * 2, 0, TAU); ctx.fill();
    // 날쌘 화살 몸통
    ctx.fillStyle = '#FFB199';
    ctx.strokeStyle = '#FFF0E4';
    ctx.lineWidth = Math.max(1.4, r * 0.09);
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.25);
    ctx.lineTo(r * 0.78, r * 0.55);
    ctx.lineTo(0, r * 0.95);
    ctx.lineTo(-r * 0.78, r * 0.55);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#A8121F';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.5); ctx.lineTo(r * 0.3, r * 0.3); ctx.lineTo(0, r * 0.5); ctx.lineTo(-r * 0.3, r * 0.3); ctx.closePath();
    ctx.fill();
    if (e.flash > 0) {
      ctx.globalAlpha = Math.min(0.85, e.flash * 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawBoss() {
    var b = G.boss;
    if (!b) return;
    var r = b.r;
    ctx.save();
    ctx.translate(b.x, b.y);
    var pulse = 1 + Math.sin(G.time * 2.2) * 0.012;
    ctx.scale(pulse, pulse);

    // 뒤 광
    var halo = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 1.5);
    halo.addColorStop(0, 'rgba(190,90,255,.22)');
    halo.addColorStop(1, 'rgba(190,90,255,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(0, 0, r * 1.5, 0, TAU); ctx.fill();

    // 레이저 예고/발사
    if (b.act && b.act.type === 'laser') {
      var lx = b.beamX;
      if (b.act.phase === 'warn') {
        ctx.save();
        ctx.globalAlpha = 0.3 + 0.35 * Math.sin(G.time * 22);
        ctx.strokeStyle = '#FF5A6A';
        ctx.lineWidth = Math.max(2, 0.012 * V.w);
        ctx.setLineDash([16, 10]);
        ctx.beginPath(); ctx.moveTo(lx - b.x, b.y); ctx.lineTo(lx - b.x, V.h); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      } else {
        var bw = 0.05 * V.w;
        var lg = ctx.createLinearGradient(lx - bw, 0, lx + bw, 0);
        lg.addColorStop(0, 'rgba(255,120,90,0)');
        lg.addColorStop(0.32, 'rgba(255,220,140,.92)');
        lg.addColorStop(0.5, 'rgba(255,255,240,1)');
        lg.addColorStop(0.68, 'rgba(255,220,140,.92)');
        lg.addColorStop(1, 'rgba(255,120,90,0)');
        ctx.fillStyle = lg;
        ctx.fillRect(lx - b.x - bw, b.y, bw * 2, V.h);
      }
    }

    // 몸통
    var g = ctx.createRadialGradient(-r * 0.2, -r * 0.35, r * 0.1, 0, 0, r * 1.15);
    g.addColorStop(0, '#B98BE8');
    g.addColorStop(0.45, '#6C3AA8');
    g.addColorStop(1, '#2A0C47');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#E4C4FF';
    ctx.lineWidth = Math.max(2, r * 0.035);
    ctx.save();
    ctx.scale(0.92, 0.92);
    cloudBody(r);
    ctx.fill(); ctx.stroke();
    ctx.restore();

    // 왕관
    ctx.fillStyle = '#FFD86B';
    ctx.strokeStyle = '#8A5A10';
    ctx.lineWidth = Math.max(1.6, r * 0.022);
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, -r * 0.62);
    ctx.lineTo(-r * 0.28, -r * 0.94);
    ctx.lineTo(-r * 0.1, -r * 0.74);
    ctx.lineTo(0, -r * 1.02);
    ctx.lineTo(r * 0.1, -r * 0.74);
    ctx.lineTo(r * 0.28, -r * 0.94);
    ctx.lineTo(r * 0.36, -r * 0.62);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FF6B84';
    ctx.beginPath(); ctx.arc(0, -r * 0.78, r * 0.07, 0, TAU); ctx.fill();

    // 눈
    ctx.fillStyle = '#FFF0B8';
    ctx.beginPath();
    ctx.ellipse(-r * 0.24, 0, r * 0.13, r * 0.17, 0.12, 0, TAU);
    ctx.ellipse(r * 0.24, 0, r * 0.13, r * 0.17, -0.12, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#2A0838';
    ctx.beginPath();
    ctx.arc(-r * 0.22, r * 0.02, r * 0.07, 0, TAU);
    ctx.arc(r * 0.26, r * 0.02, r * 0.07, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#2A0838';
    ctx.lineWidth = Math.max(2, r * 0.035);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, -r * 0.18); ctx.lineTo(-r * 0.12, -r * 0.06);
    ctx.moveTo(r * 0.36, -r * 0.18); ctx.lineTo(r * 0.12, -r * 0.06);
    ctx.stroke();
    // 입
    ctx.strokeStyle = '#FFC2D6';
    ctx.lineWidth = Math.max(2, r * 0.04);
    ctx.beginPath(); ctx.arc(0, r * 0.26, r * 0.16, 0.25, Math.PI - 0.25); ctx.stroke();
    // 이빨
    ctx.fillStyle = '#FFF6E2';
    ctx.beginPath();
    ctx.moveTo(-r * 0.1, r * 0.24); ctx.lineTo(-r * 0.03, r * 0.36); ctx.lineTo(r * 0.04, r * 0.24); ctx.closePath();
    ctx.fill();

    if (b.flash > 0) {
      ctx.globalAlpha = Math.min(0.75, b.flash * 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(0, r * 0.05, r * 0.85, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  var PIC = {
    jelly: ['🍓', '#FF8FB1'],
    jellyBig: ['🍓', '#FFD86B'],
    heart: ['❤️', '#FF6B84'],
    shield: ['🛡️', '#5CC8FF'],
    power: ['🍼', '#FFC46B'],
    magnet: ['🧲', '#A78BFA'],
    fever: ['🔥', '#FF7A5C'],
    bomb: ['💣', '#FF9A5C'],
    star: ['⭐', '#FFE07A']
  };
  function drawPickups() {
    for (var i = 0; i < G.pickups.length; i += 1) {
      var k = G.pickups[i];
      var info = PIC[k.kind] || PIC.jelly;
      var bob = Math.sin(k.t * 4 + k.vx) * k.r * 0.16;
      ctx.save();
      ctx.translate(k.x, k.y + bob);
      var g = ctx.createRadialGradient(0, 0, 0, 0, 0, k.r * 2.1);
      g.addColorStop(0, info[1] + 'cc');
      g.addColorStop(1, info[1] + '00');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, k.r * 2.1, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = 'rgba(10,16,32,.55)';
      ctx.beginPath(); ctx.arc(0, 0, k.r * 1.05, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.font = Math.round(k.r * 2) + 'px "Apple Color Emoji","Noto Color Emoji",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(info[0], 0, k.r * 0.08);
      ctx.textBaseline = 'alphabetic';
      ctx.restore();
    }
  }

  function drawMates() {
    var mpal = { hat: '#FFCF66', hatD: '#BE8420', hatL: '#FFEDBE', strap: '#8A6A48', glass: '#FFF6D6' };
    for (var i = 0; i < G.mates.length; i += 1) {
      var m = G.mates[i];
      var fade = m.life < 1.2 ? clamp(m.life / 1.2, 0, 1) : 1;
      drawShip(m.x, m.y, 0.072 * VS(), mpal, 0, 1, fade, 0, true);
      ctx.save();
      ctx.globalAlpha = fade * 0.9;
      ctx.fillStyle = '#FFE7A3';
      ctx.font = '800 ' + Math.round(0.016 * VS()) + 'px Pretendard, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(m.side < 0 ? '1호' : '2호', m.x, m.y + 0.062 * VS());
      ctx.restore();
    }
  }

  function drawPartner() {
    if (!G.online || !G.partner) return;
    var q = G.partner;
    var size = 0.1 * VS();
    var x = q.x * V.w, y = q.y * V.h;
    var pch = CHARS[q.ch] || CHARS.balance;
    ctx.save();
    ctx.globalAlpha = q.alive === false ? 0.2 : 0.9;
    drawShip(x, y, size, pch, 0, 0.5, q.alive === false ? 0.25 : 0.85, 0, true);
    ctx.globalAlpha = q.alive === false ? 0.3 : 0.95;
    ctx.font = '700 ' + Math.round(0.019 * VS()) + 'px Pretendard, sans-serif';
    ctx.textAlign = 'center';
    var label = q.name || '짝꿍';
    var tw = ctx.measureText(label).width;
    var lw = tw + 14, lh = 0.03 * VS(), ly = y - size * 1.8;
    ctx.fillStyle = 'rgba(10,18,38,.8)';
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x - lw / 2, ly - lh * 0.72, lw, lh, lh / 2); ctx.fill(); }
    else ctx.fillRect(x - lw / 2, ly - lh * 0.72, lw, lh);
    ctx.fillStyle = '#C9B8F2';
    ctx.fillText(label, x, ly);
    ctx.restore();
  }

  function drawPlayer() {
    if (!P || !P.alive) return;
    var blink = P.inv > 0 && P.inv < 1.8 && Math.floor(G.time * 12) % 2 === 0;
    var tilt = clamp((P.x - (P.lastX || P.x)) * 0.0016, -0.2, 0.2);
    P.lastX = P.x;
    var shield = P.shield;
    if (G.feverOn) {
      ctx.save();
      ctx.globalAlpha = 0.22 + 0.1 * Math.sin(G.time * 9);
      var fg = ctx.createRadialGradient(P.x, P.y, 0, P.x, P.y, 0.18 * VS());
      fg.addColorStop(0, 'rgba(255,220,140,.9)');
      fg.addColorStop(1, 'rgba(255,140,60,0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.arc(P.x, P.y, 0.18 * VS(), 0, TAU); ctx.fill();
      ctx.restore();
    }
    drawShip(P.x, P.y, 0.11 * VS(), CH(), tilt, 1, blink ? 0.5 : 1, shield, false);
  }

  function drawParticles() {
    for (var i = 0; i < G.parts.length; i += 1) {
      var p = G.parts[i];
      ctx.globalAlpha = Math.max(0, p.life / p.max) * 0.9;
      ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function drawPops() {
    ctx.textAlign = 'center';
    for (var i = 0; i < G.pops.length; i += 1) {
      var q = G.pops[i];
      ctx.globalAlpha = Math.min(1, q.life / 0.5);
      ctx.fillStyle = q.c;
      ctx.font = '800 ' + Math.round(0.024 * VS()) + 'px Pretendard, sans-serif';
      ctx.fillText(q.text, q.x, q.y);
    }
    ctx.globalAlpha = 1;
  }

  function boom(x, y, n, color) {
    for (var i = 0; i < n; i += 1) {
      var a = Math.random() * TAU, sp = rand(30, 200);
      G.parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, life: rand(0.35, 0.85), max: 0.85, r: rand(2, 5.5), c: color });
    }
  }
  function spark(x, y, n, color) {
    for (var i = 0; i < n; i += 1) {
      var a = Math.random() * TAU, sp = rand(20, 100);
      G.parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.15, 0.4), max: 0.4, r: rand(1, 2.8), c: color });
    }
  }
  function popupAt(x, y, text, color) {
    if (G.pops.length > 26) G.pops.shift();
    G.pops.push({ x: x, y: y, text: text, life: 0.95, c: color || '#8FE5FF' });
  }

  /* ══════════════════ HUD ══════════════════ */
  var hudCache = {};
  function updateHud(force) {
    if (!P) return;
    if (force || hudCache.hp !== P.hp || hudCache.max !== P.maxHp) {
      hudCache.hp = P.hp; hudCache.max = P.maxHp;
      var h = '';
      for (var i = 0; i < P.maxHp; i += 1) h += '<span class="' + (i < P.hp ? '' : 'is-off') + '">♥</span>';
      $('#hearts').innerHTML = h;
    }
    if (force || hudCache.sh !== P.shield) {
      hudCache.sh = P.shield;
      var s = '';
      for (var j = 0; j < P.shield; j += 1) s += '<span>🛡</span>';
      $('#shieldPips').innerHTML = s;
    }
    if (force || hudCache.stage !== G.stage) {
      hudCache.stage = G.stage;
      $('#hudStage').textContent = G.stage;
    }
    if (force || hudCache.score !== G.score) {
      hudCache.score = G.score;
      $('#hudScore').textContent = G.score;
    }
    if (force || hudCache.kills !== G.kills) {
      hudCache.kills = G.kills;
      $('#hudKills').textContent = G.kills;
    }
    if (force || hudCache.char !== SAVE.char) {
      hudCache.char = SAVE.char;
      $('#hudShip').textContent = CH().name;
      $('#hudBadge').textContent = CH().badge;
      $('#hudDiff').textContent = DF().name;
    }
    var mult = comboMult();
    if (force || hudCache.combo !== mult) {
      hudCache.combo = mult;
      var el = $('#hudCombo');
      if (G.combo >= 2) { el.hidden = false; el.textContent = '×' + (Math.round(mult * 100) / 100); }
      else el.hidden = true;
    }
    var feverInt = Math.round(G.fever);
    if (force || hudCache.fever !== feverInt || hudCache.feverOn !== G.feverOn) {
      hudCache.fever = feverInt; hudCache.feverOn = G.feverOn;
      $('#feverFill').style.width = clamp(G.fever, 0, 100) + '%';
      $('#feverTxt').textContent = G.feverOn ? 'FEVER!' : (feverInt >= 100 ? 'READY' : feverInt + '%');
      $('#feverBox').classList.toggle('is-full', feverInt >= 100);
      $('#feverBox').classList.toggle('is-live', G.feverOn);
    }
    if (G.boss && !$('#bossWrap').hidden) {
      var pct = Math.max(0, G.boss.hp / G.boss.max);
      $('#bossFill').style.width = (pct * 100).toFixed(1) + '%';
      $('#bossChip').style.width = '0%';
    }
    if (force) updateBombBtn();
  }

  var fxTimer = 0;
  function banner(text) {
    var el = $('#stageFx');
    if (!el) return;
    el.hidden = false;
    el.textContent = text;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    clearTimeout(fxTimer);
    fxTimer = setTimeout(function () { el.hidden = true; }, 1700);
  }
  function say(text) {
    var el = $('#say');
    if (el) el.textContent = text;
  }

  /* ══════════════════ 초상화 ══════════════════ */
  var portCv = $('#portrait'), pctx = portCv ? portCv.getContext('2d') : null;
  var portLast = 0, portMood = '';

  function drawPortrait(force) {
    if (!pctx) return;
    var mood = !P ? 'normal' : (!P.alive ? 'hurt' : (G.feverOn ? 'fever' : (G.hurtT > 0 ? 'hurt' : 'normal')));
    var now = performance.now();
    if (!force && mood === portMood && now - portLast < 110) return;
    portMood = mood; portLast = now;
    drawFace(pctx, 120, 120, CH(), mood, G.time);
    var box = $('#hudPortraitBox');
    if (box) {
      box.classList.toggle('is-hurt', mood === 'hurt');
      box.classList.toggle('is-fever', mood === 'fever');
    }
  }

  /* 토실이 정면 얼굴 — 로비 카드·HUD 초상화 공용 (몸은 민트, 파일럿 모자 색만 기체별) */
  function drawFace(c, w, h, ch, mood, t) {
    c.clearRect(0, 0, w, h);
    var cx = w * 0.5, cy = h * 0.58, r = Math.min(w, h) * 0.345;
    var hat = ch.hat || '#7BD8AE', hatD = ch.hatD || '#33996F', hatL = ch.hatL || '#C8F5E1';
    var strap = ch.strap || '#8A6A48', glass = ch.glass || '#CDEBFF';

    /* 배경 빛 */
    var bg = c.createRadialGradient(cx, cy * 0.74, 2, cx, cy, w * 0.78);
    bg.addColorStop(0, mood === 'fever' ? 'rgba(255,186,120,.45)' : 'rgba(168,232,206,.34)');
    bg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);

    if (mood === 'fever') {
      c.save();
      c.globalAlpha = 0.5 + 0.25 * Math.sin(t * 9);
      c.strokeStyle = '#FFC46B';
      c.lineWidth = w * 0.04;
      c.beginPath(); c.arc(cx, cy - r * 0.1, r * 1.3, 0, TAU); c.stroke();
      c.restore();
    }

    /* 머리 — 민트 */
    var hg = c.createRadialGradient(cx - r * 0.34, cy - r * 0.5, r * 0.1, cx, cy, r * 1.18);
    hg.addColorStop(0, TOS.mintL);
    hg.addColorStop(0.38, TOS.mint);
    hg.addColorStop(1, TOS.mintD);
    c.fillStyle = hg;
    c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill();
    c.strokeStyle = TOS.line;
    c.lineWidth = Math.max(1.3, w * 0.013);
    c.stroke();

    /* 크림빛 얼굴 — 눈·볼을 감싸는 하트 모양 */
    c.fillStyle = TOS.cream;
    c.beginPath();
    c.ellipse(cx - r * 0.21, cy - r * 0.08, r * 0.36, r * 0.3, 0, 0, TAU);
    c.fill();
    c.beginPath();
    c.ellipse(cx + r * 0.21, cy - r * 0.08, r * 0.36, r * 0.3, 0, 0, TAU);
    c.fill();
    c.beginPath();
    c.ellipse(cx, cy + r * 0.18, r * 0.48, r * 0.42, 0, 0, TAU);
    c.fill();

    /* 볼터치 */
    [-1, 1].forEach(function (sd) {
      c.fillStyle = 'rgba(248,165,184,.8)';
      c.beginPath();
      c.ellipse(cx + sd * r * 0.6, cy + r * 0.3, r * 0.185, r * 0.125, 0, 0, TAU);
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,.92)';
      c.lineWidth = Math.max(1, r * 0.04);
      c.lineCap = 'round';
      [-1, 0, 1].forEach(function (k) {
        c.beginPath();
        c.moveTo(cx + sd * r * 0.6 + k * r * 0.065, cy + r * 0.24);
        c.lineTo(cx + sd * r * 0.6 + k * r * 0.065, cy + r * 0.36);
        c.stroke();
      });
      c.lineCap = 'butt';
    });

    /* 눈 */
    var ey = cy - r * 0.08, ex = r * 0.3;
    if (mood === 'hurt') {
      c.strokeStyle = '#2A2233';
      c.lineWidth = Math.max(2, r * 0.1);
      c.lineCap = 'round';
      [-1, 1].forEach(function (s) {
        c.beginPath();
        c.moveTo(cx + s * ex - r * 0.13, ey - r * 0.13);
        c.lineTo(cx + s * ex + r * 0.13, ey + r * 0.13);
        c.moveTo(cx + s * ex + r * 0.13, ey - r * 0.13);
        c.lineTo(cx + s * ex - r * 0.13, ey + r * 0.13);
        c.stroke();
      });
      c.lineCap = 'butt';
      c.fillStyle = 'rgba(140,210,255,.9)';
      c.beginPath();
      c.moveTo(cx + r * 0.8, cy - r * 0.5);
      c.quadraticCurveTo(cx + r * 0.94, cy - r * 0.16, cx + r * 0.8, cy - r * 0.1);
      c.quadraticCurveTo(cx + r * 0.66, cy - r * 0.16, cx + r * 0.8, cy - r * 0.5);
      c.fill();
    } else if (mood === 'fever') {
      c.fillStyle = '#3A1400';
      c.beginPath();
      c.moveTo(cx - ex - r * 0.19, ey - r * 0.13);
      c.lineTo(cx - ex + r * 0.2, ey);
      c.lineTo(cx - ex - r * 0.19, ey + r * 0.17);
      c.closePath(); c.fill();
      c.beginPath();
      c.moveTo(cx + ex + r * 0.19, ey - r * 0.13);
      c.lineTo(cx + ex - r * 0.2, ey);
      c.lineTo(cx + ex + r * 0.19, ey + r * 0.17);
      c.closePath(); c.fill();
      c.fillStyle = '#FFE07A';
      c.beginPath(); c.arc(cx - ex, ey, r * 0.07, 0, TAU); c.arc(cx + ex, ey, r * 0.07, 0, TAU); c.fill();
    } else {
      c.fillStyle = '#20313A';
      c.beginPath(); c.ellipse(cx - ex, ey, r * 0.175, r * 0.225, 0, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(cx + ex, ey, r * 0.175, r * 0.225, 0, 0, TAU); c.fill();
      c.fillStyle = '#FFFFFF';
      c.beginPath(); c.arc(cx - ex - r * 0.03, ey - r * 0.1, r * 0.075, 0, TAU); c.fill();
      c.beginPath(); c.arc(cx + ex - r * 0.03, ey - r * 0.1, r * 0.075, 0, TAU); c.fill();
      c.beginPath(); c.arc(cx - ex + r * 0.07, ey + r * 0.09, r * 0.032, 0, TAU); c.fill();
      c.beginPath(); c.arc(cx + ex + r * 0.07, ey + r * 0.09, r * 0.032, 0, TAU); c.fill();
    }

    /* 부리 — 노란 둥근 세모 */
    c.fillStyle = TOS.beak;
    c.strokeStyle = TOS.beakD;
    c.lineWidth = Math.max(1, r * 0.045);
    c.beginPath();
    c.moveTo(cx - r * 0.16, cy + r * 0.17);
    c.quadraticCurveTo(cx - r * 0.05, cy + r * 0.13, cx + r * 0.16, cy + r * 0.17);
    c.quadraticCurveTo(cx + r * 0.11, cy + r * 0.37, cx, cy + r * 0.4);
    c.quadraticCurveTo(cx - r * 0.11, cy + r * 0.37, cx - r * 0.16, cy + r * 0.17);
    c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(150,90,20,.55)';
    c.lineWidth = Math.max(1, r * 0.04);
    c.beginPath();
    if (mood === 'hurt') c.arc(cx, cy + r * 0.42, r * 0.1, Math.PI + 0.4, TAU - 0.4);
    else c.arc(cx, cy + r * 0.26, r * 0.12, 0.5, Math.PI - 0.5);
    c.stroke();

    /* ── 고글 달린 파일럿 모자 ── */
    var capY = cy - r * 0.45;
    /* 모자 꼭대기 */
    var cg = c.createRadialGradient(cx - r * 0.3, capY - r * 0.46, r * 0.08, cx, capY - r * 0.16, r * 1.15);
    cg.addColorStop(0, hatL);
    cg.addColorStop(0.5, hat);
    cg.addColorStop(1, hatD);
    c.fillStyle = cg;
    c.strokeStyle = hatD;
    c.lineWidth = Math.max(1, r * 0.045);
    c.beginPath();
    c.ellipse(cx, capY, r * 0.99, r * 0.72, 0, Math.PI, TAU);
    c.closePath();
    c.fill(); c.stroke();
    /* 모자 테두리 띠 — 아치 끝을 둥글게 감싼다 */
    c.strokeStyle = hatD;
    c.lineWidth = Math.max(1.8, r * 0.15);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(cx - r * 0.96, capY);
    c.quadraticCurveTo(cx, capY + r * 0.22, cx + r * 0.96, capY);
    c.stroke();
    c.lineCap = 'butt';
    /* 고글 — 모자 위에 올려 쓴 두 짝 */
    var gy = capY - r * 0.3, gr = r * 0.26;
    c.strokeStyle = strap;
    c.lineWidth = Math.max(1.6, r * 0.085);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(cx - r * 0.94, gy + r * 0.04);
    c.quadraticCurveTo(cx, gy - r * 0.16, cx + r * 0.94, gy + r * 0.04);
    c.stroke();
    c.lineCap = 'butt';
    [-1, 1].forEach(function (sd) {
      var lx = cx + sd * r * 0.32;
      c.fillStyle = glass;
      c.beginPath(); c.arc(lx, gy, gr, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,.8)';
      c.beginPath(); c.ellipse(lx - gr * 0.28, gy - gr * 0.3, gr * 0.4, gr * 0.26, -0.5, 0, TAU); c.fill();
      c.strokeStyle = strap;
      c.lineWidth = Math.max(1.5, r * 0.075);
      c.beginPath(); c.arc(lx, gy, gr, 0, TAU); c.stroke();
    });
    c.strokeStyle = strap;
    c.lineWidth = Math.max(1.3, r * 0.06);
    c.beginPath();
    c.moveTo(cx + r * 0.06, gy - r * 0.02);
    c.lineTo(cx - r * 0.06, gy - r * 0.02);
    c.stroke();
  }

  /* ══════════════════ 화면 전환 · 상점 ══════════════════ */
  function hideOverlays() {
    $('#splash').classList.remove('is-on');
    ['shop', 'room', 'pause', 'result', 'codex', 'slot'].forEach(function (id) {
      var el = $('#' + id);
      if (el) el.hidden = true;
    });
  }
  function showSheet(id) {
    var el = $('#' + id);
    if (!el) return;
    if (id === 'shop') renderShop();
    if (id === 'codex') renderCodex();
    el.hidden = false;
    if (id === 'codex' && G.running) G.paused = true;
    else if (id !== 'result' && id !== 'slot' && id !== 'codex') G.paused = !!G.running;
  }
  function closeSheet(id) {
    var el = $('#' + id);
    if (el) el.hidden = true;
    if (id === 'shop') {
      renderSplashStats();
      if ($('#pause').hidden && G.running && !G.over) G.paused = false;
    }
    if (id === 'codex' && G.running && !G.over && $('#pause').hidden) G.paused = false;
  }

  function renderShop() {
    $('#shopWallet').textContent = SAVE.points;
    var host = $('#upList');
    var html = '';
    Object.keys(UP).forEach(function (id) {
      var u = UP[id], lv = SAVE.upg[id], max = lv >= 5;
      var price = max ? 0 : u.costs[lv];
      var can = !max && SAVE.points >= price;
      html += '<div class="upcard" data-max="' + (max ? 1 : 0) + '" data-up="' + id + '">' +
        '<span class="upcard__ico" aria-hidden="true">' + u.ico + '</span>' +
        '<div class="upcard__body">' +
        '<p class="upcard__name">' + u.name + ' <em>Lv ' + lv + '</em></p>' +
        '<p class="upcard__now">' + u.now(lv) + '</p>' +
        (max ? '<p class="upcard__next">최고 단계예요 · 든든해요!</p>' : '<p class="upcard__next">다음: ' + u.next(lv) + '</p>') +
        '<span class="upcard__dots">' + [0, 1, 2, 3, 4].map(function (i) { return '<i class="' + (i < lv ? 'is-on' : '') + '"></i>'; }).join('') + '</span>' +
        '</div>' +
        (max
          ? '<button class="upcard__buy is-max" type="button" disabled>최고</button>'
          : '<button class="upcard__buy" type="button" data-buy="' + id + '"' + (can ? '' : ' disabled') + '><b><i>★</i>' + price + '</b><small>' + (can ? '사기' : '별 부족') + '</small></button>') +
        '</div>';
    });
    host.innerHTML = html;
  }

  function buy(id) {
    var u = UP[id];
    if (!u) return;
    var lv = SAVE.upg[id];
    if (lv >= 5) return;
    var price = u.costs[lv];
    if (SAVE.points < price) { SFX.ui(); toastFlash('별젤리가 조금 더 필요해요'); return; }
    SAVE.points -= price;
    SAVE.upg[id] = lv + 1;
    writeSave();
    SFX.pick();
    if (window.navigator.vibrate) try { window.navigator.vibrate([20, 30, 40]); } catch (e) { }
    renderShop();
    renderGear();
    updateHud(true);
    toastFlash(u.name + ' Lv ' + (lv + 1) + ' · 다음 판부터 적용돼요');
    if (P && G.running) {
      if (id === 'carseat') { P.maxHp = maxHearts(); P.hp = Math.min(P.maxHp, P.hp + 1); }
      updateHud(true);
    }
  }

  function toastFlash(text) { banner(text); }

  function renderSplashStats() {
    $('#spWallet').textContent = SAVE.points;
    $('#spBest').textContent = SAVE.best.score;
    $('#spBestStage').textContent = SAVE.best.stage;
    $('#spTitle').textContent = currentTitle();
    var un = 0;
    CODEX.forEach(function (a) { if (SAVE.codex[a.id]) un += 1; });
    $('#dexCount').textContent = un;
    renderGear();
    updateHud(true);
  }
  function renderGear() {
    $$('.gchip').forEach(function (el) {
      var id = el.getAttribute('data-up');
      var span = el.querySelector('span');
      if (span && SAVE.upg[id] !== undefined) span.textContent = SAVE.upg[id];
    });
  }

  /* ══════════════════ 도감 ══════════════════ */
  function checkCodex(quiet) {
    var newly = [];
    CODEX.forEach(function (a) {
      if (!SAVE.codex[a.id] && a.test()) {
        SAVE.codex[a.id] = 1;
        SAVE.points += a.reward;
        SAVE.totalJelly += a.reward;
        SAVE.title = a.title;
        newly.push(a);
      }
    });
    if (!newly.length) return;
    newly.forEach(function (a) { G.newBadges.push(a); });
    writeSave();
    renderSplashStats();
    if (!quiet) {
      SFX.unlock();
      banner('🏅 ' + newly.map(function (a) { return a.name; }).join(' · '));
      if (P && G.running) newly.forEach(function (a) { popupAt(P.x, P.y - 0.08 * V.h, '🏅 ' + a.name, '#FFE7A3'); });
    }
  }

  function renderCodex() {
    var un = 0;
    var html = '';
    CODEX.forEach(function (a) {
      var on = !!SAVE.codex[a.id];
      if (on) un += 1;
      html += '<div class="badge ' + (on ? 'is-on' : '') + '" title="' + a.desc + '">' +
        '<span class="badge__ico" aria-hidden="true">' + (on ? a.ico : '🔒') + '</span>' +
        '<span class="badge__name">' + a.name + '</span>' +
        '<span class="badge__t">' + (on ? a.title : a.desc) + '</span>' +
        '<span class="badge__r">★' + a.reward + '</span>' +
        '</div>';
    });
    $('#codexGrid').innerHTML = html;
    $('#codexTitle').textContent = currentTitle();
    $('#dexCount').textContent = un;
  }

  /* ══════════════════ 보너스 슬롯 ══════════════════ */
  var SLOT_ITEMS = [
    { k: 'bottle', ico: '🍼', name: '젖병 풀파워', w: 20 },
    { k: 'bomb', ico: '💣', name: '폭탄 +1', w: 20 },
    { k: 'shield', ico: '🛡️', name: '실드 +2', w: 20 },
    { k: 'magnet', ico: '🧲', name: '자석', w: 12 },
    { k: 'jelly', ico: '🍓', name: '별젤리 +50', w: 20 },
    { k: 'fever', ico: '🔥', name: '즉시 피버', w: 8 }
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

  var slotTimer = null, slotDone = false;
  function openSlot(stage) {
    G.paused = true;
    G.slotOpen = true;
    G.slotSpun = false;
    G.slotReward = null;
    G.slotMult = 1;
    slotDone = false;
    $('#slotLead').textContent = '스테이지 ' + stage + '를 깼어요! 세 칸이 맞으면 보상이 커져요.';
    $('#slotResult').textContent = '돌려서 오늘의 보너스를 받아요';
    $('#slotTake').textContent = '돌리기';
    $('#slotTake').disabled = false;
    ['#reel0', '#reel1', '#reel2'].forEach(function (sel, i) {
      var el = $(sel);
      el.classList.remove('is-hit', 'is-spin');
      el.firstElementChild.textContent = SLOT_ITEMS[(i + 1) % SLOT_ITEMS.length].ico;
    });
    $('#slot').hidden = false;
    SFX.ui();
  }

  function spinSlot() {
    if (slotDone) { takeSlot(); return; }
    if (G.slotSpun) return;
    G.slotSpun = true;
    $('#slotTake').disabled = true;
    $('#slotResult').textContent = '두구두구…';
    var reels = ['#reel0', '#reel1', '#reel2'].map(function (s) { return $(s); });
    reels.forEach(function (r) { r.classList.add('is-spin'); r.classList.remove('is-hit'); });
    var tick = 0;
    clearInterval(slotTimer);
    slotTimer = setInterval(function () {
      tick += 1;
      reels.forEach(function (r) { r.firstElementChild.textContent = pick(SLOT_ITEMS).ico; });
      if (tick % 3 === 0) SFX.slot();
    }, 70);

    setTimeout(function () {
      clearInterval(slotTimer);
      var picks = [pickSlot(), pickSlot(), pickSlot()];
      // 가장 많이 나온 항목이 당첨
      var counts = {};
      picks.forEach(function (p) { counts[p.k] = (counts[p.k] || 0) + 1; });
      var best = picks[0], bestN = 0;
      picks.forEach(function (p) { if (counts[p.k] > bestN) { bestN = counts[p.k]; best = p; } });
      G.slotReward = best;
      G.slotMult = bestN >= 3 ? 3 : (bestN === 2 ? 2 : 1);
      reels.forEach(function (r, i) {
        r.classList.remove('is-spin');
        r.firstElementChild.textContent = picks[i].ico;
        if (picks[i].k === best.k) r.classList.add('is-hit');
      });
      slotDone = true;
      var txt = best.ico + ' ' + best.name;
      if (G.slotMult > 1) txt += ' ×' + G.slotMult;
      $('#slotResult').textContent = '🎉 ' + txt + '!';
      $('#slotTake').textContent = '보상 받기';
      $('#slotTake').disabled = false;
      SAVE.slots += 1;
      writeSave();
      checkCodex(false);
      SFX.clear();
      confetti(18);
    }, 1600);
  }

  function takeSlot() {
    if (!G.slotReward) return;
    var item = G.slotReward, m = G.slotMult;
    if (item.k === 'bottle') {
      G.powerLv = 3; G.powerT = 30;
      banner('젖병 풀파워! 30초');
    } else if (item.k === 'bomb') {
      G.bombs = Math.min(6, G.bombs + m);
      updateBombBtn();
      banner('폭탄 +' + m);
    } else if (item.k === 'shield') {
      if (P) P.shield = Math.min(6, P.shield + 2 * m);
      banner('실드 +' + (2 * m));
    } else if (item.k === 'magnet') {
      G.magnetT = 12 * m;
      banner('자석 ' + (12 * m) + '초');
    } else if (item.k === 'jelly') {
      addScore(50 * m, false);
      banner('별젤리 +' + (50 * m));
    } else if (item.k === 'fever') {
      gainFever(100);
      if (!G.feverOn) startFever();
    }
    G.slotOpen = false;
    G.slotReward = null;
    $('#slot').hidden = true;
    G.paused = false;
    G.lastFrame = performance.now();
    updateHud(true);
    updateBombBtn();
    SFX.pick();
    startStage(G.stage + 1);
  }

  /* ══════════════════ 결과 ══════════════════ */
  function renderResult(isBest, byQuit) {
    hideOverlays();
    $('#result').hidden = false;
    $('#resKicker').textContent = byQuit ? '여기서 한숨 돌려요' : (isBest ? '새 최고 기록!' : '오늘의 비행');
    $('#resScore').textContent = G.score;
    var hearts = P ? Math.max(0, P.hp) : 0;
    $('#resStats').innerHTML =
      CH().name + ' · ' + DF().name + '<br>' +
      '스테이지 <b>' + G.stage + '</b>까지 · 하트 ' + hearts + '/' + (P ? P.maxHp : maxHearts()) +
      ' · 구름 <b>' + G.kills + '</b>개<br>' +
      '최고 콤보 <b>×' + G.maxCombo + '</b> · 피버 <b>' + G.feversRun + '</b>번' ;
    $('#resBadge').hidden = true;
    var un = 0;
    CODEX.forEach(function (a) { if (SAVE.codex[a.id]) un += 1; });
    if (un > 0) {
      $('#resBadge').hidden = false;
      var fresh = (G.newBadges || []).map(function (a) { return a.name; });
      $('#resBadge').textContent = '🏅 도감 ' + un + '/16 · 칭호 「' + currentTitle() + '」' +
        (fresh.length ? ' · 새 배지 ' + fresh.join(', ') : '');
    }
    $('#resWallet').textContent = '가방에 별젤리 ' + SAVE.points + '개 · 장비로 바꿔 보세요';
    var bestEl = $('#resBest');
    if (isBest) { bestEl.hidden = false; bestEl.textContent = '★ 최고 기록을 새로 썼어요! S' + G.stage; }
    else if (SAVE.best.score > 0) { bestEl.hidden = false; bestEl.textContent = '최고 기록 ★' + SAVE.best.score + ' · S' + SAVE.best.stage; }
    else bestEl.hidden = true;
    renderDuel();
    $('#againBtn').textContent = G.online ? '같이 한 번 더' : '한 번 더';
    confetti(isBest ? 26 : 0);
    if (!G.online) updateBombBtn();
    SFX.ui();
  }

  function renderDuel() {
    var box = $('#resDuel');
    if (!G.online) { box.hidden = true; return; }
    var partner = G.partner || {};
    var mine = { name: G.online.seat === 0 ? '토실빠' : '토실맘', score: G.score, stage: G.stage };
    var other = { name: G.online.seat === 0 ? '토실맘' : '토실빠', score: partner.score || 0, stage: partner.stage || 1, done: !!(partner.result) };
    box.hidden = false;
    box.innerHTML =
      '<div class="duel__row"><b>🐣 ' + mine.name + ' (나)</b><em>★' + mine.score + '</em><span>S' + mine.stage + '</span></div>' +
      '<div class="duel__row"><b>🐣 ' + other.name + '</b><em>★' + other.score + '</em><span>' + (other.done ? 'S' + other.stage : '아직 나는 중') + '</span></div>' +
      '<p class="duel__say">' + duelSay(mine, other) + '</p>';
  }
  function duelSay(a, b) {
    if (!b.done) return '짝꿍이 아직 하늘을 나는 중이에요';
    if (a.score > b.score) return '이번 하늘은 ' + a.name + ' 승리!';
    if (a.score < b.score) return '이번 하늘은 ' + b.name + ' 승리!';
    return '별젤이가 똑같아요 · 무승부!';
  }

  var confT = 0;
  function confetti(n) {
    var box = $('#confetti');
    if (!box) return;
    box.innerHTML = '';
    if (!n) return;
    var cols = ['#FFCE6B', '#5CC8FF', '#3EE0B0', '#FF8FB1', '#A78BFA', '#FF7A5C'];
    for (var i = 0; i < n; i += 1) {
      var el = document.createElement('i');
      el.style.left = (Math.random() * 100) + '%';
      el.style.background = cols[i % cols.length];
      el.style.animationDuration = (1.6 + Math.random() * 1.4) + 's';
      el.style.animationDelay = (Math.random() * 0.5) + 's';
      el.style.width = (5 + Math.random() * 5) + 'px';
      box.appendChild(el);
    }
  }

  function togglePause() {
    if (!G.running || G.over) return;
    if (!$('#pause').hidden) { closeSheet('pause'); G.paused = false; G.lastFrame = performance.now(); return; }
    if (!$('#slot').hidden) return;
    G.paused = true;
    showSheet('pause');
  }

  /* ══════════════════ 온라인 방 ══════════════════ */
  function openRoom() {
    showSheet('room');
    $('#roomJoin').hidden = false;
    $('#roomLobby').hidden = true;
    $('#roomMsg').innerHTML = '방을 만들면 4자리 코드가 나와요.<br>상대는 코드나 초대 링크로 들어와요.';
    var m = /[?&]room=([A-Za-z0-9]{4})/.exec(location.search || '');
    if (m && window.SHNet) {
      var c = window.SHNet.safeCode(m[1]);
      if (c) doJoin(c, true);
    }
  }

  function roomView(code) {
    $('#roomJoin').hidden = true;
    $('#roomLobby').hidden = false;
    $('#roomCodeBig').textContent = code;
  }

  function createRoomNow() {
    if (!window.SHNet) { $('#roomMsg').textContent = '지금은 연결이 안 되네요. 혼자 날아 볼까요?'; return; }
    $('#roomMsg').textContent = '방을 만드는 중…';
    window.SHNet.createRoom().then(function (r) {
      O = { code: r.code, seat: 0, host: true, startAt: 0 };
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
    if (!window.SHNet) return;
    $('#roomMsg').textContent = '방에 들어가는 중…';
    window.SHNet.joinRoom(code).then(function (r) {
      if (!r.ok) { $('#roomMsg').textContent = r.reason || '들어가지 못했어요'; return; }
      O = { code: r.code, seat: r.seat, host: r.seat === 0, startAt: 0 };
      G.online = O;
      roomView(r.code);
      $('#roomMsg').innerHTML = r.seat === 0 ? '방이 열렸어요! 코드를 짝꿍에게 알려 주세요.' : '방에 들어왔어요. 방장이 출발하면 같이 날아요.';
      watchRoom(r.code);
      SFX.ui();
    });
  }

  var O = null, unsub = null;
  function watchRoom(code) {
    if (unsub) { unsub(); unsub = null; }
    if (!window.SHNet) return;
    window.SHNet.armPresence(code);
    unsub = window.SHNet.watchRoom(code, function (room) {
      if (!room) return;
      G.room = room;
      var me = window.SHNet.uid();
      var players = room.players || {};
      var other = null;
      Object.keys(players).forEach(function (k) { if (k !== me) other = players[k]; });
      G.partner = (other && typeof other.x === 'number')
        ? {
          x: other.x, y: other.y, score: other.score || 0, stage: other.stage || 1,
          hp: other.hp || 0, maxHp: other.maxHp || 3, alive: other.alive !== false,
          result: other.result || null, ch: other.ch || 'balance',
          name: other.name || (other.seat === 0 ? '토실빠' : '토실맘')
        } : null;

      // 로비 표시
      var list = $('#roomPlayers');
      if (list && !$('#roomLobby').hidden) {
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
          startBtn.textContent = full ? (room.meta && room.meta.host === me ? '같이 출발!' : '방장이 출발하길 기다려요') : '짝꿍을 기다리는 중';
        }
        $('#roomWait').hidden = !(full && !(room.meta && room.meta.host === me));
      }

      // 시작 신호
      if (room.meta && room.meta.status === 'play' && room.meta.startedAt && room.meta.startedAt !== G.lastStartAt) {
        G.lastStartAt = room.meta.startedAt;
        if (G.online && G.online.code === code) startFromRoom(room.meta);
      }

      // 보스 체력 동기화
      if (G.running && G.boss && room.boss && room.boss.stage === G.stage && typeof room.boss.hp === 'number') {
        G.boss.max = room.boss.max || G.boss.max;
        G.boss.hp = room.boss.hp;
      }

      if (G.running && other) updatePartnerHud(other);
      if (!$('#result').hidden) renderDuel();
    });
  }

  function startFromRoom(meta) {
    var online = { code: O ? O.code : G.online.code, seat: O ? O.seat : G.online.seat };
    G.lastStartAt = meta.startedAt;
    beginGame(meta.seed || 1, online);
  }

  function updatePartnerHud(other) {
    $('#partner').hidden = false;
    $('#partnerScore').textContent = other.score || 0;
    $('#partnerStage').textContent = other.stage || 1;
    var h = '';
    for (var i = 0; i < (other.maxHp || 3); i += 1) h += '<span class="' + (i < (other.hp || 0) ? '' : 'is-off') + '">♥</span>';
    $('#partnerHearts').innerHTML = h;
  }

  function sendState(force) {
    if (!G.online || !window.SHNet || !P) return;
    var now = performance.now();
    if (!force && now - G.sentAt < 500) return;
    G.sentAt = now;
    window.SHNet.sendPlayer(G.online.code, {
      x: Math.round(P.x / V.w * 1000) / 1000,
      y: Math.round(P.y / V.h * 1000) / 1000,
      hp: P.hp, maxHp: P.maxHp, stage: G.stage, score: G.score, ch: SAVE.char,
      alive: P.alive, at: window.SHNet.now()
    });
  }

  function leaveRoom() {
    if (unsub) { unsub(); unsub = null; }
    if (O && window.SHNet) window.SHNet.leave(O.code);
    O = null; G.online = null; G.room = null; G.partner = null;
    $('#partner').hidden = true;
  }

  /* ══════════════════ 버튼 연결 ══════════════════ */
  function paintCharFaces() {
    $$('.pchar').forEach(function (btn) {
      var id = btn.getAttribute('data-char');
      var cv = btn.querySelector('canvas');
      if (!cv) return;
      drawFace(cv.getContext('2d'), cv.width, cv.height, CHARS[id] || CHARS.balance, 'normal', 0);
      btn.classList.toggle('is-on', id === SAVE.char);
      btn.setAttribute('aria-pressed', id === SAVE.char ? 'true' : 'false');
    });
  }

  function bind() {
    // 기체 고르기
    $$('#charPick .pchar').forEach(function (btn) {
      btn.addEventListener('click', function () {
        SAVE.char = btn.getAttribute('data-char') || 'balance';
        writeSave();
        paintCharFaces();
        SFX.ui();
      });
    });
    // 난이도
    $$('#diffPick .diff').forEach(function (btn) {
      btn.addEventListener('click', function () {
        SAVE.diff = btn.getAttribute('data-diff') || 'normal';
        writeSave();
        $$('#diffPick .diff').forEach(function (b) { b.classList.remove('is-on'); });
        btn.classList.add('is-on');
        SFX.ui();
      });
    });
    // 모드 고르기
    $$('#modePick .mode').forEach(function (btn) {
      btn.addEventListener('click', function () {
        $$('#modePick .mode').forEach(function (b) { b.classList.remove('is-on'); });
        btn.classList.add('is-on');
        SFX.ui();
      });
    });
    $('#startBtn').addEventListener('click', function () {
      var mode = 'solo';
      var on = $('#modePick .mode.is-on');
      if (on) mode = on.getAttribute('data-mode') || 'solo';
      ac();
      if (mode === 'online') { openRoom(); return; }
      startSolo();
    });
    $('#openShop').addEventListener('click', function () { SFX.ui(); showSheet('shop'); });
    $('#shopClose').addEventListener('click', function () { closeSheet('shop'); });
    $('#upList').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-buy]') : null;
      if (btn) buy(btn.getAttribute('data-buy'));
    });
    $('#openCodex').addEventListener('click', function () { SFX.ui(); renderCodex(); showSheet('codex'); });
    $('#codexClose').addEventListener('click', function () { closeSheet('codex'); });
    $('#resCodex').addEventListener('click', function () { SFX.ui(); renderCodex(); showSheet('codex'); });
    $('#soundBtn').addEventListener('click', function () {
      SAVE.sound = !SAVE.sound; soundOn = SAVE.sound; writeSave();
      this.setAttribute('aria-pressed', SAVE.sound ? 'true' : 'false');
      this.textContent = SAVE.sound ? '🔊' : '🔇';
      if (SAVE.sound) SFX.ui();
    });
    $('#pauseBtn').addEventListener('click', function () { SFX.ui(); togglePause(); });
    $('#resumeBtn').addEventListener('click', function () { closeSheet('pause'); G.paused = false; G.lastFrame = performance.now(); });
    $('#pauseShop').addEventListener('click', function () { showSheet('shop'); });
    $('#quitBtn').addEventListener('click', function () {
      closeSheet('pause');
      G.paused = false;
      if (G.online) { endRun(true); leaveRoom(); }
      else endRun(true);
    });
    $('#againBtn').addEventListener('click', function () {
      SFX.ui();
      if (G.mode === 'online' && G.online) {
        var host = G.online.seat === 0;
        if (host && window.SHNet) {
          var patch = { 'meta/seed': window.SHNet.newSeed(), 'meta/status': 'play', 'meta/startedAt': window.SHNet.now() };
          Object.keys((G.room && G.room.players) || {}).forEach(function (k) { patch['players/' + k + '/result'] = null; });
          window.SHNet.patch(G.online.code, patch);
        } else {
          toastFlash('방장이 다시 출발하길 기다려요');
        }
        return;
      }
      startSolo();
    });
    $('#resShop').addEventListener('click', function () { SFX.ui(); showSheet('shop'); });
    $('#homeBtn').addEventListener('click', function () {
      SFX.ui();
      if (G.online) leaveRoom();
      G.running = false; G.over = false; G.paused = false;
      hideOverlays();
      $('#hud').hidden = true;
      $('#splash').classList.add('is-on');
      renderSplashStats();
      paintCharFaces();
    });
    $('#bombBtn').addEventListener('click', function (e) { e.preventDefault(); ac(); useBomb(); });
    $('#slotTake').addEventListener('click', function () { ac(); spinSlot(); });
    $('#roomCreate').addEventListener('click', function () { ac(); createRoomNow(); });
    $('#roomJoinBtn').addEventListener('click', function () {
      var v = $('#roomCode').value;
      var c = window.SHNet ? window.SHNet.safeCode(v) : null;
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
      if (!O || !window.SHNet) return;
      var n = window.SHNet.newSeed();
      if (G.room && Object.keys(G.room.players || {}).length < 2) { $('#roomMsg').textContent = '짝꿍이 들어오길 기다리는 중이에요'; return; }
      window.SHNet.patch(O.code, { 'meta/status': 'play', 'meta/seed': n, 'meta/startedAt': window.SHNet.now() });
      SFX.ui();
    });
    $('#roomLeave').addEventListener('click', function () { leaveRoom(); $('#roomJoin').hidden = false; $('#roomLobby').hidden = true; $('#roomMsg').textContent = '방에서 나왔어요.'; });
    $('#roomClose').addEventListener('click', function () { closeSheet('room'); });
    $('#roomSolo').addEventListener('click', function () { leaveRoom(); startSolo(); });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && G.running && !G.paused && $('#slot').hidden) {
        G.paused = true; showSheet('pause');
      }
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
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - G.lastFrame) / 1000 || 0.016);
    G.lastFrame = now;
    if (G.running && !G.paused && !G.over) {
      update(dt);
      updateHud(false);
      drawPortrait(false);
      sendState(false);
      draw();
    }
  }

  /* ══════════════════ 시작 ══════════════════ */
  function init() {
    loadSave();
    soundOn = SAVE.sound;
    $('#soundBtn').setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    $('#soundBtn').textContent = soundOn ? '🔊' : '🔇';
    $$('#diffPick .diff').forEach(function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-diff') === SAVE.diff);
    });
    paintCharFaces();
    G.clouds = makeClouds();
    resize();
    renderSplashStats();
    bind();

    if (window.SHNet) {
      window.SHNet.ready();
      window.SHNet.loadSave().then(function (remote) {
        if (!remote) return;
        var changed = false;
        if (typeof remote.points === 'number' && remote.points > SAVE.points) { SAVE.points = remote.points; changed = true; }
        Object.keys(SAVE.upg).forEach(function (k) {
          var r = remote.upg && remote.upg[k];
          if (typeof r === 'number' && r > SAVE.upg[k]) { SAVE.upg[k] = clamp(r, 0, 5); changed = true; }
        });
        if (remote.best && remote.best.score > SAVE.best.score) {
          SAVE.best.score = remote.best.score;
          SAVE.best.stage = remote.best.stage || SAVE.best.stage;
          changed = true;
        }
        if (changed) { writeSave(); renderSplashStats(); }
      });
      window.SHNet.familyBest().then(function (b) {
        if (!b) return;
        var el = $('#famBest');
        el.hidden = false;
        el.textContent = '가족 최고 기록 · ★' + b.score + ' (S' + b.stage + ')';
      });
    }
    requestAnimationFrame(frame);

    /* 초대 링크(?room=CODE)로 들어오면 바로 그 방에 참가 신청 */
    var rm = /[?&]room=([A-Za-z0-9]{4})/.exec(location.search || '');
    if (rm && window.SHNet) {
      var c0 = window.SHNet.safeCode(rm[1]);
      if (c0) {
        $$('#modePick .mode').forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-mode') === 'online'); });
        openRoom();
      }
    }

    // QA 확인용 (주소에 ?qa= 가 있을 때만)
    if (/[?&]qa=/.test(location.search || '')) {
      window.SHQA = {
        G: G,
        get P() { return P; },
        SAVE: SAVE,
        start: function (seed) { beginGame(seed || 12345, null); },
        stop: function () { G.paused = true; },
        addPoints: function (n) { addScore(n, false); },
        killAll: function () { while (G.enemies.length) killEnemy(G.enemies.length - 1, false); },
        killBoss: function () { if (G.boss) { G.boss.hp = 0; bossDefeated(); } },
        bossNow: function () { G.stageT = G.wave.duration; enterBoss(); },
        hurt: function () { if (P) P.inv = 0; hurt(); },
        setHp: function (n) { if (P) { P.hp = n; updateHud(true); } },
        move: function (fx, fy) { if (P) { P.x = fx * V.w; P.y = fy * V.h; } },
        forceClear: function () {
          if (G.phase === 'wave') { G.stageT = G.wave.duration; enterBoss(); }
          if (G.boss) { G.boss.hp = 0; bossDefeated(); }
        },
        stage: function (n) { startStage(n); },
        fever: function () { G.fever = 100; startFever(); },
        bomb: useBomb,
        spawnMate: function () { spawnMate(-1); spawnMate(1); },
        openSlot: function () { openSlot(G.stage); },
        spinSlot: spinSlot,
        codex: function () { renderCodex(); showSheet('codex'); },
        closeCodex: function () { closeSheet('codex'); },
        state: function () {
          return {
            stage: G.stage, score: G.score, combo: G.combo, fever: Math.round(G.fever),
            bombs: G.bombs, hp: P ? P.hp : 0, maxHp: P ? P.maxHp : 0,
            kills: G.kills, running: G.running, phase: G.phase,
            char: SAVE.char, diff: SAVE.diff, mates: G.mates.length,
            feverOn: G.feverOn, paused: G.paused
          };
        }
      };
    }
  }

  function makeClouds() {
    var rng = mulberry(0x9E3779B9);
    var list = [];
    for (var layer = 0; layer < 3; layer += 1) {
      var n = 3 + layer;
      for (var i = 0; i < n; i += 1) {
        list.push({
          layer: layer,
          x: rng() * 1000,
          y: rng() * 1200 - 100,
          r: (0.045 + rng() * 0.055) * (95 + layer * 22),
          a: 0.18 + layer * 0.08 + rng() * 0.1,
          sp: (0.006 + layer * 0.008),
          wob: rng() * TAU
        });
      }
    }
    return list;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
