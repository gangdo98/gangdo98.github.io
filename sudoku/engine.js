/* 토실이 클래식 스도쿠 — 퍼즐 엔진
   data.js 의 기본 퍼즐 200개를 판마다 다른 격자 변환(숫자 바꾸기·줄/묶음 바꾸기·전치)으로
   돌려 1,800판씩 만든다. 변환은 유일해를 그대로 지키므로 모든 판이 유일해다.
   힌트는 사람이 쓰는 논리(단일수 → 숨은 단일수 → 페어 → 교집합) 순서로 찾고,
   논리로 좁힐 수 없을 때만 정답을 알려 준다. */
(function (global) {
  'use strict';

  var D = global.SUDOKU_DATA || { base: { easy: [], medium: [], hard: [] }, per: 1800 };
  var LEVELS = ['easy', 'medium', 'hard'];
  var LEVEL_NAME = { easy: '쉬움', medium: '보통', hard: '어려움' };
  var LEVEL_NO = { easy: 1, medium: 2, hard: 3 };
  var ALL = 0x1FF;

  /* ── 난수(결정론적) ── */
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rngFrom(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rnd) {
    for (var i = arr.length - 1; i > 0; i -= 1) {
      var j = Math.floor(rnd() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /* ── 격자 도우미 ── */
  var ROWS = [], COLS = [], BOXES = [], UNITS = [], PEERS = [], UNIT_NAME = [];
  (function build() {
    for (var r = 0; r < 9; r += 1) {
      var row = [];
      for (var c = 0; c < 9; c += 1) row.push(r * 9 + c);
      ROWS.push(row);
    }
    for (var c2 = 0; c2 < 9; c2 += 1) {
      var col = [];
      for (var r2 = 0; r2 < 9; r2 += 1) col.push(r2 * 9 + c2);
      COLS.push(col);
    }
    for (var br = 0; br < 3; br += 1) {
      for (var bc = 0; bc < 3; bc += 1) {
        var box = [];
        for (var i = 0; i < 3; i += 1) for (var j = 0; j < 3; j += 1) box.push((br * 3 + i) * 9 + (bc * 3 + j));
        BOXES.push(box);
      }
    }
    UNITS = ROWS.concat(COLS, BOXES);
    for (var k = 0; k < 9; k += 1) UNIT_NAME.push(k + 1 + '행');
    for (var k2 = 0; k2 < 9; k2 += 1) UNIT_NAME.push(k2 + 1 + '열');
    for (var k3 = 0; k3 < 9; k3 += 1) UNIT_NAME.push((Math.floor(k3 / 3) + 1) + '번째 가로묶음');
    for (var p = 0; p < 81; p += 1) {
      var rr = Math.floor(p / 9), cc = p % 9, set = {};
      ROWS[rr].forEach(function (v) { set[v] = 1; });
      COLS[cc].forEach(function (v) { set[v] = 1; });
      BOXES[(Math.floor(rr / 3)) * 3 + Math.floor(cc / 3)].forEach(function (v) { set[v] = 1; });
      delete set[p];
      PEERS.push(Object.keys(set).map(Number));
    }
  })();

  function unitIndexAt(i) {
    var r = Math.floor(i / 9), c = i % 9;
    return [r, 9 + c, 18 + Math.floor(r / 3) * 3 + Math.floor(c / 3)];
  }
  function bit(d) { return 1 << (d - 1); }
  function countBits(m) { var n = 0; while (m) { m &= m - 1; n += 1; } return n; }
  function lowestBit(m) { var d = 1; while (!(m & 1)) { m >>= 1; d += 1; } return d; }
  function bitsToArray(m) { var out = []; for (var d = 1; d <= 9; d += 1) if (m & bit(d)) out.push(d); return out; }

  /* ── 변환 ── */
  function permutation3(rnd) { return shuffle([0, 1, 2], rnd); }
  function rowOrder(rnd) {
    var bands = permutation3(rnd), out = [];
    bands.forEach(function (b) {
      var within = permutation3(rnd);
      within.forEach(function (w) { out.push(b * 3 + w); });
    });
    return out;
  }

  function getPuzzle(level, idx) {
    var bank = D.base[level] || [];
    var n = bank.length || 1;
    idx = Math.max(0, Math.min((D.per || 1800) - 1, idx | 0));
    var baseIdx = idx % n;
    var variant = Math.floor(idx / n);
    var base = bank[baseIdx];
    if (!base) return null;
    var rnd = rngFrom(hashStr(level) ^ Math.imul(idx + 1, 2246822519) ^ 0x9E3779B9);
    var transpose = ((variant >> 0) & 1) === 1;
    var rowsP = rowOrder(rnd);
    var colsP = rowOrder(rnd);
    var digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rnd);
    var map = [0];
    for (var d = 1; d <= 9; d += 1) map[d] = digits[d - 1];

    function apply(srcStr) {
      var src = srcStr.split('').map(Number);
      var out = new Uint8Array(81);
      for (var r = 0; r < 9; r += 1) {
        for (var c = 0; c < 9; c += 1) {
          var sr = transpose ? colsP[c] : rowsP[r];
          var sc = transpose ? rowsP[r] : colsP[c];
          out[r * 9 + c] = map[src[sr * 9 + sc]];
        }
      }
      return out;
    }
    return {
      level: level, idx: idx, variant: variant,
      givens: apply(base.q), solution: apply(base.s),
      clueCount: base.g | 0
    };
  }

  /* ── 후보 계산 ── */
  function candidates(grid) {
    var cand = new Uint16Array(81);
    for (var i = 0; i < 81; i += 1) cand[i] = grid[i] ? 0 : ALL;
    for (var j = 0; j < 81; j += 1) {
      if (!grid[j]) continue;
      var b = bit(grid[j]);
      for (var k = 0; k < PEERS[j].length; k += 1) cand[PEERS[j][k]] &= ~b;
    }
    return cand;
  }

  function conflicts(grid) {
    var bad = new Uint8Array(81);
    var units = UNITS;
    for (var u = 0; u < units.length; u += 1) {
      var seen = {};
      var cells = units[u];
      for (var k = 0; k < cells.length; k += 1) {
        var v = grid[cells[k]];
        if (!v) continue;
        if (seen[v]) { bad[cells[k]] = 1; bad[seen[v] - 1] = 1; }
        else seen[v] = cells[k] + 1;
      }
    }
    return bad;
  }

  function isComplete(grid, solution) {
    for (var i = 0; i < 81; i += 1) if (grid[i] !== solution[i]) return false;
    return true;
  }

  /* ── 논리 힌트 ──
     지금 판에서 '확실히' 알 수 있는 칸 하나를 찾는다. */
  function findHint(grid, solution) {
    /* 잘못 놓인 숫자는 없는 셈 치고(정답과 비교) 후보를 다시 계산한다 */
    var work = new Uint8Array(81);
    for (var w = 0; w < 81; w += 1) work[w] = (grid[w] && grid[w] === solution[w]) ? grid[w] : 0;
    var elim = new Uint16Array(81);   // 논리로 지운 후보 비트

    function candsNow() {
      var c = candidates(work);
      for (var i = 0; i < 81; i += 1) c[i] &= ~elim[i];
      return c;
    }

    for (var pass = 0; pass < 40; pass += 1) {
      var cands = candsNow();
      var empty = false;
      for (var e = 0; e < 81; e += 1) if (!work[e]) { empty = true; break; }
      if (!empty) return null;

      /* 1) 단일수 */
      var singleCell = -1;
      for (var i2 = 0; i2 < 81; i2 += 1) {
        if (work[i2] || !cands[i2]) continue;
        if (countBits(cands[i2]) === 1 && singleCell < 0) singleCell = i2;
      }
      if (singleCell >= 0) {
        var d1 = lowestBit(cands[singleCell]);
        return {
          cell: singleCell, digit: d1, kind: 'naked',
          why: '이 칸에 들어갈 수 있는 숫자는 ' + d1 + ' 하나뿐이에요.',
          cells: [singleCell]
        };
      }

      /* 2) 숨은 단일수 — 이 줄/묶음에서 그 숫자가 들어갈 칸이 하나뿐 */
      for (var u = 0; u < UNITS.length; u += 1) {
        var cells = UNITS[u];
        for (var d2 = 1; d2 <= 9; d2 += 1) {
          var spots = [];
          for (var k = 0; k < cells.length; k += 1) {
            var c0 = cells[k];
            if (!work[c0] && (cands[c0] & bit(d2))) spots.push(c0);
          }
          if (spots.length === 1) {
            return {
              cell: spots[0], digit: d2, kind: 'hidden',
              why: UNIT_NAME[u] + '에서 ' + d2 + '가 들어갈 수 있는 칸은 여기 하나뿐이에요.',
              cells: spots
            };
          }
        }
      }

      /* 3) 페어 — 두 칸이 같은 두 숫자만 가능하면 그 줄의 다른 칸에서 지운다 */
      var progress = false;
      for (var u2 = 0; u2 < UNITS.length && !progress; u2 += 1) {
        var cells2 = UNITS[u2];
        var twos = [];
        for (var a = 0; a < cells2.length; a += 1) {
          var ca = cells2[a];
          if (!work[ca] && countBits(cands[ca]) === 2) twos.push(ca);
        }
        for (var p1 = 0; p1 < twos.length && !progress; p1 += 1) {
          for (var p2 = p1 + 1; p2 < twos.length && !progress; p2 += 1) {
            if (cands[twos[p1]] !== cands[twos[p2]]) continue;
            var mask = cands[twos[p1]];
            for (var z = 0; z < cells2.length; z += 1) {
              var cz = cells2[z];
              if (cz === twos[p1] || cz === twos[p2] || work[cz]) continue;
              if (cands[cz] & mask) { elim[cz] |= mask; progress = true; }
            }
            if (progress) {
              var cNow = candsNow();
              for (var q2 = 0; q2 < 81; q2 += 1) {
                if (work[q2] || !cNow[q2]) continue;
                if (countBits(cNow[q2]) === 1) {
                  return {
                    cell: q2, digit: lowestBit(cNow[q2]), kind: 'pair',
                    why: UNIT_NAME[u2] + '의 두 칸은 ' + bitsToArray(mask).join('·') + '만 될 수 있어요. 그래서 다른 칸에서 그 숫자를 지우면 이 칸은 ' +
                      lowestBit(cNow[q2]) + ' 하나로 확정돼요.',
                    cells: [twos[p1], twos[p2], q2]
                  };
                }
              }
            }
          }
        }
      }
      if (progress) continue;

      /* 4) 교집합(포인팅) — 묶음 안의 한 숫자가 한 줄에만 있으면 그 줄의 나머지에서 지운다 */
      for (var b3 = 0; b3 < 9 && !progress; b3 += 1) {
        var box = BOXES[b3];
        for (var d3 = 1; d3 <= 9 && !progress; d3 += 1) {
          var spots2 = [];
          for (var k3 = 0; k3 < box.length; k3 += 1) {
            if (!work[box[k3]] && (cands[box[k3]] & bit(d3))) spots2.push(box[k3]);
          }
          if (spots2.length < 2) continue;
          var rs = {}, cs = {};
          spots2.forEach(function (s) { rs[Math.floor(s / 9)] = 1; cs[s % 9] = 1; });
          var rkeys = Object.keys(rs), ckeys = Object.keys(cs);
          if (rkeys.length === 1) {
            var row = ROWS[Number(rkeys[0])];
            for (var k4 = 0; k4 < row.length; k4 += 1) {
              var ci = row[k4];
              if (box.indexOf(ci) >= 0 || work[ci]) continue;
              if (cands[ci] & bit(d3)) { elim[ci] |= bit(d3); progress = true; }
            }
          } else if (ckeys.length === 1) {
            var col = COLS[Number(ckeys[0])];
            for (var k5 = 0; k5 < col.length; k5 += 1) {
              var cj = col[k5];
              if (box.indexOf(cj) >= 0 || work[cj]) continue;
              if (cands[cj] & bit(d3)) { elim[cj] |= bit(d3); progress = true; }
            }
          }
        }
      }
      if (progress) continue;

      break;
    }

    /* 5) 논리로 좁힐 수 없으면 정답을 알려 준다 */
    var c4 = candsNow();
    var bestI = -1, bestN = 10;
    for (var i4 = 0; i4 < 81; i4 += 1) {
      if (work[i4]) continue;
      var n4 = countBits(c4[i4]);
      if (n4 < bestN) { bestN = n4; bestI = i4; }
    }
    if (bestI < 0) return null;
    return {
      cell: bestI, digit: solution[bestI], kind: 'answer',
      why: '지금 놓인 숫자만으로는 더 좁힐 수 없어서 정답을 알려 드려요. 이 칸은 ' + solution[bestI] + '예요.',
      cells: [bestI]
    };
  }

  global.SUDOKU_ENGINE = {
    LEVELS: LEVELS, LEVEL_NAME: LEVEL_NAME, LEVEL_NO: LEVEL_NO,
    ROWS: ROWS, COLS: COLS, BOXES: BOXES, UNITS: UNITS, PEERS: PEERS,
    getPuzzle: getPuzzle, candidates: candidates, conflicts: conflicts,
    isComplete: isComplete, findHint: findHint, bitsToArray: bitsToArray,
    countBits: countBits, unitIndexAt: unitIndexAt, hashStr: hashStr, rngFrom: rngFrom
  };
})(window);
