/* 토실이 점프 액션 — 토실이 그림	장
   ─────────────────────────────────────────────
   토실이(민트 병아리)를 게임 안에서 직접 그립니다.
   기준 그림: downloads/tosili-mid-4views.png (세이지 민트 몸 · 크림 얼굴·배 · 노란 부리·발 · 볼터치 · 머리 깃)

   · SKINS        — 균형(민트) · 스피드(블루) · 파워(레드) 3종 색
   · drawTosil    — 달리기·점프·2단점프 날개·쑤그리기·엉덩이 찍기·피격 모션
   · drawPortrait — 스타크래프트식 HUD 초상화(평소/신남/피격/불꽃/거대 표정)
   · 그 밖에 별젤리·아이템·블록·가시·스프링·깃발·적·발판
   */
(function (global) {
  'use strict';

  var SKINS = {
    mint: {
      id: 'mint', name: '균형 토실이', tag: '민트', emoji: '🐣',
      b1: '#B4EBDD', b2: '#69C3B0', b3: '#3E9E8B',              /* 몸 그라데이션 */
      edge: '#2E8776', belly: '#FFF8E9', bellyEdge: '#F1E2C4',
      wing: '#8FD8C7', tuft: '#4FAF9C',
      hud: '#7BD6C0', hud2: '#2F9E86', ring: 'rgba(126,232,205,.9)',
      desc: '가장 편안한 기본 토실이'
    },
    blue: {
      id: 'blue', name: '스피드 토실이', tag: '블루', emoji: '🐤',
      b1: '#BCE2FF', b2: '#62B0EE', b3: '#2F84CE',
      edge: '#1F6BAA', belly: '#F6FBFF', bellyEdge: '#D8E9F7',
      wing: '#8FCBF6', tuft: '#3E97DA',
      hud: '#7FC4F5', hud2: '#1D74B8', ring: 'rgba(130,200,255,.9)',
      desc: '발이 빨라 먼 발판도 척척'
    },
    red: {
      id: 'red', name: '파워 토실이', tag: '레드', emoji: '🐥',
      b1: '#FFC9BE', b2: '#F27A6C', b3: '#D2483E',
      edge: '#A8342B', belly: '#FFF2EC', bellyEdge: '#F5D8CF',
      wing: '#FBA294', tuft: '#DD5B4D',
      hud: '#F79C8E', hud2: '#B9362C', ring: 'rgba(255,160,140,.9)',
      desc: '밟기·찍기가 묵직한 힘 토실이'
    }
  };

  var SKIN_ORDER = ['mint', 'blue', 'red'];

  /* ───────── 크레용 토실이 원본 그림 ─────────
     강도완 님이 고른 '크레용 낙서체 토실이'(downloads/tosili-scribble-stickers)에서
     잘라 낸 투명 PNG 를 webp 로 담아 두었습니다. 게임 안 캐릭터·로비·HUD 초상화를
     모두 이 그림 그대로 그립니다 — 코드 도형으로 새로 그리지 않습니다. */
  var SPRITE_DIR = 'img/tosili/';
  var SPRITE_FILES = {
    'p-stand': 'p-stand.webp', 'p-run': 'p-run.webp',
    'p-run1': 'p-run1.webp', 'p-run2': 'p-run2.webp', 'p-jump': 'p-jump.webp',
    'p-fall': 'p-fall.webp', 'p-crouch': 'p-crouch.webp', 'p-pound': 'p-pound.webp',
    'p-hurt': 'p-hurt.webp', 'p-cheer': 'p-cheer.webp', 'p-fire': 'p-fire.webp',
    'f-normal': 'f-normal.webp', 'f-joy': 'f-joy.webp', 'f-hurt': 'f-hurt.webp',
    'f-star': 'f-star.webp', 'f-fire': 'f-fire.webp'
  };
  var SPRITES = {};
  (function () {
    var keys = [], i;
    for (var key in SPRITE_FILES) {
      if (Object.prototype.hasOwnProperty.call(SPRITE_FILES, key)) keys.push(key);
    }
    var left = keys.length;
    function done() {
      left -= 1;
      if (left > 0) return;
      /* 그림이 다 불러와지면 화면(game.js)이 초상화·로비를 다시 그릴 수 있게 알린다 */
      try { window.dispatchEvent(new CustomEvent('ja-sprites')); } catch (e) { /* 아주 옛 브라우저 */ }
    }
    for (i = 0; i < keys.length; i += 1) {
      var img = new Image();
      img.decoding = 'async';
      img.onload = done;
      img.onerror = done;
      img.src = SPRITE_DIR + SPRITE_FILES[keys[i]];
      SPRITES[keys[i]] = img;
    }
  })();
  function sprite(key) {
    var img = SPRITES[key];
    return img && img.complete && img.naturalWidth ? img : null;
  }

  var POSE_SPRITE = {
    stand: 'p-stand', run: 'p-run', jump: 'p-jump', fall: 'p-fall',
    crouch: 'p-crouch', pound: 'p-pound', hurt: 'p-hurt'
  };
  /* 옆모습 달리기 2프레임 — 걸음 위상(t)에 맞춰 앞뒤 다리를 번갈아 딛습니다 */
  var RUN_FRAMES = ['p-run1', 'p-run2'];
  var RUN_FPS = 13;
  var FACE_SPRITE = { normal: 'f-normal', joy: 'f-joy', hurt: 'f-hurt', star: 'f-star', fire: 'f-fire' };

  /* 스프라이트 그림 규격 — 260×200 캔버스, 발끝 y=196, 캐릭터 키 184 */
  var SPR_W = 260, SPR_H = 200, SPR_FOOT = 196, SPR_MX = 130, SPR_HGT = 184;
  /* 머리 위 작은 리본 자리 [x, y, 반지름] — 몸 색은 그대로 두고 표식만 얹습니다 */
  var RIBBON = {
    'p-stand': [114, 40, 21], 'p-run': [110, 42, 21],
    'p-run1': [146, 39, 19], 'p-run2': [151, 43, 19], 'p-jump': [126, 36, 21],
    'p-fall': [124, 44, 20], 'p-crouch': [117, 62, 19], 'p-pound': [139, 46, 19],
    'p-hurt': [124, 40, 20]
  };
  /* 초상화 그림 규격 — 220×220 */
  var FACE_RIBBON = {
    'f-normal': [104, 62, 26], 'f-joy': [101, 60, 26], 'f-hurt': [110, 56, 25],
    'f-star': [104, 60, 26], 'f-fire': [100, 60, 26]
  };

  /* ───────── 기본 도형 ───────── */
  function rr(ctx, x, y, w, h, r) {
    var k = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + k, y);
    ctx.lineTo(x + w - k, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + k);
    ctx.lineTo(x + w, y + h - k);
    ctx.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
    ctx.lineTo(x + k, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - k);
    ctx.lineTo(x, y + k);
    ctx.quadraticCurveTo(x, y, x + k, y);
    ctx.closePath();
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

  function shade(col, amt) {
    /* #RRGGBB 를 밝게/어둡게 */
    var c = col.replace('#', '');
    var r = parseInt(c.substr(0, 2), 16), g = parseInt(c.substr(2, 2), 16), b = parseInt(c.substr(4, 2), 16);
    r = Math.max(0, Math.min(255, Math.round(r + amt)));
    g = Math.max(0, Math.min(255, Math.round(g + amt)));
    b = Math.max(0, Math.min(255, Math.round(b + amt)));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  /* ───────── 토실이 (게임 안 캐릭터) ─────────
     o = {x, y(발끝), skin, H(키), face(±1), pose, t(걸음 위상), power, mega, star, fever, alpha, shadow} */
  function drawTosilVector(ctx, o) {
    if (!o) return;
    var S = SKINS[o.skin] || SKINS.mint;
    var H = o.H || 44;
    var k = H / 44;
    var pose = o.pose || 'stand';
    var t = o.t || 0;
    var face = o.face < 0 ? -1 : 1;
    var alpha = o.alpha != null ? o.alpha : 1;

    ctx.save();
    ctx.globalAlpha = alpha;

    /* 피버·무적 별빛 고리 */
    if (o.star || o.fever) {
      var hue = (t * 260) % 360;
      ctx.save();
      ctx.globalAlpha = alpha * (0.48 + Math.sin(t * 14) * 0.16);
      var gr = ctx.createRadialGradient(o.x, o.y - H * 0.5, H * 0.18, o.x, o.y - H * 0.5, H * 0.95);
      gr.addColorStop(0, 'hsla(' + hue + ',100%,78%,.85)');
      gr.addColorStop(0.6, 'hsla(' + ((hue + 60) % 360) + ',100%,74%,.32)');
      gr.addColorStop(1, 'hsla(' + ((hue + 120) % 360) + ',100%,74%,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(o.x, o.y - H * 0.5, H * 0.95, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (o.shadow !== false) {
      ctx.save();
      ctx.globalAlpha = alpha * 0.18;
      ctx.fillStyle = '#4A3A28';
      ctx.beginPath();
      ctx.ellipse(o.x, o.y - 1, H * 0.32, H * 0.080, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.translate(o.x, o.y);
    ctx.scale(face, 1);

    var squash = 1, widen = 1;
    if (pose === 'crouch') { squash = 0.70; widen = 1.14; }
    if (pose === 'pound') { squash = 0.88; widen = 1.10; }
    if (pose === 'hurt') { squash = 0.95; widen = 1.04; }
    ctx.scale(widen, squash);

    /* ── 기본 치수 (발끝이 0, 위가 음수) ── */
    var rx = H * 0.400;                    /* 몸 가로 반지름 */
    var ry = H * 0.430;                    /* 몸 세로 반지름 */
    var bob = 0;
    if (pose === 'run') bob = Math.abs(Math.sin(t * 13)) * H * 0.028;
    if (pose === 'stand') bob = Math.sin(t * 2.6) * H * 0.010;
    if (pose === 'fall') bob = -H * 0.016;
    var cy = -ry - H * 0.012 - bob;        /* 몸 중심 */

    /* ── 발 (노란 세발가락) ── */
    function foot(fx, fy, tilt) {
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(tilt);
      ctx.fillStyle = '#F2A32B';
      ctx.beginPath();
      ctx.ellipse(-H * 0.018, H * 0.004, H * 0.052, H * 0.026, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFC24F';
      for (var i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.ellipse(H * 0.028 + i * H * 0.024, H * 0.004 + Math.abs(i) * H * 0.004,
          H * 0.026, H * 0.020, i * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(186,110,12,.55)';
      ctx.lineWidth = 0.9 * k;
      for (var t2 = -1; t2 <= 1; t2 += 1) {
        ctx.beginPath();
        ctx.ellipse(H * 0.028 + t2 * H * 0.024, H * 0.004 + Math.abs(t2) * H * 0.004,
          H * 0.026, H * 0.020, t2 * 0.42, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    var swing = pose === 'run' ? Math.sin(t * 13) * H * 0.085 : 0;
    if (pose === 'jump') {
      foot(-H * 0.095, -H * 0.048, -0.55);
      foot(H * 0.095, -H * 0.022, 0.35);
    } else if (pose === 'fall') {
      foot(-H * 0.090, -H * 0.014, -0.30);
      foot(H * 0.090, -H * 0.006, 0.22);
    } else if (pose === 'pound') {
      foot(-H * 0.10, H * 0.004, -0.10);
      foot(H * 0.10, H * 0.004, 0.10);
    } else if (pose === 'hurt') {
      foot(-H * 0.115, -H * 0.002, -0.60);
      foot(H * 0.115, H * 0.002, 0.55);
    } else {
      foot(-H * 0.070 + swing, H * 0.010, 0.05);
      foot(H * 0.080 - swing, H * 0.010, -0.04);
    }

    /* ── 꼬리 깃 (뒤) ── */
    ctx.save();
    ctx.translate(-rx * 0.86, cy + ry * 0.26);
    ctx.rotate(-0.50 + Math.sin(t * 3) * 0.05);
    ctx.fillStyle = S.b3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-H * 0.05, -H * 0.07, -H * 0.19, -H * 0.06, -H * 0.18, H * 0.015);
    ctx.bezierCurveTo(-H * 0.10, H * 0.050, -H * 0.02, H * 0.042, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    /* ── 몸통 ── */
    var bg = ctx.createLinearGradient(-rx, cy - ry, rx * 0.85, cy + ry * 0.9);
    bg.addColorStop(0, S.b1);
    bg.addColorStop(0.46, S.b2);
    bg.addColorStop(1, S.b3);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(0, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    /* ── 크림 얼굴·배 (앞쪽만 땅콩 모양) ── */
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, cy, rx * 0.99, ry * 0.99, 0, 0, Math.PI * 2);
    ctx.clip();
    var fg = ctx.createLinearGradient(0, cy - ry * 0.95, 0, cy + ry * 0.92);
    fg.addColorStop(0, '#FFFFFF');
    fg.addColorStop(0.55, '#FFFDF6');
    fg.addColorStop(1, S.belly);
    ctx.fillStyle = fg;
    ctx.beginPath();                                   /* 얼굴 */
    ctx.ellipse(rx * 0.34, cy - ry * 0.36, H * 0.195, H * 0.225, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();                                   /* 배 */
    ctx.ellipse(rx * 0.38, cy + ry * 0.44, H * 0.165, H * 0.170, 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();                                   /* 이어 주는 목 */
    ctx.ellipse(rx * 0.38, cy + ry * 0.04, H * 0.170, H * 0.255, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    /* 몸 테두리 */
    ctx.strokeStyle = 'rgba(28,96,82,.45)';
    ctx.lineWidth = 1.9 * k;
    ctx.beginPath();
    ctx.ellipse(0, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    /* 털결 하이라이트 */
    ctx.save();
    ctx.globalAlpha = alpha * 0.16;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(-rx * 0.46, cy - ry * 0.50, rx * 0.26, ry * 0.17, -0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    /* ── 머리 깃 (민트 세 갈래, 넓은 깃털) ── */
    function feather(len, wid, curve) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-wid * 0.92, -len * 0.20, -wid * 1.02, -len * 0.72, -wid * 0.42, -len * 0.94);
      ctx.quadraticCurveTo(curve * len * 0.16, -len * 1.06, wid * 0.42, -len * 0.94);
      ctx.bezierCurveTo(wid * 1.02, -len * 0.72, wid * 0.92, -len * 0.20, 0, 0);
      ctx.closePath();
    }
    var tuftY = cy - ry * 0.86;
    var tufts = [
      { dx: -H * 0.070, len: H * 0.150, wid: H * 0.080, tilt: -0.32, curve: 1 },
      { dx: H * 0.004, len: H * 0.210, wid: H * 0.090, tilt: -0.02, curve: 0.6 },
      { dx: H * 0.076, len: H * 0.145, wid: H * 0.076, tilt: 0.34, curve: -1 }
    ];
    for (var ti = 0; ti < tufts.length; ti += 1) {
      var tf = tufts[ti];
      var wob = Math.sin(t * 6 + ti * 1.7) * 0.06;
      ctx.save();
      ctx.translate(tf.dx, tuftY + Math.abs(tf.dx) * 0.55);
      ctx.rotate(tf.tilt + wob);
      ctx.fillStyle = ti === 0 ? S.b3 : S.tuft;
      feather(tf.len, tf.wid, tf.curve);
      ctx.fill();
      ctx.strokeStyle = 'rgba(28,96,82,.35)';
      ctx.lineWidth = 1.1 * k;
      ctx.stroke();
      ctx.restore();
    }

    /* ── 눈 ── */
    var ex = rx * 0.26, ey = cy - ry * 0.42;
    var er = H * 0.076;
    var look = pose === 'run' ? Math.sin(t * 6.5) * 0.5 : 0;
    function eye(x, y, r) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(x, y, r * 1.02, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1B3A4E';
      ctx.beginPath();
      ctx.arc(x + look * r * 0.14, y + r * 0.02, r * 0.94, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.97)';
      ctx.beginPath();
      ctx.arc(x + r * 0.26, y - r * 0.32, r * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath();
      ctx.arc(x - r * 0.30, y + r * 0.36, r * 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    if (pose === 'hurt') {
      ctx.strokeStyle = '#1B3A4E';
      ctx.lineWidth = 2.4 * k;
      ctx.lineCap = 'round';
      var xr = er * 0.76;
      ctx.beginPath();
      ctx.moveTo(ex - xr, ey - xr); ctx.lineTo(ex + xr, ey + xr); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ex + xr, ey - xr); ctx.lineTo(ex - xr, ey + xr); ctx.stroke();
    } else if (pose === 'pound') {
      ctx.fillStyle = '#1B3A4E';
      ctx.beginPath();
      ctx.moveTo(ex - er * 0.88, ey - er * 0.62);
      ctx.lineTo(ex + er * 0.88, ey - er * 0.18);
      ctx.lineTo(ex - er * 0.88, ey + er * 0.32);
      ctx.closePath();
      ctx.fill();
    } else if (o.fever) {
      ctx.fillStyle = '#FFF6C9';
      ctx.strokeStyle = 'rgba(206,150,20,.55)';
      ctx.lineWidth = 1.2 * k;
      starPath(ctx, ex, ey, er * 1.02, er * 0.45, 5);
      ctx.fill();
      ctx.stroke();
    } else {
      eye(ex, ey, er);
    }

    /* ── 볼터치 (눈 아래 볼) ── */
    ctx.fillStyle = 'rgba(246,146,162,.48)';
    ctx.beginPath();
    ctx.ellipse(rx * 0.38, cy - ry * 0.17, H * 0.048, H * 0.032, 0.10, 0, Math.PI * 2);
    ctx.fill();

    /* ── 부리 (짧고 둥근 노란 세모) ── */
    var bx = rx * 0.60, by = cy - ry * 0.24;
    var bgr = ctx.createLinearGradient(bx, by - H * 0.05, bx, by + H * 0.05);
    bgr.addColorStop(0, '#FFD25C');
    bgr.addColorStop(0.5, '#F7A928');
    bgr.addColorStop(1, '#DE8614');
    ctx.fillStyle = bgr;
    ctx.beginPath();
    ctx.moveTo(bx - H * 0.020, by - H * 0.050);
    ctx.quadraticCurveTo(bx + H * 0.092, by - H * 0.044, bx + H * 0.096, by - H * 0.004);
    ctx.quadraticCurveTo(bx + H * 0.088, by + H * 0.028, bx - H * 0.020, by + H * 0.035);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(178,104,10,.60)';
    ctx.lineWidth = 1.1 * k;
    ctx.stroke();
    ctx.fillStyle = 'rgba(196,112,10,.20)';
    ctx.beginPath();
    ctx.moveTo(bx - H * 0.007, by + H * 0.008);
    ctx.quadraticCurveTo(bx + H * 0.064, by + H * 0.006, bx + H * 0.074, by + H * 0.003);
    ctx.quadraticCurveTo(bx + H * 0.052, by + H * 0.026, bx - H * 0.007, by + H * 0.029);
    ctx.closePath();
    ctx.fill();

    /* ── 앞쪽 날개 (몸 옆) ── */
    ctx.save();
    ctx.translate(-rx * 0.50, cy + ry * 0.10);
    var flap = pose === 'jump' ? -1.00 : (pose === 'fall' ? -0.60 : (pose === 'run' ? 0.26 + Math.sin(t * 13 + 1.2) * 0.24 : 0.16));
    if (pose === 'crouch') flap = 0.55;
    if (pose === 'pound') flap = 0.80;
    ctx.rotate(0.24 + flap);
    var wgr = ctx.createLinearGradient(0, -H * 0.13, 0, H * 0.13);
    wgr.addColorStop(0, S.b2);
    wgr.addColorStop(1, S.b3);
    ctx.fillStyle = wgr;
    ctx.strokeStyle = 'rgba(28,96,82,.40)';
    ctx.lineWidth = 1.2 * k;
    ctx.beginPath();
    ctx.ellipse(0, 0, H * 0.055, H * 0.105, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    /* 불꽃 토실이 — 부리 앞 작은 불씨 */
    if (o.power === 'fire') {
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      var fl = 1 + Math.sin(t * 18) * 0.2;
      var fgr = ctx.createRadialGradient(bx + rx * 0.3, by, 1, bx + rx * 0.3, by, H * 0.16 * fl);
      fgr.addColorStop(0, 'rgba(255,255,220,.95)');
      fgr.addColorStop(0.45, 'rgba(255,168,60,.75)');
      fgr.addColorStop(1, 'rgba(255,90,40,0)');
      ctx.fillStyle = fgr;
      ctx.beginPath();
      ctx.arc(bx + rx * 0.3, by, H * 0.16 * fl, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  /* ───────── 머리 위 리본 (스킨 표식) ───────── */
  function drawRibbon(ctx, x, y, r, S, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.20 + Math.sin((t || 0) * 2.4) * 0.05);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(46,84,72,.55)';
    ctx.lineWidth = Math.max(0.9, r * 0.11);
    for (var s = -1; s <= 1; s += 2) {
      ctx.fillStyle = s < 0 ? S.b3 : S.b2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(s * r * 0.62, -r * 0.80, s * r * 1.02, -r * 0.46);
      ctx.quadraticCurveTo(s * r * 1.16, -r * 0.02, s * r * 0.94, r * 0.44);
      ctx.quadraticCurveTo(s * r * 0.56, r * 0.64, 0, r * 0.10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = S.b1;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.30, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /* ───────── 토실이 — 크레용 원본 그림 그대로 ─────────
     o = {x, y(발끝), skin, H(키), face(±1), pose, t, power, star, fever, alpha, shadow} */
  function drawTosil(ctx, o) {
    if (!o) return;
    var S = SKINS[o.skin] || SKINS.mint;
    var H = o.H || 44;
    var pose = o.pose || 'stand';
    var t = o.t || 0;
    var face = o.face < 0 ? -1 : 1;
    var alpha = o.alpha != null ? o.alpha : 1;
    var key = POSE_SPRITE[pose] || 'p-stand';
    if (pose === 'run') {
      /* 옆을 보고 달리는 두 장을 번갈아 — 한 장이라도 못 읽으면 예전 그림 */
      var frame = RUN_FRAMES[Math.floor(t * RUN_FPS) % RUN_FRAMES.length];
      key = sprite(frame) && sprite(RUN_FRAMES[0]) && sprite(RUN_FRAMES[1]) ? frame : 'p-run';
    }
    var img = sprite(key);
    if (!img) { drawTosilVector(ctx, o); return; }

    ctx.save();
    ctx.globalAlpha = alpha;

    /* 피버·무적 별빛 고리 */
    if (o.star || o.fever) {
      var hue = (t * 260) % 360;
      ctx.save();
      ctx.globalAlpha = alpha * (0.48 + Math.sin(t * 14) * 0.16);
      var gr = ctx.createRadialGradient(o.x, o.y - H * 0.5, H * 0.18, o.x, o.y - H * 0.5, H * 0.95);
      gr.addColorStop(0, 'hsla(' + hue + ',100%,78%,.85)');
      gr.addColorStop(0.6, 'hsla(' + ((hue + 60) % 360) + ',100%,74%,.32)');
      gr.addColorStop(1, 'hsla(' + ((hue + 120) % 360) + ',100%,74%,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(o.x, o.y - H * 0.5, H * 0.95, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    /* 스피드(파랑)·파워(빨강) 토실이 뒤 은은한 기운 */
    if (o.skin && o.skin !== 'mint' && alpha > 0.5) {
      ctx.save();
      ctx.globalAlpha = alpha * 0.45;
      var ag = ctx.createRadialGradient(o.x, o.y - H * 0.48, H * 0.10, o.x, o.y - H * 0.48, H * 0.72);
      ag.addColorStop(0, S.ring);
      ag.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(o.x, o.y - H * 0.48, H * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (o.shadow !== false) {
      ctx.save();
      ctx.globalAlpha = alpha * 0.18;
      ctx.fillStyle = '#4A3A28';
      ctx.beginPath();
      ctx.ellipse(o.x, o.y - 1, H * 0.30, H * 0.075, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    var k = H / SPR_HGT;
    var bob = 0, tilt = 0, sx = 1, sy = 1;
    if (pose === 'stand') { bob = Math.sin(t * 2.6) * H * 0.012; }
    if (pose === 'run') { bob = -Math.abs(Math.sin(t * RUN_FPS)) * H * 0.05; tilt = -0.06; }
    if (pose === 'jump') { sy = 1.05; sx = 0.97; }
    if (pose === 'fall') { tilt = 0.05; }
    if (pose === 'hurt') { tilt = Math.sin(t * 26) * 0.10; }
    if (pose === 'pound') { sy = 0.93; sx = 1.05; }

    ctx.translate(o.x, o.y + bob);
    ctx.rotate(tilt * face);
    ctx.scale(face * sx, sy);
    ctx.drawImage(img, -SPR_MX * k, -SPR_FOOT * k, SPR_W * k, SPR_H * k);

    var rb = RIBBON[key];
    if (rb) drawRibbon(ctx, (rb[0] - SPR_MX) * k, (rb[1] - SPR_FOOT) * k, rb[2] * k, S, t);

    /* 불꽃 변신 — 부리 앞 작은 불씨 */
    if (o.power === 'fire') {
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      var fl = 1 + Math.sin(t * 18) * 0.2;
      var fx = 42, fy = -96;
      var fgr = ctx.createRadialGradient(fx, fy, 1, fx, fy, 34 * fl);
      fgr.addColorStop(0, 'rgba(255,255,220,.95)');
      fgr.addColorStop(0.45, 'rgba(255,168,60,.75)');
      fgr.addColorStop(1, 'rgba(255,90,40,0)');
      ctx.fillStyle = fgr;
      ctx.beginPath();
      ctx.arc(fx, fy, 34 * fl, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  /* ───────── HUD 초상화 (정면 얼굴) ─────────
     ctx 는 정사각형 캔버스. expr: normal|joy|hurt|fire|star */
  function drawPortrait(ctx, size, skin, expr, t) {
    if (!ctx) return;
    var S = SKINS[skin] || SKINS.mint;
    var W = size, H = size;
    var key = FACE_SPRITE[expr] || 'f-normal';
    var img = sprite(key);
    if (!img) { drawPortraitVector(ctx, size, skin, expr, t); return; }

    ctx.clearRect(0, 0, W, H);
    ctx.save();

    /* 뒤 광 */
    var gl = ctx.createRadialGradient(W * 0.5, H * 0.46, W * 0.05, W * 0.5, H * 0.52, W * 0.70);
    gl.addColorStop(0, expr === 'hurt' ? 'rgba(255,150,150,.45)' : 'rgba(255,255,255,.30)');
    gl.addColorStop(0.55, S.ring.replace('.9)', '.20)'));
    gl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl;
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.52, W * 0.70, 0, Math.PI * 2);
    ctx.fill();

    /* 불꽃 표정이면 뒤에 불티 — 크레용 그림을 가리지 않게 가장자리에 작게만 */
    if (expr === 'fire') {
      for (var i = 0; i < 6; i += 1) {
        var fa = -1.15 - i * 0.16 + Math.sin(t * 3 + i) * 0.05;
        var fr = W * (0.40 + 0.02 * Math.sin(t * 7 + i));
        var fx = W * 0.5 + Math.cos(fa) * fr;
        var fy = H * 0.52 + Math.sin(fa) * fr;
        var fs = W * (0.026 + 0.009 * Math.sin(t * 11 + i * 2));
        ctx.fillStyle = i % 2 ? 'rgba(255,176,64,.88)' : 'rgba(255,228,150,.92)';
        ctx.beginPath();
        ctx.arc(fx, fy, Math.max(1, fs), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (expr === 'star') {
      ctx.save();
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = 'rgba(255,235,150,.9)';
      ctx.lineWidth = W * 0.012;
      for (var s = 0; s < 6; s += 1) {
        var a = t * 0.9 + s * Math.PI / 3;
        ctx.beginPath();
        ctx.moveTo(W * 0.5 + Math.cos(a) * W * 0.33, H * 0.48 + Math.sin(a) * W * 0.33);
        ctx.lineTo(W * 0.5 + Math.cos(a) * W * 0.45, H * 0.48 + Math.sin(a) * W * 0.45);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* 크레용 초상화 그림 (220×220) */
    var k = (W / 220) * 1.02;
    ctx.save();
    ctx.translate(W * 0.5, H * 0.5 + Math.sin(t * 2.2) * H * 0.008);
    ctx.scale(k, k);
    ctx.drawImage(img, -110, -110, 220, 220);
    var rb = FACE_RIBBON[key];
    if (rb) drawRibbon(ctx, rb[0] - 110, rb[1] - 110, rb[2], S, t);
    ctx.restore();

    /* 피격이면 식은땀 */
    if (expr === 'hurt') {
      ctx.fillStyle = 'rgba(150,205,245,.92)';
      ctx.beginPath();
      ctx.ellipse(W * 0.845, H * 0.235, W * 0.032, W * 0.050, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPortraitVector(ctx, size, skin, expr, t) {
    if (!ctx) return;
    var S = SKINS[skin] || SKINS.mint;
    var W = size, H = size;
    var k = W / 100;
    ctx.clearRect(0, 0, W, H);
    ctx.save();

    /* 뒤 광 */
    var gl = ctx.createRadialGradient(W * 0.5, H * 0.46, W * 0.05, W * 0.5, H * 0.52, W * 0.70);
    gl.addColorStop(0, expr === 'hurt' ? 'rgba(255,150,150,.45)' : 'rgba(255,255,255,.24)');
    gl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl;
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.52, W * 0.70, 0, Math.PI * 2);
    ctx.fill();

    /* 불꽃 표정이면 뒤에 불티 */
    if (expr === 'fire') {
      for (var i = 0; i < 4; i += 1) {
        var fx = W * (0.16 + i * 0.22) + Math.sin(t * 9 + i) * W * 0.02;
        var fh = W * (0.34 + 0.10 * Math.sin(t * 12 + i * 2));
        var gg = ctx.createLinearGradient(fx, H * 0.95 - fh, fx, H * 0.98);
        gg.addColorStop(0, 'rgba(255,150,50,0)');
        gg.addColorStop(0.45, 'rgba(255,170,60,.85)');
        gg.addColorStop(1, 'rgba(255,240,180,.9)');
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.moveTo(fx - W * 0.062, H * 0.98);
        ctx.quadraticCurveTo(fx - W * 0.100, H * 0.95 - fh * 0.5, fx, H * 0.95 - fh);
        ctx.quadraticCurveTo(fx + W * 0.100, H * 0.95 - fh * 0.5, fx + W * 0.062, H * 0.98);
        ctx.closePath();
        ctx.fill();
      }
    }
    if (expr === 'star') {
      ctx.save();
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = 'rgba(255,235,150,.9)';
      ctx.lineWidth = W * 0.012;
      for (var s = 0; s < 6; s += 1) {
        var a = t * 0.9 + s * Math.PI / 3;
        ctx.beginPath();
        ctx.moveTo(W * 0.5 + Math.cos(a) * W * 0.33, H * 0.48 + Math.sin(a) * W * 0.33);
        ctx.lineTo(W * 0.5 + Math.cos(a) * W * 0.45, H * 0.48 + Math.sin(a) * W * 0.45);
        ctx.stroke();
      }
      ctx.restore();
    }

    var hx = W * 0.5, hy = H * 0.545;
    var hrx = W * 0.400, hry = H * 0.418;

    /* ── 몸통(머리) ── */
    var bg = ctx.createLinearGradient(hx - hrx, hy - hry, hx + hrx * 0.75, hy + hry);
    bg.addColorStop(0, S.b1);
    bg.addColorStop(0.48, S.b2);
    bg.addColorStop(1, S.b3);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(hx, hy, hrx, hry, 0, 0, Math.PI * 2);
    ctx.fill();

    /* ── 크림 얼굴 (세 원을 합쳐 땅콩 모양) ── */
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(hx, hy, hrx * 0.985, hry * 0.985, 0, 0, Math.PI * 2);
    ctx.clip();
    var fg = ctx.createLinearGradient(0, hy - hry, 0, hy + hry);
    fg.addColorStop(0, '#FFFFFF');
    fg.addColorStop(0.60, '#FFFDF4');
    fg.addColorStop(1, S.belly);
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(hx - W * 0.130, H * 0.520, W * 0.170, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(hx + W * 0.130, H * 0.520, W * 0.170, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(hx, H * 0.690, W * 0.180, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(hx - W * 0.175, H * 0.500, W * 0.350, H * 0.210);
    ctx.restore();

    /* 머리 테두리 */
    ctx.strokeStyle = 'rgba(28,96,82,.40)';
    ctx.lineWidth = W * 0.016;
    ctx.beginPath();
    ctx.ellipse(hx, hy, hrx, hry, 0, 0, Math.PI * 2);
    ctx.stroke();

    /* ── 머리 깃 3갈래 (넓은 깃털) ── */
    function feather(len, wid, curve) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-wid * 0.92, -len * 0.20, -wid * 1.02, -len * 0.72, -wid * 0.42, -len * 0.94);
      ctx.quadraticCurveTo(curve * len * 0.16, -len * 1.06, wid * 0.42, -len * 0.94);
      ctx.bezierCurveTo(wid * 1.02, -len * 0.72, wid * 0.92, -len * 0.20, 0, 0);
      ctx.closePath();
    }
    var tuftBaseY = H * 0.235;
    var tufts = [
      { dx: -W * 0.100, len: W * 0.175, wid: W * 0.075, tilt: -0.40, curve: 1 },
      { dx: W * 0.004, len: W * 0.235, wid: W * 0.085, tilt: -0.02, curve: 0.6 },
      { dx: W * 0.106, len: W * 0.170, wid: W * 0.072, tilt: 0.42, curve: -1 }
    ];
    for (var j = 0; j < 3; j += 1) {
      var tf = tufts[j];
      ctx.save();
      ctx.translate(hx + tf.dx, tuftBaseY + Math.abs(tf.dx) * 0.22);
      ctx.rotate(tf.tilt + Math.sin(t * 3 + j) * 0.03);
      ctx.fillStyle = j === 2 ? S.b3 : S.tuft;
      feather(tf.len, tf.wid, tf.curve);
      ctx.fill();
      ctx.strokeStyle = 'rgba(28,96,82,.34)';
      ctx.lineWidth = W * 0.010;
      ctx.stroke();
      ctx.restore();
    }

    /* ── 눈 ── */
    var ey = H * 0.505;
    var exx = W * 0.135;
    var er = W * 0.094;
    function bigEye(x) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(x, ey, er * 1.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#20465F';
      ctx.beginPath();
      ctx.arc(x, ey + er * 0.03, er * 0.97, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#122C3D';
      ctx.beginPath();
      ctx.arc(x, ey + er * 0.06, er * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.97)';
      ctx.beginPath();
      ctx.arc(x - er * 0.30, ey - er * 0.38, er * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath();
      ctx.arc(x + er * 0.36, ey + er * 0.44, er * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
    if (expr === 'hurt') {
      ctx.strokeStyle = '#17364B';
      ctx.lineWidth = W * 0.028;
      ctx.lineCap = 'round';
      [-1, 1].forEach(function (sgn) {
        var x = hx + exx * sgn;
        var d = W * 0.060;
        ctx.beginPath(); ctx.moveTo(x - d, ey - d); ctx.lineTo(x + d, ey + d); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + d, ey - d); ctx.lineTo(x - d, ey + d); ctx.stroke();
      });
    } else if (expr === 'joy') {
      ctx.strokeStyle = '#17364B';
      ctx.lineWidth = W * 0.028;
      ctx.lineCap = 'round';
      [-1, 1].forEach(function (sgn) {
        ctx.beginPath();
        ctx.arc(hx + exx * sgn, ey + W * 0.034, W * 0.058, Math.PI * 1.10, Math.PI * 1.90);
        ctx.stroke();
      });
    } else if (expr === 'star') {
      [-1, 1].forEach(function (sgn) {
        ctx.fillStyle = '#FFE073';
        starPath(ctx, hx + exx * sgn, ey, W * 0.080, W * 0.036, 5);
        ctx.fill();
        ctx.strokeStyle = 'rgba(200,150,20,.55)';
        ctx.lineWidth = W * 0.008;
        ctx.stroke();
      });
    } else {
      bigEye(hx - exx);
      bigEye(hx + exx);
    }

    /* ── 볼터치 ── */
    ctx.fillStyle = 'rgba(246,146,162,.50)';
    [-1, 1].forEach(function (sgn) {
      ctx.beginPath();
      ctx.ellipse(hx + sgn * W * 0.238, H * 0.630, W * 0.055, H * 0.036, sgn * 0.10, 0, Math.PI * 2);
      ctx.fill();
    });

    /* ── 부리 ── */
    var by = H * 0.610;
    var bgr = ctx.createLinearGradient(0, by - W * 0.05, 0, by + W * 0.06);
    bgr.addColorStop(0, '#FFD35F');
    bgr.addColorStop(0.55, '#F7A928');
    bgr.addColorStop(1, '#DE8614');
    ctx.fillStyle = bgr;
    ctx.strokeStyle = 'rgba(178,104,10,.60)';
    ctx.lineWidth = W * 0.011;
    if (expr === 'joy' || expr === 'fire') {
      ctx.beginPath();
      ctx.moveTo(hx - W * 0.082, by - W * 0.042);
      ctx.quadraticCurveTo(hx, by - W * 0.066, hx + W * 0.082, by - W * 0.042);
      ctx.quadraticCurveTo(hx + W * 0.062, by + W * 0.050, hx, by + W * 0.062);
      ctx.quadraticCurveTo(hx - W * 0.062, by + W * 0.050, hx - W * 0.082, by - W * 0.042);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#C4660F';
      ctx.beginPath();
      ctx.ellipse(hx, by + W * 0.034, W * 0.042, W * 0.021, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(hx - W * 0.076, by - W * 0.044);
      ctx.quadraticCurveTo(hx, by - W * 0.064, hx + W * 0.076, by - W * 0.044);
      ctx.quadraticCurveTo(hx + W * 0.032, by + W * 0.028, hx, by + W * 0.058);
      ctx.quadraticCurveTo(hx - W * 0.032, by + W * 0.028, hx - W * 0.076, by - W * 0.044);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    /* ── 날개 (아래 양옆) ── */
    ctx.fillStyle = S.wing;
    ctx.strokeStyle = 'rgba(28,96,82,.34)';
    ctx.lineWidth = W * 0.011;
    [-1, 1].forEach(function (sgn) {
      ctx.save();
      ctx.translate(hx + sgn * W * 0.370, H * 0.760);
      ctx.rotate(sgn * 0.40);
      ctx.beginPath();
      ctx.ellipse(0, 0, W * 0.058, H * 0.105, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });

    /* 피격이면 식은땀 */
    if (expr === 'hurt') {
      ctx.fillStyle = 'rgba(150,205,245,.92)';
      ctx.beginPath();
      ctx.ellipse(W * 0.815, H * 0.300, W * 0.034, W * 0.052, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ───────── 별젤리 ───────── */
  function drawCoin(ctx, x, y, t, i) {
    var bob = Math.sin(t * 2.8 + i) * 2.6;
    var yy = y + bob;
    ctx.save();
    ctx.globalAlpha = 0.32;
    var gl = ctx.createRadialGradient(x, yy, 1, x, yy, 16);
    gl.addColorStop(0, 'rgba(255,232,150,.95)');
    gl.addColorStop(1, 'rgba(255,232,150,0)');
    ctx.fillStyle = gl;
    ctx.beginPath();
    ctx.arc(x, yy, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    /* 딸기 모양 별젤리 — 분홍 딸기 + 노란 별 */
    ctx.save();
    ctx.translate(x, yy);
    ctx.rotate(Math.sin(t * 2 + i) * 0.18);
    var g = ctx.createLinearGradient(0, -10, 0, 10);
    g.addColorStop(0, '#FF8FA8');
    g.addColorStop(1, '#E4476A');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 9);
    ctx.bezierCurveTo(-10, 2, -9, -8, 0, -10);
    ctx.bezierCurveTo(9, -8, 10, 2, 0, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,30,60,.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    /* 꼭지 */
    ctx.fillStyle = '#57B37A';
    ctx.beginPath();
    ctx.moveTo(-5, -9);
    ctx.lineTo(0, -12);
    ctx.lineTo(5, -9);
    ctx.lineTo(2, -7);
    ctx.lineTo(-2, -7);
    ctx.closePath();
    ctx.fill();
    /* 별 씨 */
    ctx.fillStyle = '#FFE9A0';
    starPath(ctx, 0, -1, 4.2, 1.9, 5);
    ctx.fill();
    ctx.restore();
  }

  var ITEM_EMOJI = {
    jelly: '🍓', magnet: '🧲', star: '⭐', shield: '🛡️', fever: '🔥',
    heart: '❤️', wings: '🪽', mushroom: '🍄', fire: '🔥'
  };
  var ITEM_NAME = {
    jelly: '별젤리', magnet: '자석', star: '무적 별', shield: '실드', fever: '피버 물약',
    heart: '하트', wings: '3단 점프 날개', mushroom: '거대 토실이', fire: '파이어 젖병'
  };
  function itemGlyph(kind) {
    if (kind === 'fire') return '🍼';
    return ITEM_EMOJI[kind] || '🍓';
  }

  function drawItem(ctx, x, y, kind, t, k) {
    var s = (k || 1);
    var bob = Math.sin(t * 3 + x * 0.05) * 3;
    var yy = y + bob;
    var col = kind === 'star' ? 'rgba(255,238,150,.95)'
      : kind === 'shield' ? 'rgba(150,205,255,.95)'
        : kind === 'magnet' ? 'rgba(255,170,150,.95)'
          : kind === 'heart' ? 'rgba(255,160,180,.95)'
            : kind === 'fire' ? 'rgba(255,175,90,.95)'
              : kind === 'mushroom' ? 'rgba(255,150,160,.95)'
                : kind === 'wings' ? 'rgba(200,235,255,.95)'
                  : 'rgba(255,200,220,.95)';
    ctx.save();
    ctx.globalAlpha = 0.42;
    var gl = ctx.createRadialGradient(x, yy, 1, x, yy, 18 * s);
    gl.addColorStop(0, col);
    gl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl;
    ctx.beginPath();
    ctx.arc(x, yy, 18 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    /* 둥근 비눗방울 */
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.beginPath();
    ctx.arc(x, yy, 12 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,.95)';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.arc(x, yy, 12 * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.font = (17 * s) + 'px "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(itemGlyph(kind), x, yy + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  /* ───────── 블록 (물음표·벽돌·다 쓴 블록) ───────── */
  function drawBlock(ctx, x, y, w, h, kind, t) {
    if (kind === 'used') {
      ctx.fillStyle = '#D9C6A6';
      rr(ctx, x, y, w, h, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,96,62,.42)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(120,96,62,.30)';
      ctx.beginPath(); ctx.arc(x + 9, y + 11, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + w - 10, y + h - 12, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + w - 12, y + 10, 1.6, 0, Math.PI * 2); ctx.fill();
      return;
    }
    if (kind === 'brick') {
      var bg = ctx.createLinearGradient(x, y, x, y + h);
      bg.addColorStop(0, '#E8A978');
      bg.addColorStop(1, '#C97644');
      ctx.fillStyle = bg;
      rr(ctx, x, y, w, h, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,62,28,.55)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(120,62,28,.38)';
      ctx.lineWidth = 1.4;
      var midY = y + h / 2;
      ctx.beginPath(); ctx.moveTo(x + 2, midY); ctx.lineTo(x + w - 2, midY); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + w / 2, y + 2); ctx.lineTo(x + w / 2, midY - 1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + w / 4, midY); ctx.lineTo(x + w / 4, y + h - 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + w * 0.75, midY); ctx.lineTo(x + w * 0.75, y + h - 2); ctx.stroke();
      return;
    }
    if (kind === 'crate') {
      var cg = ctx.createLinearGradient(x, y, x, y + h);
      cg.addColorStop(0, '#F6D692');
      cg.addColorStop(1, '#DFAE58');
      ctx.fillStyle = cg;
      rr(ctx, x, y, w, h, 6);
      ctx.fill();
      ctx.strokeStyle = '#A9782C';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(169,120,44,.6)';
      ctx.beginPath(); ctx.moveTo(x + 3, y + 3); ctx.lineTo(x + w - 3, y + h - 3);
      ctx.moveTo(x + w - 3, y + 3); ctx.lineTo(x + 3, y + h - 3); ctx.stroke();
      return;
    }
    /* 물음표 블록 — 반짝이며 살짝 들썩 */
    var pulse = 0.5 + Math.sin(t * 4 + x * 0.1) * 0.5;
    var q = ctx.createLinearGradient(x, y, x, y + h);
    q.addColorStop(0, '#FFE9A6');
    q.addColorStop(0.55, '#FFC94E');
    q.addColorStop(1, '#F0A62A');
    ctx.fillStyle = q;
    rr(ctx, x, y, w, h, 7);
    ctx.fill();
    ctx.strokeStyle = '#C97E13';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.save();
    ctx.globalAlpha = 0.35 + pulse * 0.4;
    ctx.strokeStyle = '#FFF6D0';
    ctx.lineWidth = 2;
    rr(ctx, x + 3, y + 3, w - 6, h - 6, 5);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#7A4A08';
    ctx.font = '700 ' + Math.round(h * 0.62) + 'px "Gowun Batang",Georgia,serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', x + w / 2, y + h / 2 + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  /* ───────── 스프링 ───────── */
  function drawSpring(ctx, x, y, w, t, press) {
    var hh = 10 - (press || 0) * 5;
    ctx.save();
    ctx.fillStyle = 'rgba(110,80,40,.14)';
    ctx.beginPath();
    ctx.ellipse(x, y + 1, w * 0.6, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    /* 코일 */
    ctx.strokeStyle = '#B9A98C';
    ctx.lineWidth = 2.4;
    for (var i = 0; i < 3; i += 1) {
      var yy = y - 2 - i * (3 + hh * 0.16);
      ctx.beginPath();
      ctx.moveTo(x - w * 0.22, yy);
      ctx.quadraticCurveTo(x, yy - 3, x + w * 0.22, yy);
      ctx.stroke();
    }
    /* 윗판 — 민트 쿠션 */
    var g = ctx.createLinearGradient(x, y - hh - 12, x, y - hh);
    g.addColorStop(0, '#B8EFDD');
    g.addColorStop(1, '#6CC2AE');
    ctx.fillStyle = g;
    rr(ctx, x - w * 0.48, y - hh - 12, w * 0.96, 9, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(38,110,95,.45)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    /* 화살표 */
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath();
    ctx.moveTo(x, y - hh - 9.4);
    ctx.lineTo(x - 3, y - hh - 5.4);
    ctx.lineTo(x + 3, y - hh - 5.4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* ───────── 가시 함정 ───────── */
  function drawSpike(ctx, x, y, w, h, danger) {
    var n = Math.max(2, Math.round(w / 13));
    var sw = w / n;
    ctx.save();
    var g = ctx.createLinearGradient(x, y - h, x, y);
    g.addColorStop(0, '#F2F6FF');
    g.addColorStop(0.6, '#BFC9DE');
    g.addColorStop(1, '#8C9BB8');
    ctx.fillStyle = g;
    for (var i = 0; i < n; i += 1) {
      var sx = x + i * sw;
      ctx.beginPath();
      ctx.moveTo(sx, y);
      ctx.lineTo(sx + sw / 2, y - h);
      ctx.lineTo(sx + sw, y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(70,86,112,.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    /* 위험 표시 */
    ctx.globalAlpha = danger ? (0.45 + Math.sin(danger * 5) * 0.25) : 0.35;
    ctx.strokeStyle = '#E2564C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 1, y - 1);
    ctx.lineTo(x + w - 1, y - 1);
    ctx.stroke();
    ctx.restore();
  }

  /* ───────── 깃발(아기방) — 높이 보너스 눈금 ───────── */
  function drawFlag(ctx, x, groundY, t, poleH) {
    var top = groundY - poleH;
    /* 아기방 바닥 */
    ctx.save();
    ctx.fillStyle = 'rgba(150,120,80,.10)';
    ctx.beginPath();
    ctx.ellipse(x + 18, groundY - 2, 74, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    /* 깃대 */
    ctx.fillStyle = '#D5B884';
    rr(ctx, x - 3, top, 6, poleH, 3);
    ctx.fill();
    ctx.fillStyle = '#C6A97A';
    ctx.beginPath();
    ctx.arc(x, top - 5, 7, 0, Math.PI * 2);
    ctx.fill();
    /* 높이 눈금 */
    ctx.strokeStyle = 'rgba(255,255,255,.75)';
    ctx.lineWidth = 1.6;
    for (var i = 1; i <= 4; i += 1) {
      var yy = top + (poleH / 5) * i;
      ctx.beginPath();
      ctx.moveTo(x - 9, yy);
      ctx.lineTo(x - 1, yy);
      ctx.stroke();
    }
    /* 깃발 */
    var wave = Math.sin(t * 2.2) * 4;
    var grd = ctx.createLinearGradient(x, top + 4, x + 86, top + 56);
    grd.addColorStop(0, '#FFC2D2');
    grd.addColorStop(1, '#F28CA8');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.moveTo(x + 2, top + 4);
    ctx.quadraticCurveTo(x + 46, top + 10 + wave, x + 84, top + 20 + wave);
    ctx.quadraticCurveTo(x + 46, top + 38 + wave, x + 2, top + 56);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    starPath(ctx, x + 34, top + 30 + wave * 0.5, 8, 3.6, 5);
    ctx.fill();
    /* 아기침대 */
    var cy = groundY - 44;
    ctx.fillStyle = '#F6E3BE';
    rr(ctx, x + 12, cy, 58, 36, 8);
    ctx.fill();
    ctx.strokeStyle = '#DFC08A';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#FFFDF7';
    rr(ctx, x + 16, cy + 7, 50, 22, 6);
    ctx.fill();
    ctx.fillStyle = '#CFE3FA';
    rr(ctx, x + 18, cy + 16, 46, 12, 5);
    ctx.fill();
    ctx.fillStyle = '#DFC08A';
    ctx.fillRect(x + 12, cy + 31, 58, 4);
    ctx.strokeStyle = '#C6A97A';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + 41, cy);
    ctx.lineTo(x + 41, cy - 11);
    ctx.stroke();
    ctx.fillStyle = '#F7DE9E';
    starPath(ctx, x + 41, cy - 15, 6, 2.6, 5);
    ctx.fill();
    ctx.font = '700 12px "Gowun Batang", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8A6A9A';
    ctx.fillText('아기방', x + 40, cy - 22);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  /* ───────── 발판 ───────── */
  function drawPlat(ctx, s, kind, t) {
    var x = s.x, y = s.y, w = s.w, h = s.h;
    if (kind === 'move') {
      ctx.save();
      ctx.fillStyle = 'rgba(70,50,120,.13)';
      rr(ctx, x + 1, y + 5, w, h, 8);
      ctx.fill();
      var g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, '#E5D6FF');
      g.addColorStop(1, '#B9A0F2');
      ctx.fillStyle = g;
      rr(ctx, x, y, w, h, 8);
      ctx.fill();
      ctx.strokeStyle = '#8B6BD8';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      /* 움직이는 표시 화살표 */
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      var cx = x + w / 2, cy = y + h / 2;
      if (s.axis === 'y') {
        ctx.beginPath(); ctx.moveTo(cx, cy - 4); ctx.lineTo(cx - 4, cy + 2); ctx.lineTo(cx + 4, cy + 2); ctx.closePath(); ctx.fill();
      } else {
        ctx.beginPath(); ctx.moveTo(cx - 8, cy); ctx.lineTo(cx - 3, cy - 3.4); ctx.lineTo(cx - 3, cy + 3.4); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(cx + 8, cy); ctx.lineTo(cx + 3, cy - 3.4); ctx.lineTo(cx + 3, cy + 3.4); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      return;
    }
    if (kind === 'cloud') {
      if (s.gone) return;
      var shakeX = s.fall > 0 ? Math.sin(t * 40) * 2 : 0;
      ctx.save();
      ctx.translate(shakeX, 0);
      var alpha = s.fall > 0 ? 0.75 : 1;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.fall > 0 ? '#FFD9DE' : '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(x + w * 0.24, y + h * 0.5, w * 0.26, h * 0.62, 0, 0, Math.PI * 2);
      ctx.ellipse(x + w * 0.5, y + h * 0.35, w * 0.30, h * 0.78, 0, 0, Math.PI * 2);
      ctx.ellipse(x + w * 0.76, y + h * 0.5, w * 0.26, h * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = s.fall > 0 ? 'rgba(226,120,140,.6)' : 'rgba(150,180,210,.45)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
      return;
    }
    /* 일반 나무 발판 */
    ctx.fillStyle = 'rgba(120,90,50,.10)';
    rr(ctx, x + 1, y + 4, w, h, 8);
    ctx.fill();
    var tg = ctx.createLinearGradient(x, y, x, y + h);
    tg.addColorStop(0, '#FFF3D8');
    tg.addColorStop(1, '#EFD6A6');
    ctx.fillStyle = tg;
    rr(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.fillStyle = '#5FBF7C';
    rr(ctx, x, y, w, 8, 7);
    ctx.fill();
    ctx.fillStyle = '#45A263';
    ctx.fillRect(x + 2, y + 6, w - 4, 3);
  }

  /* ───────── 적 ───────── */
  function drawEnemy(ctx, e, t) {
    var y = e.y + (e.bob || 0);
    if (e.type === 'cloud') {
      ctx.save();
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = '#8FA0C8';
      ctx.beginPath();
      ctx.ellipse(e.x, GROUND_SHADOW_Y(e), 22, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#FDFEFF';
      ctx.beginPath();
      ctx.arc(e.x - 12, y + 2, 14, 0, Math.PI * 2);
      ctx.arc(e.x + 2, y - 6, 17, 0, Math.PI * 2);
      ctx.arc(e.x + 16, y + 2, 13, 0, Math.PI * 2);
      ctx.arc(e.x + 2, y + 8, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(140,165,205,.6)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.strokeStyle = '#5D6B8A';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(e.x - 6, y + 2, 4, 0.2, Math.PI - 0.2, false);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(e.x + 8, y + 1, 4, 0.2, Math.PI - 0.2, false);
      ctx.stroke();
      ctx.fillStyle = 'rgba(244,160,170,.65)';
      ctx.beginPath(); ctx.arc(e.x - 10, y + 8, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(e.x + 12, y + 7, 3.2, 0, Math.PI * 2); ctx.fill();
      var zt = (e.t % 1.6) / 1.6;
      ctx.globalAlpha = 0.75 * (1 - zt);
      ctx.fillStyle = '#7C8CA8';
      ctx.font = '700 ' + (9 + zt * 6).toFixed(1) + 'px "Gowun Batang", Georgia, serif';
      ctx.fillText('z', e.x + 20, y - 16 - zt * 14);
      ctx.globalAlpha = 1;
      return;
    }
    if (e.type === 'spiky') {
      ctx.save();
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = '#7A2230';
      ctx.beginPath();
      ctx.ellipse(e.x, GROUND_SHADOW_Y(e), 18, 4.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      var sg = ctx.createLinearGradient(e.x, y - 18, e.x, y + 18);
      sg.addColorStop(0, '#FF8C93');
      sg.addColorStop(1, '#C32F45');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(e.x, y, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8E1B2E';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#FFF1F3';
      for (var i = 0; i < 9; i += 1) {
        var a = (Math.PI * 2 * i) / 9 + t * 0.6;
        ctx.beginPath();
        ctx.moveTo(e.x + Math.cos(a) * 14, y + Math.sin(a) * 14);
        ctx.lineTo(e.x + Math.cos(a + 0.20) * 21, y + Math.sin(a + 0.20) * 21);
        ctx.lineTo(e.x + Math.cos(a + 0.40) * 14, y + Math.sin(a + 0.40) * 14);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#3A0F18';
      ctx.beginPath(); ctx.arc(e.x - 5, y - 2, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(e.x + 5, y - 2, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFE7A8';
      ctx.beginPath();
      ctx.moveTo(e.x - 4, y + 6); ctx.lineTo(e.x + 4, y + 6); ctx.lineTo(e.x, y + 10);
      ctx.closePath(); ctx.fill();
      return;
    }
    /* 배고픔 몬스터 */
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = '#6A4A88';
    ctx.beginPath();
    ctx.ellipse(e.x, GROUND_SHADOW_Y(e), 19, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#7E63B8';
    ctx.beginPath();
    ctx.ellipse(e.x - 8, y + 16, 7, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(e.x + 8, y + 16, 7, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    var bg = ctx.createLinearGradient(e.x, y - 18, e.x, y + 18);
    bg.addColorStop(0, '#DCCFFB');
    bg.addColorStop(1, '#AE93E8');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(e.x, y, 19, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,92,180,.5)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    var open = 4 + Math.abs(Math.sin(e.t * 6)) * 5;
    ctx.fillStyle = '#5A3B80';
    ctx.beginPath();
    ctx.ellipse(e.x, y + 5, 8, open, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFB4C6';
    ctx.beginPath();
    ctx.ellipse(e.x, y + 5 + open * 0.35, 5, open * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFDF7';
    ctx.beginPath();
    ctx.arc(e.x - 7, y - 7, 4.8, 0, Math.PI * 2);
    ctx.arc(e.x + 7, y - 7, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3A2B52';
    ctx.beginPath();
    ctx.arc(e.x - 6.4, y - 6.6, 2.3, 0, Math.PI * 2);
    ctx.arc(e.x + 7.6, y - 6.6, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  /* 적 그림자 높이 — 화면 밖 좌표라도 그럴듯하게 */
  function GROUND_SHADOW_Y(e) {
    return (e.shadowY != null ? e.shadowY : e.y + 20);
  }

  global.JAArt = {
    SKINS: SKINS,
    SKIN_ORDER: SKIN_ORDER,
    ITEM_NAME: ITEM_NAME,
    itemGlyph: itemGlyph,
    rr: rr,
    starPath: starPath,
    heartPath: heartPath,
    shade: shade,
    drawTosil: drawTosil,
    drawTosilVector: drawTosilVector,
    drawPortrait: drawPortrait,
    drawPortraitVector: drawPortraitVector,
    spritesReady: function () {
      for (var key in SPRITE_FILES) {
        if (!Object.prototype.hasOwnProperty.call(SPRITE_FILES, key)) continue;
        if (!sprite(key)) return false;
      }
      return true;
    },
    drawCoin: drawCoin,
    drawItem: drawItem,
    drawBlock: drawBlock,
    drawSpring: drawSpring,
    drawSpike: drawSpike,
    drawFlag: drawFlag,
    drawPlat: drawPlat,
    drawEnemy: drawEnemy
  };
})(window);
