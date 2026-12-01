/* 토실이 포켓 정렬 — 레벨 생성기
   Lv.1 ~ Lv.1,200+ 를 같은 시드로 언제나 똑같이 다시 만든다(결정론적).
   3행 × 5열(15칸) 포켓 · 한 포켓에 같은 색 10개가 모이면 자동 병합 · DEAL 로 새 웨이브.
   데일리 챌린지는 날짜 문자열을 시드로 쓴다.
   검증 규칙: 색깔마다 코인 수가 항상 10의 배수라서, 제대로 정리하면 반드시 다 합쳐진다. */
(function (global) {
  'use strict';

  var COLS = 5, ROWS = 3, CELLS = COLS * ROWS;
  var CAP = 10;                      /* 한 포켓에 들어가는 코인 수 */
  var MERGE = 10;                    /* 같은 색 10개가 모이면 병합 */
  var MAX_LEVEL = 1200;

  /* 코인 색 10가지 — 숫자를 읽기 좋게 밝은 바탕 + 진한 테두리 */
  var COLORS = [
    { id: 'gold',   name: '노랑', face: '#F8D57E', rim: '#D2950F', deep: '#7A4E02' },
    { id: 'rose',   name: '장미', face: '#F7A6B1', rim: '#CB4353', deep: '#7E2330' },
    { id: 'teal',   name: '청록', face: '#9DDCD4', rim: '#1C8C7E', deep: '#125E55' },
    { id: 'sky',    name: '하늘', face: '#A6C7F6', rim: '#2F63BE', deep: '#1F4685' },
    { id: 'leaf',   name: '새싹', face: '#A6DC9C', rim: '#3B8B44', deep: '#255E2C' },
    { id: 'grape',  name: '보라', face: '#C6ADF0', rim: '#6E43B6', deep: '#4B2C7D' },
    { id: 'coral',  name: '산호', face: '#F8B693', rim: '#D05F2B', deep: '#843A18' },
    { id: 'pink',   name: '분홍', face: '#F5A6CB', rim: '#C04580', deep: '#80345C' },
    { id: 'silver', name: '은빛', face: '#C7D2DB', rim: '#6F7C88', deep: '#45505A' },
    { id: 'cocoa',  name: '밤색', face: '#DCB88F', rim: '#875A2F', deep: '#513215' }
  ];

  /* ── 시드 난수 ───────────────────────────────────────── */
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function seedFromNumber(n) {
    return (Math.imul(Math.abs(n | 0) + 1, 2654435761) ^ 0x9E3779B9) >>> 0;
  }
  function seedFromText(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }
  function shuffled(arr, rnd) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i -= 1) {
      var j = Math.floor(rnd() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ── 칸 배치 ─────────────────────────────────────────── */
  /* 0..4   = 맨 윗줄   R1C1 ~ R1C5   (가운데 R1C3 이 목표 칸)
     5..9   = 가운데 줄 R2C1 ~ R2C5   (FREE · 잠금 · 60초 슬롯)
     10..14 = 아랫줄   R3C1 ~ R3C5   (처음부터 열림)          */
  function cellsFor(L) {
    var c = new Array(CELLS);
    for (var i = 0; i < CELLS; i += 1) c[i] = 'lock';
    for (var b = 0; b < COLS; b += 1) c[10 + b] = 'open';   /* 아랫줄은 늘 열림 */
    c[0] = 'gem'; c[1] = 'gem'; c[2] = 'goal'; c[3] = 'gem'; c[4] = 'gem';
    if (L >= 3) c[5] = 'free';            /* FREE 임시 보관 */
    if (L >= 9) c[7] = 'open';
    if (L >= 15) c[9] = 'timer';          /* 60초 슬롯 */
    if (L >= 21) c[6] = 'open';
    if (L >= 29) c[8] = 'open';
    return c;
  }

  /* ── 난이도 ──────────────────────────────────────────── */
  function shape(L) {
    var colors = L <= 3 ? 2 : L <= 8 ? 3 : L <= 20 ? 4 : L <= 40 ? 5 : L <= 80 ? 6 :
                 L <= 140 ? 7 : L <= 240 ? 8 : L <= 400 ? 9 : 10;
    var groups = colors + Math.min(16 - colors, Math.floor((L - 1) / 25));
    var depth = 2 + Math.min(2, Math.floor((L - 1) / 90));
    var tiers = L <= 30 ? 1 : L <= 90 ? 2 : L <= 220 ? 3 : 5;
    return { colors: colors, groups: groups, depth: depth, tiers: tiers };
  }
  var TIER_VALUES = { 1: [1], 2: [1, 2], 3: [1, 2, 3], 5: [1, 1, 2, 3, 5] };

  /* ── 한 판 만들기 ────────────────────────────────────── */
  function build(seed, L, tag) {
    var rnd = mulberry32(seed);
    var sh = shape(L);
    var cells = cellsFor(L);

    /* 색 고르기 */
    var off = Math.floor(rnd() * COLORS.length);
    var palette = [];
    for (var k = 0; k < sh.colors; k += 1) palette.push((off + k) % COLORS.length);
    palette = shuffled(palette, rnd);

    /* 색마다 10개 묶음 몇 개인지 — 모두 최소 1묶음(10개), 합계는 sh.groups */
    var pairs = new Array(sh.colors);
    for (var p = 0; p < sh.colors; p += 1) pairs[p] = 1;
    var extra = sh.groups - sh.colors;
    var order = shuffled(pairs.map(function (_, i) { return i; }), rnd);
    var oi = 0;
    while (extra > 0) {
      var idx = order[oi % order.length];
      if (pairs[idx] < 3) { pairs[idx] += 1; extra -= 1; }
      oi += 1;
      if (oi > 400) break;
    }

    /* 코인 목록 — 색마다 10×n개, 숫자(액면)는 레벨이 오르면 커진다 */
    var vals = TIER_VALUES[sh.tiers] || [1];
    var coins = [];
    for (var ci = 0; ci < sh.colors; ci += 1) {
      for (var m = 0; m < pairs[ci] * MERGE; m += 1) {
        coins.push({ c: ci, v: vals[Math.floor(rnd() * vals.length)] });
      }
    }
    coins = shuffled(coins, rnd);

    /* 열린 포켓 */
    var pockets = [];
    for (var pi = 0; pi < CELLS; pi += 1) {
      if (cells[pi] === 'open' || cells[pi] === 'free' || cells[pi] === 'timer') pockets.push(pi);
    }

    /* 처음 판에 깔리는 코인 — 열린 포켓 중 두 칸은 비워 둔다(DEAL 자리) */
    var empties = pockets.length >= 4 ? 2 : (pockets.length >= 3 ? 1 : 0);
    var fillOrder = shuffled(pockets, rnd);
    var used = fillOrder.slice(0, Math.max(1, pockets.length - empties));
    var startCount = Math.min(coins.length, used.length * sh.depth);
    var stacks = new Array(CELLS);
    for (var s = 0; s < CELLS; s += 1) stacks[s] = [];
    var cursor = 0;
    while (cursor < startCount) {
      stacks[used[cursor % used.length]].push(coins[cursor]);
      cursor += 1;
    }
    var supply = coins.slice(cursor);

    /* 기믹 — 진행할수록 하나씩 등장 */
    var gimmick = { mystery: 0, ice: 0, link: 0 };
    var spots = [];
    pockets.forEach(function (ci2) {
      for (var d = 0; d < stacks[ci2].length; d += 1) spots.push([ci2, d]);
    });
    spots = shuffled(spots, rnd);

    if (L >= 12) {
      var nMystery = Math.min(spots.length, 2 + Math.floor(L / 120));
      gimmick.mystery = nMystery;
      for (var q = 0; q < nMystery; q += 1) {
        var sp = spots[q];
        if (sp[1] < stacks[sp[0]].length - 1) stacks[sp[0]][sp[1]].h = true;  /* 맨 위 코인은 늘 보이게 */
      }
    }
    if (L >= 25) {
      var nIce = Math.min(3, 1 + Math.floor((L - 25) / 90));
      gimmick.ice = nIce;
      var miss = 0;
      for (var q2 = spots.length - 1; q2 >= 0 && miss < nIce; q2 -= 1) {
        var sp2 = spots[q2];
        var ck = stacks[sp2[0]][sp2[1]];
        if (ck && !ck.h) { ck.f = true; miss += 1; }
      }
    }
    if (L >= 40) {
      var want = 1 + Math.floor((L - 40) / 220);
      var made = 0;
      for (var pk = 0; pk < pockets.length && made < want; pk += 1) {
        var cell = pockets[pk];
        var st = stacks[cell];
        for (var d2 = 0; d2 < st.length - 1; d2 += 1) {
          if (!st[d2].l && !st[d2 + 1].l && st[d2].c === st[d2 + 1].c) {
            var lid = 'k' + cell + '_' + d2;
            st[d2].l = lid; st[d2 + 1].l = lid;
            made += 1;
            break;
          }
        }
      }
      gimmick.link = made;
    }

    /* 기믹을 얹은 뒤의 모습을 판으로 넘긴다 */
    var before = [];
    for (var t = 0; t < CELLS; t += 1) before.push(stacks[t].slice());

    var target = 0;
    coins.forEach(function (co) { target += co.v; });

    return {
      tag: tag || 'level',
      n: L,
      seed: seed,
      colors: palette,
      cells: cells,
      stacks: before,
      supply: supply,
      target: target,
      groups: sh.groups,
      parDeals: Math.max(1, Math.ceil(supply.length / Math.max(1, pockets.length) / 2)),
      gimmick: gimmick,
      depth: sh.depth
    };
  }

  var cache = {};
  function level(n) {
    var L = Math.max(1, Math.min(99999, n | 0));
    if (cache[L]) return cache[L];
    var spec = build(seedFromNumber(L), L, 'level');
    cache[L] = spec;
    return spec;
  }

  /* 데일리 — 날짜(YYYY-MM-DD) 하나가 한 판. 난이도는 그날의 고정 레벨에서 가져온다. */
  function daily(dateStr) {
    var key = 'daily:' + dateStr;
    if (cache[key]) return cache[key];
    var d = new Date(dateStr + 'T00:00:00');
    var dayIndex = Math.floor(d.getTime() / 86400000);
    var pseudo = 20 + (Math.abs(dayIndex * 7919) % 160);   /* 20 ~ 179 사이 난이도 */
    var spec = build(seedFromText('pocketsort-' + dateStr), pseudo, 'daily');
    spec.date = dateStr;
    spec.n = pseudo;
    cache[key] = spec;
    return spec;
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function todayKey(d) {
    var t = d || new Date();
    return t.getFullYear() + '-' + pad2(t.getMonth() + 1) + '-' + pad2(t.getDate());
  }

  global.POCKET_LEVELS = {
    COLORS: COLORS, COLS: COLS, ROWS: ROWS, CELLS: CELLS, CAP: CAP, MERGE: MERGE,
    MAX_LEVEL: MAX_LEVEL,
    level: level, daily: daily, todayKey: todayKey, shape: shape, cellsFor: cellsFor
  };
})(window);
