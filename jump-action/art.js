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
  function drawTosil(ctx, o) {
    if (!o) return;
    var S = SKINS[o.skin] || SKINS.mint;
    var H = o.H || 44;
    var k = H / 44;
    var pose = o.pose || 'stand';
    var t = o.t || 0;
    var face = o.face < 0 ? -1 : 1;

    ctx.save();
    if (o.alpha != null) ctx.globalAlpha = o.alpha;

    /* 피버·무적 별빛 고리 */
    if (o.star || o.fever) {
      var hue = (t * 260) % 360;
      ctx.save();
      ctx.globalAlpha = 0.5 + Math.sin(t * 14) * 0.16;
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
      ctx.globalAlpha = (o.alpha != null ? o.alpha : 1) * 0.16;
      ctx.fillStyle = '#4A3A28';
      ctx.beginPath();
      ctx.ellipse(o.x, o.y - 1, H * 0.34, H * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.translate(o.x, o.y);
    ctx.scale(face, 1);

    var squash = 1, widen = 1;
    if (pose === 'crouch') { squash = 0.68; widen = 1.14; }
    if (pose === 'pound') { squash = 0.86; widen = 1.1; }
    if (pose === 'hurt') { squash = 0.94; widen = 1.05; }
    ctx.scale(widen, squash);

    var rx = H * 0.365;             /* 몸 반지름 — 통통한 병아리 */
    var ry = H * 0.385;
    var bob = 0;
    if (pose === 'run') bob = Math.abs(Math.sin(t * 13)) * H * 0.035;
    if (pose === 'stand') bob = Math.sin(t * 2.6) * H * 0.012;
    if (pose === 'fall') bob = -H * 0.02;

    var cy = -ry - H * 0.055 - bob;   /* 몸 중심 */

    /* ── 발 (노란 세 발가락) ── */
    function foot(fx, fy, tilt) {
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(tilt);
      ctx.fillStyle = '#F7A62E';
      ctx.beginPath();
      ctx.ellipse(0, 0, H * 0.135, H * 0.052, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFC24F';
      for (var i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.ellipse(H * 0.02 + i * H * 0.072, -H * 0.012, H * 0.036, H * 0.026, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    var swing = pose === 'run' ? Math.sin(t * 13) * H * 0.11 : 0;
    if (pose === 'jump') {
      foot(-rx * 0.42, -H * 0.10, -0.5);
      foot(rx * 0.34, -H * 0.06, 0.35);
    } else if (pose === 'pound') {
      foot(-rx * 0.40, -H * 0.01, -0.12);
      foot(rx * 0.40, -H * 0.01, 0.12);
    } else if (pose === 'hurt') {
      foot(-rx * 0.50, -H * 0.03, -0.7);
      foot(rx * 0.46, -H * 0.01, 0.7);
    } else {
      foot(-rx * 0.40 + swing, 0, 0.06);
      foot(rx * 0.36 - swing, 0, -0.04);
    }

    /* ── 뒤쪽 날개 ── */
    ctx.save();
    ctx.translate(-rx * 0.72, cy + ry * 0.10);
    var flap = pose === 'jump' ? -0.95 : (pose === 'fall' ? -0.7 : 0.18 + Math.sin(t * 9) * 0.12);
    if (pose === 'run') flap = 0.1 + Math.sin(t * 13) * 0.22;
    ctx.rotate(flap);
    var wg = ctx.createLinearGradient(0, -ry * 0.4, 0, ry * 0.4);
    wg.addColorStop(0, S.wing);
    wg.addColorStop(1, S.b2);
    ctx.fillStyle = wg;
    ctx.strokeStyle = 'rgba(40,90,80,.20)';
    ctx.lineWidth = 1.1 * k;
    ctx.beginPath();
    ctx.ellipse(-rx * 0.10, 0, rx * 0.30, ry * 0.40, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    /* ── 꼬리 깃 ── */
    ctx.save();
    ctx.fillStyle = S.tuft;
    ctx.globalAlpha = (o.alpha != null ? o.alpha : 1) * 0.9;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.85, cy + ry * 0.18);
    ctx.quadraticCurveTo(-rx * 1.32, cy + ry * 0.05, -rx * 1.18, cy - ry * 0.22);
    ctx.quadraticCurveTo(-rx * 1.02, cy + ry * 0.02, -rx * 0.85, cy + ry * 0.30);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    /* ── 몸통 ── */
    var bg = ctx.createLinearGradient(-rx, cy - ry, rx * 0.8, cy + ry);
    bg.addColorStop(0, S.b1);
    bg.addColorStop(0.52, S.b2);
    bg.addColorStop(1, S.b3);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(0, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(28,86,74,.28)';
    ctx.lineWidth = 1.5 * k;
    ctx.stroke();

    /* 털결 느낌의 부드러운 하이라이트 */
    ctx.save();
    ctx.globalAlpha = 0.30;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(-rx * 0.34, cy - ry * 0.46, rx * 0.42, ry * 0.26, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    /* ── 크림 얼굴·배 (앞쪽) ── */
    var fg = ctx.createLinearGradient(0, cy - ry * 0.9, 0, cy + ry * 0.9);
    fg.addColorStop(0, '#FFFFFF');
    fg.addColorStop(1, S.belly);
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.ellipse(rx * 0.26, cy - ry * 0.14, rx * 0.80, ry * 0.70, 0.04, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(rx * 0.10, cy + ry * 0.56, rx * 0.62, ry * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    /* ── 머리 깃 (민트 세 갈래) ── */
    ctx.fillStyle = S.tuft;
    var tuftY = cy - ry * 0.92;
    var tufts = [
      { dx: -rx * 0.42, len: H * 0.23, tilt: -0.52, w: H * 0.070 },
      { dx: -rx * 0.02, len: H * 0.31, tilt: 0.02, w: H * 0.078 },
      { dx: rx * 0.38, len: H * 0.24, tilt: 0.54, w: H * 0.066 }
    ];
    for (var ti = 0; ti < tufts.length; ti += 1) {
      var tf = tufts[ti];
      var wob = Math.sin(t * 6 + ti) * 0.06;
      ctx.save();
      ctx.translate(tf.dx + rx * 0.05, tuftY);
      ctx.rotate(tf.tilt + wob);
      ctx.beginPath();
      ctx.ellipse(0, -tf.len * 0.5, tf.w, tf.len * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    /* ── 앞쪽 날개 ── */
    ctx.save();
    ctx.translate(rx * 0.30, cy + ry * 0.34);
    var flap2 = pose === 'jump' ? -1.15 : (pose === 'run' ? 0.25 + Math.sin(t * 13 + 1.2) * 0.3 : 0.12);
    if (pose === 'crouch') flap2 = 0.55;
    ctx.rotate(0.5 + flap2);
    ctx.fillStyle = S.wing;
    ctx.strokeStyle = 'rgba(28,86,74,.22)';
    ctx.lineWidth = 1.1 * k;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.26, ry * 0.30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    /* ── 눈 ── */
    var ex = rx * 0.44, ey = cy - ry * 0.30;
    var look = pose === 'run' ? Math.sin(t * 6.5) * 0.6 : 0;
    function eye(x, y, r) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(x, y, r * 0.94, r * 1.04, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1F3247';
      ctx.beginPath();
      ctx.ellipse(x + look * r * 0.22, y + r * 0.08, r * 0.64, r * 0.76, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.95)';
      ctx.beginPath();
      ctx.arc(x + r * 0.30, y - r * 0.36, r * 0.30, 0, Math.PI * 2);
      ctx.fill();
    }
    if (pose === 'hurt') {
      ctx.strokeStyle = '#243447';
      ctx.lineWidth = 2.2 * k;
      ctx.lineCap = 'round';
      var xr = 4.0 * k;
      ctx.beginPath();
      ctx.moveTo(ex - xr, ey - xr); ctx.lineTo(ex + xr, ey + xr); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ex + xr, ey - xr); ctx.lineTo(ex - xr, ey + xr); ctx.stroke();
    } else if (pose === 'pound') {
      ctx.fillStyle = '#243447';
      ctx.beginPath();
      ctx.moveTo(ex - 4.4 * k, ey - 3 * k);
      ctx.lineTo(ex + 4.4 * k, ey - 1.4 * k);
      ctx.lineTo(ex - 4.4 * k, ey + 1.6 * k);
      ctx.closePath();
      ctx.fill();
    } else if (o.fever) {
      ctx.fillStyle = '#FFF6C9';
      starPath(ctx, ex, ey, 5.2 * k, 2.2 * k, 5);
      ctx.fill();
    } else {
      eye(ex, ey, 5.4 * k);
    }

    /* ── 볼터치 ── */
    ctx.fillStyle = 'rgba(247,138,158,.46)';
    ctx.beginPath();
    ctx.ellipse(rx * 0.66, cy + ry * 0.05, rx * 0.19, ry * 0.13, 0.1, 0, Math.PI * 2);
    ctx.fill();

    /* ── 부리 ── */
    var bx = rx * 0.84, by = cy - ry * 0.03;
    var open = 0;
    ctx.fillStyle = '#F5A623';
    ctx.beginPath();
    ctx.moveTo(bx - rx * 0.08, by - H * 0.062);
    ctx.lineTo(bx + rx * 0.44, by + H * 0.004);
    ctx.lineTo(bx - rx * 0.08, by + H * 0.052);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(206,118,16,.32)';
    ctx.beginPath();
    ctx.moveTo(bx - rx * 0.05, by + H * 0.012);
    ctx.lineTo(bx + rx * 0.30, by + H * 0.004);
    ctx.lineTo(bx - rx * 0.05, by + H * 0.046);
    ctx.closePath();
    ctx.fill();
    if (open > 0) {
      ctx.fillStyle = '#D97C12';
      ctx.beginPath();
      ctx.moveTo(bx - rx * 0.04, by + 1);
      ctx.lineTo(bx + rx * 0.22, by + H * 0.045);
      ctx.lineTo(bx - rx * 0.04, by + H * 0.075 + open);
      ctx.closePath();
      ctx.fill();
    }

    /* 불꽃 토실이 — 부리 앞 작은 불씨 */
    if (o.power === 'fire') {
      ctx.save();
      ctx.globalAlpha = 0.9;
      var fl = 1 + Math.sin(t * 18) * 0.2;
      var fgr = ctx.createRadialGradient(bx + rx * 0.5, by, 1, bx + rx * 0.5, by, H * 0.16 * fl);
      fgr.addColorStop(0, 'rgba(255,255,220,.95)');
      fgr.addColorStop(0.45, 'rgba(255,168,60,.75)');
      fgr.addColorStop(1, 'rgba(255,90,40,0)');
      ctx.fillStyle = fgr;
      ctx.beginPath();
      ctx.arc(bx + rx * 0.5, by, H * 0.16 * fl, 0, Math.PI * 2);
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
    var k = W / 100;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W / 2, H * 0.70);
    ctx.scale(0.82, 0.82);

    /* 배경 광 */
    var gl = ctx.createRadialGradient(0, -H * 0.10, H * 0.04, 0, -H * 0.05, H * 0.62);
    gl.addColorStop(0, expr === 'hurt' ? 'rgba(255,150,150,.55)' : 'rgba(255,255,255,.30)');
    gl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl;
    ctx.beginPath();
    ctx.arc(0, -H * 0.06, H * 0.62, 0, Math.PI * 2);
    ctx.fill();

    /* 불꽃 표정이면 뒤에 불티 */
    if (expr === 'fire') {
      for (var i = 0; i < 3; i += 1) {
        var fx = (-1 + i) * W * 0.30 + Math.sin(t * 9 + i) * W * 0.02;
        var fh = W * (0.26 + 0.08 * Math.sin(t * 12 + i * 2));
        var gg = ctx.createLinearGradient(fx, -fh, fx, W * 0.06);
        gg.addColorStop(0, 'rgba(255,150,50,0)');
        gg.addColorStop(0.45, 'rgba(255,170,60,.85)');
        gg.addColorStop(1, 'rgba(255,240,180,.9)');
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.moveTo(fx - W * 0.055, W * 0.06);
        ctx.quadraticCurveTo(fx - W * 0.09, -fh * 0.5, fx, -fh);
        ctx.quadraticCurveTo(fx + W * 0.09, -fh * 0.5, fx + W * 0.055, W * 0.06);
        ctx.closePath();
        ctx.fill();
      }
    }
    if (expr === 'star') {
      ctx.save();
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = 'rgba(255,235,150,.9)';
      ctx.lineWidth = W * 0.012;
      for (var s = 0; s < 6; s += 1) {
        var a = t * 0.9 + s * Math.PI / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * W * 0.30, Math.sin(a) * W * 0.30 - H * 0.08);
        ctx.lineTo(Math.cos(a) * W * 0.42, Math.sin(a) * W * 0.42 - H * 0.08);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* 몸통 */
    var rx = W * 0.40, ry = H * 0.44;
    var cy = -H * 0.02;
    var bg = ctx.createLinearGradient(-rx, cy - ry, rx * 0.6, cy + ry);
    bg.addColorStop(0, S.b1);
    bg.addColorStop(0.55, S.b2);
    bg.addColorStop(1, S.b3);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(0, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,80,70,.35)';
    ctx.lineWidth = W * 0.014;
    ctx.stroke();

    /* 크림 얼굴 */
    var fg = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
    fg.addColorStop(0, '#FFFFFF');
    fg.addColorStop(1, S.belly);
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.ellipse(0, cy - ry * 0.10, rx * 0.84, ry * 0.70, 0, 0, Math.PI * 2);
    ctx.fill();

    /* 머리 깃 3갈래 */
    ctx.fillStyle = S.tuft;
    var tufts = [[-0.26, 0.30, -0.5], [0, 0.40, 0], [0.26, 0.30, 0.5]];
    for (var j = 0; j < 3; j += 1) {
      var tf = tufts[j];
      ctx.save();
      ctx.translate(tf[0] * W, cy - ry * 0.88);
      ctx.rotate(tf[2]);
      ctx.beginPath();
      ctx.ellipse(0, -H * tf[1] * 0.55, W * 0.062, H * tf[1] * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    /* 날개 */
    ctx.fillStyle = S.wing;
    ctx.beginPath();
    ctx.ellipse(-rx * 0.92, cy + ry * 0.30, W * 0.09, H * 0.13, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(rx * 0.92, cy + ry * 0.30, W * 0.09, H * 0.13, -0.35, 0, Math.PI * 2);
    ctx.fill();

    /* 눈 */
    var ey = cy - ry * 0.16;
    var exx = rx * 0.38;
    var er = W * 0.088;
    function bigEye(x) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(x, ey, er * 0.95, er * 1.06, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2C6FC0';
      ctx.beginPath();
      ctx.arc(x + W * 0.004, ey + er * 0.06, er * 0.74, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#17324F';
      ctx.beginPath();
      ctx.arc(x + W * 0.004, ey + er * 0.08, er * 0.44, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.95)';
      ctx.beginPath();
      ctx.arc(x - er * 0.28, ey - er * 0.34, er * 0.24, 0, Math.PI * 2);
      ctx.fill();
    }
    if (expr === 'hurt') {
      ctx.strokeStyle = '#243447';
      ctx.lineWidth = W * 0.026;
      ctx.lineCap = 'round';
      [-1, 1].forEach(function (sgn) {
        var x = exx * sgn;
        var d = W * 0.055;
        ctx.beginPath(); ctx.moveTo(x - d, ey - d); ctx.lineTo(x + d, ey + d); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + d, ey - d); ctx.lineTo(x - d, ey + d); ctx.stroke();
      });
    } else if (expr === 'joy') {
      ctx.strokeStyle = '#243447';
      ctx.lineWidth = W * 0.026;
      ctx.lineCap = 'round';
      [-1, 1].forEach(function (sgn) {
        ctx.beginPath();
        ctx.arc(exx * sgn, ey + W * 0.02, W * 0.052, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      });
    } else if (expr === 'star') {
      [-1, 1].forEach(function (sgn) {
        ctx.fillStyle = '#FFE073';
        starPath(ctx, exx * sgn, ey, W * 0.072, W * 0.032, 5);
        ctx.fill();
        ctx.strokeStyle = 'rgba(200,150,20,.55)';
        ctx.lineWidth = W * 0.008;
        ctx.stroke();
      });
    } else {
      bigEye(-exx);
      bigEye(exx);
    }

    /* 볼터치 */
    ctx.fillStyle = 'rgba(247,138,158,.50)';
    ctx.beginPath();
    ctx.ellipse(-rx * 0.62, cy + ry * 0.22, W * 0.085, H * 0.058, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(rx * 0.62, cy + ry * 0.22, W * 0.085, H * 0.058, -0.1, 0, Math.PI * 2);
    ctx.fill();

    /* 부리 */
    var by = cy + ry * 0.20;
    ctx.fillStyle = '#F5A623';
    ctx.strokeStyle = 'rgba(190,110,10,.35)';
    ctx.lineWidth = W * 0.010;
    if (expr === 'joy' || expr === 'hurt') {
      /* 벌린 부리 */
      ctx.beginPath();
      ctx.moveTo(-W * 0.075, by - W * 0.045);
      ctx.lineTo(W * 0.075, by - W * 0.045);
      ctx.lineTo(0, by + W * 0.075);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#C96A10';
      ctx.beginPath();
      ctx.ellipse(0, by + W * 0.028, W * 0.045, W * 0.030, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(-W * 0.080, by - W * 0.048);
      ctx.lineTo(W * 0.080, by - W * 0.048);
      ctx.lineTo(0, by + W * 0.062);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    /* 피격이면 식은땀 */
    if (expr === 'hurt') {
      ctx.fillStyle = 'rgba(150,205,245,.92)';
      ctx.beginPath();
      ctx.ellipse(W * 0.30, cy - ry * 0.72, W * 0.034, W * 0.052, 0.3, 0, Math.PI * 2);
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
    drawPortrait: drawPortrait,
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
