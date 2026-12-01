/* 토실이 점프 액션 — 파스텔 횡스크롤 플랫포머
   ─────────────────────────────────────────────
   · 스테이지 1~3: 햇살 들판 → 졸음 구름 숲 → 아기방 가는 길
   · 달리기(← →) + 점프(두 번까지, 누르고 있으면 더 높이)
   · 졸음구름·배고픔 몬스터를 밟아 치우고, 물음표/하트 블록을 머리로 치고,
     별젤리를 모아 마지막 아기방 깃발에 닿으면 스테이지 클리어.
   · 혼자: 최고 점수·완주 기록(localStorage + Firebase best)
   · 둘이 레이스: 같은 시드의 같은 들판을 동시에 달려 먼저 깃발에 닿는 쪽 승리
     (위치·점프·이름표가 실시간으로 보인다 · rooms/{4자리코드})
   */
(function () {
  'use strict';

  /* ══════════════════ 도우미 ══════════════════ */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd() { return Math.random(); }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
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
  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  /* ══════════════════ 상수 ══════════════════ */
  var PW = 34, PH = 44;              /* 토실이 몸 크기(세계 단위) */
  var GROUND_Y = 420;                /* 땅 윗면 */
  var GRAV = 2500, FALL_MAX = 1150;
  var RUN = 272, ACC = 2300, DEC = 2700;
  var JUMP_V = -845, JUMP2_V = -745;
  var COYOTE = 0.10, JBUF = 0.13;
  var STAGE_LEN = [3000, 3600, 4300];
  var STAGE_NAME = ['햇살 들판', '졸음 구름 숲', '아기방 가는 길'];
  var STAGE_N = 3;

  /* ══════════════════ 화면 ══════════════════ */
  var CV = $('#game');
  var CTX = CV ? CV.getContext('2d') : null;
  var CW = 0, CH = 0, DPR = 1, K = 1;
  var V = { w: 800, h: 430 };
  var cam = { x: 0, y: 0 };
  var SKY_GRAD = null;

  /* ══════════════════ 저장 ══════════════════ */
  var STORE = 'ja.save.v1';
  var SAVE = { sound: true, best: 0, bestTime: 0, clears: [0, 0, 0] };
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
        for (var i = 0; i < STAGE_N; i += 1) SAVE.clears[i] = Math.max(0, Number(o.clears[i]) || 0);
      }
    } catch (e) { }
  }
  var cloudSaveTimer = null;
  function writeSave() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        sound: SAVE.sound, best: SAVE.best, bestTime: SAVE.bestTime, clears: SAVE.clears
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
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audio = new AC();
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
    jump: function (second) {
      tone('sine', second ? 540 : 430, second ? 820 : 640, 0.13, 0.14);
    },
    coin: function () {
      tone('triangle', 980, 1320, 0.10, 0.13);
      tone('triangle', 1480, 1620, 0.09, 0.08, 0.07);
    },
    stomp: function () {
      tone('square', 320, 120, 0.14, 0.10);
    },
    heart: function () {
      tone('sine', 660, 990, 0.16, 0.14);
      tone('sine', 990, 1320, 0.14, 0.09, 0.10);
    },
    hurt: function () {
      tone('sawtooth', 380, 110, 0.26, 0.12);
    },
    clear: function () {
      tone('sine', 660, 660, 0.12, 0.13);
      tone('sine', 880, 880, 0.12, 0.13, 0.12);
      tone('sine', 1100, 1320, 0.22, 0.13, 0.24);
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

  function buildStage(seed, stage) {
    var r = mulberry((seed | 0) + (stage + 1) * 7919);
    var len = STAGE_LEN[stage] || STAGE_LEN[0];
    var st = {
      stage: stage, len: len,
      solids: [], blocks: [], enemies: [], coins: [],
      clouds: [], flowers: [], flagX: len - 230
    };
    var segs = [];
    var x = 0, guard = 0;

    /* ── 땅 조각 + 웅덩이 ── */
    while (x < len && guard < 80) {
      guard += 1;
      var w = (segs.length === 0 ? 520 : 300) + r() * 380;
      if (x + w > len) w = len - x;
      segs.push({ x0: x, x1: Math.min(len, x + w) });
      if (x + w >= len) break;
      var g1 = stage === 0 ? 60 : (stage === 1 ? 82 : 98);
      var g2 = stage === 0 ? 92 : (stage === 1 ? 124 : 152);
      x = x + w + (g1 + r() * (g2 - g1));
    }
    if (!segs.length) segs.push({ x0: 0, x1: len });
    var last = segs[segs.length - 1];
    if (last.x1 < len) last.x1 = len;

    segs.forEach(function (s) {
      st.solids.push({ x: s.x0, y: GROUND_Y, w: s.x1 - s.x0, h: 260, kind: 'ground' });
      /* 꽃·풀 */
      for (var fx = s.x0 + 24; fx < s.x1 - 16; fx += 46 + r() * 50) {
        st.flowers.push({ x: fx, kind: Math.floor(r() * 3), s: 0.8 + r() * 0.5 });
      }
    });

    /* ── 웅덩이 위 디딤 발판 (넓은 웅덩이만) ── */
    for (var i = 1; i < segs.length; i += 1) {
      var gap = segs[i].x0 - segs[i - 1].x1;
      if (gap > 118) {
        var gw = Math.min(84, gap * 0.55);
        st.solids.push({
          x: Math.round(segs[i - 1].x1 + gap / 2 - gw / 2),
          y: GROUND_Y - 68, w: gw, h: 16, kind: 'plat'
        });
      }
    }

    /* ── 떠 있는 발판 ── */
    var px = 540;
    while (px < len - 420) {
      var py = GROUND_Y - (84 + r() * 76);
      var pw = 92 + r() * 78;
      st.solids.push({ x: Math.round(px), y: Math.round(py), w: Math.round(pw), h: 16, kind: 'plat' });
      var cn = 2 + (r() < 0.5 ? 1 : 0);
      for (var c = 0; c < cn; c += 1) {
        st.coins.push({ x: px + 24 + c * 30, y: py - 30, on: true, t: r() * 2 });
      }
      px += 300 + r() * 200;
    }

    /* ── 물음표·하트 블록 (땅 위에서만) ── */
    var bx = 660;
    while (bx < len - 520) {
      var by = GROUND_Y - 128;
      var cnt = 2 + Math.floor(r() * 3);
      var inside = false;
      for (var s2 = 0; s2 < segs.length; s2 += 1) {
        if (bx > segs[s2].x0 + 40 && bx + cnt * 36 < segs[s2].x1 - 40) { inside = true; break; }
      }
      if (inside) {
        var heartAt = r() < 0.6 ? Math.floor(r() * cnt) : -1;
        for (var b = 0; b < cnt; b += 1) {
          st.blocks.push({
            x: Math.round(bx + b * 36), y: by, w: 34, h: 34,
            kind: b === heartAt ? 'heart' : 'q', hit: 0
          });
        }
        bx += cnt * 36 + 240 + r() * 200;
      } else {
        bx += 120;
      }
    }

    /* ── 적 ── */
    var en = [6, 9, 12][stage] || 8;
    for (var e = 0; e < en; e += 1) {
      var seg = segs[1 + Math.floor(r() * Math.max(1, segs.length - 1))] || segs[0];
      var span = Math.max(60, seg.x1 - seg.x0 - 200);
      var ex = seg.x0 + 110 + r() * span;
      var isCloud = r() < (stage === 0 ? 0.6 : 0.45);
      st.enemies.push({
        x: Math.round(ex),
        y: isCloud ? GROUND_Y - 56 : GROUND_Y - 18,
        w: isCloud ? 46 : 40,
        h: isCloud ? 34 : 36,
        type: isCloud ? 'cloud' : 'munch',
        homeX: Math.round(ex), range: 52 + r() * 68,
        dir: r() < 0.5 ? -1 : 1, alive: true, t: r() * 4, bob: 0
      });
    }

    /* ── 웅덩이 위 별젤리 아치 ── */
    for (var a = 1; a < segs.length; a += 1) {
      var gg = segs[a].x0 - segs[a - 1].x1;
      if (gg < 60) continue;
      for (var k = 0; k < 4; k += 1) {
        var t2 = k / 3;
        st.coins.push({
          x: segs[a - 1].x1 + gg * t2,
          y: GROUND_Y - 58 - Math.sin(t2 * Math.PI) * 54,
          on: true, t: r() * 2
        });
      }
    }

    /* ── 하늘 구름 ── */
    for (var cl = 0; cl < Math.ceil(len / 520) + 3; cl += 1) {
      st.clouds.push({
        x: cl * 520 + r() * 240,
        y: 60 + r() * 150,
        s: 0.7 + r() * 0.7,
        sp: 0.4 + r() * 0.6
      });
    }

    return st;
  }

  /* ══════════════════ 상태 ══════════════════ */
  var ST = buildStage(1, 0);
  var P = null;
  var G = {
    running: false, paused: false, over: false, clearing: false, finished: false,
    stage: 0, seed: 1, score: 0, coins: 0, time: 0, stageTime: 0, finishTime: 0,
    deaths: 0, shake: 0, sentAt: 0, lastFrame: 0, online: null, room: null, partner: null,
    lastStartAt: 0, partnerPrev: null, penalty: 0, raceStart: 0, hadPartner: false
  };
  var IN = { left: false, right: false, jump: false };
  var parts = [], pops = [];

  function newPlayer(x, y) {
    return {
      x: x, y: y, vx: 0, vy: 0, face: 1, grounded: true, coyote: 0, jumpBuf: 0,
      jumpsLeft: 2, hearts: 3, inv: 0, walk: 0, prevY: y,
      checkpoint: { x: x, y: y }
    };
  }

  /* ══════════════════ 시작·스테이지 ══════════════════ */
  function loadStage(idx, noBanner) {
    G.stage = clamp(idx, 0, STAGE_N - 1);
    ST = buildStage(G.seed, G.stage);
    P = newPlayer(70, GROUND_Y);
    parts = [];
    pops = [];
    G.clearing = false;
    G.stageTime = G.time;
    cam.x = 0;
    cam.y = GROUND_Y + 96 - V.h;
    $('#hudStage').textContent = (G.stage + 1);
    $('#partner').hidden = !G.online;
    if (!noBanner) banner((G.stage + 1) + ' 스테이지\n' + STAGE_NAME[G.stage]);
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
    hideSheets();
    $('#splash').classList.remove('is-on');
    $('#hud').hidden = false;
    $('#pad').hidden = false;
    $('#result').hidden = true;
    $('#pause').hidden = true;
    $('#partner').hidden = !G.online;
    var hint = $('#hint');
    if (hint) {
      hint.classList.remove('is-off');
      hint.textContent = G.online ? '상대와 같은 들판! 먼저 깃발에 닿으면 우승' : (isTouch() ? '왼쪽 버튼으로 달리고, 점프는 두 번까지!' : '← → 로 달리고, 스페이스로 점프 (두 번까지)');
      setTimeout(function () { if (hint) hint.classList.add('is-off'); }, 4200);
    }
    loadStage(Number(stageIdx) || 0, true);
    banner((G.stage + 1) + ' 스테이지\n' + STAGE_NAME[G.stage]);
    if (G.online) sendState(true);
    requestFrame();
  }

  function isTouch() {
    return ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  }

  /* ══════════════════ 입력 ══════════════════ */
  function pressJump() {
    if (!G.running || G.paused || G.over) return;
    if (P) P.jumpBuf = JBUF;
    IN.jump = true;
  }
  function releaseJump() { IN.jump = false; }

  function bindKeys() {
    document.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { IN.left = true; e.preventDefault(); return; }
      if (k === 'ArrowRight' || k === 'd' || k === 'D') { IN.right = true; e.preventDefault(); return; }
      if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'z' || k === 'Z') {
        if (!IN.jump) pressJump();
        e.preventDefault();
        return;
      }
      if (k === 'Escape' || k === 'p' || k === 'P') { togglePause(); }
    });
    document.addEventListener('keyup', function (e) {
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') IN.left = false;
      if (k === 'ArrowRight' || k === 'd' || k === 'D') IN.right = false;
      if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'z' || k === 'Z') releaseJump();
    });
    window.addEventListener('blur', function () {
      IN.left = false; IN.right = false; releaseJump();
    });
  }

  /* 손가락 조작 — 포인터가 어느 버튼 위에 있는지 매번 계산해 미끄러져도 이어짐 */
  function bindPad() {
    var pad = $('#pad');
    if (!pad) return;
    var held = {};   /* pointerId -> act */
    var btns = { left: $('#btnLeft'), right: $('#btnRight'), jump: $('#btnJump') };

    function actAt(x, y) {
      var acts = ['left', 'right', 'jump'];
      for (var i = 0; i < acts.length; i += 1) {
        var el = btns[acts[i]];
        if (!el) continue;
        var r = el.getBoundingClientRect();
        if (x >= r.left - 10 && x <= r.right + 10 && y >= r.top - 10 && y <= r.bottom + 10) return acts[i];
      }
      return null;
    }
    function apply() {
      var left = false, right = false, jump = false;
      Object.keys(held).forEach(function (id) {
        var a = held[id];
        if (a === 'left') left = true;
        if (a === 'right') right = true;
        if (a === 'jump') jump = true;
      });
      IN.left = left;
      IN.right = right;
      if (jump && !IN.jump) pressJump();
      if (!jump) releaseJump();
      Object.keys(btns).forEach(function (k) {
        if (btns[k]) btns[k].classList.toggle('is-down', (k === 'left' && left) || (k === 'right' && right) || (k === 'jump' && jump));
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

  /* ══════════════════ 물리 ══════════════════ */
  function jumpNow(n) {
    var p = P;
    if (!p) return;
    if (n === 1) {
      p.vy = JUMP_V;
      p.jumpsLeft = 1;
      p.coyote = 0;
      p.grounded = false;
      puff(p.x, p.y, 4);
      SFX.jump(false);
    } else {
      p.vy = JUMP2_V;
      p.jumpsLeft = 0;
      ring(p.x, p.y - 10);
      SFX.jump(true);
    }
    p.jumpBuf = 0;
  }

  function land(s, wasGrounded) {
    var p = P;
    var vy = p.vy;
    p.y = s.y;
    p.vy = 0;
    p.grounded = true;
    p.jumpsLeft = 2;
    p.coyote = COYOTE;
    if (!wasGrounded && vy > 260) puff(p.x, s.y, 3);
    /* 웅덩이 가장자리에서 떨어지지 않도록 끝에서 44 만큼 떨어진 곳까지만 체크포인트 */
    if (s.kind === 'ground' && p.x < s.x + s.w - 44 && p.x > p.checkpoint.x) {
      p.checkpoint = { x: p.x, y: s.y };
    }
  }

  function moveX(dt) {
    var p = P;
    p.x += p.vx * dt;
    var left = p.x - PW / 2, right = p.x + PW / 2, top = p.y - PH, bottom = p.y;
    var i, s;
    for (i = 0; i < ST.solids.length; i += 1) {
      s = ST.solids[i];
      if (s.kind === 'plat') continue;
      if (right <= s.x || left >= s.x + s.w || bottom <= s.y + 1 || top >= s.y + s.h) continue;
      if (p.vx > 0) { p.x = s.x - PW / 2; }
      else if (p.vx < 0) { p.x = s.x + s.w + PW / 2; }
      p.vx = 0;
      left = p.x - PW / 2;
      right = p.x + PW / 2;
    }
    for (i = 0; i < ST.blocks.length; i += 1) {
      s = ST.blocks[i];
      if (right <= s.x || left >= s.x + s.w || bottom <= s.y + 1 || top >= s.y + s.h) continue;
      if (p.vx > 0) { p.x = s.x - PW / 2; }
      else if (p.vx < 0) { p.x = s.x + s.w + PW / 2; }
      p.vx = 0;
      left = p.x - PW / 2;
      right = p.x + PW / 2;
    }
    p.x = clamp(p.x, 20, ST.len - 30);
  }

  function moveY(dt) {
    var p = P;
    var wasGrounded = p.grounded;
    p.vy = Math.min(FALL_MAX, p.vy + GRAV * dt);
    p.y += p.vy * dt;
    p.grounded = false;
    var left = p.x - PW / 2, right = p.x + PW / 2;
    var i, s;
    for (i = 0; i < ST.solids.length; i += 1) {
      s = ST.solids[i];
      if (right <= s.x || left >= s.x + s.w) continue;
      if (s.kind === 'plat') {
        if (p.vy >= 0 && p.prevY <= s.y + 8 && p.y >= s.y && p.y <= s.y + 30) land(s, wasGrounded);
        continue;
      }
      if (p.y <= s.y || p.y - PH >= s.y + s.h) continue;
      if (p.vy > 0) {
        land(s, wasGrounded);
      } else if (p.vy < 0) {
        p.y = s.y + s.h + PH;
        p.vy = 80;
      }
    }
    for (i = 0; i < ST.blocks.length; i += 1) {
      s = ST.blocks[i];
      if (right <= s.x || left >= s.x + s.w) continue;
      if (p.y <= s.y || p.y - PH >= s.y + s.h) continue;
      if (p.vy > 0) {
        land(s, wasGrounded);
      } else if (p.vy < 0) {
        p.y = s.y + s.h + PH;
        p.vy = 80;
        bonk(s);
      }
    }
    if (p.y > GROUND_Y + 300) fallOut();
  }

  function bonk(b) {
    if (b.kind === 'q') {
      b.kind = 'used';
      b.hit = 0.32;
      G.coins += 1;
      G.score += 10;
      sparkle(b.x + b.w / 2, b.y - 4, 5);
      popupAt(b.x + b.w / 2, b.y - 14, '+10', '#E0A21B');
      SFX.coin();
    } else if (b.kind === 'heart') {
      b.kind = 'used';
      b.hit = 0.32;
      if (P && P.hearts < 3) {
        P.hearts += 1;
        popupAt(b.x + b.w / 2, b.y - 14, '+1 ♥', '#E9726A');
        SFX.heart();
      } else {
        G.score += 30;
        popupAt(b.x + b.w / 2, b.y - 14, '+30', '#E0A21B');
        SFX.heart();
      }
      updateHud(true);
    }
  }

  /* ══════════════════ 업데이트 ══════════════════ */
  function updatePlayer(dt) {
    var p = P;
    if (!p) return;
    p.inv = Math.max(0, p.inv - dt);
    p.coyote = Math.max(0, p.coyote - dt);
    p.jumpBuf = Math.max(0, p.jumpBuf - dt);

    var dir = (IN.right ? 1 : 0) - (IN.left ? 1 : 0);
    var locked = G.clearing || G.finished;
    if (dir && !locked) {
      p.vx += dir * ACC * dt;
      p.face = dir;
      p.walk += dt;
    } else {
      var d = DEC * dt * (locked ? 1.8 : 1);
      if (Math.abs(p.vx) <= d) p.vx = 0;
      else p.vx -= (p.vx > 0 ? d : -d);
    }
    p.vx = clamp(p.vx, -RUN, RUN);

    /* 점프 버튼을 일찍 떼면 낮게 뛴다 */
    if (!IN.jump && p.vy < -235) p.vy = -235;

    if (p.jumpBuf > 0 && !locked) {
      if (p.grounded || p.coyote > 0) jumpNow(1);
      else if (p.jumpsLeft > 0) jumpNow(2);
    }

    p.prevY = p.y;
    moveX(dt);
    moveY(dt);
  }

  function updateEnemies(dt) {
    var i, e, p = P;
    if (!p) return;
    for (i = 0; i < ST.enemies.length; i += 1) {
      e = ST.enemies[i];
      if (!e.alive) continue;
      if (e.x < cam.x - 320 || e.x > cam.x + V.w + 320) continue;   /* 화면 밖은 잠깐 쉽니다 */
      e.t += dt;
      if (e.type === 'cloud') {
        e.x = e.homeX + Math.sin(e.t * 1.15) * e.range;
        e.bob = Math.sin(e.t * 2.4) * 4;
        e.dir = Math.cos(e.t * 1.15) >= 0 ? 1 : -1;
      } else {
        e.x += e.dir * 54 * dt;
        if (e.x < e.homeX - e.range) { e.x = e.homeX - e.range; e.dir = 1; }
        if (e.x > e.homeX + e.range) { e.x = e.homeX + e.range; e.dir = -1; }
        e.bob = Math.abs(Math.sin(e.t * 7)) * 3;
      }
      var ey = e.y + e.bob;
      var dx = Math.abs(p.x - e.x);
      var dy = Math.abs((p.y - PH / 2) - ey);
      if (dx < PW / 2 + e.w / 2 - 7 && dy < PH / 2 + e.h / 2 - 7) {
        /* 발이 적의 위쪽 절반에 있으면 밟은 것으로 (빠른 낙하에서도 놓치지 않게) */
        if (p.vy > 40 && p.prevY <= ey + 2) stomp(e);
        else if (p.inv <= 0) hurt(e);
      }
    }
  }

  function stomp(e) {
    e.alive = false;
    G.score += 60;
    burst(e.x, e.y + e.bob, e.type === 'cloud' ? '#FFFFFF' : '#D9C9F8', 11);
    popupAt(e.x, e.y - 24, '+60', '#7C3AED');
    if (P) {
      P.vy = -540;
      P.jumpsLeft = Math.max(P.jumpsLeft, 1);
      P.grounded = false;
      P.inv = Math.max(P.inv, 0.3);
    }
    SFX.stomp();
    G.shake = 4;
  }

  function hurt(e) {
    var p = P;
    if (!p || G.clearing || G.finished || p.inv > 0) return;
    p.hearts -= 1;
    p.inv = 1.8;
    p.vx = (p.x < e.x ? -1 : 1) * 250;
    p.vy = -370;
    p.grounded = false;
    SFX.hurt();
    G.shake = 9;
    updateHud(true);
    if (p.hearts <= 0) die();
  }

  function fallOut() {
    /* 웅덩이에 빠짐 — 하트 하나를 잃고 마지막으로 딛던 땅에서 다시 */
    var p = P;
    if (!p) return;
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
    var np = newPlayer(cp.x, Math.max(20, cp.y - 70));
    np.hearts = Math.max(1, hearts || 3);
    np.inv = 1.8;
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
      if (Math.abs(p.x - c.x) < 27 && Math.abs((p.y - PH * 0.55) - c.y) < 34) {
        c.on = false;
        G.coins += 1;
        G.score += 10;
        sparkle(c.x, c.y, 4);
        popupAt(c.x, c.y - 12, '+10', '#E0A21B');
        SFX.coin();
        updateHud();
      }
    }
  }

  function checkFlag() {
    var p = P;
    if (!p || G.clearing || G.finished) return;
    if (p.x > ST.flagX - 16 && p.y > GROUND_Y - 170) clearStage();
  }

  function clearStage() {
    G.clearing = true;
    var used = Math.max(0, G.time - G.stageTime);
    var bonus = 200 + Math.max(0, 300 - Math.round(used * 6));
    G.score += bonus;
    SFX.clear();
    banner('스테이지 ' + (G.stage + 1) + ' 도착!\n+' + bonus + '점');
    confettiBurst();
    var idx = G.stage;
    if (idx >= STAGE_N - 1) {
      setTimeout(function () {
        if (!G.running) return;
        if (G.online) finishRace();
        else finishSolo();
      }, 1250);
    } else {
      setTimeout(function () {
        if (!G.running) return;
        G.stage += 1;
        loadStage(G.stage);
        if (G.online) sendState(true);
      }, 1350);
    }
  }

  function updateCamera(dt) {
    var p = P;
    if (!p) return;
    var tx = clamp(p.x - V.w * 0.42, 0, Math.max(0, ST.len - V.w));
    var ty = GROUND_Y + 96 - V.h;
    if (p.y - PH < cam.y + 34) ty = Math.min(ty, p.y - PH - 34);
    cam.x += (tx - cam.x) * Math.min(1, dt * 8);
    cam.y += (ty - cam.y) * Math.min(1, dt * 6);
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 40);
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
      q.y -= 42 * dt;
    }
  }

  function update(dt) {
    if (G.online) G.time = G.penalty + (performance.now() - G.raceStart) / 1000;
    else G.time += dt;
    updatePlayer(dt);
    updateEnemies(dt);
    updateCoins(dt);
    updateParticles(dt);
    checkFlag();
    updateCamera(dt);
    if (G.online) sendState(false);
    updateHud();
  }

  /* ══════════════════ 그림 ══════════════════ */
  function setWorld() {
    CTX.setTransform(K, 0, 0, K, -cam.x * K, -cam.y * K);
  }

  function drawSky() {
    CTX.setTransform(1, 0, 0, 1, 0, 0);
    if (!SKY_GRAD) {
      SKY_GRAD = CTX.createLinearGradient(0, 0, 0, CH);
      SKY_GRAD.addColorStop(0, '#B7E1FB');
      SKY_GRAD.addColorStop(0.5, '#E2F3FF');
      SKY_GRAD.addColorStop(1, '#FFF5E6');
    }
    CTX.fillStyle = SKY_GRAD;
    CTX.fillRect(0, 0, CW, CH);

    /* 해 */
    var sx = CW * 0.78, sy = CH * 0.16, sr = Math.max(28, CH * 0.09);
    var g = CTX.createRadialGradient(sx, sy, sr * 0.2, sx, sy, sr * 2.6);
    g.addColorStop(0, 'rgba(255,246,205,.95)');
    g.addColorStop(0.45, 'rgba(255,240,190,.35)');
    g.addColorStop(1, 'rgba(255,240,190,0)');
    CTX.fillStyle = g;
    CTX.beginPath();
    CTX.arc(sx, sy, sr * 2.6, 0, Math.PI * 2);
    CTX.fill();
    CTX.fillStyle = 'rgba(255,250,224,.95)';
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
    CTX.save();
    CTX.translate(cam.x * 0.55, 0);
    var y = GROUND_Y + 18;
    for (var i = 0; i < 22; i += 1) hill(i * 330 - 90, y, 124, '#D7EEDF');
    CTX.restore();
    CTX.save();
    CTX.translate(cam.x * 0.28, 0);
    var y2 = GROUND_Y + 28;
    for (var j = 0; j < 14; j += 1) hill(j * 470 + 90, y2, 168, '#C8E8D5');
    CTX.restore();
  }

  function drawClouds(t) {
    CTX.save();
    CTX.translate(cam.x * 0.72, 0);
    for (var i = 0; i < ST.clouds.length; i += 1) {
      var c = ST.clouds[i];
      CTX.globalAlpha = 0.9;
      CTX.fillStyle = '#FFFFFF';
      CTX.beginPath();
      CTX.arc(c.x, c.y, 26 * c.s, 0, Math.PI * 2);
      CTX.arc(c.x + 24 * c.s, c.y - 8 * c.s, 20 * c.s, 0, Math.PI * 2);
      CTX.arc(c.x + 46 * c.s, c.y + 2 * c.s, 22 * c.s, 0, Math.PI * 2);
      CTX.arc(c.x + 22 * c.s, c.y + 12 * c.s, 24 * c.s, 0, Math.PI * 2);
      CTX.fill();
    }
    CTX.globalAlpha = 1;
    CTX.restore();
  }

  function drawGround() {
    var i, s;
    /* 웅덩이 — 아래로 갈수록 흐려지는 그늘로 깊어 보이게 */
    var segs = [];
    for (i = 0; i < ST.solids.length; i += 1) {
      if (ST.solids[i].kind === 'ground') segs.push(ST.solids[i]);
    }
    segs.sort(function (a, b) { return a.x - b.x; });
    for (i = 0; i + 1 < segs.length; i += 1) {
      var gx0 = segs[i].x + segs[i].w;
      var gx1 = segs[i + 1].x;
      if (gx1 <= gx0) continue;
      if (gx1 < cam.x - 40 || gx0 > cam.x + V.w + 40) continue;
      var pitBottom = Math.max(0, cam.y + V.h - GROUND_Y + 4);
      CTX.fillStyle = '#E7D5B2';
      CTX.fillRect(gx0, GROUND_Y, gx1 - gx0, pitBottom);
      var pitG = CTX.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + 96);
      pitG.addColorStop(0, 'rgba(96,74,46,.28)');
      pitG.addColorStop(0.6, 'rgba(96,74,46,.10)');
      pitG.addColorStop(1, 'rgba(96,74,46,0)');
      CTX.fillStyle = pitG;
      CTX.fillRect(gx0, GROUND_Y, gx1 - gx0, 96);
    }
    for (i = 0; i < ST.solids.length; i += 1) {
      s = ST.solids[i];
      if (s.kind !== 'ground') continue;
      if (s.x + s.w < cam.x - 60 || s.x > cam.x + V.w + 60) continue;
      CTX.fillStyle = '#F2E2C2';
      CTX.fillRect(s.x, s.y + 18, s.w, s.h);
      CTX.fillStyle = '#EAD6AF';
      for (var dx = s.x + 16; dx < s.x + s.w - 8; dx += 58) {
        CTX.beginPath();
        CTX.arc(dx, s.y + 54 + ((dx / 58) % 2) * 22, 4, 0, Math.PI * 2);
        CTX.fill();
        CTX.beginPath();
        CTX.arc(dx + 26, s.y + 108 + ((dx / 58) % 3) * 16, 2.6, 0, Math.PI * 2);
        CTX.fill();
      }
      /* 잔디 */
      CTX.fillStyle = '#A6DCB3';
      CTX.fillRect(s.x, s.y, s.w, 18);
      for (var gx = s.x; gx < s.x + s.w; gx += 20) {
        CTX.beginPath();
        CTX.arc(gx + 10, s.y + 18, 9, Math.PI, 0);
        CTX.fill();
      }
      CTX.fillStyle = '#8ECD9E';
      CTX.fillRect(s.x, s.y + 18, s.w, 4);
      /* 꽃 */
      for (var f = 0; f < ST.flowers.length; f += 1) {
        var fl = ST.flowers[f];
        if (fl.x < s.x || fl.x > s.x + s.w) continue;
        var fy = s.y - 4 * fl.s;
        CTX.fillStyle = '#7FBF92';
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

  function drawPlatforms() {
    for (var i = 0; i < ST.solids.length; i += 1) {
      var s = ST.solids[i];
      if (s.kind !== 'plat') continue;
      if (s.x + s.w < cam.x - 60 || s.x > cam.x + V.w + 60) continue;
      CTX.fillStyle = 'rgba(120,90,50,.10)';
      roundRect(CTX, s.x + 1, s.y + 4, s.w, s.h, 8);
      CTX.fill();
      CTX.fillStyle = '#F6E7C8';
      roundRect(CTX, s.x, s.y, s.w, s.h, 8);
      CTX.fill();
      CTX.fillStyle = '#A6DCB3';
      roundRect(CTX, s.x, s.y, s.w, 8, 8);
      CTX.fill();
      CTX.fillStyle = '#8ECD9E';
      CTX.fillRect(s.x + 2, s.y + 7, s.w - 4, 3);
    }
  }

  function drawBlocks(t) {
    for (var i = 0; i < ST.blocks.length; i += 1) {
      var b = ST.blocks[i];
      if (b.x + b.w < cam.x - 40 || b.x > cam.x + V.w + 40) continue;
      var off = 0;
      if (b.hit > 0) { b.hit = Math.max(0, b.hit - 0.016); off = Math.sin((0.32 - b.hit) * 22) * 4; }
      var y = b.y + off;
      if (b.kind === 'used') {
        CTX.fillStyle = '#E7DAC4';
        roundRect(CTX, b.x, y, b.w, b.h, 7);
        CTX.fill();
        CTX.strokeStyle = 'rgba(160,130,90,.3)';
        CTX.lineWidth = 2;
        CTX.stroke();
        CTX.fillStyle = 'rgba(160,130,90,.35)';
        CTX.beginPath(); CTX.arc(b.x + 10, y + 12, 2, 0, Math.PI * 2); CTX.fill();
        CTX.beginPath(); CTX.arc(b.x + 24, y + 22, 2, 0, Math.PI * 2); CTX.fill();
      } else if (b.kind === 'heart') {
        CTX.fillStyle = '#FFD3DE';
        roundRect(CTX, b.x, y, b.w, b.h, 7);
        CTX.fill();
        CTX.strokeStyle = '#F0A7BA';
        CTX.lineWidth = 2;
        CTX.stroke();
        heartPath(CTX, b.x + b.w / 2, y + b.h / 2 + 1, 8);
        CTX.fillStyle = '#E9726A';
        CTX.fill();
      } else {
        var bg = CTX.createLinearGradient(b.x, y, b.x, y + b.h);
        bg.addColorStop(0, '#FFE7BE');
        bg.addColorStop(1, '#F9CE8B');
        CTX.fillStyle = bg;
        roundRect(CTX, b.x, y, b.w, b.h, 7);
        CTX.fill();
        CTX.strokeStyle = '#E6AE64';
        CTX.lineWidth = 2;
        CTX.stroke();
        CTX.fillStyle = '#FFFDF7';
        CTX.font = '700 19px "Gowun Batang", Georgia, serif';
        CTX.textAlign = 'center';
        CTX.textBaseline = 'middle';
        CTX.fillText('?', b.x + b.w / 2, y + b.h / 2 + 1);
      }
    }
    CTX.textAlign = 'left';
    CTX.textBaseline = 'alphabetic';
  }

  function starPath(ctx, cx, cy, outer, inner, points) {
    ctx.beginPath();
    for (var i = 0; i < points * 2; i += 1) {
      var r = i % 2 === 0 ? outer : inner;
      var a = (Math.PI / points) * i - Math.PI / 2;
      var x = cx + Math.cos(a) * r;
      var y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function heartPath(ctx, cx, cy, r) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + r * 0.72);
    ctx.bezierCurveTo(cx - r * 1.5, cy - r * 0.3, cx - r * 0.55, cy - r * 1.25, cx, cy - r * 0.42);
    ctx.bezierCurveTo(cx + r * 0.55, cy - r * 1.25, cx + r * 1.5, cy - r * 0.3, cx, cy + r * 0.72);
    ctx.closePath();
  }

  function drawCoins(t) {
    for (var i = 0; i < ST.coins.length; i += 1) {
      var c = ST.coins[i];
      if (!c.on) continue;
      if (c.x < cam.x - 40 || c.x > cam.x + V.w + 40) continue;
      var bob = Math.sin(c.t * 2.6 + i) * 3;
      var y = c.y + bob;
      CTX.save();
      CTX.globalAlpha = 0.35;
      CTX.fillStyle = '#FFE9A8';
      CTX.beginPath();
      CTX.arc(c.x, y, 15, 0, Math.PI * 2);
      CTX.fill();
      CTX.restore();
      starPath(CTX, c.x, y, 11, 5, 5);
      var g = CTX.createLinearGradient(c.x, y - 11, c.x, y + 11);
      g.addColorStop(0, '#FFE9A0');
      g.addColorStop(1, '#F5BE3C');
      CTX.fillStyle = g;
      CTX.fill();
      CTX.strokeStyle = 'rgba(214,150,40,.55)';
      CTX.lineWidth = 1.4;
      CTX.stroke();
      CTX.fillStyle = 'rgba(255,255,255,.9)';
      CTX.beginPath();
      CTX.arc(c.x - 3, y - 3.5, 1.8, 0, Math.PI * 2);
      CTX.fill();
    }
  }

  function drawFlag(t) {
    var x = ST.flagX, y = GROUND_Y;
    /* 아기방 — 아기침대와 이불 */
    CTX.fillStyle = 'rgba(150,120,80,.10)';
    roundRect(CTX, x - 74, y - 4, 150, 12, 6);
    CTX.fill();

    /* 깃대 */
    CTX.fillStyle = '#D9BE8E';
    roundRect(CTX, x - 3, y - 178, 6, 178, 3);
    CTX.fill();
    CTX.fillStyle = '#C6A97A';
    CTX.beginPath();
    CTX.arc(x, y - 180, 6, 0, Math.PI * 2);
    CTX.fill();

    /* 깃발 — 아기 이불 색 */
    var wave = Math.sin(t * 2) * 4;
    var grd = CTX.createLinearGradient(x, y - 174, x + 84, y - 122);
    grd.addColorStop(0, '#FFC2D2');
    grd.addColorStop(1, '#F79FB8');
    CTX.fillStyle = grd;
    CTX.beginPath();
    CTX.moveTo(x + 2, y - 174);
    CTX.quadraticCurveTo(x + 44, y - 168 + wave, x + 82, y - 158 + wave);
    CTX.quadraticCurveTo(x + 44, y - 140 + wave, x + 2, y - 122);
    CTX.closePath();
    CTX.fill();
    CTX.fillStyle = 'rgba(255,255,255,.85)';
    starPath(CTX, x + 34, y - 148 + wave * 0.5, 8, 3.6, 5);
    CTX.fill();

    /* 아기침대 */
    var cy = y - 46;
    CTX.fillStyle = '#F6E3BE';
    roundRect(CTX, x + 10, cy, 62, 40, 8);
    CTX.fill();
    CTX.strokeStyle = '#DFC08A';
    CTX.lineWidth = 2;
    CTX.stroke();
    CTX.fillStyle = '#FFFDF7';
    roundRect(CTX, x + 14, cy + 8, 54, 24, 6);
    CTX.fill();
    CTX.fillStyle = '#CFE3FA';
    roundRect(CTX, x + 16, cy + 18, 50, 12, 5);
    CTX.fill();
    /* 기둥 */
    CTX.fillStyle = '#DFC08A';
    CTX.fillRect(x + 10, cy + 34, 62, 5);
    /* 아기 별 모빌 */
    CTX.strokeStyle = '#C6A97A';
    CTX.lineWidth = 1.6;
    CTX.beginPath();
    CTX.moveTo(x + 41, cy);
    CTX.lineTo(x + 41, cy - 12);
    CTX.stroke();
    CTX.fillStyle = '#F7DE9E';
    starPath(CTX, x + 41, cy - 16, 6, 2.6, 5);
    CTX.fill();

    /* 안내 글자 */
    CTX.font = '700 13px "Gowun Batang", Georgia, serif';
    CTX.textAlign = 'center';
    CTX.fillStyle = '#8A6A9A';
    CTX.fillText('아기방', x + 40, y - 58);
    CTX.textAlign = 'left';
  }

  function drawEnemy(e) {
    var y = e.y + (e.bob || 0);
    if (e.type === 'cloud') {
      CTX.save();
      CTX.globalAlpha = 0.22;
      CTX.fillStyle = '#8FA0C8';
      CTX.beginPath();
      CTX.ellipse(e.x, y + 18, 22, 5, 0, 0, Math.PI * 2);
      CTX.fill();
      CTX.restore();
      CTX.fillStyle = '#FDFEFF';
      CTX.beginPath();
      CTX.arc(e.x - 12, y + 2, 14, 0, Math.PI * 2);
      CTX.arc(e.x + 2, y - 6, 17, 0, Math.PI * 2);
      CTX.arc(e.x + 16, y + 2, 13, 0, Math.PI * 2);
      CTX.arc(e.x + 2, y + 8, 16, 0, Math.PI * 2);
      CTX.fill();
      CTX.strokeStyle = 'rgba(160,180,210,.5)';
      CTX.lineWidth = 1.4;
      CTX.stroke();
      /* 졸린 눈 */
      CTX.strokeStyle = '#6C7A96';
      CTX.lineWidth = 2;
      CTX.lineCap = 'round';
      CTX.beginPath();
      CTX.arc(e.x - 6, y + 2, 4, 0.2, Math.PI - 0.2, false);
      CTX.stroke();
      CTX.beginPath();
      CTX.arc(e.x + 8, y + 1, 4, 0.2, Math.PI - 0.2, false);
      CTX.stroke();
      CTX.fillStyle = 'rgba(244,160,170,.6)';
      CTX.beginPath(); CTX.arc(e.x - 10, y + 8, 3.2, 0, Math.PI * 2); CTX.fill();
      CTX.beginPath(); CTX.arc(e.x + 12, y + 7, 3.2, 0, Math.PI * 2); CTX.fill();
      /* z */
      var zt = (e.t % 1.6) / 1.6;
      CTX.globalAlpha = 0.75 * (1 - zt);
      CTX.fillStyle = '#8FA0C8';
      CTX.font = '700 ' + (9 + zt * 6).toFixed(1) + 'px "Gowun Batang", Georgia, serif';
      CTX.fillText('z', e.x + 20, y - 16 - zt * 14);
      CTX.globalAlpha = 1;
    } else {
      CTX.save();
      CTX.globalAlpha = 0.2;
      CTX.fillStyle = '#8A6AA8';
      CTX.beginPath();
      CTX.ellipse(e.x, GROUND_Y - 2, 19, 4.6, 0, 0, Math.PI * 2);
      CTX.fill();
      CTX.restore();
      /* 발 */
      CTX.fillStyle = '#7E63B8';
      CTX.beginPath();
      CTX.ellipse(e.x - 8, y + 16, 7, 4, 0, 0, Math.PI * 2);
      CTX.fill();
      CTX.beginPath();
      CTX.ellipse(e.x + 8, y + 16, 7, 4, 0, 0, Math.PI * 2);
      CTX.fill();
      /* 몸 */
      var bg = CTX.createLinearGradient(e.x, y - 18, e.x, y + 18);
      bg.addColorStop(0, '#D9C9F8');
      bg.addColorStop(1, '#B49BEB');
      CTX.fillStyle = bg;
      CTX.beginPath();
      CTX.ellipse(e.x, y, 19, 18, 0, 0, Math.PI * 2);
      CTX.fill();
      CTX.strokeStyle = 'rgba(126,99,184,.45)';
      CTX.lineWidth = 1.6;
      CTX.stroke();
      /* 입 */
      var open = 4 + Math.abs(Math.sin(e.t * 6)) * 5;
      CTX.fillStyle = '#6B4A8A';
      CTX.beginPath();
      CTX.ellipse(e.x, y + 5, 8, open, 0, 0, Math.PI * 2);
      CTX.fill();
      CTX.fillStyle = '#FFB4C6';
      CTX.beginPath();
      CTX.ellipse(e.x, y + 5 + open * 0.35, 5, open * 0.5, 0, 0, Math.PI * 2);
      CTX.fill();
      /* 눈 */
      CTX.fillStyle = '#FFFDF7';
      CTX.beginPath();
      CTX.arc(e.x - 7, y - 7, 4.6, 0, Math.PI * 2);
      CTX.arc(e.x + 7, y - 7, 4.6, 0, Math.PI * 2);
      CTX.fill();
      CTX.fillStyle = '#3A2B52';
      CTX.beginPath();
      CTX.arc(e.x - 6.4, y - 6.6, 2.2, 0, Math.PI * 2);
      CTX.arc(e.x + 7.6, y - 6.6, 2.2, 0, Math.PI * 2);
      CTX.fill();
    }
  }

  function drawEnemies() {
    for (var i = 0; i < ST.enemies.length; i += 1) {
      var e = ST.enemies[i];
      if (!e.alive) continue;
      if (e.x < cam.x - 80 || e.x > cam.x + V.w + 80) continue;
      drawEnemy(e);
    }
  }

  function drawTosil(p, partner, name) {
    if (!p) return;
    var blink = p.inv > 0 && (Math.floor(p.inv * 12) % 2 === 0);
    if (blink && !partner) return;

    var bob = (p.grounded && Math.abs(p.vx) > 24) ? Math.abs(Math.sin(p.walk * 12)) * 2.4 : 0;
    var jumping = !p.grounded;

    CTX.save();
    if (partner) CTX.globalAlpha = 0.62;
    CTX.translate(p.x, p.y);

    if (!jumping && !partner) {
      CTX.save();
      CTX.globalAlpha = 0.16;
      CTX.fillStyle = '#5B4A30';
      CTX.beginPath();
      CTX.ellipse(0, -2, 16, 5, 0, 0, Math.PI * 2);
      CTX.fill();
      CTX.restore();
    }

    CTX.scale(p.face < 0 ? -1 : 1, 1);
    CTX.translate(0, -bob);

    /* 발 */
    var step = p.grounded ? Math.sin(p.walk * 12) * 4 : (jumping ? 3 : 0);
    CTX.fillStyle = '#F2A65A';
    CTX.beginPath();
    CTX.ellipse(-7 + step, -3, 6.6, 3.8, 0, 0, Math.PI * 2);
    CTX.fill();
    CTX.beginPath();
    CTX.ellipse(7 - step, -3, 6.6, 3.8, 0, 0, Math.PI * 2);
    CTX.fill();

    /* 몸통 */
    var bodyG = CTX.createLinearGradient(-18, -46, 18, -4);
    bodyG.addColorStop(0, '#FFF9E7');
    bodyG.addColorStop(0.6, '#FFEFC6');
    bodyG.addColorStop(1, '#FFE0A2');
    CTX.fillStyle = bodyG;
    CTX.beginPath();
    CTX.ellipse(0, -25, 17.5, 20, 0, 0, Math.PI * 2);
    CTX.fill();
    CTX.strokeStyle = 'rgba(214,168,96,.5)';
    CTX.lineWidth = 1.5;
    CTX.stroke();

    /* 배 */
    CTX.fillStyle = 'rgba(255,255,255,.72)';
    CTX.beginPath();
    CTX.ellipse(1, -18, 10, 10.5, 0, 0, Math.PI * 2);
    CTX.fill();

    /* 날개 */
    CTX.fillStyle = '#FFE3AC';
    CTX.strokeStyle = 'rgba(214,168,96,.42)';
    CTX.lineWidth = 1.3;
    CTX.beginPath();
    if (jumping) CTX.ellipse(-15, -35, 6.6, 10.5, -0.55, 0, Math.PI * 2);
    else CTX.ellipse(-15, -26, 6.2, 9, 0.3, 0, Math.PI * 2);
    CTX.fill();
    CTX.stroke();

    /* 머리 털 */
    CTX.strokeStyle = '#F0B45E';
    CTX.lineWidth = 2.4;
    CTX.lineCap = 'round';
    CTX.beginPath();
    CTX.moveTo(-2, -43);
    CTX.quadraticCurveTo(-5, -50, 1, -51.5);
    CTX.stroke();

    /* 눈 */
    var closed = Math.sin(performance.now() / 1000 * 1.1) > 0.994;
    if (!closed) {
      CTX.fillStyle = '#4A3B2A';
      CTX.beginPath(); CTX.ellipse(4, -30, 2.3, 3, 0, 0, Math.PI * 2); CTX.fill();
      CTX.beginPath(); CTX.ellipse(12, -30, 2.3, 3, 0, 0, Math.PI * 2); CTX.fill();
      CTX.fillStyle = 'rgba(255,255,255,.92)';
      CTX.beginPath(); CTX.arc(4.9, -31.3, 0.95, 0, Math.PI * 2); CTX.fill();
      CTX.beginPath(); CTX.arc(12.9, -31.3, 0.95, 0, Math.PI * 2); CTX.fill();
    } else {
      CTX.strokeStyle = '#4A3B2A';
      CTX.lineWidth = 1.7;
      CTX.beginPath(); CTX.moveTo(2, -30); CTX.lineTo(6.2, -30); CTX.stroke();
      CTX.beginPath(); CTX.moveTo(9.8, -30); CTX.lineTo(14, -30); CTX.stroke();
    }

    /* 볼 */
    CTX.fillStyle = 'rgba(244,150,164,.5)';
    CTX.beginPath(); CTX.ellipse(2.4, -23, 4.4, 3.1, 0, 0, Math.PI * 2); CTX.fill();
    CTX.beginPath(); CTX.ellipse(15.2, -23.6, 3.6, 2.6, 0, 0, Math.PI * 2); CTX.fill();

    /* 부리 */
    CTX.fillStyle = '#F4A259';
    CTX.beginPath();
    CTX.moveTo(14.6, -28.4);
    CTX.lineTo(23, -25.2);
    CTX.lineTo(14.6, -21.8);
    CTX.closePath();
    CTX.fill();

    CTX.restore();

    /* 이름표 (둘이 할 때) */
    if (partner && name) {
      CTX.save();
      CTX.font = '700 10px "Gowun Batang", Georgia, serif';
      CTX.textAlign = 'center';
      var tw = CTX.measureText(name).width + 14;
      CTX.fillStyle = 'rgba(255,253,248,.9)';
      roundRect(CTX, p.x - tw / 2, p.y - PH - 26, tw, 16, 8);
      CTX.fill();
      CTX.strokeStyle = 'rgba(124,58,237,.25)';
      CTX.lineWidth = 1;
      CTX.stroke();
      CTX.fillStyle = '#6D28D9';
      CTX.fillText(name, p.x, p.y - PH - 14);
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
      cur = { x: o.x, y: o.y, face: 1, vx: 0, vy: 0, grounded: true, walk: 0, inv: 0, stage: o.stage, hearts: o.hearts };
    } else {
      cur.x += (o.x - cur.x) * 0.22;
      cur.y += (o.y - cur.y) * 0.22;
      cur.vx = o.x - cur.x;
      cur.grounded = Math.abs(o.y - cur.y) < 2;
      cur.walk = (cur.walk || 0) + (Math.abs(cur.vx) > 0.6 ? 0.05 : 0);
      if (Math.abs(cur.vx) > 0.8) cur.face = cur.vx > 0 ? 1 : -1;
    }
    G.partnerPrev = cur;
    drawTosil({ x: cur.x, y: cur.y, face: cur.face, vx: cur.vx, vy: 0, grounded: Math.abs(o.y - cur.y) < 3, walk: cur.walk || 0, inv: 0 }, true, o.name);
  }

  function drawPlayer() {
    if (!P) return;
    drawTosil(P, false);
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
    drawClouds(T);
    drawGround();
    drawPlatforms();
    drawFlag(T);
    drawBlocks(T);
    drawCoins(T);
    drawEnemies();
    drawPartner();
    drawPlayer();
    drawParticles();
    CTX.setTransform(1, 0, 0, 1, 0, 0);
  }

  /* ══════════════════ 효과 ══════════════════ */
  function puff(x, y, n) {
    for (var i = 0; i < n; i += 1) {
      parts.push({
        x: x + (rnd() - 0.5) * 18, y: y - 2,
        vx: (rnd() - 0.5) * 70, vy: -30 - rnd() * 60,
        life: 0.35 + rnd() * 0.2, max: 0.55, r: 2.4 + rnd() * 2, col: 'rgba(255,255,255,.9)'
      });
    }
  }
  function ring(x, y) {
    for (var i = 0; i < 8; i += 1) {
      var a = (Math.PI * 2 * i) / 8;
      parts.push({
        x: x, y: y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 50 + 20,
        life: 0.4, max: 0.4, r: 2.4, col: 'rgba(255,232,180,.95)'
      });
    }
  }
  function burst(x, y, col, n) {
    for (var i = 0; i < n; i += 1) {
      var a = rnd() * Math.PI * 2;
      parts.push({
        x: x, y: y, vx: Math.cos(a) * (40 + rnd() * 90), vy: Math.sin(a) * (40 + rnd() * 90) - 30,
        life: 0.4 + rnd() * 0.3, max: 0.7, r: 2 + rnd() * 2.6, col: col
      });
    }
  }
  function sparkle(x, y, n) {
    for (var i = 0; i < n; i += 1) {
      parts.push({
        x: x + (rnd() - 0.5) * 12, y: y + (rnd() - 0.5) * 12,
        vx: (rnd() - 0.5) * 50, vy: -50 - rnd() * 50,
        life: 0.45, max: 0.45, r: 1.8 + rnd() * 1.6, col: '#FFEBA8'
      });
    }
  }
  function popupAt(x, y, text, col) {
    pops.push({ x: x, y: y, text: text, col: col || '#7C3AED', life: 0.8, max: 0.8 });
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
    fxTimer = setTimeout(function () { el.hidden = true; }, 1500);
  }
  function confettiBurst() {
    var box = $('#confetti');
    if (!box) return;
    box.innerHTML = '';
    var cols = ['#F6A6A0', '#F8CB9A', '#F7E7A3', '#B7E3B0', '#A9D4F5', '#C9B8F2', '#F3A9B8'];
    for (var i = 0; i < 30; i += 1) {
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
  function updateHud(force) {
    if (!P) return;
    var key = P.hearts + '|' + G.stage + '|' + G.coins + '|' + G.score + '|' + Math.floor(G.time);
    if (!force && key === hudCache) return;
    hudCache = key;
    var h = '';
    for (var i = 0; i < 3; i += 1) h += '<span class="' + (i < P.hearts ? '' : 'is-off') + '">♥</span>';
    var hEl = $('#hearts');
    if (hEl) hEl.innerHTML = h;
    var sEl = $('#hudScore');
    if (sEl) sEl.textContent = G.score;
    var cEl = $('#hudCoins');
    if (cEl) cEl.textContent = G.coins;
    var tEl = $('#hudTime');
    if (tEl) tEl.textContent = fmtTime(G.time);
    var stEl = $('#hudStage');
    if (stEl) stEl.textContent = G.stage + 1;
  }

  function updatePartnerHud() {
    var o = G.partner;
    var box = $('#partner');
    if (!box) return;
    if (!G.online || !o) { box.hidden = true; return; }
    box.hidden = false;
    $('#partnerName').textContent = o.name || '짝꿍';
    $('#partnerStage').textContent = o.stage || 1;
    $('#partnerCoins').textContent = (typeof o.coins === 'number' ? o.coins : 0);
    var h = '';
    var hp = typeof o.hearts === 'number' ? o.hearts : 3;
    for (var i = 0; i < 3; i += 1) h += '<span class="' + (i < hp ? '' : 'is-off') + '">♥</span>';
    $('#partnerHearts').innerHTML = h;
    box.classList.toggle('is-ahead', (o.stage || 1) > G.stage + 1);
  }

  /* ══════════════════ 결과 ══════════════════ */
  function saveBest(cleared) {
    var changed = false;
    if (G.score > SAVE.best) { SAVE.best = G.score; changed = true; }
    if (cleared) {
      SAVE.clears[G.stage] = (SAVE.clears[G.stage] || 0) + 1;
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
    $('#splash').classList.remove('is-on');
    $('#hud').hidden = true;
    $('#pad').hidden = true;
    $('#result').hidden = false;
    var kicker = $('#resKicker');
    var title = $('#resTitle');
    var score = $('#resScore');
    var stats = $('#resStats');
    var bestEl = $('#resBest');
    var duel = $('#resDuel');

    score.textContent = G.score;
    var cleared = (kind === 'clear');
    var race = (kind === 'race');
    if (race) {
      kicker.textContent = '레이스 결과';
      title.textContent = '먼저 깃발에 닿는 쪽이 우승!';
    } else if (cleared) {
      kicker.textContent = '아기방 도착!';
      title.textContent = '스테이지 3개 완주!';
    } else {
      kicker.textContent = '여기까지';
      title.textContent = (G.stage + 1) + ' 스테이지에서 쉬어 가요';
    }
    stats.innerHTML = '기록 <b>' + fmtTime(G.time) + '</b> · 별젤리 <b>' + G.coins + '개</b>' +
      ' · 스테이지 <b>' + (G.stage + 1) + '</b>/3' + (G.deaths ? ' · 넘어짐 ' + G.deaths + '번' : '');

    if (kind === 'clear') {
      bestEl.hidden = false;
      bestEl.textContent = '최고 점수 ★' + SAVE.best + (SAVE.bestTime ? ' · 완주 ' + fmtTime(SAVE.bestTime) : '');
      confettiBurst();
    } else if (kind === 'fail') {
      bestEl.hidden = !SAVE.best;
      bestEl.textContent = SAVE.best ? '최고 점수 ★' + SAVE.best : '';
    } else {
      bestEl.hidden = true;
    }

    duel.hidden = !race;
    if (race) renderDuel();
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
    $('#room').hidden = false;
    $('#roomJoin').hidden = false;
    $('#roomLobby').hidden = true;
    $('#roomMsg').innerHTML = '방을 만들면 4자리 코드가 나와요.<br>상대는 코드나 초대 링크로 들어와요.';
    var m = /[?&]room=([A-Za-z0-9]{4})/.exec(location.search || '');
    if (m && window.JANet) {
      var c = window.JANet.safeCode(m[1]);
      if (c) doJoin(c, true);
    }
  }

  function createRoomNow() {
    if (!window.JANet) { $('#roomMsg').textContent = '지금은 연결이 안 되네요. 혼자 달려 볼까요?'; return; }
    $('#roomMsg').textContent = '방을 만드는 중…';
    window.JANet.createRoom().then(function (r) {
      O = { code: r.code, seat: 0, host: true };
      roomView(r.code);
      $('#roomMsg').innerHTML = '방이 열렸어요! 코드를 짝꿍에게 알려 주세요.';
      watchRoom(r.code);
      SFX.ui();
    }).catch(function (e) {
      $('#roomMsg').textContent = '방을 만들지 못했어요. 잠시 뒤 다시 해 보세요.';
      console.warn(e);
    });
  }

  function doJoin(code) {
    if (!window.JANet) return;
    $('#roomMsg').textContent = '방에 들어가는 중…';
    window.JANet.joinRoom(code).then(function (r) {
      if (!r.ok) { $('#roomMsg').textContent = r.reason || '들어가지 못했어요'; return; }
      O = { code: r.code, seat: r.seat, host: r.seat === 0 };
      roomView(r.code);
      $('#roomMsg').innerHTML = r.seat === 0 ? '방이 열렸어요! 코드를 짝꿍에게 알려 주세요.' : '방에 들어왔어요. 방장이 출발하면 같이 달려요.';
      watchRoom(r.code);
      SFX.ui();
    });
  }

  function roomView(code) {
    $('#roomJoin').hidden = true;
    $('#roomLobby').hidden = false;
    $('#roomCodeBig').textContent = code;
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
        if (!$('#result').hidden) renderDuel();
      } else {
        if (G.running && G.hadPartner && !G.partnerDone) {
          G.partnerDone = true;
          banner('짝꿍이 나갔어요\n혼자 끝까지 달려 봐요');
        }
        G.partner = null;
        G.partnerPrev = null;
        updatePartnerHud();
      }

      /* 로비 표시 */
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
        var isHost = room.meta && room.meta.host === me;
        var startBtn = $('#roomStart');
        if (startBtn) {
          startBtn.disabled = !(full && isHost);
          startBtn.textContent = full ? (isHost ? '같이 출발!' : '방장이 출발하길 기다려요') : '짝꿍을 기다리는 중';
        }
        $('#roomWait').hidden = !(full && !isHost);
      }

      /* 시작 신호 — 방장이 시드를 정하고 출발하면 둘 다 같은 들판 */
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
      coins: G.coins, hearts: P.hearts, score: G.score,
      name: G.online.seat === 0 ? '토실빠' : '토실맘',
      at: window.JANet.now()
    };
    if (G.finished) o.finished = { time: Math.round(G.finishTime * 1000), coins: G.coins, score: G.score };
    window.JANet.sendPlayer(G.online.code, o);
  }

  /* ══════════════════ 화면·시트 ══════════════════ */
  function hideSheets() {
    ['#room', '#pause', '#result'].forEach(function (s) {
      var el = $(s);
      if (el) el.hidden = true;
    });
  }

  function togglePause() {
    if (!G.running) return;
    if (!$('#pause').hidden) { $('#pause').hidden = true; G.paused = false; return; }
    G.paused = true;
    IN.left = false; IN.right = false; releaseJump();
    $('#pause').hidden = false;
  }

  function renderSplash() {
    $('#spBest').textContent = SAVE.best;
    $('#spTime').textContent = SAVE.bestTime ? fmtTime(SAVE.bestTime) : '—';
    var total = 0;
    for (var i = 0; i < STAGE_N; i += 1) total += SAVE.clears[i] || 0;
    $('#spClears').textContent = total;
    var sb = $('#soundBtn');
    if (sb) {
      sb.setAttribute('aria-pressed', SAVE.sound ? 'true' : 'false');
      sb.textContent = SAVE.sound ? '🔊' : '🔇';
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
    else if (G.paused) { /* 멈춤 */ }
    draw();
    if (G.running && !G.paused && !G.over) requestFrame();
    else if (!G.over) requestFrame();   /* 시작 화면에서도 들판이 살아 있게 */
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

    var start = $('#startBtn');
    if (start) {
      start.addEventListener('click', function () {
        ac();
        var on = $('#modePick .mode.is-on');
        var mode = on ? on.getAttribute('data-mode') : 'solo';
        if (mode === 'online') { SFX.ui(); openRoom(); return; }
        leaveRoom();
        var pick = $('#stagePick .spick.is-on');
        var st = pick ? Number(pick.getAttribute('data-stage')) - 1 : 0;
        beginRun(window.JANet ? window.JANet.newSeed() : Math.floor(rnd() * 1e6), clamp(st, 0, STAGE_N - 1), null);
      });
    }

    var rc = $('#roomCreate');
    if (rc) rc.addEventListener('click', function () { ac(); createRoomNow(); });
    var rj = $('#roomJoinBtn');
    if (rj) rj.addEventListener('click', function () {
      var v = $('#roomCode').value;
      var c = window.JANet ? window.JANet.safeCode(v) : null;
      if (!c) { $('#roomMsg').textContent = '방 코드 4자리를 확인해 주세요'; return; }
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
        $('#roomMsg').textContent = '초대 링크를 복사했어요! 짝꿍에게 붙여 넣어 주세요.';
        SFX.ui();
      }).catch(function () { $('#roomMsg').textContent = '링크: ' + url; });
    });
    var rstart = $('#roomStart');
    if (rstart) rstart.addEventListener('click', function () {
      if (!O || !window.JANet) return;
      if (!G.room || Object.keys(G.room.players || {}).length < 2) {
        $('#roomMsg').textContent = '짝꿍이 들어오길 기다리는 중이에요';
        return;
      }
      window.JANet.patch(O.code, {
        'meta/status': 'play',
        'meta/seed': window.JANet.newSeed(),
        'meta/startedAt': window.JANet.now()
      });
      SFX.ui();
    });
    var rleave = $('#roomLeave');
    if (rleave) rleave.addEventListener('click', function () {
      leaveRoom();
      $('#roomJoin').hidden = false;
      $('#roomLobby').hidden = true;
      $('#roomMsg').textContent = '방에서 나왔어요.';
    });
    var rclose = $('#roomClose');
    if (rclose) rclose.addEventListener('click', function () { $('#room').hidden = true; });
    var rsolo = $('#roomSolo');
    if (rsolo) rsolo.addEventListener('click', function () {
      leaveRoom();
      beginRun(window.JANet ? window.JANet.newSeed() : Math.floor(rnd() * 1e6), 0, null);
    });

    var pb = $('#pauseBtn');
    if (pb) pb.addEventListener('click', function () { SFX.ui(); togglePause(); });
    var rb = $('#resumeBtn');
    if (rb) rb.addEventListener('click', function () { $('#pause').hidden = true; G.paused = false; });
    var rst = $('#restartBtn');
    if (rst) rst.addEventListener('click', function () {
      $('#pause').hidden = true;
      G.paused = false;
      G.time = Math.max(0, G.time - (G.time - G.stageTime));
      loadStage(G.stage, true);
      G.running = true;
      G.over = false;
      G.clearing = false;
    });
    var qb = $('#quitBtn');
    if (qb) qb.addEventListener('click', function () {
      $('#pause').hidden = true;
      G.paused = false;
      if (G.online) { endRun(false); leaveRoom(); }
      else endRun(false);
    });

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
      $('#hud').hidden = true;
      $('#pad').hidden = true;
      $('#splash').classList.add('is-on');
      renderSplash();
      requestFrame();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && G.running && !G.paused) {
        G.paused = true;
        IN.left = false; IN.right = false; releaseJump();
        $('#pause').hidden = false;
      }
    });

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', function () {
      setTimeout(onResize, 220);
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
    var vh;
    if (aspect >= 1.5) vh = 380;
    else if (aspect >= 1.15) vh = 430;
    else if (aspect >= 0.82) vh = 480;
    else vh = 500;
    V.h = vh;
    V.w = vh * aspect;
    if (V.w < 402) { V.w = 402; V.h = V.w / aspect; }
    if (V.w > 1000) { V.w = 1000; V.h = V.w / aspect; }
    K = CH / V.h;
    SKY_GRAD = null;
    if (ST) {
      cam.x = clamp(cam.x, 0, Math.max(0, ST.len - V.w));
      cam.y = GROUND_Y + 96 - V.h;
    }
  }

  /* ══════════════════ 시작 ══════════════════ */
  function init() {
    loadLocal();
    ST = buildStage(1, 0);
    P = newPlayer(70, GROUND_Y);
    $('#partner').hidden = true;
    onResize();
    setTimeout(onResize, 120);
    window.addEventListener('load', onResize);
    renderSplash();
    bindUi();
    bindKeys();
    bindPad();
    requestFrame();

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
          for (var i = 0; i < STAGE_N; i += 1) {
            var r = Number(remote.clears[i]) || 0;
            if (r > (SAVE.clears[i] || 0)) { SAVE.clears[i] = r; changed = true; }
          }
        }
        if (changed) { writeSave(); renderSplash(); }
      });
    }

    /* 초대 링크(?room=CODE)로 들어오면 둘이 레이스 화면을 바로 연다 */
    var rm = /[?&]room=([A-Za-z0-9]{4})/.exec(location.search || '');
    if (rm && window.JANet && window.JANet.safeCode(rm[1])) {
      $$('#modePick .mode').forEach(function (b) {
        b.classList.toggle('is-on', b.getAttribute('data-mode') === 'online');
      });
      var sp = $('#stagePick');
      if (sp) sp.style.display = 'none';
      openRoom();
    }

    /* 확인용 (주소에 ?qa= 가 있을 때만) */
    if (/[?&]qa=/.test(location.search || '')) {
      window.JAQA = {
        G: G,
        get P() { return P; },
        get ST() { return ST; },
        start: function (stage) { beginRun(20261201, stage || 0, null); },
        startRace: function (code, seat) { beginRun(20261201, 0, { code: code, seat: seat || 0 }); },
        state: function () {
          return {
            x: Math.round(P.x), y: Math.round(P.y), vx: Math.round(P.vx), vy: Math.round(P.vy),
            grounded: P.grounded, hearts: P.hearts, stage: G.stage + 1, score: G.score,
            coins: G.coins, time: Math.round(G.time * 100) / 100, running: G.running, over: G.over,
            flagX: ST.flagX, len: ST.len, enemies: ST.enemies.filter(function (e) { return e.alive; }).length
          };
        },
        hold: function (what, on) {
          if (what === 'left') IN.left = !!on;
          if (what === 'right') IN.right = !!on;
          if (what === 'jump') { if (on) pressJump(); else releaseJump(); }
        },
        jump: function () { pressJump(); setTimeout(releaseJump, 220); },
        put: function (x, y) { P.x = x; if (y) P.y = y; P.vx = 0; P.vy = 0; },
        toEnd: function () { P.x = ST.flagX + 10; P.y = GROUND_Y; },
        setStage: function (i) { G.stage = i; loadStage(i, true); },
        heart: function (n) { P.hearts = n; updateHud(true); },
        bonkNearest: function () {
          var b = ST.blocks[0];
          if (b) { P.x = b.x + b.w / 2; P.y = b.y + b.h + PH; P.vy = -400; }
        },
        pause: function () { G.paused = true; }
      };
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
