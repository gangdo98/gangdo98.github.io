/* 달라진 그림 찾기 — 실시간 방 (Firebase Realtime Database)
   HIT, STAY 와 같은 프로젝트(tosil-story)의 `tosil_story/finddiff` 아래를 씁니다.
   방장 브라우저가 진행(단계·타이머)을 돌리고, 공개 상태(state)만 모두에게 보냅니다.
   각자의 마킹은 제출할 때만 방장에게 보내고, 라운드가 끝날 때 한꺼번에 공개합니다. */
(function (global) {
  'use strict';

  var ROOT = 'tosil_story/finddiff/rooms';
  var CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var FB_CONFIG = {
    apiKey: 'AIzaSyCgZ6AYYIxzbEe135USUhTX_pB684zita8',
    authDomain: 'tosil-story.firebaseapp.com',
    databaseURL: 'https://tosil-story-default-rtdb.firebaseio.com',
    projectId: 'tosil-story',
    storageBucket: 'tosil-story.firebasestorage.app',
    messagingSenderId: '407302916302',
    appId: '1:407302916302:web:f62c3acaea531fae18689f'
  };
  var dbCache = null, offset = 0;

  function db() {
    if (dbCache) return dbCache;
    if (!global.firebase || typeof global.firebase.database !== 'function') return null;
    try {
      var app = global.firebase.apps && global.firebase.apps.length
        ? global.firebase.app() : global.firebase.initializeApp(FB_CONFIG);
      dbCache = global.firebase.database(app);
      dbCache.ref('.info/serverTimeOffset').on('value', function (s) { offset = s.val() || 0; });
    } catch (e) { console.warn('[finddiff] firebase', e); dbCache = null; }
    return dbCache;
  }
  function now() { return Date.now() + offset; }
  function code4() {
    var s = '';
    for (var i = 0; i < 4; i++) s += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
    return s;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ───────── 방장 ───────── */
  function HostRoom(opts) {
    this.pid = opts.pid;
    this.name = opts.name;
    this.code = (opts.code || '').toUpperCase();
    this.onState = opts.onState || function () { };
    this.onError = opts.onError || function () { };
    this.db = null;
    this.ref = null;
    this.timer = null;
    this.subs = {};          /* 라운드별 제출: subs[round][pid] = {score, marks} */
    this.room = {
      code: '', hostId: opts.pid, v: 1,
      phase: 'lobby', round: 0, rounds: 3, plan: [],
      penalty: opts.penalty || null, phaseEnd: 0, reveal: {}, createdAt: 0,
      players: {}
    };
    this.alive = false;
  }

  HostRoom.prototype.open = function () {
    var self = this;
    var database = db();
    if (!database) return Promise.reject(new Error('firebase-unavailable'));
    this.db = database;
    function attempt(n) {
      var code = (n === 0 && self.code) ? self.code : code4();
      return database.ref(ROOT + '/' + code).once('value').then(function (snap) {
        if (snap.exists()) {
          if (n >= 8) throw new Error('no-room-code');
          return attempt(n + 1);
        }
        self.code = code;
        self.ref = database.ref(ROOT + '/' + code);
        return self._boot();
      });
    }
    return attempt(0);
  };

  HostRoom.prototype._boot = function () {
    var self = this;
    this.alive = true;
    this.room.code = this.code;
    this.room.createdAt = now();
    this.addPlayer(this.pid, this.name, true);

    var hostRef = this.ref.child('presence/' + this.pid);
    hostRef.set({ name: this.name, online: true, ts: now() });
    hostRef.onDisconnect().update({ online: false, ts: now() });
    this.ref.child('meta/hostOnline').onDisconnect().set(false);

    /* 들어오는 요청 */
    var inRef = this.ref.child('in');
    inRef.on('child_added', function (snap) {
      var msg = snap.val() || {};
      inRef.child(snap.key).remove().catch(function () { });
      self._handle(msg);
    });
    /* 접속 상태 */
    this.ref.child('presence').on('value', function (snap) {
      var val = snap.val() || {};
      Object.keys(self.room.players).forEach(function (pid) {
        var p = self.room.players[pid];
        if (!p || pid === self.pid) return;
        p.online = !!(val[pid] && val[pid].online !== false);
      });
      self.publish();
    });
    /* 참가자가 직접 쓴 진행 상태(준비 표시) */
    this.ref.child('ready').on('value', function (snap) {
      var val = snap.val() || {};
      Object.keys(val).forEach(function (pid) {
        if (self.room.players[pid]) self.room.players[pid].ready = !!val[pid];
      });
      self.publish();
      self._tick();
    });

    this.timer = setInterval(function () { self._tick(); }, 250);
    this.publish();
    return Promise.resolve(this.code);
  };

  HostRoom.prototype.addPlayer = function (pid, name, isHost) {
    if (this.room.players[pid]) { this.room.players[pid].name = name; return true; }
    if (Object.keys(this.room.players).length >= 8) return false;
    this.room.players[pid] = {
      id: pid, name: name, online: true, ready: false, isHost: !!isHost,
      score: 0, rounds: [], submitted: false
    };
    return true;
  };

  HostRoom.prototype._handle = function (msg) {
    var self = this;
    if (!msg || !msg.type || !msg.pid) return;
    var pid = msg.pid;
    if (msg.type === 'join') {
      if (!this.room.players[pid]) {
        if (this.room.phase !== 'lobby') {
          this.ref.child('private/' + pid + '/denied').set(true).catch(function () { });
          return;
        }
        if (!this.addPlayer(pid, String(msg.name || '플레이어').slice(0, 8), false)) return;
      } else {
        this.room.players[pid].name = String(msg.name || this.room.players[pid].name).slice(0, 8);
        this.room.players[pid].online = true;
      }
      this.publish();
      return;
    }
    if (msg.type === 'leave') {
      if (this.room.phase === 'lobby' && this.room.players[pid]) {
        delete this.room.players[pid];
        this.publish();
      }
      return;
    }
    if (msg.type === 'submit') {
      this._submit(pid, msg.payload || {});
      return;
    }
    if (pid !== this.pid) return;
    if (msg.type === 'start') { this.start(msg.payload || {}); }
    else if (msg.type === 'next') { this.next(); }
    else if (msg.type === 'rematch') { this.rematch(); }
  };

  HostRoom.prototype._submit = function (pid, payload) {
    var p = this.room.players[pid];
    if (!p) return;
    if (this.room.phase !== 'mark' && this.room.phase !== 'observe' && this.room.phase !== 'dark') return;
    var r = this.room.round;
    this.subs[r] = this.subs[r] || {};
    this.subs[r][pid] = {
      score: Math.max(0, Math.min(5, payload.score | 0)),
      marks: (payload.marks || []).slice(0, 5),
      time: payload.time || 0
    };
    p.submitted = true;
    this.publish();
    this._tick();
  };

  HostRoom.prototype.start = function (cfg) {
    var self = this;
    if (this.room.phase !== 'lobby') return;
    this.room.rounds = Math.max(1, Math.min(10, cfg.rounds || 3));
    this.room.penalty = cfg.penalty || null;
    this.room.plan = (cfg.plan || []).slice(0, this.room.rounds);
    this.room.round = 0;
    this.subs = {};
    Object.keys(this.room.players).forEach(function (pid) {
      var p = self.room.players[pid];
      p.ready = false; p.score = 0; p.rounds = []; p.submitted = false;
    });
    this.ref.child('ready').remove().catch(function () { });
    this._beginRound();
  };

  HostRoom.prototype._beginRound = function () {
    var self = this;
    if (this.ref) this.ref.child('ready').remove().catch(function () { });
    var r = this.room.round;
    Object.keys(this.room.players).forEach(function (pid) {
      self.room.players[pid].ready = false;
      self.room.players[pid].submitted = false;
    });
    this.room.phase = 'observe';
    this.room.phaseEnd = now() + 180000;
    this.room.reveal = this.room.reveal || {};
    this.publish();
  };

  HostRoom.prototype.next = function () {
    if (this.room.phase !== 'reveal') return;
    if (this.room.round + 1 >= this.room.rounds) {
      this.room.phase = 'final';
      this.room.phaseEnd = 0;
      this.publish();
      return;
    }
    this.room.round += 1;
    this._beginRound();
  };

  HostRoom.prototype.rematch = function () {
    var self = this;
    this.room.phase = 'lobby';
    this.room.round = 0;
    this.room.plan = [];
    this.room.reveal = {};
    this.room.penalty = null;
    this.room.phaseEnd = 0;
    this.subs = {};
    Object.keys(this.room.players).forEach(function (pid) {
      var p = self.room.players[pid];
      p.ready = false; p.score = 0; p.rounds = []; p.submitted = false;
    });
    this.ref.child('ready').remove().catch(function () { });
    this.publish();
  };

  /* 방장도 자기 마킹을 제출 */
  HostRoom.prototype.submit = function (payload) { this._submit(this.pid, payload); };

  HostRoom.prototype._tick = function () {
    if (!this.alive) return;
    var room = this.room;
    var t = now();
    var ids = Object.keys(room.players);
    var online = ids.filter(function (id) { return room.players[id].online; });

    if (room.phase === 'observe') {
      var allReady = online.length > 0 && online.every(function (id) { return room.players[id].ready; });
      if (allReady || t >= room.phaseEnd) {
        room.phase = 'dark';
        room.phaseEnd = t + 10000;
        this.publish();
      }
    } else if (room.phase === 'dark') {
      if (t >= room.phaseEnd) {
        room.phase = 'mark';
        room.phaseEnd = t + 120000;
        ids.forEach(function (id) { room.players[id].submitted = false; });
        this.publish();
      }
    } else if (room.phase === 'mark') {
      var subs = this.subs[room.round] || {};
      var allSubmitted = online.length > 0 && online.every(function (id) { return room.players[id].submitted; });
      if (allSubmitted || t >= room.phaseEnd) this._reveal();
    }
  };

  HostRoom.prototype._reveal = function () {
    var self = this;
    var r = this.room.round;
    var subs = this.subs[r] || {};
    this.room.players && Object.keys(this.room.players).forEach(function (pid) {
      var p = self.room.players[pid];
      var s = subs[pid] || { score: 0, marks: [] };
      p.rounds[r] = s.score;
      p.score = p.rounds.reduce(function (a, b) { return a + (b || 0); }, 0);
      p.submitted = true;
    });
    this.room.reveal = this.room.reveal || {};
    this.room.reveal[r] = subs;
    this.room.phase = 'reveal';
    this.room.phaseEnd = now() + 45000;
    this.publish();
  };

  HostRoom.prototype.publish = function () {
    if (!this.ref || !this.alive) return;
    var pub = clone(this.room);
    /* 진행 중에는 점수만, 위치는 reveal 에만 */
    Object.keys(pub.players || {}).forEach(function (pid) {
      var p = pub.players[pid];
      p.scoreNow = p.score;
    });
    this.onState(clone(pub));
    this.ref.child('state').set(pub).catch(function () { });
  };

  HostRoom.prototype.close = function () {
    this.alive = false;
    if (this.timer) clearInterval(this.timer);
    if (!this.ref) return;
    try {
      this.ref.child('state/meta').child('hostOnline').set(false);
      this.ref.child('presence/' + this.pid).remove();
      this.ref.child('in').off();
      this.ref.child('presence').off();
      this.ref.child('ready').off();
    } catch (e) { }
  };

  /* ───────── 참가자 ───────── */
  function GuestRoom(opts) {
    this.code = String(opts.code || '').toUpperCase().slice(0, 4);
    this.pid = opts.pid;
    this.name = opts.name;
    this.onState = opts.onState || function () { };
    this.onDenied = opts.onDenied || function () { };
    this.onHostGone = opts.onHostGone || function () { };
    this.ref = null;
  }

  GuestRoom.prototype.join = function () {
    var self = this;
    var database = db();
    if (!database) return Promise.reject(new Error('firebase-unavailable'));
    this.ref = database.ref(ROOT + '/' + this.code);
    var pres = this.ref.child('presence/' + this.pid);
    pres.set({ name: this.name, online: true, ts: now() });
    pres.onDisconnect().update({ online: false, ts: now() });
    this.ref.child('ready/' + this.pid).onDisconnect().set(false);

    return new Promise(function (resolve, reject) {
      var settled = false;
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        reject(new Error('room-not-found'));
      }, 10000);
      self.ref.child('state').on('value', function (snap) {
        var st = snap.val();
        if (!st) return;
        if (!settled) { settled = true; clearTimeout(timer); resolve(self.code); }
        self.onState(st);
      }, function (err) {
        if (settled) return;
        settled = true; clearTimeout(timer); reject(err);
      });
      self.ref.child('private/' + self.pid).on('value', function (snap) {
        var v = snap.val();
        if (v && v.denied) { self.onDenied(); reject(new Error('game-started')); }
      });
      self.ref.child('meta/hostOnline').on('value', function (snap) {
        if (snap.val() === false) self.onHostGone();
      });
      self.send('join');
    });
  };

  GuestRoom.prototype.send = function (type, payload) {
    if (!this.ref) return;
    this.ref.child('in').push({
      pid: this.pid, name: this.name, type: type,
      payload: payload === undefined ? null : payload, ts: now()
    }).catch(function () { });
  };
  GuestRoom.prototype.ready = function (on) {
    if (!this.ref) return;
    this.ref.child('ready/' + this.pid).set(!!on).catch(function () { });
  };
  GuestRoom.prototype._watchStart = function () {
    var self = this;
    if (this._watching) return;
    this._watching = true;
    this.ref.child('state/phase').on('value', function (snap) {
      if (snap.val() && snap.val() !== 'lobby') {
        self.ref.child('ready/' + self.pid).set(false).catch(function () { });
        self.ref.child('state/phase').off();
        self._watching = false;
      }
    });
  };
  GuestRoom.prototype.submit = function (payload) { this.send('submit', payload); };
  GuestRoom.prototype.leave = function () {
    if (!this.ref) return;
    try {
      this.send('leave');
      this.ref.child('presence/' + this.pid).remove();
      this.ref.child('ready/' + this.pid).remove();
      this.ref.child('state').off();
      this.ref.child('private/' + this.pid).off();
      this.ref.child('meta/hostOnline').off();
    } catch (e) { }
  };

  global.FDNet = {
    available: function () { return !!db(); },
    serverNow: function () { db(); return now(); },
    newCode: code4,
    HostRoom: HostRoom,
    GuestRoom: GuestRoom,
    ROOT: ROOT
  };
})(window);
