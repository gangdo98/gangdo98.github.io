/* 유배지 달라진 그림 찾기 — 장면 그림
   전부 손으로 그린 SVG 도형으로만 구성(외부 이미지 없음).
   viewBox 1200×750 고정, 좌표를 그대로 터치 판정에 씀.
   v = { 스팟id: true } 이면 '문제 그림' 쪽 변화가 적용된 상태.            */
(function () {
  'use strict';

  var INK = '#4A4238';
  var W = 1200, H = 750;
  var FD = (window.FD = window.FD || {});
  FD.W = W;
  FD.H = H;
  FD.scenes = [];

  function has(v, id) { return !!(v && v[id]); }
  function r1(n) { return Math.round(n * 10) / 10; }

  /* ───────── 하늘 · 자연 ───────── */
  function sun(x, y, r, color) {
    var out = '<g>';
    for (var i = 0; i < 12; i++) {
      var a = i * Math.PI / 6 + 0.13;
      out += '<line x1="' + r1(x + Math.cos(a) * (r + 12)) + '" y1="' + r1(y + Math.sin(a) * (r + 12)) +
        '" x2="' + r1(x + Math.cos(a) * (r + 26)) + '" y2="' + r1(y + Math.sin(a) * (r + 26)) +
        '" stroke="' + color + '" stroke-width="5" stroke-linecap="round" opacity=".75"/>';
    }
    out += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + color + '"/>';
    out += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="none" stroke="' + INK + '" stroke-width="3"/>';
    out += '</g>';
    return out;
  }

  function cloud(x, y, s, op) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + (s || 1) + ')" opacity="' + (op == null ? 0.96 : op) + '" fill="#FFFFFF">' +
      '<ellipse cx="-36" cy="3" rx="30" ry="20"/><ellipse cx="-4" cy="-12" rx="37" ry="28"/>' +
      '<ellipse cx="36" cy="1" rx="26" ry="19"/><rect x="-64" y="0" width="126" height="21" rx="10.5"/></g>';
  }

  function gull(x, y, s, flip) {
    var sx = (flip ? -1 : 1) * (s || 1);
    return '<path d="M-19 1 q10 -11 19 0 q9 -11 19 0" transform="translate(' + x + ' ' + y + ') scale(' + sx + ' ' + (s || 1) + ')"' +
      ' fill="none" stroke="' + INK + '" stroke-width="3.6" stroke-linecap="round"/>';
  }

  function moon(x, y, r) {
    return '<g><circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#FFF4CF" stroke="' + INK + '" stroke-width="3"/>' +
      '<circle cx="' + (x - r * 0.3) + '" cy="' + (y - r * 0.25) + '" r="' + r * 0.17 + '" fill="#F0DFA9"/>' +
      '<circle cx="' + (x + r * 0.28) + '" cy="' + (y + r * 0.1) + '" r="' + r * 0.12 + '" fill="#F0DFA9"/>' +
      '<circle cx="' + (x + r * 0.05) + '" cy="' + (y + r * 0.42) + '" r="' + r * 0.09 + '" fill="#F0DFA9"/></g>';
  }

  function star(x, y, r, color) {
    var p = '';
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var rr = i % 2 ? r * 0.42 : r;
      p += (i ? 'L' : 'M') + r1(x + Math.cos(a) * rr) + ' ' + r1(y + Math.sin(a) * rr);
    }
    return '<path d="' + p + 'Z" fill="' + (color || '#FFF3C4') + '"/>';
  }

  function pine(x, y, s, dark) {
    var c1 = dark ? '#3E6B5B' : '#5D9078';
    var c2 = dark ? '#345C4E' : '#4E8069';
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
      '<rect x="-7" y="-18" width="14" height="26" rx="4" fill="#8A6A4A" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M0 -150 L38 -86 L-38 -86 Z" fill="' + c1 + '" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M0 -118 L46 -46 L-46 -46 Z" fill="' + c2 + '" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M0 -84 L54 -8 L-54 -8 Z" fill="' + c1 + '" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/></g>';
  }

  function roundTree(x, y, s, color) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
      '<rect x="-8" y="-40" width="16" height="46" rx="5" fill="#9A7650" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<circle cx="0" cy="-78" r="46" fill="' + (color || '#8FB88F') + '" stroke="' + INK + '" stroke-width="3"/>' +
      '<circle cx="-34" cy="-56" r="30" fill="' + (color || '#8FB88F') + '" stroke="' + INK + '" stroke-width="3"/>' +
      '<circle cx="34" cy="-58" r="28" fill="' + (color || '#8FB88F') + '" stroke="' + INK + '" stroke-width="3"/></g>';
  }

  /* ───────── 사람 ───────── */
  /* 발 위치 (x,y) 기준, s=1이면 키 약 110 */
  function person(o) {
    o = o || {};
    var x = o.x || 0, y = o.y || 0, s = o.s == null ? 1 : o.s;
    var skin = o.skin || '#F3CBA6', hair = o.hair || '#463B32';
    var shirt = o.shirt || '#E8896B', pants = o.pants || '#6E93BF', shoe = o.shoe || '#5B4A3C';
    var flip = o.flip ? -1 : 1;
    var b = '<g transform="translate(' + x + ' ' + y + ') scale(' + (s * flip) + ' ' + s + ')">';
    b += '<ellipse cx="0" cy="1" rx="24" ry="6.5" fill="#000" opacity=".10"/>';

    /* 다리 */
    if (o.legs === 'walk') {
      b += '<path d="M-7 -36 L-17 -3" stroke="' + pants + '" stroke-width="11" stroke-linecap="round" fill="none"/>';
      b += '<path d="M7 -36 L15 -8" stroke="' + pants + '" stroke-width="11" stroke-linecap="round" fill="none"/>';
      b += '<ellipse cx="-19" cy="-1" rx="9" ry="5" fill="' + shoe + '"/>';
      b += '<ellipse cx="17" cy="-6" rx="9" ry="5" fill="' + shoe + '"/>';
    } else if (o.legs === 'sit') {
      b += '<path d="M-6 -34 L-6 -12 L-22 -12" stroke="' + pants + '" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';
      b += '<path d="M6 -34 L6 -12 L22 -12" stroke="' + pants + '" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';
      b += '<ellipse cx="-26" cy="-11" rx="8" ry="5" fill="' + shoe + '"/>';
      b += '<ellipse cx="26" cy="-11" rx="8" ry="5" fill="' + shoe + '"/>';
    } else if (o.legs === 'kneel') {
      b += '<path d="M-8 -34 L-14 -6" stroke="' + pants + '" stroke-width="12" stroke-linecap="round" fill="none"/>';
      b += '<path d="M8 -34 L22 -10" stroke="' + pants + '" stroke-width="12" stroke-linecap="round" fill="none"/>';
      b += '<ellipse cx="-15" cy="-3" rx="10" ry="5" fill="' + shoe + '"/>';
      b += '<ellipse cx="25" cy="-6" rx="9" ry="5" fill="' + shoe + '"/>';
    } else {
      b += '<path d="M-6 -34 L-7 -3" stroke="' + pants + '" stroke-width="11" stroke-linecap="round" fill="none"/>';
      b += '<path d="M6 -34 L7 -3" stroke="' + pants + '" stroke-width="11" stroke-linecap="round" fill="none"/>';
      b += '<ellipse cx="-8" cy="-1" rx="9" ry="5" fill="' + shoe + '"/>';
      b += '<ellipse cx="8" cy="-1" rx="9" ry="5" fill="' + shoe + '"/>';
    }

    /* 몸통 */
    b += '<rect x="-17" y="-70" width="34" height="42" rx="13" fill="' + shirt + '" stroke="' + INK + '" stroke-width="2.8"/>';

    /* 팔 */
    var armL = 'M-16 -64 L-25 -36', armR = 'M16 -64 L25 -36';
    if (o.arms === 'up') { armL = 'M-16 -64 L-28 -92'; armR = 'M16 -64 L28 -92'; }
    else if (o.arms === 'wave') { armR = 'M16 -64 L30 -88'; }
    else if (o.arms === 'hold') { armL = 'M-16 -64 L-22 -42'; armR = 'M16 -64 L22 -42'; }
    else if (o.arms === 'point') { armR = 'M16 -64 L40 -62'; }
    else if (o.arms === 'back') { armL = 'M-16 -62 L-24 -44'; armR = 'M16 -62 L24 -44'; }
    b += '<path d="' + armL + '" stroke="' + shirt + '" stroke-width="9" stroke-linecap="round" fill="none"/>';
    b += '<path d="' + armR + '" stroke="' + shirt + '" stroke-width="9" stroke-linecap="round" fill="none"/>';
    b += '<circle cx="-26" cy="-35" r="5" fill="' + skin + '"/>';
    b += '<circle cx="26" cy="-35" r="5" fill="' + skin + '"/>';

    /* 얼굴 */
    var hy = -88;
    b += '<circle cx="0" cy="' + hy + '" r="17" fill="' + skin + '" stroke="' + INK + '" stroke-width="2.8"/>';
    if (o.hairStyle === 'long') {
      b += '<path d="M-17 -88 a17 17 0 0 1 34 0 l3 26 q-6 4 -10 -2 l-2 -18 q-12 5 -26 0 l-2 18 q-4 6 -10 2 z" fill="' + hair + '"/>';
    } else {
      b += '<path d="M-17 -90 a17 17 0 0 1 34 0 q-9 -9 -17 -8 q-9 0 -17 8 z" fill="' + hair + '"/>';
    }
    b += '<circle cx="-6" cy="' + (hy - 1) + '" r="2" fill="' + INK + '"/><circle cx="6" cy="' + (hy - 1) + '" r="2" fill="' + INK + '"/>';
    b += '<path d="M-5 ' + (hy + 7) + ' q5 4 10 0" fill="none" stroke="' + INK + '" stroke-width="2" stroke-linecap="round"/>';

    /* 모자 */
    if (o.hat === 'straw') {
      b += '<ellipse cx="0" cy="' + (hy - 13) + '" rx="34" ry="8" fill="#E8C98A" stroke="' + INK + '" stroke-width="2.6"/>';
      b += '<path d="M-16 ' + (hy - 13) + ' a16 13 0 0 1 32 0 z" fill="#F0D69C" stroke="' + INK + '" stroke-width="2.6"/>';
      b += '<path d="M-16 ' + (hy - 15) + ' h32" stroke="#C96D5A" stroke-width="4"/>';
    } else if (o.hat === 'cap') {
      b += '<path d="M-16 ' + (hy - 12) + ' a16 14 0 0 1 32 0 z" fill="' + (o.hatColor || '#C96D5A') + '" stroke="' + INK + '" stroke-width="2.6"/>';
      b += '<path d="M13 ' + (hy - 12) + ' h13 q3 4 -2 5 h-11 z" fill="' + (o.hatColor || '#C96D5A') + '" stroke="' + INK + '" stroke-width="2.4"/>';
    } else if (o.hat === 'sun') {
      b += '<ellipse cx="0" cy="' + (hy - 11) + '" rx="38" ry="10" fill="#F5E3B8" stroke="' + INK + '" stroke-width="2.6"/>';
      b += '<path d="M-17 ' + (hy - 11) + ' a17 12 0 0 1 34 0 z" fill="#F5E3B8" stroke="' + INK + '" stroke-width="2.6"/>';
      b += '<path d="M-17 ' + (hy - 13) + ' h34" stroke="' + (o.bandColor || '#7FA8C9') + '" stroke-width="4.5"/>';
    }
    b += '</g>';
    return b;
  }

  /* ───────── 해변 소품 ───────── */
  function parasol(x, y, r, c1, c2, mode) {
    var out = '<g>';
    out += '<rect x="' + (x - 3) + '" y="' + y + '" width="6" height="' + (r * 1.5) + '" fill="#B58455" stroke="' + INK + '" stroke-width="2"/>';
    out += '<path d="M' + (x - r) + ' ' + y + ' a' + r + ' ' + r + ' 0 0 1 ' + (2 * r) + ' 0 z" fill="' + c1 + '" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>';
    if (mode === 'stripe') {
      for (var i = 0; i < 8; i += 2) {
        var a1 = Math.PI + i * Math.PI / 8, a2 = Math.PI + (i + 1) * Math.PI / 8;
        out += '<path d="M' + x + ' ' + y +
          ' L' + r1(x + r * Math.cos(a1)) + ' ' + r1(y + r * Math.sin(a1)) +
          ' A' + r + ' ' + r + ' 0 0 1 ' + r1(x + r * Math.cos(a2)) + ' ' + r1(y + r * Math.sin(a2)) +
          ' Z" fill="' + c2 + '"/>';
      }
      out += '<path d="M' + (x - r) + ' ' + y + ' a' + r + ' ' + r + ' 0 0 1 ' + (2 * r) + ' 0" fill="none" stroke="' + INK + '" stroke-width="3"/>';
    } else if (mode === 'dot') {
      out += '<circle cx="' + (x - 20) + '" cy="' + (y - r * 0.55) + '" r="6" fill="' + c2 + '"/>';
      out += '<circle cx="' + (x + 16) + '" cy="' + (y - r * 0.6) + '" r="6" fill="' + c2 + '"/>';
      out += '<circle cx="' + (x + 40) + '" cy="' + (y - r * 0.3) + '" r="5" fill="' + c2 + '"/>';
      out += '<circle cx="' + (x - 44) + '" cy="' + (y - r * 0.3) + '" r="5" fill="' + c2 + '"/>';
    }
    out += '<path d="M' + (x - r) + ' ' + y + ' q' + (r * 0.25) + ' 8 ' + (r * 0.5) + ' 0 q' + (r * 0.25) + ' 8 ' + (r * 0.5) + ' 0 q' + (r * 0.25) + ' 8 ' + (r * 0.5) + ' 0 q' + (r * 0.25) + ' 8 ' + (r * 0.5) + ' 0" fill="' + c1 + '" stroke="' + INK + '" stroke-width="2.6"/>';
    out += '</g>';
    return out;
  }

  function towel(x, y, w, h, c1, c2) {
    return '<g transform="rotate(-4 ' + x + ' ' + y + ')">' +
      '<rect x="' + (x - w / 2) + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="6" fill="' + c1 + '" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<rect x="' + (x - w / 2 + 8) + '" y="' + (y + 8) + '" width="' + (w - 16) + '" height="' + (h - 16) + '" rx="4" fill="none" stroke="' + c2 + '" stroke-width="3" stroke-dasharray="9 7"/></g>';
  }

  function boat(x, y, sail, sailPlain) {
    var out = '<g transform="translate(' + x + ' ' + y + ')">';
    out += '<path d="M-46 0 q46 18 92 0 q-8 16 -46 16 q-38 0 -46 -16 z" fill="#C4703F" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>';
    out += '<path d="M0 -6 L0 -78" stroke="' + INK + '" stroke-width="3.4"/>';
    out += '<path d="M4 -72 L40 -14 L4 -14 Z" fill="' + sail + '" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>';
    out += '<path d="M-4 -66 L-34 -14 L-4 -14 Z" fill="' + sail + '" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>';
    if (!sailPlain) {
      out += '<path d="M10 -58 L24 -30 M4 -46 L14 -24" stroke="#E8896B" stroke-width="7" opacity=".95"/>';
      out += '<path d="M-10 -50 L-20 -26 M-16 -62 L-28 -34" stroke="#E8896B" stroke-width="6" opacity=".95"/>';
    }
    out += '<path d="M0 -78 l16 6 -16 6 z" fill="#E8B24A" stroke="' + INK + '" stroke-width="2.2"/>';
    out += '</g>';
    return out;
  }

  function dolphin(x, y, s) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
      '<path d="M-40 6 q14 -34 42 -34 q22 0 30 14 q10 -2 14 -10 q2 12 -8 18 q2 10 -10 16 q-30 12 -68 -4 z" fill="#78B7C9" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M-6 -26 q6 -14 16 -16 q-2 12 -6 18 z" fill="#78B7C9" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<circle cx="16" cy="-14" r="2.6" fill="' + INK + '"/>' +
      '<path d="M-38 4 q-10 -8 -2 -18 q6 6 8 16 z" fill="#78B7C9" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<path d="M-66 -2 q-10 -12 -2 -26 M-58 8 q-14 -4 -14 -16" stroke="#BFE7EF" stroke-width="4" stroke-linecap="round" fill="none"/></g>';
  }

  function crab(x, y, s) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
      '<ellipse cx="0" cy="0" rx="20" ry="14" fill="#E0705A" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M-16 4 L-28 12 M16 4 L28 12 M-14 -8 L-26 -14 M14 -8 L26 -14" stroke="' + INK + '" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M-18 -10 q-10 -8 -14 2 q8 4 14 -2" fill="#E0705A" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M18 -10 q10 -8 14 2 q-8 4 -14 -2" fill="#E0705A" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<circle cx="-7" cy="-6" r="2.4" fill="' + INK + '"/><circle cx="7" cy="-6" r="2.4" fill="' + INK + '"/></g>';
  }

  function starfish(x, y, s, color) {
    var p = '';
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var rr = i % 2 ? 9 : 22;
      p += (i ? 'L' : 'M') + r1(Math.cos(a) * rr) + ' ' + r1(Math.sin(a) * rr);
    }
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><path d="' + p + 'Z" fill="' + (color || '#EF9A6E') + '" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/></g>';
  }

  function shell(x, y, s, color) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
      '<path d="M-14 2 a14 14 0 0 1 28 0 q-14 8 -28 0 z" fill="' + (color || '#F7DFC4') + '" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<path d="M-8 1 L0 -8 M0 1 L0 -10 M8 1 L0 -8" stroke="' + INK + '" stroke-width="1.6" opacity=".6"/></g>';
  }

  function dog(x, y, s, collar) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
      '<ellipse cx="2" cy="1" rx="30" ry="6" fill="#000" opacity=".10"/>' +
      '<path d="M22 -40 q14 -6 12 -22" fill="none" stroke="' + INK + '" stroke-width="4" stroke-linecap="round"/>' +
      '<rect x="-14" y="-44" width="42" height="28" rx="13" fill="#E9C49B" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M-8 -18 v14 M4 -18 v14 M18 -18 v14" stroke="' + INK + '" stroke-width="4.5" stroke-linecap="round"/>' +
      '<path d="M-8 -4 h-6 M4 -4 h-6 M18 -4 h-6" stroke="' + INK + '" stroke-width="4.5" stroke-linecap="round"/>' +
      '<path d="M-12 -30 h18" stroke="' + (collar || '#C96D5A') + '" stroke-width="7" stroke-linecap="round"/>' +
      '<circle cx="-14" cy="-48" r="14" fill="#E9C49B" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M-24 -56 q-4 -14 6 -14 q4 8 2 14 z" fill="#D3A578" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<ellipse cx="-26" cy="-44" rx="8" ry="6" fill="#F0D6B4" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<circle cx="-14" cy="-51" r="2.4" fill="' + INK + '"/>' +
      '<path d="M-30 -44 q-3 4 1 6" fill="none" stroke="' + INK + '" stroke-width="2" stroke-linecap="round"/>' +
      '</g>';
  }

  /* ═════════════ 1라운드 · 여름 해변 ═════════════ */
  function drawBeach(v) {
    var s = '';
    s += '<defs>' +
      '<linearGradient id="bSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF1D6"/><stop offset=".6" stop-color="#DDF0EE"/><stop offset="1" stop-color="#C3E5E7"/></linearGradient>' +
      '<linearGradient id="bSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#84C7CB"/><stop offset="1" stop-color="#58A2AE"/></linearGradient>' +
      '<linearGradient id="bSand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F8E6C2"/><stop offset="1" stop-color="#E7C996"/></linearGradient>' +
      '</defs>';
    s += '<rect width="1200" height="750" fill="url(#bSky)"/>';

    /* 하늘 */
    s += sun(112, 116, 54, '#F6C560');
    s += cloud(302, 92, 1.15);
    s += cloud(556, 56, 0.82);
    s += cloud(884, 110, 1.22);
    s += cloud(1086, 58, 0.78);
    if (!has(v, 'a1')) s += cloud(706, 170, 0.5);

    s += gull(424, 208, 1);
    s += gull(516, 184, 0.85, true);
    s += gull(1092, 236, 0.95);
    if (has(v, 'a2')) s += gull(972, 198, 1.05, true);

    /* 연 */
    s += '<g transform="translate(262 232)">' +
      '<path d="M0 -34 L26 0 L0 30 L-26 0 Z" fill="#EFA06E" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M0 -34 L0 30 M-26 0 L26 0" stroke="' + INK + '" stroke-width="2.2" opacity=".55"/>' +
      '<path d="M0 30 q-14 16 2 26 q14 10 2 26" fill="none" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<path d="M2 56 l14 -4 M4 78 l12 -6" stroke="#7FA8C9" stroke-width="3"/></g>';

    /* 먼 섬 · 등대 */
    s += '<path d="M1000 322 q34 -34 74 -30 q26 4 42 30 z" fill="#A9C4A6" stroke="' + INK + '" stroke-width="2.6"/>';
    s += '<g transform="translate(1052 292)"><path d="M-8 0 h16 l-4 -34 h-8 z" fill="#F6EFE0" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<path d="M-6 -22 h12" stroke="#D9735C" stroke-width="7"/>' +
      '<rect x="-7" y="-42" width="14" height="10" rx="2" fill="#F2C866" stroke="' + INK + '" stroke-width="2.2"/></g>';

    /* 바다 */
    s += '<rect x="0" y="322" width="1200" height="152" fill="url(#bSea)"/>';
    s += '<path d="M0 322 H1200" stroke="' + INK + '" stroke-width="2.4" opacity=".35"/>';
    var wv = [[60, 356], [180, 380], [430, 350], [560, 392], [700, 342], [860, 372], [1010, 356], [1140, 388]];
    wv.forEach(function (p) {
      s += '<path d="M' + p[0] + ' ' + p[1] + ' q16 -7 32 0 q16 7 32 0" fill="none" stroke="#CDEBEF" stroke-width="4" stroke-linecap="round" opacity=".8"/>';
    });

    s += boat(300, 396, '#F2F0E6', has(v, 'a3'));
    s += boat(724, 372, '#F2F0E6', false);

    /* 부표 */
    s += '<g transform="translate(892 428)"><circle cx="0" cy="0" r="11" fill="#E0705A" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<path d="M-11 -2 h22" stroke="#FFFDF6" stroke-width="5"/><circle cx="0" cy="0" r="11" fill="none" stroke="' + INK + '" stroke-width="2.2"/></g>';

    /* 돌고래 */
    s += dolphin(648, 408, 0.95);

    /* 수영하는 사람 */
    s += '<g transform="translate(500 446)">' +
      '<path d="M-46 8 q10 -8 22 0 q12 8 24 0" fill="none" stroke="#CDEBEF" stroke-width="4" stroke-linecap="round"/>' +
      '<circle cx="0" cy="0" r="14" fill="#F3CBA6" stroke="' + INK + '" stroke-width="2.8"/>' +
      '<path d="M-14 0 a14 14 0 0 1 28 0 q-14 -7 -28 0 z" fill="' + (has(v, 'a5') ? '#F2C866' : '#D9573F') + '" stroke="' + INK + '" stroke-width="2.8"/>' +
      '<path d="M-6 1 q3 3 6 0 q3 3 6 0" fill="none" stroke="' + INK + '" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M14 6 q16 10 30 2 M-14 6 q-16 10 -30 2" fill="none" stroke="#F3CBA6" stroke-width="6" stroke-linecap="round"/></g>';

    /* 모래사장 */
    s += '<path d="M0 470 q120 -16 240 -6 q140 12 280 2 q140 -10 280 4 q160 8 400 -6 V750 H0 Z" fill="url(#bSand)"/>';
    s += '<path d="M0 470 q120 -16 240 -6 q140 12 280 2 q140 -10 280 4 q160 8 400 -6" fill="none" stroke="#FFFFFF" stroke-width="7" opacity=".8"/>';
    s += '<path d="M0 478 q120 -16 240 -6 q140 12 280 2 q140 -10 280 4 q160 8 400 -6" fill="none" stroke="#8FCED2" stroke-width="3" opacity=".7"/>';

    /* 모래 질감 */
    var dots = [[120, 520], [220, 560], [340, 545], [470, 700], [610, 620], [760, 560], [900, 610], [1010, 700], [1120, 660], [520, 640]];
    dots.forEach(function (d) {
      s += '<ellipse cx="' + d[0] + '" cy="' + d[1] + '" rx="7" ry="3" fill="#D9B983" opacity=".55"/>';
    });

    /* 인명구조대 */
    s += '<g transform="translate(76 566)">' +
      '<path d="M-30 0 L-14 -86 M30 0 L14 -86" stroke="#C9A06A" stroke-width="7" stroke-linecap="round"/>' +
      '<path d="M-26 0 h52" stroke="' + INK + '" stroke-width="3" opacity=".3"/>' +
      '<rect x="-30" y="-90" width="60" height="12" rx="4" fill="#E8C48D" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<rect x="-22" y="-124" width="44" height="12" rx="4" fill="#E8C48D" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M-22 -90 L-22 -124 M22 -90 L22 -124" stroke="#C9A06A" stroke-width="5"/>' +
      '<path d="M44 -96 L44 -206" stroke="' + INK + '" stroke-width="3.4"/>' +
      '<path d="M44 -204 q30 4 34 22 q-26 4 -34 -6 z" fill="#D9573F" stroke="' + INK + '" stroke-width="2.6"/></g>';
    s += person({ x: 92, y: 500, s: 0.78, legs: 'sit', shirt: '#F2C866', pants: '#5F8C9B', skin: '#DBA57C', hat: 'cap', hatColor: '#D9573F', arms: 'hold' });

    /* 파라솔 5개 */
    s += parasol(300, 502, 66, '#F6C7C0', '#FFFDF6', 'stripe');
    s += parasol(616, 494, 70, '#8FCBD0', '#FFFDF6', 'dot');
    s += parasol(922, 512, 62, '#F4D28A', '#F7A97F', 'stripe');
    s += parasol(1064, 496, 54, '#C7B4E4', '#FFFDF6', 'stripe');
    s += parasol(472, 588, 44, '#A6CFA6', '#FFFDF6', 'stripe');

    s += towel(300, 566, 126, 62, '#F7D9C4', '#D9735C');
    s += towel(616, 570, 130, 64, '#CBDDF0', '#6E93BF');
    s += towel(922, 580, 120, 58, '#EFE0F7', '#9C7BBF');
    s += towel(1064, 558, 100, 50, '#F6E2B4', '#C99A3E');

    /* 모래성 + 깃발 */
    s += '<g transform="translate(404 612)">' +
      '<path d="M-56 0 h112 l-8 -34 h-96 z" fill="#EBCB96" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M-34 -34 v-22 h22 v22 z" fill="#F3DCAE" stroke="' + INK + '" stroke-width="2.8"/>' +
      '<path d="M12 -34 v-30 h26 v30 z" fill="#F3DCAE" stroke="' + INK + '" stroke-width="2.8"/>' +
      '<path d="M-56 0 q14 6 28 0 q14 6 28 0 q14 6 28 0 q14 6 28 0" fill="none" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<path d="M-18 -56 v-30" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M-18 -86 q18 2 24 12 q-18 6 -24 0 z" fill="#D9573F" stroke="' + INK + '" stroke-width="2.2"/>' +
      (has(v, 'a4') ? '' :
        '<path d="M30 -64 v-26" stroke="' + INK + '" stroke-width="2.6"/>' +
        '<path d="M30 -90 q16 2 22 11 q-16 6 -22 0 z" fill="#6E93BF" stroke="' + INK + '" stroke-width="2.2"/>') +
      '</g>';

    /* 양동이 · 삽 */
    s += '<g transform="translate(226 650)">' +
      '<path d="M-16 0 h32 l-4 24 h-24 z" fill="#E98F76" stroke="' + INK + '" stroke-width="2.8" stroke-linejoin="round"/>' +
      '<path d="M-16 0 q16 -18 32 0" fill="none" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M30 2 L14 -16" stroke="#B58455" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M30 2 l10 4 l-4 -10 z" fill="#C9D3DA" stroke="' + INK + '" stroke-width="2"/></g>';

    /* 사람들 — 왼쪽 (개 산책하는 아이) */
    s += person({ x: 118, y: 722, s: 0.84, shirt: '#F2C866', pants: '#7B6BA8', arms: 'point', flip: true });
    s += '<path d="M138 696 q40 8 62 10" fill="none" stroke="' + (has(v, 'a6') ? '#6E93BF' : '#D9573F') + '" stroke-width="3.4" stroke-linecap="round"/>';
    s += dog(246, 716, 0.92, has(v, 'a6') ? '#6E93BF' : '#D9573F');

    /* 아이스크림 카트 */
    s += '<g transform="translate(190 668)">' +
      '<path d="M58 -28 h26" stroke="' + INK + '" stroke-width="5" stroke-linecap="round"/>' +
      '<rect x="-58" y="-34" width="116" height="44" rx="9" fill="#FBF3E2" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M-58 -34 h116" stroke="#EBD9BE" stroke-width="3"/>' +
      '<circle cx="-38" cy="12" r="13" fill="#F6E2B4" stroke="' + INK + '" stroke-width="3"/>' +
      '<circle cx="-38" cy="12" r="4" fill="#C9A06A"/>' +
      '<circle cx="38" cy="12" r="13" fill="#F6E2B4" stroke="' + INK + '" stroke-width="3"/>' +
      '<circle cx="38" cy="12" r="4" fill="#C9A06A"/>' +
      '<path d="M-40 -58 v24 M-14 -58 v24 M12 -58 v24 M38 -58 v24" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M-64 -58 h128 l-8 8 q-6 6 -12 0 q-6 6 -12 0 q-6 6 -12 0 q-6 6 -12 0 q-6 6 -12 0 q-6 6 -12 0 q-6 6 -12 0 q-6 6 -12 0 z" fill="#F6C7C0" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M-56 -58 h112 l-6 -14 h-100 z" fill="#F6C7C0" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M-30 -72 v14 M-6 -72 v14 M18 -72 v14" stroke="#FFFFFF" stroke-width="7"/>' +
      '<circle cx="0" cy="-16" r="13" fill="#F7E3C4" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M0 -29 q10 -8 12 -18 q-14 2 -12 18" fill="#F6C7C0" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<path d="M-14 -88 v-40" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M-14 -128 q26 2 32 12 q-26 6 -32 0 z" fill="' + (has(v, 'a7') ? '#5FA8AE' : '#D9573F') + '" stroke="' + INK + '" stroke-width="2.4"/>' +
      '</g>';

    /* 모래성 옆 여자아이 */
    s += person({ x: 348, y: 668, s: 0.72, legs: 'kneel', shirt: '#F7A97F', pants: '#7B6BA8', hairStyle: 'long', hair: '#3E342C', arms: 'hold', skin: '#F3CBA6' });

    /* 아빠 어깨에 아이 */
    s += person({ x: 704, y: 640, s: 1.02, shirt: '#7FA8C9', pants: '#4F6F8C', arms: 'up', skin: '#DBA57C' });
    s += person({ x: 704, y: 578, s: 0.5, shirt: '#F2C866', pants: '#E98F76', arms: 'up', skin: '#F3CBA6' });

    /* 공놀이하는 아이 둘 */
    s += person({ x: 528, y: 706, s: 0.68, shirt: '#A6CFA6', pants: '#6E93BF', arms: 'point', flip: true });
    s += person({ x: 596, y: 700, s: 0.66, shirt: '#C7B4E4', pants: '#7B6BA8', arms: 'up' });
    s += '<circle cx="562" cy="650" r="12" fill="#F6E2B4" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M552 646 q10 -6 20 0 M552 654 q10 6 20 0" stroke="#D9735C" stroke-width="2.4" fill="none"/>';

    /* 독서하는 아주머니 */
    s += towel(1002, 622, 108, 58, '#EFE0F7', '#9C7BBF');
    s += person({ x: 1002, y: 660, s: 0.9, legs: 'sit', shirt: '#F6C7C0', pants: '#8A7B6A', hat: 'sun', bandColor: '#7FA8C9', arms: 'hold', skin: '#F3CBA6', flip: true });
    s += '<g transform="translate(1002 600)"><path d="M-22 0 q22 -14 44 0 q-4 12 -22 12 q-18 0 -22 -12 z" fill="#FFFDF6" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<path d="M0 -8 v20" stroke="' + INK + '" stroke-width="2"/></g>';

    /* 아이스크림 든 남자아이 */
    s += person({ x: 1092, y: 700, s: 0.7, shirt: '#F2C866', pants: '#6E93BF', arms: 'point' });
    if (has(v, 'a8')) {
      s += '<g transform="translate(1124 632)"><rect x="-8" y="-24" width="16" height="26" rx="7" fill="#E9AFA0" stroke="' + INK + '" stroke-width="2.4"/>' +
        '<rect x="-3" y="2" width="6" height="16" rx="3" fill="#D8BC93" stroke="' + INK + '" stroke-width="2"/></g>';
    } else {
      s += '<g transform="translate(1124 632)"><path d="M-9 4 L0 24 L9 4 Z" fill="#E4B77A" stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<circle cx="0" cy="-4" r="11" fill="#F6C7C0" stroke="' + INK + '" stroke-width="2.4"/><circle cx="-3" cy="-7" r="2" fill="#E98F76"/></g>';
    }

    /* 할머니 */
    s += person({ x: 836, y: 716, s: 0.78, shirt: '#C7B4E4', pants: '#8A7B6A', hair: '#D8D2C6', hairStyle: 'long', arms: 'back', skin: '#E5BC97' });
    s += '<path d="M860 690 h34 l-4 26 h-26 z" fill="#EFD9B4" stroke="' + INK + '" stroke-width="2.4"/>';

    /* 비치볼 */
    s += '<g transform="translate(1044 722)"><circle cx="0" cy="0" r="17" fill="#FFFDF6" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M0 -17 a17 17 0 0 1 15 9 l-15 8 z" fill="#E98F76"/><path d="M0 17 a17 17 0 0 1 -15 -9 l15 -8 z" fill="#7FA8C9"/>' +
      '<path d="M-15 -8 a17 17 0 0 1 15 -9 v17 z" fill="#F2C866"/><circle cx="0" cy="0" r="17" fill="none" stroke="' + INK + '" stroke-width="2.6"/></g>';

    /* 게 · 조개 · 불가사리 */
    s += crab(884, 724, 0.85);
    s += shell(778, 734, 1.1);
    s += shell(614, 730, 0.9, '#F2D6E0');
    s += starfish(64, 700, 1, '#EF9A6E');
    s += starfish(470, 726, 0.8, '#C7B4E4');

    /* 서프보드 거치대 */
    s += '<g transform="translate(1168 676)">' +
      '<path d="M-40 0 h80" stroke="' + INK + '" stroke-width="3" opacity=".25"/>' +
      '<g transform="rotate(-8 -12 0)"><rect x="-26" y="-118" width="24" height="120" rx="12" fill="#8FCBD0" stroke="' + INK + '" stroke-width="3"/>' +
      (has(v, 'a9') ? '' : '<path d="M-26 -40 h24 M-26 -70 h24 M-26 -96 h24" stroke="#FFFDF6" stroke-width="6"/>') + '</g>' +
      '<g transform="rotate(7 14 0)"><rect x="4" y="-104" width="22" height="106" rx="11" fill="#F7A97F" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M4 -50 h22" stroke="#FFFDF6" stroke-width="5"/></g></g>';

    /* 컬러 박스 · 샌들 */
    s += '<g transform="translate(560 596)"><rect x="-26" y="-22" width="52" height="24" rx="5" fill="#8FCBD0" stroke="' + INK + '" stroke-width="2.8"/>' +
      '<rect x="-26" y="-30" width="52" height="10" rx="4" fill="#EAF6F7" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M-8 -22 v22" stroke="' + INK + '" stroke-width="2" opacity=".4"/></g>';
    s += '<g transform="translate(700 730)"><path d="M-20 0 q4 -12 14 -10 q10 2 10 10 z" fill="#7FA8C9" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<path d="M-2 -10 q2 -8 10 -8 q8 0 8 8 z" fill="#7FA8C9" stroke="' + INK + '" stroke-width="2.4"/></g>';

    /* 발자국 */
    var fp = [[150, 600], [176, 622], [202, 644], [228, 666]];
    fp.forEach(function (p, i) {
      s += '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="7" ry="4" fill="#DDBF8E" opacity=".8" transform="rotate(' + (i % 2 ? 24 : -24) + ' ' + p[0] + ' ' + p[1] + ')"/>';
    });

    return s;
  }

  FD.h = { sun: sun, cloud: cloud, gull: gull, moon: moon, star: star, pine: pine, roundTree: roundTree,
    person: person, parasol: parasol, towel: towel, boat: boat, dolphin: dolphin, crab: crab,
    starfish: starfish, shell: shell, dog: dog };

  FD.scenes.push({
    id: 'beach',
    name: '여름 해변',
    sub: '사람 · 파라솔 · 모래성 · 배',
    draw: drawBeach,
    sky: '#DDF0EE',
    spots: [
      { id: 'a1', x: 706, y: 170, r: 58, name: '하늘의 작은 구름', desc: '하늘 오른쪽에 떠 있던 작은 구름 한 개가 사라졌어요.' },
      { id: 'a2', x: 972, y: 198, r: 48, name: '갈매기 한 마리', desc: '갈매기가 한 마리 더 생겼어요.' },
      { id: 'a3', x: 300, y: 372, r: 52, name: '요트의 돛', desc: '왼쪽 요트 돛에 있던 흰 줄무늬가 없어졌어요.' },
      { id: 'a4', x: 440, y: 580, r: 46, name: '모래성 깃발', desc: '모래성 오른쪽 탑의 깃발이 사라졌어요.' },
      { id: 'a5', x: 500, y: 444, r: 40, name: '수영모', desc: '수영하는 사람의 수영모 색이 빨강에서 노랑으로 바뀌었어요.' },
      { id: 'a6', x: 209, y: 694, r: 42, name: '개 목줄', desc: '강아지 목줄이 빨강에서 파랑으로 바뀌었어요.' },
      { id: 'a7', x: 240, y: 604, r: 40, name: '카트 깃발', desc: '아이스크림 카트의 깃발이 빨강에서 청록으로 바뀌었어요.' },
      { id: 'a8', x: 1124, y: 640, r: 42, name: '아이스크림', desc: '아이가 든 아이스크림이 콘에서 막대로 바뀌었어요.' },
      { id: 'a9', x: 1152, y: 560, r: 48, name: '서프보드', desc: '서프보드에 있던 흰 줄무늬가 사라졌어요.' }
    ]
  });
})();

/* ═════════════ 2라운드 · 밤 시장 ═════════════ */
(function () {
  'use strict';
  var INK = '#4A4238';
  var FD = window.FD;
  var person = FD.h.person;
  function has(v, id) { return !!(v && v[id]); }
  function r1(n) { return Math.round(n * 10) / 10; }

  function lantern(x, y, color, s) {
    s = s || 1;
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
      '<path d="M0 -14 v10" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<ellipse cx="0" cy="10" rx="17" ry="19" fill="' + color + '" stroke="' + INK + '" stroke-width="2.8"/>' +
      '<path d="M-15 4 q15 6 30 0 M-16 16 q16 6 32 0" fill="none" stroke="#FFF8E8" stroke-width="2" opacity=".55"/>' +
      '<rect x="-7" y="-6" width="14" height="5" rx="2" fill="#F2C866" stroke="' + INK + '" stroke-width="1.8"/>' +
      '<rect x="-6" y="28" width="12" height="6" rx="2" fill="#F2C866" stroke="' + INK + '" stroke-width="1.8"/>' +
      '<path d="M0 34 v6" stroke="' + INK + '" stroke-width="2.2"/></g>';
  }

  function steam(x, y, s) {
    s = s || 1;
    return '<path d="M' + (x - 20) + ' ' + y + ' q-8 -18 2 -26 q10 -8 2 -22 M' + x + ' ' + (y + 4) + ' q-8 -18 2 -26 q10 -8 2 -22 M' + (x + 20) + ' ' + y + ' q-8 -18 2 -26 q10 -8 2 -22"' +
      ' transform="scale(' + s + ')" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity=".35"/>';
  }

  function awning(x1, x2, y, c1, c2) {
    var w = x2 - x1, n = Math.max(4, Math.round(w / 34));
    var out = '<path d="M' + x1 + ' ' + y + ' h' + w + ' l-6 26 h-' + (w - 12) + ' z" fill="' + c1 + '" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>';
    for (var i = 0; i < n; i += 2) {
      var sx = x1 + (w / n) * i;
      out += '<path d="M' + r1(sx) + ' ' + y + ' h' + r1(w / n) + ' l-3 26 h-' + r1(w / n - 6) + ' z" fill="' + c2 + '" opacity=".92"/>';
    }
    out += '<path d="M' + x1 + ' ' + y + ' h' + w + ' l-6 26 h-' + (w - 12) + ' z" fill="none" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>';
    out += '<path d="M' + r1(x1 + 8) + ' ' + (y + 27) + ' q' + r1(w / n / 2) + ' 10 ' + r1(w / n) + ' 0 q' + r1(w / n / 2) + ' 10 ' + r1(w / n) + ' 0 q' + r1(w / n / 2) + ' 10 ' + r1(w / n) + ' 0 q' + r1(w / n / 2) + ' 10 ' + r1(w / n) + ' 0 q' + r1(w / n / 2) + ' 10 ' + r1(w / n) + ' 0 q' + r1(w / n / 2) + ' 10 ' + r1(w / n) + ' 0" fill="' + c1 + '" stroke="' + INK + '" stroke-width="2.6"/>';
    return out;
  }

  function signBoard(x, y, w, h, fill, text, txtColor) {
    return '<g><rect x="' + (x - w / 2) + '" y="' + (y - h / 2) + '" width="' + w + '" height="' + h + '" rx="7" fill="' + fill + '" stroke="' + INK + '" stroke-width="3"/>' +
      '<text x="' + x + '" y="' + (y + 8) + '" text-anchor="middle" font-family="Pretendard Variable, Apple SD Gothic Neo, sans-serif" font-size="24" font-weight="700" fill="' + (txtColor || '#3B3226') + '">' + text + '</text></g>';
  }

  function drawMarket(v) {
    var s = '';
    s += '<defs>' +
      '<linearGradient id="mSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1F2742"/><stop offset=".55" stop-color="#3B3F63"/><stop offset="1" stop-color="#6E5580"/></linearGradient>' +
      '<linearGradient id="mGlow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8A6A7E" stop-opacity="0"/><stop offset="1" stop-color="#E9B27A" stop-opacity=".35"/></linearGradient>' +
      '<linearGradient id="mGround" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#565A78"/><stop offset="1" stop-color="#3E4159"/></linearGradient>' +
      '</defs>';
    s += '<rect width="1200" height="750" fill="url(#mSky)"/>';
    s += '<rect x="0" y="300" width="1200" height="220" fill="url(#mGlow)"/>';

    /* 별 */
    var st = [[90, 60], [180, 110], [270, 55], [360, 130], [470, 70], [560, 40], [650, 120], [760, 66], [860, 30], [940, 120], [1090, 80], [1150, 160], [520, 180], [330, 200]];
    st.forEach(function (p, i) {
      s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (i % 4 === 0 ? 2.6 : 1.9) + '" fill="#FFF3C4" opacity="' + (i % 3 === 0 ? 0.9 : 0.65) + '"/>';
    });
    if (!has(v, 'b1')) s += '<circle cx="940" cy="70" r="3.4" fill="#FFF3C4"/>';
    s += '<circle cx="872" cy="44" r="2.4" fill="#FFF3C4" opacity=".8"/>';
    s += '<circle cx="1080" cy="34" r="2.2" fill="#FFF3C4" opacity=".7"/>';

    /* 달 */
    s += '<circle cx="1006" cy="112" r="46" fill="#FFF4CF" stroke="' + INK + '" stroke-width="3"/>';
    s += '<circle cx="988" cy="100" r="8" fill="#F0DFA9"/><circle cx="1018" cy="124" r="6" fill="#F0DFA9"/><circle cx="1006" cy="86" r="4.5" fill="#F0DFA9"/>';

    /* 멀리 건물 */
    var bld = [[0, 360, 120, 160], [120, 400, 90, 120], [210, 330, 100, 190], [310, 390, 80, 130],
    [390, 350, 110, 170], [500, 400, 95, 120], [595, 330, 105, 190], [700, 385, 85, 135],
    [785, 355, 100, 165], [885, 400, 90, 120], [975, 340, 110, 180], [1085, 390, 115, 130]];
    bld.forEach(function (b) {
      s += '<rect x="' + b[0] + '" y="' + (520 - b[3]) + '" width="' + b[2] + '" height="' + b[3] + '" fill="#2E3352" stroke="#1E2238" stroke-width="2"/>';
      for (var wy = 520 - b[3] + 18; wy < 505; wy += 30) {
        for (var wx = b[0] + 12; wx < b[0] + b[2] - 14; wx += 26) {
          if ((wx + wy) % 7 < 4) s += '<rect x="' + wx + '" y="' + wy + '" width="12" height="14" rx="2" fill="#F2C866" opacity=".55"/>';
        }
      }
    });

    /* 줄 조명 */
    s += '<path d="M-10 210 q300 70 610 40 q300 -30 610 16" fill="none" stroke="#1E2238" stroke-width="2.6"/>';
    s += '<path d="M-10 246 q300 70 610 40 q300 -30 610 16" fill="none" stroke="#1E2238" stroke-width="2.6"/>';
    var lg = [[70, 228, '#D9573F'], [200, 258, '#F2C866'], [330, 276, '#E8896B'], [460, 282, '#A6CFA6'],
    [590, 274, has(v, 'b7') ? '#E9AFC8' : '#F2C866'], [720, 256, '#7FA8C9'], [850, 240, '#D9573F'],
    [980, 232, '#F2C866'], [1110, 234, '#A6CFA6']];
    lg.forEach(function (l) { s += lantern(l[0], l[1], l[2], 0.92); });

    /* 땅 */
    s += '<rect x="0" y="516" width="1200" height="234" fill="url(#mGround)"/>';
    s += '<path d="M0 516 H1200" stroke="#8A7E9C" stroke-width="3" opacity=".5"/>';
    for (var i = 0; i < 12; i++) {
      s += '<ellipse cx="' + (60 + i * 100) + '" cy="' + (700 + (i % 3) * 22) + '" rx="34" ry="7" fill="#8C8AA8" opacity=".13"/>';
    }

    /* ── 포장마차 1 · 붕어빵 ── */
    s += person({ x: 210, y: 646, s: 0.9, shirt: '#D9573F', pants: '#3E4159', arms: 'wave', skin: '#E8B98F', hat: 'cap', hatColor: '#F6E2B4' });
    s += '<g transform="translate(0 0)">' +
      '<rect x="96" y="604" width="228" height="64" rx="7" fill="#7A5638" stroke="' + INK + '" stroke-width="3"/>' +
      '<rect x="96" y="590" width="228" height="16" rx="5" fill="#A9805C" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M96 590 v-86 M324 590 v-86" stroke="#6B4E36" stroke-width="7"/>' +
      '</g>';
    s += awning(90, 330, 476, '#D9573F', '#FFF6E4');
    s += signBoard(210, 522, 148, 40, has(v, 'b3') ? '#7FA8C9' : '#F2C866', '붕어빵', '#3B3226');
    s += '<g transform="translate(150 586)"><ellipse cx="0" cy="0" rx="34" ry="12" fill="#4F3A2A"/>' +
      '<path d="M-26 -2 q10 -8 20 0 q10 8 20 0 q10 -8 20 0" fill="#E4B77A" stroke="' + INK + '" stroke-width="2.4"/></g>';
    s += '<g transform="translate(258 576)"><path d="M-4 0 q10 -6 8 -18 q-12 0 -8 18" fill="none" stroke="#FFF6E4" stroke-width="4" opacity=".5"/></g>';

    /* ── 포장마차 2 · 어묵 ── */
    s += person({ x: 470, y: 652, s: 0.88, shirt: '#8FCBD0', pants: '#3E4159', arms: 'hold', skin: '#D9A87E' });
    s += '<g>' +
      '<rect x="356" y="596" width="232" height="66" rx="7" fill="#6E5A7A" stroke="' + INK + '" stroke-width="3"/>' +
      '<rect x="356" y="584" width="232" height="14" rx="5" fill="#9C86A8" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M356 584 v-88 M588 584 v-88" stroke="#5A4A66" stroke-width="7"/>' +
      '</g>';
    s += awning(350, 594, 468, '#F6E2B4', '#5FA8AE');
    s += signBoard(470, 514, 118, 38, '#FFF6E4', '어묵', '#3B3226');
    /* 어묵 냄비 + 꼬치 */
    s += '<g transform="translate(470 580)">' +
      '<path d="M-52 0 h104 l-8 26 h-88 z" fill="#B9C3CC" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<ellipse cx="0" cy="0" rx="52" ry="13" fill="#D7C08C" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M-30 -6 v-40 M-10 -8 v-44 M10 -6 v-40" stroke="#C9A06A" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M-34 -46 h10 M-14 -52 h10 M6 -46 h10" stroke="#E98F76" stroke-width="13" stroke-linecap="round"/>' +
      (has(v, 'b4') ? '<path d="M30 -6 v-36" stroke="#C9A06A" stroke-width="4" stroke-linecap="round"/><path d="M26 -42 h10" stroke="#E98F76" stroke-width="13" stroke-linecap="round"/>' : '') +
      '</g>';
    s += steam(470, 518, 1);

    /* ── 포장마차 3 · 호떡 ── */
    s += person({ x: 762, y: 650, s: 0.9, shirt: '#F2C866', pants: '#3E4159', arms: 'point', skin: '#E8B98F', flip: true });
    s += '<g>' +
      '<rect x="646" y="598" width="232" height="64" rx="7" fill="#7A5638" stroke="' + INK + '" stroke-width="3"/>' +
      '<rect x="646" y="586" width="232" height="14" rx="5" fill="#A9805C" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M646 586 v-88 M878 586 v-88" stroke="#6B4E36" stroke-width="7"/>' +
      '</g>';
    s += awning(640, 884, 470, '#F4D28A', '#D9735C');
    s += signBoard(762, 516, 112, 38, '#FFF6E4', '호떡', '#3B3226');
    /* 철판 + 호떡 */
    s += '<g transform="translate(700 582)"><rect x="-46" y="-6" width="92" height="14" rx="5" fill="#5B4A3C" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<circle cx="-20" cy="-10" r="13" fill="#E4B77A" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<circle cx="10" cy="-10" r="13" fill="#E4B77A" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<path d="M-30 -14 q10 -6 20 0" fill="none" stroke="#C98F4E" stroke-width="3"/></g>';
    s += '<path d="M790 562 q-8 -20 2 -30" fill="none" stroke="#FFFFFF" stroke-width="4" opacity=".3" stroke-linecap="round"/>';

    /* ── 포장마차 4 · 과일 ── */
    s += person({ x: 1000, y: 650, s: 0.88, shirt: '#A6CFA6', pants: '#3E4159', arms: 'back', skin: '#D9A87E' });
    s += '<g>' +
      '<rect x="918" y="604" width="244" height="58" rx="7" fill="#6B5B44" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M918 604 h244" stroke="#8A7656" stroke-width="8"/>' +
      '</g>';
    s += awning(912, 1170, 486, '#A6CFA6', '#FFF6E4');
    s += signBoard(1040, 546, 104, 36, '#FFF6E4', '과일', '#3B3226');
    /* 과일 상자 */
    s += '<g transform="translate(958 594)"><rect x="-32" y="-18" width="64" height="34" rx="4" fill="#C89A5E" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<circle cx="-14" cy="-18" r="9" fill="#E0705A" stroke="' + INK + '" stroke-width="2"/>' +
      '<circle cx="4" cy="-20" r="9" fill="#F2C866" stroke="' + INK + '" stroke-width="2"/>' +
      '<circle cx="20" cy="-18" r="9" fill="#E0705A" stroke="' + INK + '" stroke-width="2"/></g>';
    s += '<g transform="translate(1046 590)"><rect x="-34" y="-16" width="68" height="32" rx="4" fill="#C89A5E" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<circle cx="-14" cy="-16" r="10" fill="#E9A23F" stroke="' + INK + '" stroke-width="2"/><circle cx="6" cy="-16" r="10" fill="#E9A23F" stroke="' + INK + '" stroke-width="2"/>' +
      '<circle cx="24" cy="-16" r="10" fill="#E9A23F" stroke="' + INK + '" stroke-width="2"/></g>';
    /* 수박 두 통 */
    s += '<g transform="translate(1118 600)">' +
      '<ellipse cx="-18" cy="0" rx="21" ry="16" fill="#5E9A6A" stroke="' + INK + '" stroke-width="2.8"/>' +
      '<path d="M-30 -8 q6 10 0 18 M-12 -10 q6 10 0 20" stroke="#3F7149" stroke-width="2.6" fill="none"/>' +
      (has(v, 'b8') ? '' : '<ellipse cx="16" cy="4" rx="19" ry="14" fill="#5E9A6A" stroke="' + INK + '" stroke-width="2.8"/><path d="M8 -2 q6 8 0 14" stroke="#3F7149" stroke-width="2.4" fill="none"/>') +
      '</g>';

    /* ── 사람들 ── */
    s += person({ x: 520, y: 716, s: 0.94, shirt: '#F6C7C0', pants: '#4F6F8C', arms: 'down', hairStyle: 'long' });
    s += person({ x: 566, y: 722, s: 0.98, shirt: '#6E93BF', pants: '#3E4159', arms: 'back' });
    s += person({ x: 698, y: 720, s: 0.74, shirt: '#F2C866', pants: '#7B6BA8', arms: 'point' });
    /* 풍선 */
    s += '<g transform="translate(734 566)">' +
      '<ellipse cx="0" cy="0" rx="20" ry="24" fill="' + (has(v, 'b6') ? '#5FA8AE' : '#D9573F') + '" stroke="' + INK + '" stroke-width="2.8"/>' +
      '<path d="M0 24 q-10 26 4 42 q8 10 2 20" fill="none" stroke="' + INK + '" stroke-width="2.2"/>' +
      '<ellipse cx="-6" cy="-8" rx="5" ry="8" fill="#FFFFFF" opacity=".35"/></g>';
    s += person({ x: 878, y: 722, s: 0.88, shirt: '#C7B4E4', pants: '#5B4A3C', hair: '#D8D2C6', hairStyle: 'long', arms: 'point', skin: '#E5BC97' });
    /* 손수레 */
    s += '<g transform="translate(912 706)"><rect x="-18" y="-22" width="36" height="26" rx="4" fill="#B9C3CC" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M18 -18 h16" stroke="' + INK + '" stroke-width="3.4"/><circle cx="-10" cy="8" r="7" fill="#5B4A3C"/><circle cx="8" cy="8" r="7" fill="#5B4A3C"/></g>';
    s += person({ x: 296, y: 722, s: 0.9, shirt: '#8FCBD0', pants: '#7B6BA8', arms: 'down', flip: true });
    s += person({ x: 342, y: 728, s: 0.86, shirt: '#EFA06E', pants: '#4F6F8C', arms: 'wave' });

    /* 개 */
    s += dogN(944, 724, 0.86, '#D9573F');

    /* 비둘기 */
    s += '<g transform="translate(636 706)"><ellipse cx="0" cy="0" rx="13" ry="10" fill="#9AA3B8" stroke="' + INK + '" stroke-width="2.2"/>' +
      '<circle cx="-11" cy="-8" r="7" fill="#9AA3B8" stroke="' + INK + '" stroke-width="2.2"/><path d="M-18 -8 l-6 3 l6 3 z" fill="#E9A23F" stroke="' + INK + '" stroke-width="1.8"/>' +
      '<path d="M8 8 v6 M-2 8 v6" stroke="#E9A23F" stroke-width="2.6"/></g>';
    if (has(v, 'b9')) {
      s += '<g transform="translate(678 714)"><ellipse cx="0" cy="0" rx="11" ry="8" fill="#B9C3D0" stroke="' + INK + '" stroke-width="2.2"/>' +
        '<circle cx="-9" cy="-7" r="6" fill="#B9C3D0" stroke="' + INK + '" stroke-width="2.2"/><path d="M-15 -7 l-5 3 l5 3 z" fill="#E9A23F" stroke="' + INK + '" stroke-width="1.8"/></g>';
    }

    /* 자전거 */
    s += '<g transform="translate(1092 694)">' +
      '<circle cx="-30" cy="0" r="21" fill="none" stroke="' + INK + '" stroke-width="4"/>' +
      '<circle cx="30" cy="0" r="21" fill="none" stroke="' + INK + '" stroke-width="4"/>' +
      '<path d="M-30 0 L-8 -34 L22 -34 L30 0 M-8 -34 L8 0 L-30 0 M22 -34 L8 0" fill="none" stroke="' + INK + '" stroke-width="3.4" stroke-linejoin="round"/>' +
      '<path d="M-8 -34 L-18 -46 M22 -34 L26 -46" stroke="' + INK + '" stroke-width="3.4" stroke-linecap="round"/>' +
      '<rect x="-30" y="-58" width="34" height="20" rx="4" fill="#C89A5E" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<circle cx="-22" cy="-66" r="7" fill="#E9AFC8" stroke="' + INK + '" stroke-width="2"/><circle cx="-8" cy="-68" r="6" fill="#F2C866" stroke="' + INK + '" stroke-width="2"/><path d="M-22 -66 q4 -10 8 -4" stroke="#6E9A6A" stroke-width="2" fill="none"/>' +
      '</g>';

    /* 고양이 (1번 포장마차 위) */
    if (!has(v, 'b2')) {
      s += '<g transform="translate(158 466) scale(1.25)">' +
        '<path d="M-18 0 q-4 -22 8 -24 q-2 -12 6 -12 q4 8 2 12 q10 4 8 24 z" fill="#E9AFA0" stroke="' + INK + '" stroke-width="2.6"/>' +
        '<path d="M-14 -30 l-4 -12 l10 6 z" fill="#E9AFA0" stroke="' + INK + '" stroke-width="2.2"/>' +
        '<circle cx="-6" cy="-24" r="1.8" fill="' + INK + '"/><circle cx="4" cy="-24" r="1.8" fill="' + INK + '"/>' +
        '<path d="M14 0 q14 -6 12 -20" fill="none" stroke="' + INK + '" stroke-width="3" stroke-linecap="round"/></g>';
    }

    /* 입간판 · 쓰레기통 · 화분 */
    s += '<g transform="translate(852 690)"><path d="M-26 0 L-18 -46 L18 -46 L26 0 z" fill="#2E3352" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M-14 -12 h28 M-16 -26 h32" stroke="#FFF6E4" stroke-width="2.6" opacity=".8"/></g>';
    s += '<g transform="translate(390 704)"><rect x="-15" y="-30" width="30" height="32" rx="4" fill="#6E93BF" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<rect x="-18" y="-34" width="36" height="7" rx="3" fill="#4F6F8C" stroke="' + INK + '" stroke-width="2.2"/></g>';
    if (!has(v, 'b5')) {
      s += '<g transform="translate(1152 716)"><path d="M-16 0 h32 l-5 -24 h-22 z" fill="#C96D5A" stroke="' + INK + '" stroke-width="2.6"/>' +
        '<path d="M0 -24 q-18 -16 -5 -34 q11 9 5 34 M0 -24 q18 -14 7 -32 M0 -24 q-4 -20 6 -30" fill="#6E9A6A" stroke="' + INK + '" stroke-width="2.4"/></g>';
    }

    return s;
  }

  /* 밤 시장용 개 (작게) */
  function dogN(x, y, s, collar) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
      '<path d="M16 -34 q12 -4 10 -16" fill="none" stroke="' + INK + '" stroke-width="4" stroke-linecap="round"/>' +
      '<rect x="-12" y="-38" width="34" height="24" rx="11" fill="#D9B48C" stroke="' + INK + '" stroke-width="2.8"/>' +
      '<path d="M-8 -16 v12 M2 -16 v12 M14 -16 v12" stroke="' + INK + '" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M-10 -26 h14" stroke="' + (collar || '#D9573F') + '" stroke-width="6" stroke-linecap="round"/>' +
      '<circle cx="-12" cy="-42" r="11" fill="#D9B48C" stroke="' + INK + '" stroke-width="2.8"/>' +
      '<path d="M-20 -48 q-4 -12 4 -12 q4 6 2 12 z" fill="#C09B72" stroke="' + INK + '" stroke-width="2.2"/>' +
      '<ellipse cx="-22" cy="-39" rx="6" ry="5" fill="#EBD3B4" stroke="' + INK + '" stroke-width="2"/>' +
      '<circle cx="-12" cy="-44" r="2" fill="' + INK + '"/></g>';
  }

  FD.scenes.push({
    id: 'market',
    name: '밤 시장',
    sub: '포장마차 · 등불 · 사람들',
    draw: drawMarket,
    sky: '#3B3F63',
    spots: [
      { id: 'b1', x: 940, y: 70, r: 40, name: '달 옆의 별', desc: '달 옆에 있던 별 하나가 사라졌어요.' },
      { id: 'b2', x: 158, y: 458, r: 44, name: '포장마차 위 고양이', desc: '붕어빵 포장마차 위에 앉아 있던 고양이가 없어졌어요.' },
      { id: 'b3', x: 210, y: 522, r: 52, name: '붕어빵 간판', desc: '붕어빵 간판 색이 노랑에서 파랑으로 바뀌었어요.' },
      { id: 'b4', x: 512, y: 540, r: 44, name: '어묵 꼬치', desc: '어묵 냄비의 꼬치가 3개에서 4개로 늘었어요.' },
      { id: 'b5', x: 1152, y: 686, r: 40, name: '화분', desc: '오른쪽 아래에 있던 화분이 사라졌어요.' },
      { id: 'b6', x: 734, y: 566, r: 44, name: '아이의 풍선', desc: '아이가 든 풍선 색이 빨강에서 청록으로 바뀌었어요.' },
      { id: 'b7', x: 590, y: 274, r: 38, name: '줄 조명 등', desc: '줄 조명의 노란 등 하나가 분홍 등으로 바뀌었어요.' },
      { id: 'b8', x: 1108, y: 606, r: 46, name: '수박', desc: '과일 가게 앞 수박이 두 통에서 한 통으로 줄었어요.' },
      { id: 'b9', x: 678, y: 708, r: 34, name: '비둘기', desc: '바닥에 비둘기가 한 마리 더 생겼어요.' }
    ]
  });
})();

/* ═════════════ 3라운드 · 숲속 캠핑 ═════════════ */
(function () {
  'use strict';
  var INK = '#4A4238';
  var FD = window.FD;
  var person = FD.h.person;
  var pine = FD.h.pine;
  function has(v, id) { return !!(v && v[id]); }
  function r1(n) { return Math.round(n * 10) / 10; }

  function domeTent(x, y, color, dark, flagColor) {
    return '<g transform="translate(' + x + ' ' + y + ')">' +
      '<ellipse cx="0" cy="4" rx="98" ry="10" fill="#000" opacity=".10"/>' +
      '<path d="M-96 0 q0 -100 96 -100 q96 0 96 100 z" fill="' + color + '" stroke="' + INK + '" stroke-width="3.4" stroke-linejoin="round"/>' +
      '<path d="M0 -100 V0" stroke="' + dark + '" stroke-width="3"/>' +
      '<path d="M-38 0 q38 -52 38 -96" fill="none" stroke="' + dark + '" stroke-width="3"/>' +
      '<path d="M38 0 q-38 -52 -38 -96" fill="none" stroke="' + dark + '" stroke-width="3"/>' +
      '<path d="M-26 0 q26 -56 52 0 z" fill="' + dark + '" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M0 -100 V-100" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M-96 0 h192" stroke="' + INK + '" stroke-width="3.4"/></g>';
  }

  function triTent(x, y, color, dark, flagColor, showFlag) {
    return '<g transform="translate(' + x + ' ' + y + ')">' +
      '<ellipse cx="0" cy="4" rx="106" ry="10" fill="#000" opacity=".10"/>' +
      '<path d="M-100 0 L0 -146 L100 0 z" fill="' + color + '" stroke="' + INK + '" stroke-width="3.4" stroke-linejoin="round"/>' +
      '<path d="M-34 0 L0 -74 L34 0 z" fill="' + dark + '" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M0 -146 V0" stroke="' + INK + '" stroke-width="2.6" opacity=".35"/>' +
      '<path d="M-100 0 h200" stroke="' + INK + '" stroke-width="3.4"/>' +
      '<path d="M0 -146 V-196" stroke="' + INK + '" stroke-width="3"/>' +
      (showFlag ? '<path d="M0 -194 q30 4 38 16 q-30 6 -38 -2 z" fill="' + flagColor + '" stroke="' + INK + '" stroke-width="2.6"/>' : '') +
      '</g>';
  }

  function fire(x, y) {
    var s = '';
    s += '<circle cx="' + x + '" cy="' + (y - 24) + '" r="96" fill="#F6C866" opacity=".14"/>';
    s += '<ellipse cx="' + x + '" cy="' + y + '" rx="46" ry="10" fill="#000" opacity=".12"/>';
    /* 통나무 */
    s += '<g transform="translate(' + x + ' ' + y + ')">' +
      '<rect x="-46" y="-14" width="92" height="15" rx="7.5" fill="#A9805C" stroke="' + INK + '" stroke-width="2.8" transform="rotate(-9)"/>' +
      '<rect x="-46" y="-14" width="92" height="15" rx="7.5" fill="#95694A" stroke="' + INK + '" stroke-width="2.8" transform="rotate(10)"/>' +
      '<circle cx="-32" cy="2" r="7" fill="#C9A06A" stroke="' + INK + '" stroke-width="2.2"/>' +
      /* 불꽃 */
      '<path d="M0 -74 q16 22 12 38 q-2 14 -12 18 q-12 -4 -14 -18 q-4 -18 14 -38 z" fill="#F08A4B" stroke="' + INK + '" stroke-width="2.8" stroke-linejoin="round"/>' +
      '<path d="M0 -56 q10 16 7 26 q-2 9 -7 12 q-6 -3 -8 -12 q-2 -12 8 -26 z" fill="#F6C866"/>' +
      '<path d="M2 -36 q6 8 4 14 q-2 5 -5 6 q-3 -2 -4 -6 q-1 -8 5 -14 z" fill="#FFF3C4"/>' +
      '</g>';
    /* 돌 테두리 */
    var st = [[-56, 4], [-40, 14], [-14, 18], [14, 18], [40, 14], [56, 4]];
    st.forEach(function (p) {
      s += '<ellipse cx="' + (x + p[0]) + '" cy="' + (y + p[1]) + '" rx="10" ry="6" fill="#B9B2A4" stroke="' + INK + '" stroke-width="2.2"/>';
    });
    return s;
  }

  function lanternPost(x, y, color) {
    return '<g transform="translate(' + x + ' ' + y + ')">' +
      '<path d="M22 0 V-112 q0 -14 -14 -14 h-16" stroke="' + INK + '" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      '<path d="M-8 -120 v10" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<circle cx="-8" cy="-82" r="26" fill="#F6C866" opacity=".22"/>' +
      '<rect x="-20" y="-108" width="24" height="30" rx="5" fill="' + color + '" stroke="' + INK + '" stroke-width="2.8"/>' +
      '<path d="M-20 -100 h24 M-20 -88 h24" stroke="#FFF3C4" stroke-width="2.6" opacity=".7"/>' +
      '<path d="M-14 -112 h12" stroke="' + INK + '" stroke-width="2.6"/></g>';
  }

  function bunting(x1, y1, x2, y2, colors) {
    var out = '<path d="M' + x1 + ' ' + y1 + ' Q' + r1((x1 + x2) / 2) + ' ' + r1((y1 + y2) / 2 + 34) + ' ' + x2 + ' ' + y2 + '" fill="none" stroke="' + INK + '" stroke-width="2.4"/>';
    var n = colors.length;
    for (var i = 0; i < n; i++) {
      var t = (i + 0.7) / (n + 0.4);
      var mx = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * ((x1 + x2) / 2) + t * t * x2;
      var my = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * ((y1 + y2) / 2 + 34) + t * t * y2;
      out += '<path d="M' + r1(mx - 11) + ' ' + r1(my) + ' h22 l-11 24 z" fill="' + colors[i] + '" stroke="' + INK + '" stroke-width="2.2" stroke-linejoin="round"/>';
    }
    return out;
  }

  function chair(x, y, color) {
    return '<g transform="translate(' + x + ' ' + y + ')">' +
      '<path d="M-24 0 L-14 -34 M24 0 L14 -34 M-14 -34 L14 -34" stroke="' + INK + '" stroke-width="3.4" stroke-linecap="round"/>' +
      '<path d="M-22 -34 L-30 -66 L6 -66 L14 -34 z" fill="' + color + '" stroke="' + INK + '" stroke-width="2.8" stroke-linejoin="round"/>' +
      '<path d="M-30 -66 q-6 6 0 12" fill="none" stroke="' + INK + '" stroke-width="2.4"/></g>';
  }

  function deer(x, y) {
    return '<g transform="translate(' + x + ' ' + y + ')">' +
      '<ellipse cx="0" cy="2" rx="46" ry="8" fill="#000" opacity=".10"/>' +
      '<path d="M-30 -62 h52 q12 0 12 14 v10 q0 12 -12 12 h-52 q-12 0 -12 -12 v-10 q0 -14 12 -14 z" fill="#C99A6E" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M-30 -26 v22 M-12 -26 v22 M16 -26 v22 M32 -26 v22" stroke="' + INK + '" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M-30 -52 q-14 -6 -22 -22" fill="none" stroke="#C99A6E" stroke-width="12" stroke-linecap="round"/>' +
      '<circle cx="-56" cy="-78" r="15" fill="#D9AE83" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M-62 -90 l-5 -12 l11 5 z" fill="#D9AE83" stroke="' + INK + '" stroke-width="2.2"/>' +
      '<path d="M-52 -92 l2 -14 l9 8 z" fill="#D9AE83" stroke="' + INK + '" stroke-width="2.2"/>' +
      '<path d="M-64 -82 q-10 -10 -8 -22 M-58 -84 q-6 -14 -2 -26" fill="none" stroke="#8C6A48" stroke-width="3.2" stroke-linecap="round"/>' +
      '<path d="M-52 -82 q-8 -12 -4 -24" fill="none" stroke="#8C6A48" stroke-width="3.2" stroke-linecap="round"/>' +
      '<circle cx="-60" cy="-80" r="2.4" fill="' + INK + '"/>' +
      '<circle cx="-72" cy="-72" r="3" fill="#8C6A48"/>' +
      '<path d="M-72 -66 q-6 -8 0 -12" fill="none" stroke="' + INK + '" stroke-width="2.2"/>' +
      '<path d="M34 -56 q16 -12 14 -26" fill="none" stroke="' + INK + '" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="22" cy="-54" r="3" fill="#FFF3C4" opacity=".8"/><circle cx="6" cy="-48" r="3" fill="#FFF3C4" opacity=".8"/></g>';
  }

  function rabbit(x, y, s) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
      '<ellipse cx="0" cy="0" rx="17" ry="13" fill="#EAE3D6" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<circle cx="14" cy="-14" r="10" fill="#EAE3D6" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M16 -24 q-2 -18 6 -18 q4 12 0 20 M4 -22 q-6 -16 2 -18 q6 10 4 18" fill="#EAE3D6" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<circle cx="18" cy="-14" r="1.8" fill="' + INK + '"/>' +
      '<circle cx="-15" cy="-4" r="6" fill="#FFFFFF" stroke="' + INK + '" stroke-width="2"/></g>';
  }

  function squirrel(x, y) {
    return '<g transform="translate(' + x + ' ' + y + ')">' +
      '<path d="M-6 -12 q-16 -4 -16 -22 q6 -14 18 -8 q10 6 4 20 z" fill="#B98A5E" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<ellipse cx="4" cy="-10" rx="12" ry="10" fill="#C99A6E" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<circle cx="12" cy="-20" r="8" fill="#C99A6E" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<path d="M12 -27 l2 -8 l5 6 z" fill="#A97A52" stroke="' + INK + '" stroke-width="2"/>' +
      '<circle cx="15" cy="-21" r="1.6" fill="' + INK + '"/>' +
      '<path d="M-8 -4 v4 M2 -4 v4" stroke="' + INK + '" stroke-width="2.4"/></g>';
  }

  function owl(x, y) {
    return '<g transform="translate(' + x + ' ' + y + ')">' +
      '<ellipse cx="0" cy="0" rx="19" ry="22" fill="#B08A6A" stroke="' + INK + '" stroke-width="2.8"/>' +
      '<path d="M-17 -12 q-4 -14 4 -16 q4 8 2 16 M17 -12 q4 -14 -4 -16 q-4 8 -2 16" fill="#B08A6A" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<circle cx="-7" cy="-4" r="7" fill="#FFF3C4" stroke="' + INK + '" stroke-width="2"/>' +
      '<circle cx="7" cy="-4" r="7" fill="#FFF3C4" stroke="' + INK + '" stroke-width="2"/>' +
      '<circle cx="-7" cy="-4" r="3" fill="' + INK + '"/><circle cx="7" cy="-4" r="3" fill="' + INK + '"/>' +
      '<path d="M-3 6 l3 5 l3 -5 z" fill="#E9A23F" stroke="' + INK + '" stroke-width="1.8"/>' +
      '<path d="M-8 18 q8 6 16 0" fill="none" stroke="' + INK + '" stroke-width="2"/></g>';
  }

  function drawCamp(v) {
    var s = '';
    s += '<defs>' +
      '<linearGradient id="cSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4E6C9E"/><stop offset=".45" stop-color="#9C9BBE"/><stop offset=".78" stop-color="#F0BE9A"/><stop offset="1" stop-color="#F8D6A8"/></linearGradient>' +
      '<linearGradient id="cLake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9C0A2"/><stop offset=".35" stop-color="#A8BFD2"/><stop offset="1" stop-color="#7FA0BE"/></linearGradient>' +
      '<linearGradient id="cGrass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#88A46C"/><stop offset="1" stop-color="#65854F"/></linearGradient>' +
      '</defs>';
    s += '<rect width="1200" height="750" fill="url(#cSky)"/>';

    /* 해 */
    s += '<circle cx="978" cy="352" r="62" fill="#F8C98E" opacity=".45"/>';
    s += '<circle cx="978" cy="352" r="40" fill="#F9D9A6"/>';
    s += '<circle cx="978" cy="352" r="40" fill="none" stroke="#E7A870" stroke-width="3" opacity=".6"/>';

    /* 별 */
    var st = [[110, 60], [230, 40], [330, 96], [430, 52], [560, 88], [690, 46], [800, 100], [900, 60], [1080, 96], [1160, 46]];
    st.forEach(function (p, i) {
      s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (i % 3 === 0 ? 2.6 : 1.9) + '" fill="#FFF3C4" opacity="' + (i % 2 ? 0.55 : 0.85) + '"/>';
    });
    if (has(v, 'c1')) s += '<circle cx="250" cy="120" r="4" fill="#FFF3C4"/>';
    s += '<circle cx="470" cy="150" r="2.2" fill="#FFF3C4" opacity=".6"/>';

    /* 멀리 산 */
    s += '<path d="M-20 420 L110 290 L210 372 L318 262 L420 380 L520 300 L640 420 Z" fill="#7E90B4"/>';
    s += '<path d="M560 420 L690 300 L790 372 L900 268 L1010 380 L1110 312 L1220 420 Z" fill="#8C9CBE"/>';
    s += '<path d="M-20 424 q200 -46 420 -18 q180 22 380 -8 q220 -34 440 12 V470 H-20 Z" fill="#6E86A8"/>';

    /* 호수 */
    s += '<rect x="0" y="424" width="1200" height="66" fill="url(#cLake)"/>';
    s += '<path d="M0 424 H1200" stroke="#5E7396" stroke-width="2.4" opacity=".5"/>';
    var wl = [[120, 452], [300, 470], [700, 462], [1080, 448], [860, 486], [430, 492]];
    wl.forEach(function (p, i) {
      s += '<path d="M' + p[0] + ' ' + p[1] + ' q18 -6 36 0 q18 6 36 0" fill="none" stroke="#E6D3BE" stroke-width="3.4" stroke-linecap="round" opacity=".55"/>';
    });
    /* 해 반영 */
    s += '<path d="M948 440 q30 8 60 0 M956 458 q22 6 44 0 M962 474 q16 5 32 0" stroke="#FBE1BC" stroke-width="4" stroke-linecap="round" opacity=".75" fill="none"/>';

    /* 건너편 숲 */
    s += pine(820, 432, 0.5, true) + pine(880, 436, 0.42, true) + pine(700, 430, 0.46, true) + pine(760, 434, 0.36, true);

    /* 잔디 */
    s += '<path d="M0 486 q160 -18 320 -4 q180 16 360 2 q200 -16 400 4 q80 8 120 2 V750 H0 Z" fill="url(#cGrass)"/>';
    s += '<path d="M0 486 q160 -18 320 -4 q180 16 360 2 q200 -16 400 4 q80 8 120 2" fill="none" stroke="#D8C08E" stroke-width="6" opacity=".65"/>';
    /* 풀더미 */
    var tuft = [[110, 560], [420, 540], [520, 690], [900, 540], [1010, 660], [250, 730], [700, 550]];
    tuft.forEach(function (p) {
      s += '<path d="M' + p[0] + ' ' + p[1] + ' q-4 -14 -12 -18 M' + p[0] + ' ' + p[1] + ' q2 -14 0 -20 M' + p[0] + ' ' + p[1] + ' q6 -12 14 -16"' +
        ' stroke="#5C7A48" stroke-width="2.6" stroke-linecap="round" fill="none" opacity=".8"/>';
    });

    /* 나무들 */
    s += pine(168, 744, 1.3) + pine(74, 690, 1.05);
    s += pine(1122, 750, 1.35) + pine(1196, 704, 1.05);

    /* 부엉이 앉은 가지 */
    s += '<path d="M84 650 q40 -30 80 -44" fill="none" stroke="#5C4632" stroke-width="7" stroke-linecap="round"/>';
    s += '<path d="M120 632 q22 -8 44 -24" fill="none" stroke="#5C4632" stroke-width="5" stroke-linecap="round"/>';
    if (!has(v, 'c4')) s += owl(160, 588);

    /* 텐트 2개 */
    s += domeTent(300, 650, '#E8896B', '#C4634C');
    s += triTent(602, 664, '#5FA8AE', '#3E7A80', has(v, 'c3') ? '#F2C866' : '#D9573F', true);

    /* 번팅 */
    s += bunting(300, 550, 602, 518, ['#F2C866', '#7FA8C9', has(v, 'c5') ? '#F0A9C4' : '#A6CFA6', '#E8896B', '#C7B4E4']);

    /* 모닥불 */
    s += fire(752, 706);

    /* 통나무 의자 */
    if (!has(v, 'c6')) {
      s += '<g transform="translate(672 722)"><rect x="-34" y="-14" width="68" height="16" rx="8" fill="#A9805C" stroke="' + INK + '" stroke-width="2.8"/>' +
        '<circle cx="-22" cy="2" r="7" fill="#C9A06A" stroke="' + INK + '" stroke-width="2.2"/></g>';
    }
    /* 랜턴 */
    s += lanternPost(898, 732, has(v, 'c7') ? '#7FA8C9' : '#F2C866');

    /* 돗자리 + 바구니 · 보온병 */
    s += '<g transform="translate(982 722)">' +
      '<rect x="-86" y="-26" width="172" height="46" rx="8" fill="#EFD9B4" stroke="' + INK + '" stroke-width="3" transform="rotate(-4)"/>' +
      '<path d="M-60 -26 l-8 46 M-10 -26 l-6 46 M40 -26 l-4 46" stroke="#D9735C" stroke-width="4" opacity=".8"/>' +
      '<rect x="-64" y="-56" width="46" height="32" rx="5" fill="#C98F4E" stroke="' + INK + '" stroke-width="2.8"/>' +
      '<path d="M-58 -56 q18 -16 34 0" fill="none" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<rect x="6" y="-64" width="20" height="38" rx="6" fill="#8FCBD0" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<rect x="10" y="-70" width="12" height="8" rx="3" fill="#5FA8AE" stroke="' + INK + '" stroke-width="2.2"/>' +
      '<circle cx="56" cy="-30" r="12" fill="#F2C866" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<circle cx="56" cy="-30" r="5" fill="#E98F76"/></g>';

    /* 기타 */
    s += '<g transform="translate(1058 716) rotate(-12)">' +
      '<ellipse cx="0" cy="0" rx="26" ry="30" fill="#C98F4E" stroke="' + INK + '" stroke-width="3"/>' +
      '<circle cx="0" cy="-4" r="11" fill="#8A5F37" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<rect x="-6" y="-78" width="12" height="52" rx="3" fill="#A9805C" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<rect x="-10" y="-92" width="20" height="16" rx="4" fill="#6B4E36" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<path d="M-2 -70 v64 M2 -70 v64" stroke="#FFF3C4" stroke-width="1.4" opacity=".8"/></g>';

    /* 장작더미 */
    s += '<g transform="translate(560 716)">' +
      '<rect x="-40" y="-12" width="80" height="11" rx="5" fill="#A9805C" stroke="' + INK + '" stroke-width="2.6" transform="rotate(-4)"/>' +
      '<rect x="-38" y="-22" width="76" height="11" rx="5" fill="#95694A" stroke="' + INK + '" stroke-width="2.6" transform="rotate(5)"/>' +
      '<circle cx="-34" cy="-6" r="5" fill="#C9A06A"/><circle cx="30" cy="-16" r="5" fill="#C9A06A"/></g>';

    /* 조약돌 (c9) */
    s += '<ellipse cx="470" cy="708" rx="16" ry="9" fill="#B9B2A4" stroke="' + INK + '" stroke-width="2.4"/>';
    s += '<ellipse cx="506" cy="722" rx="12" ry="7" fill="#C7C0B2" stroke="' + INK + '" stroke-width="2.2"/>';
    if (has(v, 'c9')) s += '<ellipse cx="536" cy="708" rx="10" ry="6" fill="#B9B2A4" stroke="' + INK + '" stroke-width="2.2"/>';

    /* 배낭 · 버섯 */
    s += '<g transform="translate(430 640)"><rect x="-20" y="-30" width="40" height="34" rx="10" fill="#7FA8C9" stroke="' + INK + '" stroke-width="3"/>' +
      '<rect x="-14" y="-12" width="28" height="12" rx="4" fill="#5F86A8" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<path d="M-8 -30 q8 -10 16 0" fill="none" stroke="' + INK + '" stroke-width="2.6"/></g>';
    s += '<g transform="translate(338 742)"><ellipse cx="0" cy="-6" rx="12" ry="8" fill="#E0705A" stroke="' + INK + '" stroke-width="2.4"/><rect x="-4" y="-4" width="8" height="10" rx="3" fill="#F5E3C4"/>' +
      '<circle cx="-4" cy="-8" r="1.6" fill="#FFF3C4"/><circle cx="4" cy="-4" r="1.6" fill="#FFF3C4"/></g>';

    /* 다람쥐 + 도토리 */
    s += squirrel(424, 740);
    if (!has(v, 'c8')) s += '<g transform="translate(448 746)"><ellipse cx="0" cy="0" rx="5" ry="6" fill="#C9A06A" stroke="' + INK + '" stroke-width="1.8"/><path d="M-5 -5 h10" stroke="#6B4E36" stroke-width="2.4"/></g>';

    /* 사슴 */
    s += deer(820, 610);

    /* 토끼 */
    s += rabbit(258, 742, 0.9);

    /* 사람들 */
    s += person({ x: 656, y: 720, s: 0.9, legs: 'sit', shirt: '#F2C866', pants: '#4F6F8C', arms: 'point', skin: '#E8B98F', hat: 'cap', hatColor: '#D9573F', flip: true });
    s += '<path d="M690 674 L742 690" stroke="#8C6A48" stroke-width="3" stroke-linecap="round"/>';
    s += '<ellipse cx="746" cy="692" rx="7" ry="5" fill="#FFF6E4" stroke="' + INK + '" stroke-width="2"/>';
    s += person({ x: 846, y: 736, s: 0.86, shirt: '#C7B4E4', pants: '#5B4A3C', arms: 'hold', skin: '#F3CBA6', hairStyle: 'long' });
    s += person({ x: 950, y: 730, s: 0.78, legs: 'sit', shirt: '#A6CFA6', pants: '#7B6BA8', arms: 'hold', skin: '#D9A87E' });

    return s;
  }

  FD.scenes.push({
    id: 'camp',
    name: '숲속 캠핑',
    sub: '텐트 · 모닥불 · 사슴 · 호수',
    draw: drawCamp,
    sky: '#4E6C9E',
    spots: [
      { id: 'c1', x: 250, y: 120, r: 40, name: '새로 생긴 별', desc: '왼쪽 하늘에 별 하나가 더 생겼어요.' },
      { id: 'c2', x: 820, y: 436, r: 44, name: '건너편 소나무', desc: '호수 건너편 소나무 한 그루가 사라졌어요.' },
      { id: 'c3', x: 602, y: 500, r: 44, name: '텐트 깃발', desc: '청록 텐트 위 깃발 색이 빨강에서 노랑으로 바뀌었어요.' },
      { id: 'c4', x: 160, y: 582, r: 42, name: '부엉이', desc: '나뭇가지에 앉아 있던 부엉이가 사라졌어요.' },
      { id: 'c5', x: 460, y: 500, r: 42, name: '번팅 깃발', desc: '텐트 사이 만국기 하나가 초록에서 분홍으로 바뀌었어요.' },
      { id: 'c6', x: 672, y: 714, r: 46, name: '통나무 의자', desc: '모닥불 옆 통나무 의자가 사라졌어요.' },
      { id: 'c7', x: 890, y: 644, r: 42, name: '랜턴', desc: '랜턴 불빛 색이 노랑에서 파랑으로 바뀌었어요.' },
      { id: 'c8', x: 448, y: 742, r: 30, name: '도토리', desc: '다람쥐 앞의 도토리가 사라졌어요.' },
      { id: 'c9', x: 536, y: 708, r: 34, name: '조약돌', desc: '호숫가 조약돌이 하나 더 생겼어요.' }
    ]
  });
})();
