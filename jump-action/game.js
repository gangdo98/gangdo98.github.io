/* 토실이 점프 액션 — 토실이 횡스크롤 플랫포머 (2026-12 개편)
   ─────────────────────────────────────────────
   · 토실이 3종(균형 민트 · 스피드 블루 · 파워 레드) + 난이도(쉬움/보통/어려움)
   · 마리오식 액션: 달리기 가속 대시 점프(잔상) · 쑤그리기 · 아래로 내려가기 ·
     엉덩이 찍기 · 물음표 블록 · 거대 토실이 · 파이어 토실이 · 골인 깃발 높이 보너스
   · 스릴: 움직이는 발판 · 밟으면 떨어지는 구름 발판 · 스프링 · 가시 · 낮은 장애물 ·
     적 연속 밟기 콤보(2x, 3x…) · 화면 흔들림 · 피버 모드(무적 고속 질주)
   · 아이템 7종 + 보너스 슬롯머신(🎰) + 점프 도감(업적 15종)
   · 스타크래프트식 상단 초상화 HUD · 기존 4자리 방 코드 2인 온라인 레이스 유지
   */
(function () {
  'use strict';

  var A = window.JAArt;
  var SKINS = A.SKINS;

  /* ══════════════════ 도우미 ══════════════════ */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd() { return Math.random(); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function fmtTime(sec) {
    if (!sec && sec !== 0) return '—';
    var s = Math.max(0, sec);
    var m = Math.floor(s / 60);
    var r = s - m * 60;
    return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1);
  }
  function fmtTimeMs(ms) {
    if (!ms && ms !== 0) return '—';
    return fmtTime(ms / 1000);
  }

  /* ══════════════════ 상수 ══════════════════ */
  var RACE_STAGE_N = 3;               /* 둘이 레이스는 3스테이지에서 결승 */
  var THEMES = [
    { name: '햇살 들판', sky: 0 },
    { name: '졸음 구름 숲', sky: 1 },
    { name: '노을 아기방 길', sky: 2 },
    { name: '별빛 밤 들판', sky: 3 }
  ];
  /* 스테이지가 올라갈수록 길고 험해진다 (1~2는 짧게 손에 익히고, 뒤로 갈수록 깊게) */
  function stageLen(i) { return Math.min(9800, 2900 + Math.round(i * 470 + i * i * 16)); }
  function stageTheme(i) { return THEMES[i % THEMES.length]; }
  function stageName(i) {
    var th = stageTheme(i);
    var lap = Math.floor(i / THEMES.length);
    return th.name + (lap ? ' ' + (lap + 1) + '회차' : '');
  }
  function stageTune(i) {
    return {
      enemyMul: 1 + i * 0.115,
      gapMul: 1 + i * 0.038,
      spikeMul: 1 + i * 0.19,
      barMul: 1 + i * 0.15,
      speedMul: 1 + i * 0.05
    };
  }
  var GROUND_Y = 430;
  var GRAV = 2500, FALL_MAX = 1220;
  var BASE_RUN = 268, ACC = 2400, DEC = 2800;
  var JUMP_V = -860, JUMP2_V = -762, JUMP3_V = -718, SPRING_V = -1330;
  var COYOTE = 0.10, JBUF = 0.14;
  var POLE_H = 212;
  var MAX_HEARTS = 6;
  var DASH_MAX = 1;

  var SKIN_TUNE = {
    mint: { run: 1.00, jump: 1.00, stomp: 1.00, hearts: 0 },
    blue: { run: 1.15, jump: 0.975, stomp: 0.95, hearts: 0 },
    red: { run: 0.94, jump: 1.03, stomp: 1.30, hearts: 1 }
  };

  var DIFFS = {
    easy: { id: 'easy', name: '쉬움', hearts: 5, gap: 0.74, enemies: 0.66, speed: 0.84, spike: 0.45, bar: 0.5, luck: 1.25 },
    normal: { id: 'normal', name: '보통', hearts: 3, gap: 1.00, enemies: 1.00, speed: 1.00, spike: 1.00, bar: 1.0, luck: 1.00 },
    hard: { id: 'hard', name: '어려움', hearts: 2, gap: 1.18, enemies: 1.34, speed: 1.18, spike: 1.45, bar: 1.4, luck: 0.85 }
  };

  var ACHV = [
    { id: 'first', emoji: '🐣', name: '첫 폴짝', desc: '스테이지 1 도착' },
    { id: 's2', emoji: '☁️', name: '구름 숲 통과', desc: '스테이지 2 도착' },
    { id: 's3', emoji: '🏡', name: '아기방 도착', desc: '스테이지 3 완주' },
    { id: 's5', emoji: '🌙', name: '밤 들판', desc: '스테이지 5 도착' },
    { id: 's10', emoji: '🏔️', name: '등반가', desc: '스테이지 10 도착' },
    { id: 'combo3', emoji: '👟', name: '3연속 밟기', desc: '한 번의 점프로 적 3마리 밟기' },
    { id: 'combo5', emoji: '🔥', name: '5연속 밟기', desc: '한 번의 점프로 적 5마리 밟기' },
    { id: 'jelly100', emoji: '🍓', name: '별젤리 100개', desc: '별젤리 100개 모으기' },
    { id: 'jelly500', emoji: '🍓', name: '별젤리 500개', desc: '별젤리 500개 모으기' },
    { id: 'pound10', emoji: '💥', name: '찍기 달인', desc: '엉덩이 찍기 10번' },
    { id: 'spring20', emoji: '🌱', name: '스프링 친구', desc: '스프링 20번' },
    { id: 'fever', emoji: '⚡', name: '피버 모드', desc: '피버 모드 한 번 발동' },
    { id: 'star', emoji: '⭐', name: '무적 별', desc: '무적 별 먹기' },
    { id: 'dash', emoji: '💨', name: '대시 점프', desc: '가속을 끝까지 채우고 점프' },
    { id: 'jackpot', emoji: '🎰', name: '슬롯 잭팟', desc: '슬롯에서 같은 그림 3개' },
    { id: 'race', emoji: '💞', name: '첫 레이스 완주', desc: '둘이 레이스에서 완주' },
    { id: 'nodmg', emoji: '🛡️', name: '무피해 클리어', desc: '하트를 잃지 않고 한 스테이지 클리어' }
  ];

  var SLOT_SYMBOLS = ['🛡️', '⭐', '🧲', '🍓', '🔥', '❤️'];
  var SLOT_WEIGHT = [18, 10, 20, 30, 14, 8];

  /* ══════════════════ 화면 ══════════════════ */
  var CV = $('#game');
  var CTX = CV ? CV.getContext('2d') : null;
  var CW = 0, CH = 0, DPR = 1, K = 1;
  var V = { w: 800, h: 430 };
  var cam = { x: 0, y: 0 };
  var SKY_GRAD = null, SKY_KEY = '';

  /* ══════════════════ 저장 ══════════════════ */
  var STORE = 'ja.save.v1';
  var SAVE = {
    sound: true, best: 0, bestTime: 0, clears: [0, 0, 0], maxStage: 1,
    skin: 'mint', diff: 'normal', achv: {}, totalJelly: 0, pounds: 0, springs: 0, fevers: 0
  };
  function loadLocal() {
    try {
      var raw = localStorage.getItem(STORE);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o) return;
      if (typeof o.sound === 'boolean') SAVE.sound = o.sound;
      if (typeof o.best === 'number') SAVE.best = o.best;
      if (typeof o.bestTime === 'number') SAVE.bestTime = o.bestTime;
      if (o.clears && o.clears.length) {
        for (var i = 0; i < 3; i += 1) SAVE.clears[i] = Math.max(0, Number(o.clears[i]) || 0);
      }
      if (typeof o.maxStage === 'number') SAVE.maxStage = Math.max(1, Math.round(o.maxStage));
      if (o.skin && SKINS[o.skin]) SAVE.skin = o.skin;
      if (o.diff && DIFFS[o.diff]) SAVE.diff = o.diff;
      if (o.achv && typeof o.achv === 'object') SAVE.achv = o.achv;
      if (typeof o.totalJelly === 'number') SAVE.totalJelly = o.totalJelly;
      if (typeof o.pounds === 'number') SAVE.pounds = o.pounds;
      if (typeof o.springs === 'number') SAVE.springs = o.springs;
      if (typeof o.fevers === 'number') SAVE.fevers = o.fevers;
    } catch (e) { }
  }
  var cloudSaveTimer = null;
  function writeSave() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        sound: SAVE.sound, best: SAVE.best, bestTime: SAVE.bestTime, clears: SAVE.clears,
        maxStage: SAVE.maxStage,
        skin: SAVE.skin, diff: SAVE.diff, achv: SAVE.achv, totalJelly: SAVE.totalJelly,
        pounds: SAVE.pounds, springs: SAVE.springs, fevers: SAVE.fevers
      }));
    } catch (e) { }
    if (cloudSaveTimer) clearTimeout(cloudSaveTimer);
    cloudSaveTimer = setTimeout(function () {
      if (window.JANet) window.JANet.saveSave({ best: SAVE.best, bestTime: SAVE.bestTime, clears: SAVE.clears });
    }, 900);
  }

  /* ══════════════════ 소리 ══════════════════ */
  var audio = null;
  function ac() {
    if (audio) return audio;
    try {
      var ACx = window.AudioContext || window.webkitAudioContext;
      if (!ACx) return null;
      audio = new ACx();
    } catch (e) { audio = null; }
    return audio;
  }
  function tone(type, f0, f1, dur, vol, delay) {
    if (!SAVE.sound) return;
    var a = ac();
    if (!a) return;
    try {
      if (a.state === 'suspended') a.resume();
      var t0 = a.currentTime + (delay || 0);
      var o = a.createOscillator();
      var g = a.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(Math.max(20, f0), t0);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, vol || 0.1), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(a.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.03);
    } catch (e) { }
  }
  var SFX = {
    jump: function (n) {
      tone('sine', n > 1 ? 560 : 430, n > 1 ? 860 : 640, 0.13, 0.14);
    },
    coin: function () {
      tone('triangle', 980, 1320, 0.10, 0.13);
      tone('triangle', 1480, 1620, 0.09, 0.08, 0.07);
    },
    stomp: function () { tone('square', 330, 120, 0.14, 0.10); },
    pound: function () {
      tone('square', 220, 60, 0.22, 0.15);
      tone('sine', 120, 48, 0.26, 0.12);
    },
    spring: function () {
      tone('sine', 420, 1180, 0.20, 0.13);
      tone('triangle', 800, 1500, 0.14, 0.07, 0.05);
    },
    heart: function () {
      tone('sine', 660, 990, 0.16, 0.14);
      tone('sine', 990, 1320, 0.14, 0.09, 0.10);
    },
    item: function () {
      tone('triangle', 700, 1050, 0.10, 0.12);
      tone('triangle', 1050, 1400, 0.12, 0.10, 0.08);
    },
    power: function () {
      tone('square', 400, 700, 0.10, 0.10);
      tone('square', 700, 1100, 0.14, 0.10, 0.10);
    },
    fire: function () { tone('sawtooth', 760, 300, 0.12, 0.09); },
    hurt: function () { tone('sawtooth', 380, 110, 0.26, 0.12); },
    breakBrick: function () {
      tone('square', 260, 90, 0.16, 0.12);
      tone('square', 480, 160, 0.10, 0.07, 0.03);
    },
    clear: function () {
      tone('sine', 660, 660, 0.12, 0.13);
      tone('sine', 880, 880, 0.12, 0.13, 0.12);
      tone('sine', 1100, 1320, 0.24, 0.13, 0.24);
    },
    fever: function () {
      [0, 1, 2, 3].forEach(function (i) { tone('square', 440 + i * 180, 660 + i * 200, 0.12, 0.09, i * 0.07); });
    },
    slot: function () { tone('triangle', 720, 780, 0.06, 0.07); },
    slotStop: function () { tone('square', 300, 160, 0.10, 0.11); },
    achv: function () {
      tone('sine', 880, 880, 0.10, 0.12);
      tone('sine', 1180, 1180, 0.10, 0.12, 0.10);
      tone('sine', 1480, 1760, 0.18, 0.12, 0.20);
    },
    ui: function () { tone('sine', 520, 620, 0.06, 0.08); },
    fall: function () { tone('sine', 520, 140, 0.32, 0.11); }
  };

  /* ══════════════════ 무대 만들기 ══════════════════ */
  function mulberry(a) {
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pickItem(r, luck) {
    /* 물음표 블록에서 나오는 것 — 무작위지만 씨앗으로 고정 */
    var roll = r() / (luck || 1);
    if (roll < 0.30) return 'jelly';       /* 별젤리 하나 */
    if (roll < 0.44) return 'mushroom';
    if (roll < 0.56) return 'fire';
    if (roll < 0.66) return 'wings';
    if (roll < 0.76) return 'shield';
    if (roll < 0.85) return 'heart';
    if (roll < 0.93) return 'fever';
    if (roll < 0.97) return 'magnet';
    return 'star';
  }

  function buildStage(seed, stage, diffId) {
    var D = DIFFS[diffId] || DIFFS.normal;
    var tune = stageTune(stage);
    var theme = stageTheme(stage);
    var r = mulberry((seed | 0) + (stage + 1) * 7919);
    var len = stageLen(stage);
    var st = {
      stage: stage, len: len, diff: D.id, tune: tune, sky: theme.sky,
      movingSpd: tune.speedMul,
      solids: [], blocks: [], enemies: [], coins: [], items: [],
      spikes: [], springs: [], clouds: [], flowers: [],
      flagX: len - 250, poleH: POLE_H, time: 0
    };
    var segs = [];
    var x = 0, guard = 0;

    /* ── 땅 조각 + 웅덩이 ── */
    while (x < len && guard < 90) {
      guard += 1;
      var w = (segs.length === 0 ? 580 : 290 + r() * 430);
      if (x + w > len) w = len - x;
      segs.push({ x0: x, x1: Math.min(len, x + w) });
      if (x + w >= len) break;
      var g1 = (64 + Math.min(58, stage * 7)) * D.gap * tune.gapMul;
      var g2 = (100 + Math.min(84, stage * 10)) * D.gap * tune.gapMul;
      x = x + w + g1 + r() * Math.max(6, g2 - g1);
    }
    if (!segs.length) segs.push({ x0: 0, x1: len });
    var lastSeg = segs[segs.length - 1];
    if (lastSeg.x1 < len) lastSeg.x1 = len;

    segs.forEach(function (s) {
      st.solids.push({ x: s.x0, y: GROUND_Y, w: s.x1 - s.x0, h: 300, kind: 'ground', oneWay: false });
      for (var fx = s.x0 + 24; fx < s.x1 - 18; fx += 44 + r() * 54) {
        st.flowers.push({ x: fx, kind: Math.floor(r() * 3), s: 0.8 + r() * 0.55 });
      }
    });

    /* ── 웅덩이 건너기: 움직이는 발판 / 구름 발판 ── */
    for (var i = 1; i < segs.length; i += 1) {
      var gap = segs[i].x0 - segs[i - 1].x1;
      if (gap <= 24) continue;
      var midX = segs[i - 1].x1 + gap / 2;
      if (gap > 176 && st.solids.length < 200) {
        /* 좌우로 오가는 발판 */
        var amp = Math.min(gap * 0.36, 92);
        st.solids.push({
          x: Math.round(midX - 44), y: GROUND_Y - (74 + r() * 34), w: 88, h: 15,
          kind: 'move', oneWay: true, axis: 'x', baseX: Math.round(midX - 44), baseY: 0,
          amp: Math.round(amp), spd: (0.85 + r() * 0.5) * tune.speedMul, phase: r() * Math.PI * 2
        });
        st.solids[st.solids.length - 1].baseY = st.solids[st.solids.length - 1].y;
      } else if (gap > 96) {
        /* 밟으면 잠시 뒤 사라지는 구름 발판 */
        st.solids.push({
          x: Math.round(midX - 40), y: GROUND_Y - (60 + r() * 26), w: 80, h: 14,
          kind: 'cloud', oneWay: true, fall: 0, gone: false, respawn: 0
        });
      } else {
        st.solids.push({
          x: Math.round(midX - 38), y: GROUND_Y - 62, w: 76, h: 14,
          kind: 'plat', oneWay: true
        });
      }
      /* 웅덩이 위 별젤리 아치 */
      for (var k = 0; k < 4; k += 1) {
        var t2 = k / 3;
        st.coins.push({
          x: segs[i - 1].x1 + gap * t2,
          y: GROUND_Y - 66 - Math.sin(t2 * Math.PI) * 58,
          on: true, t: r() * 2, mag: 0
        });
      }
    }

    /* ── 떠 있는 발판 ── */
    var px = 560;
    while (px < len - 460) {
      var py = GROUND_Y - (88 + r() * 82);
      var pw = 92 + r() * 82;
      st.solids.push({ x: Math.round(px), y: Math.round(py), w: Math.round(pw), h: 15, kind: 'plat', oneWay: true });
      var cn = 2 + (r() < 0.5 ? 1 : 0);
      for (var c = 0; c < cn; c += 1) {
        st.coins.push({ x: px + 26 + c * 30, y: py - 32, on: true, t: r() * 2, mag: 0 });
      }
      px += 300 + r() * 210;
    }

    /* ── 위아래로 오가는 발판 (2·3 스테이지) ── */
    if (stage >= 1) {
      var vx = 900;
      while (vx < len - 700) {
        var vy = GROUND_Y - 150;
        st.solids.push({
          x: Math.round(vx), y: Math.round(vy), w: 84, h: 15, kind: 'move', oneWay: true,
          axis: 'y', baseX: Math.round(vx), baseY: Math.round(vy),
          amp: 46 + Math.round(r() * 34), spd: (0.7 + r() * 0.5) * tune.speedMul, phase: r() * Math.PI * 2
        });
        st.coins.push({ x: vx + 42, y: vy - 40, on: true, t: r() * 2, mag: 0 });
        vx += 620 + r() * 320;
      }
    }

    /* ── 움직이는 발판·구름 발판은 매 스테이지에 최소 하나씩 ── */
    var hasMove = false, hasCloud = false;
    for (var hi = 0; hi < st.solids.length; hi += 1) {
      if (st.solids[hi].kind === 'move') hasMove = true;
      if (st.solids[hi].kind === 'cloud') hasCloud = true;
    }
    if (!hasMove) {
      st.solids.push({
        x: 780, y: GROUND_Y - 124, w: 88, h: 15, kind: 'move', oneWay: true,
        axis: 'x', baseX: 780, baseY: GROUND_Y - 124, amp: 66, spd: 1.0 * tune.speedMul, phase: 0
      });
    }
    if (!hasCloud) {
      st.solids.push({
        x: Math.round(len * 0.45), y: GROUND_Y - 104, w: 80, h: 14,
        kind: 'cloud', oneWay: true, fall: 0, gone: false
      });
    }

    /* ── 물음표·벽돌 블록 ── */
    var bx = 620;
    while (bx < len - 560) {
      var inside = null;
      for (var s2 = 0; s2 < segs.length; s2 += 1) {
        if (bx > segs[s2].x0 + 60 && bx + 140 < segs[s2].x1 - 60) { inside = segs[s2]; break; }
      }
      if (inside) {
        var by = GROUND_Y - 134;
        var cnt = 3 + Math.floor(r() * 3);
        var qAt = Math.floor(r() * cnt);
        var q2At = (r() < 0.55) ? ((qAt + 2) % cnt) : -1;
        for (var b = 0; b < cnt; b += 1) {
          var isQ = (b === qAt || b === q2At);
          st.blocks.push({
            x: Math.round(bx + b * 36), y: by, w: 34, h: 34,
            kind: isQ ? 'q' : (r() < 0.2 ? 'crate' : 'brick'),
            hit: 0, item: isQ ? pickItem(r, D.luck) : null, broken: false
          });
        }
        bx += cnt * 36 + 250 + r() * 220;
      } else {
        bx += 110;
      }
    }

    /* ── 스프링 (최소 하나는 반드시) ── */
    var spN = Math.max(1, stage === 0 ? 2 : (stage === 1 ? 3 : 4));
    var springTries = 0;
    while (st.springs.length < spN && springTries < 12) {
      springTries += 1;
      var sg = segs[1 + Math.floor(r() * Math.max(1, segs.length - 1))] || segs[0];
      if (!sg || sg.x1 - sg.x0 < 180) continue;
      var sx = sg.x0 + 90 + r() * Math.max(1, sg.x1 - sg.x0 - 200);
      if (sx > st.flagX - 180) continue;
      var near = false;
      for (var q = 0; q < st.springs.length; q += 1) if (Math.abs(st.springs[q].x - sx) < 120) near = true;
      if (near) continue;
      st.springs.push({ x: Math.round(sx), y: GROUND_Y, w: 46, press: 0 });
    }
    if (!st.springs.length) st.springs.push({ x: Math.round(st.flagX * 0.5), y: GROUND_Y, w: 46, press: 0 });

    /* ── 가시 함정 ── */
    var spikeN = Math.round((stage === 0 ? 1 : (2 + stage * 0.8)) * D.spike * tune.spikeMul);
    for (var spk = 0; spk < spikeN; spk += 1) {
      var ss = segs[1 + Math.floor(r() * Math.max(1, segs.length - 2))] || segs[0];
      if (!ss || ss.x1 - ss.x0 < 260) continue;
      var spx = ss.x0 + 90 + r() * (ss.x1 - ss.x0 - 220);
      if (spx > st.flagX - 300) continue;
      st.spikes.push({ x: Math.round(spx), y: GROUND_Y, w: Math.round(28 + r() * 30), h: 20 });
    }

    /* ── 숙여서 지나는 낮은 장애물 (2·3 스테이지) ── */
    if (stage >= 1) {
      var barN = Math.round((1 + stage * 0.55) * D.bar * tune.barMul);
      for (var ba = 0; ba < barN; ba += 1) {
        var bs = segs[1 + Math.floor(r() * Math.max(1, segs.length - 2))] || segs[0];
        if (!bs || bs.x1 - bs.x0 < 320) continue;
        var barX = bs.x0 + 120 + r() * (bs.x1 - bs.x0 - 260);
        if (barX > st.flagX - 320) continue;
        st.solids.push({
          x: Math.round(barX), y: GROUND_Y - 104, w: Math.round(58 + r() * 26), h: 70,
          kind: 'bar', oneWay: false
        });
        st.coins.push({ x: Math.round(barX + 40), y: GROUND_Y - 30, on: true, t: r() * 2, mag: 0 });
      }
    }

    /* ── 적 ── */
    var en = Math.round((7 + stage * 1.6) * D.enemies * tune.enemyMul);
    var madeEnemies = 0, enemyTries = 0;
    while (madeEnemies < en && enemyTries < en * 4) {
      enemyTries += 1;
      var seg = segs[1 + Math.floor(r() * Math.max(1, segs.length - 1))] || segs[0];
      if (!seg) continue;
      var span = Math.max(50, seg.x1 - seg.x0 - 220);
      var ex = Math.round(seg.x0 + 110 + r() * span);
      if (ex > st.flagX - 200 || ex < 320) continue;
      var roll = r();
      var themeIdx = stage % THEMES.length;
      var type = 'munch';
      if (roll < (themeIdx === 0 ? 0.46 : 0.34)) type = 'cloud';
      else if (roll < 0.50 + (stage >= 1 ? 0.13 * D.spike : 0)) type = 'spiky';
      var dup = false;
      for (var de = 0; de < st.enemies.length; de += 1) {
        if (Math.abs(st.enemies[de].x - ex) < 90) dup = true;
      }
      if (dup) continue;
      st.enemies.push({
        x: ex,
        y: type === 'cloud' ? GROUND_Y - 62 : GROUND_Y - (type === 'spiky' ? 17 : 18),
        w: type === 'cloud' ? 46 : (type === 'spiky' ? 36 : 40),
        h: type === 'cloud' ? 34 : 36,
        type: type,
        homeX: ex, range: (type === 'cloud' ? 48 : 54) + r() * 64,
        dir: r() < 0.5 ? -1 : 1, alive: true, t: r() * 4, bob: 0,
        speed: (type === 'cloud' ? 62 : 54) * D.speed * tune.speedMul, shadowY: GROUND_Y
      });
      madeEnemies += 1;
    }

    /* ── 하늘 구름 (먼 구름·가까운 구름 두 층) ── */
    for (var cl = 0; cl < Math.ceil(len / 110) + 8; cl += 1) {
      st.clouds.push({
        x: cl * 110 + r() * 90,
        y: -30 + r() * 380,
        s: 0.45 + r() * 0.95,
        sp: 0.4 + r() * 0.6,
        far: r() < 0.55
      });
    }

    /* ── 떠 있는 섬·새 (빈 하늘을 채우는 장식) ── */
    st.islands = [];
    st.birds = [];
    for (var isl = 0; isl < Math.ceil(len / 420) + 2; isl += 1) {
      st.islands.push({
        x: isl * 420 + r() * 260,
        y: 90 + r() * 170,
        s: 0.6 + r() * 0.7
      });
    }
    for (var bd = 0; bd < Math.ceil(len / 230) + 3; bd += 1) {
      st.birds.push({ x: bd * 230 + r() * 140, y: 30 + r() * 260, s: 0.6 + r() * 0.7, ph: r() * 6 });
    }

    /* ── 처음부터 떠 있는 아이템 몇 개 ── */
    var freeKinds = stage === 0 ? ['magnet', 'shield'] : (stage % 2 === 1 ? ['star', 'heart'] : ['mushroom', 'fire']);
    for (var f = 0; f < freeKinds.length; f += 1) {
      st.items.push({
        kind: freeKinds[f], x: 1250 + f * (len - 1900) * 0.55 + r() * 120,
        y: GROUND_Y - 190, vx: 0, vy: 0, pop: 0, t: r() * 3
      });
    }

    return st;
  }

  /* ══════════════════ 상태 ══════════════════ */
  var ST = buildStage(1, 0, 'normal');
  var P = null;
  var G = {
    running: false, paused: false, over: false, clearing: false, finished: false,
    stage: 0, seed: 1, score: 0, coins: 0, time: 0, stageTime: 0, finishTime: 0,
    deaths: 0, shake: 0, sentAt: 0, lastFrame: 0, online: null, room: null, partner: null,
    lastStartAt: 0, partnerPrev: null, penalty: 0, raceStart: 0, hadPartner: false,
    partnerDone: false, skin: 'mint', diff: 'normal', maxHearts: 3,
    combo: 0, bestCombo: 0, feverReady: false, slotHold: 0,
    stats: null, noDamage: true, slotOpen: false, slotCb: null
  };
  var IN = { left: false, right: false, jump: false, down: false, axis: 0, axisMag: 0 };
  var parts = [], pops = [], ghosts = [], shots = [];

  function baseHearts() {
    return DIFFS[G.diff].hearts + (SKIN_TUNE[G.skin] || SKIN_TUNE.mint).hearts;
  }

  function bodySize(p) {
    var big = p && (p.power === 'big' || p.power === 'fire');
    var w = big ? 37 : 30;
    var h = big ? 52 : 42;
    if (p && p.crouch && p.grounded) { w = w * 1.10; h = h * 0.64; }
    return { w: w, h: h };
  }

  function newPlayer(x, y, carry) {
    var sz = bodySize({ power: carry && carry.power, crouch: false, grounded: true });
    var p = {
      x: x, y: y, vx: 0, vy: 0, face: 1, grounded: true, coyote: 0, jumpBuf: 0, dropT: 0,
      jumpsLeft: 2, maxJumps: 2, hearts: (carry && carry.hearts) || baseHearts(),
      inv: 0, walk: 0, prevY: y, w: sz.w, h: sz.h,
      power: (carry && carry.power) || 'small',
      crouch: false, pound: false, ride: null,
      star: (carry && carry.star) || 0, feverT: 0, magnet: (carry && carry.magnet) || 0, wings: (carry && carry.wings) || 0,
      shield: (carry && carry.shield) || 0,
      fever: (carry && carry.fever) || 0, dash: 0, fireCd: 0, hurtT: 0,
      checkpoint: { x: x, y: y }
    };
    return p;
  }

  /* ══════════════════ 시작·스테이지 ══════════════════ */
  function loadStage(idx, noBanner, keepPlayer) {
    G.stage = Math.max(0, Math.round(idx) || 0);
    ST = buildStage(G.seed, G.stage, G.diff);
    var carry = null;
    if (keepPlayer && P) {
      carry = {
        hearts: P.hearts, power: P.power, shield: P.shield, fever: P.fever,
        star: P.star, magnet: P.magnet, wings: P.wings
      };
    }
    P = newPlayer(70, GROUND_Y, carry);
    parts = [];
    pops = [];
    ghosts = [];
    shots = [];
    G.clearing = false;
    G.combo = 0;
    G.stageTime = G.time;
    G.noDamage = true;
    cam.x = 0;
    cam.y = GROUND_Y - V.h * 0.72;
    var hs = $('#hudStage');
    if (hs) hs.textContent = (G.stage + 1);
    var pn = $('#partner');
    if (pn) pn.hidden = !G.online;
    if (!noBanner) banner((G.stage + 1) + ' 스테이지\n' + stageName(G.stage));
    updateHud(true);
  }

  function beginRun(seed, stageIdx, online) {
    ac();
    G.seed = seed || 1;
    G.online = online || null;
    G.running = true;
    G.paused = false;
    G.over = false;
    G.finished = false;
    G.clearing = false;
    G.slotOpen = false;
    G.score = 0;
    G.coins = 0;
    G.time = 0;
    G.deaths = 0;
    G.finishTime = 0;
    G.penalty = 0;
    G.raceStart = performance.now();
    G.partnerDone = false;
    G.partnerPrev = null;
    G.hadPartner = false;
    G.bestCombo = 0;
    G.maxHearts = baseHearts();
    G.stats = { jellies: 0, stomps: 0, pounds: 0, springs: 0, items: 0, blocks: 0 };
    hideSheets();
    var sp = $('#splash');
    if (sp) sp.classList.remove('is-on');
    var hud = $('#hud');
    if (hud) hud.hidden = false;
    var pad = $('#pad');
    if (pad) pad.hidden = false;
    var res = $('#result');
    if (res) res.hidden = true;
    var pa = $('#pause');
    if (pa) pa.hidden = true;
    var pn = $('#partner');
    if (pn) pn.hidden = !G.online;
    var hint = $('#hint');
    if (hint) {
      hint.classList.remove('is-off');
      hint.textContent = G.online
        ? '상대와 같은 들판! 먼저 깃발에 닿으면 우승'
        : (isTouch() ? '조이스틱을 밀어 달려요 · 점프는 두 번, 아래로 찍기!' : '← → 달리기 · 스페이스 점프 · ↓ 쑤그리기/찍기');
      setTimeout(function () { if (hint) hint.classList.add('is-off'); }, 4600);
    }
    loadStage(Number(stageIdx) || 0, true);
    banner((G.stage + 1) + ' 스테이지\n' + stageName(G.stage));
    if (G.online) sendState(true);
    requestFrame();
  }

  function isTouch() {
    return ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  }

  /* ══════════════════ 입력 ══════════════════ */
  function pressJump() {
    if (!G.running || G.paused || G.over || G.clearing) return;
    if (P) P.jumpBuf = JBUF;
    IN.jump = true;
  }
  function releaseJump() { IN.jump = false; }

  function pressDown() {
    IN.down = true;
    if (!G.running || G.paused || G.over || G.clearing || !P) return;
    if (!P.grounded && !P.pound) groundPound();
  }
  function releaseDown() { IN.down = false; }

  function groundPound() {
    var p = P;
    if (!p || p.pound) return;
    p.pound = true;
    p.vy = Math.max(p.vy, 980);
    p.vx *= 0.3;
    p.crouch = false;
    ring(p.x, p.y - p.h * 0.5);
    SFX.pound();
  }

  function bindKeys() {
    document.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { IN.left = true; e.preventDefault(); return; }
      if (k === 'ArrowRight' || k === 'd' || k === 'D') { IN.right = true; e.preventDefault(); return; }
      if (k === 'ArrowDown' || k === 's' || k === 'S') {
        if (!IN.down) pressDown();
        e.preventDefault();
        return;
      }
      if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'z' || k === 'Z') {
        if (!IN.jump) pressJump();
        e.preventDefault();
        return;
      }
      if (k === 'f' || k === 'F') { shootFire(); return; }
      if (k === 'r' || k === 'R') { tryFever(); return; }
      if (k === 'Escape' || k === 'p' || k === 'P') { togglePause(); }
    });
    document.addEventListener('keyup', function (e) {
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') IN.left = false;
      if (k === 'ArrowRight' || k === 'd' || k === 'D') IN.right = false;
      if (k === 'ArrowDown' || k === 's' || k === 'S') releaseDown();
      if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'z' || k === 'Z') releaseJump();
    });
    window.addEventListener('blur', function () {
      IN.left = false; IN.right = false; IN.down = false; IN.axis = 0; IN.axisMag = 0; releaseJump();
      var st = $('#stick');
      if (st) st.classList.remove('is-active', 'is-push');
      var kn = $('#stickKnob');
      if (kn) kn.style.transform = 'translate(0px,0px)';
    });
  }

  /* 손가락 조작 — 포인터가 어느 버튼 위에 있는지 매번 계산해 미끄러져도 이어짐 */
  function bindPad() {
    var pad = $('#pad');
    if (!pad) return;
    var held = {};
    var btns = { jump: $('#btnJump'), down: $('#btnDown') };

    function actAt(x, y) {
      var acts = ['down', 'jump'];
      for (var i = 0; i < acts.length; i += 1) {
        var el = btns[acts[i]];
        if (!el) continue;
        var r = el.getBoundingClientRect();
        if (r.width === 0) continue;
        if (x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8) return acts[i];
      }
      return null;
    }
    function apply() {
      var jump = false, down = false;
      Object.keys(held).forEach(function (id) {
        var a = held[id];
        if (a === 'jump') jump = true;
        if (a === 'down') down = true;
      });
      if (jump && !IN.jump) pressJump();
      if (!jump) releaseJump();
      if (down && !IN.down) pressDown();
      if (!down) releaseDown();
      Object.keys(btns).forEach(function (k) {
        if (btns[k]) btns[k].classList.toggle('is-down',
          (k === 'jump' && jump) || (k === 'down' && down));
      });
    }
    pad.addEventListener('pointerdown', function (e) {
      var a = actAt(e.clientX, e.clientY);
      if (!a) return;
      held[e.pointerId] = a;
      try { pad.setPointerCapture(e.pointerId); } catch (err) { }
      apply();
      e.preventDefault();
    });
    pad.addEventListener('pointermove', function (e) {
      if (!held[e.pointerId]) return;
      var a = actAt(e.clientX, e.clientY);
      if (a && a !== held[e.pointerId]) { held[e.pointerId] = a; apply(); }
      else if (!a) { delete held[e.pointerId]; apply(); }
      e.preventDefault();
    });
    function up(e) {
      if (!held[e.pointerId]) return;
      delete held[e.pointerId];
      apply();
    }
    pad.addEventListener('pointerup', up);
    pad.addEventListener('pointercancel', up);
    pad.addEventListener('pointerleave', function (e) {
      if (held[e.pointerId] && e.pointerType === 'mouse') { delete held[e.pointerId]; apply(); }
    });
    pad.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  /* 가상 조이스틱 — 좌우로 밀면 그만큼 빨리 달리고, 끝까지 밀면 대시가 붙는다.
     아래로 강하게 내리면 숙이기(땅) / 엉덩이 찍기(공중). */
  function bindStick() {
    var stick = $('#stick');
    if (!stick) return;
    var knob = $('#stickKnob');
    var pid = null, cx = 0, cy = 0, R = 44, downOn = false;

    function geom() {
      var r = stick.getBoundingClientRect();
      cx = r.left + r.width / 2;
      cy = r.top + r.height / 2;
      R = Math.max(26, r.width * 0.36);
    }
    function setKnob(dx, dy) {
      if (knob) knob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
    }
    function reset() {
      setKnob(0, 0);
      IN.axis = 0;
      IN.axisMag = 0;
      stick.classList.remove('is-active', 'is-push');
      if (downOn) { downOn = false; releaseDown(); }
    }
    function apply(x, y) {
      var dx = x - cx, dy = y - cy;
      var len = Math.sqrt(dx * dx + dy * dy);
      var maxPx = R * 1.15;
      if (len > maxPx && len > 0) { dx = dx / len * maxPx; dy = dy / len * maxPx; }
      var nx = dx / R, ny = dy / R;
      var mag = Math.min(1, Math.max(0, (Math.abs(nx) - 0.14) / 0.86));   /* 살짝 밀면 아주 천천히 */
      IN.axis = nx < 0 ? -mag : mag;
      IN.axisMag = mag;
      stick.classList.toggle('is-push', mag > 0.82);
      /* 아래로 강하게 밀면 숙이기·찍기 (오른쪽 숙이기 버튼과 같은 동작) */
      var wantDown = ny > 0.55 && Math.abs(nx) < 0.75;
      if (wantDown && !downOn) { downOn = true; pressDown(); }
      else if (!wantDown && downOn) { downOn = false; releaseDown(); }
      setKnob(dx, dy);
    }
    stick.addEventListener('pointerdown', function (e) {
      if (pid !== null) return;
      pid = e.pointerId;
      geom();
      try { stick.setPointerCapture(pid); } catch (err) { }
      stick.classList.add('is-active');
      apply(e.clientX, e.clientY);
      e.preventDefault();
    });
    stick.addEventListener('pointermove', function (e) {
      if (e.pointerId !== pid) return;
      apply(e.clientX, e.clientY);
      e.preventDefault();
    });
    function end(e) {
      if (e.pointerId !== pid) return;
      pid = null;
      reset();
      e.preventDefault();
    }
    stick.addEventListener('pointerup', end);
    stick.addEventListener('pointercancel', end);
    stick.addEventListener('lostpointercapture', function (e) {
      if (e.pointerId === pid) { pid = null; reset(); }
    });
    stick.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  /* ══════════════════ 물리 ══════════════════ */
  function jumpNow(n) {
    var p = P;
    if (!p) return;
    var tune = SKIN_TUNE[G.skin] || SKIN_TUNE.mint;
    var boost = 1 + p.dash * 0.15;              /* 대시 점프 — 더 높이 */
    if (n === 1) {
      p.vy = JUMP_V * tune.jump * boost;
      p.jumpsLeft = p.maxJumps - 1;
      p.coyote = 0;
      p.grounded = false;
      p.pound = false;
      puff(p.x, p.y, 4);
      SFX.jump(1);
    } else if (n === 2) {
      p.vy = JUMP2_V * tune.jump * boost;
      p.jumpsLeft = Math.max(0, p.jumpsLeft - 1);
      ring(p.x, p.y - p.h * 0.6);
      SFX.jump(2);
    } else {
      p.vy = JUMP3_V * tune.jump * boost;
      p.jumpsLeft = 0;
      ring(p.x, p.y - p.h * 0.6);
      SFX.jump(3);
    }
    if (p.dash > 0.72) unlockAchv('dash');
    p.jumpBuf = 0;
  }

  function land(s, wasGrounded) {
    var p = P;
    var vy = p.vy;
    p.y = s.y;
    p.vy = 0;
    p.grounded = true;
    p.jumpsLeft = p.maxJumps;
    p.coyote = COYOTE;
    p.ride = s;
    if (!wasGrounded && vy > 260) puff(p.x, s.y, 3);
    if (p.pound) landPound(s);
    if (s.kind === 'ground' && p.x < s.x + s.w - 44 && p.x > p.checkpoint.x) {
      p.checkpoint = { x: p.x, y: s.y };
    }
    if (G.combo > 1) G.combo = 0;
  }

  function landPound(s) {
    var p = P;
    p.pound = false;
    G.shake = 10;
    SFX.pound();
    burst(p.x, p.y, 'rgba(255,235,190,.95)', 12);
    puff(p.x, p.y, 6);
    if (G.stats) G.stats.pounds += 1;
    SAVE.pounds += 1;
    if (SAVE.pounds >= 10) unlockAchv('pound10');
    writeSave();
    /* 발밑 적 처치 */
    for (var i = 0; i < ST.enemies.length; i += 1) {
      var e = ST.enemies[i];
      if (!e.alive) continue;
      if (Math.abs(e.x - p.x) < 84 && Math.abs((e.y + (e.bob || 0)) - p.y) < 70) killEnemy(e, 'pound');
    }
    /* 발밑 블록 부수기 */
    for (var b = 0; b < ST.blocks.length; b += 1) {
      var bl = ST.blocks[b];
      if (bl.broken) continue;
      if (bl.x + bl.w > p.x - 26 && bl.x < p.x + 26 && Math.abs(bl.y + bl.h - p.y) < 16) {
        if (bl.kind === 'brick' || bl.kind === 'crate' || bl.kind === 'q') breakBlock(bl);
      }
    }
    /* 구름 발판이면 흔들림 */
    if (s && s.kind === 'cloud' && s.fall === 0) s.fall = 0.5;
  }

  function moveX(dt) {
    var p = P;
    p.x += p.vx * dt;
    var left = p.x - p.w / 2, right = p.x + p.w / 2, top = p.y - p.h, bottom = p.y;
    var i, s;
    for (i = 0; i < ST.solids.length; i += 1) {
      s = ST.solids[i];
      if (s.oneWay) continue;
      if (right <= s.x || left >= s.x + s.w || bottom <= s.y + 1 || top >= s.y + s.h) continue;
      if (p.vx > 0) p.x = s.x - p.w / 2;
      else if (p.vx < 0) p.x = s.x + s.w + p.w / 2;
      p.vx = 0;
      left = p.x - p.w / 2;
      right = p.x + p.w / 2;
    }
    for (i = 0; i < ST.blocks.length; i += 1) {
      s = ST.blocks[i];
      if (s.broken) continue;
      if (right <= s.x || left >= s.x + s.w || bottom <= s.y + 1 || top >= s.y + s.h) continue;
      if (p.vx > 0) p.x = s.x - p.w / 2;
      else if (p.vx < 0) p.x = s.x + s.w + p.w / 2;
      p.vx = 0;
      left = p.x - p.w / 2;
      right = p.x + p.w / 2;
    }
    p.x = clamp(p.x, 18, ST.len - 26);
  }

  function moveY(dt) {
    var p = P;
    var wasGrounded = p.grounded;
    p.vy = Math.min(FALL_MAX, p.vy + GRAV * dt);
    p.y += p.vy * dt;
    p.grounded = false;
    p.ride = null;
    var left = p.x - p.w / 2, right = p.x + p.w / 2;
    var i, s;
    for (i = 0; i < ST.solids.length; i += 1) {
      s = ST.solids[i];
      if (right <= s.x || left >= s.x + s.w) continue;
      if (s.oneWay) {
        if (p.dropT > 0) continue;
        if (p.vy >= 0 && p.prevY <= s.y + 9 && p.y >= s.y && p.y <= s.y + 34) {
          land(s, wasGrounded);
          if (s.kind === 'cloud' && s.fall === 0) s.fall = 0.5;
        }
        continue;
      }
      if (p.y <= s.y || p.y - p.h >= s.y + s.h) continue;
      if (p.vy > 0) {
        land(s, wasGrounded);
      } else if (p.vy < 0) {
        p.y = s.y + s.h + p.h;
        p.vy = 80;
      }
    }
    for (i = 0; i < ST.blocks.length; i += 1) {
      s = ST.blocks[i];
      if (s.broken) continue;
      if (right <= s.x || left >= s.x + s.w) continue;
      if (p.y <= s.y || p.y - p.h >= s.y + s.h) continue;
      if (p.vy > 0) {
        land(s, wasGrounded);
        if (p.pound) { /* 찍기로 블록 위에 */ }
      } else if (p.vy < 0) {
        p.y = s.y + s.h + p.h;
        p.vy = 80;
        bonk(s);
      }
    }
    if (p.y > GROUND_Y + 320) fallOut();
  }

  function bonk(b) {
    var p = P;
    if (b.kind === 'q') {
      b.kind = 'used';
      b.hit = 0.32;
      spawnItem(b, b.item);
      SFX.item();
      sparkle(b.x + b.w / 2, b.y - 6, 6);
      if (G.stats) G.stats.blocks += 1;
    } else if (b.kind === 'brick' || b.kind === 'crate') {
      b.hit = 0.24;
      if (p && (p.pound || p.power !== 'small')) breakBlock(b);
      else { SFX.stomp(); sparkle(b.x + b.w / 2, b.y - 4, 3); }
    }
  }

  function breakBlock(b) {
    b.broken = true;
    G.score += 50;
    if (G.stats) G.stats.blocks += 1;
    burst(b.x + b.w / 2, b.y + b.h / 2, '#E8A978', 10);
    popupAt(b.x + b.w / 2, b.y - 10, '+50', '#B4632A');
    SFX.breakBrick();
    G.shake = Math.max(G.shake, 4);
    if (b.kind === 'q' && b.item) spawnItem(b, b.item);
  }

  function spawnItem(b, kind) {
    if (!kind) kind = 'jelly';
    if (kind === 'jelly') {
      G.coins += 1;
      G.score += 10;
      if (G.stats) G.stats.jellies += 1;
      sparkle(b.x + b.w / 2, b.y - 12, 6);
      popupAt(b.x + b.w / 2, b.y - 22, '+10', '#E0A21B');
      addFever(2);
      return;
    }
    ST.items.push({
      kind: kind, x: b.x + b.w / 2, y: b.y - 6, vx: 0, vy: -230,
      pop: 0.42, t: 0, fromBlock: true
    });
  }

  /* ══════════════════ 업데이트 ══════════════════ */
  function updatePlayer(dt) {
    var p = P;
    if (!p) return;
    var tune = SKIN_TUNE[G.skin] || SKIN_TUNE.mint;
    p.inv = Math.max(0, p.inv - dt);
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.star = Math.max(0, p.star - dt);
    p.feverT = Math.max(0, p.feverT - dt);
    p.magnet = Math.max(0, p.magnet - dt);
    p.wings = Math.max(0, p.wings - dt);
    p.fireCd = Math.max(0, p.fireCd - dt);
    p.coyote = Math.max(0, p.coyote - dt);
    p.jumpBuf = Math.max(0, p.jumpBuf - dt);
    p.dropT = Math.max(0, (p.dropT || 0) - dt);

    var locked = G.clearing || G.finished;
    p.crouch = !!IN.down && p.grounded && !p.pound && !locked;

    var drive = IN.axis || 0;
    if (!drive) drive = (IN.right ? 1 : 0) - (IN.left ? 1 : 0);
    var mag = Math.min(1, Math.abs(drive));
    var dir = drive > 0 ? 1 : (drive < 0 ? -1 : 0);
    var feverBoost = p.feverT > 0 ? 1.5 : 1;
    var dashBoost = 1 + p.dash * 0.34;
    var maxRun = BASE_RUN * tune.run * feverBoost * dashBoost * (p.crouch ? 0.45 : 1);

    if (dir && !locked) {
      rollingDir = dir;
      /* 조이스틱을 밀마큼 속도가 바뀌고, 끝까지 밀면 최고 속도 */
      var target = dir * maxRun * (0.34 + 0.66 * mag);
      var acc = ACC * dt * (p.dash > 0.4 ? 1.12 : 1) * (1 + (1 - mag) * 0.55);
      var dv = target - p.vx;
      p.vx += Math.abs(dv) <= acc ? dv : (dv > 0 ? acc : -acc);
      p.face = dir;
      p.walk += dt * (0.62 + 0.38 * mag);
    } else if (!locked) {
      var d = DEC * dt * (p.grounded ? 1 : 0.42);
      if (Math.abs(p.vx) <= d) p.vx = 0;
      else p.vx -= (p.vx > 0 ? d : -d);
    }
    p.vx = clamp(p.vx, -maxRun, maxRun);

    /* 가속 게이지 — 오래 달리면 붙는다 */
    var speedRatio = Math.abs(p.vx) / (BASE_RUN * tune.run);
    if (p.grounded && Math.abs(p.vx) > BASE_RUN * tune.run * 0.72 && !p.crouch) {
      p.dash = Math.min(DASH_MAX, p.dash + dt * ((IN.axis && mag > 0.88) ? 1.5 : 0.85));
    } else if (!p.grounded) {
      p.dash = Math.max(0, p.dash - dt * 0.12);      /* 공중에서는 천천히 줄어 든다 */
    } else {
      p.dash = Math.max(0, p.dash - dt * 1.7);
    }
    if (p.feverT > 0) p.dash = DASH_MAX;

    /* 점프 버튼을 일찍 떼면 낮게 뛴다 */
    if (!IN.jump && p.vy < -235) p.vy = -235;

    if (p.jumpBuf > 0 && !locked) {
      /* 아래를 누른 채 점프 → 얇은 발판에서 아래로 내려가기 */
      if (IN.down && p.grounded && p.ride && p.ride.oneWay) {
        p.y = p.ride.y + 15;
        p.grounded = false;
        p.ride = null;
        p.vy = 130;
        p.dropT = 0.22;
        p.jumpBuf = 0;
        SFX.ui();
      } else if (p.grounded || p.coyote > 0) {
        jumpNow(1);
      } else if (p.jumpsLeft > 0) {
        jumpNow(p.jumpsLeft >= 2 ? 2 : 3);
      }
    }
    if (p.grounded) p.coyote = COYOTE;

    /* 날개 아이템(3단 점프) */
    p.maxJumps = p.wings > 0 ? 3 : 2;
    if (p.grounded) p.jumpsLeft = p.maxJumps;

    var sz = bodySize(p);
    p.w = sz.w;
    p.h = sz.h;

    p.prevY = p.y;
    moveX(dt);
    moveY(dt);

    /* 달리기 잔상 */
    if (p.dash > 0.5 && Math.abs(p.vx) > 180 && !p.finished) {
      p.ghostT = (p.ghostT || 0) + dt;
      if (p.ghostT > 0.055) {
        p.ghostT = 0;
        ghosts.push({ x: p.x, y: p.y, face: p.face, H: p.h, power: p.power, life: 0.32, max: 0.32, walk: p.walk });
        if (ghosts.length > 18) ghosts.shift();
      }
    }
  }

  var rollingDir = 1;

  function updatePlatforms(dt) {
    var p = P;
    for (var i = 0; i < ST.solids.length; i += 1) {
      var s = ST.solids[i];
      if (s.kind === 'move') {
        s.phase += dt * s.spd;
        var nx = s.baseX, ny = s.baseY;
        if (s.axis === 'x') nx = s.baseX + Math.sin(s.phase) * s.amp;
        else ny = s.baseY + Math.sin(s.phase) * s.amp;
        var dx = nx - s.x, dy = ny - s.y;
        s.x = nx; s.y = ny;
        if (p && p.ride === s) { p.x += dx; p.y += dy; }
      } else if (s.kind === 'cloud') {
        if (s.fall > 0 && !s.gone) {
          s.fall -= dt;
          if (p && p.ride === s) p.y = s.y;
          if (s.fall <= 0) {
            s.gone = true;
            puff(s.x + s.w / 2, s.y, 6);
            if (p && p.ride === s) { p.ride = null; p.grounded = false; }
          }
        }
      }
    }
  }

  function updateEnemies(dt) {
    var i, e, p = P;
    if (!p) return;
    for (i = 0; i < ST.enemies.length; i += 1) {
      e = ST.enemies[i];
      if (!e.alive) continue;
      if (e.x < cam.x - 380 || e.x > cam.x + V.w + 380) continue;
      e.t += dt;
      if (e.type === 'cloud') {
        e.x = e.homeX + Math.sin(e.t * 1.15) * e.range;
        e.bob = Math.sin(e.t * 2.4) * 4;
        e.dir = Math.cos(e.t * 1.15) >= 0 ? 1 : -1;
      } else {
        e.x += e.dir * e.speed * dt;
        if (e.x < e.homeX - e.range) { e.x = e.homeX - e.range; e.dir = 1; }
        if (e.x > e.homeX + e.range) { e.x = e.homeX + e.range; e.dir = -1; }
        e.bob = Math.abs(Math.sin(e.t * 7)) * 3;
      }
      e.shadowY = GROUND_Y;
      var ey = e.y + e.bob;
      var dx = Math.abs(p.x - e.x);
      var dy = Math.abs((p.y - p.h / 2) - ey);
      if (dx < p.w / 2 + e.w / 2 - 7 && dy < p.h / 2 + e.h / 2 - 6) {
        if (p.star > 0 || p.feverT > 0) { killEnemy(e, 'power'); continue; }
        if (e.type === 'spiky') {
          if (p.pound) { killEnemy(e, 'pound'); continue; }
          hurt(e);
          continue;
        }
        if (p.pound) { killEnemy(e, 'pound'); continue; }
        if (p.vy > 40 && p.prevY <= ey + 4) stomp(e);
        else if (p.inv <= 0) hurt(e);
      }
    }
  }

  function killEnemy(e, how) {
    if (!e.alive) return;
    e.alive = false;
    var base = how === 'pound' ? 90 : 70;
    G.score += base;
    burst(e.x, e.y + (e.bob || 0), e.type === 'cloud' ? '#FFFFFF' : (e.type === 'spiky' ? '#FFB0BA' : '#D9C9F8'), 12);
    popupAt(e.x, e.y - 26, '+' + base, how === 'pound' ? '#C2410C' : '#7C3AED');
    SFX.stomp();
    G.shake = Math.max(G.shake, how === 'pound' ? 8 : 4);
  }

  function stomp(e) {
    e.alive = false;
    var tune = SKIN_TUNE[G.skin] || SKIN_TUNE.mint;
    G.combo += 1;
    G.bestCombo = Math.max(G.bestCombo, G.combo);
    var mult = clamp(G.combo, 1, 6);
    var pts = Math.round(60 * mult * tune.stomp);
    G.score += pts;
    if (G.stats) G.stats.stomps += 1;
    addFever(5);
    burst(e.x, e.y + (e.bob || 0), e.type === 'cloud' ? '#FFFFFF' : '#D9C9F8', 11);
    popupAt(e.x, e.y - 26, '+' + pts + (G.combo > 1 ? '  ' + G.combo + 'x' : ''), '#7C3AED');
    if (P) {
      P.vy = -520 - Math.min(90, G.combo * 22);
      P.jumpsLeft = Math.max(P.jumpsLeft, 1);
      P.grounded = false;
      P.inv = Math.max(P.inv, 0.28);
      P.pound = false;
    }
    SFX.stomp();
    G.shake = 4 + Math.min(6, G.combo);
    if (G.combo >= 3) unlockAchv('combo3');
    if (G.combo >= 5) unlockAchv('combo5');
  }

  function hurt(e) {
    var p = P;
    if (!p || G.clearing || G.finished || p.inv > 0) return;
    if (p.star > 0 || p.feverT > 0) return;
    if (p.shield > 0) {
      p.shield -= 1;
      p.inv = 1.2;
      popupAt(p.x, p.y - p.h - 10, '🛡️ 실드!', '#2563EB');
      SFX.hurt();
      G.shake = 6;
      updateHud(true);
      return;
    }
    G.noDamage = false;
    if (p.power !== 'small') {
      /* 거대·파이어 → 작아지며 한 번 버틴다 */
      p.power = 'small';
      p.inv = 1.9;
      p.hurtT = 1.2;
      p.vx = (e && p.x < e.x ? -1 : 1) * 250;
      p.vy = -380;
      p.grounded = false;
      burst(p.x, p.y - p.h * 0.5, '#FFE9B0', 10);
      popupAt(p.x, p.y - p.h - 8, '작아졌어요!', '#C2410C');
      SFX.hurt();
      G.shake = 9;
      updateHud(true);
      return;
    }
    p.hearts -= 1;
    p.inv = 1.9;
    p.hurtT = 1.3;
    p.vx = (e && p.x < e.x ? -1 : 1) * 250;
    p.vy = -370;
    p.grounded = false;
    SFX.hurt();
    G.shake = 9;
    updateHud(true);
    if (p.hearts <= 0) die();
  }

  function fallOut() {
    var p = P;
    if (!p) return;
    G.noDamage = false;
    if (p.power !== 'small') {
      p.power = 'small';
    }
    p.hearts -= 1;
    updateHud(true);
    SFX.fall();
    G.shake = 8;
    if (p.hearts <= 0) { die(); return; }
    respawnAt(Math.max(1, p.hearts));
    banner('폴짝! 다시 일어나요');
  }

  function die() {
    G.deaths += 1;
    G.shake = 11;
    SFX.fall();
    if (G.online) {
      G.penalty += 6;
      respawnAt(3);
      banner('폴짝! 다시 일어나요\n(시간 +6초)');
      return;
    }
    endRun(false);
  }

  function respawnAt(hearts) {
    var cp = P ? P.checkpoint : { x: 70, y: GROUND_Y };
    var carry = { hearts: Math.max(1, hearts || baseHearts()), power: 'small', shield: 0, fever: P ? P.fever : 0 };
    var np = newPlayer(cp.x, Math.max(20, cp.y - 90), carry);
    np.inv = 1.9;
    np.checkpoint = { x: cp.x, y: cp.y };
    P = np;
    updateHud(true);
  }

  function updateCoins(dt) {
    var i, c, p = P;
    if (!p) return;
    for (i = 0; i < ST.coins.length; i += 1) {
      c = ST.coins[i];
      if (!c.on) continue;
      c.t += dt;
      /* 자석 — 가까운 별젤리가 따라온다 */
      if (p.magnet > 0) {
        var dxm = p.x - c.x, dym = (p.y - p.h * 0.55) - c.y;
        var dm = Math.sqrt(dxm * dxm + dym * dym);
        if (dm < 160 && dm > 1) {
          c.x += (dxm / dm) * 260 * dt;
          c.y += (dym / dm) * 260 * dt;
        }
      }
      if (c.x < cam.x - 60 || c.x > cam.x + V.w + 60) continue;
      if (Math.abs(p.x - c.x) < 27 + p.w * 0.1 && Math.abs((p.y - p.h * 0.55) - c.y) < 34) {
        c.on = false;
        G.coins += 1;
        G.score += 10;
        SAVE.totalJelly += 1;
        if (G.stats) G.stats.jellies += 1;
        addFever(2);
        if (SAVE.totalJelly >= 100) unlockAchv('jelly100');
        if (SAVE.totalJelly >= 500) unlockAchv('jelly500');
        sparkle(c.x, c.y, 4);
        popupAt(c.x, c.y - 12, '+10', '#E0A21B');
        SFX.coin();
        updateHud();
      }
    }
  }

  function updateItems(dt) {
    var p = P;
    if (!p) return;
    for (var i = ST.items.length - 1; i >= 0; i -= 1) {
      var it = ST.items[i];
      it.t += dt;
      if (it.pop > 0) {
        it.pop -= dt;
        it.y -= 62 * dt;
        continue;
      }
      it.vy = Math.min(FALL_MAX, it.vy + GRAV * 0.55 * dt);
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      /* 땅·발판 위에 앉는다 */
      for (var j = 0; j < ST.solids.length; j += 1) {
        var s = ST.solids[j];
        if (it.x < s.x - 6 || it.x > s.x + s.w + 6) continue;
        if (it.vy > 0 && it.y >= s.y - 10 && it.y <= s.y + 26) {
          it.y = s.y - 10;
          it.vy = 0;
          break;
        }
      }
      if (it.y > GROUND_Y + 240) { ST.items.splice(i, 1); continue; }
      if (Math.abs(p.x - it.x) < 26 && Math.abs((p.y - p.h * 0.5) - it.y) < 34) {
        collect(it);
        ST.items.splice(i, 1);
      }
    }
  }

  function collect(it) {
    var p = P;
    var kind = it.kind;
    if (G.stats) G.stats.items += 1;
    SFX.item();
    sparkle(it.x, it.y, 8);
    if (kind === 'jelly') {
      G.coins += 5; G.score += 50;
      popupAt(it.x, it.y - 16, '🍓 +5', '#E4476A');
      return;
    }
    if (kind === 'magnet') {
      p.magnet = 12;
      popupAt(it.x, it.y - 16, '🧲 자석!', '#C2410C');
    } else if (kind === 'star') {
      p.star = 9;
      unlockAchv('star');
      popupAt(it.x, it.y - 16, '⭐ 무적!', '#B7791F');
      G.shake = 6;
    } else if (kind === 'shield') {
      p.shield = Math.min(2, p.shield + 1);
      popupAt(it.x, it.y - 16, '🛡️ 실드!', '#2563EB');
    } else if (kind === 'fever') {
      p.fever = 100;
      popupAt(it.x, it.y - 16, '🔥 피버!', '#DC2626');
    } else if (kind === 'heart') {
      p.hearts = Math.min(MAX_HEARTS, p.hearts + 1);
      popupAt(it.x, it.y - 16, '❤️ +1', '#E9726A');
      SFX.heart();
    } else if (kind === 'wings') {
      p.wings = 16;
      p.maxJumps = 3;
      p.jumpsLeft = Math.max(p.jumpsLeft, 2);
      popupAt(it.x, it.y - 16, '🪽 3단 점프!', '#2563EB');
    } else if (kind === 'mushroom') {
      p.power = p.power === 'fire' ? 'fire' : 'big';
      p.inv = Math.max(p.inv, 0.5);
      popupAt(it.x, it.y - 16, '🍄 거대 토실이!', '#C2410C');
      SFX.power();
      G.shake = 7;
      burst(it.x, it.y, '#FFD3A0', 12);
    } else if (kind === 'fire') {
      p.power = 'fire';
      p.inv = Math.max(p.inv, 0.5);
      popupAt(it.x, it.y - 16, '🍼 파이어 토실이!', '#DC2626');
      SFX.power();
      G.shake = 7;
      burst(it.x, it.y, '#FFB36B', 14);
    }
    updateHud(true);
  }

  function shootFire() {
    var p = P;
    if (!p || p.power !== 'fire' || !G.running || G.paused || G.over || p.fireCd > 0) return;
    p.fireCd = 0.26;
    var dir = p.face || 1;
    shots.push({ x: p.x + dir * p.w * 0.5, y: p.y - p.h * 0.55, vx: dir * 520, life: 1.15, t: 0 });
    SFX.fire();
  }

  function updateShots(dt) {
    for (var i = shots.length - 1; i >= 0; i -= 1) {
      var s = shots[i];
      s.x += s.vx * dt;
      s.life -= dt;
      s.t += dt;
      var dead = s.life <= 0;
      for (var j = 0; j < ST.enemies.length; j += 1) {
        var e = ST.enemies[j];
        if (!e.alive) continue;
        if (Math.abs(e.x - s.x) < e.w / 2 + 8 && Math.abs((e.y + (e.bob || 0)) - s.y) < e.h / 2 + 10) {
          killEnemy(e, 'fire');
          dead = true;
          break;
        }
      }
      if (!dead) {
        for (var b = 0; b < ST.blocks.length; b += 1) {
          var bl = ST.blocks[b];
          if (bl.broken) continue;
          if (s.x > bl.x && s.x < bl.x + bl.w && s.y > bl.y && s.y < bl.y + bl.h) {
            if (bl.kind === 'brick' || bl.kind === 'crate') breakBlock(bl);
            else bonk(bl);
            dead = true;
            break;
          }
        }
      }
      if (dead) shots.splice(i, 1);
    }
  }

  function updateSprings(dt) {
    var p = P;
    if (!p) return;
    for (var i = 0; i < ST.springs.length; i += 1) {
      var s = ST.springs[i];
      s.press = Math.max(0, (s.press || 0) - dt * 4);
      if (p.vy > 0 && Math.abs(p.x - s.x) < s.w / 2 + 8 && p.prevY <= s.y + 8 && p.y >= s.y - 8 && p.y <= s.y + 26) {
        p.y = s.y - 4;
        p.vy = SPRING_V;
        p.grounded = false;
        p.pound = false;
        p.jumpsLeft = p.maxJumps;
        s.press = 1;
        SAVE.springs += 1;
        if (G.stats) G.stats.springs += 1;
        if (SAVE.springs >= 20) unlockAchv('spring20');
        SFX.spring();
        ring(p.x, p.y);
        popupAt(p.x, p.y - p.h - 14, '폴짝!', '#2F9E86');
      }
    }
  }

  function updateSpikes() {
    var p = P;
    if (!p) return;
    if (p.inv > 0 || p.star > 0 || p.feverT > 0) return;
    for (var i = 0; i < ST.spikes.length; i += 1) {
      var s = ST.spikes[i];
      if (p.x + p.w / 2 > s.x + 2 && p.x - p.w / 2 < s.x + s.w - 2 && p.y > s.y - s.h + 2 && p.y - p.h < s.y) {
        hurt({ x: s.x + s.w / 2, y: s.y });
        return;
      }
    }
  }

  function addFever(n) {
    var p = P;
    if (!p) return;
    if (p.feverT > 0) return;
    p.fever = clamp(p.fever + n, 0, 100);
  }

  function tryFever() {
    var p = P;
    if (!p || p.fever < 100 || p.feverT > 0 || !G.running || G.paused || G.over) return;
    p.feverT = 6.5;
    p.fever = 0;
    p.inv = Math.max(p.inv, 6.5);
    SAVE.fevers += 1;
    unlockAchv('fever');
    SFX.fever();
    banner('⚡ 피버 모드!\n무적 고속 질주');
    G.shake = 9;
    confettiBurst();
    updateHud(true);
  }

  function updateFeverHud() {
    var p = P;
    var btn = $('#feverBtn');
    if (btn) btn.classList.toggle('is-on', !!(p && p.fever >= 100 && p.feverT <= 0 && G.running));
    var fb = $('#fireBtn');
    if (fb) fb.classList.toggle('is-on', !!(p && p.power === 'fire' && G.running));
    var db = $('#dashPill');
    if (db) {
      var on = !!(p && p.dash > 0.55 && G.running);
      db.classList.toggle('is-on', on);
      var fill = $('#dashFill');
      if (fill) fill.style.width = Math.round((p ? p.dash : 0) * 100) + '%';
    }
  }

  function checkFlag() {
    var p = P;
    if (!p || G.clearing || G.finished) return;
    if (p.x > ST.flagX - 18 && p.y > GROUND_Y - ST.poleH - 40) clearStage();
  }

  function clearStage() {
    var p = P;
    G.clearing = true;
    var used = Math.max(0, G.time - G.stageTime);
    var bonus = 200 + Math.max(0, 320 - Math.round(used * 6));
    /* 깃발 높이 보너스 — 높이 잡을수록 더 많이 */
    var ratio = p ? clamp((GROUND_Y - p.y) / ST.poleH, 0, 1) : 0;
    var flagBonus = 300 + Math.round(ratio * 1700);
    G.score += bonus + flagBonus;
    SFX.clear();
    banner('스테이지 ' + (G.stage + 1) + ' 도착!\n깃발 높이 +' + flagBonus + '점');
    confettiBurst();
    G.shake = 7;
    if (G.noDamage) unlockAchv('nodmg');
    SAVE.clears[G.stage] = (SAVE.clears[G.stage] || 0) + 1;
    SAVE.maxStage = Math.max(SAVE.maxStage || 1, G.stage + 2);
    writeSave();
    if (G.stage >= 0) unlockAchv('first');
    if (G.stage >= 1) unlockAchv('s2');
    if (G.stage >= 2) unlockAchv('s3');
    if (G.stage >= 4) unlockAchv('s5');
    if (G.stage >= 9) unlockAchv('s10');
    var idx = G.stage;
    var goNext = function () {
      if (!G.running) return;
      if (G.online && idx >= RACE_STAGE_N - 1) {
        finishRace();
        return;
      }
      G.stage = idx + 1;
      loadStage(G.stage, false, true);
      if (G.online) sendState(true);
    };
    G.slotCb = goNext;
    var openNext = function () {
      if (!G.running) return;
      openSlot(goNext);
    };
    /* 혼자 달리기 — 스테이지를 깰 때마다 토실이 축하 파티 */
    if (!G.online && window.TosiliParty) {
      window.TosiliParty.celebrate(G.stage + 1, {
        unit: '단계',
        note: '깃발을 잡고 ' + (G.stage + 1) + '단계를 통과했어요! 깃발 높이 +' + flagBonus + '점',
        onNext: openNext
      });
    } else {
      setTimeout(openNext, 1150);
    }
  }

  /* ══════════════════ 슬롯머신 ══════════════════ */
  var slotTimers = [];
  function slotPick() {
    var total = 0, i;
    for (i = 0; i < SLOT_WEIGHT.length; i += 1) total += SLOT_WEIGHT[i];
    var roll = rnd() * total;
    for (i = 0; i < SLOT_WEIGHT.length; i += 1) {
      roll -= SLOT_WEIGHT[i];
      if (roll <= 0) return SLOT_SYMBOLS[i];
    }
    return SLOT_SYMBOLS[0];
  }

  function openSlot(cb) {
    var sheet = $('#slot');
    if (!sheet) { if (cb) cb(); return; }
    G.slotOpen = true;
    G.slotCb = cb || null;
    G.slotHold = performance.now();
    G.paused = true;
    sheet.hidden = false;
    var res = $('#slotResult');
    if (res) { res.textContent = '돌아가는 중…'; res.className = 'slot__result'; }
    var go = $('#slotGo');
    if (go) go.hidden = true;
    var make = $('#slotMake');
    if (make) make.hidden = true;

    slotTimers.forEach(function (t) { clearInterval(t.i); clearTimeout(t.s); });
    slotTimers = [];

    var reels = $$('#slotReels .reel__i');
    var finals = [slotPick(), slotPick(), slotPick()];
    reels.forEach(function (el, i) {
      el.classList.add('is-spin');
      var iv = setInterval(function () {
        el.textContent = SLOT_SYMBOLS[Math.floor(rnd() * SLOT_SYMBOLS.length)];
        if (i === 0) SFX.slot();
      }, 70);
      var to = setTimeout(function () {
        clearInterval(iv);
        el.textContent = finals[i];
        el.classList.remove('is-spin');
        el.classList.add('is-stop');
        setTimeout(function () { el.classList.remove('is-stop'); }, 260);
        SFX.slotStop();
        if (i === 2) slotFinish(finals);
      }, 620 + i * 430);
      slotTimers.push({ i: iv, s: to });
    });
  }

  function slotFinish(finals) {
    var jackpot = finals[0] === finals[1] && finals[1] === finals[2];
    var counts = {};
    finals.forEach(function (f) { counts[f] = (counts[f] || 0) + 1; });
    var rewards = [];
    Object.keys(counts).forEach(function (sym) {
      var n = counts[sym] * (jackpot ? 1 : 1);
      rewards.push(symLabel(sym) + (n > 1 ? ' ×' + n : ''));
      applySlot(sym, n);
    });
    var res = $('#slotResult');
    if (res) {
      res.textContent = jackpot ? '🎉 잭팟! ' + rewards.join(' · ') : '보상 ' + rewards.join(' · ');
      res.className = 'slot__result' + (jackpot ? ' is-jackpot' : '');
    }
    if (jackpot) {
      G.score += 500;
      unlockAchv('jackpot');
      confettiBurst();
      SFX.achv();
    }
    updateHud(true);
    var go = $('#slotGo');
    if (go) {
      go.hidden = false;
      go.textContent = (G.online && G.stage >= RACE_STAGE_N - 1) ? '결과 보기' : '다음 스테이지 (' + (G.stage + 2) + ')';
    }
  }

  function symLabel(sym) {
    var map = { '🛡️': '실드', '⭐': '무적 시작', '🧲': '자석', '🍓': '별젤리 +50', '🔥': '즉시 피버', '❤️': '하트 +1' };
    return map[sym] || sym;
  }

  function applySlot(sym, n) {
    var p = P;
    for (var i = 0; i < n; i += 1) {
      if (sym === '🛡️' && p) p.shield = Math.min(2, p.shield + 1);
      else if (sym === '⭐' && p) p.star = Math.max(p.star, 7);
      else if (sym === '🧲' && p) p.magnet = Math.max(p.magnet, 12);
      else if (sym === '🍓') { G.coins += 50; G.score += 500; SAVE.totalJelly += 50; }
      else if (sym === '🔥' && p) p.fever = 100;
      else if (sym === '❤️' && p) p.hearts = Math.min(MAX_HEARTS, p.hearts + 1);
    }
  }

  function closeSlot() {
    var sheet = $('#slot');
    if (sheet) sheet.hidden = true;
    G.slotOpen = false;
    G.paused = false;
    if (G.online) {
      /* 레이스에서는 슬롯에 머문 시간을 기록에서 빼 준다 */
      G.penalty -= (performance.now() - G.slotHold) / 1000;
    }
    var cb = G.slotCb;
    G.slotCb = null;
    SFX.ui();
    if (cb) cb();
  }

  /* ══════════════════ 업적 ══════════════════ */
  var achvQueue = [], achvTimer = null;
  function unlockAchv(id) {
    if (!id || SAVE.achv[id]) return;
    var def = null;
    for (var i = 0; i < ACHV.length; i += 1) if (ACHV[i].id === id) def = ACHV[i];
    if (!def) return;
    SAVE.achv[id] = Date.now();
    writeSave();
    G.score += 300;
    achvQueue.push(def);
    SFX.achv();
    if (!achvTimer) showNextAchv();
    renderDex();
  }

  function showNextAchv() {
    var el = $('#achvToast');
    if (!el) { achvQueue = []; return; }
    if (!achvQueue.length) { el.classList.remove('is-on'); achvTimer = null; return; }
    var d = achvQueue.shift();
    el.innerHTML = '<i aria-hidden="true">' + d.emoji + '</i><span><b>' + d.name + '</b><small>' + d.desc + ' · +300점</small></span>';
    el.classList.add('is-on');
    achvTimer = setTimeout(function () {
      el.classList.remove('is-on');
      achvTimer = setTimeout(showNextAchv, 320);
    }, 2200);
  }

  /* ══════════════════ 카메라·입자 ══════════════════ */
  function updateCamera(dt) {
    var p = P;
    if (!p) return;
    var lead = p.vx > 40 ? 62 : (p.vx < -40 ? -40 : 0);
    var tx = clamp(p.x + lead - V.w * 0.42, 0, Math.max(0, ST.len - V.w));
    var ty = GROUND_Y - V.h * 0.72;
    if (p.y - p.h < cam.y + 40) ty = Math.min(ty, p.y - p.h - 40);
    cam.x += (tx - cam.x) * Math.min(1, dt * 8);
    cam.y += (ty - cam.y) * Math.min(1, dt * 6);
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 42);
  }

  function updateParticles(dt) {
    var i, q;
    for (i = parts.length - 1; i >= 0; i -= 1) {
      q = parts[i];
      q.life -= dt;
      if (q.life <= 0) { parts.splice(i, 1); continue; }
      q.vy += 900 * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
    }
    for (i = pops.length - 1; i >= 0; i -= 1) {
      q = pops[i];
      q.life -= dt;
      if (q.life <= 0) { pops.splice(i, 1); continue; }
      q.y -= 44 * dt;
    }
    for (i = ghosts.length - 1; i >= 0; i -= 1) {
      ghosts[i].life -= dt;
      if (ghosts[i].life <= 0) ghosts.splice(i, 1);
    }
  }

  function update(dt) {
    if (G.online) G.time = Math.max(0, G.penalty + (performance.now() - G.raceStart) / 1000);
    else G.time += dt;
    updatePlatforms(dt);
    updatePlayer(dt);
    updateEnemies(dt);
    updateCoins(dt);
    updateItems(dt);
    updateSprings(dt);
    updateSpikes();
    updateShots(dt);
    updateParticles(dt);
    checkFlag();
    updateCamera(dt);
    updateFeverHud();
    if (G.online) sendState(false);
    updateHud();
  }

  /* ══════════════════ 그림 ══════════════════ */
  function groundCamY() { return GROUND_Y - V.h * 0.72; }

  function setWorld() {
    CTX.setTransform(K, 0, 0, K, -cam.x * K, -cam.y * K);
  }

  var SKY_SETS = [
    { top: '#ADE0FB', mid: '#E2F3FF', low: '#FFF6E8', sun: 'rgba(255,250,224,.95)', halo: 'rgba(255,246,205,.95)', hill1: '#CDEBD8', hill2: '#B6E2C6' },
    { top: '#C9D6FF', mid: '#EBE4FF', low: '#FFF1E4', sun: 'rgba(255,240,220,.95)', halo: 'rgba(255,226,205,.9)', hill1: '#D6D8F5', hill2: '#C2C6EE' },
    { top: '#F9C8D8', mid: '#FFE1E9', low: '#FFF3E0', sun: 'rgba(255,236,190,.95)', halo: 'rgba(255,222,170,.9)', hill1: '#F3D8C4', hill2: '#E8C6B4' },
    { top: '#2A3560', mid: '#4A4E86', low: '#8E7BB0', sun: 'rgba(255,247,205,.96)', halo: 'rgba(190,205,255,.55)', hill1: '#3B4570', hill2: '#2E3760', night: true }
  ];

  function skyOf() {
    return SKY_SETS[(ST && ST.sky) || 0] || SKY_SETS[0];
  }

  function drawSky() {
    CTX.setTransform(1, 0, 0, 1, 0, 0);
    var set = skyOf();
    var key = String((ST && ST.sky) || 0);
    if (!SKY_GRAD || SKY_KEY !== key) {
      SKY_GRAD = CTX.createLinearGradient(0, 0, 0, CH);
      SKY_GRAD.addColorStop(0, set.top);
      SKY_GRAD.addColorStop(0.5, set.mid);
      SKY_GRAD.addColorStop(1, set.low);
      SKY_KEY = key;
    }
    CTX.fillStyle = SKY_GRAD;
    CTX.fillRect(0, 0, CW, CH);
    /* 밤 —— 별 잔득 */
    if (set.night) {
      CTX.save();
      for (var sm = 0; sm < 46; sm += 1) {
        var sxk = ((sm * 137.5) % 1) * CW;
        var syk = ((sm * 61.7) % 0.55) * CH;
        CTX.globalAlpha = 0.35 + 0.55 * Math.abs(Math.sin(T * 1.4 + sm));
        CTX.fillStyle = '#FFF6D8';
        CTX.beginPath();
        CTX.arc((sm * 97.3) % CW, syk + 8, 0.9 + (sm % 3) * 0.55, 0, Math.PI * 2);
        CTX.fill();
      }
      CTX.restore();
    }

    var sx = CW * 0.78, sy = CH * 0.15, sr = Math.max(26, CH * 0.085);
    var g = CTX.createRadialGradient(sx, sy, sr * 0.2, sx, sy, sr * 2.7);
    g.addColorStop(0, set.sun);
    g.addColorStop(0.45, set.halo);
    g.addColorStop(1, 'rgba(255,240,190,0)');
    CTX.fillStyle = g;
    CTX.beginPath();
    CTX.arc(sx, sy, sr * 2.7, 0, Math.PI * 2);
    CTX.fill();
    CTX.fillStyle = set.sun;
    CTX.beginPath();
    CTX.arc(sx, sy, sr, 0, Math.PI * 2);
    CTX.fill();
  }

  function hill(x, y, r, color) {
    CTX.fillStyle = color;
    CTX.beginPath();
    CTX.arc(x, y, r, Math.PI, 0);
    CTX.fill();
  }

  function drawHills() {
    var set = skyOf();
    /* 먼 봉우리 — 하늘 아래를 받쳐 준다 */
    CTX.save();
    CTX.translate(cam.x * 0.18, 0);
    for (var m = 0; m < 26; m += 1) hill(m * 260 + 120, GROUND_Y + 6, 132, set.hill2);
    CTX.restore();
    CTX.save();
    CTX.translate(cam.x * 0.42, 0);
    for (var i = 0; i < 44; i += 1) hill(i * 165 - 60, GROUND_Y + 12, 62, set.hill1);
    CTX.restore();
    CTX.save();
    CTX.translate(cam.x * 0.72, 0);
    for (var j = 0; j < 34; j += 1) hill(j * 215 + 60, GROUND_Y + 22, 88, set.hill2);
    CTX.restore();
  }

  function drawClouds(t) {
    /* 머리 위 구름이 많으면 빈 하늘이 덜 비어 보인다 — 먼 층 먼저 */
    CTX.save();
    CTX.translate(cam.x * 0.55, 0);
    for (var i = 0; i < ST.clouds.length; i += 1) {
      var c = ST.clouds[i];
      if (!c.far) continue;
      var cx = c.x + c.sp * t * 6;
      if (cx < cam.x - 120 || cx > cam.x + V.w + 120) continue;
      CTX.globalAlpha = 0.55;
      CTX.fillStyle = '#FFFFFF';
      CTX.beginPath();
      CTX.arc(cx, c.y, 24 * c.s, 0, Math.PI * 2);
      CTX.arc(cx + 22 * c.s, c.y - 7 * c.s, 18 * c.s, 0, Math.PI * 2);
      CTX.arc(cx + 42 * c.s, c.y + 2 * c.s, 20 * c.s, 0, Math.PI * 2);
      CTX.arc(cx + 20 * c.s, c.y + 11 * c.s, 22 * c.s, 0, Math.PI * 2);
      CTX.fill();
    }
    CTX.globalAlpha = 1;
    CTX.restore();

    CTX.save();
    CTX.translate(cam.x * 0.76, 0);
    for (var j = 0; j < ST.clouds.length; j += 1) {
      var d = ST.clouds[j];
      if (d.far) continue;
      var dx = d.x + d.sp * t * 10;
      if (dx < cam.x - 140 || dx > cam.x + V.w + 140) continue;
      CTX.globalAlpha = 0.94;
      CTX.fillStyle = '#FFFFFF';
      CTX.beginPath();
      CTX.arc(dx, d.y, 26 * d.s, 0, Math.PI * 2);
      CTX.arc(dx + 24 * d.s, d.y - 8 * d.s, 20 * d.s, 0, Math.PI * 2);
      CTX.arc(dx + 46 * d.s, d.y + 2 * d.s, 22 * d.s, 0, Math.PI * 2);
      CTX.arc(dx + 22 * d.s, d.y + 12 * d.s, 24 * d.s, 0, Math.PI * 2);
      CTX.fill();
      CTX.globalAlpha = 0.35;
      CTX.fillStyle = '#DCEBFA';
      CTX.beginPath();
      CTX.ellipse(dx + 22 * d.s, d.y + 16 * d.s, 26 * d.s, 6 * d.s, 0, 0, Math.PI * 2);
      CTX.fill();
    }
    CTX.globalAlpha = 1;
    CTX.restore();
  }

  /* 떠 있는 섬과 새 — 먼 하늘 장식 */
  function drawDecor(t) {
    var set = skyOf();
    if (ST.islands) {
      CTX.save();
      CTX.translate(cam.x * 0.42, 0);
      for (var i = 0; i < ST.islands.length; i += 1) {
        var is = ST.islands[i];
        if (is.x < cam.x - 200 || is.x > cam.x + V.w + 200) continue;
        var bob = Math.sin(t * 0.7 + i) * 3;
        var w = 62 * is.s, h = 15 * is.s;
        var iy = is.y + bob;
        CTX.globalAlpha = set.night ? 0.55 : 0.72;
        /* 아래쪽 흙 뿌리 — 사발이 아니라 뾰족한 섬 밑동 */
        CTX.fillStyle = set.night ? '#2B3357' : '#D9C39A';
        CTX.beginPath();
        CTX.moveTo(is.x - w * 0.68, iy + h * 0.30);
        CTX.quadraticCurveTo(is.x - w * 0.30, iy + h * 1.55, is.x, iy + h * 2.15);
        CTX.quadraticCurveTo(is.x + w * 0.30, iy + h * 1.55, is.x + w * 0.68, iy + h * 0.30);
        CTX.closePath();
        CTX.fill();
        /* 풀윗면 */
        CTX.fillStyle = set.night ? '#3B4570' : '#8FD3AE';
        CTX.beginPath();
        CTX.ellipse(is.x, iy, w * 0.72, h * 0.62, 0, 0, Math.PI * 2);
        CTX.fill();
        /* 풀 술 — 위로 솟은 잔디 결 */
        CTX.fillStyle = set.night ? '#4A5480' : '#B6E6C8';
        for (var gi = -2; gi <= 2; gi += 1) {
          var gx = is.x + gi * w * 0.26;
          var gh = h * (0.55 + (gi === 0 ? 0.35 : 0));
          CTX.beginPath();
          CTX.moveTo(gx - w * 0.10, iy - h * 0.18);
          CTX.quadraticCurveTo(gx, iy - gh, gx + w * 0.10, iy - h * 0.18);
          CTX.closePath();
          CTX.fill();
        }
        CTX.globalAlpha = 1;
      }
      CTX.restore();
    }
    if (ST.birds) {
      CTX.save();
      CTX.translate(cam.x * 0.5, 0);
      CTX.strokeStyle = set.night ? 'rgba(220,230,255,.6)' : 'rgba(120,150,180,.55)';
      CTX.lineWidth = 1.8;
      CTX.lineCap = 'round';
      for (var b = 0; b < ST.birds.length; b += 1) {
        var bd = ST.birds[b];
        var bx = bd.x + Math.sin(t * 0.5 + bd.ph) * 26;
        if (bx < cam.x - 80 || bx > cam.x + V.w + 80) continue;
        var by = bd.y + Math.sin(t * 1.4 + bd.ph) * 5;
        var s = 5 * bd.s;
        CTX.beginPath();
        CTX.moveTo(bx - s, by);
        CTX.quadraticCurveTo(bx - s * 0.4, by - s * 0.8, bx, by);
        CTX.quadraticCurveTo(bx + s * 0.4, by - s * 0.8, bx + s, by);
        CTX.stroke();
      }
      CTX.restore();
    }
  }

  function drawGround() {
    var i, s;
    var segs = [];
    for (i = 0; i < ST.solids.length; i += 1) if (ST.solids[i].kind === 'ground') segs.push(ST.solids[i]);
    segs.sort(function (a, b) { return a.x - b.x; });
    for (i = 0; i + 1 < segs.length; i += 1) {
      var gx0 = segs[i].x + segs[i].w;
      var gx1 = segs[i + 1].x;
      if (gx1 <= gx0) continue;
      if (gx1 < cam.x - 40 || gx0 > cam.x + V.w + 40) continue;
      var pitBottom = Math.max(0, cam.y + V.h - GROUND_Y + 4);
      CTX.fillStyle = '#E2CFA8';
      CTX.fillRect(gx0, GROUND_Y, gx1 - gx0, pitBottom);
      var pitG = CTX.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + 120);
      pitG.addColorStop(0, 'rgba(84,62,38,.42)');
      pitG.addColorStop(0.65, 'rgba(84,62,38,.14)');
      pitG.addColorStop(1, 'rgba(84,62,38,0)');
      CTX.fillStyle = pitG;
      CTX.fillRect(gx0, GROUND_Y, gx1 - gx0, 120);
    }
    for (i = 0; i < ST.solids.length; i += 1) {
      s = ST.solids[i];
      if (s.kind !== 'ground') continue;
      if (s.x + s.w < cam.x - 60 || s.x > cam.x + V.w + 60) continue;
      CTX.fillStyle = '#EFDDB8';
      CTX.fillRect(s.x, s.y + 20, s.w, s.h);
      /* 흙결 — 잔디 아래 어두운 띠와 결 */
      CTX.fillStyle = '#D9BE90';
      CTX.fillRect(s.x, s.y + 20, s.w, 10);
      CTX.strokeStyle = 'rgba(168,132,82,.18)';
      CTX.lineWidth = 2;
      for (var sl = 0; sl < 3; sl += 1) {
        var ly = s.y + 52 + sl * 46;
        CTX.beginPath();
        CTX.moveTo(s.x, ly);
        for (var lx = s.x; lx < s.x + s.w; lx += 48) {
          CTX.lineTo(lx + 24, ly - 5);
          CTX.lineTo(lx + 48, ly);
        }
        CTX.stroke();
      }
      CTX.fillStyle = '#E3CCA0';
      /* 돌맹이·잔뿌리 — 흙 단면이 덜 비어 보이게 */
      CTX.fillStyle = 'rgba(196,168,120,.55)';
      for (var rb = s.x + 24; rb < s.x + s.w - 24; rb += 96) {
        CTX.beginPath();
        CTX.ellipse(rb, s.y + 86 + ((rb * 7) % 46), 6, 4, 0, 0, Math.PI * 2);
        CTX.fill();
      }
      CTX.strokeStyle = 'rgba(150,118,76,.30)';
      CTX.lineWidth = 2.4;
      for (var rt = s.x + 44; rt < s.x + s.w - 20; rt += 128) {
        CTX.beginPath();
        CTX.moveTo(rt, s.y + 22);
        CTX.quadraticCurveTo(rt + 7, s.y + 54, rt - 5, s.y + 80);
        CTX.stroke();
      }
      CTX.fillStyle = '#E3CCA0';
      for (var dx = s.x + 16; dx < s.x + s.w - 8; dx += 58) {
        CTX.beginPath();
        CTX.arc(dx, s.y + 58 + ((dx / 58) % 2) * 22, 4, 0, Math.PI * 2);
        CTX.fill();
        CTX.beginPath();
        CTX.arc(dx + 26, s.y + 116 + ((dx / 58) % 3) * 16, 2.6, 0, Math.PI * 2);
        CTX.fill();
      }
      CTX.fillStyle = '#8FD6A2';
      CTX.fillRect(s.x, s.y, s.w, 20);
      for (var gx = s.x; gx < s.x + s.w; gx += 20) {
        CTX.beginPath();
        CTX.arc(gx + 10, s.y + 20, 9, Math.PI, 0);
        CTX.fill();
      }
      CTX.fillStyle = '#6FBE86';
      CTX.fillRect(s.x, s.y + 20, s.w, 4);
      for (var f = 0; f < ST.flowers.length; f += 1) {
        var fl = ST.flowers[f];
        if (fl.x < s.x || fl.x > s.x + s.w) continue;
        var fy = s.y - 4 * fl.s;
        CTX.fillStyle = '#68B07D';
        CTX.fillRect(fl.x - 1, fy, 2, 10 * fl.s);
        var col = fl.kind === 0 ? '#FFC9D6' : (fl.kind === 1 ? '#FFE9A8' : '#CFC0F7');
        CTX.fillStyle = col;
        CTX.beginPath();
        CTX.arc(fl.x - 3 * fl.s, fy - 2, 3 * fl.s, 0, Math.PI * 2);
        CTX.arc(fl.x + 3 * fl.s, fy - 2, 3 * fl.s, 0, Math.PI * 2);
        CTX.arc(fl.x, fy - 5 * fl.s, 3 * fl.s, 0, Math.PI * 2);
        CTX.fill();
        CTX.fillStyle = '#FFF6C9';
        CTX.beginPath();
        CTX.arc(fl.x, fy - 2, 1.8 * fl.s, 0, Math.PI * 2);
        CTX.fill();
      }
    }
  }

  function drawSolids(t) {
    for (var i = 0; i < ST.solids.length; i += 1) {
      var s = ST.solids[i];
      if (s.x + s.w < cam.x - 70 || s.x > cam.x + V.w + 70) continue;
      if (s.kind === 'ground') continue;
      if (s.kind === 'bar') {
        /* 숙여서 지나는 낮은 장애물 */
        var g = CTX.createLinearGradient(s.x, s.y, s.x, s.y + s.h);
        g.addColorStop(0, '#FFC1D2');
        g.addColorStop(1, '#F08CA6');
        CTX.fillStyle = g;
        A.rr(CTX, s.x, s.y, s.w, s.h, 9);
        CTX.fill();
        CTX.strokeStyle = '#D2657F';
        CTX.lineWidth = 2;
        CTX.stroke();
        CTX.save();
        CTX.globalAlpha = 0.5;
        CTX.strokeStyle = '#FFF1F5';
        CTX.lineWidth = 3;
        for (var d = 6; d < s.h - 4; d += 14) {
          CTX.beginPath();
          CTX.moveTo(s.x + 4, s.y + d);
          CTX.lineTo(s.x + s.w - 4, s.y + d + 6);
          CTX.stroke();
        }
        CTX.restore();
        CTX.fillStyle = '#B93F5E';
        CTX.font = '800 15px "Gowun Batang",Georgia,serif';
        CTX.textAlign = 'center';
        CTX.fillText('↓', s.x + s.w / 2, s.y + s.h * 0.72);
        CTX.textAlign = 'left';
        continue;
      }
      A.drawPlat(CTX, s, s.kind, t);
    }
    for (var j = 0; j < ST.springs.length; j += 1) {
      var sp = ST.springs[j];
      if (sp.x < cam.x - 60 || sp.x > cam.x + V.w + 60) continue;
      A.drawSpring(CTX, sp.x, sp.y, sp.w, t, sp.press);
    }
    for (var k = 0; k < ST.spikes.length; k += 1) {
      var sk = ST.spikes[k];
      if (sk.x < cam.x - 60 || sk.x > cam.x + V.w + 60) continue;
      A.drawSpike(CTX, sk.x, sk.y, sk.w, sk.h, t);
    }
  }

  function drawBlocks(t) {
    for (var i = 0; i < ST.blocks.length; i += 1) {
      var b = ST.blocks[i];
      if (b.broken) continue;
      if (b.x + b.w < cam.x - 40 || b.x > cam.x + V.w + 40) continue;
      var off = 0;
      if (b.hit > 0) { b.hit = Math.max(0, b.hit - 0.016); off = Math.sin((0.32 - b.hit) * 22) * 4; }
      A.drawBlock(CTX, b.x, b.y + off, b.w, b.h, b.kind, t);
    }
  }

  function drawCoins(t) {
    for (var i = 0; i < ST.coins.length; i += 1) {
      var c = ST.coins[i];
      if (!c.on) continue;
      if (c.x < cam.x - 40 || c.x > cam.x + V.w + 40) continue;
      A.drawCoin(CTX, c.x, c.y, t, i);
    }
  }

  function drawItems(t) {
    for (var i = 0; i < ST.items.length; i += 1) {
      var it = ST.items[i];
      if (it.x < cam.x - 60 || it.x > cam.x + V.w + 60) continue;
      A.drawItem(CTX, it.x, it.y, it.kind, t, 1);
    }
  }

  function drawEnemies(t) {
    for (var i = 0; i < ST.enemies.length; i += 1) {
      var e = ST.enemies[i];
      if (!e.alive) continue;
      if (e.x < cam.x - 90 || e.x > cam.x + V.w + 90) continue;
      A.drawEnemy(CTX, e, t);
    }
  }

  function drawShots() {
    for (var i = 0; i < shots.length; i += 1) {
      var s = shots[i];
      var r = 9 + Math.sin(s.t * 26) * 1.6;
      var g = CTX.createRadialGradient(s.x, s.y, 1, s.x, s.y, r + 6);
      g.addColorStop(0, 'rgba(255,255,220,.98)');
      g.addColorStop(0.45, 'rgba(255,170,60,.9)');
      g.addColorStop(1, 'rgba(255,90,40,0)');
      CTX.fillStyle = g;
      CTX.beginPath();
      CTX.arc(s.x, s.y, r + 6, 0, Math.PI * 2);
      CTX.fill();
      CTX.fillStyle = 'rgba(255,240,200,.95)';
      CTX.beginPath();
      CTX.arc(s.x - Math.sign(s.vx) * 5, s.y, r * 0.42, 0, Math.PI * 2);
      CTX.fill();
    }
  }

  function poseOf(p) {
    if (!p) return 'stand';
    if (p.hurtT > 0.4) return 'hurt';
    if (p.pound) return 'pound';
    if (p.crouch) return 'crouch';
    if (!p.grounded) return p.vy < -30 ? 'jump' : 'fall';
    if (Math.abs(p.vx) > 26) return 'run';
    return 'stand';
  }

  function drawGhosts() {
    for (var i = 0; i < ghosts.length; i += 1) {
      var g = ghosts[i];
      var a = (g.life / g.max) * 0.26;
      A.drawTosil(CTX, {
        x: g.x, y: g.y, face: g.face, H: g.H, power: g.power,
        skin: G.skin, pose: 'run', t: g.walk, alpha: a, shadow: false
      });
    }
  }

  function drawTosilWorld(p, partner, name) {
    if (!p) return;
    var blink = p.inv > 0 && p.star <= 0 && p.feverT <= 0 && (Math.floor(p.inv * 14) % 2 === 0);
    if (blink && !partner) return;
    A.drawTosil(CTX, {
      x: p.x, y: p.y, face: p.face, H: p.h, power: p.power,
      skin: partner ? (p.skin || 'mint') : G.skin,
      pose: partner ? (Math.abs(p.vy) > 20 ? 'jump' : (Math.abs(p.vx) > 20 ? 'run' : 'stand')) : poseOf(p),
      t: p.walk || 0, star: p.star > 0 && !partner, fever: p.feverT > 0 && !partner, alpha: partner ? 0.66 : 1
    });
    if (partner && name) {
      CTX.save();
      CTX.font = '700 10px "Gowun Batang", Georgia, serif';
      CTX.textAlign = 'center';
      var tw = CTX.measureText(name).width + 14;
      CTX.fillStyle = 'rgba(255,253,248,.92)';
      A.rr(CTX, p.x - tw / 2, p.y - p.h - 30, tw, 16, 8);
      CTX.fill();
      CTX.strokeStyle = 'rgba(124,58,237,.25)';
      CTX.lineWidth = 1;
      CTX.stroke();
      CTX.fillStyle = '#6D28D9';
      CTX.fillText(name, p.x, p.y - p.h - 18);
      CTX.restore();
      CTX.textAlign = 'left';
    }
  }

  function drawPartner() {
    var o = G.partner;
    if (!o) return;
    if (o.stage !== G.stage + 1) return;
    if (typeof o.x !== 'number') return;
    var cur = G.partnerPrev;
    if (!cur || cur.stage !== o.stage) {
      cur = { x: o.x, y: o.y, face: 1, vx: 0, vy: 0, grounded: true, walk: 0, skin: o.skin || 'mint', stage: o.stage };
    } else {
      cur.x += (o.x - cur.x) * 0.24;
      cur.y += (o.y - cur.y) * 0.24;
      cur.vx = o.x - cur.x;
      cur.vy = o.y - cur.y;
      cur.walk = (cur.walk || 0) + (Math.abs(cur.vx) > 0.6 ? 0.05 : 0);
      if (Math.abs(cur.vx) > 0.8) cur.face = cur.vx > 0 ? 1 : -1;
      if (o.skin) cur.skin = o.skin;
    }
    G.partnerPrev = cur;
    drawTosilWorld({
      x: cur.x, y: cur.y, face: cur.face, vx: cur.vx, vy: cur.vy,
      h: 42, walk: cur.walk || 0, inv: 0, star: 0, feverT: 0, pound: false,
      crouch: false, grounded: Math.abs(cur.vy) < 1, power: 'small', skin: cur.skin
    }, true, o.name);
  }

  function drawParticles() {
    for (var i = 0; i < parts.length; i += 1) {
      var q = parts[i];
      var a = clamp(q.life / q.max, 0, 1);
      CTX.globalAlpha = a;
      CTX.fillStyle = q.col;
      CTX.beginPath();
      CTX.arc(q.x, q.y, q.r * (0.4 + a * 0.8), 0, Math.PI * 2);
      CTX.fill();
    }
    CTX.globalAlpha = 1;
    for (var j = 0; j < pops.length; j += 1) {
      var p = pops[j];
      CTX.globalAlpha = clamp(p.life / p.max, 0, 1);
      CTX.font = '800 13px "Gowun Batang", Georgia, serif';
      CTX.textAlign = 'center';
      CTX.fillStyle = p.col;
      CTX.fillText(p.text, p.x, p.y);
    }
    CTX.globalAlpha = 1;
    CTX.textAlign = 'left';
  }

  var T = 0;
  function draw() {
    if (!CTX) return;
    drawSky();
    setWorld();
    if (G.shake > 0.2) CTX.translate((rnd() - 0.5) * G.shake, (rnd() - 0.5) * G.shake);
    drawHills();
    drawDecor(T);
    drawClouds(T);
    drawGround();
    drawSolids(T);
    A.drawFlag(CTX, ST.flagX, GROUND_Y, T, ST.poleH);
    drawBlocks(T);
    drawCoins(T);
    drawItems(T);
    drawEnemies(T);
    drawPartner();
    drawGhosts();
    drawTosilWorld(P, false);
    drawShots();
    drawParticles();
    CTX.setTransform(1, 0, 0, 1, 0, 0);
  }

  /* ══════════════════ 효과 ══════════════════ */
  function puff(x, y, n) {
    for (var i = 0; i < n; i += 1) {
      parts.push({
        x: x + (rnd() - 0.5) * 18, y: y - 2,
        vx: (rnd() - 0.5) * 80, vy: -30 - rnd() * 70,
        life: 0.35 + rnd() * 0.22, max: 0.57, r: 2.4 + rnd() * 2.2, col: 'rgba(255,255,255,.92)'
      });
    }
  }
  function ring(x, y) {
    for (var i = 0; i < 10; i += 1) {
      var a = (Math.PI * 2 * i) / 10;
      parts.push({
        x: x, y: y, vx: Math.cos(a) * 96, vy: Math.sin(a) * 54 + 20,
        life: 0.42, max: 0.42, r: 2.5, col: 'rgba(255,232,180,.95)'
      });
    }
  }
  function burst(x, y, col, n) {
    for (var i = 0; i < n; i += 1) {
      var a = rnd() * Math.PI * 2;
      parts.push({
        x: x, y: y, vx: Math.cos(a) * (40 + rnd() * 96), vy: Math.sin(a) * (40 + rnd() * 96) - 30,
        life: 0.4 + rnd() * 0.3, max: 0.7, r: 2 + rnd() * 2.6, col: col
      });
    }
  }
  function sparkle(x, y, n) {
    for (var i = 0; i < n; i += 1) {
      parts.push({
        x: x + (rnd() - 0.5) * 12, y: y + (rnd() - 0.5) * 12,
        vx: (rnd() - 0.5) * 52, vy: -52 - rnd() * 52,
        life: 0.45, max: 0.45, r: 1.8 + rnd() * 1.6, col: '#FFEBA8'
      });
    }
  }
  function popupAt(x, y, text, col) {
    pops.push({ x: x, y: y, text: text, col: col || '#7C3AED', life: 0.85, max: 0.85 });
  }
  var fxTimer = null;
  function banner(text) {
    var el = $('#stageFx');
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    if (fxTimer) clearTimeout(fxTimer);
    fxTimer = setTimeout(function () { el.hidden = true; }, 1600);
  }
  function confettiBurst() {
    var box = $('#confetti');
    if (!box) return;
    box.innerHTML = '';
    var cols = ['#F6A6A0', '#F8CB9A', '#F7E7A3', '#B7E3B0', '#A9D4F5', '#C9B8F2', '#F3A9B8'];
    for (var i = 0; i < 32; i += 1) {
      var el = document.createElement('i');
      el.style.left = (rnd() * 100) + '%';
      el.style.background = cols[i % cols.length];
      el.style.animationDuration = (1.6 + rnd() * 1.4) + 's';
      el.style.animationDelay = (rnd() * 0.5) + 's';
      el.style.width = (5 + rnd() * 5) + 'px';
      box.appendChild(el);
    }
  }

  /* ══════════════════ HUD ══════════════════ */
  var hudCache = '';
  var PORT = { cv: null, ctx: null, last: 0, expr: '' };

  function initPortrait() {
    var cv = $('#portrait');
    if (!cv) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var box = 60;
    cv.width = Math.round(box * dpr);
    cv.height = Math.round(box * dpr);
    PORT.cv = cv;
    PORT.ctx = cv.getContext('2d');
    PORT.dpr = dpr;
    PORT.box = box;
    drawPortraitCanvas(true);
  }

  function portraitExpr() {
    var p = P;
    if (!p) return 'normal';
    if (p.hurtT > 0.4) return 'hurt';
    if (p.star > 0) return 'star';
    if (p.feverT > 0) return 'joy';
    if (p.power === 'fire') return 'fire';
    if (!p.grounded) return 'joy';
    if (p.dash > 0.6) return 'joy';
    return 'normal';
  }

  function drawPortraitCanvas(force) {
    var p = P;
    if (!PORT.ctx) return;
    var expr = portraitExpr();
    var now = performance.now();
    if (!force && expr === PORT.expr && now - PORT.last < 90) return;
    PORT.expr = expr;
    PORT.last = now;
    var dpr = PORT.dpr || 1;
    PORT.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    A.drawPortrait(PORT.ctx, PORT.box, G.skin, expr, now / 1000);
  }

  function updateHud(force) {
    if (!P) return;
    var key = P.hearts + '|' + G.stage + '|' + G.coins + '|' + G.score + '|' + Math.floor(G.time) +
      '|' + P.shield + '|' + G.combo + '|' + Math.round(P.fever) + '|' + P.power + '|' + G.skin;
    if (!force && key === hudCache) return;
    hudCache = key;
    var h = '';
    var maxShow = Math.max(G.maxHearts, P.hearts);
    for (var i = 0; i < maxShow; i += 1) h += '<span class="' + (i < P.hearts ? '' : 'is-off') + '">♥</span>';
    var hEl = $('#hearts');
    if (hEl) hEl.innerHTML = h;
    var sh = '';
    for (var s = 0; s < P.shield; s += 1) sh += '<span>🛡️</span>';
    var shEl = $('#hudShield');
    if (shEl) shEl.innerHTML = sh;
    var cEl = $('#hudCombo');
    if (cEl) {
      cEl.hidden = G.combo < 2;
      cEl.textContent = G.combo + 'x';
    }
    var fEl = $('#feverFill');
    if (fEl) fEl.style.width = Math.round(P.fever) + '%';
    var fT = $('#feverTxt');
    if (fT) fT.textContent = P.feverT > 0 ? '피버 ' + P.feverT.toFixed(1) + 's' : (P.fever >= 100 ? '피버 준비!' : '피버 ' + Math.round(P.fever) + '%');
    var sEl = $('#hudScore');
    if (sEl) sEl.textContent = G.score;
    var coEl = $('#hudCoins');
    if (coEl) coEl.textContent = G.coins;
    var tEl = $('#hudTime');
    if (tEl) tEl.textContent = fmtTime(G.time);
    var stEl = $('#hudStage');
    if (stEl) stEl.textContent = 'S' + (G.stage + 1);
    var nm = $('#hudName');
    if (nm) nm.textContent = (SKINS[G.skin] || SKINS.mint).name;
    var pw = $('#hudPower');
    if (pw) pw.textContent = P.power === 'fire' ? '🔥 파이어' : (P.power === 'big' ? '🍄 거대' : '');
    var dv = $('#hudDash');
    if (dv) dv.classList.toggle('is-on', P.dash > 0.55);
    drawPortraitCanvas();
  }

  function updatePartnerHud() {
    var o = G.partner;
    var box = $('#partner');
    if (!box) return;
    if (!G.online || !o) { box.hidden = true; return; }
    box.hidden = false;
    var n = $('#partnerName');
    if (n) n.textContent = o.name || '짝꿍';
    var st = $('#partnerStage');
    if (st) st.textContent = o.stage || 1;
    var co = $('#partnerCoins');
    if (co) co.textContent = (typeof o.coins === 'number' ? o.coins : 0);
    var h = '';
    var hp = typeof o.hearts === 'number' ? o.hearts : 3;
    for (var i = 0; i < 5; i += 1) h += '<span class="' + (i < hp ? '' : 'is-off') + '">♥</span>';
    var ph = $('#partnerHearts');
    if (ph) ph.innerHTML = h;
    box.classList.toggle('is-ahead', (o.stage || 1) > G.stage + 1);
  }

  /* ══════════════════ 결과 ══════════════════ */
  function saveBest(cleared) {
    var changed = false;
    if (G.score > SAVE.best) { SAVE.best = G.score; changed = true; }
    if (cleared) {
      if (!SAVE.bestTime || G.time < SAVE.bestTime) SAVE.bestTime = Math.round(G.time * 10) / 10;
      changed = true;
    }
    if (changed) writeSave();
    if (window.JANet) {
      window.JANet.submitBest({ score: G.score, stage: G.stage + 1, time: Math.round(G.time * 1000) });
    }
  }

  function finishSolo() {
    G.running = false;
    G.over = true;
    G.finished = true;
    G.finishTime = G.time;
    saveBest(true);
    SFX.clear();
    renderResult('clear');
  }

  function finishRace() {
    G.finished = true;
    G.finishTime = G.time;
    G.running = false;
    G.over = true;
    saveBest(true);
    unlockAchv('race');
    if (G.online && window.JANet) {
      window.JANet.sendResult(G.online.code, {
        time: Math.round(G.time * 1000), coins: G.coins, score: G.score, at: window.JANet.now()
      });
    }
    renderResult('race');
  }

  function endRun(cleared) {
    G.running = false;
    G.over = true;
    G.finished = false;
    saveBest(false);
    renderResult(cleared ? 'clear' : 'fail');
  }

  function renderResult(kind) {
    hideSheets();
    var sp = $('#splash');
    if (sp) sp.classList.remove('is-on');
    var hud = $('#hud');
    if (hud) hud.hidden = true;
    var pad = $('#pad');
    if (pad) pad.hidden = true;
    var res = $('#result');
    if (res) res.hidden = false;
    var kicker = $('#resKicker');
    var title = $('#resTitle');
    var score = $('#resScore');
    var stats = $('#resStats');
    var bestEl = $('#resBest');
    var duel = $('#resDuel');
    var race = (kind === 'race');
    var cleared = (kind === 'clear');

    if (score) score.textContent = G.score;
    if (race) {
      if (kicker) kicker.textContent = '레이스 결과';
      if (title) title.textContent = '먼저 깃발에 닿는 쪽이 우승!';
    } else if (cleared) {
      if (kicker) kicker.textContent = '아기방 도착!';
      if (title) title.textContent = '스테이지 ' + (G.stage + 1) + ' 도착!';
    } else {
      if (kicker) kicker.textContent = '여기까지';
      if (title) title.textContent = (G.stage + 1) + ' 스테이지에서 쉬어 가요';
    }
    if (stats) {
      stats.innerHTML = '기록 <b>' + fmtTime(G.time) + '</b> · 별젤리 <b>' + G.coins + '개</b>' +
        ' · 스테이지 <b>' + (G.stage + 1) + '</b>' +
        (G.bestCombo > 1 ? ' · 최고 콤보 <b>' + G.bestCombo + 'x</b>' : '') +
        (G.deaths ? ' · 넘어짐 ' + G.deaths + '번' : '');
    }
    if (bestEl) {
      if (kind === 'clear') {
        bestEl.hidden = false;
        bestEl.textContent = '최고 점수 ★' + SAVE.best + (SAVE.bestTime ? ' · 완주 ' + fmtTime(SAVE.bestTime) : '');
      } else if (kind === 'fail') {
        bestEl.hidden = !SAVE.best;
        bestEl.textContent = SAVE.best ? '최고 점수 ★' + SAVE.best : '';
      } else {
        bestEl.hidden = true;
      }
    }
    if (duel) {
      duel.hidden = !race;
      if (race) renderDuel();
    }
    if (kind === 'clear') confettiBurst();
    var again = $('#againBtn');
    if (again) again.textContent = race ? (G.online && G.online.seat === 0 ? '같이 한 번 더' : '한 번 더') : '한 번 더';
  }

  function renderDuel() {
    var box = $('#resDuel');
    if (!box) return;
    var me = G.online || { seat: 0 };
    var myName = me.seat === 0 ? '토실빠' : '토실맘';
    var other = G.partner || {};
    var myTime = G.finished ? G.finishTime * 1000 : 0;
    var oTime = other.finished && other.finished.time ? other.finished.time : 0;
    var mine = { name: myName + ' (나)', time: myTime, coins: G.coins, score: G.score, done: !!myTime };
    var theirs = {
      name: other.name || (me.seat === 0 ? '토실맘' : '토실빠'),
      time: oTime, coins: (other.finished && other.finished.coins) || other.coins || 0,
      score: (other.finished && other.finished.score) || other.score || 0, done: !!oTime
    };
    var win = '';
    if (mine.done && theirs.done) {
      win = mine.time < theirs.time ? 'mine' : (mine.time > theirs.time ? 'theirs' : 'tie');
    }
    function row(who, isWin) {
      return '<div class="duel__row' + (isWin ? ' is-win' : '') + '">' +
        '<b>' + who.name + '</b>' +
        '<em>' + (who.done ? fmtTimeMs(who.time) : '달리는 중') + '</em>' +
        '<span>✦' + who.coins + ' · ' + who.score + '점</span></div>';
    }
    var say;
    if (!G.partner && mine.done) say = '혼자 끝까지 완주했어요!';
    else if (!theirs.done && mine.done) say = '짝꿍이 아직 달리는 중이에요 · 결과를 기다려요';
    else if (theirs.done && !mine.done) say = '짝꿍이 먼저 도착했어요 · 끝까지 달려 봐요';
    else if (win === 'mine') say = '이번 레이스는 ' + myName + ' 승리! 🏆';
    else if (win === 'theirs') say = '이번 레이스는 ' + theirs.name + ' 승리!';
    else if (win === 'tie') say = '동시에 도착! 무승부';
    else say = '둘 다 쉬는 중이에요';
    box.innerHTML = row(mine, win === 'mine') + row(theirs, win === 'theirs') +
      '<p class="duel__say">' + say + '</p>';
  }

  /* ══════════════════ 온라인 방 ══════════════════ */
  var O = null, unsub = null;
  function openRoom() {
    hideSheets();
    var room = $('#room');
    if (room) room.hidden = false;
    var j = $('#roomJoin');
    if (j) j.hidden = false;
    var l = $('#roomLobby');
    if (l) l.hidden = true;
    var m0 = $('#roomMsg');
    if (m0) m0.innerHTML = '방을 만들면 4자리 코드가 나와요.<br>상대는 코드나 초대 링크로 들어와요.';
    var m = /[?&]room=([A-Za-z0-9]{4})/.exec(location.search || '');
    if (m && window.JANet) {
      var c = window.JANet.safeCode(m[1]);
      if (c) doJoin(c, true);
    }
  }

  function createRoomNow() {
    var msg = $('#roomMsg');
    if (!window.JANet) { if (msg) msg.textContent = '지금은 연결이 안 되네요. 혼자 달려 볼까요?'; return; }
    if (msg) msg.textContent = '방을 만드는 중…';
    window.JANet.createRoom().then(function (r) {
      O = { code: r.code, seat: 0, host: true };
      roomView(r.code);
      if (msg) msg.innerHTML = '방이 열렸어요! 코드를 짝꿍에게 알려 주세요.';
      watchRoom(r.code);
      SFX.ui();
    }).catch(function (e) {
      if (msg) msg.textContent = '방을 만들지 못했어요. 잠시 뒤 다시 해 보세요.';
      console.warn(e);
    });
  }

  function doJoin(code) {
    if (!window.JANet) return;
    var msg = $('#roomMsg');
    if (msg) msg.textContent = '방에 들어가는 중…';
    window.JANet.joinRoom(code).then(function (r) {
      if (!r.ok) { if (msg) msg.textContent = r.reason || '들어가지 못했어요'; return; }
      O = { code: r.code, seat: r.seat, host: r.seat === 0 };
      roomView(r.code);
      if (msg) msg.innerHTML = r.seat === 0 ? '방이 열렸어요! 코드를 짝꿍에게 알려 주세요.' : '방에 들어왔어요. 방장이 출발하면 같이 달려요.';
      watchRoom(r.code);
      SFX.ui();
    });
  }

  function roomView(code) {
    var j = $('#roomJoin');
    if (j) j.hidden = true;
    var l = $('#roomLobby');
    if (l) l.hidden = false;
    var cb = $('#roomCodeBig');
    if (cb) cb.textContent = code;
  }

  function watchRoom(code) {
    if (unsub) { unsub(); unsub = null; }
    if (!window.JANet) return;
    window.JANet.armPresence(code);
    unsub = window.JANet.watchRoom(code, function (room) {
      if (!room) return;
      G.room = room;
      var me = window.JANet.uid();
      var players = room.players || {};
      var other = null, otherName = '';
      Object.keys(players).forEach(function (k) {
        if (k !== me) {
          other = players[k];
          otherName = players[k] && players[k].name ? players[k].name : '';
        }
      });
      if (other) {
        other.name = otherName || (other.seat === 0 ? '토실빠' : '토실맘');
        if (other.finished && G.running && !G.finished && !G.partnerDone) {
          G.partnerDone = true;
          banner('짝꿍이 먼저 도착했어요!\n끝까지 달려 봐요');
        }
        G.partner = other;
        G.hadPartner = true;
        updatePartnerHud();
        var res = $('#result');
        if (res && !res.hidden) renderDuel();
      } else {
        if (G.running && G.hadPartner && !G.partnerDone) {
          G.partnerDone = true;
          banner('짝꿍이 나갔어요\n혼자 끝까지 달려 봐요');
        }
        G.partner = null;
        G.partnerPrev = null;
        updatePartnerHud();
      }

      var list = $('#roomPlayers');
      var lobby = $('#roomLobby');
      if (list && lobby && !lobby.hidden) {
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
        var isHost = room.meta && room.meta.host === me;
        var startBtn = $('#roomStart');
        if (startBtn) {
          startBtn.disabled = !(full && isHost);
          startBtn.textContent = full ? (isHost ? '같이 출발!' : '방장이 출발하길 기다려요') : '짝꿍을 기다리는 중';
        }
        var wait = $('#roomWait');
        if (wait) wait.hidden = !(full && !isHost);
      }

      if (room.meta && room.meta.status === 'play' && room.meta.startedAt && room.meta.startedAt !== G.lastStartAt) {
        G.lastStartAt = room.meta.startedAt;
        if (O) {
          beginRun(room.meta.seed || 1, 0, { code: O.code, seat: O.seat });
        }
      }
    });
  }

  function leaveRoom() {
    if (unsub) { unsub(); unsub = null; }
    if (O && window.JANet) window.JANet.leave(O.code);
    O = null;
    G.online = null;
    G.room = null;
    G.partner = null;
    G.partnerPrev = null;
    var box = $('#partner');
    if (box) box.hidden = true;
  }

  function sendState(force) {
    if (!G.online || !window.JANet || !P) return;
    var now = performance.now();
    if (!force && now - G.sentAt < 120) return;
    G.sentAt = now;
    var o = {
      x: Math.round(P.x), y: Math.round(P.y), stage: G.stage + 1,
      coins: G.coins, hearts: P.hearts, score: G.score, skin: G.skin,
      name: G.online.seat === 0 ? '토실빠' : '토실맘',
      at: window.JANet.now()
    };
    if (G.finished) o.finished = { time: Math.round(G.finishTime * 1000), coins: G.coins, score: G.score };
    window.JANet.sendPlayer(G.online.code, o);
  }

  /* ══════════════════ 화면·시트 ══════════════════ */
  function hideSheets() {
    ['#room', '#pause', '#result', '#slot', '#dex'].forEach(function (s) {
      var el = $(s);
      if (el) el.hidden = true;
    });
    G.slotOpen = false;
  }

  function togglePause() {
    if (!G.running || G.slotOpen) return;
    var pa = $('#pause');
    if (!pa) return;
    if (!pa.hidden) { pa.hidden = true; G.paused = false; return; }
    G.paused = true;
    IN.left = false; IN.right = false; IN.down = false; releaseJump();
    pa.hidden = false;
  }

  function renderSplash() {
    var b = $('#spBest');
    if (b) b.textContent = SAVE.best;
    var t = $('#spTime');
    if (t) t.textContent = SAVE.bestTime ? fmtTime(SAVE.bestTime) : '—';
    var total = 0;
    for (var i = 0; i < 3; i += 1) total += SAVE.clears[i] || 0;
    var c = $('#spClears');
    if (c) c.textContent = total;
    var sb = $('#soundBtn');
    if (sb) {
      sb.setAttribute('aria-pressed', SAVE.sound ? 'true' : 'false');
      sb.textContent = SAVE.sound ? '🔊' : '🔇';
    }
    var deckCount = 0;
    for (var k = 0; k < ACHV.length; k += 1) if (SAVE.achv[ACHV[k].id]) deckCount += 1;
    var dc = $('#dexCount');
    if (dc) dc.textContent = deckCount + ' / ' + ACHV.length;
    renderSkinPick();
    renderDiffPick();
    renderStagePick();
    renderDex();
    drawLobbyArt();
  }

  function renderSkinPick() {
    $$('#skinPick .skin').forEach(function (el) {
      var id = el.getAttribute('data-skin');
      el.classList.toggle('is-on', id === SAVE.skin);
      el.setAttribute('aria-pressed', id === SAVE.skin ? 'true' : 'false');
      drawSkinFace(el.querySelector('canvas'), id);
    });
  }

  function drawSkinFace(cv, skin) {
    if (!cv || !cv.getContext) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var box = 40;
    if (cv.width !== Math.round(box * dpr)) {
      cv.width = Math.round(box * dpr);
      cv.height = Math.round(box * dpr);
    }
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    A.drawPortrait(ctx, box, skin, 'normal', 0.4);
  }

  function renderDiffPick() {
    $$('#diffPick .diff').forEach(function (el) {
      el.classList.toggle('is-on', el.getAttribute('data-diff') === SAVE.diff);
      el.setAttribute('aria-pressed', el.getAttribute('data-diff') === SAVE.diff ? 'true' : 'false');
    });
  }

  /* 시작 스테이지 — 도달한 곳까지만 고를 수 있다 (갈수록 길어지는 무한 스테이지) */
  function renderStagePick() {
    var btns = $('#stageChips');
    if (!btns) return;
    var unlocked = clamp(SAVE.maxStage || 1, 1, 12);
    var prev = btns.querySelector('.spick.is-on');
    var cur = prev ? Number(prev.getAttribute('data-stage')) : 1;
    if (cur > unlocked) cur = unlocked;
    var html = '';
    for (var i = 1; i <= unlocked; i += 1) {
      html += '<button class="spick' + (i === cur ? ' is-on' : '') + '" type="button" data-stage="' + i + '" aria-pressed="' + (i === cur ? 'true' : 'false') + '">' + i + '</button>';
    }
    btns.innerHTML = html;
    $$('#stageChips .spick').forEach(function (btn) {
      btn.addEventListener('click', function () {
        $$('#stageChips .spick').forEach(function (b) { b.classList.remove('is-on'); });
        btn.classList.add('is-on');
        var lab = $('#stageLabel');
        if (lab) lab.textContent = '시작 스테이지 · ' + stageName(Number(btn.getAttribute('data-stage')) - 1);
        SFX.ui();
      });
    });
    var lab2 = $('#stageLabel');
    if (lab2) lab2.textContent = '시작 스테이지 · ' + stageName(cur - 1);
  }

  function renderDex() {
    var grid = $('#dexGrid');
    if (!grid) return;
    var html = '';
    for (var i = 0; i < ACHV.length; i += 1) {
      var d = ACHV[i];
      var got = !!SAVE.achv[d.id];
      html += '<li class="badge' + (got ? ' is-got' : '') + '" title="' + d.desc + '">' +
        '<i aria-hidden="true">' + (got ? d.emoji : '🔒') + '</i>' +
        '<b>' + d.name + '</b><small>' + d.desc + '</small></li>';
    }
    grid.innerHTML = html;
    var deckCount = 0;
    for (var k = 0; k < ACHV.length; k += 1) if (SAVE.achv[ACHV[k].id]) deckCount += 1;
    var dc = $('#dexCount');
    if (dc) dc.textContent = deckCount + ' / ' + ACHV.length;
  }

  /* 시작 화면 미리보기 — 세 토실이가 들판에 서 있는 그림을 직접 그린다 */
  function drawLobbyArt() {
    var cv = $('#lobbyArt');
    if (!cv) return;
    var ctx = cv.getContext('2d');
    if (!ctx) return;
    var W = cv.clientWidth || 360;
    var H = Math.round(W * 0.50);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    cv.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#A9DCFB');
    g.addColorStop(0.55, '#E3F4FF');
    g.addColorStop(1, '#FFF6E6');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    var sx = W * 0.82, sy = H * 0.20, sr = Math.max(14, H * 0.11);
    var sg = ctx.createRadialGradient(sx, sy, sr * 0.2, sx, sy, sr * 2.6);
    sg.addColorStop(0, 'rgba(255,250,220,.98)');
    sg.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(sx, sy, sr * 2.6, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    [[0.14, 0.20, 1], [0.52, 0.13, 0.8]].forEach(function (c) {
      var cx = W * c[0], cy = H * c[1], s = c[2] * (H / 150);
      ctx.beginPath();
      ctx.arc(cx, cy, 12 * s, 0, Math.PI * 2);
      ctx.arc(cx + 12 * s, cy - 5 * s, 10 * s, 0, Math.PI * 2);
      ctx.arc(cx + 24 * s, cy + 1 * s, 11 * s, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = '#CDEBD8';
    ctx.beginPath(); ctx.arc(W * 0.20, H * 0.96, W * 0.30, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#B6E2C6';
    ctx.beginPath(); ctx.arc(W * 0.78, H * 0.99, W * 0.34, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#8FD6A2';
    ctx.fillRect(0, H * 0.90, W, H * 0.12);

    /* 세 토실이 */
    var Hc = H * 0.36;
    var baseY = H * 0.905;
    var xs = [W * 0.28, W * 0.52, W * 0.76];
    var ids = ['mint', 'blue', 'red'];
    for (var i = 0; i < 3; i += 1) {
      A.drawTosil(ctx, {
        x: xs[i], y: baseY, H: Hc * (i === 1 ? 1.06 : 1),
        skin: ids[i], face: 1, pose: i === 1 ? 'jump' : 'stand',
        t: performance.now() / 1000 + i, shadow: true
      });
    }
    /* 별젤리 몇 개 */
    for (var c2 = 0; c2 < 5; c2 += 1) {
      A.drawCoin(ctx, W * (0.08 + c2 * 0.035), H * (0.55 + (c2 % 2) * 0.10), performance.now() / 1000, c2);
    }
  }

  /* ══════════════════ 프레임 ══════════════════ */
  var rafOn = false;
  function requestFrame() {
    if (rafOn) return;
    rafOn = true;
    G.lastFrame = performance.now();
    requestAnimationFrame(frame);
  }
  function frame(now) {
    rafOn = false;
    var dt = (now - G.lastFrame) / 1000;
    G.lastFrame = now;
    if (!(dt > 0)) dt = 0.016;
    dt = Math.min(0.05, dt);
    T += dt;
    if (G.running && !G.paused && !G.over) update(dt);
    draw();
    if (G.running && !G.paused && !G.over) requestFrame();
    else if (!G.over) requestFrame();
  }

  /* ══════════════════ 버튼 연결 ══════════════════ */
  function bindUi() {
    var sb = $('#soundBtn');
    if (sb) {
      sb.addEventListener('click', function () {
        SAVE.sound = !SAVE.sound;
        writeSave();
        sb.setAttribute('aria-pressed', SAVE.sound ? 'true' : 'false');
        sb.textContent = SAVE.sound ? '🔊' : '🔇';
        if (SAVE.sound) SFX.ui();
      });
    }

    $$('#skinPick .skin').forEach(function (btn) {
      btn.addEventListener('click', function () {
        SAVE.skin = btn.getAttribute('data-skin');
        writeSave();
        G.skin = SAVE.skin;
        renderSkinPick();
        SFX.ui();
        drawLobbyArt();
      });
    });

    $$('#diffPick .diff').forEach(function (btn) {
      btn.addEventListener('click', function () {
        SAVE.diff = btn.getAttribute('data-diff');
        writeSave();
        G.diff = SAVE.diff;
        renderDiffPick();
        SFX.ui();
      });
    });

    $$('#modePick .mode').forEach(function (btn) {
      btn.addEventListener('click', function () {
        $$('#modePick .mode').forEach(function (b) { b.classList.remove('is-on'); });
        btn.classList.add('is-on');
        var online = btn.getAttribute('data-mode') === 'online';
        var sp = $('#stagePick');
        if (sp) sp.style.display = online ? 'none' : '';
        SFX.ui();
      });
    });

    $$('#stagePick .spick').forEach(function (btn) {
      btn.addEventListener('click', function () {
        $$('#stagePick .spick').forEach(function (b) { b.classList.remove('is-on'); });
        btn.classList.add('is-on');
        SFX.ui();
      });
    });

    var dexBtn = $('#dexBtn');
    if (dexBtn) dexBtn.addEventListener('click', function () {
      var d = $('#dex');
      if (d) d.hidden = false;
      renderDex();
      SFX.ui();
    });
    var dexClose = $('#dexClose');
    if (dexClose) dexClose.addEventListener('click', function () {
      var d = $('#dex');
      if (d) d.hidden = true;
    });

    var start = $('#startBtn');
    if (start) {
      start.addEventListener('click', function () {
        ac();
        G.skin = SAVE.skin;
        G.diff = SAVE.diff;
        var on = $('#modePick .mode.is-on');
        var mode = on ? on.getAttribute('data-mode') : 'solo';
        if (mode === 'online') { SFX.ui(); openRoom(); return; }
        leaveRoom();
        var pick = $('#stagePick .spick.is-on');
        var st = pick ? Number(pick.getAttribute('data-stage')) - 1 : 0;
        beginRun(window.JANet ? window.JANet.newSeed() : Math.floor(rnd() * 1e6), clamp(st, 0, Math.max(0, SAVE.maxStage - 1)), null);
      });
    }

    var rc = $('#roomCreate');
    if (rc) rc.addEventListener('click', function () { ac(); createRoomNow(); });
    var rj = $('#roomJoinBtn');
    if (rj) rj.addEventListener('click', function () {
      var v = $('#roomCode').value;
      var c = window.JANet ? window.JANet.safeCode(v) : null;
      if (!c) { var m = $('#roomMsg'); if (m) m.textContent = '방 코드 4자리를 확인해 주세요'; return; }
      doJoin(c);
    });
    var rci = $('#roomCode');
    if (rci) {
      rci.addEventListener('keydown', function (e) { if (e.key === 'Enter' && rj) rj.click(); });
      rci.addEventListener('input', function () { rci.value = rci.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 4); });
    }
    var rcp = $('#roomCopy');
    if (rcp) rcp.addEventListener('click', function () {
      var code = O ? O.code : $('#roomCodeBig').textContent;
      var url = location.origin + location.pathname + '?room=' + code;
      copyText(url).then(function () {
        var m = $('#roomMsg');
        if (m) m.textContent = '초대 링크를 복사했어요! 짝꿍에게 붙여 넣어 주세요.';
        SFX.ui();
      }).catch(function () {
        var m = $('#roomMsg');
        if (m) m.textContent = '링크: ' + url;
      });
    });
    var rstart = $('#roomStart');
    if (rstart) rstart.addEventListener('click', function () {
      if (!O || !window.JANet) return;
      if (!G.room || Object.keys(G.room.players || {}).length < 2) {
        var m = $('#roomMsg');
        if (m) m.textContent = '짝꿍이 들어오길 기다리는 중이에요';
        return;
      }
      window.JANet.patch(O.code, {
        'meta/status': 'play',
        'meta/seed': window.JANet.newSeed(),
        'meta/startedAt': window.JANet.now(),
        'meta/startSkin': SAVE.skin
      });
      SFX.ui();
    });
    var rleave = $('#roomLeave');
    if (rleave) rleave.addEventListener('click', function () {
      leaveRoom();
      var j = $('#roomJoin');
      if (j) j.hidden = false;
      var l = $('#roomLobby');
      if (l) l.hidden = true;
      var m = $('#roomMsg');
      if (m) m.textContent = '방에서 나왔어요.';
    });
    var rclose = $('#roomClose');
    if (rclose) rclose.addEventListener('click', function () { var r = $('#room'); if (r) r.hidden = true; });
    var rsolo = $('#roomSolo');
    if (rsolo) rsolo.addEventListener('click', function () {
      leaveRoom();
      beginRun(window.JANet ? window.JANet.newSeed() : Math.floor(rnd() * 1e6), 0, null);
    });

    var pbt = $('#pauseBtn');
    if (pbt) pbt.addEventListener('click', function () { SFX.ui(); togglePause(); });
    var rb = $('#resumeBtn');
    if (rb) rb.addEventListener('click', function () { var p = $('#pause'); if (p) p.hidden = true; G.paused = false; });
    var rst = $('#restartBtn');
    if (rst) rst.addEventListener('click', function () {
      var p = $('#pause');
      if (p) p.hidden = true;
      G.paused = false;
      G.time = G.stageTime;
      loadStage(G.stage, true, false);
      G.running = true;
      G.over = false;
      G.clearing = false;
    });
    var qb = $('#quitBtn');
    if (qb) qb.addEventListener('click', function () {
      var p = $('#pause');
      if (p) p.hidden = true;
      G.paused = false;
      if (G.online) { endRun(false); leaveRoom(); }
      else endRun(false);
    });

    var feverBtn = $('#feverBtn');
    if (feverBtn) feverBtn.addEventListener('click', function () { tryFever(); });
    var fireBtn = $('#fireBtn');
    if (fireBtn) fireBtn.addEventListener('click', function () { shootFire(); });

    var slotGo = $('#slotGo');
    if (slotGo) slotGo.addEventListener('click', closeSlot);

    var again = $('#againBtn');
    if (again) again.addEventListener('click', function () {
      SFX.ui();
      if (G.online) {
        if (G.online.seat === 0 && window.JANet) {
          var patch = {
            'meta/status': 'play',
            'meta/seed': window.JANet.newSeed(),
            'meta/startedAt': window.JANet.now()
          };
          Object.keys((G.room && G.room.players) || {}).forEach(function (k) {
            patch['players/' + k + '/finished'] = null;
          });
          window.JANet.patch(G.online.code, patch);
        } else {
          banner('방장이 다시 출발하길 기다려요');
        }
        return;
      }
      beginRun(window.JANet ? window.JANet.newSeed() : Math.floor(rnd() * 1e6), 0, null);
    });
    var home = $('#homeBtn');
    if (home) home.addEventListener('click', function () {
      SFX.ui();
      if (G.online) leaveRoom();
      G.running = false;
      G.over = false;
      G.paused = false;
      hideSheets();
      var hud = $('#hud');
      if (hud) hud.hidden = true;
      var pad = $('#pad');
      if (pad) pad.hidden = true;
      var sp = $('#splash');
      if (sp) sp.classList.add('is-on');
      renderSplash();
      requestFrame();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && G.running && !G.paused && !G.slotOpen) {
        G.paused = true;
        IN.left = false; IN.right = false; IN.down = false; releaseJump();
        var p = $('#pause');
        if (p) p.hidden = false;
      }
    });

    window.addEventListener('resize', function () {
      onResize();
      if ($('#splash') && $('#splash').classList.contains('is-on')) drawLobbyArt();
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () {
        onResize();
        drawLobbyArt();
      }, 220);
    });
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (res, rej) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        res();
      } catch (e) { rej(e); }
    });
  }

  /* ══════════════════ 크기 ══════════════════ */
  function onResize() {
    if (!CV) return;
    var w = CV.clientWidth || 320;
    var h = CV.clientHeight || 300;
    DPR = Math.min(2, window.devicePixelRatio || 1);
    CV.width = Math.round(w * DPR);
    CV.height = Math.round(h * DPR);
    CW = CV.width;
    CH = CV.height;
    var aspect = w / h;
    /* 보이는 세계 폭으로 확대 비율을 정한다 — 세로 폰에서도 토실이가 작아 보이지 않게 */
    var vw;
    if (aspect >= 1.5) vw = 600;
    else if (aspect >= 1.15) vw = 500;
    else if (aspect >= 0.82) vw = 430;
    else vw = 300;
    V.w = vw;
    V.h = vw / aspect;
    K = CH / V.h;
    SKY_GRAD = null;
    if (ST) {
      cam.x = clamp(cam.x, 0, Math.max(0, ST.len - V.w));
      cam.y = GROUND_Y - V.h * 0.72;
    }
  }
  function init() {
    loadLocal();
    G.skin = SAVE.skin;
    G.diff = SAVE.diff;
    G.maxHearts = baseHearts();
    ST = buildStage(1, 0, G.diff);
    P = newPlayer(70, GROUND_Y);
    var pn = $('#partner');
    if (pn) pn.hidden = true;
    onResize();
    setTimeout(onResize, 120);
    window.addEventListener('load', onResize);
    initPortrait();
    renderSplash();
    bindUi();
    bindKeys();
    bindPad();
    bindStick();
    requestFrame();

    /* 시작 화면 그림이 살아 있게 (세 토실이가 살짝 움직임) */
    setInterval(function () {
      var sp = $('#splash');
      if (sp && sp.classList.contains('is-on')) drawLobbyArt();
    }, 220);

    /* 크레용 토실이 그림이 다 불러와지면 카드·초상화를 그 그림으로 다시 그린다 */
    window.addEventListener('ja-sprites', function () {
      renderSkinPick();
      drawLobbyArt();
      drawPortraitCanvas(true);
    });

    if (window.JANet) {
      window.JANet.ready();
      window.JANet.familyBest().then(function (b) {
        if (!b) return;
        var el = $('#famBest');
        if (!el) return;
        el.hidden = false;
        el.textContent = '가족 최고 기록 · ★' + b.score + ' (S' + b.stage + ')';
      });
      window.JANet.loadSave().then(function (remote) {
        if (!remote) return;
        var changed = false;
        if (typeof remote.best === 'number' && remote.best > SAVE.best) { SAVE.best = remote.best; changed = true; }
        if (typeof remote.bestTime === 'number' && remote.bestTime > 0 && (!SAVE.bestTime || remote.bestTime < SAVE.bestTime)) {
          SAVE.bestTime = remote.bestTime; changed = true;
        }
        if (remote.clears) {
          for (var i = 0; i < 3; i += 1) {
            var rr2 = Number(remote.clears[i]) || 0;
            if (rr2 > (SAVE.clears[i] || 0)) { SAVE.clears[i] = rr2; changed = true; }
          }
        }
        if (changed) { writeSave(); renderSplash(); }
      });
    }

    var rm = /[?&]room=([A-Za-z0-9]{4})/.exec(location.search || '');
    if (rm && window.JANet && window.JANet.safeCode(rm[1])) {
      $$('#modePick .mode').forEach(function (b) {
        b.classList.toggle('is-on', b.getAttribute('data-mode') === 'online');
      });
      var sp2 = $('#stagePick');
      if (sp2) sp2.style.display = 'none';
      openRoom();
    }

    /* 확인용 (주소에 ?qa= 가 있을 때만) */
    if (/[?&]qa=/.test(location.search || '')) {
      window.JAQA = {
        G: G,
        get P() { return P; },
        get ST() { return ST; },
        ACHV: ACHV,
        start: function (stage, diff) {
          if (diff && DIFFS[diff]) { G.diff = diff; SAVE.diff = diff; renderDiffPick(); }
          G.maxHearts = baseHearts();
          beginRun(20261201, stage || 0, null);
        },
        startRace: function (code, seat) { beginRun(20261201, 0, { code: code, seat: seat || 0 }); },
        skin: function (id) {
          if (SKINS[id]) { SAVE.skin = id; G.skin = id; renderSkinPick(); }
        },
        state: function () {
          return {
            x: Math.round(P.x), y: Math.round(P.y), vx: Math.round(P.vx), vy: Math.round(P.vy),
            grounded: P.grounded, hearts: P.hearts, stage: G.stage + 1, score: G.score,
            coins: G.coins, time: Math.round(G.time * 100) / 100, running: G.running, over: G.over,
            skin: G.skin, diff: G.diff, power: P.power, crouch: P.crouch, pound: P.pound,
            dash: Math.round(P.dash * 100) / 100, fever: Math.round(P.fever), star: Math.round(P.star * 10) / 10,
            axis: Math.round((IN.axis || 0) * 100) / 100,
            shield: P.shield, combo: G.combo, slot: G.slotOpen, clearing: G.clearing,
            flagX: ST.flagX, len: ST.len, poleH: ST.poleH,
            enemies: ST.enemies.filter(function (e) { return e.alive; }).length,
            items: ST.items.length, blocks: ST.blocks.filter(function (b) { return !b.broken; }).length,
            spikes: ST.spikes.length, springs: ST.springs.length,
            moving: ST.solids.filter(function (s) { return s.kind === 'move'; }).length,
            cloudPlats: ST.solids.filter(function (s) { return s.kind === 'cloud'; }).length,
            achv: Object.keys(SAVE.achv).length
          };
        },
        hold: function (what, on) {
          if (what === 'left') IN.left = !!on;
          if (what === 'right') IN.right = !!on;
          if (what === 'down') { if (on) pressDown(); else releaseDown(); }
          if (what === 'jump') { if (on) pressJump(); else releaseJump(); }
        },
        jump: function () { pressJump(); setTimeout(releaseJump, 240); },
        pound: function () { pressDown(); setTimeout(releaseDown, 120); },
        crouch: function (on) { if (on) pressDown(); else releaseDown(); },
        fever: function () { P.fever = 100; tryFever(); },
        fire: function () { shootFire(); },
        give: function (kind) { collect({ kind: kind, x: P.x, y: P.y - 20 }); },
        put: function (x, y) { P.x = x; if (y) P.y = y; P.vx = 0; P.vy = 0; },
        toEnd: function () { P.x = ST.flagX + 10; P.y = GROUND_Y; },
        highFlag: function () { P.x = ST.flagX + 6; P.y = GROUND_Y - ST.poleH + 22; P.grounded = false; P.vy = 0; },
        setStage: function (i) { G.stage = i; loadStage(i, true, true); },
        heart: function (n) { P.hearts = n; updateHud(true); },
        bonkNearest: function () {
          var b = null;
          for (var i = 0; i < ST.blocks.length; i += 1) {
            if (ST.blocks[i].kind === 'q' && !ST.blocks[i].broken) { b = ST.blocks[i]; break; }
          }
          if (b) { P.x = b.x + b.w / 2; P.y = b.y + b.h + P.h; P.vy = -420; }
        },
        poundBlock: function () {
          var b = null;
          for (var i = 0; i < ST.blocks.length; i += 1) {
            if (ST.blocks[i].kind === 'brick' && !ST.blocks[i].broken) { b = ST.blocks[i]; break; }
          }
          if (b) { P.x = b.x + b.w / 2; P.y = b.y + b.h + P.h + 40; P.vy = 400; groundPound(); }
        },
        slotNow: function () { if (G.slotCb) openSlot(G.slotCb); },
        view: function () {
          return { V: { w: Math.round(V.w), h: Math.round(V.h) }, cam: { x: Math.round(cam.x), y: Math.round(cam.y) }, K: Math.round(K * 100) / 100, cw: CW, ch: CH };
        },
        pause: function () { G.paused = true; }
      };
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
