/* 토실이 비행기 슈팅 — 파스텔 하늘 종스크롤 아케이드
   ────────────────────────────────────────────────────────────────
   · 비행기를 탄 토실이: 화면을 끌면 따라오고, 총은 알아서 나간다.
   · 구름 몬스터 · 졸음 폭탄을 물리치고 별젤리를 모은다.
   · 스테이지마다 끝에 미니 보스, 5 이후로는 끝없이 이어진다.
   · 모은 별젤리로 유모차(이동·연사) · 카시트(체력·실드) · 젖병(확산탄)을 산다.
   · 저장: localStorage + Firebase(tosil_story/playroom/shooter)
   · 둘이 온라인: 4자리 방 코드, 같은 시드의 하늘, 서로의 비행기·하트·점수,
     함께 깎는 보스 체력, 결과 카드와 재대결.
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

  /* ══════════════════ 저장 ══════════════════ */
  var SAVE_KEY = 'shooter.save.v1';
  var SAVE = { v: 1, points: 0, upg: { stroller: 0, carseat: 0, bottle: 0 }, best: { score: 0, stage: 1 }, sound: true };

  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          SAVE.points = Math.max(0, Math.floor(o.points || 0));
          SAVE.upg.stroller = clamp(Math.floor((o.upg && o.upg.stroller) || 0), 0, 5);
          SAVE.upg.carseat = clamp(Math.floor((o.upg && o.upg.carseat) || 0), 0, 5);
          SAVE.upg.bottle = clamp(Math.floor((o.upg && o.upg.bottle) || 0), 0, 5);
          SAVE.best.score = Math.max(0, Math.floor((o.best && o.best.score) || 0));
          SAVE.best.stage = Math.max(1, Math.floor((o.best && o.best.stage) || 1));
          SAVE.sound = o.sound !== false;
        }
      }
    } catch (e) { }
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

  /* ══════════════════ 장비 ══════════════════ */
  var UP = {
    stroller: {
      name: '유모차', ico: '🍼', sub: '기체 · 부스터',
      costs: [60, 120, 200, 320, 460],
      now: function (lv) { return '이동 ' + Math.round(100 + 14 * lv) + '% · 연사 ' + (0.27 * (1 - 0.05 * lv)).toFixed(2) + '초'; },
      next: function (lv) { return '이동 ' + Math.round(114 + 14 * lv) + '% · 연사 ' + (0.27 * (1 - 0.05 * (lv + 1))).toFixed(2) + '초'; }
    },
    carseat: {
      name: '카시트', ico: '🧺', sub: '방어막 · 내구도',
      costs: [70, 130, 210, 330, 470],
      now: function (lv) { return '하트 ' + (3 + lv) + '개 · 실드 ' + Math.floor(lv / 2) + '개'; },
      next: function (lv) { return '하트 ' + (4 + lv) + '개 · 실드 ' + Math.floor((lv + 1) / 2) + '개'; }
    },
    bottle: {
      name: '젖병', ico: '✨', sub: '무기 · 레이저',
      costs: [80, 150, 240, 360, 520],
      now: function (lv) { return shotsFor(lv).length + '줄 탄 · 공격 ' + dmgFor(lv); },
      next: function (lv) { return shotsFor(lv + 1).length + '줄 탄 · 공격 ' + dmgFor(lv + 1); }
    }
  };
  function maxHearts() { return 3 + SAVE.upg.carseat; }
  function startShield() { return Math.floor(SAVE.upg.carseat / 2); }
  function fireInterval() { return Math.max(0.16, 0.27 * (1 - 0.05 * SAVE.upg.stroller)); }
  function moveSpeed() { return (0.62 + 0.09 * SAVE.upg.stroller); }   /* 화면 폭/초 */
  function dmgFor(lv) { return lv >= 4 ? 2 : 1; }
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
    o.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(a.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  var SFX = {
    shoot: function () { var n = performance.now(); if (n - lastShootSfx < 120) return; lastShootSfx = n; tone('triangle', 760, 980, 0.06, 0.018); },
    kill: function () { tone('sine', 620, 980, 0.12, 0.05); tone('triangle', 940, 1240, 0.1, 0.03, 0.04); },
    pick: function () { tone('sine', 880, 1320, 0.14, 0.05); },
    hurt: function () { tone('sawtooth', 240, 120, 0.28, 0.06); },
    boss: function () { tone('triangle', 180, 300, 0.5, 0.05); tone('sine', 120, 90, 0.6, 0.05, 0.1); },
    clear: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone('sine', f, f, 0.22, 0.05, i * 0.09); }); },
    over: function () { [523, 440, 349, 262].forEach(function (f, i) { tone('sine', f, f * 0.98, 0.3, 0.05, i * 0.13); }); },
    ui: function () { tone('sine', 660, 880, 0.07, 0.03); }
  };

  /* ══════════════════ 화면·좌표 ══════════════════ */
  var canvas = $('#game'), ctx = canvas.getContext('2d');
  var wrap = $('#stageWrap');
  var V = { w: 1000, h: 640, scale: 1, dpr: 1 };
  /* 화면비와 무관하게 그림·판정 크기를 잡는 기준 길이 */
  function VS() { return Math.min(V.w, V.h * 0.72); }
  var planeImg = new Image();
  var planeReady = false;
  planeImg.onload = function () { planeReady = true; };
  planeImg.src = 'img/tosil-plane.webp';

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
      P.x = clamp(P.x, 0.06 * V.w, 0.94 * V.w);
      P.y = clamp(P.y, 0.2 * V.h, 0.94 * V.h);
    }
    if (!G.running) drawIdle();
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 180); });

  /* ══════════════════ 게임 상태 ══════════════════ */
  var G = {
    running: false, paused: false, over: false, mode: 'solo', online: null,
    seed: 1, stage: 1, stageT: 0, phase: 'wave', wave: null, waveIdx: 0,
    score: 0, kills: 0, time: 0, fireT: 0, clearT: 0, overT: 0,
    enemies: [], shots: [], ebullets: [], pickups: [], parts: [], pops: [], clouds: [],
    boss: null, bossDmgQ: 0, bossFlushT: 0, bossDone: false,
    shake: 0, flash: 0, lastFrame: 0, startedAt: 0,
    sentAt: 0, partner: null, partnerHeart: 0, rematchWait: false, lastStartAt: 0
  };
  var P = null;

  function newPlayer() {
    return {
      x: V.w * 0.5, y: V.h * 0.8, hp: maxHearts(), maxHp: maxHearts(), shield: startShield(),
      inv: 2.2, vx: 0, alive: true, deadT: 0, lastX: V.w * 0.5
    };
  }

  /* ══════════════════ 스테이지 만들기(같은 시드 = 같은 하늘) ══════════════════ */
  function buildStage(seed, stage) {
    var rng = mulberry((seed ^ Math.imul(stage, 2654435761)) >>> 0);
    var dur = Math.min(24 + stage * 3, 42);
    var events = [];
    var t = 1.4;
    while (t < dur - 2.2) {
      var kind = rng() < (0.12 + 0.025 * stage) ? 'bomb' : 'cloud';
      var count = 1 + Math.floor(rng() * Math.min(2 + stage, 4));
      var pattern = Math.floor(rng() * 3);
      var x0 = 0.16 + rng() * 0.68;
      for (var i = 0; i < count; i += 1) {
        var x = x0;
        if (pattern === 1) x = x0 + (i - (count - 1) / 2) * 0.15;
        events.push({
          t: t + i * 0.22, kind: kind, x: clamp(x, 0.1, 0.9),
          phase: rng() * TAU, amp: 0.01 + rng() * 0.045, freq: 0.7 + rng() * 0.7,
          rank: i
        });
      }
      t += Math.max(1.5, 2.6 - stage * 0.1) + rng() * 0.9;
    }
    return { duration: dur, events: events };
  }

  function makeClouds() {
    var rng = mulberry((G.seed ^ 0x9e3779b9) >>> 0);
    var list = [];
    for (var layer = 0; layer < 3; layer += 1) {
      var n = 3 + layer;
      for (var i = 0; i < n; i += 1) {
        list.push({
          layer: layer,
          x: rng() * V.w,
          y: rng() * V.h * 1.2 - V.h * 0.1,
          r: (0.045 + rng() * 0.055) * VS() * (1 + layer * 0.22),
          a: 0.28 + layer * 0.1 + rng() * 0.12,
          sp: (0.006 + layer * 0.008) * V.h,
          wob: rng() * TAU
        });
      }
    }
    return list;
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
    G.score = 0; G.kills = 0; G.time = 0; G.fireT = 0; G.clearT = 0; G.overT = 0;
    G.enemies = []; G.shots = []; G.ebullets = []; G.pickups = []; G.parts = []; G.pops = [];
    G.boss = null; G.bossDmgQ = 0; G.bossFlushT = 0; G.bossDone = false;
    G.shake = 0; G.flash = 0; G.partner = null; G.rematchWait = false;
    G.clouds = makeClouds();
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
    say('출발! 화면을 끌어서 토실이를 움직여요');
  }

  function startStage(n) {
    G.stage = n; G.stageT = 0; G.phase = 'wave';
    G.wave = buildStage(G.seed, n);
    G.waveIdx = 0;
    G.boss = null; G.bossDone = false;
    G.bossDmgQ = 0;
    $('#bossWrap').hidden = true;
    banner(n === 1 ? '스테이지 1\n하늘이 열렸어요' : (n === 5 ? '스테이지 5\n여기서부터 끝없는 하늘!' : '스테이지 ' + n));
    updateHud(true);
  }

  function enterBoss() {
    if (G.phase === 'boss') return;
    G.phase = 'boss';
    var hp = Math.round(26 + 18 * G.stage);
    if (G.online) hp = Math.round(hp * 1.7);
    G.boss = { x: V.w * 0.5, y: -0.16 * V.h, r: 0.2 * VS(), hp: hp, max: hp, t: 0, fire: 1.2, flash: 0, appear: 0 };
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
    var names = ['졸음 구름 대장', '뭉게뭉게 대왕', '하품 구름 군주', '별삼킨 구름', '몽글 대장', '잠꾸러기 구름왕'];
    return names[(G.stage - 1) % names.length];
  }

  function bossDefeated() {
    if (G.bossDone) return;
    G.bossDone = true;
    if (!G.boss) return;
    var bonus = 20 + 15 * G.stage;
    boom(G.boss.x, G.boss.y, 26, '#FFD9E7');
    G.boss = null;
    $('#bossWrap').hidden = true;
    G.phase = 'clear';
    G.clearT = 2.4;
    addPoints(bonus, false);
    banner('스테이지 ' + G.stage + ' 클리어!\n★ ' + bonus + ' 별젤리');
    SFX.clear();
    if (P.hp < P.maxHp && G.stage % 2 === 0) { P.hp += 1; }
    updateHud(true);
  }

  function endRun(byQuit) {
    if (G.over) return;
    G.over = true; G.running = false;
    P.alive = false;
    $('#hud').hidden = true;
    var bestNow = SAVE.best.score;
    var isBest = G.score > bestNow;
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

  /* ══════════════════ 점수·별젤리 ══════════════════ */
  function addPoints(n, popup) {
    if (!n) return;
    G.score += n;
    SAVE.points += n;
    if (popup) popupAt(P.x, P.y - 0.06 * V.h, '+' + n);
    updateHud();
    writeSave();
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
    P.x = clamp(drag.ox + (p.x - drag.px) * 1.18, 0.07 * V.w, 0.93 * V.w);
    P.y = clamp(drag.oy + (p.y - drag.py) * 1.18, 0.16 * V.h, 0.95 * V.h);
  });
  function endDrag() { drag = null; }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  window.addEventListener('pointerup', endDrag);

  var keys = {};
  window.addEventListener('keydown', function (e) {
    keys[e.key] = true;
    if (e.key === ' ' && G.running) { e.preventDefault(); togglePause(); }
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

    if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 3);
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 22);

    /* 키보드(데스크톱 확인용) */
    if (P && P.alive) {
      var kx = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0);
      var ky = (keys.ArrowDown || keys.s ? 1 : 0) - (keys.ArrowUp || keys.w ? 1 : 0);
      if (kx || ky) {
        P.x = clamp(P.x + kx * moveSpeed() * V.w * dt, 0.07 * V.w, 0.93 * V.w);
        P.y = clamp(P.y + ky * moveSpeed() * V.h * 0.9 * dt, 0.16 * V.h, 0.95 * V.h);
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
      ebulletsClear(dt);
      if (G.clearT <= 0) startStage(G.stage + 1);
    } else if (G.phase === 'boss') {
      updateBoss(dt);
    }

    updatePlayer(dt);
    updateShots(dt);
    updateEnemies(dt);
    updateEBullets(dt);
    updatePickups(dt);
    updateParticles(dt);
    updateBossNet(dt);
  }

  function spawnFromEvent(ev) {
    var baseR = (ev.kind === 'bomb' ? 0.046 : 0.056) * VS();
    var hp = ev.kind === 'bomb' ? 2 : (2 + Math.floor(G.stage / 2));
    G.enemies.push({
      kind: ev.kind,
      x: ev.x * V.w, y: -0.07 * V.h, baseX: ev.x * V.w,
      r: baseR, hp: hp, maxHp: hp,
      t: 0, phase: ev.phase, amp: ev.amp * V.w, freq: ev.freq,
      vy: (ev.kind === 'bomb' ? 0.135 : 0.098 + 0.004 * Math.min(G.stage, 10)) * V.h,
      flash: 0, dead: false, bubbleT: rand(1.4, 2.6)
    });
  }

  /* 살짝 조준 보정 — 위쪽 가까운 적(또는 보스) 쪽으로 총이 기운다.
     움직임·회피는 그대로 사람 몫이고, 한 손으로도 적을 맞힐 수 있게. */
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
    var bx, by;
    if (!best && G.boss && G.phase === 'boss' && Math.abs(G.boss.x - P.x) < 0.34 * V.w) best = G.boss;
    if (!best) return 0;
    /* 탄이 날아가는 동안 적이 움직이므로 그만큼 앞을 겨냥한다 */
    bx = best.x; by = best.y;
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
      G.fireT = fireInterval();
      var lv = SAVE.upg.bottle;
      var shots = shotsFor(lv);
      var aim = aimAngle();
      for (var i = 0; i < shots.length; i += 1) {
        var s = shots[i];
        var a = clamp(aim + s.ang, -0.55, 0.55);
        G.shots.push({
          x: P.x + s.dx * VS(), y: P.y - 0.03 * V.h,
          vx: Math.sin(a) * 1.05 * V.h, vy: -Math.cos(a) * 1.05 * V.h,
          r: 0.014 * VS(), dmg: dmgFor(lv), t: 0
        });
      }
      SFX.shoot();
    }
    // engine sparkle
    if (Math.random() < 0.5) {
      G.parts.push({ x: P.x + rand(-0.02, 0.02) * VS(), y: P.y + 0.05 * VS(), vx: rand(-12, 12), vy: rand(40, 90), life: 0.4, max: 0.4, r: rand(1.5, 3.2), c: 'rgba(255,255,255,.85)' });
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
        if (e.dead) continue;
        if (Math.hypot(s.x - e.x, s.y - e.y) < e.r * 0.92 + s.r) {
          e.hp -= s.dmg; e.flash = 0.16;
          spark(s.x, s.y, 3, '#FFF3C4');
          hit = true;
          if (e.hp <= 0) killEnemy(j);
          break;
        }
      }
      if (!hit && G.boss && G.phase === 'boss') {
        var b = G.boss;
        if (Math.hypot(s.x - b.x, s.y - b.y) < b.r * 0.86 + s.r) {
          b.flash = 0.14;
          G.bossDmgQ += s.dmg;
          spark(s.x, s.y, 3, '#FFE9B8');
          hit = true;
          if (!G.online) {
            b.hp = Math.max(0, b.hp - s.dmg);
            if (b.hp <= 0) bossDefeated();
          }
        }
      }
      if (hit) G.shots.splice(i, 1);
    }
  }

  function killEnemy(idx) {
    var e = G.enemies[idx];
    if (!e) return;
    e.dead = true;
    G.enemies.splice(idx, 1);
    G.kills += 1;
    boom(e.x, e.y, 8, e.kind === 'bomb' ? '#D9C7F7' : '#FFDCE8');
    var pts = e.kind === 'bomb' ? 3 : 2;
    addPoints(pts, false);
    popupAt(e.x, e.y, '+' + pts);
    SFX.kill();
    // 가끔 하트·젤리
    var roll = Math.random();
    if (roll < 0.07 && P.hp < P.maxHp) {
      G.pickups.push({ kind: 'heart', x: e.x, y: e.y, vy: 0.09 * V.h, r: 0.026 * VS(), t: 0 });
    } else if (roll < 0.3) {
      G.pickups.push({ kind: 'jelly', x: e.x, y: e.y, vy: 0.1 * V.h, r: 0.024 * VS(), t: 0 });
    }
  }

  function updateEnemies(dt) {
    for (var i = G.enemies.length - 1; i >= 0; i -= 1) {
      var e = G.enemies[i];
      e.t += dt;
      if (e.flash > 0) e.flash -= dt;
      e.y += e.vy * dt;
      var nx = e.baseX + Math.sin(e.t * e.freq + e.phase) * e.amp;
      e.vx = (nx - e.x) / Math.max(dt, 0.001);
      e.x = nx;
      if (e.kind === 'bomb') {
        e.bubbleT -= dt;
        if (e.bubbleT <= 0 && e.y > 0.1 * V.h) {
          e.bubbleT = rand(3.2, 5.2);
          shootAim(e.x, e.y, 0.21 * V.h);
        }
      }
      if (e.y > V.h + e.r * 2) { G.enemies.splice(i, 1); continue; }
      if (P && P.alive && P.inv <= 0) {
        if (Math.hypot(P.x - e.x, P.y - e.y) < e.r * 0.8 + 0.036 * VS()) {
          G.enemies.splice(i, 1);
          boom(e.x, e.y, 7, '#FFDCE8');
          hurt();
        }
      }
    }
  }

  function shootAim(x, y, speed) {
    var ang = Math.atan2((P ? P.y : V.h) - y, (P ? P.x : V.w / 2) - x);
    G.ebullets.push({ x: x, y: y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r: 0.018 * VS(), t: 0 });
  }
  function shootFan(x, y, speed, n, spread) {
    for (var i = 0; i < n; i += 1) {
      var a = Math.PI / 2 + (i - (n - 1) / 2) * spread;
      G.ebullets.push({ x: x, y: y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 0.018 * VS(), t: 0 });
    }
  }

  function updateEBullets(dt) {
    for (var i = G.ebullets.length - 1; i >= 0; i -= 1) {
      var b = G.ebullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.t += dt;
      if (b.y > V.h + 40 || b.y < -80 || b.x < -80 || b.x > V.w + 80) { G.ebullets.splice(i, 1); continue; }
      if (P && P.alive && P.inv <= 0 && Math.hypot(P.x - b.x, P.y - b.y) < b.r + 0.034 * VS()) {
        G.ebullets.splice(i, 1);
        hurt();
      }
    }
  }
  function ebulletsClear(dt) {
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
      k.x += Math.sin(k.t * 3) * 0.4;
      if (k.t > 9 || k.y > V.h + 30) { G.pickups.splice(i, 1); continue; }
      if (P && P.alive && Math.hypot(P.x - k.x, P.y - k.y) < k.r + 0.07 * VS()) {
        if (k.kind === 'heart') {
          P.hp = Math.min(P.maxHp, P.hp + 1);
          popupAt(k.x, k.y, '+하트');
          SFX.pick();
          if (window.navigator.vibrate) try { window.navigator.vibrate(18); } catch (e) { }
        } else {
          addPoints(4, true);
          SFX.pick();
        }
        spark(k.x, k.y, 6, '#FFE7A8');
        G.pickups.splice(i, 1);
        updateHud(true);
      }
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
  }

  function updateBoss(dt) {
    var b = G.boss;
    if (!b) return;
    b.t += dt;
    if (b.flash > 0) b.flash -= dt;
    if (b.appear < 1) { b.appear = Math.min(1, b.appear + dt * 1.6); b.y = -0.16 * V.h + (0.3 * V.h + 0.16 * V.h) * b.appear; }
    else b.y = 0.3 * V.h + Math.sin(b.t * 0.9) * 0.012 * V.h;
    b.x = V.w * 0.5 + Math.sin(b.t * 0.55) * 0.29 * V.w;
    if (b.appear >= 1) {
      b.fire -= dt;
      if (b.fire <= 0) {
        b.fire = Math.max(0.95, 1.7 - G.stage * 0.06);
        shootFan(b.x, b.y + b.r * 0.6, 0.26 * V.h, Math.min(2 + Math.floor(G.stage / 2), 5), 0.26);
        tone('sine', 220, 160, 0.18, 0.03);
      }
    }
    if (P && P.alive && P.inv <= 0 && b.appear > 0.6) {
      if (Math.hypot(P.x - b.x, P.y - b.y) < b.r * 0.75 + 0.034 * VS()) hurt();
    }
    if (G.online && b.hp <= 0 && !G.bossDone) bossDefeated();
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
    if (P.shield > 0) {
      P.shield -= 1;
      P.inv = 0.9;
      G.flash = 0.5;
      G.shake = 5;
      tone('sine', 520, 300, 0.18, 0.05);
      spark(P.x, P.y, 10, '#BFE4FF');
      popupAt(P.x, P.y - 0.05 * V.h, '실드!');
      updateHud(true);
      return;
    }
    P.hp -= 1;
    P.inv = 1.6;
    G.flash = 0.85;
    G.shake = 11;
    SFX.hurt();
    boom(P.x, P.y, 10, '#FFC9CF');
    if (window.navigator.vibrate) try { window.navigator.vibrate(45); } catch (e) { }
    updateHud(true);
    if (P.hp <= 0) {
      P.alive = false;
      boom(P.x, P.y, 22, '#FFE1D8');
      updateHud(true);
      setTimeout(function () { if (!G.over) endRun(false); }, 900);
    }
  }

  /* ══════════════════ 그리기 ══════════════════ */
  function drawIdle() {
    ctx.clearRect(0, 0, V.w, V.h);
    drawSky(0);
  }

  function draw() {
    var t = G.time;
    var sx = 0, sy = 0;
    if (G.shake > 0) { sx = rand(-1, 1) * G.shake * 0.007 * V.w; sy = rand(-1, 1) * G.shake * 0.007 * V.w; }
    ctx.save();
    ctx.translate(sx, sy);
    drawSky(t);

    // 그림자 깊이용 구름 뒤 레이어
    drawBgClouds(t);

    drawPickups();
    drawEBullets();
    if (G.boss) drawBoss();
    drawEnemies();
    drawShots();
    drawPartner();
    drawPlayer();
    drawParticles();
    drawPops();

    if (G.flash > 0) {
      ctx.fillStyle = 'rgba(255,90,90,' + (0.16 * G.flash) + ')';
      ctx.fillRect(0, 0, V.w, V.h);
    }
    ctx.restore();
  }

  function drawSky(t) {
    var g = ctx.createLinearGradient(0, 0, 0, V.h);
    g.addColorStop(0, '#B7E0FA');
    g.addColorStop(0.45, '#DDF0FE');
    g.addColorStop(0.78, '#FFF0E2');
    g.addColorStop(1, '#FFF8EC');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, V.w, V.h);

    // 해
    var sunX = V.w * 0.83, sunY = V.h * 0.1;
    var sg = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 0.34 * V.w);
    sg.addColorStop(0, 'rgba(255,243,198,.95)');
    sg.addColorStop(0.35, 'rgba(255,239,190,.45)');
    sg.addColorStop(1, 'rgba(255,239,190,0)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(sunX, sunY, 0.34 * V.w, 0, TAU); ctx.fill();

    // 무지개
    ctx.save();
    ctx.globalAlpha = 0.16;
    var cols = ['#F6A6A0', '#F8CB9A', '#F7E7A3', '#B7E3B0', '#A9D4F5', '#C9B8F2'];
    for (var i = 0; i < cols.length; i += 1) {
      ctx.strokeStyle = cols[i];
      ctx.lineWidth = 0.022 * V.w;
      ctx.beginPath();
      ctx.arc(V.w * 0.18, V.h * 0.62, V.w * (0.92 - i * 0.024), -1.9, -0.28);
      ctx.stroke();
    }
    ctx.restore();

    // 반짝이는 티끌
    for (var k = 0; k < 14; k += 1) {
      var px = ((k * 0.173 + t * 0.006) % 1) * V.w;
      var py = ((k * 0.311 + t * 0.012) % 1) * V.h * 0.9;
      ctx.globalAlpha = 0.25 + 0.25 * Math.sin(t * 1.4 + k);
      ctx.fillStyle = '#FFFDF4';
      ctx.beginPath(); ctx.arc(px, py, 1.6 + (k % 3), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawBgClouds(t) {
    for (var i = 0; i < G.clouds.length; i += 1) {
      var c = G.clouds[i];
      var y = ((c.y + t * c.sp) % (V.h * 1.25));
      if (y < -V.h * 0.2) y += V.h * 1.25;
      ctx.globalAlpha = c.a;
      cloudShape(c.x + Math.sin(t * 0.2 + c.wob) * 8, y - V.h * 0.1, c.r, '#FFFFFF');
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

  function drawPlayer() {
    if (!P) return;
    var dead = !P.alive;
    if (dead) return;
    var blink = P.inv > 0 && Math.floor(G.time * 12) % 2 === 0;
    var size = 0.22 * VS();
    ctx.save();
    ctx.translate(P.x, P.y);
    var tilt = clamp((P.x - (P.lastX || P.x)) * 0.002, -0.16, 0.16);
    P.lastX = P.x;
    ctx.rotate(tilt);

    // 실드
    if (P.shield > 0) {
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.12 * Math.sin(G.time * 3);
      ctx.strokeStyle = '#8FD3F7';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, size * 0.58, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(190,231,255,.16)';
      ctx.fill();
      ctx.restore();
    }

    ctx.globalAlpha = blink ? 0.45 : 1;
    if (planeReady) {
      // 프로펠러 뒤 은은한 빛
      var pg = ctx.createRadialGradient(0, size * 0.1, 0, 0, size * 0.1, size * 0.42);
      pg.addColorStop(0, 'rgba(255,248,214,.55)');
      pg.addColorStop(1, 'rgba(255,248,214,0)');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.arc(0, size * 0.1, size * 0.42, 0, TAU); ctx.fill();
      ctx.drawImage(planeImg, -size / 2, -size / 2, size, size);
    } else {
      drawPlaneFallback(size);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawPlaneFallback(size) {
    ctx.fillStyle = '#FFE28A';
    ctx.beginPath(); ctx.ellipse(0, size * 0.1, size * 0.2, size * 0.24, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#A9D8F5';
    ctx.beginPath(); ctx.ellipse(0, 0, size * 0.46, size * 0.1, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8FCDB4';
    ctx.beginPath(); ctx.arc(0, -size * 0.16, size * 0.19, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3B342C';
    ctx.beginPath(); ctx.arc(-size * 0.06, -size * 0.19, 2.4, 0, TAU); ctx.arc(size * 0.06, -size * 0.19, 2.4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#F19A3E';
    ctx.beginPath(); ctx.moveTo(-3, -size * 0.12); ctx.lineTo(3, -size * 0.12); ctx.lineTo(0, -size * 0.09); ctx.fill();
  }

  function drawPartner() {
    if (!G.online || !G.partner) return;
    var q = G.partner;
    var size = 0.2 * VS();
    var x = q.x * V.w, y = q.y * V.h;
    ctx.save();
    ctx.translate(x, y);
    // 짝꿍 표시 — 옅은 라벤더 고리로 내 비행기와 구분
    ctx.globalAlpha = q.alive === false ? 0.18 : 0.5;
    ctx.strokeStyle = '#8E6BE0';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.arc(0, 0, size * 0.5, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = q.alive === false ? 0.22 : 0.6;
    if (planeReady) ctx.drawImage(planeImg, -size / 2, -size / 2, size, size);
    else drawPlaneFallback(size);
    ctx.globalAlpha = q.alive === false ? 0.3 : 0.92;
    ctx.font = '700 ' + Math.round(0.022 * VS()) + 'px Pretendard, sans-serif';
    ctx.textAlign = 'center';
    var label = q.name || '짝꿍';
    var tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(255,253,248,.86)';
    ctx.beginPath();
    var lw = tw + 14, lh = 0.032 * VS(), ly = -size * 0.62;
    if (ctx.roundRect) { ctx.roundRect(-lw / 2, ly - lh * 0.78, lw, lh, lh / 2); ctx.fill(); }
    else ctx.fillRect(-lw / 2, ly - lh * 0.78, lw, lh);
    ctx.fillStyle = '#7C3AED';
    ctx.fillText(label, 0, ly);
    ctx.restore();
  }

  function drawEnemies() {
    for (var i = 0; i < G.enemies.length; i += 1) {
      var e = G.enemies[i];
      if (e.kind === 'bomb') drawBomb(e); else drawCloudMonster(e);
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
    var body = ctx.createRadialGradient(-r * 0.2, -r * 0.35, r * 0.1, 0, 0, r * 1.2);
    body.addColorStop(0, '#FDEFF6');
    body.addColorStop(0.55, '#F8D3E4');
    body.addColorStop(1, '#E9A9C6');
    ctx.fillStyle = body;
    ctx.strokeStyle = 'rgba(150,90,120,.35)';
    ctx.lineWidth = 2;
    cloudBody(r);
    ctx.fill(); ctx.stroke();

    // 얼굴
    ctx.fillStyle = '#4A3540';
    ctx.beginPath();
    ctx.arc(-r * 0.24, r * 0.02, r * 0.075, 0, TAU);
    ctx.arc(r * 0.24, r * 0.02, r * 0.075, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#4A3540';
    ctx.lineWidth = Math.max(1.6, r * 0.05);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, -r * 0.12); ctx.lineTo(-r * 0.14, -r * 0.06);
    ctx.moveTo(r * 0.34, -r * 0.12); ctx.lineTo(r * 0.14, -r * 0.06);
    ctx.stroke();
    ctx.fillStyle = 'rgba(240,130,150,.35)';
    ctx.beginPath();
    ctx.arc(-r * 0.45, r * 0.2, r * 0.13, 0, TAU);
    ctx.arc(r * 0.45, r * 0.2, r * 0.13, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#B4667F';
    ctx.lineWidth = Math.max(1.4, r * 0.045);
    ctx.beginPath();
    ctx.arc(0, r * 0.28, r * 0.14, 0.15, Math.PI - 0.15);
    ctx.stroke();

    if (e.flash > 0) {
      ctx.globalAlpha = Math.min(0.8, e.flash * 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.9, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBomb(e) {
    var r = e.r;
    ctx.save();
    ctx.translate(e.x, e.y);
    var g = ctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r * 1.15);
    g.addColorStop(0, '#F1E9FF');
    g.addColorStop(0.5, '#CDB9F2');
    g.addColorStop(1, '#A98BDD');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(120,90,170,.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // 꼭지
    ctx.strokeStyle = '#B79B7A'; ctx.lineWidth = Math.max(2, r * 0.12); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -r * 0.92); ctx.quadraticCurveTo(r * 0.35, -r * 1.3, r * 0.14, -r * 1.45); ctx.stroke();
    ctx.fillStyle = '#FFD86B';
    ctx.beginPath(); ctx.arc(r * 0.14, -r * 1.48, r * 0.12, 0, TAU); ctx.fill();
    // 졸린 얼굴
    ctx.strokeStyle = '#5C4778'; ctx.lineWidth = Math.max(1.6, r * 0.07); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.02, r * 0.16, 0.2, Math.PI - 0.2);
    ctx.arc(r * 0.3, -r * 0.02, r * 0.16, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(180,120,170,.3)';
    ctx.beginPath(); ctx.arc(-r * 0.45, r * 0.26, r * 0.12, 0, TAU); ctx.arc(r * 0.45, r * 0.26, r * 0.12, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#6B5588'; ctx.lineWidth = Math.max(1.4, r * 0.05);
    ctx.beginPath(); ctx.arc(0, r * 0.26, r * 0.13, Math.PI + 0.3, TAU - 0.3); ctx.stroke();
    // Zzz
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.font = '700 ' + Math.round(r * 0.62) + 'px Pretendard, sans-serif';
    ctx.textAlign = 'center';
    var f = Math.sin(G.time * 2 + e.phase) * 0.08;
    ctx.globalAlpha = 0.9;
    ctx.fillText('z', r * 0.62, -r * 0.7 + f * r);
    ctx.globalAlpha = 0.6;
    ctx.fillText('Z', r * 0.95, -r * 1.0 - f * r);
    if (e.flash > 0) {
      ctx.globalAlpha = Math.min(0.8, e.flash * 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.95, 0, TAU); ctx.fill();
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

    // 몸통
    var g = ctx.createRadialGradient(-r * 0.2, -r * 0.35, r * 0.1, 0, 0, r * 1.15);
    g.addColorStop(0, '#FFF6FB');
    g.addColorStop(0.45, '#E9D6F7');
    g.addColorStop(1, '#B9A0DE');
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(110,85,150,.4)';
    ctx.lineWidth = 3;
    ctx.save();
    ctx.scale(0.92, 0.92);
    cloudBody(r);
    ctx.fill(); ctx.stroke();
    ctx.restore();

    // 왕관
    ctx.fillStyle = '#F7D477';
    ctx.strokeStyle = 'rgba(160,120,40,.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, -r * 0.62);
    ctx.lineTo(-r * 0.28, -r * 0.9);
    ctx.lineTo(-r * 0.1, -r * 0.72);
    ctx.lineTo(0, -r * 0.98);
    ctx.lineTo(r * 0.1, -r * 0.72);
    ctx.lineTo(r * 0.28, -r * 0.9);
    ctx.lineTo(r * 0.36, -r * 0.62);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#F09AA8';
    ctx.beginPath(); ctx.arc(0, -r * 0.76, r * 0.07, 0, TAU); ctx.fill();

    // 얼굴
    ctx.fillStyle = '#4A3B58';
    ctx.beginPath();
    ctx.arc(-r * 0.24, 0, r * 0.075, 0, TAU);
    ctx.arc(r * 0.24, 0, r * 0.075, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#4A3B58';
    ctx.lineWidth = Math.max(2, r * 0.035);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, -r * 0.16); ctx.lineTo(-r * 0.12, -r * 0.1);
    ctx.moveTo(r * 0.36, -r * 0.16); ctx.lineTo(r * 0.12, -r * 0.1);
    ctx.stroke();
    ctx.fillStyle = 'rgba(238,140,165,.32)';
    ctx.beginPath(); ctx.arc(-r * 0.44, r * 0.2, r * 0.12, 0, TAU); ctx.arc(r * 0.44, r * 0.2, r * 0.12, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#9C6A86';
    ctx.lineWidth = Math.max(2, r * 0.04);
    ctx.beginPath(); ctx.arc(0, r * 0.26, r * 0.16, 0.25, Math.PI - 0.25); ctx.stroke();

    if (b.flash > 0) {
      ctx.globalAlpha = Math.min(0.75, b.flash * 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(0, r * 0.1, r * 0.85, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawShots() {
    for (var i = 0; i < G.shots.length; i += 1) {
      var s = G.shots[i];
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(G.time * 8);
      ctx.fillStyle = 'rgba(255,214,110,.35)';
      ctx.beginPath(); ctx.arc(0, 0, s.r * 2.1, 0, TAU); ctx.fill();
      ctx.fillStyle = '#FFE082';
      star(0, 0, s.r, s.r * 0.45, 5);
      ctx.fillStyle = '#FFFDF0';
      star(0, 0, s.r * 0.52, s.r * 0.24, 5);
      ctx.restore();
    }
  }
  function star(cx, cy, outer, inner, points) {
    ctx.beginPath();
    for (var i = 0; i < points * 2; i += 1) {
      var rr = i % 2 === 0 ? outer : inner;
      var a = -Math.PI / 2 + i * Math.PI / points;
      var x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
  }

  function drawEBullets() {
    for (var i = 0; i < G.ebullets.length; i += 1) {
      var b = G.ebullets[i];
      var g = ctx.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.35, 1, b.x, b.y, b.r * 1.1);
      g.addColorStop(0, 'rgba(255,255,255,.95)');
      g.addColorStop(0.55, 'rgba(205,235,255,.9)');
      g.addColorStop(1, 'rgba(150,200,240,.75)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.font = '700 ' + Math.round(b.r * 1.2) + 'px Pretendard, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('z', b.x, b.y + b.r * 0.1);
      ctx.textBaseline = 'alphabetic';
    }
  }

  function drawPickups() {
    for (var i = 0; i < G.pickups.length; i += 1) {
      var k = G.pickups[i];
      var bob = Math.sin(k.t * 4) * k.r * 0.14;
      ctx.save();
      ctx.translate(k.x, k.y + bob);
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = k.kind === 'heart' ? '#FFB8C6' : '#FFE39A';
      ctx.beginPath(); ctx.arc(0, 0, k.r * 1.7, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      if (k.kind === 'heart') {
        ctx.fillStyle = '#F2707F';
        heartPath(0, 0, k.r * 1.15);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.6)';
        ctx.beginPath(); ctx.arc(-k.r * 0.32, -k.r * 0.35, k.r * 0.18, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = '#FFD86B';
        star(0, 0, k.r * 1.25, k.r * 0.55, 5);
        ctx.fillStyle = 'rgba(255,255,255,.75)';
        ctx.beginPath(); ctx.arc(-k.r * 0.2, -k.r * 0.2, k.r * 0.2, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }
  function heartPath(x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y + r * 0.72);
    ctx.bezierCurveTo(x - r * 1.35, y - r * 0.25, x - r * 0.55, y - r * 1.15, x, y - r * 0.4);
    ctx.bezierCurveTo(x + r * 0.55, y - r * 1.15, x + r * 1.35, y - r * 0.25, x, y + r * 0.72);
    ctx.closePath();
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
      ctx.font = '800 ' + Math.round(0.026 * VS()) + 'px Pretendard, sans-serif';
      ctx.fillText(q.text, q.x, q.y);
    }
    ctx.globalAlpha = 1;
  }

  function boom(x, y, n, color) {
    for (var i = 0; i < n; i += 1) {
      var a = Math.random() * TAU, sp = rand(30, 180);
      G.parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, life: rand(0.35, 0.8), max: 0.8, r: rand(2, 5), c: color });
    }
  }
  function spark(x, y, n, color) {
    for (var i = 0; i < n; i += 1) {
      var a = Math.random() * TAU, sp = rand(20, 90);
      G.parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.15, 0.35), max: 0.35, r: rand(1, 2.6), c: color });
    }
  }
  function popupAt(x, y, text, color) {
    if (G.pops.length > 24) G.pops.shift();
    G.pops.push({ x: x, y: y, text: text, life: 0.9, c: color || '#8A5BD8' });
  }

  /* ══════════════════ HUD ══════════════════ */
  var hudCache = {};
  function updateHud(force) {
    if (!P) return;
    if (force || hudCache.hp !== P.hp || hudCache.max !== P.maxHp || hudCache.sh !== P.shield) {
      hudCache.hp = P.hp; hudCache.max = P.maxHp; hudCache.sh = P.shield;
      var h = '';
      for (var i = 0; i < P.maxHp; i += 1) h += '<span class="' + (i < P.hp ? '' : 'is-off') + '">♥</span>';
      if (P.shield > 0) h += '<span title="실드">🛡</span>';
      $('#hearts').innerHTML = h;
    }
    if (force || hudCache.stage !== G.stage) {
      hudCache.stage = G.stage;
      $('#hudStage').textContent = G.stage;
    }
    if (force || hudCache.score !== G.score) {
      hudCache.score = G.score;
      $('#hudScore').textContent = G.score;
    }
    if (force || hudCache.wallet !== SAVE.points) {
      hudCache.wallet = SAVE.points;
      $('#hudWallet').textContent = SAVE.points;
    }
    if (G.boss && !$('#bossWrap').hidden) {
      var pct = Math.max(0, G.boss.hp / G.boss.max);
      $('#bossFill').style.width = (pct * 100).toFixed(1) + '%';
    }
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
    fxTimer = setTimeout(function () { el.hidden = true; }, 1800);
  }
  function say(text) {
    var el = $('#say');
    if (el) el.textContent = text;
  }

  /* ══════════════════ 화면 전환·상점 ══════════════════ */
  function hideOverlays() {
    $('#splash').classList.remove('is-on');
    ['shop', 'room', 'pause', 'result'].forEach(function (id) { var el = $('#' + id); if (el) el.hidden = true; });
  }
  function showSheet(id) {
    var el = $('#' + id);
    if (!el) return;
    if (id === 'shop') renderShop();
    el.hidden = false;
    if (G.running) G.paused = true;
  }
  function closeSheet(id) {
    var el = $('#' + id);
    if (el) el.hidden = true;
    if (id === 'shop' && $('#pause').hidden && G.running) G.paused = false;
    if (id === 'shop') renderSplashStats();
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
    if (G.running && !P) { }
    toastFlash(u.name + ' Lv ' + (lv + 1) + ' · 다음 판부터 적용돼요');
  }

  function toastFlash(text) {
    banner(text);
  }

  function renderSplashStats() {
    $('#spWallet').textContent = SAVE.points;
    $('#spBest').textContent = SAVE.best.score;
    $('#spBestStage').textContent = SAVE.best.stage;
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

  /* ══════════════════ 결과 ══════════════════ */
  function renderResult(isBest, byQuit) {
    hideOverlays();
    $('#result').hidden = false;
    $('#resKicker').textContent = byQuit ? '여기서 한숨 돌려요' : (isBest ? '새 최고 기록!' : '오늘의 비행');
    $('#resScore').textContent = G.score;
    var hearts = P ? Math.max(0, P.hp) : 0;
    $('#resStats').innerHTML = '스테이지 <b>' + G.stage + '</b>까지 · 하트 ' + hearts + '/' + (P ? P.maxHp : maxHearts()) +
      ' · 구름 <b>' + G.kills + '</b>개를 보냈어요';
    $('#resWallet').textContent = '가방에 별젤리 ' + SAVE.points + '개 · 장비로 바꿔 보세요';
    var bestEl = $('#resBest');
    if (isBest) { bestEl.hidden = false; bestEl.textContent = '★ 최고 기록을 새로 썼어요! S' + G.stage; }
    else if (SAVE.best.score > 0) { bestEl.hidden = false; bestEl.textContent = '최고 기록 ★' + SAVE.best.score + ' · S' + SAVE.best.stage; }
    else bestEl.hidden = true;
    renderDuel();
    $('#againBtn').textContent = G.online ? '같이 한 번 더' : '한 번 더';
    confetti(isBest ? 26 : 0);
    SFX.ui();
  }

  function renderDuel() {
    var box = $('#resDuel');
    if (!G.online) { box.hidden = true; return; }
    var room = G.room || null;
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
    var cols = ['#F6A6A0', '#F8CB9A', '#F7E7A3', '#B7E3B0', '#A9D4F5', '#C9B8F2', '#F3A9B8'];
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

  /* ══════════════════ 잠시 멈춤 ══════════════════ */
  function togglePause() {
    if (!G.running) return;
    if (!$('#pause').hidden) { closeSheet('pause'); G.paused = false; return; }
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
      G.partner = (other && typeof other.x === 'number') ? { x: other.x, y: other.y, score: other.score || 0, stage: other.stage || 1, hp: other.hp || 0, maxHp: other.maxHp || 3, alive: other.alive !== false, result: other.result || null, name: other.name || (other.seat === 0 ? '토실빠' : '토실맘') } : null;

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
        if (G.online && G.online.code === code) {
          startFromRoom(room.meta);
        }
      }

      // 보스 체력 동기화
      if (G.running && G.boss && room.boss && room.boss.stage === G.stage && typeof room.boss.hp === 'number') {
        G.boss.max = room.boss.max || G.boss.max;
        G.boss.hp = room.boss.hp;
      }

      // 상대 하트·점수 표시
      if (G.running && other) updatePartnerHud(other);
      // 결과 카드 열려 있으면 비교 갱신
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
      hp: P.hp, maxHp: P.maxHp, stage: G.stage, score: G.score,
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
  function bind() {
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
    $('#soundBtn').addEventListener('click', function () {
      SAVE.sound = !SAVE.sound; soundOn = SAVE.sound; writeSave();
      this.setAttribute('aria-pressed', SAVE.sound ? 'true' : 'false');
      this.textContent = SAVE.sound ? '🔊' : '🔇';
      if (SAVE.sound) SFX.ui();
    });
    $('#pauseBtn').addEventListener('click', function () { SFX.ui(); togglePause(); });
    $('#resumeBtn').addEventListener('click', function () { closeSheet('pause'); G.paused = false; });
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
    });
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
    $('#backBtn').addEventListener('click', function () { /* 링크로 놀이방 이동 */ });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && G.running && !G.paused) { G.paused = true; showSheet('pause'); }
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
      var steps = G.fast ? 3 : 1;
      for (var i = 0; i < steps; i += 1) update(dt);
      updateHud(false);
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
          SAVE.best.score = remote.best.score; SAVE.best.stage = remote.best.stage || SAVE.best.stage; changed = true;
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
        G: G, get P() { return P; }, SAVE: SAVE,
        start: function (seed) { beginGame(seed || 12345, null); },
        addPoints: function (n) { addPoints(n, false); },
        killAll: function () { while (G.enemies.length) killEnemy(G.enemies.length - 1); },
        killBoss: function () { if (G.boss) { G.boss.hp = 0; bossDefeated(); } },
        bossNow: function () { G.stageT = G.wave.duration; enterBoss(); },
        hurt: function () { P.inv = 0; hurt(); },
        setHp: function (n) { P.hp = n; updateHud(true); },
        move: function (fx, fy) { P.x = fx * V.w; P.y = fy * V.h; },
        forceClear: function () { if (G.phase === 'wave') { G.stageT = G.wave.duration; enterBoss(); } if (G.boss) { G.boss.hp = 0; bossDefeated(); } },
        stage: function () { return G.stage; },
        score: function () { return G.score; },
        wallet: function () { return SAVE.points; },
        buy: buy
      };
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
