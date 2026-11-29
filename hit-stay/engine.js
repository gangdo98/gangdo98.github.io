/* HIT, STAY — 데블스 플랜 시즌3 · 6일차 메인매치
   룰 엔진 (호스트 브라우저에서만 돌아갑니다)
   - 덱 35장, 칩 30개 시작, 기본 베팅 · 한계 숫자 · 3장 배분 후 1장 공개
   - 1차 베팅 → HIT/STAY → 2차 베팅 → 쇼다운
   - 다른 사람의 숨은 카드는 공개 상태(state)에 절대 넣지 않습니다.
     각자 자기 패만 private 로 받습니다. */
(function (global) {
  'use strict';

  var DECK_SPEC = [[7, 1], [6, 2], [5, 3], [4, 4], [3, 5], [2, 6], [1, 7], [-1, 7]];
  var TOTAL_CARDS = 35;
  var TURN_MS = 45000;      // 한 사람 차례 제한 시간
  var OFFLINE_MS = 2500;    // 끊긴 사람 차례는 빨리 넘김
  var RESULT_MS = 10000;    // 결과 화면 유지
  var START_CHIPS = 30;
  var MAX_PLAYERS = 5;
  var noop = function () {};

  function buildDeck() {
    var d = [];
    for (var i = 0; i < DECK_SPEC.length; i++) {
      var v = DECK_SPEC[i][0], n = DECK_SPEC[i][1];
      for (var k = 0; k < n; k++) d.push(v);
    }
    return d;
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* 기본 베팅: speed = 2라운드마다 +1 (17R부터 2라운드마다 +5), original = 10라운드마다 +1 */
  function anteFor(round, mode) {
    if (mode === 'original') return Math.max(1, Math.ceil(round / 10));
    if (round <= 16) return Math.ceil(round / 2);
    return 8 + 5 * Math.ceil((round - 16) / 2);
  }

  function Engine(opts) {
    opts = opts || {};
    this.code = opts.code || '';
    this.hostId = opts.hostId || null;
    this.mode = 'speed';
    this.onState = opts.onState || noop;
    this.onPrivate = opts.onPrivate || noop;

    this.players = [];        // [{id,name,bot,seat,chips,out,folded,stayed,committed,streetBet,hand,revealed,hasRevealed}]
    this.phase = 'lobby';     // lobby | reveal | bet1 | hitstay | bet2 | showdown | gameover
    this.round = 0;
    this.deck = [];
    this.pot = 0;
    this.ante = 0;
    this.cap = START_CHIPS;
    this.limit = 0;
    this.dieRoll = 0;
    this.firstSeat = 0;
    this.turnSeat = -1;
    this.street = 0;
    this.currentBet = 0;
    this.maxBet = 0;
    this.need = null;         // Set(pid) — 아직 이번 베팅에서 행동해야 하는 사람
    this.turnEndsAt = 0;
    this.results = null;
    this.log = [];
    this.offline = {};        // pid -> true
    this._timers = {};
    this._v = 0;
    this.destroyed = false;
  }

  /* ───────── 기본 조회 ───────── */
  Engine.prototype._p = function (id) {
    for (var i = 0; i < this.players.length; i++) if (this.players[i].id === id) return this.players[i];
    return null;
  };
  Engine.prototype._bySeat = function (seat) {
    for (var i = 0; i < this.players.length; i++) if (this.players[i].seat === seat) return this.players[i];
    return null;
  };
  Engine.prototype._sum = function (p) {
    var s = 0;
    for (var i = 0; i < p.hand.length; i++) s += p.hand[i].v;
    return s;
  };
  Engine.prototype._alive = function () {
    return this.players.filter(function (p) { return !p.out; });
  };
  Engine.prototype._active = function () {
    return this.players.filter(function (p) { return !p.out && !p.folded; });
  };
  Engine.prototype._log = function (text) {
    this.log.push({ t: Date.now(), text: text });
    if (this.log.length > 40) this.log = this.log.slice(-40);
  };

  /* ───────── 타이머 ───────── */
  Engine.prototype._arm = function (key, ms, fn) {
    var self = this;
    this._clear(key);
    this._timers[key] = setTimeout(function () {
      delete self._timers[key];
      if (!self.destroyed) { try { fn(); } catch (e) { console.warn('[hitstay] timer', e); } }
    }, ms);
  };
  Engine.prototype._clear = function (key) {
    if (this._timers[key]) { clearTimeout(this._timers[key]); delete this._timers[key]; }
  };
  Engine.prototype.destroy = function () {
    this.destroyed = true;
    for (var k in this._timers) if (this._timers[k]) clearTimeout(this._timers[k]);
    this._timers = {};
  };

  /* ───────── 공개 상태 / 개인 상태 ───────── */
  Engine.prototype.publicState = function () {
    var self = this;
    return {
      v: this._v,
      code: this.code,
      hostId: this.hostId,
      phase: this.phase,
      round: this.round,
      mode: this.mode,
      ante: this.ante,
      cap: this.cap,
      pot: this.pot,
      limit: this.limit,
      firstSeat: this.firstSeat,
      turnSeat: this.turnSeat,
      turnEndsAt: this.turnEndsAt,
      street: this.street,
      currentBet: this.currentBet,
      maxBet: this.maxBet,
      deckLeft: this.deck.length,
      results: this.results,
      log: this.log.slice(-6),
      players: this.players.map(function (p) {
        return {
          id: p.id,
          name: p.name,
          bot: !!p.bot,
          seat: p.seat,
          chips: p.chips,
          out: !!p.out,
          folded: !!p.folded,
          stayed: !!p.stayed,
          committed: p.committed || 0,
          streetBet: p.streetBet || 0,
          revealed: (p.revealed || []).slice(),
          cardCount: (p.hand || []).length,
          revealReady: !!p.hasRevealed,
          online: self.offline[p.id] ? false : true
        };
      })
    };
  };

  Engine.prototype.privateState = function (p) {
    return {
      hand: p.hand.map(function (h) { return { v: h.v, rev: !!h.rev }; }),
      total: this._sum(p),
      cards: p.hand.length
    };
  };

  Engine.prototype.emit = function () {
    if (this.destroyed) return;
    this._v += 1;
    try { this.onState(this.publicState()); } catch (e) { console.warn('[hitstay] onState', e); }
    for (var i = 0; i < this.players.length; i++) {
      var p = this.players[i];
      if (p.bot) continue;
      try { this.onPrivate(p.id, this.privateState(p)); } catch (e) {}
    }
  };

  /* ───────── 로비 ───────── */
  Engine.prototype.addPlayer = function (id, name, bot) {
    var exist = this._p(id);
    if (exist) { exist.name = String(name || exist.name).slice(0, 8); this.emit(); return exist; }
    if (this.players.length >= MAX_PLAYERS) return null;
    if (this.phase !== 'lobby' && !bot) return null;
    var p = {
      id: id,
      name: String(name || '플레이어').slice(0, 8) || '플레이어',
      bot: !!bot,
      seat: this.players.length,
      chips: START_CHIPS,
      out: false,
      folded: false,
      stayed: false,
      committed: 0,
      streetBet: 0,
      hand: [],
      revealed: [],
      hasRevealed: false
    };
    this.players.push(p);
    this.emit();
    return p;
  };

  Engine.prototype.addBot = function () {
    if (this.phase !== 'lobby' || this.players.length >= MAX_PLAYERS) return null;
    var n = this.players.filter(function (p) { return p.bot; }).length + 1;
    return this.addPlayer('bot-' + Math.random().toString(36).slice(2, 7), 'AI ' + n, true);
  };

  Engine.prototype.removePlayer = function (id) {
    for (var i = 0; i < this.players.length; i++) {
      if (this.players[i].id === id) {
        if (this.players[i].bot || this.phase === 'lobby') {
          this.players.splice(i, 1);
          this.players.forEach(function (p, k) { p.seat = k; });
          this.emit();
        }
        return;
      }
    }
  };

  Engine.prototype.removeLastBot = function () {
    for (var i = this.players.length - 1; i >= 0; i--) {
      if (this.players[i].bot) { this.removePlayer(this.players[i].id); return; }
    }
  };

  Engine.prototype.setMode = function (mode) {
    if (this.phase !== 'lobby') return;
    this.mode = mode === 'original' ? 'original' : 'speed';
    this.emit();
  };

  Engine.prototype.setOffline = function (id, off) {
    if (off) this.offline[id] = true; else delete this.offline[id];
    this.emit();
  };

  /* ───────── 게임 시작 ───────── */
  Engine.prototype.startGame = function () {
    if (this.phase !== 'lobby') return;
    if (this.players.length < 2) return;
    this.players.forEach(function (p) {
      p.chips = START_CHIPS; p.out = false;
    });
    this.round = 0;
    this.log = [];
    var seats = this.players.map(function (p) { return p.seat; });
    this.firstSeat = seats[Math.floor(Math.random() * seats.length)];
    this._nextRound(true);
  };

  Engine.prototype._nextRound = function (isFirst) {
    var self = this;
    var alive = this._alive();
    if (alive.length <= 1) { this._gameOver(); return; }
    if (!isFirst) {
      var seat = this._nextAliveSeat(this.firstSeat);
      if (seat >= 0) this.firstSeat = seat;
    }
    this.round += 1;
    this.pot = 0;
    this.results = null;
    this.street = 0;
    this.currentBet = 0;
    this.maxBet = 0;
    this.need = null;
    this.turnSeat = -1;
    this.turnEndsAt = 0;

    var deck = shuffle(buildDeck());
    var minChips = Math.min.apply(null, alive.map(function (p) { return p.chips; }));
    this.cap = minChips;
    this.ante = Math.max(1, Math.min(anteFor(this.round, this.mode), minChips));

    alive.forEach(function (p) {
      p.folded = false;
      p.stayed = false;
      p.committed = 0;
      p.streetBet = 0;
      p.hand = [];
      p.revealed = [];
      p.hasRevealed = false;
      p.chips -= self.ante;
      p.committed = self.ante;
      self.pot += self.ante;
    });
    alive.forEach(function (p) {
      for (var i = 0; i < 3; i++) p.hand.push({ v: deck.pop(), rev: false });
    });
    this.deck = deck;
    this.dieRoll = 5 + Math.floor(Math.random() * 8);   // 8면체 주사위 5~12
    this.limit = this.dieRoll;
    this.phase = 'reveal';
    this._log(this.round + '라운드 · 기본 베팅 ' + this.ante + '칩 · 한계 숫자 ' + this.limit);
    this._arm('reveal', 40000, function () { self._autoRevealAll(); });
    this._botReveals();
    this.emit();
  };

  Engine.prototype._nextAliveSeat = function (fromSeat) {
    var n = this.players.length;
    for (var i = 1; i <= n; i++) {
      var p = this._bySeat((fromSeat + i) % n);
      if (p && !p.out) return p.seat;
    }
    return -1;
  };

  /* ───────── 1. 카드 공개 ───────── */
  Engine.prototype.revealCard = function (pid, idx) {
    var p = this._p(pid);
    if (!p || p.hasRevealed || this.phase !== 'reveal') return;
    if (!p.hand.length) return;
    var i = Number(idx);
    if (!isFinite(i) || i < 0 || i >= p.hand.length) i = 0;
    p.hand[i].rev = true;
    p.revealed = [p.hand[i].v];
    p.hasRevealed = true;
    this._log(p.name + ' 공개 ' + this._cardText(p.hand[i].v));
    this._checkRevealDone();
  };

  Engine.prototype._cardText = function (v) { return (v > 0 ? '+' : '') + v; };

  Engine.prototype._botReveals = function () {
    var self = this;
    this.players.forEach(function (p) {
      if (!p.bot || p.out) return;
      self._arm('rv-' + p.id, 700 + Math.random() * 1000, function () {
        if (self.phase !== 'reveal' || p.hasRevealed) return;
        var idx = 0;
        if (Math.random() < 0.6) {
          for (var i = 1; i < p.hand.length; i++) if (p.hand[i].v > p.hand[idx].v) idx = i;
        } else {
          idx = Math.floor(Math.random() * p.hand.length);
        }
        self.revealCard(p.id, idx);
        self.emit();
      });
    });
  };

  Engine.prototype._autoRevealAll = function () {
    if (this.phase !== 'reveal') return;
    var self = this;
    this._alive().forEach(function (p) {
      if (!p.hasRevealed) self.revealCard(p.id, 0);
    });
    this.emit();
  };

  Engine.prototype._checkRevealDone = function () {
    var alive = this._alive();
    var done = alive.every(function (p) { return p.hasRevealed; });
    if (!done) { this.emit(); return; }
    this._clear('reveal');
    this.emit();
    var self = this;
    this._arm('toBet', 700, function () { self._startStreet(1); });
  };

  /* ───────── 2. 베팅 ───────── */
  Engine.prototype._startStreet = function (n) {
    var self = this;
    var active = this._active();
    if (!active.length) { this._gameOver(); return; }
    if (active.length === 1) { this._walkover(active[0]); return; }

    this.street = n;
    active.forEach(function (p) { p.streetBet = 0; });
    this.currentBet = 0;
    this.maxBet = Math.min.apply(null, active.map(function (p) { return self.cap - p.committed; }));
    this.phase = n === 1 ? 'bet1' : 'bet2';
    this.need = new Set(active.map(function (p) { return p.id; }));

    if (this.maxBet <= 0) {
      this._log('베팅 상한에 이미 도달 — ' + (n === 1 ? '1차' : '2차') + ' 베팅 생략');
      this.need = null;
      this.emit();
      this._arm('skip', 900, function () {
        if (n === 1) self._beginHitStay(); else self._showdown();
      });
      return;
    }

    var seat = this._nextActiveSeat(this.firstSeat - 1);
    this.turnSeat = seat;
    this._armTurn();
    this._botTurn();
    this.emit();
  };

  Engine.prototype._nextActiveSeat = function (fromSeat) {
    var n = this.players.length;
    for (var i = 1; i <= n; i++) {
      var p = this._bySeat((fromSeat + i) % n);
      if (!p || p.out || p.folded) continue;
      if (this.need && !this.need.has(p.id)) continue;
      return p.seat;
    }
    return -1;
  };

  Engine.prototype._armTurn = function () {
    var self = this;
    var p = this._bySeat(this.turnSeat);
    if (!p) { this.turnEndsAt = 0; return; }
    var ms = this.offline[p.id] || p.bot ? OFFLINE_MS : TURN_MS;
    this.turnEndsAt = Date.now() + ms;
    this._arm('turn', ms, function () { self._timeoutTurn(); });
  };

  Engine.prototype._timeoutTurn = function () {
    var p = this._bySeat(this.turnSeat);
    if (!p) return;
    if (this.phase === 'bet1' || this.phase === 'bet2') {
      if (this.currentBet - p.streetBet > 0) this._applyBet(p, 'fold');
      else this._applyBet(p, 'check');
    } else if (this.phase === 'hitstay') {
      this._doHitStay(p, 'stay');
    }
    this.emit();
  };

  Engine.prototype._pay = function (p, d) {
    if (d <= 0) return;
    p.chips -= d;
    p.committed += d;
    p.streetBet += d;
    this.pot += d;
  };

  Engine.prototype._applyBet = function (p, action, amount) {
    if (!p || p.folded) return;
    if (this.phase !== 'bet1' && this.phase !== 'bet2') return;
    if (this.turnSeat !== p.seat) return;
    if (!this.need || !this.need.has(p.id)) return;
    var call = this.currentBet - p.streetBet;

    if (action === 'fold') {
      p.folded = true;
      this.need.delete(p.id);
      this._log(p.name + ' 폴드');
    } else if (action === 'check') {
      if (call > 0) return;
      this.need.delete(p.id);
      this._log(p.name + ' 체크');
    } else if (action === 'call') {
      if (call > 0) this._pay(p, call);
      this.need.delete(p.id);
      this._log(p.name + (call > 0 ? ' 콜 ' + call + '칩' : ' 체크'));
    } else if (action === 'raise') {
      var to = Math.round(Number(amount));
      if (!isFinite(to) || to <= this.currentBet || to > this.maxBet) return;
      this._pay(p, to - p.streetBet);
      this.currentBet = to;
      this._log(p.name + ' 레이즈 → ' + to + '칩');
      var self = this;
      this.need = new Set(this.players.filter(function (x) {
        return !x.out && !x.folded && x.id !== p.id;
      }).map(function (x) { return x.id; }));
    } else {
      return;
    }

    this._clear('turn');
    if (this._active().length <= 1) {
      this.emit();
      this._walkover(this._active()[0]);
      return;
    }
    if (!this.need || this.need.size === 0) { this._endStreet(); return; }
    this.turnSeat = this._nextActiveSeat(this.turnSeat);
    this._armTurn();
    this._botTurn();
    this.emit();
  };

  Engine.prototype._endStreet = function () {
    var active = this._active();
    this._clear('turn');
    this.turnEndsAt = 0;
    if (active.length <= 1) { this._walkover(active[0]); return; }
    if (this.street === 1) this._beginHitStay();
    else this._showdown();
  };

  /* ───────── 3. HIT / STAY ───────── */
  Engine.prototype._beginHitStay = function () {
    var self = this;
    var active = this._active();
    if (active.length <= 1) { this._walkover(active[0]); return; }
    if (!this.deck.length) { this._startStreet(2); return; }
    this.phase = 'hitstay';
    this.need = null;
    var ordered = this._orderFromFirst(active.map(function (p) { return p.id; }));
    var first = this._p(ordered[0]);
    this.turnSeat = first.seat;
    this._log('HIT / STAY — ' + first.name + '부터');
    this._armTurn();
    this._botTurn();
    this.emit();
  };

  Engine.prototype._orderFromFirst = function (ids) {
    var self = this, n = this.players.length;
    return ids.slice().sort(function (a, b) {
      var pa = self._p(a), pb = self._p(b);
      return ((pa.seat - self.firstSeat + n) % n) - ((pb.seat - self.firstSeat + n) % n);
    });
  };

  Engine.prototype._doHitStay = function (p, choice) {
    if (!p || p.folded || p.stayed) return;
    if (choice === 'hit') {
      if (!this.deck.length) { p.stayed = true; }
      else {
        var v = this.deck.pop();
        p.hand.push({ v: v, rev: true });
        p.revealed.push(v);
        this._log(p.name + ' HIT ' + this._cardText(v) + ' (합 ' + this._sum(p) + ')');
      }
    } else {
      p.stayed = true;
      this._log(p.name + ' STAY (합 ' + this._sum(p) + ')');
    }
    this._clear('turn');
    this._advanceHits();
  };

  Engine.prototype._advanceHits = function () {
    var self = this;
    var active = this._active();
    var left = active.filter(function (p) { return !p.stayed; });
    this.turnEndsAt = 0;
    if (!left.length || !this.deck.length) {
      this.turnSeat = -1;
      this.emit();
      this._arm('toBet2', 900, function () { self._startStreet(2); });
      return;
    }
    var seat = this._nextActiveSeat2(this.turnSeat);
    if (seat < 0) {
      this.turnSeat = -1;
      this.emit();
      this._arm('toBet2', 900, function () { self._startStreet(2); });
      return;
    }
    this.turnSeat = seat;
    this._armTurn();
    this._botTurn();
    this.emit();
  };

  Engine.prototype._nextActiveSeat2 = function (fromSeat) {
    var n = this.players.length;
    for (var i = 1; i <= n; i++) {
      var p = this._bySeat((fromSeat + i) % n);
      if (!p || p.out || p.folded || p.stayed) continue;
      return p.seat;
    }
    return -1;
  };

  /* ───────── 4. 판정 ───────── */
  Engine.prototype._walkover = function (p) {
    var self = this;
    if (!p) { this._gameOver(); return; }
    var amount = this.pot;
    p.chips += amount;
    this.pot = 0;
    this.need = null;
    this.turnEndsAt = 0;
    this._clear('turn');
    this._log(p.name + ' 단독 생존 — 팟 ' + amount + '칩 획득');
    this.results = {
      kind: 'walkover',
      pot: amount,
      winnerIds: [p.id],
      rows: this._active().map(function (x) {
        return { id: x.id, name: x.name, sum: self._sum(x), cards: x.hand.length, folded: !!x.folded, win: x.id === p.id };
      }),
      eliminated: []
    };
    this._finishRound();
  };

  Engine.prototype._showdown = function () {
    var self = this;
    var active = this._active();
    this.phase = 'showdown';
    this.need = null;
    this.turnEndsAt = 0;
    this._clear('turn');

    var rows = active.map(function (p) {
      var s = self._sum(p);
      return {
        id: p.id, name: p.name, seat: p.seat,
        sum: s, cards: p.hand.length,
        hand: p.hand.map(function (h) { return h.v; }),
        over: s > self.limit,
        diff: self.limit - s
      };
    });

    var under = rows.filter(function (r) { return r.sum <= self.limit; });
    var pool, mode;
    if (under.length) {
      mode = 'under';
      var best = Math.max.apply(null, under.map(function (r) { return r.sum; }));
      pool = under.filter(function (r) { return r.sum === best; });
    } else {
      mode = 'over';
      var least = Math.min.apply(null, rows.map(function (r) { return r.sum - self.limit; }));
      pool = rows.filter(function (r) { return r.sum - self.limit === least; });
    }
    var winners = pool;
    if (pool.length > 1) {
      var maxC = Math.max.apply(null, pool.map(function (r) { return r.cards; }));
      var cpool = pool.filter(function (r) { return r.cards === maxC; });
      if (cpool.length) winners = cpool;
    }

    var potAmount = this.pot;
    var share = Math.floor(potAmount / winners.length);
    var rem = potAmount - share * winners.length;
    winners.forEach(function (w) {
      var p = self._p(w.id);
      if (p) p.chips += share;
    });
    var ordered = this._orderFromFirst(winners.map(function (w) { return w.id; }));
    ordered.forEach(function (id) {
      if (rem > 0) { var p = self._p(id); if (p) p.chips += 1; rem -= 1; }
    });
    this.pot = 0;

    var winnerIds = winners.map(function (w) { return w.id; });
    this.results = {
      kind: 'showdown',
      mode: mode,
      limit: this.limit,
      pot: potAmount,
      winnerIds: winnerIds,
      split: winners.length > 1,
      rows: rows,
      eliminated: []
    };
    this._log((winners.length > 1 ? '공동 우승 ' : '우승 ') +
      winners.map(function (w) { return w.name; }).join(', ') + ' · 팟 ' + potAmount + '칩');
    this._finishRound();
  };

  Engine.prototype._finishRound = function () {
    var self = this;
    var out = this.players.filter(function (p) { return !p.out && p.chips <= 0; });
    out.forEach(function (p) {
      p.out = true;
      if (self.results) (self.results.eliminated = self.results.eliminated || []).push(p.id);
      self._log(p.name + ' 탈락');
    });

    var left = this._alive();
    if (left.length <= 1) {
      this._gameOver(left[0] || null);
      return;
    }
    if (this.results) this.results.chipsAfter = left.map(function (p) { return { id: p.id, chips: p.chips }; });
    this.phase = this.results && this.results.kind === 'walkover' ? 'showdown' : this.phase;
    this.emit();
    this._arm('next', RESULT_MS, function () { self._nextRound(); });
  };

  Engine.prototype._gameOver = function (winner) {
    var self = this;
    this.phase = 'gameover';
    this.turnSeat = -1;
    this.turnEndsAt = 0;
    this.need = null;
    this._clear('turn');
    this._clear('next');
    var ranking = this.players.slice().sort(function (a, b) {
      if (a.out !== b.out) return a.out ? 1 : -1;
      return b.chips - a.chips;
    }).map(function (p) { return { id: p.id, name: p.name, chips: p.chips, out: !!p.out }; });
    this.results = this.results || {};
    this.results.gameover = { winnerId: winner ? winner.id : null, ranking: ranking };
    this._log('게임 종료 — 우승 ' + (winner ? winner.name : '없음'));
    this.emit();
  };

  /* ───────── 바깥에서 들어오는 행동 ───────── */
  Engine.prototype.act = function (pid, type, payload) {
    var p = this._p(pid);
    if (!p || p.bot) return;
    if (type === 'reveal') {
      if (this.phase !== 'reveal') return;
      this.revealCard(pid, payload);
    } else if (type === 'bet') {
      if (this.turnSeat !== p.seat) return;
      this._applyBet(p, payload && payload.action, payload && payload.amount);
    } else if (type === 'hitstay') {
      if (this.phase !== 'hitstay' || this.turnSeat !== p.seat || p.stayed) return;
      this._doHitStay(p, payload === 'hit' ? 'hit' : 'stay');
      this.emit();
    } else if (type === 'next') {
      if (pid !== this.hostId) return;
      if (this.phase === 'showdown') { this._clear('next'); this._nextRound(); }
    } else if (type === 'rematch') {
      if (pid !== this.hostId) return;
      this._rematch();
    }
  };

  Engine.prototype._rematch = function () {
    this.players.forEach(function (p) {
      p.chips = START_CHIPS; p.out = false; p.hand = []; p.revealed = [];
      p.folded = false; p.stayed = false; p.committed = 0; p.streetBet = 0; p.hasRevealed = false;
    });
    this.round = 0;
    this.results = null;
    this.pot = 0;
    this.log = [];
    this.phase = 'lobby';
    this._clear('next');
    this.emit();
  };

  /* ───────── AI ───────── */
  Engine.prototype._botTurn = function () {
    var self = this;
    var p = this._bySeat(this.turnSeat);
    if (!p || !p.bot) return;
    var phase = this.phase;
    var seat = p.seat;
    this._arm('bot', 550 + Math.random() * 700, function () {
      if (self.phase !== phase || self.turnSeat !== seat) return;
      if (phase === 'bet1' || phase === 'bet2') self._botBet(p);
      else if (phase === 'hitstay') self._botHitStay(p);
    });
  };

  Engine.prototype._botBet = function (p) {
    var sum = this._sum(p);
    var d = this.limit - sum;
    var call = this.currentBet - p.streetBet;
    var room = this.maxBet - this.currentBet;
    var s;
    if (d < 0) s = Math.max(0.02, 0.12 - Math.abs(d) * 0.05);
    else s = 0.42 + 0.58 * Math.max(0, 1 - d / 10);
    s += Math.min(0.1, p.hand.length * 0.025);
    s += (Math.random() - 0.5) * 0.16;

    if (call <= 0) {
      if (s > 0.74 && room > 0 && Math.random() < 0.6) {
        var to = Math.min(this.maxBet, this.currentBet + Math.max(1, Math.round(this.pot * 0.4)));
        if (to > this.currentBet) return this._applyBet(p, 'raise', to);
      }
      return this._applyBet(p, 'check');
    }
    var potOdds = call / (this.pot + call);
    if (s < 0.34 && call >= Math.max(1, Math.round(p.chips * 0.3))) return this._applyBet(p, 'fold');
    if (s < 0.26 + potOdds * 0.55) return this._applyBet(p, 'fold');
    if (s > 0.84 && room > 0 && Math.random() < 0.5) {
      var to2 = Math.min(this.maxBet, this.currentBet + Math.max(1, Math.round(this.pot * 0.5)));
      if (to2 > this.currentBet) return this._applyBet(p, 'raise', to2);
    }
    return this._applyBet(p, 'call');
  };

  Engine.prototype._botHitStay = function (p) {
    var sum = this._sum(p);
    var d = this.limit - sum;
    if (!this.deck.length) return this._doHitStay(p, 'stay');
    if (d <= 0) return this._doHitStay(p, 'stay');
    if (d >= 7) return this._doHitStay(p, 'hit');
    var safe = 0;
    for (var i = 0; i < this.deck.length; i++) if (this.deck[i] <= d) safe++;
    var ratio = safe / this.deck.length;
    var pHit = ratio * 0.95 + (Math.random() - 0.5) * 0.2;
    if (pHit > 0.48) return this._doHitStay(p, 'hit');
    return this._doHitStay(p, 'stay');
  };

  Engine.TOTAL_CARDS = TOTAL_CARDS;
  Engine.DECK_SPEC = DECK_SPEC;
  Engine.anteFor = anteFor;
  global.HitStayEngine = Engine;
})(window);
